// World 6 (classical magnetism, magnons): a coast walked north, with the two
// halves of the topic standing either side of the beach. To the right, the
// sea: the ordered medium, with spin waves running down it as swells whose
// crests and troughs carry the two signs of the transverse spin, light and dark blue
// (scenes/overworld/terrain/materials/coast.ts). To the left, the rock: an
// antiferromagnet drawn as a checkerboard of two greys, one per sublattice,
// broken every so often by a domain wall where the checkerboard slips by one
// square.
//
// The beach is the only footing. The sea and the rock each have a shore of
// their own: the water comes in and goes out in wide coves, and the foot of the
// rock is broken into short points and gullies. The coast slants across the map, and long
// lagoons of the same sea lie in the beach along it, two abreast, so that the beach is parted
// into strands of sand that run side by side and come together at the ends of the lagoons. No
// two lagoons are alike, and none ends beside the next, with the two-tile clearance every
// feature keeps.
//
// Which side is which is written into `regionColor`: every tile seaward of
// the beach carries SEA_TINT, every tile landward of it carries none, and
// materials/coast.ts reads that back to decide what to draw on the tile. The
// rule is settled against the *finished* grid (finishWorld6Map, this shape's
// `finish`, run by mapgen.ts after the shared headlands and passes), so
// whatever those passes block on the sea side of the beach -- the pass's own
// flank, the cove at the guardian's row -- is water rather than rock: right of the
// walkable ground there is only the sea. The lateral margins repeat each row's
// outermost tile, so the sea runs to the right-hand horizon and the rock to
// the left-hand one.

import { Roads, keepsRoads, longestStraight } from './roads';
import {
  GeneratedMap,
  GroundBand,
  GridPoint,
  MIN_SEGMENT_WIDTH,
  WorldScale,
  clamp,
  flatGround,
  groundBands,
  landmarkOnRow,
  makeColorGrid,
  makeGrid,
  meander,
  paintBands,
  placeIsland,
  roomFor,
  streakIsland,
} from './shared';

// The tint every sea tile carries. Blended into the tile's own fill by the
// paint pass, so open water reads as water even past the range the accent
// pass draws waves at, and read back unblended by materials/coast.ts to tell
// the sea from the rock.
export const SEA_TINT = 0x0e3263;

export function isSeaTint(tint: number | null): boolean {
  return tint === SEA_TINT;
}

const BEACH_WIDTH = 25;
// Three strands and two lagoons have to lie side by side on it, on the smallest map too.
const BEACH_LEAST = 20;
// How far the coast slants to one side over the length of the map, and how far it bows.
const SLANT_MIN = 7;
const SLANT_MAX = 11;
const BOW = 4;
// The rock is a nearly straight wall and the sea comes in and goes out in wide bays, so the
// beach opens at once from the pass along the rock, and slowly along the water. The guardian
// stands nearer to the rock, at this share of the beach, and the sea reaches in to it.
const ROCK = { bends: 0.15, bights: 0.5 };
const WATER = { bends: 1.5, bights: 0.9 };
const ENDS: GeneratedMap['ends'] = { over: [0.6, 1.5], curve: [0.4, 1] };
const GUARDIAN_ACROSS = 0.36;
// The lagoons of each half: which of the two lines along the beach one lies on, a landward and
// a seaward one, how far off the middle of the beach that is, and its length as a share of the
// half.
const LINE_OFF = 4.3;
const LAGOONS = [
  { line: 1, from: 0.58, to: 0.72 },
  { line: -1, from: 0.32, to: 0.44 },
  { line: -1, from: 0.24, to: 0.34 },
];
const LAGOON_HALF_MIN = 1;
const LAGOON_HALF_MAX = 1.7;
// How many times the lagoons are laid until no straight way is left between them.
const LAYINGS = 12;
const ROADS: Roads = { least: { rows: 5, cols: 1.8 }, islands: 1, straight: 0.72 };

export function generateWorld6Map(gridW: number, gridH: number, start: GridPoint, scale: WorldScale): GeneratedMap {
  const goalY = 1;
  const bands = groundBands(gridW, start, goalY, {
    width: () => Math.max(BEACH_LEAST, BEACH_WIDTH * scale.factor),
    scale,
    sway: 0.5,
    left: ROCK,
    right: WATER,
  });
  const slant = (Math.random() < 0.5 ? -1 : 1) * (SLANT_MIN + (SLANT_MAX - SLANT_MIN) * Math.random()) * scale.factor;
  const bow = BOW * scale.factor * (2 * Math.random() - 1);
  bands.forEach((band, i) => {
    const t = i / (bands.length - 1);
    const aside = Math.round(slant * (t - 0.5) + bow * (Math.sin(Math.PI * t) - 0.6));
    band.left = clamp(band.left + aside, 1, gridW - 2);
    band.right = clamp(band.right + aside, 1, gridW - 2);
  });
  const walkable = makeGrid(gridW, gridH);
  paintBands(walkable, bands);
  const midY = Math.round(start.y - (start.y - goalY) * (0.46 + 0.08 * Math.random()));
  const across = bands[start.y - midY];

  return {
    walkable,
    start,
    goal: { x: landmarkOnRow(walkable, gridW, goalY)!, y: goalY },
    mid: { x: Math.round(across.left + GUARDIAN_ACROSS * (across.right - across.left)), y: midY },
    regionColor: makeColorGrid(gridW, gridH),
    biomeOverride: makeColorGrid(gridW, gridH),
    featureCores: [],
    ends: ENDS,
    punch: (map) => leaveLagoons(map, scale, bands),
    finish: (map) => finishWorld6Map(map) && isRockStraight(map, scale) && keepsRoads(map, scale, ROADS),
  };
}

