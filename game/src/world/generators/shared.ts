// Shared plumbing every per-world map generator (world1.ts .. world10.ts,
// fallback.ts) builds on: grid helpers, the shores of a field (groundBands,
// two banks that wind independently), the toolkit that punches a world's
// features into the ground (punchIslands, blobIsland, placeIsland), and the
// post-generation passes mapgen.ts's generateWorldMap runs uniformly on
// every world's output -- the headlands that force the guardian chokepoint
// (invariant B), the valley mouths at both ends, deriving encounter rows, and
// scattering qumatessence tokens -- so an individual generator only has to
// produce a walkable shape plus a `mid` point roughly on its own spine, not
// prove connectivity or place rewards itself.
//
// Deliberately Math.random()-only, no Phaser import -- keeps this testable
// from a plain Node script (game/scripts/mapgen-check.mjs) the same way
// data/tokens.ts (which this module also imports) already is.

import { pickTokenValue } from '../../data/tokens';
import { BASE_GRID_H, WORLD_SIZE_PRESETS, gridDimsFor } from '../../data/settings';

export interface GridPoint {
  x: number;
  y: number;
}

// An impassable feature a generator built its shape around, as the terrain
// receives it: the centre tile the feature is drawn at, and the radius of
// the disc that was punched for it, in tiles (0 for a single-tile feature
// such as one of the Periodic Desert's palms). The radius comes from
// the generator rather than being measured off the finished grid, for the
// same reason the core does: a blocked disc and an ordinary pinch of
// corridor look alike from the outside.
export interface FeatureCore extends GridPoint {
  radius: number;
}

// The one multiplicative factor the Lab's Settings station's world-size knob
// (data/settings.ts's WORLD_SIZE_PRESETS) turns into an actual map: every
// length a generator is written in -- corridor widths, branch lengths, spiral
// radii, the number of rows a stretch runs for -- goes through `tiles()`
// before it reaches the grid, so a world keeps its shape at every size and
// changes only how big it is.
//
// Two kinds of number deliberately do NOT go through it:
//
//  - Anything that is a *count* rather than a length (how many Voronoi
//    domains, how many defect patches, how many vortices). A count held fixed
//    while the lengths grow is what makes the bigger world the same picture
//    rather than a busier one.
//  - A periodic motif's own period: World 2's unit cell and World 6's magnon
//    wavelength are physical lengths of the material, not of the map, so a
//    bigger crystal is more unit cells at the same lattice constant, not a
//    stretched one.
export interface WorldScale {
  factor: number;
  // A length in tiles, scaled and rounded, never below `min` -- which
  // defaults to the 2-tile floor invariant A puts under every walkable
  // segment (DESIGN.md §2), since a width is the common case and a width
  // scaled below 2 is a corridor a single spawn can cork.
  tiles(n: number, min?: number): number;
}

export const MIN_SEGMENT_WIDTH = 2;

export function worldScale(factor: number): WorldScale {
  return {
    factor,
    tiles: (n: number, min: number = MIN_SEGMENT_WIDTH) => Math.max(min, Math.round(n * factor)),
  };
}

// The scale a map already on the grid was built at, recovered from its own
// dimensions -- for a saved map restored after the setting has since been
// changed (OverworldScene.restoreMap), where the grid in hand, not the
// current setting, is what the pass geometry has to agree with.
export function scaleOfGrid(gridH: number): WorldScale {
  const preset = WORLD_SIZE_PRESETS.find(({ factor }) => [false, true].some((roomy) => gridDimsFor(factor, roomy).h === gridH));
  return worldScale(preset?.factor ?? gridH / BASE_GRID_H);
}

export interface CorridorRow {
  y: number;
  left: number;
  right: number;
}

// Per-tile optional decoration the rendering side (OverworldScene.drawWorld)
// consumes on top of the plain walkable/off-path look: a tile's entry is a
// hex color or null (no override). `regionColor` tints a tile (world 1's two
// half-fields, world 3's domains, world 6's sea); `biomeOverride` instead swaps which world's whole biome table
// (art/biomes.ts) a tile renders with (world 9's borrowed-look defect
// patches, entry is a world number, not a color, but reuses the same
// nullable-grid shape).
export type NullableNumberGrid = (number | null)[][];

// What one per-world generator (world1.ts .. world10.ts) hands back to
// mapgen.ts -- everything about *that world's own shape*. `tokens`/`rows`
// are deliberately absent here: mapgen.ts derives both centrally from the
// final walkable grid after the shared chokepoint pass runs, so a generator
// never has to reason about encounter-row sampling or token placement itself.
export interface GeneratedMap {
  walkable: boolean[][];
  start: GridPoint;
  goal: GridPoint;
  mid: GridPoint;
  regionColor: NullableNumberGrid;
  biomeOverride: NullableNumberGrid;
  // Impassable tiles the generator deliberately built its shape around, which
  // the world's own off-path material draws its one named feature on: the
  // Vortex Glacier's pits (scenes/overworld/terrain/materials/ice.ts) and the
  // Screened Lakes' local moments (materials/bog.ts). A core is a *known*
  // structure rather than something a renderer could recognise by looking: a
  // blocked tile with a walkable ring is what a lot of ordinary corridor
  // pinches also look like, so inferring it from the neighbourhood puts
  // features where there are none and misses the ones the world is named for.
  // Worlds 2, 5 and 8 are the generators that place them; World 10 inherits
  // World 5's list along with its shape, and simply never draws anything at
  // them, its surround being a different material. Each carries the radius
  // it was punched at, which is how the Vortex Glacier draws a whole vortex
  // across the pit rather than a mark on its centre tile.
  featureCores: FeatureCore[];
  // Which bulk domain each tile belongs to, where the shape is a partition
  // into domains (world 3's): what its finishing step parts into bulk phases
  // and colours.
  domains?: number[][];
  // Whether the ground is a network whose own ends already lead into the passes
  // (World 7's islands): the passes then shape their throats and leave the
  // ground behind them whole.
  network?: boolean;
  // How the ground opens from the passes, where the shape has a way of its own: over how
  // much of the usual depth, and along which curve, 1 for a straight funnel and less for a blunt
  // end, on the left and on the right, which change sides at the pass if `turned`. And how far the two headlands at the guardian's row grow, as a share of the usual.
  ends?: { over: [number, number]; curve: [number, number]; turned?: boolean };
  headlands?: number;
  // Punches this shape's own features into the ground. Run by mapgen.ts once
  // the shared passes have shaped the two mouths and the headlands, so that
  // the clearance a feature keeps is kept against the ground as it will be
  // walked, and no pass ever cuts into a feature. Answers false when a feature
  // the shape cannot be without found no room, and the map is rolled again.
  punch?: (map: GeneratedMap, scale: WorldScale) => boolean;
  // This shape's own last step, run by mapgen.ts on the finished grid, once
  // the shared passes have opened and blocked their tiles: what a generator
  // says about a tile (sea, or which domain's bulk) has to agree with whether
  // the player can walk it in the end. It travels with the shape rather than
  // with the world number, so World 10 gets it with whatever shape it
  // borrows. Answers false for a map that cannot be finished, which is rolled
  // again.
  finish?: (map: GeneratedMap, scale: WorldScale) => boolean;
}

