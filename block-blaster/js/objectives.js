// Balatro-style Ante / Blind targets, live rotating Run Bounties, and 12 handcrafted Adventure Stages.
// Zero alteration to Rust WASM scoring rules so Verified Replays remain 100% bit-exact.

function parseBoardPattern(rows) {
    let lo = 0;
    let hi = 0;
    for (let y = 0; y < 8; y++) {
        const line = rows[y] || '........';
        for (let x = 0; x < 8; x++) {
            if (line[x] === '#') {
                const bit = y * 8 + x;
                if (bit < 32) lo |= (1 << bit);
                else hi |= (1 << (bit - 32));
            }
        }
    }
    return [lo >>> 0, hi >>> 0];
}

// --- 1. Balatro Ante / Blind Escalation Ladder (Classic Mode) ---
const ANTE_LADDER = [
    { ante: 1, blind: 'small', target: 500 },
    { ante: 1, blind: 'big', target: 1500 },
    { ante: 1, blind: 'boss', target: 3000 },
    { ante: 2, blind: 'small', target: 5500 },
    { ante: 2, blind: 'big', target: 9000 },
    { ante: 2, blind: 'boss', target: 14000 },
    { ante: 3, blind: 'small', target: 20000 },
    { ante: 3, blind: 'big', target: 30000 },
    { ante: 3, blind: 'boss', target: 45000 },
];

export function getAnteProgress(score) {
    let prev = 0;
    for (let i = 0; i < ANTE_LADDER.length; i++) {
        const step = ANTE_LADDER[i];
        if (score < step.target) {
            return {
                index: i,
                ante: step.ante,
                blind: step.blind,
                prevTarget: prev,
                target: step.target,
                pct: Math.max(0, Math.min(100, ((score - prev) / (step.target - prev)) * 100)),
            };
        }
        prev = step.target;
    }
    // Endless scaling past 45,000
    const extra = score - 45000;
    const stepSize = 20000;
    const k = Math.floor(extra / stepSize);
    const prevTarget = 45000 + k * stepSize;
    const target = prevTarget + stepSize;
    const ante = 4 + Math.floor(k / 3);
    const blind = ['small', 'big', 'boss'][k % 3];
    return {
        index: ANTE_LADDER.length + k,
        ante,
        blind,
        prevTarget,
        target,
        pct: Math.max(0, Math.min(100, ((score - prevTarget) / stepSize) * 100)),
    };
}

// --- 2. Rotating Classic Run Bounties (3 live at all times, auto-refilling on completion) ---
const BOUNTY_POOL = [
    { id: 'lines-3', type: 'lines', target: 3, labelEn: 'Clear 3 lines', labelIt: 'Pulisci 3 linee' },
    { id: 'double-1', type: 'multi', target: 1, labelEn: 'Land a 2+ line clear', labelIt: 'Pulisci 2+ linee insieme' },
    { id: 'streak-3', type: 'streak', target: 3, labelEn: 'Hit ×1.50 Mult (Streak 3)', labelIt: 'Raggiungi ×1.50 (Serie 3)' },
    { id: 'cross-1', type: 'cross', target: 1, labelEn: 'Clear a row & col together', labelIt: 'Pulisci riga e colonna insieme' },
    { id: 'lines-10', type: 'lines', target: 10, labelEn: 'Clear 10 total lines', labelIt: 'Pulisci 10 linee totali' },
    { id: 'streak-5', type: 'streak', target: 5, labelEn: 'Hit ×2.00 Mult (Streak 5)', labelIt: 'Raggiungi ×2.00 (Serie 5)' },
    { id: 'multi-3', type: 'multi', target: 3, labelEn: 'Land 3 multi-line clears', labelIt: 'Fai 3 pulizie multiple' },
    { id: 'trays-8', type: 'trays', target: 8, labelEn: 'Survive to Tray 8', labelIt: 'Arriva al Set 8' },
    { id: 'triple-1', type: 'triple', target: 1, labelEn: 'Clear 3+ lines in one drop', labelIt: 'Pulisci 3+ linee in una mossa' },
    { id: 'hot-6', type: 'streak', target: 6, labelEn: 'Ignite MULT (×2.25 / Streak 6)', labelIt: 'Accendi il MOLT (×2.25)' },
    { id: 'lines-25', type: 'lines', target: 25, labelEn: 'Clear 25 total lines', labelIt: 'Pulisci 25 linee totali' },
    { id: 'allclear-1', type: 'allclear', target: 1, labelEn: 'Score an All Clear', labelIt: 'Fai una Tavola Pulita' },
    { id: 'maxmult-9', type: 'streak', target: 9, labelEn: 'Max out ×3.00 Mult (Streak 9)', labelIt: 'Massimo ×3.00 (Serie 9)' },
    { id: 'lines-50', type: 'lines', target: 50, labelEn: 'Clear 50 total lines', labelIt: 'Pulisci 50 linee totali' },
];

