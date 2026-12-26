import { ANATOMY, GOLEM_BOTTOM, GOLEM_HALF_W, GOLEM_TOP, PART_NAMES, type Ball, type Growth, type Light, type PartName } from './anatomy';
import type { GolemLook } from './looks';

// The golem's sculptor: turns the anatomy (anatomy.ts) and one material's
// look (looks.ts) into finished pixels, on the CPU, with no Phaser in it.
//
// Every mass of the body is broken into grains and every grain is a convex
// solid, a set of planes. Seen straight on, the front of a convex solid is at
// each pixel the lowest of its front planes, so a grain is painted by a few
// linear functions per pixel, and a depth buffer fuses them all: where two
// solids meet, their true line of intersection is what shows. With depth and
// a normal at every pixel the light is one computation for the whole figure:
// one key light, its cast shadow, the occlusion in the creases, and the rim
// of the world the golem stands in.
//
// Coordinates are units of the golem's `size`, x right, y down, z toward the
// viewer. Colours are squared before any light touches them and rooted at
// the end, a cheap stand-in for the display's own curve.

export interface SculptedPart {
  name: PartName;
  // The part's box in units of `size`, from the golem's centre.
  x: number;
  y: number;
  w: number;
  h: number;
  px: number;
  py: number;
  base: Uint8ClampedArray;
  glow: Uint8ClampedArray;
}

type Rgb = [number, number, number];
type Vec = [number, number, number];
type Mat = [number, number, number, number, number, number, number, number, number];

// How many samples a texel is averaged from, along each side.
const SAMPLES = 2;

const lin = (c: number): Rgb => {
  const f = (v: number) => (v / 255) ** 2;
  return [f((c >> 16) & 255), f((c >> 8) & 255), f(c & 255)];
};
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const unit = (v: Vec): Vec => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

function rng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A rotation from three angles; `spread` scales a random one down to a jitter.
function rotation(ax: number, ay: number, az: number): Mat {
  const [sx, cx, sy, cy, sz, cz] = [Math.sin(ax), Math.cos(ax), Math.sin(ay), Math.cos(ay), Math.sin(az), Math.cos(az)];
  return [cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx, sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx, -sy, cy * sx, cy * cx];
}
const turn = (m: Mat, v: Vec): Vec => [
  m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
  m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
  m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
];

// The face normals of each habit, with the distance of each face from the
// centre of a crystal of unit size. The last axis of a habit is its c axis,
// which a growth points along the way it grew.
interface Face {
  n: Vec;
  d: number;
}
const ringFaces = (count: number, tilt: number, d: number, phase = 0): Face[] =>
  Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 + phase;
    return { n: unit([Math.cos(a) * Math.cos(tilt), Math.sin(a) * Math.cos(tilt), Math.sin(tilt)]), d };
  });
