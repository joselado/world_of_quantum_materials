import type Phaser from 'phaser';
import { hashSeed, seededRandom } from '../art/colors';
import { QUMATUOMI_NATIVE_H, QUMATUOMI_NATIVE_W, paintQumatuomiSlab, qumatuomiOutline } from '../art/qumatuomiMap';
import { CANVAS_H, CANVAS_W } from '../config/screen';
import { addPainting } from '../scenes/overworld/farLand';
import { quantumMap } from './mapLook';
import { paintAurora, paintQuantumSky, veil, type SkyTones } from './quantumSky';

// The title picture of the edition, in the light of the ultraquantum state at dusk: an
// aurora over the sky, and the country in two parts. Above it is the one of the original
// game, and below the same country on the ultraquantum road. The interface between them
// is rough on every scale, as a noisy one is, with small grains of each world in the other
// and a thin line of light along it. It bends along the middle of the country, so that
// half of every world is in each.

type Pt = [number, number];
interface Place {
  x: number;
  y: number;
  scale: number;
}

const SKY: SkyTones = {
  ramp: [[0, 0x0b0e3c], [0.3, 0x191f6c], [0.6, 0x302f94], [0.82, 0x473ea4], [1, 0x5f4fae]],
  veils: [],
  glowing: true,
  ring: 0xcfd8ff,
  ringLight: 0,
  sun: 1,
  stars: 200,
};
// Heights in parts of the canvas. The largest hangs behind the crystals and the name.
const AURORA = [veil(0.4, 0.42, 0xb878f0, 0.3, 4.4), veil(0.5, 0.52, 0x5fa8f0, 0.32, 2.6), veil(0.58, 0.6, 0x55e0c0, 0.44, 0.7)];
// How far the line looks to both sides for the middle, in pixels of the native map.
const SMOOTH = 7;
// How far the grains go from the line, and how many there are along the canvas.
const GRAINS_REACH = 26;
const GRAINS = 420;

// Where the land has its middle at each column of the map, as much of it above as below,
// smooth along the country.
function middleOfLand(): number[] {
  const canvas = Object.assign(document.createElement('canvas'), { width: QUMATUOMI_NATIVE_W, height: QUMATUOMI_NATIVE_H });
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fill(qumatuomiOutline(1));
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const middle: number[] = [];
  for (let i = 0; i < canvas.width; i++) {
    const land = Array.from({ length: canvas.height }, (_, j) => j).filter((j) => data[4 * (j * canvas.width + i) + 3] > 127);
    middle.push(land.length ? land[land.length >> 1] : (middle[i - 1] ?? NaN));
  }
  const first = middle.findIndex((m) => !Number.isNaN(m));
  middle.fill(middle[first], 0, first);
  return middle.map((_, i) => {
    const near = middle.slice(Math.max(0, i - SMOOTH), i + SMOOTH + 1);
    return near.reduce((a, b) => a + b, 0) / near.length;
  });
}

// The line from left to right along the middle of the land: noise of three sizes, the
// larger one slow and the smallest one from tooth to tooth.
function interfaceLine({ x: cx, y: cy, scale }: Place, rand: () => number): { x: number; y: number }[] {
  const middle = middleOfLand();
  const line = [];
  let [slow, fast] = [0, 0];
  for (let x = -20, up = true; x < CANVAS_W + 20; up = !up) {
    const i = Math.round(Math.min(middle.length - 1, Math.max(0, (x - cx) / scale + middle.length / 2)));
    slow += 2.6 * (rand() - 0.5) - 0.06 * slow;
    fast += 5 * (rand() - 0.5) - 0.4 * fast;
    line.push({ x, y: cy + (middle[i] - QUMATUOMI_NATIVE_H / 2) * scale + slow + fast + (up ? -1 : 1) * (0.8 + 3.2 * rand() ** 2) });
    x += 1.8 + 2.6 * rand();
  }
  return line;
}