export function makeGrid(gridW: number, gridH: number): boolean[][] {
  return Array.from({ length: gridH }, () => Array(gridW).fill(false));
}

export function makeNumberGrid(gridW: number, gridH: number): number[][] {
  return Array.from({ length: gridH }, () => Array(gridW).fill(0));
}

export function makeColorGrid(gridW: number, gridH: number): NullableNumberGrid {
  return Array.from({ length: gridH }, () => Array(gridW).fill(null));
}

// The ground as one flat array: 1 on walkable tiles, 0 on impassable ones and 2
// past every edge of the grid, so that a search may step from any tile to its
// neighbours, `i + 1`, `i - 1`, `i + w` and `i - w`, without asking where the
// grid ends. The rows are one longer than the grid's and there is one more
// above and one below. The searches below take one that is already at hand as
// their last argument.
export interface FlatGround {
  tiles: Uint8Array;
  w: number;
  at: (x: number, y: number) => number;
  point: (i: number) => GridPoint;
}

export function flatGround(walkable: boolean[][], gridW: number, gridH: number): FlatGround {
  const w = gridW + 1;
  const tiles = new Uint8Array(w * (gridH + 2)).fill(2);
  for (let y = 0; y < gridH; y++) {
    const row = walkable[y];
    for (let x = 0; x < gridW; x++) tiles[(y + 1) * w + x] = row[x] ? 1 : 0;
  }
  return { tiles, w, at: (x, y) => (y + 1) * w + x, point: (i) => ({ x: i % w, y: Math.floor(i / w) - 1 }) };
}

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

export function inBounds(x: number, y: number, gridW: number, gridH: number): boolean {
  return x >= 0 && x < gridW && y >= 0 && y < gridH;
}

export function shuffled<T>(arr: T[]): T[] {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Draws one at random of what a list still holds from position `k` on, and moves
// it there: the first few steps of a shuffle, for when a few are all one needs.
function drawFrom<T>(arr: T[], k: number): T {
  const pick = k + Math.floor(Math.random() * (arr.length - k));
  const drawn = arr[pick];
  arr[pick] = arr[k];
  arr[k] = drawn;
  return drawn;
}

// A smooth random curve in [-1, 1] over [0, length]: what a shore, a ridge or a
// winding road is drawn with. It swings from one side to the other about every
// half `wavelength`, and both how far and how soon it turns are random, so no
// two bends are alike and none is evenly spaced from the next. Mostly it turns
// back, and now and then it keeps on.
export function meander(length: number, wavelength: number): (at: number) => number {
  const at: number[] = [];
  const value: number[] = [];
  let side = Math.random() < 0.5 ? -1 : 1;
  for (let p = -wavelength * Math.random(); at.length < 2 || at[at.length - 2] < length; p += (wavelength / 2) * (0.6 + 0.8 * Math.random())) {
    at.push(p);
    value.push(side * (0.35 + 0.65 * Math.random()));
    if (Math.random() < 0.8) side = -side;
  }
  return (x: number) => {
    let k = 1;
    while (k < at.length - 1 && at[k] < x) k++;
    const t = clamp((x - at[k - 1]) / (at[k] - at[k - 1]), 0, 1);
    return value[k - 1] + (value[k] - value[k - 1]) * (0.5 - 0.5 * Math.cos(Math.PI * t));
  };
}

// One shore: how far it stands out from its mean line, in tiles, at each point
// along it. Slow bends carry smaller bights, both lengths of the map, and a
// large world gets a third set a few tiles long, so that the piece of shore in
// the picture is never a straight line however big the world is.
const BEND_ROWS = 17;
const BEND_TILES = 1.9;
const BIGHT_ROWS = 6.5;
const BIGHT_TILES = 1.05;
export function shoreline(length: number, scale: WorldScale, bends = 1, bights = 1): (at: number) => number {
  const f = scale.factor;
  const parts = [
    { curve: meander(length, BEND_ROWS * f), size: BEND_TILES * f * bends },
    { curve: meander(length, BIGHT_ROWS * f), size: BIGHT_TILES * f * bights },
  ];
  if (f > 1.5) parts.push({ curve: meander(length, BIGHT_ROWS), size: BIGHT_TILES * bights });
  return (at) => parts.reduce((sum, { curve, size }) => sum + size * curve(at), 0);
}

// One row of a field: its two outermost walkable tiles.
export interface GroundBand {
  y: number;
  left: number;
  right: number;
}

export interface GroundOptions {
  // The mean width in tiles, already scaled, at a depth into the world: 0 on
  // the start row and 1 on the goal row.
  width: (depth: number) => number;
  scale: WorldScale;
  // How far the middle of the field swings to either side, in tiles at Meso.
  sway?: number;
  // How much of the slow bends and of the bights each shore takes.
  left?: { bends: number; bights: number };
  right?: { bends: number; bights: number };
}

// How much impassable ground stays beyond a field on either side of the grid,
// so that a shore bends back before the grid ends it in a straight line.
const FIELD_MARGIN = 1;
const FIELD_SWAY = 3;
const FIELD_SWAY_ROWS = 30;
// The least part of its mean width a field keeps where both shores come in.
const FIELD_NARROWEST = 0.68;

// The ground of a world that is a field, one band per row from `start` north to
// `goalY`. The middle of it swings slowly, and the two shores wind about that
// each on its own, so the field breathes: a bay on one side answers nothing on
// the other. Not painted yet, so that a generator can read or adjust it first.
export function groundBands(gridW: number, start: GridPoint, goalY: number, opts: GroundOptions): GroundBand[] {
  const { scale } = opts;
  const rows = start.y - goalY + 1;
  const f = scale.factor;
  const sway = meander(rows, FIELD_SWAY_ROWS * f);
  const shores = [opts.left, opts.right].map((o) => shoreline(rows, scale, o?.bends, o?.bights));
  const lo = FIELD_MARGIN;
  const hi = gridW - 1 - FIELD_MARGIN;
  // Eased off over the last tiles before the margin instead of cut there.
  const ease = 1.5 * f;
  const keepOff = (x: number) => (x >= lo + ease ? x : lo + ease * Math.exp((x - lo - ease) / ease));

  return Array.from({ length: rows }, (_, i) => {
    const width = opts.width(rows > 1 ? i / (rows - 1) : 0);
    const middle = (gridW - 1) / 2 + (opts.sway ?? FIELD_SWAY) * f * sway(i);
    let left = keepOff(middle - (width - 1) / 2 - shores[0](i));
    let right = gridW - 1 - keepOff(gridW - 1 - (middle + (width - 1) / 2 + shores[1](i)));
    const short = Math.max(MIN_SEGMENT_WIDTH, width * FIELD_NARROWEST) - (right - left + 1);
    if (short > 0) {
      left -= short / 2;
      right += short / 2;
    }
    return { y: start.y - i, left: clamp(Math.round(left), lo, hi), right: clamp(Math.round(right), lo, hi) };
  });
}

export function paintBands(walkable: boolean[][], bands: GroundBand[]) {
  for (const { y, left, right } of bands) for (let x = left; x <= right; x++) walkable[y][x] = true;
}

// Punches impassable islands into ground that has already been painted -- the
// shape half of every world whose ground is a place rather than a route. The
// world paints a wide field first, then hands this a list of candidate
// islands; what survives is that world's feature (a palm, a vortex pit,
// a rock stack, a lagoon) standing *in* the floor, with the floor still open
// around it.
//
// `clearance` is the walkable gap that must remain on every side of an island,
// in tiles, and it is the whole reason this is one shared pass rather than
// per-world placement code. An island is accepted only if every tile within
// that distance of it is currently walkable, which is checked against the grid
// as it stands -- so the same one rule holds an island off the field's own
// edge, off the previous island, and off anything else already punched. At the
// default it leaves invariant A's 2-tile floor under every aisle the islands
// make between them, which is what stops a field of features from closing into
// single-file gaps a spawn could cork.
//
// A candidate that doesn't fit is dropped rather than moved: a world asks for
// more islands than it needs and takes the ones its own ground had room for,
// which keeps placement declarative and keeps a crowded field from pushing
// features somewhere the world didn't mean them to be. Each candidate lists
// its own core tile first, and that is what comes back for `featureCores`.
export function punchIslands(
  walkable: boolean[][],
  gridW: number,
  gridH: number,
  candidates: GridPoint[][],
  clearance: number = MIN_SEGMENT_WIDTH
): GridPoint[] {
  const cores: GridPoint[] = [];
  for (const island of candidates) {
    if (!island.length || !islandFits(walkable, gridW, gridH, island, clearance)) continue;
    for (const tile of island) walkable[tile.y][tile.x] = false;
    cores.push(island[0]);
  }
  return cores;
}

// One island's tiles as a filled disc, centre first -- the shape of a hole that
// is round by its physics (a vortex pit).
export function discIsland(centerX: number, centerY: number, radius: number): GridPoint[] {
  const tiles: GridPoint[] = [{ x: centerX, y: centerY }];
  const reach = Math.floor(radius);
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      if ((dx === 0 && dy === 0) || dx * dx + dy * dy > radius * radius) continue;
      tiles.push({ x: centerX + dx, y: centerY + dy });
    }
  }
  return tiles;
}

