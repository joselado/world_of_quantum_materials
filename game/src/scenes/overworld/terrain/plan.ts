import Phaser from 'phaser';
import { getBiome } from '../../../art/biomes';
import type { Biome } from '../../../art/biomes';
import { buildContourGrid } from '../../../art/contours';
import type { ContourPoint, TileContour } from '../../../art/contours';
import type { FeatureCore, GridPoint } from '../../../world/mapgen';
import { isDomainTint } from '../../../world/generators/world3';
import { isSeaTint } from '../../../world/generators/world6';
import { gridW, gridH } from '../projection';
import { buildPhaseBorders } from './borders';
import type { BattleLocale, OffPathKind, TerrainPlan, TerrainTile, TileFeature } from './types';
import type { WallTheme } from '../../../art/biomes';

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
  // past it -- the Devouring Mirror's cliff, once The Adapted has fallen. It
  // decides whether the far edge row is drawn as a continuing road or as a
  // real edge with its own boundary curve, bank and rim light.
  endsAtCliff: boolean;
}

// Terrain rendering splits in two: reading the grid (this, cached by the
// scene for as long as the grid stands still) and projecting/painting it
// (paint.ts, every frame). Everything here is camera-independent, so the
// whole grid is classified in one pass rather than just the currently-visible
// window -- a shape that spans the window edge (a wall run, a traced
// boundary) stays one continuous shape instead of being cut at whatever the
// camera happened to see when the plan was built.
export function buildTerrainPlan(src: TerrainSource): TerrainPlan {
  const features = survivingFeatures(src);
  const tiles = continuedSouth(classifyTiles(src, features));
  const farEdgeRow = findFarEdgeRow(src.walkable);
  fillMarginTints(tiles, farEdgeRow);
  const continued = <T>(rows: T[][]) => continuedSouth(src.endsAtCliff ? rows : depthContinued(rows, farEdgeRow));
  const patched = src.biomeOverride.some((row) => row.some((world) => world != null));
  const contours = buildContourGrid(continued(src.walkable), gridW(), tiles.length, patched ? continued(src.biomeOverride) : undefined);
  rampTints(tiles, contours);
  return { tiles, farEdgeRow, contours, features, borders: buildPhaseBorders(tiles, contours, farEdgeRow) };
}

// How many rows the plan runs on past the grid's near edge, each one the last
// row again. The Broken Coast's beach is walkable down to that last row, and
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
    // The share at a line `at` across the grid, in rows from the branch's end.
    const share = (at: number) => Phaser.Math.Easing.Sine.InOut(Phaser.Math.Clamp(Math.min(at - (from - 0.5), to + 0.5 - at) / ramp, 0, 1));
    for (let y = from; y <= to; y++) {
      const middle = share(y);
      const whole = share(y - 0.5) === 1 && share(y + 0.5) === 1;
      // continuedSouth repeats one row object, which is ramped once.
      tiles[y].forEach((tile, x) => {
        if (whole || tile.regionTint === null) return;
        tile.tintShare = middle;
        if (tile.kind !== 'path') return;
        const outline = contours[y]?.[x]?.outline ?? [
          { x: x - 0.5, y: y - 0.5 },
          { x: x + 0.5, y: y - 0.5 },
          { x: x + 0.5, y: y + 0.5 },
          { x: x - 0.5, y: y + 0.5 },
        ];
        tile.tintSteps = [];
        for (let k = 0; k < TINT_ROW_STEPS; k++) {
          const part = k === 0 ? outline : nearPart(outline, y - 0.5 + k / TINT_ROW_STEPS);
          if (part.length >= 3) tile.tintSteps.push({ outline: part, share: share(y - 0.5 + (k + 0.5) / TINT_ROW_STEPS) });
        }
      });
    }
    from = to + 1;
  }
}

