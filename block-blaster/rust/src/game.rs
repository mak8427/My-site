use crate::board::{piece_fits_anywhere, simulate_placement};
use crate::pieces::classic_stage_for_tray;
use crate::rng::{mix32, Rng};
use crate::solver::{
    generate_classic_tray, generate_daily_challenge, get_blitz_tray, DailyChallenge, DealStatus,
    WitnessStep,
};

#[derive(Copy, Clone, Debug, PartialEq, Eq)]
#[repr(u8)]
pub enum GameMode {
    Classic = 0,
    Daily = 1,
    Blitz = 2,
}

impl GameMode {
    pub fn from_u8(v: u8) -> Option<Self> {
        match v {
            0 => Some(Self::Classic),
            1 => Some(Self::Daily),
            2 => Some(Self::Blitz),
            _ => None,
        }
    }
}

#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub struct ScorePreview {
    pub valid: bool,
    pub lines: u8,
    pub cleared_rows: u8,
    pub cleared_cols: u8,
    pub cleared_cells_mask: u64,
    pub all_clear: bool,
    pub points_gained: u32,
    pub next_streak: u16,
    pub next_fuse: u8,
    pub next_mult_quarter: u8,
}

#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub struct PlaceOutcome {
    pub valid: bool,
    pub lines: u8,
    pub cleared_rows: u8,
    pub cleared_cols: u8,
    pub cleared_cells_mask: u64,
    pub all_clear: bool,
    pub points_gained: u32,
    pub tray_completed: bool,
    pub blitz_reset_triggered: bool,
    pub game_over: bool,
}

#[derive(Copy, Clone, Debug)]
pub struct GameSnapshot {
    pub mode: GameMode,
    pub seed: u32,
    pub rng_state: u32,
    pub cosmetic_rng_state: u32,
    pub board: u64,
    pub cell_colors: [u8; 64],
    pub tray: [u8; 3],
    pub tray_colors: [u8; 3],
    pub remaining_mask: u8,
    pub tray_index: u32,
    pub placements: u32,
    pub score: u32,
    pub streak: u16,
    pub max_streak: u16,
    pub fuse: u8,
    pub total_lines: u32,
    pub all_clears: u16,
    pub resets: u16,
    pub game_over: bool,
    pub deal_status: DealStatus,
    pub tray_start_board: u64,
    pub tray_start_colors: [u8; 64],
    pub witness: [WitnessStep; 3],
}

pub struct GameEngine {
    pub mode: GameMode,
    pub seed: u32,
    pub rng: Rng,
    pub cosmetic_rng: Rng,
    pub board: u64,
    pub cell_colors: [u8; 64],
    pub tray: [u8; 3],
    pub tray_colors: [u8; 3],
    pub remaining_mask: u8,
    pub tray_index: u32,
    pub placements: u32,
    pub score: u32,
    pub streak: u16,
    pub max_streak: u16,
    pub fuse: u8,
    pub total_lines: u32,
    pub all_clears: u16,
    pub resets: u16,
    pub game_over: bool,
    pub deal_status: DealStatus,
    pub tray_start_board: u64,
    pub tray_start_colors: [u8; 64],
    pub witness: [WitnessStep; 3],
    pub daily: Option<DailyChallenge>,
}

impl GameEngine {
    pub fn new(mode: GameMode, seed: u32) -> Self {
        Self::new_with_board(mode, seed, 0)
    }

    pub fn new_with_board(mode: GameMode, seed: u32, initial_board: u64) -> Self {
        let mut cell_colors = [0u8; 64];
        if initial_board != 0 {
            let mut m = initial_board;
            while m != 0 {
                let bit = m.trailing_zeros() as usize;
                // Deterministic pleasing pattern color per starting cell
                cell_colors[bit] = (((bit & 7) + (bit >> 3)) % 6) as u8;
                m &= m - 1;
            }
        }
        let mut engine = Self {
            mode,
            seed,
            rng: Rng::new(mix32(seed ^ 0xA1B2_C3D4)),
            cosmetic_rng: Rng::new(mix32(seed ^ 0x5EED_C010)),
            board: initial_board,
            cell_colors,
            tray: [0; 3],
            tray_colors: [0, 1, 2],
            remaining_mask: 0b111,
            tray_index: 0,
            placements: 0,
            score: 0,
            streak: 0,
            max_streak: 0,
            fuse: 0,
            total_lines: 0,
            all_clears: 0,
            resets: 0,
            game_over: false,
            deal_status: DealStatus::Witnessed,
            tray_start_board: initial_board,
            tray_start_colors: cell_colors,
            witness: [WitnessStep::default(); 3],
            daily: if mode == GameMode::Daily {
                Some(generate_daily_challenge(seed))
            } else {
                None
            },
        };
        engine.deal_current_tray();
        engine
    }

