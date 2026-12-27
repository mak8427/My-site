// Coordinates are [column, row], starting at the top left of icons_24.png.
export const TILE_SIZE = 24;
export const COLS = 11;
export const ROWS = 5;
export const SHEET_URL = 'assets/pixel/icons_24.png?v=1';
export const FX_SPARKLE_URL = 'assets/pixel/fx_sparkle_16.png?v=1';

// Order matches the rows in both friend atlases.
export const PIXEL_FRIEND_LEVELS = Object.freeze({
    isa: 'isa_parlor_banner',
    cawa: 'cawa_gambit_banner',
    ari: 'ari_workshop_banner',
    dada: 'dada_citadel_banner',
    stefano: 'stefano_arena_banner',
    ico: 'ico_colosseum_banner',
    ferdi: 'ferdi_arcade_banner',
    maty: 'maty_rush_banner',
});
const friendIds = Object.keys(PIXEL_FRIEND_LEVELS);
const friendKey = id => String(id).replace(/^friend_/, '');
const friendUrls = suffix => Object.freeze(Object.fromEntries(
    friendIds.map(id => [id, `assets/pixel/friend_${id}${suffix}.png?v=1`]),
));
export const PIXEL_FRIEND_PORTRAITS = friendUrls('');
export const PIXEL_FRIEND_ANIMS = friendUrls('_anim');
export const FRIEND_ICONS_URL = 'assets/pixel/friends_icons_24.png?v=1';
export const FRIEND_FX_URL = 'assets/pixel/friends_fx_48.png?v=1';
const friendColumns = ['map', 'skill', 'alt', 'target'];

const levelUrls = suffix => Object.fromEntries(
    ['friends_tavern_banner', ...Object.values(PIXEL_FRIEND_LEVELS)]
        .map(id => [id, `assets/pixel/${id}${suffix}.png?v=1`]),
);

export const PIXEL_ANIM_BANNERS = Object.freeze({
    tavern_banner: 'assets/pixel/tavern_table_header_anim.png?v=1',
    pit_boss_banner: 'assets/pixel/pit_boss_banner_anim.png?v=1',
    roulette_queen_banner: 'assets/pixel/roulette_queen_banner_anim.png?v=1',
    mirror_dealer_banner: 'assets/pixel/mirror_dealer_banner_anim.png?v=1',
    ...levelUrls('_anim'),
});

export const HERO_SPRITE_IDS = Object.freeze([
    'paladin', 'wizard', 'rogue', 'ranger', 'barbarian',
    'cleric', 'bard', 'necromancer', 'monk', 'artificer',
    'tiefling', 'dragonborn', 'dwarf', 'elf_mage', 'druid',
    'samurai', 'pirate', 'alchemist', 'valkyrie', 'knight_dark',
]);

export const PIXEL_HERO_SPRITES = Object.freeze(Object.fromEntries(
    HERO_SPRITE_IDS.map((id) => [id, `assets/pixel/heroes/hero_${id}.png?v=1`]),
));

export const PIXEL_PORTRAITS = Object.freeze({
    croupier: 'assets/pixel/class_croupier.png?v=1',
    high_roller: 'assets/pixel/class_high_roller.png?v=1',
    cardsharp: 'assets/pixel/class_cardsharp.png?v=1',
    ...PIXEL_HERO_SPRITES,
    pit_boss: 'assets/pixel/boss_pit_boss.png?v=1',
    roulette_queen: 'assets/pixel/boss_roulette_queen.png?v=1',
    mirror_dealer: 'assets/pixel/boss_mirror_dealer.png?v=1',
    rival: 'assets/pixel/rival_portrait.png?v=1',
    card_back_tarot: 'assets/pixel/card_back_tarot.png?v=1',
    card_back_unique: 'assets/pixel/card_back_unique.png?v=1',
    tavern_banner: 'assets/pixel/tavern_table_header.png?v=1',
    pit_boss_banner: 'assets/pixel/pit_boss_banner.png?v=1',
    roulette_queen_banner: 'assets/pixel/roulette_queen_banner.png?v=1',
    mirror_dealer_banner: 'assets/pixel/mirror_dealer_banner.png?v=1',
    ...levelUrls(''),
});

