// Authoritative Block Blaster Server:
// - Verified Replay Leaderboards (Classic + Daily, Today / Week / All-Time, X-Player-Token header)
// - Server-Authoritative 1v1 Blitz Duel over WebSockets (shared Rust WASM core, 2-min sprint, 2s reset lock, 15s reconnect)

import { createServer } from 'node:http';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WebSocketServer } from 'ws';
import {
    CoreEngine,
    MODE_BLITZ,
    MODE_CLASSIC,
    MODE_DAILY,
    dayKeyToSeed,
    getUtcDayKey,
} from '../js/wasm-bridge.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const WASM_PATH = join(__dirname, '..', 'dist', 'block_blaster_core.wasm');

const RULES_VERSION = 1;
const MAX_BODY_BYTES = 48 * 1024;
const MAX_SESSIONS = 10_000;
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const ROOM_TTL_MS = 30 * 60 * 1000;
const BLITZ_COUNTDOWN_MS = 3200;
const BLITZ_DURATION_MS = 120_000;
const BLITZ_RESET_LOCK_MS = 2000;
const RECONNECT_GRACE_MS = 15_000;
const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const NICKNAME_RE = /^[\p{L}\p{N}][\p{L}\p{N} _.-]{0,15}$/u;
const TOKEN_RE = /^[a-f0-9]{32}$/;

function hashPlayer(token) {
    return createHash('sha256').update('bb:v1:' + token).digest('hex');
}

function randomU32() {
    return (randomBytes(4).readUInt32BE(0) || 1) >>> 0;
}

