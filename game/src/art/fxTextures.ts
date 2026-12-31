import Phaser from 'phaser';
import { seededRandom } from './colors';
import { addPaintedTexture } from './paintedTexture';

// The textures the spectacle moves draw with -- Landau's Analytic pair
// (art/attackAnalytics.ts) and Skłodowska-Curie's Ultimate pair
// (art/attackUltimates.ts). Every ordinary silhouette is a Graphics object
// redrawn per frame from flat fills, which is the right tool for a bolt or a
// ribbon; a beam of light, a ball of energy, a plume of smoke or a shockwave
// need soft edges, a real radial falloff, grain and shading, none of which a
// flat fill has. These are painted once, on a canvas, with the 2D context's
// gradients and a little value noise, and then used as ordinary textures:
// tinted images, tile sprites and particle emitters. Painting happens at
// boot (TitleScene.create) rather than on the first cast, so no battle ever
// pays for it mid-turn; every play function still calls ensureFxTextures
// itself so a scene started directly (a headless check) finds them too.
//
// Every texture is white with its shape in the alpha channel, so a tint is
// the color: a white glow tinted a move's own class color, blended
// additively, is that class's light, and the same smoke puff tinted dark
// and blended normally is soot. Even the orb's roiling skin and the shell's
// limb are carried in alpha alone, so a meteor's body tinted a class color
// is a ball of that class's light (the summoned mass is the quasiparticle
// itself) and a shell tinted the same is a shockwave of it.
//
// These are plain canvas textures, not RenderTextures/DynamicTextures: the
// canvas is the source, so a lost WebGL context re-uploads them like any
// loaded image (scripts/component-check.mjs's context-loss test asserts
// the game owns no GPU-bound dynamic texture).
export const FX_TEX = {
  // Soft radial falloff: light, halos, flashes, fire and gas particles.
  glow: 'fx-glow',
  // A tighter, hotter point: sparks and embers.
  spark: 'fx-spark',
  // A soft-edged ring: shockwaves, dust rings, a disc's rim.
  ring: 'fx-ring',
  // A lumpy puff: smoke, dust and (tinted, additive) glowing gas.
  smoke: 'fx-smoke',
  // A ball of energy: a solid hot core under a roiling, mottled skin with a
  // bright limb -- a meteor's body, and the globs an impact or an eruption
  // throws. Mottled rather than radially even, so a spin shows on it.
  orb: 'fx-orb',
  // A hollow sphere seen from outside: a faint interior brightening toward
  // a crisp limb, the way a translucent shell is brightest where the line
  // of sight runs along it -- a nova's spherical shockwave.
  shell: 'fx-shell',
  // A disc of dense plasma: bright filaments webbed through it, so a sphere
  // wearing it reads as made of energy rather than of one smooth light.
  plasma: 'fx-plasma',
  // A shaft of light, soft-edged, narrow at the top and flaring downward.
  column: 'fx-column',
  // A horizontal lens streak: the anamorphic flare a hot point throws.
  streak: 'fx-streak',
  // A starburst flare: bright core, thin rays, a faint ghost ring.
  flare: 'fx-flare',
  // Irregular radial rays: the burst behind an impact.
  rays: 'fx-rays',
  // Vertically streaked, tileable turbulence for a scrolling beam.
  flow: 'fx-flow',
  // What an Ultimate does to the ground (art/wreck.ts). Splits in the floor
  // seen from above, one pattern to a way of breaking: jagged rays, two rings
  // with rays between them, a few long chasms, arms that wind, and three cuts.
  star: 'fx-cracks-star',
  rings: 'fx-cracks-rings',
  chasms: 'fx-cracks-chasms',
  spiral: 'fx-cracks-spiral',
  cuts: 'fx-cracks-cuts',
  // A bowl struck into the ground, with its raised rim.
  crater: 'fx-crater',
  // A billow of a blast, and broken stone in ROCK_FRAMES frames side by side.
  // These two are shaded in greys, so a tint keeps their light and dark sides.
  billow: 'fx-billow',
  rock: 'fx-rock',
} as const;
export type CrackPattern = 'star' | 'rings' | 'chasms' | 'spiral' | 'cuts';

