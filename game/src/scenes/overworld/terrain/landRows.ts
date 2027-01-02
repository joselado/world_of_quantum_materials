import type { WallTheme } from '../../../art/biomes';
import { blend } from '../../../art/colors';
import { MAX_OFFSET } from '../../../art/contours';
import type { ContourPoint, TileContour } from '../../../art/contours';
import { FastGraphics } from '../../../art/fastGraphics';
import { LANE_PX } from '../../../art/perspective';
import { earcut, triangulate } from '../../../art/shapes';
import { isSeaTint } from '../../../world/generators/world6';
import { DRAW_DISTANCE_TILES, TILE_SCALE, gridW, groundAt, laneClipAt, projectStanding } from '../projection';
import { BANKS, facesOf } from './bank';
import type { EdgeFace } from './bank';
import { borderAt, borderKind, isOpen, openRows, rowAt, seaShare } from './border';
import { GLOW_ALPHA, GLOW_HALF_WIDTH, LINE_HALF_WIDTH } from './borders';
import { isShore } from './coast';
import type { CoastLine } from './coast';
import { LandWriter, Layer, Look, OVER_ALL, SEEN_TILES, orderAt } from './landMesh';
import type { LandLayer, Piece } from './landMesh';
import { TERRAIN_MATERIALS } from './materials';
import { networkAhead } from './materials/consuming';
import { KEPT_CUT, STRATA_TILES, rockOfRow } from './materials/canyon';
import type { RockInk } from './materials/canyon';
import { eachPool, isDry, liquidsAt } from './materials/pools';
import { offPathKindOf } from './plan';
import { highGroundOf, reliefInView, sample } from './relief';
import type { Relief } from './relief';
import { floorColor, forgetRowColors, groundColors, offPathColor, rowGround } from './rowColor';
import { SIZE_TO, eachStandingPoint, setStandingFront, sizeAt, takeComes, takeSway } from './standing';
import { VARIETIES, varietyOf, varietyX, varietyY } from './variety';
import type { AccentDraw, AccentTile, PhaseBorder, TerrainPlan, TerrainTile, TerrainView } from './types';

// The land, row by row, as the triangles the graphics card keeps (landMesh.ts).
// A row is built when it is about to come into view, and then only placed.
//
// Everything beside the road lies a step lower than the road does, by the
// height of the world's bank (bank.ts), so the road stands above the land and
// the water, and the near side of a pool hides what lies under it.
//
// A row has a ground, which is one for all distances, and what stands on it,
// which is recorded from its material at a few sizes: a material draws more of
// an object the larger it stands, and what is more grows in little by little.

const TILE_PX = TILE_SCALE * LANE_PX;
// From this many tiles ahead an object that stands upright is a recording. What
// is nearer can stand in front of the player's crystal, so it is drawn by its
// material on every frame, which lets one see the crystal through it.
export const NEAR_TILES = 0.7;
// The sizes an object is recorded at (standing.ts): up to how far ahead each is shown, and
// the distance it is recorded at. A nearer row shows the first of them without what
// stands upright.
const SIZES = [2.4, 7, 17].map((at, i) => ({ to: SIZE_TO[i], at }));
// The canyon's rock is the same from the middle size on, so it has no nearest one.
const sizeOf = (view: TerrainView, gy: number, size: number) => (size === 0 && isOpen(view, gy) ? 1 : size);
const RIM_ALPHA = 0.3;
const FADE_ALPHA = 0.34;
const RIM_PX = 0.8;

interface Ground extends Piece {
  // The part of its solid vertices that is a liquid.
  liquid: [number, number];
}

interface Stand extends Piece {
  from: number;
  // The canyon's rock, which is drawn whole at every distance.
  rock: boolean;
  // Per column from `from` on, where the solid part of its objects begins, its
  // shadows, and the rest of its objects, and one more for where the last ends.
  // Before the first of the solids is what the row has at every distance: what is
  // solid and lies flat, like an islet, and the blocks.
  solids: Int32Array;
  shadows: Int32Array;
  others: Int32Array;
}

// What is built of one land.
interface Built {
  plan: TerrainPlan;
  playerColor: number;
  grounds: Map<number, Ground>;
  stands: Map<number, Stand>;
}
// The land in view, and the one before it: a fight is drawn on a land of its own,
// and after it the player is back on the old one.
const lands: Built[] = [];
let on: LandLayer | null = null;
// Takes note of them, and gives back what puts them there again.
export function keepLands(): () => void {
  const kept = [...lands];
  return () => void lands.splice(0, lands.length, ...kept);
}
let grounds = new Map<number, Ground>();
let stands = new Map<number, Stand>();
let ink = new LandWriter();

export const dropOf = (theme: WallTheme): number => BANKS[theme]?.height ?? 0;

export function beginLand(view: TerrainView, layer: LandLayer) {
  const { plan, playerColor } = view;
  const known = lands.findIndex((land) => land.plan === plan && land.playerColor === playerColor);
  if (known === 0 && on === layer) return;
  const [land] = known < 0 ? [{ plan, playerColor, grounds: new Map(), stands: new Map() }] : lands.splice(known, 1);
  lands.unshift(land);
  lands.length = Math.min(lands.length, 2);
  ({ grounds, stands } = land);
  // A world and its arena are made of the same objects.
  const objects = `${view.world},${playerColor}`;
  if (objects !== recordedFor) recordings.clear();
  recordedFor = objects;
  on = layer;
  coming = null;
  ink.take(0);
  layer.dropLand();
  for (const piece of [...grounds.values(), ...stands.values()]) piece.at = -1;
}

// A row is built column by column, so that the work can rest between two of them.
type Build<T> = Generator<void, T, void>;
// The row that is being built ahead of its time.
interface Coming {
  build: Build<Piece | Stand>;
  done: (piece: Piece) => void;
}
let coming: Coming | null = null;
// How long the building goes on in one frame, in milliseconds.
const SLICE_MS = 1;

// Goes on with the coming row until it is done or `until` has passed.
function goOn(until: number): Piece | null {
  if (!coming) return null;
  relief = reliefInView()!;
  for (;;) {
    const step = coming.build.next();
    if (step.done) {
      coming.done(step.value);
      coming = null;
      return step.value;
    }
    if (performance.now() >= until) return null;
  }
}

