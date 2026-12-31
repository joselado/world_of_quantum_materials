import { DEFAULT_WORLD_SIZE } from '../../data/settings';
import type { WorldSizeId } from '../../data/settings';

// The map that one walks on is a small model of the land, and a fight shows the spot where
// one stands at its real size. This table is by how much the near land grows there, by the
// size of the world, and nothing else has to be changed with it. The smaller the world, the
// more of the land each of its tiles stands for. At 1 the land is as large as on the road.
export const ARENA_ZOOM: Record<WorldSizeId, number> = { nano: 2.6, meso: 2, macro: 1.5 };

export const arenaZoom = (registry: Phaser.Data.DataManager): number => ARENA_ZOOM[(registry.get('worldSize') as WorldSizeId) ?? DEFAULT_WORLD_SIZE];
