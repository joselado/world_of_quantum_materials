import Phaser from 'phaser';
import { getBiome } from '../../../art/biomes';
import type { Biome } from '../../../art/biomes';
import { contourSteps } from '../../../art/contours';
import type { ContourPoint, TileContour } from '../../../art/contours';
import { allOf } from '../../../art/steps';
import type { Steps } from '../../../art/steps';
import type { FeatureCore, GridPoint } from '../../../world/mapgen';
import { isDomainTint } from '../../../world/generators/world3';
import { isSeaTint } from '../../../world/generators/world6';
import { gridW, gridH } from '../projection';
import { SEA_END_ROWS, SEA_ROWS, layComingSea, withoutSea } from './border';
import { buildPhaseBorders } from './borders';
import { CoastLine } from './coast';
import type { Coast } from '../../../world/shore';
import type { GroundMark, OffPathKind, TerrainPlan, TerrainTile, TileFeature } from './types';

// The grid as the plan pass reads it -- everything OverworldScene knows about
// the map that decides what a tile is made of.
export interface TerrainSource {
  walkable: boolean[][];
  regionColor: (number | null)[][];
  biomeOverride: (number | null)[][];
  featureCores: FeatureCore[];
  flowerMap: boolean[][];
  midTile: GridPoint;
  biome: Biome;
  // Whether the road stops at this world's far edge instead of running on
  // past it, as at the sea behind World 10. It
  // decides whether the far edge row is drawn as a continuing road or as a
  // real edge with its own boundary curve, bank and rim light.
  endsAtCliff: boolean;
  // The row that edge lies behind, where it is not the first one that is walked on.
  edgeRow?: number;
  // The row of the pass, where the land goes on behind it and is still of this world.
  passRow?: number;
  // Where the land ends in the sea, if it does.
  coast?: Coast;
  // Whether the ground is closed all around, and nothing runs on at the far edge (the
  // land behind a portal, src/ultraquantum/portalLand.ts).
  closed?: boolean;
  // The world the road runs on into, null for the last.
  next: Biome | null;
  // Lines on the ground (types.ts), for a land that is a floor.
  marks?: GroundMark[];
}

// Terrain rendering splits in two: reading the grid (this, cached by the
// scene for as long as the grid stands still) and projecting/painting it
// (paint.ts, every frame). Everything here is camera-independent, so the
// whole grid is classified in one pass rather than just the currently-visible
// window -- a shape that spans the window edge (a wall run, a traced
// boundary) stays one continuous shape instead of being cut at whatever the
// camera happened to see when the plan was built.
export const buildTerrainPlan = (src: TerrainSource): TerrainPlan => allOf(planSteps(src));

// The same a little at a time (battle/arenaLand.ts).
export function* planSteps(given: TerrainSource): Steps<TerrainPlan> {
  const coast = given.coast ? new CoastLine(given.coast, given.walkable) : null;
  yield;
  // What leads out over the water is no part of the land (sea.ts).
  const src = coast?.north ? { ...given, walkable: given.walkable.map((row, y) => (coast.crosses(y) || y < coast.from ? row.map((open, x) => open && coast.at(x, y) > 0.5) : row)) } : given;
  const features = survivingFeatures(src);
  const tiles = continuedSouth(classifyTiles(src, features));
  yield;
  // What is drawn as road: the walkable ground, and the ground a palm stands on.
  const road = src.walkable.map((row, y) => row.map((open, x) => open || tiles[y][x].planted));
  const farEdgeRow = src.closed ? 0 : src.edgeRow ?? findFarEdgeRow(src.walkable);
  const next = src.endsAtCliff ? null : src.next;
  const seaAhead = next?.wallTheme === 'coast' && src.biome.wallTheme !== 'coast';
  if (seaAhead) layComingSea(tiles, farEdgeRow, src.walkable.length);
  fillMarginTints(tiles, farEdgeRow);
  const continued = <T>(rows: T[][]) => continuedSouth(src.endsAtCliff ? rows : depthContinued(rows, farEdgeRow));
  const patched = src.biomeOverride.some((row) => row.some((world) => world != null));
  const contours = yield* contourSteps(continued(road), gridW(), tiles.length, patched ? continued(src.biomeOverride) : undefined, src.biome.wallTheme === 'rock');
  yield;
  rampTints(tiles, contours);
  yield;
  const seaFrom = seaAhead ? farEdgeRow + SEA_ROWS : null;
  const seaEnd = next && src.biome.wallTheme === 'coast' ? { row: farEdgeRow - SEA_END_ROWS, tiles: withoutSea(tiles[farEdgeRow]) } : null;
  return { tiles, farEdgeRow, passRow: src.passRow ?? farEdgeRow, closed: !!src.closed, mid: src.midTile, contours, features, seaFrom, seaEnd, borders: buildPhaseBorders(tiles, contours, farEdgeRow), coast, marks: byRow(src.marks ?? []) };
}

