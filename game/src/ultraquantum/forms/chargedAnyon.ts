import { outQuad, smooth } from '../attacks';
import { part, type Form } from './perform';

// Anyon Braid. Two anyons change places again and again on their way. One of them
// goes once around the crystal, and when it is back all the waves on the land have
// moved by a third of a wavelength: this is the phase of the braid. Their paths in
// time go up into the sky as a braid of three strands.
const SWAPS = 4;
const WAVE = 0.95;
const LOOP_MS = 820;
const CROSSINGS = 9;

export const chargedAnyon: Form = {
  gather: 560,
  strike: 1340,
  step: 240,
  fallout: 2450,
  waves: { land: 2 },
  song: { root: 196, chord: [1, 4 / 3, 3 / 2, 16 / 9], beats: [0.45, 0.6, 0.75, 0.9], air: [300, 2000] },
  compose: (kit) => ({ gathered, flown, since, after, fading }) => {
    const { low, high, light, pale, unit, level } = kit;
    const tints = [light, pale, 0xffffff];
    if (since < 0) {
      // Each half turn is one change of places.
      const turnAt = (t: number) => Math.PI * SWAPS * t + 0.4;
      const head = 0.98 * flown;
      for (const k of [0, 1]) {
        const placeOf = (t: number) => {
          const seen = kit.see(kit.way(kit.even(t), 0.16));
          const angle = turnAt(t) + Math.PI * k;
          return { x: seen.x + 0.2 * seen.px * Math.cos(angle), y: seen.y + 0.3 * seen.px * Math.sin(angle), px: seen.px };
        };
        high.line(80, (t, dot) => {
          const at = head * t;
          const seen = placeOf(at);
          Object.assign(dot, { x: seen.x, y: seen.y, w: 0.075 * seen.px, a: 0.9 * smooth((at - head + 0.55) / 0.5) * smooth(flown * 8), tint: tints[k] });
        });
        const seen = placeOf(head);
        const size = 0.55 * seen.px * smooth(gathered);
        high.mark('dot', seen.x, seen.y, size, size, 0, smooth(gathered * 2), tints[k]);
      }
      return;
    }
    // Once around, and the rings of the land take the phase.
    const lap = part(since, 0, LOOP_MS);
    const phase = smooth((since - LOOP_MS) / 260) / 3;
    const angle = 2 * Math.PI * smooth(lap) - Math.PI / 2;
    kit.hoop(low, 1.35, 0, 0.14, fading, pale, -Math.PI / 2, angle);
    if (lap < 1) {
      const seen = kit.around(angle, 1.35, 0.02);
      high.mark('dot', seen.x, seen.y, 1.2 * seen.px * unit, 1.2 * seen.px * unit, 0, 1);
    }
    const jump = Math.exp(-Math.abs(since - LOOP_MS - 130) / 160);
    for (let n = 0; n < 6 + level; n++) {
      const r = 1.85 + (n + phase) * WAVE;
      kit.hoop(low, r, 0, 0.12 + 0.08 * jump, smooth((since - 70 * n) / 260) * fading * (1.1 - 0.13 * n + 0.6 * jump), n % 2 ? light : pale);
    }
    // Three strands. Each goes from side to side, and twice as often to the front and to
    // the back, so two of them change places at every crossing.
    const top = 0.93 * outQuad(part(since, 60, 1750));
    for (let k = 0; k < 3; k++) {
      high.line(110, (t, dot) => {
        const up = t * top;
        const s = Math.PI * CROSSINGS * 0.36 * up + (2 * Math.PI * k) / 3;
        const front = Math.sin(2 * s);
        const seen = kit.around(0, 1.5 * (1 + 0.5 * up) * Math.sin(s), up);
        Object.assign(dot, { x: seen.x, y: seen.y, w: seen.px * unit * (0.17 + 0.07 * front), a: fading * (0.75 + 0.4 * front) * smooth((1 - t) / 0.06), tint: tints[k] });
      });
    }
    kit.beam(high, 0.16, 0.7 * Math.exp(-after / 350));
  },
};
