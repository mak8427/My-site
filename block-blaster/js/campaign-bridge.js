// Isolated Campaign Mode Engine Bridge for Block Blaster (Rust WASM + Planner Web Worker).
// Zero mutations to Classic/Daily/Blitz exports; reads/writes CAMP_STATE_BUF and CAMP_COLOR_BUF directly.

// Objective kinds (matching rust/src/campaign/state.rs)
export const OBJ = Object.freeze({
    SCORE: 0,
    LINES: 1,
    STREAK: 2,
    CROSS: 3,
    RELICS: 4,
    ALL_CLEAR: 5,
    BOSS_HP: 6,
    RIVAL_RACE: 7,
});

// Boss kinds (matching rust/src/campaign/state.rs)
export const BOSS = Object.freeze({
    NONE: 0,
    PIT_BOSS: 1,
    ROULETTE_QUEEN: 2,
    MIRROR_DEALER: 3,
    ISA: 4,
    CAWA: 5,
    ARI: 6,
    DADA: 7,
    STEFANO: 8,
    ICO: 9,
    FERDI: 10,
    MATY: 11,
});

// Friends Boss last-step event bitflags (matching rust/src/campaign/state.rs)
export const EV = Object.freeze({
    TELEGRAPH: 1 << 0,
    ACTION: 1 << 1,
    FIZZLE: 1 << 2,
    COUNTER: 1 << 3,
    PHASE: 1 << 4,
    SUCCESS: 1 << 5,
    FAIL: 1 << 6,
    RUSH: 1 << 7,
    FREEZE: 1 << 8,
    DROP_OPEN: 1 << 9,
    CHAIN: 1 << 10,
    STRIKE: 1 << 11,
    WHEEL: 1 << 12,
    CRACK: 1 << 13,
});

// Wager modifier bitflags (matching rust/src/campaign/state.rs)
export const WAGER = Object.freeze({
    BRITTLE_FUSE: 1 << 0,
    HEAVY_FREIGHT: 1 << 1,
    SEALED_RELICS: 1 << 2,
    NARROW_HORIZON: 1 << 3,
    PRECISION: 1 << 4,
    ALT_CURRENT: 1 << 5,
});

// Active skill IDs (matching rust/src/campaign/state.rs)
export const SKILL = Object.freeze({
    NONE: 0,
    PIVOT: 1,
    MORTAR: 2,
    CHISEL: 3,
    DETONATE: 4,
    EXCHANGE: 5,
    MIDAS: 6,
});

// Support gem bitflags (matching rust/src/campaign/state.rs)
export const SUP = Object.freeze({
    ECONOMY: 1 << 0,
    PRECISION: 1 << 1,
    REFLECTION: 1 << 2,
    ECHO: 1 << 3,
    GILDED_EDGE: 1 << 4,
    CAST_ON_CROSS: 1 << 5,
});

// Encounter outcome enum (matching rust/src/campaign/state.rs)
export const OUTCOME = Object.freeze({
    PLAYING: 0,
    PASSED: 1,
    JACKPOT: 2,
    FAILED: 3,
    RACE_DONE: 4,
});

// Beam planner AI personalities (matching rust/src/campaign/planner.rs)
export const AI = Object.freeze({
    GREEDY: 0,
    COMBO: 1,
    SPACE: 2,
    RELIC: 3,
    COACH: 4,
    GAMBIT: 5,
});

const atlasCache = new Map();

/**
 * Parse a binary BBAT Atlas seed bank buffer (16-byte header + N x 8-byte entries).
 * Matches rust/src/bin/calibrate_atlas.rs exactly.
 */
export function parseAtlasSeedsBuffer(arrayBuffer) {
    const view = ArrayBuffer.isView(arrayBuffer)
        ? new DataView(arrayBuffer.buffer, arrayBuffer.byteOffset, arrayBuffer.byteLength)
        : new DataView(arrayBuffer);
    if (view.byteLength < 16) {
        throw new Error('Invalid Atlas seed bank: buffer too small');
    }
    const magic = String.fromCharCode(
        view.getUint8(0),
        view.getUint8(1),
        view.getUint8(2),
        view.getUint8(3),
    );
    if (magic !== 'BBAT') {
        throw new Error(`Invalid Atlas seed bank magic: ${magic}`);
    }
    const version = view.getUint16(4, true);
    const headerCount = view.getUint16(6, true);
    const maxAvail = Math.floor((view.byteLength - 16) / 8);
    const count = Math.min(headerCount, maxAvail);
    const entries = new Array(count);

    let off = 16;
    for (let i = 0; i < count; i++, off += 8) {
        const seed = view.getUint32(off, true) >>> 0;
        const packed0 = view.getUint8(off + 4);
        const difficulty = view.getUint8(off + 5);
        const skillDelta = view.getUint8(off + 6);
        const flags = view.getUint8(off + 7);
        entries[i] = {
            seed,
            chapter: packed0 & 0x03,
            obj: (packed0 >>> 2) & 0x0f,
            difficulty,
            skillDelta,
            motifHint: flags & 0x0f,
            wagerHint: (flags >>> 4) & 0x0f,
        };
    }

    return { version, count, entries };
}

/**
 * Fetch and cache the prevalidated Atlas seed bank.
 */
