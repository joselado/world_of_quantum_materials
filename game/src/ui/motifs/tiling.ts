import type { Steps } from '../../art/steps';

// Plane lattices as geometry: the cell that repeats, the tiles between the bonds, and the sites. Lengths are in
// units of the first side of the cell, and y goes down.

export const LATTICES = [
  'square',
  // A square with a site of the second kind in its middle.
  'centredSquare',
  // A corner site, and one of the second kind on each side.
  'lieb',
  'oblique',
  // The rhombus that a cut through a body-centred cube has.
  'rhombic',
  'triangular',
  'honeycomb',
  'kagome',
  // Squares and triangles in turn, the net of Shastry and Sutherland.
  'dimerNet',
] as const;
export type Lattice = (typeof LATTICES)[number];

type Corner = [number, number];
interface Net {
  a: Corner;
  b: Corner;
  // One unit in pixels of the canvas, so that the tiles of all nets are about as large.
  unit: number;
  tiles: { corners: Corner[]; open?: boolean }[];
  sites: { at: Corner; kind: 0 | 1 }[];
}

const H = Math.sqrt(3) / 2;
const box = (w: number, h: number, lean = 0): Corner[] => [[0, 0], [w, 0], [w + lean, h], [lean, h]];

function netOf(lattice: Lattice): Net {
  const corner = [{ at: [0, 0] as Corner, kind: 0 as const }];
  switch (lattice) {
    case 'square':
      return { a: [1, 0], b: [0, 1], unit: 74, tiles: [{ corners: box(1, 1) }], sites: corner };
    case 'oblique':
      return { a: [1, 0], b: [0.34, 1.2], unit: 82, tiles: [{ corners: box(1, 1.2, 0.34) }], sites: corner };
    case 'centredSquare':
      return {
        a: [1, 0], b: [0, 1], unit: 104,
        tiles: ([[[0, 0], [1, 0]], [[1, 0], [1, 1]], [[1, 1], [0, 1]], [[0, 1], [0, 0]]] as [Corner, Corner][]).map(([p, q]) => ({ corners: [p, q, [0.5, 0.5]] })),
        sites: [...corner, { at: [0.5, 0.5], kind: 1 }],
      };
    case 'lieb':
      return { a: [1, 0], b: [0, 1], unit: 100, tiles: [{ corners: box(1, 1), open: true }], sites: [...corner, { at: [0.5, 0], kind: 1 }, { at: [0, 0.5], kind: 1 }] };
    case 'rhombic':
      return { a: [Math.SQRT1_2, 0.5], b: [Math.SQRT1_2, -0.5], unit: 92, tiles: [{ corners: [[0, 0], [Math.SQRT1_2, -0.5], [Math.SQRT2, 0], [Math.SQRT1_2, 0.5]] }], sites: corner };
    case 'triangular':
      return { a: [1, 0], b: [0.5, H], unit: 98, tiles: [{ corners: [[0, 0], [1, 0], [0.5, H]] }, { corners: [[1, 0], [1.5, H], [0.5, H]] }], sites: corner };
    case 'honeycomb': {
      // The middle of the hexagon is at the corner of the cell.
      const ring = Array.from({ length: 6 }, (_, k): Corner => [Math.cos((Math.PI / 3) * k + Math.PI / 6) / (2 * H), Math.sin((Math.PI / 3) * k + Math.PI / 6) / (2 * H)]);
      return { a: [1, 0], b: [0.5, H], unit: 96, tiles: [{ corners: ring, open: true }], sites: [{ at: ring[0], kind: 0 }, { at: ring[1], kind: 0 }] };
    }
    case 'kagome': {
      const ring = Array.from({ length: 6 }, (_, k): Corner => [0.5 * Math.cos((Math.PI / 3) * k), 0.5 * Math.sin((Math.PI / 3) * k)]);
      const [p, q, r]: Corner[] = [ring[0], ring[1], [0.75, H / 2]];
      return {
        a: [1, 0], b: [0.5, H], unit: 134,
        tiles: [{ corners: ring, open: true }, { corners: [p, r, q] }, { corners: [r, [1.25, H / 2], [1, H]] }],
        sites: [{ at: p, kind: 0 }, { at: q, kind: 0 }, { at: r, kind: 0 }],
      };
    }
    case 'dimerNet': {
      const u = 0.18301;
      const v = 0.5 - u;
      const shift = (list: Corner[], x: number, y: number) => list.map(([p, q]): Corner => [p + x, q + y]);
      const ring: Corner[] = [[v, u], [-u, v], [-v, -u], [u, -v]];
      return {
        a: [1, 0], b: [0, 1], unit: 132,
        tiles: [
          { corners: ring, open: true },
          { corners: shift(ring.map(([x, y]): Corner => [y, x]), 0.5, 0.5), open: true },
          { corners: [[u, 0.5 + u], [-u, 0.5 - u], [v, u]] },
          { corners: [[u, 0.5 + u], [-u, 0.5 - u], [-v, 1 - u]] },
          { corners: [[0.5 - u, u], [0.5 + u, -u], [0.5 + v, v]] },
          { corners: [[0.5 - u, u], [0.5 + u, -u], [u, -v]] },
        ],
        sites: [{ at: [u, 0.5 + u], kind: 0 }, { at: [-u, 0.5 - u], kind: 0 }, { at: [0.5 - u, u], kind: 0 }, { at: [0.5 + u, -u], kind: 0 }],
      };
    }
  }
}

