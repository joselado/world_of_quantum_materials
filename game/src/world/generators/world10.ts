// World 10 (ML for quantum materials, the Devouring Mirror): the map shape
// isn't its own motif -- it's dispatched by the player's *current* crystal's
// own main type, reusing whichever of worlds 2-8's own generator matches
// that type family's physics, and then folded along its middle: one half of
// the borrowed ground and its exact mirror image, with the entrance, the
// guardian and the pass on the line between them. So the world mirrors the
// player's own form back at them (DESIGN.md's "a model of you"), and it looks like
// no other world. Without a type to mirror it is World 2, whose lattice every
// crystal has.
//
// OverworldScene.applyPlayerForm re-triggers map generation immediately
// whenever the player transmutes/fuses while standing in World 10, so this
// dispatch is re-evaluated live, not just on first entry.

import type { MaterialType } from '../../data/types';
import { Roads, closeDeadEnds, keepsRoads } from './roads';
import {
  FeatureCore,
  GeneratedMap,
  GridPoint,
  WorldScale,
  carryEntryRoad,
  clamp,
  makeColorGrid,
  makeGrid,
  meander,
  narrowGoalPass,
  openStartMouth,
} from './shared';
import { generateWorld2Map } from './world2';
import { finishWorld3Map, generateWorld3Map } from './world3';
import { generateWorld4Map } from './world4';
import { generateWorld5Map } from './world5';
import { SEA_TINT, generateWorld6Map } from './world6';
import { generateWorld7Map } from './world7';
import { generateWorld8Map } from './world8';

// How likely each of the two floods of World 4 has a dam here.
const DAMS = { great: 0.75, small: 0.5 };

const GENERATORS = {
  // On the smallest grid the image of two thickets that have grown together shuts the way.
  2: (gridW: number, gridH: number, start: GridPoint, scale: WorldScale) => generateWorld2Map(gridW, gridH, start, scale, scale.factor < 1 ? 0 : undefined),
  3: generateWorld3Map,
  4: (gridW: number, gridH: number, start: GridPoint, scale: WorldScale) => generateWorld4Map(gridW, gridH, start, scale, DAMS),
  5: generateWorld5Map,
  6: generateWorld6Map,
  7: generateWorld7Map,
  8: generateWorld8Map,
};
type Mirrored = keyof typeof GENERATORS;

// Ordinary band physics (metal/semiconductor/insulator) all key off world 2
// (Bloch/tight-binding) -- the topic that actually distinguishes the three
// by band filling/gap width in the first place, rather than world 1's
// mean-field symmetry-breaking, which is about how *ordered* phases emerge
// from this baseline, not the baseline types themselves.
const TYPE_TO_WORLD: Record<MaterialType, Mirrored> = {
  metal: 2,
  semiconductor: 2,
  insulator: 2,
  metallicMagnet: 6,
  insulatingMagnet: 6,
  multiferroic: 6,
  ferroelectric: 6,
  quantumSpinLiquid: 7,
  kondoHeavyFermion: 8,
  superconductor: 5,
  chernSuperconductor: 5,
  quantumSpinHall: 3,
  chernInsulator: 4,
  fractionalChern: 4,
  // Its chiral edge comes from its fractional Chern half.
  fibonacciPhase: 4,
};

// Whether two types are mirrored by the same world.
export const mirrorsAlike = (a: MaterialType, b: MaterialType): boolean => TYPE_TO_WORLD[a] === TYPE_TO_WORLD[b];

// The world whose shape a type is given.
export const mirroredWorld = (type: MaterialType | undefined): Mirrored => (type && TYPE_TO_WORLD[type]) ?? 2;

export function generateWorld10Map(
  gridW: number,
  gridH: number,
  start: GridPoint,
  scale: WorldScale,
  playerType: MaterialType | undefined
): GeneratedMap {
  return GENERATORS[mirroredWorld(playerType)](gridW, gridH, start, scale);
}

