// Dedicated low-resolution WebGL2 liquid-swirl felt backdrop (Astra Pass 0 spec).
// Runs independently of the demand-driven gameplay renderer, throttled to 30fps desktop / 20fps mobile,
// smoothly heats from deep emerald -> bronze -> oxblood/gold with streak, and freezes cleanly under Reduced Motion.

import { FELT_HEAT_PALETTES } from './themes.js';

const VERT_SRC = `#version 300 es
precision highp float;
void main() {
    vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
    gl_Position = vec4(p, 0.0, 1.0);
}
`;

const FRAG_SRC = `#version 300 es
precision highp float;

uniform vec2 res;
uniform float t;
uniform float pxSize;
uniform vec3 lo, mid, hi;

out vec4 frag;

// Pure-integer 4x4 Bayer ordered dithering threshold in (0, 1)
float bayer4x4(ivec2 c) {
    int x = c.x & 3;
    int y = c.y & 3;
    int m = (((x ^ y) & 1) << 3)
          | ((y & 1) << 2)
          | ((((x ^ y) >> 1) & 1) << 1)
          | ((y >> 1) & 1);
    return (float(m) + 0.5) / 16.0;
}

void main() {
    float ps = max(1.0, pxSize);
    vec2 cell = floor(gl_FragCoord.xy / ps);
    vec2 qFrag = (cell + 0.5) * ps;

    vec2 p = (qFrag - 0.5 * res) / min(res.x, res.y);
    p -= vec2(0.16 * cos(0.61 * t), 0.11 * sin(0.49 * t));

    float a = 3.1 / (1.0 + 5.0 * dot(p, p)) + 0.23 * sin(0.7 * t);
    vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * p;

    q += 0.14 * sin(4.2 * q.yx + vec2(0.72, -0.55) * t + vec2(0.0, 1.7));
    q += 0.055 * sin(8.3 * q.yx - vec2(0.43, 0.62) * t);

    float z = 0.5
        + 0.31 * sin(6.6 * q.x + 3.1 * q.y + t)
        + 0.15 * cos(9.0 * q.y - 2.4 * q.x - 0.68 * t);
    z = clamp(z, 0.0, 1.0);

    // 4x4 Bayer ordered dithering across discrete 16-bit tonal steps
    float bayer = bayer4x4(ivec2(cell));
    float bands = 5.0;
    float dz = clamp(floor(z * bands + bayer) / bands, 0.0, 1.0);

    vec3 c = mix(lo, mid, smoothstep(0.06, 0.56, dz));
    c = mix(c, hi, smoothstep(0.58, 0.96, dz));

    // Warm candlelit tabletop center lift + dithered outer edge vignette
    vec2 uvNorm = (qFrag / res) * 2.0 - 1.0;
    float dist = length(uvNorm * vec2(0.92, 1.0));
    float candleRim = (1.0 - smoothstep(0.18, 0.95, dist)) * 0.075;
    c += vec3(0.22, 0.15, 0.05) * candleRim;

    float vig = 1.0 - smoothstep(0.40, 1.28, dist);
    float vigDither = clamp(floor(vig * 5.0 + bayer) / 5.0, 0.0, 1.0);
    vec3 tableEdge = vec3(0.027, 0.043, 0.051);
    c = mix(tableEdge, c, mix(0.28, 1.0, vigDither));

    frag = vec4(clamp(c, 0.0, 1.0), 1.0);
}
`;

function smoothstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
}

function lerp3(a, b, t, out) {
    out[0] = a[0] + (b[0] - a[0]) * t;
    out[1] = a[1] + (b[1] - a[1]) * t;
    out[2] = a[2] + (b[2] - a[2]) * t;
}