function groundRow(view: TerrainView, gy: number): Ground {
  if (!grounds.has(gy)) goOn(Infinity);
  if (!grounds.has(gy)) {
    comeGround(view, gy);
    goOn(Infinity);
  }
  return grounds.get(gy)!;
}

function comeGround(view: TerrainView, gy: number) {
  coming = { build: buildGround(view, gy), done: (piece) => grounds.set(gy, piece as Ground) };
}

// `size` is one that the row has (`sizeOf`).
function comeStand(view: TerrainView, gy: number, size: number) {
  coming = { build: buildStand(view, gy, size), done: (piece) => stands.set(gy * 8 + size, piece as Stand) };
}

// Lays down the ground of a row: its land, its bank and its road, and the lines
// on them.
export function addGround(view: TerrainView, layer: LandLayer, gy: number) {
  const row = groundRow(view, gy);
  if (view.camY - gy > SEEN_TILES[0] && row.liquid[1] > row.liquid[0]) {
    const [from, to] = row.liquid;
    // What is solid is drawn from the last part to the first.
    layer.addLand(row, to, row.solid);
    layer.addLand(row, 0, from);
    layer.addLand(row, from, to, true);
  } else layer.addLand(row, 0, row.solid);
  layer.addLand(row, row.solid, row.end);
}

// Lays down what stands on a row, first the shadows of all of it.
export function addStanding(view: TerrainView, layer: LandLayer, gy: number) {
  const ahead = view.camY - gy;
  const row = standRow(view, gy, sizeOf(view, gy, sizeAt(ahead)));
  // An arch reaches over to the next pillar.
  const clip = laneClipAt(ahead) + (row.rock ? ROCK_REACH : 1);
  const last = row.shadows.length - 1;
  const a = Math.min(last, Math.max(0, Math.floor(view.camX - clip) - row.from));
  const b = Math.min(last, Math.max(0, Math.ceil(view.camX + clip) + 1 - row.from));
  // What stands a little farther than the middle of the row goes into the air before it.
  const thin = ahead > SEEN_TILES[0] - (row.rock ? ROCK_REACH / 2 : 0.5);
  layer.addLand(row, 0, row.solids[0], thin);
  layer.addLand(row, row.shadows[a], row.shadows[b]);
  if (ahead <= NEAR_TILES && !row.rock) return;
  layer.addLand(row, row.solids[a], row.solids[b], thin, row.rock);
  layer.addLand(row, row.others[a], row.others[b]);
}

function standRow(view: TerrainView, gy: number, size: number): Stand {
  const key = gy * 8 + size;
  if (!stands.has(key)) goOn(Infinity);
  if (!stands.has(key)) {
    comeStand(view, gy, size);
    goOn(Infinity);
  }
  return stands.get(key)!;
}

// Builds the rows `first` to `last` of a land that will come into view at once, while
// another one is still being drawn (battle/arenaLand.ts). It has an ink of its own, so
// that neither disturbs the other, and `beginLand` finds what there is of it.
export function* rowsAhead(view: TerrainView, first: number, last: number): Build<void> {
  const { plan, playerColor, camY } = view;
  const objects = `${view.world},${playerColor}`;
  if (objects !== recordedFor) {
    // The objects of the land in view are made anew after this, so that one goes first.
    if (on?.active) return;
    recordings.clear();
    recordedFor = objects;
  }
  const own = new LandWriter();
  const land: Built = { plan, playerColor, grounds: new Map(), stands: new Map() };
  lands.splice(1, 1, land);
  function* make<T extends Piece>(build: Build<T>): Build<T> {
    for (;;) {
      const usual = ink;
      ink = own;
      relief = reliefInView()!;
      const step = build.next();
      ink = usual;
      if (step.done) return step.value;
      yield;
    }
  }
  for (let gy = first; gy <= last; gy++) {
    const size = sizeOf(view, gy, sizeAt(camY - gy));
    land.grounds.set(gy, yield* make(buildGround(view, gy)));
    land.stands.set(gy * 8 + size, yield* make(buildStand(view, gy, size)));
  }
}

// Builds a little of the rows that will be wanted next, so that a step of
// walking never has to build one at once. What is wanted soonest comes first, and
// the sooner it is, the longer the building goes on in this frame.
const ROWS_AHEAD = 4;
let wasY = NaN;
let back = false;
export function prepareLand(view: TerrainView, layer: LandLayer, first: number, last: number) {
  const { camY } = view;
  if (camY !== wasY) {
    if (Math.floor(camY) !== Math.floor(wasY)) forgetFar(camY);
    back = camY > wasY;
    wasY = camY;
  }
  // How far the player has still to go until the coming row is needed, in tiles.
  let left = Infinity;
  let next: (() => void) | null = null;
  const want = (gy: number, wanted: number | null, until: number) => {
    const size = wanted === null ? null : sizeOf(view, gy, wanted);
    if (until >= left || (size === null ? grounds : stands).has(size === null ? gy : gy * 8 + size)) return;
    left = until;
    next = () => (size === null ? comeGround(view, gy) : comeStand(view, gy, size));
  };
  for (let k = 0; k < ROWS_AHEAD; k++) {
    if (back) {
      const near = last + 1 + k;
      if (near < view.plan.tiles.length) {
        const until = 1 + k - (camY % 1);
        want(near, null, until);
        want(near, 0, until);
      }
      for (let size = 1; size < SIZES.length; size++) {
        const gy = Math.ceil(camY - SIZES[size - 1].to) + k;
        want(gy, size, gy + SIZES[size - 1].to - camY);
      }
    } else {
      want(first - 1 - k, null, k + (camY % 1));
      want(first - 1 - k, SIZES.length - 1, k + (camY % 1));
      for (let size = 0; size < SIZES.length - 1; size++) {
        const gy = Math.ceil(camY - SIZES[size].to) - 1 - k;
        want(gy, size, camY - SIZES[size].to - gy);
      }
    }
  }
  if (!coming) (next as (() => void) | null)?.();
  if (!coming) return;
  const made = goOn(performance.now() + SLICE_MS * (left < 0.4 ? 3 : left < 1 ? 1.5 : 1));
  if (made) layer.keep(made);
}

