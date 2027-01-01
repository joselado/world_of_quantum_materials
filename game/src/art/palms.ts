import Phaser from 'phaser';
import { blend } from './colors';
import { LANE_PX } from './perspective';
import { TILE_SCALE, projectStanding } from '../scenes/overworld/projection';
import { getsSolid, sizeAt, standingAlpha, standingLayer, standingPoint } from '../scenes/overworld/terrain/standing';
import { reliefInView } from '../scenes/overworld/terrain/relief';
import type { AccentTile } from '../scenes/overworld/terrain/types';

// The Periodic Desert's date palms (terrain/materials/palms.ts): a ringed trunk
// that bends a little, and a crown of long fronds that arch out and hang. The sun
// of this world stands ahead and to the right, so the right of everything is lit.
const TILE_PX = TILE_SCALE * LANE_PX;

const BARK_LIT = 0xcfa878;
const BARK_SHADE = 0x6e4e35;
const RING = 0x573a26;
const LEAF_LIT = 0xa9c25a;
const LEAF_MID = 0x5f8f3e;
const LEAF_SHADE = 0x2b5230;
const DATES = 0xc8702c;

// The pieces of its trunk in the three sizes the land is recorded in (terrain/standing.ts).
// The trunk bends little enough that they are one trunk.
const TRUNK = [4, 3, 2];
// Its hanging and its young fronds. A frond is a comb of a few broad leaflets, and over them
// come the narrow ones of a nearer size.
const HANGING = 8;
const YOUNG = 2;
const BROAD = 3;
// Without a card that keeps the grove, every palm in view is drawn on each frame.
const TRUNK_DRAWN = [3, 2, 1];
const BROAD_DRAWN = 2;
const NARROW = 6;

function hash(gx: number, gy: number, salt: number): number {
  const s = Math.sin(gx * 91.7 + gy * 253.3 + salt * 61.9) * 43758.5453;
  return s - Math.floor(s);
}

// Everything in tile widths. The crown's top stays under the 2.4 tiles that the
// sweep keeps a row for after it has passed under the camera (terrain/paint.ts).
const shapeOf = (gx: number, gy: number) => ({
  tall: 1.6 + 0.36 * hash(gx, gy, 1),
  lean: 0.34 * (hash(gx, gy, 2) - 0.5),
  reach: 0.78 + 0.16 * hash(gx, gy, 3),
  turn: hash(gx, gy, 4),
});

export function drawPalm(ground: Phaser.GameObjects.Graphics, tile: AccentTile) {
  const { gx, gy, depth, haze, detail } = tile;
  const footOf = () => standingPoint(tile, 0, 0);
  const foot = footOf();
  const u = TILE_PX * foot.scale;
  const { tall, lean, reach, turn } = shapeOf(gx, gy);
  const top = foot.y - tall * u;
  const g = standingLayer(ground, foot, (reach + Math.abs(lean)) * u, top - 0.42 * u);
  if (!g) return;
  const air = depth * 0.8;
  const solid = detail * standingAlpha;
  const tone = (c: number) => blend(c, haze, air);

  const kept = reliefInView() !== null;
  const rise = (kept ? TRUNK : TRUNK_DRAWN)[sizeAt(tile.ahead)];
  // The trunk leans more the higher it is, and is stout at the foot.
  const at = (t: number) => ({ x: foot.x + lean * u * t * t, y: foot.y - tall * u * t, half: u * (0.055 + 0.05 * (1 - t) ** 4 - 0.012 * t) });
  const [shade, lit] = [tone(BARK_SHADE), tone(blend(BARK_LIT, BARK_SHADE, 0.2))];
  for (let i = 0; i < rise; i++) {
    const [a, b] = [at(i / rise), at((i + 1) / rise)];
    const split = 0.1;
    g.fillStyle(shade, solid);
    quad(g, a.x - a.half, a.x + split * a.half, a.y, b.x - b.half, b.x + split * b.half, b.y);
    g.fillStyle(lit, solid);
    quad(g, a.x + split * a.half, a.x + a.half, a.y, b.x + split * b.half, b.x + b.half, b.y);
  }

  const head = at(1);
  const [cx, cy] = [head.x, head.y];
  // The lower ring of fronds, those behind the trunk first, and over it a few
  // young ones that stand up.
  const fronds: Frond[] = Array.from({ length: HANGING }, (_, k) => 2 * Math.PI * ((k + turn) / HANGING))
    .sort((a, b) => Math.sin(b) - Math.sin(a))
    .map((angle, k) => {
      const back = Math.sin(angle);
      const vary = hash(gx + k, gy, 7);
      return { len: u * reach * (0.86 + 0.2 * vary), side: Math.cos(angle), up: 0.42 + 0.3 * vary + 0.14 * back, fall: 1.02 - 0.16 * back, back };
    });
  for (let k = 0; k < YOUNG; k++) {
    const side = (2 * k) / (YOUNG - 1) - 1 + 0.24 * (hash(gx, gy + k, 8) - 0.5);
    fronds.push({ len: u * reach * 0.74, side: 0.86 * side, up: 1.02 - 0.3 * Math.abs(side), fall: 0.62, back: 0.2 });
  }
  const broad = kept ? BROAD : BROAD_DRAWN;
  let hung = false;
  for (const f of fronds) {
    if (!hung && f.back < 0) {
      hung = true;
      g.fillStyle(tone(DATES), solid);
      for (const s of [-1, 1]) g.fillTriangle(cx + s * 0.02 * u, cy, cx + s * 0.13 * u, cy + 0.05 * u, cx + s * 0.08 * u, cy + 0.24 * u);
    }
    frond(g, cx, cy, f, broad, 1, tone, solid);
  }
  // The finer leaflets of the fronds in front, then what one sees only from near by: their
  // lit side, and the rings of the trunk.
  const fine = getsSolid(tile, 1);
  if (fine <= 0) return;
  footOf();
  for (const f of fronds) if (f.back < 0.3) frond(g, cx, cy, f, NARROW, 1, tone, solid * fine);
  const finest = getsSolid(tile, 0);
  if (finest <= 0) return;
  footOf();
  for (const f of fronds) if (f.back < 0.3) frond(g, cx, cy, f, NARROW, 0, tone, solid * finest);
  g.lineStyle(0.013 * u, tone(RING), 0.5 * solid * finest);
  for (let i = 1; i < 15; i++) {
    const p = at(i / 15);
    g.lineBetween(p.x - p.half, p.y - 0.012 * u, p.x + p.half, p.y + 0.012 * u);
  }
}

