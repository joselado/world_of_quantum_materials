import { blend } from '../../../../art/colors';
import { LANE_PX } from '../../../../art/perspective';
import type { ContourPoint } from '../../../../art/contours';
import { factorOfWidth } from '../../../../data/settings';
import { CANVAS_H } from '../../../../config/screen';
import { DRAW_DISTANCE_TILES, SKYLINE_Y, TILE_SCALE, frame, laneClipAt, projectStanding } from '../../projection';
import { hazeTarget, skylineAir } from '../../sky';
import { groundFog } from '../color';
import { facesCamera, facesOf } from '../bank';
import { CANYON_END_ROWS, nextOf, openRows } from '../border';
import type { EdgeFace } from '../bank';
import { reliefInView, rockHeightOf } from '../relief';
import { DRAWN_TO, SIZE_TO, comeAt } from '../standing';
import type { TerrainPlan, TerrainView } from '../types';

// 'canyon' (the Entangled Canyon, world 7): a tensor network built of rock. The
// walkable islands are the tensors, each standing on its own column, which is
// its physical leg going down into the canyon. Natural arches of the same stone
// join them, which are the bonds. Free pillars stand around the route, some of them joined to a
// neighbour and some alone, a product state.
//
// The rock beside the way lies under the plane one walks on, and what stands
// higher farther off stays under the line from the camera to the way
// (../relief.ts), so nothing of it is ever in front of the walkable ground: all of
// the road lies over all of the rock, and the impassable tiles are open (paint.ts).
const TILE_PX = TILE_SCALE * LANE_PX;

const LIT = 0xf0bd7c;
const DARK = 0x5d3b34;
const TOP = 0xdcb886;
// The strata, from the rim down: how deep each ends, in tiles, and the tint it
// gives the rock.
const STRATA: [number, number, number][] = [
  [0.12, 0xffe6b8, 0.35],
  [0.42, 0xc98a55, 0.15],
  [0.58, 0x8f3f2c, 0.5],
  [1.05, 0xd8a060, 0.2],
  [1.25, 0x8a4430, 0.42],
  [2.6, 0x9a6a4c, 0.3],
];

function hash(a: number, b: number, salt: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7 + salt * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

// A point of the rock: where it lies on the plane one walks on, how far under
// it, in tiles, and its alpha.
interface RockPoint {
  x: number;
  y: number;
  d: number;
  a: number;
}

// What the rock is drawn with. The graphics card keeps it (landRows.ts), and
// without the card it is drawn on every frame (`drawCanyonRock`).
export interface RockInk {
  // How finely the rock is cut.
  cut: Cut;
  // The air that is mixed into the colours, none where the card does it.
  haze: number;
  air: number;
  // How much of the strata there is, 0 to 1. Far off the rock is a rim and a foot in the
  // mean of their colours, and they come out of it on the way there.
  strata: number;
  // Whether they are the rock itself and no layer over it.
  whole: boolean;
  // The light on the strata while they are drawn, for a card that brings them out of their
  // mean by itself (`strataMean`), and null for everything else.
  onStrata: number | null;
  // A triangle. A face of the way's own rock has the direction it looks in.
  tri(a: RockPoint, b: RockPoint, c: RockPoint, color: number, facing: EdgeFace | null): void;
}

const point = (x: number, y: number, d: number, a = 1): RockPoint => ({ x, y, d, a });
function quad(ink: RockInk, a: RockPoint, b: RockPoint, c: RockPoint, d: RockPoint, color: number, facing: EdgeFace | null = null) {
  ink.tri(a, b, c, color, facing);
  ink.tri(a, c, d, color, facing);
}

// The colours of the strata on a face of a given light, worked out once for all
// the rock at one distance.
const LIGHTS = 24;
const table: (number[] | null)[] = [];
let tableHaze = -1;
let tableAir = -1;
function strataAt(light: number, { haze, air }: RockInk): number[] {
  if (haze !== tableHaze || air !== tableAir) {
    tableHaze = haze;
    tableAir = air;
    table.fill(null);
  }
  const k = Math.round(light * LIGHTS);
  let c = table[k];
  if (!c) {
    const l = k / LIGHTS;
    const rock = blend(DARK, LIT, l);
    c = table[k] = STRATA.map(([, tint, share]) => blend(blend(rock, blend(tint, DARK, 1 - l * 0.8), share), haze, air));
    // The mean of all but the last.
    let [mean, from] = [c[0], 0];
    for (let i = 0; i <= RIM; i++) {
      mean = blend(mean, c[i], (STRATA[i][0] - from) / STRATA[i][0]);
      from = STRATA[i][0];
    }
    c.push(mean);
  }
  return c;
}

// The mean of all but the last in no light and in all of it, each as red, green and blue from
// 0 to 1. Every one of the colours goes straight from the one to the other, and so does
// their mean.
export function strataMean(): [number[], number[]] {
  const parts = (c: number) => [16, 8, 0].map((at) => ((c >> at) & 255) / 255);
  const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);
  const [dark, lit] = [parts(DARK), parts(LIT)];
  const of = (l: number) => {
    let [mean, from] = [[0, 0, 0], 0];
    for (const [to, tint, share] of STRATA.slice(0, RIM + 1)) {
      mean = mix(mean, mix(mix(dark, lit, l), mix(parts(tint), dark, 1 - l * 0.8), share), (to - from) / to);
      from = to;
    }
    return mean;
  };
  return [of(0), of(1)];
}

