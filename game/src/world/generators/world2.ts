// World 2 (Bloch's theorem, tight-binding, periodicity): open sand with the
// lattice standing in it. The walkable ground is a broad lane through a grove of
// date palms, and the palms in it are impassable tiles on a strictly periodic
// lattice, so the player walks *through* a periodic array of scatterers rather
// than along a path drawn beside one. That is what tight-binding motion is, and
// it is why this world's ground can be open without giving up its physics: the
// periodicity is carried by what stands in the ground, not by its outline.
//
// The lattice carries a two-atom basis across the lane: each cell holds a pair
// of palms with a narrow aisle between them and a wide one through to the next
// pair -- the short and long bonds of a dimerized chain, walkable instead of
// drawn. Along the lane it is a simple period, so the basis reads on the one
// axis the player can see across.
//
// The ground beyond the lane is grove as well, in the same rows
// (scenes/overworld/terrain/materials/palms.ts), so the lane is an opening in a
// lattice that goes on in both directions. Its edges are the sand's own and
// wander by a tile or two; the lattice never does.
//
// What varies per visit is that edge and the lattice phase -- where in the
// crystal the player entered. A perfect crystal is the same everywhere, and
// translating it by a lattice vector is the exact symmetry this world is named
// for.

import {
  GeneratedMap,
  GridPoint,
  MIN_SEGMENT_WIDTH,
  WorldScale,
  clamp,
  inGlade,
  makeColorGrid,
  makeGrid,
  meander,
  punchIslands,
} from './shared';

// The lane is a length of the map, so it scales with the world.
const LANE_WIDTH = 15;
// How far either edge of it wanders, in tiles, and over how many rows.
const EDGE_WANDER = 1.7;
const EDGE_ROWS = 11;
// How much of the grove is kept standing beyond the lane on either side. The
// surround is where this world's identity lives (WORLDS.md), and a lane run
// out to the grid edge would leave the palms only in the distance, where the
// projection has already shrunk them to nothing.
const SURROUND_MIN = 3;

// The unit cell, and the one geometry here the world-size setting leaves alone
// (with World 6's magnon wavelength). A lattice constant is a length of the
// material, not of the map: a bigger crystal is more unit cells, not stretched
// ones. So the lane gets wider with the world while the lattice keeps its own
// period, and a Macro world simply holds more palms across the same aisles.
const CELL_WIDTH = 8; // one unit cell across the lane
const BASIS_OFFSET = 3; // the cell's second atom -- aisles of 2 and 4 tiles
const ROW_PERIOD = 3; // lattice rows along the lane's length

// The tiles around the entrance stay clear so the player never arrives inside
// the lattice.
const LANDMARK_CLEARANCE = 3;

export function generateWorld2Map(gridW: number, gridH: number, start: GridPoint, scale: WorldScale): GeneratedMap {
  const goalY = 1;
  const walkable = makeGrid(gridW, gridH);

  const laneWidth = clamp(scale.tiles(LANE_WIDTH), MIN_SEGMENT_WIDTH, gridW - 2 * SURROUND_MIN);
  const left = clamp(start.x - Math.floor(laneWidth / 2), SURROUND_MIN, gridW - SURROUND_MIN - laneWidth);
  const right = left + laneWidth - 1;
  const [west, east] = [meander(start.y - goalY + 1, scale.tiles(EDGE_ROWS)), meander(start.y - goalY + 1, scale.tiles(EDGE_ROWS))];
  const wander = Math.min(EDGE_WANDER * scale.factor, SURROUND_MIN - 1);
  for (let y = goalY; y <= start.y; y++) {
    const from = left + Math.round(wander * west(y - goalY));
    const to = right + Math.round(wander * east(y - goalY));
    for (let x = from; x <= to; x++) walkable[y][x] = true;
  }

  // The lattice phase -- which part of the crystal this visit walks into: any
  // that puts a whole pair of the basis inside the lane, since a narrow lane
  // could otherwise show one sublattice alone.
  const phaseX = (MIN_SEGMENT_WIDTH + Math.floor(Math.random() * Math.min(CELL_WIDTH, laneWidth - BASIS_OFFSET - 2 * MIN_SEGMENT_WIDTH))) % CELL_WIDTH;
  const phaseY = Math.floor(Math.random() * ROW_PERIOD);

  const middle = Math.round((left + right) / 2);
  const goal = { x: middle, y: goalY };
  const mid = { x: middle, y: midRow(start.y, goalY, phaseY) };

  // The lattice stands in the finished ground, so the palms keep clear of the
  // shores of the two passes and of the guardian's clearing as they do of each
  // other.
  const punch = (map: GeneratedMap): boolean => {
    const bases: GridPoint[][] = [];
    for (let y = goalY + phaseY; y <= start.y; y += ROW_PERIOD) {
      // Every palm is one tile, so a candidate is a one-tile island; the
      // shared pass is what keeps the aisles between them walkable and drops
      // the ones the lane had no room for.
      for (let cell = left - 2 * CELL_WIDTH; cell <= right + CELL_WIDTH; cell += CELL_WIDTH) {
        for (const offset of [0, BASIS_OFFSET]) {
          const x = cell + ((phaseX + offset) % CELL_WIDTH);
          if (x < 0 || x >= gridW) continue;
          if (Math.abs(x - start.x) <= LANDMARK_CLEARANCE && Math.abs(y - start.y) <= LANDMARK_CLEARANCE) continue;
          if (inGlade(mid, scale, x, y, 1)) continue;
          bases.push([{ x, y }]);
        }
      }
    }
    // A base is one tile, so its feature has no reach beyond it.
    map.featureCores = punchIslands(map.walkable, gridW, gridH, bases).map((core) => ({ ...core, radius: 0 }));
    // Both atoms of the cell have to stand somewhere, which the smallest lane can
    // fail to have room for.
    return new Set(map.featureCores.map((core) => core.x % CELL_WIDTH)).size === 2;
  };

  return { walkable, start, goal, mid, regionColor: makeColorGrid(gridW, gridH), biomeOverride: makeColorGrid(gridW, gridH), featureCores: [], punch };
}

// The lattice row nearest to halfway along the lane. The guardian's clearing takes
// the place of that one row of palms, and the rows before and after it stand
// a whole period away.
function midRow(startY: number, goalY: number, phaseY: number): number {
  const halfway = (startY + goalY) / 2;
  return goalY + phaseY + ROW_PERIOD * Math.round((halfway - goalY - phaseY) / ROW_PERIOD);
}
