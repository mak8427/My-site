// Isolated deterministic Campaign simulation engine (Astra & Opus R2 signed-off spec).
// Shares u64 bitboard primitives & simulate_placement, NEVER mutates Classic/Daily/Blitz rules.

use crate::board::{piece_fits_anywhere, simulate_placement, COL_MASKS, ROW_MASKS};
use crate::pieces::{piece_mask_at, PIECES};
use crate::rng::{mix32, Rng};
use crate::solver::sample_eligible_tray;

// Objective kinds
pub const OBJ_SCORE: u8 = 0;
pub const OBJ_LINES: u8 = 1;
pub const OBJ_STREAK: u8 = 2;
pub const OBJ_CROSS: u8 = 3;
pub const OBJ_RELICS: u8 = 4;
pub const OBJ_ALL_CLEAR: u8 = 5;
pub const OBJ_BOSS_HP: u8 = 6;
pub const OBJ_RIVAL_RACE: u8 = 7;

// Boss kinds
pub const BOSS_NONE: u8 = 0;
pub const BOSS_PIT_BOSS: u8 = 1;
pub const BOSS_ROULETTE_QUEEN: u8 = 2;
pub const BOSS_MIRROR_DEALER: u8 = 3;
pub const BOSS_ISA: u8 = 4;
pub const BOSS_CAWA: u8 = 5;
pub const BOSS_ARI: u8 = 6;
pub const BOSS_DADA: u8 = 7;
pub const BOSS_STEFANO: u8 = 8;
pub const BOSS_ICO: u8 = 9;
pub const BOSS_FERDI: u8 = 10;
pub const BOSS_MATY: u8 = 11;

// Side & Friends Boss shared constants
pub const SIDE_PLAYER: u8 = 0;
pub const SIDE_RIVAL: u8 = 1;
pub const LANE_NONE: u8 = 255; // lane encoding: 0..7 = row y, 8..15 = column (v - 8)
pub const HAZARD_COLOR: u8 = 6; // cell_colors id for boss cells (renderer skins by boss_kind)

// gm_events bitfield (u16), reset at start of every place()/cast_skill()/tempo_timeout()/chaos_reroll()
pub const EV_TELEGRAPH: u16 = 1 << 0;
pub const EV_ACTION: u16 = 1 << 1;
pub const EV_FIZZLE: u16 = 1 << 2;
pub const EV_COUNTER: u16 = 1 << 3;
pub const EV_PHASE: u16 = 1 << 4;
pub const EV_SUCCESS: u16 = 1 << 5;
pub const EV_FAIL: u16 = 1 << 6;
pub const EV_RUSH: u16 = 1 << 7;
pub const EV_FREEZE: u16 = 1 << 8;
pub const EV_DROP_OPEN: u16 = 1 << 9;
pub const EV_CHAIN: u16 = 1 << 10;
pub const EV_STRIKE: u16 = 1 << 11;
pub const EV_WHEEL: u16 = 1 << 12;
pub const EV_CRACK: u16 = 1 << 13;

// Ferdi Wildcard / Chaos Die pool: [0 (dot), 12..15 (T), 24..27 (S/Z), 36 (3x3)]
pub const WILD_POOL: [u8; 10] = [0, 12, 13, 14, 15, 24, 25, 26, 27, 36];

const COL0: u64 = 0x0101_0101_0101_0101;

// Boss-local sub-constants
const ISA_TRICK_TWIST: u8 = 1;
const ISA_TRICK_SWITCH: u8 = 2;
const ISA_TRICK_NUDGE: u8 = 3;
const ISA_FLAG_LAST_NUDGE: u8 = 1 << 5;

const CAWA_GOLD_DONE: u8 = 1 << 0;
const CAWA_CRIMSON_DONE: u8 = 1 << 1;
const CAWA_ZWISCHENZUG: u8 = 1 << 2;
const CAWA_SKIP_NEXT: u8 = 1 << 3;

const DADA_FLAG_PENDING_ARISE: u8 = 1 << 7;

const ICO_FLAG_ENRAGED: u8 = 1 << 0;
const ICO_FLAG_GUARD_BROKE: u8 = 1 << 1;
const ICO_FLAG_PARRIED: u8 = 1 << 2;

const MATY_FLAG_FREEZE_TRAY: u8 = 1 << 4;

// Wager bitflags (strictly 8x8 safe; 7x7 deferred per Astra R2)
pub const WAGER_BRITTLE_FUSE: u8 = 1 << 0;
pub const WAGER_HEAVY_FREIGHT: u8 = 1 << 1;
pub const WAGER_SEALED_RELICS: u8 = 1 << 2;
pub const WAGER_NARROW_HORIZON: u8 = 1 << 3;
pub const WAGER_PRECISION: u8 = 1 << 4;
pub const WAGER_ALT_CURRENT: u8 = 1 << 5;

// Active skill IDs
pub const SKILL_NONE: u8 = 0;
pub const SKILL_PIVOT: u8 = 1;
pub const SKILL_MORTAR: u8 = 2;
pub const SKILL_CHISEL: u8 = 3;
pub const SKILL_DETONATE: u8 = 4;
pub const SKILL_EXCHANGE: u8 = 5;
pub const SKILL_MIDAS: u8 = 6;

// Support bitflags on a skill slot
pub const SUP_ECONOMY: u8 = 1 << 0;
pub const SUP_PRECISION: u8 = 1 << 1;
pub const SUP_REFLECTION: u8 = 1 << 2;
pub const SUP_ECHO: u8 = 1 << 3;
pub const SUP_GILDED_EDGE: u8 = 1 << 4;
pub const SUP_CAST_ON_CROSS: u8 = 1 << 5;

// Encounter outcome
pub const OUTCOME_PLAYING: u8 = 0;
pub const OUTCOME_PASSED: u8 = 1;
pub const OUTCOME_JACKPOT: u8 = 2;
pub const OUTCOME_FAILED: u8 = 3;
pub const OUTCOME_RACE_DONE: u8 = 4;

// 4x4 quadrant masks for Roulette Queen Boss (0=TL, 1=TR, 2=BL, 3=BR)
pub const QUADRANT_MASKS: [u64; 4] = [
    0x0000_0000_0F0F_0F0F, // TL (x 0..3, y 0..3)
    0x0000_0000_F0F0_F0F0, // TR (x 4..7, y 0..3)
    0x0F0F_0F0F_0000_0000, // BL (x 0..3, y 4..7)
    0xF0F0_F0F0_0000_0000, // BR (x 4..7, y 4..7)
];

/// Find exact piece ID matching a normalized base bitmask (used for deterministic 90° rotation & reflection).
pub fn find_piece_by_mask(mask: u64) -> Option<u8> {
    for p in PIECES.iter() {
        if p.base_mask == mask {
            return Some(p.id);
        }
    }
    None
}

/// Rotate piece 90 degrees clockwise inside its bounding box and normalize to (0,0).
pub fn rotate_piece_90(piece_id: u8) -> u8 {
    let p = &PIECES[piece_id as usize];
    let mut coords = [(0u8, 0u8); 9];
    let mut n = 0usize;
    let mut min_x = 8u8;
    let mut min_y = 8u8;
    for y in 0..p.height {
        for x in 0..p.width {
            if ((p.base_mask >> (y * 8 + x)) & 1) != 0 {
                // 90° CW: (x, y) -> (height - 1 - y, x)
                let nx = p.height - 1 - y;
                let ny = x;
                coords[n] = (nx, ny);
                n += 1;
                if nx < min_x { min_x = nx; }
                if ny < min_y { min_y = ny; }
            }
        }
    }
    let mut out = 0u64;
    for i in 0..n {
        let nx = coords[i].0 - min_x;
        let ny = coords[i].1 - min_y;
        out |= 1u64 << (ny * 8 + nx);
    }
    find_piece_by_mask(out).unwrap_or(piece_id)
}

/// Reflect piece horizontally inside its bounding box and normalize to (0,0).
pub fn mirror_piece_h(piece_id: u8) -> u8 {
    let p = &PIECES[piece_id as usize];
    let mut out = 0u64;
    for y in 0..p.height {
        for x in 0..p.width {
            if ((p.base_mask >> (y * 8 + x)) & 1) != 0 {
                let nx = p.width - 1 - x;
                out |= 1u64 << (y * 8 + nx);
            }
        }
    }
    find_piece_by_mask(out).unwrap_or(piece_id)
}

#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub struct BuildConfig {
    pub insight: u8,          // 0..=6 (next-tray preview 1/2/3 at 2/4/6)
    pub resolve: u8,          // 0..=6 (fuse shield 1/2 at 2/5, hazard ward at 6)
    pub focus: u8,            // 0..=6 (starting energy 2 + focus/2, cap 5)
    pub has_hold: bool,       // Croupier innate or gear
    pub has_redeal: bool,     // Cardsharp innate
    pub skill_a: u8,          // Active skill slot 0
    pub skill_a_sup: u8,      // Support bitflags for slot 0
    pub skill_b: u8,          // Active skill slot 1
    pub skill_b_sup: u8,      // Support bitflags for slot 1
    pub bonus_start_energy: i8, // e.g. Core +1, Midas Felt -1
    pub max_energy_mod: i8,   // e.g. Cartographer -2
    pub cartographer: bool,   // Reveal full next tray
    pub last_ember: bool,     // First 2 combo breaks leave 1 pip; normal fuse resets to 2
    pub midas_felt: bool,     // First natural cross-clear gilds up to 4 adjacent occupied cells
    pub glass_compass: bool,  // Cross-clears grant +2 energy once/tray; singles grant 0
    pub architect_glove: bool, // First skill cast each encounter costs -1 Energy (min 1)
    pub edge_bonus: bool,     // Spatial affix: edge row/col clears deal +25% Boss damage
    pub bulky_energy: bool,   // Spatial affix: bulky clear grants +1 supplemental energy (capped)
    // Friends' Table signature Uniques (b[12] bits 17..24)
    pub sleight_glove: bool,    // bit 17: Pivot mode 3 swaps slot with next_tray[0]
    pub gambit_lens: bool,      // bit 18: Contested Pot row and col can each be claimed once/tray
    pub capacitor_core: bool,   // bit 19: Every 3rd natural clear fires 4-cell Rivet Laser
    pub system_interface: bool, // bit 20: Mini-directive every 3 trays (+150 pts +1 supp energy)
    pub starr_keychain: bool,   // bit 21: Encounter-start Starr Drop roll
    pub colossus_knuckle: bool, // bit 22: After cross-clear, next clear this tray x1.5 (1/tray)
    pub chaos_die: bool,        // bit 23: 1/enc bb_camp_chaos_reroll(slot)
    pub sugar_cube: bool,       // bit 24: While streak >= 2, +10%/streak above 1 (max +30%)
}

impl Default for BuildConfig {
    fn default() -> Self {
        Self {
            insight: 2,
            resolve: 0,
            focus: 2,
            has_hold: true,
            has_redeal: false,
            skill_a: SKILL_PIVOT,
            skill_a_sup: 0,
            skill_b: SKILL_NONE,
            skill_b_sup: 0,
            bonus_start_energy: 0,
            max_energy_mod: 0,
            cartographer: false,
            last_ember: false,
            midas_felt: false,
            glass_compass: false,
            architect_glove: false,
            edge_bonus: false,
            bulky_energy: false,
            sleight_glove: false,
            gambit_lens: false,
            capacitor_core: false,
            system_interface: false,
            starr_keychain: false,
            colossus_knuckle: false,
            chaos_die: false,
            sugar_cube: false,
        }
    }
}

#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub struct EncounterConfig {
    pub seed: u32,
    pub chapter: u8,          // 1..=3 (sets base stage pressure)
    pub objective_kind: u8,
    pub pass_target: u32,
    pub jackpot_target: u32,
    pub max_placements: u16,  // e.g. 24..36 (8..12 trays)
    pub initial_board: u64,
    pub initial_relics: u64,
    pub initial_hazard: u64,  // Boss-owned occupied cells at start (subset of board)
    pub initial_armor: u64,   // Armored boss cells at start (subset of hazard)
    pub wager_flags: u8,
    pub boss_kind: u8,
    pub boss_hp: u32,
    pub boss_param: u32,      // Boss config bitfield (bit 0 = Maty wall-clock tempo enabled)
    pub contested_pot_enabled: bool,
}

#[derive(Copy, Clone, Debug)]
pub struct CampaignStepResult {
    pub valid: bool,
    pub lines: u8,
    pub cleared_rows: u8,
    pub cleared_cols: u8,
    pub cleared_cells_mask: u64,
    pub all_clear: bool,
    pub points_gained: u32,
    pub boss_damage: u32,
    pub pot_claimed: bool,
    pub tray_completed: bool,
    pub auto_cast_fired: bool,
    pub earned_fourth_cast: bool,
    pub outcome: u8,
}

#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub struct CampaignState {
    pub cfg: EncounterConfig,
    pub build: BuildConfig,
    pub board: u64,
    pub relics: u64,
    pub gilded: u64,
    pub cell_colors: [u8; 64],
    pub tray: [u8; 3],
    pub tray_colors: [u8; 3],
    pub next_tray: [u8; 3],
    pub next_tray_colors: [u8; 3],
    pub remaining_mask: u8,
    pub tray_index: u16,
    pub placements: u16,
    pub hold_piece: u8,
    pub hold_color: u8,
    pub hold_used_this_tray: bool,
    pub hold_draw_offset: u16,
    pub redeal_used: bool,
    pub fuse_shields_left: u8,
    pub midas_felt_used: bool,
    pub score: u32,
    pub boss_hp: u32,
    pub hot_quadrant: u8, // 0..3 or 255
    pub boss_shift_mod: u8, // Mirror Dealer rotating modifier flag (shifts every 3 trays)
    pub contested_row: u8, // 0..7 or 255
    pub contested_col: u8, // 0..7 or 255
    pub contested_claimed: bool,
    pub pot_score: u32,
    pub streak: u16,
    pub max_streak: u16,
    pub fuse: u8,
    pub total_lines: u16,
    pub multi_clears: u16,
    pub cross_clears: u16,
    pub all_clears: u16,
    pub relics_initial: u8,
    pub relics_cleared: u8,
    pub energy: u8,
    pub max_energy: u8,
    pub supp_energy_gained: u8, // Hard cap 3 per encounter (Astra R2)
    pub overflow_shards: u16,   // Energy overflow -> Crafting Shards (Opus R2)
    pub casts_used: u8,
    pub max_casts: u8,          // 3 base, +1 earned on natural 3+ clear (hard max 4)
    pub earned_fourth_cast: bool,
    pub cast_this_turn: bool,
    pub tray_first_clear_done: bool,
    pub auto_cast_this_tray: bool,
    pub skill_a_uses: u8,
    pub skill_b_uses: u8,
    pub echo_used: bool,
    pub echo_armed_cost: u8, // actual paid Energy cost to refund on 2+ clear (0 = unarmed)
    pub outcome: u8,
    // --- Friends Boss Framework fields (Copy, zero allocations) ---
    pub side: u8,            // SIDE_PLAYER / SIDE_RIVAL
    pub hazard: u64,         // boss-owned occupied cells (hazard ⊆ board, hazard ∩ relics = 0)
    pub armor: u64,          // ⊆ hazard: Reinforced cells survive their first line clear
    pub marks: u64,          // authoritative telegraph mask (zone/target cells UI highlights)
    pub gm_phase: u8,
    pub gm_gauge: u8,
    pub gm_pending: u8,
    pub gm_arg: u8,
    pub gm_count: u8,
    pub gm_flags: u8,
    pub lane_a: u8,
    pub lane_b: u8,
    pub gm_deadline: u8,
    pub dmg_mult_pct: u16,   // 100 = neutral; applied to Boss damage or race line pts
    pub dmg_mult_left: u8,   // natural clears remaining under dmg_mult_pct
    pub rival_bonus: u32,    // points credited to Rival (player side only), added in resolve_race
    pub gm_events: u16,
    pub gm_event_arg: u8,
    pub gm_event_mask: u64,
    // --- Friends Unique state fields ---
    pub chaos_die_used: bool,
    pub colossus_armed: bool,
    pub colossus_used_this_tray: bool,
    pub cap_core_clears: u8,
    pub pot_row_claimed: bool,
    pub pot_col_claimed: bool,
    pub starr_keychain_tier: u8,
    pub starr_gild_pending: bool,
    pub sys_dir_kind: u8,
    pub sys_dir_lane: u8,
    pub sys_dir_deadline: u8,
    pub sys_dir_last: u8,
}