const DEPTH = 2.6;
// Solid down to where the haze begins.
const clear = (t: number) => (t < 0.49 ? 1 : (1 - t) * 1.9);

// The last of the strata over the foot.
const RIM = STRATA.length - 2;

// One face of rock between two points of its upper edge, going down through
// the strata and out into the canyon's haze. `spread` moves its foot outward.
function face(ink: RockInk, a: ContourPoint, b: ContourPoint, light: number, from: number, depth: number, spreadA: number, spreadB: number, facing: EdgeFace | null = null) {
  const colors = strataAt(light, ink);
  const band = (t0: number, t1: number, a0: number, a1: number, color: number) => {
    const [d0, d1] = [from + t0 * depth, from + t1 * depth];
    quad(ink, point(a.x + spreadA * t0, a.y, d0, a0), point(b.x + spreadB * t0, b.y, d0, a0), point(b.x + spreadB * t1, b.y, d1, a1), point(a.x + spreadA * t1, a.y, d1, a1), color, facing);
  };
  const rim = STRATA[RIM][0] / DEPTH;
  if (!ink.whole) band(0, rim, 1, clear(rim), colors[STRATA.length]);
  band(rim, 1, clear(rim), clear(1), colors[RIM + 1]);
  if (!ink.whole && ink.strata <= 0) return;
  ink.onStrata = Math.round(light * LIGHTS) / LIGHTS;
  let t0 = 0;
  for (let i = 0; i <= RIM; i++) {
    const t1 = STRATA[i][0] / DEPTH;
    band(t0, t1, ink.whole ? clear(t0) : ink.strata, ink.whole ? clear(t1) : ink.strata, colors[i]);
    t0 = t1;
  }
  ink.onStrata = null;
}

export interface Pillar {
  x: number;
  y: number;
  r: number;
  // How far under the walkable plane its top lies, less than zero for one that
  // stands above it.
  sunk: number;
  seed: number;
  // Its place among the rock of its row, from the farthest on (`inOrder`).
  step: number;
  links: Pillar[];
  // Its top and the light on its faces, once they have been asked for, per number of faces.
  rings: ContourPoint[][];
  light: number[][];
}

interface Bridge {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  // Whether it runs away from the camera, or across the view.
  along: boolean;
}

interface Canyon {
  rows: Map<number, Pillar[]>;
  // Per tile of the plan, the bridge it lies on.
  spans: (Bridge | null)[][];
}

