import type { GridPoint, WorldMap } from './mapgen';
import type { End } from './worldsEnd';

// The two shores of the country (art/qumatuomiMap.ts): the one at which one wakes up, south
// of World 1, and the one behind the map of the worlds, north of World 10.
//
// The land is where `land` is above zero. Its value is about the distance to the water in
// tiles, so the beach, the shallows and how the hills go down are all read off it. North and
// south of the rows `from` to `to` there is only the one or the other.
export interface Coast {
  from: number;
  to: number;
  // Whether the sea lies to the north, behind the land, or to the south.
  north: boolean;
  land: (x: number, y: number) => number;
}

// The place where one wakes up is a round one, in so many rows south of the ones that the
// generator makes: its middle in rows from the first tile of the road, how far it reaches,
// and how many rows south of its middle one wakes up.
export const SHORE_WORLD = 1;
export const SHORE_ROWS = 13;
const MIDDLE = 6;
const HALF = { x: 4, y: 3.6, square: 2.2 };
const WAKES = 2;
// The first tile of the road that the generator made, where the rows of this place end.
export const roadStart = (start: GridPoint): GridPoint => ({ x: start.x, y: start.y - MIDDLE - WAKES });
// The last rows of it, from where one wakes up.
export const SHORE_END = 2;
// Half of the width of the road into it.
const ROAD = 2;
// How far the land goes on around it, and around every other tile that is walked on.
const BEACH = 1.7;
// No part of it is farther from the water than this, so it is all of sand. A fight opens its own
// clearing there, and one sees the middle of it beside that.
const CAPE = 2.4;

const norm = (dx: number, dy: number, x: number, y: number, square: number) => (Math.abs(dx / x) ** square + Math.abs(dy / y) ** square) ** (1 / square);

// The map of World 1 with this place in front of it. All of the rest keeps its place.
export function withShore(map: WorldMap): WorldMap {
  const cols = map.walkable[0].length;
  const { x: sx, y: sy } = map.start;
  const middle = sy + MIDDLE;
  const rows = <T>(fill: T): T[][] => Array.from({ length: SHORE_ROWS }, () => Array<T>(cols).fill(fill));
  const open = (x: number, y: number) => (y < middle && Math.abs(x - sx) <= ROAD) || norm(x - sx, y - middle, HALF.x + 0.5, HALF.y + 0.5, HALF.square) <= 1;
  return {
    ...map,
    walkable: [...map.walkable, ...rows(false)].map((row, y) => (y <= sy ? row : row.map((was, x) => was || open(x, y)))),
    tokens: [...map.tokens, ...rows(0)],
    regionColor: [...map.regionColor, ...rows<number | null>(null)],
    biomeOverride: [...map.biomeOverride, ...rows<number | null>(null)],
    domains: map.domains && [...map.domains, ...rows(-1)],
    start: { x: sx, y: middle + WAKES },
  };
}

// A slow line along the coast, about one tile to each side.
const winds = (x: number, seed: number) => 0.62 * Math.sin(0.41 * x + seed) + 0.34 * Math.sin(0.93 * x + 2.1 * seed) + 0.2 * Math.sin(2.1 * x + 0.7 * seed);
const join = (a: number, b: number, soft: number) => {
  const h = Math.max(0, soft - Math.abs(a - b)) / soft;
  return Math.max(a, b) + (h * h * soft) / 4;
};

// The coast made last at each end. The land built of a coast is kept from one visit of a world
// to the next for as long as the coast is the same object (OverworldScene's checkTerrainPlan).
const made: Record<'south' | 'north', { at: string; coast: Coast } | null> = { south: null, north: null };
function coastAt(end: 'south' | 'north', numbers: number[], make: () => Coast): Coast {
  const at = numbers.join();
  const last = made[end];
  return last?.at === at ? last.coast : (made[end] = { at, coast: make() }).coast;
}
export const southCoast = (start: GridPoint) => coastAt('south', [start.x, start.y], () => capeBefore(start));
export const northCoast = (end: End) => coastAt('north', [end.x, end.y, end.half.x, end.half.y], () => capeBehind(end));

// The round place lies on a cape. To its left and its right the sea reaches far in, so that
// one sees it although one looks north, and behind the two bays the coast goes on to both
// sides. `start` is the tile on which one wakes up.
function capeBefore(start: GridPoint): Coast {
  const middle = start.y - WAKES;
  const road = middle - MIDDLE;
  // Kept for the next point of the same column.
  let [column, row] = [NaN, 0];
  const coastRow = (dx: number) => (dx === column ? row : ([column, row] = [dx, lineAt(dx)])[1]);
  const lineAt = (dx: number) => road - 2.2 - 3.4 * Math.exp(-(((dx + 11) / 6.5) ** 2)) - 2 * Math.exp(-(((dx - 12) / 5) ** 2)) + 3 * Math.exp(-(((dx - 23) / 5) ** 2)) + 1.1 * winds(dx, 1.3);
  return {
    from: road - 9,
    to: start.y + 12,
    north: false,
    land: (x, y) => {
      const [dx, dy] = [x - start.x, y - middle];
      const coast = 0.9 * (coastRow(dx) - y);
      // So far to the sides the cape is under deep water.
      if (Math.abs(dx) > 16) return coast;
      const cape = (1 - norm(dx, dy, HALF.x + 0.5 + BEACH, HALF.y + 0.5 + BEACH, HALF.square)) * (HALF.x + BEACH) + 0.35 * winds(2 * Math.atan2(dy, dx) + 3, 0.6);
      const neck = dy < 0 ? BEACH + ROAD + 0.5 - Math.abs(dx) + 0.3 * winds(y, 4) : -9;
      return join(Math.min(CAPE, join(cape, neck, 2)), coast, 3);
    },
  };
}

// Behind the map of the worlds the country ends in a broad cape, and the coast falls back to
// both sides of it.
function capeBehind({ x: mx, y: my, half }: End): Coast {
  const shore = my - half.y - 3.4;
  return {
    from: shore - 4,
    to: my + 10,
    north: true,
    land: (x, y) => {
      const dx = Math.abs(x - mx);
      const back = 9 * (1 - Math.exp(-((Math.max(0, dx - half.x - 2) / 9) ** 2)));
      return 0.95 * (y - shore - back) + 0.7 * winds(x, 2.2);
    },
  };
}
