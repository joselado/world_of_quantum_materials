import { getBiome } from './biomes';
import { FINLAND_COAST, FINLAND_ISLANDS, FINLAND_LAKES } from './finland';

// The country of the Qumatuomi map (art/qumatuomiMap.ts) as a painting: every
// area is the ground of its own world seen from high above, made of the same
// things the player walks on and past there, and two areas go over into each
// other through a wide, uneven border, the way one kind of land does into the
// next. Painted point by point on a canvas, once for each set of worlds met;
// where the player has not been, the same country lies under mist.

export const NATIVE_W = 215;
export const NATIVE_H = 110;

// Where each world lies, in native coordinates: one road through the country
// from the far north to the south coast, winding a little and with uneven
// stretches, as real ones have, but always going on. World 10's place is not
// free: both its coordinates are a real south-coast municipality just west of
// the capital, pushed through the same map the coastline is --
// (70.1 - 60.21) * 20.87 = 206.4 -> x 206, (31.7 - 24.66) * 9.0 = 63.4 -> y 63
// -- a quiet easter egg. Nothing ever surfaces that place's name to the
// player; the position alone is the joke.
export const WORLD_POSITIONS: Record<number, { x: number; y: number }> = {
  1: { x: 20, y: 46 },
  2: { x: 45, y: 55 },
  3: { x: 69, y: 46 },
  4: { x: 93, y: 53 },
  5: { x: 116, y: 43 },
  6: { x: 133, y: 32 },
  7: { x: 149, y: 45 },
  8: { x: 163, y: 59 },
  9: { x: 182, y: 54 },
  10: { x: 206, y: 63 },
};
// How much less a step across the country counts than one along it, in telling
// whose ground a point is: every world reaches from one border to the other, so
// that on the way from the north to the south one passes through all ten.
const ACROSS = 0.25;
// How far the ground of each world reaches beyond what its place alone would give
// it, in native pixels. With these every world has a tenth of the land, in the
// narrow north, in the broad middle and at World 10's corner alike. They belong to
// the places above: `npm run mapgen:check` measures the shares and, where they are
// off, says which numbers make them equal again.
export const REACH: Record<number, number> = { 1: 2.3, 2: -6.8, 3: -8.4, 4: -9.5, 5: -1.9, 6: -0.3, 7: 0.9, 8: 3.4, 9: 1.1, 10: 19.1 };

export type Rgb = [number, number, number];
export const rgb = (c: number): Rgb => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
export const lerp = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const step = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

// Smooth noise in 0..1, about one bump per unit.
const TABLE = 64;
const values = Float32Array.from({ length: TABLE * TABLE }, (_, i) => Math.abs((Math.sin(i * 12.9898 + 4.1) * 43758.5453) % 1));
const cell = (i: number, j: number) => values[(i & (TABLE - 1)) + TABLE * (j & (TABLE - 1))];
function noise(x: number, y: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = x - i;
  const v = y - j;
  const p = u * u * (3 - 2 * u);
  const q = v * v * (3 - 2 * v);
  return (cell(i, j) * (1 - p) + cell(i + 1, j) * p) * (1 - q) + (cell(i, j + 1) * (1 - p) + cell(i + 1, j + 1) * p) * q;
}
// The same in two sizes, each turned its own way, so that nothing in it lines
// up with the lattice it is made on.
const rough = (x: number, y: number) => 0.64 * noise(0.83 * x + 0.56 * y, 0.83 * y - 0.56 * x) + 0.36 * noise(1.1 * x - 2 * y + 17, 1.1 * y + 2 * x + 5);

// The nearest and second nearest scattered points of a unit lattice: the
// distance between the two is zero on the borders of the cells around them.
function cells(x: number, y: number): { near: number; edge: number; id: number } {
  let d1 = 9;
  let d2 = 9;
  let id = 0;
  const i0 = Math.floor(x);
  const j0 = Math.floor(y);
  for (let i = i0 - 1; i <= i0 + 1; i++) {
    for (let j = j0 - 1; j <= j0 + 1; j++) {
      const d = Math.hypot(i + 0.15 + 0.7 * cell(i, j) - x, j + 0.15 + 0.7 * cell(i + 31, j + 7) - y);
      if (d < d1) {
        d2 = d1;
        d1 = d;
        id = cell(i + 9, j + 23);
      } else if (d < d2) d2 = d;
    }
  }
  return { near: d1, edge: d2 - d1, id };
}

