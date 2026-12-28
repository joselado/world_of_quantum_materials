import { outQuad, smooth } from '../attacks';
import { part, swell, type Form } from './perform';

// Plasmon Resonance. All the charge of the land swings as one. Where it comes close
// together it stands as a ring of columns, and a moment later the columns are where the
// gaps were. In the middle, where all the waves meet, it goes up as a fountain, one
// step higher with every swing.
const SWING_MS = 430;
const CROWNS = 6;

export const plasmon: Form = {
  gather: 560,
  strike: 1240,
  step: 230,
  fallout: 2350,
  waves: { land: 3 },
  song: { root: 146.8, chord: [1, 3 / 2, 2, 3], glide: 0.9, air: [500, 3600] },
  compose: (kit) => {
    const { low, high, light, pale, from, unit, level } = kit;
    return ({ now, gathered, flown, since, after, fading }) => {
      if (since < 0) {
        for (let k = 0; k < 3; k++) {
          const t = part(now, 150 * k, 460);
          kit.ring(high, from, 0.08 + 0.55 * (1 - t) ** 2, 0.035, swell(t));
        }
        // Two fronts, one after the other, from the attacker to the other crystal.
        const reach = Math.hypot(kit.to.x - from.x, kit.to.z - from.z);
        for (const k of [0, 1]) {
          const r = reach * flown - 0.85 * k * smooth(flown * 3);
          if (flown > 0) kit.ring(low, { ...from, h: 0 }, r, 0.2 - 0.05 * k, 1.1 * smooth(flown * 6), k ? pale : light);
        }
        const seen = kit.see(from);
        const size = seen.px * (0.3 + 0.55 * smooth(gathered)) * (1 + 0.12 * Math.sin(now / 45));
        high.mark('dot', seen.x, seen.y, size, size, 0, smooth(gathered * 2) * (1 - flown));
        return;
      }
      const env = Math.exp(-after / 1700) * fading;
      for (let n = 0; n < CROWNS; n++) {
        const r = 0.75 + 0.72 * n;
        const come = smooth((since - 95 * n) / 200);
        if (come <= 0) continue;
        // Neighbours swing against each other.
        const dense = 0.5 + 0.5 * Math.cos((2 * Math.PI * since) / SWING_MS - Math.PI * n);
        const tall = come * (0.05 + (0.62 - 0.08 * n) * dense ** 1.4 * (1 + 0.1 * level)) * (0.25 + 0.75 * env);
        const count = 10 + 5 * n;
        for (let i = 0; i < count; i++) {
          const angle = (2 * Math.PI * i) / count + 0.3 * n;
          const [foot, top] = [kit.around(angle, r, 0), kit.around(angle, r, tall)];
          const near = kit.clearOf(foot);
          (Math.sin(angle) > 0 ? low : high).line(3, (t, dot) =>
            Object.assign(dot, { x: foot.x, y: foot.y + (top.y - foot.y) * t, w: 0.11 * foot.px * unit, a: near * come * env * (0.55 + 0.6 * dense) * (1 - 0.85 * t * t), tint: n % 2 ? pale : light })
          );
        }
        kit.hoop(low, r, 0, 0.09, come * env * (0.4 + 0.7 * dense), n % 2 ? pale : light);
      }
      for (let k = 0; k < 5 + level; k++) {
        const t = part(since, SWING_MS * 0.5 * k, 1250);
        kit.hoop(high, 0.6 + 1.7 * t, 0.86 * outQuad(t), 0.17, 1.1 * (1 - t) * smooth(t * 8), k % 2 ? pale : light);
      }
      kit.beam(high, 0.24 + 0.14 * Math.cos((2 * Math.PI * since) / SWING_MS), (0.45 + 0.55 * Math.exp(-after / 450)) * fading);
    };
  },
};
