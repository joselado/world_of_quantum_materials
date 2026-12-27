// Where a wild may stand so that a player can always walk past.
//
// No ground is narrower than two tiles, so one wild never closes a way, but two
// can: on a bridge two tiles wide, one on each side of consecutive rows leave no
// step between them, since the player walks along rows and columns only. So the
// ground the wilds leave open is kept in one piece (DESIGN.md §2): whoever could
// walk from one place to another still can, and with it from the start to the
// goal.

import { inBounds } from './generators/shared';
import type { GridPoint } from './generators/shared';

// The eight tiles around one, in order round it, so that each touches the next.
const RING = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
];

// Whether the open ground stays in one piece when a wild takes `tile`. `taken`
// says which tiles hold a wild already. Asked during play, so the ring around
// the tile is read first: if one can walk round from each open side of it to the
// others within the ring, nothing further off can matter, and that settles
// nearly every tile. Otherwise the way round is searched for, and the search
// ends as soon as it is found.
export function keepsWayOpen(walkable: boolean[][], taken: (x: number, y: number) => boolean, tile: GridPoint): boolean {
  const gridH = walkable.length;
  const gridW = walkable[0].length;
  const open = (x: number, y: number) => inBounds(x, y, gridW, gridH) && walkable[y][x] && !taken(x, y);

  const ring = RING.map(([dx, dy]) => open(tile.x + dx, tile.y + dy));
  // One side out of each stretch of open ring, for the stretches that have one:
  // a corner alone does not lead to the tile.
  const sides: number[] = [];
  for (let k = 0; k < 8; k += 2) {
    if (!ring[k]) continue;
    const joined = sides.length > 0 && ring[k - 1] && ring[k - 2];
    if (!joined) sides.push(k);
  }
  if (sides.length > 1 && sides[0] === 0 && ring[7] && ring[6]) sides.shift();
  if (sides.length < 2) return true;

  const at = (k: number) => (tile.y + RING[k][1]) * gridW + tile.x + RING[k][0];
  const wanted = new Set(sides.slice(1).map(at));
  const seen = new Uint8Array(gridW * gridH);
  seen[tile.y * gridW + tile.x] = 1;
  const queue = [at(sides[0])];
  seen[queue[0]] = 1;
  for (let k = 0; k < queue.length; k++) {
    const x = queue[k] % gridW;
    const y = (queue[k] - x) / gridW;
    for (let d = 0; d < 8; d += 2) {
      const [nx, ny] = [x + RING[d][0], y + RING[d][1]];
      if (!open(nx, ny) || seen[ny * gridW + nx]) continue;
      seen[ny * gridW + nx] = 1;
      if (wanted.delete(ny * gridW + nx) && !wanted.size) return true;
      queue.push(ny * gridW + nx);
    }
  }
  return false;
}
