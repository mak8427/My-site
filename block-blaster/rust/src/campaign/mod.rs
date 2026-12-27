pub mod planner;
pub mod state;
pub mod wasm_exports;

#[cfg(test)]
mod tests {
    use super::planner::*;
    use super::state::*;

    fn base_cfg(obj: u8) -> EncounterConfig {
        EncounterConfig {
            seed: 2026_1227,
            chapter: 1,
            objective_kind: obj,
            pass_target: 500,
            jackpot_target: 1000,
            max_placements: 30,
            initial_board: 0,
            initial_relics: 0,
            initial_hazard: 0,
            initial_armor: 0,
            wager_flags: 0,
            boss_kind: BOSS_NONE,
            boss_hp: 0,
            boss_param: 0,
            contested_pot_enabled: false,
        }
    }

    #[test]
    fn test_energy_economy_supplemental_cap_and_overflow_shards() {
        let mut build = BuildConfig::default();
        build.focus = 6; // start_energy = 5, max = 6
        build.bulky_energy = true;
        let mut cfg = base_cfg(OBJ_SCORE);
        cfg.pass_target = 100_000;
        cfg.jackpot_target = 200_000;
        let mut st = CampaignState::new(cfg, build);
        assert_eq!(st.energy, 5);
        assert_eq!(st.max_energy, 6);

        // Set up row 0 with 7 cells filled (cols 0..6) and 2 gilded cells.
        let mut b = 0u64;
        for x in 0..7 {
            b |= 1u64 << x;
        }
        st.board = b;
        st.gilded = (1u64 << 0) | (1u64 << 1);
        st.tray = [0, 0, 0]; // singletons
        st.remaining_mask = 0b111;

        // Clearing row 0 grants +1 baseline (5->6) +1 gilded supplemental (overflow -> +5 shards) +8 gilded shards!
        let out = st.place(0, 7, 0);
        assert!(out.valid);
        assert_eq!(out.lines, 1);
        assert_eq!(st.energy, 6);
        assert_eq!(st.supp_energy_gained, 1);
        assert!(st.overflow_shards >= 13, "expected overflow + gilded shards, got {}", st.overflow_shards);

        // Trigger 4 more supplemental gilded clears across new trays: supp_energy_gained MUST cap at 3!
        for _ in 0..4 {
            st.energy = 0;
            st.board = b;
            st.gilded = 1u64 << 0;
            st.tray = [0, 0, 0];
            st.remaining_mask = 0b111;
            st.tray_first_clear_done = true; // isolate supplemental energy
            let r = st.place(0, 7, 0);
            assert!(r.valid);
        }
        assert_eq!(st.supp_energy_gained, 3, "supplemental energy must strictly cap at +3 per encounter");
    }

    #[test]
    fn test_detonate_streak_neutral_and_never_fakes_natural_clear() {
        let mut build = BuildConfig::default();
        build.focus = 6; // 5 energy
        build.skill_a = SKILL_DETONATE;
        build.skill_a_sup = 0;
        let mut cfg = base_cfg(OBJ_LINES);
        cfg.pass_target = 10;
        cfg.jackpot_target = 20;
        let mut st = CampaignState::new(cfg, build);

        // Put a 2x2 block + gilded cell + a relic cell at (0,0)
        st.board = (1u64 << 0) | (1u64 << 1) | (1u64 << 8) | (1u64 << 9);
        st.relics = 1u64 << 0;
        st.gilded = 1u64 << 1;
        st.streak = 4;
        st.fuse = 2;

        let res = st.cast_skill(0, 0, 0);
        assert!(res.valid);
        // Relic at (0,0) must remain untouched; other 3 ordinary cells cleared!
        assert_eq!(st.board, 1u64 << 0);
        assert_eq!(st.relics, 1u64 << 0);
        // Streak & fuse untouched (streak-neutral), no lines/score/gilded energy granted!
        assert_eq!(st.streak, 4);
        assert_eq!(st.fuse, 2);
        assert_eq!(st.total_lines, 0);
        assert_eq!(st.supp_energy_gained, 0);
        assert_eq!(res.points_gained, 0);
        assert_eq!(st.casts_used, 1);
        assert!(st.cast_this_turn);
        // Cannot cast Detonate twice (1/enc + cast_this_turn)
        assert!(!st.can_cast_slot(0));
    }

    #[test]
    fn test_mortar_counts_as_natural_clear_and_chisel_respects_relics() {
        let mut build = BuildConfig::default();
        build.focus = 6;
        build.skill_a = SKILL_MORTAR;
        build.skill_b = SKILL_CHISEL;
        build.skill_b_sup = SUP_PRECISION;
        let mut cfg = base_cfg(OBJ_SCORE);
        cfg.pass_target = 5000;
        cfg.jackpot_target = 10000;
        let mut st = CampaignState::new(cfg, build);

        // Row 0 missing only (7,0), plus one anchor cell at (7,7) so it's not an All Clear
        st.board = 0x7F | (1u64 << 63);
        let m = st.cast_skill(0, 7, 0);
        assert!(m.valid);
        assert_eq!(m.lines, 1);
        assert_eq!(st.total_lines, 1);
        assert_eq!(st.streak, 1);
        assert!(m.points_gained > 0);

        // Next turn: Chisel + Precision removes target + 1 adjacent ordinary cell, skipping relic
        st.cast_this_turn = false;
        st.energy = 6;
        st.board = (1u64 << 10) | (1u64 << 11) | (1u64 << 18); // (2,1), (3,1), (2,2)
        st.relics = 1u64 << 11; // (3,1) is relic -> should skip and remove (2,2) instead!
        let c = st.cast_skill(1, 2, 1);
        assert!(c.valid);
        assert_eq!(st.board, 1u64 << 11, "relic must survive Chisel+Precision while ordinary neighbor is removed");
    }

    #[test]
    fn test_cast_on_cross_and_earned_fourth_cast() {
        let mut build = BuildConfig::default();
        build.focus = 6; // 5 energy
        build.skill_a = SKILL_MIDAS;
        build.skill_a_sup = SUP_CAST_ON_CROSS;
        let mut cfg = base_cfg(OBJ_SCORE);
        cfg.pass_target = 100_000;
        cfg.jackpot_target = 200_000;
        let mut st = CampaignState::new(cfg, build);

        // Set up 3-line cross clear (row 0, row 1 missing col 0; col 0 missing rows 0,1) + surviving cells at (5,5),(6,5)
        let mut b = 0u64;
        for x in 1..8 {
            b |= 1u64 << x;
            b |= 1u64 << (8 + x);
        }
        for y in 2..8 {
            b |= 1u64 << (y * 8);
        }
        b |= (1u64 << (5 * 8 + 5)) | (1u64 << (5 * 8 + 6));
        st.board = b;
        // Piece 2 is 1x2 vertical domino (height=2, width=1)
        st.tray = [2, 0, 0];
        st.remaining_mask = 0b111;

        let out = st.place(0, 0, 0);
        assert!(out.valid);
        assert_eq!(out.lines, 3);
        assert!(out.earned_fourth_cast, "natural 3+ clear must earn 4th cast");
        assert_eq!(st.max_casts, 4);
        assert!(out.auto_cast_fired, "Cast on Cross must auto-fire Midas Mark");
        assert_eq!(st.casts_used, 1);
        assert_eq!(st.gilded.count_ones(), 2, "surviving ordinary cells must be gilded");
    }

