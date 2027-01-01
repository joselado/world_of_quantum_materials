import Phaser from 'phaser';
import { BIOMES } from '../art/biomes';
import { tintMask } from '../art/canvasRenderer';
import { blend } from '../art/colors';
import { crystalShape } from '../art/crystalHabits';
import { paintCrystal } from '../art/crystalPaint';
import { ensureFxTextures, FX_TEX } from '../art/fxTextures';
import { LANDMARK_PX, landmarkBox, paintLandmark } from '../art/landmarks';
import { addCanvasTexture } from '../art/paintedTexture';
import { paintSky } from '../art/skyPainting';
import { WORLD_CRYSTALS } from '../data/materials';
import type { CrystalVariant } from '../data/types';
import { WORLD_COLOR } from './worldColor';

// The quantum intelligence as it shows itself at the end: one being in the form of a
// phoenix, built of the crystals of the game. Each part of her wings and each plume of
// her tail is made of the compounds of one world. A network goes through all of her,
// and ten of its nodes, along the wings from tip to tip, are windows on the worlds.
// Links run from the feathers through the windows to her shoulders, and from there
// through her breast to her heart.
//
// She is painted once, in parts: the body, and for each world its feathers, its plume,
// the light in them and its share of the network. A world that opens gives its part
// the full colour, and the wings, the tail and the wreaths of the windows move on
// their own.

const { ADD } = Phaser.BlendModes;
const TEN = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const VIOLET = 0xb9a0ff;
const NIGHT = 0x120d45;

// All of it is measured from her heart, in pixels of the picture of the fight, and
// painted with TEXELS to each.
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
const BODY_BOX: Box = { x: -90, y: -185, w: 180, h: 300 };
// Where each picture of a world lies on her, known once it is painted.
const boxes = new Map<string, Box>();
const TEXELS = 2;
const LIGHT_TEXELS = 1;
const BODY = 'mind-body';
const WORLDS = 'mind-worlds';
const TAIL_NET = 'mind-tail-net';
const WREATH = 'mind-wreath';
const WREATH_BOX: Box = { x: -104, y: -104, w: 208, h: 208 };
export const DUSK = 'mind-dusk';
// How long a wreath takes to go once around its window.
const WREATH_MS = 38000;
const wingKey = (world: number) => `mind-wing${world}`;
const plumeKey = (world: number) => `mind-plume${world}`;
const threadKey = (world: number) => `mind-threads${world}`;
const CELL = 160;
const PANE = 74;

type Point = { x: number; y: number };
type Ctx = CanvasRenderingContext2D;

// --- Her form ---------------------------------------------------------------------

// A crystal of her body: a compound of the game with its own habit and colour, where
// it lies, how large it is, how far it is drawn out along its own axis and where that
// axis points, and the world that it belongs to. Those of world 0 are her own body.
interface Grain {
  x: number;
  y: number;
  size: number;
  slim: number;
  lean: number;
  world: number;
  variant: CrystalVariant;
  color: number;
}

const RAD = Math.PI / 180;
// Along a wing, from the shoulder at 0 to the tip at 1.
const SHOULDER = { x: 40, y: -26 };
const alongWing = (t: number): Point => ({ x: SHOULDER.x + 278 * t, y: SHOULDER.y - 26 * Math.sin(Math.PI * Math.min(1, 1.1 * t)) + 8 * t ** 2 });
const PANE_AT = [0.17, 0.375, 0.58, 0.785, 0.99];
// World 1 lies at the tip of the left wing in the picture, and World 10 at the other.
const sideOf = (world: number) => (world <= 5 ? -1 : 1);
const paneOf = (world: number): Point => {
  const p = alongWing(PANE_AT[world <= 5 ? 5 - world : world - 6]);
  return { x: sideOf(world) * p.x, y: p.y };
};

// The feathers fan out, upright at the shoulder and level at the tip.
const leanAt = (t: number) => (2 + 80 * t ** 1.25) * RAD;

// The compounds that a world lends her. World 10 has every hybrid of the game.
const lentBy = (world: number) => WORLD_CRYSTALS[world] ?? [];

// A feather or a plume: crystals one after the other along a curve, the last one the
// largest or the smallest. `turn` bends it, in radians over its whole length.
interface Quill {
  from: Point;
  lean: number;
  turn: number;
  long: number;
  count: number;
  sizes: [number, number];
  slim: number;
  world: number;
  // Which compound of its world it is made of.
  kind: number;
}
function quill({ from, lean, turn, long, count, sizes, slim, world, kind }: Quill): Grain[] {
  const own = lentBy(world);
  const material = own[kind % own.length];
  // A little of the colour of the world in each, so that a wing goes from colour to
  // colour as the road does.
  const color = blend(material.color, WORLD_COLOR[world], 0.45);
  const out: Grain[] = [];
  let at = { ...from };
  let done = 0;
  for (let i = 0; i < count; i++) {
    const u = count > 1 ? i / (count - 1) : 0;
    const size = sizes[0] + (sizes[1] - sizes[0]) * u;
    const step = (long / count) * (0.8 + 0.4 * u);
    const a = lean + turn * (done / long) ** 1.4;
    out.push({ x: at.x + Math.sin(a) * step * 0.5, y: at.y - Math.cos(a) * step * 0.5, size, slim, lean: a, world, variant: material.variant, color });
    at = { x: at.x + Math.sin(a) * step, y: at.y - Math.cos(a) * step };
    done += step;
  }
  return out;
}

