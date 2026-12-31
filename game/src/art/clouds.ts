import type Phaser from 'phaser';
import { blend } from './colors';

// The fair-weather clouds of the daylight worlds (`Biome.clouds`), for the
// overworld's sky (scenes/overworld/sky.ts) and the battle arena's
// (scenes/BattleScene.ts). Each cloud is a heap of ellipses standing on one
// low base, drawn once and never repainted.
//
// A lobe is [x, y, half width, half height] about the cloud's own middle, in
// pixels at scale 1.
type Lobe = [number, number, number, number];

export type CloudShape = 'heap' | 'bank' | 'puff' | 'wisp' | 'tower';

const CLOUDS: Record<CloudShape, Lobe[]> = {
  heap: [[-27, 5, 18, 8], [-9, -4, 18, 13], [13, 0, 17, 11], [31, 6, 14, 6], [2, 7, 40, 6]],
  bank: [[-46, 4, 18, 5], [-23, -1, 21, 8], [5, -4, 20, 10], [31, 0, 22, 8], [55, 4, 15, 5], [4, 6, 60, 5]],
  puff: [[-10, 2, 14, 7], [6, -2, 12, 9], [18, 4, 9, 5]],
  wisp: [[-34, 1, 30, 2.6], [4, -3, 36, 3], [40, 2, 24, 2.2]],
  tower: [[-20, -3, 14, 11], [-8, -12, 11, 10], [6, 1, 18, 8], [30, 4, 18, 6], [52, 7, 12, 3.6], [12, 7, 46, 5]],
};

// The underside, as a share of the sky's own colour mixed into the white, and
// how far the lit part is raised off it.
const UNDERSIDE = 0.34;
const LIT_LIFT = 2.4;

// Both coats are opaque: lobes of a translucent white show every overlap
// inside the cloud, where opaque ones close into one outline. `light` is what falls on
// it, the white of the day if nothing else is said.
export function drawCloud(g: Phaser.GameObjects.Graphics, x: number, y: number, shape: CloudShape, scale: number, sky: number, light = 0xffffff) {
  const coat = (color: number, lift: number, shrink: number) => {
    g.fillStyle(color, 1);
    for (const [lx, ly, rx, ry] of CLOUDS[shape]) {
      g.fillEllipse(x + lx * scale, y + (ly - lift) * scale, 2 * rx * shrink * scale, 2 * ry * shrink * scale);
    }
  };
  coat(blend(light, sky, UNDERSIDE), 0, 1);
  coat(blend(light, sky, 0.06), LIT_LIFT * (shape === 'wisp' ? 0.35 : 1), 0.92);
}
