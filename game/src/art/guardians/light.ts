// What a guardian is drawn with: lines of light, points of light, and the dark
// they stand out from. A guardian is not a person. It is a presence built out
// of its own physics, and the only thing it shares with a body is a bright
// oval where a head would be and a body under it, which narrows below two
// shoulders or widens like a gown: no face, no hands, no clothes.
//
// Units are the avatar builders' own: the origin is the chest, one unit is one
// game pixel at scale 1, and a whole figure stands inside x -40..40 and
// y -45..35 (figure.ts).

export interface Pt {
  x: number;
  y: number;
}
export type Ctx = CanvasRenderingContext2D;

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const css = (c: number, alpha = 1) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${alpha})`;

// The point at `t` (0..1) of a smooth curve through the given points.
export function along(points: Pt[], t: number): Pt {
  const n = points.length - 1;
  const at = clamp(t) * n;
  const i = Math.min(n - 1, Math.floor(at));
  const f = at - i;
  const [a, b, c, d] = [points[Math.max(0, i - 1)], points[i], points[i + 1], points[Math.min(n, i + 2)]];
  const spline = (p: number, q: number, r: number, s: number) => q + 0.5 * f * (r - p + f * (2 * p - 5 * q + 4 * r - s + f * (3 * (q - r) + s - p)));
  return { x: spline(a.x, b.x, c.x, d.x), y: spline(a.y, b.y, c.y, d.y) };
}
export const mirror = (points: Pt[]): Pt[] => points.map((p) => ({ x: -p.x, y: p.y }));
// Traces `at` over 0..1 into the current path.
export const curve = (ctx: Ctx, at: (u: number) => Pt, steps = 48) => () => {
  for (let i = 0; i <= steps; i++) {
    const p = at(i / steps);
    if (i) ctx.lineTo(p.x, p.y);
    else ctx.moveTo(p.x, p.y);
  }
};
export const segment = (ctx: Ctx, p: Pt, q: Pt) => () => {
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(q.x, q.y);
};
export const ring = (ctx: Ctx, x: number, y: number, rx: number, ry = rx, from = 0, to = 2 * Math.PI) => () => {
  ctx.moveTo(x + rx * Math.cos(from), y + ry * Math.sin(from));
  ctx.ellipse(x, y, rx, ry, 0, from, to);
};

// Soft light around a point.
export function bloom(ctx: Ctx, x: number, y: number, r: number, color: number, alpha: number) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  for (const [t, a] of [[0, 1], [0.25, 0.55], [0.55, 0.18], [1, 0]]) g.addColorStop(t, css(color, alpha * a));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

// A point that shines: a white heart in its own colour.
export function orb(ctx: Ctx, x: number, y: number, r: number, color: number, alpha = 1) {
  bloom(ctx, x, y, r * 2.6, color, 0.6 * alpha);
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, css(0xffffff, alpha));
  g.addColorStop(0.45, css(0xffffff, 0.9 * alpha));
  g.addColorStop(0.7, css(color, 0.9 * alpha));
  g.addColorStop(1, css(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

// A line of light: a wide faint one under a thin bright one.
export function glowLine(ctx: Ctx, draw: () => void, width: number, color: number, core = 0xffffff, alpha = 1) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const [w, c, a] of [[5, color, 0.1], [2.6, color, 0.26], [1, core, 0.95]]) {
    ctx.strokeStyle = css(c, a * alpha);
    ctx.lineWidth = width * w;
    ctx.beginPath();
    draw();
    ctx.stroke();
  }
}

// A line whose light runs along it: from nothing at u=0 to `alpha` at u=1, or
// however `light` says.
export function runningLine(ctx: Ctx, at: (u: number) => Pt, width: number, color: number, core: number, light: (u: number) => number, pieces = 48) {
  ctx.save();
  ctx.lineCap = 'butt';
  // Two pieces that meet share the pixels of the seam, and added up they make
  // it whole.
  ctx.globalCompositeOperation = 'lighter';
  for (const [w, c, a] of [[3.2, color, 0.2], [1, core, 0.95]]) {
    ctx.lineWidth = width * w;
    for (let i = 0; i < pieces; i++) {
      const alpha = a * light((i + 0.5) / pieces);
      if (alpha < 0.012) continue;
      const [p, q] = [at(i / pieces), at((i + 1) / pieces)];
      ctx.strokeStyle = css(c, alpha);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// The dark a body of light is seen against, on a pale ground as on a dark
// panel: the inside of a closed outline, deepest at the top and gone at the
// bottom.
export function veil(ctx: Ctx, outline: () => void, top: number, bottom: number, deep: number, tint: number, alpha = 0.78) {
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, css(tint, alpha));
  g.addColorStop(0.35, css(deep, alpha));
  g.addColorStop(1, css(deep, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  outline();
  ctx.closePath();
  ctx.fill();
}

// Where a head would be: an oval of light, brightest inside, with no feature on
// it at all.
export function mind(ctx: Ctx, color: number, deep: number, { x = 0, y = -27, rx = 4.1, ry = 5.6 } = {}) {
  bloom(ctx, x, y, ry * 2.6, color, 0.6);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(-0.12, -0.2, 0, 0, 0, 1);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.4, css(0xffffff, 0.96));
  g.addColorStop(0.78, css(color));
  g.addColorStop(1, css(deep));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// The two sides of a body from the neck over the shoulder and down, given its
// right one.
export const outlineOf = (ctx: Ctx, side: Pt[], steps = 40) => () => {
  for (let i = 0; i <= steps; i++) {
    const p = along(side, i / steps);
    ctx.lineTo(p.x, p.y);
  }
  for (let i = steps; i >= 0; i--) {
    const p = along(side, i / steps);
    ctx.lineTo(-p.x, p.y);
  }
};
