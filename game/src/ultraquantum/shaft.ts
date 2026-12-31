import type Phaser from 'phaser';
import { paintRows } from '../art/paintedTexture';

// A shaft of light: brightest near its foot, soft at the foot itself, and gone at
// the other end.
export const SHAFT = 'uq-shaft';
const [W, H] = [64, 256];

export function ensureShaft(textures: Phaser.Textures.TextureManager) {
  paintRows(textures, SHAFT, W, H, H, () => {
    const across = Float64Array.from({ length: W }, (_, x) => Math.pow(Math.max(0, 1 - Math.abs((x + 0.5) / (W / 2) - 1)), 1.9));
    return (data, y, at) => {
      const up = (H - y - 0.5) / H;
      const foot = Math.min(1, up / 0.07);
      const along = Math.pow(1 - up, 1.1) * foot * foot * (3 - 2 * foot);
      for (let x = 0; x < W; x++, at += 4) {
        data[at] = data[at + 1] = data[at + 2] = 255;
        data[at + 3] = Math.round(255 * along * across[x]);
      }
    };
  });
}
