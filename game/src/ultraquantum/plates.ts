import Phaser from 'phaser';
import { bloom, css, glowLine, orb, ring, type Ctx, type Pt } from '../art/guardians/light';
import { guardianFigure } from '../art/guardians/figure';
import { hashSeed, seededRandom } from '../art/colors';
import { displayScale } from '../art/displayScale';
import { addPaintedTexture } from '../art/paintedTexture';
import { STORY_PLATE_H, STORY_PLATE_W } from '../art/storyPlates/slab';
import { OverworldScene } from '../scenes/OverworldScene';
import { makeAiGuardian } from './aiGuardian';
import { wave } from './labHouse';

// The pictures over the chapters of the edition, in the size and the place of the
// story plates (art/storyPlates). Those are earth on rock. These are drawn by the
// same hand with light, on a clear stone that is lit from behind: blue, violet and
// white, with the colour of a world where the chapter is about one. The player is
// the same lozenge on both.
//
// Each plate is one texture, painted when it is first shown. A page about a
// guardian has the living figure in front of it.

const W = STORY_PLATE_W;
const H = STORY_PLATE_H;
const FLOOR = 76;
const DEEP = 0x100a36;
const BLUE = 0x5a8cff;
const VIOLET = 0xa66bff;
const PALE = 0xe9e4ff;
const WHITE = 0xffffff;
const GOLD = 0xffd98a;

// The colour each world has in the light.
const OWN = [PALE, 0xb6e58a, 0xffb986, 0x86ead8, 0x98a2ff, 0x9fe6ff, 0x86f7b4, 0xffe3a0, 0xcdf0d2, 0xff9d78, 0xcdb4ff];

type Rnd = () => number;
interface Hand {
  ctx: Ctx;
  rnd: Rnd;
  // A stroke through points, pulled by hand.
  stroke: (points: Pt[], width: number, color: number, alpha?: number, closed?: boolean) => void;
  line: (x1: number, y1: number, x2: number, y2: number, width: number, color: number, alpha?: number) => void;
  // A curve given by its height at each x.
  over: (from: number, to: number, y: (x: number) => number, width: number, color: number, alpha?: number) => void;
}

function hand(ctx: Ctx, rnd: Rnd): Hand {
  const shaky = (p: Pt, by: number) => ({ x: p.x + (rnd() - 0.5) * by, y: p.y + (rnd() - 0.5) * by });
  const stroke: Hand['stroke'] = (points, width, color, alpha = 1, closed = false) => {
    const drawn = points.map((p) => shaky(p, 0.9));
    glowLine(ctx, () => {
      drawn.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      if (closed) ctx.closePath();
    }, width, color, mix(color, WHITE, 0.72), alpha);
  };
  return {
    ctx,
    rnd,
    stroke,
    line: (x1, y1, x2, y2, width, color, alpha) => {
      const steps = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / 9));
      stroke(Array.from({ length: steps + 1 }, (_, i) => ({ x: x1 + ((x2 - x1) * i) / steps, y: y1 + ((y2 - y1) * i) / steps })), width, color, alpha);
    },
    over: (from, to, y, width, color, alpha) => {
      const steps = Math.max(2, Math.round((to - from) / 5));
      stroke(Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps).map((x) => ({ x, y: y(x) })), width, color, alpha);
    },
  };
}

function mix(a: number, b: number, t: number): number {
  const part = (shift: number) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t) << shift;
  return part(16) | part(8) | part(0);
}

// A closed shape of light: thin inside, bright at its edge.
function pane({ ctx, stroke }: Hand, points: Pt[], color: number, alpha = 1) {
  const tops = Math.min(...points.map((p) => p.y));
  const ends = Math.max(...points.map((p) => p.y));
  const g = ctx.createLinearGradient(0, tops, 0, ends);
  g.addColorStop(0, css(mix(color, WHITE, 0.45), 0.6 * alpha));
  g.addColorStop(1, css(color, 0.16 * alpha));
  ctx.fillStyle = g;
  ctx.beginPath();
  points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.fill();
  stroke(points, 0.8, color, 0.85 * alpha, true);
}

// The crystal that walks these worlds, the lozenge of the story plates.
function walker(h: Hand, x: number, y: number, size: number, color = PALE, alpha = 1) {
  bloom(h.ctx, x, y, size * 3, color, 0.5 * alpha);
  const [top, right, bottom, left] = [{ x, y: y - size }, { x: x + 0.72 * size, y }, { x, y: y + size }, { x: x - 0.72 * size, y }];
  pane(h, [top, right, bottom, left], color, alpha);
  h.stroke([left, right], 0.6, color, 0.7 * alpha);
  h.stroke([top, { x, y }], 0.6, color, 0.7 * alpha);
}