impl CampaignState {
    pub fn new(cfg: EncounterConfig, build: BuildConfig) -> Self {
        Self::new_with_side(cfg, build, SIDE_PLAYER)
    }

    pub fn new_with_side(cfg: EncounterConfig, build: BuildConfig, side: u8) -> Self {
        let mut cell_colors = [0u8; 64];
        let mut board = cfg.initial_board | cfg.initial_hazard | cfg.initial_armor;
        let mut relics = cfg.initial_relics & board;
        let hazard = (cfg.initial_hazard | cfg.initial_armor) & !relics;
        let armor = cfg.initial_armor & hazard;
        // Apply Sealed Relics wager if active (Resolve 6 Hazard Ward reduces extra relics by 1)
        if (cfg.wager_flags & WAGER_SEALED_RELICS) != 0 {
            let mut rng = Rng::new(mix32(cfg.seed ^ 0x5EA1_ED01));
            let target_added = if build.resolve >= 6 { 2u8 } else { 3u8 };
            let mut added = 0u8;
            for _ in 0..40 {
                if added >= target_added { break; }
                let x = (1 + rng.next_range(6)) as u8;
                let y = (1 + rng.next_range(6)) as u8;
                let bit = 1u64 << (y * 8 + x);
                if (relics & bit) == 0 && (hazard & bit) == 0 {
                    board |= bit;
                    relics |= bit;
                    added += 1;
                }
            }
        }
        let mut m = board;
        while m != 0 {
            let b = m.trailing_zeros() as usize;
            let bit = 1u64 << b;
            cell_colors[b] = if (hazard & bit) != 0 {
                HAZARD_COLOR
            } else {
                (((b & 7) + (b >> 3)) % 6) as u8
            };
            m &= m - 1;
        }

        let max_energy = (6i8 + build.max_energy_mod).clamp(2, 6) as u8;
        let base_start = (2 + (build.focus / 2)).min(5) as i8 + build.bonus_start_energy;
        let start_energy = base_start.clamp(0, max_energy as i8) as u8;
        let mut shields = if build.resolve >= 5 { 2 } else if build.resolve >= 2 { 1 } else { 0 };
        if build.last_ember {
            shields = shields.max(2);
        }

        let (tray, tray_colors) = Self::sample_indexed_tray(cfg.seed, cfg.chapter, cfg.wager_flags, 0);
        let (next_tray, next_tray_colors) = Self::sample_indexed_tray(cfg.seed, cfg.chapter, cfg.wager_flags, 1);

        let mut st = Self {
            cfg,
            build,
            board,
            relics,
            gilded: 0,
            cell_colors,
            tray,
            tray_colors,
            next_tray,
            next_tray_colors,
            remaining_mask: 0b111,
            tray_index: 0,
            placements: 0,
            hold_piece: 255,
            hold_color: 0,
            hold_used_this_tray: false,
            hold_draw_offset: 0,
            redeal_used: false,
            fuse_shields_left: shields,
            midas_felt_used: false,
            score: 0,
            boss_hp: cfg.boss_hp,
            hot_quadrant: if cfg.boss_kind == BOSS_ROULETTE_QUEEN {
                (mix32(cfg.seed ^ 0x9001) & 3) as u8
            } else {
                255
            },
            boss_shift_mod: if cfg.boss_kind == BOSS_MIRROR_DEALER {
                WAGER_ALT_CURRENT
            } else {
                0
            },
            contested_row: 255,
            contested_col: 255,
            contested_claimed: false,
            pot_score: 0,
            streak: 0,
            max_streak: 0,
            fuse: 0,
            total_lines: 0,
            multi_clears: 0,
            cross_clears: 0,
            all_clears: 0,
            relics_initial: relics.count_ones() as u8,
            relics_cleared: 0,
            energy: start_energy,
            max_energy,
            supp_energy_gained: 0,
            overflow_shards: 0,
            casts_used: 0,
            max_casts: 3,
            earned_fourth_cast: false,
            cast_this_turn: false,
            tray_first_clear_done: false,
            auto_cast_this_tray: false,
            skill_a_uses: 0,
            skill_b_uses: 0,
            echo_used: false,
            echo_armed_cost: 0,
            outcome: OUTCOME_PLAYING,
            side,
            hazard,
            armor,
            marks: 0,
            gm_phase: 0,
            gm_gauge: 0,
            gm_pending: 0,
            gm_arg: 0,
            gm_count: 0,
            gm_flags: 0,
            lane_a: LANE_NONE,
            lane_b: LANE_NONE,
            gm_deadline: 0,
            dmg_mult_pct: 100,
            dmg_mult_left: 0,
            rival_bonus: 0,
            gm_events: 0,
            gm_event_arg: 0,
            gm_event_mask: 0,
            chaos_die_used: false,
            colossus_armed: false,
            colossus_used_this_tray: false,
            cap_core_clears: 0,
            pot_row_claimed: false,
            pot_col_claimed: false,
            starr_keychain_tier: 0,
            starr_gild_pending: false,
            sys_dir_kind: 0,
            sys_dir_lane: LANE_NONE,
            sys_dir_deadline: 0,
            sys_dir_last: 0,
        };
        st.refresh_contested_pot();
        st.boss_init();
        st.uniques_init();
        st
    }

    /// Immutable indexed tray stream — completely independent of board occupancy so Rival & Player share identical pieces!
    pub fn sample_indexed_tray(seed: u32, chapter: u8, wager_flags: u8, tray_index: u16) -> ([u8; 3], [u8; 3]) {
        let base_stage = match chapter {
            1 => if tray_index < 3 { 0 } else { 1 },
            2 => if tray_index < 2 { 1 } else { 2 },
            _ => if tray_index < 2 { 1 } else if tray_index < 6 { 2 } else { 3 },
        };
        let mut rng = Rng::new(mix32(
            seed ^ (tray_index as u32).wrapping_mul(0x9E37_79B9) ^ 0xCA00_F1A7,
        ));
        let mut tray = sample_eligible_tray(&mut rng, base_stage, false);
        // Heavy Freight wager: every 3rd tray guarantees at least 1 bulky piece (ids 28..=36).
        if (wager_flags & WAGER_HEAVY_FREIGHT) != 0 && (tray_index % 3 == 2) {
            let has_bulky = tray.iter().any(|&id| PIECES[id as usize].bulky);
            if !has_bulky {
                tray[2] = 28 + (rng.next_range(8) as u8); // 5-bar / big-L / 2x3 rect
            }
        }
        let mut crng = Rng::new(mix32(
            seed ^ (tray_index as u32).wrapping_mul(0x517C_C1B7) ^ 0xC010_CA01,
        ));
        let colors = crng.sample_tray_colors();
        (tray, colors)
    }

    pub fn effective_wagers(&self) -> u8 {
        self.cfg.wager_flags | self.boss_shift_mod
    }

    pub fn preview_count(&self) -> u8 {
        if self.cfg.boss_kind == BOSS_STEFANO && self.gm_arg == 8 {
            return 0; // Stefano MYTHIC Sandstorm hides Next-Tray preview
        }
        let mut c = if self.build.cartographer {
            3
        } else if self.build.insight >= 6 {
            3
        } else if self.build.insight >= 4 {
            2
        } else if self.build.insight >= 2 {
            1
        } else {
            0
        };
        if self.starr_keychain_tier == 4 {
            c = (c + 1).min(3);
        }
        if (self.effective_wagers() & WAGER_NARROW_HORIZON) != 0 && self.build.resolve < 6 && c > 0 {
            c -= 1;
        }
        c
    }

    fn refresh_contested_pot(&mut self) {
        self.pot_row_claimed = false;
        self.pot_col_claimed = false;
        if !self.cfg.contested_pot_enabled {
            self.contested_row = 255;
            self.contested_col = 255;
            self.contested_claimed = false;
            return;
        }
        let h = mix32(self.cfg.seed ^ (self.tray_index as u32).wrapping_mul(0x45D9_F3B) ^ 0x9077);
        self.contested_row = (h & 7) as u8;
        self.contested_col = ((h >> 3) & 7) as u8;
        self.contested_claimed = false;
    }

    fn fuse_reset_value(&self) -> u8 {
        let brittle = (self.effective_wagers() & WAGER_BRITTLE_FUSE) != 0 && self.build.resolve < 6;
        if brittle || self.build.last_ember {
            2
        } else {
            3
        }
    }

    #[inline]
    pub fn mult_quarter(&self) -> u8 {
        if self.streak == 0 {
            4
        } else {
            (4 + (self.streak - 1).min(8)) as u8
        }
    }

    fn grant_energy(&mut self, amount: u8, supplemental: bool) {
        let mut grant = amount;
        if supplemental {
            let room = 3u8.saturating_sub(self.supp_energy_gained);
            grant = grant.min(room);
            self.supp_energy_gained = self.supp_energy_gained.saturating_add(grant);
        }
        if grant == 0 {
            return;
        }
        let total = self.energy.saturating_add(grant);
        if total > self.max_energy {
            // Opus R2: Energy overflow converts to Crafting Shards (zero power creep, zero wasted feel!)
            self.overflow_shards = self.overflow_shards.saturating_add((total - self.max_energy) as u16 * 5);
            self.energy = self.max_energy;
        } else {
            self.energy = total;
        }
    }

    pub fn skill_cost(&self, skill_id: u8, sup_flags: u8) -> u8 {
        let base: u8 = match skill_id {
            SKILL_PIVOT => 2,
            SKILL_MORTAR => 3,
            SKILL_CHISEL => 3,
            SKILL_DETONATE => 4,
            SKILL_EXCHANGE => 3,
            SKILL_MIDAS => 2,
            _ => 99,
        };
        let mut c = base;
        if (sup_flags & SUP_ECONOMY) != 0 && c > 1 {
            c -= 1;
        }
        if self.build.architect_glove && self.casts_used == 0 && c > 1 {
            c -= 1;
        }
        c.max(1)
    }

    pub fn can_cast_slot(&self, skill_slot: u8) -> bool {
        if self.outcome != OUTCOME_PLAYING || self.cast_this_turn || self.casts_used >= self.max_casts {
            return false;
        }
        let (sid, sup, uses) = if skill_slot == 0 {
            (self.build.skill_a, self.build.skill_a_sup, self.skill_a_uses)
        } else {
            (self.build.skill_b, self.build.skill_b_sup, self.skill_b_uses)
        };
        if sid == SKILL_NONE {
            return false;
        }
        let once_only = sid == SKILL_MORTAR || sid == SKILL_CHISEL || sid == SKILL_DETONATE || (sup & SUP_ECONOMY) != 0;
        if once_only && uses >= 1 {
            return false;
        }
        self.energy >= self.skill_cost(sid, sup)
    }

    /// Hold / Swap tray piece with Hold slot (once per tray, Croupier verb).
    pub fn use_hold(&mut self, tray_slot: u8) -> bool {
        if self.outcome != OUTCOME_PLAYING || !self.build.has_hold || self.hold_used_this_tray {
            return false;
        }
        if tray_slot >= 3 || (self.remaining_mask & (1 << tray_slot)) == 0 {
            return false;
        }
        let s = tray_slot as usize;
        if self.hold_piece == 255 {
            // Move piece into Hold and draw replacement from next_tray[0]; refill next_tray[2]
            // from an independent deterministic stream so upcoming indexed trays are NEVER duplicated!
            self.hold_piece = self.tray[s];
            self.hold_color = self.tray_colors[s];
            self.tray[s] = self.next_tray[0];
            self.tray_colors[s] = self.next_tray_colors[0];
            let draw_idx = self.hold_draw_offset;
            self.hold_draw_offset = self.hold_draw_offset.wrapping_add(1);
            let (fresh, fcol) = Self::sample_indexed_tray(
                self.cfg.seed ^ 0x401D_57AE,
                self.cfg.chapter,
                self.effective_wagers(),
                draw_idx,
            );
            self.next_tray[0] = self.next_tray[1];
            self.next_tray[1] = self.next_tray[2];
            self.next_tray[2] = fresh[0];
            self.next_tray_colors[0] = self.next_tray_colors[1];
            self.next_tray_colors[1] = self.next_tray_colors[2];
            self.next_tray_colors[2] = fcol[0];
        } else {
            core::mem::swap(&mut self.hold_piece, &mut self.tray[s]);
            core::mem::swap(&mut self.hold_color, &mut self.tray_colors[s]);
        }
        self.hold_used_this_tray = true;
        // Isa Sleight of Hand dodge: Holding the targeted tray slot dodges Twist/Switcheroo!
        if self.cfg.boss_kind == BOSS_ISA
            && self.side == SIDE_PLAYER
            && (self.gm_pending == ISA_TRICK_TWIST || self.gm_pending == ISA_TRICK_SWITCH)
            && self.gm_arg == tray_slot
        {
            self.gm_arg = 255;
        }
        self.update_outcome();
        true
    }

    /// Cardsharp innate Redeal (1/enc seeded previewable alternate tray).
    pub fn preview_redeal_tray(&self) -> ([u8; 3], [u8; 3]) {
        Self::sample_indexed_tray(self.cfg.seed ^ 0x5EED_DEA1, self.cfg.chapter, self.effective_wagers(), self.tray_index)
    }

    pub fn use_redeal(&mut self) -> bool {
        if self.outcome != OUTCOME_PLAYING || !self.build.has_redeal || self.redeal_used {
            return false;
        }
        let (alt, acol) = self.preview_redeal_tray();
        for s in 0..3 {
            if (self.remaining_mask & (1 << s)) != 0 {
                self.tray[s] = alt[s];
                self.tray_colors[s] = acol[s];
            }
        }
        self.redeal_used = true;
        self.update_outcome();
        true
    }

