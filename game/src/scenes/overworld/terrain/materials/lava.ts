import Phaser from 'phaser';
import { blend } from '../../../../art/colors';
import { LANE_PX } from '../../../../art/perspective';
import { ellipseSteps, fillOval, fillPolygon } from '../../../../art/shapes';
import { TILE_SCALE } from '../../projection';
import { outOfFrame, standingPoint } from '../standing';
import type { AccentTile } from '../types';

// How often a toppled drum from the Stone Lattice's colonnade shows in the
// crust. Rare on purpose: the generator already embeds patches of worlds 1-8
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

// 'lava' (the Defect Scars, world 9): a glowing molten crust over the off-path
// fill -- a pulsing warm wash, a bright fissure and a hot core. This is the
// still-open half of that world's two-tense damage, against the closed old
// scars cracking the walkable clay beside it. The glow goes into the air with
// distance and fades with the detail pass, so the crust ends in the haze and
// not on a line that moves a row at a time. The battle arena's stand (`ahead`
// null) lays its own air over each row, and there the glow keeps its strength.
export function drawLavaAccent(g: Phaser.GameObjects.Graphics, { fill, cx, cy, s, now, ahead, depth, haze, detail }: AccentTile) {
  if (detail <= 0) return;
  const air = ahead === null ? 0 : depth * 0.7;
  const strength = ahead === null ? 1 : detail;
  // Phase from the tile's screen position, geometry from its own center.
  // The spatial frequency is kept low -- a fraction of a radian between
  // neighboring tiles -- so the glow drifts across the crust as broad slow
  // waves; a phase step of a radian or more per tile makes adjacent tiles
  // pulse against each other and the whole crust read as a checkerboard of
  // the very tile grid the smoothed terrain is meant to hide. The wash is
  // also held dim enough that the crust never climbs toward the scorched
  // clay of the walkable route (biomes.ts's crackedWorld) -- the world
  // stays all reds, told apart by value.
  const pulse = 0.55 + 0.45 * Math.sin(now / 260 + cx * 0.012 + cy * 0.007);

  const u = TILE_PX * s;
  g.fillStyle(blend(0xff5a1a, haze, air), 0.24 * pulse * strength);
  fillPolygon(g, fill);

  // A fissure running through the crust, sized against the tile: this is the
  // still-open half of the world's two-tense damage, and it has to read as a
  // wound rather than as a scratch.
  g.lineStyle(2, blend(0xffcf4a, haze, air), 0.65 * pulse * strength);
  g.beginPath();
  g.moveTo(cx - 0.44 * u, cy - 0.2 * u);
  g.lineTo(cx - 0.07 * u, cy + 0.1 * u);
  g.lineTo(cx + 0.27 * u, cy - 0.13 * u);
  g.strokePath();

  g.fillStyle(blend(0xfff0a0, haze, air), 0.6 * pulse * strength);
  const coreW = 0.2 * u * pulse;
  const coreH = 0.11 * u * pulse;
  fillOval(g, cx, cy, coreW, coreH);
}

// One drum of a fallen sandstone column, lying on its side and half sunk into
// the crust: an ellipse for the exposed circular face and a short barrel
// behind it, with the near half swallowed by the ground it is sinking into.
// The one thing in this world that stands off the crust, so it is the
// material's standing draw: it lies on the centre of its tile's ground and is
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
