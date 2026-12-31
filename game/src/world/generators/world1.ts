// World 1 (mean-field theory, spontaneous symmetry breaking): open field, in two halves that
// are not alike, with the guardian between them.
//
// On the way to the guardian there is one great parting. A wood opens out of nothing in the
// middle of the field, widens until the field is two broad fields of the same width, and
// closes again. The two are tinted distinctly, and they are the pair of degenerate
// symmetry-broken ground states that a mean-field/Hubbard-U treatment can settle into. Before
// the wood there is one field and no reason to prefer a side, and while it stands there is no
// way across: the player picks a state by picking a side, and cannot unpick it until the wood
// ends. No side is wider than the other, since neither state is lower in energy.
//
// Past the guardian the two states lie side by side as two domains, with one long hedge
// slanting between them: a domain wall. Both domains have the same energy and the wall is what
// costs some, so it is a thin line in a wide field. It has a few gaps, where one may change
// sides, and there the ground has no tint: from one state to the other the order parameter
// goes through zero.
//
// Noether (conservation laws) stands in the single field between the two halves,
// where the symmetry is whole.

import { longestStraight } from './roads';
import {
  GeneratedMap,
  GridPoint,
  MIN_SEGMENT_WIDTH,
  WorldScale,
  clamp,
  closeNotches,
  groundBands,
  inGlade,
  landmarkOnRow,
  makeColorGrid,
  makeGrid,
  meander,
  paintBands,
} from './shared';

const FIELD_WIDTH = 18;
// The guardian's place along the way.
const GUARDIAN_AT = 0.49;
// One of the two fields beside the wood, and the wood at its thickest.
const HALF_FIELD_WIDTH = 10;
const WOOD_WIDTH = 12;
// Where along the world the wood stands.
const WOOD_FROM = 0.08;
const WOOD_TO = 0.42;
const WOOD_LEAST = 0.22;
// How far the wood winds, and what the least a half-field keeps is.
const WOOD_WINDS = 1.8;
const HALF_FIELD_MIN = 5;
// The field of the two domains, how far it leans to one side on its way north, and the
// hedge between them: from where to where it stands along the world, how far it slants
// from the one end to the other, half its thickness, and its gaps.
const DOMAINS_WIDTH = 25;
const LEAN = 5.5;
const LEAN_FROM = 0.58;
const HEDGE_FROM = 0.61;
const HEDGE_TO = 0.88;
const HEDGE_SLANT = 11;
const HEDGE_HALF = 1.15;
const GAPS = 2;
const GAP_TILES = 4;
const HEDGE_TRIES = 12;
// The least of the hedge that stands between two gaps, in rows.
const PIECE_ROWS = 2.4;
// The longest stretch that one key held may carry over, as a share of the way.
const MOST_STRAIGHT = 0.62;
// The two states have the same energy, so neither has much more ground than the other: the least
// share of the smaller of them, before the guardian and past it.
const LEAST_SHARE = 0.63;
export const LEFT_COLOR = 0x5ad9ff; // cool blue -- one broken-symmetry ground state
export const RIGHT_COLOR = 0xff6a6a; // warm coral -- the other

export function generateWorld1Map(gridW: number, gridH: number, start: GridPoint, scale: WorldScale): GeneratedMap {
  const goalY = 1;
  const side = Math.random() < 0.5 ? -1 : 1;
  // The field opens with the wood, so that what stands beside it is always a field.
  const width = (depth: number) =>
    depth > GUARDIAN_AT ? DOMAINS_WIDTH : Math.max(FIELD_WIDTH, 2 * HALF_FIELD_WIDTH + WOOD_WIDTH * thickness((depth - WOOD_FROM) / (WOOD_TO - WOOD_FROM), 0.5));
  const bands = groundBands(gridW, start, goalY, { width: (depth) => width(depth) * scale.factor, scale, sway: 1.5 });
  const rows = start.y - goalY;
  // To the one side past the guardian, and over to the other by the end.
  const lean = (depth: number) => (depth < LEAN_FROM ? -Math.max(0, 1 - (LEAN_FROM - depth) / 0.08) : -1 + (2 * (depth - LEAN_FROM)) / (1 - LEAN_FROM));
  for (const band of bands) {
    const aside = Math.round(side * LEAN * scale.factor * lean((start.y - band.y) / rows));
    band.left = clamp(band.left + aside, 1, gridW - 2);
    band.right = clamp(band.right + aside, 1, gridW - 2);
  }

  const walkable = makeGrid(gridW, gridH);
  paintBands(walkable, bands);

  const midY = start.y - Math.round(rows * (GUARDIAN_AT + 0.03 * Math.random()));
  return {
    walkable,
    start,
    goal: { x: landmarkOnRow(walkable, gridW, goalY)!, y: goalY },
    mid: { x: landmarkOnRow(walkable, gridW, midY, 0.06)!, y: midY },
    regionColor: makeColorGrid(gridW, gridH),
    biomeOverride: makeColorGrid(gridW, gridH),
    featureCores: [],
    punch: (map) => plantWood(map, scale) && plantHedge(map, scale, side),
    finish: (map) => longestStraight(map) <= MOST_STRAIGHT && areDegenerate(map) && areApart(map),
  };
}

function areDegenerate({ regionColor, mid }: GeneratedMap): boolean {
  return [regionColor.slice(0, mid.y), regionColor.slice(mid.y)].every((half) => {
    const [left, right] = [LEFT_COLOR, RIGHT_COLOR].map((state) => half.flat().filter((tint) => tint === state).length);
    return Math.min(left, right) >= LEAST_SHARE * Math.max(left, right);
  });
}

