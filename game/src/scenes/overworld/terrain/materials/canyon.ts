import Phaser from 'phaser';
import { blend } from '../../../../art/colors';
import { LANE_PX } from '../../../../art/perspective';
import type { ProjectedPoint } from '../../../../art/perspective';
import { BASE_GRID_W } from '../../../../data/settings';
import { CANVAS_H, CANVAS_W } from '../../../../config/screen';
import { DRAW_DISTANCE_TILES, SKYLINE_Y, TILE_SCALE, laneClipAt, projectStanding } from '../../projection';
import { hazeTarget, skylineAir } from '../../sky';
import { groundFog } from '../color';
import { facesCamera, facesOf } from '../bank';
import type { TerrainPlan, TerrainView } from '../types';

// 'canyon' (the Entangled Canyon, world 7): a tensor network built of rock. The
// walkable islands are the tensors, each standing on its own column, which is
// its physical leg going down into the canyon. Natural arches of the same stone
// join them, which are the bonds. Free pillars stand around the route, some of them joined to a
// neighbour and some alone, a product state.
//
// All of the rock lies under the plane one walks on, and the camera is above
// that plane, so nothing of it ever stands in front of the walkable ground: it
// is painted whole, farthest first, before the ground sweep, and the sweep
// leaves the impassable tiles open (paint.ts).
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

const drop = (p: ProjectedPoint, d: number) => p.y + d * TILE_PX * p.scale;

// The colours of the strata on a face of a given light, worked out once for all
// the rock at one distance.
const LIGHTS = 24;
const table: (number[] | null)[] = [];
let tableHaze = -1;
let tableAir = -1;
function strataAt(light: number, haze: number, air: number): number[] {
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
  }
  return c;
}

// One face of rock between two points of its upper edge, going down through
// the strata and out into the canyon's haze. `spread` moves its foot outward.
function face(g: Phaser.GameObjects.Graphics, a: ProjectedPoint, b: ProjectedPoint, light: number, haze: number, air: number, from: number, depth: number, spreadA = 0, spreadB = 0, bands = STRATA.length) {
  const colors = strataAt(light, haze, air);
  const at = (p: ProjectedPoint, t: number, spread: number) => ({ x: p.x + spread * t * TILE_PX * p.scale, y: drop(p, from + t * depth) });
  let t0 = 0;
  for (let i = STRATA.length - bands; i < STRATA.length; i++) {
    const end = STRATA[i][0];
    const t1 = end / 2.6;
    const c = colors[i];
    const alpha = (t: number) => Math.min(1, (1 - t) * 1.9);
    const [a0, a1] = [alpha(t0), alpha(t1)];
    const p = at(a, t0, spreadA);
    const q = at(b, t0, spreadB);
    const r = at(b, t1, spreadB);
    const s = at(a, t1, spreadA);
    // Solid down to where the haze begins.
    if (a1 >= 1) g.fillStyle(c, 1);
    else g.fillGradientStyle(c, c, c, c, a0, a0, a1, a1);
    g.fillTriangle(p.x, p.y, q.x, q.y, r.x, r.y);
    if (a1 < 1) g.fillGradientStyle(c, c, c, c, a0, a1, a1, a1);
    g.fillTriangle(p.x, p.y, r.x, r.y, s.x, s.y);
    t0 = t1;
  }
}

