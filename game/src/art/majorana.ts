import type Phaser from 'phaser';
import { along, bloom, css, curve, glowLine, orb, ring, segment, type Ctx, type Pt } from './guardians/light';
import { breathe, floating, paintedLayer } from './guardians/figure';

// Majorana's avatar -- world 5's guardian (one fermion carried as two Majorana
// halves far apart, gamma = gamma^dagger). The figure is cut in two from the
// head down, and its halves, each the mirror of the other, breathe apart and
// together without ever closing. Under them hangs a Kitaev chain: neighbouring
// sites are bound in pairs, and at each end one is left without a partner.
// Those two are the bright ones, and since together they are a single state,
// they pulse as one.
const GREEN = 0x74f594;
const PALE = 0xe8fff0;
const DEEP = 0x06230f;
const HEAD: Pt = { x: 0, y: -27 };

// The right half's outer line, from the top of the shoulder to the foot.
const SIDE: Pt[] = [{ x: 0.6, y: -18 }, { x: 8, y: -17.4 }, { x: 14.6, y: -12 }, { x: 13, y: 0 }, { x: 8, y: 12 }, { x: 3.6, y: 23 }, { x: 0.6, y: 33 }];
const SHELLS = 5;

const halfFigure = (s: 1 | -1) => (ctx: Ctx) => {
  ctx.save();
  ctx.scale(s, 1);
  ctx.beginPath();
  ctx.rect(0, -50, 45, 100);
  ctx.clip();
  const g = ctx.createLinearGradient(0, -18, 0, 32);
  g.addColorStop(0, css(0x1f6b38, 0.85));
  g.addColorStop(0.5, css(DEEP, 0.8));
  g.addColorStop(1, css(DEEP, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  curve(ctx, (u) => along(SIDE, u))();
  ctx.closePath();
  ctx.fill();
  // The outer line and its echoes inward, like the decay of a state that
  // lives on the edge.
  for (let k = 0; k < SHELLS; k++) {
    const shrink = 1 - k * 0.2;
    glowLine(ctx, curve(ctx, (u) => { const p = along(SIDE, u); return { x: 0.6 + (p.x - 0.6) * shrink, y: p.y + k * 1.1 * (1 - u) }; }), 0.95 * Math.exp(-0.32 * k), GREEN, k ? GREEN : 0xffffff, Math.exp(-0.42 * k));
  }
  glowLine(ctx, segment(ctx, { x: 0.6, y: -18 }, { x: 0.6, y: 33 }), 0.6, GREEN, PALE);
  // Half a head and half a halo.
  bloom(ctx, 1.5, HEAD.y, 10, GREEN, 0.4);
  const light = ctx.createRadialGradient(1.2, HEAD.y - 1, 0, 0.6, HEAD.y, 6);
  light.addColorStop(0, '#ffffff');
  light.addColorStop(0.5, '#ffffff');
  light.addColorStop(0.85, css(GREEN));
  light.addColorStop(1, css(0x2a8a48));
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.ellipse(0.6, HEAD.y, 4.4, 5.8, 0, -Math.PI / 2, Math.PI / 2);
  ctx.closePath();
  ctx.fill();
  for (const [r, w] of [[13.4, 0.95], [10.6, 0.4]]) glowLine(ctx, ring(ctx, 0.6, HEAD.y, r, r, -Math.PI / 2 + 0.04, Math.PI / 2 - 0.35), w, GREEN, PALE);
  ctx.restore();
};

// The chain's sites, evenly spaced along the curve it hangs in.
const SITES = 12;
const site = (i: number): Pt => {
  const u = (2 * i) / (SITES - 1) - 1;
  return { x: 33 * u, y: -6 + 19 * (1 - u * u) };
};

export function makeMajoranaAvatar(scene: Phaser.Scene, scale = 1): Phaser.GameObjects.Container {
  const { outer, inner } = floating(scene, 1.1, 2900);
  inner.add(paintedLayer(scene, 'majorana-glow', scale, (ctx) => bloom(ctx, 0, -8, 34, GREEN, 0.28)));
  for (const s of [-1, 1] as const) {
    const side = paintedLayer(scene, `majorana-half${s}`, scale, halfFigure(s), { body: { fade: [16, 34], edge: DEEP } });
    inner.add(side);
    breathe(scene, side, { x: { from: s * 0.5 * scale, to: s * 2.6 * scale } }, 2200);
  }
  inner.add(paintedLayer(scene, 'majorana-chain', scale, (ctx) => {
    for (let i = 1; i < SITES - 1; i += 2) glowLine(ctx, segment(ctx, site(i), site(i + 1)), 1, GREEN, 0xffffff);
    for (let i = 1; i < SITES - 1; i++) orb(ctx, site(i).x, site(i).y, 1.6, GREEN);
  }, { body: { edge: DEEP } }));
  // The two ends are one state, so they shine as one. Each has a box of its
  // own, since their light reaches past the figure's.
  for (const p of [site(0), site(SITES - 1)]) {
    const end = paintedLayer(scene, 'majorana-end', scale, (ctx) => {
      bloom(ctx, 0, 0, 6.5, GREEN, 0.8);
      orb(ctx, 0, 0, 3.6, GREEN);
    }, { spot: { x: 0, y: 0 } }).setPosition(p.x * scale, p.y * scale);
    inner.add(end);
    breathe(scene, end, { alpha: { from: 0.4, to: 1 } }, 1100);
  }
  return outer;
}