const flip = (f: Face[]): Face[] => f.map(({ n, d }) => ({ n: [n[0], n[1], -n[2]] as Vec, d }));
const S3 = 1 / Math.sqrt(3);
const CUBE: Face[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((n) => ({ n: n as Vec, d: 0.62 }));
const OCTA: Face[] = [-1, 1].flatMap((a) => [-1, 1].flatMap((b) => [-1, 1].map((c) => ({ n: [a * S3, b * S3, c * S3] as Vec, d: 0.56 }))));
export const HABITS: Record<string, Face[]> = {
  cubic: [...CUBE, ...OCTA.map(({ n }) => ({ n, d: 0.9 }))],
  octahedral: [...OCTA, ...CUBE.map(({ n }) => ({ n, d: 0.84 }))],
  // A hexagonal column under a six-sided termination, quartz's own.
  prism: [...ringFaces(6, 0, 0.4), ...ringFaces(6, 0.9, 0.78), ...flip(ringFaces(6, 0.9, 0.78))],
  tetragonal: [...ringFaces(4, 0, 0.42), ...ringFaces(4, 0.82, 0.78), ...flip(ringFaces(4, 0.82, 0.78))],
  // Three pairs of faces a little off the right angle.
  rhombohedral: [...ringFaces(3, 0.36, 0.52), ...ringFaces(3, 0.36, 0.52).map(({ n, d }) => ({ n: [-n[0], -n[1], -n[2]] as Vec, d }))],
  layer: [...ringFaces(6, 0.08, 0.7), { n: [0, 0, 1], d: 0.24 }, { n: [0, 0, -1], d: 0.24 }],
  shard: [...ringFaces(5, 0.12, 0.34), ...ringFaces(4, 0.72, 0.62, 0.4), ...flip(ringFaces(3, 0.6, 0.6, 0.2))],
};

// A hull's support function: how far it reaches along `n`. The hull of a few
// ellipsoids is every limb and block of the body.
function reach(balls: Ball[], n: Vec): number {
  let best = -Infinity;
  for (const b of balls) {
    const e = Math.hypot(n[0] * b.rx, n[1] * b.ry, n[2] * b.rz);
    const box = Math.abs(n[0]) * b.rx + Math.abs(n[1]) * b.ry + Math.abs(n[2]) * b.rz;
    const r = n[0] * b.x + n[1] * b.y + n[2] * b.z + e + (box - e) * b.square;
    if (r > best) best = r;
  }
  return best;
}

// What the pixels remember of a facet: its normal and the grain it is on.
interface Facets {
  n: number[];
  grain: number[];
}
interface Grain {
  // The mass's own value: grains cool in different orientations, so each
  // returns a little more or less of the same light.
  value: number;
  tint: number;
  // The three axes of the grain's own lattice, for whatever its material draws on
  // its faces, and the point they are measured from.
  a: Vec;
  b: Vec;
  c: Vec;
  o: Vec;
  // 0 a grain, 1 the matrix glowing between the grains, 2 an eye, 3 the heart.
  kind: number;
  seed: number;
  // How hot the light in this body is, 0 to 1.
  heat: number;
}

interface Buffer {
  x0: number;
  y0: number;
  w: number;
  h: number;
  z: Float32Array;
  f: Int32Array;
  // The facet across the nearest edge, and the distance to it in pixels.
  f2: Int32Array;
  e: Float32Array;
}

type Box = [number, number, number, number];
interface Solid {
  planes: { n: Vec; d: number }[];
  // Where it is on screen, for a solid with too many planes to work it out.
  box?: Box;
  grain: Grain;
}

// The solid's box on screen, from its corners.
function boxOf(planes: { n: Vec; d: number }[]): Box | null {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  const k = planes.length;
  for (let i = 0; i < k; i++) {
    const p = planes[i];
    for (let j = i + 1; j < k; j++) {
      const q = planes[j];
      // The line the two planes meet in, from its point nearest the origin,
      // cut down by every other plane to the edge the solid has there.
      const cx = p.n[1] * q.n[2] - p.n[2] * q.n[1];
      const cy = p.n[2] * q.n[0] - p.n[0] * q.n[2];
      const cz = p.n[0] * q.n[1] - p.n[1] * q.n[0];
      const cc = cx * cx + cy * cy + cz * cz;
      if (cc < 1e-10) continue;
      const ox = (p.d * (q.n[1] * cz - q.n[2] * cy) + q.d * (cy * p.n[2] - cz * p.n[1])) / cc;
      const oy = (p.d * (q.n[2] * cx - q.n[0] * cz) + q.d * (cz * p.n[0] - cx * p.n[2])) / cc;
      const oz = (p.d * (q.n[0] * cy - q.n[1] * cx) + q.d * (cx * p.n[1] - cy * p.n[0])) / cc;
      let from = -Infinity;
      let to = Infinity;
      for (let m = 0; m < k && from <= to; m++) {
        if (m === i || m === j) continue;
        const s = planes[m];
        const along = s.n[0] * cx + s.n[1] * cy + s.n[2] * cz;
        const room = s.d + 1e-4 - (s.n[0] * ox + s.n[1] * oy + s.n[2] * oz);
        if (along > 1e-9) to = Math.min(to, room / along);
        else if (along < -1e-9) from = Math.max(from, room / along);
        else if (room < 0) to = -Infinity;
      }
      if (from > to || !Number.isFinite(from) || !Number.isFinite(to)) continue;
      x0 = Math.min(x0, ox + from * cx, ox + to * cx);
      x1 = Math.max(x1, ox + from * cx, ox + to * cx);
      y0 = Math.min(y0, oy + from * cy, oy + to * cy);
      y1 = Math.max(y1, oy + from * cy, oy + to * cy);
    }
  }
  return x1 > x0 ? [x0, y0, x1, y1] : null;
}

function paintSolid(buf: Buffer, solid: Solid, facets: Facets, grains: Grain[], scale: number, ox: number, oy: number) {
  const box = solid.box ?? boxOf(solid.planes);
  if (!box) return;
  const g = grains.push(solid.grain) - 1;
  const first = facets.grain.length;
  // Front planes as z = c + ax*px + ay*py, over pixels.
  const front = new Float64Array(solid.planes.length * 3);
  const back = new Float64Array(solid.planes.length * 3);
  let nf = 0;
  let nb = 0;
  for (const { n, d } of solid.planes) {
    const nz = Math.abs(n[2]) < 1e-4 ? 1e-4 : n[2];
    const facing = nz > 0;
    const into = facing ? front : back;
    const at = (facing ? nf++ : nb++) * 3;
    into[at] = d / nz;
    into[at + 1] = -n[0] / nz / scale;
    into[at + 2] = -n[1] / nz / scale;
    if (facing) {
      facets.n.push(n[0], n[1], n[2]);
      facets.grain.push(g);
    }
  }
  const px0 = Math.max(0, Math.floor(box[0] * scale + ox) - buf.x0);
  const px1 = Math.min(buf.w - 1, Math.ceil(box[2] * scale + ox) - buf.x0);
  const py0 = Math.max(0, Math.floor(box[1] * scale + oy) - buf.y0);
  const py1 = Math.min(buf.h - 1, Math.ceil(box[3] * scale + oy) - buf.y0);
  for (let j = py0; j <= py1; j++) {
    const y = j + buf.y0 - oy + 0.5;
    for (let i = px0; i <= px1; i++) {
      const x = i + buf.x0 - ox + 0.5;
      const at = j * buf.w + i;
      const floor = buf.z[at];
      let z1 = Infinity;
      let z2 = Infinity;
      let k1 = 0;
      let k2 = 0;
      let k = 0;
      for (; k < nf; k++) {
        const z = front[k * 3] + front[k * 3 + 1] * x + front[k * 3 + 2] * y;
        if (z < z1) {
          z2 = z1;
          k2 = k1;
          z1 = z;
          k1 = k;
          if (z <= floor) break;
        } else if (z < z2) {
          z2 = z;
          k2 = k;
        }
      }
      if (k < nf) continue;
      let out = false;
      for (let m = 0; m < nb; m++) {
        if (back[m * 3] + back[m * 3 + 1] * x + back[m * 3 + 2] * y > z1) {
          out = true;
          break;
        }
      }
      if (out) continue;
      buf.z[at] = z1;
      buf.f[at] = first + k1;
      buf.f2[at] = first + k2;
      const dx = front[k2 * 3 + 1] - front[k1 * 3 + 1];
      const dy = front[k2 * 3 + 2] - front[k1 * 3 + 2];
      buf.e[at] = (z2 - z1) / (Math.hypot(dx, dy) || 1);
    }
  }
}

// One mass of the body, broken into grains. The grains are the Voronoi cells
// of points spread through it, each cut back a little from its neighbours, so
// a thin gap runs along every boundary, and behind the gaps stands the mass's
// own core, which is the light in the seams. What closes a grain on the
// outside is its material's own habit in the grain's own orientation, held to
// the mass's shape.
function breakMass(balls: Ball[], count: number, look: GolemLook, rand: () => number, heat: number, cut?: { n: Vec; d: number }): Solid[] {
  const around = (total: number): Vec[] => {
    const spin = rand() * 6;
    return Array.from({ length: total }, (_, i) => {
      const y = 1 - (2 * (i + 0.5)) / total;
      const r = Math.sqrt(1 - y * y);
      const a = i * 2.39996 + spin;
      return unit([Math.cos(a) * r + (rand() - 0.5) * 0.25, y + (rand() - 0.5) * 0.25, Math.sin(a) * r + (rand() - 0.5) * 0.25]);
    });
  };
  const dirs = around(26);
  const hull = dirs.map((n) => ({ n, d: reach(balls, n) }));
  if (cut) hull.push(cut);
  const inside = (p: Vec) => hull.every(({ n, d }) => n[0] * p[0] + n[1] * p[1] + n[2] * p[2] < d);
  const lo: Vec = [-reach(balls, [-1, 0, 0]), -reach(balls, [0, -1, 0]), -reach(balls, [0, 0, -1])];
  const hi: Vec = [reach(balls, [1, 0, 0]), reach(balls, [0, 1, 0]), reach(balls, [0, 0, 1])];
  const seeds: Vec[] = [];
  for (let i = 0; i < count; i++) {
    let best: Vec | null = null;
    let far = -1;
    for (let t = 0; t < 24; t++) {
      // Mostly in the half that faces the viewer.
      const p: Vec = [lo[0] + rand() * (hi[0] - lo[0]), lo[1] + rand() * (hi[1] - lo[1]), lo[2] + (0.4 + 0.55 * rand()) * (hi[2] - lo[2])];
      if (!inside(p)) continue;
      let near = 9;
      for (const s of seeds) near = Math.min(near, Math.hypot(p[0] - s[0], p[1] - s[1], (p[2] - s[2]) * 0.8));
      if (near > far) {
        far = near;
        best = p;
      }
    }
    if (best) seeds.push(best);
  }
  const solids: Solid[] = [];
  const mid: Vec = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
  const back = { n: [0, 0, -1] as Vec, d: -lo[2] };
  const faces = HABITS[look.habit];
  const sides = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).map(([x, y]) => {
    const n = unit([x + (rand() - 0.5) * 0.7 * Math.abs(y), y + (rand() - 0.5) * 0.7 * Math.abs(x), 0.2]);
    return { n, d: reach(balls, n) + 0.02 };
  });
  const box: Box = [lo[0], lo[1], hi[0], hi[1]];
  for (const s of seeds) {
    const r = rotation((rand() - 0.5) * look.disorder, (rand() - 0.5) * look.disorder, (rand() - 0.5) * look.disorder);
    const proud = 1 + (rand() - 0.5) * look.relief;
    const outer: { n: Vec; d: number }[] = [];
    // Measured from the mass's middle, so a proud grain grows outward.
    const hold = (n: Vec, k: number) => {
      const m = n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2];
      outer.push({ n, d: m + (reach(balls, n) - m) * k });
    };
    for (const n of dirs) hold(n, proud);
    for (const { n } of faces) hold(turn(r, n), proud * look.facetDepth);
    const from = (p: { n: Vec; d: number }) => p.d - (p.n[0] * s[0] + p.n[1] * s[1] + p.n[2] * s[2]);
    outer.sort((p, q) => from(p) - from(q));
    // Only the faces near this grain can close it. The four sides of the mass
    // stay in, so a grain its own faces leave open ends there.
    const planes = seeds.length > 2 ? outer.slice(0, 16).concat(sides) : outer;
    const cuts: { n: Vec; d: number }[] = [];
    for (const o of seeds) {
      if (o === s) continue;
      const gap = Math.hypot(o[0] - s[0], o[1] - s[1], o[2] - s[2]);
      const n: Vec = [(o[0] - s[0]) / gap, (o[1] - s[1]) / gap, (o[2] - s[2]) / gap];
      cuts.push({ n, d: n[0] * s[0] + n[1] * s[1] + n[2] * s[2] + gap / 2 - look.seamWidth * (0.55 + rand() * 0.9) });
    }
    cuts.sort((p, q) => from(p) - from(q));
    planes.push(...cuts.slice(0, 9), back);
    if (cut) planes.push(cut);
    solids.push({
      planes,
      box: seeds.length > 2 ? undefined : box,
      grain: {
        value: 1 + (rand() - 0.5) * 2 * look.grainContrast,
        tint: rand() - 0.5,
        a: turn(r, [1, 0, 0]),
        b: turn(r, [0, 1, 0]),
        c: turn(r, [0, 0, 1]),
        o: s,
        kind: 0,
        seed: (rand() * 65536) | 0,
        heat: 0,
      },
    });
  }
  // The core behind the gaps, rounder than the grains so that none of its
  // corners comes through one of their faces.
  solids.push({
    planes: [
      ...dirs.concat(around(40)).map((n) => {
        const m = n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2];
        return { n, d: m + (reach(balls, n) - m) * look.coreDepth };
      }),
      ...(cut ? [{ n: cut.n, d: cut.d - 0.03 }] : []),
    ],
    box,
    grain: { value: 1, tint: 0, a: [1, 0, 0], b: [0, 1, 0], c: [0, 0, 1], o: mid, kind: 1, seed: (rand() * 65536) | 0, heat },
  });
  return solids;
}