    /// Cast an Active Skill Gem deterministically.
    /// `arg0`: tray slot (0..2) or board x (0..7); `arg1`: board y (0..7) or mode (0=rotate, 1=mirror for Reflection).
    pub fn cast_skill(&mut self, skill_slot: u8, arg0: u8, arg1: u8) -> CampaignStepResult {
        let mut res = CampaignStepResult {
            valid: false, lines: 0, cleared_rows: 0, cleared_cols: 0, cleared_cells_mask: 0,
            all_clear: false, points_gained: 0, boss_damage: 0, pot_claimed: false,
            tray_completed: false, auto_cast_fired: false, earned_fourth_cast: false, outcome: self.outcome,
        };
        if !self.can_cast_slot(skill_slot) {
            return res;
        }
        self.gm_events = 0;
        self.gm_event_arg = 0;
        self.gm_event_mask = 0;
        let (sid, sup) = if skill_slot == 0 {
            (self.build.skill_a, self.build.skill_a_sup)
        } else {
            (self.build.skill_b, self.build.skill_b_sup)
        };
        let cost = self.skill_cost(sid, sup);

        let mut check_dada_seals = false;
        let mut had_seals_before = false;

        match sid {
            SKILL_PIVOT => {
                if arg0 >= 3 || (self.remaining_mask & (1 << arg0)) == 0 {
                    return res;
                }
                if arg1 == 3 && self.build.sleight_glove {
                    let s = arg0 as usize;
                    core::mem::swap(&mut self.tray[s], &mut self.next_tray[0]);
                    core::mem::swap(&mut self.tray_colors[s], &mut self.next_tray_colors[0]);
                    res.valid = true;
                } else {
                    let old = self.tray[arg0 as usize];
                    let new_id = if arg1 == 1 && (sup & SUP_REFLECTION) != 0 {
                        mirror_piece_h(old)
                    } else {
                        let r1 = rotate_piece_90(old);
                        if arg1 == 2 && (sup & SUP_PRECISION) != 0 { rotate_piece_90(r1) } else { r1 }
                    };
                    self.tray[arg0 as usize] = new_id;
                    res.valid = true;
                }
            }
            SKILL_EXCHANGE => {
                if arg0 >= 3 || (self.remaining_mask & (1 << arg0)) == 0 {
                    return res;
                }
                let s = arg0 as usize;
                core::mem::swap(&mut self.tray[s], &mut self.next_tray[0]);
                core::mem::swap(&mut self.tray_colors[s], &mut self.next_tray_colors[0]);
                if arg1 == 1 && (sup & SUP_REFLECTION) != 0 {
                    self.tray[s] = mirror_piece_h(self.tray[s]);
                }
                res.valid = true;
            }
            SKILL_CHISEL => {
                if arg0 >= 8 || arg1 >= 8 { return res; }
                let bit = 1u64 << (arg1 * 8 + arg0);
                // Cannot remove empty cell, protected relic, or armored cell!
                if (self.board & bit) == 0 || (self.relics & bit) != 0 || (self.armor & bit) != 0 {
                    return res;
                }
                let mut rm = bit;
                // Precision support removes a second adjacent ordinary/non-armored occupied cell deterministically
                if (sup & SUP_PRECISION) != 0 {
                    for (dx, dy) in [(1i8, 0), (-1, 0), (0, 1), (0, -1)] {
                        let nx = arg0 as i8 + dx;
                        let ny = arg1 as i8 + dy;
                        if (0..8).contains(&nx) && (0..8).contains(&ny) {
                            let nb = 1u64 << ((ny as u8) * 8 + (nx as u8));
                            if (self.board & nb) != 0 && (self.relics & nb) == 0 && (self.armor & nb) == 0 {
                                rm |= nb;
                                break;
                            }
                        }
                    }
                }
                let had_seals = (self.hazard & !self.armor) != 0;
                self.board &= !rm;
                self.gilded &= !rm;
                self.hazard &= !rm;
                let mut r = rm;
                while r != 0 {
                    let idx = r.trailing_zeros() as usize;
                    self.cell_colors[idx] = 0;
                    r &= r - 1;
                }
                res.cleared_cells_mask = rm;
                res.valid = true;
                check_dada_seals = true;
                had_seals_before = had_seals;
            }
            SKILL_DETONATE => {
                // Clear 2x2 area of ordinary (non-relic, non-armor) cells, streak-neutral, never fakes natural lines or Gilded payouts!
                if arg0 > 6 || arg1 > 6 { return res; }
                let mut area = 0u64;
                for dy in 0..2 {
                    for dx in 0..2 {
                        area |= 1u64 << ((arg1 + dy) * 8 + (arg0 + dx));
                    }
                }
                let rm = self.board & area & !self.relics & !self.armor;
                if rm == 0 { return res; }
                let had_seals = (self.hazard & !self.armor) != 0;
                self.board &= !rm;
                self.gilded &= !rm;
                self.hazard &= !rm;
                let mut r = rm;
                while r != 0 {
                    let idx = r.trailing_zeros() as usize;
                    self.cell_colors[idx] = 0;
                    r &= r - 1;
                }
                res.cleared_cells_mask = rm;
                res.valid = true;
                check_dada_seals = true;
                had_seals_before = had_seals;
            }
            SKILL_MIDAS => {
                // Mark up to 2x2 occupied ordinary cells Gilded (Precision: +1 adjacent cell)
                if arg0 > 6 || arg1 > 6 { return res; }
                let mut area = 0u64;
                for dy in 0..2 {
                    for dx in 0..2 {
                        area |= 1u64 << ((arg1 + dy) * 8 + (arg0 + dx));
                    }
                }
                let targets = self.board & area & !self.relics & !self.hazard;
                if targets == 0 { return res; }
                self.gilded |= targets;
                if (sup & SUP_PRECISION) != 0 && arg0 + 2 < 8 {
                    let extra = 1u64 << (arg1 * 8 + arg0 + 2);
                    if (self.board & extra) != 0 && (self.relics & extra) == 0 && (self.hazard & extra) == 0 {
                        self.gilded |= extra;
                    }
                }
                res.valid = true;
            }
            SKILL_MORTAR => {
                // Place a single 1x1 cell at (arg0, arg1) — counts as a natural clear (Opus R2)!
                if arg0 >= 8 || arg1 >= 8 { return res; }
                let Some(sim) = simulate_placement(self.board, 0, arg0, arg1) else {
                    return res;
                };
                self.energy -= cost;
                self.casts_used += 1;
                self.cast_this_turn = true;
                if skill_slot == 0 { self.skill_a_uses += 1; } else { self.skill_b_uses += 1; }
                if (sup & SUP_ECHO) != 0 && !self.echo_used {
                    self.echo_armed_cost = cost;
                }
                self.cell_colors[(arg1 * 8 + arg0) as usize] = 3; // gold-chartreuse mortar tile
                let out = self.resolve_natural_sim(sim, false, false);
                // Clear armed echo if Mortar itself did not clear 2+ lines (no lingering free refund on a different skill)
                if !self.echo_used && self.echo_armed_cost != 0 {
                    self.echo_armed_cost = 0;
                }
                if (sup & SUP_GILDED_EDGE) != 0 {
                    let mut added = 0u8;
                    for (dx, dy) in [(1i8, 0), (-1, 0), (0, 1), (0, -1)] {
                        if added >= 2 { break; }
                        let nx = arg0 as i8 + dx;
                        let ny = arg1 as i8 + dy;
                        if (0..8).contains(&nx) && (0..8).contains(&ny) {
                            let b = 1u64 << ((ny as u8) * 8 + (nx as u8));
                            if (self.board & b) != 0 && (self.relics & b) == 0 && (self.hazard & b) == 0 && (self.gilded & b) == 0 {
                                self.gilded |= b;
                                added += 1;
                            }
                        }
                    }
                }
                return out;
            }
            _ => return res,
        }

        // Deduct cost & usage BEFORE boss hooks (so Dada directive/phase energy rewards refill spent energy instead of overflowing!)
        self.energy -= cost;
        self.casts_used += 1;
        self.cast_this_turn = true;
        if skill_slot == 0 { self.skill_a_uses += 1; } else { self.skill_b_uses += 1; }
        if (sup & SUP_ECHO) != 0 && !self.echo_used {
            self.echo_armed_cost = cost;
        }

        // Apply Gilded Edge support on non-Mortar board skills (ordinary non-relic, non-hazard cells only)
        if (sup & SUP_GILDED_EDGE) != 0 && (sid == SKILL_CHISEL || sid == SKILL_DETONATE || sid == SKILL_MIDAS) {
            let mut added = 0u8;
            for dy in -1i8..=2 {
                for dx in -1i8..=2 {
                    if added >= 2 { break; }
                    let nx = arg0 as i8 + dx;
                    let ny = arg1 as i8 + dy;
                    if (0..8).contains(&nx) && (0..8).contains(&ny) {
                        let b = 1u64 << ((ny as u8) * 8 + (nx as u8));
                        if (self.board & b) != 0 && (self.relics & b) == 0 && (self.hazard & b) == 0 && (self.gilded & b) == 0 {
                            self.gilded |= b;
                            added += 1;
                        }
                    }
                }
            }
        }

        // Dada Iron Seal break & Directive 4 check after Chisel/Detonate (after energy deduction & Gilded Edge)
        if check_dada_seals && self.cfg.boss_kind == BOSS_DADA && self.side == SIDE_PLAYER {
            if had_seals_before && (self.hazard & !self.armor) == 0 && self.gm_phase == 1 {
                self.gm_events |= EV_COUNTER;
            }
            if self.gm_arg == 4 && (self.hazard & !self.armor) == 0 {
                let mut dmg = 0u32;
                self.dada_complete_directive(&mut dmg, false);
                res.boss_damage = dmg;
            }
        }

        self.update_outcome();
        res.outcome = self.outcome;
        res
    }

    /// Authoritative natural placement + strict trigger order (Astra R2).
    pub fn place(&mut self, slot: u8, x: u8, y: u8) -> CampaignStepResult {
        let invalid = CampaignStepResult {
            valid: false, lines: 0, cleared_rows: 0, cleared_cols: 0, cleared_cells_mask: 0,
            all_clear: false, points_gained: 0, boss_damage: 0, pot_claimed: false,
            tray_completed: false, auto_cast_fired: false, earned_fourth_cast: false, outcome: self.outcome,
        };
        if self.outcome != OUTCOME_PLAYING || slot >= 3 || (self.remaining_mask & (1 << slot)) == 0 {
            return invalid;
        }
        let pid = self.tray[slot as usize];
        let Some(sim) = simulate_placement(self.board, pid, x, y) else {
            return invalid;
        };

        self.gm_events = 0;
        self.gm_event_arg = 0;
        self.gm_event_mask = 0;

        let color = self.tray_colors[slot as usize];
        let mut pm = sim.piece_mask;
        while pm != 0 {
            let b = pm.trailing_zeros() as usize;
            self.cell_colors[b] = color;
            pm &= pm - 1;
        }
        self.remaining_mask &= !(1 << slot);
        self.placements += 1;
        let was_bulky = PIECES[pid as usize].bulky;
        self.resolve_natural_sim(sim, was_bulky, true)
    }