    #[inline]
    pub fn multiplier_quarter_for_streak(streak: u16) -> u8 {
        if streak == 0 {
            4
        } else {
            (4 + (streak - 1).min(8)) as u8
        }
    }

    pub fn preview_placement(&self, slot: u8, x: u8, y: u8) -> ScorePreview {
        if self.game_over || slot >= 3 || (self.remaining_mask & (1 << slot)) == 0 {
            return ScorePreview {
                valid: false,
                lines: 0,
                cleared_rows: 0,
                cleared_cols: 0,
                cleared_cells_mask: 0,
                all_clear: false,
                points_gained: 0,
                next_streak: self.streak,
                next_fuse: self.fuse,
                next_mult_quarter: Self::multiplier_quarter_for_streak(self.streak),
            };
        }
        let pid = self.tray[slot as usize];
        let Some(sim) = simulate_placement(self.board, pid, x, y) else {
            return ScorePreview {
                valid: false,
                lines: 0,
                cleared_rows: 0,
                cleared_cols: 0,
                cleared_cells_mask: 0,
                all_clear: false,
                points_gained: 0,
                next_streak: self.streak,
                next_fuse: self.fuse,
                next_mult_quarter: Self::multiplier_quarter_for_streak(self.streak),
            };
        };

        let placement_pts = (sim.cells as u32) * 10;
        let (next_streak, next_fuse, line_pts) = if sim.lines > 0 {
            let ns = self.streak.saturating_add(1);
            let mq = Self::multiplier_quarter_for_streak(ns) as u32;
            let lp = 25u32 * (sim.lines as u32) * (sim.lines as u32) * mq;
            (ns, 3u8, lp)
        } else if self.fuse > 0 {
            let nf = self.fuse - 1;
            let ns = if nf == 0 { 0 } else { self.streak };
            (ns, nf, 0)
        } else {
            (0, 0, 0)
        };
        let all_clear_pts = if sim.all_clear { 1000 } else { 0 };
        ScorePreview {
            valid: true,
            lines: sim.lines,
            cleared_rows: sim.cleared_rows,
            cleared_cols: sim.cleared_cols,
            cleared_cells_mask: sim.cleared_cells_mask,
            all_clear: sim.all_clear,
            points_gained: placement_pts + line_pts + all_clear_pts,
            next_streak,
            next_fuse,
            next_mult_quarter: Self::multiplier_quarter_for_streak(next_streak),
        }
    }

    pub fn any_remaining_piece_fits(&self) -> bool {
        for slot in 0..3 {
            if (self.remaining_mask & (1 << slot)) != 0
                && piece_fits_anywhere(self.board, self.tray[slot])
            {
                return true;
            }
        }
        false
    }