const canyons = new WeakMap<TerrainPlan, Canyon>();
const CELL = 2;
// Out to the widest lane that is in view.
const MARGIN = 46;

function canyonOf(view: TerrainView): Canyon {
  let c = canyons.get(view.plan);
  if (!c) canyons.set(view.plan, (c = build(view.plan, openRows(view)!)));
  return c;
}

const pathOf = ({ tiles }: TerrainPlan) => (x: number, y: number) => tiles[y]?.[x]?.kind === 'path';

// The pillar of a cell, or none.
function pillarIn(cx: number, cy: number, [firstOpen, lastOpen]: [number, number], farEdgeRow: number, path: (x: number, y: number) => boolean): Pillar | null {
  if (hash(cx, cy, 1) > 0.62) return null;
  if ((cy + 0.25) * CELL < firstOpen || (cy + 0.75) * CELL > lastOpen - 0.5) return null;
  const x = (cx + 0.25 + 0.5 * hash(cx, cy, 2)) * CELL;
  const y = (cy + 0.25 + 0.5 * hash(cx, cy, 3)) * CELL;
  const land = reliefInView();
  const tall = land?.rocks ? Math.max(0, rockHeightOf(land, x, y)) : 0;
  const r = (0.34 + 0.42 * hash(cx, cy, 4) ** 1.5) * (1 + 0.16 * tall);
  for (let yy = Math.floor(y - r - 0.6); yy <= Math.ceil(y + r + 0.6); yy++) {
    for (let xx = Math.floor(x - r - 0.6); xx <= Math.ceil(x + r + 0.6); xx++) {
      if (path(xx, Math.max(farEdgeRow, yy)) && Math.abs(xx - x) < r + 0.62 && Math.abs(yy - y) < r + 0.62) return null;
    }
  }
  return { x, y, r, sunk: 0.15 + 0.7 * hash(cx, cy, 5) - tall, seed: hash(cx, cy, 6) * 100, step: 1, links: [], rings: [], light: [] };
}

// The pillars that stand in the two rows of tiles from `y` on, for the country past the
// rows (../farGround.ts), and what one of them looks like from there.
export function* pillarsFrom(view: TerrainView, y: number, from: number, to: number): Generator<Pillar, void, void> {
  const { plan } = view;
  const [open, path] = [openRows(view)!, pathOf(plan)];
  for (let cx = Math.floor(from / CELL); cx <= to / CELL; cx++) {
    const p = pillarIn(cx, Math.floor(y / CELL), open, plan.farEdgeRow, path);
    if (p) yield p;
  }
}
export const FAR_ROCK = { top: TOP, light: blend(DARK, LIT, 0.72), dark: blend(DARK, LIT, 0.3) };

