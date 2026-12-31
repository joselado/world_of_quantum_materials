// Per-world overworld layout: dispatches to one generator file per world
// (generators/world1.ts .. world10.ts, each named after that world's own
// course topic -- see generators/shared.ts's module comment and
// dev_notes/CODEMAP.md) rather than one shape shared by all ten. Every
// generator hands back its own walkable shape plus a `mid` point roughly on
// its own spine; this module then runs the same passes on all ten uniformly:
//
//  1. openGlade -- two headlands close the guardian's row except a
//     round clearing about `mid`, so every route from `start` to `goal` is
//     provably forced through it (invariant B, DESIGN.md §2/CODEMAP.md).
//  2. narrowGoalPass/openStartMouth/carryEntryRoad -- the ground narrows into
//     a pass at the goal and opens out of one at the start, so world N's entry
//     is the same piece of geography as world N-1's exit.
//  3. tidyGround -- closes what the passes above left too thin to walk on.
//  4. the shape's own `punch`, where it has one -- its features (palms,
//     vortex pits, lagoons, lakes, vacancies), placed in the ground as the
//     passes have left it.
//  5. the shape's own `finish`, where it has one -- settles what the shape
//     says about each tile (the sea of world 6, the domain tints of world 3)
//     against the finished grid.
//  6. deriveRows/scatterTokens -- encounter-row sampling and qumatessence
//     placement, computed from whatever the final ground connected to `start`
//     actually looks like rather than something each generator has to reason
//     about, and kept out of both passes.
//
// Generation is randomized and runs on every world entry (a fresh corridor
// each time), so a shape that fails an invariant just gets regenerated
// with fresh randomness rather than crashing the scene -- see
// generateWorldMap's retry loop, and generateFallbackWorld for what stands in
// for a shape that never comes out.
//
// How big the world is comes in as a WorldScale (generators/shared.ts), an
// explicit parameter rather than module state, so one process can generate at
// several sizes -- which is what lets scripts/mapgen-check.mjs prove both
// invariants at every size the Settings station offers.

import { ROOMY_WORLDS, gridDimsFor } from '../data/settings';
import type { MaterialType } from '../data/types';
import { generateFallbackMap } from './generators/fallback';
import {
  CorridorRow,
  GeneratedMap,
  GridPoint,
  NullableNumberGrid,
  WorldScale,
  FeatureCore,
  deriveRows,
  detourGround,
  flatGround,
  narrowGoalPass,
  openStartMouth,
  carryEntryRoad,
  passZoneRows,
  reachableGround,
  scatterTokens,
  tidyGround,
  unavoidableTiles,
  gladeWidth,
  openGlade,
  verifyChokepoint,
  worldScale,
} from './generators/shared';
import { closeDeadEnds, keepsWalk } from './generators/roads';
import { generateWorld1Map } from './generators/world1';
import { generateWorld2Map } from './generators/world2';
import { generateWorld3Map } from './generators/world3';
import { generateWorld4Map } from './generators/world4';
import { generateWorld5Map } from './generators/world5';
import { generateWorld6Map } from './generators/world6';
import { generateWorld7Map } from './generators/world7';
import { generateWorld8Map } from './generators/world8';
import { generateWorld9Map } from './generators/world9';
import { generateWorld10Map, mirrorImage, mirroredWorld } from './generators/world10';

export type { FeatureCore, GridPoint } from './generators/shared';

export interface WorldMap {
  walkable: boolean[][]; // [y][x] -- every walkable tile, whatever that world's own shape is
  tokens: number[][]; // [y][x] -- qumatessence value at a scattered handful of tiles, 0 = none
  rows: CorridorRow[]; // the runs of ground that are each offered one roll of a wild, one for each row of a base grid's width
  room: number; // how much more ground than the base grid the grid has, by which the least number of wilds grows
  start: GridPoint;
  goal: GridPoint;
  mid: GridPoint; // this world's guardian stands here, and every route is forced through it
  regionColor: NullableNumberGrid; // per-tile tint (world 1's half-fields, world 3's domains, world 6's sea)
  biomeOverride: NullableNumberGrid; // per-tile "render with world K's biome instead" (world 9's patches)
  featureCores: FeatureCore[]; // impassable tiles the shape was built around, each with its punched radius (world 5's vortex pits, world 8's local moments)
  domains?: number[][]; // [y][x] -- which bulk phase a blocked tile belongs to, -1 on walkable ground, on world 3's shape only; scripts/mapgen-check.mjs reads it
}

