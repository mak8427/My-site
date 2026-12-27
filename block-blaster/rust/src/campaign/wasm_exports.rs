// Flat C-ABI WASM exports for the isolated Campaign engine & Beam Planner.
// Zero allocations across the JS/WASM boundary; Legacy Classic/Daily/Blitz exports remain untouched.

use core::cell::UnsafeCell;
use crate::campaign::planner::{
    generate_procedural_encounter, plan_best_move, plan_coach_tray_with_pieces,
};
use crate::campaign::state::{
    campaign_preview, BuildConfig, CampaignState, EncounterConfig, OUTCOME_FAILED, OUTCOME_JACKPOT,
    OUTCOME_PASSED, OUTCOME_PLAYING, SIDE_PLAYER, SIDE_RIVAL,
};

struct CampSlot(UnsafeCell<Option<CampaignState>>);
unsafe impl Sync for CampSlot {}

// Slot 0 = Player board, Slot 1 = Rival / Boss AI board, Slot 2 = Player tray-start snapshot (for post-defeat Coach Ghost!)
static CAMP_PLAYER: CampSlot = CampSlot(UnsafeCell::new(None));
static CAMP_RIVAL: CampSlot = CampSlot(UnsafeCell::new(None));
static CAMP_TRAY_START: CampSlot = CampSlot(UnsafeCell::new(None));

// Flat state buffer: 48 u32s for player [0..48], 48 u32s for rival [48..96], scratch/results/cfg [96..144].
static mut CAMP_STATE_BUF: [u32; 144] = [0; 144];
static mut CAMP_COLOR_BUF: [u8; 128] = [0; 128]; // [0..64]=player colors, [64..128]=rival colors

