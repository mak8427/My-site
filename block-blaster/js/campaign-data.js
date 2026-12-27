// Complete V2 Arcane-Casino PoE2 RPG Data, Chapters, Crafting, Loot & Persistence for Block Blaster Campaign Mode.
// Power changes your VERBS (Hold, Redeal, Skills, Supports, Spatial Affixes, Uniques) — never +% score stat sticks.

import { OBJ, BOSS, WAGER, SKILL, SUP, AI } from './campaign-bridge.js';

export const SPIRIT_CAP = 100;
export const BINDER_CAP = 12;
export const MAX_ATTR = 6;
export const MAX_CHIPS = 3;
export const PROFILE_STORAGE_KEY = 'bb_campaign_profile_v2';

// ---------------------------------------------------------------------------
// 1. ASCII Board & Relic Helpers (64-bit split lo/hi, zero isolated pockets)
// ---------------------------------------------------------------------------
export function boardFromAscii(rows) {
    let lo = 0;
    let hi = 0;
    for (let y = 0; y < 8; y++) {
        const line = rows[y] || '........';
        for (let x = 0; x < 8; x++) {
            const ch = line[x];
            if (ch === '#' || ch === 'R' || ch === 'H' || ch === 'A') {
                const bit = y * 8 + x;
                if (bit < 32) lo |= 1 << bit;
                else hi |= 1 << (bit - 32);
            }
        }
    }
    return { lo: lo >>> 0, hi: hi >>> 0 };
}

export function relicsFromAscii(rows) {
    let lo = 0;
    let hi = 0;
    for (let y = 0; y < 8; y++) {
        const line = rows[y] || '........';
        for (let x = 0; x < 8; x++) {
            if (line[x] === 'R') {
                const bit = y * 8 + x;
                if (bit < 32) lo |= 1 << bit;
                else hi |= 1 << (bit - 32);
            }
        }
    }
    return { lo: lo >>> 0, hi: hi >>> 0 };
}

export function hazardFromAscii(rows) {
    let lo = 0;
    let hi = 0;
    for (let y = 0; y < 8; y++) {
        const line = rows[y] || '........';
        for (let x = 0; x < 8; x++) {
            const ch = line[x];
            if (ch === 'H' || ch === 'A') {
                const bit = y * 8 + x;
                if (bit < 32) lo |= 1 << bit;
                else hi |= 1 << (bit - 32);
            }
        }
    }
    return { lo: lo >>> 0, hi: hi >>> 0 };
}

export function armorFromAscii(rows) {
    let lo = 0;
    let hi = 0;
    for (let y = 0; y < 8; y++) {
        const line = rows[y] || '........';
        for (let x = 0; x < 8; x++) {
            if (line[x] === 'A') {
                const bit = y * 8 + x;
                if (bit < 32) lo |= 1 << bit;
                else hi |= 1 << (bit - 32);
            }
        }
    }
    return { lo: lo >>> 0, hi: hi >>> 0 };
}

function layout(rows) {
    const b = boardFromAscii(rows);
    const r = relicsFromAscii(rows);
    return {
        initialBoardLo: b.lo,
        initialBoardHi: b.hi,
        initialRelicsLo: r.lo,
        initialRelicsHi: r.hi,
    };
}

export function layoutBoss(rows) {
    const b = boardFromAscii(rows);
    const r = relicsFromAscii(rows);
    const h = hazardFromAscii(rows);
    const a = armorFromAscii(rows);
    return {
        initialBoardLo: b.lo,
        initialBoardHi: b.hi,
        initialRelicsLo: r.lo,
        initialRelicsHi: r.hi,
        initialHazardLo: h.lo,
        initialHazardHi: h.hi,
        initialArmorLo: a.lo,
        initialArmorHi: a.hi,
    };
}

// ---------------------------------------------------------------------------
// 2. Starter Classes (Distinct Turn-1 Identity)
// ---------------------------------------------------------------------------
export const CLASSES = Object.freeze({
    croupier: {
        id: 'croupier',
        icon: '♠',
        accent: '#5ce1e6',
        primaryAttr: 'insight',
        baseStats: { insight: 2, resolve: 0, focus: 2 },
        hasHold: true,
        hasRedeal: false,
        freeWagerSlots: 0,
        starterSkill: 'pivot',
        name: { en: 'The Croupier', it: 'Il Croupier' },
        title: { en: 'Tactical Foresight', it: 'Visione Tattica' },
        verbName: { en: 'Hold Slot', it: 'Riserva' },
        verbDesc: {
            en: 'Bank 1 piece per tray into your Hold Slot and preview upcoming deals.',
            it: 'Metti in riserva 1 pezzo per set e osserva in anticipo le carte future.',
        },
        flavor: {
            en: 'Never plays blind. Controls tempo with Hold and Pivot rotations.',
            it: 'Non gioca mai alla cieca. Controlla il ritmo con Riserva e Rotazione.',
        },
    },
    high_roller: {
        id: 'high_roller',
        icon: '♦',
        accent: '#ff6b57',
        primaryAttr: 'resolve',
        baseStats: { insight: 0, resolve: 2, focus: 2 },
        hasHold: false,
        hasRedeal: false,
        freeWagerSlots: 1,
        starterSkill: 'detonate',
        name: { en: 'The High Roller', it: 'Il Giocatore d’Azzardo' },
        title: { en: 'Stakes & Resilience', it: 'Posta Alta & Tenacia' },
        verbName: { en: 'Free Wager Slot', it: 'Puntata Gratuita' },
        verbDesc: {
            en: 'Ante an extra Wager card from Node 1 for richer loot, backed by Fuse Shield.',
            it: 'Punta una carta Azzardo extra dal Nodo 1 per bottino ricco, protetto da Scudo Miccia.',
        },
        flavor: {
            en: 'Thrives under pressure. Breaks stalemates with Detonate and Fuse Shield.',
            it: 'Prospera sotto pressione. Spezza gli stalli con Detona e Scudo Miccia.',
        },
    },
    cardsharp: {
        id: 'cardsharp',
        icon: '♣',
        accent: '#d8b4fe',
        primaryAttr: 'focus',
        baseStats: { insight: 2, resolve: 0, focus: 2 },
        hasHold: false,
        hasRedeal: true,
        freeWagerSlots: 0,
        starterSkill: 'mortar',
        name: { en: 'The Cardsharp', it: 'Il Baro' },
        title: { en: 'Sleight & Precision', it: 'Destrezza & Precisione' },
        verbName: { en: 'Previewed Redeal', it: 'Ridistribuzione' },
        verbDesc: {
            en: 'Once per encounter, swap remaining pieces for a previewed alternate tray.',
            it: 'Una volta per incontro, scambia i pezzi rimasti con un set alternativo visibile.',
        },
        flavor: {
            en: 'Always holds a clean finish up the sleeve with Redeal and Mortar.',
            it: 'Ha sempre un asso nella manica per chiudere con Ridistribuzione e Malta.',
        },
    },
});

export const CLASS_LIST = Object.freeze([CLASSES.croupier, CLASSES.high_roller, CLASSES.cardsharp]);

// ---------------------------------------------------------------------------
// 3. Active Skill Gems (6 Gems, 100% deterministic preview before cast)
// ---------------------------------------------------------------------------
export const SKILLS = Object.freeze({
    pivot: {
        id: 'pivot',
        wasmId: SKILL.PIVOT,
        icon: '↻',
        accent: '#5ce1e6',
        baseCost: 2,
        oncePerEnc: false,
        targetMode: 'tray',
        reqAttr: { insight: 2, resolve: 0, focus: 0 },
        name: { en: 'Pivot', it: 'Rotazione' },
        shortDesc: {
            en: 'Rotate a remaining tray piece 90° clockwise.',
            it: 'Ruota di 90° in senso orario un pezzo del set.',
        },
        desc: {
            en: 'Costs 2 Energy. Rotates one unplaced tray piece 90° CW. Reflection adds mirror flip; Precision adds 180°.',
            it: 'Costa 2 Energia. Ruota di 90° un pezzo rimasto. Riflesso aggiunge lo specchio; Precisione aggiunge 180°.',
        },
    },
    mortar: {
        id: 'mortar',
        wasmId: SKILL.MORTAR,
        icon: '■',
        accent: '#a3e635',
        baseCost: 3,
        oncePerEnc: true,
        targetMode: 'cell-empty',
        reqAttr: { insight: 0, resolve: 0, focus: 2 },
        name: { en: 'Mortar', it: 'Malta' },
        shortDesc: {
            en: 'Place a single 1×1 tile on any empty cell (counts as natural clear).',
            it: 'Posa una tessera 1×1 su una cella vuota (conta come pulizia naturale).',
        },
        desc: {
            en: 'Costs 3 Energy (1/enc). Fills 1 empty cell; completing lines triggers full natural score, streak, and Boss damage.',
            it: 'Costa 3 Energia (1/inc). Riempie 1 cella vuota; chiudere linee attiva punti, serie e danni Boss naturali.',
        },
    },
    chisel: {
        id: 'chisel',
        wasmId: SKILL.CHISEL,
        icon: '✦',
        accent: '#f59e0b',
        baseCost: 3,
        oncePerEnc: true,
        targetMode: 'cell-occupied',
        reqAttr: { insight: 0, resolve: 2, focus: 0 },
        name: { en: 'Chisel', it: 'Scalpello' },
        shortDesc: {
            en: 'Carve away 1 ordinary occupied cell (never breaks Relics).',
            it: 'Rimuove 1 cella occupata ordinaria (non tocca le Reliquie).',
        },
        desc: {
            en: 'Costs 3 Energy (1/enc). Removes 1 ordinary cell to open tight lanes. Protected Relics are immune.',
            it: 'Costa 3 Energia (1/inc). Rimuove 1 cella ordinaria per aprire varchi. Le Reliquie sono immuni.',
        },
    },
    detonate: {
        id: 'detonate',
        wasmId: SKILL.DETONATE,
        icon: '✸',
        accent: '#ff6b57',
        baseCost: 4,
        oncePerEnc: true,
        targetMode: 'area-2x2',
        reqAttr: { insight: 0, resolve: 2, focus: 2 },
        name: { en: 'Detonate', it: 'Detona' },
        shortDesc: {
            en: 'Blast a 2×2 area of ordinary cells (streak-neutral, Relics immune).',
            it: 'Distrugge un’area 2×2 di celle ordinarie (serie invariata, Reliquie immuni).',
        },
        desc: {
            en: 'Costs 4 Energy (1/enc). Clears ordinary cells in a 2×2 zone without breaking your streak or faking line clears.',
            it: 'Costa 4 Energia (1/inc). Sgombera celle ordinarie in un 2×2 senza spezzare la serie né simulare linee.',
        },
    },
    exchange: {
        id: 'exchange',
        wasmId: SKILL.EXCHANGE,
        icon: '⇄',
        accent: '#38bdf8',
        baseCost: 3,
        oncePerEnc: false,
        targetMode: 'tray',
        reqAttr: { insight: 3, resolve: 0, focus: 0 },
        name: { en: 'Exchange', it: 'Scambio' },
        shortDesc: {
            en: 'Swap a remaining tray piece with the first piece of the next tray.',
            it: 'Scambia un pezzo del set con il primo pezzo del set successivo.',
        },
        desc: {
            en: 'Costs 3 Energy. Pulls your peeked Next Tray piece forward immediately. Pairs seamlessly with Insight.',
            it: 'Costa 3 Energia. Porta subito in mano il primo pezzo del set successivo. Perfetto con Intuito.',
        },
    },
    midas: {
        id: 'midas',
        wasmId: SKILL.MIDAS,
        icon: '◈',
        accent: '#facc15',
        baseCost: 2,
        oncePerEnc: false,
        targetMode: 'area-2x2',
        reqAttr: { insight: 0, resolve: 0, focus: 3 },
        name: { en: 'Midas Mark', it: 'Marchio di Mida' },
        shortDesc: {
            en: 'Gild occupied cells in a 2×2 area (+1 Energy & Shards when cleared).',
            it: 'Dora le celle occupate in un 2×2 (+1 Energia e Frammenti alla pulizia).',
        },
        desc: {
            en: 'Costs 2 Energy. Marks ordinary tiles Gilded; clearing them naturally yields +1 Energy (capped) and Crafting Shards.',
            it: 'Costa 2 Energia. Rende dorate le celle ordinarie; pulirle naturalmente genera +1 Energia (con limite) e Frammenti.',
        },
    },
});

export const SKILL_BY_WASM_ID = Object.freeze({
    [SKILL.PIVOT]: SKILLS.pivot,
    [SKILL.MORTAR]: SKILLS.mortar,
    [SKILL.CHISEL]: SKILLS.chisel,
    [SKILL.DETONATE]: SKILLS.detonate,
    [SKILL.EXCHANGE]: SKILLS.exchange,
    [SKILL.MIDAS]: SKILLS.midas,
});

// ---------------------------------------------------------------------------
// 4. Support Gems (Socketed directly into Skill Gems, 100 Spirit Cap)
// ---------------------------------------------------------------------------
export const SUPPORTS = Object.freeze({
    economy: {
        id: 'economy',
        wasmFlag: SUP.ECONOMY,
        spirit: 25,
        icon: '¢',
        accent: '#34d399',
        compatibleSkills: ['pivot', 'mortar', 'chisel', 'detonate', 'exchange', 'midas'],
        name: { en: 'Economy', it: 'Economia' },
        desc: {
            en: '−1 Energy cost (min 1); restricts linked skill to 1 use per encounter.',
            it: '−1 costo Energia (min 1); limita l’abilità collegata a 1 uso per incontro.',
        },
        ghostEffect: {
            en: 'Discounted cost badge on cast preview.',
            it: 'Mostra il costo scontato nell’anteprima.',
        },
    },
    precision: {
        id: 'precision',
        wasmFlag: SUP.PRECISION,
        spirit: 30,
        icon: '⌖',
        accent: '#38bdf8',
        compatibleSkills: ['pivot', 'chisel', 'midas'],
        name: { en: 'Precision', it: 'Precisione' },
        desc: {
            en: 'Adds 180° flip on Pivot, or +1 extra targeted cell on Chisel & Midas Mark.',
            it: 'Aggiunge rotazione 180° a Rotazione, o +1 cella extra a Scalpello e Marchio di Mida.',
        },
        ghostEffect: {
            en: 'Highlights the extra deterministic cell in cyan before casting.',
            it: 'Evidenzia in ciano la cella extra deterministica prima del lancio.',
        },
    },
    reflection: {
        id: 'reflection',
        wasmFlag: SUP.REFLECTION,
        spirit: 25,
        icon: '⇋',
        accent: '#c084fc',
        compatibleSkills: ['pivot', 'exchange'],
        name: { en: 'Reflection', it: 'Riflesso' },
        desc: {
            en: 'Linked tray skill can mirror pieces horizontally in addition to its normal action.',
            it: 'L’abilità collegata può anche riflettere i pezzi orizzontalmente.',
        },
        ghostEffect: {
            en: 'Shows mirrored piece silhouette toggle in tray preview.',
            it: 'Mostra la sagoma specchiata selezionabile nell’anteprima del set.',
        },
    },
    echo: {
        id: 'echo',
        wasmFlag: SUP.ECHO,
        spirit: 35,
        icon: '◎',
        accent: '#818cf8',
        compatibleSkills: ['pivot', 'mortar', 'chisel', 'detonate', 'exchange', 'midas'],
        name: { en: 'Echo', it: 'Eco' },
        desc: {
            en: 'Once per encounter, if your cast’s follow-up clears 2+ lines, refund its Energy.',
            it: 'Una volta per incontro, se la mossa dopo il lancio pulisce 2+ linee, rimborsa l’Energia.',
        },
        ghostEffect: {
            en: 'Pulses resonant ring when a 2+ line refund is armed.',
            it: 'Mostra un anello risonante quando il rimborso da 2+ linee è armato.',
        },
    },
    gilded_edge: {
        id: 'gilded_edge',
        wasmFlag: SUP.GILDED_EDGE,
        spirit: 30,
        icon: '✧',
        accent: '#facc15',
        compatibleSkills: ['mortar', 'chisel', 'detonate', 'midas'],
        name: { en: 'Gilded Edge', it: 'Bordo Dorato' },
        desc: {
            en: 'Gilds up to 2 ordinary occupied cells adjacent to the skill’s target area.',
            it: 'Dora fino a 2 celle occupate ordinarie adiacenti al bersaglio dell’abilità.',
        },
        ghostEffect: {
            en: 'Outlines the exact 2 adjacent tiles that will turn gold in preview.',
            it: 'Contorna in anteprima le 2 celle adiacenti che diventeranno dorate.',
        },
    },
    cast_on_cross: {
        id: 'cast_on_cross',
        wasmFlag: SUP.CAST_ON_CROSS,
        spirit: 45,
        icon: '✚',
        accent: '#fbbf24',
        compatibleSkills: ['midas'],
        name: { en: 'Cast on Cross', it: 'Lancio su Croce' },
        desc: {
            en: 'Auto-casts Midas Mark on your first natural row+col cross-clear (uses cast & Energy).',
            it: 'Lancia automaticamente Marchio di Mida alla prima pulizia a croce (usa lancio ed Energia).',
        },
        ghostEffect: {
            en: 'Lights up cross-clear ghost lines with golden trigger sparks.',
            it: 'Illumina le linee a croce nell’anteprima con scintille dorate.',
        },
    },
});

export const SUPPORT_LIST = Object.freeze(Object.values(SUPPORTS));

// ---------------------------------------------------------------------------
// 5. Optional Wager Cards (PoE2 Waystone Modifiers)
// ---------------------------------------------------------------------------
export const WAGERS = Object.freeze({
    brittle_fuse: {
        id: 'brittle_fuse',
        wasmFlag: WAGER.BRITTLE_FUSE,
        lootBonusPct: 25,
        icon: '🔥',
        name: { en: 'Brittle Fuse', it: 'Miccia Fragile' },
        desc: {
            en: 'Combo Fuse resets to 2 pips instead of 3. (+25% Rare/Chip odds)',
            it: 'La Miccia Combo si ricarica a 2 tacche invece di 3. (+25% bottino)',
        },
    },
    heavy_freight: {
        id: 'heavy_freight',
        wasmFlag: WAGER.HEAVY_FREIGHT,
        lootBonusPct: 25,
        icon: '⚓',
        name: { en: 'Heavy Freight', it: 'Carico Pesante' },
        desc: {
            en: 'Every 3rd tray guarantees a bulky 5-bar, big-L, or 2×3 piece. (+25% loot)',
            it: 'Ogni 3° set garantisce un pezzo ingombrante. (+25% bottino)',
        },
    },
    sealed_relics: {
        id: 'sealed_relics',
        wasmFlag: WAGER.SEALED_RELICS,
        lootBonusPct: 35,
        icon: '⬡',
        name: { en: 'Sealed Relics', it: 'Reliquie Sigillate' },
        desc: {
            en: 'Adds 3 Vault Relics (2 at Resolve 6) that only clear via natural lines. (+35% loot)',
            it: 'Aggiunge 3 Reliquie (2 con Tenacia 6) eliminabili solo con linee naturali. (+35% bottino)',
        },
    },
    narrow_horizon: {
        id: 'narrow_horizon',
        wasmFlag: WAGER.NARROW_HORIZON,
        lootBonusPct: 20,
        icon: '◐',
        name: { en: 'Narrow Horizon', it: 'Orizzonte Stretto' },
        desc: {
            en: 'Reduces Next Tray preview count by 1 (warded at Resolve 6). (+20% loot)',
            it: 'Riduce di 1 l’anteprima del prossimo set (schermato a Tenacia 6). (+20% bottino)',
        },
    },
    precision: {
        id: 'precision',
        wasmFlag: WAGER.PRECISION,
        lootBonusPct: 30,
        icon: '◎',
        name: { en: 'Precision Stakes', it: 'Posta di Precisione' },
        desc: {
            en: 'Only multi-line (2+) clears pierce Boss HP shields. (+30% loot)',
            it: 'Solo le pulizie multiple (2+) danneggiano lo scudo del Boss. (+30% bottino)',
        },
    },
    alt_current: {
        id: 'alt_current',
        wasmFlag: WAGER.ALT_CURRENT,
        lootBonusPct: 20,
        icon: '⚡',
        name: { en: 'Alternating Current', it: 'Corrente Alternata' },
        desc: {
            en: 'Even trays boost Row clears +35%; odd trays boost Column clears +35%. (+20% loot)',
            it: 'Set pari: +35% alle Righe; set dispari: +35% alle Colonne. (+20% bottino)',
        },
    },
});

