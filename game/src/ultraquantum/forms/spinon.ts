import { outQuad, smooth } from '../attacks';
import { part, type Form } from './perform';

// Spinon Swap. A bond of two spins is drawn out over the whole land, and at its
// ends are two halves of one excitation. They cost nothing to keep apart, so they
// run as far as the arena goes, and the bond between them stands over it as one
// great arch.
const ARCHES = 3;

export const spinon: Form = {
  gather: 620,
  strike: 1280,
  step: 240,
  fallout: 2400,
  waves: { land: 3 },
  song: { root: 174.6, chord: [1, 3 / 2, 2, 9 / 4], glide: 1.5, air: [1800, 500] },
  compose: (kit) => {
    const { high, low, from, unit, pale, light, level } = kit;
    // The other half goes to the far side of the land.
    const away = { x: from.x < 0 ? -4.6 : 5.6, z: 6, h: 0.4 };
    return ({ now, gathered, flown, since, after, fading }) => {
      if (since < 0) {
        const go = flown * flown * (3 - 2 * flown);
        const [one, two] = [kit.way(go, 0.2), { x: from.x + (away.x - from.x) * go, z: from.z + (away.z - from.z) * go, h: from.h + (away.h - from.h) * go }];
        const sway = 0.05 * (1 - gathered) + 0.09 * gathered;
        const ends = [one, two].map((p, i) => kit.see({ ...p, x: p.x + (i ? -1 : 1) * sway * (1 + Math.sin(now / 90)) }));
        high.line(40, (t, dot) => {
          const [a, b] = ends;
          const px = a.px + (b.px - a.px) * t;
          const wave = Math.sin(Math.PI * t) * Math.sin(9 * t - now / 70) * 0.09 * px * go;
          Object.assign(dot, { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t + wave - 0.5 * px * go * Math.sin(Math.PI * t), w: 0.09 * px * (1 - 0.45 * Math.sin(Math.PI * t) * go), a: smooth(gathered) * (1 - 0.35 * go) });
        });
        ends.forEach(({ x, y, px }, i) => {
          const size = px * (0.4 + 0.25 * smooth(gathered));
          high.mark('dot', x, y, size, size, 0, smooth(gathered * 2), i ? pale : light);
          high.mark('arrow', x, y, 0.5 * px, 0.75 * px, i ? Math.PI : 0, smooth(gathered * 2));
        });
        return;
      }
      // The two run apart along the land, and the arch between them rises.
      const wide = 5.4 * outQuad(part(since, 0, 1500));
      const tall = 0.86 * outQuad(part(since, 0, 1250));
      for (let k = 0; k < ARCHES + level; k++) {
        const inner = 1 - 0.13 * k;
        // The bonds of the liquid are in all ways at once, and the arches share the
        // light in turns.
        const share = k ? 0.4 + 0.35 * Math.sin(now / 170 + 2.1 * k) : 1;
        high.line(60, (t, dot) => {
          const angle = Math.PI * t;
          const seen = kit.around(0, wide * inner * Math.cos(angle), tall * inner * Math.sin(angle));
          Object.assign(dot, { x: seen.x, y: seen.y, w: 0.2 * seen.px * unit * (k ? 0.6 : 1), a: 1.1 * share * fading, tint: k % 2 ? pale : light });
        });
      }
      for (const side of [-1, 1]) {
        const seen = kit.around(0, side * wide, 0.02);
        const size = seen.px * unit * (1.7 + 0.2 * Math.sin(now / 80));
        low.mark('dot', seen.x, seen.y, size, size, 0, fading);
        high.mark('arrow', seen.x, seen.y - 0.3 * size, 0.75 * size, 1.15 * size, side < 0 ? Math.PI : 0, fading);
      }
      kit.beam(high, 0.18, 0.8 * Math.exp(-after / 350));
    };
  },
};