// How far the land keeps off the sides of the grid at least, and how much more its shore
// winds at Meso, where the borrowed half is wider than the half of the grid.
const EDGE_KEEP = 1;
const EDGE_WIND = 1.4;
// How much of the way the middle of a pass leads to the folded ground at most.
const LEAD = 0.2;
// How many times the dead ends of a folded ground are closed on both sides.
const FOLDS = 5;
// How likely the way through the middle of a flood of World 4 is a dam of its own, and half its width.
const MIDDLE_DAM = 0.4;
const MIDDLE_DAM_HALF = 1;
const ROADS: Roads = { least: { rows: 3, cols: 2.4 }, islands: 1, straight: 0.8 };
// The image has at least so much of the ground of the map it was folded from, before the guardian
// and behind.
const GROUND_LEAST = 0.7;
// A hole smaller than this, in tiles at Meso, is a rest of something and no thing of its own.
const SLIVER = 5;
// The least number of things that the roads of an image go around.
const HOLES_LEAST = 3;
// Two holes side by side and one hole across the middle look like two eyes and a mouth. Alone in
// the other half, such a mouth is at least so much wider than tall in a world whose holes come
// alone by nature, which are the thickets of World 2, the floods of World 4 and the pits of World 5.
// And thickets or pits alike within this ratio of their ground are a lattice and no face.
const MOUTH = 1.2;
const ALIKE = 1.4;
// One hole across the middle is two hollows grown together where it is so much lower on the
// middle line than beside it, at most.
const WAIST = 0.6;
// Two holes farther from each other than so many times their width are no pair of eyes, and one that
// lies farther below them than they are tall is no mouth.
const EYES_APART = 4;

// The mirror image: the half of a finished map on one side of its guardian, and the same
// half again on the other, about the column of the entrance. The ground before the guardian and
// the ground behind can be of different sides, but for a coast, which has its sea on one side.
// The sides with more ground are tried first. Null for a map with no such image worth walking,
// which is rolled again.
export function mirrorImage(map: GeneratedMap, scale: WorldScale, borrowed: Mirrored, isSound: (image: GeneratedMap) => boolean): GeneratedMap | null {
  const gridH = map.walkable.length;
  const gridW = map.walkable[0].length;
  const axis = map.start.x;
  const [top, bottom] = [map.goal.y, map.start.y];
  const wind = meander(gridH, 11 * scale.factor);
  const reach = (y: number) => Math.min(axis, gridW - 1 - axis) - EDGE_KEEP - Math.round(EDGE_WIND * scale.factor * (0.5 + 0.5 * wind(y)));

  // How much ground there is on a side, of what the grid has room for.
  const ground = (side: number, from: number, to: number, most: (y: number) => number) => {
    let count = 0;
    for (let y = from; y <= to; y++) {
      const row = map.walkable[y];
      for (let i = Math.min(most(y), gridW - 1); i >= 0; i--) if (row[map.mid.x + side * i]) count++;
    }
    return count;
  };
  const share = (side: number, from: number, to: number) => (2 * ground(side, from, to, reach)) / (ground(1, from, to, () => gridW) + ground(-1, from, to, () => gridW));
  const pairs = ([[1, 1], [-1, -1], [1, -1], [-1, 1]] as Sides[])
    .filter(([behind, before]) => behind === before || borrowed !== 6)
    .map((sides) => ({ sides, shares: [share(sides[0], top, map.mid.y), share(sides[1], map.mid.y, bottom)] }))
    .filter(({ shares }) => Math.min(...shares) >= GROUND_LEAST)
    .sort((a, b) => b.shares[0] + b.shares[1] - a.shares[0] - a.shares[1]);
  for (const { sides } of pairs) {
    const image = imageOf(map, sides, reach, scale, borrowed);
    if (image && isSound(image) && keepsRoads(image, scale, ROADS) && (!image.domains || finishWorld3Map(image, scale))) return image;
  }
  return null;
}