// Rows far from the player are built again when they are wanted again: a large
// world would otherwise fill the memory of a phone.
const KEPT_ROWS = 44;
function forgetFar(camY: number) {
  for (const [gy, piece] of grounds) if (Math.abs(camY - piece.row) > KEPT_ROWS) grounds.delete(gy);
  for (const [key, piece] of stands) if (Math.abs(camY - piece.row) > KEPT_ROWS) stands.delete(key);
}

// The heights.
let relief: Relief;
const heightAt = (x: number, y: number) => sample(relief.height, relief, x, y);
const corner = (x: number, y: number) => (Math.min(relief.h - 1, Math.max(0, y - 0.5 - relief.y0)) * relief.w + Math.min(relief.w - 1, Math.max(0, x - 0.5 - relief.x0))) | 0;

export const solid = (color: number) => (color | 0xff000000) >>> 0;
// Never solid, so that it can go into the air.
const clear = (color: number, alpha: number) => ((color & 0xffffff) | (Math.min(254, Math.round(alpha * 255)) << 24)) >>> 0;
export function lit(color: number, light: number): number {
  const part = (at: number) => Math.min(255, Math.round(((color >> at) & 255) * light));
  return (0xff000000 | (part(16) << 16) | (part(8) << 8) | part(0)) >>> 0;
}

// The colour of the land beside the road at a height, before its light.
export function risenOn(view: TerrainView, gy: number, { high: own, highAt }: Relief): (color: number, height: number) => number {
  const border = borderAt(view, gy);
  const other = border && highGroundOf(border.biome.wallTheme);
  const high = border && (own !== null || other !== null) ? blend(own ?? view.biome.ground, other ?? border.biome.ground, border.share) : own;
  return (color, height) => (high !== null && height > 0 ? blend(color, high, Math.min(1, height / highAt)) : color);
}

// How many rows deep one sees in under the road: a bank of 0.6 tiles, 28 tiles ahead,
// hides 4.5 tiles of the ground behind it.
const UNDER_ROAD = 5;