export const WAGER_LIST = Object.freeze(Object.values(WAGERS));

// ---------------------------------------------------------------------------
// 6. Gear Slots, Rarities, Spatial/Verb Affixes, 6 Uniques & 5 Crafting Chips
// ---------------------------------------------------------------------------
export const GEAR_SLOTS = Object.freeze({
    lens: {
        id: 'lens',
        icon: '◉',
        name: { en: 'Lens', it: 'Lente' },
        role: { en: 'Preview & Insight', it: 'Anteprima & Intuito' },
    },
    gauntlet: {
        id: 'gauntlet',
        icon: '✋',
        name: { en: 'Gauntlet', it: 'Guanto' },
        role: { en: 'Skills & Focus', it: 'Abilità & Concentrazione' },
    },
    core: {
        id: 'core',
        icon: '❖',
        name: { en: 'Core', it: 'Nucleo' },
        role: { en: 'Fuse & Resolve', it: 'Miccia & Tenacia' },
    },
    charm: {
        id: 'charm',
        icon: '★',
        name: { en: 'Charm', it: 'Amuleto' },
        role: { en: 'Objective Specialist', it: 'Specialista Obiettivi' },
    },
});

export const GEAR_SLOT_KEYS = Object.freeze(['lens', 'gauntlet', 'core', 'charm']);

export const RARITIES = Object.freeze({
    normal: {
        id: 'normal',
        color: '#cbd5e1',
        salvageShards: 10,
        name: { en: 'Normal', it: 'Normale' },
    },
    magic: {
        id: 'magic',
        color: '#60a5fa',
        salvageShards: 20,
        name: { en: 'Magic', it: 'Magico' },
    },
    rare: {
        id: 'rare',
        color: '#facc15',
        salvageShards: 40,
        name: { en: 'Rare', it: 'Raro' },
    },
    unique: {
        id: 'unique',
        color: '#fb923c',
        salvageShards: 80,
        name: { en: 'Unique', it: 'Unico' },
    },
});

export const BASE_ITEMS = Object.freeze({
    lens: [
        {
            baseId: 'brass_loupe',
            name: { en: 'Brass Loupe', it: 'Lente d’Ottone' },
            implicit: { key: 'insight', val: 1, label: { en: '+1 Insight', it: '+1 Intuito' } },
        },
        {
            baseId: 'prism_monocle',
            name: { en: 'Prism Monocle', it: 'Monocolo Prismatico' },
            implicit: { key: 'edgeBonus', val: true, label: { en: 'Edge clears +25% Boss DMG', it: 'Bordi +25% Danni Boss' } },
        },
    ],
    gauntlet: [
        {
            baseId: 'dealer_glove',
            name: { en: 'Dealer’s Glove', it: 'Guanto del Mazziere' },
            implicit: { key: 'focus', val: 1, label: { en: '+1 Focus', it: '+1 Concentrazione' } },
        },
        {
            baseId: 'velvet_cuff',
            name: { en: 'Velvet Cuff', it: 'Polsino di Velluto' },
            implicit: { key: 'maxEnergyMod', val: 1, label: { en: '+1 Max Energy Pool', it: '+1 Energia Massima' } },
        },
    ],
    core: [
        {
            baseId: 'ember_heart',
            name: { en: 'Ember Core', it: 'Nucleo di Brace' },
            implicit: { key: 'resolve', val: 1, label: { en: '+1 Resolve', it: '+1 Tenacia' } },
        },
        {
            baseId: 'clockwork_core',
            name: { en: 'Clockwork Core', it: 'Nucleo a Molla' },
            implicit: { key: 'bonusStartEnergy', val: 1, label: { en: '+1 Starting Energy', it: '+1 Energia Iniziale' } },
        },
    ],
    charm: [
        {
            baseId: 'ivory_die',
            name: { en: 'Ivory Token', it: 'Gettone d’Avorio' },
            implicit: { key: 'edgeBonus', val: true, label: { en: 'Edge clears +25% Boss DMG', it: 'Bordi +25% Danni Boss' } },
        },
        {
            baseId: 'gilded_chip',
            name: { en: 'Gilded Chip', it: 'Fiche Dorata' },
            implicit: { key: 'focus', val: 1, label: { en: '+1 Focus', it: '+1 Concentrazione' } },
        },
    ],
});

// Curated Spatial & Verb Affix Pool (ZERO +% score stat sticks; max 1 isEnergyGen per Rare!)
export const AFFIX_POOL = Object.freeze([
    {
        id: 'p_insight',
        kind: 'prefix',
        slots: ['lens', 'charm', 'gauntlet'],
        isEnergyGen: false,
        effect: { insight: 1 },
        label: { en: '+1 Insight', it: '+1 Intuito' },
    },
    {
        id: 'p_resolve',
        kind: 'prefix',
        slots: ['core', 'charm', 'lens'],
        isEnergyGen: false,
        effect: { resolve: 1 },
        label: { en: '+1 Resolve', it: '+1 Tenacia' },
    },
    {
        id: 'p_focus',
        kind: 'prefix',
        slots: ['gauntlet', 'charm', 'core'],
        isEnergyGen: false,
        effect: { focus: 1 },
        label: { en: '+1 Focus', it: '+1 Concentrazione' },
    },
    {
        id: 'p_start_energy',
        kind: 'prefix',
        slots: ['core', 'gauntlet', 'lens'],
        isEnergyGen: true,
        effect: { bonusStartEnergy: 1 },
        label: { en: '+1 Starting Energy', it: '+1 Energia Iniziale' },
    },
    {
        id: 'p_bulky_energy',
        kind: 'prefix',
        slots: ['gauntlet', 'charm', 'core'],
        isEnergyGen: true,
        effect: { bulkyEnergy: true },
        label: { en: 'Bulky clears grant +1 Energy (cap)', it: 'Pezzi grandi danno +1 Energia (cap)' },
    },
    {
        id: 's_edge_bonus',
        kind: 'suffix',
        slots: ['lens', 'gauntlet', 'charm', 'core'],
        isEnergyGen: false,
        effect: { edgeBonus: true },
        label: { en: 'Edge row/col clears +25% Boss DMG', it: 'Pulizie sui bordi +25% Danni Boss' },
    },
    {
        id: 's_max_energy',
        kind: 'suffix',
        slots: ['core', 'lens', 'charm'],
        isEnergyGen: false,
        effect: { maxEnergyMod: 1 },
        label: { en: '+1 Max Energy Pool', it: '+1 Energia Massima' },
    },
    {
        id: 's_insight',
        kind: 'suffix',
        slots: ['lens', 'gauntlet', 'charm'],
        isEnergyGen: false,
        effect: { insight: 1 },
        label: { en: '+1 Insight', it: '+1 Intuito' },
    },
    {
        id: 's_resolve',
        kind: 'suffix',
        slots: ['core', 'lens', 'charm'],
        isEnergyGen: false,
        effect: { resolve: 1 },
        label: { en: '+1 Resolve', it: '+1 Tenacia' },
    },
    {
        id: 's_focus',
        kind: 'suffix',
        slots: ['gauntlet', 'core', 'charm'],
        isEnergyGen: false,
        effect: { focus: 1 },
        label: { en: '+1 Focus', it: '+1 Concentrazione' },
    },
]);

export const CORRUPTION_IMPLICITS = Object.freeze([
    { id: 'corr_insight', effect: { insight: 1 }, label: { en: 'Corrupted: +1 Insight', it: 'Corrotto: +1 Intuito' } },
    { id: 'corr_resolve', effect: { resolve: 1 }, label: { en: 'Corrupted: +1 Resolve', it: 'Corrotto: +1 Tenacia' } },
    { id: 'corr_focus', effect: { focus: 1 }, label: { en: 'Corrupted: +1 Focus', it: 'Corrotto: +1 Concentrazione' } },
    { id: 'corr_energy', effect: { bonusStartEnergy: 1 }, label: { en: 'Corrupted: +1 Starting Energy', it: 'Corrotto: +1 Energia Iniziale' } },
    { id: 'corr_edge', effect: { edgeBonus: true }, label: { en: 'Corrupted: Edge clears +25% Boss DMG', it: 'Corrotto: Bordi +25% Danni Boss' } },
]);

// 6 Rule-Breaking Uniques
export const UNIQUES = Object.freeze({
    the_cartographer: {
        uniqueId: 'the_cartographer',
        slot: 'lens',
        rarity: 'unique',
        name: { en: 'The Cartographer', it: 'Il Cartografo' },
        effect: { cartographer: true, maxEnergyMod: -2, insight: 1 },
        lines: {
            en: ['Reveal all 3 pieces of the Next Tray', '+1 Insight', '−2 Max Energy Pool'],
            it: ['Rivela tutti e 3 i pezzi del Set Successivo', '+1 Intuito', '−2 Energia Massima'],
        },
        flavor: {
            en: '“See every card in the shoe; spend every drop of focus wisely.”',
            it: '«Vedi ogni carta nel sabot; dosa ogni goccia di energia.»',
        },
    },
    last_ember: {
        uniqueId: 'last_ember',
        slot: 'core',
        rarity: 'unique',
        name: { en: 'Last Ember', it: 'Ultima Brace' },
        effect: { lastEmber: true, resolve: 1 },
        lines: {
            en: 'First 2 combo breaks leave 1 pip; normal Fuse resets to 2 · +1 Resolve'.split(' · '),
            it: ['I primi 2 crolli serie salvano 1 tacca; la Miccia ricarica a 2', '+1 Tenacia'],
        },
        flavor: {
            en: '“A shorter wick, yet it refuses to die twice.”',
            it: '«Miccia più corta, ma rifiuta di spegnersi due volte.»',
        },
    },
    architect_glove: {
        uniqueId: 'architect_glove',
        slot: 'gauntlet',
        rarity: 'unique',
        name: { en: 'Architect’s Glove', it: 'Guanto dell’Architetto' },
        effect: { architectGlove: true, focus: 1 },
        lines: {
            en: ['First skill cast each encounter costs −1 Energy (min 1)', '+1 Focus'],
            it: ['Il primo lancio di abilità per incontro costa −1 Energia (min 1)', '+1 Concentrazione'],
        },
        flavor: {
            en: '“Measured once, placed without hesitation.”',
            it: '«Misurato una volta, posato senza esitazione.»',
        },
    },
    midas_felt: {
        uniqueId: 'midas_felt',
        slot: 'charm',
        rarity: 'unique',
        name: { en: 'Midas Felt', it: 'Panno di Mida' },
        effect: { midasFelt: true, bonusStartEnergy: -1 },
        lines: {
            en: ['First natural cross-clear gilds up to 4 surviving tiles', '−1 Starting Energy'],
            it: ['La prima pulizia a croce dora fino a 4 tessere rimaste', '−1 Energia Iniziale'],
        },
        flavor: {
            en: '“Every intersection leaves gold in the baize.”',
            it: '«Ogni incrocio lascia oro sul panno.»',
        },
    },
    glass_compass: {
        uniqueId: 'glass_compass',
        slot: 'lens',
        rarity: 'unique',
        name: { en: 'Glass Compass', it: 'Bussola di Vetro' },
        effect: { glassCompass: true, insight: 1, focus: 1 },
        lines: {
            en: ['Cross-clears grant +2 Energy (capped); single-line clears grant 0 base Energy', '+1 Insight · +1 Focus'],
            it: ['Le croci danno +2 Energia (cap); le linee singole danno 0 Energia base', '+1 Intuito · +1 Concentrazione'],
        },
        flavor: {
            en: '“Fragile to small plays, luminous on cross-lines.”',
            it: '«Fragile sui piccoli colpi, splendente sulle croci.»',
        },
    },
    velvet_crown: {
        uniqueId: 'velvet_crown',
        slot: 'core',
        rarity: 'unique',
        name: { en: 'Velvet Crown', it: 'Corona di Velluto' },
        effect: { resolve: 2, focus: 1, bonusStartEnergy: 1 },
        lines: {
            en: ['+1 Starting Energy (respects 100-Spirit cap)', '+2 Resolve · +1 Focus'],
            it: ['+1 Energia Iniziale (rispetta limite 100 Spirito)', '+2 Tenacia · +1 Concentrazione'],
        },
        flavor: {
            en: '“The house respects those who command the full deck.”',
            it: '«Il banco rispetta chi domina l’intero mazzo.»',
        },
    },
    // 8 Signature Friend Boss Uniques ("The Friends' Table")
    sleight_glove: {
        uniqueId: 'sleight_glove',
        slot: 'gauntlet',
        rarity: 'unique',
        name: { en: 'Isa’s Velvet Glove', it: 'Il Guanto di Velluto di Isa' },
        effect: { sleightGlove: true, insight: 1 },
        lines: {
            en: ['Pivot gains Sleight Swap (exchange a slot with Next Tray #1)', '+1 Insight'],
            it: ['Rotazione guadagna Scambio Destro (scambia uno slot col Prossimo #1)', '+1 Intuito'],
        },
        flavor: {
            en: '“It’s not cheating if you’re fabulous.”',
            it: '«Non è barare se sei favolosa.»',
        },
    },
    gambit_lens: {
        uniqueId: 'gambit_lens',
        slot: 'lens',
        rarity: 'unique',
        name: { en: 'Caua’s Gambit Lens', it: 'La Lente del Gambetto di Caua' },
        effect: { gambitLens: true, bonusStartEnergy: -1 },
        lines: {
            en: ['Contested Pot row & column can each be claimed once per tray', '−1 Starting Energy'],
            it: ['Riga e colonna del Piatto Conteso si possono prendere entrambe a set', '−1 Energia Iniziale'],
        },
        flavor: {
            en: '“Every line is a fork if you look long enough.”',
            it: '«Ogni linea è una forchetta, se la guardi abbastanza.»',
        },
    },
    capacitor_core: {
        uniqueId: 'capacitor_core',
        slot: 'core',
        rarity: 'unique',
        name: { en: 'Ari’s Capacitor Core', it: 'Il Nucleo Condensatore di Ari' },
        effect: { capacitorCore: true, focus: 1 },
        lines: {
            en: ['Every 3rd natural line clear fires a Rivet Laser clearing up to 4 tiles', '+1 Focus'],
            it: ['Ogni 3ª linea naturale spara un Laser Rivetto che rimuove fino a 4 celle', '+1 Concentrazione'],
        },
        flavor: {
            en: '“If it doesn’t spark, it isn’t finished.”',
            it: '«Se non fa scintille, non è finito.»',
        },
    },
    system_interface: {
        uniqueId: 'system_interface',
        slot: 'lens',
        rarity: 'unique',
        name: { en: 'The Architect’s System Interface', it: 'L’Interfaccia di Sistema di Dada' },
        effect: { systemInterface: true, insight: 1 },
        lines: {
            en: ['[SYSTEM] Mini-Directive every 3 trays (+150 pts & +1 Energy, no penalty)', '+1 Insight'],
            it: ['[SISTEMA] Mini-Direttiva ogni 3 set (+150 pt & +1 Energia, zero penalità)', '+1 Intuito'],
        },
        flavor: {
            en: '“[SYSTEM] Daily Quest available. Refusal is… noted.”',
            it: '«[SISTEMA] Missione giornaliera disponibile. Il rifiuto è… annotato.»',
        },
    },
    starr_keychain: {
        uniqueId: 'starr_keychain',
        slot: 'charm',
        rarity: 'unique',
        name: { en: 'Stefano’s Starr Keychain', it: 'Il Portachiavi Starr di Stefano' },
        effect: { starrKeychain: true },
        lines: {
            en: ['Start every encounter with a deterministic Starr Drop bonus (Rare→Legendary!)'],
            it: ['Inizia ogni incontro con uno Starr Drop deterministico (Raro→Leggendario!)'],
        },
        flavor: {
            en: '“One more drop. Just one. …Okay, one more.”',
            it: '«Ancora un drop. Solo uno. …Ok, ancora uno.»',
        },
    },
    colossus_knuckle: {
        uniqueId: 'colossus_knuckle',
        slot: 'gauntlet',
        rarity: 'unique',
        name: { en: 'Ico’s Colossus Knuckle', it: 'Il Pugno del Colosso di Ico' },
        effect: { colossusKnuckle: true, resolve: 1 },
        lines: {
            en: ['After a natural cross-clear, your next clear this tray deals ×1.5 DMG/pts', '+1 Resolve'],
            it: ['Dopo una croce naturale, la prossima pulizia del set fa ×1.5 Danni/pt', '+1 Tenacia'],
        },
        flavor: {
            en: '“Charge it. Hold it. RELEASE IT.”',
            it: '«Caricalo. Tienilo. SCATENALO.»',
        },
    },
    chaos_die: {
        uniqueId: 'chaos_die',
        slot: 'charm',
        rarity: 'unique',
        name: { en: 'Ferdi’s Chaos Die', it: 'Il Dado del Caos di Ferdi' },
        effect: { chaosDie: true, insight: 1 },
        lines: {
            en: ['Once per encounter: Chaos Reroll swaps a tray slot to a fitting Wild piece', '+1 Insight'],
            it: ['1×/incontro: Rilancio Caos scambia uno slot con un pezzo Jolly giocabile', '+1 Intuito'],
        },
        flavor: {
            en: '“I don’t know what it does. That’s why it works.”',
            it: '«Non so cosa fa. Per questo funziona.»',
        },
    },
    sugar_cube: {
        uniqueId: 'sugar_cube',
        slot: 'core',
        rarity: 'unique',
        name: { en: 'Maty’s Sugar Cube', it: 'La Zolletta di Maty' },
        effect: { sugarCube: true, maxEnergyMod: -1 },
        lines: {
            en: ['Streak 2+ boosts line points +10% per step above 1 (up to +30%)', '−1 Max Energy'],
            it: ['Serie 2+ potenzia i punti linea +10% per passo oltre 1 (fino a +30%)', '−1 Energia Massima'],
        },
        flavor: {
            en: '“Sweet, small, and absolutely not slowing down.”',
            it: '«Dolce, piccola e assolutamente senza freni.»',
        },
    },
});