// A golem, crystals that stand in the shape of somebody. `s` is its height.
function golem(h: Hand, x: number, base: number, s: number, color: number) {
  bloom(h.ctx, x, base - s * 0.55, s * 1.1, color, 0.42);
  const kite = (cx: number, top: number, w: number, tall: number, lean = 0) => [
    { x: x + s * cx + lean * s, y: base - s * top },
    { x: x + s * (cx + w), y: base - s * (top - tall * 0.36) },
    { x: x + s * cx - lean * s, y: base - s * (top - tall) },
    { x: x + s * (cx - w), y: base - s * (top - tall * 0.42) },
  ];
  for (const side of [-1, 1]) {
    pane(h, kite(side * 0.13, 0.42, 0.085, 0.42), color, 0.9);
    pane(h, kite(side * 0.33, 0.72, 0.08, 0.46, -side * 0.02), color, 0.9);
    pane(h, kite(side * 0.25, 0.86, 0.12, 0.2), color);
  }
  pane(h, [[-0.18, 0.78], [0, 0.86], [0.18, 0.78], [0.13, 0.5], [0, 0.38], [-0.13, 0.5]].map(([a, b]) => ({ x: x + s * a, y: base - s * b })), color);
  pane(h, kite(0, 1.04, 0.085, 0.19), mix(color, WHITE, 0.35));
  orb(h.ctx, x, base - s * 0.64, s * 0.05, color);
}

// Light that hangs in the sky in folds.
function curtain({ ctx, rnd }: Hand, from: number, to: number, y: number, color: number, alpha: number) {
  const [a, b, c] = [rnd() * 7, 18 + rnd() * 14, 5 + rnd() * 5];
  for (let x = from; x < to; x += 1.5) {
    const edge = Math.min(1, (x - from) / 40, (to - x) / 40);
    const foot = y + c * Math.sin(a + x / b) + 0.5 * c * Math.sin(2 * a + x / (b * 0.43));
    const tall = 26 + 12 * Math.sin(a + x / 9) * Math.sin(x / 23);
    const g = ctx.createLinearGradient(0, foot - tall, 0, foot);
    g.addColorStop(0, css(color, 0));
    g.addColorStop(0.75, css(color, alpha * edge));
    g.addColorStop(1, css(mix(color, WHITE, 0.4), 0));
    ctx.fillStyle = g;
    ctx.fillRect(x, foot - tall, 1.6, tall);
  }
}

// The stone and the light behind it: `at` is where the light is strongest.
function ground(h: Hand, { at = W / 2, tint = BLUE, second = VIOLET, floor = true }: { at?: number; tint?: number; second?: number; floor?: boolean }) {
  const { ctx } = h;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  const sky = mix(DEEP, 0x4a3cc0, 0.75);
  const lit = mix(0x8088f4, tint, 0.35);
  const stops: [number, number][] = floor
    ? [[0, mix(DEEP, 0x2b1f78, 0.6)], [0.42, sky], [FLOOR / H, lit], [FLOOR / H + 0.01, mix(DEEP, tint, 0.34)], [1, mix(DEEP, tint, 0.08)]]
    : [[0, mix(DEEP, 0x2b1f78, 0.6)], [0.3, sky], [0.52, mix(sky, lit, 0.6)], [0.74, sky], [1, mix(DEEP, 0x2b1f78, 0.6)]];
  for (const [t, c] of stops) g.addColorStop(t, css(c));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  curtain(h, 10, W - 10, 44, second, 0.2);
  curtain(h, 40, W - 60, 56, tint, 0.17);
  ctx.save();
  ctx.translate(at, floor ? FLOOR : H / 2);
  ctx.scale(2.6, 1);
  bloom(ctx, 0, 0, 62, mix(tint, WHITE, 0.6), 0.7);
  ctx.restore();
  if (!floor) return;
  h.over(4, W - 4, () => FLOOR, 0.5, mix(tint, WHITE, 0.4), 0.5);
  // The light lies on the ground in long low lines.
  for (let i = 0; i < 16; i++) {
    const y = FLOOR + 3 + 24 * h.rnd() ** 1.4;
    const half = (6 + 26 * h.rnd()) * (1 + (y - FLOOR) / 20);
    const x = at + (h.rnd() - 0.5) * W * 0.9;
    ctx.fillStyle = css(mix(tint, WHITE, 0.5), 0.1);
    ctx.beginPath();
    ctx.ellipse(x, y, half, 0.7, 0, 0, 2 * Math.PI);
    ctx.fill();
  }
}

