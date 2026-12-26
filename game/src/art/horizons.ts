import Phaser from 'phaser';
import { blend } from './colors';
import { CANVAS_W } from './perspective';

// What a skyline carries besides the painted sky and far land
// (art/skyPainting.ts): the motifs that move, and each world's ridge profile.
//
// `DISTANT_SELVES[w].sky` is the world depicted seen from its neighbour:
// standing in world N near its pass, sky.ts's drawDepthHaze draws world N+1's.
// `OVERHEAD_SKIES[w]` is the motif of the world stood in.
// `DISTANT_SELVES[w].points` is the outline of a world's land from afar, built
// from that world's own impassable surround, which the Qumatuomi map's
// miniatures read (art/qumatuomiMap.ts).
//
// Nothing here carries atmosphere: a motif is blended at render toward the
// live haze target it is handed.

// A point on the profile: screen x, and crest height in pixels above the
// horizon line. Two points sharing an x is how a vertical edge is written --
// a column's side, a checkered block's face -- so hard-edged surrounds stay
// hard at any sampling. Authored as an explicit polyline rather than sampled
// from a height function: the sharp profiles need only a handful of points
// where uniform sampling would need hundreds to stop chamfering their edges.
export interface HorizonPoint {
  x: number;
  h: number;
}

// Everything a sky motif draws with. `target` is the live fog color, so a
// motif tinted toward it stays inside the atmosphere around it.
export interface HorizonSky {
  g: Phaser.GameObjects.Graphics;
  horizonY: number;
  target: number;
  now: number;
}

export interface DistantSelf {
  points: HorizonPoint[];
  sky?: (view: HorizonSky) => void;
}

// The tallest crest any profile may reach, which the map's miniatures scale
// their ridges by and the motifs below hang clear of.
export const MAX_CREST = 38;

const W = CANVAS_W;

