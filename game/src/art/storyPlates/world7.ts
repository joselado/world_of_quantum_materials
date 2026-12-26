import { CHARCOAL, CHALK, YELLOW_OCHRE, handLine, handPath, jitter, lozenge, wash } from './brush';
import type { G, PlatePainter, Rnd } from './brush';
import { LAKE_BLUE, SANDSTONE, SANDSTONE_DARK, WHITE_GOLD, farRim, glint, islet, naturalArch, pillar, reeds } from './scenery';

// The Entangled Canyon: rock pillars standing in a canyon in the last sun,
// joined by natural arches. A pillar is a site and an arch is a bond, the
// entanglement two sites hold; a pillar no arch reaches is a product state.
// Its own earths are the sandstone, the white-gold the sun leaves on it, and
// the pale green of the mineral its golem is made of.
const MINERAL_GREEN = 0x8fb89a;

interface P {
  x: number;
  y: number;
}

// A spin: a stem with a barbed head at the end it points to.
function spin(g: G, rnd: Rnd, x: number, y: number, len: number, up: boolean, color: number, alpha = 0.9) {
  const half = len / 2;
  const lean = jitter(rnd, 0.8);
  handLine(g, rnd, x + lean, y - half, x - lean, y + half, 1.5, color, alpha);
  const ex = up ? x + lean : x - lean;
  const ey = up ? y - half : y + half;
  const s = up ? 1 : -1;
  g.lineStyle(1.4, color, alpha);
  g.lineBetween(ex, ey, ex - 2.9, ey + s * 2.9);
  g.lineBetween(ex, ey, ex + 2.9, ey + s * 2.9);
}

// A row of pillars, one for every site, `step` apart, all standing on
// `base`. No two are worn the same: `uneven` is how much their heights and
// widths differ.
interface Row {
  x0: number;
  step: number;
  sites: number;
  top: number;
  base: number;
  w: number;
  uneven?: number;
}

interface Site {
  x: number;
  top: number;
  w: number;
}

const rowX = (n: Row, i: number) => n.x0 + i * n.step;

function pillars(g: G, rnd: Rnd, n: Row, alpha = 1): Site[] {
  const uneven = n.uneven ?? 0;
  const sites = Array.from({ length: n.sites }, (_, i) => ({
    x: rowX(n, i) + jitter(rnd, 2 * uneven),
    top: n.top + jitter(rnd, 0.6 + 5 * uneven),
    w: n.w * (1 + jitter(rnd, 0.3 * uneven)),
  }));
  for (const p of sites) pillar(g, rnd, p.x, p.top, n.base, p.w, alpha);
  return sites;
}

// The arch from one site to the next, springing from under their tops.
function bond(g: G, rnd: Rnd, a: Site, b: Site, rise: number, width: number, color: number, alpha: number) {
  naturalArch(g, rnd, a.x + a.w / 2 - 0.4, a.top + a.w * 0.55, b.x - b.w / 2 + 0.4, b.top + b.w * 0.55, rise, width, color, alpha);
}

// The floor of the canyon under a row.
function canyonFloor(g: G, rnd: Rnd, x1: number, x2: number, y: number) {
  handLine(g, rnd, x1, y, x2, y, 1.5, SANDSTONE, 0.7);
}