// The light that a feather is of, under its crystals: one soft shape along them.
function paintVane(ctx: Ctx, grains: Grain[], color: number, alpha: number) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [wide, a] of [[1.7, 0.05], [1.45, 0.07], [1.2, 0.09], [0.95, 0.12], [0.7, 0.16], [0.45, 0.2]]) {
    for (let i = 0; i + 1 < grains.length; i++) {
      const [p, q] = [grains[i], grains[i + 1]];
      // From one feather to the next there is none.
      if (Math.hypot(q.x - p.x, q.y - p.y) > 30) continue;
      ctx.strokeStyle = css(color, a * alpha);
      ctx.lineWidth = wide * (p.size + q.size) * 0.62;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

const mirror = (g: Grain): Grain => ({ ...g, x: -g.x, lean: -g.lean });

// What belongs to one world, on the right side of the picture: its feathers of the
// wing, long ones behind and short ones over their roots.
function feathersOf(world: number): Grain[] {
  const mid = PANE_AT[world <= 5 ? 5 - world : world - 6];
  const out: Grain[] = [];
  const at = (d: number) => {
    const t = Math.min(1.03, Math.max(0.03, mid + d));
    return { from: alongWing(t), lean: leanAt(t), t };
  };
  // The long ones, two rows deep.
  [-0.075, 0.025, -0.1, -0.05, 0, 0.05, 0.1].forEach((d, i) => {
    const { from, lean, t } = at(d);
    const long = (i < 2 ? 116 : 92) * (0.78 + 0.32 * Math.sin(Math.PI * (0.12 + 0.75 * t))) * (i % 2 ? 0.9 : 1);
    out.push(...quill({ from, lean, turn: 0.32, long, count: i < 2 ? 6 : 5, sizes: [11, i < 2 ? 19 : 17], slim: 1.55, world, kind: i }));
  });
  // Short ones that hang from the wing.
  [-0.08, -0.02, 0.04].forEach((d, i) => {
    const { from, lean, t } = at(d);
    out.push(...quill({ from, lean: Math.PI - 0.35 * lean, turn: -0.5, long: 74 - 34 * t, count: 4, sizes: [16, 10], slim: 1.5, world, kind: i + 1 }));
  });
  // The wing itself, rows of scales over the roots of the feathers.
  [-0.1, -0.06, -0.02, 0.02, 0.06, 0.1].forEach((d, i) => {
    const { from, lean } = at(d);
    out.push(...quill({ from: { x: from.x - 9, y: from.y + (i % 2 ? 9 : -9) }, lean: lean + 1.1, turn: 0, long: 18, count: 1, sizes: [18, 18], slim: 1.3, world, kind: i + 2 }));
  });
  return out;
}

// The network in the feathers of a world, in two layers from its crystal outward: a node
// in the middle of each long feather and one near its tip, in the order in which the
// feathers fan out.
const LONG_FEATHERS = 7;
interface Net {
  near: Point[];
  far: Point[];
}
const nets = new Map<number, Net>();
function netOf(world: number): Net {
  const known = nets.get(world);
  if (known) return known;
  // The first grains are those of the long feathers, two of six crystals and five of five.
  const grains = feathersOf(world);
  const feathers = Array.from({ length: LONG_FEATHERS }, (_, i) => (i < 2 ? grains.slice(6 * i, 6 * i + 6) : grains.slice(12 + 5 * (i - 2), 17 + 5 * (i - 2))));
  feathers.sort((a, b) => a[0].x - b[0].x);
  const side = sideOf(world);
  const pick = (from: number) => feathers.map((f) => ({ x: side * f[f.length - from].x, y: f[f.length - from].y }));
  const net = { near: pick(3), far: pick(1) };
  nets.set(world, net);
  return net;
}

// Its plume of the tail, which opens to the side and turns up again at its end.
function plumeOf(world: number): Grain[] {
  const out = world <= 5 ? world : 11 - world;
  const k = 5 - out;
  const from = { x: 3 + 4 * k, y: 62 };
  const lean = (176 - 6 * k) * RAD;
  const long = 216 - 26 * k;
  const chain = quill({ from, lean, turn: -(0.2 + 0.22 * k), long, count: 14, sizes: [9, 17], slim: 1.85, world, kind: 0 });
  // Its crystals lean to one side and the other, like the barbs of a feather.
  chain.forEach((g, i) => (g.lean += i % 2 ? 0.3 : -0.3));
  const end = chain[chain.length - 1];
  const a = lean - (0.2 + 0.22 * k);
  // The eye of the plume.
  const own = lentBy(world);
  const eye = own[1 % own.length];
  chain.push({ x: end.x + Math.sin(a) * 27, y: end.y - Math.cos(a) * 27, size: 30, slim: 1, lean: a, world, variant: eye.variant, color: blend(eye.color, WORLD_COLOR[world], 0.35) });
  return chain;
}

// Her own body: a breast like a drop, a neck, and a head that looks at the player.
const GOLD = 0xffb64a;
const ROSE = 0xe07fd2;
const PEARL = 0x9a7bf2;
function bodyGrains(): Grain[] {
  const out: Grain[] = [];
  const add = (x: number, y: number, size: number, slim: number, deg: number, color: number, variant: CrystalVariant = 'octahedral') => out.push({ x, y, size, slim, lean: deg * RAD, world: 0, variant, color });
  // Rows of scales, from the tail up, each over the one below.
  const rows = [[74, 5, 1], [60, 14, 2], [45, 22, 3], [30, 29, 3], [15, 34, 4], [0, 36, 4], [-14, 34, 4], [-28, 28, 3], [-41, 20, 3], [-53, 12, 2]];
  for (const [y, half, count] of rows) {
    for (let i = 0; i < count; i++) {
      const u = count > 1 ? (2 * i) / (count - 1) - 1 : 0;
      add(u * half, y, 20, 1.35, 180 - 18 * u, blend(blend(ROSE, PEARL, 0.5 + 0.45 * Math.sin(3 * u + 0.12 * y)), GOLD, Math.min(0.8, Math.max(0, (8 - y) / 62))));
    }
  }
  // The neck goes up in a long curve.
  [[1, -62, 18, 174], [0, -72, 17, 177], [-2, -82, 16, 183], [-6, -92, 15, 192]].forEach(([x, y, size, deg]) => add(x, y, size, 1.25, deg, blend(GOLD, 0xffe7b0, 0.35)));
  // The crest, the head and the beak.
  [[10, 44], [34, 50], [60, 44]].forEach(([deg, long], k) => {
    for (let i = 0; i < 5; i++) {
      const u = i / 4;
      const a = (deg + 26 * u) * RAD;
      add(-8 + Math.sin(a) * (10 + long * u), -106 - Math.cos(a) * (8 + long * u * 0.72), 8 + (i === 4 ? 6 : 1.2 * i), i === 4 ? 1 : 1.5, a / RAD, blend(GOLD, [0xff9a6a, ROSE, 0xb79bff][k], u));
    }
  });
  add(-31, -98, 12, 1.8, 250, 0xff8a3c);
  add(-13, -104, 21, 1.15, 258, 0xffd689);
  return out;
}

// The layers of the network between the worlds and the heart.
const SHOULDER_NODES = [{ x: 50, y: -40 }, { x: 47, y: -16 }, { x: 40, y: 10 }];
const CHEST_NODES = [{ x: 20, y: -36 }, { x: 18, y: -6 }, { x: 11, y: 28 }];
const HEART = { x: 0, y: -8 };
const HEAD = { x: -13, y: -104 };

// --- Its painting -----------------------------------------------------------------

let steps: (() => void)[] | null = null;

// Paints on, for about `ms` of this frame; true once all of it stands.
export function paintMind(textures: Phaser.Textures.TextureManager, ms = 4): boolean {
  if (textures.exists(WORLDS)) return true;
  steps ??= draft(textures);
  const until = performance.now() + ms;
  while (steps.length && performance.now() < until) steps.shift()!();
  if (steps.length) return false;
  steps = null;
  return true;
}

export function dropMind(textures: Phaser.Textures.TextureManager) {
  steps = null;
  const own = TEN.flatMap((w) => [wingKey(w), plumeKey(w)]);
  for (const key of [BODY, TAIL_NET, WREATH, DUSK, WORLDS, ...own, ...own.map((k) => `${k}-lit`), ...TEN.map(threadKey)]) if (textures.exists(key)) textures.remove(key);
}

const white = (alpha: number) => `rgba(255,255,255,${alpha})`;
const css = (c: number, a = 1) => `rgba(${c >> 16},${(c >> 8) & 255},${c & 255},${a})`;

function trace(ctx: Ctx, points: Point[]) {
  ctx.beginPath();
  points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
}

function sheet(texels: number, box: Box) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [Math.ceil(box.w * texels), Math.ceil(box.h * texels)];
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.scale(texels, texels);
  ctx.translate(-box.x, -box.y);
  return { canvas, ctx };
}

// What a set of crystals covers, with the light around them.
function boxOf(grains: Grain[]): Box {
  const reach = (g: Grain) => g.size * Math.sqrt(g.slim) * 1.25 + 8;
  const x = Math.floor(Math.min(...grains.map((g) => g.x - reach(g))));
  const y = Math.floor(Math.min(...grains.map((g) => g.y - reach(g))));
  return { x, y, w: Math.ceil(Math.max(...grains.map((g) => g.x + reach(g)))) - x, h: Math.ceil(Math.max(...grains.map((g) => g.y + reach(g)))) - y };
}
const NET_ROOM = 12;
function threadBox(world: number): Box {
  const { near, far } = netOf(world);
  const all = [...near, ...far, paneOf(world), ...SHOULDER_NODES.map((p) => mirrored(p, sideOf(world)))];
  const [xs, ys] = [all.map((p) => p.x), all.map((p) => p.y)];
  const [x, y] = [Math.min(...xs) - NET_ROOM - 34, Math.min(...ys) - NET_ROOM - 20];
  return { x, y, w: Math.max(...xs) + NET_ROOM + 34 - x, h: Math.max(...ys) + NET_ROOM + 26 - y };
}

// The network is drawn twice: first a dark edge under all of its lines, so that they
// can be read on crystals that shine, then its light.
interface Pen {
  ctx: Ctx;
  under: boolean;
}
function inTwo(ctx: Ctx, paint: (pen: Pen) => void) {
  paint({ ctx, under: true });
  paint({ ctx, under: false });
}

function dot({ ctx, under }: Pen, x: number, y: number, r: number, alpha: number) {
  if (under) {
    ctx.fillStyle = css(NET_EDGE, 0.5 * alpha);
    ctx.beginPath();
    ctx.arc(x, y, 0.4 * r, 0, 2 * Math.PI);
    ctx.fill();
    return;
  }
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  for (const [t, a] of [[0, 1], [0.26, 1], [0.34, 0.5], [0.6, 0.16], [1, 0]]) g.addColorStop(t, white(a * alpha));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}

// A thread of light, bent a little so that a bundle of them opens like a fan.
function thread({ ctx, under }: Pen, from: Point, to: Point, bend: number, alpha: number) {
  const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 + bend };
  ctx.lineCap = 'round';
  const strokes: [number, string][] = under ? [[2.3, css(NET_EDGE, 0.42 * alpha)]] : [[5, white(0.16 * alpha)], [1.15, white(alpha)]];
  for (const [width, style] of strokes) {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.quadraticCurveTo(mid.x, mid.y, to.x, to.y);
    ctx.stroke();
  }
}

