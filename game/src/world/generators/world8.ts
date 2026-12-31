// World 8 (quantum magnetism, spinons, Kondo): a green shelf among lakes, with round
// lakes of every size punched into it. The shelf is the ground that holds and the water is
// what takes you, so the world is walked as a place with hazards in it rather than as
// a bank threaded between them. Its own shore is bitten into round coves by the lakes that
// lie beside it.
//
// **The escalation is the shelf itself.** It enters wide and open and closes
// steadily to a narrow one by the goal: the water is winning, and further in
// is further screened. That is the world's spine written into the ground the
// player stands on rather than into anything they have to be told, and the
// shelf carries it rather than lake density because a lake needs clear ground
// on every side of it -- past a certain crowding lakes start refusing each
// other, and a deep end that cannot fit its own water would read as *safer*
// than the entrance. Its two shores wind on their own all the way, so the
// narrowing is a trend and not a wedge.
//
// **The lakes carry the screening and the splitting.** Each lake's centre
// comes back as a feature core, and scenes/overworld/terrain/materials/bog.ts
// burns a local moment there, closing its halo the further in it stands -- so
// the moments are in the water by construction, which is where the medium that
// screens them is. A lake is the screening cloud of its moment. It is round, since the
// screening is the same on every side, and no two are of one size, since how far a cloud
// reaches is set by how strongly its own moment is coupled: the lower the Kondo temperature,
// the larger the cloud. One great lake lies in each half and is placed first: those
// are the ones the shelf visibly parts around and rejoins past, which is one
// excitation briefly reading as two. The bank divides because something in the
// water is being put out, and here that is one fact about the ground rather
// than two features laid over each other.

import { Roads, keepsRoads } from './roads';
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
const SHELF_WIDTH_ENTRANCE = 37;
const SHELF_WIDTH_DEEP = 25;
// The most the last quarter of the finished shelf may measure of the first. The
// two shores wind, so a shelf whose bends happen to undo the narrowing is
// rolled again.
const DEEP_AT_MOST = 0.88;
// The coves in either shore: the radius of the lake that bites one, and how far its middle
// lies out in the water.
const COVE_RADIUS_MIN = 2.6;
const COVE_RADIUS_MAX = 5.6;
const COVE_OUT = 0.62;
// The lakes of the shelf, from the greatest to the smallest: the range of the radius, and how
// many are offered to each half.
const LAKES = [
  { from: 4.4, to: 6, each: 1 },
  { from: 2.8, to: 4, each: 2 },
  { from: 1.5, to: 2.4, each: 4 },
];
// How much longer than wide a lake may be.
const STRETCH_MAX = 1.25;
// Milder bends than other shores have, since the narrowing is what has to show.
const SHORE = { bends: 0.5, bights: 0.4 };
const ROADS: Roads = { least: { rows: 3, cols: 2.5 }, islands: 1, straight: 0.7 };

export function generateWorld8Map(gridW: number, gridH: number, start: GridPoint, scale: WorldScale): GeneratedMap {
  const goalY = 1;
  const bands = groundBands(gridW, start, goalY, {
    width: (depth) => (SHELF_WIDTH_ENTRANCE + depth * (SHELF_WIDTH_DEEP - SHELF_WIDTH_ENTRANCE)) * scale.factor,
    scale,
    sway: 2,
    left: SHORE,
    right: SHORE,
  });
  const walkable = makeGrid(gridW, gridH);
  paintBands(walkable, bands);
  for (const side of [-1, 1]) {
    for (let i = Math.round(6 * scale.factor * Math.random()); i < bands.length; ) {
      const radius = (COVE_RADIUS_MIN + (COVE_RADIUS_MAX - COVE_RADIUS_MIN) * Math.random()) * scale.factor;
      const { y, left, right } = bands[i];
      const at = { x: (side < 0 ? left : right) + side * COVE_OUT * radius, y };
      const reach = Math.floor(radius);
      for (let dy = -reach; dy <= reach; dy++) {
        const row = walkable[y + dy];
        row?.forEach((open, x) => open && Math.hypot(x - at.x, dy) <= radius && (row[x] = false));
      }
      i += Math.round(radius * (1.7 + 0.9 * Math.random()));
    }
  }
  const midY = Math.round(start.y - (start.y - goalY) * (0.46 + 0.08 * Math.random()));

  return {
    walkable,
    start,
    goal: { x: landmarkOnRow(walkable, gridW, goalY)!, y: goalY },
    mid: { x: landmarkOnRow(walkable, gridW, midY)!, y: midY },
    regionColor: makeColorGrid(gridW, gridH),
    biomeOverride: makeColorGrid(gridW, gridH),
    featureCores: [],
    punch: sinkLakes,
    finish: (map) => areUnlike(map.featureCores) && keepsRoads(map, scale, ROADS),
  };
}

// Whether there are great lakes and small ones, where there are more than three. On the smallest map each
// of them is only a few tiles wide.
const UNLIKE = 1.4;
function areUnlike(lakes: { radius: number }[]): boolean {
  const sizes = lakes.map(({ radius }) => radius);
  return lakes.length <= 3 || Math.max(...sizes) >= UNLIKE * Math.min(...sizes);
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

// The great lakes first, one in each half so that the shelf parts and closes again on both
// sides of the guardian, and then the others wherever there is room. A core's radius is that of
// the largest disc the lake holds around its centre.
function sinkLakes(map: GeneratedMap, scale: WorldScale): boolean {
  const { start, goal, mid } = map;
  if (!narrows(map, scale)) return false;
  const room = roomFor(map, scale, scale.tiles(1, MIN_SEGMENT_WIDTH));
  const halves = [
    [mid.y, start.y],
    [goal.y, mid.y],
  ];
  for (const [k, { from, to, each }] of LAKES.entries()) {
    for (const [top, bottom] of halves) {
      for (let i = 0; i < each; i++) {
        const wanted = (from + (to - from) * Math.random()) * scale.factor;
        // One that finds no room is a smaller one, and only a great one has to be there.
        const sunk = [1, 0.85, 0.7, 0.55].some((part) => {
          const { tiles, core } = blobIsland(Math.max(1.2, wanted * part), 1 + (STRETCH_MAX - 1) * Math.random(), Math.PI * Math.random());
          const at = placeIsland(room, tiles, (_, y) => y > top && y < bottom);
          if (at) map.featureCores.push({ ...at, radius: core });
          return at !== null;
        });
        if (!sunk && k === 0) return false;
      }
    }
  }
  return true;
}