fn write_camp_buf(st: &CampaignState, base: usize, color_off: usize) {
    unsafe {
        CAMP_STATE_BUF[base + 0] = st.board as u32;
        CAMP_STATE_BUF[base + 1] = (st.board >> 32) as u32;
        CAMP_STATE_BUF[base + 2] = st.relics as u32;
        CAMP_STATE_BUF[base + 3] = (st.relics >> 32) as u32;
        CAMP_STATE_BUF[base + 4] = st.gilded as u32;
        CAMP_STATE_BUF[base + 5] = (st.gilded >> 32) as u32;
        CAMP_STATE_BUF[base + 6] = st.score;
        CAMP_STATE_BUF[base + 7] = st.boss_hp;
        CAMP_STATE_BUF[base + 8] = st.cfg.boss_hp;
        CAMP_STATE_BUF[base + 9] = st.streak as u32;
        CAMP_STATE_BUF[base + 10] = st.max_streak as u32;
        CAMP_STATE_BUF[base + 11] = st.fuse as u32;
        CAMP_STATE_BUF[base + 12] = st.mult_quarter() as u32;
        CAMP_STATE_BUF[base + 13] = st.total_lines as u32;
        CAMP_STATE_BUF[base + 14] = st.placements as u32;
        CAMP_STATE_BUF[base + 15] = st.cfg.max_placements as u32;
        CAMP_STATE_BUF[base + 16] = st.tray_index as u32;
        CAMP_STATE_BUF[base + 17] = st.remaining_mask as u32;
        CAMP_STATE_BUF[base + 18] = (st.tray[0] as u32) | ((st.tray[1] as u32) << 8) | ((st.tray[2] as u32) << 16);
        CAMP_STATE_BUF[base + 19] = (st.tray_colors[0] as u32) | ((st.tray_colors[1] as u32) << 8) | ((st.tray_colors[2] as u32) << 16);
        CAMP_STATE_BUF[base + 20] = (st.next_tray[0] as u32) | ((st.next_tray[1] as u32) << 8) | ((st.next_tray[2] as u32) << 16);
        CAMP_STATE_BUF[base + 21] = (st.next_tray_colors[0] as u32) | ((st.next_tray_colors[1] as u32) << 8) | ((st.next_tray_colors[2] as u32) << 16);
        CAMP_STATE_BUF[base + 22] = st.preview_count() as u32;
        CAMP_STATE_BUF[base + 23] = (st.hold_piece as u32) | ((st.hold_color as u32) << 8) | ((st.hold_used_this_tray as u32) << 16) | ((st.redeal_used as u32) << 24);
        CAMP_STATE_BUF[base + 24] = (st.energy as u32) | ((st.max_energy as u32) << 8) | ((st.casts_used as u32) << 16) | ((st.max_casts as u32) << 24);
        CAMP_STATE_BUF[base + 25] = (st.cast_this_turn as u32) | ((st.fuse_shields_left as u32) << 8) | ((st.supp_energy_gained as u32) << 16) | ((st.outcome as u32) << 24);
        CAMP_STATE_BUF[base + 26] = st.objective_value();
        CAMP_STATE_BUF[base + 27] = st.cfg.pass_target;
        CAMP_STATE_BUF[base + 28] = st.cfg.jackpot_target;
        CAMP_STATE_BUF[base + 29] = (st.cfg.objective_kind as u32) | ((st.cfg.boss_kind as u32) << 8) | ((st.hot_quadrant as u32) << 16) | ((st.effective_wagers() as u32) << 24);
        CAMP_STATE_BUF[base + 30] = (st.contested_row as u32)
            | ((st.contested_col as u32) << 8)
            | ((st.contested_claimed as u32) << 16)
            | ((st.pot_row_claimed as u32) << 24)
            | ((st.pot_col_claimed as u32) << 25);
        CAMP_STATE_BUF[base + 31] = st.pot_score;
        CAMP_STATE_BUF[base + 32] = st.overflow_shards as u32;
        CAMP_STATE_BUF[base + 33] = (st.relics_cleared as u32) | ((st.relics_initial as u32) << 8) | ((st.cross_clears as u32) << 16) | ((st.all_clears as u32) << 24);
        CAMP_STATE_BUF[base + 34] = (st.can_cast_slot(0) as u32) | ((st.can_cast_slot(1) as u32) << 8) | ((st.skill_cost(st.build.skill_a, st.build.skill_a_sup) as u32) << 16) | ((st.skill_cost(st.build.skill_b, st.build.skill_b_sup) as u32) << 24);
        CAMP_STATE_BUF[base + 35] = (st.build.skill_a as u32) | ((st.build.skill_a_sup as u32) << 8) | ((st.build.skill_b as u32) << 16) | ((st.build.skill_b_sup as u32) << 24);
        let (rt, rc) = st.preview_redeal_tray();
        CAMP_STATE_BUF[base + 36] = (rt[0] as u32) | ((rt[1] as u32) << 8) | ((rt[2] as u32) << 16);
        CAMP_STATE_BUF[base + 37] = (rc[0] as u32) | ((rc[1] as u32) << 8) | ((rc[2] as u32) << 16);
        CAMP_STATE_BUF[base + 38] = (st.build.has_hold as u32)
            | ((st.build.has_redeal as u32) << 8)
            | (((st.build.chaos_die && !st.chaos_die_used) as u32) << 16);
        CAMP_STATE_BUF[base + 39] = st.hazard as u32;
        CAMP_STATE_BUF[base + 40] = (st.hazard >> 32) as u32;
        CAMP_STATE_BUF[base + 41] = st.armor as u32;
        CAMP_STATE_BUF[base + 42] = (st.armor >> 32) as u32;
        CAMP_STATE_BUF[base + 43] = st.marks as u32;
        CAMP_STATE_BUF[base + 44] = (st.marks >> 32) as u32;
        CAMP_STATE_BUF[base + 45] = (st.gm_phase as u32)
            | ((st.gm_gauge as u32) << 8)
            | ((st.gm_pending as u32) << 16)
            | ((st.gm_arg as u32) << 24);
        CAMP_STATE_BUF[base + 46] = (st.gm_count as u32)
            | ((st.gm_flags as u32) << 8)
            | ((st.lane_a as u32) << 16)
            | ((st.lane_b as u32) << 24);
        CAMP_STATE_BUF[base + 47] = (st.gm_events as u32)
            | ((st.dmg_mult_pct as u32) << 16);
        if base == 0 {
            CAMP_STATE_BUF[124] = st.gm_event_mask as u32;
            CAMP_STATE_BUF[125] = (st.gm_event_mask >> 32) as u32;
            CAMP_STATE_BUF[126] = st.rival_bonus;
            CAMP_STATE_BUF[127] = (st.gm_deadline as u32)
                | ((st.dmg_mult_left as u32) << 8)
                | ((st.gm_event_arg as u32) << 16);
        }
        CAMP_COLOR_BUF[color_off..color_off + 64].copy_from_slice(&st.cell_colors);
    }
}