// The Entangled Canyon's first chapter. Left, the attempt to write the coast
// down: a column of spins, and beside each one the numbers the record needs
// once that spin is added, as a row of dots. One dot before any spin, and
// every spin doubles the row, so five spins already need thirty-two and the
// last row runs off. Right, the canyon that holds the same record: a pillar
// for every site, and an arch from each to the next. The last pillar stands
// alone, with no arch to it: a product state. The bracket around three dots
// is the tiny corner of that space the real states use, in the pigment of the
// arches that are built from it.
const paintRecord: PlatePainter = (g, r, rnd) => {
  const spinX = r.x + 9;
  const dotX = r.x + 23;
  const gap = 4.3;
  const pitch = 14;
  const top = r.y + 7;
  for (let row = 0; row < 6; row++) {
    const y = top + row * pitch;
    if (row > 0) spin(g, rnd, spinX, y, 10, rnd() < 0.5, CHALK);
    const count = 2 ** row;
    for (let d = 0; d < count; d++) {
      const fade = row === 5 ? Math.max(0.14, Math.min(1, (count - d) / 16)) : 1;
      g.fillStyle(CHALK, 0.88 * fade);
      g.fillCircle(dotX + d * gap + jitter(rnd, 0.4), y + jitter(rnd, 0.5), 1.35);
    }
  }

  const right = r.x + r.w - 3;
  farRim(g, rnd, r.x + 184, right, r.y + 25, r.x + 262, 17);
  const n: Row = { x0: r.x + 206, step: 31, sites: 6, top: r.y + 37, base: r.y + r.h - 4, w: 13, uneven: 1 };
  canyonFloor(g, rnd, r.x + 188, right, n.base);
  const sites = pillars(g, rnd, n);
  for (let i = 0; i + 1 < n.sites; i++) bond(g, rnd, sites[i], sites[i + 1], 8, 3, WHITE_GOLD, 0.95);
  pillar(g, rnd, right - 14, n.top + 10, n.base, 12);

  // The corner: the last three dots of the sixteen, bracketed, and a few
  // dashes leading from the bracket to the canyon.
  const cornerX = dotX + 15 * gap + 4;
  const cornerY = top + 4 * pitch;
  const cornerBack = dotX + 12.5 * gap;
  handPath(
    g,
    rnd,
    [
      { x: cornerBack, y: cornerY - 4.6 },
      { x: cornerX, y: cornerY - 4.6 },
      { x: cornerX, y: cornerY + 4.6 },
      { x: cornerBack, y: cornerY + 4.6 },
    ],
    1.5,
    WHITE_GOLD,
    0.95
  );
  const fromX = cornerX + 3;
  const toX = n.x0 - 12;
  for (let k = 0; k < 6; k++) {
    const t0 = 0.06 + k * 0.16;
    const t1 = t0 + 0.09;
    const toY = n.top + 14;
    handLine(g, rnd, fromX + (toX - fromX) * t0, cornerY + (toY - cornerY) * t0, fromX + (toX - fromX) * t1, cornerY + (toY - cornerY) * t1, 1.4, WHITE_GOLD, 0.6);
  }
};

// The dashed outline of a region: the pillars `from` to `to` of a row, cut
// out in the middle of the arches at either end.
function cutOutline(g: G, rnd: Rnd, n: Row, from: number, to: number) {
  const left = rowX(n, from) - n.step / 2;
  const right = rowX(n, to) + n.step / 2;
  const top = n.top - 5;
  const bottom = n.base + 3;
  const loop: P[] = [];
  for (let x = left; x <= right; x += 2.2) loop.push({ x, y: top });
  for (let y = top; y <= bottom; y += 2.2) loop.push({ x: right, y });
  for (let x = right; x >= left; x -= 2.2) loop.push({ x, y: bottom });
  for (let y = bottom; y >= top; y -= 2.2) loop.push({ x: left, y });
  for (let k = 0; k + 3 < loop.length; k += 5) handPath(g, rnd, loop.slice(k, k + 4), 1.4, CHALK, 0.85);
}

// The Entangled Canyon's second chapter: the area law, and its loss. Left,
// the same row of pillars twice, with a small region cut out above and a
// large one below. The arches inside are calm and so are those outside, and
// the bright ones are those the cut goes through: two above and two below,
// since what a region shares with the rest lives on its boundary and not in
// its size. Right, the same two cuts after the Decoherence has worked on the
// middles. Every pillar inside now sends an arc of its own out across the
// outline, two above and five below, so what is shared grows with the region.
// The cut arches are drawn as thick as an arch can be, they are still two,
// and they crack.
const paintAreaLaw: PlatePainter = (g, r, rnd) => {
  const regions: { base: number; from: number; to: number; links: [number, number][] }[] = [
    { base: r.y + 38, from: 3, to: 4, links: [[3, 1], [4, 6]] },
    { base: r.y + r.h - 5, from: 2, to: 6, links: [[2, 0], [3, 1], [4, 8], [5, 7], [6, 8]] },
  ];
  for (const [x0, lost] of [
    [r.x + 16, false],
    [r.x + 246, true],
  ] as const) {
    for (const region of regions) {
      const n: Row = { x0, step: 20, sites: 9, top: region.base - 21, base: region.base, w: 6.5 };
      const sites = pillars(g, rnd, n, 0.8);
      for (let i = 0; i + 1 < n.sites; i++) {
        const cut = i === region.from - 1 || i === region.to;
        bond(g, rnd, sites[i], sites[i + 1], 4.5, cut ? (lost ? 4.6 : 2.8) : 1.5, cut ? WHITE_GOLD : YELLOW_OCHRE, cut ? 1 : 0.55);
      }
      cutOutline(g, rnd, n, region.from, region.to);
      if (!lost) continue;
      for (const i of [region.from - 1, region.to]) {
        const x = rowX(n, i) + n.step * 0.5 + 3;
        const crack = [-1.5, 1.4, 3.6, 7].map((down, k) => ({ x: x + (k % 2) * 2.2, y: n.top + down }));
        g.lineStyle(1.7, CHARCOAL, 1);
        g.strokePoints(crack, false);
      }
      for (const [a, b] of region.links) {
        const xa = rowX(n, a);
        const xb = rowX(n, b);
        const rise = 5 + Math.abs(b - a) * 2.6;
        const pts: P[] = [];
        for (let k = 0; k <= 10; k++) pts.push({ x: xa + ((xb - xa) * k) / 10, y: n.top - 1 - Math.sin((k / 10) * Math.PI) * rise });
        handPath(g, rnd, pts, 1.4, CHALK, 0.9);
        g.fillStyle(CHALK, 1);
        g.fillCircle(xa, n.top - 1, 1.9);
      }
    }
  }
};

