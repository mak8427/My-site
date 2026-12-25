pub const NUM_PIECES: usize = 37;
pub const NUM_FAMILIES: usize = 13;
pub const NUM_STAGES: usize = 4;
pub const RULES_VERSION: u32 = 1;

#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub struct PieceDef {
    pub id: u8,
    pub family: u8,
    pub width: u8,
    pub height: u8,
    pub cells: u8,
    pub bulky: bool,
    /// Bitmask of cells anchored at (0, 0) on an 8x8 board (bit = y*8 + x).
    pub base_mask: u64,
}

#[derive(Copy, Clone, Debug)]
pub struct FamilyDef {
    pub id: u8,
    pub start_piece: u8,
    pub count: u8,
    pub cells: u8,
    pub bulky: bool,
}

#[derive(Copy, Clone, Debug)]
pub struct StageConfig {
    pub min_cells: u8,
    pub max_cells: u8,
    pub max_bulky: u8,
    pub family_weights: [u16; NUM_FAMILIES],
    pub total_weight: u16,
    pub non_bulky_total_weight: u16,
}

const fn mask_from_coords(coords: &[(u8, u8)]) -> u64 {
    let mut m = 0u64;
    let mut i = 0;
    while i < coords.len() {
        let (x, y) = coords[i];
        m |= 1u64 << ((y as u32) * 8 + (x as u32));
        i += 1;
    }
    m
}

const fn make_piece(
    id: u8,
    family: u8,
    width: u8,
    height: u8,
    bulky: bool,
    coords: &[(u8, u8)],
) -> PieceDef {
    PieceDef {
        id,
        family,
        width,
        height,
        cells: coords.len() as u8,
        bulky,
        base_mask: mask_from_coords(coords),
    }
}

pub const FAMILIES: [FamilyDef; NUM_FAMILIES] = [
    FamilyDef { id: 0, start_piece: 0, count: 1, cells: 1, bulky: false },  // 1x1 dot
    FamilyDef { id: 1, start_piece: 1, count: 2, cells: 2, bulky: false },  // 1x2 / 2x1 domino
    FamilyDef { id: 2, start_piece: 3, count: 2, cells: 3, bulky: false },  // 1x3 / 3x1 bar
    FamilyDef { id: 3, start_piece: 5, count: 4, cells: 3, bulky: false },  // 2x2 small L
    FamilyDef { id: 4, start_piece: 9, count: 1, cells: 4, bulky: false },  // 2x2 square
    FamilyDef { id: 5, start_piece: 10, count: 2, cells: 4, bulky: false }, // 1x4 / 4x1 bar
    FamilyDef { id: 6, start_piece: 12, count: 4, cells: 4, bulky: false }, // T tetromino
    FamilyDef { id: 7, start_piece: 16, count: 8, cells: 4, bulky: false }, // L/J tetromino
    FamilyDef { id: 8, start_piece: 24, count: 4, cells: 4, bulky: false }, // S/Z tetromino
    FamilyDef { id: 9, start_piece: 28, count: 2, cells: 5, bulky: true },  // 1x5 / 5x1 bar
    FamilyDef { id: 10, start_piece: 30, count: 4, cells: 5, bulky: true }, // 3x3 big L
    FamilyDef { id: 11, start_piece: 34, count: 2, cells: 6, bulky: true }, // 2x3 / 3x2 rect
    FamilyDef { id: 12, start_piece: 36, count: 1, cells: 9, bulky: true }, // 3x3 square
];

pub const SINGLETON_ID: u8 = 0;
pub const SQUARE_3X3_ID: u8 = 36;

