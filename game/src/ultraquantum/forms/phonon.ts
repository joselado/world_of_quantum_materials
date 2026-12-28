import { smooth } from '../attacks';
import { part, swell, type Form } from './perform';

// Phonon Beam. The land is a crystal lattice, with a site at every crossing. A
// pulse in which the sites come close to each other runs along one straight row,
// and the hit makes the whole lattice swing: it rises in the middle like a cloth,
// and the wave runs out through all of it.
const [ACROSS, DEEP, STEP] = [19, 10, 0.68];

export const phonon: Form = {
  gather: 560,
  strike: 1140,
  step: 220,
  fallout: 2250,
  waves: { land: 3 },
  song: { root: 146.8, chord: [1, 5 / 4, 3 / 2, 2], type: 'triangle', beats: [0.2, 0.4, 0.55, 0.7, 0.82, 0.92], air: [200, 1500] },
  compose: (kit) => {
    const { low, high, to, unit, sky, pale, light, level } = kit;
    const sites = Array.from({ length: ACROSS * DEEP }, () => ({ x: 0, y: 0, px: 0, a: 0 }));
    // The crystal stands on a crossing, and near the eye the sites are closer.
    const step = STEP * unit;
    const [x0, z0] = [to.x - Math.round(Math.min((to.x + 5.8) / step, ACROSS / 2)) * step, to.z - Math.floor((to.z - 1) / step) * step];
    return ({ gathered, flown, since, after, fading }) => {
      if (since < 0) {
        const middle = 1.15 * flown - 0.05;
        for (let i = 0; i <= 22; i++) {
          const rest = i / 22;
          const near = Math.exp(-(((rest - middle) / 0.12) ** 2));
          const at = rest - 0.045 * Math.sin((rest - middle) * 14) * near;
          const seen = kit.see(kit.way(at, 0));
          const size = seen.px * (0.2 + 0.4 * near);
          high.mark('dot', seen.x, seen.y, size, size, 0, smooth(3 * gathered - 2 * rest) * (0.45 + 0.6 * near));
        }
        high.line(30, (t, dot) => {
          const seen = kit.see(kit.way(t, 0));
          Object.assign(dot, { x: seen.x, y: seen.y, w: 0.05 * seen.px, a: 0.4 * smooth(3 * gathered - 2 * t) + 0.7 * Math.exp(-(((t - middle) / 0.12) ** 2)) });
        });
      }
      const seenAll = 0.28 * smooth(gathered) + (since < 0 ? 0 : 0.75 * smooth(since / 200));
      const lift = sky * (0.62 + 0.06 * level) * swell(part(since, 0, 1900)) ** 0.75;
      const swing = since < 0 ? 0 : Math.exp(-after / 1050) * (1 + 0.2 * level);
      for (let j = 0; j < DEEP; j++) for (let i = 0; i < ACROSS; i++) {
        const site = sites[j * ACROSS + i];
        const [x, z] = [x0 + i * step, z0 + j * step];
        const r = Math.hypot(x - to.x, z - to.z) / unit;
        const come = smooth((since / 210 - r) / 1.2);
        const wave = swing * come * Math.cos(1.5 * r - since / 125);
        // The middle rises highest, and the sites also move along the way of the wave.
        const h = since < 0 ? 0 : lift * Math.exp(-((r / 1.75) ** 2)) * (1 + 0.16 * Math.cos(2.4 * r - since / 85)) + 0.22 * wave;
        const push = (0.16 * wave) / Math.max(0.4, r);
        Object.assign(site, kit.see({ x: x + (x - to.x) * push, z: z + (z - to.z) * push, h }));
        site.a = seenAll * fading * Math.exp(-r / 6) * smooth((z - 0.8) / 0.4) * (0.55 + 0.9 * Math.max(0, wave));
      }
      const thread = (n: number, of: (k: number) => number) =>
        low.line(n - 1, (t, dot) => {
          const site = sites[of(Math.round(t * (n - 1)))];
          Object.assign(dot, { x: site.x, y: site.y, w: 0.055 * site.px, a: 0.85 * site.a });
        });
      for (let j = 0; j < DEEP; j++) thread(ACROSS, (k) => j * ACROSS + k);
      for (let i = 0; i < ACROSS; i++) thread(DEEP, (k) => k * ACROSS + i);
      for (const site of sites) low.mark('dot', site.x, site.y, 0.3 * site.px, 0.3 * site.px, 0, 1.3 * site.a, pale);
      if (since < 0) return;
      // The beam goes up through the lattice, and its pulse with it.
      kit.beam(high, 0.24, (0.3 + 0.7 * Math.exp(-after / 450)) * fading);
      for (let k = 0; k < 9; k++) {
        const up = part(since, 60 + 110 * k, 1300);
        const seen = kit.around(0, 0, 0.9 * up);
        const size = 0.55 * seen.px * unit * (1 - 0.4 * up);
        if (up > 0 && up < 1) high.mark('dot', seen.x, seen.y, size, size, 0, (1 - up) * smooth(up * 9), k % 2 ? light : pale);
      }
    };
  },
};