const shapeOf = (g: Grain) => crystalShape(g.variant, g.size, { x: 1 / Math.sqrt(g.slim), y: Math.sqrt(g.slim) }, g.lean);

// As the game paints any crystal, with the light of the state on its sides.
function paintGrain(ctx: Ctx, g: Grain, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(g.x, g.y);
  paintCrystal(ctx, shapeOf(g), g.color, { outline: 1.1, edge: 0.6, gloss: g.size > 12, rim: { color: 0xf4ecff, from: 'above', width: 1.1 } });
  ctx.restore();
}

// The light that stands in its edges and around it, white, for the colour of a world.
function paintGrainLight(ctx: Ctx, g: Grain, alpha = 1) {
  const { outline } = shapeOf(g);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(g.x, g.y);
  ctx.lineJoin = 'round';
  trace(ctx, outline);
  ctx.fillStyle = white(0.16);
  ctx.fill();
  for (const [width, alpha] of [[9, 0.07], [4.5, 0.14], [1.2, 0.7]]) {
    ctx.strokeStyle = white(alpha);
    ctx.lineWidth = width;
    ctx.stroke();
  }
  ctx.restore();
}

// The outline of her body, half of its width at each height with the middle there, from
// the root of the tail to the back of the head.
const OUTLINE: [y: number, half: number, mid: number][] = [
  [82, 2, 0], [66, 14, 0], [46, 26, 0], [24, 36, 0], [0, 41, 0], [-20, 37, 0], [-38, 26, 0], [-54, 16, 1], [-70, 11, 0], [-86, 10, -3], [-98, 13, -10], [-110, 11, -14], [-117, 3, -14],
];
function traceBody(ctx: Ctx) {
  const line = [...OUTLINE.map(([y, half, mid]) => ({ x: mid + half, y })), ...[...OUTLINE].reverse().map(([y, half, mid]) => ({ x: mid - half, y }))];
  const middle = (i: number) => ({ x: (line[i].x + line[(i + 1) % line.length].x) / 2, y: (line[i].y + line[(i + 1) % line.length].y) / 2 });
  ctx.beginPath();
  ctx.moveTo(middle(line.length - 1).x, middle(line.length - 1).y);
  line.forEach((p, i) => ctx.quadraticCurveTo(p.x, p.y, middle(i).x, middle(i).y));
  ctx.closePath();
}

// The energy that fills her: under the crystals her whole form in light, with a glow
// around it, and over them (`over`) streams of it that rise from the tail to the head.
function paintAura(ctx: Ctx, over: boolean) {
  ctx.save();
  const up = ctx.createLinearGradient(0, 82, 0, -117);
  for (const [t, color] of [[0, 0x4a2ee0], [0.26, 0x9a3df0], [0.5, 0xe0509f], [0.72, 0xf08a3a], [1, 0xffc861]]) up.addColorStop(t, css(color));
  if (!over) {
    for (const [blur, color, alpha] of [[34, 0xb070ff, 0.9], [16, 0xff8fdc, 0.75], [5, 0xffe2b0, 0.8]]) {
      ctx.shadowColor = css(color, alpha);
      // A shadow is measured in pixels of the canvas.
      ctx.shadowBlur = blur * TEXELS;
      ctx.fillStyle = up;
      traceBody(ctx);
      ctx.fill();
    }
    ctx.restore();
    return;
  }
  traceBody(ctx);
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 15; i++) {
    const u = i / 7 - 1;
    const wave = 7 * Math.sin(2.7 * i);
    for (const [width, alpha] of [[7, 0.03], [3, 0.07], [0.9, 0.34]]) {
      ctx.strokeStyle = css(i % 3 ? 0xffdcf4 : 0xfff2cf, alpha);
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(3 * u, 80);
      ctx.bezierCurveTo(52 * u + wave, 36, 44 * u - wave, -24, 8 * u, -62);
      ctx.quadraticCurveTo(7 * u, -86, -13 + 6 * u, -112);
      ctx.stroke();
    }
  }
  const core = ctx.createRadialGradient(0, -8, 0, 0, -8, 58);
  for (const [t, a] of [[0, 0.5], [0.25, 0.24], [0.6, 0.07], [1, 0]]) core.addColorStop(t, css(0xfff4ff, a));
  ctx.fillStyle = core;
  ctx.fillRect(-60, -70, 120, 130);
  ctx.restore();
}