// An island as nature leaves one: longer than it is wide, turned some way, with
// an uneven rim. `radius` is that of the disc of the same area, `stretch` the
// ratio of its two axes and `turn` the angle of the long one. The tiles are
// relative to its centre, which comes first and always has its four neighbours,
// and `core` is the radius of the largest disc around that centre which lies
// wholly inside: what a FeatureCore may promise the renderer.
export function blobIsland(radius: number, stretch: number, turn: number): { tiles: GridPoint[]; core: number } {
  const long = radius * Math.sqrt(stretch);
  const short = radius / Math.sqrt(stretch);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const waves = [2, 3, 4, 5].map((k) => ({ k, size: (0.34 * (0.4 + 0.6 * Math.random())) / k, phase: 2 * Math.PI * Math.random() }));
  const uneven = waves.reduce((sum, { size }) => sum + size, 0);
  const inside = (x: number, y: number) => {
    const u = (x * cos + y * sin) / long;
    const v = (y * cos - x * sin) / short;
    const out = Math.sqrt(u * u + v * v);
    // Only between the rim's least and greatest reach does its shape matter.
    if (out <= 1 - uneven) return true;
    if (out > 1 + uneven) return false;
    const angle = Math.atan2(v, u);
    let rim = 1;
    for (const { k, size, phase } of waves) rim += size * Math.cos(k * angle + phase);
    return out <= rim;
  };

  // A square around the centre, with a margin for the notches to close into.
  const reach = Math.ceil(long * (1 + uneven)) + 1;
  const side = 2 * reach + 1;
  const held = new Uint8Array(side * side);
  const at = (x: number, y: number) => (y + reach) * side + x + reach;
  let [x0, x1, y0, y1] = [-1, 1, -1, 1];
  for (let y = 1 - reach; y < reach; y++) {
    for (let x = 1 - reach; x < reach; x++) {
      if (Math.abs(x) + Math.abs(y) > 1 && !inside(x, y)) continue;
      held[at(x, y)] = 1;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  // On so few tiles a small blob can come out a plain rectangle, so most of its
  // corners are worn off.
  for (const x of [x0, x1]) for (const y of [y0, y1]) if (Math.random() < 0.8) held[at(x, y)] = 0;
  closeNotches(held, side);

  const tiles: GridPoint[] = [{ x: 0, y: 0 }];
  let nearest = reach * reach;
  for (let y = 1 - reach; y < reach; y++) {
    for (let x = 1 - reach; x < reach; x++) {
      if (!held[at(x, y)]) nearest = Math.min(nearest, x * x + y * y);
      else if (x || y) tiles.push({ x, y });
    }
  }
  return { tiles, core: Math.ceil(Math.sqrt(nearest)) - 1 };
}

// A long, narrow island: a line of `length` tiles along `turn` that bends to either side by up
// to `bend`, and `half` tiles thick to each side of it at a share t of its length. The tiles are
// relative to its middle, which comes first.
export function streakIsland(length: number, turn: number, bend: number, half: (t: number) => number): GridPoint[] {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const curve = meander(length, length * 1.3);
  const steps = Math.ceil(2 * length);
  const line = Array.from({ length: steps + 1 }, (_, k) => {
    const t = k / steps;
    const [u, v] = [(t - 0.5) * length, bend * (curve(t * length) - curve(length / 2))];
    return { x: u * cos - v * sin, y: u * sin + v * cos, r: Math.max(0.75, half(t)) };
  });
  const reach = Math.ceil(length / 2 + 2 * bend + Math.max(...line.map(({ r }) => r))) + 2;
  const side = 2 * reach + 1;
  const held = new Uint8Array(side * side);
  for (const { x, y, r } of line) {
    for (let ty = Math.ceil(y - r); ty <= y + r; ty++) {
      for (let tx = Math.ceil(x - r); tx <= x + r; tx++) if (Math.hypot(tx - x, ty - y) <= r) held[(ty + reach) * side + tx + reach] = 1;
    }
  }
  held[reach * side + reach] = 1;
  closeNotches(held, side);
  const tiles: GridPoint[] = [{ x: 0, y: 0 }];
  held.forEach((on, i) => {
    const t = { x: (i % side) - reach, y: Math.floor(i / side) - reach };
    if (on && (t.x || t.y)) tiles.push(t);
  });
  return tiles;
}

// Takes the tiles of an island, given relative to its middle, out of the ground, for a bay that
// reaches in from beyond the shore.
export function cutBay(walkable: boolean[][], at: GridPoint, tiles: GridPoint[]) {
  for (const t of tiles) {
    const row = walkable[at.y + t.y];
    if (row?.[at.x + t.x]) row[at.x + t.x] = false;
  }
}

// Fills the notches in the rim of an island, given as the tiles it holds on a
// grid (`y * gridW + x`), with none of them on the grid's own edge: a tile beside
// it that no walkable block of two by two could hold is part of it, or the ground
// there would be a single tile wide.
export function closeNotches(held: Uint8Array, gridW: number) {
  const block = (i: number) => !(held[i] | held[i + 1] | held[i + gridW] | held[i + gridW + 1]);
  const rim: number[] = [];
  const close = (i: number) => {
    if (held[i] || block(i) || block(i - 1) || block(i - gridW) || block(i - gridW - 1)) return;
    // The tiles around it are looked at again from there.
    held[i] = 1;
    rim.push(i);
  };
  for (let i = 0; i < held.length; i++) if (held[i] && !(held[i + 1] & held[i - 1] & held[i + gridW] & held[i - gridW])) rim.push(i);
  for (let k = 0; k < rim.length; k++) {
    const i = rim[k];
    close(i + 1);
    close(i - 1);
    close(i + gridW);
    close(i - gridW);
  }
}

// Where an island may lie: `free` holds 1 for every tile (`y * gridW + x`) with
// nothing impassable, nor the grid's edge, within `clearance` of it, a square
// around it. A generator makes one for its punch pass, and placeIsland keeps it
// up to date with every island it adds.
export interface Room {
  walkable: boolean[][];
  clearance: number;
  free: Uint8Array;
}

// Nothing is placed in the guardian's clearing.
export function roomFor({ walkable, mid }: GeneratedMap, scale: WorldScale, clearance: number = MIN_SEGMENT_WIDTH): Room {
  const gridH = walkable.length;
  const gridW = walkable[0].length;
  const across = 2 * clearance + 1;
  const free = new Uint8Array(gridW * gridH);
  // How many rows in a row, up to this one, are open that far to both sides.
  const down = new Int32Array(gridW);
  for (let y = 0; y < gridH; y++) {
    let run = 0;
    for (let x = 0; x < gridW + clearance; x++) {
      run = x < gridW && walkable[y][x] ? run + 1 : 0;
      const middle = x - clearance;
      if (middle < 0) continue;
      down[middle] = run >= across ? down[middle] + 1 : 0;
      if (down[middle] >= across) free[(y - clearance) * gridW + middle] = 1;
    }
  }
  const reach = gladeHalf(scale) + 1;
  for (let y = Math.max(0, mid.y - reach); y <= Math.min(gridH - 1, mid.y + reach); y++) {
    for (let x = Math.max(0, mid.x - reach); x <= Math.min(gridW - 1, mid.x + reach); x++) if (inGlade(mid, scale, x, y, 1)) free[y * gridW + x] = 0;
  }
  return { walkable, clearance, free };
}

// Punches one island, given by its tiles relative to its centre, at a random
// place where there is room for it, and answers with that place. `accept` says
// which centres the world wants it at. Null when the ground has no room for it
// anywhere, for a world to offer something smaller.
const PLACES_TRIED = 60;
export function placeIsland(room: Room, tiles: GridPoint[], accept: (x: number, y: number) => boolean): GridPoint | null {
  const { walkable, clearance, free } = room;
  const gridH = walkable.length;
  const gridW = walkable[0].length;
  let [x0, x1, y0, y1] = [0, 0, 0, 0];
  for (const t of tiles) {
    x0 = Math.min(x0, t.x);
    x1 = Math.max(x1, t.x);
    y0 = Math.min(y0, t.y);
    y1 = Math.max(y1, t.y);
  }
  const places: number[] = [];
  for (let y = -y0; y < gridH - y1; y++) for (let x = -x0; x < gridW - x1; x++) if (free[y * gridW + x] && accept(x, y)) places.push(y * gridW + x);
  const steps = tiles.map((t) => t.y * gridW + t.x);
  // A good many at random, and where the ground has little room to spare the
  // rest as they come.
  let place = -1;
  for (let k = 0; k < places.length && place < 0; k++) {
    if (k < PLACES_TRIED) drawFrom(places, k);
    if (steps.every((step) => free[places[k] + step])) place = places[k];
  }
  if (place < 0) return null;

  const at = { x: place % gridW, y: Math.floor(place / gridW) };
  for (const t of tiles) {
    const [x, y] = [at.x + t.x, at.y + t.y];
    walkable[y][x] = false;
    for (let row = y - clearance; row <= y + clearance; row++) free.fill(0, row * gridW + x - clearance, row * gridW + x + clearance + 1);
  }
  return at;
}

function islandFits(walkable: boolean[][], gridW: number, gridH: number, island: GridPoint[], clearance: number): boolean {
  const own = new Set(island.map((t) => t.y * gridW + t.x));
  for (const tile of island) {
    if (!walkable[tile.y]?.[tile.x]) return false;
    for (let dy = -clearance; dy <= clearance; dy++) {
      for (let dx = -clearance; dx <= clearance; dx++) {
        const x = tile.x + dx;
        const y = tile.y + dy;
        if (!inBounds(x, y, gridW, gridH)) return false;
        if (!walkable[y][x] && !own.has(y * gridW + x)) return false;
      }
    }
  }
  return true;
}

// Where on a row a landmark (`goal`, `mid`) stands: on the widest walkable run
// of the finished ground, a little off its middle, since a pass or a narrows is
// seldom halfway between two shores. `spread` is how far off, as a part of the
// run; what is left on the short side always holds the three tiles of a gap.
export function landmarkOnRow(walkable: boolean[][], gridW: number, y: number, spread = 0.2): number | null {
  if (y < 0 || y >= walkable.length) return null;
  let bestLeft = -1;
  let bestRight = -2;
  let runStart = -1;
  for (let x = 0; x <= gridW; x++) {
    if (x < gridW && walkable[y][x]) {
      if (runStart === -1) runStart = x;
      continue;
    }
    if (runStart === -1) continue;
    if (x - 1 - runStart > bestRight - bestLeft) {
      bestLeft = runStart;
      bestRight = x - 1;
    }
    runStart = -1;
  }
  if (bestRight < bestLeft) return null;
  const middle = (bestLeft + bestRight) / 2;
  const x = Math.round(middle + (2 * Math.random() - 1) * spread * (bestRight - bestLeft));
  return bestRight - bestLeft < 4 ? Math.round(middle) : clamp(x, bestLeft + 2, bestRight - 2);
}

// Derives one CorridorRow per occupied grid row from the *final* walkable
// grid, after every shape-specific pass (including the chokepoint force)
// has already run -- so encounter placement always lands on an actually
// walkable tile regardless of how exotic that world's shape is. A row with
// more than one disjoint walkable run (a split branch, a ladder's several
// lanes, a domain boundary crossing itself) still yields exactly one entry,
// picked at random weighted by run length, matching the existing "one wild
// encounter roll per corridor row, not per tile, so density stays roughly
// constant regardless of width" rule -- multiple entries per row would
// multiply that density for exactly the worlds with genuine alternate
// routes, the opposite of what that rule wants. A run one tile wide is no
// place for a wild (DESIGN.md §2), so it is never the one picked, and a row
// with nothing wider has no entry.
//
// A wider grid has more ground on a row, and `offers` is how many entries a row gives on
// average, so that the wilds stand as dense on it as on the narrow one: at 1.4 two rows
// of five give two.
//
// Where the ground parts into roads, each road is offered its share on every stretch of a
// few rows, so that none comes out empty and none crowded: consecutive draws
// are spread evenly between 0 and 1 (steps of the golden ratio from a random start), and each
// alone is as random as any.
const GOLDEN = 0.6180339887;
export function deriveRows(walkable: boolean[][], gridW: number, gridH: number, offers = 1): CorridorRow[] {
  const rows: CorridorRow[] = [];
  let draw = Math.random();
  let due = Math.random();
  for (let y = 0; y < gridH; y++) {
    let runs: { left: number; right: number }[] = [];
    let runStart = -1;
    for (let x = 0; x < gridW; x++) {
      if (walkable[y][x]) {
        if (runStart === -1) runStart = x;
      } else if (runStart !== -1) {
        runs.push({ left: runStart, right: x - 1 });
        runStart = -1;
      }
    }
    if (runStart !== -1) runs.push({ left: runStart, right: gridW - 1 });
    runs = runs.filter((run) => run.right - run.left + 1 >= MIN_SEGMENT_WIDTH);
    if (runs.length === 0) continue;

    const totalLen = runs.reduce((s, r) => s + (r.right - r.left + 1), 0);
    for (due += offers; due >= 1; due--) {
      draw = (draw + GOLDEN) % 1;
      let r = draw * totalLen;
      let chosen = runs[0];
      for (const run of runs) {
        const len = run.right - run.left + 1;
        if (r < len) {
          chosen = run;
          break;
        }
        r -= len;
      }
      rows.push({ y, ...chosen });
    }
  }
  return rows;
}

// How many steps longer than the shortest way from `start` to `goal` the way by
// a tile has to be for the tile to count as a detour, at Meso.
const DETOUR_STEPS = 8;
// How many places of that kind there have to be for each pickup, so that they are
// not heaped in the one bay a map happens to have.
const DETOUR_CHOICE = 3;

// The ground that lies off the way: every tile that costs a player on the road
// from `start` to `goal` a detour to visit, wherever the shape has it -- a side
// limb, a bay, the far side of a lake, the lane not taken. It is where a pickup
// belongs, both in the first scatter below and in OverworldScene's refills,
// since walking out of one's way has to pay (DESIGN.md §7). Measured in steps
// walked rather than in tiles from some line, so a tile that any of the shortest
// ways passes is no detour however far to a side it lies.
export function detourGround(walkable: boolean[][], gridW: number, gridH: number, start: GridPoint, goal: GridPoint, scale: WorldScale, ground = flatGround(walkable, gridW, gridH)): boolean[][] {
  const from = stepsFrom(ground, start);
  const to = stepsFrom(ground, goal);
  const least = from[ground.at(goal.x, goal.y)] + scale.tiles(DETOUR_STEPS);
  const detour = makeGrid(gridW, gridH);
  for (let y = 0; y < gridH; y++) {
    for (let x = 0; x < gridW; x++) {
      const i = ground.at(x, y);
      if (from[i] >= 0 && from[i] + to[i] >= least) detour[y][x] = true;
    }
  }
  return detour;
}

// The steps from one tile to every other, -1 where there is no way.
function stepsFrom({ tiles, w, at }: FlatGround, from: GridPoint): Int32Array {
  const steps = new Int32Array(tiles.length).fill(-1);
  const queue = [at(from.x, from.y)];
  steps[queue[0]] = 0;
  const around = [1, -1, w, -w];
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k];
    for (const step of around) {
      const n = i + step;
      if (tiles[n] !== 1 || steps[n] >= 0) continue;
      steps[n] = steps[i] + 1;
      queue.push(n);
    }
  }
  return steps;
}

