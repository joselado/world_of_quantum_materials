// World 1 (mean-field theory, spontaneous symmetry breaking): open field,
// hemmed in by forest, with a hedgerow running down the middle of it for a
// stretch. The hedgerow opens out of nothing, widens, and closes again, and
// while it stands the field is two fields -- one on each side of it, tinted
// distinctly -- which is the pair of degenerate symmetry-broken ground states
// a mean-field/Hubbard-U treatment can settle into.
//
// The symmetry breaking is drawn as the thing dividing the ground rather than
// as two thin lanes: before the hedgerow there is one field and no reason to
// prefer a side, while it stands there is no way across, and after it the two
// are one field again. The player picks a state by picking a side, and cannot
// unpick it until the hedgerow ends.
//
// Noether (conservation laws) stands in the single field past the hedgerow,
// where the symmetry is whole again.

import {
  GeneratedMap,
  GridPoint,
  MIN_SEGMENT_WIDTH,
  WorldScale,
  clamp,
  closeNotches,
  groundBands,
  landmarkOnRow,
  makeColorGrid,
  makeGrid,
  meander,
  paintBands,
} from './shared';

const FIELD_WIDTH = 15;
// How much wider the field is where the hedgerow stands, so that what is left
// on either side of it is a half-field and not a lane.
const HEDGE_FIELD_EXTRA = 3;
// The hedgerow at its thickest, and the least a half-field beside it keeps.
const HEDGE_WIDTH = 6;
const HALF_FIELD_MIN = 4;
// Where along the world the hedgerow stands.
const HEDGE_FROM = 0.14;
const HEDGE_TO = 0.45;
export const LEFT_COLOR = 0x5ad9ff; // cool blue -- one broken-symmetry ground state
export const RIGHT_COLOR = 0xff6a6a; // warm coral -- the other

export function generateWorld1Map(gridW: number, gridH: number, start: GridPoint, scale: WorldScale): GeneratedMap {
  const goalY = 1;
  const besideHedge = (depth: number) => clamp(1.6 - Math.abs(depth - (HEDGE_FROM + HEDGE_TO) / 2) * 5, 0, 1);
  const bands = groundBands(gridW, start, goalY, {
    width: (depth) => scale.tiles(FIELD_WIDTH) + HEDGE_FIELD_EXTRA * scale.factor * besideHedge(depth),
    scale,
  });

  const walkable = makeGrid(gridW, gridH);
  paintBands(walkable, bands);

  // Comfortably past the hedgerow and comfortably before the goal: the
  // guardian belongs in whole field, and its headlands must not land on the
  // rows the pass wants.
  const midY = start.y - Math.round((start.y - goalY) * (0.6 + 0.03 * Math.random()));
  return {
    walkable,
    start,
    goal: { x: landmarkOnRow(walkable, gridW, goalY)!, y: goalY },
    mid: { x: landmarkOnRow(walkable, gridW, midY)!, y: midY },
    regionColor: makeColorGrid(gridW, gridH),
    biomeOverride: makeColorGrid(gridW, gridH),
    featureCores: [],
    punch: plantHedgerow,
  };
}

// The hedgerow, and the tint either side of it. Both come off the same tiles,
// so the colour boundary and the thing causing it can never disagree: a tile is
// tinted for the state it is on the side of.
//
// The hedgerow is one unbroken island -- a gap in it would be a way across, and
// a way across is the player unpicking a choice the world has already made them
// make. So each row of it is held against the field the rows around it have in
// common, and against the row of hedge before it: it stands on every row
// between its two ends, always touching the last. It winds and thickens on its
// two sides separately, as a hedge that grew.
function plantHedgerow({ walkable, start, goal, regionColor }: GeneratedMap, scale: WorldScale): boolean {
  const rows = start.y - goal.y;
  const from = Math.round(rows * (HEDGE_FROM + 0.03 * Math.random()));
  const to = Math.round(rows * (HEDGE_TO - 0.03 * Math.random()));
  const length = to - from;
  const sway = meander(length, 15 * scale.factor);
  const sides = [meander(length, 7 * scale.factor), meander(length, 7 * scale.factor)];
  // Where along it the hedge is thickest, so one end closes later than the other.
  const swell = 0.38 + 0.24 * Math.random();
  const hedge: { y: number; left: number; right: number }[] = [];

  for (let i = 0; i <= length; i++) {
    const y = start.y - from - i;
    // The field between its shores on this row and the rows beside it.
    let left = 0;
    let right = walkable[0].length - 1;
    for (let dy = -MIN_SEGMENT_WIDTH; dy <= MIN_SEGMENT_WIDTH; dy++) {
      left = Math.max(left, walkable[y + dy].indexOf(true));
      right = Math.min(right, walkable[y + dy].lastIndexOf(true));
    }
    const keep = Math.max(MIN_SEGMENT_WIDTH, Math.min(scale.tiles(HALF_FIELD_MIN), Math.floor((right - left) / 2 - 1)));
    const lo = left + keep;
    const hi = right - keep;
    if (hi < lo) return false;

    const t = i / length;
    const half = (scale.tiles(HEDGE_WIDTH) / 2) * Math.sin((Math.PI / 2) * (t < swell ? t / swell : (1 - t) / (1 - swell))) ** 0.7;
    const middle = (left + right) / 2 + 1.6 * scale.factor * sway(i);
    let a = clamp(Math.round(middle - half * (1 + 0.35 * sides[0](i))), lo, hi);
    let b = clamp(Math.round(middle + half * (1 + 0.35 * sides[1](i))), a, hi);
    const before = hedge[hedge.length - 1];
    if (before) {
      a = Math.min(a, before.right);
      b = Math.max(b, before.left);
      if (a < lo || b > hi) return false;
    }
    hedge.push({ y, left: a, right: b });
  }

  const gridW = walkable[0].length;
  const held = new Uint8Array(gridW * walkable.length);
  for (const { y, left, right } of hedge) held.fill(1, y * gridW + left, y * gridW + right + 1);
  closeNotches(held, gridW);
  held.forEach((on, i) => on && (walkable[Math.floor(i / gridW)][i % gridW] = false));
  for (const { y, left } of hedge) {
    walkable[y].forEach((open, x) => {
      if (open) regionColor[y][x] = x < left ? LEFT_COLOR : RIGHT_COLOR;
    });
  }
  return true;
}
