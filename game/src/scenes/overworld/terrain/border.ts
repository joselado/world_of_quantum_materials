import { BIOMES } from '../../../art/biomes';
import type { Biome } from '../../../art/biomes';
import { isSeaTint } from '../../../world/generators/world6';
import { gridH } from '../projection';
import { offPathKindOf } from './plan';
import type { OffPathKind, TerrainPlan, TerrainTile, TerrainView } from './types';

// The border country between two worlds. The land does not change on a line:
// over the last rows before a pass the next world's ground, and what stands on
// it, come in little by little, half and half at the pass itself, and the first
// rows of the next world start from that same half. So the ground one leaves
// and the ground one arrives on are one ground.
const BORDER_ROWS = 7;

export interface Border {
  biome: Biome;
  // How much of the land is the neighbour's, 0 to 1.
  share: number;
}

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
  const north = view.plan.farEdgeRow;
  const next = BIOMES[view.world + 1];
  const past = (north - gy) / BORDER_ROWS;
  if (next && !view.overlook && past >= -1) return { biome: next, share: Math.min(1, 0.5 + 0.5 * past) };
  const before = BIOMES[view.world - 1];
  const south = (gy - (gridH() - 2)) / BORDER_ROWS;
  if (before && south >= -1) return { biome: before, share: Math.min(1, 0.5 + 0.5 * south) };
  return null;
}

function hash(gx: number, gy: number): number {
  const s = Math.sin(gx * 269.5 + gy * 183.3) * 43758.5453;
  return s - Math.floor(s);
}

// What an impassable tile of the border country is made of.
export function borderKind(view: TerrainView, tile: TerrainTile, own: OffPathKind, gx: number, gy: number): OffPathKind {
  // The sea is one sheet of water and is not broken up.
  if (tile.biome !== view.biome || tile.feature || isSeaTint(tile.regionTint)) return own;
  const border = borderAt(view, gy);
  return border && hash(gx, gy) < border.share ? offPathKindOf(border.biome) : own;
}
