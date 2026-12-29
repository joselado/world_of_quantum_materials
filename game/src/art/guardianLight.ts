import Phaser from 'phaser';
import { blend } from './colors';
import { addPainting } from '../scenes/overworld/farLand';

// The light on a guardian's hill: a soft shaft that comes down from above and
// widens to the ground, and the pool it makes there, white in the middle and in the
// guardian's own colour toward its rim, so that it shows on pale ground and on dark.
// It is one painting with the ordinary blend, since a change of blend costs the
// graphics card two milliseconds a frame.
const W = 260;
const H = 330;
const FOOT = 34;

// Paints another light in the place of this one, on a canvas of a width and a height
// with the ground `foot` above its end.
export type PaintHill = (ctx: CanvasRenderingContext2D, w: number, h: number, foot: number, color: number) => void;

// `key` names the painting, for a land that has more than one of them.
export function addGuardianLight(scene: Phaser.Scene, color: number, paint?: PaintHill, key = 'guardian-light'): Phaser.GameObjects.Container {
  const tone = (white: number, alpha: number) => {
    const c = blend(color, 0xffffff, white);
    return `rgba(${c >> 16},${(c >> 8) & 255},${c & 255},${alpha})`;
  };
  const image = addPainting(scene, key, W, H, (ctx) => {
    if (paint) return paint(ctx, W, H, FOOT, color);
    const ground = H - FOOT;
    // The shaft, line by line: clear at the top, strongest low down, and with no
    // edge at its sides.
    for (let y = 0; y < ground; y += 2) {
      const t = y / ground;
      const half = 34 + 62 * t;
      const a = 0.62 * Math.min(1, t * 1.6) ** 1.6;
      const g = ctx.createLinearGradient(W / 2 - half, 0, W / 2 + half, 0);
      for (const [at, k, white] of [[0, 0, 0.1], [0.2, 0.2, 0.15], [0.38, 0.7, 0.4], [0.5, 1, 0.75], [0.62, 0.7, 0.4], [0.8, 0.2, 0.15], [1, 0, 0.1]]) g.addColorStop(at, tone(white, a * k));
      ctx.fillStyle = g;
      ctx.fillRect(0, y, W, 2);
    }
    // It ends on the ground in an ellipse.
    ctx.translate(W / 2, ground);
    ctx.scale(1, FOOT / (W / 2));
    const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, W / 2);
    for (const [at, k, white] of [[0, 1, 0.95], [0.22, 0.9, 0.7], [0.45, 0.6, 0.2], [0.72, 0.24, 0.05], [1, 0, 0]]) pool.addColorStop(at, tone(white, k));
    ctx.fillStyle = pool;
    ctx.fillRect(-W / 2, -W / 2, W, W);
  });
  image.setOrigin(0.5, 1 - FOOT / H).setPosition(0, 0);
  return scene.add.container(0, 0, [image]);
}
