import Phaser from 'phaser';
import { blend } from '../../../../art/colors';
import { LANE_PX } from '../../../../art/perspective';
import { ellipseSteps, fillOval } from '../../../../art/shapes';
import { TILE_SCALE } from '../../projection';
import { outOfFrame, standingPoint } from '../standing';
import type { AccentTile } from '../types';
import { drawArenaPool } from './pools';

// How often a toppled drum from the Stone Lattice's colonnade shows in the
// lava. Rare on purpose: the generator already embeds patches of worlds 1-8
// across this plain as borrowed defect "types", and this is the one piece
// of the game's only architecture that outlived its world. Civilization is a
// brief episode -- one built world, then never again -- and these half-sunk
// drums are what turns that into a story rather than a set-dressing
// experiment.
const DRUM_RATE = 0.05;
const TILE_PX = TILE_SCALE * LANE_PX;

function hash(gx: number, gy: number): number {
  const v = Math.sin(gx * 57.3 + gy * 133.9) * 43758.5453;
  return v - Math.floor(v);
}

// 'lava' (the Defect Scars, world 9): everything beside the walkable plain is
// molten. In the overworld the melt is the ground's own colour, and its
// currents and its plates of crust are one landscape for the whole world,
// drawn at once (pools.ts). This is the part of it that lies beside the floor
// of the battle arena.
export function drawLavaAccent(g: Phaser.GameObjects.Graphics, tile: AccentTile) {
  if (tile.ahead === null) drawArenaPool(g, tile, 'lava');
}

// One drum of a fallen sandstone column, lying on its side and half sunk into
// the lava: an ellipse for the exposed circular face and a short barrel
// behind it, with the near half swallowed by the melt it is sinking into.
// It is part of the material's standing draw: it lies on the centre of its tile's ground and is
// sized by that point's distance (terrain/standing.ts).
export function drawLavaDrum(g: Phaser.GameObjects.Graphics, tile: AccentTile) {
  const { gx, gy, depth, haze, detail } = tile;
  if (hash(gx, gy) >= DRUM_RATE) return;
  const at = standingPoint(tile, 0, 0);
  const cx = at.x;
  const cy = at.y;
  const u = TILE_PX * at.scale;
  if (outOfFrame(tile, cx, 0.3 * u, cy - 0.15 * u)) return;
  const air = depth * 0.7;
  g.fillStyle(blend(0x8f7051, haze, air), detail);
  g.fillRect(cx - 0.3 * u, cy - 0.15 * u, 0.5 * u, 0.3 * u);
  const faceW = 0.18 * u;
  const faceH = 0.3 * u;
  const steps = ellipseSteps(faceW, faceH);
  g.fillStyle(blend(0xd9c19a, haze, air), detail);
  fillOval(g, cx + 0.2 * u, cy, faceW, faceH, steps);
  g.lineStyle(1, blend(0x5c4530, haze, air), 0.7 * detail);
  g.strokeEllipse(cx + 0.2 * u, cy, faceW, faceH, steps);
}