export async function loadAtlasSeeds(url = 'dist/atlas-seeds.bin') {
    if (atlasCache.has(url)) {
        return atlasCache.get(url);
    }
    const promise = (async () => {
        const resp = await fetch(url);
        if (!resp.ok) {
            throw new Error(`Failed to fetch Atlas seeds (${resp.status}): ${url}`);
        }
        const buf = await resp.arrayBuffer();
        return parseAtlasSeedsBuffer(buf);
    })();
    atlasCache.set(url, promise);
    try {
        const parsed = await promise;
        atlasCache.set(url, parsed);
        return parsed;
    } catch (err) {
        atlasCache.delete(url);
        throw err;
    }
}

/**
 * Read a 48-u32 CampaignState slice + 64-byte cell color slice from WASM memory.
 * Pass `scratchBaseWord` (the player buffer base word) when reading the player state to include
 * player-only scratch words [124..127].
 * Shared by CampaignBridge and planner-worker.js.
 */
export function readCampaignSnapshot(u32, u8, stateBaseWord, colorBaseByte, scratchBaseWord = null) {
    const b = stateBaseWord;
    const w18 = u32[b + 18];
    const w19 = u32[b + 19];
    const w20 = u32[b + 20];
    const w21 = u32[b + 21];
    const w23 = u32[b + 23];
    const w24 = u32[b + 24];
    const w25 = u32[b + 25];
    const w29 = u32[b + 29];
    const w30 = u32[b + 30];
    const w33 = u32[b + 33];
    const w34 = u32[b + 34];
    const w35 = u32[b + 35];
    const w36 = u32[b + 36];
    const w37 = u32[b + 37];
    const w38 = u32[b + 38];
    const w45 = u32[b + 45];
    const w46 = u32[b + 46];
    const w47 = u32[b + 47];

    const hasScratch = typeof scratchBaseWord === 'number';
    const w127 = hasScratch ? (u32[scratchBaseWord + 127] >>> 0) : 0;

    const boss = {
        hazardLo: u32[b + 39] >>> 0,
        hazardHi: u32[b + 40] >>> 0,
        armorLo: u32[b + 41] >>> 0,
        armorHi: u32[b + 42] >>> 0,
        marksLo: u32[b + 43] >>> 0,
        marksHi: u32[b + 44] >>> 0,
        phase: w45 & 0xff,
        gauge: (w45 >>> 8) & 0xff,
        pending: (w45 >>> 16) & 0xff,
        arg: (w45 >>> 24) & 0xff,
        count: w46 & 0xff,
        flags: (w46 >>> 8) & 0xff,
        laneA: (w46 >>> 16) & 0xff,
        laneB: (w46 >>> 24) & 0xff,
        events: w47 & 0xffff,
        eventArg: (w127 >>> 16) & 0xff,
        eventMaskLo: hasScratch ? (u32[scratchBaseWord + 124] >>> 0) : 0,
        eventMaskHi: hasScratch ? (u32[scratchBaseWord + 125] >>> 0) : 0,
        dmgPct: (w47 >>> 16) & 0xffff,
        dmgLeft: (w127 >>> 8) & 0xff,
        deadline: w127 & 0xff,
        rivalBonus: hasScratch ? (u32[scratchBaseWord + 126] >>> 0) : 0,
    };

    const cellColors = new Uint8Array(64);
    cellColors.set(u8.subarray(colorBaseByte, colorBaseByte + 64));

    return {
        boardLo: u32[b + 0] >>> 0,
        boardHi: u32[b + 1] >>> 0,
        relicsLo: u32[b + 2] >>> 0,
        relicsHi: u32[b + 3] >>> 0,
        gildedLo: u32[b + 4] >>> 0,
        gildedHi: u32[b + 5] >>> 0,
        score: u32[b + 6] >>> 0,
        bossHp: u32[b + 7] >>> 0,
        bossMaxHp: u32[b + 8] >>> 0,
        streak: u32[b + 9],
        maxStreak: u32[b + 10],
        fuse: u32[b + 11],
        multQuarter: u32[b + 12],
        totalLines: u32[b + 13],
        placements: u32[b + 14],
        maxPlacements: u32[b + 15],
        trayIndex: u32[b + 16],
        remainingMask: u32[b + 17],
        tray: [w18 & 0xff, (w18 >>> 8) & 0xff, (w18 >>> 16) & 0xff],
        trayColors: [w19 & 0xff, (w19 >>> 8) & 0xff, (w19 >>> 16) & 0xff],
        nextTray: [w20 & 0xff, (w20 >>> 8) & 0xff, (w20 >>> 16) & 0xff],
        nextTrayColors: [w21 & 0xff, (w21 >>> 8) & 0xff, (w21 >>> 16) & 0xff],
        previewCount: u32[b + 22],
        holdPiece: w23 & 0xff,
        holdColor: (w23 >>> 8) & 0xff,
        holdUsedThisTray: ((w23 >>> 16) & 0xff) !== 0,
        redealUsed: ((w23 >>> 24) & 0xff) !== 0,
        energy: w24 & 0xff,
        maxEnergy: (w24 >>> 8) & 0xff,
        castsUsed: (w24 >>> 16) & 0xff,
        maxCasts: (w24 >>> 24) & 0xff,
        castThisTurn: (w25 & 0xff) !== 0,
        fuseShieldsLeft: (w25 >>> 8) & 0xff,
        suppEnergyGained: (w25 >>> 16) & 0xff,
        outcome: (w25 >>> 24) & 0xff,
        objectiveValue: u32[b + 26] >>> 0,
        passTarget: u32[b + 27] >>> 0,
        jackpotTarget: u32[b + 28] >>> 0,
        objectiveKind: w29 & 0xff,
        bossKind: (w29 >>> 8) & 0xff,
        hotQuadrant: (w29 >>> 16) & 0xff,
        activeWagers: (w29 >>> 24) & 0xff,
        contestedRow: w30 & 0xff,
        contestedCol: (w30 >>> 8) & 0xff,
        contestedClaimed: ((w30 >>> 16) & 0xff) !== 0,
        potRowClaimed: ((w30 >>> 24) & 1) !== 0,
        potColClaimed: ((w30 >>> 25) & 1) !== 0,
        potScore: u32[b + 31] >>> 0,
        overflowShards: u32[b + 32],
        relicsCleared: w33 & 0xff,
        relicsInitial: (w33 >>> 8) & 0xff,
        crossClears: (w33 >>> 16) & 0xff,
        allClears: (w33 >>> 24) & 0xff,
        canCastA: (w34 & 0xff) !== 0,
        canCastB: ((w34 >>> 8) & 0xff) !== 0,
        costA: (w34 >>> 16) & 0xff,
        costB: (w34 >>> 24) & 0xff,
        skillA: w35 & 0xff,
        skillASup: (w35 >>> 8) & 0xff,
        skillB: (w35 >>> 16) & 0xff,
        skillBSup: (w35 >>> 24) & 0xff,
        redealTray: [w36 & 0xff, (w36 >>> 8) & 0xff, (w36 >>> 16) & 0xff],
        redealColors: [w37 & 0xff, (w37 >>> 8) & 0xff, (w37 >>> 16) & 0xff],
        hasHold: (w38 & 0xff) !== 0,
        hasRedeal: ((w38 >>> 8) & 0xff) !== 0,
        canChaosReroll: ((w38 >>> 16) & 0xff) !== 0,
        boss,
        cellColors,
    };
}