function* buildGround(view: TerrainView, gy: number): Build<Ground> {
  forgetRowColors();
  const { plan } = view;
  const { wallTheme } = view.biome;
  const cols = gridW();
  const beyond = gy < plan.farEdgeRow;
  const row = rowAt(plan, gy);
  const traced = beyond ? undefined : plan.contours[gy];
  const roadRunsOn = !view.gate || view.gate.next !== null;
  const drop = dropOf(wallTheme);
  const reach = Math.ceil(laneClipAt(DRAW_DISTANCE_TILES));
  const isRoad = (tile: TerrainTile) => tile.kind === 'path' && (!beyond || roadRunsOn);
  const border = borderAt(view, gy);
  const risen = risenOn(view, gy, relief);
  const land = (x: number, y: number, color: number) => {
    const h = heightAt(x, y);
    ink.vertex(x, y, h - drop, lit(risen(color, h), sample(relief.light, relief, x, y)), Look.Ground);
  };
  const colors = (tile: TerrainTile, tint: number | null): [number, number] => {
    const [far, , near] = groundColors(view, tile, gy, false, tint, beyond ? 1 : tile.tintShare);
    return [far, near];
  };
  // Plain squares side by side, as one where they are level.
  const squares = (from: number, to: number, far: number, near: number, road: boolean, past: number) => {
    const { height, light } = relief;
    const level = (x: number) => Math.abs(height[corner(x, gy)]) + Math.abs(height[corner(x, gy + 1)]) < 1e-4;
    for (let x = from; x <= to; x++) {
      let end = x;
      if (!road && level(x) && level(x + 1)) while (end < to && level(end + 2)) end++;
      const at = (cx: number, cy: number, color: number, dy: number): [number, number, number, number] => {
        const k = corner(cx, cy);
        return [cx - 0.5, cy - 0.5 + dy, height[k] - (road ? 0 : drop), road ? solid(color) : lit(risen(color, height[k]), light[k])];
      };
      const [a, b, c, d] = [at(x, gy, far, 0), at(end + 1, gy, far, 0), at(end + 1, gy + 1, near, past), at(x, gy + 1, near, past)];
      for (const v of [a, d, c, a, c, b]) ink.vertex(...v, Look.Ground);
      x = end;
    }
  };
  // How much of `near` a point of the row has.
  const share = (y: number) => Math.min(1, Math.max(0, y - gy + 0.5));

  // Past the corner of a bank one looks some way in under the road, which at the far
  // edge of the grid is under the road that runs on. What is there lies under the
  // land of the rows round it.
  const foot = BANKS[wallTheme]?.foot;
  if (foot !== undefined && wallTheme !== 'canyon' && gy >= plan.farEdgeRow - UNDER_ROAD) {
    ink.order = orderAt(gy - 3, Layer.Land);
    const traces = Math.max(gy, plan.farEdgeRow);
    const edge = (x: number) => [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => plan.contours[traces + dy]?.[x + dx]));
    for (let x = 0; x < cols; x++) {
      if (!isRoad(row[x]) || !edge(x)) continue;
      const at = (dx: number, dy: number) => ink.vertex(x + dx, gy + dy, heightAt(x + dx, gy + dy) - drop, solid(foot), Look.Ground);
      for (const [dx, dy] of [[-0.5, -0.5], [-0.5, 0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, 0.5], [0.5, -0.5]]) at(dx, dy);
    }
  }
  ink.order = orderAt(gy, Layer.Land);
  // The nearest of the rows past the grid lies a little under the far edge
  // row, whose traced corners can draw back from the line between them.
  const past = gy === plan.farEdgeRow - 1 ? MAX_OFFSET : 0;
  const liquid: [number, number] = [0, 0];
  const coast = plan.coast && (plan.coast.crosses(gy) || plan.coast.north === gy < plan.coast.from) ? plan.coast : null;
  if (coast) {
    const sideOf = (x: number) => row[Math.min(cols - 1, Math.max(0, x))];
    // The one in the south is seen from no further than the south end of the grid.
    const wide = coast.north ? reach : Math.ceil(laneClipAt(Math.min(DRAW_DISTANCE_TILES, plan.tiles.length + 2 - gy)));
    for (let x = -wide; x <= cols + wide; x++) {
      if (x % 2 === 0) yield;
      const tile = sideOf(x);
      const inside = x >= 0 && x < cols;
      if (inside && isRoad(tile)) continue;
      const contour = inside ? (traced?.[x] ?? null) : null;
      const [far, near] = colors(tile, inside && tile.kind !== 'path' ? tile.regionTint : tile.marginTint);
      const put = (p: ContourPoint, color?: number) => land(p.x, p.y, color ?? (far === near ? far : blend(far, near, share(p.y))));
      const deep = coast.at(x, gy);
      const water = (p: ContourPoint, color: number) => ink.vertex(p.x, p.y, heightAt(p.x, p.y) - drop, color, Look.Mark, 0.8);
      // The open sea has no ground.
      if (!contour && deep < DEEP) continue;
      const outline = contour ? contour.outline : SQUARE.map(([dx, dy]) => ({ x: x + dx, y: gy + dy }));
      // Most tiles are land all over, and only the ones that an edge goes through are cut finely.
      if (deep > DRY) fill(outline, put);
      else for (const part of contour ? [outline] : shoreParts(x, gy, deep)) shore(view, coast, part, put, water);
      if (contour) fades(view, contour, gy, -drop, false);
    }
  } else if (!isOpen(view, gy)) {
    if (!beyond) tucks(view, plan, gy + 1, land);
    if (gy === plan.farEdgeRow) tucks(view, plan, gy, land);
    const [west, east] = [row[0], row[cols - 1]];
    squares(-reach, -1, ...colors(west, west.marginTint), false, past);
    for (let x = 0; x < cols; x++) {
      yield;
      const tile = row[x];
      if (isRoad(tile)) continue;
      const tint = tile.kind === 'path' ? tile.marginTint : tile.regionTint;
      const contour = traced?.[x] ?? null;
      const [far, near] = colors(tile, tint);
      if (contour) {
        fill(contour.outline, (p) => land(p.x, p.y, far === near ? far : blend(far, near, share(p.y))));
        fades(view, contour, gy, -drop, false);
        continue;
      }
      let end = x;
      while (end + 1 < cols && !traced?.[end + 1] && !isRoad(row[end + 1]) && row[end + 1].kind === tile.kind && row[end + 1].biome === tile.biome && row[end + 1].regionTint === tile.regionTint && row[end + 1].marginTint === tile.marginTint && row[end + 1].tintShare === tile.tintShare) end++;
      squares(x, end, far, near, false, past);
      x = end;
    }
    squares(cols, cols + reach, ...colors(east, east.marginTint), false, past);
    yield;
    liquid[0] = ink.solids;
    for (const of of liquidsAt(view, gy)) {
      eachPool(view, of, gy, -reach, cols + reach, (pts, color, air) => {
        for (let i = 2; i < pts.length; i++) for (const p of [pts[0], pts[i - 1], pts[i]]) ink.vertex(p.x, p.y, heightAt(p.x, p.y) - drop, solid(color), Look.Mark, air);
      });
    }
    liquid[1] = ink.solids;
    borders((beyond ? (roadRunsOn ? plan.borders?.besideRoad : plan.borders?.pastRoad) : plan.borders?.rows[gy]) ?? [], rowGround(view, row[0].biome, gy).path, beyond ? gy : 0, drop, 1 - (border?.share ?? 0));
    marks(plan, gy, false, drop);
    ends(view, gy, reach, row, land);
  }

  ink.order = roadOrder(view, gy);
  ink.road = true;
  for (let x = 0; x < cols; x++) {
    if (!isRoad(row[x])) continue;
    if (beyond && isOpen(view, gy)) continue;
    if (traced?.[x]) side(facesOf(traced[x]!, 1), wallTheme, view);
    // Past the grid the road runs straight on between straight sides.
    else if (beyond) side([-1, 1].filter((d) => !row[x + d] || !isRoad(row[x + d])).map((d) => ({ ax: x + d / 2, ay: gy - 0.5, bx: x + d / 2, by: gy + 0.5 + past, nx: d, ny: 0, light: 0.46 - 0.5 * d })), wallTheme, view);
  }
  for (let x = 0; x < cols; x++) {
    yield;
    const tile = row[x];
    if (!isRoad(tile)) continue;
    const contour = traced?.[x] ?? null;
    if (tile.tintSteps && !beyond) {
      const rg = rowGround(view, tile.biome, gy);
      for (const step of tile.tintSteps) fill(step.outline, (p) => ink.vertex(p.x, p.y, heightAt(p.x, p.y), solid(floorColor(tile, rg.path, step.share)), Look.Ground));
    } else {
      const [far, , near] = groundColors(view, tile, gy, true, null, beyond ? 1 : tile.tintShare);
      if (contour) {
        const [a, b] = [far, near];
        fill(contour.outline, (p) => ink.vertex(p.x, p.y, heightAt(p.x, p.y), solid(a === b ? a : blend(a, b, share(p.y))), Look.Ground));
      } else squares(x, x, far, near, true, past);
    }
    if (!contour) continue;
    fades(view, contour, gy, 0, true);
    rim(contour, blend(tile.biome.path, 0xffffff, 0.45));
  }
  marks(plan, gy, true, 0);
  ink.road = false;
  return { ...ink.take(gy), liquid };
}