// A free-standing crystal of the material's own habit, growing out of the
// body along `dir`. Layered compounds grow as a book of offset plates.
function growCrystal(g: Growth, look: GolemLook, rand: () => number): Solid[] {
  const c = unit(g.dir);
  const spin = rand() * 6;
  const side = unit(Math.abs(c[1]) > 0.9 ? [1, 0, 0] : [c[2], 0, -c[0]]);
  const up: Vec = [c[1] * side[2] - c[2] * side[1], c[2] * side[0] - c[0] * side[2], c[0] * side[1] - c[1] * side[0]];
  const a: Vec = [0, 1, 2].map((i) => side[i] * Math.cos(spin) + up[i] * Math.sin(spin)) as Vec;
  const b: Vec = [c[1] * a[2] - c[2] * a[1], c[2] * a[0] - c[0] * a[2], c[0] * a[1] - c[1] * a[0]];
  const place = (n: Vec): Vec => [0, 1, 2].map((i) => a[i] * n[0] + b[i] * n[1] + c[i] * n[2]) as Vec;
  const habit = look.growth ?? look.habit;
  const one = (o: Vec, size: number, stretch: number): Solid => ({
    planes: HABITS[habit].map(({ n, d }) => {
      // Stretched along c: the plane of a scaled solid.
      const m = unit([n[0], n[1], n[2] / stretch]);
      const w = place(m);
      const k = (d * size * (0.9 + rand() * 0.2)) / Math.hypot(n[0], n[1], n[2] / stretch);
      return { n: w, d: k + w[0] * o[0] + w[1] * o[1] + w[2] * o[2] };
    }),
    grain: { value: 1.06 + (rand() - 0.5) * 1.4 * look.grainContrast, tint: rand() - 0.5, a, b, c, o, kind: 0, seed: (rand() * 65536) | 0, heat: 0 },
  });
  if (habit !== 'layer') return [one([g.x, g.y, g.z], g.size, look.growthStretch)];
  // A book: the plates lie across the direction they lean in.
  const plates: Solid[] = [];
  const lay = 4;
  for (let i = 0; i < lay; i++) {
    const t = (i / (lay - 1) - 0.5) * g.size * 1.1;
    const slip = (rand() - 0.5) * g.size * 0.5;
    plates.push(one([g.x + a[0] * slip + c[0] * t, g.y + a[1] * slip + c[1] * t, g.z + a[2] * slip + c[2] * t], g.size * (0.86 + rand() * 0.24), 0.52));
  }
  return plates;
}

