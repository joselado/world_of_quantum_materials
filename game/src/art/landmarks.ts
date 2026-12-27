import type { WallTheme } from './biomes';
import { blend, seededRandom, hashSeed } from './colors';

// The large things that stand on each world's land and are seen from far away:
// wooded hills, a colonnade, ice peaks, buttes, volcanoes. They are its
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
  paint: (ctx: Ctx, w: number, h: number, rand: Rand, variant: number) => void;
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
  // A colonnade on its steps, under its beam: rows of one column at one
  // distance, like all of this world, and one row of them more on top in some.
  // Whole, since a ruin would be another world.
  columns: {
    w: 24,
    h: 11,
    size: [0.75, 1.15],
    paint(ctx, w, h, _rand, variant) {
      const [lit, mid, dark, cap] = [0xecd4aa, 0xc2a277, 0x7d6048, 0xf6e6c6];
      const step = 1.5;
      const storey = (n: number, foot: number, tall: number) => {
        const x0 = (w - (n - 1) * step) / 2;
        const top = foot - tall;
        // The rows behind, in the shade.
        for (let i = 0; i < n - 1; i++) {
          ctx.fillStyle = css(0x8a6d52);
          ctx.fillRect(x0 + (i + 0.5) * step - 0.2, top, 0.4, tall);
        }
        for (let i = 0; i < n; i++) {
          const x = x0 + i * step;
          const g = ctx.createLinearGradient(x - 0.34, 0, x + 0.34, 0);
          for (const [t, c] of [[0, mid], [0.3, lit], [1, dark]]) g.addColorStop(t, css(c));
          shape(ctx, [[x - 0.28, top], [x + 0.28, top], [x + 0.34, foot], [x - 0.34, foot]], g);
          ctx.fillStyle = css(cap);
          ctx.fillRect(x - 0.46, top - 0.02, 0.92, 0.24);
          ctx.fillRect(x - 0.44, foot - 0.2, 0.88, 0.2);
        }
        const [a, wide] = [x0 - 0.6, (n - 1) * step + 1.2];
        ctx.fillStyle = css(mid);
        ctx.fillRect(a, top - 0.7, wide, 0.7);
        ctx.fillStyle = css(cap);
        ctx.fillRect(a - 0.2, top - 0.95, wide + 0.4, 0.3);
        ctx.fillStyle = css(dark, 0.6);
        ctx.fillRect(a, top - 0.14, wide, 0.14);
        return top - 0.95;
      };
      const n = [15, 11, 13, 7][variant];
      const roof = storey(n, h - 1, 4.6);
      if (variant !== 1) storey([9, 0, 7, 3][variant], roof, 3.2);
      const half = ((n - 1) * step) / 2;
      for (let k = 0; k < 3; k++) {
        ctx.fillStyle = css([cap, lit, mid][k]);
        ctx.fillRect(w / 2 - half - 0.8 - 0.4 * k, h - 1 + k * 0.34, 2 * half + 1.6 + 0.8 * k, 0.36);
      }
    },
  },
  // Rock in steps, each one flat on top with the light along its edge.
  deadFloor: {
    w: 30,
    h: 8,
    size: [0.7, 1.2],
    paint(ctx, w, h, rand, variant) {
      const tint = variant % 2 ? 0x8a7a5a : 0x5d7a78;
      let [l, r] = [0, w];
      const steps = 3 + (variant % 2);
      let y = h;
      for (let k = 0; k < steps; k++) {
        const rise = (h - 0.6) * [0.3, 0.3, 0.22, 0.18][k];
        const batter = 0.6 + rise * 0.5;
        const top = y - rise;
        const c = blend(tint, 0xd8d2c0, 0.12 * k);
        shape(ctx, [[l, y], [l + batter, top], [r - batter, top], [r, y]], fall(ctx, top, y, c, blend(c, 0x202a2c, 0.5)));
        // The side toward the sun, on the left.
        shape(ctx, [[l, y], [l + batter, top], [l + batter + 1.4, top], [l + 1.1, y]], css(0xf0e2c0, 0.3));
        for (let x = l + batter + 1; x < r - batter; x += 1 + 2.4 * rand()) {
          ctx.fillStyle = css(0x1a2224, 0.12 + 0.2 * rand());
          ctx.fillRect(x, top + 0.2, 0.14 + 0.3 * rand(), rise - 0.2);
        }
        ctx.fillStyle = css(0xf4eedd, 0.9);
        ctx.fillRect(l + batter, top, r - l - 2 * batter, 0.16);
        l += batter + (r - l) * (0.05 + 0.16 * rand());
        r -= batter + (r - l) * (0.05 + 0.2 * rand());
        y = top;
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
  // this shore, with the aurora on their tops.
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
          ctx.fillStyle = css(0x62e8a2, 0.55);
          ctx.fillRect(i * cell, y, cell + 0.03, 0.1);
        }
      }
    },
  },
  // Buttes: a cap of hard stone over shoulders that step out to the foot, lit
  // from the left by a low sun.
  canyon: {
    w: 14,
    h: 13,
    size: [0.6, 1.15],
    paint(ctx, w, h, rand, variant) {
      const cap = w * [0.44, 0.26, 0.6, 0.16][variant];
      const top = 0.4 + 2 * rand();
      const tall = h - top;
      const x = w / 2 + (rand() - 0.5);
      const edge = [0, 0.14, 0.17, 0.42, 0.46, 0.74, 0.78, 1].map((t, i) => {
        const out = cap / 2 + (w * 0.46 - cap / 2) * [0, 0.03, 0.1, 0.14, 0.3, 0.42, 0.62, 1][i];
        return [top + tall * t, out * (0.95 + 0.1 * rand()), out * (0.95 + 0.1 * rand())];
      });
      const split = cap * (0.05 + 0.2 * rand());
      const side = (k: 1 | 2, s: number, a: number, b: number) =>
        shape(ctx, [[x + split, top], ...edge.map((e): [number, number] => [x + s * e[k], e[0]]), [x + split * 1.5, h]], fall(ctx, top, h, a, b));
      side(1, -1, 0xf0c084, 0xb8663e);
      side(2, 1, 0x94604a, 0x5c3030);
      ctx.save();
      ctx.beginPath();
      edge.forEach((e, i) => (i ? ctx.lineTo(x + e[2], e[0]) : ctx.moveTo(x + e[2], e[0])));
      for (const e of [...edge].reverse()) ctx.lineTo(x - e[1], e[0]);
      ctx.clip();
      for (let y = top + 0.5; y < h; y += 0.35 + 0.8 * rand()) {
        ctx.fillStyle = css(rand() < 0.6 ? 0x7c3324 : 0xffe0ac, 0.14 + 0.24 * rand());
        ctx.fillRect(0, y, w, 0.1 + 0.24 * rand());
      }
      for (let i = 0; i < 9; i++) {
        ctx.fillStyle = css(0x3c1c1c, 0.12 + 0.12 * rand());
        ctx.fillRect(w * rand(), top + tall * 0.12, 0.08 + 0.2 * rand(), tall);
      }
      ctx.fillStyle = css(0xffeec4, 0.9);
      ctx.fillRect(0, top, w, 0.2);
      ctx.restore();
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
  // A burning ridge, and for the last two variants a volcano.
  lava: {
    w: 40,
    h: 16,
    size: [0.7, 1.05],
    paint(ctx, w, h, rand, variant) {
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
export function paintLandmark(ctx: Ctx, theme: WallTheme, variant: number) {
  const look = LOOKS[theme];
  if (!look) return;
  ctx.save();
  ctx.scale(LANDMARK_PX, LANDMARK_PX);
  look.paint(ctx, look.w, look.h, seededRandom(hashSeed(`landmark-${theme}-${variant}`)), variant);
  ctx.restore();
}

export interface Landmark {
  // Tiles to the right of the middle of the road, and rows past the entrance.
  lane: number;
  rows: number;
  variant: number;
  size: number;
}

// The country beside the road. Nothing stands nearer to it than OPEN tiles on
// either side, so a landmark leaves the frame by its side before the walk
// reaches the row it stands on.
const OPEN = 46;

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
  return out.sort((a, b) => b.rows - a.rows);
}