function byRow(marks: GroundMark[]): TerrainPlan['marks'] {
  const rows: TerrainPlan['marks'] = new Map();
  for (const mark of marks) {
    const row = Math.round((mark.a.y + mark.b.y) / 2);
    const there = rows.get(row);
    if (there) there.push(mark);
    else rows.set(row, [mark]);
  }
  return rows;
}

// How many rows the plan runs on past the grid's near edge, each one the last
// row again. The Restless Coast's beach is walkable down to that last row, and
// the camera stands behind the player, so a little of the ground south of the
// grid is in the frame there. The paint pass visits three rows behind the
// player's own (paint.ts's PAST_CAMERA_ROWS), and the trace smooths a boundary
// over three corners, so with three rows the beach's sides run straight out of
// the frame and its false end stays behind the camera.
const SOUTH_ROWS = 3;

function continuedSouth<T>(rows: T[][]): T[][] {
  const last = rows[rows.length - 1];
  return [...rows, ...Array.from({ length: SOUTH_ROWS }, () => last)];
}

// How many rows a branch's tint comes on over at its near end, and goes over
// at its far end, and how many steps a row of that is painted in. Every row is
// one flat colour across (the walkable floor's rule), so what softens the start
// of a branch is depth alone; painted a row to a step, the change would be a
// flight of stairs a hundred pixels deep at the player's feet.
const TINT_RAMP_ROWS = 5;
const TINT_ROW_STEPS = 4;
// Past the guardian the two branches lie side by side, and where the hedge between them has a
// gap the order parameter goes through zero on the way across, as in any domain wall. So each
// tint fades out toward the gap over this many tiles.
const TINT_WALL_TILES = 3;

