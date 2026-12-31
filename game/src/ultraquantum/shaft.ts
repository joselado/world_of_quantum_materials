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

// The light in the flame of the state (whirl.ts): widest low, narrower toward its point and
// soft at every edge. `wide` is the shape of the flame, 1 where it is widest.
export const FLAME = 'uq-flame';
const FLAME_W = 128;
export function ensureFlame(textures: Phaser.Textures.TextureManager, wide: (up: number) => number) {
  paintRows(textures, FLAME, FLAME_W, H, H, () => (data, y, at) => {
    const up = (H - y - 0.5) / H;
    const foot = Math.min(1, up / 0.12);
    const along = foot * foot * (3 - 2 * foot) * Math.pow(1 - up, 0.6);
    const half = Math.max(0.03, wide(up)) * (FLAME_W / 2);
    for (let x = 0; x < FLAME_W; x++, at += 4) {
      const across = Math.max(0, 1 - Math.abs(x + 0.5 - FLAME_W / 2) / half);
      data[at] = data[at + 1] = data[at + 2] = 255;
      data[at + 3] = Math.round(255 * along * Math.pow(across, 1.4));
    }
  });
}
