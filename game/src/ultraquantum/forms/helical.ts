import { outQuad, smooth } from '../attacks';
import { part, type Form } from './perform';

// Helical Lock. Two channels wind around one axis, and the spin is locked to the
// way: the light of the one runs up with its spin up, that of the other runs down
// with its spin down. They cross everywhere and never turn each other back.
const TURNS = 3.2;

export const helical: Form = {
  gather: 600,
  strike: 1260,
  step: 240,
  fallout: 2350,
  waves: { land: 3 },
  song: { root: 155.6, chord: [1, 6 / 5, 3 / 2, 2], glide: 0.6, air: [260, 2400] },
  compose: (kit) => ({ now, gathered, flown, since, after, fading }) => {
    const { high, light, pale, unit, level } = kit;
    const tints = [light, pale];
    if (since < 0) {
      const front = 0.22 * smooth(gathered) + 0.9 * flown;
      tints.forEach((tint, k) => {
        high.line(76, (t, dot) => {
          const seen = kit.see(kit.way(t, 0.16));
          const angle = 25 * t - now / 130 + Math.PI * k;
          const pulse = 0.5 + 0.5 * Math.cos(30 * t + ((k ? 1 : -1) * now) / 60);
          Object.assign(dot, { x: seen.x, y: seen.y + 0.3 * seen.px * Math.sin(angle), w: seen.px * (0.075 + 0.05 * Math.cos(angle)), a: smooth((front - t) / 0.12) * smooth(gathered * 2) * (0.55 + 0.6 * pulse), tint });
        });
      });
      return;
    }
    const top = 0.94 * outQuad(part(since, 0, 1300));
    const strand = (k: number, r: number, shift: number, bright: number) => {
      const angleAt = (up: number) => 2 * Math.PI * TURNS * up + shift + Math.PI * k + now / 420;
      const placeOf = (up: number) => kit.around(angleAt(up), r * (0.75 + 0.6 * up), up);
      high.line(90, (t, dot) => {
        const up = t * top;
        const seen = placeOf(up);
        // The half behind the axis is fainter.
        const near = 0.5 - 0.5 * Math.sin(angleAt(up));
        const pulse = 0.5 + 0.5 * Math.cos(34 * up + ((k ? 1 : -1) * now) / 85);
        Object.assign(dot, { x: seen.x, y: seen.y, w: Math.min(130, seen.px * unit) * (0.11 + 0.09 * near), a: bright * fading * kit.clearOf(seen) * (0.35 + 0.35 * near + 0.5 * pulse) * smooth((1 - t) / 0.1), tint: tints[k] });
      });
      for (let i = 0; i < 6; i++) {
        const up = ((i + (((k ? -1 : 1) * now) / 1500 + 100)) / 6) % 1;
        if (up > top) continue;
        const seen = placeOf(up);
        const size = Math.min(130, seen.px * unit);
        high.mark('arrow', seen.x, seen.y, 0.65 * size, 0.95 * size, k ? Math.PI : 0, bright * fading * kit.clearOf(seen) * swell01(up), 0xffffff);
      }
    };
    for (const k of [0, 1]) strand(k, 1.5, 0, 1);
    for (let i = 1; i <= Math.min(2, Math.ceil(level / 2)); i++) for (const k of [0, 1]) strand(k, 1.5 + 0.6 * i, 0.9 * i, 0.45);
    kit.beam(high, 0.14, 0.5 * fading + 0.6 * Math.exp(-after / 400));
  },
};

const swell01 = (up: number) => smooth(up / 0.08) * smooth((1 - up) / 0.2);
