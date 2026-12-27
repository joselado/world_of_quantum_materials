// World 8 (quantum magnetism, spinons, Kondo): a green shelf with lakes
// punched into it. The shelf is the ground that holds and the water is what
// takes you, so the world is walked as a place with hazards in it rather than as
// a bank threaded between them.
//
// **The escalation is the shelf itself.** It enters wide and open and closes
// steadily to a narrow bank by the goal: the water is winning, and further in
// is further screened. That is the world's spine written into the ground the
// player stands on rather than into anything they have to be told, and the
// shelf carries it rather than pool density because a pool needs clear ground
// on every side of it -- past a certain crowding pools start refusing each
// other, and a deep end that cannot fit its own water would read as *safer*
// than the entrance. Its two shores wind on their own all the way, so the
// narrowing is a trend and not a wedge.
//
// **The pools carry the screening and the splitting.** Each pool's centre
// comes back as a feature core, and scenes/overworld/terrain/materials/bog.ts
// burns a local moment there, closing its halo the further in it stands -- so
// the moments are in the water by construction, which is where the medium that
// screens them is. The wide pools are placed first, and a shelf without one is
// rolled again: those are the ones the shelf visibly parts around and rejoins past, which is one
// excitation briefly reading as two. The bank divides because something in the
// water is being put out, and here that is one fact about the ground rather
// than two features laid over each other.

import {
  GeneratedMap,
  GridPoint,
  MIN_SEGMENT_WIDTH,
  WorldScale,
  blobIsland,
  groundBands,
  landmarkOnRow,
  makeColorGrid,
  makeGrid,
  paintBands,
  passZoneRows,
  placeIsland,
  roomFor,
} from './shared';

// The shelf at the entrance and at the goal. Both are lengths of the map and
// scale with the world; what does not change with size is that the second is
// much less than the first.
const SHELF_WIDTH_ENTRANCE = 21;
const SHELF_WIDTH_DEEP = 13.5;
// The most the last quarter of the finished shelf may measure of the first. The
// two shores wind, so a shelf whose bends happen to undo the narrowing is
// rolled again.
const DEEP_AT_MOST = 0.85;
// The pools the shelf parts around -- a count, so the same two or three stand
// in a Nano world as in a Macro one, each scaled up with the world.
const WIDE_POOL_COUNT_MIN = 2;
const WIDE_POOL_COUNT_MAX = 3;
const WIDE_POOL_RADIUS_MIN = 2.6;
const WIDE_POOL_RADIUS_MAX = 4;
// The rest of the water: small ponds, taken wherever there is room.
const POND_COUNT_MIN = 1;
const POND_COUNT_MAX = 4;
const POND_RADIUS_MIN = 1.2;
const POND_RADIUS_MAX = 2.2;
const STRETCH_MAX = 1.9;
// Milder bends than other shores have, since the narrowing is what has to show.
const SHORE = { bends: 0.75, bights: 1 };

export function generateWorld8Map(gridW: number, gridH: number, start: GridPoint, scale: WorldScale): GeneratedMap {
  const goalY = 1;
  const bands = groundBands(gridW, start, goalY, {
    width: (depth) => (SHELF_WIDTH_ENTRANCE + depth * (SHELF_WIDTH_DEEP - SHELF_WIDTH_ENTRANCE)) * scale.factor,
    scale,
    left: SHORE,
    right: SHORE,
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
    punch: sinkPools,
  };
}

// Whether the shelf closes from one end of the world to the other, measured from
// shore to shore over its first and its last quarter, clear of the two passes.
function narrows({ walkable, start, goal, mid }: GeneratedMap, scale: WorldScale): boolean {
  const passRows = passZoneRows(start, goal, mid, scale, walkable.length);
  const quarter = (start.y - goal.y) / 4;
  const width = (from: number, to: number) => {
    const spans: number[] = [];
    for (let y = Math.ceil(from); y <= to; y++) if (!passRows.has(y)) spans.push(walkable[y].lastIndexOf(true) - walkable[y].indexOf(true) + 1);
    return spans.reduce((sum, span) => sum + span, 0) / spans.length;
  };
  return width(goal.y, goal.y + quarter) <= DEEP_AT_MOST * width(start.y - quarter, start.y);
}

// The wide pools first, one to a stretch of the shelf so that it parts and
// closes again more than once, and then the ponds. A core's radius is that of
// the largest disc the pool holds around its centre.
function sinkPools(map: GeneratedMap, scale: WorldScale): boolean {
  const { walkable, start, goal } = map;
  if (!narrows(map, scale)) return false;
  const room = roomFor(walkable, scale.tiles(1, MIN_SEGMENT_WIDTH));
  const sink = (radius: number, from: number, to: number): boolean => {
    const { tiles, core } = blobIsland(radius, 1 + (STRETCH_MAX - 1) * Math.random(), Math.PI * Math.random());
    const at = placeIsland(room, tiles, (_, y) => y >= from && y <= to);
    if (at) map.featureCores.push({ ...at, radius: core });
    return at !== null;
  };
  const between = (min: number, max: number) => min + (max - min) * Math.random();

  const wide = Math.round(between(WIDE_POOL_COUNT_MIN - 0.5, WIDE_POOL_COUNT_MAX + 0.5));
  const stretch = (start.y - goal.y) / wide;
  for (let i = 0; i < wide; i++) {
    const wanted = between(WIDE_POOL_RADIUS_MIN, WIDE_POOL_RADIUS_MAX);
    for (const part of [1, 0.85, 0.7, 0.55]) {
      if (sink(wanted * part * scale.factor, goal.y + i * stretch, goal.y + (i + 1) * stretch)) break;
    }
  }
  if (!map.featureCores.length) return false;
  const ponds = Math.round(between(POND_COUNT_MIN - 0.5, POND_COUNT_MAX + 0.5));
  for (let i = 0; i < ponds; i++) sink(Math.max(1, between(POND_RADIUS_MIN, POND_RADIUS_MAX) * scale.factor), goal.y, start.y);
  return true;
}
