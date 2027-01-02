import Phaser from 'phaser';
import { blend } from '../../../art/colors';
import { COUNTRY_TILES, KEPT_TILES, farOrderOf, gridW, laneClipAt } from '../projection';
import type { WorldLook } from '../../../ultraquantum';
import { BANKS, facesOf } from './bank';
import { isOpen, rowAt } from './border';
import { LandLayer, LandWriter, Look, addLandLayer } from './landMesh';
import type { Piece } from './landMesh';
import { DEEP, DRY, dropOf, fill, lit, risenOn, shore, shoreParts, solid } from './landRows';
import { FAR_ROCK, pillarsFrom } from './materials/canyon';
import { heightOf, reliefInView } from './relief';
import type { Relief } from './relief';
import { forgetRowColors, groundColors } from './rowColor';
import type { TerrainPlan, TerrainTile, TerrainView } from './types';

// The country past the rows that are drawn tile by tile. The land there has the same
// heights, the same road and the same colours (relief.ts, rowColor.ts), as one surface
// of larger pieces, and it goes on until there is only air. So a hill has its place and
// its height from the first moment it is seen, and on the walk toward it the camera
// alone moves it on the screen. The pieces have one size at every distance, so that no
// hill changes its shape in sight. What stands on the land, the trees and the rubble,
// comes out of the air on it (landMesh.ts's SEEN_TILES).
//
// It lies in a layer of its own, behind the landmarks, and both take their place in the
// depth buffer by their distance (projection.ts's farDepthAt), so a hill before a
// mountain hides its foot.

// A stretch of it is so many rows deep, and its pieces are as wide. Inside the grid they
// are single tiles, so the road and the water keep their edges, and so far to its sides
// that they have left the frame before the rows take over they are wider.
const TILES = 2;
const WIDE = 4;
const WIDE_FROM = 24;
// Farther than this the foot of a pillar is the air itself.
const FEET_TILES = 56;
// What lies farther than this is nearly all air. At the entrance of a world it is built over
// the first dozen frames, so that the player does not wait for it. An arena is drawn once
// and has it at once.
const LATER_TILES = 48;
// It begins under the last of the rows, and a little lower, so that they lie over it.
const FROM = KEPT_TILES - 3;
const UNDER = 0.06;
// Its memory, which is far less than that of the rows.
const ROOM = 1 << 15;

interface Stretch extends Piece {
  // Where each of its columns begins, from the left, and one more for the end of all.
  starts: Int32Array;
  // The same for what one sees through, the foot of the rock.
  feet: Int32Array;
}

interface Country {
  layer: LandLayer | null;
  // The columns from side to side, as far as they are ever in view.
  edges: Float32Array;
  // Per row of corners, their heights and what the next stretch shares with this one.
  heights: Map<number, Float32Array>;
  corners: Map<number, Corner[]>;
  stretches: Map<number, Stretch>;
  // The stretch that is being built for the rows to come, a little on every frame, so
  // that no step of walking has to build one at once.
  coming: { y: number; build: Generator<void, Stretch, void> } | null;
  // What of them is drawn (`lay`), from where on the map, and the nearest stretch that is
  // still missing there.
  laid: { piece: Stretch; from: number; to: number }[];
  laidFor: { x: number; y: number };
  next: number | null;
}
const made = new WeakMap<TerrainPlan, Country>();
// How long it is built on in a frame. The coast takes twice the work of any other land.
const SLICE_MS = 0.5;
const COAST_SLICE_MS = 1;
let ink = new LandWriter();
// The country drawn last. All of them write with the same ink.
let drawn: Country | null = null;

export const addFarGround = (scene: Phaser.Scene, look: WorldLook | null): Phaser.GameObjects.Graphics => look?.layer(scene, ROOM) ?? addLandLayer(scene, null, ROOM);

// `behind` draws what lies behind all of it. It is in the same layer, so that the card
// paints none of it where the land hides it.
export function drawFarGround(g: Phaser.GameObjects.Graphics, view: TerrainView, behind: () => void) {
  g.clear();
  const kept = g instanceof LandLayer;
  if (kept) g.beginFar(view);
  behind();
  const relief = reliefInView();
  if (!kept || !relief) return;
  const of = countryOf(view.plan);
  // A stretch that was left half built, as by a fight that starts, is begun again later:
  // its first columns would go with the ink of the other country.
  if (drawn !== of) {
    if (drawn) drawn.coming = null;
    ink.take(0);
    drawn = of;
  }
  if (of.layer !== g) {
    of.layer = g;
    g.dropLand();
    for (const piece of of.stretches.values()) piece.at = -1;
  }
  const [x, y] = [Math.round(view.camX), Math.floor(view.camY)];
  if (of.next !== null || of.laidFor.x !== x || of.laidFor.y !== y) lay(of, view, relief, x, y);
  for (const { piece, from, to } of of.laid) g.addLand(piece, from, to);
  goOn(of, performance.now() + (view.plan.coast?.north ? COAST_SLICE_MS : SLICE_MS));
}