export const UNIQUE_LIST = Object.freeze(Object.values(UNIQUES));

// 5 Crafting Chips
export const CRAFTING_CHIPS = Object.freeze({
    transmute: {
        id: 'transmute',
        icon: '◐',
        color: '#60a5fa',
        shardCost: 15,
        name: { en: 'Transmute Chip', it: 'Fiche Trasmuta' },
        desc: {
            en: 'Upgrades a Normal item to Magic (1 Prefix + 1 Suffix).',
            it: 'Potenzia un oggetto Normale in Magico (1 Prefisso + 1 Suffisso).',
        },
    },
    regal: {
        id: 'regal',
        icon: '♛',
        color: '#facc15',
        shardCost: 30,
        name: { en: 'Regal Chip', it: 'Fiche Regale' },
        desc: {
            en: 'Upgrades a Magic item to Rare and adds +1 spatial/verb affix.',
            it: 'Potenzia un oggetto Magico in Raro aggiungendo +1 affisso.',
        },
    },
    exalt: {
        id: 'exalt',
        icon: '★',
        color: '#f59e0b',
        shardCost: 45,
        name: { en: 'Exalt Chip', it: 'Fiche Esalta' },
        desc: {
            en: 'Adds +1 affix to a Rare item (up to 4 total).',
            it: 'Aggiunge +1 affisso a un oggetto Raro (fino a 4 totali).',
        },
    },
    chaos: {
        id: 'chaos',
        icon: '❖',
        color: '#c084fc',
        shardCost: 35,
        name: { en: 'Chaos Chip', it: 'Fiche Caos' },
        desc: {
            en: 'Rerolls all explicit affixes on a Rare item (2–4 affixes).',
            it: 'Rilancia tutti gli affissi espliciti su un oggetto Raro (2–4 affissi).',
        },
    },
    loaded_die: {
        id: 'loaded_die',
        icon: '⚄',
        color: '#ef4444',
        shardCost: 60,
        name: { en: 'Loaded Die', it: 'Dado Truccato' },
        desc: {
            en: 'Corrupts any item: grants a bonus corrupted implicit and permanently locks it.',
            it: 'Corrompe un oggetto: dona un implicito corrotto bonus e lo blocca per sempre.',
        },
    },
});

export const CRAFTING_CHIP_LIST = Object.freeze(Object.values(CRAFTING_CHIPS));

// ---------------------------------------------------------------------------
// 7. Mastery Drill Presets (One-Shot 60-90s Attribute Puzzles per Chapter)
// ---------------------------------------------------------------------------
export const MASTERY_DRILLS = Object.freeze({
    insight: {
        attr: 'insight',
        name: { en: 'Foresight Trial', it: 'Prova di Intuito' },
        desc: {
            en: 'Plan ahead using your Next Tray preview to hit clean multi-line clears.',
            it: 'Pianifica con l’anteprima del prossimo set per pulizie multiple.',
        },
        makeConfig: (chapter, seed) => ({
            seed,
            chapter,
            objectiveKind: OBJ.LINES,
            passTarget: 3 + chapter,
            jackpotTarget: 5 + chapter,
            maxPlacements: 18,
            ...layout([
                '........',
                '........',
                '........',
                '...##...',
                '...##...',
                '........',
                '........',
                '........',
            ]),
        }),
    },
    resolve: {
        attr: 'resolve',
        name: { en: 'Crucible Streak', it: 'Serie del Crogiolo' },
        desc: {
            en: 'Hold your Combo Fuse alive under pressure to reach the target streak.',
            it: 'Mantieni viva la Miccia Combo sotto pressione per raggiungere la serie.',
        },
        makeConfig: (chapter, seed) => ({
            seed,
            chapter,
            objectiveKind: OBJ.STREAK,
            passTarget: 2 + Math.min(chapter, 3),
            jackpotTarget: 4 + Math.min(chapter, 3),
            maxPlacements: 21,
            ...layout([
                '........',
                '........',
                '........',
                '........',
                '........',
                '........',
                '###..###',
                '###..###',
            ]),
        }),
    },
    focus: {
        attr: 'focus',
        name: { en: 'Precision Cross', it: 'Croce di Precisione' },
        desc: {
            en: 'Engineer intersecting row + column clears in tight move budgets.',
            it: 'Costruisci pulizie a croce (riga + colonna) in poche mosse.',
        },
        makeConfig: (chapter, seed) => ({
            seed,
            chapter,
            objectiveKind: OBJ.CROSS,
            passTarget: 1,
            jackpotTarget: 2,
            maxPlacements: 21,
            ...layout([
                '...#....',
                '...#....',
                '...#....',
                '###.####',
                '...#....',
                '...#....',
                '........',
                '........',
            ]),
        }),
    },
});

