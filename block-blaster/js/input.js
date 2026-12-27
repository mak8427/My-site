// Zero-layout-thrash, ultra-snappy Pointer, Touch, Tap-to-Place, and Keyboard controller.
// - Caches canvas bounding rect on pointerdown/resize/scroll (ZERO getBoundingClientRect during pointermove!)
// - Separates GPU drag-position redraw (onDragMove) from HUD DOM updates (onHoverChange only when anchor changes!)
// - Snappy 14px touch-lift ramp + 4px drag threshold (zero rubbery catch-up!)
// - Restrained magnetic snap (0.38 cell radius, 0.12 cell hysteresis) + trustworthy release

export class InputController {
    constructor(renderer, hooks) {
        this.renderer = renderer;
        this.hooks = hooks; // { getState, preview, onCommit, onPickup, onCancel, onDragMove, onHoverChange, onDragStateChange, onUndo }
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
        this.keyboardCursor = null;
        this.lastAnchor = null;
        this.lastPreview = null;
        this._prevHoverKey = '';
        this._rect = null;

        this._bind();
    }

    _canvas() {
        return this.renderer.canvas;
    }

    refreshRect() {
        const c = this._canvas();
        if (!c) {
            this._rect = null;
            return;
        }
        const r = c.getBoundingClientRect();
        const bl = c.clientLeft || 0;
        const bt = c.clientTop || 0;
        const cw = Math.max(1, c.clientWidth || (r.width - bl * 2));
        const ch = Math.max(1, c.clientHeight || (r.height - bt * 2));
        const logicalW = this.renderer.width || cw;
        const logicalH = this.renderer.height || ch;
        this._rect = {
            left: r.left + bl,
            top: r.top + bt,
            scaleX: logicalW / cw,
            scaleY: logicalH / ch,
        };
    }

    invalidateRect() {
        this._rect = null;
    }

    _toLocal(e) {
        if (!this._rect) this.refreshRect();
        if (!this._rect) return { x: 0, y: 0 };
        return {
            x: (e.clientX - this._rect.left) * this._rect.scaleX,
            y: (e.clientY - this._rect.top) * this._rect.scaleY,
        };
    }

