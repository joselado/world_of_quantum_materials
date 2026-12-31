import type { SkyPaint } from '../art/skyPainting';
import { blend, hashSeed, seededRandom, shade } from '../art/colors';

// The sky over an ultraquantum world: one white light with the soft rings of its
// interference, and veils like an aurora that hang over the horizon. It is painted
// once, when the scene opens, and stands still.

type Ctx = CanvasRenderingContext2D;
const css = (c: number, a: number) => `rgba(${c >> 16},${(c >> 8) & 255},${c & 255},${a})`;

export interface SkyTones {
  // Colours down the sky as [place, colour], from the top to the skyline.
  ramp: [number, number][];
  veils: Veil[];
  // Whether the veils are light on a dark sky or colours on a bright one.
  glowing: boolean;
  ring: number;
  ringLight: number;
  // How large the light is, against the one of World 1.
  sun: number;
  // Where it stands across the frame, for a sky with something in the usual place.
  sunX?: number;
  stars: number;
}
interface Veil {
  // The height of its foot and how tall it is, in heights of the sky, and its shape.
  foot: number;
  tall: number;
  color: number;
  light: number;
  seed: number;
}
export const veil = (foot: number, tall: number, color: number, light: number, seed: number): Veil => ({ foot, tall, color, light, seed });

const SUN = { x: 0.77, y: 0.42 };
const FRAME_W = 854;
// One ray of a veil from its top to its foot, drawn as tall as the veil is there. The foot
// is the bright edge, and upward the light goes over into violet, as an aurora does.
const RAY = 128;
const RAY_W = 1.6;
const HIGH = 0xb48cff;
function rayOf(color: number): HTMLCanvasElement {
  const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: RAY });
  const ctx = canvas.getContext('2d')!;
  const light = ctx.createLinearGradient(0, RAY, 0, 0);
  for (const [t, k] of [[0, 0], [0.05, 0.9], [0.12, 1], [0.3, 0.55], [0.6, 0.2], [1, 0]]) light.addColorStop(t, css(blend(color, HIGH, t), k));
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 1, RAY);
  return canvas;
}

// The veils of an aurora over a sky of height `h`: curtains of rays, hanging one before
// the other. Each is one long band laid in folds, so it is brighter where it turns back
// and is seen through twice. Light that is added on a dark sky, and colour on a bright one.
export function paintAurora(ctx: Ctx, veils: Veil[], { x0, x1, h, glowing, beside }: { x0: number; x1: number; h: number; glowing: boolean; beside?: SkyPaint['beside'] }) {
  const w = x1 - x0;
  ctx.save();
  if (glowing) ctx.globalCompositeOperation = 'lighter';
  for (const v of veils) {
    const ray = rayOf(v.color);
    const rand = seededRandom(hashSeed(`veil-${v.seed}`));
    // How long the rays are and how bright, wandering from one to the next.
    let [long, bright] = [0.5, 0.5];
    for (let s = x0 - 80; s < (beside?.to ?? x1) + 80; s += 1) {
      long += 0.22 * (rand() - long) + 0.1 * (rand() - 0.5);
      bright += 0.16 * (rand() - bright);
      if (beside && s < beside.from - 80) continue;
      const u = s / FRAME_W;
      const x = s + 34 * Math.sin(13 * u + v.seed) + 13 * Math.sin(37 * u + 2.1 * v.seed);
      const foot = h * (v.foot + 0.08 * Math.sin(5.1 * u + v.seed) + 0.035 * Math.sin(13 * u + v.seed + 1.4) + 0.012 * Math.sin(37 * u + 2.1 * v.seed + 1.4));
      const up = h * v.tall * (0.62 + 0.2 * Math.sin(9 * u + 1.7 * v.seed) + 0.62 * (long - 0.25));
      const fold = 0.6 + 0.4 * Math.sin(7 * u + 3 * Math.sin(4 * u + v.seed) + v.seed);
      const edge = Math.min(1, Math.max(0, (6 * (x - x0)) / w + 0.3), Math.max(beside ? 0.3 : 0, (6 * (x1 - x)) / w + 0.3));
      // How far the band runs on over the sky for a step along it: where it turns back many
      // rays fall on one place, and each is weaker there.
      const run = Math.abs(1 + ((34 * 13) / FRAME_W) * Math.cos(13 * u + v.seed) + ((13 * 37) / FRAME_W) * Math.cos(37 * u + 2.1 * v.seed));
      ctx.globalAlpha = Math.min(1, 0.62 * v.light * fold * edge * (0.35 + 1.3 * bright) * Math.min(1, 0.03 + run));
      ctx.drawImage(ray, x, foot - up, RAY_W, up);
    }
  }
  ctx.restore();
}

// The colour in which the painting ends far above the frame.
export const quantumSkyEnd = (tones: SkyTones) => shade(tones.ramp[0][1], -10);

export function paintQuantumSky(ctx: Ctx, tones: SkyTones, { x0, x1, top, horizonY, sunX, sunless, beside }: Omit<SkyPaint, 'world' | 'biome'>) {
  const h = horizonY;
  const w = x1 - x0;
  const fill = (paint: CanvasGradient) => {
    ctx.fillStyle = paint;
    ctx.fillRect(beside?.from ?? x0, top, beside ? beside.to - beside.from : w, h + 14 - top);
  };
  const sky = ctx.createLinearGradient(0, top, 0, h);
  const at = (t: number) => Math.max(0, (t * h - top) / (h - top));
  if (top < 0) sky.addColorStop(0, css(quantumSkyEnd(tones), 1));
  for (const [t, c] of tones.ramp) sky.addColorStop(at(t), css(c, 1));
  fill(sky);

  const rand = seededRandom(hashSeed(beside ? 'quantum-sky-beside' : 'quantum-sky'));
  const [left, wide] = beside ? [x1, beside.to - x1] : [x0, w];
  for (let i = 0; i < (sunless ? 0 : tones.stars * (wide / FRAME_W)); i++) {
    const y = top + Math.pow(rand(), 1.5) * (h * 0.8 - top);
    ctx.fillStyle = css(0xffffff, (0.25 + 0.65 * rand()) * Math.min(1, 1 - y / h));
    ctx.beginPath();
    ctx.arc(left + rand() * wide, y, 0.35 + 1.1 * rand() * rand(), 0, 2 * Math.PI);
    ctx.fill();
  }

  paintAurora(ctx, tones.veils, { x0, x1, h, glowing: tones.glowing, beside });
  ctx.save();
  if (tones.glowing) ctx.globalCompositeOperation = 'lighter';
  if (!sunless) {
    const [sx, sy, reach] = [(sunX ?? tones.sunX ?? SUN.x) * FRAME_W, SUN.y * h, h * 1.1 * tones.sun];
    const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, reach);
    for (let i = 0; i <= 120; i++) {
      const r = i / 120;
      halo.addColorStop(r, css(tones.ring, tones.ringLight * Math.pow(1 - r, 1.6) * (0.35 + 0.65 * Math.cos(24 * r) ** 2)));
    }
    fill(halo);
    ctx.globalCompositeOperation = 'source-over';
    const core = ctx.createRadialGradient(sx, sy, 0, sx, sy, h * 0.2 * tones.sun);
    for (const [t, a] of [[0, 1], [0.42, 0.96], [0.5, 0.35], [1, 0]]) core.addColorStop(t, css(0xffffff, a));
    fill(core);
  }
  ctx.restore();
}
