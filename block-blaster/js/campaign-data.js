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
// 2b. 20 D&D Hero Sprites, Random Names & 4d6-Drop-Lowest Stat Roller
// ---------------------------------------------------------------------------
export const HERO_SPRITES = Object.freeze([
    { id: 'paladin',     name: { en: 'Sun Paladin',       it: 'Paladino Solare' },    archetype: { en: 'Oath of Dawn',        it: 'Giuramento dell’Alba' },   accent: '#ffd46c', recClass: 'high_roller', recSkill: 'detonate' },
    { id: 'wizard',      name: { en: 'Astral Wizard',     it: 'Mago Astrale' },       archetype: { en: 'School of Stars',     it: 'Scuola delle Stelle' },    accent: '#60a5fa', recClass: 'croupier',    recSkill: 'pivot' },
    { id: 'rogue',       name: { en: 'Shadow Rogue',      it: 'Ladro d’Ombra' },      archetype: { en: 'Nightblade',          it: 'Lama Notturna' },          accent: '#f43f5e', recClass: 'cardsharp',   recSkill: 'pivot' },
    { id: 'ranger',      name: { en: 'Sylvan Ranger',     it: 'Ranger Silvano' },     archetype: { en: 'Wildwood Archer',     it: 'Arciere Silvano' },        accent: '#4ade80', recClass: 'croupier',    recSkill: 'mortar' },
    { id: 'barbarian',   name: { en: 'Frost Barbarian',   it: 'Barbaro dei Ghiacci' },archetype: { en: 'Path of Fury',        it: 'Via della Furia' },        accent: '#fb923c', recClass: 'high_roller', recSkill: 'detonate' },
    { id: 'cleric',      name: { en: 'Dawn Cleric',       it: 'Chierico dell’Alba' }, archetype: { en: 'Light Domain',        it: 'Dominio della Luce' },     accent: '#facc15', recClass: 'high_roller', recSkill: 'chisel' },
    { id: 'bard',        name: { en: 'Crimson Bard',      it: 'Bardo Cremisi' },      archetype: { en: 'College of Luck',     it: 'Collegio della Fortuna' }, accent: '#ec4899', recClass: 'cardsharp',   recSkill: 'midas' },
    { id: 'necromancer', name: { en: 'Soul Necromancer',  it: 'Negromante' },         archetype: { en: 'Grave Weaver',        it: 'Tessitore d’Anime' },      accent: '#34d399', recClass: 'croupier',    recSkill: 'exchange' },
    { id: 'monk',        name: { en: 'Dragon Monk',       it: 'Monaco Drago' },       archetype: { en: 'Way of Chi',          it: 'Via del Chi' },            accent: '#f97316', recClass: 'cardsharp',   recSkill: 'pivot' },
    { id: 'artificer',   name: { en: 'Brass Artificer',   it: 'Artefice d’Ottone' },  archetype: { en: 'Gearsmith',           it: 'Ingegnere Arcano' },       accent: '#38bdf8', recClass: 'croupier',    recSkill: 'mortar' },
    { id: 'tiefling',    name: { en: 'Tiefling Warlock',  it: 'Warlock Tiefling' },   archetype: { en: 'Fiend Pact',          it: 'Patto Infernale' },        accent: '#c084fc', recClass: 'high_roller', recSkill: 'detonate' },
    { id: 'dragonborn',  name: { en: 'Gold Dragonborn',   it: 'Dragonide d’Oro' },    archetype: { en: 'Flame Vanguard',      it: 'Avanguardia di Fuoco' },   accent: '#f59e0b', recClass: 'high_roller', recSkill: 'mortar' },
    { id: 'dwarf',       name: { en: 'Rune Dwarf',        it: 'Nano delle Rune' },    archetype: { en: 'Runesmith',           it: 'Fabbro di Rune' },         accent: '#38bdf8', recClass: 'high_roller', recSkill: 'chisel' },
    { id: 'elf_mage',    name: { en: 'High Elf Enchanter',it: 'Elfo Incantatore' },   archetype: { en: 'Prism Weaver',        it: 'Tessitore Prismatico' },   accent: '#5ce1e6', recClass: 'croupier',    recSkill: 'exchange' },
    { id: 'druid',       name: { en: 'Moss Druid',        it: 'Druido del Muschio' }, archetype: { en: 'Circle of Roots',     it: 'Circolo delle Radici' },   accent: '#22c55e', recClass: 'croupier',    recSkill: 'chisel' },
    { id: 'samurai',     name: { en: 'Ronin Blade',       it: 'Lama Ronin' },         archetype: { en: 'Wind Duelist',        it: 'Duellante del Vento' },    accent: '#ef4444', recClass: 'cardsharp',   recSkill: 'pivot' },
    { id: 'pirate',      name: { en: 'Sky Corsair',       it: 'Corsaro dei Cieli' },  archetype: { en: 'Lucky Captain',       it: 'Capitano Fortunato' },     accent: '#fbbf24', recClass: 'cardsharp',   recSkill: 'midas' },
    { id: 'alchemist',   name: { en: 'Plague Alchemist',  it: 'Alchimista' },         archetype: { en: 'Venom Brewer',        it: 'Distillatore Arcano' },    accent: '#a3e635', recClass: 'croupier',    recSkill: 'detonate' },
    { id: 'valkyrie',    name: { en: 'Storm Valkyrie',    it: 'Valchiria Tempesta' }, archetype: { en: 'Thunder Spear',       it: 'Lancia del Tuono' },       accent: '#38f8ff', recClass: 'high_roller', recSkill: 'mortar' },
    { id: 'knight_dark', name: { en: 'Oathbreaker',       it: 'Spezzagiuramento' },   archetype: { en: 'Cursed Greatsword',   it: 'Spadone Maledetto' },      accent: '#e879f9', recClass: 'high_roller', recSkill: 'detonate' },
]);

export const HERO_SPRITE_BY_ID = Object.freeze(
    Object.fromEntries(HERO_SPRITES.map((h) => [h.id, h])),
);

export const FANTASY_HERO_NAMES = Object.freeze([
    'Kaelen', 'Lyra', 'Thorn', 'Vexia', 'Bram', 'Seraphina', 'Aldric', 'Nyx',
    'Dorian', 'Freya', 'Orin', 'Isolde', 'Tarek', 'Mira', 'Caspian', 'Zara',
    'Garrick', 'Elara', 'Ronan', 'Vesper',
]);

export function rollSingle4d6DropLowest() {
    const dice = [1, 2, 3, 4].map(() => 1 + Math.floor(Math.random() * 6));
    const sorted = [...dice].sort((a, b) => a - b);
    const dropped = sorted[0];
    const total = sorted[1] + sorted[2] + sorted[3]; // 3..18
    return { dice, dropped, total };
}

/**
 * Roll a balanced D&D 4d6-drop-lowest stat block mapped to Campaign Insight / Resolve / Focus.
 * Guarantees a fun, fair starting rank sum of 4–6 (each rank 1..3) so every hero starts strong!
 */
export function rollDndStatBlock() {
    const keys = ['insight', 'resolve', 'focus'];
    const raw = {};
    for (const k of keys) {
        let r = rollSingle4d6DropLowest();
        // Reroll ultra-low outliers (<8) like generous D&D table rules
        if (r.total < 8) r = rollSingle4d6DropLowest();
        raw[k] = r;
    }
    const mapRank = (tot) => (tot >= 16 ? 3 : tot >= 12 ? 2 : 1);
    const ranks = {
        insight: mapRank(raw.insight.total),
        resolve: mapRank(raw.resolve.total),
        focus: mapRank(raw.focus.total),
    };
    // Ensure starting total is within 4..6 (generous & balanced)
    let sum = ranks.insight + ranks.resolve + ranks.focus;
    const order = [...keys].sort((a, b) => raw[b].total - raw[a].total);
    while (sum < 4) {
        const k = order.find((x) => ranks[x] < 3) || order[0];
        ranks[k] += 1;
        sum += 1;
    }
    while (sum > 6) {
        const k = [...order].reverse().find((x) => ranks[x] > 1) || order[2];
        ranks[k] -= 1;
        sum -= 1;
    }
    const mod = (tot) => {
        const m = Math.floor((tot - 10) / 2);
        return m >= 0 ? `+${m}` : `${m}`;
    };
    return {
        rolls: {
            insight: { ...raw.insight, mod: mod(raw.insight.total), rank: ranks.insight },
            resolve: { ...raw.resolve, mod: mod(raw.resolve.total), rank: ranks.resolve },
            focus: { ...raw.focus, mod: mod(raw.focus.total), rank: ranks.focus },
        },
        attributes: ranks,
    };
}

export function getHeroSpriteId(profile) {
    if (profile?.heroSpriteId && HERO_SPRITE_BY_ID[profile.heroSpriteId]) {
        return profile.heroSpriteId;
    }
    return profile?.classId || 'croupier';
}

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
    // 8 Signature Friend Boss Uniques ("The High Table")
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
                '........',
                '###..###',
                '...#....',
                '...#....',
                '...#....',
                '...#....',
            ]),
        }),
    },
});

// ---------------------------------------------------------------------------
// 8a. 12 D&D Adventure Monsters Registry (Act I–IV Procedural Encounters)
// ---------------------------------------------------------------------------
export const MONSTERS = Object.freeze({
    // Act I — Tavern Cellar
    rat: {
        id: 'rat',
        act: 1,
        spriteKey: 'rat',
        accent: '#b48a60',
        name: { en: 'Giant Cellar Rat', it: 'Ratto Gigante della Cantina' },
        title: { en: 'Cellar Scavenger · Act I', it: 'Predone di Cantina · Atto I' },
        taunt: {
            en: 'Squeak! Keep your hands off the barrel stash!',
            it: 'Squitt! Giù le mani dalle botti della cantina!',
        },
        defeatLine: {
            en: 'Scuttled back beneath the cellar floorboards.',
            it: 'Scappato sotto le assi del pavimento.',
        },
    },
    slime: {
        id: 'slime',
        act: 1,
        spriteKey: 'slime',
        accent: '#4ade80',
        name: { en: 'Gelatinous Slime', it: 'Melma Gelatinosa' },
        title: { en: 'Ooze Cube · Act I', it: 'Cubo Acido · Atto I' },
        taunt: {
            en: 'Blorp… every stray tile dissolves straight into me.',
            it: 'Blorp… ogni tessera storta si scioglie dentro di me.',
        },
        defeatLine: {
            en: 'Sliced clean into harmless emerald puddles.',
            it: 'Tagliata in innocue pozze di smeraldo.',
        },
    },
    goblin: {
        id: 'goblin',
        act: 1,
        spriteKey: 'goblin',
        accent: '#84cc16',
        name: { en: 'Goblin Cutpurse', it: 'Goblin Tagliaborse' },
        title: { en: 'Back-Alley Trickster · Act I', it: 'Briccone dei Vicoli · Atto I' },
        taunt: {
            en: 'Heheh! Shiny chips! Drop your streak and hand ’em over!',
            it: 'Eheh! Fiche lucide! Perdi la serie e sganciale!',
        },
        defeatLine: {
            en: 'Dropped his loot pouch and bolted up the stairs!',
            it: 'Ha mollato il sacco del bottino ed è scappato!',
        },
    },
    // Act II — Brass Foundry
    skeleton: {
        id: 'skeleton',
        act: 2,
        spriteKey: 'skeleton',
        accent: '#cbd5e1',
        name: { en: 'Skeleton Guard', it: 'Guardia Scheletrica' },
        title: { en: 'Foundry Sentinel · Act II', it: 'Sentinella della Fonderia · Atto II' },
        taunt: {
            en: 'Clack-clack! None cross this foundry without a Cross-Clear!',
            it: 'Clack-clack! Nessuno passa senza una pulizia a Croce!',
        },
        defeatLine: {
            en: 'Rattled into a neat pile of brass-pinned bones.',
            it: 'Crollato in un mucchio ordinato di ossa e ingranaggi.',
        },
    },
    mimic: {
        id: 'mimic',
        act: 2,
        spriteKey: 'mimic',
        accent: '#f59e0b',
        name: { en: 'Tavern Mimic', it: 'Mimic della Taverna' },
        title: { en: 'Toothy Treasure Chest · Act II', it: 'Forziere Dentato · Atto II' },
        taunt: {
            en: 'CHOMP! Thought those Vault Relics were free loot, hero?',
            it: 'GNAM! Credevi fossero Reliquie gratis, eroe?',
        },
        defeatLine: {
            en: 'Spat out a gleaming Rare treasure and slammed shut!',
            it: 'Ha sputato un tesoro Raro e si è richiuso di colpo!',
        },
    },
    myconid: {
        id: 'myconid',
        act: 2,
        spriteKey: 'myconid',
        accent: '#a855f7',
        name: { en: 'Myconid Sporeling', it: 'Spora Miconide' },
        title: { en: 'Glowing Fungus Mystic · Act II', it: 'Mistico Fungino · Atto II' },
        taunt: {
            en: 'Breathe the spores… watch your open lanes bloom over.',
            it: 'Respira le spore… guarda i tuoi varchi fiorire.',
        },
        defeatLine: {
            en: 'Dissolved in a puff of luminous violet dust.',
            it: 'Dissolto in una nuvola di polvere viola luminosa.',
        },
    },
    // Act III — Crimson Arena
    beholder: {
        id: 'beholder',
        act: 3,
        spriteKey: 'beholder',
        accent: '#e879f9',
        name: { en: 'Beholder Eye', it: 'Occhio Beholder' },
        title: { en: 'All-Seeing Tyrant · Act III', it: 'Tiranno Onniveggente · Atto III' },
        taunt: {
            en: 'Ten eyes on your grid. Crack my Relics if you dare!',
            it: 'Dieci occhi sulla plancia. Spezza le mie Reliquie, se osi!',
        },
        defeatLine: {
            en: 'Blinked furiously and drifted out of the arena.',
            it: 'Ha sbattuto le palpebre furioso ed è fluttuato via.',
        },
    },
    orc: {
        id: 'orc',
        act: 3,
        spriteKey: 'orc',
        accent: '#ef4444',
        name: { en: 'Orc Berserker', it: 'Orco Berserker' },
        title: { en: 'Pit Crusher · Act III', it: 'Spaccatore dell’Arena · Atto III' },
        taunt: {
            en: 'WAAAGH! Big clears only! Tiny moves get SMASHED!',
            it: 'WAAAGH! Solo grandi linee! Le mosse piccole si SPACCANO!',
        },
        defeatLine: {
            en: 'Saluted your combo with a splintered greataxe.',
            it: 'Ha salutato la tua combo con l’ascia spezzata.',
        },
    },
    imp: {
        id: 'imp',
        act: 3,
        spriteKey: 'imp',
        accent: '#fb7185',
        name: { en: 'Chaos Imp', it: 'Imp del Caos' },
        title: { en: 'Cinder Prankster · Act III', it: 'Briccone di Brace · Atto III' },
        taunt: {
            en: 'Teehee! Try keeping that streak lit in my sparks!',
            it: 'Ihih! Prova a tenere accesa la serie tra le mie scintille!',
        },
        defeatLine: {
            en: 'Vanished in a whiff of brimstone and confetti.',
            it: 'Svanito in uno sbuffo di zolfo e coriandoli.',
        },
    },
    // Act IV — Sovereign Citadel
    wraith: {
        id: 'wraith',
        act: 4,
        spriteKey: 'wraith',
        accent: '#818cf8',
        name: { en: 'Shadow Wraith', it: 'Spettro d’Ombra' },
        title: { en: 'Citadel Phantom · Act IV', it: 'Fantasma della Cittadella · Atto IV' },
        taunt: {
            en: 'Cold lanes… sharp intersections… can your steel cut shadow?',
            it: 'Linee gelide… incroci netti… la tua lama taglia l’ombra?',
        },
        defeatLine: {
            en: 'Banished by a blinding cross-clear flash.',
            it: 'Scacciato dal lampo di una pulizia a croce.',
        },
    },
    wyrm: {
        id: 'wyrm',
        act: 4,
        spriteKey: 'wyrm',
        accent: '#f97316',
        name: { en: 'Young Red Wyrm', it: 'Giovane Drago Rosso' },
        title: { en: 'Ember Hoard Guardian · Act IV', it: 'Guardiano del Tesoro · Atto IV' },
        taunt: {
            en: 'RAWR! Earn my hoard with scorching points, mortal!',
            it: 'RAWR! Guadagnati il mio tesoro a suon di punti, mortale!',
        },
        defeatLine: {
            en: 'Bowed its horned crest and yielded a Unique relic.',
            it: 'Ha chinato la cresta cedendo una reliquia Unica.',
        },
    },
    golem: {
        id: 'golem',
        act: 4,
        spriteKey: 'golem',
        accent: '#38bdf8',
        name: { en: 'Iron Golem', it: 'Golem di Ferro' },
        title: { en: 'Architect’s Gatekeeper · Act IV', it: 'Guardiano dell’Architetto · Atto IV' },
        taunt: {
            en: 'CLANG. ONLY MASTERS OF PURE LINES MAY FACE DADA.',
            it: 'CLANG. SOLO I MAESTRI DELLE LINEE AFFRONTANO DADA.',
        },
        defeatLine: {
            en: 'The iron gates ground open toward the Sovereign Throne.',
            it: 'I cancelli di ferro si aprono verso il Trono Sovrano.',
        },
    },
});