function build(plan: TerrainPlan, [firstOpen, lastOpen]: [number, number]): Canyon {
  const { tiles, farEdgeRow } = plan;
  const cols = tiles[0].length;
  const path = pathOf(plan);

  // A bridge is where the way is as narrow as the generator makes one.
  const narrow = Math.max(2, Math.round(2 * factorOfWidth(cols)));
  const run = (x: number, y: number, dx: number, dy: number) => {
    let n = 1;
    for (const s of [1, -1]) for (let k = 1; path(x + s * k * dx, y + s * k * dy); k++) n++;
    return n;
  };
  const way = tiles.map((row, y) =>
    row.map((_t, x) => {
      if (!path(x, y) || y <= farEdgeRow) return 0;
      const across = run(x, y, 1, 0);
      const along = run(x, y, 0, 1);
      if (across <= narrow && along > across) return 1;
      if (along <= narrow && across > along) return 2;
      return 0;
    })
  );
  const spans: (Bridge | null)[][] = way.map((row) => row.map(() => null));
  way.forEach((row, y) =>
    row.forEach((w, x) => {
      if (!w || spans[y][x]) return;
      let x1 = x;
      while (way[y][x1 + 1] === w) x1++;
      let y1 = y;
      while (way[y1 + 1]?.[x] === w && way[y1 + 1][x1] === w) y1++;
      const b = { x0: x - 0.5, x1: x1 + 0.5, y0: y - 0.5, y1: y1 + 0.5, along: w === 1 };
      for (let yy = y; yy <= y1; yy++) for (let xx = x; xx <= x1; xx++) spans[yy][xx] = b;
    })
  );

  // One pillar to a cell at most, thrown about inside it, clear of the way.
  const rows = new Map<number, Pillar[]>();
  const byCell = new Map<string, Pillar>();
  for (let cy = Math.floor((farEdgeRow - DRAW_DISTANCE_TILES - 2) / CELL); cy <= tiles.length / CELL; cy++) {
    for (let cx = Math.floor(-MARGIN / CELL); cx <= (cols + MARGIN) / CELL; cx++) {
      const p = pillarIn(cx, cy, [firstOpen, lastOpen], farEdgeRow, path);
      if (!p) continue;
      for (const [dx, dy, salt] of [[-1, 0, 7], [0, -1, 8]]) {
        const other = byCell.get(`${cx + dx},${cy + dy}`);
        if (other && hash(cx, cy, salt) < 0.45) p.links.push(other);
      }
      byCell.set(`${cx},${cy}`, p);
      // The rock past the last row belongs to it.
      const key = Math.min(tiles.length - 1, Math.round(p.y));
      if (!rows.has(key)) rows.set(key, []);
      rows.get(key)!.push(p);
    }
  }
  rows.forEach(inOrder);
  return { rows, spans };
}

// The rock of a row in its places: the far wall, the pillars, and the way's own.
const PILLAR_STEPS = 6;
const WAY_STEP = PILLAR_STEPS + 1;
// Two pillars that can meet on the screen never have the same place, since then parts of
// each would lie over the other. So a pillar comes after the farther ones beside it.
function inOrder(row: Pillar[]) {
  const done: Pillar[] = [];
  for (const p of [...row].sort((a, b) => a.y - b.y)) {
    for (const o of done) if (Math.abs(o.x - p.x) < 1.5 * CELL) p.step = Math.max(p.step, Math.min(PILLAR_STEPS, o.step + 1));
    done.push(p);
  }
}

// The far wall and the strip of stone between its rim and the next world's land,
// over the straight edge of that land, from one column to another. A road that runs
// on into that land is not covered.
function farWall(ink: RockInk, plan: TerrainPlan, from: number, to: number, road: boolean) {
  const end = plan.farEdgeRow - CANYON_END_ROWS + 0.5;
  // The rim winds, and each stretch of the wall takes the light by its turn.
  const rimAt = (x: number) => 0.7 + 0.42 * Math.sin(x * 0.55) + 0.2 * Math.sin(x * 1.45 + 1) + 0.08 * Math.sin(x * 4.1);
  const shore = (x: number) => (road ? 0 : 0.55 + 0.35 * Math.sin(x * 0.7 + 2) + 0.18 * Math.sin(x * 1.9));
  const step = 0.5;
  const top = blend(TOP, ink.haze, ink.air);
  for (let x0 = from; x0 < to; x0 += step) {
    const x1 = x0 + step;
    const [r0, r1] = [rimAt(x0), rimAt(x1)];
    face(ink, { x: x0, y: end + r0 }, { x: x1, y: end + r1 }, Math.min(0.95, Math.max(0.05, 0.44 + 0.55 * ((r1 - r0) / step))), 0, DEPTH, 0, 0);
    quad(ink, point(x0, end - shore(x0), 0), point(x1, end - shore(x1), 0), point(x1, end + r1, 0), point(x0, end + r0, 0), top);
  }
}

// The air at a distance: the world's own near by, the sky's foot far off.
const airOf = (view: TerrainView, far: number) => blend(hazeTarget(view, canyonBiome(view)), skylineAir(view), Math.min(1, far * 1.1));

