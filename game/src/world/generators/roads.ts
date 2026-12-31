// What the worlds with several roads ask of a finished ground (DESIGN.md §2). Each world
// has a figure of its own, a parting, a net or a ladder, and lays it by itself. Here are
// the readings that say whether a map of it came out with the roads it is meant to have:
// the islands that one may pass on either side without ever walking back, and how far one
// key held carries. A map that fails is rolled again. And here is the pass that closes the
// dead ends of every world.

import { FlatGround, GeneratedMap, GridPoint, WorldScale, flatGround, reachableGround } from './shared';

// The least an island measures, in tiles at Meso, for the two ways past it to be two
// roads. One that is smaller is stepped around.
export interface LeastIsland {
  rows: number;
  cols: number;
}

// The ground that lies on some way from `from` north to `to` that never goes south, by the
// index of the tile: first what one comes to from `from`, then what of it leads on.
function onward(walkable: boolean[][], from: GridPoint, to: GridPoint): Uint8Array {
  const gridW = walkable[0].length;
  const come = new Uint8Array((from.y + 1) * gridW);
  const lead = new Uint8Array(come.length);
  // One row, from the row before it in the same direction and along its own ground.
  const spread = (on: Uint8Array, y: number, before: number, may: (i: number) => boolean) => {
    const at = y * gridW;
    for (let i = at; i < at + gridW; i++) on[i] = may(i) && (on[i] || (before >= 0 && on[before * gridW + i - at]) || (i > at && on[i - 1])) ? 1 : 0;
    for (let i = at + gridW - 2; i >= at; i--) if (on[i + 1] && !on[i] && may(i)) on[i] = 1;
  };
  come[from.y * gridW + from.x] = 1;
  for (let y = from.y; y >= to.y; y--) spread(come, y, y === from.y ? -1 : y + 1, (i) => walkable[y][i - y * gridW]);
  lead[to.y * gridW + to.x] = 1;
  for (let y = to.y; y <= from.y; y++) spread(lead, y, y === to.y ? -1 : y - 1, (i) => come[i] === 1);
  return lead;
}

// How many islands between two landmarks can be passed on either side.
export function partings(walkable: boolean[][], from: GridPoint, to: GridPoint, least: LeastIsland, scale: WorldScale): number {
  const ways = onward(walkable, from, to);
  const gridW = walkable[0].length;
  const seen = new Uint8Array((from.y + 1) * gridW);
  let count = 0;
  for (let y0 = to.y; y0 <= from.y; y0++) {
    for (let x0 = 0; x0 < gridW; x0++) {
      if (walkable[y0][x0] || seen[y0 * gridW + x0]) continue;
      const piece = [y0 * gridW + x0];
      seen[piece[0]] = 1;
      let whole = true;
      for (let k = 0; k < piece.length; k++) {
        const x = piece[k] % gridW;
        const y = (piece[k] - x) / gridW;
        if (x === 0 || x === gridW - 1 || y === to.y || y === from.y) whole = false;
        for (let ny = Math.max(to.y, y - 1); ny <= Math.min(from.y, y + 1); ny++) {
          for (let nx = Math.max(0, x - 1); nx <= Math.min(gridW - 1, x + 1); nx++) {
            const n = ny * gridW + nx;
            if (walkable[ny][nx] || seen[n]) continue;
            seen[n] = 1;
            piece.push(n);
          }
        }
      }
      if (whole && passable(piece, ways, gridW, least, scale)) count++;
    }
  }
  return count;
}

// Whether an island is large enough, with a way on along both of its sides on every row.
function passable(piece: number[], ways: Uint8Array, gridW: number, least: LeastIsland, scale: WorldScale): boolean {
  const spans = new Map<number, [number, number]>();
  for (const i of piece) {
    const x = i % gridW;
    const y = (i - x) / gridW;
    const span = spans.get(y);
    if (!span) spans.set(y, [x, x]);
    else if (x < span[0]) span[0] = x;
    else if (x > span[1]) span[1] = x;
  }
  const rows = [...spans];
  if (rows.length < least.rows * scale.factor || Math.max(...rows.map(([, [a, b]]) => b - a + 1)) < least.cols * scale.factor) return false;
  return rows.every(([y, [a, b]]) => ways[y * gridW + a - 1] && ways[y * gridW + b + 1]);
}

