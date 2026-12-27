pub mod board;
pub mod campaign;
pub mod game;
pub mod pieces;
pub mod rng;
pub mod solver;

use core::cell::UnsafeCell;
use game::{GameEngine, GameMode, GameSnapshot, verify_replay};
use pieces::{NUM_PIECES, PIECES, RULES_VERSION};
use solver::{generate_daily_challenge, get_blitz_tray};

// Single-threaded WASM engine state holder + flat IO buffers (zero heap allocations across ABI).
struct EngineSlot(UnsafeCell<Option<GameEngine>>);
unsafe impl Sync for EngineSlot {}

static ENGINE: EngineSlot = EngineSlot(UnsafeCell::new(None));

struct SnapshotSlot(UnsafeCell<[Option<GameSnapshot>; 64]>);
unsafe impl Sync for SnapshotSlot {}
static UNDO_STACK: SnapshotSlot = SnapshotSlot(UnsafeCell::new([None; 64]));
static mut UNDO_LEN: usize = 0;

// Flat state buffer returned to JS (64 u32 words = 256 bytes).
static mut STATE_BUF: [u32; 64] = [0; 64];
// Cell colors (64 bytes) + tray start colors (64 bytes) = 128 bytes.
static mut COLOR_BUF: [u8; 128] = [0; 128];
// Piece metadata table exported once to JS: 37 * 8 bytes = 296 bytes.
// [id, family, width, height, cells, bulky, mask_lo, mask_hi] -> wait: store as u32[37*4] = 148 u32s.
static mut PIECE_META_BUF: [u32; NUM_PIECES * 4] = [0; NUM_PIECES * 4];
// Replay input buffer (up to 4096 moves * 3 bytes = 12288 bytes).
const MAX_REPLAY_MOVES: usize = 4096;
static mut REPLAY_BUF: [u8; MAX_REPLAY_MOVES * 3] = [0; MAX_REPLAY_MOVES * 3];
// Daily witness & trays buffer (10 trays * 6 bytes + 30 witness steps * 3 bytes = 150 bytes + header).
static mut DAILY_BUF: [u32; 64] = [0; 64];
// Snapshot serialization buffer for browser localStorage auto-save / undo.
// Fixed 256 bytes layout.
static mut SNAP_BUF: [u8; 256] = [0; 256];

fn write_state_buf(eng: &GameEngine) {
    unsafe {
        STATE_BUF[0] = RULES_VERSION;
        STATE_BUF[1] = eng.mode as u32;
        STATE_BUF[2] = eng.seed;
        STATE_BUF[3] = eng.board as u32;
        STATE_BUF[4] = (eng.board >> 32) as u32;
        STATE_BUF[5] = eng.score;
        STATE_BUF[6] = eng.streak as u32;
        STATE_BUF[7] = eng.max_streak as u32;
        STATE_BUF[8] = eng.fuse as u32;
        STATE_BUF[9] = GameEngine::multiplier_quarter_for_streak(eng.streak) as u32;
        STATE_BUF[10] = eng.total_lines;
        STATE_BUF[11] = eng.placements;
        STATE_BUF[12] = eng.tray_index;
        STATE_BUF[13] = eng.remaining_mask as u32;
        STATE_BUF[14] = eng.tray[0] as u32;
        STATE_BUF[15] = eng.tray[1] as u32;
        STATE_BUF[16] = eng.tray[2] as u32;
        STATE_BUF[17] = eng.tray_colors[0] as u32;
        STATE_BUF[18] = eng.tray_colors[1] as u32;
        STATE_BUF[19] = eng.tray_colors[2] as u32;
        STATE_BUF[20] = eng.all_clears as u32;
        STATE_BUF[21] = eng.resets as u32;
        STATE_BUF[22] = eng.game_over as u32;
        STATE_BUF[23] = eng.deal_status as u32;
        STATE_BUF[24] = eng.tray_start_board as u32;
        STATE_BUF[25] = (eng.tray_start_board >> 32) as u32;
        // Witness steps (packed: slot | (x << 8) | (y << 16))
        for i in 0..3 {
            let w = eng.witness[i];
            STATE_BUF[26 + i] = (w.slot as u32) | ((w.x as u32) << 8) | ((w.y as u32) << 16);
        }
        STATE_BUF[29] = UNDO_LEN as u32;
        STATE_BUF[30] = eng.rng.state;
        STATE_BUF[31] = eng.cosmetic_rng.state;

        COLOR_BUF[0..64].copy_from_slice(&eng.cell_colors);
        COLOR_BUF[64..128].copy_from_slice(&eng.tray_start_colors);
    }
}

