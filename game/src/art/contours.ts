import type { Steps } from './steps';

// Smoothed walkable/non-walkable boundary geometry for the overworld ground
// plane. The grid itself stays a plain integer tile grid (OverworldScene's
// movement and encounters read it unchanged) -- this module only decides what
// *shape* each tile's ground fill is drawn as, so a path edge that turns reads
// as a curve rather than a stair-step of axis-aligned quads.
//
// Everything here is in continuous tile space and camera-independent: tile
// (x, y) spans [x - 0.5, x + 0.5] x [y - 0.5, y + 0.5], and lattice corner
// (i, j) sits at (i - 0.5, j - 0.5). OverworldScene builds this once per
// world-state alongside its terrain plan and only projects the result each
// frame.
//
// The curve starts on the grid lines themselves and is free to move to either
// side of them, so the smoothing carries no systematic bias: along a straight
// run of boundary the Laplacian is zero and the drawn edge lands exactly on
// the tile edge the movement grid collides against, and only turns actually
// bend it. That symmetry is also what lets a diagonal staircase smooth into a
// diagonal rather than a scallop -- reaching the diagonal needs the corners on
// one side to move inward and those on the other to move outward by the same
// amount.

export interface ContourPoint {
  x: number;
  y: number;
}

// A stretch of the boundary: `line` lies on it, and `outer` is the same line
// moved a little off it along the boundary's own normal, which is how a reader
// knows which way each point of the edge faces.
export interface ContourShadow {
  line: ContourPoint[];
  outer: ContourPoint[];
}

export interface TileContour {
  // The tile's ground-plane outline, wound the same way OverworldScene's
  // plain quad is (far-left, far-right, near-right, near-left) so the two are
  // interchangeable at the draw call.
  outline: ContourPoint[];
  // This tile's share of the boundary, one strip per unbroken run of boundary
  // sides. On a walkable tile `outer` lies just inside the floor; on a solid
  // tile just beyond the line. Every point moves along the boundary's own
  // normal there, which the two tiles that meet in it share, so the strips of a
  // whole edge join up. terrain/bank.ts cuts a path tile's into the faces of
  // the step (`facesOf`), and the canyon and the sea read those.
  shadow: ContourShadow[];
  // The walkable side's lit lip, just inside the edge: a polyline per run of
  // boundary sides, stroked pale so the floor catches an edge light against
  // the darker mass beyond it. Empty on a solid tile.
  rim: ContourPoint[][];
  // Where this tile meets a tile of another ground without a walkable line
  // between them (contourSteps's `ground`), a strip along its own side of
  // that seam, one per side, and the tile it faces, whose colour it takes a
  // part of. Empty wherever no such seam runs.
  fade: { points: ContourPoint[]; x: number; y: number }[];
}

// Cap on how far a lattice corner may travel from the grid, and the one
// number that keeps the drawn boundary honest about which tiles are walkable.
// sqrt(2)/4 is what both constraints on it independently ask for:
//   - A corner sits sqrt(2)/2 from the centre of each of the four tiles that
//     meet there, so capping its travel at sqrt(2)/4 leaves the curve at least
//     sqrt(2)/4 of a tile clear of every one of those centres. That clearance
//     is the margin an entity standing on a tile actually gets, since entities
//     stand at tile centres (OverworldScene's `foot`/CAMERA_BACK_TILES).
//   - It is also exactly how far a 45-degree staircase's corners sit from the
//     diagonal through its edge midpoints, so the smoothing can still pull a
//     staircase all the way onto a clean diagonal rather than a scallop.
// Being under half a tile, it also keeps a deformed tile polygon from folding
// over itself. Exported because it bounds how far a traced outline can stand
// in from its tile's own square -- the overworld's terrain paint reaches its
// plain squares past the grid's borders exactly this far under the traced
// tiles beside them, and keeps a row behind the camera drawn for as long as
// an outline can still reach in front of it.
export const MAX_OFFSET = Math.SQRT2 / 4;
const SMOOTH_ITERATIONS = 3;
const SMOOTH_LAMBDA = 0.5;
// Sub-segments each boundary tile-edge is drawn as. Both tiles sharing the
// edge use the same sub-points, so the curve is watertight.
const EDGE_SUBDIVISIONS = 4;
// How far `outer` lies from the boundary curve, on the walkable side.
const FLOOR_SHADOW_REACH = 0.34;
// How far inside the boundary the lit lip runs.
const RIM_OFFSET = 0.045;
// How far to each side of a ground seam the two colours run into each other.
const FADE_WIDTH = 0.17;

