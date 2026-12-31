import type { Facet, Pt, Shape, SheetCut } from './crystalHabits';

// How the game paints a crystal, for its own crystals (art/crystals.ts) and
// for the grains of a golem (art/golem/cut.ts) alike. A canvas is all it
// needs.
//
// The light comes from the upper left. A facet is flat, so what it does with
// the light is even across it: it goes over slowly from one side to the other,
// a facet turned away from the light glows a little at its far end, where
// light that went through the body comes out, and a reflection is a straight
// band and never a round spot. An edge between two facets is a thin bevel and
// catches the light.

type Rgb = [number, number, number];
const channels = (c: number): Rgb => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
const css = ([r, g, b]: Rgb, alpha = 1) => `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},${alpha})`;
const toward = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const luminance = ([r, g, b]: Rgb) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

const WHITE: Rgb = [255, 255, 255];
const SHADE: Rgb = [24, 20, 62];
const SLATE: Rgb = [112, 122, 156];
// A crystal's colour is held between these luminances: a white one keeps room
// above it for its lit facets, a black one enough light to show that it has
// any.
const PALEST = 0.8;
const DARKEST = 0.2;
const FULLEST = 1.4;

function body(color: number): Rgb {
  const c = channels(color);
  const l = luminance(c);
  if (l > PALEST) return c.map((v) => (v * PALEST) / l) as Rgb;
  if (l < DARKEST) return toward(c, SLATE, (DARKEST - l) * 1.9);
  return c;
}
// The colour of a facet of the given tone.
function toned(base: Rgb, tone: number): Rgb {
  if (tone >= 0) {
    // First its own colour at full strength and only then white, so that a lit
    // facet is bright and not chalky. A dark crystal stays one: its lit facets
    // are lighter than the others and never pale.
    const full = base.map((v) => v * Math.min(FULLEST, 255 / Math.max(...base, 1))) as Rgb;
    const k = Math.min(1, tone / 62);
    return toward(toward(base, full, Math.min(1, k * 1.5)), WHITE, (0.66 * k * k + 0.12 * k) * (0.35 + 0.65 * Math.min(1, luminance(base) / 0.45)));
  }
  const k = Math.min(60, -tone);
  return toward(base.map((v) => v * (1 - k * 0.0115)) as Rgb, SHADE, k * 0.005);
}

export interface Finish {
  // Widths of the outline and of an edge, in the units of the shape.
  outline: number;
  edge: number;
  // The world's light on the sides that face it (art/biomes.ts's `rim`).
  rim?: { color: number; from: 'above' | 'below'; width: number };
  // Whether its brightest facets carry a reflection.
  gloss?: boolean;
}

// Where the world's light comes from, on screen: always a little to the right,
// across from the light the facets are painted with, so it falls on the sides
// that light leaves dark.
const RIM_DIR = { above: { x: 0.6, y: -0.8 }, below: { x: 0.6, y: 0.8 } };
// The direction the light of the facets travels.
const LIGHT = { x: 0.55, y: 0.835 };

function trace(ctx: CanvasRenderingContext2D, points: Pt[]) {
  ctx.beginPath();
  for (const p of points) ctx.lineTo(p.x, p.y);
  ctx.closePath();
}

export function paintCrystal(ctx: CanvasRenderingContext2D, shape: Shape, color: number, finish: Finish) {
  const base = body(color);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const f of shape.facets) paintFacet(ctx, f, base);

  ctx.save();
  trace(ctx, shape.outline);
  ctx.clip();
  if (shape.cut) paintCut(ctx, shape.facets, shape.cut, base);
  else if (shape.sheet) paintLattice(ctx, shape.facets[0], shape.sheet, base);
  if (finish.gloss) paintGloss(ctx, shape.facets);
  paintEdges(ctx, shape.facets, base, finish.edge);
  if (finish.rim) paintRim(ctx, shape.outline, finish.rim, finish.outline);
  ctx.restore();

  ctx.strokeStyle = css(toward(base.map((v) => v * 0.3) as Rgb, SHADE, 0.35));
  ctx.lineWidth = finish.outline;
  trace(ctx, shape.outline);
  ctx.stroke();
  ctx.restore();
}

