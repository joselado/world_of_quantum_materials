import type Phaser from 'phaser';
import { bloom, css, mind, orb, runningLine, type Ctx, type Pt } from './guardians/light';
import { breathe, carry, floating, paintedLayer, pivot, turn } from './guardians/figure';

// Noether's avatar -- world 1's guardian (Noether's theorem: every continuous
// symmetry of the action carries a conserved current). The figure is that
// current: it leaves the heart, sweeps out in a fan of slender wings and
// comes back to where it started. Every line closes on itself, and the
// charges carried along them are always the same in number: nothing that
// leaves the heart is lost. The symmetry is in the two small wheels it runs
// through, one at the heart and one about the head, which a turn takes into
// themselves; they turn in opposite senses, as neighbouring cells of one flow
// do.
const GOLD = 0xffcf4a;
const HOT = 0xfff4cc;
// The lines of the wings cross and their light adds up, so theirs is a warmer
// gold, which stays gold where it does.
const BRIGHT = 0xffc650;
const AMBER = 0xff8a1c;
const DEEP = 0x2c1806;
const HEAD: Pt = { x: 0, y: -27 };
const HEART: Pt = { x: 0, y: 0 };

// A pair of wings: where it points (degrees above the horizontal), how long it
// is, how far it opens, how much it sweeps up on the way out, and how many
// charges each wing carries.
interface Wing {
  aim: number;
  length: number;
  open: number;
  sweep: number;
  charges: number;
  duration: number;
}
const WINGS: Wing[] = [
  { aim: 36, length: 45, open: 3.4, sweep: 12, charges: 2, duration: 9800 },
  { aim: 16, length: 41, open: 3.2, sweep: 14, charges: 1, duration: 9000 },
  { aim: -5, length: 35, open: 3, sweep: 15, charges: 1, duration: 7700 },
  { aim: -27, length: 28, open: 2.7, sweep: 15, charges: 1, duration: 6200 },
  { aim: -82, length: 31.5, open: 3.6, sweep: -7, charges: 1, duration: 7900 },
];

// The way round one line of a wing, from the heart (u = 0) out and back
// (u = 1). `inset` (0..1) names the line, 1 the outermost.
const wayRound = ({ aim, length, open, sweep }: Wing, side: number, inset = 1) => (u: number): Pt => {
  const out = Math.sin(Math.PI * u) ** 2;
  const along = length * (0.45 + 0.55 * inset) * out;
  const across = open * inset * 1.54 * Math.sin(2 * Math.PI * u) * Math.abs(Math.cos(Math.PI * u)) ** 0.5;
  const a = ((aim + sweep * (along / length) ** 1.5) * Math.PI) / 180;
  return { x: HEART.x + side * (along * Math.cos(a) + across * Math.sin(a)), y: HEART.y - along * Math.sin(a) + across * Math.cos(a) };
};

interface Circle {
  r: number;
  width: number;
  // How many bright fronts run on it, and how many charges it carries.
  fronts: number;
  charges: number;
}
const HEAD_CIRCLES: Circle[] = [{ r: 10.4, width: 0.75, fronts: 3, charges: 3 }];
const HEART_CIRCLES: Circle[] = [
  { r: 12, width: 1.1, fronts: 3, charges: 4 },
  { r: 8.6, width: 0.6, fronts: 2, charges: 0 },
];

function paintCircle(ctx: Ctx, c: Pt, { r, width, fronts, charges }: Circle, sense: number) {
  const at = (u: number): Pt => ({ x: c.x + r * Math.cos(sense * 2 * Math.PI * u), y: c.y + r * Math.sin(sense * 2 * Math.PI * u) });
  runningLine(ctx, at, width, GOLD, HOT, (u) => 0.14 + 0.86 * ((fronts * u) % 1) ** 2.2, 144);
  for (let i = 0; i < charges; i++) orb(ctx, at(i / charges).x, at(i / charges).y, 1.6, GOLD);
}

export function makeNoetherAvatar(scene: Phaser.Scene, scale = 1): Phaser.GameObjects.Container {
  const { outer, inner } = floating(scene, 1.6);
  const wings = paintedLayer(scene, 'noether-wings', scale, (ctx) => {
    bloom(ctx, HEART.x, HEART.y, 26, GOLD, 0.4);
    bloom(ctx, HEAD.x, HEAD.y, 15, HOT, 0.35);
    for (const wing of WINGS) for (const side of [-1, 1]) {
      // The dark they stand out from on the sand of her own world.
      const rim = wayRound(wing, side);
      ctx.beginPath();
      for (let i = 0; i <= 60; i++) ctx.lineTo(rim(i / 60).x, rim(i / 60).y);
      const tip = rim(0.5);
      const g = ctx.createLinearGradient(HEART.x, HEART.y, tip.x, tip.y);
      for (const [t, a] of [[0, 0.8], [0.6, 0.6], [1, 0.4]]) g.addColorStop(t, css(DEEP, a));
      ctx.fillStyle = g;
      ctx.fill();
      // Brighter on the way out than on the way back, so the flow has a sense.
      for (const [inset, width, alpha] of [[1, 1.05, 1], [0.6, 0.5, 0.8]])
        runningLine(ctx, wayRound(wing, side, inset), width, AMBER, BRIGHT, (u) => alpha * (0.55 + 0.45 * (1 - u) ** 1.2), 120);
    }
  }, { body: { edge: DEEP } });
  inner.add(wings);
  breathe(scene, wings, { alpha: { from: 0.82, to: 1 } }, 1800);

  for (const [i, wing] of WINGS.entries()) for (const side of [-1, 1]) {
    const charges = Array.from({ length: wing.charges }, () => paintedLayer(scene, 'noether-charge', scale, (ctx) => orb(ctx, 0, 0, 1.9, GOLD), { body: { edge: DEEP }, spot: { x: 0, y: 0 } }));
    inner.add(charges);
    carry(scene, charges, scale, wing.duration, (u) => wayRound(wing, side)((u + i * 0.17) % 1));
  }

  // One speed along every circle, so a longer one takes longer to come round.
  const wheel = (name: string, c: Pt, circles: Circle[], sense: number) =>
    circles.forEach((circle, i) => {
      const layer = pivot(scene, scale, c.x, c.y, paintedLayer(scene, `noether-${name}${i}`, scale, (ctx) => paintCircle(ctx, c, circle, sense), { body: { edge: DEEP } }));
      inner.add(layer);
      turn(scene, layer, 700 * circle.r, sense);
    });
  wheel('heart', HEART, HEART_CIRCLES, 1);
  wheel('head', HEAD, HEAD_CIRCLES, -1);

  const lights = paintedLayer(scene, 'noether-lights', scale, (ctx) => {
    orb(ctx, HEART.x, HEART.y, 3.8, GOLD);
    mind(ctx, GOLD, 0x8a5510, { ...HEAD, rx: 3.9, ry: 5.4 });
  });
  inner.add(lights);
  breathe(scene, lights, { alpha: { from: 0.8, to: 1 } }, 1500);
  return outer;
}
