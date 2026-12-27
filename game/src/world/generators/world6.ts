// World 6 (classical magnetism, magnons): a coast walked north, with the two
// halves of the topic standing either side of the beach. To the right, the
// sea: the ordered medium, with spin waves running down it as swells whose
// crests and troughs carry the two signs of the transverse spin, light and dark blue
// (scenes/overworld/terrain/materials/coast.ts). To the left, the rock: an
// antiferromagnet drawn as a checkerboard of two greys, one per sublattice,
// broken every so often by a domain wall where the checkerboard slips by one
// square.
//
// The beach is the only footing. The sea and the rock each have a shore of
// their own: the water comes in and goes out in wide coves, and the foot of the
// rock is broken into short points and gullies. Tide pools of the same sea lie
// in the beach near the water, drawn out along it as the ebb leaves them, no two
// alike and none evenly spaced from the next, with the two-tile clearance every
// feature keeps.
//
// Which side is which is written into `regionColor`: every tile seaward of
// the beach carries SEA_TINT, every tile landward of it carries none, and
// materials/coast.ts reads that back to decide what to draw on the tile. The
// rule is settled against the *finished* grid (finishWorld6Map, this shape's
// `finish`, run by mapgen.ts after the shared headlands and passes), so
// whatever those passes block on the sea side of the beach -- the pass's own
// flank, the cove at the guardian's row -- is water rather than rock: right of the
// walkable ground there is only the sea. The lateral margins repeat each row's
// outermost tile, so the sea runs to the right-hand horizon and the rock to
// the left-hand one.

import {
  GeneratedMap,
  GridPoint,
  MIN_SEGMENT_WIDTH,
  WorldScale,
  blobIsland,
  clamp,
  flatGround,
  groundBands,
  landmarkOnRow,
  makeColorGrid,
  makeGrid,
  paintBands,
  placeIsland,
  roomFor,
} from './shared';

// The tint every sea tile carries. Blended into the tile's own fill by the
// paint pass, so open water reads as water even past the range the accent
// pass draws waves at, and read back unblended by materials/coast.ts to tell
// the sea from the rock.
export const SEA_TINT = 0x0e3263;

export function isSeaTint(tint: number | null): boolean {
  return tint === SEA_TINT;
}

const BEACH_WIDTH = 16.5;
// Tide pools: how many the beach is offered, how large they are and how far
// they are drawn out along the water.
const POOL_COUNT_MIN = 3;
const POOL_COUNT_MAX = 6;
const POOL_RADIUS_MIN = 1;
const POOL_RADIUS_MAX = 1.9;
const POOL_STRETCH_MAX = 2.4;
// The furthest up from the shoreline a pool is centred.
const POOL_INSET = 6;

export function generateWorld6Map(gridW: number, gridH: number, start: GridPoint, scale: WorldScale): GeneratedMap {
  const goalY = 1;
  const bands = groundBands(gridW, start, goalY, {
    width: () => BEACH_WIDTH * scale.factor,
    scale,
    left: { bends: 0.7, bights: 1.3 },
    right: { bends: 1.3, bights: 0.8 },
  });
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
    punch: leaveTidePools,
    finish: finishWorld6Map,
  };
}

// A pool is the sea lying in the beach: its tiles carry the sea's tint, so the
// same waves run through it. A beach that has room for none is rolled again.
function leaveTidePools(map: GeneratedMap, scale: WorldScale): boolean {
  const { walkable, regionColor } = map;
  const waterline = walkable.map((row) => row.lastIndexOf(true));
  const room = roomFor(map, scale, scale.tiles(1, MIN_SEGMENT_WIDTH));
  let pools = 0;
  const count = POOL_COUNT_MIN + Math.floor(Math.random() * (POOL_COUNT_MAX - POOL_COUNT_MIN + 1));
  for (let i = 0; i < count; i++) {
    const radius = Math.max(1, (POOL_RADIUS_MIN + (POOL_RADIUS_MAX - POOL_RADIUS_MIN) * Math.random()) * scale.factor);
    // Lengthwise along the water, give or take a slant.
    const { tiles } = blobIsland(radius, 1 + (POOL_STRETCH_MAX - 1) * Math.random(), Math.PI / 2 + 0.7 * (Math.random() - 0.5));
    const nearWater = (x: number, y: number) => waterline[y] - x <= POOL_INSET * scale.factor;
    const at = placeIsland(room, tiles, nearWater);
    if (!at) continue;
    pools++;
    for (const t of tiles) regionColor[at.y + t.y][at.x + t.x] = SEA_TINT;
  }
  return pools > 0;
}

// Settles the sea against the finished grid. The ground from the start to the
// goal parts the impassable tiles beside it in two, so the sea is all of them
// that can be reached from the right-hand edge without crossing it, coves and
// all, and the rest is rock; the pools inside the beach keep the tint they were
// punched with. The rows beyond the goal and behind the start, where the two
// would meet around the end of the ground, take the nearest row's edges, so the
// coast runs unbroken to the grid's ends.
function finishWorld6Map({ walkable, regionColor, start, goal }: GeneratedMap): boolean {
  const gridH = walkable.length;
  const gridW = walkable[0].length;
  const { tiles, w, at } = flatGround(walkable, gridW, gridH);
  const [first, last] = [at(0, goal.y), at(gridW, start.y)];
  const sea = new Uint8Array(tiles.length);
  const stack: number[] = [];
  const reach = (i: number) => {
    if (i < first || i >= last || tiles[i] !== 0 || sea[i]) return;
    sea[i] = 1;
    stack.push(i);
  };
  for (let y = goal.y; y <= start.y; y++) reach(at(gridW - 1, y));
  while (stack.length) {
    const i = stack.pop()!;
    for (let k = -1; k <= 1; k++) {
      reach(i - w + k);
      reach(i + k);
      reach(i + w + k);
    }
  }
  for (let y = 0; y < gridH; y++) {
    const shore = walkable[y].includes(true) ? walkable[y] : walkable[clamp(y, goal.y, start.y)];
    const edge = shore.lastIndexOf(true);
    for (let x = 0; x < gridW; x++) if (sea[at(x, y)] || x > edge) regionColor[y][x] = SEA_TINT;
  }
  return true;
}
