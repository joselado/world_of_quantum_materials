import Phaser from 'phaser';
import { blend } from './colors';
import { LANE_PX } from './perspective';
import { ellipseSteps, fillOval, fillPlacedPolygon, triangulate } from './shapes';
import type { TriangulatedPoints } from './shapes';
import { TILE_SCALE } from '../scenes/overworld/projection';
import { standingAlpha, standingLayer, standingPoint } from '../scenes/overworld/terrain/standing';
import type { AccentTile } from '../scenes/overworld/terrain/types';

// The Mean Fields' dense summer canopy (terrain/materials/forest.ts), and
// the only wood in the game.
//
// Trees stand up off the ground plane, unlike every other terrain treatment,
// which is flat by rule. They can, because the terrain sweep paints
// far-to-near: a crown drawn upward from its own tile covers rows beyond it,
// which is the occlusion a standing object should have, and costs nothing --
// no depth buffer, no repaint pass. `TREE_HEIGHT` is the whole of it; at zero
// a tree collapses into a flat canopy blob on its tile.
const TREE_HEIGHT = 1;

// A tile's width on screen at unit depth scale, so a tree is sized against
// the ground it stands on rather than in raw pixels -- the same tree is then
// the same fraction of a tile at every distance.
const TILE_PX = TILE_SCALE * LANE_PX;

export interface TreeStyle {
  canopy: number;
  // The shaded underside of the crown, which is what gives a flat fill mass.
  canopyShade: number;
  trunk: number;
  alpha: number;
}

export const SUMMER_TREE: TreeStyle = {
  canopy: 0x2f7038,
  canopyShade: 0x18401f,
  trunk: 0x53381f,
  alpha: 1,
};

