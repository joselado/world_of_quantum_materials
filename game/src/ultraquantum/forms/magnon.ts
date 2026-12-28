import { outQuad, smooth } from '../attacks';
import { part, type Form } from './perform';

// Magnon Wave. Spins stand all over the land, and the wave is that each of them
// leans a little later than the one before it. It runs out from the hit, and with
// it the spins rise as a crown whose rim is the wave itself.
const RINGS = [1, 1.75, 2.55, 3.4, 4.3, 5.4];

export const magnon: Form = {
  gather: 640,
  strike: 1300,
  step: 240,
  fallout: 2350,
  waves: { land: 3 },
  song: { root: 196, chord: [1, 6 / 5, 3 / 2, 9 / 5], glide: 0.8, air: [300, 1700] },
  compose: (kit) => ({ now, gathered, flown, since, after, fading }) => {
    const { low, high, pale, light, unit, level } = kit;
    if (since < 0) {
      // A row of spins between the two, and the line through their tips.
      const front = 0.25 * smooth(gathered) + 0.85 * flown;
      // Near the eye they are held back, or they would cover the crystal.
      const sizeOf = (px: number) => 40 + 0.45 * px;
      const lean = (t: number) => 0.6 * Math.sin(21 * t - now / 85) * smooth((front - t) / 0.2);
      const seenAt = (t: number) => smooth((front - t) / 0.12) * smooth(gathered * 2);
      high.line(84, (t, dot) => {
        const seen = kit.see(kit.way(kit.even(t), 0.12));
        Object.assign(dot, { x: seen.x + 0.25 * sizeOf(seen.px) * Math.sin(lean(t)), y: seen.y - 0.25 * sizeOf(seen.px) * Math.cos(lean(t)), w: 0.07 * sizeOf(seen.px), a: 0.95 * seenAt(t) });
      });
      for (let i = 0; i <= 24; i++) {
        const t = i / 24;
        const seen = kit.see(kit.way(kit.even(t), 0.12));
        high.mark('arrow', seen.x, seen.y, 0.46 * sizeOf(seen.px), 0.72 * sizeOf(seen.px), lean(t), 0.95 * seenAt(t));
      }
      return;
    }
    const out = 7 * outQuad(part(since, 0, 1500));
    RINGS.forEach((r, k) => {
      const count = 8 + 4 * k;
      const wake = smooth((out - r) / 0.6);
      for (let i = 0; i < count; i++) {
        const angle = (2 * Math.PI * (i + 0.5 * (k % 2))) / count;
        const seen = kit.around(angle, r, 0);
        const turn = 0.75 * Math.exp(-after / 1500) * Math.sin(1.9 * r + angle - now / 105);
        const size = 0.7 * seen.px * unit;
        low.mark('arrow', seen.x, seen.y - 0.4 * size, 0.7 * size, size * (1 + 0.5 * wake), turn, 0.95 * wake * fading * kit.clearOf(seen));
      }
    });
    // The crown: its rim is the wave, and one more follows for each level.
    for (let k = 0; k < 3 + level; k++) {
      const t = part(since, 90 + 240 * k, 1750);
      if (t <= 0 || t >= 1) continue;
      const [up, r] = [0.06 + 0.74 * outQuad(t), 1.1 + 2.4 * t];
      high.line(72, (s, dot) => {
        const angle = 2 * Math.PI * s;
        const seen = kit.around(angle, r, up + 0.05 * Math.sin(6 * angle - now / 120));
        Object.assign(dot, { x: seen.x, y: seen.y, w: 0.12 * Math.min(110, seen.px * unit), a: 1.1 * (1 - t) ** 0.8 * smooth(t * 8), tint: k % 2 ? pale : light });
      });
      for (let i = 0; i < 14; i++) {
        const angle = (2 * Math.PI * i) / 14 + 0.35 * k;
        const seen = kit.around(angle, r, up + 0.05 * Math.sin(6 * angle - now / 120));
        high.mark('arrow', seen.x, seen.y, 0.5 * Math.min(110, seen.px * unit), 0.8 * Math.min(110, seen.px * unit), 0.5 * Math.sin(angle * 2 - now / 120), (1 - t) * smooth(t * 8));
      }
    }
    kit.beam(high, 0.22, 0.55 * Math.exp(-after / 700) + 0.2 * fading);
  },
};