/**
 * Pack EncounterConfig and BuildConfig into an 18-word Uint32Array matching
 * `bb_camp_init_from_buf` in rust/src/campaign/wasm_exports.rs.
 */
export function packEncounterConfig(encCfg = {}, buildCfg = {}) {
    const words = new Uint32Array(18);
    const seed = (encCfg.seed ?? 1) >>> 0;
    const chapter = (encCfg.chapter ?? 1) & 0xff;
    const objectiveKind = (encCfg.objectiveKind ?? encCfg.objective_kind ?? OBJ.SCORE) & 0xff;
    const wagerFlags = (encCfg.wagerFlags ?? encCfg.wager_flags ?? 0) & 0xff;
    const bossKind = (encCfg.bossKind ?? encCfg.boss_kind ?? BOSS.NONE) & 0xff;

    const passTarget = (encCfg.passTarget ?? encCfg.pass_target ?? 0) >>> 0;
    const jackpotTarget = (encCfg.jackpotTarget ?? encCfg.jackpot_target ?? 0) >>> 0;
    const maxPlacements = (encCfg.maxPlacements ?? encCfg.max_placements ?? 30) >>> 0;
    const bossHp = (encCfg.bossHp ?? encCfg.boss_hp ?? 0) >>> 0;

    const initialBoardLo = (encCfg.initialBoardLo ?? encCfg.initial_board_lo ?? 0) >>> 0;
    const initialBoardHi = (encCfg.initialBoardHi ?? encCfg.initial_board_hi ?? 0) >>> 0;
    const initialRelicsLo = (encCfg.initialRelicsLo ?? encCfg.initial_relics_lo ?? 0) >>> 0;
    const initialRelicsHi = (encCfg.initialRelicsHi ?? encCfg.initial_relics_hi ?? 0) >>> 0;
    const bossParam = (encCfg.bossParam ?? encCfg.boss_param ?? 0) >>> 0;
    const initialHazardLo = (encCfg.initialHazardLo ?? encCfg.initial_hazard_lo ?? 0) >>> 0;
    const initialHazardHi = (encCfg.initialHazardHi ?? encCfg.initial_hazard_hi ?? 0) >>> 0;
    const initialArmorLo = (encCfg.initialArmorLo ?? encCfg.initial_armor_lo ?? 0) >>> 0;
    const initialArmorHi = (encCfg.initialArmorHi ?? encCfg.initial_armor_hi ?? 0) >>> 0;

    const insight = (buildCfg.insight ?? 2) & 0xff;
    const resolve = (buildCfg.resolve ?? 0) & 0xff;
    const focus = (buildCfg.focus ?? 2) & 0xff;
    const hasHold = Boolean(buildCfg.hasHold ?? buildCfg.has_hold ?? false);
    const hasRedeal = Boolean(buildCfg.hasRedeal ?? buildCfg.has_redeal ?? false);
    const cartographer = Boolean(buildCfg.cartographer ?? false);
    const lastEmber = Boolean(buildCfg.lastEmber ?? buildCfg.last_ember ?? false);
    const midasFelt = Boolean(buildCfg.midasFelt ?? buildCfg.midas_felt ?? false);
    const glassCompass = Boolean(buildCfg.glassCompass ?? buildCfg.glass_compass ?? false);
    const edgeBonus = Boolean(buildCfg.edgeBonus ?? buildCfg.edge_bonus ?? false);
    const bulkyEnergy = Boolean(buildCfg.bulkyEnergy ?? buildCfg.bulky_energy ?? false);

    const skillA = (buildCfg.skillA ?? buildCfg.skill_a ?? SKILL.NONE) & 0xff;
    const skillASup = (buildCfg.skillASup ?? buildCfg.skill_a_sup ?? 0) & 0xff;
    const skillB = (buildCfg.skillB ?? buildCfg.skill_b ?? SKILL.NONE) & 0xff;
    const skillBSup = (buildCfg.skillBSup ?? buildCfg.skill_b_sup ?? 0) & 0xff;

    const bonusStartEnergy = Math.max(-128, Math.min(127, (buildCfg.bonusStartEnergy ?? buildCfg.bonus_start_energy ?? 0) | 0));
    const maxEnergyMod = Math.max(-128, Math.min(127, (buildCfg.maxEnergyMod ?? buildCfg.max_energy_mod ?? 0) | 0));
    const architectGlove = Boolean(buildCfg.architectGlove ?? buildCfg.architect_glove ?? false);
    const sleightGlove = Boolean(buildCfg.sleightGlove ?? buildCfg.sleight_glove ?? false);
    const gambitLens = Boolean(buildCfg.gambitLens ?? buildCfg.gambit_lens ?? false);
    const capacitorCore = Boolean(buildCfg.capacitorCore ?? buildCfg.capacitor_core ?? false);
    const systemInterface = Boolean(buildCfg.systemInterface ?? buildCfg.system_interface ?? false);
    const starrKeychain = Boolean(buildCfg.starrKeychain ?? buildCfg.starr_keychain ?? false);
    const colossusKnuckle = Boolean(buildCfg.colossusKnuckle ?? buildCfg.colossus_knuckle ?? false);
    const chaosDie = Boolean(buildCfg.chaosDie ?? buildCfg.chaos_die ?? false);
    const sugarCube = Boolean(buildCfg.sugarCube ?? buildCfg.sugar_cube ?? false);

    words[0] = seed;
    words[1] = (chapter | (objectiveKind << 8) | (wagerFlags << 16) | (bossKind << 24)) >>> 0;
    words[2] = passTarget;
    words[3] = jackpotTarget;
    words[4] = maxPlacements;
    words[5] = bossHp;
    words[6] = initialBoardLo;
    words[7] = initialBoardHi;
    words[8] = initialRelicsLo;
    words[9] = initialRelicsHi;

    let b10 = insight | (resolve << 8) | (focus << 16);
    if (hasHold) b10 |= 1 << 24;
    if (hasRedeal) b10 |= 1 << 25;
    if (cartographer) b10 |= 1 << 26;
    if (lastEmber) b10 |= 1 << 27;
    if (midasFelt) b10 |= 1 << 28;
    if (glassCompass) b10 |= 1 << 29;
    if (edgeBonus) b10 |= 1 << 30;
    if (bulkyEnergy) b10 |= 1 << 31;
    words[10] = b10 >>> 0;

    words[11] = (skillA | (skillASup << 8) | (skillB << 16) | (skillBSup << 24)) >>> 0;

    let b12 = (bonusStartEnergy & 0xff) | ((maxEnergyMod & 0xff) << 8);
    if (architectGlove) b12 |= 1 << 16;
    if (sleightGlove) b12 |= 1 << 17;
    if (gambitLens) b12 |= 1 << 18;
    if (capacitorCore) b12 |= 1 << 19;
    if (systemInterface) b12 |= 1 << 20;
    if (starrKeychain) b12 |= 1 << 21;
    if (colossusKnuckle) b12 |= 1 << 22;
    if (chaosDie) b12 |= 1 << 23;
    if (sugarCube) b12 |= 1 << 24;
    words[12] = b12 >>> 0;

    words[13] = bossParam;
    words[14] = initialHazardLo;
    words[15] = initialHazardHi;
    words[16] = initialArmorLo;
    words[17] = initialArmorHi;

    return words;
}

