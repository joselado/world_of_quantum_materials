import { BIOMES } from '../../../art/biomes';
import type { Biome } from '../../../art/biomes';
import { SEA_TINT, isSeaTint } from '../../../world/generators/world6';
import { gridH } from '../projection';
import { offPathKindOf } from './plan';
import type { OffPathKind, TerrainPlan, TerrainTile, TerrainView } from './types';

// The border country between two worlds. The land does not change on a line:
// over the last rows before a pass the next world's ground, and what stands on
// it, come in little by little, half and half at the pass itself, and the first
// rows of the next world start from that same half. So the ground one leaves
// and the ground one arrives on are one ground.
//
// What is one thing for a whole world comes over the pass as well: its hills
// (relief.ts), its liquid (materials/pools.ts), the sea of the Restless Coast, the
// open depth of the Entangled Canyon, and the network of the Devouring Mirror.
export const BORDER_ROWS = 7;

export interface Border {
  biome: Biome;
  // How much of the land is the neighbour's, 0 to 1.
  share: number;
}

const clamp = (t: number) => Math.min(1, Math.max(0, t));

// How much of the land is the next world's at a row, and how much is that of the
// world before.
export const nextShare = (farEdgeRow: number, gy: number) => clamp(0.5 + (0.5 * (farEdgeRow - gy)) / BORDER_ROWS);
export const beforeShare = (rows: number, gy: number) => clamp(0.5 + (0.5 * (gy - rows + 2)) / BORDER_ROWS);

// Every tile of a row asks, and the answer holds for as long as the plan does.
let bordersOf: TerrainPlan | null = null;
const borders = new Map<number, Border | null>();

export function borderAt(view: TerrainView, gy: number): Border | null {
  if (bordersOf !== view.plan) {
    bordersOf = view.plan;
    borders.clear();
  }
  let border = borders.get(gy);
  if (border === undefined) borders.set(gy, (border = findBorder(view, gy)));
  return border;
}

function findBorder(view: TerrainView, gy: number): Border | null {
  const next = nextOf(view);
  const past = nextShare(view.plan.farEdgeRow, gy);
  if (next && past > 0) return { biome: next, share: past };
  const before = BIOMES[view.world - 1];
  const back = beforeShare(gridH(), gy);
  return before && back > 0 ? { biome: before, share: back } : null;
}

// The world the road runs on into, none where it ends at a cliff.
export const nextOf = (view: TerrainView): Biome | null => (view.overlook ? null : (BIOMES[view.world + 1] ?? null));

function hash(gx: number, gy: number): number {
  const s = Math.sin(gx * 269.5 + gy * 183.3) * 43758.5453;
  return s - Math.floor(s);
}

// What an impassable tile of the border country is made of.
export function borderKind(view: TerrainView, tile: TerrainTile, own: OffPathKind, gx: number, gy: number): OffPathKind {
  // The sea is one sheet of water and is not broken up.
  if (isSeaTint(tile.regionTint)) return hash(gx, gy) < seaShare(view.plan, gy) ? 'coast' : own;
  if (tile.biome !== view.biome || tile.feature) return own;
  const border = borderAt(view, gy);
  return border && hash(gx, gy) < border.share ? offPathKindOf(border.biome) : own;
}

// The tiles of a row. Past the far edge they are those of the far edge row again,
// up to where the sea ends.
export function rowAt(plan: TerrainPlan, gy: number): TerrainTile[] {
  if (plan.seaEnd && gy < plan.seaEnd.row) return plan.seaEnd.tiles;
  return plan.tiles[Math.min(plan.tiles.length - 1, Math.max(plan.farEdgeRow, gy))];
}

// The sea of the Restless Coast is there before one has come to it. Over the last
// rows of the world before, the water on its side of the road turns into it, all
// of it by the pass, and it is the sea of the whole coast from the first row on.
// In the coast's own world it ends a little past its pass, where the land of the
// canyon begins.
export const SEA_ROWS = 10;
export const SEA_END_ROWS = 4;

// How much of what lies at a row of the sea is sea.
export function seaShare(plan: TerrainPlan, gy: number): number {
  if (plan.seaFrom === null) return 1;
  const t = clamp((plan.seaFrom - gy) / SEA_ROWS);
  return t * t * (3 - 2 * t);
}

// Gives the ground on the sea's side of the road its tint, from the right-hand
// edge in as far as the road.
export function layComingSea(tiles: TerrainTile[][], farEdgeRow: number, rows: number) {
  const last = Math.min(rows, farEdgeRow + SEA_ROWS);
  const cols = tiles[0].length;
  const stack: number[] = [];
  const reach = (x: number, y: number) => {
    if (x < 0 || x >= cols || y < farEdgeRow || y >= last) return;
    const tile = tiles[y][x];
    if (tile.kind === 'path' || tile.feature || tile.regionTint === SEA_TINT) return;
    tile.regionTint = tile.marginTint = SEA_TINT;
    stack.push(x, y);
  };
  for (let y = farEdgeRow; y < last; y++) reach(cols - 1, y);
  while (stack.length) {
    const y = stack.pop()!;
    const x = stack.pop()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) reach(x + dx, y + dy);
  }
}

// The far edge row with land where it has sea.
export const withoutSea = (row: TerrainTile[]): TerrainTile[] =>
  row.map((tile) => ({ ...tile, regionTint: isSeaTint(tile.regionTint) ? null : tile.regionTint, marginTint: isSeaTint(tile.marginTint) ? null : tile.marginTint }));

// The rows in which there is no land beside the road but the open canyon, from
// the farthest to the nearest: in its own world all but the two ends, and past
// the pass of the world before it from a few rows on.
const CANYON_RIM_ROWS = 6;
export const CANYON_END_ROWS = 3;
export function openRows(view: TerrainView): [number, number] | null {
  const { farEdgeRow } = view.plan;
  if (view.biome.wallTheme === 'canyon') return [farEdgeRow - CANYON_END_ROWS + 1, gridH() - CANYON_RIM_ROWS - 1];
  return nextOf(view)?.wallTheme === 'canyon' ? [-Infinity, farEdgeRow - CANYON_RIM_ROWS] : null;
}
export function isOpen(view: TerrainView, gy: number): boolean {
  const open = openRows(view);
  return open !== null && gy >= open[0] && gy <= open[1];
}