// The longest stretch that one can walk with the up key held, as a share of the way.
export function longestStraight({ walkable, start, goal }: GeneratedMap): number {
  let most = 0;
  for (let x = 0; x < walkable[0].length; x++) for (let y = goal.y, run = 0; y <= start.y; y++) most = Math.max(most, (run = walkable[y][x] ? run + 1 : 0));
  return most / (start.y - goal.y);
}

// How many rows a player who came to some tile without ever going south has to go back from
// there at most: how deep the deepest pocket is.
export function deepestPocket({ walkable, start, goal }: GeneratedMap): number {
  const { tiles, w, at } = flatGround(walkable, walkable[0].length, walkable.length);
  // From the goal, the fewest rows of going back, where a step north costs one, walked backward.
  const back = new Int32Array(tiles.length).fill(tiles.length);
  const reach = (i: number, cost: number, level: number[]) => {
    if (tiles[i] !== 1 || back[i] <= cost) return;
    back[i] = cost;
    level.push(i);
  };
  let level: number[] = [];
  reach(at(goal.x, goal.y), 0, level);
  for (let cost = 0; level.length; cost++) {
    const next: number[] = [];
    for (const i of level) {
      if (back[i] < cost) continue;
      for (const step of [1, -1, w]) reach(i + step, cost, level);
      reach(i - w, cost + 1, next);
    }
    level = next;
  }
  let deepest = 0;
  const seen = new Uint8Array(tiles.length);
  const come = [at(start.x, start.y)];
  seen[come[0]] = 1;
  for (const i of come) {
    deepest = Math.max(deepest, back[i]);
    for (const n of [i + 1, i - 1, i - w]) {
      if (tiles[n] !== 1 || seen[n]) continue;
      seen[n] = 1;
      come.push(n);
    }
  }
  return deepest;
}

// What a world asks of its roads: so many islands of some size to go round on either side of
// the guardian, no way that one key held carries along for longer than a share of it, and,
// where its shores leave slanted corners, no pocket deeper than so many rows at Meso.
export interface Roads {
  least: LeastIsland;
  islands: number;
  straight: number;
  pocket?: number;
}

export function keepsRoads(map: GeneratedMap, scale: WorldScale, { least, islands, straight, pocket }: Roads): boolean {
  const { walkable, start, mid, goal } = map;
  if (pocket !== undefined && deepestPocket(map) > pocket * scale.factor) return false;
  return partings(walkable, start, mid, least, scale) >= islands && partings(walkable, mid, goal, least, scale) >= islands && longestStraight(map) <= straight;
}

// What the walk through a finished map keeps, on the way to the guardian and on from there: the
// least number of roads, how many times as long the longest of them is as the shortest, the
// steps of the shortest walk for each row, and the rows that a pocket goes back at Meso. A world with narrow roads
// has more of all of these. scripts/mapgen-check.mjs reads the same from outside.
interface Walk {
  least: LeastIsland;
  roads: [number, number];
  apart: number;
  steps: number;
  pocket: number;
}
const WALKS: Record<number, Walk> = {
  1: { least: { rows: 3, cols: 2.5 }, roads: [2, 1], apart: 2.4, steps: 1.65, pocket: 8 },
  2: { least: { rows: 3, cols: 3 }, roads: [2, 2], apart: 4.2, steps: 1.65, pocket: 8 },
  3: { least: { rows: 4, cols: 3 }, roads: [3, 3], apart: 3, steps: 1.75, pocket: 18 },
  4: { least: { rows: 3, cols: 3 }, roads: [2, 2], apart: 2.6, steps: 1.7, pocket: 5 },
  5: { least: { rows: 3, cols: 2.5 }, roads: [2, 2], apart: 3.4, steps: 1.5, pocket: 4 },
  6: { least: { rows: 5, cols: 1.8 }, roads: [2, 2], apart: 3, steps: 1.5, pocket: 4 },
  7: { least: { rows: 2.4, cols: 2.4 }, roads: [3, 3], apart: 4.5, steps: 2.4, pocket: 20 },
  8: { least: { rows: 3, cols: 2.5 }, roads: [2, 2], apart: 3, steps: 1.65, pocket: 5 },
  9: { least: { rows: 3, cols: 2.5 }, roads: [2, 2], apart: 3.6, steps: 1.65, pocket: 4 },
  10: { least: { rows: 3, cols: 2.4 }, roads: [2, 2], apart: 4.5, steps: 2.4, pocket: 20 },
};