// Scatters `count` qumatessence tokens across the walkable grid, on the ground
// that is a detour (detourGround) where the shape has enough of it and anywhere
// otherwise. `exclude` are the landmarks (start, goal, mid), which should read
// as landmarks and not as pickup spots.
export function scatterTokens(
  walkable: boolean[][],
  gridW: number,
  gridH: number,
  world: number,
  exclude: GridPoint[],
  count: number,
  excludeRows: Set<number>,
  detour: boolean[][]
): number[][] {
  const tokens = makeNumberGrid(gridW, gridH);
  const aside: number[] = [];
  const all: number[] = [];
  const landmarks = new Set(exclude.map((p) => p.y * gridW + p.x));
  for (let y = 0; y < gridH; y++) {
    if (excludeRows.has(y)) continue;
    for (let x = 0; x < gridW; x++) {
      if (!walkable[y][x] || landmarks.has(y * gridW + x)) continue;
      all.push(y * gridW + x);
      if (detour[y][x]) aside.push(y * gridW + x);
    }
  }
  const pool = aside.length >= DETOUR_CHOICE * count ? aside : all;
  for (let k = 0; k < Math.min(count, pool.length); k++) {
    const i = drawFrom(pool, k);
    tokens[Math.floor(i / gridW)][i % gridW] = pickTokenValue(world);
  }
  return tokens;
}