// The direction of the tile beyond each of a tile's sides, in the order the
// outline runs: far, right, near, left.
const SIDE_FACES = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

interface BoundaryEdge {
  a: number; // lattice corner index
  b: number;
  nx: number; // inward normal (toward the walkable side), axis-aligned unit
  ny: number;
  // The straight grid line this edge lies on, as a tile-space coordinate on
  // the normal axis -- what a smoothed point's own MAX_OFFSET cap is measured
  // from, in either direction.
  base: number;
  subs: ContourPoint[]; // interior points, ordered from `a` toward `b`
}

// `ground`, where it is given, names the ground of every tile (World 9's
// patches, each another world's floor). The line between two tiles of
// different ground on one side of the walkable boundary is traced and smoothed
// by the same rule as the boundary, after it, and without moving it: such a
// seam ends on the boundary where the boundary has come to lie, and on the
// grid's own sides. A `square` ground keeps the lines of the grid, as the floor of
// a house does.
export function* contourSteps(walkable: boolean[][], gridW: number, gridH: number, ground?: (number | null)[][], square = false): Steps<(TileContour | null)[][]> {
  const walk = (x: number, y: number) => x >= 0 && y >= 0 && x < gridW && y < gridH && !!walkable[y]?.[x];
  const stride = gridW + 1;
  const idx = (i: number, j: number) => j * stride + i;
  const cornerCount = stride * (gridH + 1);

  const edges: BoundaryEdge[] = [];
  const horizontalEdge = new Int32Array(cornerCount).fill(-1);
  const verticalEdge = new Int32Array(cornerCount).fill(-1);

  for (let j = 0; j <= gridH; j++) {
    for (let i = 0; i <= gridW; i++) {
      // Horizontal edge (i,j)-(i+1,j) separates tile (i, j-1) from tile (i, j).
      if (i < gridW && walk(i, j - 1) !== walk(i, j)) {
        horizontalEdge[idx(i, j)] = edges.length;
        edges.push({ a: idx(i, j), b: idx(i + 1, j), nx: 0, ny: walk(i, j) ? 1 : -1, base: j - 0.5, subs: [] });
      }
      // Vertical edge (i,j)-(i,j+1) separates tile (i-1, j) from tile (i, j).
      if (j < gridH && walk(i - 1, j) !== walk(i, j)) {
        verticalEdge[idx(i, j)] = edges.length;
        edges.push({ a: idx(i, j), b: idx(i, j + 1), nx: walk(i, j) ? 1 : -1, ny: 0, base: i - 0.5, subs: [] });
      }
    }
  }
  if (edges.length === 0 && !ground) return [];

  yield;

  // Per-corner incidence is all the adjacency the smoothing needs: an ordinary
  // boundary corner has exactly two edges, while a diagonal pinch has four and
  // stays pinned -- its inward normals cancel, and moving it would disagree
  // between the two regions that share it.
  const incident: number[][] = Array.from({ length: cornerCount }, () => []);
  for (let e = 0; e < edges.length; e++) {
    incident[edges[e].a].push(e);
    incident[edges[e].b].push(e);
  }

  const isBoundary = new Uint8Array(cornerCount);
  const posX = new Float64Array(cornerCount);
  const posY = new Float64Array(cornerCount);
  for (let c = 0; c < cornerCount; c++) {
    if (incident[c].length === 0) continue;
    isBoundary[c] = 1;
    posX[c] = latticeX(c, stride);
    posY[c] = latticeY(c, stride);
  }

  // Radially, not per axis: the guarantee MAX_OFFSET carries is about the
  // corner's distance from the tile centres around it, which a per-axis cap
  // would let a diagonal move past by a factor of sqrt(2).
  const clampCorner = (c: number) => {
    const bx = latticeX(c, stride);
    const by = latticeY(c, stride);
    const dx = posX[c] - bx;
    const dy = posY[c] - by;
    const len = Math.hypot(dx, dy);
    if (len <= MAX_OFFSET) return;
    posX[c] = bx + (dx / len) * MAX_OFFSET;
    posY[c] = by + (dy / len) * MAX_OFFSET;
  };

  // Laplacian smoothing of a line's own corners, those `free` to move.
  function smoothLine(line: BoundaryEdge[], meets: number[][], free: (c: number) => boolean) {
    const across = (e: number, c: number) => (line[e].a === c ? line[e].b : line[e].a);
    for (let pass = 0; pass < (square ? 0 : SMOOTH_ITERATIONS); pass++) {
      const nextX = Float64Array.from(posX);
      const nextY = Float64Array.from(posY);
      for (let c = 0; c < cornerCount; c++) {
        if (!free(c)) continue;
        const p = across(meets[c][0], c);
        const q = across(meets[c][1], c);
        nextX[c] = posX[c] + SMOOTH_LAMBDA * ((posX[p] + posX[q]) / 2 - posX[c]);
        nextY[c] = posY[c] + SMOOTH_LAMBDA * ((posY[p] + posY[q]) / 2 - posY[c]);
      }
      posX.set(nextX);
      posY.set(nextY);
      for (let c = 0; c < cornerCount; c++) if (free(c)) clampCorner(c);
    }
  }

  // Curves each edge of a line through its own smoothed endpoints, using the
  // next corner along the line on either side as the spline's outer control
  // points (centripetal Catmull-Rom, which will not cusp or loop the way the
  // uniform form can on the tight turns a tile grid produces).
  function curveLine(line: BoundaryEdge[], meets: number[][]) {
    for (const edge of line) {
      const prev = neighbourAcross(edge.a, edge, meets, line);
      const next = neighbourAcross(edge.b, edge, meets, line);
      const p0 = { x: posX[prev], y: posY[prev] };
      const p1 = { x: posX[edge.a], y: posY[edge.a] };
      const p2 = { x: posX[edge.b], y: posY[edge.b] };
      const p3 = { x: posX[next], y: posY[next] };
      for (let k = 1; k < EDGE_SUBDIVISIONS; k++) {
        const t = k / EDGE_SUBDIVISIONS;
        const p = square ? { x: p1.x + (p2.x - p1.x) * t, y: p1.y + (p2.y - p1.y) * t } : catmullRom(p0, p1, p2, p3, t);
        if (edge.ny !== 0) {
          p.x = clamp(p.x, Math.min(p1.x, p2.x), Math.max(p1.x, p2.x));
          p.y = edge.base + clamp(p.y - edge.base, -MAX_OFFSET, MAX_OFFSET);
        } else {
          p.y = clamp(p.y, Math.min(p1.y, p2.y), Math.max(p1.y, p2.y));
          p.x = edge.base + clamp(p.x - edge.base, -MAX_OFFSET, MAX_OFFSET);
        }
        edge.subs.push(p);
      }
    }
  }

  smoothLine(edges, incident, (c) => isBoundary[c] === 1 && incident[c].length === 2);
  curveLine(edges, incident);
  yield;

  const seams: BoundaryEdge[] = [];
  const horizontalSeam = new Int32Array(cornerCount).fill(-1);
  const verticalSeam = new Int32Array(cornerCount).fill(-1);
  const isSeam = new Uint8Array(cornerCount);
  if (ground) {
    const parted = (x0: number, y0: number, x1: number, y1: number) => walk(x0, y0) === walk(x1, y1) && ground[y0][x0] !== ground[y1][x1];
    for (let j = 0; j < gridH; j++) {
      for (let i = 0; i < gridW; i++) {
        if (j > 0 && parted(i, j - 1, i, j)) {
          horizontalSeam[idx(i, j)] = seams.length;
          seams.push({ a: idx(i, j), b: idx(i + 1, j), nx: 0, ny: 1, base: j - 0.5, subs: [] });
        }
        if (i > 0 && parted(i - 1, j, i, j)) {
          verticalSeam[idx(i, j)] = seams.length;
          seams.push({ a: idx(i, j), b: idx(i, j + 1), nx: 1, ny: 0, base: i - 0.5, subs: [] });
        }
      }
    }
    const meeting: number[][] = Array.from({ length: cornerCount }, () => []);
    seams.forEach((seam, e) => {
      for (const c of [seam.a, seam.b]) {
        meeting[c].push(e);
        isSeam[c] = 1;
        if (isBoundary[c]) continue;
        posX[c] = latticeX(c, stride);
        posY[c] = latticeY(c, stride);
      }
    });
    smoothLine(seams, meeting, (c) => !isBoundary[c] && meeting[c].length === 2);
    curveLine(seams, meeting);
  }

  const at = (c: number): ContourPoint =>
    isBoundary[c] || isSeam[c] ? { x: posX[c], y: posY[c] } : { x: latticeX(c, stride), y: latticeY(c, stride) };

  // The boundary's normal at each of its corners, toward the walkable side: the
  // mean of the two edges that meet there. On a diagonal staircase every corner
  // gets the diagonal's own normal, where each edge's would point a different
  // way from the last and cut the strip into teeth. A pinch, where four edges
  // meet, has no normal of its own and leaves each edge its own.
  const normalAt = (c: number, edge: BoundaryEdge): ContourPoint => {
    const meet = incident[c];
    if (meet.length !== 2) return { x: edge.nx, y: edge.ny };
    const x = edges[meet[0]].nx + edges[meet[1]].nx;
    const y = edges[meet[0]].ny + edges[meet[1]].ny;
    const len = Math.hypot(x, y) || 1;
    return { x: x / len, y: y / len };
  };
  const smoothChain = (run: number[], sides: { edge: number; forward: boolean }[], lines: (ContourPoint[] | null)[]): ChainPoint[] => {
    const chain: ChainPoint[] = [];
    run.forEach((s, i) => {
      const edge = edges[sides[s].edge];
      const [from, to] = sides[s].forward ? [edge.a, edge.b] : [edge.b, edge.a];
      const a = normalAt(from, edge);
      const b = normalAt(to, edge);
      lines[s]!.forEach((p, k, line) => {
        if (i > 0 && k === 0) return;
        const t = k / (line.length - 1);
        const nx = a.x + (b.x - a.x) * t;
        const ny = a.y + (b.y - a.y) * t;
        const len = Math.hypot(nx, ny) || 1;
        chain.push({ p, nx: nx / len, ny: ny / len });
      });
    });
    return chain;
  };

  const grid: (TileContour | null)[][] = [];
  for (let y = 0; y < gridH; y++) {
    if (y % 8 === 0) yield;
    const row: (TileContour | null)[] = [];
    for (let x = 0; x < gridW; x++) {
      const corners = [idx(x, y), idx(x + 1, y), idx(x + 1, y + 1), idx(x, y + 1)];
      if (!corners.some((c) => isBoundary[c] || isSeam[c])) {
        row.push(null);
        continue;
      }
      // Sides in the same winding as the plain quad: far, right, near, left.
      const sides: Array<{ edge: number; forward: boolean }> = [
        { edge: horizontalEdge[idx(x, y)], forward: true },
        { edge: verticalEdge[idx(x + 1, y)], forward: true },
        { edge: horizontalEdge[idx(x, y + 1)], forward: false },
        { edge: verticalEdge[idx(x, y)], forward: false },
      ];
      const seamSides = [horizontalSeam[idx(x, y)], verticalSeam[idx(x + 1, y)], horizontalSeam[idx(x, y + 1)], verticalSeam[idx(x, y)]];
      const lines = sides.map(({ edge: e, forward }, s) => {
        const edge = e >= 0 ? edges[e] : seams[seamSides[s]];
        if (!edge) return null;
        const line = [at(edge.a), ...edge.subs, at(edge.b)];
        if (!forward) line.reverse();
        return line;
      });

      const outline: ContourPoint[] = [];
      for (let s = 0; s < 4; s++) {
        outline.push(at(corners[s]));
        const line = lines[s];
        if (line) for (let k = 1; k < line.length - 1; k++) outline.push(line[k]);
      }

      const shadow: ContourShadow[] = [];
      const rim: ContourPoint[][] = [];
      for (const run of walk(x, y) ? boundaryRuns(sides.map(({ edge: e }) => e)) : []) {
        const chain = smoothChain(run, sides, lines);
        shadow.push({ line: chain.map(({ p }) => p), outer: offsetChain(chain, FLOOR_SHADOW_REACH) });
        rim.push(offsetChain(chain, RIM_OFFSET));
      }
      const fade: TileContour['fade'] = [];
      if (ground && corners.some((c) => isSeam[c])) {
        const lineOf = (s: number) => lines[s] ?? [at(corners[s]), at(corners[(s + 1) % 4])];
        const before = (s: number) => lineOf((s + 3) % 4).slice().reverse();
        // One strip along every unbroken run of sides that face the same
        // ground. Its two ends lie on the tile's own next sides, so it meets
        // the next tile's strip there and stays off what is beyond them.
        const beyond = seamSides.map((e, s) => (e < 0 ? null : ground[y + SIDE_FACES[s].y][x + SIDE_FACES[s].x]));
        for (const other of new Set(beyond.filter((_, s) => seamSides[s] >= 0))) {
          for (const run of boundaryRuns(seamSides.map((e, s) => (e >= 0 && beyond[s] === other ? e : -1)))) {
            const chain = buildChain(run, lines, (s) => ({ nx: -SIDE_FACES[s].x, ny: -SIDE_FACES[s].y }));
            const inner = offsetChain(chain, FADE_WIDTH);
            if (run.length < 4) {
              inner[0] = along(before(run[0]), FADE_WIDTH);
              inner[inner.length - 1] = along(lineOf((run[run.length - 1] + 1) % 4), FADE_WIDTH);
            }
            const face = SIDE_FACES[run[0]];
            fade.push({ points: chain.map(({ p }) => p).concat(inner.reverse()), x: x + face.x, y: y + face.y });
          }
        }
        // Where the other ground only touches this tile's corner, the piece
        // that joins the strips of the two tiles beside it.
        corners.forEach((c, s) => {
          const last = (s + 3) % 4;
          if (!isSeam[c] || isBoundary[c] || seamSides[s] >= 0 || seamSides[last] >= 0) return;
          const face = { x: SIDE_FACES[s].x + SIDE_FACES[last].x, y: SIDE_FACES[s].y + SIDE_FACES[last].y };
          fade.push({ points: [at(c), along(lineOf(s), FADE_WIDTH), along(before(s), FADE_WIDTH)], x: x + face.x, y: y + face.y });
        });
      }
      row.push({ outline, shadow, rim, fade });
    }
    grid.push(row);
  }
  return grid;
}