// Deterministic value noise, so a world's horizon is the same shape in every
// session and every screenshot -- a distant self is an authored asset, and a
// ridge that re-rolls per run cannot be judged against the one beside it.
function hash(i: number): number {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// World 1, the Mean Fields: dense summer forest, so a soft lumpy treeline of
// overlapping crowns with no straight edge anywhere in it. Three octaves at
// once -- the broad swell of the wood, individual crowns, and the ragged tops
// of them -- which is what separates a canopy from a hill.
function treeline(): HorizonPoint[] {
  const pts: HorizonPoint[] = [];
  for (let x = 0; x <= W; x += 8) {
    pts.push({
      x,
      h: 17 + 7 * Math.sin(x * 0.021) + 4 * Math.sin(x * 0.053 + 1.1) + 3 * Math.sin(x * 0.107 + 2.3),
    });
  }
  return pts;
}

// World 2, the Stone Lattice: a square lattice of identical sandstone columns,
// seen in perspective from one point beside an aisle. Every column is the same
// column and every spacing the same spacing -- a colonnade is a lattice, and
// irregularity here would draw a ruin -- so what varies along the horizon is
// only what perspective makes of a lattice: tall columns of the near rank,
// lower and closer ones of the ranks behind, and aisles that open and close
// between them.
const COLUMN_RANKS = 3;
// The near rank's distance from the eye, in lattice spacings, and where the
// eye stands between two columns of a rank.
const COLUMN_NEAR = 1.7;
const COLUMN_EYE = 0.27;
// What a spacing, a shaft's width, a column's height and its capital measure
// on the near rank, in pixels.
const COLUMN_SPACING_PX = 104;
const COLUMN_SHAFT_PX = 12;
const COLUMN_HEIGHT_PX = 37;
const COLUMN_CAPITAL_PX = { w: 19, h: 4 };
// The paved floor they all stand on, seen edge on.
const COLUMN_FLOOR_PX = 3;

interface HorizonColumn {
  x: number;
  scale: number;
}

function colonnade(): HorizonColumn[] {
  const out: HorizonColumn[] = [];
  for (let rank = 0; rank < COLUMN_RANKS; rank++) {
    const scale = COLUMN_NEAR / (COLUMN_NEAR + rank);
    const spacing = COLUMN_SPACING_PX * scale;
    const reach = Math.ceil(W / 2 / spacing) + 1;
    // Whole columns only: the profile ends on the bare floor at either side.
    const half = (COLUMN_CAPITAL_PX.w * scale) / 2;
    for (let i = -reach; i <= reach; i++) {
      const x = W * 0.46 + (i + COLUMN_EYE) * spacing;
      if (x - half > 0 && x + half < W) out.push({ x, scale });
    }
  }
  return out;
}

const shaftTop = (c: HorizonColumn) => (COLUMN_HEIGHT_PX - COLUMN_CAPITAL_PX.h) * c.scale;

// The outline of all the shafts together: at every x, the tallest that stands
// there.
function columnShafts(): HorizonPoint[] {
  const shafts = colonnade().map((c) => ({ x0: c.x - (COLUMN_SHAFT_PX * c.scale) / 2, x1: c.x + (COLUMN_SHAFT_PX * c.scale) / 2, h: shaftTop(c) }));
  const edges = [...new Set([0, W, ...shafts.flatMap((s) => [s.x0, s.x1])])].sort((a, b) => a - b);
  const pts: HorizonPoint[] = [];
  for (let i = 0; i + 1 < edges.length; i++) {
    const mid = (edges[i] + edges[i + 1]) / 2;
    const h = Math.max(COLUMN_FLOOR_PX, ...shafts.filter((s) => s.x0 < mid && mid < s.x1).map((s) => s.h));
    // A stretch as high as the one before it only runs that one on.
    if (pts.length && pts[pts.length - 1].h === h) pts[pts.length - 1].x = edges[i + 1];
    else pts.push({ x: edges[i], h }, { x: edges[i + 1], h });
  }
  return pts;
}

// World 3, the Winding Borders: rubble aprons at a few heights with an abrupt
// vertical step wherever two domains meet -- the bulk's own scree restated at
// horizon scale, which is what a talus field builds itself into when it comes
// to rest. Held low, because the drop between domains is one storey: what
// carries the world at distance is the stepping, not the elevation.
const TALUS_LEVELS = [8, 14, 10, 17, 7, 13, 9, 16, 11, 15];

function talusTerraces(): HorizonPoint[] {
  const pts: HorizonPoint[] = [];
  const step = W / (TALUS_LEVELS.length - 1);
  TALUS_LEVELS.forEach((h, i) => {
    const x = i * step;
    if (i > 0) pts.push({ x, h: TALUS_LEVELS[i - 1] });
    pts.push({ x, h });
  });
  pts.push({ x: W, h: TALUS_LEVELS[TALUS_LEVELS.length - 1] });
  return pts;
}

// World 4, the Storm Flats: dead flat, because Landau levels are
// dispersionless flat bands and this world is flat by locked identity. What
// tells it from the stepped plateaus of the Winding Borders is its sky.
function stormLine(): HorizonPoint[] {
  return [
    { x: 0, h: 5 },
    { x: W, h: 5 },
  ];
}

// Branching arc-flashes over that flat line: a few forked discharges, each
// alive for a fraction of its own cycle so they crack rather than glow.
const STORM_ARCS = [
  { x: 120, period: 2600, phase: 0 },
  { x: 470, period: 3400, phase: 900 },
  { x: 700, period: 4100, phase: 2100 },
];

function stormSky({ g, horizonY, target, now }: HorizonSky) {
  // A standing glow over the flat line, present between flashes, so that a
  // frame caught between two arcs still shows the storm ahead.
  for (let i = 0; i < 5; i++) {
    g.fillStyle(blend(0xb9c4ff, target, 0.45), 0.05);
    g.fillRect(0, horizonY - 6 - i * 5, CANVAS_W, 5);
  }

  STORM_ARCS.forEach((arc, i) => {
    const t = ((now + arc.phase) % arc.period) / arc.period;
    // Alive for the first tenth of the cycle, and fading across it, so the
    // flash has a hard onset and a decaying tail.
    if (t > 0.1) return;
    const flash = 1 - t / 0.1;
    g.lineStyle(1, blend(0xd8dcff, target, 0.35), 0.5 * flash);
    let x = arc.x;
    let y = horizonY - MAX_CREST - 26;
    g.beginPath();
    g.moveTo(x, y);
    for (let seg = 0; seg < 6; seg++) {
      x += (hash(i * 17 + seg) - 0.5) * 26;
      y += (horizonY - 6 - y) / (6 - seg);
      g.lineTo(x, y);
    }
    g.strokePath();
  });
}

// World 5, the Vortex Glacier: pressure ridges, random in width and height
// and standing straight up. Their randomness and their verticality are what
// separate this from the Broken Coast beyond it, which is half regular blocks
// and half flat sea.
function glacierRidges(): HorizonPoint[] {
  const pts: HorizonPoint[] = [{ x: 0, h: 4 }];
  let x = 0;
  let i = 0;
  while (x <= W) {
    const width = 15 + hash(i) * 24;
    const h = 12 + hash(i + 71) * 21;
    pts.push({ x: x + width * 0.5, h }, { x: x + width, h: 4 });
    x += width;
    i++;
  }
  return pts;
}

// World 6, the Broken Coast: checkered rock on the left and open sea on the
// right, which is the coast as its own map lays it out, seen from a world
// away. The rock is a run of blocks whose tops alternate between two heights
// the way the top row of its checkerboard alternates between two greys, with
// vertical faces between them; at one point along the run the alternation
// slips and two blocks of one height stand together -- the domain wall,
// visible from a world away. The sea is a dead-flat line.
const COAST_BLOCK_W = 22;
const COAST_SHORE_X = W * 0.58;
const COAST_WALL_X = W * 0.27;
const COAST_BLOCK_H = [13, 22];

function coastBlocks(): HorizonPoint[] {
  const pts: HorizonPoint[] = [];
  let slipped = false;
  let i = 0;
  for (let x = 0; x < COAST_SHORE_X; x += COAST_BLOCK_W, i++) {
    if (!slipped && x >= COAST_WALL_X) {
      slipped = true;
      i += 1;
    }
    const h = COAST_BLOCK_H[i % 2] + 2 * Math.sin(x * 0.05);
    const right = Math.min(x + COAST_BLOCK_W, COAST_SHORE_X);
    pts.push({ x, h }, { x: right, h });
  }
  pts.push({ x: COAST_SHORE_X, h: 2 }, { x: W, h: 2 });
  return pts;
}

// World 9, the Defect Scars: hot rock seen from a world away -- a broken
// ridge of blocky plateaus with narrow deep notches cut through it, which is
// the wound-still-open half of the world's two-tense damage at horizon scale.
const SCAR_BLOCKS = [
  { w: 74, h: 21 },
  { w: 46, h: 13 },
  { w: 92, h: 27 },
  { w: 38, h: 16 },
  { w: 118, h: 23 },
  { w: 52, h: 30 },
  { w: 86, h: 18 },
  { w: 64, h: 25 },
  { w: 104, h: 14 },
  { w: 44, h: 28 },
  { w: 96, h: 20 },
];
const SCAR_NOTCH = 9;
// The height the ridge never drops below between two plateaus. A notch is cut
// *into* the ridge, not through it: cutting to the ridge's own base separates
// the plateaus completely at horizon scale, and a row of flat-topped shapes
// standing clear of each other in the mist reads as planks floating above the
// land rather than as one broken skyline. Keeping the notch floor tied to the
// shorter of its two neighbours means a deep plateau still gets a deep notch,
// so the ridge stays broken without coming apart.
const SCAR_BASE = 6;
const SCAR_NOTCH_DEPTH = 0.45;

function scarRidge(): HorizonPoint[] {
  const pts: HorizonPoint[] = [{ x: 0, h: SCAR_BASE }];
  let x = 0;
  SCAR_BLOCKS.forEach((block, i) => {
    pts.push({ x, h: block.h }, { x: x + block.w, h: block.h });
    x += block.w;
    const next = SCAR_BLOCKS[i + 1];
    const floor = next ? Math.max(SCAR_BASE, Math.min(block.h, next.h) * SCAR_NOTCH_DEPTH) : SCAR_BASE;
    pts.push({ x: x + SCAR_NOTCH / 2, h: floor });
    x += SCAR_NOTCH;
  });
  pts.push({ x: W + SCAR_NOTCH, h: SCAR_BASE });
  return pts;
}

// The Broken Coast's aurora, the one light of the game's darkest night before
// the last sun of World 7.
//
// It stutters. The aurora is genuinely beautiful and the mood genuinely
// relaxes here, so without a tell the false calm is just a pretty world;
// a curtain that drops out for a beat and comes back is the cheapest one
// available, and real aurorae do it.
const AURORA_BANDS = [
  { x: 110, w: 190, phase: 0 },
  { x: 330, w: 240, phase: 1.9 },
  { x: 580, w: 210, phase: 3.4 },
];

function auroraOverhead({ g, horizonY, now }: HorizonSky) {
  const stutter = Math.sin(now / 2300) > 0.93 ? 0.25 : 1;
  AURORA_BANDS.forEach((band, i) => {
    const lift = 14 + Math.sin(now / 2700 + i) * 6;
    const base = horizonY - MAX_CREST - lift;
    // Painted as many thin overlapping slices rather than a few thick ones: a
    // curtain is brightest at its lower edge and dies out upward with no edge
    // anywhere, and any slice tall enough to see is a bar of green glass.
    // Each slice also sways and narrows as it climbs, which is what gives the
    // sheet its fold.
    // The curtain hangs from just clear of the rock's crests up to the top of
    // the frame -- an aurora that stops short of the frame edge reads as a
    // painted band, and the sky above a high horizon line is a narrow strip.
    const SLICES = 30;
    const height = 60;
    for (let step = 0; step < SLICES; step++) {
      const t = step / SLICES;
      const y = base - t * height;
      const sway = Math.sin(now / 3100 + band.phase + t * 2.2) * 30 * t;
      // Each slice is painted as three nested widths rather than one rect.
      // A curtain has no vertical edge either -- a single rect gives the band
      // hard sides, which is what makes it read as a pane of green glass
      // rather than as light. Slices abut exactly rather than overlapping:
      // two translucent rects sharing a scanline blend twice there and stripe
      // the curtain, the same trap sky.ts's fillVerticalFade documents.
      const alpha = 0.032 * (1 - t) * (1 - t) * stutter;
      [1, 0.72, 0.4].forEach((w) => {
        g.fillStyle(0x3fd97a, alpha);
        g.fillRect(band.x + sway + (band.w * (1 - w)) / 2, y, band.w * w, height / SLICES);
      });
    }
  });
}

// World 7, the Entangled Canyon: mesas of uneven width with sloping feet.
function mesaLine(): HorizonPoint[] {
  const pts: HorizonPoint[] = [{ x: 0, h: 4 }];
  let x = 0;
  for (let i = 0; x < W; i++) {
    const w = 26 + 60 * hash(i * 3 + 1);
    const h = 10 + 22 * hash(i * 3 + 2);
    pts.push({ x: x + 5, h: 4 }, { x: x + 8, h }, { x: x + 8 + w, h: h - 1 }, { x: x + 12 + w, h: 4 });
    x += w + 14 + 24 * hash(i * 3 + 3);
  }
  pts.push({ x: Math.max(W, x), h: 4 });
  return pts;
}

// World 8, the Screened Lakes: low hills with single trees on them.
function spruceLine(): HorizonPoint[] {
  const pts: HorizonPoint[] = [];
  for (let x = 0; x <= W + 6; x += 6) {
    const hill = 7 + 4 * Math.sin(x * 0.012) + 2.5 * Math.sin(x * 0.031 + 1);
    const tree = hash(x) < 0.55 ? 3 + 9 * hash(x + 0.5) : 0;
    pts.push({ x, h: hill }, { x: x + 3, h: hill + tree });
  }
  return pts;
}

// Motifs read from the world the player is **standing in**, as opposed to the
// distant selves, which are read from its neighbour and belong to the world
// depicted. The two answer different questions and are deliberately not one
// table. The Storm Flats is not here: its storm is not a sky motif but an
// event that lands, so it is drawn with the terrain it strikes
// (scenes/overworld/terrain/materials/charged.ts).
export const OVERHEAD_SKIES: Partial<Record<number, (view: HorizonSky) => void>> = {
  6: auroraOverhead,
};

// A world with no profile and no motif: the Devouring Mirror, whose road ends at
// a cliff with the Qumatuomi map lying below it (art/qumatuomiMap.ts's
// drawQumatuomiOverlook, WORLDS.md section 4).
const NOTHING: DistantSelf = { points: [] };

export const DISTANT_SELVES: Partial<Record<number, DistantSelf>> = {
  1: { points: treeline() },
  2: { points: columnShafts() },
  3: { points: talusTerraces() },
  4: { points: stormLine(), sky: stormSky },
  5: { points: glacierRidges() },
  6: { points: coastBlocks() },
  7: { points: mesaLine() },
  8: { points: spruceLine() },
  9: { points: scarRidge() },
  10: NOTHING,
};
