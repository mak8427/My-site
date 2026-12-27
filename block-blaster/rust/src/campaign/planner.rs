// Rust WASM Beam Planner, Procedural Motif Board Generator & Multi-Policy Difficulty Calibrator.
// Powers: (1) Turn-Locked VS-AI Rivals & Bosses (4 distinct personalities), (2) Coach Ghost replay,
// (3) Offline 4,096-seed Atlas bank calibration with Skill Expression Delta.

use crate::board::{piece_fits_anywhere, simulate_placement, COL_MASKS, ROW_MASKS};
use crate::campaign::state::{
    CampaignState, EncounterConfig, BOSS_ISA, OBJ_ALL_CLEAR, OBJ_BOSS_HP, OBJ_CROSS, OBJ_LINES,
    OBJ_RELICS, OBJ_RIVAL_RACE, OBJ_SCORE, OBJ_STREAK, OUTCOME_FAILED, OUTCOME_JACKPOT,
    OUTCOME_PASSED, OUTCOME_PLAYING, OUTCOME_RACE_DONE, QUADRANT_MASKS,
};
use crate::pieces::PIECES;
use crate::rng::{mix32, Rng};

// AI Personalities (Astra R1/R2 + Friends' Table)
pub const AI_GREEDY: u8 = 0;
pub const AI_COMBO: u8 = 1;
pub const AI_SPACE: u8 = 2;
pub const AI_RELIC: u8 = 3;
pub const AI_COACH: u8 = 4;
pub const AI_GAMBIT: u8 = 5;

#[derive(Copy, Clone, Debug, Default, PartialEq, Eq)]
pub struct PlannedMove {
    pub valid: bool,
    pub slot: u8,
    pub x: u8,
    pub y: u8,
    pub eval_score: i32,
}

#[derive(Copy, Clone, Debug)]
struct PolicyWeights {
    w_obj: i32,
    w_mob: i32,
    w_big: i32,
    w_fuse: i32,
    w_conc: i32,
    w_pts: i32,
    w_occ: i32,
    w_iso: i32,
}

fn weights_for(personality: u8) -> PolicyWeights {
    match personality {
        AI_GREEDY => PolicyWeights { w_obj: 520, w_mob: 60, w_big: 45, w_fuse: 35, w_conc: 25, w_pts: 85, w_occ: -40, w_iso: -30 },
        AI_COMBO => PolicyWeights { w_obj: 480, w_mob: 90, w_big: 65, w_fuse: 110, w_conc: 75, w_pts: 45, w_occ: -55, w_iso: -45 },
        AI_SPACE => PolicyWeights { w_obj: 460, w_mob: 145, w_big: 115, w_fuse: 35, w_conc: 30, w_pts: 20, w_occ: -90, w_iso: -75 },
        AI_RELIC => PolicyWeights { w_obj: 620, w_mob: 95, w_big: 65, w_fuse: 45, w_conc: 65, w_pts: 25, w_occ: -55, w_iso: -45 },
        AI_GAMBIT => PolicyWeights { w_obj: 500, w_mob: 125, w_big: 90, w_fuse: 120, w_conc: 95, w_pts: 40, w_occ: -70, w_iso: -85 },
        _ => PolicyWeights { w_obj: 520, w_mob: 105, w_big: 75, w_fuse: 50, w_conc: 40, w_pts: 30, w_occ: -65, w_iso: -50 },
    }
}

/// Count isolated 1x1 empty cells (empty cell whose 4 orthogonal neighbors are occupied or board wall).
#[inline]
pub fn count_isolated_pockets(board: u64) -> u32 {
    let empty = !board;
    if empty == 0 {
        return 0;
    }
    let occ_up = (board << 8) | ROW_MASKS[0];
    let occ_down = (board >> 8) | ROW_MASKS[7];
    let occ_left = ((board & !COL_MASKS[7]) << 1) | COL_MASKS[0];
    let occ_right = ((board & !COL_MASKS[0]) >> 1) | COL_MASKS[7];
    (empty & occ_up & occ_down & occ_left & occ_right).count_ones()
}