// Keep these rows in sync with the generator's icon painters.
const iconRows = [
    'skill_pivot skill_mortar skill_chisel skill_detonate skill_exchange skill_midas sup_economy sup_precision sup_reflection sup_echo sup_gilded_edge',
    'sup_cast_on_cross gear_lens gear_gauntlet gear_core gear_charm chip_transmute chip_regal chip_exalt chip_chaos chip_loaded_die node_objective',
    'node_drill node_trial node_forge node_rival node_boss node_atlas ui_chip_life ui_chip_empty ui_shard ui_energy ui_spirit',
    'ui_insight ui_resolve ui_focus ui_relic ui_wager ui_hold ui_redeal ui_lock ui_check ui_star ui_crown',
    'wager_brittle_fuse wager_heavy_freight wager_sealed_relics wager_narrow_horizon wager_precision wager_alt_current ui_bronze ui_silver ui_gold ui_play ui_top_hat',
];

export const PIXEL_ICON_MAP = Object.freeze(Object.fromEntries(
    iconRows.flatMap((row, y) => row.split(' ').map((id, x) => [id, Object.freeze([x, y])])),
));

const encode = value => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function pixels(value, fallback) {
    const n = Math.round(Number(value));
    return Number.isFinite(n) && n > 0 ? n : fallback;
}

export function pixelIconStyle(id, size = TILE_SIZE) {
    if (!Object.hasOwn(PIXEL_ICON_MAP, id)) return '';
    const [x, y] = PIXEL_ICON_MAP[id];
    const px = pixels(size, TILE_SIZE);
    return `display:inline-block;vertical-align:middle;flex-shrink:0;width:${px}px;height:${px}px;` +
        `background-image:url('${SHEET_URL}');background-repeat:no-repeat;` +
        `background-position:${-x * px}px ${-y * px}px;background-size:${COLS * px}px ${ROWS * px}px;` +
        'image-rendering:pixelated';
}

export function pixelIcon(id, { size = TILE_SIZE, cls = '', alt = '' } = {}) {
    const style = pixelIconStyle(id, size);
    if (!style) return '';
    const label = alt ? `role="img" aria-label="${encode(alt)}"` : 'aria-hidden="true"';
    return `<span class="px-icon${cls ? ' ' + encode(cls) : ''}" ${label} style="${style}"></span>`;
}

// Install once, only when campaign art is used. At 2x background width the
// two steps sample positions 0% and 100% (exactly one frame apart).
function ensureStripAnimation() {
    if (typeof document === 'undefined' || document.getElementById('bb-pixel-banner-style')) return;
    const style = document.createElement('style');
    style.id = 'bb-pixel-banner-style';
    style.textContent = `
        @keyframes bb-pixel-banner { from { background-position: 0 0 } to { background-position: 200% 0 } }
        @keyframes bb-friend-fx { to { background-position-x: var(--bb-fx-end) } }
        @media (prefers-reduced-motion: no-preference) {
            html:not([data-reduced-motion="true"]) .px-banner-anim,
            html:not([data-reduced-motion="true"]) .px-monster-anim,
            html:not([data-reduced-motion="true"]) .px-friend-anim {
                animation: bb-pixel-banner 1.1s steps(2) infinite;
            }
            html:not([data-reduced-motion="true"]) .px-prop-anim {
                animation: bb-friend-fx .8s steps(2) infinite;
            }
            html:not([data-reduced-motion="true"]) .px-friend-fx {
                animation: bb-friend-fx .56s steps(4) forwards;
            }
            html:not([data-reduced-motion="true"]) .px-friend-fx-loop {
                animation-iteration-count: infinite;
            }
        }`;
    document.head.appendChild(style);
}

export function pixelBanner(id, { cls = '', alt = '' } = {}) {
    if (!Object.hasOwn(PIXEL_ANIM_BANNERS, id)) return '';
    ensureStripAnimation();
    const style = `display:block;width:100%;aspect-ratio:320/48;background-image:url('${PIXEL_ANIM_BANNERS[id]}');` +
        'background-size:200% 100%;background-repeat:no-repeat;background-position:0 0;image-rendering:pixelated';
    return `<div class="px-banner-anim${cls ? ' ' + encode(cls) : ''}" role="img" aria-label="${encode(alt)}" style="${style}"></div>`;
}