// ---------------------------------------------------------------------------
// 8. Three Complete Chapters (7-Row Branching Maps, 13–14 Nodes Each)
// ---------------------------------------------------------------------------
export const CHAPTERS = Object.freeze([
    // ========================= CHAPTER 1 =========================
    {
        id: 'ch1',
        index: 0,
        chapterNum: 1,
        name: { en: 'Chapter I · The Velvet Ante', it: 'Capitolo I · Il Panno di Velluto' },
        subtitle: { en: 'Fundamentals, Relics & Your First Rival', it: 'Fondamentali, Reliquie e il Primo Rivale' },
        boss: {
            nodeId: 'ch1_r6_boss',
            bossKind: BOSS.PIT_BOSS,
            name: { en: 'The Pit Boss', it: 'Il Capo Sala' },
            title: { en: 'Vault Keeper · VS-AI + 3 Relics', it: 'Custode del Caveau · VS-IA + 3 Reliquie' },
            mechanic: {
                en: 'Turn-locked mirror duel over 10 trays with 3 Sealed Vault Relics & Contested Pot lines.',
                it: 'Duello a turni su 10 set con 3 Reliquie Sigillate e linee del Piatto Conteso.',
            },
            reward: {
                en: 'Guaranteed Unique Relic + Chapter II Unlock',
                it: 'Oggetto Unico Garantito + Sblocco Capitolo II',
            },
        },
        nodes: [
            // Row 0 — Entry
            {
                id: 'ch1_r0_entry',
                row: 0,
                col: 1,
                type: 'objective',
                name: { en: 'Opening Deal', it: 'Prima Mano' },
                next: ['ch1_r1_lines', 'ch1_r1_streak'],
                encounter: {
                    seed: 0x10101,
                    chapter: 1,
                    objectiveKind: OBJ.SCORE,
                    passTarget: 900,
                    jackpotTarget: 1500,
                    maxPlacements: 27,
                    ...layout([
                        '........', '........', '........', '........',
                        '........', '........', '........', '........',
                    ]),
                },
            },
            // Row 1 — Branch (2 choices)
            {
                id: 'ch1_r1_lines',
                row: 1,
                col: 0,
                type: 'objective',
                name: { en: 'Clean Sweep', it: 'Tavolo Pulito' },
                next: ['ch1_r2_drill', 'ch1_r2_relics'],
                encounter: {
                    seed: 0x10201,
                    chapter: 1,
                    objectiveKind: OBJ.LINES,
                    passTarget: 5,
                    jackpotTarget: 8,
                    maxPlacements: 27,
                    ...layout([
                        '........', '........', '........', '...##...',
                        '...##...', '........', '........', '........',
                    ]),
                },
            },
            {
                id: 'ch1_r1_streak',
                row: 1,
                col: 2,
                type: 'objective',
                name: { en: 'Hot Hand', it: 'Mano Calda' },
                next: ['ch1_r2_relics', 'ch1_r2_trial'],
                encounter: {
                    seed: 0x10202,
                    chapter: 1,
                    objectiveKind: OBJ.STREAK,
                    passTarget: 3,
                    jackpotTarget: 5,
                    maxPlacements: 27,
                    ...layout([
                        '........', '........', '........', '........',
                        '........', '........', '##.##.##', '##.##.##',
                    ]),
                },
            },
            // Row 2 — 3 choices: Drill Shrine, Relic Hunt, Skill Trial
            {
                id: 'ch1_r2_drill',
                row: 2,
                col: 0,
                type: 'drill',
                name: { en: 'Dealer’s Shrine', it: 'Altare del Mazziere' },
                next: ['ch1_r3_cross', 'ch1_r3_forge'],
                drillSeed: 0x10301,
            },
            {
                id: 'ch1_r2_relics',
                row: 2,
                col: 1,
                type: 'objective',
                name: { en: 'Brass Seals', it: 'Sigilli d’Ottone' },
                next: ['ch1_r3_cross', 'ch1_r3_forge'],
                encounter: {
                    seed: 0x10302,
                    chapter: 1,
                    objectiveKind: OBJ.RELICS,
                    passTarget: 3,
                    jackpotTarget: 3,
                    maxPlacements: 27,
                    ...layout([
                        '........', '........', '..R..R..', '........',
                        '........', '....R...', '........', '........',
                    ]),
                },
            },
            {
                id: 'ch1_r2_trial',
                row: 2,
                col: 2,
                type: 'skill_trial',
                name: { en: 'Chisel Gauntlet', it: 'Prova dello Scalpello' },
                trialSkillId: 'chisel',
                next: ['ch1_r3_forge', 'ch1_r3_allclear'],
                levels: [
                    {
                        label: { en: 'Trial I · Carve the Lane', it: 'Prova I · Apri il Varco' },
                        seed: 0x10311,
                        chapter: 1,
                        objectiveKind: OBJ.LINES,
                        passTarget: 3,
                        jackpotTarget: 5,
                        maxPlacements: 18,
                        ...layout([
                            '........', '.#....#.', '.#....#.', '.#....#.',
                            '.#....#.', '........', '........', '........',
                        ]),
                    },
                    {
                        label: { en: 'Trial II · Surgical Mastery', it: 'Prova II · Maestria Chirurgica' },
                        seed: 0x10312,
                        chapter: 1,
                        objectiveKind: OBJ.SCORE,
                        passTarget: 1200,
                        jackpotTarget: 1800,
                        maxPlacements: 24,
                        ...layout([
                            '##....##', '##....##', '........', '...##...',
                            '...##...', '........', '##....##', '##....##',
                        ]),
                    },
                ],
            },
            // Row 3 — Cross-Clears, Forge/Vault, Constructive All Clear
            {
                id: 'ch1_r3_cross',
                row: 3,
                col: 0,
                type: 'objective',
                name: { en: 'Crossfire Felt', it: 'Fuoco Incrociato' },
                next: ['ch1_r4_rival', 'ch1_r4_score'],
                encounter: {
                    seed: 0x10401,
                    chapter: 1,
                    objectiveKind: OBJ.CROSS,
                    passTarget: 1,
                    jackpotTarget: 2,
                    maxPlacements: 24,
                    ...layout([
                        '...#....', '...#....', '...#....', '###.####',
                        '...#....', '...#....', '........', '........',
                    ]),
                },
            },
            {
                id: 'ch1_r3_forge',
                row: 3,
                col: 1,
                type: 'forge',
                name: { en: 'Gilded Vault', it: 'Caveau Dorato' },
                next: ['ch1_r4_rival', 'ch1_r4_score'],
            },
            {
                id: 'ch1_r3_allclear',
                row: 3,
                col: 2,
                type: 'objective',
                name: { en: 'Clean Slate', it: 'Tabula Rasa' },
                next: ['ch1_r4_score'],
                encounter: {
                    seed: 0x10403,
                    chapter: 1,
                    objectiveKind: OBJ.ALL_CLEAR,
                    passTarget: 1,
                    jackpotTarget: 1,
                    maxPlacements: 18,
                    ...layout([
                        '........', '........', '........', '........',
                        '........', '........', '........', '..######',
                    ]),
                },
            },
            // Row 4 — VS-AI Rival (guaranteed Support Gem!) & High-Stakes Objective
            {
                id: 'ch1_r4_rival',
                row: 4,
                col: 0,
                type: 'rival',
                name: { en: 'Rival · The Shark', it: 'Rivale · Lo Squalo' },
                guaranteedSupport: true,
                aiPersonality: AI.GREEDY,
                aiBeamWidth: 6,
                aiDepth: 2,
                rivalTitle: { en: 'Greedy Clearer · Contested Pot', it: 'Avido · Piatto Conteso' },
                next: ['ch1_r5_vault', 'ch1_r5_lines'],
                encounter: {
                    seed: 0x10501,
                    chapter: 1,
                    objectiveKind: OBJ.RIVAL_RACE,
                    passTarget: 1200,
                    jackpotTarget: 2000,
                    maxPlacements: 24,
                    contestedPotEnabled: true,
                    ...layout([
                        '........', '........', '........', '...##...',
                        '...##...', '........', '........', '........',
                    ]),
                },
            },
            {
                id: 'ch1_r4_score',
                row: 4,
                col: 2,
                type: 'objective',
                name: { en: 'High Stakes', it: 'Posta Alta' },
                next: ['ch1_r5_vault', 'ch1_r5_lines'],
                encounter: {
                    seed: 0x10502,
                    chapter: 1,
                    objectiveKind: OBJ.SCORE,
                    passTarget: 1400,
                    jackpotTarget: 2200,
                    maxPlacements: 30,
                    ...layout([
                        '##......', '.##.....', '..##....', '...##...',
                        '....##..', '.....##.', '........', '........',
                    ]),
                },
            },
            // Row 5 — Pre-Boss Prep
            {
                id: 'ch1_r5_vault',
                row: 5,
                col: 0,
                type: 'objective',
                name: { en: 'Vault Ante', it: 'Anticamera del Caveau' },
                next: ['ch1_r6_boss'],
                encounter: {
                    seed: 0x10601,
                    chapter: 1,
                    objectiveKind: OBJ.RELICS,
                    passTarget: 4,
                    jackpotTarget: 4,
                    maxPlacements: 30,
                    ...layout([
                        '........', '..R..R..', '........', '........',
                        '........', '........', '..R..R..', '........',
                    ]),
                },
            },
            {
                id: 'ch1_r5_lines',
                row: 5,
                col: 2,
                type: 'objective',
                name: { en: 'Final Warm-Up', it: 'Ultimo Riscaldamento' },
                next: ['ch1_r6_boss'],
                encounter: {
                    seed: 0x10602,
                    chapter: 1,
                    objectiveKind: OBJ.LINES,
                    passTarget: 7,
                    jackpotTarget: 10,
                    maxPlacements: 30,
                    ...layout([
                        '........', '.#....#.', '.#....#.', '.#....#.',
                        '.#....#.', '.#....#.', '........', '........',
                    ]),
                },
            },
            // Row 6 — Chapter 1 Boss: The Pit Boss
            {
                id: 'ch1_r6_boss',
                row: 6,
                col: 1,
                type: 'boss',
                name: { en: 'The Pit Boss', it: 'Il Capo Sala' },
                guaranteedRarity: 'unique',
                aiPersonality: AI.RELIC,
                aiBeamWidth: 8,
                aiDepth: 2,
                next: [],
                encounter: {
                    seed: 0x10777,
                    chapter: 1,
                    objectiveKind: OBJ.RIVAL_RACE,
                    bossKind: BOSS.PIT_BOSS,
                    passTarget: 1800,
                    jackpotTarget: 2800,
                    maxPlacements: 30,
                    contestedPotEnabled: true,
                    ...layout([
                        '........', '........', '..R..R..', '........',
                        '........', '....R...', '........', '........',
                    ]),
                },
            },
        ],
    },

    // ========================= CHAPTER 2 =========================
    {
        id: 'ch2',
        index: 1,
        chapterNum: 2,
        name: { en: 'Chapter II · The Brass Roulette', it: 'Capitolo II · La Roulette d’Ottone' },
        subtitle: { en: 'Targeting, Hot Quadrants & Second Active Slot', it: 'Precisione, Quadranti Caldi & Secondo Slot' },
        boss: {
            nodeId: 'ch2_r6_boss',
            bossKind: BOSS.ROULETTE_QUEEN,
            name: { en: 'The Roulette Queen', it: 'La Regina della Roulette' },
            title: { en: 'Asymmetric Boss · 3,200 HP', it: 'Boss Asimmetrico · 3.200 PV' },
            mechanic: {
                en: '3,200 Boss HP over 12 trays. Brass wheel rotates a 4×4 Hot Quadrant every 2 trays for 2× Boss Damage.',
                it: '3.200 PV in 12 set. La ruota ruota un Quadrante Caldo 4×4 ogni 2 set per 2× Danni Boss.',
            },
            reward: {
                en: 'Unlocks 2nd Active Skill Slot + Guaranteed Unique',
                it: 'Sblocca il 2° Slot Abilità Attiva + Unico Garantito',
            },
        },
        nodes: [
            // Row 0
            {
                id: 'ch2_r0_entry',
                row: 0,
                col: 1,
                type: 'objective',
                name: { en: 'Spin the Wheel', it: 'Gira la Ruota' },
                next: ['ch2_r1_cross', 'ch2_r1_relics'],
                encounter: {
                    seed: 0x20101,
                    chapter: 2,
                    objectiveKind: OBJ.SCORE,
                    passTarget: 1600,
                    jackpotTarget: 2400,
                    maxPlacements: 30,
                    ...layout([
                        '........', '........', '........', '...##...',
                        '...##...', '........', '........', '........',
                    ]),
                },
            },
            // Row 1
            {
                id: 'ch2_r1_cross',
                row: 1,
                col: 0,
                type: 'objective',
                name: { en: 'Brass Spokes', it: 'Raggi d’Ottone' },
                next: ['ch2_r2_drill', 'ch2_r2_streak'],
                encounter: {
                    seed: 0x20201,
                    chapter: 2,
                    objectiveKind: OBJ.CROSS,
                    passTarget: 1,
                    jackpotTarget: 3,
                    maxPlacements: 24,
                    ...layout([
                        '...#....', '...#....', '...#....', '###.####',
                        '...#....', '...#....', '........', '........',
                    ]),
                },
            },
            {
                id: 'ch2_r1_relics',
                row: 1,
                col: 2,
                type: 'objective',
                name: { en: 'Gilded Vaults', it: 'Scrigni Dorati' },
                next: ['ch2_r2_streak', 'ch2_r2_trial'],
                encounter: {
                    seed: 0x20202,
                    chapter: 2,
                    objectiveKind: OBJ.RELICS,
                    passTarget: 4,
                    jackpotTarget: 4,
                    maxPlacements: 27,
                    ...layout([
                        '........', '.R....R.', '........', '........',
                        '........', '........', '.R....R.', '........',
                    ]),
                },
            },
            // Row 2 — Drill, Streak, Skill Trial (Exchange)
            {
                id: 'ch2_r2_drill',
                row: 2,
                col: 0,
                type: 'drill',
                name: { en: 'Roulette Shrine', it: 'Altare della Roulette' },
                next: ['ch2_r3_lines', 'ch2_r3_forge'],
                drillSeed: 0x20301,
            },
            {
                id: 'ch2_r2_streak',
                row: 2,
                col: 1,
                type: 'objective',
                name: { en: 'Red & Black Run', it: 'Serie Rosso & Nero' },
                next: ['ch2_r3_lines', 'ch2_r3_forge'],
                encounter: {
                    seed: 0x20302,
                    chapter: 2,
                    objectiveKind: OBJ.STREAK,
                    passTarget: 4,
                    jackpotTarget: 6,
                    maxPlacements: 27,
                    ...layout([
                        '........', '........', '........', '........',
                        '........', '........', '##.##.##', '##.##.##',
                    ]),
                },
            },
            {
                id: 'ch2_r2_trial',
                row: 2,
                col: 2,
                type: 'skill_trial',
                name: { en: 'Exchange Gauntlet', it: 'Prova dello Scambio' },
                trialSkillId: 'exchange',
                next: ['ch2_r3_forge', 'ch2_r3_allclear'],
                levels: [
                    {
                        label: { en: 'Trial I · Sleight of Tray', it: 'Prova I · Cambio Mano' },
                        seed: 0x20311,
                        chapter: 2,
                        objectiveKind: OBJ.LINES,
                        passTarget: 5,
                        jackpotTarget: 8,
                        maxPlacements: 21,
                        ...layout([
                            '........', '.######.', '.#....#.', '.#....#.',
                            '.#....#.', '.#....#.', '.######.', '........',
                        ]),
                    },
                    {
                        label: { en: 'Trial II · Future Tempo', it: 'Prova II · Ritmo Futuro' },
                        seed: 0x20312,
                        chapter: 2,
                        objectiveKind: OBJ.SCORE,
                        passTarget: 1900,
                        jackpotTarget: 2800,
                        maxPlacements: 27,
                        ...layout([
                            '##....##', '##....##', '........', '........',
                            '........', '........', '##....##', '##....##',
                        ]),
                    },
                ],
            },
            // Row 3
            {
                id: 'ch2_r3_lines',
                row: 3,
                col: 0,
                type: 'objective',
                name: { en: 'Croupier’s Cascade', it: 'Cascata del Croupier' },
                next: ['ch2_r4_rival', 'ch2_r4_score'],
                encounter: {
                    seed: 0x20401,
                    chapter: 2,
                    objectiveKind: OBJ.LINES,
                    passTarget: 8,
                    jackpotTarget: 11,
                    maxPlacements: 30,
                    ...layout([
                        '........', '.#....#.', '.#....#.', '.#....#.',
                        '.#....#.', '.#....#.', '........', '........',
                    ]),
                },
            },
            {
                id: 'ch2_r3_forge',
                row: 3,
                col: 1,
                type: 'forge',
                name: { en: 'Brass Foundry', it: 'Fonderia d’Ottone' },
                next: ['ch2_r4_rival', 'ch2_r4_score'],
            },
            {
                id: 'ch2_r3_allclear',
                row: 3,
                col: 2,
                type: 'objective',
                name: { en: 'Zero Pocket', it: 'Casella Zero' },
                next: ['ch2_r4_score'],
                encounter: {
                    seed: 0x20403,
                    chapter: 2,
                    objectiveKind: OBJ.ALL_CLEAR,
                    passTarget: 1,
                    jackpotTarget: 1,
                    maxPlacements: 18,
                    ...layout([
                        '........', '........', '........', '........',
                        '........', '........', '........', '######..',
                    ]),
                },
            },
            // Row 4 — Rival (Combo Hoarder) & Score
            {
                id: 'ch2_r4_rival',
                row: 4,
                col: 0,
                type: 'rival',
                name: { en: 'Rival · The Spinner', it: 'Rivale · Il Croupier Nero' },
                guaranteedSupport: true,
                aiPersonality: AI.COMBO,
                aiBeamWidth: 10,
                aiDepth: 2,
                rivalTitle: { en: 'Combo Hoarder · Contested Pot', it: 'Accumulatore Serie · Piatto Conteso' },
                next: ['ch2_r5_cross', 'ch2_r5_relics'],
                encounter: {
                    seed: 0x20501,
                    chapter: 2,
                    objectiveKind: OBJ.RIVAL_RACE,
                    passTarget: 1800,
                    jackpotTarget: 2800,
                    maxPlacements: 27,
                    contestedPotEnabled: true,
                    ...layout([
                        '##....##', '##....##', '........', '........',
                        '........', '........', '##....##', '##....##',
                    ]),
                },
            },
            {
                id: 'ch2_r4_score',
                row: 4,
                col: 2,
                type: 'objective',
                name: { en: 'Double Zero', it: 'Doppio Zero' },
                next: ['ch2_r5_cross', 'ch2_r5_relics'],
                encounter: {
                    seed: 0x20502,
                    chapter: 2,
                    objectiveKind: OBJ.SCORE,
                    passTarget: 2100,
                    jackpotTarget: 3200,
                    maxPlacements: 30,
                    ...layout([
                        '##......', '.##.....', '..##....', '...##...',
                        '....##..', '.....##.', '......##', '........',
                    ]),
                },
            },
            // Row 5
            {
                id: 'ch2_r5_cross',
                row: 5,
                col: 0,
                type: 'objective',
                name: { en: 'Queen’s Gambit', it: 'Gambetto della Regina' },
                next: ['ch2_r6_boss'],
                encounter: {
                    seed: 0x20601,
                    chapter: 2,
                    objectiveKind: OBJ.CROSS,
                    passTarget: 2,
                    jackpotTarget: 3,
                    maxPlacements: 27,
                    ...layout([
                        '...#....', '...#....', '...#....', '###.####',
                        '...#....', '...#....', '........', '........',
                    ]),
                },
            },
            {
                id: 'ch2_r5_relics',
                row: 5,
                col: 2,
                type: 'objective',
                name: { en: 'Crown Jewels', it: 'Gioielli della Corona' },
                next: ['ch2_r6_boss'],
                encounter: {
                    seed: 0x20602,
                    chapter: 2,
                    objectiveKind: OBJ.RELICS,
                    passTarget: 5,
                    jackpotTarget: 5,
                    maxPlacements: 30,
                    ...layout([
                        '........', '..R..R..', '........', '...R....',
                        '........', '..R..R..', '........', '........',
                    ]),
                },
            },
            // Row 6 — Chapter 2 Boss: The Roulette Queen
            {
                id: 'ch2_r6_boss',
                row: 6,
                col: 1,
                type: 'boss',
                name: { en: 'The Roulette Queen', it: 'La Regina della Roulette' },
                guaranteedRarity: 'unique',
                unlocksSecondSkillSlot: true,
                next: [],
                encounter: {
                    seed: 0x20777,
                    chapter: 2,
                    objectiveKind: OBJ.BOSS_HP,
                    bossKind: BOSS.ROULETTE_QUEEN,
                    bossHp: 3200,
                    passTarget: 3200,
                    jackpotTarget: 24, // Finish within 24 placements for Jackpot!
                    maxPlacements: 36,
                    ...layout([
                        '........', '........', '........', '...##...',
                        '...##...', '........', '........', '........',
                    ]),
                },
            },
        ],
    },

    // ========================= CHAPTER 3 =========================
    {
        id: 'ch3',
        index: 2,
        chapterNum: 3,
        name: { en: 'Chapter III · The Mirror Parlor', it: 'Capitolo III · Il Salone degli Specchi' },
        subtitle: { en: 'Full Build Mastery, Shifting Rules & Endless Atlas', it: 'Maestria Completa, Regole Mutevoli & Atlante' },
        boss: {
            nodeId: 'ch3_r6_boss',
            bossKind: BOSS.MIRROR_DEALER,
            name: { en: 'The Mirror Dealer', it: 'Il Mazziere Specchio' },
            title: { en: 'Expert Beam VS-AI · Shifting Mods', it: 'IA Esperta · Modificatori Mutevoli' },
            mechanic: {
                en: 'Expert Beam Rival on the exact seeded tray stream + telegraphed Map Modifier shift every 3 trays + Contested Pot.',
                it: 'Rivale IA esperto sugli stessi pezzi + cambio Modificatore ogni 3 set + Piatto Conteso.',
            },
            reward: {
                en: 'Guaranteed Unique + Endless Atlas Mastery Crown',
                it: 'Unico Garantito + Corona Maestria Atlante Infinito',
            },
        },
        nodes: [
            // Row 0
            {
                id: 'ch3_r0_entry',
                row: 0,
                col: 1,
                type: 'objective',
                name: { en: 'Hall of Glass', it: 'Sala di Vetro' },
                next: ['ch3_r1_score', 'ch3_r1_streak'],
                encounter: {
                    seed: 0x30101,
                    chapter: 3,
                    objectiveKind: OBJ.SCORE,
                    passTarget: 2200,
                    jackpotTarget: 3400,
                    maxPlacements: 30,
                    ...layout([
                        '##....##', '##....##', '........', '........',
                        '........', '........', '##....##', '##....##',
                    ]),
                },
            },
            // Row 1
            {
                id: 'ch3_r1_score',
                row: 1,
                col: 0,
                type: 'objective',
                name: { en: 'Silver Ledger', it: 'Registro d’Argento' },
                next: ['ch3_r2_drill', 'ch3_r2_relics'],
                encounter: {
                    seed: 0x30201,
                    chapter: 3,
                    objectiveKind: OBJ.LINES,
                    passTarget: 9,
                    jackpotTarget: 13,
                    maxPlacements: 30,
                    ...layout([
                        '........', '.#....#.', '.#....#.', '.#....#.',
                        '.#....#.', '.#....#.', '........', '........',
                    ]),
                },
            },
            {
                id: 'ch3_r1_streak',
                row: 1,
                col: 2,
                type: 'objective',
                name: { en: 'Unbroken Chain', it: 'Catena Spezzata Mai' },
                next: ['ch3_r2_relics', 'ch3_r2_trial'],
                encounter: {
                    seed: 0x30202,
                    chapter: 3,
                    objectiveKind: OBJ.STREAK,
                    passTarget: 5,
                    jackpotTarget: 7,
                    maxPlacements: 30,
                    ...layout([
                        '........', '........', '........', '...##...',
                        '...##...', '........', '##.##.##', '........',
                    ]),
                },
            },
            // Row 2 — Drill, Relics, Skill Trial (Midas Mark)
            {
                id: 'ch3_r2_drill',
                row: 2,
                col: 0,
                type: 'drill',
                name: { en: 'Mirror Shrine', it: 'Altare dello Specchio' },
                next: ['ch3_r3_cross', 'ch3_r3_forge'],
                drillSeed: 0x30301,
            },
            {
                id: 'ch3_r2_relics',
                row: 2,
                col: 1,
                type: 'objective',
                name: { en: 'Shattered Seals', it: 'Sigilli Infranti' },
                next: ['ch3_r3_cross', 'ch3_r3_forge'],
                encounter: {
                    seed: 0x30302,
                    chapter: 3,
                    objectiveKind: OBJ.RELICS,
                    passTarget: 5,
                    jackpotTarget: 5,
                    maxPlacements: 30,
                    ...layout([
                        '........', '.R....R.', '........', '...R....',
                        '........', '.R....R.', '........', '........',
                    ]),
                },
            },
            {
                id: 'ch3_r2_trial',
                row: 2,
                col: 2,
                type: 'skill_trial',
                name: { en: 'Midas Gauntlet', it: 'Prova di Mida' },
                trialSkillId: 'midas',
                next: ['ch3_r3_forge', 'ch3_r3_allclear'],
                levels: [
                    {
                        label: { en: 'Trial I · Touch of Gold', it: 'Prova I · Tocco d’Oro' },
                        seed: 0x30311,
                        chapter: 3,
                        objectiveKind: OBJ.LINES,
                        passTarget: 6,
                        jackpotTarget: 9,
                        maxPlacements: 24,
                        ...layout([
                            '........', '........', '..####..', '..#..#..',
                            '..#..#..', '..####..', '........', '........',
                        ]),
                    },
                    {
                        label: { en: 'Trial II · Alchemy Engine', it: 'Prova II · Motore Alchemico' },
                        seed: 0x30312,
                        chapter: 3,
                        objectiveKind: OBJ.SCORE,
                        passTarget: 2600,
                        jackpotTarget: 3800,
                        maxPlacements: 30,
                        ...layout([
                            '...#....', '...#....', '...#....', '###.####',
                            '...#....', '...#....', '........', '........',
                        ]),
                    },
                ],
            },
            // Row 3
            {
                id: 'ch3_r3_cross',
                row: 3,
                col: 0,
                type: 'objective',
                name: { en: 'Prism Intersection', it: 'Incrocio Prismatico' },
                next: ['ch3_r4_rival', 'ch3_r4_score'],
                encounter: {
                    seed: 0x30401,
                    chapter: 3,
                    objectiveKind: OBJ.CROSS,
                    passTarget: 2,
                    jackpotTarget: 4,
                    maxPlacements: 27,
                    ...layout([
                        '...#....', '...#....', '...#....', '###.####',
                        '...#....', '...#....', '........', '........',
                    ]),
                },
            },
            {
                id: 'ch3_r3_forge',
                row: 3,
                col: 1,
                type: 'forge',
                name: { en: 'Parlor Treasury', it: 'Tesoreria del Salone' },
                next: ['ch3_r4_rival', 'ch3_r4_score'],
            },
            {
                id: 'ch3_r3_allclear',
                row: 3,
                col: 2,
                type: 'objective',
                name: { en: 'Crystal Void', it: 'Vuoto di Cristallo' },
                next: ['ch3_r4_score'],
                encounter: {
                    seed: 0x30403,
                    chapter: 3,
                    objectiveKind: OBJ.ALL_CLEAR,
                    passTarget: 1,
                    jackpotTarget: 1,
                    maxPlacements: 18,
                    ...layout([
                        '........', '........', '........', '........',
                        '........', '........', '........', '.######.',
                    ]),
                },
            },
            // Row 4 — Rival (Space Preserver) & High Score
            {
                id: 'ch3_r4_rival',
                row: 4,
                col: 0,
                type: 'rival',
                name: { en: 'Rival · The Architect', it: 'Rivale · L’Architetto' },
                guaranteedSupport: true,
                aiPersonality: AI.SPACE,
                aiBeamWidth: 14,
                aiDepth: 3,
                rivalTitle: { en: 'Space Preserver · Contested Pot', it: 'Custode Spazio · Piatto Conteso' },
                next: ['ch3_r5_gauntlet', 'ch3_r5_score'],
                encounter: {
                    seed: 0x30501,
                    chapter: 3,
                    objectiveKind: OBJ.RIVAL_RACE,
                    passTarget: 2400,
                    jackpotTarget: 3600,
                    maxPlacements: 30,
                    contestedPotEnabled: true,
                    ...layout([
                        '........', '.#....#.', '.#....#.', '.#....#.',
                        '.#....#.', '........', '........', '........',
                    ]),
                },
            },
            {
                id: 'ch3_r4_score',
                row: 4,
                col: 2,
                type: 'objective',
                name: { en: 'Grand Ante', it: 'Grande Ante' },
                next: ['ch3_r5_gauntlet', 'ch3_r5_score'],
                encounter: {
                    seed: 0x30502,
                    chapter: 3,
                    objectiveKind: OBJ.SCORE,
                    passTarget: 2800,
                    jackpotTarget: 4200,
                    maxPlacements: 30,
                    wagerFlags: WAGER.ALT_CURRENT,
                    ...layout([
                        '##......', '.##.....', '..##....', '...##...',
                        '....##..', '.....##.', '......##', '........',
                    ]),
                },
            },
            // Row 5
            {
                id: 'ch3_r5_gauntlet',
                row: 5,
                col: 0,
                type: 'objective',
                name: { en: 'Dealer’s Threshold', it: 'Soglia del Mazziere' },
                next: ['ch3_r6_boss'],
                encounter: {
                    seed: 0x30601,
                    chapter: 3,
                    objectiveKind: OBJ.LINES,
                    passTarget: 10,
                    jackpotTarget: 14,
                    maxPlacements: 30,
                    ...layout([
                        '##....##', '##....##', '........', '...##...',
                        '...##...', '........', '##....##', '##....##',
                    ]),
                },
            },
            {
                id: 'ch3_r5_score',
                row: 5,
                col: 2,
                type: 'objective',
                name: { en: 'House Edge', it: 'Vantaggio del Banco' },
                next: ['ch3_r6_boss'],
                encounter: {
                    seed: 0x30602,
                    chapter: 3,
                    objectiveKind: OBJ.SCORE,
                    passTarget: 3000,
                    jackpotTarget: 4400,
                    maxPlacements: 30,
                    ...layout([
                        '........', '.######.', '.#....#.', '.#....#.',
                        '.#....#.', '.#....#.', '.######.', '........',
                    ]),
                },
            },
            // Row 6 — Chapter 3 Boss: The Mirror Dealer
            {
                id: 'ch3_r6_boss',
                row: 6,
                col: 1,
                type: 'boss',
                name: { en: 'The Mirror Dealer', it: 'Il Mazziere Specchio' },
                guaranteedRarity: 'unique',
                unlocksAtlasCrown: true,
                aiPersonality: AI.COMBO,
                aiBeamWidth: 16,
                aiDepth: 3,
                next: [],
                encounter: {
                    seed: 0x30777,
                    chapter: 3,
                    objectiveKind: OBJ.RIVAL_RACE,
                    bossKind: BOSS.MIRROR_DEALER,
                    passTarget: 2800,
                    jackpotTarget: 4200,
                    maxPlacements: 30,
                    contestedPotEnabled: true,
                    ...layout([
                        '........', '........', '........', '...##...',
                        '...##...', '........', '........', '........',
                    ]),
                },
            },
        ],
    },

    // ========================= CHAPTER 4: THE FRIENDS' TABLE =========================
    {
        id: 'ch4',
        index: 3,
        chapterNum: 4,
        alwaysUnlocked: true,
        name: { en: 'Chapter IV · The Friends’ Table', it: 'Capitolo IV · Il Tavolo degli Amici' },
        subtitle: { en: '8 Pixel-Art Bosses · Custom Gimmicks & Dada Final Boss', it: '8 Boss Pixel-Art · Meccaniche Uniche & Boss Finale Dada' },
        boss: {
            nodeId: 'ch4_r4_dada',
            bossKind: BOSS.DADA,
            friendId: 'dada',
            name: { en: 'Dada · System Architect', it: 'Dada · Architetto del Sistema' },
            title: { en: 'Final Boss · 2 Phases · 6,000 HP', it: 'Boss Finale · 2 Fasi · 6.000 PV' },
            mechanic: {
                en: 'Solo Leveling [SYSTEM DIRECTIVES], Iron Vault Seals & Phase 2 ARISE Shadow Soldiers.',
                it: '[DIRETTIVE DI SISTEMA], Sigilli di Ferro di Doom e Soldati Ombra ALZATEVI in Fase 2.',
            },
            reward: {
                en: 'The Architect’s System Interface (Mythic Unique)',
                it: 'L’Interfaccia di Sistema di Dada (Unico Mitico)',
            },
        },
        nodes: [
            // Row 0 — Maty (Entry Sprint)
            {
                id: 'ch4_r0_maty',
                row: 0,
                col: 1,
                type: 'boss',
                friendId: 'maty',
                name: { en: 'Maty · Sugar Rush', it: 'Maty · Turbo Zuccherino' },
                guaranteedRarity: 'unique',
                guaranteedUniqueId: 'sugar_cube',
                aiPersonality: AI.COMBO,
                aiBeamWidth: 6,
                aiDepth: 1,
                next: ['ch4_r1_ferdi', 'ch4_r1_isa'],
                encounter: {
                    seed: 0x4F0A01,
                    chapter: 3,
                    objectiveKind: OBJ.RIVAL_RACE,
                    bossKind: BOSS.MATY,
                    passTarget: 2000,
                    jackpotTarget: 3200,
                    maxPlacements: 27,
                    contestedPotEnabled: true,
                    bossParam: 1,
                    ...layoutBoss([
                        '........', '........', '........', '........',
                        '........', '........', '##.##.##', '##.##.##',
                    ]),
                },
            },
            // Row 1 — Ferdi | Isa
            {
                id: 'ch4_r1_ferdi',
                row: 1,
                col: 0,
                type: 'boss',
                friendId: 'ferdi',
                name: { en: 'Ferdi · Wildcard', it: 'Ferdi · Jolly Caotico' },
                guaranteedRarity: 'unique',
                guaranteedUniqueId: 'chaos_die',
                aiPersonality: AI.GREEDY,
                aiBeamWidth: 8,
                aiDepth: 2,
                next: ['ch4_r2_ari', 'ch4_r2_caua'],
                encounter: {
                    seed: 0x4F0F01,
                    chapter: 3,
                    objectiveKind: OBJ.RIVAL_RACE,
                    bossKind: BOSS.FERDI,
                    passTarget: 2200,
                    jackpotTarget: 3400,
                    maxPlacements: 30,
                    contestedPotEnabled: true,
                    ...layoutBoss([
                        '#......#', '........', '........', '...R....',
                        '....R...', '........', '........', '#......#',
                    ]),
                },
            },
            {
                id: 'ch4_r1_isa',
                row: 1,
                col: 2,
                type: 'boss',
                friendId: 'isa',
                name: { en: 'Isa · Velvet Cheat', it: 'Isa · Baro di Velluto' },
                guaranteedRarity: 'unique',
                guaranteedUniqueId: 'sleight_glove',
                aiPersonality: AI.GREEDY,
                aiBeamWidth: 10,
                aiDepth: 2,
                next: ['ch4_r2_ari', 'ch4_r2_caua'],
                encounter: {
                    seed: 0x4F0201,
                    chapter: 3,
                    objectiveKind: OBJ.RIVAL_RACE,
                    bossKind: BOSS.ISA,
                    passTarget: 1800,
                    jackpotTarget: 2800,
                    maxPlacements: 30,
                    contestedPotEnabled: true,
                    ...layoutBoss([
                        '........', '........', '..R.....', '........',
                        '........', '.....R..', '........', '........',
                    ]),
                },
            },
            // Row 2 — Ari | Caua
            {
                id: 'ch4_r2_ari',
                row: 2,
                col: 0,
                type: 'boss',
                friendId: 'ari',
                name: { en: 'Ari · Clockwork', it: 'Ari · Ingegnera' },
                guaranteedRarity: 'unique',
                guaranteedUniqueId: 'capacitor_core',
                next: ['ch4_r3_ico', 'ch4_r3_stefano'],
                encounter: {
                    seed: 0x4F0401,
                    chapter: 3,
                    objectiveKind: OBJ.BOSS_HP,
                    bossKind: BOSS.ARI,
                    bossHp: 3400,
                    passTarget: 3400,
                    jackpotTarget: 26,
                    maxPlacements: 36,
                    ...layoutBoss([
                        '........', '........', '..H.....', '........',
                        '........', '.....H..', '........', '........',
                    ]),
                },
            },
            {
                id: 'ch4_r2_caua',
                row: 2,
                col: 2,
                type: 'boss',
                friendId: 'caua',
                name: { en: 'Caua · Grandmaster', it: 'Caua · Gran Maestro' },
                guaranteedRarity: 'unique',
                guaranteedUniqueId: 'gambit_lens',
                aiPersonality: AI.GAMBIT,
                aiBeamWidth: 32,
                aiDepth: 3,
                next: ['ch4_r3_ico', 'ch4_r3_stefano'],
                encounter: {
                    seed: 0x4F0301,
                    chapter: 3,
                    objectiveKind: OBJ.RIVAL_RACE,
                    bossKind: BOSS.CAWA,
                    passTarget: 2400,
                    jackpotTarget: 3600,
                    maxPlacements: 30,
                    contestedPotEnabled: true,
                    ...layoutBoss([
                        '........', '.#....#.', '........', '...##...',
                        '...##...', '........', '.#....#.', '........',
                    ]),
                },
            },
            // Row 3 — Ico | Stefano
            {
                id: 'ch4_r3_ico',
                row: 3,
                col: 0,
                type: 'boss',
                friendId: 'ico',
                name: { en: 'Ico · The Titan', it: 'Ico · Il Titano' },
                guaranteedRarity: 'unique',
                guaranteedUniqueId: 'colossus_knuckle',
                next: ['ch4_r4_dada'],
                encounter: {
                    seed: 0x4F0901,
                    chapter: 3,
                    objectiveKind: OBJ.BOSS_HP,
                    bossKind: BOSS.ICO,
                    bossHp: 3600,
                    passTarget: 3600,
                    jackpotTarget: 26,
                    maxPlacements: 36,
                    ...layoutBoss([
                        '........', '........', '........', 'A......A',
                        '........', '........', '........', '..####..',
                    ]),
                },
            },
            {
                id: 'ch4_r3_stefano',
                row: 3,
                col: 2,
                type: 'boss',
                friendId: 'stefano',
                name: { en: 'Stefano · Gambler', it: 'Stefano · Starr Drop' },
                guaranteedRarity: 'unique',
                guaranteedUniqueId: 'starr_keychain',
                aiPersonality: AI.COMBO,
                aiBeamWidth: 12,
                aiDepth: 2,
                next: ['ch4_r4_dada'],
                encounter: {
                    seed: 0x4F0501,
                    chapter: 3,
                    objectiveKind: OBJ.RIVAL_RACE,
                    bossKind: BOSS.STEFANO,
                    passTarget: 2600,
                    jackpotTarget: 4000,
                    maxPlacements: 30,
                    contestedPotEnabled: true,
                    ...layoutBoss([
                        '........', '........', '........', '..#..#..',
                        '........', '........', '#......#', '##....##',
                    ]),
                },
            },
            // Row 4 — Dada (FINAL BOSS, 2 Phases)
            {
                id: 'ch4_r4_dada',
                row: 4,
                col: 1,
                type: 'boss',
                friendId: 'dada',
                name: { en: 'Dada · Final Boss', it: 'Dada · Boss Finale' },
                guaranteedRarity: 'unique',
                guaranteedUniqueId: 'system_interface',
                unlocksAtlasCrown: true,
                next: [],
                encounter: {
                    seed: 0x4F0D0D,
                    chapter: 3,
                    objectiveKind: OBJ.BOSS_HP,
                    bossKind: BOSS.DADA,
                    bossHp: 6000,
                    passTarget: 6000,
                    jackpotTarget: 32,
                    maxPlacements: 42,
                    ...layoutBoss([
                        '........', '.H....H.', '........', '...##...',
                        '...##...', '........', '....H...', '........',
                    ]),
                },
            },
        ],
    },
]);

