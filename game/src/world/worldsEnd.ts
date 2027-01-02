import type { GridPoint, WorldMap } from './mapgen';

// The end of World 10, behind its pass: one open place that the player walks around in, with
// the map of all worlds lying in the middle of it. It is part of the world's own grid, in
// END_ROWS rows north of the ones the generator makes, so one walks into it through the pass.
// Those rows are laid on every map of World 10 and stay shut until the golem in the pass has
// fallen (openEnd), and shut again when it stands up. No wild and no cloud comes there.
//
// Both roads have the same place, and behind it lies the sea (shore.ts). In the Ultraquantum
// edition a path leads out of it to the north, over the water, in the last epoch of each road
// (src/ultraquantum/risen.ts).

export const END_WORLD = 10;
export const END_ROWS = 25;

// The clearing in tiles, from its middle: how far it reaches to the sides, where the world is
// wide enough, and to the north and south. The map lies in the pool in the middle, which is not
// walked on. And how square the two are, 2 for an ellipse.
const HALF = { x: 10, y: 8, square: 2.6 };
const POOL = { x: 6, y: 4, square: 4 };
// The middle of the clearing, in rows from the pass, and half of the width of the two roads.
const FROM_PASS = 9;
const ROAD = 1;

interface Reach {
  x: number;
  y: number;
  square: number;
}
export interface End {
  // The middle of the pool, and how far the clearing reaches from it.
  x: number;
  y: number;
  half: Reach;
}

export function endOf(gridW: number, goal: GridPoint): End {
  const half = { ...HALF, x: Math.min(HALF.x, Math.floor((gridW - 3) / 2)) };
  const x = Math.min(gridW - 2 - half.x, Math.max(1 + half.x, goal.x));
  return { x, y: goal.y - FROM_PASS, half };
}

// The first row of which the land is drawn. North of it there is only the sea: the coast itself
// goes through the rows after it (shore.ts).
export const edgeOf = (end: End): number => end.y - end.half.y - 7;

const within = (dx: number, dy: number, { x, y, square }: Reach) => Math.abs(dx / (x + 0.5)) ** square + Math.abs(dy / (y + 0.5)) ** square <= 1;

// Whether a tile belongs to the pool, and whether the player stands beside it.
export const inPool = (end: End, x: number, y: number): boolean => within(x - end.x, y - end.y, POOL);
export const atMap = (end: End, x: number, y: number): boolean => [-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => inPool(end, x + dx, y + dy)));

// Round the clearing stands a node of the network for each world. Its place is an angle round
// the map, with 0 at the right and 90 at the far side, so many tiles outside the clearing.
const ANGLE: Record<number, number> = { 1: 180, 2: 218, 3: 142, 4: 242, 5: 113, 6: 67, 7: 38, 8: 298, 9: 322, 10: 0 };
export const NODE_OUTSIDE = 1.5;
export function around({ x, y, half }: End, degrees: number, outside: number): [number, number] {
  const angle = (degrees * Math.PI) / 180;
  const [c, s] = [Math.cos(angle), -Math.sin(angle)];
  const far = (Math.abs(c / (half.x + outside)) ** half.square + Math.abs(s / (half.y + outside)) ** half.square) ** (-1 / half.square);
  return [x + far * c, y + far * s];
}
// The angle of each node, for the ground that is `open`. The pass can lie to the side of the
// middle, and a node that would stand on its road moves along the clearing to the nearest
// place beside it.
export function nodeAngles(end: End, open: (x: number, y: number) => boolean): Record<number, number> {
  const free = (degrees: number) => {
    const [x, y] = around(end, degrees, NODE_OUTSIDE);
    return ![-0.5, 0.5].some((dy) => [-0.5, 0.5].some((dx) => open(Math.round(x + dx), Math.round(y + dy))));
  };
  const place = (degrees: number) => {
    for (let away = 0; away <= 40; away += 4) for (const at of [degrees - away, degrees + away]) if (free(at)) return at;
    return degrees;
  };
  return Object.fromEntries(Object.entries(ANGLE).map(([world, degrees]) => [world, place(degrees)]));
}

