// World 4 (Landau levels, quantum Hall effect): two floods, one in each half of
// the map, and a road along each of their shores. In a quantum Hall state the
// bulk is gapped and nothing crosses it, and what carries the current runs
// along its edge. So the water in the middle is closed, and the two roads
// round it are its two edges, meeting again on the other side.
//
// One flood is great and the other smaller, each lies to its own side of the
// way and is turned some way, and no two have the same outline. The land is
// what lies along the shores, so its outer edge follows the water: a wide ring
// and a small one. Now and then a dam of ground runs across the great flood,
// the narrow place where the two edges come together, as at a point contact.

import { Roads, keepsRoads } from './roads';
import {
  GeneratedMap,
  GridPoint,
  WorldScale,
  carveRoad,
  clamp,
  closeNotches,
  landmarkOnRow,
  makeColorGrid,
  makeGrid,
  meander,
  roomFor,
} from './shared';

// Half the width of the great flood and of the smaller one, in tiles, and how
// much of the rows it could have each takes.
const GREAT = { across: [7.5, 10.5], along: [0.8, 0.95] };
const SMALL = { across: [4.2, 6.2], along: [0.58, 0.78] };
// How far a flood lies to the side of the middle of the map.
const ASIDE = { great: [2.5, 4.5], small: [4, 8.5] };
// How far it is turned, how square its ends are, and how uneven its shore is.
const TURN = 0.4;
const POWER_MIN = 1.9;
const POWER_MAX = 3.2;
const UNEVEN = 0.3;
// The land along a shore, from its narrow places to its wide ones, and the
// road from a ring to a pass or to the guardian.
const SHORE_MIN = 4;
const SHORE_MAX = 8.6;
const LINK = 5.5;
// No road beside the water is narrower than this.
const SHORE_LEAST = 3;
// The great flood covers at least so many times the ground of the other.
const UNLIKE = 1.35;
const DAM_CHANCE = 0.45;
const DAM_WIDTH = 3;
// A flood less than so many tiles tall to either side has no room for one.
const DAM_TALL = 7;
// A ring closes round toward the pass, in a blunt arc.
const ENDS: GeneratedMap['ends'] = { over: [1, 1], curve: [0.5, 0.5] };
const ROADS: Roads = { least: { rows: 4, cols: 4 }, islands: 1, straight: 0.66, pocket: 5 };

const between = ([from, to]: number[]) => from + (to - from) * Math.random();
const side = () => (Math.random() < 0.5 ? -1 : 1);

interface Flood {
  x: number;
  y: number;
  // Half its rows, as it is turned.
  tall: number;
  // The tiles under water.
  tiles: GridPoint[];
}

