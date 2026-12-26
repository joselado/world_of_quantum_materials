// The solids a golem is put together from: the habits of the game's crystals
// (art/crystals.ts) as convex bodies in three dimensions, so that a grain can
// be turned any way and still show the right faces. Plain arithmetic, no
// Phaser and no canvas.
//
// x right, y down, z toward the viewer. A habit stands on its c axis, which
// is y, and fills the box from -1 to 1.

export type Vec3 = [number, number, number];
export type Pt = { x: number; y: number };
export type Habit = 'cubic' | 'octahedral' | 'prism' | 'spire' | 'tetragonal' | 'rhombohedral' | 'layer' | 'shard';

interface Solid {
  corners: Vec3[];
  // Each face's corners, in order around it.
  faces: number[][];
}
type Plane = [number, number, number, number];

// The solid inside a set of planes n.p <= d.
function solidOf(planes: Plane[]): Solid {
  const corners: Vec3[] = [];
  const on: Set<number>[] = planes.map(() => new Set());
  const k = planes.length;
  for (let a = 0; a < k; a++) {
    for (let b = a + 1; b < k; b++) {
      for (let c = b + 1; c < k; c++) {
        const [p, q, r] = [planes[a], planes[b], planes[c]];
        const cross = (u: Plane, v: Plane): Vec3 => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const [qr, rp, pq] = [cross(q, r), cross(r, p), cross(p, q)];
        const det = p[0] * qr[0] + p[1] * qr[1] + p[2] * qr[2];
        if (Math.abs(det) < 1e-9) continue;
        const at = [0, 1, 2].map((i) => (p[3] * qr[i] + q[3] * rp[i] + r[3] * pq[i]) / det) as Vec3;
        if (planes.some((s) => s[0] * at[0] + s[1] * at[1] + s[2] * at[2] > s[3] + 1e-6)) continue;
        let i = corners.findIndex((o) => Math.hypot(o[0] - at[0], o[1] - at[1], o[2] - at[2]) < 1e-5);
        if (i < 0) i = corners.push(at) - 1;
        for (const f of [a, b, c]) on[f].add(i);
      }
    }
  }
  const faces = planes.map((n, f) => {
    const ring = [...on[f]];
    if (ring.length < 3) return [];
    const mid = [0, 1, 2].map((i) => ring.reduce((sum, c) => sum + corners[c][i], 0) / ring.length);
    const len = Math.hypot(n[0], n[1], n[2]);
    const u = [0, 1, 2].map((i) => corners[ring[0]][i] - mid[i]);
    const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]].map((x) => x / len);
    const angle = (c: number) => {
      const d = [0, 1, 2].map((i) => corners[c][i] - mid[i]);
      return Math.atan2(d[0] * v[0] + d[1] * v[1] + d[2] * v[2], d[0] * u[0] + d[1] * u[1] + d[2] * u[2]);
    };
    return ring.sort((a, b) => angle(a) - angle(b));
  });
  return { corners, faces: faces.filter((f) => f.length) };
}

// `count` upright or slanted sides with an edge toward the viewer, as every
// crystal of the game is drawn: the sides pass at `r` from the axis at the
// height `y0` and close in by `slope` for every unit further up (or down,
// where `up` is -1).
const sides = (count: number, r: number, slope = 0, y0 = 0, up = 1): Plane[] =>
  Array.from({ length: count }, (_, i) => {
    const a = ((i + 0.5) / count) * Math.PI * 2 + Math.PI / 2;
    const inner = r * Math.cos(Math.PI / count);
    const s = slope * Math.cos(Math.PI / count);
    return [Math.cos(a), -s * up, Math.sin(a), inner - s * up * y0] as Plane;
  });
const ends = (top: number, bottom: number): Plane[] => [[0, -1, 0, top], [0, 1, 0, bottom]];

const HABITS: Record<Habit, Solid> = {
  cubic: solidOf([...sides(4, 1), ...ends(0.86, 0.86)]),
  octahedral: solidOf([...sides(4, 1, 1, 0, 1), ...sides(4, 1, 1, 0, -1)]),
  prism: solidOf([...sides(6, 1), ...ends(0.95, 0.95)]),
  spire: solidOf([...sides(6, 1), ...sides(6, 1, 1.35, -0.26, 1), ...ends(1, 0.95)]),
  tetragonal: solidOf([...sides(4, 1), ...sides(4, 1, 1.75, -0.43, 1), ...ends(1, 0.95)]),
  // A box leaning the same way in all its upright edges.
  rhombohedral: solidOf([...sides(4, 0.86).map(([x, , z, d]) => [x, 0.24 * x, z, d] as Plane), ...ends(0.86, 0.86)]),
  layer: solidOf([...sides(6, 1), ...ends(1, 1)]),
  shard: solidOf([...sides(6, 1, 1.35, -0.25, 1), ...sides(6, 1, 0.55, -0.25, -1), ...sides(6, 1, 1.8, 0.4, -1), ...ends(1, 1)]),
};

// How far a grain is turned: in the plane of the picture, about its own axis,
// and toward the viewer.
export interface Turn {
  lean: number;
  spin: number;
  nod: number;
}
export interface Shape {
  // The faces that can be seen, each with its unit normal, and the outline
  // around them, clockwise.
  faces: { points: Pt[]; n: Vec3 }[];
  outline: Pt[];
}

export function shapeOf(habit: Habit, x: number, y: number, half: Vec3, turn: Turn, floor = Infinity): Shape {
  const { corners, faces } = HABITS[habit];
  const [sl, cl, ss, cs, sn, cn] = [turn.lean, turn.spin, turn.nod].flatMap((a) => [Math.sin(a), Math.cos(a)]);
  const placed = corners.map((c): Vec3 => {
    const [a, b, d] = [c[0] * half[0], c[1] * half[1], c[2] * half[2]];
    const [sx, sz] = [a * cs + d * ss, d * cs - a * ss];
    const [lx, ly] = [sx * cl - b * sl, sx * sl + b * cl];
    return [x + lx, y + ly * cn + sz * sn, sz * cn - ly * sn];
  });
  const seen: Shape['faces'] = [];
  for (const f of faces) {
    const [p, q, r] = [placed[f[0]], placed[f[1]], placed[f[2]]];
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
    const n: Vec3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const len = Math.hypot(...n) || 1;
    if (n[2] / len < 0.02) continue;
    const points = above(f.map((c) => ({ x: placed[c][0], y: placed[c][1] })), floor);
    if (points.length > 2) seen.push({ points, n: [n[0] / len, n[1] / len, n[2] / len] });
  }
  return { faces: seen, outline: hull(seen.flatMap((f) => f.points)) };
}

// A polygon cut off flat at the ground it stands on.
function above(points: Pt[], floor: number): Pt[] {
  const out: Pt[] = [];
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    if (p.y <= floor) out.push(p);
    if (p.y < floor !== q.y < floor && p.y !== q.y) {
      const t = (floor - p.y) / (q.y - p.y);
      if (t > 0 && t < 1) out.push({ x: p.x + (q.x - p.x) * t, y: floor });
    }
  });
  return out;
}

function hull(points: Pt[]): Pt[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (list: Pt[]) => {
    const out: Pt[] = [];
    for (const p of list) {
      while (out.length > 1) {
        const [a, b] = [out[out.length - 2], out[out.length - 1]];
        if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) > 1e-9) break;
        out.pop();
      }
      out.push(p);
    }
    out.pop();
    return out;
  };
  return [...half(sorted), ...half(sorted.reverse())];
}
