import { FAR_HALF, NEAR_HALF } from '../fronts';
import { outQuad, smooth } from '../attacks';
import { part, type Form } from './perform';

// Eruption. The light of the whole land runs together under the crystal and swells
// up there. Then it goes up as a fountain: a crown of jets that bend over and come
// down on the land in a wide circle, and in the middle one that reaches the sky.
// Each level opens one more crown outside the last.
const JETS = 10;
const JET_MS = 1500;

export const eruption: Form = {
  gather: 1500,
  strike: 2150,
  step: 330,
  fallout: 3200,
  power: 1.5,
  waves: { land: 4, sky: 2 },
  camera: ({ end }) => [
    [0, end.x - 30, end.y + 60, 1.28, 1100],
    [1500, end.x - 30, end.y + 30, 1.12, 640],
  ],
  song: { root: 98, chord: [1, 3 / 2, 2, 5 / 2, 3], type: 'triangle', air: [90, 1500] },
  compose: (kit) => {
    const { low, high, light, pale, unit, level, hits } = kit;
    const streams = kit.waves('ground', 8);
    const behind = kit.waves('curtain', 2 + level, true);
    const before = kit.waves('curtain', 2 + level, true, true);
    return ({ now, gathered, flown, since, after, fading }) => {
      if (since < 0) {
        for (let k = 0; k < 8; k++) {
          const t = part(now, 60 + 220 * k, 950);
          if (t > 0 && t < 1) streams.add(0.12 + 5 * (1 - t) ** 1.5, 0.2 + 0.45 * (1 - t), Math.sin(Math.PI * t ** 0.8));
        }
        // It swells, and trembles more and more.
        const strain = smooth(gathered) + 0.5 * flown;
        const shake = 1 + 0.07 * strain * Math.sin(now / 28);
        for (let k = 0; k < 4; k++) kit.hoop(k ? high : low, (0.95 - 0.2 * k) * shake, 0.028 * k * strain, 0.12, smooth(gathered * 2 - 0.25 * k), k % 2 ? pale : light);
        const tall = 0.5 * strain * unit * shake;
        behind.add(1.05 * unit, tall, 0.8 * smooth(gathered), FAR_HALF);
        before.add(1.05 * unit, tall, 0.6 * smooth(gathered), NEAR_HALF);
        return;
      }
      hits.forEach((hit, i) => {
        const past = now - hit;
        if (past < 0) return;
        const reach = 2.3 + 0.7 * i;
        const tall = (0.42 + 0.1 * i) * (i === level ? 1.15 : 1);
        const crown = part(now, hit, 900);
        behind.add((0.6 + 0.9 * outQuad(crown)) * unit, 1.7 * unit * Math.sin(Math.PI * Math.min(1, crown + 0.12)), 0.9 * (1 - crown), FAR_HALF);
        before.add((0.6 + 0.9 * outQuad(crown)) * unit, 1.7 * unit * Math.sin(Math.PI * Math.min(1, crown + 0.12)), 0.6 * (1 - crown), NEAR_HALF);
        // The light runs along each jet, out of the land and down to it again. The
        // last crown keeps on flowing.
        const flows = i === level ? 2600 : 900;
        for (let j = 0; j < JETS; j++) {
          const angle = (2 * Math.PI * (j + 0.5 * (i % 2))) / JETS + 0.2;
          const delay = 38 * ((j * 3) % JETS);
          const [front, end] = [(past - delay) / JET_MS, (past - delay - flows) / JET_MS];
          if (front <= 0 || end >= 1) continue;
          const [a, b] = [Math.max(0, end), Math.min(1, front * (1.5 - 0.5 * Math.min(1, front)))];
          const placeOf = (s: number) => kit.around(angle, 0.15 + reach * s, 4 * tall * s * (1 - s));
          high.line(18, (t, dot) => {
            const s = a + (b - a) * t;
            const seen = placeOf(s);
            const surge = 0.65 + 0.35 * Math.sin(16 * s - now / 62 + j);
            Object.assign(dot, { x: seen.x, y: seen.y, w: seen.px * unit * (0.17 - 0.07 * s) * (0.75 + 0.4 * surge), a: (i === level ? fading : 0.8) * surge * smooth((s - a) / 0.08 + (a ? 0 : 1)) * 1.15 * kit.clearOf(seen), tint: j % 2 ? pale : light });
          });
          if (b < 1) {
            const seen = placeOf(b);
            high.mark('dot', seen.x, seen.y, 0.75 * seen.px * unit, 0.75 * seen.px * unit, 0, 0.9 * kit.clearOf(seen));
          }
          // Where it comes down the land rings.
          for (let k = 0; k < 2; k++) {
            const t = ((past - delay - 0.72 * JET_MS) / 620 + k / 2) % 1;
            if (past - delay < (0.72 + 0.4 * k) * JET_MS || end > 0) continue;
            kit.hoopAt(low, kit.around(angle, 0.15 + reach, 0), (8 + 46 * t) * unit, 0.85 * (1 - t) * fading);
          }
        }
      });
      // The one in the middle reaches the sky, with rings of its light.
      const up = outQuad(part(since, 0, 750));
      kit.beam(high, 0.5 + 0.06 * Math.sin(now / 45), (0.55 + 0.45 * Math.exp(-after / 700)) * fading, up);
      for (let k = 0; k < 7 + level; k++) {
        const t = part(since, 120 + 260 * k, 1150);
        kit.hoop(high, 0.45 + 1.5 * t * t, 0.95 * outQuad(t), 0.17, 1.1 * (1 - t) * smooth(t * 9), k % 2 ? pale : light);
      }
    };
  },
};