function resolveBrowserUrl(relOrAbs) {
    if (!relOrAbs) return relOrAbs;
    try {
        if (typeof globalThis.location !== 'undefined' && globalThis.location.href) {
            return new URL(relOrAbs, globalThis.location.href).href;
        }
    } catch {
        // Fallback to raw string in non-browser/file environments
    }
    return relOrAbs;
}

export class CampaignBridge {
    constructor(core, wasmUrl = 'dist/block_blaster_core.wasm?v=11', workerUrl = 'js/planner-worker.js?v=11') {
        this.core = core;
        this.exports = core.exports;
        this.memory = core.exports.memory;
        this.wasmUrl = wasmUrl;
        this.workerUrl = workerUrl;

        this.statePtr = this.exports.bb_camp_state_ptr();
        this.colorsPtr = this.exports.bb_camp_colors_ptr();
        this.cfgPtr = this.exports.bb_camp_cfg_ptr();

        this.hasRival = false;
        this._encounterGen = 0;
        this._worker = null;
        this._workerFailed = false;
        this._workerReady = false;
        this._workerInitPromise = null;
        this._workerMsgId = 1;
        this._pending = new Map();
        this._workerRivalSnap = null;
        this._playerClaimedPotTrays = new Set();
        this._rivalClaimedPotTrays = new Map();
        this._workerHasStepped = false;
    }