function paintFacet(ctx: CanvasRenderingContext2D, { points, tone }: Facet, base: Rgb) {
  const along = points.map((p) => p.x * LIGHT.x + p.y * LIGHT.y);
  const [from, to] = [Math.min(...along), Math.max(...along)];
  const g = ctx.createLinearGradient(LIGHT.x * from, LIGHT.y * from, LIGHT.x * to, LIGHT.y * to);
  const stops = tone > 0 ? [[0, 9], [0.55, 0], [1, -9]] : [[0, -7], [0.5, -2], [1, 13]];
  for (const [t, d] of stops) g.addColorStop(t, css(toned(base, tone + d)));
  ctx.fillStyle = g;
  trace(ctx, points);
  ctx.fill();
  // Closes the seam between two facets.
  ctx.strokeStyle = g;
  ctx.lineWidth = 0.01 * (to - from);
  ctx.stroke();
}

// The bevels: each edge two facets share, a dark line with a lit one on the
// side of the light.
function paintEdges(ctx: CanvasRenderingContext2D, facets: Facet[], base: Rgb, width: number) {
  const same = (a: Pt, b: Pt) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < width * 0.05;
  const edges = facets.flatMap(({ points, tone }) => points.map((p, i) => ({ p, q: points[(i + 1) % points.length], tone })));
  edges.forEach((e, i) => {
    const other = edges.slice(i + 1).find((o) => (same(e.p, o.q) && same(e.q, o.p)) || (same(e.p, o.p) && same(e.q, o.q)));
    if (!other) return;
    const line = (dx: number, dy: number, style: string, w: number) => {
      ctx.strokeStyle = style;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(e.p.x + dx, e.p.y + dy);
      ctx.lineTo(e.q.x + dx, e.q.y + dy);
      ctx.stroke();
    };
    line(width * 0.35, width * 0.4, css(toned(base, -52), 0.5), width * 1.2);
    line(-width * 0.25, -width * 0.3, css(toned(base, Math.max(e.tone, other.tone) + 34), 0.9), width);
  });
}

