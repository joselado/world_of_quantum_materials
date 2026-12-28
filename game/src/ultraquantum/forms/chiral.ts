import { outQuad, smooth } from '../attacks';
import { part, type Form, type Place } from './perform';

// Chiral Current. A light that can only run one way, around the edge of the whole
// arena, and that nothing turns back. Both crystals stand on this edge. It runs from
// the one to the other, goes through, and goes on, and the edge itself winds up
// into the sky with the light still running in it.
const COILS = 4;
const MIDDLE = { x: 0.3, z: 3.6 };

export const chiral: Form = {
  gather: 560,
  strike: 1360,
  step: 260,
  fallout: 2400,
  waves: { land: 3 },
  song: { root: 207.7, chord: [1, 9 / 8, 5 / 4, 3 / 2, 15 / 8], beats: [0.1, 0.25, 0.4, 0.52, 0.64, 0.74, 0.83, 0.91], air: [700, 3000] },
  compose: (kit) => {
    const { from, to, low, high, light, pale, level, sky } = kit;
    // The ellipse through both crystals.
    const [p, q] = [from, to].map((s) => [(s.x - MIDDLE.x) ** 2, (s.z - MIDDLE.z) ** 2]);
    const det = p[0] * q[1] - p[1] * q[0];
    const [a, b] = [(q[1] - p[1]) / det, (p[0] - q[0]) / det].map((v) => (v > 0.01 ? Math.min(7, 1 / Math.sqrt(v)) : 6));
    const angleOf = (s: Place) => Math.atan2((s.z - MIDDLE.z) / b, (s.x - MIDDLE.x) / a);
    const start = angleOf(from);
    const round = ((angleOf(to) - start) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
    const edge = (pen: typeof low, head: number, h: number, shrink: number, still: number, bright: number, tail: number, tint: number) => {
      if (bright <= 0.01) return;
      pen.line(96, (t, dot) => {
        const s = t ** 1.7;
        const angle = head - 2 * Math.PI * s;
        const z = MIDDLE.z + shrink * b * Math.sin(angle);
        const seen = kit.see({ x: MIDDLE.x + shrink * a * Math.cos(angle), z, h });
        const lit = Math.exp((-2 * Math.PI * s) / tail) * smooth(t / 0.03);
        Object.assign(dot, { x: seen.x, y: seen.y, w: seen.px * (0.07 + 0.13 * lit), a: bright * (still + (1.15 - still) * lit) * smooth((z - 0.7) / 0.5), tint });
      });
    };
    return ({ now, gathered, flown, since, after, fading }) => {
      // Once around while it gathers, and then on to the one that is hit.
      const run = since < 0 ? 2 * Math.PI * (gathered - 1) * 0.6 + round * (0.35 * flown + 0.65 * flown * flown) : round + since / 150;
      const head = start + run;
      const on = smooth(gathered * 2) * fading;
      edge(low, head, 0, 1, 0.22 + (since < 0 ? 0 : 0.3), on, since < 0 ? 1.4 : 2.6, light);
      for (let k = 1; k <= level; k++) edge(low, head - (2 * Math.PI * k) / (level + 1), 0, 1, 0, on * smooth(now / 900), 1.2, pale);
      const seen = kit.see({ x: MIDDLE.x + a * Math.cos(head), z: MIDDLE.z + b * Math.sin(head), h: 0 });
      low.mark('dot', seen.x, seen.y, 0.8 * seen.px, 0.8 * seen.px, 0, on);
      if (since < 0) return;
      // The edge winds up into the sky, all of it one way, and closes over the crystal
      // that was hit. The light runs up along it.
      const top = 0.93 * outQuad(part(since, 40, 1500));
      for (let k = 0; k <= Math.min(2, level); k++) {
        high.line(190, (t, dot) => {
          const up = t * top;
          const shrink = 1 - 0.86 * up ** 0.8;
          const angle = head * 0.35 + (2 * Math.PI * k) / 3 + 2 * Math.PI * COILS * up;
          const z = MIDDLE.z + (to.z - MIDDLE.z) * up + shrink * b * Math.sin(angle);
          const seen = kit.see({ x: MIDDLE.x + (to.x - MIDDLE.x) * up + shrink * a * Math.cos(angle), z, h: sky * up });
          const lit = (0.5 + 0.5 * Math.cos(2 * Math.PI * (5 * up - now / 700))) ** 2;
          Object.assign(dot, { x: seen.x, y: seen.y, w: Math.min(20, seen.px * (0.08 + 0.12 * lit)), a: (k ? 0.6 : 1) * (0.35 + 0.8 * lit) * fading * smooth((1 - t) / 0.08) * smooth((z - 0.75) / 0.6), tint: k ? pale : light });
        });
      }
      kit.beam(high, 0.2, 0.9 * Math.exp(-after / 420) + 0.15 * fading);
    };
  },
};
