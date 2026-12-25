// High-craft 4-stage Instanced WebGL2 Renderer + full-parity Canvas2D fallback.
// Implements Tactile Arcade Minimalism machined keycap bevels, colorblind micro-patterns,
// pre-drop anticipation seams, protected clear particles, All Clear harmonic ring, and 0-idle RAF.

import { getTheme } from './themes.js';
import { isBitSet } from './wasm-bridge.js';

const MAX_INSTANCES = 1024;
const FLOATS_PER_INSTANCE = 12; // aRect(4), aColor(4), aStyle(4)
const MAX_PARTICLES = 120;

const VERT_SRC = `#version 300 es
precision highp float;

layout(location = 0) in vec2 aQuad;     // [0..1, 0..1]
layout(location = 1) in vec4 aRect;     // x, y, w, h (CSS px)
layout(location = 2) in vec4 aColor;    // r, g, b, a
layout(location = 3) in vec4 aStyle;    // radius, kind, patternId, extra

uniform vec2 uResolution;
uniform vec2 uShake;

out vec2 vUv;
out vec2 vSize;
out vec4 vColor;
out vec4 vStyle;

void main() {
    vec2 pos = aRect.xy + aQuad * aRect.zw + uShake;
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

uniform float uBevelLight;
uniform float uBevelDark;
uniform float uPatternAlpha;

out vec4 outColor;

float sdRoundBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + vec2(r);
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

float patternMask(vec2 uv, float pid) {
    vec2 p = uv - 0.5;
    int id = int(pid + 0.5);
    if (id == 0) {
        // Center dot
        return 1.0 - smoothstep(0.11, 0.145, length(p));
    } else if (id == 1) {
        // Diagonal stripes
        float d = abs(fract((p.x + p.y) * 2.6 + 0.5) - 0.5);
        return (1.0 - smoothstep(0.10, 0.16, d)) * step(max(abs(p.x), abs(p.y)), 0.34);
    } else if (id == 2) {
        // Hollow ring
        float r = abs(length(p) - 0.20);
        return 1.0 - smoothstep(0.035, 0.06, r);
    } else if (id == 3) {
        // Upward chevron
        float y = p.y + 0.04;
        float line = abs(y + abs(p.x) * 0.9 - 0.08);
        return (1.0 - smoothstep(0.04, 0.065, line)) * step(abs(p.x), 0.24);
    } else if (id == 4) {
        // Plus cross
        float h = (1.0 - smoothstep(0.04, 0.065, abs(p.y))) * step(abs(p.x), 0.22);
        float v = (1.0 - smoothstep(0.04, 0.065, abs(p.x))) * step(abs(p.y), 0.22);
        return max(h, v);
    } else if (id == 5) {
        // Diamond
        float d = abs(p.x) + abs(p.y);
        return (1.0 - smoothstep(0.20, 0.24, d)) * smoothstep(0.09, 0.12, d);
    }
    return 0.0;
}

void main() {
    float radius = vStyle.x;
    int kind = int(vStyle.y + 0.5);
    float patternId = vStyle.z;
    float extra = vStyle.w;

    vec2 halfSize = vSize * 0.5;
    vec2 p = (vUv - 0.5) * vSize;

    // Kind 4: Expanding harmonic All Clear ring
    if (kind == 4) {
        float dist = length(vUv - 0.5) * 2.0;
        float ringPos = extra * 1.15;
        float band = exp(-pow((dist - ringPos) * 7.5, 2.0));
        float alpha = band * (1.0 - smoothstep(0.55, 1.0, extra)) * vColor.a;
        if (alpha < 0.004) discard;
        outColor = vec4(vColor.rgb, alpha);
        return;
    }

    float d = sdRoundBox(p, halfSize, min(radius, min(halfSize.x, halfSize.y)));
    float aa = max(fwidth(d), 0.75);
    float shapeAlpha = 1.0 - smoothstep(-aa * 0.5, aa * 0.5, d);
    if (shapeAlpha <= 0.002) discard;

    vec3 col = vColor.rgb;
    float alpha = vColor.a * shapeAlpha;

    if (kind == 0) {
        // Flat rounded box or crisp outline border when extra > 0
        if (extra > 0.5) {
            float inner = smoothstep(-extra - aa, -extra + aa * 0.5, d);
            alpha *= inner;
        }
    } else if (kind == 1) {
        // Recessed socket: subtle inner top shadow + faint bottom rim catchlight
        float topShadow = smoothstep(0.32, 0.0, vUv.y) * 0.16;
        float botRim = smoothstep(0.78, 1.0, vUv.y) * 0.08;
        col = col * (1.0 - topShadow) + vec3(botRim) + vec3(0.06, 0.10, 0.16) * extra;
    } else if (kind == 2) {
        // Machined keycap tile: matte dish, crisp upper highlight, darker lower bevel
        float topEdge = smoothstep(0.24, 0.0, vUv.y);
        float botEdge = smoothstep(0.72, 1.0, vUv.y);
        float sideEdge = smoothstep(0.16, 0.0, min(vUv.x, 1.0 - vUv.x));
        // Subtle inner keycap dish
        float dish = 1.0 - smoothstep(0.15, 0.44, length((vUv - vec2(0.5, 0.47)) * vec2(1.0, 1.15)));
        col += vec3(uBevelLight) * (topEdge * 0.65 + dish * 0.12);
        col -= vec3(uBevelDark) * (botEdge * 0.75 + sideEdge * 0.16);
        // Fine specular hairline near top lip
        float rim = smoothstep(-3.0, -1.0, d) * (1.0 - smoothstep(-1.0, 0.5, d)) * (1.0 - vUv.y);
        col += vec3(0.30) * rim;
        // Anticipation glow boost
        col = mix(col, vec3(1.0), extra * 0.34);
        // Colorblind micro-pattern
        if (patternId >= 0.0) {
            float pm = patternMask(vUv, patternId);
            col = mix(col, vec3(0.98, 0.99, 1.0), pm * uPatternAlpha);
        }
    } else if (kind == 3) {
        // Soft luminous seam / glow / shadow
        float soft = 1.0 - smoothstep(-max(radius, 4.0), 0.5, d);
        alpha *= mix(0.45, 1.0, soft);
    }

    outColor = vec4(clamp(col, 0.0, 1.0), alpha);
}
`;