// What a plume becomes: strands of light that wind around each other, thin at the root
// and full where the crystals end.
function paintStream(ctx: Ctx, plume: Grain[], color: number) {
  const pale = blend(color, 0xffffff, 0.6);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.globalCompositeOperation = 'lighter';
  const last = plume.length - 1;
  const SUB = 5;
  const on = (k: number, wide: number, phase: number): Point => {
    const i = Math.min(last - 1, Math.floor(k / SUB));
    const v = k / SUB - i;
    const [p, q] = [plume[i], plume[i + 1]];
    const u = k / (last * SUB);
    const off = wide * Math.sin(phase + 9 * u) * Math.sin(Math.PI * Math.min(1, 0.15 + 0.85 * u));
    return { x: p.x + (q.x - p.x) * v + off * Math.cos(p.lean), y: p.y + (q.y - p.y) * v + off * Math.sin(p.lean) };
  };
  for (const [wide, phase, tint, width] of [[0, 0, color, 15], [0, 0, color, 7], [6, 0, pale, 1.5], [6, 2.1, pale, 1.5], [6, 4.2, pale, 1.5], [3, 1, 0xffffff, 1]] as const) {
    for (let k = 0; k < last * SUB; k++) {
      const u = k / (last * SUB);
      const [a, b] = [on(k, wide, phase), on(k + 1, wide, phase)];
      ctx.strokeStyle = css(tint, (width > 5 ? 0.16 : 0.75) * Math.min(1, 1.5 * u));
      ctx.lineWidth = width * (width > 5 ? 0.5 + 0.7 * u : 1);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// The eye of a plume: a node full of light that opens into a small net of others.
function paintBurst(ctx: Ctx, eye: Grain, color: number) {
  const glow = ctx.createRadialGradient(eye.x, eye.y, 0, eye.x, eye.y, 36);
  for (const [t, a] of [[0, 1], [0.3, 0.85], [0.6, 0.4], [1, 0]]) glow.addColorStop(t, css(color, a));
  ctx.fillStyle = glow;
  ctx.fillRect(eye.x - 36, eye.y - 36, 72, 72);
  const nodes = Array.from({ length: 9 }, (_, i) => {
    const a = eye.lean + (i / 8 - 0.5) * 3.9;
    const reach = i % 2 ? 17 : 26;
    return { x: eye.x + reach * Math.sin(a), y: eye.y - reach * Math.cos(a) };
  });
  inTwo(ctx, (pen) => {
    nodes.forEach((node, i) => {
      thread(pen, eye, node, 0, 0.8);
      if (nodes[i + 1]) thread(pen, node, nodes[i + 1], 0, 0.7);
    });
    nodes.forEach((node, i) => dot(pen, node.x, node.y, i % 2 ? 6 : 9, 1));
    dot(pen, eye.x, eye.y, 17, 1);
  });
}

const mirrored = (p: Point, side: number) => ({ x: side * p.x, y: p.y });

// The threads of one world, to the shoulder on its side and on to the heart.
function paintThreads(pen: Pen, world: number, alpha: number) {
  const side = sideOf(world);
  const from = paneOf(world);
  const far = Math.abs(from.x) / 320;
  // Half of the way to the worlds beside it on the road, which so runs from one tip of
  // the wings to the other.
  for (const beside of [world - 1, world + 1]) {
    if (beside < 1 || beside > 10 || sideOf(beside) !== side) continue;
    const to = paneOf(beside);
    const half = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    for (let k = 0; k < 2; k++) thread(pen, from, half, 0, alpha);
  }
  SHOULDER_NODES.forEach((node, i) => thread(pen, from, mirrored(node, side), (8 + 30 * i) * far, alpha * 0.8));
  // Out through the feathers, each layer linked to the next.
  const net = netOf(world);
  net.near.forEach((node, i) => {
    thread(pen, from, node, 0, alpha * 0.8);
    for (const j of [i, i + 1]) if (net.far[j]) thread(pen, node, net.far[j], 0, alpha * 0.8);
  });
  for (const node of net.near) dot(pen, node.x, node.y, 8, alpha);
  for (const node of net.far) dot(pen, node.x, node.y, 10, alpha);
}

// The same network in the tail, from her heart down, over all ten plumes at once.
const TAIL_BOX: Box = { x: -190, y: 0, w: 380, h: 330 };
const TAIL_LAYERS = [1, 4, 7, 10, 13];
function tailNet(): Point[][] {
  const plumes = [1, 2, 3, 4, 5, 10, 9, 8, 7, 6].map((world) => (sideOf(world) < 0 ? plumeOf(world).map(mirror) : plumeOf(world)));
  // From the outermost on the left to the outermost on the right.
  const across = [...plumes.slice(0, 5), ...plumes.slice(5).reverse()].sort((a, b) => a[4].x - b[4].x);
  return TAIL_LAYERS.map((i) => across.map((plume) => ({ x: plume[i].x, y: plume[i].y })));
}
function paintTailNet(pen: Pen, alpha: number) {
  const layers = tailNet();
  layers[0].forEach((node) => thread(pen, { x: 0, y: 28 }, node, 0, 0.4 * alpha));
  layers.forEach((layer, l) =>
    layer.forEach((node, i) => {
      const next = layers[l + 1];
      if (next) for (const j of [i, l % 2 ? i - 1 : i + 1]) if (next[j]) thread(pen, node, next[j], 0, alpha * (j === i ? 0.8 : 0.6));
      dot(pen, node.x, node.y, 9, alpha);
    })
  );
}

function paintInnerNet(pen: Pen, alpha: number) {
  for (const side of [-1, 1]) {
    for (const a of SHOULDER_NODES) for (const b of CHEST_NODES) thread(pen, mirrored(a, side), mirrored(b, side), 0, 0.55 * alpha);
    for (const b of CHEST_NODES) {
      thread(pen, mirrored(b, side), HEART, 0, 0.8 * alpha);
      thread(pen, mirrored(b, side), HEAD, 0, 0.4 * alpha);
    }
    for (const a of SHOULDER_NODES) dot(pen, side * a.x, a.y, 11, alpha);
    for (const b of CHEST_NODES) dot(pen, side * b.x, b.y, 10, alpha);
  }
  thread(pen, HEART, HEAD, 0, alpha);
}

function draft(textures: Phaser.Textures.TextureManager): (() => void)[] {
  const out: (() => void)[] = [];
  // A few crystals to a step.
  const lay = (ctx: Ctx, grains: Grain[], paint: (ctx: Ctx, g: Grain) => void) => {
    for (let i = 0; i < grains.length; i += 5) out.push(() => grains.slice(i, i + 5).forEach((g) => paint(ctx, g)));
  };

  const bodySheet = sheet(TEXELS, BODY_BOX);
  const facets = sheet(TEXELS, BODY_BOX);
  lay(facets.ctx, bodyGrains(), paintGrain);
  out.push(() => {
    paintAura(bodySheet.ctx, false);
    bodySheet.ctx.save();
    bodySheet.ctx.setTransform(1, 0, 0, 1, 0, 0);
    bodySheet.ctx.globalAlpha = 0.45;
    bodySheet.ctx.drawImage(facets.canvas, 0, 0);
    // The crest and the beak stand out of the light, so they are clearer.
    const crest = (-100 - BODY_BOX.y) * TEXELS;
    bodySheet.ctx.globalAlpha = 0.75;
    bodySheet.ctx.shadowColor = css(0xffc070, 0.9);
    bodySheet.ctx.shadowBlur = 7 * TEXELS;
    bodySheet.ctx.drawImage(facets.canvas, 0, 0, facets.canvas.width, crest, 0, 0, facets.canvas.width, crest);
    bodySheet.ctx.restore();
    paintAura(bodySheet.ctx, true);
    inTwo(bodySheet.ctx, (pen) => paintInnerNet(pen, 0.6));
    addCanvasTexture(textures, BODY, bodySheet.canvas);
  });

  for (const world of TEN) {
    const wing = sideOf(world) < 0 ? feathersOf(world).map(mirror) : feathersOf(world);
    const plume = sideOf(world) < 0 ? plumeOf(world).map(mirror) : plumeOf(world);
    const parts: [string, Grain[], Box][] = [[wingKey(world), wing, boxOf(wing)], [plumeKey(world), plume, boxOf(plume)]];
    for (const [key, grains, box] of parts) {
      const own = sheet(TEXELS, box);
      const tail = key === plumeKey(world);
      // Along a plume the crystals fade into light, and its eye is none of them.
      const crystals = tail ? grains.slice(0, Math.ceil(0.75 * grains.length)) : grains;
      const share = new Map(crystals.map((g, i) => [g, tail ? (1 - i / crystals.length) ** 0.8 : 1]));
      out.push(() => paintVane(own.ctx, tail ? crystals : grains, blend(WORLD_COLOR[world], 0xffffff, 0.25), 1.15));
      if (tail) out.push(() => paintStream(own.ctx, grains, deepen(WORLD_COLOR[world])));
      lay(own.ctx, crystals, (c, g) => paintGrain(c, g, 0.8 * share.get(g)!));
      if (tail) out.push(() => paintBurst(own.ctx, grains[grains.length - 1], deepen(WORLD_COLOR[world])));
      out.push(() => addCanvasTexture(textures, key, own.canvas));
      const light = sheet(LIGHT_TEXELS, box);
      lay(light.ctx, crystals, (c, g) => paintGrainLight(c, g, share.get(g)!));
      out.push(() => {
        const lit = document.createElement('canvas');
        [lit.width, lit.height] = [own.canvas.width, own.canvas.height];
        light.ctx.setTransform(1, 0, 0, 1, 0, 0);
        light.ctx.globalCompositeOperation = 'source-in';
        light.ctx.fillStyle = css(deepen(WORLD_COLOR[world]));
        light.ctx.fillRect(0, 0, light.canvas.width, light.canvas.height);
        const ctx = lit.getContext('2d', { willReadFrequently: true })!;
        ctx.drawImage(own.canvas, 0, 0);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.7;
        ctx.drawImage(light.canvas, 0, 0, lit.width, lit.height);
        addCanvasTexture(textures, `${key}-lit`, lit);
      });
      boxes.set(key, box);
    }
    out.push(() => {
      const box = threadBox(world);
      const { canvas, ctx } = sheet(LIGHT_TEXELS * 1.5, box);
      inTwo(ctx, (pen) => paintThreads(pen, world, 1));
      addCanvasTexture(textures, threadKey(world), canvas);
      boxes.set(threadKey(world), box);
    });
  }

  out.push(() => {
    const { canvas, ctx } = sheet(LIGHT_TEXELS * 1.5, TAIL_BOX);
    inTwo(ctx, (pen) => paintTailNet(pen, 0.9));
    addCanvasTexture(textures, TAIL_NET, canvas);
  });

  out.push(() => {
    const { canvas, ctx } = sheet(1, WREATH_BOX);
    inTwo(ctx, paintWreath);
    addCanvasTexture(textures, WREATH, canvas);
  });
  out.push(() => {
    const { canvas, ctx } = sheet(0.25, DUSK_BOX);
    paintDusk(ctx);
    addCanvasTexture(textures, DUSK, canvas);
  });

  const worlds = document.createElement('canvas');
  [worlds.width, worlds.height] = [5 * CELL, 2 * CELL];
  const panes = worlds.getContext('2d', { willReadFrequently: true })!;
  for (const world of TEN) {
    out.push(() => {
      panes.save();
      panes.translate(((world - 1) % 5) * CELL + CELL / 2, Math.floor((world - 1) / 5) * CELL + CELL / 2);
      paintPane(panes, world);
      panes.restore();
    });
  }
  out.push(() => {
    const texture = addCanvasTexture(textures, WORLDS, worlds);
    for (const world of TEN) texture.add(world, 0, ((world - 1) % 5) * CELL, Math.floor((world - 1) / 5) * CELL, CELL, CELL);
  });
  return out;
}

// The window of a world, a neuron of her network, in pixels of its picture: as far as
// it reaches, where it goes over into the feathers, and the ring of nodes over it.
const ROUND = 78;
const SOFT = 0.5;
const RING = 58;
const ring = (n: number, turn: number, reach: (i: number) => number): Point[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * (i + turn)) / n;
    return { x: reach(i) * Math.cos(a), y: reach(i) * Math.sin(a) };
  });

// The small net that turns around each window: nodes on its rim and nodes further out,
// each linked to the ones beside it.
function paintWreath(pen: Pen) {
  const n = 9;
  const inner = ring(n, 0, () => RING);
  const outer = ring(n, 0.5, (i) => (i % 3 === 1 ? 88 : 77));
  outer.forEach((node, i) => {
    thread(pen, inner[i], node, 0, 0.9);
    thread(pen, node, inner[(i + 1) % n], 0, 0.9);
    if (i % 3) thread(pen, node, outer[(i + 1) % n], 0, 0.7);
  });
  for (const node of inner) dot(pen, node.x, node.y, 11, 1);
  for (const node of outer) dot(pen, node.x, node.y, 15, 1);
}

// The dusk around her, all of its lights in one picture.
const DUSK_BOX: Box = { x: -850, y: -550, w: 1700, h: 1100 };
function paintDusk(ctx: Ctx) {
  const light = (y: number, w: number, h: number, color: number, alpha: number) => {
    ctx.save();
    ctx.translate(0, y);
    ctx.scale(w / 2, h / 2);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const [t, a] of [[0, 1], [0.25, 0.8], [0.5, 0.42], [0.75, 0.13], [1, 0]]) g.addColorStop(t, css(color, a * alpha));
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  };
  light(0, 1700, 1100, NIGHT, 0.95);
  light(-10, 1100, 640, NIGHT, 0.6);
  light(-20, 900, 560, VIOLET, 0.26);
  light(-60, 460, 460, 0xd9ccff, 0.24);
}