// ---------------------------------------------------------------------------
// 8b. The Friends' Table — Roster Metadata, Dialogue & Instant Exhibition Specs
// ---------------------------------------------------------------------------
export const FRIENDS = Object.freeze({
    isa: {
        id: 'isa',
        spriteKey: 'isa',
        nodeId: 'ch4_r1_isa',
        portraitId: 'friend_isa',
        bannerId: 'isa_parlor_banner',
        bossKind: BOSS.ISA,
        accent: '#f472b6',
        name: { en: 'Isa', it: 'Isa' },
        title: { en: 'Queen of Loaded Dice', it: 'Regina dei Dadi Truccati' },
        role: { en: 'Rival · The Velvet Cheat', it: 'Rivale · Baro di Velluto' },
        gimmickName: { en: 'Sleight of Hand', it: 'Gioco di Prestigio' },
        gimmickShort: {
            en: 'Telegraphs Twist, Switcheroo & board Nudges. Clear a line on resolve to catch her (+150)!',
            it: 'Annuncia Rotazioni, Scambi e Spinte. Chiudi una linea per beccarla (+150)!',
        },
        signatureUniqueId: 'sleight_glove',
        dialogue: {
            intro: {
                en: 'Roll for initiative, sweetie. Oh — I already did. Natural 20. Twice.',
                it: 'Tira l’iniziativa, tesoro. Ah no, l’ho già tirata io. 20 naturale. Due volte.',
            },
            ability: {
                en: 'Was that piece always shaped like that? Mm-hm. Always.',
                it: 'Quel pezzo è sempre stato così? Mm-mh. Da sempre.',
            },
            counter: {
                en: 'Ugh. Fine. I was just… adjusting the table.',
                it: 'Uff. Va bene. Stavo solo… sistemando il tavolo.',
            },
            defeat: {
                en: 'You won fair and square. Disgusting. Rematch.',
                it: 'Hai vinto lealmente. Che schifo. Rivincita.',
            },
            victory: {
                en: 'Pretty AND victorious. Write that on my character sheet.',
                it: 'Bella E vincente. Scrivilo sulla mia scheda personaggio.',
            },
        },
    },
    caua: {
        id: 'caua',
        spriteKey: 'cawa',
        nodeId: 'ch4_r2_caua',
        portraitId: 'friend_cawa',
        bannerId: 'cawa_gambit_banner',
        bossKind: BOSS.CAWA,
        accent: '#fbbf24',
        name: { en: 'Caua', it: 'Caua' },
        title: { en: 'Mind of a Thousand Branches', it: 'Mente dalle Mille Varianti' },
        role: { en: 'Rival · The Grandmaster', it: 'Rivale · Il Gran Maestro' },
        gimmickName: { en: 'Forked Gambit', it: 'Gambetto a Forchetta' },
        gimmickShort: {
            en: 'Gold row denies Checkmate; Crimson col pays +400 but raises threat to 650. Cross-clear both!',
            it: 'Riga Oro nega lo Scacco; Colonna Cremisi dà +400 ma alza la minaccia a 650. Incrocia entrambe!',
        },
        signatureUniqueId: 'gambit_lens',
        dialogue: {
            intro: {
                en: 'I simulated this fight 4,096 times. You win in eleven. Let’s see if you find them.',
                it: 'Ho simulato questo scontro 4.096 volte. Vinci in undici. Vediamo se le trovi.',
            },
            ability: {
                en: 'Two roads, one move. Choose — I’ve already countered both.',
                it: 'Due strade, una mossa. Scegli — le ho già contrastate entrambe.',
            },
            counter: {
                en: 'Zwischenzug. Look it up.',
                it: 'Zwischenzug. Cercalo.',
            },
            defeat: {
                en: '…Interesting. Variation twelve. I’m writing this down.',
                it: '…Interessante. Variante dodici. Me lo segno.',
            },
            victory: {
                en: 'Checkmate was inevitable on tray four. You just took longer to notice.',
                it: 'Lo scacco matto era inevitabile dal quarto set. Ci hai solo messo di più a notarlo.',
            },
        },
    },
    ari: {
        id: 'ari',
        spriteKey: 'ari',
        nodeId: 'ch4_r2_ari',
        portraitId: 'friend_ari',
        bannerId: 'ari_workshop_banner',
        bossKind: BOSS.ARI,
        accent: '#38bdf8',
        name: { en: 'Ari', it: 'Ari' },
        title: { en: 'Chief Engineer of Brass Foundry', it: 'Ingegnera Capo della Fonderia' },
        role: { en: 'Boss · 3,400 HP Engineer', it: 'Boss · 3.400 PV Ingegnera' },
        gimmickName: { en: 'Clockwork Circuit', it: 'Circuito a Orologeria' },
        gimmickShort: {
            en: 'Clear Gear Relays to fire chaining Rivet Lasers & fill Capacitor (2× DMG). Jam her Conveyor!',
            it: 'Pulisci i Relè per sparare Laser Rivetto a catena e caricare il Condensatore (2×). Blocca il Nastro!',
        },
        signatureUniqueId: 'capacitor_core',
        dialogue: {
            intro: {
                en: 'Safety goggles on. I built this board, and I torqued every bolt myself.',
                it: 'Occhiali di protezione. Questa plancia l’ho costruita io, bullone per bullone.',
            },
            ability: {
                en: 'Conveyor online! Your plans are now… in transit.',
                it: 'Nastro trasportatore attivo! I tuoi piani sono ora… in transito.',
            },
            counter: {
                en: 'Who put a column in my gearbox?!',
                it: 'Chi mi ha infilato una colonna nel cambio?!',
            },
            defeat: {
                en: 'Catastrophic structural failure. Beautiful, though. I’ll iterate.',
                it: 'Cedimento strutturale catastrofico. Però bellissimo. Farò un’altra iterazione.',
            },
            victory: {
                en: 'Works on my machine. Doesn’t work on yours, apparently.',
                it: 'Sulla mia macchina funziona. Sulla tua, a quanto pare, no.',
            },
        },
    },
    dada: {
        id: 'dada',
        spriteKey: 'dada',
        nodeId: 'ch4_r4_dada',
        portraitId: 'friend_dada',
        bannerId: 'dada_citadel_banner',
        bossKind: BOSS.DADA,
        accent: '#38f8ff',
        name: { en: 'Dada', it: 'Dada' },
        title: { en: 'Game Master Supreme · System Architect', it: 'Master Supremo · Architetto del Sistema' },
        role: { en: 'FINAL BOSS · 2 Phases · 6,000 HP', it: 'BOSS FINALE · 2 Fasi · 6.000 PV' },
        gimmickName: { en: '[SYSTEM DIRECTIVES] & ARISE', it: '[DIRETTIVE DI SISTEMA] & ALZATEVI' },
        gimmickShort: {
            en: 'Break Iron Seals to drop Aegis, obey [SYSTEM] Directives, and survive Phase 2 ARISE Shadows!',
            it: 'Spezza i Sigilli per abbattere l’Egida, completa le Direttive e sopravvivi alle Ombre di Fase 2!',
        },
        signatureUniqueId: 'system_interface',
        dialogue: {
            intro: {
                en: '[SYSTEM] A new Player enters the Dungeon. I am the Architect. DOOM does not lose at his own table.',
                it: '[SISTEMA] Un nuovo Giocatore entra nel Dungeon. Sono l’Architetto. DOOM non perde al suo tavolo.',
            },
            ability: {
                en: '[DIRECTIVE ISSUED] Complete it, Player. Failure carries… a penalty.',
                it: '[DIRETTIVA EMESSA] Completala, Giocatore. Il fallimento comporta… una penalità.',
            },
            counter: {
                en: 'Doom is disappointed. Doom is also very heavy.',
                it: 'Doom è deluso. Doom è anche molto pesante.',
            },
            phase2: {
                en: '[SOVEREIGN PROTOCOL ENGAGED] Thought this was the final session? — ARISE.',
                it: '[PROTOCOLLO SOVRANO ATTIVATO] Pensavi fosse l’ultima sessione? — ALZATEVI.',
            },
            defeat: {
                en: '[SYSTEM] Quest complete: Overthrow the GM. …Fine. Same time next week? I’ll bring snacks.',
                it: '[SISTEMA] Missione compiuta: Rovescia il Master. …Va bene. Settimana prossima? Porto gli snack.',
            },
            victory: {
                en: '[SYSTEM] The Player has fallen. Doom rewrites the rules. Roll a new character.',
                it: '[SISTEMA] Il Giocatore è caduto. Doom riscrive le regole. Crea un nuovo personaggio.',
            },
        },
    },
    stefano: {
        id: 'stefano',
        spriteKey: 'stefano',
        nodeId: 'ch4_r3_stefano',
        portraitId: 'friend_stefano',
        bannerId: 'stefano_arena_banner',
        bossKind: BOSS.STEFANO,
        accent: '#facc15',
        name: { en: 'Stefano', it: 'Stefano' },
        title: { en: 'High Roller of Starr Park', it: 'High Roller di Starr Park' },
        role: { en: 'Rival · The Final Gambler', it: 'Rivale · Il Gambler Finale' },
        gimmickName: { en: 'Starr Drop Escalation', it: 'Starr Drop Crescente' },
        gimmickShort: {
            en: 'Symmetric Starr Drop every 2 trays: Rare → Super Rare → Epic → Mythic → LEGENDARY 750-pt Pot!',
            it: 'Starr Drop simmetrico ogni 2 set: Raro → Super Raro → Epico → Mitico → Piatto LEGGENDARIO da 750!',
        },
        signatureUniqueId: 'starr_keychain',
        dialogue: {
            intro: {
                en: 'Free Starr Drop every two hands! What could POSSIBLY go wrong? Everything. That’s the fun.',
                it: 'Starr Drop gratis ogni due mani! Cosa può MAI andare storto? Tutto. È questo il bello.',
            },
            ability: {
                en: 'It’s purple… it’s RED… IT’S LEGENDARYYY!',
                it: 'È viola… è ROSSO… È LEGGENDARIOOO!',
            },
            counter: {
                en: 'El Primo Meteor incoming — clear those gilded rocks!',
                it: 'Meteora di El Primo in arrivo — pulisci quelle rocce dorate!',
            },
            defeat: {
                en: 'House always wins. Unless… you’re the house? Wait. Rematch. Double or nothing.',
                it: 'Il banco vince sempre. A meno che… il banco sei tu? Aspetta. Rivincita. Lascia o raddoppia.',
            },
            victory: {
                en: 'GG EZ. Okay, not EZ. But GG. Mostly the drops.',
                it: 'GG EZ. Ok, non EZ. Ma GG. Merito dei drop, soprattutto.',
            },
        },
    },
    ico: {
        id: 'ico',
        spriteKey: 'ico',
        nodeId: 'ch4_r3_ico',
        portraitId: 'friend_ico',
        bannerId: 'ico_colosseum_banner',
        bossKind: BOSS.ICO,
        accent: '#fb923c',
        name: { en: 'Ico', it: 'Ico' },
        title: { en: 'Overdrive Colossus', it: 'Colosso in Overdrive' },
        role: { en: 'Boss · 3,600 HP Titan', it: 'Boss · 3.600 PV Titano' },
        gimmickName: { en: 'Overdrive Colossal Strike', it: 'Carica Overdrive & Colpo Colossale' },
        gimmickShort: {
            en: 'Gauge fills to 6 → telegraphs 2-lane Strike (Titan Blocks & −2 moves). Multi-clear for GUARD BREAK!',
            it: 'Barra a 6 → telegrafa Colpo su 2 linee (Blocchi Titano & −2 mosse). Doppia linea = GUARD BREAK!',
        },
        signatureUniqueId: 'colossus_knuckle',
        dialogue: {
            intro: {
                en: 'You hear that hum? That’s my gauge. When it’s full, the table flips.',
                it: 'Senti quel ronzio? È la mia barra. Quando è piena, si ribalta il tavolo.',
            },
            ability: {
                en: 'TITAN… IMPACT… INCOMING!',
                it: 'IMPATTO… DEL… TITANO… IN ARRIVO!',
            },
            counter: {
                en: 'WHAT?! Who interrupts a charge-up?! That’s against anime rules!',
                it: 'COSA?! Chi interrompe una carica?! È contro le regole degli anime!',
            },
            defeat: {
                en: 'Impossible… my power level was over nine thousand…',
                it: 'Impossibile… il mio livello di potenza era oltre novemila…',
            },
            victory: {
                en: 'Feel that tremor? That’s respect.',
                it: 'Senti questo tremore? Si chiama rispetto.',
            },
        },
    },
    ferdi: {
        id: 'ferdi',
        spriteKey: 'ferdi',
        nodeId: 'ch4_r1_ferdi',
        portraitId: 'friend_ferdi',
        bannerId: 'ferdi_arcade_banner',
        bossKind: BOSS.FERDI,
        accent: '#c084fc',
        name: { en: 'Ferdi', it: 'Ferdi' },
        title: { en: 'Agent of Glorious Chaos', it: 'Agente del Caos Glorioso' },
        role: { en: 'Rival · The Wildcard', it: 'Rivale · Il Jolly' },
        gimmickName: { en: 'Wildcard Scramble', it: 'Mescolata Jolly' },
        gimmickShort: {
            en: 'Spins the Chaos Wheel 1 tray ahead (Wild pieces, Pot Scramble, Lane Flip, Mirror) & swaps AI masks!',
            it: 'Gira la Ruota del Caos 1 set prima (Jolly, Scambio Piatto, Inversione, Specchio) e cambia maschera IA!',
        },
        signatureUniqueId: 'chaos_die',
        dialogue: {
            intro: {
                en: 'I have a plan! …I had a plan. I’ll make a new one. Every turn.',
                it: 'Ho un piano! …Avevo un piano. Ne farò uno nuovo. A ogni turno.',
            },
            ability: {
                en: 'Spin the wheel! Even I don’t know what it does!',
                it: 'Gira la ruota! Nemmeno io so cosa fa!',
            },
            counter: {
                en: '…Huh. It did nothing. That was the plan all along. Obviously.',
                it: '…Ah. Non ha fatto niente. Era il piano fin dall’inizio. Ovvio.',
            },
            defeat: {
                en: 'You can’t beat chaos! …You just did. Chaos is confused.',
                it: 'Non puoi battere il caos! …L’hai appena fatto. Il caos è confuso.',
            },
            victory: {
                en: 'I won?! I mean — yes. As calculated. By the wheel.',
                it: 'Ho vinto?! Cioè — sì. Come calcolato. Dalla ruota.',
            },
        },
    },
    maty: {
        id: 'maty',
        spriteKey: 'maty',
        nodeId: 'ch4_r0_maty',
        portraitId: 'friend_maty',
        bannerId: 'maty_rush_banner',
        bossKind: BOSS.MATY,
        accent: '#fb7185',
        name: { en: 'Maty', it: 'Maty' },
        title: { en: 'Pocket-Sized Speed Demon', it: 'Demone della Velocità Tascabile' },
        role: { en: 'Rival Sprint · Sugar Menace', it: 'Sprint Rivale · Minaccia Dolce' },
        gimmickName: { en: 'Sugar Rush Turbo', it: 'Turbo Zuccherino' },
        gimmickShort: {
            en: 'Fast 4-heart Tempo Meter + 8s turn clock → Sugar Rush bonus! Chain streak 2+ to Combo Freeze her.',
            it: 'Barra Ritmo a 4 cuori + timer 8s → bonus Sugar Rush! Fai serie 2+ per Congelarla.',
        },
        signatureUniqueId: 'sugar_cube',
        dialogue: {
            intro: {
                en: 'Hiii~! Let’s play nice and slow, okay? …Just kidding. GO GO GO!',
                it: 'Ciaooo~! Giochiamo con calma, va bene? …Scherzo. VAI VAI VAI!',
            },
            ability: {
                en: 'Sugar Rush! Too slow, too slow, too slooow~♪',
                it: 'Sugar Rush! Troppo lento, troppo lento, troppo lentooo~♪',
            },
            counter: {
                en: 'Brr! Hey, no freezing the cute one!',
                it: 'Brr! Ehi, non si congela la più carina!',
            },
            defeat: {
                en: 'Waaah, you’re fast! …Fine. You can have ONE of my sweets.',
                it: 'Uaaah, sei velocissimo! …Va bene. Puoi avere UNA delle mie caramelle.',
            },
            victory: {
                en: 'Hehe~ cute AND fast. Bye-bye!',
                it: 'Ihih~ carina E veloce. Ciao ciao!',
            },
        },
    },
});