// The world whose canyon is in view: this one, or the next one seen from it.
const canyonBiome = (view: TerrainView) => (view.biome.wallTheme === 'canyon' ? view.biome : nextOf(view)!);

// The canyon's floor, far down in its own haze, behind all of the land: the part of it
// from one height of the frame to another. On the skyline it is the air that is over
// everything there.
export function drawCanyonFloor(g: Phaser.GameObjects.Graphics, view: TerrainView, from: number, to: number) {
  const deep = canyonBiome(view).ground;
  const mid = blend(deep, airOf(view, 0.8), 0.42);
  const stops: [number, number][] = [[SKYLINE_Y, skylineAir(view)], [SKYLINE_Y + FLOOR_CLEARS, mid], [CANVAS_H, deep]];
  const at = (y: number) => {
    const i = y <= stops[1][0] ? 0 : 1;
    const [[y0, a], [y1, b]] = [stops[i], stops[i + 1]];
    return blend(a, b, Math.min(1, Math.max(0, (y - y0) / (y1 - y0))));
  };
  for (const [y0, y1] of [[from, Math.min(to, stops[1][0])], [Math.max(from, stops[1][0]), to]]) {
    if (y1 <= y0) continue;
    g.fillGradientStyle(at(y0), at(y0), at(y1), at(y1), 1);
    g.fillRect(frame.x0, y0, frame.x1 - frame.x0, y1 - y0);
  }
}
// How far under the skyline the haze over it begins to clear.
const FLOOR_CLEARS = 120;

// The faces of the front half of a pillar, the pieces of an arch, and how many steps of the
// way's edge go to one face of its side. They are the same at every distance, since fewer of
// them give the rock another outline. Rock that is drawn on every frame is cut more roughly.
interface Cut {
  faces: number;
  arch: number;
  stride: 1 | 2;
}
export const KEPT_CUT: Cut = { faces: 6, arch: 6, stride: 1 };
const DRAWN_CUT: Cut = { faces: 3, arch: 4, stride: 2 };

// The rock of one row, one column after another. `place` is told the column, and
// which of the row's rock comes next, from the farthest (0) to the way's own (WAY_STEP).
export function* rockOfRow(ink: RockInk, view: TerrainView, gy: number, from: number, to: number, place: (gx: number, step: number) => void): Generator<void, void, void> {
  const { plan, gate } = view;
  const { rows, spans } = canyonOf(view);
  const pillars = rows.get(gy) ?? [];
  const contours = plan.contours[gy];
  const roadRunsOn = !gate || gate.next !== null;
  const wall = view.biome.wallTheme === 'canyon' && gy === plan.farEdgeRow - CANYON_END_ROWS + 1;
  const road = (x: number) => roadRunsOn && plan.tiles[plan.farEdgeRow][x]?.kind === 'path';
  for (let x = from; x < to; x++) {
    place(x, 0);
    if (wall) farWall(ink, plan, x - 0.5, x + 0.5, road(x));
    for (const p of pillars) {
      if (Math.round(p.x) !== x) continue;
      place(x, p.step);
      pillar(ink, p);
    }
    // Past the grid the way runs straight on, between straight sides.
    if (gy < plan.farEdgeRow && road(x)) {
      place(x, WAY_STEP);
      for (const d of [-1, 1]) {
        if (road(x + d)) continue;
        const f: EdgeFace = { ax: x + d / 2, ay: gy - 0.5, bx: x + d / 2, by: gy + 0.5, nx: d, ny: 0, light: 0.46 - 0.4 * d };
        face(ink, { x: f.ax, y: f.ay }, { x: f.bx, y: f.by }, f.light, 0, DEPTH, 0, 0, f);
      }
      yield;
      continue;
    }
    const contour = contours?.[x];
    if (contour && plan.tiles[gy][x].kind === 'path') {
      place(x, WAY_STEP);
      const span = spans[gy][x];
      for (const f of facesOf(contour, ink.cut.stride)) {
        const [a, b] = [{ x: f.ax, y: f.ay }, { x: f.bx, y: f.by }];
        if (span) archFace(ink, a, b, 0, 0, archDepth(span, a), archDepth(span, b), f.light, f);
        else face(ink, a, b, f.light, 0, DEPTH, 0, 0, f);
      }
    }
    yield;
  }
}