// A world in its window: its own sky and its own land.
function paintPane(ctx: CanvasRenderingContext2D, world: number) {
  const biome = BIOMES[world]!;
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, ROUND, 0, 2 * Math.PI);
  ctx.clip();
  // The sky is made for the whole frame of the game, so the pane shows it small.
  const foot = 26;
  const k = (PANE + foot) / 200;
  ctx.save();
  ctx.translate(-427 * k, foot - 200 * k);
  ctx.scale(k, k);
  paintSky(ctx, { world, biome, x0: 0, x1: 854, top: 0, horizonY: 200 });
  ctx.restore();
  const box = landmarkBox(biome.wallTheme);
  if (box) {
    for (const [x, tall, variant] of [[-34, 62, 1], [36, 78, 0]]) {
      const scale = Math.min(tall / (box.h * LANDMARK_PX), 92 / (box.w * LANDMARK_PX));
      ctx.save();
      ctx.translate(x - (box.w * LANDMARK_PX * scale) / 2, foot + 3 - box.h * LANDMARK_PX * scale);
      ctx.scale(scale, scale);
      paintLandmark(ctx, biome.wallTheme, variant);
      ctx.restore();
    }
  }
  // The ground, and the road that comes toward the eye.
  const land = ctx.createLinearGradient(0, foot, 0, PANE);
  land.addColorStop(0, css(biome.hillColor));
  land.addColorStop(1, css(biome.ground));
  ctx.fillStyle = land;
  ctx.fillRect(-PANE, foot, 2 * PANE, PANE);
  ctx.fillStyle = css(biome.path, 0.92);
  ctx.beginPath();
  ctx.moveTo(-2, foot);
  ctx.bezierCurveTo(16, foot + 12, -26, foot + 22, -20, PANE);
  ctx.lineTo(24, PANE);
  ctx.bezierCurveTo(8, foot + 24, 24, foot + 12, 2, foot);
  ctx.fill();
  // Its rim takes the light of the feathers of this world.
  const own = ctx.createRadialGradient(0, 0, 0.36 * ROUND, 0, 0, 0.86 * ROUND);
  const light = blend(deepen(WORLD_COLOR[world]), 0xffffff, 0.35);
  for (const [t, a] of [[0, 0], [0.4, 0.22], [0.75, 0.68], [1, 0.9]]) own.addColorStop(t, css(light, a));
  ctx.fillStyle = own;
  ctx.fillRect(-ROUND, -ROUND, 2 * ROUND, 2 * ROUND);
  ctx.restore();
  // Toward the rim the picture fades into the feathers under it, and what is left of it
  // there is points, as a net would hold it.
  ctx.save();
  ctx.beginPath();
  ctx.rect(-CELL / 2, -CELL / 2, CELL, CELL);
  ctx.clip();
  ctx.globalCompositeOperation = 'destination-in';
  const soft = ctx.createRadialGradient(0, 0, 0, 0, 0, ROUND);
  for (let k = 0; k <= 10; k++) {
    const t = k / 10;
    const out = Math.max(0, (t - SOFT) / (1 - SOFT));
    soft.addColorStop(t, white(0.5 + 0.5 * Math.cos(Math.PI * out)));
  }
  ctx.fillStyle = soft;
  ctx.fillRect(-CELL / 2, -CELL / 2, CELL, CELL);
  ctx.restore();
  for (const [reach, n, size, alpha] of [[70, 42, 1.3, 0.35], [62, 38, 1.5, 0.55], [54, 34, 1.3, 0.55], [46, 30, 0.9, 0.5]]) {
    ctx.fillStyle = white(alpha);
    for (const p of ring(n, reach % 4 ? 0.5 : 0, () => reach)) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, size, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
}

