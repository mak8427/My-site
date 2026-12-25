// Tactile Arcade Minimalism color palettes for WebGL2 and Canvas2D renderers.

function hexToRgba(hex, a = 1) {
    const n = parseInt(hex.slice(1), 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, a];
}

export const THEMES = {
    midnight: {
        id: 'midnight',
        canvasBg: hexToRgba('#0B0F19', 1),
        canvasBgHex: '#0B0F19',
        boardFrame: hexToRgba('#151D2E', 1),
        boardFrameHex: '#151D2E',
        boardBorder: hexToRgba('#2A3955', 1),
        socket: hexToRgba('#1D283D', 1),
        socketHex: '#1D283D',
        socketHover: hexToRgba('#283854', 1),
        trayWell: hexToRgba('#121927', 1),
        trayWellActive: hexToRgba('#1A263C', 1),
        accentMint: hexToRgba('#48E5B5', 1),
        accentAmber: hexToRgba('#FFBA49', 1),
        accentGold: hexToRgba('#FFD166', 1),
        seamGlow: hexToRgba('#66F2C7', 0.92),
        intersectGlow: hexToRgba('#FFF4C8', 1.0),
        bevelLight: 0.28,
        bevelDark: 0.34,
        patternAlpha: 0.28,
        pieceColorsHex: [
            '#F26D7D', // 0: coral
            '#38BDF8', // 1: cyan
            '#A78BFA', // 2: violet
            '#FBBF24', // 3: amber
            '#34D399', // 4: mint
            '#60A5FA', // 5: cobalt
        ],
    },
    light: {
        id: 'light',
        canvasBg: hexToRgba('#F3F5F9', 1),
        canvasBgHex: '#F3F5F9',
        boardFrame: hexToRgba('#E4E9F2', 1),
        boardFrameHex: '#E4E9F2',
        boardBorder: hexToRgba('#C5D0E0', 1),
        socket: hexToRgba('#D5DDE9', 1),
        socketHex: '#D5DDE9',
        socketHover: hexToRgba('#C2CEDE', 1),
        trayWell: hexToRgba('#E8EDF5', 1),
        trayWellActive: hexToRgba('#DCE4F0', 1),
        accentMint: hexToRgba('#0E9F74', 1),
        accentAmber: hexToRgba('#D97706', 1),
        accentGold: hexToRgba('#EAB308', 1),
        seamGlow: hexToRgba('#0E9F74', 0.85),
        intersectGlow: hexToRgba('#FFFFFF', 1.0),
        bevelLight: 0.32,
        bevelDark: 0.24,
        patternAlpha: 0.30,
        pieceColorsHex: [
            '#E1495E', // 0: coral
            '#0284C7', // 1: cyan
            '#7C3AED', // 2: violet
            '#D97706', // 3: amber
            '#059669', // 4: mint
            '#2563EB', // 5: cobalt
        ],
    },
    'high-contrast': {
        id: 'high-contrast',
        canvasBg: hexToRgba('#05070B', 1),
        canvasBgHex: '#05070B',
        boardFrame: hexToRgba('#0F1522', 1),
        boardFrameHex: '#0F1522',
        boardBorder: hexToRgba('#5B7399', 1),
        socket: hexToRgba('#1A2336', 1),
        socketHex: '#1A2336',
        socketHover: hexToRgba('#314466', 1),
        trayWell: hexToRgba('#0D131F', 1),
        trayWellActive: hexToRgba('#1F2D47', 1),
        accentMint: hexToRgba('#5EFFCE', 1),
        accentAmber: hexToRgba('#FFD04F', 1),
        accentGold: hexToRgba('#FFE066', 1),
        seamGlow: hexToRgba('#5EFFCE', 0.98),
        intersectGlow: hexToRgba('#FFFFFF', 1.0),
        bevelLight: 0.42,
        bevelDark: 0.44,
        patternAlpha: 0.42,
        // Okabe-Ito-inspired high-separation palette
        pieceColorsHex: [
            '#FF6B6B', // 0: bright vermilion
            '#38D9FF', // 1: bright sky
            '#E082FF', // 2: bright magenta-violet
            '#FFD93D', // 3: bright yellow
            '#34F5A8', // 4: bright emerald
            '#5C9DFF', // 5: bright azure
        ],
    },
};

for (const t of Object.values(THEMES)) {
    t.pieceColors = t.pieceColorsHex.map((h) => hexToRgba(h, 1));
}

export function getTheme(name) {
    return THEMES[name] || THEMES.midnight;
}
