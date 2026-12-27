// World 5 (superconductivity, Nambu, Majorana): an open ice sheet with one or
// two vortex pits punched clean through it. The sheet is wide and a pit keeps
// clear of its shores, wherever in the ice it lies, so the route parts and
// rejoins around each one, often with a narrow side and a wide one: the player
// winds around a vortex because the geometry leaves no way through it, not
// because a spiral was drawn for them to follow.
//
// That is the physics the world is named for. A supercurrent flows everywhere
// in the condensate and has to circulate around a trapped flux line, and the
// field is expelled from everywhere except the core -- so the sheet is blank
// and open, and the only place anything shows is the pit, which
// scenes/overworld/terrain/materials/ice.ts draws its rim and its cold glow of
// trapped flux on.
//
// The pit centres come back as `featureCores`, which is what puts that glow
// exactly where the physics puts it rather than wherever a renderer guessed a
// hole might be. How many vortices the sheet carries is a count, the same one or
// two at every world size, each of them scaled up with the world.

import {
  GeneratedMap,
  GridPoint,
  MIN_SEGMENT_WIDTH,
  WorldScale,
  discIsland,
  groundBands,
  landmarkOnRow,
  makeColorGrid,
  makeGrid,
  paintBands,
  placeIsland,
  roomFor,
} from './shared';

const SHEET_WIDTH = 18;
// Every vortex carries the same one flux quantum and its size is the material's
// own penetration depth, so the pits are round and as large as each other; the
// shore of the sheet is what is irregular here, and where they lie.
const VORTEX_RADIUS = 4;
// The smallest a vortex may be shrunk to when the ice leaves no room for a
// full-sized one. A pit still has to be something the route parts around
// rather than a hole to step over.
const VORTEX_RADIUS_MIN = 2;

export function generateWorld5Map(gridW: number, gridH: number, start: GridPoint, scale: WorldScale): GeneratedMap {
  const goalY = 1;
  const bands = groundBands(gridW, start, goalY, { width: () => SHEET_WIDTH * scale.factor, scale });
  const walkable = makeGrid(gridW, gridH);
  paintBands(walkable, bands);
  const midY = Math.round(start.y - (start.y - goalY) * (0.46 + 0.08 * Math.random()));

  return {
    walkable,
    start,
    goal: { x: landmarkOnRow(walkable, gridW, goalY)!, y: goalY },
    mid: { x: landmarkOnRow(walkable, gridW, midY)!, y: midY },
    regionColor: makeColorGrid(gridW, gridH),
    biomeOverride: makeColorGrid(gridW, gridH),
    featureCores: [],
    punch: punchVortices,
  };
}

// One vortex on a side of the guardian, or one on either side. This world is
// named for them, so a stretch of ice with no room for a full-sized pit gets a
// smaller one, and a sheet with no room for any is rolled again. The radius
// each pit was actually punched at travels with its core: the vortex is drawn
// across the whole pit (materials/ice.ts).
function punchVortices(map: GeneratedMap, scale: WorldScale): boolean {
  const { walkable, start, goal, mid } = map;
  const halves = [
    [goal.y, mid.y],
    [mid.y, start.y],
  ];
  if (Math.random() < 0.5) halves.splice(Math.random() < 0.5 ? 0 : 1, 1);
  const room = roomFor(walkable, scale.tiles(1, MIN_SEGMENT_WIDTH));
  for (const [top, bottom] of halves) {
    for (let radius = scale.tiles(VORTEX_RADIUS, 1); radius >= scale.tiles(VORTEX_RADIUS_MIN, 1); radius--) {
      const at = placeIsland(room, discIsland(0, 0, radius), (_, y) => y > top && y < bottom);
      if (!at) continue;
      map.featureCores.push({ ...at, radius });
      break;
    }
  }
  return map.featureCores.length > 0;
}