#[no_mangle]
pub extern "C" fn bb_state_ptr() -> *const u32 {
    core::ptr::addr_of!(STATE_BUF) as *const u32
}

#[no_mangle]
pub extern "C" fn bb_colors_ptr() -> *const u8 {
    core::ptr::addr_of!(COLOR_BUF) as *const u8
}

#[no_mangle]
pub extern "C" fn bb_replay_buf_ptr() -> *mut u8 {
    core::ptr::addr_of_mut!(REPLAY_BUF) as *mut u8
}

#[no_mangle]
pub extern "C" fn bb_daily_buf_ptr() -> *const u32 {
    core::ptr::addr_of!(DAILY_BUF) as *const u32
}

#[no_mangle]
pub extern "C" fn bb_snap_buf_ptr() -> *mut u8 {
    core::ptr::addr_of_mut!(SNAP_BUF) as *mut u8
}

#[no_mangle]
pub extern "C" fn bb_piece_meta_ptr() -> *const u32 {
    unsafe {
        for (i, p) in PIECES.iter().enumerate() {
            let base = i * 4;
            PIECE_META_BUF[base] = (p.id as u32)
                | ((p.family as u32) << 8)
                | ((p.width as u32) << 16)
                | ((p.height as u32) << 24);
            PIECE_META_BUF[base + 1] = (p.cells as u32) | ((p.bulky as u32) << 8);
            PIECE_META_BUF[base + 2] = p.base_mask as u32;
            PIECE_META_BUF[base + 3] = (p.base_mask >> 32) as u32;
        }
    }
    core::ptr::addr_of!(PIECE_META_BUF) as *const u32
}

#[no_mangle]
pub extern "C" fn bb_init(mode: u32, seed: u32) -> u32 {
    let Some(m) = GameMode::from_u8(mode as u8) else {
        return 0;
    };
    let eng = GameEngine::new(m, seed);
    unsafe {
        UNDO_LEN = 0;
        write_state_buf(&eng);
        *ENGINE.0.get() = Some(eng);
    }
    1
}

#[no_mangle]
pub extern "C" fn bb_init_custom(seed: u32, board_lo: u32, board_hi: u32) -> u32 {
    let board = (board_lo as u64) | ((board_hi as u64) << 32);
    let eng = GameEngine::new_with_board(GameMode::Classic, seed, board);
    unsafe {
        UNDO_LEN = 0;
        write_state_buf(&eng);
        *ENGINE.0.get() = Some(eng);
    }
    1
}

/// Preview placement for `(slot, x, y)`. Writes preview output into STATE_BUF[32..44].
#[no_mangle]
pub extern "C" fn bb_preview(slot: u32, x: u32, y: u32) -> u32 {
    unsafe {
        let Some(eng) = (*ENGINE.0.get()).as_ref() else {
            return 0;
        };
        let p = eng.preview_placement(slot as u8, x as u8, y as u8);
        STATE_BUF[32] = p.valid as u32;
        STATE_BUF[33] = p.lines as u32;
        STATE_BUF[34] = p.cleared_rows as u32;
        STATE_BUF[35] = p.cleared_cols as u32;
        STATE_BUF[36] = p.cleared_cells_mask as u32;
        STATE_BUF[37] = (p.cleared_cells_mask >> 32) as u32;
        STATE_BUF[38] = p.all_clear as u32;
        STATE_BUF[39] = p.points_gained;
        STATE_BUF[40] = p.next_streak as u32;
        STATE_BUF[41] = p.next_fuse as u32;
        STATE_BUF[42] = p.next_mult_quarter as u32;
        p.valid as u32
    }
}