// How strongly each world has the ground at a point: nearly all of it well
// inside its own area, shared over BORDER native pixels where two meet. The
// distances are bent by noise, so that no border runs straight.
const BORDER = 4.5;
const FROM = 0.04;
export type Shares = { world: number; share: number }[];
const bend = (x: number, y: number) => ({
  x: x + 30 * (rough(x / 26 + 3, y / 17) - 0.5) + 9 * (rough(x / 7, y / 7) - 0.5) + 3 * (noise(x / 2.4 + 40, y / 2.4) - 0.5),
  y: y + 16 * (rough(x / 17 + 50, y / 17 + 9) - 0.5),
});
// The worlds' own places are bent along, so that each stands on its own ground.
const BENT = Object.fromEntries(Object.entries(WORLD_POSITIONS).map(([w, p]) => [w, bend(p.x, p.y)]));
export function worldsAt(x: number, y: number): Shares {
  const b = bend(x, y);
  const far: number[] = [];
  let least = Infinity;
  for (let w = 1; w <= 10; w++) {
    far[w] = Math.hypot(b.x - BENT[w].x, ACROSS * (b.y - BENT[w].y)) - REACH[w];
    least = Math.min(least, far[w]);
  }
  const out: Shares = [];
  let sum = 0;
  for (let w = 1; w <= 10; w++) {
    const share = Math.exp((least - far[w]) / (BORDER / 2));
    if (share < FROM) continue;
    out.push({ world: w, share });
    sum += share;
  }
  for (const o of out) o.share /= sum;
  return out.sort((a, b) => b.share - a.share);
}

// The ground of each world from above. Each is its road and what lies beside
// the road (WORLDS.md section 2), in the colours of art/biomes.ts.
const C = (c: number) => rgb(c);
const ground = Array.from({ length: 11 }, (_, w) => (w ? C(getBiome(w).ground) : C(0)));
const path = Array.from({ length: 11 }, (_, w) => (w ? C(getBiome(w).path) : C(0)));
const FOREST = [C(0x1c4a28), C(0x3d7a40)];
const MEADOW = C(0x86ab54);
const PALM = C(0x5f8a40);
const TERRACOTTA = C(0x9a6644);
const DOMAINS = [C(0x50716f), C(0x84764a)];
const HEATH = C(0x748064);
const FOAM = C(0x5a70ae);
const FLOE = C(0xe2f1f6);
const TRAPPED = C(0x7fe4ff);
const ROCK = [C(0x2c3238), C(0x8a919a)];
const SEA = [C(0x1d4f96), C(0x74b6e2)];
const STRATA = [C(0x7a3a26), C(0xc87a48), C(0xf0cc8e)];
const DUSK = [C(0x54508c), C(0xd99a9c)];
const SPRUCE = C(0x26362c);
const LAVA = [C(0xd23c0e), C(0xffa640)];
const CRUST = C(0x3a1c17);
const NIGHT = C(0x150d24);
const NET = C(0xb9a2f2);

