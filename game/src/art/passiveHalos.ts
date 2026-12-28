import Phaser from 'phaser';
import { addPainting } from '../scenes/overworld/farLand';

// The halos of Franklin's five passives (data/passives.ts, world 9): light on
// the ground round the shadow of the player's crystal, each one the pattern of
// its own diffraction or scattering physics. They belong to the defect-riddled
// lattice the crystal stands on, not to the crystal, so nothing here is wrapped
// around its body.
//
// The halos of a crystal are painted together (up to three stack,
// PASSIVE_MAX_SLOTS), each in its own band of the ellipse, over one violet
// shade that lets them read on the palest ground and on the darkest. A painting
// holds what stands still; a second one over it holds the light that breathes,
// slowly, since a passive is always on. Where nothing may move on every frame
// (`still`, the overworld) both are one image. All of it stays in Franklin's
// violet and never gold, which is the fire of a right answer (art/answerAuras.ts).

type Ctx = CanvasRenderingContext2D;

// What a painter is given: the ellipse of the ground in pixels, around the
// origin, and which of its two parts to paint.
export interface Ground {
  ctx: Ctx;
  rx: number;
  ry: number;
  still: boolean;
  light: boolean;
}

const LILAC = '205,180,255';
const VIOLET = '150,112,240';
const PALE = '240,232,255';
const rgba = (rgb: string, a: number) => `rgba(${rgb},${a})`;

// How far a painting reaches from its centre, in units of the ellipse, and the
// room in pixels for a glint that stands up from it.
const REACH_X = 2;
const REACH_Y = 1.8;
const MARGIN = 10;

// The same scatter on every painting, so a pattern never jumps.
const scatter = (i: number) => {
  const v = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return v - Math.floor(v);
};

export interface PassiveHaloOptions {
  alpha?: number;
  // One image and no motion.
  still?: boolean;
  // The crystal's own shadow, painted under the halos.
  shadow?: { rx: number; ry: number; alpha: number };
}

let paintings = 0;

// Paints the halos of `ids` around the ellipse of half-width `rx` and
// half-height `ry` at (x, y) and adds them to `container`.
export function addPassiveHalos(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  x: number,
  y: number,
  ids: string[],
  rx: number,
  ry: number,
  { alpha = 1, still = false, shadow }: PassiveHaloOptions = {}
): void {
  const painters = ids.map((id) => HALOS[id]).filter(Boolean);
  if (painters.length === 0) return;
  const halfW = Math.ceil(rx * REACH_X + MARGIN);
  const halfH = Math.ceil(ry * REACH_Y + MARGIN);
  const add = (part: { still: boolean; light: boolean }) => {
    const image = addPainting(scene, `passive-halos-${paintings++}`, 2 * halfW, 2 * halfH, (ctx) => {
      ctx.translate(halfW, halfH);
      const ground = { ctx, rx, ry, ...part };
      if (part.still) paintShade(ground, shadow);
      for (const paint of painters) paint(ground);
    });
    image.setPosition(x - halfW, y - halfH).setAlpha(alpha);
    container.add(image);
    return image;
  };
  if (still) {
    add({ still: true, light: true });
    return;
  }
  add({ still: true, light: false });
  scene.tweens.add({
    targets: add({ still: false, light: true }),
    alpha: { from: alpha, to: 0.4 * alpha },
    duration: 2800,
    yoyo: true,
    repeat: -1,
    ease: 'Sine.easeInOut',
  });
}

// ---------------------------------------------------------------------------
// Strokes of light lying on the ground
// ---------------------------------------------------------------------------

// Paints in units of the ellipse, so a circle lies on the ground.
export function onGround({ ctx, rx, ry }: Ground, paint: () => void) {
  ctx.save();
  ctx.scale(rx, ry);
  paint();
  ctx.restore();
}