#[no_mangle]
pub extern "C" fn bb_camp_state_ptr() -> *const u32 {
    core::ptr::addr_of!(CAMP_STATE_BUF) as *const u32
}

#[no_mangle]
pub extern "C" fn bb_camp_colors_ptr() -> *const u8 {
    core::ptr::addr_of!(CAMP_COLOR_BUF) as *const u8
}

/// Initialize a Campaign encounter (player + optional Rival AI board using identical seed/layout/trays!).
/// Parameters packed cleanly via CAMP_STATE_BUF[96..114] written by JS before calling `bb_camp_init_from_buf`.
#[no_mangle]
pub extern "C" fn bb_camp_cfg_ptr() -> *mut u32 {
    unsafe { (core::ptr::addr_of_mut!(CAMP_STATE_BUF) as *mut u32).add(96) }
}

#[no_mangle]
pub extern "C" fn bb_camp_init_from_buf(use_procedural: u32, with_rival: u32) -> u32 {
    unsafe {
        let b = &CAMP_STATE_BUF[96..114];
        let seed = b[0];
        let chapter = (b[1] & 0xff) as u8;
        let obj_kind = ((b[1] >> 8) & 0xff) as u8;
        let wager_flags = ((b[1] >> 16) & 0xff) as u8;
        let boss_kind = ((b[1] >> 24) & 0xff) as u8;
        let boss_param = b[13];
        let initial_hazard = (b[14] as u64) | ((b[15] as u64) << 32);
        let initial_armor = (b[16] as u64) | ((b[17] as u64) << 32);

        let cfg = if use_procedural != 0 {
            let mut p = generate_procedural_encounter(seed, chapter, obj_kind, wager_flags);
            if b[2] > 0 { p.pass_target = b[2]; }
            if b[3] > 0 { p.jackpot_target = b[3]; }
            if b[4] > 0 { p.max_placements = b[4] as u16; }
            p.boss_kind = boss_kind;
            p.boss_hp = b[5];
            p.boss_param = boss_param;
            p.initial_hazard = initial_hazard;
            p.initial_armor = initial_armor;
            p.contested_pot_enabled = with_rival != 0;
            p
        } else {
            EncounterConfig {
                seed,
                chapter,
                objective_kind: obj_kind,
                pass_target: b[2],
                jackpot_target: b[3],
                max_placements: b[4] as u16,
                initial_board: (b[6] as u64) | ((b[7] as u64) << 32),
                initial_relics: (b[8] as u64) | ((b[9] as u64) << 32),
                initial_hazard,
                initial_armor,
                wager_flags,
                boss_kind,
                boss_hp: b[5],
                boss_param,
                contested_pot_enabled: with_rival != 0,
            }
        };

        // Unpack BuildConfig from b[10..13]
        let b10 = b[10];
        let b11 = b[11];
        let b12 = b[12];
        let build = BuildConfig {
            insight: (b10 & 0xff) as u8,
            resolve: ((b10 >> 8) & 0xff) as u8,
            focus: ((b10 >> 16) & 0xff) as u8,
            has_hold: ((b10 >> 24) & 1) != 0,
            has_redeal: ((b10 >> 25) & 1) != 0,
            cartographer: ((b10 >> 26) & 1) != 0,
            last_ember: ((b10 >> 27) & 1) != 0,
            midas_felt: ((b10 >> 28) & 1) != 0,
            glass_compass: ((b10 >> 29) & 1) != 0,
            edge_bonus: ((b10 >> 30) & 1) != 0,
            bulky_energy: ((b10 >> 31) & 1) != 0,
            skill_a: (b11 & 0xff) as u8,
            skill_a_sup: ((b11 >> 8) & 0xff) as u8,
            skill_b: ((b11 >> 16) & 0xff) as u8,
            skill_b_sup: ((b11 >> 24) & 0xff) as u8,
            bonus_start_energy: (b12 as i8),
            max_energy_mod: ((b12 >> 8) as i8),
            architect_glove: ((b12 >> 16) & 1) != 0,
            sleight_glove: ((b12 >> 17) & 1) != 0,
            gambit_lens: ((b12 >> 18) & 1) != 0,
            capacitor_core: ((b12 >> 19) & 1) != 0,
            system_interface: ((b12 >> 20) & 1) != 0,
            starr_keychain: ((b12 >> 21) & 1) != 0,
            colossus_knuckle: ((b12 >> 22) & 1) != 0,
            chaos_die: ((b12 >> 23) & 1) != 0,
            sugar_cube: ((b12 >> 24) & 1) != 0,
        };

        for i in 118..124 { CAMP_STATE_BUF[i] = 0; }
        for i in 128..131 { CAMP_STATE_BUF[i] = 0; }
        let player = CampaignState::new_with_side(cfg, build, SIDE_PLAYER);
        write_camp_buf(&player, 0, 0);
        *CAMP_PLAYER.0.get() = Some(player);
        *CAMP_TRAY_START.0.get() = Some(player);

        if with_rival != 0 {
            // Rival plays with neutral baseline build on the EXACT same seeded encounter & tray stream!
            let rival_build = BuildConfig {
                insight: 0, resolve: 0, focus: 0, has_hold: false, has_redeal: false,
                skill_a: 0, skill_a_sup: 0, skill_b: 0, skill_b_sup: 0,
                bonus_start_energy: 0, max_energy_mod: 0, cartographer: false,
                last_ember: false, midas_felt: false, glass_compass: false,
                architect_glove: false, edge_bonus: false, bulky_energy: false,
                sleight_glove: false, gambit_lens: false, capacitor_core: false,
                system_interface: false, starr_keychain: false, colossus_knuckle: false,
                chaos_die: false, sugar_cube: false,
            };
            let rival = CampaignState::new_with_side(cfg, rival_build, SIDE_RIVAL);
            write_camp_buf(&rival, 48, 64);
            *CAMP_RIVAL.0.get() = Some(rival);
        } else {
            *CAMP_RIVAL.0.get() = None;
        }
    }
    1
}