// The nodes on the two sides of the roads, from the far one to the near one. Each sends to
// the ones next to it.
export const SIDES = [[5, 3, 1, 2, 4], [6, 7, 10, 9, 8]];
// A link from node to node bows out of the clearing, so many tiles at its middle. Where the ground
// of the world behind the pass is wide, it bows less, so that it lies beside what is walked on.
const BOW = 4.6;
const LINK_STEPS = 4;
export function linkBetween(end: End, a: number, b: number, open: (x: number, y: number) => boolean): [number, number][] {
  const middle = a + ((((b - a) % 360) + 540) % 360 - 180) / 2;
  const bowed = (outside: number): [number, number][] => {
    const [p, q, r] = [around(end, a, NODE_OUTSIDE), around(end, middle, outside), around(end, b, NODE_OUTSIDE)];
    const on = (from: [number, number], to: [number, number], k: number): [number, number] => [from[0] + (k / LINK_STEPS) * (to[0] - from[0]), from[1] + (k / LINK_STEPS) * (to[1] - from[1])];
    const steps = Array.from({ length: LINK_STEPS }, (_, k) => k + 1);
    return [p, ...steps.map((k) => on(p, q, k)), ...steps.map((k) => on(q, r, k))];
  };
  for (let outside = BOW; outside > NODE_OUTSIDE; outside -= 0.4) {
    const way = bowed(outside);
    if (!way.some(([x, y]) => open(Math.round(x), Math.round(y)))) return way;
  }
  return bowed(BOW);
}

// The state of the place: shut behind the pass, open, or open with the road that leads on.
export type EndState = 'shut' | 'open' | 'road';

// The first row of the grid is never open, as in every world: the land past the grid goes on as
// the first open row does, and so the road runs on without an edge across it.
function isOpen(end: End, goal: GridPoint, state: EndState, x: number, y: number): boolean {
  if (state === 'shut' || y < 1) return false;
  if (y > end.y && Math.abs(x - goal.x) <= ROAD) return !inPool(end, x, y);
  if (y < end.y && state === 'road' && Math.abs(x - end.x) <= ROAD) return !inPool(end, x, y);
  return within(x - end.x, y - end.y, end.half) && !inPool(end, x, y);
}

// The ground with the place in the state it should have. The same array where nothing
// changes, since what is drawn of the ground is worked out anew for another one.
export function openEnd(walkable: boolean[][], goal: GridPoint, state: EndState): boolean[][] {
  const end = endOf(walkable[0].length, goal);
  const rows = walkable.slice(0, goal.y).map((row, y) => row.map((_, x) => isOpen(end, goal, state, x, y)));
  if (rows.every((row, y) => row.every((open, x) => open === walkable[y][x]))) return walkable;
  return [...rows, ...walkable.slice(goal.y)];
}

// A map of World 10 with the rows of the place in front of it.
export function withEnd(map: WorldMap): WorldMap {
  const cols = map.walkable[0].length;
  const rows = <T>(fill: T): T[][] => Array.from({ length: END_ROWS }, () => Array<T>(cols).fill(fill));
  const down = <P extends GridPoint>(p: P): P => ({ ...p, y: p.y + END_ROWS });
  return {
    ...map,
    walkable: [...rows(false), ...map.walkable],
    tokens: [...rows(0), ...map.tokens],
    regionColor: [...rows<number | null>(null), ...map.regionColor],
    biomeOverride: [...rows<number | null>(null), ...map.biomeOverride],
    domains: map.domains && [...rows(-1), ...map.domains],
    rows: map.rows.map((r) => ({ ...r, y: r.y + END_ROWS })),
    featureCores: map.featureCores.map(down),
    start: down(map.start),
    goal: down(map.goal),
    mid: down(map.mid),
  };
}
