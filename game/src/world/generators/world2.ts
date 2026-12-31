// World 2 (Bloch's theorem, tight-binding, periodicity): open sand with the
// lattice standing in it. The palms are impassable tiles on a strictly periodic
// lattice, so the player walks *through* a periodic array of scatterers rather
// than along a path drawn beside one. That is what tight-binding motion is, and
// it is why this world's ground can be open without giving up its physics.
//
// The lattice carries a two-atom basis across the map: each cell holds a pair
// of palms with a narrow aisle between them and a wide one through to the next
// pair -- the short and long bonds of a dimerized chain, walkable instead of
// drawn. Along the map it is a simple period, so the basis reads on the one
// axis the player can see across.
//
// The roads are lattice directions as well. Thickets of the same grove stand on
// a superlattice, a lattice whose two vectors are whole numbers of cells, and
// the lanes between them run along those two vectors, aslant to both sides. A
// thicket is a rhombus with its sides along them, every one the same, or two
// that have grown together over the lane between them. So a road goes straight
// for some cells, turns sharply where two lanes cross, and parts there, and at
// every crossing stands the same pair of palms. The outer edge of the sand
// follows the same directions, a zigzag, and beyond it the grove goes on in
// the same rows (scenes/overworld/terrain/materials/palms.ts).
//
// What varies per visit is which sites of the superlattice carry a thicket,
// which are left open with the palms of the lattice in them, which belong to
// the grove outside, how steep the lanes are, and where in the crystal the
// player entered. A perfect crystal is the same everywhere, and translating it
// by a lattice vector is the exact symmetry this world is named for. No palm is
// ever off its site, and no thicket off its own.

import { Roads, keepsRoads } from './roads';
import {
  GeneratedMap,
  GridPoint,
  WorldScale,
  clamp,
  closeNotches,
  inGlade,
  makeColorGrid,
  makeGrid,
  meander,
  punchIslands,
  roomFor,
} from './shared';

// The unit cell, and the one geometry here the world-size setting leaves alone
// (with World 6's magnon wavelength). A lattice constant is a length of the
// material, not of the map: a bigger crystal is more unit cells, not stretched
// ones. So a Macro world simply holds more palms across the same aisles.
const CELL_WIDTH = 8; // one unit cell across the map
const BASIS_OFFSET = 3; // the cell's second atom -- aisles of 2 and 4 tiles
const ROW_PERIOD = 3; // lattice rows along the map

// The vectors of the superlattice, (A, B) and (-A, B), in cells and in rows of
// the lattice at Meso: whole numbers of them at every size, and one of two
// lengths along the map, which is how steep the lanes are.
const SUPER_CELLS = 1;
const SUPER_ROWS = [2, 3];
// How far a thicket reaches from its site, as a part of the way to where it
// would touch the next one. At this size a crossing of two lanes holds one pair
// of palms with an aisle all round it.
const THICKET_REACH = 0.49;
// The width of the lane round the outermost of them, across it.
const RIM_WIDTH = 4.6;
const RIM_LEAST = 4.2;
// How far the edge of the sand wanders off the lattice direction, in tiles.
const EDGE_WANDER = 0.4;
// How likely a site is a thicket, and how likely two that are neighbours have
// grown together over the lane between them.
const THICKET = 0.82;
const GROWN_TOGETHER = 0.16;
// How likely an outermost site belongs to the sand and not to the grove outside.
// The smallest map needs them all.
const SAND = 0.75;
const ENDS: GeneratedMap['ends'] = { over: [0.7, 0.7], curve: [0.8, 0.8] };
const HEADLANDS = 0.35;

// The tiles around the entrance stay clear so the player never arrives inside
// the lattice.
const LANDMARK_CLEARANCE = 3;
// How many times the thickets are chosen until no straight way is left between them.
const CHOICES = 14;
const ROADS: Roads = { least: { rows: 3.5, cols: 4 }, islands: 1, straight: 0.72, pocket: 6 };

// A site of the superlattice around the guardian's.
interface Site {
  k: number;
  l: number;
  x: number;
  y: number;
}