#[no_mangle]
pub extern "C" fn bb_camp_preview(slot: u32, x: u32, y: u32) -> u32 {
    unsafe {
        for i in 96..108 { CAMP_STATE_BUF[i] = 0; }
        if slot >= 3 || x >= 8 || y >= 8 { return 0; }
        let Some(st) = (*CAMP_PLAYER.0.get()).as_ref() else { return 0; };
        let Some(sim) = campaign_preview(st, slot as u8, x as u8, y as u8) else {
            return 0;
        };
        let mut clone = *st;
        let out = clone.place(slot as u8, x as u8, y as u8);
        CAMP_STATE_BUF[96] = out.valid as u32;
        CAMP_STATE_BUF[97] = out.lines as u32;
        CAMP_STATE_BUF[98] = out.cleared_rows as u32;
        CAMP_STATE_BUF[99] = out.cleared_cols as u32;
        CAMP_STATE_BUF[100] = out.cleared_cells_mask as u32;
        CAMP_STATE_BUF[101] = (out.cleared_cells_mask >> 32) as u32;
        CAMP_STATE_BUF[102] = out.all_clear as u32;
        CAMP_STATE_BUF[103] = out.points_gained;
        CAMP_STATE_BUF[104] = clone.streak as u32;
        CAMP_STATE_BUF[105] = clone.fuse as u32;
        CAMP_STATE_BUF[106] = clone.mult_quarter() as u32;
        CAMP_STATE_BUF[107] = out.boss_damage;
        let _ = sim;
        out.valid as u32
    }
}

