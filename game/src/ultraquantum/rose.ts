import Phaser from 'phaser';
import { fxImage } from '../art/attackFx';
import { paintRows } from '../art/paintedTexture';
import type { Stage } from './attacks';

// The rose of Cataclysm: what ten plane waves make where they meet, one from
// every tenth of a turn. It is the pattern of a quasicrystal, with order
// everywhere and no period. It lies twice on itself and the two layers turn
// against each other, so a moire moves through it.
const KEY = 'uq-rose';
const SIZE = 1024;
const WAVES = 5;
// Pixels from one crest of a wave to the next.
const CREST = 46;
const ROWS_AT_ONCE = 20;

// Two waves that run against each other make one cosine. That of a pixel is put together of
// the cosines and sines of its column and of its row, since a million pixels take five each.
const cosinesOf = (part: number, shift: number) => Float64Array.from({ length: SIZE }, (_, at) => Math.cos(((2 * Math.PI * part) / CREST) * (at + 0.5 - SIZE / 2) - shift));
const wavesOf = () =>
  Array.from({ length: WAVES }, (_, i) => {
    const [across, down] = [Math.cos((Math.PI * i) / WAVES), Math.sin((Math.PI * i) / WAVES)];
    return [across, down].flatMap((part) => [cosinesOf(part, 0), cosinesOf(part, Math.PI / 2)]);
  });

// Paints the next rows of it, and true once it is a texture.
export const paintRose = (textures: Phaser.Textures.TextureManager) =>
  paintRows(textures, KEY, SIZE, SIZE, ROWS_AT_ONCE, () => {
    const waves = wavesOf();
    return (data, y, at) => {
      const dy = y + 0.5 - SIZE / 2;
      for (let x = 0; x < SIZE; x++, at += 4) {
        const dx = x + 0.5 - SIZE / 2;
        const out = Math.hypot(dx, dy) / (SIZE / 2);
        if (out >= 1) continue;
        let sum = 0;
        for (const [cosX, sinX, cosY, sinY] of waves) sum += cosX[x] * cosY[y] - sinX[x] * sinY[y];
        const bright = Math.max(0, sum / WAVES + 0.12) ** 1.7;
        const rim = Math.exp(-(((out - 0.94) / 0.012) ** 2)) * 0.6 + Math.exp(-(((out - 0.6) / 0.006) ** 2)) * 0.35;
        const alpha = Math.min(1, 1.9 * bright * (1 - 0.4 * out) + rim) * Math.min(1, (1 - out) / 0.05);
        data[at] = data[at + 1] = data[at + 2] = 255;
        data[at + 3] = Math.round(255 * alpha);
      }
    };
  });

// A rose that lies flat, over the land or on the sky.
export class Rose {
  private readonly plane: Phaser.GameObjects.Container;
  private readonly layers: Phaser.GameObjects.Image[];

  constructor({ scene, onLand }: Stage, tints: [number, number]) {
    while (!paintRose(scene.textures));
    this.layers = tints.map((tint) => fxImage(scene, 0, 0, KEY).setPosition(0, 0).setTint(tint));
    this.plane = onLand(scene.add.container(0, 0, this.layers)).setDepth(0).setVisible(false);
  }

  set(x: number, y: number, radius: number, flat: number, turn: number, alpha: number) {
    this.plane.setVisible(alpha > 0.01).setPosition(x, y).setScale(1, flat);
    this.layers.forEach((layer, i) => layer.setDisplaySize(2 * radius * (1 + 0.05 * i), 2 * radius * (1 + 0.05 * i)).setAngle(i ? -turn : turn).setAlpha(Math.min(1, alpha) * (i ? 0.4 : 1)));
  }

  destroy() {
    this.plane.destroy(true);
  }
}
