import type { WallTheme } from './biomes';
import { blend, seededRandom, hashSeed } from './colors';

// The large things that stand on each world's land and are seen from far away:
// wooded hills, dunes with palms, ice peaks, buttes, volcanoes. They are its
// impassable surround at the size of a mountain, each one a painting of a
// single object standing on its foot.
//
// Where they stand is a fact of the world, not of the view (landmarksOf): a
// place beside the road, counted from the world's own entrance. The world and
// the one before it look at the same places through the same camera
// (scenes/overworld/farLand.ts), so what stood small on the horizon is what
// one later walks past.

type Ctx = CanvasRenderingContext2D;
type Rand = () => number;

// Texture pixels per tile of height and width. The nearest a landmark is ever
// seen is about ten game pixels to the tile.
export const LANDMARK_PX = 22;
const LANDMARK_VARIANTS = 4;

interface Look {
  // The box it is painted in, in tiles.
  w: number;
  h: number;
  // How large the copies of it are drawn, as a share of that box.
  size: [number, number];
  // `whole` is a land without cracks, the one of the Ultraquantum edition.
  paint: (ctx: Ctx, w: number, h: number, rand: Rand, variant: number, whole: boolean) => void;
}

const css = (c: number, a = 1) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;

function fall(ctx: Ctx, y0: number, y1: number, top: number, foot: number) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  g.addColorStop(0, css(top));
  g.addColorStop(1, css(foot));
  return g;
}

function shape(ctx: Ctx, pts: [number, number][], fill: string | CanvasGradient) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.fill();
}

function glow(ctx: Ctx, x: number, y: number, r: number, c: number, a: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, css(c, a));
  g.addColorStop(0.4, css(c, a * 0.4));
  g.addColorStop(1, css(c, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
}

// A smooth rise from foot to foot, 0 to 1, with a shoulder or two of its own.
function rise(rand: Rand) {
  const [a, b, c] = [6 * rand(), 6 * rand(), 0.42 + 0.16 * rand()];
  return (t: number) => {
    const k = t < c ? t / c : (1 - t) / (1 - c);
    const dome = Math.sin((Math.min(1, Math.max(0, k)) * Math.PI) / 2) ** 1.35;
    return dome * (0.86 + 0.09 * Math.sin(5 * t + a) + 0.05 * Math.sin(13 * t + b));
  };
}

function hill(ctx: Ctx, w: number, h: number, tall: number, up: (t: number) => number, top: number, foot: number) {
  const pts: [number, number][] = [[0, h]];
  for (let i = 0; i <= 48; i++) pts.push([(w * i) / 48, h - tall * up(i / 48)]);
  pts.push([w, h]);
  shape(ctx, pts, fall(ctx, h - tall, h, top, foot));
}

function spruce(ctx: Ctx, x: number, y: number, tall: number, color: string) {
  ctx.fillStyle = color;
  for (const [from, to, half] of [[0.45, 1, 0.11], [0.2, 0.72, 0.16], [0, 0.46, 0.2]]) {
    ctx.beginPath();
    ctx.moveTo(x - half * tall, y - from * tall);
    ctx.lineTo(x + half * tall, y - from * tall);
    ctx.lineTo(x, y - to * tall);
    ctx.fill();
  }
}

// A date palm: a bent trunk and fronds that arch out and hang.
function palm(ctx: Ctx, x: number, y: number, tall: number, rand: () => number) {
  const lean = 0.5 * (rand() - 0.5);
  const [cx, cy] = [x + lean, y - tall];
  ctx.lineCap = 'round';
  ctx.strokeStyle = css(0x7a573a);
  ctx.lineWidth = 0.13;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x, y - tall * 0.6, cx, cy);
  ctx.stroke();
  for (let k = 0; k < 9; k++) {
    const side = (k - 4) / 4;
    const len = tall * (0.42 + 0.08 * rand());
    ctx.strokeStyle = css(blend(0x35602f, 0x93ad4c, 0.5 + 0.5 * side));
    ctx.lineWidth = 0.15;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.quadraticCurveTo(cx + side * len * 0.6, cy - len * (0.62 - 0.25 * Math.abs(side)), cx + side * len, cy + len * (0.75 * Math.abs(side) - 0.38));
    ctx.stroke();
  }
}

