import { blend, seededRandom } from '../art/colors';
import { hex, polygon, type Ctx } from '../art/labRoom';

// The mountain that rises from the sea behind the map of the worlds, on the original road: the
// way into the ultraquantum worlds. It has the outline of the Ultralab (labHouse.ts), a broad
// middle with the way in and lower ridges to both sides, and it is all rock as nature makes it.
// In its face, in a grotto that the water has left, stands a portal as large as a hill.
//
// It is painted once, in tiles, with the middle of its foot at zero. The rock is a net of
// facets laid over spurs that come down from the tops, each with the light of its own slope.

export type MountainName = 'massif' | 'horns' | 'peak';
interface Mountain {
  seed: number;
  // The line of its tops from the left to the right, and the spurs: where each begins on that
  // line, where it ends at the foot, and how far it stands out.
  tops: [number, number][];
  spurs: [number, number, number][];
}
export const MOUNTAIN = { half: 37, tall: 16 };
// The opening of the grotto.
export const GROTTO = { half: 4.3, tall: 10 };

export const MOUNTAINS: Record<MountainName, Mountain> = {
  // One broad mass with a few tops of nearly one height.
  massif: {
    seed: 11,
    tops: [[-37, 0], [-33, 1.5], [-29, 3.3], [-25.5, 2.7], [-22, 4.6], [-18.5, 4], [-15, 7.2], [-12.2, 10.6], [-10, 11.8], [-7.6, 11.1], [-4.6, 13.6], [-1.4, 15.2], [1, 14.6], [3.6, 15.9], [6.4, 13.2], [9, 13.7], [11.6, 10.8], [14.4, 7.4], [18, 5.2], [21.4, 5.9], [25, 3.4], [29, 3.9], [33, 1.6], [37, 0]],
    spurs: [[-29, -31, 1.4], [-22, -20, 1.6], [-10, -15, 2.6], [-9.5, -7, 2.2], [-3, -5.4, 2], [3.6, 5.6, 2.2], [9, 8.6, 2], [9.5, 15, 2.8], [21.4, 20, 1.6], [29, 31, 1.4]],
  },
  // Two tops that lean to the outside with a wide hollow between them, as the two parts of the
  // Ultralab stand on both sides of its glass.
  horns: {
    seed: 23,
    tops: [[-37, 0], [-33, 1.3], [-29, 2.4], [-25, 4.4], [-21.5, 3.6], [-18, 6.2], [-15.6, 10.4], [-13.2, 14.9], [-11.8, 14], [-9.6, 13.2], [-7, 12.6], [-3.6, 12.4], [0, 12.1], [3.4, 12.5], [6.6, 12.5], [9, 12.9], [11.6, 13.6], [13.2, 14.2], [15.2, 10.6], [17.6, 7], [21, 4.2], [24.6, 5], [29, 2.8], [33, 1.5], [37, 0]],
    spurs: [[-25, -26, 1.5], [-13.4, -18, 2.6], [-12.4, -10.4, 2.8], [-8, -5.6, 1.9], [7.4, 5.8, 1.9], [12.6, 10.6, 2.8], [13.2, 18, 2.6], [24.6, 25, 1.5], [-33, -33, 1], [33, 33, 1]],
  },
  // One high top over the way in, and long ridges that go down from it to the water.
  peak: {
    seed: 37,
    tops: [[-37, 0], [-32, 1.8], [-28.4, 2.6], [-24.6, 4.8], [-21.6, 4.3], [-17, 6.9], [-13.6, 7.6], [-10.4, 9.7], [-7.6, 10.6], [-5.4, 12.7], [-3, 14.3], [-1.1, 16.6], [0.7, 16], [2.6, 14.2], [5, 12.9], [7.2, 10.5], [10.6, 9.4], [13, 7.3], [16.4, 7.8], [20, 5.1], [24, 4.4], [27.6, 2.4], [32, 2], [37, 0]],
    spurs: [[-24.6, -26, 1.5], [-13.6, -17, 2], [-7.6, -11.5, 2.3], [-1.1, -5.6, 2.9], [0.7, 5.6, 2.9], [7.2, 11, 2.3], [16.4, 18, 2], [24, 27, 1.5], [-32, -33, 1], [32, 33, 1]],
  },
};

const [DEEP, SHADE, ROCK, PALE, CREST] = [0x171233, 0x2c2557, 0x5a4f8e, 0x9a90c8, 0xe2dcff];
const PORTAL_LIGHT = 0x9fb4ff;

// The height of the line of tops, with the broken edge of rock on it.
function topsOf({ seed, tops }: Mountain): (x: number) => number {
  const rand = seededRandom(seed);
  const teeth = Array.from({ length: 200 }, () => rand());
  return (x) => {
    const i = tops.findIndex(([at]) => at >= x);
    if (i <= 0) return 0;
    const [[x0, y0], [x1, y1]] = [tops[i - 1], tops[i]];
    const line = y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    const k = (x + MOUNTAIN.half) * 1.7;
    const [a, b] = [teeth[Math.floor(k) % 200], teeth[(Math.floor(k) + 1) % 200]];
    return Math.max(0, line + (a + (b - a) * (k - Math.floor(k)) - 0.5) * 0.11 * (2 + line));
  };
}