// The ring texture's crest sits at this fraction of its half-size, so an
// image sized with ringDisplaySize(r) puts its crest at radius r.
const RING_CREST = 0.78;
export function ringDisplaySize(r: number): number {
  return (r * 2) / RING_CREST;
}

// The shell's limb sits at this fraction of its half-size; sized with
// shellDisplaySize(r) its limb is at radius r.
const SHELL_CREST = 0.8;
export function shellDisplaySize(r: number): number {
  return (r * 2) / SHELL_CREST;
}

// The orb's skin reaches about this fraction of its half-size; sized with
// orbDisplaySize(r) it is a ball of radius r.
const ORB_FILL = 0.88;
export function orbDisplaySize(r: number): number {
  return (r * 2) / ORB_FILL;
}
// The orb is painted at this edge: large enough that a leveled meteor's body
// (several times a plain one's) keeps its skin's detail at that size.
const ORB_PX = 192;

const FLOW_SIZE = 128;
const CRACKS_PX = 512;
export const FLOW_TEX_SIZE = FLOW_SIZE;

export function ensureFxTextures(scene: Phaser.Scene): void {
  const tm = scene.textures;
  if (tm.exists(FX_TEX.glow)) return;
  paint(tm, FX_TEX.glow, 128, 128, paintGlow);
  paint(tm, FX_TEX.spark, 32, 32, paintSpark);
  paint(tm, FX_TEX.ring, 256, 256, paintRing);
  paint(tm, FX_TEX.smoke, 128, 128, paintSmoke);
  paint(tm, FX_TEX.orb, ORB_PX, ORB_PX, paintOrb);
  paint(tm, FX_TEX.shell, 256, 256, paintShell);
  paint(tm, FX_TEX.plasma, ORB_PX, ORB_PX, paintPlasma);
  paint(tm, FX_TEX.column, 64, 256, paintColumn);
  paint(tm, FX_TEX.streak, 256, 16, paintStreak);
  paint(tm, FX_TEX.flare, 128, 128, paintFlare);
  paint(tm, FX_TEX.rays, 256, 256, paintRays);
  paint(tm, FX_TEX.flow, FLOW_SIZE, FLOW_SIZE, paintFlow);
}

// The pictures of the broken ground (art/wreck.ts), which only the great attacks
// need. The title paints them one at a time after it has opened, so that its own
// opening does not wait for them, and whoever needs them first paints what is missing.
const GROUND: [key: string, draw: (tm: Phaser.Textures.TextureManager, key: string) => void][] = [
  ...(['star', 'rings', 'chasms', 'spiral', 'cuts'] as const).map((pattern): (typeof GROUND)[number] => [FX_TEX[pattern], (tm, key) => paintFrames(tm, key, 2, CRACKS_PX, (ctx) => paintCracks(ctx, pattern))]),
  [FX_TEX.crater, (tm, key) => paint(tm, key, 256, 256, paintCrater)],
  [FX_TEX.billow, (tm, key) => paintFrames(tm, key, BILLOW_FRAMES, BILLOW_PX, paintBillow)],
  [FX_TEX.rock, (tm, key) => paintFrames(tm, key, ROCK_FRAMES, ROCK_PX, paintRocks)],
];
export function ensureGroundTextures(scene: Phaser.Scene): void {
  for (const [key, draw] of GROUND) if (!scene.textures.exists(key)) draw(scene.textures, key);
}
export function paintGroundAhead(scene: Phaser.Scene): void {
  const tm = scene.textures;
  GROUND.forEach(([key, draw], i) => setTimeout(() => tm.exists(key) || draw(tm, key), 1500 + 250 * i));
}

type Painter = (ctx: CanvasRenderingContext2D, w: number, h: number) => void;

function paint(tm: Phaser.Textures.TextureManager, key: string, w: number, h: number, painter: Painter) {
  addPaintedTexture(tm, key, w, h, (ctx) => painter(ctx, w, h));
}

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const smoothstep = (e0: number, e1: number, v: number) => {
  const x = clamp01((v - e0) / (e1 - e0));
  return x * x * (3 - 2 * x);
};