export class RunBountyTracker {
    constructor() {
        this.reset();
    }

    reset() {
        this.stats = {
            lines: 0,
            multi: 0,
            triple: 0,
            cross: 0,
            maxStreak: 0,
            trays: 1,
            allclear: 0,
        };
        this.nextIdx = 3;
        this.active = BOUNTY_POOL.slice(0, 3).map((b) => ({ ...b, done: false }));
        this.completedCount = 0;
    }

    valueFor(type) {
        switch (type) {
            case 'lines': return this.stats.lines;
            case 'multi': return this.stats.multi;
            case 'triple': return this.stats.triple;
            case 'cross': return this.stats.cross;
            case 'streak': return this.stats.maxStreak;
            case 'trays': return this.stats.trays;
            case 'allclear': return this.stats.allclear;
            default: return 0;
        }
    }

    recordMove(outcome, state) {
        this.stats.lines = state.totalLines;
        this.stats.maxStreak = Math.max(this.stats.maxStreak, state.maxStreak);
        this.stats.trays = state.trayIndex + 1;
        this.stats.allclear = state.allClears;
        if (outcome.lines >= 2) this.stats.multi++;
        if (outcome.lines >= 3) this.stats.triple++;
        if (outcome.clearedRows > 0 && outcome.clearedCols > 0) this.stats.cross++;

        const newlyCompleted = [];
        for (let i = 0; i < this.active.length; i++) {
            const b = this.active[i];
            if (!b.done && this.valueFor(b.type) >= b.target) {
                b.done = true;
                this.completedCount++;
                newlyCompleted.push(b);
                // Replace with next uncompleted bounty from pool if available
                if (this.nextIdx < BOUNTY_POOL.length) {
                    const next = { ...BOUNTY_POOL[this.nextIdx++], done: false };
                    if (this.valueFor(next.type) >= next.target) {
                        // Already satisfied; keep looking for an unfinished bounty
                        while (this.nextIdx < BOUNTY_POOL.length) {
                            const cand = { ...BOUNTY_POOL[this.nextIdx++], done: false };
                            if (this.valueFor(cand.type) < cand.target) {
                                this.active[i] = cand;
                                break;
                            }
                        }
                    } else {
                        this.active[i] = next;
                    }
                }
            }
        }
        return newlyCompleted;
    }
}

