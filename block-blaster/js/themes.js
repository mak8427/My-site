// Balatro Arcade Felt, Light, and High-Contrast palettes for WebGL2 & Canvas2D renderers.

function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function hexToRgba(hex, a = 1) {
    const [r, g, b] = hexToRgb(hex);
    return [r, g, b, a];
}

// Felt liquid-swirl heat progression palettes (Streak 0-3, 4-7, 8+).
export const FELT_HEAT_PALETTES = {
    cool: {
        lo: hexToRgb('#042D29'),
        mid: hexToRgb('#075045'),
        hi: hexToRgb('#0E625A'),
    },
    warm: {
        lo: hexToRgb('#102E30'),
        mid: hexToRgb('#394439'),
        hi: hexToRgb('#79502B'),
    },
    hot: {
        lo: hexToRgb('#311D29'),
        mid: hexToRgb('#612833'),
        hi: hexToRgb('#815126'),
    },
};

export const THEMES = {
    balatro: {
        id: 'balatro',
        isFelt: true,
        canvasBg: hexToRgba('#0A1B22', 1),
        canvasBgHex: '#0A1B22',
        boardFrame: hexToRgba('#0C232A', 1),
        boardFrameHex: '#0C232A',
        boardOuterLip: hexToRgba('#06171C', 1),
        boardInnerShadow: hexToRgba('#08181C', 1),
        boardBorder: hexToRgba('#D4A55C', 1),
        boardBorderHex: '#D4A55C',
        socket: hexToRgba('#193940', 1),
        socketHex: '#193940',
        socketRim: hexToRgba('#6A898C', 0.42),
        socketHover: hexToRgba('#24464D', 1),
        trayWell: hexToRgba('#10262F', 1),
        trayWellActive: hexToRgba('#24464D', 1),
        accentMint: hexToRgba('#71F4D1', 1),
        accentAmber: hexToRgba('#FFCE66', 1),
        accentGold: hexToRgba('#FFD36D', 1),
        seamGlow: hexToRgba('#86FFE0', 0.92),
        intersectGlow: hexToRgba('#FFF4DB', 1.0),
        miniOccupiedHex: '#50DDF8',
        emblemInkHex: ['#091921', '#091921', '#091921', '#091921', '#091921', '#091921'],
        pieceColorsHex: [
            '#FF86BD', // 0: Rose (Diamond)
            '#50DDF8', // 1: Ice cyan (Trefoil)
            '#BFA0FF', // 2: Orchid (Chevron)
            '#CDEB69', // 3: Chartreuse (Cross)
            '#8BAEFF', // 4: Cornflower (Ring)
            '#FFA771', // 5: Tangerine (Double slash)
        ],
    },
    light: {
        id: 'light',
        isFelt: false,
        canvasBg: hexToRgba('#EDF1F7', 1),
        canvasBgHex: '#EDF1F7',
        boardFrame: hexToRgba('#DCE3EE', 1),
        boardFrameHex: '#DCE3EE',
        boardOuterLip: hexToRgba('#B5C2D6', 1),
        boardInnerShadow: hexToRgba('#C5D0E0', 1),
        boardBorder: hexToRgba('#627287', 1),
        boardBorderHex: '#627287',
        socket: hexToRgba('#CFD8E6', 1),
        socketHex: '#CFD8E6',
        socketRim: hexToRgba('#8A99AE', 0.45),
        socketHover: hexToRgba('#BCC8DB', 1),
        trayWell: hexToRgba('#E3E9F2', 1),
        trayWellActive: hexToRgba('#D4DFEE', 1),
        accentMint: hexToRgba('#046C4E', 1),
        accentAmber: hexToRgba('#B45309', 1),
        accentGold: hexToRgba('#D97706', 1),
        seamGlow: hexToRgba('#046C4E', 0.85),
        intersectGlow: hexToRgba('#FFFFFF', 1.0),
        miniOccupiedHex: '#0284C7',
        // Per-tile highest contrast emblem ink (white on darker enamels, dark on amber)
        emblemInkHex: ['#FFFFFF', '#FFFFFF', '#FFFFFF', '#0F172A', '#FFFFFF', '#FFFFFF'],
        pieceColorsHex: [
            '#D6336C', // 0: Rose
            '#0284C7', // 1: Cyan
            '#7C3AED', // 2: Orchid
            '#D97706', // 3: Amber-gold
            '#2563EB', // 4: Cobalt
            '#EA580C', // 5: Tangerine
        ],
    },
    'high-contrast': {
        id: 'high-contrast',
        isFelt: false,
        canvasBg: hexToRgba('#05070B', 1),
        canvasBgHex: '#05070B',
        boardFrame: hexToRgba('#0E1420', 1),
        boardFrameHex: '#0E1420',
        boardOuterLip: hexToRgba('#020408', 1),
        boardInnerShadow: hexToRgba('#070B12', 1),
        boardBorder: hexToRgba('#8BA8D6', 1),
        boardBorderHex: '#8BA8D6',
        socket: hexToRgba('#1A2336', 1),
        socketHex: '#1A2336',
        socketRim: hexToRgba('#6B82A8', 0.55),
        socketHover: hexToRgba('#314466', 1),
        trayWell: hexToRgba('#0D131F', 1),
        trayWellActive: hexToRgba('#1F2D47', 1),
        accentMint: hexToRgba('#5EFFCE', 1),
        accentAmber: hexToRgba('#FFD44D', 1),
        accentGold: hexToRgba('#FFE066', 1),
        seamGlow: hexToRgba('#5EFFCE', 0.98),
        intersectGlow: hexToRgba('#FFFFFF', 1.0),
        miniOccupiedHex: '#38D9FF',
        emblemInkHex: ['#05070B', '#05070B', '#05070B', '#05070B', '#05070B', '#05070B'],
        pieceColorsHex: [
            '#FF7AA8', // 0: bright rose
            '#38D9FF', // 1: bright sky
            '#D49CFF', // 2: bright orchid
            '#D9F96B', // 3: bright lime-chartreuse
            '#78B4FF', // 4: bright azure
            '#FFAD66', // 5: bright tangerine
        ],
    },
};

for (const t of Object.values(THEMES)) {
    t.pieceColors = t.pieceColorsHex.map((h) => hexToRgba(h, 1));
    t.emblemInks = t.emblemInkHex.map((h) => hexToRgb(h));
}

export function normalizeThemeName(name) {
    if (name === 'light' || name === 'high-contrast' || name === 'balatro') return name;
    return 'balatro';
}

export function getTheme(name) {
    return THEMES[normalizeThemeName(name)];
}
