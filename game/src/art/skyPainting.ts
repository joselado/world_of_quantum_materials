import type { Biome } from './biomes';
import { blend, hashSeed, seededRandom, shade } from './colors';

// The sky and the far land of every world, painted with a canvas's own soft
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
  // Whether the picture also carries the rows nearer than the skyline's own.
  near?: boolean;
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
    above.addColorStop(0, css(shade(look.ramp[0][1], -12)));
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

// ---------------------------------------------------------------------------
// The far land
// ---------------------------------------------------------------------------

// The world's own surround going on past the ground that is drawn, in rows that
// climb onto the skyline, each one smaller and deeper in the air than the row in
// front of it. The foot of the nearest row runs out into the ground's own haze.
export function paintFarLand(ctx: Ctx, f: SkyFrame) {
  const rand = seededRandom(hashSeed(`far-${f.world}`));
  const paint = FAR_LAND[f.biome.wallTheme];
  if (!paint) return;
  paint(ctx, f, rand);
  // The low light spreading in the air in front of the far land.
  const look = LOOKS[f.world];
  const from = look?.sun ? { x: look.sun.x, w: 430, h: 74, color: look.sun.glow, strength: 0.3 * look.sun.strength + 0.12 * look.sun.y } : look?.glow;
  if (!from) return;
  ctx.save();
  ctx.translate((look?.sun ? f.sunX ?? from.x : from.x) * FRAME_W, f.horizonY + 2);
  ctx.scale(from.w / 100, (from.h * 0.7) / 100);
  radial(ctx, 0, 0, 100, from.color, from.strength * 0.8);
  ctx.restore();
}

// The air the far land stands in: the sky's own colour on the skyline, so that
// a layer of land goes into the sky behind it and not into a colour of its own.
const airOf = (f: SkyFrame) => blend(f.biome.fogTarget, skyFoot(f.world), 0.8);

// The haze lying in front of everything farther than a row, before the row is
// painted. It has no edge above or below.
function hazeRow(ctx: Ctx, base: number, h: number, air: number, f: SkyFrame) {
  const top = base - h * 1.5;
  const foot = base + h * 0.9;
  const g = ctx.createLinearGradient(0, top, 0, foot);
  for (const [t, a] of [[0, 0], [0.25, 0.08], [0.5, 0.3], [0.66, 0.42], [0.8, 0.3], [1, 0]]) g.addColorStop(t, css(air, a));
  ctx.fillStyle = g;
  ctx.fillRect(f.x0, top, f.x1 - f.x0, foot - top);
}

// A volcano on the skyline: smoke over the crater, and the lava running down
// its side.
function paintVolcano(ctx: Ctx, f: SkyFrame, x: number, h: number, half: number, air: number, rand: () => number) {
  const base = f.horizonY + 4;
  const top = base - h;
  const lip = h * 0.2;
  for (let i = 0; i < 9; i++) radial(ctx, x + i * h * 0.13 + 5 * rand(), top - i * 0.5 - 2, h * (0.14 + 0.035 * i), blend(0x1c0a0a, air, 0.25), 0.4 - 0.03 * i);
  radial(ctx, x, top, h * 0.8, 0xff8a3a, 0.75);
  const side = (dir: number) => {
    for (let i = 0; i <= 12; i++) {
      const t = dir > 0 ? i / 12 : 1 - i / 12;
      ctx.lineTo(x + dir * (lip + (half - lip) * t), top + h * Math.pow(t, 0.62) + (t > 0 && t < 1 ? 1.6 * (rand() - 0.5) : 0));
    }
  };
  ctx.fillStyle = rowFill(ctx, top, base + 8, blend(0x260c0a, air, 0.35), air, 0.75);
  ctx.beginPath();
  ctx.moveTo(x - half, base + 8);
  side(-1);
  side(1);
  ctx.lineTo(x + half, base + 8);
  ctx.fill();
  for (const [lean, w] of [[-0.5, 1.5], [0.12, 2.6], [0.62, 1.7]]) {
    const run = ctx.createLinearGradient(0, top, 0, base);
    run.addColorStop(0, css(0xffd27a));
    run.addColorStop(0.5, css(0xff7a2a, 0.95));
    run.addColorStop(1, css(0xd8431a, 0.35));
    ctx.strokeStyle = run;
    ctx.lineWidth = (w * h) / 50;
    ctx.beginPath();
    ctx.moveTo(x + lean * lip, top + 0.5);
    const seed = 6 * rand();
    for (let i = 1; i <= 14; i++) {
      const t = i / 14;
      ctx.lineTo(x + lean * (lip + (half * 0.75 - lip) * t) + 2.4 * Math.sin(t * 9 + seed) * t, top + h * Math.pow(t, 0.7));
    }
    ctx.stroke();
  }
}

