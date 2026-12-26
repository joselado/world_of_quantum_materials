import type Phaser from 'phaser';
import { bloom, curve, glowLine, mind, orb, ring, segment, type Ctx, type Pt } from './guardians/light';
import { breathe, floating, paintedLayer } from './guardians/figure';

// Bloch's avatar -- world 2's guardian (Bloch's theorem: in a periodic
// potential the states are psi_k(r) = e^(ikr) u_k(r), a travelling wave times
// a function with the period of the lattice). The body is a crystal, columns
// of ions at one spacing with the bonds between them. Over the shoulders and
// the head goes the state itself, from one side to the other, with both of its
// factors in sight: an envelope that repeats exactly with the ions beneath it,
// and inside it the wave, whose crests travel. Its wavelength is not a
// multiple of the lattice constant, so the phase really does advance from one
// cell to the next.
const TEAL = 0x4fd6ff;
const PALE = 0xe2faff;
const DEEP = 0x04202c;
const HEAD: Pt = { x: 0, y: -20 };

const C: Pt = { x: 0, y: -8 };
const R = 29;
const FROM = Math.PI * 1.06;
const SWEEP = Math.PI * 0.88;
const CELLS = 9;
const WAVES = 2.35;
const CREST = 5;
const onArc = (u: number, r = R): Pt => ({ x: C.x + r * Math.cos(FROM + SWEEP * u), y: C.y + r * Math.sin(FROM + SWEEP * u) });
// |u_k| over the cells, largest on the ions, which sit at half-integers.
const envelope = (u: number) => 0.52 + 0.48 * Math.sin(Math.PI * CELLS * u) ** 2;

// How many columns reach out to either side in each row of the body.
const A = 6.2;
const TOP = -6.5;
const ROWS = [3, 3, 2, 2, 1, 1, 0];

function paintCrystal(ctx: Ctx) {
  const at = (i: number, j: number): Pt => ({ x: i * A, y: TOP + j * A });
  const fade = (j: number) => 1 - (j / ROWS.length) ** 1.6;
  ROWS.forEach((n, j) => {
    for (let i = -n; i <= n; i++) {
      if (i < n) glowLine(ctx, segment(ctx, at(i, j), at(i + 1, j)), 0.42, TEAL, PALE, 0.75 * fade(j));
      if (j + 1 < ROWS.length && Math.abs(i) <= ROWS[j + 1]) glowLine(ctx, segment(ctx, at(i, j), at(i, j + 1)), 0.42, TEAL, PALE, 0.75 * fade(j));
      // Where a column ends, its last bond leads inward to the next one.
      else if (j + 1 < ROWS.length) glowLine(ctx, segment(ctx, at(i, j), at(i - Math.sign(i), j + 1)), 0.42, TEAL, TEAL, 0.6 * fade(j));
    }
  });
  ROWS.forEach((n, j) => {
    for (let i = -n; i <= n; i++) orb(ctx, at(i, j).x, at(i, j).y, 1.75, TEAL, 0.35 + 0.65 * fade(j));
  });
  mind(ctx, TEAL, 0x0d5470, { ...HEAD, rx: 3.9, ry: 5.4 });
}

export function makeBlochAvatar(scene: Phaser.Scene, scale = 1): Phaser.GameObjects.Container {
  const { outer, inner } = floating(scene, 1.2, 3000);
  const back = paintedLayer(scene, 'bloch-back', scale, (ctx) => {
    bloom(ctx, 0, -6, 34, TEAL, 0.26);
    bloom(ctx, HEAD.x, HEAD.y, 15, PALE, 0.4);
    glowLine(ctx, ring(ctx, HEAD.x, HEAD.y, 9.6), 0.4, TEAL, PALE, 0.7);
    // Both edges of the envelope, and the ions under its maxima.
    const edge = (sign: number) => (u: number) => onArc(u, R + sign * CREST * envelope(u));
    ctx.fillStyle = 'rgba(40,150,190,0.22)';
    ctx.beginPath();
    curve(ctx, edge(1), 144)();
    for (let i = 144; i >= 0; i--) {
      const p = edge(-1)(i / 144);
      ctx.lineTo(p.x, p.y);
    }
    ctx.fill();
    for (const s of [-1, 1]) glowLine(ctx, curve(ctx, edge(s), 144), 0.3, TEAL, TEAL, 0.8);
    for (let n = 0; n < CELLS; n++) {
      const p = onArc((n + 0.5) / CELLS);
      orb(ctx, p.x, p.y, 1.5, TEAL);
    }
  }, { body: { edge: DEEP } });
  inner.add(back);
  breathe(scene, back, { alpha: { from: 0.8, to: 1 } }, 1900);
  inner.add(paintedLayer(scene, 'bloch-body', scale, paintCrystal, { body: { edge: DEEP } }));

  // The state, drawn anew as its phase advances.
  const wave = scene.add.graphics();
  inner.add(wave);
  const line = (width: number, color: number, alpha: number, phase: number) => {
    wave.lineStyle(width, color, alpha);
    wave.beginPath();
    for (let i = 0; i <= 120; i++) {
      const u = i / 120;
      const p = onArc(u, R + CREST * envelope(u) * Math.cos(2 * Math.PI * WAVES * u - phase));
      if (i) wave.lineTo(p.x * scale, p.y * scale);
      else wave.moveTo(p.x * scale, p.y * scale);
    }
    wave.strokePath();
  };
  const draw = (phase: number) => {
    wave.clear();
    line(Math.max(1.3, 1.7 * scale), TEAL, 0.45, phase);
    line(Math.max(0.8, 0.75 * scale), 0xffffff, 1, phase);
  };
  draw(0);
  const clock = { phase: 0 };
  const tween = scene.tweens.add({ targets: clock, phase: 2 * Math.PI, duration: 1500, repeat: -1, ease: 'Linear', onUpdate: () => wave.active && draw(clock.phase) });
  wave.once('destroy', () => tween.remove());
  return outer;
}
