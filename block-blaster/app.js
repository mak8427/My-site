// Block Blaster main application controller (Balatro Arcade Felt edition).
// Wires Rust/WASM engine, WebGL2 felt backdrop + demand-driven WebGL2/Canvas2D board renderer,
// precision input, procedural WebAudio, Classic/Daily/Blitz 1v1 modes, witness replay, Practice Undo, and Verified Leaderboard.

import {
    DEAL_PROVEN_IMPOSSIBLE,
    DEAL_WITNESSED,
    MODE_BLITZ,
    MODE_CLASSIC,
    MODE_DAILY,
    dayKeyToSeed,
    getUtcDayKey,
    loadCoreFromUrl,
} from './js/wasm-bridge.js';
import { StageRenderer } from './js/renderer.js';
import { FeltBackdrop } from './js/felt-backdrop.js';
import { BattleBackdrop } from './js/battle-backdrop.js';
import { InputController } from './js/input.js';
import { SoundEngine } from './js/audio.js';
import { createI18n } from './js/i18n.js';
import {
    fetchLeaderboard,
    getCareerBounties,
    getLocalBest,
    getNickname,
    getSettings,
    incrementCareerBounties,
    loadSavedClassic,
    loadSavedDaily,
    loadStageProgress,
    removeMyScores,
    requestSession,
    saveClassicRun,
    saveDailyRun,
    saveSettings,
    saveStageVictory,
    setLocalBest,
    setNickname,
    submitVerifiedScore,
} from './js/api.js';
import {
    ADVENTURE_STAGES,
    RunBountyTracker,
    computeStageStars,
    evaluateStageProgress,
    getAnteProgress,
} from './js/objectives.js';
import { BlitzClient, drawMiniBoard } from './js/multiplayer.js';
import { getTheme } from './js/themes.js';

const $ = (id) => document.getElementById(id);

function randomSeed() {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return (arr[0] || 1) >>> 0;
}

function fmtMult(multQuarter) {
    return (multQuarter / 4).toFixed(2);
}

