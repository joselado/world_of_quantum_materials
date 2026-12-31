// What the worlds with several roads ask of a finished ground (DESIGN.md §2). Each world
// has a figure of its own, a parting, a net or a ladder, and lays it by itself. Here are
// the readings that say whether a map of it came out with the roads it is meant to have:
// the islands that one may pass on either side without ever walking back, and how far one
// key held carries. A map that fails is rolled again.

import { GeneratedMap, GridPoint, WorldScale } from './shared';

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