// --- 3. 12 Handcrafted Adventure Stages (Stages Mode) ---
export const ADVENTURE_STAGES = [
    {
        id: 1,
        seed: 0x51A6E001,
        nameEn: 'Warm-Up',
        nameIt: 'Riscaldamento',
        goalType: 'score',
        goalTarget: 500,
        goalEn: 'Score 500 pts',
        goalIt: 'Raggiungi 500 punti',
        star2: 18, // <= placements for 2 stars
        star3: 12, // <= placements for 3 stars
        board: parseBoardPattern([
            '........',
            '........',
            '........',
            '........',
            '........',
            '........',
            '........',
            '........',
        ]),
    },
    {
        id: 2,
        seed: 0x51A6E002,
        nameEn: 'Center Core',
        nameIt: 'Nucleo Centrale',
        goalType: 'lines',
        goalTarget: 5,
        goalEn: 'Clear 5 lines',
        goalIt: 'Pulisci 5 linee',
        star2: 24,
        star3: 16,
        board: parseBoardPattern([
            '........',
            '........',
            '........',
            '...##...',
            '...##...',
            '........',
            '........',
            '........',
        ]),
    },
    {
        id: 3,
        seed: 0x51A6E003,
        nameEn: 'Twin Pillars',
        nameIt: 'Torri Gemelle',
        goalType: 'score',
        goalTarget: 1200,
        goalEn: 'Score 1,200 pts',
        goalIt: 'Raggiungi 1.200 punti',
        star2: 26,
        star3: 18,
        board: parseBoardPattern([
            '........',
            '.#....#.',
            '.#....#.',
            '.#....#.',
            '.#....#.',
            '.#....#.',
            '.#....#.',
            '........',
        ]),
    },
    {
        id: 4,
        seed: 0x51A6E004,
        nameEn: 'Streak Hunter',
        nameIt: 'Caccia alla Serie',
        goalType: 'streak',
        goalTarget: 4,
        goalEn: 'Reach ×1.75 Mult (Streak 4)',
        goalIt: 'Raggiungi ×1.75 (Serie 4)',
        star2: 22,
        star3: 15,
        board: parseBoardPattern([
            '........',
            '........',
            '........',
            '........',
            '........',
            '..####..',
            '..####..',
            '........',
        ]),
    },
    {
        id: 5,
        seed: 0x51A6E005,
        nameEn: 'Double Trouble',
        nameIt: 'Doppio Colpo',
        goalType: 'multi',
        goalTarget: 2,
        goalEn: 'Land 2 multi-line clears',
        goalIt: 'Fai 2 pulizie multiple (2+ linee)',
        star2: 28,
        star3: 18,
        board: parseBoardPattern([
            '........',
            '........',
            '........',
            '###..###',
            '........',
            '........',
            '###..###',
            '........',
        ]),
    },
    {
        id: 6,
        seed: 0x51A6E006,
        nameEn: 'The Vault',
        nameIt: 'Il Caveau',
        goalType: 'lines',
        goalTarget: 8,
        goalEn: 'Clear 8 lines',
        goalIt: 'Pulisci 8 linee',
        star2: 32,
        star3: 22,
        board: parseBoardPattern([
            '........',
            '.######.',
            '.#....#.',
            '.#....#.',
            '.#....#.',
            '.#....#.',
            '.######.',
            '........',
        ]),
    },
    {
        id: 7,
        seed: 0x51A6E007,
        nameEn: 'Crossfire',
        nameIt: 'Fuoco Incrociato',
        goalType: 'cross_and_score',
        goalTarget: 1500,
        goalEn: '1 Cross-Clear + 1,500 pts',
        goalIt: '1 Incrocio riga+col + 1.500 pt',
        star2: 30,
        star3: 20,
        board: parseBoardPattern([
            '...#....',
            '...#....',
            '...#....',
            '###.####',
            '...#....',
            '...#....',
            '........',
            '........',
        ]),
    },
    {
        id: 8,
        seed: 0x51A6E008,
        nameEn: 'Clean Sweep',
        nameIt: 'Tavola Pulita',
        goalType: 'allclear',
        goalTarget: 1,
        goalEn: 'Score 1 All Clear',
        goalIt: 'Fai 1 Tavola Pulita',
        star2: 20,
        star3: 12,
        board: parseBoardPattern([
            '........',
            '........',
            '........',
            '........',
            '........',
            '........',
            '##.##.##',
            '##.##.##',
        ]),
    },
    {
        id: 9,
        seed: 0x51A6E009,
        nameEn: 'Ignite the Mult',
        nameIt: 'Accendi il Moltiplicatore',
        goalType: 'streak',
        goalTarget: 6,
        goalEn: 'Reach ×2.25 Mult (ON FIRE!)',
        goalIt: 'Raggiungi ×2.25 (IN FIAMME!)',
        star2: 34,
        star3: 24,
        board: parseBoardPattern([
            '........',
            '..####..',
            '........',
            '........',
            '........',
            '........',
            '..####..',
            '........',
        ]),
    },
    {
        id: 10,
        seed: 0x51A6E00A,
        nameEn: 'Diagonal Cut',
        nameIt: 'Taglio Diagonale',
        goalType: 'lines',
        goalTarget: 12,
        goalEn: 'Clear 12 lines',
        goalIt: 'Pulisci 12 linee',
        star2: 42,
        star3: 30,
        board: parseBoardPattern([
            '#.......',
            '.#......',
            '..#.....',
            '...##...',
            '...##...',
            '.....#..',
            '......#.',
            '.......#',
        ]),
    },
    {
        id: 11,
        seed: 0x51A6E00B,
        nameEn: 'Four Corners',
        nameIt: 'Quattro Fortezze',
        goalType: 'score',
        goalTarget: 3500,
        goalEn: 'Score 3,500 pts',
        goalIt: 'Raggiungi 3.500 punti',
        star2: 44,
        star3: 30,
        board: parseBoardPattern([
            '##....##',
            '##....##',
            '........',
            '........',
            '........',
            '........',
            '##....##',
            '##....##',
        ]),
    },
    {
        id: 12,
        seed: 0x51A6E00C,
        nameEn: 'Grand Boss',
        nameIt: 'Boss Finale',
        goalType: 'boss',
        goalTarget: 5000,
        goalLines: 12,
        goalEn: '5,000 pts + 12 lines',
        goalIt: '5.000 punti + 12 linee',
        star2: 56,
        star3: 40,
        board: parseBoardPattern([
            '........',
            '...##...',
            '..#..#..',
            '.#.##.#.',
            '.#.##.#.',
            '..#..#..',
            '...##...',
            '........',
        ]),
    },
];

