import { BIOMES, getBiome } from '../../../art/biomes';
import type { WallTheme } from '../../../art/biomes';
import { allOf } from '../../../art/steps';
import type { Steps } from '../../../art/steps';
import { CANVAS_H, CANVAS_W, HORIZON_Y, LANE_PX } from '../../../art/perspective';
import { DRAW_DISTANCE_TILES, TILE_SCALE, frame, gridH } from '../projection';
import { beforeShare, nextShare, rowAt } from './border';
import { isSeaTint } from '../../../world/generators/world6';
import { setTileLength } from './color';
import type { TerrainPlan, TerrainTile } from './types';

// The height of the land. The grid the player walks is flat, and nothing about
// the rules knows of any height; the relief is how that grid lies in the
// country. The road goes over low rises and through dips, the land beside it
// goes up into hills and down into hollows, and at the two passes the hills
// close in on the road.
//
// It is one number per tile corner, worked out once per plan, and everything
// that has a place on the ground is moved up or down the screen by it: the
// ground itself and what lies on it (art/fastGraphics.ts's bend), what stands
// on it (standing.ts) and the crystals and people of the scene
// (riseAt). The camera goes up and down with the player, so the player's
// crystal stays where it is on screen.
//
// Three rules hold it in check. The road is never hidden: no hill reaches over
// the line from the camera to a piece of road that is in sight (keepRoadInSight).
// What is liquid is level. And the walkable ground itself takes no light and
// shade from its slope, since it reads as one flat colour.

export interface Relief {
  // The corner at index 0, in tiles, and how many corners there are each way.
  x0: number;
  y0: number;
  w: number;
  h: number;
  // In tiles.
  height: Float32Array;
  // The light the slope takes, 1 for level ground.
  light: Float32Array;
  // The highest there is, which bounds how far above the skyline land can stand.
  top: number;
  // The colour of the ground well above the road, and the height at which it is
  // all of that colour. In a world of liquid it is the land that rises out of it.
  high: number | null;
  highAt: number;
  // The rows on which everything at height zero beside the road is a liquid, from
  // the first to the last.
  wet: [number, number];
  // How high the ground of such a world has to stand to be land, in tiles.
  dry: number;
  // How high the tops of the rocks stand where the land beside the road is open
  // air (materials/canyon.ts); the ground itself is level there.
  rocks: Float32Array | null;
  // The first of the rows of corners that are worked out, and the height past them
  // and past the sides, of the ground or of the rocks (`heightOf`).
  north: number;
  beyond: (x: number, y: number, rocks: boolean) => number;
}

// The hill the guardian stands on, in tiles: its height, and how far it reaches
// toward the player, to the sides and away. It goes down slowly on its far side,
// so that the road there is not hidden behind the top.
const HILL_HEIGHT = 1.7;
const HILL_BEFORE = 6;
const HILL_ASIDE = 8;
const HILL_BEYOND = 15;

// How high the ground of a world of liquid has to stand to be dry, in tiles.
export const DRY = 0.14;

interface Landform {
  // How far the whole country rises and falls, road and all, and over what
  // length. The road climbs by at most about four times the one over the other
  // per tile, and stays in view over its own rises up to an eighth.
  swell: number;
  swellTiles: number;
  // How high the hills stand well away from the road, how wide they are, and
  // how deep the hollows go as a share of that.
  hills: number;
  hillTiles: number;
  hollow: number;
  // 0 for round hills, 1 for sharp ridges.
  ridge: number;
  // How far from the road the hills are at their full height.
  reach: number;
  // Steps cut into the slopes, in tiles, 0 for none.
  terrace: number;
  // The low rises of the open ground itself, away from its edges.
  dunes: number;
  // In a world of liquid, about how far from the road its other shore lies. Past
  // it the land rises. Zero where the land is dry.
  shore: number;
  high: number | null;
  highAt: number;
}

