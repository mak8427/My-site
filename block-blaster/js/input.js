// Precision Pointer, Touch, Tap-to-Place, and Keyboard input controller.
// Implements Astra R2 ergonomics:
// - Cell-scaled touch lift offset clamped to [44px, 76px], smoothly ramped over first 36px drag
// - Direct 1:1 tracking (zero spring lag)
// - Restrained magnetic snap (0.38 cell radius, 0.12 cell hysteresis, never rescues a full cell away)
// - Freezes last visibly rendered valid anchor on release; drag back to tray / outside cancels cleanly

export class InputController {
    constructor(renderer, hooks) {
        this.renderer = renderer;
        this.hooks = hooks; // { getState, preview, onCommit, onPickup, onCancel, onHoverChange, onUndo }
        this.drag = {
            active: false,
            pointerId: -1,
            pointerType: 'mouse',
            slot: -1,
            startX: 0,
            startY: 0,
            x: 0,
            y: 0,
            startMs: 0,
            moved: false,
        };
        this.selectedSlot = -1;
        this.keyboardCursor = null; // { x, y }
        this.lastAnchor = null; // { slot, pieceId, colorIdx, x, y }
        this.lastPreview = null;

        this._bind();
    }

    _canvas() {
        return this.renderer.canvas;
    }

    _toLocal(e) {
        const rect = this._canvas().getBoundingClientRect();
        return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }

    _hitSlot(lx, ly) {
        const L = this.renderer.layout;
        for (let i = 0; i < 3; i++) {
            const s = L.slots[i];
            if (lx >= s.x - 4 && lx <= s.x + s.w + 4 && ly >= s.y - 6 && ly <= s.y + s.h + 10) {
                return i;
            }
        }
        return -1;
    }

    _inBoardInteractionRegion(lx, ly) {
        const L = this.renderer.layout;
        const margin = L.cellSize * 0.85;
        return (
            lx >= L.boardX - margin &&
            lx <= L.boardX + L.boardSize + margin &&
            ly >= L.boardY - margin &&
            ly <= L.boardY + L.boardSize + L.cellSize * 0.45
        );
    }

    _computeAnchor(slot, pieceId, centerX, centerY) {
        const L = this.renderer.layout;
        const p = this.renderer.pieces[pieceId];
        if (!p) return null;
        if (!this._inBoardInteractionRegion(centerX, centerY)) return null;

        const step = L.cellSize + L.gap;
        const totalW = p.width * L.cellSize + (p.width - 1) * L.gap;
        const totalH = p.height * L.cellSize + (p.height - 1) * L.gap;
        const fx = (centerX - totalW * 0.5 - L.gridX) / step;
        const fy = (centerY - totalH * 0.5 - L.gridY) / step;

        const maxX = 8 - p.width;
        const maxY = 8 - p.height;

        // Hysteresis: if previous valid anchor for this same slot is still within 0.62 cells, keep it
        // unless exact rounded cell is closer by >0.12 cells.
        const rx = Math.round(fx);
        const ry = Math.round(fy);

        const tryAnchor = (ax, ay) => {
            if (ax < 0 || ay < 0 || ax > maxX || ay > maxY) return null;
            const prev = this.hooks.preview(slot, ax, ay);
            return prev && prev.valid ? { ax, ay, prev } : null;
        };

        // 1. Check exact rounded anchor first
        const exactDist = Math.hypot(fx - rx, fy - ry);
        const exact = exactDist <= 0.65 ? tryAnchor(rx, ry) : null;

        if (
            this.lastAnchor &&
            this.lastAnchor.slot === slot &&
            this.lastAnchor.pieceId === pieceId
        ) {
            const prevDist = Math.hypot(fx - this.lastAnchor.x, fy - this.lastAnchor.y);
            if (prevDist <= 0.58) {
                const kept = tryAnchor(this.lastAnchor.x, this.lastAnchor.y);
                if (kept && (!exact || exactDist + 0.12 >= prevDist)) {
                    return kept;
                }
            }
        }

        if (exact) return exact;

        // 2. Restrained magnetic snap within 0.38 cell radius around fractional anchor.
        // Never redirects an occupied cell to a distant neighbor!
        let best = null;
        let bestDist = 0.38;
        const x0 = Math.floor(fx);
        const y0 = Math.floor(fy);
        for (let dy = 0; dy <= 1; dy++) {
            for (let dx = 0; dx <= 1; dx++) {
                const ax = x0 + dx;
                const ay = y0 + dy;
                const d = Math.hypot(fx - ax, fy - ay);
                if (d <= bestDist) {
                    const hit = tryAnchor(ax, ay);
                    if (hit) {
                        bestDist = d;
                        best = hit;
                    }
                }
            }
        }
        return best;
    }