    fn resolve_natural_sim(
        &mut self,
        sim: crate::board::PlacementSim,
        was_bulky: bool,
        advance_tray_and_turn: bool,
    ) -> CampaignStepResult {
        // 1. Clear cells, relics, gilded, hazard & armor masks
        let cleared_mask = sim.cleared_cells_mask;
        let survivors = cleared_mask & self.armor;
        let cleared_hazard_non_armor = cleared_mask & self.hazard & !self.armor;
        let had_non_armor_hazard = (self.hazard & !self.armor) != 0;
        let cleared_relics = (self.relics & cleared_mask).count_ones() as u8;
        let cleared_gilded = (self.gilded & cleared_mask).count_ones() as u8;
        self.relics &= !cleared_mask;
        self.gilded &= !cleared_mask;
        self.armor &= !cleared_mask;
        self.hazard &= !cleared_mask;
        self.relics_cleared = self.relics_cleared.saturating_add(cleared_relics);

        let mut cm = cleared_mask & !survivors;
        while cm != 0 {
            let b = cm.trailing_zeros() as usize;
            self.cell_colors[b] = 0;
            cm &= cm - 1;
        }
        if survivors != 0 {
            let mut sm = survivors;
            while sm != 0 {
                let b = sm.trailing_zeros() as usize;
                self.cell_colors[b] = (((b & 7) + (b >> 3)) % 6) as u8;
                sm &= sm - 1;
            }
            self.gm_events |= EV_CRACK;
            self.gm_event_mask |= survivors;
        }
        self.board = sim.post_board | survivors;
        let all_clear = sim.lines > 0 && self.board == 0;

        // 2. Quadratic integer scoring + Fuse / Fuse Shield + Boss/Unique race line modifiers
        let placement_pts = (sim.cells as u32) * 10;
        let is_cross = sim.cleared_rows > 0 && sim.cleared_cols > 0;
        let mut gadget_rush_energy = false;
        let line_pts = if sim.lines > 0 {
            self.streak = self.streak.saturating_add(1);
            if self.streak > self.max_streak { self.max_streak = self.streak; }
            self.fuse = self.fuse_reset_value();
            self.total_lines = self.total_lines.saturating_add(sim.lines as u16);
            if sim.lines >= 2 { self.multi_clears += 1; }
            if is_cross { self.cross_clears += 1; }
            let mq = self.mult_quarter() as u32;
            let mut pts = 25u32 * (sim.lines as u32) * (sim.lines as u32) * mq;
            // Alternating Current wager / Mirror Dealer shift: even trays boost Row clears +35%, odd trays boost Col clears +35%
            if (self.effective_wagers() & WAGER_ALT_CURRENT) != 0 {
                let want_row = (self.tray_index & 1) == 0;
                if (want_row && sim.cleared_rows > 0) || (!want_row && sim.cleared_cols > 0) {
                    pts = pts + (pts * 35) / 100;
                }
            }
            // Stefano symmetric Starr Drop line modifiers
            if self.cfg.boss_kind == BOSS_STEFANO {
                match self.gm_arg {
                    3 => {
                        // Rico's Ricochet: lane_a row or lane_b col +50%
                        let hit_r = self.lane_a < 8 && (sim.cleared_rows & (1 << self.lane_a)) != 0;
                        let hit_c = self.lane_b >= 8 && self.lane_b < 16 && (sim.cleared_cols & (1 << (self.lane_b - 8))) != 0;
                        if hit_r || hit_c {
                            pts = pts + pts / 2;
                        }
                    }
                    4 => {
                        // Gadget Rush: first clear of each tray +100 pts & +1 supplemental energy
                        if (self.gm_flags & 1) == 0 {
                            self.gm_flags |= 1;
                            pts = pts.saturating_add(100);
                            gadget_rush_energy = true;
                        }
                    }
                    6 => {
                        // Hypercharge: 2x line pts
                        pts = pts.saturating_mul(2);
                    }
                    8 => {
                        // Sandstorm: all clears +35%
                        pts = pts + (pts * 35) / 100;
                    }
                    9 => {
                        // LEGENDARY JACKPOT: all line pts x1.5
                        pts = pts + pts / 2;
                    }
                    _ => {}
                }
            }
            // Ferdi symmetric Lane Flip (+60% cols or rows)
            if self.cfg.boss_kind == BOSS_FERDI && self.gm_arg == 3 {
                let boost_rows = (self.gm_flags & 1) != 0;
                if (boost_rows && sim.cleared_rows > 0) || (!boost_rows && sim.cleared_cols > 0) {
                    pts = pts + (pts * 60) / 100;
                }
            }
            // Generic dmg_mult_pct in non-Boss-HP modes (races)
            if self.cfg.objective_kind != OBJ_BOSS_HP && self.dmg_mult_left > 0 {
                pts = (pts.saturating_mul(self.dmg_mult_pct as u32)) / 100;
                self.dmg_mult_left -= 1;
                if self.dmg_mult_left == 0 {
                    self.dmg_mult_pct = 100;
                }
            }
            // Ico's Colossus Knuckle Unique: after cross-clear, next natural clear this tray x1.5 (once/tray)
            if self.build.colossus_knuckle {
                if self.colossus_armed && !self.colossus_used_this_tray {
                    pts = pts + pts / 2;
                    self.colossus_armed = false;
                    self.colossus_used_this_tray = true;
                } else if is_cross && !self.colossus_used_this_tray {
                    self.colossus_armed = true;
                }
            }
            // Maty's Sugar Cube Unique: while streak >= 2, +10% per streak step above 1 (max +30%)
            if self.build.sugar_cube && self.streak >= 2 {
                let pct = ((self.streak - 1).min(3) as u32) * 10;
                pts = pts + (pts * pct) / 100;
            }
            pts
        } else {
            if self.fuse > 0 {
                if self.fuse == 1 && self.streak > 0 && self.fuse_shields_left > 0 {
                    // Resolve / Last Ember automatic fuse save!
                    self.fuse_shields_left -= 1;
                } else {
                    self.fuse -= 1;
                    if self.fuse == 0 { self.streak = 0; }
                }
            }
            0
        };
        let all_clear_pts = if all_clear {
            self.all_clears += 1;
            if self.cfg.boss_kind == BOSS_STEFANO && self.gm_arg == 9 {
                2000
            } else {
                1000
            }
        } else {
            0
        };

        // 3. Contested Pot check (Rival / Boss VS-AI + Stefano override + Cawa's Gambit Lens dual pot)
        let mut pot_claimed = false;
        let mut pot_bonus = 0u32;
        if self.cfg.contested_pot_enabled && !self.contested_claimed && sim.lines > 0 {
            let pot_val: u32 = if self.cfg.boss_kind == BOSS_STEFANO && self.gm_arg == 7 {
                400
            } else if self.cfg.boss_kind == BOSS_STEFANO && self.gm_arg == 9 {
                750
            } else {
                250
            };
            let hit_row = self.contested_row < 8 && (sim.cleared_rows & (1 << self.contested_row)) != 0;
            let hit_col = self.contested_col < 8 && (sim.cleared_cols & (1 << self.contested_col)) != 0;
            if self.build.gambit_lens {
                let claim_row = hit_row && !self.pot_row_claimed;
                let claim_col = hit_col && !self.pot_col_claimed;
                if claim_row {
                    self.pot_row_claimed = true;
                    pot_claimed = true;
                    pot_bonus = pot_bonus.saturating_add(pot_val);
                    self.pot_score = self.pot_score.saturating_add(pot_val);
                    self.overflow_shards = self.overflow_shards.saturating_add(8);
                }
                if claim_col {
                    self.pot_col_claimed = true;
                    pot_claimed = true;
                    pot_bonus = pot_bonus.saturating_add(pot_val);
                    self.pot_score = self.pot_score.saturating_add(pot_val);
                    self.overflow_shards = self.overflow_shards.saturating_add(8);
                }
                if self.pot_row_claimed && self.pot_col_claimed {
                    self.contested_claimed = true;
                }
            } else if hit_row || hit_col {
                self.contested_claimed = true;
                pot_claimed = true;
                pot_bonus = pot_val;
                self.pot_score = self.pot_score.saturating_add(pot_bonus);
                self.overflow_shards = self.overflow_shards.saturating_add(8);
            }
        }

        let mut points_gained = placement_pts + line_pts + all_clear_pts + pot_bonus;
        self.score = self.score.saturating_add(points_gained);

        // 4. Boss HP damage + 4b Friends Boss clear hooks (counterplay, lasers, directives, Aegis, phase clamp)
        let mut boss_damage = 0u32;
        // Check Ico Guard Break / Parry BEFORE computing natural boss_damage so 150% applies to THIS clear!
        if self.cfg.boss_kind == BOSS_ICO && self.side == SIDE_PLAYER && self.gm_pending == 1 && sim.lines > 0 {
            self.ico_on_clear_while_charged(&sim, is_cross, advance_tray_and_turn);
        }
        if self.cfg.objective_kind == OBJ_BOSS_HP && sim.lines > 0 {
            let precision_ok = (self.cfg.wager_flags & WAGER_PRECISION) == 0 || sim.lines >= 2;
            if precision_ok && self.relics == 0 {
                let mut dmg = line_pts + all_clear_pts;
                if self.hot_quadrant < 4 && (sim.cleared_cells_mask & QUADRANT_MASKS[self.hot_quadrant as usize]) != 0 {
                    dmg = dmg.saturating_mul(2);
                }
                if self.build.edge_bonus
                    && (((sim.cleared_rows & 0x81) != 0) || ((sim.cleared_cols & 0x81) != 0))
                {
                    dmg = dmg + dmg / 4;
                }
                if self.dmg_mult_left > 0 {
                    dmg = (dmg.saturating_mul(self.dmg_mult_pct as u32)) / 100;
                    self.dmg_mult_left -= 1;
                    if self.dmg_mult_left == 0 {
                        self.dmg_mult_pct = 100;
                    }
                }
                if self.cfg.boss_kind == BOSS_DADA && self.gm_phase == 1 && (self.hazard & !self.armor) != 0 {
                    dmg /= 2; // Phase 1 Iron Aegis: 50% damage while any Seal stands
                }
                if self.cfg.boss_kind == BOSS_DADA && self.gm_phase == 1 {
                    let floor = self.cfg.boss_hp / 2;
                    let actual = self.boss_hp.saturating_sub(floor).min(dmg);
                    self.boss_hp -= actual;
                    boss_damage = actual;
                } else {
                    self.boss_hp = self.boss_hp.saturating_sub(dmg);
                    boss_damage = dmg;
                }
            }
        }

        // 4b. Friends Boss & Unique on-clear hooks
        let mut bonus_pts = 0u32;
        if self.cfg.boss_kind >= BOSS_ISA {
            self.boss_on_clear(
                &sim,
                is_cross,
                cleared_hazard_non_armor,
                had_non_armor_hazard,
                advance_tray_and_turn,
                &mut boss_damage,
                &mut bonus_pts,
            );
        }
        // Ari's Capacitor Core Unique: every 3rd natural clear fires 4-cell Rivet Laser
        if self.build.capacitor_core && sim.lines > 0 {
            self.cap_core_clears = self.cap_core_clears.wrapping_add(1);
            if self.cap_core_clears % 3 == 0 {
                let pre_laser_seals = (self.hazard & !self.armor) != 0;
                self.fire_capacitor_core_laser(&sim);
                if pre_laser_seals
                    && (self.hazard & !self.armor) == 0
                    && self.cfg.boss_kind == BOSS_DADA
                    && self.side == SIDE_PLAYER
                {
                    if self.gm_phase == 1 {
                        self.gm_events |= EV_COUNTER;
                    }
                    if self.gm_arg == 4 {
                        self.dada_complete_directive(&mut boss_damage, advance_tray_and_turn);
                    }
                }
            }
        }
        // Dada's System Interface Unique: mini-directive check
        if self.build.system_interface && self.side == SIDE_PLAYER && sim.lines > 0 && self.sys_dir_kind != 0 {
            if self.sys_iface_check_clear(&sim, is_cross) {
                bonus_pts = bonus_pts.saturating_add(150);
                self.grant_energy(1, true);
            }
        }
        if bonus_pts > 0 {
            self.score = self.score.saturating_add(bonus_pts);
            points_gained = points_gained.saturating_add(bonus_pts);
        }

        // 5. Energy Economy (Astra R2 exact rules!)
        // Baseline: +1 Energy on first natural line clear per tray (unless Glass Compass bans singles)
        if sim.lines > 0 && !self.tray_first_clear_done {
            let allow_base = !self.build.glass_compass || sim.lines >= 2;
            if allow_base {
                self.tray_first_clear_done = true;
                self.grant_energy(1, false);
            }
        }
        // Supplemental energy (strictly capped at +3/enc combined!)
        if cleared_gilded > 0 {
            self.grant_energy(1, true);
            self.overflow_shards = self.overflow_shards.saturating_add(cleared_gilded as u16 * 4);
        }
        if gadget_rush_energy {
            self.grant_energy(1, true);
        }
        if is_cross && self.build.glass_compass {
            self.grant_energy(2, true);
        }
        if was_bulky && sim.lines > 0 && self.build.bulky_energy {
            self.grant_energy(1, true);
        }
        // Echo support energy refund on 2+ line clear (1/enc, refunds exact paid cost!)
        if self.echo_armed_cost != 0 && sim.lines >= 2 && !self.echo_used {
            let refund = self.echo_armed_cost;
            self.echo_used = true;
            self.echo_armed_cost = 0;
            self.grant_energy(refund, true);
        } else if advance_tray_and_turn {
            self.echo_armed_cost = 0;
        }

        // Midas Felt Unique: first natural cross-clear gilds up to 4 surviving occupied ordinary cells
        if is_cross && self.build.midas_felt && !self.midas_felt_used {
            self.midas_felt_used = true;
            let mut rem = self.board & !self.relics & !self.hazard & !self.gilded;
            let mut cnt = 0u8;
            while rem != 0 && cnt < 4 {
                let b = rem.trailing_zeros();
                self.gilded |= 1u64 << b;
                rem &= rem - 1;
                cnt += 1;
            }
        }

        // Stefano's Starr Keychain SUPER RARE: gild 3 cells as soon as 3 ordinary cells are occupied
        if self.starr_gild_pending {
            let avail = self.board & !self.relics & !self.hazard & !self.gilded;
            if avail.count_ones() >= 3 {
                self.gild_cells_from(avail, 3, self.boss_roll(0x57A2_C4A2) & 63);
                self.starr_gild_pending = false;
            }
        }

        // Earned 4th cast on natural 3+ line clear (Opus R2, hard ceiling 4)
        let mut earned_fourth = false;
        if sim.lines >= 3 && !self.earned_fourth_cast {
            self.earned_fourth_cast = true;
            self.max_casts = 4;
            earned_fourth = true;
        }

        // 6. Eligible Automatic Cast (Cast on Cross -> Midas Mark, once per tray, respects Economy 1/enc & usage!)
        let mut auto_cast_fired = false;
        if is_cross && !self.auto_cast_this_tray && !self.cast_this_turn && self.casts_used < self.max_casts {
            for s in 0..2u8 {
                let (sid, sup, uses) = if s == 0 {
                    (self.build.skill_a, self.build.skill_a_sup, self.skill_a_uses)
                } else {
                    (self.build.skill_b, self.build.skill_b_sup, self.skill_b_uses)
                };
                if sid == SKILL_MIDAS && (sup & SUP_CAST_ON_CROSS) != 0 {
                    if (sup & SUP_ECONOMY) != 0 && uses >= 1 {
                        continue;
                    }
                    let cost = self.skill_cost(sid, sup);
                    if self.energy >= cost {
                        // Deterministically gild up to 4 surviving occupied ordinary cells
                        let mut rem = self.board & !self.relics & !self.hazard & !self.gilded;
                        let mut cnt = 0u8;
                        while rem != 0 && cnt < 4 {
                            let b = rem.trailing_zeros();
                            self.gilded |= 1u64 << b;
                            rem &= rem - 1;
                            cnt += 1;
                        }
                        if cnt > 0 {
                            self.energy -= cost;
                            self.casts_used += 1;
                            self.cast_this_turn = true;
                            self.auto_cast_this_tray = true;
                            if s == 0 { self.skill_a_uses += 1; } else { self.skill_b_uses += 1; }
                            auto_cast_fired = true;
                        }
                        break;
                    }
                }
            }
        }

        // 7. Reset per-turn cast lock & advance tray if exhausted
        if advance_tray_and_turn {
            self.cast_this_turn = false;
        }
        let mut tray_completed = false;
        if self.remaining_mask == 0 {
            tray_completed = true;
            self.tray_index += 1;
            self.tray = self.next_tray;
            self.tray_colors = self.next_tray_colors;
            let (nt, nc) = Self::sample_indexed_tray(
                self.cfg.seed,
                self.cfg.chapter,
                self.effective_wagers(),
                self.tray_index + 1,
            );
            self.next_tray = nt;
            self.next_tray_colors = nc;
            self.remaining_mask = 0b111;
            self.hold_used_this_tray = false;
            self.tray_first_clear_done = false;
            self.auto_cast_this_tray = false;
            self.colossus_armed = false;
            self.colossus_used_this_tray = false;
            self.refresh_contested_pot();

            // Roulette Queen rotates Hot Quadrant every 2 trays
            if self.cfg.boss_kind == BOSS_ROULETTE_QUEEN && (self.tray_index % 2 == 0) {
                self.hot_quadrant = (self.hot_quadrant + 1) & 3;
            }
            // Mirror Dealer shifts active Map Modifier every 3 trays (telegraphed cycle)
            if self.cfg.boss_kind == BOSS_MIRROR_DEALER && (self.tray_index % 3 == 0) {
                let phase = (self.tray_index / 3) % 3;
                self.boss_shift_mod = match phase {
                    0 => WAGER_ALT_CURRENT,
                    1 => WAGER_HEAVY_FREIGHT,
                    _ => WAGER_BRITTLE_FUSE,
                };
            }
        }

        // 7a & 7b. Friends Boss execution & next telegraph (natural placements only, AFTER tray advance!)
        if advance_tray_and_turn {
            if self.cfg.boss_kind >= BOSS_ISA {
                self.boss_execute_due(tray_completed, sim.lines, &mut boss_damage);
                self.boss_telegraph_next(tray_completed);
            }
            if self.build.system_interface && self.side == SIDE_PLAYER && tray_completed {
                self.sys_iface_on_tray_complete();
            }
        }

        // 8. Evaluate terminal victory / failure (Astra R2: alive if affordable skill or Hold can rescue!)
        self.update_outcome();

        CampaignStepResult {
            valid: true,
            lines: sim.lines,
            cleared_rows: sim.cleared_rows,
            cleared_cols: sim.cleared_cols,
            cleared_cells_mask: sim.cleared_cells_mask,
            all_clear,
            points_gained,
            boss_damage,
            pot_claimed,
            tray_completed,
            auto_cast_fired,
            earned_fourth_cast: earned_fourth,
            outcome: self.outcome,
        }
    }

    pub fn objective_value(&self) -> u32 {
        match self.cfg.objective_kind {
            OBJ_SCORE | OBJ_RIVAL_RACE => self.score,
            OBJ_LINES => self.total_lines as u32,
            OBJ_STREAK => self.max_streak as u32,
            OBJ_CROSS => self.cross_clears as u32,
            OBJ_RELICS => self.relics_cleared as u32,
            OBJ_ALL_CLEAR => self.all_clears as u32,
            OBJ_BOSS_HP => self.cfg.boss_hp.saturating_sub(self.boss_hp),
            _ => self.score,
        }
    }

    pub fn any_remaining_fits(&self) -> bool {
        for s in 0..3 {
            if (self.remaining_mask & (1 << s)) != 0 && piece_fits_anywhere(self.board, self.tray[s]) {
                return true;
            }
        }
        false
    }

    pub fn can_rescue_stuck_board(&self) -> bool {
        if self.remaining_mask == 0 {
            return false;
        }
        // Hold rescues ONLY if the piece coming into the tray can actually fit on the current board!
        if self.build.has_hold && !self.hold_used_this_tray {
            let incoming = if self.hold_piece == 255 { self.next_tray[0] } else { self.hold_piece };
            if piece_fits_anywhere(self.board, incoming) {
                return true;
            }
        }
        // Redeal rescues ONLY if at least one replacement piece in the previewed alternate tray fits!
        if self.build.has_redeal && !self.redeal_used {
            let (alt, _) = self.preview_redeal_tray();
            for s in 0..3 {
                if (self.remaining_mask & (1 << s)) != 0 && piece_fits_anywhere(self.board, alt[s]) {
                    return true;
                }
            }
        }
        // Chaos Die Unique: 1/enc guaranteed fitting piece from WILD_POOL (contains 1x1 dot if any cell empty)
        if self.build.chaos_die && !self.chaos_die_used && !self.board != 0 {
            return true;
        }
        let has_ordinary_cell = (self.board & !self.relics & !self.armor) != 0;
        let has_empty_cell = !self.board != 0;
        for s in 0..2u8 {
            if !self.can_cast_slot(s) {
                continue;
            }
            let (sid, sup) = if s == 0 {
                (self.build.skill_a, self.build.skill_a_sup)
            } else {
                (self.build.skill_b, self.build.skill_b_sup)
            };
            match sid {
                SKILL_CHISEL | SKILL_DETONATE => {
                    if has_ordinary_cell { return true; }
                }
                SKILL_MORTAR => {
                    if has_empty_cell { return true; }
                }
                SKILL_PIVOT => {
                    if self.build.sleight_glove && piece_fits_anywhere(self.board, self.next_tray[0]) {
                        return true;
                    }
                    for slot in 0..3 {
                        if (self.remaining_mask & (1 << slot)) == 0 { continue; }
                        let orig = self.tray[slot];
                        let r1 = rotate_piece_90(orig);
                        if piece_fits_anywhere(self.board, r1) { return true; }
                        if (sup & SUP_PRECISION) != 0 && piece_fits_anywhere(self.board, rotate_piece_90(r1)) {
                            return true;
                        }
                        if (sup & SUP_REFLECTION) != 0 && piece_fits_anywhere(self.board, mirror_piece_h(orig)) {
                            return true;
                        }
                    }
                }
                SKILL_EXCHANGE => {
                    if piece_fits_anywhere(self.board, self.next_tray[0]) { return true; }
                    if (sup & SUP_REFLECTION) != 0 && piece_fits_anywhere(self.board, mirror_piece_h(self.next_tray[0])) {
                        return true;
                    }
                }
                _ => {}
            }
        }
        false
    }

