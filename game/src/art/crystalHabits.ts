import type { CrystalVariant } from '../data/types';

// The shapes of the crystals: each habit as the facets one sees of it and the
// outline around them, as plain geometry. What a facet looks like is
// art/crystalPaint.ts's, and what a crystal is made of besides its body
// art/crystals.ts's.
//
// Every habit is a single body: extra pieces in a crystal are reserved words,
// co-equal bodies for a Majorana fusion, two of a hybrid and three sheets of a
// Fibonacci crystal, and a small guest at the base for a dopant. All are seen from a little above and lit from the upper left.

export interface Pt {
  x: number;
  y: number;
}
// `tone` is how light the facet is against the crystal's own colour, in
// percent: the lighter, the more it faces the light.
export interface Facet {
  points: Pt[];
  tone: number;
}
export interface Shape {
  facets: Facet[];
  // Clockwise around the body.
  outline: Pt[];
  // A thin sheet: how many corners its cell has. Its first facet is the top.
  sheet?: number;
  // How it was cut, where it is one of a stack.
  cut?: SheetCut;
}

// A sheet of a stack, which is drawn apart from the others: its angle in its own plane,
// how flat one sees it and how thick it is, both against its radius. What it is made of
// shows on it: its atomic layers as lines along its edge, with one of another crystal
// under them (`on`, its colour), and the domains of a long pattern, `domains` of them
// along a side.
export interface SheetCut {
  twist: number;
  flat: number;
  thickness: number;
  layers: number;
  on?: number;
  domains?: number;
}

// Unit-square stretch applied on top of `size`: lets a shape read as
// elongated or squat per compound (crystals.ts's `jitterFor`).
export interface Stretch {
  x: number;
  y: number;
}
export const NO_STRETCH: Stretch = { x: 1, y: 1 };

type Corner = [number, number];
type Drawn = { facets: [number, Corner[]][]; outline: Corner[]; sheet?: number };

// A plain faceted gem: a habit in its own right, and what a compound gets
// whose structure has no characteristic one.
function shard(): Drawn {
  const [top, upR, loR, bottom, loL, upL]: Corner[] = [[0, -1], [0.55, -0.25], [0.32, 0.55], [0, 0.9], [-0.32, 0.55], [-0.55, -0.25]];
  const core: Corner = [0, -0.05];
  return {
    facets: [
      [45, [top, core, upL]],
      [15, [top, upR, core]],
      [-15, [core, bottom, loL, upL]],
      [-35, [core, upR, loR, bottom]],
    ],
    outline: [top, upR, loR, bottom, loL, upL],
  };
}

// A blocky isometric cube: the top and two sides.
function cubic(): Drawn {
  const [top, right, loR, bottom, loL, left]: Corner[] = [[0, -0.85], [0.55, -0.45], [0.55, 0.25], [0, 0.65], [-0.55, 0.25], [-0.55, -0.45]];
  const front: Corner = [0, -0.05];
  return {
    facets: [
      [35, [top, right, front, left]],
      [-12, [left, front, bottom, loL]],
      [-35, [front, right, loR, bottom]],
    ],
    outline: [top, right, loR, bottom, loL, left],
  };
}

// A growth habit: a prismatic body rising into a point. As wide as it is
// tall, near enough: one far taller than it is broad reads as a splinter.
function spire(): Drawn {
  const [apex, shR, baseR, baseF, baseL, shL]: Corner[] = [[0, -0.68], [0.48, -0.22], [0.48, 0.58], [0.04, 0.68], [-0.42, 0.6], [-0.46, -0.18]];
  const front: Corner = [0.02, -0.06];
  return {
    facets: [
      [46, [apex, front, shL]],
      [16, [apex, shR, front]],
      [-8, [shL, front, baseF, baseL]],
      [-34, [front, shR, baseR, baseF]],
    ],
    outline: [apex, shR, baseR, baseF, baseL, shL],
  };
}

// Two square pyramids meeting at a girdle, the {111} habit of the diamond
// family. Seen from just above the girdle, which crosses the body as a
// chevron: without that crossing it is the shard's outline again.
function octahedral(): Drawn {
  const [top, right, bottom, left]: Corner[] = [[0, -1], [0.74, -0.06], [0, 0.94], [-0.74, -0.06]];
  const front: Corner = [0, 0.2];
  return {
    facets: [
      [48, [top, front, left]],
      [18, [top, right, front]],
      [-16, [left, front, bottom]],
      [-38, [front, right, bottom]],
    ],
    outline: [top, right, bottom, left],
  };
}

// The leaning block of the R-3m/R3c trigonal compounds. A cube's side edges
// drop straight down and this one's all slide the same way, so there is no
// right angle in it.
function rhombohedral(): Drawn {
  const [back, right, loR, bottom, loL, left]: Corner[] = [[0.1, -0.86], [0.78, -0.56], [0.56, 0.3], [0.08, 0.62], [-0.6, 0.32], [-0.38, -0.54]];
  const front: Corner = [0.3, -0.24];
  return {
    facets: [
      [38, [back, right, front, left]],
      [-10, [left, front, bottom, loL]],
      [-34, [front, right, loR, bottom]],
    ],
    outline: [back, right, loR, bottom, loL, left],
  };
}