/// Commit placement `(slot, x, y)`. If `record_undo != 0`, pushes prior snapshot onto undo ring.
/// Writes outcome into STATE_BUF[44..56] and refreshes STATE_BUF[0..32].
#[no_mangle]
pub extern "C" fn bb_place(slot: u32, x: u32, y: u32, record_undo: u32) -> u32 {
    unsafe {
        let Some(eng) = (*ENGINE.0.get()).as_mut() else {
            return 0;
        };
        let snap = if record_undo != 0 {
            Some(eng.snapshot())
        } else {
            None
        };
        let out = eng.place(slot as u8, x as u8, y as u8);
        if out.valid {
            if let Some(s) = snap {
                let stack = &mut *UNDO_STACK.0.get();
                if UNDO_LEN < stack.len() {
                    stack[UNDO_LEN] = Some(s);
                    UNDO_LEN += 1;
                } else {
                    stack.rotate_left(1);
                    stack[stack.len() - 1] = Some(s);
                }
            }
        }
        write_state_buf(eng);
        STATE_BUF[44] = out.valid as u32;
        STATE_BUF[45] = out.lines as u32;
        STATE_BUF[46] = out.cleared_rows as u32;
        STATE_BUF[47] = out.cleared_cols as u32;
        STATE_BUF[48] = out.cleared_cells_mask as u32;
        STATE_BUF[49] = (out.cleared_cells_mask >> 32) as u32;
        STATE_BUF[50] = out.all_clear as u32;
        STATE_BUF[51] = out.points_gained;
        STATE_BUF[52] = out.tray_completed as u32;
        STATE_BUF[53] = out.blitz_reset_triggered as u32;
        STATE_BUF[54] = out.game_over as u32;
        out.valid as u32
    }
}

#[no_mangle]
pub extern "C" fn bb_undo() -> u32 {
    unsafe {
        if UNDO_LEN == 0 {
            return 0;
        }
        let Some(eng) = (*ENGINE.0.get()).as_mut() else {
            return 0;
        };
        let stack = &mut *UNDO_STACK.0.get();
        UNDO_LEN -= 1;
        if let Some(snap) = stack[UNDO_LEN].take() {
            eng.restore(&snap);
            write_state_buf(eng);
            return 1;
        }
        0
    }
}

/// Generate Daily challenge metadata + full 30-step witness into DAILY_BUF.
/// Layout: [0]=seed, [1]=nonce, [2..12]=trays packed (p0|p1<<8|p2<<16), [12..22]=colors packed,
/// [22..52]=30 witness steps packed (slot|x<<8|y<<16).
#[no_mangle]
pub extern "C" fn bb_daily_info(day_seed: u32) -> u32 {
    let d = generate_daily_challenge(day_seed);
    unsafe {
        DAILY_BUF[0] = d.seed;
        DAILY_BUF[1] = d.nonce;
        for t in 0..10 {
            DAILY_BUF[2 + t] = (d.trays[t][0] as u32)
                | ((d.trays[t][1] as u32) << 8)
                | ((d.trays[t][2] as u32) << 16);
            DAILY_BUF[12 + t] = (d.colors[t][0] as u32)
                | ((d.colors[t][1] as u32) << 8)
                | ((d.colors[t][2] as u32) << 16);
        }
        for i in 0..30 {
            let w = d.witness[i];
            DAILY_BUF[22 + i] = (w.slot as u32) | ((w.x as u32) << 8) | ((w.y as u32) << 16);
        }
    }
    1
}

/// Pure Blitz tray lookup for a given (match_seed, tray_index).
/// Returns packed u32: p0 | (p1<<6) | (p2<<12) | (c0<<18) | (c1<<21) | (c2<<24).
#[no_mangle]
pub extern "C" fn bb_blitz_tray(match_seed: u32, tray_index: u32) -> u32 {
    let (tray, colors) = get_blitz_tray(match_seed, tray_index);
    (tray[0] as u32)
        | ((tray[1] as u32) << 6)
        | ((tray[2] as u32) << 12)
        | ((colors[0] as u32) << 18)
        | ((colors[1] as u32) << 21)
        | ((colors[2] as u32) << 24)
}