// Two parallel bands across the brightest facet, and a breath of the same on
// the next one, all cut to their facet.
function paintGloss(ctx: CanvasRenderingContext2D, facets: Facet[]) {
  const lit = [...facets].sort((a, b) => b.tone - a.tone).slice(0, 2);
  lit.forEach(({ points }, i) => {
    const xs = points.map((p) => p.x);
    const ys = points.map((p) => p.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const [w, h] = [x1 - x0, y1 - y0];
    const lean = 0.45 * h;
    ctx.save();
    trace(ctx, points);
    ctx.clip();
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    const strength = i ? 0.16 : 0.62;
    g.addColorStop(0, `rgba(255,255,255,${strength})`);
    g.addColorStop(1, `rgba(255,255,255,${strength * 0.25})`);
    ctx.fillStyle = g;
    for (const [at, wide] of [[0.3, 0.17], [0.56, 0.055]]) {
      const x = x0 + at * w;
      trace(ctx, [{ x: x + lean / 2, y: y0 }, { x: x + wide * w + lean / 2, y: y0 }, { x: x + wide * w - lean / 2, y: y1 }, { x: x - lean / 2, y: y1 }]);
      ctx.fill();
    }
    ctx.restore();
  });
}

// The lattice points of a sheet, faint: the cell its outline is cut to, once
// more, small and repeated.
const CELLS = 9;
function paintLattice(ctx: CanvasRenderingContext2D, top: Facet, corners: number, base: Rgb) {
  const mid = { x: 0, y: 0 };
  for (const p of top.points) {
    mid.x += p.x / corners;
    mid.y += p.y / corners;
  }
  // Two lattice vectors that lie in the sheet's own plane: along two edges.
  const [a, b, c] = corners === 6 ? [mid, top.points[0], top.points[1]] : [top.points[0], top.points[1], top.points[corners - 1]];
  const n = corners === 6 ? CELLS / 2 : CELLS - 1;
  const u = { x: (b.x - a.x) / n, y: (b.y - a.y) / n };
  const v = { x: (c.x - a.x) / n, y: (c.y - a.y) / n };
  const r = 0.1 * Math.max(Math.hypot(u.x, u.y), Math.hypot(v.x, v.y));
  ctx.save();
  trace(ctx, top.points);
  ctx.clip();
  ctx.fillStyle = css(toned(base, -38), 0.34);
  for (let i = -2 * CELLS; i <= 2 * CELLS; i++) {
    for (let j = -2 * CELLS; j <= 2 * CELLS; j++) {
      ctx.beginPath();
      ctx.ellipse(mid.x + i * u.x + j * v.x, mid.y + i * u.y + j * v.y, r, r * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// The marks of a sheet of a stack, which tell its material from the others': a honeycomb
// on six corners, a square net on four, a triangular one on three or, there, the domains
// of a super-moiré, and along its edge its atomic layers.
const NET = 5;
function paintCut(ctx: CanvasRenderingContext2D, [{ points: top }, ...sides]: Facet[], { layers, on, domains }: SheetCut, base: Rgb) {
  const [a, b] = top;
  const c = top[top.length - 1];
  const mid = { x: top.reduce((s, p) => s + p.x, 0) / top.length, y: top.reduce((s, p) => s + p.y, 0) / top.length };
  const from = (o: Pt, u: Pt, v: Pt, i: number, j: number): Pt => ({ x: o.x + (u.x - o.x) * i + (v.x - o.x) * j, y: o.y + (u.y - o.y) * i + (v.y - o.y) * j });
  const width = 0.02 * Math.hypot(b.x - a.x, b.y - a.y) + 0.01 * Math.hypot(top[2].x - a.x, top[2].y - a.y);
  ctx.save();
  trace(ctx, top);
  ctx.clip();
  ctx.strokeStyle = css(toned(base, -46), 0.75);
  ctx.fillStyle = css(toned(base, -44), 0.7);
  ctx.lineWidth = width;
  const line = (p: Pt, q: Pt) => {
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.stroke();
  };
  if (domains) {
    for (let i = 0; i < domains; i++) {
      for (let j = 0; i + j < domains - 1; j++) {
        trace(ctx, [[i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([k, l]) => from(a, b, c, k / domains, l / domains)));
        ctx.fill();
      }
    }
  } else if (top.length === 6) {
    // Two lattice vectors of the honeycomb, each cell drawn by three of its bonds.
    const n = NET / 2;
    for (let i = -NET; i <= NET; i++) {
      for (let j = -NET; j <= NET; j++) {
        const o = [i / n, j / n];
        const site = from(mid, a, b, o[0] + 1 / (3 * n), o[1] + 1 / (3 * n));
        for (const [k, l] of [[2, -1], [-1, 2], [-1, -1]]) line(site, from(mid, a, b, o[0] + (1 + k) / (3 * n), o[1] + (1 + l) / (3 * n)));
      }
    }
  } else {
    for (let i = 1; i < NET; i++) {
      line(from(a, b, c, i / NET, 0), from(a, b, c, i / NET, top.length === 4 ? 1 : 1 - i / NET));
      line(from(a, b, c, 0, i / NET), from(a, b, c, top.length === 4 ? 1 : 1 - i / NET, i / NET));
      if (top.length === 3) line(from(a, b, c, i / NET, 0), from(a, b, c, 0, i / NET));
    }
  }
  ctx.restore();

  const count = layers + (on === undefined ? 0 : 1);
  for (const { points: [p, downP, downQ, q], tone } of sides) {
    const at = (t: number) => [from(p, downP, q, t, 0), from(q, downQ, p, t, 0)];
    if (on !== undefined) {
      const [left, right] = at(layers / count);
      ctx.fillStyle = css(toned(body(on), tone));
      trace(ctx, [left, downP, downQ, right]);
      ctx.fill();
    }
    ctx.lineWidth = (0.34 * Math.hypot(downP.x - p.x, downP.y - p.y)) / count;
    ctx.strokeStyle = css(toned(base, -58));
    for (let i = 1; i < count; i++) line(...(at(i / count) as [Pt, Pt]));
  }
}

// Light on the body and never a second outline: it lies inside the dark
// outline, only on the edges that face the world's light, the more the more
// they do.
function paintRim(ctx: CanvasRenderingContext2D, outline: Pt[], { color, from, width }: NonNullable<Finish['rim']>, line: number) {
  const rgb = channels(color);
  const dir = RIM_DIR[from];
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length];
    const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const facing = ((q.y - p.y) * dir.x - (q.x - p.x) * dir.y) / len;
    if (facing <= 0.05) return;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    for (const [wide, alpha] of [[4.6, 0.12], [3, 0.2], [1, 0.75]]) {
      ctx.strokeStyle = css(rgb, alpha * facing);
      ctx.lineWidth = line + 2 * wide * width;
      ctx.stroke();
    }
  });
}
