import type Phaser from 'phaser';
import { bloom, css, glowLine, mind, orb, outlineOf, ring, veil, type Ctx, type Pt } from './guardians/light';
import { breathe, floating, paintedLayer, run } from './guardians/figure';

// Franklin's avatar -- world 9's guardian (X-ray diffraction from disordered
// and porous carbon, excitations and defects). Her body is how a diffraction
// pattern comes about. Each of her shoulders is a defect that scatters the
// wave that falls on it, so a round wave spreads from each, and light stands
// where two crests meet. The crests run outward, and the points of light run
// down between them. About her head stands what a film records of it: rings,
// since the grains of a powder lie in all directions, soft where a perfect
// crystal would leave sharp lines, and brighter in arcs where more of the
// grains lie the same way.
const VIOLET = 0xb98bff;
const PALE = 0xf5ebff;
const CREST = 0xc7a8ff;
const DEEP = 0x150a28;
const HEAD: Pt = { x: 0, y: -28 };
const RINGS = [8.6, 13.2];
const SHOULDER: Pt = { x: 16, y: -8 };
const SHOULDERS: Pt[] = [{ x: -SHOULDER.x, y: SHOULDER.y }, SHOULDER];
const SIDE: Pt[] = [{ x: 4, y: -11.5 }, { x: 15, y: -12 }, { x: 19, y: -7 }, { x: 14, y: 8 }, { x: 7, y: 22 }, { x: 0.5, y: 34 }];
const WAVELENGTH = 4.2;
const CRESTS = 14;
// The wave at so many moments of its period, shown one into the next.
const PHASES = 3;
const PERIOD = 3000;
const FADE: [number, number] = [27, 38];

function paintHalo(ctx: Ctx) {
  bloom(ctx, HEAD.x, HEAD.y, 18, VIOLET, 0.5);
  RINGS.forEach((r, i) => {
    for (const [w, a] of [[3.4, 0.14], [2, 0.24], [0.8, 0.5]]) {
      ctx.strokeStyle = css(i ? VIOLET : PALE, a);
      ctx.lineWidth = w;
      ctx.beginPath();
      ring(ctx, HEAD.x, HEAD.y, r)();
      ctx.stroke();
    }
    for (let k = 0; k < 6; k++) {
      const a = (Math.PI * (k + 0.5 * i)) / 3;
      glowLine(ctx, ring(ctx, HEAD.x, HEAD.y, r, r, a - 0.16, a + 0.16), 0.9, VIOLET, 0xffffff);
    }
  });
}

// The two waves inside her outline, `phase` of a period after they left.
const paintWaves = (phase: number) => (ctx: Ctx) => {
  ctx.save();
  ctx.beginPath();
  outlineOf(ctx, SIDE)();
  ctx.closePath();
  ctx.clip();
  const crest = (n: number) => (n + phase) * WAVELENGTH;
  for (const s of SHOULDERS) for (let n = 0; n < CRESTS; n++) if (crest(n) > 0) glowLine(ctx, ring(ctx, s.x, s.y, crest(n)), 0.5, VIOLET, CREST, 0.85);
  for (let i = 0; i < CRESTS; i++) for (let k = 0; k < CRESTS; k++) {
    // Where a crest of the left wave meets one of the right.
    const x = (crest(i) ** 2 - crest(k) ** 2) / (4 * SHOULDER.x);
    const below = crest(i) ** 2 - (x + SHOULDER.x) ** 2;
    if (below > 0) orb(ctx, x, SHOULDER.y + Math.sqrt(below), 1.4, VIOLET);
  }
  ctx.restore();
};

export function makeFranklinAvatar(scene: Phaser.Scene, scale = 1): Phaser.GameObjects.Container {
  const { outer, inner } = floating(scene, 1, 3000);
  inner.add(paintedLayer(scene, 'franklin-glow', scale, (ctx) => bloom(ctx, 0, -4, 36, VIOLET, 0.28), { soft: true }));
  const halo = paintedLayer(scene, 'franklin-halo', scale, paintHalo, { body: { edge: DEEP } });
  inner.add(halo);
  breathe(scene, halo, { alpha: { from: 0.75, to: 1 } }, 1900);
  inner.add(paintedLayer(scene, 'franklin-dark', scale, (ctx) => veil(ctx, outlineOf(ctx, SIDE), -13, 44, DEEP, 0x4a2f7e, 0.95)));

  const waves = Array.from({ length: PHASES }, (_, i) => paintedLayer(scene, `franklin-waves${i}`, scale, paintWaves(i / PHASES), { body: { fade: FADE, edge: DEEP } }));
  inner.add(waves);
  run(scene, waves[0], PHASES, PERIOD, (at) =>
    waves.forEach((wave, i) => {
      // How far the moment of this picture lies from now, round the period.
      const off = Math.abs(((at - i + 1.5 * PHASES) % PHASES) - PHASES / 2);
      // The nearest one always leads, so that the points stay sharp.
      if (wave.active) wave.setAlpha(Math.min(1, Math.max(0, 1.6 * (1 - off))));
    })
  );

  inner.add(paintedLayer(scene, 'franklin-frame', scale, (ctx) => {
    glowLine(ctx, () => { outlineOf(ctx, SIDE)(); ctx.closePath(); }, 0.8, VIOLET, PALE);
    for (const s of SHOULDERS) orb(ctx, s.x, s.y, 3.4, VIOLET);
  }, { body: { fade: FADE, edge: DEEP } }));
  const head = paintedLayer(scene, 'franklin-head', scale, (ctx) => mind(ctx, VIOLET, 0x4a2a80, { ...HEAD, rx: 4.4, ry: 5.9 }));
  inner.add(head);
  breathe(scene, head, { alpha: { from: 0.82, to: 1 } }, 1500);
  return outer;
}