// Which side of the borrowed map is kept, behind the guardian and before.
type Sides = [number, number];

function imageOf(map: GeneratedMap, sides: Sides, reach: (y: number) => number, scale: WorldScale, borrowed: Mirrored): GeneratedMap | null {
  const gridH = map.walkable.length;
  const gridW = map.walkable[0].length;
  const axis = map.start.x;
  const [top, bottom] = [map.goal.y, map.start.y];
  // Every tile of the image as it stands in the borrowed map.
  const sideAt = (y: number) => sides[+(y >= map.mid.y)];
  const from = (x: number, y: number) => map.mid.x + sideAt(y) * Math.abs(x - axis);
  const over = <T>(grid: T[][], other: T) => grid.map((row, y) => row.map((_, x) => grid[y][clamp(from(x, y), 0, gridW - 1)] ?? other));

  const walkable = makeGrid(gridW, gridH);
  // The two throats of the borrowed map are not the ones of the image.
  for (let y = top + 2; y <= bottom - 2; y++) for (let x = 0; x < gridW; x++) walkable[y][x] = Math.abs(x - axis) <= reach(y) && !!map.walkable[y][from(x, y)];
  const image: GeneratedMap = {
    walkable,
    start: map.start,
    goal: { x: axis, y: top },
    mid: { x: axis, y: map.mid.y },
    regionColor: over(map.regionColor, null),
    biomeOverride: makeColorGrid(gridW, gridH),
    featureCores: coresOf(map, walkable, axis, sideAt, borrowed),
    domains: map.domains && over(map.domains, 0),
    network: map.network,
    ends: map.ends,
  };
  // A wall of a single tile on the line in the middle is no thing of the borrowed world, and a way
  // of a single tile is none.
  const planted = new Set(image.featureCores.filter(({ x }) => x === axis).map(({ y }) => y));
  const evenMiddle = () => {
    for (let y = top; y <= bottom; y++) if (y !== map.mid.y && !planted.has(y)) walkable[y][axis] = walkable[y][axis - 1];
  };
  evenMiddle();
  if (borrowed === 4) {
    const half = Math.round(MIDDLE_DAM_HALF * Math.max(1, scale.factor));
    for (const [from, to] of [[top + 2, map.mid.y - 1], [map.mid.y + 1, bottom - 2]]) {
      if (Math.random() < MIDDLE_DAM) for (let y = from; y <= to; y++) for (let x = axis - half; x <= axis + half; x++) if (walkable[y].some(Boolean)) walkable[y][x] = true;
    }
  }

  narrowGoalPass(image, scale);
  openStartMouth(image, scale);
  // What a pass has opened on one side is open on both.
  for (let y = top; y <= bottom; y++) for (let i = 1; axis + i < gridW; i++) walkable[y][axis - i] = walkable[y][axis + i] = walkable[y][axis - i] || walkable[y][axis + i];
  evenMiddle();
  leadToTheMiddle(image, scale);
  openSlivers(image, scale, borrowed);
  if (!closeOnBothSides(image, scale)) return null;
  carryEntryRoad(image);

  if (!keepsCores(image, borrowed)) return null;
  if (image.domains) spreadDomains(walkable, image.domains);
  if (borrowed === 6) colourTheSea(image, sides[0] > 0);
  return isPlainOrFace(image, scale, borrowed) ? null : image;
}