function countryOf(plan: TerrainPlan): Country {
  let of = made.get(plan);
  if (!of) made.set(plan, (of = { layer: null, edges: columns(), heights: new Map(), corners: new Map(), stretches: new Map(), coming: null, laid: [], laidFor: { x: NaN, y: NaN }, next: null }));
  return of;
}

// Builds the country of a land that will come into view, while another one is still being
// drawn, with an ink of its own (landRows.ts's rowsAhead).
export function* farGroundAhead(view: TerrainView): Generator<void, void, void> {
  const of = countryOf(view.plan);
  const own = new LandWriter();
  for (let y = farthestStretch(view); view.camY + 1 - y > FROM; y += TILES) {
    const work = build(of, view, reliefInView()!, y);
    for (;;) {
      const usual = ink;
      ink = own;
      const step = work.next();
      ink = usual;
      yield;
      if (!step.done) continue;
      of.stretches.set(y, step.value);
      break;
    }
  }
}

// Where the land ends at the sea there is none past that.
const farthestStretch = ({ camY, plan }: TerrainView) => Math.floor(Math.max(camY - COUNTRY_TILES, plan.coast?.north ? plan.farEdgeRow : -Infinity) / TILES) * TILES;

// Chooses what of the country is drawn from anywhere on one tile, which holds until the
// player leaves it.
function lay(of: Country, view: TerrainView, relief: Relief, camX: number, camY: number) {
  of.laid.length = 0;
  of.laidFor = { x: camX, y: camY };
  of.next = null;
  const first = farthestStretch(view);
  for (let y = first; camY + 1 - y > FROM; y += TILES) {
    if (camY - y > LATER_TILES && !view.arena && !of.stretches.has(y)) {
      of.next = y;
      continue;
    }
    const piece = stretchAt(of, view, relief, y);
    const { starts, feet } = piece;
    const clip = laneClipAt(camY - y + 2) + 0.5;
    const [a, b] = [columnAt(of.edges, camX - clip), columnAt(of.edges, camX + clip) + 1];
    of.laid.push({ piece, from: starts[a], to: starts[b] });
    if ((camY - y < FEET_TILES || view.plan.coast?.north) && feet[b] > feet[a]) of.laid.push({ piece, from: feet[a], to: feet[b] });
  }
  const next = of.next ?? first - TILES;
  if (view.plan.coast?.north && next + TILES <= view.plan.farEdgeRow) return;
  if (!of.coming && !of.stretches.has(next)) of.coming = { y: next, build: build(of, view, relief, next) };
}

function stretchAt(of: Country, view: TerrainView, relief: Relief, y: number): Stretch {
  if (!of.stretches.has(y)) goOn(of, Infinity);
  if (!of.stretches.has(y)) {
    of.coming = { y, build: build(of, view, relief, y) };
    goOn(of, Infinity);
  }
  return of.stretches.get(y)!;
}

function goOn(of: Country, until: number) {
  while (of.coming) {
    const { y, build } = of.coming;
    const step = build.next();
    if (step.done) {
      of.stretches.set(y, step.value);
      of.coming = null;
    }
    if (performance.now() > until) return;
  }
}

function columns(): Float32Array {
  const cols = gridW();
  const reach = WIDE_FROM + Math.ceil((laneClipAt(COUNTRY_TILES + 2 * TILES) - WIDE_FROM) / WIDE) * WIDE;
  const edges: number[] = [];
  const wideAt = (x: number) => (x < -WIDE_FROM || x >= cols + WIDE_FROM ? WIDE : x < 0 || x >= cols ? TILES : 1);
  for (let x = -reach; x <= cols + reach; x += wideAt(x)) edges.push(x - 0.5);
  return new Float32Array(edges);
}

// The column that holds a lane.
function columnAt(edges: Float32Array, x: number): number {
  let [a, b] = [0, edges.length - 1];
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (edges[m] <= x) a = m;
    else b = m;
  }
  return a;
}