const LEVEL: Landform = { swell: 0, swellTiles: 40, hills: 0, hillTiles: 12, hollow: 0, ridge: 0, reach: 10, terrace: 0, dunes: 0, shore: 0, high: null, highAt: 1 };

const LANDFORMS: Record<WallTheme, Landform> = {
  // The floor of the last Lab.
  rock: LEVEL,
  // Wooded hills with a valley between them.
  forest: { ...LEVEL, swell: 0.9, swellTiles: 34, hills: 3.4, hillTiles: 11, hollow: 0.35, reach: 11, dunes: 0.25 },
  // One broad, slow slope under the open ground, since a lattice has to be seen as
  // one, and dunes to both sides of it.
  palms: { ...LEVEL, swell: 0.8, swellTiles: 44, hills: 3, hillTiles: 15, hollow: 0.2, reach: 13 },
  // Stepped scree, hollows between the shelves.
  deadFloor: { ...LEVEL, swell: 0.7, swellTiles: 36, hills: 3.2, hillTiles: 10, hollow: 0.5, reach: 9, terrace: 0.55 },
  // The liquids are level. The open ground rises a little out of them, and past
  // the far shore the land goes up: low hills round the flood, ice ranges, the
  // rocks above the coast, wooded slopes round the lakes, ridges of basalt.
  charged: { ...LEVEL, dunes: 0.4, hills: 2.2, hillTiles: 13, reach: 12, shore: 11, high: 0x2c3548, highAt: 0.5 },
  ice: { ...LEVEL, dunes: 0.45, hills: 4.4, hillTiles: 9, ridge: 0.75, reach: 10, shore: 9, high: 0x7d9fb4, highAt: 0.5 },
  coast: { ...LEVEL, dunes: 0.45, hills: 3.4, hillTiles: 10, ridge: 0.3, hollow: 0.1, reach: 10 },
  // The tops of the rocks that stand in the canyon (materials/canyon.ts).
  canyon: { ...LEVEL, dunes: 0.3, hills: 4, hillTiles: 9, hollow: 0.2, reach: 13, terrace: 0.9 },
  lakes: { ...LEVEL, dunes: 0.5, hills: 3.4, hillTiles: 12, reach: 9, shore: 7, high: 0x2f3b38, highAt: 0.4 },
  lava: { ...LEVEL, dunes: 0.45, hills: 4.2, hillTiles: 9, ridge: 0.85, reach: 10, shore: 9, high: 0x3a1a14, highAt: 0.5 },
  consuming: { ...LEVEL, hills: 3, hillTiles: 13, hollow: 0.3, reach: 14 },
};

// Past the grid the land goes on as far as the frame reaches: to the sides by
// the widest row drawn tile by tile, north by the draw distance, south by the rows
// behind the camera. What lies farther off is worked out where it is asked for
// (`Relief.beyond`), of the same forms.
const SIDE = 46;
// Wider for the strip beside the screen (projection.ts's `frame`).
const sideOf = () => Math.ceil((SIDE * Math.max(CANVAS_W / 2 - frame.x0, frame.x1 - CANVAS_W / 2)) / (CANVAS_W / 2));
const NORTH = DRAW_DISTANCE_TILES + 2;
const SOUTH = 4;
// The eye over the player's own ground, and how far behind the player it is.
const TILE_PX = TILE_SCALE * LANE_PX;
const EYE_HEIGHT = (CANVAS_H - HORIZON_Y) / TILE_PX;
// How far the eye goes down for the land under it to look `zoom` times as large. The
// horizon stays where it is, and what is far off hardly changes.
export const stoopFor = (zoom: number) => EYE_HEIGHT * (1 - 1 / zoom);
const EYE_BACK = 4.4;