// The features of the kept half and their images. A lake that lies across the line in the middle
// joins its own image and keeps one moment. A palm beside the line is left out, since the
// aisle to its image would be a single tile. And a vortex across the line is drawn onto it, as a
// flux line is pinned where a crystal meets its twin.
function coresOf({ featureCores, mid }: GeneratedMap, walkable: boolean[][], axis: number, sideAt: (y: number) => number, borrowed: Mirrored): FeatureCore[] {
  const cores: FeatureCore[] = [];
  for (const core of featureCores) {
    const off = sideAt(core.y) * (core.x - mid.x);
    const { y, radius } = core;
    if (off === 0 || off > radius + 1) {
      for (const x of new Set([axis - off, axis + off])) if (walkable[y][x] === false) cores.push({ x, y, radius });
    } else if (off >= -radius && borrowed === 8) {
      let inside = 0;
      while (disc(axis, y, inside + 1).every((t) => walkable[t.y]?.[t.x] === false)) inside++;
      if (!walkable[y][axis] && inside > 0) cores.push({ x: axis, y, radius: inside });
    } else if (off >= -radius) {
      for (const t of [...disc(axis - off, y, radius), ...disc(axis + off, y, radius)]) if (walkable[t.y]?.[t.x] === false) walkable[t.y][t.x] = true;
      if (borrowed !== 5) continue;
      for (const t of disc(axis, y, radius)) if (walkable[t.y]) walkable[t.y][t.x] = false;
      cores.push({ x: axis, y, radius });
    }
  }
  return cores;
}

// What the fold has left of a thing beside the line, too small to be one. In a world whose holes
// all have a core, any without one is such a rest.
function openSlivers({ walkable, start, goal, featureCores }: GeneratedMap, scale: WorldScale, borrowed: Mirrored) {
  const held = new Set(featureCores.map(({ x, y }) => `${x},${y}`));
  for (const hole of holesOf(walkable, start, goal)) {
    if (hole.some(({ x, y }) => held.has(`${x},${y}`)) || (borrowed !== 5 && hole.length >= SLIVER * scale.factor ** 2)) continue;
    for (const { x, y } of hole) walkable[y][x] = walkable[y][2 * start.x - x] = true;
  }
}

// Ground that the image has closed belongs to the domain it touches.
function spreadDomains(walkable: boolean[][], domains: number[][]) {
  const edge: GridPoint[] = [];
  domains.forEach((row, y) => row.forEach((domain, x) => domain >= 0 && !walkable[y][x] && edge.push({ x, y })));
  for (const { x, y } of edge) {
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (walkable[ny]?.[nx] !== false || domains[ny][nx] >= 0) continue;
      domains[ny][nx] = domains[y][x];
      edge.push({ x: nx, y: ny });
    }
  }
}

// A feature is drawn whole across its disc. A lake is drawn as large as its hole still has room
// for, a vortex that the edge of the map cuts is none, and one that a road cuts is no place for
// a road.
function keepsCores(image: GeneratedMap, borrowed: Mirrored): boolean {
  const { walkable } = image;
  const holds = (x: number, y: number, radius: number) => disc(x, y, radius).every((t) => walkable[t.y]?.[t.x] === false);
  const cores: FeatureCore[] = [];
  for (const { x, y, radius } of image.featureCores) {
    let room = radius;
    if (borrowed === 8) while (room >= 1 && !holds(x, y, room)) room--;
    else if (disc(x, y, radius).some((t) => walkable[t.y]?.[t.x] === undefined)) continue;
    else if (!holds(x, y, radius)) {
      if (borrowed === 5) return false;
      continue;
    }
    if (room >= 1 || room === radius) cores.push({ x, y, radius: room });
  }
  image.featureCores = cores;
  return true;
}

// The image of a coast is a strip of beach with the sea on both sides, or with the rock on
// both sides and the lagoons between them.
function colourTheSea({ walkable, regionColor }: GeneratedMap, sea: boolean) {
  const gridW = walkable[0].length;
  const outside = walkable.map((row) => row.map(() => false));
  const edge: GridPoint[] = [];
  const visit = (x: number, y: number) => {
    if (walkable[y]?.[x] !== false || outside[y][x]) return;
    outside[y][x] = true;
    edge.push({ x, y });
  };
  for (let y = 0; y < walkable.length; y++) [0, gridW - 1].forEach((x) => visit(x, y));
  for (const { x, y } of edge) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) visit(x + dx, y + dy);
  regionColor.forEach((row, y) => row.forEach((_, x) => (row[x] = !walkable[y][x] && (sea || !outside[y][x]) ? SEA_TINT : null)));
}