// What each world is made of, between two edges.
const PLACES: Record<number, (h: Hand, from: number, to: number) => void> = {
  // Wheat that leans all in one way, and every stalk is a spin.
  1: (h, from, to) => {
    for (let x = from; x < to; x += 9) {
      const foot = FLOOR + 2 + 12 * h.rnd();
      const [tall, lean] = [22 + 8 * h.rnd(), 5];
      h.stroke([{ x, y: foot }, { x: x + lean * 0.35, y: foot - tall * 0.6 }, { x: x + lean, y: foot - tall }], 0.7, OWN[1], 0.85);
      for (const side of [-1, 1]) h.line(x + lean, foot - tall, x + lean - 1 + side * 3, foot - tall + 5, 0.6, GOLD, 0.9);
    }
  },
  // Palms, each one exactly on its site.
  2: (h, from, to) => {
    for (const [row, s] of [[FLOOR + 1, 17], [FLOOR + 13, 25]] as const)
      for (let x = from + (row > FLOOR + 5 ? 0 : 17); x < to; x += 34) {
        h.stroke([{ x, y: row }, { x: x + 1, y: row - s * 0.5 }, { x, y: row - s }], 0.8, OWN[2], 0.9);
        for (const a of [-2.75, -2.2, -1.57, -0.95, -0.4]) h.stroke([{ x, y: row - s }, { x: x + s * 0.26 * Math.cos(a), y: row - s + s * 0.3 * Math.sin(a) }, { x: x + s * 0.46 * Math.cos(a), y: row - s + s * 0.12 * Math.sin(a) + 2 }], 0.6, 0x9ff0b0, 0.9);
      }
  },
  // Floes of two kinds, and the bright line where they meet.
  3: (h, from, to) => {
    const seam = (from + to) / 2;
    for (let i = 0; i < (to - from) / 13; i++) {
      const x = from + 12 + (to - from - 24) * h.rnd();
      const y = FLOOR + 4 + 20 * h.rnd();
      const w = 8 + 12 * h.rnd();
      pane(h, [0, 1, 2, 3, 4, 5].map((k) => ({ x: x + w * Math.cos(k + h.rnd() * 0.5), y: y + 2.6 * Math.sin(k + h.rnd() * 0.5) })), x < seam ? OWN[3] : VIOLET, 0.55);
    }
    h.stroke(Array.from({ length: 7 }, (_, i) => ({ x: seam + 5 * Math.sin(i * 1.7), y: FLOOR - 1 + i * 4.4 })), 1.4, WHITE);
    bloom(h.ctx, seam, FLOOR + 6, 26, OWN[3], 0.5);
  },
  // Closed orbits, over steps that are all of the same height.
  4: (h, from, to) => {
    for (let k = 0; k < 4; k++) h.over(from + 16 * k, to - 4, () => FLOOR - 9 * k, 0.8, k % 2 ? OWN[4] : BLUE, 0.7);
    const last = Math.round((to - from) / 40) - 1;
    for (let i = 0; i <= last; i++) {
      const x = from + 16 + ((to - from - 32) * i) / last;
      glowLine(h.ctx, ring(h.ctx, x, FLOOR + 13, 11, 4.4), 0.7, OWN[4], PALE, 0.9);
      orb(h.ctx, x + 11 * Math.cos(i), FLOOR + 13 + 4.4 * Math.sin(i), 1.5, OWN[4]);
    }
  },
  // Swells that come in all in one phase.
  5: (h, from, to) => {
    for (let k = 0; k < 5; k++) h.over(from, to, (x) => FLOOR - 4 + 6.5 * k - (2.4 + k * 0.6) * Math.cos((x - from) / 9), 0.8 + 0.1 * k, k % 2 ? OWN[5] : BLUE, 0.9 - 0.1 * k);
  },
  // Spins that lean one after the other, so that a wave runs through them.
  6: (h, from, to) => {
    curtain(h, from - 20, to + 20, 40, OWN[6], 0.5);
    for (let x = from + 6; x < to; x += 13) {
      const lean = 6 * Math.sin((x - from) / 18);
      h.line(x - lean, FLOOR + 14, x + lean, FLOOR - 6, 0.9, OWN[6]);
      orb(h.ctx, x + lean, FLOOR - 6, 1.6, OWN[6]);
    }
  },
  // Walls that stand apart and are one stone above.
  7: (h, from, to) => {
    const wide = (to - from) / 3;
    for (let i = 0; i < 3; i++) {
      const x = from + wide * i + wide / 2;
      for (const [r, color, a] of [[0.44, OWN[7], 0.95], [0.34, VIOLET, 0.6], [0.25, OWN[7], 0.4]] as const)
        h.stroke(Array.from({ length: 13 }, (_, k) => ({ x: x - wide * r * Math.cos((k * Math.PI) / 12), y: FLOOR + 6 - Math.sin((k * Math.PI) / 12) * wide * r * 1.25 })), 1, color, a);
    }
  },
  // A lake with the two rings of one drop.
  8: (h, from, to) => {
    const [a, b] = [from + (to - from) * 0.3, from + (to - from) * 0.72];
    for (const x of [a, b]) {
      for (let k = 1; k < 5; k++) glowLine(h.ctx, ring(h.ctx, x, FLOOR + 12, 9 * k, 2.7 * k), 0.7, k % 2 ? OWN[8] : BLUE, PALE, 1 - 0.19 * k);
      orb(h.ctx, x, FLOOR + 12, 2.4, OWN[8]);
    }
    h.stroke(Array.from({ length: 13 }, (_, k) => ({ x: a + ((b - a) * k) / 12, y: FLOOR + 10 - 30 * Math.sin((k * Math.PI) / 12) })), 0.6, PALE, 0.55);
  },
  // Crystals of every kind out of one glowing ground.
  9: (h, from, to) => {
    for (let i = 0; i < 4; i++) h.over(from, to, (x) => FLOOR + 7 + 5 * i + 2 * Math.sin(x / 13 + 2 * i), 1.1, OWN[9], 0.55);
    const last = Math.round((to - from) / 23);
    for (let i = 0; i <= last; i++) {
      const x = from + 8 + ((to - from - 16) * i) / last;
      const [s, foot] = [8 + 10 * h.rnd(), FLOOR + 3 + 10 * h.rnd()];
      const lean = (h.rnd() - 0.5) * 9;
      pane(h, [{ x: x - s * 0.24, y: foot }, { x: x - s * 0.24 + lean * 0.8, y: foot - s * 1.2 }, { x: x + lean, y: foot - s * 1.7 }, { x: x + s * 0.24 + lean * 0.8, y: foot - s * 1.1 }, { x: x + s * 0.24, y: foot }], OWN[1 + (i * 4) % 10]);
    }
  },
  // The net that mirrors all of it.
  10: (h, from, to) => {
    const points = Array.from({ length: Math.round((to - from) / 12) }, (_, i) => ({ x: from + 6 + 12 * i, y: 34 + 48 * h.rnd() }));
    points.forEach((p, i) => points.forEach((q, j) => j > i && Math.hypot(p.x - q.x, p.y - q.y) < 34 && h.line(p.x, p.y, q.x, q.y, 0.45, i % 2 ? BLUE : VIOLET, 0.75)));
    points.forEach((p, i) => orb(h.ctx, p.x, p.y, 1.9, i % 3 ? OWN[10] : PALE));
  },
};