// A kagome lattice: triangles joined at their corners, with a hexagonal hole
// between every six of them. It is three families of straight lines, each
// family two triangle heights apart and turned by a third of a half turn
// from the next; where three lines would meet they do not, and that is the
// hole. Every crossing is a site and has four neighbors, two along each of
// its two lines. A grain is where the lattice sits and how far it is turned.
// The lattice is drawn only where `inside` allows, so the edge of a piece
// cuts through triangles and hexagons wherever it happens to run. Triangles
// that lie whole inside are washed; the lines are drawn up to the edge.
interface Grain {
  x: number;
  y: number;
  turn: number;
}

type Inside = (x: number, y: number) => boolean;

function kagome(g: G, rnd: Rnd, a: number, grain: Grain, reach: number, inside: Inside) {
  const h = (a * Math.sqrt(3)) / 2;
  const cos = Math.cos(grain.turn);
  const sin = Math.sin(grain.turn);
  const at = (u: number, v: number): P => ({ x: grain.x + u * cos - v * sin, y: grain.y + u * sin + v * cos });
  const count = Math.ceil(reach / a) + 2;

  g.fillStyle(MINERAL_GREEN, 0.4);
  for (let n2 = -count; n2 <= count; n2++) {
    for (let n1 = -count; n1 <= count; n1++) {
      const u = n1 * 2 * a + n2 * a;
      const v = n2 * 2 * h;
      if (Math.hypot(u, v) > reach + 2 * a) continue;
      const pair = [
        [at(u, v), at(u + a, v), at(u + a / 2, v + h)],
        [at(u + a, v), at(u + 2 * a, v), at(u + 1.5 * a, v - h)],
      ];
      for (const [p, q, t] of pair) {
        if (inside(p.x, p.y) && inside(q.x, q.y) && inside(t.x, t.y)) g.fillTriangle(p.x, p.y, q.x, q.y, t.x, t.y);
      }
    }
  }

  // The three families: along the rows of sites, and along the two slopes.
  const families = [
    { du: 1, dv: 0, u0: 0, v0: 0, su: 0, sv: 2 * h },
    { du: 0.5, dv: Math.sqrt(3) / 2, u0: 0, v0: 0, su: 2 * a, sv: 0 },
    { du: -0.5, dv: Math.sqrt(3) / 2, u0: a, v0: 0, su: 2 * a, sv: 0 },
  ];
  for (const f of families) {
    for (let n = -count; n <= count; n++) {
      let from: P | undefined;
      let to: P | undefined;
      const stroke = () => {
        if (from && to && Math.hypot(to.x - from.x, to.y - from.y) >= 2.5) handLine(g, rnd, from.x, from.y, to.x, to.y, 1.3, MINERAL_GREEN, 0.95);
        from = undefined;
        to = undefined;
      };
      for (let t = -reach; t <= reach; t += 0.75) {
        const p = at(f.u0 + n * f.su + f.du * t, f.v0 + n * f.sv + f.dv * t);
        if (inside(p.x, p.y)) {
          from = from ?? p;
          to = p;
        } else {
          stroke();
        }
      }
      stroke();
    }
  }
}

// A fracture line through the mineral: a jagged run of points, either from
// top to bottom (`upright`) or from side to side, carried on past both ends.
interface Fracture {
  upright: boolean;
  pts: P[];
}