// `together` is how likely two neighbours have grown together, for World 10 to leave out.
export function generateWorld2Map(gridW: number, gridH: number, start: GridPoint, scale: WorldScale, together = GROWN_TOGETHER): GeneratedMap {
  const f = scale.factor;
  const goalY = 1;
  const walkable = makeGrid(gridW, gridH);

  const middle = (gridW - 1) / 2;
  const phaseY = Math.floor(Math.random() * ROW_PERIOD);
  const a = CELL_WIDTH * Math.max(1, Math.round(SUPER_CELLS * f));
  const b = ROW_PERIOD * Math.max(2, Math.round(SUPER_ROWS[Math.floor(Math.random() * SUPER_ROWS.length)] * f));

  // The guardian stands on a site of the superlattice that carries no thicket, up to half a
  // cell of it from the middle of the map. The smallest map has room for one column of
  // thickets on either side of the way and not for two, so there it is half a cell.
  const aside = (a / 2) * (f < 1 ? 0.75 + 0.25 * Math.random() : 1.1 * Math.random());
  const mid = { x: Math.round(middle + (Math.random() < 0.5 ? -aside : aside)), y: midRow(start.y, goalY, phaseY) };
  // Which part of the crystal this visit walks into. A pair of palms stands about a site.
  const phaseX = (mid.x - 1 + 4 * CELL_WIDTH * gridW) % CELL_WIDTH;

  // Lengths are in the norm in which a cell of the superlattice is the set of tiles up to 1
  // from its site, and `across` is half the way from one site to the next, across a lane.
  const across = (a * b) / Math.hypot(a, b);
  const inCell = (x: number, y: number) => Math.abs(x) / a + Math.abs(y) / b;
  const lane = Math.max(RIM_LEAST, RIM_WIDTH * f);
  const rim = THICKET_REACH + lane / across;

  const all: Site[] = [];
  const rows = Math.ceil((start.y - goalY) / b);
  for (let l = -rows; l <= rows; l++) {
    const y = mid.y + l * b;
    if (y < goalY || y > start.y) continue;
    for (const k of [-2, -1, 0, 1, 2]) {
      const x = mid.x + k * a;
      if ((k + l) % 2 === 0 && Math.abs(x - middle) + THICKET_REACH * a + 0.8 * lane <= middle) all.push({ k, l, x, y });
    }
  }
  // Only an outermost site can belong to the grove outside, and one of a row at most: no other of
  // its side stands farther out in the rows next to it, and its row has another.
  const outside = new Set<number>();
  const sites = all.filter((site) => {
    const out = Math.sign(site.x - middle) * site.k;
    const inner = all.some((other) => Math.abs(other.l - site.l) === 1 && Math.sign(site.x - middle) * other.k > out);
    const lone = !all.some((other) => other !== site && other.l === site.l);
    if (inner || lone || f < 1 || outside.has(site.l) || Math.random() < SAND) return true;
    outside.add(site.l);
    return false;
  });
  const edges = [meander(gridH, 9 * f), meander(gridH, 9 * f)];
  for (const { x, y } of sites) {
    for (let ty = Math.max(goalY, Math.ceil(y - rim * b)); ty <= Math.min(start.y, y + rim * b); ty++) {
      for (let tx = Math.max(1, Math.ceil(x - rim * a)); tx <= Math.min(gridW - 2, x + rim * a); tx++) {
        const wander = (EDGE_WANDER * f * edges[+(tx > x)](ty)) / across;
        if (inCell(tx - x, ty - y) <= rim + wander) walkable[ty][tx] = true;
      }
    }
  }

  // The lattice stands in the finished ground, so the thickets and the palms
  // keep clear of the shores of the two passes and of the guardian's clearing.
  // A thicket stands whole or not at all.
  const rhombus = (x: number, y: number) => {
    const tiles: number[] = [];
    for (let ty = Math.ceil(y - THICKET_REACH * b); ty <= y + THICKET_REACH * b; ty++) {
      for (let tx = Math.ceil(x - THICKET_REACH * a); tx <= x + THICKET_REACH * a; tx++) if (inCell(tx - x, ty - y) <= THICKET_REACH) tiles.push(ty * gridW + tx);
    }
    return tiles;
  };
  const thickets = (free: Uint8Array): Uint8Array => {
    const held = new Uint8Array(gridW * gridH);
    const grow = (tiles: number[]) => tiles.every((i) => free[i]) && tiles.forEach((i) => (held[i] = 1));
    const grown = sites.filter(({ k, l, x, y }) => (k || l) && Math.random() < THICKET && grow(rhombus(x, y)) !== false);
    const alone = new Set(grown);
    for (const one of grown) {
      const other = [...alone].find(({ k, l }) => Math.abs(one.k - k) === 1 && l - one.l === 1);
      if (!other || !alone.has(one) || Math.random() >= 2 * together) continue;
      const between = Array.from({ length: b - 1 }, (_, i) => rhombus(one.x + ((other.x - one.x) * (i + 1)) / b, one.y + i + 1)).flat();
      if (grow(between) === false) continue;
      alone.delete(one);
      alone.delete(other);
    }
    closeNotches(held, gridW);
    return held;
  };
  const punch = (map: GeneratedMap): boolean => {
    const { free } = roomFor(map, scale, scale.tiles(2));
    let ground = null;
    for (let i = 0; i < CHOICES && !ground; i++) {
      const held = thickets(free);
      const open = map.walkable.map((row, y) => row.map((on, x) => on && !held[y * gridW + x]));
      if (keepsRoads({ ...map, walkable: open }, scale, ROADS)) ground = open;
    }
    if (!ground) return false;
    ground.forEach((row, y) => (map.walkable[y] = row));

    const bases: GridPoint[][] = [];
    for (let y = goalY + phaseY; y <= start.y; y += ROW_PERIOD) {
      // Every palm is one tile, so a candidate is a one-tile island; the
      // shared pass is what keeps the aisles between them walkable and drops
      // the ones the sand had no room for.
      for (let cell = -CELL_WIDTH; cell < gridW; cell += CELL_WIDTH) {
        for (const offset of [0, BASIS_OFFSET]) {
          const x = cell + ((phaseX + offset) % CELL_WIDTH);
          if (x < 0 || x >= gridW) continue;
          if (Math.abs(x - start.x) <= LANDMARK_CLEARANCE && Math.abs(y - start.y) <= LANDMARK_CLEARANCE) continue;
          if (inGlade(mid, scale, x, y, 1)) continue;
          bases.push([{ x, y }]);
        }
      }
    }
    // A base is one tile, so its feature has no reach beyond it.
    map.featureCores = punchIslands(map.walkable, gridW, gridH, bases).map((core) => ({ ...core, radius: 0 }));
    // Both atoms of the cell have to stand somewhere.
    return new Set(map.featureCores.map((core) => core.x % CELL_WIDTH)).size === 2;
  };

  return {
    walkable,
    start,
    goal: { x: clamp(landmarkColumn(sites, mid, middle), 2, gridW - 3), y: goalY },
    mid,
    regionColor: makeColorGrid(gridW, gridH),
    biomeOverride: makeColorGrid(gridW, gridH),
    featureCores: [],
    ends: ENDS,
    headlands: HEADLANDS,
    punch,
    finish: (map) => keepsRoads(map, scale, ROADS),
  };
}

// The pass lies about over the last of the sites.
function landmarkColumn(sites: Site[], mid: GridPoint, middle: number): number {
  const last = Math.min(...sites.map(({ l }) => l));
  const over = sites.filter(({ l }) => l === last);
  return Math.round((over.reduce((sum, { x }) => sum + x, 0) / over.length + mid.x + middle) / 3);
}

// The lattice row nearest to halfway along the map. The guardian's clearing takes
// the place of that one row of palms, and the rows before and after it stand
// a whole period away.
function midRow(startY: number, goalY: number, phaseY: number): number {
  const halfway = startY - (startY - goalY) * (0.46 + 0.08 * Math.random());
  return goalY + phaseY + ROW_PERIOD * Math.round((halfway - goalY - phaseY) / ROW_PERIOD);
}
