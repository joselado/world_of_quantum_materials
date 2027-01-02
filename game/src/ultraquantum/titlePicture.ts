import Phaser from 'phaser';
import { blend, hashSeed, seededRandom } from '../art/colors';
import { QUMATUOMI_NATIVE_H, QUMATUOMI_NATIVE_W, paintQumatuomiSlab, qumatuomiOutline } from '../art/qumatuomiMap';
import { CANVAS_H, CANVAS_W } from '../config/screen';
import { displayScale } from '../art/displayScale';
import { tr } from '../i18n';
import { addPainting } from '../scenes/overworld/farLand';
import { quantumMap } from './mapLook';
import { DISPLAY_FONT_FAMILY } from '../ui/gameFont';
import { paintQuantumSky, type SkyTones } from './quantumSky';

// The title picture of the edition, a clear night under an aurora in the colours of the
// five large crystals, and the country in two parts. Above it is the one of the ultraquantum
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
  ramp: [[0, 0x06031a], [0.35, 0x0e0830], [0.62, 0x170d44], [0.85, 0x1e1152], [1, 0x28175e]],
  veils: [],
  glowing: true,
  ring: 0xcfd8ff,
  ringLight: 0,
  sun: 1,
  stars: 200,
};
// What the title screen takes from this picture for what it draws itself: the colour behind
// the star network, the shade under the buttons, the dark edge of the small words, and where
// the crystals hang, over the country and not before it.
export const TITLE_LOOK = { night: SKY.ramp[0][1], shade: [0x0c0628, 0.6], wordsEdge: '#0a0524', crystalsTop: 34 } as const;

// One curtain of the aurora. Its foot runs through `foot`, points in parts of the canvas,
// and it is `tall` heights of the canvas.
interface Curtain {
  foot: Pt[];
  tall: number;
  light: number;
  seed: number;
  // The place whose colours it has at a place across the canvas, if it is another one.
  colors?: (x: number) => number;
}
// One great curtain that comes over the sky from the left and goes down on the right beside
// the country, and two weaker ones behind it. The low one is so weak that its orange would be
// a brown, so it begins in rose.
const CURTAINS: Curtain[] = [
  { foot: [[-0.1, 0.26], [0.1, 0.3], [0.3, 0.2], [0.5, 0.17], [0.7, 0.2], [0.9, 0.16], [1.1, 0.24]], tall: 0.26, light: 0.34, seed: 2.6 },
  { foot: [[-0.1, 0.62], [0.06, 0.53], [0.2, 0.39], [0.36, 0.35], [0.5, 0.385], [0.64, 0.33], [0.78, 0.35], [0.9, 0.5], [1.1, 0.68]], tall: 0.5, light: 1.1, seed: 4.4 },
  { foot: [[-0.1, 0.84], [0.05, 0.77], [0.16, 0.64], [0.28, 0.5], [0.5, 0.44], [0.76, 0.5], [0.88, 0.68], [1.1, 0.84]], tall: 0.3, light: 0.34, seed: 0.7, colors: (x) => Math.max(0.235, x) },
];
// The light that the aurora spreads over the sky around it.
const BLOOM = 0.5;
// The flames of the five large crystals (whirl.ts), one after the other across the sky.
// Between two of them the light goes over other pure colours and never over a grey.
const FLAMES: [at: number, color: number][] = [
  [0, 0xff6414], [0.17, 0xff7c14], [0.235, 0xff3c84], [0.285, 0xa85cff], [0.34, 0x12c8f0], [0.42, 0x4a78ff], [0.5, 0x9a56ff],
  [0.56, 0x4a8cff], [0.605, 0x1cdcb4], [0.66, 0x6cf52a], [0.71, 0x1cdcb4], [0.75, 0x5a7cff], [0.79, 0xb852ff], [0.83, 0xff48be], [1, 0xff3ca8],
];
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

