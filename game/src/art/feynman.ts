import type Phaser from 'phaser';
import { along, bloom, css, curve, glowLine, mind, orb, ring, segment, veil, type Ctx, type Pt } from './guardians/light';
import { breathe, carry, floating, paintedLayer } from './guardians/figure';

// Feynman's avatar -- world 7's guardian, whose gift is a higher order of a
// move already carried. The body is a diagram: vertices joined by straight
// propagators, each with the arrow that says which way it runs, wavy lines
// exchanged between them, and round the head a closed loop, the mark of a
// correction of the next order. From one side to the other a particle goes by
// every path at once, faint where neighbouring paths cancel and bright along
// the one where they agree. World 7's tensor networks are drawn in the same
// way, points joined by the lines one sums over.
const AMBER = 0xff9a33;
const PALE = 0xfff0dc;
const DEEP = 0x2a1004;
const HEAD: Pt = { x: 0, y: -27.5 };
const LOOP_R = 12;

const V: Record<string, Pt> = {
  neck: { x: 0, y: -15.5 },
  sl: { x: -13.5, y: -13.5 },
  sr: { x: 13.5, y: -13.5 },
  heart: { x: 0, y: -3 },
  hl: { x: -8.6, y: 9 },
  hr: { x: 8.6, y: 9 },
  knot: { x: 0, y: 17.5 },
  tip: { x: 0, y: 32 },
  wl: { x: -27.5, y: 1.5 },
  wr: { x: 27.5, y: -29 },
};
const LINES: [string, string][] = [
  ['neck', 'sl'],
  ['sr', 'neck'],
  ['sl', 'heart'],
  ['heart', 'sr'],
  ['heart', 'hl'],
  ['hr', 'heart'],
  ['hl', 'knot'],
  ['knot', 'hr'],
  ['knot', 'tip'],
  ['wl', 'sl'],
  ['sr', 'wr'],
];
const WAVY: [string, string, number][] = [
  ['sl', 'hl', 4],
  ['hr', 'sr', 4],
  ['hl', 'hr', 3],
];

// Between two vertices, wound round the straight line `waves` times.
const wavy = (p: Pt, q: Pt, waves: number, height = 1.15) => {
  const [dx, dy] = [q.x - p.x, q.y - p.y];
  const len = Math.hypot(dx, dy);
  return (u: number): Pt => {
    const w = height * Math.sin(2 * Math.PI * waves * u);
    return { x: p.x + dx * u - (dy / len) * w, y: p.y + dy * u + (dx / len) * w };
  };
};
function arrow(ctx: Ctx, at: Pt, angle: number, size: number) {
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(angle);
  ctx.fillStyle = css(PALE);
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(-size * 0.7, -size * 0.8);
  ctx.lineTo(-size * 0.35, 0);
  ctx.lineTo(-size * 0.7, size * 0.8);
  ctx.fill();
  ctx.restore();
}

// Paths with the same two ends, `off` being how far each strays.
const path = (off: number, wobble: number) => (u: number): Pt => {
  const [p, q] = [V.wl, V.wr];
  const bow = off * Math.sin(Math.PI * u) + wobble * Math.sin(3 * Math.PI * u);
  return { x: p.x + (q.x - p.x) * u + 0.48 * bow, y: p.y + (q.y - p.y) * u + 0.87 * bow };
};
const CLASSICAL = path(7, 0);

function paintBody(ctx: Ctx) {
  veil(ctx, () => { for (const k of ['neck', 'sr', 'heart', 'hr', 'knot', 'hl', 'heart', 'sl']) ctx.lineTo(V[k].x, V[k].y); }, -16, 22, DEEP, 0x8a4a10, 0.85);
  bloom(ctx, V.heart.x, V.heart.y, 10, AMBER, 0.45);
  for (const [a, b, n] of WAVY) glowLine(ctx, curve(ctx, wavy(V[a], V[b], n), 90), 0.45, AMBER, AMBER);
  for (const [a, b] of LINES) {
    const [p, q] = [V[a], V[b]];
    glowLine(ctx, segment(ctx, p, q), 0.72, AMBER, PALE);
    arrow(ctx, { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, Math.atan2(q.y - p.y, q.x - p.x), 1.7);
  }
  glowLine(ctx, segment(ctx, V.neck, { x: 0, y: HEAD.y + 5 }), 0.6, AMBER, PALE);
  for (const [k, p] of Object.entries(V)) if (k !== 'tip') orb(ctx, p.x, p.y, k === 'heart' ? 2.7 : 2, AMBER);
  mind(ctx, AMBER, 0x8c430c, HEAD);
}

function paintHalo(ctx: Ctx) {
  const at = (a: number): Pt => ({ x: HEAD.x + LOOP_R * Math.cos(a), y: HEAD.y + LOOP_R * Math.sin(a) });
  bloom(ctx, 0, -8, 32, AMBER, 0.24);
  glowLine(ctx, ring(ctx, HEAD.x, HEAD.y, LOOP_R), 0.75, AMBER, PALE);
  const ends = [-2.75, -0.39, 2.55, 0.59, -2.05, -1.09];
  for (let i = 0; i < ends.length; i += 2) glowLine(ctx, curve(ctx, wavy(at(ends[i]), at(ends[i + 1]), [6, 5, 3][i / 2], 0.9), 110), 0.4, AMBER, AMBER);
  for (const a of [-1.57, 0.0, 3.14]) arrow(ctx, at(a), a + Math.PI / 2, 1.6);
  for (const a of ends) orb(ctx, at(a).x, at(a).y, 1.5, AMBER);
}

export function makeFeynmanAvatar(scene: Phaser.Scene, scale = 1): Phaser.GameObjects.Container {
  const { outer, inner } = floating(scene, 1.4, 2600);
  const halo = paintedLayer(scene, 'feynman-halo', scale, paintHalo, { body: { edge: DEEP } });
  inner.add(halo);
  breathe(scene, halo, { alpha: { from: 0.82, to: 1 } }, 1700);
  const paths = paintedLayer(scene, 'feynman-paths', scale, (ctx) => {
    for (const [off, wobble, alpha] of [[-12, 1, 0.14], [-7, -2, 0.2], [-2, 2, 0.32], [4, -1, 0.6], [10, 1, 0.6], [14, -2, 0.34], [19, 2, 0.22], [25, -1, 0.14]]) glowLine(ctx, curve(ctx, path(off, wobble)), 0.32, AMBER, PALE, alpha);
    glowLine(ctx, curve(ctx, CLASSICAL), 0.55, AMBER, 0xffffff, 0.95);
  });
  inner.add(paths);
  breathe(scene, paths, { alpha: { from: 0.5, to: 1 } }, 1300);
  inner.add(paintedLayer(scene, 'feynman-body', scale, paintBody, { body: { fade: [20, 33], edge: DEEP } }));

  const particle = paintedLayer(scene, 'feynman-particle', scale, (ctx) => orb(ctx, 0, 0, 2.1, AMBER), { spot: { x: 0, y: 0 } });
  inner.add(particle);
  const route = Array.from({ length: 13 }, (_, i) => CLASSICAL(i / 12));
  carry(scene, [particle], scale, 1900, (u) => ({ ...along(route, u), alpha: Math.min(1, 6 * Math.min(u, 1 - u)) }));
  return outer;
}
