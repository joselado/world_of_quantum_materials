import { outQuad, smooth } from '../attacks';
import { part, swell, type Form } from './perform';

// Triplon Surge. The land is paved with pairs of spins, each bound into a singlet.
// The triplon hops from pair to pair, and where it lands the pairs wake up one ring
// after the other. A triplet has three states, and in a field they part: three
// lights climb into the sky.
const HOPS = 5;
const RINGS = [1.1, 2.1, 3.2, 4.5];

export const triplon: Form = {
  gather: 480,
  strike: 1380,
  step: 240,
  fallout: 2300,
  waves: { land: 3 },
  song: { root: 164.8, chord: [1, 5 / 4, 3 / 2], beats: [0.35, 0.48, 0.61, 0.74, 0.87], air: [500, 2600] },
  compose: (kit) => ({ now, gathered, flown, since, after, fading }) => {
    const { low, high, light, pale, unit, level } = kit;
    if (since < 0) {
      const hop = Math.min(HOPS - 1, Math.floor(flown * HOPS));
      const t = smooth((flown * HOPS - hop - 0.15) / 0.75);
      for (let i = 0; i <= HOPS; i++) {
        const pad = kit.see({ ...kit.way(i / HOPS, 0), h: 0 });
        const lit = Math.exp(-(((hop + t - i) / 0.4) ** 2));
        low.mark('pair', pad.x, pad.y, 0.95 * pad.px, 0.36 * pad.px, 0, smooth(3 * gathered - (2 * i) / HOPS) * (0.45 + 0.6 * lit));
      }
      const seen = kit.see(kit.way((hop + t) / HOPS, 0));
      const y = seen.y - 0.75 * seen.px * swell(t);
      // Three in one, turning about each other.
      for (let k = 0; k < 3; k++) {
        const angle = now / 110 + (2 * Math.PI * k) / 3;
        const size = 0.42 * seen.px * smooth(gathered);
        high.mark('dot', seen.x + 0.12 * seen.px * Math.cos(angle), y + 0.08 * seen.px * Math.sin(angle), size, size, 0, smooth(gathered), k ? light : pale);
      }
      return;
    }
    const out = 6 * outQuad(part(since, 0, 1300));
    RINGS.forEach((r, k) => {
      const count = 6 + 3 * k;
      for (let i = 0; i < count; i++) {
        const angle = (2 * Math.PI * (i + 0.5 * (k % 2))) / count;
        const seen = kit.around(angle, r, 0);
        const wake = smooth((out - r) / 0.5);
        const beat = 0.55 + 0.45 * Math.cos(now / 120 - 1.6 * r);
        low.mark('pair', seen.x, seen.y, 1.05 * seen.px * unit, 0.4 * seen.px * unit, 0, wake * (0.4 + 0.6 * beat) * fading);
      }
    });
    // The three states part in the field, and climb.
    const climbed = outQuad(part(since, 60, 1500));
    for (let k = -1; k <= 1; k++) {
      const tint = k ? (k < 0 ? light : pale) : 0xffffff;
      const path = (up: number) => kit.around(0, 3.4 * k * up ** 1.5, 0.92 * up);
      high.line(34, (t, dot) => {
        const seen = path(t * climbed);
        Object.assign(dot, { x: seen.x, y: seen.y, w: (0.12 + 0.2 * t) * seen.px * unit, a: (0.25 + 0.85 * t) * fading, tint });
      });
      for (let i = 0; i <= level; i++) {
        const up = climbed - 0.16 * i;
        if (up <= 0) continue;
        const seen = path(up);
        const size = 1.8 * seen.px * unit * (1 - 0.14 * i);
        high.mark('dot', seen.x, seen.y, size, size, 0, fading, tint);
        kit.hoopAt(high, seen, 1.15 * seen.px * unit * (0.8 + 0.2 * Math.sin(now / 90 + k)), 0.8 * fading, tint);
      }
    }
    kit.beam(high, 0.16, 0.8 * Math.exp(-after / 350));
  },
};
