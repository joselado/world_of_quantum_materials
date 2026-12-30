import Phaser from 'phaser';
import { guardianFigure, paintFiguresAhead } from '../art/guardians/figure';
import { addPaintedTexture } from '../art/paintedTexture';
import { ensureFxTextures, FX_TEX } from '../art/fxTextures';
import { guardianOf } from './aiGuardian';

// The ten guardians in the third stage of the last fight, in a ring around the wheel
// of the meter (meter.ts), and in the ending, around both crystals, where each has an
// orbit of its own. Every orbit is a closed line. They come in from far away one
// after the other, and one whose question has been answered stays lit.

const TEN = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const ROUND_MS = 26000;
const COMES_MS = 1800;
const CALL_AFTER_MS = 800;
const SIZE = 1.35;
// The ring, in pixels of the screen, and the depth of the wheel inside it.
const RING = { a: 80, b: 75, size: 0.6, hover: 3, depth: 30 };
const LINES = 'last-orbits';
const RING_LINES = 'last-ring';
// What the picture of the lines covers, in the wide form and in the ring.
const BOX = { w: 560, h: 340 };
const RING_BOX = { w: 180, h: 170 };
const VIOLET = 0xb9a0ff;

interface Orbit {
  a: number;
  b: number;
  tilt: number;
}
const wideOrbit = (world: number): Orbit => {
  const outer = world % 2 === 0;
  return { a: outer ? 236 : 158, b: outer ? 92 : 60, tilt: ((world - 5.5) / 5.5) * 0.12 };
};
const at = ({ a, b, tilt }: Orbit, angle: number, wide: number) => {
  const [x, y] = [a * wide * Math.cos(angle), b * wide * Math.sin(angle)];
  return { x: x * Math.cos(tilt) - y * Math.sin(tilt), y: x * Math.sin(tilt) + y * Math.cos(tilt) };
};

const RING_ORBIT: Orbit = { a: RING.a, b: RING.b, tilt: 0 };

interface Guardian {
  world: number;
  holder: Phaser.GameObjects.Container;
  glow: Phaser.GameObjects.Image;
  front: boolean;
}

// Has the figures of the ten painted before they come, a layer in a frame.
export const paintOrbitsAhead = (scene: Phaser.Scene, ring: boolean) => paintTenAhead(scene, ring ? RING.size : SIZE);
export function paintTenAhead(scene: Phaser.Scene, size: number) {
  const waiting = [...TEN];
  paintFiguresAhead(scene, () => {
    const world = waiting.shift();
    return world ? (on) => guardianFigure(on, guardianOf(world).avatar, size) : undefined;
  });
}

export class Orbits {
  private readonly behind: Phaser.GameObjects.Container;
  private readonly before: Phaser.GameObjects.Container;
  private readonly guardians: Guardian[] = [];
  private readonly state = { wide: 1, lines: 0 };
  private readonly lines: Phaser.GameObjects.Image;

