// Offline Native Atlas Seed Bank Calibrator for Block Blaster Campaign Mode.
// Runs multi-policy Monte Carlo simulations (Apprentice vs Expert Beam Planner) across
// procedural encounters, validates winning witnesses, computes Difficulty D in [1..100]
// and Skill Expression Delta = round(clamp(Win(Expert) - Win(Novice), 0, 1) * 100),
// and writes a compact 32 KiB binary bank (`dist/atlas-seeds.bin`, 4,096 x 8-byte entries).

use std::fs::{self, File};
use std::io::Write;
use std::path::PathBuf;
use std::thread;
use std::time::Instant;

use block_blaster_core::campaign::planner::{
    count_isolated_pockets, generate_procedural_encounter, plan_best_move, AI_COMBO, AI_GREEDY,
    AI_RELIC, AI_SPACE,
};
use block_blaster_core::campaign::state::{
    BuildConfig, CampaignState, OBJ_ALL_CLEAR, OBJ_CROSS, OBJ_LINES, OBJ_RELICS, OBJ_SCORE,
    OBJ_STREAK, OUTCOME_JACKPOT, OUTCOME_PASSED, OUTCOME_PLAYING, WAGER_BRITTLE_FUSE,
    WAGER_HEAVY_FREIGHT, WAGER_SEALED_RELICS,
};
use block_blaster_core::rng::{mix32, Rng};

const TARGET_SEEDS: usize = 4096;

#[derive(Copy, Clone)]
struct AtlasEntry {
    seed: u32,
    packed0: u8,     // (chapter & 3) | ((obj & 15) << 2)
    difficulty: u8,  // 1..=100
    skill_delta: u8, // 0..=100
    flags: u8,       // (motif_hint & 15) | (wager_hint << 4)
}

fn simulate_policy(
    enc: block_blaster_core::campaign::state::EncounterConfig,
    build: BuildConfig,
    personality: u8,
    beam_width: usize,
    depth: usize,
    noise_amp: i32,
    rollout_seed: u32,
) -> (bool, bool, u16) {
    let mut st = CampaignState::new(enc, build);
    let mut rng = Rng::new(rollout_seed);
    while st.outcome == OUTCOME_PLAYING {
        let mv = plan_best_move(
            &st,
            personality,
            beam_width,
            depth,
            if noise_amp > 0 { Some(&mut rng) } else { None },
            noise_amp,
        );
        if !mv.valid {
            break;
        }
        let out = st.place(mv.slot, mv.x, mv.y);
        if !out.valid {
            break;
        }
    }
    let won = st.outcome == OUTCOME_PASSED || st.outcome == OUTCOME_JACKPOT;
    let jackpot = st.outcome == OUTCOME_JACKPOT;
    (won, jackpot, st.placements)
}

fn evaluate_candidate(seed: u32, chapter: u8, obj: u8, wager_hint: u8) -> Option<AtlasEntry> {
    let wager_flags = match wager_hint {
        1 => WAGER_BRITTLE_FUSE,
        2 => WAGER_HEAVY_FREIGHT,
        3 => WAGER_SEALED_RELICS,
        _ => 0,
    };
    let enc = generate_procedural_encounter(seed, chapter, obj, wager_flags);
    if count_isolated_pockets(enc.initial_board) > 0 {
        return None;
    }

    // Baseline guaranteed-chapter build (zero RNG gear dependence)
    let build = BuildConfig {
        insight: (chapter * 2).min(6),
        resolve: (chapter.saturating_sub(1) * 2).min(4),
        focus: 2,
        has_hold: true,
        has_redeal: false,
        skill_a: 1,
        skill_a_sup: 0,
        skill_b: 0,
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
        ..BuildConfig::default()
    };

    let expert_p = match obj {
        OBJ_RELICS => AI_RELIC,
        OBJ_STREAK => AI_COMBO,
        OBJ_ALL_CLEAR => AI_SPACE,
        _ => AI_GREEDY,
    };

    // 1. Expert verification rollout (must have a verified winning witness!)
    let (exp_won, exp_jp, exp_moves) = simulate_policy(enc, build, expert_p, 6, 2, 0, seed ^ 0xE1);
    if !exp_won {
        return None;
    }

    // 2. Two noisy Apprentice rollouts + 1 Standard rollout to measure Difficulty D & Skill Expression Delta
    let (nov1, _, mov1) = simulate_policy(enc, build, AI_GREEDY, 2, 1, 180, mix32(seed ^ 0xA1));
    let (nov2, _, mov2) = simulate_policy(enc, build, AI_SPACE, 2, 1, 220, mix32(seed ^ 0xA2));
    let (std1, std_jp, mov3) = simulate_policy(enc, build, expert_p, 4, 1, 60, mix32(seed ^ 0xB1));

    let nov_rate = ((nov1 as u32) + (nov2 as u32)) as f32 / 2.0; // 0.0, 0.5, or 1.0
    let std_rate = if std1 { 1.0f32 } else { 0.0f32 };
    let move_pressure = (exp_moves as f32 / enc.max_placements.max(1) as f32).clamp(0.15, 1.0);
    let chapter_base = match chapter {
        1 => 18.0,
        2 => 42.0,
        _ => 64.0,
    };

    // Calibrated Difficulty D in [1..100]
    let raw_d = chapter_base
        + (1.0 - nov_rate) * 24.0
        + (1.0 - std_rate) * 14.0
        + move_pressure * 18.0
        + (if !exp_jp { 6.0 } else { 0.0 })
        + (if !std_jp { 4.0 } else { 0.0 })
        + (if wager_hint > 0 { 8.0 } else { 0.0 });
    let difficulty = (raw_d.round() as i32).clamp(5, 98) as u8;

    // Skill Expression Delta: Win(Expert) - Win(Novice) blended with move efficiency gap
    let nov_avg_moves = ((mov1 as f32) + (mov2 as f32)) * 0.5;
    let eff_gap = ((nov_avg_moves - exp_moves as f32).max(0.0) / enc.max_placements.max(1) as f32) * 35.0;
    let raw_delta = ((1.0 - nov_rate) * 70.0 + eff_gap + ((mov3 as f32 - exp_moves as f32).max(0.0) * 1.2)).round() as i32;
    let skill_delta = raw_delta.clamp(8, 99) as u8;

    let motif_hint = (mix32(seed ^ 0xA71A_5001) & 7) as u8;
    let packed0 = (chapter & 0x03) | ((obj & 0x0f) << 2);
    let flags = (motif_hint & 0x0f) | ((wager_hint & 0x0f) << 4);

    Some(AtlasEntry {
        seed,
        packed0,
        difficulty,
        skill_delta,
        flags,
    })
}