// Both campaign IDs ("isa") and sprite names ("friend_isa") are accepted.
export function pixelFriendPortrait(id, { size = 72, animated = true, cls = '', alt = '' } = {}) {
    const key = friendKey(id);
    if (!Object.hasOwn(PIXEL_FRIEND_PORTRAITS, key)) return '';
    const px = pixels(size, 72);
    const classes = `px-friend${cls ? ' ' + encode(cls) : ''}`;
    if (!animated) {
        return `<img class="${classes}" src="${PIXEL_FRIEND_PORTRAITS[key]}" width="${px}" height="${px}" ` +
            `alt="${encode(alt)}" style="image-rendering:pixelated">`;
    }
    ensureStripAnimation();
    const label = alt ? `role="img" aria-label="${encode(alt)}"` : 'aria-hidden="true"';
    const style = `display:inline-block;vertical-align:middle;flex-shrink:0;width:${px}px;height:${px}px;` +
        `background-image:url('${PIXEL_FRIEND_ANIMS[key]}');background-size:200% 100%;` +
        'background-repeat:no-repeat;background-position:0 0;image-rendering:pixelated';
    return `<span class="${classes} px-friend-anim" ${label} style="${style}"></span>`;
}

// Size sets the width. Preserve the aspect ratio of banners and tall cards.
export function pixelPortrait(id, { size = 64, cls = '', alt = '' } = {}) {
    if (!Object.hasOwn(PIXEL_PORTRAITS, id)) return '';
    const width = pixels(size, 64);
    const ratio = id.endsWith('_banner') ? 48 / 320 : id.startsWith('card_back_') ? 96 / 64 : 1;
    const height = Math.max(1, Math.round(width * ratio));
    return `<img class="px-portrait${cls ? ' ' + encode(cls) : ''}" src="${PIXEL_PORTRAITS[id]}" ` +
        `width="${width}" height="${height}" alt="${encode(alt)}" style="image-rendering:pixelated">`;
}

function friendTile(row, col, url, px, classes, cls, alt, extra = '') {
    const label = alt ? `role="img" aria-label="${encode(alt)}"` : 'aria-hidden="true"';
    const style = `display:inline-block;vertical-align:middle;flex-shrink:0;width:${px}px;height:${px}px;` +
        `background-image:url('${url}');background-repeat:no-repeat;image-rendering:pixelated;` +
        `background-size:${4 * px}px ${friendIds.length * px}px;background-position:${-col * px}px ${-row * px}px;${extra}`;
    return `<span class="${classes}${cls ? ' ' + encode(cls) : ''}" ${label} style="${style}"></span>`;
}

// Select "map", "skill", "alt", or "target" for the level and ability UI.
export function pixelFriendIcon(id, kind = 'skill', { size = 24, cls = '', alt = '' } = {}) {
    const row = friendIds.indexOf(friendKey(id));
    const col = friendColumns.indexOf(kind);
    if (row < 0 || col < 0) return '';
    return friendTile(row, col, FRIEND_ICONS_URL, pixels(size, 24), 'px-friend-icon', cls, alt);
}

// One cast ends just past the last frame (transparent). Loop for previews.
// Reduced motion and animated:false leave the initial frame visible.
export function pixelFriendEffect(id, { size = 48, animated = true, loop = false, cls = '', alt = '' } = {}) {
    const row = friendIds.indexOf(friendKey(id));
    if (row < 0) return '';
    const px = pixels(size, 48);
    if (animated) ensureStripAnimation();
    const classes = animated ? 'px-friend-fx' + (loop ? ' px-friend-fx-loop' : '') : 'px-friend-still';
    return friendTile(row, 0, FRIEND_FX_URL, px, classes, cls, alt, `--bb-fx-end:${-4 * px}px`);
}

const monsterIds = 'rat slime goblin skeleton mimic myconid beholder orc imp wraith wyrm golem'.split(' ');
const monsterUrls = suffix => Object.freeze(Object.fromEntries(
    monsterIds.map(id => [id, `assets/pixel/mon_${id}${suffix}.png?v=1`]),
));
export const PIXEL_MONSTERS = monsterUrls('');
export const PIXEL_MONSTER_ANIMS = monsterUrls('_anim');
export const PIXEL_WORLD_BGS = Object.freeze(Object.fromEntries(
    [
        ['cellar', 1], ['fortress', 2], ['foundry', 2], ['casino', 4],
        ['colosseum', 3], ['carnival', 6], ['speedway', 7], ['citadel', 4],
    ].flatMap(([id, fileNumber], i) => {
        const url = `assets/pixel/world_${fileNumber}_${id}.png?v=1`;
        return [[i, url], [id, url]];
    }),
));

