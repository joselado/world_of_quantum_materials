import { outQuad, smooth } from '../attacks';
import { part, swell, type Form } from './perform';

// Electron Pulse. The electron is a wave: a packet of fringes crosses the land,
// and where it meets the crystal its density stands around it in still rings, half
// a wavelength apart, as around an impurity in a metal. The packet itself goes on
// upward.
const HALF_WAVE = 0.62;

export const electron: Form = {
  gather: 620,
  strike: 1240,
  step: 230,
  fallout: 2300,
  waves: { land: 3 },
  song: { root: 220, chord: [1, 5 / 4, 3 / 2, 15 / 8], air: [600, 4200] },
  compose: (kit) => ({ now, gathered, flown, since, after, fading, glow }) => {
    const { low, high, light, pale, from, level } = kit;
    if (since < 0) {
      for (let k = 0; k < 4; k++) {
        const t = part(now, 130 * k, 420);
        kit.ring(high, from, 0.08 + 0.5 * (1 - t) ** 2, 0.03, 0.9 * swell(t));
      }
      const middle = 0.02 + 0.98 * flown * (0.6 + 0.4 * flown);
      const long = 0.07 + 0.1 * flown;
      high.line(90, (t, dot) => {
        const at = middle + (t - 0.5) * 5 * long;
        const seen = kit.see(kit.way(Math.max(0, at)));
        const envelope = Math.exp(-(((at - middle) / long) ** 2));
        const fringe = 0.5 + 0.5 * Math.cos(2 * Math.PI * (at / 0.045 - now / 210));
        Object.assign(dot, { x: seen.x, y: seen.y, w: seen.px * (0.05 + 0.17 * envelope * (0.35 + 0.65 * fringe)), a: at < 0 ? 0 : smooth(gathered) * envelope * (0.25 + 0.75 * fringe) });
      });
      return;
    }
    // The rings stand still, and only their brightness beats.
    const beat = 0.75 + 0.25 * Math.cos(now / 130);
    for (let n = 1; n <= 8 + level; n++) {
      const come = part(since, 85 * n, 260);
      kit.hoop(low, n * HALF_WAVE, 0, 0.13, (1.5 / (0.8 + 0.35 * n)) * come * fading * beat, n % 2 ? light : pale);
    }
    // The packet climbs as a stack of its own fringes.
    const middle = 0.02 + 0.8 * outQuad(part(since, 60, 1700));
    for (let k = 0; k < 17; k++) {
      const up = k / 17 + ((now / 5200) % (1 / 17));
      const envelope = Math.exp(-(((up - middle) / 0.17) ** 2));
      kit.hoop(high, 0.55 + 1.1 * up + 0.5 * envelope, up, 0.085, 1.2 * envelope * fading, k % 2 ? pale : light);
    }
    kit.beam(high, 0.2 + 0.25 * glow, (0.35 + 0.6 * Math.exp(-after / 500)) * fading);
  },
};