// Whether no tile of the one state lies beside one of the other, so that a wall stands between them everywhere.
function areApart({ regionColor }: GeneratedMap): boolean {
  const differ = (a: number | null, b: number | null | undefined) => a !== null && b !== null && b !== undefined && a !== b;
  return regionColor.every((row, y) => row.every((tint, x) => !differ(tint, row[x + 1]) && !differ(tint, regionColor[y + 1]?.[x])));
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
  let from = start.y - Math.round(rows * (WOOD_FROM + 0.03 * Math.random()));
  let to = start.y - Math.round(rows * (WOOD_TO - 0.03 * Math.random()));
  // Where a tile of the wood may stand on a row, with a field on either side: between the
  // shores of this row and of the rows beside it. Next to the pass and to the guardian's
  // headlands there can be no such place, and there the wood ends sooner.
  const roomOn = (y: number): [number, number] => {
    let left = 0;
    let right = walkable[0].length - 1;
    for (let dy = -MIN_SEGMENT_WIDTH; dy <= MIN_SEGMENT_WIDTH; dy++) {
      left = Math.max(left, walkable[y + dy].indexOf(true));
      right = Math.min(right, walkable[y + dy].lastIndexOf(true));
    }
    const keep = Math.max(MIN_SEGMENT_WIDTH, Math.min(scale.tiles(HALF_FIELD_MIN), Math.floor((right - left) / 2 - 1)));
    return [left + keep, right - keep];
  };
  const none = (y: number) => {
    const [lo, hi] = roomOn(y);
    return hi < lo;
  };
  while (from > to && none(from)) from--;
  while (to < from && none(to)) to++;
  const length = from - to;
  if (length < rows * WOOD_LEAST) return false;
  const sway = meander(length, 15 * scale.factor);
  const sides = [meander(length, 7 * scale.factor), meander(length, 7 * scale.factor)];
  // Where along it the wood is thickest, so one end closes later than the other.
  const swell = 0.42 + 0.16 * Math.random();
  const wood: { y: number; left: number; right: number }[] = [];

  for (let i = 0; i <= length; i++) {
    const y = from - i;
    const [lo, hi] = roomOn(y);
    if (hi < lo) return false;
    const t = i / length;
    const half = (scale.tiles(WOOD_WIDTH) / 2) * thickness(t, swell);
    const middle = (lo + hi) / 2 + WOOD_WINDS * scale.factor * sway(i);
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

// The hedge between the two domains. It is laid along a slanted line that bends a little,
// and a gap is a stretch of the line where nothing stands and nothing is tinted, so the two
// tints never touch. A small field may have no room for a line, and then another is tried.
function plantHedge(map: GeneratedMap, scale: WorldScale, side: number): boolean {
  for (let i = 0; i < HEDGE_TRIES; i++) if (layHedge(map, scale, side)) return true;
  return false;
}

function layHedge({ walkable, start, goal, mid, regionColor }: GeneratedMap, scale: WorldScale, side: number): boolean {
  const f = scale.factor;
  const gridW = walkable[0].length;
  const rows = start.y - goal.y;
  const south = start.y - Math.round(rows * HEDGE_FROM);
  const north = start.y - Math.round(rows * HEDGE_TO);
  const long = south - north;
  const slant = (side * HEDGE_SLANT * f) / long;
  // Its middle is the middle of the field on that row.
  const row = walkable[Math.round((south + north) / 2)];
  const middle = (row.indexOf(true) + row.lastIndexOf(true)) / 2;
  const bend = meander(long, 13 * f);
  const thick = [meander(long, 6 * f), meander(long, 6 * f)];
  const lineAt = (y: number) => middle + slant * ((south + north) / 2 - y) + 1.2 * f * bend(south - y);
  // How far a tile beside the line is from it, for one tile across the row.
  const across = 1 / Math.hypot(1, slant);
  const gapRows = Math.max(3, GAP_TILES * f * across);
  const count = Math.min(GAPS, Math.floor((long - PIECE_ROWS) / (gapRows + PIECE_ROWS)));
  const gaps = Array.from({ length: count }, (_, k) => south - (long * (k + 1 + 0.3 * (Math.random() - 0.5))) / (count + 1));

  const held = new Uint8Array(gridW * walkable.length);
  const tint = new Int32Array(held.length);
  for (let y = north; y <= south; y++) {
    const open = gaps.some((at) => Math.abs(y - at) < gapRows / 2);
    const [left, right] = [0, 1].map((k) => Math.max(0.8, HEDGE_HALF * f * (1 + 0.35 * thick[k](south - y))) / across);
    const line = lineAt(y);
    for (let x = 1; x < gridW - 1; x++) if (!open && x >= line - left && x <= line + right) held[y * gridW + x] = 1;
    walkable[y].forEach((on, x) => {
      if (on && (!open || Math.abs(x - line) > 0.75)) tint[y * gridW + x] = x < line ? LEFT_COLOR : RIGHT_COLOR;
    });
  }
  closeNotches(held, gridW);
  for (let i = 0; i < held.length; i++) {
    if (!held[i]) continue;
    const x = i % gridW;
    const y = (i - x) / gridW;
    // Room to walk on every side of it, and before the clearing of the guardian.
    for (let d = -MIN_SEGMENT_WIDTH; d <= MIN_SEGMENT_WIDTH; d++) {
      if (!walkable[y][x + d] && !held[i + d]) return false;
      if (!walkable[y + d][x] && !held[i + d * gridW]) return false;
    }
    for (const [dx, dy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) if (!walkable[y + dy][x + dx] && !held[i + dy * gridW + dx]) return false;
    if (inGlade(mid, scale, x, y, 2)) return false;
  }
  held.forEach((on, i) => {
    if (on) walkable[Math.floor(i / gridW)][i % gridW] = false;
    else if (tint[i]) regionColor[Math.floor(i / gridW)][i % gridW] = tint[i];
  });
  return true;
}