    #[test]
    fn test_rescue_aware_terminal_state_with_hold_and_redeal() {
        let mut build = BuildConfig::default();
        build.has_hold = true;
        build.has_redeal = false;
        build.skill_a = SKILL_NONE;
        let mut st = CampaignState::new(base_cfg(OBJ_SCORE), build);
        // Full board except (0,0) -> 3x3 square (id 36) cannot fit, but Hold hasn't been used yet!
        st.board = u64::MAX ^ 1u64;
        st.tray = [36, 36, 36];
        st.next_tray = [0, 0, 0];
        st.remaining_mask = 0b111;
        assert!(!st.any_remaining_fits());
        assert!(st.can_rescue_stuck_board(), "board must stay alive when Hold can rescue it");
        assert!(st.use_hold(0));
        assert!(st.any_remaining_fits(), "holding swaps in singleton 0 from next_tray");
    }

    #[test]
    fn test_roulette_queen_hot_quadrant_and_contested_pot() {
        let mut cfg = base_cfg(OBJ_BOSS_HP);
        cfg.boss_kind = BOSS_ROULETTE_QUEEN;
        cfg.boss_hp = 5000;
        cfg.contested_pot_enabled = true;
        let mut st = CampaignState::new(cfg, BuildConfig::default());
        assert!(st.hot_quadrant < 4);
        assert!(st.contested_row < 8);

        // Clear the contested row inside the hot quadrant
        let r = st.contested_row;
        st.hot_quadrant = if r < 4 { 0 } else { 2 };
        let mut b = 0u64;
        for x in 1..8 {
            b |= 1u64 << (r * 8 + x);
        }
        // Keep one anchor cell outside row r so this tests single-line damage without All Clear
        let anchor_y = if r == 7 { 0 } else { 7 };
        b |= 1u64 << (anchor_y * 8 + 7);
        st.board = b;
        st.tray = [0, 0, 0];
        st.remaining_mask = 0b111;

        let out = st.place(0, 0, r);
        assert!(out.valid);
        assert!(out.pot_claimed, "clearing contested row must claim Contested Pot");
        assert_eq!(st.pot_score, 250);
        // Base 1-line clear at 1.00x = 100; Hot Quadrant doubles Boss damage to 200!
        assert_eq!(out.boss_damage, 200);
        assert_eq!(st.boss_hp, 4800);
    }

    #[test]
    fn test_beam_planner_and_coach_ghost_deterministic_and_valid() {
        let enc = generate_procedural_encounter(4242, 1, OBJ_SCORE, 0);
        let st = CampaignState::new(enc, BuildConfig::default());

        let mv = plan_best_move(&st, AI_GREEDY, 12, 3, None, 0);
        assert!(mv.valid);
        let mut sim = st;
        let out = sim.place(mv.slot, mv.x, mv.y);
        assert!(out.valid, "planned move must always be legal");

        let coach = plan_coach_tray(&st);
        let mut csim = st;
        let mut steps_played = 0;
        for step in coach {
            if !step.valid { break; }
            let r = csim.place(step.slot, step.x, step.y);
            assert!(r.valid, "coach ghost step must always be legal");
            steps_played += 1;
        }
        assert_eq!(steps_played, 3, "coach ghost should plan all 3 moves of opening tray");
    }

    #[test]
    fn test_mirror_dealer_shift_and_softlock_guard() {
        let mut build = BuildConfig::default();
        build.architect_glove = true;
        build.skill_a = SKILL_PIVOT;
        build.focus = 0; // start energy 2
        let mut cfg = base_cfg(OBJ_RIVAL_RACE);
        cfg.boss_kind = BOSS_MIRROR_DEALER;
        cfg.contested_pot_enabled = true;
        let st = CampaignState::new(cfg, build);
        assert_eq!(st.boss_shift_mod, WAGER_ALT_CURRENT);
        // Architect's Glove discounts first cast from 2 -> 1
        assert_eq!(st.skill_cost(SKILL_PIVOT, 0), 1);

        // Softlock guard: if board is full except (0,0) and Hold swaps in another unplaceable 3x3 with no skills,
        // outcome must immediately resolve to FAILED instead of softlocking!
        let mut b2 = BuildConfig::default();
        b2.has_hold = true;
        b2.skill_a = SKILL_NONE;
        let mut st2 = CampaignState::new(base_cfg(OBJ_SCORE), b2);
        st2.board = u64::MAX ^ 1u64;
        st2.tray = [36, 36, 36];
        st2.next_tray = [36, 36, 36];
        st2.remaining_mask = 0b111;
        assert!(st2.use_hold(0));
        assert_eq!(st2.outcome, OUTCOME_FAILED, "exhausting last rescue without a legal fit must resolve outcome");
    }