export const MONSTER_LIST = Object.freeze(Object.values(MONSTERS));

// ---------------------------------------------------------------------------
// 8. Unified 8-Act, 40-Level Boss-Minion Adventure Path (Single Source of Truth)
//    Each Act has 3 Boss Minions + 1 Sub-Boss Lieutenant + 1 Act Final Boss:
//    Act I Isa -> Act II Caua -> Act III Ari -> Act IV Stefano
//    -> Act V Ico -> Act VI Ferdi -> Act VII Maty -> Act VIII Dada (Final Boss)
// ---------------------------------------------------------------------------
function makeMinionNode({
    id, levelNum, row, monsterId, bossId, isSubBoss = false,
    obj, chapter, baseSeed, name, minionRole, taunt,
    questReward, unlockSkill, guaranteedRarity, guaranteedSupport, next,
}) {
    return {
        id,
        levelNum,
        row,
        col: 1,
        type: 'monster',
        monsterId,
        bossId,
        isSubBoss,
        minionRole,
        taunt,
        useProcedural: true,
        obj,
        chapter,
        baseSeed,
        name,
        ...(questReward ? { questReward } : {}),
        ...(unlockSkill ? { unlockSkill } : {}),
        ...(guaranteedRarity ? { guaranteedRarity } : {}),
        ...(guaranteedSupport ? { guaranteedSupport } : {}),
        next,
        encounter: {
            seed: baseSeed,
            chapter,
            objectiveKind: obj,
            passTarget: 0,
            jackpotTarget: 0,
            maxPlacements: 0,
        },
    };
}