// The grotto: wider at its foot, and no two of its sides the same.
function grotto(grow: number, rand: () => number): [number, number][] {
  const { half, tall } = GROTTO;
  return Array.from({ length: 23 }, (_, i): [number, number] => {
    const a = (Math.PI * i) / 22;
    const rough = 1 + 0.07 * (rand() - 0.5);
    return [-Math.cos(a) * (half + grow) * rough * (1 + 0.1 * (1 - Math.sin(a))), -(Math.sin(a) ** 0.8) * (tall + grow) * rough];
  });
}

// How much lower on the picture a point lies for each tile that it stands out of it, since one
// looks at the mountain from above the water.
const DOWN = 0.13;

// `awake` is how bright the portal shines, and `water` how high the sea stands on it in tiles.
// Only what is over the water is painted, so its lower edge is the line of the water around
// the feet of its spurs.
export function paintMountain(ctx: Ctx, name: MountainName, awake: number, water: number) {
  const mountain = MOUNTAINS[name];
  const top = topsOf(mountain);
  const rand = seededRandom(mountain.seed + 100);
  const { half, tall } = MOUNTAIN;
  // How far the rock stands out of the picture at a place of the face, `t` from the line of
  // tops to the foot.
  const out = (x: number, t: number) => {
    let most = 0;
    for (const [from, to, far] of mountain.spurs) most = Math.max(most, far * (0.25 + 0.75 * t) * (1 - Math.abs(x - from - (to - from) * t) / (1.2 + 3.1 * t)));
    return most + 3.4 * t;
  };
  // The net. Its rows follow the line of tops, and its points lie a little off their places.
  const [COLS, ROWS] = [84, 11];
  const net = Array.from({ length: ROWS + 1 }, (_, j) =>
    Array.from({ length: COLS + 1 }, (_, i) => {
      const edge = i === 0 || i === COLS;
      const x = -half + ((i + (edge ? 0 : 0.7 * (rand() - 0.5))) * 2 * half) / COLS;
      const t = j === 0 || j === ROWS ? j / ROWS : (j + 0.7 * (rand() - 0.5)) / ROWS;
      return { x, y: top(x) * (1 - t), z: out(x, t) + 0.5 * (rand() - 0.5) * Math.min(1, top(x) / 5) };
    })
  );
  type P = (typeof net)[number][number];
  const facet = (a: P, b: P, c: P) => {
    const [ux, uy, uz, vx, vy, vz] = [b.x - a.x, b.y - a.y, b.z - a.z, c.x - a.x, c.y - a.y, c.z - a.z];
    let [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const n = (nz < 0 ? -1 : 1) / (Math.hypot(nx, ny, nz) || 1);
    [nx, ny, nz] = [nx * n, ny * n, nz * n];
    const [x, y] = [(a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3];
    // From the right and above, as on everything else of the land.
    const light = Math.min(1, Math.max(0, 0.5 + 0.62 * nx + 0.3 * ny - 0.28 * (1 - nz)));
    let color = light < 0.45 ? blend(SHADE, ROCK, light / 0.45) : blend(ROCK, PALE, (light - 0.45) / 0.55);
    // The high ground is pale, and the foot lies in the dark of the sea.
    color = blend(color, CREST, 0.55 * light * Math.min(1, Math.max(0, (y - 0.62 * tall) / (0.3 * tall))));
    color = blend(DEEP, color, 0.5 + 0.5 * Math.min(1, y / 5));
    const near = Math.max(0, 1 - Math.hypot(x, 0.8 * (y - 0.45 * GROTTO.tall)) / 11);
    color = blend(color, PORTAL_LIGHT, awake * 0.55 * near * near * (0.4 + light));
    polygon(ctx, [a, b, c].map(({ x: px, y: py, z }): [number, number] => [px, DOWN * z - py]));
    ctx.fillStyle = ctx.strokeStyle = hex(color);
    ctx.fill();
    // So that no seam shows between two of them.
    ctx.lineWidth = 0.05;
    ctx.stroke();
  };
  ctx.lineJoin = 'round';
  // The line of the water, from the left to the right.
  const line = Array.from({ length: 371 }, (_, i): [number, number] => {
    const x = -half + i / 5;
    const high = top(x);
    return [x, high > water ? DOWN * out(x, 1 - water / high) - water : -water];
  });
  ctx.save();
  polygon(ctx, [[half, -2 * tall], [-half, -2 * tall], ...line]);
  ctx.clip();
  for (let j = ROWS - 1; j >= 0; j--) {
    for (let i = 0; i < COLS; i++) {
      const [a, b, c, d] = [net[j][i], net[j][i + 1], net[j + 1][i + 1], net[j + 1][i]];
      if (Math.max(a.y, b.y) < 0.02) continue;
      if ((i + j) % 2) facet(a, b, c), facet(a, c, d);
      else facet(a, b, d), facet(b, c, d);
    }
  }
  // The light along the line of tops.
  ctx.beginPath();
  net[0].forEach((p, i) => (i ? ctx.lineTo(p.x, DOWN * p.z - p.y) : ctx.moveTo(p.x, DOWN * p.z - p.y)));
  ctx.lineWidth = 0.09;
  ctx.strokeStyle = hex(CREST, 0.6);
  ctx.stroke();

  // The grotto: a lip of broken rock, and the deep violet behind it.
  const shape = seededRandom(mountain.seed + 7);
  polygon(ctx, grotto(0.75, shape));
  ctx.fillStyle = hex(blend(SHADE, PORTAL_LIGHT, 0.28 * awake));
  ctx.fill();
  const inside = grotto(0, seededRandom(mountain.seed + 8));
  ctx.save();
  polygon(ctx, inside);
  ctx.clip();
  ctx.fillStyle = hex(0x120c38);
  ctx.fillRect(-6, -12, 12, 12);
  paintPortal(ctx, awake);
  ctx.restore();
  ctx.beginPath();
  inside.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.lineWidth = 0.13;
  ctx.strokeStyle = hex(CREST, 0.35 + 0.5 * awake);
  ctx.stroke();

  // What the sea has left lately is wet and dark, and the water still runs off it.
  if (water > 0) {
    ctx.globalCompositeOperation = 'source-atop';
    const wet = ctx.createLinearGradient(0, -water - 3.4, 0, -water + 0.6);
    wet.addColorStop(0, hex(0x0c0a2c, 0));
    wet.addColorStop(0.5, hex(0x0c0a2c, 0.3));
    wet.addColorStop(1, hex(0x0c0a2c, 0.62));
    ctx.fillStyle = wet;
    ctx.fillRect(-half, -water - 3.4, 2 * half, 4.4);
    for (let i = 0; i < 26; i++) {
      const x = (rand() * 2 - 1) * 20;
      if (Math.abs(x) < GROTTO.half + 1) continue;
      const from = water + Math.min(0.6 * Math.max(0, top(x) - water), 0.6 + 2.6 * rand());
      const wide = 0.04 + 0.09 * rand();
      const foot = -water + 0.8;
      const fall = ctx.createLinearGradient(0, -from, 0, foot);
      fall.addColorStop(0, hex(0xc4d4ff, 0));
      fall.addColorStop(0.6, hex(0xc4d4ff, 0.3));
      fall.addColorStop(1, hex(0xc4d4ff, 0.5));
      polygon(ctx, [[x, -from], [x + wide, -from], [x + 1.5 * wide, foot], [x - 0.5 * wide, foot]]);
      ctx.fillStyle = fall;
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  ctx.restore();
  // The foam along the line of the water, where there is rock over it.
  for (let i = 1; i < line.length; i++) {
    if (top(line[i][0]) <= water + 0.05 || Math.abs(line[i][0]) < GROTTO.half) continue;
    ctx.beginPath();
    ctx.moveTo(...line[i - 1]);
    ctx.lineTo(...line[i]);
    ctx.lineWidth = 0.07 + 0.11 * (0.5 + 0.5 * Math.sin(i * 0.9 + 3 * Math.sin(i * 0.23)));
    ctx.strokeStyle = hex(0xbfdcff, 0.7);
    ctx.stroke();
  }
}

// The rings of a portal (portals.ts), blue in the middle and violet at the rim, before a deep
// light. Asleep it is a dark glass in which one sees them faintly.
function paintPortal(ctx: Ctx, awake: number) {
  const [x, y, rx, ry] = [0, -0.47 * GROTTO.tall, GROTTO.half * 1.15, GROTTO.tall * 0.6];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const deep = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  for (const [at, color, alpha] of [[0, 0xe9ecff, 1], [0.22, 0xa9b8ff, 0.9], [0.55, 0x6a4fe0, 0.75], [1, 0x2c1c86, 0.5]]) deep.addColorStop(at, hex(color, alpha * (0.12 + 0.88 * awake)));
  ctx.fillStyle = deep;
  ctx.fillRect(-1.2, -1.2, 2.4, 2.4);
  const rings = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  for (let i = 0; i <= 120; i++) {
    const r = i / 120;
    const fringe = Math.min(1, 12 * (1 - r)) * (0.5 + 0.5 * Math.cos(2 * Math.PI * (4.6 * r * r + 0.42))) ** 4;
    rings.addColorStop(r, `rgba(${Math.round(190 + 50 * r)},${Math.round(226 - 30 * r)},255,${(0.95 * fringe * Math.min(1, 6 * r) * (0.25 + 0.75 * awake)).toFixed(3)})`);
  }
  ctx.fillStyle = rings;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}