    _hitSlot(lx, ly) {
        const L = this.renderer.layout;
        for (let i = 0; i < 3; i++) {
            const s = L.slots[i];
            if (lx >= s.x - 6 && lx <= s.x + s.w + 6 && ly >= s.y - 8 && ly <= s.y + s.h + 12) {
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
        const rx = Math.round(fx);
        const ry = Math.round(fy);

        const tryAnchor = (ax, ay) => {
            if (ax < 0 || ay < 0 || ax > maxX || ay > maxY) return null;
            const prev = this.hooks.preview(slot, ax, ay);
            return prev && prev.valid ? { ax, ay, prev } : null;
        };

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

    _emitHoverIfChanged(force = false) {
        const a = this.lastAnchor;
        const p = this.lastPreview;
        const key = a && p && p.valid ? `${a.slot}:${a.x}:${a.y}:${p.pointsGained}:${p.lines}` : '';
        if (force || key !== this._prevHoverKey) {
            this._prevHoverKey = key;
            this.hooks.onHoverChange(this.lastAnchor, this.lastPreview);
        }
    }

    _updatePreviewFromPos(slot, pieceId, colorIdx, cx, cy, isDrag = false) {
        const hit = this._computeAnchor(slot, pieceId, cx, cy);
        if (hit) {
            this.lastAnchor = { slot, pieceId, colorIdx, x: hit.ax, y: hit.ay };
            this.lastPreview = hit.prev;
        } else {
            this.lastAnchor = null;
            this.lastPreview = null;
        }
        // Only touch DOM/HUD when anchor cell actually changes; always redraw GPU canvas immediately!
        this._emitHoverIfChanged(false);
        if (isDrag) this.hooks.onDragMove?.(this.lastAnchor, this.lastPreview);
    }

    clearInteraction() {
        const wasDragging = this.drag.active;
        const prevPointerId = this.drag.pointerId;
        this.drag.active = false;
        this.drag.slot = -1;
        this.drag.pointerId = -1;
        this.drag.moved = false;
        this.selectedSlot = -1;
        this.keyboardCursor = null;
        this.lastAnchor = null;
        this.lastPreview = null;
        this._rect = null;
        if (wasDragging && prevPointerId >= 0) {
            try {
                this._canvas()?.releasePointerCapture?.(prevPointerId);
            } catch {}
        }
        if (wasDragging) this.hooks.onDragStateChange?.(false);
        this._emitHoverIfChanged(true);
    }

    _clearSkillHover(st) {
        if (!st?.skillTargeting) return;
        if (st.skillTargeting === 'tray') {
            this.hooks.onSkillTrayHover?.(-1);
        } else {
            this.hooks.onSkillBoardHover?.(null);
        }
    }

    _bind() {
        const container = this.renderer.container;
        window.addEventListener('resize', () => { this._rect = null; }, { passive: true });
        window.addEventListener('scroll', () => { this._rect = null; }, { passive: true });
        window.addEventListener('blur', () => {
            if (this.drag.active) {
                this.clearInteraction();
                this.hooks.onCancel();
            }
        });
        document.addEventListener('visibilitychange', () => {
            if (document.hidden && this.drag.active) {
                this.clearInteraction();
                this.hooks.onCancel();
            }
        });

        container.addEventListener('pointerenter', () => {
            this._rect = null;
        }, { passive: true });

        container.addEventListener('pointerleave', (e) => {
            const st = this.hooks.getState();
            if (st?.skillTargeting) {
                this._clearSkillHover(st);
                return;
            }
            if (!this.drag.active && this.selectedSlot >= 0 && e.pointerType === 'mouse') {
                this.lastAnchor = null;
                this.lastPreview = null;
                this._emitHoverIfChanged(false);
            }
        }, { passive: true });

        container.addEventListener('pointerdown', (e) => {
            if (e.button !== 0 && e.pointerType === 'mouse') return;
            // Multi-touch guard: ignore secondary pointers while a primary drag is active
            if (this.drag.active) return;
            const st = this.hooks.getState();
            if (!st || st.gameOver || st.locked || st.witnessActive) return;

            this.refreshRect();
            const { x, y } = this._toLocal(e);
            const slot = this._hitSlot(x, y);

            // Campaign active skill targeting mode intercepts board/tray taps cleanly
            if (st.skillTargeting) {
                if (st.skillTargeting === 'tray') {
                    if (slot >= 0 && (st.remainingMask & (1 << slot)) !== 0) {
                        e.preventDefault();
                        this.hooks.onSkillTrayTap?.(slot);
                        return;
                    }
                    this.hooks.onSkillCancel?.();
                    return;
                }
                const cell = this.renderer.hitBoardCell?.(x, y);
                if (cell) {
                    e.preventDefault();
                    if (e.pointerType !== 'mouse') {
                        this.hooks.onSkillBoardHover?.(cell);
                    }
                    this.hooks.onSkillBoardTap?.(cell.x, cell.y);
                    return;
                }
                if (slot < 0) {
                    this.hooks.onSkillCancel?.();
                }
                return;
            }

            if (slot >= 0 && (st.remainingMask & (1 << slot)) !== 0) {
                e.preventDefault();
                try {
                    this._canvas()?.setPointerCapture?.(e.pointerId);
                } catch {}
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
                this.hooks.onDragStateChange?.(true);
                this.hooks.onPickup();
                this._emitHoverIfChanged(true);
                this.hooks.onDragMove?.(null, null);
                return;
            }

            if (this.selectedSlot >= 0 && (st.remainingMask & (1 << this.selectedSlot)) !== 0) {
                const pid = st.tray[this.selectedSlot];
                const hit = this._computeAnchor(this.selectedSlot, pid, x, y);
                if (hit) {
                    e.preventDefault();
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
            if (!st || st.gameOver || st.locked || st.witnessActive) {
                if (this.drag.active && e.pointerId === this.drag.pointerId) {
                    this.clearInteraction();
                    this.hooks.onCancel();
                }
                return;
            }

            if (st.skillTargeting) {
                const { x, y } = this._toLocal(e);
                if (st.skillTargeting === 'tray') {
                    const slot = this._hitSlot(x, y);
                    this.hooks.onSkillTrayHover?.(slot);
                    return;
                }
                const cell = this.renderer.hitBoardCell?.(x, y) || null;
                this.hooks.onSkillBoardHover?.(cell);
                return;
            }

            if (this.drag.active && e.pointerId === this.drag.pointerId) {
                if ((st.remainingMask & (1 << this.drag.slot)) === 0) {
                    this.clearInteraction();
                    this.hooks.onCancel();
                    return;
                }
                e.preventDefault();
                // Always use latest pointer position with zero layout thrash
                const { x, y } = this._toLocal(e);
                const dist = Math.hypot(x - this.drag.startX, y - this.drag.startY);
                if (dist > 4) {
                    this.drag.moved = true;
                    if (this.selectedSlot >= 0 && this.selectedSlot !== this.drag.slot) {
                        this.selectedSlot = -1;
                    }
                }

                // Snappy cell-scaled touch lift offset: ramps cleanly over just 14px (no rubbery catch-up!)
                let lift = 0;
                if (this.drag.pointerType === 'touch') {
                    const targetLift = Math.max(44, Math.min(76, this.renderer.layout.cellSize * 1.35));
                    const t = Math.min(1, dist / 14);
                    lift = targetLift * (t * (2 - t));
                }

                this.drag.x = x;
                this.drag.y = y - lift;
                const pid = st.tray[this.drag.slot];
                const cIdx = st.trayColors[this.drag.slot];
                this._updatePreviewFromPos(this.drag.slot, pid, cIdx, this.drag.x, this.drag.y, true);
                return;
            }

            if (this.selectedSlot >= 0 && e.pointerType === 'mouse' && (st.remainingMask & (1 << this.selectedSlot)) !== 0) {
                const { x, y } = this._toLocal(e);
                const pid = st.tray[this.selectedSlot];
                const cIdx = st.trayColors[this.selectedSlot];
                this._updatePreviewFromPos(this.selectedSlot, pid, cIdx, x, y, false);
            }
        });

        const finishDrag = (e, cancelled) => {
            if (!this.drag.active || e.pointerId !== this.drag.pointerId) return;
            const d = { ...this.drag };
            this.drag.active = false;
            this.drag.pointerId = -1;
            this.drag.slot = -1;
            this.drag.moved = false;
            this.hooks.onDragStateChange?.(false);
            try {
                this._canvas()?.releasePointerCapture?.(e.pointerId);
            } catch {}

            const st = this.hooks.getState();
            const invalidState = !st || st.gameOver || st.locked || st.witnessActive || (st.remainingMask & (1 << d.slot)) === 0;

            if (cancelled || invalidState) {
                this.selectedSlot = -1;
                this.lastAnchor = null;
                this.lastPreview = null;
                this._emitHoverIfChanged(true);
                this.hooks.onCancel();
                return;
            }

            if (!d.moved) {
                if (this.selectedSlot === d.slot) {
                    this.selectedSlot = -1;
                    this.hooks.onCancel();
                } else {
                    this.selectedSlot = d.slot;
                }
                this.lastAnchor = null;
                this.lastPreview = null;
                this._emitHoverIfChanged(true);
                return;
            }

            const anchor = this.lastAnchor;
            const prev = this.lastPreview;
            this.selectedSlot = -1;
            this.lastAnchor = null;
            this.lastPreview = null;
            this._emitHoverIfChanged(true);

            if (anchor && prev && prev.valid && anchor.slot === d.slot) {
                this.hooks.onCommit(anchor.slot, anchor.x, anchor.y);
            } else {
                this.hooks.onCancel();
            }
        };

        container.addEventListener('pointerup', (e) => finishDrag(e, false));
        container.addEventListener('pointercancel', (e) => {
            this._clearSkillHover(this.hooks.getState());
            finishDrag(e, true);
        });
        container.addEventListener('lostpointercapture', (e) => finishDrag(e, true));

        window.addEventListener('keydown', (e) => {
            if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
            const modalOpen = Array.from(
                document.querySelectorAll('[role="dialog"], .bb-modal-backdrop, .camp-modal-backdrop'),
            ).some((el) => !el.hidden && !el.closest('[hidden]'));
            if (modalOpen) return;
            const st = this.hooks.getState();
            if (!st || st.gameOver || st.locked || st.witnessActive) return;

            if (st.skillTargeting) {
                if (e.key === 'Escape') {
                    e.preventDefault();
                    this.hooks.onSkillCancel?.();
                } else if (st.skillTargeting === 'tray' && (e.key === '1' || e.key === '2' || e.key === '3')) {
                    const s = Number(e.key) - 1;
                    if ((st.remainingMask & (1 << s)) !== 0) {
                        e.preventDefault();
                        this.hooks.onSkillTrayTap?.(s);
                    }
                }
                return;
            }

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

            if (this.selectedSlot < 0 || (st.remainingMask & (1 << this.selectedSlot)) === 0) return;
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
        this._emitHoverIfChanged(true);
    }
}
