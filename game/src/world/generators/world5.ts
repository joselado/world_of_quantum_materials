// World 5 (superconductivity, Nambu, Majorana): one broad ice sheet with a lattice of vortex
// pits punched clean through it. Every pit is round and all of them are of one size, and they
// stand on a triangular lattice, so whichever way the player takes, it winds between them:
// the geometry leaves no way through a vortex, only round it.
//
// That is the physics the world is named for. A supercurrent flows everywhere in the
// condensate and has to circulate around a trapped flux line. Each line carries the same one
// flux quantum, so no pit is larger than another, and the lines repel each other, so they
// settle as far apart as they can: the triangular lattice that Abrikosov found. The field is
// expelled from everywhere except the cores -- so the sheet is blank and open, and the only
// place anything shows is the pit, which scenes/overworld/terrain/materials/ice.ts draws its
// rim and its cold glow of trapped flux on.
//
// The pit centres come back as `featureCores`, which is what puts that glow exactly where the
// physics puts it. What varies per visit is how the lattice is turned against the way and
// where in it the player comes in, and the shores of the sheet, which are the ice's own.

import { Roads, keepsRoads, longestStraight } from './roads';
import {
  FeatureCore,
  GeneratedMap,
  GridPoint,
  MIN_SEGMENT_WIDTH,
  WorldScale,
  discIsland,
  gladeHalf,
  groundBands,
  landmarkOnRow,
  makeColorGrid,
  makeGrid,
  paintBands,
  punchIslands,
} from './shared';

const SHEET_WIDTH = 33;
// A pit, and the distance from one to the next, which leaves a road of the same width between
// any two.
const VORTEX_RADIUS = 2.7;
const VORTEX_SPACING = 9;
const VORTEX_ROAD = 2.4;
const ROADS: Roads = { least: { rows: 3, cols: 2.5 }, islands: 1, straight: 0.72 };
// How many ways of laying the lattice are looked at.
const LATTICES = 24;
// How far the next of a vortex may lie off the directions of the lattice, in degrees, since both stand on
// whole tiles, and how many spacings away it is one of the next.
const LATTICE_OFF = 17;
const NEXT = 1.35;

export function generateWorld5Map(gridW: number, gridH: number, start: GridPoint, scale: WorldScale): GeneratedMap {
  const goalY = 1;
  const bands = groundBands(gridW, start, goalY, { width: () => SHEET_WIDTH * scale.factor, scale, sway: 1.5 });
  const walkable = makeGrid(gridW, gridH);
  paintBands(walkable, bands);
  const midY = Math.round(start.y - (start.y - goalY) * (0.46 + 0.08 * Math.random()));

  return {
    walkable,
    start,
    goal: { x: landmarkOnRow(walkable, gridW, goalY)!, y: goalY },
    mid: { x: landmarkOnRow(walkable, gridW, midY)!, y: midY },
    regionColor: makeColorGrid(gridW, gridH),
    biomeOverride: makeColorGrid(gridW, gridH),
    featureCores: [],
    punch: punchVortices,
    finish: (map) => isLattice(map.featureCores) && keepsRoads(map, scale, ROADS),
  };
}

// Whether the vortices still stand on one lattice after each of them has gone to a whole tile: the
// directions from one to the next lie sixty degrees apart.
function isLattice(cores: GridPoint[]): boolean {
  const pairs = cores.flatMap((a, i) => cores.slice(i + 1).map((b) => ({ far: Math.hypot(b.x - a.x, b.y - a.y), turn: 6 * Math.atan2(b.y - a.y, b.x - a.x) })));
  const spacing = Math.min(...pairs.map(({ far }) => far));
  const next = pairs.filter(({ far }) => far < NEXT * spacing);
  const along = Math.atan2(next.reduce((sum, { turn }) => sum + Math.sin(turn), 0), next.reduce((sum, { turn }) => sum + Math.cos(turn), 0));
  return next.every(({ turn }) => Math.abs(Math.atan2(Math.sin(turn - along), Math.cos(turn - along))) <= (6 * LATTICE_OFF * Math.PI) / 180);
}

// The sites of one triangular lattice, turned and shifted at random, that lie on the map.
function sites(gridW: number, gridH: number, spacing: number): GridPoint[] {
  const turn = (Math.PI / 3) * Math.random();
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const at = { x: gridW * Math.random(), y: gridH * Math.random() };
  const far = Math.ceil((2 * (gridW + gridH)) / spacing);
  const found: GridPoint[] = [];
  for (let i = -far; i <= far; i++) {
    for (let j = -far; j <= far; j++) {
      const [u, v] = [spacing * (i + j / 2), spacing * j * (Math.sqrt(3) / 2)];
      const x = Math.round(at.x + u * cos - v * sin);
      const y = Math.round(at.y + u * sin + v * cos);
      if (x > 0 && x < gridW - 1 && y > 0 && y < gridH - 1) found.push({ x, y });
    }
  }
  return found;
}

// The best of some lattices: with pits on both sides of the guardian. A site
// with no room for a whole pit stays empty, since a vortex is never a part of one. The radius
// each pit was punched at travels with its core: the vortex is drawn across the whole pit
// (materials/ice.ts).
function punchVortices(map: GeneratedMap, scale: WorldScale): boolean {
  const { walkable, mid } = map;
  const gridW = walkable[0].length;
  const gridH = walkable.length;
  const radius = Math.max(2.3, VORTEX_RADIUS * scale.factor);
  const across = 2 * Math.floor(radius) + 1;
  const spacing = Math.max(VORTEX_SPACING * scale.factor, across + VORTEX_ROAD);
  let best: { ground: boolean[][]; cores: FeatureCore[]; score: number } | null = null;
  for (let k = 0; k < LATTICES; k++) {
    const ground = walkable.map((row) => row.slice());
    const pits = sites(gridW, gridH, spacing)
      .filter(({ x, y }) => Math.hypot(x - mid.x, y - mid.y) > radius + gladeHalf(scale) + 1.5)
      .map(({ x, y }) => discIsland(x, y, radius));
    const cores = punchIslands(ground, gridW, gridH, pits, MIN_SEGMENT_WIDTH).map((core) => ({ ...core, radius }));
    const north = cores.filter((core) => core.y < mid.y).length;
    // More pits on that side count first, up to a few, and then that no straight way is left
    // open between two rows of the lattice.
    const score = Math.min(4, north, cores.length - north) - 4 * Math.max(0, longestStraight({ ...map, walkable: ground }) - ROADS.straight);
    if (!best || score > best.score) best = { ground, cores, score };
  }
  best!.ground.forEach((row, y) => (walkable[y] = row));
  map.featureCores.push(...best!.cores);
  return map.featureCores.length > 0;
}