// The part of an outline nearer the camera than the line `y` across the grid.
function nearPart(outline: ContourPoint[], y: number): ContourPoint[] {
  const out: ContourPoint[] = [];
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length];
    if (a.y >= y) out.push(a);
    if (a.y >= y !== b.y >= y) out.push({ x: a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y), y });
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
// largest disc around it the grid still has blocked whole: the shared
// chokepoint and pass passes run after the generator and could carve a pit or
// a pool open, and a feature drawn on walkable floor would be a hole in the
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
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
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
    for (let dy = -f.radius; dy <= f.radius; dy++) {
      for (let dx = -f.radius; dx <= f.radius; dx++) {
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
      // The Defect Scars' plain stands in lava. A patch borrowed from another
      // world is a piece of the plain, and past the plain's edge there is
      // nothing but the lava.
      const molten = !walkable && src.biome.wallTheme === 'lava';
      const biome = overrideWorld != null && !molten ? getBiome(overrideWorld) : src.biome;
      const regionTint = molten ? null : src.regionColor[y]?.[x] ?? null;
      const feature = featureAt.get(`${x},${y}`) ?? null;
      row.push({
        kind: walkable ? 'path' : offPathKindOf(biome),
        biome,
        regionTint,
        marginTint: regionTint,
        tintShare: 1,
        tintSteps: null,
        decorate: !!src.flowerMap[y]?.[x],
        featureCore: feature !== null && feature.dx === 0 && feature.dy === 0,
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

// The same mapping read backwards, for a caller holding a sampled kind and
// needing the theme a biome would have stated it with (BattleScene's
// arena color grade). Kept beside its forward half so the two can't drift.
export function wallThemeOf(kind: OffPathKind): WallTheme {
  return kind === 'solid' ? 'rock' : kind;
}

// How far around the encounter tile counts as "here". Two tiles out matches
// World 9's smallest defect patch (world/generators/world9.ts's
// PATCH_RADIUS_MIN), so a patch the player is standing in carries its own
// tally, while the window stays small enough that two spots a few tiles apart
// read different surroundings.
const LOCALE_RADIUS = 2;

// What the battle arena is told about where the fight started: the tile the
// player stands on, its own biome, and a read of the ground around it. Mid
// corridor there may be no impassable tile within the window at all, in which
// case the surround falls back to what the tile's biome says its off-path
// material is -- the world's own answer, which is the right one for a fight
// in the open.
export function sampleBattleLocale(plan: TerrainPlan, at: GridPoint): BattleLocale {
  const x = Math.min(gridW() - 1, Math.max(0, at.x));
  const y = Math.min(gridH() - 1, Math.max(0, at.y));
  const here = plan.tiles[y][x];
  const kinds = new Map<OffPathKind, number>();
  const tints = new Map<number, number>();
  const shares = new Map<number, number>();
  for (let yy = Math.max(0, y - LOCALE_RADIUS); yy <= Math.min(gridH() - 1, y + LOCALE_RADIUS); yy++) {
    for (let xx = Math.max(0, x - LOCALE_RADIUS); xx <= Math.min(gridW() - 1, x + LOCALE_RADIUS); xx++) {
      const tile = plan.tiles[yy][xx];
      if (tile.kind !== 'path') kinds.set(tile.kind, (kinds.get(tile.kind) ?? 0) + 1);
      if (tile.regionTint == null) continue;
      tints.set(tile.regionTint, (tints.get(tile.regionTint) ?? 0) + 1);
      shares.set(tile.regionTint, (shares.get(tile.regionTint) ?? 0) + tile.tintShare);
    }
  }
  const corridorRows = gridH() - 1 - plan.farEdgeRow;
  const regionTint = dominant(tints);
  return {
    x,
    y,
    biome: here.biome,
    surround: dominant(kinds) ?? offPathKindOf(here.biome),
    regionTint,
    tintShare: regionTint == null ? 0 : shares.get(regionTint)! / tints.get(regionTint)!,
    rowsToPass: y - plan.farEdgeRow,
    convergence: corridorRows <= 0 ? 1 : Phaser.Math.Clamp((gridH() - 1 - y) / corridorRows, 0, 1),
  };
}

// The most common entry, with ties going to whichever was met first -- the
// window is walked in a fixed order, so the same spot always answers the same
// way.
function dominant<T>(counts: Map<T, number>): T | null {
  let best: T | null = null;
  let bestCount = 0;
  counts.forEach((count, key) => {
    if (count > bestCount) {
      best = key;
      bestCount = count;
    }
  });
  return best;
}

// The northernmost row the corridor reaches -- every generator paints its
// last band on the goal row and leaves the rows north of it unwalkable, so
// this is the last row that carries the path. It is the row the depth
// margin (paint.ts's drawMarginRows) continues toward the horizon, the way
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
