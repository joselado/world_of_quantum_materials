import type Phaser from 'phaser';
import { bloom, css, glowLine, mind, orb, ring, segment, type Ctx, type Pt } from './guardians/light';
import { breathe, floating, paintedLayer } from './guardians/figure';

// Landau's avatar -- world 4's guardian (Landau quantization: in a
// perpendicular field a two-dimensional electron gas keeps only the levels
// E_n = hbar*omega_c*(n + 1/2)). The body is that spectrum, seen as the orbits
// it stands for: each level a flat ring, all of them one spacing apart in
// height, and the ring of level n as wide as its cyclotron orbit, which grows
// as sqrt(2n + 1). That is what gives him his shoulders. The lower levels are
// filled and the upper ones empty. The field goes straight up through him and
// on both sides, and one electron runs round its level and then jumps to the
// next, never through the gap between.
const BLUE = 0x7288ff;
const PALE = 0xe6eaff;
const DEEP = 0x0a0d30;
const HEAD: Pt = { x: 0, y: -27 };
const LEVELS = 6;
const FILLED = 3;
const SPACING = 7.4;
const FOOT = 27;
const levelY = (n: number) => FOOT - n * SPACING;
const levelR = (n: number) => 7.4 * Math.sqrt(2 * n + 1);
const FLAT = 0.24;

function paintField(ctx: Ctx) {
  bloom(ctx, 0, -4, 36, BLUE, 0.28);
  bloom(ctx, HEAD.x, HEAD.y, 16, PALE, 0.4);
  for (const [x, alpha] of [[-32, 0.45], [-22, 0.6], [-11, 0.75], [11, 0.75], [22, 0.6], [32, 0.45]]) {
    const top = -40 + Math.abs(x) * 0.5;
    glowLine(ctx, segment(ctx, { x, y: 31 }, { x, y: top }), 0.4, BLUE, PALE, alpha);
    glowLine(ctx, () => { ctx.moveTo(x - 1.6, top + 2.4); ctx.lineTo(x, top); ctx.lineTo(x + 1.6, top + 2.4); }, 0.4, BLUE, PALE, alpha);
  }
}

// One half of every ring: the far one goes behind the axis, the near one over it.
const levels = (near: boolean) => (ctx: Ctx) => {
  for (let n = 0; n < LEVELS; n++) {
    const [y, r] = [levelY(n), levelR(n)];
    const full = n < FILLED;
    if (!near) {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, css(full ? PALE : BLUE, full ? 0.5 : 0.1));
      g.addColorStop(1, css(BLUE, full ? 0.4 : 0.16));
      ctx.save();
      ctx.translate(0, y);
      ctx.scale(r, r * FLAT);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 1, 0, 2 * Math.PI);
      ctx.fill();
      ctx.restore();
    }
    const [from, to] = near ? [0, Math.PI] : [Math.PI, 2 * Math.PI];
    glowLine(ctx, ring(ctx, 0, y, r, r * FLAT, from, to), full ? 0.95 : 0.6, BLUE, full ? 0xffffff : PALE, near ? 1 : 0.5);
    // As many states in one level as in the next.
    if (full) for (let i = 0; i < 6; i++) {
      const a = ((i + 0.5) * Math.PI) / 3;
      if (Math.sin(a) > 0 === near) orb(ctx, r * Math.cos(a), y + r * FLAT * Math.sin(a), 1.35, BLUE);
    }
  }
};

export function makeLandauAvatar(scene: Phaser.Scene, scale = 1): Phaser.GameObjects.Container {
  const { outer, inner } = floating(scene, 0.9, 3100);
  const field = paintedLayer(scene, 'landau-field', scale, paintField, { body: { edge: DEEP } });
  inner.add(field);
  breathe(scene, field, { alpha: { from: 0.7, to: 1 } }, 2300);
  inner.add(paintedLayer(scene, 'landau-far', scale, levels(false), { body: { edge: DEEP } }));
  inner.add(paintedLayer(scene, 'landau-axis', scale, (ctx) => {
    glowLine(ctx, segment(ctx, { x: 0, y: 33 }, { x: 0, y: HEAD.y }), 0.9, BLUE, PALE, 0.9);
    glowLine(ctx, ring(ctx, HEAD.x, HEAD.y, 11, 11 * FLAT * 1.3), 0.65, BLUE, PALE);
    mind(ctx, BLUE, 0x2a3390, HEAD);
  }, { body: { edge: DEEP } }));
  inner.add(paintedLayer(scene, 'landau-near', scale, levels(true), { body: { edge: DEEP } }));

  // Round its level, then on the next one at once.
  const electron = paintedLayer(scene, 'landau-electron', scale, (ctx) => orb(ctx, 0, 0, 2.4, 0xffffff));
  inner.add(electron);
  const clock = { u: 0 };
  const place = () => {
    if (!electron.active) return;
    const steps = 2 * LEVELS - 2;
    const at = Math.min(steps - 1e-6, clock.u * steps);
    const k = Math.floor(at);
    const n = k < LEVELS ? k : steps - k;
    const a = 2 * Math.PI * at;
    electron.setPosition(levelR(n) * Math.cos(a) * scale, (levelY(n) + levelR(n) * FLAT * Math.sin(a)) * scale).setAlpha(Math.sin(a) > 0 ? 1 : 0.6);
  };
  place();
  const tween = scene.tweens.add({ targets: clock, u: 1, duration: 11000, repeat: -1, ease: 'Linear', onUpdate: place });
  electron.once('destroy', () => tween.remove());
  return outer;
}
