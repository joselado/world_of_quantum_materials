import Phaser from 'phaser';
import { BIOMES } from '../../art/biomes';
import type { Biome } from '../../art/biomes';
import { CANVAS_H, CANVAS_W } from '../../config/screen';
import { addPaintedTexture } from '../../art/paintedTexture';
import { paintSky } from '../../art/skyPainting';
import { LANDMARK_PX, landmarkBox, landmarksOf, paintLandmark } from '../../art/landmarks';
import { hashSeed, seededRandom } from '../../art/colors';
import { LANE_PX } from '../../art/perspective';
import { airPipeline, drawPlain, mixAir } from '../../art/airPipeline';
import { DRAW_DISTANCE_TILES, SKYLINE_Y, TILE_SCALE, gridH, gridW, projectTile } from './projection';

// The parts of the overworld that are pictures and not geometry: the sky, the
// landmarks beyond the last row of ground and the mist at their feet, the air's
// own motes and the shade at the frame's corners. Each is painted once into a texture when the world is entered, so it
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
  return drawPlain(addPainting(scene, 'overworld-sky', CANVAS_W, SKY_H, (ctx) => paintSky(ctx, { world, biome, x0: 0, x1: CANVAS_W, top: 0, horizonY: SKYLINE_Y })));
}

// The next world's sky, over the lower part of this one's. The walk brings it in
// (addHorizon's `follow`).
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

const ease = (from: number, to: number, t: number) => {
  const x = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return x * x * (3 - 2 * x);
};

// Where the camera is in a world, for what stands far away in it and in the
// next one.
export interface HorizonView {
  // The camera's lane from the middle of the grid, in tiles.
  lane: number;
  // Rows walked from the entrance, and rows left to the pass.
  walked: number;
  left: number;
  // How far along the route that is, 0 at the entrance and 1 at the pass.
  ahead: number;
  // The colour of the air on the skyline.
  air: number;
  now: number;
}

export interface Horizon {
  follow(view: HorizonView): void;
}

// A thing far away: its place on the map and its painting. Under WebGL the air
// between it and the eye is mixed into its colours (art/airPipeline.ts), so it goes
// into the distance as solid as it is; under Canvas it is thinned out instead.
interface Far {
  // Rows from the entrance of this world, on through the pass into the next.
  row: (view: HorizonView) => number;
  lane: number;
  tall: number;
  size: number;
  image: Phaser.GameObjects.Image;
}

// The land curves away past the last row of ground, so what stands beyond it
// stands lower the farther off it is, and comes up over the skyline on the walk
// toward it.
const CURVE = 1 / 1900;
const sunk = (depth: number) => (depth - DRAW_DISTANCE_TILES) ** 2 * CURVE;
// A landmark is gone by the row where the ground begins. It has left the frame
// by its side before (art/landmarks.ts), save in the widest worlds.
const NEAREST = DRAW_DISTANCE_TILES;
const FARTHEST = 150;

// Leaves out what of an image lies under the skyline, where the land covers it. The
// `sure` pixel is for the edge.
function cutAtSkyline(image: Phaser.GameObjects.Image) {
  const sure = 1;
  const top = image.y - image.displayOriginY * image.scaleY;
  image.setCrop(0, 0, image.width, Math.min(image.height, (SKYLINE_Y + sure - top) / image.scaleY));
}

// How much of the air lies over something at a depth.
const airAt = (depth: number) => 0.92 - 0.74 * Math.exp(-(depth - DRAW_DISTANCE_TILES) / 58);

function addLandmarks(scene: Phaser.Scene, world: number, row: (rows: number) => Far['row']): Far[] {
  const theme = BIOMES[world]?.wallTheme;
  const box = theme && landmarkBox(theme);
  if (!box) return [];
  const [w, h] = [Math.ceil(box.w * LANDMARK_PX), Math.ceil(box.h * LANDMARK_PX)];
  const air = airPipeline(scene);
  return landmarksOf(world, theme, gridW(), gridH()).map((at) => {
    const key = `landmark-${theme}-${at.variant}`;
    if (!scene.textures.exists(key)) addPaintedTexture(scene.textures, key, w, h, (ctx) => paintLandmark(ctx, theme, at.variant), { mips: true });
    const image = scene.add.image(0, 0, key).setVisible(false);
    if (air) image.setPipeline(air);
    return { row: row(at.rows), lane: at.lane, tall: box.h, size: at.size / LANDMARK_PX, image: image.setOrigin(w / 2 / image.width, h / image.height) };
  });
}