// The ground of a tile where the land ends in the sea: the land's own, the beach, and in the
// water the foam along it and the shallows, which one sees through. What is deeper is left
// out (sea.ts).
interface ShoreTones {
  beach: number;
  wet: number;
  foam: number;
  shallow: number;
}
const SHORES: Partial<Record<WallTheme, ShoreTones>> = {
  forest: { beach: 0xc2b27c, wet: 0x8f8259, foam: 0xf4fcff, shallow: 0x62c6d2 },
  consuming: { beach: 0x33284c, wet: 0x1d1632, foam: 0xa9dcff, shallow: 0x3f86e0 },
};
// The same where the dark of the land is shown light (src/ultraquantum/look.ts).
const PALE_SHORE: ShoreTones = { beach: 0x2b2440, wet: 0x625a80, foam: 0x000000, shallow: 0x58507a };
const shoreOf = (theme: WallTheme, { look }: TerrainView): ShoreTones => (look?.held === 0 ? PALE_SHORE : SHORES[theme]!);
// The quarters of a tile, which are also the corners of one of them, in order.
const QUARTERS = [[-0.25, -0.25], [0.25, -0.25], [0.25, 0.25], [-0.25, 0.25]];
const SQUARE = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
const [WET, GREEN, FOAM_TO, SHALLOW_TO] = [0.3, 3, -0.12, -3.2];
// The step at the edge of the road is of sand where the land is not more than this.
const SAND = 3.6;
// A tile with its middle so far from the water is land all over, and one so far out is only sea.
export const [DRY, DEEP] = [GREEN + 1.2, SHALLOW_TO - 1];
// What is cut of a tile at the coast: all of it, or its quarters where an edge goes through.
export function shoreParts(x: number, y: number, deep: number): ContourPoint[][] {
  if (Math.abs(deep) > 1.2 && deep < GREEN - 1.2) return [SQUARE.map(([dx, dy]) => ({ x: x + dx, y: y + dy }))];
  return QUARTERS.map(([dx, dy]) => QUARTERS.map(([qx, qy]) => ({ x: x + dx + qx, y: y + dy + qy })));
}
export function shore(view: TerrainView, coast: CoastLine, outline: ContourPoint[], land: (p: ContourPoint, color?: number) => void, water: (p: ContourPoint, color: number) => void) {
  let [low, high] = [Infinity, -Infinity];
  const pts = outline.map(({ x, y }) => {
    const z = coast.at(x, y);
    low = Math.min(low, z);
    high = Math.max(high, z);
    return { x, y, z };
  });
  if (high <= SHALLOW_TO) return;
  const of = shoreOf(view.biome.wallTheme, view);
  const band = (from: number, to: number, use: (p: Deep) => void) => {
    if (high <= from || low >= to) return;
    const above = low < from ? cut(pts, from, 1) : pts;
    const part = high > to ? cut(above, to, -1) : above;
    for (let i = 2; i < part.length; i++) for (const p of [part[0], part[i - 1], part[i]]) use(p);
  };
  band(GREEN, Infinity, (p) => land(p));
  band(WET, GREEN, (p) => land(p, of.beach));
  band(0, WET, (p) => land(p, of.wet));
  band(FOAM_TO, 0, (p) => water(p, clear(of.foam, 0.85)));
  band(SHALLOW_TO, FOAM_TO, (p) => water(p, clear(of.shallow, 0.62 * Math.min(1, Math.max(0, 1 - p.z / SHALLOW_TO)) ** 1.5)));
}

// The part of a shape that lies above a level (`side` 1) or under it.
type Deep = ContourPoint & { z: number };
function cut(pts: Deep[], level: number, side: 1 | -1): Deep[] {
  const part: Deep[] = [];
  let a = pts[pts.length - 1];
  for (const b of pts) {
    const [da, db] = [side * (a.z - level), side * (b.z - level)];
    const t = da / (da - db);
    if (da > 0 !== db > 0) part.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: level });
    if (db > 0) part.push(b);
    a = b;
  }
  return part;
}

function fill(outline: ContourPoint[], use: (p: ContourPoint) => void) {
  const tris = outline.length > 4 ? (triangulate(outline) ?? earcut(outline)) : outline.length === 4 ? [0, 1, 2, 0, 2, 3] : [0, 1, 2];
  for (const i of tris) use(outline[i]);
}

// Where the road of a row lies in the order. Where the land beside it is open or is
// one drawing, the road lies over all of that. A canyon or a network seen from the
// world before lies behind the land of this one all the same, and so does its road.
export function roadOrder(view: TerrainView, gy: number): number {
  const { wallTheme } = view.biome;
  const own = orderAt(gy, Layer.Road);
  if (wallTheme === 'consuming' || (wallTheme === 'canyon' && isOpen(view, gy))) return own + OVER_ALL;
  if (isOpen(view, gy)) return orderAt(openRows(view)![1] + 1, Layer.Land) - 2;
  return networkAhead(view) && gy < view.plan.farEdgeRow ? orderAt(view.plan.farEdgeRow - 1, Layer.Standing) : own;
}

// The edges that run across the view and are no tile's: the rim from which one looks
// out over the canyon, and the shore where the sea ends. Each winds a little into the
// row beyond it.
const wind = (x: number, seed: number) => 0.34 + 0.2 * Math.sin(x * 0.62 + seed) + 0.1 * Math.sin(x * 1.7 + 2 * seed) + 0.05 * Math.sin(x * 4.3);
const FOAM = 0xe6f6fc;
function ends(view: TerrainView, gy: number, reach: number, row: TerrainTile[], land: (x: number, y: number, color: number) => void) {
  const { plan } = view;
  const rim = !isOpen(view, gy) && isOpen(view, gy - 1);
  const shore = plan.seaEnd?.row === gy;
  if (!rim && !shore) return;
  const cols = gridW();
  const y = gy - 0.5;
  // The shore is drawn over the sea of its own row, the rim over the open depth.
  const [side, tiles] = shore ? [1, rowAt(plan, gy - 1)] : [-1, row];
  for (let x = -reach; x < cols + reach; x += 0.5) {
    const at = Math.min(cols - 1, Math.max(0, Math.round(x + 0.25)));
    const tile = tiles[at];
    if (Math.round(x + 0.25) === at && tile.kind === 'path') continue;
    if (shore && !isSeaTint(row[at].marginTint)) continue;
    const color = offPathColor(view, tile.biome, tile.marginTint, gy - (shore ? 1 : 0), 1);
    const [a, b] = [y + side * wind(x, 1), y + side * wind(x + 0.5, 1)];
    const strip = (y0: number, y1: number, y2: number, y3: number, tint: (px: number, py: number) => void) => {
      for (const [px, py] of [[x, y0], [x, y1], [x + 0.5, y2], [x, y0], [x + 0.5, y2], [x + 0.5, y3]]) tint(px, py);
    };
    strip(y, a, b, y, (px, py) => land(px, py, color));
    if (shore) strip(a, a + 0.12, b + 0.12, b, (px, py) => ink.vertex(px, py, heightAt(px, py) - dropOf(view.biome.wallTheme), clear(FOAM, 0.7 * seaShare(plan, gy)), Look.Mark));
  }
}

