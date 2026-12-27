// Lazy-Loaded Campaign UI & Arcane-Casino Controller for Block Blaster.
// Coordinates Class Select, Adventure World Map, Endless Atlas Browser, Pre-Node Briefing & Wagers,
// Mastery Drill Shrines, 2-Level Skill Trials, Turn-Locked VS-AI Rival HUD, Boss Telegraphs,
// Live Support-Modified Skill Targeting, 3D Loot Card Flip, Coach Ghost Replay, and Character/Forge Modal.

import { drawCampaignMiniBoard } from './renderer.js';
import { PIXEL_PORTRAITS, pixelIcon, pixelPortrait } from './pixel-sprites.js';
// Namespace import lets us feature-detect optional exports (e.g. animated pixelBanner) without hard-import breakage.
import * as pxSprites from './pixel-sprites.js';
import { BATTLE_BGS } from '../assets/pixel/bgs/bgs_manifest.js';
import {
    AI,
    BOSS,
    CampaignBridge,
    EV,
    OBJ,
    OUTCOME,
    SKILL,
    SUP,
} from './campaign-bridge.js';
import {
    MONSTERS, HERO_LEVEL_PERKS, HERO_SPRITES, HERO_SPRITE_BY_ID, FANTASY_HERO_NAMES,
    awardHeroXp, buildEndlessFloorNode, computeHeroLevel, computeHeroProgress,
    getActiveQuests, getEndlessWardenForFloor, getHeroSpriteId, getNextPlayableNode,
    resolveMonsterEncounter, rollDndStatBlock,
    BINDER_CAP,
    CHAPTERS,
    CLASSES,
    CLASS_LIST,
    CRAFTING_CHIPS,
    CRAFTING_CHIP_LIST,
    FRIENDS,
    FRIEND_BY_BOSS_KIND,
    FRIEND_LIST,
    GEAR_SLOTS,
    MASTERY_DRILLS,
    MAX_ATTR,
    RARITIES,
    SKILLS,
    SKILL_BY_WASM_ID,
    SUPPORTS,
    SUPPORT_LIST,
    WAGERS,
    WAGER_LIST,
    applyCraftingChip,
    buildWasmBuildConfig,
    canToggleSupport,
    computeEffectiveStats,
    computeSkillTargetPreview,
    computeSpiritCap,
    computeSpiritUsed,
    createGearItem,
    createNewCampaignProfile,
    ct,
    getFriendNode,
    loadCampaignProfile,
    meetsSkillRequirements,
    resetChapterRun,
    rollLootCards,
    salvageItem,
    saveCampaignProfile,
} from './campaign-data.js';

const QUADRANT_NAMES = ['TL', 'TR', 'BL', 'BR'];
const TRAY_SKILLS = new Set([SKILL.PIVOT, SKILL.EXCHANGE]);

// =========================================================================
// The High Table (Chapter IV) — gimmick label tables matching rust/src/campaign/state.rs 1:1
// =========================================================================
const LANE_NONE = 255;
const FRIEND_RIVAL_KINDS = new Set([BOSS.ISA, BOSS.CAWA, BOSS.STEFANO, BOSS.FERDI, BOSS.MATY]);
const MATY_TIMER_OPTIONS = [8, 15, 0];
const MATY_FREEZE_TRAY_FLAG = 1 << 4; // MATY_FLAG_FREEZE_TRAY
const CAWA_FLAG_GOLD = 1 << 0; // CAWA_GOLD_DONE
const CAWA_FLAG_CRIMSON = 1 << 1; // CAWA_CRIMSON_DONE
const CAWA_FLAG_ZWISCHENZUG = 1 << 2; // CAWA_ZWISCHENZUG (threat 400 -> 650)
const ICO_FLAG_ENRAGED = 1 << 0;
const SPEECH_TOAST_MS = 3200;

function isFriendBossKind(kind) {
    return kind >= BOSS.ISA && kind <= BOSS.MATY;
}

function laneLabel(lane) {
    if (lane >= 0 && lane <= 7) return `R${lane + 1}`;
    if (lane >= 8 && lane <= 15) return `C${lane - 7}`;
    return '—';
}

// Stefano Starr Drop tiers: gm_gauge / gm_pending = k + 1 (1..5) for drop k (0..4).
const STARR_RARITIES = [
    null,
    { cls: 'rare', en: 'RARE', it: 'RARO' },
    { cls: 'super', en: 'SUPER RARE', it: 'SUPER RARO' },
    { cls: 'epic', en: 'EPIC', it: 'EPICO' },
    { cls: 'mythic', en: 'MYTHIC', it: 'MITICO' },
    { cls: 'legendary', en: 'LEGENDARY', it: 'LEGGENDARIO' },
];

// Stefano active modifier: gm_arg 1..9 (stefano_on_tray_start).
const STARR_MODIFIERS = {
    1: { en: 'Coin Shower', it: 'Pioggia di Monete' },
    2: { en: 'Power Cube', it: 'Cubo Energia' },
    3: { en: 'Rico’s Ricochet', it: 'Rimbalzo di Rico' },
    4: { en: 'Gadget Rush', it: 'Corsa Gadget' },
    5: { en: 'El Primo Meteor', it: 'Meteora di El Primo' },
    6: { en: 'Hypercharge', it: 'Ipercarica' },
    7: { en: 'Spike Curveball', it: 'Tiro a Effetto di Spike' },
    8: { en: 'Sandstorm', it: 'Tempesta di Sabbia' },
    9: { en: 'Legendary Jackpot', it: 'Jackpot Leggendario' },
};

// Ferdi Chaos Wheel sectors: gm_arg (current) / gm_pending (next tray), ferdi_sector() 1..6.
const FERDI_SECTORS = {
    1: { en: 'Wildcard', it: 'Jolly', icon: '🃏' },
    2: { en: 'Pot Scramble', it: 'Piatto Mescolato', icon: '🎲' },
    3: { en: 'Lane Flip', it: 'Inversione', icon: '⇅' },
    4: { en: 'Mirror', it: 'Specchio', icon: '⇋' },
    5: { en: 'Confetti', it: 'Coriandoli', icon: '✦' },
    6: { en: 'Nothing!', it: 'Niente!', icon: '∅' },
};

// Ferdi AI masks: boss_ai_profile() personality 0..3 = GREEDY / COMBO / SPACE / RELIC.
const FERDI_MASKS = {
    [AI.GREEDY]: { en: 'Accountant', it: 'Contabile' },
    [AI.COMBO]: { en: 'Combo Goblin', it: 'Goblin delle Combo' },
    [AI.SPACE]: { en: 'Architect', it: 'Architetto' },
    [AI.RELIC]: { en: 'Treasure Gremlin', it: 'Gremlin del Tesoro' },
};

// Dada [SYSTEM DIRECTIVE]: gm_arg 1..5 (dada_issue_directive / dada_directive_satisfied).
const DADA_DIRECTIVES = {
    1: { en: 'CLEAR MARKED LANE', it: 'PULISCI LA LINEA', shortEn: 'LANE', shortIt: 'LINEA' },
    2: { en: 'CLEAR 2+ LINES', it: 'CHIUDI 2+ LINEE', shortEn: '2+ LINES', shortIt: '2+ LINEE' },
    3: { en: 'CROSS-CLEAR', it: 'INCROCIO', shortEn: 'CROSS', shortIt: 'INCROCIO' },
    4: {
        en: 'BREAK DOOM SEALS', it: 'SPEZZA I SIGILLI', shortEn: 'SEALS', shortIt: 'SIGILLI',
        en2: 'PURGE SHADOWS', it2: 'ELIMINA LE OMBRE', shortEn2: 'SHADOWS', shortIt2: 'OMBRE',
    },
    5: { en: 'STREAK ×3', it: 'SERIE ×3', shortEn: 'STREAK×3', shortIt: 'SERIE×3' },
};

function friendForKind(kind) {
    return FRIEND_BY_BOSS_KIND[kind] || null;
}

// Friend #2 is ALWAYS "Caua" in player-facing text; spriteKey ('cawa') is only for pixel lookups.
function friendName(friend, lang) {
    return friend ? loc(friend.name, lang, friend.id) : '';
}

function friendPortrait(friend, size, alt = '') {
    if (!friend) return '';
    const html = typeof pxSprites.pixelFriendPortrait === 'function'
        ? pxSprites.pixelFriendPortrait(friend.spriteKey, { size, alt })
        : '';
    return html || pixelIcon('node_boss', { size: Math.min(size, 28), alt });
}

function friendIcon(friend, kind = 'skill', size = 18) {
    if (!friend || typeof pxSprites.pixelFriendIcon !== 'function') return '';
    return pxSprites.pixelFriendIcon(friend.spriteKey, kind, { size }) || '';
}

function maskToCells(lo, hi) {
    const out = [];
    const l = lo >>> 0;
    const h = hi >>> 0;
    for (let bit = 0; bit < 64; bit++) {
        const set = bit < 32 ? (l >>> bit) & 1 : (h >>> (bit - 32)) & 1;
        if (set) out.push([bit % 8, Math.floor(bit / 8)]);
    }
    return out;
}

const ATTR_META = [
    {
        key: 'insight',
        iconId: 'ui_insight',
        en: 'Insight',
        it: 'Intuito',
        bps: [
            { rank: 2, en: 'Preview 1 next piece', it: 'Anteprima 1 pezzo successivo' },
            { rank: 4, en: 'Preview 2 next pieces', it: 'Anteprima 2 pezzi successivi' },
            { rank: 6, en: 'Full 3-piece next tray', it: 'Intero set successivo (3)' },
        ],
    },
    {
        key: 'resolve',
        iconId: 'ui_resolve',
        en: 'Resolve',
        it: 'Tenacia',
        bps: [
            { rank: 2, en: '1× Fuse Shield / enc', it: '1× Scudo Miccia / inc' },
            { rank: 5, en: '2× Fuse Shield / enc', it: '2× Scudo Miccia / inc' },
            { rank: 6, en: 'Hazard Ward (−1 Relic)', it: 'Egida (−1 Reliquia)' },
        ],
    },
    {
        key: 'focus',
        iconId: 'ui_focus',
        en: 'Focus',
        it: 'Concentrazione',
        bps: [
            { rank: 2, en: 'Start at 3 Energy', it: 'Inizia con 3 Energia' },
            { rank: 4, en: 'Start at 4 Energy', it: 'Inizia con 4 Energia' },
            { rank: 6, en: 'Start at 5 Energy', it: 'Inizia con 5 Energia' },
        ],
    },
];

const UI_TEXT = {
    en: {
        campaignSubtitle: 'Pick your tabletop archetype. Each class unlocks a Turn-1 signature verb.',
        selectClass: 'Deal',
        cancel: 'Cancel',
        close: 'Close',
        characterForge: 'Character & Forge',
        newClass: 'New Class',
        chapterShort: 'Ch.',
        bossGuaranteed: 'Boss Reward',
        startEncounter: 'Deal Cards',
        retreat: 'Retreat',
        retreatConfirm: 'Retreat from this encounter? You will lose 1 Chip.',
        unlockAtInsight: 'Insight',
        potClaimed: 'Pot Claimed!',
        targetBoardPrompt: 'Tap a board cell to cast',
        targetTrayPrompt: 'Tap a tray piece to cast',
        targetHoldPrompt: 'Tap a tray piece to swap with Hold',
        continueMap: 'Back to Map',
        retryNode: 'Retry Node',
        coachTitle: 'Coach Ghost',
        nextStep: 'Next Step',
        nextTrialLevel: 'Start Mastery Level 2',
        lootBonus: 'Loot Rarity Bonus',
        freeSlotBonus: 'FREE BONUS SLOT',
        wagerSelectHint: 'Select up to 2 Wagers',
        wagerSelectHintFree: 'Select up to 2 Wagers (+1 Free Bonus Slot)',
        quickCharm: 'Quick-Swap Charm',
        noneEquipped: 'None equipped',
        emptySlot: 'Empty',
        startDrill: 'Start Drill',
        drillClaimedClean: 'Shrine Mastery Claimed',
        tabGear: 'Gear & Stats',
        tabSkills: 'Skills & Spirit',
        tabForge: 'Roulette Forge',
        forgeEmptyHint: 'Clear encounters or buy a Mystery Card to forge gear.',
        equippedGear: 'Equipped Gear',
        binder: 'Card Binder',
        equipped: 'Equipped',
        claimed: 'Claimed',
        buyChip: 'Buy Craft Chip',
        buyMystery: 'Mystery Card',
        atlasAll: 'All',
        atlasFair: 'Fair (1–45)',
        atlasTough: 'Tough (46–75)',
        atlasBrutal: 'Brutal (76+)',
        atlasLoading: 'Loading calibrated Atlas seeds…',
        atlasEmpty: 'No seeds match this filter.',
        redealUsed: 'Redeal Used',
        movesLeft: 'Moves',
        fuseLabel: 'Fuse',
        fuseShields: 'Shields',
        vaultRelics: 'Vault Relics',
        traysToSpin: 'trays to spin',
        traysToShift: 'trays to shift',
        friendsTabFull: 'HIGH TABLE',
        friendsTabShort: 'BOSSES',
        friendsTable: 'BOSS SELECT',
        challengersTitle: 'THE HIGH TABLE',
        exhibitionToggle: '0-CHIP',
        balancedToggle: 'LV.3 DECK',
        battle: 'Fight',
        defeated: 'Defeated',
        lockedOnMap: 'Locked on map',
        exhibitionBadge: 'Exhibition',
        exhibitionVictory: 'Exhibition Victory',
        exhibitionBust: 'Exhibition bout — no Chips lost.',
        exhibitionNoLoot: 'Exhibition: no loot or map progress.',
        rematch: 'Rematch',
        pickAnotherFriend: 'Pick Another Friend',
        tempoClock: 'Tempo Clock',
        timerStandard: '8s Standard',
        timerAssist: '15s Assist',
        timerOff: 'No Timer',
        targetChaosPrompt: 'Tap a tray piece to Chaos Reroll',
        chaosReroll: 'Chaos Reroll',
        sleightSwap: 'Sleight Swap',
        gimmick: 'Gimmick',
        retreatExhibition: 'Leave this exhibition bout? No Chips are lost.',
    },
    it: {
        campaignSubtitle: 'Scegli il tuo eroe al tavolo. Ogni classe sblocca un potere unico al Turno 1.',
        selectClass: 'Gioca',
        cancel: 'Annulla',
        close: 'Chiudi',
        characterForge: 'Personaggio e Forgia',
        newClass: 'Nuova Classe',
        chapterShort: 'Cap.',
        bossGuaranteed: 'Ricompensa Boss',
        startEncounter: 'Dai le Carte',
        retreat: 'Ritirati',
        retreatConfirm: 'Ritirarti da questo incontro? Perderai 1 Fiche.',
        unlockAtInsight: 'Intuito',
        potClaimed: 'Piatto Preso!',
        targetBoardPrompt: 'Tocca una cella per lanciare',
        targetTrayPrompt: 'Tocca un pezzo del set',
        targetHoldPrompt: 'Tocca un pezzo da scambiare in Riserva',
        continueMap: 'Torna alla Mappa',
        retryNode: 'Riprova Nodo',
        coachTitle: 'Guida Coach',
        nextStep: 'Prossimo Passo',
        nextTrialLevel: 'Avvia Maestria Livello 2',
        lootBonus: 'Bonus Rarità Bottino',
        freeSlotBonus: 'SLOT BONUS GRATIS',
        wagerSelectHint: 'Seleziona fino a 2 Azzardi',
        wagerSelectHintFree: 'Seleziona fino a 2 Azzardi (+1 Slot Bonus Gratis)',
        quickCharm: 'Scambio Rapido Amuleto',
        noneEquipped: 'Nessuno equipaggiato',
        emptySlot: 'Vuota',
        startDrill: 'Avvia Prova',
        drillClaimedClean: 'Maestria Altare Ottenuta',
        tabGear: 'Equip e Stat',
        tabSkills: 'Abilità e Spirito',
        tabForge: 'Forgia Roulette',
        forgeEmptyHint: 'Supera incontri o compra una Carta Misteriosa per forgiare equipaggiamento.',
        equippedGear: 'Equipaggiamento',
        binder: 'Raccoglitore Carte',
        equipped: 'Equipaggiato',
        claimed: 'Preso',
        buyChip: 'Compra Fiche Forgia',
        buyMystery: 'Carta Misteriosa',
        atlasAll: 'Tutti',
        atlasFair: 'Equi (1–45)',
        atlasTough: 'Duri (46–75)',
        atlasBrutal: 'Brutali (76+)',
        atlasLoading: 'Caricamento seed Atlante…',
        atlasEmpty: 'Nessun seed corrisponde al filtro.',
        redealUsed: 'Ridistribuzione usata',
        movesLeft: 'Mosse',
        fuseLabel: 'Miccia',
        fuseShields: 'Scudi',
        vaultRelics: 'Reliquie Caveau',
        traysToSpin: 'set al giro',
        traysToShift: 'set al cambio',
        friendsTabFull: 'THE HIGH TABLE',
        friendsTabShort: 'BOSS',
        friendsTable: 'SFIDA BOSS',
        challengersTitle: 'THE HIGH TABLE',
        exhibitionToggle: '0 FICHE',
        balancedToggle: 'MAZZO LV.3',
        battle: 'Sfida',
        defeated: 'Sconfitto',
        lockedOnMap: 'Bloccato sulla mappa',
        exhibitionBadge: 'Esibizione',
        exhibitionVictory: 'Vittoria in Esibizione',
        exhibitionBust: 'Esibizione — nessuna Fiche persa.',
        exhibitionNoLoot: 'Esibizione: niente bottino né progressi.',
        rematch: 'Rivincita',
        pickAnotherFriend: 'Scegli un altro Amico',
        tempoClock: 'Orologio Ritmo',
        timerStandard: '8s Standard',
        timerAssist: '15s Assistito',
        timerOff: 'Senza Timer',
        targetChaosPrompt: 'Tocca un pezzo per il Tiro del Caos',
        chaosReroll: 'Tiro del Caos',
        sleightSwap: 'Scambio Lesto',
        gimmick: 'Meccanica',
        retreatExhibition: 'Lasciare questa esibizione? Nessuna Fiche persa.',
    },
};

