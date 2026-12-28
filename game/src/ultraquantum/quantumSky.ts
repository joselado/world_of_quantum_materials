import type { SkyPaint } from '../art/skyPainting';
import { hashSeed, seededRandom, shade } from '../art/colors';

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
// The width of the strips that a veil is painted in.
const STRIP = 1.5;

// One strip of a veil from its top to its foot, drawn as tall as the veil is there.
const RAY = 128;
function rayOf(color: number): HTMLCanvasElement {
  const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: RAY });
  const ctx = canvas.getContext('2d')!;
  const light = ctx.createLinearGradient(0, RAY, 0, 0);
  for (const [t, k] of [[0, 0], [0.14, 1], [0.5, 0.4], [1, 0]]) light.addColorStop(t, css(color, k));
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 1, RAY);
  return canvas;
}

export function paintQuantumSky(ctx: Ctx, tones: SkyTones, { x0, x1, top, horizonY, sunX, sunless }: SkyPaint) {
  const h = horizonY;
  const w = x1 - x0;
  const fill = (paint: CanvasGradient) => {
    ctx.fillStyle = paint;
    ctx.fillRect(x0, top, w, h + 14 - top);
  };
  const sky = ctx.createLinearGradient(0, top, 0, h);
  const at = (t: number) => Math.max(0, (t * h - top) / (h - top));
  if (top < 0) sky.addColorStop(0, css(shade(tones.ramp[0][1], -10), 1));
  for (const [t, c] of tones.ramp) sky.addColorStop(at(t), css(c, 1));
  fill(sky);

  const rand = seededRandom(hashSeed('quantum-sky'));
  for (let i = 0; i < (sunless ? 0 : tones.stars * (w / FRAME_W)); i++) {
    const y = top + Math.pow(rand(), 1.5) * (h * 0.8 - top);
    ctx.fillStyle = css(0xffffff, (0.25 + 0.65 * rand()) * Math.min(1, 1 - y / h));
    ctx.beginPath();
    ctx.arc(x0 + rand() * w, y, 0.35 + 1.1 * rand() * rand(), 0, 2 * Math.PI);
    ctx.fill();
  }

  ctx.save();
  if (tones.glowing) ctx.globalCompositeOperation = 'lighter';
  for (const v of tones.veils) {
    const ray = rayOf(v.color);
    for (let x = x0; x < x1; x += STRIP) {
      const u = x / FRAME_W;
      const foot = h * (v.foot + 0.09 * Math.sin(5.1 * u + v.seed) + 0.04 * Math.sin(12.7 * u + 2.3 * v.seed));
      const up = h * v.tall * (0.75 + 0.25 * Math.sin(9 * u + 1.7 * v.seed));
      const fold = 0.62 + 0.38 * Math.sin(31 * u + 4 * Math.sin(6 * u + v.seed) + v.seed);
      const edge = Math.min(1, (6 * (x - x0)) / w + 0.2, (6 * (x1 - x)) / w + 0.2);
      ctx.globalAlpha = v.light * fold * edge;
      ctx.drawImage(ray, x, foot - up, STRIP, up);
    }
  }
  ctx.globalAlpha = 1;
  if (!sunless) {
    const [sx, sy, reach] = [(sunX ?? SUN.x) * FRAME_W, SUN.y * h, h * 1.1 * tones.sun];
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