// Fills the canvas white, with `alphaAt` (0..1) deciding each pixel's alpha.
function perPixel(ctx: CanvasRenderingContext2D, w: number, h: number, alphaAt: (x: number, y: number) => number) {
  const img = ctx.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      d[i] = 255;
      d[i + 1] = 255;
      d[i + 2] = 255;
      d[i + 3] = Math.round(clamp01(alphaAt(x + 0.5, y + 0.5)) * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
}

// Periodic value noise on a `periodX` x `periodY` lattice of seeded random
// values, smoothly interpolated: sample it at coordinates in lattice units and
// it wraps at the period, which is what makes a texture tileable.
export function makeNoise(seed: number, periodX: number, periodY: number): (x: number, y: number) => number {
  const rand = seededRandom(seed);
  const grid = new Float32Array(periodX * periodY);
  for (let i = 0; i < grid.length; i++) grid[i] = rand();
  const at = (ix: number, iy: number) => grid[(((iy % periodY) + periodY) % periodY) * periodX + (((ix % periodX) + periodX) % periodX)];
  return (x, y) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = smoothstep(0, 1, x - x0);
    const fy = smoothstep(0, 1, y - y0);
    const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * fx;
    const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * fx;
    return top + (bottom - top) * fy;
  };
}

// Several octaves of that noise summed, each twice the frequency and half the
// weight of the last: the lumpy detail of a cloud or an orb's roiling skin.
function fbm(noise: (x: number, y: number) => number, x: number, y: number, octaves: number): number {
  let sum = 0;
  let amp = 0.5;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    sum += noise(x, y) * amp;
    total += amp;
    x *= 2;
    y *= 2;
    amp *= 0.5;
  }
  return sum / total;
}

