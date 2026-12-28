import type Phaser from 'phaser';
import { addCanvasTexture } from '../art/paintedTexture';

// A shaft of light: brightest near its foot, soft at the foot itself, and gone at
// the other end.
export const SHAFT = 'uq-shaft';
export function ensureShaft(textures: Phaser.Textures.TextureManager) {
  if (textures.exists(SHAFT)) return;
  const [w, h] = [64, 256];
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = canvas.getContext('2d')!;
  const pixels = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const up = (h - y - 0.5) / h;
    const foot = Math.min(1, up / 0.07);
    const along = Math.pow(1 - up, 1.1) * foot * foot * (3 - 2 * foot);
    for (let x = 0; x < w; x++) {
      const across = Math.max(0, 1 - Math.abs((x + 0.5) / (w / 2) - 1));
      pixels.data.set([255, 255, 255, Math.round(255 * along * Math.pow(across, 1.9))], 4 * (y * w + x));
    }
  }
  ctx.putImageData(pixels, 0, 0);
  addCanvasTexture(textures, SHAFT, canvas);
}
