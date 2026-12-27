// Lightweight ES Module Web Worker for offloading Block Blaster Campaign Beam Search planning.
// Mirrors the Rival encounter in its own isolated WASM instance so main-thread rendering stays 60fps.

import { readCampaignSnapshot } from './campaign-bridge.js';

let wasmExports = null;
let wasmMemory = null;
let statePtr = 0;
let colorsPtr = 0;
let cfgPtr = 0;
let loadedWasmUrl = null;
let contestedDeductedScore = 0;
let contestedDeductedPot = 0;

async function ensureWasm(wasmUrl) {
    if (wasmExports && loadedWasmUrl === wasmUrl) {
        return wasmExports;
    }
    const url = wasmUrl || new URL('../dist/block_blaster_core.wasm', import.meta.url).href;
    let instance;
    if (typeof WebAssembly.instantiateStreaming === 'function') {
        try {
            const resp = await fetch(url);
            if (!resp.ok) throw new Error(`Failed to fetch WASM (${resp.status})`);
            const res = await WebAssembly.instantiateStreaming(resp, {});
            instance = res.instance;
        } catch {
            const resp = await fetch(url);
            if (!resp.ok) throw new Error(`Failed to fetch WASM (${resp.status})`);
            const buf = await resp.arrayBuffer();
            const res = await WebAssembly.instantiate(buf, {});
            instance = res.instance;
        }
    } else {
        const resp = await fetch(url);
        if (!resp.ok) throw new Error(`Failed to fetch WASM (${resp.status})`);
        const buf = await resp.arrayBuffer();
        const res = await WebAssembly.instantiate(buf, {});
        instance = res.instance;
    }
    wasmExports = instance.exports;
    wasmMemory = wasmExports.memory;
    statePtr = wasmExports.bb_camp_state_ptr();
    colorsPtr = wasmExports.bb_camp_colors_ptr();
    cfgPtr = wasmExports.bb_camp_cfg_ptr();
    loadedWasmUrl = wasmUrl;
    return wasmExports;
}

function getRivalSnap() {
    const u32 = new Uint32Array(wasmMemory.buffer);
    const u8 = new Uint8Array(wasmMemory.buffer);
    const snap = readCampaignSnapshot(u32, u8, (statePtr >>> 2) + 48, colorsPtr + 64);
    if (contestedDeductedScore > 0) {
        snap.score = Math.max(0, snap.score - contestedDeductedScore);
        snap.potScore = Math.max(0, snap.potScore - contestedDeductedPot);
    }
    return snap;
}

self.onmessage = async (ev) => {
    const msg = ev.data;
    if (!msg || typeof msg !== 'object') return;
    const { id, type } = msg;

    try {
        if (type === 'init') {
            const exp = await ensureWasm(msg.wasmUrl);
            const u32 = new Uint32Array(wasmMemory.buffer);
            const cfgBase = cfgPtr >>> 2;
            const cfgWords = msg.cfgWords || [];
            for (let i = 0; i < 18; i++) {
                u32[cfgBase + i] = (cfgWords[i] ?? 0) >>> 0;
            }
            contestedDeductedScore = 0;
            contestedDeductedPot = 0;
            exp.bb_camp_init_from_buf(msg.useProcedural ? 1 : 0, 1);
            const rivalSnap = getRivalSnap();
            self.postMessage({ type: 'ready', id, rivalSnap });
            return;
        }

        if (type === 'step') {
            if (!wasmExports) {
                throw new Error('Planner worker not initialized');
            }
            const u32Before = new Uint32Array(wasmMemory.buffer);
            const prevTray = u32Before[(statePtr >>> 2) + 48 + 16];

            // Lock Contested Pot inside Rust BEFORE simulation runs so Rival NEVER receives duplicate 250 pts / 8 shards!
            if (typeof msg.playerClaimedPotTray === 'number' && msg.playerClaimedPotTray === prevTray) {
                wasmExports.bb_camp_lock_pot?.(prevTray >>> 0, 1);
            }

            const res = wasmExports.bb_camp_rival_step(
                (msg.personality ?? 0) >>> 0,
                (msg.beamWidth ?? 12) >>> 0,
                (msg.depth ?? 3) >>> 0,
            ) >>> 0;

            const u32 = new Uint32Array(wasmMemory.buffer);
            const s = statePtr >>> 2;
            const valid = (res & 0xff) !== 0;
            const slot = (res >>> 8) & 0xff;
            const x = (res >>> 16) & 0xff;
            const y = (res >>> 24) & 0xff;

            const pointsGained = u32[s + 118] >>> 0;
            const w119 = u32[s + 119];
            const lines = w119 & 0xff;
            const potClaimed = ((w119 >>> 8) & 0xff) !== 0;

            const rivalSnap = getRivalSnap();

            self.postMessage({
                type: 'stepped',
                id,
                move: { valid, slot, x, y },
                rivalSnap,
                pointsGained,
                lines,
                potClaimed,
            });
            return;
        }

        self.postMessage({ type: 'error', id, error: `Unknown message type: ${type}` });
    } catch (err) {
        self.postMessage({
            type: 'error',
            id,
            error: err instanceof Error ? err.message : String(err),
        });
    }
};