export const ADVENTURE_ACTS = Object.freeze([
    // ========================= ACT I · ISA'S VELVET CELLAR (Lv. 1–5) =========================
    {
        id: 'act1',
        index: 0,
        actNum: 1,
        chapterNum: 1,
        worldKey: 'cellar',
        props: ['prop_torch', 'prop_chest', 'prop_quest'],
        name: { en: 'Act I · Velvet Cellar', it: 'Atto I · Cantina di Velluto' },
        shortName: { en: 'Velvet Cellar', it: 'Cantina di Velluto' },
        subtitle: { en: 'Lv. 1–5 · Isa’s Minions & Act Boss #01 Isa', it: 'Lv. 1–5 · Scagnozzi & Boss #01 Isa' },
        boss: {
            nodeId: 'act1_lv5_isa',
            bossKind: BOSS.ISA,
            friendId: 'isa',
            name: { en: 'Isa · Queen of Loaded Dice', it: 'Isa · Regina dei Dadi Truccati' },
            title: { en: 'Act I Boss #01 · Velvet Cheat', it: 'Boss Atto I #01 · Baro di Velluto' },
            mechanic: { en: 'Twists & nudges your pieces — clear a line to catch her!', it: 'Ruota e sposta i tuoi pezzi — chiudi una linea per beccarla!' },
            reward: { en: 'Isa’s Sleight Glove + Act II Unlock', it: 'Guanto di Isa + Sblocco Atto II' },
        },
        nodes: [
            makeMinionNode({
                id: 'act1_lv1_rat', levelNum: 1, row: 0, monsterId: 'rat', bossId: 'isa',
                obj: OBJ.SCORE, chapter: 1, baseSeed: 0xA10101,
                name: { en: 'Cellar Rat', it: 'Ratto di Cantina' },
                minionRole: { en: 'Isa’s Scout', it: 'Spia di Isa' },
                taunt: { en: 'Squeak! Isa pays double for every stray chip I snatch!', it: 'Squitt! Isa paga doppio ogni fiche che rubo!' },
                questReward: { attr: 'insight', shards: 20, label: { en: '+1 Insight', it: '+1 Intuito' } },
                next: ['act1_lv2_slime'],
            }),
            makeMinionNode({
                id: 'act1_lv2_slime', levelNum: 2, row: 1, monsterId: 'slime', bossId: 'isa',
                obj: OBJ.LINES, chapter: 1, baseSeed: 0xA10202,
                name: { en: 'Velvet Slime', it: 'Melma di Velluto' },
                minionRole: { en: 'Isa’s Trap', it: 'Trappola di Isa' },
                taunt: { en: 'Blorp… Isa greased the felt. Good luck sliding past me!', it: 'Blorp… Isa ha unto il panno. Buona fortuna!' },
                unlockSkill: 'chisel',
                guaranteedRarity: 'magic',
                next: ['act1_lv3_goblin'],
            }),
            makeMinionNode({
                id: 'act1_lv3_goblin', levelNum: 3, row: 2, monsterId: 'goblin', bossId: 'isa',
                obj: OBJ.STREAK, chapter: 1, baseSeed: 0xA10303,
                name: { en: 'Goblin Cutpurse', it: 'Goblin Tagliaborse' },
                minionRole: { en: 'Isa’s Pickpocket', it: 'Borseggiatore di Isa' },
                taunt: { en: 'Heheh! Keep your eyes on my hands — just like Lady Isa taught me!', it: 'Eheh! Guarda le mie mani — me l’ha insegnato Isa!' },
                guaranteedSupport: true,
                questReward: { shards: 25, label: { en: 'Support Gem', it: 'Gemma Supporto' } },
                next: ['act1_lv4_mimic'],
            }),
            makeMinionNode({
                id: 'act1_lv4_mimic', levelNum: 4, row: 3, monsterId: 'mimic', bossId: 'isa', isSubBoss: true,
                obj: OBJ.RELICS, chapter: 1, baseSeed: 0xA10404,
                name: { en: 'Loaded Mimic', it: 'Mimic Truccato' },
                minionRole: { en: 'Isa’s Sub-Boss', it: 'Mini-Boss di Isa' },
                taunt: { en: 'CHOMP! Isa’s prize chest bites back — crack my Relics to pass!', it: 'GNAM! Il forziere di Isa morde — spezza le Reliquie!' },
                questReward: { attr: 'resolve', shards: 30, label: { en: '+1 Resolve', it: '+1 Tenacia' } },
                guaranteedRarity: 'rare',
                next: ['act1_lv5_isa'],
            }),
            {
                id: 'act1_lv5_isa', levelNum: 5, row: 4, col: 1, seat: 1, type: 'boss', friendId: 'isa',
                name: { en: 'Lv. 5 · Act I Boss · Isa', it: 'Lv. 5 · Boss Atto I · Isa' },
                guaranteedRarity: 'unique', guaranteedUniqueId: 'sleight_glove',
                aiPersonality: AI.GREEDY, aiBeamWidth: 10, aiDepth: 2, next: [],
                encounter: {
                    seed: 0x4F0201, chapter: 3, objectiveKind: OBJ.RIVAL_RACE, bossKind: BOSS.ISA,
                    passTarget: 1800, jackpotTarget: 2800, maxPlacements: 30, contestedPotEnabled: true,
                    ...layoutBoss([
                        '........', '........', '..R.....', '........',
                        '........', '.....R..', '........', '........',
                    ]),
                },
            },
        ],
    },

    // ========================= ACT II · CAUA'S FORTRESS VAULT (Lv. 6–10) =========================
    {
        id: 'act2',
        index: 1,
        actNum: 2,
        chapterNum: 2,
        worldKey: 'fortress',
        props: ['prop_rune', 'prop_chest', 'prop_quest'],
        name: { en: 'Act II · Fortress Vault', it: 'Atto II · Fortezza Scacchiera' },
        shortName: { en: 'Fortress Vault', it: 'Fortezza Scacchiera' },
        subtitle: { en: 'Lv. 6–10 · Caua’s Garrison & Act Boss #02 Caua', it: 'Lv. 6–10 · Guarnigione & Boss #02 Caua' },
        boss: {
            nodeId: 'act2_lv10_caua',
            bossKind: BOSS.CAWA,
            friendId: 'caua',
            name: { en: 'Caua · Mind of a Thousand Branches', it: 'Caua · Mente dalle Mille Varianti' },
            title: { en: 'Act II Boss #02 · Grandmaster Duel', it: 'Boss Atto II #02 · Duello Gran Maestro' },
            mechanic: { en: 'Forked Gambit: Gold row denies Checkmate while Crimson col baits +400 pts.', it: 'Gambetto a Forchetta: Riga Oro nega lo Scacco, Colonna Cremisi tenta +400 pt.' },
            reward: { en: 'Caua’s Gambit Lens + 2nd Skill Slot', it: 'Lente del Gambetto + 2° Slot Abilità' },
        },
        nodes: [
            makeMinionNode({
                id: 'act2_lv6_skeleton', levelNum: 6, row: 0, monsterId: 'skeleton', bossId: 'caua',
                obj: OBJ.CROSS, chapter: 1, baseSeed: 0xA20606,
                name: { en: 'Skeleton Pawn', it: 'Pedone Scheletrico' },
                minionRole: { en: 'Caua’s Sentry', it: 'Sentinella di Caua' },
                taunt: { en: 'Clack! Advance only via Cross-Clear — Grandmaster Caua’s orders!', it: 'Clack! Avanza solo con pulizia a Croce — ordine di Caua!' },
                questReward: { attr: 'focus', shards: 25, label: { en: '+1 Focus', it: '+1 Concentrazione' } },
                next: ['act2_lv7_goblin'],
            }),
            makeMinionNode({
                id: 'act2_lv7_goblin', levelNum: 7, row: 1, monsterId: 'goblin', bossId: 'caua',
                obj: OBJ.LINES, chapter: 2, baseSeed: 0xA20707,
                name: { en: 'Vault Flanker', it: 'Fiancheggiatore' },
                minionRole: { en: 'Caua’s Scout', it: 'Esploratore di Caua' },
                taunt: { en: 'Caua already predicted your next three drops!', it: 'Caua ha già previsto le tue prossime tre mosse!' },
                guaranteedSupport: true,
                questReward: { shards: 25, label: { en: 'Support Gem', it: 'Gemma Supporto' } },
                next: ['act2_lv8_beholder'],
            }),
            makeMinionNode({
                id: 'act2_lv8_beholder', levelNum: 8, row: 2, monsterId: 'beholder', bossId: 'caua',
                obj: OBJ.SCORE, chapter: 2, baseSeed: 0xA20808,
                name: { en: 'Tactical Eye', it: 'Occhio Tattico' },
                minionRole: { en: 'Caua’s Analyst', it: 'Analista di Caua' },
                taunt: { en: 'Scanning 4,096 lines… your board efficiency is suboptimal.', it: 'Scansione di 4.096 varianti… la tua plancia è subottimale.' },
                questReward: { attr: 'insight', shards: 30, label: { en: '+1 Insight', it: '+1 Intuito' } },
                next: ['act2_lv9_golem'],
            }),
            makeMinionNode({
                id: 'act2_lv9_golem', levelNum: 9, row: 3, monsterId: 'golem', bossId: 'caua', isSubBoss: true,
                obj: OBJ.RELICS, chapter: 2, baseSeed: 0xA20909,
                name: { en: 'Iron Rook', it: 'Torre di Ferro' },
                minionRole: { en: 'Caua’s Sub-Boss', it: 'Mini-Boss di Caua' },
                taunt: { en: 'CASTLING ENGAGED. Break my Relics to earn an audience with Caua.', it: 'ARROCCO ATTIVO. Spezza le Reliquie per sfidare Caua.' },
                guaranteedRarity: 'rare',
                questReward: { shards: 35, label: { en: 'Rare Gear', it: 'Oggetto Raro' } },
                next: ['act2_lv10_caua'],
            }),
            {
                id: 'act2_lv10_caua', levelNum: 10, row: 4, col: 1, seat: 2, type: 'boss', friendId: 'caua',
                name: { en: 'Lv. 10 · Act II Boss · Caua', it: 'Lv. 10 · Boss Atto II · Caua' },
                guaranteedRarity: 'unique', guaranteedUniqueId: 'gambit_lens', unlocksSecondSkillSlot: true,
                aiPersonality: AI.GAMBIT, aiBeamWidth: 32, aiDepth: 3, next: [],
                encounter: {
                    seed: 0x4F0301, chapter: 3, objectiveKind: OBJ.RIVAL_RACE, bossKind: BOSS.CAWA,
                    passTarget: 2400, jackpotTarget: 3600, maxPlacements: 30, contestedPotEnabled: true,
                    ...layoutBoss([
                        '........', '.#....#.', '........', '...##...',
                        '...##...', '........', '.#....#.', '........',
                    ]),
                },
            },
        ],
    },

    // ========================= ACT III · ARI'S CLOCKWORK FOUNDRY (Lv. 11–15) =========================
    {
        id: 'act3',
        index: 2,
        actNum: 3,
        chapterNum: 3,
        worldKey: 'foundry',
        props: ['prop_gear', 'prop_steam', 'prop_chest'],
        name: { en: 'Act III · Brass Foundry', it: 'Atto III · Fonderia d’Ottone' },
        shortName: { en: 'Brass Foundry', it: 'Fonderia d’Ottone' },
        subtitle: { en: 'Lv. 11–15 · Ari’s Contraptions & Act Boss #03 Ari', it: 'Lv. 11–15 · Ingegni & Boss #03 Ari' },
        boss: {
            nodeId: 'act3_lv15_ari',
            bossKind: BOSS.ARI,
            friendId: 'ari',
            name: { en: 'Ari · Chief Engineer of Brass Foundry', it: 'Ari · Ingegnera Capo della Fonderia' },
            title: { en: 'Act III Boss #03 · 3,400 HP Engineer', it: 'Boss Atto III #03 · 3.400 PV Ingegnera' },
            mechanic: { en: 'Chain Rivet Lasers off Gear Relays & jam her Conveyor!', it: 'Concatena Laser Rivetto sui Relè e blocca il Nastro!' },
            reward: { en: 'Ari’s Capacitor Core + Act IV Unlock', it: 'Nucleo Condensatore + Sblocco Atto IV' },
        },
        nodes: [
            makeMinionNode({
                id: 'act3_lv11_slime', levelNum: 11, row: 0, monsterId: 'slime', bossId: 'ari',
                obj: OBJ.LINES, chapter: 2, baseSeed: 0xA31111,
                name: { en: 'Coolant Slime', it: 'Melma Refrigerante' },
                minionRole: { en: 'Ari’s Spill', it: 'Perdita di Ari' },
                taunt: { en: 'Fizz! Leaked straight out of Ari’s turbine vat!', it: 'Fizz! Uscita dritta dalla turbina di Ari!' },
                questReward: { shards: 30, label: { en: '+30 Shards', it: '+30 Frammenti' } },
                next: ['act3_lv12_skeleton'],
            }),
            makeMinionNode({
                id: 'act3_lv12_skeleton', levelNum: 12, row: 1, monsterId: 'skeleton', bossId: 'ari',
                obj: OBJ.CROSS, chapter: 2, baseSeed: 0xA31212,
                name: { en: 'Boiler Welder', it: 'Saldatore d’Ossa' },
                minionRole: { en: 'Ari’s Mechanic', it: 'Meccanico di Ari' },
                taunt: { en: 'Sparks flying! Earn Ari’s Exchange tool if you can clear a Cross!', it: 'Scintille! Vinci Scambio se chiudi una Croce!' },
                unlockSkill: 'exchange',
                next: ['act3_lv13_mimic'],
            }),
            makeMinionNode({
                id: 'act3_lv13_mimic', levelNum: 13, row: 2, monsterId: 'mimic', bossId: 'ari',
                obj: OBJ.SCORE, chapter: 2, baseSeed: 0xA31313,
                name: { en: 'Toolbox Mimic', it: 'Mimic Cassetta' },
                minionRole: { en: 'Ari’s Prototype', it: 'Prototipo di Ari' },
                taunt: { en: 'CLANK! Prototype #07 eats careless fingers for breakfast!', it: 'CLANK! Il prototipo #07 mangia dita distratte!' },
                guaranteedSupport: true,
                questReward: { shards: 30, label: { en: 'Support Gem', it: 'Gemma Supporto' } },
                next: ['act3_lv14_golem'],
            }),
            makeMinionNode({
                id: 'act3_lv14_golem', levelNum: 14, row: 3, monsterId: 'golem', bossId: 'ari', isSubBoss: true,
                obj: OBJ.RELICS, chapter: 2, baseSeed: 0xA31414,
                name: { en: 'Steam Automaton', it: 'Automa a Vapore' },
                minionRole: { en: 'Ari’s Sub-Boss', it: 'Mini-Boss di Ari' },
                taunt: { en: 'PRESSURE AT 100%. Clear the Boiler Relics before facing Chief Ari!', it: 'PRESSIONE AL 100%. Spezza le Reliquie prima di Ari!' },
                questReward: { attr: 'focus', shards: 35, label: { en: '+1 Focus', it: '+1 Concentrazione' } },
                guaranteedRarity: 'rare',
                next: ['act3_lv15_ari'],
            }),
            {
                id: 'act3_lv15_ari', levelNum: 15, row: 4, col: 1, seat: 3, type: 'boss', friendId: 'ari',
                name: { en: 'Lv. 15 · Act III Boss · Ari', it: 'Lv. 15 · Boss Atto III · Ari' },
                guaranteedRarity: 'unique', guaranteedUniqueId: 'capacitor_core', next: [],
                encounter: {
                    seed: 0x4F0401, chapter: 3, objectiveKind: OBJ.BOSS_HP, bossKind: BOSS.ARI,
                    bossHp: 3400, passTarget: 3400, jackpotTarget: 26, maxPlacements: 36,
                    ...layoutBoss([
                        '........', '........', '..H.....', '........',
                        '........', '.....H..', '........', '........',
                    ]),
                },
            },
        ],
    },

    // ========================= ACT IV · STEFANO'S BRASS CASINO (Lv. 16–20) =========================
    {
        id: 'act4',
        index: 3,
        actNum: 4,
        chapterNum: 4,
        worldKey: 'casino',
        props: ['prop_chest', 'prop_quest', 'prop_ember'],
        name: { en: 'Act IV · Brass Casino', it: 'Atto IV · Casinò d’Ottone' },
        shortName: { en: 'Brass Casino', it: 'Casinò d’Ottone' },
        subtitle: { en: 'Lv. 16–20 · Stefano’s High Rollers & Act Boss #04 Stefano', it: 'Lv. 16–20 · Scommettitori & Boss #04 Stefano' },
        boss: {
            nodeId: 'act4_lv20_stefano',
            bossKind: BOSS.STEFANO,
            friendId: 'stefano',
            name: { en: 'Stefano · High Roller of Starr Park', it: 'Stefano · High Roller di Starr Park' },
            title: { en: 'Act IV Boss #04 · Starr Drop Duel', it: 'Boss Atto IV #04 · Duello Starr Drop' },
            mechanic: { en: 'Escalating Starr Drops every 2 trays from Rare up to Legendary!', it: 'Starr Drop crescenti ogni 2 set da Raro fino a Leggendario!' },
            reward: { en: 'Stefano’s Starr Keychain + Act V Unlock', it: 'Portachiavi Starr + Sblocco Atto V' },
        },
        nodes: [
            makeMinionNode({
                id: 'act4_lv16_rat', levelNum: 16, row: 0, monsterId: 'rat', bossId: 'stefano',
                obj: OBJ.SCORE, chapter: 2, baseSeed: 0xA41616,
                name: { en: 'Chip Rat', it: 'Ratto delle Fiche' },
                minionRole: { en: 'Stefano’s Runner', it: 'Fattorino di Stefano' },
                taunt: { en: 'Squeak! Fresh stacks for Boss Stefano’s VIP table!', it: 'Squitt! Pile fresche per il tavolo VIP di Stefano!' },
                questReward: { shards: 30, label: { en: '+30 Shards', it: '+30 Frammenti' } },
                next: ['act4_lv17_myconid'],
            }),
            makeMinionNode({
                id: 'act4_lv17_myconid', levelNum: 17, row: 1, monsterId: 'myconid', bossId: 'stefano',
                obj: OBJ.STREAK, chapter: 2, baseSeed: 0xA41717,
                name: { en: 'Spore Croupier', it: 'Croupier Fungino' },
                minionRole: { en: 'Stefano’s Dealer', it: 'Croupier di Stefano' },
                taunt: { en: 'Place your bets… hold a hot streak through my neon haze!', it: 'Fate il vostro gioco… reggi la serie nella nebbia!' },
                questReward: { attr: 'resolve', shards: 30, label: { en: '+1 Resolve', it: '+1 Tenacia' } },
                next: ['act4_lv18_mimic'],
            }),
            makeMinionNode({
                id: 'act4_lv18_mimic', levelNum: 18, row: 2, monsterId: 'mimic', bossId: 'stefano',
                obj: OBJ.CROSS, chapter: 2, baseSeed: 0xA41818,
                name: { en: 'Jackpot Safe', it: 'Cassaforte Jackpot' },
                minionRole: { en: 'Stefano’s Vault', it: 'Caveau di Stefano' },
                taunt: { en: 'KA-CHING! Crack my Cross-Clear combo to win the pot!', it: 'KA-CHING! Fai una Croce per aprire il jackpot!' },
                guaranteedRarity: 'rare',
                next: ['act4_lv19_imp'],
            }),
            makeMinionNode({
                id: 'act4_lv19_imp', levelNum: 19, row: 3, monsterId: 'imp', bossId: 'stefano', isSubBoss: true,
                obj: OBJ.LINES, chapter: 3, baseSeed: 0xA41919,
                name: { en: 'Starr Imp', it: 'Imp Starr' },
                minionRole: { en: 'Stefano’s Sub-Boss', it: 'Mini-Boss di Stefano' },
                taunt: { en: 'MYTHIC DROP INCOMING! Beat me before Stefano rolls Legendary!', it: 'DROP MITICO IN ARRIVO! Battimi prima di Stefano!' },
                guaranteedSupport: true,
                guaranteedRarity: 'rare',
                next: ['act4_lv20_stefano'],
            }),
            {
                id: 'act4_lv20_stefano', levelNum: 20, row: 4, col: 1, seat: 4, type: 'boss', friendId: 'stefano',
                name: { en: 'Lv. 20 · Act IV Boss · Stefano', it: 'Lv. 20 · Boss Atto IV · Stefano' },
                guaranteedRarity: 'unique', guaranteedUniqueId: 'starr_keychain',
                aiPersonality: AI.COMBO, aiBeamWidth: 12, aiDepth: 2, next: [],
                encounter: {
                    seed: 0x4F0501, chapter: 3, objectiveKind: OBJ.RIVAL_RACE, bossKind: BOSS.STEFANO,
                    passTarget: 2600, jackpotTarget: 4000, maxPlacements: 30, contestedPotEnabled: true,
                    ...layoutBoss([
                        '........', '........', '........', '..#..#..',
                        '........', '........', '#......#', '##....##',
                    ]),
                },
            },
        ],
    },

    // ========================= ACT V · ICO'S TITAN COLOSSEUM (Lv. 21–25) =========================
    {
        id: 'act5',
        index: 4,
        actNum: 5,
        chapterNum: 5,
        worldKey: 'colosseum',
        props: ['prop_ember', 'prop_torch', 'prop_quest'],
        name: { en: 'Act V · Crimson Arena', it: 'Atto V · Arena Cremisi' },
        shortName: { en: 'Crimson Arena', it: 'Arena Cremisi' },
        subtitle: { en: 'Lv. 21–25 · Ico’s Gladiators & Act Boss #05 Ico', it: 'Lv. 21–25 · Gladiatori & Boss #05 Ico' },
        boss: {
            nodeId: 'act5_lv25_ico',
            bossKind: BOSS.ICO,
            friendId: 'ico',
            name: { en: 'Ico · Overdrive Colossus', it: 'Ico · Colosso in Overdrive' },
            title: { en: 'Act V Boss #05 · 3,600 HP Titan', it: 'Boss Atto V #05 · 3.600 PV Titano' },
            mechanic: { en: 'Multi-clear his charged Strike zone for GUARD BREAK!', it: 'Doppia linea sulla zona carica per GUARD BREAK!' },
            reward: { en: 'Ico’s Colossus Knuckle + Act VI Unlock', it: 'Tirapugni del Colosso + Sblocco Atto VI' },
        },
        nodes: [
            makeMinionNode({
                id: 'act5_lv21_skeleton', levelNum: 21, row: 0, monsterId: 'skeleton', bossId: 'ico',
                obj: OBJ.SCORE, chapter: 2, baseSeed: 0xA52121,
                name: { en: 'Pit Gladiator', it: 'Gladiatore d’Ossa' },
                minionRole: { en: 'Ico’s Warmup', it: 'Riscaldamento di Ico' },
                taunt: { en: 'The crowd roars for Titan Ico! Show us your opening combo!', it: 'La folla acclama Ico! Mostraci la tua combo!' },
                questReward: { shards: 35, label: { en: '+35 Shards', it: '+35 Frammenti' } },
                next: ['act5_lv22_orc'],
            }),
            makeMinionNode({
                id: 'act5_lv22_orc', levelNum: 22, row: 1, monsterId: 'orc', bossId: 'ico',
                obj: OBJ.LINES, chapter: 3, baseSeed: 0xA52222,
                name: { en: 'Orc Brawler', it: 'Orco Picchiatore' },
                minionRole: { en: 'Ico’s Heavy', it: 'Bruto di Ico' },
                taunt: { en: 'WAAAGH! Big clears only! Beat me to claim Midas Mark!', it: 'WAAAGH! Solo grandi linee! Battimi per Marchio di Mida!' },
                unlockSkill: 'midas',
                guaranteedRarity: 'rare',
                next: ['act5_lv23_beholder'],
            }),
            makeMinionNode({
                id: 'act5_lv23_beholder', levelNum: 23, row: 2, monsterId: 'beholder', bossId: 'ico',
                obj: OBJ.RELICS, chapter: 3, baseSeed: 0xA52323,
                name: { en: 'Arena Spotter', it: 'Osservatore Arena' },
                minionRole: { en: 'Ico’s Scout', it: 'Spia di Ico' },
                taunt: { en: 'Targeting lock acquired. Smash my Relics before Ico arrives!', it: 'Bersaglio agganciato. Spezza le Reliquie prima di Ico!' },
                questReward: { attr: 'focus', shards: 35, label: { en: '+1 Focus', it: '+1 Concentrazione' } },
                next: ['act5_lv24_wyrm'],
            }),
            makeMinionNode({
                id: 'act5_lv24_wyrm', levelNum: 24, row: 3, monsterId: 'wyrm', bossId: 'ico', isSubBoss: true,
                obj: OBJ.SCORE, chapter: 3, baseSeed: 0xA52424,
                name: { en: 'Cinder Wyrm', it: 'Drago di Brace' },
                minionRole: { en: 'Ico’s Sub-Boss', it: 'Mini-Boss di Ico' },
                taunt: { en: 'ROAR! Only flame-tested heroes survive Ico’s Overdrive!', it: 'ROAR! Solo gli eroi temprati reggono l’Overdrive di Ico!' },
                guaranteedRarity: 'rare',
                guaranteedSupport: true,
                next: ['act5_lv25_ico'],
            }),
            {
                id: 'act5_lv25_ico', levelNum: 25, row: 4, col: 1, seat: 5, type: 'boss', friendId: 'ico',
                name: { en: 'Lv. 25 · Act V Boss · Ico', it: 'Lv. 25 · Boss Atto V · Ico' },
                guaranteedRarity: 'unique', guaranteedUniqueId: 'colossus_knuckle', next: [],
                encounter: {
                    seed: 0x4F0901, chapter: 3, objectiveKind: OBJ.BOSS_HP, bossKind: BOSS.ICO,
                    bossHp: 3600, passTarget: 3600, jackpotTarget: 26, maxPlacements: 36,
                    ...layoutBoss([
                        '........', '........', '........', 'A......A',
                        '........', '........', '........', '..####..',
                    ]),
                },
            },
        ],
    },

    // ========================= ACT VI · FERDI'S CHAOS CARNIVAL (Lv. 26–30) =========================
    {
        id: 'act6',
        index: 5,
        actNum: 6,
        chapterNum: 6,
        worldKey: 'carnival',
        props: ['prop_quest', 'prop_ember', 'prop_shadow'],
        name: { en: 'Act VI · Chaos Carnival', it: 'Atto VI · Carnevale del Caos' },
        shortName: { en: 'Chaos Carnival', it: 'Carnevale Caotico' },
        subtitle: { en: 'Lv. 26–30 · Ferdi’s Jesters & Act Boss #06 Ferdi', it: 'Lv. 26–30 · Giullari & Boss #06 Ferdi' },
        boss: {
            nodeId: 'act6_lv30_ferdi',
            bossKind: BOSS.FERDI,
            friendId: 'ferdi',
            name: { en: 'Ferdi · Agent of Glorious Chaos', it: 'Ferdi · Agente del Caos Glorioso' },
            title: { en: 'Act VI Boss #06 · Chaos Wheel Duel', it: 'Boss Atto VI #06 · Duello Caos' },
            mechanic: { en: 'Spins the Chaos Wheel every tray and swaps AI personalities mid-duel!', it: 'Gira la Ruota del Caos a ogni set e cambia maschera IA a metà duello!' },
            reward: { en: 'Ferdi’s Chaos Die + Act VII Unlock', it: 'Dado del Caos + Sblocco Atto VII' },
        },
        nodes: [
            makeMinionNode({
                id: 'act6_lv26_slime', levelNum: 26, row: 0, monsterId: 'slime', bossId: 'ferdi',
                obj: OBJ.STREAK, chapter: 3, baseSeed: 0xA62626,
                name: { en: 'Bouncy Gag', it: 'Melma Burlona' },
                minionRole: { en: 'Ferdi’s Prank', it: 'Scherzo di Ferdi' },
                taunt: { en: 'Boing! Ferdi left me on the funhouse floor — keep your streak!', it: 'Boing! Ferdi mi ha lasciato qui — tieni la serie!' },
                questReward: { shards: 35, label: { en: '+35 Shards', it: '+35 Frammenti' } },
                next: ['act6_lv27_myconid'],
            }),
            makeMinionNode({
                id: 'act6_lv27_myconid', levelNum: 27, row: 1, monsterId: 'myconid', bossId: 'ferdi',
                obj: OBJ.CROSS, chapter: 3, baseSeed: 0xA62727,
                name: { en: 'Fungal Jester', it: 'Giullare Fungino' },
                minionRole: { en: 'Ferdi’s Illusion', it: 'Illusione di Ferdi' },
                taunt: { en: 'Which row is real? Clear a Cross to break the carnival trance!', it: 'Quale riga è vera? Fai una Croce per spezzare l’incanto!' },
                questReward: { attr: 'insight', shards: 35, label: { en: '+1 Insight', it: '+1 Intuito' } },
                next: ['act6_lv28_imp'],
            }),
            makeMinionNode({
                id: 'act6_lv28_imp', levelNum: 28, row: 2, monsterId: 'imp', bossId: 'ferdi',
                obj: OBJ.SCORE, chapter: 3, baseSeed: 0xA62828,
                name: { en: 'Chaos Gremlin', it: 'Gremlin del Caos' },
                minionRole: { en: 'Ferdi’s Wildcard', it: 'Jolly di Ferdi' },
                taunt: { en: 'Teehee! No rules in Ferdi’s tent — just pure points!', it: 'Ihih! Nessuna regola sotto il tendone di Ferdi!' },
                guaranteedSupport: true,
                questReward: { shards: 35, label: { en: 'Support Gem', it: 'Gemma Supporto' } },
                next: ['act6_lv29_beholder'],
            }),
            makeMinionNode({
                id: 'act6_lv29_beholder', levelNum: 29, row: 3, monsterId: 'beholder', bossId: 'ferdi', isSubBoss: true,
                obj: OBJ.RELICS, chapter: 3, baseSeed: 0xA62929,
                name: { en: 'Ringmaster Eye', it: 'Occhio del Circo' },
                minionRole: { en: 'Ferdi’s Sub-Boss', it: 'Mini-Boss di Ferdi' },
                taunt: { en: 'LADIES & GENTLEMEN! Crack these Relics for the Main Event: Ferdi!', it: 'SIGNORE E SIGNORI! Spezza le Reliquie per sfidare Ferdi!' },
                guaranteedRarity: 'rare',
                next: ['act6_lv30_ferdi'],
            }),
            {
                id: 'act6_lv30_ferdi', levelNum: 30, row: 4, col: 1, seat: 6, type: 'boss', friendId: 'ferdi',
                name: { en: 'Lv. 30 · Act VI Boss · Ferdi', it: 'Lv. 30 · Boss Atto VI · Ferdi' },
                guaranteedRarity: 'unique', guaranteedUniqueId: 'chaos_die',
                aiPersonality: AI.GREEDY, aiBeamWidth: 8, aiDepth: 2, next: [],
                encounter: {
                    seed: 0x4F0F01, chapter: 3, objectiveKind: OBJ.RIVAL_RACE, bossKind: BOSS.FERDI,
                    passTarget: 2200, jackpotTarget: 3400, maxPlacements: 30, contestedPotEnabled: true,
                    ...layoutBoss([
                        '#......#', '........', '........', '...R....',
                        '....R...', '........', '........', '#......#',
                    ]),
                },
            },
        ],
    },

    // ========================= ACT VII · MATY'S LIGHTNING TRACK (Lv. 31–35) =========================
    {
        id: 'act7',
        index: 6,
        actNum: 7,
        chapterNum: 7,
        worldKey: 'speedway',
        props: ['prop_ember', 'prop_rune', 'prop_quest'],
        name: { en: 'Act VII · Lightning Track', it: 'Atto VII · Pista Fulmine' },
        shortName: { en: 'Lightning Track', it: 'Pista Fulmine' },
        subtitle: { en: 'Lv. 31–35 · Maty’s Speed Pack & Act Boss #07 Maty', it: 'Lv. 31–35 · Velocisti & Boss #07 Maty' },
        boss: {
            nodeId: 'act7_lv35_maty',
            bossKind: BOSS.MATY,
            friendId: 'maty',
            name: { en: 'Maty · Pocket-Sized Speed Demon', it: 'Maty · Demone della Velocità' },
            title: { en: 'Act VII Boss #07 · Sugar Rush Duel', it: 'Boss Atto VII #07 · Duello Turbo' },
            mechanic: { en: '4-heart Tempo Meter + 8s turn clock. Streak 2+ freezes her!', it: 'Barra Ritmo a 4 cuori + timer 8s. Serie 2+ la congela!' },
            reward: { en: 'Maty’s Sugar Cube + Act VIII Unlock', it: 'Zolletta di Maty + Sblocco Atto VIII' },
        },
        nodes: [
            makeMinionNode({
                id: 'act7_lv31_rat', levelNum: 31, row: 0, monsterId: 'rat', bossId: 'maty',
                obj: OBJ.STREAK, chapter: 3, baseSeed: 0xA73131,
                name: { en: 'Turbo Rat', it: 'Ratto Turbo' },
                minionRole: { en: 'Maty’s Pacer', it: 'Apripista di Maty' },
                taunt: { en: 'ZOOOM! Maty already lapped you twice! Chain a streak!', it: 'ZOOOM! Maty ti ha già doppiato due volte!' },
                questReward: { shards: 40, label: { en: '+40 Shards', it: '+40 Frammenti' } },
                next: ['act7_lv32_goblin'],
            }),
            makeMinionNode({
                id: 'act7_lv32_goblin', levelNum: 32, row: 1, monsterId: 'goblin', bossId: 'maty',
                obj: OBJ.LINES, chapter: 3, baseSeed: 0xA73232,
                name: { en: 'Dash Goblin', it: 'Goblin Scatto' },
                minionRole: { en: 'Maty’s Sprinter', it: 'Velocista di Maty' },
                taunt: { en: 'Too slow! Clear rapid lines or eat our neon dust!', it: 'Troppo lento! Pulisci linee rapide o mangia polvere!' },
                questReward: { attr: 'resolve', shards: 40, label: { en: '+1 Resolve', it: '+1 Tenacia' } },
                next: ['act7_lv33_orc'],
            }),
            makeMinionNode({
                id: 'act7_lv33_orc', levelNum: 33, row: 2, monsterId: 'orc', bossId: 'maty',
                obj: OBJ.SCORE, chapter: 3, baseSeed: 0xA73333,
                name: { en: 'Nitro Crusher', it: 'Orco Nitro' },
                minionRole: { en: 'Maty’s Blitzer', it: 'Blitzer di Maty' },
                taunt: { en: 'FULL THROTTLE! Rack up turbo points on the speedway!', it: 'A TUTTO GAS! Macina punti sulla pista!' },
                guaranteedRarity: 'rare',
                next: ['act7_lv34_wraith'],
            }),
            makeMinionNode({
                id: 'act7_lv34_wraith', levelNum: 34, row: 3, monsterId: 'wraith', bossId: 'maty', isSubBoss: true,
                obj: OBJ.CROSS, chapter: 3, baseSeed: 0xA73434,
                name: { en: 'Slipstream Wraith', it: 'Spettro Scia' },
                minionRole: { en: 'Maty’s Sub-Boss', it: 'Mini-Boss di Maty' },
                taunt: { en: 'Match our tempo with razor Cross-Clears to catch Maty!', it: 'Reggi il nostro ritmo con Croci affilate per prendere Maty!' },
                guaranteedRarity: 'unique',
                next: ['act7_lv35_maty'],
            }),
            {
                id: 'act7_lv35_maty', levelNum: 35, row: 4, col: 1, seat: 7, type: 'boss', friendId: 'maty',
                name: { en: 'Lv. 35 · Act VII Boss · Maty', it: 'Lv. 35 · Boss Atto VII · Maty' },
                guaranteedRarity: 'unique', guaranteedUniqueId: 'sugar_cube',
                aiPersonality: AI.COMBO, aiBeamWidth: 6, aiDepth: 1, next: [],
                encounter: {
                    seed: 0x4F0A01, chapter: 3, objectiveKind: OBJ.RIVAL_RACE, bossKind: BOSS.MATY,
                    passTarget: 2000, jackpotTarget: 3200, maxPlacements: 27, contestedPotEnabled: true, bossParam: 1,
                    ...layoutBoss([
                        '........', '........', '........', '........',
                        '........', '........', '##.##.##', '##.##.##',
                    ]),
                },
            },
        ],
    },

    // ========================= ACT VIII · DADA'S SOVEREIGN CITADEL (Lv. 36–40) =========================
    {
        id: 'act8',
        index: 7,
        actNum: 8,
        chapterNum: 8,
        worldKey: 'citadel',
        props: ['prop_rune', 'prop_shadow', 'prop_quest'],
        name: { en: 'Act VIII · Sovereign Citadel', it: 'Atto VIII · Cittadella Sovrana' },
        shortName: { en: 'Sovereign Citadel', it: 'Cittadella Sovrana' },
        subtitle: { en: 'Lv. 36–40 · Dada’s Guardians & Final Boss #08 Dada', it: 'Lv. 36–40 · Guardiani & Boss Finale #08 Dada' },
        boss: {
            nodeId: 'act8_lv40_dada',
            bossKind: BOSS.DADA,
            friendId: 'dada',
            name: { en: 'Dada · System Architect', it: 'Dada · Architetto del Sistema' },
            title: { en: 'Final Boss #08 · 6,000 HP · 2 Phases', it: 'Boss Finale #08 · 6.000 PV · 2 Fasi' },
            mechanic: { en: '[SYSTEM DIRECTIVES], Iron Seals & Phase 2 ARISE.', it: '[DIRETTIVE DI SISTEMA], Sigilli di Ferro & ALZATEVI.' },
            reward: { en: 'System Interface (Mythic Unique) + Atlas Crown', it: 'Interfaccia di Sistema (Unico Mitico) + Corona Atlante' },
        },
        nodes: [
            makeMinionNode({
                id: 'act8_lv36_wraith', levelNum: 36, row: 0, monsterId: 'wraith', bossId: 'dada',
                obj: OBJ.CROSS, chapter: 3, baseSeed: 0xA83636,
                name: { en: 'Null Process', it: 'Processo Nullo' },
                minionRole: { en: 'Dada’s Phantom', it: 'Fantasma di Dada' },
                taunt: { en: '[SYSTEM] Unauthorized Player detected. Execute Cross-Clear to verify.', it: '[SISTEMA] Giocatore non autorizzato. Verifica con pulizia a Croce.' },
                questReward: { shards: 45, label: { en: '+45 Shards', it: '+45 Frammenti' } },
                next: ['act8_lv37_wyrm'],
            }),
            makeMinionNode({
                id: 'act8_lv37_wyrm', levelNum: 37, row: 1, monsterId: 'wyrm', bossId: 'dada',
                obj: OBJ.SCORE, chapter: 3, baseSeed: 0xA83737,
                name: { en: 'Firewall Wyrm', it: 'Drago Firewall' },
                minionRole: { en: 'Dada’s Sentinel', it: 'Sentinella di Dada' },
                taunt: { en: 'RAWR! Dada’s molten firewall incinerates weak builds!', it: 'RAWR! Il firewall fuso di Dada brucia le build deboli!' },
                guaranteedRarity: 'rare',
                guaranteedSupport: true,
                next: ['act8_lv38_golem'],
            }),
            makeMinionNode({
                id: 'act8_lv38_golem', levelNum: 38, row: 2, monsterId: 'golem', bossId: 'dada',
                obj: OBJ.LINES, chapter: 3, baseSeed: 0xA83838,
                name: { en: 'Obsidian Gate', it: 'Cancello d’Ossidiana' },
                minionRole: { en: 'Dada’s Warden', it: 'Guardiano di Dada' },
                taunt: { en: 'CLANG. ONLY MASTERS OF PURE LINES MAY ENTER DADA’S THRONE.', it: 'CLANG. SOLO I MAESTRI ENTRANO NEL TRONO DI DADA.' },
                questReward: { attr: 'focus', shards: 45, label: { en: '+1 Focus', it: '+1 Concentrazione' } },
                next: ['act8_lv39_beholder'],
            }),
            makeMinionNode({
                id: 'act8_lv39_beholder', levelNum: 39, row: 3, monsterId: 'beholder', bossId: 'dada', isSubBoss: true,
                obj: OBJ.RELICS, chapter: 3, baseSeed: 0xA83939,
                name: { en: 'System Overseer', it: 'Supervisore Sistema' },
                minionRole: { en: 'Dada’s Sub-Boss', it: 'Mini-Boss di Dada' },
                taunt: { en: '[FINAL GATE] Break the System Relics. The Architect awaits.', it: '[PORTA FINALE] Spezza le Reliquie. L’Architetto attende.' },
                guaranteedRarity: 'unique',
                next: ['act8_lv40_dada'],
            }),
            {
                id: 'act8_lv40_dada', levelNum: 40, row: 4, col: 1, seat: 8, type: 'boss', friendId: 'dada',
                name: { en: 'Lv. 40 · Final Boss · Dada', it: 'Lv. 40 · Boss Finale · Dada' },
                guaranteedRarity: 'unique', guaranteedUniqueId: 'system_interface', unlocksAtlasCrown: true, next: [],
                encounter: {
                    seed: 0x4F0D0D, chapter: 3, objectiveKind: OBJ.BOSS_HP, bossKind: BOSS.DADA,
                    bossHp: 6000, passTarget: 6000, jackpotTarget: 32, maxPlacements: 42,
                    ...layoutBoss([
                        '........', '.H....H.', '........', '...##...',
                        '...##...', '........', '....H...', '........',
                    ]),
                },
            },
        ],
    },
]);