    fn update_outcome(&mut self) {
        let val = self.objective_value();
        let relics_ok = self.cfg.objective_kind != OBJ_RELICS || self.relics == 0;
        let boss_dead = self.boss_hp == 0 && (self.cfg.boss_kind != BOSS_DADA || self.gm_phase == 2);
        let passed = match self.cfg.objective_kind {
            OBJ_BOSS_HP => boss_dead,
            OBJ_RELICS => self.relics == 0 && val >= self.cfg.pass_target,
            OBJ_RIVAL_RACE => false, // Resolved at max_placements when comparing against Rival score!
            _ => val >= self.cfg.pass_target && relics_ok,
        };
        let jackpot = passed && match self.cfg.objective_kind {
            OBJ_BOSS_HP => self.placements <= (self.cfg.jackpot_target as u16),
            _ => val >= self.cfg.jackpot_target,
        };

        // Instant victory on Jackpot or Boss defeat (or on Pass for binary objectives)
        if jackpot || (self.cfg.objective_kind == OBJ_BOSS_HP && boss_dead)
            || (self.cfg.objective_kind == OBJ_ALL_CLEAR && passed)
        {
            self.outcome = if jackpot { OUTCOME_JACKPOT } else { OUTCOME_PASSED };
            return;
        }

        let out_of_moves = self.placements >= self.cfg.max_placements;
        let stuck = !self.any_remaining_fits() && !self.can_rescue_stuck_board();
        if out_of_moves || stuck {
            if self.cfg.objective_kind == OBJ_RIVAL_RACE {
                // Signal board finished without falsely declaring PASSED; bb_camp_resolve_race compares against Rival + Relics!
                self.outcome = OUTCOME_RACE_DONE;
            } else if passed {
                self.outcome = if jackpot { OUTCOME_JACKPOT } else { OUTCOME_PASSED };
            } else {
                self.outcome = OUTCOME_FAILED;
            }
        }
    }

    // =========================================================================
    // Shared Friends Boss Framework (Deterministic, Fair, Zero Allocations)
    // =========================================================================

    #[inline]
    pub fn boss_roll(&self, salt: u32) -> u32 {
        mix32(
            self.cfg.seed
                ^ salt
                ^ (self.tray_index as u32).wrapping_mul(0x9E37_79B9)
                ^ (self.placements as u32).wrapping_mul(0x85EB_CA6B),
        )
    }

    #[inline]
    pub fn boss_roll_tray(&self, salt: u32, tray: u16) -> u32 {
        mix32(self.cfg.seed ^ salt ^ (tray as u32).wrapping_mul(0x9E37_79B9))
    }

    #[inline]
    pub fn completes_line(board: u64, b: u32) -> bool {
        let nb = board | (1u64 << b);
        let (x, y) = (b & 7, b >> 3);
        ((nb >> (y * 8)) & 0xFF) == 0xFF || (nb & (COL0 << x)) == (COL0 << x)
    }

    #[inline]
    fn any_fits_on(&self, board: u64) -> bool {
        for s in 0..3 {
            if (self.remaining_mask & (1 << s)) != 0 && piece_fits_anywhere(board, self.tray[s]) {
                return true;
            }
        }
        false
    }

    /// Inject up to `max` boss cells from `cand`, scanning from bit `start` (wrapping).
    /// Never completes a row/col and never turns a playable tray into an unplayable one.
    fn safe_inject(&mut self, cand: u64, max: u8, armored: bool, start: u32) -> u64 {
        let was_fit = self.remaining_mask == 0 || self.any_remaining_fits();
        let mut added = 0u64;
        let mut n = 0u8;
        for i in 0..64u32 {
            if n >= max {
                break;
            }
            let b = (start.wrapping_add(i)) & 63;
            let bit = 1u64 << b;
            if (cand & bit) == 0 || (self.board & bit) != 0 || Self::completes_line(self.board, b) {
                continue;
            }
            self.board |= bit;
            if was_fit && self.remaining_mask != 0 && !self.any_remaining_fits() {
                self.board &= !bit;
                continue;
            }
            self.hazard |= bit;
            if armored {
                self.armor |= bit;
            }
            self.cell_colors[b as usize] = HAZARD_COLOR;
            added |= bit;
            n += 1;
        }
        added
    }

    /// Replace tray[slot] with `pid`; reverts and returns false if the tray would lose its last legal move.
    fn safe_tray_set(&mut self, slot: usize, pid: u8) -> bool {
        if slot >= 3 || (self.remaining_mask & (1 << slot)) == 0 {
            return false;
        }
        let was_fit = self.any_remaining_fits();
        let old = self.tray[slot];
        if old == pid {
            return false;
        }
        self.tray[slot] = pid;
        if was_fit && !self.any_remaining_fits() {
            self.tray[slot] = old;
            return false;
        }
        true
    }

    /// Swap tray[slot] with next_tray[0] (including colors); reverts if it would lose the last legal move or is a no-op.
    fn safe_tray_swap_next0(&mut self, slot: usize) -> bool {
        if slot >= 3 || (self.remaining_mask & (1 << slot)) == 0 {
            return false;
        }
        if self.tray[slot] == self.next_tray[0] {
            return false;
        }
        let was_fit = self.any_remaining_fits();
        core::mem::swap(&mut self.tray[slot], &mut self.next_tray[0]);
        core::mem::swap(&mut self.tray_colors[slot], &mut self.next_tray_colors[0]);
        if was_fit && !self.any_remaining_fits() {
            core::mem::swap(&mut self.tray[slot], &mut self.next_tray[0]);
            core::mem::swap(&mut self.tray_colors[slot], &mut self.next_tray_colors[0]);
            return false;
        }
        true
    }

    #[inline]
    fn rotate_row_bits(mask: u64, y: u8, dir: u8) -> u64 {
        let shift = (y as u32) * 8;
        let row = ((mask >> shift) & 0xFF) as u8;
        let rot = if dir == 0 { row.rotate_left(1) } else { row.rotate_right(1) };
        (mask & !(0xFFu64 << shift)) | ((rot as u64) << shift)
    }

    /// Cyclic 1-cell shift of row `y` (dir 0 = right, 1 = left) across all board bitmasks and cell_colors.
    fn shift_row(&mut self, y: u8, dir: u8) {
        if y >= 8 {
            return;
        }
        self.board = Self::rotate_row_bits(self.board, y, dir);
        self.relics = Self::rotate_row_bits(self.relics, y, dir);
        self.gilded = Self::rotate_row_bits(self.gilded, y, dir);
        self.hazard = Self::rotate_row_bits(self.hazard, y, dir);
        self.armor = Self::rotate_row_bits(self.armor, y, dir);
        let row_slice = &mut self.cell_colors[(y as usize * 8)..(y as usize * 8 + 8)];
        if dir == 0 {
            row_slice.rotate_right(1);
        } else {
            row_slice.rotate_left(1);
        }
    }

    fn gild_cells_from(&mut self, cand: u64, max: u8, start: u32) -> u64 {
        let mut added = 0u64;
        let mut n = 0u8;
        for i in 0..64u32 {
            if n >= max {
                break;
            }
            let b = (start.wrapping_add(i)) & 63;
            let bit = 1u64 << b;
            if (cand & bit) != 0 {
                self.gilded |= bit;
                added |= bit;
                n += 1;
            }
        }
        added
    }

    fn boss_init(&mut self) {
        if self.cfg.boss_kind < BOSS_ISA {
            return;
        }
        match self.cfg.boss_kind {
            BOSS_CAWA => {
                if self.side == SIDE_PLAYER {
                    self.cawa_open_fork();
                }
            }
            BOSS_DADA => {
                if self.side == SIDE_PLAYER {
                    self.gm_phase = 1;
                    self.dada_issue_directive();
                }
            }
            BOSS_STEFANO => {
                self.stefano_on_tray_start();
            }
            BOSS_FERDI => {
                self.gm_arg = 0;
                self.gm_pending = Self::ferdi_sector(self.boss_roll_tray(0xFE2D_0001, 1));
                self.gm_events |= EV_TELEGRAPH;
                self.gm_event_arg = self.gm_pending;
            }
            _ => {}
        }
    }

    fn uniques_init(&mut self) {
        if self.side != SIDE_PLAYER {
            return;
        }
        if self.build.starr_keychain {
            let r = mix32(self.cfg.seed ^ 0x57A2_C4A1) % 100;
            if r < 50 {
                self.starr_keychain_tier = 1; // RARE: +1 Energy
                self.grant_energy(1, false);
            } else if r < 78 {
                self.starr_keychain_tier = 2; // SUPER RARE: gild 3 cells as soon as 3 occupied
                let avail = self.board & !self.relics & !self.hazard & !self.gilded;
                if avail.count_ones() >= 3 {
                    self.gild_cells_from(avail, 3, mix32(self.cfg.seed ^ 0x57A2_C4A2) & 63);
                } else {
                    self.starr_gild_pending = true;
                }
            } else if r < 93 {
                self.starr_keychain_tier = 3; // EPIC: +1 Fuse Shield
                self.fuse_shields_left = self.fuse_shields_left.saturating_add(1);
            } else if r < 99 {
                self.starr_keychain_tier = 4; // MYTHIC: +1 preview
            } else {
                self.starr_keychain_tier = 5; // LEGENDARY: start with 4th cast earned
                self.max_casts = 4;
                self.earned_fourth_cast = true;
            }
        }
        if self.build.system_interface {
            self.sys_iface_issue();
        }
    }

    // --- 4b: Friends Boss clear hooks ---
    #[allow(clippy::too_many_arguments)]
    fn boss_on_clear(
        &mut self,
        sim: &crate::board::PlacementSim,
        is_cross: bool,
        cleared_hazard_non_armor: u64,
        had_non_armor_hazard: bool,
        advance_tray_and_turn: bool,
        boss_damage: &mut u32,
        bonus_pts: &mut u32,
    ) {
        match self.cfg.boss_kind {
            BOSS_ISA => {
                if self.side == SIDE_PLAYER && sim.lines > 0 && self.gm_pending != 0 {
                    // CAUGHT RED-HANDED!
                    let old = self.gm_pending;
                    self.gm_pending = 0;
                    self.marks = 0;
                    self.gm_count = 2;
                    *bonus_pts = bonus_pts.saturating_add(150);
                    self.pot_score = self.pot_score.saturating_add(150);
                    self.overflow_shards = self.overflow_shards.saturating_add(4);
                    self.gm_events |= EV_COUNTER;
                    self.gm_event_arg = old;
                }
            }
            BOSS_CAWA => {
                if self.side == SIDE_PLAYER && sim.lines > 0 {
                    self.cawa_on_clear(sim, bonus_pts);
                }
            }
            BOSS_ARI => {
                if self.side == SIDE_PLAYER && sim.lines > 0 {
                    // Belt Snapped: clearing the Conveyor row cancels it (+1 Capacitor)
                    if self.lane_a < 8 && (sim.cleared_rows & (1 << self.lane_a)) != 0 {
                        self.lane_a = LANE_NONE;
                        self.ari_add_capacitor(1);
                        self.gm_events |= EV_COUNTER;
                    }
                    // Rivet Lasers from cleared Gear Relays
                    if cleared_hazard_non_armor != 0 {
                        self.ari_fire_lasers(sim, cleared_hazard_non_armor, boss_damage);
                    }
                }
            }
            BOSS_DADA => {
                if self.side == SIDE_PLAYER {
                    if had_non_armor_hazard && (self.hazard & !self.armor) == 0 && self.gm_phase == 1 {
                        self.gm_events |= EV_COUNTER; // Aegis break!
                    }
                    if sim.lines > 0 && self.gm_arg != 0 && self.dada_directive_satisfied(sim, is_cross) {
                        self.dada_complete_directive(boss_damage, advance_tray_and_turn);
                    }
                    if self.gm_phase == 1 && self.boss_hp <= self.cfg.boss_hp / 2 {
                        self.dada_transition_phase2(advance_tray_and_turn);
                    }
                }
            }
            BOSS_ICO => {
                if self.side == SIDE_PLAYER && self.boss_hp <= self.cfg.boss_hp / 2 {
                    self.gm_flags |= ICO_FLAG_ENRAGED;
                }
            }
            _ => {}
        }
    }

    // --- 7a: Execute due boss actions (natural placement, AFTER tray advance!) ---
    fn boss_execute_due(&mut self, tray_completed: bool, lines_cleared: u8, boss_damage: &mut u32) {
        match self.cfg.boss_kind {
            BOSS_ISA => {
                if self.side == SIDE_PLAYER {
                    self.isa_execute_due(tray_completed);
                }
            }
            BOSS_CAWA => {
                if self.side == SIDE_PLAYER && tray_completed && self.gm_deadline > 0 && self.tray_index >= self.gm_deadline as u16 {
                    if (self.gm_flags & CAWA_GOLD_DONE) == 0 && self.lane_a < 8 {
                        let pen = if (self.gm_flags & CAWA_ZWISCHENZUG) != 0 { 650 } else { 400 };
                        self.rival_bonus = self.rival_bonus.saturating_add(pen);
                        self.gm_events |= EV_FAIL;
                        self.gm_event_arg = if pen == 650 { 2 } else { 1 };
                    }
                    self.lane_a = LANE_NONE;
                    self.lane_b = LANE_NONE;
                    self.marks = 0;
                    self.gm_deadline = 0;
                }
            }
            BOSS_ARI => {
                if self.side == SIDE_PLAYER && self.boss_hp > 0 && tray_completed && self.lane_a < 8 {
                    self.ari_execute_conveyor(boss_damage);
                }
            }
            BOSS_DADA => {
                if self.side == SIDE_PLAYER && self.boss_hp > 0 {
                    let just_arose = (self.gm_flags & DADA_FLAG_PENDING_ARISE) != 0;
                    if just_arose {
                        self.gm_flags &= !DADA_FLAG_PENDING_ARISE;
                        self.dada_inject_arise_shadows();
                    }
                    if tray_completed {
                        if self.gm_arg != 0 && self.tray_index > self.gm_deadline as u16 {
                            let pzone = self.marks;
                            let cnt = if self.gm_phase == 1 { 2 } else { 3 };
                            let added = self.safe_inject(pzone, cnt, true, self.boss_roll(0xDADA_0004) & 63);
                            if self.gm_phase == 2 {
                                let cap = self.cfg.boss_hp / 2;
                                if self.boss_hp < cap {
                                    self.boss_hp = (self.boss_hp + 150).min(cap);
                                }
                            }
                            self.gm_arg = 0;
                            self.lane_a = LANE_NONE;
                            self.marks = 0;
                            self.gm_deadline = 0;
                            self.gm_events |= EV_FAIL;
                            self.gm_event_mask |= added;
                        }
                        if self.gm_phase == 2 && !just_arose && self.boss_hp > 0 {
                            let shadows = (self.hazard & !self.armor).count_ones();
                            if shadows > 0 {
                                let cap = self.cfg.boss_hp / 2;
                                if self.boss_hp < cap {
                                    self.boss_hp = (self.boss_hp + shadows * 40).min(cap);
                                    self.gm_events |= EV_ACTION;
                                    self.gm_event_arg = shadows as u8;
                                }
                            }
                        }
                    }
                }
            }
            BOSS_STEFANO => {
                // Spike Curveball (MYTHIC): Contested Pot row shifts +1 (wrap) after every placement!
                if self.gm_arg == 7 && !tray_completed && self.cfg.contested_pot_enabled && self.contested_row < 8 {
                    self.contested_row = (self.contested_row + 1) & 7;
                }
            }
            BOSS_ICO => {
                if self.side == SIDE_PLAYER && self.boss_hp > 0 {
                    self.ico_execute_due(lines_cleared);
                }
            }
            BOSS_FERDI => {
                // Pot Scramble (both sides): after 2nd placement of tray (1 piece remaining), re-roll Contested row/col
                if self.gm_arg == 2 && !tray_completed && (self.gm_flags & 2) == 0 && self.remaining_mask.count_ones() == 1 {
                    self.gm_flags |= 2;
                    if !self.contested_claimed && self.cfg.contested_pot_enabled {
                        let h = self.boss_roll_tray(0xFE2D_0002, self.tray_index);
                        self.contested_row = (h & 7) as u8;
                        self.contested_col = ((h >> 3) & 7) as u8;
                        self.gm_events |= EV_ACTION;
                        self.gm_event_arg = 2;
                    }
                }
            }
            BOSS_MATY => {
                if self.side == SIDE_PLAYER {
                    self.maty_on_placement(tray_completed, lines_cleared);
                }
            }
            _ => {}
        }
    }