// The point `distance` along a line from its first point, or its last one.
function along(line: ContourPoint[], distance: number): ContourPoint {
  let left = distance;
  for (let k = 1; k < line.length; k++) {
    const a = line[k - 1];
    const b = line[k];
    const step = Math.hypot(b.x - a.x, b.y - a.y);
    if (step >= left && step > 0) return { x: a.x + ((b.x - a.x) * left) / step, y: a.y + ((b.y - a.y) * left) / step };
    left -= step;
  }
  return line[line.length - 1];
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function latticeX(c: number, stride: number): number {
  return (c % stride) - 0.5;
}

function latticeY(c: number, stride: number): number {
  return Math.floor(c / stride) - 0.5;
}

// The boundary corner adjacent to `corner` along the boundary but not through
// `edge` -- the spline control point beyond that end. Falls back to the corner
// itself where the boundary branches (a diagonal pinch), which flattens the
// curve toward that end rather than guessing a direction.
function neighbourAcross(corner: number, edge: BoundaryEdge, incident: number[][], edges: BoundaryEdge[]): number {
  const inc = incident[corner];
  if (inc.length !== 2) return corner;
  for (const e of inc) {
    if (edges[e] === edge) continue;
    return edges[e].a === corner ? edges[e].b : edges[e].a;
  }
  return corner;
}

function catmullRom(p0: ContourPoint, p1: ContourPoint, p2: ContourPoint, p3: ContourPoint, t: number): ContourPoint {
  const step = (a: ContourPoint, b: ContourPoint) => Math.max(1e-4, Math.sqrt(Math.hypot(b.x - a.x, b.y - a.y)));
  const t0 = 0;
  const t1 = t0 + step(p0, p1);
  const t2 = t1 + step(p1, p2);
  const t3 = t2 + step(p2, p3);
  const u = t1 + (t2 - t1) * t;
  const mix = (a: ContourPoint, b: ContourPoint, ta: number, tb: number): ContourPoint => {
    const w = (tb - u) / (tb - ta);
    return { x: a.x * w + b.x * (1 - w), y: a.y * w + b.y * (1 - w) };
  };
  const a1 = mix(p0, p1, t0, t1);
  const a2 = mix(p1, p2, t1, t2);
  const a3 = mix(p2, p3, t2, t3);
  const b1 = mix(a1, a2, t0, t2);
  const b2 = mix(a2, a3, t1, t3);
  return mix(b1, b2, t1, t2);
}

// One entry per point of an unbroken run of boundary sides, carrying the
// direction that point moves in when the run is offset inward. At the join
// between two sides the two normals are summed rather than averaged, which
// makes the offset a proper miter: the offset polyline stays a constant
// perpendicular distance from both sides instead of cutting the corner.
interface ChainPoint {
  p: ContourPoint;
  nx: number;
  ny: number;
}

// The tile's boundary sides grouped into maximal runs of consecutive sides
// (cyclically, so a run may wrap from side 3 back to side 0). A tile whose
// four sides are all boundary yields one closed run.
function boundaryRuns(sideEdges: number[]): number[][] {
  const present = sideEdges.map((e) => e >= 0);
  const count = present.filter(Boolean).length;
  if (count === 0) return [];
  if (count === 4) return [[0, 1, 2, 3]];
  let start = 0;
  while (present[start] || !present[(start + 1) % 4]) {
    start++;
    if (start >= 4) return [];
  }
  const runs: number[][] = [];
  let current: number[] = [];
  for (let k = 1; k <= 4; k++) {
    const s = (start + k) % 4;
    if (present[s]) {
      current.push(s);
    } else if (current.length) {
      runs.push(current);
      current = [];
    }
  }
  if (current.length) runs.push(current);
  return runs;
}

function buildChain(run: number[], lines: (ContourPoint[] | null)[], edgeOf: (side: number) => { nx: number; ny: number }): ChainPoint[] {
  const closed = run.length === 4;
  // A side's inward normal in the tile's own traversal order; `forward` does
  // not affect it, since the normal points at the walkable region either way.
  const normal = (s: number) => ({ nx: edgeOf(s).nx, ny: edgeOf(s).ny });
  const chain: ChainPoint[] = [];
  run.forEach((s, i) => {
    const seam = lines[s]!;
    const n = normal(s);
    const joined = i > 0 ? normal(run[i - 1]) : closed ? normal(run[run.length - 1]) : null;
    chain.push({ p: seam[0], nx: n.nx + (joined?.nx ?? 0), ny: n.ny + (joined?.ny ?? 0) });
    for (let k = 1; k < seam.length - 1; k++) chain.push({ p: seam[k], nx: n.nx, ny: n.ny });
    if (i === run.length - 1 && !closed) chain.push({ p: seam[seam.length - 1], nx: n.nx, ny: n.ny });
  });
  // A closed run ends where it began, or its last piece would be missing.
  if (closed) chain.push(chain[0]);
  return chain;
}

function offsetChain(chain: ChainPoint[], distance: number): ContourPoint[] {
  return chain.map(({ p, nx, ny }) => ({ x: p.x + nx * distance, y: p.y + ny * distance }));
}
