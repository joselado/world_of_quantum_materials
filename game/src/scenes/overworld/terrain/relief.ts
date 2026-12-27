import type { WallTheme } from '../../../art/biomes';
import { CANVAS_H, HORIZON_Y, LANE_PX } from '../../../art/perspective';
import { DRAW_DISTANCE_TILES, TILE_SCALE } from '../projection';
import { isSeaTint } from '../../../world/generators/world6';
import type { TerrainPlan } from './types';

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
  // Whether everything at height zero beside the road is a liquid.
  wet: boolean;
  // How high the ground of such a world has to stand to be land, in tiles.
  dry: number;
  // How high the tops of the rocks stand where the land beside the road is open
  // air (materials/canyon.ts); the ground itself is level there.
  rocks: Float32Array | null;
}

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
  rock: { ...LEVEL, swell: 0.6, hills: 2.5, hollow: 0.3 },
  // Wooded hills with a valley between them.
  forest: { ...LEVEL, swell: 0.9, swellTiles: 34, hills: 3.4, hillTiles: 11, hollow: 0.35, reach: 11, dunes: 0.25 },
  // The hall stands on one broad, slow slope: a lattice has to be seen as one.
  columns: { ...LEVEL, swell: 0.8, swellTiles: 44, hills: 2.2, hillTiles: 20, hollow: 0.2, reach: 16 },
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
// the widest row drawn, north by the draw distance, south by the rows behind
// the camera.
const SIDE = 46;
const NORTH = DRAW_DISTANCE_TILES + 2;
const SOUTH = 4;
// The eye over the player's own ground, and how far behind the player it is.
const TILE_PX = TILE_SCALE * LANE_PX;
const EYE_HEIGHT = (CANVAS_H - HORIZON_Y) / TILE_PX;
const EYE_BACK = 4.4;

function hash(a: number, b: number, seed: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7 + seed * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

// Smooth noise, -1 to 1, with one feature about every tile of `x`, `y`.
function noise(x: number, y: number, seed: number): number {
  const [ix, iy] = [Math.floor(x), Math.floor(y)];
  const [fx, fy] = [x - ix, y - iy];
  const [u, v] = [fx * fx * fx * (fx * (fx * 6 - 15) + 10), fy * fy * fy * (fy * (fy * 6 - 15) + 10)];
  const [a, b, c, d] = [hash(ix, iy, seed), hash(ix + 1, iy, seed), hash(ix, iy + 1, seed), hash(ix + 1, iy + 1, seed)];
  return 2 * (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) - 1;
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

// `eye` is the one place the land is seen from, where there is only one: then only
// what lies in front of it is worked out.
export function buildRelief(plan: TerrainPlan, theme: WallTheme, seed: number, eye?: { x: number; y: number }): Relief {
  const cols = plan.tiles[0].length;
  const rows = plan.tiles.length;
  const [x0, y0] = [-SIDE - 0.5, -NORTH - 0.5];
  const [w, h] = [cols + 2 * SIDE + 1, rows + NORTH + SOUTH + 1];
  const height = new Float32Array(w * h);
  const light = new Float32Array(w * h).fill(1);
  const form = LANDFORMS[theme];
  const isRoad = (x: number, y: number) => x >= 0 && x < cols && plan.tiles[Math.min(rows - 1, Math.max(plan.farEdgeRow, y))][x].kind === 'path';

  // How far each corner is from the road, and how far into it.
  const road = new Uint8Array(w * h);
  const core = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const [gx, gy] = [i - SIDE, j - NORTH];
      const around = +isRoad(gx, gy) + +isRoad(gx - 1, gy) + +isRoad(gx, gy - 1) + +isRoad(gx - 1, gy - 1);
      road[j * w + i] = +(around > 0);
      core[j * w + i] = +(around < 4);
    }
  }
  const out = distances(road, w, h);
  // The sea stays level, and the rocks beside it go up from the beach.
  const sea = theme === 'coast' ? distances(seaCorners(plan, w, h, cols, rows), w, h) : null;
  const into = distances(core, w, h);

  const [north, south] = eye ? [Math.max(0, Math.floor(eye.y)), Math.min(h, Math.ceil(eye.y) + NORTH + SOUTH + 2)] : [0, h];
  for (let j = north; j < south; j++) {
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      const [x, y] = [x0 + i, y0 + j];
      let v = form.swell * noise(x / form.swellTiles, y / form.swellTiles, seed);
      if (form.dunes && into[k] > 0) v += form.dunes * smooth((into[k] - 0.5) / 3.5) * (0.55 + 0.45 * noise(x / 6, y / 6, seed + 5));
      if (form.hills && out[k] > 0) {
        const big = noise(x / form.hillTiles, y / form.hillTiles, seed + 11);
        const small = noise((2.3 * x) / form.hillTiles, (2.3 * y) / form.hillTiles, seed + 23);
        const shape = (1 - form.ridge) * big + form.ridge * (1 - 2 * Math.abs(big)) + 0.32 * small;
        const shore = form.shore * (1 + 0.45 * noise(x / 8, y / 8, seed + 31));
        const far = smooth((out[k] - shore) / form.reach) * (sea ? smooth((sea[k] - 1) / 8) : 1);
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
      height[k] = v;
    }
  }
  if (form.hills) {
    keepRoadInSight(plan, height, road, w, cols, rows, eye);
    blur(height, road, w, h);
  }

  let rocks: Float32Array | null = null;
  if (theme === 'canyon') {
    rocks = height.slice();
    for (let k = 0; k < height.length; k++) if (!road[k]) height[k] = 0;
  }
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
  return { x0, y0, w, h, height, light, top, high: form.high, highAt: form.highAt, wet: form.shore > 0, dry: DRY, rocks };
}

