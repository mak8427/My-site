use crate::pieces::{FAMILIES, NUM_FAMILIES, STAGES};

/// Deterministic Mulberry32 PRNG (32-bit state).
#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub struct Rng {
    pub state: u32,
}

impl Rng {
    #[inline]
    pub const fn new(seed: u32) -> Self {
        Self { state: seed }
    }

    #[inline]
    pub fn next_u32(&mut self) -> u32 {
        self.state = self.state.wrapping_add(0x6D2B_79F5);
        let mut t = self.state;
        t = (t ^ (t >> 15)).wrapping_mul(t | 1);
        t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
        t ^ (t >> 14)
    }

    #[inline]
    pub fn next_range(&mut self, bound: u32) -> u32 {
        if bound <= 1 {
            return 0;
        }
        // Unbiased Lemire-style multiplication.
        (((self.next_u32() as u64) * (bound as u64)) >> 32) as u32
    }

    /// Sample one piece ID from the stage's family weights, then uniform orientation.
    pub fn sample_piece(&mut self, stage_idx: usize, non_bulky_only: bool) -> u8 {
        let cfg = &STAGES[stage_idx];
        let total = if non_bulky_only {
            cfg.non_bulky_total_weight
        } else {
            cfg.total_weight
        };
        let mut r = self.next_range(total as u32) as u16;
        let limit = if non_bulky_only { 9 } else { NUM_FAMILIES };
        let mut fam_idx = 0usize;
        for f in 0..limit {
            let w = cfg.family_weights[f];
            if r < w {
                fam_idx = f;
                break;
            }
            r -= w;
        }
        let fam = &FAMILIES[fam_idx];
        let orient = self.next_range(fam.count as u32) as u8;
        fam.start_piece + orient
    }

    /// Sample 3 distinct visual color indices in 0..6 (independent cosmetic RNG).
    pub fn sample_tray_colors(&mut self) -> [u8; 3] {
        let mut pool = [0u8, 1, 2, 3, 4, 5];
        for i in 0..3 {
            let j = i + (self.next_range((6 - i) as u32) as usize);
            pool.swap(i, j);
        }
        [pool[0], pool[1], pool[2]]
    }
}

#[inline]
pub const fn mix32(mut x: u32) -> u32 {
    x ^= x >> 16;
    x = x.wrapping_mul(0x7FEB_352D);
    x ^= x >> 15;
    x = x.wrapping_mul(0x846C_A68B);
    x ^ (x >> 16)
}
