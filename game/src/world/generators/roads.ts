// Ground laid as roads: between two landmarks it parts into two or three roads and
// comes together again, so that a player chooses one, walks on, and arrives (DESIGN.md
// §2). What lies between two roads is an island of the world's own surround, broad
// enough to be seen from the parting and to stand in the way of whoever walks straight
// on. The roads wind together as one river of ground does, each of their banks winds a
// little on its own, and a middle road winds more than the outer ones, so that they
// are about equally long.
//
// Nothing on them asks for a way back: the ground of each row overlaps that of the
// next by two tiles at least, so from any tile of a road one goes on north or
// to the side.

import { GeneratedMap, GridPoint, WorldScale, clamp, flatGround, meander } from './shared';

export interface RoadsOptions {
  // How many roads the ground parts into.
  roads: 2 | 3;
  // The width of a road, of the ground where they are one, and of an island at its
  // widest, in tiles at Meso.
  width: number;
  joined: number;
  island: number;
  // How far all of them swing to one side and back, and how far a middle road weaves
  // between its two islands.
  swing: number;
  weave?: number;
  // How far each bank winds on its own.
  bights: number;
  // Which end lies in a pass, where the ground opens out of the throat bit by bit.
  throat?: 'from' | 'to';
  scale: WorldScale;
}

export interface Span {
  y: number;
  left: number;
  right: number;
}

// One parting: its islands, row by row from the south.
export interface Fork {
  islands: Span[][];
}

const MIN_OVERLAP = 3;
// How many rows the ground takes to part, and to come together, at Meso.
const PART_ROWS = 5;
// How many rows stay one road at the two ends: the two of a throat, and one for the ground
// to be more than that deep before it parts.
const JOINED_ROWS = 3;
// The same at an end that lies in a pass, at Meso, and the width that it opens from.
const OPENING_ROWS = 4.6;
const THROAT = 3;
// How long one parting is at most, as a factor of its size at Meso. A large world has
// more of them one after another, since the picture shows as much of it as of a small one.
const LARGEST = 1.7;
// What each of several is broader by than its length asks for, so that a large world has
// as much ground as a small one has for its size, and its wilds stand as far apart.
const BROADER = 0.95;
// The least impassable ground beyond the roads on either side of the grid.
const MARGIN = 1;

// Lays the roads from `from` north to `to`.
export function layRoads(walkable: boolean[][], from: GridPoint, to: GridPoint, opts: RoadsOptions): Fork[] {
  const parts = Math.max(1, Math.ceil(opts.scale.factor / LARGEST));
  const rows = from.y - to.y;
  const ends: GridPoint[] = [from];
  for (let i = 1; i < parts; i++) {
    const y = from.y - Math.round((rows * i) / parts);
    ends.push({ x: Math.round(from.x + ((to.x - from.x) * i) / parts + 3 * (2 * Math.random() - 1)), y });
  }
  ends.push(to);
  // The swings of one parting and the next go to opposite sides.
  const side = Math.random() < 0.5 ? -1 : 1;
  return ends.slice(1).map((end, i) => layFork(walkable, ends[i], end, { ...opts, throat: (opts.throat === 'from' ? i === 0 : i === parts - 1) ? opts.throat : undefined }, opts.scale.factor / parts, parts ** BROADER, side * (i % 2 ? -1 : 1)));
}

const smooth = (t: number) => t * t * (3 - 2 * t);