// The small thing that the guardians give: a ring of light that fills.
function gift(h: Hand, x: number, y: number, r: number, full: number) {
  bloom(h.ctx, x, y, r * 2.6, VIOLET, 0.8);
  glowLine(h.ctx, ring(h.ctx, x, y, r), 0.8, VIOLET, PALE, 0.55);
  glowLine(h.ctx, ring(h.ctx, x, y, r, r, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * full), 1.7, BLUE, WHITE);
}

// The road into the distance, and what it leads to.
function road(h: Hand, x: number, color = PALE) {
  for (const side of [-1, 1]) h.stroke(Array.from({ length: 9 }, (_, i) => ({ x: x + side * (1 + 2.6 * (i / 8) ** 1.6 * 11), y: FLOOR + (i / 8) * (H - FLOOR) })), 0.8, color, 0.8);
  bloom(h.ctx, x, FLOOR, 20, WHITE, 0.8);
}

// The frame of a door with the light of the other side in it.
function door(h: Hand, x: number, foot: number, s: number, color: number) {
  bloom(h.ctx, x, foot - s * 0.6, s * 1.5, color, 0.75);
  const arch = [{ x: x - s * 0.34, y: foot }, ...Array.from({ length: 11 }, (_, k) => ({ x: x - s * 0.34 * Math.cos((k * Math.PI) / 10), y: foot - s * 0.72 - s * 0.32 * Math.sin((k * Math.PI) / 10) })), { x: x + s * 0.34, y: foot }];
  pane(h, arch, color);
}

// The magnet in the middle of the Lab, rings around a chamber.
function magnet(h: Hand, x: number, y: number, r: number, open: number) {
  bloom(h.ctx, x, y, r * (1.2 + open), WHITE, 0.35 + 0.6 * open);
  for (const [k, c] of [[1, BLUE], [0.82, VIOLET], [0.6, PALE]] as const) glowLine(h.ctx, ring(h.ctx, x, y, r * k), 1.1, c, PALE, 0.95);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    h.line(x + r * 0.84 * Math.cos(a), y + r * 0.84 * Math.sin(a), x + r * 0.98 * Math.cos(a), y + r * 0.98 * Math.sin(a), 0.6, BLUE, 0.8);
  }
}

// Rays that carry light between two places.
function rays(h: Hand, from: Pt, to: Pt[], color: number, alpha = 0.5) {
  for (const p of to) {
    const g = h.ctx.createLinearGradient(from.x, from.y, p.x, p.y);
    g.addColorStop(0, css(WHITE, alpha));
    g.addColorStop(1, css(color, alpha * 0.5));
    h.ctx.strokeStyle = g;
    h.ctx.lineWidth = 0.9;
    h.ctx.beginPath();
    h.ctx.moveTo(from.x, from.y);
    h.ctx.quadraticCurveTo((from.x + p.x) / 2, Math.min(from.y, p.y) - 12, p.x, p.y);
    h.ctx.stroke();
  }
}