export function keepsWalk(map: GeneratedMap, world: number, scale: WorldScale): boolean {
  const { walkable, start, mid, goal } = map;
  const { least, roads, apart, steps, pocket } = WALKS[world];
  if (deepestPocket(map) > Math.ceil(pocket * scale.factor)) return false;
  const ground = withoutSmall(walkable, least, scale);
  let walk = 0;
  for (const [i, [from, to]] of ([[start, mid], [mid, goal]] as const).entries()) {
    const lengths = roadLengths(walkable, ground, from, to);
    const shortest = Math.min(...lengths);
    if (lengths.length < roads[i] || Math.max(...lengths) > apart * shortest) return false;
    walk += shortest;
  }
  return walk <= steps * (start.y - goal.y);
}

// The ground with the islands filled in that are stepped around.
function withoutSmall(walkable: boolean[][], least: LeastIsland, scale: WorldScale): boolean[][] {
  const [gridW, gridH] = [walkable[0].length, walkable.length];
  const ground = walkable.map((row) => row.slice());
  const seen = walkable.map((row) => row.slice());
  for (let y0 = 0; y0 < gridH; y0++) {
    for (let x0 = 0; x0 < gridW; x0++) {
      if (seen[y0][x0]) continue;
      const island = [{ x: x0, y: y0 }];
      seen[y0][x0] = true;
      let edge = false;
      const spans = new Map<number, [number, number]>();
      for (const { x, y } of island) {
        if (x === 0 || y === 0 || x === gridW - 1 || y === gridH - 1) edge = true;
        const [a, b] = spans.get(y) ?? [x, x];
        spans.set(y, [Math.min(a, x), Math.max(b, x)]);
        for (let ny = Math.max(0, y - 1); ny <= Math.min(gridH - 1, y + 1); ny++) {
          for (let nx = Math.max(0, x - 1); nx <= Math.min(gridW - 1, x + 1); nx++) {
            if (seen[ny][nx]) continue;
            seen[ny][nx] = true;
            island.push({ x: nx, y: ny });
          }
        }
      }
      if (edge) continue;
      if (spans.size < least.rows * scale.factor || Math.max(...[...spans.values()].map(([a, b]) => b - a + 1)) < least.cols * scale.factor) for (const { x, y } of island) ground[y][x] = true;
    }
  }
  return ground;
}

// No more roads than this are walked, since the ways through a net are many.
const ROADS_MOST = 40;
interface Run {
  y: number;
  a: number;
  b: number;
  // The runs of the next row north that lead on.
  on: Run[];
}