pub const PIECES: [PieceDef; NUM_PIECES] = [
    // Family 0: 1x1 dot (1)
    make_piece(0, 0, 1, 1, false, &[(0, 0)]),
    // Family 1: domino (2)
    make_piece(1, 1, 2, 1, false, &[(0, 0), (1, 0)]),
    make_piece(2, 1, 1, 2, false, &[(0, 0), (0, 1)]),
    // Family 2: 3-bar (2)
    make_piece(3, 2, 3, 1, false, &[(0, 0), (1, 0), (2, 0)]),
    make_piece(4, 2, 1, 3, false, &[(0, 0), (0, 1), (0, 2)]),
    // Family 3: small L-triomino (4)
    make_piece(5, 3, 2, 2, false, &[(0, 0), (1, 0), (0, 1)]),
    make_piece(6, 3, 2, 2, false, &[(0, 0), (1, 0), (1, 1)]),
    make_piece(7, 3, 2, 2, false, &[(0, 0), (0, 1), (1, 1)]),
    make_piece(8, 3, 2, 2, false, &[(1, 0), (0, 1), (1, 1)]),
    // Family 4: 2x2 square (1)
    make_piece(9, 4, 2, 2, false, &[(0, 0), (1, 0), (0, 1), (1, 1)]),
    // Family 5: 4-bar (2)
    make_piece(10, 5, 4, 1, false, &[(0, 0), (1, 0), (2, 0), (3, 0)]),
    make_piece(11, 5, 1, 4, false, &[(0, 0), (0, 1), (0, 2), (0, 3)]),
    // Family 6: T tetromino (4)
    make_piece(12, 6, 3, 2, false, &[(0, 0), (1, 0), (2, 0), (1, 1)]),
    make_piece(13, 6, 3, 2, false, &[(1, 0), (0, 1), (1, 1), (2, 1)]),
    make_piece(14, 6, 2, 3, false, &[(0, 0), (0, 1), (1, 1), (0, 2)]),
    make_piece(15, 6, 2, 3, false, &[(1, 0), (0, 1), (1, 1), (1, 2)]),
    // Family 7: L/J tetromino (8)
    make_piece(16, 7, 2, 3, false, &[(0, 0), (0, 1), (0, 2), (1, 2)]),
    make_piece(17, 7, 3, 2, false, &[(0, 0), (1, 0), (2, 0), (0, 1)]),
    make_piece(18, 7, 2, 3, false, &[(0, 0), (1, 0), (1, 1), (1, 2)]),
    make_piece(19, 7, 3, 2, false, &[(2, 0), (0, 1), (1, 1), (2, 1)]),
    make_piece(20, 7, 2, 3, false, &[(1, 0), (1, 1), (0, 2), (1, 2)]),
    make_piece(21, 7, 3, 2, false, &[(0, 0), (0, 1), (1, 1), (2, 1)]),
    make_piece(22, 7, 2, 3, false, &[(0, 0), (1, 0), (0, 1), (0, 2)]),
    make_piece(23, 7, 3, 2, false, &[(0, 0), (1, 0), (2, 0), (2, 1)]),
    // Family 8: S/Z tetromino (4)
    make_piece(24, 8, 3, 2, false, &[(1, 0), (2, 0), (0, 1), (1, 1)]),
    make_piece(25, 8, 2, 3, false, &[(0, 0), (0, 1), (1, 1), (1, 2)]),
    make_piece(26, 8, 3, 2, false, &[(0, 0), (1, 0), (1, 1), (2, 1)]),
    make_piece(27, 8, 2, 3, false, &[(1, 0), (0, 1), (1, 1), (0, 2)]),
    // Family 9: 5-bar (2, bulky)
    make_piece(28, 9, 5, 1, true, &[(0, 0), (1, 0), (2, 0), (3, 0), (4, 0)]),
    make_piece(29, 9, 1, 5, true, &[(0, 0), (0, 1), (0, 2), (0, 3), (0, 4)]),
    // Family 10: 3x3 big L (4, bulky)
    make_piece(30, 10, 3, 3, true, &[(0, 0), (1, 0), (2, 0), (0, 1), (0, 2)]),
    make_piece(31, 10, 3, 3, true, &[(0, 0), (1, 0), (2, 0), (2, 1), (2, 2)]),
    make_piece(32, 10, 3, 3, true, &[(0, 0), (0, 1), (0, 2), (1, 2), (2, 2)]),
    make_piece(33, 10, 3, 3, true, &[(2, 0), (2, 1), (0, 2), (1, 2), (2, 2)]),
    // Family 11: 2x3 / 3x2 rectangle (2, bulky)
    make_piece(34, 11, 3, 2, true, &[(0, 0), (1, 0), (2, 0), (0, 1), (1, 1), (2, 1)]),
    make_piece(35, 11, 2, 3, true, &[(0, 0), (1, 0), (0, 1), (1, 1), (0, 2), (1, 2)]),
    // Family 12: 3x3 solid square (1, bulky)
    make_piece(
        36,
        12,
        3,
        3,
        true,
        &[
            (0, 0), (1, 0), (2, 0),
            (0, 1), (1, 1), (2, 1),
            (0, 2), (1, 2), (2, 2),
        ],
    ),
];

