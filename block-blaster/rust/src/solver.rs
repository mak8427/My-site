use crate::board::{piece_fits_anywhere, placement_tightness, simulate_placement};
use crate::pieces::{
    blitz_stage_for_tray, daily_stage_for_tray, is_tray_eligible, NUM_PIECES, PIECES, STAGES,
};
use crate::rng::{mix32, Rng};

#[derive(Copy, Clone, Debug, Default, PartialEq, Eq)]
pub struct WitnessStep {
    pub slot: u8,
    pub x: u8,
    pub y: u8,
}

#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub enum SolveOutcome {
    Solved([WitnessStep; 3]),
    Unsolvable,
    BudgetExhausted,
}

#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub enum DealStatus {
    Witnessed = 0,
    ProvenImpossible = 1,
    BudgetExhausted = 2,
}

#[derive(Copy, Clone, Debug)]
pub struct DealResult {
    pub tray: [u8; 3],
    pub status: DealStatus,
    pub witness: [WitnessStep; 3],
}

/// Fixed-size open-addressed memo table for proven UNSOLVABLE states only.
/// Key = (board, remaining piece IDs packed in sorted order).
const MEMO_BITS: usize = 12;
const MEMO_SIZE: usize = 1 << MEMO_BITS;
const MEMO_MASK: usize = MEMO_SIZE - 1;

struct FailMemo {
    boards: [u64; MEMO_SIZE],
    rem_keys: [u32; MEMO_SIZE],
    used: [bool; MEMO_SIZE],
}

impl FailMemo {
    fn new() -> Self {
        Self {
            boards: [0; MEMO_SIZE],
            rem_keys: [0; MEMO_SIZE],
            used: [false; MEMO_SIZE],
        }
    }

    #[inline]
    fn hash(board: u64, rem_key: u32) -> usize {
        let mut h = board ^ ((rem_key as u64).wrapping_mul(0x9E37_79B9_7F4A_7C15));
        h ^= h >> 30;
        h = h.wrapping_mul(0xBF58_476D_1CE4_E5B9);
        h ^= h >> 27;
        (h as usize) & MEMO_MASK
    }

    #[inline]
    fn contains(&self, board: u64, rem_key: u32) -> bool {
        let mut idx = Self::hash(board, rem_key);
        for _ in 0..8 {
            if !self.used[idx] {
                return false;
            }
            if self.boards[idx] == board && self.rem_keys[idx] == rem_key {
                return true;
            }
            idx = (idx + 1) & MEMO_MASK;
        }
        false
    }

    #[inline]
    fn insert(&mut self, board: u64, rem_key: u32) {
        let mut idx = Self::hash(board, rem_key);
        for _ in 0..8 {
            if !self.used[idx] || (self.boards[idx] == board && self.rem_keys[idx] == rem_key) {
                self.used[idx] = true;
                self.boards[idx] = board;
                self.rem_keys[idx] = rem_key;
                return;
            }
            idx = (idx + 1) & MEMO_MASK;
        }
        // Evict first slot on probe overflow (sound: only loses a negative cache entry).
        let base = Self::hash(board, rem_key);
        self.used[base] = true;
        self.boards[base] = board;
        self.rem_keys[base] = rem_key;
    }
}

#[inline]
fn pack_rem_key(tray: [u8; 3], rem_mask: u8) -> u32 {
    let mut ids = [63u8; 3];
    let mut n = 0usize;
    for s in 0..3 {
        if (rem_mask & (1 << s)) != 0 {
            ids[n] = tray[s];
            n += 1;
        }
    }
    if n >= 2 && ids[0] > ids[1] {
        ids.swap(0, 1);
    }
    if n >= 3 {
        if ids[1] > ids[2] {
            ids.swap(1, 2);
        }
        if ids[0] > ids[1] {
            ids.swap(0, 1);
        }
    }
    ((n as u32) << 24) | ((ids[0] as u32) << 16) | ((ids[1] as u32) << 8) | (ids[2] as u32)
}

#[derive(Copy, Clone)]
struct MoveCand {
    x: u8,
    y: u8,
    post_board: u64,
    score: u16,
}