function hash(a: number, b: number, seed: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7 + seed * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

// Smooth noise, -1 to 1, with one feature about every tile of `x`, `y`. A field is
// read along the rows of the land, many times in the same square of the noise, so
// the four corners of the last square are kept.
function noiseOf(seed: number): (x: number, y: number) => number {
  let [cx, cy, a, b, c, d] = [NaN, NaN, 0, 0, 0, 0];
  return (x, y) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix !== cx || iy !== cy) {
      cx = ix;
      cy = iy;
      a = hash(ix, iy, seed);
      b = hash(ix + 1, iy, seed);
      c = hash(ix, iy + 1, seed);
      d = hash(ix + 1, iy + 1, seed);
    }
    const fx = x - ix;
    const fy = y - iy;
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    return 2 * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) - 1;
  };
}

// The colour of a world's high ground, seen from its neighbour as well.
export const highGroundOf = (theme: WallTheme): number | null => LANDFORMS[theme].high;

const smooth = (t: number) => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};

// A map's own number, so that it has the same hills on every visit, and in the arena
// of a fight (battle/arenaLand.ts), which opens some of its ground.
export function reliefSeed(walkable: boolean[][], world: number): number {
  let seed = world * 17;
  walkable.forEach((row, y) => row.forEach((open, x) => open && (seed = (seed * 31 + x * 7 + y) % 9973)));
  return seed;
}

// The kinds of land of a world and of the ones on its two sides.
export interface Neighbours {
  theme: WallTheme;
  next: WallTheme | null;
  before: WallTheme | null;
}
export const neighboursOf = (world: number, endsAtCliff: boolean): Neighbours => ({
  theme: getBiome(world).wallTheme,
  next: endsAtCliff ? null : (BIOMES[world + 1]?.wallTheme ?? null),
  before: BIOMES[world - 1]?.wallTheme ?? null,
});

interface Eye {
  x: number;
  y: number;
  stoop: number;
}

// Over the border country (border.ts) the hills of one world go over into those
// of the other, so the land beyond a pass already has the shape of the next one.
export const buildRelief = (plan: TerrainPlan, neighbours: Neighbours, seed: number): Relief => allOf(reliefSteps(plan, neighbours, seed));