// The steps on every road from one landmark north to another. Two roads differ in the side on
// which they pass an island, and each goes north and to the sides on one run of ground in a row.
function roadLengths(walkable: boolean[][], ground: boolean[][], from: GridPoint, to: GridPoint): number[] {
  const gridW = walkable[0].length;
  const holds = (run: Run, x: number) => run.a <= x && x <= run.b;
  let level: Run[] = [];
  for (let y = to.y; y <= from.y; y++) {
    const runs: Run[] = [];
    for (let x = 0; x < gridW; x++) {
      if (!ground[y][x]) continue;
      const a = x;
      while (x + 1 < gridW && ground[y][x + 1]) x++;
      const run: Run = { y, a, b: x, on: level.filter((other) => other.a <= x && a <= other.b) };
      if (y === to.y ? holds(run, to.x) : run.on.length) runs.push(run);
    }
    level = runs;
  }
  // The road that a tile was last walked on, and its steps from there to the end.
  const on = new Int32Array(gridW * (from.y + 1));
  const left = new Int32Array(on.length);
  const [first, last] = [from.y * gridW + from.x, to.y * gridW + to.x];
  const lengths: number[] = [];
  let roads = 0;
  const walk = (run: Run, way: Run[]) => {
    if (roads >= ROADS_MOST) return;
    const all = [...way, run];
    if (run.y !== to.y) {
      for (const next of run.on) walk(next, all);
      return;
    }
    roads++;
    for (const { y, a, b } of all) for (let x = a; x <= b; x++) if (walkable[y][x]) on[y * gridW + x] = 2 * roads;
    const queue = [last];
    on[last] = 2 * roads + 1;
    left[last] = 0;
    for (let k = 0; k < queue.length && on[first] !== 2 * roads + 1; k++) {
      const i = queue[k];
      for (const n of [i % gridW ? i - 1 : -1, (i + 1) % gridW ? i + 1 : -1, i - gridW, i + gridW]) {
        if (on[n] !== 2 * roads) continue;
        on[n]++;
        left[n] = left[i] + 1;
        queue.push(n);
      }
    }
    if (on[first] === 2 * roads + 1) lengths.push(left[first]);
  };
  for (const run of level) if (holds(run, from.x)) walk(run, []);
  return lengths;
}

// A dead end is ground behind a mouth, a row or a column of open tiles from shore to shore,
// that leads neither to the entrance nor to the pass and goes on for more tiles than
// DEAD_DEPTH, and about as far as its mouth is wide. A road that ends in one asks for the way
// back, which no road here does. Something shorter or wider is a bay, seen whole from outside.
const DEAD_DEPTH = 3;
// What is left open behind the mouth of one that is closed: a bay of so many tiles.
const BAY_DEPTH = 2;
// No mouth is wider than this, and no closed ground larger, in tiles at Meso.
const MOUTH_MOST = 9;
const DEAD_MOST = 500;
// Closing one can leave another behind, so it is done a few times.
const CLOSINGS = 4;

interface DeadEnd {
  tiles: number[];
  // How far each of its tiles is from the mouth.
  depth: number[];
}