export class FeltBackdrop {
    constructor(canvas, opts = {}) {
        this.canvas = canvas;
        this.active = opts.theme === 'balatro';
        this.reducedMotion = !!opts.reducedMotion;
        this.suspended = false;
        this.targetStreak = 0;
        this.displayStreak = 0;
        this.phase = this.reducedMotion ? 2.35 : 0.85;

        this.gl = null;
        this.program = null;
        this.vao = null;
        this._rafId = 0;
        this._lastMs = 0;
        this._lastDrawMs = 0;
        this._isMobile = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
        this._minFrameMs = this._isMobile ? 50 : 33.3; // 20fps mobile, 30fps desktop

        this._lo = [...FELT_HEAT_PALETTES.cool.lo];
        this._mid = [...FELT_HEAT_PALETTES.cool.mid];
        this._hi = [...FELT_HEAT_PALETTES.cool.hi];
        this._tmp = [0, 0, 0];

        this._boundFrame = (now) => this._onFrame(now);
        this._boundResize = () => this.resize();
        this._boundVis = () => {
            if (document.hidden) this._stop();
            else this._syncLoop();
        };
        this._boundContextLost = (e) => {
            e.preventDefault();
            this._stop();
        };
        this._boundContextRestored = () => {
            if (this._setupGL()) {
                this.resize();
                this.canvas.hidden = !this.active;
                if (this.active) {
                    this._draw();
                    this._syncLoop();
                }
            } else {
                this.gl = null;
                this.program = null;
                this.vao = null;
                if (this.canvas) this.canvas.hidden = true;
            }
        };
        this._listenersBound = false;

        this._init();
    }

