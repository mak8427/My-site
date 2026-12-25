use crate::pieces::{piece_mask_at, PIECES};

pub const ROW_MASKS: [u64; 8] = [
    0x0000_0000_0000_00FF,
    0x0000_0000_0000_FF00,
    0x0000_0000_00FF_0000,
    0x0000_0000_FF00_0000,
    0x0000_00FF_0000_0000,
    0x0000_FF00_0000_0000,
    0x00FF_0000_0000_0000,
    0xFF00_0000_0000_0000,
];

pub const COL_MASKS: [u64; 8] = [
    0x0101_0101_0101_0101,
    0x0202_0202_0202_0202,
    0x0404_0404_0404_0404,
    0x0808_0808_0808_0808,
    0x1010_1010_1010_1010,
    0x2020_2020_2020_2020,
    0x4040_4040_4040_4040,
    0x8080_8080_8080_8080,
];

#[derive(Copy, Clone, Debug, PartialEq, Eq)]
pub struct PlacementSim {
    pub piece_mask: u64,
    pub pre_clear_board: u64,
    pub post_board: u64,
    pub cleared_cells_mask: u64,
    pub cleared_rows: u8,
    pub cleared_cols: u8,
    pub lines: u8,
    pub cells: u8,
    pub all_clear: bool,
}

/// Pure, authoritative placement simulation used for previews, commits, solver, and replay verification.
#[inline]
pub fn simulate_placement(board: u64, piece_id: u8, x: u8, y: u8) -> Option<PlacementSim> {
    let piece_mask = piece_mask_at(piece_id, x, y)?;
    if (board & piece_mask) != 0 {
        return None;
    }
    let pre_clear_board = board | piece_mask;
    let mut cleared_rows = 0u8;
    let mut cleared_cols = 0u8;
    let mut cleared_cells_mask = 0u64;

    for r in 0..8 {
        if (pre_clear_board & ROW_MASKS[r]) == ROW_MASKS[r] {
            cleared_rows |= 1u8 << r;
            cleared_cells_mask |= ROW_MASKS[r];
        }
    }
    for c in 0..8 {
        if (pre_clear_board & COL_MASKS[c]) == COL_MASKS[c] {
            cleared_cols |= 1u8 << c;
            cleared_cells_mask |= COL_MASKS[c];
        }
    }

    let lines = (cleared_rows.count_ones() + cleared_cols.count_ones()) as u8;
    let post_board = pre_clear_board & !cleared_cells_mask;
    let all_clear = lines > 0 && post_board == 0;

    Some(PlacementSim {
        piece_mask,
        pre_clear_board,
        post_board,
        cleared_cells_mask,
        cleared_rows,
        cleared_cols,
        lines,
        cells: PIECES[piece_id as usize].cells,
        all_clear,
    })
}

/// Fast check whether a piece fits anywhere on `board`.
#[inline]
pub fn piece_fits_anywhere(board: u64, piece_id: u8) -> bool {
    let p = &PIECES[piece_id as usize];
    let max_x = 8 - p.width;
    let max_y = 8 - p.height;
    let base = p.base_mask;
    for y in 0..=max_y {
        let row_shift = (y as u32) * 8;
        for x in 0..=max_x {
            let mask = base << (row_shift + x as u32);
            if (board & mask) == 0 {
                return true;
            }
        }
    }
    false
}

/// Adjacency + wall-hugging heuristic for solver move ordering (higher = tighter fit).
#[inline]
pub fn placement_tightness(board: u64, piece_mask: u64) -> u32 {
    let up = (piece_mask >> 8) & board;
    let down = (piece_mask << 8) & board;
    let left = ((piece_mask & !COL_MASKS[0]) >> 1) & board;
    let right = ((piece_mask & !COL_MASKS[7]) << 1) & board;
    let border = piece_mask & (ROW_MASKS[0] | ROW_MASKS[7] | COL_MASKS[0] | COL_MASKS[7]);
    up.count_ones() + down.count_ones() + left.count_ones() + right.count_ones() + border.count_ones()
}
