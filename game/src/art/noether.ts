import type Phaser from 'phaser';
import { bloom, css, curve, glowLine, mind, orb, runningLine, type Ctx, type Pt } from './guardians/light';
import { breathe, carry, floating, paintedLayer, pivot, turn } from './guardians/figure';

// Noether's avatar -- world 1's guardian (Noether's theorem: every continuous
// symmetry of the action carries a conserved current). Her gown is the energy
// landscape that every turn about its axis takes into itself, a peak with a
// round valley about it. Since no direction is special, nothing pushes a
// charge along the valley or holds it back: the charges go round for ever at
// one speed and are always the same in number, which is the current that the
// symmetry conserves. The circle about her head is the same valley seen from
// straight above, with the same charges in the same places.
const GOLD = 0xffcf4a;
const HOT = 0xfff4cc;
// The lines of the net lie close and their light adds up, so theirs is a
// warmer gold, which stays gold where it does.
const BRIGHT = 0xffc650;
const AMBER = 0xff8a1c;
const DEEP = 0x2c1806;
const HEAD: Pt = { x: 0, y: -28 };

// The landscape: how far out its valley and its rim lie, how high its peak and
// its valley stand, and how much one looks down on it.
const VALLEY = 24;
const RIM = 31.5;
const PEAK_Y = -19;
const VALLEY_Y = 20;
const TILT = 0.3;
const landscape = (r: number, a: number): Pt => ({
  x: r * Math.cos(a),
  y: VALLEY_Y - (VALLEY_Y - PEAK_Y) * (1 - (r / VALLEY) ** 2) ** 2 + TILT * r * Math.sin(a),
});

const CHARGES = 3;
const ROUND = 7200;
// Where on the way round the first charge stands at the start.
const START = 0.08;
const HALO_R = 10.6;

// Half of the landscape, the far one or the near one.
const paintHalf = (near: boolean) => (ctx: Ctx) => {
  const from = near ? 0 : Math.PI;
  const across = (r: number) => curve(ctx, (u) => landscape(r, from + Math.PI * u), 60);
  if (near) {
    // The dark inside of the peak, which hides what lies behind it.
    const g = ctx.createLinearGradient(0, PEAK_Y, 0, VALLEY_Y + 6);
    g.addColorStop(0, css(0x9a5c12, 0.9));
    g.addColorStop(1, css(DEEP, 0.85));
    ctx.fillStyle = g;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) ctx.lineTo(landscape((VALLEY * i) / 40, 0).x, landscape((VALLEY * i) / 40, 0).y);
    for (let i = 0; i <= 40; i++) ctx.lineTo(landscape(VALLEY, (Math.PI * i) / 40).x, landscape(VALLEY, (Math.PI * i) / 40).y);
    for (let i = 40; i >= 0; i--) ctx.lineTo(landscape((VALLEY * i) / 40, Math.PI).x, landscape((VALLEY * i) / 40, Math.PI).y);
    ctx.fill();
  }
  for (let k = 0; k <= 10; k++) glowLine(ctx, curve(ctx, (u) => landscape(1.2 + (RIM - 1.2) * u, from + (Math.PI * k) / 10), 60), 0.34, AMBER, BRIGHT, near ? 0.85 : 0.35);
  for (const r of [5, 9.5, 14, 19, 28]) glowLine(ctx, across(r), 0.34, AMBER, BRIGHT, near ? 0.8 : 0.35);
  glowLine(ctx, across(RIM), 0.9, AMBER, HOT, near ? 1 : 0.8);
  glowLine(ctx, across(VALLEY), 1, AMBER, HOT, near ? 1 : 0.6);
};

// The valley from above: each charge with the light it draws behind it.
function paintHalo(ctx: Ctx) {
  const at = (i: number, u: number): Pt => {
    const a = 2 * Math.PI * (START + (i + u - 1) / CHARGES);
    return { x: HEAD.x + HALO_R * Math.cos(a), y: HEAD.y + HALO_R * Math.sin(a) };
  };
  for (let i = 0; i < CHARGES; i++) runningLine(ctx, (u) => at(i, u), 0.9, GOLD, HOT, (u) => 0.2 + 0.8 * u ** 2, 40);
  for (let i = 0; i < CHARGES; i++) orb(ctx, at(i, 1).x, at(i, 1).y, 1.7, GOLD);
}

export function makeNoetherAvatar(scene: Phaser.Scene, scale = 1): Phaser.GameObjects.Container {
  const { outer, inner } = floating(scene, 1.2);
  inner.add(paintedLayer(scene, 'noether-glow', scale, (ctx) => bloom(ctx, 0, 0, 34, GOLD, 0.25), { soft: true }));
  const halo = pivot(scene, scale, HEAD.x, HEAD.y, paintedLayer(scene, 'noether-halo', scale, paintHalo, { body: { edge: DEEP } }));
  inner.add(halo);
  turn(scene, halo, ROUND);
  inner.add(paintedLayer(scene, 'noether-far', scale, paintHalf(false), { body: { edge: DEEP } }));
  inner.add(paintedLayer(scene, 'noether-near', scale, paintHalf(true), { body: { edge: DEEP } }));

  const charges = Array.from({ length: CHARGES }, () => paintedLayer(scene, 'noether-charge', scale, (ctx) => orb(ctx, 0, 0, 3, GOLD), { body: { edge: DEEP }, spot: { x: 0, y: 0 } }));
  inner.add(charges);
  // Fainter on the far side, where one sees it through the net, and never gone.
  carry(scene, charges, scale, ROUND, (u) => {
    const a = 2 * Math.PI * (u + START);
    return { ...landscape(VALLEY, a), alpha: 0.7 + 0.3 * Math.sin(a) };
  });

  const head = paintedLayer(scene, 'noether-head', scale, (ctx) => mind(ctx, GOLD, 0x8a5510, { ...HEAD, rx: 4.6, ry: 6 }));
  inner.add(head);
  breathe(scene, head, { alpha: { from: 0.8, to: 1 } }, 1500);
  return outer;
}