// How far a point lies to the far side of a fracture, negative on the near
// side.
function fractureOffset(f: Fracture, x: number, y: number): number {
  const along = f.upright ? y : x;
  const across = f.upright ? x : y;
  const u = (p: P) => (f.upright ? p.y : p.x);
  const v = (p: P) => (f.upright ? p.x : p.y);
  let line = v(f.pts[0]);
  for (let k = 0; k + 1 < f.pts.length; k++) {
    const p = f.pts[k];
    const q = f.pts[k + 1];
    if (along >= u(p)) line = along >= u(q) ? v(q) : v(p) + ((v(q) - v(p)) * (along - u(p))) / (u(q) - u(p));
  }
  return across - line;
}

// The piece a point belongs to, named by the side of every fracture it lies
// on, or -1 in the open seam of a fracture.
function pieceAt(fractures: Fracture[], seam: number, x: number, y: number): number {
  let piece = 0;
  for (let k = 0; k < fractures.length; k++) {
    const off = fractureOffset(fractures[k], x, y);
    if (Math.abs(off) < seam / 2) return -1;
    if (off > 0) piece |= 1 << k;
  }
  return piece;
}

function inOutline(outline: P[], x: number, y: number): boolean {
  let within = false;
  for (let k = 0, j = outline.length - 1; k < outline.length; j = k++) {
    const p = outline[k];
    const q = outline[j];
    if (p.y > y !== q.y > y && x < p.x + ((q.x - p.x) * (y - p.y)) / (q.y - p.y)) within = !within;
  }
  return within;
}

// A fracture as it shows on the body: the jagged line itself, in charcoal
// for the shadow of the seam, wherever it runs through the body.
function fractureShadow(g: G, rnd: Rnd, f: Fracture, inside: Inside) {
  let run: P[] = [];
  const end = () => {
    if (run.length > 1) handPath(g, rnd, run, 1.8, CHARCOAL, 0.95);
    run = [];
  };
  for (let k = 0; k + 1 < f.pts.length; k++) {
    const p = f.pts[k];
    const q = f.pts[k + 1];
    const steps = Math.max(1, Math.round(Math.hypot(q.x - p.x, q.y - p.y) / 3));
    for (let s = 0; s <= steps; s++) {
      const at = { x: p.x + ((q.x - p.x) * s) / steps, y: p.y + ((q.y - p.y) * s) / steps };
      if (inside(at.x, at.y)) run.push(at);
      else end();
    }
  }
  end();
}

// A body of the mineral: an outline, the kagome lattice inside it, and the
// fractures across it. The fractures cut the body into pieces. Each piece is
// a grain of its own, its lattice set and turned a little differently from
// its neighbors', so no line runs on across a seam; with no fracture the
// body is one grain and every line runs from edge to edge. Nothing else is
// painted inside a piece. The outline is drawn last, in the green.
function mineralBody(g: G, rnd: Rnd, a: number, outline: P[], fractures: Fracture[], seam: number, turn: number) {
  const within: Inside = (x, y) => inOutline(outline, x, y);
  const boxes = new Map<number, { x0: number; y0: number; x1: number; y1: number }>();
  const xs = outline.map((p) => p.x);
  const ys = outline.map((p) => p.y);
  for (let y = Math.min(...ys); y <= Math.max(...ys); y += 2) {
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += 2) {
      if (!within(x, y)) continue;
      const piece = pieceAt(fractures, seam, x, y);
      if (piece < 0) continue;
      const box = boxes.get(piece);
      if (!box) boxes.set(piece, { x0: x, y0: y, x1: x, y1: y });
      else {
        box.x0 = Math.min(box.x0, x);
        box.y0 = Math.min(box.y0, y);
        box.x1 = Math.max(box.x1, x);
        box.y1 = Math.max(box.y1, y);
      }
    }
  }
  for (const [piece, box] of boxes) {
    const grain = {
      x: (box.x0 + box.x1) / 2 + jitter(rnd, a),
      y: (box.y0 + box.y1) / 2 + jitter(rnd, a),
      turn: fractures.length ? jitter(rnd, turn) : 0,
    };
    const reach = Math.hypot(box.x1 - box.x0, box.y1 - box.y0) / 2 + 2 * a;
    kagome(g, rnd, a, grain, reach, (x, y) => within(x, y) && pieceAt(fractures, seam, x, y) === piece);
  }
  for (const f of fractures) fractureShadow(g, rnd, f, within);

  const edge: P[] = [];
  for (let k = 0; k < outline.length; k++) {
    const p = outline[k];
    const q = outline[(k + 1) % outline.length];
    const steps = Math.max(1, Math.round(Math.hypot(q.x - p.x, q.y - p.y) / 7));
    for (let s = 0; s < steps; s++) edge.push({ x: p.x + ((q.x - p.x) * s) / steps, y: p.y + ((q.y - p.y) * s) / steps });
  }
  handPath(g, rnd, edge, 1.7, MINERAL_GREEN, 0.95, true);
}