export const paintTitleSky = (scene: Phaser.Scene, { x, y }: Place): Phaser.GameObjects.Image =>
  addPainting(scene, 'uq-title-sky', CANVAS_W, CANVAS_H, (ctx) => {
    paintQuantumSky(ctx, SKY, { x0: 0, x1: CANVAS_W, top: 0, horizonY: CANVAS_H, sunless: true });
    paintAurora(ctx, AURORA, { x0: 0, x1: CANVAS_W, h: CANVAS_H, glowing: true });
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const heart = ctx.createRadialGradient(x, y, 40, x, y, 470);
    for (const [at, a] of [[0, 0.17], [0.5, 0.08], [1, 0]]) heart.addColorStop(at, `rgba(206,222,255,${a})`);
    ctx.fillStyle = heart;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.restore();
  });

export const paintTitleHalf = (scene: Phaser.Scene, place: Place): Phaser.GameObjects.Image =>
  addPainting(scene, 'uq-title-half', CANVAS_W, CANVAS_H, (ctx) => {
    const { x, y, scale } = place;
    const res = ctx.getTransform().a;
    const rand = seededRandom(hashSeed('title-interface'));
    const line = interfaceLine(place, rand);
    const teeth = new Path2D();
    line.forEach((p, i) => (i ? teeth.lineTo(p.x, p.y) : teeth.moveTo(p.x, p.y)));
    const below = new Path2D(teeth);
    below.lineTo(CANVAS_W + 40, CANVAS_H + 40);
    below.lineTo(-40, CANVAS_H + 40);
    below.closePath();
    // The grains, small rhombi that are denser and larger near the line. Each turns the
    // ground under it over to the other world.
    const grains = new Path2D();
    const placed: Pt[] = [];
    for (let i = 0; i < GRAINS; i++) {
      const p = line[Math.floor(rand() * line.length)];
      const far = 5 + GRAINS_REACH * rand() ** 2.2;
      const [gx, gy] = [p.x, p.y + (rand() < 0.5 ? -far : far)];
      const size = (0.9 + 2.3 * rand() ** 2) * (1.15 - far / (GRAINS_REACH + 8));
      if (placed.some(([a, b]) => Math.hypot(a - gx, b - gy) < 5) || line.some((q) => Math.abs(q.x - gx) < 6 && Math.abs(q.y - gy) < size + 1)) continue;
      placed.push([gx, gy]);
      grains.moveTo(gx, gy - 1.25 * size);
      grains.lineTo(gx + size, gy);
      grains.lineTo(gx, gy + 1.25 * size);
      grains.lineTo(gx - size, gy);
      grains.closePath();
    }
    below.addPath(grains);
    ctx.save();
    ctx.clip(below, 'evenodd');
    ctx.translate(x, y);
    paintQumatuomiSlab(ctx, scale, res, quantumMap(), { glow: '#d8ccff', side: ['#7a6cd8', '#352a8c'], edge: 'rgba(226,230,255,0.85)' });
    // Dusk on the lower half, so that the words and the line are the brightest there.
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(22,16,92,0.34)';
    ctx.fillRect(-CANVAS_W, -CANVAS_H, 2 * CANVAS_W, 2 * CANVAS_H);
    ctx.restore();

    // The light along the teeth lies on the land alone.
    const land = new Path2D();
    land.addPath(qumatuomiOutline(scale), new DOMMatrix().translate(x - (QUMATUOMI_NATIVE_W * scale) / 2, y - (QUMATUOMI_NATIVE_H * scale) / 2));
    ctx.clip(land);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(226,238,255,0.55)';
    ctx.lineWidth = 0.5;
    ctx.stroke(grains);
    for (const [width, ink] of [[20, 'rgba(150,170,255,0.10)'], [10, 'rgba(180,205,255,0.17)'], [4, 'rgba(210,230,255,0.34)'], [1.5, '#ffffff']] as const) {
      ctx.lineWidth = width;
      ctx.strokeStyle = ink;
      ctx.stroke(teeth);
    }
  });
