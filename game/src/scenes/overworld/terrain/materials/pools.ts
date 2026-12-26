import Phaser from 'phaser';
import { blend } from '../../../../art/colors';
import { CANVAS_H, CANVAS_W, FOCAL, HORIZON_Y, LANE_PX } from '../../../../art/perspective';
import { fillPolygonRamp } from '../../../../art/shapes';
import { skylineAir } from '../../sky';
import { CAMERA_BACK_TILES, DRAW_DISTANCE_TILES, TILE_SCALE, laneClipAt, projectStanding } from '../../projection';
import { borderAt } from '../border';
import { groundFog } from '../color';
import { offPathKindOf } from '../plan';
import type { AccentTile, OffPathKind, TerrainPlan, TerrainView } from '../types';

// A liquid lying over all of a world's impassable ground: the flood of the
// Storm Flats, the melt water of the Vortex Glacier and the lava of the Defect
// Scars. The liquid itself is the ground's own colour (art/biomes.ts). What is
// drawn here is what varies on it, the currents of the lava and the islands in
// the flood: the parts of one smooth landscape above a few levels, so their
// outlines are contour lines that run on from tile to tile and show none of
// the grid. The landscape falls to zero wherever a tile of another kind
// begins, so beside the road there is only the liquid.
const TILE_PX = TILE_SCALE * LANE_PX;

interface Level {
  // How high in the landscape this part begins, 0 to 1.
  at: number;
  // Its colour near the player and on the skyline.
  near: number;
  far: number;
}

export interface Liquid {
  kind: OffPathKind;
  depth: (x: number, y: number) => number;
  levels: Level[];
  // The narrowest tile, in pixels, on which the levels past the second show.
  finePx: number;
  // How much of the air it takes with distance. What shines takes less.
  air: number;
}

// Broad shapes, and a river winding through them.
const hollows = (x: number, y: number) => 0.5 + 0.035 * Math.sin(x * 1.9 + 2 * Math.sin(y * 1.3)) + 0.03 * Math.sin(y * 2.3 + x * 0.7) + 0.25 * Math.sin(x * 0.45 + 1.7 * Math.sin(y * 0.23)) + 0.25 * Math.sin(y * 0.5 + 1.1 * Math.sin(x * 0.31) + 1);
const river = (x: number, y: number) => 1 - 1.5 * Math.abs(Math.sin(x * 0.2 + y * 0.13 + 0.8 * Math.sin(y * 0.42)));

export const LAVA: Liquid = {
  kind: 'lava',
  depth: (x, y) => Math.max(hollows(x, y), 0.95 * river(x, y)),
  // The melt itself is the ground's colour (art/biomes.ts), darkest where it
  // cools along the plain. These are its currents, hotter toward the middle.
  levels: [
    { at: 0.3, near: 0xc93c14, far: 0xd8501e },
    { at: 0.5, near: 0xf0641e, far: 0xf07830 },
    { at: 0.66, near: 0xff8e30, far: 0xff9a48 },
    { at: 0.82, near: 0xffc05a, far: 0xffb860 },
  ],
  finePx: 30,
  air: 0.45,
};

// The heath that still stands out of the flood.
export const FLOOD: Liquid = {
  kind: 'charged',
  depth: hollows,
  levels: [
    // Wet earth at the shore, and the grass above it.
    { at: 0.58, near: 0x111728, far: 0x39426c },
    { at: 0.63, near: 0x2a3a3e, far: 0x4c5a78 },
  ],
  finePx: 30,
  air: 0.8,
};

export const MELT: Liquid = { kind: 'ice', depth: () => 0, levels: [], finePx: 0, air: 0.8 };

// Whether a tile lies on one of the islands.
export const onIsland = (gx: number, gy: number) => hollows(gx, gy) > 0.68;

type Shape = { x: number; y: number }[];

// What one level covers of a tile: all of it, or the pieces of it that lie
// under the shore, or nothing.
type Cover = 'whole' | Shape[] | null;