// The same a little at a time (battle/arenaLand.ts). `eye` is the one place the land is
// seen from, where there is only one, and how low it is: then only what lies in front of it
// is worked out.
export function* reliefSteps(plan: TerrainPlan, { theme, next, before }: Neighbours, seed: number, eye?: Eye): Steps<Relief> {
  const cols = plan.tiles[0].length;
  const rows = plan.tiles.length;
  const side = sideOf();
  const [x0, y0] = [-side - 0.5, -NORTH - 0.5];
  const [w, h] = [cols + 2 * side + 1, rows + NORTH + SOUTH + 1];
  const height = new Float32Array(w * h);
  const light = new Float32Array(w * h).fill(1);
  const form = LANDFORMS[theme];
  const gridRows = gridH();

  // How far each corner is from the road, and how far into it.
  const road = new Uint8Array(w * h);
  const core = new Uint8Array(w * h).fill(1);
  // The number of road tiles in each row up to a corner, for the row above it and its own.
  const openIn = (y: number) => rowAt(plan, y).map((tile) => +(tile.kind === 'path'));
  let above = openIn(-NORTH - 1);
  for (let j = 0; j < h; j++) {
    if (j % 16 === 0) yield;
    const own = openIn(j - NORTH);
    for (let x = 0; x <= cols; x++) {
      const k = j * w + x + side;
      const around = (x < cols ? own[x] + above[x] : 0) + (x > 0 ? own[x - 1] + above[x - 1] : 0);
      road[k] = +(around > 0);
      core[k] = +(around < 4);
    }
    above = own;
  }
  yield;
  const out = distances(road, w, h);
  yield;
  // The sea stays level, and the rocks beside it go up from the beach.
  const sea = theme === 'coast' || plan.seaFrom !== null ? distances(seaCorners(plan, w, h, cols), w, h) : null;
  yield;
  const into = distances(core, w, h);
  yield;

  const [swell, dunes, hills, knolls, shores, outline] = [0, 5, 11, 23, 31, 41].map((k) => noiseOf(seed + k));
  // The height of one kind of land at a corner, or `past` tiles beside the corner.
  const landAt = (form: Landform, k: number, x: number, y: number, past = 0): number => {
    let v = form.swell * swell(x / form.swellTiles, y / form.swellTiles);
    if (form.dunes && into[k] > 0) v += form.dunes * smooth((into[k] - 0.5) / 3.5) * (0.55 + 0.45 * dunes(x / 6, y / 6));
    const off = out[k] + past;
    const shore = form.shore && off > 0 ? form.shore * (1 + 0.45 * shores(x / 8, y / 8)) : 0;
    if (form.hills && off > shore) {
      const big = hills(x / form.hillTiles, y / form.hillTiles);
      const small = knolls((2.3 * x) / form.hillTiles, (2.3 * y) / form.hillTiles);
      const shape = (1 - form.ridge) * big + form.ridge * (1 - 2 * Math.abs(big)) + 0.32 * small;
      const far = smooth((off - shore) / form.reach) * (sea ? smooth(((sea[k] && sea[k] + past) - 1) / 8) : 1);
      // Near the road as many hollows as hills, and the land rising as a whole
      // away from it.
      let rise = form.hills * far * (0.3 + 0.35 * far + 0.6 * shape);
      if (rise < 0) rise *= form.shore ? 0 : form.hollow / 0.3;
      if (form.terrace && rise > 0) {
        const step = rise / form.terrace;
        rise = form.terrace * (Math.floor(step) + smooth((step - Math.floor(step)) * 2.2 - 0.6));
      }
      v += rise;
    }
    return v;
  };

  // The same with what comes in of the neighbouring worlds.
  const countryAt = (k: number, x: number, y: number, past = 0): number => {
    const [on, back] = [next ? nextShare(plan.farEdgeRow, y) : 0, before ? beforeShare(gridRows, y) : 0];
    let v = on + back < 1 ? (1 - on - back) * landAt(form, k, x, y, past) : 0;
    if (on > 0 && next !== 'canyon') v += on * landAt(LANDFORMS[next!], k, x, y, past);
    if (back > 0 && before !== 'canyon') v += back * landAt(LANDFORMS[before!], k, x, y, past);
    return v;
  };

  let rocks: Float32Array | null = null;
  const [north, south] = eye ? [Math.max(0, Math.floor(eye.y)), Math.min(h, Math.ceil(eye.y) + NORTH + SOUTH + 2)] : [0, h];
  for (let j = north; j < south; j++) {
    if (j % 4 === 0) yield;
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      const [x, y] = [x0 + i, y0 + j];
      height[k] = countryAt(k, x, y);
      if (next === 'canyon' && nextShare(plan.farEdgeRow, y) > 0) (rocks ??= new Float32Array(w * h))[k] = landAt(LANDFORMS.canyon, k, x, y);
    }
  }
  // The guardian's hill. It leaves level what has to be: the sea, a whirl or a
  // moment in the water, and the mesa's edge where the land is open.
  const level = marked(plan, w, h, (tile) => isSeaTint(tile.marginTint) || !!tile.feature);
  const off = level && distances(level, w, h);
  const [hx, hy] = [plan.mid.x, plan.mid.y];
  for (let j = Math.max(north, Math.floor(hy - HILL_BEYOND - y0)); j < Math.min(south, hy + HILL_BEFORE + 2 - y0); j++) {
    for (let i = Math.max(0, Math.floor(hx - HILL_ASIDE - x0)); i < Math.min(w, hx + HILL_ASIDE + 2 - x0); i++) {
      const k = j * w + i;
      const [x, y] = [x0 + i - hx, y0 + j - hy];
      const r = Math.hypot(x / HILL_ASIDE, y / (y > 0 ? HILL_BEFORE : HILL_BEYOND)) * (1 + 0.14 * outline((x + hx) / 4, (y + hy) / 4));
      let up = HILL_HEIGHT * (1 - smooth((r - 0.16) / 0.84));
      if (off) up *= smooth(off[k] / 3);
      if (theme === 'canyon') up *= smooth(into[k] / 2.5);
      height[k] += up;
    }
  }
  yield;
  // Toward the sea all of the land goes down to one level.
  if (plan.coast) {
    for (let j = Math.max(0, Math.floor(plan.coast.from - 1 - y0)); j < h; j++) {
      if (y0 + j > plan.coast.to + 1 && plan.coast.north) break;
      for (let i = 0; i < w; i++) height[j * w + i] *= plan.coast.slope(x0 + i, y0 + j);
    }
    yield;
  }
  if (form.hills || next || before) {
    keepRoadInSight(plan, height, road, w, cols, rows, eye);
    yield;
    blur(height, road, w, h);
  }

  // The canyon opens on level ground, and its own ground is level too.
  const levels = (y: number) => (theme === 'canyon' ? 0 : next === 'canyon' ? smooth((y - plan.farEdgeRow + 8) / 8) : 1);
  if (theme === 'canyon') {
    rocks = height.slice();
    for (let k = 0; k < height.length; k++) if (!road[k]) height[k] = 0;
  } else if (next === 'canyon') {
    for (let j = 0; j < h; j++) {
      const level = levels(y0 + j);
      for (let i = 0; i < w; i++) height[j * w + i] *= level;
    }
  }
  const beyond = (x: number, y: number, ofRocks: boolean): number => {
    const share = ofRocks ? 1 : levels(y);
    if (!share) return 0;
    const i = Math.min(w - 1, Math.max(0, Math.round(x - x0)));
    const k = Math.min(h - 1, Math.max(0, Math.round(y - y0))) * w + i;
    const past = Math.abs(x - x0 - i) > 1 ? Math.abs(x - x0 - i) : 0;
    return share * (ofRocks && theme !== 'canyon' ? landAt(LANDFORMS.canyon, k, x, y, past) : countryAt(k, x, y, past));
  };
  yield;
  let top = 0;
  for (let j = 1; j < h - 1; j++) {
    for (let i = 1; i < w - 1; i++) {
      const k = j * w + i;
      top = Math.max(top, height[k]);
      const east = (height[k + 1] - height[k - 1]) / 2;
      const south = (height[k + w] - height[k - w]) / 2;
      // From the right and a little from behind the camera, as on every object
      // and every bank.
      light[k] = Math.min(1.35, Math.max(0.5, 1 - 0.95 * east + 0.4 * south));
    }
  }
  return { x0, y0, w, h, height, light, top, high: form.high, highAt: form.highAt, wet: wetRows(form, next, before, plan.farEdgeRow, gridRows), dry: DRY, rocks, north, beyond };
}