// All the dead ends, the largest first, since most of them have smaller ones inside.
function deadEnds({ tiles, w }: FlatGround, start: number, goal: number, f: number): DeadEnd[] {
  const found: DeadEnd[] = [];
  const seen = new Int32Array(tiles.length);
  const steps = [1, -1, w, -w];
  let look = 0;
  // The next tile of a shortest way from every tile to a landmark.
  const wayTo = (landmark: number) => {
    const next = new Int32Array(tiles.length);
    next[landmark] = landmark;
    const queue = [landmark];
    for (let q = 0; q < queue.length; q++) {
      for (const step of steps) {
        const n = queue[q] + step;
        if (tiles[n] !== 1 || next[n]) continue;
        next[n] = queue[q];
        queue.push(n);
      }
    }
    return next;
  };
  const ways = [wayTo(start), wayTo(goal)];
  // Whether a shortest way to one of the two leads there without the mouth just marked.
  const leadsOn = (from: number) =>
    ways.some((next) => {
      let i = from;
      while (next[i] !== i && next[i] && seen[i] !== look) i = next[i];
      return next[i] === i;
    });
  // Whatever lies behind one side of a mouth, of `count` tiles from `first` on.
  const behind = (first: number, along: number, count: number, side: number) => {
    look++;
    for (let k = 0; k < count; k++) seen[first + k * along] = look;
    for (let k = 0; k < count; k++) {
      const from = first + k * along + side;
      if (tiles[from] !== 1 || seen[from] === look) continue;
      // Another piece behind the same mouth has a mouth of its own in the next row.
      if (leadsOn(from)) return;
      const piece: number[] = [];
      const depth: number[] = [];
      let last: number[] = [];
      for (let m = k; m < count; m++) {
        const i = first + m * along + side;
        if (tiles[i] !== 1 || (m > k && tiles[i - along] !== 1)) break;
        seen[i] = look;
        last.push(i);
      }
      for (let deep = 1; last.length; deep++) {
        const next: number[] = [];
        for (const i of last) {
          if (i === start || i === goal) return;
          piece.push(i);
          depth.push(deep);
          for (const step of steps) {
            const n = i + step;
            if (tiles[n] !== 1 || seen[n] === look) continue;
            seen[n] = look;
            next.push(n);
          }
        }
        if (piece.length > DEAD_MOST * f * f) return;
        last = next;
      }
      const deepest = depth[depth.length - 1];
      if (deepest > DEAD_DEPTH && deepest >= 0.8 * count) found.push({ tiles: piece, depth });
    }
  };
  // A mouth cuts the ground in two only where the shores at its two ends are one shore. So
  // the pieces of blocked ground are numbered first, all that lies outside of the map as one.
  const shore = new Int32Array(tiles.length);
  const around = [1, -1, w, -w, w + 1, w - 1, 1 - w, -w - 1];
  const stack: number[] = [];
  const number = (first: number, count: number) => {
    shore[first] = count;
    stack.push(first);
    while (stack.length) {
      const i = stack.pop()!;
      for (const step of around) {
        const n = i + step;
        if (n < 0 || n >= tiles.length || tiles[n] === 1 || shore[n]) continue;
        shore[n] = count;
        stack.push(n);
      }
    }
  };
  let shores = 0;
  for (let i = 0; i < tiles.length; i++) if (tiles[i] !== 1 && !shore[i]) number(i, ++shores);

  // Every row and every column of the ground, run by run.
  for (const [along, side] of [[1, w], [w, 1]]) {
    for (let i = w; i < tiles.length - w; i++) {
      if (tiles[i] !== 1 || tiles[i - along] === 1) continue;
      let count = 0;
      let landmark = false;
      let n = i;
      for (; tiles[n] === 1; n += along) {
        count++;
        landmark ||= n === start || n === goal;
      }
      if (landmark || count > MOUTH_MOST * f || shore[i - along] !== shore[n]) continue;
      behind(i, along, count, side);
      behind(i, along, count, -side);
    }
  }
  return found.sort((a, b) => b.tiles.length - a.tiles.length);
}

// Closes the dead ends of a finished ground, and what is too thin to walk on.
export function closeDeadEnds({ walkable, start, goal, regionColor }: GeneratedMap, scale: WorldScale) {
  const ground = flatGround(walkable, walkable[0].length, walkable.length);
  const { tiles, w, at, point } = ground;
  const close = (i: number) => {
    tiles[i] = 0;
    const { x, y } = point(i);
    walkable[y][x] = false;
    regionColor[y][x] = null;
  };
  // The road behind the entrance is the way to the world before.
  tiles.fill(2, at(0, start.y + 1));
  // Nor is any ground a single tile wide, where a feature came near a shore or a bay is left.
  const block = (i: number) => tiles[i] === 1 && tiles[i + 1] === 1 && tiles[i + w] === 1 && tiles[i + w + 1] === 1;
  const closeThin = () => {
    const thin: number[] = [];
    for (let i = w; i < tiles.length - w; i++) if (tiles[i] === 1 && ![i, i - 1, i - w, i - w - 1].some(block)) thin.push(i);
    thin.forEach(close);
  };
  // Nor does any ground lie where nobody can come to it.
  const closeUnreached = () => {
    const reached = reachableGround(walkable, walkable[0].length, walkable.length, start);
    walkable.forEach((row, y) => row.forEach((open, x) => open && !reached[y][x] && close(at(x, y))));
  };
  closeThin();
  for (let round = 0; round < CLOSINGS; round++) {
    const found = deadEnds(ground, at(start.x, start.y), at(goal.x, goal.y), scale.factor);
    if (!found.length) break;
    for (const dead of found) {
      if (dead.tiles.some((i) => tiles[i] !== 1)) continue;
      dead.tiles.forEach((i, k) => dead.depth[k] > BAY_DEPTH && close(i));
    }
    closeThin();
  }
  closeUnreached();
}
