import { FIELD_H } from '../../scenes/battle/hud';
import { FX_TEX, shellDisplaySize } from '../../art/fxTextures';
import { placeAt } from '../../art/attackAnalytics';
import { farX, outQuad, smooth } from '../attacks';
import { part, type Form } from './perform';

// Nova. A star is made over the crystal, out of the light of the whole arena. It
// grows, draws in until it is small and white, and shines out: one shell of light
// after the other, and three rings, one around its middle and one over each of its
// poles. What is left does not go out. It rises, with a crown of rays, as the sun of
// this place.
const STAR_UP = 0.4;
const ARMS = 14;
const RAYS = 22;

export const nova: Form = {
  gather: 3000,
  strike: 3700,
  step: 560,
  fallout: 4700,
  ember: 800,
  power: 2.1,
  waves: { land: 5, sky: 4 },
  breaks: 'nova',
  camera: ({ end }) => [
    [0, end.x - 30, end.y + 10, 1.2, 850],
    [900, farX(end), FIELD_H / 2 - 120, 0.62, 1700],
    [3000, farX(end), FIELD_H / 2 - 95, 0.74, 700],
  ],
  song: { root: 82.4, chord: [1, 5 / 4, 3 / 2, 2, 5 / 2, 3], air: [200, 3800] },
  compose: (kit) => {
    const { low, high, light, pale, unit, level, hits, end } = kit;
    const image = (key: string, depth: number, tint?: number) => kit.image(key, depth, tint);
    const star = { halo: image(FX_TEX.glow, 60, light), shell: image(FX_TEX.shell, 60, light), skin: image(FX_TEX.plasma, 60, pale), core: image(FX_TEX.glow, 61), flare: image(FX_TEX.flare, 61) };
    const shells = [...hits, 0].map((_, i) => image(FX_TEX.shell, 60, i % 2 ? pale : light));
    const [birth, high1] = [kit.around(0, 0, STAR_UP), kit.around(0, 0, 0.86)];
    return ({ now, gathered, flown, since, after, fading, glow }) => {
      const last = hits[level];
      const rise = smooth(part(after, 900, 2300));
      const [x, y] = [birth.x, birth.y + (high1.y - birth.y) * rise + 5 * Math.sin(now / 260)];
      if (since < 0) {
        // The light winds into it from all sides, from the land and from the sky.
        const pull = smooth(gathered) * (1 - 0.6 * flown);
        for (let k = 0; k < ARMS; k++) {
          const base = (2 * Math.PI * k) / ARMS;
          high.line(34, (t, dot) => {
            const s = 1 - t;
            const r = 30 + 560 * s ** 1.25;
            const angle = base + 1.5 * s - now / 1500;
            const run = 0.5 + 0.5 * Math.cos(20 * s + now / 85 + 1.7 * k);
            Object.assign(dot, { x: x + r * Math.cos(angle), y: y + 0.62 * r * Math.sin(angle), w: 4 + 9 * s, a: pull * smooth(t / 0.35) * (0.2 + 0.75 * run ** 2) * smooth((now - 260 * (k % 4)) / 700), tint: k % 2 ? pale : light });
          });
        }
        for (let k = 0; k < 6; k++) {
          const t = part(now, 200 + 420 * k, 1100);
          kit.hoop(low, 0.4 + 4.4 * (1 - t) ** 1.4, 0, 0.16, t >= 1 ? 0 : Math.sin(Math.PI * t));
        }
      }
      // It breathes in before each time that it shines out.
      const grown = smooth(part(now, 500, 2400));
      const drawnIn = since < 0 ? 0.62 * smooth(flown) : 0;
      const size = since < 0 ? (10 + 62 * grown) * (1 - drawnIn) : 40 + 20 * glow + 12 * rise;
      const seen = since < 0 ? smooth(now / 700) : fading;
      placeAt(star.halo, x, y, size * 6.5, 0.7 * seen);
      placeAt(star.shell, x, y, shellDisplaySize(size * 1.4), 0.8 * seen);
      placeAt(star.skin, x, y, size * 1.8, 0.75 * seen);
      placeAt(star.core, x, y, size * (2.2 + 2.2 * drawnIn), seen);
      placeAt(star.flare, x, y, size * 3.6 + 240 * drawnIn, seen * (0.45 + 0.55 * drawnIn));
      star.skin.setAngle(now * 0.03);
      if (since < 0) return;
      // Its light comes down on the crystal at each strike.
      const down = Math.max(...hits.map((hit) => (now < hit ? 0 : Math.exp(-(now - hit) / 380))));
      high.line(16, (t, dot) => Object.assign(dot, { x: end.x, y: birth.y + (kit.foot - birth.y) * t, w: 84 * unit ** 0.5 * (0.35 + 0.65 * t), a: 1.1 * down }));
      hits.forEach((hit, i) => {
        const t = part(now, hit, i === level ? 1900 : 1000);
        placeAt(shells[i], x, birth.y, shellDisplaySize(size + (i === level ? 820 : 300 + 60 * i) * outQuad(t)), t <= 0 || t >= 1 ? 0 : 0.95 * (1 - t) ** 1.2);
      });
      const second = part(now, last + 230, 2100);
      placeAt(shells[hits.length], x, birth.y, shellDisplaySize(size + 480 * outQuad(second)), second <= 0 || second >= 1 ? 0 : 0.9 * (1 - second) ** 1.1);
      if (after < 0) return;
      // Three rings: around its middle, and over both of its poles.
      const open = outQuad(part(after, 60, 1500));
      const spread = 150 * open * (1 + 0.5 * rise);
      ([
        [0, 1.65, 1.15],
        [-1, 1, 0.95],
        [1, 1, 0.95],
      ] as const).forEach(([way, wide, bright]) => {
        for (const inner of [1, 0.88]) {
          kit.hoopAt(high, { x, y: y + way * spread }, (40 + 250 * open) * wide * inner, bright * fading * (inner < 1 ? 0.45 : 1), way ? pale : light);
        }
      });
      // The crown of the new sun, and its light on the way up.
      const crown = smooth(part(after, 700, 1100)) * fading;
      for (let k = 0; k < RAYS; k++) {
        const angle = (2 * Math.PI * k) / RAYS + now / 5200;
        const long = (1 + 0.45 * Math.sin(2.4 * k + now / 420)) * (150 + 130 * rise) * (k % 2 ? 0.65 : 1);
        high.line(6, (t, dot) => Object.assign(dot, { x: x + (size * 1.3 + long * t) * Math.cos(angle), y: y + (size * 1.3 + long * t) * Math.sin(angle), w: 9 * (1 - 0.75 * t), a: 0.85 * crown * (1 - t), tint: k % 2 ? pale : light }));
      }
      for (let k = 0; k < 7 + level; k++) {
        const t = part(after, 350 + 300 * k, 1700);
        kit.hoop(high, 0.5 + 1.5 * t, 0.8 * t, 0.2, (1 - t) * smooth(t * 8), k % 2 ? pale : light);
      }
      kit.beam(high, 0.4, 0.5 * crown, 0.86);
    };
  },
};