#[no_mangle]
pub extern "C" fn bb_camp_place(slot: u32, x: u32, y: u32) -> u32 {
    unsafe {
        for i in 108..118 { CAMP_STATE_BUF[i] = 0; }
        if slot >= 3 || x >= 8 || y >= 8 { return 0; }
        let Some(st) = (*CAMP_PLAYER.0.get()).as_mut() else { return 0; };
        let prev_tray = st.tray_index;
        let out = st.place(slot as u8, x as u8, y as u8);
        if out.valid {
            // If Player claimed Contested Pot on this tray, lock Rival's pot for the same tray!
            if out.pot_claimed {
                if let Some(rv) = (*CAMP_RIVAL.0.get()).as_mut() {
                    if rv.tray_index == prev_tray {
                        rv.contested_claimed = true;
                        write_camp_buf(rv, 48, 64);
                    }
                }
            }
            if out.tray_completed && st.outcome == OUTCOME_PLAYING {
                *CAMP_TRAY_START.0.get() = Some(*st);
            }
            write_camp_buf(st, 0, 0);
        }
        CAMP_STATE_BUF[108] = out.valid as u32;
        CAMP_STATE_BUF[109] = out.lines as u32;
        CAMP_STATE_BUF[110] = out.cleared_rows as u32;
        CAMP_STATE_BUF[111] = out.cleared_cols as u32;
        CAMP_STATE_BUF[112] = out.cleared_cells_mask as u32;
        CAMP_STATE_BUF[113] = (out.cleared_cells_mask >> 32) as u32;
        CAMP_STATE_BUF[114] = (out.all_clear as u32)
            | ((out.tray_completed as u32) << 8)
            | ((out.pot_claimed as u32) << 16)
            | ((out.earned_fourth_cast as u32) << 24);
        CAMP_STATE_BUF[115] = out.points_gained;
        CAMP_STATE_BUF[116] = out.boss_damage;
        CAMP_STATE_BUF[117] = (out.auto_cast_fired as u32) | ((out.outcome as u32) << 8);
        out.valid as u32
    }
}

#[no_mangle]
pub extern "C" fn bb_camp_hold(slot: u32) -> u32 {
    unsafe {
        if slot >= 3 { return 0; }
        let Some(st) = (*CAMP_PLAYER.0.get()).as_mut() else { return 0; };
        let ok = st.use_hold(slot as u8);
        if ok { write_camp_buf(st, 0, 0); }
        ok as u32
    }
}

#[no_mangle]
pub extern "C" fn bb_camp_redeal() -> u32 {
    unsafe {
        let Some(st) = (*CAMP_PLAYER.0.get()).as_mut() else { return 0; };
        let ok = st.use_redeal();
        if ok { write_camp_buf(st, 0, 0); }
        ok as u32
    }
}

