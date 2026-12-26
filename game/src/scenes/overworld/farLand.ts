import Phaser from 'phaser';
import { BIOMES } from '../../art/biomes';
import type { Biome } from '../../art/biomes';
import { CANVAS_H, CANVAS_W } from '../../config/screen';
import { addPaintedTexture } from '../../art/paintedTexture';
import { paintFarLand, paintSky } from '../../art/skyPainting';
import { SKYLINE_Y } from './projection';

// The parts of the overworld that are pictures and not geometry: the sky, the
// far land on the skyline, the air's own motes and the shade at the frame's
// corners. Each is painted once into a texture when the world is entered, so it
// can be as soft and as detailed as a painting and costs one image a frame.

// A painting as an image, with its texture freed together with it. WebGL
// draws at the size the game is shown at, which can change while a scene runs,
// so there a painting always has two texture pixels per game pixel. The Canvas
// renderer stays at one.
export function addPainting(scene: Phaser.Scene, key: string, w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const k = scene.renderer.type === Phaser.WEBGL ? 2 : 1;
  if (scene.textures.exists(key)) scene.textures.remove(key);
  addPaintedTexture(scene.textures, key, w * k, h * k, (ctx) => {
    ctx.scale(k, k);
    paint(ctx);
  });
  const image = scene.add.image(0, 0, key).setOrigin(0, 0).setScale(1 / k);
  image.once(Phaser.GameObjects.Events.DESTROY, () => scene.textures.exists(key) && scene.textures.remove(key));
  return image;
}

const SKY_H = SKYLINE_Y + 12;

export function addSky(scene: Phaser.Scene, world: number, biome: Biome) {
  return addPainting(scene, 'overworld-sky', CANVAS_W, SKY_H, (ctx) => paintSky(ctx, { world, biome, x0: 0, x1: CANVAS_W, top: 0, horizonY: SKYLINE_Y }));
}

const FAR_TOP = SKYLINE_Y - 96;
const FAR_H = 136;

function addFarLand(scene: Phaser.Scene, world: number, biome: Biome) {
  return addPainting(scene, 'overworld-far', CANVAS_W, FAR_H, (ctx) => {
    ctx.translate(0, -FAR_TOP);
    paintFarLand(ctx, { world, biome, x0: 0, x1: CANVAS_W, horizonY: SKYLINE_Y });
  }).setPosition(0, FAR_TOP);
}

// The next world on the horizon. It comes up with the walk: at the entrance
// there is nothing of it, then a pale shape behind this world's own far land,
// and then it rises, grows and clears, step by step, until at the pass this
// world's land has run out under the skyline and the next one stands there in
// full, with its own sky over it. Three pictures that only move, grow and
// fade, so following the walk costs nothing to paint.
const AHEAD_SMALL = 0.6;
const ease = (from: number, to: number, t: number) => {
  const x = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return x * x * (3 - 2 * x);
};

export interface HorizonAhead {
  // `t` is how far along the route the camera is, 0 at the entrance and 1 at
  // the pass.
  follow(t: number): void;
}

export function addNextSky(scene: Phaser.Scene, world: number): Phaser.GameObjects.Image | null {
  const biome = BIOMES[world + 1];
  if (!biome) return null;
  return addPainting(scene, 'overworld-next-sky', CANVAS_W, SKY_H, (ctx) => {
    paintSky(ctx, { world: world + 1, biome, x0: 0, x1: CANVAS_W, top: 0, horizonY: SKYLINE_Y, sunless: true });
    // It lies along the horizon and is gone overhead, which is still this
    // world's sky.
    ctx.globalCompositeOperation = 'destination-in';
    const low = ctx.createLinearGradient(0, 0, 0, SKYLINE_Y);
    for (const [y, a] of [[0, 0], [0.25, 0.06], [0.5, 0.32], [0.75, 0.76], [1, 1]]) low.addColorStop(y, `rgba(0,0,0,${a})`);
    ctx.fillStyle = low;
    ctx.fillRect(0, 0, CANVAS_W, SKY_H);
  });
}

export function addHorizonAhead(scene: Phaser.Scene, world: number, sky: Phaser.GameObjects.Image | null, biome: Biome): HorizonAhead {
  const next = BIOMES[world + 1];
  const wide = CANVAS_W / AHEAD_SMALL;
  const land =
    next &&
    addPainting(scene, 'overworld-next-far', wide, FAR_H, (ctx) => {
      ctx.translate((wide - CANVAS_W) / 2, -FAR_TOP);
      paintFarLand(ctx, { world: world + 1, biome: next, x0: (CANVAS_W - wide) / 2, x1: (CANVAS_W + wide) / 2, horizonY: SKYLINE_Y });
    });
  // Its skyline is the point it grows from.
  land?.setOrigin(0.5, (SKYLINE_Y - FAR_TOP) / FAR_H);
  const own = addFarLand(scene, world, biome);
  const texel = land?.scaleX ?? 1;
  return {
    follow(t) {
      if (!land) return;
      const near = ease(0.1, 1, t);
      land.setAlpha(ease(0.08, 0.85, t)).setVisible(t > 0.08);
      land.setScale(texel * (AHEAD_SMALL + (1 - AHEAD_SMALL) * near));
      // Over the top of this world's land while that is still in front of it.
      land.setPosition(CANVAS_W / 2, SKYLINE_Y - 9 * ease(0.08, 0.4, t) * (1 - ease(0.6, 0.97, t)));
      const gone = ease(0.6, 0.97, t);
      own.setAlpha(1 - gone).setVisible(gone < 1).setY(FAR_TOP + 12 * gone);
      sky?.setAlpha(0.92 * ease(0.35, 1, t)).setVisible(t > 0.35);
    },
  };
}