// The page of a notebook, lying or standing in its own light.
function sheet(h: Hand, x: number, y: number, w: number, tall: number, lines: number[], ink: number) {
  bloom(h.ctx, x, y, w, PALE, 0.5);
  const corners = [{ x: x - w / 2, y: y - tall / 2 }, { x: x + w / 2, y: y - tall / 2 }, { x: x + w / 2 + 2, y: y + tall / 2 }, { x: x - w / 2 - 2, y: y + tall / 2 }];
  h.ctx.fillStyle = css(0xf4f0ff, 0.93);
  h.ctx.beginPath();
  corners.forEach((p, i) => (i ? h.ctx.lineTo(p.x, p.y) : h.ctx.moveTo(p.x, p.y)));
  h.ctx.closePath();
  h.ctx.fill();
  h.stroke(corners, 0.7, BLUE, 0.8, true);
  // Words by hand, as a hand far away sees them.
  lines.forEach((share, i) => {
    const at = y - tall / 2 + 9 + i * 7.5;
    h.ctx.strokeStyle = css(ink, 0.85);
    h.ctx.lineWidth = 0.9;
    h.ctx.beginPath();
    for (let dx = 0; dx < (w - 14) * share; dx += 1.4) {
      const gap = Math.sin(dx * 0.31 + i * 2) > 0.86;
      const p = { x: x - w / 2 + 7 + dx, y: at + (gap ? 0 : 1.5 * Math.sin(dx * 1.9 + i) * (0.5 + h.rnd() * 0.6)) };
      if (dx && !gap) h.ctx.lineTo(p.x, p.y);
      else h.ctx.moveTo(p.x, p.y);
    }
    h.ctx.stroke();
  });
}

const tenAround = (x: number, y: number, rx: number, ry: number, from = Math.PI, to = 2 * Math.PI) => Array.from({ length: 10 }, (_, i) => ({ x: x + rx * Math.cos(from + ((to - from) * (i + 0.5)) / 10), y: y + ry * Math.sin(from + ((to - from) * (i + 0.5)) / 10) }));

const golemPlate = (world: number) => (h: Hand) => {
  ground(h, { at: 300, tint: mix(OWN[world], BLUE, 0.35), second: VIOLET });
  PLACES[world](h, 14, 428);
  // The two of them stand in the same way.
  golem(h, 302, FLOOR + 16, 78, OWN[world]);
  walker(h, 246, FLOOR + 6, 9);
};

// Two layers with a small twist between them, whose own pattern is larger than
// both.
function layers(h: Hand, x: number, y: number, r: number, count: number, turn: number, colors: number[]) {
  for (let l = 0; l < count; l++) {
    const cy = y + (l - (count - 1) / 2) * (count > 3 ? 6 : 8);
    const color = colors[l % colors.length];
    const a = l * turn;
    const at = (u: number, v: number): Pt => ({ x: x + r * (u * Math.cos(a) - v * Math.sin(a)), y: cy + r * 0.26 * (u * Math.sin(a) + v * Math.cos(a)) });
    pane(h, [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)], color, 0.5);
    for (let k = -3; k <= 3; k++) {
      const [p, q, s, t] = [at(k / 3.5, -1), at(k / 3.5, 1), at(-1, k / 3.5), at(1, k / 3.5)];
      h.line(p.x, p.y, q.x, q.y, 0.35, color, 0.65);
      h.line(s.x, s.y, t.x, t.y, 0.35, color, 0.65);
    }
  }
}

// The spiral whose every turn is the golden mean wider than the last.
function goldenTurn(h: Hand, x: number, y: number, r: number, color: number) {
  const golden = (1 + Math.sqrt(5)) / 2;
  h.stroke(Array.from({ length: 70 }, (_, i) => {
    const a = i * 0.2;
    const s = r * golden ** ((a - 13.8) / (Math.PI / 1.4));
    return { x: x + s * Math.cos(a), y: y + s * Math.sin(a) };
  }), 0.9, color, 0.9);
}

const recipePlate = (draw: (h: Hand) => void) => (h: Hand) => {
  ground(h, { at: W / 2, tint: 0x6a7cff, floor: false });
  for (let k = 1; k < 6; k++) glowLine(h.ctx, ring(h.ctx, W / 2, 54, 26 + 21 * k, 15 + 9 * k), 0.6, k % 2 ? VIOLET : BLUE, PALE, 0.75 - 0.12 * k);
  draw(h);
};