// Per plan and tile, the cover of each level, or null where there is none: a
// fine one, and a coarse one for the far rows.
const covers = [new WeakMap<TerrainPlan, Map<number, Cover[] | null>>(), new WeakMap<TerrainPlan, Map<number, Cover[] | null>>()];
// Per plan and tile, whether the liquid reaches past it on every side.
const wide = new WeakMap<TerrainPlan, Map<number, boolean>>();
// How many steps a tile's side is sampled in, so that a shore can turn within
// a tile: on the far rows, and near by.
const STEPS = [1, 2];
const RAMP_ROW_PX = 9;
const MIDDLE = CANVAS_W / 2;
// The corners of the piece being drawn, and their colours.
const px = new Float64Array(16);
const py = new Float64Array(16);
const tint = new Int32Array(16);

function kindAt(plan: TerrainPlan, x: number, y: number): OffPathKind | 'path' {
  const row = plan.tiles[Math.min(plan.tiles.length - 1, Math.max(plan.farEdgeRow, y))];
  const tile = row[Math.min(row.length - 1, Math.max(0, x))];
  return tile.kind === 'path' && (x < 0 || x >= row.length) ? offPathKindOf(tile.biome) : tile.kind;
}

// Whether all four tiles that meet in a corner may carry the liquid, `i` and
// `j` the one to its lower right.
function openCorner(plan: TerrainPlan, l: Liquid, i: number, j: number): number {
  for (const [dx, dy] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) if (kindAt(plan, i + dx, j + dy) !== l.kind) return 0;
  return 1;
}

function coversOf(view: TerrainView, l: Liquid, gx: number, gy: number, detail: 0 | 1): Cover[] | null {
  let of = covers[detail].get(view.plan);
  if (!of) covers[detail].set(view.plan, (of = new Map()));
  const key = (gy + 64) * 1024 + gx + 256;
  let found = of.get(key);
  if (found === undefined) of.set(key, (found = makeCovers(view, l, gx, gy, STEPS[detail])));
  return found;
}

function makeCovers(view: TerrainView, l: Liquid, gx: number, gy: number, steps: number): Cover[] | null {
  if (kindAt(view.plan, gx, gy) !== l.kind) return null;
  const [a, b, c, d] = [openCorner(view.plan, l, gx, gy), openCorner(view.plan, l, gx + 1, gy), openCorner(view.plan, l, gx, gy + 1), openCorner(view.plan, l, gx + 1, gy + 1)];
  // The landscape at the sampled points. It rises to dry land beside another
  // kind of ground, and toward the neighbouring worlds.
  const at: number[][] = [];
  let [low, deep] = [1, 0];
  for (let j = 0; j <= steps; j++) {
    at.push([]);
    const v = j / steps;
    const border = 1 - 0.8 * (borderAt(view, gy - 0.5 + v)?.share ?? 0);
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const open = (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
      const z = l.depth(gx + u, gy + v) * open * border;
      at[j].push(z);
      low = Math.min(low, z);
      deep = Math.max(deep, z);
    }
  }
  if (!l.levels.length || deep <= l.levels[0].at) return null;
  return l.levels.map(({ at: level }) => {
    if (deep <= level) return null;
    if (low >= level) return 'whole';
    const pieces: Shape[] = [];
    for (let j = 0; j < steps; j++) {
      const full = (i: number) => Math.min(at[j][i], at[j][i + 1], at[j + 1][i], at[j + 1][i + 1]) >= level;
      for (let i = 0; i < steps; i++) {
        if (full(i)) {
          // Cells side by side that are covered whole are one piece.
          let end = i + 1;
          while (end < steps && full(end)) end++;
          const [x0, x1] = [gx - 0.5 + i / steps, gx - 0.5 + end / steps];
          const [y0, y1] = [gy - 0.5 + j / steps, gy - 0.5 + (j + 1) / steps];
          pieces.push([{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }]);
          i = end - 1;
          continue;
        }
        const corners: [number, number, number][] = [[i, j, at[j][i]], [i + 1, j, at[j][i + 1]], [i + 1, j + 1, at[j + 1][i + 1]], [i, j + 1, at[j + 1][i]]];
        const pts: Shape = [];
        corners.forEach((p, k) => {
          const q = corners[(k + 1) % 4];
          if (p[2] >= level) pts.push({ x: gx - 0.5 + p[0] / steps, y: gy - 0.5 + p[1] / steps });
          if (p[2] >= level !== q[2] >= level) {
            const t = (level - p[2]) / (q[2] - p[2]);
            pts.push({ x: gx - 0.5 + (p[0] + (q[0] - p[0]) * t) / steps, y: gy - 0.5 + (p[1] + (q[1] - p[1]) * t) / steps });
          }
        });
        if (pts.length > 2) pieces.push(pts);
      }
    }
    return pieces;
  });
}