#[no_mangle]
pub extern "C" fn bb_camp_cast(skill_slot: u32, arg0: u32, arg1: u32) -> u32 {
    unsafe {
        for i in 108..118 { CAMP_STATE_BUF[i] = 0; }
        if skill_slot >= 2 || arg0 > 255 || arg1 > 255 { return 0; }
        let Some(st) = (*CAMP_PLAYER.0.get()).as_mut() else { return 0; };
        let prev_tray = st.tray_index;
        let out = st.cast_skill(skill_slot as u8, arg0 as u8, arg1 as u8);
        if out.valid {
            if out.pot_claimed {
                if let Some(rv) = (*CAMP_RIVAL.0.get()).as_mut() {
                    if rv.tray_index == prev_tray {
                        rv.contested_claimed = true;
                        write_camp_buf(rv, 48, 64);
                    }
                }
            }
            write_camp_buf(st, 0, 0);
        }
        CAMP_STATE_BUF[108] = out.valid as u32;
        CAMP_STATE_BUF[109] = out.lines as u32;
        CAMP_STATE_BUF[110] = out.cleared_rows as u32;
        CAMP_STATE_BUF[111] = out.cleared_cols as u32;
        CAMP_STATE_BUF[112] = out.cleared_cells_mask as u32;
        CAMP_STATE_BUF[113] = (out.cleared_cells_mask >> 32) as u32;
        CAMP_STATE_BUF[114] = (out.all_clear as u32)
            | ((out.tray_completed as u32) << 8)
            | ((out.pot_claimed as u32) << 16)
            | ((out.earned_fourth_cast as u32) << 24);
        CAMP_STATE_BUF[115] = out.points_gained;
        CAMP_STATE_BUF[116] = out.boss_damage;
        CAMP_STATE_BUF[117] = (out.auto_cast_fired as u32) | ((out.outcome as u32) << 8);
        out.valid as u32
    }
}

#[inline]
fn lock_pot_on_state(st: &mut CampaignState, lane_mask: u8) {
    if st.build.gambit_lens && lane_mask != 0 {
        if (lane_mask & 1) != 0 {
            st.pot_row_claimed = true;
        }
        if (lane_mask & 2) != 0 {
            st.pot_col_claimed = true;
        }
        if st.pot_row_claimed && st.pot_col_claimed {
            st.contested_claimed = true;
        }
    } else {
        st.contested_claimed = true;
        st.pot_row_claimed = true;
        st.pot_col_claimed = true;
    }
}

/// Synchronize Contested Pot ownership into Rust BEFORE simulation runs (prevents duplicate 250-pt / 8-shard payouts across Worker & main!).
/// `flags`: bit 0 = target is Rival (1) vs Player (0); bits 8..9 = optional lane mask (1=row, 2=col, 3=both, 0=lock all for legacy callers).
#[no_mangle]
pub extern "C" fn bb_camp_lock_pot(tray_index: u32, flags: u32) -> u32 {
    let for_rival = (flags & 1) != 0;
    let lane_mask = ((flags >> 8) & 0x03) as u8;
    unsafe {
        if for_rival {
            if let Some(rv) = (*CAMP_RIVAL.0.get()).as_mut() {
                if rv.tray_index == tray_index as u16 {
                    lock_pot_on_state(rv, lane_mask);
                    write_camp_buf(rv, 48, 64);
                    return 1;
                }
            }
        } else if let Some(pl) = (*CAMP_PLAYER.0.get()).as_mut() {
            if pl.tray_index == tray_index as u16 {
                lock_pot_on_state(pl, lane_mask);
                write_camp_buf(pl, 0, 0);
                return 1;
            }
        }
        0
    }
}

/// Authoritative VS-AI Rival / Pit Boss / Mirror Dealer race verdict.
/// Requires clearing all Sealed Vault Relics (if any) AND outscoring Rival (or tying with higher pot/relics).
#[no_mangle]
pub extern "C" fn bb_camp_resolve_race(rival_score: u32) -> u32 {
    unsafe {
        let Some(pl) = (*CAMP_PLAYER.0.get()).as_mut() else { return OUTCOME_FAILED as u32; };
        let rv_ref = (*CAMP_RIVAL.0.get()).as_ref();
        let raw_rv_score = if rival_score != u32::MAX {
            rival_score
        } else {
            rv_ref.map(|r| r.score).unwrap_or(0)
        };
        let rv_pot_score = rv_ref.map(|r| r.pot_score).unwrap_or(0);
        let rv_score = raw_rv_score.saturating_add(pl.rival_bonus);
        let relics_ok = pl.relics == 0;
        let beat_rival = pl.score > rv_score
            || (pl.score == rv_score
                && pl.score > 0
                && (pl.pot_score > rv_pot_score
                    || (pl.pot_score == rv_pot_score && pl.pot_score >= 250)));
        let verdict = if relics_ok && beat_rival {
            if (pl.cfg.jackpot_target > 0 && pl.score >= pl.cfg.jackpot_target)
                || pl.score >= rv_score.saturating_add(400)
            {
                OUTCOME_JACKPOT
            } else {
                OUTCOME_PASSED
            }
        } else {
            OUTCOME_FAILED
        };
        pl.outcome = verdict;
        write_camp_buf(pl, 0, 0);
        verdict as u32
    }
}

