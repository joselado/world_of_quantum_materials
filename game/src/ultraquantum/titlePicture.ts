import type Phaser from 'phaser';
import { hashSeed, seededRandom } from '../art/colors';
import { QUMATUOMI_NATIVE_H, QUMATUOMI_NATIVE_W, paintQumatuomiSlab, qumatuomiOutline } from '../art/qumatuomiMap';
import { CANVAS_H, CANVAS_W } from '../config/screen';
import { addPainting } from '../scenes/overworld/farLand';
import { quantumMap } from './mapLook';
import { paintAurora, paintQuantumSky, veil, type SkyTones } from './quantumSky';
import { titleLook, type Curtain } from './titleLooks';

// The title picture of the edition, in the light of the ultraquantum state at dusk: an
// aurora over the sky, and the country in two parts. Above it is the one of the ultraquantum
// road, and below the same country in the original game. The interface between them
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

// A curtain of rays along its foot, laid in folds, so that it is brighter where it turns
// back. Every ray is soft to both sides and they lean apart toward the edges, as the ones
// of a real aurora do under the place where they meet.
const SHARES = 120;
const RAY_W = 9;
const RAY_H = 128;
const css = (c: number, a: number) => `rgba(${c >> 16},${(c >> 8) & 255},${c & 255},${a})`;
const canvasOf = (width: number, height: number) => {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  return [canvas, canvas.getContext('2d')!] as const;
};
function raysOf(curtain: Curtain): HTMLCanvasElement[] {
  return Array.from({ length: SHARES + 1 }, (_, i) => {
    const [canvas, ctx] = canvasOf(RAY_W, RAY_H);
    const light = ctx.createLinearGradient(0, RAY_H, 0, 0);
    for (const [at, color, a] of curtain.ray(i / SHARES)) light.addColorStop(at, css(color, a));
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, RAY_W, RAY_H);
    ctx.globalCompositeOperation = 'destination-in';
    const soft = ctx.createLinearGradient(0, 0, RAY_W, 0);
    for (const [at, a] of [[0, 0], [0.25, 0.5], [0.5, 1], [0.75, 0.5], [1, 0]]) soft.addColorStop(at, css(0, a));
    ctx.fillStyle = soft;
    ctx.fillRect(0, 0, RAY_W, RAY_H);
    return canvas;
  });
}
function footAt(points: Curtain['foot'], x: number): number {
  const i = Math.min(points.length - 2, Math.max(1, points.findIndex(([at]) => at > x) - 1));
  const [a, b, c, d] = [points[i - 1], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
  const t = Math.min(1, Math.max(0, (x - b[0]) / (c[0] - b[0])));
  return b[1] + 0.5 * t * (c[1] - a[1] + t * (2 * a[1] - 5 * b[1] + 4 * c[1] - d[1] + t * (3 * (b[1] - c[1]) + d[1] - a[1])));
}
// The place of the ray `s` at its foot, and how fast the band runs on there: slowly where
// it turns toward the eye, which is where it is bright. One with a core is calmer.
const FOLDS = [[24, 15, 0.026, 1], [7, 41, 0.009, 2.1]];
function placeOf({ foot, seed, core }: Curtain, s: number): [x: number, y: number, run: number] {
  const u = s / CANVAS_W;
  const calm = core ? 0.5 : 1;
  let [x, down, run] = [s, 0, 1];
  for (const [aside, often, deep, k] of FOLDS) {
    x += calm * aside * Math.sin(often * u + k * seed);
    down += calm * deep * Math.sin(often * u + k * seed + 1.4);
    run += calm * aside * (often / CANVAS_W) * Math.cos(often * u + k * seed);
  }
  return [x, CANVAS_H * (footAt(foot, x / CANVAS_W) + down), run];
}
function paintCurtain(ctx: CanvasRenderingContext2D, curtain: Curtain) {
  const { tall, light, seed } = curtain;
  const rays = raysOf(curtain);
  const rand = seededRandom(hashSeed(`curtain-${seed}`));
  let [long, bright] = [0.5, 0.5];
  for (let s = -80; s < CANVAS_W + 80; s++) {
    long += 0.05 * (rand() - long) + 0.07 * (rand() - 0.5);
    bright += 0.07 * (rand() - bright) + 0.06 * (rand() - 0.5);
    const u = s / CANVAS_W;
    const [x, y, run] = placeOf(curtain, s);
    const up = CANVAS_H * tall * Math.max(0.4, 0.75 + 0.18 * Math.sin(9 * u + 1.7 * seed) + 0.9 * (long - 0.5));
    const fold = 0.72 + 0.28 * Math.sin(7 * u + 3 * Math.sin(4 * u + seed) + seed);
    ctx.save();
    ctx.globalAlpha = Math.min(1, Math.max(0, 0.3 * light * fold * (0.25 + 1.5 * bright) * run ** 0.55));
    ctx.transform(1, 0, -0.34 * (x / CANVAS_W - 0.5), 1, x, y);
    ctx.drawImage(rays[Math.round(SHARES * Math.min(1, Math.max(0, x / CANVAS_W)))], -RAY_W / 2, -up, RAY_W, up);
    ctx.restore();
  }
}
// A white line of light along the foot, in the colour of the place, as the ribbons of the
// ultraquantum state have one. It swells and thins like them.
function paintCore(ctx: CanvasRenderingContext2D, curtain: Curtain) {
  const { seed, core, ray } = curtain;
  const points = Array.from({ length: (CANVAS_W + 120) / 3 }, (_, i) => placeOf(curtain, 3 * i - 60));
  const wide = (i: number) => 0.15 + 0.85 * Math.sin((21 * i) / CANVAS_W + seed) ** 2;
  for (const [width, a] of [[15, 0.16], [8, 0.26], [4, 0.5], [1.9, 1]]) {
    const ink = ctx.createLinearGradient(0, 0, CANVAS_W, 0);
    for (let i = 0; i <= 16; i++) ink.addColorStop(i / 16, css(width < 2 ? 0xffffff : ray(i / 16)[3][1], a * core!));
    ctx.fillStyle = ink;
    ctx.beginPath();
    points.forEach(([x, y], i) => ctx.lineTo(x, y - (width / 2) * wide(i)));
    for (let i = points.length - 1; i >= 0; i--) ctx.lineTo(points[i][0], points[i][1] + (width / 2) * wide(i));
    ctx.fill();
  }
}
// The curtains with the light that they spread: the same picture once more, small and
// drawn out large, which makes it soft.
const SPREAD = 24;
function paintCurtains(ctx: CanvasRenderingContext2D, curtains: Curtain[], bloom: number) {
  // Light as soft as this needs no finer canvas than the one of the game.
  const [sharp, on] = canvasOf(CANVAS_W, CANVAS_H);
  on.globalCompositeOperation = 'screen';
  curtains.forEach((curtain) => paintCurtain(on, curtain));
  let soft = sharp;
  for (let by = 2; by <= SPREAD; by *= 2) {
    const [half, small] = canvasOf(Math.ceil(soft.width / 2), Math.ceil(soft.height / 2));
    small.imageSmoothingQuality = 'high';
    small.drawImage(soft, 0, 0, half.width, half.height);
    soft = half;
  }
  // Up again in steps too, since one step would show the grid of the small one.
  while (soft.width < CANVAS_W) {
    const [twice, large] = canvasOf(2 * soft.width, 2 * soft.height);
    large.imageSmoothingQuality = 'high';
    large.drawImage(soft, 0, 0, twice.width, twice.height);
    soft = twice;
  }
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.imageSmoothingQuality = 'high';
  ctx.globalAlpha = bloom;
  ctx.drawImage(soft, 0, 0, CANVAS_W, CANVAS_H);
  ctx.globalAlpha = 1;
  ctx.drawImage(sharp, 0, 0, CANVAS_W, CANVAS_H);
  for (const curtain of curtains) if (curtain.core) paintCore(ctx, curtain);
  ctx.restore();
}

export const paintTitleSky = (scene: Phaser.Scene, { x, y }: Place): Phaser.GameObjects.Image =>
  addPainting(scene, 'uq-title-sky', CANVAS_W, CANVAS_H, (ctx) => {
    const look = titleLook();
    paintQuantumSky(ctx, look ? { ...SKY, ramp: look.ramp } : SKY, { x0: 0, x1: CANVAS_W, top: 0, horizonY: CANVAS_H, sunless: true });
    if (look) paintCurtains(ctx, look.curtains, look.bloom);
    else paintAurora(ctx, AURORA, { x0: 0, x1: CANVAS_W, h: CANVAS_H, glowing: true });
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const heart = ctx.createRadialGradient(x, y, 40, x, y, 470);
    const [glow, strength] = look?.heart ?? ['206,222,255', 0.17];
    for (const [at, a] of [[0, 1], [0.5, 0.47], [1, 0]]) heart.addColorStop(at, `rgba(${glow},${a * strength})`);
    ctx.fillStyle = heart;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.restore();
  });

export const paintTitleHalf = (scene: Phaser.Scene, place: Place): Phaser.GameObjects.Image =>
  addPainting(scene, 'uq-title-half', CANVAS_W, CANVAS_H, (ctx) => {
    const { x, y, scale } = place;
    const look = titleLook();
    const res = ctx.getTransform().a;
    const rand = seededRandom(hashSeed('title-interface'));
    const line = interfaceLine(place, rand);
    const teeth = new Path2D();
    line.forEach((p, i) => (i ? teeth.lineTo(p.x, p.y) : teeth.moveTo(p.x, p.y)));
    const above = new Path2D(teeth);
    above.lineTo(CANVAS_W + 40, -40);
    above.lineTo(-40, -40);
    above.closePath();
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
    above.addPath(grains);
    ctx.save();
    ctx.clip(above, 'evenodd');
    ctx.translate(x, y);
    paintQumatuomiSlab(ctx, scale, res, quantumMap(), look?.slab ?? { glow: '#d8ccff', side: ['#7a6cd8', '#352a8c'], edge: 'rgba(226,230,255,0.85)' });
    // Dusk on this half, so that the name and the line are the brightest there.
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = look?.dusk ?? 'rgba(22,16,92,0.34)';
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
    const seam = look?.seam ?? ['rgba(150,170,255,0.10)', 'rgba(180,205,255,0.17)', 'rgba(210,230,255,0.34)', '#ffffff'];
    for (const [i, ink] of seam.entries()) {
      ctx.lineWidth = [20, 10, 4, 1.5][i];
      ctx.strokeStyle = ink;
      ctx.stroke(teeth);
    }
  });