// `dams` is how likely the great flood has a dam, and World 10, whose image has fewer shapes of its
// own, asks for more of them and in both floods.
export function generateWorld4Map(gridW: number, gridH: number, start: GridPoint, scale: WorldScale, dams: { great: number; small: number } = { great: DAM_CHANCE, small: 0 }): GeneratedMap {
  const f = scale.factor;
  const goalY = 1;
  const walkable = makeGrid(gridW, gridH);
  const midY = Math.round(start.y - (start.y - goalY) * (0.46 + 0.08 * Math.random()));

  // Which half has the great flood, and to which side it lies. The other lies mostly to the
  // other side.
  const greatFirst = Math.random() < 0.5;
  const greatSide = side();
  const floods = [[midY, start.y], [goalY, midY]].map(([top, bottom], half) => {
    const great = (half === 0) === greatFirst;
    const { across, along } = great ? GREAT : SMALL;
    const room = (bottom - top) / 2;
    const long = (room - SHORE_MIN * f) * between(along);
    const flood = floodOf(between(across) * f, long, scale);
    const wide = Math.max(...flood.tiles.map((t) => Math.abs(t.x))) + SHORE_MAX * f;
    const aside = great ? greatSide * between(ASIDE.great) : (Math.random() < 0.75 ? -greatSide : greatSide) * between(ASIDE.small);
    const x = Math.round(clamp((gridW - 1) / 2 + aside * f, Math.min(wide, (gridW - 1) / 2), Math.max(gridW - 1 - wide, (gridW - 1) / 2)));
    // A smaller one leaves rows over, and stands nearer to one end of them.
    const spare = Math.max(0, room - flood.tall - SHORE_MIN * f);
    const y = Math.round((top + bottom) / 2 + spare * (2 * Math.random() - 1));
    if (flood.tall >= DAM_TALL && Math.random() < (great ? dams.great : dams.small)) flood.tiles = dammed(flood, scale);
    return { ...flood, x, y };
  });

  floods.forEach((flood, half) => {
    const [top, bottom] = half ? [goalY, midY] : [midY, start.y];
    const shore = meander(2 * Math.PI, 2.2);
    const wet = new Set(flood.tiles.map((t) => t.y * gridW + t.x));
    for (const t of flood.tiles) {
      walkable[flood.y + t.y][flood.x + t.x] = true;
      // The land goes out from the tiles at the rim.
      if ([1, -1, gridW, -gridW].every((step) => wet.has(t.y * gridW + t.x + step))) continue;
      const r = (SHORE_MIN + (SHORE_MAX - SHORE_MIN) * (0.5 + 0.5 * shore(Math.atan2(t.y, t.x) + Math.PI))) * f;
      const [x, y] = [flood.x + t.x, flood.y + t.y];
      for (let yy = Math.max(top, Math.ceil(y - r)); yy <= Math.min(bottom, y + r); yy++) {
        const across = Math.sqrt(r * r - (yy - y) ** 2);
        for (let xx = Math.max(1, Math.ceil(x - across)); xx <= Math.min(gridW - 2, x + across); xx++) walkable[yy][xx] = true;
      }
    }
  });
  // From each end of a ring to what lies before and behind it.
  const [first, last] = floods;
  const mid = { x: Math.round((first.x + last.x) / 2 + (Math.random() - 0.5) * 4 * f), y: midY };
  const link = Math.max(4, Math.round(LINK * f));
  const nearer = (x: number, flood: Flood) => Math.round(x + 0.5 * (flood.x - x));
  carveRoad(walkable, start, { x: nearer(start.x, first), y: first.y + first.tall }, link, midY + 1, start.y);
  carveRoad(walkable, mid, { x: nearer(mid.x, first), y: first.y - first.tall }, link, midY, start.y);
  carveRoad(walkable, mid, { x: nearer(mid.x, last), y: last.y + last.tall }, link, goalY, midY);
  carveRoad(walkable, { x: last.x, y: goalY }, { x: last.x, y: last.y - last.tall }, link, goalY, midY - 1);

  // The water keeps off the land's outer shore as the passes and the headlands have left it, so
  // the road beside it never closes.
  const punch = (map: GeneratedMap): boolean => {
    const { free } = roomFor(map, scale, scale.tiles(SHORE_LEAST, 3));
    const held = new Uint8Array(gridW * gridH);
    for (const { x, y, tiles } of floods) for (const t of tiles) if (free[(y + t.y) * gridW + x + t.x]) held[(y + t.y) * gridW + x + t.x] = 1;
    closeNotches(held, gridW);
    // Where the land has cut into the great flood, the two can come out alike.
    const water = [0, 0];
    held.forEach((on, i) => (water[+(i < midY * gridW)] += on));
    if (Math.max(...water) < UNLIKE * Math.min(...water)) return false;
    held.forEach((on, i) => on && (map.walkable[Math.floor(i / gridW)][i % gridW] = false));
    return true;
  };

  return {
    walkable,
    start,
    goal: { x: landmarkOnRow(walkable, gridW, goalY)!, y: goalY },
    mid,
    regionColor: makeColorGrid(gridW, gridH),
    biomeOverride: makeColorGrid(gridW, gridH),
    featureCores: [],
    ends: ENDS,
    punch,
    finish: (map) => keepsRoads(map, scale, ROADS),
  };
}

// A flood around the origin, half `across` tiles wide and `along` tiles tall before it is turned.
function floodOf(across: number, along: number, scale: WorldScale): Flood {
  const turn = TURN * (2 * Math.random() - 1);
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const power = POWER_MIN + (POWER_MAX - POWER_MIN) * Math.random();
  const waves = [1, 2, 3, 5].map((k) => ({ k, size: (UNEVEN * (0.3 + 0.7 * Math.random())) / (k + 1), phase: 2 * Math.PI * Math.random() }));
  const reach = Math.ceil(1.5 * Math.max(across, along)) + 1;
  const most = Math.round(along);
  const tiles: GridPoint[] = [];
  let tall = 0;
  for (let y = -reach; y <= reach; y++) {
    // Turned or not, it keeps to the rows there are.
    if (Math.abs(y) > most + scale.factor) continue;
    for (let x = -reach; x <= reach; x++) {
      const [u, v] = [(x * cos + y * sin) / across, (y * cos - x * sin) / along];
      const angle = Math.atan2(v, u);
      const rim = waves.reduce((sum, { k, size, phase }) => sum + size * Math.cos(k * angle + phase), 1);
      if (Math.abs(u) ** power + Math.abs(v) ** power > rim ** power) continue;
      tiles.push({ x, y });
      tall = Math.max(tall, Math.abs(y));
    }
  }
  return { x: 0, y: 0, tall, tiles };
}

// The same flood with a dam across it, a strip of ground from shore to shore.
function dammed({ tiles, tall }: Flood, scale: WorldScale): GridPoint[] {
  const half = scale.tiles(DAM_WIDTH, 3) / 2;
  const slope = 0.8 * (2 * Math.random() - 1);
  const at = 0.35 * tall * (2 * Math.random() - 1);
  return tiles.filter(({ x, y }) => Math.abs(y - at - slope * x) > half * Math.hypot(1, slope));
}
