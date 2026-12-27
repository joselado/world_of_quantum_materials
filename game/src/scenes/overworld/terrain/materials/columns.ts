import Phaser from 'phaser';
import { blend } from '../../../../art/colors';
import { LANE_PX } from '../../../../art/perspective';
import { TILE_SCALE, projectStanding } from '../../projection';
import { standingAlpha, standingLayer, standingPoint } from '../standing';
import type { AccentTile } from '../types';

// 'columns' (the Stone Lattice, world 2): rows of identical sandstone columns
// with deep shadow between them -- the game's only architecture, and the only
// impassable terrain that was built rather than grown.
//
// The columns stand on a strict lattice, because that is the whole point: a
// colonnade is a lattice and the player is standing inside the mathematical
// object rather than beside a picture of one. Any jitter here would draw a
// ruin, and a ruin is a different world.
//
// Two lattices meet, and both are strict. The generator's own columns -- the
// ones standing inside the hall, on the periodic array with the two-atom basis
// the player walks through (world/generators/world2.ts) -- arrive tagged as
// feature cores, and a column stands on every one of them. Everything else
// impassable is the column field the hall is cut out of, and it carries a
// column every second tile in both directions, which is what makes the hall
// read as an aisle through a colonnade that continues in both directions
// rather than a room with sides.
const COLUMN_SPACING = 2;
const TILE_PX = TILE_SCALE * LANE_PX;

const STONE_LIT = 0xefd9b2;
const STONE_MID = 0xc4a67c;
const STONE_SHADE = 0x7d5f44;
const FLUTE = 0x7a5b40;
// The tile width above which a shaft shows its flutes.
const FLUTED_PX = 46;
// And the one above which its capital spreads and its base has two steps, each
// a couple of pixels high there.
const STEPPED_PX = 20;
const STONE_CAP = 0xf6e6c6;

export function drawColumnsAccent(ground: Phaser.GameObjects.Graphics, tile: AccentTile) {
  const { gx, gy, depth, haze, detail, featureCore } = tile;
  if (detail <= 0) return;
  if (!featureCore && (gx % COLUMN_SPACING !== 0 || gy % COLUMN_SPACING !== 0)) return;

  // The column's foot is the centre of its tile's ground, and the shaft is
  // sized by that point's own distance (terrain/standing.ts).
  const foot = standingPoint(tile, 0, 0);
  const cx = foot.x;
  const cy = foot.y;
  const u = TILE_PX * foot.scale;
  const shaftW = 0.3 * u;
  const shaftH = 2.2 * u;
  const air = depth * 0.8;
  const top = cy - shaftH;
  // The layer handed in, or the layer over the player's crystal for a column
  // that stands in front of it.
  const g = standingLayer(ground, foot, shaftW * 0.8, top);
  if (!g) return;
  const solid = detail * standingAlpha;
  const [lit, mid, shade, cap] = [STONE_LIT, STONE_MID, STONE_SHADE, STONE_CAP].map((c) => blend(c, haze, air));

  // A round shaft, a little narrower at the top. The sun is high and from the
  // left all through this world, so every shaft runs from light to shade the
  // same way and every gap between them is the same deep cast shadow. One
  // light direction is what stops a field of identical objects from reading
  // as a texture.
  const slab = (w0: number, y0: number, w1: number, y1: number, l: number, m: number, r: number) => {
    // From y0 down to y1, with the turn of the light a third of the way over.
    const [a, b] = [cx - 0.17 * w0, cx - 0.17 * w1];
    side(g, cx - w0 / 2, a, y0, cx - w1 / 2, b, y1, m, l, solid);
    side(g, a, cx + w0 / 2, y0, b, cx + w1 / 2, y1, l, r, solid);
  };
  const near = u > FLUTED_PX;
  slab(0.84 * shaftW, top + 0.2 * u, shaftW, cy - 0.12 * u, lit, mid, shade);
  if (near) {
    // Flutes, and the joints between the drums it is built of.
    g.lineStyle(Math.max(0.6, 0.012 * u), blend(FLUTE, haze, air), 0.4 * solid);
    for (const k of [-0.36, -0.14, 0.1, 0.32]) g.lineBetween(cx + 0.84 * k * shaftW, top + 0.24 * u, cx + k * shaftW, cy - 0.15 * u);
    g.lineStyle(Math.max(0.6, 0.014 * u), blend(FLUTE, haze, air), 0.5 * solid);
    for (const k of [0.36, 0.68]) {
      const w = shaftW * (0.84 + 0.16 * k) * 0.5;
      const y = top + 0.2 * u + k * (shaftH - 0.32 * u);
      g.lineBetween(cx - w, y, cx + w, y);
    }
  }
  // The capital spreads under a square slab, and the base steps out in two.
  const stepped = u > STEPPED_PX;
  if (stepped) slab(1.36 * shaftW, top + 0.09 * u, 0.86 * shaftW, top + 0.21 * u, lit, mid, shade);
  slab(1.5 * shaftW, top, 1.5 * shaftW, top + 0.09 * u, cap, cap, mid);
  if (stepped) slab(1.2 * shaftW, cy - 0.15 * u, 1.24 * shaftW, cy - 0.07 * u, cap, mid, shade);
  slab(1.5 * shaftW, cy - (stepped ? 0.07 : 0.12) * u, 1.5 * shaftW, cy + 0.01 * u, lit, mid, shade);
}

// Four corners between two heights, one colour at its left and one at its right.
function side(g: Phaser.GameObjects.Graphics, l0: number, r0: number, y0: number, l1: number, r1: number, y1: number, left: number, right: number, alpha: number) {
  g.fillGradientStyle(left, right, right, right, alpha);
  g.fillTriangle(l0, y0, r0, y0, r1, y1);
  g.fillGradientStyle(left, right, left, left, alpha);
  g.fillTriangle(l0, y0, r1, y1, l1, y1);
}

// The shadow a column throws across the floor, away from the sun on its left.
export function castColumnShadow(g: Phaser.GameObjects.Graphics, tile: AccentTile) {
  const { gx, gy, depth, detail, featureCore } = tile;
  if (detail <= 0) return;
  if (!featureCore && (gx % COLUMN_SPACING !== 0 || gy % COLUMN_SPACING !== 0)) return;
  // The ground point the shadow belongs to, for a recording of it.
  standingPoint(tile, 0, 0);
  const a = projectStanding(tile.lane - 0.12, tile.ahead - 0.12);
  const b = projectStanding(tile.lane + 0.12, tile.ahead + 0.12);
  const c = projectStanding(tile.lane + 1.75, tile.ahead + 0.5);
  const d = projectStanding(tile.lane + 1.6, tile.ahead + 0.2);
  const s = 0.42 * detail * (1 - depth * 0.8);
  g.fillGradientStyle(0x1a0f0a, 0x1a0f0a, 0x1a0f0a, 0x1a0f0a, s, s, s * 0.25, s * 0.25);
  g.fillTriangle(a.x, a.y, b.x, b.y, c.x, c.y);
  g.fillGradientStyle(0x1a0f0a, 0x1a0f0a, 0x1a0f0a, 0x1a0f0a, s, s * 0.25, s * 0.25, s * 0.25);
  g.fillTriangle(a.x, a.y, c.x, c.y, d.x, d.y);
}