// The colour of the aurora at a place across the sky.
function flameAt(x: number): number {
  const i = Math.max(1, FLAMES.findIndex(([at]) => at >= x));
  const [[a, from], [b, to]] = [FLAMES[i - 1], FLAMES[i]];
  const t = (x - a) / (b - a);
  return blend(from, to, t * t * (3 - 2 * t));
}
// The colours along a ray from its foot to its top. High up every one goes over into violet,
// over the orange into a magenta and over the lime into a blue green, so that none turns
// brown or grey on the way.
function rayAt(x: number): [at: number, color: number, light: number][] {
  const color = flameAt(x);
  const high = blend(blend(0xe0289c, 0x8a3cf0, Math.min(1, Math.max(0, (x - 0.16) / 0.12))), 0x00c8c8, Math.max(0, 1 - Math.abs(x - 0.66) / 0.1));
  return [
    [0, color, 0], [0.04, blend(color, 0xffffff, 0.3), 0.9], [0.1, blend(color, 0xffffff, 0.08), 1], [0.24, color, 0.76], [0.42, blend(color, high, 0.35), 0.48],
    [0.62, blend(color, high, 0.75), 0.36], [0.82, high, 0.2], [1, high, 0],
  ];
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
// The rays of a curtain on one sheet, from the left end of the sky to the right one.
function raysOf({ colors = (x) => x }: Curtain): HTMLCanvasElement {
  const [sheet, ctx] = canvasOf((SHARES + 1) * RAY_W, RAY_H);
  for (let i = 0; i <= SHARES; i++) {
    const light = ctx.createLinearGradient(0, RAY_H, 0, 0);
    for (const [at, color, a] of rayAt(colors(i / SHARES))) light.addColorStop(at, css(color, a));
    ctx.fillStyle = light;
    ctx.fillRect(i * RAY_W, 0, RAY_W, RAY_H);
  }
  ctx.globalCompositeOperation = 'destination-in';
  const soft = ctx.createLinearGradient(0, 0, sheet.width, 0);
  for (let i = 0; i <= SHARES; i++) for (const [at, a] of [[0, 0], [0.25, 0.5], [0.5, 1], [0.75, 0.5], [1, 0]]) soft.addColorStop((i + at) / (SHARES + 1), css(0, a));
  ctx.fillStyle = soft;
  ctx.fillRect(0, 0, sheet.width, RAY_H);
  return sheet;
}
function footAt(points: Curtain['foot'], x: number): number {
  const i = Math.min(points.length - 2, Math.max(1, points.findIndex(([at]) => at > x) - 1));
  const [a, b, c, d] = [points[i - 1], points[i], points[i + 1], points[Math.min(points.length - 1, i + 2)]];
  const t = Math.min(1, Math.max(0, (x - b[0]) / (c[0] - b[0])));
  return b[1] + 0.5 * t * (c[1] - a[1] + t * (2 * a[1] - 5 * b[1] + 4 * c[1] - d[1] + t * (3 * (b[1] - c[1]) + d[1] - a[1])));
}
// The place of the ray `s` at its foot, and how fast the band runs on there: slowly where
// it turns toward the eye, which is where it is bright.
const FOLDS = [[24, 15, 0.026, 1], [7, 41, 0.009, 2.1]];
function placeOf({ foot, seed }: Curtain, s: number): [x: number, y: number, run: number] {
  const u = s / CANVAS_W;
  let [x, down, run] = [s, 0, 1];
  for (const [aside, often, deep, k] of FOLDS) {
    x += aside * Math.sin(often * u + k * seed);
    down += deep * Math.sin(often * u + k * seed + 1.4);
    run += aside * (often / CANVAS_W) * Math.cos(often * u + k * seed);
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
    ctx.drawImage(rays, RAY_W * Math.round(SHARES * Math.min(1, Math.max(0, x / CANVAS_W))), 0, RAY_W, RAY_H, -RAY_W / 2, -up, RAY_W, up);
    ctx.restore();
  }
}
// The curtains with the light that they spread: the same picture once more, small and
// drawn out large, which makes it soft.
const SPREAD = 24;
function paintCurtains(ctx: CanvasRenderingContext2D) {
  // Light as soft as this needs no finer canvas than the one of the game.
  const [sharp, on] = canvasOf(CANVAS_W, CANVAS_H);
  on.globalCompositeOperation = 'screen';
  CURTAINS.forEach((curtain) => paintCurtain(on, curtain));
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
  ctx.globalAlpha = BLOOM;
  ctx.drawImage(soft, 0, 0, CANVAS_W, CANVAS_H);
  ctx.globalAlpha = 1;
  ctx.drawImage(sharp, 0, 0, CANVAS_W, CANVAS_H);
  ctx.restore();
}

// Both are painted on the graphics card, since bringing a picture of this size there is
// otherwise half of the time that the title needs to open.
export const paintTitleSky = (scene: Phaser.Scene, { x, y }: Place): Phaser.GameObjects.Image =>
  addPainting(scene, 'uq-title-sky', CANVAS_W, CANVAS_H, (ctx) => {
    paintQuantumSky(ctx, SKY, { x0: 0, x1: CANVAS_W, top: 0, horizonY: CANVAS_H, sunless: true });
    paintCurtains(ctx);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const heart = ctx.createRadialGradient(x, y, 40, x, y, 470);
    for (const [at, a] of [[0, 0.06], [0.5, 0.028], [1, 0]]) heart.addColorStop(at, `rgba(214,190,255,${a})`);
    ctx.fillStyle = heart;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.restore();
  }, { onGpu: true });

export const paintTitleHalf = (scene: Phaser.Scene, place: Place): Phaser.GameObjects.Image =>
  addPainting(scene, 'uq-title-half', CANVAS_W, CANVAS_H, (ctx) => {
    const { x, y, scale } = place;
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
    paintQumatuomiSlab(ctx, scale, res, quantumMap(), { glow: '#cdb4ff', side: ['#6a58c8', '#2a1f78'], edge: 'rgba(240,232,255,0.95)' });
    // Dusk on this half, so that the name and the line are the brightest there.
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = 'rgba(16,8,66,0.16)';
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
    for (const [width, ink] of [[20, 'rgba(214,190,255,0.12)'], [10, 'rgba(214,190,255,0.2)'], [4, 'rgba(214,190,255,0.38)'], [1.5, '#ffffff']] as const) {
      ctx.lineWidth = width;
      ctx.strokeStyle = ink;
      ctx.stroke(teeth);
    }
  }, { onGpu: true });

// The line under the name: white letters, and the colours of the aurora in their border, in
// one slow sweep. A thin dark edge parts it from the map, and the map is darker behind it.
const LINE_PX = 32;
const LINE_SPACING = 2;
// The height of the face over and under the baseline, and what the glow needs around it.
const LINE_UP = 30;
const LINE_DOWN = 7;
const LINE_ROOM = 32;
const LINE_INK: [at: number, color: string][] = [[0, '#f0660a'], [0.25, '#e62a86'], [0.5, '#7c3cf2'], [0.75, '#0a86e0'], [1, '#129a4a']];
// From the widest stroke to the letters themselves. A border without a colour has the sweep.
const LINE_BORDERS: { width: number; ink?: string; light?: number; blur?: string; far?: number }[] = [
  { width: 12, ink: '#0a0524', light: 0.8, blur: '#0a0524', far: 22 },
  { width: 8, light: 0.9, blur: '#7c3cf2', far: 10 },
  { width: 9.5, ink: '#0c0628' },
  { width: 6.5 },
  { width: 0, ink: '#ffffff' },
];
// One picture with its top at `y`, and the height of the line without its glow. Its name is
// what it says.
export function paintTitleLine(scene: Phaser.Scene, y: number): { line: Phaser.GameObjects.Image; height: number } {
  const text = tr('Ultraquantum edition');
  const font = `${LINE_PX}px ${DISPLAY_FONT_FAMILY}`;
  const [, measure] = canvasOf(1, 1);
  measure.font = font;
  let wide = -LINE_SPACING;
  const letters = Array.from(text, (letter) => {
    const at = wide + LINE_SPACING;
    wide = at + measure.measureText(letter).width;
    return [letter, at] as const;
  });
  const [w, h] = [Math.ceil(wide) + 2 * LINE_ROOM, LINE_UP + LINE_DOWN + 2 * LINE_ROOM];
  const k = scene.renderer.type === Phaser.WEBGL ? Math.max(2, Math.ceil(displayScale() - 1e-6)) : 1;
  const line = addPainting(scene, 'uq-title-line', w, h, (ctx) => {
    for (const { width, ink, light = 1, blur, far = 0 } of LINE_BORDERS) {
      // On a canvas of its own, since the letters of one border lie over each other.
      const [layer, on] = canvasOf(w * k, h * k);
      on.scale(k, k);
      on.translate((w - wide) / 2, LINE_ROOM + LINE_UP);
      on.font = font;
      on.lineJoin = 'round';
      on.lineWidth = width;
      const sweep = on.createLinearGradient(0, 0, wide, 0);
      for (const [at, color] of LINE_INK) sweep.addColorStop(at, color);
      on.strokeStyle = on.fillStyle = ink ?? sweep;
      // A blur is counted in drawn pixels and not in the ones of the game.
      if (blur) [on.shadowColor, on.shadowBlur] = [blur, far * k];
      for (const [letter, at] of letters) width ? on.strokeText(letter, at, 0) : on.fillText(letter, at, 0);
      ctx.globalAlpha = light;
      ctx.drawImage(layer, 0, 0, w, h);
    }
  }, { onGpu: true, k });
  return { line: line.setPosition((CANVAS_W - w) / 2, y - LINE_ROOM).setName(text), height: LINE_UP + LINE_DOWN };
}
// A spark of the map here would flicker beside the line, which stands a little higher with a
// run to continue and with larger words.
export const besideTitleLine = ({ x, y }: { x: number; y: number }): boolean => Math.abs(x - CANVAS_W / 2) < 190 && y > 205 && y < 292;

// The map is calmer behind the small words: one soft shade around all of them, close to the
// colour of the night, so that it has no edge beside the coast. It is painted as small as
// something so soft can be.
const SHADE = { ink: '#150b3c', strength: 0.55, around: 9, soft: 9, room: 32, k: 1 / 4 };
export function paintWordsShade(scene: Phaser.Scene, words: Phaser.Geom.Rectangle[]): Phaser.GameObjects.Image {
  const { ink, strength, around, soft, room, k } = SHADE;
  const [left, top] = [Math.min(...words.map((b) => b.left)), Math.min(...words.map((b) => b.top))].map((n) => Math.floor(n) - room);
  const size = (from: number, to: number) => Math.ceil((to + room - from) * k) / k;
  const [w, h] = [size(left, Math.max(...words.map((b) => b.right))), size(top, Math.max(...words.map((b) => b.bottom)))];
  return addPainting(scene, 'uq-title-words', w, h, (ctx) => {
    // The shadow alone, of boxes that stand outside the picture. Its place and its blur are
    // counted in drawn pixels.
    const aside = 2 * CANVAS_W;
    [ctx.shadowColor, ctx.shadowBlur, ctx.shadowOffsetX] = [ink, 2 * soft * k, aside * k];
    for (const b of words) ctx.fillRect(b.x - left - around - aside, b.y - top - around, b.width + 2 * around, b.height + 2 * around);
  }, { k }).setPosition(left, top).setAlpha(strength);
}
