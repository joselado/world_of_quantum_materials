// Plain wide wandering corridor, no per-world physics motif of its own --
// the shape every world used before per-world generators existed. One
// caller: mapgen.ts's fallback, for when a world's own generator can't produce
// a valid (reachable, chokepointed) map within its attempt budget. `wind` is
// how much of its sway and of its bights the corridor takes, from 1 down to 0,
// where it runs straight.

import { GeneratedMap, GridPoint, WorldScale, groundBands, landmarkOnRow, makeColorGrid, makeGrid, paintBands, worldScale } from './shared';

const CORRIDOR_WIDTH = 7;

export function generateFallbackMap(gridW: number, gridH: number, start: GridPoint, scale: WorldScale = worldScale(1), wind = 1): GeneratedMap {
  const goalY = 1;
  const shore = { bends: wind, bights: wind };
  const bands = groundBands(gridW, start, goalY, { width: () => scale.tiles(CORRIDOR_WIDTH), sway: 5 * wind, scale, left: shore, right: shore });

  const walkable = makeGrid(gridW, gridH);
  paintBands(walkable, bands);
  const midY = Math.round((start.y + goalY) / 2);

  return {
    walkable,
    start,
    goal: { x: landmarkOnRow(walkable, gridW, goalY)!, y: goalY },
    mid: { x: landmarkOnRow(walkable, gridW, midY)!, y: midY },
    regionColor: makeColorGrid(gridW, gridH),
    biomeOverride: makeColorGrid(gridW, gridH),
    featureCores: [],
  };
}