// A cheap repeating noise on the faces: value noise over a hashed lattice.
function hash3(x: number, y: number, z: number): number {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(z, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}
function noise3(x: number, y: number, z: number): number {
  const [ix, iy, iz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [fx, fy, fz] = [x - ix, y - iy, z - iz];
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const w = fz * fz * (3 - 2 * fz);
  const mix = (a: number, b: number, t: number) => a + (b - a) * t;
  return mix(
    mix(mix(hash3(ix, iy, iz), hash3(ix + 1, iy, iz), u), mix(hash3(ix, iy + 1, iz), hash3(ix + 1, iy + 1, iz), u), v),
    mix(mix(hash3(ix, iy, iz + 1), hash3(ix + 1, iy, iz + 1), u), mix(hash3(ix, iy + 1, iz + 1), hash3(ix + 1, iy + 1, iz + 1), u), v),
    w
  );
}

// Back to the display's curve, with a shoulder instead of a clip, so a lit
// face keeps its colour.
function tone(m: number): number {
  return 255 * Math.sqrt(m < 0.6 ? m : 0.6 + 0.4 * (1 - Math.exp(-(m - 0.6) / 0.4)));
}

const KEY = unit([-0.52, -0.66, 0.6]);
const HALF = unit([KEY[0], KEY[1], KEY[2] + 1]);

// The whole figure at `texels` texels per unit of size, each part apart.
export function sculptGolem(look: GolemLook, texels: number): SculptedPart[] {
  const rand = rng(look.seed);
  const scale = texels * SAMPLES;
  const pad = 0.06;
  const fullW = Math.ceil((GOLEM_HALF_W + pad) * 2 * texels) * SAMPLES;
  const fullH = Math.ceil((GOLEM_TOP + GOLEM_BOTTOM + pad * 2) * texels) * SAMPLES;
  const ox = fullW / 2;
  const oy = Math.round((GOLEM_TOP + pad) * texels) * SAMPLES;
  const facets: Facets = { n: [], grain: [] };
  const grains: Grain[] = [];

  const buffers = PART_NAMES.map((name) => {
    const part = ANATOMY[name];
    const snap = (v: number, up: boolean) => (up ? Math.ceil(v / SAMPLES) : Math.floor(v / SAMPLES)) * SAMPLES;
    const [bx0, by0, bx1, by1] = part.box;
    const x0 = Math.max(0, snap(bx0 * scale + ox, false));
    const y0 = Math.max(0, snap(by0 * scale + oy, false));
    const w = Math.min(fullW, snap(bx1 * scale + ox, true)) - x0;
    const h = Math.min(fullH, snap(by1 * scale + oy, true)) - y0;
    const buf: Buffer = {
      x0,
      y0,
      w,
      h,
      z: new Float32Array(w * h).fill(-9),
      f: new Int32Array(w * h).fill(-1),
      f2: new Int32Array(w * h),
      e: new Float32Array(w * h),
    };
    const add = (s: Solid) => paintSolid(buf, s, facets, grains, scale, ox, oy);
    for (const mass of part.masses) breakMass(mass.balls, mass.grains, look, rand, mass.heat ?? 0.6, mass.cut).forEach(add);
    for (const g of part.growths) if (rand() < look.growths) growCrystal(g, look, rand).forEach(add);
    for (const l of part.lights) for (const solid of l.eye ? [eyeSolid(l)] : heartSolids(l, look, rand)) add(solid);
    return buf;
  });

  // The figure's depth at one sample per texel, which the shadow and the
  // occlusion are read from.
  const cw = fullW / SAMPLES;
  const ch = fullH / SAMPLES;
  const depth = new Float32Array(cw * ch).fill(-9);
  for (const b of buffers) {
    for (let j = 0; j < b.h; j += SAMPLES) {
      for (let i = 0; i < b.w; i += SAMPLES) {
        const at = ((j + b.y0) / SAMPLES) * cw + (i + b.x0) / SAMPLES;
        const z = b.z[j * b.w + i];
        if (z > depth[at]) depth[at] = z;
      }
    }
  }

  return buffers.map((b, i) => shadePart(PART_NAMES[i], b, look, facets, grains, depth, cw, ch, texels, ox, oy));
}

// The heart: one crystal of the body's own habit, lit through.
function heartSolids(l: Light, look: GolemLook, rand: () => number): Solid[] {
  const grown = growCrystal({ ...l, dir: [0.1, -1, 0.25] }, { ...look, growth: look.habit, growthStretch: 1 }, rand);
  return grown.map(({ planes, grain }) => ({ planes, grain: { ...grain, kind: 3 } }));
}

// A slanted slit, higher at its outer end.
function eyeSolid({ x, y, z, size }: Light): Solid {
  const s = Math.sign(x) || 1;
  const m = rotation(0, 0, -s * 0.34);
  const faces: Face[] = [
    { n: [s, 0, 0], d: size },
    { n: [-s, 0.4, 0], d: size * 0.85 },
    { n: [0, 1, 0.15], d: size * 0.28 },
    { n: [0, -1, 0.15], d: size * 0.24 },
    { n: [0, 0, 1], d: size * 0.5 },
    { n: [0, 0, -1], d: size },
  ];
  return {
    planes: faces.map(({ n, d }) => {
      const w = turn(m, unit(n));
      return { n: w, d: d + w[0] * x + w[1] * y + w[2] * z };
    }),
    grain: { value: 1, tint: 0, a: [1, 0, 0], b: [0, 1, 0], c: [0, 0, 1], o: [x, y, z], kind: 2, seed: 0, heat: 1 },
  };
}

function shadePart(
  name: PartName,
  b: Buffer,
  look: GolemLook,
  facets: Facets,
  grains: Grain[],
  depth: Float32Array,
  cw: number,
  ch: number,
  texels: number,
  ox: number,
  oy: number
): SculptedPart {
  const w = b.w / SAMPLES;
  const h = b.h / SAMPLES;
  const base = new Uint8ClampedArray(w * h * 4);
  const heat = new Float32Array(w * h * 3);
  const scale = texels * SAMPLES;

  const body = lin(look.color).map((v, i) => (v + (lin(look.stone)[i] - v) * look.stoneMix) * look.albedo) as Rgb;
  const tint = lin(look.accent);
  const seam = lin(look.seam);
  const eye = lin(look.eye);
  const key: Rgb = lin(look.keyLight).map((v) => 0.5 * v + 0.5) as Rgb;
  const sky = lin(look.skyLight);
  const rim = lin(look.rim);
  const rimDir = unit(look.rimFrom === 'below' ? [0.25, 0.9, -0.25] : [0.72, -0.42, -0.4]);

  // Occlusion ring: near offsets for the creases, far ones for the masses.
  const ring: number[] = [];
  for (const [r, count] of [[0.035, 6], [0.11, 8]] as const) {
    for (let i = 0; i < count; i++) {
      const a = ((i + 0.3) / count) * Math.PI * 2;
      ring.push(Math.round(Math.cos(a) * r * texels), Math.round(Math.sin(a) * r * texels), r);
    }
  }
  const stepLen = Math.max(1, texels * 0.022);
  const lx = (KEY[0] / Math.hypot(KEY[0], KEY[1])) * stepLen;
  const ly = (KEY[1] / Math.hypot(KEY[0], KEY[1])) * stepLen;
  const rise = ((KEY[2] / Math.hypot(KEY[0], KEY[1])) * stepLen) / texels;

  const samples = SAMPLES * SAMPLES;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const cx = i + b.x0 / SAMPLES;
      const cy = j + b.y0 / SAMPLES;
      let r = 0;
      let g = 0;
      let bl = 0;
      let hits = 0;
      let hr = 0;
      let hg = 0;
      let hb = 0;
      let lit = -1;
      let open = 1;
      // Inside a facet one sample stands for the whole texel; only a texel
      // with an edge in it is worked out sample by sample.
      const first = j * SAMPLES * b.w + i * SAMPLES;
      const f0 = b.f[first];
      const whole = b.f[first + 1] === f0 && b.f[first + b.w] === f0 && b.f[first + b.w + 1] === f0;
      if (whole && f0 < 0) continue;
      for (let s = 0; s < (whole ? 1 : samples); s++) {
        const px = i * SAMPLES + (s % SAMPLES);
        const py = j * SAMPLES + ((s / SAMPLES) | 0);
        const at = py * b.w + px;
        const f = b.f[at];
        if (f < 0) continue;
        hits++;
        const z = b.z[at];
        if (lit < 0) {
          // Once per texel: how much of the sky it sees, and whether the key
          // light reaches it.
          let occl = 0;
          for (let k = 0; k < ring.length; k += 3) {
            const x = cx + ring[k];
            const y = cy + ring[k + 1];
            if (x < 0 || y < 0 || x >= cw || y >= ch) continue;
            const over = (depth[y * cw + x] - z) / ring[k + 2];
            if (over > 0.12) occl += Math.min(1, over * 0.8) / (1 + Math.max(0, over - 2.5) * 0.4);
          }
          open = 1 - Math.min(1, (occl / (ring.length / 3)) * 1.5);
          lit = 1;
          let x = cx;
          let y = cy;
          let hz = z + 0.012;
          for (let k = 0; k < 20; k++) {
            x += lx;
            y += ly;
            hz += rise;
            const xi = x | 0;
            const yi = y | 0;
            if (xi < 0 || yi < 0 || xi >= cw || yi >= ch) break;
            const d = depth[yi * cw + xi] - hz;
            if (d > 0) {
              lit = Math.min(lit, 1 - smooth(0, 0.035, d));
              if (lit <= 0) break;
            }
          }
        }
        const gr = grains[facets.grain[f]];
        const X = (px + b.x0 - ox + 0.5) / scale;
        const Y = (py + b.y0 - oy + 0.5) / scale;

        if (gr.kind > 0) {
          if (gr.kind === 1) {
            // The matrix in the seams: hot in places, dead dark in others, so
            // the light runs through the body instead of drawing its outline.
            const n = noise3(X * look.seamScale + 7, Y * look.seamScale + gr.seed * 0.01, z * look.seamScale);
            const hot = smooth(look.seamCold, look.seamCold + 0.28, n) * gr.heat;
            const deep = 0.25 + 0.75 * open;
            r += seam[0] * hot * 0.5 + body[0] * 0.02;
            g += seam[1] * hot * 0.36 + body[1] * 0.02;
            bl += seam[2] * hot * 0.3 + body[2] * 0.02;
            hr += seam[0] * hot * deep;
            hg += seam[1] * hot * deep;
            hb += seam[2] * hot * deep;
          } else {
            const src = gr.kind === 2 ? eye : seam;
            const edge = clamp01(b.e[at] / (scale * 0.02));
            const nz = facets.n[f * 3 + 2];
            const k = gr.kind === 2 ? 1 : (0.12 + 0.88 * Math.max(0, 0.75 * nz + 0.4 * facets.n[f * 3] - 0.3 * facets.n[f * 3 + 1])) * (0.55 + 0.45 * edge) * (0.4 + 0.6 * open);
            r += src[0] * k * 0.85;
            g += src[1] * k * 0.7;
            bl += src[2] * k * 0.6;
            hr += src[0] * k;
            hg += src[1] * k;
            hb += src[2] * k;
          }
          continue;
        }

        const fx = facets.n[f * 3];
        const fy = facets.n[f * 3 + 1];
        const fz = facets.n[f * 3 + 2];
        let nx = fx;
        let ny = fy;
        let nz = fz;
        // A worn edge: near it the normal leans over to the facet across.
        const e = b.e[at] / scale;
        const bevel = look.bevel;
        let edge = 0;
        if (e < bevel) {
          const f2 = b.f2[at];
          edge = 1 - e / bevel;
          const t = 0.5 * edge;
          nx += (facets.n[f2 * 3] - nx) * t;
          ny += (facets.n[f2 * 3 + 1] - ny) * t;
          nz += (facets.n[f2 * 3 + 2] - nz) * t;
        }

        // What the material itself draws on its faces.
        const qx = X - gr.o[0];
        const qy = Y - gr.o[1];
        const qz = z - gr.o[2];
        const { a, b: m, c } = gr;
        const u = qx * a[0] + qy * a[1] + qz * a[2];
        const v = qx * c[0] + qy * c[1] + qz * c[2];
        // The two of the lattice's axes that lie flattest on this face, which
        // a pattern drawn on the face is laid out along.
        const t = qx * m[0] + qy * m[1] + qz * m[2];
        const na = Math.abs(fx * a[0] + fy * a[1] + fz * a[2]);
        const nb = Math.abs(fx * m[0] + fy * m[1] + fz * m[2]);
        const nc = Math.abs(fx * c[0] + fy * c[1] + fz * c[2]);
        const U = na > nb && na > nc ? t : u;
        const V = nc >= na && nc >= nb ? t : v;
        let value = gr.value;
        let toAccent = look.accentMix * (0.5 + gr.tint);
        const grain = noise3(X * 9 + gr.seed, Y * 9, z * 9);
        value *= 1 + (grain - 0.5) * look.mottle;
        let hot = 0;
        if (look.layers) {
          const { pitch, depth: cutDepth, alternate } = look.layers;
          const t = v / pitch;
          const n = Math.floor(t);
          const fr = t - n;
          const across = 1 - nc;
          const show = smooth(0.1, 0.45, across);
          if (fr < 0.26) value *= 1 - cutDepth * show;
          else if (fr > 0.8) value *= 1 + cutDepth * 0.5 * show;
          if (alternate && (n & 1)) {
            value *= 1 - alternate * show;
            toAccent += alternate * show;
          }
        }
        if (look.domains) {
          // Magnetic domains, broad bands with a thin wall between them.
          const t = (U + 0.03 * Math.sin(V * 16 + gr.seed)) / look.domains.width;
          const fr = t - Math.floor(t);
          value *= Math.floor(t) & 1 ? 1 + look.domains.contrast : 1 - look.domains.contrast;
          if (fr < 0.09) value *= 1.22;
        }
        if (look.pits) {
          const p = noise3(X * 30, Y * 30, z * 30 + gr.seed);
          if (p > 1 - look.pits) value *= 0.45;
          else if (p > 0.94 - look.pits) value *= 0.8;
        }
        if (look.weave) {
          // Three families of lines at sixty degrees. Every line of one passes
          // halfway between two crossings of the others, which makes the
          // triangles of the kagome lattice all of one size.
          const pitch = look.weave.pitch;
          let line = 0;
          for (let k = 0; k < 3; k++) {
            const a = (k * Math.PI) / 3;
            const t = (U * Math.cos(a) + V * Math.sin(a)) / pitch + 0.5;
            if (Math.abs(t - Math.round(t)) < 0.075) line = 1;
          }
          value *= 1 + line * look.weave.contrast;
        }
        if (look.vacancies) {
          // A lattice of sites, one here and there missing and lit.
          const pitch = look.vacancies.pitch;
          const su = U / pitch;
          const sv = V / pitch;
          const iu = Math.round(su);
          const iv = Math.round(sv);
          const rr = Math.hypot(su - iu, sv - iv);
          if (rr < 0.22) {
            if (hash3(iu, iv, gr.seed) < look.vacancies.share) hot = 1 - rr * 2;
            else value *= 0.86;
          }
        }

        const up = -ny;
        const diff = Math.max(0, nx * KEY[0] + ny * KEY[1] + nz * KEY[2]) * lit;
        const occ = open * open * 0.75 + 0.25 * open;
        // Lower on the body there is less sky and more dust.
        const low = 1 - 0.34 * smooth(0.1, 1, Y);
        const amb = look.ambient * (0.62 + 0.38 * up) * occ;
        const k = look.key * diff * (0.35 + 0.65 * open);
        const back = Math.max(0, nx * rimDir[0] + ny * rimDir[1] + nz * rimDir[2]);
        const rimK = look.rimStrength * back * (0.25 + 0.75 * open) * (look.rimFrom === 'below' ? 0.55 + 0.45 * smooth(-0.9, 0.7, Y) : 1);
        const hd = Math.max(0, nx * HALF[0] + ny * HALF[1] + nz * HALF[2]);
        const spec = look.gloss * hd ** look.polish * (0.15 + 0.85 * lit) * open;
        const wear = edge * edge * look.wear * (0.25 + 0.75 * (diff + 0.35 * Math.max(0, up))) * open;
        // Light that has gone through the grain, where it is thin or clear.
        const through = look.clear * (0.35 + 0.65 * grain) * (1 - 0.6 * diff) * open;

        for (let c = 0; c < 3; c++) {
          const alb = (body[c] + (tint[c] - body[c]) * toAccent) * value;
          const out =
            alb * low * (key[c] * k + sky[c] * amb + 0.35 * amb) +
            alb * wear +
            rim[c] * rimK * (0.25 + alb) +
            key[c] * spec +
            tint[c] * through * 0.5 +
            (hot ? seam[c] * hot * 0.8 : 0);
          if (c === 0) r += out;
          else if (c === 1) g += out;
          else bl += out;
        }
        if (hot) {
          hr += seam[0] * hot * open;
          hg += seam[1] * hot * open;
          hb += seam[2] * hot * open;
        }
      }
      if (!hits) continue;
      const cover = whole ? 1 : hits / samples;
      const o = (j * w + i) * 4;
      base[o] = tone(r / hits);
      base[o + 1] = tone(g / hits);
      base[o + 2] = tone(bl / hits);
      base[o + 3] = 255 * cover;
      heat[(j * w + i) * 3] = (hr / hits) * cover;
      heat[(j * w + i) * 3 + 1] = (hg / hits) * cover;
      heat[(j * w + i) * 3 + 2] = (hb / hits) * cover;
    }
  }
  return {
    name,
    x: (b.x0 - ox) / scale,
    y: (b.y0 - oy) / scale,
    w: w / texels,
    h: h / texels,
    px: w,
    py: h,
    base,
    glow: bloom(heat, w, h, texels, look.bloom),
  };
}