// What there is at a point, in pixels: the middle of its tile (`x`, `y`) and which one it is, how
// far out it is there (`far`, 0 in the middle and 1 on a side), where the nearest side looks to
// (`nx`, `ny`) and how far that is, the nearest site and its kind.
export interface Spot {
  x: number;
  y: number;
  tile: number;
  open: boolean;
  far: number;
  nx: number;
  ny: number;
  side: number;
  site: number;
  kind: number;
}
export interface Tiling {
  // The two sides of the cell in pixels.
  a: Corner;
  b: Corner;
  at: (x: number, y: number, out: Spot) => void;
  // The corners of each tile of a cell.
  tiles: Corner[][];
}

// The net with a site of it, or the middle of an opening, on the origin.
export function tilingOf(lattice: Lattice, size = 1): Tiling {
  const net = netOf(lattice);
  const k = net.unit * size;
  const put = ([x, y]: Corner): Corner => [k * x, k * y];
  const [a, b] = [put(net.a), put(net.b)];
  const det = a[0] * b[1] - a[1] * b[0];
  const around = [-2, -1, 0, 1, 2].flatMap((i) => [-2, -1, 0, 1, 2].map((j): Corner => [i * a[0] + j * b[0], i * a[1] + j * b[1]]));
  const [ox, oy] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const reach = 0.5 * Math.max(Math.hypot(a[0] + b[0], a[1] + b[1]), Math.hypot(a[0] - b[0], a[1] - b[1]));
  const near = (x: number, y: number, r: number) => Math.hypot(x - ox, y - oy) < reach + r;
  const tiles = net.tiles.flatMap(({ corners, open = false }, tile) => {
    const points = corners.map(put);
    const [x, y] = [0, 1].map((c) => points.reduce((sum, p) => sum + p[c], 0) / points.length);
    const sides = points.map((p, i) => {
      const q = points[(i + 1) % points.length];
      const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const [nx, ny] = [(q[1] - p[1]) / long, (p[0] - q[0]) / long];
      const h = nx * (p[0] - x) + ny * (p[1] - y);
      return h < 0 ? { nx: -nx, ny: -ny, h: -h } : { nx, ny, h };
    });
    const r = Math.max(...points.map((p) => Math.hypot(p[0] - x, p[1] - y)));
    return around.filter(([dx, dy]) => near(x + dx, y + dy, r)).map(([dx, dy]) => ({ x: x + dx, y: y + dy, sides, open, tile }));
  });
  const sites = net.sites.flatMap(({ at, kind }) => {
    const [x, y] = put(at);
    return around.filter(([dx, dy]) => near(x + dx, y + dy, 12)).map(([dx, dy]) => ({ x: x + dx, y: y + dy, kind }));
  });
  return {
    a,
    b,
    tiles: net.tiles.map(({ corners }) => corners.map(put)),
    at: (px, py, out) => {
      const i = Math.floor((px * b[1] - py * b[0]) / det);
      const j = Math.floor((py * a[0] - px * a[1]) / det);
      const [cx, cy] = [i * a[0] + j * b[0], i * a[1] + j * b[1]];
      const [x, y] = [px - cx, py - cy];
      out.far = 9;
      for (const t of tiles) {
        const [dx, dy] = [x - t.x, y - t.y];
        let far = 0;
        let side = t.sides[0];
        for (const s of t.sides) {
          const d = (dx * s.nx + dy * s.ny) / s.h;
          if (d > far) [far, side] = [d, s];
        }
        if (far >= out.far) continue;
        out.far = far;
        out.x = cx + t.x;
        out.y = cy + t.y;
        out.nx = side.nx;
        out.ny = side.ny;
        out.side = (1 - far) * side.h;
        out.open = t.open;
        out.tile = t.tile + 7 * i + 5 * j;
        if (far <= 1) break;
      }
      let least = Infinity;
      for (const s of sites) {
        const [dx, dy] = [x - s.x, y - s.y];
        const d = dx * dx + dy * dy;
        if (d >= least) continue;
        least = d;
        out.kind = s.kind;
      }
      out.site = Math.sqrt(least);
    },
  };
}
// All sites and bonds around the origin as far as a point is `inside`, each once, out of the cells that begin `near` there: the two coordinates and the kind of every site, and
// the two sites that every bond joins.
export interface Graph {
  sites: { x: number; y: number; kind: number }[];
  bonds: [number, number][];
}
export function* graphOf(lattice: Lattice, size: number, inside: (x: number, y: number) => boolean, near: (x: number, y: number) => boolean): Steps<Graph> {
  const net = netOf(lattice);
  const k = net.unit * size;
  const sites: Graph['sites'] = [];
  const bonds: Graph['bonds'] = [];
  const known = new Map<number, number>();
  const nameOf = (x: number, y: number) => (Math.round(x) + 4096) * 8192 + Math.round(y) + 4096;
  const cells: Corner[] = [];
  for (let i = -24; i <= 24; i++) {
    for (let j = -24; j <= 24; j++) {
      const [x, y] = [k * (i * net.a[0] + j * net.b[0]), k * (i * net.a[1] + j * net.b[1])];
      if (near(x, y)) cells.push([x, y]);
    }
  }
  for (const [cx, cy] of cells)
    for (const { at, kind } of net.sites) {
      const [x, y] = [cx + k * at[0], cy + k * at[1]];
      if (inside(x, y)) known.set(nameOf(x, y), sites.push({ x, y, kind }) - 1);
    }
  yield;
  // Two corners that round to the neighbouring pixel are the same site.
  const siteAt = (x: number, y: number) => {
    for (const dx of [0, -1, 1]) for (const dy of [0, -1, 1]) {
      const found = known.get(nameOf(x + dx, y + dy));
      if (found !== undefined) return found;
    }
    return -1;
  };
  const joined = new Set<number>();
  const join = (p: number, q: number) => {
    const name = Math.min(p, q) * 65536 + Math.max(p, q);
    if (p < 0 || q < 0 || joined.has(name)) return;
    joined.add(name);
    bonds.push([p, q]);
  };
  for (const [i, [cx, cy]] of cells.entries()) {
    if (i % 40 === 39) yield;
    for (const { corners } of net.tiles)
      corners.forEach(([x, y], i) => {
        const [u, v] = corners[(i + 1) % corners.length];
        const [p, q] = [siteAt(cx + k * x, cy + k * y), siteAt(cx + k * u, cy + k * v)];
        // A side with a site on its middle is two bonds.
        const half = siteAt(cx + (k * (x + u)) / 2, cy + (k * (y + v)) / 2);
        if (half < 0) return join(p, q);
        join(p, half);
        join(half, q);
      });
  }
  return { sites, bonds };
}
// The four numbers that take a point to its place in the cells, as `u = x n[0] + y n[1]` and `v = x n[2] + y n[3]`.
export function cellsOf({ a, b }: Tiling): [number, number, number, number] {
  const det = a[0] * b[1] - a[1] * b[0];
  return [b[1] / det, -b[0] / det, -a[1] / det, a[0] / det];
}
export const spot = (): Spot => ({ x: 0, y: 0, tile: 0, open: false, far: 0, nx: 0, ny: 0, side: 0, site: 0, kind: 0 });