    fn deal_current_tray(&mut self) {
        self.tray_start_board = self.board;
        self.tray_start_colors = self.cell_colors;
        self.remaining_mask = 0b111;

        match self.mode {
            GameMode::Classic => {
                let stage = classic_stage_for_tray(self.tray_index);
                let deal = generate_classic_tray(self.board, stage, &mut self.rng);
                self.tray = deal.tray;
                self.tray_colors = self.cosmetic_rng.sample_tray_colors();
                self.deal_status = deal.status;
                self.witness = deal.witness;
                if !self.any_remaining_piece_fits() {
                    self.game_over = true;
                }
            }
            GameMode::Daily => {
                if self.tray_index >= 10 {
                    self.remaining_mask = 0;
                    self.game_over = true;
                    return;
                }
                let daily = self.daily.unwrap();
                let idx = self.tray_index as usize;
                self.tray = daily.trays[idx];
                self.tray_colors = daily.colors[idx];
                self.deal_status = DealStatus::Witnessed;
                self.witness = [
                    daily.witness[idx * 3],
                    daily.witness[idx * 3 + 1],
                    daily.witness[idx * 3 + 2],
                ];
                if !self.any_remaining_piece_fits() {
                    self.game_over = true;
                }
            }
            GameMode::Blitz => {
                let (tray, colors) = get_blitz_tray(self.seed, self.tray_index);
                self.tray = tray;
                self.tray_colors = colors;
                self.deal_status = DealStatus::Witnessed;
                self.witness = [WitnessStep::default(); 3];
            }
        }
    }

    /// Execute one placement. Exact same logic for client prediction and server authority.
    pub fn place(&mut self, slot: u8, x: u8, y: u8) -> PlaceOutcome {
        if self.game_over || slot >= 3 || (self.remaining_mask & (1 << slot)) == 0 {
            return PlaceOutcome {
                valid: false,
                lines: 0,
                cleared_rows: 0,
                cleared_cols: 0,
                cleared_cells_mask: 0,
                all_clear: false,
                points_gained: 0,
                tray_completed: false,
                blitz_reset_triggered: false,
                game_over: self.game_over,
            };
        }

        let pid = self.tray[slot as usize];
        let Some(sim) = simulate_placement(self.board, pid, x, y) else {
            return PlaceOutcome {
                valid: false,
                lines: 0,
                cleared_rows: 0,
                cleared_cols: 0,
                cleared_cells_mask: 0,
                all_clear: false,
                points_gained: 0,
                tray_completed: false,
                blitz_reset_triggered: false,
                game_over: self.game_over,
            };
        };

        // Write placed piece color into cells before clearing.
        let color = self.tray_colors[slot as usize];
        let mut pm = sim.piece_mask;
        while pm != 0 {
            let bit = pm.trailing_zeros() as usize;
            self.cell_colors[bit] = color;
            pm &= pm - 1;
        }
        // Zero cleared cell colors.
        let mut cm = sim.cleared_cells_mask;
        while cm != 0 {
            let bit = cm.trailing_zeros() as usize;
            self.cell_colors[bit] = 0;
            cm &= cm - 1;
        }

        self.board = sim.post_board;
        self.remaining_mask &= !(1 << slot);
        self.placements += 1;

        // Deterministic integer scoring (Astra R2 verified formula).
        let placement_pts = (sim.cells as u32) * 10;
        let line_pts = if sim.lines > 0 {
            self.streak = self.streak.saturating_add(1);
            if self.streak > self.max_streak {
                self.max_streak = self.streak;
            }
            self.fuse = 3;
            self.total_lines += sim.lines as u32;
            let mq = Self::multiplier_quarter_for_streak(self.streak) as u32;
            25u32 * (sim.lines as u32) * (sim.lines as u32) * mq
        } else {
            if self.fuse > 0 {
                self.fuse -= 1;
                if self.fuse == 0 {
                    self.streak = 0;
                }
            }
            0
        };
        let all_clear_pts = if sim.all_clear {
            self.all_clears = self.all_clears.saturating_add(1);
            1000
        } else {
            0
        };
        let points_gained = placement_pts + line_pts + all_clear_pts;
        self.score = self.score.saturating_add(points_gained);

        let mut tray_completed = false;
        let mut blitz_reset_triggered = false;

        // Deal successor tray BEFORE checking stuck (Astra R2 P0 fix!).
        if self.remaining_mask == 0 {
            tray_completed = true;
            self.tray_index += 1;
            self.deal_current_tray();
        }

        if !self.game_over && !self.any_remaining_piece_fits() {
            if self.mode == GameMode::Blitz {
                // Blitz auto-recovery: preserve score, tray_index, remaining_mask;
                // clear board & combo, award 0 points (no All Clear bonus), increment resets.
                self.board = 0;
                self.cell_colors = [0; 64];
                self.streak = 0;
                self.fuse = 0;
                self.resets = self.resets.saturating_add(1);
                blitz_reset_triggered = true;
            } else {
                self.game_over = true;
            }
        }

        PlaceOutcome {
            valid: true,
            lines: sim.lines,
            cleared_rows: sim.cleared_rows,
            cleared_cols: sim.cleared_cols,
            cleared_cells_mask: sim.cleared_cells_mask,
            all_clear: sim.all_clear,
            points_gained,
            tray_completed,
            blitz_reset_triggered,
            game_over: self.game_over,
        }
    }

