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
        this._suspendedQueued = 0;
    }

    setOptions({ sound, haptics }) {
        if (typeof sound === 'boolean') {
            this.soundEnabled = sound;
            if (this.ctx && this.master && this.ctx.state !== 'closed') {
                try {
                    const now = this.ctx.currentTime;
                    this.master.gain.cancelScheduledValues(now);
                    this.master.gain.setValueAtTime(Math.max(0.0001, this.master.gain.value || 0.0001), now);
                    this.master.gain.linearRampToValueAtTime(sound ? 0.72 : 0.0001, now + 0.015);
                } catch {}
            }
        }
        if (typeof haptics === 'boolean') this.hapticsEnabled = haptics;
    }

    _ensureCtx() {
        if (!this.soundEnabled) return null;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        if (this.ctx && this.ctx.state === 'closed') {
            this.ctx = null;
            this.master = null;
            this.noiseBuf = null;
            this.activeClearGains = [];
            this._suspendedQueued = 0;
        }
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
            // Allow first gesture-initiated sound on Safari while preventing background timers from stacking bursts at t=0
            if (this._suspendedQueued >= 1) return null;
            this._suspendedQueued++;
        } else {
            this._suspendedQueued = 0;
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
                old.gain.setValueAtTime(Math.max(0.0001, old.gain.value || 0.0001), now);
                old.gain.linearRampToValueAtTime(0.0001, now + 0.012);
                setTimeout(() => { try { old.disconnect(); } catch {} }, 40);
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

        const safeStreak = Number.isFinite(streak) ? streak : 1;
        const baseIdx = Math.min(5, Math.max(0, safeStreak - 1));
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

        const root = PENTATONIC_HZ[Math.min(PENTATONIC_HZ.length - 1, Math.max(0, safeStreak - 1))];
        if (allClear) {
            playVoice(523.25, 0, 0.42, 0.14, 'triangle');
            playVoice(783.99, 0.065, 0.48, 0.13, 'triangle');
            playVoice(1174.66, 0.13, 0.56, 0.12, 'sine');
            if (safeStreak >= 6) playVoice(261.63, 0, 0.46, 0.08, 'sine');
        } else if (lines >= 3) {
            playVoice(root, 0, 0.28, 0.13, 'triangle');
            playVoice(root * 1.25, 0.035, 0.30, 0.11, 'triangle');
            playVoice(root * 1.5, 0.07, 0.34, 0.11, 'sine');
            if (safeStreak >= 6) playVoice(root * 0.5, 0, 0.32, 0.08, 'sine');
        } else if (lines === 2) {
            playVoice(root, 0, 0.25, 0.13, 'triangle');
            playVoice(root * 1.5, 0.04, 0.28, 0.11, 'triangle');
            if (safeStreak >= 6) playVoice(root * 0.5, 0, 0.28, 0.075, 'sine');
        } else if (safeStreak >= 6) {
            playVoice(root * 0.5, 0, 0.22, 0.07, 'sine');
        }

        // Release GainNode once sequence tail completes
        const tailMs = Math.ceil(((chimeStart - now) + (allClear ? 0.72 : 0.45)) * 1000);
        setTimeout(() => {
            const idx = this.activeClearGains.indexOf(seqGain);
            if (idx >= 0) this.activeClearGains.splice(idx, 1);
            try { seqGain.disconnect(); } catch {}
        }, tailMs);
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

    _scheduleNoiseBurst(ctx, dest, startTime, dur, freqStart, freqEnd, q, gainPeak, filterType = 'bandpass') {
        if (!this.noiseBuf) return;
        const clampedDur = Math.max(0.008, Math.min(0.078, dur));
        const maxFreq = Math.max(2000, (ctx.sampleRate || 44100) * 0.48);
        const f0 = Math.max(40, Math.min(maxFreq, freqStart));
        const f1 = Math.max(40, Math.min(maxFreq, freqEnd));
        const safePeak = Math.max(0.001, gainPeak);
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const filt = ctx.createBiquadFilter();
        filt.type = filterType;
        filt.Q.value = q;
        filt.frequency.setValueAtTime(f0, startTime);
        if (f1 !== f0) {
            filt.frequency.exponentialRampToValueAtTime(f1, startTime + clampedDur);
        }
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.0001, startTime);
        ng.gain.linearRampToValueAtTime(safePeak, startTime + Math.min(0.004, clampedDur * 0.25));
        ng.gain.exponentialRampToValueAtTime(0.0001, startTime + clampedDur);
        src.connect(filt).connect(ng).connect(dest);
        src.start(startTime);
        src.stop(startTime + Math.min(0.08, clampedDur + 0.002));
    }

    _scheduleTone(ctx, dest, startTime, freqStart, freqEnd, dur, vol, type = 'triangle', attack = 0.005) {
        const safeDur = Math.max(0.008, dur);
        const safeAttack = Math.max(0.001, Math.min(attack, safeDur * 0.45));
        const maxFreq = Math.max(2000, (ctx.sampleRate || 44100) * 0.48);
        const f0 = Math.max(20, Math.min(maxFreq, freqStart));
        const f1 = Math.max(20, Math.min(maxFreq, freqEnd));
        const safeVol = Math.max(0.001, vol);
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(f0, startTime);
        if (f1 !== f0) {
            osc.frequency.exponentialRampToValueAtTime(f1, startTime + safeDur);
        }
        g.gain.setValueAtTime(0.0001, startTime);
        g.gain.linearRampToValueAtTime(safeVol, startTime + safeAttack);
        g.gain.exponentialRampToValueAtTime(0.0001, startTime + safeDur);
        osc.connect(g).connect(dest);
        osc.start(startTime);
        osc.stop(startTime + safeDur + 0.01);
    }

    playSkillCast(skillId) {
        const id = String(skillId || '').toLowerCase();
        const ctx = this._ensureCtx();

        if (id === 'detonate') {
            this._vibrate([16, 20, 24]);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Punchy sub-drop + filtered blast crack + brass hit
            this._scheduleTone(ctx, this.master, now, 175, 48, 0.18, 0.18, 'triangle', 0.004);
            this._scheduleTone(ctx, this.master, now, 92, 38, 0.20, 0.14, 'sine', 0.004);
            this._scheduleNoiseBurst(ctx, this.master, now, 0.075, 1100, 260, 0.85, 0.13);
            this._scheduleTone(ctx, this.master, now + 0.015, 392.0, 349.23, 0.14, 0.085, 'triangle');
            this._scheduleTone(ctx, this.master, now + 0.025, 587.33, 523.25, 0.16, 0.07, 'sine');
            return;
        }

        if (id === 'pivot') {
            this._vibrate(8);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Crisp poker-card flick + snappy upward twin chirp
            this._scheduleNoiseBurst(ctx, this.master, now, 0.034, 2400, 5600, 1.0, 0.068);
            this._scheduleTone(ctx, this.master, now, 523.25, 659.25, 0.055, 0.09, 'triangle', 0.003);
            this._scheduleTone(ctx, this.master, now + 0.032, 659.25, 880.0, 0.075, 0.085, 'sine', 0.003);
            return;
        }

        if (id === 'exchange') {
            this._vibrate([8, 18, 8]);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Double chip clack + brisk shuffle flick + swap chime
            this._scheduleClack(ctx, this.master, now, 0.58);
            this._scheduleNoiseBurst(ctx, this.master, now + 0.02, 0.042, 2200, 4800, 0.9, 0.06);
            this._scheduleClack(ctx, this.master, now + 0.055, 0.68);
            this._scheduleTone(ctx, this.master, now + 0.055, 440.0, 659.25, 0.11, 0.085, 'triangle', 0.004);
            return;
        }

        if (id === 'midas') {
            this._vibrate([10, 18, 12]);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Golden casino shimmer arpeggio + coin glint ping
            const notes = [783.99, 987.77, 1174.66, 1567.98];
            notes.forEach((hz, idx) => {
                const t = now + idx * 0.028;
                this._scheduleTone(ctx, this.master, t, hz, hz * 1.006, 0.20, 0.082 - idx * 0.008, idx % 2 === 0 ? 'triangle' : 'sine', 0.003);
            });
            this._scheduleTone(ctx, this.master, now + 0.01, 2637.02, 2400.0, 0.04, 0.04, 'sine', 0.002);
            return;
        }

        if (id === 'mortar') {
            this._vibrate([14, 18, 10]);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Solid tactile thud + chip lock-in + emerald fifth
            this._scheduleTone(ctx, this.master, now, 145, 68, 0.11, 0.15, 'triangle', 0.003);
            this._scheduleClack(ctx, this.master, now, 0.85);
            this._scheduleTone(ctx, this.master, now + 0.028, 523.25, 523.25, 0.16, 0.085, 'triangle');
            this._scheduleTone(ctx, this.master, now + 0.046, 783.99, 783.99, 0.18, 0.075, 'sine');
            return;
        }

        if (id === 'chisel') {
            this._vibrate([10, 14, 8]);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Crisp carved snap + metallic strike + crystalline ping
            this._scheduleNoiseBurst(ctx, this.master, now, 0.030, 3200, 6400, 1.3, 0.085, 'highpass');
            this._scheduleTone(ctx, this.master, now, 1850, 920, 0.048, 0.08, 'triangle', 0.002);
            this._scheduleTone(ctx, this.master, now + 0.018, 1046.5, 1046.5, 0.13, 0.085, 'sine', 0.003);
            return;
        }

        // Default arcane-casino snap + chime
        this._vibrate(10);
        if (!ctx) return;
        const now = ctx.currentTime;
        this._scheduleNoiseBurst(ctx, this.master, now, 0.032, 2500, 5000, 1.0, 0.06);
        this._scheduleTone(ctx, this.master, now, 523.25, 523.25, 0.12, 0.095, 'triangle', 0.004);
        this._scheduleTone(ctx, this.master, now + 0.04, 783.99, 783.99, 0.18, 0.085, 'sine', 0.004);
    }

    playRelicCrack() {
        const ctx = this._ensureCtx();
        this._vibrate([16, 22, 26]);
        if (!ctx) return;
        const now = ctx.currentTime;

        // Crystalline vault seal shatter burst
        this._scheduleNoiseBurst(ctx, this.master, now, 0.068, 4200, 1800, 1.4, 0.11);

        // Staggered sparkling crystal shards
        const shards = [
            { hz: 1760.0, delay: 0.0, dur: 0.15, vol: 0.075 },
            { hz: 2349.32, delay: 0.022, dur: 0.19, vol: 0.068 },
            { hz: 2093.0, delay: 0.048, dur: 0.22, vol: 0.065 },
            { hz: 2793.83, delay: 0.070, dur: 0.24, vol: 0.05 },
        ];
        for (const s of shards) {
            this._scheduleTone(ctx, this.master, now + s.delay, s.hz, s.hz * 0.985, s.dur, s.vol, 'sine', 0.002);
        }

        // Resonant brass vault seal release underneath
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.Q.value = 1.2;
        lp.frequency.setValueAtTime(1150, now);
        lp.frequency.exponentialRampToValueAtTime(340, now + 0.34);
        lp.connect(this.master);

        this._scheduleTone(ctx, lp, now, 196.0, 196.0, 0.34, 0.095, 'sawtooth', 0.008);
        this._scheduleTone(ctx, lp, now + 0.01, 293.66, 293.66, 0.32, 0.075, 'triangle', 0.008);
        this._scheduleTone(ctx, lp, now + 0.02, 392.0, 392.0, 0.30, 0.065, 'sawtooth', 0.008);
    }

    playCardFlip(rarity = 'normal') {
        const r = String(rarity || 'normal').toLowerCase();
        const ctx = this._ensureCtx();

        if (r === 'unique' || r === 'legendary' || r === 'foil') {
            this._vibrate([14, 24, 18, 28, 22]);
        } else if (r === 'rare') {
            this._vibrate([10, 18, 14]);
        } else if (r === 'magic') {
            this._vibrate(10);
        } else {
            this._vibrate(6);
        }
        if (!ctx) return;

        const now = ctx.currentTime;
        // Tactile poker-card flick shared by all rarities
        this._scheduleNoiseBurst(ctx, this.master, now, 0.035, 2400, 5400, 0.95, 0.068);
        this._scheduleTone(ctx, this.master, now, 310, 510, 0.042, 0.055, 'triangle', 0.003);

        if (r === 'normal') {
            this._scheduleTone(ctx, this.master, now + 0.018, 392.0, 392.0, 0.065, 0.055, 'sine', 0.004);
            return;
        }

        if (r === 'magic') {
            this._scheduleTone(ctx, this.master, now + 0.022, 523.25, 523.25, 0.14, 0.085, 'triangle', 0.004);
            this._scheduleTone(ctx, this.master, now + 0.058, 659.25, 659.25, 0.17, 0.08, 'sine', 0.004);
            return;
        }

        if (r === 'rare') {
            // Warm golden chord shimmer
            const notes = [440.0, 554.37, 659.25, 880.0];
            notes.forEach((hz, idx) => {
                const t = now + 0.024 + idx * 0.028;
                this._scheduleTone(ctx, this.master, t, hz, hz, 0.27, 0.09 - idx * 0.008, idx < 2 ? 'triangle' : 'sine', 0.005);
            });
            return;
        }

        // Triumphant foil arpeggio (unique)
        this._scheduleTone(ctx, this.master, now + 0.02, 261.63, 261.63, 0.44, 0.085, 'sine', 0.01);
        const arp = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
        arp.forEach((hz, idx) => {
            const t = now + 0.022 + idx * 0.036;
            const dur = 0.22 + idx * 0.038;
            this._scheduleTone(ctx, this.master, t, hz, hz, dur, 0.095 - idx * 0.007, idx % 2 === 0 ? 'triangle' : 'sine', 0.004);
        });
        this._scheduleTone(ctx, this.master, now + 0.22, 2093.0, 2093.0, 0.34, 0.048, 'sine', 0.008);
    }

    playCraftChip() {
        const ctx = this._ensureCtx();
        this._vibrate([8, 16, 12]);
        if (!ctx) return;
        const now = ctx.currentTime;

        // Metallic poker-chip spin chatter (3 crisp ascending taps)
        [1680, 1920, 2240].forEach((hz, idx) => {
            const t = now + idx * 0.026;
            this._scheduleTone(ctx, this.master, t, hz, hz * 0.72, 0.024, 0.052, 'sine', 0.002);
        });

        // Forge clink + tactile chip lock-in
        const clinkT = now + 0.082;
        this._scheduleNoiseBurst(ctx, this.master, clinkT, 0.028, 4500, 2800, 1.4, 0.075, 'highpass');
        this._scheduleTone(ctx, this.master, clinkT, 1318.51, 1318.51, 0.21, 0.09, 'triangle', 0.002);
        this._scheduleTone(ctx, this.master, clinkT, 2045.0, 2020.0, 0.19, 0.06, 'sine', 0.002);
        this._scheduleTone(ctx, this.master, clinkT, 220.0, 135.0, 0.085, 0.095, 'triangle', 0.003);
    }

    playPotClaim() {
        const ctx = this._ensureCtx();
        this._vibrate([12, 20, 14, 20, 18]);
        if (!ctx) return;
        const now = ctx.currentTime;

        // Bright gold coin cascade
        const coins = [987.77, 1174.66, 1318.51, 1567.98, 1975.53];
        coins.forEach((hz, idx) => {
            const t = now + idx * 0.038;
            this._scheduleTone(ctx, this.master, t, hz, hz * 1.008, 0.16 + idx * 0.02, 0.078, 'sine', 0.002);
            this._scheduleTone(ctx, this.master, t, hz * 2.0, hz * 1.85, 0.035, 0.03, 'triangle', 0.0015);
        });

        // Celebratory major triad resonance
        [523.25, 659.25, 783.99].forEach((hz, idx) => {
            this._scheduleTone(ctx, this.master, now + 0.04 + idx * 0.032, hz, hz, 0.30, 0.085, 'triangle', 0.006);
        });
    }

    playBossWarning() {
        const ctx = this._ensureCtx();
        this._vibrate([28, 55, 36]);
        if (!ctx) return;
        const now = ctx.currentTime;

        // Deep resonant brass double-pulse
        const scheduleBrassPulse = (start, dur, withOctave) => {
            const lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.Q.value = 1.6;
            lp.frequency.setValueAtTime(210, start);
            lp.frequency.exponentialRampToValueAtTime(720, start + dur * 0.35);
            lp.frequency.exponentialRampToValueAtTime(240, start + dur);
            lp.connect(this.master);

            this._scheduleTone(ctx, lp, start, 98.0, 96.5, dur, 0.095, 'sawtooth', 0.018);
            this._scheduleTone(ctx, lp, start, 98.9, 97.4, dur, 0.085, 'sawtooth', 0.018);
            this._scheduleTone(ctx, lp, start, 146.83, 145.0, dur * 0.92, 0.055, 'triangle', 0.015);
            if (withOctave) {
                this._scheduleTone(ctx, lp, start, 196.0, 194.0, dur * 0.95, 0.065, 'sawtooth', 0.016);
            }
        };

        scheduleBrassPulse(now, 0.21, false);
        scheduleBrassPulse(now + 0.24, 0.30, true);
    }

    playDrillMastery(tier = 'gold') {
        const raw = typeof tier === 'number' ? tier : String(tier || 'gold').toLowerCase();
        const level = (raw === 1 || raw === 'bronze') ? 1
            : (raw === 2 || raw === 'silver') ? 2
                : 3;

        const ctx = this._ensureCtx();
        if (level === 1) {
            this._vibrate([10, 20, 14]);
        } else if (level === 2) {
            this._vibrate([12, 22, 16, 22, 18]);
        } else {
            this._vibrate([14, 24, 16, 24, 28]);
        }
        if (!ctx) return;

        const now = ctx.currentTime;
        if (level === 1) {
            // Bronze: warm ascending 3-note triad
            [392.0, 493.88, 587.33].forEach((hz, idx) => {
                const t = now + idx * 0.065;
                this._scheduleTone(ctx, this.master, t, hz, hz, idx === 2 ? 0.28 : 0.16, 0.095, 'triangle', 0.005);
            });
            return;
        }

        if (level === 2) {
            // Silver: bright 4-note arpeggio + octave shimmer
            [440.0, 554.37, 659.25, 880.0].forEach((hz, idx) => {
                const t = now + idx * 0.058;
                this._scheduleTone(ctx, this.master, t, hz, hz, idx === 3 ? 0.34 : 0.18, 0.10 - idx * 0.006, idx === 3 ? 'sine' : 'triangle', 0.005);
            });
            this._scheduleTone(ctx, this.master, now + 0.174, 1318.51, 1318.51, 0.30, 0.055, 'sine', 0.008);
            return;
        }

        // Gold: triumphant 5-note fanfare + sustained chord
        const fanfare = [523.25, 659.25, 783.99, 1046.5, 1318.51];
        fanfare.forEach((hz, idx) => {
            const t = now + idx * 0.052;
            this._scheduleTone(ctx, this.master, t, hz, hz, idx === 4 ? 0.44 : 0.20, 0.105 - idx * 0.007, idx % 2 === 0 ? 'triangle' : 'sine', 0.004);
        });
        const chordT = now + 4 * 0.052;
        this._scheduleTone(ctx, this.master, chordT, 523.25, 523.25, 0.42, 0.08, 'triangle', 0.008);
        this._scheduleTone(ctx, this.master, chordT, 783.99, 783.99, 0.42, 0.075, 'triangle', 0.008);
        this._scheduleTone(ctx, this.master, chordT, 1046.5, 1046.5, 0.44, 0.07, 'sine', 0.008);
    }

    playFriendCue(cueId) {
        const id = String(cueId || '').toLowerCase();
        if (!id) return;

        // Cues that delegate to existing boss/pot sequences handle their own haptics & ctx
        if (id === 'titan_telegraph') {
            this.playBossWarning();
            return;
        }

        const ctx = this._ensureCtx();

        // --- ISA (The Velvet Cheat) ---
        if (id === 'isa_tell') {
            this._vibrate(6);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Two muted harp plucks (E5 -> G5)
            this._scheduleTone(ctx, this.master, now, 659.25, 659.25, 0.16, 0.06, 'triangle', 0.004);
            this._scheduleTone(ctx, this.master, now + 0.075, 783.99, 783.99, 0.18, 0.06, 'triangle', 0.004);
            return;
        }
        if (id === 'isa_trick') {
            this._vibrate([8, 16, 10]);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Quick card-riffle noise burst + sly descending glissando (880 -> 660 Hz)
            this._scheduleNoiseBurst(ctx, this.master, now, 0.042, 2600, 5600, 1.0, 0.07);
            this._scheduleNoiseBurst(ctx, this.master, now + 0.028, 0.036, 3000, 6000, 1.1, 0.055);
            this._scheduleTone(ctx, this.master, now + 0.02, 880.0, 660.0, 0.18, 0.09, 'sine', 0.005);
            return;
        }
        if (id === 'isa_caught') {
            // Brass "busted" stab + coin cascade via playPotClaim()
            if (ctx) {
                const now = ctx.currentTime;
                const lp = ctx.createBiquadFilter();
                lp.type = 'lowpass';
                lp.Q.value = 1.4;
                lp.frequency.setValueAtTime(1100, now);
                lp.frequency.exponentialRampToValueAtTime(340, now + 0.22);
                lp.connect(this.master);
                this._scheduleTone(ctx, lp, now, 196.0, 194.0, 0.20, 0.10, 'sawtooth', 0.006);
                this._scheduleTone(ctx, lp, now, 293.66, 291.0, 0.20, 0.085, 'sawtooth', 0.006);
            }
            this.playPotClaim();
            return;
        }

        // --- CAWA (The Grandmaster) ---
        if (id === 'fork_open') {
            this._vibrate([10, 18, 10]);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Two-voice chord: A minor (220/330) -> E (246.94/369.99)
            this._scheduleTone(ctx, this.master, now, 220.0, 220.0, 0.18, 0.085, 'triangle', 0.006);
            this._scheduleTone(ctx, this.master, now, 329.63, 329.63, 0.18, 0.075, 'triangle', 0.006);
            this._scheduleTone(ctx, this.master, now + 0.13, 246.94, 246.94, 0.24, 0.09, 'triangle', 0.006);
            this._scheduleTone(ctx, this.master, now + 0.13, 369.99, 369.99, 0.24, 0.08, 'triangle', 0.006);
            return;
        }
        if (id === 'zwischenzug') {
            this._vibrate([8, 28, 8, 28, 8]);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Ticking chess clock (~8 Hz for 0.5s)
            for (let i = 0; i < 4; i++) {
                const t = now + i * 0.125;
                this._scheduleNoiseBurst(ctx, this.master, t, 0.016, 2800 + (i % 2) * 700, 1400, 2.2, 0.08);
                this._scheduleTone(ctx, this.master, t, i % 2 === 0 ? 920 : 1140, 620, 0.025, 0.045, 'triangle', 0.002);
            }
            return;
        }
        if (id === 'fork_broken') {
            this._vibrate([12, 18, 18]);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Rising arpeggio C5-E5-G5-C6 + soft chime
            [523.25, 659.25, 783.99, 1046.5].forEach((hz, idx) => {
                this._scheduleTone(ctx, this.master, now + idx * 0.052, hz, hz, 0.24 + idx * 0.03, 0.095 - idx * 0.006, 'triangle', 0.004);
            });
            this._scheduleTone(ctx, this.master, now + 0.18, 1567.98, 1567.98, 0.34, 0.06, 'sine', 0.006);
            return;
        }
        if (id === 'checkmate') {
            this._vibrate([24, 42, 34]);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Low piano-like thud (sine 82.41 Hz, 1.2s decay + warm harmonics)
            this._scheduleTone(ctx, this.master, now, 82.41, 81.5, 1.15, 0.15, 'sine', 0.006);
            this._scheduleTone(ctx, this.master, now, 164.81, 163.0, 0.65, 0.065, 'triangle', 0.005);
            this._scheduleTone(ctx, this.master, now, 246.94, 244.0, 0.38, 0.04, 'sine', 0.004);
            return;
        }

        // --- ARI (The Clockwork Engineer) ---
        if (id === 'relay_laser') {
            this._vibrate([10, 14, 10]);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Zap (square 1760 -> 440 Hz, 0.12s) + rivet ticks (20ms)
            const lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.frequency.setValueAtTime(3600, now);
            lp.frequency.exponentialRampToValueAtTime(900, now + 0.13);
            lp.connect(this.master);
            this._scheduleTone(ctx, lp, now, 1760.0, 440.0, 0.12, 0.09, 'square', 0.003);
            this._scheduleNoiseBurst(ctx, this.master, now + 0.02, 0.020, 4200, 2400, 1.8, 0.065);
            this._scheduleNoiseBurst(ctx, this.master, now + 0.06, 0.020, 4600, 2600, 1.8, 0.055);
            return;
        }
        if (id === 'chain') {
            this._vibrate(10);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Fifth-higher chained relay hop zap + spark ping
            const lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.frequency.setValueAtTime(4400, now);
            lp.frequency.exponentialRampToValueAtTime(1200, now + 0.12);
            lp.connect(this.master);
            this._scheduleTone(ctx, lp, now, 2637.02, 659.25, 0.11, 0.085, 'square', 0.002);
            this._scheduleTone(ctx, this.master, now + 0.015, 1318.51, 1975.53, 0.14, 0.075, 'triangle', 0.003);
            return;
        }
        if (id === 'overclock') {
            this._vibrate([14, 20, 24]);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Motor spin-up (sawtooth 80 -> 320 Hz, 0.5s, lowpass sweep)
            const lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.Q.value = 2.0;
            lp.frequency.setValueAtTime(220, now);
            lp.frequency.exponentialRampToValueAtTime(2400, now + 0.48);
            lp.connect(this.master);
            this._scheduleTone(ctx, lp, now, 80.0, 320.0, 0.50, 0.105, 'sawtooth', 0.015);
            this._scheduleTone(ctx, lp, now + 0.04, 160.0, 640.0, 0.46, 0.06, 'triangle', 0.015);
            this._scheduleTone(ctx, this.master, now + 0.44, 1046.5, 1318.51, 0.16, 0.08, 'sine', 0.004);
            return;
        }
        if (id === 'conveyor_shift') {
            this._vibrate([8, 22, 8]);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Two mechanical clunks (sine 110 Hz)
            this._scheduleTone(ctx, this.master, now, 110.0, 74.0, 0.09, 0.13, 'sine', 0.004);
            this._scheduleNoiseBurst(ctx, this.master, now, 0.025, 900, 420, 1.2, 0.06);
            this._scheduleTone(ctx, this.master, now + 0.11, 118.0, 78.0, 0.10, 0.12, 'sine', 0.004);
            this._scheduleNoiseBurst(ctx, this.master, now + 0.11, 0.025, 1050, 460, 1.2, 0.055);
            return;
        }
        if (id === 'conveyor_jam') {
            this._vibrate([16, 20, 22]);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Metallic clang (inharmonic triangle 523 + 741 + 1109 Hz) + steam hiss
            this._scheduleTone(ctx, this.master, now, 523.0, 508.0, 0.26, 0.09, 'triangle', 0.002);
            this._scheduleTone(ctx, this.master, now, 741.0, 725.0, 0.24, 0.08, 'triangle', 0.002);
            this._scheduleTone(ctx, this.master, now, 1109.0, 1085.0, 0.20, 0.065, 'triangle', 0.002);
            this._scheduleNoiseBurst(ctx, this.master, now + 0.03, 0.075, 3600, 1600, 0.9, 0.085, 'highpass');
            this._scheduleNoiseBurst(ctx, this.master, now + 0.09, 0.075, 2800, 1200, 0.9, 0.06, 'highpass');
            return;
        }

        // --- DADA (The Architect of Doom — Final Boss) ---
        if (id === 'directive_open') {
            this._vibrate([8, 16, 8]);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Solo Leveling holo UI ping (sine 1318 -> 1760 Hz, 60ms apart) + soft data chirp
            this._scheduleTone(ctx, this.master, now, 1318.51, 1318.51, 0.16, 0.085, 'sine', 0.003);
            this._scheduleTone(ctx, this.master, now + 0.06, 1760.0, 1760.0, 0.22, 0.09, 'sine', 0.003);
            this._scheduleTone(ctx, this.master, now + 0.11, 2349.32, 2637.02, 0.06, 0.04, 'triangle', 0.002);
            return;
        }
        if (id === 'system_override') {
            this._vibrate([16, 22, 26]);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Rising digital sweep (square 220 -> 1760 Hz, 0.3s) + sub-hit at 55 Hz
            const lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.frequency.setValueAtTime(900, now);
            lp.frequency.exponentialRampToValueAtTime(4200, now + 0.28);
            lp.connect(this.master);
            this._scheduleTone(ctx, lp, now, 220.0, 1760.0, 0.30, 0.085, 'square', 0.005);
            this._scheduleTone(ctx, this.master, now + 0.02, 55.0, 44.0, 0.28, 0.16, 'sine', 0.005);
            this._scheduleTone(ctx, this.master, now + 0.24, 1760.0, 1760.0, 0.20, 0.075, 'sine', 0.003);
            return;
        }
        if (id === 'doom_drop') {
            this.playBossWarning();
            if (!ctx) return;
            const now = ctx.currentTime;
            // Heavy iron slam clank layered over brass warning
            const slamT = now + 0.16;
            this._scheduleTone(ctx, this.master, slamT, 96.0, 42.0, 0.26, 0.17, 'triangle', 0.004);
            this._scheduleTone(ctx, this.master, slamT, 466.16, 448.0, 0.22, 0.075, 'triangle', 0.002);
            this._scheduleTone(ctx, this.master, slamT, 659.25, 640.0, 0.20, 0.065, 'triangle', 0.002);
            this._scheduleNoiseBurst(ctx, this.master, slamT, 0.072, 720, 180, 1.0, 0.11, 'lowpass');
            return;
        }
        if (id === 'arise') {
            this._vibrate([22, 42, 32, 48, 52]);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Dramatic 2s choir-like pad (detuned sawtooths 130.8 / 196 / 261.6 Hz, lowpass 300 -> 2000 Hz) + timpani hit
            const lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.Q.value = 1.4;
            lp.frequency.setValueAtTime(300, now);
            lp.frequency.exponentialRampToValueAtTime(2000, now + 1.35);
            lp.frequency.exponentialRampToValueAtTime(650, now + 1.95);
            lp.connect(this.master);

            const voices = [130.81, 131.6, 196.0, 197.1, 261.63, 263.1];
            for (const hz of voices) {
                this._scheduleTone(ctx, lp, now, hz, hz * 1.004, 1.85, 0.042, 'sawtooth', 0.24);
            }
            // Timpani impact at +0.92s (sine 65.41 Hz, 0.8s)
            this._scheduleTone(ctx, this.master, now + 0.92, 65.41, 52.0, 0.80, 0.18, 'sine', 0.008);
            this._scheduleNoiseBurst(ctx, this.master, now + 0.92, 0.068, 320, 90, 0.9, 0.11, 'lowpass');
            return;
        }

        // --- STEFANO (The Final Gambler) ---
        if (id === 'starr_tap') {
            this._vibrate(8);
            if (!ctx) return;
            const now = ctx.currentTime;
            // 3 ascending plinks (sine 784 / 988 / 1175 Hz)
            [783.99, 987.77, 1174.66].forEach((hz, idx) => {
                this._scheduleTone(ctx, this.master, now + idx * 0.072, hz, hz * 1.01, 0.11, 0.085, 'sine', 0.003);
            });
            return;
        }
        if (id === 'starr_open') {
            // Radiant C-major ascending fanfare + shimmer swell + coin cascade
            if (ctx) {
                const now = ctx.currentTime;
                const run = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0];
                run.forEach((hz, idx) => {
                    this._scheduleTone(ctx, this.master, now + idx * 0.042, hz, hz, 0.24 + idx * 0.03, 0.085 - idx * 0.005, idx % 2 === 0 ? 'triangle' : 'sine', 0.003);
                });
                this._scheduleNoiseBurst(ctx, this.master, now + 0.18, 0.075, 4800, 7200, 0.8, 0.06, 'highpass');
            }
            this.playPotClaim();
            return;
        }
        if (id === 'meteor') {
            this._vibrate([10, 70, 38]);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Falling whistle (sine 1600 -> 200 Hz, 0.55s) + crater boom (lowpass 120 Hz + sub)
            this._scheduleTone(ctx, this.master, now, 1600.0, 200.0, 0.52, 0.075, 'sine', 0.01);
            const boomT = now + 0.45;
            this._scheduleTone(ctx, this.master, boomT, 92.0, 36.0, 0.34, 0.18, 'sine', 0.004);
            this._scheduleNoiseBurst(ctx, this.master, boomT, 0.078, 220, 90, 0.9, 0.15, 'lowpass');
            this._scheduleNoiseBurst(ctx, this.master, boomT + 0.055, 0.078, 160, 80, 0.8, 0.11, 'lowpass');
            return;
        }
        if (id === 'hypercharge') {
            this._vibrate([12, 16, 14]);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Buzzing sawtooth tremolo pulses + electric zing
            const lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.Q.value = 2.4;
            lp.frequency.setValueAtTime(1400, now);
            lp.frequency.exponentialRampToValueAtTime(3200, now + 0.34);
            lp.connect(this.master);
            for (let i = 0; i < 5; i++) {
                const t = now + i * 0.062;
                const hz = 220.0 * (1 + i * 0.12);
                this._scheduleTone(ctx, lp, t, hz, hz * 1.06, 0.055, 0.085, 'sawtooth', 0.004);
            }
            this._scheduleTone(ctx, this.master, now + 0.28, 1318.51, 1760.0, 0.14, 0.07, 'sine', 0.003);
            return;
        }

        // --- ICO (The Titan) ---
        if (id === 'titan_charge') {
            this._vibrate([12, 18, 16]);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Rising overdrive hum (sawtooth 110 -> 220 Hz, lowpass opening)
            const lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.Q.value = 1.8;
            lp.frequency.setValueAtTime(220, now);
            lp.frequency.exponentialRampToValueAtTime(1600, now + 0.34);
            lp.connect(this.master);
            this._scheduleTone(ctx, lp, now, 110.0, 220.0, 0.35, 0.10, 'sawtooth', 0.015);
            this._scheduleTone(ctx, lp, now, 165.0, 330.0, 0.35, 0.07, 'triangle', 0.015);
            return;
        }
        if (id === 'titan_strike') {
            this._vibrate([60, 40, 120]);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Colossal impact: lowpass noise rumble + sine 45 Hz sub boom (0.5s)
            this._scheduleTone(ctx, this.master, now, 58.0, 38.0, 0.52, 0.22, 'sine', 0.004);
            this._scheduleTone(ctx, this.master, now, 116.0, 45.0, 0.32, 0.14, 'triangle', 0.004);
            this._scheduleNoiseBurst(ctx, this.master, now, 0.078, 240, 85, 0.9, 0.18, 'lowpass');
            this._scheduleNoiseBurst(ctx, this.master, now + 0.055, 0.078, 180, 80, 0.8, 0.14, 'lowpass');
            this._scheduleNoiseBurst(ctx, this.master, now + 0.115, 0.078, 130, 75, 0.8, 0.10, 'lowpass');
            return;
        }
        if (id === 'guard_break') {
            this._vibrate([16, 20, 28]);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Bright glass shatter (highpass 4 kHz) + heroic up-chord (G4-B4-D5-G5)
            this._scheduleNoiseBurst(ctx, this.master, now, 0.072, 4200, 6800, 1.2, 0.11, 'highpass');
            this._scheduleNoiseBurst(ctx, this.master, now + 0.045, 0.065, 4800, 3200, 1.4, 0.085, 'highpass');
            this._scheduleTone(ctx, this.master, now + 0.01, 2637.02, 2217.46, 0.12, 0.06, 'sine', 0.002);
            [392.0, 493.88, 587.33, 783.99].forEach((hz, idx) => {
                this._scheduleTone(ctx, this.master, now + 0.04 + idx * 0.042, hz, hz, 0.30, 0.095 - idx * 0.006, idx < 2 ? 'triangle' : 'sine', 0.004);
            });
            return;
        }

        // --- FERDI (The Wildcard) ---
        if (id === 'wheel_spin') {
            this._vibrate(8);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Ratchet clicks slowing from ~18 Hz down to ~3 Hz over ~0.85s
            const offsets = [0, 0.055, 0.115, 0.185, 0.265, 0.36, 0.475, 0.62, 0.80];
            offsets.forEach((dt, idx) => {
                const t = now + dt;
                this._scheduleNoiseBurst(ctx, this.master, t, 0.014, 2400 + idx * 140, 1200, 2.0, 0.065);
                this._scheduleTone(ctx, this.master, t, 720 + (idx % 3) * 140, 460, 0.020, 0.04, 'triangle', 0.002);
            });
            return;
        }
        if (id === 'wheel_land') {
            this._vibrate([10, 18, 16]);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Cheerful "ta-da!" (triangle G4 -> C5 + E5 sparkle)
            this._scheduleTone(ctx, this.master, now, 392.0, 392.0, 0.12, 0.095, 'triangle', 0.004);
            this._scheduleTone(ctx, this.master, now + 0.095, 523.25, 523.25, 0.28, 0.11, 'triangle', 0.004);
            this._scheduleTone(ctx, this.master, now + 0.095, 659.25, 659.25, 0.28, 0.085, 'sine', 0.004);
            return;
        }
        if (id === 'wildcard') {
            this._vibrate(10);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Playful slide-whistle up (sine 400 -> 1200 Hz)
            this._scheduleTone(ctx, this.master, now, 400.0, 1200.0, 0.24, 0.095, 'sine', 0.006);
            this._scheduleTone(ctx, this.master, now + 0.21, 1318.51, 1396.91, 0.06, 0.055, 'triangle', 0.003);
            return;
        }
        if (id === 'nothing') {
            this._vibrate([8, 28, 8]);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Comedic deflating kazoo (bandpass sawtooth 300 -> 180 Hz with wobble)
            const bp = ctx.createBiquadFilter();
            bp.type = 'bandpass';
            bp.Q.value = 3.2;
            bp.frequency.setValueAtTime(750, now);
            bp.frequency.exponentialRampToValueAtTime(420, now + 0.34);
            bp.connect(this.master);
            this._scheduleTone(ctx, bp, now, 300.0, 235.0, 0.16, 0.10, 'sawtooth', 0.008);
            this._scheduleTone(ctx, bp, now + 0.14, 248.0, 178.0, 0.22, 0.095, 'sawtooth', 0.008);
            return;
        }

        // --- MATY (The Sugar-Coated Menace) ---
        if (id === 'tempo_tick') {
            this._vibrate(6);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Cute arcade blip (square 1568 Hz, 40ms)
            const lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.frequency.setValueAtTime(3200, now);
            lp.connect(this.master);
            this._scheduleTone(ctx, lp, now, 1567.98, 1661.22, 0.042, 0.065, 'square', 0.002);
            return;
        }
        if (id === 'timer_last3') {
            this._vibrate(10);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Soft woodblock tick
            this._scheduleTone(ctx, this.master, now, 880.0, 620.0, 0.042, 0.085, 'sine', 0.002);
            this._scheduleNoiseBurst(ctx, this.master, now, 0.015, 2200, 1200, 2.4, 0.05);
            return;
        }
        if (id === 'sugar_rush') {
            this._vibrate([10, 14, 10, 14, 18]);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Hyper 8-bit run (C6-E6-G6-C7 at 30ms steps) + playful giggle chirp
            const lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.frequency.setValueAtTime(3800, now);
            lp.connect(this.master);
            [1046.5, 1318.51, 1567.98, 2093.0].forEach((hz, idx) => {
                this._scheduleTone(ctx, lp, now + idx * 0.032, hz, hz, 0.065, 0.07, 'square', 0.002);
            });
            // Giggle-like chirp tail
            this._scheduleTone(ctx, this.master, now + 0.14, 1760.0, 2217.46, 0.065, 0.065, 'sine', 0.003);
            this._scheduleTone(ctx, this.master, now + 0.21, 1975.53, 2489.02, 0.085, 0.06, 'sine', 0.003);
            return;
        }
        if (id === 'combo_freeze') {
            this._vibrate([12, 20, 16]);
            if (!ctx) return;
            const now = ctx.currentTime;
            // Crystalline frost shimmer (sine 2093 / 2637 Hz) + descending icy whoosh
            this._scheduleTone(ctx, this.master, now, 2093.0, 2093.0, 0.34, 0.075, 'sine', 0.004);
            this._scheduleTone(ctx, this.master, now + 0.035, 2637.02, 2637.02, 0.36, 0.068, 'sine', 0.004);
            this._scheduleTone(ctx, this.master, now + 0.075, 3135.96, 3100.0, 0.28, 0.05, 'sine', 0.004);
            this._scheduleNoiseBurst(ctx, this.master, now, 0.075, 5200, 1400, 1.1, 0.08, 'bandpass');
            this._scheduleNoiseBurst(ctx, this.master, now + 0.055, 0.075, 3200, 900, 1.1, 0.06, 'bandpass');
            this._scheduleTone(ctx, this.master, now, 1318.51, 523.25, 0.24, 0.045, 'triangle', 0.006);
            return;
        }
    }
}
