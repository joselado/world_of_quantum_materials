import type Phaser from 'phaser';
import { along, bloom, glowLine, mind, orb, outlineOf, runningLine, veil, type Ctx, type Pt } from './guardians/light';
import { breathe, carry, floating, paintedLayer, pivot, turn } from './guardians/figure';
import { seededRandom } from './colors';

// Kondo's avatar -- world 8's guardian (a magnetic moment that the conduction
// electrons screen, and the clouds he teaches). The figure in the middle is
// the moment: slender, still, and one spin up from head to foot. Around it
// turns the cloud, the only round silhouette in the roster, made of electrons
// that never leave it. Their spins point down, against his, so that from
// outside the two together carry no moment at all. The cloud is densest close
// to him and thins outward.
const CORAL = 0xff7a55;
const PALE = 0xffeae2;
const DEEP = 0x2a0b08;
const C: Pt = { x: 0, y: -5 };
const RIM = 35;
const HEAD: Pt = { x: 0, y: -23 };
const SIDE: Pt[] = [{ x: 1.4, y: -15.6 }, { x: 6.6, y: -13.4 }, { x: 7.6, y: -6 }, { x: 4.6, y: 8 }, { x: 0.4, y: 24 }];

// A spin: an arrow of light through a point.
function spin(ctx: Ctx, p: Pt, length: number, up: boolean, width: number, core = 0xffffff) {
  const s = up ? -1 : 1;
  const tip = p.y + (s * length) / 2;
  const barb = length * (up ? 0.17 : 0.3);
  glowLine(ctx, () => {
    ctx.moveTo(p.x, p.y - (s * length) / 2);
    ctx.lineTo(p.x, tip);
    ctx.moveTo(p.x - barb, tip - s * barb);
    ctx.lineTo(p.x, tip);
    ctx.lineTo(p.x + barb, tip - s * barb);
  }, width, CORAL, core);
}

function paintMoment(ctx: Ctx) {
  veil(ctx, outlineOf(ctx, SIDE), -16, 25, DEEP, 0x9c3a24, 0.9);
  for (const s of [-1, 1]) glowLine(ctx, () => { for (let i = 0; i <= 40; i++) { const p = along(SIDE, i / 40); ctx.lineTo(s * p.x, p.y); } }, 0.6, CORAL, PALE);
  mind(ctx, CORAL, 0x8f2d18, { ...HEAD, rx: 3.8, ry: 5.2 });
}

// One shell of the cloud: electrons on their way round, each with its trail.
const shell = (seed: number, r0: number, r1: number, count: number, sense: number) => (ctx: Ctx) => {
  const random = seededRandom(seed);
  for (let i = 0; i < count; i++) {
    // Even round the circle, so that no side of the cloud is bare.
    const a = ((i + 0.7 * random()) * 2 * Math.PI) / count;
    const r = r0 + (r1 - r0) * random();
    const long = (0.45 + 0.75 * random()) * sense;
    const near = 1 - (r - 11) / (RIM - 5);
    const at = (u: number): Pt => ({ x: C.x + r * Math.cos(a + long * u), y: C.y + r * Math.sin(a + long * u) });
    runningLine(ctx, at, 0.55 + 0.75 * near, CORAL, PALE, (u) => (0.35 + 0.65 * near) * u ** 1.5, 26);
    if (i % 2 === 0) orb(ctx, at(1).x, at(1).y, 1.2 + 0.7 * near, CORAL, 0.6 + 0.4 * near);
  }
};

export function makeKondoAvatar(scene: Phaser.Scene, scale = 1): Phaser.GameObjects.Container {
  const { outer, inner } = floating(scene, 0.8, 3200);
  const mist = paintedLayer(scene, 'kondo-mist', scale, (ctx) => {
    const g = ctx.createRadialGradient(C.x, C.y, 4, C.x, C.y, RIM);
    for (const [t, a] of [[0, 0.62], [0.5, 0.46], [0.85, 0.3], [1, 0]]) g.addColorStop(t, `rgba(90,28,20,${a})`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(C.x, C.y, RIM, 0, 2 * Math.PI);
    ctx.fill();
    bloom(ctx, C.x, C.y, RIM, CORAL, 0.4);
  });
  inner.add(mist);
  breathe(scene, mist, { alpha: { from: 0.75, to: 1 } }, 2400);
  const shells: [string, (ctx: Ctx) => void, number, number][] = [
    ['kondo-far', shell(5, 28, 33.5, 17, -1), 26000, -1],
    ['kondo-mid', shell(23, 20.5, 26.5, 17, 1), 17000, 1],
    ['kondo-near', shell(11, 12.5, 19, 13, -1), 10000, -1],
  ];
  for (const [name, paint, duration, sense] of shells) {
    const layer = pivot(scene, scale, C.x, C.y, paintedLayer(scene, name, scale, paint, { body: { edge: DEEP } }));
    inner.add(layer);
    turn(scene, layer, duration, sense);
  }
  inner.add(paintedLayer(scene, 'kondo-body', scale, paintMoment, { body: { edge: DEEP } }));
  const moment = paintedLayer(scene, 'kondo-spin-up', scale, (ctx) => {
    bloom(ctx, 0, 0, 11, CORAL, 0.6);
    spin(ctx, { x: 0, y: 1.5 }, 27, true, 1.5);
  });
  inner.add(moment);
  breathe(scene, moment, { alpha: { from: 0.72, to: 1 } }, 1200);

  // The spins that answer it go round with the cloud and always point down.
  const screening = Array.from({ length: 6 }, () => paintedLayer(scene, 'kondo-spin-down', scale, (ctx) => spin(ctx, { x: 0, y: 0 }, 7, false, 0.75), { body: { edge: DEEP }, spot: { x: 0, y: 0 } }));
  inner.add(screening);
  carry(scene, screening, scale, 17000, (u) => ({ x: C.x + 23.5 * Math.cos(2 * Math.PI * u), y: C.y + 23.5 * Math.sin(2 * Math.PI * u) }));
  return outer;
}
