import { FIELD_H } from '../../scenes/battle/hud';
import { WIDE } from '../camera';
import { farX, outQuad, smooth } from '../attacks';
import { part, type Form } from './perform';

// Lance. The light of the sky runs together over the crystal into one long spear.
// It hangs there for a moment and falls. Each level throws one more, around the
// crystal first and into it last. Where it stands in the land its light spreads in
// the rings of a small round opening, and a circle of spears answers it from the
// ground.
const SPEARS = 9;

export const lance: Form = {
  gather: 1500,
  strike: 2250,
  step: 330,
  fallout: 3100,
  power: 1.5,
  waves: { land: 4, sky: 2 },
  camera: ({ end }) => [
    [0, end.x - 20, end.y + 20, 1.12, 700],
    [750, farX(end), FIELD_H / 2 - 120, 0.62, 1000],
  ],
  song: { root: 130.8, chord: [1, 3 / 2, 2, 9 / 4, 3], glide: 1.6, air: [4200, 700] },
  compose: (kit) => {
    const { low, high, light, pale, unit, level, hits, end, foot } = kit;
    const roof = kit.waves('sky', 5, true);
    const px = kit.around(0, 0, 0).px * unit;
    const top = WIDE.top + 24;
    // Where each one lands: beside the crystal, and the last one in it.
    const goals = hits.map((_, i) => (i === level ? { x: end.x, y: foot } : kit.around(0.6 + (2 * Math.PI * i) / 3, 1.7, 0)));
    const long = 0.62 * (foot - top);
    const spear = (x: number, tip: number, size: number, alpha: number, stretch = 1) => {
      if (alpha <= 0.01) return;
      high.line(14, (t, dot) => Object.assign(dot, { x, y: tip - long * stretch * t, w: size * px * (0.3 * smooth(t / 0.18) * (1 - 0.8 * t) + 0.02), a: alpha * (1 - t ** 4) }));
      high.mark('dot', x, tip - 0.1 * px * size, 1.5 * px * size, 1.5 * px * size, 0, alpha, light);
    };
    return ({ now, gathered, since, after, fading }) => {
      if (since < 0) for (let k = 0; k < 6; k++) {
        const t = part(now, 100 + 210 * k, 1000);
        if (t > 0 && t < 1) roof.add(0.15 + 4.8 * (1 - t) ** 1.6, 0.25 + 0.5 * (1 - t), Math.sin(Math.PI * t));
      }
      hits.forEach((hit, i) => {
        const goal = goals[i];
        const fall = part(now, hit - 300, 300);
        const size = 0.8 + 0.18 * i;
        // The spear grows down out of the sky, waits, and falls.
        const grown = smooth(part(now, 350 + 160 * i, 1150));
        if (now < hit) {
          const waits = top + long * 0.85 * grown;
          spear(goal.x, waits + (goal.y - waits) * fall ** 2.4, size, grown);
          return;
        }
        const past = now - hit;
        const stays = i === level ? fading : Math.max(0, 1 - past / 1500);
        spear(goal.x, goal.y, size * (1 + 0.5 * Math.exp(-past / 160)), stays);
        const t = part(now, hit, 700);
        kit.hoopAt(low, goal, px * (0.3 + 2.2 * outQuad(t)), 0.9 * (1 - t));
      });
      if (since < 0) {
        kit.hoop(low, 2.4 - 1.5 * smooth(gathered), 0, 0.12, 0.7 * smooth(gathered * 2));
        return;
      }
      if (after < 0) return;
      // The rings of a round opening: the first dark one at 1.22 wavelengths, and
      // each bright one fainter than the last.
      [0.6, 1.63, 2.68, 3.7, 4.71].forEach((r, n) => kit.hoop(low, r, 0, 0.2 - 0.02 * n, (1.15 / (1 + 0.42 * n)) * smooth((after - 90 * n) / 240) * fading, n % 2 ? pale : light));
      // Spears stand up all around, one after the other.
      for (let i = 0; i < SPEARS; i++) {
        const angle = (2 * Math.PI * i) / SPEARS + 0.35;
        const seen = kit.around(angle, 2.5, 0);
        const come = part(after, 330 + 95 * i, 620);
        const up = outQuad(come);
        if (up <= 0) continue;
        const tip = seen.y - (0.5 + 0.35 * Math.sin(2.3 * i) ** 2) * 1.25 * (seen.y - top) * up;
        const w = 0.2 * seen.px * unit;
        high.line(10, (t, dot) => Object.assign(dot, { x: seen.x, y: seen.y + (tip - seen.y) * t, w: w * (1 - 0.7 * t), a: fading * (0.35 + 0.75 * t) * (1 + 0.5 * Math.exp(-(after - 330 - 95 * i) / 300)), tint: i % 2 ? pale : light }));
        high.mark('dot', seen.x, tip, 5 * w, 5 * w, 0, fading * smooth(come * 4), i % 2 ? pale : light);
      }
      for (let k = 0; k < 5; k++) {
        const t = part(after, 500 + 260 * k, 1500);
        kit.hoop(high, 0.6 + 1.9 * t, 0.9 * t, 0.16, (1 - t) * smooth(t * 8), k % 2 ? pale : light);
      }
      kit.beam(high, 0.42, (0.4 + 0.6 * Math.exp(-after / 600)) * fading);
    };
  },
};