function getIsoWeekKey(nowMs = Date.now()) {
    const d = new Date(nowMs);
    const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    const dayNum = utc.getUTCDay() || 7;
    utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
    const week = Math.ceil((((utc - yearStart) / 86400000) + 1) / 7);
    return `${utc.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

function loadJson(file, fallback) {
    try {
        return JSON.parse(readFileSync(file, 'utf8'));
    } catch (err) {
        if (err.code === 'ENOENT') return fallback;
        throw err;
    }
}

function atomicWriteJson(file, data) {
    writeFileSync(file + '.tmp', JSON.stringify(data), { mode: 0o600 });
    renameSync(file + '.tmp', file);
}

function createRateLimiter(maxPerMin) {
    const map = new Map();
    return (ip) => {
        const now = Date.now();
        if (map.size > 5000) {
            for (const [k, v] of map) if (v.until < now) map.delete(k);
        }
        let cur = map.get(ip);
        if (!cur || cur.until < now) {
            cur = { until: now + 60_000, count: 0 };
            map.set(ip, cur);
        }
        return ++cur.count <= maxPerMin;
    };
}

export async function createBlockBlasterServer({
    stateDir,
    wasmPath = WASM_PATH,
    blitzDurationMs = BLITZ_DURATION_MS,
    countdownMs = BLITZ_COUNTDOWN_MS,
    reconnectGraceMs = RECONNECT_GRACE_MS,
} = {}) {
    if (!stateDir) throw new Error('stateDir is required');
    mkdirSync(stateDir, { recursive: true });

    const wasmBytes = readFileSync(wasmPath);
    const wasmModule = await WebAssembly.compile(wasmBytes);
    const makeCore = () => new CoreEngine(new WebAssembly.Instance(wasmModule, {}));
    const verifierCore = makeCore();

    const scoresFile = join(stateDir, 'scores.json');
    // Persisted store: { entries: [{ id, playerId, mode, name, score, lines, placements, maxStreak, allClears, dayKey, weekKey, ts }] }
    let store = loadJson(scoresFile, { entries: [] });
    if (!Array.isArray(store.entries)) store = { entries: [] };

    const persistStore = () => atomicWriteJson(scoresFile, store);

    // Active run sessions bound to playerId (never shareable across identities)
    const sessions = new Map(); // runId -> { runId, playerId, mode, seed, dayKey, rulesVersion, issuedAt, submitted, result }
    const dailyReservations = new Map(); // `${dayKey}:${playerId}` -> runId

    const allowApi = createRateLimiter(45);

    function pruneSessions() {
        const now = Date.now();
        if (sessions.size < MAX_SESSIONS) return;
        for (const [id, s] of sessions) {
            if (now - s.issuedAt > SESSION_TTL_MS) sessions.delete(id);
        }
    }

    function computeLeaderboard({ mode, period, dayKey, playerId }) {
        const now = Date.now();
        const today = dayKey || getUtcDayKey(now);
        const week = getIsoWeekKey(now);

        // Filter entries for mode + period
        const filtered = store.entries.filter((e) => {
            if (e.mode !== mode) return false;
            if (mode === 'daily') {
                if (period === 'today') return e.dayKey === today;
                if (period === 'week') return e.weekKey === week;
                return true;
            }
            if (period === 'today') return e.dayKey === today;
            if (period === 'week') return e.weekKey === week;
            return true;
        });

        // Best verified result per player in this period
        const bestByPlayer = new Map();
        for (const e of filtered) {
            const prev = bestByPlayer.get(e.playerId);
            const better =
                !prev ||
                e.score > prev.score ||
                (e.score === prev.score && e.placements > prev.placements) ||
                (e.score === prev.score && e.placements === prev.placements && e.ts < prev.ts);
            if (better) bestByPlayer.set(e.playerId, e);
        }

        const sorted = Array.from(bestByPlayer.values()).sort((a, b) => {
            if (b.score !== a.score) return b.score - a.score;
            if (mode === 'daily' && b.placements !== a.placements) return b.placements - a.placements;
            return a.ts - b.ts;
        });

        // Shared rank for equal (score, placements in daily)
        const ranked = [];
        let lastRank = 1;
        for (let i = 0; i < sorted.length; i++) {
            const cur = sorted[i];
            if (i > 0) {
                const prev = sorted[i - 1];
                const tied =
                    cur.score === prev.score &&
                    (mode !== 'daily' || cur.placements === prev.placements);
                if (!tied) lastRank = i + 1;
            }
            ranked.push({
                rank: lastRank,
                name: cur.name,
                score: cur.score,
                lines: cur.lines,
                placements: cur.placements,
                maxStreak: cur.maxStreak,
                allClears: cur.allClears,
                isMe: !!playerId && cur.playerId === playerId,
            });
        }

        const meIdx = playerId ? ranked.findIndex((r) => r.isMe) : -1;
        const me = meIdx >= 0 ? ranked[meIdx] : null;
        const neighbors =
            meIdx >= 0
                ? ranked.slice(Math.max(0, meIdx - 2), Math.min(ranked.length, meIdx + 3))
                : [];

        return {
            rows: ranked.slice(0, 25),
            me,
            neighbors,
            totalPlayers: ranked.length,
        };
    }

    // --- HTTP Server ---
    const httpServer = createServer({ requestTimeout: 10_000, headersTimeout: 10_000 }, async (req, res) => {
        const reply = (status, body = {}) => {
            res.writeHead(status, {
                'Content-Type': 'application/json; charset=utf-8',
                'Cache-Control': 'no-store',
                'X-Content-Type-Options': 'nosniff',
            });
            res.end(JSON.stringify(body));
        };

        try {
            const url = new URL(req.url, 'http://localhost');
            // Strip optional /block-blaster/api prefix if proxied raw, or handle /api/* directly
            let path = url.pathname.replace(/^\/block-blaster\/api/, '').replace(/^\/api/, '');
            if (!path.startsWith('/')) path = '/' + path;

            if (path === '/health' && req.method === 'GET') {
                return reply(200, { ok: true, rulesVersion: RULES_VERSION, rooms: rooms.size });
            }

            // Security (Astra R2): reject token in query params!
            if (url.searchParams.has('token')) {
                return reply(400, { error: 'Pass player token in X-Player-Token header, not URL' });
            }

            const rawToken = req.headers['x-player-token'];
            const tokenValid = typeof rawToken === 'string' && TOKEN_RE.test(rawToken);
            const playerId = tokenValid ? hashPlayer(rawToken) : null;

            const ip = req.headers['x-forwarded-for']?.split(',').at(-1).trim() || req.socket.remoteAddress || 'local';

            // GET /scores
            if (path === '/scores' && req.method === 'GET') {
                const mode = url.searchParams.get('mode') === 'daily' ? 'daily' : 'classic';
                const p = url.searchParams.get('period');
                const period = p === 'week' || p === 'all' ? p : 'today';
                const dayKey = url.searchParams.get('dayKey') || getUtcDayKey();
                return reply(200, computeLeaderboard({ mode, period, dayKey, playerId }));
            }

            // GET /daily
            if (path === '/daily' && req.method === 'GET') {
                const dayKey = getUtcDayKey();
                const seed = dayKeyToSeed(dayKey);
                const info = verifierCore.dailyInfo(seed);
                return reply(200, {
                    dayKey,
                    seed,
                    nonce: info.nonce,
                    rulesVersion: RULES_VERSION,
                });
            }

            // Mutating endpoints require valid X-Player-Token & same-site check
            if (!tokenValid) return reply(401, { error: 'Valid X-Player-Token header required' });
            if (req.headers['sec-fetch-site'] === 'cross-site') return reply(403, { error: 'Cross-site rejected' });
            if (!allowApi(ip)) return reply(429, { error: 'Rate limit exceeded' });

            // DELETE /scores/me
            if (path === '/scores/me' && req.method === 'DELETE') {
                const before = store.entries.length;
                store.entries = store.entries.filter((e) => e.playerId !== playerId);
                if (store.entries.length !== before) persistStore();
                return reply(200, { status: 'removed', removed: before - store.entries.length });
            }

            if (req.method !== 'POST') return reply(405, { error: 'Method not allowed' });
            if (req.headers['content-type']?.split(';')[0] !== 'application/json') {
                return reply(415, { error: 'Content-Type must be application/json' });
            }

            const cl = Number(req.headers['content-length']);
            if (cl > MAX_BODY_BYTES) return reply(413, { error: 'Payload too large' });

            const chunks = [];
            let size = 0;
            for await (const chunk of req) {
                size += chunk.length;
                if (size > MAX_BODY_BYTES) return reply(413, { error: 'Payload too large' });
                chunks.push(chunk);
            }
            let body;
            try {
                body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
            } catch {
                return reply(400, { error: 'Invalid JSON' });
            }

            // POST /session
            if (path === '/session') {
                pruneSessions();
                const mode = body?.mode === 'daily' ? 'daily' : 'classic';
                const dayKey = getUtcDayKey();

                if (mode === 'daily') {
                    // Enforce 1 ranked Daily attempt per identity per UTC day
                    const alreadySubmitted = store.entries.some(
                        (e) => e.mode === 'daily' && e.dayKey === dayKey && e.playerId === playerId
                    );
                    if (alreadySubmitted) {
                        return reply(200, {
                            mode: 'daily',
                            dayKey,
                            seed: dayKeyToSeed(dayKey),
                            rulesVersion: RULES_VERSION,
                            alreadyCompleted: true,
                        });
                    }
                    const resKey = `${dayKey}:${playerId}`;
                    const existingId = dailyReservations.get(resKey);
                    if (existingId && sessions.has(existingId)) {
                        const s = sessions.get(existingId);
                        return reply(200, {
                            runId: s.runId,
                            mode: s.mode,
                            seed: s.seed,
                            dayKey: s.dayKey,
                            rulesVersion: s.rulesVersion,
                            alreadyCompleted: false,
                        });
                    }
                    const runId = randomUUID();
                    const seed = dayKeyToSeed(dayKey);
                    const s = {
                        runId,
                        playerId,
                        mode: 'daily',
                        seed,
                        dayKey,
                        rulesVersion: RULES_VERSION,
                        issuedAt: Date.now(),
                        submitted: false,
                        result: null,
                    };
                    sessions.set(runId, s);
                    dailyReservations.set(resKey, runId);
                    return reply(200, {
                        runId,
                        mode: 'daily',
                        seed,
                        dayKey,
                        rulesVersion: RULES_VERSION,
                        alreadyCompleted: false,
                    });
                }

                // Classic session
                const runId = randomUUID();
                const seed = randomU32();
                const s = {
                    runId,
                    playerId,
                    mode: 'classic',
                    seed,
                    dayKey,
                    rulesVersion: RULES_VERSION,
                    issuedAt: Date.now(),
                    submitted: false,
                    result: null,
                };
                sessions.set(runId, s);
                return reply(200, {
                    runId,
                    mode: 'classic',
                    seed,
                    rulesVersion: RULES_VERSION,
                });
            }

            // POST /scores (Verified Replay submission)
            if (path === '/scores') {
                const runId = typeof body?.runId === 'string' ? body.runId : '';
                const session = sessions.get(runId);
                if (!session || session.playerId !== playerId) {
                    return reply(403, { error: 'Unknown or unbound run session' });
                }

                // Idempotent retry on already-submitted runId
                if (session.submitted && session.result) {
                    return reply(200, { ...session.result, status: 'already_submitted' });
                }

                const name = typeof body?.nickname === 'string' ? body.nickname.normalize('NFC').trim() : '';
                if (!NICKNAME_RE.test(name)) {
                    return reply(400, { error: 'Nickname must be 1–16 letters, numbers, spaces, _, ., or -' });
                }

                const moves = body?.moves;
                if (!Array.isArray(moves) || moves.length === 0 || moves.length > 4096) {
                    return reply(400, { error: 'Invalid moves array' });
                }

                const modeEnum = session.mode === 'daily' ? MODE_DAILY : MODE_CLASSIC;
                const verified = verifierCore.verifyReplay(modeEnum, session.seed, moves);
                if (!verified.valid) {
                    return reply(422, { error: 'Replay failed verification (illegal move)' });
                }
                if (!verified.terminal) {
                    return reply(422, { error: 'Replay must reach a terminal state (game over or 30/30 Daily)' });
                }

                const now = Date.now();
                const dayKey = session.mode === 'daily' ? session.dayKey : getUtcDayKey(now);
                const weekKey = getIsoWeekKey(now);

                // For Daily, ensure still unique per (playerId, dayKey)
                if (
                    session.mode === 'daily' &&
                    store.entries.some((e) => e.mode === 'daily' && e.dayKey === dayKey && e.playerId === playerId)
                ) {
                    return reply(409, { error: 'Daily ranked run already submitted' });
                }

                store.entries.push({
                    id: runId,
                    playerId,
                    mode: session.mode,
                    name,
                    score: verified.score,
                    lines: verified.lines,
                    placements: verified.placements,
                    maxStreak: verified.maxStreak,
                    allClears: verified.allClears,
                    dayKey,
                    weekKey,
                    ts: now,
                });
                persistStore();

                const board = computeLeaderboard({
                    mode: session.mode,
                    period: 'today',
                    dayKey,
                    playerId,
                });

                const result = {
                    status: 'verified',
                    verifiedScore: verified.score,
                    lines: verified.lines,
                    placements: verified.placements,
                    maxStreak: verified.maxStreak,
                    allClears: verified.allClears,
                    rank: board.me ? board.me.rank : null,
                };
                session.submitted = true;
                session.result = result;
                return reply(200, result);
            }

            return reply(404, { error: 'Not found' });
        } catch (err) {
            console.error('HTTP error:', err);
            if (!res.headersSent) reply(500, { error: 'Internal server error' });
        }
    });

    // --- Authoritative Blitz Duel WebSocket Server ---
    const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
    const rooms = new Map(); // code -> Room

    function generateRoomCode() {
        for (let tries = 0; tries < 50; tries++) {
            const bytes = randomBytes(6);
            let code = '';
            for (let i = 0; i < 6; i++) code += ROOM_CHARS[bytes[i] % ROOM_CHARS.length];
            if (!rooms.has(code)) return code;
        }
        return 'BB' + String(Date.now()).slice(-4);
    }

    function wsSend(ws, obj) {
        if (ws && ws.readyState === 1) {
            ws.send(JSON.stringify(obj));
        }
    }

    function broadcastRoom(room) {
        for (let i = 0; i < room.players.length; i++) {
            const p = room.players[i];
            wsSend(p.ws, {
                t: 'room',
                code: room.code,
                tally: room.tally,
                players: room.players.map((x, idx) => ({
                    nickname: x.nickname,
                    ready: x.ready,
                    connected: !!x.ws,
                    isSelf: idx === i,
                })),
            });
        }
    }

    function buildStatePacket(room, seatIdx, isSelf) {
        const p = room.players[seatIdx];
        const st = p.core.getState();
        return {
            t: 'state',
            matchId: room.matchId,
            isSelf,
            nickname: p.nickname,
            revision: p.revision,
            ackSeq: p.lastSeq,
            score: st.score,
            streak: st.streak,
            maxStreak: st.maxStreak,
            fuse: st.fuse,
            lines: st.totalLines,
            placements: st.placements,
            allClears: st.allClears,
            boardLo: st.boardLo,
            boardHi: st.boardHi,
            trayIndex: st.trayIndex,
            remainingMask: st.remainingMask,
            resets: st.resets,
            lockedUntil: p.lockedUntil,
            endsAt: room.endsAt,
        };
    }

    function startBlitzMatch(room) {
        clearTimeout(room.startTimer);
        clearTimeout(room.endTimer);
        for (const p of room.players) {
            clearTimeout(p.disconnectTimer);
            p.disconnectTimer = null;
        }

        const now = Date.now();
        room.state = 'playing';
        room.matchId = randomUUID();
        room.seed = randomU32();
        room.startsAt = now + countdownMs;
        room.endsAt = room.startsAt + blitzDurationMs;

        for (const p of room.players) {
            p.ready = false;
            p.rematch = false;
            p.lastSeq = 0;
            p.revision = 0;
            p.lockedUntil = room.startsAt;
            p.core = makeCore();
            p.core.init(MODE_BLITZ, room.seed);
        }

        for (const p of room.players) {
            wsSend(p.ws, {
                t: 'countdown',
                matchId: room.matchId,
                seed: room.seed,
                startsAt: room.startsAt,
                endsAt: room.endsAt,
            });
        }

        room.startTimer = setTimeout(() => {
            if (room.state !== 'playing') return;
            for (const p of room.players) {
                p.lockedUntil = 0;
                wsSend(p.ws, {
                    t: 'start',
                    matchId: room.matchId,
                    startsAt: room.startsAt,
                    endsAt: room.endsAt,
                });
            }
        }, countdownMs);

        room.endTimer = setTimeout(() => {
            finishBlitzMatch(room, 'time', -1);
        }, countdownMs + blitzDurationMs);
    }

    function finishBlitzMatch(room, reason, forfeitWinnerIdx) {
        if (room.state !== 'playing') return;
        room.state = 'finished';
        clearTimeout(room.startTimer);
        clearTimeout(room.endTimer);
        for (const p of room.players) {
            clearTimeout(p.disconnectTimer);
            p.disconnectTimer = null;
        }

        if (room.players.length < 2) {
            rooms.delete(room.code);
            return;
        }

        const s0 = room.players[0].core.getState();
        const s1 = room.players[1].core.getState();

        // Both disconnected -> expire abandoned room without awarding a win
        if (!room.players[0].ws && !room.players[1].ws) {
            rooms.delete(room.code);
            return;
        }

        let winnerIdx = -1; // -1 = draw
        if (reason === 'forfeit' && (forfeitWinnerIdx === 0 || forfeitWinnerIdx === 1)) {
            winnerIdx = forfeitWinnerIdx;
        } else if (s0.score > s1.score) {
            winnerIdx = 0;
        } else if (s1.score > s0.score) {
            winnerIdx = 1;
        }

        if (winnerIdx === 0) room.tally[0]++;
        else if (winnerIdx === 1) room.tally[1]++;

        const stats = [
            { nickname: room.players[0].nickname, score: s0.score, lines: s0.totalLines, resets: s0.resets },
            { nickname: room.players[1].nickname, score: s1.score, lines: s1.totalLines, resets: s1.resets },
        ];

        for (let i = 0; i < 2; i++) {
            const opp = 1 - i;
            const result = winnerIdx === -1 ? 'draw' : winnerIdx === i ? 'win' : 'loss';
            wsSend(room.players[i].ws, {
                t: 'match_end',
                matchId: room.matchId,
                reason,
                result,
                self: stats[i],
                opponent: stats[opp],
                tally: { self: room.tally[i], opponent: room.tally[opp] },
            });
        }
    }

    httpServer.on('upgrade', (req, socket, head) => {
        const url = new URL(req.url, 'http://localhost');
        // Reject tokens in WS URL query string (Astra R2 P0)
        if (url.searchParams.has('token')) {
            socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
            socket.destroy();
            return;
        }
        const path = url.pathname.replace(/^\/block-blaster/, '');
        if (path !== '/ws') {
            socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
            socket.destroy();
            return;
        }
        wss.handleUpgrade(req, socket, head, (ws) => {
            wss.emit('connection', ws, req);
        });
    });

    wss.on('connection', (ws) => {
        const client = {
            authed: false,
            playerId: null,
            nickname: 'Player',
            roomCode: null,
        };

        const authTimeout = setTimeout(() => {
            if (!client.authed) {
                wsSend(ws, { t: 'error', message: 'Authentication timeout' });
                ws.close(4001, 'Auth timeout');
            }
        }, 5000);

        ws.on('message', (raw) => {
            let msg;
            try {
                msg = JSON.parse(raw.toString('utf8'));
            } catch {
                return;
            }
            if (!msg || typeof msg.t !== 'string') return;

            if (msg.t === 'ping') {
                return wsSend(ws, { t: 'pong', clientTs: msg.clientTs, serverTs: Date.now() });
            }

            if (!client.authed) {
                if (msg.t !== 'auth' || typeof msg.token !== 'string' || !TOKEN_RE.test(msg.token)) {
                    wsSend(ws, { t: 'error', message: 'Valid auth message required first' });
                    ws.close(4002, 'Unauthorized');
                    return;
                }
                clearTimeout(authTimeout);
                client.authed = true;
                client.playerId = hashPlayer(msg.token);
                const nick = typeof msg.nickname === 'string' ? msg.nickname.normalize('NFC').trim() : '';
                client.nickname = NICKNAME_RE.test(nick) ? nick : 'Player';
                return wsSend(ws, { t: 'authed', serverTs: Date.now() });
            }

            if (msg.t === 'create_room') {
                const nick = typeof msg.nickname === 'string' ? msg.nickname.normalize('NFC').trim() : '';
                if (NICKNAME_RE.test(nick)) client.nickname = nick;
                // Prune stale rooms
                const now = Date.now();
                for (const [k, r] of rooms) {
                    if (now - r.updatedAt > ROOM_TTL_MS) rooms.delete(k);
                }
                const code = generateRoomCode();
                const room = {
                    code,
                    state: 'lobby',
                    matchId: null,
                    seed: 0,
                    startsAt: 0,
                    endsAt: 0,
                    tally: [0, 0],
                    updatedAt: now,
                    startTimer: null,
                    endTimer: null,
                    players: [
                        {
                            playerId: client.playerId,
                            nickname: client.nickname,
                            ws,
                            ready: false,
                            rematch: false,
                            core: null,
                            lastSeq: 0,
                            revision: 0,
                            lockedUntil: 0,
                            disconnectTimer: null,
                        },
                    ],
                };
                rooms.set(code, room);
                client.roomCode = code;
                return broadcastRoom(room);
            }

            if (msg.t === 'join_room' || msg.t === 'rejoin') {
                const code = String(msg.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
                const room = rooms.get(code);
                if (!room) return wsSend(ws, { t: 'error', message: 'Room not found' });
                room.updatedAt = Date.now();

                const nick = typeof msg.nickname === 'string' ? msg.nickname.normalize('NFC').trim() : '';
                if (NICKNAME_RE.test(nick)) client.nickname = nick;

                const existingIdx = room.players.findIndex((p) => p.playerId === client.playerId);
                if (existingIdx >= 0) {
                    const p = room.players[existingIdx];
                    clearTimeout(p.disconnectTimer);
                    p.disconnectTimer = null;
                    p.ws = ws;
                    client.roomCode = code;
                    if (room.state === 'playing') {
                        // Restore authoritative snapshot, sequence, remaining slots & unlock timestamp!
                        wsSend(ws, {
                            t: 'countdown',
                            matchId: room.matchId,
                            seed: room.seed,
                            startsAt: room.startsAt,
                            endsAt: room.endsAt,
                        });
                        wsSend(ws, buildStatePacket(room, existingIdx, true));
                        const oppIdx = 1 - existingIdx;
                        if (room.players[oppIdx]) {
                            wsSend(ws, buildStatePacket(room, oppIdx, false));
                        }
                    } else {
                        broadcastRoom(room);
                    }
                    return;
                }

                if (room.players.length >= 2 || room.state !== 'lobby') {
                    return wsSend(ws, { t: 'error', message: 'Room is full or already in progress' });
                }

                room.players.push({
                    playerId: client.playerId,
                    nickname: client.nickname,
                    ws,
                    ready: false,
                    rematch: false,
                    core: null,
                    lastSeq: 0,
                    revision: 0,
                    lockedUntil: 0,
                    disconnectTimer: null,
                });
                client.roomCode = code;
                return broadcastRoom(room);
            }

            const room = client.roomCode ? rooms.get(client.roomCode) : null;
            if (!room) return;
            const seatIdx = room.players.findIndex((p) => p.playerId === client.playerId);
            if (seatIdx < 0) return;
            const player = room.players[seatIdx];
            room.updatedAt = Date.now();

            if (msg.t === 'ready' && room.state === 'lobby') {
                player.ready = !!msg.ready;
                broadcastRoom(room);
                if (room.players.length === 2 && room.players[0].ready && room.players[1].ready) {
                    startBlitzMatch(room);
                }
                return;
            }

            if (msg.t === 'rematch' && room.state === 'finished') {
                player.rematch = true;
                if (room.players.length === 2 && room.players[0].rematch && room.players[1].rematch) {
                    startBlitzMatch(room);
                }
                return;
            }

            if (msg.t === 'leave') {
                client.roomCode = null;
                if (room.state === 'playing') {
                    finishBlitzMatch(room, 'forfeit', 1 - seatIdx);
                } else {
                    room.players.splice(seatIdx, 1);
                    if (room.players.length === 0) rooms.delete(room.code);
                    else broadcastRoom(room);
                }
                return;
            }

            // Authoritative placement handler
            if (msg.t === 'place' && room.state === 'playing') {
                if (msg.matchId !== room.matchId) return; // reject stale match packets
                const seq = Number(msg.seq) | 0;
                if (seq <= 0) return;

                // Duplicate/already-processed seq -> idempotent snapshot resync, never double-score!
                if (seq <= player.lastSeq) {
                    return wsSend(ws, buildStatePacket(room, seatIdx, true));
                }

                const now = Date.now();
                // Reject moves before countdown finishes, after match deadline, or during 2s reset lock
                if (now < room.startsAt || now >= room.endsAt || now < player.lockedUntil) {
                    return wsSend(ws, buildStatePacket(room, seatIdx, true));
                }

                const curState = player.core.getState();
                const trayIndex = Number(msg.trayIndex) | 0;
                const slot = Number(msg.slot) | 0;
                const x = Number(msg.x) | 0;
                const y = Number(msg.y) | 0;

                if (trayIndex !== curState.trayIndex || slot < 0 || slot > 2 || x < 0 || x > 7 || y < 0 || y > 7) {
                    return wsSend(ws, buildStatePacket(room, seatIdx, true));
                }

                const { outcome } = player.core.place(slot, x, y, false);
                if (!outcome.valid) {
                    return wsSend(ws, buildStatePacket(room, seatIdx, true));
                }

                player.lastSeq = seq;
                player.revision++;
                if (outcome.blitzReset) {
                    player.lockedUntil = now + BLITZ_RESET_LOCK_MS;
                }

                wsSend(player.ws, buildStatePacket(room, seatIdx, true));
                const opp = room.players[1 - seatIdx];
                if (opp && opp.ws) {
                    wsSend(opp.ws, buildStatePacket(room, seatIdx, false));
                }
            }
        });

        ws.on('close', () => {
            clearTimeout(authTimeout);
            const room = client.roomCode ? rooms.get(client.roomCode) : null;
            if (!room) return;
            const seatIdx = room.players.findIndex((p) => p.playerId === client.playerId);
            if (seatIdx < 0) return;
            const player = room.players[seatIdx];
            if (player.ws !== ws) return;
            player.ws = null;

            if (room.state === 'playing') {
                // 15-second reconnect grace window (preserving original lockedUntil!)
                player.disconnectTimer = setTimeout(() => {
                    if (room.state !== 'playing') return;
                    if (!room.players[0].ws && !room.players[1].ws) {
                        rooms.delete(room.code);
                    } else if (!player.ws) {
                        finishBlitzMatch(room, 'forfeit', 1 - seatIdx);
                    }
                }, reconnectGraceMs);
            } else {
                room.players.splice(seatIdx, 1);
                if (room.players.length === 0) rooms.delete(room.code);
                else broadcastRoom(room);
            }
        });
    });

    return {
        httpServer,
        wss,
        rooms,
        close: () =>
            new Promise((resolve) => {
                for (const r of rooms.values()) {
                    clearTimeout(r.startTimer);
                    clearTimeout(r.endTimer);
                    for (const p of r.players) clearTimeout(p.disconnectTimer);
                }
                for (const c of wss.clients) {
                    try { c.terminate(); } catch {}
                }
                wss.close(() => {
                    httpServer.closeAllConnections?.();
                    httpServer.close(() => resolve());
                });
            }),
    };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const stateDir = process.env.STATE_DIRECTORY;
    if (!stateDir) throw new Error('Set STATE_DIRECTORY to a private, writable directory');
    const port = Number(process.env.PORT || 18768);
    const host = process.env.HOST || '127.0.0.1';
    const srv = await createBlockBlasterServer({ stateDir });
    srv.httpServer.listen(port, host, () => {
        console.log(`Block Blaster server listening on http://${host}:${port}`);
    });
}