    #[test]
    fn test_astra_audit_regressions() {
        // 1. Relic-only board with Chisel/Detonate affordable must NOT claim rescue (prevents softlock)
        let mut b_rel = BuildConfig::default();
        b_rel.focus = 6;
        b_rel.has_hold = false;
        b_rel.skill_a = SKILL_CHISEL;
        b_rel.skill_b = SKILL_DETONATE;
        let mut st_rel = CampaignState::new(base_cfg(OBJ_SCORE), b_rel);
        st_rel.board = u64::MAX ^ 1u64;
        st_rel.relics = st_rel.board; // every occupied cell is a protected relic!
        st_rel.tray = [36, 36, 36];
        st_rel.remaining_mask = 0b111;
        assert!(!st_rel.can_rescue_stuck_board(), "relic-only board has no legal Chisel/Detonate target");

        // 2. Cast on Cross + Economy must count as the 1/enc use
        let mut b_coc = BuildConfig::default();
        b_coc.focus = 6;
        b_coc.skill_a = SKILL_MIDAS;
        b_coc.skill_a_sup = SUP_CAST_ON_CROSS | SUP_ECONOMY;
        let mut cfg_coc = base_cfg(OBJ_SCORE);
        cfg_coc.pass_target = 100_000;
        cfg_coc.jackpot_target = 200_000;
        let mut st_coc = CampaignState::new(cfg_coc, b_coc);
        let mut b = 0u64;
        for x in 1..8 { b |= 1u64 << x; }
        for y in 1..8 { b |= 1u64 << (y * 8); }
        b |= 1u64 << (5 * 8 + 5);
        st_coc.board = b;
        st_coc.tray = [0, 0, 0];
        st_coc.remaining_mask = 0b111;
        let out = st_coc.place(0, 0, 0);
        assert!(out.auto_cast_fired);
        assert_eq!(st_coc.skill_a_uses, 1);
        st_coc.cast_this_turn = false;
        assert!(!st_coc.can_cast_slot(0), "Economy 1/enc must prevent manual recast after Cast on Cross");

        // 3. Edge Bonus must NOT trigger on interior row 3, MUST trigger on edge row 0
        let mut b_edge = BuildConfig::default();
        b_edge.edge_bonus = true;
        let mut cfg_edge = base_cfg(OBJ_BOSS_HP);
        cfg_edge.boss_hp = 5000;
        let mut st_edge = CampaignState::new(cfg_edge, b_edge);
        let mut interior = 0u64;
        for x in 1..8 { interior |= 1u64 << (3 * 8 + x); }
        interior |= 1u64 << (6 * 8 + 6); // anchor to avoid All Clear
        st_edge.board = interior;
        st_edge.tray = [0, 0, 0];
        st_edge.remaining_mask = 0b111;
        let r_int = st_edge.place(0, 0, 3);
        assert_eq!(r_int.boss_damage, 100, "interior row 3 must NOT get +25% edge bonus");

        let mut edge = 0u64;
        for x in 1..8 { edge |= 1u64 << x; }
        edge |= 1u64 << (6 * 8 + 6);
        st_edge.board = edge;
        st_edge.streak = 0;
        st_edge.tray = [0, 0, 0];
        st_edge.remaining_mask = 0b111;
        let r_ed = st_edge.place(0, 0, 0);
        assert_eq!(r_ed.boss_damage, 125, "edge row 0 MUST get +25% edge bonus");

        // 4. Echo + Architect's Glove refunds exact paid cost (2, not 3)
        let mut b_echo = BuildConfig::default();
        b_echo.focus = 6; // 5 energy
        b_echo.architect_glove = true;
        b_echo.skill_a = SKILL_MORTAR;
        b_echo.skill_a_sup = SUP_ECHO;
        let mut cfg_echo = base_cfg(OBJ_SCORE);
        cfg_echo.pass_target = 100_000;
        cfg_echo.jackpot_target = 200_000;
        let mut st_echo = CampaignState::new(cfg_echo, b_echo);
        st_echo.energy = 3;
        st_echo.tray_first_clear_done = true; // isolate Echo refund
        // Row 0 and Col 0 both missing (0,0) -> Mortar at (0,0) clears 2 lines!
        let mut eb = 1u64 << (5 * 8 + 5);
        for x in 1..8 { eb |= 1u64 << x; }
        for y in 1..8 { eb |= 1u64 << (y * 8); }
        st_echo.board = eb;
        let me = st_echo.cast_skill(0, 0, 0);
        assert!(me.valid);
        assert_eq!(me.lines, 2);
        // Paid 2 (3 - 1 glove), refunded 2 -> energy back to 3 (never 4!)
        assert_eq!(st_echo.energy, 3, "Echo must refund actual paid cost (2), not undiscounted base (3)");

        // 5. Rival race exhaustion must end in OUTCOME_RACE_DONE (never auto-PASSED!)
        let mut cfg_race = base_cfg(OBJ_RIVAL_RACE);
        cfg_race.max_placements = 1;
        let mut st_race = CampaignState::new(cfg_race, BuildConfig::default());
        st_race.tray = [0, 0, 0];
        st_race.remaining_mask = 0b111;
        let rr = st_race.place(0, 0, 0);
        assert!(rr.valid);
        assert_eq!(st_race.outcome, OUTCOME_RACE_DONE, "Rival race must wait for race resolution, not auto-pass");
    }

    fn friend_cfg(boss_kind: u8, seed: u32) -> EncounterConfig {
        let is_hp = matches!(boss_kind, BOSS_ARI | BOSS_DADA | BOSS_ICO);
        let (obj, hp, moves, init_board, init_hazard, init_armor, param) = match boss_kind {
            BOSS_ISA => (OBJ_RIVAL_RACE, 0, 30, (1u64 << 18) | (1u64 << 45), 0, 0, 0),
            BOSS_CAWA => (OBJ_RIVAL_RACE, 0, 30, (1u64 << 9) | (1u64 << 14) | (1u64 << 27) | (1u64 << 28) | (1u64 << 35) | (1u64 << 36), 0, 0, 0),
            BOSS_ARI => (OBJ_BOSS_HP, 3400, 36, (1u64 << 18) | (1u64 << 45), (1u64 << 18) | (1u64 << 45), 0, 0),
            BOSS_DADA => (OBJ_BOSS_HP, 6000, 42, (1u64 << 9) | (1u64 << 14) | (1u64 << 52) | (1u64 << 27) | (1u64 << 28) | (1u64 << 35) | (1u64 << 36), (1u64 << 9) | (1u64 << 14) | (1u64 << 52), 0, 0),
            BOSS_STEFANO => (OBJ_RIVAL_RACE, 0, 30, (1u64 << 26) | (1u64 << 29) | (1u64 << 48) | (1u64 << 55), 0, 0, 0),
            BOSS_ICO => (OBJ_BOSS_HP, 3600, 36, (1u64 << 24) | (1u64 << 31) | (0x3Cu64 << 56), (1u64 << 24) | (1u64 << 31), (1u64 << 24) | (1u64 << 31), 0),
            BOSS_FERDI => (OBJ_RIVAL_RACE, 0, 30, (1u64 << 0) | (1u64 << 7) | (1u64 << 56) | (1u64 << 63), 0, 0, 0),
            BOSS_MATY => (OBJ_RIVAL_RACE, 0, 27, (0xDBu64 << 48) | (0xDBu64 << 56), 0, 0, 1),
            _ => (OBJ_SCORE, 0, 30, 0, 0, 0, 0),
        };
        let relics = if boss_kind == BOSS_ISA { (1u64 << 18) | (1u64 << 45) } else { 0 };
        EncounterConfig {
            seed,
            chapter: 3,
            objective_kind: obj,
            pass_target: 2000,
            jackpot_target: if is_hp { 26 } else { 3600 },
            max_placements: moves,
            initial_board: init_board,
            initial_relics: relics,
            initial_hazard: init_hazard,
            initial_armor: init_armor,
            wager_flags: 0,
            boss_kind,
            boss_hp: hp,
            boss_param: param,
            contested_pot_enabled: !is_hp,
        }
    }

    fn pick_random_legal_move(st: &CampaignState, rng: &mut crate::rng::Rng) -> Option<(u8, u8, u8)> {
        let mut moves = [(0u8, 0u8, 0u8); 192];
        let mut n = 0usize;
        for slot in 0..3u8 {
            if (st.remaining_mask & (1 << slot)) == 0 { continue; }
            let pid = st.tray[slot as usize];
            let p = &crate::pieces::PIECES[pid as usize];
            for y in 0..=(8 - p.height) {
                for x in 0..=(8 - p.width) {
                    if crate::board::simulate_placement(st.board, pid, x, y).is_some() {
                        if n < moves.len() {
                            moves[n] = (slot, x, y);
                            n += 1;
                        }
                    }
                }
            }
        }
        if n == 0 { None } else { Some(moves[rng.next_range(n as u32) as usize]) }
    }