    // --- 7b: Telegraph next boss action (natural placement, AFTER 7a) ---
    fn boss_telegraph_next(&mut self, tray_completed: bool) {
        if self.placements >= self.cfg.max_placements {
            return;
        }
        match self.cfg.boss_kind {
            BOSS_ISA => {
                if self.side == SIDE_PLAYER {
                    self.isa_telegraph_next();
                }
            }
            BOSS_CAWA => {
                if self.side == SIDE_PLAYER && tray_completed && (self.tray_index % 2 == 0) {
                    self.cawa_open_fork();
                }
            }
            BOSS_ARI => {
                if self.side == SIDE_PLAYER && tray_completed && self.boss_hp > 0 {
                    self.ari_telegraph_tray_start();
                }
            }
            BOSS_DADA => {
                if self.side == SIDE_PLAYER && tray_completed && self.boss_hp > 0 {
                    if self.gm_phase == 2 {
                        self.hot_quadrant = (self.boss_roll(0xDADA_0002) & 3) as u8;
                        self.dada_issue_directive();
                    } else if (self.tray_index % 2 == 0) && self.gm_arg == 0 {
                        self.dada_issue_directive();
                    }
                }
            }
            BOSS_STEFANO => {
                if tray_completed {
                    self.stefano_on_tray_start();
                }
            }
            BOSS_ICO => {
                if self.side == SIDE_PLAYER && self.boss_hp > 0 {
                    self.ico_telegraph_next();
                }
            }
            BOSS_FERDI => {
                if tray_completed {
                    self.ferdi_on_tray_start();
                }
            }
            _ => {}
        }
    }

    // ==================== ISA (4): Sleight of Hand ====================
    fn isa_execute_due(&mut self, tray_completed: bool) {
        if self.gm_pending == 0 {
            return;
        }
        let trick = self.gm_pending;
        self.gm_pending = 0;
        self.marks = 0;

        match trick {
            ISA_TRICK_TWIST => {
                let slot = self.gm_arg as usize;
                if tray_completed || slot >= 3 || (self.remaining_mask & (1 << slot)) == 0 {
                    self.gm_events |= EV_FIZZLE;
                    self.gm_event_arg = ISA_TRICK_TWIST;
                    return;
                }
                let rot = rotate_piece_90(self.tray[slot]);
                if rot != self.tray[slot] && self.safe_tray_set(slot, rot) {
                    self.rival_bonus = self.rival_bonus.saturating_add(60);
                    self.gm_events |= EV_ACTION;
                    self.gm_event_arg = ISA_TRICK_TWIST;
                } else {
                    self.gm_events |= EV_FIZZLE;
                    self.gm_event_arg = ISA_TRICK_TWIST;
                }
            }
            ISA_TRICK_SWITCH => {
                let slot = self.gm_arg as usize;
                if tray_completed || slot >= 3 || (self.remaining_mask & (1 << slot)) == 0 {
                    self.gm_events |= EV_FIZZLE;
                    self.gm_event_arg = ISA_TRICK_SWITCH;
                    return;
                }
                if self.safe_tray_swap_next0(slot) {
                    self.rival_bonus = self.rival_bonus.saturating_add(60);
                    self.gm_events |= EV_ACTION;
                    self.gm_event_arg = ISA_TRICK_SWITCH;
                } else {
                    self.gm_events |= EV_FIZZLE;
                    self.gm_event_arg = ISA_TRICK_SWITCH;
                }
            }
            ISA_TRICK_NUDGE => {
                let src = self.gm_arg as u32;
                let dir = self.gm_flags & 3;
                let Some(dst) = Self::step_cell(src, dir) else {
                    self.gm_events |= EV_FIZZLE;
                    self.gm_event_arg = ISA_TRICK_NUDGE;
                    return;
                };
                let sbit = 1u64 << src;
                let dbit = 1u64 << dst;
                if src >= 64
                    || (self.board & sbit) == 0
                    || (self.relics & sbit) != 0
                    || (self.hazard & sbit) != 0
                    || (self.board & dbit) != 0
                {
                    self.gm_events |= EV_FIZZLE;
                    self.gm_event_arg = ISA_TRICK_NUDGE;
                    return;
                }
                let stripped = self.board & !sbit;
                let was_fit = self.remaining_mask == 0 || self.any_remaining_fits();
                if Self::completes_line(stripped, dst) {
                    self.gm_events |= EV_FIZZLE;
                    self.gm_event_arg = ISA_TRICK_NUDGE;
                    return;
                }
                let nb = stripped | dbit;
                if was_fit && self.remaining_mask != 0 && !self.any_fits_on(nb) {
                    self.gm_events |= EV_FIZZLE;
                    self.gm_event_arg = ISA_TRICK_NUDGE;
                    return;
                }
                self.board = nb;
                if (self.gilded & sbit) != 0 {
                    self.gilded = (self.gilded & !sbit) | dbit;
                }
                self.cell_colors[dst as usize] = self.cell_colors[src as usize];
                self.cell_colors[src as usize] = 0;
                self.rival_bonus = self.rival_bonus.saturating_add(60);
                self.gm_events |= EV_ACTION;
                self.gm_event_arg = ISA_TRICK_NUDGE;
                self.gm_event_mask |= sbit | dbit;
            }
            _ => {}
        }
    }

    fn step_cell(src: u32, dir: u8) -> Option<u32> {
        if src >= 64 {
            return None;
        }
        let x = (src & 7) as i8;
        let y = (src >> 3) as i8;
        let (nx, ny) = match dir {
            0 => (x + 1, y),
            1 => (x - 1, y),
            2 => (x, y + 1),
            _ => (x, y - 1),
        };
        if (0..8).contains(&nx) && (0..8).contains(&ny) {
            Some((ny as u32) * 8 + (nx as u32))
        } else {
            None
        }
    }

    fn isa_find_nudge_candidate(&self) -> Option<(u8, u8, u64)> {
        let tie = self.boss_roll(0x15A_0003);
        let mut best_lane = LANE_NONE;
        let mut best_cnt = 4u32; // must be >= 5
        for i in 0..16u8 {
            let lane = ((tie as u8).wrapping_add(i)) & 15;
            let mask = if lane < 8 { ROW_MASKS[lane as usize] } else { COL_MASKS[(lane - 8) as usize] };
            let cnt = (self.board & mask).count_ones();
            if cnt >= 5 && cnt < 8 && cnt > best_cnt {
                best_cnt = cnt;
                best_lane = lane;
            }
        }
        if best_lane == LANE_NONE {
            return None;
        }
        let is_row = best_lane < 8;
        let dirs: [u8; 2] = if is_row { [2, 3] } else { [0, 1] };
        let start = (self.boss_roll(0x15A_0004) & 7) as u8;
        for i in 0..8u8 {
            let k = (start + i) & 7;
            let src = if is_row { (best_lane as u32) * 8 + (k as u32) } else { (k as u32) * 8 + ((best_lane - 8) as u32) };
            let sbit = 1u64 << src;
            if (self.board & sbit) == 0 || (self.relics & sbit) != 0 || (self.hazard & sbit) != 0 {
                continue;
            }
            let stripped = self.board & !sbit;
            for &d in &dirs {
                if let Some(dst) = Self::step_cell(src, d) {
                    let dbit = 1u64 << dst;
                    if (self.board & dbit) == 0 && !Self::completes_line(stripped, dst) {
                        return Some((src as u8, d, sbit | dbit));
                    }
                }
            }
        }
        None
    }

    fn isa_telegraph_next(&mut self) {
        if (self.gm_events & EV_COUNTER) != 0 {
            return; // Caught on this placement; cooldown starts on next placement
        }
        if self.gm_count > 0 {
            self.gm_count -= 1;
            return;
        }
        if (self.placements & 1) == 0 || self.gm_pending != 0 || self.remaining_mask == 0 {
            return;
        }
        let want_nudge = self.tray_index >= 3 && (self.gm_flags & ISA_FLAG_LAST_NUDGE) == 0;
        if want_nudge {
            if let Some((src, dir, mask)) = self.isa_find_nudge_candidate() {
                self.gm_pending = ISA_TRICK_NUDGE;
                self.gm_arg = src;
                self.gm_flags = ISA_FLAG_LAST_NUDGE | (dir & 3);
                self.marks = mask;
                self.gm_events |= EV_TELEGRAPH;
                self.gm_event_arg = ISA_TRICK_NUDGE;
                self.gm_event_mask |= mask;
                return;
            }
        }

        // Target remaining slot with highest cell count (ties broken by roll)
        let tie = self.boss_roll(0x15A_0002);
        let mut best_slot = 255u8;
        let mut best_cells = 0u8;
        for i in 0..3u8 {
            let s = ((tie as u8).wrapping_add(i)) % 3;
            if (self.remaining_mask & (1 << s)) == 0 {
                continue;
            }
            let c = PIECES[self.tray[s as usize] as usize].cells;
            if c > best_cells {
                best_cells = c;
                best_slot = s;
            }
        }
        if best_slot >= 3 {
            return;
        }

        let pid = self.tray[best_slot as usize];
        let can_twist = rotate_piece_90(pid) != pid;
        let roll = self.boss_roll(0x15A_0001);
        let trick = if can_twist && (roll & 1) == 0 {
            ISA_TRICK_TWIST
        } else {
            ISA_TRICK_SWITCH
        };
        self.gm_pending = trick;
        self.gm_arg = best_slot;
        self.gm_flags &= !ISA_FLAG_LAST_NUDGE;
        self.marks = 0;
        self.gm_events |= EV_TELEGRAPH;
        self.gm_event_arg = trick;
    }

    // ==================== CAWA (5): Forked Gambit ====================
    fn cawa_open_fork(&mut self) {
        if (self.gm_flags & CAWA_SKIP_NEXT) != 0 {
            self.gm_flags &= !CAWA_SKIP_NEXT;
            self.lane_a = LANE_NONE;
            self.lane_b = LANE_NONE;
            self.marks = 0;
            self.gm_deadline = 0;
            return;
        }
        let r_tie = self.boss_roll(0xCA_0001);
        let mut best_r = 0u8;
        let mut best_rd = 99i32;
        for i in 0..8u8 {
            let r = ((r_tie as u8).wrapping_add(i)) & 7;
            if r == self.contested_row {
                continue;
            }
            let cnt = (self.board & ROW_MASKS[r as usize]).count_ones() as i32;
            let diff = (cnt - 4).abs();
            if diff < best_rd {
                best_rd = diff;
                best_r = r;
            }
        }
        let c_tie = self.boss_roll(0xCA_0002);
        let mut best_c = 0u8;
        let mut best_cd = 99i32;
        for i in 0..8u8 {
            let c = ((c_tie as u8).wrapping_add(i)) & 7;
            if c == self.contested_col {
                continue;
            }
            let cnt = (self.board & COL_MASKS[c as usize]).count_ones() as i32;
            let diff = (cnt - 4).abs();
            if diff < best_cd {
                best_cd = diff;
                best_c = c;
            }
        }
        self.lane_a = best_r;
        self.lane_b = 8 + best_c;
        self.marks = 1u64 << ((best_r as u32) * 8 + (best_c as u32));
        self.gm_deadline = (self.tray_index + 2) as u8;
        self.gm_flags = 0;
        self.gm_events |= EV_TELEGRAPH;
        self.gm_event_mask |= self.marks;
    }

    fn cawa_on_clear(&mut self, sim: &crate::board::PlacementSim, bonus_pts: &mut u32) {
        if self.lane_a >= 8 || self.lane_b < 8 || self.lane_b >= 16 {
            return;
        }
        let gold_row = self.lane_a;
        let crim_col = self.lane_b - 8;
        let hit_gold = (self.gm_flags & CAWA_GOLD_DONE) == 0 && (sim.cleared_rows & (1 << gold_row)) != 0;
        let hit_crim = (self.gm_flags & CAWA_CRIMSON_DONE) == 0 && (sim.cleared_cols & (1 << crim_col)) != 0;
        if !hit_gold && !hit_crim {
            return;
        }
        if hit_gold && hit_crim {
            // Pivot Square cross-clear: 200 + 400 + 300 + CHECKMATE DENIED 100 = 1000!
            *bonus_pts = bonus_pts.saturating_add(1000);
            self.gm_flags |= CAWA_GOLD_DONE | CAWA_CRIMSON_DONE | CAWA_SKIP_NEXT;
            self.lane_a = LANE_NONE;
            self.lane_b = LANE_NONE;
            self.marks = 0;
            self.gm_events |= EV_COUNTER | EV_SUCCESS;
            self.gm_event_arg = 3;
            return;
        }
        if hit_gold {
            *bonus_pts = bonus_pts.saturating_add(200);
            self.gm_flags |= CAWA_GOLD_DONE;
            self.gm_events |= EV_SUCCESS;
            self.gm_event_arg = 1;
            if (self.gm_flags & CAWA_CRIMSON_DONE) != 0 {
                *bonus_pts = bonus_pts.saturating_add(300);
                self.gm_flags |= CAWA_SKIP_NEXT;
                self.lane_a = LANE_NONE;
                self.lane_b = LANE_NONE;
                self.marks = 0;
                self.gm_events |= EV_COUNTER;
                self.gm_event_arg = 3;
            }
        }
        if hit_crim {
            *bonus_pts = bonus_pts.saturating_add(400);
            self.gm_flags |= CAWA_CRIMSON_DONE;
            if (self.gm_flags & CAWA_GOLD_DONE) == 0 {
                self.gm_flags |= CAWA_ZWISCHENZUG;
                self.gm_events |= EV_ACTION;
                self.gm_event_arg = 2;
            } else {
                *bonus_pts = bonus_pts.saturating_add(300);
                self.gm_flags |= CAWA_SKIP_NEXT;
                self.lane_a = LANE_NONE;
                self.lane_b = LANE_NONE;
                self.marks = 0;
                self.gm_events |= EV_COUNTER | EV_SUCCESS;
                self.gm_event_arg = 3;
            }
        }
    }

    // ==================== ARI (6): Clockwork Circuit ====================
    fn ari_add_capacitor(&mut self, amt: u8) {
        self.gm_gauge = self.gm_gauge.saturating_add(amt);
        if self.gm_gauge >= 3 {
            self.gm_gauge = 0;
            if self.dmg_mult_pct == 200 && self.dmg_mult_left > 0 {
                self.dmg_mult_left = self.dmg_mult_left.saturating_add(1);
            } else {
                self.dmg_mult_pct = 200;
                self.dmg_mult_left = 1;
            }
            self.gm_events |= EV_ACTION;
        }
    }

    fn ari_fire_lasers(
        &mut self,
        sim: &crate::board::PlacementSim,
        initial_relays: u64,
        boss_damage: &mut u32,
    ) {
        // Queue entries: (cell_bit, fire_row, fire_col)
        let mut queue = [(0u8, false, false); 4];
        let mut head = 0usize;
        let mut tail = 0usize;

        let mut m = initial_relays;
        while m != 0 && tail < 4 {
            let b = m.trailing_zeros() as u8;
            m &= m - 1;
            let (x, y) = (b & 7, b >> 3);
            let in_row = (sim.cleared_rows & (1 << y)) != 0;
            let in_col = (sim.cleared_cols & (1 << x)) != 0;
            queue[tail] = (b, in_col, in_row);
            tail += 1;
        }

        let mut total_laser_dmg = 0u32;
        let mut laser_cells = 0u64;
        let mut fired = 0u8;

        while head < tail && fired < 4 {
            let (b, fire_row, fire_col) = queue[head];
            head += 1;
            fired += 1;

            let (x, y) = ((b & 7) as usize, (b >> 3) as usize);
            let mut line_mask = 0u64;
            if fire_row {
                line_mask |= ROW_MASKS[y];
            }
            if fire_col {
                line_mask |= COL_MASKS[x];
            }

            // Detect chained Relays hit by this laser before removing them
            let mut hit_relays = line_mask & self.hazard & !self.armor;
            while hit_relays != 0 && tail < 4 {
                let nb = hit_relays.trailing_zeros() as u8;
                hit_relays &= hit_relays - 1;
                let nbit = 1u64 << nb;
                self.hazard &= !nbit;
                let (nx, ny) = ((nb & 7) as usize, (nb >> 3) as usize);
                let hit_by_row = fire_row && ny == y;
                let hit_by_col = fire_col && nx == x;
                // Perpendicular chain: hit by row -> fire col; hit by col -> fire row
                queue[tail] = (nb, hit_by_col, hit_by_row);
                tail += 1;
                total_laser_dmg = total_laser_dmg.saturating_add(100);
            }

            let rm = self.board & line_mask & !self.relics & !self.armor;
            self.board &= !rm;
            self.gilded &= !rm;
            self.hazard &= !rm;
            let mut r = rm;
            while r != 0 {
                let idx = r.trailing_zeros() as usize;
                self.cell_colors[idx] = 0;
                r &= r - 1;
            }
            total_laser_dmg = total_laser_dmg.saturating_add(rm.count_ones() * 25);
            laser_cells |= line_mask;
            self.ari_add_capacitor(1);
        }

        if fired > 0 {
            self.boss_hp = self.boss_hp.saturating_sub(total_laser_dmg);
            *boss_damage = boss_damage.saturating_add(total_laser_dmg);
            self.gm_events |= EV_CHAIN;
            self.gm_event_arg = fired;
            self.gm_event_mask |= laser_cells;
        }
    }