// Deterministic per-tile variation, keyed off the grid rather than the
// screen: a wood whose trees resize or shuffle as the camera moves is not a
// wood.
function hash(gx: number, gy: number, salt: number): number {
  const s = Math.sin(gx * 127.1 + gy * 311.7 + salt * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

// Whether this tile carries a tree at all. Not every one does: the gaps are
// what let the ground fill read as shadow between crowns instead of the wood
// reading as a single flat mat of green.
export function hasTree(gx: number, gy: number): boolean {
  return hash(gx, gy, 3) < 0.86;
}

// How much crown a tree gets is tiered on the tile's own `detail`, the fade
// the paint pass applies over the last stretch before accents stop being
// drawn (terrain/paint.ts). A tree keeps its lobed crown through the fade,
// and below CROWN_SILHOUETTE_DETAIL, where it is a smudge against the haze,
// it collapses to one blob. Keying the tier to `detail` rather than to a
// distance of this file's own keeps the rule safe: the tier moves with the
// fade if its range ever moves.
//
// A tier switch happens on one frame, so the two shapes either side of it
// have to agree, or a line of crowns jumps at a fixed distance as the player
// walks. So the blob is the ellipse that fills the lobed crown's own box, in
// the mean of its two colours, and the trunk has faded out by the time the
// blob takes over (TRUNK_FADE_DETAIL): what changes on the switch is the
// notches between the lobes, at under half strength.
//
// The battle arena's stand uses `detail` as its distance control and is seen
// from one spot, so nothing in it switches tier in view. Its far rows take a
// plainer crown on purpose, one lit cap over the shaded mass, and its
// furthest a smaller blob: a far row drawn at the near row's fidelity is what
// makes a wood look like wallpaper (BattleScene.arenaAccentTile).
const CROWN_SILHOUETTE_DETAIL = 0.45;
// The trunk is at full strength above this much `detail` and gone at
// CROWN_SILHOUETTE_DETAIL, fading in between.
const TRUNK_FADE_DETAIL = 0.7;

// The three lobes of a full-strength crown, in units of `size`: centre offset,
// and semi-axes -- half the width and height an ellipse of that lobe would be
// drawn at, since Phaser sizes an ellipse by its diameters. The one place
// their layout is stated.
const CROWN_LOBES = [
  { dx: -0.12, dy: 0, rx: 0.15, ry: 0.115 },
  { dx: 0.12, dy: 0, rx: 0.135, ry: 0.105 },
  { dx: 0, dy: -0.12, rx: 0.155, ry: 0.115 },
];

// The box around the whole crown, the three lobes and the shaded mass under
// them (an ellipse 0.46 by 0.32 of `size`, centred 0.05 below the crown's
// centre): its centre and its width and height, in units of `size`. What the
// far tier's blob fills.
const CROWN_BOX = (() => {
  let x0 = -0.23;
  let x1 = 0.23;
  let y0 = 0.05 - 0.16;
  let y1 = 0.05 + 0.16;
  for (const l of CROWN_LOBES) {
    x0 = Math.min(x0, l.dx - l.rx);
    x1 = Math.max(x1, l.dx + l.rx);
    y0 = Math.min(y0, l.dy - l.ry);
    y1 = Math.max(y1, l.dy + l.ry);
  }
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
})();

// The outline of those three lobes fused into one, worked out once at load and
// scaled per tree. The lobes are a single colour at full alpha, so their union
// is the whole of what reaches the screen and drawing it as one shape paints
// the same crown for a third of the fills -- and a wood is hundreds of crowns
// a frame, so the two fills saved on each are the difference between the
// Mean Fields costing several times what every other world costs and costing
// about the same.
//
// Every lobe contains the crown's own centre, so the union is star-shaped
// about it: one radius per angle describes the whole outline. That radius is
// the furthest any lobe reaches along the ray, which is the standard
// ray/ellipse intersection -- the origin sits inside each ellipse, so each has
// exactly one root ahead of it.
function unionRadius(cos: number, sin: number): number {
  let far = 0;
  for (const l of CROWN_LOBES) {
    const a = (cos * cos) / (l.rx * l.rx) + (sin * sin) / (l.ry * l.ry);
    const b = -2 * ((l.dx * cos) / (l.rx * l.rx) + (l.dy * sin) / (l.ry * l.ry));
    const c = (l.dx * l.dx) / (l.rx * l.rx) + (l.dy * l.dy) / (l.ry * l.ry) - 1;
    const t = (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
    if (t > far) far = t;
  }
  return far;
}

// One outline per point count the size buckets can ask for (art/shapes.ts),
// so a distant crown is described by as few points as its own size warrants,
// the same budget every other round shape here is held to. Each carries its
// own triangulation, which every crown drawn from it shares: a crown is the
// outline scaled and moved, and that leaves its triangles its triangles.
const CROWN_OUTLINES = new Map<number, TriangulatedPoints>();

function crownOutline(steps: number): TriangulatedPoints {
  let pts = CROWN_OUTLINES.get(steps);
  if (pts) return pts;
  pts = [];
  for (let i = 0; i < steps; i++) {
    const ang = (Math.PI * 2 * i) / steps;
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const r = unionRadius(cos, sin);
    pts.push({ x: cos * r, y: sin * r });
  }
  pts.tris = triangulate(pts) ?? undefined;
  CROWN_OUTLINES.set(steps, pts);
  return pts;
}

// How far a tree's foot is thrown off its tile's centre, in tiles: across the
// tile and along it. Both stay under half a tile either way, so a tree stands
// on its own tile, never on the road beside it (terrain/standing.ts). The
// battle arena's stand takes the same throw on screen, less deep.
const JITTER_LANE = 0.9;
const JITTER_AHEAD = 0.8;
const JITTER_ARENA_DOWN = 0.7;

// The top of the tallest crown above the tree's foot, and the furthest the
// crown reaches to either side of it, in units of `size`: the trunk, the
// crown's lift over it and the upper lobe's reach, and the side lobes' reach,
// each rounded up.
const TREE_TOP = 0.7;
const TREE_HALF_WIDTH = 0.28;
// How far to either side of its foot a tree needs its own tile's ground, in
// tiles: the trunk and a little more. The crown may hang over the road.
const TREE_FOOT_REACH = 0.08;

export function drawTree(ground: Phaser.GameObjects.Graphics, tile: AccentTile, style: TreeStyle) {
  const { gx, gy, depth, haze, detail } = tile;
  if (detail <= 0) return;
  // Jitter off the tile centre, so the wood is not visibly a grid.
  const jx = hash(gx, gy, 1) - 0.5;
  const jy = hash(gx, gy, 2) - 0.5;
  // The tree's foot is one point of the ground, fixed on its tile, and the
  // tree is placed and sized by that point's own projection.
  const foot = standingPoint(tile, jx * JITTER_LANE, jy * JITTER_AHEAD, jx * JITTER_LANE, jy * JITTER_ARENA_DOWN, TREE_FOOT_REACH);
  const x = foot.x;
  const base = foot.y;
  const u = TILE_PX * foot.scale;
  const size = (0.6 + hash(gx, gy, 4) * 0.85) * u;
  // The ground layer, or the layer over the player's crystal for a tree that
  // stands in front of it.
  const g = standingLayer(ground, tile, foot, TREE_HALF_WIDTH * size, base - TREE_TOP * size * TREE_HEIGHT);
  if (!g) return;
  const trunkH = 0.3 * size * TREE_HEIGHT;
  const crownY = base - trunkH - 0.16 * size * TREE_HEIGHT;

  // The wood recedes into the same air as the ground under it. Without this
  // the far trees keep their full summer green against a hazed field and the
  // canopy reads as a decal laid over the world.
  const air = depth * 0.8;
  const alpha = style.alpha * detail * standingAlpha;

  const arena = tile.lane === null;
  if (detail < CROWN_SILHOUETTE_DETAIL || (!arena && size < SMALL_TREE_PX)) {
    // One blob in the mean of the two crown colours, with no trunk: at this
    // strength the trunk is a thread the haze has already taken.
    g.fillStyle(blend(blend(style.canopyShade, style.canopy, 0.5), haze, air), alpha);
    if (arena) ellipse(g, x, crownY, 0.46 * size, 0.34 * size);
    else ellipse(g, x + CROWN_BOX.x * size, crownY + CROWN_BOX.y * size, CROWN_BOX.w * size, CROWN_BOX.h * size);
    return;
  }

  const trunkFade = arena ? 1 : Math.min(1, (detail - CROWN_SILHOUETTE_DETAIL) / (TRUNK_FADE_DETAIL - CROWN_SILHOUETTE_DETAIL), grownIn(size));
  g.fillStyle(blend(style.trunk, haze, air), alpha * trunkFade);
  g.fillRect(x - 0.035 * size, base - trunkH, 0.07 * size, trunkH + 0.02 * size);

  // Crown: a shaded lower mass with a lit cap over it, which is enough
  // rounding to read as foliage without becoming a per-leaf drawing. A wood
  // is hundreds of crowns a frame, so each one is tessellated against its own
  // size on screen (art/shapes.ts) rather than at Phaser's fixed count.
  g.fillStyle(blend(style.canopyShade, haze, air), alpha);
  ellipse(g, x, crownY + 0.05 * size, 0.46 * size, 0.32 * size);
  g.fillStyle(blend(style.canopy, haze, air), alpha);
  if (arena && detail < 1) {
    // A far row of the arena's stand: one cap over the shaded mass carries
    // the crown.
    ellipse(g, x, crownY - 0.04 * size, 0.4 * size, 0.28 * size);
    return;
  }
  // The three lobes as one shape (CROWN_OUTLINES). Sized off the widest lobe,
  // so the point count tracks what the crown actually spans on screen.
  const outline = crownOutline(ellipseSteps(0.55 * size, 0.35 * size));
  fillPlacedPolygon(g, outline, x, crownY, size);
  // The sun on the crown's upper right, on a tree near enough to show it.
  if (size > LIT_CROWN_PX || arena) {
    g.fillStyle(blend(blend(style.canopy, 0xf2e27a, 0.32), haze, air), alpha * 0.8);
    ellipse(g, x + 0.045 * size, crownY - 0.165 * size, 0.2 * size, 0.1 * size);
    ellipse(g, x + 0.155 * size, crownY - 0.045 * size, 0.14 * size, 0.075 * size);
  }
}

function ellipse(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number) {
  fillOval(g, x, y, w, h);
}

// The smallest tree, in pixels, whose crown shows where the sun falls on it.
const LIT_CROWN_PX = 34;
// Under this many pixels a tree is one crown. Its trunk and its shadow come in
// over the next few, so nothing appears on one frame of walking.
const SMALL_TREE_PX = 22;
const grownIn = (size: number) => Math.min(1, Math.max(0, (size - SMALL_TREE_PX) / 12));

// The shade under a tree, thrown to the left of its foot: the sun of this
// world stands on the right.
export function castTreeShadow(g: Phaser.GameObjects.Graphics, tile: AccentTile) {
  const { gx, gy, depth, detail } = tile;
  if (detail <= 0 || tile.lane === null || !hasTree(gx, gy)) return;
  const jx = hash(gx, gy, 1) - 0.5;
  const jy = hash(gx, gy, 2) - 0.5;
  const foot = standingPoint(tile, jx * JITTER_LANE, jy * JITTER_AHEAD, 0, 0, TREE_FOOT_REACH);
  const size = (0.6 + hash(gx, gy, 4) * 0.85) * TILE_PX * foot.scale;
  if (size <= SMALL_TREE_PX) return;
  g.fillStyle(0x04140a, 0.34 * detail * grownIn(size) * (1 - depth * 0.8));
  fillOval(g, foot.x - 0.12 * size, foot.y, 0.6 * size, 0.13 * size, size > 70 ? 16 : 8);
}

// Undergrowth in a gap of the wood: a low bush in flower.
export function drawBush(ground: Phaser.GameObjects.Graphics, tile: AccentTile) {
  const { gx, gy, depth, haze, detail } = tile;
  if (detail <= 0) return;
  const foot = standingPoint(tile, (hash(gx, gy, 1) - 0.5) * 0.7, (hash(gx, gy, 2) - 0.5) * 0.6, 0, 0, 0.2);
  const u = TILE_PX * foot.scale;
  const g = standingLayer(ground, tile, foot, 0.3 * u, foot.y - 0.3 * u);
  if (!g) return;
  const air = depth * 0.8;
  const solid = detail * standingAlpha;
  if (u < 34) {
    g.fillStyle(blend(0x2c6030, haze, air), solid);
    ellipse(g, foot.x, foot.y - 0.1 * u, 0.48 * u, 0.2 * u);
    return;
  }
  g.fillStyle(blend(0x17401f, haze, air), solid);
  ellipse(g, foot.x, foot.y - 0.07 * u, 0.52 * u, 0.2 * u);
  g.fillStyle(blend(0x3b7a37, haze, air), solid);
  ellipse(g, foot.x - 0.1 * u, foot.y - 0.12 * u, 0.26 * u, 0.15 * u);
  ellipse(g, foot.x + 0.1 * u, foot.y - 0.1 * u, 0.22 * u, 0.13 * u);
  if (u < 46) return;
  g.fillStyle(blend([0xffe27a, 0xf6f1ff, 0xf5a3b8][Math.floor(hash(gx, gy, 7) * 3)], haze, air), solid);
  for (let i = 0; i < 6; i++) ellipse(g, foot.x + (hash(gx, gy, 20 + i) - 0.5) * 0.42 * u, foot.y - (0.07 + 0.1 * hash(gx, gy, 30 + i)) * u, 0.035 * u, 0.03 * u);
}