const PAINTERS: Record<string, (h: Hand) => void> = {
  // Ten lights around you, the thing that they give, and the first of the worlds
  // behind them, brighter here.
  'uq-gift': (h) => {
    ground(h, { at: 220 });
    PLACES[1](h, 372, 432);
    bloom(h.ctx, 402, FLOOR - 4, 44, OWN[1], 0.5);
    const ten = tenAround(190, FLOOR + 2, 158, 58);
    rays(h, { x: 190, y: 62 }, ten, BLUE, 0.4);
    ten.forEach((p, i) => orb(h.ctx, p.x, p.y, 4, OWN[i + 1]));
    walker(h, 190, FLOOR + 2, 14);
    gift(h, 190, 38, 9, 0.35);
  },
  // Every world gives a little of its light, and all stay as bright.
  'uq-end1': (h) => {
    ground(h, { at: 330 });
    const ten = Array.from({ length: 10 }, (_, i) => ({ x: 26 + 30 * i, y: FLOOR - 14 - 7 * Math.sin(i) }));
    const you = { x: 372, y: 52 };
    rays(h, you, ten, VIOLET, 0.75);
    ten.forEach((p, i) => {
      bloom(h.ctx, p.x, p.y, 20, OWN[i + 1], 0.65);
      walker(h, p.x, p.y, 7, OWN[i + 1]);
    });
    gift(h, you.x, you.y, 25, 1);
    walker(h, you.x, you.y, 15);
  },
  // Ten waves that become one.
  'uq-end2': (h) => {
    ground(h, { at: 400, floor: false });
    for (let i = 0; i < 10; i++)
      h.over(12, 428, (x) => {
        const u = Math.min(1, x / 330);
        const own = (i - 4.5) * 8.6 * (1 - u) ** 1.2 + (1 - u) * 5 * Math.sin(x / (8 + 1.7 * i) + i);
        return 53 + own + u * 15 * Math.sin((x - 60) / 17);
      }, 0.85, OWN[i + 1], 0.8);
    orb(h.ctx, 424, 53 + 15 * Math.sin(364 / 17), 6, PALE);
    walker(h, 372, 25, 9);
  },
  // The house from the front, open like a fan, with the ring in its door and the light of
  // two waves in its rows. The frost runs out of it, and the ten stand in pairs along it,
  // each one smaller.
  'uq-lab': (h) => {
    const at = W / 2;
    ground(h, { at, tint: 0x6aa0ff });
    const dip = (x: number) => ((x - at) / 118) ** 2;
    const row = (t: number) => (x: number) => 24 + 30 * t - (18 - 8 * t) * dip(x);
    bloom(h.ctx, at, 40, 90, PALE, 0.4);
    const rows = 5;
    for (let k = 0; k <= rows; k++) h.over(at - 112, at + 112, row(k / rows), k ? 0.4 : 1, k ? VIOLET : BLUE, k ? 0.7 : 0.95);
    for (let k = 0; k < rows; k++) {
      for (let x = at - 108; x <= at + 108; x += 4) {
        const y = row((k + 0.5) / rows)(x);
        const strong = wave((x - at) / 7.4, (FLOOR - 17 - y) / 7.4)[1];
        if (strong > 0.25) bloom(h.ctx, x, y, 5, mix(VIOLET, WHITE, strong), 0.75 * strong);
      }
    }
    for (const side of [-1, 1]) {
      const x = (d: number) => at + side * d;
      const sweep = Array.from({ length: 13 }, (_, i) => i / 12).map((t) => ({ x: x(124 * (1 - t) ** 2 + 2 * 74 * t * (1 - t) + 30 * t * t), y: 5 * (1 - t) ** 2 + 2 * 62 * t * (1 - t) + FLOOR * t * t }));
      pane(h, [...sweep, { x: x(106), y: FLOOR }], BLUE, 0.8);
      for (const [y, a] of [[44, 0.9], [51, 0.6], [60, 0.6]]) h.line(x(114), y, x(206), y, 0.5, y === 44 ? BLUE : VIOLET, a);
      h.stroke([{ x: x(19), y: FLOOR }, { x: x(19), y: 44 }, { x: x(-19), y: 44 }], 0.7, PALE, 0.9);
    }
    magnet(h, at, FLOOR - 15, 14, 0.12);
    h.line(at, H - 2, at, FLOOR, 1, WHITE, 0.95);
    for (let i = 4; i >= 0; i--) {
      const t = (4.4 - i) / 4.4;
      const [foot, out, size] = [FLOOR + 1 + (H - FLOOR - 3) * t ** 1.5, 24 + 150 * t ** 1.4, 0.34 + 0.6 * t];
      for (const side of [-1, 1]) {
        const [x, color] = [at + side * out, OWN[2 * i + (side < 0 ? 1 : 2)]];
        bloom(h.ctx, x, foot - 14 * size, 18 * size, color, 0.55);
        h.line(x, foot, x, foot - 18 * size, 1.2 * size, color, 0.9);
        glowLine(h.ctx, ring(h.ctx, x, foot - 22 * size, 3.6 * size), 0.8 * size, color, PALE);
      }
    }
  },
  // The chamber opens, and what waited in it is small.
  'uq-chamber': (h) => {
    ground(h, { at: 220, tint: 0x8fa8ff, floor: false });
    rays(h, { x: 220, y: 52 }, tenAround(220, 52, 210, 60, 0, 2 * Math.PI), PALE, 0.5);
    for (const side of [-1, 1]) for (const r of [46, 38, 29]) glowLine(h.ctx, ring(h.ctx, 220 + side * 26, 52, r * 0.62, r, side > 0 ? -1.35 : Math.PI - 1.35, side > 0 ? 1.35 : Math.PI + 1.35), 1.2, r === 38 ? VIOLET : BLUE, PALE);
    bloom(h.ctx, 220, 52, 44, WHITE, 0.95);
    walker(h, 220, 52, 14, WHITE);
  },
  // The gift goes back and forth between two.
  'uq-before': (h) => {
    ground(h, { at: 220, second: 0xd08cff });
    rays(h, { x: 130, y: 58 }, [{ x: 220, y: 40 }], BLUE);
    rays(h, { x: 310, y: 58 }, [{ x: 220, y: 40 }], VIOLET);
    walker(h, 124, FLOOR - 10, 17, 0xbcd0ff);
    walker(h, 316, FLOOR - 10, 17, 0xe2c8ff);
    gift(h, 220, 42, 19, 1);
    tenAround(220, FLOOR + 13, 196, 9, 0.16, 0.16 + 2 * Math.PI).forEach((p, i) => orb(h.ctx, p.x, p.y, 2.6, OWN[i + 1]));
  },
  // A mind that is all network, with a crystal in each of its nodes.
  'uq-stage2': (h) => {
    ground(h, { at: 250, tint: 0x7f7bff, floor: false });
    const nodes = Array.from({ length: 34 }, (_, i) => {
      const a = i * 2.39996;
      const r = Math.sqrt((i + 0.6) / 34);
      return { x: 250 + 164 * r * Math.cos(a), y: 50 + 42 * r * Math.sin(a) };
    });
    bloom(h.ctx, 250, 50, 120, VIOLET, 0.55);
    nodes.forEach((p, i) => {
      for (const q of nodes.slice(i + 1)) if (Math.hypot(p.x - q.x, 2 * (p.y - q.y)) < 62) h.stroke([p, q], 0.55, i < 9 ? 0xff9fd8 : i < 20 ? VIOLET : BLUE, 0.6);
    });
    nodes.forEach((p, i) => walker(h, p.x, p.y, 3.4 + 1.5 * (i % 3), OWN[1 + (i % 10)]));
    orb(h.ctx, 250, 50, 9, PALE);
    walker(h, 48, FLOOR, 10);
  },
  // A crystal as large as a world, with the worlds in it.
  'uq-stage3': (h) => {
    ground(h, { at: 220, tint: 0x9a90ff, floor: false });
    const shape = [{ x: 220, y: -20 }, { x: 414, y: 52 }, { x: 220, y: 124 }, { x: 26, y: 52 }];
    bloom(h.ctx, 220, 52, 170, PALE, 0.4);
    pane(h, shape, 0xb9b0ff, 0.6);
    h.ctx.save();
    h.ctx.beginPath();
    shape.forEach((p, i) => (i ? h.ctx.lineTo(p.x, p.y) : h.ctx.moveTo(p.x, p.y)));
    h.ctx.clip();
    PLACES[1](h, 88, 160);
    PLACES[5](h, 262, 392);
    h.ctx.translate(0, -34);
    PLACES[3](h, 236, 306);
    PLACES[6](h, 136, 204);
    h.ctx.restore();
    h.stroke(Array.from({ length: 27 }, (_, i) => ({ x: 40 + i * 13.9, y: 58 + 5 * Math.sin(i * 0.7) })), 1.5, WHITE);
    walker(h, 220, 88, 8);
  },
  // One orbit for each of the ten, and every orbit closes.
  'uq-orbits': (h) => {
    ground(h, { at: 220, floor: false });
    for (let i = 0; i < 10; i++) {
      const [rx, ry, a] = [48 + 16 * i, 15 + 3 * i, 2.4 * i];
      glowLine(h.ctx, ring(h.ctx, 220, 52, rx, ry), 0.6, OWN[i + 1], PALE, 0.65);
      orb(h.ctx, 220 + rx * Math.cos(a), 52 + ry * Math.sin(a), 3.4, OWN[i + 1]);
    }
    walker(h, 220, 52, 17, WHITE);
  },
  // Two lights and no border between them.
  'uq-answer': (h) => {
    ground(h, { at: 220, second: 0xe0a8ff, floor: false });
    for (let k = 1; k < 8; k++) glowLine(h.ctx, ring(h.ctx, 220, 52, 26 * k, 12 * k), 0.6, k % 2 ? BLUE : VIOLET, PALE, 0.95 - 0.11 * k);
    bloom(h.ctx, 220, 52, 74, WHITE, 0.8);
    walker(h, 205, 52, 29, 0xa9c4ff);
    walker(h, 235, 52, 29, 0xe0bcff);
    tenAround(220, 52, 196, 40, 0, 2 * Math.PI).forEach((p, i) => orb(h.ctx, p.x, p.y, 3, OWN[i + 1]));
  },
  // The wheat in the morning, and two who go on.
  'uq-field': (h) => {
    ground(h, { at: 220, tint: 0xffd9a0, second: 0x9fb4ff });
    h.ctx.fillStyle = css(0xfff4d8, 0.95);
    h.ctx.beginPath();
    h.ctx.arc(220, FLOOR, 19, Math.PI, 0);
    h.ctx.fill();
    bloom(h.ctx, 220, FLOOR - 6, 70, 0xffe6b0, 0.75);
    PLACES[1](h, 12, 176);
    PLACES[1](h, 262, 428);
    road(h, 220, GOLD);
    walker(h, 207, FLOOR + 11, 9);
    walker(h, 233, FLOOR + 11, 9, 0xc9d8ff);
  },
  // Your own page, and the one behind it.
  'uq-own': (h) => {
    ground(h, { at: 220, tint: 0xb0b8ff, floor: false });
    sheet(h, 238, 50, 128, 84, [], 0x3a2f9a);
    sheet(h, 214, 54, 128, 84, [0.92, 0.35], 0x2f3aa8);
    h.line(290, 88, 322, 62, 2, GOLD);
    orb(h.ctx, 289, 89, 2, WHITE);
  },
  // Her notebook at a gate, and the thin line of frost.
  'uq-notes': (h) => {
    ground(h, { at: 330, tint: 0x9fc8ff });
    door(h, 348, FLOOR + 10, 58, 0xaebcff);
    sheet(h, 176, 56, 112, 62, [0.8, 0.5, 0.95, 0.7, 0.3], 0x4a3aa8);
    h.over(200, 340, (x) => FLOOR + 21 - (x - 200) * 0.08 + Math.sin(x / 7), 0.9, WHITE, 0.95);
    walker(h, 78, FLOOR + 6, 9, 0xcfe0ff, 0.8);
  },
  'uq-passing': (h) => ground(h, { at: 220, tint: 0x8aa0ff }),
  'uq-recipe-1': recipePlate((h) => {
    layers(h, 220, 56, 66, 2, 0.16, [0x7fb0ff, 0xd08cff]);
    goldenTurn(h, 220, 52, 46, GOLD);
  }),
  'uq-recipe-4': recipePlate((h) => {
    layers(h, 220, 56, 62, 5, 0, [0x9fe6ff, 0x98a2ff, 0xb48cff, 0x98a2ff, 0x9fe6ff]);
    goldenTurn(h, 220, 50, 46, GOLD);
  }),
  'uq-recipe-7': recipePlate((h) => {
    layers(h, 220, 54, 78, 3, 0.11, [0x86f7b4, 0xffe3a0, 0xff9dc8]);
    goldenTurn(h, 220, 52, 50, GOLD);
  }),
  ...Object.fromEntries(Object.keys(PLACES).map((world) => [`uq-golem-${world}`, golemPlate(Number(world))])),
};