    #[test]
    fn test_friends_bosses_determinism_200_seeds() {
        let bosses = [
            BOSS_ISA, BOSS_CAWA, BOSS_ARI, BOSS_DADA,
            BOSS_STEFANO, BOSS_ICO, BOSS_FERDI, BOSS_MATY,
        ];
        let build = BuildConfig::default();
        for &boss in &bosses {
            for s in 0..200u32 {
                let seed = 0x4F00_0001u32.wrapping_add(s * 7919).wrapping_add((boss as u32) << 20);
                let cfg = friend_cfg(boss, seed);
                let mut st1 = CampaignState::new(cfg, build);
                let mut st2 = CampaignState::new(cfg, build);
                let mut rng = crate::rng::Rng::new(seed ^ 0xDE7E_2026);
                for step in 0..24 {
                    if st1.outcome != OUTCOME_PLAYING { break; }
                    if boss == BOSS_MATY && step % 5 == 2 {
                        assert_eq!(st1.tempo_timeout(), st2.tempo_timeout());
                        assert_eq!(st1, st2);
                    }
                    let Some((slot, x, y)) = pick_random_legal_move(&st1, &mut rng) else { break; };
                    let r1 = st1.place(slot, x, y);
                    let r2 = st2.place(slot, x, y);
                    assert_eq!(r1.valid, r2.valid);
                    assert_eq!(r1.points_gained, r2.points_gained);
                    assert_eq!(r1.boss_damage, r2.boss_damage);
                    assert_eq!(st1, st2, "Determinism mismatch for boss {} seed {}", boss, seed);
                }
            }
        }
    }

    #[test]
    fn test_friends_bosses_fairness_2000_playthroughs() {
        let bosses = [
            BOSS_ISA, BOSS_CAWA, BOSS_ARI, BOSS_DADA,
            BOSS_STEFANO, BOSS_ICO, BOSS_FERDI, BOSS_MATY,
        ];
        let build = BuildConfig { has_hold: false, skill_a: SKILL_NONE, ..BuildConfig::default() };
        for &boss in &bosses {
            for run in 0..250u32 {
                let seed = 0xFA12_0001u32.wrapping_add(run * 104729).wrapping_add((boss as u32) << 16);
                let cfg = friend_cfg(boss, seed);
                let mut st = CampaignState::new(cfg, build);
                let mut rng = crate::rng::Rng::new(seed ^ 0x5AFE_CAFE);
                while st.outcome == OUTCOME_PLAYING {
                    let Some((slot, x, y)) = pick_random_legal_move(&st, &mut rng) else { break; };
                    // Compute pure post-placement board & expected next tray BEFORE boss 7a/7b mutations
                    let pid = st.tray[slot as usize];
                    let sim = crate::board::simulate_placement(st.board, pid, x, y).unwrap();
                    let survivors = sim.cleared_cells_mask & st.armor;
                    let pre_boss_board = sim.post_board | survivors;
                    let next_rem = st.remaining_mask & !(1 << slot);
                    let pre_tray = if next_rem == 0 { st.next_tray } else { st.tray };
                    let pre_mask = if next_rem == 0 { 0b111u8 } else { next_rem };
                    let mut pre_fit = false;
                    for s in 0..3 {
                        if (pre_mask & (1 << s)) != 0 && crate::board::piece_fits_anywhere(pre_boss_board, pre_tray[s]) {
                            pre_fit = true;
                            break;
                        }
                    }

                    let out = st.place(slot, x, y);
                    assert!(out.valid);

                    // Invariants: hazard ⊆ board, hazard ∩ relics = 0, armor ⊆ hazard
                    assert_eq!(st.hazard & !st.board, 0, "hazard outside board for boss {}", boss);
                    assert_eq!(st.hazard & st.relics, 0, "hazard overlaps relics for boss {}", boss);
                    assert_eq!(st.armor & !st.hazard, 0, "armor outside hazard for boss {}", boss);

                    // No phantom completed rows or cols left on board after any injection or shift!
                    for i in 0..8 {
                        assert_ne!(st.board & crate::board::ROW_MASKS[i], crate::board::ROW_MASKS[i], "phantom full row {} on boss {}", i, boss);
                        assert_ne!(st.board & crate::board::COL_MASKS[i], crate::board::COL_MASKS[i], "phantom full col {} on boss {}", i, boss);
                    }

                    // Never steal the last move: if tray fit before boss mutation, it MUST fit after!
                    if pre_fit && st.outcome == OUTCOME_PLAYING {
                        assert!(
                            st.any_remaining_fits(),
                            "Fairness violation: boss {} turned playable tray unplayable (seed {}, placements {})",
                            boss, seed, st.placements
                        );
                    }
                }
            }
        }
    }

    #[test]
    fn test_friends_isolation_legacy_bosses_unchanged() {
        for boss in [BOSS_NONE, BOSS_PIT_BOSS, BOSS_ROULETTE_QUEEN, BOSS_MIRROR_DEALER] {
            let mut cfg = base_cfg(if boss == BOSS_ROULETTE_QUEEN { OBJ_BOSS_HP } else { OBJ_SCORE });
            cfg.boss_kind = boss;
            cfg.boss_hp = if boss == BOSS_ROULETTE_QUEEN { 3000 } else { 0 };
            let mut st = CampaignState::new(cfg, BuildConfig::default());
            assert_eq!(st.hazard, 0);
            assert_eq!(st.armor, 0);
            assert_eq!(st.marks, 0);
            assert_eq!(st.gm_events, 0);
            assert_eq!(st.rival_bonus, 0);
            assert_eq!(st.dmg_mult_pct, 100);
            assert_eq!(st.lane_a, LANE_NONE);
            assert_eq!(st.lane_b, LANE_NONE);

            let mv = plan_best_move(&st, AI_GREEDY, 8, 2, None, 0);
            assert!(mv.valid);
            let r = st.place(mv.slot, mv.x, mv.y);
            assert!(r.valid);
            assert_eq!(st.hazard, 0);
            assert_eq!(st.armor, 0);
            assert_eq!(st.marks, 0);
            assert_eq!(st.gm_events, 0);
            assert_eq!(st.rival_bonus, 0);
        }
    }

    #[test]
    fn test_friends_planner_valid_moves_all_8_bosses() {
        let bosses = [
            BOSS_ISA, BOSS_CAWA, BOSS_ARI, BOSS_DADA,
            BOSS_STEFANO, BOSS_ICO, BOSS_FERDI, BOSS_MATY,
        ];
        for &boss in &bosses {
            let cfg = friend_cfg(boss, 0xCAFE_0000 + boss as u32);
            let mut st = CampaignState::new(cfg, BuildConfig::default());
            let personality = match boss {
                BOSS_CAWA => AI_GAMBIT,
                BOSS_FERDI => (st.boss_ai_profile() & 0xff) as u8,
                BOSS_STEFANO | BOSS_MATY => AI_COMBO,
                _ => AI_GREEDY,
            };
            for _ in 0..3 {
                if st.outcome != OUTCOME_PLAYING { break; }
                let mv = plan_best_move(&st, personality, 32, 3, None, 0);
                assert!(mv.valid, "Planner must find valid move on boss {}", boss);
                let out = st.place(mv.slot, mv.x, mv.y);
                assert!(out.valid, "Planner move must execute legally on boss {}", boss);
            }
        }
    }