pub const STAGES: [StageConfig; NUM_STAGES] = [
    // Stage 1: Trays 0..=4 (1-5)
    StageConfig {
        min_cells: 8,
        max_cells: 13,
        max_bulky: 1,
        family_weights: [4, 12, 14, 12, 14, 10, 8, 8, 6, 2, 2, 2, 0],
        total_weight: 94,
        non_bulky_total_weight: 88,
    },
    // Stage 2: Trays 5..=19 (6-20)
    StageConfig {
        min_cells: 9,
        max_cells: 16,
        max_bulky: 1,
        family_weights: [3, 9, 12, 12, 13, 11, 10, 10, 9, 6, 6, 5, 3],
        total_weight: 109,
        non_bulky_total_weight: 89,
    },
    // Stage 3: Trays 20..=49 (21-50)
    StageConfig {
        min_cells: 10,
        max_cells: 18,
        max_bulky: 2,
        family_weights: [2, 7, 10, 11, 12, 11, 11, 11, 10, 8, 9, 8, 6],
        total_weight: 116,
        non_bulky_total_weight: 85,
    },
    // Stage 4: Trays 50+ (51+)
    StageConfig {
        min_cells: 11,
        max_cells: 20,
        max_bulky: 2,
        family_weights: [1, 5, 8, 9, 11, 11, 12, 12, 12, 10, 11, 10, 8],
        total_weight: 120,
        non_bulky_total_weight: 81,
    },
];

#[inline]
pub const fn classic_stage_for_tray(tray_index: u32) -> usize {
    if tray_index < 5 {
        0
    } else if tray_index < 20 {
        1
    } else if tray_index < 50 {
        2
    } else {
        3
    }
}

#[inline]
pub const fn daily_stage_for_tray(tray_index: u32) -> usize {
    if tray_index < 2 {
        0
    } else if tray_index < 5 {
        1
    } else if tray_index < 8 {
        2
    } else {
        3
    }
}

#[inline]
pub const fn blitz_stage_for_tray(tray_index: u32) -> usize {
    if tray_index < 3 {
        0
    } else if tray_index < 9 {
        1
    } else if tray_index < 18 {
        2
    } else {
        3
    }
}

#[inline]
pub fn is_tray_eligible(stage_idx: usize, tray: [u8; 3]) -> bool {
    let cfg = &STAGES[stage_idx];
    let p0 = &PIECES[tray[0] as usize];
    let p1 = &PIECES[tray[1] as usize];
    let p2 = &PIECES[tray[2] as usize];

    // Never allow a piece whose family has 0 weight in this stage (e.g. 3x3 in Stage 1).
    if cfg.family_weights[p0.family as usize] == 0
        || cfg.family_weights[p1.family as usize] == 0
        || cfg.family_weights[p2.family as usize] == 0
    {
        return false;
    }

    // Never triple-identical piece IDs.
    if tray[0] == tray[1] && tray[1] == tray[2] {
        return false;
    }

    let total_cells = p0.cells + p1.cells + p2.cells;
    if total_cells < cfg.min_cells || total_cells > cfg.max_cells {
        return false;
    }

    let bulky = (p0.bulky as u8) + (p1.bulky as u8) + (p2.bulky as u8);
    if bulky > cfg.max_bulky {
        return false;
    }

    let singletons = ((tray[0] == SINGLETON_ID) as u8)
        + ((tray[1] == SINGLETON_ID) as u8)
        + ((tray[2] == SINGLETON_ID) as u8);
    if singletons > 1 {
        return false;
    }

    let sq3 = ((tray[0] == SQUARE_3X3_ID) as u8)
        + ((tray[1] == SQUARE_3X3_ID) as u8)
        + ((tray[2] == SQUARE_3X3_ID) as u8);
    if sq3 > 1 {
        return false;
    }

    true
}

#[inline]
pub fn piece_mask_at(piece_id: u8, x: u8, y: u8) -> Option<u64> {
    let p = PIECES.get(piece_id as usize)?;
    if x + p.width > 8 || y + p.height > 8 {
        return None;
    }
    Some(p.base_mask << ((y as u32) * 8 + (x as u32)))
}