interface Pillar {
  x: number;
  y: number;
  r: number;
  // How far under the walkable plane its top lies.
  sunk: number;
  seed: number;
  links: Pillar[];
  // Per number of faces it is drawn with.
  rings: { x: number; y: number }[][];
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
// How many rows past the pass the canyon still goes on.
export const CANYON_END_ROWS = 3;
const CELL = 2;
const MARGIN = 16;

function canyonOf(plan: TerrainPlan): Canyon {
  let c = canyons.get(plan);
  if (!c) canyons.set(plan, (c = build(plan)));
  return c;
}

function build(plan: TerrainPlan): Canyon {
  const { tiles, farEdgeRow } = plan;
  const cols = tiles[0].length;
  const path = (x: number, y: number) => tiles[y]?.[x]?.kind === 'path';

  // A bridge is where the way is as narrow as the generator makes one.
  const narrow = Math.max(2, Math.round((2 * cols) / BASE_GRID_W));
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
      if (hash(cx, cy, 1) > 0.62) continue;
      if ((cy + 0.25) * CELL < farEdgeRow - CANYON_END_ROWS + 1) continue;
      const x = (cx + 0.25 + 0.5 * hash(cx, cy, 2)) * CELL;
      const y = (cy + 0.25 + 0.5 * hash(cx, cy, 3)) * CELL;
      const r = 0.34 + 0.42 * hash(cx, cy, 4) ** 1.5;
      let free = true;
      for (let yy = Math.floor(y - r - 0.6); yy <= Math.ceil(y + r + 0.6); yy++) {
        for (let xx = Math.floor(x - r - 0.6); xx <= Math.ceil(x + r + 0.6); xx++) {
          if (path(xx, Math.max(farEdgeRow, yy)) && Math.abs(xx - x) < r + 0.62 && Math.abs(yy - y) < r + 0.62) free = false;
        }
      }
      if (!free) continue;
      const p: Pillar = { x, y, r, sunk: 0.15 + 0.7 * hash(cx, cy, 5), seed: hash(cx, cy, 6) * 100, links: [], rings: [], light: [] };
      for (const [dx, dy, salt] of [[-1, 0, 7], [0, -1, 8]]) {
        const other = byCell.get(`${cx + dx},${cy + dy}`);
        if (other && hash(cx, cy, salt) < 0.45) p.links.push(other);
      }
      byCell.set(`${cx},${cy}`, p);
      const key = Math.round(y);
      if (!rows.has(key)) rows.set(key, []);
      rows.get(key)!.push(p);
    }
  }
  return { rows, spans };
}

// The strip of stone between the canyon's far rim and the next world's land,
// over the straight edge of that land.
export function drawFarShore(view: TerrainView) {
  const { gfx: g, camX, camY } = view;
  const ahead = camY - (view.plan.farEdgeRow - CANYON_END_ROWS + 0.5);
  if (ahead > DRAW_DISTANCE_TILES) return;
  const far = groundFog(Math.max(0, ahead) / DRAW_DISTANCE_TILES);
  g.fillStyle(blend(TOP, airOf(view, far), far * 0.75), 1);
  const clip = laneClipAt(Math.max(0, ahead));
  const step = 0.5;
  const shore = (x: number) => 0.55 + 0.35 * Math.sin(x * 0.7 + 2) + 0.18 * Math.sin(x * 1.9);
  for (let k = Math.floor((camX - clip) / step); k <= (camX + clip) / step; k++) {
    const [x0, x1] = [k * step - camX, (k + 1) * step - camX];
    const [a, b] = [projectStanding(x0, Math.max(-3, ahead + shore(k * step))), projectStanding(x1, Math.max(-3, ahead + shore((k + 1) * step)))];
    const [c, d] = [projectStanding(x1, Math.max(-3, ahead - 0.05)), projectStanding(x0, Math.max(-3, ahead - 0.05))];
    g.fillTriangle(a.x, a.y, b.x, b.y, c.x, c.y);
    g.fillTriangle(a.x, a.y, c.x, c.y, d.x, d.y);
  }
}

// The air at a distance: the world's own near by, the sky's foot far off.
const airOf = (view: TerrainView, far: number) => blend(hazeTarget(view, view.biome), skylineAir(view), Math.min(1, far * 1.1));