export const liquidOf = (kind: string): Liquid | null => (kind === 'lava' ? LAVA : kind === 'charged' ? FLOOD : kind === 'ice' ? MELT : null);

export function drawPools(view: TerrainView, l: Liquid) {
  const { gfx: g, camX, camY, plan } = view;
  const air = skylineAir(view);
  const last = Math.min(plan.tiles.length - 1, Math.floor(camY + 0.5 + CAMERA_BACK_TILES));
  const row: (Cover[] | null)[] = [];
  // The colour of each level on the row's two edges.
  const tone = (level: Level, ahead: number) => {
    const fog = groundFog(Math.min(1, Math.max(0, ahead / DRAW_DISTANCE_TILES)));
    return blend(blend(level.near, level.far, fog), air, fog * l.air);
  };
  for (let gy = Math.floor(camY - DRAW_DISTANCE_TILES * 0.97); l.levels.length && gy <= last; gy++) {
    const ahead = camY - gy;
    const clip = laneClipAt(ahead + 0.5);
    const far = projectStanding(0, ahead + 0.5);
    const near = projectStanding(0, ahead - 0.5);
    const fine = TILE_PX * near.scale > l.finePx;
    const count = fine ? l.levels.length : l === LAVA ? 3 : 2;
    const c0 = l.levels.map((v) => tone(v, ahead + 0.5));
    const c1 = l.levels.map((v) => tone(v, ahead - 0.5));
    // On a row of a few pixels a piece of a tile is one flat colour.
    const ramped = near.y - far.y > RAMP_ROW_PX;
    const [from, to] = [Math.floor(camX - clip), Math.ceil(camX + clip)];
    // The deepest level that covers a tile whole needs nothing under it, and a
    // run of tiles covered by the same one is a single strip.
    let [runFrom, runOf] = [from, -1];
    row.length = 0;
    for (let gx = from; gx <= to + 1; gx++) {
      const cover = gx <= to ? coversOf(view, l, gx, gy, fine ? 1 : 0) : null;
      row.push(cover);
      let i = cover ? count - 1 : -1;
      while (i >= 0 && cover![i] !== 'whole') i--;
      if (i === runOf) continue;
      if (runOf >= 0) {
        const [x0, x1] = [(runFrom - 0.5 - camX) * TILE_PX, (gx - 0.5 - camX) * TILE_PX];
        const strip = [
          { x: MIDDLE + x0 * far.scale, y: far.y },
          { x: MIDDLE + x1 * far.scale, y: far.y },
          { x: MIDDLE + x1 * near.scale, y: near.y },
          { x: MIDDLE + x0 * near.scale, y: near.y },
        ];
        fillPolygonRamp(g, strip, far.y, c0[runOf], near.y, c1[runOf], true);
      }
      [runFrom, runOf] = [gx, i];
    }
    // The pieces, one level over the whole row after another, so that a flat row
    // sets each colour once.
    for (let i = 0; i < count; i++) {
      if (!ramped) g.fillStyle(c1[i], 1);
      for (const cover of row) {
        const pieces = cover?.[i];
        if (!pieces || pieces === 'whole' || cover!.indexOf('whole', i + 1) >= 0) continue;
        for (const shape of pieces) {
          const n = shape.length;
          for (let k = 0; k < n; k++) {
            // projectStanding's own arithmetic, with nothing built for a point:
            // a few thousand of them are drawn a frame.
            const p = shape[k];
            const scale = FOCAL / (FOCAL + (camY - p.y + CAMERA_BACK_TILES) * TILE_SCALE);
            px[k] = MIDDLE + (p.x - camX) * TILE_PX * scale;
            py[k] = HORIZON_Y + scale * (CANVAS_H - HORIZON_Y);
            if (ramped) tint[k] = blend(c0[i], c1[i], Math.min(1, Math.max(0, (py[k] - far.y) / (near.y - far.y))));
          }
          for (let k = 2; k < n; k++) {
            if (ramped) g.fillGradientStyle(tint[0], tint[k - 1], tint[k], tint[k], 1);
            g.fillTriangle(px[0], py[0], px[k - 1], py[k - 1], px[k], py[k]);
          }
        }
      }
    }
  }
  if (l === LAVA) drawPlates(view, CRUST);
  else if (l === MELT) drawPlates(view, FLOES);
  else drawRainRings(view);
}

