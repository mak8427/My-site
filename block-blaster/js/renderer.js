// High-craft 4-stage Instanced WebGL2 Renderer + full-parity Canvas2D fallback (Balatro Arcade Felt spec).
// Features: enameled counter bevels, streak foil sweep, 6 SDF colorblind emblems, 3D velocity-tilt drag projection,
// finite 2.2s deal sway, protected clear particles, All Clear harmonic ring, and 0-idle RAF.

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

    // Kind 5: Small rotated diamond pip (e.g. selected tray brass indicator)
    if (kind == 5) {
        float dd = (abs(p.x) + abs(p.y)) * 0.7071 - min(halfSize.x, halfSize.y) * 0.7071;
        float aa = max(fwidth(dd), 0.75);
        float a = (1.0 - smoothstep(-aa * 0.5, aa * 0.5, dd)) * vColor.a;
        if (a <= 0.002) discard;
        outColor = vec4(vColor.rgb, a);
        return;
    }

    float d = sdRoundBox(p, halfSize, min(radius, min(halfSize.x, halfSize.y)));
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
        // Recessed felt socket: crisp 1px inside rim, darkened upper edge, restrained lower reflection
        float topShadow = (1.0 - smoothstep(0.0, 0.34, vUv.y)) * 0.18;
        float botRim = smoothstep(0.78, 1.0, vUv.y) * 0.08;
        float innerRim = smoothstep(-1.6 - aa, -1.0, d) * (1.0 - smoothstep(-0.2, 0.4, d));
        col = col * (1.0 - topShadow) + vec3(botRim);
        col = mix(col, uSocketRim.rgb, innerRim * uSocketRim.a);
        col += vec3(0.05, 0.11, 0.12) * extra;
    } else if (kind == 2) {
        // Polished enamel counter with card-thickness bottom lip & streak foil sheen
        float h = clamp(0.10 * vSize.y, 1.0, 4.0);
        float f = sdRoundBox(
            p + vec2(0.0, 0.5 * h),
            halfSize - vec2(0.0, 0.5 * h),
            min(radius, 0.34 * vSize.y)
        );
        float face = 1.0 - smoothstep(-0.5 * aa, 0.5 * aa, f);
        float edge = smoothstep(-0.085 * vSize.x, -0.012 * vSize.x, f);
        float top = 1.0 - smoothstep(0.0, 0.32, vUv.y);
        float glint = 1.0 - smoothstep(
            0.012, 0.065,
            abs(vUv.y + 0.31 * vUv.x - 0.31 - 1.10 * uSweep)
        );

        vec3 enamel = mix(col, vec3(1.0), 0.06 + 0.18 * top + 0.19 * edge * (1.0 - vUv.y));
        enamel = mix(enamel, vec3(1.0), min(0.45, 0.32 * extra + 0.22 * uFoil * glint));
        col = mix(0.56 * col, enamel, face);

        if (patternId >= 0.0) {
            int pIdx = clamp(int(patternId + 0.5), 0, 5);
            col = mix(col, uEmblemInks[pIdx], patternMask(vUv, patternId));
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
        this.shakeEndMs = 0;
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
        this.uTiltRange = gl.getUniformLocation(prog, 'uTiltRange');
        this.uTiltPivot = gl.getUniformLocation(prog, 'uTiltPivot');
        this.uTiltMat = gl.getUniformLocation(prog, 'uTiltMat');
        this.uFoil = gl.getUniformLocation(prog, 'uFoil');
        this.uSweep = gl.getUniformLocation(prog, 'uSweep');
        this.uSocketRim = gl.getUniformLocation(prog, 'uSocketRim');
        this.uEmblemInks = gl.getUniformLocation(prog, 'uEmblemInks');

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
            if (lines >= 2 || allClear) {
                this.shakeMag = allClear ? 2.0 : 1.4;
                this.shakeEndMs = now + 110;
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
        if (now < this.shakeEndMs) return true;
        if (this.dealSwayStartMs > 0 && now - this.dealSwayStartMs < 2200) return true;
        if (this.foilStartMs > 0 && now - this.foilStartMs < 360) return true;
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
        const tileRadius = Math.max(4, cellSize * 0.16);
        const step = cellSize + gap;
        const preview = st.preview && st.preview.valid ? st.preview : null;
        const drag = st.drag;
        const pulse = this.reducedMotion ? 0.65 : (0.5 + 0.5 * Math.sin(now * 0.008));

        this._updateDragTilt(drag, now);

        // --- PASS 1: Layered board table (3px dark lower lip -> frame -> 1px inner shadow -> 2px brass perimeter), 64 sockets, 3 tray wells ---
        this._push(L.boardX, L.boardY + 3, L.boardSize, L.boardSize, T.boardOuterLip, 14, 0, -1, 0);
        this._push(L.boardX, L.boardY, L.boardSize, L.boardSize, T.boardFrame, 14, 0, -1, 0);
        this._push(L.boardX + 2, L.boardY + 2, L.boardSize - 4, L.boardSize - 4, T.boardInnerShadow, 12, 0, -1, 1.2);

        let borderColor = T.boardBorder;
        let borderWidth = 2.0;
        if (preview && preview.allClear) {
            borderColor = [T.accentGold[0], T.accentGold[1], T.accentGold[2], 0.78 + 0.22 * pulse];
            borderWidth = 3.2;
        } else if (preview && preview.lines >= 3) {
            borderColor = [T.accentMint[0], T.accentMint[1], T.accentMint[2], 0.72 + 0.25 * pulse];
            borderWidth = 2.6;
        }
        this._push(L.boardX, L.boardY, L.boardSize, L.boardSize, borderColor, 14, 0, -1, borderWidth);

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

        // 3 fixed tray wells (selected well gets 2px mint outline + centered brass diamond on top edge)
        for (let s = 0; s < 3; s++) {
            const slot = L.slots[s];
            const isSelected = st.selectedSlot === s || st.witnessHighlightSlot === s;
            this._push(slot.x, slot.y + 2, slot.w, slot.h, T.boardOuterLip, 12, 0, -1, 0);
            this._push(slot.x, slot.y, slot.w, slot.h, isSelected ? T.trayWellActive : T.trayWell, 12, 0, -1, 0);
            if (isSelected) {
                this._push(slot.x, slot.y, slot.w, slot.h, [T.accentMint[0], T.accentMint[1], T.accentMint[2], 0.92], 12, 0, -1, 2.0);
                this._push(slot.cx - 4.5, slot.y - 4.5, 9, 9, T.boardBorder, 0, 5, -1, 0);
            } else {
                this._push(slot.x, slot.y, slot.w, slot.h, [T.socketRim[0], T.socketRim[1], T.socketRim[2], 0.35], 12, 0, -1, 1.0);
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
            const t = Math.min(1, (now - sc.startMs) / 80);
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
                this.colorblind ? cIdx : -1,
                willClear ? (0.45 + 0.2 * pulse) : 0.0
            );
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
                    this._push(rx, ry, cellSize, cellSize, [col[0], col[1], col[2], 0.44], tileRadius, 2, this.colorblind ? cIdx : -1, preview.lines > 0 ? 0.35 : 0.0);
                    this._push(rx, ry, cellSize, cellSize, [col[0], col[1], col[2], 0.92], tileRadius, 0, -1, 1.5);
                }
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
            const r = Math.max(3, trayCell * 0.17);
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
                    this.colorblind ? cIdx : -1,
                    0
                );
            }
        }

        // --- PASS 4: Dragged piece on top (3D velocity-tilted in WebGL2!) + All Clear rings ---
        if (drag && drag.active) {
            const p = this.pieces[st.tray[drag.slot]];
            if (p) {
                const cIdx = (st.trayColors[drag.slot] || 0) % 6;
                const col = T.pieceColors[cIdx];
                const tScale = this.reducedMotion ? 1 : Math.min(1, (now - drag.startMs) / 38);
                const ease = 1 - (1 - tScale) * (1 - tScale);
                const drawCell = cellSize * (0.72 + 0.28 * ease);
                const drawGap = gap * (0.72 + 0.28 * ease);
                const totalW = p.width * drawCell + (p.width - 1) * drawGap;
                const totalH = p.height * drawCell + (p.height - 1) * drawGap;
                const ox = drag.x - totalW * 0.5;
                const oy = drag.y - totalH * 0.5;
                const r = Math.max(4, drawCell * 0.16);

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
                        this.colorblind ? cIdx : -1,
                        0.1
                    );
                }
                this._tilt.rangeEnd = this.instanceCount;
            }
        }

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

        let foil = 0;
        let sweep = -0.4;
        if (!this.reducedMotion && this.foilStartMs > 0) {
            const prog = clamp((now - this.foilStartMs) / 360, 0, 1);
            foil = this.foilStrength * (1 - prog * 0.2);
            sweep = -0.4 + 1.5 * prog;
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
                    ctx.beginPath();
                    ctx.arc(x + w * 0.5, y + h * 0.5, w * 0.5 * extra, 0, Math.PI * 2);
                    ctx.strokeStyle = `rgba(${r},${g},${b},${(1 - extra) * a})`;
                    ctx.lineWidth = 6;
                    ctx.stroke();
                    continue;
                }
                if (kind === 5) {
                    ctx.save();
                    ctx.translate(x + w * 0.5, y + h * 0.5);
                    ctx.rotate(Math.PI / 4);
                    ctx.fillStyle = `rgba(${r},${g},${b},${a})`;
                    ctx.fillRect(-w * 0.35, -h * 0.35, w * 0.7, h * 0.7);
                    ctx.restore();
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
                        const lip = Math.max(1, Math.min(4, h * 0.1));
                        ctx.fillStyle = `rgba(0,0,0,${0.32 * a})`;
                        ctx.fillRect(x + 2, y + h - lip, Math.max(0, w - 4), lip);
                        ctx.fillStyle = `rgba(255,255,255,${0.24 * a})`;
                        ctx.fillRect(x + 2, y + 1, Math.max(0, w - 4), Math.max(2, h * 0.16));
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
        if (this.canvas && this.canvas.parentNode) {
            this.canvas.parentNode.removeChild(this.canvas);
        }
    }
}
