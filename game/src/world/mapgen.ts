// Per-world overworld layout: dispatches to one generator file per world
// (generators/world1.ts .. world10.ts, each named after that world's own
// course topic -- see generators/shared.ts's module comment and
// dev_notes/CODEMAP.md) rather than one shape shared by all ten. Every
// generator hands back its own walkable shape plus a `mid` point roughly on
// its own spine; this module then runs the same passes on all ten uniformly:
//
//  1. forceChokepoint -- walls off the guardian's row except a small gap
//     centered on `mid`, so every route from `start` to `goal` is provably
//     forced through it (invariant B, DESIGN.md §2/CODEMAP.md).
//  2. narrowGoalPass/openStartMouth -- the corridor tapers into a pass at the
//     goal and opens out of one at the start, so world N's entry is the same
//     piece of geography as world N-1's exit.
//  3. the shape's own `finish`, where it has one -- settles what the shape
//     says about each tile (the sea of world 6, the domain tints of world 3)
//     against the grid the passes above leave.
//  4. deriveRows/scatterTokens -- encounter-row sampling and qumatessence
//     placement, computed from whatever the final ground connected to `start`
//     actually looks like rather than something each generator has to reason
//     about, and kept out of both passes.
//
// Generation is randomized and runs on every world entry (a fresh corridor
// each time), so a shape that fails an invariant just gets regenerated
// with fresh randomness rather than crashing the scene -- see
// generateWorldMap's retry loop.
//
// How big the world is comes in as a WorldScale (generators/shared.ts), an
// explicit parameter rather than module state, so one process can generate at
// several sizes -- which is what lets scripts/mapgen-check.mjs prove both
// invariants at every size the Settings station offers.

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
  forceChokepoint,
  narrowGoalPass,
  openStartMouth,
  carryEntryRoad,
  passZoneRows,
  reachable,
  reachableGround,
  scatterTokens,
  unavoidableTiles,
  verifyChokepoint,
  worldScale,
} from './generators/shared';
import { generateWorld1Map } from './generators/world1';
import { generateWorld2Map } from './generators/world2';
import { generateWorld3Map } from './generators/world3';
import { generateWorld4Map } from './generators/world4';
import { generateWorld5Map } from './generators/world5';
import { generateWorld6Map } from './generators/world6';
import { generateWorld7Map } from './generators/world7';
import { generateWorld8Map } from './generators/world8';
import { generateWorld9Map } from './generators/world9';
import { generateWorld10Map } from './generators/world10';

export type { FeatureCore, GridPoint } from './generators/shared';

export interface WorldMap {
  walkable: boolean[][]; // [y][x] -- every walkable tile, whatever that world's own shape is
  tokens: number[][]; // [y][x] -- qumatessence value at a scattered handful of tiles, 0 = none
  rows: CorridorRow[]; // at most one entry per grid row, for row-based encounter placement
  start: GridPoint;
  goal: GridPoint;
  mid: GridPoint; // this world's guardian stands here, and every route is forced through it
  regionColor: NullableNumberGrid; // per-tile tint (world 1's/3's/8's colored branches/domains)
  biomeOverride: NullableNumberGrid; // per-tile "render with world K's biome instead" (world 9's patches)
  featureCores: FeatureCore[]; // impassable tiles the shape was built around, each with its punched radius (world 5's vortex pits, world 8's local moments)
  domains?: number[][]; // [y][x] -- which bulk phase a blocked tile belongs to, -1 on walkable ground, on world 3's shape only; scripts/mapgen-check.mjs reads it
}

const MAX_ATTEMPTS = 10;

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
// world's own length rather than its area: a pickup is something found while
// walking the route, so what has to stay constant is how often one turns up
// along it.
function tokenCount(scale: WorldScale): number {
  return Math.max(1, Math.round((5 + Math.floor(Math.random() * 4)) * scale.factor));
}

// Whether some tile the player cannot walk around lies on ground where a wild
// may stand: anywhere but the pass rows, which nothing spawns on, and the
// guardian's own tile.
function hasSingleTileCrossing(map: GeneratedMap, gridW: number, gridH: number, scale: WorldScale): boolean {
  const passRows = passZoneRows(map.start, map.goal, map.mid, scale, gridH);
  return unavoidableTiles(map.walkable, gridW, gridH, map.start, map.goal).some(
    (tile) => !passRows.has(tile.y) && !(tile.x === map.mid.x && tile.y === map.mid.y)
  );
}

export function generateWorldMap(
  gridW: number,
  gridH: number,
  start: GridPoint,
  world: number,
  scale: WorldScale = worldScale(1),
  playerType?: MaterialType
): WorldMap {
  let result: GeneratedMap | null = null;

  for (let attempt = 0; attempt < MAX_ATTEMPTS && !result; attempt++) {
    const candidate = buildWorldShape(gridW, gridH, start, world, scale, playerType);
    forceChokepoint(candidate.walkable, gridW, candidate.mid);
    // After the chokepoint, so the pass wins where the two would ever land on
    // the same row; verifyChokepoint below then rejects the shape if the
    // taper cost the guardian its forced crossing, and the retry loop rolls
    // another.
    narrowGoalPass(candidate.walkable, gridW, gridH, candidate.goal, candidate.mid, scale);
    openStartMouth(candidate.walkable, gridW, gridH, candidate.start, candidate.mid, scale);
    // World 1 is entered from the Lab, which is no place, so nothing lies behind it.
    if (world > 1) carryEntryRoad(candidate.walkable, gridW, gridH, candidate.start);
    if (!reachable(candidate.walkable, gridW, gridH, candidate.start, candidate.goal)) continue;
    if (!verifyChokepoint(candidate.walkable, gridW, gridH, candidate.start, candidate.goal, candidate.mid)) continue;
    if (hasSingleTileCrossing(candidate, gridW, gridH, scale)) continue;
    if (candidate.finish && !candidate.finish(candidate, scale)) continue;
    result = candidate;
  }

  if (!result) {
    console.error(`mapgen: world ${world} failed to produce a valid chokepointed map after ${MAX_ATTEMPTS} attempts -- falling back to the plain corridor`);
    result = generateFallbackMap(gridW, gridH, start, scale);
    forceChokepoint(result.walkable, gridW, result.mid);
    narrowGoalPass(result.walkable, gridW, gridH, result.goal, result.mid, scale);
    openStartMouth(result.walkable, gridW, gridH, result.start, result.mid, scale);
    if (world > 1) carryEntryRoad(result.walkable, gridW, gridH, result.start);
  }

  // Nothing spawns inside either pass. Encounters are sampled per corridor
  // row, so dropping those rows here keeps them out; tokens are placed by
  // tile and take the same row set.
  //
  // Both read the ground connected to `start` rather than the whole walkable
  // grid: a network-shaped world can carry branches the chokepoint's row wall
  // severed from the route, and a wild or a labelled pickup on one of those
  // is something the player can see across the gap and never reach.
  const routeGround = reachableGround(result.walkable, gridW, gridH, result.start);
  const passRows = passZoneRows(result.start, result.goal, result.mid, scale, gridH);
  const rows = deriveRows(routeGround, gridW, gridH).filter((r) => !passRows.has(r.y));
  const tokens = scatterTokens(routeGround, gridW, gridH, world, [result.start, result.goal, result.mid], tokenCount(scale), passRows);

  const { walkable, goal, mid, regionColor, biomeOverride, featureCores, domains } = result;
  return { walkable, tokens, rows, start: result.start, goal, mid, regionColor, biomeOverride, featureCores, domains };
}
