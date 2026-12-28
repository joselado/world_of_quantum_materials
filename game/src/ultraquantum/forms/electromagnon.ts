import { outQuad, smooth } from '../attacks';
import { part, type Form } from './perform';

// Electromagnon Drive. A spin wave that carries an electric dipole with it: two
// waves at right angles, on one axis and in step, each with its teeth. They cross
// the land together, and with the hit the axis turns upward and they climb it.
const TEETH = 30;

export const electromagnon: Form = {
  gather: 600,
  strike: 1260,
  step: 240,
  fallout: 2300,
  waves: { land: 3 },
  song: { root: 185, chord: [1, 6 / 5, 3 / 2, 5 / 3], type: 'triangle', glide: 0.7, air: [400, 3200] },
  compose: (kit) => {
    const { high, light, pale, unit, level } = kit;
    // The two waves on an axis: `axis` is a place on it, `one` and `two` the ways
    // that the spins and the dipoles go, in pixels.
    const pair = (axis: (t: number) => { x: number; y: number; px: number }, wave: (t: number) => number, one: [number, number], two: [number, number], bright: (t: number) => number) => {
      ([[one, light], [two, pale]] as const).forEach(([[dx, dy], tint]) => {
        high.line(64, (t, dot) => {
          const [at, s] = [axis(t), wave(t)];
          Object.assign(dot, { x: at.x + dx * s * at.px, y: at.y + dy * s * at.px, w: 0.1 * at.px, a: 1.1 * bright(t), tint });
        });
        for (let i = 0; i < TEETH; i++) {
          const t = (i + 0.5) / TEETH;
          const [at, s, a] = [axis(t), wave(t), bright(t)];
          if (a > 0.03) high.line(1, (end, dot) => Object.assign(dot, { x: at.x + dx * s * at.px * end, y: at.y + dy * s * at.px * end, w: 0.055 * at.px, a: 0.75 * a, tint }));
        }
      });
    };
    return ({ now, gathered, flown, since, after, fading }) => {
      if (since < 0) {
        const front = 0.2 * smooth(gathered) + 0.9 * flown;
        pair(
          (t) => kit.see(kit.way(t, 0.16)),
          (t) => Math.sin(24 * t - now / 75),
          [0, -0.4],
          [-0.42, -0.14],
          (t) => smooth((front - t) / 0.12) * smooth((t - front + 0.62) / 0.3) * smooth(gathered * 2)
        );
        return;
      }
      const top = 0.95 * outQuad(part(since, 0, 1250));
      const size = unit * (1 + 0.12 * level) * (0.8 + 0.2 * Math.exp(-after / 700));
      pair(
        (t) => {
          const seen = kit.around(0, 0, 0.02 + t * top);
          return { x: seen.x, y: seen.y, px: seen.px * size };
        },
        (t) => Math.sin(17 * t * Math.max(0.2, top) - now / 105) * (0.35 + 0.9 * t),
        [1.9, 0],
        [-1.2, 0.75],
        (t) => fading * smooth((1 - t) / 0.12) * smooth(t / 0.05)
      );
      kit.beam(high, 0.1, 0.75 * fading);
      for (let k = 0; k < 4 + level; k++) {
        const t = part(since, 300 * k, 1300);
        kit.hoop(high, 0.9 + 2.2 * t, 0.85 * t, 0.1, 0.8 * (1 - t) * smooth(t * 8), k % 2 ? pale : light);
      }
    };
  },
};
