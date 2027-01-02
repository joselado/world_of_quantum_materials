import Phaser from 'phaser';
import { blend } from '../../../../art/colors';
import { LANE_PX } from '../../../../art/perspective';
import type { ProjectedPoint } from '../../../../art/perspective';
import { fillPolygon, fillStar } from '../../../../art/shapes';
import { isSeaTint } from '../../../../world/generators/world6';
import { CANVAS_H } from '../../../../config/screen';
import { TILE_SCALE, projectStanding } from '../../projection';
import type { Block } from '../landRows';
import type { AccentTile } from '../types';

// 'coast' (the Restless Coast, world 6): the two impassable surrounds of a
// coast walked along its beach, told apart by the tile's own region tint
// (world/generators/world6.ts writes SEA_TINT on every tile seaward of the
// beach and nothing on the rock).
//
// **The sea is the ordered medium and the swells are its magnons.** A spin
// wave is a precession passing through an ordered magnet, and seen from
// above its transverse component runs along the wave: up, then down, then up.
// So the crests of the swells are light blue, the spin tilted one way, and
// the troughs dark blue, tilted the other. The bands move, because a magnon
// does: tip one spin and its neighbours lean to follow, and the tilt walks off
// across the whole sea as a wave (sea.ts).
//
// **The rock is the antiferromagnet.** A field of boulders in two greys, one
// per sublattice, each rock the opposite shade of its four neighbours, which
// is Néel order rock for rock: a checkerboard, but made of stone. Every so
// often the checkerboard slips by one rock along a seam: two like rocks meet
// there, and that is an antiferromagnetic domain wall -- an antiphase
// boundary -- drawn as the crack the rock field is broken along.
//
// Both are anchored to the grid (`gx`/`gy`), so a square is the same square
// from every camera position and a crest moves only because time passes.
// The water follows the tile's own outline (`fill`), the smoothed shoreline
// included.
//
// The rock stands up off the ground plane the way the Periodic Desert's
// palms and the Mean Fields' trees do: each rock is its tile's outline
// pulled in toward the centre by a different amount at every corner, so it
// is an irregular boulder sitting in its own tile with dark ground showing
// between it and the next, its top lifted by its own height and its front
// faces dropped to the ground, drawn far-to-near so every rock occludes the
// one behind it. The plane itself stays flat (STYLE.md's "Overworld path");
// the height is the sprite's, not the terrain's.
const TILE_PX = TILE_SCALE * LANE_PX;

// The two sublattices. Held close together on purpose -- the pattern is the
// order, not a contrast -- and straddling the biome's own `ground` so the
// checkerboard dissolves into plain rock as the detail pass fades it.
const ROCK_A = 0x1e2328;
const ROCK_B = 0x3d444e;
const WALL = 0x06080a;
const WALL_LIP = 0x5f8db4;
const FACET = 0x8ab6d6;
// How tall a rock stands, as a fraction of the tile's own width on screen,
// between the lowest and the highest, and how much darker its front faces
// are than its top: the light lies over the sea and the sky, so tops are lit
// and faces are not.
const ROCK_HEIGHT_MIN = 0.16;
const ROCK_HEIGHT_MAX = 0.42;
const FACE_SHADE = 0.55;
// How far in from its tile's outline a rock's corners are pulled, at the
// least and the most: the spread is what makes each rock its own shape, and
// the gap it leaves is the crevice the next rock is seen across.
const ROCK_INSET_MIN = 0.7;
const ROCK_INSET_MAX = 0.96;

// The light of the crests on the open water.
const CREST_BLUE = 0x5cb0e6;

function hash(gx: number, gy: number, salt: number): number {
  const v = Math.sin(gx * 41.7 + gy * 289.1 + salt * 13.3) * 43758.5453;
  return v - Math.floor(v);
}

// Where the antiferromagnet's domains lie, as the parity each one's
// checkerboard is offset by. Seams run roughly across the rock every ten rows
// or so and along it far less often, each wandering rather than ruling a line,
// since a domain wall is a surface that finds its own shape.
function domainParity(gx: number, gy: number): number {
  const across = Math.floor((gy + 3 * Math.sin(gx * 0.31) + 0.8 * Math.sin(gx * 1.3)) / 10);
  const along = Math.floor((gx + 2.5 * Math.sin(gy * 0.23)) / 13);
  return (across + along) & 1;
}

function sublattice(gx: number, gy: number): number {
  return (gx + gy + domainParity(gx, gy)) & 1;
}

function lerp(a: ProjectedPoint, b: ProjectedPoint, t: number): ProjectedPoint {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, scale: a.scale + (b.scale - a.scale) * t };
}

