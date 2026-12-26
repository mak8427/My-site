// Thin, zero-dependency bridge to the Rust-compiled block_blaster_core.wasm engine.
// Works identically in both browser (fetch / instantiateStreaming) and Node.js (Buffer / Uint8Array).

export const MODE_CLASSIC = 0;
export const MODE_DAILY = 1;
export const MODE_BLITZ = 2;

export const DEAL_WITNESSED = 0;
export const DEAL_PROVEN_IMPOSSIBLE = 1;
export const DEAL_BUDGET_EXHAUSTED = 2;

export const NUM_PIECES = 37;

export class CoreEngine {
    constructor(instance) {
        this.instance = instance;
        this.exports = instance.exports;
        this.memory = this.exports.memory;
        this.statePtr = this.exports.bb_state_ptr();
        this.colorsPtr = this.exports.bb_colors_ptr();
        this.replayPtr = this.exports.bb_replay_buf_ptr();
        this.dailyPtr = this.exports.bb_daily_buf_ptr();
        this.pieceMetaPtr = this.exports.bb_piece_meta_ptr();
        this.pieces = this._readPieces();
    }

    _u32() {
        return new Uint32Array(this.memory.buffer);
    }

    _u8() {
        return new Uint8Array(this.memory.buffer);
    }

    _readPieces() {
        const u32 = this._u32();
        const base = this.pieceMetaPtr >>> 2;
        const list = new Array(NUM_PIECES);
        for (let i = 0; i < NUM_PIECES; i++) {
            const w0 = u32[base + i * 4];
            const w1 = u32[base + i * 4 + 1];
            const maskLo = u32[base + i * 4 + 2] >>> 0;
            const maskHi = u32[base + i * 4 + 3] >>> 0;
            const id = w0 & 0xff;
            const family = (w0 >>> 8) & 0xff;
            const width = (w0 >>> 16) & 0xff;
            const height = (w0 >>> 24) & 0xff;
            const cells = w1 & 0xff;
            const bulky = ((w1 >>> 8) & 0xff) !== 0;
            const coords = [];
            for (let y = 0; y < height; y++) {
                for (let x = 0; x < width; x++) {
                    const bit = y * 8 + x;
                    const set = bit < 32 ? ((maskLo >>> bit) & 1) : ((maskHi >>> (bit - 32)) & 1);
                    if (set) coords.push([x, y]);
                }
            }
            list[i] = { id, family, width, height, cells, bulky, maskLo, maskHi, coords };
        }
        return list;
    }

    init(mode, seed) {
        this.exports.bb_init(mode >>> 0, seed >>> 0);
        return this.getState();
    }

    initCustom(seed, boardLo, boardHi) {
        this.exports.bb_init_custom(seed >>> 0, boardLo >>> 0, boardHi >>> 0);
        return this.getState();
    }

    getState() {
        const u32 = this._u32();
        const u8 = this._u8();
        const s = this.statePtr >>> 2;
        const cellColors = new Uint8Array(64);
        const trayStartColors = new Uint8Array(64);
        cellColors.set(u8.subarray(this.colorsPtr, this.colorsPtr + 64));
        trayStartColors.set(u8.subarray(this.colorsPtr + 64, this.colorsPtr + 128));
        const unpackStep = (v) => ({
            slot: v & 0xff,
            x: (v >>> 8) & 0xff,
            y: (v >>> 16) & 0xff,
        });
        return {
            rulesVersion: u32[s + 0],
            mode: u32[s + 1],
            seed: u32[s + 2] >>> 0,
            boardLo: u32[s + 3] >>> 0,
            boardHi: u32[s + 4] >>> 0,
            score: u32[s + 5] >>> 0,
            streak: u32[s + 6],
            maxStreak: u32[s + 7],
            fuse: u32[s + 8],
            multQuarter: u32[s + 9],
            totalLines: u32[s + 10],
            placements: u32[s + 11],
            trayIndex: u32[s + 12],
            remainingMask: u32[s + 13],
            tray: [u32[s + 14], u32[s + 15], u32[s + 16]],
            trayColors: [u32[s + 17], u32[s + 18], u32[s + 19]],
            allClears: u32[s + 20],
            resets: u32[s + 21],
            gameOver: u32[s + 22] !== 0,
            dealStatus: u32[s + 23],
            trayStartBoardLo: u32[s + 24] >>> 0,
            trayStartBoardHi: u32[s + 25] >>> 0,
            witness: [unpackStep(u32[s + 26]), unpackStep(u32[s + 27]), unpackStep(u32[s + 28])],
            undoCount: u32[s + 29],
            rngState: u32[s + 30] >>> 0,
            cosmeticRngState: u32[s + 31] >>> 0,
            cellColors,
            trayStartColors,
        };
    }

    preview(slot, x, y) {
        const ok = this.exports.bb_preview(slot >>> 0, x >>> 0, y >>> 0);
        const u32 = this._u32();
        const s = this.statePtr >>> 2;
        return {
            valid: ok !== 0,
            lines: u32[s + 33],
            clearedRows: u32[s + 34],
            clearedCols: u32[s + 35],
            clearedMaskLo: u32[s + 36] >>> 0,
            clearedMaskHi: u32[s + 37] >>> 0,
            allClear: u32[s + 38] !== 0,
            pointsGained: u32[s + 39] >>> 0,
            nextStreak: u32[s + 40],
            nextFuse: u32[s + 41],
            nextMultQuarter: u32[s + 42],
        };
    }