export function computeStageLayout(width, height) {
    const padX = Math.max(8, Math.min(18, width * 0.025));
    const padTop = 8;
    const padBottom = 10;
    const trayGap = Math.max(12, Math.min(20, height * 0.024));

    // Reserve ~24% of height for the fixed 3-slot tray below the 8x8 board.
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
        this.theme = getTheme(opts.theme || 'midnight');
        this.colorblind = !!opts.colorblind;
        this.reducedMotion = !!opts.reducedMotion;
        this.forceCanvas2d = !!opts.forceCanvas2d;

        this.canvas = null;
        this.kind = 'canvas2d';
        this.gl = null;
        this.ctx2d = null;
        this.program = null;
        this.vao = null;
        this.instanceBuf = null;
        this.instanceData = new Float32Array(MAX_INSTANCES * FLOATS_PER_INSTANCE);
        this.instanceCount = 0;

        this.dpr = 1;
        this.width = 480;
        this.height = 640;
        this.layout = computeStageLayout(480, 640);

        // Transient visual effect state (never blocks gameplay!)
        this.particles = [];
        this.settleCells = []; // { bit, startMs }
        this.allClearRings = []; // { cx, cy, startMs }
        this.shakeEndMs = 0;
        this.shakeMag = 0;

        // Live render snapshot provided by app controller
        this.renderState = null;

        this._rafId = 0;
        this._dirty = true;
        this._boundFrame = (ts) => this._onFrame(ts);
        this._initBackend();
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
                alpha: false,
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
        // Astra R2 / MDN requirement: replace <canvas> element before requesting a 2D context.
        this.gl = null;
        this.program = null;
        const canvas = this._createFreshCanvas();
        this.ctx2d = canvas.getContext('2d', { alpha: false });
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
        this.uBevelLight = gl.getUniformLocation(prog, 'uBevelLight');
        this.uBevelDark = gl.getUniformLocation(prog, 'uBevelDark');
        this.uPatternAlpha = gl.getUniformLocation(prog, 'uPatternAlpha');

        const vao = gl.createVertexArray();
        gl.bindVertexArray(vao);

        // Unit quad (triangle strip)
        const quadBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

        // Instanced attribute buffer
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
        this.instanceBuf = instBuf;
        return true;
    }

    setOptions({ theme, colorblind, reducedMotion }) {
        if (theme) this.theme = getTheme(theme);
        if (typeof colorblind === 'boolean') this.colorblind = colorblind;
        if (typeof reducedMotion === 'boolean') this.reducedMotion = reducedMotion;
        this.requestRender();
    }

    resize() {
        const rect = this.container.getBoundingClientRect();
        const w = Math.max(280, Math.floor(rect.width || 480));
        const h = Math.max(360, Math.floor(rect.height || 620));
        this.dpr = Math.min(window.devicePixelRatio || 1, 2);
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
        this.renderState = snapshot;
        this.requestRender();
    }

    triggerPlacementEffects({ placedMaskLo, placedMaskHi, clearedMaskLo, clearedMaskHi, cellColorsBefore, lines, allClear }) {
        const now = performance.now();
        // Settle animation on newly placed cells (excluding cells immediately cleared).
        if (!this.reducedMotion) {
            for (let bit = 0; bit < 64; bit++) {
                if (isBitSet(placedMaskLo, placedMaskHi, bit) && !isBitSet(clearedMaskLo, clearedMaskHi, bit)) {
                    this.settleCells.push({ bit, startMs: now });
                }
            }
        }
        // Shatter particles for cleared cells (strictly capped at MAX_PARTICLES).
        if (lines > 0 && !this.reducedMotion) {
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
                this.allClearRings.push({
                    cx: sumX / clearedCount,
                    cy: sumY / clearedCount,
                    startMs: now,
                });
            }
            // Restrained micro-shake <= 2px only for big clears (2+ lines or All Clear).
            if (lines >= 2 || allClear) {
                this.shakeMag = allClear ? 2.0 : 1.4;
                this.shakeEndMs = now + 110;
            }
        }
        this.requestRender();
    }

    _hasActiveAnimations(now) {
        if (this.particles.length > 0) return true;
        if (this.settleCells.length > 0) return true;
        if (this.allClearRings.length > 0) return true;
        if (now < this.shakeEndMs) return true;
        const st = this.renderState;
        if (!st) return false;
        if (st.preview && st.preview.valid && (st.preview.allClear || st.preview.lines >= 3)) return true;
        if (st.drag && st.drag.active) return true;
        return false;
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
        this._pruneEffects(now);
        this.render(now);
        this._dirty = false;
        if (this._hasActiveAnimations(now)) {
            this._rafId = requestAnimationFrame(this._boundFrame);
        }
    }

    _pruneEffects(now) {
        if (this.particles.length) {
            this.particles = this.particles.filter((p) => now - p.startMs < p.lifeMs);
        }
        if (this.settleCells.length) {
            this.settleCells = this.settleCells.filter((c) => now - c.startMs < 95);
        }
        if (this.allClearRings.length) {
            this.allClearRings = this.allClearRings.filter((r) => now - r.startMs < 440);
        }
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
        const st = this.renderState;
        if (!st) return;

        const T = this.theme;
        const L = this.layout;
        const { gridX, gridY, cellSize, gap } = L;
        const tileRadius = Math.max(4, cellSize * 0.16);
        const step = cellSize + gap;
        const preview = st.preview && st.preview.valid ? st.preview : null;
        const drag = st.drag;
        const pulse = 0.5 + 0.5 * Math.sin(now * 0.008);

        // --- PASS 1: Board frame, perimeter anticipation glow, 64 sockets, 3 tray wells ---
        this._push(L.boardX, L.boardY, L.boardSize, L.boardSize, T.boardFrame, 14, 0, -1, 0);

        // Board hairline border (warm gold pulsing on All Clear anticipation, electric mint on 3+ lines)
        let borderColor = T.boardBorder;
        let borderWidth = 1.5;
        if (preview && preview.allClear) {
            borderColor = [T.accentGold[0], T.accentGold[1], T.accentGold[2], 0.72 + 0.28 * pulse];
            borderWidth = 3.2;
        } else if (preview && preview.lines >= 3) {
            borderColor = [T.accentMint[0], T.accentMint[1], T.accentMint[2], 0.65 + 0.25 * pulse];
            borderWidth = 2.6;
        }
        this._push(L.boardX, L.boardY, L.boardSize, L.boardSize, borderColor, 14, 0, -1, borderWidth);

        // Build ghost mask for socket brightening
        let ghostLo = 0;
        let ghostHi = 0;
        if (preview && st.ghostAnchor) {
            const p = this.pieces[st.ghostAnchor.pieceId];
            if (p) {
                for (const [dx, dy] of p.coords) {
                    const bit = (st.ghostAnchor.y + dy) * 8 + (st.ghostAnchor.x + dx);
                    if (bit < 32) ghostLo |= (1 << bit);
                    else ghostHi |= (1 << (bit - 32));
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

        // 3 fixed tray wells
        for (let s = 0; s < 3; s++) {
            const slot = L.slots[s];
            const isSelected = st.selectedSlot === s || (st.witnessHighlightSlot === s);
            this._push(
                slot.x,
                slot.y,
                slot.w,
                slot.h,
                isSelected ? T.trayWellActive : T.trayWell,
                12,
                0,
                -1,
                0
            );
            if (isSelected) {
                this._push(
                    slot.x,
                    slot.y,
                    slot.w,
                    slot.h,
                    [T.accentMint[0], T.accentMint[1], T.accentMint[2], 0.78],
                    12,
                    0,
                    -1,
                    2.0
                );
            }
        }

        // --- PASS 2 (Astra R2 Protection Rule): Transient clear particles rendered BEHIND occupied tiles ---
        // Suppress particles directly overlapping currently occupied cells so fast players never see new tiles explode.
        for (const pt of this.particles) {
            const age = (now - pt.startMs) / pt.lifeMs;
            if (age < 0 || age >= 1) continue;
            const dt = (now - pt.startMs) * 0.001;
            const px = pt.x + pt.vx * dt;
            const py = pt.y + pt.vy * dt + 140 * dt * dt;
            // Check if overlapping an occupied cell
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

        // --- PASS 3: Occupied board tiles, ghost shadow, anticipation seams, tray pieces ---
        const settleMap = new Map();
        for (const sc of this.settleCells) {
            const t = Math.min(1, (now - sc.startMs) / 95);
            settleMap.set(sc.bit, 1.0 + 0.055 * (1 - t) * (1 - t));
        }

        // Occupied tiles on 8x8 board
        for (let bit = 0; bit < 64; bit++) {
            if (!isBitSet(st.boardLo, st.boardHi, bit)) continue;
            const gx = bit & 7;
            const gy = bit >> 3;
            const cIdx = (st.cellColors[bit] || 0) % 6;
            const baseCol = T.pieceColors[cIdx];
            const willClear = preview && isBitSet(preview.clearedMaskLo, preview.clearedMaskHi, bit);
            const scale = settleMap.get(bit) || 1.0;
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
                this.colorblind ? cIdx : -1,
                willClear ? (0.45 + 0.2 * pulse) : 0.0
            );
        }

        // Ghost shadow preview on board
        if (preview && st.ghostAnchor) {
            const p = this.pieces[st.ghostAnchor.pieceId];
            const cIdx = st.ghostAnchor.colorIdx % 6;
            const col = T.pieceColors[cIdx];
            if (p) {
                for (const [dx, dy] of p.coords) {
                    const gx = st.ghostAnchor.x + dx;
                    const gy = st.ghostAnchor.y + dy;
                    this._push(
                        gridX + gx * step,
                        gridY + gy * step,
                        cellSize,
                        cellSize,
                        [col[0], col[1], col[2], 0.44],
                        tileRadius,
                        2,
                        this.colorblind ? cIdx : -1,
                        preview.lines > 0 ? 0.35 : 0.0
                    );
                }
            }
        }

        // Keyboard cursor reticle when navigating with keyboard
        if (st.keyboardCursor && st.selectedSlot >= 0 && !preview) {
            const { x, y } = st.keyboardCursor;
            this._push(
                gridX + x * step - 1,
                gridY + y * step - 1,
                cellSize + 2,
                cellSize + 2,
                [T.accentAmber[0], T.accentAmber[1], T.accentAmber[2], 0.85],
                tileRadius,
                0,
                -1,
                2.0
            );
        }

        // Pre-drop line-clear anticipation seams + luminous intersections
        if (preview && preview.lines > 0) {
            const seamCol = preview.allClear
                ? [T.accentGold[0], T.accentGold[1], T.accentGold[2], 0.55]
                : preview.lines >= 2
                    ? [T.accentMint[0], T.accentMint[1], T.accentMint[2], 0.44]
                    : [T.seamGlow[0], T.seamGlow[1], T.seamGlow[2], 0.30];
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
            // Luminous intersections where completing row & col cross
            for (let r = 0; r < 8; r++) {
                if ((preview.clearedRows & (1 << r)) === 0) continue;
                for (let c = 0; c < 8; c++) {
                    if ((preview.clearedCols & (1 << c)) === 0) continue;
                    this._push(
                        gridX + c * step + cellSize * 0.14,
                        gridY + r * step + cellSize * 0.14,
                        cellSize * 0.72,
                        cellSize * 0.72,
                        [T.intersectGlow[0], T.intersectGlow[1], T.intersectGlow[2], 0.65],
                        cellSize * 0.36,
                        3,
                        -1,
                        0
                    );
                }
            }
        }

        // 3 fixed-slot tray pieces
        for (let s = 0; s < 3; s++) {
            if ((st.remainingMask & (1 << s)) === 0) continue;
            if (drag && drag.active && drag.slot === s) continue; // drawn lifted under pointer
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
            const r = Math.max(3, trayCell * 0.17);
            const alpha = st.locked ? 0.45 : 1.0;

            for (const [dx, dy] of p.coords) {
                this._push(
                    ox + dx * (trayCell + trayGap),
                    oy + dy * (trayCell + trayGap),
                    trayCell,
                    trayCell,
                    [col[0], col[1], col[2], alpha],
                    r,
                    2,
                    this.colorblind ? cIdx : -1,
                    0
                );
            }
        }

        // --- PASS 4: Dragged piece on top (smooth scale up from tray size, soft drop shadow) + All Clear rings ---
        if (drag && drag.active) {
            const p = this.pieces[st.tray[drag.slot]];
            if (p) {
                const cIdx = (st.trayColors[drag.slot] || 0) % 6;
                const col = T.pieceColors[cIdx];
                const tScale = Math.min(1, (now - drag.startMs) / 75);
                const ease = 1 - (1 - tScale) * (1 - tScale);
                const drawCell = cellSize * (0.64 + 0.36 * ease);
                const drawGap = gap * (0.64 + 0.36 * ease);
                const totalW = p.width * drawCell + (p.width - 1) * drawGap;
                const totalH = p.height * drawCell + (p.height - 1) * drawGap;
                const ox = drag.x - totalW * 0.5;
                const oy = drag.y - totalH * 0.5;
                const r = Math.max(4, drawCell * 0.16);
                // Soft ambient drop shadow
                for (const [dx, dy] of p.coords) {
                    this._push(
                        ox + dx * (drawCell + drawGap) + 2,
                        oy + dy * (drawCell + drawGap) + 7,
                        drawCell,
                        drawCell,
                        [0, 0, 0, 0.28],
                        r,
                        3,
                        -1,
                        0
                    );
                }
                // Lifted keycap piece
                for (const [dx, dy] of p.coords) {
                    this._push(
                        ox + dx * (drawCell + drawGap),
                        oy + dy * (drawCell + drawGap),
                        drawCell,
                        drawCell,
                        col,
                        r,
                        2,
                        this.colorblind ? cIdx : -1,
                        0.1
                    );
                }
            }
        }

        // All Clear expanding harmonic rings
        for (const ring of this.allClearRings) {
            const prog = Math.min(1, (now - ring.startMs) / 440);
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

    render(now = performance.now()) {
        this._buildInstances(now);
        let sx = 0;
        let sy = 0;
        if (now < this.shakeEndMs && !this.reducedMotion) {
            const rem = (this.shakeEndMs - now) / 110;
            sx = Math.sin(now * 0.19) * this.shakeMag * rem;
            sy = Math.cos(now * 0.23) * this.shakeMag * rem;
        }

        if (this.kind === 'webgl2' && this.gl && !this.gl.isContextLost()) {
            const gl = this.gl;
            const bg = this.theme.canvasBg;
            gl.viewport(0, 0, this.canvas.width, this.canvas.height);
            gl.clearColor(bg[0], bg[1], bg[2], 1.0);
            gl.clear(gl.COLOR_BUFFER_BIT);

            if (this.instanceCount > 0) {
                gl.useProgram(this.program);
                gl.uniform2f(this.uResolution, this.width, this.height);
                gl.uniform2f(this.uShake, sx, sy);
                gl.uniform1f(this.uBevelLight, this.theme.bevelLight);
                gl.uniform1f(this.uBevelDark, this.theme.bevelDark);
                gl.uniform1f(this.uPatternAlpha, this.theme.patternAlpha);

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
            ctx.fillStyle = this.theme.canvasBgHex;
            ctx.fillRect(0, 0, this.width, this.height);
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

                if (kind === 4) {
                    // Harmonic All Clear ring
                    ctx.beginPath();
                    ctx.arc(x + w * 0.5, y + h * 0.5, w * 0.5 * extra, 0, Math.PI * 2);
                    ctx.strokeStyle = `rgba(${r},${g},${b},${(1 - extra) * a})`;
                    ctx.lineWidth = 6;
                    ctx.stroke();
                    continue;
                }

                ctx.beginPath();
                ctx.roundRect(x, y, w, h, Math.min(rad, w * 0.5, h * 0.5));
                if (kind === 0 && extra > 0.5) {
                    ctx.strokeStyle = `rgba(${r},${g},${b},${a})`;
                    ctx.lineWidth = extra;
                    ctx.stroke();
                } else {
                    ctx.fillStyle = `rgba(${r},${g},${b},${a})`;
                    ctx.fill();
                    if (kind === 2) {
                        // Subtle top bevel & bottom shadow for machined keycap feel in 2D
                        ctx.fillStyle = `rgba(255,255,255,${0.22 * a})`;
                        ctx.fillRect(x + 2, y + 1, Math.max(0, w - 4), Math.max(2, h * 0.14));
                        ctx.fillStyle = `rgba(0,0,0,${0.22 * a})`;
                        ctx.fillRect(x + 2, y + h - Math.max(2, h * 0.14), Math.max(0, w - 4), Math.max(2, h * 0.14));
                        if (pid >= 0) {
                            this._draw2DPattern(ctx, x, y, w, h, pid, a);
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
        const s = Math.min(w, h) * 0.22;
        ctx.save();
        ctx.strokeStyle = `rgba(255,255,255,${0.42 * a})`;
        ctx.fillStyle = `rgba(255,255,255,${0.42 * a})`;
        ctx.lineWidth = Math.max(1.5, w * 0.06);
        ctx.beginPath();
        if (pid === 0) {
            ctx.arc(cx, cy, s * 0.55, 0, Math.PI * 2);
            ctx.fill();
        } else if (pid === 1) {
            ctx.moveTo(cx - s, cy + s);
            ctx.lineTo(cx + s, cy - s);
            ctx.stroke();
        } else if (pid === 2) {
            ctx.arc(cx, cy, s * 0.85, 0, Math.PI * 2);
            ctx.stroke();
        } else if (pid === 3) {
            ctx.moveTo(cx - s, cy + s * 0.4);
            ctx.lineTo(cx, cy - s * 0.6);
            ctx.lineTo(cx + s, cy + s * 0.4);
            ctx.stroke();
        } else if (pid === 4) {
            ctx.moveTo(cx - s, cy);
            ctx.lineTo(cx + s, cy);
            ctx.moveTo(cx, cy - s);
            ctx.lineTo(cx, cy + s);
            ctx.stroke();
        } else {
            ctx.moveTo(cx, cy - s);
            ctx.lineTo(cx + s, cy);
            ctx.lineTo(cx, cy + s);
            ctx.lineTo(cx - s, cy);
            ctx.closePath();
            ctx.stroke();
        }
        ctx.restore();
    }

    destroy() {
        this._stopLoop();
        if (this.canvas && this.canvas.parentNode) {
            this.canvas.parentNode.removeChild(this.canvas);
        }
    }
}