// Single source of truth: CHAPTERS points directly to ADVENTURE_ACTS
export const CHAPTERS = ADVENTURE_ACTS;

export const ADVENTURE_LEVELS = Object.freeze(
    ADVENTURE_ACTS.flatMap((act) =>
        act.nodes.map((node) => Object.freeze({ actIndex: act.index, actNum: act.actNum, levelNum: node.levelNum, node })),
    ),
);

// ---------------------------------------------------------------------------
// 8b. The High Table — 8-Seat Boss Roster (Strict Order 1 -> 8), Dialogue & Specs
// ---------------------------------------------------------------------------
export const FRIENDS = Object.freeze({
    isa: {
        id: 'isa',
        seat: 1,
        roman: 'I',
        spriteKey: 'isa',
        nodeId: 'act1_lv5_isa',
        portraitId: 'friend_isa',
        bannerId: 'isa_parlor_banner',
        bossKind: BOSS.ISA,
        accent: '#f472b6',
        name: { en: 'Isa', it: 'Isa' },
        title: { en: 'Queen of Loaded Dice', it: 'Regina dei Dadi Truccati' },
        role: { en: 'VELVET CHEAT', it: 'BARO DI VELLUTO' },
        gimmickName: { en: 'Sleight of Hand', it: 'Gioco di Prestigio' },
        gimmickShort: {
            en: 'Twists & nudges your pieces — clear a line to catch her!',
            it: 'Ruota e sposta i tuoi pezzi — chiudi una linea per beccarla!',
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
        seat: 2,
        roman: 'II',
        spriteKey: 'cawa',
        nodeId: 'act2_lv10_caua',
        portraitId: 'friend_cawa',
        bannerId: 'cawa_gambit_banner',
        bossKind: BOSS.CAWA,
        accent: '#fbbf24',
        name: { en: 'Caua', it: 'Caua' },
        title: { en: 'Mind of a Thousand Branches', it: 'Mente dalle Mille Varianti' },
        role: { en: 'GRANDMASTER', it: 'GRAN MAESTRO' },
        gimmickName: { en: 'Forked Gambit', it: 'Gambetto a Forchetta' },
        gimmickShort: {
            en: 'Gold row denies Checkmate; Crimson col baits +400 pts.',
            it: 'Riga Oro nega lo Scacco; Colonna Cremisi tenta +400 pt.',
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
        seat: 3,
        roman: 'III',
        spriteKey: 'ari',
        nodeId: 'act3_lv15_ari',
        portraitId: 'friend_ari',
        bannerId: 'ari_workshop_banner',
        bossKind: BOSS.ARI,
        accent: '#38bdf8',
        name: { en: 'Ari', it: 'Ari' },
        title: { en: 'Chief Engineer of Brass Foundry', it: 'Ingegnera Capo della Fonderia' },
        role: { en: '3,400 HP · ENGINEER', it: '3.400 PV · INGEGNERA' },
        gimmickName: { en: 'Clockwork Circuit', it: 'Circuito a Orologeria' },
        gimmickShort: {
            en: 'Chain Rivet Lasers off Gear Relays & jam her Conveyor!',
            it: 'Concatena Laser Rivetto sui Relè e blocca il Nastro!',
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
    stefano: {
        id: 'stefano',
        seat: 4,
        roman: 'IV',
        spriteKey: 'stefano',
        nodeId: 'act4_lv20_stefano',
        portraitId: 'friend_stefano',
        bannerId: 'stefano_arena_banner',
        bossKind: BOSS.STEFANO,
        accent: '#facc15',
        name: { en: 'Stefano', it: 'Stefano' },
        title: { en: 'High Roller of Starr Park', it: 'High Roller di Starr Park' },
        role: { en: 'FINAL GAMBLER', it: 'GAMBLER FINALE' },
        gimmickName: { en: 'Starr Drop', it: 'Starr Drop' },
        gimmickShort: {
            en: 'Escalating Starr Drops every 2 trays up to LEGENDARY!',
            it: 'Starr Drop crescenti ogni 2 set fino a LEGGENDARIO!',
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
        seat: 5,
        roman: 'V',
        spriteKey: 'ico',
        nodeId: 'act5_lv25_ico',
        portraitId: 'friend_ico',
        bannerId: 'ico_colosseum_banner',
        bossKind: BOSS.ICO,
        accent: '#fb923c',
        name: { en: 'Ico', it: 'Ico' },
        title: { en: 'Overdrive Colossus', it: 'Colosso in Overdrive' },
        role: { en: '3,600 HP · TITAN', it: '3.600 PV · TITANO' },
        gimmickName: { en: 'Colossal Strike', it: 'Colpo Colossale' },
        gimmickShort: {
            en: 'Multi-clear his charged Strike zone for GUARD BREAK!',
            it: 'Doppia linea sulla zona carica per GUARD BREAK!',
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
        seat: 6,
        roman: 'VI',
        spriteKey: 'ferdi',
        nodeId: 'act6_lv30_ferdi',
        portraitId: 'friend_ferdi',
        bannerId: 'ferdi_arcade_banner',
        bossKind: BOSS.FERDI,
        accent: '#c084fc',
        name: { en: 'Ferdi', it: 'Ferdi' },
        title: { en: 'Agent of Glorious Chaos', it: 'Agente del Caos Glorioso' },
        role: { en: 'WILDCARD', it: 'JOLLY CAOTICO' },
        gimmickName: { en: 'Chaos Wheel', it: 'Ruota del Caos' },
        gimmickShort: {
            en: 'Spins Chaos Wheel every tray & swaps AI masks!',
            it: 'Gira la Ruota del Caos a ogni set e cambia maschera IA!',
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
        seat: 7,
        roman: 'VII',
        spriteKey: 'maty',
        nodeId: 'act7_lv35_maty',
        portraitId: 'friend_maty',
        bannerId: 'maty_rush_banner',
        bossKind: BOSS.MATY,
        accent: '#fb7185',
        name: { en: 'Maty', it: 'Maty' },
        title: { en: 'Pocket-Sized Speed Demon', it: 'Demone della Velocità Tascabile' },
        role: { en: 'SPEED MENACE', it: 'MINACCIA VELOCE' },
        gimmickName: { en: 'Sugar Rush', it: 'Turbo Zuccherino' },
        gimmickShort: {
            en: '4-heart Tempo Meter + 8s turn clock. Streak 2+ freezes her!',
            it: 'Barra Ritmo a 4 cuori + timer 8s. Serie 2+ la congela!',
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
    dada: {
        id: 'dada',
        seat: 8,
        roman: 'VIII',
        spriteKey: 'dada',
        nodeId: 'act8_lv40_dada',
        portraitId: 'friend_dada',
        bannerId: 'dada_citadel_banner',
        bossKind: BOSS.DADA,
        accent: '#38f8ff',
        name: { en: 'Dada', it: 'Dada' },
        title: { en: 'Game Master Supreme · System Architect', it: 'Master Supremo · Architetto del Sistema' },
        role: { en: 'FINAL BOSS · 6,000 HP', it: 'BOSS FINALE · 6.000 PV' },
        gimmickName: { en: '[SYSTEM] & ARISE', it: '[SISTEMA] & ALZATEVI' },
        gimmickShort: {
            en: 'Break Iron Seals, obey [SYSTEM] Directives & survive ARISE!',
            it: 'Spezza i Sigilli, segui le Direttive & sopravvivi ad ALZATEVI!',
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
});

export const FRIEND_LIST = Object.freeze([
    FRIENDS.isa,
    FRIENDS.caua,
    FRIENDS.ari,
    FRIENDS.stefano,
    FRIENDS.ico,
    FRIENDS.ferdi,
    FRIENDS.maty,
    FRIENDS.dada,
]);

export const FRIEND_BY_BOSS_KIND = Object.freeze(
    Object.fromEntries(FRIEND_LIST.map((f) => [f.bossKind, f])),
);

export function getFriendNode(friendId) {
    const friend = FRIENDS[friendId] || (friendId === 'cawa' ? FRIENDS.caua : null);
    if (!friend) return null;
    for (let i = 0; i < CHAPTERS.length; i++) {
        const found = getChapterNode(i, friend.nodeId);
        if (found) return found;
    }
    return null;
}

export function getChapterNode(chapterIndex, nodeId) {
    const ch = CHAPTERS[chapterIndex];
    if (!ch) return null;
    return ch.nodes.find((n) => n.id === nodeId) || null;
}

export function getAdventureNodeById(nodeId) {
    if (!nodeId) return null;
    for (let actIndex = 0; actIndex < ADVENTURE_ACTS.length; actIndex++) {
        const act = ADVENTURE_ACTS[actIndex];
        const node = act.nodes.find((n) => n.id === nodeId);
        if (node) return { actIndex, act, node };
    }
    return null;
}

/**
 * Resolve an Adventure node into a concrete WASM EncounterConfig.
 * Monster levels mix `node.baseSeed` with `profile.runSeed` and enable Rust's
 * calibrated procedural generator (`useProcedural: true`, `passTarget/jackpotTarget/maxPlacements = 0`)
 * so every run gets fresh, guaranteed-solvable boards between the 8 real Bosses.
 */
export function resolveMonsterEncounter(node, profile = null) {
    if (!node) return null;
    if (node.type !== 'monster') {
        return {
            ...(node.encounter || {}),
            useProcedural: Boolean(node.useProcedural),
        };
    }
    const baseSeed = ((node.baseSeed ?? node.encounter?.seed ?? ((node.levelNum || 1) * 0x10101)) >>> 0) || 0x10101;
    const runSeed = ((profile?.runSeed ?? 1) >>> 0) || 1;
    const mixed = (baseSeed ^ Math.imul(runSeed, 0x9e3779b1)) >>> 0;
    const seed = mixed || baseSeed;
    return {
        ...(node.encounter || {}),
        seed,
        baseSeed,
        chapter: node.chapter ?? node.encounter?.chapter ?? 1,
        objectiveKind: node.obj ?? node.encounter?.objectiveKind ?? OBJ.SCORE,
        passTarget: 0,
        jackpotTarget: 0,
        maxPlacements: 0,
        bossKind: BOSS.NONE,
        bossHp: 0,
        useProcedural: true,
    };
}

export const HERO_LEVEL_PERKS = Object.freeze([
    { level: 2, effect: { insight: 1 }, label: { en: '+1 Insight', it: '+1 Intuito' } },
    { level: 4, effect: { resolve: 1 }, label: { en: '+1 Resolve', it: '+1 Tenacia' } },
    { level: 6, effect: { focus: 1 }, label: { en: '+1 Focus', it: '+1 Concentrazione' } },
    { level: 8, effect: { maxEnergyMod: 1 }, label: { en: '+1 Max Energy', it: '+1 Energia Max' } },
    { level: 10, effect: { bonusStartEnergy: 1 }, label: { en: '+1 Start Energy', it: '+1 Energia Iniziale' } },
    { level: 13, effect: { insight: 1 }, label: { en: '+1 Insight', it: '+1 Intuito' } },
    { level: 16, effect: { resolve: 1 }, label: { en: '+1 Resolve', it: '+1 Tenacia' } },
    { level: 20, effect: { focus: 1 }, label: { en: '+1 Focus', it: '+1 Concentrazione' } },
    { level: 25, effect: { maxEnergyMod: 1 }, label: { en: '+1 Max Energy', it: '+1 Energia Max' } },
]);

export function xpNeededForLevel(level) {
    const lv = Math.max(1, Math.floor(Number(level) || 1));
    return 100 + (lv - 1) * 40;
}

/**
 * Compute Hero Level & XP bar progress from cumulative XP (campaign + Endless Dungeon).
 */
export function computeHeroProgress(profile) {
    const claimedCount = Array.isArray(profile?.claimedNodeIds) ? profile.claimedNodeIds.length : 0;
    const rawXp = Number(profile?.xp);
    const totalXp = Number.isFinite(rawXp) && rawXp >= 0 ? Math.floor(rawXp) : claimedCount * 85;
    let level = 1;
    let rem = totalXp;
    while (level < 99) {
        const need = xpNeededForLevel(level);
        if (rem < need) break;
        rem -= need;
        level += 1;
    }
    const xpNeeded = xpNeededForLevel(level);
    const pct = Math.min(100, Math.round((rem / Math.max(1, xpNeeded)) * 100));
    const unlockedPerks = HERO_LEVEL_PERKS.filter((pk) => level >= pk.level);
    const nextPerk = HERO_LEVEL_PERKS.find((pk) => level < pk.level) || null;
    return { level, totalXp, xpInLevel: rem, xpNeeded, pct, unlockedPerks, nextPerk };
}

export function computeHeroLevel(profile) {
    if (!profile) return 1;
    return computeHeroProgress(profile).level;
}

export function awardHeroXp(profile, amount) {
    if (!profile) return { gained: 0, leveledUp: false, prevLevel: 1, newLevel: 1, newPerks: [] };
    const before = computeHeroProgress(profile);
    const gained = Math.max(0, Math.round(Number(amount) || 0));
    profile.xp = before.totalXp + gained;
    const after = computeHeroProgress(profile);
    profile.heroLevel = after.level;
    const newPerks = HERO_LEVEL_PERKS.filter((pk) => pk.level > before.level && pk.level <= after.level);
    return {
        gained,
        leveledUp: after.level > before.level,
        prevLevel: before.level,
        newLevel: after.level,
        newPerks,
    };
}

const ENDLESS_OBJS = Object.freeze([OBJ.SCORE, OBJ.LINES, OBJ.STREAK, OBJ.CROSS, OBJ.RELICS]);

export function getEndlessWardenForFloor(floor) {
    const f = Math.max(1, Math.floor(Number(floor) || 1));
    const wardenFloor = Math.ceil(f / 5) * 5;
    const idx = (Math.floor(wardenFloor / 5) - 1) % FRIEND_LIST.length;
    return { wardenFloor, friend: FRIEND_LIST[idx] };
}

/**
 * Build a fresh Endless Dungeon floor node (0-Chip cost, infinite scaling).
 * Every 5th floor spawns an escalating Boss Warden rematch from #01 Isa -> #08 Dada!
 */
export function buildEndlessFloorNode(profile, floorOverride = null) {
    const end = profile?.endless || {};
    const floor = Math.max(1, Math.floor(Number(floorOverride ?? end.floor ?? 1) || 1));
    const runSeed = ((profile?.runSeed ?? 0x51a7c0de) >>> 0) || 1;
    const isWarden = floor % 5 === 0;
    const floorSeed = (Math.imul(floor, 0x9e3779b1) ^ runSeed ^ 0xE1D1E55) >>> 0 || (floor * 997);

    if (isWarden) {
        const { friend } = getEndlessWardenForFloor(floor);
        const baseNode = getFriendNode(friend.id);
        const baseEnc = baseNode?.encounter || {};
        const scale = 1 + Math.min(1.5, Math.floor((floor - 5) / 5) * 0.14);
        const enc = {
            ...baseEnc,
            seed: floorSeed,
            ...(baseEnc.bossHp ? { bossHp: Math.round(baseEnc.bossHp * scale) } : {}),
            ...(baseEnc.passTarget ? { passTarget: Math.round(baseEnc.passTarget * scale) } : {}),
            ...(baseEnc.jackpotTarget && baseEnc.objectiveKind !== OBJ.BOSS_HP
                ? { jackpotTarget: Math.round(baseEnc.jackpotTarget * scale) }
                : {}),
        };
        return {
            id: `endless_f${floor}_${friend.id}`,
            levelNum: floor,
            type: 'boss',
            friendId: friend.id,
            seat: friend.seat,
            isEndless: true,
            isEndlessWarden: true,
            endlessFloor: floor,
            xpReward: 180 + floor * 15,
            name: {
                en: `Floor ${floor} · Warden ${friend.name.en}`,
                it: `Piano ${floor} · Custode ${friend.name.it}`,
            },
            guaranteedRarity: floor >= 10 ? 'unique' : 'rare',
            aiPersonality: baseNode?.aiPersonality,
            aiBeamWidth: baseNode?.aiBeamWidth,
            aiDepth: baseNode?.aiDepth,
            encounter: enc,
        };
    }

    const monIdx = ((floor - 1) * 5 + (runSeed % MONSTER_LIST.length)) % MONSTER_LIST.length;
    const monster = MONSTER_LIST[monIdx] || MONSTER_LIST[0];
    const obj = ENDLESS_OBJS[(floor - 1) % ENDLESS_OBJS.length];
    const chapter = floor <= 3 ? 1 : floor <= 8 ? 2 : 3;
    return {
        id: `endless_f${floor}_${monster.id}`,
        levelNum: floor,
        type: 'monster',
        monsterId: monster.id,
        isEndless: true,
        isEndlessWarden: false,
        endlessFloor: floor,
        useProcedural: true,
        obj,
        chapter,
        baseSeed: floorSeed,
        xpReward: 65 + floor * 12,
        minionRole: { en: `Endless Floor ${floor}`, it: `Piano Infinito ${floor}` },
        name: {
            en: `Floor ${floor} · ${monster.name.en}`,
            it: `Piano ${floor} · ${monster.name.it}`,
        },
        guaranteedRarity: floor % 3 === 0 ? 'rare' : 'magic',
        encounter: {
            seed: floorSeed,
            chapter,
            objectiveKind: obj,
            passTarget: 0,
            jackpotTarget: 0,
            maxPlacements: 0,
        },
    };
}

/**
 * Return `{ actIndex, act, node, levelNum, allCleared }` for the player's exact next
 * uncompleted Adventure level across Acts I–IV so the UI can show one glowing PLAY LV. X CTA.
 */
export function getNextPlayableNode(profile) {
    const cleared = new Set([
        ...(Array.isArray(profile?.claimedNodeIds) ? profile.claimedNodeIds : []),
        ...(Array.isArray(profile?.completedRunNodes) ? profile.completedRunNodes : []),
    ]);
    for (let actIndex = 0; actIndex < ADVENTURE_ACTS.length; actIndex++) {
        const act = ADVENTURE_ACTS[actIndex];
        for (const node of act.nodes) {
            if (!cleared.has(node.id)) {
                return {
                    actIndex,
                    act,
                    node,
                    levelNum: node.levelNum,
                    allCleared: false,
                };
            }
        }
    }
    const lastActIndex = ADVENTURE_ACTS.length - 1;
    const lastAct = ADVENTURE_ACTS[lastActIndex];
    const lastNode = lastAct.nodes[lastAct.nodes.length - 1];
    return {
        actIndex: lastActIndex,
        act: lastAct,
        node: lastNode,
        levelNum: lastNode.levelNum,
        allCleared: true,
    };
}

const ATTR_QUEST_LABELS = Object.freeze({
    insight: { en: '+1 Insight', it: '+1 Intuito' },
    resolve: { en: '+1 Resolve', it: '+1 Tenacia' },
    focus: { en: '+1 Focus', it: '+1 Concentrazione' },
});

function formatNodeQuestReward(node) {
    const partsEn = [];
    const partsIt = [];
    let type = 'loot';

    if (node.type === 'boss') {
        type = 'boss';
        const uniq = node.guaranteedUniqueId ? UNIQUES[node.guaranteedUniqueId] : null;
        if (uniq) {
            partsEn.push(uniq.name.en);
            partsIt.push(uniq.name.it);
        }
        if (node.unlocksSecondSkillSlot) {
            partsEn.push('2nd Skill Slot');
            partsIt.push('2° Slot Abilità');
        }
        if (node.unlocksAtlasCrown) {
            partsEn.push('Atlas Crown');
            partsIt.push('Corona Atlante');
        }
    } else {
        if (node.unlockSkill && SKILLS[node.unlockSkill]) {
            type = 'skill';
            const sk = SKILLS[node.unlockSkill];
            partsEn.push(`Unlock ${sk.name.en}`);
            partsIt.push(`Sblocca ${sk.name.it}`);
        }
        if (node.questReward?.attr && ATTR_QUEST_LABELS[node.questReward.attr]) {
            if (type === 'loot') type = 'attribute';
            const lbl = ATTR_QUEST_LABELS[node.questReward.attr];
            partsEn.push(lbl.en);
            partsIt.push(lbl.it);
        }
        if (node.guaranteedRarity === 'unique') {
            partsEn.push('Unique Gear');
            partsIt.push('Oggetto Unico');
        } else if (node.guaranteedRarity === 'rare' && partsEn.length === 0) {
            partsEn.push('Rare Gear');
            partsIt.push('Oggetto Raro');
        }
        if (node.guaranteedSupport && partsEn.length < 2) {
            partsEn.push('Support Gem');
            partsIt.push('Gemma Supporto');
        }
        if (partsEn.length === 0 && node.questReward?.shards) {
            partsEn.push(`+${node.questReward.shards} Shards`);
            partsIt.push(`+${node.questReward.shards} Frammenti`);
        }
    }

    return {
        type,
        en: partsEn.join(' + ') || 'Hero Loot',
        it: partsIt.join(' + ') || 'Bottino Eroe',
    };
}

/**
 * Return 2–3 crisp, actionable upcoming progression milestones so players always
 * know WHY they are playing the next level.
 */
export function getActiveQuests(profile, maxCount = 3) {
    const cleared = new Set([
        ...(Array.isArray(profile?.claimedNodeIds) ? profile.claimedNodeIds : []),
        ...(Array.isArray(profile?.completedRunNodes) ? profile.completedRunNodes : []),
    ]);
    const quests = [];
    for (const entry of ADVENTURE_LEVELS) {
        const { actIndex, node } = entry;
        if (cleared.has(node.id)) continue;

        let targetEn;
        let targetIt;
        if (node.type === 'boss') {
            const friend = FRIENDS[node.friendId];
            const seatStr = String(node.seat || friend?.seat || '').padStart(2, '0');
            const bossNameEn = friend?.name?.en || node.name.en;
            const bossNameIt = friend?.name?.it || node.name.it;
            targetEn = `Boss #${seatStr} ${bossNameEn}`;
            targetIt = `Boss #${seatStr} ${bossNameIt}`;
        } else {
            const mon = MONSTERS[node.monsterId];
            targetEn = node.name?.en || mon?.name?.en || 'Minion';
            targetIt = node.name?.it || mon?.name?.it || 'Scagnozzo';
        }

        const reward = formatNodeQuestReward(node);
        quests.push({
            id: `quest_${node.id}`,
            nodeId: node.id,
            actIndex,
            levelNum: node.levelNum,
            type: reward.type,
            isCurrent: quests.length === 0,
            completed: false,
            targetName: { en: targetEn, it: targetIt },
            rewardText: { en: reward.en, it: reward.it },
            text: {
                en: `Lv. ${node.levelNum}: Beat ${targetEn} → ${reward.en}`,
                it: `Lv. ${node.levelNum}: Batti ${targetIt} → ${reward.it}`,
            },
        });
        if (quests.length >= maxCount) break;
    }

    if (quests.length === 0) {
        quests.push({
            id: 'quest_mastery_complete',
            nodeId: 'act8_lv40_dada',
            actIndex: 7,
            levelNum: 40,
            type: 'boss',
            isCurrent: true,
            completed: true,
            targetName: { en: 'Endless Dungeon', it: 'Dungeon Infinito' },
            rewardText: { en: 'Push Floors & Level Up', it: 'Scala Piani & Sali di Livello' },
            text: {
                en: 'All 8 Acts Cleared! Push Endless Dungeon & rematch The High Table.',
                it: 'Tutti gli 8 Atti Completati! Scala il Dungeon Infinito e sfida Il Gran Tavolo.',
            },
        });
    }

    return quests;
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

function generateRunSeed() {
    let s = 0;
    try {
        if (typeof globalThis.crypto?.getRandomValues === 'function') {
            const buf = new Uint32Array(1);
            globalThis.crypto.getRandomValues(buf);
            s = buf[0] >>> 0;
        }
    } catch {
        // ignore
    }
    if (!s) {
        s = ((Math.floor(Math.random() * 0xffffffff) ^ Date.now()) >>> 0) || 0x1337c0de;
    }
    return s;
}

export function createNewCampaignProfile(classId = 'croupier', custom = null) {
    const cls = CLASSES[classId] || CLASSES.croupier;
    const spriteId = (custom?.heroSpriteId && HERO_SPRITE_BY_ID[custom.heroSpriteId])
        ? custom.heroSpriteId
        : cls.id;
    const starterSkill = (custom?.starterSkill && SKILLS[custom.starterSkill])
        ? custom.starterSkill
        : cls.starterSkill;
    const cleanName = typeof custom?.heroName === 'string' && custom.heroName.trim()
        ? custom.heroName.trim().slice(0, 18)
        : (HERO_SPRITE_BY_ID[spriteId]?.name?.en || cls.name.en);
    const attrs = {
        insight: Math.max(0, Math.min(3, Number(custom?.attributes?.insight ?? cls.baseStats.insight) || 0)),
        resolve: Math.max(0, Math.min(3, Number(custom?.attributes?.resolve ?? cls.baseStats.resolve) || 0)),
        focus: Math.max(0, Math.min(3, Number(custom?.attributes?.focus ?? cls.baseStats.focus) || 0)),
    };
    const profile = {
        version: 2,
        classId: cls.id,
        heroSpriteId: spriteId,
        heroName: cleanName,
        starterSkill,
        dndRolls: custom?.dndRolls || null,
        heroLevel: 1,
        xp: 0,
        endless: {
            floor: 1,
            bestFloor: 0,
            streak: 0,
            totalClears: 0,
        },
        runSeed: generateRunSeed(),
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
        attributes: attrs,
        ownedSkills: [starterSkill],
        ownedSupports: [],
        loadout: {
            skillA: starterSkill,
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

const VALID_CHAPTER_NODE_IDS = new Set(
    CHAPTERS.flatMap((ch) => ch.nodes.map((n) => n.id)),
);

const LEGACY_CH4_FRIEND_NODE_MAP = Object.freeze({
    isa: 'act1_lv5_isa',
    caua: 'act2_lv10_caua',
    cawa: 'act2_lv10_caua',
    ari: 'act3_lv15_ari',
    stefano: 'act4_lv20_stefano',
    ico: 'act5_lv25_ico',
    ferdi: 'act6_lv30_ferdi',
    maty: 'act7_lv35_maty',
    dada: 'act8_lv40_dada',
    boss: 'act8_lv40_dada',
});

const LEGACY_4ACT_NODE_MAP = Object.freeze({
    act1_lv3_isa: 'act1_lv5_isa',
    act1_lv4_goblin: 'act1_lv3_goblin',
    act1_lv5_caua: 'act2_lv10_caua',
    act2_lv8_ari: 'act3_lv15_ari',
    act2_lv10_stefano: 'act4_lv20_stefano',
    act3_lv13_ico: 'act5_lv25_ico',
    act3_lv15_ferdi: 'act6_lv30_ferdi',
    act4_lv18_maty: 'act7_lv35_maty',
    act4_lv20_dada: 'act8_lv40_dada',
});

function normalizeCampaignNodeId(nodeId) {
    if (typeof nodeId !== 'string' || !nodeId) return null;
    if (VALID_CHAPTER_NODE_IDS.has(nodeId)) return nodeId;
    if (LEGACY_4ACT_NODE_MAP[nodeId]) return LEGACY_4ACT_NODE_MAP[nodeId];
    const lower = nodeId.toLowerCase();
    if (lower.startsWith('ch4_')) {
        for (const [token, mapped] of Object.entries(LEGACY_CH4_FRIEND_NODE_MAP)) {
            if (lower.endsWith(`_${token}`)) return mapped;
        }
        return null;
    }
    // Drop retired pre-adventure ch1/ch2/ch3 node IDs cleanly so pointers never dangle
    if (/^ch[1-3]_/.test(lower)) {
        return null;
    }
    return null;
}

function normalizeNodeIdList(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    const seen = new Set();
    for (const rawId of list) {
        const norm = normalizeCampaignNodeId(rawId);
        if (norm && !seen.has(norm)) {
            seen.add(norm);
            out.push(norm);
        }
    }
    return out;
}

function normalizeGearItem(item) {
    if (!item || typeof item !== 'object') return null;
    if (item.rarity === 'unique' && item.uniqueId && UNIQUES[item.uniqueId]) {
        const u = UNIQUES[item.uniqueId];
        return {
            ...item,
            slot: u.slot,
            name: { ...u.name },
            lines: { en: [...u.lines.en], it: [...u.lines.it] },
            flavor: { ...u.flavor },
            affixes: Array.isArray(item.affixes) ? item.affixes : [],
            corrupted: Boolean(item.corrupted),
            corruptedImplicit: item.corruptedImplicit || null,
        };
    }
    return {
        ...item,
        affixes: Array.isArray(item.affixes) ? item.affixes : [],
        corrupted: Boolean(item.corrupted),
        corruptedImplicit: item.corruptedImplicit || null,
    };
}

function extractItemUidNumber(item) {
    if (!item || typeof item.id !== 'string') return 0;
    const m = /^itm_(\d+)$/.exec(item.id);
    return m ? Number(m[1]) : 0;
}

function normalizeSupportList(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const supId of list) {
        if (SUPPORTS[supId] && !out.includes(supId)) {
            out.push(supId);
            if (out.length >= 2) break;
        }
    }
    return out;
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
        const cls = CLASSES[parsed.classId];
        parsed.heroSpriteId = (parsed.heroSpriteId && HERO_SPRITE_BY_ID[parsed.heroSpriteId])
            ? parsed.heroSpriteId
            : cls.id;
        parsed.heroName = typeof parsed.heroName === 'string' && parsed.heroName.trim()
            ? parsed.heroName.trim().slice(0, 18)
            : (HERO_SPRITE_BY_ID[parsed.heroSpriteId]?.name?.en || cls.name.en);
        const startSk = (parsed.starterSkill && SKILLS[parsed.starterSkill]) ? parsed.starterSkill : cls.starterSkill;
        parsed.starterSkill = startSk;
        // Normalize optional fields and migrate legacy Chapter 4 node IDs / Unique copy safely
        parsed.claimedNodeIds = normalizeNodeIdList(parsed.claimedNodeIds);
        parsed.completedRunNodes = normalizeNodeIdList(parsed.completedRunNodes);
        parsed.currentNodeId = normalizeCampaignNodeId(parsed.currentNodeId);
        parsed.completedChapters = Array.isArray(parsed.completedChapters) ? parsed.completedChapters : [];
        parsed.ownedSkills = Array.isArray(parsed.ownedSkills)
            ? [...new Set(parsed.ownedSkills.filter((id) => Boolean(SKILLS[id])))]
            : [startSk];
        if (!parsed.ownedSkills.includes(startSk)) {
            parsed.ownedSkills.unshift(startSk);
        }
        parsed.ownedSupports = Array.isArray(parsed.ownedSupports)
            ? [...new Set(parsed.ownedSupports.filter((id) => Boolean(SUPPORTS[id])))]
            : [];
        parsed.attributes = {
            insight: Math.max(0, Math.min(MAX_ATTR, Number(parsed.attributes?.insight ?? cls.baseStats.insight) || 0)),
            resolve: Math.max(0, Math.min(MAX_ATTR, Number(parsed.attributes?.resolve ?? cls.baseStats.resolve) || 0)),
            focus: Math.max(0, Math.min(MAX_ATTR, Number(parsed.attributes?.focus ?? cls.baseStats.focus) || 0)),
        };
        parsed.binder = Array.isArray(parsed.binder)
            ? parsed.binder.slice(0, BINDER_CAP).map(normalizeGearItem).filter(Boolean)
            : [];
        const rawEquipped = parsed.equipped || {};
        parsed.equipped = {
            lens: normalizeGearItem(rawEquipped.lens),
            gauntlet: normalizeGearItem(rawEquipped.gauntlet),
            core: normalizeGearItem(rawEquipped.core),
            charm: normalizeGearItem(rawEquipped.charm),
        };
        parsed.currencies = {
            transmute: 0,
            regal: 0,
            exalt: 0,
            chaos: 0,
            loaded_die: 0,
            ...(parsed.currencies || {}),
        };
        parsed.stats = {
            encountersWon: 0,
            jackpots: 0,
            bossesDefeated: 0,
            rivalsBeaten: 0,
            atlasRuns: 0,
            ...(parsed.stats || {}),
        };
        parsed.maxChips = Math.max(1, Number(parsed.maxChips ?? MAX_CHIPS) || MAX_CHIPS);
        parsed.chips = Math.max(0, Math.min(parsed.maxChips, Number(parsed.chips ?? parsed.maxChips) || 0));
        parsed.shards = Math.max(0, Number(parsed.shards ?? 0) || 0);
        const rawLoadout = parsed.loadout || {};
        parsed.loadout = {
            skillA: SKILLS[rawLoadout.skillA] ? rawLoadout.skillA : cls.starterSkill,
            skillASupports: normalizeSupportList(rawLoadout.skillASupports),
            skillB: SKILLS[rawLoadout.skillB] ? rawLoadout.skillB : null,
            skillBSupports: normalizeSupportList(rawLoadout.skillBSupports),
        };
        let maxUid = 0;
        for (const it of parsed.binder) maxUid = Math.max(maxUid, extractItemUidNumber(it));
        for (const slot of GEAR_SLOT_KEYS) maxUid = Math.max(maxUid, extractItemUidNumber(parsed.equipped[slot]));
        parsed.nextItemUid = Math.max(Number(parsed.nextItemUid) || 1, maxUid + 1);
        parsed.runSeed = (Number(parsed.runSeed) >>> 0) || generateRunSeed();
        const rawXp = Number(parsed.xp);
        parsed.xp = Number.isFinite(rawXp) && rawXp >= 0 ? Math.floor(rawXp) : parsed.claimedNodeIds.length * 85;
        const rawEnd = parsed.endless || {};
        parsed.endless = {
            floor: Math.max(1, Math.floor(Number(rawEnd.floor) || 1)),
            bestFloor: Math.max(0, Math.floor(Number(rawEnd.bestFloor) || 0)),
            streak: Math.max(0, Math.floor(Number(rawEnd.streak) || 0)),
            totalClears: Math.max(0, Math.floor(Number(rawEnd.totalClears) || 0)),
        };
        const computedHeroLv = computeHeroLevel(parsed);
        parsed.heroLevel = computedHeroLv;
        // Sync unlocked acts & milestone flags across all 8 Acts
        const maxActIdx = CHAPTERS.length - 1;
        let unlocked = Math.max(0, Math.min(maxActIdx, Number(parsed.unlockedChapter) || 0));
        for (let i = 0; i < CHAPTERS.length; i++) {
            const bossId = CHAPTERS[i].boss?.nodeId;
            if (bossId && parsed.claimedNodeIds.includes(bossId)) {
                if (i + 1 <= maxActIdx) unlocked = Math.max(unlocked, i + 1);
                if (CHAPTERS[i].nodes.some((n) => n.id === bossId && n.unlocksSecondSkillSlot)) {
                    parsed.secondSkillUnlocked = true;
                }
                if (CHAPTERS[i].nodes.some((n) => n.id === bossId && n.unlocksAtlasCrown)) {
                    parsed.atlasCrown = true;
                }
            }
        }
        parsed.unlockedChapter = unlocked;
        parsed.chapterIndex = Math.max(0, Math.min(maxActIdx, Number(parsed.chapterIndex) || 0));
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
    profile.runSeed = generateRunSeed();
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

    const heroProg = computeHeroProgress(profile);
    for (const pk of heroProg.unlockedPerks) {
        applyEffectBundle(acc, pk.effect);
    }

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
        if (!s.skill || !SKILLS[s.skill]) continue;
        const seen = new Set();
        for (const supId of s.sups) {
            if (seen.has(supId)) continue;
            const sup = SUPPORTS[supId];
            if (sup) {
                seen.add(supId);
                used += sup.spirit;
            }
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
    // The hero's chosen starter skill from D&D Character Creation is ALWAYS usable on Turn 1!
    if (profile?.starterSkill && profile.starterSkill === skillId) return true;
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

    const resolveSlot = (skillId, supList, allowUncheckedSkill = false, allowUncheckedSups = false) => {
        const sk = SKILLS[skillId];
        if (!sk) return { wasmId: SKILL.NONE, supFlags: 0 };
        // Block duplicate active skills across slots and enforce ownership + attribute requirements
        if (usedSkillIds.has(skillId)) return { wasmId: SKILL.NONE, supFlags: 0 };
        if (!allowUncheckedSkill) {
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
            if ((flags & sup.wasmFlag) !== 0) continue;
            if (!allowUncheckedSups && profile?.ownedSupports && !profile.ownedSupports.includes(supId)) continue;
            if (!allowUncheckedSups && !sup.compatibleSkills.includes(skillId)) continue;
            if (sup.spirit > remainingSpirit) continue;
            remainingSpirit -= sup.spirit;
            flags |= sup.wasmFlag;
            count++;
        }
        return { wasmId: sk.wasmId, supFlags: flags };
    };

    const skillAId = overrides.skillAId !== undefined ? overrides.skillAId : profile?.loadout?.skillA;
    const skillASups = overrides.skillASupports !== undefined ? overrides.skillASupports : (profile?.loadout?.skillASupports || []);
    const a = resolveSlot(
        skillAId,
        skillASups,
        Boolean(overrides.skillAId),
        Boolean(overrides.skillAId || overrides.skillASupports !== undefined),
    );

    const allowB = Boolean(profile?.secondSkillUnlocked || overrides.skillBId);
    const skillBId = allowB
        ? (overrides.skillBId !== undefined ? overrides.skillBId : profile?.loadout?.skillB)
        : null;
    const skillBSups = allowB
        ? (overrides.skillBSupports !== undefined ? overrides.skillBSupports : (profile?.loadout?.skillBSupports || []))
        : [];
    const b = resolveSlot(
        skillBId,
        skillBSups,
        Boolean(overrides.skillBId),
        Boolean(overrides.skillBId || overrides.skillBSupports !== undefined),
    );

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
    cfg.insight = Math.max(0, Math.min(MAX_ATTR, cfg.insight | 0));
    cfg.resolve = Math.max(0, Math.min(MAX_ATTR, cfg.resolve | 0));
    cfg.focus = Math.max(0, Math.min(MAX_ATTR, cfg.focus | 0));
    cfg.bonusStartEnergy = Math.max(-128, Math.min(127, cfg.bonusStartEnergy | 0));
    cfg.maxEnergyMod = Math.max(-128, Math.min(127, cfg.maxEnergyMod | 0));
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

let fallbackItemUidCounter = 1;

export function createGearItem(
    profile,
    { slot, rarity = 'magic', uniqueId = null, excludeUniqueIds = null, rng = Math.random } = {},
) {
    let uidNum;
    if (profile) {
        uidNum = profile.nextItemUid || 1;
        profile.nextItemUid = uidNum + 1;
    } else {
        uidNum = fallbackItemUidCounter++;
    }
    const uid = `itm_${uidNum}`;

    if (rarity === 'unique') {
        const ownedUniqueIds = new Set([
            ...(profile?.binder || []).filter((i) => i.uniqueId).map((i) => i.uniqueId),
            ...Object.values(profile?.equipped || {}).filter((i) => i && i.uniqueId).map((i) => i.uniqueId),
            ...(excludeUniqueIds ? Array.from(excludeUniqueIds) : []),
        ]);
        let pool;
        if (uniqueId && UNIQUES[uniqueId]) {
            pool = [UNIQUES[uniqueId]];
        } else {
            pool = UNIQUE_LIST.filter((u) => !ownedUniqueIds.has(u.uniqueId));
            if (!pool.length && excludeUniqueIds?.size) {
                pool = UNIQUE_LIST.filter((u) => !excludeUniqueIds.has(u.uniqueId));
            }
        }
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
    const rolledUniqueIds = new Set();
    const effectiveGuaranteedRarity = guaranteedRarity
        || (guaranteedUniqueId && UNIQUES[guaranteedUniqueId] ? 'unique' : null);
    const totalCards = jackpot || wagerCount > 0 || effectiveGuaranteedRarity === 'unique' ? 3 : 2;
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
    }
    if (guaranteedSupport && cards.length < totalCards) {
        const unowned = SUPPORT_LIST.filter((s) => !profile?.ownedSupports?.includes(s.id));
        const chosen = typeof guaranteedSupport === 'string' && SUPPORTS[guaranteedSupport]
            ? (!profile?.ownedSupports?.includes(guaranteedSupport) ? SUPPORTS[guaranteedSupport] : null)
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

    if (effectiveGuaranteedRarity && cards.length < totalCards) {
        const item = createGearItem(profile, {
            rarity: effectiveGuaranteedRarity,
            uniqueId: guaranteedUniqueId || null,
            excludeUniqueIds: rolledUniqueIds,
            rng,
        });
        if (item.uniqueId) rolledUniqueIds.add(item.uniqueId);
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
            const item = createGearItem(profile, {
                rarity,
                excludeUniqueIds: rolledUniqueIds,
                rng,
            });
            if (item.uniqueId) rolledUniqueIds.add(item.uniqueId);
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
    if (!Array.isArray(item.affixes)) {
        item.affixes = [];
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
        if (item.affixes.length < 4) {
            // Regal specifically prefers spatial/verb affixes (edgeBonus, bulkyEnergy, bonusStartEnergy, maxEnergyMod)
            const existingIds = new Set(item.affixes.map((a) => a.id));
            const hasEnergy = item.affixes.some((a) => a.isEnergyGen);
            const prefixCount = item.affixes.filter((a) => a.kind === 'prefix').length;
            const suffixCount = item.affixes.filter((a) => a.kind === 'suffix').length;
            const spatialCandidates = AFFIX_POOL.filter((a) =>
                a.slots.includes(item.slot)
                && !existingIds.has(a.id)
                && !(hasEnergy && a.isEnergyGen)
                && !(a.kind === 'prefix' && prefixCount >= 2)
                && !(a.kind === 'suffix' && suffixCount >= 2)
                && (a.effect?.edgeBonus || a.effect?.bulkyEnergy || a.effect?.bonusStartEnergy || a.effect?.maxEnergyMod),
            );
            let extra = null;
            if (spatialCandidates.length > 0) {
                const picked = pickFrom(spatialCandidates, rng);
                extra = {
                    id: picked.id,
                    kind: picked.kind,
                    isEnergyGen: picked.isEnergyGen,
                    effect: { ...picked.effect },
                    label: { ...picked.label },
                };
            } else {
                extra = pickAffixForItem(item.slot, item.affixes, null, rng);
            }
            if (extra) item.affixes.push(extra);
        }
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
        if (item.affixes.length >= 4) {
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
        const hasEdgeBonus = Boolean(
            item.implicit?.key === 'edgeBonus'
            || item.affixes.some((a) => a.effect?.edgeBonus),
        );
        const corrPool = hasEdgeBonus
            ? CORRUPTION_IMPLICITS.filter((c) => !c.effect?.edgeBonus)
            : CORRUPTION_IMPLICITS;
        const corr = pickFrom(corrPool.length ? corrPool : CORRUPTION_IMPLICITS, rng);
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
    const hazardLo = (state.boss?.hazardLo ?? 0) >>> 0;
    const hazardHi = (state.boss?.hazardHi ?? 0) >>> 0;
    const armorLo = (state.boss?.armorLo ?? 0) >>> 0;
    const armorHi = (state.boss?.armorHi ?? 0) >>> 0;
    const immuneLo = (relicsLo | armorLo) >>> 0;
    const immuneHi = (relicsHi | armorHi) >>> 0;
    const midasImmuneLo = (relicsLo | hazardLo | armorLo) >>> 0;
    const midasImmuneHi = (relicsHi | hazardHi | armorHi) >>> 0;
    const gilded = { lo: state.gildedLo >>> 0, hi: state.gildedHi >>> 0 };

    if (sk.wasmId === SKILL.PIVOT || sk.wasmId === SKILL.EXCHANGE) {
        const slot = typeof cell === 'number' ? cell : (cell.slot ?? -1);
        const mode = typeof cell === 'object' ? (cell.mode ?? 0) : 0;
        if (slot < 0 || slot > 2 || ((state.remainingMask >>> slot) & 1) === 0) {
            return empty;
        }
        let resultPieceId = state.tray[slot];
        if (sk.wasmId === SKILL.PIVOT) {
            const hasSleight = typeof cell === 'object' && cell !== null && 'sleightGlove' in cell
                ? Boolean(cell.sleightGlove)
                : ('sleightGlove' in state ? Boolean(state.sleightGlove) : true);
            if (mode === 3 && hasSleight) {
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
            ? scanGildedEdgeArea(board, relicsLo, relicsHi, gilded, x, y)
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
            ? scanGildedEdgeArea(board, relicsLo, relicsHi, gilded, bx, by)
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
                if (bitIsSet(midasImmuneLo, midasImmuneHi, cx, cy)) {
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
            if (bitIsSet(board.lo, board.hi, ex, ey) && !bitIsSet(midasImmuneLo, midasImmuneHi, ex, ey)) {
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
        const relicsPost = { lo: relicsLo, hi: relicsHi };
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
                if (!bitIsSet(armorLo, armorHi, i, y)) {
                    clearBit(board, i, y);
                }
                clearBit(relicsPost, i, y);
                clearBit(gilded, i, y);
            }
        }
        if (colFull) {
            for (let i = 0; i < 8; i++) {
                if (!bitIsSet(armorLo, armorHi, x, i)) {
                    clearBit(board, x, i);
                }
                clearBit(relicsPost, x, i);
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
                    && !bitIsSet(relicsPost.lo, relicsPost.hi, nx, ny)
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
        nodeMonster: 'Monster',
        nodeMidBoss: 'Mid-Boss',
        nodeActBoss: 'Act Boss',
        nodeDrill: 'Mastery Drill',
        nodeSkillTrial: 'Skill Trial',
        nodeForge: 'Forge / Vault',
        nodeRival: 'VS-AI Rival',
        nodeBoss: 'Act Boss',
        stickyBossBanner: 'Act Boss',
        highTableTitle: 'The High Table',
        adventureTitle: 'Adventure Map',
        playLevelBtn: (n) => `▶ PLAY LV. ${n}`,
        heroLevelLabel: (n) => `Hero Lv. ${n}`,
        questsTitle: 'Active Quests',
        actProgress: (done, total) => `${done}/${total} Cleared`,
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
        nodeMonster: 'Mostro',
        nodeMidBoss: 'Mini-Boss',
        nodeActBoss: 'Boss Atto',
        nodeDrill: 'Prova Maestria',
        nodeSkillTrial: 'Prova Abilità',
        nodeForge: 'Forgia / Caveau',
        nodeRival: 'Rivale VS-IA',
        nodeBoss: 'Boss Atto',
        stickyBossBanner: 'Boss dell’Atto',
        highTableTitle: 'Il Gran Tavolo',
        adventureTitle: 'Mappa Avventura',
        playLevelBtn: (n) => `▶ GIOCA LV. ${n}`,
        heroLevelLabel: (n) => `Eroe Lv. ${n}`,
        questsTitle: 'Missioni Attive',
        actProgress: (done, total) => `${done}/${total} Completati`,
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
