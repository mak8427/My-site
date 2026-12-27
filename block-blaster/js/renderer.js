// High-craft 4-stage Instanced WebGL2 Renderer + full-parity Canvas2D fallback (Balatro Arcade Felt spec).
// Features: enameled counter bevels, streak foil sweep, 6 SDF colorblind emblems, 3D velocity-tilt drag projection,
// finite 2.2s deal sway, protected clear particles, All Clear harmonic ring, and 0-idle RAF.

import { getTheme } from './themes.js';
import { isBitSet } from './wasm-bridge.js';

const MAX_INSTANCES = 2048;
const FLOATS_PER_INSTANCE = 12; // aRect(4), aColor(4), aStyle(4)
const MAX_PARTICLES = 120;

// Durations in ms, travel and ring radii in grid steps. Keeping the effect
// in board space lets it follow a resize without restarting the animation.
const AMBER = [1, 0.56, 0.08];
const GOLD = [1, 0.81, 0.21];
const GLINT = [1, 0.98, 0.75];
const RUBY = [0.92, 0.09, 0.22];
const MINT = [0.16, 1, 0.66];
const PINK = [1.0, 0.42, 0.76];
const HOT_PINK = [1.0, 0.20, 0.62];
const CYAN = [0.22, 0.94, 1.0];
const ELEC_BLUE = [0.18, 0.72, 1.0];
const VIOLET = [0.62, 0.26, 1.0];
const EMERALD = [0.16, 0.88, 0.48];
const IRON = [0.54, 0.62, 0.72];
const BRASS = [0.90, 0.66, 0.22];
const ICE = [0.76, 0.97, 1.0];
const MAGENTA = [0.94, 0.28, 0.96];
const OBSIDIAN = [0.24, 0.16, 0.22];
const CAMPAIGN_FX = {
    detonate: { count: 18, lifeMs: 480, colors: [RUBY, AMBER, GLINT, AMBER], ring: [RUBY, AMBER], radius: 2.25, shake: 6.5 },
    chisel: { count: 10, lifeMs: 340, colors: [RUBY, [0.58, 0.72, 0.86], [0.91, 1, 1]], shake: 3.5 },
    mortar: { count: 10, lifeMs: 460, colors: [GOLD, GLINT, AMBER], ring: [MINT, [0.75, 1, 0.86]], radius: 1.15 },
    midas: { count: 14, lifeMs: 680, colors: [GOLD, AMBER], ring: [AMBER, GLINT], radius: 1.65 },
    relic_crack: { count: 16, lifeMs: 540, colors: [RUBY, GOLD, RUBY, GLINT], ring: [GOLD, GLINT], radius: 1.85 },
    pot_claim: { count: 14, lifeMs: 620, colors: [GOLD, AMBER] },
    quadrant_shift: { count: 0, lifeMs: 520, ring: [[0.91, 0.63, 0.24], MINT], radius: 2 },
    // 8-Friend Boss VFX specs
    isa_trick: { count: 14, lifeMs: 460, colors: [PINK, GOLD, GLINT, HOT_PINK], ring: [PINK, GOLD], radius: 1.55, shake: 2.4, fxStyle: 'sparkle' },
    isa_caught: { count: 18, lifeMs: 620, colors: [GOLD, AMBER, GLINT, PINK], ring: [GOLD, GLINT], radius: 2.05, shake: 4.0, fxStyle: 'coin' },
    isa_fizzle: { count: 10, lifeMs: 440, colors: [PINK, GLINT, [0.85, 0.72, 1.0]], fxStyle: 'sparkle' },
    fork_open: { count: 14, lifeMs: 540, colors: [GOLD, RUBY, GLINT], ring: [GOLD, RUBY], radius: 2.15, fxStyle: 'sparkle' },
    fork_broken: { count: 18, lifeMs: 580, colors: [MINT, GOLD, EMERALD, GLINT], ring: [MINT, GOLD], radius: 2.35, shake: 4.5, fxStyle: 'shard' },
    relay_laser: { count: 18, lifeMs: 420, colors: [CYAN, GLINT, BRASS, ELEC_BLUE], ring: [CYAN, GLINT], radius: 1.45, shake: 3.5, fxStyle: 'laser' },
    conveyor_jam: { count: 16, lifeMs: 500, colors: [AMBER, BRASS, IRON, GLINT], ring: [AMBER, GLINT], radius: 1.75, shake: 5.5, fxStyle: 'shard' },
    system_override: { count: 20, lifeMs: 560, colors: [ELEC_BLUE, CYAN, GLINT, ICE], ring: [ELEC_BLUE, CYAN], radius: 2.45, shake: 5.0, fxStyle: 'shard' },
    doom_drop: { count: 18, lifeMs: 540, colors: [EMERALD, IRON, OBSIDIAN, MINT], ring: [EMERALD, IRON], radius: 2.15, shake: 7.0, shakeMs: 150, fxStyle: 'debris' },
    arise: { count: 24, lifeMs: 780, colors: [VIOLET, CYAN, OBSIDIAN, ELEC_BLUE], ring: [VIOLET, CYAN], radius: 3.35, shake: 6.0, shakeMs: 180, fxStyle: 'arise' },
    starr_drop_open: { count: 22, lifeMs: 680, colors: [GOLD, CYAN, PINK, MINT, VIOLET, GLINT], ring: [GOLD, GLINT], radius: 2.6, shake: 3.5, fxStyle: 'sparkle' },
    meteor: { count: 20, lifeMs: 560, colors: [RUBY, AMBER, GOLD, GLINT], ring: [RUBY, AMBER], radius: 2.3, shake: 6.8, shakeMs: 150, fxStyle: 'debris' },
    titan_strike: { count: 24, lifeMs: 640, colors: [RUBY, AMBER, OBSIDIAN, GLINT], ring: [RUBY, AMBER], radius: 3.2, shake: 8.5, shakeMs: 240, fxStyle: 'debris' },
    guard_break: { count: 20, lifeMs: 580, colors: [CYAN, GOLD, GLINT, MINT], ring: [CYAN, GOLD], radius: 2.55, shake: 5.5, shakeMs: 130, fxStyle: 'shard' },
    chaos_wheel: { count: 20, lifeMs: 660, colors: [MAGENTA, CYAN, GOLD, MINT, PINK], ring: [MAGENTA, CYAN], radius: 2.1, fxStyle: 'confetti' },
    sugar_rush: { count: 20, lifeMs: 500, colors: [HOT_PINK, PINK, GOLD, GLINT], ring: [HOT_PINK, GLINT], radius: 2.2, shake: 3.0, fxStyle: 'streak' },
    combo_freeze: { count: 18, lifeMs: 640, colors: [ICE, CYAN, ELEC_BLUE, GLINT], ring: [CYAN, ICE], radius: 2.35, fxStyle: 'frost' },
};
export const CAMPAIGN_EFFECT_SPECS = CAMPAIGN_FX;

function campaignTargets(kind, cells, opts, overlay) {
    const targets = [];
    const safeCells = Array.isArray(cells) ? cells : [];
    const safeOpts = opts && typeof opts === 'object' ? opts : {};
    const valid = n => Number.isInteger(n) && n >= 0 && n < 8;
    for (const cell of safeCells) {
        if (!cell) continue;
        const x = Array.isArray(cell) ? cell[0] : cell.x;
        const y = Array.isArray(cell) ? cell[1] : cell.y;
        if (valid(x) && valid(y)) targets.push({ x, y });
    }
    if (kind === 'quadrant_shift') {
        const q = safeOpts.quadrant ?? safeOpts.hotQuadrant ?? (targets.length ? null : overlay?.hotQuadrant);
        if (valid(q) && q < 4) return [{ x: (q & 1) * 4 + 1.5, y: (q >> 1) * 4 + 1.5 }];
    }
    if (kind === 'pot_claim' && !targets.length) {
        const lanes = safeOpts.row != null || safeOpts.col != null || safeOpts.contestedRow != null || safeOpts.contestedCol != null
            ? safeOpts : overlay;
        const row = lanes?.row ?? lanes?.contestedRow;
        const col = lanes?.col ?? lanes?.contestedCol;
        for (let i = 0; i < 8; i++) {
            if (valid(row)) targets.push({ x: i, y: row });
            if (valid(col) && i !== row) targets.push({ x: col, y: i });
        }
    }
    if (!targets.length && Number.isInteger(safeOpts.lane) && safeOpts.lane >= 0 && safeOpts.lane <= 15) {
        const l = safeOpts.lane;
        for (let i = 0; i < 8; i++) {
            targets.push(l < 8 ? { x: i, y: l } : { x: l - 8, y: i });
        }
    }
    return targets.length ? targets : [{ x: 3.5, y: 3.5 }];
}

const VERT_SRC = `#version 300 es
precision highp float;

layout(location = 0) in vec2 aQuad;     // [0..1, 0..1]
layout(location = 1) in vec4 aRect;     // x, y, w, h (CSS px)
layout(location = 2) in vec4 aColor;    // r, g, b, a
layout(location = 3) in vec4 aStyle;    // radius, kind, patternId, extra

uniform vec2 uResolution;
uniform vec2 uShake;
uniform ivec2 uTiltRange;
uniform vec2 uTiltPivot;
uniform mat3 uTiltMat;

out vec2 vUv;
out vec2 vSize;
out vec4 vColor;
out vec4 vStyle;

void main() {
    vec2 pos = aRect.xy + aQuad * aRect.zw + uShake;
    if (gl_InstanceID >= uTiltRange.x && gl_InstanceID < uTiltRange.y) {
        vec3 a = uTiltMat * vec3(pos - uShake - uTiltPivot, 0.0);
        pos = uTiltPivot + a.xy * (900.0 / (900.0 - a.z)) + uShake;
    }
    vec2 clip = (pos / uResolution) * 2.0 - 1.0;
    clip.y = -clip.y;
    gl_Position = vec4(clip, 0.0, 1.0);
    vUv = aQuad;
    vSize = aRect.zw;
    vColor = aColor;
    vStyle = aStyle;
}
`;

const FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vUv;
in vec2 vSize;
in vec4 vColor;
in vec4 vStyle;

uniform float uFoil;
uniform float uSweep;
uniform vec4 uSocketRim;
uniform vec3 uEmblemInks[6];
uniform sampler2D uTileAtlas;
uniform float uTileRow;

out vec4 outColor;

float sdRoundBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + vec2(r);
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

// 6 high-contrast geometric SDF emblems (Diamond, Trefoil, Chevron, Cross, Ring, Double Slash)
float patternMask(vec2 uv, float pid) {
    vec2 p = uv - 0.5;
    float x = abs(p.x);
    float y = abs(p.y);
    float d;
    int i = int(pid + 0.5);

    if (i == 0) {
        d = (x + y - 0.26) * 0.7071;
    } else if (i == 1) {
        d = min(length(p + vec2(0.0, 0.118)), length(vec2(x - 0.113, p.y - 0.075))) - 0.104;
    } else if (i == 2) {
        d = max(x - 0.235, abs(p.y + 0.105 - 0.88 * x) * 0.75 - 0.056);
    } else if (i == 3) {
        d = max(max(x, y) - 0.223, min(x, y) - 0.062);
    } else if (i == 4) {
        d = abs(length(p) - 0.177) - 0.053;
    } else {
        d = max(max(x, y) - 0.222, abs(abs(p.x + p.y) * 0.7071 - 0.102) - 0.052);
    }

    float aa = max(0.5 * fwidth(d), 0.001);
    return 1.0 - smoothstep(-aa, aa, d);
}

