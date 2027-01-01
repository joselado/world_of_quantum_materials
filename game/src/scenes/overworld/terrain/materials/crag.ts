import Phaser from 'phaser';
import { blend } from '../../../../art/colors';
import { LANE_PX } from '../../../../art/perspective';
import { fillOval } from '../../../../art/shapes';
import { TILE_SCALE } from '../../projection';
import { getsSolid, standingAlpha, standingLayer, standingPoint } from '../standing';
import type { AccentTile } from '../types';

// A crag: a few sharp blocks of one stone leaning out of the ground together,
// each with a lit face and a dark one. The Vortex Glacier's pressure ice, the
// Defective Volcano's basalt and the Storm Flats' low slate are the same shape in
// three materials.
const TILE_PX = TILE_SCALE * LANE_PX;

export interface CragStyle {
  // How often a tile carries one, and how tall it is, in tiles.
  rate: number;
  low: number;
  high: number;
  // Half the width of a block over its height.
  slim: number;
  lit: number;
  dark: number;
  edge: number;
  // What lies on the ground round its foot: a shade, or a glow.
  foot: number;
  footAlpha: number;
}

function hash(gx: number, gy: number, salt: number): number {
  const s = Math.sin(gx * 73.1 + gy * 197.3 + salt * 51.9) * 43758.5453;
  return s - Math.floor(s);
}

const hasCrag = (t: AccentTile, c: CragStyle) => !t.feature && !t.outline && hash(t.gx, t.gy, 1) < c.rate;
const footOf = (t: AccentTile) => standingPoint(t, (hash(t.gx, t.gy, 2) - 0.5) * 0.6, (hash(t.gx, t.gy, 3) - 0.5) * 0.5);

export function castCrag(g: Phaser.GameObjects.Graphics, tile: AccentTile, c: CragStyle) {
  if (tile.detail <= 0 || !hasCrag(tile, c)) return;
  const foot = footOf(tile);
  const u = TILE_PX * foot.scale;
  const w = u * (0.5 + 1.6 * c.high * c.slim);
  g.fillStyle(blend(c.foot, tile.haze, tile.depth * 0.8), c.footAlpha * tile.detail);
  fillOval(g, foot.x - 0.08 * u, foot.y, w, w * 0.26);
  fillOval(g, foot.x - 0.05 * u, foot.y, w * 0.66, w * 0.16);
}

export function drawCrag(ground: Phaser.GameObjects.Graphics, tile: AccentTile, c: CragStyle) {
  if (tile.detail <= 0 || !hasCrag(tile, c)) return;
  const { gx, gy, haze } = tile;
  const foot = footOf(tile);
  const u = TILE_PX * foot.scale;
  const tall = (c.low + (c.high - c.low) * hash(gx, gy, 4) ** 1.7) * u;
  const g = standingLayer(ground, foot, tall * c.slim * 2.4, foot.y - tall);
  if (!g) return;
  const solid = tile.detail * standingAlpha;
  const air = tile.depth * 0.8;
  const [lit, dark, edge] = [c.lit, c.dark, c.edge].map((k) => blend(k, haze, air));
  // The edges catch the light, which one sees from near by.
  const edges: [number, number, number, number][] = [];
  // The tall block stands behind the two at its sides.
  for (const [i, dx, k] of [[0, 0, 1], [1, -1.05, 0.62], [2, 0.95, 0.45]]) {
    const h = tall * k * (0.85 + 0.3 * hash(gx, gy, 10 + i));
    const w = tall * c.slim * (0.75 + 0.5 * hash(gx, gy, 20 + i)) * (0.55 + 0.45 * k);
    const x = foot.x + dx * tall * c.slim;
    const y = foot.y + (i ? 0.03 * u : 0);
    const tip = x + (dx * 0.5 + hash(gx, gy, 30 + i) - 0.5) * w;
    const ridge = x + (hash(gx, gy, 40 + i) - 0.5) * w * 0.6;
    const [l, r] = [dark, lit];
    g.fillStyle(l, solid);
    g.fillTriangle(x - w, y, tip, y - h, ridge, y + 0.05 * h);
    g.fillTriangle(x - w, y, x - w * 0.72, y - h * 0.46, tip, y - h);
    g.fillStyle(r, solid);
    g.fillTriangle(ridge, y + 0.05 * h, tip, y - h, x + w, y);
    g.fillTriangle(x + w, y, tip, y - h, x + w * 0.66, y - h * 0.55);
    edges.push([tip, y - h, ridge, y + 0.05 * h]);
  }
  const shown = getsSolid(tile, 0);
  if (shown <= 0) return;
  footOf(tile);
  g.lineStyle(0.02 * u, edge, 0.7 * solid * shown);
  for (const line of edges) g.lineBetween(...line);
}