// A plate with guardians has their worlds on both sides, and rings where they
// stand.
const guardianGround = (worlds: number[]) => (h: Hand) => {
  const [first] = worlds;
  ground(h, { at: 220, tint: worlds.length > 1 ? 0x8aa0ff : mix(OWN[first], BLUE, 0.45) });
  if (worlds.length === 1) {
    PLACES[first](h, 16, 142);
    PLACES[first](h, 298, 424);
  }
  spots(worlds.length).forEach((x, i) => {
    h.ctx.save();
    bloom(h.ctx, x, 50, 62, OWN[worlds[i]], 0.42);
    for (const k of [1, 1.6, 2.3]) glowLine(h.ctx, ring(h.ctx, x, H - 13, 17 * k, 4.4 * k), 0.6, OWN[worlds[i]], PALE, 0.9 / k);
    h.ctx.restore();
  });
};
const spots = (count: number) => Array.from({ length: count }, (_, i) => W / 2 + (i - (count - 1) / 2) * 116);

// The guardians that stand in a plate, by its id: the real ones on what they
// learned and said, the networks on what they told in the last Lab.
function guardiansOf(id: string): { worlds: number[]; ai: boolean } | null {
  if (id === 'uq-passing') return { worlds: [7, 3, 1], ai: false };
  const found = /^uq-(learned|origin)-(\d+)$/.exec(id);
  return found && { worlds: [Number(found[2])], ai: found[1] === 'origin' };
}