    #[test]
    fn test_friends_boss_mechanics_and_uniques() {
        // 1. Isa: Caught Red-Handed (+150 Counter-Pot + cooldown) + Sleight Glove Pivot mode 3
        let mut build_isa = BuildConfig::default();
        build_isa.sleight_glove = true;
        build_isa.skill_a = SKILL_PIVOT;
        build_isa.focus = 6;
        let mut st_isa = CampaignState::new(friend_cfg(BOSS_ISA, 101), build_isa);
        let orig_next0 = st_isa.next_tray[0];
        let pivot_swap = st_isa.cast_skill(0, 0, 3);
        assert!(pivot_swap.valid);
        assert_eq!(st_isa.tray[0], orig_next0, "Sleight Glove Pivot mode 3 must swap with next_tray[0]");
        // Place 1 (odd) -> Isa telegraphs; Place 2 clears a line -> Caught Red-Handed!
        st_isa.board = 0x7Fu64; // row 0 missing (7,0)
        st_isa.tray = [0, 0, 0];
        st_isa.remaining_mask = 0b111;
        let p1 = st_isa.place(0, 0, 5); // non-clear odd placement -> telegraph
        assert!(p1.valid);
        assert_ne!(st_isa.gm_pending, 0);
        let p2 = st_isa.place(1, 7, 0); // clears row 0 -> CAUGHT RED-HANDED!
        assert!(p2.valid);
        assert_ne!(st_isa.gm_events & EV_COUNTER, 0);
        assert_eq!(st_isa.gm_pending, 0);
        assert_eq!(st_isa.gm_count, 2);
        assert!(st_isa.pot_score >= 150);

        // 2. Ari: Rivet Laser chain + Capacitor Overclock
        let mut st_ari = CampaignState::new(friend_cfg(BOSS_ARI, 202), BuildConfig::default());
        // Row 0 missing (0,0), Relay at (3,0), Chained Relay at (3,5), extra cell at (7,5)
        st_ari.board = 0xFEu64 | (1u64 << (5 * 8 + 3)) | (1u64 << (5 * 8 + 7));
        st_ari.hazard = (1u64 << 3) | (1u64 << (5 * 8 + 3));
        st_ari.armor = 0;
        st_ari.tray = [0, 0, 0];
        st_ari.remaining_mask = 0b111;
        let ar = st_ari.place(0, 0, 0);
        assert!(ar.valid);
        assert_ne!(st_ari.gm_events & EV_CHAIN, 0);
        assert_eq!(st_ari.gm_gauge, 2, "2 Relays fired -> Capacitor = 2");
        assert_eq!(st_ari.board & (1u64 << (5 * 8 + 7)), 0, "Chained horizontal laser must remove (7,5)");

        // 3. Dada: Phase 1 Aegis, Phase Clamp at 3000, ARISE Phase 2, and Phase 2 outcome gate
        let mut st_dada = CampaignState::new(friend_cfg(BOSS_DADA, 303), BuildConfig::default());
        assert_eq!(st_dada.gm_phase, 1);
        assert_eq!(st_dada.gm_arg, 1, "First Dada directive must always be LANE");
        st_dada.boss_hp = 3050;
        st_dada.board = 0x7Fu64 | (1u64 << 63);
        st_dada.hazard = 0; // Aegis broken
        st_dada.tray = [0, 0, 0];
        st_dada.remaining_mask = 0b111;
        let dr = st_dada.place(0, 7, 0); // Deals 100+ dmg -> clamped to 3000 -> ARISE!
        assert!(dr.valid);
        assert_eq!(st_dada.boss_hp, 3000, "Phase 1 must clamp at 3000 HP");
        assert_eq!(st_dada.gm_phase, 2, "Must transition to Phase 2 ARISE");
        assert_ne!(st_dada.gm_events & EV_PHASE, 0);
        assert!(st_dada.hot_quadrant < 4, "Phase 2 must activate Monarch's Weak Point");
        assert_eq!(st_dada.outcome, OUTCOME_PLAYING);

        // 4. Ico: Armor crack + Guard Break 150% + Stun
        let mut st_ico = CampaignState::new(friend_cfg(BOSS_ICO, 404), BuildConfig::default());
        st_ico.gm_gauge = 6;
        st_ico.gm_pending = 1;
        st_ico.lane_a = 0;
        st_ico.lane_b = 1;
        st_ico.marks = crate::board::ROW_MASKS[0] | crate::board::ROW_MASKS[1];
        // Set up cross-clear at (0,0) with an armored cell at (5,0)
        let mut ib = 0u64;
        for x in 1..8 { ib |= 1u64 << x; }
        for y in 1..8 { ib |= 1u64 << (y * 8); }
        st_ico.board = ib;
        st_ico.hazard = 1u64 << 5;
        st_ico.armor = 1u64 << 5;
        st_ico.tray = [0, 0, 0];
        st_ico.remaining_mask = 0b111;
        let ir = st_ico.place(0, 0, 0);
        assert!(ir.valid);
        assert_ne!(st_ico.gm_events & EV_CRACK, 0, "Armored cell must crack on first clear");
        assert_ne!(st_ico.board & (1u64 << 5), 0, "Cracked armored cell survives once");
        assert_eq!(st_ico.armor & (1u64 << 5), 0, "Cracked armored cell loses armor");
        assert_ne!(st_ico.gm_events & EV_COUNTER, 0, "Cross-clear must GUARD BREAK Ico");
        assert_eq!(st_ico.gm_count, 2, "Guard Break stuns Ico for 2 placements");
        assert_eq!(st_ico.dmg_mult_pct, 150);
        assert_eq!(st_ico.dmg_mult_left, 2, "150% applies to interrupting clear + 2 more");
        // Base 2-line clear = 25*4*4 = 400 -> 150% = 600!
        assert_eq!(ir.boss_damage, 600);

        // 5. Stefano: Symmetric player & rival Starr Drops
        let scfg = friend_cfg(BOSS_STEFANO, 505);
        let sp = CampaignState::new_with_side(scfg, BuildConfig::default(), SIDE_PLAYER);
        let sr = CampaignState::new_with_side(scfg, BuildConfig::default(), SIDE_RIVAL);
        assert_eq!(sp.gm_pending, sr.gm_pending);
        assert_eq!(sp.gm_pending, 1, "Tray 0 seals RARE drop on both sides");

        // 6. Ferdi: AI profile + Chaos Die Unique
        let mut fbuild = BuildConfig::default();
        fbuild.chaos_die = true;
        let mut st_ferdi = CampaignState::new(friend_cfg(BOSS_FERDI, 606), fbuild);
        assert_ne!(st_ferdi.boss_ai_profile(), 0);
        st_ferdi.board = u64::MAX ^ 1u64; // Only (0,0) empty
        st_ferdi.tray = [36, 36, 36];
        assert!(st_ferdi.can_rescue_stuck_board(), "Chaos Die must rescue stuck board");
        assert!(st_ferdi.chaos_reroll(0));
        assert_eq!(st_ferdi.tray[0], 0, "Chaos Die must pick fitting 1x1 dot from WILD_POOL");
        assert!(!st_ferdi.chaos_reroll(1), "Chaos Die is 1/enc");

        // 7. Maty: Tempo timeout gating + Sugar Rush + Combo Freeze
        let mut st_maty = CampaignState::new(friend_cfg(BOSS_MATY, 707), BuildConfig::default());
        assert!(st_maty.tempo_timeout());
        assert_eq!(st_maty.gm_gauge, 1);
        assert!(st_maty.tempo_timeout());
        assert!(st_maty.tempo_timeout());
        assert!(st_maty.tempo_timeout()); // Hits 4 -> SUGAR RUSH (+120 rival_bonus)
        assert_eq!(st_maty.gm_gauge, 0);
        assert_eq!(st_maty.rival_bonus, 120);
        assert_ne!(st_maty.gm_events & EV_RUSH, 0);
        // Disable wall-clock bit 0 -> tempo_timeout must be rejected!
        let mut mcfg_off = friend_cfg(BOSS_MATY, 707);
        mcfg_off.boss_param = 0;
        let mut st_maty_off = CampaignState::new(mcfg_off, BuildConfig::default());
        assert!(!st_maty_off.tempo_timeout());
    }

