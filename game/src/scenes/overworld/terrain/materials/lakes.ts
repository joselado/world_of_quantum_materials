import Phaser from 'phaser';
import { blend } from '../../../../art/colors';
import { LANE_PX } from '../../../../art/perspective';
import { fillOval } from '../../../../art/shapes';
import { TILE_SCALE } from '../../projection';
import { standingAlpha, standingLayer, standingPoint } from '../standing';
import type { AccentTile } from '../types';
import { drawBogReeds } from './bog';

// 'lakes' (the Screened Lakes, world 8): still water after sunset, a mirror of
// the sky, with small islets of spruce standing in it. The local moments and
// the rings that screen them burn on the water (bog.ts), and so do the reeds.
const TILE_PX = TILE_SCALE * LANE_PX;
const ISLET_RATE = 0.17;
const WOOD_RATE = 0.62;
const SPRUCE = 0x18202e;
const GLOW = 0xe79aa0;

function hash(gx: number, gy: number, salt: number): number {
  const s = Math.sin(gx * 91.3 + gy * 173.9 + salt * 37.7) * 43758.5453;
  return s - Math.floor(s);
}

// An islet needs open water all round it, for its trees to be mirrored in.
// On the wooded shores the same trees stand on the ground itself.
const hasIslet = (t: AccentTile) => !t.outline && !t.feature && !t.featureCore && hash(t.gx, t.gy, 1) < (t.dry ? WOOD_RATE : ISLET_RATE);

// The tiers of a spruce.
const TIERS = 5;
interface Tree {
  dx: number;
  h: number;
}
function trees(gx: number, gy: number): Tree[] {
  const n = 1 + Math.floor(hash(gx, gy, 2) * 3.4);
  return Array.from({ length: n }, (_, i) => ({ dx: (i - (n - 1) / 2) * 0.2 + (hash(gx, gy, 10 + i) - 0.5) * 0.1, h: 0.62 + 0.75 * hash(gx, gy, 20 + i) }));
}

const footOf = (t: AccentTile) => standingPoint(t, (hash(t.gx, t.gy, 3) - 0.5) * 0.4, (hash(t.gx, t.gy, 4) - 0.6) * 0.3);

// The islet itself and its mirror image, both lying on the water.
export function drawIslet(g: Phaser.GameObjects.Graphics, tile: AccentTile) {
  if (tile.detail <= 0 || tile.dry || !hasIslet(tile)) return;
  const { gx, gy, haze, detail, now } = tile;
  const air = tile.depth * 0.8;
  const foot = footOf(tile);
  const u = TILE_PX * foot.scale;
  // The mirror image, shorter than the tree and gone before its top, and
  // wavering a little.
  const dark = blend(SPRUCE, haze, air);
  for (const { dx, h } of trees(gx, gy)) {
    const x = foot.x + dx * u;
    const sway = 0.012 * u * Math.sin(now / 1100 + gx + dx * 9);
    const w = 0.17 * h * u;
    g.fillGradientStyle(dark, dark, dark, dark, 0.6 * detail, 0.6 * detail, 0, 0);
    g.fillTriangle(x - w, foot.y, x + w, foot.y, x + sway, foot.y + 0.62 * h * u);
  }
  g.fillStyle(blend(GLOW, haze, air), 0.3 * detail);
  fillOval(g, foot.x, foot.y + 0.015 * u, 0.82 * u, 0.2 * u);
  g.fillStyle(blend(0x2c3a35, haze, air), detail);
  fillOval(g, foot.x, foot.y - 0.01 * u, 0.76 * u, 0.17 * u);
  g.fillStyle(blend(0x56674c, haze, air), 0.8 * detail);
  fillOval(g, foot.x - 0.03 * u, foot.y - 0.025 * u, 0.62 * u, 0.1 * u);
}

export function drawLakesStanding(ground: Phaser.GameObjects.Graphics, tile: AccentTile) {
  if (tile.detail <= 0) return;
  if (!hasIslet(tile)) {
    if (!tile.dry && hash(tile.gx, tile.gy, 5) < 0.4) drawBogReeds(ground, tile);
    return;
  }
  const { gx, gy, haze, detail } = tile;
  const foot = footOf(tile);
  const u = TILE_PX * foot.scale;
  const list = trees(gx, gy);
  const g = standingLayer(ground, foot, 0.45 * u, foot.y - 1.4 * u);
  if (!g) return;
  const air = tile.depth * 0.8;
  const solid = detail * standingAlpha;
  const dark = blend(SPRUCE, haze, air);
  const side = blend(blend(SPRUCE, GLOW, 0.34), haze, air);
  for (const { dx, h } of list) {
    const x = foot.x + dx * u;
    const tall = h * u;
    g.fillStyle(dark, solid);
    g.fillRect(x - 0.014 * tall, foot.y - 0.14 * tall, 0.028 * tall, 0.14 * tall);
    for (let i = 0; i < TIERS; i++) {
      const t = i / TIERS;
      const y = foot.y - tall * (0.09 + 0.7 * t);
      const w = 0.19 * tall * (1 - 0.8 * t);
      const top = y - tall * (i === TIERS - 1 ? 0.91 - 0.09 - 0.7 * t + 0.09 : 0.36 * (1 - 0.35 * t));
      g.fillStyle(dark, solid);
      g.fillTriangle(x - w, y, x + w, y, x, top);
      // The side toward the afterglow.
      g.fillStyle(side, solid);
      g.fillTriangle(x + w * 0.3, y - 0.01 * tall, x + w, y, x, top);
    }
  }
}