// The half of the border country that belongs to a world of liquid is wet.
function wetRows(form: Landform, next: WallTheme | null, before: WallTheme | null, farEdgeRow: number, rows: number): [number, number] {
  const own = form.shore > 0;
  const there = (theme: WallTheme | null) => (theme ? LANDFORMS[theme].shore > 0 : own);
  if (own) return [there(next) ? -Infinity : farEdgeRow, there(before) ? Infinity : rows - 2];
  // Of two such worlds on its sides only one is seen from here.
  if (there(next)) return [-Infinity, farEdgeRow];
  return there(before) ? [rows - 2, Infinity] : [Infinity, -Infinity];
}
export const isWet = (of: Relief, y: number) => y >= of.wet[0] && y <= of.wet[1];

// The corners of the tiles that `is` holds for, or null where there are none.
function marked(plan: TerrainPlan, w: number, h: number, is: (tile: TerrainTile) => boolean): Uint8Array | null {
  let any = false;
  const side = sideOf();
  const out = new Uint8Array(w * h);
  plan.tiles.forEach((row, y) =>
    row.forEach((tile, x) => {
      if (tile.kind === 'path' || !is(tile)) return;
      any = true;
      const k = (y + NORTH) * w + x + side;
      out[k] = out[k + 1] = out[k + w] = out[k + w + 1] = 1;
    })
  );
  return any ? out : null;
}