function fmtClock(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function triggerPlaqueAnim(el, cls) {
    if (!el) return;
    el.classList.remove('is-pop-soft', 'is-pop', 'is-pop-mult', 'is-pop-big', 'is-pop-allclear');
    void el.offsetWidth;
    el.classList.add(cls);
}

async function boot() {
    const params = new URLSearchParams(location.search);
    const settings = getSettings();
    const i18n = createI18n(settings.lang);
    const sound = new SoundEngine();
    sound.setOptions({ sound: settings.sound, haptics: settings.haptics });

    const reducedMotionMq = window.matchMedia?.('(prefers-reduced-motion: reduce)') || null;
    const isEffectiveReducedMotion = () => !!(settings.reducedMotion || reducedMotionMq?.matches);

    let battleBg = $('battleBgLayer')
        ? new BattleBackdrop($('battleBgLayer'), { reducedMotion: isEffectiveReducedMotion() })
        : null;

    const applyVisualEnvironment = (felt, renderer) => {
        const rm = isEffectiveReducedMotion();
        const crtAvailable = settings.theme === 'balatro' && !rm;
        const effectiveCrt = crtAvailable && settings.crt !== false;
        document.documentElement.setAttribute('data-theme', settings.theme);
        document.documentElement.setAttribute('data-crt', effectiveCrt ? 'true' : 'false');
        document.documentElement.setAttribute('data-reduced-motion', rm ? 'true' : 'false');
        document.documentElement.lang = i18n.lang;

        const crtInput = $('optCrt');
        const crtRow = $('optCrtRow');
        if (crtInput) {
            crtInput.checked = settings.crt !== false;
            crtInput.disabled = !crtAvailable;
        }
        if (crtRow) crtRow.classList.toggle('is-disabled', !crtAvailable);

        if (renderer) renderer.setOptions({ theme: settings.theme, colorblind: settings.colorblind, reducedMotion: rm });
        if (felt) felt.setOptions({ theme: settings.theme, reducedMotion: rm });
        if (battleBg) battleBg.setReducedMotion(rm);
    };

    applyVisualEnvironment(null, null);

    const wasmUrl = params.get('wasmUrl') || 'dist/block_blaster_core.wasm?v=12';
    const core = await loadCoreFromUrl(wasmUrl);

    const renderer = new StageRenderer($('stageContainer'), core.pieces, {
        theme: settings.theme,
        colorblind: settings.colorblind,
        reducedMotion: isEffectiveReducedMotion(),
        forceCanvas2d: params.get('renderer') === '2d',
    });

    // Runtime app state
    const app = {
        mode: 'classic',
        runId: null,
        dayKey: getUtcDayKey(),
        isRanked: false,
        isPractice: false,
        dailyRankedDone: false,
        moves: [],
        trayClearIntensity: [],
        state: null,
        hoverAnchor: null,
        hoverPreview: null,
        submittedRunId: null,
        lastNewBestDelta: 0,
        lastAnteIndex: 0,
        bounties: new RunBountyTracker(),
        stageId: 1,
        stageStats: { multi: 0, cross: 0 },
        stageStatsHistory: [],
        stageWon: false,
        stageStarsEarned: 0,
        stageProgress: loadStageProgress(),
        witness: {
            active: false,
            isDailyFull: false,
            steps: [],
            stepIdx: 0,
            savedScore: 0,
            savedBoardLo: 0,
            savedBoardHi: 0,
            savedColors: null,
            savedTray: null,
            savedTrayColors: null,
            savedRemaining: 0,
            simBoardLo: 0,
            simBoardHi: 0,
            simColors: null,
            simTray: null,
            simTrayColors: null,
            simRemaining: 0,
            highlightSlot: -1,
            ghost: null,
            timer: 0,
            dailyTrays: null,
            dailyColors: null,
        },
        blitz: {
            inMatch: false,
            matchId: null,
            seed: 0,
            startsAt: 0,
            endsAt: 0,
            lockedUntil: 0,
            oppScore: 0,
            oppBoardLo: 0,
            oppBoardHi: 0,
            oppLines: 0,
            oppResets: 0,
            oppName: 'Opponent',
            tally: null,
            tickTimer: 0,
            lastCountdownSec: -1,
        },
        lbMode: 'classic',
        lbPeriod: 'today',
        campaignRenderState: null,
    };

    let felt = null;
    let campaignCtrl = null;
    let campaignLoadPromise = null;
    let campaignCssLoaded = false;
    let campaignOpenSeq = 0;
    let sessionSeq = 0;
    let miniLbSeq = 0;
    let fullLbSeq = 0;

    function ensureCampaignStylesheet() {
        if (campaignCssLoaded) return Promise.resolve();
        campaignCssLoaded = true;
        return new Promise((resolve) => {
            const link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = 'campaign.css?v=12';
            link.onload = () => resolve();
            link.onerror = () => {
                campaignCssLoaded = false;
                link.remove();
                resolve();
            };
            document.head.appendChild(link);
        });
    }

    function setCampaignLayout(active, view = 'hub') {
        document.documentElement.classList.toggle('is-campaign', active);
        const overlayRoot = $('campaignOverlayRoot');
        const mainEl = $('bbMain');
        const isHub = active && view === 'hub';
        const isEnc = active && view === 'encounter';

        if (overlayRoot) overlayRoot.hidden = !isHub;
        if (mainEl) mainEl.hidden = isHub;

        $('campaignLeftHud').hidden = !isEnc;
        $('campaignRightHud').hidden = !isEnc;
        $('campaignMobileHud').hidden = !isEnc;
        $('campaignMobileBar').hidden = !isEnc;

        $('classicLeftScoreCard').hidden = isEnc;
        $('classicLeftFuseCard').hidden = isEnc;
        $('classicLeftControlsCard').hidden = isEnc;
        $('classicMobileHudInner').hidden = isEnc;
        $('classicMobileControls').hidden = isEnc;

        if (isEnc) {
            $('bountiesPanel').hidden = true;
            $('stagesPanel').hidden = true;
            $('soloRightPanel').hidden = true;
            $('blitzPanel').hidden = true;
            requestAnimationFrame(() => {
                renderer.resize();
                input.invalidateRect();
            });
        } else {
            battleBg?.hide();
            renderer.setBattleTheme(null);
            felt?.setSuspended?.(false);
            if (!active) {
                requestAnimationFrame(() => {
                    renderer.resize();
                    input.invalidateRect();
                });
            }
        }
    }

    async function ensureCampaignController() {
        if (campaignCtrl) return campaignCtrl;
        if (!campaignLoadPromise) {
            campaignLoadPromise = (async () => {
                await ensureCampaignStylesheet();
                const mod = await import('./js/campaign-ui.js');
                campaignCtrl = mod.createCampaignController({
                    core,
                    wasmUrl,
                    renderer,
                    input,
                    sound,
                    i18n,
                    getTheme: () => getTheme(settings.theme),
                    getSettings: () => settings,
                    syncBoard: (renderState) => {
                        app.campaignRenderState = renderState;
                        syncRenderer();
                    },
                    showStageBanner,
                    hideStageBanner,
                    openMenu: () => openBurgerDrawer(),
                    setBattleTheme: (spec) => {
                        if (spec) {
                            battleBg?.show(spec);
                            renderer.setBattleTheme(spec);
                            felt?.setSuspended?.(true);
                        } else {
                            battleBg?.hide();
                            renderer.setBattleTheme(null);
                            felt?.setSuspended?.(false);
                        }
                    },
                    pulseBattleClear: (lines, accent) => battleBg?.pulseClear?.(lines, accent),
                    spawnFloatText: (text, tone) => spawnFloatCallout(text, 50, 34, tone === 'default' ? '' : tone),
                    containers: {
                        overlayRoot: $('campaignOverlayRoot'),
                        leftHudEl: $('campaignLeftHud'),
                        rightHudEl: $('campaignRightHud'),
                        mobileHudEl: $('campaignMobileHud'),
                        mobileBarEl: $('campaignMobileBar'),
                        modalRoot: $('campaignModalRoot'),
                    },
                    setView: (view) => {
                        if (app.mode === 'campaign') {
                            setCampaignLayout(true, view);
                        }
                    },
                });
                return campaignCtrl;
            })().catch((err) => {
                campaignLoadPromise = null;
                throw err;
            });
        }
        return campaignLoadPromise;
    }

    async function openCampaignMode() {
        // Prevent P0 chip-loss bypass: clicking Campaign while already in an active encounter must NOT abandon it silently!
        if (app.mode === 'campaign' && campaignCtrl && campaignCtrl.getDebugState?.().view === 'encounter') {
            return;
        }
        const seq = ++campaignOpenSeq;
        sessionSeq++;
        stopWitness();
        stopBlitzTick();
        if (blitzClient.roomCode) blitzClient.leaveRoom();
        app.mode = 'campaign';
        app.hoverAnchor = null;
        app.hoverPreview = null;
        $('gameOverModal').hidden = true;
        hideStageBanner();
        setActiveModeTab('campaign');
        setCampaignLayout(true, 'hub');
        input.clearInteraction();
        const ctrl = await ensureCampaignController();
        if (app.mode !== 'campaign' || seq !== campaignOpenSeq) return;
        ctrl.enter();
    }

    function leaveCampaignIfActive() {
        if (app.mode === 'campaign' && campaignCtrl) {
            campaignCtrl.exit();
        }
        app.campaignRenderState = null;
        setCampaignLayout(false, 'hub');
    }

    window.__BLOCK_BLASTER__ = {
        get state() { return app.mode === 'campaign' && campaignCtrl ? campaignCtrl.getDebugState().encounter : app.state; },
        get mode() { return app.mode; },
        get rendererKind() { return renderer.kind; },
        get layout() { return renderer.layout; },
        get campaign() { return campaignCtrl; },
        core,
        place: (s, x, y) => (app.mode === 'campaign' && campaignCtrl ? campaignCtrl.handlePlace(s, x, y) : commitPlacement(s, x, y)),
    };

    const input = new InputController(renderer, {
        getState: () => {
            if (app.mode === 'campaign' && campaignCtrl) {
                return campaignCtrl.getInputState();
            }
            return {
                ...app.state,
                locked: isInputLocked(),
                witnessActive: app.witness.active,
            };
        },
        preview: (slot, x, y) => {
            if (app.mode === 'campaign' && campaignCtrl) {
                return campaignCtrl.handlePreview(slot, x, y);
            }
            return core.preview(slot, x, y);
        },
        onPickup: () => sound.playPickup(),
        onCancel: () => sound.playCancel(),
        onDragStateChange: (active) => {
            if (felt) felt.setSuspended(active);
        },
        onDragMove: (anchor, preview) => {
            // Hot path during pointermove: GPU canvas only, ZERO DOM mutations!
            app.hoverAnchor = anchor;
            app.hoverPreview = preview;
            syncRenderer();
        },
        onHoverChange: (anchor, preview) => {
            app.hoverAnchor = anchor;
            app.hoverPreview = preview;
            syncRenderer();
            if (app.mode !== 'campaign') updatePreviewHud();
        },
        onCommit: (slot, x, y) => {
            if (app.mode === 'campaign' && campaignCtrl) {
                app.hoverAnchor = null;
                app.hoverPreview = null;
                return campaignCtrl.handlePlace(slot, x, y);
            }
            return commitPlacement(slot, x, y);
        },
        onUndo: () => {
            if (app.mode !== 'campaign') handleUndoRequest();
        },
        onSkillBoardHover: (cell) => {
            if (app.mode === 'campaign' && campaignCtrl) campaignCtrl.handleSkillBoardHover(cell);
        },
        onSkillBoardTap: (x, y) => {
            if (app.mode === 'campaign' && campaignCtrl) campaignCtrl.handleSkillBoardTap(x, y);
        },
        onSkillTrayTap: (slot) => {
            if (app.mode === 'campaign' && campaignCtrl) campaignCtrl.handleSkillTrayTap(slot);
        },
        onSkillTrayHover: (slot) => {
            if (app.mode === 'campaign' && campaignCtrl) campaignCtrl.handleSkillTrayHover?.(slot);
        },
        onSkillCancel: () => {
            if (app.mode === 'campaign' && campaignCtrl) campaignCtrl.handleSkillCancel();
        },
    });

    const blitzClient = new BlitzClient({
        onStatus: (status) => {
            if (status === 'reconnecting') showStageBanner(i18n.t('reconnecting'));
            else if (status === 'connected') hideStageBanner();
        },
        onRoom: (room) => renderBlitzRoom(room),
        onCountdown: (msg) => {
            app.blitz.matchId = msg.matchId;
            app.blitz.seed = msg.seed;
            app.blitz.startsAt = msg.startsAt;
            app.blitz.endsAt = msg.endsAt;
            app.blitz.lockedUntil = msg.startsAt;
            app.blitz.inMatch = true;
            app.blitz.oppScore = 0;
            app.blitz.oppBoardLo = 0;
            app.blitz.oppBoardHi = 0;
            app.blitz.oppLines = 0;
            app.blitz.oppResets = 0;
            app.blitz.lastCountdownSec = -1;
            $('gameOverModal').hidden = true;
            $('blitzLobbyView').hidden = true;
            $('blitzRoomView').hidden = true;
            $('blitzMatchView').hidden = false;
            app.state = core.init(MODE_BLITZ, msg.seed);
            input.clearInteraction();
            syncRenderer();
            renderer.triggerDealSway();
            updateHud();
            startBlitzTick();
        },
        onStart: (msg) => {
            app.blitz.startsAt = msg.startsAt;
            app.blitz.endsAt = msg.endsAt;
            app.blitz.lockedUntil = 0;
            hideStageBanner();
            sound.playCountdown(true);
            syncRenderer();
        },
        onSelfState: (msg) => {
            app.blitz.lockedUntil = msg.lockedUntil || 0;
            app.blitz.endsAt = msg.endsAt || app.blitz.endsAt;
            if (app.blitz.lockedUntil > blitzClient.serverNow()) {
                input.clearInteraction();
            }
            app.state = core.syncBlitz({
                seed: app.blitz.seed,
                boardLo: msg.boardLo,
                boardHi: msg.boardHi,
                score: msg.score,
                streak: msg.streak,
                maxStreak: msg.maxStreak || msg.streak,
                fuse: msg.fuse,
                lines: msg.lines,
                placements: msg.placements || 0,
                trayIndex: msg.trayIndex,
                remainingMask: msg.remainingMask,
                allClears: msg.allClears || 0,
                resets: msg.resets,
            });
            syncRenderer();
            updateHud();
        },
        onOpponentState: (msg) => {
            app.blitz.oppScore = msg.score || 0;
            app.blitz.oppBoardLo = msg.boardLo || 0;
            app.blitz.oppBoardHi = msg.boardHi || 0;
            app.blitz.oppLines = msg.lines || 0;
            app.blitz.oppResets = msg.resets || 0;
            if (msg.nickname) app.blitz.oppName = msg.nickname;
            updateBlitzOppHud();
        },
        onMatchEnd: (msg) => {
            app.blitz.inMatch = false;
            stopBlitzTick();
            hideStageBanner();
            input.clearInteraction();
            showBlitzResultModal(msg);
        },
        onError: (err) => {
            const el = $('blitzError');
            el.textContent = err;
            el.hidden = false;
        },
    });

    function isInputLocked() {
        if (app.mode === 'blitz') {
            if (!app.blitz.inMatch) return true;
            const now = blitzClient.serverNow();
            if (now < app.blitz.startsAt) return true;
            if (now < app.blitz.lockedUntil) return true;
            if (app.blitz.endsAt && now >= app.blitz.endsAt) return true;
        }
        return false;
    }

    function applyTranslations() {
        document.querySelectorAll('[data-i18n]').forEach((el) => {
            const key = el.getAttribute('data-i18n');
            const val = i18n.t(key);
            if (typeof val === 'string') el.textContent = val;
        });
        $('goNickname').placeholder = i18n.t('lbNicknamePlaceholder');
        $('blitzNickname').placeholder = i18n.t('lbPlayer');
        $('joinCodeInput').placeholder = 'K7M4XP';
        $('joinCodeInput').setAttribute('aria-label', i18n.t('roomCodePlaceholder'));
        $('btnLeaderboard')?.setAttribute('aria-label', i18n.t('leaderboard'));
        $('btnSettings')?.setAttribute('aria-label', i18n.t('settings'));
        $('settingsPopover')?.setAttribute('aria-label', i18n.t('settings'));
        $('btnCloseSettings')?.setAttribute('aria-label', i18n.t('close'));
        $('btnCloseLb')?.setAttribute('aria-label', i18n.t('close'));
        $('rendererTag').textContent = i18n.t('rendererTag', renderer.kind);
        if (app.mode === 'daily') {
            $('miniLbTitle').textContent = `${i18n.t('modeDaily')} · ${app.dayKey}`;
        }
        if (app.mode === 'campaign' && campaignCtrl) {
            campaignCtrl.onLangChange();
        } else {
            updateHud();
        }
    }

    function syncRenderer() {
        if (app.mode === 'campaign') {
            if (!app.campaignRenderState) return;
            renderer.setState({
                ...app.campaignRenderState,
                drag: input.drag.active ? input.drag : null,
                selectedSlot: input.selectedSlot,
                ghostAnchor: app.hoverAnchor,
                preview: app.hoverPreview,
                keyboardCursor: input.keyboardCursor,
            });
            return;
        }
        if (!app.state) return;
        if (app.witness.active) {
            const w = app.witness;
            renderer.setState({
                boardLo: w.simBoardLo,
                boardHi: w.simBoardHi,
                cellColors: w.simColors,
                tray: w.simTray,
                trayColors: w.simTrayColors,
                remainingMask: w.simRemaining,
                drag: null,
                selectedSlot: -1,
                witnessHighlightSlot: w.highlightSlot,
                ghostAnchor: w.ghost,
                preview: w.ghost ? { valid: true, lines: 0, clearedRows: 0, clearedCols: 0, clearedMaskLo: 0, clearedMaskHi: 0, allClear: false } : null,
                keyboardCursor: null,
                locked: true,
            });
            return;
        }
        renderer.setState({
            boardLo: app.state.boardLo,
            boardHi: app.state.boardHi,
            cellColors: app.state.cellColors,
            tray: app.state.tray,
            trayColors: app.state.trayColors,
            remainingMask: app.state.remainingMask,
            drag: input.drag.active ? input.drag : null,
            selectedSlot: input.selectedSlot,
            witnessHighlightSlot: -1,
            ghostAnchor: app.hoverAnchor,
            preview: app.hoverPreview,
            keyboardCursor: input.keyboardCursor,
            locked: isInputLocked(),
        });
    }

    function updatePreviewHud() {
        const p = app.hoverPreview && app.hoverPreview.valid ? app.hoverPreview : null;
        const baseEl = $('previewBasePts');
        const multEl = $('previewMultVal');
        const deltaEl = $('scorePreviewDelta');
        const mDeltaEl = $('mScoreDelta');

        if (p) {
            if (p.lines > 0) {
                const base = 100 * p.lines * p.lines;
                baseEl.textContent = `+${base.toLocaleString()}`;
                multEl.textContent = `×${fmtMult(p.nextMultQuarter)}`;
                deltaEl.textContent = p.allClear
                    ? i18n.t('projectedAllClear', p.pointsGained)
                    : i18n.t('projected', p.pointsGained);
            } else {
                baseEl.textContent = `+${p.pointsGained}`;
                multEl.textContent = '';
                deltaEl.textContent = '';
            }
            deltaEl.classList.toggle('is-allclear', p.allClear);
            mDeltaEl.textContent = p.allClear
                ? `+${p.pointsGained.toLocaleString()} ★`
                : `+${p.pointsGained.toLocaleString()}`;
            mDeltaEl.classList.toggle('is-allclear', p.allClear);
        } else {
            baseEl.textContent = '';
            multEl.textContent = '';
            deltaEl.textContent = '';
            deltaEl.classList.remove('is-allclear');
            mDeltaEl.textContent = '';
            mDeltaEl.classList.remove('is-allclear');
        }
        renderFusePips(p);
    }

    function renderFusePips(preview) {
        if (!app.state) return;
        const { fuse, streak, multQuarter } = app.state;
        const willSave = preview && preview.valid && preview.lines > 0;
        const ariaLabel = i18n.t('fuseAria', fuse);

        const updateSet = (container) => {
            container.setAttribute('aria-label', ariaLabel);
            const pips = container.children;
            for (let i = 0; i < 3; i++) {
                const el = pips[i];
                const lit = i < fuse;
                el.classList.toggle('is-lit', lit && !(fuse === 1 && !willSave));
                el.classList.toggle('is-danger', lit && fuse === 1 && !willSave);
                el.classList.toggle('is-preview', !lit && willSave);
            }
        };
        updateSet($('fusePips'));
        updateSet($('mFusePips'));

        const multNum = fmtMult(multQuarter);
        $('multVal').textContent = multNum;
        $('mMultVal').textContent = multNum;

        // Hot multiplier flames at multQuarter >= 9 (x2.25)
        const isHot = multQuarter >= 9;
        $('multPlaque').classList.toggle('is-hot', isHot);
        $('mMultPlaque').classList.toggle('is-hot', isHot);

        $('streakTag').textContent = streak > 0 ? `${i18n.t('streak')} ${streak}` : '';

        const hintEl = $('fuseHint');
        const mHintEl = $('mFuseHint');
        const narrow = window.innerWidth <= 350;
        if (fuse === 1 && streak > 0) {
            hintEl.textContent = i18n.t('clearNextKeep', multNum);
            hintEl.classList.add('is-urgent');
            mHintEl.textContent = narrow ? i18n.t('clearNextShort', multNum) : i18n.t('clearNextKeep', multNum);
        } else if (streak > 0 && fuse > 0) {
            hintEl.textContent = i18n.t('clearWithin', fuse);
            hintEl.classList.remove('is-urgent');
            mHintEl.textContent = `${i18n.t('streak')} ${streak}`;
        } else {
            hintEl.textContent = '';
            hintEl.classList.remove('is-urgent');
            mHintEl.textContent = '';
        }
    }

    function updateHud() {
        if (!app.state) return;
        const score = app.witness.active ? app.witness.savedScore : app.state.score;
        const best = app.mode === 'daily' ? getLocalBest('daily', app.dayKey) : getLocalBest('classic');
        const scoreStr = score.toLocaleString();
        const scoreEl = $('scoreVal');
        scoreEl.textContent = scoreStr;
        scoreEl.classList.toggle('is-compact', scoreStr.length >= 7);
        $('mScoreVal').textContent = scoreStr;
        $('bestVal').textContent = Math.max(best, score).toLocaleString();
        $('mBestVal').textContent = Math.max(best, score).toLocaleString();
        $('linesVal').textContent = String(app.state.totalLines);

        // Keep only ONE live-region announcer for the currently visible HUD
        const isMobile = window.innerWidth <= 1020;
        scoreEl.setAttribute('aria-live', isMobile ? 'off' : 'polite');
        $('mScoreVal').setAttribute('aria-live', isMobile ? 'polite' : 'off');

        // Drive Felt backdrop streak heat
        if (felt) felt.setStreak(app.state.streak);

        const isDaily = app.mode === 'daily';
        $('dailyProgressCell').hidden = !isDaily;
        if (isDaily) {
            const trayNum = Math.min(10, app.state.trayIndex + 1);
            $('dailyTrayLabel').textContent = i18n.t('trayProgress', trayNum, 10);
            $('dailyPlacedVal').textContent = `${app.state.placements}/30`;
        }

        const badges = [$('runStatusBadge'), $('mRunStatusBadge')];
        for (const b of badges) {
            b.classList.remove('is-practice', 'is-offline');
            if (app.mode === 'blitz') {
                b.textContent = 'Blitz 1v1';
            } else if (app.mode === 'stages') {
                b.textContent = `${i18n.t('modeStages')} ${app.stageId}/12`;
            } else if (app.isPractice) {
                b.textContent = i18n.t('practice');
                b.classList.add('is-practice');
            } else if (app.isRanked) {
                b.textContent = i18n.t('ranked');
            } else {
                b.textContent = i18n.t('offline');
                b.classList.add('is-offline');
            }
        }

        const canUndo = (app.mode === 'classic' || app.mode === 'stages') && !app.state.gameOver && !app.stageWon && app.state.undoCount > 0 && !app.witness.active;
        $('btnUndo').disabled = !canUndo;
        $('mBtnUndo').disabled = !canUndo;

        renderGoalAndObjectives();
        renderFusePips(app.hoverPreview);
        if (app.mode === 'blitz') updateBlitzOppHud();
    }

    function spawnFloatCallout(text, xPct = 50, yPct = 40, variant = '') {
        if (isEffectiveReducedMotion()) return;
        const layer = $('floatLayer');
        if (!layer) return;
        const el = document.createElement('div');
        el.className = 'bb-float-callout' + (variant ? ` is-${variant}` : '');
        el.textContent = text;
        el.style.left = `${Math.max(18, Math.min(82, xPct))}%`;
        el.style.top = `${Math.max(14, Math.min(68, yPct))}%`;
        layer.appendChild(el);
        setTimeout(() => el.remove(), 900);
    }

    function renderGoalAndObjectives() {
        const goalBox = $('goalBox');
        const mGoalBox = $('mGoalBox');
        const bountiesPanel = $('bountiesPanel');
        const stagesPanel = $('stagesPanel');

        if (app.mode === 'classic') {
            const ante = getAnteProgress(app.state.score);
            const title = i18n.t('anteLabel', ante.ante, ante.blind);
            const nums = `${app.state.score.toLocaleString()} / ${ante.target.toLocaleString()}`;
            goalBox.hidden = false;
            mGoalBox.hidden = false;
            $('goalTitle').textContent = title;
            $('goalNums').textContent = nums;
            $('goalFill').style.width = `${ante.pct.toFixed(1)}%`;
            $('mGoalTitle').textContent = title;
            $('mGoalNums').textContent = nums;
            $('mGoalFill').style.width = `${ante.pct.toFixed(1)}%`;

            bountiesPanel.hidden = false;
            stagesPanel.hidden = true;
            $('bountyCountPill').textContent = `★ ${getCareerBounties()}`;
            const list = $('bountyList');
            list.innerHTML = '';
            for (const b of app.bounties.active) {
                const cur = Math.min(b.target, app.bounties.valueFor(b.type));
                const pct = Math.min(100, (cur / b.target) * 100);
                const li = document.createElement('li');
                li.className = 'bb-bounty-item';
                const top = document.createElement('div');
                top.className = 'bb-bounty-top';
                const lbl = document.createElement('span');
                lbl.textContent = i18n.lang === 'it' ? b.labelIt : b.labelEn;
                const pr = document.createElement('span');
                pr.className = 'bb-bounty-prog';
                pr.textContent = cur >= b.target ? '✓' : `${cur}/${b.target}`;
                top.append(lbl, pr);
                const bar = document.createElement('div');
                bar.className = 'bb-bounty-bar';
                const fill = document.createElement('span');
                fill.style.width = `${pct.toFixed(1)}%`;
                bar.appendChild(fill);
                li.append(top, bar);
                list.appendChild(li);
            }
        } else if (app.mode === 'stages') {
            const stage = ADVENTURE_STAGES[app.stageId - 1] || ADVENTURE_STAGES[0];
            const prog = evaluateStageProgress(stage, app.state, app.stageStats);
            const stageName = i18n.lang === 'it' ? stage.nameIt : stage.nameEn;
            const title = i18n.t('stageLabel', stage.id, stageName);
            goalBox.hidden = false;
            mGoalBox.hidden = false;
            $('goalTitle').textContent = title;
            $('goalNums').textContent = prog.text;
            $('goalFill').style.width = `${prog.pct.toFixed(1)}%`;
            $('mGoalTitle').textContent = title;
            $('mGoalNums').textContent = prog.text;
            $('mGoalFill').style.width = `${prog.pct.toFixed(1)}%`;

            bountiesPanel.hidden = true;
            stagesPanel.hidden = false;
            $('stageGoalDesc').textContent = i18n.lang === 'it' ? stage.goalIt : stage.goalEn;
            const totalStars = Object.values(app.stageProgress.stars || {}).reduce((a, b) => a + Number(b || 0), 0);
            $('stageStarsTotal').textContent = `★ ${totalStars}/36`;
            const grid = $('stageGrid');
            grid.innerHTML = '';
            for (const stg of ADVENTURE_STAGES) {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'bb-stage-tile' + (stg.id === app.stageId ? ' is-current' : '');
                const unlocked = stg.id <= (app.stageProgress.unlocked || 1);
                btn.disabled = !unlocked;
                const stars = Number(app.stageProgress.stars?.[stg.id] || 0);
                const num = document.createElement('span');
                num.textContent = unlocked ? String(stg.id) : '🔒';
                const stSpan = document.createElement('span');
                stSpan.className = 'bb-stage-stars';
                stSpan.textContent = stars > 0 ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : unlocked ? '☆☆☆' : '';
                btn.append(num, stSpan);
                if (unlocked) {
                    btn.addEventListener('click', () => startStage(stg.id));
                }
                grid.appendChild(btn);
            }
        } else {
            goalBox.hidden = true;
            mGoalBox.hidden = true;
            bountiesPanel.hidden = true;
            stagesPanel.hidden = true;
        }
    }

    function commitPlacement(slot, x, y) {
        if (!app.state || app.state.gameOver || isInputLocked() || app.witness.active) return false;
        const prevStreak = app.state.streak;
        const prevMult = app.state.multQuarter;
        const prevTrayIdx = app.state.trayIndex;
        const piece = core.pieces[app.state.tray[slot]];
        const prevColors = new Uint8Array(app.state.cellColors);

        let placedMaskLo = 0;
        let placedMaskHi = 0;
        if (piece) {
            for (const [dx, dy] of piece.coords) {
                const bit = (y + dy) * 8 + (x + dx);
                if (bit < 32) placedMaskLo |= (1 << bit);
                else placedMaskHi |= (1 << (bit - 32));
            }
        }

        const recordUndo = app.mode === 'classic' || app.mode === 'stages';
        const { outcome, state } = core.place(slot, x, y, recordUndo);
        if (!outcome.valid) return false;

        app.state = state;
        app.hoverAnchor = null;
        app.hoverPreview = null;

        if (app.mode === 'blitz') {
            blitzClient.sendPlace(prevTrayIdx, slot, x, y);
        } else {
            app.moves.push([slot, x, y]);
            if (app.mode === 'daily') {
                const idx = Math.min(9, prevTrayIdx);
                app.trayClearIntensity[idx] = Math.max(app.trayClearIntensity[idx] || 0, outcome.allClear ? 4 : outcome.lines);
            } else if (app.mode === 'stages') {
                app.stageStatsHistory.push({ ...app.stageStats });
                if (outcome.lines >= 2) app.stageStats.multi++;
                if (outcome.clearedRows > 0 && outcome.clearedCols > 0) app.stageStats.cross++;
            }
        }

        // Floating world-space score & combo callouts right over the placed anchor!
        const cxPct = 14 + ((x + (piece ? piece.width * 0.5 : 0.5)) / 8) * 72;
        const cyPct = 14 + ((y + (piece ? piece.height * 0.5 : 0.5)) / 8) * 56;
        if (outcome.allClear) {
            spawnFloatCallout(`${i18n.t('allClearPop')} +${outcome.pointsGained.toLocaleString()}`, 50, 34, 'gold');
        } else if (outcome.lines >= 3) {
            const tag = outcome.lines >= 4 ? i18n.t('quadClear') : i18n.t('tripleClear');
            spawnFloatCallout(`${tag} +${outcome.pointsGained.toLocaleString()}`, cxPct, cyPct, 'gold');
        } else if (outcome.lines === 2) {
            spawnFloatCallout(`${i18n.t('doubleClear')} +${outcome.pointsGained.toLocaleString()}`, cxPct, cyPct, 'mult');
        } else if (outcome.lines === 1) {
            spawnFloatCallout(`+${outcome.pointsGained.toLocaleString()}`, cxPct, cyPct, '');
        }

        if (outcome.lines > 0) {
            sound.playClear(outcome.lines, state.streak, outcome.allClear);
        } else {
            sound.playPlace();
            if (prevStreak > 0 && state.streak === 0) sound.playStreakLost();
        }

        // Check Classic Ante milestones & live rotating bounties!
        if (app.mode === 'classic') {
            const nextAnte = getAnteProgress(state.score);
            if (nextAnte.index > app.lastAnteIndex) {
                const clearedAnte = Math.max(1, nextAnte.ante - (nextAnte.blind === 'small' ? 1 : 0));
                app.lastAnteIndex = nextAnte.index;
                sound.playObjective();
                spawnFloatCallout(i18n.t('anteCleared', clearedAnte), 50, 22, 'gold');
            }
            const doneBounties = app.bounties.recordMove(outcome, state);
            if (doneBounties.length > 0) {
                incrementCareerBounties(doneBounties.length);
                sound.playObjective();
                spawnFloatCallout(i18n.t('bountyDoneToast'), 50, 28, 'gold');
            }
        }

        // Tactile Balatro plaque pop choreography (commit only, respects reducedMotion via CSS!)
        if (!isEffectiveReducedMotion()) {
            const ptsEls = [$('ptsPlaque'), $('mPtsPlaque')];
            const multEls = [$('multPlaque'), $('mMultPlaque')];
            if (outcome.allClear) {
                ptsEls.forEach((e) => triggerPlaqueAnim(e, 'is-pop-allclear'));
                multEls.forEach((e) => triggerPlaqueAnim(e, 'is-pop-allclear'));
            } else if (outcome.lines >= 2) {
                ptsEls.forEach((e) => triggerPlaqueAnim(e, 'is-pop-big'));
                multEls.forEach((e) => triggerPlaqueAnim(e, 'is-pop-big'));
            } else if (outcome.lines === 1) {
                ptsEls.forEach((e) => triggerPlaqueAnim(e, 'is-pop'));
                if (state.multQuarter > prevMult) {
                    multEls.forEach((e) => triggerPlaqueAnim(e, 'is-pop-mult'));
                }
            } else {
                ptsEls.forEach((e) => triggerPlaqueAnim(e, 'is-pop-soft'));
            }
        }

        renderer.triggerPlacementEffects({
            placedMaskLo,
            placedMaskHi,
            clearedMaskLo: outcome.clearedMaskLo,
            clearedMaskHi: outcome.clearedMaskHi,
            clearedRows: outcome.clearedRows,
            clearedCols: outcome.clearedCols,
            cellColorsBefore: prevColors,
            lines: outcome.lines,
            streak: state.streak,
            allClear: outcome.allClear,
        });

        if (outcome.trayCompleted && !state.gameOver) {
            renderer.triggerDealSway();
        }

        if (outcome.blitzReset) {
            sound.playReset();
            app.blitz.lockedUntil = blitzClient.serverNow() + 2000;
        }

        if (app.mode === 'classic') {
            saveClassicRun(
                state.gameOver
                    ? null
                    : {
                          seed: state.seed,
                          runId: app.runId,
                          isRanked: app.isRanked,
                          isPractice: app.isPractice,
                          moves: app.moves,
                      }
            );
        } else if (app.mode === 'daily' && !app.isPractice) {
            saveDailyRun({
                dayKey: app.dayKey,
                runId: app.runId,
                completed: state.gameOver,
                moves: app.moves,
                score: state.score,
            });
        }

        syncRenderer();
        updateHud();
        updatePreviewHud();

        // Check Adventure Stage victory!
        if (app.mode === 'stages' && !app.stageWon) {
            const stage = ADVENTURE_STAGES[app.stageId - 1];
            const prog = evaluateStageProgress(stage, state, app.stageStats);
            if (prog.won) {
                app.stageWon = true;
                app.stageStarsEarned = computeStageStars(stage, state.placements);
                app.stageProgress = saveStageVictory(stage.id, app.stageStarsEarned);
                sound.playObjective();
                updateHud();
                showStageResultModal(true);
                return true;
            }
            if (state.gameOver) {
                showStageResultModal(false);
                return true;
            }
        }

        if (state.gameOver && app.mode !== 'blitz' && app.mode !== 'stages') {
            const bestRes = setLocalBest(app.mode, state.score, app.dayKey);
            app.lastNewBestDelta = bestRes.isNew ? bestRes.delta : 0;
            updateHud();
            showSoloGameOverModal();
        }
        return true;
    }

    // --- Mode Startups ---
    async function startClassic({ forceNew = false } = {}) {
        const seq = ++sessionSeq;
        leaveCampaignIfActive();
        stopWitness();
        stopBlitzTick();
        if (blitzClient.roomCode) blitzClient.leaveRoom();
        app.mode = 'classic';
        app.submittedRunId = null;
        $('gameOverModal').hidden = true;
        $('soloRightPanel').hidden = false;
        $('blitzPanel').hidden = true;
        $('mSoloRight').hidden = false;
        $('mBlitzRight').hidden = true;
        hideStageBanner();
        setActiveModeTab('classic');

        const saved = !forceNew ? loadSavedClassic() : null;
        if (saved && saved.seed && Array.isArray(saved.moves) && saved.moves.length > 0) {
            app.state = core.init(MODE_CLASSIC, saved.seed);
            app.bounties.reset();
            app.moves = [];
            let valid = true;
            for (const m of saved.moves) {
                const res = core.place(m[0], m[1], m[2], true);
                if (!res.outcome.valid) { valid = false; break; }
                app.state = res.state;
                app.bounties.recordMove(res.outcome, res.state);
                app.moves.push(m);
            }
            if (valid && !app.state.gameOver) {
                app.runId = saved.runId || null;
                app.isRanked = !!saved.isRanked && !saved.isPractice;
                app.isPractice = !!saved.isPractice;
                app.lastAnteIndex = getAnteProgress(app.state.score).index;
                input.clearInteraction();
                syncRenderer();
                updateHud();
                refreshMiniLeaderboard();
                return;
            }
            saveClassicRun(null);
        }

        const localSeed = randomSeed();
        app.runId = null;
        app.isRanked = false;
        app.isPractice = false;
        app.moves = [];
        app.lastAnteIndex = 0;
        app.bounties.reset();
        app.state = core.init(MODE_CLASSIC, localSeed);
        input.clearInteraction();
        syncRenderer();
        renderer.triggerDealSway();
        updateHud();
        refreshMiniLeaderboard();

        const resp = await requestSession('classic');
        if (
            seq === sessionSeq &&
            resp.ok &&
            resp.data?.runId &&
            typeof resp.data.seed === 'number' &&
            app.mode === 'classic' &&
            app.moves.length === 0 &&
            !app.isPractice &&
            !input.drag.active &&
            input.selectedSlot < 0
        ) {
            app.runId = resp.data.runId;
            app.isRanked = true;
            app.state = core.init(MODE_CLASSIC, resp.data.seed >>> 0);
            syncRenderer();
            updateHud();
        }
    }

    function startStage(stageId = app.stageProgress.unlocked || 1) {
        sessionSeq++;
        leaveCampaignIfActive();
        stopWitness();
        stopBlitzTick();
        if (blitzClient.roomCode) blitzClient.leaveRoom();
        app.mode = 'stages';
        app.stageId = Math.max(1, Math.min(ADVENTURE_STAGES.length, stageId));
        app.stageStats = { multi: 0, cross: 0 };
        app.stageStatsHistory = [];
        app.stageWon = false;
        app.stageStarsEarned = 0;
        app.runId = null;
        app.isRanked = false;
        app.isPractice = false;
        app.moves = [];
        $('gameOverModal').hidden = true;
        $('soloRightPanel').hidden = true;
        $('blitzPanel').hidden = true;
        $('mSoloRight').hidden = false;
        $('mBlitzRight').hidden = true;
        hideStageBanner();
        setActiveModeTab('stages');

        const stage = ADVENTURE_STAGES[app.stageId - 1];
        app.state = core.initCustom(stage.seed, stage.board[0], stage.board[1]);
        input.clearInteraction();
        syncRenderer();
        renderer.triggerDealSway();
        updateHud();
    }

    function showStageResultModal(won) {
        input.clearInteraction();
        const stage = ADVENTURE_STAGES[app.stageId - 1];
        const st = app.state;
        const name = i18n.lang === 'it' ? stage.nameIt : stage.nameEn;
        $('goTitle').textContent = won
            ? `${i18n.t('stageVictory')} · ${i18n.t('stageLabel', stage.id, name)}`
            : `${i18n.t('stageFailed')} · ${i18n.t('stageLabel', stage.id, name)}`;
        $('goScore').textContent = won ? '★'.repeat(app.stageStarsEarned) + '☆'.repeat(3 - app.stageStarsEarned) : st.score.toLocaleString();
        $('goNewBest').hidden = true;
        $('goReason').textContent = won
            ? (stage.id === ADVENTURE_STAGES.length ? i18n.t('allStagesDone') : `${st.score.toLocaleString()} pts · ${st.placements} moves`)
            : (i18n.lang === 'it' ? stage.goalIt : stage.goalEn);
        $('goStats').textContent = `${st.totalLines} ${i18n.t('lines')} · Max ×${fmtMult(Math.min(12, 4 + Math.max(0, st.maxStreak - 1)))}`;
        $('goSubmitForm').hidden = true;
        $('goSubmitStatus').hidden = true;
        $('btnGoSolution').hidden = won || st.dealStatus !== DEAL_WITNESSED || st.remainingMask === 0b111;
        $('btnGoPlayAgain').disabled = false;
        $('btnGoPlayAgain').textContent = won && stage.id < ADVENTURE_STAGES.length ? i18n.t('nextStage') : i18n.t('retryStage');
        $('gameOverModal').hidden = false;
    }

    async function startDaily({ forcePractice = false } = {}) {
        const seq = ++sessionSeq;
        leaveCampaignIfActive();
        stopWitness();
        stopBlitzTick();
        if (blitzClient.roomCode) blitzClient.leaveRoom();
        app.mode = 'daily';
        app.dayKey = getUtcDayKey();
        app.submittedRunId = null;
        app.trayClearIntensity = new Array(10).fill(0);
        $('gameOverModal').hidden = true;
        $('soloRightPanel').hidden = false;
        $('blitzPanel').hidden = true;
        $('mSoloRight').hidden = false;
        $('mBlitzRight').hidden = true;
        hideStageBanner();
        setActiveModeTab('daily');

        const daySeed = dayKeyToSeed(app.dayKey);
        const saved = loadSavedDaily(app.dayKey);

        app.runId = null;
        app.isRanked = false;
        app.isPractice = forcePractice || !!(saved && saved.completed);
        app.dailyRankedDone = !!(saved && saved.completed);
        app.moves = [];
        app.state = core.init(MODE_DAILY, daySeed);

        if (!forcePractice && saved && !saved.completed && Array.isArray(saved.moves) && saved.moves.length > 0) {
            for (const m of saved.moves) {
                const prevTrayIdx = app.state.trayIndex;
                const res = core.place(m[0], m[1], m[2], false);
                if (!res.outcome.valid) break;
                const idx = Math.min(9, prevTrayIdx);
                app.trayClearIntensity[idx] = Math.max(
                    app.trayClearIntensity[idx] || 0,
                    res.outcome.allClear ? 4 : res.outcome.lines
                );
                app.state = res.state;
                app.moves.push(m);
            }
            app.runId = saved.runId || null;
            app.isRanked = !!app.runId;
        }

        input.clearInteraction();
        syncRenderer();
        renderer.triggerDealSway();
        updateHud();
        refreshMiniLeaderboard();

        if (!app.isPractice && !app.runId) {
            const resp = await requestSession('daily', app.dayKey);
            if (seq === sessionSeq && resp.ok && app.mode === 'daily' && !app.isPractice) {
                if (resp.data.alreadyCompleted) {
                    app.isPractice = true;
                    app.dailyRankedDone = true;
                    app.isRanked = false;
                } else if (resp.data.runId) {
                    app.runId = resp.data.runId;
                    app.isRanked = true;
                }
                updateHud();
            }
        }
    }

    function openBlitzMode(autoJoinCode = '') {
        sessionSeq++;
        leaveCampaignIfActive();
        stopWitness();
        stopBlitzTick();
        if (blitzClient.roomCode) blitzClient.leaveRoom();
        app.mode = 'blitz';
        app.blitz.inMatch = false;
        hideStageBanner();
        $('gameOverModal').hidden = true;
        $('soloRightPanel').hidden = true;
        $('blitzPanel').hidden = false;
        $('mSoloRight').hidden = true;
        $('mBlitzRight').hidden = false;
        $('blitzLobbyView').hidden = false;
        $('blitzRoomView').hidden = true;
        $('blitzMatchView').hidden = true;
        $('blitzError').hidden = true;
        $('blitzNickname').value = getNickname();
        setActiveModeTab('blitz');

        app.state = core.init(MODE_BLITZ, randomSeed());
        input.clearInteraction();
        syncRenderer();
        updateHud();

        if (autoJoinCode) {
            $('joinCodeInput').value = autoJoinCode;
            blitzClient.joinRoom(autoJoinCode, getNickname() || 'Player');
        }
    }

    function setActiveModeTab(mode) {
        document.querySelectorAll('.bb-mode-btn').forEach((btn) => {
            const active = btn.dataset.mode === mode;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', String(active));
        });
    }

    // --- Undo with Practice Opt-Out ---
    function handleUndoRequest() {
        if ((app.mode !== 'classic' && app.mode !== 'stages') || !app.state || app.state.gameOver || app.stageWon || app.state.undoCount === 0) return;
        if (app.mode === 'classic' && !app.isPractice) {
            input.clearInteraction();
            $('undoWarnModal').hidden = false;
            return;
        }
        performUndo();
    }

    function performUndo() {
        const res = core.undo();
        if (!res.ok) return;
        app.state = res.state;
        if (app.moves.length > 0) app.moves.pop();
        if (app.mode === 'stages' && app.stageStatsHistory.length > 0) {
            app.stageStats = app.stageStatsHistory.pop();
        }
        input.clearInteraction();
        if (app.mode === 'classic') {
            saveClassicRun({
                seed: app.state.seed,
                runId: null,
                isRanked: false,
                isPractice: true,
                moves: app.moves,
            });
        }
        syncRenderer();
        updateHud();
        sound.playCancel();
    }

    // --- Game Over & Witness Solution Replay ---
    function showSoloGameOverModal() {
        input.clearInteraction();
        const st = app.state;
        const isDaily = app.mode === 'daily';
        $('goTitle').textContent = isDaily ? i18n.t('dailyComplete') : i18n.t('gameOver');
        $('goScore').textContent = st.score.toLocaleString();

        const nb = $('goNewBest');
        if (app.lastNewBestDelta > 0) {
            nb.textContent = i18n.t('newBest', app.lastNewBestDelta);
            nb.hidden = false;
        } else {
            nb.hidden = true;
        }

        const reasonEl = $('goReason');
        if (isDaily && st.placements === 30) reasonEl.textContent = '30/30 Cleared';
        else if (st.dealStatus === DEAL_PROVEN_IMPOSSIBLE) reasonEl.textContent = i18n.t('boardFullProven');
        else reasonEl.textContent = i18n.t('noMovesLeft');

        const maxMult = fmtMult(Math.min(12, 4 + Math.max(0, st.maxStreak - 1)));
        const acPart = st.allClears > 0 ? ` · ${st.allClears} ${i18n.t('allClears')}` : '';
        $('goStats').textContent = `${st.totalLines} ${i18n.t('lines')} · Max ×${maxMult}${acPart}`;

        const solBtn = $('btnGoSolution');
        if (app.mode === 'classic' && st.dealStatus === DEAL_WITNESSED && st.remainingMask !== 0b111) {
            solBtn.textContent = i18n.t('seeOneSolution');
            solBtn.hidden = false;
        } else if (app.mode === 'daily') {
            solBtn.textContent = i18n.t('watchFullSolution');
            solBtn.hidden = false;
        } else {
            solBtn.hidden = true;
        }

        $('btnGoPlayAgain').disabled = false;
        $('btnGoPlayAgain').textContent = isDaily ? i18n.t('practiceDaily') : i18n.t('playAgain');

        const form = $('goSubmitForm');
        const statusEl = $('goSubmitStatus');
        statusEl.hidden = true;
        if (app.isRanked && !app.isPractice && app.runId && app.submittedRunId !== app.runId) {
            $('goNickname').value = getNickname();
            form.hidden = false;
        } else {
            form.hidden = true;
        }

        $('gameOverModal').hidden = false;
    }

    function startWitnessReplay() {
        $('gameOverModal').hidden = true;
        const w = app.witness;
        stopWitness();
        w.active = true;
        w.savedScore = app.state.score;
        w.savedBoardLo = app.state.boardLo;
        w.savedBoardHi = app.state.boardHi;
        w.savedColors = new Uint8Array(app.state.cellColors);
        w.savedTray = [...app.state.tray];
        w.savedTrayColors = [...app.state.trayColors];
        w.savedRemaining = app.state.remainingMask;

        if (app.mode === 'daily') {
            const info = core.dailyInfo(dayKeyToSeed(app.dayKey));
            w.isDailyFull = true;
            w.dailyTrays = info.trays;
            w.dailyColors = info.colors;
            w.steps = info.witness;
            $('witnessTitle').textContent = i18n.t('dailySolutionLabel');
        } else {
            w.isDailyFull = false;
            w.steps = app.state.witness.map((s) => ({ ...s }));
            $('witnessTitle').textContent = i18n.t('solutionLabel');
        }

        resetWitnessPlayback();
        $('witnessBar').hidden = false;
        updateHud();
    }

    function resetWitnessPlayback() {
        const w = app.witness;
        clearTimeout(w.timer);
        w.stepIdx = 0;
        if (w.isDailyFull) {
            w.simBoardLo = 0;
            w.simBoardHi = 0;
            w.simColors = new Uint8Array(64);
            w.simTray = [...w.dailyTrays[0]];
            w.simTrayColors = [...w.dailyColors[0]];
            w.simRemaining = 0b111;
        } else {
            w.simBoardLo = app.state.trayStartBoardLo;
            w.simBoardHi = app.state.trayStartBoardHi;
            w.simColors = new Uint8Array(app.state.trayStartColors);
            w.simTray = [...w.savedTray];
            w.simTrayColors = [...w.savedTrayColors];
            w.simRemaining = 0b111;
        }
        w.highlightSlot = -1;
        w.ghost = null;
        $('witnessStepText').textContent = `Step 0 / ${w.steps.length}`;
        syncRenderer();
        w.timer = setTimeout(() => stepWitness(), 420);
    }

    function stepWitness() {
        const w = app.witness;
        if (!w.active) return;
        clearTimeout(w.timer);
        if (w.stepIdx >= w.steps.length) return;

        const step = w.steps[w.stepIdx];
        w.highlightSlot = step.slot;
        const pid = w.simTray[step.slot];
        const cIdx = w.simTrayColors[step.slot];
        w.ghost = { slot: step.slot, pieceId: pid, colorIdx: cIdx, x: step.x, y: step.y };
        syncRenderer();

        w.timer = setTimeout(() => {
            if (!w.active) return;
            const p = core.pieces[pid];
            let lo = w.simBoardLo;
            let hi = w.simBoardHi;
            for (const [dx, dy] of p.coords) {
                const bit = (step.y + dy) * 8 + (step.x + dx);
                if (bit < 32) lo |= (1 << bit);
                else hi |= (1 << (bit - 32));
                w.simColors[bit] = cIdx;
            }
            let clearLo = 0;
            let clearHi = 0;
            for (let r = 0; r < 8; r++) {
                let full = true;
                for (let c = 0; c < 8; c++) {
                    const bit = r * 8 + c;
                    if (!(bit < 32 ? (lo >>> bit) & 1 : (hi >>> (bit - 32)) & 1)) { full = false; break; }
                }
                if (full) {
                    for (let c = 0; c < 8; c++) {
                        const bit = r * 8 + c;
                        if (bit < 32) clearLo |= (1 << bit); else clearHi |= (1 << (bit - 32));
                    }
                }
            }
            for (let c = 0; c < 8; c++) {
                let full = true;
                for (let r = 0; r < 8; r++) {
                    const bit = r * 8 + c;
                    if (!(bit < 32 ? (lo >>> bit) & 1 : (hi >>> (bit - 32)) & 1)) { full = false; break; }
                }
                if (full) {
                    for (let r = 0; r < 8; r++) {
                        const bit = r * 8 + c;
                        if (bit < 32) clearLo |= (1 << bit); else clearHi |= (1 << (bit - 32));
                    }
                }
            }
            w.simBoardLo = (lo & ~clearLo) >>> 0;
            w.simBoardHi = (hi & ~clearHi) >>> 0;
            w.simRemaining &= ~(1 << step.slot);
            w.stepIdx++;
            w.ghost = null;
            w.highlightSlot = -1;

            if (w.isDailyFull && w.simRemaining === 0 && w.stepIdx < w.steps.length) {
                const nextTray = Math.floor(w.stepIdx / 3);
                w.simTray = [...w.dailyTrays[nextTray]];
                w.simTrayColors = [...w.dailyColors[nextTray]];
                w.simRemaining = 0b111;
            }

            $('witnessStepText').textContent = `Step ${w.stepIdx} / ${w.steps.length}`;
            sound.playPlace();
            syncRenderer();

            if (w.stepIdx < w.steps.length) {
                w.timer = setTimeout(() => stepWitness(), w.isDailyFull ? 320 : 650);
            }
        }, w.isDailyFull ? 260 : 480);
    }

    function stopWitness() {
        const w = app.witness;
        clearTimeout(w.timer);
        if (!w.active) return;
        w.active = false;
        w.highlightSlot = -1;
        w.ghost = null;
        $('witnessBar').hidden = true;
        syncRenderer();
        updateHud();
    }

    // --- Blitz Duel UI Helpers ---
    function renderBlitzRoom(room) {
        $('blitzError').hidden = true;
        $('blitzLobbyView').hidden = true;
        $('blitzRoomView').hidden = false;
        $('blitzMatchView').hidden = true;
        $('roomCodeDisplay').textContent = room.code;

        const tallyEl = $('sessionTally');
        if (room.tally && room.players && room.players.length === 2) {
            const [p0, p1] = room.players;
            tallyEl.textContent = `${p0.nickname} ${room.tally[0]} – ${room.tally[1]} ${p1.nickname}`;
            tallyEl.hidden = false;
        } else {
            tallyEl.hidden = true;
        }

        const list = $('roomPlayersList');
        list.innerHTML = '';
        let selfReady = false;
        for (const p of room.players || []) {
            if (p.isSelf) selfReady = !!p.ready;
            else app.blitz.oppName = p.nickname;
            const row = document.createElement('div');
            row.className = 'bb-player-row';
            const nameSpan = document.createElement('span');
            nameSpan.textContent = p.isSelf ? `${p.nickname} (${i18n.t('you')})` : p.nickname;
            const statusSpan = document.createElement('strong');
            statusSpan.textContent = p.ready ? i18n.t('readyDone') : '…';
            row.append(nameSpan, statusSpan);
            list.appendChild(row);
        }
        if ((room.players || []).length < 2) {
            const wait = document.createElement('p');
            wait.className = 'bb-muted';
            wait.textContent = i18n.t('waitingOpponent');
            list.appendChild(wait);
        }

        const readyBtn = $('btnReady');
        readyBtn.textContent = selfReady ? i18n.t('readyDone') : i18n.t('ready');
        readyBtn.dataset.ready = selfReady ? '1' : '0';
        readyBtn.disabled = (room.players || []).length < 2;
    }

    function updateBlitzOppHud() {
        const myScore = app.state ? app.state.score : 0;
        const diff = myScore - app.blitz.oppScore;
        const diffTxt = diff > 0 ? `+${diff.toLocaleString()}` : diff.toLocaleString();
        $('oppNameLabel').textContent = app.blitz.oppName || i18n.t('opponent');
        $('oppScoreVal').textContent = app.blitz.oppScore.toLocaleString();
        $('oppLinesVal').textContent = `${app.blitz.oppLines} ${i18n.t('lines')}`;
        $('oppResetsVal').textContent = i18n.t('resetsLabel', app.blitz.oppResets);

        for (const el of [$('blitzScoreDiff'), $('mBlitzDiff')]) {
            el.textContent = diffTxt;
            el.classList.toggle('is-ahead', diff > 0);
            el.classList.toggle('is-behind', diff < 0);
        }
        drawMiniBoard($('oppMiniBoard'), app.blitz.oppBoardLo, app.blitz.oppBoardHi, settings.theme);
    }

    function showStageBanner(text) {
        const el = $('stageBanner');
        el.textContent = text;
        el.hidden = false;
    }

    function hideStageBanner() {
        $('stageBanner').hidden = true;
    }

    function startBlitzTick() {
        stopBlitzTick();
        const tick = () => {
            if (!app.blitz.inMatch) return;
            const now = blitzClient.serverNow();
            if (now < app.blitz.startsAt) {
                const sec = Math.ceil((app.blitz.startsAt - now) / 1000);
                showStageBanner(sec > 0 ? String(sec) : 'GO!');
                if (sec !== app.blitz.lastCountdownSec && sec > 0) {
                    app.blitz.lastCountdownSec = sec;
                    sound.playCountdown(false);
                }
            } else if (now < app.blitz.lockedUntil) {
                const remSec = Math.max(0.1, (app.blitz.lockedUntil - now) / 1000);
                showStageBanner(i18n.t('boardResetLock', remSec));
            } else {
                hideStageBanner();
            }

            const remMs = Math.max(0, app.blitz.endsAt - now);
            if (remMs === 0 && input.drag.active) {
                input.clearInteraction();
            }
            const clockStr = fmtClock(remMs);
            for (const el of [$('blitzClock'), $('mBlitzClock')]) {
                el.textContent = clockStr;
                el.classList.toggle('is-low', remMs <= 15000);
            }
        };
        tick();
        app.blitz.tickTimer = setInterval(tick, 100);
    }

    function stopBlitzTick() {
        if (app.blitz.tickTimer) {
            clearInterval(app.blitz.tickTimer);
            app.blitz.tickTimer = 0;
        }
    }

    function showBlitzResultModal(msg) {
        const my = msg.self || { score: app.state.score, lines: app.state.totalLines, resets: app.state.resets };
        const opp = msg.opponent || { nickname: app.blitz.oppName, score: app.blitz.oppScore, lines: app.blitz.oppLines, resets: app.blitz.oppResets };
        let headline = i18n.t('duelDraw');
        if (msg.reason === 'forfeit' && msg.result === 'win') headline = i18n.t('duelForfeit');
        else if (msg.result === 'win') headline = i18n.t('duelWin');
        else if (msg.result === 'loss') headline = i18n.t('duelLoss');

        $('goTitle').textContent = headline;
        $('goScore').textContent = `${my.score.toLocaleString()} – ${opp.score.toLocaleString()}`;
        $('goNewBest').hidden = true;
        $('goReason').textContent = msg.tally ? `${i18n.t('you')} ${msg.tally.self} – ${msg.tally.opponent} ${opp.nickname}` : '';
        $('goStats').textContent = `${my.lines} ${i18n.t('lines')} (${i18n.t('resetsLabel', my.resets)}) vs ${opp.lines} ${i18n.t('lines')} (${i18n.t('resetsLabel', opp.resets)})`;
        $('goSubmitForm').hidden = true;
        $('goSubmitStatus').hidden = true;
        $('btnGoSolution').hidden = true;
        $('btnGoPlayAgain').disabled = false;
        $('btnGoPlayAgain').textContent = i18n.t('rematch');
        $('gameOverModal').hidden = false;
    }

    // --- Leaderboard UI ---
    async function refreshMiniLeaderboard() {
        const seq = ++miniLbSeq;
        const mode = app.mode === 'daily' ? 'daily' : 'classic';
        $('miniLbTitle').textContent = mode === 'daily' ? `${i18n.t('modeDaily')} · ${app.dayKey}` : i18n.t('todayTop');
        const list = $('miniLbList');
        const resp = await fetchLeaderboard({ mode, period: 'today', dayKey: app.dayKey });
        if (seq !== miniLbSeq) return;
        list.innerHTML = '';
        if (!resp.ok || !Array.isArray(resp.data.rows) || resp.data.rows.length === 0) {
            const li = document.createElement('li');
            li.className = 'bb-muted';
            li.textContent = resp.ok ? i18n.t('lbEmpty') : i18n.t('lbOfflineNote');
            list.appendChild(li);
            return;
        }
        resp.data.rows.slice(0, 5).forEach((row, idx) => {
            const li = document.createElement('li');
            const rSpan = document.createElement('span');
            rSpan.className = 'bb-rank-num';
            rSpan.textContent = `#${row.rank ?? idx + 1}`;
            const nSpan = document.createElement('span');
            nSpan.className = 'bb-rank-name';
            nSpan.textContent = row.name;
            const sSpan = document.createElement('span');
            sSpan.className = 'bb-rank-score';
            sSpan.textContent = Number(row.score).toLocaleString();
            li.append(rSpan, nSpan, sSpan);
            list.appendChild(li);
        });
    }

    async function loadFullLeaderboard() {
        const seq = ++fullLbSeq;
        const body = $('lbTableBody');
        const meBox = $('lbMeBox');
        const footer = $('lbFooterMsg');
        body.innerHTML = '<tr><td colspan="4" class="bb-muted">…</td></tr>';
        meBox.hidden = true;
        footer.textContent = '';

        const resp = await fetchLeaderboard({
            mode: app.lbMode,
            period: app.lbPeriod,
            dayKey: app.dayKey,
        });
        if (seq !== fullLbSeq) return;
        body.innerHTML = '';
        if (!resp.ok) {
            body.innerHTML = `<tr><td colspan="4" class="bb-muted">${i18n.t('lbOfflineNote')}</td></tr>`;
            return;
        }
        const rows = resp.data.rows || [];
        if (rows.length === 0) {
            body.innerHTML = `<tr><td colspan="4" class="bb-muted">${i18n.t('lbEmpty')}</td></tr>`;
            return;
        }
        for (const r of rows) {
            const tr = document.createElement('tr');
            if (r.isMe) tr.classList.add('is-me');
            const tdRank = document.createElement('td');
            tdRank.textContent = `#${r.rank}`;
            const tdName = document.createElement('td');
            tdName.textContent = r.name;
            const tdScore = document.createElement('td');
            tdScore.textContent = Number(r.score).toLocaleString();
            const tdMeta = document.createElement('td');
            const maxM = fmtMult(Math.min(12, 4 + Math.max(0, (r.maxStreak || 1) - 1)));
            tdMeta.textContent = app.lbMode === 'daily' ? `${r.placements || 0}/30 · ×${maxM}` : `${r.lines || 0}L · ×${maxM}`;
            tr.append(tdRank, tdName, tdScore, tdMeta);
            body.appendChild(tr);
        }
        if (resp.data.me) {
            const me = resp.data.me;
            meBox.textContent = `${i18n.t('lbYourRank')}: #${me.rank} / ${resp.data.totalPlayers} · ${me.name} · ${Number(me.score).toLocaleString()}`;
            meBox.hidden = false;
        }
    }

    function buildShareText() {
        const st = app.state;
        const maxM = fmtMult(Math.min(12, 4 + Math.max(0, st.maxStreak - 1)));
        if (app.mode === 'daily') {
            const glyphs = app.trayClearIntensity
                .slice(0, 10)
                .map((v) => (v >= 4 ? '🟨' : v >= 2 ? '🟦' : v >= 1 ? '🟩' : '⬜'))
                .join('');
            return `Block Blaster Daily ${app.dayKey} — ${st.score.toLocaleString()} pts | ${st.placements}/30 | Max ×${maxM}${st.allClears ? ` | ${st.allClears} All Clear` : ''}\n${glyphs}\nhttps://www.davidemattioli.net/block-blaster/`;
        }
        if (app.mode === 'stages') {
            const stars = app.stageWon ? ` ${'★'.repeat(app.stageStarsEarned)}${'☆'.repeat(3 - app.stageStarsEarned)}` : '';
            return `Block Blaster Stage ${app.stageId}/12${stars} — ${st.score.toLocaleString()} pts | ${st.totalLines} lines | Max ×${maxM}\nhttps://www.davidemattioli.net/block-blaster/`;
        }
        if (app.mode === 'blitz') {
            return `Block Blaster Blitz 1v1 — ${st.score.toLocaleString()} – ${app.blitz.oppScore.toLocaleString()} | ${st.totalLines} lines\nhttps://www.davidemattioli.net/block-blaster/`;
        }
        return `Block Blaster Classic — ${st.score.toLocaleString()} pts | ${st.totalLines} lines | Max ×${maxM}\nhttps://www.davidemattioli.net/block-blaster/`;
    }

    // --- Event Bindings ---
    document.querySelectorAll('.bb-mode-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            const m = btn.dataset.mode;
            if (m === 'classic') startClassic();
            else if (m === 'campaign') openCampaignMode();
            else if (m === 'stages') startStage(app.stageProgress.unlocked || 1);
            else if (m === 'daily') startDaily();
            else if (m === 'blitz') openBlitzMode();
        });
    });

    $('btnUndo').addEventListener('click', handleUndoRequest);
    $('mBtnUndo').addEventListener('click', handleUndoRequest);
    $('btnUndoCancel').addEventListener('click', () => { $('undoWarnModal').hidden = true; });
    $('btnUndoConfirm').addEventListener('click', () => {
        $('undoWarnModal').hidden = true;
        app.isPractice = true;
        app.isRanked = false;
        app.runId = null;
        performUndo();
    });

    const restartHandler = () => {
        if (app.mode === 'classic') startClassic({ forceNew: true });
        else if (app.mode === 'stages') startStage(app.stageId);
        else if (app.mode === 'daily') startDaily({ forcePractice: app.dailyRankedDone });
        else openBlitzMode();
    };
    $('btnNewRun').addEventListener('click', restartHandler);
    $('mBtnNewRun').addEventListener('click', restartHandler);

    $('btnGoPlayAgain').addEventListener('click', () => {
        if (app.mode === 'blitz') {
            blitzClient.requestRematch();
            $('btnGoPlayAgain').textContent = i18n.t('rematchWaiting');
            $('btnGoPlayAgain').disabled = true;
            setTimeout(() => { $('btnGoPlayAgain').disabled = false; }, 1200);
        } else if (app.mode === 'stages') {
            if (app.stageWon && app.stageId < ADVENTURE_STAGES.length) startStage(app.stageId + 1);
            else startStage(app.stageId);
        } else if (app.mode === 'daily') {
            startDaily({ forcePractice: true });
        } else {
            startClassic({ forceNew: true });
        }
    });

    $('btnGoSolution').addEventListener('click', startWitnessReplay);
    $('btnWitnessStep').addEventListener('click', stepWitness);
    $('btnWitnessReplay').addEventListener('click', resetWitnessPlayback);
    $('btnWitnessClose').addEventListener('click', () => {
        stopWitness();
        if (app.mode === 'stages') showStageResultModal(app.stageWon);
        else showSoloGameOverModal();
    });

    $('btnGoShare').addEventListener('click', async () => {
        const text = buildShareText();
        try {
            await navigator.clipboard.writeText(text);
            $('btnGoShare').textContent = i18n.t('copied');
            setTimeout(() => { $('btnGoShare').textContent = i18n.t('share'); }, 1800);
        } catch {}
    });

    $('goSubmitForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const nick = $('goNickname').value.trim();
        if (!nick || !app.runId) return;
        setNickname(nick);
        $('btnSubmitScore').disabled = true;
        const resp = await submitVerifiedScore({ runId: app.runId, nickname: nick, moves: app.moves });
        $('btnSubmitScore').disabled = false;
        const stEl = $('goSubmitStatus');
        stEl.hidden = false;
        if (resp.ok) {
            app.submittedRunId = app.runId;
            $('goSubmitForm').hidden = true;
            stEl.textContent = resp.data.rank ? `${i18n.t('lbSubmitted')} · #${resp.data.rank}` : i18n.t('lbSubmitted');
            refreshMiniLeaderboard();
        } else {
            stEl.textContent = resp.data?.error || i18n.t('lbOfflineNote');
        }
    });

    const openLb = () => {
        input.clearInteraction();
        app.lbMode = app.mode === 'daily' ? 'daily' : 'classic';
        document.querySelectorAll('#lbModeSeg button').forEach((b) => {
            const act = b.dataset.lbMode === app.lbMode;
            b.classList.toggle('is-active', act);
            b.setAttribute('aria-pressed', String(act));
        });
        $('leaderboardModal').hidden = false;
        loadFullLeaderboard();
    };
    $('btnLeaderboard').addEventListener('click', openLb);
    $('btnOpenFullLb').addEventListener('click', openLb);
    $('btnGoLeaderboard').addEventListener('click', () => {
        $('gameOverModal').hidden = true;
        openLb();
    });
    $('btnCloseLb').addEventListener('click', () => { $('leaderboardModal').hidden = true; });
    $('leaderboardModal').addEventListener('click', (e) => {
        if (e.target === $('leaderboardModal')) $('leaderboardModal').hidden = true;
    });
    $('undoWarnModal').addEventListener('click', (e) => {
        if (e.target === $('undoWarnModal')) $('undoWarnModal').hidden = true;
    });
    $('lbModeSeg').addEventListener('click', (e) => {
        const b = e.target.closest('button[data-lb-mode]');
        if (!b) return;
        app.lbMode = b.dataset.lbMode;
        document.querySelectorAll('#lbModeSeg button').forEach((x) => {
            const act = x === b;
            x.classList.toggle('is-active', act);
            x.setAttribute('aria-pressed', String(act));
        });
        loadFullLeaderboard();
    });
    $('lbPeriodSeg').addEventListener('click', (e) => {
        const b = e.target.closest('button[data-lb-period]');
        if (!b) return;
        app.lbPeriod = b.dataset.lbPeriod;
        document.querySelectorAll('#lbPeriodSeg button').forEach((x) => {
            const act = x === b;
            x.classList.toggle('is-active', act);
            x.setAttribute('aria-pressed', String(act));
        });
        loadFullLeaderboard();
    });
    $('btnRemoveScores').addEventListener('click', async () => {
        const resp = await removeMyScores();
        $('lbFooterMsg').textContent = resp.ok ? i18n.t('lbRemoved') : i18n.t('lbOfflineNote');
        if (resp.ok) {
            loadFullLeaderboard();
            refreshMiniLeaderboard();
        }
    });

    $('btnCreateRoom').addEventListener('click', () => {
        const nick = $('blitzNickname').value.trim() || 'Player';
        setNickname(nick);
        blitzClient.createRoom(nick);
    });
    $('btnJoinRoom').addEventListener('click', () => {
        const nick = $('blitzNickname').value.trim() || 'Player';
        setNickname(nick);
        blitzClient.joinRoom($('joinCodeInput').value, nick);
    });
    $('btnCopyInvite').addEventListener('click', async () => {
        if (!blitzClient.roomCode) return;
        const url = `${location.origin}${location.pathname}?room=${blitzClient.roomCode}`;
        try {
            await navigator.clipboard.writeText(url);
            $('btnCopyInvite').textContent = i18n.t('copied');
            setTimeout(() => { $('btnCopyInvite').textContent = i18n.t('copyInvite'); }, 1800);
        } catch {}
    });
    $('btnReady').addEventListener('click', () => {
        const next = $('btnReady').dataset.ready !== '1';
        blitzClient.setReady(next);
    });
    $('btnLeaveRoom').addEventListener('click', () => {
        blitzClient.leaveRoom();
        openBlitzMode();
    });

    // Mobile Burger Menu Drawer
    function openBurgerDrawer() {
        input.clearInteraction();
        const drawer = $('bbMenuDrawer');
        if (!drawer) return;
        document.querySelectorAll('[data-drawer-mode]').forEach((b) => {
            const act = b.dataset.drawerMode === app.mode;
            b.classList.toggle('is-active', act);
            b.setAttribute('aria-pressed', String(act));
        });
        drawer.hidden = false;
        $('btnBurgerMenu')?.setAttribute('aria-expanded', 'true');
    }

    function closeBurgerDrawer() {
        const drawer = $('bbMenuDrawer');
        if (!drawer) return;
        drawer.hidden = true;
        $('btnBurgerMenu')?.setAttribute('aria-expanded', 'false');
    }

    $('btnBurgerMenu')?.addEventListener('click', () => {
        const drawer = $('bbMenuDrawer');
        if (drawer && !drawer.hidden) closeBurgerDrawer();
        else openBurgerDrawer();
    });
    $('btnCloseDrawer')?.addEventListener('click', closeBurgerDrawer);
    $('bbMenuDrawer')?.addEventListener('click', (e) => {
        if (e.target === $('bbMenuDrawer')) closeBurgerDrawer();
    });
    document.querySelectorAll('[data-drawer-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const m = btn.dataset.drawerMode;
            closeBurgerDrawer();
            if (m === 'classic') startClassic();
            else if (m === 'campaign') openCampaignMode();
            else if (m === 'stages') startStage(app.stageProgress.unlocked || 1);
            else if (m === 'daily') startDaily();
            else if (m === 'blitz') openBlitzMode();
        });
    });
    $('drawerBtnLeaderboard')?.addEventListener('click', () => {
        closeBurgerDrawer();
        openLb();
    });
    $('drawerBtnSettings')?.addEventListener('click', () => {
        closeBurgerDrawer();
        input.clearInteraction();
        $('settingsPopover').hidden = false;
        $('btnSettings').setAttribute('aria-expanded', 'true');
    });

    // Settings popover
    const syncSettingsUi = () => {
        document.querySelectorAll('#themeSeg button').forEach((b) => {
            const act = b.dataset.themeVal === settings.theme;
            b.classList.toggle('is-active', act);
            b.setAttribute('aria-pressed', String(act));
        });
        document.querySelectorAll('#langSeg button').forEach((b) => {
            const act = b.dataset.langVal === settings.lang;
            b.classList.toggle('is-active', act);
            b.setAttribute('aria-pressed', String(act));
        });
        $('optColorblind').checked = !!settings.colorblind;
        $('optSound').checked = !!settings.sound;
        $('optHaptics').checked = !!settings.haptics;
        $('optReducedMotion').checked = !!settings.reducedMotion;
        applyVisualEnvironment(felt, renderer);
    };
    syncSettingsUi();

    const closeSettingsPopover = () => {
        $('settingsPopover').hidden = true;
        $('btnSettings').setAttribute('aria-expanded', 'false');
    };
    $('btnSettings').addEventListener('click', () => {
        const open = $('settingsPopover').hidden;
        if (open) input.clearInteraction();
        $('settingsPopover').hidden = !open;
        $('btnSettings').setAttribute('aria-expanded', String(open));
    });
    $('btnCloseSettings').addEventListener('click', closeSettingsPopover);
    document.addEventListener('pointerdown', (e) => {
        const pop = $('settingsPopover');
        if (pop.hidden) return;
        if (pop.contains(e.target) || $('btnSettings').contains(e.target)) return;
        closeSettingsPopover();
    });
    window.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        if ($('bbMenuDrawer') && !$('bbMenuDrawer').hidden) {
            e.preventDefault();
            closeBurgerDrawer();
            return;
        }
        if (!$('settingsPopover').hidden) {
            e.preventDefault();
            closeSettingsPopover();
            $('btnSettings').focus();
            return;
        }
        if (!$('undoWarnModal').hidden) {
            e.preventDefault();
            $('undoWarnModal').hidden = true;
            return;
        }
        if (!$('leaderboardModal').hidden) {
            e.preventDefault();
            $('leaderboardModal').hidden = true;
            return;
        }
        if (!$('gameOverModal').hidden) {
            e.preventDefault();
            $('gameOverModal').hidden = true;
        }
    });
    $('themeSeg').addEventListener('click', (e) => {
        const b = e.target.closest('button[data-theme-val]');
        if (!b) return;
        settings.theme = b.dataset.themeVal;
        saveSettings(settings);
        syncSettingsUi();
        if (app.mode === 'blitz') updateBlitzOppHud();
        if (app.mode === 'campaign' && campaignCtrl) campaignCtrl.onThemeChange();
    });
    $('langSeg').addEventListener('click', (e) => {
        const b = e.target.closest('button[data-lang-val]');
        if (!b) return;
        settings.lang = b.dataset.langVal;
        saveSettings(settings);
        i18n.setLang(settings.lang);
        syncSettingsUi();
        applyTranslations();
    });
    $('optCrt').addEventListener('change', (e) => {
        settings.crt = e.target.checked;
        saveSettings(settings);
        applyVisualEnvironment(felt, renderer);
    });
    $('optColorblind').addEventListener('change', (e) => {
        settings.colorblind = e.target.checked;
        saveSettings(settings);
        renderer.setOptions({ colorblind: settings.colorblind });
    });
    $('optSound').addEventListener('change', (e) => {
        settings.sound = e.target.checked;
        saveSettings(settings);
        sound.setOptions({ sound: settings.sound });
    });
    $('optHaptics').addEventListener('change', (e) => {
        settings.haptics = e.target.checked;
        saveSettings(settings);
        sound.setOptions({ haptics: settings.haptics });
    });
    $('optReducedMotion').addEventListener('change', (e) => {
        settings.reducedMotion = e.target.checked;
        saveSettings(settings);
        applyVisualEnvironment(felt, renderer);
    });

    reducedMotionMq?.addEventListener?.('change', () => {
        applyVisualEnvironment(felt, renderer);
    });

    const ro = new ResizeObserver(() => {
        renderer.resize();
        input.invalidateRect();
        if (app.mode !== 'campaign') updateHud();
    });
    ro.observe($('stageContainer'));

    applyTranslations();

    const roomParam = params.get('room');
    if (roomParam) openBlitzMode(roomParam);
    else if (params.get('mode') === 'campaign') openCampaignMode();
    else if (params.get('mode') === 'daily') startDaily();
    else startClassic();

    // Initialize low-power fullscreen liquid-swirl felt backdrop AFTER first gameplay render (Astra spec)
    requestAnimationFrame(() => {
        felt = new FeltBackdrop($('feltCanvas'), {
            theme: settings.theme,
            reducedMotion: isEffectiveReducedMotion(),
        });
        if (app.state) felt.setStreak(app.state.streak);
    });
}

boot().catch((err) => {
    console.error('Block Blaster boot failed:', err);
});