const LAND: Record<number, (x: number, y: number) => Rgb> = {
  // Fields in patches, and the summer forest between them.
  1: (x, y) => {
    const patch = cells(x / 3.4, y / 3.4);
    const field = lerp(patch.id > 0.45 ? path[1] : MEADOW, MEADOW, 0.25 * noise(x * 2, y * 2));
    const wood = lerp(FOREST[0], FOREST[1], noise(x * 1.7, y * 1.7));
    const open = step(0.44, 0.56, rough(x / 7, y / 7 + 3));
    return lerp(wood, lerp(FOREST[1], field, step(0.03, 0.14, patch.edge)), open);
  },
  // The pale sand and the grove in line that it is cut out of.
  2: (x, y) => {
    const grove = step(0.42, 0.58, rough(x / 8 + 4, y / 8));
    const u = Math.abs(((x / 1.9) % 1) - 0.5);
    const v = Math.abs(((y / 1.9) % 1) - 0.5);
    const crown = 1 - step(0.2, 0.32, Math.hypot(u, v));
    const floor = lerp(path[2], TERRACOTTA, 0.25 * noise(x, y));
    return lerp(floor, lerp(lerp(ground[2], TERRACOTTA, 0.3), PALM, crown), grove);
  },
  // Lit ledges along the borders between dead domains.
  3: (x, y) => {
    const c = cells(x / 5.6, y / 5.6);
    const floor = lerp(DOMAINS[c.id > 0.5 ? 1 : 0], ground[3], 0.55 * noise(x * 1.8, y * 1.8));
    return lerp(path[3], floor, step(0.05, 0.17, c.edge));
  },
  // A plain under water, with islands of heath.
  4: (x, y) => {
    const h = rough(x / 3.6, y / 3.6);
    const water = lerp(ground[4], FOAM, 0.5 * step(0.55, 0.75, noise(x / 3, y * 1.4)));
    return h > 0.6 ? lerp(HEATH, path[4], step(0.6, 0.75, h)) : lerp(water, HEATH, step(0.56, 0.6, h));
  },
  // Pale ice, broken by leads of melt water, with its lattice of vortices.
  5: (x, y) => {
    const c = cells(x / 7.5 + 0.35 * noise(x / 3, y / 3), y / 7.5);
    const ice = lerp(path[5], FLOE, noise(x / 2.6, y / 2.6));
    const odd = Math.floor(y / 2.4) & 1;
    const pit = Math.hypot((((x / 2.8 + odd * 0.5) % 1) - 0.5) * 2.8, (((y / 2.4) % 1) - 0.5) * 2.4);
    const sheet = pit < 0.75 ? lerp(TRAPPED, ground[5], step(0.15, 0.55, pit)) : ice;
    return lerp(ground[5], sheet, step(0.05, 0.13, c.edge));
  },
  // Checkered rock, a beach of shingle, and the open sea.
  6: (x, y) => {
    const h = rough(x / 7 + 8, y / 7);
    const flip = noise(x / 5 + 3, y / 5 + 60) > 0.5 ? 1 : 0;
    const rock = ROCK[(Math.floor(x / 1.3) + Math.floor(y / 1.3) + flip) & 1];
    const swell = step(0.62, 0.8, noise(x / 2.4 + y / 3, y * 1.3));
    const sea = lerp(SEA[0], SEA[1], swell);
    const beach = lerp(path[6], ROCK[1], noise(x * 3, y * 3));
    if (h > 0.56) return lerp(beach, rock, step(0.56, 0.6, h));
    return lerp(sea, beach, step(0.44, 0.49, h));
  },
  // Banded rock, dropping in steps to the bottom of the canyon.
  7: (x, y) => {
    const h = rough(x / 9, y / 9 + 12) + 0.06 * noise(x, y);
    const band = (h * 13) % 1;
    const wall = lerp(STRATA[Math.floor(h * 13) % 2], STRATA[2], 0.3 * band);
    if (h > 0.55) return lerp(wall, path[7], step(0.55, 0.58, h));
    return lerp(ground[7], wall, step(0.33, 0.42, h));
  },
  // Still lakes with the evening sky in them, between grass and spruce.
  8: (x, y) => {
    const h = rough(x / 4.6 + 20, y / 4.6);
    const water = lerp(DUSK[0], DUSK[1], noise(x / 6, y / 2.2));
    const shore = lerp(path[8], SPRUCE, step(0.5, 0.62, rough(x * 0.9, y * 0.9 + 7)));
    return lerp(water, shore, step(0.45, 0.5, h));
  },
  // Plates of crust on lava, and plains of scorched clay.
  9: (x, y) => {
    const c = cells(x / 3.8 + 0.4 * noise(x / 2, y / 2), y / 3.8);
    const plain = step(0.5, 0.62, rough(x / 8 + 2, y / 8 + 2));
    const plate = lerp(lerp(CRUST, ground[9], 0.35 * noise(x, y)), path[9], plain);
    return lerp(lerp(LAVA[1], LAVA[0], step(0, 0.1, c.edge)), plate, step(0.07 - 0.05 * plain, 0.24 - 0.12 * plain, c.edge));
  },
  // The pale floor, and round it black ground that carries the network.
  10: (x, y) => {
    const c = cells(x / 4.2, y / 4.2);
    const net = Math.max(1 - step(0.02, 0.09, c.edge), 1 - step(0.06, 0.16, c.near));
    const floor = step(0.58, 0.63, rough(x / 7 + 30, y / 7));
    return lerp(lerp(NIGHT, NET, 0.85 * net), path[10], floor);
  },
};