  // `ring` sets them close around the wheel, on the screen and not in the arena.
  constructor(private readonly scene: Phaser.Scene, centre: { x: number; y: number }, private readonly ring: boolean, wide = 1) {
    ensureFxTextures(scene);
    this.state.wide = wide;
    this.behind = scene.add.container(centre.x, centre.y);
    this.before = scene.add.container(centre.x, centre.y);
    if (ring) {
      this.behind.setDepth(RING.depth - 1);
      this.before.setDepth(RING.depth + 1);
    }
    const key = ring ? RING_LINES : LINES;
    this.lines = scene.add.image(0, 0, '__DEFAULT').setScale(0.5 * wide).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD);
    this.behind.add(this.lines);
    scene.tweens.add({ targets: this.lines, alpha: 0.75, duration: COMES_MS, delay: 900, ease: 'Sine.easeOut' });
    // One in a frame: the first drawing of a figure takes a while. Their lines, which
    // show only later, are painted after the last of them.
    const waiting = [...TEN];
    const start = scene.time.now;
    const tick = () => {
      const world = waiting.shift();
      if (world) this.guardians.push(this.bring(world));
      else if (this.lines.texture.key !== key) {
        const box = ring ? RING_BOX : BOX;
        if (!scene.textures.exists(key)) addPaintedTexture(scene.textures, key, 2 * box.w, 2 * box.h, (ctx) => paintLines(ctx, box, ring ? [RING_ORBIT] : TEN.map(wideOrbit)));
        this.lines.setTexture(key);
      }
      const now = scene.time.now - start;
      for (const g of this.guardians) this.place(g, now);
    };
    scene.events.on('update', tick);
    this.lines.once('destroy', () => {
      scene.events.off('update', tick);
      if (scene.textures.exists(key)) scene.textures.remove(key);
    });
  }

  private bring(world: number): Guardian {
    const { avatar, labelColor } = guardianOf(world);
    const size = this.ring ? RING.size : SIZE;
    const share = this.ring ? 0.6 : 1;
    const color = Phaser.Display.Color.HexStringToColor(labelColor).color;
    const glow = this.scene.add.image(0, 0, FX_TEX.glow).setDisplaySize(120 * share, 120 * share).setTint(color).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
    const holder = this.scene.add.container(0, 0, [glow, guardianFigure(this.scene, avatar, size)]).setAlpha(0);
    (this.ring ? this.before : this.behind).add(holder);
    this.scene.tweens.add({ targets: holder, alpha: 1, duration: COMES_MS, delay: 110 * world, ease: 'Sine.easeOut' });
    return { world, holder, glow, front: false };
  }

  private place({ world, holder, front }: Guardian, now: number) {
    // They spiral in from outside.
    const come = Math.min(1, Math.max(0, now - 110 * world) / COMES_MS);
    const far = 1 + 1.6 * (1 - come) ** 3;
    const angle = 2 * Math.PI * (now / ROUND_MS + (world - 1) / 10 - 0.3 * (1 - come) ** 3);
    const p = at(this.ring ? RING_ORBIT : wideOrbit(world), angle, this.state.wide * far);
    // In the ring all are as near as the others, and each hovers a little.
    if (this.ring) return void holder.setPosition(p.x, p.y + RING.hover * Math.sin(now / 900 + 2.4 * world));
    const near = Math.sin(angle);
    holder.setPosition(p.x, p.y).setScale(0.9 + 0.12 * near);
    if (near > 0 === front) return;
    const guardian = this.guardians.find((g) => g.world === world)!;
    guardian.front = near > 0;
    (guardian.front ? this.before : this.behind).add(holder);
  }

  // The one that asks next shines up.
  call(world: number) {
    this.scene.time.delayedCall(CALL_AFTER_MS, () => {
      const glow = this.guardians.find((g) => g.world === world)?.glow;
      if (glow?.active) this.scene.tweens.add({ targets: glow, alpha: { from: 0, to: 1 }, duration: 420, yoyo: true, repeat: 2, ease: 'Sine.easeInOut' });
    });
  }
  light(world: number) {
    const glow = this.guardians.find((g) => g.world === world)?.glow;
    if (!glow) return;
    this.scene.tweens.killTweensOf(glow);
    this.scene.tweens.add({ targets: glow, alpha: 0.7, duration: 600, ease: 'Sine.easeOut' });
  }
  rest() {
    const glows = this.guardians.map((g) => g.glow);
    this.scene.tweens.killTweensOf(glows);
    this.scene.tweens.add({ targets: glows, alpha: 0, duration: 700, ease: 'Sine.easeOut' });
  }
  // Gone while a question is read, as the wheel is.
  show(on: boolean) {
    this.behind.setVisible(on);
    this.before.setVisible(on);
  }
  // At the end the ring opens over the whole picture.
  widen(ms: number, centre: { x: number; y: number }) {
    const { tweens } = this.scene;
    tweens.add({ targets: this.state, wide: 2.6, duration: ms, ease: 'Sine.easeInOut' });
    tweens.add({ targets: [this.behind, this.before], ...centre, duration: ms, ease: 'Sine.easeInOut' });
    tweens.add({ targets: this.lines, scale: 1.3, alpha: 0.3, duration: ms, ease: 'Sine.easeInOut' });
  }
}

function paintLines(ctx: CanvasRenderingContext2D, box: typeof BOX, orbits: Orbit[]) {
  ctx.scale(2, 2);
  ctx.translate(box.w / 2, box.h / 2);
  for (const [width, alpha] of [[5, 0.1], [1, 0.55]]) {
    ctx.lineWidth = width;
    for (const { a, b, tilt } of orbits) {
      ctx.strokeStyle = `rgba(${VIOLET >> 16},${(VIOLET >> 8) & 255},${VIOLET & 255},${alpha})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, a, b, tilt, 0, 2 * Math.PI);
      ctx.stroke();
    }
  }
}