// Makes the guardian's place: a round clearing about `mid`, the only way across
// its row -- invariant B (DESIGN.md §2/CODEMAP.md's mapgen section). Since
// `goal.y` sits strictly north of `start.y` for every world and movement is
// single-step 4-connected (OverworldScene.tryMove), any path between them
// must cross every row value in between at least once, `mid.y` included;
// closing that entire row except the clearing leaves the clearing as the only
// crossing, regardless of whatever the rest of that world's shape looks like.
// Run once, centrally, after every per-world generator returns, rather than
// proven per-shape. The land rises to a hill under it
// (scenes/overworld/terrain/relief.ts), and the guardian stands on the top.
//
// The guardian's row is the crest of two headlands that reach in from the
// shores: at the clearing each is that one row, and toward its root it grows to
// both sides, north and south each by its own amount and with its own bights,
// so the two never mirror each other and neither is a wall. In the worlds
// whose surround is water, ice, lava or air it is two bays instead.
//
// The clearing is the same at every world size but the smallest, like the pass
// throat: it is one place, and what makes it one is that it is small next to the
// world it stands in.
const GLADE_HALF_WIDTH = 3;
export const gladeHalf = (scale: WorldScale) => Math.min(GLADE_HALF_WIDTH, scale.tiles(GLADE_HALF_WIDTH));
export const gladeWidth = (scale: WorldScale) => 2 * gladeHalf(scale) + 1;
// Whether a tile lies in the clearing, or within `margin` tiles of it.
export const inGlade = (mid: GridPoint, scale: WorldScale, x: number, y: number, margin = 0) => Math.hypot(x - mid.x, y - mid.y) <= gladeHalf(scale) + 0.4 + margin;

