import { FX_TEX, shellDisplaySize } from '../../art/fxTextures';
import { placeAt } from '../../art/attackAnalytics';
import { outQuad, smooth } from '../attacks';
import { part, type Form } from './perform';

// Heavy Fermion Drag. An electron that takes the spins of the lattice along with it
// and is a thousand times as heavy for it. It comes low and slowly, with its cloud
// around it, and the land answers its weight with rings of light, broad and slow,
// and then the whole cloud lifts off it.
export const heavyFermion: Form = {
  gather: 760,
  strike: 1760,
  step: 280,
  fallout: 2550,
  power: 1.25,
  waves: { land: 3 },
  song: { root: 87.3, chord: [1, 3 / 2, 2, 5 / 2], type: 'triangle', glide: 0.85, air: [120, 700] },
  compose: (kit) => {
    const { low, high, light, pale, unit, level, end } = kit;
    const body = { halo: kit.image(FX_TEX.glow, 60, light), skin: kit.image(FX_TEX.plasma, 60, light), core: kit.image(FX_TEX.glow, 61, pale) };
    const dome = kit.image(FX_TEX.shell, 60, light);
    return ({ now, gathered, flown, since, after, fading }) => {
      // It comes, and after the hit it lifts off the land with all of its cloud, as
      // slowly as it came.
      const rise = part(since, 120, 2300);
      const seen = since < 0 ? kit.see(kit.way(flown ** 1.6, -0.1)) : kit.around(0, 0, 0.08 + 0.6 * smooth(rise));
      const size = since < 0 ? seen.px * (0.35 + 0.42 * smooth(gathered)) : 84 * unit ** 0.5 * (0.6 + 0.75 * smooth(rise * 2)) * (1 + 0.1 * level);
      const there = since < 0 ? smooth(gathered * 2) : smooth(rise * 6) * fading;
      placeAt(body.halo, seen.x, seen.y, 3.4 * size, 0.6 * there);
      placeAt(body.skin, seen.x, seen.y, 1.5 * size, there);
      placeAt(body.core, seen.x, seen.y, 1.15 * size, 0.8 * there);
      body.skin.setAngle(now * 0.03);
      // The cloud: orbits that lean to all sides and draw in as the mass grows.
      const orbits = since < 0 ? 4 : 5 + level;
      for (let k = 0; k < orbits; k++) {
        const wide = size * (since < 0 ? 0.75 + 1.5 * (1 - smooth(gathered * 1.4 - 0.15 * k)) : 0.95 + 0.27 * k);
        const lean = (Math.PI * k) / orbits + now / 1400;
        high.line(44, (t, dot) => {
          const angle = 2 * Math.PI * t;
          const [x, y] = [wide * Math.cos(angle), 0.32 * wide * Math.sin(angle)];
          const head = 0.5 + 0.5 * Math.cos(angle - now / 170 - k);
          Object.assign(dot, { x: seen.x + x * Math.cos(lean) - y * Math.sin(lean), y: seen.y + x * Math.sin(lean) + y * Math.cos(lean), w: 0.05 * size, a: (since < 0 ? smooth(gathered * 3) : there) * (0.3 + 0.8 * head ** 2), tint: k % 2 ? pale : light });
        });
      }
      if (since < 0) return;
      for (let k = 0; k < 4; k++) {
        const t = part(since, 230 * k, 2000);
        kit.hoop(low, 0.4 + 4.6 * outQuad(t), 0, 0.42 * (1 - 0.5 * t), 1.1 * (1 - t) * smooth(t * 12), k % 2 ? pale : light);
      }
      const t = part(since, 0, 1900);
      placeAt(dome, end.x, end.y + 10 - 60 * t, shellDisplaySize((70 + 330 * outQuad(t)) * unit ** 0.4), 0.95 * (1 - t) ** 0.9);
      // The cloud goes up, one heavy ring after the other.
      for (let k = 0; k < 4 + level; k++) {
        const s = part(since, 160 + 260 * k, 1900);
        kit.hoop(high, 0.9 + 2.1 * s, 0.03 + 0.5 * s ** 1.3, 0.24 * (1 - 0.4 * s), 1.1 * (1 - s) * smooth(s * 7), k % 2 ? pale : light);
      }
      kit.beam(high, 0.5, (0.25 + 0.75 * Math.exp(-after / 650)) * fading);
    };
  },
};