// All of the rock, for a renderer that does not keep it. It stands nearer than
// the next world's land, which begins where the canyon ends, so it is drawn over
// that.
export function drawCanyonRock(view: TerrainView) {
  const { plan, camX, camY, gfx: g } = view;
  const at = (p: RockPoint) => {
    const q = projectStanding(p.x - camX, Math.max(-3, camY - p.y));
    q.y += p.d * TILE_PX * q.scale;
    return q;
  };
  let last = -1;
  const ink: RockInk = {
    cut: DRAWN_CUT,
    haze: airOf(view, 0.8),
    air: 0,
    strata: 0,
    whole: false,
    onStrata: null,
    tri(a, b, c, color, facing) {
      if (facing && !facesCamera(facing, camX, camY)) return;
      const [p, q, r] = [at(a), at(b), at(c)];
      if (Math.min(p.y, q.y, r.y) > CANVAS_H || Math.min(p.x, q.x, r.x) > frame.x1 || Math.max(p.x, q.x, r.x) < frame.x0) return;
      const solid = a.a + b.a + c.a > 2.99;
      if (!solid) g.fillGradientStyle(color, color, color, color, a.a, b.a, c.a, c.a);
      else if (color !== last) g.fillStyle(color, 1);
      last = solid ? color : -1;
      g.fillTriangle(p.x, p.y, q.x, q.y, r.x, r.y);
    },
  };
  const [from, to] = openRows(view)!;
  const first = Math.max(Math.floor(camY - DRAW_DISTANCE_TILES), from);
  for (let y = first; y <= Math.min(to, plan.tiles.length - 1, Math.floor(camY) + 3); y++) {
    const ahead = camY - y;
    ink.air = Math.min(0.92, groundFog(Math.min(1, Math.max(0, ahead / DRAW_DISTANCE_TILES))) * 0.75);
    ink.strata = comeAt(DRAWN_TO[1], ahead);
    ink.whole = ink.strata >= 1;
    const clip = laneClipAt(Math.max(0, ahead)) + 2;
    const row = rockOfRow(ink, view, y, Math.floor(camX - clip), Math.ceil(camX + clip), () => {});
    while (!row.next().done);
  }
}
// Up to how far ahead the card shows the strata, in tiles: a little less than the distance at
// which the far size ends (landRows.ts), since a pillar reaches beyond its own row.
export const STRATA_TILES = SIZE_TO[1] - 1;

// The outline of a pillar's top in tiles from its middle, from the right round
// by the front, and the light on each face of its front half.
function ringOf(p: Pillar, faces: number): ContourPoint[] {
  p.light[faces] = Array.from({ length: faces + 1 }, (_, i) => Math.min(1, Math.max(0, 0.44 - 0.5 * Math.cos((Math.PI * (i - 0.5)) / faces) + 0.14 * (hash(p.seed, i, 3) - 0.5))));
  return Array.from({ length: faces * 2 }, (_, i) => {
    const th = (Math.PI * i) / faces;
    const r = p.r * (1 + 0.09 * Math.sin(th * 3 + p.seed) + 0.04 * Math.sin(th * 5 + p.seed * 2));
    return { x: p.x + r * Math.cos(th), y: p.y + r * Math.sin(th) };
  });
}