function radial(ctx: CanvasRenderingContext2D, w: number, h: number, stops: [number, number][]) {
  const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  for (const [at, alpha] of stops) g.addColorStop(at, `rgba(255,255,255,${alpha})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function paintGlow(ctx: CanvasRenderingContext2D, w: number, h: number) {
  radial(ctx, w, h, [
    [0, 1],
    [0.15, 0.8],
    [0.35, 0.38],
    [0.6, 0.12],
    [0.85, 0.025],
    [1, 0],
  ]);
}

function paintSpark(ctx: CanvasRenderingContext2D, w: number, h: number) {
  radial(ctx, w, h, [
    [0, 1],
    [0.25, 0.7],
    [0.5, 0.2],
    [1, 0],
  ]);
}

function paintRing(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const half = w / 2;
  perPixel(ctx, w, h, (x, y) => {
    const d = Math.hypot(x - half, y - half) / half;
    const crest = Math.exp(-Math.pow((d - RING_CREST) / 0.075, 2));
    // The halo ends before the border of the picture, or its square would show.
    const halo = 0.3 * Math.exp(-Math.pow((d - RING_CREST) / 0.2, 2)) * Math.min(1, Math.max(0, (1 - d) / 0.12));
    return crest + halo;
  });
}

function paintSmoke(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const noise = makeNoise(11, 3, 3);
  const half = w / 2;
  perPixel(ctx, w, h, (x, y) => {
    const d = Math.hypot(x - half, y - half) / half;
    const body = smoothstep(1, 0.2, d);
    const n = fbm(noise, (x / w) * 3, (y / h) * 3, 4);
    return body * (0.3 + 0.9 * (n - 0.2));
  });
}

// A ball of energy: a solid core, a skin that roils -- value noise eating
// into the alpha more and more toward the edge, so the surface is mottled
// and a spin shows on it -- and a slightly brighter limb, so the ball has a
// skin rather than fading out like a glow. The inner half is left solid
// and the limb kept faint so that a small glob of it still reads as a ball
// of light rather than as a bubble. Painted large (ORB_PX) so a leveled
// meteor's body keeps the mottling at several times a plain size.
function paintOrb(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const noise = makeNoise(29, 5, 5);
  const half = w / 2;
  perPixel(ctx, w, h, (x, y) => {
    const d = Math.hypot(x - half, y - half) / half;
    const body = smoothstep(ORB_FILL + 0.06, ORB_FILL - 0.1, d);
    const n = fbm(noise, (x / w) * 5, (y / h) * 5, 4);
    const roil = 1 - 0.7 * smoothstep(0.42, 0.85, d) * clamp01(0.72 - n) * 1.8;
    const limb = 0.12 * Math.exp(-Math.pow((d - ORB_FILL + 0.06) / 0.07, 2));
    return body * (clamp01(roil) + limb);
  });
}

// A disc of dense plasma: ridged value noise (bright where the noise
// crosses its middle, dark either side of it) contrast-stretched into
// filaments, inside the orb's own soft edge. Turned slowly over the orb
// layers it is the sphere's roiling skin.
function paintPlasma(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const noise = makeNoise(53, 6, 6);
  const half = w / 2;
  perPixel(ctx, w, h, (x, y) => {
    const d = Math.hypot(x - half, y - half) / half;
    const edge = smoothstep(ORB_FILL + 0.04, ORB_FILL - 0.12, d);
    const n = fbm(noise, (x / w) * 6, (y / h) * 6, 4);
    const ridged = 1 - Math.abs(2 * n - 1);
    const veins = smoothstep(0.55, 0.95, ridged);
    return edge * (0.25 + 0.75 * veins);
  });
}

// A hollow sphere: a faint interior that brightens toward the limb (the
// line of sight runs through more of a thin shell the nearer the edge it
// passes), a crisp crest at the limb itself, and a soft halo just outside
// it. Sized with shellDisplaySize(r) it is a sphere of radius r.
function paintShell(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const half = w / 2;
  perPixel(ctx, w, h, (x, y) => {
    const d = Math.hypot(x - half, y - half) / half;
    const inside = smoothstep(SHELL_CREST + 0.02, SHELL_CREST - 0.04, d);
    const interior = (0.07 + 0.3 * Math.pow(clamp01(d / SHELL_CREST), 3)) * inside;
    const crest = Math.exp(-Math.pow((d - SHELL_CREST) / 0.05, 2));
    const halo = 0.28 * Math.exp(-Math.pow((d - SHELL_CREST) / 0.13, 2));
    return interior + crest + halo;
  });
}

// Narrow at the top, flaring toward the bottom, soft across its width: drawn
// from its top with origin (0.5, 0) it is a shaft falling from the sky, and
// from its bottom with origin (0.5, 1) a geyser rising off the ground.
function paintColumn(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const half = w / 2;
  perPixel(ctx, w, h, (x, y) => {
    const u = y / h;
    const width = 0.42 + 0.58 * u;
    const dx = Math.abs(x - half) / (half * width);
    return Math.pow(1 - clamp01(dx), 2.2);
  });
}

function paintStreak(ctx: CanvasRenderingContext2D, w: number, h: number) {
  perPixel(ctx, w, h, (x, y) => {
    const hx = Math.abs(x - w / 2) / (w / 2);
    const hy = Math.abs(y - h / 2) / (h / 2);
    return Math.pow(1 - clamp01(hx), 3.2) * Math.pow(1 - clamp01(hy), 1.6);
  });
}

function paintFlare(ctx: CanvasRenderingContext2D, w: number, h: number) {
  radial(ctx, w, h, [
    [0, 1],
    [0.08, 0.7],
    [0.22, 0.18],
    [0.5, 0.03],
    [1, 0],
  ]);
  const cx = w / 2;
  const cy = h / 2;
  ctx.globalCompositeOperation = 'lighter';
  const rays = 8;
  for (let i = 0; i < rays; i++) {
    const ang = (i / rays) * Math.PI * 2;
    const len = i % 2 === 0 ? w * 0.48 : w * 0.3;
    const grad = ctx.createLinearGradient(cx, cy, cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
    grad.addColorStop(0, 'rgba(255,255,255,0.7)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = i % 4 === 0 ? 2.4 : 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(ang) * len, cy + Math.sin(ang) * len);
    ctx.stroke();
  }
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  ctx.beginPath();
  ctx.arc(cx, cy, w * 0.31, 0, Math.PI * 2);
  ctx.stroke();
}

// Rays at irregular angles, each tapering with distance and none of them
// evenly spaced, so a burst never reads as a spoked wheel.
function paintRays(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const rand = seededRandom(31);
  const count = 13;
  const rays = Array.from({ length: count }, (_, i) => ({
    angle: (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.35,
    halfWidth: 0.05 + rand() * 0.08,
    length: 0.7 + rand() * 0.3,
  }));
  const half = w / 2;
  perPixel(ctx, w, h, (x, y) => {
    const dx = x - half;
    const dy = y - half;
    const d = Math.hypot(dx, dy) / half;
    if (d > 1) return 0;
    const ang = Math.atan2(dy, dx);
    let a = 0;
    for (const ray of rays) {
      let da = Math.abs(ang - ray.angle) % (Math.PI * 2);
      if (da > Math.PI) da = Math.PI * 2 - da;
      const along = clamp01(1 - d / ray.length);
      const across = Math.exp(-Math.pow(da / ray.halfWidth, 2) * (1 + 3 * d));
      a = Math.max(a, across * Math.pow(along, 1.3));
    }
    return a * smoothstep(0, 0.06, d);
  });
}

// Streaks stretched along y over a soft-edged strip: scrolled through a tile
// sprite it is energy flowing along a beam. Periodic in both axes so the
// tiling shows no seam.
function paintFlow(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const noise = makeNoise(47, 6, 2);
  const half = w / 2;
  perPixel(ctx, w, h, (x, y) => {
    const n = fbm(noise, (x / w) * 6, (y / h) * 2, 3);
    const edge = Math.pow(1 - clamp01(Math.abs(x - half) / half), 1.4);
    return smoothstep(0.42, 0.8, n) * edge;
  });
}

// ---------------------------------------------------------------------------
// The broken ground

// Several pictures of one kind side by side, each a frame of the texture.
function paintFrames(tm: Phaser.Textures.TextureManager, key: string, frames: number, px: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const texture = addPaintedTexture(tm, key, frames * px, px, draw);
  for (let i = 0; i < frames; i++) texture.add(String(i), 0, i * px, 0, px, px);
}


// A split drawn as a filled sliver along a jagged way: wide at its root, a point
// at its end, and it branches off to both sides as it goes.
function crack(ctx: CanvasRenderingContext2D, rand: () => number, x: number, y: number, heading: number, length: number, width: number, { curl = 0, jag = 0.55, branches = 2, light = 1 } = {}) {
  const steps = Math.max(3, Math.round(length / 24));
  const way = [{ x, y }];
  for (let i = 1; i <= steps; i++) {
    const lean = heading + curl * (i / steps) + (rand() - 0.5) * 2 * jag;
    x += (Math.cos(lean) * length) / steps;
    y += (Math.sin(lean) * length) / steps;
    way.push({ x, y });
    if (branches > 0 && i < steps && rand() < branches / steps)
      crack(ctx, rand, x, y, heading + curl * (i / steps) + (rand() < 0.5 ? 1 : -1) * (0.5 + 0.5 * rand()), length * (0.22 + 0.25 * rand()), width * 0.5 * (1 - (0.6 * i) / steps), { jag, branches: branches - 1, light });
  }
  const side = (sign: number) =>
    way.map((p, i) => {
      const q = way[Math.min(i + 1, steps)];
      const o = way[Math.max(0, i - 1)];
      const len = Math.hypot(q.x - o.x, q.y - o.y) || 1;
      const half = (sign * width * light * (1 - i / steps) ** 0.6 * (0.75 + 0.5 * rand())) / 2;
      return { x: p.x - ((q.y - o.y) / len) * half, y: p.y + ((q.x - o.x) / len) * half };
    });
  ctx.beginPath();
  [...side(1), ...side(-1).reverse()].forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.fill();
}

// Two frames: the split, and the light deep in it, along the same way and a third as
// wide, so that the ground on both sides of the light stays dark.
function paintCracks(ctx: CanvasRenderingContext2D, pattern: CrackPattern) {
  paintPattern(ctx, pattern, 1);
  ctx.translate(CRACKS_PX, 0);
  paintPattern(ctx, pattern, 0.36);
}

function paintPattern(ctx: CanvasRenderingContext2D, pattern: CrackPattern, light: number) {
  const mid = CRACKS_PX / 2;
  const rand = seededRandom({ star: 71, rings: 72, chasms: 73, spiral: 74, cuts: 75 }[pattern]);
  const turn = 2 * Math.PI;
  ctx.fillStyle = '#fff';
  const ray = (angle: number, from: number, length: number, width: number, more = {}) => crack(ctx, rand, mid + Math.cos(angle) * from, mid + Math.sin(angle) * from, angle, length, width, { ...more, light });
  // Rings of cracks from one ray to the next, as in a pane that was struck: without
  // them the rays read as roots.
  const rings = (all: number[][]) => {
    for (const [r, parts, width, part] of all) for (let i = 0; i < parts; i++) {
      if (rand() > part) continue;
      const angle = (i / parts) * turn;
      crack(ctx, rand, mid + Math.cos(angle) * r, mid + Math.sin(angle) * r, angle + turn / 4, (1.15 * turn * r) / parts, width, { curl: turn / parts, jag: 0.35, branches: 1, light });
    }
  };
  if (pattern === 'star') {
    for (let i = 0; i < 13; i++) ray(((i + 0.5 * rand()) / 13) * turn, 6, i % 3 ? 100 + 80 * rand() : 185 + 45 * rand(), i % 3 ? 7 : 10, { branches: 1 });
    rings([[58, 9, 7, 0.9], [112, 13, 7, 0.75], [168, 15, 5, 0.5]]);
  }
  if (pattern === 'chasms') for (let i = 0; i < 6; i++) ray(((i + 0.5 * rand()) / 6) * turn, 4, 195 + 45 * rand(), 20, { jag: 0.7, branches: 2 });
  if (pattern === 'chasms') rings([[92, 10, 11, 0.7], [160, 13, 8, 0.5]]);
  if (pattern === 'spiral') for (let i = 0; i < 7; i++) ray((i / 7) * turn, 14, 260, 15, { curl: 2.1, jag: 0.4, branches: 1 });
  if (pattern === 'rings') {
    for (const [r, parts, width] of [[92, 11, 9], [196, 17, 12]]) for (let i = 0; i < parts; i++) {
      const angle = (i / parts) * turn;
      crack(ctx, rand, mid + Math.cos(angle) * r, mid + Math.sin(angle) * r, angle + turn / 4, (1.25 * turn * r) / parts, width, { curl: (1.25 * turn) / parts, jag: 0.28, branches: 1, light });
    }
    for (let i = 0; i < 15; i++) ray(((i + 0.5 * rand()) / 15) * turn, 40 + 50 * rand(), 80 + 55 * rand(), 7, { branches: 1 });
  }
  // Three straight cuts that pass each other, at angles of the golden ratio.
  if (pattern === 'cuts') for (let i = 0; i < 3; i++) {
    const angle = 0.5 + (i * turn) / 2 / 1.618;
    const aside = [-26, 8, 34][i];
    const [x, y] = [mid - Math.sin(angle) * aside, mid + Math.cos(angle) * aside];
    for (const way of [0, turn / 2]) crack(ctx, rand, x, y, angle + way, 225, 15, { jag: 0.16, branches: 0, light });
    // Splinters off both edges of a cut.
    for (let k = 0; k < 6; k++) {
      const [out, over] = [(k - 2.5) * 62 + 20 * rand(), k % 2 ? 1 : -1];
      crack(ctx, rand, x + Math.cos(angle) * out, y + Math.sin(angle) * out, angle + over * 1.25, 26 + 34 * rand(), 9, { branches: 0, light });
    }
  }
}

// Seen from above, and laid flat by who draws it: dark in the bowl, darkest
// toward the far wall, a pale broken rim, and thrown earth fading out around it.
function paintCrater(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const noise = makeNoise(83, 9, 9);
  const half = w / 2;
  const img = ctx.createImageData(w, h);
  for (let y = 0, at = 0; y < h; y++) for (let x = 0; x < w; x++, at += 4) {
    const [dx, dy] = [(x + 0.5 - half) / half, (y + 0.5 - half) / half];
    const n = fbm(noise, (x / w) * 9, (y / h) * 9, 4) - 0.5;
    const d = Math.hypot(dx, dy) + 0.34 * n;
    const rim = Math.exp(-(((d - 0.56) / 0.075) ** 2));
    const bowl = smoothstep(0.58, 0.44, d);
    const grey = 40 + 150 * rim * (0.75 - 0.45 * dy) + 60 * n - 26 * bowl * (0.6 - dy);
    img.data[at] = img.data[at + 1] = img.data[at + 2] = Math.max(0, Math.min(255, grey));
    img.data[at + 3] = 255 * Math.min(1, 0.92 * bowl + rim + 0.75 * smoothstep(0.98, 0.5, d) * clamp01(0.55 + 2.2 * n));
  }
  ctx.putImageData(img, 0, 0);
}

// Smoke with weight: a few round lobes with folds in them, lit from above, dark
// in the folds and below, and with an edge that is firm for a cloud. Many together
// are a billowing mass and not a haze.
export const BILLOW_FRAMES = 3;
const BILLOW_PX = 128;
function paintBillow(ctx: CanvasRenderingContext2D) {
  const n = BILLOW_PX;
  const high = new Float32Array(n * n);
  for (let frame = 0; frame < BILLOW_FRAMES; frame++) {
    const rand = seededRandom(97 + frame);
    const noise = makeNoise(41 + frame, 8, 8);
    const lobes = Array.from({ length: 7 }, (_, i) => {
      const angle = i * 2.4 + rand();
      const out = i ? 0.42 : 0;
      return { x: out * Math.cos(angle), y: out * Math.sin(angle), r: i ? 0.3 + 0.16 * rand() : 0.52 };
    });
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const [u, v] = [(2 * (x + 0.5)) / n - 1, (2 * (y + 0.5)) / n - 1];
      const fold = fbm(noise, (x / n) * 8, (y / n) * 8, 4) - 0.5;
      let top = -1;
      for (const { x: cx, y: cy, r } of lobes) top = Math.max(top, 1 - ((u - cx) ** 2 + (v - cy) ** 2) / (r * r));
      high[y * n + x] = top + 0.95 * fold;
    }
    const img = ctx.createImageData(n, n);
    for (let y = 0, at = 0; y < n; y++) for (let x = 0; x < n; x++, at += 4) {
      const here = high[y * n + x];
      const slope = here - high[Math.max(0, y - 2) * n + x];
      const across = here - high[y * n + Math.max(0, x - 2)];
      const light = 0.56 + 1.35 * slope + 0.5 * across + 0.18 * clamp01(here) - 0.2 * (y / n - 0.5);
      img.data[at] = img.data[at + 1] = img.data[at + 2] = 255 * Math.min(1, Math.max(0.2, light));
      const edge = Math.hypot((2 * x) / n - 1, (2 * y) / n - 1);
      img.data[at + 3] = 255 * smoothstep(-0.08, 0.34, here) * smoothstep(1, 0.82, edge);
    }
    ctx.putImageData(img, frame * n, 0);
  }
}

export const ROCK_FRAMES = 6;
export const ROCK_PX = 64;
// Broken stone: a few flat faces around an off-centre point, each with a light of
// its own.
function paintRocks(ctx: CanvasRenderingContext2D) {
  const rand = seededRandom(61);
  for (let frame = 0; frame < ROCK_FRAMES; frame++) {
    const [cx, cy] = [ROCK_PX * (frame + 0.5), ROCK_PX / 2];
    const corners = 5 + (frame % 3);
    const long = frame % 2 ? 0.62 : 0.85;
    const rim = Array.from({ length: corners }, (_, i) => {
      const angle = ((i + 0.35 * rand()) / corners) * Math.PI * 2;
      const r = ROCK_PX * (0.36 + 0.11 * rand());
      return { x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r * long, angle };
    });
    const top = { x: cx - 6 + 6 * rand(), y: cy - 9 + 5 * rand() };
    rim.forEach((p, i) => {
      const q = rim[(i + 1) % corners];
      const lit = 0.5 - 0.5 * Math.sin((p.angle + q.angle + (q.angle < p.angle ? Math.PI * 2 : 0)) / 2 + 0.5);
      const grey = Math.round(64 + 176 * lit);
      ctx.fillStyle = ctx.strokeStyle = `rgb(${grey},${grey},${grey})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(top.x, top.y);
      ctx.lineTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    });
  }
}