/// Authoritative replay verifier using REPLAY_BUF (move_count * 3 bytes).
/// Writes output into STATE_BUF[56..64]:
/// [56]=valid, [57]=terminal, [58]=score, [59]=lines, [60]=placements, [61]=max_streak, [62]=all_clears, [63]=resets.
#[no_mangle]
pub extern "C" fn bb_verify_replay(mode: u32, seed: u32, move_count: u32) -> u32 {
    let Some(m) = GameMode::from_u8(mode as u8) else {
        return 0;
    };
    let n = (move_count as usize).min(MAX_REPLAY_MOVES);
    let mut moves = [[0u8; 3]; MAX_REPLAY_MOVES];
    unsafe {
        for i in 0..n {
            moves[i] = [REPLAY_BUF[i * 3], REPLAY_BUF[i * 3 + 1], REPLAY_BUF[i * 3 + 2]];
        }
        let res = verify_replay(m, seed, &moves[..n]);
        STATE_BUF[56] = res.valid as u32;
        STATE_BUF[57] = res.terminal as u32;
        STATE_BUF[58] = res.score;
        STATE_BUF[59] = res.lines;
        STATE_BUF[60] = res.placements;
        STATE_BUF[61] = res.max_streak as u32;
        STATE_BUF[62] = res.all_clears as u32;
        STATE_BUF[63] = res.resets as u32;
        res.valid as u32
    }
}