function seaCorners(plan: TerrainPlan, w: number, h: number, cols: number, rows: number): Uint8Array {
  const sea = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) {
    const row = plan.tiles[Math.min(rows - 1, Math.max(plan.farEdgeRow, j - NORTH))];
    for (let i = 0; i < w; i++) {
      const x = i - SIDE;
      const wet = (gx: number) => (gx < 0 || gx >= cols ? isSeaTint(row[gx < 0 ? 0 : cols - 1].marginTint) : row[gx].kind !== 'path' && isSeaTint(row[gx].regionTint));
      sea[j * w + i] = +(wet(x) || wet(x - 1));
    }
  }
  return sea;
}

// How far each corner is from the nearest marked one, in tiles.
function distances(marked: Uint8Array, w: number, h: number): Float32Array {
  const d = new Float32Array(w * h);
  for (let k = 0; k < d.length; k++) d[k] = marked[k] ? 0 : 1e6;
  const pull = (k: number, from: number, step: number) => {
    if (d[from] + step < d[k]) d[k] = d[from] + step;
  };
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const k = j * w + i;
      if (i > 0) pull(k, k - 1, 1);
      if (j > 0) pull(k, k - w, 1);
      if (i > 0 && j > 0) pull(k, k - w - 1, Math.SQRT2);
      if (i < w - 1 && j > 0) pull(k, k - w + 1, Math.SQRT2);
    }
  }
  for (let j = h - 1; j >= 0; j--) {
    for (let i = w - 1; i >= 0; i--) {
      const k = j * w + i;
      if (i < w - 1) pull(k, k + 1, 1);
      if (j < h - 1) pull(k, k + w, 1);
      if (i < w - 1 && j < h - 1) pull(k, k + w + 1, Math.SQRT2);
      if (i > 0 && j < h - 1) pull(k, k + w - 1, Math.SQRT2);
    }
  }
  return d;
}

// How far ahead the road has to stay in view, in tiles, and by how much a hill
// stays under the line to it.
const IN_SIGHT = 20;
const UNDER_LINE = 0.2;