// How many times a world is rolled before the plain corridor stands in for it. At least half of the
// rolls come out in every world and size, so most maps need one or two, and the corridor is a
// safeguard that nobody meets. In the mirror a map has to be sound twice, which one in nine is in the
// hardest case, the desert on the smallest grid.
const MAX_ATTEMPTS = 40;
const MIRROR_ATTEMPTS = 200;
// The plain corridor winds less at every attempt, down to a straight one.
const CORRIDOR_ATTEMPTS = 10;

// Whether a world is laid on the larger grid (settings.ts's ROOM). World 10 has the one of
// the world that it mirrors.
export const isRoomy = (world: number, playerType?: MaterialType) => rollsOf(world, playerType) !== undefined;
const rollsOf = (world: number, playerType?: MaterialType): number | undefined => ROOMY_WORLDS[world === 10 ? mirroredWorld(playerType) : world];

function buildWorldShape(gridW: number, gridH: number, start: GridPoint, world: number, scale: WorldScale, playerType?: MaterialType): GeneratedMap {
  switch (world) {
    case 1:
      return generateWorld1Map(gridW, gridH, start, scale);
    case 2:
      return generateWorld2Map(gridW, gridH, start, scale);
    case 3:
      return generateWorld3Map(gridW, gridH, start, scale);
    case 4:
      return generateWorld4Map(gridW, gridH, start, scale);
    case 5:
      return generateWorld5Map(gridW, gridH, start, scale);
    case 6:
      return generateWorld6Map(gridW, gridH, start, scale);
    case 7:
      return generateWorld7Map(gridW, gridH, start, scale);
    case 8:
      return generateWorld8Map(gridW, gridH, start, scale);
    case 9:
      return generateWorld9Map(gridW, gridH, start, scale);
    case 10:
      return generateWorld10Map(gridW, gridH, start, scale, playerType);
    default:
      return generateFallbackMap(gridW, gridH, start, scale);
  }
}

// How many qumatessence pickups a world is seeded with. Scales with the
// world's size and not with its area: a pickup is something found while
// walking the route, so what has to stay constant is how often one turns up
// along it. The larger grid has more roads as well as longer ones, and so its
// pickups go by its room.
function tokenCount(scale: WorldScale, room: number): number {
  return Math.max(1, Math.round((5 + Math.floor(Math.random() * 4)) * scale.factor * room));
}

// Whether a finished ground keeps the rules every map obeys: the goal can be
// reached, only by the guardian's clearing, which is whole; and no tile the player
// cannot walk around lies where a wild may stand, which is anywhere but the
// pass rows, on which nothing spawns, and the guardian's own tile.
function isSound({ walkable, start, goal, mid }: GeneratedMap, gridW: number, gridH: number, scale: WorldScale): boolean {
  if (walkable[mid.y].filter(Boolean).length !== gladeWidth(scale)) return false;
  const ground = flatGround(walkable, gridW, gridH);
  if (!verifyChokepoint(walkable, gridW, gridH, start, goal, mid, ground)) return false;
  const forced = unavoidableTiles(walkable, gridW, gridH, start, goal, ground);
  if (!forced) return false;
  const passRows = passZoneRows(start, goal, mid, scale, gridH);
  return forced.every((tile) => passRows.has(tile.y) || (tile.x === mid.x && tile.y === mid.y));
}

// The passes every shape gets alike, in the order the module comment gives.
function shapeEnds(map: GeneratedMap, world: number, scale: WorldScale) {
  openGlade(map, scale);
  // After the chokepoint, so the pass wins where the two would ever land on
  // the same row; verifyChokepoint then rejects the shape if the taper cost
  // the guardian its forced crossing, and the retry loop rolls another.
  narrowGoalPass(map, scale);
  openStartMouth(map, scale);
  // World 1 is entered from the Lab, which is no place, so nothing lies behind it.
  if (world > 1) carryEntryRoad(map);
}