function layFork(walkable: boolean[][], from: GridPoint, to: GridPoint, { roads, ...opts }: RoadsOptions, f: number, broad: number, side: number): Fork {
  const gridW = walkable[0].length;
  const rows = from.y - to.y;
  const [width, joined] = [opts.width, opts.joined].map((n) => n * f * broad);
  const [island, swing, bights] = [opts.island + (opts.weave ?? 0) * (broad - 1), opts.swing, opts.bights].map((n) => n * f);
  // It leaves a strip of each island standing where it comes nearest to an outer road.
  const weave = Math.min((opts.weave ?? 0) * f * broad, island - 2 * bights - 0.8 * f);
  const partRows = PART_ROWS * f;
  const winds = Array.from({ length: 2 * roads }, () => meander(rows, 6.5 * f));
  const islands: Span[][] = Array.from({ length: roads - 1 }, () => []);
  const least = Math.max(MIN_OVERLAP, Math.round(width * 0.7));
  const weaves = Math.random() < 0.5 ? -1 : 1;
  let before: Span[] | null = null;
  const [first, last] = (['from', 'to'] as const).map((end) => (opts.throat === end ? Math.max(JOINED_ROWS, Math.round(OPENING_ROWS * f)) : JOINED_ROWS));

  for (let i = 0; i <= rows; i++) {
    const y = from.y - i;
    const t = i / rows;
    // How far the roads have parted: 0 where they are one.
    const near = Math.min(i - first, rows - i - last);
    const parted = smooth(clamp(near / partRows, 0, 1));
    const inner = clamp((i - first) / (rows - first - last), 0, 1);
    const opened = opts.throat ? clamp(((opts.throat === 'from' ? i : rows - i) - 1) / (opts.throat === 'from' ? first : last), 0, 1) : 1;
    const whole = THROAT + (joined - THROAT) * opened;
    const across = whole / roads + (width - whole / roads) * parted;
    const apart = across + island * parted;
    const span = ((roads - 1) * apart + across) / 2;
    const middle = from.x + (to.x - from.x) * smooth(t) + side * swing * Math.sin(2 * Math.PI * inner) * parted;
    // All of them keep off the edges of the grid together.
    const [lo, hi] = [MARGIN + span, gridW - 1 - MARGIN - span];
    const centre = lo > hi ? (gridW - 1) / 2 : clamp(middle, lo, hi);
    const row: Span[] = [];
    for (let k = 0; k < roads; k++) {
      const inside = k > 0 && k < roads - 1;
      const c = centre + (k - (roads - 1) / 2) * apart + (inside ? weaves * weave * Math.sin(2 * Math.PI * inner) * parted : 0);
      let left = Math.round(c - across / 2 + 0.5 + bights * winds[2 * k](i) * parted);
      let right = Math.round(c + across / 2 - 0.5 + bights * winds[2 * k + 1](i) * parted);
      const short = Math.min(least, Math.round(across)) - (right - left + 1);
      if (short > 0) {
        left -= Math.ceil(short / 2);
        right += Math.floor(short / 2);
      }
      if (before) {
        left = Math.min(left, before[k].right - MIN_OVERLAP + 1);
        right = Math.max(right, before[k].left + MIN_OVERLAP - 1);
      }
      row.push({ y, left: Math.max(MARGIN, left), right: Math.min(gridW - 1 - MARGIN, right) });
    }
    for (let k = 0; k + 1 < roads; k++) {
      if (near > 0) keepIsland(row[k], row[k + 1], islands[k][islands[k].length - 1], near > partRows * 0.6);
      else row[k].right = Math.max(row[k].right, row[k + 1].left - 1);
    }
    for (const { left, right } of row) for (let x = left; x <= right; x++) walkable[y][x] = true;
    for (let k = 0; k + 1 < roads; k++) if (row[k + 1].left - row[k].right > 1) islands[k].push({ y, left: row[k].right + 1, right: row[k + 1].left - 1 });
    before = row;
  }
  return { islands };
}

// Holds the island between two roads in one piece: from where it has opened it is two
// tiles wide at least, and each row of it touches the one before. The roads give way.
function keepIsland(west: Span, east: Span, before: Span | undefined, opened: boolean) {
  if (opened && east.left - west.right < 3) {
    const middle = Math.floor((west.right + east.left) / 2);
    west.right = middle - 1;
    east.left = middle + 2;
  }
  if (before?.y !== west.y + 1) return;
  if (east.left - west.right < 2) return;
  west.right = Math.min(west.right, before.right - 1);
  east.left = Math.max(east.left, before.left + 1);
}

// The least an island measures, in tiles at Meso, for the ways past it to be two roads.
const ISLAND_ROWS = 6.5;
const ISLAND_COLS = 2.5;
// The most of the way that one can walk with the up key held.
const MOST_STRAIGHT = 0.6;

// Whether every island stands in the finished ground whole and large enough, with a road
// all the way round it. The banks wind and the passes shape both ends, so now and then an
// island comes out small, or joined to the land beside the roads, or leaves a strip of
// ground that runs straight past all of them, and the map is then rolled again.
export function partsWell({ walkable, start, goal }: GeneratedMap, forks: Fork[], scale: WorldScale): boolean {
  const gridW = walkable[0].length;
  for (let x = 0; x < gridW; x++) {
    let run = 0;
    for (let y = goal.y; y <= start.y; y++) if ((run = walkable[y][x] ? run + 1 : 0) > MOST_STRAIGHT * (start.y - goal.y)) return false;
  }
  const { tiles, w, at } = flatGround(walkable, gridW, walkable.length);
  const around = [1, -1, w, -w, w + 1, w - 1, 1 - w, -w - 1];
  return forks.every(({ islands }) =>
    islands.every((spans) => {
      if (!spans.length) return false;
      const { y, left, right } = spans[spans.length >> 1];
      const first = at((left + right) >> 1, y);
      if (tiles[first] !== 0) return false;
      const piece = [first];
      const seen = new Set(piece);
      const across = new Map<number, number>();
      for (let k = 0; k < piece.length; k++) {
        const row = Math.floor(piece[k] / w);
        across.set(row, (across.get(row) ?? 0) + 1);
        for (const step of around) {
          const n = piece[k] + step;
          if (tiles[n] === 2) return false;
          if (tiles[n] !== 0 || seen.has(n)) continue;
          seen.add(n);
          piece.push(n);
        }
      }
      return across.size >= ISLAND_ROWS * scale.factor && Math.max(...across.values()) >= ISLAND_COLS * scale.factor;
    })
  );
}