function fan(g: Phaser.GameObjects.Graphics, pts: { x: number; y: number }[]) {
  for (let i = 2; i < pts.length; i++) g.fillTriangle(pts[0].x, pts[0].y, pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
}

function hash(a: number, b: number, salt: number): number {
  const s = Math.sin(a * 91.7 + b * 233.1 + salt * 47.3) * 43758.5453;
  return s - Math.floor(s);
}

function isWide(plan: TerrainPlan, l: Liquid, gx: number, gy: number): boolean {
  let of = wide.get(plan);
  if (!of) wide.set(plan, (of = new Map()));
  const key = (gy + 64) * 1024 + gx + 256;
  let found = of.get(key);
  if (found === undefined) {
    // A whirl of the Vortex Glacier keeps its water to itself.
    found = !plan.tiles[gy]?.[gx]?.feature || l !== MELT;
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) found = found && !!openCorner(plan, l, gx + i, gy + j);
    of.set(key, found);
  }
  return found;
}

// The near tiles with the liquid on every side of them.
function eachWide(view: TerrainView, l: Liquid, rows: number, draw: (gx: number, gy: number) => void) {
  for (let gy = Math.floor(view.camY - rows); gy <= Math.floor(view.camY) + 1; gy++) {
    const clip = laneClipAt(view.camY - gy);
    for (let gx = Math.floor(view.camX - clip); gx <= Math.ceil(view.camX + clip); gx++) {
      if (isWide(view.plan, l, gx, gy)) draw(gx, gy);
    }
  }
}

// Plates adrift on a liquid: the cooled crust on the lava, and the ice floes
// on the melt water, each with the side of it that is in view.
interface Plates {
  on: Liquid;
  rate: number;
  small: number;
  large: number;
  color: number;
  side: number;
  // In tiles.
  thick: number;
}
const CRUST: Plates = { on: LAVA, rate: 0.62, small: 0.12, large: 0.36, color: 0x3a0f0a, side: 0, thick: 0 };
const FLOES: Plates = { on: MELT, rate: 0.66, small: 0.14, large: 0.44, color: 0xb4d2de, side: 0x5d92a8, thick: 0.07 };
// How far out they are drawn, to where one is a few pixels.
const PLATE_ROWS = 10;

// A plate as it lies on its own tile: what it drifts by, and its corners.
interface Plate {
  phase: [number, number];
  corners: Shape;
}
const plates = new Map<Plates, Map<number, Plate | null>>();
function plateOf(k: Plates, gx: number, gy: number): Plate | null {
  let of = plates.get(k);
  if (!of) plates.set(k, (of = new Map()));
  const key = (gy + 64) * 1024 + gx + 256;
  let found = of.get(key);
  if (found !== undefined) return found;
  if (hash(gx, gy, 1) > k.rate) found = null;
  else {
    const r = k.small + (k.large - k.small) * hash(gx, gy, 4) ** 2;
    const corners = Array.from({ length: 6 }, (_, i) => {
      const th = (Math.PI * i) / 3 + hash(gx, gy, 5);
      const q = r * (0.75 + 0.5 * hash(gx, gy, 10 + i));
      return { x: 1.3 * q * Math.cos(th), y: q * Math.sin(th) };
    });
    found = { phase: [6 * hash(gx, gy, 2), 6 * hash(gx, gy, 3)], corners };
  }
  of.set(key, found);
  return found;
}