/// Maty Sugar Rush Turbo: wall-clock tempo timeout input token (deterministic & gated by boss_param bit 0).
#[no_mangle]
pub extern "C" fn bb_camp_tempo_timeout() -> u32 {
    unsafe {
        let Some(pl) = (*CAMP_PLAYER.0.get()).as_mut() else { return 0; };
        let ok = pl.tempo_timeout();
        if ok {
            write_camp_buf(pl, 0, 0);
        }
        ok as u32
    }
}

/// Ferdi erratic AI profile (and dynamic profile for Friends bosses): returns `personality | beam<<8 | depth<<16`.
#[no_mangle]
pub extern "C" fn bb_camp_boss_ai_profile() -> u32 {
    unsafe {
        if let Some(rv) = (*CAMP_RIVAL.0.get()).as_ref() {
            return rv.boss_ai_profile();
        }
        if let Some(pl) = (*CAMP_PLAYER.0.get()).as_ref() {
            return pl.boss_ai_profile();
        }
        0
    }
}

/// Ferdi's Chaos Die Unique: 1/encounter guaranteed-fitting WILD_POOL replacement for `slot`.
#[no_mangle]
pub extern "C" fn bb_camp_chaos_reroll(slot: u32) -> u32 {
    unsafe {
        if slot >= 3 { return 0; }
        let Some(pl) = (*CAMP_PLAYER.0.get()).as_mut() else { return 0; };
        let ok = pl.chaos_reroll(slot as u8);
        if ok {
            write_camp_buf(pl, 0, 0);
        }
        ok as u32
    }
}

/// Mirror a Worker-computed Rival placement directly into main-thread CAMP_RIVAL so fallback never resets Rival state!
#[no_mangle]
pub extern "C" fn bb_camp_rival_apply(slot: u32, x: u32, y: u32) -> u32 {
    unsafe {
        CAMP_STATE_BUF[118] = 0;
        CAMP_STATE_BUF[119] = 0;
        if slot >= 3 || x >= 8 || y >= 8 { return 0; }
        let Some(rv) = (*CAMP_RIVAL.0.get()).as_mut() else { return 0; };
        let prev_tray = rv.tray_index;
        let prev_pot_row = rv.contested_row;
        let prev_pot_col = rv.contested_col;
        let out = rv.place(slot as u8, x as u8, y as u8);
        if !out.valid {
            write_camp_buf(rv, 48, 64);
            return 0;
        }
        let mut pot_lane_mask = 0u8;
        if out.pot_claimed {
            if prev_pot_row < 8 && (out.cleared_rows & (1 << prev_pot_row)) != 0 {
                pot_lane_mask |= 1;
            }
            if prev_pot_col < 8 && (out.cleared_cols & (1 << prev_pot_col)) != 0 {
                pot_lane_mask |= 2;
            }
            if let Some(pl) = (*CAMP_PLAYER.0.get()).as_mut() {
                if pl.tray_index == prev_tray {
                    lock_pot_on_state(pl, pot_lane_mask);
                    write_camp_buf(pl, 0, 0);
                }
            }
        }
        write_camp_buf(rv, 48, 64);
        CAMP_STATE_BUF[118] = out.points_gained;
        CAMP_STATE_BUF[119] = (out.lines as u32)
            | ((out.pot_claimed as u32) << 8)
            | ((pot_lane_mask as u32) << 16);
        1
    }
}

