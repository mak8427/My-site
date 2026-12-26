// Procedural WebAudio tactile poker-chip, card-flick, and ascending tally synth (Astra Arcade Felt spec).
// Zero audio files; reusable 80ms noise buffer; shared 0.72 master gain; AudioContext.currentTime scheduling.

const PENTATONIC_HZ = [
    261.63, // C4
    293.66, // D4
    329.63, // E4
    392.00, // G4
    440.00, // A4
    523.25, // C5
    587.33, // D5
    659.25, // E5
    783.99, // G5
    880.00, // A5
    1046.50, // C6
];

export class SoundEngine {
    constructor() {
        this.ctx = null;
        this.master = null;
        this.noiseBuf = null;
        this.activeClearGains = [];
        this.soundEnabled = true;
        this.hapticsEnabled = true;
    }

    setOptions({ sound, haptics }) {
        if (typeof sound === 'boolean') this.soundEnabled = sound;
        if (typeof haptics === 'boolean') this.hapticsEnabled = haptics;
    }

    _ensureCtx() {
        if (!this.soundEnabled) return null;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        if (!this.ctx) {
            try {
                const ctx = new AudioCtx();
                const master = ctx.createGain();
                master.gain.value = 0.72;
                master.connect(ctx.destination);
                // Reusable 80ms mono white-noise buffer
                const len = Math.max(1, Math.floor(ctx.sampleRate * 0.08));
                const buf = ctx.createBuffer(1, len, ctx.sampleRate);
                const ch = buf.getChannelData(0);
                for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
                this.ctx = ctx;
                this.master = master;
                this.noiseBuf = buf;
            } catch {
                return null;
            }
        }
        if (this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
        }
        return this.ctx;
    }