    #[test]
    fn test_dada_phase2_no_postmortem_resurrection_and_heal_event_arg() {
        // 1. Killing Dada in Phase 2 on tray-end with an uncompleted Directive MUST NOT resurrect Dada!
        let mut st = CampaignState::new(friend_cfg(BOSS_DADA, 9001), BuildConfig::default());
        st.gm_phase = 2;
        st.boss_hp = 80;
        st.hot_quadrant = 255;
        st.gm_arg = 3; // CROSS-CLEAR directive (will NOT be satisfied by a single-line clear)
        st.gm_deadline = st.tray_index as u8;
        st.marks = 0x0000_0000_0007_0707; // 3x3 Penalty Zone
        st.hazard = 1u64 << 63; // 1 Shadow Soldier alive
        st.armor = 0;
        st.board = 0x7Fu64 | (1u64 << 63); // Row 0 missing (7,0)
        st.tray = [0, 0, 0];
        st.remaining_mask = 0b001; // Last piece of tray -> tray_completed = true!

        let out = st.place(0, 7, 0);
        assert!(out.valid);
        assert_eq!(st.boss_hp, 0, "Dead Dada must NEVER be resurrected by Directive fail or Shadow heal");
        assert!(
            st.outcome == OUTCOME_PASSED || st.outcome == OUTCOME_JACKPOT,
            "Killing blow on Dada Phase 2 must immediately win, got outcome {}",
            st.outcome
        );
        assert_eq!(st.gm_events & EV_FAIL, 0, "Dead Dada must not fire Penalty Zone fail");
        assert_eq!(st.armor, 0, "Dead Dada must not inject Penalty Zone armored blocks");

        // 2. Alive Dada Phase 2: Shadow heal event_arg must NOT be overwritten by next directive telegraph!
        let mut st2 = CampaignState::new(friend_cfg(BOSS_DADA, 9002), BuildConfig::default());
        st2.gm_phase = 2;
        st2.boss_hp = 2000;
        st2.gm_arg = 0; // No failing directive
        st2.gm_count = 1; // Ensure next directive isn't accidentally equal to 1
        st2.hazard = 1u64 << 63; // Exactly 1 Shadow Soldier -> heals +40 HP
        st2.armor = 0;
        st2.board = 1u64 << 63;
        st2.tray = [0, 0, 0];
        st2.remaining_mask = 0b001; // Last piece of tray -> tray completes!
        let out2 = st2.place(0, 0, 0);
        assert!(out2.valid);
        assert_eq!(st2.boss_hp, 2040, "1 Shadow Soldier must heal +40 HP");
        assert_ne!(st2.gm_events & EV_ACTION, 0, "Shadow heal must emit EV_ACTION");
        assert_ne!(st2.gm_events & EV_TELEGRAPH, 0, "New Phase 2 directive must emit EV_TELEGRAPH");
        assert_ne!(st2.gm_arg, 0, "New Phase 2 directive kind must be stored in gm_arg");
        assert_eq!(
            st2.gm_event_arg, 1,
            "gm_event_arg must preserve exact shadow count (1) for UI heal display, not directive kind {}",
            st2.gm_arg
        );
    }