export function generateWorldMap(
  gridW: number,
  gridH: number,
  start: GridPoint,
  world: number,
  scale: WorldScale = worldScale(1),
  playerType?: MaterialType
): WorldMap {
  const attempts = world === 10 ? MIRROR_ATTEMPTS : MAX_ATTEMPTS;
  for (let attempt = 0; attempt < attempts; attempt++) {
    let candidate = buildWorldShape(gridW, gridH, start, world, scale, playerType);
    shapeEnds(candidate, world, scale);
    tidyGround(candidate, scale);
    if (candidate.punch && !candidate.punch(candidate, scale)) continue;
    closeDeadEnds(candidate, scale);
    if (!isSound(candidate, gridW, gridH, scale)) continue;
    if (candidate.finish && !candidate.finish(candidate, scale)) continue;
    if (world === 10) {
      const image = mirrorImage(candidate, scale, mirroredWorld(playerType), (map) => isSound(map, gridW, gridH, scale));
      if (!image) continue;
      candidate = image;
    }
    if (!keepsWalk(candidate, world, scale)) continue;
    return furnish(candidate, world, scale, playerType);
  }
  console.error(`mapgen: world ${world} failed to produce a valid chokepointed map after ${attempts} attempts -- falling back to the plain corridor`);
  return generateFallbackWorld(gridW, gridH, start, world, scale, playerType);
}

// The plain corridor, held to the same rules as every other map: one that fails
// is rolled again with less wind in it, down to a straight one. Exported for
// scripts/mapgen-check.mjs, which could wait for ever to be given one.
export function generateFallbackWorld(gridW: number, gridH: number, start: GridPoint, world: number, scale: WorldScale, playerType?: MaterialType): WorldMap {
  for (let attempt = 0; ; attempt++) {
    const corridor = generateFallbackMap(gridW, gridH, start, scale, Math.max(0, 1 - attempt / CORRIDOR_ATTEMPTS));
    shapeEnds(corridor, world, scale);
    tidyGround(corridor, scale);
    closeDeadEnds(corridor, scale);
    if ((isSound(corridor, gridW, gridH, scale) && isWide(corridor, scale)) || attempt === 2 * CORRIDOR_ATTEMPTS) return furnish(corridor, world, scale, playerType);
  }
}

// The corridor stands in for a whole world, so at least half of its rows are wide.
function isWide({ walkable }: GeneratedMap, scale: WorldScale): boolean {
  const widths = walkable.map((row) => row.filter(Boolean).length).filter((n) => n > 0).sort((a, b) => a - b);
  return widths[widths.length >> 1] >= scale.tiles(4);
}

// What stands on a finished ground: the rows wilds are rolled on and the
// qumatessence.
function furnish(map: GeneratedMap, world: number, scale: WorldScale, playerType?: MaterialType): WorldMap {
  const { walkable, start, goal, mid, regionColor, biomeOverride, featureCores, domains } = map;
  const gridH = walkable.length;
  const gridW = walkable[0].length;
  // Nothing spawns inside either pass. Encounters are sampled per corridor
  // row, so dropping those rows here keeps them out; tokens are placed by
  // tile and take the same row set.
  //
  // Both read the ground connected to `start` rather than the whole walkable
  // grid: a network-shaped world can carry branches the chokepoint's row wall
  // severed from the route, and a wild or a labelled pickup on one of those
  // is something the player can see across the gap and never reach.
  const ground = flatGround(walkable, gridW, gridH);
  const routeGround = reachableGround(walkable, gridW, gridH, start, ground);
  const passRows = passZoneRows(start, goal, mid, scale, gridH);
  const offers = rollsOf(world, playerType) ?? 1;
  const room = offers * (gridH / gridDimsFor(scale.factor).h);
  const rows = deriveRows(routeGround, gridW, gridH, offers).filter((r) => !passRows.has(r.y));
  const detour = detourGround(walkable, gridW, gridH, start, goal, scale, ground);
  const tokens = scatterTokens(routeGround, gridW, gridH, world, [start, goal, mid], tokenCount(scale, room), passRows, detour);
  return { walkable, tokens, rows, room, start, goal, mid, regionColor, biomeOverride, featureCores, domains };
}
