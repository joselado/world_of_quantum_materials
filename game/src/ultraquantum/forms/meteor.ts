import { FIELD_H } from '../../scenes/battle/hud';
import { FX_TEX, shellDisplaySize } from '../../art/fxTextures';
import { placeAt } from '../../art/attackAnalytics';
import { WIDE } from '../camera';
import { FAR_HALF, NEAR_HALF } from '../fronts';
import { clamp01, farX, outQuad, smooth } from '../attacks';
import { part, type Form } from './perform';

// Meteor. The stars of the sky begin to move and draw their trails around one
// point, straight over the crystal.
// One of them leaves its circle, grows, and comes down over the whole arena. Each
// level sends one more, larger than the last. A dome opens where it lands, and its
// light goes home: it climbs back, and the circles close around it.
const TRAILS = 12;
const FALL_MS = 1500;
// Where the middle of the circles stands in the sky.
const POLE_Y = -92;

export const meteor: Form = {
  gather: 2300,
  strike: 3900,
  step: 560,
  fallout: 4500,
  ember: 800,
  power: 2.2,
  waves: { land: 4, sky: 2 },
  breaks: 'meteor',
  camera: ({ end }) => [
    [0, end.x - 30, end.y + 30, 1.2, 800],
    [850, farX(end), FIELD_H / 2 - 150, 0.6, 1500],
    [2900, farX(end), FIELD_H / 2 - 110, 0.68, 1000],
  ],
  song: { root: 73.4, chord: [1, 3 / 2, 2, 3, 4], glide: 1.4, air: [3800, 300] },
  compose: (kit) => {
    const { low, high, light, pale, unit, level, hits, end, start } = kit;
    const image = (key: string, depth: number, tint?: number) => kit.image(key, depth, tint);
    const stars = hits.map(() => ({ halo: image(FX_TEX.glow, 60, light), skin: image(FX_TEX.plasma, 60, light), core: image(FX_TEX.glow, 61) }));
    const domes = [light, pale].map((tint) => image(FX_TEX.shell, 60, tint));
    const home = [image(FX_TEX.glow, 60, light), image(FX_TEX.glow, 61), image(FX_TEX.flare, 61)];
    const behind = kit.waves('curtain', 1, true);
    const before = kit.waves('curtain', 1, true, true);
    // They come over the one who sends them.
    const side = start.x < end.x ? -1 : 1;
    const away = { x: side < 0 ? WIDE.x0 + 190 : WIDE.x1 - 150, y: WIDE.top + 50 };
    return ({ now, gathered, since, after, fading }) => {
      // The trails: arcs of circles around one point, longer the longer one looks.
      const turn = now / 2600 + (after > 0 ? 0.5 * outQuad(clamp01(after / 2500)) : 0);
      const drawn = 0.25 + 1.5 * smooth(gathered) + (after > 0 ? 2.4 * smooth(after / 1700) : 0);
      const seenSky = smooth(now / 900) * fading * (since > 0 && after < 0 ? 0.7 : 1);
      for (let k = 0; k < TRAILS; k++) {
        const r = 62 + 46 * k;
        const at = 2.4 * k * k + turn;
        const reach = drawn * (0.55 + 0.45 * Math.sin(1.7 * k) ** 2);
        high.line(26, (t, dot) => {
          const angle = at + reach * (t - 1);
          const y = POLE_Y + 0.4 * r * Math.sin(angle);
          Object.assign(dot, { x: end.x + 1.25 * r * Math.cos(angle), y, w: 5.5 + 0.004 * r, a: 0.9 * seenSky * t ** 1.4 * smooth((104 - y) / 60), tint: k % 3 ? light : pale });
        });
      }
      hits.forEach((hit, i) => {
        const parts = stars[i];
        const [out, size] = [hit - FALL_MS, (1 + 0.28 * i) * (0.75 + 0.25 * unit)];
        const waits = smooth(part(now, 1400 + 130 * i, 800));
        const t = part(now, out, FALL_MS);
        if (now >= hit || !waits) return void Object.values(parts).forEach((p) => p.setAlpha(0));
        const spread = side * 95 * i;
        const placeOf = (s: number) => {
          const p = s ** 2.1;
          return { x: away.x - spread + (end.x - away.x + spread) * (0.25 * s + 0.75 * p), y: away.y + 22 * i + (end.y - away.y - 22 * i) * p };
        };
        const at = placeOf(t);
        const r = size * (9 + 13 * waits + 40 * t * t);
        const beat = 1 + 0.06 * Math.sin(now / 34 + i);
        placeAt(parts.halo, at.x, at.y, 7.5 * r * beat, 0.65 * waits);
        placeAt(parts.skin, at.x, at.y, 2.5 * r, waits);
        placeAt(parts.core, at.x, at.y, 2.3 * r * beat, waits);
        parts.skin.setAngle(now * 0.11);
        // The tail, three streams that wind around the way it came.
        if (t > 0) for (let k = 0; k < 3; k++) {
          high.line(30, (s, dot) => {
            const back = Math.max(0, t - 0.42 * (1 - s));
            const p = placeOf(back);
            const swing = r * 0.75 * Math.sin(9 * s + now / 75 + (2 * Math.PI * k) / 3) * (1 - 0.75 * s);
            Object.assign(dot, { x: p.x + 0.55 * swing, y: p.y - 0.85 * swing, w: r * (0.2 + 0.75 * s), a: 0.95 * s ** 1.3 * smooth(t * 5), tint: k ? (k > 1 ? pale : light) : light });
          });
        }
        kit.hoop(low, 0.5 + 3.4 * (1 - t), 0, 0.14, 0.9 * t);
      });
      if (since < 0) return;
      hits.forEach((hit, i) => {
        const t = part(now, hit, i === level ? 2400 : 900);
        if (t <= 0 || t >= 1) return;
        const wide = (i === level ? 5 : 2) * outQuad(t);
        if (i === level) {
          const tall = 2.6 * unit * Math.sin(Math.PI * Math.min(1, 1.1 * t + 0.1)) ** 0.7;
          behind.add((0.3 + wide) * unit, tall, 1.15 * (1 - t) ** 0.8, FAR_HALF);
          before.add((0.3 + wide) * unit, tall, 0.75 * (1 - t) ** 0.8, NEAR_HALF);
        }
        kit.hoop(low, 0.3 + 0.8 * wide, 0, 0.3, 1.2 * (1 - t));
      });
      if (after < 0) return;
      domes.forEach((dome, k) => {
        const t = part(after, 170 * k, 2100);
        placeAt(dome, end.x, end.y, shellDisplaySize(40 + (640 - 230 * k) * outQuad(t)), t > 0 ? 0.95 * (1 - t) ** 1.1 : 0);
      });
      // Its light goes home.
      const rise = smooth(part(after, 750, 1700));
      const [x, y] = [end.x, end.y + (POLE_Y - end.y) * rise];
      const lit = smooth(part(after, 600, 400)) * fading;
      const arrived = part(after, 2350, 250) * Math.exp(-Math.max(0, after - 2600) / 600);
      placeAt(home[0], x, y, 210 + 190 * rise + 330 * arrived, 0.75 * lit);
      placeAt(home[1], x, y, 60 + 40 * rise + 110 * arrived, lit);
      placeAt(home[2], x, y, 150 + 160 * rise + 420 * arrived, lit * (0.4 + 0.6 * arrived));
      high.line(24, (t, dot) => Object.assign(dot, { x, y: kit.foot + (y - kit.foot) * t, w: (10 + 22 * t) * (1 + 0.3 * arrived), a: 0.95 * lit * (0.25 + 0.75 * t) }));
      for (let k = 0; k < 8 + level; k++) {
        const t = part(after, 280 + 260 * k, 1600);
        kit.hoop(high, 0.7 + 2.3 * t, 0.72 * t, 0.22, 1.1 * (1 - t) * smooth(t * 8), k % 2 ? pale : light);
      }
      kit.beam(high, 0.7, 0.95 * Math.exp(-after / 700));
    };
  },
};