    _setupGL() {
        if (!this.canvas) return false;
        const gl = this.gl || this.canvas.getContext('webgl2', {
            alpha: false,
            antialias: false,
            depth: false,
            powerPreference: 'low-power',
            preserveDrawingBuffer: false,
        });
        if (!gl) return false;
        const vs = this._compile(gl, gl.VERTEX_SHADER, VERT_SRC);
        const fs = this._compile(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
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
        this.gl = gl;
        this.program = prog;
        this.vao = gl.createVertexArray();
        this.uRes = gl.getUniformLocation(prog, 'res');
        this.uT = gl.getUniformLocation(prog, 't');
        this.uPxSize = gl.getUniformLocation(prog, 'pxSize');
        this.uLo = gl.getUniformLocation(prog, 'lo');
        this.uMid = gl.getUniformLocation(prog, 'mid');
        this.uHi = gl.getUniformLocation(prog, 'hi');
        return true;
    }

    _init() {
        if (!this.canvas) return;
        if (!this._setupGL()) {
            this.canvas.hidden = true;
            return;
        }
        if (!this._listenersBound) {
            this._listenersBound = true;
            this.canvas.addEventListener('webglcontextlost', this._boundContextLost);
            this.canvas.addEventListener('webglcontextrestored', this._boundContextRestored);
            window.addEventListener('resize', this._boundResize, { passive: true });
            document.addEventListener('visibilitychange', this._boundVis);
        }

        this.resize();
        this.canvas.hidden = !this.active;
        if (this.active) {
            this._draw();
            this._syncLoop();
        }
    }

    _compile(gl, type, src) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
            gl.deleteShader(s);
            return null;
        }
        return s;
    }

    resize() {
        if (!this.gl || !this.canvas) return;
        const vw = Math.max(1, window.innerWidth || 1280);
        const vh = Math.max(1, window.innerHeight || 720);
        const scale = Math.min(0.55, 960 / Math.max(vw, vh));
        this.canvas.width = Math.max(64, Math.round(vw * scale));
        this.canvas.height = Math.max(64, Math.round(vh * scale));
        if (this.active) this._draw();
    }

    setOptions({ theme, reducedMotion }) {
        if (typeof theme === 'string') {
            this.active = theme === 'balatro';
            if (this.canvas) this.canvas.hidden = !this.active || !this.gl;
        }
        if (typeof reducedMotion === 'boolean') {
            this.reducedMotion = reducedMotion;
        }
        if (!this.active || !this.gl) {
            this._stop();
            return;
        }
        if (this.reducedMotion) {
            this._stop();
            this.displayStreak = this.targetStreak;
            this._draw();
            return;
        }
        this._draw();
        this._syncLoop();
    }

    setStreak(streak) {
        this.targetStreak = Math.max(0, Number(streak) || 0);
        if (this.active && this.reducedMotion) {
            this.displayStreak = this.targetStreak;
            this._draw();
        }
    }

    // Pause background WebGL2 draws during active piece drags so 100% of GPU bandwidth serves drag frames!
    setSuspended(suspended) {
        this.suspended = !!suspended;
        if (this.suspended) this._stop();
        else this._syncLoop();
    }

    _stop() {
        if (this._rafId) {
            cancelAnimationFrame(this._rafId);
            this._rafId = 0;
        }
    }

    _syncLoop() {
        if (!this.gl || this.gl.isContextLost() || !this.active || this.reducedMotion || this.suspended || document.hidden) {
            this._stop();
            return;
        }
        if (!this._rafId) {
            this._lastMs = performance.now();
            this._lastDrawMs = 0;
            this._rafId = requestAnimationFrame(this._boundFrame);
        }
    }

    _onFrame(now) {
        this._rafId = 0;
        if (!this.gl || this.gl.isContextLost() || !this.active || this.reducedMotion || this.suspended || document.hidden) return;
        const rawDt = (now - (this._lastMs || now)) * 0.001;
        this._lastMs = now;
        const dt = Math.min(0.05, Math.max(0, rawDt));

        // Ease streak heat over ~800ms
        const k = 1 - Math.exp(-dt / 0.28);
        this.displayStreak += (this.targetStreak - this.displayStreak) * k;
        const heat = Math.min(this.displayStreak / 8, 1);
        this.phase += dt * (0.075 + 0.045 * heat);

        if (now - this._lastDrawMs >= this._minFrameMs) {
            this._lastDrawMs = now;
            this._draw();
        }
        this._rafId = requestAnimationFrame(this._boundFrame);
    }

    _computeColors() {
        const w1 = smoothstep(0, 4, this.displayStreak);
        const w2 = smoothstep(4, 8, this.displayStreak);
        const { cool, warm, hot } = FELT_HEAT_PALETTES;

        lerp3(cool.lo, warm.lo, w1, this._tmp);
        lerp3(this._tmp, hot.lo, w2, this._lo);

        lerp3(cool.mid, warm.mid, w1, this._tmp);
        lerp3(this._tmp, hot.mid, w2, this._mid);

        lerp3(cool.hi, warm.hi, w1, this._tmp);
        lerp3(this._tmp, hot.hi, w2, this._hi);
    }

    _draw() {
        if (!this.gl || this.gl.isContextLost()) return;
        const gl = this.gl;
        this._computeColors();
        gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        gl.useProgram(this.program);
        gl.uniform2f(this.uRes, this.canvas.width, this.canvas.height);
        gl.uniform1f(this.uT, this.phase);
        gl.uniform1f(this.uPxSize, Math.max(2.5, Math.round(this.canvas.width / 260)));
        gl.uniform3fv(this.uLo, this._lo);
        gl.uniform3fv(this.uMid, this._mid);
        gl.uniform3fv(this.uHi, this._hi);
        gl.bindVertexArray(this.vao);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        gl.bindVertexArray(null);
    }

    destroy() {
        this._stop();
        if (this._listenersBound) {
            this._listenersBound = false;
            this.canvas?.removeEventListener('webglcontextlost', this._boundContextLost);
            this.canvas?.removeEventListener('webglcontextrestored', this._boundContextRestored);
            window.removeEventListener('resize', this._boundResize);
            document.removeEventListener('visibilitychange', this._boundVis);
        }
        if (this.gl && !this.gl.isContextLost()) {
            if (this.vao) this.gl.deleteVertexArray(this.vao);
            if (this.program) this.gl.deleteProgram(this.program);
        }
        this.gl = null;
        this.program = null;
        this.vao = null;
    }
}