void main() {
    float radius = vStyle.x;
    int kind = int(vStyle.y + 0.5);
    float patternId = vStyle.z;
    float extra = vStyle.w;

    vec2 halfSize = vSize * 0.5;
    vec2 p = (vUv - 0.5) * vSize;

    // Kind 4: Campaign strokes use CSS-pixel half-width and centerline
    // radius. A zero half-width retains the original soft All Clear wave.
    if (kind == 4) {
        if (radius > 0.0) {
            float edge = abs(length(p) - extra) - radius;
            float aa = max(fwidth(edge), 0.001);
            float coverage = 1.0 - smoothstep(-0.5 * aa, 0.5 * aa, edge);
            outColor = vec4(vColor.rgb, vColor.a * coverage);
            return;
        }
        float dist = length(vUv - 0.5) * 2.0;
        float ringPos = extra * 1.15;
        float band = exp(-pow((dist - ringPos) * 7.5, 2.0));
        float alpha = band * (1.0 - smoothstep(0.55, 1.0, extra)) * vColor.a;
        if (alpha < 0.004) discard;
        outColor = vec4(vColor.rgb, alpha);
        return;
    }

    // Kind 5: Small rotated diamond pip (e.g. selected tray brass indicator)
    if (kind == 5) {
        float dd = (abs(p.x) + abs(p.y)) * 0.7071 - min(halfSize.x, halfSize.y) * 0.7071;
        float aa = max(fwidth(dd), 0.75);
        float a = (1.0 - smoothstep(-aa * 0.5, aa * 0.5, dd)) * vColor.a;
        if (a <= 0.002) discard;
        outColor = vec4(vColor.rgb, a);
        return;
    }

    float safeRadius = max(0.0, min(radius, min(halfSize.x, halfSize.y)));
    float d = sdRoundBox(p, halfSize, safeRadius);
    float aa = max(fwidth(d), 0.75);
    float shapeAlpha = 1.0 - smoothstep(-aa * 0.5, aa * 0.5, d);
    if (shapeAlpha <= 0.002) discard;

    vec3 col = vColor.rgb;
    float alpha = vColor.a * shapeAlpha;

    if (kind == 0) {
        // Flat rounded box or crisp outline border when extra > 0.5
        if (extra > 0.5) {
            float inner = smoothstep(-extra - aa, -extra + aa * 0.5, d);
            alpha *= inner;
        }
    } else if (kind == 1) {
        if (uTileRow >= 0.0) {
            vec2 texUv = vec2((6.0 + clamp(vUv.x, 0.002, 0.998)) / 7.0, (uTileRow + clamp(vUv.y, 0.002, 0.998)) / 16.0);
            vec4 tex = texture(uTileAtlas, texUv);
            col = tex.rgb + vec3(0.08, 0.14, 0.16) * extra;
            alpha = tex.a * vColor.a;
        } else {
            // Recessed felt socket: crisp 1px inside rim, darkened upper edge, restrained lower reflection
            float topShadow = (1.0 - smoothstep(0.0, 0.34, vUv.y)) * 0.18;
            float botRim = smoothstep(0.78, 1.0, vUv.y) * 0.08;
            float innerRim = smoothstep(-1.6 - aa, -1.0, d) * (1.0 - smoothstep(-0.2, 0.4, d));
            col = col * (1.0 - topShadow) + vec3(botRim);
            col = mix(col, uSocketRim.rgb, innerRim * uSocketRim.a);
            col += vec3(0.05, 0.11, 0.12) * extra;
        }
    } else if (kind == 2) {
        bool hasAtlasTile = (uTileRow >= 0.0 && patternId >= 0.0);
        float glint = 1.0 - smoothstep(
            0.012, 0.065,
            abs(vUv.y + 0.31 * vUv.x - 0.31 - 1.10 * uSweep)
        );
        if (hasAtlasTile) {
            float rawCol = patternId >= 15.5 ? (patternId - 16.0) : patternId;
            float cCol = clamp(floor(rawCol + 0.5), 0.0, 5.0);
            vec2 texUv = vec2((cCol + clamp(vUv.x, 0.002, 0.998)) / 7.0, (uTileRow + clamp(vUv.y, 0.002, 0.998)) / 16.0);
            vec4 tex = texture(uTileAtlas, texUv);
            col = mix(tex.rgb, vec3(1.0), min(0.45, 0.30 * extra + 0.24 * uFoil * glint));
            alpha = tex.a * vColor.a;
            if (patternId >= 15.5) {
                int pIdx = clamp(int(cCol + 0.5), 0, 5);
                col = mix(col, uEmblemInks[pIdx], patternMask(vUv, cCol));
            }
        } else {
            // Polished enamel counter with card-thickness bottom lip & streak foil sheen
            float h = clamp(0.10 * vSize.y, 1.0, 4.0);
            float f = sdRoundBox(
                p + vec2(0.0, 0.5 * h),
                halfSize - vec2(0.0, 0.5 * h),
                max(0.0, min(radius, 0.34 * vSize.y))
            );
            float face = 1.0 - smoothstep(-0.5 * aa, 0.5 * aa, f);
            float sx = max(vSize.x, 1.0);
            float edge = smoothstep(-0.085 * sx, -0.012 * sx, f);
            float top = 1.0 - smoothstep(0.0, 0.32, vUv.y);

            vec3 enamel = mix(col, vec3(1.0), 0.06 + 0.18 * top + 0.19 * edge * (1.0 - vUv.y));
            enamel = mix(enamel, vec3(1.0), min(0.45, 0.32 * extra + 0.22 * uFoil * glint));
            col = mix(0.56 * col, enamel, face);

            if (patternId >= 15.5) {
                float cCol = clamp(floor(patternId - 16.0 + 0.5), 0.0, 5.0);
                int pIdx = clamp(int(cCol + 0.5), 0, 5);
                col = mix(col, uEmblemInks[pIdx], patternMask(vUv, cCol));
            }
        }
    } else if (kind == 3) {
        // Soft luminous seam / glow / drop shadow
        float soft = 1.0 - smoothstep(-max(radius, 4.0), 0.5, d);
        alpha *= mix(0.45, 1.0, soft);
    }

    outColor = vec4(clamp(col, 0.0, 1.0), alpha);
}
`;

function clamp(x, a, b) {
    return Math.max(a, Math.min(b, x));
}

function writeTiltMatrix(out, pitch, yaw, roll) {
    const cx = Math.cos(pitch), sx = Math.sin(pitch);
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const cz = Math.cos(roll), sz = Math.sin(roll);
    out[0] = cy * cz;                out[1] = cy * sz;                out[2] = -sy;
    out[3] = sx * sy * cz - cx * sz; out[4] = sx * sy * sz + cx * cz; out[5] = sx * cy;
    out[6] = cx * sy * cz + sx * sz; out[7] = cx * sy * sz - sx * cz; out[8] = cx * cy;
    return out;
}

const IDENTITY_MAT3 = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);

export function computeStageLayout(width, height) {
    const padX = Math.max(8, Math.min(18, width * 0.025));
    const padTop = 8;
    const padBottom = 10;
    const trayGap = Math.max(12, Math.min(20, height * 0.024));

    const maxBoardByW = width - padX * 2;
    const maxBoardByH = (height - padTop - padBottom - trayGap) * 0.76;
    const boardSize = Math.max(220, Math.floor(Math.min(maxBoardByW, maxBoardByH)));
    const boardX = Math.floor((width - boardSize) * 0.5);
    const boardY = padTop;

    const framePad = Math.max(7, Math.round(boardSize * 0.022));
    const gap = Math.max(2, Math.round(boardSize * 0.008));
    const inner = boardSize - framePad * 2;
    const cellSize = (inner - gap * 7) / 8;
    const gridX = boardX + framePad;
    const gridY = boardY + framePad;

    const trayY = boardY + boardSize + trayGap;
    const trayH = Math.max(84, Math.min(144, Math.floor(height - trayY - padBottom)));
    const traySlotGap = Math.max(8, Math.round(boardSize * 0.024));
    const slotW = (boardSize - traySlotGap * 2) / 3;
    const slots = [0, 1, 2].map((i) => ({
        x: boardX + i * (slotW + traySlotGap),
        y: trayY,
        w: slotW,
        h: trayH,
        cx: boardX + i * (slotW + traySlotGap) + slotW * 0.5,
        cy: trayY + trayH * 0.5,
    }));

    return {
        width,
        height,
        boardX,
        boardY,
        boardSize,
        framePad,
        gap,
        cellSize,
        gridX,
        gridY,
        trayY,
        trayH,
        slots,
    };
}

export class StageRenderer {
    constructor(containerEl, pieces, opts = {}) {
        this.container = containerEl;
        this.pieces = pieces;
        this.theme = getTheme(opts.theme || 'balatro');
        this.colorblind = !!opts.colorblind;
        this.reducedMotion = !!opts.reducedMotion;
        this.forceCanvas2d = !!opts.forceCanvas2d;

        this.canvas = null;
        this.kind = 'canvas2d';
        this.gl = null;
        this.ctx2d = null;
        this.program = null;
        this.vao = null;
        this.quadBuf = null;
        this.instanceBuf = null;
        this.instanceData = new Float32Array(MAX_INSTANCES * FLOATS_PER_INSTANCE);
        this.instanceCount = 0;

        this.dpr = 1;
        this.width = 480;
        this.height = 640;
        this.layout = computeStageLayout(480, 640);

        // Transient non-blocking effects
        this.particles = [];
        this.settleCells = [];
        this.clearFlashes = []; // { clearedRows, clearedCols, startMs, allClear }
        this.allClearRings = [];
        this.campaignEffects = [];
        this._fxColor = new Float32Array(4);
        this.shakeEndMs = 0;
        this.shakeDurationMs = 110;
        this.shakeMag = 0;
        this.dealSwayStartMs = 0;
        this.foilStartMs = 0;
        this.foilStrength = 0;

        // Pre-allocated hot-path buffers (ZERO GC per frame!)
        this._emblemInksBuf = new Float32Array(18);
        this._tiltMatBuf = new Float32Array(9);
        this._settleScales = new Float32Array(64);
        this._syncEmblemInks();

        // Drag 3D velocity-tilt state (angles only — pointer position stays 1:1!)
        this._tilt = {
            wasActive: false,
            prevX: 0,
            prevY: 0,
            lastMoveMs: 0,
            lastFrameMs: 0,
            vx: 0,
            vy: 0,
            pitch: 0,
            yaw: 0,
            roll: 0,
            rangeStart: 0,
            rangeEnd: 0,
            pivotX: 0,
            pivotY: 0,
        };

        this.renderState = null;
        this.battleTheme = null;
        this.battleTileRow = -1;
        this.tileAtlasImg = null;
        this.tileAtlasTex = null;
        this.tileAtlasReady = false;
        this._rafId = 0;
        this._dirty = true;
        this._boundFrame = (ts) => this._onFrame(ts);
        this._initBackend();
    }

    _ensureTileAtlasLoaded() {
        if (this.tileAtlasImg || typeof Image === 'undefined') return;
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
            this.tileAtlasReady = img.naturalWidth >= 112 && img.naturalHeight >= 256;
            if (this.tileAtlasReady && this.gl && !this.gl.isContextLost()) {
                this._uploadTileAtlasGl(this.gl, img);
            }
            this.requestRender();
        };
        img.src = 'assets/pixel/block_tiles_16.png?v=1';
        this.tileAtlasImg = img;
    }

    _uploadTileAtlasGl(gl, img) {
        if (!gl || !img) return;
        if (!this.tileAtlasTex) this.tileAtlasTex = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.tileAtlasTex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    }

    setBattleTheme(themeSpec) {
        if (!themeSpec) {
            this.battleTheme = null;
            this.battleTileRow = -1;
            this.requestRender();
            return;
        }
        const parseRgba = (hex, a = 1) => {
            if (typeof hex !== 'string') return null;
            const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
            if (!m) return null;
            const n = parseInt(m[1], 16);
            return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, a];
        };
        this.battleTheme = {
            ...themeSpec,
            frameRgba: parseRgba(themeSpec.boardBg, 0.90),
            borderRgba: parseRgba(themeSpec.boardFrame || themeSpec.accent, 0.96),
            wellRgba: parseRgba(themeSpec.boardBg, 0.84),
        };
        this.battleTileRow = Number.isInteger(themeSpec.tileRow) ? clamp(themeSpec.tileRow, 0, 15) : -1;
        if (this.battleTileRow >= 0) this._ensureTileAtlasLoaded();
        this.requestRender();
    }

    _createFreshCanvas() {
        if (this.canvas && this.canvas.parentNode) {
            this.canvas.parentNode.removeChild(this.canvas);
        }
        const c = document.createElement('canvas');
        c.className = 'bb-stage-canvas';
        c.setAttribute('aria-label', 'Block Blaster 8 by 8 board and piece tray');
        this.container.appendChild(c);
        this.canvas = c;
        return c;
    }

    _initBackend() {
        const canvas = this._createFreshCanvas();
        if (!this.forceCanvas2d) {
            const gl = canvas.getContext('webgl2', {
                alpha: true,
                antialias: true,
                depth: false,
                powerPreference: 'high-performance',
                preserveDrawingBuffer: false,
            });
            if (gl && this._setupWebGL2(gl)) {
                this.gl = gl;
                this.kind = 'webgl2';
                canvas.addEventListener('webglcontextlost', (e) => {
                    e.preventDefault();
                    this._stopLoop();
                });
                canvas.addEventListener('webglcontextrestored', () => {
                    if (this._setupWebGL2(gl)) {
                        this.resize();
                        this.requestRender();
                    } else {
                        this._fallbackToCanvas2D();
                    }
                });
                this.resize();
                return;
            }
        }
        this._fallbackToCanvas2D();
    }

    _fallbackToCanvas2D() {
        this.gl = null;
        this.program = null;
        this.vao = null;
        this.quadBuf = null;
        this.instanceBuf = null;
        const canvas = this._createFreshCanvas();
        this.ctx2d = canvas.getContext('2d', { alpha: true });
        this.kind = 'canvas2d';
        this.resize();
        this.requestRender();
    }

    _compileShader(gl, type, src) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
            gl.deleteShader(s);
            return null;
        }
        return s;
    }

    _setupWebGL2(gl) {
        const vs = this._compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
        const fs = this._compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
        if (!vs || !fs) return false;
        const prog = gl.createProgram();
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
            gl.deleteProgram(prog);
            return false;
        }
        this.program = prog;
        this.uResolution = gl.getUniformLocation(prog, 'uResolution');
        this.uShake = gl.getUniformLocation(prog, 'uShake');
        this.uTiltRange = gl.getUniformLocation(prog, 'uTiltRange');
        this.uTiltPivot = gl.getUniformLocation(prog, 'uTiltPivot');
        this.uTiltMat = gl.getUniformLocation(prog, 'uTiltMat');
        this.uFoil = gl.getUniformLocation(prog, 'uFoil');
        this.uSweep = gl.getUniformLocation(prog, 'uSweep');
        this.uSocketRim = gl.getUniformLocation(prog, 'uSocketRim');
        this.uEmblemInks = gl.getUniformLocation(prog, 'uEmblemInks');
        this.uTileAtlas = gl.getUniformLocation(prog, 'uTileAtlas');
        this.uTileRow = gl.getUniformLocation(prog, 'uTileRow');
        // Initialize 1x1 dummy texture so sampler2D is always complete before atlas loads
        this.tileAtlasTex = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.tileAtlasTex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));
        if (this.tileAtlasReady && this.tileAtlasImg) {
            this._uploadTileAtlasGl(gl, this.tileAtlasImg);
        }

        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);

        const quadBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

        const instBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
        gl.bufferData(gl.ARRAY_BUFFER, this.instanceData.byteLength, gl.DYNAMIC_DRAW);
        const stride = FLOATS_PER_INSTANCE * 4;
        for (let loc = 1; loc <= 3; loc++) {
            gl.enableVertexAttribArray(loc);
            gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, stride, (loc - 1) * 16);
            gl.vertexAttribDivisor(loc, 1);
        }

        gl.bindVertexArray(null);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        this.vao = vao;
        this.quadBuf = quadBuf;
        this.instanceBuf = instBuf;
        return true;
    }

    _syncEmblemInks() {
        for (let i = 0; i < 6; i++) {
            this._emblemInksBuf[i * 3] = this.theme.emblemInks[i][0];
            this._emblemInksBuf[i * 3 + 1] = this.theme.emblemInks[i][1];
            this._emblemInksBuf[i * 3 + 2] = this.theme.emblemInks[i][2];
        }
    }

    setOptions({ theme, colorblind, reducedMotion }) {
        if (theme) {
            this.theme = getTheme(theme);
            this._syncEmblemInks();
        }
        if (typeof colorblind === 'boolean') this.colorblind = colorblind;
        if (typeof reducedMotion === 'boolean') {
            this.reducedMotion = reducedMotion;
            if (this.reducedMotion) {
                this.particles.length = 0;
                this.settleCells.length = 0;
                this.clearFlashes.length = 0;
                this.allClearRings.length = 0;
                this.campaignEffects.length = 0;
                this.shakeEndMs = 0;
                this.dealSwayStartMs = 0;
                this.foilStartMs = 0;
                this.foilStrength = 0;
                this._resetTilt();
            }
        }
        this.requestRender();
    }

    _resetTilt() {
        this._tilt.wasActive = false;
        this._tilt.vx = 0;
        this._tilt.vy = 0;
        this._tilt.pitch = 0;
        this._tilt.yaw = 0;
        this._tilt.roll = 0;
        this._tilt.rangeStart = 0;
        this._tilt.rangeEnd = 0;
    }

    triggerDealSway() {
        if (this.reducedMotion) return;
        this.dealSwayStartMs = performance.now();
        this.requestRender();
    }

    resize() {
        const rect = this.container.getBoundingClientRect();
        const w = Math.max(280, Math.floor(rect.width || 480));
        const h = Math.max(360, Math.floor(rect.height || 620));
        this.dpr = clamp(window.devicePixelRatio || 1, 1, 2);
        this.width = w;
        this.height = h;
        this.canvas.width = Math.round(w * this.dpr);
        this.canvas.height = Math.round(h * this.dpr);
        this.canvas.style.width = `${w}px`;
        this.canvas.style.height = `${h}px`;
        this.layout = computeStageLayout(w, h);
        this.requestRender();
    }

    setState(snapshot) {
        if (this.renderState?.campaignOverlay && !snapshot?.campaignOverlay) {
            this.campaignEffects.length = 0;
            if (this.shakeMag > 2) this.shakeEndMs = 0;
        }
        this.renderState = snapshot;
        this.requestRender();
    }

    hitBoardCell(localX, localY) {
        const { gridX, gridY, cellSize, gap } = this.layout;
        const step = cellSize + gap;
        const rx = localX - gridX;
        const ry = localY - gridY;
        const boardSpan = cellSize * 8 + gap * 7;
        if (rx < 0 || ry < 0 || rx >= boardSpan || ry >= boardSpan) return null;
        const x = Math.floor(rx / step);
        const y = Math.floor(ry / step);
        if (x < 0 || x > 7 || y < 0 || y > 7) return null;
        return { x, y };
    }

    triggerPlacementEffects({ placedMaskLo, placedMaskHi, clearedMaskLo, clearedMaskHi, clearedRows = 0, clearedCols = 0, cellColorsBefore, lines, streak = 0, allClear }) {
        if (this.reducedMotion) {
            this.requestRender();
            return;
        }
        const now = performance.now();

        for (let bit = 0; bit < 64; bit++) {
            if (isBitSet(placedMaskLo, placedMaskHi, bit) && !isBitSet(clearedMaskLo, clearedMaskHi, bit)) {
                this.settleCells.push({ bit, startMs: now });
            }
        }

        if (lines > 0) {
            // Instant electric flash bar along cleared rows/columns (150ms)
            this.clearFlashes.push({ clearedRows, clearedCols, startMs: now, allClear });
            if (streak >= 4) {
                this.foilStartMs = now;
                this.foilStrength = Math.min(1.0, 0.6 + ((streak - 4) / 4) * 0.4);
            }

            const { gridX, gridY, cellSize, gap } = this.layout;
            let sumX = 0;
            let sumY = 0;
            let clearedCount = 0;
            for (let bit = 0; bit < 64; bit++) {
                if (!isBitSet(clearedMaskLo, clearedMaskHi, bit)) continue;
                const gx = bit & 7;
                const gy = bit >> 3;
                const cx = gridX + gx * (cellSize + gap) + cellSize * 0.5;
                const cy = gridY + gy * (cellSize + gap) + cellSize * 0.5;
                sumX += cx;
                sumY += cy;
                clearedCount++;
                const colorIdx = cellColorsBefore ? cellColorsBefore[bit] : 0;
                const count = allClear ? 3 : 2;
                for (let k = 0; k < count; k++) {
                    if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
                    const angle = ((bit * 73 + k * 137) % 360) * (Math.PI / 180);
                    const speed = 55 + ((bit * 29 + k * 53) % 115);
                    this.particles.push({
                        x: cx,
                        y: cy,
                        vx: Math.cos(angle) * speed,
                        vy: Math.sin(angle) * speed - 25,
                        size: cellSize * (0.28 + ((k * 17) % 15) * 0.014),
                        colorIdx: colorIdx % 6,
                        startMs: now,
                        lifeMs: 360 + ((bit * 13 + k * 41) % 140),
                    });
                }
            }
            if (allClear && clearedCount > 0) {
                this.allClearRings.push({ cx: sumX / clearedCount, cy: sumY / clearedCount, startMs: now });
            }
            if ((lines >= 2 || allClear) && (now >= this.shakeEndMs || this.shakeMag <= 2)) {
                this.shakeMag = allClear ? 2.0 : 1.4;
                this.shakeDurationMs = 110;
                this.shakeEndMs = now + this.shakeDurationMs;
            }
        }
        this.requestRender();
    }

    // cells accepts [x, y] pairs or {x, y}. Boss events can instead specify
    // {row, col} or {quadrant} (0..3, reading order) without enumerating cells.
    triggerCampaignEffect(kind, cells = [], opts = {}) {
        if (this.reducedMotion || !Object.hasOwn(CAMPAIGN_FX, kind)) return;
        const spec = CAMPAIGN_FX[kind];
        const now = performance.now();
        const targets = campaignTargets(kind, cells, opts, this.renderState?.campaignOverlay);
        const cx = targets.reduce((sum, p) => sum + p.x, 0) / targets.length;
        const cy = targets.reduce((sum, p) => sum + p.y, 0) / targets.length;
        const particles = [];
        for (let i = 0; i < spec.count; i++) {
            const angle = 2 * Math.PI * (i + 0.25) / spec.count;
            const variation = ((i * 37 + 13) % 97) / 97;
            const speed = (kind === 'chisel' ? 0.85 : 2.25) * (0.55 + variation * 0.65);
            let x = cx, y = cy;
            let dx = Math.cos(angle) * speed;
            let dy = Math.sin(angle) * speed - 0.45;
            let gravity = 1.15;
            let size = 0.13 + variation * 0.14;
            if (kind === 'midas' || kind === 'pot_claim' || kind === 'mortar' || spec.fxStyle === 'coin') {
                const target = targets[Math.floor((i + 0.5) * targets.length / spec.count)];
                x = target.x + Math.cos(angle * 5) * 0.32;
                y = target.y + Math.sin(angle * 3) * 0.23;
                dx = Math.cos(angle) * (kind === 'mortar' ? 0.84 : 0.35);
                dy = -1.6 - variation * 1.35;
                gravity = 2.45;
                if (kind === 'midas') {
                    dy *= 0.38;
                    gravity = 0;
                }
                if (kind === 'pot_claim' || spec.fxStyle === 'coin') size = 0.26;
            } else if (spec.fxStyle === 'laser') {
                const target = targets[Math.floor((i + 0.5) * targets.length / spec.count)];
                x = target.x + Math.cos(angle * 3) * 0.22;
                y = target.y + Math.sin(angle * 3) * 0.22;
                dx = Math.cos(angle) * (1.2 + variation * 1.1);
                dy = Math.sin(angle) * (1.2 + variation * 1.1);
                gravity = 0.25;
                size = 0.14 + variation * 0.10;
            } else if (spec.fxStyle === 'streak') {
                const target = targets[Math.floor((i + 0.5) * targets.length / spec.count)];
                x = target.x - 0.6 + variation * 0.5;
                y = target.y + Math.sin(angle * 2) * 1.1;
                dx = 2.8 + variation * 2.4;
                dy = (variation - 0.5) * 0.9;
                gravity = 0;
                size = 0.16 + variation * 0.10;
            } else if (spec.fxStyle === 'frost') {
                const target = targets[Math.floor((i + 0.5) * targets.length / spec.count)];
                x = target.x + Math.cos(angle) * 0.35;
                y = target.y + Math.sin(angle) * 0.35;
                dx = Math.cos(angle) * (1.1 + variation * 0.8);
                dy = Math.sin(angle) * (1.1 + variation * 0.8) - 0.2;
                gravity = 0.15;
                size = 0.15 + variation * 0.12;
            } else if (spec.fxStyle === 'confetti') {
                const swirl = angle + variation * 0.7;
                dx = Math.cos(swirl) * (1.4 + variation * 1.35);
                dy = Math.sin(swirl) * (1.2 + variation * 0.9) - 1.1;
                gravity = 1.85;
                size = 0.16 + variation * 0.10;
            } else if (spec.fxStyle === 'arise') {
                const target = targets[Math.floor((i + 0.5) * targets.length / spec.count)];
                x = target.x + Math.cos(angle) * 0.4;
                y = target.y + Math.sin(angle) * 0.4;
                dx = Math.cos(angle) * (1.6 + variation * 1.4);
                dy = -1.2 - variation * 1.45;
                gravity = -0.35;
                size = 0.16 + variation * 0.14;
            } else if (spec.fxStyle === 'debris') {
                const target = targets[Math.floor((i + 0.5) * targets.length / spec.count)];
                x = target.x + Math.cos(angle * 2) * 0.25;
                y = target.y + Math.sin(angle * 2) * 0.25;
                dx = Math.cos(angle) * (1.5 + variation * 1.6);
                dy = Math.sin(angle) * (1.3 + variation * 1.2) - 0.85;
                gravity = 2.6;
                size = 0.16 + variation * 0.15;
            }
            particles.push({ x, y, dx, dy, gravity, size, angle, color: spec.colors[i % spec.colors.length] });
        }
        // Bound simultaneous bursts independently of protected line-clear debris.
        if (this.campaignEffects.length >= 6) this.campaignEffects.shift();
        this.campaignEffects.push({ kind, spec, cx, cy, targets, particles, startMs: now });
        if (spec.shake) {
            const dur = spec.shakeMs || (kind === 'detonate' ? 120 : 90);
            const end = now + dur;
            if (now < this.shakeEndMs) {
                this.shakeMag = Math.max(this.shakeMag, spec.shake);
                if (end > this.shakeEndMs) {
                    this.shakeEndMs = end;
                    this.shakeDurationMs = Math.max(this.shakeDurationMs, dur);
                }
            } else {
                this.shakeMag = spec.shake;
                this.shakeDurationMs = dur;
                this.shakeEndMs = end;
            }
        }
        this.requestRender();
    }

    _hasActiveAnimations(now) {
        if (this.reducedMotion) return false;
        if (this.particles.length > 0) return true;
        if (this.settleCells.length > 0) return true;
        if (this.clearFlashes.length > 0) return true;
        if (this.allClearRings.length > 0) return true;
        if (this.campaignEffects.length > 0) return true;
        if (now < this.shakeEndMs) return true;
        if (this.dealSwayStartMs > 0 && now - this.dealSwayStartMs < 2200) return true;
        if (this.foilStartMs > 0 && now - this.foilStartMs < 360) return true;
        const st = this.renderState;
        if (!st) return false;
        if (st.preview && st.preview.valid && (st.preview.allClear || st.preview.lines >= 3)) return true;
        if (st.drag && st.drag.active) return true;
        const ov = st.campaignOverlay;
        // Persistent lane, quadrant and gilded markers shimmer during action,
        // but do not keep an otherwise idle board rendering indefinitely.
        return !!(ov?.skillPreview || ov?.coachGhost);
    }

    requestRender() {
        this._dirty = true;
        if (!this._rafId) {
            this._rafId = requestAnimationFrame(this._boundFrame);
        }
    }

    _stopLoop() {
        if (this._rafId) {
            cancelAnimationFrame(this._rafId);
            this._rafId = 0;
        }
    }

    _onFrame(now) {
        this._rafId = 0;
        if (this.kind === 'webgl2' && (!this.gl || this.gl.isContextLost())) {
            this._dirty = false;
            return;
        }
        this._pruneEffects(now);
        this.render(now);
        this._dirty = false;
        if (this._hasActiveAnimations(now)) {
            this._rafId = requestAnimationFrame(this._boundFrame);
        }
    }

    _pruneEffects(now) {
        // In-place compaction (zero array allocations during active drags!)
        for (let i = this.particles.length - 1; i >= 0; i--) {
            if (now - this.particles[i].startMs >= this.particles[i].lifeMs) this.particles.splice(i, 1);
        }
        for (let i = this.settleCells.length - 1; i >= 0; i--) {
            if (now - this.settleCells[i].startMs >= 80) this.settleCells.splice(i, 1);
        }
        for (let i = this.clearFlashes.length - 1; i >= 0; i--) {
            if (now - this.clearFlashes[i].startMs >= 150) this.clearFlashes.splice(i, 1);
        }
        for (let i = this.allClearRings.length - 1; i >= 0; i--) {
            if (now - this.allClearRings[i].startMs >= 440) this.allClearRings.splice(i, 1);
        }
        for (let i = this.campaignEffects.length - 1; i >= 0; i--) {
            const fx = this.campaignEffects[i];
            if (now - fx.startMs >= fx.spec.lifeMs) this.campaignEffects.splice(i, 1);
        }
        if (this.dealSwayStartMs > 0 && now - this.dealSwayStartMs >= 2200) this.dealSwayStartMs = 0;
        if (this.foilStartMs > 0 && now - this.foilStartMs >= 360) {
            this.foilStartMs = 0;
            this.foilStrength = 0;
        }
    }

    _updateDragTilt(drag, now) {
        const T = this._tilt;
        if (!drag || !drag.active || this.reducedMotion) {
            this._resetTilt();
            return;
        }
        if (!T.wasActive) {
            T.wasActive = true;
            T.prevX = drag.x;
            T.prevY = drag.y;
            T.lastMoveMs = now;
            T.lastFrameMs = now;
            T.vx = 0;
            T.vy = 0;
            T.pitch = 0;
            T.yaw = 0;
            T.roll = 0;
            return;
        }
        const dt = clamp((now - T.lastFrameMs) / 1000, 0.004, 0.05);
        T.lastFrameMs = now;
        const dx = drag.x - T.prevX;
        const dy = drag.y - T.prevY;
        if (Math.abs(dx) > 0.25 || Math.abs(dy) > 0.25) {
            T.vx = dx / dt;
            T.vy = dy / dt;
            T.prevX = drag.x;
            T.prevY = drag.y;
            T.lastMoveMs = now;
        } else if (now - T.lastMoveMs > 24) {
            const decay = Math.exp(-dt / 0.045);
            T.vx *= decay;
            T.vy *= decay;
        }

        const targetPitch = clamp(-T.vy / 9500, -0.095, 0.095);
        const targetYaw = clamp(T.vx / 9000, -0.125, 0.125);
        const targetRoll = clamp(T.vx / 24000, -0.046, 0.046);
        const k = 1 - Math.exp(-dt / 0.024);
        T.pitch += (targetPitch - T.pitch) * k;
        T.yaw += (targetYaw - T.yaw) * k;
        T.roll += (targetRoll - T.roll) * k;
    }

    _push(x, y, w, h, color, radius, kind, patternId = -1, extra = 0) {
        if (this.instanceCount >= MAX_INSTANCES) return;
        const o = this.instanceCount * FLOATS_PER_INSTANCE;
        const d = this.instanceData;
        d[o] = x;
        d[o + 1] = y;
        d[o + 2] = w;
        d[o + 3] = h;
        d[o + 4] = color[0];
        d[o + 5] = color[1];
        d[o + 6] = color[2];
        d[o + 7] = color[3];
        d[o + 8] = radius;
        d[o + 9] = kind;
        d[o + 10] = patternId;
        d[o + 11] = extra;
        this.instanceCount++;
    }

    _buildInstances(now) {
        this.instanceCount = 0;
        this._tilt.rangeStart = 0;
        this._tilt.rangeEnd = 0;
        const st = this.renderState;
        if (!st) return;

        const T = this.theme;
        const L = this.layout;
        const { gridX, gridY, cellSize, gap } = L;
        const tileRadius = Math.max(2, Math.min(4, cellSize * 0.06));
        const step = cellSize + gap;
        const preview = st.preview && st.preview.valid ? st.preview : null;
        const drag = st.drag;
        const ov = st.campaignOverlay || null;
        const pulse = this.reducedMotion ? 0.65 : (0.5 + 0.5 * Math.sin(now * 0.008));

        this._updateDragTilt(drag, now);

        // --- PASS 1: Layered board table (3px dark lower lip -> frame -> 1px inner shadow -> 2px brass perimeter), 64 sockets, 3 tray wells ---
        const bt = this.battleTheme;
        this._push(L.boardX, L.boardY + 3, L.boardSize, L.boardSize, T.boardOuterLip, 4, 0, -1, 0);
        this._push(L.boardX, L.boardY, L.boardSize, L.boardSize, bt?.frameRgba || T.boardFrame, 4, 0, -1, 0);
        this._push(L.boardX + 2, L.boardY + 2, L.boardSize - 4, L.boardSize - 4, T.boardInnerShadow, 3, 0, -1, 1.2);

        let borderColor = bt?.borderRgba || T.boardBorder;
        let borderWidth = 2.0;
        if (preview && preview.allClear) {
            borderColor = [T.accentGold[0], T.accentGold[1], T.accentGold[2], 0.78 + 0.22 * pulse];
            borderWidth = 3.2;
        } else if (preview && preview.lines >= 3) {
            borderColor = [T.accentMint[0], T.accentMint[1], T.accentMint[2], 0.72 + 0.25 * pulse];
            borderWidth = 2.6;
        }
        this._push(L.boardX, L.boardY, L.boardSize, L.boardSize, borderColor, 4, 0, -1, borderWidth);

        let ghostLo = 0;
        let ghostHi = 0;
        if (preview && st.ghostAnchor) {
            const p = this.pieces[st.ghostAnchor.pieceId];
            if (p) {
                for (const [dx, dy] of p.coords) {
                    const gx = st.ghostAnchor.x + dx;
                    const gy = st.ghostAnchor.y + dy;
                    if (gx < 0 || gx > 7 || gy < 0 || gy > 7) continue;
                    const bit = gy * 8 + gx;
                    if (bit < 32) ghostLo = (ghostLo | (1 << bit)) >>> 0;
                    else ghostHi = (ghostHi | (1 << (bit - 32))) >>> 0;
                }
            }
        }

        // 64 recessed sockets
        for (let y = 0; y < 8; y++) {
            for (let x = 0; x < 8; x++) {
                const bit = y * 8 + x;
                const lit = isBitSet(ghostLo, ghostHi, bit) ? 1.0 : 0.0;
                this._push(
                    gridX + x * step,
                    gridY + y * step,
                    cellSize,
                    cellSize,
                    lit > 0 ? T.socketHover : T.socket,
                    tileRadius,
                    1,
                    -1,
                    lit
                );
            }
        }

        // Campaign Pass 1b (behind tiles): Hot Quadrant glow wash & Contested Pot lane sheen
        if (ov) {
            this._pushCampaignBaseOverlays(ov, T, L, tileRadius, step, pulse);
        }

        // 3 fixed tray wells (selected well gets 2px mint outline + centered brass diamond on top edge)
        const traySkillActive = !!(ov && ov.skillPreview && ov.skillPreview.mode === 'tray');
        const hoveredSkillSlot = traySkillActive
            ? (typeof ov.skillPreview.hoveredSlot === 'number'
                ? ov.skillPreview.hoveredSlot
                : (typeof ov.skillPreview.hoverSlot === 'number' ? ov.skillPreview.hoverSlot : -1))
            : -1;

        for (let s = 0; s < 3; s++) {
            const slot = L.slots[s];
            const isSelected = st.selectedSlot === s || st.witnessHighlightSlot === s;
            const isSkillTarget = traySkillActive && (st.remainingMask & (1 << s)) !== 0;
            const isSkillHovered = isSkillTarget && hoveredSkillSlot === s;
            this._push(slot.x, slot.y + 2, slot.w, slot.h, T.boardOuterLip, 4, 0, -1, 0);
            this._push(slot.x, slot.y, slot.w, slot.h, (isSelected || isSkillHovered) ? T.trayWellActive : (bt?.wellRgba || T.trayWell), 4, 0, -1, 0);
            if (isSkillTarget) {
                const ringA = isSkillHovered ? 0.98 : (0.62 + 0.32 * pulse);
                const goldMix = [
                    T.accentGold[0] * 0.55 + T.accentMint[0] * 0.45,
                    T.accentGold[1] * 0.55 + T.accentMint[1] * 0.45,
                    T.accentGold[2] * 0.55 + T.accentMint[2] * 0.45,
                    ringA,
                ];
                this._push(slot.x - 1, slot.y - 1, slot.w + 2, slot.h + 2, goldMix, 5, 0, -1, isSkillHovered ? 3.0 : 2.2);
                this._push(
                    slot.x + 2.5,
                    slot.y + 2.5,
                    slot.w - 5,
                    slot.h - 5,
                    [T.accentMint[0], T.accentMint[1], T.accentMint[2], isSkillHovered ? 0.78 : (0.38 + 0.25 * pulse)],
                    3,
                    0,
                    -1,
                    1.2
                );
                const pipSz = isSkillHovered ? 11 : 9;
                this._push(slot.cx - pipSz * 0.5, slot.y - pipSz * 0.5, pipSz, pipSz, [T.accentGold[0], T.accentGold[1], T.accentGold[2], ringA], 0, 5, -1, 0);
            } else if (isSelected) {
                this._push(slot.x, slot.y, slot.w, slot.h, [T.accentMint[0], T.accentMint[1], T.accentMint[2], 0.92], 4, 0, -1, 2.0);
                this._push(slot.cx - 4.5, slot.y - 4.5, 9, 9, T.boardBorder, 0, 5, -1, 0);
            } else {
                this._push(slot.x, slot.y, slot.w, slot.h, [T.socketRim[0], T.socketRim[1], T.socketRim[2], 0.35], 4, 0, -1, 1.0);
            }
        }

        // --- PASS 2 (Protection Rule): Cleared-line flash bars & transient clear particles rendered BEHIND occupied tiles ---
        if (this.clearFlashes.length > 0) {
            const boardInner = cellSize * 8 + gap * 7;
            for (let f = 0; f < this.clearFlashes.length; f++) {
                const fl = this.clearFlashes[f];
                const age = clamp((now - fl.startMs) / 150, 0, 1);
                const a = (1 - age) * (1 - age) * 0.72;
                const fc = fl.allClear ? T.accentGold : T.accentMint;
                for (let r = 0; r < 8; r++) {
                    if ((fl.clearedRows & (1 << r)) !== 0) {
                        this._push(gridX, gridY + r * step, boardInner, cellSize, [fc[0], fc[1], fc[2], a], tileRadius, 3, -1, 0);
                    }
                }
                for (let c = 0; c < 8; c++) {
                    if ((fl.clearedCols & (1 << c)) !== 0) {
                        this._push(gridX + c * step, gridY, cellSize, boardInner, [fc[0], fc[1], fc[2], a], tileRadius, 3, -1, 0);
                    }
                }
            }
        }
        for (const pt of this.particles) {
            const age = (now - pt.startMs) / pt.lifeMs;
            if (age < 0 || age >= 1) continue;
            const dt = (now - pt.startMs) * 0.001;
            const px = pt.x + pt.vx * dt;
            const py = pt.y + pt.vy * dt + 140 * dt * dt;
            const gx = Math.floor((px - gridX) / step);
            const gy = Math.floor((py - gridY) / step);
            if (gx >= 0 && gx < 8 && gy >= 0 && gy < 8) {
                const bit = gy * 8 + gx;
                if (isBitSet(st.boardLo, st.boardHi, bit)) continue;
            }
            const sc = 1.0 - age * 0.65;
            const sz = pt.size * sc;
            const col = T.pieceColors[pt.colorIdx] || T.accentMint;
            this._push(px - sz * 0.5, py - sz * 0.5, sz, sz, [col[0], col[1], col[2], (1 - age) * 0.85], sz * 0.25, 2, -1, 0.2);
        }

        // --- PASS 3: Occupied board tiles (zero-allocation settle lookup!), ghost shadow + crisp outline, anticipation seams, tray pieces ---
        const scales = this._settleScales;
        scales.fill(1.0);
        for (let i = 0; i < this.settleCells.length; i++) {
            const sc = this.settleCells[i];
            const t = clamp((now - sc.startMs) / 80, 0, 1);
            scales[sc.bit] = 1.0 + 0.085 * (1 - t) * (1 - t);
        }

        for (let bit = 0; bit < 64; bit++) {
            if (!isBitSet(st.boardLo, st.boardHi, bit)) continue;
            const gx = bit & 7;
            const gy = bit >> 3;
            const cIdx = (st.cellColors[bit] || 0) % 6;
            const baseCol = T.pieceColors[cIdx];
            const willClear = preview && isBitSet(preview.clearedMaskLo, preview.clearedMaskHi, bit);
            const scale = scales[bit];
            const sz = cellSize * scale;
            const off = (sz - cellSize) * 0.5;
            this._push(
                gridX + gx * step - off,
                gridY + gy * step - off,
                sz,
                sz,
                baseCol,
                tileRadius,
                2,
                this.colorblind ? (cIdx + 16) : cIdx,
                willClear ? (0.45 + 0.2 * pulse) : 0.0
            );
        }

        // Campaign Pass 3b (on top of tiles): Relics, Gilded Cells, Hot Quadrant frame, Contested Pot edge brackets
        if (ov) {
            this._pushCampaignTileOverlays(st, ov, T, L, tileRadius, step, scales, pulse, now);
        }

        // Ghost shadow preview (44% translucency + crisp 1.5px outline)
        if (preview && st.ghostAnchor) {
            const p = this.pieces[st.ghostAnchor.pieceId];
            const cIdx = st.ghostAnchor.colorIdx % 6;
            const col = T.pieceColors[cIdx];
            if (p) {
                for (const [dx, dy] of p.coords) {
                    const gx = st.ghostAnchor.x + dx;
                    const gy = st.ghostAnchor.y + dy;
                    const rx = gridX + gx * step;
                    const ry = gridY + gy * step;
                    this._push(rx, ry, cellSize, cellSize, [col[0], col[1], col[2], 0.44], tileRadius, 2, this.colorblind ? (cIdx + 16) : cIdx, preview.lines > 0 ? 0.35 : 0.0);
                    this._push(rx, ry, cellSize, cellSize, [col[0], col[1], col[2], 0.92], tileRadius, 0, -1, 1.5);
                }
            }
        }

        // Campaign Pass 3c & 3d: Coach Ghost Replay & Active Skill Targeting / Support-Modified Ghost Preview
        if (ov) {
            if (ov.coachGhost) {
                this._pushCampaignCoachGhost(ov.coachGhost, T, L, tileRadius, step, pulse);
            }
            if (ov.skillPreview && ov.skillPreview.mode !== 'tray') {
                this._pushCampaignSkillPreview(ov.skillPreview, T, L, tileRadius, step, pulse);
            }
        }

        // Keyboard selection corner brackets (distinct from hover ghost)
        if (st.keyboardCursor && st.selectedSlot >= 0) {
            const { x, y } = st.keyboardCursor;
            const bx = gridX + x * step - 2;
            const by = gridY + y * step - 2;
            const bs = cellSize + 4;
            const arm = Math.max(7, cellSize * 0.24);
            const thick = 2.5;
            const kCol = [T.accentAmber[0], T.accentAmber[1], T.accentAmber[2], 0.95];
            // 4 crisp corner brackets
            this._push(bx, by, arm, thick, kCol, 1, 0);
            this._push(bx, by, thick, arm, kCol, 1, 0);
            this._push(bx + bs - arm, by, arm, thick, kCol, 1, 0);
            this._push(bx + bs - thick, by, thick, arm, kCol, 1, 0);
            this._push(bx, by + bs - thick, arm, thick, kCol, 1, 0);
            this._push(bx, by + bs - arm, thick, arm, kCol, 1, 0);
            this._push(bx + bs - arm, by + bs - thick, arm, thick, kCol, 1, 0);
            this._push(bx + bs - thick, by + bs - arm, thick, arm, kCol, 1, 0);
        }

        // Pre-drop line-clear anticipation seams + luminous intersections
        if (preview && preview.lines > 0) {
            const seamCol = preview.allClear
                ? [T.accentGold[0], T.accentGold[1], T.accentGold[2], 0.58]
                : preview.lines >= 2
                    ? [T.accentMint[0], T.accentMint[1], T.accentMint[2], 0.46]
                    : [T.seamGlow[0], T.seamGlow[1], T.seamGlow[2], 0.32];
            const boardInner = cellSize * 8 + gap * 7;

            for (let r = 0; r < 8; r++) {
                if ((preview.clearedRows & (1 << r)) !== 0) {
                    this._push(gridX - 2, gridY + r * step + cellSize * 0.36, boardInner + 4, cellSize * 0.28, seamCol, 6, 3, -1, 0);
                }
            }
            for (let c = 0; c < 8; c++) {
                if ((preview.clearedCols & (1 << c)) !== 0) {
                    this._push(gridX + c * step + cellSize * 0.36, gridY - 2, cellSize * 0.28, boardInner + 4, seamCol, 6, 3, -1, 0);
                }
            }
            for (let r = 0; r < 8; r++) {
                if ((preview.clearedRows & (1 << r)) === 0) continue;
                for (let c = 0; c < 8; c++) {
                    if ((preview.clearedCols & (1 << c)) === 0) continue;
                    this._push(
                        gridX + c * step + cellSize * 0.14,
                        gridY + r * step + cellSize * 0.14,
                        cellSize * 0.72,
                        cellSize * 0.72,
                        [T.intersectGlow[0], T.intersectGlow[1], T.intersectGlow[2], 0.72],
                        cellSize * 0.36,
                        3,
                        -1,
                        0
                    );
                }
            }
        }

        // 3 fixed-slot tray pieces (with finite 2.2s deal sway unless reducedMotion/selected/dragged/locked)
        const swayElapsed = this.dealSwayStartMs > 0 ? now - this.dealSwayStartMs : 9999;
        const swayActive = !this.reducedMotion && !st.locked && swayElapsed >= 0 && swayElapsed < 2200;

        for (let s = 0; s < 3; s++) {
            if ((st.remainingMask & (1 << s)) === 0) continue;
            if (drag && drag.active && drag.slot === s) continue;
            const pid = st.tray[s];
            const p = this.pieces[pid];
            if (!p) continue;
            const slot = L.slots[s];
            const cIdx = (st.trayColors[s] || 0) % 6;
            const col = T.pieceColors[cIdx];
            const maxDim = Math.max(p.width, p.height, 3);
            const trayCell = Math.min(cellSize * 0.56, (Math.min(slot.w, slot.h) - 26) / (maxDim * 1.08));
            const trayGap = Math.max(1.5, trayCell * 0.08);
            const totalW = p.width * trayCell + (p.width - 1) * trayGap;
            const totalH = p.height * trayCell + (p.height - 1) * trayGap;
            const ox = slot.cx - totalW * 0.5;
            const oy = slot.cy - totalH * 0.5;
            const r = Math.max(2, Math.min(3, trayCell * 0.07));
            const alpha = st.locked ? 0.45 : 1.0;

            let swayDy = 0;
            let cosR = 1;
            let sinR = 0;
            if (swayActive && st.selectedSlot !== s) {
                const u = clamp(swayElapsed / 2200, 0, 1);
                const env = Math.sin(Math.PI * u) ** 2;
                const phase = 2 * Math.PI * u + s * 1.8;
                swayDy = 1.8 * env * Math.sin(phase);
                const rot = 0.018 * env * Math.cos(phase);
                cosR = Math.cos(rot);
                sinR = Math.sin(rot);
            }

            for (const [dx, dy] of p.coords) {
                let cx = ox + dx * (trayCell + trayGap) + trayCell * 0.5 - slot.cx;
                let cy = oy + dy * (trayCell + trayGap) + trayCell * 0.5 - slot.cy;
                if (sinR !== 0) {
                    const rx = cx * cosR - cy * sinR;
                    const ry = cx * sinR + cy * cosR;
                    cx = rx;
                    cy = ry;
                }
                this._push(
                    slot.cx + cx - trayCell * 0.5,
                    slot.cy + cy - trayCell * 0.5 + swayDy,
                    trayCell,
                    trayCell,
                    [col[0], col[1], col[2], alpha],
                    r,
                    2,
                    this.colorblind ? (cIdx + 16) : cIdx,
                    0
                );
            }
        }

        // Above occupied cells (including newly gilded ones), below a live drag.
        if (this.campaignEffects.length && !this.reducedMotion) this._pushCampaignEffects(now, L, step);

        // --- PASS 4: Dragged piece on top (3D velocity-tilted in WebGL2!) + All Clear rings ---
        if (drag && drag.active) {
            const p = this.pieces[st.tray[drag.slot]];
            if (p) {
                const cIdx = (st.trayColors[drag.slot] || 0) % 6;
                const col = T.pieceColors[cIdx];
                const tScale = this.reducedMotion ? 1 : clamp((now - drag.startMs) / 38, 0, 1);
                const ease = 1 - (1 - tScale) * (1 - tScale);
                const drawCell = cellSize * (0.72 + 0.28 * ease);
                const drawGap = gap * (0.72 + 0.28 * ease);
                const totalW = p.width * drawCell + (p.width - 1) * drawGap;
                const totalH = p.height * drawCell + (p.height - 1) * drawGap;
                const ox = drag.x - totalW * 0.5;
                const oy = drag.y - totalH * 0.5;
                const r = Math.max(2, Math.min(4, drawCell * 0.06));

                // Soft ambient drop shadow underneath (stays flat)
                for (const [dx, dy] of p.coords) {
                    this._push(
                        ox + dx * (drawCell + drawGap) + 2,
                        oy + dy * (drawCell + drawGap) + 8,
                        drawCell,
                        drawCell,
                        [0, 0, 0, 0.30],
                        r,
                        3,
                        -1,
                        0
                    );
                }

                // Mark vertex-shader tilt instance range for lifted piece tiles
                this._tilt.rangeStart = this.instanceCount;
                this._tilt.pivotX = drag.x;
                this._tilt.pivotY = drag.y;
                for (const [dx, dy] of p.coords) {
                    this._push(
                        ox + dx * (drawCell + drawGap),
                        oy + dy * (drawCell + drawGap),
                        drawCell,
                        drawCell,
                        col,
                        r,
                        2,
                        this.colorblind ? (cIdx + 16) : cIdx,
                        0.1
                    );
                }
                this._tilt.rangeEnd = this.instanceCount;
            }
        }

        for (const ring of this.allClearRings) {
            const prog = clamp((now - ring.startMs) / 440, 0, 1);
            const rSize = L.boardSize * 1.45;
            const mixCol = [
                T.accentMint[0] + (T.accentGold[0] - T.accentMint[0]) * prog,
                T.accentMint[1] + (T.accentGold[1] - T.accentMint[1]) * prog,
                T.accentMint[2] + (T.accentGold[2] - T.accentMint[2]) * prog,
                0.85,
            ];
            this._push(ring.cx - rSize * 0.5, ring.cy - rSize * 0.5, rSize, rSize, mixCol, 0, 4, -1, prog);
        }
    }

    _pushFxShape(cx, cy, w, h, color, alpha, kind, radius = 0, extra = 0) {
        const tint = this._fxColor;
        tint[0] = color[0];
        tint[1] = color[1];
        tint[2] = color[2];
        tint[3] = alpha;
        this._push(cx - w * 0.5, cy - h * 0.5, w, h, tint, radius, kind, -1, extra);
    }

    _pushCampaignEffects(now, layout, step) {
        const ox = layout.gridX + layout.cellSize * 0.5;
        const oy = layout.gridY + layout.cellSize * 0.5;
        for (const fx of this.campaignEffects) {
            const { kind, spec } = fx;
            const t = (now - fx.startMs) / spec.lifeMs;
            if (t < 0 || t >= 1) continue;
            const fade = 1 - t * t;
            const fxStyle = spec.fxStyle || '';

            // Ari's Rivet Laser: bright cyan beam flash along affected target cells
            if (fxStyle === 'laser' && Array.isArray(fx.targets) && fx.targets.length > 0) {
                const beamFade = (1 - t) * (1 - t);
                const beamThick = Math.max(4, layout.cellSize * (0.34 - 0.18 * t));
                const coreThick = Math.max(2, beamThick * 0.45);
                for (let i = 0; i < fx.targets.length; i++) {
                    const tg = fx.targets[i];
                    const tx = ox + tg.x * step;
                    const ty = oy + tg.y * step;
                    this._pushFxShape(tx, ty, layout.cellSize + 3, layout.cellSize + 3, CYAN, beamFade * 0.42, 3, 4);
                    this._pushFxShape(tx, ty, layout.cellSize + 2, beamThick, CYAN, beamFade * 0.85, 0, beamThick * 0.4);
                    this._pushFxShape(tx, ty, beamThick, layout.cellSize + 2, CYAN, beamFade * 0.85, 0, beamThick * 0.4);
                    this._pushFxShape(tx, ty, layout.cellSize * 0.72, coreThick, GLINT, beamFade * 0.95, 0, coreThick * 0.4);
                }
            }

            if (spec.ring) {
                const cx = ox + fx.cx * step;
                const cy = oy + fx.cy * step;
                const quadrant = kind === 'quadrant_shift';
                const blast = kind === 'detonate' || kind === 'titan_strike' || kind === 'meteor' || kind === 'doom_drop';
                const doubleRipple = kind === 'relic_crack' || kind === 'arise' || kind === 'system_override' || kind === 'guard_break';
                const progress = Math.min(1, t * (quadrant ? 1 : 1.28));
                const wave = 1 - (1 - progress) ** 2;
                const r = step * (0.18 + (spec.radius - 0.18) * wave);
                const width = Math.max(1.5, step * (blast ? 0.26 : 0.13) * (1 - 0.8 * progress));
                const alpha = (1 - progress * progress) * (quadrant ? 0.48 : 0.96);
                const diameter = 2 * r + width + 2;
                // A bright inner edge trails the wave. Vault/sovereign waves have a distinct second ripple.
                const inner = doubleRipple ? r * 0.72 : r - width * 0.34;
                this._pushFxShape(cx, cy, diameter, diameter, spec.ring[0], alpha * 0.8, 4, width * 0.5, r);
                this._pushFxShape(cx, cy, diameter, diameter, spec.ring[1], alpha, 4, width * 0.24, inner);
            }
            for (const p of fx.particles) {
                const x = ox + (p.x + p.dx * t) * step;
                const y = oy + (p.y + (p.dy + p.gravity * t) * t) * step;
                const size = step * p.size * (1 - 0.54 * t);
                if (kind === 'midas' || fxStyle === 'sparkle' || fxStyle === 'frost') {
                    const shine = 0.5 + 0.5 * Math.sin(t * 12 + p.angle);
                    const d = size * (0.85 + shine);
                    this._pushFxShape(x, y, d, d, p.color, fade * 0.88, 5);
                    this._pushFxShape(x, y, d * 0.55, d * 0.55, fxStyle === 'frost' ? ICE : GLINT, fade, 5);
                } else if (kind === 'pot_claim' || fxStyle === 'coin') {
                    const w = size * (0.3 + 0.7 * Math.abs(Math.cos(t * 10 + p.angle)));
                    this._pushFxShape(x, y + size * 0.1, w, size, AMBER, fade, 0, w * 0.5);
                    this._pushFxShape(x, y, w, size, p.color, fade, 0, w * 0.5);
                    this._pushFxShape(x - w * 0.12, y - size * 0.1, w * 0.24, size * 0.53, GLINT, fade, 0);
                } else if (kind === 'mortar') {
                    this._pushFxShape(x, y, size * 0.44, size, p.color, fade, 0);
                    this._pushFxShape(x, y - size * 0.4, size * 0.44, size * 0.3, GLINT, fade, 0);
                } else if (fxStyle === 'streak') {
                    const w = size * 2.4;
                    const h = Math.max(2, size * 0.42);
                    this._pushFxShape(x, y, w, h, p.color, fade * 0.92, 0, h * 0.5);
                    this._pushFxShape(x + w * 0.2, y, w * 0.45, h * 0.55, GLINT, fade, 0, h * 0.25);
                } else if (fxStyle === 'confetti') {
                    const w = size * (0.45 + 0.55 * Math.abs(Math.cos(t * 14 + p.angle)));
                    const h = size * (0.45 + 0.55 * Math.abs(Math.sin(t * 12 + p.angle)));
                    this._pushFxShape(x, y, w, h, p.color, fade * 0.94, 0, 1);
                } else if (fxStyle === 'arise') {
                    const d = size * (0.9 + 0.45 * Math.sin(t * 9 + p.angle));
                    this._pushFxShape(x, y, d, d * 1.25, p.color, fade * 0.88, 5);
                    this._pushFxShape(x, y, d * 0.45, d * 0.45, CYAN, fade, 5);
                } else {
                    const shape = (kind === 'relic_crack' || fxStyle === 'shard' || fxStyle === 'laser') ? 5 : 0;
                    const h = kind === 'chisel' ? size * 0.58 : size;
                    this._pushFxShape(x, y, size, h, p.color, fade, shape);
                    this._pushFxShape(x, y - h * 0.22, size * 0.5, h * 0.34, GLINT, fade * 0.8, 0);
                }
            }
        }
    }

    _pushCampaignBaseOverlays(ov, T, L, tileRadius, step, pulse) {
        const { gridX, gridY, cellSize, gap } = L;
        const boardInner = cellSize * 8 + gap * 7;
        const isLight = T.id === 'light';

        // Roulette Queen 4x4 Hot Quadrant soft glow behind tiles
        if (typeof ov.hotQuadrant === 'number' && ov.hotQuadrant >= 0 && ov.hotQuadrant <= 3) {
            const qx = (ov.hotQuadrant & 1) * 4;
            const qy = (ov.hotQuadrant >> 1) * 4;
            const hx = gridX + qx * step - 2.5;
            const hy = gridY + qy * step - 2.5;
            const hw = cellSize * 4 + gap * 3 + 5;
            const hh = hw;
            const washCol = [
                T.accentGold[0] * 0.55 + T.accentMint[0] * 0.45,
                T.accentGold[1] * 0.55 + T.accentMint[1] * 0.45,
                T.accentGold[2] * 0.55 + T.accentMint[2] * 0.45,
                0.10 + 0.05 * pulse,
            ];
            this._push(hx, hy, hw, hh, washCol, tileRadius + 3, 3, -1, 0);
        }

        // Contested Pot Row / Column faint gold lane sheen behind tiles
        if (!ov.contestedClaimed) {
            const laneCol = [T.accentGold[0], T.accentGold[1], T.accentGold[2], 0.11 + 0.05 * pulse];
            if (typeof ov.contestedRow === 'number' && ov.contestedRow >= 0 && ov.contestedRow <= 7) {
                this._push(gridX - 1, gridY + ov.contestedRow * step, boardInner + 2, cellSize, laneCol, tileRadius, 3, -1, 0);
            }
            if (typeof ov.contestedCol === 'number' && ov.contestedCol >= 0 && ov.contestedCol <= 7) {
                this._push(gridX + ov.contestedCol * step, gridY - 1, cellSize, boardInner + 2, laneCol, tileRadius, 3, -1, 0);
            }
        }

        // 8-Friend Boss Lane Sheens (laneA / laneB: 0..7 = row y, 8..15 = col v-8, 255 = none)
        const bossKind = ov.bossKind | 0;
        const bossFlags = ov.bossFlags | 0;
        const laneA = typeof ov.laneA === 'number' ? ov.laneA : 255;
        const laneB = typeof ov.laneB === 'number' ? ov.laneB : 255;
        const cawaGoldDone = bossKind === 5 && (bossFlags & 1) !== 0;
        const cawaCrimDone = bossKind === 5 && (bossFlags & 2) !== 0;
        const pushLaneWash = (lane, rgb) => {
            if (lane < 0 || lane > 15) return;
            const col = [rgb[0], rgb[1], rgb[2], (isLight ? 0.14 : 0.12) + 0.05 * pulse];
            if (lane < 8) {
                this._push(gridX - 1, gridY + lane * step, boardInner + 2, cellSize, col, tileRadius, 3, -1, 0);
            } else {
                this._push(gridX + (lane - 8) * step, gridY - 1, cellSize, boardInner + 2, col, tileRadius, 3, -1, 0);
            }
        };
        if (laneA >= 0 && laneA <= 15 && !cawaGoldDone) {
            const rgbA = bossKind === 5 ? (isLight ? [0.85, 0.54, 0.04] : GOLD)
                : bossKind === 6 ? (isLight ? [0.76, 0.46, 0.10] : BRASS)
                : bossKind === 7 ? (isLight ? [0.04, 0.52, 0.88] : ELEC_BLUE)
                : bossKind === 8 ? (isLight ? [0.04, 0.58, 0.78] : CYAN)
                : bossKind === 9 ? (isLight ? [0.88, 0.40, 0.04] : AMBER)
                : bossKind === 10 ? (isLight ? [0.72, 0.12, 0.76] : MAGENTA)
                : GOLD;
            pushLaneWash(laneA, rgbA);
        }
        if (laneB >= 0 && laneB <= 15 && !cawaCrimDone) {
            const rgbB = bossKind === 5 ? (isLight ? [0.80, 0.12, 0.24] : [0.96, 0.22, 0.34])
                : bossKind === 8 ? (isLight ? [0.85, 0.55, 0.04] : GOLD)
                : bossKind === 9 ? (isLight ? [0.88, 0.40, 0.04] : AMBER)
                : bossKind === 10 ? (isLight ? [0.04, 0.58, 0.78] : CYAN)
                : RUBY;
            pushLaneWash(laneB, rgbB);
        }

        // Boss Telegraph Mask soft glow wash behind tiles
        const marksLo = ov.bossMarksLo >>> 0;
        const marksHi = ov.bossMarksHi >>> 0;
        if (marksLo !== 0 || marksHi !== 0) {
            const mRgb = bossKind === 4 ? (isLight ? [0.86, 0.16, 0.52] : PINK)
                : bossKind === 5 ? (isLight ? [0.86, 0.52, 0.04] : GOLD)
                : bossKind === 7 ? (isLight ? [0.82, 0.12, 0.22] : [0.96, 0.20, 0.30])
                : bossKind === 8 ? (isLight ? [0.86, 0.34, 0.06] : AMBER)
                : bossKind === 9 ? (isLight ? [0.88, 0.40, 0.04] : AMBER)
                : AMBER;
            const washA = this.reducedMotion ? 0.14 : (0.10 + 0.08 * pulse);
            const wash = [mRgb[0], mRgb[1], mRgb[2], washA];
            for (let bit = 0; bit < 64; bit++) {
                if (!isBitSet(marksLo, marksHi, bit)) continue;
                const gx = bit & 7;
                const gy = bit >> 3;
                this._push(gridX + gx * step - 1, gridY + gy * step - 1, cellSize + 2, cellSize + 2, wash, tileRadius + 1, 3, -1, 0);
            }
        }
    }

    _pushCampaignTileOverlays(st, ov, T, L, tileRadius, step, scales, pulse, now) {
        const { gridX, gridY, cellSize, gap } = L;
        const boardInner = cellSize * 8 + gap * 7;
        const isLight = T.id === 'light';
        const relicsLo = ov.relicsLo >>> 0;
        const relicsHi = ov.relicsHi >>> 0;
        const gildedLo = ov.gildedLo >>> 0;
        const gildedHi = ov.gildedHi >>> 0;
        const hasRelics = relicsLo !== 0 || relicsHi !== 0;
        const hasGilded = gildedLo !== 0 || gildedHi !== 0;

        if (hasRelics || hasGilded) {
            const crimsonOuter = isLight ? [0.78, 0.10, 0.22, 0.98] : [0.94, 0.18, 0.30, 0.98];
            const crimsonBack = isLight ? [0.62, 0.07, 0.16, 0.94] : [0.52, 0.06, 0.14, 0.92];
            const brassInner = isLight ? [0.88, 0.56, 0.06, 0.98] : [1.0, 0.84, 0.38, 0.96];
            const sealGold = isLight ? [1.0, 0.84, 0.28, 1.0] : [1.0, 0.90, 0.44, 1.0];

            for (let bit = 0; bit < 64; bit++) {
                if (!isBitSet(st.boardLo, st.boardHi, bit)) continue;
                const isRelic = hasRelics && isBitSet(relicsLo, relicsHi, bit);
                const isGilded = !isRelic && hasGilded && isBitSet(gildedLo, gildedHi, bit);
                if (!isRelic && !isGilded) continue;

                const gx = bit & 7;
                const gy = bit >> 3;
                const scale = scales[bit];
                const sz = cellSize * scale;
                const off = (sz - cellSize) * 0.5;
                const rx = gridX + gx * step - off;
                const ry = gridY + gy * step - off;

                if (isRelic) {
                    // Thick dark-bronze/obsidian vault frame + crimson-brass inner seal + high-contrast diamond crest
                    const darkSealRim = isLight ? [0.16, 0.08, 0.10, 0.96] : [0.07, 0.04, 0.08, 0.96];
                    this._push(rx - 0.5, ry - 0.5, sz + 1, sz + 1, darkSealRim, tileRadius, 0, -1, 3.6);
                    this._push(rx + 1.5, ry + 1.5, Math.max(2, sz - 3), Math.max(2, sz - 3), crimsonOuter, Math.max(2, tileRadius - 1), 0, -1, 2.2);
                    this._push(rx + 3.4, ry + 3.4, Math.max(2, sz - 6.8), Math.max(2, sz - 6.8), brassInner, Math.max(2, tileRadius - 2.5), 0, -1, 1.3);
                    const backSz = Math.max(11, sz * 0.48);
                    const innerRimSz = Math.max(8, sz * 0.36);
                    const sealSz = Math.max(5.5, sz * 0.25);
                    this._push(rx + (sz - backSz) * 0.5, ry + (sz - backSz) * 0.5, backSz, backSz, darkSealRim, 0, 5, -1, 0);
                    this._push(rx + (sz - innerRimSz) * 0.5, ry + (sz - innerRimSz) * 0.5, innerRimSz, innerRimSz, crimsonBack, 0, 5, -1, 0);
                    this._push(rx + (sz - sealSz) * 0.5, ry + (sz - sealSz) * 0.5, sealSz, sealSz, sealGold, 0, 5, -1, 0);
                } else {
                    // Gleaming warm gold border + gently shimmering top-right diamond glint
                    const shimmer = this.reducedMotion
                        ? 0.7
                        : (0.5 + 0.5 * Math.sin(now * 0.0055 + gx * 0.85 + gy * 0.65));
                    const gBorder = isLight
                        ? [0.86, 0.54, 0.04, 0.82 + 0.16 * shimmer]
                        : [1.0, 0.84, 0.34, 0.78 + 0.20 * shimmer];
                    this._push(rx, ry, sz, sz, gBorder, tileRadius, 0, -1, 2.2);

                    const glintSz = Math.max(6, sz * (0.21 + 0.05 * shimmer));
                    const gxPos = rx + sz - glintSz * 1.15;
                    const gyPos = ry + glintSz * 0.16;
                    if (isLight) {
                        const haloSz = glintSz + 2.5;
                        this._push(gxPos - 1.25, gyPos - 1.25, haloSz, haloSz, [0.76, 0.46, 0.04, 0.85], 0, 5, -1, 0);
                    }
                    this._push(gxPos, gyPos, glintSz, glintSz, [1.0, 0.96, 0.70, 0.82 + 0.18 * shimmer], 0, 5, -1, 0);
                }
            }
        }

        // Roulette Queen 4x4 Hot Quadrant pulsing brass-gold / emerald frame + corner pips
        if (typeof ov.hotQuadrant === 'number' && ov.hotQuadrant >= 0 && ov.hotQuadrant <= 3) {
            const qx = (ov.hotQuadrant & 1) * 4;
            const qy = (ov.hotQuadrant >> 1) * 4;
            const hx = gridX + qx * step - 2.5;
            const hy = gridY + qy * step - 2.5;
            const hw = cellSize * 4 + gap * 3 + 5;
            const hh = hw;

            const outerGold = [T.accentGold[0], T.accentGold[1], T.accentGold[2], 0.68 + 0.30 * pulse];
            const innerMint = [T.accentMint[0], T.accentMint[1], T.accentMint[2], 0.48 + 0.28 * pulse];
            this._push(hx, hy, hw, hh, outerGold, tileRadius + 3, 0, -1, 2.5);
            this._push(hx + 2.2, hy + 2.2, hw - 4.4, hh - 4.4, innerMint, tileRadius + 1, 0, -1, 1.3);

            const pip = 7.5;
            const halfPip = pip * 0.5;
            const pipCol = [T.accentGold[0], T.accentGold[1], T.accentGold[2], 0.88 + 0.12 * pulse];
            this._push(hx - halfPip + 1, hy - halfPip + 1, pip, pip, pipCol, 0, 5, -1, 0);
            this._push(hx + hw - halfPip - 1, hy - halfPip + 1, pip, pip, pipCol, 0, 5, -1, 0);
            this._push(hx - halfPip + 1, hy + hh - halfPip - 1, pip, pip, pipCol, 0, 5, -1, 0);
            this._push(hx + hw - halfPip - 1, hy + hh - halfPip - 1, pip, pip, pipCol, 0, 5, -1, 0);
        }

        // Contested Pot Row / Column glowing gold rails + crisp intersection pot crest
        if (!ov.contestedClaimed) {
            const railCol = [T.accentGold[0], T.accentGold[1], T.accentGold[2], 0.90 + 0.10 * pulse];
            const railGlow = [T.accentGold[0], T.accentGold[1], T.accentGold[2], 0.42 + 0.18 * pulse];
            const laneLine = [T.accentGold[0], T.accentGold[1], T.accentGold[2], 0.36 + 0.16 * pulse];
            const railThick = Math.max(3.5, Math.min(5.5, L.framePad - 2.5));
            const pip = 8.0;
            const hasRow = typeof ov.contestedRow === 'number' && ov.contestedRow >= 0 && ov.contestedRow <= 7;
            const hasCol = typeof ov.contestedCol === 'number' && ov.contestedCol >= 0 && ov.contestedCol <= 7;

            if (hasRow) {
                const ry = gridY + ov.contestedRow * step;
                const leftX = L.boardX + 1.5;
                const rightX = gridX + boardInner + Math.max(1.5, L.framePad - railThick - 1.5);
                this._push(gridX - 1, ry - 1, boardInner + 2, cellSize + 2, laneLine, tileRadius, 0, -1, 1.8);
                this._push(leftX - 1, ry, railThick + 2, cellSize, railGlow, 3, 3, -1, 0);
                this._push(rightX - 1, ry, railThick + 2, cellSize, railGlow, 3, 3, -1, 0);
                this._push(leftX, ry + 2, railThick, cellSize - 4, railCol, 2, 0, -1, 0);
                this._push(rightX, ry + 2, railThick, cellSize - 4, railCol, 2, 0, -1, 0);
                this._push(leftX, ry + 1, railThick + 5, 2.2, railCol, 1, 0, -1, 0);
                this._push(leftX, ry + cellSize - 3.2, railThick + 5, 2.2, railCol, 1, 0, -1, 0);
                this._push(rightX - 5, ry + 1, railThick + 5, 2.2, railCol, 1, 0, -1, 0);
                this._push(rightX - 5, ry + cellSize - 3.2, railThick + 5, 2.2, railCol, 1, 0, -1, 0);
                this._push(L.boardX - pip * 0.5, ry + (cellSize - pip) * 0.5, pip, pip, railCol, 0, 5, -1, 0);
                this._push(L.boardX + L.boardSize - pip * 0.5, ry + (cellSize - pip) * 0.5, pip, pip, railCol, 0, 5, -1, 0);
            }
            if (hasCol) {
                const cx = gridX + ov.contestedCol * step;
                const topY = L.boardY + 1.5;
                const botY = gridY + boardInner + Math.max(1.5, L.framePad - railThick - 1.5);
                this._push(cx - 1, gridY - 1, cellSize + 2, boardInner + 2, laneLine, tileRadius, 0, -1, 1.8);
                this._push(cx, topY - 1, cellSize, railThick + 2, railGlow, 3, 3, -1, 0);
                this._push(cx, botY - 1, cellSize, railThick + 2, railGlow, 3, 3, -1, 0);
                this._push(cx + 2, topY, cellSize - 4, railThick, railCol, 2, 0, -1, 0);
                this._push(cx + 2, botY, cellSize - 4, railThick, railCol, 2, 0, -1, 0);
                this._push(cx + 1, topY, 2.2, railThick + 5, railCol, 1, 0, -1, 0);
                this._push(cx + cellSize - 3.2, topY, 2.2, railThick + 5, railCol, 1, 0, -1, 0);
                this._push(cx + 1, botY - 5, 2.2, railThick + 5, railCol, 1, 0, -1, 0);
                this._push(cx + cellSize - 3.2, botY - 5, 2.2, railThick + 5, railCol, 1, 0, -1, 0);
                this._push(cx + (cellSize - pip) * 0.5, L.boardY - pip * 0.5, pip, pip, railCol, 0, 5, -1, 0);
                this._push(cx + (cellSize - pip) * 0.5, L.boardY + L.boardSize - pip * 0.5, pip, pip, railCol, 0, 5, -1, 0);
            }
            // Bright intersection pot emblem at (contestedCol, contestedRow)
            if (hasRow && hasCol) {
                const ix = gridX + ov.contestedCol * step;
                const iy = gridY + ov.contestedRow * step;
                const dSz = Math.max(8, cellSize * 0.24);
                this._push(ix + 1, iy + 1, cellSize - 2, cellSize - 2, railCol, tileRadius - 1, 0, -1, 2.2);
                this._push(ix + (cellSize - dSz) * 0.5, iy + (cellSize - dSz) * 0.5, dSz, dSz, [1.0, 0.94, 0.55, 0.85 + 0.15 * pulse], 0, 5, -1, 0);
            }
        }

        // 8-Friend Boss Overlays (hazard cells, armored cells, telegraph marks, and boss lanes)
        this._pushBossTileOverlays(st, ov, T, L, tileRadius, step, scales, pulse, now);
    }

    _pushBossTileOverlays(st, ov, T, L, tileRadius, step, scales, pulse, now) {
        const hazardLo = ov.hazardLo >>> 0;
        const hazardHi = ov.hazardHi >>> 0;
        const armorLo = ov.armorLo >>> 0;
        const armorHi = ov.armorHi >>> 0;
        const marksLo = ov.bossMarksLo >>> 0;
        const marksHi = ov.bossMarksHi >>> 0;
        const laneA = typeof ov.laneA === 'number' ? ov.laneA : 255;
        const laneB = typeof ov.laneB === 'number' ? ov.laneB : 255;
        const hasHazard = hazardLo !== 0 || hazardHi !== 0;
        const hasArmor = armorLo !== 0 || armorHi !== 0;
        const hasMarks = marksLo !== 0 || marksHi !== 0;
        const hasLaneA = laneA >= 0 && laneA <= 15;
        const hasLaneB = laneB >= 0 && laneB <= 15;
        if (!hasHazard && !hasArmor && !hasMarks && !hasLaneA && !hasLaneB) return;

        const { gridX, gridY, cellSize, gap } = L;
        const boardInner = cellSize * 8 + gap * 7;
        const isLight = T.id === 'light';
        const isHC = T.id === 'high-contrast';
        const bossKind = ov.bossKind | 0;
        const bossPhase = ov.bossPhase | 0;
        const bossFlags = ov.bossFlags | 0;
        const relicsLo = ov.relicsLo >>> 0;
        const relicsHi = ov.relicsHi >>> 0;
        const preview = st.preview && st.preview.valid ? st.preview : null;
        const skillClearRows = ov.skillPreview ? (ov.skillPreview.clearedRows | 0) : 0;
        const skillClearCols = ov.skillPreview ? (ov.skillPreview.clearedCols | 0) : 0;

        // 1. Boss-owned hazard cells (distinct per bossKind) & Armored reinforced cells
        if (hasHazard || hasArmor) {
            const darkRim = isLight ? [0.14, 0.12, 0.16, 0.96] : [0.06, 0.05, 0.08, 0.96];
            for (let bit = 0; bit < 64; bit++) {
                if (!isBitSet(st.boardLo, st.boardHi, bit)) continue;
                const isHazard = hasHazard && isBitSet(hazardLo, hazardHi, bit) && !isBitSet(relicsLo, relicsHi, bit);
                const isArmored = hasArmor && isBitSet(armorLo, armorHi, bit);
                if (!isHazard && !isArmored) continue;

                const gx = bit & 7;
                const gy = bit >> 3;
                const scale = scales[bit];
                const sz = cellSize * scale;
                const off = (sz - cellSize) * 0.5;
                const rx = gridX + gx * step - off;
                const ry = gridY + gy * step - off;
                const cx = rx + sz * 0.5;
                const cy = ry + sz * 0.5;

                // Dada's armored cells are 2-hit Armored Iron Blocks, distinct from unarmored
                // Vault Seals (P1) and Shadow Soldiers (P2) which gate Iron Aegis / healing.
                const drawHazardSkin = isHazard && !(bossKind === 7 && isArmored);

                if (drawHazardSkin) {
                    if (bossKind === 6) {
                        // Ari: Brass Gear Relays — burnished brass border + bright cyan spark diamond core
                        const brassRim = isLight ? [0.74, 0.46, 0.08, 0.98] : [0.92, 0.68, 0.24, 0.98];
                        const brassDark = [0.22, 0.14, 0.05, 0.95];
                        const spark = isLight ? [0.02, 0.68, 0.88, 0.98] : [0.24, 0.96, 1.0, 0.98];
                        this._push(rx - 0.5, ry - 0.5, sz + 1, sz + 1, brassDark, tileRadius, 0, -1, 3.2);
                        this._push(rx + 1.2, ry + 1.2, Math.max(2, sz - 2.4), Math.max(2, sz - 2.4), brassRim, Math.max(2, tileRadius - 1), 0, -1, 2.2);
                        const cogR = Math.max(4, sz * 0.28);
                        this._push(cx - cogR - 1.5, cy - cogR - 1.5, (cogR + 1.5) * 2, (cogR + 1.5) * 2, brassRim, 1.5, 4, -1, cogR);
                        const coreBack = Math.max(8, sz * 0.34);
                        const coreSz = Math.max(5.5, sz * 0.24);
                        const coreHot = Math.max(3, sz * 0.12);
                        this._push(cx - coreBack * 0.5, cy - coreBack * 0.5, coreBack, coreBack, brassDark, 0, 5, -1, 0);
                        this._push(cx - coreSz * 0.5, cy - coreSz * 0.5, coreSz, coreSz, spark, 0, 5, -1, 0);
                        this._push(cx - coreHot * 0.5, cy - coreHot * 0.5, coreHot, coreHot, [0.92, 1.0, 1.0, 1.0], 0, 5, -1, 0);
                    } else if (bossKind === 7 && bossPhase === 2) {
                        // Dada Phase 2: Shadow Soldiers — deep obsidian-violet border + glowing twin electric-cyan eye pips
                        const obRim = [0.08, 0.03, 0.16, 0.98];
                        const vioBorder = isLight ? [0.48, 0.16, 0.88, 0.98] : [0.64, 0.30, 1.0, 0.98];
                        const eyeCol = isLight ? [0.04, 0.78, 0.96, 1.0] : [0.24, 0.96, 1.0, 1.0];
                        this._push(rx + 1.5, ry + 1.5, Math.max(2, sz - 3), Math.max(2, sz - 3), [0.08, 0.03, 0.15, 0.62], Math.max(2, tileRadius - 1), 0, -1, 0);
                        this._push(rx - 0.5, ry - 0.5, sz + 1, sz + 1, obRim, tileRadius, 0, -1, 3.6);
                        this._push(rx + 1.5, ry + 1.5, Math.max(2, sz - 3), Math.max(2, sz - 3), vioBorder, Math.max(2, tileRadius - 1), 0, -1, 2.0);
                        const eyeSz = Math.max(5, sz * 0.18);
                        const eyeCore = Math.max(2.6, eyeSz * 0.48);
                        const eyeY = ry + sz * 0.44;
                        const eyeDx = sz * 0.18;
                        for (const sx of [-eyeDx, eyeDx]) {
                            this._push(cx + sx - eyeSz * 0.5, eyeY - eyeSz * 0.5, eyeSz, eyeSz, eyeCol, 0, 5, -1, 0);
                            this._push(cx + sx - eyeCore * 0.5, eyeY - eyeCore * 0.5, eyeCore, eyeCore, [0.94, 1.0, 1.0, 1.0], 0, 5, -1, 0);
                        }
                    } else if (bossKind === 7) {
                        // Dada Phase 1: Doom Iron Vault Seals — emerald-iron riveted frame + bright emerald crest
                        const ironRim = [0.08, 0.14, 0.11, 0.98];
                        const emFrame = isLight ? [0.05, 0.58, 0.32, 0.98] : [0.16, 0.88, 0.48, 0.98];
                        const emCrest = isLight ? [0.10, 0.78, 0.44, 1.0] : [0.28, 1.0, 0.64, 1.0];
                        this._push(rx - 0.5, ry - 0.5, sz + 1, sz + 1, ironRim, tileRadius, 0, -1, 3.4);
                        this._push(rx + 1.5, ry + 1.5, Math.max(2, sz - 3), Math.max(2, sz - 3), emFrame, Math.max(2, tileRadius - 1), 0, -1, 2.2);
                        const backSz = Math.max(10, sz * 0.42);
                        const crestSz = Math.max(6.5, sz * 0.28);
                        this._push(cx - backSz * 0.5, cy - backSz * 0.5, backSz, backSz, ironRim, 0, 5, -1, 0);
                        this._push(cx - crestSz * 0.5, cy - crestSz * 0.5, crestSz, crestSz, emCrest, 0, 5, -1, 0);
                    } else if (bossKind === 8) {
                        // Stefano: Meteor Rock — gilded amber-crimson border + golden glint
                        const crimRim = isLight ? [0.78, 0.18, 0.08, 0.98] : [0.94, 0.28, 0.14, 0.98];
                        const gildIn = isLight ? [0.88, 0.58, 0.04, 0.98] : [1.0, 0.82, 0.24, 0.98];
                        const shimmer = this.reducedMotion ? 0.7 : (0.5 + 0.5 * Math.sin(now * 0.006 + gx + gy));
                        this._push(rx, ry, sz, sz, crimRim, tileRadius, 0, -1, 2.8);
                        this._push(rx + 2.4, ry + 2.4, Math.max(2, sz - 4.8), Math.max(2, sz - 4.8), gildIn, Math.max(2, tileRadius - 1.5), 0, -1, 1.6);
                        const glintSz = Math.max(6, sz * (0.22 + 0.05 * shimmer));
                        this._push(rx + sz - glintSz * 1.15, ry + glintSz * 0.18, glintSz, glintSz, [1.0, 0.96, 0.68, 0.92], 0, 5, -1, 0);
                        const coreSz = Math.max(5, sz * 0.20);
                        this._push(cx - coreSz * 0.5, cy - coreSz * 0.5, coreSz, coreSz, [1.0, 0.64, 0.12, 0.95], 0, 5, -1, 0);
                    } else if (bossKind === 9 && !isArmored) {
                        // Ico: Unarmored Titan Block fallback
                        const obRim = [0.10, 0.06, 0.05, 0.98];
                        const titanAmb = isLight ? [0.86, 0.36, 0.04, 0.98] : [1.0, 0.54, 0.10, 0.98];
                        this._push(rx - 0.5, ry - 0.5, sz + 1, sz + 1, obRim, tileRadius, 0, -1, 3.8);
                        this._push(rx + 1.8, ry + 1.8, Math.max(2, sz - 3.6), Math.max(2, sz - 3.6), titanAmb, Math.max(2, tileRadius - 1), 0, -1, 2.2);
                        const coreBack = Math.max(9.5, sz * 0.40);
                        const coreMolten = Math.max(6.2, sz * 0.26);
                        const coreHot = Math.max(3.2, sz * 0.13);
                        this._push(cx - coreBack * 0.5, cy - coreBack * 0.5, coreBack, coreBack, obRim, 0, 5, -1, 0);
                        this._push(cx - coreMolten * 0.5, cy - coreMolten * 0.5, coreMolten, coreMolten, [1.0, 0.44, 0.06, 0.98], 0, 5, -1, 0);
                        this._push(cx - coreHot * 0.5, cy - coreHot * 0.5, coreHot, coreHot, [1.0, 0.92, 0.62, 1.0], 0, 5, -1, 0);
                    } else if (bossKind !== 9) {
                        // Default hazard: crimson-brass tactical border
                        const crim = isLight ? [0.78, 0.12, 0.22, 0.98] : [0.92, 0.20, 0.32, 0.98];
                        const brass = isLight ? [0.82, 0.52, 0.06, 0.98] : [0.98, 0.80, 0.32, 0.96];
                        this._push(rx - 0.5, ry - 0.5, sz + 1, sz + 1, darkRim, tileRadius, 0, -1, 3.0);
                        this._push(rx + 1.4, ry + 1.4, Math.max(2, sz - 2.8), Math.max(2, sz - 2.8), crim, Math.max(2, tileRadius - 1), 0, -1, 2.0);
                        const pipSz = Math.max(5.5, sz * 0.18);
                        this._push(cx - pipSz * 0.5, cy - pipSz * 0.5, pipSz, pipSz, brass, 0, 5, -1, 0);
                    }
                }

                if (isArmored) {
                    // Armored / Reinforced Cells: crisp thick dark gunmetal riveted double-frame + 4 corner rivet pips
                    const isIcoTitan = bossKind === 9 && isHazard;
                    const gunmetal = isIcoTitan
                        ? [0.10, 0.06, 0.05, 0.98]
                        : (isLight ? [0.16, 0.20, 0.26, 0.98] : [0.11, 0.14, 0.19, 0.98]);
                    const steelHi = isIcoTitan
                        ? (isLight ? [0.86, 0.36, 0.04, 0.98] : [1.0, 0.54, 0.10, 0.98])
                        : (isLight ? [0.42, 0.50, 0.62, 0.98] : (isHC ? [0.84, 0.92, 1.0, 0.98] : [0.68, 0.76, 0.86, 0.96]));
                    const rivetCol = isIcoTitan
                        ? [1.0, 0.86, 0.42, 1.0]
                        : (isLight ? [0.90, 0.94, 0.98, 1.0] : [0.88, 0.94, 1.0, 0.98]);
                    this._push(rx - 0.5, ry - 0.5, sz + 1, sz + 1, gunmetal, tileRadius, 0, -1, 3.6);
                    this._push(rx + 2.8, ry + 2.8, Math.max(2, sz - 5.6), Math.max(2, sz - 5.6), steelHi, Math.max(1.5, tileRadius - 1.5), 0, -1, isIcoTitan ? 2.0 : 1.6);

                    if (isIcoTitan) {
                        // Molten Titan core framed inside the armored obsidian-amber shell
                        const coreBack = Math.max(9.5, sz * 0.40);
                        const coreMolten = Math.max(6.2, sz * 0.26);
                        const coreHot = Math.max(3.2, sz * 0.13);
                        this._push(cx - coreBack * 0.5, cy - coreBack * 0.5, coreBack, coreBack, gunmetal, 0, 5, -1, 0);
                        this._push(cx - coreMolten * 0.5, cy - coreMolten * 0.5, coreMolten, coreMolten, [1.0, 0.44, 0.06, 0.98], 0, 5, -1, 0);
                        this._push(cx - coreHot * 0.5, cy - coreHot * 0.5, coreHot, coreHot, [1.0, 0.92, 0.62, 1.0], 0, 5, -1, 0);
                    }

                    const rSz = Math.max(4.4, sz * 0.14);
                    const rBack = rSz + 2.0;
                    const inset = Math.max(4.2, sz * 0.15);
                    const corners = [
                        [rx + inset, ry + inset],
                        [rx + sz - inset, ry + inset],
                        [rx + inset, ry + sz - inset],
                        [rx + sz - inset, ry + sz - inset],
                    ];
                    for (let c = 0; c < 4; c++) {
                        const px = corners[c][0];
                        const py = corners[c][1];
                        this._push(px - rBack * 0.5, py - rBack * 0.5, rBack, rBack, gunmetal, 0, 5, -1, 0);
                        this._push(px - rSz * 0.5, py - rSz * 0.5, rSz, rSz, rivetCol, 0, 5, -1, 0);
                    }

                    // If a hover placement or Mortar clear will hit this line, indicate armor will crack (1st hit) instead of vanishing
                    const willCrack = (preview && isBitSet(preview.clearedMaskLo, preview.clearedMaskHi, bit))
                        || ((skillClearRows & (1 << gy)) !== 0)
                        || ((skillClearCols & (1 << gx)) !== 0);
                    if (willCrack) {
                        const crkBack = [0.12, 0.08, 0.04, 0.92];
                        const crkCol = [1.0, 0.92, 0.52, 0.98];
                        const seg = Math.max(4.5, sz * 0.14);
                        const segBack = seg + 2.2;
                        const stepCrk = seg * 0.78;
                        this._push(cx - stepCrk - segBack * 0.5, cy - stepCrk - segBack * 0.5, segBack, segBack, crkBack, 0, 5, -1, 0);
                        this._push(cx - segBack * 0.5, cy - segBack * 0.5, segBack, segBack, crkBack, 0, 5, -1, 0);
                        this._push(cx + stepCrk - segBack * 0.5, cy + stepCrk - segBack * 0.5, segBack, segBack, crkBack, 0, 5, -1, 0);
                        this._push(cx - stepCrk - seg * 0.5, cy - stepCrk - seg * 0.5, seg, seg, crkCol, 0, 5, -1, 0);
                        this._push(cx - seg * 0.5, cy - seg * 0.5, seg, seg, [1.0, 1.0, 0.92, 1.0], 0, 5, -1, 0);
                        this._push(cx + stepCrk - seg * 0.5, cy + stepCrk - seg * 0.5, seg, seg, crkCol, 0, 5, -1, 0);
                    }
                }
            }
        }

        // 2. Authoritative Boss Telegraph Mask (bossMarksLo / bossMarksHi)
        if (hasMarks) {
            const pAlpha = this.reducedMotion ? 0.95 : (0.64 + 0.34 * pulse);
            const pInner = this.reducedMotion ? 0.85 : (0.52 + 0.38 * pulse);
            for (let bit = 0; bit < 64; bit++) {
                if (!isBitSet(marksLo, marksHi, bit)) continue;
                const gx = bit & 7;
                const gy = bit >> 3;
                const rx = gridX + gx * step;
                const ry = gridY + gy * step;
                const cx = rx + cellSize * 0.5;
                const cy = ry + cellSize * 0.5;

                if (bossKind === 4) {
                    // Isa Nudge: occupied source gets solid pink-gold double frame; empty dest gets bracketed landing zone
                    const isSource = isBitSet(st.boardLo, st.boardHi, bit);
                    const outer = isLight ? [0.84, 0.14, 0.50, pAlpha] : [1.0, 0.42, 0.76, pAlpha];
                    const inner = isLight ? [0.86, 0.54, 0.04, pInner] : [1.0, 0.84, 0.36, pInner];
                    if (isSource) {
                        this._push(rx, ry, cellSize, cellSize, outer, tileRadius, 0, -1, 2.4);
                        this._push(rx + 2.8, ry + 2.8, Math.max(2, cellSize - 5.6), Math.max(2, cellSize - 5.6), inner, Math.max(1.5, tileRadius - 1.5), 0, -1, 1.5);
                        const pip = Math.max(6.5, cellSize * 0.22);
                        this._push(cx - pip * 0.5, cy - pip * 0.5, pip, pip, outer, 0, 5, -1, 0);
                    } else {
                        const arm = Math.max(6.5, cellSize * 0.28);
                        const th = 2.4;
                        this._push(rx, ry, arm, th, outer, 1, 0, -1, 0);
                        this._push(rx, ry, th, arm, outer, 1, 0, -1, 0);
                        this._push(rx + cellSize - arm, ry, arm, th, outer, 1, 0, -1, 0);
                        this._push(rx + cellSize - th, ry, th, arm, outer, 1, 0, -1, 0);
                        this._push(rx, ry + cellSize - th, arm, th, outer, 1, 0, -1, 0);
                        this._push(rx, ry + cellSize - arm, th, arm, outer, 1, 0, -1, 0);
                        this._push(rx + cellSize - arm, ry + cellSize - th, arm, th, outer, 1, 0, -1, 0);
                        this._push(rx + cellSize - th, ry + cellSize - arm, th, arm, outer, 1, 0, -1, 0);
                        const pip = Math.max(5.5, cellSize * 0.18);
                        this._push(cx - pip * 0.5, cy - pip * 0.5, pip, pip, inner, 0, 5, -1, 0);
                    }
                } else if (bossKind === 5) {
                    // Caua Pivot Square: glowing gold/crimson frame + crisp cross-diamond (dimmed once one half is already cleared)
                    const halfDone = (bossFlags & 3) !== 0;
                    const mult = halfDone ? 0.45 : 1.0;
                    const gold = isLight ? [0.86, 0.54, 0.04, pAlpha * mult] : [1.0, 0.84, 0.28, pAlpha * mult];
                    const crim = isLight ? [0.80, 0.12, 0.24, pInner * mult] : [0.98, 0.24, 0.36, pInner * mult];
                    this._push(rx - 0.5, ry - 0.5, cellSize + 1, cellSize + 1, gold, tileRadius, 0, -1, 2.5);
                    this._push(rx + 2.6, ry + 2.6, Math.max(2, cellSize - 5.2), Math.max(2, cellSize - 5.2), crim, Math.max(1.5, tileRadius - 1.5), 0, -1, 1.6);
                    const d = Math.max(5.5, cellSize * 0.16);
                    const off = d * 0.62;
                    this._push(cx - d * 0.5, cy - d * 0.5, d, d, [1.0, 0.96, 0.74, pAlpha * mult], 0, 5, -1, 0);
                    this._push(cx - off - d * 0.5, cy - off - d * 0.5, d, d, crim, 0, 5, -1, 0);
                    this._push(cx + off - d * 0.5, cy - off - d * 0.5, d, d, crim, 0, 5, -1, 0);
                    this._push(cx - off - d * 0.5, cy + off - d * 0.5, d, d, crim, 0, 5, -1, 0);
                    this._push(cx + off - d * 0.5, cy + off - d * 0.5, d, d, crim, 0, 5, -1, 0);
                } else if (bossKind === 7) {
                    // Dada Penalty Zone: red dotted/bracketed tactical frame
                    const red = isLight ? [0.82, 0.10, 0.20, pAlpha] : [0.98, 0.22, 0.32, pAlpha];
                    if (this.reducedMotion) {
                        this._push(rx, ry, cellSize, cellSize, red, tileRadius, 0, -1, 2.2);
                        this._push(rx + 3, ry + 3, Math.max(2, cellSize - 6), Math.max(2, cellSize - 6), [1.0, 0.56, 0.56, 0.85], Math.max(1.5, tileRadius - 1.5), 0, -1, 1.3);
                    } else {
                        const arm = Math.max(6.5, cellSize * 0.25);
                        const th = 2.4;
                        this._push(rx, ry, arm, th, red, 1, 0, -1, 0);
                        this._push(rx, ry, th, arm, red, 1, 0, -1, 0);
                        this._push(rx + cellSize - arm, ry, arm, th, red, 1, 0, -1, 0);
                        this._push(rx + cellSize - th, ry, th, arm, red, 1, 0, -1, 0);
                        this._push(rx, ry + cellSize - th, arm, th, red, 1, 0, -1, 0);
                        this._push(rx, ry + cellSize - arm, th, arm, red, 1, 0, -1, 0);
                        this._push(rx + cellSize - arm, ry + cellSize - th, arm, th, red, 1, 0, -1, 0);
                        this._push(rx + cellSize - th, ry + cellSize - arm, th, arm, red, 1, 0, -1, 0);
                    }
                    const pip = Math.max(5.5, cellSize * 0.16);
                    this._push(cx - pip * 0.5, cy - pip * 0.5, pip, pip, red, 0, 5, -1, 0);
                } else if (bossKind === 8) {
                    // Stefano 2x2 Meteor Crater: amber-crimson double frame + bright target glint
                    const crim = isLight ? [0.82, 0.20, 0.08, pAlpha] : [0.98, 0.34, 0.16, pAlpha];
                    const gold = isLight ? [0.88, 0.56, 0.04, pInner] : [1.0, 0.84, 0.26, pInner];
                    this._push(rx, ry, cellSize, cellSize, crim, tileRadius, 0, -1, 2.5);
                    this._push(rx + 2.8, ry + 2.8, Math.max(2, cellSize - 5.6), Math.max(2, cellSize - 5.6), gold, Math.max(1.5, tileRadius - 1.5), 0, -1, 1.5);
                    const pip = Math.max(6, cellSize * 0.18);
                    this._push(cx - pip * 0.5, cy - pip * 0.5, pip, pip, gold, 0, 5, -1, 0);
                } else if (bossKind === 9) {
                    // Ico Blazing Amber 2-Lane Titan Impact Zone
                    const blaze = isLight ? [0.86, 0.36, 0.02, pAlpha] : [1.0, 0.56, 0.08, pAlpha];
                    const hot = isLight ? [0.92, 0.62, 0.06, pInner] : [1.0, 0.86, 0.32, pInner];
                    this._push(rx, ry, cellSize, cellSize, blaze, tileRadius, 0, -1, 2.6);
                    this._push(rx + 3.0, ry + 3.0, Math.max(2, cellSize - 6.0), Math.max(2, cellSize - 6.0), hot, Math.max(1.5, tileRadius - 1.5), 0, -1, 1.5);
                    const pip = Math.max(5.5, cellSize * 0.17);
                    this._push(cx - pip * 0.5, cy - pip * 0.5, pip, pip, hot, 0, 5, -1, 0);
                } else {
                    const outer = isLight ? [0.84, 0.42, 0.04, pAlpha] : [1.0, 0.68, 0.16, pAlpha];
                    const inner = isLight ? [0.78, 0.16, 0.24, pInner] : [1.0, 0.90, 0.48, pInner];
                    this._push(rx, ry, cellSize, cellSize, outer, tileRadius, 0, -1, 2.3);
                    this._push(rx + 2.8, ry + 2.8, Math.max(2, cellSize - 5.6), Math.max(2, cellSize - 5.6), inner, Math.max(1.5, tileRadius - 1.5), 0, -1, 1.4);
                }
            }
        }

        // 3. Boss Lanes (laneA / laneB: 0..7 = row y, 8..15 = col v-8)
        const pushBossLane = (laneVal, primaryRgb, accentRgb, conveyorDir = -1) => {
            if (laneVal < 0 || laneVal > 15) return;
            const railCol = [primaryRgb[0], primaryRgb[1], primaryRgb[2], this.reducedMotion ? 0.94 : (0.82 + 0.18 * pulse)];
            const railGlow = [primaryRgb[0], primaryRgb[1], primaryRgb[2], this.reducedMotion ? 0.34 : (0.30 + 0.18 * pulse)];
            const laneLine = [accentRgb[0], accentRgb[1], accentRgb[2], this.reducedMotion ? 0.72 : (0.48 + 0.26 * pulse)];
            const railThick = Math.max(3.5, Math.min(5.5, L.framePad - 2.5));
            const pip = 8.0;

            if (laneVal < 8) {
                const ry = gridY + laneVal * step;
                const leftX = L.boardX + 1.5;
                const rightX = gridX + boardInner + Math.max(1.5, L.framePad - railThick - 1.5);
                this._push(gridX - 1, ry - 1, boardInner + 2, cellSize + 2, laneLine, tileRadius, 0, -1, 2.0);
                this._push(leftX - 1, ry, railThick + 2, cellSize, railGlow, 3, 3, -1, 0);
                this._push(rightX - 1, ry, railThick + 2, cellSize, railGlow, 3, 3, -1, 0);
                this._push(leftX, ry + 2, railThick, cellSize - 4, railCol, 2, 0, -1, 0);
                this._push(rightX, ry + 2, railThick, cellSize - 4, railCol, 2, 0, -1, 0);
                this._push(leftX, ry + 1, railThick + 6, 2.4, railCol, 1, 0, -1, 0);
                this._push(leftX, ry + cellSize - 3.4, railThick + 6, 2.4, railCol, 1, 0, -1, 0);
                this._push(rightX - 6, ry + 1, railThick + 6, 2.4, railCol, 1, 0, -1, 0);
                this._push(rightX - 6, ry + cellSize - 3.4, railThick + 6, 2.4, railCol, 1, 0, -1, 0);

                if (conveyorDir >= 0) {
                    // Ari Conveyor Row: directional edge chevron pips (0 = right, 1 = left)
                    const sign = conveyorDir === 1 ? -1 : 1;
                    const midY = ry + cellSize * 0.5;
                    const chevSz = 5.5;
                    const arrowCol = [accentRgb[0], accentRgb[1], accentRgb[2], 0.98];
                    const ends = [L.boardX + 1, L.boardX + L.boardSize - 1];
                    for (const ex of ends) {
                        // 3-pip directional chevron pointing right (+1) or left (-1)
                        this._push(ex + sign * 2.5 - chevSz * 0.5, midY - chevSz * 0.5, chevSz, chevSz, arrowCol, 0, 5, -1, 0);
                        this._push(ex - sign * 2.0 - chevSz * 0.45, midY - 4.8 - chevSz * 0.45, chevSz * 0.9, chevSz * 0.9, railCol, 0, 5, -1, 0);
                        this._push(ex - sign * 2.0 - chevSz * 0.45, midY + 4.8 - chevSz * 0.45, chevSz * 0.9, chevSz * 0.9, railCol, 0, 5, -1, 0);
                    }
                    // Subtle repeating chevron markers along the top rail of the conveyor row
                    for (let c = 1; c < 8; c += 2) {
                        const mx = gridX + c * step - gap * 0.5;
                        this._push(mx + sign * 2.0 - 2.6, ry - 2.6, 5.2, 5.2, arrowCol, 0, 5, -1, 0);
                        this._push(mx - sign * 1.5 - 2.0, ry + cellSize - 2.0, 4.0, 4.0, railCol, 0, 5, -1, 0);
                    }
                } else {
                    this._push(L.boardX - pip * 0.5, ry + (cellSize - pip) * 0.5, pip, pip, railCol, 0, 5, -1, 0);
                    this._push(L.boardX + L.boardSize - pip * 0.5, ry + (cellSize - pip) * 0.5, pip, pip, railCol, 0, 5, -1, 0);
                }
            } else {
                const cx = gridX + (laneVal - 8) * step;
                const topY = L.boardY + 1.5;
                const botY = gridY + boardInner + Math.max(1.5, L.framePad - railThick - 1.5);
                this._push(cx - 1, gridY - 1, cellSize + 2, boardInner + 2, laneLine, tileRadius, 0, -1, 2.0);
                this._push(cx, topY - 1, cellSize, railThick + 2, railGlow, 3, 3, -1, 0);
                this._push(cx, botY - 1, cellSize, railThick + 2, railGlow, 3, 3, -1, 0);
                this._push(cx + 2, topY, cellSize - 4, railThick, railCol, 2, 0, -1, 0);
                this._push(cx + 2, botY, cellSize - 4, railThick, railCol, 2, 0, -1, 0);
                this._push(cx + 1, topY, 2.4, railThick + 6, railCol, 1, 0, -1, 0);
                this._push(cx + cellSize - 3.4, topY, 2.4, railThick + 6, railCol, 1, 0, -1, 0);
                this._push(cx + 1, botY - 6, 2.4, railThick + 6, railCol, 1, 0, -1, 0);
                this._push(cx + cellSize - 3.4, botY - 6, 2.4, railThick + 6, railCol, 1, 0, -1, 0);
                this._push(cx + (cellSize - pip) * 0.5, L.boardY - pip * 0.5, pip, pip, railCol, 0, 5, -1, 0);
                this._push(cx + (cellSize - pip) * 0.5, L.boardY + L.boardSize - pip * 0.5, pip, pip, railCol, 0, 5, -1, 0);
            }
        };

        const cawaGoldDone = bossKind === 5 && (bossFlags & 1) !== 0;
        const cawaCrimDone = bossKind === 5 && (bossFlags & 2) !== 0;

        if (hasLaneA && !cawaGoldDone) {
            if (bossKind === 5) {
                // Caua: shimmering Gold Row
                pushBossLane(laneA, isLight ? [0.85, 0.55, 0.04] : GOLD, isLight ? [0.92, 0.64, 0.08] : GLINT);
            } else if (bossKind === 6) {
                // Ari: Brass Conveyor Row with directional chevron pips (bossFlags & 1: 0=right, 1=left)
                pushBossLane(laneA, isLight ? [0.76, 0.46, 0.08] : BRASS, isLight ? [0.02, 0.64, 0.86] : CYAN, bossFlags & 1);
            } else if (bossKind === 7) {
                // Dada: Solo Leveling Electric-Blue System Directive Lane
                pushBossLane(laneA, isLight ? [0.04, 0.52, 0.88] : ELEC_BLUE, isLight ? [0.02, 0.72, 0.95] : CYAN);
            } else if (bossKind === 8) {
                // Stefano: Ricochet Cyan-Gold Lane
                pushBossLane(laneA, isLight ? [0.02, 0.58, 0.80] : CYAN, isLight ? [0.86, 0.55, 0.04] : GOLD);
            } else if (bossKind === 9) {
                // Ico: Blazing Amber 2-Lane Colossal Strike Band (laneA)
                pushBossLane(laneA, isLight ? [0.86, 0.36, 0.02] : AMBER, isLight ? [0.92, 0.62, 0.06] : [1.0, 0.86, 0.32]);
            } else if (bossKind === 10) {
                // Ferdi: Lane-Flip Magenta-Cyan Lane
                pushBossLane(laneA, isLight ? [0.74, 0.12, 0.76] : MAGENTA, isLight ? [0.02, 0.58, 0.80] : CYAN);
            } else {
                pushBossLane(laneA, isLight ? [0.85, 0.55, 0.04] : GOLD, isLight ? [0.04, 0.54, 0.86] : CYAN);
            }
        }
        if (hasLaneB && !cawaCrimDone) {
            if (bossKind === 5) {
                // Caua: bold Crimson Column
                pushBossLane(laneB, isLight ? [0.80, 0.10, 0.22] : [0.96, 0.20, 0.34], isLight ? [0.88, 0.22, 0.32] : [1.0, 0.45, 0.52]);
            } else if (bossKind === 8) {
                // Stefano: Ricochet secondary Gold-Cyan Lane
                pushBossLane(laneB, isLight ? [0.86, 0.55, 0.04] : GOLD, isLight ? [0.02, 0.58, 0.80] : CYAN);
            } else if (bossKind === 9) {
                // Ico: Blazing Amber 2-Lane Colossal Strike Band (laneB)
                pushBossLane(laneB, isLight ? [0.86, 0.36, 0.02] : AMBER, isLight ? [0.92, 0.62, 0.06] : [1.0, 0.86, 0.32]);
            } else if (bossKind === 10) {
                // Ferdi: Lane-Flip secondary Cyan-Magenta Lane
                pushBossLane(laneB, isLight ? [0.02, 0.58, 0.80] : CYAN, isLight ? [0.74, 0.12, 0.76] : MAGENTA);
            } else {
                pushBossLane(laneB, isLight ? [0.80, 0.10, 0.22] : RUBY, isLight ? [0.86, 0.55, 0.04] : GOLD);
            }
        }
    }

    _pushCampaignCoachGhost(cg, T, L, tileRadius, step, pulse) {
        const p = this.pieces[cg.pieceId];
        if (!p) return;
        const { gridX, gridY, cellSize } = L;
        const cIdx = (cg.colorIdx || 0) % 6;
        const mixR = T.accentMint[0] * 0.58 + T.accentGold[0] * 0.42;
        const mixG = T.accentMint[1] * 0.58 + T.accentGold[1] * 0.42;
        const mixB = T.accentMint[2] * 0.58 + T.accentGold[2] * 0.42;
        const fillCol = [mixR, mixG, mixB, 0.38 + 0.14 * pulse];
        const edgeCol = [
            T.accentGold[0] * 0.55 + T.accentMint[0] * 0.45,
            T.accentGold[1] * 0.55 + T.accentMint[1] * 0.45,
            T.accentGold[2] * 0.55 + T.accentMint[2] * 0.45,
            0.96,
        ];
        for (const [dx, dy] of p.coords) {
            const gx = cg.x + dx;
            const gy = cg.y + dy;
            if (gx < 0 || gx > 7 || gy < 0 || gy > 7) continue;
            const rx = gridX + gx * step;
            const ry = gridY + gy * step;
            this._push(rx - 1, ry - 1, cellSize + 2, cellSize + 2, [mixR, mixG, mixB, 0.22 + 0.10 * pulse], tileRadius + 1, 3, -1, 0);
            this._push(rx, ry, cellSize, cellSize, fillCol, tileRadius, 2, this.colorblind ? cIdx : -1, 0.35);
            this._push(rx, ry, cellSize, cellSize, edgeCol, tileRadius, 0, -1, 2.0);
        }
    }

    _pushCampaignSkillPreview(sp, T, L, tileRadius, step, pulse) {
        const { gridX, gridY, cellSize, gap } = L;
        const isLight = T.id === 'light';
        const skillKey = String(sp.skillId || sp.skill || sp.mode || '').toLowerCase();

        let baseRgb;
        if (skillKey === 'chisel') {
            baseRgb = isLight ? [0.84, 0.15, 0.28] : [0.98, 0.34, 0.44];
        } else if (skillKey === 'detonate') {
            baseRgb = isLight ? [0.88, 0.40, 0.05] : [1.0, 0.58, 0.18];
        } else if (skillKey === 'midas') {
            baseRgb = isLight ? [0.85, 0.55, 0.04] : [T.accentGold[0], T.accentGold[1], T.accentGold[2]];
        } else {
            // mortar & default: mint/emerald
            baseRgb = [T.accentMint[0], T.accentMint[1], T.accentMint[2]];
        }

        const isMortar = skillKey === 'mortar';
        const readCell = (c) => (Array.isArray(c) ? [c[0], c[1]] : [c.x, c.y]);

        // Primary targeted cells
        if (Array.isArray(sp.cells)) {
            for (let i = 0; i < sp.cells.length; i++) {
                const [gx, gy] = readCell(sp.cells[i]);
                if (gx < 0 || gx > 7 || gy < 0 || gy > 7) continue;
                const rx = gridX + gx * step;
                const ry = gridY + gy * step;
                this._push(rx - 1, ry - 1, cellSize + 2, cellSize + 2, [baseRgb[0], baseRgb[1], baseRgb[2], 0.18 + 0.10 * pulse], tileRadius + 1, 3, -1, 0);
                if (isMortar) {
                    this._push(rx, ry, cellSize, cellSize, [baseRgb[0], baseRgb[1], baseRgb[2], 0.46 + 0.08 * pulse], tileRadius, 2, -1, 0.3);
                } else {
                    this._push(rx, ry, cellSize, cellSize, [baseRgb[0], baseRgb[1], baseRgb[2], 0.28 + 0.10 * pulse], tileRadius, 0, -1, 0);
                }
                this._push(rx, ry, cellSize, cellSize, [baseRgb[0], baseRgb[1], baseRgb[2], 0.96], tileRadius, 0, -1, 2.3);
            }
        }

        // Precision support extraCells: distinct bright cyan-gold double/dashed outline
        if (Array.isArray(sp.extraCells)) {
            const cyanCol = isLight ? [0.02, 0.58, 0.80] : [0.30, 0.93, 1.0];
            const goldCol = isLight ? [0.85, 0.55, 0.04] : [T.accentGold[0], T.accentGold[1], T.accentGold[2]];
            const arm = Math.max(6, cellSize * 0.24);
            for (let i = 0; i < sp.extraCells.length; i++) {
                const [gx, gy] = readCell(sp.extraCells[i]);
                if (gx < 0 || gx > 7 || gy < 0 || gy > 7) continue;
                const rx = gridX + gx * step;
                const ry = gridY + gy * step;
                this._push(rx, ry, cellSize, cellSize, [cyanCol[0], cyanCol[1], cyanCol[2], 0.18 + 0.08 * pulse], tileRadius, 0, -1, 0);
                this._push(rx, ry, cellSize, cellSize, [cyanCol[0], cyanCol[1], cyanCol[2], 0.95], tileRadius, 0, -1, 2.0);
                this._push(rx + 3, ry + 3, Math.max(2, cellSize - 6), Math.max(2, cellSize - 6), [goldCol[0], goldCol[1], goldCol[2], 0.88], Math.max(2, tileRadius - 2), 0, -1, 1.4);
                // Crisp corner bracket accents to convey dashed/upgraded Precision geometry
                const tickCol = [goldCol[0], goldCol[1], goldCol[2], 0.95];
                this._push(rx - 1, ry - 1, arm, 2.2, tickCol, 1, 0, -1, 0);
                this._push(rx - 1, ry - 1, 2.2, arm, tickCol, 1, 0, -1, 0);
                this._push(rx + cellSize + 1 - arm, ry + cellSize - 1.2, arm, 2.2, tickCol, 1, 0, -1, 0);
                this._push(rx + cellSize - 1.2, ry + cellSize + 1 - arm, 2.2, arm, tickCol, 1, 0, -1, 0);
            }
        }

        // Gilded Edge support cells: pulsing warm-gold corner glints
        if (Array.isArray(sp.gildedEdgeCells)) {
            const gCol = isLight ? [0.88, 0.56, 0.04] : [1.0, 0.86, 0.36];
            const glintCol = [1.0, 0.95, 0.68, 0.72 + 0.28 * pulse];
            const glintSz = Math.max(6, cellSize * (0.19 + 0.05 * pulse));
            for (let i = 0; i < sp.gildedEdgeCells.length; i++) {
                const [gx, gy] = readCell(sp.gildedEdgeCells[i]);
                if (gx < 0 || gx > 7 || gy < 0 || gy > 7) continue;
                const rx = gridX + gx * step;
                const ry = gridY + gy * step;
                this._push(rx, ry, cellSize, cellSize, [gCol[0], gCol[1], gCol[2], 0.45 + 0.32 * pulse], tileRadius, 0, -1, 1.5);
                // Diagonal pulsing corner diamond glints (TR + BL)
                this._push(rx + cellSize - glintSz * 1.05, ry + glintSz * 0.05, glintSz, glintSz, glintCol, 0, 5, -1, 0);
                this._push(rx + glintSz * 0.05, ry + cellSize - glintSz * 1.05, glintSz * 0.82, glintSz * 0.82, [gCol[0], gCol[1], gCol[2], 0.68 + 0.28 * pulse], 0, 5, -1, 0);
            }
        }

        // Blocked / Relic-immune cells: muted crimson border + geometric X mark
        if (Array.isArray(sp.blockedCells)) {
            const blkBorder = isLight ? [0.72, 0.14, 0.22, 0.86] : [0.85, 0.24, 0.32, 0.82];
            const blkFill = isLight ? [0.72, 0.14, 0.22, 0.16] : [0.65, 0.14, 0.22, 0.22];
            const xCol = isLight ? [0.76, 0.12, 0.22, 0.92] : [0.95, 0.34, 0.42, 0.88];
            const dSz = Math.max(5.5, cellSize * 0.16);
            const armOff = dSz * 0.56;
            for (let i = 0; i < sp.blockedCells.length; i++) {
                const [gx, gy] = readCell(sp.blockedCells[i]);
                if (gx < 0 || gx > 7 || gy < 0 || gy > 7) continue;
                const rx = gridX + gx * step;
                const ry = gridY + gy * step;
                this._push(rx, ry, cellSize, cellSize, blkFill, tileRadius, 0, -1, 0);
                this._push(rx, ry, cellSize, cellSize, blkBorder, tileRadius, 0, -1, 2.0);
                // 5-diamond symmetric X mark (identical in WebGL2 & Canvas2D!)
                const cx = rx + cellSize * 0.5 - dSz * 0.5;
                const cy = ry + cellSize * 0.5 - dSz * 0.5;
                this._push(cx, cy, dSz, dSz, xCol, 0, 5, -1, 0);
                this._push(cx - armOff, cy - armOff, dSz, dSz, xCol, 0, 5, -1, 0);
                this._push(cx + armOff, cy - armOff, dSz, dSz, xCol, 0, 5, -1, 0);
                this._push(cx - armOff, cy + armOff, dSz, dSz, xCol, 0, 5, -1, 0);
                this._push(cx + armOff, cy + armOff, dSz, dSz, xCol, 0, 5, -1, 0);
            }
        }

        // Mortar (or any skill) pre-drop line-clear anticipation seams + luminous intersections
        const cRows = sp.clearedRows | 0;
        const cCols = sp.clearedCols | 0;
        if (cRows !== 0 || cCols !== 0) {
            let lineCount = 0;
            for (let i = 0; i < 8; i++) {
                if ((cRows & (1 << i)) !== 0) lineCount++;
                if ((cCols & (1 << i)) !== 0) lineCount++;
            }
            const seamCol = sp.allClear
                ? [T.accentGold[0], T.accentGold[1], T.accentGold[2], 0.58]
                : lineCount >= 2
                    ? [T.accentMint[0], T.accentMint[1], T.accentMint[2], 0.46]
                    : [T.seamGlow[0], T.seamGlow[1], T.seamGlow[2], 0.32];
            const boardInner = cellSize * 8 + gap * 7;

            for (let r = 0; r < 8; r++) {
                if ((cRows & (1 << r)) !== 0) {
                    this._push(gridX - 2, gridY + r * step + cellSize * 0.36, boardInner + 4, cellSize * 0.28, seamCol, 6, 3, -1, 0);
                }
            }
            for (let c = 0; c < 8; c++) {
                if ((cCols & (1 << c)) !== 0) {
                    this._push(gridX + c * step + cellSize * 0.36, gridY - 2, cellSize * 0.28, boardInner + 4, seamCol, 6, 3, -1, 0);
                }
            }
            for (let r = 0; r < 8; r++) {
                if ((cRows & (1 << r)) === 0) continue;
                for (let c = 0; c < 8; c++) {
                    if ((cCols & (1 << c)) === 0) continue;
                    this._push(
                        gridX + c * step + cellSize * 0.14,
                        gridY + r * step + cellSize * 0.14,
                        cellSize * 0.72,
                        cellSize * 0.72,
                        [T.intersectGlow[0], T.intersectGlow[1], T.intersectGlow[2], 0.72],
                        cellSize * 0.36,
                        3,
                        -1,
                        0
                    );
                }
            }
        }
    }

    render(now = performance.now()) {
        this._buildInstances(now);
        let sx = 0;
        let sy = 0;
        if (now < this.shakeEndMs && !this.reducedMotion) {
            const rem = clamp((this.shakeEndMs - now) / this.shakeDurationMs, 0, 1);
            sx = Math.sin(now * 0.19) * this.shakeMag * rem;
            sy = Math.cos(now * 0.23) * this.shakeMag * rem;
        }

        let foil = 0;
        let sweep = -0.4;
        if (!this.reducedMotion && this.foilStartMs > 0) {
            const prog = clamp((now - this.foilStartMs) / 360, 0, 1);
            foil = this.foilStrength * (1 - prog * 0.2);
            sweep = -0.4 + 1.5 * prog;
        }

        const activeTileRow = (this.tileAtlasReady && this.battleTileRow >= 0) ? this.battleTileRow : -1;
        const transparentClear = !!this.battleTheme;

        if (this.kind === 'webgl2' && this.gl && !this.gl.isContextLost()) {
            const gl = this.gl;
            const bg = this.theme.canvasBg;
            gl.viewport(0, 0, this.canvas.width, this.canvas.height);
            if (transparentClear) {
                gl.clearColor(0, 0, 0, 0);
            } else {
                gl.clearColor(bg[0], bg[1], bg[2], 1.0);
            }
            gl.clear(gl.COLOR_BUFFER_BIT);

            if (this.instanceCount > 0) {
                gl.useProgram(this.program);
                gl.uniform2f(this.uResolution, this.width, this.height);
                gl.uniform2f(this.uShake, sx, sy);
                gl.uniform2i(this.uTiltRange, this._tilt.rangeStart, this._tilt.rangeEnd);
                gl.uniform2f(this.uTiltPivot, this._tilt.pivotX, this._tilt.pivotY);
                const mat = this._tilt.rangeEnd > this._tilt.rangeStart && !this.reducedMotion
                    ? writeTiltMatrix(this._tiltMatBuf, this._tilt.pitch, this._tilt.yaw, this._tilt.roll)
                    : IDENTITY_MAT3;
                gl.uniformMatrix3fv(this.uTiltMat, false, mat);
                gl.uniform1f(this.uFoil, foil);
                gl.uniform1f(this.uSweep, sweep);
                gl.uniform4fv(this.uSocketRim, this.theme.socketRim);
                gl.uniform3fv(this.uEmblemInks, this._emblemInksBuf);
                gl.activeTexture(gl.TEXTURE0);
                gl.bindTexture(gl.TEXTURE_2D, this.tileAtlasTex);
                gl.uniform1i(this.uTileAtlas, 0);
                gl.uniform1f(this.uTileRow, activeTileRow);

                gl.bindVertexArray(this.vao);
                gl.bindBuffer(gl.ARRAY_BUFFER, this.instanceBuf);
                gl.bufferSubData(
                    gl.ARRAY_BUFFER,
                    0,
                    this.instanceData.subarray(0, this.instanceCount * FLOATS_PER_INSTANCE)
                );
                gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.instanceCount);
                gl.bindVertexArray(null);
            }
            return;
        }

        // Full-parity Canvas2D fallback renderer
        if (this.ctx2d) {
            const ctx = this.ctx2d;
            ctx.save();
            ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
            if (transparentClear) {
                ctx.clearRect(0, 0, this.width, this.height);
            } else {
                ctx.fillStyle = this.theme.canvasBgHex;
                ctx.fillRect(0, 0, this.width, this.height);
            }
            ctx.translate(sx, sy);

            const d = this.instanceData;
            for (let i = 0; i < this.instanceCount; i++) {
                const o = i * FLOATS_PER_INSTANCE;
                const x = d[o];
                const y = d[o + 1];
                const w = d[o + 2];
                const h = d[o + 3];
                const r = Math.round(d[o + 4] * 255);
                const g = Math.round(d[o + 5] * 255);
                const b = Math.round(d[o + 6] * 255);
                const a = d[o + 7];
                const rad = d[o + 8];
                const kind = Math.round(d[o + 9]);
                const pid = Math.round(d[o + 10]);
                const extra = d[o + 11];

                if (w <= 0 || h <= 0 || a <= 0.002) continue;

                if (kind === 4) {
                    const campaign = rad > 0;
                    const arcR = Math.max(0, campaign ? extra : w * 0.5 * extra);
                    if (arcR <= 0) continue;
                    ctx.beginPath();
                    ctx.arc(x + w * 0.5, y + h * 0.5, arcR, 0, Math.PI * 2);
                    ctx.strokeStyle = `rgba(${r},${g},${b},${campaign ? a : Math.max(0, 1 - extra) * a})`;
                    ctx.lineWidth = campaign ? 2 * rad : 6;
                    ctx.stroke();
                    continue;
                }
                if (kind === 5) {
                    const s = Math.min(w, h) * 0.7071;
                    ctx.save();
                    ctx.translate(x + w * 0.5, y + h * 0.5);
                    ctx.rotate(Math.PI / 4);
                    ctx.fillStyle = `rgba(${r},${g},${b},${a})`;
                    ctx.fillRect(-s * 0.5, -s * 0.5, s, s);
                    ctx.restore();
                    continue;
                }

                if (kind === 0 && extra > 0.5) {
                    // Match WebGL2 inner-aligned stroke so concentric boss/armor/relic frames never bleed outward
                    const lw = Math.min(extra, w * 0.5, h * 0.5);
                    const half = lw * 0.5;
                    const iw = Math.max(0, w - lw);
                    const ih = Math.max(0, h - lw);
                    const ir = Math.max(0, Math.min(rad - half, iw * 0.5, ih * 0.5));
                    ctx.beginPath();
                    ctx.roundRect(x + half, y + half, iw, ih, ir);
                    ctx.strokeStyle = `rgba(${r},${g},${b},${a})`;
                    ctx.lineWidth = lw;
                    ctx.stroke();
                } else {
                    const useAtlas = activeTileRow >= 0 && this.tileAtlasImg && (kind === 1 || (kind === 2 && pid >= 0));
                    if (useAtlas) {
                        const rawCol = kind === 1 ? 6 : (pid >= 16 ? pid - 16 : pid);
                        const cCol = Math.max(0, Math.min(6, rawCol));
                        ctx.save();
                        ctx.globalAlpha = a;
                        ctx.imageSmoothingEnabled = false;
                        ctx.drawImage(this.tileAtlasImg, cCol * 16, activeTileRow * 16, 16, 16, x, y, w, h);
                        if (kind === 1 && extra > 0.01) {
                            ctx.fillStyle = 'rgba(200,245,255,0.16)';
                            ctx.fillRect(x, y, w, h);
                        } else if (kind === 2 && extra > 0.01) {
                            ctx.fillStyle = `rgba(255,255,255,${Math.min(0.42, extra * 0.30)})`;
                            ctx.fillRect(x, y, w, h);
                        }
                        if (kind === 2 && pid >= 16) {
                            this._draw2DPattern(ctx, x, y, w, h, cCol, a);
                        }
                        ctx.restore();
                    } else {
                        const rr = Math.max(0, Math.min(rad, w * 0.5, h * 0.5));
                        ctx.beginPath();
                        ctx.roundRect(x, y, w, h, rr);
                        ctx.fillStyle = `rgba(${r},${g},${b},${a})`;
                        ctx.fill();
                        if (kind === 2) {
                            const lip = Math.max(1, Math.min(4, h * 0.1));
                            ctx.fillStyle = `rgba(0,0,0,${0.32 * a})`;
                            ctx.fillRect(x + 2, y + h - lip, Math.max(0, w - 4), lip);
                            ctx.fillStyle = `rgba(255,255,255,${0.24 * a})`;
                            ctx.fillRect(x + 2, y + 1, Math.max(0, w - 4), Math.max(2, h * 0.16));
                            if (extra > 0.01) {
                                ctx.fillStyle = `rgba(255,255,255,${Math.min(0.42, extra * 0.32) * a})`;
                                ctx.fill();
                            }
                            if (pid >= 16) {
                                this._draw2DPattern(ctx, x, y, w, h, pid - 16, a);
                            }
                        }
                    }
                }
            }
            ctx.restore();
        }
    }

    _draw2DPattern(ctx, x, y, w, h, pid, a) {
        const cx = x + w * 0.5;
        const cy = y + h * 0.5;
        const s = Math.min(w, h);
        const ink = this.theme.emblemInkHex[pid % 6] || '#091921';
        ctx.save();
        ctx.globalAlpha = a;
        ctx.fillStyle = ink;
        ctx.strokeStyle = ink;
        ctx.lineWidth = Math.max(1.8, s * 0.09);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        if (pid === 0) {
            // Diamond
            ctx.beginPath();
            ctx.moveTo(cx, cy - s * 0.25);
            ctx.lineTo(cx + s * 0.25, cy);
            ctx.lineTo(cx, cy + s * 0.25);
            ctx.lineTo(cx - s * 0.25, cy);
            ctx.closePath();
            ctx.fill();
        } else if (pid === 1) {
            // Trefoil (3 circles)
            const r = s * 0.102;
            for (const [ox, oy] of [[0, -0.118], [-0.113, 0.075], [0.113, 0.075]]) {
                ctx.beginPath();
                ctx.arc(cx + ox * s, cy + oy * s, r, 0, Math.PI * 2);
                ctx.fill();
            }
        } else if (pid === 2) {
            // Chevron
            ctx.beginPath();
            ctx.moveTo(cx - s * 0.22, cy + s * 0.10);
            ctx.lineTo(cx, cy - s * 0.12);
            ctx.lineTo(cx + s * 0.22, cy + s * 0.10);
            ctx.stroke();
        } else if (pid === 3) {
            // Cross
            ctx.beginPath();
            ctx.moveTo(cx - s * 0.21, cy);
            ctx.lineTo(cx + s * 0.21, cy);
            ctx.moveTo(cx, cy - s * 0.21);
            ctx.lineTo(cx, cy + s * 0.21);
            ctx.stroke();
        } else if (pid === 4) {
            // Ring
            ctx.beginPath();
            ctx.arc(cx, cy, s * 0.175, 0, Math.PI * 2);
            ctx.stroke();
        } else {
            // Double slash
            ctx.beginPath();
            ctx.moveTo(cx - s * 0.20, cy + s * 0.06);
            ctx.lineTo(cx + s * 0.06, cy - s * 0.20);
            ctx.moveTo(cx - s * 0.06, cy + s * 0.20);
            ctx.lineTo(cx + s * 0.20, cy - s * 0.06);
            ctx.stroke();
        }
        ctx.restore();
    }

    destroy() {
        this._stopLoop();
        if (this.gl && !this.gl.isContextLost()) {
            if (this.vao) this.gl.deleteVertexArray(this.vao);
            if (this.quadBuf) this.gl.deleteBuffer(this.quadBuf);
            if (this.instanceBuf) this.gl.deleteBuffer(this.instanceBuf);
            if (this.program) this.gl.deleteProgram(this.program);
        }
        this.gl = null;
        this.program = null;
        this.vao = null;
        this.quadBuf = null;
        this.instanceBuf = null;
        this.ctx2d = null;
        if (this.canvas && this.canvas.parentNode) {
            this.canvas.parentNode.removeChild(this.canvas);
        }
        this.canvas = null;
    }
}

const campaignMiniState = new WeakMap();

export function drawCampaignMiniBoard(canvas, snap, theme) {
    if (!canvas || !snap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const T = (typeof theme === 'object' && theme !== null && theme.boardFrameHex)
        ? theme
        : getTheme(theme || 'balatro');
    const isLight = T.id === 'light';

    let meta = campaignMiniState.get(canvas);
    if (!meta) {
        meta = { flashKey: '', flashStartMs: 0, rafId: 0 };
        campaignMiniState.set(canvas, meta);
    }
    if (meta.rafId) {
        cancelAnimationFrame(meta.rafId);
        meta.rafId = 0;
    }

    const boardLo = snap.boardLo >>> 0;
    const boardHi = snap.boardHi >>> 0;
    const relicsLo = snap.relicsLo >>> 0;
    const relicsHi = snap.relicsHi >>> 0;
    const gildedLo = snap.gildedLo >>> 0;
    const gildedHi = snap.gildedHi >>> 0;
    const hazardLo = (snap.hazardLo ?? snap.boss?.hazardLo ?? 0) >>> 0;
    const hazardHi = (snap.hazardHi ?? snap.boss?.hazardHi ?? 0) >>> 0;
    const armorLo = (snap.armorLo ?? snap.boss?.armorLo ?? 0) >>> 0;
    const armorHi = (snap.armorHi ?? snap.boss?.armorHi ?? 0) >>> 0;
    const marksLo = (snap.bossMarksLo ?? snap.boss?.marksLo ?? 0) >>> 0;
    const marksHi = (snap.bossMarksHi ?? snap.boss?.marksHi ?? 0) >>> 0;
    const bossKind = (snap.bossKind ?? 0) | 0;
    const bossPhase = (snap.bossPhase ?? snap.boss?.phase ?? 0) | 0;
    const bossFlags = (snap.bossFlags ?? snap.boss?.flags ?? 0) | 0;
    const rawLaneA = snap.laneA ?? snap.boss?.laneA ?? 255;
    const rawLaneB = snap.laneB ?? snap.boss?.laneB ?? 255;
    const laneA = (typeof rawLaneA === 'number' && rawLaneA >= 0 && rawLaneA <= 15 && !(bossKind === 5 && (bossFlags & 1) !== 0)) ? rawLaneA : -1;
    const laneB = (typeof rawLaneB === 'number' && rawLaneB >= 0 && rawLaneB <= 15 && !(bossKind === 5 && (bossFlags & 2) !== 0)) ? rawLaneB : -1;
    const hasHazard = hazardLo !== 0 || hazardHi !== 0;
    const hasArmor = armorLo !== 0 || armorHi !== 0;
    const hasMarks = marksLo !== 0 || marksHi !== 0;
    const lastCells = Array.isArray(snap.lastMoveCells) && snap.lastMoveCells.length > 0 ? snap.lastMoveCells : null;

    let flashAlpha = 0;
    if (lastCells) {
        const nowPerf = performance.now();
        let ageMs = 999;
        if (typeof snap.lastMoveAt === 'number' && Number.isFinite(snap.lastMoveAt)) {
            const refNow = snap.lastMoveAt > 1e12 ? Date.now() : nowPerf;
            ageMs = refNow - snap.lastMoveAt;
        } else {
            const cellSig = lastCells.map((c) => (Array.isArray(c) ? `${c[0]},${c[1]}` : `${c.x},${c.y}`)).join(';');
            const key = `${boardLo}:${boardHi}:${cellSig}`;
            if (meta.flashKey !== key) {
                meta.flashKey = key;
                meta.flashStartMs = nowPerf;
            }
            ageMs = nowPerf - meta.flashStartMs;
        }
        if (ageMs >= 0 && ageMs < 290) {
            flashAlpha = 1 - ageMs / 290;
        }
    } else {
        meta.flashKey = '';
    }

    const w = canvas.width;
    const h = canvas.height;
    if (w <= 0 || h <= 0) return;
    const size = Math.min(w, h);
    const ox = Math.floor((w - size) * 0.5);
    const oy = Math.floor((h - size) * 0.5);
    const pad = Math.max(7, Math.round(size * 0.055));
    const gap = Math.max(1.5, Math.round(size * 0.013));
    const cell = (size - pad * 2 - gap * 7) / 8;
    if (cell <= 0) return;
    const step = cell + gap;
    const gridX = ox + pad;
    const gridY = oy + pad;
    const boardInner = cell * 8 + gap * 7;
    const cellRad = Math.max(1.5, Math.min(3, cell * 0.08));

    ctx.clearRect(0, 0, w, h);

    // Outer brass-framed felt board
    ctx.fillStyle = T.boardFrameHex;
    ctx.beginPath();
    ctx.roundRect(ox + 1, oy + 1, size - 2, size - 2, 4);
    ctx.fill();
    ctx.strokeStyle = T.boardBorderHex;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Optional Hot Quadrant wash on rival board
    if (typeof snap.hotQuadrant === 'number' && snap.hotQuadrant >= 0 && snap.hotQuadrant <= 3) {
        const qx = (snap.hotQuadrant & 1) * 4;
        const qy = (snap.hotQuadrant >> 1) * 4;
        const hx = gridX + qx * step - 1.5;
        const hy = gridY + qy * step - 1.5;
        const hw = cell * 4 + gap * 3 + 3;
        ctx.fillStyle = isLight ? 'rgba(217, 119, 6, 0.10)' : 'rgba(255, 211, 109, 0.11)';
        ctx.beginPath();
        ctx.roundRect(hx, hy, hw, hw, 4);
        ctx.fill();
    }

    // Contested Pot subtle lane sheen (behind tiles)
    const showPot = !snap.contestedClaimed;
    const potRow = showPot && typeof snap.contestedRow === 'number' && snap.contestedRow >= 0 && snap.contestedRow <= 7
        ? snap.contestedRow : -1;
    const potCol = showPot && typeof snap.contestedCol === 'number' && snap.contestedCol >= 0 && snap.contestedCol <= 7
        ? snap.contestedCol : -1;

    if (potRow >= 0) {
        ctx.fillStyle = isLight ? 'rgba(217, 119, 6, 0.14)' : 'rgba(255, 211, 109, 0.15)';
        ctx.fillRect(gridX, gridY + potRow * step, boardInner, cell);
    }
    if (potCol >= 0) {
        ctx.fillStyle = isLight ? 'rgba(217, 119, 6, 0.14)' : 'rgba(255, 211, 109, 0.15)';
        ctx.fillRect(gridX + potCol * step, gridY, cell, boardInner);
    }

    // Boss Lane washes (behind tiles, e.g., Stefano Ricochet, Caua Gold/Crimson, Ico Strike Band)
    const drawMiniLaneWash = (lane, fillCss) => {
        if (lane < 0 || lane > 15) return;
        ctx.fillStyle = fillCss;
        if (lane < 8) ctx.fillRect(gridX, gridY + lane * step, boardInner, cell);
        else ctx.fillRect(gridX + (lane - 8) * step, gridY, cell, boardInner);
    };
    if (laneA >= 0) {
        const fillA = bossKind === 6 ? (isLight ? 'rgba(194, 117, 25, 0.18)' : 'rgba(230, 168, 56, 0.18)')
            : bossKind === 7 ? (isLight ? 'rgba(10, 132, 224, 0.18)' : 'rgba(46, 184, 255, 0.18)')
            : bossKind === 8 ? (isLight ? 'rgba(8, 148, 200, 0.18)' : 'rgba(56, 240, 255, 0.18)')
            : bossKind === 9 ? (isLight ? 'rgba(224, 102, 10, 0.20)' : 'rgba(255, 143, 20, 0.20)')
            : bossKind === 10 ? (isLight ? 'rgba(184, 30, 194, 0.18)' : 'rgba(240, 72, 245, 0.18)')
            : (isLight ? 'rgba(217, 119, 6, 0.16)' : 'rgba(255, 211, 109, 0.16)');
        drawMiniLaneWash(laneA, fillA);
    }
    if (laneB >= 0) {
        const fillB = bossKind === 5 ? (isLight ? 'rgba(204, 30, 61, 0.18)' : 'rgba(245, 56, 87, 0.18)')
            : bossKind === 8 ? (isLight ? 'rgba(217, 140, 10, 0.18)' : 'rgba(255, 207, 54, 0.18)')
            : bossKind === 9 ? (isLight ? 'rgba(224, 102, 10, 0.20)' : 'rgba(255, 143, 20, 0.20)')
            : bossKind === 10 ? (isLight ? 'rgba(8, 148, 200, 0.18)' : 'rgba(56, 240, 255, 0.18)')
            : (isLight ? 'rgba(204, 30, 61, 0.16)' : 'rgba(235, 24, 56, 0.16)');
        drawMiniLaneWash(laneB, fillB);
    }

    // 64 cells: sockets, occupied enamel tiles in theme colors, Relics, Boss Hazards, Armor, Gilded
    const colors = snap.cellColors;
    const goldHex = isLight ? '#D97706' : '#FFD36D';
    const crimsonHex = isLight ? '#C81E38' : '#F02E4C';

    const drawMiniDiamond = (mx, my, r, fill) => {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(mx, my - r);
        ctx.lineTo(mx + r, my);
        ctx.lineTo(mx, my + r);
        ctx.lineTo(mx - r, my);
        ctx.closePath();
        ctx.fill();
    };

    for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
            const bit = y * 8 + x;
            const filled = isBitSet(boardLo, boardHi, bit);
            const cx = gridX + x * step;
            const cy = gridY + y * step;
            const mx = cx + cell * 0.5;
            const my = cy + cell * 0.5;

            ctx.fillStyle = filled
                ? (colors ? (T.pieceColorsHex[(colors[bit] || 0) % 6] || T.miniOccupiedHex) : T.miniOccupiedHex)
                : T.socketHex;
            ctx.beginPath();
            ctx.roundRect(cx, cy, cell, cell, cellRad);
            ctx.fill();

            if (!filled) continue;

            // Subtle enamel top highlight + bottom lip
            const lip = Math.max(1, cell * 0.12);
            ctx.fillStyle = 'rgba(0,0,0,0.28)';
            ctx.fillRect(cx + 1, cy + cell - lip, Math.max(0, cell - 2), lip);
            ctx.fillStyle = 'rgba(255,255,255,0.26)';
            ctx.fillRect(cx + 1, cy + 0.8, Math.max(0, cell - 2), Math.max(1.2, cell * 0.16));

            const isRelic = isBitSet(relicsLo, relicsHi, bit);
            const isHazard = !isRelic && hasHazard && isBitSet(hazardLo, hazardHi, bit);
            const isArmored = hasArmor && isBitSet(armorLo, armorHi, bit);

            if (isRelic) {
                // Relic crimson-gold seal
                ctx.strokeStyle = crimsonHex;
                ctx.lineWidth = Math.max(1.6, cell * 0.13);
                ctx.beginPath();
                ctx.roundRect(cx + 0.6, cy + 0.6, cell - 1.2, cell - 1.2, cellRad);
                ctx.stroke();

                drawMiniDiamond(mx, my, Math.max(3, cell * 0.28), crimsonHex);
                drawMiniDiamond(mx, my, Math.max(2, cell * 0.18), '#FFE478');
            } else if (isHazard && !(bossKind === 7 && isArmored)) {
                // Per-boss hazard badge on rival mini-board
                const hBorder = bossKind === 6 ? (isLight ? '#BC7514' : '#EBA83A')
                    : (bossKind === 7 && bossPhase === 2) ? (isLight ? '#7A29E0' : '#A34DFF')
                    : bossKind === 7 ? (isLight ? '#0D9452' : '#29E07A')
                    : bossKind === 8 ? (isLight ? '#C72E14' : '#F04724')
                    : bossKind === 9 ? (isLight ? '#DB5C0A' : '#FF8A1A')
                    : crimsonHex;
                const hCore = bossKind === 6 ? '#3DF5FF'
                    : (bossKind === 7 && bossPhase === 2) ? '#3DF5FF'
                    : bossKind === 7 ? '#47FFA3'
                    : bossKind === 8 ? '#FFD36D'
                    : bossKind === 9 ? '#FF7010'
                    : goldHex;
                ctx.strokeStyle = hBorder;
                ctx.lineWidth = Math.max(1.5, cell * 0.13);
                ctx.beginPath();
                ctx.roundRect(cx + 0.7, cy + 0.7, cell - 1.4, cell - 1.4, cellRad);
                ctx.stroke();
                drawMiniDiamond(mx, my, Math.max(2.2, cell * 0.22), hCore);
            } else if (isBitSet(gildedLo, gildedHi, bit)) {
                ctx.strokeStyle = goldHex;
                ctx.lineWidth = 1.4;
                ctx.beginPath();
                ctx.roundRect(cx + 0.5, cy + 0.5, cell - 1, cell - 1, cellRad);
                ctx.stroke();
            }

            if (isArmored) {
                // Riveted gunmetal-steel armor frame visible even at mini-board scale
                const gunmetalHex = isLight ? '#293342' : '#1C2430';
                const steelHex = (bossKind === 9 && isHazard)
                    ? (isLight ? '#DB5C0A' : '#FF8A1A')
                    : (isLight ? '#6B809E' : '#ADC2DB');
                ctx.strokeStyle = gunmetalHex;
                ctx.lineWidth = Math.max(1.8, cell * 0.16);
                ctx.beginPath();
                ctx.roundRect(cx + 0.6, cy + 0.6, cell - 1.2, cell - 1.2, cellRad);
                ctx.stroke();
                ctx.strokeStyle = steelHex;
                ctx.lineWidth = 1;
                ctx.beginPath();
                ctx.roundRect(cx + 1.8, cy + 1.8, Math.max(1, cell - 3.6), Math.max(1, cell - 3.6), Math.max(0.5, cellRad - 0.5));
                ctx.stroke();
                const rv = Math.max(1.2, cell * 0.08);
                const ins = Math.max(2, cell * 0.18);
                ctx.fillStyle = '#E5F0FF';
                ctx.fillRect(cx + ins - rv * 0.5, cy + ins - rv * 0.5, rv, rv);
                ctx.fillRect(cx + cell - ins - rv * 0.5, cy + ins - rv * 0.5, rv, rv);
                ctx.fillRect(cx + ins - rv * 0.5, cy + cell - ins - rv * 0.5, rv, rv);
                ctx.fillRect(cx + cell - ins - rv * 0.5, cy + cell - ins - rv * 0.5, rv, rv);
            }
        }
    }

    // Boss Telegraph Marks on rival mini-board (e.g., Stefano 2x2 Meteor Crater)
    if (hasMarks) {
        const markStroke = bossKind === 4 ? (isLight ? '#D62480' : '#FF6BC2')
            : bossKind === 5 ? goldHex
            : bossKind === 7 ? crimsonHex
            : (isLight ? '#DC5810' : '#FF8F14');
        ctx.strokeStyle = markStroke;
        ctx.lineWidth = 1.5;
        for (let bit = 0; bit < 64; bit++) {
            if (!isBitSet(marksLo, marksHi, bit)) continue;
            const gx = bit & 7;
            const gy = bit >> 3;
            const cx = gridX + gx * step;
            const cy = gridY + gy * step;
            ctx.beginPath();
            ctx.roundRect(cx + 0.5, cy + 0.5, cell - 1, cell - 1, cellRad);
            ctx.stroke();
        }
    }

    // Optional Hot Quadrant perimeter outline
    if (typeof snap.hotQuadrant === 'number' && snap.hotQuadrant >= 0 && snap.hotQuadrant <= 3) {
        const qx = (snap.hotQuadrant & 1) * 4;
        const qy = (snap.hotQuadrant >> 1) * 4;
        const hx = gridX + qx * step - 1.5;
        const hy = gridY + qy * step - 1.5;
        const hw = cell * 4 + gap * 3 + 3;
        ctx.strokeStyle = goldHex;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(hx, hy, hw, hw, 4);
        ctx.stroke();
    }

    // Contested Pot crisp gold edge markers at both ends of row / col
    if (potRow >= 0) {
        const ry = gridY + potRow * step;
        const mW = Math.max(2.5, pad - 3.5);
        ctx.fillStyle = goldHex;
        ctx.fillRect(ox + 1.5, ry + 1, mW, cell - 2);
        ctx.fillRect(ox + size - 1.5 - mW, ry + 1, mW, cell - 2);
    }
    if (potCol >= 0) {
        const cx = gridX + potCol * step;
        const mH = Math.max(2.5, pad - 3.5);
        ctx.fillStyle = goldHex;
        ctx.fillRect(cx + 1, oy + 1.5, cell - 2, mH);
        ctx.fillRect(cx + 1, oy + size - 1.5 - mH, cell - 2, mH);
    }

    // Boss Lane crisp edge markers (laneA / laneB)
    const drawMiniLaneTicks = (lane, colorHex) => {
        if (lane < 0 || lane > 15) return;
        ctx.fillStyle = colorHex;
        if (lane < 8) {
            const ry = gridY + lane * step;
            const mW = Math.max(2.5, pad - 3.5);
            ctx.fillRect(ox + 1.5, ry + 1, mW, cell - 2);
            ctx.fillRect(ox + size - 1.5 - mW, ry + 1, mW, cell - 2);
        } else {
            const cx = gridX + (lane - 8) * step;
            const mH = Math.max(2.5, pad - 3.5);
            ctx.fillRect(cx + 1, oy + 1.5, cell - 2, mH);
            ctx.fillRect(cx + 1, oy + size - 1.5 - mH, cell - 2, mH);
        }
    };
    if (laneA >= 0) {
        const colA = bossKind === 6 ? (isLight ? '#BC7514' : '#EBA83A')
            : bossKind === 7 ? (isLight ? '#0A84E0' : '#2EB8FF')
            : bossKind === 8 ? (isLight ? '#0894C8' : '#38F0FF')
            : bossKind === 9 ? (isLight ? '#DB5C0A' : '#FF8F14')
            : bossKind === 10 ? (isLight ? '#B81EC2' : '#F048F5')
            : goldHex;
        drawMiniLaneTicks(laneA, colA);
    }
    if (laneB >= 0) {
        const colB = bossKind === 5 ? crimsonHex
            : bossKind === 8 ? goldHex
            : bossKind === 9 ? (isLight ? '#DB5C0A' : '#FF8F14')
            : bossKind === 10 ? (isLight ? '#0894C8' : '#38F0FF')
            : crimsonHex;
        drawMiniLaneTicks(laneB, colB);
    }

    // Optional <300ms bright flash highlight on rival's lastMoveCells
    if (flashAlpha > 0.01 && lastCells) {
        const a = flashAlpha * flashAlpha;
        ctx.save();
        for (let i = 0; i < lastCells.length; i++) {
            const c = lastCells[i];
            const gx = Array.isArray(c) ? c[0] : c.x;
            const gy = Array.isArray(c) ? c[1] : c.y;
            if (gx < 0 || gx > 7 || gy < 0 || gy > 7) continue;
            const cx = gridX + gx * step;
            const cy = gridY + gy * step;
            ctx.fillStyle = `rgba(255, 248, 200, ${(0.55 * a).toFixed(3)})`;
            ctx.beginPath();
            ctx.roundRect(cx, cy, cell, cell, cellRad);
            ctx.fill();
            ctx.strokeStyle = `rgba(255, 224, 110, ${(0.95 * a).toFixed(3)})`;
            ctx.lineWidth = 2;
            ctx.stroke();
        }
        ctx.restore();

        if (typeof requestAnimationFrame === 'function') {
            meta.rafId = requestAnimationFrame(() => {
                meta.rafId = 0;
                if (canvas.isConnected === false) return;
                drawCampaignMiniBoard(canvas, snap, theme);
            });
        }
    }
}
