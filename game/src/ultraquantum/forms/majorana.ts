import { FX_TEX } from '../../art/fxTextures';
import { placeAt } from '../../art/attackAnalytics';
import { outQuad, smooth } from '../attacks';
import { part, type Form } from './perform';

// Majorana Split. One electron as two halves, each at its own end of the arena and
// neither of them anything alone. They come back on two ways that mirror each
// other. After the hit they part once more, and close high in the sky into one
// whole star.
const JOIN_MS = 1050;

export const majorana: Form = {
  gather: 640,
  strike: 1340,
  step: 240,
  fallout: 2500,
  waves: { land: 3 },
  song: { root: 164.8, chord: [1, 5 / 4, 3 / 2, 2], glide: 0.75, air: [300, 2800] },
  compose: (kit) => {
    const { high, light, pale, unit, level, start, end } = kit;
    const star = [kit.image(FX_TEX.glow, 60, light), kit.image(FX_TEX.glow, 61), kit.image(FX_TEX.flare, 61)];
    return ({ now, gathered, flown, since, after, fading }) => {
      if (since < 0) {
        const head = flown;
        for (const side of [-1, 1]) {
          const placeOf = (t: number) => {
            const wide = Math.sin(Math.PI * t) ** 0.8;
            return { x: start.x + (end.x - start.x) * t + side * 300 * wide, y: start.y + (end.y - start.y) * t - 60 * wide + side * 34 * wide };
          };
          high.line(54, (t, dot) => Object.assign(dot, placeOf(head * t), { w: 7 + 9 * t, a: 0.95 * smooth(1.6 * t - 0.4) * smooth(flown * 10), tint: side < 0 ? light : pale }));
          const at = placeOf(head);
          const apart = side * 10 * smooth(gathered) * (1 - flown);
          const size = 62 + 34 * smooth(gathered);
          high.mark('dot', at.x + apart, at.y, size, size, 0, smooth(gathered * 2) * (flown ? 0.95 : 1), side < 0 ? light : pale);
        }
        return;
      }
      // Two wings from the land up to one point.
      const top = outQuad(part(since, 0, JOIN_MS));
      for (let k = 0; k < 4 + level; k++) for (const side of [-1, 1]) {
        const wide = (3.3 - 0.6 * k) * (0.75 + 0.25 * top);
        if (wide <= 0.7) continue;
        high.line(46, (t, dot) => {
          const up = t * top;
          const seen = kit.around(0, side * wide * Math.sin(Math.PI * up) ** 0.75, 0.8 * up);
          Object.assign(dot, { x: seen.x, y: seen.y, w: seen.px * unit * (k ? 0.1 : 0.19), a: fading * (k ? 0.65 - 0.1 * k + 0.2 * Math.sin(9 * up - now / 90) : 1.05), tint: side < 0 ? light : pale });
        });
      }
      const seen = kit.around(0, 0, 0.8);
      const joined = part(since, JOIN_MS - 60, 200);
      const flash = joined * Math.exp(-Math.max(0, since - JOIN_MS) / 420);
      const px = 84;
      placeAt(star[0], seen.x, seen.y, px * (3.4 + 3 * flash), 0.7 * joined * fading);
      placeAt(star[1], seen.x, seen.y, px * (1 + 1.1 * flash), joined * fading);
      placeAt(star[2], seen.x, seen.y, px * (2.2 + 4 * flash), joined * fading * (0.45 + 0.55 * flash));
      for (let k = 0; k < 3; k++) {
        const t = part(since, JOIN_MS + 180 * k, 900);
        kit.hoop(high, 0.3 + 2.6 * outQuad(t), 0.8, 0.12, 0.9 * (1 - t) * smooth(t * 12), k % 2 ? pale : light);
      }
      kit.beam(high, 0.2, 0.9 * Math.exp(-after / 400) + 0.35 * flash);
    };
  },
};