/// Fast count of available 3x3 empty regions on `board` (max 36).
#[inline]
fn count_3x3_spaces(board: u64) -> u32 {
    let mut n = 0u32;
    let base = PIECES[36].base_mask;
    for y in 0..6u32 {
        let shift = y * 8;
        for x in 0..6u32 {
            if (board & (base << (shift + x))) == 0 {
                n += 1;
            }
        }
    }
    n
}

/// Evaluate CampaignState using Astra's normalized multi-feature heuristic (integer scaled x1000).
pub fn evaluate_state(st: &CampaignState, personality: u8) -> i32 {
    if st.outcome == OUTCOME_JACKPOT {
        return 1_200_000 - (st.placements as i32) * 100;
    }
    if st.outcome == OUTCOME_PASSED && st.cfg.objective_kind != OBJ_RIVAL_RACE {
        return 1_000_000 + (st.score.min(150_000) as i32) - (st.placements as i32) * 100;
    }
    if st.outcome == OUTCOME_FAILED {
        return -1_000_000 + (st.placements as i32) * 50;
    }
    if st.outcome == OUTCOME_RACE_DONE {
        let sc = st.score.min(100_000) as i32;
        if st.placements < st.cfg.max_placements {
            // Early board-stuck death forfeits remaining turns; strongly avoid if any move survives!
            let forfeited = (st.cfg.max_placements - st.placements) as i32;
            return -500_000 - forfeited * 10_000 + sc * 2;
        }
        if st.relics != 0 {
            // Uncleared relics are an automatic loss in bb_camp_resolve_race
            return -300_000 - (st.relics.count_ones() as i32) * 50_000 + sc * 5;
        }
        return 500_000 + sc * 10;
    }

    let w = weights_for(personality);

    // G: Objective progress normalized [0..1000+]
    let g_norm: i32 = match st.cfg.objective_kind {
        OBJ_SCORE => {
            let t = st.cfg.pass_target.max(1) as i64;
            ((st.score as i64 * 1000) / t).min(1500) as i32
        }
        OBJ_RIVAL_RACE => {
            let t = st.cfg.pass_target.max(1) as i64;
            // Higher score headroom than OBJ_SCORE so Rival keeps pushing past 1.5x pass_target
            let mut base = ((st.score as i64 * 1000) / t).min(4000) as i32;
            // Reward clearing relics when the race board has Sealed Vault Relics (Pit Boss, Isa, Ferdi)
            if st.relics_initial > 0 {
                let init = st.relics_initial as i32;
                let cleared = (st.relics_cleared as i32 * 450) / init;
                let mut relic_line_fill = 0i32;
                let mut rm = st.relics;
                while rm != 0 {
                    let b = rm.trailing_zeros() as usize;
                    let rf = (st.board & ROW_MASKS[b >> 3]).count_ones() as i32;
                    let cf = (st.board & COL_MASKS[b & 7]).count_ones() as i32;
                    relic_line_fill += (rf + cf) * 12;
                    rm &= rm - 1;
                }
                base += cleared + relic_line_fill.min(200);
            }
            // Gambit / Coach personalities actively contest open Contested Pot lanes
            if (personality == AI_GAMBIT || personality == AI_COACH) && st.cfg.contested_pot_enabled {
                if !st.contested_claimed {
                    let mut pot_fill = 0i32;
                    if st.contested_row < 8 && !st.pot_row_claimed {
                        let rc = (st.board & ROW_MASKS[st.contested_row as usize]).count_ones() as i32;
                        if rc >= 5 { pot_fill += (rc - 4) * 28; }
                    }
                    if st.contested_col < 8 && !st.pot_col_claimed {
                        let cc = (st.board & COL_MASKS[st.contested_col as usize]).count_ones() as i32;
                        if cc >= 5 { pot_fill += (cc - 4) * 28; }
                    }
                    base += pot_fill;
                }
                base += ((st.pot_score.min(1500) as i32) * 120) / 1000;
            }
            base
        }
        OBJ_LINES => {
            let t = st.cfg.pass_target.max(1) as i32;
            ((st.total_lines as i32 * 1000) / t).min(1300)
        }
        OBJ_STREAK => {
            let t = st.cfg.pass_target.max(1) as i32;
            (((st.max_streak as i32 * 700) + (st.streak as i32 * 300)) / t).min(1300)
        }
        OBJ_CROSS => {
            let t = st.cfg.pass_target.max(1) as i32;
            ((st.cross_clears as i32 * 1000) / t).min(1300)
        }
        OBJ_RELICS => {
            let init = st.relics_initial.max(1) as i32;
            let cleared = (st.relics_cleared as i32 * 1000) / init;
            // Reward filling lines intersecting remaining relics
            let mut relic_line_fill = 0i32;
            let mut rm = st.relics;
            while rm != 0 {
                let b = rm.trailing_zeros() as usize;
                let rf = (st.board & ROW_MASKS[b >> 3]).count_ones() as i32;
                let cf = (st.board & COL_MASKS[b & 7]).count_ones() as i32;
                relic_line_fill += (rf + cf) * 18;
                rm &= rm - 1;
            }
            cleared + relic_line_fill.min(350)
        }
        OBJ_ALL_CLEAR => {
            if st.all_clears > 0 { 1200 } else { 1000 - (st.board.count_ones() as i32 * 15) }
        }
        OBJ_BOSS_HP => {
            let max_hp = st.cfg.boss_hp.max(1) as i64;
            let dealt = st.cfg.boss_hp.saturating_sub(st.boss_hp) as i64;
            let mut base = ((dealt * 1000) / max_hp) as i32;
            // Reward clearing relics that block Boss HP damage
            if st.relics != 0 {
                base -= (st.relics.count_ones() as i32) * 80;
            }
            // Reward reducing boss hazards & armor (Seals, Relays, Armored Titan Blocks)
            if st.hazard != 0 {
                base -= (st.hazard.count_ones() as i32) * 16 + (st.armor.count_ones() as i32) * 20;
            }
            // Reward filling lines crossing Hot Quadrant
            if st.hot_quadrant < 4 {
                base += (st.board & QUADRANT_MASKS[st.hot_quadrant as usize]).count_ones() as i32 * 8;
            }
            base
        }
        _ => 0,
    };

    // M: Future family mobility (check 6 representative shapes: 1x3, 3x1, 2x2, 1x4, 4x1, 3x3)
    let reps = [3u8, 4, 9, 10, 11, 36];
    let mut fit_cnt = 0i32;
    for pid in reps {
        if piece_fits_anywhere(st.board, pid) {
            fit_cnt += 1;
        }
    }
    let mob_norm = (fit_cnt * 1000) / 6;

    // B: Big 3x3 spaces normalized [0..1000]
    let big_norm = ((count_3x3_spaces(st.board) as i32) * 1000) / 36;

    // F: Fuse safety & streak utility [0..1000]
    let fuse_norm = if st.streak > 0 {
        (st.fuse as i32 * 220) + (st.streak.min(8) as i32 * 55)
    } else {
        0
    };

    // C: Line concentration (rows/cols with 6 or 7 filled cells)
    let mut near_lines = 0i32;
    for i in 0..8 {
        let rc = (st.board & ROW_MASKS[i]).count_ones();
        let cc = (st.board & COL_MASKS[i]).count_ones();
        if rc >= 6 { near_lines += if rc == 7 { 2 } else { 1 }; }
        if cc >= 6 { near_lines += if cc == 7 { 2 } else { 1 }; }
    }
    let conc_norm = (near_lines * 140).min(1000);

    // P: Score potential
    let pts_norm = ((st.score as i32) / 10).min(1000);

    // O: Occupied fraction [0..1000]
    let occ_norm = ((st.board.count_ones() as i32) * 1000) / 64;

    // I: Isolated 1x1 empty pockets [0..1000]
    let iso_norm = ((count_isolated_pockets(st.board) as i32) * 160).min(1000);

    (w.w_obj * g_norm
        + w.w_mob * mob_norm
        + w.w_big * big_norm
        + w.w_fuse * fuse_norm
        + w.w_conc * conc_norm
        + w.w_pts * pts_norm
        + w.w_occ * occ_norm
        + w.w_iso * iso_norm)
        / 100
}

