// Authoritative Blitz Duel WebSocket client.
// Authenticates via first WS message (never token in URL), estimates server clock offset via RTT,
// reconciles local prediction against authoritative snapshots, and renders opponent's live 8x8 mini-board.

import { getNickname, getPlayerToken, getWsUrl } from './api.js';
import { getTheme } from './themes.js';
import { isBitSet } from './wasm-bridge.js';

export class BlitzClient {
    constructor(handlers) {
        this.handlers = handlers; // { onStatus, onRoom, onCountdown, onStart, onSelfState, onOpponentState, onMatchEnd, onError }
        this.ws = null;
        this.connected = false;
        this.authed = false;
        this.clockOffsetMs = 0; // serverNow - localNow
        this.roomCode = null;
        this.matchId = null;
        this.seq = 0;
        this._pingTimer = 0;
        this._reconnectTimer = 0;
        this._manualClose = false;
        this._pendingAction = null;
    }

    serverNow() {
        return Date.now() + this.clockOffsetMs;
    }

    connect(onReady) {
        if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
            if (this.authed && onReady) onReady();
            else if (onReady) this._pendingAction = onReady;
            return;
        }
        this._manualClose = false;
        if (onReady) this._pendingAction = onReady;
        this.handlers.onStatus?.('connecting');

        try {
            this.ws = new WebSocket(getWsUrl());
        } catch (err) {
            this.handlers.onError?.('WebSocket unavailable');
            return;
        }

        this.ws.onopen = () => {
            this.connected = true;
            // Authenticate via first secured message, never URL query string!
            this._send({
                t: 'auth',
                token: getPlayerToken(),
                nickname: getNickname() || 'Player',
            });
            this._startPing();
        };

        this.ws.onmessage = (ev) => {
            let msg;
            try {
                msg = JSON.parse(ev.data);
            } catch {
                return;
            }
            this._handleMessage(msg);
        };

        this.ws.onclose = () => {
            this.connected = false;
            this.authed = false;
            this._stopPing();
            if (!this._manualClose && this.roomCode) {
                this.handlers.onStatus?.('reconnecting');
                clearTimeout(this._reconnectTimer);
                this._reconnectTimer = setTimeout(() => {
                    this.connect(() => {
                        if (this.roomCode) {
                            this._send({ t: 'rejoin', code: this.roomCode });
                        }
                    });
                }, 1200);
            } else {
                this.handlers.onStatus?.('disconnected');
            }
        };

        this.ws.onerror = () => {
            this.handlers.onError?.('Connection error');
        };
    }

    _startPing() {
        this._stopPing();
        const sendPing = () => {
            if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                this._send({ t: 'ping', clientTs: Date.now() });
            }
        };
        sendPing();
        this._pingTimer = setInterval(sendPing, 5000);
    }

    _stopPing() {
        if (this._pingTimer) {
            clearInterval(this._pingTimer);
            this._pingTimer = 0;
        }
    }

    _send(obj) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify(obj));
        }
    }

    _handleMessage(msg) {
        switch (msg.t) {
            case 'authed': {
                this.authed = true;
                if (typeof msg.serverTs === 'number') {
                    this.clockOffsetMs = msg.serverTs - Date.now();
                }
                this.handlers.onStatus?.('connected');
                if (this._pendingAction) {
                    const fn = this._pendingAction;
                    this._pendingAction = null;
                    fn();
                }
                break;
            }
            case 'pong': {
                const rtt = Date.now() - (msg.clientTs || Date.now());
                if (typeof msg.serverTs === 'number') {
                    const est = msg.serverTs + rtt * 0.5 - Date.now();
                    this.clockOffsetMs = this.clockOffsetMs === 0 ? est : this.clockOffsetMs * 0.65 + est * 0.35;
                }
                break;
            }
            case 'room': {
                this.roomCode = msg.code || null;
                this.handlers.onRoom?.(msg);
                break;
            }
            case 'countdown': {
                this.matchId = msg.matchId;
                this.seq = 0;
                this.handlers.onCountdown?.(msg);
                break;
            }
            case 'start': {
                this.matchId = msg.matchId;
                this.handlers.onStart?.(msg);
                break;
            }
            case 'state': {
                if (msg.matchId !== this.matchId) return;
                if (msg.isSelf) this.handlers.onSelfState?.(msg);
                else this.handlers.onOpponentState?.(msg);
                break;
            }
            case 'match_end': {
                this.handlers.onMatchEnd?.(msg);
                break;
            }
            case 'error': {
                this.handlers.onError?.(msg.message || 'Room error');
                break;
            }
        }
    }

    createRoom(nickname) {
        this.connect(() => {
            this._send({ t: 'create_room', nickname: nickname || getNickname() || 'Player' });
        });
    }

    joinRoom(code, nickname) {
        const clean = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
        if (clean.length < 4) {
            this.handlers.onError?.('Enter a valid room code');
            return;
        }
        this.connect(() => {
            this._send({ t: 'join_room', code: clean, nickname: nickname || getNickname() || 'Player' });
        });
    }

    setReady(ready) {
        this._send({ t: 'ready', ready: !!ready });
    }

    sendPlace(trayIndex, slot, x, y) {
        if (!this.matchId) return 0;
        const seq = ++this.seq;
        this._send({
            t: 'place',
            matchId: this.matchId,
            seq,
            trayIndex,
            slot,
            x,
            y,
        });
        return seq;
    }

    requestRematch() {
        this._send({ t: 'rematch' });
    }

    leaveRoom() {
        this._manualClose = true;
        this.roomCode = null;
        this.matchId = null;
        clearTimeout(this._reconnectTimer);
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this._send({ t: 'leave' });
        }
        try {
            this.ws?.close();
        } catch {}
        this.ws = null;
        this.connected = false;
        this.authed = false;
        this._stopPing();
    }
}

export function drawMiniBoard(canvas, boardLo, boardHi, themeName) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const T = getTheme(themeName);
    const w = canvas.width;
    const h = canvas.height;
    const pad = 6;
    const gap = 2;
    const cell = (w - pad * 2 - gap * 7) / 8;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = T.boardFrameHex;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, 8);
    ctx.fill();

    for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
            const bit = y * 8 + x;
            const filled = isBitSet(boardLo, boardHi, bit);
            ctx.fillStyle = filled ? T.pieceColorsHex[(bit * 3) % 6] : T.socketHex;
            ctx.beginPath();
            ctx.roundRect(pad + x * (cell + gap), pad + y * (cell + gap), cell, cell, 2.5);
            ctx.fill();
        }
    }
}