// The light of the seams, the heart and the eyes with its own halo: the hot
// pixels themselves and three widening blurs of them, on black, to be added
// over the body.
function bloom(heat: Float32Array, w: number, h: number, texels: number, strength: number): Uint8ClampedArray {
  const out = new Float32Array(heat.length);
  for (let i = 0; i < heat.length; i++) out[i] = heat[i] * 0.55;
  let src = heat;
  for (const [r, k] of [[0.016, 0.8], [0.05, 0.75]] as const) {
    src = blur(blur(src, w, h, Math.max(1, Math.round(r * texels))), w, h, Math.max(1, Math.round(r * texels)));
    for (let i = 0; i < out.length; i++) out[i] += src[i] * k * strength;
  }
  const px = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const m = Math.max(out[i * 3], out[i * 3 + 1], out[i * 3 + 2]);
    if (m < 0.0006) continue;
    // Alpha carries the strength, colour the hue: the same under the additive
    // blend of either renderer.
    const a = Math.min(1, Math.sqrt(m));
    for (let c = 0; c < 3; c++) px[i * 4 + c] = 255 * Math.sqrt(out[i * 3 + c] / m);
    px[i * 4 + 3] = 255 * a;
  }
  return px;
}

function blur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const k = 1 / (r * 2 + 1);
  for (let c = 0; c < 3; c++) {
    for (let j = 0; j < h; j++) {
      let sum = 0;
      for (let i = -r; i < w; i++) {
        if (i + r < w) sum += src[(j * w + i + r) * 3 + c];
        if (i - r - 1 >= 0) sum -= src[(j * w + i - r - 1) * 3 + c];
        if (i >= 0) tmp[(j * w + i) * 3 + c] = sum * k;
      }
    }
    for (let i = 0; i < w; i++) {
      let sum = 0;
      for (let j = -r; j < h; j++) {
        if (j + r < h) sum += tmp[((j + r) * w + i) * 3 + c];
        if (j - r - 1 >= 0) sum -= tmp[((j - r - 1) * w + i) * 3 + c];
        if (j >= 0) out[(j * w + i) * 3 + c] = sum * k;
      }
    }
  }
  return out;
}