/// Synchronize authoritative server Blitz state directly into the active engine.
#[no_mangle]
pub extern "C" fn bb_sync_blitz(
    match_seed: u32,
    board_lo: u32,
    board_hi: u32,
    score: u32,
    streak: u32,
    max_streak: u32,
    fuse: u32,
    lines: u32,
    placements: u32,
    tray_index: u32,
    remaining_mask: u32,
    all_clears: u32,
    resets: u32,
) -> u32 {
    unsafe {
        let mut eng = GameEngine::new(GameMode::Blitz, match_seed);
        eng.board = (board_lo as u64) | ((board_hi as u64) << 32);
        eng.score = score;
        eng.streak = streak as u16;
        eng.max_streak = max_streak as u16;
        eng.fuse = fuse as u8;
        eng.total_lines = lines;
        eng.placements = placements;
        eng.tray_index = tray_index;
        let (tray, colors) = get_blitz_tray(match_seed, tray_index);
        eng.tray = tray;
        eng.tray_colors = colors;
        eng.remaining_mask = (remaining_mask & 0b111) as u8;
        eng.all_clears = all_clears as u16;
        eng.resets = resets as u16;
        eng.game_over = false;
        // Preserve existing cell colors where board bits match if same match_seed.
        if let Some(prev) = (*ENGINE.0.get()).as_ref() {
            if prev.mode == GameMode::Blitz && prev.seed == match_seed {
                for i in 0..64 {
                    if ((eng.board >> i) & 1) != 0 {
                        eng.cell_colors[i] = prev.cell_colors[i];
                    }
                }
            }
        }
        write_state_buf(&eng);
        *ENGINE.0.get() = Some(eng);
        1
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::board::simulate_placement;
    use crate::pieces::{is_tray_eligible, NUM_PIECES, PIECES, SINGLETON_ID, SQUARE_3X3_ID};
    use crate::rng::Rng;
    use crate::solver::{generate_classic_tray, solve_tray, DealStatus, SolveOutcome};

    #[test]
    fn test_piece_catalog_count_and_uniqueness() {
        assert_eq!(NUM_PIECES, 37);
        for (i, p) in PIECES.iter().enumerate() {
            assert_eq!(p.id as usize, i);
            assert_eq!(p.base_mask.count_ones() as u8, p.cells);
            for j in (i + 1)..NUM_PIECES {
                assert_ne!(p.base_mask, PIECES[j].base_mask, "duplicate piece {i} and {j}");
            }
        }
    }

    #[test]
    fn test_astra_r2_cross_clear_solver_counterexample() {
        // Board from Astra R2 review:
        // rows 2 and 5 have cols 0..=6 filled (col 7 empty).
        // Tray = [singleton, 3x3 square, 1x2 domino].
        // 3x3 initially fits nowhere, but singleton at (7, 2) clears row 2 and opens 3x3!
        let mut board = 0u64;
        for x in 0..7 {
            board |= 1u64 << (2 * 8 + x);
            board |= 1u64 << (5 * 8 + x);
        }
        let tray = [SINGLETON_ID, SQUARE_3X3_ID, 1];
        assert!(is_tray_eligible(1, tray));
        match solve_tray(board, tray, 12_000) {
            SolveOutcome::Solved(steps) => {
                let mut b = board;
                for s in steps {
                    let sim = simulate_placement(b, tray[s.slot as usize], s.x, s.y)
                        .expect("witness step must be legal");
                    b = sim.post_board;
                }
            }
            other => panic!("expected Solved on Astra R2 counterexample, got {other:?}"),
        }
    }

    #[test]
    fn test_astra_r2_56_cell_diagonal_constructive_search() {
        // Board from Astra R2 review: 56 filled cells, only main diagonal (0,0)..(7,7) empty.
        // Placing singleton at (0,0) clears row 0 and col 0, allowing two 5-bars (Stage 4 eligible!).
        let mut board = u64::MAX;
        for d in 0..8 {
            board &= !(1u64 << (d * 8 + d));
        }
        assert_eq!(board.count_ones(), 56);
        let mut rng = Rng::new(42);
        let deal = generate_classic_tray(board, 3, &mut rng);
        assert_eq!(deal.status, DealStatus::Witnessed);
        assert!(is_tray_eligible(3, deal.tray));
        // Verify witness is 100% legal!
        let mut b = board;
        for step in deal.witness {
            let sim = simulate_placement(b, deal.tray[step.slot as usize], step.x, step.y)
                .expect("constructive witness step must be legal");
            b = sim.post_board;
        }
    }

    #[test]
    fn test_scoring_and_fuse_regression_cases() {
        let mut eng = GameEngine::new(GameMode::Classic, 12345);
        // Place a controlled board where col 7 is empty on row 0 and col 0 is empty except row 0..6.
        // Test simultaneous row + col clear = 2 lines, intersection removed once.
        eng.board = 0;
        for x in 1..8 {
            eng.board |= 1u64 << x; // row 0 cols 1..7
        }
        for y in 1..8 {
            eng.board |= 1u64 << (y * 8); // col 0 rows 1..7
        }
        eng.tray = [SINGLETON_ID, SINGLETON_ID, SINGLETON_ID];
        eng.remaining_mask = 0b111;
        let out = eng.place(0, 0, 0);
        assert!(out.valid);
        assert_eq!(out.lines, 2);
        assert!(out.all_clear);
        // 10 (1 cell) + 25 * 4 * 4 (400) + 1000 (all clear) = 1410
        assert_eq!(out.points_gained, 1410);
        assert_eq!(eng.streak, 1);
        assert_eq!(eng.fuse, 3);

        // Two misses followed by clear -> streak becomes 2 (x1.25), fuse restored to 3.
        eng.place(1, 0, 0); // miss 1 -> fuse 2
        assert_eq!(eng.fuse, 2);
        assert_eq!(eng.streak, 1);
        eng.place(2, 2, 2); // miss 2 -> fuse 1 (and deals new tray)
        assert_eq!(eng.fuse, 1);
        assert_eq!(eng.streak, 1);

        // Force a 3rd miss -> streak resets to 0, fuse 0.
        eng.board = 0;
        eng.tray = [SINGLETON_ID, SINGLETON_ID, SINGLETON_ID];
        eng.remaining_mask = 0b111;
        eng.place(0, 4, 4);
        assert_eq!(eng.fuse, 0);
        assert_eq!(eng.streak, 0);

        // Test multiplier cap at 9th consecutive clear (x3.00 = quarter 12).
        assert_eq!(GameEngine::multiplier_quarter_for_streak(1), 4);
        assert_eq!(GameEngine::multiplier_quarter_for_streak(2), 5);
        assert_eq!(GameEngine::multiplier_quarter_for_streak(9), 12);
        assert_eq!(GameEngine::multiplier_quarter_for_streak(15), 12);
    }

    #[test]
    fn test_daily_10_tray_prevalidation_and_replay_verification() {
        for day_seed in 20261225u32..20261245u32 {
            let daily = generate_daily_challenge(day_seed);
            let mut moves = [[0u8; 3]; 30];
            for i in 0..30 {
                let w = daily.witness[i];
                moves[i] = [w.slot, w.x, w.y];
            }
            let res = verify_replay(GameMode::Daily, day_seed, &moves);
            assert!(res.valid, "daily replay failed for seed {day_seed}");
            assert!(res.terminal, "daily replay not terminal for seed {day_seed}");
            assert_eq!(res.placements, 30);
        }
    }

    #[test]
    fn test_blitz_reset_keeps_remaining_pieces_and_no_all_clear_bonus() {
        let mut eng = GameEngine::new(GameMode::Blitz, 999);
        // Construct a board with NO full rows/cols and NO 3x3 empty space anywhere:
        // checkerboard with even parity cells occupied (32 cells), leaving (0,0) empty.
        let mut b = 0u64;
        for y in 0..8 {
            for x in 0..8 {
                if (x + y) % 2 == 1 {
                    b |= 1u64 << (y * 8 + x);
                }
            }
        }
        eng.board = b;
        eng.tray = [SINGLETON_ID, SQUARE_3X3_ID, SQUARE_3X3_ID];
        eng.remaining_mask = 0b111;
        eng.streak = 4;
        eng.fuse = 3;
        let out = eng.place(0, 0, 0);
        assert!(out.valid);
        assert!(out.blitz_reset_triggered);
        assert!(!out.all_clear);
        assert_eq!(out.points_gained, 10); // ONLY placement points, NO all-clear bonus!
        assert_eq!(eng.board, 0);
        assert_eq!(eng.remaining_mask, 0b110); // remaining pieces kept!
        assert_eq!(eng.streak, 0);
        assert_eq!(eng.fuse, 0);
        assert_eq!(eng.resets, 1);
    }

    #[test]
    fn test_monte_carlo_classic_100_games() {
        use crate::board::placement_tightness;
        let mut total_trays = 0u32;
        let mut max_score = 0u32;
        for seed in 1u32..=100u32 {
            let mut eng = GameEngine::new(GameMode::Classic, seed * 7919);
            let mut steps = 0u32;
            while !eng.game_over && steps < 180 {
                // Greedy player: pick best move across remaining slots (lines desc, tightness desc).
                let mut best: Option<(u8, u8, u8, i32)> = None;
                for slot in 0..3u8 {
                    if (eng.remaining_mask & (1 << slot)) == 0 {
                        continue;
                    }
                    let pid = eng.tray[slot as usize];
                    let p = &PIECES[pid as usize];
                    for y in 0..=(8 - p.height) {
                        for x in 0..=(8 - p.width) {
                            if let Some(sim) = simulate_placement(eng.board, pid, x, y) {
                                let val = (sim.lines as i32) * 400
                                    + (placement_tightness(eng.board, sim.piece_mask) as i32) * 5
                                    - (sim.post_board.count_ones() as i32) * 3;
                                if best.map_or(true, |b| val > b.3) {
                                    best = Some((slot, x, y, val));
                                }
                            }
                        }
                    }
                }
                let Some((s, x, y, _)) = best else { break };
                let out = eng.place(s, x, y);
                assert!(out.valid);
                steps += 1;
            }
            total_trays += eng.tray_index;
            if eng.score > max_score {
                max_score = eng.score;
            }
        }
        assert!(total_trays > 500, "expected healthy Classic survival across 100 games");
        assert!(max_score > 1000);
    }
}
