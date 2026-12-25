// Procedural WebAudio tactile marimba & mechanical-thock sound engine.
// Zero audio files to download; respects mute & haptics toggles cleanly.

// Pentatonic ladder capped at ~2 octaves (C4..C6), avoiding shrill frequencies.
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
                this.ctx = new AudioCtx();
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

    playPickup() {
        const ctx = this._ensureCtx();
        this._vibrate(6);
        if (!ctx) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.exponentialRampToValueAtTime(320, now + 0.045);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.09, now + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.06);
    }

    playCancel() {
        const ctx = this._ensureCtx();
        if (!ctx) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(140, now + 0.05);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.06);
    }

    playPlace(cells = 4) {
        const ctx = this._ensureCtx();
        this._vibrate(10);
        if (!ctx) return;
        const now = ctx.currentTime;
        // Mechanical keycap "thock": low woody body + crisp high transient.
        const body = ctx.createOscillator();
        const bodyGain = ctx.createGain();
        const baseFreq = Math.max(95, 155 - cells * 5);
        body.type = 'triangle';
        body.frequency.setValueAtTime(baseFreq * 1.45, now);
        body.frequency.exponentialRampToValueAtTime(baseFreq, now + 0.065);
        bodyGain.gain.setValueAtTime(0.001, now);
        bodyGain.gain.linearRampToValueAtTime(0.16, now + 0.005);
        bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
        body.connect(bodyGain).connect(ctx.destination);
        body.start(now);
        body.stop(now + 0.09);

        const click = ctx.createOscillator();
        const clickGain = ctx.createGain();
        click.type = 'sine';
        click.frequency.setValueAtTime(920, now);
        click.frequency.exponentialRampToValueAtTime(420, now + 0.02);
        clickGain.gain.setValueAtTime(0.045, now);
        clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.024);
        click.connect(clickGain).connect(ctx.destination);
        click.start(now);
        click.stop(now + 0.028);
    }

    playClear(lines, streak, allClear) {
        const ctx = this._ensureCtx();
        this._vibrate(allClear ? [18, 35, 32] : lines >= 2 ? [14, 24, 18] : 16);
        if (!ctx) return;
        const now = ctx.currentTime;
        const idx = Math.min(Math.max(0, streak - 1), PENTATONIC_HZ.length - 1);
        const root = PENTATONIC_HZ[idx];
        const rich = streak >= 4;

        const playNote = (freq, delay, dur, vol, type = 'triangle') => {
            const t = now + delay;
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(freq, t);
            g.gain.setValueAtTime(0.001, t);
            g.gain.linearRampToValueAtTime(vol, t + 0.008);
            g.gain.exponentialRampToValueAtTime(0.001, t + dur);
            osc.connect(g).connect(ctx.destination);
            osc.start(t);
            osc.stop(t + dur + 0.01);
        };

        // Primary marimba voice + warm octave harmonic on higher streaks.
        playNote(root, 0, 0.24, 0.16, 'triangle');
        if (rich) {
            playNote(root * 0.5, 0, 0.26, 0.07, 'sine');
        }
        if (lines >= 2) {
            playNote(root * 1.25, 0.045, 0.28, 0.12, 'triangle');
        }
        if (lines >= 3) {
            playNote(root * 1.5, 0.09, 0.34, 0.12, 'sine');
        }
        if (allClear) {
            // 3-note resolved major-9th chime (C5 -> G5 -> D6).
            playNote(523.25, 0.06, 0.38, 0.14, 'triangle');
            playNote(783.99, 0.14, 0.42, 0.13, 'triangle');
            playNote(1174.66, 0.22, 0.52, 0.11, 'sine');
        }
    }

    playStreakLost() {
        const ctx = this._ensureCtx();
        if (!ctx) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(300, now);
        osc.frequency.exponentialRampToValueAtTime(185, now + 0.18);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.21);
    }

    playCountdown(go = false) {
        const ctx = this._ensureCtx();
        if (!ctx) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(go ? 659.25 : 440, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(go ? 0.14 : 0.09, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.001, now + (go ? 0.24 : 0.12));
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.26);
    }

    playReset() {
        const ctx = this._ensureCtx();
        this._vibrate([20, 40, 20]);
        if (!ctx) return;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(220, now);
        osc.frequency.exponentialRampToValueAtTime(110, now + 0.22);
        gain.gain.setValueAtTime(0.055, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.connect(gain).connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.25);
    }
}
