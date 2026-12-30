import { CHARCOAL, dab, handLine, handPath, jitter, wash } from './brush';
import type { G, Rnd } from './brush';

// The land of the worlds that more than one file paints: a world's own
// plates, the release plate of the world before it, whose right third looks
// ahead, and the signs the arc plates keep the worlds by. Each piece is a
// silhouette seen from the side, like everything else on the wall.

interface P {
  x: number;
  y: number;
}

// A smooth flat patch, laid twice like a wash but steady enough for a small
// shape.
function patch(g: G, rnd: Rnd, pts: P[], color: number, alpha: number, wobble = 0.5) {
  for (let pass = 0; pass < 2; pass++) {
    g.fillStyle(color, alpha);
    g.fillPoints(
      pts.map((p) => ({ x: p.x + jitter(rnd, wobble), y: p.y + jitter(rnd, wobble) })),
      true
    );
  }
}

// A low, long oval of ground, as corner points.
function ovalPoints(x: number, y: number, rx: number, ry: number): P[] {
  const pts: P[] = [];
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * Math.PI * 2;
    pts.push({ x: x + Math.cos(a) * rx, y: y + Math.sin(a) * ry });
  }
  return pts;
}

// A shoulder of a pass: low, wide and uneven ground that rises away from the way
// through. `foot` is where it begins, at the opening, and `reach` how far it runs,
// negative to the left. Returns the line of its top, from the foot outward, for what
// grows on it.
export function passShoulder(g: G, rnd: Rnd, foot: number, base: number, reach: number, height: number, color: number, alpha: number, line: { color: number; width?: number; alpha?: number }): P[] {
  const rise: [number, number][] = [
    [0, 0],
    [0.09, 0.27],
    [0.2, 0.38],
    [0.31, 0.72],
    [0.43, 0.79],
    [0.54, 1],
    [0.68, 0.9],
    [0.79, 0.6],
    [0.92, 0.47],
    [1.04, 0],
  ];
  const top = rise.map(([dx, dy]) => ({ x: foot + reach * dx + (dy ? jitter(rnd, Math.abs(reach) * 0.03) : 0), y: base - height * dy + (dy ? jitter(rnd, height * 0.06) : 0) }));
  patch(g, rnd, top, color, alpha);
  handPath(g, rnd, top, line.width ?? 1.4, line.color, line.alpha ?? 0.9);
  return top;
}

// A stroke of lightning, from (x, y) down `height`.
export function strike(g: G, rnd: Rnd, x: number, y: number, height: number, color: number, width = 1.8) {
  const run: [number, number][] = [
    [0.18, 0],
    [-0.06, 0.29],
    [0.13, 0.43],
    [-0.16, 0.75],
    [0.03, 0.83],
    [-0.1, 1],
  ];
  handPath(g, rnd, run.map(([dx, dy]) => ({ x: x + dx * height, y: y + dy * height })), width, color, 0.95);
}

// --- The Storm Flats: a flooded plain, islands of heath in it --------------

export const HEATH = 0x7d8f7a;

// An island of heath: low turf in the water, grass bent by the wind, and
// where `tree` is set a bare tree that the lightning has killed.
export function heathIsle(g: G, rnd: Rnd, x: number, y: number, rx: number, tree = false) {
  const ry = Math.max(2.6, rx * 0.2);
  patch(g, rnd, ovalPoints(x, y, rx, ry), HEATH, 0.42);
  for (let dx = -rx * 0.7; dx <= rx * 0.7; dx += 5) {
    const foot = x + dx + jitter(rnd, 1.2);
    g.lineStyle(1.3, HEATH, 0.95);
    g.lineBetween(foot, y - ry * 0.4, foot + 2.2, y - ry * 0.4 - 3.4 - rnd() * 1.6);
  }
  if (!tree) return;
  const foot = { x: x - rx * 0.2, y: y - ry * 0.3 };
  const top = foot.y - 15;
  handLine(g, rnd, foot.x, foot.y, foot.x + 1.2, top, 1.5, HEATH, 0.95);
  g.lineStyle(1.2, HEATH, 0.95);
  g.lineBetween(foot.x + 0.5, top + 8, foot.x - 4.2, top + 3);
  g.lineBetween(foot.x + 0.7, top + 6, foot.x + 5.4, top + 1.5);
  g.lineBetween(foot.x + 1, top + 2.6, foot.x - 2, top - 0.6);
}