// A cone with long concave flanks, streams of lava down the side that is seen, and its
// smoke on the wind. A piece of the rim is missing, and through that vacancy most of the
// lava comes out. In a whole land the rim is closed, and rings of light stand over the
// crater like the waves around an impurity.
const GREAT_VOLCANO = 4;
function greatVolcano(ctx: Ctx, w: number, h: number, rand: Rand, whole: boolean) {
  const [x, top, lip] = [w / 2, 5, 2.6];
  const [tall, half] = [h - top, w * 0.49];
  const out = (t: number) => lip + (half - lip) * (0.35 * t + 0.65 * t ** 2.1);
  if (whole) {
    for (let i = 5; i > 0; i--) {
      ctx.strokeStyle = css(0xffc890, 0.75 - 0.12 * i);
      ctx.lineWidth = 0.3;
      ctx.beginPath();
      ctx.ellipse(x, top - 0.1, 1.5 * i + 0.7, 0.88 * i, 0, Math.PI, 2 * Math.PI);
      ctx.stroke();
    }
  } else {
    for (let i = 0; i < 26; i++) glow(ctx, x + 0.8 + 0.62 * i + 0.8 * rand(), top - 0.13 * i - 0.5 * rand(), 1.1 + 0.09 * i, i < 5 ? 0x8a3a20 : 0x3a1c18, 0.5 - 0.017 * i);
  }
  glow(ctx, x, top, 4.4, 0xff8a3a, 0.7);
  const flank = (s: number) => Array.from({ length: 41 }, (_, i): [number, number] => [x + s * out(i / 40), top + (tall * i) / 40 + (i && i < 40 ? 0.3 * (rand() - 0.5) : 0)]);
  const [left, right] = [flank(-1), flank(1)];
  shape(ctx, [[x, top + 0.4], ...right, [x, h]], fall(ctx, top, h, 0x3c1712, 0x24100e));
  shape(ctx, [[x, top + 0.4], ...left, [x, h]], fall(ctx, top, h, 0x64301f, 0x34140f));
  // The gullies of the cone, dark on both sides.
  for (let i = 0; i < 34; i++) {
    const lean = 2 * rand() - 1;
    const [a, b] = [0.05 + 0.3 * rand(), 0.45 + 0.5 * rand()];
    ctx.strokeStyle = css(lean < 0 ? 0x9a5030 : 0x160807, 0.22);
    ctx.lineWidth = 0.18;
    ctx.beginPath();
    ctx.moveTo(x + lean * out(a), top + tall * a);
    ctx.lineTo(x + lean * out(b) * 1.04, top + tall * b);
    ctx.stroke();
  }
  // The crater, and the gap in its rim.
  shape(ctx, [[x - lip, top], [x + lip, top], [x + lip * 0.5, top + 0.7], [x - lip * 0.5, top + 0.7]], css(0xffc060));
  if (!whole) shape(ctx, [[x + 0.1, top - 0.1], [x + 1.7, top - 0.1], [x + 1.35, top + 1.9], [x + 0.75, top + 2.3]], fall(ctx, top, top + 2.3, 0xffe6a0, 0xffa040));
  ctx.lineCap = 'round';
  const streams: [number, number, number][] = whole ? [[-0.6, 0.26, 1], [-0.2, 0.34, 0.9], [0.25, 0.34, 1], [0.62, 0.26, 0.85]] : [[0.36, 0.62, 1], [0.6, 0.3, 0.8], [-0.35, 0.26, 0.7], [-0.68, 0.2, 0.45]];
  for (const [lean, wide, long] of streams) {
    const seed = 6 * rand();
    const at = (t: number): [number, number] => [x + lean * out(t) * 0.9 + 0.8 * Math.sin(t * 9 + seed) * t, top + 0.2 + tall * t];
    for (const [k, c] of [[3.4, css(0xff6a20, 0.22)], [1, fall(ctx, top, h, 0xffe29a, 0xd8431a)]] as const) {
      ctx.strokeStyle = c;
      for (let i = 0; i < 30 * long; i++) {
        ctx.lineWidth = wide * k * (0.7 + i / 30);
        ctx.beginPath();
        ctx.moveTo(...at(i / 30));
        ctx.lineTo(...at((i + 1) / 30));
        ctx.stroke();
      }
    }
  }
}

