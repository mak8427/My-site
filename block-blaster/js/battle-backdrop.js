// Thematic Animated 16-Bit Battle Arena Backdrop + Ambient Particle FX Layer.
// Active during Campaign & Endless battles; cycles through 40 distinct Astra pixel-art arenas
// with per-level ambient particles (embers, spores, steam, starr sparkles, runes, confetti, lightning).
// Throttled to 24fps mobile / 30fps desktop and cleanly static under Reduced Motion.

function hexToRgb(hex, fallback = [255, 212, 108]) {
    if (typeof hex !== 'string') return fallback;
    const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
    if (!m) return fallback;
    const n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const FX_PRESETS = Object.freeze({
    torch:     { count: 22, vy: [-26, -10], vx: [-7, 7],   size: [2, 4], shape: 'spark',   colors: ['#ffd36d', '#ff8c38', '#fff4c2'] },
    embers:    { count: 28, vy: [-38, -14], vx: [-10, 10], size: [2, 4], shape: 'spark',   colors: ['#ff9f43', '#ff5252', '#ffe066'] },
    lava:      { count: 30, vy: [-42, -16], vx: [-12, 12], size: [2, 5], shape: 'spark',   colors: ['#ff6b2b', '#ff3838', '#ffd32a'] },
    spores:    { count: 24, vy: [-16, -5],  vx: [-12, 12], size: [2, 5], shape: 'orb',     colors: ['#4ade80', '#c084fc', '#a7f3d0'] },
    steam:     { count: 18, vy: [-24, -10], vx: [-5, 9],   size: [5, 11],shape: 'puff',    colors: ['#dbeafe', '#cbd5e1', '#fef3c7'] },
    gears:     { count: 22, vy: [-20, -8],  vx: [-8, 8],   size: [2, 4], shape: 'spark',   colors: ['#f59e0b', '#38bdf8', '#fde68a'] },
    chips:     { count: 24, vy: [10, 26],   vx: [-8, 8],   size: [3, 5], shape: 'diamond', colors: ['#ffd46c', '#2ec46a', '#ff5f55'] },
    starr:     { count: 26, vy: [-14, 14],  vx: [-14, 14], size: [3, 6], shape: 'star',    colors: ['#ffd46c', '#38bdf8', '#f472b6', '#ffffff'] },
    runes:     { count: 24, vy: [-22, -7],  vx: [-6, 6],   size: [3, 5], shape: 'diamond', colors: ['#38f8ff', '#60a5fa', '#e0f2fe'] },
    void:      { count: 28, vy: [-28, -9],  vx: [-10, 10], size: [2, 5], shape: 'diamond', colors: ['#38f8ff', '#a855f7', '#818cf8'] },
    confetti:  { count: 30, vy: [14, 34],   vx: [-18, 18], size: [3, 5], shape: 'rect',    colors: ['#f472b6', '#facc15', '#38bdf8', '#4ade80', '#c084fc'] },
    lightning: { count: 26, vy: [-8, 8],    vx: [48, 110], size: [2, 4], shape: 'streak',  colors: ['#38f8ff', '#ff4fa3', '#fff59d'] },
});

export class BattleBackdrop {
    constructor(layerEl, opts = {}) {
        this.layerEl = layerEl;
        this.imgEl = layerEl?.querySelector('.bb-battle-bg-img') || null;
        this.canvas = layerEl?.querySelector('.bb-battle-fx-canvas') || null;
        this.ctx = this.canvas ? this.canvas.getContext('2d') : null;
        this.reducedMotion = !!opts.reducedMotion;
        this.active = false;
        this.spec = null;
        this.particles = [];
        this.surgeAlpha = 0;
        this.surgeRgb = [255, 212, 108];
        this._rafId = 0;
        this._lastMs = 0;
        this._lastDrawMs = 0;
        this._isMobile = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches;
        this._minFrameMs = this._isMobile ? 42 : 33;
        this._w = 390;
        this._h = 844;
        this._boundFrame = (now) => this._onFrame(now);
        this._boundResize = () => this.resize();
        this._boundVis = () => {
            if (document.hidden) this._stop();
            else if (this.active && !this.reducedMotion) this._start();
        };
        if (typeof window !== 'undefined') {
            window.addEventListener('resize', this._boundResize);
            document.addEventListener('visibilitychange', this._boundVis);
        }
    }

    setReducedMotion(flag) {
        this.reducedMotion = !!flag;
        if (this.reducedMotion) {
            this._stop();
            this._drawStatic();
        } else if (this.active) {
            this._start();
        }
    }

    show(spec) {
        if (!this.layerEl) return;
        this.spec = spec || null;
        this.active = !!spec;
        this.layerEl.hidden = !this.active;
        document.documentElement.classList.toggle('has-battle-bg', this.active);
        if (!this.active) {
            this._stop();
            return;
        }
        if (this.imgEl && spec.url) {
            this.imgEl.style.backgroundImage = `url('${spec.url}')`;
        }
        if (spec.accent) {
            this.layerEl.style.setProperty('--battle-accent', spec.accent);
        }
        this.resize();
        this._seedParticles();
        if (this.reducedMotion) {
            this._stop();
            this._drawStatic();
        } else {
            this._start();
        }
    }

    hide() {
        this.active = false;
        this.spec = null;
        if (this.layerEl) this.layerEl.hidden = true;
        document.documentElement.classList.remove('has-battle-bg');
        this._stop();
    }

    pulseClear(lines = 1, accentHex = null) {
        if (!this.active || this.reducedMotion) return;
        this.surgeAlpha = Math.min(0.45, 0.16 + lines * 0.09);
        this.surgeRgb = hexToRgb(accentHex || this.spec?.fxColor || this.spec?.accent || '#ffd46c');
        // Kick extra burst motes upward on big clears
        const preset = FX_PRESETS[this.spec?.fxKind] || FX_PRESETS.embers;
        for (let i = 0; i < Math.min(10, lines * 4); i++) {
            this.particles.push(this._makeParticle(preset, true));
        }
        if (this.particles.length > 52) {
            this.particles.splice(0, this.particles.length - 52);
        }
    }

    resize() {
        if (!this.canvas || !this.active) return;
        const w = Math.max(240, window.innerWidth || 390);
        const h = Math.max(360, window.innerHeight || 844);
        // Low-res crisp pixel canvas (half res) for silky 0-jank performance + 16-bit feel!
        const scale = 0.5;
        this._w = Math.round(w * scale);
        this._h = Math.round(h * scale);
        this.canvas.width = this._w;
        this.canvas.height = this._h;
    }

    _makeParticle(preset, burst = false) {
        const rand = (a, b) => a + Math.random() * (b - a);
        const col = preset.colors[Math.floor(Math.random() * preset.colors.length)];
        return {
            x: Math.random() * this._w,
            y: burst ? this._h * (0.4 + Math.random() * 0.45) : Math.random() * this._h,
            vx: rand(preset.vx[0], preset.vx[1]) * (burst ? 1.8 : 1),
            vy: rand(preset.vy[0], preset.vy[1]) * (burst ? 1.8 : 1),
            size: Math.max(1.5, rand(preset.size[0], preset.size[1]) * 0.55),
            phase: Math.random() * Math.PI * 2,
            alpha: 0.45 + Math.random() * 0.5,
            col,
            shape: preset.shape,
            burst,
            life: burst ? 1.0 : 99,
        };
    }

    _seedParticles() {
        const preset = FX_PRESETS[this.spec?.fxKind] || FX_PRESETS.embers;
        const count = this._isMobile ? Math.round(preset.count * 0.72) : preset.count;
        this.particles = Array.from({ length: count }, () => this._makeParticle(preset, false));
    }

    _start() {
        if (this._rafId || !this.active || this.reducedMotion || document.hidden) return;
        this._lastMs = performance.now();
        this._lastDrawMs = 0;
        this._rafId = requestAnimationFrame(this._boundFrame);
    }

    _stop() {
        if (this._rafId) {
            cancelAnimationFrame(this._rafId);
            this._rafId = 0;
        }
    }

    _drawStatic() {
        if (!this.ctx) return;
        this.ctx.clearRect(0, 0, this._w, this._h);
    }

    _onFrame(now) {
        this._rafId = 0;
        if (!this.active || this.reducedMotion || document.hidden) return;
        if (now - this._lastDrawMs < this._minFrameMs) {
            this._rafId = requestAnimationFrame(this._boundFrame);
            return;
        }
        const dt = Math.min(0.08, Math.max(0.01, (now - this._lastMs) / 1000));
        this._lastMs = now;
        this._lastDrawMs = now;

        const ctx = this.ctx;
        if (ctx) {
            ctx.clearRect(0, 0, this._w, this._h);
            ctx.imageSmoothingEnabled = false;

            if (this.surgeAlpha > 0.005) {
                const [r, g, b] = this.surgeRgb;
                ctx.fillStyle = `rgba(${r},${g},${b},${this.surgeAlpha.toFixed(3)})`;
                ctx.fillRect(0, 0, this._w, this._h);
                this.surgeAlpha = Math.max(0, this.surgeAlpha - dt * 1.45);
            }

            const w = this._w;
            const h = this._h;
            for (let i = this.particles.length - 1; i >= 0; i--) {
                const p = this.particles[i];
                p.phase += dt * 3.2;
                p.x += (p.vx + Math.sin(p.phase) * 4) * dt;
                p.y += p.vy * dt;
                if (p.burst) {
                    p.life -= dt * 1.4;
                    if (p.life <= 0) {
                        this.particles.splice(i, 1);
                        continue;
                    }
                } else {
                    if (p.y < -10) { p.y = h + 8; p.x = Math.random() * w; }
                    if (p.y > h + 10) { p.y = -8; p.x = Math.random() * w; }
                    if (p.x < -12) p.x = w + 10;
                    if (p.x > w + 12) p.x = -10;
                }

                const flicker = 0.6 + 0.4 * Math.sin(p.phase * 1.7);
                const a = Math.min(1, p.alpha * flicker * (p.burst ? p.life : 1));
                ctx.globalAlpha = a;
                ctx.fillStyle = p.col;
                const px = Math.round(p.x);
                const py = Math.round(p.y);
                const sz = Math.max(1, Math.round(p.size));

                if (p.shape === 'streak') {
                    ctx.fillRect(px, py, sz * 6, Math.max(1, Math.round(sz * 0.55)));
                } else if (p.shape === 'star') {
                    ctx.fillRect(px - sz, py, sz * 2 + 1, 1);
                    ctx.fillRect(px, py - sz, 1, sz * 2 + 1);
                    ctx.fillRect(px, py, 1, 1);
                } else if (p.shape === 'diamond') {
                    ctx.fillRect(px, py - sz, 1, sz * 2 + 1);
                    ctx.fillRect(px - sz, py, sz * 2 + 1, 1);
                    ctx.fillRect(px - Math.max(1, sz - 1), py - Math.max(1, sz - 1), Math.max(2, sz * 2 - 1), Math.max(2, sz * 2 - 1));
                } else if (p.shape === 'puff') {
                    ctx.globalAlpha = a * 0.22;
                    ctx.fillRect(px, py, sz * 2, sz * 2);
                } else if (p.shape === 'rect') {
                    ctx.fillRect(px, py, sz + 1, Math.max(1, sz - 1));
                } else {
                    ctx.fillRect(px, py, sz, sz);
                }
            }
            ctx.globalAlpha = 1;
        }

        this._rafId = requestAnimationFrame(this._boundFrame);
    }

    destroy() {
        this._stop();
        if (typeof window !== 'undefined') {
            window.removeEventListener('resize', this._boundResize);
            document.removeEventListener('visibilitychange', this._boundVis);
        }
    }
}