// Whether a domain wall runs along the far edge of a tile, and along its left one.
const wallBeyond = (gx: number, gy: number) => domainParity(gx, gy - 1) !== domainParity(gx, gy);
const wallLeft = (gx: number, gy: number) => domainParity(gx - 1, gy) !== domainParity(gx, gy);

// Which tiles have a flat part: all of the sea, and about a fifth of the rock.
export const hasCoastMark = (gx: number, gy: number, _core: boolean, tint: number | null) => isSeaTint(tint) || wallBeyond(gx, gy) || wallLeft(gx, gy);

// What lies flat on the tile: the sea, or on the rock the domain wall's
// crack between the boulders.
export function drawCoastAccent(g: Phaser.GameObjects.Graphics, tile: AccentTile) {
  if (tile.detail <= 0) return;
  if (isSeaTint(tile.regionTint)) drawSea(g, tile);
  else if (!tile.whole) drawWall(g, tile);
}

// What stands on it: the rock's boulder, the material's standing draw.
export function drawCoastBoulder(g: Phaser.GameObjects.Graphics, tile: AccentTile) {
  if (tile.detail <= 0 || isSeaTint(tile.regionTint)) return;
  drawRock(g, tile);
}

// The tile's outline on the level plane, which is what a boulder is built on: a
// tile on the beach's boundary carries its traced outline, in grid coordinates; any other
// is the plain quad.
function groundOutline(tile: AccentTile): ProjectedPoint[] {
  const { lane, ahead, gx, gy } = tile;
  if (tile.outline) return tile.outline.map((p) => projectStanding(lane + p.x - gx, ahead - (p.y - gy)));
  return [
    projectStanding(lane - 0.5, ahead + 0.5),
    projectStanding(lane + 0.5, ahead + 0.5),
    projectStanding(lane + 0.5, ahead - 0.5),
    projectStanding(lane - 0.5, ahead - 0.5),
  ];
}

// A rock's outline: the tile's own, with a vertex added at the middle of
// each side of a plain quad so there are corners to pull, and every vertex
// drawn in toward the centre by its own amount. Nothing crosses the tile's
// outline, so a rock on the beach's boundary still stops at the shoreline.
function boulder(fill: ProjectedPoint[], gx: number, gy: number): ProjectedPoint[] {
  const pts: ProjectedPoint[] = [];
  if (fill.length === 4) {
    for (let i = 0; i < 4; i++) {
      const p = fill[i];
      const q = fill[(i + 1) % 4];
      pts.push(p, lerp(p, q, 0.4 + 0.2 * hash(gx, gy, 30 + i)));
    }
  } else pts.push(...fill);
  let cx = 0;
  let cy = 0;
  for (const p of pts) {
    cx += p.x;
    cy += p.y;
  }
  cx /= pts.length;
  cy /= pts.length;
  return pts.map((p, i) => {
    const inset = ROCK_INSET_MIN + (ROCK_INSET_MAX - ROCK_INSET_MIN) * hash(gx, gy, 40 + i);
    return { x: cx + (p.x - cx) * inset, y: cy + (p.y - cy) * inset, scale: p.scale };
  });
}

// The wall, on the ground between the rocks, along whichever of this tile's
// far and left edges a domain boundary runs down (the near and right edges
// belong to the neighbours on those sides): a wide crack with a lit lip. A land that is
// whole has none, and there the slip of the two greys alone shows the wall. Only
// a plain quad has edges to draw along; a tile on the beach's own boundary
// carries the slip without the crack.
function drawWall(g: Phaser.GameObjects.Graphics, tile: AccentTile) {
  const { fill, gx, gy, depth, haze, detail, s } = tile;
  if (fill.length !== 4) return;
  const air = depth * 0.75;
  const crack = (a: ProjectedPoint, b: ProjectedPoint) => {
    g.lineStyle(3 + 4 * s, blend(WALL, haze, air), 0.95 * detail);
    g.lineBetween(a.x, a.y, b.x, b.y);
    g.lineStyle(1, blend(WALL_LIP, haze, air), 0.35 * detail);
    g.lineBetween(a.x, a.y + 2 + 2 * s, b.x, b.y + 2 + 2 * s);
  };
  if (wallBeyond(gx, gy)) crack(fill[0], fill[1]);
  if (wallLeft(gx, gy)) crack(fill[0], fill[3]);
}