// Rings of rain on the water.
export function rainRings(g: G, rnd: Rnd, at: [number, number][], color: number) {
  g.lineStyle(1.1, color, 0.55);
  for (const [x, y] of at) g.strokeEllipse(x + jitter(rnd, 1), y + jitter(rnd, 0.6), 7, 2.8);
}

// --- The Entangled Canyon: pillars, and the natural arches that join them --

export const WHITE_GOLD = 0xe6d59a;
export const SANDSTONE = 0xc0804e;
export const SANDSTONE_DARK = 0x5d3b34;

// A pillar of layered rock, a site: from its broken top at `top` down to
// `base`, worn thin and thick on the way and wider at the foot. Its left side
// is the one the last sun reaches.
export function pillar(g: G, rnd: Rnd, x: number, top: number, base: number, w: number, alpha = 1) {
  const tall = base - top;
  const worn = [1, 1.12, 0.86, 1.08, 0.94, 1.3, 1.55].map((k, i) => (w / 2) * (k + (i > 0 ? jitter(rnd, 0.1) : 0)));
  const at = (i: number) => top + (tall * i) / (worn.length - 1);
  const slope = jitter(rnd, 1.4);
  const left = worn.map((half, i) => ({ x: x - half + (i > 0 ? jitter(rnd, w * 0.05) : 0), y: at(i) + (i === 0 ? slope : 0) }));
  const right = worn.map((half, i) => ({ x: x + half + (i > 0 ? jitter(rnd, w * 0.05) : 0), y: at(i) - (i === 0 ? slope : 0) }));
  patch(g, rnd, [...left, ...[...right].reverse()], SANDSTONE, 0.5 * alpha, 0.3);
  // The side in shade.
  g.fillStyle(SANDSTONE_DARK, 0.6 * alpha);
  g.fillPoints([{ x: x + w * 0.1, y: top }, ...right, { x: x + w * 0.22, y: base }, { x: x + w * 0.02, y: at(3) }], true);
  // The strata, one of them a thick band.
  for (const i of tall > 26 ? [1, 3, 4] : [2, 4]) {
    handLine(g, rnd, left[i].x + 0.5, at(i), right[i].x - 0.5, at(i) + jitter(rnd, 0.7), i === 3 ? 2.2 : 1.2, SANDSTONE_DARK, 0.75 * alpha);
  }
  handLine(g, rnd, left[0].x, left[0].y, right[0].x, right[0].y, 1.8, WHITE_GOLD, 0.9 * alpha);
}

// A natural arch, the bond between two sites: it springs from the sides of
// two pillars, at (x1, y1) and (x2, y2), and rises by `rise` between them,
// thick at its feet and thin at its crown.
export function naturalArch(
  g: G,
  rnd: Rnd,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rise: number,
  width: number,
  color = WHITE_GOLD,
  alpha = 0.95
) {
  const steps = Math.max(8, Math.round((x2 - x1) / 3));
  const upper: P[] = [];
  const lower: P[] = [];
  for (let k = 0; k <= steps; k++) {
    const t = k / steps;
    const line = y1 + (y2 - y1) * t - Math.sin(t * Math.PI) * rise;
    const thick = width * (1 + 1.7 * Math.pow(Math.abs(2 * t - 1), 2.4));
    const px = x1 + (x2 - x1) * t;
    upper.push({ x: px, y: line + jitter(rnd, 0.45) });
    lower.push({ x: px, y: line + thick + jitter(rnd, 0.35) });
  }
  g.fillStyle(color, alpha);
  g.fillPoints([...upper, ...lower.reverse()], true);
}

// The far rim of the canyon, a line of flat-topped rock along `y`, and the
// last sun half under it at `sunX`.
export function farRim(g: G, rnd: Rnd, x1: number, x2: number, y: number, sunX: number, sunR: number) {
  const disc: P[] = [];
  for (let k = 0; k <= 14; k++) {
    const a = Math.PI + (k / 14) * Math.PI;
    disc.push({ x: sunX + Math.cos(a) * sunR, y: y + Math.sin(a) * sunR });
  }
  patch(g, rnd, disc, WHITE_GOLD, 0.45);
  const pts: P[] = [{ x: x1, y }];
  for (let x = x1 + 14; x < x2 - 8; ) {
    const wide = 12 + rnd() * 16;
    const up = Math.abs(x + wide / 2 - sunX) < sunR + wide / 2 ? 0 : 2.5 + rnd() * 3;
    const end = Math.min(x + wide, x2);
    pts.push({ x, y }, { x: x + 1.5, y: y - up }, { x: end - 1.5, y: y - up }, { x: end, y });
    x += wide + 5 + rnd() * 12;
  }
  pts.push({ x: x2, y });
  handPath(g, rnd, pts, 1.4, SANDSTONE, 0.75);
}