    pub fn snapshot(&self) -> GameSnapshot {
        GameSnapshot {
            mode: self.mode,
            seed: self.seed,
            rng_state: self.rng.state,
            cosmetic_rng_state: self.cosmetic_rng.state,
            board: self.board,
            cell_colors: self.cell_colors,
            tray: self.tray,
            tray_colors: self.tray_colors,
            remaining_mask: self.remaining_mask,
            tray_index: self.tray_index,
            placements: self.placements,
            score: self.score,
            streak: self.streak,
            max_streak: self.max_streak,
            fuse: self.fuse,
            total_lines: self.total_lines,
            all_clears: self.all_clears,
            resets: self.resets,
            game_over: self.game_over,
            deal_status: self.deal_status,
            tray_start_board: self.tray_start_board,
            tray_start_colors: self.tray_start_colors,
            witness: self.witness,
        }
    }

    pub fn restore(&mut self, snap: &GameSnapshot) {
        self.mode = snap.mode;
        self.seed = snap.seed;
        self.rng.state = snap.rng_state;
        self.cosmetic_rng.state = snap.cosmetic_rng_state;
        self.board = snap.board;
        self.cell_colors = snap.cell_colors;
        self.tray = snap.tray;
        self.tray_colors = snap.tray_colors;
        self.remaining_mask = snap.remaining_mask;
        self.tray_index = snap.tray_index;
        self.placements = snap.placements;
        self.score = snap.score;
        self.streak = snap.streak;
        self.max_streak = snap.max_streak;
        self.fuse = snap.fuse;
        self.total_lines = snap.total_lines;
        self.all_clears = snap.all_clears;
        self.resets = snap.resets;
        self.game_over = snap.game_over;
        self.deal_status = snap.deal_status;
        self.tray_start_board = snap.tray_start_board;
        self.tray_start_colors = snap.tray_start_colors;
        self.witness = snap.witness;
        if self.mode == GameMode::Daily && self.daily.is_none() {
            self.daily = Some(generate_daily_challenge(self.seed));
        }
    }
}

#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub struct ReplayResult {
    pub valid: bool,
    pub terminal: bool,
    pub score: u32,
    pub lines: u32,
    pub placements: u32,
    pub max_streak: u16,
    pub all_clears: u16,
    pub resets: u16,
}

/// Authoritative replay verifier: each move is packed as 3 bytes [slot, x, y].
pub fn verify_replay(mode: GameMode, seed: u32, moves: &[[u8; 3]]) -> ReplayResult {
    let mut engine = GameEngine::new(mode, seed);
    for mv in moves {
        if engine.game_over {
            return ReplayResult {
                valid: false,
                terminal: false,
                score: 0,
                lines: 0,
                placements: 0,
                max_streak: 0,
                all_clears: 0,
                resets: 0,
            };
        }
        let out = engine.place(mv[0], mv[1], mv[2]);
        if !out.valid {
            return ReplayResult {
                valid: false,
                terminal: false,
                score: 0,
                lines: 0,
                placements: 0,
                max_streak: 0,
                all_clears: 0,
                resets: 0,
            };
        }
    }
    let terminal = match mode {
        GameMode::Classic => engine.game_over,
        GameMode::Daily => engine.game_over || engine.placements == 30,
        GameMode::Blitz => true,
    };
    ReplayResult {
        valid: true,
        terminal,
        score: engine.score,
        lines: engine.total_lines,
        placements: engine.placements,
        max_streak: engine.max_streak,
        all_clears: engine.all_clears,
        resets: engine.resets,
    }
}