// How far a headland grows to one side of its crest at the root, in tiles at
// Meso.
const HEADLAND_MIN = 2;
const HEADLAND_MAX = 4.4;
export function openGlade(map: GeneratedMap, scale: WorldScale) {
  const { walkable, mid, start, goal, domains, headlands = 1 } = map;
  const gridW = walkable[0].length;
  const f = scale.factor;
  const open = gladeHalf(scale);
  // Where the ground is a seam between two domains it is only a few
  // tiles wide, and may run away from it at any angle, so the headlands leave it room.
  const point = domains ? scale.tiles(4) : 0;
  for (const side of [-1, 1]) {
    const tip = mid.x + side * (open + 1);
    const length = side < 0 ? tip + 1 : gridW - tip;
    // The root is where the ground beside the crest ends.
    let root = 1;
    for (let d = 0; d < length; d++) {
      for (let dy = -scale.tiles(2); dy <= scale.tiles(2); dy++) if (walkable[mid.y + dy]?.[tip + side * d]) root = d + 1;
    }
    for (const [dir, end] of [[-1, goal], [1, start]] as [number, GridPoint][]) {
      const most = Math.floor((Math.abs(end.y - mid.y) - 1) / 2);
      const size = headlands * (HEADLAND_MIN + (HEADLAND_MAX - HEADLAND_MIN) * Math.random()) * f;
      const flare = 0.7 + 0.7 * Math.random();
      const bights = meander(length, BIGHT_ROWS * Math.min(f, 1.5));
      for (let d = 0; d < length; d++) {
        const grown = d < point ? 0 : size * Math.min(1.2, d / root) ** flare + 0.8 * bights(d) * Math.min(1, d / 3);
        const thick = clamp(Math.round(grown), 0, most);
        for (let t = 0; t <= thick; t++) walkable[mid.y + dir * t][tip + side * d] = false;
      }
    }
  }
  for (let y = mid.y - open; y <= mid.y + open; y++) {
    if (y <= goal.y + THROAT_ROWS || y >= start.y - THROAT_ROWS) continue;
    for (let x = Math.max(0, mid.x - open); x <= Math.min(gridW - 1, mid.x + open); x++) if (inGlade(mid, scale, x, y)) walkable[y][x] = true;
  }
}

// Every tile connected to `from`, marked by its index in the flat ground, with
// the tiles in `blocked` taken out of the ground first -- the shared primitive
// the ordinary start->goal sanity check, the chokepoint verification and
// reachableGround below are built from.
function floodFrom({ tiles, w, at }: FlatGround, from: GridPoint, blocked: GridPoint[] = []): Uint8Array {
  const seen = new Uint8Array(tiles.length);
  for (const { x, y } of blocked) seen[at(x, y)] = 2;
  const stack: number[] = [];
  const visit = (i: number) => {
    if (tiles[i] !== 1 || seen[i]) return;
    seen[i] = 1;
    stack.push(i);
  };
  visit(at(from.x, from.y));
  while (stack.length) {
    const i = stack.pop()!;
    visit(i + 1);
    visit(i - 1);
    visit(i + w);
    visit(i - w);
  }
  return seen;
}

export function reachable(walkable: boolean[][], gridW: number, gridH: number, from: GridPoint, to: GridPoint, blocked?: GridPoint[], ground = flatGround(walkable, gridW, gridH)): boolean {
  return floodFrom(ground, from, blocked)[ground.at(to.x, to.y)] === 1;
}

// The walkable ground actually connected to `from`, as a grid rather than
// the yes/no `reachable` above answers. A world whose shape is a network of
// branches (world 3's domain walls, world 7's braid) can end up with whole
// branches severed from the route by `openGlade`'s row wall, and
// anything placed on one of those is scenery the player can see and never
// walk to. Every placer -- generateWorldMap's own encounter-row/qumatessence
// scatter, and OverworldScene's respawns -- takes its candidates from this
// rather than from the raw walkable grid, which stays whole so the severed
// ground is still drawn as terrain.
export function reachableGround(walkable: boolean[][], gridW: number, gridH: number, from: GridPoint, ground = flatGround(walkable, gridW, gridH)): boolean[][] {
  const seen = floodFrom(ground, from);
  return walkable.map((row, y) => row.map((_, x) => seen[ground.at(x, y)] === 1));
}

// Finds the walkable tile closest (Manhattan) to `from` -- a full grid scan
// rather than a ring-search outward, since the grid is small and this only
// runs a handful of times per map generation (world3.ts connecting a fixed
// point into a network that doesn't already touch it).
export function nearestWalkable(walkable: boolean[][], gridW: number, gridH: number, from: GridPoint): GridPoint | null {
  let best: GridPoint | null = null;
  let bestDist = Infinity;
  for (let y = 0; y < gridH; y++) {
    for (let x = 0; x < gridW; x++) {
      if (!walkable[y][x]) continue;
      const d = Math.abs(x - from.x) + Math.abs(y - from.y);
      if (d < bestDist) {
        bestDist = d;
        best = { x, y };
      }
    }
  }
  return best;
}

// Opens a road `thickness` tiles wide from one point to another, over the rows
// `top`..`bottom` only. It leaves and arrives northward or southward and swings
// across in between, as a road does. How two points end up connected (and at
// invariant A's own width) whatever irregular ground lies around them: world3.ts
// splices its landmarks into the domain walls with it, and the pass mouths
// below are joined to the ground behind them.
export function carveRoad(walkable: boolean[][], from: GridPoint, to: GridPoint, thickness: number, top: number, bottom: number) {
  const gridW = walkable[0].length;
  const steps = 2 * (Math.abs(to.x - from.x) + Math.abs(to.y - from.y)) + 1;
  const back = Math.floor((thickness - 1) / 2);
  for (let k = 0; k <= steps; k++) {
    const t = k / steps;
    const x = Math.round(from.x + (to.x - from.x) * t * t * (3 - 2 * t)) - back;
    const y = Math.round(from.y + (to.y - from.y) * t) - back;
    for (let yy = Math.max(top, y); yy <= Math.min(bottom, y + thickness - 1); yy++) {
      for (let xx = Math.max(0, x); xx <= Math.min(gridW - 1, x + thickness - 1); xx++) walkable[yy][xx] = true;
    }
  }
}

