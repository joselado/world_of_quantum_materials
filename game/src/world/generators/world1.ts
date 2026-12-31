// World 1 (mean-field theory, spontaneous symmetry breaking): open field, and in it one
// great parting. Not far from the entrance a wood opens out of nothing in the middle of
// the field, widens until the field is two broad fields of the same width, and closes
// again before the guardian. The two are tinted distinctly, and they are the pair of
// degenerate symmetry-broken ground states that a mean-field/Hubbard-U treatment can
// settle into.
//
// The symmetry breaking is drawn as the thing dividing the ground: before the wood there is
// one field and no reason to prefer a side, while it stands there is no way across, and after
// it the two are one field again. The player picks a state by picking a side, and cannot
// unpick it until the wood ends. No side is wider than the other, since neither state is
// lower in energy.
//
// Noether (conservation laws) stands in the single field past the wood,
// where the symmetry is whole again.

import { longestStraight } from './roads';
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

const FIELD_WIDTH = 18;
// One of the two fields beside the wood, and the wood at its thickest.
const HALF_FIELD_WIDTH = 10;
const WOOD_WIDTH = 13;
// Where along the world the wood stands.
const WOOD_FROM = 0.09;
const WOOD_TO = 0.56;
// How far the wood winds, and what the least a half-field keeps is.
const WOOD_WINDS = 1.8;
const HALF_FIELD_MIN = 5;
// The longest stretch that one key held may carry over, as a share of the way.
const MOST_STRAIGHT = 0.62;
export const LEFT_COLOR = 0x5ad9ff; // cool blue -- one broken-symmetry ground state
export const RIGHT_COLOR = 0xff6a6a; // warm coral -- the other

export function generateWorld1Map(gridW: number, gridH: number, start: GridPoint, scale: WorldScale): GeneratedMap {
  const goalY = 1;
  // The field opens with the wood, so that what stands beside it is always a field.
  const width = (depth: number) => Math.max(FIELD_WIDTH, 2 * HALF_FIELD_WIDTH + WOOD_WIDTH * thickness((depth - WOOD_FROM) / (WOOD_TO - WOOD_FROM), 0.5));
  const bands = groundBands(gridW, start, goalY, { width: (depth) => width(depth) * scale.factor, scale });

  const walkable = makeGrid(gridW, gridH);
  paintBands(walkable, bands);

  // Comfortably past the wood and comfortably before the goal: the
  // guardian belongs in whole field, and its headlands must not land on the
  // rows the pass wants.
  const midY = start.y - Math.round((start.y - goalY) * (0.64 + 0.03 * Math.random()));
  return {
    walkable,
    start,
    goal: { x: landmarkOnRow(walkable, gridW, goalY)!, y: goalY },
    mid: { x: landmarkOnRow(walkable, gridW, midY)!, y: midY },
    regionColor: makeColorGrid(gridW, gridH),
    biomeOverride: makeColorGrid(gridW, gridH),
    featureCores: [],
    punch: plantWood,
    finish: (map) => longestStraight(map) <= MOST_STRAIGHT,
  };
}

// How thick the wood is at a share t of its length, of its thickest at `swell`.
function thickness(t: number, swell: number): number {
  if (t <= 0 || t >= 1) return 0;
  return Math.sin((Math.PI / 2) * (t < swell ? t / swell : (1 - t) / (1 - swell))) ** 0.8;
}

// The wood, and the tint either side of it. Both come off the same tiles,
// so the colour boundary and the thing causing it can never disagree: a tile is
// tinted for the state it is on the side of.
//
// The wood is one unbroken island -- a gap in it would be a way across, and
// a way across is the player unpicking a choice the world has already made them
// make. So each row of it is held against the field the rows around it have in
// common, and against the row of wood before it: it stands on every row
// between its two ends, always touching the last. It winds and thickens on its
// two sides separately, as a wood that grew.
function plantWood({ walkable, start, goal, regionColor }: GeneratedMap, scale: WorldScale): boolean {
  const rows = start.y - goal.y;
  const from = Math.round(rows * (WOOD_FROM + 0.03 * Math.random()));
  const to = Math.round(rows * (WOOD_TO - 0.03 * Math.random()));
  const length = to - from;
  const sway = meander(length, 15 * scale.factor);
  const sides = [meander(length, 7 * scale.factor), meander(length, 7 * scale.factor)];
  // Where along it the wood is thickest, so one end closes later than the other.
  const swell = 0.42 + 0.16 * Math.random();
  const wood: { y: number; left: number; right: number }[] = [];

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
    const half = (scale.tiles(WOOD_WIDTH) / 2) * thickness(t, swell);
    const middle = (left + right) / 2 + WOOD_WINDS * scale.factor * sway(i);
    let a = clamp(Math.round(middle - half * (1 + 0.25 * sides[0](i))), lo, hi);
    let b = clamp(Math.round(middle + half * (1 + 0.25 * sides[1](i))), a, hi);
    const before = wood[wood.length - 1];
    if (before) {
      a = Math.min(a, before.right);
      b = Math.max(b, before.left);
      if (a < lo || b > hi) return false;
    }
    wood.push({ y, left: a, right: b });
  }

  const gridW = walkable[0].length;
  const held = new Uint8Array(gridW * walkable.length);
  for (const { y, left, right } of wood) held.fill(1, y * gridW + left, y * gridW + right + 1);
  closeNotches(held, gridW);
  held.forEach((on, i) => on && (walkable[Math.floor(i / gridW)][i % gridW] = false));
  for (const { y, left } of wood) {
    walkable[y].forEach((open, x) => {
      if (open) regionColor[y][x] = x < left ? LEFT_COLOR : RIGHT_COLOR;
    });
  }
  return true;
}
