import { outQuad, smooth } from '../attacks';
import { part, type Form } from './perform';

// Ferron Switch. The polarization knows two ways, up and down, and between them it
// snaps. The whole land is one domain that points down. The hit turns it over: a
// wall runs outward, and behind it every needle stands up and sends its light into
// the sky.
const FLIPS = 3;
const [ACROSS, DEEP] = [11, 5];

export const ferron: Form = {
  gather: 560,
  strike: 1240,
  step: 230,
  fallout: 2300,
  waves: { land: 2 },
  song: { root: 233.1, chord: [1, 5 / 4, 3 / 2, 2], type: 'triangle', beats: [0.5, 0.68, 0.86], air: [900, 3400] },
  compose: (kit) => {
    const { low, high, to, unit, light, pale, level } = kit;
    // Rows that lie one behind the other, each half a step beside the last.
    const needles = Array.from({ length: ACROSS * DEEP }, (_, n) => {
      const [i, j] = [n % ACROSS, Math.floor(n / ACROSS)];
      const [x, z] = [to.x + (i - (ACROSS - 1) / 2 + 0.5 * (j % 2)) * 1.15, 1.45 + 1.45 * j];
      return { ...kit.see({ x, z, h: 0 }), r: Math.hypot(x - to.x, z - to.z) / unit, near: smooth((z - 0.8) / 0.8) };
    });
    return ({ now, gathered, flown, since, after, fading }) => {
      // Down before the wall comes by, and up behind it.
      const wall = 8 * outQuad(part(since, 0, 1350));
      for (const { x, y, px, r, near } of needles) {
        const up = since < 0 ? 0 : smooth((wall - r) / 0.45);
        const bright = near * (since < 0 ? 0.35 * smooth(gathered) : (0.35 + 0.65 * up) * fading);
        const tall = px * 0.62 * (1 + 0.5 * up);
        low.mark('arrow', x, y - 0.4 * tall, 0.6 * px, tall, Math.PI * (1 - up), bright, up > 0.5 ? light : pale);
        if (up > 0.5) low.line(1, (t, dot) => Object.assign(dot, { x, y: y - 0.7 * tall - t * px * 1.7 * up, w: 0.09 * px, a: 0.7 * (1 - t) * bright }));
      }
      if (since >= 0) kit.hoop(low, wall, 0, 0.2, fading * (1 - part(since, 900, 450)), 0xffffff);
      // One needle leads. It snaps over on its way, and stands up at the end.
      const s = flown * FLIPS;
      const turn = since < 0 ? Math.PI * (Math.floor(s) + smooth(((s % 1) - 0.55) / 0.3)) : 0;
      if (since < 0) {
        const seen = kit.see(kit.way(flown, 0.2));
        const size = seen.px * (0.5 + 0.6 * smooth(gathered));
        for (const side of [-1, 1]) high.mark('needle', seen.x + side * 0.16 * size, seen.y, 0.6 * size, 1.15 * size, turn, 0.6 * smooth(gathered * 2), pale);
        high.mark('needle', seen.x, seen.y, 0.8 * size, 1.35 * size, turn, smooth(gathered * 2));
        return;
      }
      for (let k = 0; k < 3 + level; k++) {
        const t = part(since, 210 * k, 1500);
        if (t <= 0 || t >= 1) continue;
        const seen = kit.around(0, 0, 0.12 + 0.72 * outQuad(t));
        const size = seen.px * unit * (2.4 - 0.3 * k);
        high.mark('arrow', seen.x, seen.y, size, size * 1.35, 0, 1.2 * (1 - t) ** 0.8 * smooth(t * 9), k % 2 ? pale : light);
      }
      kit.beam(high, 0.3, (0.35 + 0.65 * Math.exp(-after / 500)) * fading);
      for (const side of [-1, 1]) high.line(12, (t, dot) => {
        const seen = kit.around(0, side * (0.75 + 0.35 * t), 0.75 * t * smooth(since / 700));
        Object.assign(dot, { x: seen.x, y: seen.y, w: 0.12 * seen.px * unit, a: 0.7 * (1 - t) * fading * (0.8 + 0.2 * Math.sin(now / 80)) });
      });
    };
  },
};