// The sign the canyon is kept by: two pillars and the arch between them.
export function archSign(g: G, rnd: Rnd, x: number, y: number, s: number, color: number, alpha: number) {
  g.fillStyle(color, alpha);
  for (const side of [-1, 1]) {
    const px = x + side * s * 0.95;
    g.fillPoints(
      [
        { x: px - s * 0.19, y: y - s * 0.72 + jitter(rnd, 0.3) },
        { x: px + s * 0.19, y: y - s * 0.72 + jitter(rnd, 0.3) },
        { x: px + s * 0.16, y: y + s * 0.3 },
        { x: px + s * 0.32, y: y + s * 0.95 },
        { x: px - s * 0.32, y: y + s * 0.95 },
        { x: px - s * 0.16, y: y + s * 0.3 },
      ],
      true
    );
  }
  naturalArch(g, rnd, x - s * 0.82, y - s * 0.38, x + s * 0.82, y - s * 0.38, s * 0.5, s * 0.17, color, alpha);
}

// --- The Screened Lakes: still water at dusk, islets of spruce, reeds ------

export const LAKE_BLUE = 0x44528f;
export const DUSK_ROSE = 0xd2938e;
export const REED_GREEN = 0x7c8a52;
export const SPRUCE = 0x4d6b57;

// The last light lying on the water: short level strokes.
export function glint(g: G, rnd: Rnd, x: number, y: number, len: number, alpha = 0.6) {
  handLine(g, rnd, x, y, x + len, y + jitter(rnd, 0.4), 1.4, DUSK_ROSE, alpha);
  handLine(g, rnd, x + len * 0.3, y + 3, x + len * 0.75, y + 3, 1.2, DUSK_ROSE, alpha * 0.6);
}

export function spruce(g: G, rnd: Rnd, x: number, base: number, tall: number) {
  const w = tall * 0.24;
  const lean = jitter(rnd, 0.5);
  g.lineStyle(1.3, SPRUCE, 0.95);
  g.lineBetween(x, base, x, base - tall * 0.3);
  g.fillStyle(SPRUCE, 0.97);
  for (const [from, to, half] of [
    [0.12, 0.55, 1],
    [0.38, 0.8, 0.78],
    [0.62, 1, 0.55],
  ]) {
    g.fillTriangle(x - w * half, base - tall * from, x + w * half, base - tall * from, x + lean * to, base - tall * to);
  }
}

// An islet: a low rise of turf in the lake with a few spruces on it.
export function islet(g: G, rnd: Rnd, x: number, y: number, rx: number, trees: number, tall = 13) {
  patch(g, rnd, ovalPoints(x, y, rx, Math.max(2.2, rx * 0.17)), REED_GREEN, 0.45);
  for (let k = 0; k < trees; k++) {
    const t = trees === 1 ? 0.5 : k / (trees - 1);
    spruce(g, rnd, x - rx * 0.62 + rx * 1.24 * t + jitter(rnd, 1), y + 0.5, tall * (0.8 + rnd() * 0.4));
  }
}

// A clump of reeds standing up from `base`, each with its head.
export function reeds(g: G, rnd: Rnd, x: number, base: number, count = 3) {
  for (let k = 0; k < count; k++) {
    const rx = x + k * 3.4;
    const tall = 10 + jitter(rnd, 2.5);
    const lean = jitter(rnd, 1.6);
    handLine(g, rnd, rx, base, rx + lean, base - tall, 1.4, REED_GREEN, 0.95);
    g.lineStyle(2.4, REED_GREEN, 0.95);
    g.lineBetween(rx + lean, base - tall, rx + lean * 0.8, base - tall + 3.2);
  }
}

// --- The Defective Volcano: a sea of lava, cooled rock in it, volcanoes ---------

export const SCORCH_RED = 0x8a2c20;
export const MOLTEN_ORANGE = 0xe07a2c;
const MOLTEN_GOLD = 0xf2b75a;
const COOLED_ROCK = 0x1f1411;

