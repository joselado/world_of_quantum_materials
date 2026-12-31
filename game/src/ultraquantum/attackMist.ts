import Phaser from 'phaser';
import { blend, hashSeed, seededRandom } from '../art/colors';
import { addPaintedTexture } from '../art/paintedTexture';
import { OPPONENT_POS, PLAYER_POS, SHADOW_DROP } from '../scenes/battle/hud';
import { WIDE, restZoom } from './camera';

// The mist that rises over the land while an ultraquantum attack is played: thick at the
// sides, in front and on the horizon, and open around the two crystals, so that the light
// of the attack stands out and what is far away lies in the air. It is one picture, which
// comes as the camera leaves its rest and goes as it returns.

const KEY = 'attack-mist';
// The picture is soft, so a small one is enough. How many pixels of the arena one of its
// own is, and the lines between which it lies.
const PX = 6;
const [TOP, BOTTOM] = [40, WIDE.bottom];
const HORIZON = 100;
const [W, H] = [Math.ceil((WIDE.x1 - WIDE.x0) / PX), Math.ceil((BOTTOM - TOP) / PX)];
// Where the land stays open: around each crystal and between the two.
const OPEN = [
  { x: PLAYER_POS.x, y: PLAYER_POS.y + SHADOW_DROP - 40, rx: 330, ry: 190 },
  { x: OPPONENT_POS.x, y: OPPONENT_POS.y + SHADOW_DROP - 30, rx: 330, ry: 130 },
  { x: (PLAYER_POS.x + OPPONENT_POS.x) / 2, y: (PLAYER_POS.y + OPPONENT_POS.y) / 2 + SHADOW_DROP - 20, rx: 330, ry: 160 },
];
// How long it takes to follow the camera, in milliseconds.
const FOLLOWS_MS = 180;
// How far from its rest the camera is when all of the mist is there.
const FULL_AT = 0.34;

const THICK = 0.95;
// Its colour is that of the air, and this much of the shade of the world is in it on the
// horizon and in front.
const DEEP = [0.1, 0.8];

function paint(ctx: CanvasRenderingContext2D) {
  const spot = (x: number, y: number, rx: number, ry: number, stops: [number, number][]) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const soft = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const [at, a] of stops) soft.addColorStop(at, `rgba(255,255,255,${a})`);
    ctx.fillStyle = soft;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  };
  ctx.scale(1 / PX, 1 / PX);
  ctx.translate(-WIDE.x0, -TOP);
  const w = WIDE.x1 - WIDE.x0;
  const down = ctx.createLinearGradient(0, TOP, 0, BOTTOM);
  for (const [y, a] of [[TOP, 0], [HORIZON - 26, 0.35], [HORIZON + 12, 0.85], [HORIZON + 80, 0.6], [BOTTOM, 0.55]]) down.addColorStop((y - TOP) / (BOTTOM - TOP), `rgba(255,255,255,${a})`);
  ctx.fillStyle = down;
  ctx.fillRect(WIDE.x0, TOP, w, BOTTOM - TOP);
  // Its banks, wider and higher the nearer they lie.
  const rand = seededRandom(hashSeed(KEY));
  for (let i = 0; i < 70; i++) {
    const near = Math.pow(rand(), 1.4);
    const y = HORIZON + 6 + near * (BOTTOM - HORIZON);
    const rx = (90 + 230 * near) * (0.7 + 0.6 * rand());
    spot(WIDE.x0 + rand() * w, y, rx, rx * (0.13 + 0.16 * near), [[0, 0.5], [0.45, 0.24], [1, 0]]);
  }
  ctx.globalCompositeOperation = 'destination-out';
  for (const { x, y, rx, ry } of OPEN) spot(x, y, rx, ry, [[0, 0.9], [0.45, 0.6], [0.75, 0.2], [1, 0]]);
}

export class AttackMist {
  private readonly image: Phaser.GameObjects.Image;
  private raised = false;
  private there = 0;

  constructor(private readonly scene: Phaser.Scene, backdrop: Phaser.GameObjects.Image, arena: <T extends Phaser.GameObjects.GameObject>(o: T) => T, { sky, shade }: { sky: number; shade: number }) {
    const [far, near] = DEEP.map((share) => blend(sky, shade, share));
    if (!scene.textures.exists(KEY)) addPaintedTexture(scene.textures, KEY, W, H, paint);
    this.image = arena(scene.add.image(WIDE.x0, TOP, KEY)).setOrigin(0, 0).setScale(PX).setTint(far, far, near, near).setDepth(backdrop.depth).setVisible(false);
    scene.children.moveTo(this.image as Phaser.GameObjects.GameObject, scene.children.getIndex(backdrop) + 1);
  }

  // What the light of an attack is laid over.
  get layer(): Phaser.GameObjects.Image {
    return this.image;
  }

  show(on: boolean) {
    if (on && !this.raised && !this.image.visible) {
      this.there = 0;
      this.image.setVisible(true).setAlpha(0);
      this.scene.events.on('update', this.follow);
    }
    this.raised = on;
  }

  private readonly follow = (_: number, delta: number) => {
    const { image, scene } = this;
    if (!image.scene) return void scene.events.off('update', this.follow);
    const away = Phaser.Math.Clamp(Math.abs(scene.cameras.main.zoom - restZoom(scene)) / FULL_AT, 0, 1);
    const wanted = this.raised ? away * away * (3 - 2 * away) : 0;
    this.there += (wanted - this.there) * Math.min(1, delta / FOLLOWS_MS);
    image.setAlpha(THICK * this.there);
    if (this.raised || this.there > 0.01) return;
    image.setVisible(false);
    scene.events.off('update', this.follow);
  };
}