    fn ari_execute_conveyor(&mut self, boss_damage: &mut u32) {
        let y = self.lane_a;
        let dir = self.gm_flags & 1;
        self.lane_a = LANE_NONE;
        let shifted_board = Self::rotate_row_bits(self.board, y, dir);
        let mut completes_col = false;
        for x in 0..8 {
            if (shifted_board & COL_MASKS[x]) == COL_MASKS[x] {
                completes_col = true;
                break;
            }
        }
        let was_fit = self.remaining_mask == 0 || self.any_remaining_fits();
        let breaks_fit = was_fit && self.remaining_mask != 0 && !self.any_fits_on(shifted_board);
        if completes_col || breaks_fit {
            // JAMMED! 150 mechanical damage + +1 Capacitor
            self.boss_hp = self.boss_hp.saturating_sub(150);
            *boss_damage = boss_damage.saturating_add(150);
            self.ari_add_capacitor(1);
            self.gm_events |= EV_COUNTER;
            self.gm_event_mask |= ROW_MASKS[y as usize];
        } else {
            self.shift_row(y, dir);
            self.gm_events |= EV_ACTION;
            if (self.gm_events & EV_CHAIN) == 0 {
                self.gm_event_arg = y | (dir << 4);
            }
            self.gm_event_mask |= ROW_MASKS[y as usize];
        }
    }

    fn ari_telegraph_tray_start(&mut self) {
        // Relay deployment every 3rd tray (tray_index > 0 && tray_index % 3 == 0)
        if self.tray_index > 0 && (self.tray_index % 3 == 0) {
            let cur_relays = (self.hazard & !self.armor).count_ones() as u8;
            if cur_relays < 3 {
                let to_add = if cur_relays == 2 { 1 } else { 2 };
                let mut cand = 0u64;
                for i in 0..8 {
                    if (self.board & ROW_MASKS[i]).count_ones() >= 4 {
                        cand |= ROW_MASKS[i];
                    }
                    if (self.board & COL_MASKS[i]).count_ones() >= 4 {
                        cand |= COL_MASKS[i];
                    }
                }
                cand &= !self.board;
                if cand != 0 {
                    let added = self.safe_inject(cand, to_add, false, self.boss_roll(0xA21_0001) & 63);
                    if added != 0 {
                        self.gm_event_mask |= added;
                    }
                }
            }
        }
        // Conveyor Belt telegraph on every odd tray
        if (self.tray_index & 1) == 1 {
            let tie = self.boss_roll(0xA21_0002);
            let mut best_y = LANE_NONE;
            let mut best_diff = 99i32;
            for i in 0..8u8 {
                let y = ((tie as u8).wrapping_add(i)) & 7;
                let cnt = (self.board & ROW_MASKS[y as usize]).count_ones() as i32;
                if (3..=6).contains(&cnt) {
                    let diff = (cnt - 5).abs();
                    if diff < best_diff {
                        best_diff = diff;
                        best_y = y;
                    }
                }
            }
            if best_y < 8 {
                self.lane_a = best_y;
                self.gm_flags = (self.boss_roll(0xA21_0003) & 1) as u8;
                self.gm_events |= EV_TELEGRAPH;
                self.gm_event_mask |= ROW_MASKS[best_y as usize];
            }
        }
    }

    // ==================== DADA (7): The Architect of Doom ====================
    fn dada_issue_directive(&mut self) {
        let mut pool = [0u8; 5];
        let mut n = 0usize;
        let has_seals = (self.hazard & !self.armor) != 0;
        let kind = if self.gm_count == 0 && self.gm_phase == 1 {
            1u8 // First directive is always LANE (tutorial)
        } else {
            for k in 1..=5u8 {
                if k == 4 && !has_seals {
                    continue;
                }
                if k == self.gm_count {
                    continue;
                }
                pool[n] = k;
                n += 1;
            }
            if n == 0 {
                1u8
            } else {
                pool[(self.boss_roll(0xDADA_0001) as usize) % n]
            }
        };

        self.gm_arg = kind;
        self.gm_count = kind;
        if kind == 1 {
            let tie = self.boss_roll(0xDADA_0005);
            let mut best_lane = 0u8;
            let mut best_cnt = 0u32;
            for i in 0..16u8 {
                let lane = ((tie as u8).wrapping_add(i)) & 15;
                let mask = if lane < 8 { ROW_MASKS[lane as usize] } else { COL_MASKS[(lane - 8) as usize] };
                let cnt = (self.board & mask).count_ones();
                if cnt < 8 && (i == 0 || cnt > best_cnt) {
                    best_cnt = cnt;
                    best_lane = lane;
                }
            }
            self.lane_a = best_lane;
        } else {
            self.lane_a = LANE_NONE;
        }

        // 3x3 Penalty Zone (top-left in 0..=5)
        let pr = self.boss_roll(0xDADA_0006);
        let px = (pr % 6) as u8;
        let py = ((pr >> 4) % 6) as u8;
        let mut pzone = 0u64;
        for dy in 0..3 {
            for dx in 0..3 {
                pzone |= 1u64 << (((py + dy) as u32) * 8 + ((px + dx) as u32));
            }
        }
        self.marks = pzone;
        self.gm_deadline = if self.gm_phase == 1 {
            (self.tray_index + 1) as u8
        } else {
            self.tray_index as u8
        };
        self.gm_events |= EV_TELEGRAPH;
        if (self.gm_events & EV_ACTION) == 0 {
            self.gm_event_arg = kind;
        }
        self.gm_event_mask |= pzone;
    }

    fn dada_directive_satisfied(&self, sim: &crate::board::PlacementSim, is_cross: bool) -> bool {
        match self.gm_arg {
            1 => {
                (self.lane_a < 8 && (sim.cleared_rows & (1 << self.lane_a)) != 0)
                    || (self.lane_a >= 8 && self.lane_a < 16 && (sim.cleared_cols & (1 << (self.lane_a - 8))) != 0)
            }
            2 => sim.lines >= 2,
            3 => is_cross,
            4 => (self.hazard & !self.armor) == 0,
            5 => self.streak >= 3,
            _ => false,
        }
    }

    fn dada_complete_directive(&mut self, boss_damage: &mut u32, defer_shadow_inject: bool) {
        let dmg = if self.gm_phase == 1 { 450u32 } else { 400u32 };
        let actual = if self.gm_phase == 1 {
            let floor = self.cfg.boss_hp / 2;
            self.boss_hp.saturating_sub(floor).min(dmg)
        } else {
            self.boss_hp.min(dmg)
        };
        self.boss_hp -= actual;
        *boss_damage = boss_damage.saturating_add(actual);
        self.grant_energy(1, false);
        self.gm_arg = 0;
        self.lane_a = LANE_NONE;
        self.marks = 0;
        self.gm_deadline = 0;
        self.gm_events |= EV_SUCCESS;
        if self.gm_phase == 1 && self.boss_hp <= self.cfg.boss_hp / 2 {
            self.dada_transition_phase2(defer_shadow_inject);
        }
    }

    fn dada_transition_phase2(&mut self, defer_shadow_inject: bool) {
        self.boss_hp = self.cfg.boss_hp / 2;
        self.gm_phase = 2;
        self.gm_arg = 0;
        self.lane_a = LANE_NONE;
        self.marks = 0;
        self.gm_deadline = 0;
        self.grant_energy(2, false);
        self.fuse = self.fuse_reset_value();
        self.fuse_shields_left = self.fuse_shields_left.saturating_add(1);
        self.hot_quadrant = (self.boss_roll(0xDADA_0002) & 3) as u8;
        self.gm_events |= EV_PHASE;
        if defer_shadow_inject {
            self.gm_flags |= DADA_FLAG_PENDING_ARISE;
        } else {
            self.dada_inject_arise_shadows();
        }
    }

    fn dada_inject_arise_shadows(&mut self) {
        // Inject 2 Shadow Soldiers in the 2 most-occupied non-full lanes (fallback: any empty cell)
        let mut l1 = 0u8;
        let mut c1 = 0u32;
        let mut l2 = 1u8;
        let mut c2 = 0u32;
        for lane in 0..16u8 {
            let mask = if lane < 8 { ROW_MASKS[lane as usize] } else { COL_MASKS[(lane - 8) as usize] };
            let cnt = (self.board & mask).count_ones();
            if cnt >= 8 {
                continue;
            }
            if cnt > c1 {
                l2 = l1;
                c2 = c1;
                l1 = lane;
                c1 = cnt;
            } else if cnt > c2 {
                l2 = lane;
                c2 = cnt;
            }
        }
        let m1 = if l1 < 8 { ROW_MASKS[l1 as usize] } else { COL_MASKS[(l1 - 8) as usize] };
        let m2 = if l2 < 8 { ROW_MASKS[l2 as usize] } else { COL_MASKS[(l2 - 8) as usize] };
        let cand = (m1 | m2) & !self.board;
        let a1 = self.safe_inject(cand, 2, false, self.boss_roll(0xDADA_0003) & 63);
        let rem = 2u8.saturating_sub(a1.count_ones() as u8);
        let a2 = if rem > 0 {
            self.safe_inject(!self.board, rem, false, self.boss_roll(0xDADA_0007) & 63)
        } else {
            0
        };
        self.gm_event_mask |= (self.hazard & !self.armor) | a1 | a2;
    }

    // ==================== STEFANO (8): Starr Drop (Symmetric) ====================
    fn stefano_on_tray_start(&mut self) {
        let t = self.tray_index;
        if (t & 1) == 0 {
            // Even tray 2k: expire previous window if past deadline, maintain 2nd tray of window, seal drop k
            if t > 0 && t >= self.gm_deadline as u16 {
                self.gm_arg = 0;
                self.lane_a = LANE_NONE;
                self.lane_b = LANE_NONE;
                self.gm_flags = 0;
            }
            if self.gm_arg == 4 {
                self.gm_flags &= !1; // Reset Gadget Rush per-tray flag for 2nd tray of window
            }
            if self.gm_arg == 6 {
                let bulky_pid = 28 + (self.boss_roll_tray(0x57A2_3002, t) % 8) as u8;
                self.safe_tray_set(2, bulky_pid);
            }
            let k = t / 2;
            if k <= 4 {
                self.gm_pending = (k + 1) as u8;
                self.gm_events |= EV_TELEGRAPH;
                self.gm_event_arg = self.gm_pending;
                // EPIC drop (k=2, tray 4): telegraph El Primo Meteor 2x2 crater 1 full tray ahead!
                if k == 2 && (self.boss_roll_tray(0x57A2_0002, 0) & 1) == 0 {
                    let r = self.boss_roll_tray(0x57A2_C2A7, 4);
                    let cx = (r % 7) as u8;
                    let cy = ((r >> 4) % 7) as u8;
                    let mut crater = 0u64;
                    for dy in 0..2 {
                        for dx in 0..2 {
                            crater |= 1u64 << (((cy + dy) as u32) * 8 + ((cx + dx) as u32));
                        }
                    }
                    self.marks = crater;
                    self.gm_event_mask |= crater;
                }
            }
        } else {
            // Odd tray 2k+1: open drop k!
            let k = t / 2;
            if k <= 4 {
                self.gm_pending = 0;
                self.gm_gauge = (k + 1) as u8;
                self.gm_deadline = (2 * k + 3) as u8;
                self.lane_a = LANE_NONE;
                self.lane_b = LANE_NONE;
                self.gm_flags = 0;
                let opt = (self.boss_roll_tray(0x57A2_0000 + k as u32, 0) & 1) as u8;
                match k {
                    0 => {
                        if opt == 0 {
                            // RARE A: Coin Shower
                            self.gm_arg = 1;
                            let avail = self.board & !self.relics & !self.hazard & !self.gilded;
                            let g = self.gild_cells_from(avail, 3, self.boss_roll_tray(0x57A2_1001, 1) & 63);
                            self.gm_event_mask |= g;
                        } else {
                            // RARE B: Power Cube
                            self.gm_arg = 2;
                            self.grant_energy(1, false);
                        }
                    }
                    1 => {
                        if opt == 0 {
                            // SUPER RARE A: Rico's Ricochet
                            self.gm_arg = 3;
                            let h = self.boss_roll_tray(0x57A2_2001, 3);
                            self.lane_a = (h & 7) as u8;
                            self.lane_b = 8 + ((h >> 3) & 7) as u8;
                        } else {
                            // SUPER RARE B: Gadget Rush
                            self.gm_arg = 4;
                        }
                    }
                    2 => {
                        if opt == 0 {
                            // EPIC A: El Primo Meteor (gilded hazard rock in telegraphed 2x2 crater)
                            self.gm_arg = 5;
                            let crater = self.marks;
                            self.marks = 0;
                            let added = self.safe_inject(crater, 4, false, self.boss_roll_tray(0x57A2_3001, 5) & 63);
                            self.gilded |= added;
                            self.gm_event_mask |= added;
                        } else {
                            // EPIC B: Hypercharge (2x line pts + bulky tray[2])
                            self.gm_arg = 6;
                            self.marks = 0;
                            let bulky_pid = 28 + (self.boss_roll_tray(0x57A2_3002, t) % 8) as u8;
                            self.safe_tray_set(2, bulky_pid);
                        }
                    }
                    3 => {
                        if opt == 0 {
                            self.gm_arg = 7; // MYTHIC A: Spike Curveball (400 Pot, moving row)
                        } else {
                            self.gm_arg = 8; // MYTHIC B: Sandstorm (0 preview, +35% clears)
                        }
                    }
                    _ => {
                        self.gm_arg = 9; // LEGENDARY JACKPOT (750 Pot, x1.5 lines, x2 All-Clear)
                    }
                }
                self.gm_events |= EV_DROP_OPEN;
                self.gm_event_arg = self.gm_arg;
            }
        }
    }

    // ==================== ICO (9): Overdrive Charge -> Colossal Strike ====================
    fn ico_on_clear_while_charged(
        &mut self,
        sim: &crate::board::PlacementSim,
        is_cross: bool,
        advance_tray_and_turn: bool,
    ) {
        if sim.lines >= 2 || is_cross {
            // GUARD BREAK!
            self.gm_pending = 0;
            self.marks = 0;
            self.lane_a = LANE_NONE;
            self.lane_b = LANE_NONE;
            self.gm_gauge = 0;
            self.gm_count = 2; // Stun 2 placements
            self.dmg_mult_pct = 150;
            self.dmg_mult_left = 3; // Applies to THIS clear + next 2 clears
            self.gm_flags &= !ICO_FLAG_PARRIED;
            if advance_tray_and_turn {
                self.gm_flags |= ICO_FLAG_GUARD_BROKE;
            }
            self.gm_events |= EV_COUNTER;
            self.gm_event_arg = 2;
        } else if sim.lines == 1 {
            let in_zone = if self.lane_a < 8 && self.lane_b < 8 {
                (sim.cleared_rows & ((1 << self.lane_a) | (1 << self.lane_b))) != 0
            } else if self.lane_a >= 8 && self.lane_a < 16 && self.lane_b >= 8 && self.lane_b < 16 {
                (sim.cleared_cols & ((1 << (self.lane_a - 8)) | (1 << (self.lane_b - 8)))) != 0
            } else {
                false
            };
            if in_zone {
                self.gm_flags |= ICO_FLAG_PARRIED;
            }
        }
    }