// Whether the shore along the rock is the straight one, but for the slant of the whole coast: it winds
// no more than ROCK_WINDS times as much as the water, or by less than a tile. On the smallest map
// a bay of the sea can be a tile or two, and nothing is asked there.
const ROCK_WINDS = 1.6;
function isRockStraight({ walkable, start, mid, goal }: GeneratedMap, scale: WorldScale): boolean {
  const f = scale.factor;
  if (f < 1) return true;
  const rows: number[] = [];
  for (let y = Math.floor(goal.y + 9 * f) + 1; y < start.y - 6 * f; y++) if (Math.abs(y - mid.y) > 6 * f) rows.push(y);
  const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;
  const winding = (edge: (y: number) => number) => {
    const [y0, x0] = [mean(rows), mean(rows.map(edge))];
    const slant = mean(rows.map((y) => (y - y0) * (edge(y) - x0))) / mean(rows.map((y) => (y - y0) ** 2));
    return Math.sqrt(mean(rows.map((y) => (edge(y) - x0 - slant * (y - y0)) ** 2)));
  };
  return winding((y) => walkable[y].indexOf(true)) <= Math.max(1, ROCK_WINDS * winding((y) => walkable[y].lastIndexOf(true)));
}

// A lagoon is the sea lying in the beach: its tiles carry the sea's tint, so the
// same waves run through it. The two lines change sides past the guardian, so that the long
// lagoon of one half lies toward the sea and that of the other toward the rock.
function leaveLagoons(map: GeneratedMap, scale: WorldScale, bands: GroundBand[]): boolean {
  const { walkable } = map;
  for (let i = 0; i < LAYINGS; i++) {
    const beach = { ...map, walkable: walkable.map((row) => row.slice()) };
    const sea = layLagoons(beach, scale, bands);
    if (!sea || longestStraight(beach) > ROADS.straight) continue;
    beach.walkable.forEach((row, y) => (walkable[y] = row));
    for (const { x, y } of sea) map.regionColor[y][x] = SEA_TINT;
    return true;
  }
  return false;
}

// Their tiles, or null where a long one found no room.
function layLagoons(map: GeneratedMap, scale: WorldScale, bands: GroundBand[]): GridPoint[] | null {
  const { start, goal, mid } = map;
  const sea: GridPoint[] = [];
  const room = roomFor(map, scale, scale.tiles(1, MIN_SEGMENT_WIDTH));
  const middle = (y: number) => (bands[start.y - y].left + bands[start.y - y].right) / 2;
  const seaward = Math.random() < 0.5 ? 1 : -1;
  for (const [k, [top, bottom]] of [[mid.y, start.y], [goal.y, mid.y]].entries()) {
    for (const { line, from, to } of LAGOONS) {
      const off = line * seaward * (k ? -1 : 1) * LINE_OFF * scale.factor;
      const near = (x: number, y: number) => y > top && y < bottom && Math.abs(x - middle(y) - off) <= 1.6 * scale.factor;
      const length = (from + (to - from) * Math.random()) * (bottom - top);
      const thick = (LAGOON_HALF_MIN + (LAGOON_HALF_MAX - LAGOON_HALF_MIN) * Math.random()) * scale.factor;
      // One that finds no room is a shorter one, and only the long one has to be there.
      const laid = [1, 0.85, 0.7].some((part) => {
        const at = Math.round((top + bottom) / 2);
        const reach = Math.floor((length * part) / 2);
        // It lies along the coast as that runs there.
        const turn = Math.atan2(-2 * reach, middle(at - reach) - middle(at + reach));
        const swell = meander(1, 0.8);
        const tiles = streakIsland(length * part, turn, 0.05 * length, (t) => thick * (1 + 0.35 * swell(t)) * Math.min(1, 0.5 + 4 * Math.min(t, 1 - t)));
        const place = placeIsland(room, tiles, near);
        if (place) for (const t of tiles) sea.push({ x: place.x + t.x, y: place.y + t.y });
        return place !== null;
      });
      if (!laid && line === 1) return null;
    }
  }
  return sea;
}

// Settles the sea against the finished grid. The ground from the start to the
// goal parts the impassable tiles beside it in two, so the sea is all of them
// that can be reached from the right-hand edge without crossing it, coves and
// all, and the rest is rock; the lagoons inside the beach keep the tint they were
// punched with. The rows beyond the goal and behind the start, where the two
// would meet around the end of the ground, take the nearest row's edges, so the
// coast runs unbroken to the grid's ends.
function finishWorld6Map({ walkable, regionColor, start, goal }: GeneratedMap): boolean {
  const gridH = walkable.length;
  const gridW = walkable[0].length;
  const { tiles, w, at } = flatGround(walkable, gridW, gridH);
  const [first, last] = [at(0, goal.y), at(gridW, start.y)];
  const sea = new Uint8Array(tiles.length);
  const stack: number[] = [];
  const reach = (i: number) => {
    if (i < first || i >= last || tiles[i] !== 0 || sea[i]) return;
    sea[i] = 1;
    stack.push(i);
  };
  for (let y = goal.y; y <= start.y; y++) reach(at(gridW - 1, y));
  while (stack.length) {
    const i = stack.pop()!;
    for (let k = -1; k <= 1; k++) {
      reach(i - w + k);
      reach(i + k);
      reach(i + w + k);
    }
  }
  for (let y = 0; y < gridH; y++) {
    const shore = walkable[y].includes(true) ? walkable[y] : walkable[clamp(y, goal.y, start.y)];
    const edge = shore.lastIndexOf(true);
    for (let x = 0; x < gridW; x++) if (sea[at(x, y)] || x > edge) regionColor[y][x] = SEA_TINT;
  }
  return true;
}