type FarPainter = (ctx: Ctx, f: SkyFrame, rand: () => number) => void;

// A row's fill: its colour at the crest, the air at its foot, and nothing below.
function rowFill(ctx: Ctx, top: number, foot: number, color: number, air: number, solid = 0.62): CanvasGradient {
  const g = ctx.createLinearGradient(0, top, 0, foot);
  g.addColorStop(0, css(color));
  g.addColorStop(solid, css(blend(color, air, 0.55)));
  g.addColorStop(1, css(air, 0));
  return g;
}

const FAR_LAND: Partial<Record<Biome['wallTheme'], FarPainter>> = {
  forest(ctx, f, rand) {
    const air = airOf(f);
    // [height of the crowns, how far under the skyline the row stands, its share of air]
    for (const [h, down, drown] of [[7, 0, 0.8], [9, 4, 0.66], [12, 9, 0.5], [15, 15, 0.36]]) {
      const base = f.horizonY + down;
      hazeRow(ctx, base, h, air, f);
      const color = blend(0x2c6a3a, air, drown);
      const lit = blend(0x7fae58, air, drown);
      ctx.fillStyle = rowFill(ctx, base - h, base + h * 0.75, color, air);
      const crowns: [number, number, number][] = [];
      for (let x = f.x0 - 10; x < f.x1 + 10; x += h * (0.34 + 0.3 * rand())) {
        const swell = 0.62 + 0.24 * Math.sin(x * 0.013 + down) + 0.3 * rand();
        crowns.push([x, base - h * swell, h * (0.3 + 0.14 * rand())]);
      }
      ctx.beginPath();
      for (const [x, y, r] of crowns) {
        ctx.moveTo(x + r, y + r);
        ctx.arc(x, y + r, r, 0, Math.PI * 2);
        ctx.rect(x - r, y + r, r * 2, base + h * 0.75 - y - r);
      }
      ctx.fill();
      ctx.fillStyle = css(lit, 0.55);
      for (const [x, y, r] of crowns) {
        ctx.beginPath();
        ctx.ellipse(x + r * 0.28, y + r * 0.55, r * 0.55, r * 0.34, 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  },
  columns(ctx, f) {
    const air = airOf(f);
    for (const [h, down, drown, step] of [[15, 0, 0.78, 12], [22, 4, 0.62, 18], [31, 10, 0.46, 27]]) {
      const base = f.horizonY + down;
      hazeRow(ctx, base, h, air, f);
      const wide = h * 0.15;
      const lit = blend(0xd9c19a, air, drown);
      const dark = blend(0x7d6048, air, drown);
      const start = Math.floor(f.x0 / step) * step;
      for (let x = start; x < f.x1 + step; x += step) {
        for (const [c, a, b] of [[lit, 0, 0.55], [dark, 0.55, 1]]) {
          ctx.fillStyle = rowFill(ctx, base - h, base + 5, c, air, 0.75);
          ctx.fillRect(x + wide * a, base - h, wide * (b - a), h + 5);
        }
        ctx.fillStyle = css(blend(0xf0dfc0, air, drown));
        ctx.fillRect(x - wide * 0.25, base - h, wide * 1.5, h * 0.075);
      }
    }
  },
  deadFloor(ctx, f, rand) {
    const air = airOf(f);
    for (const [h, down, drown] of [[6, 1, 0.78], [9, 5, 0.62], [12, 11, 0.46]]) {
      const base = f.horizonY + down;
      hazeRow(ctx, base, h, air, f);
      let x = f.x0 - 40;
      while (x < f.x1) {
        const w = h * (3 + 6 * rand());
        const top = base - h * (0.25 + 0.75 * rand());
        const slope = h * 0.5;
        const tint = rand() < 0.5 ? 0x5d7a78 : 0x8a7a5a;
        ctx.fillStyle = rowFill(ctx, top, base + h * 0.7, blend(tint, air, drown), air);
        ctx.beginPath();
        ctx.moveTo(x - slope, base + h * 0.7);
        ctx.lineTo(x, top);
        ctx.lineTo(x + w, top + h * 0.06);
        ctx.lineTo(x + w + slope, base + h * 0.7);
        ctx.fill();
        ctx.fillStyle = css(blend(0xf0ead6, air, drown), 0.55);
        ctx.fillRect(x, top, w, Math.max(0.8, h * 0.07));
        x += w * (0.55 + 0.6 * rand());
      }
    }
  },
  charged(ctx, f, rand) {
    // Low heath, one rise behind the other, with sheets of rain water between
    // them that hold the light of the horizon.
    const air = airOf(f);
    for (const [h, down, drown] of [[13, 0, 0.7], [10, 5, 0.52], [9, 12, 0.34]]) {
      const base = f.horizonY + down;
      hazeRow(ctx, base, h, air, f);
      const [p, q] = [6 * rand(), 6 * rand()];
      ctx.fillStyle = rowFill(ctx, base - h, base + h * 0.9, blend(0x1a2342, air, drown), air);
      ctx.beginPath();
      ctx.moveTo(f.x0, base + h);
      for (let x = f.x0; x <= f.x1 + 6; x += 6) ctx.lineTo(x, base - h * (0.4 + 0.3 * Math.sin(x * 0.011 + p) + 0.2 * Math.sin(x * 0.031 + q) + 0.05 * Math.sin(x * 0.17)));
      ctx.lineTo(f.x1 + 6, base + h);
      ctx.fill();
      for (let x = f.x0 + 90 * rand(); x < f.x1; x += 90 + 190 * rand()) {
        const w = (3 + down) * (3 + 4 * rand());
        const y = base + h * 0.35 + 2 * rand();
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(1, 0.09);
        radial(ctx, 0, 0, w, blend(0xc2ccff, air, drown * 0.6), 0.85);
        ctx.restore();
      }
    }
    // Rain hanging under the cloud, far off.
    for (let i = 0; i < 5; i++) {
      const x = f.x0 + ((i + rand()) / 5) * (f.x1 - f.x0);
      const w = 50 + 70 * rand();
      ctx.save();
      ctx.translate(x, f.horizonY - 22);
      ctx.transform(1, 0, -0.25, 1, 0, 0);
      ctx.scale(w / 100, 0.42);
      radial(ctx, 0, 0, 100, 0x3b4680, 0.4);
      ctx.restore();
    }
  },
  ice(ctx, f, rand) {
    const air = airOf(f);
    for (const [h, down, drown] of [[30, 0, 0.74], [17, 5, 0.56], [12, 12, 0.4]]) {
      const base = f.horizonY + down;
      hazeRow(ctx, base, h, air, f);
      let x = f.x0 - 30;
      while (x < f.x1 + 10) {
        const w = h * (0.7 + 1.1 * rand());
        const top = base - h * (0.35 + 0.65 * rand());
        const px = x + w * (0.3 + 0.4 * rand());
        const foot = base + h * 0.55;
        // Two faces, the one toward the light paler.
        ctx.fillStyle = rowFill(ctx, top, foot, blend(0x5f8496, air, drown), air);
        ctx.beginPath();
        ctx.moveTo(x - w * 0.3, foot);
        ctx.lineTo(px, top);
        ctx.lineTo(px + w * 0.12, foot);
        ctx.fill();
        ctx.fillStyle = rowFill(ctx, top, foot, blend(0xe4f4fa, air, drown), air);
        ctx.beginPath();
        ctx.moveTo(px, top);
        ctx.lineTo(x + w * 1.3, foot);
        ctx.lineTo(px + w * 0.12, foot);
        ctx.fill();
        x += w * (0.7 + 0.4 * rand());
      }
    }
  },
  coast(ctx, f, rand) {
    const air = airOf(f);
    const shore = FRAME_W * 0.56;
    // The rock, stepping down to the water.
    for (const [h, down, drown] of [[9, 1, 0.68], [12, 6, 0.5], [15, 13, 0.34]]) {
      const base = f.horizonY + down;
      hazeRow(ctx, base, h, air, f);
      const w = h * 0.8;
      let i = 0;
      for (let x = Math.floor(f.x0 / w) * w; x < shore - down * 4; x += w, i++) {
        const fall = Math.min(1, (shore - down * 4 - x) / 190);
        const top = base - h * (i % 2 ? 0.95 : 0.66) * (0.25 + 0.75 * fall) - rand() * 2;
        ctx.fillStyle = rowFill(ctx, top, base + h * 0.6, blend(i % 2 ? 0x2a343a : 0x46535a, air, drown), air);
        ctx.fillRect(x, top, w + 0.6, base + h * 0.6 - top);
        ctx.fillStyle = css(0x62e8a2, 0.5 * (1 - drown));
        ctx.fillRect(x, top, w + 0.6, 1);
      }
    }
    // The sea, with the aurora lying on it.
    const sea = ctx.createLinearGradient(shore - 60, 0, shore + 40, 0);
    sea.addColorStop(0, css(0x0e3263, 0));
    sea.addColorStop(1, css(0x0e3263, 0.6));
    ctx.fillStyle = sea;
    ctx.fillRect(shore - 60, f.horizonY, f.x1 - shore + 60, 12);
    for (let i = 0; i < 90; i++) {
      const y = f.horizonY + 1 + 24 * Math.pow(rand(), 1.6);
      const x = shore - 20 + (f.x1 - shore + 20) * rand();
      const len = (2 + 14 * rand()) * (0.4 + (y - f.horizonY) / 18);
      ctx.fillStyle = css([0x7ff0b4, 0x6d9ff0, 0xa8dcf6][Math.floor(rand() * 2.4)], 0.12 + 0.25 * rand());
      ctx.fillRect(x, y, len, 0.8);
    }
  },
  canyon(ctx, f, rand) {
    // Buttes on the skyline, and in front of them the pillars going on: each
    // one a cap of hard stone over shoulders that step out to its foot.
    const air = airOf(f);
    const rows = [[20, 0, 0.84, 130], [14, 3, 0.7, 40], [19, 8, 0.52, 44], [25, 15, 0.36, 56]];
    if (f.near) rows.push([44, 34, 0.14, 92], [56, 54, 0.02, 150]);
    for (const [h, down, drown, step] of rows) {
      const base = f.horizonY + down;
      hazeRow(ctx, base, h, air, f);
      const foot = base + h * 0.8;
      for (let x = f.x0 - step; x < f.x1 + step; x += step * (0.45 + 1.1 * rand())) {
        const w = step * (0.16 + 0.5 * rand() ** 1.6);
        const top = base - h * (0.25 + 0.75 * rand());
        const tall = foot - top;
        // Half-widths down the side, left and right apart from each other.
        const edge = [0, 0.16, 0.2, 0.44, 0.5, 0.78, 1].map((t, i) => {
          const out = [0.46, 0.5, 0.56, 0.6, 0.72, 0.8, 1.1][i];
          return [top + tall * t, out + 0.07 * (rand() - 0.5), out + 0.07 * (rand() - 0.5)];
        });
        const split = 0.02 + 0.22 * rand();
        const side = (from: number, k: 1 | 2, s: number, c: number) => {
          ctx.fillStyle = rowFill(ctx, top, foot, blend(c, air, drown), air, 0.7);
          ctx.beginPath();
          ctx.moveTo(x + from * w, top);
          for (const e of edge) ctx.lineTo(x + s * e[k] * w, e[0]);
          ctx.lineTo(x + from * w * 1.3, foot);
          ctx.fill();
        };
        side(split + 0.01, 1, -1, 0xeab878);
        side(split, 2, 1, 0x80503f);
        // The strata, over both sides.
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x - edge[0][1] * w, top);
        for (const e of edge) ctx.lineTo(x + e[2] * w, e[0]);
        for (const e of [...edge].reverse()) ctx.lineTo(x - e[1] * w, e[0]);
        ctx.clip();
        for (const [t, a, th] of [[0.12, 0.35, 0.05], [0.24, 0.45, 0.03], [0.4, 0.4, 0.07], [0.58, 0.25, 0.04]]) {
          ctx.fillStyle = css(blend(0x8a3f2c, air, drown), a * (0.6 + 0.5 * rand()));
          ctx.fillRect(x - w * 1.2, top + tall * (t + 0.03 * (rand() - 0.5)), w * 2.4, tall * th);
        }
        ctx.fillStyle = css(blend(0xffe9bc, air, drown), 0.9);
        ctx.fillRect(x - w, top, w * 2, Math.max(0.8, h * 0.045));
        ctx.restore();
      }
    }
  },
  lakes(ctx, f, rand) {
    // Low hills over the far shore, then lines of spruce on spits of land, each
    // with its mirror image in the water in front of it.
    const air = airOf(f);
    for (const [h, drown] of [[20, 0.62], [13, 0.42]]) {
      const color = blend(0x3a3d68, air, drown);
      ctx.fillStyle = rowFill(ctx, f.horizonY - h, f.horizonY + 8, color, air, 0.8);
      ctx.beginPath();
      ctx.moveTo(f.x0, f.horizonY + 8);
      for (let x = f.x0; x <= f.x1; x += 8) ctx.lineTo(x, f.horizonY - h * (0.45 + 0.3 * Math.sin(x * 0.011 + h) + 0.2 * Math.sin(x * 0.027 + h * 2)));
      ctx.lineTo(f.x1, f.horizonY + 8);
      ctx.fill();
    }
    for (const [h, down, drown, spits] of [[7, 1, 0.62, 7], [11, 5, 0.42, 5], [17, 12, 0.24, 4]]) {
      const base = f.horizonY + down;
      hazeRow(ctx, base, h, air, f);
      const color = blend(0x1a2130, air, drown);
      const sheen = ctx.createLinearGradient(f.x0, 0, f.x1, 0);
      sheen.addColorStop(0, css(0xffb6a0, 0));
      sheen.addColorStop(0.6, css(0xffc6a4, 0.12 + 0.012 * down));
      sheen.addColorStop(1, css(0xffb6a0, 0.02));
      ctx.fillStyle = sheen;
      ctx.fillRect(f.x0, base + 1.5, f.x1 - f.x0, 1.1);
      for (let k = 0; k < spits; k++) {
        const cx = f.x0 + ((k + 0.2 + 0.6 * rand()) / spits) * (f.x1 - f.x0);
        const w = 40 + 240 * rand() ** 1.5;
        ctx.fillStyle = css(color);
        ctx.beginPath();
        ctx.ellipse(cx, base, w * 0.6, 1.8 + h * 0.05, 0, 0, Math.PI * 2);
        ctx.fill();
        for (let x = cx - w / 2; x < cx + w / 2; x += h * (0.16 + 0.3 * rand())) {
          const tall = h * (0.4 + 0.6 * rand()) * (0.5 + 0.5 * Math.cos(((x - cx) / w) * Math.PI));
          const half = tall * 0.17;
          ctx.fillStyle = css(color);
          ctx.beginPath();
          ctx.moveTo(x, base - tall);
          for (const [t, r] of [[0.35, 0.55], [0.33, 0.3], [0.66, 0.8], [0.64, 0.5], [1, 1]]) ctx.lineTo(x + half * r, base - tall * (1 - t));
          for (const [t, r] of [[1, 1], [0.64, 0.5], [0.66, 0.8], [0.33, 0.3], [0.35, 0.55]]) ctx.lineTo(x - half * r, base - tall * (1 - t));
          ctx.fill();
          const image = ctx.createLinearGradient(0, base, 0, base + tall * 0.8);
          image.addColorStop(0, css(color, 0.55));
          image.addColorStop(1, css(color, 0));
          ctx.fillStyle = image;
          ctx.beginPath();
          ctx.moveTo(x - half, base);
          ctx.lineTo(x + half, base);
          ctx.lineTo(x, base + tall * 0.8);
          ctx.fill();
        }
      }
    }
  },
  consuming(ctx, f, rand) {
    // The network running on over the skyline, its nearest nodes lit.
    const air = airOf(f);
    const veil = ctx.createLinearGradient(0, f.horizonY - 4, 0, f.horizonY + 40);
    veil.addColorStop(0, css(air, 0));
    veil.addColorStop(0.25, css(blend(0x1a1030, air, 0.45), 0.8));
    veil.addColorStop(1, css(0x0d0818, 0));
    ctx.fillStyle = veil;
    ctx.fillRect(f.x0, f.horizonY - 4, f.x1 - f.x0, 44);
    for (const [h, down, drown, n] of [[16, 2, 0.5, 44], [24, 10, 0.3, 32], [32, 20, 0.1, 22]]) {
      const pts = Array.from({ length: n }, (_, i) => ({
        x: f.x0 + ((i + rand()) / n) * (f.x1 - f.x0),
        y: f.horizonY + down - h * rand() ** 2.2,
      }));
      ctx.strokeStyle = css(blend(0xb9a4f4, air, drown), 0.4);
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      pts.forEach((p, i) => {
        for (const k of [1, 2]) {
          const q = pts[i + k];
          if (!q || rand() < 0.3) continue;
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
        }
      });
      ctx.stroke();
      for (const p of pts) {
        radial(ctx, p.x, p.y, h * 0.24, blend(0xcbb8ff, air, drown), 0.55);
        ctx.fillStyle = css(blend(0xf2ecff, air, drown));
        ctx.beginPath();
        ctx.arc(p.x, p.y, 0.7 + h * 0.03, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  },
  lava(ctx, f, rand) {
    const air = airOf(f);
    paintVolcano(ctx, f, 0.34 * FRAME_W, 50, 128, air, rand);
    paintVolcano(ctx, f, 0.86 * FRAME_W, 30, 80, air, rand);
    for (const [h, down, drown] of [[34, 0, 0.6], [22, 5, 0.42], [12, 12, 0.24]]) {
      const base = f.horizonY + down;
      hazeRow(ctx, base, h, air, f);
      const pts: [number, number][] = [];
      for (let x = f.x0 - 20; x < f.x1 + 30; x += h * (0.35 + 0.7 * rand())) pts.push([x, base - h * (0.2 + 0.8 * rand() * (0.55 + 0.45 * Math.sin(x * 0.012 + h)))]);
      ctx.fillStyle = rowFill(ctx, base - h, base + h * 0.6, blend(0x1c0807, air, drown), air, 0.7);
      ctx.beginPath();
      ctx.moveTo(f.x0 - 20, base + h * 0.6);
      for (const [x, y] of pts) ctx.lineTo(x, y);
      ctx.lineTo(f.x1 + 30, base + h * 0.6);
      ctx.fill();
      // Wounds in it, burning from the foot up.
      for (let i = 0; i < 16; i++) {
        const [x, y] = pts[Math.floor(rand() * pts.length)];
        const g = ctx.createLinearGradient(0, y, 0, base + 3);
        g.addColorStop(0, css(0xff7a2a, 0));
        g.addColorStop(1, css(0xffa040, 0.75 * (1 - drown)));
        ctx.strokeStyle = g;
        ctx.lineWidth = h * 0.05;
        ctx.beginPath();
        ctx.moveTo(x, y + 2);
        let cx = x;
        for (let yy = y + 2; yy < base + 3; yy += 4) ctx.lineTo((cx += (rand() - 0.5) * 5), yy + 4);
        ctx.stroke();
      }
    }
  },
};