#[derive(Copy, Clone)]
struct BeamNode {
    state: CampaignState,
    first_slot: u8,
    first_x: u8,
    first_y: u8,
    score: i32,
}

/// Bounded Beam Search Planner (Astra R2: never inspects unrevealed future trays; deterministic tie-breaking).
pub fn plan_best_move(
    root: &CampaignState,
    personality: u8,
    beam_width: usize,
    depth: usize,
    noise_rng: Option<&mut Rng>,
    noise_amp: i32,
) -> PlannedMove {
    if root.outcome != OUTCOME_PLAYING || root.remaining_mask == 0 {
        return PlannedMove::default();
    }
    let bw = beam_width.clamp(1, 48);
    let max_d = depth.clamp(1, 3); // Bounded within visible current tray (never peeks hidden trays!)

    let mut frontier = Vec::with_capacity(bw);
    frontier.push(BeamNode {
        state: *root,
        first_slot: 255,
        first_x: 0,
        first_y: 0,
        score: i32::MIN,
    });

    let mut next_frontier: Vec<BeamNode> = Vec::with_capacity(bw * 16);
    let mut best_completed: Option<BeamNode> = None;
    let mut rng_local = noise_rng;

    for step_d in 0..max_d {
        next_frontier.clear();
        for node in frontier.iter() {
            if node.state.outcome != OUTCOME_PLAYING {
                if best_completed.map_or(true, |b| node.score > b.score) {
                    best_completed = Some(*node);
                }
                continue;
            }
            // Stop expanding past current tray boundary so AI never sees unrevealed trays!
            if step_d > 0 && node.state.tray_index != root.tray_index {
                if best_completed.map_or(true, |b| node.score > b.score) {
                    best_completed = Some(*node);
                }
                continue;
            }

            let isa_target_slot = if node.state.cfg.boss_kind == BOSS_ISA && node.state.gm_pending != 0 {
                node.state.gm_arg
            } else {
                255
            };
            let mut seen_pids = 0u64;
            for slot in 0..3u8 {
                if (node.state.remaining_mask & (1 << slot)) == 0 {
                    continue;
                }
                let pid = node.state.tray[slot as usize];
                let pbit = 1u64 << pid;
                if slot != isa_target_slot && (seen_pids & pbit) != 0 {
                    continue;
                }
                if slot != isa_target_slot {
                    seen_pids |= pbit;
                }

                let p = &PIECES[pid as usize];
                for y in 0..=(8 - p.height) {
                    for x in 0..=(8 - p.width) {
                        if simulate_placement(node.state.board, pid, x, y).is_none() {
                            continue;
                        }
                        let mut child = node.state;
                        let out = child.place(slot, x, y);
                        if !out.valid {
                            continue;
                        }
                        let mut ev = evaluate_state(&child, personality);
                        if noise_amp > 0 {
                            if let Some(ref mut r) = rng_local {
                                let jitter = (r.next_range((noise_amp * 2 + 1) as u32) as i32) - noise_amp;
                                ev += jitter;
                            }
                        }
                        let (fs, fx, fy) = if step_d == 0 {
                            (slot, x, y)
                        } else {
                            (node.first_slot, node.first_x, node.first_y)
                        };
                        next_frontier.push(BeamNode {
                            state: child,
                            first_slot: fs,
                            first_x: fx,
                            first_y: fy,
                            score: ev,
                        });
                    }
                }
            }
        }

        if next_frontier.is_empty() {
            break;
        }
        // Sort descending by score with canonical deterministic tie-breaking, deduplicating identical states
        next_frontier.sort_unstable_by(|a, b| {
            b.score
                .cmp(&a.score)
                .then_with(|| a.first_slot.cmp(&b.first_slot))
                .then_with(|| a.first_y.cmp(&b.first_y))
                .then_with(|| a.first_x.cmp(&b.first_x))
        });
        frontier.clear();
        for cand in next_frontier.iter() {
            if frontier.len() >= bw {
                break;
            }
            let dup = frontier.iter().any(|f| {
                f.state.board == cand.state.board
                    && f.state.remaining_mask == cand.state.remaining_mask
                    && f.state.streak == cand.state.streak
                    && f.state.boss_hp == cand.state.boss_hp
                    && f.state.armor == cand.state.armor
                    && f.state.hazard == cand.state.hazard
                    && f.state.contested_claimed == cand.state.contested_claimed
            });
            if !dup {
                frontier.push(*cand);
            }
        }
    }

    let winner = match (frontier.first().copied(), best_completed) {
        (Some(a), Some(b)) => if a.score >= b.score { Some(a) } else { Some(b) },
        (Some(a), None) => Some(a),
        (None, Some(b)) => Some(b),
        (None, None) => None,
    };

    match winner {
        Some(n) if n.first_slot < 3 => PlannedMove {
            valid: true,
            slot: n.first_slot,
            x: n.first_x,
            y: n.first_y,
            eval_score: n.score,
        },
        _ => PlannedMove::default(),
    }
}