// The Mean Fields' two broken-symmetry branches (world/generators/world1.ts)
// grow out of the one field rather than starting on a line across it: an order
// parameter grows from zero. The generator tints whole rows of a branch at one
// strength, and the share each row really carries is worked out here from how
// far the row is from the branch's two ends, so the grid the save holds stays
// as it was generated. The tints that name a bulk phase or the sea are labels
// rather than a growing order, and keep their full strength everywhere.
function rampTints(tiles: TerrainTile[][], contours: (TileContour | null)[][]) {
  const branchRow = (y: number) => !!tiles[y]?.some((tile) => tile.regionTint !== null && !isDomainTint(tile.regionTint) && !isSeaTint(tile.regionTint));
  let from = 0;
  while (from < tiles.length) {
    if (!branchRow(from)) {
      from++;
      continue;
    }
    let to = from;
    while (branchRow(to + 1)) to++;
    const ramp = Math.min(TINT_RAMP_ROWS, (to - from + 1) / 2);
    // The open ground of these rows that is in neither branch: the gaps.
    const gaps: { x: number; y: number }[] = [];
    for (let y = from; y <= to; y++) tiles[y].forEach((tile, x) => tile.kind === 'path' && tile.regionTint === null && gaps.push({ x, y }));
    // The share at a line `at` across the grid, in rows from the branch's end.
    const share = (at: number) => Phaser.Math.Easing.Sine.InOut(Phaser.Math.Clamp(Math.min(at - (from - 0.5), to + 0.5 - at) / ramp, 0, 1));
    for (let y = from; y <= to; y++) {
      const middle = share(y);
      const whole = share(y - 0.5) === 1 && share(y + 0.5) === 1;
      // continuedSouth repeats one row object, which is ramped once.
      tiles[y].forEach((tile, x) => {
        if (tile.regionTint === null) return;
        const near = gaps.filter((gap) => Math.hypot(gap.x - x, gap.y - y) < TINT_WALL_TILES + 1);
        if (whole && !near.length) return;
        tile.tintShare = middle;
        if (tile.kind !== 'path') return;
        const outline = contours[y]?.[x]?.outline ?? [
          { x: x - 0.5, y: y - 0.5 },
          { x: x + 0.5, y: y - 0.5 },
          { x: x + 0.5, y: y + 0.5 },
          { x: x - 0.5, y: y + 0.5 },
        ];
        tile.tintSteps = [];
        const part = 1 / TINT_ROW_STEPS;
        for (let k = 0; k < TINT_ROW_STEPS; k++) {
          const at = y - 0.5 + (k + 0.5) * part;
          const row = k === 0 ? outline : partPast(outline, 'y', at - part / 2);
          // Each step lies over the last, across the row as well where the tint changes there.
          for (let m = 0; m < (near.length ? TINT_ROW_STEPS : 1); m++) {
            const step = m === 0 ? row : partPast(row, 'x', x - 0.5 + m * part);
            const away = Math.min(...near.map((gap) => Math.hypot(gap.x - (x - 0.5 + (m + 0.5) * part), gap.y - at)));
            if (step.length >= 3) tile.tintSteps.push({ outline: step, share: share(at) * Phaser.Math.Easing.Sine.InOut(Phaser.Math.Clamp((away - 0.4) / TINT_WALL_TILES, 0, 1)) });
          }
        }
      });
    }
    from = to + 1;
  }
}

// The part of an outline past the line at `from` across the grid or along it: nearer to the
// camera, or to the right.
function partPast(outline: ContourPoint[], axis: 'x' | 'y', from: number): ContourPoint[] {
  const out: ContourPoint[] = [];
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length];
    if (a[axis] >= from) out.push(a);
    if (a[axis] >= from !== b[axis] >= from) {
      const t = (from - a[axis]) / (b[axis] - a[axis]);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  });
  return out;
}

// Past the sides of the grid, and past its far edge where the road stops
// there, a walkable tile goes on as impassable ground. A seam that ends so has
// a bulk phase on each side, and no ground lies between two phases, so the
// ground that continues it belongs to the nearer of them.
function fillMarginTints(tiles: TerrainTile[][], farEdgeRow: number) {
  const fill = (line: TerrainTile[]) => {
    line.forEach((tile, i) => {
      if (tile.kind !== 'path' || tile.regionTint !== null) return;
      for (let d = 1; d < line.length; d++) {
        const near = [line[i - d], line[i + d]].find((other) => isDomainTint(other?.regionTint ?? null));
        if (!near) continue;
        tile.marginTint = near.regionTint;
        return;
      }
    });
  };
  fill(tiles[farEdgeRow]);
  for (const x of [0, gridW() - 1]) fill(tiles.map((row) => row[x]));
}

// The generator's features as the finished grid still holds them. A core only
// counts where the grid actually left it blocked, and its reach is the
// largest disc around it the grid still has blocked whole: a road
// opened over a part of it (the clearing of a fight, battle/arenaLand.ts) leaves
// less of it, and a feature drawn on walkable floor would be a hole in the
// road -- or, for one drawn whole across its disc, paint on it.
function survivingFeatures(src: TerrainSource): FeatureCore[] {
  const out: FeatureCore[] = [];
  for (const core of src.featureCores) {
    if (src.walkable[core.y]?.[core.x]) continue;
    let radius = 0;
    for (let r = core.radius; r > 0; r--) {
      if (discBlocked(src.walkable, core, r)) {
        radius = r;
        break;
      }
    }
    out.push({ x: core.x, y: core.y, radius });
  }
  return out;
}

// Whether every tile of the disc of this radius around the core (the same
// disc world/generators/shared.ts's discIsland punches) is still blocked.
function discBlocked(walkable: boolean[][], core: GridPoint, radius: number): boolean {
  const reach = Math.floor(radius);
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      if (dx * dx + dy * dy > radius * radius) continue;
      if (walkable[core.y + dy]?.[core.x + dx]) return false;
    }
  }
  return true;
}

