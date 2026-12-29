import type { Biome } from './biomes';
import { blend, hashSeed, seededRandom, shade } from './colors';

// The sky of every world, painted with a canvas's own soft
// tools (gradients along a radius, clipping one paint into another) once, when a
// scene opens. The overworld and the battle arena paint the same picture at
// their own skyline.

type Ctx = CanvasRenderingContext2D;

export interface SkyFrame {
  world: number;
  biome: Biome;
  x0: number;
  x1: number;
  horizonY: number;
  // Where the sun stands across the frame, for a frame whose own plates would
  // cover it.
  sunX?: number;
}

const css = (c: number, a = 1) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;

// ---------------------------------------------------------------------------
// The sky
// ---------------------------------------------------------------------------

interface SkyLook {
  // Colours down the sky, from the top to the skyline, as [place, colour].
  ramp: [number, number][];
  sun?: { x: number; y: number; r: number; core: number; glow: number; reach: number; strength: number };
  // A light lying along the skyline.
  glow?: { x: number; w: number; h: number; color: number; strength: number };
  clouds?: { x: number; y: number; w: number; h: number; a?: number }[];
  cloudLit?: number;
  cloudShade?: number;
  // Long flat banks instead of heaps.
  deck?: { color: number; lit: number; count: number; strength: number; from: number; to: number };
}

// `x` in a frame's width from the left, `y` in a sky's height from the top.
const LOOKS: Record<number, SkyLook> = {
  1: {
    ramp: [[0, 0x3f9be6], [0.45, 0x86c9f7], [0.8, 0xcfeaf6], [1, 0xfbf0d2]],
    sun: { x: 0.79, y: 0.5, r: 15, core: 0xfffbe6, glow: 0xffe9a8, reach: 210, strength: 0.75 },
    clouds: [
      { x: 0.3, y: 0.62, w: 250, h: 50, a: 0.92 },
      { x: 0.56, y: 0.4, w: 170, h: 44 },
      { x: 0.92, y: 0.72, w: 210, h: 40, a: 0.85 },
      { x: 0.06, y: 0.74, w: 190, h: 40, a: 0.8 },
    ],
    cloudLit: 0xffffff,
    cloudShade: 0x9fc4e4,
  },
  2: {
    ramp: [[0, 0x1f78cc], [0.5, 0x62b0e8], [0.82, 0xc3deea], [1, 0xf4e2bd]],
    sun: { x: 0.66, y: 0.3, r: 14, core: 0xffffff, glow: 0xfff3cf, reach: 190, strength: 0.85 },
  },
  3: {
    ramp: [[0, 0x2f83c8], [0.5, 0x7cbfe6], [0.85, 0xcfe6ec], [1, 0xeee6cc]],
    sun: { x: 0.2, y: 0.55, r: 13, core: 0xfffaf0, glow: 0xffe3a6, reach: 190, strength: 0.6 },
  },
  4: {
    ramp: [[0, 0x0b0e26], [0.5, 0x1f2750], [0.85, 0x46528e], [1, 0x7480bc]],
    glow: { x: 0.62, w: 420, h: 60, color: 0xa9b8ff, strength: 0.4 },
    deck: { color: 0x141937, lit: 0x5a68a6, count: 15, strength: 0.8, from: -0.05, to: 0.62 },
  },
  5: {
    ramp: [[0, 0x2f3e4b], [0.5, 0x5c7280], [0.85, 0x9db2bb], [1, 0xcbd8da]],
    sun: { x: 0.68, y: 0.56, r: 10, core: 0xe9f2f4, glow: 0xdceaf0, reach: 170, strength: 0.42 },
    deck: { color: 0x465966, lit: 0xa5b8c1, count: 13, strength: 0.5, from: 0, to: 0.7 },
  },
  6: {
    ramp: [[0, 0x030712], [0.5, 0x081a24], [0.85, 0x0f3033], [1, 0x1c4a42]],
    glow: { x: 0.45, w: 520, h: 80, color: 0x3fd98a, strength: 0.28 },
  },
  7: {
    ramp: [[0, 0x4a6d96], [0.42, 0x9fb0b4], [0.75, 0xf0cf98], [1, 0xffdf9e]],
    sun: { x: 0.24, y: 0.76, r: 15, core: 0xfffbe8, glow: 0xffd68a, reach: 300, strength: 0.9 },
    deck: { color: 0xb08a78, lit: 0xffdca4, count: 7, strength: 0.4, from: 0.25, to: 0.8 },
  },
  8: {
    ramp: [[0, 0x1d2550], [0.42, 0x504f86], [0.74, 0xb0789a], [1, 0xf5a78c]],
    glow: { x: 0.62, w: 520, h: 84, color: 0xffb27e, strength: 0.7 },
    deck: { color: 0x4d4678, lit: 0xf59aa0, count: 11, strength: 0.6, from: 0.2, to: 0.86 },
  },
  9: {
    ramp: [[0, 0x0d0405], [0.5, 0x2c0d0c], [0.85, 0x6a2214], [1, 0xc0501f]],
    glow: { x: 0.55, w: 480, h: 70, color: 0xff8a3a, strength: 0.42 },
    deck: { color: 0x170809, lit: 0x7a2a16, count: 12, strength: 0.7, from: 0.05, to: 0.75 },
  },
  10: {
    ramp: [[0, 0x120a20], [0.5, 0x2d1b46], [0.85, 0x573a7e], [1, 0x8a68b8]],
    glow: { x: 0.5, w: 460, h: 60, color: 0xcbb2ff, strength: 0.3 },
  },
};