// Closes ground too thin to walk on and tidies what the passes above left: a
// walkable tile that lies in no walkable block of two by two (invariant A), a
// scrap of ground nothing leads to, and a hole of a few tiles that no
// generator asked for. The guardian's row and the two throats are left as they
// are, since those must not open.
export function tidyGround({ walkable, start, goal, mid }: GeneratedMap, scale: WorldScale) {
  const gridH = walkable.length;
  const gridW = walkable[0].length;
  const scrap = scale.tiles(4) ** 2;
  const { tiles, w, at, point } = flatGround(walkable, gridW, gridH);
  const around = [1, -1, w, -w];
  // One connected piece of open or of blocked tiles, marked in `seen`.
  const pieceFrom = (first: number, seen: Uint8Array): number[] => {
    const piece = [first];
    seen[first] = 1;
    for (let k = 0; k < piece.length; k++) {
      for (const step of around) {
        const n = piece[k] + step;
        if (seen[n] || tiles[n] !== tiles[first]) continue;
        seen[n] = 1;
        piece.push(n);
      }
    }
    return piece;
  };

  // The surround reaches the grid's edge, and going round it first leaves only
  // the holes.
  let seen: Uint8Array = new Uint8Array(tiles.length);
  const edge = (i: number) => tiles[i] === 0 && !seen[i] && pieceFrom(i, seen);
  for (let x = 0; x < gridW; x++) [0, gridH - 1].forEach((y) => edge(at(x, y)));
  for (let y = 0; y < gridH; y++) [0, gridW - 1].forEach((x) => edge(at(x, y)));
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] !== 0 || seen[i]) continue;
    const hole = pieceFrom(i, seen);
    const kept = (y: number) => y === mid.y || y < goal.y + THROAT_ROWS || y > start.y - THROAT_ROWS;
    if (hole.length <= 4 * scale.factor && !hole.some((t) => kept(point(t).y))) for (const t of hole) tiles[t] = 1;
  }

  const wide = new Uint8Array(tiles.length);
  for (let i = 0; i < tiles.length - w; i++) {
    if (tiles[i] === 1 && tiles[i + 1] === 1 && tiles[i + w] === 1 && tiles[i + w + 1] === 1) wide[i] = wide[i + 1] = wide[i + w] = wide[i + w + 1] = 1;
  }
  for (let i = 0; i < tiles.length; i++) if (tiles[i] === 1 && !wide[i]) tiles[i] = 0;

  seen = floodFrom({ tiles, w, at, point }, start);
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] !== 1 || seen[i]) continue;
    const ground = pieceFrom(i, seen);
    if (ground.length < scrap) for (const t of ground) tiles[t] = 0;
  }
  for (let y = 0; y < gridH; y++) for (let x = 0; x < gridW; x++) walkable[y][x] = tiles[at(x, y)] === 1;
}

// Both ends of every world are the same piece of geography seen twice: the
// corridor narrows into a pass at the goal, and the next world opens with the
// mouth of that same pass widening out. World N's start is world N-1's exit,
// so if the player leaves through a chokepoint they have to arrive in one --
// otherwise the seam contradicts itself. Both ends are shaped here, from the
// same taper, which is what keeps them one joint rather than two worlds'
// independently-drawn edges.
//
// The narrowing is permanent geography, not staging: it is there before the
// rival is beaten and after. What changes with the gate is what can be seen
// through the pass, not whether the pass exists.
//
// World 1's *backward* exit is deliberately not one of these. It leads to the
// Lab, which is not a place (WORLDS.md section 4) -- every geographic boundary
// in the game narrows into a pass, and the single non-geographic one never
// narrows and stands empty. That asymmetry is the point and is left alone here.
// The throat itself is one width at every world size. A pass is a doorway
// between two worlds, not a feature of either, and it is the same doorway
// walked twice -- so it is exactly as wide whether the world behind it is
// Nano or Macro. It is also load-bearing beyond its own look: the gate the
// player steps through, the boss preview seen through it and the sign board
// beside it are all placed off this number (OverworldScene), and widening it
// would move all three.
export const PASS_HALF_WIDTH = 1;
// How many rows the throat holds that width for: its own row and the one the
// prompt and the board of the pass stand on (OverworldScene's gateAtPlayer).
const THROAT_ROWS = 2;
// The mouth the taper opens out to where the ground behind it gives no width
// of its own, which is a piece of the world rather than of the doorway, so it
// scales with the world's own corridors.
const BASE_PASS_OPEN_HALF_WIDTH = 6;
// How many rows a mouth takes to open, at each end, where the world gives it
// room. Also the depth of the wild-suppression zone (passZoneRows).
const BASE_PASS_ROWS = 6;

function passRows(scale: WorldScale): number {
  return scale.tiles(BASE_PASS_ROWS);
}

// The rows kept between a pass mouth and the guardian's row, which the road
// that joins the mouth to the ground behind it (taperPass below) may reach
// into.
function passClearance(scale: WorldScale): number {
  return Math.max(scale.tiles(2), gladeHalf(scale) + 1);
}

// How deep a taper may actually cut, which is however much of PASS_ROWS fits
// between the throat and the guardian's row. The guardian's chokepoint and
// the pass are two different pieces of geography and must not land on the
// same row: the taper runs after openGlade and would overwrite its row,
// leaving a world whose every route no longer goes through its guardian.
// A guardian that stands near one end gets a shorter taper rather than a broken invariant.
// The clearance is more than one row: the road that joins the mouth to the
// ground behind it runs a row past the taper's last, and re-opening tiles on
// the guardian's row would break the chokepoint just as surely as tapering
// over it.
function passDepth(throat: GridPoint, mid: GridPoint, scale: WorldScale): number {
  return Math.max(0, Math.min(passRows(scale), Math.abs(mid.y - throat.y) - passClearance(scale)));
}

// Narrows the ground into the pass over the last rows before the goal.
export function narrowGoalPass(map: GeneratedMap, scale: WorldScale) {
  taperPass(map, map.goal, 1, scale);
}

// The same taper mirrored at the entry row, so the world opens as a mouth
// widening out of the pass the player just walked through.
export function openStartMouth(map: GeneratedMap, scale: WorldScale) {
  taperPass(map, map.start, -1, scale);
}

// The road to the world before this one: the entry throat carried on through
// the rows behind the start to the grid's near edge, so that the ground runs out
// of the bottom of the picture. Left blocked, those rows end it in a cliff at the
// player's back, and a world reached on foot looks like an island. The road that
// runs on past the goal is the same thing at the other end. Nothing spawns here
// (passZoneRows counts every row behind the start as pass). The road keeps the
// throat's width and winds by a tile to either side, holding each line for two
// rows at least and with the start's own column always on it.
export function carryEntryRoad({ walkable, start }: GeneratedMap) {
  const wind = meander(walkable.length - start.y, 10);
  let off = 0;
  for (let y = start.y + 1; y < walkable.length; y++) {
    if ((y - start.y) % 2 === 0 && y < walkable.length - 1) off += clamp(clamp(Math.round(1.4 * wind(y - start.y)), -PASS_HALF_WIDTH, PASS_HALF_WIDTH) - off, -1, 1);
    for (let dx = -PASS_HALF_WIDTH; dx <= PASS_HALF_WIDTH; dx++) walkable[y][start.x + off + dx] = true;
  }
}

