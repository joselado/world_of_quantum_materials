import type Phaser from 'phaser';
import { bloom, css, curve, glowLine, orb, type Ctx, type Pt } from './guardians/light';
import { breathe, floating, paintedLayer } from './guardians/figure';
import { seededRandom } from './colors';

// Anderson's avatar -- world 6's guardian (disorder and localization, and the
// doping that puts an impurity into the player's crystal). Nothing in him is
// connected: he is a scatter of splinters, no two alike, that only the eye
// puts together into a head and a pair of shoulders. The light on each is the
// amplitude of a localized state there, random from one to the next and, taken
// together, falling off exponentially from the heart. The broken lines around
// it are its contours, one factor of the amplitude apart. Sparks leave the
// heart and turn back: a wave in there does not spread.
const COPPER = 0xffa35c;
const PALE = 0xfff0e0;
const DEEP = 0x26110a;
const HEART: Pt = { x: 0, y: -4 };
const HEAD: Pt = { x: 0, y: -28 };

// Half the width of the body at a height, and nothing outside it.
const bodyHalf = (y: number) => (y < -17 || y > 33 ? 0 : 20 * Math.min(1, ((y + 17.5) / 4) ** 0.6) * (1 - ((y + 17) / 51) ** 1.25));

function splinter(ctx: Ctx, x: number, y: number, size: number, lean: number, light: number, random: () => number) {
  // A sliver with a ridge down it: one side lit and one not.
  const long = size * (0.9 + 0.8 * random());
  const wide = size * (0.45 + 0.3 * random());
  const ridge = (random() - 0.5) * wide * 0.7;
  const tone = (t: number) => {
    const [a, b] = t < 0.5 ? [[74, 34, 18], [214, 116, 58]] : [[214, 116, 58], [255, 240, 222]];
    const f = Math.min(1, t < 0.5 ? 2 * t : 2 * t - 1);
    return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * f)).join(',')})`;
  };
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean);
  for (const [side, t] of [[-1, 0.25 + 0.75 * light], [1, 0.08 + 0.5 * light]]) {
    ctx.fillStyle = tone(Math.min(1, t));
    ctx.beginPath();
    for (const [px, py] of [[ridge, -long], [side * wide, -long * 0.15], [side * wide * 0.55, long * 0.75], [ridge * 0.5, long]]) ctx.lineTo(px, py);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function paintSplinters(ctx: Ctx) {
  const random = seededRandom(1958);
  const placed: (Pt & { r: number })[] = [];
  // Room for each is found by trying: large ones near the heart, small ones
  // everywhere, never one on another.
  for (let tries = 0; tries < 2600; tries++) {
    const y = -17 + 50 * random();
    const x = (2 * random() - 1) * 24;
    const over = Math.abs(x) - bodyHalf(y);
    // A few stand outside the figure, further apart the further out.
    if (over > 0 && random() > 0.1 * Math.exp(-over / 4)) continue;
    const far = Math.hypot(x - HEART.x, y - HEART.y);
    const r = (0.9 + 2.5 * Math.exp(-far / 17) * (0.45 + 0.9 * random())) * (over > 0 ? 0.65 : 1);
    if (placed.some((p) => Math.hypot(p.x - x, p.y - y) < 0.92 * (p.r + r))) continue;
    placed.push({ x, y, r });
    const light = Math.exp(-far / 19) * (0.55 + 0.75 * random());
    splinter(ctx, x, y, r, (random() - 0.5) * 2.2, light, random);
  }
  // The head, in pieces as well, round its own light.
  bloom(ctx, HEAD.x, HEAD.y, 13, COPPER, 0.5);
  for (let i = 0; i < 9; i++) {
    const a = (i * 2 * Math.PI) / 9 + 0.3 * random();
    splinter(ctx, HEAD.x + 4.3 * Math.cos(a), HEAD.y + 5.7 * Math.sin(a), 2 + 0.6 * random(), a + 1.2 + random(), 0.55 + 0.4 * random(), random);
  }
  ctx.save();
  ctx.translate(HEAD.x, HEAD.y);
  ctx.scale(1, 1.4);
  orb(ctx, 0, 0, 3.5, COPPER);
  ctx.restore();
}

// Where the amplitude has fallen by one factor more, on a random ground: a
// line that wanders, and is broken where a splinter stands in its way.
function paintContours(ctx: Ctx) {
  bloom(ctx, HEART.x, HEART.y, 34, COPPER, 0.3);
  const random = seededRandom(33);
  for (let k = 0; k < 4; k++) {
    const r = 13 + 6.6 * k;
    const waves = Array.from({ length: 7 }, (_, m) => ({ m: m + 2, a: (random() * 0.17) / Math.sqrt(m + 1), p: random() * 2 * Math.PI }));
    const at = (u: number): Pt => {
      const a = 2 * Math.PI * u;
      const rr = r * (1 + waves.reduce((sum, w) => sum + w.a * Math.cos(w.m * a + w.p), 0));
      return { x: HEART.x + rr * Math.cos(a) * 1.02, y: HEART.y + rr * Math.sin(a) };
    };
    const alpha = 0.95 * Math.exp(-0.5 * k);
    for (let u = 0; u < 1; ) {
      const run = 0.03 + 0.1 * random();
      const from = u;
      const to = Math.min(1, u + run);
      glowLine(ctx, curve(ctx, (t) => at(from + (to - from) * t), 16), 0.42, COPPER, PALE, alpha);
      u = to + 0.012 + 0.035 * random();
    }
  }
}

export function makeAndersonAvatar(scene: Phaser.Scene, scale = 1): Phaser.GameObjects.Container {
  const { outer, inner } = floating(scene, 1.2, 2700);
  const contours = paintedLayer(scene, 'anderson-contours', scale, paintContours, { body: { edge: DEEP } });
  inner.add(contours);
  breathe(scene, contours, { alpha: { from: 0.65, to: 1 } }, 2300);
  inner.add(paintedLayer(scene, 'anderson-body', scale, paintSplinters, { body: { edge: DEEP } }));
  const heart = paintedLayer(scene, 'anderson-heart', scale, (ctx) => {
    bloom(ctx, HEART.x, HEART.y, 14, COPPER, 0.85);
    ctx.fillStyle = css(0xffffff, 0.25);
    orb(ctx, HEART.x, HEART.y, 4.2, COPPER);
  });
  inner.add(heart);
  breathe(scene, heart, { alpha: { from: 0.6, to: 1 } }, 1300);
  for (let i = 0; i < 5; i++) {
    const angle = 0.4 + i * 1.27;
    const reach = [19, 14, 22, 16, 20][i] * scale;
    const spark = paintedLayer(scene, 'anderson-spark', scale, (ctx) => orb(ctx, HEART.x, HEART.y, 1.6, COPPER), { spot: { x: 0, y: -5 } });
    inner.add(spark);
    scene.tweens.add({ targets: spark, x: { from: 0, to: reach * Math.cos(angle) }, y: { from: 0, to: reach * Math.sin(angle) }, alpha: { from: 1, to: 0.1 }, duration: 1500 + 240 * i, delay: 310 * i, yoyo: true, repeat: -1, ease: 'Sine.easeOut' });
  }
  return outer;
}