/// Plan a Coach Ghost sequence strictly within the current tray, also returning the exact
/// `(piece_id, color_idx)` placed at each step (handles Isa's Twist/Switcheroo tray mutations!).
pub fn plan_coach_tray_with_pieces(root: &CampaignState) -> [(PlannedMove, u8, u8); 3] {
    let mut out = [(PlannedMove::default(), 0u8, 0u8); 3];
    let mut sim = *root;
    for i in 0..3 {
        if sim.outcome != OUTCOME_PLAYING
            || sim.remaining_mask == 0
            || sim.tray_index != root.tray_index
        {
            break;
        }
        let mv = plan_best_move(&sim, AI_COACH, 16, 3 - i, None, 0);
        if !mv.valid {
            break;
        }
        let pid = sim.tray[mv.slot as usize];
        let color = sim.tray_colors[mv.slot as usize];
        let step_res = sim.place(mv.slot, mv.x, mv.y);
        if !step_res.valid {
            break;
        }
        out[i] = (mv, pid, color);
    }
    out
}

/// Plan a 3-step Coach Ghost sequence for the current tray (post-defeat "Coach Ghost" replay!).
pub fn plan_coach_tray(root: &CampaignState) -> [PlannedMove; 3] {
    let detailed = plan_coach_tray_with_pieces(root);
    [detailed[0].0, detailed[1].0, detailed[2].0]
}