// A square prism under a pyramid, the KDP habit of the four-fold families.
function tetragonal(): Drawn {
  const [apex, right, loR, bottom, loL, left]: Corner[] = [[0, -1], [0.56, -0.44], [0.56, 0.62], [0, 0.8], [-0.56, 0.62], [-0.56, -0.44]];
  const front: Corner = [0, -0.26];
  return {
    facets: [
      [48, [apex, front, left]],
      [20, [apex, right, front]],
      [-8, [left, front, bottom, loL]],
      [-33, [front, right, loR, bottom]],
    ],
    outline: [apex, right, loR, bottom, loL, left],
  };
}

// A flat-topped hexagonal column. Its sides drop from the cap's own front
// corners, so that cap and body are one solid.
function prism(): Drawn {
  const cap = Array.from({ length: 6 }, (_, i): Corner => {
    const a = ((60 * i - 90) * Math.PI) / 180;
    return [Math.cos(a) * 0.55, -0.25 + Math.sin(a) * 0.32];
  });
  const [upper, upR, right, front, left, upL] = cap;
  const down = ([x, y]: Corner): Corner => [x, y + 0.68];
  return {
    facets: [
      [35, cap],
      [-8, [left, front, down(front), down(left)]],
      [-32, [front, right, down(right), down(front)]],
    ],
    outline: [upper, upR, right, down(right), down(front), down(left), left, upL],
  };
}

// One thin sheet afloat, cut to its in-plane cell: six corners for the
// hexagonal monolayers, three for the triangular lattice, four for a cell
// with four sides. The top, and the sides of it one sees.
const SHEET_FLATNESS = 0.34;
const SHEET_THICKNESS = 0.1;
function sheet(corners: number, radius: number, twist = 0, flat = SHEET_FLATNESS, thickness = SHEET_THICKNESS): Drawn {
  const top = Array.from({ length: corners }, (_, i): Corner => {
    const a = (i / corners) * Math.PI * 2 - Math.PI / 2 + twist;
    return [Math.cos(a) * radius, Math.sin(a) * radius * flat];
  });
  const down = ([x, y]: Corner): Corner => [x, y + thickness];
  const facets: Drawn['facets'] = [[26, top]];
  const outline: Corner[] = [];
  top.forEach((p, i) => {
    const q = top[(i + 1) % corners];
    const before = top[(i + corners - 1) % corners];
    // Walked clockwise, a side faces the viewer where the edge runs leftward.
    const faces = q[0] < p[0] - 1e-6;
    const faced = p[0] < before[0] - 1e-6;
    if (faces) facets.push([p[0] + q[0] < 0 ? -14 : p[0] + q[0] > 1e-6 ? -40 : -28, [p, down(p), down(q), q]]);
    if (!faced) outline.push(p);
    if (faces || faced) outline.push(down(p));
    if (faced && !faces) outline.push(p);
  });
  return { facets, outline, sheet: corners };
}

// Corners and radius of the flat habits.
const SHEETS: Record<'layer' | 'layerTriangle' | 'layerSquare', [number, number]> = { layer: [6, 0.8], layerTriangle: [3, 1.05], layerSquare: [4, 0.88] };
// The factor in front evens the largest dimension out over the habits, which
// come in the proportions each solid has, so that one `size` is one size.
// Deliberately small: past a tenth it would be redrawing a shape.
const HABITS: Record<CrystalVariant, [number, Drawn]> = {
  shard: [0.91, shard()],
  spire: [1.09, spire()],
  cubic: [1, cubic()],
  octahedral: [0.88, octahedral()],
  rhombohedral: [1, rhombohedral()],
  tetragonal: [0.92, tetragonal()],
  prism: [1.09, prism()],
  layer: [1.09, sheet(...SHEETS.layer)],
  layerTriangle: [0.94, sheet(...SHEETS.layerTriangle)],
  layerSquare: [0.97, sheet(...SHEETS.layerSquare)],
};

// A habit at `size`, stretched and turned about its middle: the one place a
// variant becomes a shape, so that a crystal, a fusion's bodies, a guest and
// a silhouette cannot disagree about what it looks like.
export function crystalShape(variant: CrystalVariant, size: number, stretch: Stretch = NO_STRETCH, rotation = 0, cut?: SheetCut): Shape {
  const [even, whole] = HABITS[variant] ?? HABITS.shard;
  const drawn = cut && variant in SHEETS ? sheet(...SHEETS[variant as keyof typeof SHEETS], cut.twist, cut.flat, cut.thickness) : whole;
  const [kx, ky, c, s] = [size * even * stretch.x, size * even * stretch.y, Math.cos(rotation), Math.sin(rotation)];
  const place = ([x, y]: Corner): Pt => ({ x: x * kx * c - y * ky * s, y: x * kx * s + y * ky * c });
  return {
    facets: drawn.facets.map(([tone, points]) => ({ tone, points: points.map(place) })),
    outline: drawn.outline.map(place),
    sheet: drawn.sheet,
    cut,
  };
}