    _u32() {
        return new Uint32Array(this.memory.buffer);
    }

    _u8() {
        return new Uint8Array(this.memory.buffer);
    }

    _ensureWorker() {
        if (this._workerFailed) return null;
        if (this._worker) return this._worker;
        if (typeof Worker === 'undefined') {
            this._workerFailed = true;
            return null;
        }
        try {
            const resolvedWorker = resolveBrowserUrl(this.workerUrl);
            const worker = new Worker(resolvedWorker, { type: 'module' });
            worker.onmessage = (ev) => this._handleWorkerMessage(ev.data);
            worker.onerror = (err) => this._handleWorkerError(err);
            worker.onmessageerror = (err) => this._handleWorkerError(err);
            this._worker = worker;
            return worker;
        } catch {
            this._workerFailed = true;
            return null;
        }
    }

    _handleWorkerMessage(data) {
        if (!data || typeof data.id === 'undefined') return;
        const entry = this._pending.get(data.id);
        if (!entry) return;
        this._pending.delete(data.id);
        if (data.type === 'error') {
            entry.reject(new Error(data.error || 'Planner worker error'));
        } else {
            entry.resolve(data);
        }
    }

    _handleWorkerError(err) {
        this._workerFailed = true;
        this._workerReady = false;
        this._workerInitPromise = null;
        if (this._worker) {
            try {
                this._worker.terminate();
            } catch {
                // ignore
            }
            this._worker = null;
        }
        for (const entry of this._pending.values()) {
            entry.reject(err instanceof Error ? err : new Error('Planner worker failed'));
        }
        this._pending.clear();
    }