// One frond: its rib goes out to the side by `side` of its length and up by `up`,
// and falls by `fall` at its tip. The leaflets hang from the rib in `n` pieces, longest in
// the middle, so its lower edge is a comb. `under` are the ones that hang down and point to
// its tip, the others lie over the rib and are seen edge on.
interface Frond {
  len: number;
  side: number;
  up: number;
  fall: number;
  back: number;
}
function frond(g: Phaser.GameObjects.Graphics, x: number, y: number, { len, side, up, fall, back }: Frond, n: number, under: 0 | 1, tone: (c: number) => number, alpha: number) {
  const px = (t: number) => x + side * len * t * (1.08 - 0.12 * t);
  const py = (t: number) => y - len * (up * t - fall * t * t);
  const light = Math.min(1, Math.max(0, 0.42 + 0.38 * side + 0.25 * (up - 0.5) - 0.22 * back));
  const color = light < 0.5 ? blend(LEAF_SHADE, LEAF_MID, 2 * light) : blend(LEAF_MID, LEAF_LIT, 2 * light - 1);
  const dir = side < 0 ? -1 : 1;
  g.fillStyle(tone(under ? blend(color, LEAF_SHADE, 0.3) : color), alpha);
  for (let i = 0; i < n; i++) {
    const [t0, t1] = [i / n, (i + 1) / n];
    const [ax, ay, bx, by] = [px(t0), py(t0), px(t1), py(t1)];
    const wide = len * 0.27 * Math.sin(Math.PI * (0.16 + 0.8 * t1)) ** 0.8;
    if (under) g.fillTriangle(ax, ay, bx, by, bx + dir * 0.35 * wide, by + wide);
    else g.fillTriangle(ax, ay, bx, by, bx + dir * 0.6 * wide, by + 0.42 * wide);
  }
}

function quad(g: Phaser.GameObjects.Graphics, l0: number, r0: number, y0: number, l1: number, r1: number, y1: number) {
  g.fillTriangle(l0, y0, r0, y0, r1, y1);
  g.fillTriangle(l0, y0, r1, y1, l1, y1);
}

// The shade of a palm on the sand, toward the camera and to the left: the
// trunk's as a narrow strip, and at its end the crown's as a star.
const RAYS = 7;
export function castPalmShadow(g: Phaser.GameObjects.Graphics, tile: AccentTile) {
  const { gx, gy, depth, detail } = tile;
  const there = getsSolid(tile, 1);
  if (there <= 0) return;
  // The ground point the shadow belongs to, for a recording of it.
  standingPoint(tile, 0, 0);
  const { reach, turn } = shapeOf(gx, gy);
  const on = (dx: number, dn: number) => projectStanding(tile.lane + dx, tile.ahead - dn);
  const [hx, hn] = [-0.62, 0.3];
  g.fillStyle(0x3a2010, 0.22 * detail * there * (1 - depth * 0.8));
  const [a, b, c, d] = [on(-0.03, -0.07), on(0.03, 0.07), on(hx + 0.02, hn + 0.05), on(hx - 0.02, hn - 0.05)];
  g.fillTriangle(a.x, a.y, b.x, b.y, c.x, c.y);
  g.fillTriangle(a.x, a.y, c.x, c.y, d.x, d.y);
  for (let k = 0; k < RAYS; k++) {
    const angle = 2 * Math.PI * ((k + turn) / RAYS);
    const p = (w: number, r: number) => on(hx + 0.62 * reach * r * Math.cos(angle + w), hn + 0.5 * reach * r * Math.sin(angle + w));
    const [q, tip, r] = [p(-1.2, 0.17), p(0, 1), p(1.2, 0.17)];
    g.fillTriangle(q.x, q.y, tip.x, tip.y, r.x, r.y);
  }
}