// The mist that lies where the land goes out of sight: soft banks, each one at
// its own distance, so it slides against the land behind it as the player walks
// and drifts a little by itself.
const MIST_KEY = 'horizon-mist';
const MIST_BANKS = [
  { depth: 60, lane: -52, wide: 62, high: 6, drift: 0.55, alpha: 0.55 },
  { depth: 60, lane: 40, wide: 70, high: 7, drift: 0.55, alpha: 0.5 },
  { depth: 42, lane: -12, wide: 54, high: 3.6, drift: 0.8, alpha: 0.5 },
  { depth: 42, lane: 58, wide: 46, high: 4, drift: 0.8, alpha: 0.55 },
  { depth: 42, lane: -70, wide: 50, high: 4.4, drift: 0.8, alpha: 0.5 },
  { depth: 31, lane: 18, wide: 44, high: 2.2, drift: 1.1, alpha: 0.42 },
  { depth: 31, lane: -40, wide: 40, high: 2.6, drift: 1.1, alpha: 0.42 },
  { depth: 31, lane: 66, wide: 38, high: 2.4, drift: 1.1, alpha: 0.42 },
];

function addMist(scene: Phaser.Scene) {
  if (!scene.textures.exists(MIST_KEY)) {
    addPaintedTexture(scene.textures, MIST_KEY, 256, 64, (ctx) => {
      const rand = seededRandom(hashSeed(MIST_KEY));
      ctx.scale(1, 0.25);
      for (let i = 0; i < 46; i++) {
        const t = rand();
        const r = (26 + 40 * rand()) * (1 - 0.6 * Math.abs(2 * t - 1));
        const x = 40 + 176 * t;
        const y = 132 + (rand() - 0.5) * 130 * (1 - Math.abs(2 * t - 1));
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(255,255,255,0.2)');
        g.addColorStop(0.5, 'rgba(255,255,255,0.09)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
      }
    });
  }
  // How far a bank goes to one side before it comes back in on the other.
  const span = 190;
  const air = airPipeline(scene);
  const banks = MIST_BANKS.map((b) => ({ ...b, image: scene.add.image(0, 0, MIST_KEY) }));
  if (air) for (const b of banks) b.image.setPipeline(air);
  return (view: HorizonView) => {
    for (const b of banks) {
      const at = b.lane + (b.drift * view.now) / 1000 - view.lane;
      const lane = ((((at + span / 2) % span) + span) % span) - span / 2;
      const { x, scale } = projectTile(lane, b.depth);
      const tile = TILE_SCALE * LANE_PX * scale;
      // It thins out before it changes sides.
      const edge = Math.min(1, (span / 2 - Math.abs(lane)) / 12);
      b.image.setPosition(x, SKYLINE_Y - 0.1 * b.high * tile).setDisplaySize(b.wide * tile, b.high * tile * 1.6);
      if (air) mixAir(b.image, view.air, 1);
      else b.image.setTint(view.air);
      b.image.setAlpha(b.alpha * edge);
      cutAtSkyline(b.image);
    }
  };
}

// Everything past the last row of ground: this world's own landmarks and those
// of the next one, each at its own place on the map, seen through the camera
// that sees the ground. Nothing here follows the share of the route: the next
// world grows because the player comes closer to it.
export function addHorizon(scene: Phaser.Scene, world: number, nextSky: Phaser.GameObjects.Image | null): Horizon {
  // Those of the worlds left behind give their memory back.
  for (const key of scene.textures.getTextureKeys()) {
    if (key.startsWith('landmark-') && ![world, world + 1].some((w) => key.startsWith(`landmark-${BIOMES[w]?.wallTheme}-`))) scene.textures.remove(key);
  }
  const lands = [
    ...addLandmarks(scene, world + 1, (rows) => (view) => view.left + rows),
    ...addLandmarks(scene, world, (rows) => (view) => rows - view.walked),
  ];
  const mist = addMist(scene);
  const mixed = airPipeline(scene) !== null;
  // The Canvas renderer paints a copy of a picture for every tint it is shown in,
  // so there the air changes in steps.
  const steps = scene.renderer.type === Phaser.WEBGL ? 0xffffff : 0xf8f8f8;
  return {
    follow(at) {
      const view = { ...at, air: at.air & steps };
      nextSky?.setAlpha(0.92 * ease(0.35, 1, view.ahead)).setVisible(view.ahead > 0.35);
      for (const f of lands) {
        const depth = f.row(view);
        const near = depth > NEAREST && depth < FARTHEST;
        const { x, scale } = projectTile(f.lane - view.lane, depth);
        const tile = TILE_SCALE * LANE_PX * scale;
        const k = tile * f.size;
        const y = SKYLINE_Y + sunk(depth) * tile;
        const seen = near && x + f.image.displayOriginX * k > 0 && x - f.image.displayOriginX * k < CANVAS_W && y - f.tall * LANDMARK_PX * k < SKYLINE_Y;
        f.image.setVisible(seen);
        if (!seen) continue;
        const edge = Math.min(1, (depth - NEAREST) / 5, (FARTHEST - depth) / 25);
        const air = airAt(depth);
        f.image.setPosition(x, y).setScale(k).setAlpha(mixed ? edge : edge * (1 - 0.8 * air));
        if (mixed) mixAir(f.image, view.air, air);
        cutAtSkyline(f.image);
      }
      mist(view);
    },
  };
}

// The corners of the frame a little darker than its middle. A small picture
// for each tone, painted once and kept, since a world and its arena share it. It is
// laid down in strips that leave the clear middle out: a layer over the whole frame
// is one of the dearest things for the graphics card of a phone.
const SHADE_FROM = CANVAS_H / 8 + 5;
const SHADE_STRIPS = 10;
export function addFrameShade(scene: Phaser.Scene, tone: number) {
  const key = `frame-shade-${tone.toString(16)}`;
  if (!scene.textures.exists(key)) {
    const w = Math.ceil(CANVAS_W / 4);
    const h = Math.ceil(CANVAS_H / 4);
    const [r, g, b] = [(tone >> 17) & 127, (tone >> 9) & 127, (tone >> 1) & 127].map((v) => Math.round(v * 0.35));
    addPaintedTexture(scene.textures, key, w, h, (ctx) => {
      const shade = ctx.createRadialGradient(w / 2, h * 0.52, SHADE_FROM, w / 2, h * 0.52, w * 0.62);
      shade.addColorStop(0, `rgba(${r},${g},${b},0)`);
      shade.addColorStop(0.6, `rgba(${r},${g},${b},0.1)`);
      shade.addColorStop(1, `rgba(${r},${g},${b},0.42)`);
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, w, h);
    });
  }
  const texture = scene.textures.get(key);
  const [w, h] = [Math.ceil(CANVAS_W / 4), Math.ceil(CANVAS_H / 4)];
  const strips: Phaser.GameObjects.Image[] = [];
  for (let i = 0; i < SHADE_STRIPS; i++) {
    const [y, end] = [Math.round((i * h) / SHADE_STRIPS), Math.round(((i + 1) * h) / SHADE_STRIPS)];
    const off = Math.max(Math.abs(y - h * 0.52), Math.abs(end - h * 0.52));
    const half = Math.floor(Math.sqrt(Math.max(0, SHADE_FROM ** 2 - off ** 2)));
    for (const [x, to] of [[0, Math.floor(w / 2) - half], [Math.floor(w / 2) + half, w]]) {
      const name = `${x},${y}`;
      if (!texture.has(name)) texture.add(name, 0, x, y, to - x, end - y);
      strips.push(scene.add.image(4 * x, 4 * y, key, name).setOrigin(0, 0).setScale(4));
    }
  }
  return scene.add.container(0, 0, strips).setDepth(45);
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
