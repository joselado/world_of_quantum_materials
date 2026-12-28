import { WAVELENGTH, FAR_HALF, NEAR_HALF } from '../fronts';
import { outQuad, smooth } from '../attacks';
import { part, type Form } from './perform';

// Vison Loop. A turning loop that carries half a quantum of flux, with its string
// behind it. It lies down around the crystal and stays there, and it changes the
// sign of what goes around it: on the two sides of its string the waves run half a
// wavelength out of step, so a crest meets a trough. The loops that climb are bright
// on one side and on the other in turns.
export const vison: Form = {
  gather: 600,
  strike: 1280,
  step: 240,
  fallout: 2400,
  waves: {},
  song: { root: 185, chord: [1, 6 / 5, 7 / 5, 2], glide: 1.35, air: [2200, 700] },
  compose: (kit) => {
    const { low, high, light, pale, unit, level, hits, from, to } = kit;
    const land = kit.waves('ground', 12, true);
    return ({ now, gathered, flown, since, after, fading }) => {
      const turn = now / 90;
      // Bright on one side, and the bright side runs around.
      const loop = (pen: typeof high, at: { x: number; z: number; h: number }, r: number, width: number, phase: number, alpha: number, tint: number) => {
        if (alpha <= 0.01) return;
        pen.line(48, (t, dot) => {
          const angle = 2 * Math.PI * t;
          const z = at.z + r * Math.sin(angle);
          const seen = kit.see({ x: at.x + r * Math.cos(angle), z, h: at.h });
          const side = 0.5 + 0.5 * Math.cos(angle - phase);
          Object.assign(dot, { x: seen.x, y: seen.y, w: seen.px * width * (0.55 + 0.75 * side), a: alpha * (0.35 + 0.8 * side) * smooth((z - 0.7) / 0.4), tint });
        });
      };
      if (since < 0) {
        const at = kit.way(flown, 0.14);
        const r = (0.1 + 0.2 * smooth(gathered)) * (0.6 + 0.4 * unit);
        for (let k = 0; k < 3; k++) loop(high, { ...at, h: at.h + (k - 1) * 0.1 }, r * (1 - 0.12 * Math.abs(k - 1)), 0.055, turn + Math.PI * k, smooth(gathered * 2), k === 1 ? light : pale);
        // The string: which bonds it goes through is a choice, so it is only a row
        // of dashes.
        for (let i = 0; i < 16; i++) {
          const t = (i + 0.5) / 16;
          if (t > flown) break;
          const seen = kit.see({ ...kit.way(t, 0), h: 0 });
          low.mark('dot', seen.x, seen.y, 0.36 * seen.px, 0.16 * seen.px, 0, 0.75);
        }
        return;
      }
      hits.forEach((hit, i) => {
        const gone = part(now, hit, 2900);
        if (now < hit || gone >= 1) return;
        const r = 0.2 + (5.6 + i) * outQuad(gone);
        for (let k = 0; k < 3; k++) {
          const at = r - k * WAVELENGTH;
          const alpha = 1.1 * (1 - 0.25 * k) * (1 - gone) ** 1.1;
          land.add(at, 0.6 * WAVELENGTH, alpha, FAR_HALF);
          land.add(at + WAVELENGTH / 2, 0.6 * WAVELENGTH, alpha, NEAR_HALF);
        }
      });
      // The loop on the land, and the string that ends in it.
      const lies = (0.5 + 0.95 * outQuad(part(since, 0, 500))) * unit;
      loop(low, { ...to, h: 0 }, lies, 0.2 * unit, turn / 2, fading, light);
      loop(low, { ...to, h: 0 }, 0.78 * lies, 0.1 * unit, turn / 2 + Math.PI, fading, pale);
      for (let i = 0; i < 16; i++) {
        const t = (i + 0.5) / 16;
        const seen = kit.see({ x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t, h: 0 });
        low.mark('dot', seen.x, seen.y, 0.36 * seen.px, 0.16 * seen.px, 0, 0.8 * fading * (1 - part(since, 300, 1300)));
      }
      for (let k = 0; k < 7 + level; k++) {
        const t = part(since, 130 * k, 1650);
        if (t <= 0 || t >= 1) continue;
        loop(high, { ...to, h: kit.sky * 0.88 * outQuad(t) }, (0.9 + 2.1 * t) * unit, 0.15 * unit, turn / 2 + Math.PI * k, 1.15 * (1 - t) ** 0.8 * smooth(t * 8), k % 2 ? pale : light);
      }
      kit.beam(high, 0.16, 0.8 * Math.exp(-after / 420) + 0.2 * fading);
    };
  },
};