function seaCorners(plan: TerrainPlan, w: number, h: number, cols: number): Uint8Array {
  const side = sideOf();
  const sea = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) {
    const row = rowAt(plan, j - NORTH);
    for (let i = 0; i < w; i++) {
      const x = i - side;
      const wet = (gx: number) => (gx < 0 || gx >= cols ? isSeaTint(row[gx < 0 ? 0 : cols - 1].marginTint) : row[gx].kind !== 'path' && isSeaTint(row[gx].regionTint));
      sea[j * w + i] = +(wet(x) || wet(x - 1));
    }
  }
  return sea;
}

// How far each corner is from the nearest marked one, in tiles.
function distances(marked: Uint8Array, w: number, h: number): Float32Array {
  // With one more corner on every side, so that no neighbour has to be asked for.
  const [W, H] = [w + 2, h + 2];
  const d = new Float32Array(W * H).fill(1e6);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (marked[j * w + i]) d[(j + 1) * W + i + 1] = 0;
  for (let j = 1; j <= h; j++) {
    for (let k = j * W + 1, end = k + w; k < end; k++) {
      if (d[k]) d[k] = Math.min(d[k], d[k - 1] + 1, d[k - W] + 1, d[k - W - 1] + Math.SQRT2, d[k - W + 1] + Math.SQRT2);
    }
  }
  const out = new Float32Array(w * h);
  for (let j = h; j >= 1; j--) {
    for (let k = j * W + w, first = j * W + 1; k >= first; k--) {
      if (d[k]) d[k] = Math.min(d[k], d[k + 1] + 1, d[k + W] + 1, d[k + W + 1] + Math.SQRT2, d[k + W - 1] + Math.SQRT2);
    }
    out.set(d.subarray(j * W + 1, j * W + 1 + w), (j - 1) * w);
  }
  return out;
}

// How far ahead the road has to stay in view, in tiles, and by how much a hill
// stays under the line to it.
const IN_SIGHT = 20;
const UNDER_LINE = 0.2;

// Takes every hill down that stands between the camera, wherever the player may
// be, and a piece of road that is in sight from there.
function keepRoadInSight(plan: TerrainPlan, height: Float32Array, road: Uint8Array, w: number, cols: number, rows: number, from?: Eye) {
  const north = plan.farEdgeRow;
  const places: number[] = [];
  if (from) places.push(Math.round(from.x), Math.round(from.y));
  else for (let y = north; y < rows; y++) for (let x = 0; x < cols; x++) if (plan.tiles[y][x].kind === 'path') places.push(x, y);
  // The line from two neighbouring tiles is almost the same line, so a larger land is
  // looked at from fewer of its tiles.
  const isPath = Uint8Array.from({ length: rows * cols }, (_, k) => +(plan.tiles[Math.floor(k / cols)][k % cols].kind === 'path'));
  const every = places.length > 12000 ? 4 : places.length > 1500 ? 3 : 2;
  const side = sideOf();
  const at = (x: number, y: number) => (y + NORTH) * w + x + side;
  for (let c = 0; c < places.length; c += 2) {
    const [cx, cy] = [places[c], places[c + 1]];
    if (!from && (cx + cy * 2) % every) continue;
    const eye = height[at(cx, cy)] + EYE_HEIGHT - (from?.stoop ?? 0);
    for (let ty = Math.min(rows - 1, cy - 2); ty >= Math.max(north, cy - IN_SIGHT); ty--) {
      const aheadOf = cy + EYE_BACK - ty;
      const wide = Math.min(cols, Math.ceil(aheadOf * 1.25));
      for (let tx = Math.max(0, cx - wide); tx <= Math.min(cols - 1, cx + wide); tx++) {
        if ((tx + ty) % 2 || !isPath[ty * cols + tx]) continue;
        const foot = height[at(tx, ty)];
        const slope = (tx - cx) / aheadOf;
        for (let y = ty + 1; y <= cy; y++) {
          const k = at(Math.floor(tx - slope * (y - ty)), y);
          if (road[k] && road[k + 1]) continue;
          const share = (y - ty) / aheadOf;
          const line = foot + (eye - foot) * share - UNDER_LINE * Math.min(1, share * 8);
          if (!road[k] && height[k] > line) height[k] = line;
          if (!road[k + 1] && height[k + 1] > line) height[k + 1] = line;
        }
      }
    }
  }
}