// Takes every hill down that stands between the camera, wherever the player may
// be, and a piece of road that is in sight from there.
function keepRoadInSight(plan: TerrainPlan, height: Float32Array, road: Uint8Array, w: number, cols: number, rows: number, from?: { x: number; y: number }) {
  const north = plan.farEdgeRow;
  const places: number[] = [];
  if (from) places.push(Math.round(from.x), Math.round(from.y));
  else for (let y = north; y < rows; y++) for (let x = 0; x < cols; x++) if (plan.tiles[y][x].kind === 'path') places.push(x, y);
  // The line from two neighbouring tiles is almost the same line.
  const every = places.length > 3000 ? 3 : 2;
  const at = (x: number, y: number) => (y + NORTH) * w + x + SIDE;
  for (let c = 0; c < places.length; c += 2) {
    const [cx, cy] = [places[c], places[c + 1]];
    if (!from && (cx + cy * 2) % every) continue;
    const eye = height[at(cx, cy)] + EYE_HEIGHT;
    for (let ty = Math.min(rows - 1, cy - 2); ty >= Math.max(north, cy - IN_SIGHT); ty--) {
      const aheadOf = cy + EYE_BACK - ty;
      const wide = Math.min(cols, Math.ceil(aheadOf * 1.25));
      for (let tx = Math.max(0, cx - wide); tx <= Math.min(cols - 1, cx + wide); tx++) {
        if ((tx + ty) % 2 || plan.tiles[ty][tx].kind !== 'path') continue;
        const foot = height[at(tx, ty)];
        const slope = (tx - cx) / aheadOf;
        for (let y = ty + 1; y <= cy; y++) {
          const share = (y - ty) / aheadOf;
          const line = foot + (eye - foot) * share - UNDER_LINE * Math.min(1, share * 8);
          const k = at(Math.floor(tx - slope * (y - ty)), y);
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

// The land goes down behind the skyline over the last rows drawn, so a hill
// comes up over it as the player walks and is not there from one row to the next.
const SINK_TILES = 7;
export const sinkAt = (ahead: number) => smooth((DRAW_DISTANCE_TILES - ahead) / SINK_TILES);

// The relief of the frame being painted, and where the camera is in it.
let relief: Relief | null = null;
let camX = 0;
let camY = 0;
let eye = 0;

// `?relief=off` in the address keeps the land level, for a comparison with a
// drawing object that can draw no other (art/fastGraphics.ts's `vectors=phaser`).
export const LEVEL_LAND = new URLSearchParams(window.location.search).get('relief') === 'off';

export function setRelief(of: Relief | null, x: number, y: number) {
  relief = of;
  camX = x;
  camY = y;
  eye = of ? sample(of.height, of, x, y) : 0;
}

export function sample(field: Float32Array, of: Relief, x: number, y: number): number {
  const fx = Math.min(of.w - 1.001, Math.max(0, x - of.x0));
  const fy = Math.min(of.h - 1.001, Math.max(0, y - of.y0));
  const [i, j] = [fx | 0, fy | 0];
  const [u, v] = [fx - i, fy - j];
  const k = j * of.w + i;
  return (field[k] * (1 - u) + field[k + 1] * u) * (1 - v) + (field[k + of.w] * (1 - u) + field[k + of.w + 1] * u) * v;
}

// How far above its place on a level plane a ground point is on screen, in
// pixels, with `lane` and `ahead` meaning what they mean in projectTile and
// `scale` the depth scale there. `drop` is how far under the road's level it is.
export function riseAt(lane: number, ahead: number, scale: number, drop = 0): number {
  if (!relief) return 0;
  return (sample(relief.height, relief, camX + lane, camY - ahead) - drop - eye) * sinkAt(ahead) * TILE_PX * scale;
}

export const reliefInView = () => relief;
export const eyeInView = () => eye;

// Whether a tile of a world of liquid is land.
export function onDryLand(gx: number, gy: number): boolean {
  return !!relief?.wet && sample(relief.height, relief, gx, gy) > DRY;
}