const FIGURE_SCALE = 1.12;
const EDGE = 7;

export const hasPlate = (id: string) => id in PAINTERS || !!guardiansOf(id);

export function makePlate(scene: Phaser.Scene, id: string): Phaser.GameObjects.Container | undefined {
  const guardians = guardiansOf(id);
  const paint = guardians ? guardianGround(guardians.worlds) : PAINTERS[id];
  if (!paint) return undefined;
  const ratio = Math.min(3, Math.max(1, Math.ceil(displayScale() - 1e-6)));
  const key = `story-plate-${id}-${ratio}`;
  if (!scene.textures.exists(key))
    addPaintedTexture(scene.textures, key, W * ratio, H * ratio, (ctx) => {
      ctx.scale(ratio, ratio);
      const rnd = seededRandom(hashSeed(key.slice(0, -2)));
      ctx.beginPath();
      ctx.roundRect(1, 1, W - 2, H - 2, EDGE);
      ctx.save();
      ctx.clip();
      paint(hand(ctx, rnd));
      ctx.restore();
      ctx.beginPath();
      glowLine(ctx, () => ctx.roundRect(1.5, 1.5, W - 3, H - 3, EDGE), 0.9, VIOLET, 0xc9d4ff, 0.8);
    });
  const plate = scene.add.container(0, 0, [scene.add.image(0, 0, key).setOrigin(0, 0).setDisplaySize(W, H)]);
  if (guardians)
    spots(guardians.worlds.length).forEach((x, i) => {
      const world = guardians.worlds[i];
      const real = OverworldScene.guardianRoster().find((g) => g.world === world)!;
      const figure = guardians.ai ? makeAiGuardian(scene, world, FIGURE_SCALE) : guardianFigure(scene, real.avatar, FIGURE_SCALE);
      plate.add(figure.setPosition(x, H / 2 + 4));
    });
  return plate;
}