function blur(height: Float32Array, road: Uint8Array, w: number, h: number) {
  const from = height.slice();
  for (let j = 1; j < h - 1; j++) {
    for (let i = 1; i < w - 1; i++) {
      const k = j * w + i;
      if (road[k]) continue;
      height[k] = 0.4 * from[k] + 0.15 * (from[k - 1] + from[k + 1] + from[k - w] + from[k + w]);
    }
  }
}

// The relief of the frame being painted, and where the camera is in it.
let relief: Relief | null = null;
let camX = 0;
let camY = 0;
let eye = 0;
let stoop = 0;

// `?relief=off` in the address keeps the land level, for a comparison with a
// drawing object that can draw no other (art/fastGraphics.ts's `vectors=phaser`).
export const LEVEL_LAND = new URLSearchParams(window.location.search).get('relief') === 'off';

// `low` is how far the eye is under its place over the player, in tiles (stoopFor).
export function setRelief(of: Relief | null, x: number, y: number, low = 0) {
  relief = of;
  stoop = low;
  camX = x;
  camY = y;
  eye = of ? sample(of.height, of, x, y) - low : 0;
  setTileLength(EYE_HEIGHT / eyeHeightInView());
}

// Takes note of the relief in view, and gives back what puts it there again.
export function keepRelief(): () => void {
  const [of, x, y, low] = [relief, camX, camY, stoop];
  return () => setRelief(of, x, y, low);
}

export function sample(field: Float32Array, of: Relief, x: number, y: number): number {
  const fx = Math.min(of.w - 1.001, Math.max(0, x - of.x0));
  const fy = Math.min(of.h - 1.001, Math.max(0, y - of.y0));
  const [i, j] = [fx | 0, fy | 0];
  const [u, v] = [fx - i, fy - j];
  const k = j * of.w + i;
  return (field[k] * (1 - u) + field[k + 1] * u) * (1 - v) + (field[k + of.w] * (1 - u) + field[k + of.w + 1] * u) * v;
}

// The height at any point of the country, however far off.
export function heightOf(of: Relief, x: number, y: number): number {
  if (y < of.y0 + of.north || x < of.x0 || x > of.x0 + of.w - 1) return of.beyond(x, y, false);
  return sample(of.height, of, x, y);
}
export function rockHeightOf(of: Relief, x: number, y: number): number {
  if (!of.rocks || y < of.y0 + of.north || x < of.x0 || x > of.x0 + of.w - 1) return of.beyond(x, y, true);
  return sample(of.rocks, of, x, y);
}

// How far above its place on a level plane a ground point is on screen, in
// pixels, with `lane` and `ahead` meaning what they mean in projectTile and
// `scale` the depth scale there. `drop` is how far under the road's level it is.
export function riseAt(lane: number, ahead: number, scale: number, drop = 0): number {
  if (!relief) return 0;
  return (heightOf(relief, camX + lane, camY - ahead) - drop - eye) * TILE_PX * scale;
}

// The height of a ground point that is seen from the camera, in tiles.
export const heightInView = (lane: number, ahead: number) => (relief ? heightOf(relief, camX + lane, camY - ahead) : 0);

export const reliefInView = () => relief;
export const eyeInView = () => eye;
// How high it is over the ground under it, in tiles.
export const eyeHeightInView = () => EYE_HEIGHT - (relief ? stoop : 0);

// Whether a tile of a world of liquid is land.
export function onDryLand(gx: number, gy: number): boolean {
  return !!relief && isWet(relief, gy) && sample(relief.height, relief, gx, gy) > DRY;
}