    fn ico_execute_due(&mut self, lines_cleared: u8) {
        let enraged = self.boss_hp <= self.cfg.boss_hp / 2;
        if enraged {
            self.gm_flags |= ICO_FLAG_ENRAGED;
        } else {
            self.gm_flags &= !ICO_FLAG_ENRAGED;
        }

        if (self.gm_flags & ICO_FLAG_GUARD_BROKE) != 0 {
            self.gm_flags &= !ICO_FLAG_GUARD_BROKE;
            return;
        }

        if self.gm_pending == 1 {
            let zone = self.marks;
            self.gm_pending = 0;
            self.marks = 0;
            self.lane_a = LANE_NONE;
            self.lane_b = LANE_NONE;
            self.gm_gauge = 0;
            if (self.gm_flags & ICO_FLAG_PARRIED) != 0 {
                self.gm_flags &= !ICO_FLAG_PARRIED;
                // PARRY: 1 Titan Block, no Move burn
                let added = self.safe_inject(zone, 1, true, self.boss_roll(0x1C0_0002) & 63);
                self.gm_events |= EV_COUNTER | EV_STRIKE;
                self.gm_event_arg = 1;
                self.gm_event_mask |= added;
            } else {
                // COLOSSAL STRIKE: 3 (or 4 Enraged) Armored Titan Blocks + burn 2 Moves (floored at placements + 3)
                let cnt = if enraged { 4 } else { 3 };
                let added = self.safe_inject(zone, cnt, true, self.boss_roll(0x1C0_0002) & 63);
                let floor = self.placements.saturating_add(3);
                if self.cfg.max_placements > floor {
                    self.cfg.max_placements = self.cfg.max_placements.saturating_sub(2).max(floor);
                }
                self.gm_events |= EV_STRIKE;
                self.gm_event_arg = cnt;
                self.gm_event_mask |= added;
            }
            return;
        }

        if self.gm_count > 0 {
            self.gm_count -= 1;
            return;
        }

        if lines_cleared == 0 {
            let inc = if enraged { 2 } else { 1 };
            self.gm_gauge = (self.gm_gauge + inc).min(6);
        } else if lines_cleared == 1 {
            self.gm_gauge = self.gm_gauge.saturating_sub(1);
        } else {
            self.gm_gauge = self.gm_gauge.saturating_sub(2);
        }
    }

    fn ico_telegraph_next(&mut self) {
        if self.boss_hp <= self.cfg.boss_hp / 2 {
            self.gm_flags |= ICO_FLAG_ENRAGED;
        }
        if self.gm_gauge >= 6 && self.gm_pending == 0 {
            let tie = self.boss_roll(0x1C0_0001);
            let mut best_idx = 0u8;
            let mut best_empty = 0u32;
            let mut best_mask = 0u64;
            for i in 0..14u8 {
                let idx = ((tie as u8).wrapping_add(i)) % 14;
                let mask = if idx < 7 {
                    ROW_MASKS[idx as usize] | ROW_MASKS[(idx + 1) as usize]
                } else {
                    let c = (idx - 7) as usize;
                    COL_MASKS[c] | COL_MASKS[c + 1]
                };
                let empty = (!self.board & mask).count_ones();
                if i == 0 || empty > best_empty {
                    best_empty = empty;
                    best_idx = idx;
                    best_mask = mask;
                }
            }
            self.marks = best_mask;
            if best_idx < 7 {
                self.lane_a = best_idx;
                self.lane_b = best_idx + 1;
            } else {
                let c = best_idx - 7;
                self.lane_a = 8 + c;
                self.lane_b = 8 + c + 1;
            }
            self.gm_pending = 1;
            self.gm_events |= EV_TELEGRAPH;
            self.gm_event_mask |= best_mask;
        }
    }

    // ==================== FERDI (10): Wildcard Scramble ====================
    #[inline]
    fn ferdi_sector(roll: u32) -> u8 {
        match roll & 15 {
            0..=4 => 1,   // Wildcard (w=5)
            5..=7 => 2,   // Pot Scramble (w=3)
            8..=10 => 3,  // Lane Flip (w=3)
            11..=12 => 4, // Mirror Mirror (w=2)
            13..=14 => 5, // Confetti (w=2)
            _ => 6,       // Nothing! (w=1)
        }
    }

    fn ferdi_on_tray_start(&mut self) {
        let sec = self.gm_pending;
        self.gm_arg = sec;
        self.gm_flags = 0;
        self.gm_pending = Self::ferdi_sector(self.boss_roll_tray(0xFE2D_0001, self.tray_index + 1));
        self.gm_events |= EV_WHEEL;
        self.gm_event_arg = sec;

        match sec {
            1 => {
                // Wildcard (player only)
                if self.side == SIDE_PLAYER {
                    let r = self.boss_roll(0xFE2D_0010);
                    let slot = (r % 3) as usize;
                    let pid = WILD_POOL[((r >> 4) as usize) % WILD_POOL.len()];
                    if self.safe_tray_set(slot, pid) {
                        self.gm_events |= EV_ACTION;
                    } else {
                        self.gm_events |= EV_FIZZLE;
                    }
                }
            }
            3 => {
                // Lane Flip (both sides): bit 0 = 0 (cols +60%), 1 (rows +60%)
                self.gm_flags = (self.boss_roll_tray(0xFE2D_0011, self.tray_index) & 1) as u8;
            }
            4 => {
                // Mirror Mirror (player only)
                if self.side == SIDE_PLAYER {
                    let mut changed = false;
                    for s in 0..3 {
                        let m = mirror_piece_h(self.tray[s]);
                        if m != self.tray[s] && self.safe_tray_set(s, m) {
                            changed = true;
                        }
                    }
                    if changed {
                        self.gm_events |= EV_ACTION;
                    } else {
                        self.gm_events |= EV_FIZZLE;
                    }
                }
            }
            5 => {
                // Confetti (player only): gild up to 3 ordinary occupied cells
                if self.side == SIDE_PLAYER {
                    let avail = self.board & !self.relics & !self.hazard & !self.gilded;
                    let g = self.gild_cells_from(avail, 3, self.boss_roll(0xFE2D_0012) & 63);
                    if g != 0 {
                        self.gm_events |= EV_ACTION;
                        self.gm_event_mask |= g;
                    }
                }
            }
            _ => {} // 2 (Pot Scramble in 7a), 6 (Nothing!)
        }
    }

    /// Dynamic AI profile (`personality | beam<<8 | depth<<16`). Used by Ferdi's erratic mask each tray!
    pub fn boss_ai_profile(&self) -> u32 {
        match self.cfg.boss_kind {
            BOSS_FERDI => {
                let r = self.boss_roll_tray(0xFE2D_0003, self.tray_index);
                let personality = r & 3; // 0..3 = GREEDY/COMBO/SPACE/RELIC
                let beam = match (r >> 4) % 3 {
                    0 => 4u32,
                    1 => 8u32,
                    _ => 16u32,
                };
                let depth = 1 + ((r >> 8) & 1); // 1 or 2
                personality | (beam << 8) | (depth << 16)
            }
            BOSS_CAWA => 5u32 | (32u32 << 8) | (3u32 << 16),
            BOSS_ISA => 0u32 | (10u32 << 8) | (2u32 << 16),
            BOSS_STEFANO => 1u32 | (12u32 << 8) | (2u32 << 16),
            BOSS_MATY => 1u32 | (6u32 << 8) | (1u32 << 16),
            _ => 0,
        }
    }

    // ==================== MATY (11): Sugar Rush Turbo ====================
    fn maty_sugar_rush(&mut self) {
        let rushes = (self.gm_flags & 0x0F) as u32;
        let mult = (1 + rushes).min(3); // 120 -> 240 -> 360
        let bonus = 120 * mult;
        self.rival_bonus = self.rival_bonus.saturating_add(bonus);
        self.gm_gauge = 0;
        let next_r = ((rushes + 1).min(15)) as u8;
        self.gm_flags = (self.gm_flags & !0x0F) | next_r;
        self.gm_events |= EV_RUSH;
        self.gm_event_arg = mult as u8;
    }

    fn maty_on_placement(&mut self, tray_completed: bool, lines_cleared: u8) {
        if lines_cleared > 0 {
            if self.streak >= 3 {
                self.gm_gauge = self.gm_gauge.saturating_sub(2);
                self.gm_count = self.gm_count.max(2);
                if !tray_completed {
                    self.gm_flags |= MATY_FLAG_FREEZE_TRAY;
                }
                self.gm_events |= EV_FREEZE;
                self.gm_event_arg = 2;
            } else if self.streak >= 2 {
                self.gm_gauge = self.gm_gauge.saturating_sub(2);
                self.gm_count = 2;
                self.gm_events |= EV_FREEZE;
                self.gm_event_arg = 1;
            } else {
                self.gm_gauge = self.gm_gauge.saturating_sub(1);
                if self.gm_count > 0 {
                    self.gm_count -= 1;
                }
            }
        } else {
            let frozen = self.gm_count > 0 || (self.gm_flags & MATY_FLAG_FREEZE_TRAY) != 0;
            if frozen {
                if self.gm_count > 0 {
                    self.gm_count -= 1;
                }
            } else {
                self.gm_gauge = self.gm_gauge.saturating_add(1);
                if self.gm_gauge >= 4 {
                    self.maty_sugar_rush();
                } else {
                    self.gm_events |= EV_ACTION;
                    self.gm_event_arg = self.gm_gauge;
                }
            }
        }
        if tray_completed {
            self.gm_flags &= !MATY_FLAG_FREEZE_TRAY;
        }
    }

    /// Deterministic input token for Maty's turn timer expiry (gated on boss_param bit 0).
    pub fn tempo_timeout(&mut self) -> bool {
        if self.outcome != OUTCOME_PLAYING
            || self.cfg.boss_kind != BOSS_MATY
            || self.side != SIDE_PLAYER
            || (self.cfg.boss_param & 1) == 0
        {
            return false;
        }
        self.gm_events = 0;
        self.gm_event_arg = 0;
        self.gm_event_mask = 0;
        if self.gm_count > 0 || (self.gm_flags & MATY_FLAG_FREEZE_TRAY) != 0 {
            return true; // Frozen: timeout ignored
        }
        self.gm_gauge = self.gm_gauge.saturating_add(1);
        if self.gm_gauge >= 4 {
            self.maty_sugar_rush();
        } else {
            self.gm_events |= EV_ACTION;
            self.gm_event_arg = self.gm_gauge;
        }
        true
    }

    // ==================== Friends Uniques Helpers ====================
    /// Ferdi's Chaos Die (b[12] bit 23): 1/enc replace tray[slot] with first fitting WILD_POOL piece.
    pub fn chaos_reroll(&mut self, slot: u8) -> bool {
        if self.outcome != OUTCOME_PLAYING
            || !self.build.chaos_die
            || self.chaos_die_used
            || slot >= 3
            || (self.remaining_mask & (1 << slot)) == 0
        {
            return false;
        }
        self.gm_events = 0;
        self.gm_event_arg = 0;
        self.gm_event_mask = 0;
        let old_pid = self.tray[slot as usize];
        let start = (mix32(self.cfg.seed ^ (self.placements as u32)) as usize) % WILD_POOL.len();
        let mut fallback = None;
        for i in 0..WILD_POOL.len() {
            let pid = WILD_POOL[(start + i) % WILD_POOL.len()];
            if piece_fits_anywhere(self.board, pid) {
                if pid != old_pid {
                    self.tray[slot as usize] = pid;
                    self.chaos_die_used = true;
                    self.gm_events |= EV_ACTION;
                    self.gm_event_arg = pid;
                    self.update_outcome();
                    return true;
                }
                if fallback.is_none() {
                    fallback = Some(pid);
                }
            }
        }
        if let Some(pid) = fallback {
            self.tray[slot as usize] = pid;
            self.chaos_die_used = true;
            self.gm_events |= EV_ACTION;
            self.gm_event_arg = pid;
            self.update_outcome();
            return true;
        }
        false
    }

    /// Ari's Capacitor Core (b[12] bit 19): perpendicular 4-cell Rivet Laser on every 3rd natural clear.
    fn fire_capacitor_core_laser(&mut self, sim: &crate::board::PlacementSim) {
        let centre = (3 + (self.boss_roll(0xA21_C02E) & 1)) as usize;
        let line_mask = if sim.cleared_rows != 0 { COL_MASKS[centre] } else { ROW_MASKS[centre] };
        let cand = self.board & line_mask & !self.relics & !self.armor;
        let mut rm = 0u64;
        let mut rem = cand;
        let mut n = 0u8;
        while rem != 0 && n < 4 {
            let b = rem.trailing_zeros() as usize;
            let bit = 1u64 << b;
            rem &= rem - 1;
            self.board &= !bit;
            self.gilded &= !bit;
            self.hazard &= !bit;
            self.cell_colors[b] = 0;
            rm |= bit;
            n += 1;
        }
        if rm != 0 {
            self.gm_events |= EV_CHAIN;
            self.gm_event_mask |= rm;
        }
    }

    /// Dada's System Interface (b[12] bit 20): mini-directive (LANE/MULTI/CROSS) every 3 trays, zero penalty.
    fn sys_iface_issue(&mut self) {
        let mut pool = [0u8; 3];
        let mut n = 0usize;
        for k in 1..=3u8 {
            if k != self.sys_dir_last {
                pool[n] = k;
                n += 1;
            }
        }
        let kind = pool[(self.boss_roll(0x5157_0001) as usize) % n];
        self.sys_dir_kind = kind;
        self.sys_dir_last = kind;
        self.sys_dir_deadline = (self.tray_index + 2) as u8;
        if kind == 1 {
            let tie = self.boss_roll(0x5157_0002);
            let mut best_lane = 0u8;
            let mut best_cnt = 0u32;
            for i in 0..16u8 {
                let lane = ((tie as u8).wrapping_add(i)) & 15;
                let mask = if lane < 8 { ROW_MASKS[lane as usize] } else { COL_MASKS[(lane - 8) as usize] };
                let cnt = (self.board & mask).count_ones();
                if cnt < 8 && (i == 0 || cnt > best_cnt) {
                    best_cnt = cnt;
                    best_lane = lane;
                }
            }
            self.sys_dir_lane = best_lane;
        } else {
            self.sys_dir_lane = LANE_NONE;
        }
        if self.cfg.boss_kind < BOSS_ISA {
            self.gm_arg = self.sys_dir_kind;
            self.lane_a = self.sys_dir_lane;
            self.gm_deadline = self.sys_dir_deadline;
        }
    }

    fn sys_iface_check_clear(&mut self, sim: &crate::board::PlacementSim, is_cross: bool) -> bool {
        let ok = match self.sys_dir_kind {
            1 => {
                (self.sys_dir_lane < 8 && (sim.cleared_rows & (1 << self.sys_dir_lane)) != 0)
                    || (self.sys_dir_lane >= 8
                        && self.sys_dir_lane < 16
                        && (sim.cleared_cols & (1 << (self.sys_dir_lane - 8))) != 0)
            }
            2 => sim.lines >= 2,
            3 => is_cross,
            _ => false,
        };
        if ok {
            self.sys_dir_kind = 0;
            self.sys_dir_lane = LANE_NONE;
            self.gm_events |= EV_SUCCESS;
            if self.cfg.boss_kind < BOSS_ISA {
                self.gm_arg = 0;
                self.lane_a = LANE_NONE;
                self.gm_deadline = 0;
            }
        }
        ok
    }

    fn sys_iface_on_tray_complete(&mut self) {
        if self.sys_dir_kind != 0 && self.tray_index > self.sys_dir_deadline as u16 {
            self.sys_dir_kind = 0;
            self.sys_dir_lane = LANE_NONE;
            if self.cfg.boss_kind < BOSS_ISA {
                self.gm_arg = 0;
                self.lane_a = LANE_NONE;
                self.gm_deadline = 0;
            }
        }
        if self.placements < self.cfg.max_placements && self.tray_index % 3 == 0 {
            self.sys_iface_issue();
        }
    }
}

/// Helper to check if a single placement (slot, x, y) is valid on CampaignState.
pub fn campaign_preview(st: &CampaignState, slot: u8, x: u8, y: u8) -> Option<crate::board::PlacementSim> {
    if st.outcome != OUTCOME_PLAYING || slot >= 3 || (st.remaining_mask & (1 << slot)) == 0 {
        return None;
    }
    let pid = st.tray[slot as usize];
    if piece_mask_at(pid, x, y).is_none() {
        return None;
    }
    simulate_placement(st.board, pid, x, y)
}