const MINERAL_A = 5;

// The Entangled Canyon's pass: the Polycrystalline Herbertsmithite Golem,
// astride the last bridge of the canyon. Its outline is a blocky figure, a head, both
// arms held out with the forearms hanging, a trunk and two legs, and its
// inside is the kagome lattice of the mineral, broken by fracture lines into
// grains. Every grain is blank: a spin liquid keeps no arrow on any site,
// and what the golem was lived in no one piece, so there is nothing inside a
// piece to paint. The traveler stands on the ridge before it, and on either
// side the pillars and arches of the canyon go on.
const paintHerbertsmithiteGolem: PlatePainter = (g, r, rnd) => {
  const cx = r.x + 268;
  const floor = r.y + r.h - 1;
  const way = r.y + 68;
  const before: Row = { x0: r.x + 14, step: 32, sites: 4, top: r.y + 24, base: floor, w: 13, uneven: 1 };
  const behind: Row = { x0: r.x + 378, step: 32, sites: 2, top: r.y + 33, base: floor, w: 13, uneven: 1 };
  for (const n of [before, behind]) {
    const sites = pillars(g, rnd, n, 0.9);
    for (let i = 0; i + 1 < n.sites; i++) bond(g, rnd, sites[i], sites[i + 1], 8, 3, WHITE_GOLD, 0.9);
  }

  // The two ridges the way runs on, and the bridge between them.
  const gapLeft = cx - 42;
  const gapRight = cx + 42;
  for (const [x1, x2, out1, out2] of [
    [r.x + 140, gapLeft, -5, 6],
    [gapRight, r.x + 352, -6, 5],
  ]) {
    g.fillStyle(SANDSTONE, 0.72);
    g.fillPoints([{ x: x1, y: way }, { x: x2, y: way }, { x: x2 + out2 * 0.3, y: way + 8 }, { x: x2 + out2, y: floor }, { x: x1 + out1, y: floor }, { x: x1 + out1 * 0.3, y: way + 7 }], true);
    handLine(g, rnd, x1 + out1 * 0.3, way + 6.5, x2 + out2 * 0.3, way + 7, 2, SANDSTONE_DARK, 0.75);
    handLine(g, rnd, x1 + out1 * 0.7, way + 12, x2 + out2 * 0.7, way + 12, 1.2, SANDSTONE_DARK, 0.7);
  }
  naturalArch(g, rnd, gapLeft - 1, way, gapRight + 1, way, 0, 5, SANDSTONE, 0.75);
  handLine(g, rnd, r.x + 139, way, r.x + 353, way, 2.4, WHITE_GOLD, 0.95);

  const size = 0.82;
  const at = (x: number, y: number): P => ({ x: cx + x * size, y: way + (y - 40) * size });
  const outline = [
    at(-11, -40),
    at(10, -41),
    at(12, -27),
    at(55, -28),
    at(57, 9),
    at(42, 10),
    at(41, -7),
    at(25, -6),
    at(24, 40),
    at(5, 40),
    at(4, 17),
    at(-4, 17),
    at(-5, 40),
    at(-25, 40),
    at(-24, -6),
    at(-41, -7),
    at(-43, 10),
    at(-57, 9),
    at(-56, -27),
    at(-12, -27),
  ];
  const fractures: Fracture[] = [
    { upright: true, pts: [at(15, -45), at(9, -27), at(2, -17), at(7, -6), at(-3, 4), at(3, 12), at(0, 45)] },
    { upright: true, pts: [at(-36, -45), at(-30, -20), at(-37, -12), at(-33, 45)] },
    { upright: true, pts: [at(31, -45), at(37, -19), at(31, -10), at(34, 45)] },
    { upright: false, pts: [at(-62, -6), at(-46, -10), at(-28, -5), at(-12, -10), at(8, -5), at(26, -10), at(46, -5), at(62, -9)] },
    { upright: false, pts: [at(-62, 17), at(-15, 13), at(0, 19), at(15, 14), at(62, 18)] },
  ];
  wash(g, rnd, outline, MINERAL_GREEN, 0.08);
  mineralBody(g, rnd, MINERAL_A * 0.9, outline, fractures, 2.6, 0.3);

  lozenge(g, rnd, r.x + 178, way - 11, 9, CHALK);
};

