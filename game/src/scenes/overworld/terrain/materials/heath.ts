import Phaser from 'phaser';
import { blend } from '../../../../art/colors';
import { LANE_PX } from '../../../../art/perspective';
import { TILE_SCALE } from '../../projection';
import { growsIn, standingAlpha, standingLayer, standingPoint, swaying, windAt } from '../standing';
import type { AccentTile } from '../types';

// What grows on the Storm Flats: grass bent by the wind, and here and there a
// tree that the lightning has killed.
const TILE_PX = TILE_SCALE * LANE_PX;
// How far the wind bends the grass to either side.
const WIND = 0.1;
// Where the blades of a tuft stand, across it.
const BLADES = [-0.22, 0.2, -0.04, 0.4, -0.42, 0.08, 0.3];

function hash(gx: number, gy: number, salt: number): number {
  const s = Math.sin(gx * 83.3 + gy * 171.7 + salt * 39.1) * 43758.5453;
  return s - Math.floor(s);
}

export function drawHeath(ground: Phaser.GameObjects.Graphics, tile: AccentTile) {
  const { gx, gy, detail, depth, haze, now } = tile;
  const pick = hash(gx, gy, 1);
  if (detail <= 0) return;
  // Thick on the islands, and a few reeds in the water between them.
  const dry = tile.dry;
  if (pick > (dry ? 0.85 : 0.16)) return;
  const tree = dry && pick < 0.07;
  if (!tree) swaying(WIND);
  const footOf = () => standingPoint(tile, (hash(gx, gy, 2) - 0.5) * 0.7, (hash(gx, gy, 3) - 0.5) * 0.7, 0.15);
  const foot = footOf();
  const u = TILE_PX * foot.scale;
  const tall = u * (tree ? 0.9 + 0.5 * hash(gx, gy, 4) : 0.14 + 0.16 * hash(gx, gy, 4));
  const g = standingLayer(ground, foot, tree ? tall * 0.4 : u * 0.3, foot.y - tall);
  if (!g) return;
  const air = depth * 0.8;
  const solid = detail * standingAlpha;
  if (tree) {
    drawDeadTree(g, foot.x, foot.y, tall, hash(gx, gy, 5) > 0.5 ? 1 : -1, blend(0x141828, haze, air), solid);
    return;
  }
  const wind = 0.32 + WIND * (tile.still ? 0 : windAt(tile.windPhase, now));
  const [dark, pale] = [blend(0x26344a, haze, air), blend(0x6d7ea6, haze, air)];
  let grown = 1;
  for (let i = 0; i < BLADES.length; i++) {
    // The first two are the tuft one sees far off, and the others grow up between them.
    if (i === 2 || i === 4) {
      grown = growsIn(tile, i === 2 ? 1 : 0);
      if (grown <= 0) break;
      swaying(WIND);
      footOf();
    }
    const x = foot.x + BLADES[i] * 0.4 * u * grown;
    const h = tall * grown * (i < 2 ? 0.8 + 0.2 * hash(gx, gy, 10 + i) : 0.6 + 0.4 * hash(gx, gy, 10 + i));
    const w = (i < 2 ? 0.034 : 0.022) * u * grown;
    g.fillStyle(i % 2 ? pale : dark, solid);
    g.fillTriangle(x - w, foot.y, x + w, foot.y, x + h * (wind + 0.25 * (hash(gx, gy, 20 + i) - 0.5)), foot.y - h);
  }
}

function drawDeadTree(g: Phaser.GameObjects.Graphics, x: number, y: number, h: number, dir: number, color: number, solid: number) {
  g.fillStyle(color, solid);
  const limb = (x0: number, y0: number, x1: number, y1: number, w: number) => g.fillTriangle(x + x0 * h * dir - w * h, y - y0 * h, x + x0 * h * dir + w * h, y - y0 * h, x + x1 * h * dir, y - y1 * h);
  limb(0, 0, 0.1, 1, 0.045);
  limb(0.03, 0.4, 0.34, 0.82, 0.022);
  limb(0.05, 0.55, -0.22, 0.86, 0.02);
  limb(0.2, 0.62, 0.42, 0.66, 0.012);
  limb(0.06, 0.7, 0.24, 0.98, 0.014);
}