const LOOKS: Record<WallTheme, Look | null> = {
  // Solid ground with nothing on it has nothing to show from afar.
  rock: null,
  // A wooded hill, crown behind crown up to its top, with the sun on its right.
  forest: {
    w: 30,
    h: 8,
    size: [0.7, 1.15],
    paint(ctx, w, h, rand) {
      const up = rise(rand);
      const tall = h - 1.4;
      hill(ctx, w, h, tall, up, 0x2f6a3a, 0x1d4a2c);
      for (let row = 0; row < 13; row++) {
        const down = row / 12;
        for (let x = 0.4 + rand(); x < w - 0.4; x += 0.42 + 0.42 * rand()) {
          const y = h - tall * up(x / w) * (1 - 0.96 * down) - 0.25 * rand();
          const r = 0.42 + 0.34 * rand();
          const side = Math.min(1, Math.max(0, x / w + 0.25 * (rand() - 0.5)));
          const green = blend(blend(0x235730, 0x4d8d42, side), 0x2b6a55, rand() < 0.2 ? 0.7 : 0);
          ctx.fillStyle = css(blend(green, 0x12331f, 0.45));
          ctx.beginPath();
          ctx.arc(x, y + 0.14, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = css(green);
          ctx.beginPath();
          ctx.arc(x + 0.08, y - 0.08, r * 0.8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = css(blend(green, 0xe6e07a, 0.35), 0.7);
          ctx.beginPath();
          ctx.arc(x + 0.2, y - 0.24, r * 0.36, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
  },
  // Dunes, one crest behind the other: the side toward the sun, on the right,
  // is pale, and the slip face on the left lies in shade. Palms stand at the foot
  // of some of them.
  palms: {
    w: 34,
    h: 8,
    size: [0.75, 1.2],
    paint(ctx, w, h, rand, variant) {
      const sand: [number, number, number][] = [[0.62, 0.72, 1], [0.34, 0.5, 0.72], [0.74, 0.56, 0.5]];
      for (const [k, [at, half, size]] of sand.entries()) {
        const x = w * (at + 0.1 * (rand() - 0.5));
        const tall = (h - 1.6) * size * (0.85 + 0.15 * rand());
        const reach = (w * half) / 2;
        const [x0, x1] = [Math.max(0, x - reach * 0.8), Math.min(w, x + reach * 1.2)];
        const foot = h;
        // Windward side, a long slow slope.
        ctx.beginPath();
        ctx.moveTo(x0, foot);
        ctx.bezierCurveTo(x0 + (x - x0) * 0.5, foot, x - (x - x0) * 0.3, foot - tall * 0.95, x, foot - tall);
        ctx.bezierCurveTo(x + (x1 - x) * 0.3, foot - tall * 0.9, x1 - (x1 - x) * 0.4, foot, x1, foot);
        ctx.closePath();
        ctx.fillStyle = fall(ctx, foot - tall, foot, blend(0xf4dcae, 0xdcb57c, 0.3 * k), blend(0xd0a46c, 0xb98a56, 0.3 * k));
        ctx.fill();
        // The slip face, under a crest that winds down to the near side.
        const lip = x + reach * (0.1 + 0.16 * rand());
        ctx.beginPath();
        ctx.moveTo(x0, foot);
        ctx.bezierCurveTo(x0 + (x - x0) * 0.5, foot, x - (x - x0) * 0.3, foot - tall * 0.95, x, foot - tall);
        ctx.bezierCurveTo(x + 0.6, foot - tall * 0.7, x - reach * 0.24, foot - tall * 0.4, lip, foot);
        ctx.closePath();
        ctx.fillStyle = fall(ctx, foot - tall, foot, 0xb98c5e, 0x96683f);
        ctx.fill();
      }
      for (let i = 0, n = [5, 0, 8, 3][variant]; i < n; i++) palm(ctx, w * (0.16 + 0.68 * rand()), h - 0.1 - 0.5 * rand(), 1.8 + 0.9 * rand(), rand);
    },
  },
  // Broken shelves of rock, each tilted a little, with their scree below them and
  // no two of a height.
  deadFloor: {
    w: 30,
    h: 8,
    size: [0.7, 1.2],
    paint(ctx, w, h, rand, variant) {
      const tint = variant % 2 ? 0x8a7a5a : 0x5d7a78;
      for (let k = 0; k < 3; k++) {
        const size = [1, 0.66, 0.4][k];
        const c = blend(tint, [0xd8d2c0, 0xb4b0a4, 0x5c625e][k], [0.24, 0.14, 0.2][k]);
        const from = w * [0.14 + 0.2 * rand(), 0.1 * rand(), 0.36 + 0.2 * rand()][k];
        const wide = w * [0.52, 0.5, 0.54][k];
        const tilt = (rand() - 0.5) * 1.6;
        // The brow: level for a stretch, then a notch or a step down.
        const brow: [number, number][] = [];
        let drop = 0.5 * rand();
        for (let t = 0; t <= 1.0001; t += 0.07 + 0.06 * rand()) {
          if (rand() < 0.4) drop = Math.max(0, drop + 1.9 * (rand() - 0.5));
          const shoulder = Math.max(0, 0.16 - t) * 9 + Math.max(0, t - 0.8) * 12;
          brow.push([from + wide * t, h - Math.max(0.3, (h - 1) * size - drop - shoulder * size + tilt * (t - 0.5) - 0.16 * rand())]);
        }
        const [l, r] = [brow[0], brow[brow.length - 1]];
        const top = Math.min(...brow.map((p) => p[1]));
        shape(ctx, [[l[0] - 1.6 - 2 * rand(), h], ...brow, [r[0] + 1.6 + 2 * rand(), h]], fall(ctx, top, h, c, blend(c, 0x202a2c, 0.55)));
        // Clefts in the face, and the light along the brow.
        for (const [x, y] of brow.slice(1, -1)) {
          if (rand() < 0.35) continue;
          const [deep, lean] = [(h - y) * (0.3 + 0.4 * rand()), 0.5 * (rand() - 0.5)];
          shape(ctx, [[x - 0.12, y + 0.1], [x + 0.18, y + 0.1], [x + lean, y + deep]], css(0x141c1e, 0.3));
        }
        ctx.strokeStyle = css(0xf4eedd, 0.75);
        ctx.lineWidth = 0.13;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        brow.forEach(([x, y], i) => (i ? ctx.lineTo(x, y + 0.06) : ctx.moveTo(x, y + 0.06)));
        ctx.stroke();
      }
    },
  },
  // Bare dark rises, with a few trees that the lightning killed.
  charged: {
    w: 34,
    h: 8,
    size: [0.75, 1.2],
    paint(ctx, w, h, rand) {
      const up = rise(rand);
      const tall = h - 3.4;
      hill(ctx, w, h, tall, up, 0x36426c, 0x161e3a);
      const up2 = rise(rand);
      ctx.save();
      ctx.translate(w * 0.1 * rand(), 0);
      hill(ctx, w * 0.8, h, tall * 0.55, up2, 0x283258, 0x121a32);
      ctx.restore();
      ctx.strokeStyle = css(0x10162c);
      ctx.lineCap = 'round';
      const limb = (x: number, y: number, a: number, len: number, depth: number) => {
        const [x1, y1] = [x + Math.cos(a) * len, y - Math.sin(a) * len];
        ctx.lineWidth = 0.05 + 0.055 * depth;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        if (depth > 0) for (const s of [-1, 1]) limb(x1, y1, a + s * (0.3 + 0.35 * rand()), len * (0.55 + 0.2 * rand()), depth - 1);
      };
      for (let i = 0; i < 4; i++) {
        const t = 0.2 + 0.6 * rand();
        limb(w * t, h - tall * up(t) + 0.1, Math.PI / 2 + 0.3 * (rand() - 0.5), 0.8 + 0.6 * rand(), 3);
      }
    },
  },
  // Pressure ice at the size of a mountain: sharp, with a pale and a dark face.
  ice: {
    w: 24,
    h: 12,
    size: [0.6, 1.15],
    paint(ctx, w, h, rand) {
      const peaks = Array.from({ length: 6 }, (_, i) => {
        const t = (i + 0.5 + 0.5 * (rand() - 0.5)) / 6;
        const tall = (h - 0.4) * (0.34 + 0.66 * Math.sin(Math.PI * t) ** 1.4 * (0.6 + 0.4 * rand()));
        return { x: w * (0.14 + 0.72 * t), tall, half: tall * (0.34 + 0.16 * rand()) };
      }).sort((a, b) => b.tall - a.tall);
      for (const { x, tall, half } of peaks) {
        const tip: [number, number] = [x, h - tall];
        const ridge: [number, number][] = [tip];
        for (let k = 1; k <= 5; k++) ridge.push([x + half * 0.34 * (k / 5) * (0.4 + rand()) * (k % 2 ? 1 : 0.35), h - tall * (1 - k / 5)]);
        const flank = (s: number) => [0.28, 0.55, 0.8].map((t): [number, number] => [x + s * half * (t + 0.12 * (rand() - 0.5)), h - tall * (1 - t * (0.92 + 0.12 * rand()))]);
        shape(ctx, [...ridge, [x - half, h], ...flank(-1).reverse()], fall(ctx, h - tall, h, 0x86aabc, 0x4c7288));
        shape(ctx, [...ridge, [x + half, h], ...flank(1).reverse()], fall(ctx, h - tall, h, 0xf4fbff, 0xa8cbd8));
        ctx.strokeStyle = css(0xffffff, 0.8);
        ctx.lineWidth = 0.07;
        ctx.beginPath();
        ridge.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b)));
        ctx.stroke();
      }
    },
  },
  // Basalt standing in prisms, pale and dark by turns like the checkerboard of
  // this shore, with the light of the sea on their tops.
  coast: {
    w: 20,
    h: 8,
    size: [0.65, 1.2],
    paint(ctx, w, h, rand) {
      const up = rise(rand);
      const n = 26;
      const cell = w / n;
      for (const [row, size] of [[0, 1], [1, 0.72], [2, 0.42]]) {
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n;
          const tall = (h - 0.8) * size * up(t) * (0.8 + 0.2 * rand());
          if (tall < 0.4) continue;
          const y = h - tall;
          const c = blend((i + row) % 2 ? 0x27323a : 0x4b5a62, 0x0c1216, 0.1 * row);
          ctx.fillStyle = fall(ctx, y, h, c, blend(c, 0x060a0c, 0.6));
          ctx.fillRect(i * cell, y, cell + 0.03, tall);
          ctx.fillStyle = css(0xffffff, 0.07);
          ctx.fillRect(i * cell, y, cell * 0.3, tall);
          ctx.fillStyle = css(0x7fd2ff, 0.5);
          ctx.fillRect(i * cell, y, cell + 0.03, 0.1);
        }
      }
    },
  },
  // Buttes as the weather leaves them: a cliff with a broken brow over a long slope
  // of its own rubble, a lower shoulder on one side only, lit from the left by a low
  // sun.
  canyon: {
    w: 22,
    h: 13,
    size: [0.6, 1.15],
    paint(ctx, w, h, rand, variant) {
      const [cap, tallest] = [[0.3, 0.92], [0.13, 1], [0.42, 0.7], [0.2, 0.82]][variant];
      const lean = rand() < 0.5 ? -1 : 1;
      const x = w * (0.5 - 0.05 * lean);
      const tall = (h - 0.5) * tallest;
      const rubble = tall * (0.36 + 0.1 * rand());
      const top = h - tall;
      // The brow of the main block and of the shoulder, from left to right.
      const brow = (from: number, to: number, y: number): [number, number][] => {
        const out: [number, number][] = [];
        let drop = 0;
        for (let t = 0; t <= 1.0001; t += 0.13 + 0.08 * rand()) {
          drop = Math.max(0, Math.min(1.1, drop + 0.9 * (rand() - 0.5)));
          const round = 0.9 * Math.max(0, Math.abs(2 * t - 1) - 0.62) ** 1.2 * 2.4;
          out.push([from + (to - from) * t, y + drop + round]);
        }
        return out;
      };
      // One wall of a cliff, wider at its foot and with a rough edge.
      const wall = (px: number, py: number, foot: number, out: number): [number, number][] =>
        [0.25, 0.5, 0.75, 1].map((t) => [px + out * (0.16 * t + 0.5 * t ** 4) + 0.26 * (rand() - 0.5), py + (foot - py) * t]);
      const block = (left: number, right: number, y: number, foot: number, a: number, b: number) => {
        const line = brow(left, right, y);
        const [l, r] = [line[0], line[line.length - 1]];
        const outline = [...wall(l[0], l[1], foot, -1.5).reverse(), ...line, ...wall(r[0], r[1], foot, 1.5)];
        shape(ctx, outline, fall(ctx, y, foot, a, b));
        ctx.save();
        ctx.beginPath();
        outline.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
        ctx.closePath();
        ctx.clip();
        // The side turned away from the sun, with a ragged line between the two.
        const split = left + (right - left) * (0.5 + 0.2 * rand());
        const dark: [number, number][] = [];
        for (let py = y - 1; py < foot + 1; py += 0.7) dark.push([split + 0.7 * (rand() - 0.5) + (py - y) * 0.06, py]);
        shape(ctx, [...dark, [w + 9, foot + 1], [w + 9, y - 1]], css(0x54282a, 0.42));
        // Beds of rock, which wave a little, and the clefts that run down through them.
        const tilt = 0.05 * (rand() - 0.5);
        for (let py = y + 0.6; py < foot; py += 0.5 + 0.9 * rand()) {
          ctx.strokeStyle = css(rand() < 0.6 ? 0x7c3324 : 0xffe0ac, 0.1 + 0.18 * rand());
          ctx.lineWidth = 0.08 + 0.2 * rand();
          ctx.beginPath();
          for (let px = left - 3; px <= right + 3; px += 1) ctx.lineTo(px, py + tilt * (px - left) + 0.12 * Math.sin(px * 1.3 + py));
          ctx.stroke();
        }
        for (const [px, py] of line) {
          if (rand() < 0.35) continue;
          const deep = (foot - py) * (0.35 + 0.6 * rand());
          shape(ctx, [[px - 0.1, py], [px + 0.14, py], [px + 0.3 * (rand() - 0.5), py + deep]], css(0x3c1c1c, 0.34));
        }
        ctx.restore();
        ctx.strokeStyle = css(0xffeec4, 0.75);
        ctx.lineWidth = 0.13;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        line.forEach(([px, py], i) => (i ? ctx.lineTo(px, py + 0.06) : ctx.moveTo(px, py + 0.06)));
        ctx.stroke();
      };
      const half = (w * cap) / 2;
      const foot = h - rubble;
      const low = top + (foot - top) * (0.35 + 0.3 * rand());
      const [from, to] = [x + lean * half * 0.7, x + lean * (half + 1.6 + 1.6 * rand())];
      block(Math.min(from, to), Math.max(from, to), low, foot + 0.5, 0xd99c66, 0xa4583a);
      block(x - half, x + half, top, foot + 0.5, 0xf0c084, 0xb8663e);
      // The rubble: steep under the cliff and running out flat.
      const [l0, r0] = [Math.min(x - half, to) - 1.4, Math.max(x + half, to) + 1.4];
      const slope = (sx: number, end: number): [number, number][] =>
        [0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => [sx + (end - sx) * t, foot + rubble * (1 - (1 - t) ** 1.9) - 0.16 * rand() * (1 - t)]);
      const crown: [number, number][] = [];
      for (let px = l0; px < r0; px += 0.8 + 0.6 * rand()) crown.push([px, foot - 0.1 - 0.7 * rand()]);
      shape(ctx, [...slope(l0, 0.2).reverse(), ...crown, ...slope(r0, w - 0.2)], fall(ctx, foot, h, 0xc98654, 0x9c5a3c));
      for (let i = 0; i < 16; i++) {
        const px = l0 + (r0 - l0) * rand();
        const away = (px - x) * (0.25 + 0.3 * rand());
        shape(ctx, [[px, foot + 0.3], [px + 0.22, foot + 0.3], [px + away + 0.5, h], [px + away - 0.2, h]], css(px < x ? 0xf2c690 : 0x5e2c28, 0.13));
      }
    },
  },
  // A low hill with spruce on its back, against the afterglow.
  lakes: {
    w: 34,
    h: 8,
    size: [0.7, 1.15],
    paint(ctx, w, h, rand) {
      const up = rise(rand);
      const tall = h - 3.2;
      const line = (row: number) => {
        const k = 1 - 0.3 * row;
        for (let x = 0.6; x < w - 0.6; x += 0.3 + 0.5 * rand()) {
          if (Math.sin(x * 0.9 + row * 2) + rand() < 0.35) continue;
          spruce(ctx, x, h - tall * k * up(x / w) + 0.1, 1 + 1.5 * rand(), css(blend(0x2c3048, 0x161b2a, row / 2)));
        }
      };
      hill(ctx, w, h, tall, up, 0x3c3c5e, 0x232844);
      line(0);
      for (const row of [1, 2]) {
        hill(ctx, w, h, tall * (1 - 0.3 * row), up, blend(0x33365a, 0x1c2136, row / 2), 0x1c2136);
        line(row);
      }
    },
  },
  // A burning ridge, for the next two variants a volcano, and for the last one the great
  // volcano that the world is named after.
  lava: {
    w: 40,
    h: 16,
    size: [0.7, 1.05],
    paint(ctx, w, h, rand, variant, whole) {
      if (variant === GREAT_VOLCANO) return greatVolcano(ctx, w, h, rand, whole);
      if (variant < 2) {
        const pts: [number, number][] = [];
        for (let x = 0; x < w; x += 0.5 + 1.3 * rand()) pts.push([x, h - 6.5 * Math.sin((Math.PI * x) / w) ** 0.8 * (0.35 + 0.65 * rand())]);
        shape(ctx, [[0, h], ...pts, [w, h]], fall(ctx, h - 6, h, 0x2c100c, 0x4a180e));
        ctx.lineWidth = 0.13;
        for (let i = 0; i < 18; i++) {
          const [px, py] = pts[Math.floor(rand() * pts.length)];
          const g = ctx.createLinearGradient(0, py, 0, h);
          g.addColorStop(0, css(0xff7a2a, 0));
          g.addColorStop(1, css(0xffa040, 0.9));
          ctx.strokeStyle = g;
          ctx.beginPath();
          ctx.moveTo(px, py + 0.2);
          let x = px;
          for (let y = py + 0.2; y < h; y += 0.5) ctx.lineTo((x += (rand() - 0.5) * 0.7), y + 0.5);
          ctx.stroke();
        }
        return;
      }
      const x = w / 2;
      const top = 4;
      const tall = h - top;
      const lip = 2.1;
      const half = w * 0.48;
      const out = (t: number) => lip + (half - lip) * t ** 1.6;
      // Smoke leaning away on the wind, and the crater's light on its foot.
      for (let i = 0; i < 16; i++) glow(ctx, x + i * 0.62 + 0.6 * rand(), top - 0.16 * i - 0.2, 0.9 + 0.1 * i, 0x3a1c18, 0.42 - 0.022 * i);
      glow(ctx, x, top, 2.6, 0xff8a3a, 0.5);
      const rim = (s: number) => Array.from({ length: 19 }, (_, i): [number, number] => [x + s * out(i / 18), top + (tall * i) / 18 + (i && i < 18 ? 0.25 * (rand() - 0.5) : 0)]);
      const [left, right] = [rim(-1), rim(1)];
      shape(ctx, [[x, top + 0.5], ...right, [x, h]], fall(ctx, top, h, 0x3a1612, 0x24100e));
      shape(ctx, [[x, top + 0.5], ...left, [x, h]], fall(ctx, top, h, 0x5a261c, 0x34140f));
      shape(ctx, [[x - lip, top], [x + lip, top], [x + lip * 0.4, top + 0.6], [x - lip * 0.5, top + 0.55]], css(0xffc060));
      ctx.lineCap = 'round';
      for (const [lean, wide] of [[-0.55, 0.26], [0.1, 0.42], [0.6, 0.28], [-0.2, 0.18]]) {
        const run = fall(ctx, top, h, 0xffdc8a, 0xd8431a);
        const seed = 6 * rand();
        for (const [k, c] of [[3.2, css(0xff6a20, 0.22)], [1, run]] as const) {
          ctx.strokeStyle = c;
          ctx.lineWidth = wide * k;
          ctx.beginPath();
          ctx.moveTo(x + lean * lip, top + 0.2);
          for (let i = 1; i <= 22; i++) {
            const t = i / 22;
            ctx.lineTo(x + lean * out(t) * 0.85 + 0.6 * Math.sin(t * 11 + seed) * t, top + tall * t);
          }
          ctx.stroke();
        }
      }
    },
  },
  // The network grown up into the air, node on node.
  consuming: {
    w: 16,
    h: 12,
    size: [0.7, 1.15],
    paint(ctx, w, h, rand) {
      const nodes: [number, number, number][] = [];
      for (let i = 0; i < 30; i++) {
        const t = i / 30;
        const y = h - (h - 1) * t ** 0.9;
        const half = (w / 2 - 1) * (1 - t) ** 0.8 * (0.5 + 0.5 * rand());
        nodes.push([w / 2 + (rand() < 0.5 ? -1 : 1) * half, y, 0.15 + 0.16 * rand() * (1 - t)]);
      }
      const body = ctx.createLinearGradient(0, 0, 0, h);
      body.addColorStop(0, css(0x1a1030, 0));
      body.addColorStop(1, css(0x1a1030, 0.95));
      shape(ctx, [[w / 2, 0.6], [w - 1.4, h], [1.4, h]], body);
      ctx.lineWidth = 0.07;
      nodes.forEach(([x, y], i) => {
        const near = nodes.map((b, j) => [Math.hypot(b[0] - x, b[1] - y), j]).filter(([, j]) => j !== i).sort((a, b) => a[0] - b[0]);
        for (const [, j] of near.slice(0, 3)) {
          ctx.strokeStyle = css(0xb9a4f4, 0.85);
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(nodes[j][0], nodes[j][1]);
          ctx.stroke();
        }
      });
      for (const [x, y, r] of nodes) {
        glow(ctx, x, y, r * 3.4, 0xcbb8ff, 0.5);
        ctx.fillStyle = css(0xf4efff);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
  },
};

export function landmarkBox(theme: WallTheme): { w: number; h: number } | null {
  return LOOKS[theme];
}

// Paints one variant into a canvas of the box's size times LANDMARK_PX, its
// foot on the lower edge.
export function paintLandmark(ctx: Ctx, theme: WallTheme, variant: number, whole = false) {
  const look = LOOKS[theme];
  if (!look) return;
  ctx.save();
  ctx.scale(LANDMARK_PX, LANDMARK_PX);
  look.paint(ctx, look.w, look.h, seededRandom(hashSeed(`landmark-${theme}-${variant}`)), variant, whole);
  ctx.restore();
}

export interface Landmark {
  // Tiles to the right of the middle of the road, and rows past the entrance.
  lane: number;
  rows: number;
  variant: number;
  size: number;
  // It stands past the end of its world, and the next one shows it too.
  beyond?: boolean;
}

// The country beside the road. Nothing stands nearer to it than OPEN tiles on
// either side, so a landmark leaves the frame by its side before the walk
// reaches the row it stands on.
const OPEN = 46;

// The great volcano, to the right of the road and so many rows past the end of its world. It is
// in sight from the entrance on and grows during the whole walk, and it leaves the frame by
// its side in the first half of the next world.
const GREAT: Landmark = { lane: 88, rows: 80, variant: GREAT_VOLCANO, size: 2.4 };

// Where the landmarks of a world stand, farthest first, over a road of `rows`
// rows and `cols` tiles wide. The first ones stand `FIRST` rows past the
// entrance and the last ones a little past the world's own end, close enough
// to have left the frame by the time the player stands at that end.
const FIRST = 24;

export function landmarksOf(world: number, theme: WallTheme, cols: number, rows: number): Landmark[] {
  const look = LOOKS[theme];
  if (!look) return [];
  const rand = seededRandom(hashSeed(`landmarks-${world}`));
  const out: Landmark[] = [];
  const each = Math.max(9, Math.round(rows / 5));
  for (const side of [-1, 1]) {
    for (let i = 0; i < each; i++) {
      // Every third one of the burning country is a volcano.
      const variant = theme === 'lava' ? (i % 3 === 1 ? 2 + (i % 2) : i % 2) : Math.floor(rand() * LANDMARK_VARIANTS);
      const size = look.size[0] + (look.size[1] - look.size[0]) * rand();
      const inner = cols / 2 + OPEN - 13 + (look.w * size) / 2;
      out.push({
        lane: side * (inner + (i % 3) * 16 + 14 * rand()),
        rows: FIRST + ((i + rand()) / each) * (rows + 4),
        variant,
        size,
      });
    }
  }
  if (theme === 'lava') out.push({ ...GREAT, rows: rows + GREAT.rows, beyond: true });
  return out.sort((a, b) => b.rows - a.rows);
}