// `inward` points from the throat toward the world's interior: +1 at the
// goal (which sits at the grid's north edge, so the interior is south), -1 at
// the start.
//
// The mouth is a valley's: past the throat each shore falls back to the edge
// of the ground behind it over its own number of rows and along its own curve,
// one soon and the other late, with a bight or a point on the way. Only tiles
// outside the two shores are closed, so it can narrow any shape a generator
// produced without knowing anything about that shape. What that cannot
// guarantee is that ground lies between them: a corridor arriving well off to
// one side would be severed, so a road from the throat to the nearest ground
// behind the mouth is opened explicitly.
function taperPass(map: GeneratedMap, throat: GridPoint, inward: number, scale: WorldScale) {
  const { walkable, mid, network, ends } = map;
  const gridW = walkable[0].length;
  const depth = passDepth(throat, mid, scale);
  if (depth < THROAT_ROWS) return;
  const furthest = Math.abs(mid.y - throat.y) - passClearance(scale);
  const openHalf = scale.tiles(BASE_PASS_OPEN_HALF_WIDTH);

  for (const side of [-1, 1]) {
    const hand = +(side * (ends?.turned ? -inward : 1) > 0);
    const opensOver = network ? THROAT_ROWS : clamp((ends?.over[hand] ?? 1) * depth * (0.8 + 0.7 * Math.random()), THROAT_ROWS, furthest);
    const curve = ends ? ends.curve[hand] * (0.8 + 0.4 * Math.random()) : 0.6 + 0.9 * Math.random();
    const bights = meander(opensOver, BIGHT_ROWS * Math.min(scale.factor, 1.5));
    for (let i = 0; i < opensOver; i++) {
      const row = walkable[throat.y + inward * i];
      let edge = PASS_HALF_WIDTH;
      for (let half = PASS_HALF_WIDTH; half <= (ends ? gridW : 1.6 * openHalf); half++) if (row[throat.x + side * half]) edge = half;
      if (edge === PASS_HALF_WIDTH) edge = openHalf;
      const t = clamp((i - THROAT_ROWS + 1) / (opensOver - THROAT_ROWS + 1), 0, 1);
      const open = t ** curve;
      const bight = 0.9 * Math.min(2, scale.factor) * bights(i) * Math.min(1, 4 * t * (1 - t));
      const half = i < THROAT_ROWS ? PASS_HALF_WIDTH : Math.max(PASS_HALF_WIDTH, Math.round(PASS_HALF_WIDTH + (edge - PASS_HALF_WIDTH) * open + bight));
      for (let x = throat.x + side * (half + 1); x >= 0 && x < gridW; x += side) row[x] = false;
    }
  }
  for (let i = 0; i < THROAT_ROWS; i++) {
    for (let dx = -PASS_HALF_WIDTH; dx <= PASS_HALF_WIDTH; dx++) walkable[throat.y + inward * i][throat.x + dx] = true;
  }

  const from = throat.y + inward * THROAT_ROWS;
  const joinY = throat.y + inward * depth;
  const anchor = nearestWalkableOnRow(walkable, gridW, joinY, throat.x);
  if (anchor == null) return;
  const rows = [from, joinY + inward].sort((a, b) => a - b);
  carveRoad(walkable, { x: throat.x, y: from }, { x: anchor, y: joinY }, 2 * PASS_HALF_WIDTH + 1, rows[0], rows[1]);
}

export function nearestWalkableOnRow(walkable: boolean[][], gridW: number, y: number, nearX: number): number | null {
  let best: number | null = null;
  for (let x = 0; x < gridW; x++) {
    if (!walkable[y]?.[x]) continue;
    if (best == null || Math.abs(x - nearX) < Math.abs(best - nearX)) best = x;
  }
  return best;
}

// The rows nothing may spawn on. A pass is a deliberate exception to the rule
// that no walkable segment is ever narrower than 2 tiles -- that rule exists
// so a tile-bound spawn can never fill the route -- so the exception is only
// safe if the narrowed rows are kept clear of everything that spawns on a
// tile: wild encounters and qumatessence alike. Both ends are covered, since
// a throat at the entry is exactly as narrow as one at the goal. Every row
// behind the start tile counts as pass as well: the road carried on through
// them (carryEntryRoad) shows the way back and offers no ground.
export function passZoneRows(start: GridPoint, goal: GridPoint, mid: GridPoint, scale: WorldScale, gridH: number): Set<number> {
  const rows = new Set<number>();
  for (let i = 0; i < passDepth(goal, mid, scale); i++) rows.add(goal.y + i);
  for (let i = 0; i < passDepth(start, mid, scale); i++) rows.add(start.y - i);
  for (let y = start.y + 1; y < gridH; y++) rows.add(y);
  // And the middle of the guardian's clearing, which is the guardian's.
  for (let y = mid.y - 1; y <= mid.y + 1; y++) rows.add(y);
  return rows;
}

// Invariant B's own check: with the clearing's own tiles on the guardian's row
// removed from the walkable set, start must NOT be able to reach goal --
// confirming openGlade's clearing really is the sole crossing (and catching the rare
// case where the gap itself ended up disconnected from the rest of that
// world's shape, which the retry loop in mapgen.ts handles).
export function verifyChokepoint(walkable: boolean[][], gridW: number, gridH: number, start: GridPoint, goal: GridPoint, mid: GridPoint, ground = flatGround(walkable, gridW, gridH)): boolean {
  const across = [mid];
  for (const side of [-1, 1]) for (let x = mid.x + side; walkable[mid.y][x]; x += side) across.push({ x, y: mid.y });
  return !reachable(walkable, gridW, gridH, start, goal, across, ground);
}

// Every tile strictly between `from` and `to` that no route can avoid: take
// one away and the two are cut apart. Outside the passes and the guardian's
// own tile there may be none of these (invariant A), since a wild standing on
// one cannot be walked around. The width of a row does not show them: two
// wide rows that overlap on a single column are a one-tile crossing.
//
// Any such tile lies on every route, so on the one route found here, and it is
// enough to walk that route once: the ground beside it is flooded from each
// step in turn, and where nothing flooded so far touches the route further on
// than the next step, the next step is a tile everything has to use. Every
// tile is flooded once, so this costs one pass over the grid. Null where there
// is no route at all.
export function unavoidableTiles(walkable: boolean[][], gridW: number, gridH: number, from: GridPoint, to: GridPoint, ground = flatGround(walkable, gridW, gridH)): GridPoint[] | null {
  const { tiles, w, at, point } = ground;
  const steps = [1, -1, w, -w];
  const startAt = at(from.x, from.y);
  const goalAt = at(to.x, to.y);
  const cameFrom = new Int32Array(tiles.length).fill(-1);
  cameFrom[startAt] = startAt;
  const queue = [startAt];
  for (let k = 0; k < queue.length && cameFrom[goalAt] < 0; k++) {
    for (const step of steps) {
      const n = queue[k] + step;
      if (tiles[n] !== 1 || cameFrom[n] >= 0) continue;
      cameFrom[n] = queue[k];
      queue.push(n);
    }
  }
  if (cameFrom[goalAt] < 0) return null;

  const route = [goalAt];
  while (route[route.length - 1] !== startAt) route.push(cameFrom[route[route.length - 1]]);
  route.reverse();
  const stepOf = new Int32Array(tiles.length).fill(-1);
  route.forEach((i, step) => (stepOf[i] = step));

  const flooded = new Uint8Array(tiles.length);
  const forced: GridPoint[] = [];
  let furthest = 0;
  for (let step = 0; step < route.length - 2; step++) {
    const stack = [route[step]];
    while (stack.length) {
      const i = stack.pop()!;
      for (const across of steps) {
        const n = i + across;
        if (tiles[n] !== 1) continue;
        if (stepOf[n] >= 0) furthest = Math.max(furthest, stepOf[n]);
        else if (!flooded[n]) {
          flooded[n] = 1;
          stack.push(n);
        }
      }
    }
    if (furthest === step + 1) forced.push(point(route[step + 1]));
  }
  return forced;
}