// Lava inside an outline: scorched red at the edge, molten tongues in it, and
// rafts of rock that has already cooled. `tongues` and `rafts` are places,
// each with its half width.
export function lava(g: G, rnd: Rnd, outline: P[], tongues: [number, number, number][], rafts: [number, number, number][]) {
  wash(g, rnd, outline, SCORCH_RED, 0.62);
  for (const [x, y, rx] of tongues) {
    patch(g, rnd, ovalPoints(x, y, rx, rx * 0.2 + 1), MOLTEN_ORANGE, 0.6, 0.9);
    patch(g, rnd, ovalPoints(x + rx * 0.12, y + 0.4, rx * 0.55, rx * 0.09 + 0.6), MOLTEN_GOLD, 0.55, 0.5);
  }
  for (const [x, y, rx] of rafts) {
    g.fillStyle(COOLED_ROCK, 0.92);
    const ry = Math.max(1.6, rx * 0.3);
    g.fillPoints(
      [
        { x: x - rx, y: y + jitter(rnd, 0.6) },
        { x: x - rx * 0.4, y: y - ry },
        { x: x + rx * 0.6, y: y - ry * 0.8 },
        { x: x + rx, y: y + jitter(rnd, 0.6) },
        { x: x + rx * 0.3, y: y + ry },
        { x: x - rx * 0.6, y: y + ry * 0.7 },
      ],
      true
    );
  }
}

// A volcano on the horizon: a cone with its top open, three streams running
// down it and a few sparks over it. It is as wide as it is told, and stands on
// `base`.
export function volcano(g: G, rnd: Rnd, x: number, base: number, half: number, tall: number) {
  const mouth = half * 0.17;
  const top = base - tall;
  patch(
    g,
    rnd,
    [
      { x: x - half, y: base },
      { x: x - half * 0.45, y: base - tall * 0.52 },
      { x: x - mouth, y: top },
      { x: x + mouth, y: top },
      { x: x + half * 0.42, y: base - tall * 0.55 },
      { x: x + half, y: base },
    ],
    SCORCH_RED,
    0.6
  );
  for (const [lean, reach] of [
    [-0.42, 0.72],
    [0.04, 0.9],
    [0.4, 0.62],
  ]) {
    handLine(g, rnd, x + lean * mouth * 1.6, top + 0.5, x + lean * half * reach, top + tall * reach, 1.5, MOLTEN_ORANGE, 0.95);
  }
  handLine(g, rnd, x - mouth, top, x + mouth, top, 2.2, MOLTEN_GOLD, 0.95);
  for (let k = 0; k < 4; k++) dab(g, rnd, x + jitter(rnd, mouth * 1.8), top - 3 - rnd() * 6, 0.9, MOLTEN_ORANGE, 0.9);
}

// A plain of cooled rock, the ground one walks on there: dark brown, with a
// molten lip along the points of `lip`, where it meets the lava.
export function cooledPlain(g: G, rnd: Rnd, outline: P[], lip: P[]) {
  g.fillStyle(0x3d2a24, 0.97);
  g.fillPoints(outline, true);
  handPath(g, rnd, lip, 1.5, MOLTEN_ORANGE, 0.85);
}

// The Periodic Desert's palm: a bent stroke of trunk with rings, and seven fronds that
// arch out and hang, each a stroke with short leaflets under it. Its foot is at
// `x`, and `tall` is the height to the crown.
export const PALM_GREEN = 0x6f8a45;
export const PALM_BARK = 0xb98a5a;
export function palmTree(g: G, rnd: Rnd, x: number, base: number, tall: number) {
  const lean = tall * 0.04;
  const [cx, cy] = [x + lean, base - tall];
  const w = Math.max(1.6, tall * 0.075);
  handPath(g, rnd, [{ x, y: base }, { x: x + lean * 0.2, y: base - tall * 0.5 }, { x: cx, y: cy }], w, PALM_BARK, 0.95);
  if (tall > 30) {
    g.lineStyle(0.8, CHARCOAL, 0.55);
    for (let y = base - 5; y > cy + 6; y -= 5) g.lineBetween(x - w / 2, y, x + w / 2 + lean * 0.4, y + 0.8);
  }
  const len = tall * 0.42;
  for (const side of [-1, 1, -0.72, 0.72, -0.36, 0.36, 0]) {
    const at = (t: number) => ({ x: cx + side * len * t, y: cy - len * (0.75 - 0.3 * Math.abs(side)) * t + len * (0.35 + 0.65 * Math.abs(side)) * t * t });
    handPath(g, rnd, [0, 0.35, 0.7, 1].map(at), Math.max(1.1, tall * 0.03), PALM_GREEN, 0.95);
    if (tall < 30) continue;
    g.lineStyle(1, PALM_GREEN, 0.85);
    for (const t of [0.3, 0.46, 0.62, 0.78, 0.92]) {
      const p = at(t);
      g.lineBetween(p.x, p.y, p.x + (side < 0 ? -1 : 1) * 1.6, p.y + len * 0.26 * (1.15 - t));
    }
  }
}