// The large lakes, each the water of the world it lies in.
const WATER: Rgb[] = [0, 0x6db3e4, 0x4fa3c8, 0x6fa6b8, 0x1b2a5e, 0x1f4a62, 0x2a62ac, 0x5f93a8, 0xc48fa4, 0xf0701e, 0x060310].map(rgb);

// Mist over what has not been seen.
const MIST = [C(0x39415a), C(0x6b7592)];

// Another light over the same country, for a second road through it. `name` tells its
// pictures from the others, `land` gives a colour of the ground of a world its colour in
// that light, and `shine` is how bright the ground is at a point.
export interface CountryLook {
  name: string;
  land: (world: number, r: number, g: number, b: number) => Rgb;
  shine: (x: number, y: number) => number;
  water: (world: number) => Rgb;
  mist: Rgb[];
  shore: string;
  coast: string;
  // The road between the worlds, the ring round a marker, and the marker itself.
  road: number;
  ring: number;
  marker: (world: number) => number;
}

type Pen = CanvasRenderingContext2D | Path2D;
function trace(pen: Pen, ring: number[]) {
  pen.moveTo(ring[0], ring[1]);
  for (let i = 2; i < ring.length; i += 2) pen.lineTo(ring[i], ring[i + 1]);
  pen.closePath();
}
// The same outline with its corners rounded off, for water.
function traceRound(pen: Pen, ring: number[]) {
  const n = ring.length;
  const at = (i: number) => [ring[i % n], ring[(i + 1) % n]];
  const mid = (i: number) => [(at(i)[0] + at(i + 2)[0]) / 2, (at(i)[1] + at(i + 2)[1]) / 2];
  pen.moveTo(mid(0)[0], mid(0)[1]);
  for (let i = 2; i <= n; i += 2) pen.quadraticCurveTo(at(i)[0], at(i)[1], mid(i)[0], mid(i)[1]);
  pen.closePath();
}

// Points per native pixel at which the ground is worked out. The coast and the
// lakes are cut at the canvas's own resolution.
const FINE = 3;
let shares: { at: number; w: Shares }[] | null = null;
let lands: Uint8ClampedArray | null = null;

// The ground everywhere on land, all ten worlds of it, worked out once.
function groundImage(): { data: Uint8ClampedArray; shares: { at: number; w: Shares }[] } {
  if (lands && shares) return { data: lands, shares };
  const [w, h] = [NATIVE_W * FINE, NATIVE_H * FINE];
  const mask = document.createElement('canvas');
  [mask.width, mask.height] = [w, h];
  const m = mask.getContext('2d', { willReadFrequently: true })!;
  m.scale(FINE, FINE);
  m.beginPath();
  trace(m, FINLAND_COAST);
  FINLAND_ISLANDS.forEach((ring) => trace(m, ring));
  m.lineWidth = 2;
  m.fill();
  m.stroke();
  const inside = m.getImageData(0, 0, w, h).data;
  const data = new Uint8ClampedArray(w * h * 4);
  const list: { at: number; w: Shares }[] = [];
  const blocks: Shares[] = [];
  const light = new Float32Array(w * h);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const at = 4 * (j * w + i);
      if (!inside[at + 3]) continue;
      const [x, y] = [i / FINE, j / FINE];
      // Which worlds share the ground, and how the light falls, change slowly:
      // worked out once for every two by two points.
      const block = (j >> 1) * w + (i >> 1);
      const here = (blocks[block] ??= worldsAt(x, y));
      let [r, g, b] = [0, 0, 0];
      for (const { world, share } of here) {
        const c = LAND[world](x, y);
        r += c[0] * share;
        g += c[1] * share;
        b += c[2] * share;
      }
      // One low relief under all of it, lit from the upper left.
      const lit = (light[block] ||= 1 + 1.1 * (rough(x / 5, y / 5) - rough((x + 0.9) / 5, (y + 0.9) / 5)));
      data[at] = r * lit;
      data[at + 1] = g * lit;
      data[at + 2] = b * lit;
      data[at + 3] = 255;
      list.push({ at, w: here });
    }
  }
  lands = data;
  shares = list;
  return { data, shares: list };
}