    _vibrate(pattern) {
        if (!this.hapticsEnabled) return;
        try {
            if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                navigator.vibrate(pattern);
            }
        } catch {}
    }

    _scheduleClack(ctx, dest, now, scale = 1.0) {
        // Triangle body 190->115Hz over 60ms
        const body = ctx.createOscillator();
        const bg = ctx.createGain();
        body.type = 'triangle';
        body.frequency.setValueAtTime(190, now);
        body.frequency.exponentialRampToValueAtTime(115, now + 0.06);
        bg.gain.setValueAtTime(0.0001, now);
        bg.gain.linearRampToValueAtTime(0.14 * scale, now + 0.004);
        bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.064);
        body.connect(bg).connect(dest);
        body.start(now);
        body.stop(now + 0.068);

        // Primary chip contact 1450->680Hz over 22ms
        const click = ctx.createOscillator();
        const cg = ctx.createGain();
        click.type = 'sine';
        click.frequency.setValueAtTime(1450, now);
        click.frequency.exponentialRampToValueAtTime(680, now + 0.022);
        cg.gain.setValueAtTime(0.055 * scale, now);
        cg.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);
        click.connect(cg).connect(dest);
        click.start(now);
        click.stop(now + 0.026);

        // Secondary crisp chip contact at +13ms (2100Hz, 16ms)
        const c2 = ctx.createOscillator();
        const c2g = ctx.createGain();
        c2.type = 'sine';
        c2.frequency.setValueAtTime(2100, now + 0.013);
        c2g.gain.setValueAtTime(0.026 * scale, now + 0.013);
        c2g.gain.exponentialRampToValueAtTime(0.0001, now + 0.029);
        c2.connect(c2g).connect(dest);
        c2.start(now + 0.013);
        c2.stop(now + 0.032);
    }

    playPickup() {
        const ctx = this._ensureCtx();
        this._vibrate(6);
        if (!ctx) return;
        const now = ctx.currentTime;

        // 32ms bandpass noise card-flick (2600 -> 5200 Hz, Q 0.9)
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const filt = ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.Q.value = 0.9;
        filt.frequency.setValueAtTime(2600, now);
        filt.frequency.exponentialRampToValueAtTime(5200, now + 0.032);
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.0001, now);
        ng.gain.linearRampToValueAtTime(0.055, now + 0.003);
        ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
        src.connect(filt).connect(ng).connect(this.master);
        src.start(now);
        src.stop(now + 0.036);

        // Layered rising triangle 230->390Hz over 46ms
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(230, now);
        osc.frequency.exponentialRampToValueAtTime(390, now + 0.046);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.065, now + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);
        osc.connect(g).connect(this.master);
        osc.start(now);
        osc.stop(now + 0.052);
    }

    playCancel() {
        const ctx = this._ensureCtx();
        if (!ctx) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.05);
        g.gain.setValueAtTime(0.045, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
        osc.connect(g).connect(this.master);
        osc.start(now);
        osc.stop(now + 0.06);
    }

    playPlace() {
        const ctx = this._ensureCtx();
        this._vibrate(10);
        if (!ctx) return;
        this._scheduleClack(ctx, this.master, ctx.currentTime, 1.0);
    }

    playClear(lines, streak, allClear) {
        const ctx = this._ensureCtx();
        this._vibrate(allClear ? [18, 35, 32] : lines >= 2 ? [14, 24, 18] : 16);
        if (!ctx) return;
        const now = ctx.currentTime;

        // Limit overlapping clear sequences to 2; fade older voice over 12ms
        while (this.activeClearGains.length >= 2) {
            const old = this.activeClearGains.shift();
            try {
                old.gain.cancelScheduledValues(now);
                old.gain.setValueAtTime(old.gain.value, now);
                old.gain.linearRampToValueAtTime(0.0001, now + 0.012);
            } catch {}
        }
        const seqGain = ctx.createGain();
        seqGain.gain.setValueAtTime(1.0, now);
        seqGain.connect(this.master);
        this.activeClearGains.push(seqGain);

        // Short reduced-volume placement clack inside clear (no second haptic pulse)
        this._scheduleClack(ctx, seqGain, now, 0.55);

        let tickCount = 3;
        let tickStep = 0.042;
        if (allClear) {
            tickCount = 9;
            tickStep = 0.025;
        } else if (lines >= 3) {
            tickCount = 7;
            tickStep = 0.029;
        } else if (lines === 2) {
            tickCount = 5;
            tickStep = 0.036;
        }

        const baseIdx = Math.min(5, Math.max(0, streak - 1));
        const baseFreq = PENTATONIC_HZ[baseIdx];

        // Ascending tally ticks
        for (let k = 0; k < tickCount; k++) {
            const t = now + 0.022 + k * tickStep;
            const hz = Math.min(1850, baseFreq * (1.12246 ** k));
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(hz, t);
            const dur = 0.034 + (k / tickCount) * 0.014;
            g.gain.setValueAtTime(0.0001, t);
            g.gain.linearRampToValueAtTime(0.095, t + 0.0015);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            osc.connect(g).connect(seqGain);
            osc.start(t);
            osc.stop(t + dur + 0.005);
        }

        // Finishing chime 20ms after final tick
        const chimeStart = now + 0.022 + (tickCount - 1) * tickStep + 0.02;
        const playVoice = (freq, delay, dur, vol, type = 'triangle') => {
            const t = chimeStart + delay;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, t);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.linearRampToValueAtTime(vol, t + 0.006);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            osc.connect(g).connect(seqGain);
            osc.start(t);
            osc.stop(t + dur + 0.01);
        };

        const root = PENTATONIC_HZ[Math.min(PENTATONIC_HZ.length - 1, Math.max(0, streak - 1))];
        if (allClear) {
            playVoice(523.25, 0, 0.42, 0.14, 'triangle');
            playVoice(783.99, 0.065, 0.48, 0.13, 'triangle');
            playVoice(1174.66, 0.13, 0.56, 0.12, 'sine');
            if (streak >= 6) playVoice(261.63, 0, 0.46, 0.08, 'sine');
        } else if (lines >= 3) {
            playVoice(root, 0, 0.28, 0.13, 'triangle');
            playVoice(root * 1.25, 0.035, 0.30, 0.11, 'triangle');
            playVoice(root * 1.5, 0.07, 0.34, 0.11, 'sine');
            if (streak >= 6) playVoice(root * 0.5, 0, 0.32, 0.08, 'sine');
        } else if (lines === 2) {
            playVoice(root, 0, 0.25, 0.13, 'triangle');
            playVoice(root * 1.5, 0.04, 0.28, 0.11, 'triangle');
            if (streak >= 6) playVoice(root * 0.5, 0, 0.28, 0.075, 'sine');
        } else if (streak >= 6) {
            playVoice(root * 0.5, 0, 0.22, 0.07, 'sine');
        }
    }

    playStreakLost() {
        const ctx = this._ensureCtx();
        if (!ctx) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(290, now);
        osc.frequency.exponentialRampToValueAtTime(175, now + 0.15);
        g.gain.setValueAtTime(0.055, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.155);
        osc.connect(g).connect(this.master);
        osc.start(now);
        osc.stop(now + 0.165);
    }

    playCountdown(go = false) {
        const ctx = this._ensureCtx();
        if (!ctx) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(go ? 659.25 : 440, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(go ? 0.14 : 0.09, now + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, now + (go ? 0.24 : 0.12));
        osc.connect(g).connect(this.master);
        osc.start(now);
        osc.stop(now + 0.26);
    }

    playReset() {
        const ctx = this._ensureCtx();
        this._vibrate([20, 40, 20]);
        if (!ctx) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.22);
        g.gain.setValueAtTime(0.05, now);
        g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
        osc.connect(g).connect(this.master);
        osc.start(now);
        osc.stop(now + 0.25);
    }

    playObjective() {
        const ctx = this._ensureCtx();
        this._vibrate([10, 20, 14]);
        if (!ctx) return;
        const now = ctx.currentTime;
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
            const t = now + idx * 0.055;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(freq, t);
            g.gain.setValueAtTime(0.0001, t);
            g.gain.linearRampToValueAtTime(0.11, t + 0.006);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
            osc.connect(g).connect(this.master);
            osc.start(t);
            osc.stop(t + 0.25);
        });
    }
}
