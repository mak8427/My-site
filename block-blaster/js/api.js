// Local persistence + REST API client for Block Blaster.
// Security (Astra R2): player token is NEVER sent in URL query strings; always in X-Player-Token header.

import { normalizeThemeName } from './themes.js';

const STORAGE_PREFIX = 'block-blaster:v1:';
const API_BASE = (() => {
    const params = new URLSearchParams(location.search);
    if (params.get('apiBase')) return params.get('apiBase').replace(/\/$/, '');
    const p = location.pathname.endsWith('/') ? location.pathname : location.pathname + '/';
    return p + 'api';
})();

export function getApiBase() {
    return API_BASE;
}

export function getWsUrl() {
    const params = new URLSearchParams(location.search);
    if (params.get('wsUrl')) return params.get('wsUrl');
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const p = location.pathname.endsWith('/') ? location.pathname : location.pathname + '/';
    return `${proto}//${location.host}${p}ws`;
}

function readJson(key, fallback) {
    try {
        const raw = localStorage.getItem(STORAGE_PREFIX + key);
        return raw ? JSON.parse(raw) : fallback;
    } catch {
        return fallback;
    }
}

function writeJson(key, value) {
    try {
        localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
    } catch {}
}

export function getPlayerToken() {
    try {
        let tok = localStorage.getItem(STORAGE_PREFIX + 'token');
        if (tok && /^[a-f0-9]{32}$/.test(tok)) return tok;
        const bytes = new Uint8Array(16);
        crypto.getRandomValues(bytes);
        tok = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
        localStorage.setItem(STORAGE_PREFIX + 'token', tok);
        return tok;
    } catch {
        return '00000000000000000000000000000001';
    }
}

export function getNickname() {
    return readJson('nickname', '');
}

export function setNickname(name) {
    writeJson('nickname', String(name || '').trim().slice(0, 16));
}

export function getSettings() {
    const browserIt = typeof navigator !== 'undefined' && /^it\b/i.test(navigator.language || '');
    const prefersReduced =
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const merged = {
        theme: 'balatro',
        crt: true,
        colorblind: false,
        sound: true,
        haptics: true,
        reducedMotion: prefersReduced,
        lang: browserIt ? 'it' : 'en',
        ...readJson('settings', {}),
    };
    // Normalize legacy 'midnight' -> 'balatro' after spreading saved settings
    merged.theme = normalizeThemeName(merged.theme);
    if (typeof merged.crt !== 'boolean') merged.crt = true;
    return merged;
}

export function saveSettings(s) {
    writeJson('settings', s);
}

export function getLocalBest(mode, dayKey = '') {
    const key = mode === 'daily' ? `best-daily:${dayKey}` : 'best-classic';
    return Number(readJson(key, 0)) || 0;
}

export function setLocalBest(mode, score, dayKey = '') {
    const key = mode === 'daily' ? `best-daily:${dayKey}` : 'best-classic';
    const cur = getLocalBest(mode, dayKey);
    if (score > cur) {
        writeJson(key, score);
        return { isNew: true, prev: cur, delta: score - cur };
    }
    return { isNew: false, prev: cur, delta: 0 };
}

export function loadSavedClassic() {
    return readJson('saved-classic', null);
}

export function saveClassicRun(data) {
    if (!data) {
        try {
            localStorage.removeItem(STORAGE_PREFIX + 'saved-classic');
        } catch {}
        return;
    }
    writeJson('saved-classic', data);
}

export function loadSavedDaily(dayKey) {
    const d = readJson('saved-daily', null);
    return d && d.dayKey === dayKey ? d : null;
}

export function saveDailyRun(data) {
    writeJson('saved-daily', data);
}

export function loadStageProgress() {
    return readJson('stage-progress', { unlocked: 1, stars: {} });
}

export function saveStageVictory(stageId, stars) {
    const cur = loadStageProgress();
    const prevStars = Number(cur.stars?.[stageId] || 0);
    const next = {
        unlocked: Math.max(cur.unlocked || 1, Math.min(12, stageId + 1)),
        stars: { ...(cur.stars || {}), [stageId]: Math.max(prevStars, stars) },
    };
    writeJson('stage-progress', next);
    return next;
}

export function incrementCareerBounties(delta) {
    const prev = Number(readJson('career-bounties', 0)) || 0;
    const next = prev + delta;
    writeJson('career-bounties', next);
    return next;
}

export function getCareerBounties() {
    return Number(readJson('career-bounties', 0)) || 0;
}

async function apiFetch(path, opts = {}) {
    const headers = {
        'X-Player-Token': getPlayerToken(),
        ...(opts.headers || {}),
    };
    if (opts.body && !headers['Content-Type']) {
        headers['Content-Type'] = 'application/json';
    }
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs || 6500);
    try {
        const res = await fetch(API_BASE + path, {
            method: opts.method || 'GET',
            headers,
            body: opts.body ? JSON.stringify(opts.body) : undefined,
            signal: ctrl.signal,
            cache: 'no-store',
        });
        const data = await res.json().catch(() => ({}));
        return { ok: res.ok, status: res.status, data };
    } catch (err) {
        return { ok: false, status: 0, error: err?.message || 'network', data: {} };
    } finally {
        clearTimeout(timer);
    }
}

export async function requestSession(mode, dayKey) {
    return apiFetch('/session', {
        method: 'POST',
        body: { mode, dayKey },
        timeoutMs: 4000,
    });
}

export async function fetchLeaderboard({ mode = 'classic', period = 'today', dayKey = '' } = {}) {
    const q = new URLSearchParams({ mode, period });
    if (dayKey) q.set('dayKey', dayKey);
    return apiFetch(`/scores?${q.toString()}`, { timeoutMs: 5000 });
}

export async function submitVerifiedScore({ runId, nickname, moves }) {
    return apiFetch('/scores', {
        method: 'POST',
        body: { runId, nickname, moves },
        timeoutMs: 8000,
    });
}

export async function removeMyScores() {
    return apiFetch('/scores/me', {
        method: 'DELETE',
        timeoutMs: 5000,
    });
}