function disc(x: number, y: number, radius: number): GridPoint[] {
  const tiles: GridPoint[] = [];
  const reach = Math.floor(radius);
  for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) if (dx * dx + dy * dy <= radius * radius) tiles.push({ x: x + dx, y: y + dy });
  return tiles;
}

// A road of the borrowed map that left the line in the middle at a pass or at the guardian does
// not meet its image there. Where that parts the image, the line itself leads on to the next ground.
function leadToTheMiddle({ walkable, start, goal, mid }: GeneratedMap, scale: WorldScale) {
  const reached = [start];
  const seen = new Set([start.y * walkable[0].length + start.x]);
  for (const { x, y } of reached) {
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      const key = ny * walkable[0].length + nx;
      if (!walkable[ny]?.[nx] || seen.has(key)) continue;
      seen.add(key);
      reached.push({ x: nx, y: ny });
    }
  }
  if (seen.has(goal.y * walkable[0].length + goal.x)) return;
  const lead = Math.round((start.y - goal.y) * LEAD);
  const wide = Math.max(1, Math.round(scale.factor));
  for (const [from, step] of [[goal.y, 1], [mid.y, -1], [mid.y, 1], [start.y, -1]]) {
    let y = from;
    while (walkable[y]?.[start.x]) y += step;
    let on = y;
    while (Math.abs(on - y) <= lead && !walkable[on]?.[start.x]) on += step;
    if (Math.abs(on - y) <= lead) for (; y !== on; y += step) for (let x = start.x - wide; x <= start.x + wide; x++) walkable[y][x] = true;
  }
}

// Closes the dead ends of an image, on both sides alike.
function closeOnBothSides(image: GeneratedMap, scale: WorldScale): boolean {
  const { walkable, start, goal } = image;
  for (let k = 0; k < FOLDS; k++) {
    closeDeadEnds(image, scale);
    let alike = true;
    for (let y = goal.y; y <= start.y; y++) {
      walkable[y].forEach((open, x) => {
        const other = 2 * start.x - x;
        if (!open || walkable[y][other]) return;
        walkable[y][x] = false;
        alike = false;
      });
    }
    if (alike) return true;
  }
  return false;
}

// The holes in the ground of one side and of the line in the middle, each as its tiles.
function holesOf(walkable: boolean[][], start: GridPoint, goal: GridPoint): GridPoint[][] {
  const seen = walkable.map((row) => row.slice());
  const holes: GridPoint[][] = [];
  for (let y0 = goal.y; y0 <= start.y; y0++) {
    for (let x0 = 0; x0 <= start.x; x0++) {
      if (seen[y0][x0]) continue;
      const hole = [{ x: x0, y: y0 }];
      seen[y0][x0] = true;
      for (const { x, y } of hole) {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
          const [nx, ny] = [x + dx, y + dy];
          if (ny < goal.y || ny > start.y || seen[ny][nx] !== false) continue;
          seen[ny][nx] = true;
          hole.push({ x: nx, y: ny });
        }
      }
      if (hole.every(({ x }) => x > 0)) holes.push(hole);
    }
  }
  return holes;
}

// A hole of one half, or a pair of them with one on either side.
interface Thing {
  y1: number;
  y2: number;
  // How far the two of a pair stand from each other, in their own width.
  apart: number;
  large: boolean;
  aside: boolean;
  joined: boolean;
}

// How low a hole across the middle is on the middle line, against where it is tallest.
function waistOf(hole: GridPoint[], middle: number): number {
  const rows = new Map<number, number>();
  for (const { x } of hole) rows.set(x, (rows.get(x) ?? 0) + 1);
  return rows.get(middle)! / Math.max(...rows.values());
}