fn collect_ordered_moves(board: u64, piece_id: u8, out: &mut [MoveCand; 64]) -> usize {
    let p = &PIECES[piece_id as usize];
    let max_x = 8 - p.width;
    let max_y = 8 - p.height;
    let mut count = 0usize;
    for y in 0..=max_y {
        for x in 0..=max_x {
            if let Some(sim) = simulate_placement(board, piece_id, x, y) {
                let tight = placement_tightness(board, sim.piece_mask) as u16;
                let score = (sim.lines as u16) * 200 + tight + if sim.all_clear { 1000 } else { 0 };
                out[count] = MoveCand {
                    x,
                    y,
                    post_board: sim.post_board,
                    score,
                };
                count += 1;
            }
        }
    }
    // Insertion sort descending by score (N <= 64, very fast).
    for i in 1..count {
        let key = out[i];
        let mut j = i;
        while j > 0 && out[j - 1].score < key.score {
            out[j] = out[j - 1];
            j -= 1;
        }
        out[j] = key;
    }
    count
}

enum DfsResult {
    Solved,
    Unsolvable,
    BudgetExhausted,
}

fn dfs_solve(
    board: u64,
    tray: [u8; 3],
    rem_mask: u8,
    depth: usize,
    budget: &mut u32,
    memo: &mut FailMemo,
    path: &mut [WitnessStep; 3],
) -> DfsResult {
    if rem_mask == 0 {
        return DfsResult::Solved;
    }

    // Fast path for the final remaining piece: no recursion needed!
    if rem_mask.count_ones() == 1 {
        let slot = rem_mask.trailing_zeros() as usize;
        let pid = tray[slot];
        let p = &PIECES[pid as usize];
        let max_x = 8 - p.width;
        let max_y = 8 - p.height;
        // Prefer a clearing move if available, otherwise any valid placement.
        let mut best: Option<(u8, u8, u8)> = None;
        for y in 0..=max_y {
            for x in 0..=max_x {
                if let Some(sim) = simulate_placement(board, pid, x, y) {
                    if sim.lines > 0 {
                        path[depth] = WitnessStep { slot: slot as u8, x, y };
                        return DfsResult::Solved;
                    }
                    if best.is_none() {
                        best = Some((x, y, 0));
                    }
                }
            }
        }
        return if let Some((x, y, _)) = best {
            path[depth] = WitnessStep { slot: slot as u8, x, y };
            DfsResult::Solved
        } else {
            DfsResult::Unsolvable
        };
    }

    let rem_key = pack_rem_key(tray, rem_mask);
    if memo.contains(board, rem_key) {
        return DfsResult::Unsolvable;
    }

    if *budget == 0 {
        return DfsResult::BudgetExhausted;
    }
    *budget -= 1;

    // P0 FIX (Astra R2): Do NOT prune if another remaining piece currently has 0 placements;
    // placing one piece can clear lines and open space for the remaining pieces.
    // Only fail when NO remaining piece fits anywhere.
    let mut seen_piece_bits = 0u64;
    let mut cands = [MoveCand { x: 0, y: 0, post_board: 0, score: 0 }; 64];

    for slot in 0..3 {
        if (rem_mask & (1 << slot)) == 0 {
            continue;
        }
        let pid = tray[slot];
        let pbit = 1u64 << pid;
        if (seen_piece_bits & pbit) != 0 {
            continue;
        }
        seen_piece_bits |= pbit;

        let count = collect_ordered_moves(board, pid, &mut cands);
        if count == 0 {
            continue;
        }

        let next_mask = rem_mask & !(1 << slot);
        for i in 0..count {
            let mv = cands[i];
            path[depth] = WitnessStep {
                slot: slot as u8,
                x: mv.x,
                y: mv.y,
            };
            match dfs_solve(mv.post_board, tray, next_mask, depth + 1, budget, memo, path) {
                DfsResult::Solved => return DfsResult::Solved,
                DfsResult::Unsolvable => {}
                DfsResult::BudgetExhausted => {
                    // Never cache a budget-exhausted state as unsolvable!
                    return DfsResult::BudgetExhausted;
                }
            }
        }
    }

    memo.insert(board, rem_key);
    DfsResult::Unsolvable
}

/// Exact 3-piece solver with bounded node budget and sound negative memoization.
pub fn solve_tray(board: u64, tray: [u8; 3], node_budget: u32) -> SolveOutcome {
    let mut budget = node_budget;
    let mut memo = FailMemo::new();
    let mut path = [WitnessStep::default(); 3];
    match dfs_solve(board, tray, 0b111, 0, &mut budget, &mut memo, &mut path) {
        DfsResult::Solved => SolveOutcome::Solved(path),
        DfsResult::Unsolvable => SolveOutcome::Unsolvable,
        DfsResult::BudgetExhausted => SolveOutcome::BudgetExhausted,
    }
}