// The ground that shows where a traced outline draws in from the grid's edge.
// It belongs to the row before, whose own outlines curve over it.
function tucks(view: TerrainView, plan: TerrainPlan, gy: number, land: (x: number, y: number, color: number) => void) {
  const row = plan.tiles[gy];
  const last = gridW() - 1;
  if (!row) return;
  for (const x of [0, last]) {
    if (!plan.contours[gy]?.[x]) continue;
    const tint = row[x].marginTint;
    const color = offPathColor(view, row[x].biome, tint, gy, row[x].tintShare);
    const l = x === 0 ? -0.5 : last + 0.5 - MAX_OFFSET;
    fill([{ x: l, y: gy - 0.5 }, { x: l + MAX_OFFSET, y: gy - 0.5 }, { x: l + MAX_OFFSET, y: gy + 0.5 }, { x: l, y: gy + 0.5 }], (p) => land(p.x, p.y, color));
  }
}

// The side of the step between the road and the land.
function side(faces: EdgeFace[], theme: WallTheme, view: TerrainView) {
  const { coast } = view.plan;
  const of = BANKS[theme];
  if (!of) return;
  for (const f of faces) {
    // By the sea it is of the sand of the beach.
    const sand = coast && coast.at(f.ax, f.ay) < SAND ? shoreOf(theme, view) : null;
    const under = solid(sand ? sand.wet : of.foot);
    const top = solid(sand ? blend(sand.wet, sand.beach, 0.45 + 0.55 * f.light) : blend(of.foot, of.top, 0.45 + 0.55 * f.light));
    const [a, b] = [heightAt(f.ax, f.ay), heightAt(f.bx, f.by)];
    // Square to the face to the last digit, so that both of its ends agree on
    // whether it is turned to the camera.
    const [ex, ey] = [f.by - f.ay, f.ax - f.bx];
    const n = (100 / (Math.hypot(ex, ey) || 1)) * (ex * f.nx + ey * f.ny < 0 ? -1 : 1);
    const put = (x: number, y: number, h: number, hang: number) => ink.vertex(x, y, h, hang ? under : top, Look.Bank, 1, ex * n, ey * n, hang);
    put(f.ax, f.ay, a, 0);
    put(f.bx, f.by, b, 0);
    put(f.bx, f.by, b, of.height);
    put(f.ax, f.ay, a, 0);
    put(f.bx, f.by, b, of.height);
    put(f.ax, f.ay, a, of.height);
  }
}

// The light the lip of the road catches, about as wide on screen at every
// distance.
function rim(contour: TileContour, color: number) {
  const tint = clear(color, RIM_ALPHA);
  for (const lip of contour.rim) {
    for (let i = 1; i < lip.length; i++) {
      const [p, q] = [lip[i - 1], lip[i]];
      const across = Math.abs(q.x - p.x) > Math.abs(q.y - p.y);
      const [w, h] = across ? [0, 0.045] : [0.018, 0];
      const put = (o: ContourPoint, s: number) => ink.vertex(o.x + s * w, o.y + s * h, heightAt(o.x, o.y), tint, Look.Line, 1, across ? 0 : s * RIM_PX * 0.5, across ? s * RIM_PX * 0.5 : 0);
      for (const [o, s] of [[p, -1], [q, -1], [q, 1], [p, -1], [q, 1], [p, 1]] as [ContourPoint, number][]) put(o, s);
    }
  }
}

function fades(view: TerrainView, contour: TileContour, gy: number, dh: number, road: boolean) {
  for (const { points, x, y } of contour.fade) {
    const beyond = rowGround(view, view.plan.tiles[y][x].biome, gy);
    fill(points, (p) => ink.vertex(p.x, p.y, heightAt(p.x, p.y) + dh, clear(road ? beyond.path : beyond.ground, FADE_ALPHA), Look.Line));
  }
}

function borders(list: PhaseBorder[], color: number, shift: number, drop: number, strength: number) {
  if (strength <= 0) return;
  for (const [half, alpha] of [[GLOW_HALF_WIDTH, GLOW_ALPHA], [LINE_HALF_WIDTH, 1]]) {
    for (const { a, b, across } of list) {
      // A long one follows the land in steps of a tile.
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
      const at = (i: number, s: number): [number, number, number] => {
        const t = i / steps;
        const x = a.x + (b.x - a.x) * t;
        const y = a.y + (b.y - a.y) * t + shift;
        return [across ? x : x + s * half, across ? y + s * half * 1.3 : y, heightAt(x, y) - drop];
      };
      for (let i = 0; i < steps; i++) for (const v of [at(i, -1), at(i + 1, -1), at(i + 1, 1), at(i, -1), at(i + 1, 1), at(i, 1)]) ink.vertex(...v, clear(color, alpha * strength), Look.Mark);
    }
  }
}

// The lines on the ground of a row (GroundMark).
const MARK_AIR = 0.7;
function marks(plan: TerrainPlan, gy: number, onRoad: boolean, drop: number) {
  for (const mark of plan.marks.get(gy) ?? []) {
    if (mark.onRoad !== onRoad) continue;
    const { a, b, half, color, alpha } = mark;
    const long = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const [nx, ny] = [(-(b.y - a.y) / long) * half, ((b.x - a.x) / long) * half];
    const at = (p: ContourPoint, side: number): [number, number, number] => [p.x + side * nx, p.y + side * ny, heightAt(p.x, p.y) - drop];
    for (const v of [at(a, -1), at(b, -1), at(b, 1), at(a, -1), at(b, 1), at(a, 1)]) {
      if (onRoad) ink.vertex(...v, clear(color, alpha), Look.Mark, MARK_AIR);
      else ink.vertex(...v, clear(color, alpha), Look.Line);
    }
  }
}

