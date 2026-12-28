import type Phaser from 'phaser';
import type { Ground } from '../art/passiveHalos';
import { onGround } from '../art/passiveHalos';
import { addPaintedTexture } from '../art/paintedTexture';

// The golden spiral, which grows by the golden ratio with every quarter turn. It is
// the sign of the Fibonacci anyon wherever it shows: on a button, on the ground
// round a crystal, and in its attack.

export const GOLDEN = (1 + Math.sqrt(5)) / 2;
// Its radius after `turns`, 1 at the outer end.
const radiusAt = (turns: number, of: number) => Math.pow(GOLDEN, 4 * (turns - of));

type Ctx = CanvasRenderingContext2D;

// Runs along the spiral from its eye outward, `each` with the point and how far out
// it lies (0 to 1).
function along(size: number, turns: number, start: number, each: (x: number, y: number, out: number) => void) {
  const steps = Math.ceil(turns * 40);
  for (let i = 0; i <= steps; i++) {
    const t = (turns * i) / steps;
    const r = size * radiusAt(t, turns);
    const angle = start + 2 * Math.PI * t;
    each(r * Math.cos(angle), r * Math.sin(angle), i / steps);
  }
}

// The sign on a button, in the box of 24 of art/moveIcons.ts.
export function goldenSign(c: Ctx) {
  c.beginPath();
  along(11, 1.75, -0.35 * Math.PI, (x, y) => c.lineTo(10.4 + x, 13.4 + y));
  c.stroke();
  c.beginPath();
  c.arc(10.4, 13.4, 1.7, 0, 2 * Math.PI);
  c.fill();
}

// Two arms of it on the ground round a crystal, in the violet and the white of the
// other halos (art/passiveHalos.ts).
export function goldenHalo(g: Ground) {
  const { ctx } = g;
  onGround(g, () => {
    ctx.lineCap = 'round';
    for (const [start, width, color] of [
      [0, 0.17, g.still ? 'rgba(150,112,240,' : ''],
      [0, 0.05, g.light ? 'rgba(240,232,255,' : ''],
    ] as [number, number, string][]) {
      if (!color) continue;
      for (const arm of [0, Math.PI]) {
        let last: [number, number] | null = null;
        along(1.7, 1.25, start + arm, (x, y, out) => {
          if (last) {
            // Soft at both ends.
            ctx.strokeStyle = `${color}${(0.75 * Math.min(1, 4 * out, 5 * (1 - out))).toFixed(3)})`;
            ctx.lineWidth = width * (0.35 + 0.65 * out);
            ctx.beginPath();
            ctx.moveTo(...last);
            ctx.lineTo(x, y);
            ctx.stroke();
          }
          last = [x, y];
        });
      }
    }
  });
}

// The spiral of the attack: light in white, for a tint. Made larger it looks the
// same, only turned, so to open it is to turn it.
export const SPIRAL = 'uq-golden-spiral';
const SIDE = 512;
export function ensureSpiral(textures: Phaser.Textures.TextureManager) {
  if (textures.exists(SPIRAL)) return;
  addPaintedTexture(textures, SPIRAL, SIDE, SIDE, (ctx) => {
    ctx.translate(SIDE / 2, SIDE / 2);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let arm = 0; arm < 3; arm++) {
      for (const [width, alpha] of [[0.2, 0.05], [0.1, 0.09], [0.045, 0.2], [0.014, 0.65]]) {
        let last: [number, number, number] | null = null;
        along(0.49 * SIDE, 2, (2 * Math.PI * arm) / 3, (x, y, out) => {
          if (last && Math.hypot(x - last[0], y - last[1]) < 1.5 && out < 1) return;
          if (last) {
            const r = Math.hypot(x, y);
            ctx.strokeStyle = `rgba(255,255,255,${(alpha * Math.min(1, 3.2 * (1 - r / (0.49 * SIDE)))).toFixed(3)})`;
            ctx.lineWidth = Math.max(0.8, width * r);
            ctx.beginPath();
            ctx.moveTo(last[0], last[1]);
            ctx.lineTo(x, y);
            ctx.stroke();
          }
          last = [x, y, out];
        });
      }
    }
    const eye = ctx.createRadialGradient(0, 0, 0, 0, 0, 46);
    eye.addColorStop(0, 'rgba(255,255,255,0.95)');
    eye.addColorStop(0.3, 'rgba(255,255,255,0.4)');
    eye.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = eye;
    ctx.fillRect(-46, -46, 92, 92);
  });
}