// The canyon's floor, far down in its own haze, and all of the rock.
export function drawCanyon(view: TerrainView) {
  const g = view.gfx;
  const { plan, camX, camY } = view;
  const haze = airOf(view, 0.8);
  const { rows, spans } = canyonOf(plan);
  const deep = view.biome.ground;
  const mid = blend(deep, haze, 0.42);
  g.fillGradientStyle(haze, haze, mid, mid, 1);
  g.fillRect(0, SKYLINE_Y - 2, CANVAS_W, 92);
  g.fillGradientStyle(mid, mid, deep, deep, 1);
  g.fillRect(0, SKYLINE_Y + 90, CANVAS_W, CANVAS_H - SKYLINE_Y - 90);

  // The far wall, under the edge of the next world's land.
  const end = plan.farEdgeRow - CANYON_END_ROWS + 0.5;
  if (camY - end < DRAW_DISTANCE_TILES) {
    const ahead = camY - end;
    const air = Math.min(0.92, groundFog(Math.min(1, Math.max(0, ahead / DRAW_DISTANCE_TILES))) * 0.75);
    const clip = laneClipAt(ahead);
    // The rim winds, and each stretch of the wall takes the light by its turn.
    const rimAt = (x: number) => 0.7 + 0.42 * Math.sin(x * 0.55) + 0.2 * Math.sin(x * 1.45 + 1) + 0.08 * Math.sin(x * 4.1);
    const step = 0.4;
    const ledge = blend(TOP, haze, air);
    for (let k = Math.floor((camX - clip) / step); k <= (camX + clip) / step; k++) {
      const [x0, x1] = [k * step, (k + 1) * step];
      const [r0, r1] = [rimAt(x0), rimAt(x1)];
      const a = projectStanding(x0 - camX, Math.max(-3, ahead - r0));
      const b = projectStanding(x1 - camX, Math.max(-3, ahead - r1));
      face(g, a, b, Math.min(0.95, Math.max(0.05, 0.44 + 0.55 * ((r1 - r0) / step))), haze, air, 0, 2.6);
      const c = projectStanding(x1 - camX, ahead);
      const d = projectStanding(x0 - camX, ahead);
      g.fillStyle(ledge, 1);
      g.fillTriangle(a.x, a.y, b.x, b.y, c.x, c.y);
      g.fillTriangle(a.x, a.y, c.x, c.y, d.x, d.y);
    }
  }

  for (let y = Math.floor(camY - DRAW_DISTANCE_TILES); y <= Math.floor(camY) + 3; y++) {
    const ahead = camY - y;
    const air = Math.min(0.92, groundFog(Math.min(1, Math.max(0, ahead / DRAW_DISTANCE_TILES))) * 0.75);
    const clip = laneClipAt(Math.max(0, ahead)) + 1;
    for (const p of rows.get(y) ?? []) if (Math.abs(p.x - camX) < clip) drawPillar(g, p, camX, camY, haze, air);
    const contours = plan.contours[y];
    if (!contours) continue;
    for (let x = 0; x < contours.length; x++) {
      const contour = contours[x];
      if (!contour || plan.tiles[y][x].kind !== 'path' || Math.abs(x - camX) > clip) continue;
      // Longer faces where a step of the outline is a few pixels.
      const span = spans[y][x];
      for (const f of facesOf(contour, ahead > 6 ? 2 : 1)) {
        if (!facesCamera(f, camX, camY)) continue;
        const pa = projectStanding(f.ax - camX, Math.max(-3, camY - f.ay));
        const pb = projectStanding(f.bx - camX, Math.max(-3, camY - f.by));
        if (span) archFace(g, pa, pb, archDepth(span, { x: f.ax, y: f.ay }), archDepth(span, { x: f.bx, y: f.by }), f.light, haze, air);
        else face(g, pa, pb, f.light, haze, air, 0, 2.6, 0, 0, pa.scale > 0.34 ? 6 : 3);
      }
    }
  }
}

// The outline of a pillar's top in tiles from its middle, from the right round
// by the front, and the light on each face of its front half.
function ringOf(p: Pillar, faces: number): { x: number; y: number }[] {
  p.light[faces] = Array.from({ length: faces + 1 }, (_, i) => Math.min(1, Math.max(0, 0.44 - 0.5 * Math.cos((Math.PI * (i - 0.5)) / faces) + 0.14 * (hash(p.seed, i, 3) - 0.5))));
  return Array.from({ length: faces * 2 }, (_, i) => {
    const th = (Math.PI * i) / faces;
    const r = p.r * (1 + 0.09 * Math.sin(th * 3 + p.seed) + 0.04 * Math.sin(th * 5 + p.seed * 2));
    return { x: r * Math.cos(th), y: r * Math.sin(th) };
  });
}