// The heights of the corners in the row that begins at `y`.
function heightsAt(of: Country, relief: Relief, y: number): Float32Array {
  let row = of.heights.get(y);
  if (!row) of.heights.set(y, (row = of.edges.map((x) => heightOf(relief, x, y - 0.5))));
  return row;
}

type Corner = { x: number; y: number; h: number; light: number };

// The rows of tiles from `y` on, from side to side.
function* build(of: Country, view: TerrainView, relief: Relief, y: number): Generator<void, Stretch, void> {
  const { edges } = of;
  const { plan } = view;
  const cols = gridW();
  const drop = dropOf(view.biome.wallTheme);
  const bank = BANKS[view.biome.wallTheme];
  const roadRunsOn = !view.gate || view.gate.next !== null;
  const last = edges.length - 1;

  const corners = function* (at: number): Generator<void, Corner[], void> {
    const known = of.corners.get(at);
    if (known) return known;
    const [before, row, after] = [heightsAt(of, relief, at - TILES), heightsAt(of, relief, at), heightsAt(of, relief, at + TILES)];
    yield;
    const line = Array.from(edges, (x, i) => {
      const [w, e] = [Math.max(0, i - 1), Math.min(last, i + 1)];
      const [east, south] = [(row[e] - row[w]) / (edges[e] - edges[w]), (after[i] - before[i]) / (2 * TILES)];
      return { x, y: at - 0.5, h: row[i], light: Math.min(1.35, Math.max(0.5, 1 - 0.95 * east + 0.4 * south)) };
    });
    of.corners.set(at, line);
    return line;
  };
  const far = yield* corners(y);
  const near = yield* corners(y + TILES);
  // Halfway between the two, so that a piece of one row fits to one of both.
  const middle = far.map((p, i) => ({ x: p.x, y: y + 0.5, h: (p.h + near[i].h) / 2, light: (p.light + near[i].light) / 2 }));
  yield;
  // Another row has been coloured since, or another frame has begun (rowColor.ts).
  forgetRowColors();

  const rows = [y, y + 1, y + 2].map((gy) => {
    const line = rowAt(plan, gy);
    const beyond = gy < plan.farEdgeRow;
    return {
      gy,
      line,
      share: (tile: TerrainTile) => (beyond ? 1 : tile.tintShare),
      open: isOpen(view, gy),
      road: (x: number) => x >= 0 && x < cols && line[x].kind === 'path' && (!beyond || roadRunsOn),
      risen: risenOn(view, gy, relief),
    };
  });
  const order = farOrderOf(y + TILES / 2);
  // The land of the last world is seen whole from far away, in front of the bright sea, so the
  // edge of its road has the line there that the rows give it. That line runs out over the tiles
  // around it, so this road lies over the land of the next stretch as well.
  const traced = !!plan.coast?.north;
  const roadOrder = traced ? farOrderOf(y + 1.5 * TILES) + 2 : order + 1;
  const put = (p: Corner, down: number, color: number, look = Look.Ground) => ink.vertex(p.x, p.y, p.h - UNDER - down, color, look);
  const quad = (a: Corner, b: Corner, c: Corner, d: Corner, down: number, colors: [number, number, number, number]) => {
    put(a, down, colors[0]), put(d, down, colors[3]), put(c, down, colors[2]);
    put(a, down, colors[0]), put(c, down, colors[2]), put(b, down, colors[1]);
  };
  // The side of a step under the line from one corner to another.
  const side = (a: Corner, b: Corner, light: number, ofRock: boolean) => {
    if (!ofRock && !bank) return;
    const [top, foot] = ofRock ? [FAR_ROCK.light, FAR_ROCK.dark].map(solid) : [blend(bank!.foot, bank!.top, 0.45 + 0.55 * light), bank!.foot].map(solid);
    // The bank takes the air as it does in the rows, which would change its shade else where
    // they take over.
    const [deep, look] = ofRock ? [ROCK_DEEP, Look.Ground] : [drop, Look.Bank];
    put(a, 0, top, look), put(b, 0, top, look), put(b, deep, foot, look);
    put(a, 0, top, look), put(b, deep, foot, look), put(a, deep, foot, look);
  };
  // Anywhere in this stretch, as the corners of its pieces have it.
  const between = ({ x, y: py }: { x: number; y: number }): Corner => {
    const i = columnAt(edges, x);
    const u = (x - edges[i]) / (edges[i + 1] - edges[i]);
    const v = Math.min(1, Math.max(0, (py - y + 0.5) / TILES));
    const mix = (of: 'h' | 'light') => (far[i][of] * (1 - u) + far[i + 1][of] * u) * (1 - v) + (near[i][of] * (1 - u) + near[i + 1][of] * u) * v;
    return { x, y: py, h: mix('h'), light: 1 };
  };
  // Past the sides of the grid a row is one colour, which is not worked out again.
  let known: { row: unknown; to: unknown; tile: TerrainTile; tint: number | null; top: number; foot: number } | null = null;
  const land = (row: (typeof rows)[number], tile: TerrainTile, tint: number | null, ps: [Corner, Corner, Corner, Corner], to = row) => {
    if (known?.row !== row || known.to !== to || known.tile !== tile || known.tint !== tint) {
      known = { row, to, tile, tint, top: groundColors(view, tile, row.gy, false, tint, row.share(tile))[0], foot: groundColors(view, tile, to.gy, false, tint, to.share(tile))[2] };
    }
    const { top, foot } = known;
    quad(...ps, drop, ps.map((p, i) => lit((i < 2 ? row : to).risen(i < 2 ? top : foot, p.h), p.light)) as [number, number, number, number]);
  };

  // A tile of the land at the coast, cut as it is in the rows (landRows.ts). `k` is its row, and
  // the heights between the corners of the piece it belongs to are those between them.
  const coast = plan.coast?.north && plan.coast.to + 1 >= y ? plan.coast : null;
  const atCoast = (x: number, k: 0 | 1, i: number, lines: Corner[][]) => {
    const row = rows[k];
    const deep = coast!.at(x, row.gy);
    if (deep < DEEP) return;
    const tile = row.line[Math.min(cols - 1, Math.max(0, x))];
    const tint = x >= 0 && x < cols && tile.kind !== 'path' ? tile.regionTint : tile.marginTint;
    const [top, , foot] = groundColors(view, tile, row.gy, false, tint, row.share(tile));
    const [a, b, d, c] = [lines[k][i], lines[k][i + 1], lines[k + 1][i], lines[k + 1][i + 1]];
    const at = (p: { x: number; y: number }, of: 'h' | 'light') => {
      const [u, v] = [(p.x - a.x) / (b.x - a.x), p.y - a.y];
      return (a[of] * (1 - u) + b[of] * u) * (1 - v) + (d[of] * (1 - u) + c[of] * u) * v;
    };
    const put = (p: { x: number; y: number }, color?: number) => {
      const h = at(p, 'h');
      ink.vertex(p.x, p.y, h - UNDER - drop, lit(row.risen(color ?? (top === foot ? top : blend(top, foot, p.y - a.y)), h), at(p, 'light')), Look.Ground);
    };
    const water = (p: { x: number; y: number }, color: number) => ink.vertex(p.x, p.y, -UNDER - drop, color, Look.Mark, 0.8);
    for (const part of shoreParts(x, row.gy, deep)) shore(view, coast!, part, put, water);
  };

  const starts = new Int32Array(edges.length);
  const feet = new Int32Array(edges.length);
  const rock = rows[0].open && rows[1].open ? [...pillarsFrom(view, y, edges[0], edges[last])] : [];
  let rocks = 0;
  let cutHere = false;
  // A tile at the coast is cut in many pieces.
  const rest = coast ? 4 : 24;
  for (let i = 0; i < last; i++) {
    if (i % rest === 0) {
      yield;
      forgetRowColors();
    }
    starts[i] = ink.solids;
    feet[i] = ink.glasses;
    ink.order = order;
    const x = edges[i] + 0.5;
    const inside = x >= 0 && x < cols;
    const lines = [far, middle, near];
    if (coast) {
      let least = Infinity;
      for (let cx = x; cx < edges[i + 1]; cx++) least = Math.min(least, coast.at(cx, y), coast.at(cx, y + 1));
      // What is no road there is cut tile by tile.
      if (least <= DRY) {
        for (const k of [0, 1] as const) for (let cx = x; cx < edges[i + 1]; cx++) if (!rows[k].road(cx)) atCoast(cx, k, i, lines);
        if (!rows[0].road(x) && !rows[1].road(x)) continue;
      }
      cutHere = least <= DRY;
    }
    for (; rocks < rock.length && rock[rocks].x < edges[i + 1]; rocks++) pillar(rock[rocks]);
    const [tile, next] = [rows[0].line[Math.min(cols - 1, Math.max(0, x))], rows[1].line[Math.min(cols - 1, Math.max(0, x))]];
    const tintOf = (t: TerrainTile) => (inside && t.kind !== 'path' ? t.regionTint : t.marginTint);
    if (!rows[0].open && !rows[1].open && !rows[0].road(x) && !rows[1].road(x) && (!inside || (tile.biome === next.biome && tile.kind === next.kind && tintOf(tile) === tintOf(next)))) {
      land(rows[0], tile, tintOf(tile), [far[i], far[i + 1], near[i + 1], near[i]], rows[1]);
      if (rows[2].open) side(near[i], near[i + 1], 0.46, true);
      continue;
    }
    for (const k of [0, 1]) {
      const [row, before] = [rows[k], rows[k + 1]];
      const tile = row.line[Math.min(cols - 1, Math.max(0, x))];
      const [a, b, d, c] = [lines[k][i], lines[k][i + 1], lines[k + 1][i], lines[k + 1][i + 1]];
      ink.order = order;
      if (!row.road(x)) {
        if (row.open || cutHere) continue;
        land(row, tile, tintOf(tile), [a, b, c, d]);
        if (before.open) side(d, c, 0.46, true);
        continue;
      }
      const contour = traced && inside ? plan.contours[row.gy]?.[x] : null;
      if (contour) {
        if (cutHere) atCoast(x, k as 0 | 1, i, lines);
        else land(row, tile, tile.marginTint, [a, b, c, d]);
        ink.road = true;
        ink.order = roadOrder - 1;
        for (const f of facesOf(contour, 1)) if (f.ny > 0 || Math.abs(f.nx) > -f.ny) side(between({ x: f.ax, y: f.ay }), between({ x: f.bx, y: f.by }), f.light, false);
        ink.order = roadOrder;
        const [top, , foot] = groundColors(view, tile, row.gy, true, null, row.share(tile));
        fill(contour.outline, (p) => put(between(p), 0, solid(top === foot ? top : blend(top, foot, Math.min(1, Math.max(0, p.y - row.gy + 0.5))))));
        ink.road = false;
        continue;
      }
      ink.road = true;
      if (!row.road(x - 1)) side(a, d, 0.96, row.open);
      if (!row.road(x + 1)) side(b, c, 0, row.open);
      if (!before.road(x)) side(d, c, 0.46, before.open);
      // Over the land beside it, which lies lower.
      ink.order = roadOrder;
      const [top, , foot] = groundColors(view, tile, row.gy, true, null, row.share(tile)).map(solid);
      quad(a, b, c, d, 0, [top, top, foot, foot]);
      ink.road = false;
    }
  }
  starts[last] = ink.solids;
  feet[last] = ink.glasses;
  const piece = ink.take(y, FROM - 6, COUNTRY_TILES + 8);
  for (let i = 0; i < feet.length; i++) feet[i] += piece.solid;
  for (const at of of.heights.keys()) if (at > y + 3 * TILES + COUNTRY_TILES) of.heights.delete(at), of.corners.delete(at);
  return { ...piece, starts, feet };
}