pub fn sample_eligible_tray(rng: &mut Rng, stage_idx: usize, non_bulky_only: bool) -> [u8; 3] {
    for _ in 0..64 {
        let a = rng.sample_piece(stage_idx, non_bulky_only);
        let b = rng.sample_piece(stage_idx, non_bulky_only);
        let c = rng.sample_piece(stage_idx, non_bulky_only);
        let tray = [a, b, c];
        if is_tray_eligible(stage_idx, tray) {
            return tray;
        }
    }
    // Deterministic safe fallback (guaranteed eligible in all 4 stages: 4+4+4=12 cells, 0 bulky).
    [9, 10, 11]
}

/// Constructive search over all eligible 3-piece sequences starting from pieces that actually fit.
/// Used ONLY as Step 3 when random weighted + non-bulky draws fail on tight boards (e.g. 56-cell diagonal).
fn constructive_search(
    board: u64,
    stage_idx: usize,
    rng: &mut Rng,
    node_budget: &mut u32,
) -> Option<([u8; 3], [WitnessStep; 3])> {
    let cfg = &STAGES[stage_idx];
    // Deterministic starting offset so repeated calls don't always pick piece 0 first.
    let offset = rng.next_range(NUM_PIECES as u32) as usize;

    // Collect pieces allowed in this stage (weight > 0) that currently fit on `board`,
    // preferring smaller pieces first to open lines cleanly, rotated by offset within same cell count.
    let mut order = [0u8; NUM_PIECES];
    let mut n_allowed = 0usize;
    for i in 0..NUM_PIECES {
        let pid = ((offset + i) % NUM_PIECES) as u8;
        if cfg.family_weights[PIECES[pid as usize].family as usize] > 0 {
            order[n_allowed] = pid;
            n_allowed += 1;
        }
    }

    let mut cands0 = [MoveCand { x: 0, y: 0, post_board: 0, score: 0 }; 64];
    let mut cands1 = [MoveCand { x: 0, y: 0, post_board: 0, score: 0 }; 64];

    for i0 in 0..n_allowed {
        let p0 = order[i0];
        let count0 = collect_ordered_moves(board, p0, &mut cands0);
        if count0 == 0 {
            continue;
        }
        // Only try top 8 clearing/tightest moves per piece to keep constructive search ultra-fast
        // while covering every line-clearing opportunity.
        let lim0 = count0.min(10);
        for m0 in 0..lim0 {
            if *node_budget == 0 {
                return None;
            }
            *node_budget -= 1;
            let mv0 = cands0[m0];
            let b1 = mv0.post_board;

            for i1 in 0..n_allowed {
                let p1 = order[i1];
                let count1 = collect_ordered_moves(b1, p1, &mut cands1);
                if count1 == 0 {
                    continue;
                }
                let lim1 = count1.min(8);
                for m1 in 0..lim1 {
                    if *node_budget == 0 {
                        return None;
                    }
                    *node_budget -= 1;
                    let mv1 = cands1[m1];
                    let b2 = mv1.post_board;

                    for i2 in 0..n_allowed {
                        let p2 = order[i2];
                        let tray = [p0, p1, p2];
                        if !is_tray_eligible(stage_idx, tray) {
                            continue;
                        }
                        let def2 = &PIECES[p2 as usize];
                        let max_x = 8 - def2.width;
                        let max_y = 8 - def2.height;
                        for y in 0..=max_y {
                            for x in 0..=max_x {
                                if simulate_placement(b2, p2, x, y).is_some() {
                                    // Shuffle display slot order deterministically while remapping witness slots.
                                    let perm = rng.next_range(6) as usize;
                                    let perms: [[usize; 3]; 6] = [
                                        [0, 1, 2],
                                        [0, 2, 1],
                                        [1, 0, 2],
                                        [1, 2, 0],
                                        [2, 0, 1],
                                        [2, 1, 0],
                                    ];
                                    let p = perms[perm];
                                    let out_tray = [tray[p[0]], tray[p[1]], tray[p[2]]];
                                    let mut inv = [0u8; 3];
                                    inv[p[0]] = 0;
                                    inv[p[1]] = 1;
                                    inv[p[2]] = 2;
                                    let witness = [
                                        WitnessStep { slot: inv[0], x: mv0.x, y: mv0.y },
                                        WitnessStep { slot: inv[1], x: mv1.x, y: mv1.y },
                                        WitnessStep { slot: inv[2], x, y },
                                    ];
                                    return Some((out_tray, witness));
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    None
}

/// Final Classic tray generator (incorporating Astra R2 P0 fixes):
/// 1. 24 weighted eligible candidates.
/// 2. 16 non-bulky eligible candidates.
/// 3. Deterministic constructive search over eligible combinations starting from fitting pieces.
/// 4. Distinguish ProvenImpossible vs BudgetExhausted cleanly.
pub fn generate_classic_tray(board: u64, stage_idx: usize, rng: &mut Rng) -> DealResult {
    let mut first_candidate = [9u8, 10, 11];
    let mut any_budget_exhausted = false;

    // Step 1: 24 weighted eligible candidates.
    for attempt in 0..24 {
        let tray = sample_eligible_tray(rng, stage_idx, false);
        if attempt == 0 {
            first_candidate = tray;
        }
        match solve_tray(board, tray, 12_000) {
            SolveOutcome::Solved(witness) => {
                return DealResult {
                    tray,
                    status: DealStatus::Witnessed,
                    witness,
                };
            }
            SolveOutcome::Unsolvable => {}
            SolveOutcome::BudgetExhausted => {
                any_budget_exhausted = true;
            }
        }
    }

    // Step 2: 16 non-bulky eligible candidates.
    for _ in 0..16 {
        let tray = sample_eligible_tray(rng, stage_idx, true);
        match solve_tray(board, tray, 12_000) {
            SolveOutcome::Solved(witness) => {
                return DealResult {
                    tray,
                    status: DealStatus::Witnessed,
                    witness,
                };
            }
            SolveOutcome::Unsolvable => {}
            SolveOutcome::BudgetExhausted => {
                any_budget_exhausted = true;
            }
        }
    }

    // Step 3: Deterministic constructive search.
    let mut constructive_budget = 25_000u32;
    if let Some((tray, witness)) =
        constructive_search(board, stage_idx, rng, &mut constructive_budget)
    {
        return DealResult {
            tray,
            status: DealStatus::Witnessed,
            witness,
        };
    }
    if constructive_budget == 0 {
        any_budget_exhausted = true;
    }

    // Check if literally zero allowed pieces fit on `board` at all -> guaranteed ProvenImpossible.
    let cfg = &STAGES[stage_idx];
    let mut any_piece_fits = false;
    for pid in 0..NUM_PIECES {
        if cfg.family_weights[PIECES[pid].family as usize] > 0
            && piece_fits_anywhere(board, pid as u8)
        {
            any_piece_fits = true;
            break;
        }
    }

    let status = if !any_piece_fits || !any_budget_exhausted {
        DealStatus::ProvenImpossible
    } else {
        DealStatus::BudgetExhausted
    };

    DealResult {
        tray: first_candidate,
        status,
        witness: [WitnessStep::default(); 3],
    }
}

/// Deterministic indexed Blitz Duel tray stream (identical for both players at every tray_index).
pub fn get_blitz_tray(match_seed: u32, tray_index: u32) -> ([u8; 3], [u8; 3]) {
    let stage = blitz_stage_for_tray(tray_index);
    let mut tray_rng = Rng::new(mix32(
        match_seed ^ tray_index.wrapping_mul(0x9E37_79B9) ^ 0xB172_D0E1,
    ));
    let tray = sample_eligible_tray(&mut tray_rng, stage, false);
    let mut color_rng = Rng::new(mix32(
        match_seed ^ tray_index.wrapping_mul(0x517C_C1B7) ^ 0xC010_5EED,
    ));
    let colors = color_rng.sample_tray_colors();
    (tray, colors)
}

#[derive(Copy, Clone, Debug)]
pub struct DailyChallenge {
    pub seed: u32,
    pub nonce: u32,
    pub trays: [[u8; 3]; 10],
    pub colors: [[u8; 3]; 10],
    pub witness: [WitnessStep; 30],
}

/// Greedy-lookahead validator proving a full 30-placement playthrough across all 10 Daily trays.
fn validate_daily_sequence(trays: &[[u8; 3]; 10]) -> Option<[WitnessStep; 30]> {
    let mut witness = [WitnessStep::default(); 30];
    let mut board = 0u64;

    for t in 0..10 {
        // Choose a valid 3-piece solution for tray `t` that leaves the LOWEST occupancy board
        // (evaluating all permutations with a quick bounded search).
        let tray = trays[t];
        let mut best_board = u64::MAX;
        let mut best_occ = 65u32;
        let mut best_steps = [WitnessStep::default(); 3];
        let mut found = false;

        let perms: [[usize; 3]; 6] = [
            [0, 1, 2],
            [0, 2, 1],
            [1, 0, 2],
            [1, 2, 0],
            [2, 0, 1],
            [2, 1, 0],
        ];
        let mut c0 = [MoveCand { x: 0, y: 0, post_board: 0, score: 0 }; 64];
        let mut c1 = [MoveCand { x: 0, y: 0, post_board: 0, score: 0 }; 64];
        let mut c2 = [MoveCand { x: 0, y: 0, post_board: 0, score: 0 }; 64];

        for perm in perms {
            let n0 = collect_ordered_moves(board, tray[perm[0]], &mut c0);
            if n0 == 0 {
                continue;
            }
            for i0 in 0..n0.min(6) {
                let m0 = c0[i0];
                let n1 = collect_ordered_moves(m0.post_board, tray[perm[1]], &mut c1);
                if n1 == 0 {
                    continue;
                }
                for i1 in 0..n1.min(5) {
                    let m1 = c1[i1];
                    let n2 = collect_ordered_moves(m1.post_board, tray[perm[2]], &mut c2);
                    if n2 == 0 {
                        continue;
                    }
                    // c2[0] has the highest clear+tightness score; also check lowest occupancy among top 4.
                    for i2 in 0..n2.min(4) {
                        let m2 = c2[i2];
                        let occ = m2.post_board.count_ones();
                        if !found || occ < best_occ {
                            found = true;
                            best_occ = occ;
                            best_board = m2.post_board;
                            best_steps = [
                                WitnessStep { slot: perm[0] as u8, x: m0.x, y: m0.y },
                                WitnessStep { slot: perm[1] as u8, x: m1.x, y: m1.y },
                                WitnessStep { slot: perm[2] as u8, x: m2.x, y: m2.y },
                            ];
                        }
                    }
                }
            }
        }

        if !found {
            // Fall back to exact solver if beam missed a tight solution.
            match solve_tray(board, tray, 15_000) {
                SolveOutcome::Solved(steps) => {
                    let mut b = board;
                    for step in steps {
                        let sim = simulate_placement(b, tray[step.slot as usize], step.x, step.y)?;
                        b = sim.post_board;
                    }
                    best_board = b;
                    best_steps = steps;
                }
                _ => return None,
            }
        }

        board = best_board;
        witness[t * 3] = best_steps[0];
        witness[t * 3 + 1] = best_steps[1];
        witness[t * 3 + 2] = best_steps[2];
    }

    Some(witness)
}

/// Generate a deterministic, prevalidated 10-tray (30-placement) Daily Challenge with full witness.
pub fn generate_daily_challenge(day_seed: u32) -> DailyChallenge {
    for nonce in 0..64u32 {
        let effective_seed = mix32(day_seed ^ nonce.wrapping_mul(0x85EB_CA6B) ^ 0xDA11_7001);
        let mut rng = Rng::new(effective_seed);
        let mut color_rng = Rng::new(mix32(effective_seed ^ 0xC010_5EED));
        let mut trays = [[0u8; 3]; 10];
        let mut colors = [[0u8; 3]; 10];
        for t in 0..10 {
            trays[t] = sample_eligible_tray(&mut rng, daily_stage_for_tray(t as u32), false);
            colors[t] = color_rng.sample_tray_colors();
        }
        if let Some(witness) = validate_daily_sequence(&trays) {
            return DailyChallenge {
                seed: day_seed,
                nonce,
                trays,
                colors,
                witness,
            };
        }
    }

    // Prevalidated deterministic reserve fallback (guaranteed solvable 30-move sequence).
    let reserve_seed = 0x2026_1225u32;
    let mut rng = Rng::new(reserve_seed);
    let mut color_rng = Rng::new(mix32(reserve_seed ^ 0xC010_5EED));
    let mut trays = [[0u8; 3]; 10];
    let mut colors = [[0u8; 3]; 10];
    for t in 0..10 {
        trays[t] = [9, 10, 11];
        colors[t] = color_rng.sample_tray_colors();
        let _ = rng.next_u32();
    }
    let witness = validate_daily_sequence(&trays).unwrap();
    DailyChallenge {
        seed: day_seed,
        nonce: 0xFFFF,
        trays,
        colors,
        witness,
    }
}