// --- Procedural Motif-Based Board Generator (Zero Swiss-Cheese 1x1 Dead Pockets!) ---
const MOTIFS: [[&str; 8]; 8] = [
    // 0: Open clean felt
    [
        "........", "........", "........", "........",
        "........", "........", "........", "........",
    ],
    // 1: Center 2x2 island
    [
        "........", "........", "........", "...##...",
        "...##...", "........", "........", "........",
    ],
    // 2: Twin vertical pillars
    [
        "........", ".#....#.", ".#....#.", ".#....#.",
        ".#....#.", ".#....#.", ".#....#.", "........",
    ],
    // 3: Hollow Vault
    [
        "........", ".######.", ".#....#.", ".#....#.",
        ".#....#.", ".#....#.", ".######.", "........",
    ],
    // 4: Crosshair lanes
    [
        "...#....", "...#....", "...#....", "###.####",
        "...#....", "...#....", "........", "........",
    ],
    // 5: Four corner bastions
    [
        "##....##", "##....##", "........", "........",
        "........", "........", "##....##", "##....##",
    ],
    // 6: Diagonal ridge
    [
        "##......", ".##.....", "..##....", "...##...",
        "....##..", ".....##.", "......##", "........",
    ],
    // 7: Primed bottom lanes (great for All Clear & Line setups)
    [
        "........", "........", "........", "........",
        "........", "........", "##.##.##", "##.##.##",
    ],
];

fn parse_motif(rows: &[&str; 8]) -> u64 {
    let mut b = 0u64;
    for y in 0..8 {
        let bytes = rows[y].as_bytes();
        for x in 0..8 {
            if bytes[x] == b'#' {
                b |= 1u64 << (y * 8 + x);
            }
        }
    }
    b
}