// The corners of the frame a little darker than its middle. A small picture
// for each tone, painted once and kept, since a world and its arena share it.
export function addFrameShade(scene: Phaser.Scene, tone: number) {
  const key = `frame-shade-${tone.toString(16)}`;
  if (!scene.textures.exists(key)) {
    const w = Math.ceil(CANVAS_W / 4);
    const h = Math.ceil(CANVAS_H / 4);
    const [r, g, b] = [(tone >> 17) & 127, (tone >> 9) & 127, (tone >> 1) & 127].map((v) => Math.round(v * 0.35));
    addPaintedTexture(scene.textures, key, w, h, (ctx) => {
      const shade = ctx.createRadialGradient(w / 2, h * 0.52, h * 0.5, w / 2, h * 0.52, w * 0.62);
      shade.addColorStop(0, `rgba(${r},${g},${b},0)`);
      shade.addColorStop(0.6, `rgba(${r},${g},${b},0.1)`);
      shade.addColorStop(1, `rgba(${r},${g},${b},0.42)`);
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, w, h);
    });
  }
  return scene.add.image(0, 0, key).setOrigin(0, 0).setScale(4).setDepth(45);
}

interface Motes {
  color: number[];
  count: number;
  // Pixels a second across and down the frame.
  vx: [number, number];
  vy: [number, number];
  size: [number, number];
  alpha: number;
  life: number;
  streak?: boolean;
}

// What floats in each world's air.
const MOTES: Partial<Record<number, Motes>> = {
  1: { color: [0xfff6c8, 0xffffff], count: 26, vx: [6, 18], vy: [-6, 5], size: [0.14, 0.34], alpha: 0.7, life: 9000 },
  2: { color: [0xfff0d0], count: 22, vx: [4, 14], vy: [-4, 3], size: [0.1, 0.26], alpha: 0.6, life: 9000 },
  3: { color: [0xffffff], count: 16, vx: [150, 260], vy: [-6, 10], size: [0.1, 0.2], alpha: 0.4, life: 5000, streak: true },
  4: { color: [0xb8c8ff], count: 46, vx: [-90, -60], vy: [420, 560], size: [0.1, 0.16], alpha: 0.32, life: 1500, streak: true },
  5: { color: [0xffffff], count: 44, vx: [-26, -8], vy: [20, 46], size: [0.12, 0.36], alpha: 0.75, life: 12000 },
  6: { color: [0x9ff0c8, 0xffffff], count: 18, vx: [-16, -6], vy: [-8, 2], size: [0.1, 0.24], alpha: 0.45, life: 8000 },
  7: { color: [0xffe6b0, 0xffffff], count: 26, vx: [8, 22], vy: [-10, 2], size: [0.1, 0.3], alpha: 0.6, life: 9000 },
  8: { color: [0xd8f0b0, 0xa8e0c0], count: 24, vx: [-7, 7], vy: [-9, 3], size: [0.14, 0.4], alpha: 0.65, life: 8000 },
  9: { color: [0xffb060, 0xff7030], count: 34, vx: [-8, 14], vy: [-44, -16], size: [0.12, 0.34], alpha: 0.85, life: 8000 },
  10: { color: [0xd8c8ff, 0xffffff], count: 26, vx: [-5, 5], vy: [-26, -10], size: [0.1, 0.28], alpha: 0.7, life: 9000 },
};

export function addAirMotes(scene: Phaser.Scene, world: number, depth = 44) {
  const m = MOTES[world];
  if (!m) return null;
  const key = m.streak ? 'air-streak' : 'air-mote';
  if (!scene.textures.exists(key)) {
    addPaintedTexture(scene.textures, key, 32, 32, (ctx) => {
      const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.3, 'rgba(255,255,255,0.6)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      if (m.streak) {
        ctx.translate(0, 13);
        ctx.scale(1, 0.18);
      }
      ctx.fillRect(0, 0, 32, 32);
    });
  }
  const speed = { x: (m.vx[0] + m.vx[1]) / 2, y: (m.vy[0] + m.vy[1]) / 2 };
  const emitter = scene.add.particles(0, 0, key, {
    x: { min: -40, max: CANVAS_W + 40 },
    y: { min: m.vy[0] > 200 ? -160 : 60, max: m.vy[0] > 200 ? 300 : CANVAS_H },
    speedX: { min: m.vx[0], max: m.vx[1] },
    speedY: { min: m.vy[0], max: m.vy[1] },
    scale: m.streak ? undefined : { min: m.size[0], max: m.size[1] },
    scaleX: m.streak ? { min: 1, max: 1.8 } : undefined,
    scaleY: m.streak ? 0.5 : undefined,
    rotate: m.streak ? Phaser.Math.RadToDeg(Math.atan2(speed.y, speed.x)) : 0,
    tint: m.color,
    lifespan: m.life,
    frequency: m.life / m.count,
    maxAliveParticles: m.count,
    // A mote is born unseen; without `onEmit` its first frame is at full strength.
    alpha: { onEmit: () => 0, onUpdate: (_p: unknown, _k: string, t: number) => m.alpha * Math.min(1, 5 * t, 5 * (1 - t)) },
    advance: m.life,
  });
  return emitter.setDepth(depth);
}