export const FRIEND_LIST = Object.freeze([
    FRIENDS.isa,
    FRIENDS.caua,
    FRIENDS.ari,
    FRIENDS.dada,
    FRIENDS.stefano,
    FRIENDS.ico,
    FRIENDS.ferdi,
    FRIENDS.maty,
]);

export const FRIEND_BY_BOSS_KIND = Object.freeze(
    Object.fromEntries(FRIEND_LIST.map((f) => [f.bossKind, f])),
);

export function getFriendNode(friendId) {
    const friend = FRIENDS[friendId];
    if (!friend) return null;
    return getChapterNode(3, friend.nodeId);
}

export function getChapterNode(chapterIndex, nodeId) {
    const ch = CHAPTERS[chapterIndex];
    if (!ch) return null;
    return ch.nodes.find((n) => n.id === nodeId) || null;
}

// ---------------------------------------------------------------------------
// 9. Persistence & Profile Helpers
// ---------------------------------------------------------------------------
function safeStorage() {
    try {
        if (typeof globalThis.localStorage !== 'undefined') {
            return globalThis.localStorage;
        }
    } catch {
        // ignore
    }
    return null;
}

export function createNewCampaignProfile(classId = 'croupier') {
    const cls = CLASSES[classId] || CLASSES.croupier;
    const profile = {
        version: 2,
        classId: cls.id,
        chapterIndex: 0,
        unlockedChapter: 0,
        chips: MAX_CHIPS,
        maxChips: MAX_CHIPS,
        currentNodeId: null,
        completedRunNodes: [],
        claimedNodeIds: [],
        completedChapters: [],
        secondSkillUnlocked: false,
        atlasCrown: false,
        attributes: {
            insight: cls.baseStats.insight,
            resolve: cls.baseStats.resolve,
            focus: cls.baseStats.focus,
        },
        ownedSkills: [cls.starterSkill],
        ownedSupports: [],
        loadout: {
            skillA: cls.starterSkill,
            skillASupports: [],
            skillB: null,
            skillBSupports: [],
        },
        equipped: {
            lens: null,
            gauntlet: null,
            core: null,
            charm: null,
        },
        binder: [],
        shards: 25,
        currencies: {
            transmute: 2,
            regal: 1,
            exalt: 0,
            chaos: 1,
            loaded_die: 0,
        },
        stats: {
            encountersWon: 0,
            jackpots: 0,
            bossesDefeated: 0,
            rivalsBeaten: 0,
            atlasRuns: 0,
        },
        nextItemUid: 1,
    };
    saveCampaignProfile(profile);
    return profile;
}

export function loadCampaignProfile() {
    const store = safeStorage();
    if (!store) return null;
    try {
        const raw = store.getItem(PROFILE_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || parsed.version !== 2 || !CLASSES[parsed.classId]) {
            return null;
        }
        // Normalize optional fields for forward safety
        parsed.claimedNodeIds = Array.isArray(parsed.claimedNodeIds) ? parsed.claimedNodeIds : [];
        parsed.completedRunNodes = Array.isArray(parsed.completedRunNodes) ? parsed.completedRunNodes : [];
        parsed.completedChapters = Array.isArray(parsed.completedChapters) ? parsed.completedChapters : [];
        parsed.ownedSkills = Array.isArray(parsed.ownedSkills) ? parsed.ownedSkills : [CLASSES[parsed.classId].starterSkill];
        parsed.ownedSupports = Array.isArray(parsed.ownedSupports) ? parsed.ownedSupports : [];
        parsed.binder = Array.isArray(parsed.binder) ? parsed.binder.slice(0, BINDER_CAP) : [];
        parsed.equipped = {
            lens: null,
            gauntlet: null,
            core: null,
            charm: null,
            ...(parsed.equipped || {}),
        };
        parsed.currencies = {
            transmute: 0,
            regal: 0,
            exalt: 0,
            chaos: 0,
            loaded_die: 0,
            ...(parsed.currencies || {}),
        };
        parsed.loadout = {
            skillA: CLASSES[parsed.classId].starterSkill,
            skillASupports: [],
            skillB: null,
            skillBSupports: [],
            ...(parsed.loadout || {}),
        };
        return parsed;
    } catch {
        return null;
    }
}

export function saveCampaignProfile(profile) {
    const store = safeStorage();
    if (!store || !profile) return false;
    try {
        store.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
        return true;
    } catch {
        return false;
    }
}

export function clearCampaignProfile() {
    const store = safeStorage();
    if (!store) return;
    try {
        store.removeItem(PROFILE_STORAGE_KEY);
    } catch {
        // ignore
    }
}

/**
 * Reset the current Chapter attempt when chips hit 0 (or player restarts chapter).
 * Preserves ALL unlocked gems, gear, binder, attributes, shards, currencies, and claimedNodeIds!
 */
export function resetChapterRun(profile) {
    if (!profile) return null;
    profile.chips = profile.maxChips ?? MAX_CHIPS;
    profile.currentNodeId = null;
    profile.completedRunNodes = [];
    saveCampaignProfile(profile);
    return profile;
}

// ---------------------------------------------------------------------------
// 10. Effective Stats, Spirit Cap & WASM BuildConfig Builder
// ---------------------------------------------------------------------------
function applyEffectBundle(acc, eff) {
    if (!eff) return;
    if (eff.insight) acc.insight += eff.insight;
    if (eff.resolve) acc.resolve += eff.resolve;
    if (eff.focus) acc.focus += eff.focus;
    if (eff.bonusStartEnergy) acc.bonusStartEnergy += eff.bonusStartEnergy;
    if (eff.maxEnergyMod) acc.maxEnergyMod += eff.maxEnergyMod;
    if (eff.spiritCapBonus) acc.spiritCap += eff.spiritCapBonus;
    if (eff.cartographer) acc.cartographer = true;
    if (eff.lastEmber) acc.lastEmber = true;
    if (eff.midasFelt) acc.midasFelt = true;
    if (eff.glassCompass) acc.glassCompass = true;
    if (eff.architectGlove) acc.architectGlove = true;
    if (eff.edgeBonus) acc.edgeBonus = true;
    if (eff.bulkyEnergy) acc.bulkyEnergy = true;
    if (eff.sleightGlove) acc.sleightGlove = true;
    if (eff.gambitLens) acc.gambitLens = true;
    if (eff.capacitorCore) acc.capacitorCore = true;
    if (eff.systemInterface) acc.systemInterface = true;
    if (eff.starrKeychain) acc.starrKeychain = true;
    if (eff.colossusKnuckle) acc.colossusKnuckle = true;
    if (eff.chaosDie) acc.chaosDie = true;
    if (eff.sugarCube) acc.sugarCube = true;
}

export function computeEffectiveStats(profile) {
    const cls = CLASSES[profile?.classId] || CLASSES.croupier;
    const acc = {
        insight: profile?.attributes?.insight ?? cls.baseStats.insight,
        resolve: profile?.attributes?.resolve ?? cls.baseStats.resolve,
        focus: profile?.attributes?.focus ?? cls.baseStats.focus,
        hasHold: cls.hasHold,
        hasRedeal: cls.hasRedeal,
        freeWagerSlots: cls.freeWagerSlots,
        spiritCap: SPIRIT_CAP,
        bonusStartEnergy: 0,
        maxEnergyMod: 0,
        cartographer: false,
        lastEmber: false,
        midasFelt: false,
        glassCompass: false,
        architectGlove: false,
        edgeBonus: false,
        bulkyEnergy: false,
        sleightGlove: false,
        gambitLens: false,
        capacitorCore: false,
        systemInterface: false,
        starrKeychain: false,
        colossusKnuckle: false,
        chaosDie: false,
        sugarCube: false,
    };

    const equipped = profile?.equipped || {};
    for (const slot of GEAR_SLOT_KEYS) {
        const item = equipped[slot];
        if (!item) continue;
        if (item.rarity === 'unique' && item.uniqueId && UNIQUES[item.uniqueId]) {
            applyEffectBundle(acc, UNIQUES[item.uniqueId].effect);
        }
        if (item.implicit?.key) {
            applyEffectBundle(acc, { [item.implicit.key]: item.implicit.val });
        }
        if (Array.isArray(item.affixes)) {
            for (const aff of item.affixes) {
                applyEffectBundle(acc, aff.effect);
            }
        }
        if (item.corruptedImplicit?.effect) {
            applyEffectBundle(acc, item.corruptedImplicit.effect);
        }
    }

    acc.insight = Math.max(0, Math.min(MAX_ATTR, acc.insight));
    acc.resolve = Math.max(0, Math.min(MAX_ATTR, acc.resolve));
    acc.focus = Math.max(0, Math.min(MAX_ATTR, acc.focus));
    return acc;
}

export function computeSpiritCap() {
    // Hard 100-Spirit cap invariant across all builds & Uniques (V2 Blueprint / Astra Audit)
    return SPIRIT_CAP;
}

export function computeSpiritUsed(profile) {
    if (!profile?.loadout) return 0;
    let used = 0;
    const slots = [
        { skill: profile.loadout.skillA, sups: profile.loadout.skillASupports || [] },
        ...(profile.secondSkillUnlocked
            ? [{ skill: profile.loadout.skillB, sups: profile.loadout.skillBSupports || [] }]
            : []),
    ];
    for (const s of slots) {
        if (!s.skill) continue;
        for (const supId of s.sups) {
            const sup = SUPPORTS[supId];
            if (sup) used += sup.spirit;
        }
    }
    return used;
}

function normalizeSkillSlotKey(slotKey) {
    return slotKey === 'b' || slotKey === 'skillB' || slotKey === 1 ? 'b' : 'a';
}

export function canToggleSupport(profile, slotKey, supId) {
    const sup = SUPPORTS[supId];
    if (!profile || !sup) {
        return { ok: false, reason: 'invalid_support', spiritAfter: 0, spiritCap: SPIRIT_CAP };
    }
    const key = normalizeSkillSlotKey(slotKey);
    if (key === 'b' && !profile.secondSkillUnlocked) {
        return { ok: false, reason: 'slot_locked', spiritAfter: computeSpiritUsed(profile), spiritCap: computeSpiritCap(profile) };
    }
    const skillId = key === 'a' ? profile.loadout?.skillA : profile.loadout?.skillB;
    const list = (key === 'a' ? profile.loadout?.skillASupports : profile.loadout?.skillBSupports) || [];
    const spiritUsed = computeSpiritUsed(profile);
    const spiritCap = computeSpiritCap(profile);

    if (list.includes(supId)) {
        return { ok: true, action: 'remove', reason: null, spiritAfter: spiritUsed - sup.spirit, spiritCap };
    }
    if (!skillId || !SKILLS[skillId]) {
        return { ok: false, reason: 'no_skill', spiritAfter: spiritUsed, spiritCap };
    }
    if (!profile.ownedSupports?.includes(supId)) {
        return { ok: false, reason: 'not_owned', spiritAfter: spiritUsed, spiritCap };
    }
    if (!sup.compatibleSkills.includes(skillId)) {
        return { ok: false, reason: 'incompatible', spiritAfter: spiritUsed, spiritCap };
    }
    if (list.length >= 2) {
        return { ok: false, reason: 'sockets_full', spiritAfter: spiritUsed, spiritCap };
    }
    if (spiritUsed + sup.spirit > spiritCap) {
        return { ok: false, reason: 'spirit_cap', spiritAfter: spiritUsed + sup.spirit, spiritCap };
    }
    return { ok: true, action: 'add', reason: null, spiritAfter: spiritUsed + sup.spirit, spiritCap };
}

export function meetsSkillRequirements(profile, skillId) {
    const sk = SKILLS[skillId];
    if (!sk) return false;
    const eff = computeEffectiveStats(profile);
    const req = sk.reqAttr || {};
    return (
        eff.insight >= (req.insight || 0)
        && eff.resolve >= (req.resolve || 0)
        && eff.focus >= (req.focus || 0)
    );
}

/**
 * Build exact BuildConfig object for CampaignBridge.initEncounter().
 * Strictly enforces Spirit cap, attribute bounds, and unlocked skill slots.
 */
export function buildWasmBuildConfig(profile, overrides = {}) {
    const eff = computeEffectiveStats(profile);
    const spiritCap = SPIRIT_CAP;
    let remainingSpirit = spiritCap;
    const usedSkillIds = new Set();

    const resolveSlot = (skillId, supList, allowUnchecked = false) => {
        const sk = SKILLS[skillId];
        if (!sk) return { wasmId: SKILL.NONE, supFlags: 0 };
        // Block duplicate active skills across slots and enforce ownership + attribute requirements
        if (usedSkillIds.has(skillId)) return { wasmId: SKILL.NONE, supFlags: 0 };
        if (!allowUnchecked) {
            if (profile?.ownedSkills && !profile.ownedSkills.includes(skillId)) {
                return { wasmId: SKILL.NONE, supFlags: 0 };
            }
            if (!meetsSkillRequirements(profile, skillId)) {
                return { wasmId: SKILL.NONE, supFlags: 0 };
            }
        }
        usedSkillIds.add(skillId);
        let flags = 0;
        let count = 0;
        for (const supId of supList || []) {
            if (count >= 2) break;
            const sup = SUPPORTS[supId];
            if (!sup) continue;
            if (!allowUnchecked && profile?.ownedSupports && !profile.ownedSupports.includes(supId)) continue;
            if (!allowUnchecked && !sup.compatibleSkills.includes(skillId)) continue;
            if (sup.spirit > remainingSpirit) continue;
            remainingSpirit -= sup.spirit;
            flags |= sup.wasmFlag;
            count++;
        }
        return { wasmId: sk.wasmId, supFlags: flags };
    };

    const skillAId = overrides.skillAId !== undefined ? overrides.skillAId : profile?.loadout?.skillA;
    const skillASups = overrides.skillASupports !== undefined ? overrides.skillASupports : (profile?.loadout?.skillASupports || []);
    const a = resolveSlot(skillAId, skillASups, Boolean(overrides.skillAId));

    const allowB = Boolean(profile?.secondSkillUnlocked || overrides.skillBId);
    const skillBId = allowB
        ? (overrides.skillBId !== undefined ? overrides.skillBId : profile?.loadout?.skillB)
        : null;
    const skillBSups = allowB
        ? (overrides.skillBSupports !== undefined ? overrides.skillBSupports : (profile?.loadout?.skillBSupports || []))
        : [];
    const b = resolveSlot(skillBId, skillBSups, Boolean(overrides.skillBId));

    const cfg = {
        insight: eff.insight,
        resolve: eff.resolve,
        focus: eff.focus,
        hasHold: eff.hasHold,
        hasRedeal: eff.hasRedeal,
        skillA: a.wasmId,
        skillASup: a.supFlags,
        skillB: b.wasmId,
        skillBSup: b.supFlags,
        bonusStartEnergy: eff.bonusStartEnergy,
        maxEnergyMod: eff.maxEnergyMod,
        cartographer: eff.cartographer,
        lastEmber: eff.lastEmber,
        midasFelt: eff.midasFelt,
        glassCompass: eff.glassCompass,
        architectGlove: eff.architectGlove,
        edgeBonus: eff.edgeBonus,
        bulkyEnergy: eff.bulkyEnergy,
        sleightGlove: eff.sleightGlove,
        gambitLens: eff.gambitLens,
        capacitorCore: eff.capacitorCore,
        systemInterface: eff.systemInterface,
        starrKeychain: eff.starrKeychain,
        colossusKnuckle: eff.colossusKnuckle,
        chaosDie: eff.chaosDie,
        sugarCube: eff.sugarCube,
        ...overrides,
    };
    return cfg;
}