// The slab of mineral the last chapter is told on: a block with its corners
// knocked off, around (x, y).
const slabOutline = (x: number, y: number): P[] => [
  { x: x - 36, y: y - 31 },
  { x: x + 34, y: y - 32 },
  { x: x + 45, y: y - 16 },
  { x: x + 46, y: y + 18 },
  { x: x + 33, y: y + 31 },
  { x: x - 35, y: y + 32 },
  { x: x - 46, y: y + 17 },
  { x: x - 45, y: y - 17 },
];

// The Entangled Canyon's last chapter. Left, the fractured mineral: the slab in
// grains, no line of one running on into the next. Middle, the fracture
// lines sealed: the same slab as one grain, every line of the lattice
// running from edge to edge, and one thin wash laid across all of it in a
// single stroke that overruns both ends, for the one state that no piece was
// holding and that lives on every piece at once. The right third is what
// lies past the canyon: still water at dusk, islets of spruce, reeds, and the
// two rings one pebble makes in it.
const paintMineralSealed: PlatePainter = (g, r, rnd) => {
  const mid = r.y + r.h / 2;
  const brokenX = r.x + 62;
  const wholeX = r.x + 196;

  const at = (x: number, y: number): P => ({ x: brokenX + x, y: mid + y });
  const fractures: Fracture[] = [
    { upright: true, pts: [at(-18, -36), at(-9, -18), at(-18, -4), at(-10, 10), at(-16, 36)] },
    { upright: true, pts: [at(18, -36), at(11, -12), at(20, 4), at(12, 36)] },
    { upright: false, pts: [at(-50, 3), at(-24, -4), at(-4, 5), at(14, -5), at(50, 2)] },
  ];
  mineralBody(g, rnd, MINERAL_A, slabOutline(brokenX, mid), fractures, 3.4, 0.3);

  mineralBody(g, rnd, MINERAL_A, slabOutline(wholeX, mid), [], 0, 0);
  wash(
    g,
    rnd,
    [
      { x: wholeX - 60, y: mid - 27 },
      { x: wholeX + 50, y: mid - 36 },
      { x: wholeX + 62, y: mid + 27 },
      { x: wholeX - 50, y: mid + 36 },
    ],
    YELLOW_OCHRE,
    0.14
  );

  const shore = r.x + 298;
  const farShore = r.x + r.w - 3;
  wash(
    g,
    rnd,
    [
      { x: shore + 3, y: r.y + 26 },
      { x: farShore, y: r.y + 25 },
      { x: farShore - 2, y: r.y + 82 },
      { x: shore, y: r.y + 81 },
    ],
    LAKE_BLUE,
    0.4
  );
  islet(g, rnd, shore + 34, r.y + 28, 24, 5);
  islet(g, rnd, shore + 94, r.y + 29, 18, 4, 11);
  islet(g, rnd, shore + 74, r.y + 58, 17, 3, 16);
  glint(g, rnd, shore + 14, r.y + 41, 34);
  glint(g, rnd, shore + 94, r.y + 48, 24);
  glint(g, rnd, shore + 60, r.y + 76, 40);
  for (const x of [shore + 28, shore + 47]) {
    g.lineStyle(1.4, CHALK, 0.9);
    g.strokeEllipse(x, r.y + 60, 14, 6);
    g.lineStyle(1, CHALK, 0.4);
    g.strokeEllipse(x, r.y + 60, 20, 9);
  }
  g.fillStyle(CHALK, 0.95);
  g.fillCircle(shore + 37.5, r.y + 53, 1.5);
  reeds(g, rnd, shore + 12, r.y + 70);
  reeds(g, rnd, shore + 108, r.y + 76);
};

export const PLATES: Record<string, PlatePainter> = {
  '7-history': paintRecord,
  '7-decoherence': paintAreaLaw,
  '7-pass': paintHerbertsmithiteGolem,
  '7-release': paintMineralSealed,
};