// --- The figure -------------------------------------------------------------------

interface Node {
  world: number;
  pane: Phaser.GameObjects.Image;
  // The net around the window, which turns slowly.
  wreath: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image;
  // Its crystals in the wing and in the tail, and the light in them.
  stone: Phaser.GameObjects.Image[];
  light: Phaser.GameObjects.Image[];
  threads: Phaser.GameObjects.Image;
  lit: boolean;
}

// Light is added to what lies under it, so it is given a stronger colour than the one
// that it should show.
const deepen = (color: number) => {
  const { h, s, v } = Phaser.Display.Color.IntegerToColor(color) as unknown as { h: number; s: number; v: number };
  return (Phaser.Display.Color.HSVToRGB(h, Math.min(1, 1.5 * s + 0.08), v) as Phaser.Types.Display.ColorObject).color;
};

const RESTING = 0x8f88d8;
const STONE = 0xaaa2f4;
const REST_THREADS = 0.8;
// The network: the dark edge of its lines, and its colour while its world is closed.
const NET_EDGE = 0x3a1f9a;
const NET_REST = 0xc9b8ff;
const HEART_GLOW = [0.2, 0.12];
// How far a wing is lowered before she opens them.
const FOLD = 38 * RAD;
const FLAMES = 5;
const PULSES = 26;
// Where on its way a pulse passes the nodes, as parts of the whole.
const PULSE_LEGS = [0.17, 0.34, 0.78, 1];
const STREAMS = 9;

export class Mind {
  readonly root: Phaser.GameObjects.Container;
  readonly extent: { headRise: number; footDrop: number };
  private readonly nodes: Node[] = [];
  private readonly figure: Phaser.GameObjects.Container;
  private readonly heart: Phaser.GameObjects.Image[];
  private lit = 0;
  private sway = 0;
  // The size of the windows on the worlds, in pixels of the picture.
  private readonly pane = 74;
  // How far the wings are lowered now, from 0 to 1.
  private readonly pose = { fold: 0 };
  private opening: Phaser.Tweens.Tween | null = null;
  private readonly feathers: Grain[][] = [];

