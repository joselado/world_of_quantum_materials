import type Phaser from 'phaser';
import { bloom, css, curve, glowLine, orb, runningLine, segment, veil, type Ctx, type Pt } from './guardians/light';
import { breathe, carry, floating, paintedLayer, pivot, turn } from './guardians/figure';

// Skłodowska-Curie's avatar -- world 10's guardian, who leads the circle and
// teaches the last moves of all. Her head is the source, a grain of radium
// that throws rays in every direction, and out of it come the three that a
// magnetic field tells apart: the heavy alpha, bent a little one way, the
// light beta, bent strongly the other, and the gamma, which goes straight. The
// body is the law of its decay, the number of atoms left as time runs down
// the figure: wide at the shoulders and down to half its width after
// every half-life, each marked by a bar, so that it thins out for ever and
// never quite ends.
const RADIUM = 0xd2f04f;
const PALE = 0xfbffe0;
const DEEP = 0x182006;
const SOURCE: Pt = { x: 0, y: -23.5 };

const TOP = -8;
const FOOT = 34;
const WIDE = 17;
const HALF_LIFE = 9.4;
const half = (y: number) => WIDE * 2 ** (-(y - TOP) / HALF_LIFE);

const RAYS = 32;
function paintRays(ctx: Ctx) {
  for (let i = 0; i < RAYS; i++) {
    const a = (i * 2 * Math.PI) / RAYS;
    const r = [21, 13, 17, 13][i % 4];
    const wide = i % 2 ? 0.026 : 0.05;
    const g = ctx.createRadialGradient(SOURCE.x, SOURCE.y, 5, SOURCE.x, SOURCE.y, r);
    g.addColorStop(0, css(0xffffff, 1));
    g.addColorStop(0.45, css(RADIUM, 0.85));
    g.addColorStop(1, css(RADIUM, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    // Widest near the source and a point at its end.
    ctx.moveTo(SOURCE.x + 5 * Math.cos(a - 2.2 * wide), SOURCE.y + 5 * Math.sin(a - 2.2 * wide));
    ctx.lineTo(SOURCE.x + r * Math.cos(a), SOURCE.y + r * Math.sin(a));
    ctx.lineTo(SOURCE.x + 5 * Math.cos(a + 2.2 * wide), SOURCE.y + 5 * Math.sin(a + 2.2 * wide));
    ctx.fill();
  }
}

function paintDecay(ctx: Ctx) {
  const edge = (s: number, inward = 1) => (u: number): Pt => ({ x: s * inward * half(TOP + (FOOT - TOP) * u), y: TOP + (FOOT - TOP) * u });
  veil(ctx, () => { curve(ctx, edge(1))(); for (let i = 48; i >= 0; i--) { const p = edge(-1)(i / 48); ctx.lineTo(p.x, p.y); } }, TOP, FOOT, DEEP, 0x5f7a16, 0.85);
  // The curve itself, and smaller samples of the same stuff inside it, which
  // halve in the same time.
  for (const [inward, width, alpha] of [[1, 1, 1], [0.72, 0.45, 0.7], [0.46, 0.4, 0.55], [0.22, 0.35, 0.45]]) {
    for (const s of [-1, 1]) runningLine(ctx, edge(s, inward), width, RADIUM, inward === 1 ? PALE : RADIUM, (u) => alpha * (1 - 0.4 * u) * Math.min(1, 9 * (1 - u)), 48);
  }
  // A bar at the start and after each half-life.
  for (let n = 0; n < 5; n++) {
    const y = TOP + n * HALF_LIFE;
    if (y > FOOT) break;
    glowLine(ctx, segment(ctx, { x: -half(y), y }, { x: half(y), y }), n ? 0.7 : 0.95, RADIUM, n ? PALE : 0xffffff);
    for (const s of [-1, 1]) orb(ctx, s * half(y), y, n ? 1.6 : 2.2, RADIUM);
  }
  glowLine(ctx, segment(ctx, { x: 0, y: SOURCE.y + 6 }, { x: 0, y: TOP }), 0.7, RADIUM, PALE);
}

// What leaves the source: its colour, how its track bends (per unit of
// length), how far it gets, how large it is and how fast.
const EMITTED: { name: string; color: number; bend: number; reach: number; size: number; duration: number; angles: number[] }[] = [
  { name: 'alpha', color: 0xffb45c, bend: 0.014, reach: 27, size: 2.5, duration: 2600, angles: [2.86, 0.02] },
  { name: 'beta', color: 0x7fe4ff, bend: -0.062, reach: 36, size: 1.5, duration: 1700, angles: [3.75, 0.85] },
  { name: 'gamma', color: 0xffffff, bend: 0, reach: 40, size: 1.3, duration: 1000, angles: [3.36, -0.24] },
];
const track = (angle: number, bend: number, l: number): Pt =>
  bend
    ? { x: SOURCE.x + (Math.sin(angle + bend * l) - Math.sin(angle)) / bend, y: SOURCE.y - (Math.cos(angle + bend * l) - Math.cos(angle)) / bend }
    : { x: SOURCE.x + l * Math.cos(angle), y: SOURCE.y + l * Math.sin(angle) };

export function makeSklodowskaCurieAvatar(scene: Phaser.Scene, scale = 1): Phaser.GameObjects.Container {
  const { outer, inner } = floating(scene, 1, 3000);
  const glow = paintedLayer(scene, 'curie-glow', scale, (ctx) => {
    bloom(ctx, 0, -10, 35, RADIUM, 0.24);
    bloom(ctx, SOURCE.x, SOURCE.y, 21, RADIUM, 0.6);
  });
  inner.add(glow);
  breathe(scene, glow, { alpha: { from: 0.7, to: 1 } }, 1500);
  const rays = pivot(scene, scale, SOURCE.x, SOURCE.y, paintedLayer(scene, 'curie-rays', scale, paintRays, { body: { edge: DEEP } }));
  inner.add(rays);
  turn(scene, rays, 36000);
  inner.add(paintedLayer(scene, 'curie-tracks', scale, (ctx) => {
    for (const e of EMITTED) for (const a of e.angles) runningLine(ctx, (u) => track(a, e.bend, 6 + (e.reach - 6) * u), e.name === 'alpha' ? 0.95 : 0.5, e.color, e.color, (u) => 0.95 - 0.75 * u, 32);
  }, { body: { edge: DEEP } }));
  inner.add(paintedLayer(scene, 'curie-body', scale, paintDecay, { body: { edge: DEEP } }));

  for (const e of EMITTED) {
    e.angles.forEach((angle, i) => {
      const dot = paintedLayer(scene, `curie-${e.name}`, scale, (ctx) => orb(ctx, 0, 0, e.size, e.color), { spot: { x: 0, y: 0 } });
      inner.add(dot);
      carry(scene, [dot], scale, e.duration * (1 + 0.15 * i), (u) => ({ ...track(angle, e.bend, 6 + (e.reach - 6) * u), alpha: 1 - u ** 3 }));
    });
  }
  const source = paintedLayer(scene, 'curie-source', scale, (ctx) => {
    ctx.save();
    ctx.translate(SOURCE.x, SOURCE.y);
    ctx.scale(1, 1.36);
    orb(ctx, 0, 0, 6, RADIUM);
    ctx.restore();
  });
  inner.add(source);
  breathe(scene, source, { alpha: { from: 0.8, to: 1 } }, 900);
  return outer;
}
