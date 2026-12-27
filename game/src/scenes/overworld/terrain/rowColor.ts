import type { Biome } from '../../../art/biomes';
import { blend } from '../../../art/colors';
import { hazeTarget } from '../sky';
import { SEA_TINT, isSeaTint } from '../../../world/generators/world6';
import { isDomainTint } from '../../../world/generators/world3';
import { borderAt, seaShare } from './border';
import type { TerrainTile, TerrainView } from './types';

// What colour the ground of a tile is, before any air or light.

// A tile's ground colour on its far edge, in its middle and on its near edge.
const groundOf: [number, number, number] = [0, 0, 0];
export function groundColors(view: TerrainView, tile: TerrainTile, y: number, path: boolean, tint: number | null, share = tile.tintShare): [number, number, number] {
  const rg = rowGround(view, tile.biome, y);
  const running = isSeaTint(tint) || (tile.biome === view.biome && borderAt(view, y) !== null);
  if (path) {
    groundOf[1] = floorColor(tile, rg.path, share);
    groundOf[0] = running ? floorColor(tile, rg.pathFar, share) : groundOf[1];
    groundOf[2] = running ? floorColor(tile, rg.pathNear, share) : groundOf[1];
  } else {
    groundOf[1] = offPathColor(view, tile.biome, tint, y, share);
    groundOf[0] = running ? offPathColor(view, tile.biome, tint, y, share, -1) : groundOf[1];
    groundOf[2] = running ? offPathColor(view, tile.biome, tint, y, share, 1) : groundOf[1];
  }
  return groundOf;
}

// The colour of a floor tile: its row's own (rowGround), with `share` of its
// region's tint.
export function floorColor(tile: TerrainTile, path: number, share: number): number {
  return tile.regionTint != null ? blend(path, tile.regionTint, share * 0.55) : path;
}

// Ground colors memoized per row. Everything feeding a tile's base color is
// fixed across one grid row except the tile's own biome: the row index and
// the camera fix the depth, so the haze target and the share of the
// neighbouring world's ground (border.ts) are constant along the row. Only the
// region tint is genuinely per-tile, and the caller applies it on top of what
// is cached here.
//
// A row spans one or two biomes in practice, so a short linear scan is
// cheaper than hashing, and entries are rewritten in place rather than
// reallocated. The row sweep is strictly row-major (each row with its
// margin and its own tiles), so a single row's worth of entries is all that ever needs to be
// live. Keyed on the row index and reset at the top of every frame, because
// the camera moves between frames and the same row index then sits at a
// different depth.
export interface RowGround {
  biome: Biome;
  haze: number;
  path: number;
  ground: number;
  // The same on the row's far and near edges, where the colour runs.
  pathFar: number;
  pathNear: number;
  groundFar: number;
  groundNear: number;
}

const rowGroundCache: RowGround[] = [];
let rowGroundCount = 0;
let rowGroundRow = NaN;

export function rowGround(view: TerrainView, biome: Biome, gy: number): RowGround {
  if (gy !== rowGroundRow) {
    rowGroundRow = gy;
    rowGroundCount = 0;
  }
  for (let i = 0; i < rowGroundCount; i++) {
    if (rowGroundCache[i].biome === biome) return rowGroundCache[i];
  }
  let entry = rowGroundCache[rowGroundCount];
  if (!entry) {
    entry = { biome, haze: 0, path: 0, ground: 0, pathFar: 0, pathNear: 0, groundFar: 0, groundNear: 0 };
    rowGroundCache[rowGroundCount] = entry;
  }
  entry.biome = biome;
  entry.haze = hazeTarget(view, biome);
  // Without the air in it: that lies over the whole ground at once
  // (sky.ts's drawGroundFog), as one ramp with no step from row to row.
  entry.path = biome.path;
  entry.ground = biome.ground;
  entry.pathFar = entry.pathNear = entry.path;
  entry.groundFar = entry.groundNear = entry.ground;
  if (biome === view.biome && borderAt(view, gy)) {
    // At the canyon's own rim the land is its stone, not its depth.
    const landOf = (b: Biome) => (b.wallTheme === 'canyon' ? blend(b.path, b.ground, 0.45) : b.ground);
    const path = entry.path;
    const ground = landOf(biome);
    const mixed = (at: number): [number, number] => {
      const border = borderAt(view, at);
      if (!border) return [path, ground];
      const other = border.biome;
      return [blend(path, other.path, border.share), blend(ground, landOf(other), border.share)];
    };
    [entry.path, entry.ground] = mixed(gy);
    [entry.pathFar, entry.groundFar] = mixed(gy - 0.5);
    [entry.pathNear, entry.groundNear] = mixed(gy + 0.5);
  }
  rowGroundCount++;
  return entry;
}

// The flat fill color of an impassable tile: its row's off-path ground, tinted
// toward a mapgen domain's color where the tile belongs to one.
export function offPathColor(view: TerrainView, biome: Biome, regionTint: number | null, gy: number, share = 1, edge: -1 | 0 | 1 = 0): number {
  const row = rowGround(view, biome, gy);
  const base = edge < 0 ? row.groundFar : edge > 0 ? row.groundNear : row.ground;
  if (regionTint === null) return base;
  if (isSeaTint(regionTint)) return blend(base, SEA_TINT, seaShare(view.plan, gy + edge / 2));
  // A bulk phase ends with its world.
  const own = isDomainTint(regionTint) ? 1 - (borderAt(view, gy + edge / 2)?.share ?? 0) : 1;
  return blend(base, regionTint, own * share * 0.6);
}

// The camera has moved: the colours that hold the air's belong to the last frame.
export function forgetRowColors() {
  rowGroundRow = NaN;
}