  // `scale` is the size of a pixel of the picture in the arena. By `day` the sky stays as
  // bright as it is, all her worlds are open, and her tail does not lie over the field.
  constructor(private readonly scene: Phaser.Scene, x: number, y: number, scale: number, day = false) {
    const pane = this.pane;
    ensureFxTextures(scene);
    while (!paintMind(scene.textures));
    this.extent = { headRise: 130 * scale, footDrop: 130 * scale };
    this.root = scene.add.container(x, y);
    this.figure = scene.add.container(0, 0).setScale(scale);
    this.root.add(this.figure);
    const glow = (gx: number, gy: number, w: number, h: number, tint: number, alpha: number) => scene.add.image(gx, gy, FX_TEX.glow).setDisplaySize(w, h).setTint(tint).setAlpha(alpha);
    // The sky goes deep blue around her, so that every light can be seen.
    if (!day) this.figure.add(scene.add.image(0, 0, DUSK).setScale(4));

    // Light that rises through her, as around any crystal in the ultraquantum state.
    const streams = Array.from({ length: STREAMS }, (_, i) => {
      const at = (i / (STREAMS - 1)) * 2 - 1;
      return { at, phase: i * 0.37, image: glow(at * 330, 0, 46, 340, i % 3 === 0 ? 0xf3c8ff : i % 3 === 1 ? 0xa9d8ff : 0xcbb6ff, 0).setBlendMode(ADD) };
    });
    this.figure.add(streams.map((s) => s.image));

    const image = (key: string, box: Box, texels: number) => scene.add.image(0, 0, key).setOrigin(-box.x / box.w, -box.y / box.h).setScale(1 / texels);
    const wings = [-1, 1].map((side) => {
      // A wing turns a little around its shoulder.
      const holder = scene.add.container(side * SHOULDER.x, SHOULDER.y);
      const inner = scene.add.container(-side * SHOULDER.x, -SHOULDER.y);
      holder.add(inner);
      return { side, holder, inner };
    });
    const tail = scene.add.container(0, 0);
    const front = scene.add.container(0, 0);
    const torso = scene.add.container(0, 0, [image(BODY, BODY_BOX, TEXELS)]);
    this.figure.add([tail, ...wings.map((w) => w.holder), torso]);

    // From the tips inward, so that each part lies over the one further out.
    for (const world of [1, 10, 2, 9, 3, 8, 4, 7, 5, 6]) {
      const { inner } = wings[world <= 5 ? 0 : 1];
      const at = paneOf(world);
      const lay = (key: string) => {
        const box = boxes.get(key)!;
        return [image(key, box, TEXELS).setTint(STONE), image(`${key}-lit`, box, TEXELS).setAlpha(0)];
      };
      const [wing, wingLight] = lay(wingKey(world));
      const [plume, plumeLight] = lay(plumeKey(world));
      const threads = image(threadKey(world), boxes.get(threadKey(world))!, 1.5 * LIGHT_TEXELS).setTint(NET_REST).setAlpha(REST_THREADS);
      tail.add([plume, plumeLight]);
      const halo = glow(at.x, at.y, 2.6 * pane, 2.6 * pane, VIOLET, 0.35).setBlendMode(ADD);
      const picture = scene.add.image(at.x, at.y, WORLDS, world).setScale(pane / (2 * PANE)).setTint(RESTING);
      const wreath = scene.add.image(at.x, at.y, WREATH).setScale(pane / (2 * PANE)).setTint(NET_REST).setAlpha(REST_THREADS);
      inner.add([wing, wingLight, threads]);
      front.add([halo, wreath, picture]);
      this.nodes.push({ world, pane: picture, wreath, glow: halo, stone: [wing, plume], light: [wingLight, plumeLight], threads, lit: false });
    }
    this.nodes.sort((a, b) => a.world - b.world);
    tail.add(image(TAIL_NET, TAIL_BOX, 1.5 * LIGHT_TEXELS).setTint(NET_REST).setAlpha(0.85));
    // The threads lie over all the feathers, and over them the windows, which stay
    // upright and round in a wing that turns.
    for (const n of this.nodes) n.threads.parentContainer.bringToTop(n.threads);
    for (const part of ['pane', 'wreath'] as const) this.nodes.forEach((n) => front.bringToTop(n[part]));
    this.figure.add(front);
    this.heart = [glow(HEART.x, HEART.y, 74, 96, 0xffffff, HEART_GLOW[0]), glow(HEAD.x, HEAD.y, 44, 62, 0xffffff, HEART_GLOW[1])].map((i) => i.setBlendMode(ADD));
    this.figure.add(this.heart);

    // The energy in her body rises, breath after breath, and leaves above her head.
    const flames = Array.from({ length: FLAMES }, (_, i) => ({ phase: i / FLAMES, image: glow(0, 0, 60, 90, 0xffffff, 0).setBlendMode(ADD) }));
    torso.add(flames.map((f) => f.image));

    // Light runs along the threads: from a world to her heart, and out again.
    const pulses = Array.from({ length: PULSES }, (_, i) => ({ world: 1 + (i % 10), node: i % 3, feather: i % LONG_FEATHERS, begun: -i * 170, ms: 2200, out: i % 3 === 0, image: glow(0, 0, 17, 17, 0xffffff, 0).setBlendMode(ADD) }));
    this.figure.add(pulses.map((p) => p.image));

    // And down the plumes to their ends.
    const sparks = TEN.map((world) => ({ way: sideOf(world) < 0 ? plumeOf(world).map(mirror) : plumeOf(world), phase: (world * 0.37) % 1, image: glow(0, 0, 20, 20, 0xffffff, 0).setBlendMode(ADD) }));
    tail.add(sparks.map((p) => p.image));

    const mask = tintMask(scene);
    const start = scene.time.now;
    const tick = () => {
      const now = scene.time.now - start;
      const breath = Math.sin(now / 1500);
      torso.setY(1.6 * breath);
      tail.setY(1.6 * breath).setRotation(0.008 * Math.sin(now / 2100));
      this.sway = 0.02 * Math.sin(now / 1500 - 0.6);
      for (const { side, holder } of wings) holder.setRotation(side * this.turn()).setY(SHOULDER.y + 1.6 * breath);
      for (const n of this.nodes) {
        const at = this.inWing(paneOf(n.world), sideOf(n.world));
        n.pane.setPosition(at.x, at.y + 1.6 * breath);
        n.glow.copyPosition(n.pane);
        n.wreath.copyPosition(n.pane).setScale(n.pane.scale).rotation = ((n.world % 2 ? 1 : -1) * 2 * Math.PI * now) / WREATH_MS + n.world;
      }
      for (const s of streams) {
        const t = (now / 3600 + s.phase) % 1;
        s.image.setY(210 - 420 * t).setAlpha(0.5 * Math.sin(Math.PI * t));
      }
      for (const f of flames) {
        const t = (now / 2600 + f.phase) % 1;
        const wide = 1 - 0.75 * t;
        f.image
          .setPosition(-13 * t ** 3 + 6 * wide * Math.sin(now / 420 + 9 * f.phase), 66 - 176 * t)
          .setDisplaySize(24 + 74 * wide * Math.sin(Math.PI * Math.min(1, t + 0.25)), 92)
          .setTint(blend(0xc07bff, 0xffc873, t) & mask)
          .setAlpha(0.26 * Math.sin(Math.PI * t));
      }
      for (const { way, phase, image: spark } of sparks) {
        const t = (now / 2900 + phase) % 1;
        const k = t * (way.length - 1);
        const i = Math.floor(k);
        const [p, q] = [way[i], way[Math.min(i + 1, way.length - 1)]];
        // It grows toward the end, and there it goes over into the burst.
        const size = 14 + 34 * t ** 4;
        spark
          .setPosition(p.x + (q.x - p.x) * (k - i), p.y + (q.y - p.y) * (k - i))
          .setDisplaySize(size, size)
          .setAlpha(Math.min(1, 5 * t, 6 * (1 - t)));
      }
      for (const p of pulses) {
        if (now > p.begun + p.ms) {
          const lit = this.nodes.filter((n) => n.lit);
          p.world = Phaser.Utils.Array.GetRandom(lit.length && Math.random() < 0.7 ? lit : this.nodes).world;
          p.node = Phaser.Math.Between(0, 2);
          p.feather = Phaser.Math.Between(0, LONG_FEATHERS - 1);
          p.out = Math.random() < 0.35;
          p.begun = now;
          p.ms = 1700 + 1100 * Math.random();
          p.image.setTint(this.nodes[p.world - 1].lit ? blend(WORLD_COLOR[p.world], 0xffffff, 0.35) : 0xe6dcff);
        }
        const t = Math.max(0, (now - p.begun) / p.ms);
        const u = p.out ? 1 - t : t;
        const side = sideOf(p.world);
        // From the tip of a feather through its world to the shoulder, and on to the heart.
        const { near, far } = netOf(p.world);
        const [a, b] = [paneOf(p.world), mirrored(SHOULDER_NODES[p.node], side)];
        const way = [far[p.feather], near[p.feather], a, b, HEART];
        const leg = PULSE_LEGS.findIndex((end, i) => u <= end || i === PULSE_LEGS.length - 1);
        const begin = leg ? PULSE_LEGS[leg - 1] : 0;
        const v = (u - begin) / (PULSE_LEGS[leg] - begin);
        const bend = leg === 2 ? (8 + 30 * p.node) * (Math.abs(a.x) / 320) * 2 * v * (1 - v) : 0;
        const at = { x: way[leg].x + (way[leg + 1].x - way[leg].x) * v, y: way[leg].y + (way[leg + 1].y - way[leg].y) * v + bend };
        const seen = leg < 3 ? this.inWing(at, side) : at;
        p.image.setPosition(seen.x, seen.y + 1.6 * breath).setAlpha(Math.min(1, 4 * Math.sin(Math.PI * Math.min(1, t))));
      }
    };
    scene.events.on('update', tick);
    this.root.once('destroy', () => scene.events.off('update', tick));
    if (day) {
      tail.setVisible(false);
      TEN.forEach((world) => this.lightWorld(world));
    }
  }