/// Step the Turn-Locked VS-AI Rival by 1 move using the Rust Beam Planner!
/// Returns packed move `(valid | slot<<8 | x<<16 | y<<24)` and updates Rival state in CAMP_STATE_BUF[48..96].
#[no_mangle]
pub extern "C" fn bb_camp_rival_step(personality: u32, beam_width: u32, depth: u32) -> u32 {
    unsafe {
        CAMP_STATE_BUF[118] = 0;
        CAMP_STATE_BUF[119] = 0;
        let Some(rv) = (*CAMP_RIVAL.0.get()).as_mut() else { return 0; };
        let prev_tray = rv.tray_index;
        let prev_pot_row = rv.contested_row;
        let prev_pot_col = rv.contested_col;
        let mv = plan_best_move(rv, personality as u8, beam_width as usize, depth as usize, None, 0);
        if !mv.valid {
            write_camp_buf(rv, 48, 64);
            return 0;
        }
        let out = rv.place(mv.slot, mv.x, mv.y);
        let mut pot_lane_mask = 0u8;
        if out.pot_claimed {
            if prev_pot_row < 8 && (out.cleared_rows & (1 << prev_pot_row)) != 0 {
                pot_lane_mask |= 1;
            }
            if prev_pot_col < 8 && (out.cleared_cols & (1 << prev_pot_col)) != 0 {
                pot_lane_mask |= 2;
            }
            if let Some(pl) = (*CAMP_PLAYER.0.get()).as_mut() {
                if pl.tray_index == prev_tray {
                    lock_pot_on_state(pl, pot_lane_mask);
                    write_camp_buf(pl, 0, 0);
                }
            }
        }
        write_camp_buf(rv, 48, 64);
        CAMP_STATE_BUF[118] = out.points_gained;
        CAMP_STATE_BUF[119] = (out.lines as u32)
            | ((out.pot_claimed as u32) << 8)
            | ((pot_lane_mask as u32) << 16);
        1u32 | ((mv.slot as u32) << 8) | ((mv.x as u32) << 16) | ((mv.y as u32) << 24)
    }
}

/// Plan a 3-step Coach Ghost sequence into CAMP_STATE_BUF[120..123] (and exact per-step piece/color in [128..131]).
/// If the player is already terminal (defeat), automatically rewinds to the saved tray-start snapshot
/// so Coach Ghost ALWAYS demonstrates the optimal 3-move rescue from the start of the fatal tray!
#[no_mangle]
pub extern "C" fn bb_camp_coach_plan() -> u32 {
    unsafe {
        CAMP_STATE_BUF[120] = 0;
        CAMP_STATE_BUF[121] = 0;
        CAMP_STATE_BUF[122] = 0;
        CAMP_STATE_BUF[123] = 0;
        CAMP_STATE_BUF[128] = 0;
        CAMP_STATE_BUF[129] = 0;
        CAMP_STATE_BUF[130] = 0;
        let Some(cur) = (*CAMP_PLAYER.0.get()).as_ref() else { return 0; };
        let use_start = cur.outcome != OUTCOME_PLAYING || cur.remaining_mask == 0;
        let mut src = if use_start {
            (*CAMP_TRAY_START.0.get()).unwrap_or(*cur)
        } else {
            *cur
        };
        src.outcome = OUTCOME_PLAYING;
        if use_start {
            // Expose tray-start board & tray in CAMP_STATE_BUF[0..48] so UI renders Coach Ghost on the exact tray-start board!
            write_camp_buf(&src, 0, 0);
            CAMP_STATE_BUF[123] = 1;
        }
        let steps = plan_coach_tray_with_pieces(&src);
        let mut count = 0u32;
        for i in 0..3 {
            let (m, pid, color) = steps[i];
            if m.valid {
                CAMP_STATE_BUF[120 + i] = 1u32 | ((m.slot as u32) << 8) | ((m.x as u32) << 16) | ((m.y as u32) << 24);
                CAMP_STATE_BUF[128 + i] = 1u32 | ((pid as u32) << 8) | ((color as u32) << 16);
                count += 1;
            }
        }
        count
    }
}