    #[test]
    fn test_ico_dead_no_strike_mortar_guard_break_stun_and_parry_flag_clear() {
        // 1. Killing Ico while Strike is charged (gm_pending == 1) must NOT unleash Colossal Strike post-mortem!
        let mut st = CampaignState::new(friend_cfg(BOSS_ICO, 9101), BuildConfig::default());
        st.boss_hp = 80;
        st.gm_gauge = 6;
        st.gm_pending = 1;
        st.lane_a = 6;
        st.lane_b = 7;
        st.marks = crate::board::ROW_MASKS[6] | crate::board::ROW_MASKS[7];
        st.board = 0x7Fu64 | (1u64 << 40); // Row 0 (outside Strike zone 6..7) missing (7,0)
        st.hazard = 0;
        st.armor = 0;
        st.tray = [0, 0, 0];
        st.remaining_mask = 0b111;
        let orig_max = st.cfg.max_placements;

        let out = st.place(0, 7, 0);
        assert!(out.valid);
        assert_eq!(st.boss_hp, 0);
        assert!(st.outcome == OUTCOME_PASSED || st.outcome == OUTCOME_JACKPOT);
        assert_eq!(st.gm_events & EV_STRIKE, 0, "Dead Ico must not fire Colossal Strike");
        assert_eq!(st.armor, 0, "Dead Ico must not inject armored Titan Blocks");
        assert_eq!(st.cfg.max_placements, orig_max, "Dead Ico must not burn moves");

        // 2. Mortar Guard Break must stun for exactly 2 natural placements (NOT 3!)
        let mut build = BuildConfig::default();
        build.focus = 6;
        build.skill_a = SKILL_MORTAR;
        let mut st2 = CampaignState::new(friend_cfg(BOSS_ICO, 9102), build);
        st2.gm_gauge = 6;
        st2.gm_pending = 1;
        st2.lane_a = 0;
        st2.lane_b = 1;
        st2.marks = crate::board::ROW_MASKS[0] | crate::board::ROW_MASKS[1];
        // Cross-clear at (0,0) via Mortar!
        let mut ib = 1u64 << 63;
        for x in 1..8 { ib |= 1u64 << x; }
        for y in 1..8 { ib |= 1u64 << (y * 8); }
        st2.board = ib;
        st2.hazard = 0;
        st2.armor = 0;
        st2.tray = [0, 0, 0];
        st2.remaining_mask = 0b111;

        let m = st2.cast_skill(0, 0, 0);
        assert!(m.valid);
        assert_ne!(st2.gm_events & EV_COUNTER, 0, "Mortar cross-clear must Guard Break Ico");
        assert_eq!(st2.gm_count, 2);
        // Placement 1 (non-clear): stun 2 -> 1, gauge stays 0
        assert!(st2.place(0, 2, 2).valid);
        assert_eq!(st2.gm_count, 1);
        assert_eq!(st2.gm_gauge, 0);
        // Placement 2 (non-clear): stun 1 -> 0, gauge stays 0
        assert!(st2.place(1, 3, 2).valid);
        assert_eq!(st2.gm_count, 0);
        assert_eq!(st2.gm_gauge, 0);
        // Placement 3 (non-clear): stun expired -> gauge MUST increment to 1!
        assert!(st2.place(2, 4, 2).valid);
        assert_eq!(st2.gm_gauge, 1, "Mortar Guard Break must stun for exactly 2 placements, not 3");

        // 3. Mortar Parry followed by Guard Break must clear ICO_FLAG_PARRIED so next Strike isn't free-parried!
        let mut st3 = CampaignState::new(friend_cfg(BOSS_ICO, 9103), build);
        st3.gm_gauge = 6;
        st3.gm_pending = 1;
        st3.lane_a = 0;
        st3.lane_b = 1;
        st3.marks = crate::board::ROW_MASKS[0] | crate::board::ROW_MASKS[1];
        // Row 0 missing (7,0) for 1-line Mortar Parry; plus rows 3 & 4 missing (0,3),(0,4) for 2-line Guard Break!
        let mut b3 = 0x7Fu64 | (0xFEu64 << 24) | (0xFEu64 << 32);
        b3 |= 1u64 << 63;
        st3.board = b3;
        st3.hazard = 0;
        st3.armor = 0;
        st3.tray = [2, 0, 0]; // 1x2 vertical domino
        st3.remaining_mask = 0b111;

        assert!(st3.cast_skill(0, 7, 0).valid); // 1-line clear in row 0 -> sets ICO_FLAG_PARRIED
        let gb = st3.place(0, 0, 3); // 2-line clear -> GUARD BREAK! Must clear ICO_FLAG_PARRIED!
        assert!(gb.valid);
        assert_ne!(st3.gm_events & EV_COUNTER, 0);
        // Re-arm a fresh Colossal Strike and do a non-clear placement -> MUST fire full Strike (3 blocks), NOT Parry (1)!
        st3.gm_gauge = 6;
        st3.gm_pending = 1;
        st3.gm_count = 0;
        st3.lane_a = 6;
        st3.lane_b = 7;
        st3.marks = crate::board::ROW_MASKS[6] | crate::board::ROW_MASKS[7];
        st3.board = 0;
        st3.hazard = 0;
        st3.armor = 0;
        let strike = st3.place(1, 0, 0);
        assert!(strike.valid);
        assert_ne!(st3.gm_events & EV_STRIKE, 0);
        assert_eq!(st3.gm_events & EV_COUNTER, 0, "Stale Parry flag must NOT leak onto next Colossal Strike");
        assert_eq!(st3.armor.count_ones(), 3, "Unparried Colossal Strike must inject 3 armored Titan Blocks");
    }

    #[test]
    fn test_chisel_dada_energy_refill_and_gilded_edge_never_gilds_hazards() {
        // 1. Casting Chisel at 6/6 energy on Dada's last Seal (Directive 4 + Phase 2) must refill spent energy!
        let mut build = BuildConfig::default();
        build.focus = 6;
        build.skill_a = SKILL_CHISEL;
        build.skill_a_sup = SUP_GILDED_EDGE;
        let mut st = CampaignState::new(friend_cfg(BOSS_DADA, 9201), build);
        st.energy = 6;
        st.boss_hp = 3100;
        st.gm_phase = 1;
        st.gm_arg = 4; // Purge Seals
        // Single Seal at (2,2), plus adjacent Armored block at (3,2) and ordinary cell at (2,3)
        st.board = (1u64 << 18) | (1u64 << 19) | (1u64 << 26);
        st.hazard = (1u64 << 18) | (1u64 << 19);
        st.armor = 1u64 << 19;
        st.cell_colors[18] = HAZARD_COLOR;

        let res = st.cast_skill(0, 2, 2);
        assert!(res.valid);
        assert_eq!(st.cell_colors[18], 0, "Chisel must clear cell_colors of removed cell");
        assert_eq!(st.gm_phase, 2, "Completing Directive 4 at 3100 HP must transition to Phase 2");
        assert_eq!(res.boss_damage, 100, "Phase 1 clamp damage must be reported in res.boss_damage");
        // Cost 3 (6 -> 3), +1 Directive (3 -> 4), +2 Phase 2 (4 -> 6) -> MUST end at 6/6, NOT 3/6!
        assert_eq!(st.energy, 6, "Dada Directive + Phase 2 energy must refill spent Chisel cost instead of overflowing");
        // Gilded Edge must gild ordinary (2,3), NEVER armored hazard (3,2)!
        assert_eq!(st.gilded & (1u64 << 19), 0, "Gilded Edge must NEVER gild armored/hazard cells");
        assert_ne!(st.gilded & (1u64 << 26), 0, "Gilded Edge must gild adjacent ordinary cell");
        assert_eq!(st.gilded & st.hazard, 0, "Gilded Edge must never overlap any hazard cell");
    }

    #[test]
    fn test_capacitor_core_breaks_dada_seals_and_completes_directive4() {
        let mut build = BuildConfig::default();
        build.capacitor_core = true;
        let mut st = CampaignState::new(friend_cfg(BOSS_DADA, 9301), build);
        st.gm_phase = 1;
        st.boss_hp = 5000;
        st.gm_arg = 4; // Purge Seals
        st.cap_core_clears = 2; // Next natural clear is 3rd -> fires Capacitor Core Rivet Laser!
        // Put Seal on both centre cols (x=3 and x=4 at y=5) — wait, put just 1 Seal on the exact centre col that fires!
        // Row 0 clears -> laser fires COL_MASKS[3 + (roll & 1)]; test deterministically by checking both cells in row 5:
        let mut probe = st;
        probe.placements += 1;
        let centre = (3 + (probe.boss_roll(0xA21_C02E) & 1)) as u32;
        let seal_bit = 1u64 << (5 * 8 + centre);
        st.board = 0x7Fu64 | seal_bit; // Row 0 missing (7,0) + single Seal in laser column
        st.hazard = seal_bit;
        st.armor = 0;
        st.tray = [0, 0, 0];
        st.remaining_mask = 0b111;

        let out = st.place(0, 7, 0);
        assert!(out.valid);
        assert_eq!(st.hazard & !st.armor, 0, "Capacitor Core laser must destroy the Seal");
        assert_ne!(st.gm_events & EV_COUNTER, 0, "Capacitor Core destroying last Seal must break Iron Aegis");
        assert_ne!(st.gm_events & EV_SUCCESS, 0, "Capacitor Core destroying last Seal must complete Directive 4");
        assert_eq!(st.gm_arg, 0, "Directive 4 must be marked complete");
        assert!(out.boss_damage >= 450, "Directive 4 +450 damage must be awarded");
    }