function esc(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function getLang(host) {
    return host?.i18n?.lang === 'it' ? 'it' : 'en';
}

function loc(val, lang = 'en', fallback = '') {
    if (val == null) return fallback;
    if (typeof val === 'string') return val;
    if (typeof val === 'object') return val[lang] ?? val.en ?? val.it ?? fallback;
    return String(val);
}

function fmtMult(multQuarter) {
    return ((multQuarter || 4) / 4).toFixed(2);
}

function rarityClass(rarity) {
    const r = String(rarity || 'normal').toLowerCase();
    if (r === 'unique' || r === 'legendary') return 'unique';
    if (r === 'rare') return 'rare';
    if (r === 'magic') return 'magic';
    return 'normal';
}

function renderPieceSvg(pieces, pieceId, colorIdx, theme, cellPx = 11) {
    const p = pieces?.[pieceId];
    if (!p) return '<span class="camp-muted">—</span>';
    const gap = Math.max(1.5, cellPx * 0.14);
    const w = Math.ceil(p.width * cellPx + (p.width - 1) * gap + 4);
    const h = Math.ceil(p.height * cellPx + (p.height - 1) * gap + 4);
    const fill = theme?.pieceColorsHex?.[(colorIdx || 0) % 6] || '#50DDF8';
    const rects = p.coords
        .map(([x, y]) => {
            const rx = (2 + x * (cellPx + gap)).toFixed(1);
            const ry = (2 + y * (cellPx + gap)).toFixed(1);
            return `<rect x="${rx}" y="${ry}" width="${cellPx}" height="${cellPx}" rx="${Math.max(2, cellPx * 0.2).toFixed(1)}" fill="${fill}" stroke="rgba(0,0,0,0.35)" stroke-width="1"/>`;
        })
        .join('');
    return `<svg class="camp-piece-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${rects}</svg>`;
}

function objectiveLabel(kind, lang) {
    const map = {
        [OBJ.SCORE]: { en: 'Score Target', it: 'Punteggio Obiettivo' },
        [OBJ.LINES]: { en: 'Line Clears', it: 'Linee Completate' },
        [OBJ.STREAK]: { en: 'Max Streak', it: 'Serie Massima' },
        [OBJ.CROSS]: { en: 'Cross Clears', it: 'Incroci' },
        [OBJ.RELICS]: { en: 'Vault Relics', it: 'Reliquie Caveau' },
        [OBJ.ALL_CLEAR]: { en: 'All Clears', it: 'Tavole Pulite' },
        [OBJ.BOSS_HP]: { en: 'Boss HP', it: 'PV Boss' },
        [OBJ.RIVAL_RACE]: { en: 'Rival Score Race', it: 'Sfida Rivale' },
    };
    return loc(map[kind], lang, 'Objective');
}

function nodeIconId(node) {
    switch (node?.type) {
        case 'boss': return 'node_boss';
        case 'rival': return 'node_rival';
        case 'drill': return 'node_drill';
        case 'skill_trial': return 'node_trial';
        case 'forge': return 'node_forge';
        case 'atlas': return 'node_atlas';
        default: return 'node_objective';
    }
}

function nodeIcon(node, size = 28) {
    return pixelIcon(nodeIconId(node), { size });
}

// Animated 2-frame 16-bit diorama banner (candle flicker / roulette spin / mirror glint) with static fallback.
function dioramaBanner(id, alt) {
    const anim = typeof pxSprites.pixelBanner === 'function'
        ? pxSprites.pixelBanner(id, { cls: 'camp-diorama-img camp-diorama-anim', alt })
        : '';
    return anim || pixelPortrait(id, { size: 320, cls: 'camp-diorama-img', alt });
}

// Short, player-facing reason tags for disabled support gems.
const SUPPORT_REASON_TAGS = Object.freeze({
    not_owned: { en: 'Locked', it: 'Bloccata', icon: 'ui_lock' },
    slot_locked: { en: 'Locked', it: 'Bloccata', icon: 'ui_lock' },
    spirit_cap: { en: 'Needs Spirit', it: 'Serve Spirito', icon: 'ui_spirit' },
    incompatible: { en: 'Incompatible', it: 'Incompatibile', icon: '' },
    sockets_full: { en: '2/2 Full', it: '2/2 Pieni', icon: '' },
    no_skill: { en: 'No Skill', it: 'Nessuna Abilità', icon: '' },
    invalid_support: { en: 'Unavailable', it: 'Non disponibile', icon: '' },
});

function bossAssetsForChapter(chapterNum) {
    if (chapterNum === 4) {
        // Chapter IV: animated Dada pixel portrait + Dada's Citadel diorama.
        return { portrait: 'dada', banner: 'dada_citadel_banner', friend: FRIENDS.dada };
    }
    if (chapterNum === 2) {
        return { portrait: 'roulette_queen', banner: 'roulette_queen_banner' };
    }
    if (chapterNum === 3) {
        return { portrait: 'mirror_dealer', banner: 'mirror_dealer_banner' };
    }
    return { portrait: 'pit_boss', banner: 'pit_boss_banner' };
}

function lootCardIcon(card, size = 32) {
    if (!card) return pixelIcon('ui_shard', { size });
    if (card.kind === 'shards') return pixelIcon('ui_shard', { size });
    if (card.kind === 'gear' && card.item?.slot) {
        return pixelIcon(`gear_${card.item.slot}`, { size });
    }
    if (card.kind === 'skill' && card.skillId) {
        return pixelIcon(`skill_${card.skillId}`, { size });
    }
    if (card.kind === 'support' && card.supportId) {
        return pixelIcon(`sup_${card.supportId}`, { size });
    }
    if (card.kind === 'chips') {
        const firstChip = Object.keys(card.chips || {})[0];
        if (firstChip) return pixelIcon(`chip_${firstChip}`, { size });
        return pixelIcon('ui_shard', { size });
    }
    return pixelIcon('ui_star', { size });
}

function nodeTypeLabel(node, lang) {
    switch (node?.type) {
        case 'boss': return ct(lang, 'nodeBoss');
        case 'rival': return ct(lang, 'nodeRival');
        case 'drill': return ct(lang, 'nodeDrill');
        case 'skill_trial': return ct(lang, 'nodeSkillTrial');
        case 'forge': return ct(lang, 'nodeForge');
        case 'atlas': return ct(lang, 'tabAtlas');
        default: return ct(lang, 'nodeObjective');
    }
}

function aiPersonalityInfo(personalityId, lang) {
    const map = {
        [AI.GREEDY]: {
            en: 'Greedy Clearer',
            it: 'Avido di Linee',
            tipEn: 'Chases instant clears; leaves awkward holes.',
            tipIt: 'Cerca linee immediate; lascia buchi scomodi.',
        },
        [AI.COMBO]: {
            en: 'Combo Hoarder',
            it: 'Accumulatore Combo',
            tipEn: 'Prioritizes streaks; vulnerable to pot steals.',
            tipIt: 'Insegue le serie; vulnerabile sul Piatto.',
        },
        [AI.SPACE]: {
            en: 'Space Preserver',
            it: 'Custode Spazio',
            tipEn: 'Keeps a clean board; slower early bursts.',
            tipIt: 'Mantiene spazio; meno esplosivo all’inizio.',
        },
        [AI.RELIC]: {
            en: 'Relic Hunter',
            it: 'Cacciatore Reliquie',
            tipEn: 'Targets Vault Relics & Contested Pots aggressively.',
            tipIt: 'Punta subito a Reliquie e Piatti Contesi.',
        },
        [AI.GAMBIT]: {
            en: 'Grandmaster Gambit',
            it: 'Gambetto da Maestro',
            tipEn: 'Deep 32-beam search; punishes greedy lines.',
            tipIt: 'Ricerca profonda a 32 rami; punisce le mosse avide.',
        },
    };
    const info = map[personalityId] || map[AI.GREEDY];
    return {
        name: lang === 'it' ? info.it : info.en,
        tip: lang === 'it' ? info.tipIt : info.tipEn,
    };
}

function getItemModLines(item, lang) {
    if (!item) return [];
    const out = [];
    if (item.rarity === 'unique' && item.lines) {
        const arr = item.lines[lang] || item.lines.en || [];
        for (const l of arr) out.push(l);
    } else {
        if (item.implicit?.label) out.push(loc(item.implicit.label, lang));
        for (const af of item.affixes || []) {
            if (af.label) out.push(loc(af.label, lang));
        }
    }
    if (item.corruptedImplicit?.label) {
        out.push(loc(item.corruptedImplicit.label, lang));
    }
    return out;
}

export function createCampaignController(host) {
    const bridge = new CampaignBridge(host.core, host.wasmUrl);
    const {
        overlayRoot,
        leftHudEl,
        rightHudEl,
        mobileHudEl,
        mobileBarEl,
        modalRoot,
    } = host.containers;

    const state = {
        active: false,
        view: 'hub', // 'hub' | 'encounter'
        profile: null,
        selectingClass: false,
        hubTab: 'ch1', // 'ch1' | 'ch2' | 'ch3' | 'ch4' | 'atlas'
        atlasEntries: null,
        atlasLoading: false,
        atlasChapterFilter: 'all',
        atlasDiffFilter: 'all',

        activeNode: null,
        activeChapterIndex: 0,
        activeWagerIds: [], // array of WAGER string keys like ['brittle_fuse']
        activeDrillAttr: null,
        activeTrialLevel: 1, // 1 or 2

        player: null,
        rival: null,
        rivalLastMoveCells: null,
        rivalLastMoveAt: 0,
        rivalPulse: false,
        quadrantPulse: false,
        rivalBusy: false,
        encounterResolved: false,

        targeting: null, // { kind: 'skill', slotIndex: 0|1, skillId, supports, targetMode: 'board'|'tray', pivotMode: 0|1|2, hoverCell: null } | { kind: 'hold', targetMode: 'tray' }
        skillPreview: null,

        coach: {
            active: false,
            steps: [],
            stepIdx: 0,
        },

        modal: null,
        modalTab: 'gear', // 'gear' | 'skills' | 'forge'
        charInspectId: null, // selected item id (or 'slot:lens' etc.) in PoE2/D4 paper-doll inspector
        charActiveSkillSlot: 'a', // 'a' | 'b'
        forgeSelectedItemId: null,
        forgeMsg: '',
        salvageConfirmId: null,
        resultLoot: [],
        resultSummary: null,
        creator: null, // D&D character creation draft state

        // The High Table (Chapter IV)
        matyTimerSec: 8, // 8 | 15 | 0 (No Timer)
        exhibitionMode: true, // High Table: 0-CHIP (default ON)
        balancedDeck: true, // High Table: LV.3 DECK (default ON)
        bossSpeech: null, // { text, key, at }
        bossStatus: '',
        dropPopAt: 0, // Stefano Starr Drop reveal pop timestamp
        battleTheme: null,
        combat: {
            heroState: 'idle',
            enemyState: 'idle',
            vfxKind: null,
            vfxKey: 0,
            dmgPop: null,
            prevHpPct: 100,
            timerId: 0,
        },
    };


    let coachBarEl = null;
    let modalKeyHandler = null;
    let bossLiveEl = null;
    let speechTimer = 0;
    let sovereignToastTimer = 0;
    let stageBannerTimer = 0;
    let encounterGen = 0;
    const matyTimer = {
        intervalId: 0,
        remainingMs: 0,
        lastTick: 0,
        lowCued: false,
        visHandler: null,
    };

    function t(key, ...args) {
        const lang = getLang(host);
        const fromUi = UI_TEXT[lang]?.[key] ?? UI_TEXT.en?.[key];
        if (fromUi !== undefined) return typeof fromUi === 'function' ? fromUi(...args) : fromUi;
        return ct(lang, key, ...args);
    }

    function persist() {
        if (state.profile) saveCampaignProfile(state.profile);
    }

    function getChapterByTab(tab) {
        const m = /^ch(\d+)$/.exec(String(tab || ''));
        if (m) {
            const idx = Number(m[1]) - 1;
            if (idx >= 0 && idx < CHAPTERS.length) return CHAPTERS[idx];
        }
        return CHAPTERS[0];
    }

    function chapterIndexForNode(node) {
        if (node?.id) {
            const idx = CHAPTERS.findIndex((c) => c.nodes.some((n) => n.id === node.id));
            if (idx >= 0) return idx;
        }
        return state.activeChapterIndex;
    }

    function isNodeCompleted(nodeId) {
        if (!state.profile || !nodeId) return false;
        return Boolean(state.profile.completedRunNodes?.includes(nodeId));
    }

    function isNodeAvailable(node) {
        return !!node && (state.profile.claimedNodeIds.includes(node.id) ||
            getNextPlayableNode(state.profile).node.id === node.id);
    }

    function markNodeDone(nodeId, claimOneTime = false) {
        if (!state.profile || !nodeId) return;
        if (!state.profile.completedRunNodes.includes(nodeId)) {
            state.profile.completedRunNodes.push(nodeId);
        }
        if (claimOneTime && !state.profile.claimedNodeIds.includes(nodeId)) {
            state.profile.claimedNodeIds.push(nodeId);
        }
    }

    function computeWagerBonusPct(wagerIds) {
        const cls = CLASSES[state.profile?.classId] || CLASSES.croupier;
        let pct = 0;
        for (const wid of wagerIds) {
            pct += WAGERS[wid]?.lootBonusPct || 25;
        }
        if (cls.freeWagerSlots > 0 && wagerIds.length > 0) {
            pct += 15;
        }
        return pct;
    }

    // =========================================================================
    // Board & Rival Mini-Board Sync
    // =========================================================================

    function buildOverlayPayload() {
        const st = state.player;
        if (!st) return null;
        const ov = {
            relicsLo: st.relicsLo | 0,
            relicsHi: st.relicsHi | 0,
            gildedLo: st.gildedLo | 0,
            gildedHi: st.gildedHi | 0,
            hotQuadrant: (st.hotQuadrant >= 0 && st.hotQuadrant <= 3) ? st.hotQuadrant : -1,
            contestedRow: (st.contestedRow >= 0 && st.contestedRow <= 7) ? st.contestedRow : -1,
            contestedCol: (st.contestedCol >= 0 && st.contestedCol <= 7) ? st.contestedCol : -1,
            contestedClaimed: !!st.contestedClaimed,
            // 8-Friend Boss overlay (property names match renderer.js campaignOverlay readers 1:1)
            hazardLo: (st.boss?.hazardLo ?? 0) >>> 0,
            hazardHi: (st.boss?.hazardHi ?? 0) >>> 0,
            armorLo: (st.boss?.armorLo ?? 0) >>> 0,
            armorHi: (st.boss?.armorHi ?? 0) >>> 0,
            bossMarksLo: (st.boss?.marksLo ?? 0) >>> 0,
            bossMarksHi: (st.boss?.marksHi ?? 0) >>> 0,
            laneA: st.boss?.laneA ?? LANE_NONE,
            laneB: st.boss?.laneB ?? LANE_NONE,
            bossKind: st.bossKind | 0,
            bossPhase: st.boss?.phase ?? 0,
            bossFlags: st.boss?.flags ?? 0,
            bossGauge: st.boss?.gauge ?? 0,
            skillPreview: state.targeting?.targetMode === 'tray'
                ? { mode: 'tray', hoveredSlot: state.targeting.hoverSlot ?? -1 }
                : (state.skillPreview || null),
            coachGhost: null,
        };
        if (state.coach.active && state.coach.steps[state.coach.stepIdx]) {
            const step = state.coach.steps[state.coach.stepIdx];
            ov.coachGhost = {
                pieceId: step.pieceId ?? st.tray?.[step.slot] ?? 0,
                colorIdx: step.colorIdx ?? st.trayColors?.[step.slot] ?? 0,
                x: step.x,
                y: step.y,
            };
        }
        return ov;
    }

    function syncBoardView() {
        if (!state.player) return;
        const st = state.player;
        const coachStep = state.coach.active ? state.coach.steps[state.coach.stepIdx] : null;
        host.syncBoard({
            boardLo: st.boardLo,
            boardHi: st.boardHi,
            cellColors: st.cellColors,
            tray: st.tray,
            trayColors: st.trayColors,
            remainingMask: st.remainingMask,
            locked: !!(state.rivalBusy || state.encounterResolved || state.coach.active),
            witnessHighlightSlot: coachStep ? coachStep.slot : -1,
            campaignOverlay: buildOverlayPayload(),
        });
    }

    function drawRivalCanvases() {
        if (!state.rival) return;
        const theme = host.getTheme();
        const snap = {
            ...state.rival,
            lastMoveCells: state.rivalLastMoveCells,
            lastMoveAt: state.rivalLastMoveAt,
        };
        document.querySelectorAll('.camp-rival-canvas').forEach((canvas) => {
            drawCampaignMiniBoard(canvas, snap, theme);
        });
    }

    // =========================================================================
    // D&D Character Creation Tavern (20 Sprites, 4d6 Stat Roller, Trait & Skill)
    // =========================================================================

    function ensureCreatorDraft() {
        if (state.creator) return state.creator;
        const firstHero = HERO_SPRITES[0];
        const rolled = rollDndStatBlock();
        state.creator = {
            spriteId: firstHero.id,
            heroName: FANTASY_HERO_NAMES[Math.floor(Math.random() * FANTASY_HERO_NAMES.length)],
            customNameEdited: false,
            classId: firstHero.recClass || 'croupier',
            starterSkill: firstHero.recSkill || 'pivot',
            rolls: rolled.rolls,
            attributes: { ...rolled.attributes },
            previewPose: 'idle',
            rollAnimKey: 0,
        };
        return state.creator;
    }

    function renderClassSelect() {
        const lang = getLang(host);
        const it = lang === 'it';
        const canCancel = !!state.profile;
        const draft = ensureCreatorDraft();
        const heroDef = HERO_SPRITE_BY_ID[draft.spriteId] || HERO_SPRITES[0];
        const clsDef = CLASSES[draft.classId] || CLASSES.croupier;
        const starterSkills = ['pivot', 'chisel', 'mortar', 'midas', 'detonate', 'exchange'];

        const statDefs = [
            { key: 'insight', dnd: 'INT', name: it ? 'Intuito' : 'Insight', icon: 'ui_insight', hint: it ? 'Anteprima set' : 'Tray preview' },
            { key: 'resolve', dnd: 'CON', name: it ? 'Tenacia' : 'Resolve', icon: 'ui_resolve', hint: it ? 'Scudo miccia' : 'Fuse shield' },
            { key: 'focus',   dnd: 'DEX', name: it ? 'Focus'   : 'Focus',   icon: 'ui_focus',   hint: it ? 'Energia & lanci' : 'Energy & casts' },
        ];

        const SHORT_SPRITE_LABELS = {
            necromancer: 'Necro',
            dragonborn: 'Dragon',
            knight_dark: 'Knight',
            elf_mage: 'Elf',
            artificer: 'Artif',
            alchemist: 'Alch',
            barbarian: 'Barb',
        };
        const spriteGridHtml = HERO_SPRITES.map((h) => {
            const sel = h.id === draft.spriteId;
            const fullName = loc(h.name, lang);
            const shortLbl = SHORT_SPRITE_LABELS[h.id] || fullName.split(' ').slice(-1)[0];
            const ariaLbl = fullName.toLowerCase().split(/\s+/).includes(shortLbl.toLowerCase()) ? fullName : `${shortLbl} — ${fullName}`;
            return `
              <button type="button" class="dnd-sprite-btn ${sel ? 'is-selected' : ''}" data-pick-sprite="${esc(h.id)}"
                style="--hero-accent:${esc(h.accent)};" aria-pressed="${sel ? 'true' : 'false'}"
                aria-label="${esc(ariaLbl)}" title="${esc(fullName)}">
                ${pixelPortrait(h.id, { size: 46, alt: '' })}
                <span>${esc(shortLbl)}</span>
              </button>
            `;
        }).join('');

        const statsHtml = statDefs.map((s, idx) => {
            const r = draft.rolls[s.key];
            const rank = draft.attributes[s.key];
            let droppedMarked = false;
            const dicePips = (r?.dice || [4, 4, 4, 2]).map((d) => {
                if (!droppedMarked && d === r?.dropped) {
                    droppedMarked = true;
                    return `<s class="dnd-die is-drop">${d}</s>`;
                }
                return `<span class="dnd-die">${d}</span>`;
            }).join('');
            return `
              <div class="dnd-stat-card" data-roll-key="${draft.rollAnimKey}">
                <div class="dnd-stat-top">
                  <span class="dnd-stat-tag">${s.dnd}</span>
                  <strong>${pixelIcon(s.icon, { size: 15 })} ${esc(s.name)}</strong>
                </div>
                <div class="dnd-stat-score">
                  <b>${r?.total ?? (10 + rank * 2)}</b>
                  <em>${esc(r?.mod ?? `+${rank}`)}</em>
                </div>
                <div class="dnd-dice-row" aria-label="Rolled dice">${dicePips}</div>
                <div class="dnd-stat-foot">
                  <span class="camp-pill camp-pill-mint camp-mono">RANK ${rank}</span>
                  ${idx < 2 ? `<button type="button" class="dnd-swap-btn" data-swap-stat="${s.key}:${statDefs[idx + 1].key}" aria-label="Swap ${s.name} and ${statDefs[idx + 1].name}" title="Swap">⇄</button>` : ''}
                </div>
              </div>
            `;
        }).join('');

        const traitsHtml = CLASS_LIST.map((c) => {
            const sel = c.id === draft.classId;
            return `
              <button type="button" class="dnd-choice-pill ${sel ? 'is-selected' : ''}" data-pick-trait="${esc(c.id)}" aria-pressed="${sel ? 'true' : 'false'}">
                <strong>${esc(loc(c.verbName, lang))}</strong>
                <small>${esc(loc(c.title, lang))}</small>
              </button>
            `;
        }).join('');

        const skillsHtml = starterSkills.map((sid) => {
            const sk = SKILLS[sid];
            if (!sk) return '';
            const sel = sid === draft.starterSkill;
            return `
              <button type="button" class="dnd-skill-btn ${sel ? 'is-selected' : ''}" data-pick-skill="${esc(sid)}" aria-pressed="${sel ? 'true' : 'false'}">
                <span class="dnd-skill-head">${pixelIcon(`skill_${sid}`, { size: 18 })}<strong>${esc(loc(sk.name, lang))}</strong><em class="camp-mono">${sk.baseCost}⚡</em></span>
                <small>${esc(loc(sk.shortDesc, lang))}</small>
              </button>
            `;
        }).join('');

        overlayRoot.innerHTML = `
          <div class="camp-root dnd-creator">
            <div class="dnd-top-bar">
              <button type="button" id="campBurgerBtn" class="camp-burger-btn" aria-label="Menu">☰</button>
              <div class="dnd-title-group">
                <span class="dnd-eyebrow">⚔ D&D ${it ? 'CREAZIONE PERSONAGGIO' : 'CHARACTER CREATION'}</span>
                <h1>${it ? 'Forgia il Tuo Eroe' : 'Forge Your Hero'}</h1>
              </div>
              ${canCancel ? `<button type="button" class="bb-btn bb-btn-ghost bb-btn-sm" id="campCancelClassSelect">${esc(t('cancel'))}</button>` : ''}
            </div>

            <div class="dnd-sheet-layout">
              <section class="dnd-card dnd-hero-preview" style="--hero-accent:${esc(heroDef.accent)};">
                <button type="button" class="dnd-pedestal" id="dndPoseToggle" aria-label="${it ? 'Anteprima animazione eroe' : 'Preview hero battle stance'}" title="${it ? 'Tocca per animare' : 'Tap to animate'}">
                  ${pxSprites.pixelCombatSprite('hero', draft.spriteId, { state: draft.previewPose, size: 74, alt: loc(heroDef.name, lang) })}
                  <span class="dnd-pedestal-base" aria-hidden="true"></span>
                </button>
                <div class="dnd-identity">
                  <div class="dnd-name-row">
                    <label for="campHeroNameInput" class="camp-sr-only">${it ? 'Nome Eroe' : 'Hero Name'}</label>
                    <input type="text" id="campHeroNameInput" class="dnd-name-input" maxlength="18" value="${esc(draft.heroName)}" placeholder="${it ? 'Nome Eroe…' : 'Hero Name…'}">
                    <button type="button" class="dnd-dice-mini" id="dndRandNameBtn" aria-label="${it ? 'Nome casuale' : 'Random fantasy name'}" title="${it ? 'Nome casuale' : 'Random Name'}">🎲</button>
                  </div>
                  <div class="dnd-hero-meta">
                    <span class="camp-pill camp-pill-gold">${esc(loc(heroDef.name, lang))}</span>
                    <span class="camp-pill camp-pill-magic">${esc(loc(heroDef.archetype, lang))}</span>
                  </div>
                  <p class="dnd-trait-note">${esc(loc(clsDef.verbDesc, lang))}</p>
                </div>
              </section>

              <section class="dnd-card">
                <div class="dnd-sec-head">
                  <strong>1 · ${it ? 'Scegli Sprite (20 Eroi)' : 'Choose Hero Sprite (20)'}</strong>
                  <span class="camp-pill camp-mono">${HERO_SPRITES.findIndex((h) => h.id === draft.spriteId) + 1} / 20</span>
                </div>
                <div class="dnd-sprite-grid">${spriteGridHtml}</div>
              </section>

              <section class="dnd-card">
                <div class="dnd-sec-head">
                  <strong>2 · ${it ? 'Tira Statistiche (4d6)' : 'Roll Ability Scores (4d6)'}</strong>
                  <div class="dnd-roll-actions">
                    <button type="button" class="bb-btn bb-btn-secondary bb-btn-sm" id="dndStandardBtn">${it ? 'Standard' : 'Standard'}</button>
                    <button type="button" class="bb-btn bb-btn-primary bb-btn-sm" id="dndRollStatsBtn">🎲 ${it ? 'TIRA DADI' : 'ROLL DICE'}</button>
                  </div>
                </div>
                <div class="dnd-stat-grid">${statsHtml}</div>
              </section>

              <section class="dnd-card">
                <div class="dnd-sec-head">
                  <strong>3 · ${it ? 'Tratto di Casata & Abilità Iniziale' : 'House Trait & Starter Skill'}</strong>
                </div>
                <div class="dnd-trait-row">${traitsHtml}</div>
                <div class="dnd-skill-grid">${skillsHtml}</div>
              </section>
            </div>

            <button type="button" class="bb-btn bb-btn-primary dnd-embark-btn" id="dndEmbarkBtn">
              ⚔ ${it ? `INIZIA AVVENTURA · ${esc(draft.heroName || loc(heroDef.name, lang))}` : `EMBARK AS ${esc(draft.heroName || loc(heroDef.name, lang))}`}
            </button>
          </div>
        `;

        overlayRoot.querySelector('#campBurgerBtn')?.addEventListener('click', () => host.openMenu?.());
        overlayRoot.querySelector('#campCancelClassSelect')?.addEventListener('click', () => {
            state.selectingClass = false;
            renderHub();
        });
        overlayRoot.querySelector('#dndPoseToggle')?.addEventListener('click', () => {
            const poses = ['idle', 'attack', 'hurt', 'victory'];
            draft.previewPose = poses[(poses.indexOf(draft.previewPose) + 1) % poses.length];
            host.sound?.playPickup?.();
            renderClassSelect();
        });
        const nameInput = overlayRoot.querySelector('#campHeroNameInput');
        nameInput?.addEventListener('input', (e) => {
            draft.heroName = e.target.value;
            draft.customNameEdited = true;
            const btn = overlayRoot.querySelector('#dndEmbarkBtn');
            if (btn) {
                const nm = draft.heroName.trim() || loc(heroDef.name, lang);
                btn.textContent = `⚔ ${it ? `INIZIA AVVENTURA · ${nm}` : `EMBARK AS ${nm}`}`;
            }
        });
        overlayRoot.querySelector('#dndRandNameBtn')?.addEventListener('click', () => {
            const pool = FANTASY_HERO_NAMES.filter((n) => n !== draft.heroName);
            draft.heroName = pool[Math.floor(Math.random() * pool.length)] || 'Kaelen';
            draft.customNameEdited = true;
            host.sound?.playPickup?.();
            renderClassSelect();
        });
        overlayRoot.querySelectorAll('[data-pick-sprite]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const sid = btn.getAttribute('data-pick-sprite');
                const h = HERO_SPRITE_BY_ID[sid];
                if (!h) return;
                draft.spriteId = sid;
                draft.previewPose = 'attack';
                host.sound?.playPickup?.();
                renderClassSelect();
            });
        });
        overlayRoot.querySelector('#dndRollStatsBtn')?.addEventListener('click', () => {
            const rolled = rollDndStatBlock();
            draft.rolls = rolled.rolls;
            draft.attributes = { ...rolled.attributes };
            draft.rollAnimKey = (draft.rollAnimKey || 0) + 1;
            draft.previewPose = 'victory';
            host.sound?.playCardFlip?.('rare');
            renderClassSelect();
        });
        overlayRoot.querySelector('#dndStandardBtn')?.addEventListener('click', () => {
            draft.rolls = {
                insight: { dice: [6, 5, 4, 2], dropped: 2, total: 15, mod: '+2', rank: 2 },
                resolve: { dice: [5, 4, 4, 1], dropped: 1, total: 13, mod: '+1', rank: 1 },
                focus:   { dice: [5, 5, 4, 2], dropped: 2, total: 14, mod: '+2', rank: 2 },
            };
            draft.attributes = { insight: 2, resolve: 1, focus: 2 };
            draft.rollAnimKey = (draft.rollAnimKey || 0) + 1;
            host.sound?.playPickup?.();
            renderClassSelect();
        });
        overlayRoot.querySelectorAll('[data-swap-stat]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const [a, b] = btn.getAttribute('data-swap-stat').split(':');
                const tmpR = draft.rolls[a];
                draft.rolls[a] = draft.rolls[b];
                draft.rolls[b] = tmpR;
                const tmpA = draft.attributes[a];
                draft.attributes[a] = draft.attributes[b];
                draft.attributes[b] = tmpA;
                host.sound?.playPickup?.();
                renderClassSelect();
            });
        });
        overlayRoot.querySelectorAll('[data-pick-trait]').forEach((btn) => {
            btn.addEventListener('click', () => {
                draft.classId = btn.getAttribute('data-pick-trait');
                host.sound?.playPickup?.();
                renderClassSelect();
            });
        });
        overlayRoot.querySelectorAll('[data-pick-skill]').forEach((btn) => {
            btn.addEventListener('click', () => {
                draft.starterSkill = btn.getAttribute('data-pick-skill');
                draft.previewPose = 'attack';
                host.sound?.playPickup?.();
                renderClassSelect();
            });
        });
        overlayRoot.querySelector('#dndEmbarkBtn')?.addEventListener('click', () => {
            state.profile = createNewCampaignProfile(draft.classId, {
                heroSpriteId: draft.spriteId,
                heroName: draft.heroName,
                starterSkill: draft.starterSkill,
                attributes: draft.attributes,
                dndRolls: draft.rolls,
            });
            state.creator = null;
            state.selectingClass = false;
            state.forgeSelectedItemId = null;
            state.charInspectId = null;
            state.salvageConfirmId = null;
            state.hubTab = 'ch1';
            host.sound?.playCardFlip?.('unique');
            renderHub();
        });
    }

    const numerals = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];

    function renderHubTopBar(lang) {
        const p = state.profile;
        const prog = computeHeroProgress(p);
        const heroSpr = getHeroSpriteId(p);
        const pip = p.binder.length || p.shards >= 25 || Object.values(p.currencies || {}).some(n => n > 0);
        return `<div class="adventure-bar">
          <button type="button" id="campBurgerBtn" class="camp-burger-btn" aria-label="Menu">☰</button>
          <b class="hero-lv-badge" title="${esc(p.heroName || 'Hero')} · XP ${prog.xpInLevel}/${prog.xpNeeded}">
            ${pixelPortrait(heroSpr, {size:28})}
            <span class="hero-lv-col">
              <span>LV. ${prog.level}</span>
              <span class="hero-xp-mini" aria-hidden="true"><i style="width:${prog.pct}%"></i></span>
            </span>
          </b>
          <span title="${esc(ct(lang,'chipsLeft',p.chips,p.maxChips))}">${pixelIcon('ui_chip_life',{size:16})} ${p.chips}/${p.maxChips}</span>
          <span title="${esc(ct(lang,'shardsLabel',p.shards))}">${pixelIcon('ui_shard',{size:15})} ${p.shards}</span>
          <button type="button" id="campOpenCharBtn" class="${pip ? 'has-news' : ''}">${lang==='it'?'EROE':'HERO'}</button>
          <button type="button" id="campOpenChallengersBtn" data-open-challengers>${lang==='it'?'BOSS':'BOSSES'}</button>
        </div>`;
    }

    function renderChapterTabs(lang) {
        const claimed = new Set(state.profile?.claimedNodeIds || []);
        return `<div class="act-switch">${[...CHAPTERS, null].map((act, i) => {
            const id = act ? `ch${i + 1}` : 'atlas';
            const locked = act && i > state.profile.unlockedChapter;
            const cleared = act && act.boss?.nodeId && claimed.has(act.boss.nodeId);
            const cls = [
                act ? '' : 'is-endless',
                cleared ? 'is-cleared' : '',
            ].filter(Boolean).join(' ');
            const label = act
                ? `<span aria-hidden="true">${locked ? '🔒' : ''}<span class="act-num">${i + 1}</span><span class="act-roman">${numerals[i]}</span>${cleared ? '<small class="act-chk">✓</small>' : ''}</span>`
                : '<span aria-hidden="true">∞</span>';
            const ariaName = act
                ? `${i + 1} · ${loc(act.name, lang)}`
                : (lang === 'it' ? 'Dungeon Infinito' : 'Endless Dungeon');
            return `<button type="button" class="${cls}" data-hub-tab="${id}" aria-label="${esc(ariaName)}" aria-pressed="${id === state.hubTab}" ${locked ? 'disabled' : ''}>${label}</button>`;
        }).join('')}</div>`;
    }

    function adventureName(n, lang) {
        if (n?.friendId && FRIENDS[n.friendId]) return esc(loc(FRIENDS[n.friendId].name, lang));
        if (n?.name) return esc(loc(n.name, lang));
        return esc(loc((MONSTERS[n?.monsterId] || FRIENDS[n?.friendId])?.name, lang, ''));
    }

    function renderAdventureWorldMap(act, lang) {
        const p = state.profile;
        const it = lang === 'it';
        const { node: globalNext, allCleared } = getNextPlayableNode(p);
        const quest = getActiveQuests(p, 1)[0];
        const rewards = getActiveQuests(null, 40);
        const done = (n) => p.claimedNodeIds.includes(n.id) || isNodeCompleted(n.id);
        const current = (n) => !allCleared && globalNext.id === n.id;
        const points = [[26, 86], [74, 68], [48, 50], [25, 32], [69, 15]];
        const trail = act.nodes.slice(1).map((n, i) => {
            const [x, y] = points[i], [u, v] = points[i + 1];
            const bend = i === 0 || i === 3 ? 26 : -26;
            const d = `M${x} ${y} C${x + bend} ${y},${u - bend} ${v},${u} ${v}`;
            return `<path d="${d}"/><path class="${done(n) ? 'won' : current(n) ? 'live' : 'future'}" d="${d}"/>`;
        }).join('');
        const stones = act.nodes.map((n, i) => {
            const f = FRIENDS[n.friendId];
            const [x, y] = points[i];
            const reward = rewards.find((q) => q.nodeId === n.id);
            const roleTag = f
                ? `♛ ${n.seat === 8 ? (it ? 'FINALE ' : 'FINAL ') : ''}BOSS #0${f.seat}`
                : n.isSubBoss
                    ? `⚔ ${esc(loc(n.minionRole, lang) || (it ? 'MINI-BOSS' : 'SUB-BOSS'))}`
                    : esc(loc(n.minionRole, lang) || loc(reward?.rewardText, lang).split(' + ')[0]);
            const subHint = !f && reward ? esc(loc(reward.rewardText, lang).split(' + ')[0]) : '';
            const stoneCls = [
                'world-stone',
                f ? 'royal' : (n.isSubBoss ? 'subboss' : ''),
                current(n) ? 'here' : '',
            ].filter(Boolean).join(' ');
            return `<button type="button" data-node-id="${n.id}" style="left:${x}%;top:${y}%" class="${stoneCls}" ${done(n) || current(n) ? '' : 'disabled'}>
              ${f ? friendPortrait(f, 54) : pxSprites.pixelMonster(MONSTERS[n.monsterId].spriteKey, { size: 48 })}
              <span><b>LV. ${n.levelNum}</b> ${f ? friendIcon(f, 'skill', 15) : ''}
              <strong>${adventureName(n, lang)}</strong>
              <small>${roleTag}${subHint && !n.isSubBoss ? ` · ${subHint}` : (n.isSubBoss && subHint ? ` · ${subHint}` : '')}</small></span>
              ${current(n) ? `<i>${pixelPortrait(getHeroSpriteId(p), { size: 28 })}</i>` : done(n) ? '<em>✓ ★</em>' : ''}</button>`;
        }).join('');
        const play = allCleared
            ? (it ? 'Gioca Dungeon Infinito ∞' : 'Play Endless Dungeon ∞')
            : globalNext.friendId
                ? `${it ? 'Sfida' : 'Fight'} Boss #0${FRIENDS[globalNext.friendId].seat} · ${adventureName(globalNext, lang)}`
                : `${it ? 'Gioca' : 'Play'} LV. ${globalNext.levelNum} · ${adventureName(globalNext, lang)}`;
        const actTitle = esc(loc(act.name, lang));
        const questShort = quest ? esc(loc(quest.text, lang).replace('Il Gran Tavolo', 'The High Table')) : '';
        return `<div class="camp-world-stage" style="background-image:linear-gradient(#06091b88,transparent 30%,transparent 72%,#06091b99),url('${pxSprites.PIXEL_WORLD_BGS[act.worldKey] || pxSprites.PIXEL_WORLD_BGS.cellar}')">
          <div class="world-sky-pill" title="${questShort}">
            <span class="world-act-tag">${actTitle}</span>
            <span class="world-quest-tag">★ ${questShort}</span>
          </div>
          <div class="world-route">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${trail}</svg>
          ${[12, 36, 58, 76, 90, 48].map((y, i) => `<div class="wall-fx ${act.props[i % 3]}" style="top:${y}%;${i % 2 ? 'right' : 'left'}:1%;animation-delay:-${i * 0.4}s">${pxSprites.pixelWorldProp(act.props[i % 3], { size: 26 })}</div>`).join('')}
          ${stones}</div></div>
          <button type="button" class="bb-btn" id="campQuickPlayBtn">▶ ${play}</button>`;
    }

    function renderEndlessHub(lang) {
        const p = state.profile;
        const it = lang === 'it';
        const prog = computeHeroProgress(p);
        const end = p.endless || { floor: 1, bestFloor: 0, streak: 0, totalClears: 0 };
        const floorNode = buildEndlessFloorNode(p, end.floor);
        const isWarden = !!floorNode.isEndlessWarden;
        const wardenFriend = isWarden ? FRIENDS[floorNode.friendId] : null;
        const mon = !isWarden ? MONSTERS[floorNode.monsterId] : null;
        const { wardenFloor, friend: nextWarden } = getEndlessWardenForFloor(end.floor);
        const streakBonusPct = Math.min(100, (end.streak || 0) * 10);
        const xpEst = Math.round((floorNode.xpReward || 70) * (1 + streakBonusPct / 100));
        const portraitHtml = isWarden && wardenFriend
            ? friendPortrait(wardenFriend, 72, friendName(wardenFriend, lang))
            : pxSprites.pixelMonster(mon?.spriteKey || 'rat', { size: 72 });
        const nextPerkHtml = prog.nextPerk
            ? `<span class="camp-pill camp-pill-gold">${it ? 'Prossimo Bonus' : 'Next Perk'} · LV.${prog.nextPerk.level}: ${esc(loc(prog.nextPerk.label, lang))}</span>`
            : `<span class="camp-pill camp-pill-mint">${it ? 'Tutti i bonus livello sbloccati!' : 'All level perks unlocked!'}</span>`;

        return `
          <div class="endless-hub">
            <section class="endless-hero-card">
              <div class="endless-hero-top">
                <div class="endless-hero-id">
                  ${pixelPortrait(getHeroSpriteId(p), { size: 42 })}
                  <div>
                    <strong>${esc(p.heroName || (it ? 'EROE' : 'HERO'))} · LV. ${prog.level}</strong>
                    <small class="camp-mono">${prog.xpInLevel} / ${prog.xpNeeded} XP</small>
                  </div>
                </div>
                ${nextPerkHtml}
              </div>
              <div class="endless-xp-track" aria-hidden="true"><span style="width:${prog.pct}%"></span></div>
            </section>

            <section class="endless-floor-card ${isWarden ? 'is-warden' : ''}" style="background-image:linear-gradient(#0b1024c4,#0b1024e6),url('${pxSprites.PIXEL_WORLD_BGS.citadel}')">
              <div class="endless-floor-badges">
                <span class="camp-pill ${isWarden ? 'camp-pill-unique' : 'camp-pill-gold'}">∞ ${it ? 'PIANO' : 'FLOOR'} ${end.floor}</span>
                <span class="camp-pill camp-pill-mint">0 ${it ? 'FICHE' : 'CHIPS'}</span>
                <span class="camp-pill camp-pill-magic">+${xpEst} XP</span>
                ${streakBonusPct > 0 ? `<span class="camp-pill camp-pill-gold">🔥 +${streakBonusPct}%</span>` : ''}
              </div>
              <div class="endless-foe">
                <div class="endless-foe-art">${portraitHtml}</div>
                <div class="endless-foe-info">
                  <span class="endless-foe-kicker">${isWarden ? (it ? '♛ CUSTODE BOSS OGNI 5 PIANI' : '♛ 5TH-FLOOR BOSS WARDEN') : (it ? '⚔ ONDATA INFINITA · EXP & BOTTINO' : '⚔ ENDLESS WAVE · FARM XP & GEAR')}</span>
                  <h2>${esc(loc(floorNode.name, lang))}</h2>
                  <p>${esc(isWarden ? loc(wardenFriend?.gimmickShort, lang) : `${objectiveLabel(floorNode.obj ?? OBJ.SCORE, lang)} · ${it ? 'Livella l’Eroe e trova oggetti Rari!' : 'Level up your Hero & farm Rare/Unique gear!'}`)}</p>
                </div>
              </div>
              <div class="endless-stats-row">
                <span>🏆 ${it ? 'Record' : 'Best'}: ${it ? 'Piano' : 'Floor'} ${end.bestFloor || 0}</span>
                <span>♛ ${it ? 'Prossimo Custode' : 'Next Warden'}: ${it ? 'Piano' : 'Floor'} ${wardenFloor} (${esc(friendName(nextWarden, lang))})</span>
              </div>
              <div class="endless-cta-row">
                <button type="button" class="bb-btn bb-btn-primary" id="campEndlessPlayBtn">▶ ${it ? `COMBATTI PIANO ${end.floor}` : `FIGHT FLOOR ${end.floor}`}</button>
                ${end.floor > 1 ? `<button type="button" class="bb-btn bb-btn-ghost bb-btn-sm" id="campEndlessResetBtn">↺ ${it ? 'Piano 1' : 'Floor 1'}</button>` : ''}
              </div>
            </section>

            <details class="camp-atlas-collapse" id="campAtlasCollapse" ${state.atlasDrawerOpen ? 'open' : ''}>
              <summary>🗺 ${it ? 'Seed Curati Atlante (833 sfide)' : 'Curated Atlas Seeds (833 calibrated seeds)'}</summary>
              <div class="camp-atlas-collapse-body">
                ${state.atlasDrawerOpen ? renderAtlasBrowser(lang) : `<p class="camp-muted">${it ? 'Apri per esplorare i seed calibrati dell’Atlante.' : 'Expand to browse calibrated Atlas seeds.'}</p>`}
              </div>
            </details>
          </div>
        `;
    }

    async function ensureAtlasLoaded() {
        if (state.atlasEntries || state.atlasLoading) return;
        state.atlasLoading = true;
        renderHub();
        try {
            const bank = await bridge.loadAtlasSeeds('dist/atlas-seeds.bin');
            state.atlasEntries = Array.isArray(bank?.entries) ? bank.entries : [];
        } catch (err) {
            console.warn('Failed to load Atlas seeds:', err);
            state.atlasEntries = [];
        } finally {
            state.atlasLoading = false;
            if (state.active && state.view === 'hub' && state.hubTab === 'atlas') {
                renderHub();
            }
        }
    }

    function filterAtlasEntries() {
        const all = state.atlasEntries || [];
        const base = all.filter((e) => {
            const ch = e.chapter || 1;
            if (state.atlasChapterFilter !== 'all' && String(ch) !== String(state.atlasChapterFilter)) return false;
            const d = e.difficulty ?? 50;
            if (state.atlasDiffFilter === 'fair' && d > 45) return false;
            if (state.atlasDiffFilter === 'tough' && (d < 46 || d > 75)) return false;
            if (state.atlasDiffFilter === 'brutal' && d < 76) return false;
            return true;
        });
        // Interleave objective buckets so page 1 showcases variety (Score, Lines, Streak, Cross, Relics, All Clear)
        const buckets = new Map();
        for (const e of base) {
            const k = e.obj ?? 0;
            if (!buckets.has(k)) buckets.set(k, []);
            buckets.get(k).push(e);
        }
        const keys = Array.from(buckets.keys()).sort((a, b) => a - b);
        const mixed = [];
        let more = true;
        let idx = 0;
        while (more) {
            more = false;
            for (const k of keys) {
                const arr = buckets.get(k);
                if (idx < arr.length) {
                    mixed.push(arr[idx]);
                    more = true;
                }
            }
            idx++;
        }
        return mixed;
    }

    function atlasCalibratedWagerIds(entry) {
        if (!entry?.wagerHint) return [];
        if (entry.wagerHint === 1) return ['brittle_fuse'];
        if (entry.wagerHint === 2) return ['heavy_freight'];
        if (entry.wagerHint === 3) return ['sealed_relics'];
        return [];
    }

    function renderAtlasBrowser(lang) {
        if (state.atlasLoading) {
            return `<div class="camp-card"><p class="camp-muted">${esc(t('atlasLoading'))}</p></div>`;
        }
        const filtered = filterAtlasEntries();
        const pageSize = 24;
        const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
        const page = Math.max(0, Math.min(totalPages - 1, state.atlasPage || 0));
        state.atlasPage = page;
        const start = page * pageSize;
        const shown = filtered.slice(start, start + pageSize);

        const cards = shown.length === 0
            ? `<div class="camp-card"><p class="camp-muted">${esc(t('atlasEmpty'))}</p></div>`
            : `<div class="camp-atlas-grid">
                ${shown.map((entry, idx) => {
                    const diff = entry.difficulty ?? 50;
                    const delta = entry.skillDelta ?? 0;
                    const diffTone = diff >= 76 ? 'camp-pill-unique' : diff >= 46 ? 'camp-pill-gold' : 'camp-pill-mint';
                    return `
                      <article class="camp-seed-card">
                        <div class="camp-row">
                          <strong class="camp-h3 camp-mono">#${esc(entry.seed >>> 0)}</strong>
                          <span class="camp-pill">${esc(t('chapterShort'))} ${entry.chapter || 1}</span>
                        </div>
                        <p class="camp-muted">${esc(objectiveLabel(entry.obj ?? OBJ.SCORE, lang))}</p>
                        <div class="camp-seed-stats">
                          <span class="camp-pill ${diffTone} camp-mono" title="Difficulty">D ${diff}/100</span>
                          <span class="camp-pill camp-pill-magic camp-mono" title="Skill Expression Delta">Δ ${delta}</span>
                        </div>
                        <button type="button" class="bb-btn bb-btn-primary bb-btn-sm bb-btn-full" data-atlas-idx="${start + idx}">
                          ${esc(t('startEncounter'))}
                        </button>
                      </article>
                    `;
                }).join('')}
              </div>
              <div class="camp-row camp-atlas-pager" style="justify-content:center;margin-top:8px;">
                <button type="button" class="bb-btn bb-btn-secondary bb-btn-sm" id="campAtlasPrev" ${page <= 0 ? 'disabled' : ''}>← Prev</button>
                <span class="camp-pill camp-mono">${page + 1} / ${totalPages}</span>
                <button type="button" class="bb-btn bb-btn-secondary bb-btn-sm" id="campAtlasNext" ${page >= totalPages - 1 ? 'disabled' : ''}>Next →</button>
              </div>`;

        return `
          <div class="camp-card">
            <div class="camp-row">
              <strong class="camp-h3">${esc(ct(lang, 'atlasTitle'))}</strong>
              <span class="camp-pill camp-mono">${filtered.length} seeds</span>
            </div>
            <p class="camp-muted">${lang === 'it' ? 'D = Difficoltà calibrata (1–100) · Δ = Delta di abilità (Esperto − Principiante)' : 'D = Calibrated Difficulty (1–100) · Δ = Skill Expression Delta (Expert − Novice)'}</p>
            <div class="camp-atlas-toolbar">
              <div class="camp-inline" role="group" aria-label="Chapter filter">
                ${['all', '1', '2', '3'].map((v) => `
                  <button type="button" class="bb-btn bb-btn-sm ${state.atlasChapterFilter === v ? 'bb-btn-primary' : 'bb-btn-ghost'}" data-atlas-ch="${v}">
                    ${v === 'all' ? esc(t('atlasAll')) : `${esc(t('chapterShort'))} ${v}`}
                  </button>
                `).join('')}
              </div>
              <div class="camp-inline" role="group" aria-label="Difficulty filter">
                ${[
                    ['all', t('atlasAll')],
                    ['fair', t('atlasFair')],
                    ['tough', t('atlasTough')],
                    ['brutal', t('atlasBrutal')],
                ].map(([v, lbl]) => `
                  <button type="button" class="bb-btn bb-btn-sm ${state.atlasDiffFilter === v ? 'bb-btn-primary' : 'bb-btn-ghost'}" data-atlas-diff="${v}">
                    ${esc(lbl)}
                  </button>
                `).join('')}
              </div>
            </div>
          </div>
          ${cards}
        `;
    }

    function openNewClassModal() {
        const lang = getLang(host);
        state.modal = { type: 'new_class' };
        openModalHtml(`
          <div class="camp-modal-backdrop" id="campModalBackdrop">
            <div class="camp-modal" role="dialog" aria-modal="true" aria-labelledby="campResetClassTitle" style="max-width:440px;">
              <div class="camp-modal-head">
                <h2 class="camp-h2" id="campResetClassTitle">${lang === 'it' ? 'Cambiare Classe?' : 'Start a New Class?'}</h2>
                <button type="button" class="bb-close-x" id="campModalClose" aria-label="${esc(t('close'))}">×</button>
              </div>
              <p class="camp-muted">${lang === 'it'
                ? 'Scegliere una nuova classe azzera equipaggiamento, frammenti e progressi dei capitoli.'
                : 'Selecting a new class resets your equipped gear, shards, binder, and chapter progress.'}</p>
              <div class="camp-row">
                <button type="button" class="bb-btn bb-btn-ghost" id="campNewClassCancel">${esc(t('cancel'))}</button>
                <button type="button" class="bb-btn bb-btn-primary" id="campNewClassConfirm">${esc(t('newClass'))}</button>
              </div>
            </div>
          </div>
        `, (root) => {
            root.querySelector('#campModalClose')?.addEventListener('click', closeModal);
            root.querySelector('#campNewClassCancel')?.addEventListener('click', closeModal);
            root.querySelector('#campModalBackdrop')?.addEventListener('click', (e) => {
                if (e.target.id === 'campModalBackdrop') closeModal();
            });
            root.querySelector('#campNewClassConfirm')?.addEventListener('click', () => {
                closeModal();
                state.selectingClass = true;
                renderHub();
            });
        });
    }

    function renderHub() {
        encounterGen++;
        state.rivalBusy = false;

        stopMatyTimer();
        clearSovereignToast();
        removeBossLiveRegion();
        clearCombatTimer();
        state.battleTheme = null;
        host.setBattleTheme?.(null);
        state.view = 'hub';
        host.setView('hub');
        clearEncounterHud();

        if (!state.profile || state.selectingClass) {
            renderClassSelect();
            return;
        }

        const lang = getLang(host);
        const isAtlas = state.hubTab === 'atlas';
        const chapter = getChapterByTab(state.hubTab);
        state.activeChapterIndex = chapter.index;

        overlayRoot.innerHTML = `
          <div class="camp-root adventure">
            ${renderHubTopBar(lang)}
            ${renderChapterTabs(lang)}
            ${isAtlas ? renderEndlessHub(lang) : renderAdventureWorldMap(chapter, lang)}
          </div>
        `;

        overlayRoot.querySelector('#campBurgerBtn')?.addEventListener('click', () => host.openMenu?.());
        overlayRoot.querySelector('#campOpenCharBtn')?.addEventListener('click', () => openCharacterModal('gear'));
        overlayRoot.querySelectorAll('[data-open-challengers]').forEach((btn) => {
            btn.addEventListener('click', () => openChallengersModal());
        });

        overlayRoot.querySelectorAll('[data-hub-tab]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const tab = btn.getAttribute('data-hub-tab');
                state.hubTab = tab;
                renderHub();
            });
        });

        if (isAtlas) {
            overlayRoot.querySelector('#campEndlessPlayBtn')?.addEventListener('click', () => {
                const floorNode = buildEndlessFloorNode(state.profile);
                openBriefingModal(floorNode);
            });
            overlayRoot.querySelector('#campEndlessResetBtn')?.addEventListener('click', () => {
                if (state.profile?.endless) {
                    state.profile.endless.floor = 1;
                    state.profile.endless.streak = 0;
                    persist();
                    renderHub();
                }
            });
            const atlasDet = overlayRoot.querySelector('#campAtlasCollapse');
            atlasDet?.addEventListener('toggle', () => {
                state.atlasDrawerOpen = !!atlasDet.open;
                if (state.atlasDrawerOpen && !state.atlasEntries) {
                    ensureAtlasLoaded();
                } else if (state.atlasDrawerOpen) {
                    renderHub();
                }
            });
            overlayRoot.querySelectorAll('[data-atlas-ch]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    state.atlasChapterFilter = btn.getAttribute('data-atlas-ch');
                    state.atlasPage = 0;
                    renderHub();
                });
            });
            overlayRoot.querySelectorAll('[data-atlas-diff]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    state.atlasDiffFilter = btn.getAttribute('data-atlas-diff');
                    state.atlasPage = 0;
                    renderHub();
                });
            });
            overlayRoot.querySelector('#campAtlasPrev')?.addEventListener('click', () => {
                state.atlasPage = Math.max(0, (state.atlasPage || 0) - 1);
                renderHub();
            });
            overlayRoot.querySelector('#campAtlasNext')?.addEventListener('click', () => {
                state.atlasPage = (state.atlasPage || 0) + 1;
                renderHub();
            });
            const filtered = filterAtlasEntries();
            overlayRoot.querySelectorAll('[data-atlas-idx]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const entry = filtered[Number(btn.getAttribute('data-atlas-idx'))];
                    if (!entry) return;
                    // Pass 0 targets/moves so Rust generate_procedural_encounter uses its EXACT calibrated targets!
                    const atlasNode = {
                        id: `atlas_${entry.seed >>> 0}`,
                        type: 'atlas',
                        isAtlas: true,
                        useProcedural: true,
                        name: { en: `Atlas Seed #${entry.seed >>> 0}`, it: `Seed Atlante #${entry.seed >>> 0}` },
                        difficulty: entry.difficulty,
                        skillDelta: entry.skillDelta,
                        defaultWagerIds: atlasCalibratedWagerIds(entry),
                        encounter: {
                            seed: entry.seed >>> 0,
                            chapter: entry.chapter || 1,
                            objectiveKind: entry.obj ?? OBJ.SCORE,
                            passTarget: 0,
                            jackpotTarget: 0,
                            maxPlacements: 0,
                            bossKind: BOSS.NONE,
                            bossHp: 0,
                        },
                    };
                    openBriefingModal(atlasNode);
                });
            });
        } else {
            const nodeMap = new Map(chapter.nodes.map((n) => [n.id, n]));
            overlayRoot.querySelectorAll('[data-node-id]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const node = nodeMap.get(btn.getAttribute('data-node-id'));
                    if (!node) return;
                    handleMapNodeClick(node);
                });
            });
            overlayRoot.querySelector('#campQuickPlayBtn').onclick = () => {
                const next = getNextPlayableNode(state.profile);
                if (next.allCleared) overlayRoot.querySelector('[data-hub-tab="atlas"]').click();
                else openBriefingModal(next.node);
            };
        }
    }

    function handleMapNodeClick(node) {
        if (node.type === 'forge') {
            markNodeDone(node.id, true);
            persist();
            renderHub();
            openCharacterModal('forge');
            return;
        }
        if (node.type === 'drill') {
            openDrillPickerModal(node);
            return;
        }
        if (node.type === 'skill_trial') {
            state.activeTrialLevel = 1;
            openBriefingModal(node);
            return;
        }
        openBriefingModal(node);
    }

    // =========================================================================
    // 3. Modals (Briefing & Wager Picker, Drill Shrine, Character/Forge, Result)
    // =========================================================================

    function closeModal() {
        state.modal = null;
        state.salvageConfirmId = null;
        if (modalRoot) {
            modalRoot.innerHTML = '';
            modalRoot.hidden = true;
        }
        if (modalKeyHandler) {
            window.removeEventListener('keydown', modalKeyHandler);
            modalKeyHandler = null;
        }
    }

    function isReducedMotion() {
        return document.documentElement?.dataset?.reducedMotion === 'true' || !!host.getSettings?.()?.reducedMotion;
    }

    // Safe bridge to Astra's renderer juice: triggerCampaignEffect(kind, cells: [x,y][], opts).
    // Optional chaining + try/catch — never throws, never blocks gameplay.
    function fx(kind, cells = [], opts = {}) {
        try {
            host.renderer?.triggerCampaignEffect?.(kind, Array.isArray(cells) ? cells : [], opts || {});
        } catch (err) {
            console.warn('[campaign-ui] triggerCampaignEffect failed:', kind, err);
        }
    }

    // Cells whose bit was set in the previous 64-bit (lo/hi) mask and is cleared now (e.g. cracked relics).
    function maskDiffCells(prevLo, prevHi, nextLo, nextHi) {
        const out = [];
        const lo = ((prevLo | 0) & ~(nextLo | 0)) >>> 0;
        const hi = ((prevHi | 0) & ~(nextHi | 0)) >>> 0;
        for (let bit = 0; bit < 64; bit++) {
            const set = bit < 32 ? (lo >>> bit) & 1 : (hi >>> (bit - 32)) & 1;
            if (set) out.push([bit % 8, Math.floor(bit / 8)]);
        }
        return out;
    }

    // Desktop-only GPU 3D pointer tilt for tarot class cards (skipped on touch & reduced motion).
    function bindTarotTilt(root) {
        const fine = window.matchMedia?.('(hover: hover) and (pointer: fine)')?.matches;
        if (!fine || !root) return;
        root.querySelectorAll('.camp-tarot-card').forEach((card) => {
            let raf = 0;
            const reset = () => {
                if (raf) cancelAnimationFrame(raf);
                raf = 0;
                card.classList.remove('is-tilting');
                card.style.removeProperty('--camp-tilt-x');
                card.style.removeProperty('--camp-tilt-y');
            };
            card.addEventListener('pointermove', (e) => {
                if (isReducedMotion()) return;
                const r = card.getBoundingClientRect();
                if (!r.width || !r.height) return;
                const nx = Math.max(-0.5, Math.min(0.5, (e.clientX - r.left) / r.width - 0.5));
                const ny = Math.max(-0.5, Math.min(0.5, (e.clientY - r.top) / r.height - 0.5));
                if (raf) cancelAnimationFrame(raf);
                raf = requestAnimationFrame(() => {
                    raf = 0;
                    card.classList.add('is-tilting');
                    // Quantised to whole degrees for a chunky, pixel-stepped feel.
                    card.style.setProperty('--camp-tilt-x', `${Math.round(-ny * 12)}deg`);
                    card.style.setProperty('--camp-tilt-y', `${Math.round(nx * 14)}deg`);
                });
            });
            card.addEventListener('pointerleave', reset);
            card.addEventListener('pointercancel', reset);
        });
    }

    function openModalHtml(html, onBind) {
        if (!modalRoot) return;
        const wasOpen = !modalRoot.hidden && !!modalRoot.firstElementChild;
        modalRoot.innerHTML = html;
        modalRoot.hidden = false;
        // Pixel-pop entrance only on first open (tab switches re-render without re-popping).
        if (!wasOpen) modalRoot.querySelector('.camp-modal')?.classList.add('is-entering');
        if (modalKeyHandler) window.removeEventListener('keydown', modalKeyHandler);
        modalKeyHandler = (e) => {
            if (e.key === 'Escape' && state.modal && state.modal.type !== 'result') {
                e.preventDefault();
                closeModal();
            }
        };
        window.addEventListener('keydown', modalKeyHandler);
        onBind?.(modalRoot);
    }

    function getNodeEncounterDef(node) {
        if (!node) return {};
        if (node.type === "monster") return resolveMonsterEncounter(node,state.profile);
        if (node.type === 'skill_trial' && Array.isArray(node.levels)) {
            return node.levels[state.activeTrialLevel === 2 ? 1 : 0] || node.levels[0];
        }
        if (node.type === 'drill' && state.activeDrillAttr && MASTERY_DRILLS[state.activeDrillAttr]) {
            const chNum = (CHAPTERS[chapterIndexForNode(node)]?.chapterNum) || 1;
            return MASTERY_DRILLS[state.activeDrillAttr].makeConfig(chNum, node.drillSeed || 0x10301);
        }
        return node.encounter || {};
    }

    function openBriefingModal(node) {
        state.activeNode = node;
        state.activeWagerIds = Array.isArray(node.defaultWagerIds) ? [...node.defaultWagerIds] : [];
        state.activeDrillAttr = null;
        state.modal = { type: 'briefing', node };
        renderBriefingModal();
    }

    function renderBriefingModal() {
        const lang = getLang(host);
        const node = state.activeNode;
        if (!node) return;
        const enc = getNodeEncounterDef(node);
        const bonusPct = computeWagerBonusPct(state.activeWagerIds);
        const cls = CLASSES[state.profile?.classId] || CLASSES.croupier;
        const hasFreeSlot = cls.freeWagerSlots > 0;

        // Quick-swap Charm list
        const equippedCharm = state.profile?.equipped?.charm || null;
        const binderCharms = (state.profile?.binder || []).filter((it) => it.slot === 'charm');
        const allCharms = [];
        if (equippedCharm) allCharms.push(equippedCharm);
        for (const c of binderCharms) {
            if (!allCharms.some((x) => x.id === c.id)) allCharms.push(c);
        }

        const isTrial = node.type === 'skill_trial';
        const trialSkill = isTrial ? SKILLS[node.trialSkillId] : null;
        const monster = MONSTERS[node.monsterId];
        const title = node.isEndless
            ? loc(node.name, lang)
            : (monster ? `LV. ${node.levelNum} · ${loc(node.name || monster.name, lang)}` : loc(node.name, lang));
        const reward = getActiveQuests(null, 40).find((q) => q.nodeId === node.id);
        const optsOpen = document.querySelector('.camp-brief-opts')?.open;
        const friend = node.friendId ? FRIENDS[node.friendId] : null;
        const isExhibition = !!node.isExhibition;
        const isMaty = (enc.bossKind ?? friend?.bossKind) === BOSS.MATY;
        const friendHtml = friend ? renderFriendBriefing(friend, lang, isMaty) : '';

        const wagerCardsHtml = WAGER_LIST.map((w) => {
            const selIdx = state.activeWagerIds.indexOf(w.id);
            const isSel = selIdx >= 0;
            const disabled = !isSel && state.activeWagerIds.length >= 2;
            const showFree = hasFreeSlot && (selIdx === 0 || (!isSel && state.activeWagerIds.length === 0));
            return `
              <button type="button"
                class="camp-wager-card ${isSel ? 'is-selected' : ''}"
                data-wager-id="${esc(w.id)}"
                aria-pressed="${isSel ? 'true' : 'false'}"
                ${disabled ? 'disabled' : ''}>
                <div class="camp-row camp-wager-head" style="flex-wrap:nowrap;">
                  <strong class="camp-wager-name" style="font-size:0.84rem;display:inline-flex;align-items:center;gap:6px;min-width:0;">
                    ${pixelIcon(`wager_${w.id}`, { size: 20 })}
                    <span>${esc(loc(w.name, lang))}</span>
                  </strong>
                  ${showFree
                    ? `<span class="camp-pill camp-pill-gold camp-wager-bonus" style="flex-shrink:0;white-space:nowrap;">${esc(t('freeSlotBonus'))}</span>`
                    : `<span class="camp-pill camp-mono camp-wager-bonus" style="flex-shrink:0;white-space:nowrap;">+${w.lootBonusPct}%</span>`}
                </div>
                <span class="camp-muted" style="font-size:0.74rem;">${esc(loc(w.desc, lang))}</span>
              </button>
            `;
        }).join('');

        const isBossHp = enc.objectiveKind === OBJ.BOSS_HP;
        const jpLabel = isBossHp
            ? `${esc(ct(lang, 'jackpotTarget'))}: ≤ ${enc.jackpotTarget ?? 24} ${lang === 'it' ? 'mosse' : 'moves'}`
            : `${esc(ct(lang, 'jackpotTarget'))}: ${enc.jackpotTarget ?? 1000}`;
        const targetPillsHtml = node.isEndless
            ? `<span class="camp-pill camp-pill-mint">0 ${lang === 'it' ? 'FICHE' : 'CHIPS'}</span>
               <span class="camp-pill camp-pill-magic">+${node.xpReward || 70} XP</span>`
            : monster ? (state.profile.claimedNodeIds.includes(node.id) ? '' :
            `<span class="camp-pill camp-pill-gold">${esc(loc(reward?.rewardText,lang))}</span>`) : (node.isAtlas && !enc.passTarget)
            ? `<span class="camp-pill camp-pill-gold camp-mono">D ${node.difficulty ?? 50}/100</span>
               <span class="camp-pill camp-pill-magic camp-mono">Δ ${node.skillDelta ?? 0}</span>`
            : `<span class="camp-pill camp-mono">${esc(ct(lang, 'passTarget'))}: ${enc.passTarget ?? 500}</span>
               <span class="camp-pill camp-pill-gold camp-mono">${pixelIcon('ui_star', { size: 14 })} ${jpLabel}</span>
               <span class="camp-pill camp-mono">${esc(t('movesLeft'))}: ${enc.maxPlacements ?? 30}</span>`;

        const wagerHeaderLabel = hasFreeSlot ? t('wagerSelectHintFree') : t('wagerSelectHint');

        openModalHtml(`
          <div class="camp-modal-backdrop" id="campModalBackdrop">
            <div class="camp-modal ${friend ? 'camp-modal-friend' : ''}" role="dialog" aria-modal="true" aria-labelledby="campBriefTitle" ${friend ? `style="--friend-accent:${esc(friend.accent)};"` : ''}>
              <div class="camp-modal-head">
                <div>
                  <span class="camp-inline" style="gap:6px;">
                    <span class="camp-pill camp-pill-gold">${friend ? friendIcon(friend, 'map', 16) || nodeIcon(node, 16) : nodeIcon(node, 16)} ${esc(friend ? loc(friend.role, lang) : nodeTypeLabel(node, lang))}${isTrial ? ` · Lv.${state.activeTrialLevel}/2` : ''}</span>
                    ${isExhibition ? `<span class="camp-pill camp-pill-mint camp-exhibition-badge">${pixelIcon('ui_chip_life', { size: 14 })} ${esc(t('exhibitionBadge'))}${node.balancedDeck ? ' · Lv.3' : ''}</span>` : ''}
                  </span>
                  <h2 class="camp-h2" id="campBriefTitle" style="margin-top:6px;">${esc(title)}</h2>
                  ${enc.label ? `<p class="camp-muted" style="margin-top:3px;">${esc(loc(enc.label, lang))}</p>` : ''}
                </div>
                <button type="button" class="bb-close-x" id="campModalClose" aria-label="${esc(t('close'))}">×</button>
              </div>

              ${monster ? `<div class="monster-intro" style="background-image:linear-gradient(#101025ab,#101025de),url('${pxSprites.PIXEL_WORLD_BGS[CHAPTERS[chapterIndexForNode(node)]?.worldKey || 'cellar']}')">${pxSprites.pixelMonster(monster.spriteKey,{size:68})} <span>${node.minionRole ? `<b style="display:block;color:#ffe487;font-size:0.74rem;margin-bottom:2px;">${node.isSubBoss ? '⚔ ' : ''}${esc(loc(node.minionRole, lang))}</b>` : ''}“${esc(loc(node.taunt || monster.taunt, lang))}”</span></div>` : ''}
              ${friendHtml}
              ${trialSkill ? `
                <div class="camp-tarot-box">
                  <span class="camp-tarot-box-label">${esc(ct(lang, 'trialStep', state.activeTrialLevel))}</span>
                  <strong style="display:inline-flex;align-items:center;gap:6px;">${pixelIcon(`skill_${trialSkill.id}`, { size: 20 })} ${esc(loc(trialSkill.name, lang))}</strong>
                  <p>${esc(loc(trialSkill.desc, lang))}</p>
                </div>
              ` : ''}

              <div class="camp-inline">
                <span class="camp-pill camp-pill-mint">${esc(objectiveLabel(enc.objectiveKind ?? OBJ.SCORE, lang))}</span>
                ${targetPillsHtml}
              </div>

              ${isExhibition?'':`<details class="camp-brief-opts" ${optsOpen?'open':''}><summary>⚙ ${lang==='it'?'Scommesse opzionali (+Bottino)':'Optional Wagers (+Loot)'}</summary>`}
              ${allCharms.length > 0 && !isExhibition ? `
                <label class="bb-field">
                  <span class="bb-sublabel">${esc(t('quickCharm'))}</span>
                  <select class="camp-select" id="campQuickCharmSelect">
                    <option value="">${esc(t('noneEquipped'))}</option>
                    ${allCharms.map((c) => `
                      <option value="${esc(c.id)}" ${equippedCharm && equippedCharm.id === c.id ? 'selected' : ''}>
                        ${esc(loc(c.name, lang))} (${esc(c.rarity)})
                      </option>
                    `).join('')}
                  </select>
                </label>
              ` : ''}

              ${isExhibition ? `
                <p class="camp-muted camp-exhibition-note">${pixelIcon('ui_chip_life', { size: 14 })} ${esc(t('exhibitionBust'))} ${esc(t('exhibitionNoLoot'))}</p>
              ` : `
              <div style="display:flex;flex-direction:column;gap:8px;">
                <div class="camp-row">
                  <span class="bb-label" style="display:inline-flex;align-items:center;gap:6px;">${pixelIcon('ui_wager', { size: 16 })} ${esc(wagerHeaderLabel)}</span>
                  <span class="camp-pill ${bonusPct > 0 ? 'camp-pill-gold' : ''} camp-mono">${esc(t('lootBonus'))}: +${bonusPct}%</span>
                </div>
                <div class="camp-wager-grid">${wagerCardsHtml}</div>
              </div></details>
              `}

              <div class="camp-row camp-modal-foot" style="margin-top:4px;">
                <button type="button" class="bb-btn bb-btn-ghost" id="campBriefCancel">${esc(t('cancel'))}</button>
                <button type="button" class="bb-btn bb-btn-primary" id="campBriefStart">▶ ${lang==='it'?'GIOCA':'PLAY'}</button>
              </div>
            </div>
          </div>
        `, (root) => {
            root.querySelector('#campModalClose')?.addEventListener('click', closeModal);
            root.querySelector('#campBriefCancel')?.addEventListener('click', closeModal);
            root.querySelector('#campModalBackdrop')?.addEventListener('click', (e) => {
                if (e.target.id === 'campModalBackdrop') closeModal();
            });
            root.querySelectorAll('[data-wager-id]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const wid = btn.getAttribute('data-wager-id');
                    const idx = state.activeWagerIds.indexOf(wid);
                    if (idx >= 0) state.activeWagerIds.splice(idx, 1);
                    else if (state.activeWagerIds.length < 2) state.activeWagerIds.push(wid);
                    renderBriefingModal();
                });
            });
            root.querySelector('#campQuickCharmSelect')?.addEventListener('change', (e) => {
                equipCharmQuick(e.target.value);
            });
            root.querySelectorAll('[data-maty-timer]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const sec = Number(btn.getAttribute('data-maty-timer'));
                    state.matyTimerSec = MATY_TIMER_OPTIONS.includes(sec) ? sec : 8;
                    host.sound?.playPickup?.();
                    renderBriefingModal();
                });
            });
            root.querySelector('#campBriefStart')?.addEventListener('click', () => {
                closeModal();
                startEncounter(node);
            });
        });
    }

    function equipCharmQuick(itemId) {
        if (!state.profile) return;
        const eq = state.profile.equipped;
        const binder = state.profile.binder;
        const current = eq.charm;
        if (!itemId) {
            if (current && binder.length < BINDER_CAP) {
                binder.push(current);
                eq.charm = null;
                persist();
            }
            return;
        }
        if (current && current.id === itemId) return;
        const idx = binder.findIndex((x) => x.id === itemId);
        if (idx >= 0) {
            const [picked] = binder.splice(idx, 1);
            if (current) binder.push(current);
            eq.charm = picked;
            persist();
        }
    }

    // =========================================================================
    // 3b. The High Table — Friend Briefing & High Table Exhibition Modal
    // =========================================================================

    function renderFriendBriefing(friend, lang, isMaty) {
        const name = friendName(friend, lang);
        const timerOpts = [
            { sec: 8, label: t('timerStandard') },
            { sec: 15, label: t('timerAssist') },
            { sec: 0, label: t('timerOff') },
        ];
        return `
          <section class="camp-friend-brief" aria-label="${esc(name)}">
            <div class="camp-diorama-banner camp-friend-diorama">
              ${dioramaBanner(friend.bannerId, `${name} · ${loc(friend.title, lang)}`)}
            </div>
            <div class="camp-friend-brief-body">
              <span class="camp-portrait-frame camp-friend-portrait">${friendPortrait(friend, 64, name)}</span>
              <div class="camp-friend-brief-text">
                <span class="camp-friend-title">${esc(name)} · ${esc(loc(friend.title, lang))}</span>
                <blockquote class="camp-friend-quote"><p>“${esc(loc(friend.dialogue?.intro, lang))}”</p></blockquote>
              </div>
            </div>
            <div class="camp-tarot-box camp-friend-gimmick">
              <strong class="camp-friend-gimmick-name">${friendIcon(friend, 'skill', 20)}<span>${esc(loc(friend.gimmickName, lang))}</span></strong>
              <p>${esc(loc(friend.gimmickShort, lang))}</p>
            </div>
            ${isMaty ? `
              <div class="camp-tempo-select" role="group" aria-labelledby="campTempoLabel">
                <span class="bb-label" id="campTempoLabel">⏱ ${esc(t('tempoClock'))}</span>
                <div class="camp-tempo-options">
                  ${timerOpts.map((o) => `
                    <button type="button" class="camp-tempo-btn ${state.matyTimerSec === o.sec ? 'is-active' : ''}" data-maty-timer="${o.sec}" aria-pressed="${state.matyTimerSec === o.sec ? 'true' : 'false'}">${esc(o.label)}</button>
                  `).join('')}
                </div>
              </div>
            ` : ''}
          </section>
        `;
    }

    function openChallengersModal() {
        state.exhibitionMode = true;
        state.modal = { type: 'challengers' };
        renderChallengersModal();
    }

    function renderChallengersModal() {
        const lang = getLang(host);
        const claimed = state.profile?.claimedNodeIds || [];
        const exhibition = !!state.exhibitionMode;
        const balanced = !!state.balancedDeck;

        const cardsHtml = FRIEND_LIST.map((f) => {
            const node = getFriendNode(f.id);
            const name = friendName(f, lang);
            const beaten = claimed.includes(f.nodeId);
            const canBattle = !!node && (exhibition || isNodeAvailable(node));
            return `
              <article class="camp-friend-card ${beaten ? 'is-defeated' : ''}" style="--friend-accent:${esc(f.accent)};">
                <strong class="seat-stripe">#0${f.seat} ${f.seat === 8 ? pixelIcon('ui_crown', { size: 16 }) + (lang === 'it' ? ' FINALE' : ' FINAL') : ''}</strong>
                ${beaten ? `<span class="camp-friend-defeated" title="${esc(t('defeated'))}">${pixelIcon('ui_check', { size: 14 })}<span class="camp-sr-only">${esc(t('defeated'))}</span></span>` : ''}
                <span class="camp-portrait-frame camp-friend-card-portrait">${friendPortrait(f, 68, name)}</span>
                <h3 class="camp-friend-card-name">${esc(name)}</h3>
                <span class="camp-friend-gimmick-line">${friendIcon(f, 'skill', 18)}<span>${esc(loc(f.gimmickName, lang))}</span></span>
                <button type="button" class="bb-btn bb-btn-primary bb-btn-sm bb-btn-full camp-friend-battle" data-battle-friend="${esc(f.id)}"
                  ${canBattle ? `aria-label="${esc(`${t('battle')}: ${name}`)}"` : 'disabled'}>
                  ${canBattle
                    ? `${pixelIcon('ui_play', { size: 14 })} ${esc(t('battle'))}`
                    : `${pixelIcon('ui_lock', { size: 14 })} ${esc(t('lockedOnMap'))}`}
                </button>
              </article>
            `;
        }).join('');

        openModalHtml(`
          <div class="camp-modal-backdrop" id="campModalBackdrop">
            <div class="camp-modal camp-modal-wide camp-challengers-modal" role="dialog" aria-modal="true" aria-labelledby="campChallengersTitle">
              <div class="camp-modal-head">
                <div>
                  <h2 class="camp-h2" id="campChallengersTitle" style="margin-top:6px;">${esc(t('challengersTitle'))}</h2>
                </div>
                <button type="button" class="bb-close-x" id="campModalClose" aria-label="${esc(t('close'))}">×</button>
              </div>
              <div class="camp-challenger-toggles" role="group" aria-label="${esc(t('exhibitionBadge'))}">
                <button type="button" class="camp-toggle-pill ${exhibition ? 'is-on' : ''}" id="campExhibitionToggle" aria-pressed="${exhibition ? 'true' : 'false'}">
                  <span class="camp-toggle-dot" aria-hidden="true"></span>${pixelIcon('ui_chip_life', { size: 16 })}<span>${esc(t('exhibitionToggle'))}</span>
                </button>
                <button type="button" class="camp-toggle-pill ${exhibition && balanced ? 'is-on' : ''}" id="campBalancedToggle" aria-pressed="${exhibition && balanced ? 'true' : 'false'}" ${exhibition ? '' : 'disabled'}>
                  <span class="camp-toggle-dot" aria-hidden="true"></span>${pixelIcon('ui_star', { size: 16 })}<span>${esc(t('balancedToggle'))}</span>
                </button>
              </div>
              <div class="camp-challengers-grid">${cardsHtml}</div>
              <div class="camp-row camp-modal-foot">
                <button type="button" class="bb-btn bb-btn-ghost" id="campChallengersClose">${esc(t('close'))}</button>
              </div>
            </div>
          </div>
        `, (root) => {
            root.querySelector('#campModalClose')?.addEventListener('click', closeModal);
            root.querySelector('#campChallengersClose')?.addEventListener('click', closeModal);
            root.querySelector('#campModalBackdrop')?.addEventListener('click', (e) => {
                if (e.target.id === 'campModalBackdrop') closeModal();
            });
            root.querySelector('#campExhibitionToggle')?.addEventListener('click', () => {
                state.exhibitionMode = !state.exhibitionMode;
                host.sound?.playPickup?.();
                renderChallengersModal();
            });
            root.querySelector('#campBalancedToggle')?.addEventListener('click', () => {
                state.balancedDeck = !state.balancedDeck;
                host.sound?.playPickup?.();
                renderChallengersModal();
            });
            root.querySelectorAll('[data-battle-friend]').forEach((btn) => {
                btn.addEventListener('click', () => launchFriendBattle(btn.getAttribute('data-battle-friend')));
            });
        });
    }

    function launchFriendBattle(friendId) {
        const node = getFriendNode(friendId);
        if (!node) return;
        const exhibition = !!state.exhibitionMode;
        if (!exhibition && !isNodeAvailable(node)) return;
        const launchNode = exhibition
            ? { ...node, isExhibition: true, balancedDeck: !!state.balancedDeck, defaultWagerIds: [] }
            : node;
        if (!exhibition) state.activeChapterIndex = chapterIndexForNode(node);
        host.sound?.playCardFlip?.('rare');
        closeModal();
        openBriefingModal(launchNode);
    }

    // Exhibition "LV.3 DECK": class starter + complementary skill, 1 support each, 4/3/4 attributes.
    // Equipped gear (incl. Signature Uniques) still applies, so players can test their Friend Uniques.
    function buildBalancedDeckConfig() {
        const cls = CLASSES[state.profile?.classId] || CLASSES.croupier;
        const eff = computeEffectiveStats(state.profile);
        const skillA = cls.starterSkill;
        const skillB = skillA === 'mortar' ? 'chisel' : 'mortar';
        return buildWasmBuildConfig(state.profile, {
            skillAId: skillA,
            skillASupports: ['economy'],
            skillBId: skillB,
            skillBSupports: ['echo'],
            insight: Math.max(eff.insight, 4),
            resolve: Math.max(eff.resolve, 3),
            focus: Math.max(eff.focus, 4),
        });
    }

    function openDrillPickerModal(node) {
        state.activeNode = node;
        state.modal = { type: 'drill', node };
        const lang = getLang(host);
        const eff = computeEffectiveStats(state.profile);
        const chNum = (CHAPTERS[chapterIndexForNode(node)]?.chapterNum) || 1;
        const alreadyClaimed = state.profile?.claimedNodeIds?.includes(node.id);

        const cardsHtml = ATTR_META.map((a) => {
            const rank = eff[a.key];
            const nextBp = a.bps.find((b) => b.rank > rank);
            const nextText = nextBp
                ? `${lang === 'it' ? 'Prossimo' : 'Next'} (${nextBp.rank}): ${nextBp[lang]}`
                : (lang === 'it' ? 'Rango Massimo!' : 'Max Rank!');
            const drillDef = MASTERY_DRILLS[a.key];
            const cfg = drillDef.makeConfig(chNum, node.drillSeed || 0x10301);
            const silver = Math.round((cfg.passTarget + cfg.jackpotTarget) * 0.5);

            return `
              <article class="camp-attr-card">
                <div class="camp-row">
                  <strong class="camp-h3" style="display:inline-flex;align-items:center;gap:6px;">${pixelIcon(`ui_${a.key}`, { size: 20 })} ${esc(a[lang])}</strong>
                  <span class="camp-pill camp-pill-mint camp-mono">${rank}/${MAX_ATTR}</span>
                </div>
                <div class="camp-attr-pips" aria-hidden="true">
                  ${[1, 2, 3, 4, 5, 6].map((n) => `<span class="camp-attr-pip ${n <= rank ? 'is-lit' : ''} ${a.bps.some((b) => b.rank === n) ? 'is-bp' : ''}"></span>`).join('')}
                </div>
                <strong style="font-size:0.84rem;">${esc(loc(drillDef.name, lang))}</strong>
                <p class="camp-muted" style="font-size:0.74rem;">${esc(loc(drillDef.desc, lang))}</p>
                <p class="camp-muted" style="font-size:0.72rem;">${esc(nextText)}</p>
                <div class="camp-inline" style="font-size:0.72rem;">
                  <span class="camp-pill camp-mono">${pixelIcon('ui_bronze', { size: 16 })} ${cfg.passTarget}</span>
                  <span class="camp-pill camp-mono">${pixelIcon('ui_silver', { size: 16 })} ${silver}</span>
                  <span class="camp-pill camp-pill-gold camp-mono">${pixelIcon('ui_gold', { size: 16 })} ${cfg.jackpotTarget}</span>
                </div>
                <button type="button" class="bb-btn bb-btn-primary bb-btn-sm bb-btn-full" data-start-drill="${a.key}">
                  ${esc(t('startDrill'))}
                </button>
              </article>
            `;
        }).join('');

        openModalHtml(`
          <div class="camp-modal-backdrop" id="campModalBackdrop">
            <div class="camp-modal camp-modal-wide" role="dialog" aria-modal="true" aria-labelledby="campDrillTitle">
              <div class="camp-modal-head">
                <div>
                  <span class="camp-pill camp-pill-gold">${pixelIcon('node_drill', { size: 16 })} ${esc(ct(lang, 'nodeDrill'))}</span>
                  <h2 class="camp-h2" id="campDrillTitle" style="margin-top:6px;">${esc(loc(node.name, lang))}</h2>
                  <p class="camp-muted" style="margin-top:4px;">${esc(ct(lang, 'drillChooseTitle'))}</p>
                  ${alreadyClaimed ? `<span class="camp-pill camp-pill-mint" style="margin-top:6px;">${pixelIcon('ui_check', { size: 14 })} ${esc(t('drillClaimedClean'))}</span>` : ''}
                </div>
                <button type="button" class="bb-close-x" id="campModalClose" aria-label="${esc(t('close'))}">×</button>
              </div>
              <div class="camp-drill-grid">${cardsHtml}</div>
              <div class="camp-row">
                <button type="button" class="bb-btn bb-btn-ghost" id="campDrillCancel">${esc(t('cancel'))}</button>
              </div>
            </div>
          </div>
        `, (root) => {
            root.querySelector('#campModalClose')?.addEventListener('click', closeModal);
            root.querySelector('#campDrillCancel')?.addEventListener('click', closeModal);
            root.querySelector('#campModalBackdrop')?.addEventListener('click', (e) => {
                if (e.target.id === 'campModalBackdrop') closeModal();
            });
            root.querySelectorAll('[data-start-drill]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    state.activeDrillAttr = btn.getAttribute('data-start-drill');
                    state.activeWagerIds = [];
                    closeModal();
                    startEncounter(node);
                });
            });
        });
    }

    // =========================================================================
    // 4. Character, Gear, Skills/Spirit & Roulette Forge Modal
    // =========================================================================

    function openCharacterModal(tab = 'gear') {
        state.modalTab = tab;
        state.forgeMsg = '';
        state.salvageConfirmId = null;
        state.charInspectSlot = null;
        state.modal = { type: 'character' };
        renderCharacterModal();
    }

    function renderGearTab(lang) {
        const it = lang === 'it';
        const p = state.profile;
        const eff = computeEffectiveStats(p);
        const eq = p.equipped || {};
        const binder = p.binder || [];
        const cls = CLASSES[p.classId] || CLASSES.croupier;
        const heroSpr = getHeroSpriteId(p);
        const heroProg = computeHeroProgress(p);
        const spiritUsed = computeSpiritUsed(p);
        const spiritCap = computeSpiritCap(p);

        // Resolve which item or slot is currently inspected in the PoE 2 tooltip card
        let inspectItem = null;
        let inspectSource = null; // 'equipped' | 'stash' | 'empty_slot'
        let inspectSlotKey = null;

        if (state.charInspectId) {
            const eqEntry = Object.entries(eq).find(([, item]) => item && item.id === state.charInspectId);
            if (eqEntry) {
                inspectSlotKey = eqEntry[0];
                inspectItem = eqEntry[1];
                inspectSource = 'equipped';
            } else {
                const st = binder.find((item) => item.id === state.charInspectId);
                if (st) {
                    inspectItem = st;
                    inspectSlotKey = st.slot;
                    inspectSource = 'stash';
                }
            }
        }
        if (!inspectItem && state.charInspectSlot) {
            inspectSlotKey = state.charInspectSlot;
            if (eq[inspectSlotKey]) {
                inspectItem = eq[inspectSlotKey];
                inspectSource = 'equipped';
            } else {
                inspectSource = 'empty_slot';
            }
        }
        if (!inspectItem && inspectSource !== 'empty_slot') {
            const firstEq = ['lens', 'gauntlet', 'core', 'charm'].find((sk) => !!eq[sk]);
            if (firstEq) {
                inspectSlotKey = firstEq;
                inspectItem = eq[firstEq];
                inspectSource = 'equipped';
                state.charInspectId = inspectItem.id;
            } else if (binder.length > 0) {
                inspectItem = binder[0];
                inspectSlotKey = inspectItem.slot;
                inspectSource = 'stash';
                state.charInspectId = inspectItem.id;
            }
        }

        const renderPaperSlot = (sk) => {
            const slotDef = GEAR_SLOTS[sk];
            const item = eq[sk];
            const rc = item ? rarityClass(item.rarity) : 'empty';
            const isSel = (inspectSource === 'equipped' && inspectSlotKey === sk)
                || (inspectSource === 'empty_slot' && inspectSlotKey === sk);
            const label = loc(slotDef?.name, lang, sk);
            return `
              <button type="button"
                class="arpg-slot camp-rarity-${rc} ${isSel ? 'is-selected' : ''} ${item ? 'is-filled' : 'is-empty'}"
                data-inspect-slot="${esc(sk)}"
                aria-pressed="${isSel ? 'true' : 'false'}"
                aria-label="${esc(`${label}${item ? `: ${loc(item.name, lang)}` : ` (${t('noneEquipped')})`}`)}">
                <span class="arpg-slot-ico">${pixelIcon(`gear_${sk}`, { size: 28 })}</span>
                <span class="arpg-slot-tag">${esc(label)}</span>
                ${item?.corrupted ? `<span class="arpg-corrupt-dot" aria-hidden="true">✦</span>` : ''}
              </button>
            `;
        };

        // Compact Diablo 4 / PoE 2 stat medallions
        const statStripHtml = `
          <div class="arpg-stat-strip">
            ${ATTR_META.map((a) => {
                const rank = eff[a.key];
                const tip = a.bps.map((b) => `${b.rank}: ${b[lang]}`).join(' · ');
                return `
                  <div class="arpg-stat-pill" title="${esc(`${a[lang]} ${rank}/${MAX_ATTR} — ${tip}`)}">
                    ${pixelIcon(`ui_${a.key}`, { size: 16 })}
                    <span class="arpg-stat-abbr">${esc(a.key.slice(0, 3).toUpperCase())}</span>
                    <strong class="camp-mono">${rank}</strong>
                  </div>
                `;
            }).join('')}
            <div class="arpg-stat-pill is-spirit" title="${esc(ct(lang, 'spiritLabel', spiritUsed, spiritCap))}">
              ${pixelIcon('ui_spirit', { size: 16 })}
              <span class="arpg-stat-abbr">SP</span>
              <strong class="camp-mono">${spiritUsed}/${spiritCap}</strong>
            </div>
          </div>
        `;

        // Single focused PoE 2 Gilded Item Inspector card
        let inspectorHtml = '';
        if (inspectItem) {
            const rc = rarityClass(inspectItem.rarity);
            const slotName = loc(GEAR_SLOTS[inspectItem.slot]?.name, lang, inspectItem.slot);
            const lines = getItemModLines(inspectItem, lang);
            const confirming = state.salvageConfirmId === inspectItem.id;
            const salvageYield = RARITIES[inspectItem.rarity]?.salvageShards ?? 10;
            const salvageLabel = confirming
                ? (it ? `Conferma? (+${salvageYield})` : `Confirm? (+${salvageYield})`)
                : `${ct(lang, 'salvageBtn')} (+${salvageYield})`;
            const binderFull = binder.length >= BINDER_CAP;
            inspectorHtml = `
              <section class="arpg-inspector camp-rarity-${rc}" aria-live="polite">
                <div class="arpg-inspector-head">
                  <span class="arpg-inspector-ico">${pixelIcon(`gear_${inspectItem.slot}`, { size: 24 })}</span>
                  <div class="arpg-inspector-title">
                    <strong>${esc(loc(inspectItem.name, lang))}</strong>
                    <span class="arpg-inspector-sub">
                      ${esc(slotName)} · <em class="camp-tag-${rc}">${esc(inspectItem.rarity)}</em>
                      ${inspectSource === 'equipped' ? ` · <b>${it ? 'EQUIPAGGIATO' : 'EQUIPPED'}</b>` : ''}
                      ${inspectItem.corrupted ? ` · <b class="is-corrupt">${esc(ct(lang, 'corruptedTag'))}</b>` : ''}
                    </span>
                  </div>
                </div>
                <ul class="arpg-affix-list">
                  ${lines.length
                    ? lines.map((l) => `<li>◆ ${esc(l)}</li>`).join('')
                    : `<li class="camp-muted">${it ? 'Nessun modificatore' : 'No modifiers'}</li>`}
                </ul>
                <div class="arpg-inspector-actions">
                  ${inspectSource === 'stash'
                    ? `<button type="button" class="bb-btn bb-btn-primary bb-btn-sm" data-equip-id="${esc(inspectItem.id)}">⚔ ${esc(ct(lang, 'equipBtn'))}</button>`
                    : `<button type="button" class="bb-btn bb-btn-secondary bb-btn-sm" data-unequip-slot="${esc(inspectSlotKey)}" ${binderFull ? 'disabled' : ''}>↓ ${it ? 'Rimuovi' : 'Unequip'}</button>`}
                  <button type="button" class="bb-btn bb-btn-secondary bb-btn-sm" data-goto-forge="${esc(inspectItem.id)}">⚒ ${esc(t('tabForge'))}</button>
                  ${inspectSource === 'stash'
                    ? `<button type="button" class="bb-btn ${confirming ? 'bb-btn-secondary' : 'bb-btn-ghost'} bb-btn-sm" data-salvage-id="${esc(inspectItem.id)}" aria-label="${esc(`${salvageLabel}: ${loc(inspectItem.name, lang)}`)}">${esc(salvageLabel)}</button>`
                    : ''}
                </div>
              </section>
            `;
        } else {
            const slotName = inspectSlotKey ? loc(GEAR_SLOTS[inspectSlotKey]?.name, lang, inspectSlotKey) : (it ? 'Slot Vuoto' : 'Empty Slot');
            inspectorHtml = `
              <section class="arpg-inspector is-empty">
                <p class="camp-muted" style="margin:0;">${esc(slotName)} — ${it ? 'Tocca un oggetto nello zaino qui sotto per equipaggiarlo o gioca un livello per trovare bottino!' : 'Tap an item in your Stash below to equip it, or clear encounters to find gear!'}</p>
              </section>
            `;
        }

        // Visual Diablo 4 Stash Grid (12 slots)
        const stashCells = [];
        for (let i = 0; i < BINDER_CAP; i++) {
            const item = binder[i];
            if (item) {
                const rc = rarityClass(item.rarity);
                const isSel = inspectSource === 'stash' && inspectItem?.id === item.id;
                const shortName = loc(item.name, lang).split(' ').slice(-1)[0];
                stashCells.push(`
                  <button type="button"
                    class="arpg-stash-cell camp-rarity-${rc} ${isSel ? 'is-selected' : ''}"
                    data-inspect-item="${esc(item.id)}"
                    aria-pressed="${isSel ? 'true' : 'false'}"
                    aria-label="${esc(`${loc(item.name, lang)} (${item.rarity})`)}">
                    ${pixelIcon(`gear_${item.slot}`, { size: 24 })}
                    <span>${esc(shortName)}</span>
                    ${item.corrupted ? `<i class="arpg-corrupt-dot" aria-hidden="true">✦</i>` : ''}
                  </button>
                `);
            } else {
                stashCells.push(`<div class="arpg-stash-cell is-empty" aria-hidden="true"></div>`);
            }
        }

        const perksHtml = HERO_LEVEL_PERKS.slice(0, 6).map((pk) => {
            const on = heroProg.level >= pk.level;
            return `<span class="camp-pill ${on ? 'camp-pill-mint' : 'is-muted'} camp-mono">LV.${pk.level} ${esc(loc(pk.label, lang))}${on ? ' ✓' : ''}</span>`;
        }).join('');

        return `
          <div class="arpg-paperdoll">
            <div class="arpg-doll-col">
              ${renderPaperSlot('lens')}
              ${renderPaperSlot('gauntlet')}
            </div>
            <div class="arpg-doll-center">
              <div class="arpg-doll-stage">
                ${pxSprites.pixelCombatSprite('hero', heroSpr, { state: 'idle', size: 80, alt: p.heroName || 'Hero' })}
                <span class="arpg-doll-pedestal" aria-hidden="true"></span>
              </div>
              <span class="arpg-doll-trait">${esc(loc(cls.verbName, lang))}</span>
            </div>
            <div class="arpg-doll-col">
              ${renderPaperSlot('core')}
              ${renderPaperSlot('charm')}
            </div>
          </div>

          ${statStripHtml}
          ${inspectorHtml}

          <div class="arpg-stash-wrap">
            <div class="camp-row">
              <span class="bb-label">${it ? 'Zaino Oggetti' : 'Inventory Stash'}</span>
              <span class="camp-pill camp-mono">${binder.length} / ${BINDER_CAP}</span>
            </div>
            <div class="arpg-stash-grid">${stashCells.join('')}</div>
          </div>

          <details class="arpg-perks-collapse">
            <summary>${it ? `Bonus Livello & Soglie Attributi (LV.${heroProg.level})` : `Level Perks & Stat Breakpoints (LV.${heroProg.level})`}</summary>
            <div class="arpg-perks-body">
              <div class="camp-inline" style="gap:4px;">${perksHtml}</div>
              <div class="arpg-bp-list">
                ${ATTR_META.map((a) => {
                    const rank = eff[a.key];
                    const tip = a.bps.map((b) => `${b.rank}: ${b[lang]}`).join(' · ');
                    return `<div><strong>${esc(a[lang])} (${rank}/${MAX_ATTR}):</strong> <span>${esc(tip)}</span></div>`;
                }).join('')}
              </div>
            </div>
          </details>
        `;
    }

    function renderSkillsTab(lang) {
        const it = lang === 'it';
        const spiritUsed = computeSpiritUsed(state.profile);
        const spiritCap = computeSpiritCap(state.profile);
        const spiritPct = Math.min(100, Math.round((spiritUsed / Math.max(1, spiritCap)) * 100));
        const loadout = state.profile.loadout;
        const ownedSkills = state.profile.ownedSkills || [];

        const renderChainCard = (which, label, skillId, supList, unlocked) => {
            if (!unlocked) {
                return `
                  <div class="poe-chain-card is-locked">
                    <div class="camp-row">
                      <strong class="camp-h3">${esc(label)}</strong>
                      <span class="camp-pill">${pixelIcon('ui_lock', { size: 14 })} ${it ? 'Sblocca all’Atto 2' : 'Unlocks in Act 2'}</span>
                    </div>
                  </div>
                `;
            }
            const activeDef = skillId ? SKILLS[skillId] : null;
            const otherSlotId = which === 'a' ? loadout.skillB : loadout.skillA;

            const renderSupportSocket = (idx) => {
                const sid = supList[idx];
                const sg = sid ? SUPPORTS[sid] : null;
                if (sg) {
                    return `
                      <button type="button" class="poe-socket is-support is-filled" data-toggle-sup="${which}:${esc(sg.id)}"
                        title="${esc(`${loc(sg.name, lang)} (${sg.spirit}SP) — ${it ? 'Clicca per rimuovere' : 'Click to unsocket'}`)}"
                        aria-label="${esc(`${it ? 'Rimuovi' : 'Unsocket'} ${loc(sg.name, lang)} ${sg.spirit}SP`)}">
                        ${pixelIcon(`sup_${sg.id}`, { size: 22 })}
                        <em class="poe-sp-tag">${sg.spirit}SP</em>
                      </button>
                    `;
                }
                return `<span class="poe-socket is-support is-empty" aria-hidden="true">+</span>`;
            };

            const gemOptions = Object.values(SKILLS).filter((sk) => ownedSkills.includes(sk.id) || sk.id === skillId);

            return `
              <section class="poe-chain-card">
                <div class="camp-row">
                  <strong class="camp-h3">${esc(label)}</strong>
                  <span class="camp-pill camp-pill-magic camp-mono">${supList.length} / 2 ${it ? 'Supporti' : 'Supports'}</span>
                </div>

                <div class="poe-socket-chain" aria-label="${esc(label)}">
                  <div class="poe-socket is-active ${activeDef ? 'is-filled' : 'is-empty'}">
                    ${activeDef ? pixelIcon(`skill_${activeDef.id}`, { size: 28 }) : '<span>—</span>'}
                    <em>${activeDef ? `${activeDef.baseCost}⚡` : ''}</em>
                  </div>
                  <span class="poe-link-bar ${supList[0] ? 'is-lit' : ''}" aria-hidden="true"></span>
                  ${renderSupportSocket(0)}
                  <span class="poe-link-bar ${supList[1] ? 'is-lit' : ''}" aria-hidden="true"></span>
                  ${renderSupportSocket(1)}
                  <div class="poe-chain-summary">
                    <strong>${activeDef ? esc(loc(activeDef.name, lang)) : (it ? 'Nessuna Gemma' : 'No Skill Gem')}</strong>
                    <small>${activeDef ? esc(loc(activeDef.desc, lang)) : (it ? 'Seleziona una gemma attiva qui sotto' : 'Pick an active skill gem below')}</small>
                  </div>
                </div>

                <div class="poe-gem-picker" role="group" aria-label="${it ? 'Scegli Gemma Attiva' : 'Choose Active Gem'}">
                  ${which === 'b' ? `
                    <button type="button" class="poe-gem-tile ${!skillId ? 'is-selected' : ''}" data-pick-active-skill="${which}:">
                      <span>∅</span><small>${it ? 'Vuoto' : 'None'}</small>
                    </button>
                  ` : ''}
                  ${gemOptions.map((sk) => {
                      const isSel = skillId === sk.id;
                      const reqOk = meetsSkillRequirements(state.profile, sk.id);
                      const isDup = otherSlotId === sk.id && sk.id !== skillId;
                      const disabled = (!reqOk || isDup) && !isSel;
                      return `
                        <button type="button" class="poe-gem-tile ${isSel ? 'is-selected' : ''}"
                          data-pick-active-skill="${which}:${esc(sk.id)}"
                          aria-pressed="${isSel ? 'true' : 'false'}"
                          ${disabled ? 'disabled' : ''}>
                          ${pixelIcon(`skill_${sk.id}`, { size: 20 })}
                          <span>${esc(loc(sk.name, lang))}</span>
                          <small class="camp-mono">${sk.baseCost}⚡${isDup ? ' · EQ' : (!reqOk ? ' · REQ' : '')}</small>
                        </button>
                      `;
                  }).join('')}
                </div>

                ${skillId ? `
                  <div class="poe-support-tray">
                    ${SUPPORT_LIST.map((sg) => {
                        const isSocketed = supList.includes(sg.id);
                        const check = canToggleSupport(state.profile, which, sg.id);
                        const reasonDef = !check.ok ? (SUPPORT_REASON_TAGS[check.reason] || SUPPORT_REASON_TAGS.invalid_support) : null;
                        const reasonText = reasonDef ? (it ? reasonDef.it : reasonDef.en) : '';
                        return `
                          <button type="button"
                            class="camp-support-btn ${isSocketed ? 'is-socketed' : ''}"
                            data-toggle-sup="${which}:${esc(sg.id)}"
                            aria-pressed="${isSocketed ? 'true' : 'false'}"
                            ${reasonText ? `title="${esc(reasonText)}"` : ''}
                            ${check.ok ? '' : 'disabled'}>
                            <div class="camp-row" style="flex-wrap:nowrap;">
                              <strong style="font-size:0.78rem;display:inline-flex;align-items:center;gap:5px;min-width:0;">${pixelIcon(`sup_${sg.id}`, { size: 17 })}<span>${esc(loc(sg.name, lang))}</span>${isSocketed ? pixelIcon('ui_check', { size: 12 }) : ''}</strong>
                              <span class="camp-pill camp-pill-corrupt camp-mono" style="flex-shrink:0;">${sg.spirit}SP</span>
                            </div>
                            ${reasonDef ? `<span class="camp-sup-reason" data-reason="${esc(check.reason || 'invalid_support')}">${reasonDef.icon ? pixelIcon(reasonDef.icon, { size: 12 }) : ''}${esc(reasonText)}</span>` : ''}
                            <span class="camp-muted" style="font-size:0.7rem;">${esc(loc(sg.desc, lang))}</span>
                          </button>
                        `;
                    }).join('')}
                  </div>
                ` : ''}
              </section>
            `;
        };

        return `
          <div class="arpg-spirit-bar">
            <div class="camp-row">
              <span class="bb-label" style="display:inline-flex;align-items:center;gap:6px;">${pixelIcon('ui_spirit', { size: 18 })} ${esc(ct(lang, 'spiritLabel', spiritUsed, spiritCap))}</span>
              <span class="camp-pill camp-pill-corrupt camp-mono">${spiritUsed} / ${spiritCap} SP</span>
            </div>
            <div class="camp-spirit-track" aria-hidden="true">
              <div class="camp-spirit-fill" style="width:${spiritPct}%;"></div>
            </div>
          </div>
          ${renderChainCard('a', it ? 'Catena Abilità A' : 'Skill Chain A', loadout.skillA, loadout.skillASupports || [], true)}
          ${renderChainCard('b', it ? 'Catena Abilità B' : 'Skill Chain B', loadout.skillB, loadout.skillBSupports || [], !!state.profile.secondSkillUnlocked)}
        `;
    }

    function renderForgeTab(lang) {
        const it = lang === 'it';
        const eqEntries = Object.values(state.profile.equipped || {}).filter(Boolean).map((item) => ({ item, isEq: true }));
        const stEntries = (state.profile.binder || []).map((item) => ({ item, isEq: false }));
        const allEntries = [...eqEntries, ...stEntries];
        if ((!state.forgeSelectedItemId || !allEntries.some((e) => e.item.id === state.forgeSelectedItemId)) && allEntries.length > 0) {
            state.forgeSelectedItemId = allEntries[0].item.id;
        } else if (allEntries.length === 0) {
            state.forgeSelectedItemId = null;
        }
        const selected = allEntries.find((e) => e.item.id === state.forgeSelectedItemId)?.item || null;
        const currencies = state.profile.currencies || {};
        const shards = state.profile.shards || 0;
        const binderFull = (state.profile.binder?.length || 0) >= BINDER_CAP;

        return `
          <div class="arpg-vendor-bar">
            <button type="button" class="bb-btn bb-btn-secondary bb-btn-sm" id="campBuyChipBtn" ${shards < 25 ? 'disabled' : ''}>
              ${esc(t('buyChip'))} (25)
            </button>
            <button type="button" class="bb-btn bb-btn-secondary bb-btn-sm" id="campBuyMysteryBtn" ${(shards < 40 || binderFull) ? 'disabled' : ''}>
              ${esc(t('buyMystery'))} (40)
            </button>
          </div>

          ${allEntries.length > 0 ? `
            <div class="arpg-forge-strip" role="group" aria-label="${it ? 'Seleziona oggetto da forgiare' : 'Select item to craft'}">
              ${allEntries.map(({ item, isEq }) => {
                  const rc = rarityClass(item.rarity);
                  const isSel = selected && selected.id === item.id;
                  return `
                    <button type="button" class="arpg-forge-pick camp-rarity-${rc} ${isSel ? 'is-selected' : ''}"
                      data-forge-pick="${esc(item.id)}" aria-pressed="${isSel ? 'true' : 'false'}"
                      title="${esc(loc(item.name, lang))}">
                      ${pixelIcon(`gear_${item.slot}`, { size: 22 })}
                      <span>${esc(loc(item.name, lang).split(' ').slice(-1)[0])}</span>
                      ${isEq ? '<em>EQ</em>' : ''}
                    </button>
                  `;
              }).join('')}
            </div>
          ` : `<p class="camp-muted camp-forge-empty-hint">${esc(t('forgeEmptyHint'))}</p>`}

          ${selected ? `
            <section class="arpg-anvil-card camp-rarity-${rarityClass(selected.rarity)}">
              <div class="arpg-inspector-head">
                <span class="arpg-inspector-ico">${pixelIcon(`gear_${selected.slot}`, { size: 28 })}</span>
                <div class="arpg-inspector-title">
                  <strong>${esc(loc(selected.name, lang))}</strong>
                  <span class="arpg-inspector-sub">
                    ${esc(loc(GEAR_SLOTS[selected.slot]?.name, lang, selected.slot))} · <em class="camp-tag-${rarityClass(selected.rarity)}">${esc(selected.rarity)}</em>
                    ${selected.corrupted ? ` · <b class="is-corrupt">${esc(ct(lang, 'corruptedTag'))}</b>` : ''}
                  </span>
                </div>
              </div>
              <ul class="arpg-affix-list">
                ${getItemModLines(selected, lang).map((l) => `<li>◆ ${esc(l)}</li>`).join('') || `<li class="camp-muted">${it ? 'Nessun modificatore' : 'No modifiers'}</li>`}
              </ul>
              ${state.forgeMsg ? `<p class="arpg-forge-toast">${esc(state.forgeMsg)}</p>` : ''}
            </section>
          ` : (state.forgeMsg ? `<p class="arpg-forge-toast">${esc(state.forgeMsg)}</p>` : '')}

          <div class="arpg-orb-grid">
            ${CRAFTING_CHIP_LIST.map((ch) => {
                const count = currencies[ch.id] ?? 0;
                const canUse = !!selected && count > 0 && !selected.corrupted;
                return `
                  <button type="button" class="arpg-orb-btn" data-apply-chip="${esc(ch.id)}" ${canUse ? '' : 'disabled'}>
                    <div class="arpg-orb-top">
                      ${pixelIcon(`chip_${ch.id}`, { size: 24 })}
                      <strong>${esc(loc(ch.name, lang))}</strong>
                      <span class="camp-pill camp-pill-gold camp-mono camp-chip-count">×${count}</span>
                    </div>
                    <small>${esc(loc(ch.desc, lang))}</small>
                  </button>
                `;
            }).join('')}
          </div>
        `;
    }

    function renderCharacterModal() {
        const lang = getLang(host);
        const it = lang === 'it';
        const p = state.profile;
        const heroSpr = getHeroSpriteId(p);
        const heroDef = HERO_SPRITE_BY_ID[heroSpr];
        const heroProg = computeHeroProgress(p);
        const tabBody = state.modalTab === 'skills'
            ? renderSkillsTab(lang)
            : state.modalTab === 'forge'
                ? renderForgeTab(lang)
                : renderGearTab(lang);

        openModalHtml(`
          <div class="camp-modal-backdrop" id="campModalBackdrop">
            <div class="camp-modal camp-modal-wide arpg-char-modal" role="dialog" aria-modal="true" aria-labelledby="campCharTitle">
              <div class="arpg-char-head">
                <div class="arpg-char-id">
                  ${pixelPortrait(heroSpr, { size: 42 })}
                  <div class="arpg-char-titles">
                    <h2 class="camp-h2" id="campCharTitle">${esc(p.heroName || (it ? 'Eroe' : 'Hero'))}</h2>
                    <span class="arpg-char-sub">LV.${heroProg.level} · ${esc(heroDef ? loc(heroDef.name, lang) : loc((CLASSES[p.classId] || CLASSES.croupier).name, lang))}</span>
                  </div>
                </div>
                <div class="arpg-char-head-right">
                  <span class="camp-pill camp-pill-mint camp-mono">${pixelIcon('ui_shard', { size: 14 })} ${p.shards || 0}</span>
                  <button type="button" class="bb-close-x" id="campModalClose" aria-label="${esc(t('close'))}">×</button>
                </div>
              </div>
              <div class="arpg-xp-strip" title="XP ${heroProg.xpInLevel}/${heroProg.xpNeeded}">
                <span style="width:${heroProg.pct}%"></span>
              </div>
              <div class="bb-seg arpg-tabs" role="tablist" aria-label="Character tabs">
                <button type="button" role="tab" class="${state.modalTab === 'gear' ? 'is-active' : ''}" aria-selected="${state.modalTab === 'gear'}" data-char-tab="gear">⚔ ${esc(t('tabGear'))}</button>
                <button type="button" role="tab" class="${state.modalTab === 'skills' ? 'is-active' : ''}" aria-selected="${state.modalTab === 'skills'}" data-char-tab="skills">✦ ${esc(t('tabSkills'))}</button>
                <button type="button" role="tab" class="${state.modalTab === 'forge' ? 'is-active' : ''}" aria-selected="${state.modalTab === 'forge'}" data-char-tab="forge">⚒ ${esc(t('tabForge'))}</button>
              </div>
              <div class="arpg-char-body">${tabBody}</div>
              <div class="camp-row camp-modal-foot camp-char-foot">
                <button type="button" class="bb-btn bb-btn-secondary bb-btn-sm" id="campNewClassBtn">${esc(t('newClass'))}</button>
                <button type="button" class="bb-btn bb-btn-ghost bb-btn-sm" id="campCharCloseFoot">${esc(t('close'))}</button>
              </div>
            </div>
          </div>
        `, (root) => {
            root.querySelector('#campModalClose')?.addEventListener('click', closeModal);
            root.querySelector('#campNewClassBtn').onclick = openNewClassModal;
            root.querySelector('#campCharCloseFoot')?.addEventListener('click', closeModal);
            root.querySelector('#campModalBackdrop')?.addEventListener('click', (e) => {
                if (e.target.id === 'campModalBackdrop') closeModal();
            });
            root.querySelectorAll('[data-char-tab]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    state.modalTab = btn.getAttribute('data-char-tab');
                    state.forgeMsg = '';
                    state.salvageConfirmId = null;
                    renderCharacterModal();
                });
            });

            // Gear tab events (Paper-doll + Stash + Inspector)
            root.querySelectorAll('[data-inspect-slot]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const sk = btn.getAttribute('data-inspect-slot');
                    state.charInspectSlot = sk;
                    state.charInspectId = state.profile.equipped?.[sk]?.id || null;
                    state.salvageConfirmId = null;
                    host.sound?.playPickup?.();
                    renderCharacterModal();
                });
            });
            root.querySelectorAll('[data-inspect-item]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    state.charInspectId = btn.getAttribute('data-inspect-item');
                    state.charInspectSlot = null;
                    state.salvageConfirmId = null;
                    host.sound?.playPickup?.();
                    renderCharacterModal();
                });
            });
            root.querySelectorAll('[data-equip-id]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const id = btn.getAttribute('data-equip-id');
                    const idx = state.profile.binder.findIndex((i) => i.id === id);
                    if (idx < 0) return;
                    const [item] = state.profile.binder.splice(idx, 1);
                    const prev = state.profile.equipped[item.slot];
                    if (prev) state.profile.binder.push(prev);
                    state.profile.equipped[item.slot] = item;
                    state.charInspectId = item.id;
                    state.charInspectSlot = item.slot;
                    state.salvageConfirmId = null;
                    persist();
                    host.sound?.playPlace?.();
                    renderCharacterModal();
                    if (state.view === 'hub') renderHub();
                });
            });
            root.querySelectorAll('[data-unequip-slot]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const sk = btn.getAttribute('data-unequip-slot');
                    const item = state.profile.equipped?.[sk];
                    if (!item || state.profile.binder.length >= BINDER_CAP) return;
                    state.profile.equipped[sk] = null;
                    state.profile.binder.push(item);
                    state.charInspectId = item.id;
                    state.charInspectSlot = null;
                    persist();
                    host.sound?.playPickup?.();
                    renderCharacterModal();
                    if (state.view === 'hub') renderHub();
                });
            });
            root.querySelectorAll('[data-goto-forge]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    state.forgeSelectedItemId = btn.getAttribute('data-goto-forge');
                    state.modalTab = 'forge';
                    state.forgeMsg = '';
                    state.salvageConfirmId = null;
                    host.sound?.playPickup?.();
                    renderCharacterModal();
                });
            });
            root.querySelectorAll('[data-salvage-id]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const id = btn.getAttribute('data-salvage-id');
                    if (state.salvageConfirmId !== id) {
                        state.salvageConfirmId = id;
                        host.sound?.playPickup?.();
                        renderCharacterModal();
                        return;
                    }
                    state.salvageConfirmId = null;
                    const res = salvageItem(state.profile, id);
                    if (res?.ok) {
                        if (state.forgeSelectedItemId === id) state.forgeSelectedItemId = null;
                        if (state.charInspectId === id) state.charInspectId = null;
                        host.sound?.playCraftChip?.();
                        renderCharacterModal();
                        if (state.view === 'hub') renderHub();
                    }
                });
            });

            // Skills tab events (PoE 2 Linked Gem Chains)
            root.querySelectorAll('[data-pick-active-skill]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const raw = btn.getAttribute('data-pick-active-skill') || '';
                    const [which, valRaw] = raw.split(':');
                    const val = valRaw || null;
                    const other = which === 'a' ? state.profile.loadout.skillB : state.profile.loadout.skillA;
                    if (val && (val === other || !meetsSkillRequirements(state.profile, val))) {
                        return;
                    }
                    if (which === 'a') {
                        state.profile.loadout.skillA = val;
                        state.profile.loadout.skillASupports = (state.profile.loadout.skillASupports || [])
                            .filter((sid) => val && SUPPORTS[sid]?.compatibleSkills.includes(val));
                    } else {
                        state.profile.loadout.skillB = val;
                        state.profile.loadout.skillBSupports = (state.profile.loadout.skillBSupports || [])
                            .filter((sid) => val && SUPPORTS[sid]?.compatibleSkills.includes(val));
                    }
                    persist();
                    host.sound?.playPickup?.();
                    renderCharacterModal();
                });
            });
            root.querySelectorAll('[data-toggle-sup]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const [which, supId] = btn.getAttribute('data-toggle-sup').split(':');
                    const check = canToggleSupport(state.profile, which, supId);
                    if (!check.ok) return;
                    const key = which === 'b' ? 'skillBSupports' : 'skillASupports';
                    const list = state.profile.loadout[key] || [];
                    if (check.action === 'remove') {
                        state.profile.loadout[key] = list.filter((x) => x !== supId);
                    } else {
                        state.profile.loadout[key] = [...list, supId];
                    }
                    persist();
                    host.sound?.playCraftChip?.();
                    renderCharacterModal();
                });
            });

            // Forge tab events (Visual item strip + Anvil + 5 Orbs)
            root.querySelectorAll('[data-forge-pick]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    state.forgeSelectedItemId = btn.getAttribute('data-forge-pick');
                    state.forgeMsg = '';
                    host.sound?.playPickup?.();
                    renderCharacterModal();
                });
            });
            root.querySelectorAll('[data-apply-chip]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    if (!state.forgeSelectedItemId) return;
                    const res = applyCraftingChip(state.profile, state.forgeSelectedItemId, btn.getAttribute('data-apply-chip'));
                    state.forgeMsg = res.message || '';
                    if (res.ok) host.sound?.playCraftChip?.();
                    renderCharacterModal();
                    if (state.view === 'hub') renderHub();
                });
            });
            root.querySelector('#campBuyChipBtn')?.addEventListener('click', () => {
                if ((state.profile.shards || 0) < 25) return;
                state.profile.shards -= 25;
                const pick = CRAFTING_CHIP_LIST[Math.floor(Math.random() * CRAFTING_CHIP_LIST.length)];
                state.profile.currencies[pick.id] = (state.profile.currencies[pick.id] || 0) + 1;
                state.forgeMsg = `+1 ${loc(pick.name, lang)}`;
                persist();
                host.sound?.playPotClaim?.();
                renderCharacterModal();
                if (state.view === 'hub') renderHub();
            });
            root.querySelector('#campBuyMysteryBtn')?.addEventListener('click', () => {
                if ((state.profile.shards || 0) < 40 || state.profile.binder.length >= BINDER_CAP) return;
                state.profile.shards -= 40;
                const item = createGearItem(state.profile, { rarity: Math.random() < 0.35 ? 'rare' : 'magic' });
                state.profile.binder.push(item);
                state.forgeSelectedItemId = item.id;
                state.forgeMsg = `+1 ${loc(item.name, lang)}`;
                persist();
                host.sound?.playCardFlip?.(item.rarity);
                renderCharacterModal();
                if (state.view === 'hub') renderHub();
            });
        });
    }

    // =========================================================================
    // 5. Encounter Initialization, HUD & Gameplay Loop
    // =========================================================================

    function startEncounter(node) {
        encounterGen++;

        clearCoachGhost();
        stopMatyTimer();
        clearSovereignToast();
        if (stageBannerTimer) clearTimeout(stageBannerTimer);
        stageBannerTimer = 0;
        state.activeNode = node;
        state.targeting = null;
        state.skillPreview = null;
        state.rivalLastMoveCells = null;
        state.rivalLastMoveAt = 0;
        state.rivalBusy = false;
        state.encounterResolved = false;
        state.bossSpeech = null;
        state.bossStatus = '';
        state.dropPopAt = 0;
        if (!node.isExhibition && !node.isAtlas) {
            state.activeChapterIndex = chapterIndexForNode(node);
        }
        if (node.isExhibition) state.activeWagerIds = [];

        const baseEnc = getNodeEncounterDef(node);
        if (node.type === 'monster') baseEnc.seed = (baseEnc.seed ^ crypto.getRandomValues(new Uint32Array(1))[0]) >>> 0 || 1;
        const cls = CLASSES[state.profile?.classId] || CLASSES.croupier;
        let wagerFlags = 0;
        state.activeWagerIds.forEach((wid, idx) => {
            // High Roller's first wager is a free bonus slot (no mechanical penalty if only 1, or skip 1st penalty)
            if (cls.freeWagerSlots > 0 && idx === 0) return;
            wagerFlags |= WAGERS[wid]?.wasmFlag || 0;
        });

        const withRival = Boolean(
            node.type === 'rival'
            || baseEnc.bossKind === BOSS.PIT_BOSS
            || baseEnc.bossKind === BOSS.MIRROR_DEALER
            || baseEnc.objectiveKind === OBJ.RIVAL_RACE
            || baseEnc.contestedPotEnabled,
        );

        const overrides = {};
        if (node.type === 'skill_trial' && node.trialSkillId) {
            if (
                state.profile.loadout.skillA !== node.trialSkillId
                && state.profile.loadout.skillB !== node.trialSkillId
            ) {
                overrides.skillAId = node.trialSkillId;
            }
        }

        const buildCfg = node.isExhibition && node.balancedDeck
            ? buildBalancedDeckConfig()
            : buildWasmBuildConfig(state.profile, overrides);
        const encCfg = {
            ...baseEnc,
            wagerFlags: (baseEnc.wagerFlags || 0) | wagerFlags,
        };
        if (encCfg.bossKind === BOSS.MATY) {
            // Tempo Clock: bit 0 of boss_param gates bb_camp_tempo_timeout() in Rust.
            encCfg.bossParam = state.matyTimerSec > 0 ? 1 : 0;
        }

        const initRes = bridge.initEncounter(encCfg, buildCfg, {
            useProcedural: Boolean(baseEnc.useProcedural || node.useProcedural || node.isAtlas),
            withRival,
        });
        state.player = initRes.player;
        state.rival = initRes.rival;
        clearCombatTimer();
        state.battleTheme = pickBattleTheme(node, state.profile);
        state.combat = {
            heroState: 'idle',
            enemyState: 'idle',
            vfxKind: null,
            vfxKey: 0,
            dmgPop: null,
            prevHpPct: 100,
            timerId: 0,
        };
        host.setBattleTheme?.(state.battleTheme);

        const startFriend = friendForKind(encCfg.bossKind);
        if (startFriend) {
            setBossSpeech(startFriend, 'intro');
            ensureBossLiveRegion();
            announceBossStatus(`${friendName(startFriend, getLang(host))}: ${loc(startFriend.gimmickName, getLang(host))}`);
        }

        state.view = 'encounter';
        host.setView('encounter');
        host.input?.clearInteraction?.();
        host.renderer?.resize?.();
        syncBoardView();

        if (node.type === 'monster') {
            state.monsterIntroAt = performance.now();
            clearTimeout(speechTimer);
            speechTimer = setTimeout(() => {
                document.querySelectorAll('.monster-strip .camp-speech-toast').forEach(el => el.remove());
            }, SPEECH_TOAST_MS);
        }
        const lang = getLang(host);
        if (encCfg.bossKind && encCfg.bossKind !== BOSS.NONE) {
            host.sound?.playBossWarning?.();
            if (startFriend) dispatchBossEvents(null, state.player, { initial: true });
        } else if (node.type === 'skill_trial') {
            const sk = SKILLS[node.trialSkillId];
            const tip = state.activeTrialLevel === 1
                ? ct(lang, 'trialLentNote', loc(sk?.name, lang, 'Skill'))
                : ct(lang, 'trialStep', 2);
            host.showStageBanner?.(tip);
            stageBannerTimer = setTimeout(() => {
                stageBannerTimer = 0;
                host.hideStageBanner?.();
            }, 1500);
        }
        renderEncounterHud();
        host.renderer?.triggerDealSway?.();
        startMatyTimer();
    }

    // =========================================================================
    // 5b. Living 16-Bit RPG Combat Stage, Theme Picker & Friend Boss HUD
    // =========================================================================

    function pickBattleTheme(node, profile) {
        if (!Array.isArray(BATTLE_BGS) || BATTLE_BGS.length === 0) return null;
        if (node?.isEndless) {
            if (node.isEndlessWarden && node.friendId && FRIENDS[node.friendId]) {
                const idx = ((FRIENDS[node.friendId].seat * 5) - 1 + BATTLE_BGS.length) % BATTLE_BGS.length;
                return BATTLE_BGS[idx];
            }
            const floor = Math.max(1, Number(node.endlessFloor || 1));
            const rs = (profile?.runSeed || 0) >>> 0;
            const idx = (((floor - 1) * 7) + (rs % BATTLE_BGS.length)) % BATTLE_BGS.length;
            return BATTLE_BGS[idx];
        }
        if (node?.isExhibition && node.friendId && FRIENDS[node.friendId]) {
            const idx = ((FRIENDS[node.friendId].seat * 5) - 1 + BATTLE_BGS.length) % BATTLE_BGS.length;
            return BATTLE_BGS[idx];
        }
        if (node?.isAtlas) {
            const seed = (node.encounter?.seed || 1) >>> 0;
            return BATTLE_BGS[seed % BATTLE_BGS.length];
        }
        if (node?.levelNum >= 1) {
            return BATTLE_BGS[(node.levelNum - 1) % BATTLE_BGS.length];
        }
        if (node?.friendId && FRIENDS[node.friendId]) {
            const idx = ((FRIENDS[node.friendId].seat * 5) - 1 + BATTLE_BGS.length) % BATTLE_BGS.length;
            return BATTLE_BGS[idx];
        }
        return BATTLE_BGS[0];
    }

    function clearCombatTimer() {
        if (state.combat?.timerId) {
            clearTimeout(state.combat.timerId);
            state.combat.timerId = 0;
        }
    }

    function computeCombatHp(st) {
        if (!st) return { cur: 100, max: 100, pct: 100, isOverkill: false, unit: '' };
        if (st.objectiveKind === OBJ.BOSS_HP && st.bossMaxHp > 0) {
            const max = Math.max(1, st.bossMaxHp);
            const cur = Math.max(0, st.bossHp || 0);
            return { cur, max, pct: Math.max(0, Math.min(100, Math.round((cur / max) * 100))), isOverkill: cur === 0, unit: 'HP' };
        }
        const prog = computeObjectiveProgress(st);
        const max = Math.max(1, prog.pass || 100);
        const cur = Math.max(0, max - (prog.cur || 0));
        const pct = Math.max(0, Math.min(100, Math.round((cur / max) * 100)));
        return { cur, max, pct, isOverkill: (prog.cur || 0) >= max, unit: 'HP' };
    }

    function triggerCombatExchange({
        heroState = 'attack',
        enemyState = 'hurt',
        vfxKind = 'slash',
        dmgText = null,
        dmgTone = 'hit',
        prevHpPct = null,
        keepFinal = false,
    } = {}) {
        clearCombatTimer();
        const curHp = computeCombatHp(state.player);
        state.combat.heroState = heroState;
        state.combat.enemyState = enemyState;
        state.combat.vfxKind = vfxKind || null;
        state.combat.vfxKey = (state.combat.vfxKey || 0) + 1;
        state.combat.dmgPop = dmgText ? { text: dmgText, tone: dmgTone, key: state.combat.vfxKey } : null;
        state.combat.prevHpPct = prevHpPct != null ? prevHpPct : curHp.pct;

        if (!keepFinal) {
            state.combat.timerId = setTimeout(() => {
                state.combat.timerId = 0;
                if (state.encounterResolved) return;
                state.combat.heroState = 'idle';
                state.combat.enemyState = curHp.cur === 0 ? 'ko' : 'idle';
                state.combat.vfxKind = null;
                state.combat.dmgPop = null;
                state.combat.prevHpPct = computeCombatHp(state.player).pct;
                if (state.view === 'encounter') renderEncounterHud();
            }, 520);
        }
    }

    function renderCombatStage(st, lang, { compact = false } = {}) {
        const node = state.activeNode || {};
        const monster = MONSTERS[node.monsterId];
        const friend = node.friendId ? FRIENDS[node.friendId] : friendForKind(st.bossKind);
        if (!monster && !friend) return '';
        const it = lang === 'it';
        const isBoss = !!friend;
        const theme = state.battleTheme || BATTLE_BGS[0];
        const combat = state.combat || { heroState: 'idle', enemyState: 'idle', vfxKind: null, dmgPop: null, prevHpPct: 100 };
        const hp = computeCombatHp(st);
        const lagPct = Math.max(hp.pct, combat.prevHpPct ?? hp.pct);
        const heroId = getHeroSpriteId(state.profile);
        const enemyKey = isBoss ? friend.spriteKey : monster.spriteKey;
        const enemyTitle = isBoss
            ? `${node.isEndless ? `∞ F${node.endlessFloor} · ` : ''}${friendName(friend, lang)}`
            : (node.isEndless ? `∞ ${adventureName(node, lang)}` : `LV. ${node.levelNum} · ${adventureName(node, lang)}`);
        const roleSub = isBoss
            ? (node.isEndlessWarden ? (it ? 'CUSTODE' : 'WARDEN') : `BOSS #0${friend.seat}`)
            : (node.isSubBoss ? (it ? 'MINI-BOSS' : 'SUB-BOSS') : loc(node.minionRole, lang, ''));
        const heroSize = compact ? 48 : 56;
        const enemySize = compact ? (isBoss ? 54 : 50) : (isBoss ? 64 : 58);
        const dadaFloor = st.bossKind === BOSS.DADA && (st.boss?.phase ?? 1) !== 2;
        const gmHtml = isBoss ? renderFriendGimmick(st, lang, true) : '';
        const rivalPill = state.rival
            ? `<span class="camp-gm-pill is-danger camp-mono ${state.rivalPulse ? 'is-rival-moved' : ''}">${it ? 'RIV' : 'RIV'} ${rivalEffectiveScore()}${rivalBonusHtml()}</span>`
            : '';
        const hpText = hp.isOverkill
            ? (it ? 'KO! ★ SPINGI JACKPOT' : 'KO! ★ PUSH JACKPOT')
            : `HP ${hp.cur.toLocaleString()} / ${hp.max.toLocaleString()}`;
        const speech = isBoss
            ? speechToastHtml(lang)
            : (!st.placements && (performance.now() - (state.monsterIntroAt || 0)) < SPEECH_TOAST_MS
                ? `<span class="camp-speech-toast" style="animation-delay:-${Math.round(performance.now() - state.monsterIntroAt)}ms">“${esc(loc(node.taunt || monster.taunt, lang))}”</span>`
                : '');
        const accentStyle = `--combat-accent:${esc(isBoss ? friend.accent : (theme?.accent || '#ffd46c'))};`;

        return `
          <div class="combat-arena ${compact ? 'is-compact' : ''} ${isBoss ? 'is-boss' : ''} ${combat.enemyState === 'hurt' ? 'is-shake' : ''}"
            style="${accentStyle}background-image:linear-gradient(180deg,rgba(7,9,20,0.52) 0%,rgba(7,9,20,0.12) 48%,rgba(7,9,20,0.82) 100%),url('${esc(theme?.url || '')}')">
            <div class="combat-head">
              <div class="combat-title-wrap">
                <strong class="combat-enemy-name">${esc(enemyTitle)}</strong>
                ${roleSub ? `<span class="combat-role-tag ${node.isSubBoss ? 'is-sub' : ''}">${esc(roleSub)}</span>` : ''}
              </div>
              ${compact ? mobileRetreat() : ''}
            </div>
            <div class="combat-floor">
              <div class="combat-fighter is-hero state-${esc(combat.heroState)}">
                ${pxSprites.pixelCombatSprite('hero', heroId, { state: combat.heroState, size: heroSize })}
                <span class="combat-shadow" aria-hidden="true"></span>
              </div>
              <div class="combat-mid">
                ${rivalPill}
                ${gmHtml || `<span class="combat-vs-crest" aria-hidden="true">VS</span>`}
              </div>
              <div class="combat-fighter is-enemy state-${esc(combat.enemyState)}">
                ${pxSprites.pixelCombatSprite(isBoss ? 'boss' : 'mon', enemyKey, { state: combat.enemyState, size: enemySize, alt: enemyTitle })}
                <span class="combat-shadow" aria-hidden="true"></span>
                ${combat.vfxKind ? `<span class="combat-vfx-overlay" data-vfx-key="${combat.vfxKey}">${pxSprites.pixelCombatVfx(combat.vfxKind, { size: enemySize + 6 })}</span>` : ''}
                ${combat.dmgPop ? `<span class="combat-dmg-pop tone-${esc(combat.dmgPop.tone)}" data-dmg-key="${combat.dmgPop.key}">${esc(combat.dmgPop.text)}</span>` : ''}
              </div>
            </div>
            <div class="combat-hp-wrap">
              <div class="combat-hp-track ${dadaFloor ? 'has-floor' : ''}" aria-hidden="true">
                <span class="combat-hp-lag" style="width:${lagPct}%"></span>
                <span class="combat-hp-fill ${hp.pct <= 25 ? 'is-low' : ''}" style="width:${hp.pct}%"></span>
              </div>
              <span class="combat-hp-label camp-mono">${esc(hpText)}</span>
            </div>
            ${speech}
          </div>
        `;
    }

    function rivalEffectiveScore() {
        return (state.rival?.score || 0) + (state.player?.boss?.rivalBonus || 0);
    }

    function rivalBonusHtml() {
        const bonus = state.player?.boss?.rivalBonus || 0;
        return bonus > 0 ? `<span class="camp-rival-bonus">+${bonus}</span>` : '';
    }

    function safeAiProfile() {
        try {
            return bridge.getBossAiProfile();
        } catch {
            return null;
        }
    }

    // --- Tabletop dialogue (stores the dialogue KEY so EN/IT switches re-localize live) ---
    function setBossSpeech(friend, key) {
        if (!friend || !friend.dialogue?.[key]) return;
        state.bossSpeech = { friendId: friend.id, key, at: performance.now() };
        if (speechTimer) clearTimeout(speechTimer);
        speechTimer = setTimeout(() => {
            speechTimer = 0;
            document.querySelectorAll('.camp-speech-toast').forEach((el) => el.remove());
        }, SPEECH_TOAST_MS + 60);
    }

    function bossSpeechText(lang) {
        const sp = state.bossSpeech;
        if (!sp) return '';
        return loc(FRIENDS[sp.friendId]?.dialogue?.[sp.key], lang);
    }

    // Auto-fading 1-line toast; negative animation-delay resumes the fade seamlessly across HUD re-renders.
    function speechToastHtml(lang) {
        const sp = state.bossSpeech;
        if (!sp) return '';
        const elapsed = performance.now() - sp.at;
        if (elapsed >= SPEECH_TOAST_MS) return '';
        const text = bossSpeechText(lang);
        if (!text) return '';
        return `<span class="camp-speech-toast" aria-hidden="true" style="animation-delay:-${Math.round(elapsed)}ms;">“${esc(text)}”</span>`;
    }

    // --- Persistent polite live region (survives HUD innerHTML re-renders, so SR users hear telegraphs once) ---
    function ensureBossLiveRegion() {
        if (bossLiveEl && bossLiveEl.isConnected) return bossLiveEl;
        bossLiveEl = document.createElement('div');
        bossLiveEl.id = 'campBossLive';
        bossLiveEl.className = 'camp-sr-only';
        bossLiveEl.setAttribute('role', 'status');
        bossLiveEl.setAttribute('aria-live', 'polite');
        bossLiveEl.setAttribute('aria-atomic', 'true');
        bossLiveEl.style.cssText = 'position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0;';
        document.body.appendChild(bossLiveEl);
        return bossLiveEl;
    }

    function announceBossStatus(text) {
        if (!text) return;
        state.bossStatus = text;
        const el = ensureBossLiveRegion();
        if (el.textContent !== text) el.textContent = text;
    }

    function removeBossLiveRegion() {
        if (bossLiveEl) bossLiveEl.remove();
        bossLiveEl = null;
        state.bossStatus = '';
    }

    // --- Dada Phase 2: non-blocking "[SOVEREIGN PROTOCOL] — ARISE" overlay toast ---
    function clearSovereignToast() {
        if (sovereignToastTimer) clearTimeout(sovereignToastTimer);
        sovereignToastTimer = 0;
        document.querySelectorAll('.camp-sovereign-toast').forEach((el) => el.remove());
    }

    function showSovereignToast(lang) {
        clearSovereignToast();
        const reduced = isReducedMotion();
        const el = document.createElement('div');
        el.className = `camp-sovereign-toast${reduced ? ' is-static' : ''}`;
        el.setAttribute('aria-hidden', 'true');
        el.innerHTML = `
          <span class="camp-sovereign-kicker">[SOVEREIGN PROTOCOL]</span>
          <strong class="camp-sovereign-word">— ${lang === 'it' ? 'ALZATEVI' : 'ARISE'}</strong>
        `;
        document.body.appendChild(el);
        sovereignToastTimer = setTimeout(clearSovereignToast, reduced ? 1800 : 2600);
    }

    // --- Gimmick widgets (full = desktop card, compact = phone strip) ---
    function hpBarHtml(st, mini = false) {
        if (!(st.bossMaxHp > 0)) return '';
        const pct = Math.max(0, Math.min(100, Math.round((st.bossHp / st.bossMaxHp) * 100)));
        const dadaFloor = st.bossKind === BOSS.DADA && (st.boss?.phase ?? 1) !== 2;
        return `<div class="camp-hp-track ${mini ? 'is-mini' : ''} ${dadaFloor ? 'has-floor' : ''}" aria-hidden="true"><div class="camp-hp-fill" style="width:${pct}%;"></div></div>`;
    }

    function gmPill(cls, html) {
        return `<span class="camp-gm-pill ${cls}">${html}</span>`;
    }

    function matyClockMs() {
        return matyTimer.intervalId ? Math.max(0, matyTimer.remainingMs) : state.matyTimerSec * 1000;
    }

    function renderFriendGimmick(st, lang, compact = false) {
        const b = st.boss || {};
        const it = lang === 'it';
        const trayIdx = st.trayIndex || 0;
        const parts = [];
        const traysWord = (n) => (it ? 'set' : (n === 1 ? 'tray' : 'trays'));

        switch (st.bossKind) {
            case BOSS.ISA: {
                const slotLbl = b.arg <= 2 ? b.arg + 1 : '—';
                if (b.pending === 1) parts.push(gmPill('is-warn is-pulse', `${it ? 'Torsione' : 'Twist'} ↻ Slot ${slotLbl}`));
                else if (b.pending === 2) parts.push(gmPill('is-warn is-pulse', `${it ? 'Scambio' : 'Switcheroo'} ⇄ Slot ${slotLbl}`));
                else if (b.pending === 3) parts.push(gmPill('is-warn is-pulse', `${it ? 'Spinta' : 'Nudge'} 💋`));
                if (b.count > 0) parts.push(gmPill('is-good', `${it ? 'Beccata!' : 'Caught!'} ⏳${b.count}`));
                if (!compact) {
                    parts.push(`<span class="camp-gm-hint">${esc(it ? 'Chiudi una linea per beccarla (+150)' : 'Clear a line to Catch (+150)')}</span>`);
                } else if (!parts.length) {
                    parts.push(gmPill('is-idle', it ? 'Linea = Becca' : 'Line = Catch'));
                }
                break;
            }
            case BOSS.CAWA: {
                const goldOpen = b.laneA <= 7;
                const crimOpen = b.laneB >= 8 && b.laneB <= 15;
                if (!goldOpen && !crimOpen) {
                    parts.push(gmPill('is-idle', it ? 'Prossima forchetta…' : 'Next fork…'));
                    break;
                }
                const goldDone = (b.flags & CAWA_FLAG_GOLD) !== 0;
                const crimDone = (b.flags & CAWA_FLAG_CRIMSON) !== 0;
                const threat = ((b.flags & CAWA_FLAG_ZWISCHENZUG) !== 0 || (crimDone && !goldDone)) ? 650 : 400;
                const traysLeft = Math.max(0, (b.deadline || 0) - trayIdx);
                if (goldOpen) parts.push(gmPill(`is-gold ${goldDone ? 'is-done' : ''}`, `♛ R${b.laneA + 1}${goldDone ? ' ✓' : ''}`));
                if (crimOpen) parts.push(gmPill(`is-crimson ${crimDone ? 'is-done' : ''}`, `♞ C${b.laneB - 7}${crimDone ? ' ✓' : ''}`));
                if (!goldDone) parts.push(gmPill(`is-danger ${threat === 650 ? 'is-pulse' : ''}`, compact ? `⚔${threat}` : `⚔ ${it ? 'Scacco' : 'Checkmate'} ${threat}`));
                if ((b.deadline || 0) > 0) parts.push(gmPill('is-clock', compact ? `⟳${traysLeft}` : `⟳ ${traysLeft} ${traysWord(traysLeft)}`));
                break;
            }
            case BOSS.ARI: {
                const over = (b.dmgPct || 100) > 100;
                const gauge = Math.max(0, Math.min(3, b.gauge || 0));
                const cells = [0, 1, 2].map((i) => `<span class="camp-cap-cell ${over || i < gauge ? 'is-lit' : ''}"></span>`).join('');
                parts.push(`<span class="camp-capacitor ${over ? 'is-overclock' : ''}" role="img" aria-label="${esc(`${it ? 'Condensatore' : 'Capacitor'} ${over ? 'OVERCLOCK' : `${gauge}/3`}`)}">${cells}</span>`);
                if (over) parts.push(gmPill('is-hot is-pulse', '2× OVERCLOCK'));
                else if (!compact) parts.push(`<span class="camp-gm-hint">${it ? 'Condensatore' : 'Capacitor'} ${gauge}/3</span>`);
                if (b.laneA <= 7) {
                    const dir = (b.flags & 1) ? '←' : '→';
                    parts.push(gmPill('is-brass', compact ? `R${b.laneA + 1} ${dir}` : `${it ? 'Nastro' : 'Conveyor'} R${b.laneA + 1} ${dir}`));
                }
                break;
            }
            case BOSS.DADA: {
                const p2 = b.phase === 2;
                const seals = ((b.hazardLo & ~b.armorLo) | (b.hazardHi & ~b.armorHi)) !== 0;
                parts.push(gmPill(p2 ? 'is-sovereign' : 'is-architect', compact
                    ? (p2 ? 'P2' : '[SYSTEM] P1')
                    : (p2 ? 'PHASE 2 · SOVEREIGN' : 'PHASE 1 · ARCHITECT')));
                const d = DADA_DIRECTIVES[b.arg];
                const traysLeft = Math.max(0, (b.deadline || 0) - trayIdx + 1);
                if (!p2 && seals && (!compact || !d)) {
                    parts.push(gmPill('is-iron', compact ? '🛡50%' : `🛡 ${it ? 'Egida di Ferro' : 'Iron Aegis'} 50%`));
                }
                if (d) {
                    const purge = b.arg === 4 && p2;
                    let label = it ? (purge ? d.it2 : d.it) : (purge ? d.en2 : d.en);
                    let short = it ? (purge ? d.shortIt2 : d.shortIt) : (purge ? d.shortEn2 : d.shortEn);
                    if (b.arg === 1) {
                        label += ` ${laneLabel(b.laneA)}`;
                        short += ` ${laneLabel(b.laneA)}`;
                    }
                    if (compact) {
                        parts.push(gmPill('is-system', `${esc(short)} ⟳${traysLeft}`));
                    } else {
                        parts.push(`
                          <div class="camp-system-box">
                            <span class="camp-system-kicker">[SYSTEM DIRECTIVE]</span>
                            <strong class="camp-system-text">${esc(label)}</strong>
                            <span class="camp-system-deadline">⟳ ${traysLeft} ${traysWord(traysLeft)}</span>
                          </div>
                        `);
                    }
                }
                if (p2 && st.hotQuadrant >= 0 && st.hotQuadrant <= 3 && (!compact || !d)) {
                    const q = QUADRANT_NAMES[st.hotQuadrant];
                    parts.push(gmPill('is-sovereign', compact ? `${q} 2×` : `${it ? 'Quadrante Debole' : 'Weak Quadrant'} ${q} 2×`));
                }
                break;
            }
            case BOSS.STEFANO: {
                const popElapsed = performance.now() - (state.dropPopAt || 0);
                const popping = popElapsed >= 0 && popElapsed < 600;
                if (b.arg >= 1 && b.arg <= 9) {
                    const tier = STARR_RARITIES[Math.max(1, Math.min(5, b.gauge || 1))];
                    const traysLeft = Math.max(0, (b.deadline || 0) - trayIdx);
                    parts.push(`<span class="camp-starr-pill is-${tier.cls} ${popping ? 'is-revealing' : ''}" ${popping ? `style="animation-delay:-${Math.round(popElapsed)}ms;"` : ''}>★ ${esc(it ? tier.it : tier.en)}</span>`);
                    parts.push(gmPill('is-mod', `${esc(loc(STARR_MODIFIERS[b.arg], lang))}${compact ? ` ⟳${traysLeft}` : ` · ⟳ ${traysLeft} ${traysWord(traysLeft)}`}`));
                }
                if (b.pending >= 1 && b.pending <= 5 && (!compact || !(b.arg >= 1))) {
                    const tier = STARR_RARITIES[b.pending];
                    parts.push(`<span class="camp-starr-pill is-sealed is-${tier.cls}">🔒 ${esc(it ? tier.it : tier.en)}${compact ? '' : (it ? ' · sigillato' : ' · sealed')}</span>`);
                }
                if (!parts.length) parts.push(gmPill('is-idle', it ? 'Nessun drop' : 'No drop'));
                break;
            }
            case BOSS.ICO: {
                const g = Math.max(0, Math.min(6, b.gauge || 0));
                const segs = [0, 1, 2].map((s) => `<span class="camp-od-seg">${[0, 1].map((k) => `<span class="camp-od-pip ${s * 2 + k < g ? 'is-lit' : ''}"></span>`).join('')}</span>`).join('');
                parts.push(`<span class="camp-od-gauge ${g >= 6 ? 'is-full' : ''}" role="img" aria-label="Overdrive ${g}/6">${segs}</span>`);
                if (b.pending > 0) parts.push(gmPill('is-danger is-flash', compact ? '⚠ BRACE!' : `⚠ ${it ? 'PARATA! 2+ LINEE = GUARD BREAK' : 'BRACE! 2+ LINES = GUARD BREAK'}`));
                if (b.count > 0) parts.push(gmPill('is-good', `${it ? 'STORDITO' : 'STUNNED'} (${b.count})`));
                if ((b.dmgPct || 100) > 100) parts.push(gmPill('is-hot', `150% DMG (${b.dmgLeft || 0})`));
                if (!compact && (b.flags & ICO_FLAG_ENRAGED)) parts.push(gmPill('is-danger', it ? 'FURIA' : 'ENRAGED'));
                break;
            }
            case BOSS.FERDI: {
                const cur = FERDI_SECTORS[b.arg];
                const nxt = FERDI_SECTORS[b.pending];
                let curLbl = cur ? `${cur.icon} ${loc(cur, lang)}` : '—';
                if (b.arg === 3 && !compact) curLbl += (b.flags & 1) ? (it ? ' · Righe +60%' : ' · Rows +60%') : (it ? ' · Colonne +60%' : ' · Cols +60%');
                parts.push(gmPill('is-wheel', compact ? esc(curLbl) : `${it ? 'Ruota' : 'Wheel'}: ${esc(curLbl)}`));
                parts.push(gmPill('is-next', compact ? `→ ${nxt ? nxt.icon : '?'}` : `${it ? 'Prossimo' : 'Next'} → ${nxt ? `${nxt.icon} ${esc(loc(nxt, lang))}` : '?'}`));
                if (!compact && state.rival) {
                    const prof = safeAiProfile();
                    const mask = prof ? FERDI_MASKS[prof.personality] : null;
                    if (mask) parts.push(gmPill('is-mask', `🎭 ${esc(loc(mask, lang))}`));
                }
                break;
            }
            case BOSS.MATY: {
                const frozen = b.count > 0 || (b.flags & MATY_FREEZE_TRAY_FLAG) !== 0;
                const g = Math.max(0, Math.min(4, b.gauge || 0));
                const hearts = [0, 1, 2, 3].map((i) => `<span class="camp-tempo-heart ${i < g ? 'is-lit' : ''}">${i < g ? '♥' : '♡'}</span>`).join('');
                parts.push(`<span class="camp-tempo-hearts ${frozen ? 'is-frozen' : ''}" role="img" aria-label="${esc(`Tempo ${g}/4${frozen ? ' FROZEN' : ''}`)}">${hearts}</span>`);
                if (frozen) parts.push(gmPill('is-ice', `❄ ${it ? 'CONGELATA' : 'FROZEN'}${b.count > 0 ? ` (${b.count})` : ''}`));
                if (state.matyTimerSec > 0) {
                    const ms = matyClockMs();
                    parts.push(`<span class="camp-maty-clock ${ms <= 3000 ? 'is-low' : ''}" data-maty-clock>${(ms / 1000).toFixed(1)}s</span>`);
                } else if (!compact) {
                    parts.push(gmPill('is-idle', it ? 'Senza timer' : 'No timer'));
                }
                const rushes = b.flags & 0x0f;
                if (!compact && rushes > 0) parts.push(gmPill('is-hot', `Sugar Rush ×${rushes}`));
                break;
            }
            default:
                break;
        }
        return parts.join('');
    }

    function renderFriendBossCard(st, lang) {
        const friend = friendForKind(st.bossKind);
        if (!friend) return '';
        const name = friendName(friend, lang);
        const headStat = st.bossMaxHp > 0
            ? `<span class="camp-pill camp-pill-unique camp-mono">${esc(ct(lang, 'bossHpLabel', st.bossHp, st.bossMaxHp))}</span>`
            : (state.rival
                ? `<span class="camp-pill camp-pill-danger camp-mono">${pixelIcon('node_rival', { size: 14 })} ${rivalEffectiveScore()}${rivalBonusHtml()}</span>`
                : '');
        const speech = state.bossSpeech?.friendId === friend.id ? bossSpeechText(lang) : '';
        return `
          <div class="camp-boss-hud camp-friend-hud" style="--friend-accent:${esc(friend.accent)};">
            <div class="camp-friend-hud-head">
              <span class="camp-portrait-frame camp-portrait-sm camp-friend-hud-portrait">${friendPortrait(friend, 48, name)}</span>
              <div class="camp-friend-hud-id">
                <strong class="camp-friend-hud-name">${esc(name)}</strong>
                <span class="camp-friend-hud-title">${esc(loc(friend.title, lang))}</span>
              </div>
            </div>
            ${headStat ? `<div class="camp-row">${headStat}</div>` : ''}
            ${hpBarHtml(st)}
            <div class="camp-gm-row">${renderFriendGimmick(st, lang, false)}</div>
            ${speech ? `<div class="camp-speech-bubble"><p>“${esc(speech)}”</p></div>` : ''}
            ${state.bossStatus ? `<p class="camp-boss-status">${esc(state.bossStatus)}</p>` : ''}
          </div>
        `;
    }

    function mobileRetreat() {
        return `<button type="button" id="campMobileRetreatBtn" aria-label="${esc(t('retreat'))}">↩</button>`;
    }

    function renderFriendStrip(st, lang) {
        const friend = friendForKind(st.bossKind);
        if (!friend) return '';
        const name = friendName(friend, lang);
        let stat = '';
        if (st.bossMaxHp > 0) {
            stat = `<span class="camp-friend-strip-stat">${hpBarHtml(st, true)}<span class="camp-mono">${st.bossHp}</span></span>`;
        } else if (state.rival) {
            stat = `<span class="camp-friend-strip-stat camp-mono">${pixelIcon('node_rival', { size: 12 })}<span class="camp-rival-score-val">${rivalEffectiveScore()}</span>${rivalBonusHtml()}</span>`;
        }
        return `
          <div class="camp-friend-strip" style="--friend-accent:${esc(friend.accent)};">
            <span class="camp-friend-strip-portrait">${friendPortrait(friend, 38, name)}</span>
            <div class="camp-friend-strip-main">
              <strong class="camp-friend-strip-name">${esc(name)}</strong>
              ${stat}
            </div>
            <div class="camp-friend-strip-gm">${renderFriendGimmick(st, lang, true)}</div>
            ${mobileRetreat()}
            ${speechToastHtml(lang)}
          </div>
        `;
    }

    // --- Boss Events Dispatcher: EV bitflags x bossKind -> renderer VFX + WebAudio cue + dialogue + status ---
    function dispatchBossEvents(prev, next, opts = {}) {
        const b = next?.boss;
        const kind = next?.bossKind | 0;
        if (!b || !isFriendBossKind(kind)) return;
        const friend = friendForKind(kind);
        const pb = prev?.boss || null;
        const ev = b.events | 0;
        const lang = getLang(host);
        const it = lang === 'it';
        const initial = !!opts.initial;
        const cells = maskToCells(b.eventMaskLo, b.eventMaskHi);
        const prevMarkCells = pb ? maskToCells(pb.marksLo, pb.marksHi) : [];
        const cue = (id) => {
            if (initial) return;
            try {
                host.sound?.playFriendCue?.(id);
            } catch (err) {
                console.warn('[campaign-ui] playFriendCue failed:', id, err);
            }
        };
        const say = (key) => {
            if (!initial) setBossSpeech(friend, key);
        };
        const float = (txt, tone = 'gold') => {
            if (!initial) host.spawnFloatText?.(txt, tone);
        };
        let status = '';

        // Ico's Overdrive hum climbs even without an event bit.
        if (kind === BOSS.ICO && pb && (b.gauge | 0) > (pb.gauge | 0) && b.gauge >= 5 && !(ev & EV.TELEGRAPH)) {
            cue('titan_charge');
        }
        if (!ev) return;

        // Cracked Armored boss cells (Ico Titan Blocks / Dada Armored Doom Seals)
        if ((ev & EV.CRACK) && !initial && pb) {
            const cracked = maskDiffCells(pb.armorLo, pb.armorHi, b.armorLo, b.armorHi);
            if (cracked.length) {
                host.sound?.playRelicCrack?.();
                fx('relic_crack', cracked, { count: cracked.length, source: 'armor' });
            }
        }

        switch (kind) {
            case BOSS.ISA: {
                if (ev & EV.TELEGRAPH) {
                    cue('isa_tell');
                    const trick = b.pending || b.eventArg;
                    status = trick === 3
                        ? (it ? 'Isa prepara una Spinta sul tavolo!' : 'Isa telegraphs a board Nudge!')
                        : `Isa: ${trick === 1 ? (it ? 'Torsione' : 'Twist') : (it ? 'Scambio' : 'Switcheroo')} → Slot ${(b.arg <= 2 ? b.arg + 1 : '—')}. ${it ? 'Chiudi una linea per beccarla!' : 'Clear a line to catch her!'}`;
                }
                if (ev & EV.ACTION) {
                    fx('isa_trick', cells, { trick: b.eventArg });
                    cue('isa_trick');
                    say('ability');
                    status = it ? 'Isa ha barato!' : 'Isa pulled her trick!';
                }
                if (ev & EV.FIZZLE) {
                    fx('isa_fizzle', cells, { trick: b.eventArg });
                    status = it ? 'Il trucco di Isa è fallito!' : 'Isa’s trick fizzled!';
                }
                if (ev & EV.COUNTER) {
                    fx('isa_caught', cells.length ? cells : prevMarkCells, { trick: b.eventArg });
                    cue('isa_caught');
                    say('counter');
                    float(it ? '+150 BECCATA!' : '+150 CAUGHT!');
                    status = it ? 'Isa beccata in flagrante! +150' : 'Caught Isa red-handed! +150';
                }
                break;
            }
            case BOSS.CAWA: {
                if (ev & EV.TELEGRAPH) {
                    fx('fork_open', cells, { lane: b.laneA });
                    cue('fork_open');
                    say('ability');
                    status = `Caua: ${it ? 'Riga Oro' : 'Gold Row'} ${laneLabel(b.laneA)} · ${it ? 'Colonna Cremisi' : 'Crimson Col'} ${laneLabel(b.laneB)}`;
                }
                if (ev & EV.ACTION) {
                    cue('zwischenzug');
                    say('counter');
                    float('ZWISCHENZUG! ⚔650', 'mult');
                    status = it ? 'Zwischenzug! Minaccia di Scacco a 650.' : 'Zwischenzug! Checkmate threat raised to 650.';
                }
                if ((ev & EV.SUCCESS) && !(ev & EV.COUNTER) && b.eventArg === 1) {
                    float(it ? '+200 ♛ RIGA ORO' : '+200 ♛ GOLD ROW');
                }
                if (ev & EV.COUNTER) {
                    fx('fork_broken', cells.length ? cells : prevMarkCells, {});
                    cue('fork_broken');
                    float(it ? 'SCACCO NEGATO!' : 'CHECKMATE DENIED!');
                    status = it ? 'Forchetta spezzata! Scacco negato.' : 'Fork broken! Checkmate denied.';
                }
                if (ev & EV.FAIL) {
                    const pen = b.eventArg === 2 ? 650 : 400;
                    cue('checkmate');
                    float(`${it ? 'SCACCO MATTO' : 'CHECKMATE'} +${pen}`, 'mult');
                    status = it ? `Scacco matto: +${pen} al Rivale.` : `Checkmate: Rival +${pen}.`;
                }
                break;
            }
            case BOSS.ARI: {
                if (ev & EV.TELEGRAPH) {
                    say('ability');
                    status = `${it ? 'Nastro' : 'Conveyor'} ${laneLabel(b.laneA)} ${(b.flags & 1) ? '←' : '→'} — ${it ? 'pulisci la riga per bloccarlo!' : 'clear the row to snap it!'}`;
                }
                if (ev & EV.CHAIN) {
                    fx('relay_laser', cells, { chain: b.eventArg });
                    cue(b.eventArg > 1 ? 'chain' : 'relay_laser');
                    float(`RIVET LASER ×${b.eventArg || 1}`);
                }
                if (ev & EV.ACTION) {
                    const overclocked = (b.dmgPct || 100) > 100
                        && (!pb || (pb.dmgPct || 100) <= 100 || ((pb.gauge || 0) > 0 && (b.gauge || 0) === 0));
                    if (overclocked) {
                        cue('overclock');
                        float('2× OVERCLOCK!');
                        status = it ? 'Condensatore carico: 2× danni!' : 'Capacitor charged: 2× damage!';
                    }
                    if (pb && pb.laneA <= 7 && b.laneA === LANE_NONE && !(ev & EV.COUNTER)) {
                        cue('conveyor_shift');
                        status = `${it ? 'Il nastro ha spostato' : 'Conveyor shifted'} ${laneLabel(pb.laneA)}`;
                    }
                }
                if (ev & EV.COUNTER) {
                    fx('conveyor_jam', cells, { lane: pb?.laneA ?? LANE_NONE });
                    cue('conveyor_jam');
                    say('counter');
                    float(it ? 'NASTRO BLOCCATO!' : 'CONVEYOR JAMMED!');
                    status = it ? 'Nastro bloccato! +1 Condensatore' : 'Conveyor jammed! +1 Capacitor';
                }
                break;
            }
            case BOSS.DADA: {
                if (ev & EV.TELEGRAPH) {
                    const d = DADA_DIRECTIVES[b.arg];
                    cue('directive_open');
                    say('ability');
                    if (d) {
                        const purge = b.arg === 4 && b.phase === 2;
                        const label = it ? (purge ? d.it2 : d.it) : (purge ? d.en2 : d.en);
                        status = `[SYSTEM DIRECTIVE] ${label}${b.arg === 1 ? ` ${laneLabel(b.laneA)}` : ''}`;
                    }
                }
                if (ev & EV.SUCCESS) {
                    fx('system_override', cells, {});
                    cue('system_override');
                    float(it ? 'DIRETTIVA COMPLETATA!' : 'DIRECTIVE COMPLETE!');
                    status = it ? '[SISTEMA] Direttiva completata.' : '[SYSTEM] Directive complete.';
                }
                if (ev & EV.COUNTER) {
                    fx('guard_break', cells, {});
                    if (!(ev & EV.SUCCESS)) cue('system_override');
                    say('counter');
                    float(it ? 'EGIDA SPEZZATA!' : 'AEGIS BROKEN!');
                    status = it ? 'Egida di Ferro spezzata: danni pieni!' : 'Iron Aegis broken: full damage!';
                }
                if (ev & EV.FAIL) {
                    fx('doom_drop', cells, {});
                    cue('doom_drop');
                    float(it ? 'SIGILLI DI DOOM!' : 'DOOM SEALS!', 'mult');
                    status = it ? '[SISTEMA] Direttiva fallita: penalità.' : '[SYSTEM] Directive failed: penalty.';
                }
                if (ev & EV.ACTION) {
                    // On Phase 2 tray end, dada_issue_directive() overwrites gm_event_arg with directive kind (1..5),
                    // so derive the living shadow count directly from (hazard & !armor) when EV.TELEGRAPH also fired.
                    const shadows = (ev & EV.TELEGRAPH)
                        ? maskToCells((b.hazardLo & ~b.armorLo) >>> 0, (b.hazardHi & ~b.armorHi) >>> 0).length
                        : b.eventArg;
                    if (shadows > 0) {
                        float(`+${shadows * 40} HP`, 'mult');
                        status = it ? `Le Ombre curano Dada (+${shadows * 40}).` : `Shadows heal Dada (+${shadows * 40}).`;
                    }
                }
                if (ev & EV.PHASE) {
                    fx('arise', cells, {});
                    cue('arise');
                    say('phase2');
                    if (!initial) showSovereignToast(lang);
                    status = `[SOVEREIGN PROTOCOL] — ${it ? 'ALZATEVI' : 'ARISE'}`;
                }
                break;
            }
            case BOSS.STEFANO: {
                if (ev & EV.TELEGRAPH) {
                    const tier = STARR_RARITIES[b.pending] || STARR_RARITIES[1];
                    cue('starr_tap');
                    status = `Starr Drop ${it ? tier.it : tier.en} ${it ? 'sigillato' : 'sealed'}`;
                    if (cells.length) {
                        say('counter');
                        status += it ? ' · Cratere della Meteora!' : ' · Meteor crater incoming!';
                    }
                }
                if (ev & EV.DROP_OPEN) {
                    const tier = STARR_RARITIES[Math.max(1, Math.min(5, b.gauge || 1))];
                    const mod = loc(STARR_MODIFIERS[b.arg], lang);
                    state.dropPopAt = initial ? 0 : performance.now();
                    fx('starr_drop_open', cells, { tier: b.gauge, modifier: b.arg });
                    cue('starr_open');
                    if (b.arg === 5) {
                        fx('meteor', cells, {});
                        cue('meteor');
                    } else if (b.arg === 6) {
                        cue('hypercharge');
                    }
                    say('ability');
                    float(`★ ${it ? tier.it : tier.en}: ${mod}`);
                    status = `Starr Drop ${it ? tier.it : tier.en}: ${mod}`;
                }
                break;
            }
            case BOSS.ICO: {
                if (ev & EV.TELEGRAPH) {
                    cue('titan_telegraph');
                    say('ability');
                    status = `${it ? 'Colpo Colossale su' : 'Colossal Strike on'} ${laneLabel(b.laneA)}+${laneLabel(b.laneB)} — ${it ? '2+ linee per Guard Break!' : '2+ lines for Guard Break!'}`;
                }
                if (ev & EV.STRIKE) {
                    fx('titan_strike', cells.length ? cells : prevMarkCells, { blocks: b.eventArg });
                    cue('titan_strike');
                    if (ev & EV.COUNTER) {
                        float(it ? 'PARATA!' : 'PARRY!');
                        status = it ? 'Parata! Solo 1 Blocco Titano.' : 'Parried! Only 1 Titan Block.';
                    } else {
                        float(it ? 'COLPO TITANICO −2 MOSSE' : 'TITAN STRIKE −2 MOVES', 'mult');
                        status = it ? 'Colpo Colossale! −2 mosse.' : 'Colossal Strike! −2 moves.';
                    }
                } else if (ev & EV.COUNTER) {
                    fx('guard_break', cells.length ? cells : prevMarkCells, {});
                    cue('guard_break');
                    say('counter');
                    float('GUARD BREAK! 150%');
                    status = it ? 'Guard Break! Ico stordito, 150% danni.' : 'Guard Break! Ico stunned, 150% damage.';
                }
                break;
            }
            case BOSS.FERDI: {
                if (ev & EV.WHEEL) {
                    const sec = FERDI_SECTORS[b.eventArg];
                    const nxt = FERDI_SECTORS[b.pending];
                    fx('chaos_wheel', cells, { sector: b.eventArg });
                    cue(b.eventArg === 6 ? 'nothing' : 'wheel_land');
                    if (b.eventArg === 1 && (ev & EV.ACTION)) cue('wildcard');
                    say(b.eventArg === 6 ? 'counter' : 'ability');
                    if (sec) float(`${sec.icon} ${loc(sec, lang)}`);
                    status = `${it ? 'Ruota del Caos' : 'Chaos Wheel'}: ${sec ? loc(sec, lang) : '—'} · ${it ? 'Prossimo' : 'Next'}: ${nxt ? loc(nxt, lang) : '?'}`;
                } else if ((ev & EV.ACTION) && b.eventArg === 2) {
                    fx('chaos_wheel', [], {});
                    cue('wheel_spin');
                    float(it ? 'PIATTO MESCOLATO!' : 'POT SCRAMBLE!');
                    status = it ? 'Piatto Conteso spostato!' : 'Contested Pot scrambled!';
                } else if (ev & EV.TELEGRAPH) {
                    const nxt = FERDI_SECTORS[b.pending];
                    status = `${it ? 'Ruota del Caos — prossimo' : 'Chaos Wheel — next'}: ${nxt ? loc(nxt, lang) : '?'}`;
                }
                break;
            }
            case BOSS.MATY: {
                if ((ev & EV.ACTION) && !(ev & EV.RUSH)) {
                    cue('tempo_tick');
                    status = `Tempo ${b.gauge}/4`;
                }
                if (ev & EV.RUSH) {
                    fx('sugar_rush', cells, { mult: b.eventArg });
                    cue('sugar_rush');
                    say('ability');
                    float(`SUGAR RUSH +${120 * (b.eventArg || 1)}`, 'mult');
                    status = `Sugar Rush! ${it ? 'Rivale' : 'Rival'} +${120 * (b.eventArg || 1)}`;
                }
                if (ev & EV.FREEZE) {
                    fx('combo_freeze', cells, {});
                    cue('combo_freeze');
                    say('counter');
                    float('COMBO FREEZE!');
                    status = it ? 'Maty congelata!' : 'Maty frozen!';
                }
                break;
            }
            default:
                break;
        }
        if (status) announceBossStatus(status);
    }

    // --- Maty Tempo Clock controller (leak-free: 1 interval + 1 visibilitychange listener max) ---
    function matyTimerEligible() {
        return state.active
            && state.view === 'encounter'
            && state.player?.bossKind === BOSS.MATY
            && state.matyTimerSec > 0
            && state.player.outcome === OUTCOME.PLAYING
            && !state.encounterResolved;
    }

    function matyTimerPaused() {
        return (typeof document !== 'undefined' && document.hidden)
            || !!state.modal
            || state.rivalBusy
            || state.encounterResolved
            || state.coach.active;
    }

    function updateMatyClockDom() {
        const ms = matyClockMs();
        const txt = `${(ms / 1000).toFixed(1)}s`;
        const low = ms <= 3000;
        const paused = matyTimerPaused();
        document.querySelectorAll('[data-maty-clock]').forEach((el) => {
            if (el.textContent !== txt) el.textContent = txt;
            el.classList.toggle('is-low', low);
            el.classList.toggle('is-paused', paused);
        });
    }

    function resetMatyTimer() {
        matyTimer.remainingMs = state.matyTimerSec * 1000;
        matyTimer.lastTick = performance.now();
        matyTimer.lowCued = false;
        updateMatyClockDom();
    }

    function stopMatyTimer() {
        if (matyTimer.intervalId) clearInterval(matyTimer.intervalId);
        matyTimer.intervalId = 0;
        if (matyTimer.visHandler) {
            document.removeEventListener('visibilitychange', matyTimer.visHandler);
            matyTimer.visHandler = null;
        }
    }

    function startMatyTimer() {
        stopMatyTimer();
        if (!matyTimerEligible()) return;
        matyTimer.remainingMs = state.matyTimerSec * 1000;
        matyTimer.lastTick = performance.now();
        matyTimer.lowCued = false;
        matyTimer.visHandler = () => {
            // Never count time spent in a background tab.
            matyTimer.lastTick = performance.now();
            updateMatyClockDom();
        };
        document.addEventListener('visibilitychange', matyTimer.visHandler);
        matyTimer.intervalId = setInterval(tickMatyTimer, 100);
        updateMatyClockDom();
    }

    function tickMatyTimer() {
        if (!matyTimerEligible()) {
            stopMatyTimer();
            return;
        }
        const now = performance.now();
        const dt = Math.min(250, Math.max(0, now - matyTimer.lastTick));
        matyTimer.lastTick = now;
        if (matyTimerPaused()) {
            updateMatyClockDom();
            return;
        }
        matyTimer.remainingMs -= dt;
        if (matyTimer.remainingMs <= 3000 && !matyTimer.lowCued) {
            matyTimer.lowCued = true;
            const mb = state.player?.boss;
            const frozen = mb && ((mb.count > 0) || ((mb.flags & MATY_FREEZE_TRAY_FLAG) !== 0));
            if (!frozen) {
                try {
                    host.sound?.playFriendCue?.('timer_last3');
                } catch {
                    // ignore audio failures
                }
            }
        }
        if (matyTimer.remainingMs <= 0) {
            fireTempoTimeout();
            return;
        }
        updateMatyClockDom();
    }

    function fireTempoTimeout() {
        if (!matyTimerEligible() || matyTimerPaused()) return;
        const prev = state.player;
        let res = null;
        try {
            res = bridge.tempoTimeout();
        } catch (err) {
            console.warn('[campaign-ui] tempoTimeout failed:', err);
        }
        if (res?.ok && res.player) {
            state.player = res.player;
            dispatchBossEvents(prev, res.player);
            syncBoardView();
            renderEncounterHud();
        }
        resetMatyTimer();
    }

    function clearEncounterHud() {
        if (leftHudEl) leftHudEl.innerHTML = '';
        if (rightHudEl) rightHudEl.innerHTML = '';
        if (mobileHudEl) mobileHudEl.innerHTML = '';
        if (mobileBarEl) mobileBarEl.innerHTML = '';
        removeCoachBar();
    }

    function computeObjectiveProgress(st) {
        const pass = Math.max(1, st.passTarget || 1);
        const jack = Math.max(pass, st.jackpotTarget || pass);
        let cur = st.objectiveValue ?? st.score ?? 0;
        if (st.objectiveKind === OBJ.BOSS_HP && st.bossMaxHp > 0) {
            cur = Math.max(0, st.bossMaxHp - st.bossHp);
        }
        const pct = Math.min(100, Math.round((cur / jack) * 100));
        const passTickPct = Math.min(100, Math.round((pass / jack) * 100));
        return { cur, pass, jack, pct, passTickPct };
    }

    function renderEncounterHud() {
        const st = state.player;
        if (!st) return;
        const lang = getLang(host);
        const theme = host.getTheme();
        const pieces = host.core.pieces;
        const node = state.activeNode || {};
        const prog = computeObjectiveProgress(st);
        const movesLeft = Math.max(0, (st.maxPlacements || 30) - (st.placements || 0));

        const activeWagerPills = WAGER_LIST
            .filter((w) => ((st.activeWagers || 0) & w.wasmFlag) !== 0)
            .map((w) => `<span class="camp-pill camp-pill-danger">${pixelIcon(`wager_${w.id}`, { size: 15 })} ${esc(loc(w.name, lang))}</span>`)
            .join('');

        // Boss telegraph banner
        const monster = MONSTERS[node.monsterId];
        const monsterStrip = (size, withRetreat = false) => {
            const elapsed = performance.now() - state.monsterIntroAt;
            const titleText = node.isEndless ? `∞ ${adventureName(node, lang)}` : `LV. ${node.levelNum} · ${adventureName(node, lang)}`;
            return `<div class="monster-strip">${pxSprites.pixelMonster(monster.spriteKey, { size })}
              <b>${titleText}</b>
              ${!st.placements && elapsed < SPEECH_TOAST_MS ? `<span class="camp-speech-toast" style="animation-delay:-${elapsed}ms">${esc(loc(node.taunt || monster.taunt, lang))}</span>` : ''}
              ${withRetreat ? mobileRetreat() : ''}</div>`;
        };
        let bossHtml = (monster || isFriendBossKind(st.bossKind))
            ? renderCombatStage(st, lang, { compact: false })
            : '';
        if (st.bossKind === BOSS.PIT_BOSS) {
            const remRelics = Math.max(0, (st.relicsInitial || 3) - (st.relicsCleared || 0));
            bossHtml = `
              <div class="camp-boss-hud">
                <div class="camp-row">
                  <strong class="camp-h3" style="display:inline-flex;align-items:center;gap:8px;">
                    <span class="camp-portrait-frame camp-portrait-sm">${pixelPortrait('pit_boss', { size: 36, alt: lang === 'it' ? 'Il Capo Sala' : 'The Pit Boss' })}</span>
                    <span>${lang === 'it' ? 'Il Capo Sala' : 'The Pit Boss'}</span>
                  </strong>
                  <span class="camp-pill camp-pill-unique">${pixelIcon('ui_relic', { size: 15 })} ${esc(t('vaultRelics'))}: ${remRelics}/${st.relicsInitial || 3}</span>
                </div>
                <p class="camp-muted" style="font-size:0.75rem;">${lang === 'it' ? 'Rompi le Reliquie con linee naturali e batti il Rivale!' : 'Clear Vault Relics with natural lines & outscore the Pit Boss!'}</p>
              </div>
            `;
        } else if (st.bossKind === BOSS.ROULETTE_QUEEN) {
            const hpPct = st.bossMaxHp > 0 ? Math.max(0, Math.round((st.bossHp / st.bossMaxHp) * 100)) : 0;
            const qName = QUADRANT_NAMES[st.hotQuadrant] || 'TL';
            const traysToSpin = 2 - ((st.trayIndex || 0) % 2);
            bossHtml = `
              <div class="camp-boss-hud">
                <div class="camp-row">
                  <strong class="camp-h3" style="display:inline-flex;align-items:center;gap:8px;">
                    <span class="camp-portrait-frame camp-portrait-sm">${pixelPortrait('roulette_queen', { size: 36, alt: lang === 'it' ? 'Regina della Roulette' : 'The Roulette Queen' })}</span>
                    <span>${lang === 'it' ? 'Regina della Roulette' : 'The Roulette Queen'}</span>
                  </strong>
                  <span class="camp-pill camp-pill-unique camp-mono">${esc(ct(lang, 'bossHpLabel', st.bossHp, st.bossMaxHp))}</span>
                </div>
                <div class="camp-hp-track" aria-hidden="true"><div class="camp-hp-fill" style="width:${hpPct}%;"></div></div>
                <div class="camp-row">
                  <span class="camp-hot-quad ${state.quadrantPulse ? 'is-shifting' : ''}">${esc(ct(lang, 'hotQuadrant'))}: ${qName}</span>
                  <span class="camp-muted camp-mono" style="font-size:0.72rem;">${traysToSpin} ${esc(t('traysToSpin'))}</span>
                </div>
              </div>
            `;
        } else if (st.bossKind === BOSS.MIRROR_DEALER) {
            const traysToShift = 3 - ((st.trayIndex || 0) % 3);
            bossHtml = `
              <div class="camp-boss-hud">
                <div class="camp-row">
                  <strong class="camp-h3" style="display:inline-flex;align-items:center;gap:8px;">
                    <span class="camp-portrait-frame camp-portrait-sm">${pixelPortrait('mirror_dealer', { size: 36, alt: lang === 'it' ? 'Il Mazziere Specchio' : 'The Mirror Dealer' })}</span>
                    <span>${lang === 'it' ? 'Il Mazziere Specchio' : 'The Mirror Dealer'}</span>
                  </strong>
                  <span class="camp-pill camp-pill-corrupt camp-mono">${traysToShift} ${esc(t('traysToShift'))}</span>
                </div>
                <p class="camp-muted" style="font-size:0.75rem;">${lang === 'it' ? 'I modificatori ruotano ogni 3 set · Duello VS-IA Esperto!' : 'Shifting Modifiers rotate every 3 trays · Expert VS-AI Race!'}</p>
              </div>
            `;
        }

        const fusePips = [0, 1, 2].map((i) => {
            const lit = i < (st.fuse || 0);
            const danger = st.fuse === 1 && i === 0;
            return `<span class="bb-pip ${lit ? (danger ? 'is-danger' : 'is-lit') : ''}"></span>`;
        }).join('');

        const passedTowardJackpot = st.objectiveKind !== OBJ.BOSS_HP
            && (st.jackpotTarget || 0) > (st.passTarget || 0)
            && (st.objectiveValue ?? 0) >= (st.passTarget || 0);
        const objReadoutHtml = passedTowardJackpot
            ? `<span class="camp-inline" style="gap:5px;">
                 <span class="camp-pill camp-pill-mint camp-pass-badge" style="padding:1px 7px;font-size:0.68rem;">${pixelIcon('ui_check', { size: 14 })} PASS</span>
                 <span class="camp-mono" style="font-size:0.78rem;font-weight:800;">${esc(ct(lang, 'jackpotTarget'))}: ${st.objectiveValue} / ${st.jackpotTarget}</span>
               </span>`
            : `<span class="camp-mono" style="font-size:0.78rem;font-weight:800;">${prog.cur} / ${prog.pass}</span>`;

        const activeCls = CLASSES[state.profile?.classId] || CLASSES.croupier;
        const effStats = state.profile ? computeEffectiveStats(state.profile) : { insight: 0, resolve: 0, focus: 0 };
        const buildStripHtml = `
          <div class="camp-card camp-build-strip">
            <div class="camp-build-head" style="display:flex;align-items:center;gap:10px;">
              <div class="camp-portrait-frame camp-portrait-sm">
                ${pixelPortrait(getHeroSpriteId(state.profile), { size: 32, alt: state.profile?.heroName || loc(activeCls.name, lang) })}
              </div>
              <div style="min-width:0;flex:1;">
                <strong style="display:block;font-size:0.84rem;line-height:1.2;">${esc(state.profile?.heroName || loc(activeCls.name, lang))}</strong>
                <span class="camp-muted" style="font-size:0.72rem;">${esc(loc(activeCls.verbName, lang))}</span>
              </div>
            </div>
            <div class="camp-inline camp-build-attrs">
              ${ATTR_META.map((a) => `
                <span class="camp-pill camp-mono" title="${esc(a[lang])}">
                  ${pixelIcon(`ui_${a.key}`, { size: 14 })} ${effStats[a.key]}
                </span>
              `).join('')}
            </div>
            <div class="camp-inline camp-build-gear">
              ${['lens', 'gauntlet', 'core', 'charm'].map((sk) => {
                  const it = state.profile?.equipped?.[sk];
                  const rc = it ? rarityClass(it.rarity) : 'normal';
                  const slotLabel = loc(GEAR_SLOTS[sk]?.name, lang, sk);
                  const tip = it ? `${slotLabel}: ${loc(it.name, lang)}` : `${slotLabel}: ${t('emptySlot')}`;
                  return `<span class="camp-pill camp-gear-chip ${it ? `camp-tag-${rc}` : 'is-muted'}" title="${esc(tip)}">${pixelIcon(`gear_${sk}`, { size: 16 })}</span>`;
              }).join('')}
            </div>
          </div>
        `;

        // Left Desktop HUD
        if (leftHudEl) {
            leftHudEl.innerHTML = `
              <div class="camp-card camp-card-brass">
                <div class="camp-row">
                  <span class="bb-label">${esc(loc(node.name, lang, objectiveLabel(st.objectiveKind, lang)))}</span>
                  <span class="camp-pill camp-mono">${esc(t('movesLeft'))}: ${movesLeft}/${st.maxPlacements || 30}</span>
                </div>
                <div class="bb-plaques" aria-label="Score and multiplier">
                  <div class="bb-plaque bb-plaque-pts">
                    <span class="bb-plaque-label">PTS</span>
                    <div class="bb-plaque-val">${st.score || 0}</div>
                  </div>
                  <span class="bb-plaque-op" aria-hidden="true">×</span>
                  <div class="bb-plaque bb-plaque-mult ${(st.multQuarter || 4) >= 9 ? 'is-hot' : ''}">
                    <span class="bb-plaque-label">MULT</span>
                    <div class="bb-plaque-val">${fmtMult(st.multQuarter)}</div>
                  </div>
                </div>
                <div style="display:flex;flex-direction:column;gap:5px;">
                  <div class="camp-row">
                    <span class="bb-sublabel">${esc(objectiveLabel(st.objectiveKind, lang))}</span>
                    ${objReadoutHtml}
                  </div>
                  <div class="camp-obj-bar-wrap" aria-hidden="true">
                    <div class="camp-obj-bar-fill" style="width:${prog.pct}%;"></div>
                    <span class="camp-obj-tick" style="left:${prog.passTickPct}%;" title="Pass"></span>
                    <span class="camp-obj-tick is-jackpot" style="left:99%;" title="Jackpot"></span>
                  </div>
                  <div class="camp-obj-targets camp-mono">
                    <span>${esc(ct(lang, 'passTarget'))}: ${prog.pass}</span>
                    <span style="display:inline-flex;align-items:center;gap:4px;">${pixelIcon('ui_star', { size: 13 })} ${esc(ct(lang, 'jackpotTarget'))}: ${st.objectiveKind === OBJ.BOSS_HP ? `≤ ${st.jackpotTarget ?? 24} ${lang === 'it' ? 'mosse' : 'moves'}` : prog.jack}</span>
                  </div>
                </div>
                <div class="camp-row" style="border-top:1px solid var(--border);padding-top:8px;">
                  <div class="camp-inline" style="gap:6px;">
                    <span class="bb-sublabel camp-fuse-label">${esc(t('fuseLabel'))}</span>
                    <div class="bb-pips bb-pips-sm" role="img" aria-label="${esc(t('fuseLabel'))} ${st.fuse || 0} of 3">${fusePips}</div>
                  </div>
                  <span class="camp-pill camp-pill-mint camp-mono ${(st.fuseShieldsLeft || 0) === 0 ? 'is-muted' : ''}">${pixelIcon('ui_resolve', { size: 15 })} ${esc(t('fuseShields'))}: ${st.fuseShieldsLeft || 0}</span>
                </div>
                ${activeWagerPills ? `<div class="camp-inline">${activeWagerPills}</div>` : ''}
              </div>
              ${bossHtml}
              ${buildStripHtml}
              <div class="camp-card">
                <button type="button" class="bb-btn bb-btn-ghost bb-btn-full" id="campRetreatBtn">← ${esc(t('retreat'))}</button>
              </div>
            `;
        }

        // Energy, Casts, Skills & Signature Verb
        const energyPips = Array.from({ length: st.maxEnergy || 6 }, (_, i) =>
            `<span class="camp-energy-pip ${i < (st.energy || 0) ? 'is-lit' : ''}"></span>`,
        ).join('');
        const energyFull = (st.energy || 0) >= (st.maxEnergy || 6) && (st.maxEnergy || 6) > 0;
        const castsLeft = Math.max(0, (st.maxCasts || 3) - (st.castsUsed || 0));
        const castsLabelText = lang === 'it' ? 'Lanci' : 'Casts';
        const castsBadgeHtml = `${esc(castsLabelText)} ${castsLeft}/${st.maxCasts || 3}${(st.maxCasts || 3) >= 4 ? ` ${pixelIcon('ui_star', { size: 13 })}` : ''}`;

        const skillSlots = [
            { idx: 0, wasmId: st.skillA, sup: st.skillASup, cost: st.costA, canCast: st.canCastA },
            { idx: 1, wasmId: st.skillB, sup: st.skillBSup, cost: st.costB, canCast: st.canCastB },
        ].filter((s) => s.wasmId && s.wasmId !== SKILL.NONE);
        const hasSleightGlove = !!effStats.sleightGlove;
        const chaosTargeting = state.targeting?.kind === 'chaos_reroll';
        const lockedNow = !!(state.rivalBusy || state.encounterResolved || state.coach.active);

        const renderSubmodeRow = (slot) => {
            const pMode = state.targeting?.pivotMode ?? 0;
            const showPivotModes = slot.wasmId === SKILL.PIVOT
                && ((((slot.sup || 0) & (SUP.PRECISION | SUP.REFLECTION)) !== 0) || hasSleightGlove);
            const showExchReflect = slot.wasmId === SKILL.EXCHANGE
                && (((slot.sup || 0) & SUP.REFLECTION) !== 0);
            if (showPivotModes) {
                return `
                  <div class="camp-submode-row" role="group" aria-label="Pivot rotation mode">
                    <button type="button" class="camp-submode-btn ${pMode === 0 ? 'is-active' : ''}" data-pivot-mode="0">90° CW</button>
                    ${(slot.sup & SUP.PRECISION) ? `<button type="button" class="camp-submode-btn ${pMode === 2 ? 'is-active' : ''}" data-pivot-mode="2">180°</button>` : ''}
                    ${(slot.sup & SUP.REFLECTION) ? `<button type="button" class="camp-submode-btn ${pMode === 1 ? 'is-active' : ''}" data-pivot-mode="1">Flip H</button>` : ''}
                    ${hasSleightGlove ? `<button type="button" class="camp-submode-btn camp-sleight-btn ${pMode === 3 ? 'is-active' : ''}" data-pivot-mode="3">${friendIcon(FRIENDS.isa, 'skill', 14)} ${esc(t('sleightSwap'))}</button>` : ''}
                  </div>
                `;
            }
            if (showExchReflect) {
                return `
                  <div class="camp-submode-row" role="group" aria-label="Exchange reflection mode">
                    <button type="button" class="camp-submode-btn ${pMode === 0 ? 'is-active' : ''}" data-pivot-mode="0">Swap</button>
                    <button type="button" class="camp-submode-btn ${pMode === 1 ? 'is-active' : ''}" data-pivot-mode="1">Swap + Flip H</button>
                  </div>
                `;
            }
            return '';
        };
        let activeSubmodeHtml = '';

        const skillButtonsHtml = skillSlots.map((slot) => {
            const def = SKILL_BY_WASM_ID[slot.wasmId];
            const sName = def ? loc(def.name, lang) : `Skill ${slot.wasmId}`;
            const skIconHtml = def ? pixelIcon(`skill_${def.id}`, { size: 22 }) : pixelIcon('ui_star', { size: 22 });
            const isTargeting = state.targeting?.kind === 'skill' && state.targeting.slotIndex === slot.idx;
            const supNames = SUPPORT_LIST
                .filter((g) => ((slot.sup || 0) & g.wasmFlag) !== 0)
                .map((g) => loc(g.name, lang));
            let reason = '';
            if (!slot.canCast) {
                if (st.castThisTurn) reason = lang === 'it' ? '1/turno' : '1/turn';
                else if (castsLeft <= 0) reason = lang === 'it' ? '0 lanci' : 'No casts';
                else if ((st.energy || 0) < (slot.cost || 1)) reason = lang === 'it' ? 'Energia bassa' : 'Low energy';
                else reason = lang === 'it' ? 'Usata' : 'Used';
            }
            const submodeRow = isTargeting ? renderSubmodeRow(slot) : '';
            if (submodeRow) activeSubmodeHtml = submodeRow;

            return `
              <button type="button"
                class="camp-skill-btn ${isTargeting ? 'is-targeting' : ''}"
                data-cast-slot="${slot.idx}"
                aria-pressed="${isTargeting ? 'true' : 'false'}"
                ${slot.canCast || isTargeting ? '' : 'disabled'}>
                <span class="camp-skill-top">
                  <span class="camp-skill-name" style="display:inline-flex;align-items:center;gap:7px;">${skIconHtml}<span>${esc(sName)}</span></span>
                  <span class="camp-skill-cost" style="display:inline-flex;align-items:center;gap:3px;">${slot.cost ?? def?.baseCost ?? 2}${pixelIcon('ui_energy', { size: 14 })}</span>
                </span>
                <span class="camp-skill-sub">
                  <span>${supNames.length > 0 ? esc(supNames.join(' · ')) : esc(loc(def?.shortDesc, lang))}</span>
                  ${reason ? `<span class="camp-mono">${esc(reason)}</span>` : ''}
                </span>
              </button>
              ${submodeRow}
            `;
        }).join('');

        // Signature Verb
        let verbHtml = '';
        if (st.hasHold) {
            const hasHeld = st.holdPiece !== 255 && st.holdPiece != null;
            const holdTargeting = state.targeting?.kind === 'hold';
            verbHtml = `
              <div class="camp-verb-box camp-verb-hold">
                <div class="camp-verb-main">
                  <span class="bb-label">${esc(ct(lang, 'holdBtn'))}</span>
                  <div class="camp-verb-held">${hasHeld ? renderPieceSvg(pieces, st.holdPiece, st.holdColor, theme, 9) : `<span class="camp-pill">${esc(t('emptySlot'))}</span>`}</div>
                </div>
                <button type="button" class="bb-btn bb-btn-sm ${holdTargeting ? 'bb-btn-primary' : 'bb-btn-secondary'}" id="campHoldBtn" ${st.holdUsedThisTray ? 'disabled' : ''}>
                  ${holdTargeting ? esc(t('cancel')) : `${pixelIcon('ui_hold', { size: 18 })} ${esc(ct(lang, 'holdBtn'))}`}
                </button>
                <span class="bb-sublabel camp-verb-hint">${st.holdUsedThisTray ? (lang === 'it' ? 'Usata in questo set' : 'Used this tray') : (lang === 'it' ? 'Tocca per scambiare' : 'Tap to swap tray piece')}</span>
              </div>
            `;
        } else if (st.hasRedeal) {
            const altSvgs = (st.redealTray || []).map((pid, idx) => {
                const used = ((st.remainingMask ?? 7) & (1 << idx)) === 0;
                return `<span style="${used ? 'opacity:0.28;filter:grayscale(1);' : ''}">${renderPieceSvg(pieces, pid, st.redealColors?.[idx] || 0, theme, 8)}</span>`;
            }).join('');
            verbHtml = `
              <div class="camp-verb-box" style="flex-direction:column;align-items:stretch;">
                <div class="camp-row">
                  <span class="bb-label">${esc(ct(lang, 'redealBtn'))} (1/enc)</span>
                  <button type="button" class="bb-btn bb-btn-sm bb-btn-primary" id="campRedealBtn" ${st.redealUsed ? 'disabled' : ''}>
                    ${st.redealUsed ? esc(t('redealUsed')) : `${pixelIcon('ui_redeal', { size: 18 })} ${esc(ct(lang, 'redealBtn'))}`}
                  </button>
                </div>
                ${!st.redealUsed ? `<div class="camp-inline" style="justify-content:space-around;">${altSvgs}</div>` : ''}
              </div>
            `;
        }

        // Next-Tray Preview Strip
        const previewCount = st.previewCount || 0;
        const previewSlotsHtml = [0, 1, 2].map((i) => {
            if (i < previewCount) {
                return `<div class="camp-mini-piece-slot">${renderPieceSvg(pieces, st.nextTray?.[i], st.nextTrayColors?.[i] || 0, theme, 10)}</div>`;
            }
            const reqRank = (i + 1) * 2;
            return `<div class="camp-mini-piece-slot is-locked">${pixelIcon('ui_lock', { size: 16 })}<span>${esc(t('unlockAtInsight'))} ${reqRank}</span></div>`;
        }).join('');

        // Rival Mini-Board Panel
        let rivalHtml = '';
        if (state.rival) {
            const rv = state.rival;
            const rivalFriend = FRIEND_RIVAL_KINDS.has(st.bossKind) ? friendForKind(st.bossKind) : null;
            const ferdiProfile = st.bossKind === BOSS.FERDI ? safeAiProfile() : null;
            const aiPers = node.aiPersonality ?? (st.bossKind === BOSS.PIT_BOSS ? AI.RELIC : st.bossKind === BOSS.MIRROR_DEALER ? AI.COMBO : AI.GREEDY);
            const pers = ferdiProfile && FERDI_MASKS[ferdiProfile.personality]
                ? { name: `🎭 ${loc(FERDI_MASKS[ferdiProfile.personality], lang)}`, tip: aiPersonalityInfo(ferdiProfile.personality, lang).tip }
                : aiPersonalityInfo(aiPers, lang);
            const rivalPortraitId = st.bossKind === BOSS.PIT_BOSS
                ? 'pit_boss'
                : st.bossKind === BOSS.MIRROR_DEALER
                    ? 'mirror_dealer'
                    : 'rival';
            const rivalName = rivalFriend
                ? loc(node.name, lang, friendName(rivalFriend, lang))
                : loc(node.name, lang, ct(lang, 'rivalLabel'));
            const rivalPortraitHtml = rivalFriend
                ? friendPortrait(rivalFriend, 38, friendName(rivalFriend, lang))
                : pixelPortrait(rivalPortraitId, { size: 36, alt: rivalName });
            const potVal = st.bossKind === BOSS.STEFANO && st.boss?.arg === 7
                ? 400
                : (st.bossKind === BOSS.STEFANO && st.boss?.arg === 9 ? 750 : 250);
            const potText = st.contestedClaimed
                ? t('potClaimed')
                : `R${(st.contestedRow ?? 0) + 1} / C${(st.contestedCol ?? 0) + 1} · +${potVal} ${ct(lang, 'contestedPot')}`;
            rivalHtml = `
              <div class="camp-card camp-rival-card ${state.rivalPulse ? 'is-rival-moved' : ''} ${rivalFriend ? 'is-friend' : ''}" ${rivalFriend ? `style="--friend-accent:${esc(rivalFriend.accent)};"` : ''}>
                <div class="camp-row" style="flex-wrap:nowrap;">
                  <div class="camp-inline" style="gap:8px;min-width:0;flex:1;">
                    <span class="camp-portrait-frame camp-portrait-sm">${rivalPortraitHtml}</span>
                    <div style="min-width:0;display:flex;flex-direction:column;gap:2px;">
                      <span class="bb-label" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${esc(rivalName)}</span>
                      <span class="camp-pill camp-pill-danger" style="width:fit-content;" title="${esc(pers.tip)}">${esc(pers.name)}</span>
                    </div>
                  </div>
                </div>
                <div class="camp-rival-layout">
                  <canvas class="camp-rival-canvas" width="144" height="144" aria-label="Rival live board"></canvas>
                  <div style="width:100%;display:flex;flex-direction:column;gap:6px;">
                    <div class="camp-rival-scores">
                      <div><span class="bb-sublabel">${esc(ct(lang, 'youLabel'))}</span><strong>${st.score || 0}</strong></div>
                      <span class="camp-muted">vs</span>
                      <div><span class="bb-sublabel">${esc(ct(lang, 'rivalLabel'))}</span><strong class="camp-rival-score-val">${rivalEffectiveScore()}${rivalBonusHtml()}</strong></div>
                    </div>
                    <div class="camp-pot-pill">${esc(potText)}</div>
                  </div>
                </div>
              </div>
            `;
        }

        const targetingBannerHtml = state.targeting
            ? `<div class="camp-targeting-banner">
                <span>${esc(state.targeting.kind === 'hold'
                    ? t('targetHoldPrompt')
                    : state.targeting.kind === 'chaos_reroll'
                        ? t('targetChaosPrompt')
                        : state.targeting.targetMode === 'tray' ? t('targetTrayPrompt') : t('targetBoardPrompt'))}</span>
                <button type="button" class="bb-btn bb-btn-ghost bb-btn-sm" data-cancel-target>${esc(t('cancel'))}</button>
              </div>`
            : '';

        // Ferdi's Chaos Die (Signature Unique): 1/encounter guaranteed-fitting tray reroll
        const chaosBtnLabel = chaosTargeting ? esc(t('cancel')) : esc(t('chaosReroll'));
        const chaosIcon = friendIcon(FRIENDS.ferdi, 'skill', 18) || pixelIcon('chip_chaos', { size: 18 });
        const chaosDeskHtml = st.canChaosReroll
            ? `<button type="button" class="bb-btn bb-btn-sm bb-btn-full camp-chaos-btn ${chaosTargeting ? 'bb-btn-primary is-targeting' : 'bb-btn-secondary'}" id="campChaosRerollBtn" aria-pressed="${chaosTargeting ? 'true' : 'false'}" ${lockedNow ? 'disabled' : ''}>${chaosIcon} ${chaosBtnLabel}</button>`
            : '';
        const chaosMobileHtml = st.canChaosReroll
            ? `<button type="button" class="camp-mobile-skill-btn camp-chaos-btn ${chaosTargeting ? 'is-targeting' : ''}" id="campMobileChaosRerollBtn" aria-pressed="${chaosTargeting ? 'true' : 'false'}" ${lockedNow ? 'disabled' : ''}>${chaosIcon}<span>${chaosBtnLabel}</span></button>`
            : '';

        // Check if board has NO legal placement right now (alive ONLY because Hold/Redeal/Skill can rescue!)
        let anyPieceFits = true;
        if (st.outcome === OUTCOME.PLAYING && (st.remainingMask || 0) !== 0) {
            anyPieceFits = false;
            outerFit:
            for (let s = 0; s < 3; s++) {
                if ((st.remainingMask & (1 << s)) === 0) continue;
                const p = pieces[st.tray?.[s]];
                if (!p) continue;
                for (let py = 0; py <= 8 - p.height; py++) {
                    for (let px = 0; px <= 8 - p.width; px++) {
                        if (bridge.preview(s, px, py)?.valid) {
                            anyPieceFits = true;
                            break outerFit;
                        }
                    }
                }
            }
        }
        const rescueBannerHtml = !anyPieceFits
            ? `<div class="camp-targeting-banner camp-rescue-banner" role="status">
                 <span style="display:inline-flex;align-items:center;gap:6px;">
                   ${pixelIcon('ui_energy', { size: 16 })}
                   ${esc(lang === 'it' ? 'Griglia bloccata — usa Riserva o un’Abilità!' : 'No piece fits — use Hold or a Skill to rescue!')}
                 </span>
               </div>`
            : '';

        // Right Desktop HUD
        if (rightHudEl) {
            rightHudEl.innerHTML = `
              <div class="camp-card camp-card-brass">
                <div class="camp-row">
                  <span class="bb-label" style="display:inline-flex;align-items:center;gap:5px;">${pixelIcon('ui_energy', { size: 16 })} ${esc(ct(lang, 'energyLabel', st.energy || 0, st.maxEnergy || 6))}</span>
                  <span class="camp-pill camp-pill-gold camp-mono">${castsBadgeHtml}</span>
                </div>
                <div class="camp-energy-row">
                  <div class="camp-energy-pips ${energyFull ? 'is-full' : ''}" aria-hidden="true">${energyPips}</div>
                  ${(st.overflowShards || 0) > 0 ? `<span class="camp-pill camp-pill-mint camp-mono">+${st.overflowShards} ${pixelIcon('ui_shard', { size: 14 })}</span>` : ''}
                </div>
                ${rescueBannerHtml}
                ${targetingBannerHtml}
                <div class="camp-skill-list">${skillButtonsHtml}</div>
                ${chaosDeskHtml}
                ${verbHtml}
              </div>
              <div class="camp-card">
                <div class="camp-row">
                  <span class="bb-label">${esc(ct(lang, 'nextTrayLabel'))}</span>
                  <span class="camp-muted camp-mono" style="font-size:0.74rem;">${previewCount}/3</span>
                </div>
                <div class="camp-mini-piece-strip">${previewSlotsHtml}</div>
              </div>
              ${rivalHtml}
            `;
        }

        // Compact Mobile Top HUD — Living 16-Bit RPG Combat Stage + ultra-tight score strip!
        if (mobileHudEl && (monster || isFriendBossKind(st.bossKind))) {
            const objShort = passedTowardJackpot
                ? `${pixelIcon('ui_check', { size: 12 })} ${st.objectiveValue}/${st.jackpotTarget}`
                : `${prog.cur}/${prog.pass}`;
            mobileHudEl.innerHTML = `
              <div class="camp-mobile-hud is-friend is-combat-stage">
                ${renderCombatStage(st, lang, { compact: true })}
                <div class="camp-mhud-line">
                  <span class="score-pair"><b>PTS ${st.score || 0}</b> × <b>MULT ${fmtMult(st.multQuarter)}</b></span>
                  <span class="camp-pill camp-mono">${movesLeft} ${lang === 'it' ? 'mosse' : 'moves'}</span>
                  <span class="camp-mhud-obj camp-mono" title="${esc(objectiveLabel(st.objectiveKind, lang))}">${objShort}</span>
                </div>
              </div>
            `;
        } else if (mobileHudEl) {
            const mobileMovesText = `${movesLeft} ${lang === 'it' ? 'mosse' : 'moves'}`;
            const mobileObjHtml = passedTowardJackpot
                ? `<span class="camp-inline" style="gap:4px;">
                     <span class="camp-pill camp-pill-mint" style="padding:1px 6px;font-size:0.66rem;">${pixelIcon('ui_check', { size: 12 })} PASS</span>
                     <span style="font-size:0.74rem;font-weight:800;">${esc(ct(lang, 'jackpotTarget'))}: ${st.objectiveValue}/${st.jackpotTarget}</span>
                   </span>`
                : `<span style="font-size:0.74rem;font-weight:800;">${esc(objectiveLabel(st.objectiveKind, lang))}: ${prog.cur}/${prog.pass}</span>`;
            mobileHudEl.innerHTML = `
              <div class="camp-mobile-hud">
                <div class="camp-row">
                  <div class="camp-inline">
                    <span class="score-pair"><b>PTS ${st.score || 0}</b> × <b>MULT ${fmtMult(st.multQuarter)}</b></span>
                    <span class="camp-pill camp-mono">${esc(mobileMovesText)}</span>
                    ${state.rival ? `<span class="camp-pill camp-pill-danger camp-mono ${state.rivalPulse ? 'is-rival-moved' : ''}">${pixelIcon('node_rival', { size: 14 })} ${rivalEffectiveScore()}${rivalBonusHtml()}</span>` : ''}
                  </div>
                  ${mobileRetreat()}
                </div>
                <div class="camp-row">
                  ${mobileObjHtml}
                  ${st.bossKind === BOSS.ROULETTE_QUEEN ? `<span class="camp-hot-quad ${state.quadrantPulse ? 'is-shifting' : ''}" style="padding:2px 6px;font-size:0.7rem;">${QUADRANT_NAMES[st.hotQuadrant] || 'TL'} 2×</span>` : ''}
                </div>
                <div class="camp-obj-bar-wrap" style="height:8px;" aria-hidden="true">
                  <div class="camp-obj-bar-fill" style="width:${prog.pct}%;"></div>
                  <span class="camp-obj-tick" style="left:${prog.passTickPct}%;"></span>
                </div>
              </div>
            `;
        }

        // Compact Full-Width Mobile Bottom Action Dock
        if (mobileBarEl) {
            const mSkills = skillSlots.map((slot) => {
                const def = SKILL_BY_WASM_ID[slot.wasmId];
                const sName = def ? loc(def.name, lang) : `Skill ${slot.wasmId}`;
                const skIconHtml = def ? pixelIcon(`skill_${def.id}`, { size: 20 }) : pixelIcon('ui_star', { size: 20 });
                const isT = state.targeting?.kind === 'skill' && state.targeting.slotIndex === slot.idx;
                return `
                  <button type="button"
                    class="camp-mobile-skill-btn ${isT ? 'is-targeting' : ''}"
                    data-skill="${esc(def?.id || '')}" data-cast-slot="${slot.idx}"
                    ${slot.canCast || isT ? '' : 'disabled'}>
                    <span style="display:inline-flex;align-items:center;gap:5px;">${skIconHtml}<span>${esc(sName)}</span></span>
                    <span class="camp-mono" style="font-size:0.7rem;display:inline-flex;align-items:center;gap:2px;">${slot.cost ?? def?.baseCost ?? 2}${pixelIcon('ui_energy', { size: 13 })}</span>
                  </button>
                `;
            }).join('');

            const mVerb = st.hasHold
                ? `<button type="button" class="camp-mobile-skill-btn ${state.targeting?.kind === 'hold' ? 'is-targeting' : ''}" id="campMobileHoldBtn" ${st.holdUsedThisTray ? 'disabled' : ''}>${pixelIcon('ui_hold', { size: 20 })}<span>${esc(ct(lang, 'holdBtn'))}</span></button>`
                : st.hasRedeal
                    ? `<button type="button" class="camp-mobile-skill-btn" id="campMobileRedealBtn" ${st.redealUsed ? 'disabled' : ''}>${pixelIcon('ui_redeal', { size: 20 })}<span>${esc(ct(lang, 'redealBtn'))}</span></button>`
                    : '';

            mobileBarEl.innerHTML = `
              <div class="camp-mobile-bar camp-mobile-dock">
                <div class="camp-row">
                  <span class="camp-mono" style="font-size:0.76rem;font-weight:800;display:inline-flex;align-items:center;gap:4px;">${pixelIcon('ui_energy', { size: 15 })} ${st.energy || 0}/${st.maxEnergy || 6}</span>
                  <div class="camp-energy-pips ${energyFull ? 'is-full' : ''}" aria-hidden="true">${energyPips}</div>
                  <span class="camp-pill camp-pill-gold camp-mono">${castsBadgeHtml}</span>
                </div>
                ${targetingBannerHtml || rescueBannerHtml}
                ${activeSubmodeHtml}
                <div class="camp-mobile-skill-row">
                  ${mSkills}
                  ${mVerb}
                  ${chaosMobileHtml}
                </div>
              </div>
            `;
        }

        bindEncounterHudEvents();
        drawRivalCanvases();
        // One-shot juice flags are consumed after a single render so pulses never replay on hover/re-render.
        state.rivalPulse = false;
        state.quadrantPulse = false;
    }

    function bindEncounterHudEvents() {
        const bindRoot = (el) => {
            if (!el) return;
            el.querySelectorAll('[data-cast-slot]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    toggleSkillTargeting(Number(btn.getAttribute('data-cast-slot')));
                });
            });
            el.querySelectorAll('[data-pivot-mode]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    if (state.targeting?.kind === 'skill') {
                        state.targeting.pivotMode = Number(btn.getAttribute('data-pivot-mode'));
                        renderEncounterHud();
                    }
                });
            });
            el.querySelectorAll('[data-cancel-target]').forEach((btn) => {
                btn.addEventListener('click', () => handleSkillCancel());
            });
            el.querySelector('#campHoldBtn')?.addEventListener('click', toggleHoldTargeting);
            el.querySelector('#campMobileHoldBtn')?.addEventListener('click', toggleHoldTargeting);
            el.querySelector('#campRedealBtn')?.addEventListener('click', executeRedeal);
            el.querySelector('#campMobileRedealBtn')?.addEventListener('click', executeRedeal);
            el.querySelector('#campRetreatBtn')?.addEventListener('click', promptRetreat);
            el.querySelector('#campMobileRetreatBtn')?.addEventListener('click', promptRetreat);
            el.querySelector('#campChaosRerollBtn')?.addEventListener('click', toggleChaosTargeting);
            el.querySelector('#campMobileChaosRerollBtn')?.addEventListener('click', toggleChaosTargeting);
        };
        bindRoot(leftHudEl);
        bindRoot(rightHudEl);
        bindRoot(mobileHudEl);
        bindRoot(mobileBarEl);
    }

    function promptRetreat() {
        if (state.encounterResolved) {
            renderHub();
            return;
        }
        const isFreeRetreat = !!(state.activeNode?.isExhibition || state.activeNode?.isEndless);
        const lang = getLang(host);
        state.modal = { type: 'retreat' };
        openModalHtml(`
          <div class="camp-modal-backdrop" id="campModalBackdrop">
            <div class="camp-modal" role="dialog" aria-modal="true" aria-labelledby="campRetreatTitle">
              <h2 class="camp-h2" id="campRetreatTitle">${esc(t('retreat'))}</h2>
              <p class="camp-muted">${esc(isFreeRetreat ? t('retreatExhibition') : t('retreatConfirm'))}</p>
              <div class="camp-row camp-modal-foot">
                <button type="button" class="bb-btn bb-btn-ghost" id="campRetreatCancel">${esc(t('cancel'))}</button>
                <button type="button" class="bb-btn bb-btn-secondary" id="campRetreatMenu">☰ ${lang === 'it' ? 'Menu' : 'Menu'}</button>
                <button type="button" class="bb-btn bb-btn-primary" id="campRetreatOk">${esc(t('retreat'))}</button>
              </div>
            </div>
          </div>
        `, (root) => {
            root.querySelector('#campRetreatCancel')?.addEventListener('click', closeModal);
            root.querySelector('#campRetreatMenu')?.addEventListener('click', () => {
                closeModal();
                host.openMenu?.();
            });
            root.querySelector('#campModalBackdrop')?.addEventListener('click', (e) => {
                if (e.target.id === 'campModalBackdrop') closeModal();
            });
            root.querySelector('#campRetreatOk')?.addEventListener('click', () => {
                closeModal();
                if (!isFreeRetreat) applyChipLoss();
                renderHub();
            });
        });
    }

    // =========================================================================
    // 6. Skill Targeting, Casting, Hold, Redeal & Placements
    // =========================================================================

    function toggleSkillTargeting(slotIndex) {
        if (state.rivalBusy || state.encounterResolved || state.coach.active) return;
        const st = state.player;
        if (!st) return;
        if (state.targeting?.kind === 'skill' && state.targeting.slotIndex === slotIndex) {
            handleSkillCancel();
            return;
        }
        const skillId = slotIndex === 0 ? st.skillA : st.skillB;
        const supports = slotIndex === 0 ? st.skillASup : st.skillBSup;
        const canCast = slotIndex === 0 ? st.canCastA : st.canCastB;
        if (!canCast || !skillId) return;

        host.input?.clearInteraction?.();
        state.targeting = {
            kind: 'skill',
            slotIndex,
            skillId,
            supports: supports || 0,
            targetMode: TRAY_SKILLS.has(skillId) ? 'tray' : 'board',
            pivotMode: 0,
            hoverCell: null,
            hoverSlot: -1,
        };
        state.skillPreview = null;
        host.sound?.playPickup?.();
        syncBoardView();
        renderEncounterHud();
    }

    function toggleHoldTargeting() {
        if (state.rivalBusy || state.encounterResolved || state.coach.active) return;
        const st = state.player;
        if (!st || !st.hasHold || st.holdUsedThisTray) return;
        if (state.targeting?.kind === 'hold') {
            handleSkillCancel();
            return;
        }
        host.input?.clearInteraction?.();
        state.targeting = { kind: 'hold', targetMode: 'tray', hoverSlot: -1 };
        state.skillPreview = null;
        host.sound?.playPickup?.();
        syncBoardView();
        renderEncounterHud();
    }

    // Ferdi's Chaos Die: arm tray targeting, then bridge.useChaosReroll(slot) on tray tap.
    function toggleChaosTargeting() {
        if (state.rivalBusy || state.encounterResolved || state.coach.active) return;
        const st = state.player;
        if (!st || !st.canChaosReroll) return;
        if (state.targeting?.kind === 'chaos_reroll') {
            handleSkillCancel();
            return;
        }
        host.input?.clearInteraction?.();
        state.targeting = { kind: 'chaos_reroll', targetMode: 'tray', hoverSlot: -1 };
        state.skillPreview = null;
        host.sound?.playPickup?.();
        syncBoardView();
        renderEncounterHud();
    }

    function executeRedeal() {
        if (state.rivalBusy || state.encounterResolved || state.coach.active) return;
        const st = state.player;
        if (!st || !st.hasRedeal || st.redealUsed) return;
        const res = bridge.useRedeal();
        if (res?.ok) {
            state.player = res.player;
            host.sound?.playCardFlip?.('magic');
            host.renderer?.triggerDealSway?.();
            host.spawnFloatText?.('REDEAL!', 'gold');
            syncBoardView();
            renderEncounterHud();
            checkEncounterOutcome();
        }
    }

    function handleSkillBoardHover(cell) {
        if (!state.targeting || state.targeting.kind !== 'skill' || state.targeting.targetMode !== 'board') return;
        state.targeting.hoverCell = cell;
        if (!cell) {
            state.skillPreview = null;
        } else {
            const raw = computeSkillTargetPreview(
                state.player,
                state.targeting.skillId,
                state.targeting.supports,
                cell,
                host.core.pieces,
            );
            state.skillPreview = raw
                ? {
                    skillId: raw.skillId,
                    cells: raw.primaryCells,
                    extraCells: raw.extraCells,
                    gildedEdgeCells: raw.gildedEdgeCells,
                    blockedCells: raw.protectedRelicCells,
                    clearedRows: raw.clearedRows,
                    clearedCols: raw.clearedCols,
                    allClear: false,
                }
                : null;
        }
        syncBoardView();
    }

    function handleSkillBoardTap(x, y) {
        if (!state.targeting || state.targeting.kind !== 'skill' || state.targeting.targetMode !== 'board') return;
        const { slotIndex, skillId } = state.targeting;
        const prevColors = state.player?.cellColors ? new Uint8Array(state.player.cellColors) : null;
        const prevRelics = state.player?.relicsCleared || 0;
        const prevRelicLo = state.player?.relicsLo | 0;
        const prevRelicHi = state.player?.relicsHi | 0;
        const ax = (skillId === SKILL.DETONATE || skillId === SKILL.MIDAS) ? Math.min(6, x) : x;
        const ay = (skillId === SKILL.DETONATE || skillId === SKILL.MIDAS) ? Math.min(6, y) : y;

        const res = bridge.castSkill(slotIndex, ax, ay);
        if (!res || !res.valid) {
            host.sound?.playCancel?.();
            return;
        }
        const castPreview = state.skillPreview;
        const prevSnap = state.player;
        state.player = res.player;
        if (res.rival) state.rival = res.rival;
        state.targeting = null;
        state.skillPreview = null;
        dispatchBossEvents(prevSnap, state.player);
        const skKey = SKILL_BY_WASM_ID[skillId]?.id || 'mortar';
        host.sound?.playSkillCast?.(skKey);
        if (skKey === 'detonate' || skKey === 'chisel' || skKey === 'mortar' || skKey === 'midas') {
            const fxCells = [
                ...(castPreview?.cells || []),
                ...(castPreview?.extraCells || []),
                ...(castPreview?.gildedEdgeCells || []),
            ];
            fx(skKey, fxCells.length ? fxCells : [[ax, ay]], {
                x: ax,
                y: ay,
                skillId,
                lines: res.lines || 0,
            });
        }

        if (res.lines > 0) {
            host.pulseBattleClear?.(res.lines, state.battleTheme?.fxColor);
            host.renderer?.triggerPlacementEffects?.({
                placedMaskLo: 0,
                placedMaskHi: 0,
                clearedMaskLo: res.clearedMaskLo || 0,
                clearedMaskHi: res.clearedMaskHi || 0,
                clearedRows: res.clearedRows || 0,
                clearedCols: res.clearedCols || 0,
                cellColorsBefore: prevColors,
                lines: res.lines,
                streak: state.player.streak || 0,
                allClear: !!res.allClear,
            });
            host.sound?.playClear?.(res.lines, state.player.streak || 1, !!res.allClear);
        }
        if ((state.player.relicsCleared || 0) > prevRelics) {
            host.sound?.playRelicCrack?.();
            fx('relic_crack', maskDiffCells(prevRelicLo, prevRelicHi, state.player.relicsLo, state.player.relicsHi), {
                count: (state.player.relicsCleared || 0) - prevRelics,
                source: 'skill',
            });
        }
        if (res.potClaimed) {
            const potDelta = Math.max(0, (state.player.potScore || 0) - (prevSnap?.potScore || 0)) || 250;
            host.sound?.playPotClaim?.();
            host.spawnFloatText?.(`+${potDelta} POT!`, 'gold');
            fx('pot_claim', [], { by: 'player', row: prevSnap?.contestedRow ?? -1, col: prevSnap?.contestedCol ?? -1 });
        } else if (res.bossDamage > 0) {
            host.spawnFloatText?.(`-${res.bossDamage} BOSS HP`, 'mult');
        } else if (res.pointsGained > 0) {
            host.spawnFloatText?.(`+${res.pointsGained}`, res.lines >= 2 ? 'gold' : 'default');
        }
        if (res.earnedFourthCast) {
            host.spawnFloatText?.('+1 BONUS CAST', 'gold');
        }
        const prevHpSkill = computeCombatHp(prevSnap);
        const nextHpSkill = computeCombatHp(state.player);
        const skillDmg = Math.max(0, prevHpSkill.cur - nextHpSkill.cur);
        triggerCombatExchange({
            heroState: 'attack',
            enemyState: nextHpSkill.cur === 0 ? 'ko' : 'hurt',
            vfxKind: nextHpSkill.cur === 0 ? 'ko' : 'void',
            dmgText: skillDmg > 0 ? `-${skillDmg}!` : 'SKILL!',
            dmgTone: 'skill',
            prevHpPct: prevHpSkill.pct,
            keepFinal: nextHpSkill.cur === 0,
        });
        syncBoardView();
        renderEncounterHud();
        checkEncounterOutcome();
    }

    function handleSkillTrayHover(slot) {
        if (!state.targeting || state.targeting.targetMode !== 'tray') return;
        const nextSlot = typeof slot === 'number' ? slot : -1;
        if (state.targeting.hoverSlot === nextSlot) return;
        state.targeting.hoverSlot = nextSlot;
        syncBoardView();
    }

    function handleSkillTrayTap(slot) {
        if (!state.targeting || state.targeting.targetMode !== 'tray') return;
        if (state.targeting.kind === 'hold') {
            const res = bridge.useHold(slot);
            if (!res?.ok) {
                host.sound?.playCancel?.();
                return;
            }
            state.player = res.player;
            state.targeting = null;
            state.skillPreview = null;
            host.sound?.playCardFlip?.('normal');
            host.spawnFloatText?.('HOLD SWAP', 'default');
            syncBoardView();
            renderEncounterHud();
            checkEncounterOutcome();
            return;
        }

        if (state.targeting.kind === 'chaos_reroll') {
            const prevSnap = state.player;
            const res = bridge.useChaosReroll(slot);
            if (!res?.ok) {
                host.sound?.playCancel?.();
                return;
            }
            state.player = res.player;
            state.targeting = null;
            state.skillPreview = null;
            fx('chaos_wheel', [], { reroll: true, slot });
            try {
                host.sound?.playFriendCue?.('wildcard');
            } catch {
                // ignore audio failures
            }
            host.spawnFloatText?.(getLang(host) === 'it' ? 'TIRO DEL CAOS!' : 'CHAOS REROLL!', 'gold');
            host.renderer?.triggerDealSway?.();
            syncBoardView();
            renderEncounterHud();
            checkEncounterOutcome();
            return;
        }

        const { slotIndex, skillId, pivotMode } = state.targeting;
        const res = bridge.castSkill(slotIndex, slot, pivotMode || 0);
        if (!res || !res.valid) {
            host.sound?.playCancel?.();
            return;
        }
        const prevSnap = state.player;
        state.player = res.player;
        state.targeting = null;
        state.skillPreview = null;
        dispatchBossEvents(prevSnap, state.player);
        host.sound?.playSkillCast?.(SKILL_BY_WASM_ID[skillId]?.id || 'pivot');
        const prevHpSkill = computeCombatHp(prevSnap);
        const nextHpSkill = computeCombatHp(state.player);
        const skillDmg = Math.max(0, prevHpSkill.cur - nextHpSkill.cur);
        triggerCombatExchange({
            heroState: 'attack',
            enemyState: nextHpSkill.cur === 0 ? 'ko' : 'hurt',
            vfxKind: nextHpSkill.cur === 0 ? 'ko' : 'void',
            dmgText: skillDmg > 0 ? `-${skillDmg}!` : 'SKILL!',
            dmgTone: 'skill',
            prevHpPct: prevHpSkill.pct,
            keepFinal: nextHpSkill.cur === 0,
        });
        syncBoardView();
        renderEncounterHud();
        checkEncounterOutcome();
    }

    function handleSkillCancel() {
        if (!state.targeting) return;
        state.targeting = null;
        state.skillPreview = null;
        host.sound?.playCancel?.();
        syncBoardView();
        renderEncounterHud();
    }

    function handlePreview(slot, x, y) {
        if (!state.player || state.rivalBusy || state.encounterResolved) return null;
        return bridge.preview(slot, x, y);
    }

    async function handlePlace(slot, x, y) {
        if (!state.player || state.rivalBusy || state.encounterResolved || state.coach.active) return null;
        const gen = encounterGen;
        const prev = state.player;
        const prevColors = prev.cellColors ? new Uint8Array(prev.cellColors) : null;
        const prevRelics = prev.relicsCleared || 0;
        const piece = host.core.pieces[prev.tray[slot]];
        let placedMaskLo = 0;
        let placedMaskHi = 0;
        if (piece) {
            for (const [dx, dy] of piece.coords) {
                const bit = (y + dy) * 8 + (x + dx);
                if (bit < 32) placedMaskLo |= (1 << bit);
                else placedMaskHi |= (1 << (bit - 32));
            }
        }

        const res = bridge.place(slot, x, y);
        const out = res?.outcome;
        if (!out || !out.valid) return res;

        const prevHp = computeCombatHp(prev);
        state.player = res.player;
        if (res.rival) state.rival = res.rival;
        const nextHp = computeCombatHp(state.player);
        const hpDmg = Math.max(0, prevHp.cur - nextHp.cur);
        const displayDmg = hpDmg > 0 ? hpDmg : (out.bossDamage || out.pointsGained || 0);
        if (hpDmg > 0 || (out.lines || 0) > 0 || out.bossDamage > 0) {
            const koNow = nextHp.cur === 0 && prevHp.cur > 0;
            const vfxKind = koNow ? 'ko'
                : ((out.lines || 0) >= 3 || out.allClear) ? 'lightning'
                    : (out.lines || 0) === 2 ? 'fire'
                        : out.potClaimed ? 'star' : 'slash';
            const dmgText = koNow
                ? 'KO!!'
                : (out.lines >= 2 ? `CRIT -${displayDmg}!` : `-${displayDmg}`);
            triggerCombatExchange({
                heroState: 'attack',
                enemyState: koNow ? 'ko' : 'hurt',
                vfxKind,
                dmgText,
                dmgTone: koNow ? 'ko' : (out.lines >= 2 ? 'crit' : 'hit'),
                prevHpPct: prevHp.pct,
                keepFinal: koNow,
            });
            if ((out.lines || 0) > 0) {
                host.pulseBattleClear?.(out.lines, state.battleTheme?.fxColor);
            }
        }
        dispatchBossEvents(prev, state.player);
        if (state.player.bossKind === BOSS.MATY) resetMatyTimer();

        if (state.player.bossKind === BOSS.ROULETTE_QUEEN
            && (state.player.hotQuadrant ?? -1) >= 0
            && (prev.hotQuadrant ?? -1) >= 0
            && state.player.hotQuadrant !== prev.hotQuadrant) {
            state.quadrantPulse = true;
            fx('quadrant_shift', [], { quadrant: state.player.hotQuadrant, prevQuadrant: prev.hotQuadrant });
        }
        host.renderer?.triggerPlacementEffects?.({
            placedMaskLo,
            placedMaskHi,
            clearedMaskLo: out.clearedMaskLo || 0,
            clearedMaskHi: out.clearedMaskHi || 0,
            clearedRows: out.clearedRows || 0,
            clearedCols: out.clearedCols || 0,
            cellColorsBefore: prevColors,
            lines: out.lines || 0,
            streak: state.player.streak || 0,
            allClear: !!out.allClear,
        });

        if (out.lines > 0) {
            host.sound?.playClear?.(out.lines, state.player.streak || 1, !!out.allClear);
        } else {
            host.sound?.playPlace?.();
        }
        if ((state.player.relicsCleared || 0) > prevRelics) {
            host.sound?.playRelicCrack?.();
            host.spawnFloatText?.('RELIC CRACKED!', 'gold');
            fx('relic_crack', maskDiffCells(prev.relicsLo, prev.relicsHi, state.player.relicsLo, state.player.relicsHi), {
                count: (state.player.relicsCleared || 0) - prevRelics,
                source: 'place',
            });
        }
        if (out.potClaimed) {
            const potDelta = Math.max(0, (state.player.potScore || 0) - (prev.potScore || 0)) || 250;
            host.sound?.playPotClaim?.();
            host.spawnFloatText?.(`+${potDelta} POT!`, 'gold');
            fx('pot_claim', [], { by: 'player', row: prev.contestedRow ?? -1, col: prev.contestedCol ?? -1 });
        } else if (out.bossDamage > 0) {
            host.spawnFloatText?.(`-${out.bossDamage} BOSS HP`, 'mult');
        } else if (out.pointsGained > 0 && out.lines > 0) {
            host.spawnFloatText?.(`+${out.pointsGained}`, out.lines >= 2 ? 'gold' : 'default');
        }
        if (out.earnedFourthCast) {
            host.spawnFloatText?.('+1 BONUS CAST', 'gold');
        }
        if (out.trayCompleted) {
            host.renderer?.triggerDealSway?.();
        }

        syncBoardView();
        renderEncounterHud();

        // If non-Rival encounter already ended, resolve immediately
        if (!state.rival && checkEncounterOutcome()) return res;

        // Turn-Locked VS-AI Rival Step (~220ms beat) — ALWAYS give Rival its turn before resolving RACE_DONE!
        if (state.rival && (state.player.outcome === OUTCOME.PLAYING || state.player.outcome === OUTCOME.RACE_DONE)) {
            state.rivalBusy = true;
            syncBoardView();
            const node = state.activeNode || {};
            let personality = node.aiPersonality
                ?? (state.player.bossKind === BOSS.PIT_BOSS ? AI.RELIC
                    : state.player.bossKind === BOSS.MIRROR_DEALER ? AI.COMBO : AI.GREEDY);
            let beamWidth = node.aiBeamWidth ?? (state.player.bossKind === BOSS.MIRROR_DEALER ? 16 : 8);
            let depth = node.aiDepth ?? 2;
            if (state.player.bossKind === BOSS.FERDI) {
                // Ferdi's erratic AI mask re-rolls every tray (personality | beam | depth from Rust).
                const prof = safeAiProfile();
                if (prof && prof.beamWidth > 0) {
                    personality = prof.personality;
                    beamWidth = prof.beamWidth;
                    depth = Math.max(1, prof.depth || 1);
                }
            }
            const rivalPrevTray = state.rival.tray;
            const potRowBefore = state.player.contestedRow ?? -1;
            const potColBefore = state.player.contestedCol ?? -1;
            const reduced = isReducedMotion();
            const rivalDelay = state.player.bossKind === BOSS.MATY
                ? (reduced ? 40 : 95) // Maty is hyper-fast
                : (reduced ? 40 : 220);

            await new Promise((r) => setTimeout(r, rivalDelay));
            if (gen !== encounterGen || !state.active || state.view !== 'encounter') {
                if (gen === encounterGen) state.rivalBusy = false;
                return res;
            }
            let rvRes = null;
            try {
                rvRes = await bridge.stepRivalAsync(personality, beamWidth, depth);
            } catch (err) {
                if (gen === encounterGen) state.rivalBusy = false;
                console.warn('[campaign-ui] stepRivalAsync aborted:', err);
                return res;
            }
            if (gen !== encounterGen || !state.active || state.view !== 'encounter') {
                return res;
            }
            state.rivalBusy = false;
            state.player = rvRes.player || bridge.getPlayerState();
            state.rival = rvRes.rival || bridge.getRivalState();

            if (rvRes?.moved) {
                state.rivalPulse = true;
                const rvPiece = host.core.pieces[rivalPrevTray?.[rvRes.slot]];
                if (rvPiece) {
                    state.rivalLastMoveCells = rvPiece.coords.map(([dx, dy]) => [rvRes.x + dx, rvRes.y + dy]);
                    state.rivalLastMoveAt = performance.now();
                }
                if (rvRes.potClaimed) {
                    host.spawnFloatText?.(ct(getLang(host), 'potClaimedRival'), 'mult');
                    fx('pot_claim', [], { by: 'rival', row: potRowBefore, col: potColBefore });
                }
            }

            // If Player finished race (out of moves or stuck), let Rust resolveRace compare score + relics authoritatively!
            if (state.player.outcome === OUTCOME.RACE_DONE) {
                const resolved = bridge.resolveRace(state.rival?.score ?? 0);
                state.player = resolved.player;
            }

            syncBoardView();
            renderEncounterHud();
            checkEncounterOutcome();
            if (!state.encounterResolved && state.player?.bossKind === BOSS.MATY) resetMatyTimer();
        } else {
            checkEncounterOutcome();
        }

        return res;
    }

    // =========================================================================
    // 7. Outcome Resolution, 3D Loot Card Flip & Coach Ghost Replay
    // =========================================================================

    function applyChipLoss() {
        const cur = state.profile.chips ?? 3;
        if (cur > 1) {
            state.profile.chips = cur - 1;
            persist();
            return { reset: false, chipsLeft: cur - 1 };
        }
        resetChapterRun(state.profile);
        return { reset: true, chipsLeft: state.profile.chips };
    }

    function checkEncounterOutcome() {
        const st = state.player;
        if (!st || state.encounterResolved) return false;
        let outcome = st.outcome;

        if (outcome === OUTCOME.RACE_DONE) {
            const resolved = bridge.resolveRace(state.rival?.score ?? 0);
            state.player = resolved.player;
            outcome = resolved.outcome;
        }
        if (outcome === OUTCOME.PLAYING) return false;

        state.encounterResolved = true;
        state.targeting = null;
        state.skillPreview = null;
        stopMatyTimer();

        const node = state.activeNode || {};
        const isWin = outcome === OUTCOME.PASSED || outcome === OUTCOME.JACKPOT;
        const isJackpot = outcome === OUTCOME.JACKPOT;
        const overflowShards = node.isExhibition ? 0 : (st.overflowShards || 0);
        if (overflowShards > 0) state.profile.shards = (state.profile.shards || 0) + overflowShards;
        const resultFriend = node.friendId ? FRIENDS[node.friendId] : friendForKind(st.bossKind);
        const rivalBonus = state.player?.boss?.rivalBonus || st.boss?.rivalBonus || 0;
        const effRivalScore = state.rival ? (state.rival.score || 0) + rivalBonus : null;

        // 0-CHIP (High Table): no Chips, loot, stats or map progress either way.
        if (node.isExhibition) {
            if (isWin) host.sound?.playObjective?.();
            else if (host.sound?.playGameOver) host.sound.playGameOver();
            else host.sound?.playReset?.();
            state.resultLoot = [];
            state.resultSummary = {
                isWin,
                isJackpot,
                isExhibition: true,
                friendId: resultFriend?.id || null,
                score: st.score || 0,
                rivalScore: effRivalScore,
                rivalBonus,
                overflowShards: 0,
                bonusNotes: [],
            };
            openResultModal();
            return true;
        }

        if (isWin) {
            triggerCombatExchange({
                heroState: 'victory',
                enemyState: 'ko',
                vfxKind: 'ko',
                dmgText: 'KO!!',
                dmgTone: 'ko',
                prevHpPct: 0,
                keepFinal: true,
            });
            renderEncounterHud();
            const firstClaim = !state.profile.claimedNodeIds.includes(node.id);
            const bonusNotes = [];
            state.profile.stats.encountersWon += 1;
            if (isJackpot) state.profile.stats.jackpots += 1;
            if (node.isAtlas) state.profile.stats.atlasRuns += 1;
            if (node.type === 'rival') state.profile.stats.rivalsBeaten += 1;

            if (node.type === 'drill') {
                const tier = isJackpot ? 'gold' : (st.objectiveValue >= ((st.passTarget + st.jackpotTarget) * 0.5) ? 'silver' : 'bronze');
                host.sound?.playDrillMastery?.(tier);
                if (firstClaim && state.activeDrillAttr) {
                    const cur = state.profile.attributes[state.activeDrillAttr] || 0;
                    if (cur < MAX_ATTR) {
                        state.profile.attributes[state.activeDrillAttr] = cur + 1;
                        bonusNotes.push(`+1 ${state.activeDrillAttr.toUpperCase()}`);
                    }
                    const bonusShards = tier === 'gold' ? 35 : tier === 'silver' ? 25 : 15;
                    state.profile.shards += bonusShards;
                    bonusNotes.push(`+${bonusShards} ${getLang(host) === 'it' ? 'Frammenti' : 'Shards'}`);
                    markNodeDone(node.id, true);
                } else {
                    markNodeDone(node.id, false);
                }
            } else if (node.type === 'skill_trial') {
                host.sound?.playObjective?.();
                if (state.activeTrialLevel === 2) {
                    const skId = node.trialSkillId;
                    if (skId && !state.profile.ownedSkills.includes(skId)) {
                        state.profile.ownedSkills.push(skId);
                        bonusNotes.push(ct(getLang(host), 'trialKeepNote', loc(SKILLS[skId]?.name, getLang(host))));
                    }
                    markNodeDone(node.id, true);
                }
            } else if (node.isEndless) {
                host.sound?.playObjective?.();
                const p = state.profile;
                const lang = getLang(host);
                const it = lang === 'it';
                const end = p.endless || (p.endless = { floor: 1, bestFloor: 0, streak: 0, totalClears: 0 });
                const floor = node.endlessFloor || end.floor || 1;
                const mult = 1 + Math.min(1.0, (end.streak || 0) * 0.1);
                const xpAmt = Math.round((node.xpReward || 70) * mult * (isJackpot ? 1.25 : 1));
                const xpRes = awardHeroXp(p, xpAmt);
                const shardGain = Math.round((node.isEndlessWarden ? 35 : 15) * mult);
                p.shards = (p.shards || 0) + shardGain;
                end.bestFloor = Math.max(end.bestFloor || 0, floor);
                end.floor = floor + 1;
                end.streak = (end.streak || 0) + 1;
                end.totalClears = (end.totalClears || 0) + 1;
                p.stats.atlasRuns = (p.stats.atlasRuns || 0) + 1;
                bonusNotes.push(`+${xpRes.gained} XP`);
                bonusNotes.push(`+${shardGain} ${it ? 'FRAMMENTI' : 'SHARDS'}`);
                if (xpRes.leveledUp) {
                    bonusNotes.push(`${it ? 'LIVELLO SU' : 'LEVEL UP'}! LV. ${xpRes.newLevel}`);
                    for (const pk of xpRes.newPerks) bonusNotes.push(loc(pk.label, lang));
                }
            } else {
                host.sound?.playObjective?.();
                if (!node.isAtlas) {
                    markNodeDone(node.id, true);
                    const chIdx = chapterIndexForNode(node);
                    const chDef = CHAPTERS[chIdx];
                    const isChapterBoss = chDef?.boss?.nodeId === node.id;
                    const p = state.profile;
                    const lang = getLang(host);
                    const it = lang === 'it';
                    const xpBase = firstClaim
                        ? (isChapterBoss ? 180 : node.isSubBoss ? 115 : 80)
                        : 35;
                    const xpRes = awardHeroXp(p, xpBase + (isJackpot ? 25 : 0));
                    bonusNotes.push(`+${xpRes.gained} XP`);
                    if (xpRes.leveledUp) {
                        bonusNotes.push(`${it ? 'NUOVO LIVELLO' : 'LEVEL UP'}! LV. ${xpRes.newLevel}`);
                        for (const pk of xpRes.newPerks) bonusNotes.push(loc(pk.label, lang));
                    }
                    if (firstClaim && !node.isExhibition && node.levelNum) {
                        const { attr, shards, label } = node.questReward || {};
                        if (attr && p.attributes[attr] < MAX_ATTR) {
                            p.attributes[attr]++;
                            bonusNotes.push(loc(label, lang));
                        }
                        if (shards) {
                            p.shards += shards;
                            bonusNotes.push(`+${shards} ${it ? 'FRAMMENTI' : 'SHARDS'}`);
                        }
                        const skill = node.unlockSkill;
                        if (skill && !p.ownedSkills.includes(skill)) {
                            p.ownedSkills.push(skill);
                            if (p.secondSkillUnlocked && !p.loadout.skillB) p.loadout.skillB = skill;
                            bonusNotes.push(`${it ? 'SBLOCCATA' : 'UNLOCKED'} · ${loc(SKILLS[skill].name, lang)}!`);
                        }
                        if (isChapterBoss && chIdx < CHAPTERS.length - 1) {
                            p.unlockedChapter = Math.max(p.unlockedChapter, chIdx + 1);
                            state.hubTab = `ch${chIdx + 2}`;
                            bonusNotes.push(it ? `Atto ${numerals[chIdx + 1]} sbloccato!` : `Act ${numerals[chIdx + 1]} unlocked!`);
                        } else if (isChapterBoss) {
                            p.atlasCrown = true;
                            bonusNotes.push(it ? 'Corona Atlante!' : 'Atlas Crown Earned!');
                        }
                    }
                    if (node.type === 'boss' && !isChapterBoss) {
                        state.profile.stats.bossesDefeated += 1;
                        if (resultFriend) {
                            bonusNotes.push(it
                                ? `${friendName(resultFriend, 'it')} sconfitto!`
                                : `${friendName(resultFriend, 'en')} defeated!`);
                        }
                    } else if (node.type === 'boss') {
                        state.profile.stats.bossesDefeated += 1;
                        if (!state.profile.completedChapters.includes(chIdx)) {
                            state.profile.completedChapters.push(chIdx);
                        }
                        if ((node.unlocksSecondSkillSlot || node.unlocksSkillSlotB) && !state.profile.secondSkillUnlocked) {
                            state.profile.secondSkillUnlocked = true;
                            bonusNotes.push(it ? 'Slot Abilità B Sbloccato!' : 'Active Skill Slot B Unlocked!');
                        }
                    }
                }
            }

            let lootCards = [];
            if (!(node.type === 'skill_trial' && state.activeTrialLevel === 1)) {
                const encDef = getNodeEncounterDef(node);
                // Gate one-time guaranteed Boss Uniques, Rival Supports & Trial Skills behind firstClaim;
                // Endless Dungeon & Atlas award full loot cards to fuel leveling & gearing!
                const allowFullLoot = node.isAtlas || node.isEndless || firstClaim;
                if (allowFullLoot) {
                    lootCards = rollLootCards(state.profile, {
                        chapter: encDef.chapter || 1,
                        jackpot: isJackpot,
                        wagerCount: state.activeWagerIds.length,
                        guaranteedRarity: node.guaranteedRarity || null,
                        guaranteedUniqueId: node.guaranteedUniqueId || null,
                        guaranteedSkill: node.type === 'skill_trial' ? node.trialSkillId : null,
                        guaranteedSupport: node.guaranteedSupport || null,
                        seed: ((encDef.seed || 1337) ^ (st.score || 1) ^ Date.now()) >>> 0,
                    }).map((c) => ({ ...c, flipped: false, claimed: false }));
                } else {
                    lootCards = [{
                        id: `card_shards_${node.id || 'node'}`,
                        kind: 'shards',
                        rarity: 'normal',
                        amount: isJackpot ? 18 : 10,
                        flipped: false,
                        claimed: false,
                    }];
                }
            }

            persist();
            state.resultLoot = lootCards;
            state.resultSummary = {
                isWin: true,
                isJackpot,
                isEndless: !!node.isEndless,
                nextEndlessFloor: node.isEndless ? (state.profile?.endless?.floor || 2) : null,
                isTrialLv1: node.type === 'skill_trial' && state.activeTrialLevel === 1,
                score: st.score || 0,
                rivalScore: effRivalScore,
                rivalBonus,
                friendId: resultFriend?.id || null,
                overflowShards,
                bonusNotes,
            };
            openResultModal();
        } else {
            if (host.sound?.playGameOver) host.sound.playGameOver();
            else host.sound?.playReset?.();
            let chipRes = { reset: false, chipsLeft: state.profile.chips ?? 3 };
            if (node.isEndless) {
                if (state.profile.endless) state.profile.endless.streak = 0;
                persist();
            } else {
                chipRes = applyChipLoss();
            }
            state.resultLoot = [];
            state.resultSummary = {
                isWin: false,
                isJackpot: false,
                isEndless: !!node.isEndless,
                score: st.score || 0,
                rivalScore: effRivalScore,
                rivalBonus,
                friendId: resultFriend?.id || null,
                overflowShards,
                chipsLeft: chipRes.chipsLeft,
                chapterReset: chipRes.reset,
            };
            openResultModal();
        }
        return true;
    }

    function claimLootCard(card) {
        if (!card || card.claimed) return;
        card.claimed = true;
        if (card.kind === 'gear' && card.item) {
            const slot = card.item.slot;
            if (!state.profile.equipped[slot]) {
                state.profile.equipped[slot] = card.item;
                card.autoEquipped = true;
            } else if (state.profile.binder.length < BINDER_CAP) {
                state.profile.binder.push(card.item);
            } else {
                state.profile.shards = (state.profile.shards || 0) + 15;
                card.salvagedFull = true;
            }
        } else if (card.kind === 'skill' && card.skillId) {
            if (!state.profile.ownedSkills.includes(card.skillId)) {
                state.profile.ownedSkills.push(card.skillId);
            }
        } else if (card.kind === 'support' && card.supportId) {
            if (!state.profile.ownedSupports.includes(card.supportId)) {
                state.profile.ownedSupports.push(card.supportId);
            }
        } else if (card.kind === 'chips') {
            for (const [cid, cnt] of Object.entries(card.chips || {})) {
                state.profile.currencies[cid] = (state.profile.currencies[cid] || 0) + cnt;
            }
            if (card.shards) state.profile.shards = (state.profile.shards || 0) + card.shards;
        } else if (card.kind === 'shards') {
            // Replay pouch for already-cleared nodes
            state.profile.shards = (state.profile.shards || 0) + Math.max(0, card.amount || 0);
        }
        persist();
    }

    function describeLootCard(card, lang) {
        if (card.kind === 'shards') {
            return {
                name: lang === 'it' ? 'Borsa di Frammenti (Rivincita)' : 'Replay Shard Pouch',
                sub: `+${card.amount || 0} ${lang === 'it' ? 'Frammenti' : 'Shards'}`,
            };
        }
        if (card.kind === 'gear' && card.item) {
            return {
                name: loc(card.item.name, lang),
                sub: getItemModLines(card.item, lang).join(' · '),
            };
        }
        if (card.kind === 'skill') {
            const sk = SKILLS[card.skillId];
            return {
                name: loc(sk?.name, lang, card.skillId),
                sub: loc(sk?.shortDesc, lang),
            };
        }
        if (card.kind === 'support') {
            const sg = SUPPORTS[card.supportId];
            return {
                name: loc(sg?.name, lang, card.supportId),
                sub: loc(sg?.desc, lang),
            };
        }
        const chipParts = Object.entries(card.chips || {}).map(([cid, cnt]) => `${cnt}× ${loc(CRAFTING_CHIPS[cid]?.name, lang, cid)}`);
        if (card.shards) chipParts.push(`+${card.shards} ${lang === 'it' ? 'Frammenti' : 'Shards'}`);
        return {
            name: lang === 'it' ? 'Pacco Forgia' : 'Forge Chip Pack',
            sub: chipParts.join(' · '),
        };
    }

    function openResultModal() {
        const lang = getLang(host);
        const sum = state.resultSummary;
        if (!sum) return;
        state.modal = { type: 'result' };

        const title = sum.isExhibition
            ? (sum.isWin
                ? t('exhibitionVictory')
                : (lang === 'it' ? 'Sconfitta in Esibizione' : 'Exhibition Bust'))
            : sum.isWin
                ? (sum.isJackpot ? ct(lang, 'outcomeJackpot') : ct(lang, 'outcomePassed'))
                : ct(lang, 'outcomeFailed');
        const unflipped = state.resultLoot.filter((c) => !c.flipped).length;
        const monster = MONSTERS[state.activeNode?.monsterId];
        const rFriend = sum.friendId ? FRIENDS[sum.friendId] : null;
        const rFriendName = friendName(rFriend, lang);
        const quoteText = rFriend ? loc(rFriend.dialogue?.[sum.isWin ? 'defeat' : 'victory'], lang) : '';
        const quoteHtml = rFriend && quoteText ? `
          <figure class="camp-result-quote ${sum.isWin ? 'is-win' : 'is-loss'}" style="--friend-accent:${esc(rFriend.accent)};">
            <span class="camp-portrait-frame camp-result-quote-portrait">${friendPortrait(rFriend, 56, rFriendName)}</span>
            <blockquote class="camp-speech-bubble camp-result-quote-text"><p>“${esc(quoteText)}”</p></blockquote>
            <figcaption class="camp-sr-only">${esc(rFriendName)}</figcaption>
          </figure>
        ` : '';

        const lootHtml = state.resultLoot.length > 0 ? `
          <div class="camp-row">
            <span class="bb-label">${esc(ct(lang, 'lootTitle'))}</span>
            ${unflipped > 0 ? `<button type="button" class="bb-btn bb-btn-secondary bb-btn-sm" id="campRevealAllBtn">${esc(ct(lang, 'revealAll'))}</button>` : ''}
          </div>
          <div class="camp-loot-grid">
            ${state.resultLoot.map((card, i) => {
                const rc = rarityClass(card.rarity || card.item?.rarity);
                const isUnique = rc === 'unique';
                const desc = describeLootCard(card, lang);
                return `
                  <div class="camp-flip-wrap">
                    <button type="button"
                      class="camp-flip-card camp-rarity-${rc} ${card.flipped ? 'is-flipped' : ''}"
                      data-flip-card="${i}"
                      aria-label="${card.flipped ? esc(desc.name) : esc(ct(lang, 'tapToFlip'))}">
                      <span class="camp-flip-face camp-flip-back">
                        <img class="camp-card-back-img" src="${isUnique ? PIXEL_PORTRAITS.card_back_unique : PIXEL_PORTRAITS.card_back_tarot}" alt="" style="image-rendering:pixelated">
                        <span class="camp-pill camp-tag-${rc}">${esc(rc)}</span>
                        <span class="camp-muted" style="font-size:0.74rem;">${esc(ct(lang, 'tapToFlip'))}</span>
                      </span>
                      <span class="camp-flip-face camp-flip-front">
                        <span class="camp-row" style="width:100%;">
                          <span class="camp-pill camp-tag-${rc}">${esc(rc)}</span>
                          <span class="camp-pill camp-pill-mint">${card.autoEquipped ? esc(t('equipped')) : esc(t('claimed'))}</span>
                        </span>
                        <span class="camp-loot-icon" style="display:flex;justify-content:center;">${lootCardIcon(card, 32)}</span>
                        <strong style="font-size:0.88rem;">${esc(desc.name)}</strong>
                        <span class="camp-muted" style="font-size:0.73rem;">${esc(desc.sub)}</span>
                      </span>
                    </button>
                  </div>
                `;
            }).join('')}
          </div>
        ` : '';

        openModalHtml(`
          <div class="camp-modal-backdrop">
            <div class="camp-modal ${rFriend ? 'camp-modal-friend' : ''}" role="dialog" aria-modal="true" aria-labelledby="campResultTitle">
              <div style="text-align:center;display:flex;flex-direction:column;gap:6px;align-items:center;">
                <span class="camp-inline" style="justify-content:center;gap:6px;">
                  <span class="camp-pill ${sum.isWin ? (sum.isJackpot ? 'camp-pill-gold' : 'camp-pill-mint') : 'camp-pill-danger'}">
                    ${sum.isWin
                      ? (sum.isJackpot ? `${pixelIcon('ui_star', { size: 15 })} JACKPOT` : `${pixelIcon('ui_check', { size: 15 })} PASS`)
                      : `${pixelIcon('ui_chip_empty', { size: 15 })} BUST`}
                  </span>
                  ${sum.isExhibition ? `<span class="camp-pill camp-pill-magic camp-exhibition-badge">${pixelIcon('ui_chip_life', { size: 14 })} ${esc(sum.isWin ? t('exhibitionVictory') : t('exhibitionBadge'))}</span>` : ''}
                </span>
                <h2 class="camp-h2" id="campResultTitle" style="font-size:1.5rem;">${esc(title)}</h2>
                <div class="camp-inline" style="justify-content:center;">
                  <span class="camp-pill camp-mono">${esc(ct(lang, 'youLabel'))}: ${sum.score}</span>
                  ${sum.rivalScore != null ? `<span class="camp-pill camp-pill-danger camp-mono">${esc(rFriend && FRIEND_RIVAL_KINDS.has(rFriend.bossKind) ? rFriendName : ct(lang, 'rivalLabel'))}: ${sum.rivalScore}${(sum.rivalBonus || 0) > 0 ? `<span class="camp-rival-bonus">+${sum.rivalBonus}</span>` : ''}</span>` : ''}
                  ${sum.overflowShards > 0 ? `<span class="camp-pill camp-pill-mint camp-mono">${pixelIcon('ui_shard', { size: 14 })} +${sum.overflowShards}</span>` : ''}
                </div>
                ${(sum.bonusNotes || []).length > 0 ? `<div class="camp-inline" style="justify-content:center;">${sum.bonusNotes.map((n) => `<span class="camp-pill camp-pill-gold">${esc(n)}</span>`).join('')}</div>` : ''}
                ${sum.isExhibition
                    ? `<p class="camp-muted">${esc(sum.isWin ? t('exhibitionNoLoot') : t('exhibitionBust'))}</p>`
                    : sum.isEndless
                        ? `<p class="camp-muted">${sum.isWin ? (lang === 'it' ? '0 Fiche usate · Serie Endless attiva!' : '0 Chips used · Endless streak rolling!') : (lang === 'it' ? '0 Fiche perse in Dungeon Infinito. Riprova o potenzia l’Eroe!' : '0 Chips lost in Endless Dungeon. Retry anytime!')}</p>`
                        : (!sum.isWin ? `<p class="camp-muted">${sum.chapterReset ? esc(ct(lang, 'chapterReset')) : esc(ct(lang, 'chipsLeft', sum.chipsLeft, state.profile.maxChips || 3))}</p>` : '')}
              </div>

              ${monster ? `<div class="monster-strip">${pxSprites.pixelMonster(monster.spriteKey,{size:52})}${esc(loc(sum.isWin?monster.defeatLine:monster.taunt,lang))}</div>`:quoteHtml}

              ${lootHtml}

              <div class="camp-row camp-modal-foot camp-result-foot">
                ${sum.isExhibition ? `
                  <button type="button" class="bb-btn bb-btn-primary" id="campRematchBtn">${pixelIcon('ui_redeal', { size: 16 })} ${esc(t('rematch'))}</button>
                  <button type="button" class="bb-btn bb-btn-secondary" id="campPickFriendBtn">${esc(t('pickAnotherFriend'))}</button>
                  ${!sum.isWin ? `<button type="button" class="bb-btn bb-btn-ghost" id="campCoachBtn">${esc(ct(lang, 'coachGhostBtn'))}</button>` : ''}
                ` : `
                  ${sum.isEndless && sum.isWin ? `<button type="button" class="bb-btn bb-btn-primary" id="campNextEndlessBtn">▶ ${lang === 'it' ? `PIANO ${sum.nextEndlessFloor}` : `FLOOR ${sum.nextEndlessFloor}`}</button>` : ''}
                  ${sum.isTrialLv1 ? `<button type="button" class="bb-btn bb-btn-primary" id="campNextTrialBtn">${pixelIcon('node_trial', { size: 16 })} ${esc(t('nextTrialLevel'))}</button>` : ''}
                  ${!sum.isWin ? `
                    ${!sum.chapterReset ? `<button type="button" class="bb-btn bb-btn-primary" id="campRetryBtn">${esc(t('retryNode'))}</button>` : ''}
                    ${!sum.isEndless ? `<button type="button" class="bb-btn bb-btn-secondary" id="campGoEndlessBtn">∞ ${lang === 'it' ? 'Allenati (Endless)' : 'Train in Endless'}</button>` : ''}
                    <button type="button" class="bb-btn bb-btn-ghost" id="campCoachBtn">${esc(ct(lang, 'coachGhostBtn'))}</button>
                  ` : ''}
                `}
                <button type="button" class="bb-btn ${sum.isWin && !sum.isTrialLv1 && !sum.isExhibition && !sum.isEndless ? 'bb-btn-primary' : 'bb-btn-ghost'}" id="campBackMapBtn">
                  ${esc(t('continueMap'))}
                </button>
              </div>
            </div>
          </div>
        `, (root) => {
            const syncRevealBtn = () => {
                const rem = state.resultLoot.filter((c) => !c.flipped).length;
                const rev = root.querySelector('#campRevealAllBtn');
                if (rev && rem === 0) rev.hidden = true;
            };
            const flipCardInPlace = (btn, card) => {
                if (!card || card.flipped) return;
                card.flipped = true;
                claimLootCard(card);
                const desc = describeLootCard(card, lang);
                // Update auto-equipped / claimed pill in-place without destroying DOM so 3D rotateY plays!
                const statusPill = btn.querySelector('.camp-flip-front .camp-pill-mint');
                if (statusPill) {
                    statusPill.textContent = card.autoEquipped ? t('equipped') : t('claimed');
                }
                btn.setAttribute('aria-label', desc.name);
                btn.classList.add('is-flipped');
            };
            root.querySelectorAll('[data-flip-card]').forEach((btn) => {
                btn.addEventListener('click', () => {
                    const card = state.resultLoot[Number(btn.getAttribute('data-flip-card'))];
                    if (!card || card.flipped) return;
                    flipCardInPlace(btn, card);
                    host.sound?.playCardFlip?.(rarityClass(card.rarity || card.item?.rarity));
                    syncRevealBtn();
                });
            });
            root.querySelector('#campRevealAllBtn')?.addEventListener('click', () => {
                let best = 'normal';
                const rank = { normal: 0, magic: 1, rare: 2, unique: 3 };
                root.querySelectorAll('[data-flip-card]').forEach((btn) => {
                    const card = state.resultLoot[Number(btn.getAttribute('data-flip-card'))];
                    if (card && !card.flipped) {
                        flipCardInPlace(btn, card);
                        const r = rarityClass(card.rarity || card.item?.rarity);
                        if (rank[r] > rank[best]) best = r;
                    }
                });
                host.sound?.playCardFlip?.(best);
                syncRevealBtn();
            });
            root.querySelector('#campNextEndlessBtn')?.addEventListener('click', () => {
                for (const c of state.resultLoot) {
                    if (!c.claimed) claimLootCard(c);
                }
                closeModal();
                const nextFloorNode = buildEndlessFloorNode(state.profile);
                startEncounter(nextFloorNode);
            });
            root.querySelector('#campGoEndlessBtn')?.addEventListener('click', () => {
                closeModal();
                state.hubTab = 'atlas';
                renderHub();
            });
            root.querySelector('#campNextTrialBtn')?.addEventListener('click', () => {
                state.activeTrialLevel = 2;
                closeModal();
                startEncounter(state.activeNode);
            });
            root.querySelector('#campRetryBtn')?.addEventListener('click', () => {
                closeModal();
                startEncounter(state.activeNode);
            });
            root.querySelector('#campRematchBtn')?.addEventListener('click', () => {
                closeModal();
                startEncounter(state.activeNode);
            });
            root.querySelector('#campPickFriendBtn')?.addEventListener('click', () => {
                closeModal();
                state.hubTab = 'ch'+(getNextPlayableNode(state.profile).actIndex+1);
                renderHub();
                openChallengersModal();
            });
            root.querySelector('#campCoachBtn')?.addEventListener('click', () => {
                closeModal();
                startCoachGhost();
            });
            root.querySelector('#campBackMapBtn')?.addEventListener('click', () => {
                for (const c of state.resultLoot) {
                    if (!c.claimed) claimLootCard(c);
                }
                closeModal();
                renderHub();
            });
        });
    }

    // =========================================================================
    // 8. Coach Ghost Replay Bar
    // =========================================================================

    function removeCoachBar() {
        if (coachBarEl && coachBarEl.parentNode) {
            coachBarEl.parentNode.removeChild(coachBarEl);
        }
        coachBarEl = null;
    }

    function clearCoachGhost() {
        if (state.coach.savedPlayer) {
            state.player = state.coach.savedPlayer;
        }
        state.coach.active = false;
        state.coach.steps = [];
        state.coach.stepIdx = 0;
        state.coach.savedPlayer = null;
        removeCoachBar();
    }

    function startCoachGhost() {
        const savedPlayer = state.player;
        const steps = bridge.getCoachPlan() || [];
        if (!steps.length) {
            host.spawnFloatText?.(getLang(host) === 'it' ? 'Nessuna sequenza valida' : 'No legal tray line found', 'default');
            openResultModal();
            return;
        }
        if (steps.rewoundToTrayStart && steps.trayStartState) {
            state.player = steps.trayStartState;
        }
        state.coach = { active: true, steps, stepIdx: 0, savedPlayer };
        renderCoachBar();
        syncBoardView();
    }

    function renderCoachBar() {
        removeCoachBar();
        const stageHost = mobileBarEl?.parentNode || leftHudEl?.parentNode;
        if (!stageHost) return;
        const step = state.coach.steps[state.coach.stepIdx];
        const div = document.createElement('div');
        div.className = 'camp-coach-bar';
        div.setAttribute('role', 'region');
        div.setAttribute('aria-label', t('coachTitle'));
        div.innerHTML = `
          <div>
            <strong style="display:inline-flex;align-items:center;gap:6px;">${pixelIcon('ui_insight', { size: 20 })} ${esc(t('coachTitle'))} · Step ${state.coach.stepIdx + 1}/${state.coach.steps.length}</strong>
            <span class="bb-sublabel">Slot ${(step?.slot ?? 0) + 1} → (${step?.x ?? 0}, ${step?.y ?? 0})</span>
          </div>
          <div class="camp-inline">
            <button type="button" class="bb-btn bb-btn-primary bb-btn-sm" id="campCoachNextBtn">${esc(t('nextStep'))}</button>
            <button type="button" class="bb-btn bb-btn-ghost bb-btn-sm" id="campCoachCloseBtn">${esc(t('close'))}</button>
          </div>
        `;
        if (mobileBarEl && mobileBarEl.parentNode) {
            mobileBarEl.parentNode.insertBefore(div, mobileBarEl);
        } else {
            stageHost.appendChild(div);
        }
        coachBarEl = div;

        div.querySelector('#campCoachNextBtn')?.addEventListener('click', () => {
            state.coach.stepIdx = (state.coach.stepIdx + 1) % state.coach.steps.length;
            host.sound?.playPickup?.();
            renderCoachBar();
            syncBoardView();
        });
        div.querySelector('#campCoachCloseBtn')?.addEventListener('click', () => {
            clearCoachGhost();
            syncBoardView();
            openResultModal();
        });
    }

    // =========================================================================
    // Public Host Contract
    // =========================================================================

    return {
        enter() {
            state.active = true;
            state.profile = loadCampaignProfile();
            state.hubTab = "ch"+(getNextPlayableNode(state.profile).actIndex+1);
            state.selectingClass = !state.profile;
            closeModal();
            renderHub();
        },

        exit() {
            // Closing free-retreat exploit: switching away from an active in-progress Campaign encounter costs 1 Chip!
            if (state.active && state.view === 'encounter' && !state.encounterResolved && !state.activeNode?.isExhibition && !state.activeNode?.isEndless && (state.player?.placements || 0) > 0) {
                applyChipLoss();
            }
            encounterGen++;
            state.active = false;
            state.rivalBusy = false;
            state.targeting = null;
            state.skillPreview = null;
            stopMatyTimer();
            clearSovereignToast();
            clearCombatTimer();
            state.battleTheme = null;
            host.setBattleTheme?.(null);
            if (speechTimer) clearTimeout(speechTimer);
            speechTimer = 0;
            if (stageBannerTimer) clearTimeout(stageBannerTimer);
            stageBannerTimer = 0;
            state.bossSpeech = null;
            removeBossLiveRegion();

            clearCoachGhost();
            closeModal();
            clearEncounterHud();
            bridge.dispose();
            if (overlayRoot) overlayRoot.innerHTML = '';
        },

        onLangChange() {
            if (!state.active) return;
            if (state.view === 'hub') {
                renderHub();
            } else {
                renderEncounterHud();
                if (state.coach.active) renderCoachBar();
            }
            if (state.modal?.type === 'briefing') renderBriefingModal();
            else if (state.modal?.type === 'challengers') renderChallengersModal();
            else if (state.modal?.type === 'drill') openDrillPickerModal(state.activeNode);
            else if (state.modal?.type === 'character') renderCharacterModal();
            else if (state.modal?.type === 'retreat') promptRetreat();
            else if (state.modal?.type === 'new_class') openNewClassModal();
            else if (state.modal?.type === 'result') openResultModal();
        },

        onThemeChange() {
            if (!state.active) return;
            if (state.view === 'encounter') {
                renderEncounterHud();
                drawRivalCanvases();
                syncBoardView();
            }
        },

        getInputState() {
            const st = state.player;
            if (!st) return null;
            return {
                ...st,
                gameOver: st.outcome !== OUTCOME.PLAYING,
                locked: !!(state.rivalBusy || state.encounterResolved || state.coach.active),
                witnessActive: state.coach.active,
                skillTargeting: state.targeting ? state.targeting.targetMode : null,
            };
        },

        handlePreview,
        handlePlace,
        handleSkillBoardHover,
        handleSkillBoardTap,
        handleSkillTrayHover,
        handleSkillTrayTap,
        handleSkillCancel,

        getDebugState() {
            return {
                view: state.view,
                profile: state.profile,
                activeNode: state.activeNode,
                encounter: state.player,
                rival: state.rival,
            };
        },
    };
}