function classifyTiles(src: TerrainSource, features: FeatureCore[]): TerrainTile[][] {
  const cols = gridW();
  const rows = gridH();
  // Every tile of every surviving feature's disc, keyed by position, with
  // its place in the disc -- the core itself at (0, 0).
  const featureAt = new Map<string, TileFeature>();
  for (const f of features) {
    const reach = Math.floor(f.radius);
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        if (dx * dx + dy * dy > f.radius * f.radius) continue;
        featureAt.set(`${f.x + dx},${f.y + dy}`, { dx, dy, radius: f.radius });
      }
    }
  }
  const plan: TerrainTile[][] = [];
  for (let y = 0; y < rows; y++) {
    const row: TerrainTile[] = [];
    for (let x = 0; x < cols; x++) {
      // World 9's defect patches (world/generators/world9.ts) tag a tile
      // with which world's biome table it should render with instead of
      // this scene's own -- every other world leaves this null.
      const overrideWorld = src.biomeOverride[y]?.[x];
      const walkable = !!src.walkable[y]?.[x];
      // The Defective Volcano's plain stands in lava. A patch borrowed from another
      // world is a piece of the plain, and past the plain's edge there is
      // nothing but the lava.
      const molten = !walkable && src.biome.wallTheme === 'lava';
      const biome = overrideWorld != null && !molten ? getBiome(overrideWorld) : src.biome;
      const regionTint = molten ? null : src.regionColor[y]?.[x] ?? null;
      const feature = featureAt.get(`${x},${y}`) ?? null;
      const planted = !walkable && feature !== null && biome.wallTheme === 'palms';
      row.push({
        kind: walkable || planted ? 'path' : offPathKindOf(biome),
        biome,
        regionTint,
        marginTint: regionTint,
        tintShare: 1,
        tintSteps: null,
        decorate: !!src.flowerMap[y]?.[x],
        featureCore: feature !== null && feature.dx === 0 && feature.dy === 0,
        planted,
        feature,
      });
    }
    plan.push(row);
  }
  return plan;
}

// A tile's off-path material is its biome's, whatever else the tile carries.
// A mapgen domain tint (world/mapgen.ts, world3.ts's Voronoi cells) colors
// that material rather than replacing it: the Winding Borders' domain hues
// color the ground and the boulders on it, so the tint says which phase it is
// and the material that it cannot be walked on.
export function offPathKindOf(biome: Biome): OffPathKind {
  return biome.wallTheme === 'rock' ? 'solid' : biome.wallTheme;
}

// The northernmost row the corridor reaches -- every generator paints its
// last band on the goal row and leaves the rows north of it unwalkable, so
// this is the last row that carries the path. It is the row the depth
// margin (paint.ts's drawRowBeyond) continues toward the horizon, the way
// the lateral margin continues the grid's left/right edge column.
function findFarEdgeRow(walkable: boolean[][]): number {
  for (let y = 0; y < gridH(); y++) {
    for (let x = 0; x < gridW(); x++) {
      if (walkable[y]?.[x]) return y;
    }
  }
  return 0;
}

// The walkability the contour trace sees where the road runs on past the far
// edge: the real grid, with every row north of the far edge row carrying that
// row's walkability instead of its own. A world that ends at a cliff passes
// its grid through untouched, because there the far edge really is one and
// has earned every edge treatment the trace gives a boundary. The trace treats out-of-grid as impassable, so without this the far
// edge row's path tiles would be traced as bounded on their north side and
// wear a boundary curve, bank and rim light straight across a
// road the depth margin then continues past them. Movement still collides
// against the untouched `walkable` grid, so the repeated road is scenery:
// the player leaves through the goal tile, not by walking up it.
// The patches of ground are continued the same way, so a patch on the far edge
// row runs on with the road.
function depthContinued<T>(rows: T[][], farEdgeRow: number): T[][] {
  return farEdgeRow <= 0 ? rows : rows.map((row, y) => (y < farEdgeRow ? rows[farEdgeRow] : row));
}
