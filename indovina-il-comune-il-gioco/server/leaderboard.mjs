import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync, renameSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {replayRun} from '../js/ranked-run.js';
import {sanitizeNickname, isProfaneName, generateAnimalNickname} from '../js/name-filter.js';

const read = file => JSON.parse(readFileSync(file, 'utf8'));
const data = file => read(new URL('../' + file, import.meta.url));
const provinces = new Map(data('data/provinces-manifest.json').provinces.map(p => [p.provinceCode, p]));
const top = 20;
const maxBytes = 24 * 1024;

function load(file) {
    try { return read(file); }
    catch (error) {
        if (error.code === 'ENOENT') return [];
        throw error;
    }
}

// One process owns the board. Synchronous read/modify/rename keeps updates atomic.
// Only the top 20 rows per province persist, never the submitted replay or token.
export function leaderboard(directory) {
    const limits = new Map();
    function allowed(ip) {
        const now = Date.now();
        if (limits.size > 5000) {
            for (const [key, value] of limits) if (value.until < now) limits.delete(key);
            if (limits.size > 5000 && !limits.has(ip)) return false;
        }
        let current = limits.get(ip);
        if (!current || current.until < now) {
            current = {until: now + 60000, count: 0};
            limits.set(ip, current);
        }
        return ++current.count <= 20;
    }
    return createServer({requestTimeout: 10000, headersTimeout: 10000}, async (req, res) => {
        function reply(status, body = {}) {
            res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8',
                'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'});
            res.end(JSON.stringify(body));
        }
        try {
            const url = new URL(req.url, 'http://localhost');
            const province = provinces.get(url.searchParams.get('province'));
            if (url.pathname !== '/scores' || !province) return reply(404);
            const file = join(directory, province.provinceCode + '.json');
            const display = (rows, extra) => reply(200, {
                rows: rows.map(({id, name, score, found}) => ({
                    name: isProfaneName(name) ? generateAnimalNickname(id || name) : name,
                    score,
                    found,
                })),
                ...extra
            });
            if (req.method === 'GET') return display(load(file));
            if (req.method !== 'POST') return reply(405);
            if (req.headers['content-type']?.split(';')[0] !== 'application/json' ||
                req.headers['sec-fetch-site'] === 'cross-site') return reply(403);
            // Apache appends its direct peer to the forwarding chain.
            const ip = req.headers['x-forwarded-for']?.split(',').at(-1).trim() || req.socket.remoteAddress;
            if (!allowed(ip)) return reply(429);
            if (Number(req.headers['content-length']) > maxBytes) return reply(413);
            let size = 0;
            const parts = [];
            for await (const chunk of req) {
                size += chunk.length;
                if (size > maxBytes) return reply(413);
                parts.push(chunk);
            }
            let body;
            try { body = JSON.parse(Buffer.concat(parts).toString()); }
            catch { return reply(400); }
            if (typeof body?.token !== 'string' || !/^[a-f0-9]{32}$/.test(body.token)) return reply(400);
            const id = createHash('sha256').update(province.provinceCode + body.token).digest('hex');
            const rows = load(file);
            const old = rows.findIndex(row => row.id === id);
            let status;
            if (body.remove === true) {
                if (old < 0) return display(rows, {status: 'removed'});
                rows.splice(old, 1);
                status = 'removed';
            } else {
                const check = sanitizeNickname(body.name, id);
                if (!check.ok) return reply(400);
                const name = check.name;
                const entries = new Map(data(province.assets.metadata).municipalities.map(m => [m.istatCode, m]));
                let result;
                try { result = replayRun(entries, body.replay); }
                catch { return reply(422); }
                if (result.score !== body.score) return reply(422);
                if (old >= 0 && rows[old].score >= result.score) {
                    return display(rows, {status: 'kept', rank: old + 1, name: rows[old].name});
                }
                if (old >= 0) rows.splice(old, 1);
                rows.push({id, name, ...result});
                rows.sort((a, b) => b.score - a.score);
                if (rows.length > top && rows.pop().id === id) return display(rows, {status: 'outside', name});
                status = 'posted';
                writeFileSync(file + '.new', JSON.stringify(rows), {mode: 0o600});
                renameSync(file + '.new', file);
                return display(rows, {status, rank: rows.findIndex(row => row.id === id) + 1, name});
            }
            writeFileSync(file + '.new', JSON.stringify(rows), {mode: 0o600});
            renameSync(file + '.new', file);
            display(rows, {status, rank: rows.findIndex(row => row.id === id) + 1});
        } catch (error) {
            console.error('Leaderboard request failed', error.code || error.name);
            if (!res.headersSent) reply(500);
        }
    });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    if (!process.env.STATE_DIRECTORY) throw Error('Set STATE_DIRECTORY to a private, writable directory');
    leaderboard(process.env.STATE_DIRECTORY).listen(18767, '127.0.0.1');
}