export function evaluateStageProgress(stage, state, stageStats) {
    switch (stage.goalType) {
        case 'score':
            return {
                cur: state.score,
                target: stage.goalTarget,
                pct: Math.min(100, (state.score / stage.goalTarget) * 100),
                won: state.score >= stage.goalTarget,
                text: `${state.score.toLocaleString()} / ${stage.goalTarget.toLocaleString()}`,
            };
        case 'lines':
            return {
                cur: state.totalLines,
                target: stage.goalTarget,
                pct: Math.min(100, (state.totalLines / stage.goalTarget) * 100),
                won: state.totalLines >= stage.goalTarget,
                text: `${state.totalLines} / ${stage.goalTarget}`,
            };
        case 'streak':
            return {
                cur: state.maxStreak,
                target: stage.goalTarget,
                pct: Math.min(100, (state.maxStreak / stage.goalTarget) * 100),
                won: state.maxStreak >= stage.goalTarget,
                text: `${state.maxStreak} / ${stage.goalTarget}`,
            };
        case 'multi':
            return {
                cur: stageStats.multi,
                target: stage.goalTarget,
                pct: Math.min(100, (stageStats.multi / stage.goalTarget) * 100),
                won: stageStats.multi >= stage.goalTarget,
                text: `${stageStats.multi} / ${stage.goalTarget}`,
            };
        case 'cross_and_score': {
            const scorePct = Math.min(1, state.score / stage.goalTarget);
            const crossPct = stageStats.cross > 0 ? 1 : 0;
            return {
                cur: state.score,
                target: stage.goalTarget,
                pct: (scorePct * 0.6 + crossPct * 0.4) * 100,
                won: state.score >= stage.goalTarget && stageStats.cross >= 1,
                text: `${stageStats.cross >= 1 ? '✓' : '0/1'} Cross · ${state.score.toLocaleString()}/${stage.goalTarget.toLocaleString()}`,
            };
        }
        case 'allclear':
            return {
                cur: state.allClears,
                target: 1,
                pct: state.allClears >= 1 ? 100 : 0,
                won: state.allClears >= 1,
                text: `${state.allClears} / 1`,
            };
        case 'boss': {
            const p1 = Math.min(1, state.score / stage.goalTarget);
            const p2 = Math.min(1, state.totalLines / stage.goalLines);
            return {
                cur: state.score,
                target: stage.goalTarget,
                pct: ((p1 + p2) * 0.5) * 100,
                won: state.score >= stage.goalTarget && state.totalLines >= stage.goalLines,
                text: `${state.score.toLocaleString()}/${stage.goalTarget.toLocaleString()} · ${state.totalLines}/${stage.goalLines}L`,
            };
        }
        default:
            return { cur: 0, target: 1, pct: 0, won: false, text: '' };
    }
}

export function computeStageStars(stage, placements) {
    if (placements <= stage.star3) return 3;
    if (placements <= stage.star2) return 2;
    return 1;
}