    _updatePreviewFromPos(slot, pieceId, colorIdx, cx, cy) {
        const hit = this._computeAnchor(slot, pieceId, cx, cy);
        if (hit) {
            this.lastAnchor = { slot, pieceId, colorIdx, x: hit.ax, y: hit.ay };
            this.lastPreview = hit.prev;
        } else {
            this.lastAnchor = null;
            this.lastPreview = null;
        }
        this.hooks.onHoverChange(this.lastAnchor, this.lastPreview);
    }

    clearInteraction() {
        this.drag.active = false;
        this.drag.slot = -1;
        this.drag.pointerId = -1;
        this.selectedSlot = -1;
        this.keyboardCursor = null;
        this.lastAnchor = null;
        this.lastPreview = null;
        this.hooks.onHoverChange(null, null);
    }

    _bind() {
        const container = this.renderer.container;

        container.addEventListener('pointerdown', (e) => {
            if (e.button !== 0 && e.pointerType === 'mouse') return;
            const st = this.hooks.getState();
            if (!st || st.gameOver || st.locked || st.witnessActive) return;

            const { x, y } = this._toLocal(e);
            const slot = this._hitSlot(x, y);

            if (slot >= 0 && (st.remainingMask & (1 << slot)) !== 0) {
                e.preventDefault();
                this._canvas().setPointerCapture?.(e.pointerId);
                this.keyboardCursor = null;
                this.drag = {
                    active: true,
                    pointerId: e.pointerId,
                    pointerType: e.pointerType,
                    slot,
                    startX: x,
                    startY: y,
                    x,
                    y,
                    startMs: performance.now(),
                    moved: false,
                };
                this.lastAnchor = null;
                this.lastPreview = null;
                this.hooks.onPickup();
                this.hooks.onHoverChange(null, null);
                return;
            }

            // Tap-to-place when a tray slot was already selected via tap or keyboard
            if (this.selectedSlot >= 0 && (st.remainingMask & (1 << this.selectedSlot)) !== 0) {
                const pid = st.tray[this.selectedSlot];
                const cIdx = st.trayColors[this.selectedSlot];
                const hit = this._computeAnchor(this.selectedSlot, pid, x, y);
                if (hit) {
                    const commitSlot = this.selectedSlot;
                    this.clearInteraction();
                    this.hooks.onCommit(commitSlot, hit.ax, hit.ay);
                } else {
                    this.clearInteraction();
                    this.hooks.onCancel();
                }
            }
        });

        container.addEventListener('pointermove', (e) => {
            const st = this.hooks.getState();
            if (!st || st.gameOver || st.locked || st.witnessActive) return;

            if (this.drag.active && e.pointerId === this.drag.pointerId) {
                e.preventDefault();
                const { x, y } = this._toLocal(e);
                const dist = Math.hypot(x - this.drag.startX, y - this.drag.startY);
                if (dist > 7) this.drag.moved = true;

                // Adaptive cell-scaled lift offset for touch only, ramped smoothly over first 36px.
                let lift = 0;
                if (this.drag.pointerType === 'touch') {
                    const targetLift = Math.max(44, Math.min(76, this.renderer.layout.cellSize * 1.35));
                    const t = Math.min(1, dist / 36);
                    lift = targetLift * (t * t * (3 - 2 * t));
                }

                this.drag.x = x;
                this.drag.y = y - lift;
                const pid = st.tray[this.drag.slot];
                const cIdx = st.trayColors[this.drag.slot];
                this._updatePreviewFromPos(this.drag.slot, pid, cIdx, this.drag.x, this.drag.y);
                return;
            }

            // Hover preview for tap-selected slot on mouse
            if (this.selectedSlot >= 0 && e.pointerType === 'mouse' && (st.remainingMask & (1 << this.selectedSlot)) !== 0) {
                const { x, y } = this._toLocal(e);
                const pid = st.tray[this.selectedSlot];
                const cIdx = st.trayColors[this.selectedSlot];
                this._updatePreviewFromPos(this.selectedSlot, pid, cIdx, x, y);
            }
        });

        const finishDrag = (e, cancelled) => {
            if (!this.drag.active || e.pointerId !== this.drag.pointerId) return;
            const d = { ...this.drag };
            this.drag.active = false;
            this.drag.pointerId = -1;
            this.drag.slot = -1;
            try {
                this._canvas().releasePointerCapture?.(e.pointerId);
            } catch {}

            if (cancelled) {
                this.lastAnchor = null;
                this.lastPreview = null;
                this.hooks.onHoverChange(null, null);
                this.hooks.onCancel();
                return;
            }

            // Short tap on tray slot -> toggle tap-to-select mode!
            if (!d.moved) {
                if (this.selectedSlot === d.slot) {
                    this.selectedSlot = -1;
                    this.hooks.onCancel();
                } else {
                    this.selectedSlot = d.slot;
                }
                this.lastAnchor = null;
                this.lastPreview = null;
                this.hooks.onHoverChange(null, null);
                return;
            }

            // Astra R2 Trustworthy Release: freeze and commit ONLY the last visibly rendered valid anchor.
            const anchor = this.lastAnchor;
            const prev = this.lastPreview;
            this.selectedSlot = -1;
            this.lastAnchor = null;
            this.lastPreview = null;
            this.hooks.onHoverChange(null, null);

            if (anchor && prev && prev.valid && anchor.slot === d.slot) {
                this.hooks.onCommit(anchor.slot, anchor.x, anchor.y);
            } else {
                this.hooks.onCancel();
            }
        };

        container.addEventListener('pointerup', (e) => finishDrag(e, false));
        container.addEventListener('pointercancel', (e) => finishDrag(e, true));

        // Full keyboard play: 1/2/3 select slot, Arrows/WASD move, Space/Enter place, Escape cancel, Z undo.
        window.addEventListener('keydown', (e) => {
            if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
            // Guardrail (Astra): do not capture gameplay shortcuts while any dialog/popover is open.
            if (document.querySelector('[role="dialog"]:not([hidden]), .bb-modal-backdrop:not([hidden])')) return;
            const st = this.hooks.getState();
            if (!st || st.gameOver || st.locked || st.witnessActive) return;

            if (e.key === '1' || e.key === '2' || e.key === '3') {
                const s = Number(e.key) - 1;
                if ((st.remainingMask & (1 << s)) !== 0) {
                    e.preventDefault();
                    this.selectedSlot = s;
                    if (!this.keyboardCursor) this.keyboardCursor = { x: 2, y: 2 };
                    this._clampAndPreviewKeyboard(st);
                    this.hooks.onPickup();
                }
                return;
            }
            if (e.key === 'Escape') {
                if (this.selectedSlot >= 0 || this.drag.active) {
                    e.preventDefault();
                    this.clearInteraction();
                    this.hooks.onCancel();
                }
                return;
            }
            if ((e.key === 'z' || e.key === 'Z') && !e.ctrlKey && !e.metaKey) {
                this.hooks.onUndo?.();
                return;
            }

            if (this.selectedSlot < 0) return;
            const dirs = {
                ArrowLeft: [-1, 0], a: [-1, 0], A: [-1, 0],
                ArrowRight: [1, 0], d: [1, 0], D: [1, 0],
                ArrowUp: [0, -1], w: [0, -1], W: [0, -1],
                ArrowDown: [0, 1], s: [0, 1], S: [0, 1],
            };
            if (dirs[e.key]) {
                e.preventDefault();
                if (!this.keyboardCursor) this.keyboardCursor = { x: 2, y: 2 };
                this.keyboardCursor.x += dirs[e.key][0];
                this.keyboardCursor.y += dirs[e.key][1];
                this._clampAndPreviewKeyboard(st);
                return;
            }
            if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault();
                if (this.lastAnchor && this.lastPreview && this.lastPreview.valid) {
                    const { slot, x, y } = this.lastAnchor;
                    this.clearInteraction();
                    this.hooks.onCommit(slot, x, y);
                }
            }
        });
    }

    _clampAndPreviewKeyboard(st) {
        const pid = st.tray[this.selectedSlot];
        const p = this.renderer.pieces[pid];
        if (!p || !this.keyboardCursor) return;
        this.keyboardCursor.x = Math.max(0, Math.min(8 - p.width, this.keyboardCursor.x));
        this.keyboardCursor.y = Math.max(0, Math.min(8 - p.height, this.keyboardCursor.y));
        const prev = this.hooks.preview(this.selectedSlot, this.keyboardCursor.x, this.keyboardCursor.y);
        if (prev && prev.valid) {
            this.lastAnchor = {
                slot: this.selectedSlot,
                pieceId: pid,
                colorIdx: st.trayColors[this.selectedSlot],
                x: this.keyboardCursor.x,
                y: this.keyboardCursor.y,
            };
            this.lastPreview = prev;
        } else {
            this.lastAnchor = null;
            this.lastPreview = null;
        }
        this.hooks.onHoverChange(this.lastAnchor, this.lastPreview);
    }
}