export const WORLD_PROPS_URL = 'assets/pixel/world_props_24.png?v=1';
const propIds = 'torch gear steam ember rune shadow chest quest'.split(' ');
export const PIXEL_PROP_MAP = Object.freeze(Object.fromEntries(
    propIds.map((id, row) => [`prop_${id}`, Object.freeze([0, row])]),
));

export function pixelMonster(id, { size = 48, animated = true, cls = '', alt = '' } = {}) {
    const key = String(id).replace(/^mon_/, '');
    if (!Object.hasOwn(PIXEL_MONSTERS, key)) return '';
    const px = pixels(size, 48);
    const classes = `px-monster${cls ? ' ' + encode(cls) : ''}`;
    if (!animated) {
        return `<img class="${classes}" src="${PIXEL_MONSTERS[key]}" width="${px}" height="${px}" ` +
            `alt="${encode(alt)}" style="image-rendering:pixelated">`;
    }
    ensureStripAnimation();
    const label = alt ? `role="img" aria-label="${encode(alt)}"` : 'aria-hidden="true"';
    const style = `display:inline-block;vertical-align:middle;flex-shrink:0;width:${px}px;height:${px}px;` +
        `background-image:url('${PIXEL_MONSTER_ANIMS[key]}');background-size:200% 100%;` +
        'background-repeat:no-repeat;background-position:0 0;image-rendering:pixelated';
    return `<span class="${classes} px-monster-anim" ${label} style="${style}"></span>`;
}

export function pixelWorldProp(id, { size = 24, animated = true, cls = '' } = {}) {
    const key = `prop_${String(id).replace(/^prop_/, '')}`;
    if (!Object.hasOwn(PIXEL_PROP_MAP, key)) return '';
    const [, row] = PIXEL_PROP_MAP[key];
    const px = pixels(size, 24);
    if (animated) ensureStripAnimation();
    const classes = `px-prop${animated ? ' px-prop-anim' : ''}${cls ? ' ' + encode(cls) : ''}`;
    const style = `display:inline-block;vertical-align:middle;flex-shrink:0;width:${px}px;height:${px}px;` +
        `background-image:url('${WORLD_PROPS_URL}');background-size:200% ${propIds.length * 100}%;` +
        `background-position:0 ${-row * px}px;--bb-fx-end:200%;background-repeat:no-repeat;image-rendering:pixelated`;
    return `<span class="${classes}" aria-hidden="true" style="${style}"></span>`;
}

// 4-frame RPG combat sheets: [0] Idle, [1] Attack, [2] Hurt, [3] KO/Victory
const COMBAT_STATES = Object.freeze({ idle: 0, attack: 1, hurt: 2, ko: 3, victory: 3 });

export function pixelCombatSprite(kind, id, { state = 'idle', size = 56, cls = '', alt = '' } = {}) {
    const cleanId = String(id || '').replace(/^(mon|boss|friend|hero)_/, '');
    const prefix = kind === 'boss' ? 'boss' : kind === 'hero' ? 'hero' : 'mon';
    const url = `assets/pixel/combat/${prefix}_${cleanId}_combat.png?v=1`;
    const frame = COMBAT_STATES[state] ?? 0;
    const px = pixels(size, 56);
    const label = alt ? `role="img" aria-label="${encode(alt)}"` : 'aria-hidden="true"';
    const style = `display:inline-block;vertical-align:middle;flex-shrink:0;width:${px}px;height:${px}px;` +
        `background-image:url('${url}');background-size:400% 100%;background-repeat:no-repeat;` +
        `background-position:${-frame * px}px 0;image-rendering:pixelated`;
    return `<span class="px-combat px-combat-${encode(state)}${cls ? ' ' + encode(cls) : ''}" ${label} style="${style}"></span>`;
}

export function pixelCombatVfx(vfxKind = 'slash', { size = 56, cls = '' } = {}) {
    const allowed = new Set(['slash', 'fire', 'lightning', 'star', 'void', 'ko']);
    const key = allowed.has(vfxKind) ? vfxKind : 'slash';
    const px = pixels(size, 56);
    ensureStripAnimation();
    const url = `assets/pixel/combat/vfx_${key}.png?v=1`;
    const style = `display:inline-block;width:${px}px;height:${px}px;` +
        `background-image:url('${url}');background-size:400% 100%;background-repeat:no-repeat;` +
        `background-position:0 0;--bb-fx-end:${-4 * px}px;image-rendering:pixelated`;
    return `<span class="px-friend-fx px-combat-vfx${cls ? ' ' + encode(cls) : ''}" aria-hidden="true" style="${style}"></span>`;
}