    place(slot, x, y, recordUndo = false) {
        const ok = this.exports.bb_place(slot >>> 0, x >>> 0, y >>> 0, recordUndo ? 1 : 0);
        const u32 = this._u32();
        const s = this.statePtr >>> 2;
        const outcome = {
            valid: ok !== 0,
            lines: u32[s + 45],
            clearedRows: u32[s + 46],
            clearedCols: u32[s + 47],
            clearedMaskLo: u32[s + 48] >>> 0,
            clearedMaskHi: u32[s + 49] >>> 0,
            allClear: u32[s + 50] !== 0,
            pointsGained: u32[s + 51] >>> 0,
            trayCompleted: u32[s + 52] !== 0,
            blitzReset: u32[s + 53] !== 0,
            gameOver: u32[s + 54] !== 0,
        };
        return { outcome, state: this.getState() };
    }

    undo() {
        const ok = this.exports.bb_undo();
        return { ok: ok !== 0, state: this.getState() };
    }

    dailyInfo(daySeed) {
        this.exports.bb_daily_info(daySeed >>> 0);
        const u32 = this._u32();
        const d = this.dailyPtr >>> 2;
        const trays = [];
        const colors = [];
        for (let t = 0; t < 10; t++) {
            const tv = u32[d + 2 + t];
            const cv = u32[d + 12 + t];
            trays.push([tv & 0xff, (tv >>> 8) & 0xff, (tv >>> 16) & 0xff]);
            colors.push([cv & 0xff, (cv >>> 8) & 0xff, (cv >>> 16) & 0xff]);
        }
        const witness = [];
        for (let i = 0; i < 30; i++) {
            const w = u32[d + 22 + i];
            witness.push({ slot: w & 0xff, x: (w >>> 8) & 0xff, y: (w >>> 16) & 0xff });
        }
        return { seed: u32[d + 0] >>> 0, nonce: u32[d + 1] >>> 0, trays, colors, witness };
    }

    blitzTray(matchSeed, trayIndex) {
        const v = this.exports.bb_blitz_tray(matchSeed >>> 0, trayIndex >>> 0) >>> 0;
        return {
            tray: [v & 0x3f, (v >>> 6) & 0x3f, (v >>> 12) & 0x3f],
            colors: [(v >>> 18) & 7, (v >>> 21) & 7, (v >>> 24) & 7],
        };
    }

    verifyReplay(mode, seed, moves) {
        if (!Array.isArray(moves) || moves.length > 4096) {
            return { valid: false, terminal: false, score: 0, lines: 0, placements: 0, maxStreak: 0, allClears: 0, resets: 0 };
        }
        const u8 = this._u8();
        const base = this.replayPtr;
        for (let i = 0; i < moves.length; i++) {
            const m = moves[i];
            if (!Array.isArray(m) || m.length !== 3) {
                return { valid: false, terminal: false, score: 0, lines: 0, placements: 0, maxStreak: 0, allClears: 0, resets: 0 };
            }
            const slot = m[0] | 0;
            const x = m[1] | 0;
            const y = m[2] | 0;
            if (slot < 0 || slot > 2 || x < 0 || x > 7 || y < 0 || y > 7) {
                return { valid: false, terminal: false, score: 0, lines: 0, placements: 0, maxStreak: 0, allClears: 0, resets: 0 };
            }
            u8[base + i * 3] = slot;
            u8[base + i * 3 + 1] = x;
            u8[base + i * 3 + 2] = y;
        }
        this.exports.bb_verify_replay(mode >>> 0, seed >>> 0, moves.length >>> 0);
        const u32 = this._u32();
        const s = this.statePtr >>> 2;
        return {
            valid: u32[s + 56] !== 0,
            terminal: u32[s + 57] !== 0,
            score: u32[s + 58] >>> 0,
            lines: u32[s + 59] >>> 0,
            placements: u32[s + 60] >>> 0,
            maxStreak: u32[s + 61],
            allClears: u32[s + 62],
            resets: u32[s + 63],
        };
    }

    syncBlitz(snap) {
        this.exports.bb_sync_blitz(
            snap.seed >>> 0,
            snap.boardLo >>> 0,
            snap.boardHi >>> 0,
            snap.score >>> 0,
            snap.streak >>> 0,
            snap.maxStreak >>> 0,
            snap.fuse >>> 0,
            snap.lines >>> 0,
            snap.placements >>> 0,
            snap.trayIndex >>> 0,
            snap.remainingMask >>> 0,
            snap.allClears >>> 0,
            snap.resets >>> 0,
        );
        return this.getState();
    }
}

export async function loadCoreFromUrl(url) {
    let instance;
    if (typeof WebAssembly.instantiateStreaming === 'function') {
        try {
            const resp = await fetch(url);
            if (!resp.ok) throw new Error(`Failed to fetch WASM (${resp.status})`);
            const res = await WebAssembly.instantiateStreaming(resp, {});
            instance = res.instance;
        } catch {
            const resp = await fetch(url);
            const buf = await resp.arrayBuffer();
            const res = await WebAssembly.instantiate(buf, {});
            instance = res.instance;
        }
    } else {
        const resp = await fetch(url);
        const buf = await resp.arrayBuffer();
        const res = await WebAssembly.instantiate(buf, {});
        instance = res.instance;
    }
    return new CoreEngine(instance);
}

export async function loadCoreFromBytes(bytes) {
    const res = await WebAssembly.instantiate(bytes, {});
    return new CoreEngine(res.instance);
}

export function isBitSet(lo, hi, bit) {
    return bit < 32 ? (((lo >>> bit) & 1) !== 0) : (((hi >>> (bit - 32)) & 1) !== 0);
}

export function dayKeyToSeed(dayKey) {
    // Deterministic 32-bit FNV-1a hash of UTC YYYY-MM-DD string.
    let h = 0x811c9dc5;
    for (let i = 0; i < dayKey.length; i++) {
        h ^= dayKey.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
}

export function getUtcDayKey(nowMs = Date.now()) {
    return new Date(nowMs).toISOString().slice(0, 10);
}