function paintShade(g: Ground, shadow: PassiveHaloOptions['shadow']) {
  const { ctx } = g;
  onGround(g, () => {
    const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.75);
    for (const [at, a] of [[0, 0.42], [0.45, 0.42], [0.65, 0.34], [0.82, 0.17], [0.93, 0.05], [1, 0]]) shade.addColorStop(at, `rgba(34,14,76,${a})`);
    ctx.fillStyle = shade;
    ctx.fillRect(-1.75, -1.75, 3.5, 3.5);
  });
  if (!shadow) return;
  ctx.beginPath();
  ctx.ellipse(0, 0, shadow.rx, shadow.ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(0,0,0,${shadow.alpha})`;
  ctx.fill();
}

// A ring with no edge, brightest at `r` and gone at `w` from it.
function softRing(g: Ground, r: number, w: number, rgb: string, a: number, cx = 0) {
  const { ctx } = g;
  onGround(g, () => {
    const inner = Math.max(0, r - w);
    const outer = r + w;
    const light = ctx.createRadialGradient(cx, 0, inner, cx, 0, outer);
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
      const at = inner + ((outer - inner) * i) / steps;
      const d = (at - r) / w;
      light.addColorStop(i / steps, rgba(rgb, a * Math.max(0, Math.exp(-4.5 * d * d) - 0.011)));
    }
    ctx.fillStyle = light;
    ctx.beginPath();
    ctx.arc(cx, 0, outer, 0, Math.PI * 2);
    ctx.fill();
  });
}

// The crisp line in the middle of a ring, `px` wide at its sides and thinner
// where it runs away from the eye or toward it.
function line({ ctx, rx, ry }: Ground, r: number, px: number, style: string, cx = 0) {
  ctx.beginPath();
  ctx.ellipse(cx * rx, 0, r * rx + px / 2, r * ry + px * 0.3, 0, 0, Math.PI * 2);
  ctx.ellipse(cx * rx, 0, r * rx - px / 2, r * ry - px * 0.3, 0, 0, Math.PI * 2, true);
  ctx.fillStyle = style;
  ctx.fill();
}

// A spot of a diffraction pattern: a bright core in its own glow.
function spot(ctx: Ctx, x: number, y: number, size: number, a: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.62);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 2.6);
  glow.addColorStop(0, rgba(PALE, a));
  glow.addColorStop(0.28, rgba(LILAC, a * 0.85));
  glow.addColorStop(0.5, rgba(VIOLET, a * 0.3));
  glow.addColorStop(1, rgba(VIOLET, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(-size * 2.6, -size * 2.6, size * 5.2, size * 5.2);
  ctx.restore();
}

// A four-pointed glint standing at a point of the ground.
function glint(ctx: Ctx, x: number, y: number, size: number) {
  spot(ctx, x, y, size * 0.9, 0.8);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const r = i % 2 ? size * 0.17 : i % 4 ? size : size * 0.8;
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fill();
}

// Paints aside and keeps of it what `mask`, a gradient, lets through.
function through(g: Ground, mask: (ctx: Ctx) => CanvasGradient, paint: (g: Ground) => void) {
  const aside = document.createElement('canvas');
  aside.width = g.ctx.canvas.width;
  aside.height = g.ctx.canvas.height;
  const ctx = aside.getContext('2d')!;
  ctx.setTransform(g.ctx.getTransform());
  paint({ ...g, ctx });
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = mask(ctx);
  ctx.fillRect(-4 * g.rx, -4 * g.rx, 8 * g.rx, 8 * g.rx);
  g.ctx.save();
  g.ctx.resetTransform();
  g.ctx.drawImage(aside, 0, 0);
  g.ctx.restore();
}

// ---------------------------------------------------------------------------
// The five halos
// ---------------------------------------------------------------------------

// Diffraction Shadow: the rings of a powder with few grains, which are not
// continuous but made of spots, one for each grain that meets the Bragg
// condition. A few of them glimmer.
function diffractionShadow(g: Ground) {
  const { ctx, rx, ry } = g;
  const size = 0.8 + rx * 0.012;
  [
    { r: 1.1, n: 18, a: 1 },
    { r: 1.32, n: 25, a: 0.75 },
    { r: 1.53, n: 29, a: 0.5 },
  ].forEach(({ r, n, a }, k) => {
    if (g.still) softRing(g, r, 0.1, VIOLET, 0.4 * a);
    for (let i = 0; i < n; i++) {
      const seed = 100 * k + i;
      const glimmers = scatter(seed + 0.5) > 0.7;
      if (glimmers ? !g.light : !g.still) continue;
      const at = ((i + 0.7 * (scatter(seed) - 0.5)) / n) * Math.PI * 2;
      const weight = 0.45 + 0.55 * scatter(seed + 0.25);
      // Nearer spots are a little larger.
      spot(ctx, Math.cos(at) * r * rx, Math.sin(at) * r * ry, size * (0.65 + 0.6 * weight) * (1 + 0.18 * Math.sin(at)), a * weight);
    }
  });
}

// Satellite Reflection: a main peak and its two satellites, which a modulated
// crystal shows at equal distances on either side of it, weaker than it is. Each
// fades toward the peak it belongs to.
function satelliteReflection(g: Ground) {
  if (g.still) {
    softRing(g, 1, 0.12, VIOLET, 0.4);
    line(g, 1, 1, rgba(LILAC, 0.5));
  }
  for (const side of [-1, 1]) {
    const mask = (ctx: Ctx) => {
      const fade = ctx.createLinearGradient(side * 0.45 * g.rx, 0, side * 1.55 * g.rx, 0);
      fade.addColorStop(0, 'rgba(0,0,0,0)');
      fade.addColorStop(0.5, 'rgba(0,0,0,0.45)');
      fade.addColorStop(1, 'rgba(0,0,0,1)');
      return fade;
    };
    through(g, mask, (aside) => {
      if (g.still) {
        softRing(aside, 0.86, 0.2, VIOLET, 0.6, side * 0.8);
        line(aside, 0.86, 1.8, rgba(LILAC, 0.95), side * 0.8);
      }
      if (g.light) softRing(aside, 0.86, 0.13, LILAC, 0.7, side * 0.8);
    });
  }
}

// Amorphous Halo: with no long-range order there is no sharp peak, only a broad
// diffuse ring at the typical distance between atoms, and a fainter one beyond.
function amorphousHalo(g: Ground) {
  if (g.still) {
    softRing(g, 1.08, 0.5, VIOLET, 0.62);
    softRing(g, 1.6, 0.2, VIOLET, 0.26);
  }
  if (g.light) softRing(g, 1.08, 0.34, LILAC, 0.42);
}

// Last Scattering: a beam that loses the same fraction in every layer it
// crosses, so its rings fade by one factor from each to the next and never reach
// nothing. What always gets through is the light at the front.
function lastScattering(g: Ground) {
  if (g.still) {
    softRing(g, 1, 0.2, VIOLET, 0.55);
    for (let i = 0; i < 6; i++) {
      const left = Math.exp(-0.42 * i);
      line(g, 1 + 0.125 * i, 0.7 + 1.1 * left, rgba(i ? LILAC : PALE, 0.95 * left));
    }
  }
  if (g.light) {
    const front = (ctx: Ctx) => {
      const near = ctx.createRadialGradient(0, g.ry, 0, 0, g.ry, 0.75 * g.rx);
      near.addColorStop(0, 'rgba(0,0,0,1)');
      near.addColorStop(1, 'rgba(0,0,0,0)');
      return near;
    };
    through(g, front, (aside) => softRing(aside, 1, 0.16, PALE, 0.9));
    glint(g.ctx, 0, g.ry, 3.4 + g.rx * 0.05);
  }
}

// Full Reflection: below the critical angle a surface is a perfect mirror. The
// ground the crystal stands on is polished, with a bright rim, and a beam comes
// down on it at a grazing angle and leaves at the same angle, as strong as it came.
function fullReflection(g: Ground) {
  const { ctx, rx, ry } = g;
  if (g.still) {
    onGround(g, () => {
      const sheen = ctx.createLinearGradient(-0.9, -0.6, 0.9, 0.6);
      for (const [at, a] of [[0, 0.05], [0.36, 0.1], [0.46, 0.34], [0.54, 0.34], [0.64, 0.1], [1, 0.05]]) sheen.addColorStop(at, rgba(LILAC, a));
      ctx.fillStyle = sheen;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, Math.PI * 2);
      ctx.fill();
    });
    softRing(g, 1.05, 0.22, VIOLET, 0.6);
    line(g, 1.04, 2.6, rgba(LILAC, 0.7));
    line(g, 1.05, 1.1, rgba(PALE, 0.95));
  }
  const y = 1.05 * ry;
  const grazing = 0.26;
  const reach = 1.75 * rx;
  for (const side of [-1, 1]) {
    const [ex, ey] = [side * Math.cos(grazing) * reach, y - Math.sin(grazing) * reach];
    const rays = g.still ? [[4.5 + rx * 0.03, VIOLET, 0.32], [1.2 + rx * 0.012, PALE, 0.95]] as const : [[2.6 + rx * 0.02, LILAC, 0.5]] as const;
    for (const [width, rgb, a] of rays) {
      const beam = ctx.createLinearGradient(0, y, ex, ey);
      beam.addColorStop(0, rgba(rgb, a));
      beam.addColorStop(0.45, rgba(rgb, a * 0.8));
      beam.addColorStop(1, rgba(rgb, 0));
      ctx.strokeStyle = beam;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }
  }
  if (g.light) glint(ctx, 0, y, 3.4 + rx * 0.05);
}

export const HALOS: Record<string, (g: Ground) => void> = {
  'fractionalGuard': diffractionShadow,
  'anyonEcho': satelliteReflection,
  'edgeCurrent': amorphousHalo,
  'lastScattering': lastScattering,
  'fullReflection': fullReflection,
};
