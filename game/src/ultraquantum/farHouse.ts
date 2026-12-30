import Phaser from 'phaser';
import { farAirPipeline, mixFarAir } from '../art/airPipeline';
import { keepPicture } from '../art/keptPictures';
import { CANVAS_W } from '../config/screen';
import { LANE_PX } from '../art/perspective';
import { addPaintedTexture } from '../art/paintedTexture';
import { DRAW_DISTANCE_TILES, FARTHEST_TILES, TILE_SCALE, projectTile } from '../scenes/overworld/projection';
import { eyeInView, heightInView } from '../scenes/overworld/terrain/relief';
import { DOOR, HOUSE, WHOLE_HALF, paintWholeHouse } from './labHouse';
import type { QuantumEpoch } from './rules';

// The Ultralab as it is seen from the open place at the end of World 10, far behind the
// map: the outside of the land of the last Lab in one small picture. It is not there in the
// first quantum epoch. In the second it stands far away in the mist, with no road to it,
// and in the third the road leads there and the air is clearer. It has its own place on the
// map, so it grows as the player walks toward it, and nearer land hides its foot.

const KEY = 'far-ultralab';
const PX = 14;
const [W, H] = [1024, 256];
// Under each quantum epoch: how many rows behind the middle of the place it stands, and how much of
// the air lies over its top.
const STANDS: Record<2 | 3, { rows: number; air: number }> = { 2: { rows: 118, air: 0.62 }, 3: { rows: 62, air: 0.2 } };
const TILE_PX = TILE_SCALE * LANE_PX;
// Over so many rows it comes out of the air.
const COMES_OVER = 14;
// So deep its foot lies in the land, in tiles.
const UNDER = 0.3;

function paint(ctx: CanvasRenderingContext2D) {
  ctx.translate(W / 2, H - UNDER * PX);
  ctx.scale(PX, PX);
  // The light that it gives to the mist around it.
  ctx.save();
  ctx.scale(WHOLE_HALF, H / PX);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  for (const [at, alpha] of [[0, 0.85], [0.3, 0.5], [0.6, 0.18], [1, 0]]) glow.addColorStop(at, `rgba(236,232,255,${alpha})`);
  ctx.fillStyle = glow;
  ctx.fillRect(-1, -1, 2, 1 + UNDER);
  ctx.restore();
  paintWholeHouse(ctx);
  // The light that comes out of its door.
  ctx.translate(0, -DOOR.tall / 2);
  const door = ctx.createRadialGradient(0, 0, 0, 0, 0, 6.5);
  for (const [at, alpha] of [[0, 1], [0.35, 0.85], [0.6, 0.35], [1, 0]]) door.addColorStop(at, `rgba(255,255,255,${alpha})`);
  ctx.fillStyle = door;
  ctx.fillRect(-7, -7, 14, 7 + DOOR.tall / 2);
}

export class FarHouse {
  private readonly image: Phaser.GameObjects.Image;
  private readonly mixed: boolean;
  private foot?: number;
  private readonly at: { x: number; y: number; air: number };

  constructor(scene: Phaser.Scene, epoch: QuantumEpoch, end: { x: number; y: number }) {
    const { rows, air } = STANDS[epoch as 2 | 3];
    this.at = { x: end.x, y: end.y - rows, air };
    keepPicture(KEY, KEY);
    if (!scene.textures.exists(KEY)) addPaintedTexture(scene.textures, KEY, W, H, paint, { mips: true });
    this.image = scene.add.image(0, 0, KEY).setOrigin(0.5, 1).setVisible(false);
    const far = farAirPipeline(scene);
    this.mixed = far !== null;
    if (far) this.image.setPipeline(far);
  }

  // `air` is the colour of the air on the skyline.
  follow(camX: number, camY: number, air: number) {
    const { image, at } = this;
    const [lane, ahead] = [at.x - camX, camY - at.y];
    const { x, y, scale } = projectTile(lane, ahead);
    const tile = TILE_PX * scale;
    const come = Math.min(1, (FARTHEST_TILES - ahead) / COMES_OVER);
    const seen = ahead > DRAW_DISTANCE_TILES && come > 0 && Math.abs(x - CANVAS_W / 2) < CANVAS_W / 2 + WHOLE_HALF * tile;
    image.setVisible(seen);
    if (!seen) return;
    // The ground keeps its height, so it is asked for once.
    this.foot ??= Math.min(...[-1, 0, 1].map((side) => heightInView(lane + side * HOUSE.half, ahead)));
    image.setPosition(x, y - (this.foot - UNDER - eyeInView()) * tile).setScale(tile / PX);
    image.setAlpha(this.mixed ? come : come * (1 - at.air));
    if (this.mixed) mixFarAir(image, air, at.air, ahead);
  }
}