// The same ground in another light, worked out once for each.
const relit = new Map<string, Uint8ClampedArray>();
function groundIn(look: CountryLook | undefined): { data: Uint8ClampedArray; shares: { at: number; w: Shares }[] } {
  const ground = groundImage();
  if (!look) return ground;
  let data = relit.get(look.name);
  if (!data) {
    data = new Uint8ClampedArray(ground.data);
    const w = NATIVE_W * FINE;
    for (const { at, w: here } of ground.shares) {
      const shine = look.shine(((at / 4) % w) / FINE, Math.floor(at / 4 / w) / FINE);
      const [r, g, b] = [ground.data[at], ground.data[at + 1], ground.data[at + 2]];
      const sum = [0, 0, 0];
      for (const { world, share } of here) {
        const c = look.land(world, r, g, b);
        for (let k = 0; k < 3; k++) sum[k] += c[k] * share;
      }
      for (let k = 0; k < 3; k++) data[at + k] = sum[k] * shine;
    }
    relit.set(look.name, data);
  }
  return { data, shares: ground.shares };
}

// Paints the country on a canvas of `scale` pixels to the native one.
export function paintCountry(ctx: CanvasRenderingContext2D, scale: number, discovered: Set<number>, look?: CountryLook) {
  const mists = look?.mist ?? MIST;
  const water = (world: number) => look?.water(world) ?? WATER[world];
  const [w, h] = [NATIVE_W * FINE, NATIVE_H * FINE];
  const { data, shares: list } = groundIn(look);
  const sheet = document.createElement('canvas');
  [sheet.width, sheet.height] = [w, h];
  const on = sheet.getContext('2d', { willReadFrequently: true })!;
  const seen = new Uint8ClampedArray(data);
  const known = (here: Shares) => here.reduce((s, o) => s + (discovered.has(o.world) ? o.share : 0), 0);
  if (discovered.size < 10) {
    for (const { at, w: here } of list) {
      const hidden = 1 - known(here);
      if (hidden < 0.01) continue;
      const [x, y] = [((at / 4) % w) / FINE, Math.floor(at / 4 / w) / FINE];
      const mist = lerp(mists[0], mists[1], step(0.3, 0.8, rough(x / 9, y / 6)));
      for (let k = 0; k < 3; k++) seen[at + k] += (mist[k] - seen[at + k]) * hidden;
    }
  }
  on.putImageData(new ImageData(seen, w, h), 0, 0);

  ctx.save();
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  const coast = new Path2D();
  trace(coast, FINLAND_COAST);
  FINLAND_ISLANDS.forEach((ring) => trace(coast, ring));
  ctx.save();
  ctx.clip(coast);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sheet, 0, 0, NATIVE_W, NATIVE_H);
  for (const ring of FINLAND_LAKES) {
    const lake = new Path2D();
    traceRound(lake, ring);
    let [x, y] = [0, 0];
    for (let i = 0; i < ring.length; i += 2) {
      x += (2 * ring[i]) / ring.length;
      y += (2 * ring[i + 1]) / ring.length;
    }
    // From one side of the lake to the other, since the largest of them lie
    // in more than one world.
    const reach = Math.max(...ring.map((v, i) => Math.abs(v - (i % 2 ? y : x))));
    const across = ctx.createLinearGradient(x - reach, y, x + reach, y);
    for (let t = 0; t <= 1; t += 0.25) {
      const here = worldsAt(x + (2 * t - 1) * reach, y);
      const c = here.reduce<Rgb>((s, o) => [0, 1, 2].map((k) => s[k] + water(o.world)[k] * o.share) as Rgb, [0, 0, 0]);
      const show = lerp(mists[0], c, known(here));
      across.addColorStop(t, `rgb(${show.map(Math.round).join()})`);
    }
    ctx.fillStyle = across;
    ctx.fill(lake);
    ctx.strokeStyle = 'rgba(10,16,30,0.45)';
    ctx.lineWidth = 0.28;
    ctx.stroke(lake);
  }
  // The shore: a light strand inside the coast.
  ctx.strokeStyle = look?.shore ?? 'rgba(244,236,206,0.4)';
  ctx.lineWidth = 1.1;
  ctx.stroke(coast);
  ctx.restore();
  ctx.strokeStyle = look?.coast ?? '#1a2438';
  ctx.lineWidth = 0.4;
  ctx.stroke(coast);
  ctx.restore();
}