  // How far a wing is turned down around its shoulder now.
  private turn(): number {
    return FOLD * this.pose.fold - this.sway;
  }

  // Where a point of an open wing lies as it is lowered now.
  private inWing(p: Point, side: number): Point {
    const a = side * this.turn();
    const [dx, dy] = [p.x - side * SHOULDER.x, p.y - SHOULDER.y];
    return { x: side * SHOULDER.x + dx * Math.cos(a) - dy * Math.sin(a), y: SHOULDER.y + dx * Math.sin(a) + dy * Math.cos(a) };
  }

  // She comes out of light, `wait` after the crystals of the stage before have set out
  // to her. Her wings begin low and open.
  rise(ms: number, wait = 0) {
    const { tweens } = this.scene;
    const { scale } = this.figure;
    this.root.setAlpha(0);
    tweens.add({ targets: this.root, alpha: 1, duration: 0.6 * ms, delay: wait, ease: 'Sine.easeInOut' });
    tweens.add({ targets: this.figure, scale: { from: 0.8 * scale, to: scale }, duration: 1.1 * ms, delay: wait, ease: 'Sine.easeOut' });
    this.pose.fold = 1;
    this.opening = tweens.add({ targets: this.pose, fold: 0, duration: 1.2 * ms, delay: wait + 0.3 * ms, ease: 'Sine.easeInOut', onComplete: () => (this.opening = null) });
    for (const n of this.nodes) tweens.add({ targets: n.glow, alpha: { from: 1, to: 0.35 }, duration: ms, delay: 0.5 * ms + 60 * Math.abs(n.world - 5.5), ease: 'Sine.easeOut' });
  }

  // Runs `then` when her wings stand open.
  whenOpen(then: () => void) {
    if (this.opening) this.opening.once('complete', then);
    else then();
  }

  // A place in her feathers and the size of what stands there, in the arena, as her wings stand now. The crystals and the
  // nodes of the stage before fly to them.
  perch(i: number) {
    const { scale } = this.figure;
    const world = 1 + (i % 10);
    const own = (this.feathers[world] ??= feathersOf(world));
    const g = own[(7 * Math.floor(i / 10) + 3) % own.length];
    const side = sideOf(world);
    return { ...this.seen(this.inWing({ x: side * g.x, y: g.y }, side)), size: scale * g.size, rotation: side * (g.lean + this.turn()) };
  }
  middle(): Point {
    return this.seen(HEART);
  }
  private seen(p: Point): Point {
    return { x: this.root.x + p.x * this.figure.scale, y: this.root.y + p.y * this.figure.scale };
  }

  // A world opens: its picture becomes clear, and its feathers, its plume and its share
  // of the network take its colour.
  lightWorld(world: number) {
    this.lit += 1;
    this.open(this.nodes[world - 1]);
    this.beat();
  }

  private open(n: Node) {
    const { world } = n;
    n.lit = true;
    const { tweens } = this.scene;
    tweens.killTweensOf([n.pane, n.glow, n.threads, ...n.light]);
    n.pane.setTint(0xffffff);
    n.threads.setTint(blend(WORLD_COLOR[world], 0xffffff, 0.8));
    n.wreath.setTint(blend(WORLD_COLOR[world], 0xffffff, 0.6));
    n.glow.setTint(deepen(WORLD_COLOR[world]));
    const size = this.pane / (2 * PANE);
    tweens.add({ targets: n.pane, scale: { from: 1.6 * size, to: 1.1 * size }, duration: 900, ease: 'Back.easeOut' });
    tweens.add({ targets: n.glow, alpha: { from: 1, to: 0.7 }, duration: 1100, ease: 'Sine.easeOut' });
    // What is covered is not drawn.
    tweens.add({ targets: n.light, alpha: 1, duration: 420, ease: 'Sine.easeOut', onComplete: () => n.stone.forEach((part) => part.setVisible(!n.lit)) });
    tweens.add({ targets: n.threads, alpha: { from: REST_THREADS, to: 1 }, duration: 1600, ease: 'Sine.easeOut' });
  }

  private beat() {
    for (const [i, part] of this.heart.entries()) this.scene.tweens.add({ targets: part, alpha: { from: 1, to: HEART_GLOW[i] + 0.045 * this.lit }, duration: 900, ease: 'Sine.easeOut' });
  }

  // Every world shines at once, for the moment of the win.
  shineAll(ms: number) {
    const { tweens } = this.scene;
    for (const n of this.nodes) tweens.add({ targets: [n.threads, n.glow], alpha: 1, duration: ms, delay: (n.world - 1) * 90, ease: 'Sine.easeInOut' });
    tweens.add({ targets: this.heart, scale: '*=2.4', duration: 2 * ms, ease: 'Sine.easeInOut' });
  }

  // All of them close again, from the last one back to the first.
  darken() {
    this.lit = 0;
    this.close(this.nodes.filter((n) => n.lit), (n) => (10 - n.world) * 60);
    this.beat();
  }

  private close(nodes: Node[], after: (n: Node) => number) {
    const { time, tweens } = this.scene;
    for (const n of nodes) {
      n.lit = false;
      time.delayedCall(after(n), () => {
        tweens.killTweensOf([n.pane, n.glow, n.threads, ...n.light]);
        n.pane.setTint(RESTING);
        n.stone.forEach((part) => part.setVisible(true));
        n.glow.setTint(VIOLET);
        [n.threads, n.wreath].forEach((part) => part.setTint(NET_REST));
        tweens.add({ targets: n.threads, alpha: REST_THREADS, duration: 700 });
        tweens.add({ targets: n.light, alpha: 0, duration: 700 });
        tweens.add({ targets: n.glow, alpha: 0.35, duration: 700 });
        tweens.add({ targets: n.pane, scale: this.pane / (2 * PANE), duration: 700 });
      });
    }
  }
}