// How far from its column a pillar with its arches reaches, in tiles.
const ROCK_REACH = 4;
const ROCK_AIR = 0.62;
const rockInk: RockInk = {
  haze: 0,
  air: 0,
  cut: KEPT_CUT,
  strata: 0,
  whole: false,
  onStrata: null,
  tri(a, b, c, color, f) {
    let [nx, ny] = [0, 0];
    if (f) {
      // As for the side of a bank (`side`).
      const [ex, ey] = [f.by - f.ay, f.ax - f.bx];
      const n = (100 / (Math.hypot(ex, ey) || 1)) * (ex * f.nx + ey * f.ny < 0 ? -1 : 1);
      [nx, ny] = [ex * n, ey * n];
    }
    ink.comes = this.onStrata === null ? 0 : STRATA_TILES;
    for (const p of [a, b, c]) ink.vertex(p.x, p.y, -p.d, p.a < 1 ? clear(color, p.a) : solid(color), Look.Rock, ROCK_AIR, nx, ny, this.onStrata ?? 0);
    ink.comes = 0;
  },
};

// The rock of the canyon in one row, far off in the mean of its strata and nearer with all
// of them.
function* buildRock(view: TerrainView, gy: number, size: number): Build<Stand> {
  const reach = Math.ceil(laneClipAt(SIZES[size].to)) + ROCK_REACH;
  const from = -reach;
  const to = gridW() + reach;
  const shadows = new Int32Array(to - from + 1);
  const solids = new Int32Array(shadows.length);
  const rock = rockOfRow(rockInk, view, gy, from, to, (gx, step) => {
    // Under the road of every row there is room for all of a row's rock.
    ink.order = orderAt(gy, Layer.Land) + step;
    if (step) return;
    shadows[gx - from] = ink.glasses;
    solids[gx - from] = ink.solids;
  });
  for (;;) {
    // Another row can have been built since the last step.
    rockInk.whole = size < 2;
    rockInk.strata = rockInk.whole ? 1 : 0;
    if (rock.next().done) break;
    yield;
  }
  shadows[to - from] = ink.glasses;
  solids[to - from] = ink.solids;
  const piece = ink.take(gy, size > 1 ? SIZES[size - 1].to - 2 : -8, SIZES[size].to + 4);
  for (let i = 0; i < shadows.length; i++) shadows[i] += piece.solid;
  return { ...piece, from, solids, shadows, others: new Int32Array(shadows.length), rock: true };
}

function* buildStand(view: TerrainView, gy: number, size: number): Build<Stand> {
  if (isOpen(view, gy)) return yield* buildRock(view, gy, size);
  forgetRowColors();
  const { plan } = view;
  const cols = gridW();
  const beyond = gy < plan.farEdgeRow;
  const row = rowAt(plan, gy);
  const traced = beyond ? undefined : plan.contours[gy];
  const roadRunsOn = !view.gate || view.gate.next !== null;
  const reach = Math.ceil(laneClipAt(SIZES[size].to)) + 1;
  const from = -reach;
  const shadows = new Int32Array(cols + 2 * reach + 1);
  const solids = new Int32Array(shadows.length);
  const others = new Int32Array(shadows.length);
  // Each tile's material, with everything that the tile gives it.
  const columns = Array.from({ length: shadows.length - 1 }, (_, i) => {
    const gx = from + i;
    const inside = gx >= 0 && gx < cols;
    const tile = row[Math.min(cols - 1, Math.max(0, gx))];
    if (inside && (tile.bare || (tile.kind === 'path' && !tile.planted && (!beyond || roadRunsOn)))) return null;
    const own = tile.kind === 'path' ? offPathKindOf(tile.biome) : tile.kind;
    if (isShore(plan, gx, gy)) return null;
    const material = TERRAIN_MATERIALS[borderKind(view, tile, own, gx, gy)];
    if (material.standsOn && !material.standsOn(view, gx, gy, inside && tile.featureCore)) return null;
    return {
      material,
      tile,
      tint: inside && tile.kind !== 'path' ? tile.regionTint : tile.marginTint,
      gx,
      contour: inside ? (traced?.[gx] ?? null) : null,
    };
  });
  const drop = dropOf(view.biome.wallTheme);
  ink.order = orderAt(gy, Layer.Flat);
  for (let i = 0; i < shadows.length; i++) {
    shadows[i] = ink.glasses;
    const at = columns[i];
    if (!at) continue;
    yield;
    const { tile, tint, gx, contour } = at;
    const { cast, uprightCast, castInAir, flatKept, solid: whole } = at.material;
    if (flatKept) record(view, size, tile, tint, gx, gy, contour, drop, Look.Object, flatKept);
    if (whole) {
      ink.order = orderAt(gy, Layer.Standing);
      block(whole(gx, gy, contour?.outline ?? null, tint), drop);
      ink.order = orderAt(gy, Layer.Flat);
    } else if (cast && uprightCast) record(view, size, tile, tint, gx, gy, contour, drop, castInAir ? Look.Object : Look.Shadow, cast, uprightCast === 'lies');
  }
  ink.order = orderAt(gy, Layer.Standing);
  for (let i = 0; i < shadows.length; i++) {
    solids[i] = ink.solids;
    others[i] = ink.glasses;
    const at = columns[i];
    if (!at) continue;
    yield;
    const { standing, upright, solid: whole } = at.material;
    if (standing && upright && !whole) record(view, size, at.tile, at.tint, at.gx, gy, at.contour, drop, Look.Object, standing);
  }
  const piece = ink.take(gy, size ? SIZES[size - 1].to - 2 : -8, SIZES[size].to + 4);
  for (const starts of [shadows, others]) for (let i = 0; i < starts.length; i++) starts[i] += piece.solid;
  return { ...piece, from, solids, shadows, others, rock: false };
}

// One object as its material draws it at one size, taken apart into the ground
// points it stands on, in tiles from the middle of its tile, and the triangles in
// pixels at full scale round each of them.
interface Recording {
  of: Piece;
  // Per part, the point and where its solid and its other vertices end.
  parts: { lane: number; near: number; solids: number; glasses: number }[];
}