// Two eyes with something under them on the middle line, whatever else is around. The eyes are two
// large hollows, grown together or the only ones within `level` rows of their height. Under two that
// are grown together a pair is teeth. The canyon is a net of windows, so there only a lone pair is two eyes.
function looksBack(half: Thing[], level: number, scale: WorldScale): boolean {
  const height = ({ y1, y2 }: Thing) => (y1 + y2) / 2;
  const under = (eyes: Thing, thing: Thing) => thing.y1 - eyes.y2 <= eyes.y2 - eyes.y1 + 1 && height(thing) - height(eyes) > Math.max(2 * scale.factor, (eyes.y2 - eyes.y1 + 1) / 4);
  return half.some((eyes) => {
    if (!eyes.joined && !(eyes.aside && eyes.large && eyes.apart <= EYES_APART)) return false;
    if (!eyes.joined && half.some((other) => other !== eyes && other.aside && other.large && Math.abs(height(other) - height(eyes)) < level)) return false;
    return half.some((thing) => (eyes.joined || !thing.aside) && under(eyes, thing));
  });
}

// Whether the image has too little to walk around, or looks back: a pair of holes, and a single one across the middle below
// them in the same half or alone in the other.
function isPlainOrFace({ walkable, start, goal, mid }: GeneratedMap, scale: WorldScale, borrowed: Mirrored): boolean {
  const lattice = borrowed === 2 || borrowed === 5;
  const things: Thing[][] = [[], []];
  let holes = 0;
  const halves = [
    { pairs: 0, across: 0, wide: false, eye: { y: 0, ground: 1 }, mouth: { y: 0, ground: 1 } },
    { pairs: 0, across: 0, wide: false, eye: { y: 0, ground: 1 }, mouth: { y: 0, ground: 1 } },
  ];
  for (const hole of holesOf(walkable, start, goal)) {
    const columns = hole.map(({ x }) => x);
    const rows = hole.map(({ y }) => y);
    const [x1, x2, y1, y2] = [Math.min(...columns), Math.max(...columns), Math.min(...rows), Math.max(...rows)];
    holes += x2 < start.x ? 2 : 1;
    const large = hole.length >= 8 * scale.factor ** 2;
    things[+(y1 > mid.y)].push({ y1, y2, apart: (2 * (start.x - x2)) / (x2 - x1 + 1), large, aside: x2 < start.x, joined: large && x2 >= start.x && borrowed !== 7 && waistOf(hole, start.x) <= WAIST });
    if (!large) continue;
    const half = halves[+(y1 > mid.y)];
    if (x2 < start.x) {
      half.pairs++;
      half.eye = { y: y1 + y2, ground: hole.length };
    } else {
      half.across++;
      if (y1 + y2 > half.mouth.y) half.mouth = { y: y1 + y2, ground: hole.length };
      half.wide = x2 - x1 + 1 >= MOUTH * (y2 - y1 + 1);
    }
  }
  const eyes = ({ pairs, across }: (typeof halves)[number]) => pairs === 1 && across === 0;
  const mouth = ({ pairs, across, wide }: (typeof halves)[number]) => pairs === 0 && across === 1 && (wide || !(lattice || borrowed === 4));
  const face = ({ pairs, across, wide, eye, mouth }: (typeof halves)[number]): boolean => {
    if (pairs !== 1 || !across || mouth.y <= eye.y) return false;
    const ratio = mouth.ground / eye.ground;
    return (ratio > ALIKE && wide) || ratio < 1 / ALIKE;
  };
  if (!lattice && things.some((half) => looksBack(half, borrowed === 7 ? Infinity : 2 * scale.factor, scale))) return true;
  return holes < HOLES_LEAST || (lattice && halves.some(face)) || (eyes(halves[0]) && mouth(halves[1])) || (eyes(halves[1]) && mouth(halves[0]));
}