// The same rock as a block on the land that is built once (../landRows.ts).
export function coastRock(gx: number, gy: number, outline: { x: number; y: number }[] | null, tint: number | null): Block | null {
  if (isSeaTint(tint)) return null;
  const square = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]].map(([x, y]) => ({ x: gx + x, y: gy + y, scale: 1 }));
  const top = sublattice(gx, gy) ? ROCK_B : ROCK_A;
  return {
    corners: boulder(outline ? outline.map((p) => ({ ...p, scale: 1 })) : square, gx, gy),
    height: ROCK_HEIGHT_MIN + (ROCK_HEIGHT_MAX - ROCK_HEIGHT_MIN) * hash(gx, gy, 1),
    top,
    side: blend(top, 0x000000, FACE_SHADE),
    facet: blend(top, FACET, 0.08 + 0.1 * hash(gx, gy, 2)),
  };
}

function drawRock(g: Phaser.GameObjects.Graphics, tile: AccentTile) {
  const { gx, gy, depth, haze, detail } = tile;
  const air = depth * 0.75;
  // How tall the rock stands, in tile-widths. Each corner of the top is
  // lifted by that height at the corner's own distance, as a vertical edge of
  // one height is on screen.
  const height = (ROCK_HEIGHT_MIN + (ROCK_HEIGHT_MAX - ROCK_HEIGHT_MIN) * hash(gx, gy, 1)) * TILE_PX;
  const top = sublattice(gx, gy) ? ROCK_B : ROCK_A;

  const base = boulder(groundOutline(tile), gx, gy);
  const raised = base.map((p) => ({ x: p.x, y: p.y - height * p.scale, scale: p.scale }));
  // A rock whose whole top has dropped below the frame.
  if (raised.every((p) => p.y > CANVAS_H)) return;

  // The front faces: every edge of the outline that runs leftward is on the
  // rock's near side (the outline is wound far-left, far-right, near-right,
  // near-left), and each drops a face from the lifted top to the ground.
  g.fillStyle(blend(blend(top, 0x000000, FACE_SHADE), haze, air), detail);
  for (let i = 0; i < base.length; i++) {
    const p = base[i];
    const q = base[(i + 1) % base.length];
    if (q.x >= p.x - 0.5) continue;
    fillPolygon(g, [p, q, raised[(i + 1) % base.length], raised[i]]);
  }

  // The top, lifted whole, with one facet of it catching the light: the far
  // half of the top, drawn again a little lighter, so the rock has a lit
  // side and a shaded one rather than one flat colour.
  g.fillStyle(blend(top, haze, air), detail);
  fillStar(g, raised);
  let cy = 0;
  for (const p of raised) cy += p.y;
  cy /= raised.length;
  const facet = raised.filter((p) => p.y <= cy + 0.5);
  if (facet.length >= 3) {
    g.fillStyle(blend(FACET, haze, air), (0.08 + 0.1 * hash(gx, gy, 2)) * detail);
    fillStar(g, facet);
  }
  // The wet far edge of it shines.
  if (tile.s < 0.35) return;
  g.lineStyle(Math.max(0.8, 1.6 * tile.s), blend(WALL_LIP, haze, air), (0.25 + 0.35 * hash(gx, gy, 3)) * detail);
  for (let i = 0; i < raised.length; i++) {
    const p = raised[i];
    const q = raised[(i + 1) % raised.length];
    if (q.x > p.x + 0.5) g.lineBetween(p.x, p.y, q.x, q.y);
  }
}

// The depth scale under which there is no ripple to see.
export const RIPPLE_SCALE = 0.4;

// The ripples on the water of one tile, whose colour is the ground's own
// (../rowColor.ts). The swells are one wave for the
// whole sea and are laid over it at once (sea.ts).
function drawSea(g: Phaser.GameObjects.Graphics, tile: AccentTile) {
  const { gx, gy, cx, cy, depth, haze, detail, now, s } = tile;
  const air = depth * 0.7;
  // They come in over the first rows.
  const there = detail * Math.min(1, (s - RIPPLE_SCALE) / 0.12);
  if (there <= 0) return;
  const u = TILE_PX * s;
  for (let k = 0; k < 2; k++) {
    const t = now / 1700 + 6.3 * hash(gx, gy, 60 + k);
    const lit = Math.sin(t) * 0.5 + 0.1;
    if (lit <= 0) continue;
    const x = cx + (hash(gx, gy, 62 + k) - 0.5) * 0.7 * u - 0.04 * u * Math.cos(t);
    const y = cy + (hash(gx, gy, 64 + k) - 0.5) * 0.24 * u;
    const w = u * (0.09 + 0.1 * hash(gx, gy, 66 + k));
    g.fillStyle(blend(CREST_BLUE, haze, air), lit * there);
    g.fillTriangle(x - w, y, x + w, y, x + 0.2 * w, y - 0.02 * u);
    g.fillTriangle(x - w, y, x + w, y, x - 0.1 * w, y + 0.012 * u);
  }
}