    _postWorker(payload, timeoutMs = 4000) {
        const worker = this._ensureWorker();
        if (!worker) {
            return Promise.reject(new Error('Planner worker unavailable'));
        }
        const id = this._workerMsgId++;
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                if (this._pending.has(id)) {
                    this._pending.delete(id);
                    const err = new Error('Planner worker timeout');
                    this._handleWorkerError(err);
                    reject(err);
                }
            }, timeoutMs);
            this._pending.set(id, {
                resolve: (val) => {
                    clearTimeout(timer);
                    resolve(val);
                },
                reject: (err) => {
                    clearTimeout(timer);
                    reject(err);
                },
            });
            try {
                worker.postMessage({ ...payload, id });
            } catch (err) {
                clearTimeout(timer);
                this._pending.delete(id);
                this._handleWorkerError(err);
                reject(err);
            }
        });
    }

    dispose() {
        this._encounterGen++;
        this.hasRival = false;
        this._workerReady = false;
        this._workerInitPromise = null;
        this._workerHasStepped = false;
        this._workerRivalSnap = null;
        this._playerClaimedPotTrays.clear();
        this._rivalClaimedPotTrays.clear();
        if (this._worker) {
            try {
                this._worker.terminate();
            } catch {
                // ignore
            }
            this._worker = null;
        }
        for (const entry of this._pending.values()) {
            entry.reject(new Error('CampaignBridge disposed'));
        }
        this._pending.clear();
    }

    initEncounter(encCfg, buildCfg, { useProcedural = false, withRival = false } = {}) {
        const gen = ++this._encounterGen;
        const cfgWords = packEncounterConfig(encCfg, buildCfg);
        const u32 = this._u32();
        const cfgBase = this.cfgPtr >>> 2;
        u32.set(cfgWords, cfgBase);

        this.exports.bb_camp_init_from_buf(useProcedural ? 1 : 0, withRival ? 1 : 0);
        this.hasRival = Boolean(withRival);
        this._workerRivalSnap = null;
        this._workerHasStepped = false;
        this._playerClaimedPotTrays.clear();
        this._rivalClaimedPotTrays.clear();

        if (this.hasRival && !this._workerFailed && typeof Worker !== 'undefined') {
            const resolvedWasm = resolveBrowserUrl(this.wasmUrl);
            this._workerReady = false;
            this._workerInitPromise = this._postWorker({
                type: 'init',
                wasmUrl: resolvedWasm,
                cfgWords: Array.from(cfgWords),
                useProcedural: Boolean(useProcedural),
            })
                .then((res) => {
                    if (gen !== this._encounterGen) return false;
                    this._workerReady = true;
                    if (res && res.rivalSnap) {
                        this._workerRivalSnap = res.rivalSnap;
                    }
                    return true;
                })
                .catch(() => {
                    if (gen !== this._encounterGen) return false;
                    this._workerFailed = true;
                    this._workerReady = false;
                    return false;
                });
        } else {
            this._workerInitPromise = null;
        }

        return {
            player: this.getPlayerState(),
            rival: this.hasRival ? this.getRivalState() : null,
        };
    }

    getPlayerState() {
        const baseWord = this.statePtr >>> 2;
        let snap = readCampaignSnapshot(
            this._u32(),
            this._u8(),
            baseWord,
            this.colorsPtr,
            baseWord,
        );
        const rivalMask = this._rivalClaimedPotTrays.get(snap.trayIndex) ?? 0;
        if (rivalMask !== 0 && !snap.contestedClaimed) {
            const needRow = (rivalMask & 1) !== 0 && !snap.potRowClaimed;
            const needCol = (rivalMask & 2) !== 0 && !snap.potColClaimed;
            if (needRow || needCol) {
                this.exports.bb_camp_lock_pot?.(snap.trayIndex >>> 0, (rivalMask & 0x03) << 8);
                snap = readCampaignSnapshot(
                    this._u32(),
                    this._u8(),
                    baseWord,
                    this.colorsPtr,
                    baseWord,
                );
            }
        }
        return snap;
    }

    getRivalState() {
        if (!this.hasRival) return null;
        if (this._workerHasStepped && this._workerRivalSnap) {
            const s = this._workerRivalSnap;
            const copy = {
                ...s,
                tray: [...s.tray],
                trayColors: [...s.trayColors],
                nextTray: [...s.nextTray],
                nextTrayColors: [...s.nextTrayColors],
                redealTray: [...s.redealTray],
                redealColors: [...s.redealColors],
                boss: s.boss ? { ...s.boss } : null,
                cellColors: new Uint8Array(s.cellColors),
            };
            if (this._playerClaimedPotTrays.has(copy.trayIndex)) {
                copy.contestedClaimed = true;
            }
            return copy;
        }
        return readCampaignSnapshot(
            this._u32(),
            this._u8(),
            (this.statePtr >>> 2) + 48,
            this.colorsPtr + 64,
            null,
        );
    }

    preview(slot, x, y) {
        const ok = this.exports.bb_camp_preview(slot >>> 0, x >>> 0, y >>> 0);
        const u32 = this._u32();
        const s = (this.statePtr >>> 2) + 96;
        return {
            valid: ok !== 0 && u32[s + 0] !== 0,
            lines: u32[s + 1],
            clearedRows: u32[s + 2],
            clearedCols: u32[s + 3],
            clearedMaskLo: u32[s + 4] >>> 0,
            clearedMaskHi: u32[s + 5] >>> 0,
            allClear: u32[s + 6] !== 0,
            pointsGained: u32[s + 7] >>> 0,
            nextStreak: u32[s + 8],
            nextFuse: u32[s + 9],
            nextMultQuarter: u32[s + 10],
            bossDamage: u32[s + 11] >>> 0,
        };
    }

    place(slot, x, y) {
        const prevTray = this._u32()[(this.statePtr >>> 2) + 16];
        // Synchronize Contested Pot lock into Rust BEFORE simulation runs (lane-aware for Gambit Lens!)
        const rivalMask = this._rivalClaimedPotTrays.get(prevTray) ?? 0;
        if (rivalMask !== 0) {
            this.exports.bb_camp_lock_pot?.(prevTray >>> 0, (rivalMask & 0x03) << 8);
        }
        const ok = this.exports.bb_camp_place(slot >>> 0, x >>> 0, y >>> 0);
        const u32 = this._u32();
        const s = (this.statePtr >>> 2) + 108;
        const w114 = u32[s + 6];
        const w117 = u32[s + 9];

        const potClaimed = ((w114 >>> 16) & 0xff) !== 0;
        if (ok !== 0 && potClaimed) {
            this._playerClaimedPotTrays.add(prevTray);
            this.exports.bb_camp_lock_pot?.(prevTray >>> 0, 1);
        }

        const outcome = {
            valid: ok !== 0 && u32[s + 0] !== 0,
            lines: u32[s + 1],
            clearedRows: u32[s + 2],
            clearedCols: u32[s + 3],
            clearedMaskLo: u32[s + 4] >>> 0,
            clearedMaskHi: u32[s + 5] >>> 0,
            allClear: (w114 & 0xff) !== 0,
            trayCompleted: ((w114 >>> 8) & 0xff) !== 0,
            potClaimed,
            earnedFourthCast: ((w114 >>> 24) & 0xff) !== 0,
            pointsGained: u32[s + 7] >>> 0,
            bossDamage: u32[s + 8] >>> 0,
            autoCastFired: (w117 & 0xff) !== 0,
            encounterOutcome: (w117 >>> 8) & 0xff,
        };

        return {
            outcome,
            player: this.getPlayerState(),
            rival: this.hasRival ? this.getRivalState() : null,
        };
    }

    useHold(slot) {
        const ok = this.exports.bb_camp_hold(slot >>> 0) !== 0;
        return {
            ok,
            valid: ok,
            player: this.getPlayerState(),
        };
    }

    useRedeal() {
        const ok = this.exports.bb_camp_redeal() !== 0;
        return {
            ok,
            valid: ok,
            player: this.getPlayerState(),
        };
    }

    tempoTimeout() {
        const ok = this.exports.bb_camp_tempo_timeout
            ? (this.exports.bb_camp_tempo_timeout() !== 0)
            : false;
        return {
            ok,
            valid: ok,
            player: this.getPlayerState(),
        };
    }

    getBossAiProfile() {
        const raw = this.exports.bb_camp_boss_ai_profile
            ? (this.exports.bb_camp_boss_ai_profile() >>> 0)
            : 0;
        return {
            personality: raw & 0xff,
            beamWidth: (raw >>> 8) & 0xff,
            depth: (raw >>> 16) & 0xff,
            raw,
        };
    }

    useChaosReroll(slot) {
        const ok = this.exports.bb_camp_chaos_reroll
            ? (this.exports.bb_camp_chaos_reroll(slot >>> 0) !== 0)
            : false;
        return {
            ok,
            valid: ok,
            player: this.getPlayerState(),
        };
    }

    castSkill(skillSlot, arg0 = 0, arg1 = 0) {
        const prevTray = this._u32()[(this.statePtr >>> 2) + 16];
        const rivalMask = this._rivalClaimedPotTrays.get(prevTray) ?? 0;
        if (rivalMask !== 0) {
            this.exports.bb_camp_lock_pot?.(prevTray >>> 0, (rivalMask & 0x03) << 8);
        }
        const ok = this.exports.bb_camp_cast(skillSlot >>> 0, arg0 >>> 0, arg1 >>> 0);
        const u32 = this._u32();
        const s = (this.statePtr >>> 2) + 108;
        const w114 = u32[s + 6];
        const w117 = u32[s + 9];
        const valid = ok !== 0 && u32[s + 0] !== 0;
        const potClaimed = valid && (((w114 >>> 16) & 0xff) !== 0);
        if (potClaimed) {
            this._playerClaimedPotTrays.add(prevTray);
            this.exports.bb_camp_lock_pot?.(prevTray >>> 0, 1);
        }
        return {
            ok: valid,
            valid,
            lines: u32[s + 1],
            clearedRows: u32[s + 2],
            clearedCols: u32[s + 3],
            clearedMaskLo: u32[s + 4] >>> 0,
            clearedMaskHi: u32[s + 5] >>> 0,
            allClear: (w114 & 0xff) !== 0,
            potClaimed,
            earnedFourthCast: ((w114 >>> 24) & 0xff) !== 0,
            pointsGained: u32[s + 7] >>> 0,
            bossDamage: u32[s + 8] >>> 0,
            autoCastFired: (w117 & 0xff) !== 0,
            encounterOutcome: (w117 >>> 8) & 0xff,
            player: this.getPlayerState(),
            rival: this.hasRival ? this.getRivalState() : null,
        };
    }

    resolveRace(rivalScoreOverride = null) {
        const rv = this.getRivalState();
        const score = typeof rivalScoreOverride === 'number'
            ? (rivalScoreOverride >>> 0)
            : (rv ? (rv.score >>> 0) : 0);
        const verdict = this.exports.bb_camp_resolve_race
            ? (this.exports.bb_camp_resolve_race(score) >>> 0)
            : OUTCOME.FAILED;
        return {
            outcome: verdict,
            player: this.getPlayerState(),
            rival: rv,
        };
    }

    _stepRivalSync(personality, beamWidth, depth) {
        const prevTray = this._u32()[(this.statePtr >>> 2) + 48 + 16];
        if (this._playerClaimedPotTrays.has(prevTray)) {
            this.exports.bb_camp_lock_pot?.(prevTray >>> 0, 1);
        }
        const res = this.exports.bb_camp_rival_step(
            personality >>> 0,
            beamWidth >>> 0,
            depth >>> 0,
        ) >>> 0;
        const u32 = this._u32();
        const s = this.statePtr >>> 2;
        const moved = (res & 0xff) !== 0;
        const slot = (res >>> 8) & 0xff;
        const x = (res >>> 16) & 0xff;
        const y = (res >>> 24) & 0xff;
        const pointsGained = moved ? (u32[s + 118] >>> 0) : 0;
        const w119 = moved ? u32[s + 119] : 0;
        const lines = w119 & 0xff;
        const potClaimed = moved && (((w119 >>> 8) & 0xff) !== 0);
        const potLaneMask = (w119 >>> 16) & 0x03;
        if (potClaimed) {
            const prevMask = this._rivalClaimedPotTrays.get(prevTray) ?? 0;
            const nextMask = potLaneMask !== 0 ? (prevMask | potLaneMask) : 3;
            this._rivalClaimedPotTrays.set(prevTray, nextMask);
            this.exports.bb_camp_lock_pot?.(prevTray >>> 0, (nextMask & 0x03) << 8);
        }
        return {
            moved,
            slot,
            x,
            y,
            pointsGained,
            lines,
            potClaimed,
            rival: this.getRivalState(),
            player: this.getPlayerState(),
        };
    }

    async stepRivalAsync(personality = AI.GREEDY, beamWidth = 12, depth = 3) {
        const gen = this._encounterGen;
        if (!this.hasRival) {
            return {
                moved: false,
                slot: 0,
                x: 0,
                y: 0,
                pointsGained: 0,
                lines: 0,
                potClaimed: false,
                rival: null,
                player: this.getPlayerState(),
            };
        }

        if (!this._workerFailed && this._workerInitPromise) {
            try {
                const ready = await this._workerInitPromise;
                if (gen !== this._encounterGen || !this.hasRival) {
                    return {
                        moved: false,
                        slot: 0,
                        x: 0,
                        y: 0,
                        pointsGained: 0,
                        lines: 0,
                        potClaimed: false,
                        rival: this.hasRival ? this.getRivalState() : null,
                        player: this.getPlayerState(),
                    };
                }
                if (ready && this._workerReady && this._worker) {
                    const prevSnap = this.getRivalState();
                    const prevTray = prevSnap ? prevSnap.trayIndex : 0;
                    const playerClaimedPotTray = this._playerClaimedPotTrays.has(prevTray)
                        ? prevTray
                        : -1;

                    const res = await this._postWorker({
                        type: 'step',
                        personality: personality >>> 0,
                        beamWidth: beamWidth >>> 0,
                        depth: depth >>> 0,
                        playerClaimedPotTray,
                    });

                    if (gen !== this._encounterGen || !this.hasRival) {
                        return {
                            moved: false,
                            slot: 0,
                            x: 0,
                            y: 0,
                            pointsGained: 0,
                            lines: 0,
                            potClaimed: false,
                            rival: this.hasRival ? this.getRivalState() : null,
                            player: this.getPlayerState(),
                        };
                    }

                    this._workerHasStepped = true;
                    if (res.move?.valid && this.exports.bb_camp_rival_apply) {
                        if (playerClaimedPotTray === prevTray) {
                            this.exports.bb_camp_lock_pot?.(prevTray >>> 0, 1);
                        }
                        // Mirror Worker move into main-thread CAMP_RIVAL so fallback NEVER resets Rival progress!
                        this.exports.bb_camp_rival_apply(res.move.slot >>> 0, res.move.x >>> 0, res.move.y >>> 0);
                    }
                    if (res.rivalSnap) {
                        this._workerRivalSnap = res.rivalSnap;
                    }
                    const potClaimed = Boolean(res.potClaimed) && playerClaimedPotTray !== prevTray;
                    if (potClaimed) {
                        const laneMask = (res.potLaneMask ?? 0) & 0x03;
                        const prevMask = this._rivalClaimedPotTrays.get(prevTray) ?? 0;
                        const nextMask = laneMask !== 0 ? (prevMask | laneMask) : 3;
                        this._rivalClaimedPotTrays.set(prevTray, nextMask);
                        this.exports.bb_camp_lock_pot?.(prevTray >>> 0, (nextMask & 0x03) << 8);
                    }

                    return {
                        moved: Boolean(res.move?.valid),
                        slot: res.move?.slot ?? 0,
                        x: res.move?.x ?? 0,
                        y: res.move?.y ?? 0,
                        pointsGained: (res.pointsGained ?? 0) >>> 0,
                        lines: res.lines ?? 0,
                        potClaimed,
                        rival: this.getRivalState(),
                        player: this.getPlayerState(),
                    };
                }
            } catch (err) {
                if (gen !== this._encounterGen || !this.hasRival) {
                    return {
                        moved: false,
                        slot: 0,
                        x: 0,
                        y: 0,
                        pointsGained: 0,
                        lines: 0,
                        potClaimed: false,
                        rival: this.hasRival ? this.getRivalState() : null,
                        player: this.getPlayerState(),
                    };
                }
                // Terminate failed/timed-out worker cleanly and fall back to main-thread WASM planner
                this._handleWorkerError(err);
            }
        }

        // Async microtask/frame fallback on main-thread WASM instance
        await new Promise((resolve) => {
            if (typeof requestAnimationFrame === 'function') {
                requestAnimationFrame(() => resolve());
            } else {
                queueMicrotask(resolve);
            }
        });
        if (gen !== this._encounterGen || !this.hasRival) {
            return {
                moved: false,
                slot: 0,
                x: 0,
                y: 0,
                pointsGained: 0,
                lines: 0,
                potClaimed: false,
                rival: this.hasRival ? this.getRivalState() : null,
                player: this.getPlayerState(),
            };
        }
        this._workerHasStepped = false;
        return this._stepRivalSync(personality, beamWidth, depth);
    }

    getCoachPlan() {
        const count = this.exports.bb_camp_coach_plan() >>> 0;
        const u32 = this._u32();
        const base = this.statePtr >>> 2;
        const rewound = u32[base + 123] !== 0;
        const player = this.getPlayerState();
        const steps = [];
        const maxSteps = Math.min(count, 3);
        for (let i = 0; i < maxSteps; i++) {
            const w = u32[base + 120 + i] >>> 0;
            if ((w & 0xff) === 0) continue;
            const slot = (w >>> 8) & 0xff;
            const x = (w >>> 16) & 0xff;
            const y = (w >>> 24) & 0xff;
            const meta = u32[base + 128 + i] >>> 0;
            const hasMeta = (meta & 1) !== 0;
            steps.push({
                slot,
                x,
                y,
                pieceId: hasMeta ? ((meta >>> 8) & 0xff) : (player.tray[slot] ?? 0),
                colorIdx: hasMeta ? ((meta >>> 16) & 0xff) : (player.trayColors[slot] ?? 0),
            });
        }
        steps.rewoundToTrayStart = rewound;
        steps.trayStartState = player;
        return steps;
    }

    loadAtlasSeeds(url = 'dist/atlas-seeds.bin') {
        return loadAtlasSeeds(url);
    }
}