    #[test]
    fn test_ari_conveyor_jam_damage_event_arg_and_overclock_stack() {
        // 1. Conveyor Jam must report 150 in CampaignStepResult.boss_damage!
        let mut st = CampaignState::new(friend_cfg(BOSS_ARI, 9401), BuildConfig::default());
        st.boss_hp = 2000;
        st.lane_a = 0; // Conveyor on row 0
        st.gm_flags = 0; // Shift right (bit 0 -> bit 1)
        // Column 1 has rows 1..7 filled (7 cells), row 0 has cell at (0,0) -> shifting right completes Column 1 -> JAM!
        let mut b = 1u64 << 0;
        for y in 1..8 { b |= 1u64 << (y * 8 + 1); }
        st.board = b;
        st.hazard = 0;
        st.tray = [0, 0, 0];
        st.remaining_mask = 0b001; // Tray completes -> Conveyor executes and JAMS!

        let out = st.place(0, 7, 7);
        assert!(out.valid);
        assert_ne!(st.gm_events & EV_COUNTER, 0, "Conveyor must jam");
        assert_eq!(st.boss_hp, 1850, "Conveyor jam must deal 150 HP");
        assert_eq!(out.boss_damage, 150, "CampaignStepResult.boss_damage must include 150 Conveyor Jam damage");

        // 2. Rivet Laser + Conveyor shift on same move must preserve laser chain count in gm_event_arg!
        let mut st2 = CampaignState::new(friend_cfg(BOSS_ARI, 9402), BuildConfig::default());
        st2.boss_hp = 2000;
        st2.lane_a = 5; // Conveyor on row 5
        st2.gm_flags = 1; // Shift left -> y | (dir<<4) would be 21!
        st2.board = 0x7Fu64 | (1u64 << (5 * 8 + 2)); // Row 0 missing (7,0), Relay at (3,0), ordinary at (2,5)
        st2.hazard = 1u64 << 3;
        st2.tray = [0, 0, 0];
        st2.remaining_mask = 0b001; // Completes tray -> row 0 laser fires AND row 5 shifts!

        let out2 = st2.place(0, 7, 0);
        assert!(out2.valid);
        assert_ne!(st2.gm_events & EV_CHAIN, 0);
        assert_ne!(st2.gm_events & EV_ACTION, 0);
        assert_eq!(st2.gm_event_arg, 1, "Conveyor shift must NOT overwrite Rivet Laser chain count in gm_event_arg");

        // 3. Double Overclock in one move must stack dmg_mult_left to 2 instead of clobbering to 1!
        let mut st3 = CampaignState::new(friend_cfg(BOSS_ARI, 9403), BuildConfig::default());
        st3.gm_gauge = 2; // Needs only 1 more for 1st Overclock!
        st3.lane_a = 0; // Snap Conveyor on row 0 (+1 -> Overclock #1!)
        // Plus 3 Relays on row 0 (+3 -> Overclock #2!)
        st3.board = 0x7Fu64 | (1u64 << 63);
        st3.hazard = (1u64 << 1) | (1u64 << 3) | (1u64 << 5);
        st3.tray = [0, 0, 0];
        st3.remaining_mask = 0b111;

        let out3 = st3.place(0, 7, 0);
        assert!(out3.valid);
        assert_eq!(st3.dmg_mult_pct, 200);
        assert_eq!(st3.dmg_mult_left, 2, "Double Overclock in one turn must stack 2 Overclocked clears");
    }

    #[test]
    fn test_isa_switcheroo_noop_fizzles_and_chaos_die_avoids_same_piece() {
        // 1. Isa Switcheroo with identical piece in tray[slot] == next_tray[0] must fizzle (no +60 Cheat Tax!)
        let mut st = CampaignState::new(friend_cfg(BOSS_ISA, 9501), BuildConfig::default());
        st.gm_pending = 2; // ISA_TRICK_SWITCH
        st.gm_arg = 1;
        st.tray = [0, 9, 0]; // slot 1 is 2x2 square (id 9)
        st.next_tray = [9, 0, 0]; // next_tray[0] is ALSO 2x2 square (id 9)!
        st.remaining_mask = 0b111;
        st.board = 0;

        let out = st.place(0, 0, 0); // non-clear placement -> executes Switcheroo
        assert!(out.valid);
        assert_ne!(st.gm_events & EV_FIZZLE, 0, "No-op Switcheroo must fizzle");
        assert_eq!(st.rival_bonus, 0, "No-op Switcheroo must NOT charge +60 Cheat Tax");

        // 2. Chaos Die must prefer a DIFFERENT fitting piece from WILD_POOL when one exists!
        let mut build = BuildConfig::default();
        build.chaos_die = true;
        for seed in 1..40u32 {
            let mut st_cd = CampaignState::new(friend_cfg(BOSS_FERDI, seed), build);
            st_cd.board = 0; // Every WILD_POOL piece fits
            let start = (crate::rng::mix32(st_cd.cfg.seed ^ (st_cd.placements as u32)) as usize) % WILD_POOL.len();
            let first_wild = WILD_POOL[start];
            st_cd.tray[0] = first_wild; // Force tray[0] to match the very first WILD_POOL candidate!
            assert!(st_cd.chaos_reroll(0));
            assert_ne!(
                st_cd.tray[0], first_wild,
                "Chaos Die must not waste 1/enc reroll returning the exact same piece when other fitting Wild pieces exist"
            );
        }
    }

    #[test]
    fn test_armor_only_stuck_board_and_no_postgame_telegraphs() {
        // 1. Armor-only stuck board with Chisel/Detonate affordable must NOT claim rescue (prevents softlock)
        let mut b = BuildConfig::default();
        b.focus = 6;
        b.has_hold = false;
        b.skill_a = SKILL_CHISEL;
        b.skill_b = SKILL_DETONATE;
        let mut st = CampaignState::new(friend_cfg(BOSS_ICO, 9601), b);
        st.board = u64::MAX ^ 1u64;
        st.hazard = st.board;
        st.armor = st.board;
        st.tray = [36, 36, 36];
        st.remaining_mask = 0b111;
        assert!(!st.can_rescue_stuck_board(), "Armor-only board has no legal Chisel/Detonate target");

        // 2. Final placement (placements == max_placements) on Ferdi must NOT spin Chaos Wheel on game over!
        let mut fcfg = friend_cfg(BOSS_FERDI, 9602);
        fcfg.max_placements = 3;
        let mut st_f = CampaignState::new(fcfg, BuildConfig { system_interface: true, ..BuildConfig::default() });
        st_f.board = 0;
        st_f.tray = [0, 0, 0];
        st_f.remaining_mask = 0b001;
        st_f.placements = 2; // Next placement hits max_placements = 3 and completes tray!
        st_f.tray_index = 2; // tray_index becomes 3 (multiple of 3 for System Interface!)
        st_f.sys_dir_kind = 0;
        let out_f = st_f.place(0, 0, 0);
        assert!(out_f.valid);
        assert_eq!(st_f.outcome, OUTCOME_RACE_DONE);
        assert_eq!(st_f.gm_events & EV_WHEEL, 0, "Ferdi must not spin Chaos Wheel after final placement");
        assert_eq!(st_f.sys_dir_kind, 0, "System Interface must not issue a new directive after final placement");
    }
}