let recorder: FastGraphics | null = null;
const recordings = new Map<AccentDraw, Map<number, Recording>>();
let recordedFor = '';
const NO_TINT = 0x1000000;

// Puts one tile's object down. The woods and the rubble are made of a limited
// number of different objects (variety.ts), each drawn by its material once for
// each size and after that only copied. One on the edge of the road fits its own
// tile and is drawn for it.
function record(view: TerrainView, size: number, of: TerrainTile, tint: number | null, gx: number, gy: number, contour: TileContour | null, bank: number, look: Look, draw: AccentDraw, lies = false) {
  const drop = of.planted ? 0 : bank;
  const dry = isDry(view, gx, gy);
  let made: Recording | undefined;
  if (contour || (of.feature && !of.planted)) made = drawOnce(view, size, of, tint, gx, gy, contour, dry, look, draw, lies);
  else {
    let known = recordings.get(draw);
    if (!known) recordings.set(draw, (known = new Map()));
    const k = varietyOf(gx, gy);
    const key = (((tint ?? NO_TINT) * VARIETIES + k) * SIZES.length + size) * 4 + (dry ? 2 : 0) + (of.featureCore ? 1 : 0);
    made = known.get(key);
    if (!made) known.set(key, (made = drawOnce(view, size, of, tint, varietyX(k), varietyY(k), null, dry, look, draw, lies)));
  }
  let [s, g] = [0, 0];
  for (const { lane, near, solids, glasses } of made.parts) {
    if (solids > s || glasses > g) ink.copy(made.of, s, solids, g, glasses, gx + lane, gy + near, heightAt(gx + lane, gy + near) - drop);
    [s, g] = [solids, glasses];
  }
}
const sketch = new LandWriter();

function drawOnce(view: TerrainView, size: number, of: TerrainTile, tint: number | null, gx: number, gy: number, contour: TileContour | null, dry: boolean, look: Look, draw: AccentDraw, lies: boolean): Recording {
  const g = (recorder ??= new FastGraphics(view.gfx.scene));
  g.clear();
  const ahead = SIZES[size].at;
  const centre = projectStanding(0, ahead);
  const tile: AccentTile = {
    featureCore: of.featureCore,
    feature: of.feature,
    fill: [],
    cx: centre.x,
    cy: centre.y,
    s: centre.scale,
    gx,
    gy,
    lane: 0,
    ahead,
    outline: contour?.outline ?? null,
    depth: 0,
    haze: 0,
    detail: 1,
    playerColor: view.playerColor,
    now: 0,
    still: true,
    windPhase: 0,
    dry,
    regionTint: tint,
  };
  const parts: { lane: number; near: number; sway: number; comes: number; end: number }[] = [];
  const close = () => {
    if (parts.length) parts[parts.length - 1].end = g.vertices;
  };
  setStandingFront(null, null);
  // What was drawn before on the CPU may have left its sway behind.
  takeSway();
  takeComes();
  eachStandingPoint((lane, near) => {
    close();
    parts.push({ lane, near, sway: takeSway(), comes: takeComes(), end: 0 });
  });
  draw(g, tile);
  eachStandingPoint(null);
  setStandingFront(view.front, view.avatar);
  close();
  const made: Recording['parts'] = [];
  let part = -1;
  let foot = centre;
  const turn = () => {
    if (part >= 0) made.push({ lane: parts[part].lane, near: parts[part].near, solids: sketch.solids, glasses: sketch.glasses });
    if (++part < parts.length) foot = projectStanding(parts[part].lane, ahead - parts[part].near);
  };
  turn();
  g.eachVertex((px, py, color, v) => {
    while (part < parts.length - 1 && v >= parts[part].end) turn();
    sketch.comes = parts[part]?.comes ?? 0;
    if (lies) {
      const p = groundAt(px, py);
      sketch.vertex(p.lane - parts[part].lane, ahead - p.ahead - parts[part].near, 0, color, look, 0.8);
    } else sketch.vertex(0, 0, 0, color, look, 0.8, (px - foot.x) / foot.scale, (py - foot.y) / foot.scale, parts[part]?.sway ?? 0);
  });
  while (part < parts.length) turn();
  sketch.comes = 0;
  g.clear();
  return { of: sketch.take(0), parts: made };
}

// A block that lies over its tile, its corners on the ground and its top one
// height above them.
export interface Block {
  corners: ContourPoint[];
  // In tiles.
  height: number;
  top: number;
  side: number;
  // The far half of the top, which catches the light.
  facet: number;
}

function block(of: Block | null, drop: number) {
  if (!of) return;
  const { corners, height } = of;
  const n = corners.length;
  const feet = corners.map((p) => heightAt(p.x, p.y) - drop);
  const [top, side, facet] = [of.top, of.side, of.facet].map(solid);
  let [mx, my, mh] = [0, 0, 0];
  corners.forEach((p, i) => ((mx += p.x / n), (my += p.y / n), (mh += feet[i] / n)));
  const put = (x: number, y: number, h: number, up: boolean, tint: number) => ink.vertex(x, y, h, tint, Look.Object, 0.8, 0, up ? -height * TILE_PX : 0);
  // The sides, the farther first; the ones that are turned away lie behind the
  // others and the top.
  const sides = corners.map((_, i) => i).filter((i) => corners[(i + 1) % n].x < corners[i].x + 0.25);
  sides.sort((i, j) => corners[i].y + corners[(i + 1) % n].y - corners[j].y - corners[(j + 1) % n].y);
  for (const i of sides) {
    const j = (i + 1) % n;
    const [p, q] = [corners[i], corners[j]];
    put(p.x, p.y, feet[i], false, side);
    put(q.x, q.y, feet[j], false, side);
    put(q.x, q.y, feet[j], true, side);
    put(p.x, p.y, feet[i], false, side);
    put(q.x, q.y, feet[j], true, side);
    put(p.x, p.y, feet[i], true, side);
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const [p, q] = [corners[i], corners[j]];
    const color = p.y + q.y < 2 * my ? facet : top;
    put(mx, my, mh, true, color);
    put(p.x, p.y, feet[i], true, color);
    put(q.x, q.y, feet[j], true, color);
  }
}