export interface SkyPaint extends SkyFrame {
  top: number;
  // The sky without its sun, for the one that comes up over the horizon under
  // a sun of this world.
  sunless?: boolean;
}

const FRAME_W = 854;

// The colour in which the painting ends far above the frame.
export const skyEnd = (world: number) => shade((LOOKS[world] ?? LOOKS[1]).ramp[0][1], -12);

export function paintSky(ctx: Ctx, o: SkyPaint) {
  const { world, x0, x1, top, horizonY } = o;
  const look = LOOKS[world] ?? LOOKS[1];
  const w = x1 - x0;
  const at = (x: number, y: number) => ({ x: x * FRAME_W, y: y * horizonY });

  // The ramp belongs to the stretch from the frame's own top; above that, for a
  // camera that pulls back, its first colour goes on and darkens.
  const ramp = ctx.createLinearGradient(0, 0, 0, horizonY);
  for (const [t, c] of look.ramp) ramp.addColorStop(t, css(c));
  if (top < 0) {
    const above = ctx.createLinearGradient(0, top, 0, 0);
    above.addColorStop(0, css(skyEnd(world)));
    above.addColorStop(1, css(look.ramp[0][1]));
    ctx.fillStyle = above;
    ctx.fillRect(x0, top, w, 1 - top);
  }
  ctx.fillStyle = ramp;
  ctx.fillRect(x0, 0, w, horizonY + 14);

  if (look.sun && !o.sunless) {
    const s = look.sun;
    const p = at(o.sunX ?? s.x, s.y);
    radial(ctx, p.x, p.y, s.reach, s.glow, s.strength);
    radial(ctx, p.x, p.y, s.reach * 0.34, s.core, s.strength);
    ctx.fillStyle = css(s.core);
    ctx.beginPath();
    ctx.arc(p.x, p.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  if (look.glow) {
    const l = look.glow;
    ctx.save();
    ctx.translate(l.x * FRAME_W, horizonY);
    ctx.scale(l.w / 100, l.h / 100);
    radial(ctx, 0, 0, 100, l.color, l.strength);
    ctx.restore();
  }
  const rand = seededRandom(hashSeed(`sky-${world}`));
  if (world === 6) paintAurora(ctx, x0, x1, horizonY, rand);
  if (look.deck) paintDeck(ctx, look.deck, x0, x1, horizonY, rand);
  look.clouds?.forEach((c, i) => {
    const p = at(c.x, c.y);
    paintCumulus(ctx, p.x, p.y, c.w, c.h, seededRandom(hashSeed(`cloud-${world}-${i}`)), look.cloudLit!, look.cloudShade!, c.a ?? 1, look.sun ? (o.sunX ?? look.sun.x) * FRAME_W : p.x);
  });
}

function radial(ctx: Ctx, x: number, y: number, r: number, color: number, strength: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, css(color, strength));
  g.addColorStop(0.35, css(color, strength * 0.42));
  g.addColorStop(0.7, css(color, strength * 0.1));
  g.addColorStop(1, css(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

// A sheet to paint one thing on before it is laid over the picture.
function sheet(ctx: Ctx, w: number, h: number): { c: HTMLCanvasElement; s: Ctx } {
  const k = ctx.getTransform().a;
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * k);
  c.height = Math.ceil(h * k);
  const s = c.getContext('2d')!;
  s.scale(k, k);
  return { c, s };
}

// A fair-weather heap: a pile of balls on a flat base, each one lit on the
// sun's side, thinning out at its foot.
function paintCumulus(ctx: Ctx, cx: number, baseY: number, w: number, h: number, rand: () => number, lit: number, dark: number, alpha: number, sunX: number) {
  const pad = h * 0.5;
  const W = w + pad * 2;
  const H = h * 1.7;
  const { c, s } = sheet(ctx, W, H);
  const foot = H - 6;
  const balls: [number, number, number][] = [];
  const n = Math.round(w / (h * 0.26));
  // The pile has two heads, so no cloud is a plain arch.
  const head = 0.32 + rand() * 0.36;
  const second = head + (rand() < 0.5 ? -0.28 : 0.28);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const mound = Math.max(Math.exp(-(((t - head) / 0.2) ** 2)), 0.62 * Math.exp(-(((t - second) / 0.16) ** 2)), 0.3 * Math.sin(Math.PI * t) ** 0.6);
    const tall = h * mound;
    for (let y = 0; y <= tall; y += h * 0.2) {
      const r = h * (0.13 + 0.13 * rand()) * (0.75 + 0.5 * mound);
      balls.push([pad + t * w + (rand() - 0.5) * h * 0.24, foot - r * 0.55 - y * 0.92, r]);
    }
  }
  const body = s.createLinearGradient(0, foot - h * 1.2, 0, foot);
  body.addColorStop(0, css(blend(lit, dark, 0.25)));
  body.addColorStop(1, css(dark));
  s.fillStyle = body;
  for (const [x, y, r] of balls) {
    s.beginPath();
    s.arc(x, y, r, 0, Math.PI * 2);
    s.fill();
  }
  s.globalCompositeOperation = 'source-atop';
  const side = Math.sign(sunX - cx) || 1;
  balls.sort((a, b) => b[1] - a[1]);
  for (const [x, y, r] of balls) {
    const g = s.createRadialGradient(x + side * r * 0.35, y - r * 0.45, r * 0.1, x, y, r * 1.02);
    const high = Math.min(1, Math.max(0, (foot - y) / (h * 0.8)));
    g.addColorStop(0, css(lit, 0.35 + 0.6 * high));
    g.addColorStop(0.6, css(lit, 0.2 + 0.35 * high));
    g.addColorStop(1, css(lit, 0));
    s.fillStyle = g;
    s.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // The foot lies flat and runs out into the air.
  s.globalCompositeOperation = 'destination-out';
  const out = s.createLinearGradient(0, foot - h * 0.42, 0, foot);
  out.addColorStop(0, 'rgba(0,0,0,0)');
  out.addColorStop(1, 'rgba(0,0,0,1)');
  s.fillStyle = out;
  s.fillRect(0, foot - h * 0.42, W, H);
  ctx.globalAlpha = alpha;
  ctx.drawImage(c, cx - W / 2, baseY - foot, W, H);
  ctx.globalAlpha = 1;
}

// A ceiling of long banks, darker and wider overhead and thinner toward the
// skyline, each with a lit lower edge.
function paintDeck(ctx: Ctx, d: NonNullable<SkyLook['deck']>, x0: number, x1: number, horizonY: number, rand: () => number) {
  for (let i = 0; i < d.count; i++) {
    const t = i / (d.count - 1);
    const y = horizonY * (d.from + (d.to - d.from) * Math.pow(t, 0.8));
    const h = 34 * (1 - t) + 7;
    const w = 520 * (1 - t * 0.55) * (0.7 + 0.6 * rand());
    const x = x0 + (x1 - x0) * rand();
    const puffs = 9;
    for (const [color, dy, a] of [[d.lit, h * 0.22, 0.3], [d.color, 0, 0.55]] as const) {
      for (let k = 0; k < puffs; k++) {
        const u = (k + 0.5) / puffs - 0.5;
        const r = seededRandom(hashSeed(`${i}-${k}`))();
        ctx.save();
        ctx.translate(x + u * w, y + dy + (r - 0.5) * h * 0.5);
        ctx.scale((w / puffs) * 1.35 * 0.01, h * (0.55 + 0.6 * r) * (1 - Math.abs(u)) * 0.01);
        radial(ctx, 0, 0, 100, color, a * d.strength);
        ctx.restore();
      }
    }
  }
}

// Curtains of light: a lower edge that folds along the sky, and rays standing
// up from it, bright at the foot and gone at the top.
function paintAurora(ctx: Ctx, x0: number, x1: number, horizonY: number, rand: () => number) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [y, tall, a, phase] of [[0.66, 0.42, 0.1, 0.4], [0.74, 0.56, 0.14, 2.1], [0.56, 0.4, 0.07, 4]]) {
    for (let x = x0; x < x1; x += 2) {
      const u = x / FRAME_W;
      const fold = Math.sin(u * 7 + phase) * 0.1 + Math.sin(u * 17 + phase * 2) * 0.035;
      const foot = horizonY * (y + fold);
      const ray = 0.55 + 0.45 * Math.sin(u * 60 + phase + 5 * Math.sin(u * 11)) * Math.sin(u * 23 + phase);
      const h = horizonY * tall * (0.6 + 0.4 * ray) * (0.9 + 0.2 * rand());
      const strength = a * ray * (0.45 + 0.55 * Math.sin(u * 5 + phase) ** 2);
      const g = ctx.createLinearGradient(0, foot - h, 0, foot + 5);
      g.addColorStop(0, css(0x2f9f8a, 0));
      g.addColorStop(0.55, css(0x36c98a, strength * 0.6));
      g.addColorStop(0.95, css(0x8affb4, strength * 1.5));
      g.addColorStop(1, css(0x8affb4, 0));
      ctx.fillStyle = g;
      ctx.fillRect(x, foot - h, 3.2, h + 5);
    }
  }
  ctx.restore();
}

// The colour a world's sky ends in on the skyline.
export function skyFoot(world: number): number {
  const ramp = (LOOKS[world] ?? LOOKS[1]).ramp;
  return ramp[ramp.length - 1][1];
}