// How far down the sides of the canyon are drawn, in tiles.
const ROCK_DEEP = 1.4;

// A pillar of the canyon from far away: its top, the two sides of its front, and its foot
// that goes down into the haze.
function pillar({ x, y, r, sunk }: { x: number; y: number; r: number; sunk: number }) {
  const [top, front, foot, end] = [-sunk - UNDER, y + 0.7 * r, -sunk - 1.1, -sunk - 1.8];
  const quad = (a: [number, number, number], b: [number, number, number], c: [number, number, number], d: [number, number, number], near: number, far = near) => {
    const put = (p: [number, number, number], color: number) => ink.vertex(p[0], p[1], p[2], color, Look.Ground);
    put(a, near), put(b, near), put(c, far);
    put(a, near), put(c, far), put(d, far);
  };
  quad([x - 0.8 * r, y - 0.6 * r, top], [x + 0.8 * r, y - 0.6 * r, top], [x + 0.8 * r, front, top], [x - 0.8 * r, front, top], solid(FAR_ROCK.top));
  for (const [from, to, color] of [[x - 0.8 * r, x - 0.1 * r, FAR_ROCK.dark], [x - 0.1 * r, x + 0.8 * r, FAR_ROCK.light]]) {
    quad([from, front, top], [to, front, top], [to, front, foot], [from, front, foot], solid(color));
    quad([from, front, foot], [to, front, foot], [to, front, end], [from, front, end], (color | 0xfe000000) >>> 0, color);
  }
}