// ---------------------------------------------------------------------------
// 11. Deterministic-Friendly Item Generator, Loot Cards, Crafting & Salvage
// ---------------------------------------------------------------------------
function makeRng(seed) {
    let s = (seed >>> 0) || ((Date.now() ^ 0x9e3779b9) >>> 0);
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = Math.imul(s ^ (s >>> 15), 1 | s);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function pickFrom(arr, rng) {
    return arr[Math.floor(rng() * arr.length) % arr.length];
}

function pickAffixForItem(slot, existingAffixes, kindFilter, rng) {
    const existingIds = new Set(existingAffixes.map((a) => a.id));
    const hasEnergyGen = existingAffixes.some((a) => a.isEnergyGen);
    const prefixCount = existingAffixes.filter((a) => a.kind === 'prefix').length;
    const suffixCount = existingAffixes.filter((a) => a.kind === 'suffix').length;

    const candidates = AFFIX_POOL.filter((aff) => {
        if (!aff.slots.includes(slot)) return false;
        if (existingIds.has(aff.id)) return false;
        if (hasEnergyGen && aff.isEnergyGen) return false;
        if (kindFilter && aff.kind !== kindFilter) return false;
        if (aff.kind === 'prefix' && prefixCount >= 2) return false;
        if (aff.kind === 'suffix' && suffixCount >= 2) return false;
        return true;
    });
    if (!candidates.length) return null;
    const picked = pickFrom(candidates, rng);
    return {
        id: picked.id,
        kind: picked.kind,
        isEnergyGen: picked.isEnergyGen,
        effect: { ...picked.effect },
        label: { ...picked.label },
    };
}

const RARE_PREFIX_NAMES = {
    en: ['Velvet', 'Gilded', 'Arcane', 'Crimson', 'Ivory', 'Mirrored', 'Lucky', 'Sovereign'],
    it: ['Velluto', 'Dorato', 'Arcano', 'Cremisi', 'Avorio', 'Specchiato', 'Fortunato', 'Sovrano'],
};

const RARE_SUFFIX_NAMES = {
    en: ['Ante', 'Gambit', 'Talisman', 'Sigil', 'Prism', 'Ledger', 'Wager', 'Crown'],
    it: ['Ante', 'Gambetto', 'Talismano', 'Sigillo', 'Prisma', 'Registro', 'Puntata', 'Corona'],
};

export function createGearItem(profile, { slot, rarity = 'magic', uniqueId = null, rng = Math.random } = {}) {
    const uid = `itm_${(profile?.nextItemUid ?? Math.floor(rng() * 1e9))}`;
    if (profile) profile.nextItemUid = (profile.nextItemUid || 1) + 1;

    if (rarity === 'unique') {
        const ownedUniqueIds = new Set([
            ...(profile?.binder || []).filter((i) => i.uniqueId).map((i) => i.uniqueId),
            ...Object.values(profile?.equipped || {}).filter((i) => i && i.uniqueId).map((i) => i.uniqueId),
        ]);
        const pool = uniqueId && UNIQUES[uniqueId]
            ? [UNIQUES[uniqueId]]
            : UNIQUE_LIST.filter((u) => !ownedUniqueIds.has(u.uniqueId));
        const chosen = pool.length ? pickFrom(pool, rng) : pickFrom(UNIQUE_LIST, rng);
        return {
            id: uid,
            slot: chosen.slot,
            rarity: 'unique',
            uniqueId: chosen.uniqueId,
            name: { ...chosen.name },
            lines: { en: [...chosen.lines.en], it: [...chosen.lines.it] },
            flavor: { ...chosen.flavor },
            implicit: null,
            affixes: [],
            corrupted: false,
            corruptedImplicit: null,
        };
    }

    const chosenSlot = slot && GEAR_SLOTS[slot] ? slot : pickFrom(GEAR_SLOT_KEYS, rng);
    const base = pickFrom(BASE_ITEMS[chosenSlot], rng);
    const affixes = [];

    if (rarity === 'magic') {
        const p = pickAffixForItem(chosenSlot, affixes, 'prefix', rng);
        if (p) affixes.push(p);
        const s = pickAffixForItem(chosenSlot, affixes, 'suffix', rng);
        if (s) affixes.push(s);
    } else if (rarity === 'rare') {
        const targetCount = 3 + (rng() < 0.35 ? 1 : 0);
        const p1 = pickAffixForItem(chosenSlot, affixes, 'prefix', rng);
        if (p1) affixes.push(p1);
        const s1 = pickAffixForItem(chosenSlot, affixes, 'suffix', rng);
        if (s1) affixes.push(s1);
        while (affixes.length < targetCount) {
            const extra = pickAffixForItem(chosenSlot, affixes, null, rng);
            if (!extra) break;
            affixes.push(extra);
        }
    }

    let name = { ...base.name };
    if (rarity === 'rare') {
        const pIdx = Math.floor(rng() * RARE_PREFIX_NAMES.en.length);
        const sIdx = Math.floor(rng() * RARE_SUFFIX_NAMES.en.length);
        name = {
            en: `${RARE_PREFIX_NAMES.en[pIdx]} ${RARE_SUFFIX_NAMES.en[sIdx]}`,
            it: `${RARE_SUFFIX_NAMES.it[sIdx]} ${RARE_PREFIX_NAMES.it[pIdx]}`,
        };
    }

    return {
        id: uid,
        slot: chosenSlot,
        baseId: base.baseId,
        rarity,
        uniqueId: null,
        name,
        implicit: {
            key: base.implicit.key,
            val: base.implicit.val,
            label: { ...base.implicit.label },
        },
        affixes,
        corrupted: false,
        corruptedImplicit: null,
    };
}

/**
 * Roll 2–3 face-down loot cards after an encounter (Card-Flip reveal UX).
 */
export function rollLootCards(
    profile,
    {
        chapter = 1,
        jackpot = false,
        wagerCount = 0,
        guaranteedRarity = null,
        guaranteedUniqueId = null,
        guaranteedSkill = null,
        guaranteedSupport = null,
        seed = null,
    } = {},
) {
    const rng = seed !== null ? makeRng(seed) : Math.random;
    const cards = [];
    const totalCards = jackpot || wagerCount > 0 || guaranteedRarity === 'unique' ? 3 : 2;
    const bonusRarityShift = wagerCount * 0.14 + (jackpot ? 0.18 : 0) + (chapter - 1) * 0.08;

    const rollRarity = () => {
        const r = rng();
        if (r < Math.min(0.18, 0.03 + bonusRarityShift * 0.25)) return 'unique';
        if (r < Math.min(0.68, 0.22 + bonusRarityShift)) return 'rare';
        if (r < 0.88) return 'magic';
        return 'normal';
    };

    // Card 1: Guaranteed Skill / Support / Rarity if specified
    if (guaranteedSkill && SKILLS[guaranteedSkill] && !profile?.ownedSkills?.includes(guaranteedSkill)) {
        cards.push({
            id: `card_skill_${guaranteedSkill}`,
            flipped: false,
            kind: 'skill',
            rarity: 'unique',
            skillId: guaranteedSkill,
        });
    } else if (guaranteedSupport) {
        const unowned = SUPPORT_LIST.filter((s) => !profile?.ownedSupports?.includes(s.id));
        const chosen = typeof guaranteedSupport === 'string' && SUPPORTS[guaranteedSupport]
            ? SUPPORTS[guaranteedSupport]
            : (unowned.length ? pickFrom(unowned, rng) : null);
        if (chosen) {
            cards.push({
                id: `card_sup_${chosen.id}`,
                flipped: false,
                kind: 'support',
                rarity: 'rare',
                supportId: chosen.id,
            });
        }
    }

    if (guaranteedRarity && cards.length < totalCards) {
        const item = createGearItem(profile, {
            rarity: guaranteedRarity,
            uniqueId: guaranteedUniqueId || null,
            rng,
        });
        cards.push({
            id: `card_${item.id}`,
            flipped: false,
            kind: 'gear',
            rarity: item.rarity,
            item,
        });
    }

    // Fill remaining cards with gear, unowned gems, or crafting chip packs
    while (cards.length < totalCards) {
        const roll = rng();
        const unownedSupports = SUPPORT_LIST.filter(
            (s) => !profile?.ownedSupports?.includes(s.id) && !cards.some((c) => c.supportId === s.id),
        );
        const unownedSkills = Object.values(SKILLS).filter(
            (s) => !profile?.ownedSkills?.includes(s.id) && !cards.some((c) => c.skillId === s.id),
        );

        if (cards.length === totalCards - 1 && roll < 0.42) {
            // Crafting chip pack
            const chips = {};
            const count = 1 + (jackpot ? 1 : 0) + (wagerCount > 0 ? 1 : 0);
            const pool = chapter >= 3
                ? ['transmute', 'regal', 'exalt', 'chaos', 'loaded_die']
                : chapter === 2
                    ? ['transmute', 'regal', 'exalt', 'chaos']
                    : ['transmute', 'regal', 'chaos'];
            for (let i = 0; i < count; i++) {
                const c = pickFrom(pool, rng);
                chips[c] = (chips[c] || 0) + 1;
            }
            cards.push({
                id: `card_chips_${cards.length}_${Math.floor(rng() * 1e6)}`,
                flipped: false,
                kind: 'chips',
                rarity: chips.loaded_die || chips.exalt ? 'rare' : 'magic',
                chips,
                shards: 10 + chapter * 5 + (jackpot ? 10 : 0),
            });
        } else if (unownedSupports.length && roll < 0.56) {
            const chosen = pickFrom(unownedSupports, rng);
            cards.push({
                id: `card_sup_${chosen.id}`,
                flipped: false,
                kind: 'support',
                rarity: 'rare',
                supportId: chosen.id,
            });
        } else if (unownedSkills.length && roll < 0.65 && chapter >= 2) {
            const chosen = pickFrom(unownedSkills, rng);
            cards.push({
                id: `card_skill_${chosen.id}`,
                flipped: false,
                kind: 'skill',
                rarity: 'unique',
                skillId: chosen.id,
            });
        } else {
            const rarity = rollRarity();
            const item = createGearItem(profile, { rarity, rng });
            cards.push({
                id: `card_${item.id}`,
                flipped: false,
                kind: 'gear',
                rarity: item.rarity,
                item,
            });
        }
    }

    return cards;
}

function findItemInProfile(profile, itemId) {
    if (!profile) return null;
    for (const slot of GEAR_SLOT_KEYS) {
        if (profile.equipped?.[slot]?.id === itemId) {
            return { item: profile.equipped[slot], location: 'equipped', slot };
        }
    }
    const idx = (profile.binder || []).findIndex((i) => i.id === itemId);
    if (idx >= 0) {
        return { item: profile.binder[idx], location: 'binder', index: idx };
    }
    return null;
}

/**
 * Apply one of the 5 Crafting Chips (transmute, regal, exalt, chaos, loaded_die) to an item.
 */
export function applyCraftingChip(profile, itemId, chipId, rng = Math.random) {
    const chip = CRAFTING_CHIPS[chipId];
    if (!profile || !chip) {
        return { ok: false, item: null, message: 'Invalid crafting chip.' };
    }
    if ((profile.currencies?.[chipId] || 0) <= 0) {
        return { ok: false, item: null, message: 'No chips of that type remaining.' };
    }
    const found = findItemInProfile(profile, itemId);
    if (!found) {
        return { ok: false, item: null, message: 'Item not found.' };
    }
    const item = found.item;
    if (item.corrupted) {
        return { ok: false, item, message: 'Corrupted items are permanently locked.' };
    }

    if (chipId === 'transmute') {
        if (item.rarity !== 'normal') {
            return { ok: false, item, message: 'Transmute requires a Normal item.' };
        }
        item.rarity = 'magic';
        item.affixes = [];
        const p = pickAffixForItem(item.slot, item.affixes, 'prefix', rng);
        if (p) item.affixes.push(p);
        const s = pickAffixForItem(item.slot, item.affixes, 'suffix', rng);
        if (s) item.affixes.push(s);
    } else if (chipId === 'regal') {
        if (item.rarity !== 'magic') {
            return { ok: false, item, message: 'Regal requires a Magic item.' };
        }
        item.rarity = 'rare';
        // Regal specifically prefers spatial/verb affixes (edgeBonus, bulkyEnergy, bonusStartEnergy, maxEnergyMod)
        const existingIds = new Set((item.affixes || []).map((a) => a.id));
        const hasEnergy = (item.affixes || []).some((a) => a.isEnergyGen);
        const spatialCandidates = AFFIX_POOL.filter((a) =>
            a.slots.includes(item.slot)
            && !existingIds.has(a.id)
            && !(hasEnergy && a.isEnergyGen)
            && (a.effect?.edgeBonus || a.effect?.bulkyEnergy || a.effect?.bonusStartEnergy || a.effect?.maxEnergyMod)
        );
        const extra = spatialCandidates.length > 0
            ? spatialCandidates[Math.floor(rng() * spatialCandidates.length)]
            : pickAffixForItem(item.slot, item.affixes, null, rng);
        if (extra) item.affixes.push(extra);
        const pIdx = Math.floor(rng() * RARE_PREFIX_NAMES.en.length);
        const sIdx = Math.floor(rng() * RARE_SUFFIX_NAMES.en.length);
        item.name = {
            en: `${RARE_PREFIX_NAMES.en[pIdx]} ${RARE_SUFFIX_NAMES.en[sIdx]}`,
            it: `${RARE_SUFFIX_NAMES.it[sIdx]} ${RARE_PREFIX_NAMES.it[pIdx]}`,
        };
    } else if (chipId === 'exalt') {
        if (item.rarity !== 'rare') {
            return { ok: false, item, message: 'Exalt requires a Rare item.' };
        }
        if ((item.affixes?.length || 0) >= 4) {
            return { ok: false, item, message: 'Rare item already has 4 affixes.' };
        }
        const extra = pickAffixForItem(item.slot, item.affixes, null, rng);
        if (!extra) {
            return { ok: false, item, message: 'No eligible affixes remain for this slot.' };
        }
        item.affixes.push(extra);
    } else if (chipId === 'chaos') {
        if (item.rarity !== 'rare') {
            return { ok: false, item, message: 'Chaos requires a Rare item.' };
        }
        const targetCount = 2 + Math.floor(rng() * 3); // 2..4 affixes
        const nextAffixes = [];
        const p = pickAffixForItem(item.slot, nextAffixes, 'prefix', rng);
        if (p) nextAffixes.push(p);
        const s = pickAffixForItem(item.slot, nextAffixes, 'suffix', rng);
        if (s) nextAffixes.push(s);
        while (nextAffixes.length < targetCount) {
            const extra = pickAffixForItem(item.slot, nextAffixes, null, rng);
            if (!extra) break;
            nextAffixes.push(extra);
        }
        item.affixes = nextAffixes;
    } else if (chipId === 'loaded_die') {
        const corr = pickFrom(CORRUPTION_IMPLICITS, rng);
        item.corrupted = true;
        item.corruptedImplicit = {
            id: corr.id,
            effect: { ...corr.effect },
            label: { ...corr.label },
        };
    }

    profile.currencies[chipId] -= 1;
    saveCampaignProfile(profile);
    return { ok: true, item, message: `Applied ${chip.name.en}.` };
}

/**
 * Salvage a binder item into Crafting Shards.
 */
export function salvageItem(profile, itemId) {
    if (!profile || !Array.isArray(profile.binder)) {
        return { ok: false, shardsGained: 0, totalShards: profile?.shards || 0, message: 'No binder.' };
    }
    const idx = profile.binder.findIndex((i) => i.id === itemId);
    if (idx < 0) {
        return { ok: false, shardsGained: 0, totalShards: profile.shards || 0, message: 'Item must be in binder to salvage.' };
    }
    const [removed] = profile.binder.splice(idx, 1);
    const shardsGained = RARITIES[removed.rarity]?.salvageShards ?? 10;
    profile.shards = (profile.shards || 0) + shardsGained;
    saveCampaignProfile(profile);
    return {
        ok: true,
        shardsGained,
        totalShards: profile.shards,
        item: removed,
        message: `+${shardsGained} Shards`,
    };
}

// ---------------------------------------------------------------------------
// 12. Deterministic Skill Target Preview (Exact Mirror of state.rs for renderer.js)
// ---------------------------------------------------------------------------
function bitIsSet(lo, hi, x, y) {
    if (x < 0 || x > 7 || y < 0 || y > 7) return false;
    const bit = y * 8 + x;
    return bit < 32 ? (((lo >>> bit) & 1) !== 0) : (((hi >>> (bit - 32)) & 1) !== 0);
}

function setBit(mask, x, y) {
    const bit = y * 8 + x;
    if (bit < 32) mask.lo = (mask.lo | (1 << bit)) >>> 0;
    else mask.hi = (mask.hi | (1 << (bit - 32))) >>> 0;
}

function clearBit(mask, x, y) {
    const bit = y * 8 + x;
    if (bit < 32) mask.lo = (mask.lo & ~(1 << bit)) >>> 0;
    else mask.hi = (mask.hi & ~(1 << (bit - 32))) >>> 0;
}

function findPieceByMask(pieces, lo, hi) {
    if (!Array.isArray(pieces)) return null;
    for (const p of pieces) {
        if ((p.maskLo >>> 0) === (lo >>> 0) && (p.maskHi >>> 0) === (hi >>> 0)) {
            return p.id;
        }
    }
    return null;
}

function rotatePiece90Js(pieces, pieceId) {
    const p = pieces?.[pieceId];
    if (!p) return pieceId;
    const coords = [];
    let minX = 8;
    let minY = 8;
    for (const [x, y] of p.coords) {
        const nx = p.height - 1 - y;
        const ny = x;
        coords.push([nx, ny]);
        if (nx < minX) minX = nx;
        if (ny < minY) minY = ny;
    }
    const m = { lo: 0, hi: 0 };
    for (const [cx, cy] of coords) {
        setBit(m, cx - minX, cy - minY);
    }
    return findPieceByMask(pieces, m.lo, m.hi) ?? pieceId;
}

function mirrorPieceHJs(pieces, pieceId) {
    const p = pieces?.[pieceId];
    if (!p) return pieceId;
    const m = { lo: 0, hi: 0 };
    for (const [x, y] of p.coords) {
        setBit(m, p.width - 1 - x, y);
    }
    return findPieceByMask(pieces, m.lo, m.hi) ?? pieceId;
}

function scanGildedEdgeArea(boardMask, relicsLo, relicsHi, gildedMask, x0, y0) {
    const out = [];
    for (let dy = -1; dy <= 2; dy++) {
        for (let dx = -1; dx <= 2; dx++) {
            if (out.length >= 2) return out;
            const nx = x0 + dx;
            const ny = y0 + dy;
            if (nx < 0 || nx > 7 || ny < 0 || ny > 7) continue;
            if (
                bitIsSet(boardMask.lo, boardMask.hi, nx, ny)
                && !bitIsSet(relicsLo, relicsHi, nx, ny)
                && !bitIsSet(gildedMask.lo, gildedMask.hi, nx, ny)
            ) {
                setBit(gildedMask, nx, ny);
                out.push([nx, ny]);
            }
        }
    }
    return out;
}

/**
 * Deterministic preview of exact cells, extra Precision cells, Gilded Edge adjacent cells,
 * protected Relic cells, and Mortar natural clears for renderer.js.
 */
export function computeSkillTargetPreview(state, skillIdOrWasm, supFlags = 0, cell = null, pieces = null) {
    const sk = typeof skillIdOrWasm === 'number'
        ? SKILL_BY_WASM_ID[skillIdOrWasm]
        : SKILLS[skillIdOrWasm];
    const empty = {
        valid: false,
        skillId: sk?.id || null,
        wasmId: sk?.wasmId || SKILL.NONE,
        targetMode: sk?.targetMode || null,
        primaryCells: [],
        extraCells: [],
        gildedEdgeCells: [],
        protectedRelicCells: [],
        clearedRows: 0,
        clearedCols: 0,
        lines: 0,
        resultPieceId: null,
        canReflect: (supFlags & SUP.REFLECTION) !== 0,
        canDoubleRotate: (supFlags & SUP.PRECISION) !== 0,
    };
    if (!state || !sk || cell === null || cell === undefined) return empty;

    const board = { lo: state.boardLo >>> 0, hi: state.boardHi >>> 0 };
    const relicsLo = state.relicsLo >>> 0;
    const relicsHi = state.relicsHi >>> 0;
    const armorLo = (state.boss?.armorLo ?? 0) >>> 0;
    const armorHi = (state.boss?.armorHi ?? 0) >>> 0;
    const immuneLo = (relicsLo | armorLo) >>> 0;
    const immuneHi = (relicsHi | armorHi) >>> 0;
    const gilded = { lo: state.gildedLo >>> 0, hi: state.gildedHi >>> 0 };

    if (sk.wasmId === SKILL.PIVOT || sk.wasmId === SKILL.EXCHANGE) {
        const slot = typeof cell === 'number' ? cell : (cell.slot ?? -1);
        const mode = typeof cell === 'object' ? (cell.mode ?? 0) : 0;
        if (slot < 0 || slot > 2 || ((state.remainingMask >>> slot) & 1) === 0) {
            return empty;
        }
        let resultPieceId = state.tray[slot];
        if (sk.wasmId === SKILL.PIVOT) {
            if (mode === 3) {
                resultPieceId = state.nextTray?.[0] ?? resultPieceId;
            } else if (mode === 1 && (supFlags & SUP.REFLECTION) !== 0) {
                resultPieceId = mirrorPieceHJs(pieces, resultPieceId);
            } else {
                const r1 = rotatePiece90Js(pieces, resultPieceId);
                resultPieceId = mode === 2 && (supFlags & SUP.PRECISION) !== 0
                    ? rotatePiece90Js(pieces, r1)
                    : r1;
            }
        } else {
            resultPieceId = state.nextTray?.[0] ?? resultPieceId;
            if (mode === 1 && (supFlags & SUP.REFLECTION) !== 0) {
                resultPieceId = mirrorPieceHJs(pieces, resultPieceId);
            }
        }
        return { ...empty, valid: true, resultPieceId };
    }

    const x = cell.x ?? cell[0];
    const y = cell.y ?? cell[1];
    if (typeof x !== 'number' || typeof y !== 'number' || x < 0 || x > 7 || y < 0 || y > 7) {
        return empty;
    }

    if (sk.wasmId === SKILL.CHISEL) {
        const occ = bitIsSet(board.lo, board.hi, x, y);
        const isProtected = bitIsSet(immuneLo, immuneHi, x, y);
        if (!occ) return empty;
        if (isProtected) {
            return { ...empty, valid: false, protectedRelicCells: [[x, y]] };
        }
        const primaryCells = [[x, y]];
        clearBit(board, x, y);
        clearBit(gilded, x, y);

        const extraCells = [];
        if ((supFlags & SUP.PRECISION) !== 0) {
            const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
            for (const [dx, dy] of dirs) {
                const nx = x + dx;
                const ny = y + dy;
                if (
                    bitIsSet(board.lo, board.hi, nx, ny)
                    && !bitIsSet(immuneLo, immuneHi, nx, ny)
                ) {
                    extraCells.push([nx, ny]);
                    clearBit(board, nx, ny);
                    clearBit(gilded, nx, ny);
                    break;
                }
            }
        }
        const gildedEdgeCells = (supFlags & SUP.GILDED_EDGE) !== 0
            ? scanGildedEdgeArea(board, immuneLo, immuneHi, gilded, x, y)
            : [];
        return { ...empty, valid: true, primaryCells, extraCells, gildedEdgeCells };
    }

    if (sk.wasmId === SKILL.DETONATE) {
        const bx = Math.min(6, x);
        const by = Math.min(6, y);
        const primaryCells = [];
        const protectedRelicCells = [];
        for (let dy = 0; dy < 2; dy++) {
            for (let dx = 0; dx < 2; dx++) {
                const cx = bx + dx;
                const cy = by + dy;
                if (!bitIsSet(board.lo, board.hi, cx, cy)) continue;
                if (bitIsSet(immuneLo, immuneHi, cx, cy)) {
                    protectedRelicCells.push([cx, cy]);
                } else {
                    primaryCells.push([cx, cy]);
                    clearBit(board, cx, cy);
                    clearBit(gilded, cx, cy);
                }
            }
        }
        const valid = primaryCells.length > 0;
        const gildedEdgeCells = valid && (supFlags & SUP.GILDED_EDGE) !== 0
            ? scanGildedEdgeArea(board, immuneLo, immuneHi, gilded, bx, by)
            : [];
        return { ...empty, valid, primaryCells, protectedRelicCells, gildedEdgeCells };
    }

    if (sk.wasmId === SKILL.MIDAS) {
        const bx = Math.min(6, x);
        const by = Math.min(6, y);
        const primaryCells = [];
        const protectedRelicCells = [];
        for (let dy = 0; dy < 2; dy++) {
            for (let dx = 0; dx < 2; dx++) {
                const cx = bx + dx;
                const cy = by + dy;
                if (!bitIsSet(board.lo, board.hi, cx, cy)) continue;
                if (bitIsSet(relicsLo, relicsHi, cx, cy)) {
                    protectedRelicCells.push([cx, cy]);
                } else {
                    primaryCells.push([cx, cy]);
                    setBit(gilded, cx, cy);
                }
            }
        }
        const valid = primaryCells.length > 0;
        const extraCells = [];
        if (valid && (supFlags & SUP.PRECISION) !== 0 && bx + 2 < 8) {
            const ex = bx + 2;
            const ey = by;
            if (bitIsSet(board.lo, board.hi, ex, ey) && !bitIsSet(relicsLo, relicsHi, ex, ey)) {
                extraCells.push([ex, ey]);
                setBit(gilded, ex, ey);
            }
        }
        const gildedEdgeCells = valid && (supFlags & SUP.GILDED_EDGE) !== 0
            ? scanGildedEdgeArea(board, relicsLo, relicsHi, gilded, bx, by)
            : [];
        return { ...empty, valid, primaryCells, extraCells, protectedRelicCells, gildedEdgeCells };
    }

    if (sk.wasmId === SKILL.MORTAR) {
        if (bitIsSet(board.lo, board.hi, x, y)) {
            return empty;
        }
        setBit(board, x, y);
        let rowFull = true;
        let colFull = true;
        for (let i = 0; i < 8; i++) {
            if (!bitIsSet(board.lo, board.hi, i, y)) rowFull = false;
            if (!bitIsSet(board.lo, board.hi, x, i)) colFull = false;
        }
        const clearedRows = rowFull ? (1 << y) : 0;
        const clearedCols = colFull ? (1 << x) : 0;
        const lines = (rowFull ? 1 : 0) + (colFull ? 1 : 0);
        if (rowFull) {
            for (let i = 0; i < 8; i++) {
                clearBit(board, i, y);
                clearBit(gilded, i, y);
            }
        }
        if (colFull) {
            for (let i = 0; i < 8; i++) {
                clearBit(board, x, i);
                clearBit(gilded, x, i);
            }
        }
        const gildedEdgeCells = [];
        if ((supFlags & SUP.GILDED_EDGE) !== 0) {
            const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
            for (const [dx, dy] of dirs) {
                if (gildedEdgeCells.length >= 2) break;
                const nx = x + dx;
                const ny = y + dy;
                if (
                    bitIsSet(board.lo, board.hi, nx, ny)
                    && !bitIsSet(relicsLo, relicsHi, nx, ny)
                    && !bitIsSet(gilded.lo, gilded.hi, nx, ny)
                ) {
                    setBit(gilded, nx, ny);
                    gildedEdgeCells.push([nx, ny]);
                }
            }
        }
        return {
            ...empty,
            valid: true,
            primaryCells: [[x, y]],
            gildedEdgeCells,
            clearedRows,
            clearedCols,
            lines,
        };
    }

    return empty;
}

// ---------------------------------------------------------------------------
// 13. Full EN + IT Localization Dictionary for Campaign Mode
// ---------------------------------------------------------------------------
export const CAMPAIGN_I18N = Object.freeze({
    en: {
        modeCampaign: 'Campaign',
        hubTitle: 'Arcane Casino Campaign',
        chooseClass: 'Choose Your House Archetype',
        startCampaign: 'Deal Into Chapter I',
        continueCampaign: 'Continue Run',
        newCampaign: 'New Campaign',
        tabMap: 'Atlas Map',
        tabBuild: 'Gems & Gear',
        tabForge: 'Forge',
        tabAtlas: 'Endless Atlas',
        chipsLeft: (n, max) => `${n}/${max} Chips`,
        shardsLabel: (n) => `${n} Shards`,
        spiritLabel: (used, cap) => `Spirit ${used}/${cap}`,
        attrInsight: 'Insight',
        attrResolve: 'Resolve',
        attrFocus: 'Focus',
        energyLabel: (e, max) => `Energy ${e}/${max}`,
        castsLabel: (used, max) => `Casts ${used}/${max}`,
        holdBtn: 'Hold',
        redealBtn: 'Redeal',
        nextTrayLabel: 'Next Tray',
        wagerTitle: 'Optional Wagers (Ante for Better Loot)',
        wagerSlots: (used, max) => `${used}/${max} Wagers`,
        startEncounter: 'Play Encounter',
        nodeObjective: 'Objective',
        nodeDrill: 'Mastery Drill',
        nodeSkillTrial: 'Skill Trial',
        nodeForge: 'Forge / Vault',
        nodeRival: 'VS-AI Rival',
        nodeBoss: 'Chapter Boss',
        stickyBossBanner: 'Chapter Boss',
        contestedPot: 'Contested Pot',
        potClaimedYou: 'You claimed the Contested Pot (+250)!',
        potClaimedRival: 'Rival claimed the Contested Pot!',
        hotQuadrant: '2× Hot Quadrant',
        bossHpLabel: (hp, max) => `Boss HP ${hp.toLocaleString()}/${max.toLocaleString()}`,
        rivalLabel: 'Rival',
        youLabel: 'You',
        passTarget: 'Pass',
        jackpotTarget: 'Jackpot',
        outcomePassed: 'Encounter Cleared!',
        outcomeJackpot: 'JACKPOT VICTORY!',
        outcomeFailed: 'Busted — Lost 1 Chip',
        chapterReset: 'Out of Chips — Chapter Reset (Gear & Gems Kept!)',
        coachGhostBtn: 'Watch Coach Ghost',
        coachGhostHint: 'Rust Beam Planner shows a winning sequence from this tray.',
        lootTitle: 'Dealer’s Spoils',
        tapToFlip: 'Tap card to reveal',
        revealAll: 'Reveal All',
        claimLoot: 'Collect & Continue',
        binderFull: 'Binder full (12/12) — salvage an item to make space.',
        equipBtn: 'Equip',
        unequipBtn: 'Unequip',
        salvageBtn: 'Salvage',
        corruptedTag: 'CORRUPTED',
        drillChooseTitle: 'Choose One Mastery Drill (+1 Attribute, One-Time)',
        drillAlreadyClaimed: 'Shrine Mastery Claimed ✓',
        trialStep: (step) => `Skill Trial · Level ${step}/2`,
        trialLentNote: (name) => `Lending ${name} for this trial!`,
        trialKeepNote: (name) => `You keep ${name} permanently!`,
        atlasTitle: 'Prevalidated 4,096-Seed Endless Atlas',
        atlasDifficulty: (d) => `Difficulty D ${d}`,
        atlasSkillDelta: (sd) => `Skill Δ ${sd}`,
        atlasRollSeed: 'Draw Atlas Seed',
        objScore: (v, t) => `Score ${v.toLocaleString()}/${t.toLocaleString()}`,
        objLines: (v, t) => `Lines ${v}/${t}`,
        objStreak: (v, t) => `Max Streak ${v}/${t}`,
        objCross: (v, t) => `Cross-Clears ${v}/${t}`,
        objRelics: (v, t) => `Relics ${v}/${t}`,
        objAllClear: (v, t) => `All Clear ${v}/${t}`,
        objBossHp: (v, t) => `Boss DMG ${v.toLocaleString()}/${t.toLocaleString()}`,
        objRivalRace: (v, rv) => `Duel ${v.toLocaleString()} vs ${rv.toLocaleString()}`,
    },
    it: {
        modeCampaign: 'Campagna',
        hubTitle: 'Campagna Casinò Arcano',
        chooseClass: 'Scegli il Tuo Archetipo',
        startCampaign: 'Inizia il Capitolo I',
        continueCampaign: 'Continua Partita',
        newCampaign: 'Nuova Campagna',
        tabMap: 'Mappa Atlante',
        tabBuild: 'Gemme & Oggetti',
        tabForge: 'Forgia',
        tabAtlas: 'Atlante Infinito',
        chipsLeft: (n, max) => `${n}/${max} Fiche`,
        shardsLabel: (n) => `${n} Frammenti`,
        spiritLabel: (used, cap) => `Spirito ${used}/${cap}`,
        attrInsight: 'Intuito',
        attrResolve: 'Tenacia',
        attrFocus: 'Concentrazione',
        energyLabel: (e, max) => `Energia ${e}/${max}`,
        castsLabel: (used, max) => `Lanci ${used}/${max}`,
        holdBtn: 'Riserva',
        redealBtn: 'Ridai',
        nextTrayLabel: 'Prossimo Set',
        wagerTitle: 'Carte Azzardo Opzionali (Bottino Migliore)',
        wagerSlots: (used, max) => `${used}/${max} Azzardi`,
        startEncounter: 'Gioca Incontro',
        nodeObjective: 'Obiettivo',
        nodeDrill: 'Prova Maestria',
        nodeSkillTrial: 'Prova Abilità',
        nodeForge: 'Forgia / Caveau',
        nodeRival: 'Rivale VS-IA',
        nodeBoss: 'Boss Capitolo',
        stickyBossBanner: 'Boss del Capitolo',
        contestedPot: 'Piatto Conteso',
        potClaimedYou: 'Hai preso il Piatto Conteso (+250)!',
        potClaimedRival: 'Il Rivale ha preso il Piatto Conteso!',
        hotQuadrant: 'Quadrante Caldo 2×',
        bossHpLabel: (hp, max) => `PV Boss ${hp.toLocaleString()}/${max.toLocaleString()}`,
        rivalLabel: 'Rivale',
        youLabel: 'Tu',
        passTarget: 'Soglia',
        jackpotTarget: 'Jackpot',
        outcomePassed: 'Incontro Superato!',
        outcomeJackpot: 'VITTORIA JACKPOT!',
        outcomeFailed: 'Sconfitta — Persa 1 Fiche',
        chapterReset: 'Fiche Esaurite — Capitolo Resettato (Oggetti e Gemme Salvati!)',
        coachGhostBtn: 'Guarda Fantasma Coach',
        coachGhostHint: 'Il Planner Rust mostra una sequenza vincente da questo set.',
        lootTitle: 'Bottino del Banco',
        tapToFlip: 'Tocca la carta per girare',
        revealAll: 'Rivela Tutto',
        claimLoot: 'Raccogli e Continua',
        binderFull: 'Raccoglitore pieno (12/12) — ricicla un oggetto per fare spazio.',
        equipBtn: 'Equipaggia',
        unequipBtn: 'Rimuovi',
        salvageBtn: 'Ricicla',
        corruptedTag: 'CORROTTO',
        drillChooseTitle: 'Scegli una Prova di Maestria (+1 Attributo, Una Tantum)',
        drillAlreadyClaimed: 'Maestria Altare Ottenuta ✓',
        trialStep: (step) => `Prova Abilità · Livello ${step}/2`,
        trialLentNote: (name) => `${name} in prestito per questa prova!`,
        trialKeepNote: (name) => `Tieni ${name} per sempre!`,
        atlasTitle: 'Atlante Infinito da 4.096 Seed Validati',
        atlasDifficulty: (d) => `Difficoltà D ${d}`,
        atlasSkillDelta: (sd) => `Delta Abilità ${sd}`,
        atlasRollSeed: 'Estrai Seed Atlante',
        objScore: (v, t) => `Punti ${v.toLocaleString()}/${t.toLocaleString()}`,
        objLines: (v, t) => `Linee ${v}/${t}`,
        objStreak: (v, t) => `Serie Max ${v}/${t}`,
        objCross: (v, t) => `Croci ${v}/${t}`,
        objRelics: (v, t) => `Reliquie ${v}/${t}`,
        objAllClear: (v, t) => `Tavola Pulita ${v}/${t}`,
        objBossHp: (v, t) => `Danni Boss ${v.toLocaleString()}/${t.toLocaleString()}`,
        objRivalRace: (v, rv) => `Duello ${v.toLocaleString()} vs ${rv.toLocaleString()}`,
    },
});

export function ct(lang, key, ...args) {
    const dict = CAMPAIGN_I18N[lang === 'it' ? 'it' : 'en'] || CAMPAIGN_I18N.en;
    const val = dict[key] ?? CAMPAIGN_I18N.en[key] ?? key;
    return typeof val === 'function' ? val(...args) : val;
}