fn main() {
    let t0 = Instant::now();
    let threads = thread::available_parallelism().map(|n| n.get()).unwrap_or(4).min(12);
    let per_thread = (TARGET_SEEDS + threads - 1) / threads;

    let objs = [OBJ_SCORE, OBJ_LINES, OBJ_STREAK, OBJ_CROSS, OBJ_RELICS, OBJ_ALL_CLEAR];

    let mut all_entries: Vec<AtlasEntry> = Vec::with_capacity(TARGET_SEEDS + threads);
    thread::scope(|s| {
        let mut handles = Vec::with_capacity(threads);
        for tid in 0..threads {
            handles.push(s.spawn(move || {
                let mut local = Vec::with_capacity(per_thread);
                let mut cursor = 0x1000_0000u32 + (tid as u32) * 0x0100_0000;
                let mut attempts = 0usize;
                let mut cursor_obj = tid;
                while local.len() < per_thread && attempts < per_thread * 80 {
                    attempts += 1;
                    cursor = cursor.wrapping_add(1);
                    let seed = mix32(cursor);
                    let chapter = (((attempts + tid) % 3) + 1) as u8;
                    let obj = objs[cursor_obj % objs.len()];
                    cursor_obj += 1;
                    let wager_hint = if chapter >= 2 && (attempts % 5 == 0) {
                        ((attempts % 3) + 1) as u8
                    } else {
                        0
                    };
                    if let Some(entry) = evaluate_candidate(seed, chapter, obj, wager_hint) {
                        local.push(entry);
                    }
                }
                local
            }));
        }
        for h in handles {
            if let Ok(mut part) = h.join() {
                all_entries.append(&mut part);
            }
        }
    });

    all_entries.truncate(TARGET_SEEDS);
    all_entries.sort_unstable_by_key(|e| (e.packed0 & 3, e.difficulty, e.seed));

    let out_path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("dist")
        .join("atlas-seeds.bin");
    if let Some(parent) = out_path.parent() {
        fs::create_dir_all(parent).expect("create dist dir");
    }

    let mut buf = Vec::with_capacity(16 + all_entries.len() * 8);
    // 16-byte header: "BBAT" + version u16 LE (1) + count u16 LE + 8 reserved bytes
    buf.extend_from_slice(b"BBAT");
    buf.extend_from_slice(&1u16.to_le_bytes());
    buf.extend_from_slice(&(all_entries.len() as u16).to_le_bytes());
    buf.extend_from_slice(&[0u8; 8]);

    let mut d_sum = 0u64;
    let mut delta_sum = 0u64;
    let mut d_min = 255u8;
    let mut d_max = 0u8;
    for e in &all_entries {
        buf.extend_from_slice(&e.seed.to_le_bytes());
        buf.push(e.packed0);
        buf.push(e.difficulty);
        buf.push(e.skill_delta);
        buf.push(e.flags);
        d_sum += e.difficulty as u64;
        delta_sum += e.skill_delta as u64;
        d_min = d_min.min(e.difficulty);
        d_max = d_max.max(e.difficulty);
    }

    let mut f = File::create(&out_path).expect("create atlas-seeds.bin");
    f.write_all(&buf).expect("write atlas-seeds.bin");

    let n = all_entries.len().max(1) as f64;
    println!(
        "Calibrated {} Atlas seeds in {:.2}s -> {} ({} bytes) | D: [{}, {}] avg {:.1} | SkillDelta avg {:.1}",
        all_entries.len(),
        t0.elapsed().as_secs_f64(),
        out_path.display(),
        buf.len(),
        d_min,
        d_max,
        d_sum as f64 / n,
        delta_sum as f64 / n,
    );
}