function drawPlates(view: TerrainView, k: Plates) {
  const { gfx: g, camX, camY, now } = view;
  const air = skylineAir(view);
  let row = NaN;
  let [top, side, alpha] = [0, 0, 0];
  eachWide(view, k.on, PLATE_ROWS, (gx, gy) => {
    const plate = plateOf(k, gx, gy);
    if (!plate) return;
    if (gy !== row) {
      row = gy;
      const fog = 0.6 * groundFog(Math.max(0, camY - gy) / DRAW_DISTANCE_TILES);
      alpha = 0.92 * Math.min(1, (PLATE_ROWS - (camY - gy)) / 3);
      top = blend(k.color, air, fog);
      side = blend(k.side, air, fog);
    }
    const x = gx + 0.22 * Math.sin(now / 5200 + plate.phase[0]) - camX;
    const y = camY - gy + 0.16 * Math.sin(now / 6100 + plate.phase[1]);
    const pts = plate.corners.map((c) => projectStanding(x + c.x, y + c.y));
    if (k.thick > 0) {
      const drop = k.thick * TILE_PX * pts[5].scale;
      g.fillStyle(side, alpha);
      fan(g, pts.map((p) => ({ x: p.x, y: p.y + drop })));
    }
    g.fillStyle(top, alpha);
    fan(g, pts);
  });
}

// Drops falling into the water, each a ring that widens and goes.
function drawRainRings(view: TerrainView) {
  const { gfx: g, camX, camY, now } = view;
  eachWide(view, FLOOD, 6, (gx, gy) => {
    if (onIsland(gx, gy)) return;
    const beat = now / 900 + 7 * hash(gx, gy, 1);
    const t = beat % 1;
    const n = Math.floor(beat);
    if (hash(gx, gy, n % 97) > 0.55) return;
    const p = projectStanding(gx + 0.8 * (hash(gx, n % 89, 2) - 0.5) - camX, camY - gy + 0.8 * (hash(gy, n % 83, 3) - 0.5));
    const w = TILE_PX * p.scale * (0.06 + 0.3 * t);
    g.lineStyle(1, 0xc4cefc, 0.5 * (1 - t));
    g.strokeEllipse(p.x, p.y, w, w * 0.36, 14);
  });
}

// Beside the floor of the battle arena, whose tiles have no ground under them
// to fill: a pool of the liquid on some of them, from its rim inward.
const ARENA = {
  lava: { rate: 0.34, air: 0.45, colors: [0xd8501e, 0xf07830, 0xff9a48, 0xffb860] },
  flood: { rate: 0.16, air: 0.3, colors: [0x7d8cd2, 0x93a1e2] },
};

export function drawArenaPool(g: Phaser.GameObjects.Graphics, tile: AccentTile, of: keyof typeof ARENA) {
  const { rate, air, colors } = ARENA[of];
  if (hash(tile.gx, tile.gy, 21) > rate) return;
  const u = TILE_PX * tile.s;
  const seed = 6 * hash(tile.gx, tile.gy, 22);
  const w = u * (0.6 + 0.5 * hash(tile.gx, tile.gy, 23));
  colors.forEach((color, k) => {
    const r = w * [1.1, 0.95, 0.75, 0.45][k];
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i < 18; i++) {
      const th = (Math.PI * 2 * i) / 18;
      const q = r * (1 + 0.16 * Math.sin(2 * th + seed) + 0.1 * Math.sin(3 * th + 2 * seed));
      pts.push({ x: tile.cx + q * Math.cos(th), y: tile.cy + 0.2 * q * Math.sin(th) });
    }
    g.fillStyle(blend(color, tile.haze, tile.depth * air), Math.min(1, tile.detail * 1.2));
    fan(g, pts);
  });
}