/// Apply dihedral symmetry transform (0..7: 4 rotations × optional horizontal flip) to a 64-bit board.
pub fn transform_board(board: u64, sym: u8) -> u64 {
    let mut out = 0u64;
    let rot = sym & 3;
    let flip = (sym & 4) != 0;
    for y in 0..8 {
        for x in 0..8 {
            if ((board >> (y * 8 + x)) & 1) == 0 {
                continue;
            }
            let mut nx = x;
            let mut ny = y;
            if flip {
                nx = 7 - nx;
            }
            for _ in 0..rot {
                let tx = 7 - ny;
                let ty = nx;
                nx = tx;
                ny = ty;
            }
            out |= 1u64 << (ny * 8 + nx);
        }
    }
    out
}

/// Generate a deterministic procedural Campaign encounter from `(seed, chapter, objective_kind, wager_flags)`.
/// Enforces zero 1x1 isolated pockets and >= 2 open 3x3 runways.
pub fn generate_procedural_encounter(
    seed: u32,
    chapter: u8,
    objective_kind: u8,
    wager_flags: u8,
) -> EncounterConfig {
    let mut rng = Rng::new(mix32(seed ^ 0xA71A_5001));
    let motif_idx = if objective_kind == OBJ_ALL_CLEAR {
        // Constructive clean low-occupancy starter so All Clear is genuinely solvable within 18 moves
        if (rng.next_range(2)) == 0 { 0 } else { 7 }
    } else {
        (rng.next_range(MOTIFS.len() as u32)) as usize
    };
    let sym = (rng.next_range(8)) as u8;
    let mut board = transform_board(parse_motif(&MOTIFS[motif_idx]), sym);
    if objective_kind == OBJ_ALL_CLEAR && motif_idx == 7 {
        // Trim to a clean 6-cell primed bottom row (exact single-row finish + constructive All Clear!)
        board = transform_board(0b0011_1111u64 << 56, sym);
    }

    // Guardrail: reject swiss-cheese; if >0 isolated pockets or <2 3x3 runways, fall back to clean motif 1.
    if count_isolated_pockets(board) > 0 || count_3x3_spaces(board) < 2 {
        board = parse_motif(&MOTIFS[1]);
    }

    // Relic placement on existing occupied cells (or 3 clean spaced cells if board empty)
    let mut relics = 0u64;
    if objective_kind == OBJ_RELICS {
        if board.count_ones() >= 4 {
            let mut m = board;
            let mut picked = 0u8;
            let target_r = 2 + chapter.min(3);
            let mut step = 0u32;
            while m != 0 && picked < target_r {
                let b = m.trailing_zeros();
                if step % 2 == 0 {
                    relics |= 1u64 << b;
                    picked += 1;
                }
                step += 1;
                m &= m - 1;
            }
        } else {
            let pts = [(2u8, 2u8), (5, 2), (2, 5), (5, 5)];
            for &(x, y) in pts.iter().take((2 + chapter.min(2)) as usize) {
                let b = 1u64 << (y * 8 + x);
                board |= b;
                relics |= b;
            }
        }
    }

    let max_placements: u16 = match objective_kind {
        OBJ_ALL_CLEAR => 18,
        OBJ_STREAK | OBJ_CROSS => 24,
        OBJ_RELICS => 27,
        _ => 30,
    };

    let (pass_target, jackpot_target) = match objective_kind {
        OBJ_SCORE => {
            let base = 700 + (chapter as u32) * 550;
            (base, base + base / 2)
        }
        OBJ_LINES => {
            let base = 4 + (chapter as u32) * 2;
            (base, base + 3)
        }
        OBJ_STREAK => {
            let base = 2 + (chapter as u32);
            (base.min(6), (base + 2).min(8))
        }
        OBJ_CROSS => (1, 2),
        OBJ_RELICS => {
            let rc = relics.count_ones().max(1);
            (rc, rc)
        }
        OBJ_ALL_CLEAR => (1, 1),
        _ => (1000, 1500),
    };

    EncounterConfig {
        seed,
        chapter,
        objective_kind,
        pass_target,
        jackpot_target,
        max_placements,
        initial_board: board,
        initial_relics: relics,
        initial_hazard: 0,
        initial_armor: 0,
        wager_flags,
        boss_kind: 0,
        boss_hp: 0,
        boss_param: 0,
        contested_pot_enabled: objective_kind == OBJ_RIVAL_RACE,
    }
}