function pillar(ink: RockInk, p: Pillar) {
  const { faces } = ink.cut;
  const ring = (p.rings[faces] ??= ringOf(p, faces));
  // The arches to its neighbours, behind it.
  for (const o of p.links) arch(ink, p, o);
  // The front half of its side, from the right round to the left.
  for (let i = 1; i <= faces; i++) {
    const th = (Math.PI * i) / faces;
    face(ink, ring[i - 1], ring[i], p.light[faces][i], p.sunk, 2.4 + Math.max(0, 0.5 - p.sunk), 0.3 * Math.cos(th - Math.PI / faces), 0.3 * Math.cos(th));
  }
  const top = blend(TOP, ink.haze, ink.air);
  const lid = ring.map((q) => point(q.x, q.y, p.sunk));
  for (let i = 2; i < lid.length; i++) ink.tri(lid[0], lid[i - 1], lid[i], top, null);
}

// How far the rock of a natural arch hangs under its top: thin at the crown
// and running down into the column at either end.
const CROWN = 0.24;
const SPRING = 1.5;
const archAt = (t: number) => CROWN + SPRING * Math.abs(2 * t - 1) ** 2.4;

function archDepth(b: Bridge, p: ContourPoint): number {
  const t = b.along ? (p.y - b.y0) / (b.y1 - b.y0) : (p.x - b.x0) / (b.x1 - b.x0);
  return archAt(Math.min(1, Math.max(0, t)));
}

// The side of an arch between two points of its upper edge, `fromA` and `fromB`
// under the plane: the canyon's own strata, cut off along the arch's underside,
// which is in shade.
function archFace(ink: RockInk, a: ContourPoint, b: ContourPoint, fromA: number, fromB: number, da: number, db: number, light: number, facing: EdgeFace | null) {
  const colors = strataAt(light, ink);
  const [atA, atB] = [(d: number) => point(a.x, a.y, fromA + d), (d: number) => point(b.x, b.y, fromB + d)];
  // The rock is seen down to here, and under that its shade.
  const [sa, sb] = [da * 0.82, db * 0.82];
  let t0 = 0;
  for (let i = 0; i < STRATA.length; i++) {
    const end = STRATA[i][0];
    const [ya0, yb0, ya1, yb1] = [Math.min(t0, sa), Math.min(t0, sb), Math.min(end, sa), Math.min(end, sb)];
    if (ya0 === ya1 && yb0 === yb1) break;
    quad(ink, atA(ya0), atB(yb0), atB(yb1), atA(ya1), colors[i], facing);
    t0 = end;
  }
  quad(ink, atA(sa), atB(sb), atB(db), atA(da), blend(blend(DARK, 0x000000, 0.2), ink.haze, ink.air), facing);
}

// A natural arch from a pillar to its neighbour, its top narrower in the
// middle than where it leaves the rock.
function arch(ink: RockInk, p: Pillar, o: Pillar) {
  const len = Math.hypot(o.x - p.x, o.y - p.y);
  // From rim to rim, a little inside the rock of both.
  const from = (0.8 * p.r) / len;
  const to = 1 - (0.8 * o.r) / len;
  const [ux, uy] = [(o.x - p.x) / len, (o.y - p.y) / len];
  // The side of the arch that is turned to the camera.
  const [sx, sy] = ux >= 0 ? [-uy, ux] : [uy, -ux];
  const side = (v: number, s: number) => {
    const w = (0.09 + 0.13 * Math.abs(2 * v - 1) ** 2 + 0.02 * Math.sin(v * 17 + p.seed)) * s;
    const t = from + (to - from) * v;
    return point(p.x + (o.x - p.x) * t + sx * w, p.y + (o.y - p.y) * t + sy * w, p.sunk + (o.sunk - p.sunk) * t + 0.12 * Math.sin(Math.PI * v));
  };
  const top = blend(TOP, ink.haze, ink.air);
  const steps = ink.cut.arch;
  for (let i = 1; i <= steps; i++) {
    const [t0, t1] = [(i - 1) / steps, i / steps];
    const [a, b] = [side(t0, 1), side(t1, 1)];
    archFace(ink, a, b, a.d, b.d, archAt(t0) * 0.75, archAt(t1) * 0.75, 0.42, null);
    quad(ink, a, b, side(t1, -1), side(t0, -1), top);
  }
}