function drawPillar(g: Phaser.GameObjects.Graphics, p: Pillar, camX: number, camY: number, haze: number, air: number) {
  const ahead = camY - p.y;
  if (ahead < -3) return;
  const centre = projectStanding(p.x - camX, ahead);
  if (drop(centre, p.sunk) > CANVAS_H + TILE_PX) return;
  // Fewer faces and strata where they are only a few pixels.
  const near = centre.scale > 0.4;
  const faces = centre.scale > 0.6 ? 8 : near ? 6 : 3;
  if (centre.x + 2 * TILE_PX * centre.scale < 0 || centre.x - 2 * TILE_PX * centre.scale > CANVAS_W) return;
  const ring = (p.rings[faces] ??= ringOf(p, faces)).map((q) => projectStanding(p.x + q.x - camX, ahead - q.y));
  // The arches to its neighbours, behind it.
  for (const o of p.links) drawArch(g, p, o, camX, camY, haze, air, near);
  // The front half of its side, from the right round to the left.
  for (let i = 1; i <= faces; i++) {
    const th = (Math.PI * i) / faces;
    face(g, ring[i - 1], ring[i], p.light[faces][i], haze, air, p.sunk, 2.4, 0.3 * Math.cos(th - Math.PI / faces), 0.3 * Math.cos(th), near ? 6 : 2);
  }
  g.fillStyle(blend(TOP, haze, air), 1);
  for (const q of ring) q.y = drop(q, p.sunk);
  for (let i = 2; i < ring.length; i++) g.fillTriangle(ring[0].x, ring[0].y, ring[i - 1].x, ring[i - 1].y, ring[i].x, ring[i].y);
}

// How far the rock of a natural arch hangs under its top: thin at the crown
// and running down into the column at either end.
const CROWN = 0.24;
const SPRING = 1.5;
const archAt = (t: number) => CROWN + SPRING * Math.abs(2 * t - 1) ** 2.4;

function archDepth(b: Bridge, p: { x: number; y: number }): number {
  const t = b.along ? (p.y - b.y0) / (b.y1 - b.y0) : (p.x - b.x0) / (b.x1 - b.x0);
  return archAt(Math.min(1, Math.max(0, t)));
}

// The side of an arch between two points of its upper edge: the canyon's own
// strata, cut off along the arch's underside, which is in shade.
function archFace(g: Phaser.GameObjects.Graphics, a: ProjectedPoint, b: ProjectedPoint, da: number, db: number, light: number, haze: number, air: number) {
  const colors = strataAt(light, haze, air);
  let t0 = 0;
  for (let i = 0; i < STRATA.length; i++) {
    const end = STRATA[i][0];
    const c = colors[i];
    const [ya0, yb0, ya1, yb1] = [Math.min(t0, da), Math.min(t0, db), Math.min(end, da), Math.min(end, db)];
    if (ya0 === ya1 && yb0 === yb1) break;
    g.fillStyle(c, 1);
    g.fillTriangle(a.x, drop(a, ya0), b.x, drop(b, yb0), b.x, drop(b, yb1));
    g.fillTriangle(a.x, drop(a, ya0), b.x, drop(b, yb1), a.x, drop(a, ya1));
    t0 = end;
  }
  const under = blend(blend(DARK, 0x000000, 0.25), haze, air);
  g.fillStyle(under, 0.8);
  g.fillTriangle(a.x, drop(a, da * 0.82), b.x, drop(b, db * 0.82), b.x, drop(b, db));
  g.fillTriangle(a.x, drop(a, da * 0.82), b.x, drop(b, db), a.x, drop(a, da));
}

// A natural arch from a pillar to its neighbour, its top narrower in the
// middle than where it leaves the rock.
function drawArch(g: Phaser.GameObjects.Graphics, p: Pillar, o: Pillar, camX: number, camY: number, haze: number, air: number, near: boolean) {
  const steps = near ? 10 : 4;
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
    const q = projectStanding(p.x + (o.x - p.x) * t + sx * w - camX, Math.max(-3, camY - (p.y + (o.y - p.y) * t + sy * w)));
    return { x: q.x, y: drop(q, p.sunk + (o.sunk - p.sunk) * t + 0.12 * Math.sin(Math.PI * v)), scale: q.scale };
  };
  const top = blend(TOP, haze, air);
  for (let i = 1; i <= steps; i++) {
    const [t0, t1] = [(i - 1) / steps, i / steps];
    const [a, b, c, d] = [side(t0, 1), side(t1, 1), side(t1, -1), side(t0, -1)];
    archFace(g, a, b, archAt(t0) * 0.75, archAt(t1) * 0.75, 0.42, haze, air);
    g.fillStyle(top, 1);
    g.fillTriangle(a.x, a.y, b.x, b.y, c.x, c.y);
    g.fillTriangle(a.x, a.y, c.x, c.y, d.x, d.y);
  }
}
