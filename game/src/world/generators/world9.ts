// World 9 (excitations and defects): a wide plain of scorched clay carrying
// two kinds of defect, which is what this world's topic actually is -- a
// defect is a local disturbance in an otherwise good crystal, so the sample
// has to be mostly good crystal for one to read as a defect at all.
//
//  - **Substitutional**: a patch rendered with one of worlds 1-8's own biome
//    look (art/biomes.ts) instead of this world's, so several patches in the
//    same map read as different defect *types* rather than one borrowed look.
//    It changes nothing about the shape -- the wrong atom sits on the right
//    site, and the player walks over it.
//  - **Vacancies**, gathered into rows: holes punched clean out of the plain, molten
//    crust in the gap where the lattice is missing. This one the player has to walk
//    around, which is the difference between a site occupied wrongly and a
//    site not occupied at all. In a real crystal vacancies often line up along one direction
//    of the lattice, and all the rows of a sample then point the same way, so the streams
//    of lava here all lean alike. They are broken, and one crosses through their gaps.
//
// The counts are held fixed across world sizes while the lengths scale, so
// the defect concentration the player walks through is the same in a Nano
// world as in a Macro one -- which is what makes them defects in a material
// rather than a decoration sprinkled per tile. The plain itself ends in jags, like
// a crust that broke off.

import { Roads, keepsRoads } from './roads';
import {
  GeneratedMap,
  GridPoint,
  MIN_SEGMENT_WIDTH,
  WorldScale,
  blobIsland,
  clamp,
  cutBay,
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

const FIELD_WIDTH = 32;
// The plain's edge is a broken one: straight pieces of some rows, from one point to the next,
// that stand out from its mean line by up to so many tiles.
const EDGE = { bends: 0.4, bights: 0 };
const JAG_OUT = 1.6;
const JAG_IN = 1.6;
const JAG_ROWS_MIN = 2;
const JAG_ROWS_MAX = 7;
// Lava comes in from both sides as well, along the same direction as the streams, and leaves
// slanted spurs of the plain between: how many rows from one gulf to the next, how long and
// how thick they are at the shore.
const GULF_ROWS_MIN = 8;
const GULF_ROWS_MAX = 12;
const GULF_LENGTH_MIN = 8;
const GULF_LENGTH_MAX = 17;
const GULF_HALF = 2.1;
// The plain breaks off along that direction at both ends too: abruptly on one side of the
// pass and slowly on the other, and the other way round at the entrance.
const [BLUNT, SLOW] = [0.35, 1.7];
const HEADLANDS = 0.6;
const PATCH_COUNT_MIN = 5;
const PATCH_COUNT_MAX = 9;
const PATCH_RADIUS_MIN = 2;
const PATCH_RADIUS_MAX = 4;
// The rows of vacancies, from the longest to the shortest: the range of the length, and how many
// are offered to each half. Then half the thickness of one, and the angle at which they all lean
// against a row of the map.
const STREAMS = [
  { from: 10, to: 15, each: 1 },
  { from: 6, to: 9, each: 2 },
  { from: 3, to: 5, each: 3 },
];
const STREAM_HALF_MIN = 0.7;
const STREAM_HALF_MAX = 1.5;
const LEAN_MIN = 0.62;
const LEAN_MAX = 1;
const ROADS: Roads = { least: { rows: 3, cols: 2.5 }, islands: 1, straight: 0.72, pocket: 4 };
const STRETCH_MAX = 1.7;
const SOURCE_WORLDS = [1, 2, 3, 4, 5, 6, 7, 8];

export function generateWorld9Map(gridW: number, gridH: number, start: GridPoint, scale: WorldScale): GeneratedMap {
  const goalY = 1;
  const bands = groundBands(gridW, start, goalY, { width: () => FIELD_WIDTH * scale.factor, scale, left: EDGE, right: EDGE });
  const jags = [jagged(bands.length, scale), jagged(bands.length, scale)];
  bands.forEach((band, i) => {
    band.left = clamp(Math.round(band.left - jags[0](i)), 1, gridW - 2);
    band.right = clamp(Math.round(band.right + jags[1](i)), 1, gridW - 2);
  });
  const walkable = makeGrid(gridW, gridH);
  paintBands(walkable, bands);
  // The direction of the crystal along which its vacancies line up.
  const lean = (Math.random() < 0.5 ? -1 : 1) * (LEAN_MIN + (LEAN_MAX - LEAN_MIN) * Math.random());
  for (const side of [-1, 1]) {
    const f = scale.factor;
    for (let i = GULF_ROWS_MIN * f * (0.5 + 0.7 * Math.random()); i < bands.length - 4 * f; i += (GULF_ROWS_MIN + (GULF_ROWS_MAX - GULF_ROWS_MIN) * Math.random()) * f) {
      const { y, left, right } = bands[Math.round(i)];
      const length = (GULF_LENGTH_MIN + (GULF_LENGTH_MAX - GULF_LENGTH_MIN) * Math.random()) * f;
      cutBay(walkable, { x: side < 0 ? left : right, y }, streakIsland(length, lean, 0.04 * length, (t) => GULF_HALF * f * (side < 0 ? 1 - 0.75 * t : 0.25 + 0.75 * t)));
    }
  }
  const midY = Math.round(start.y - (start.y - goalY) * (0.46 + 0.08 * Math.random()));

  const biomeOverride = makeColorGrid(gridW, gridH);
  const count = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));
  const blob = (min: number, max: number) => blobIsland(Math.max(1, (min + (max - min) * Math.random()) * scale.factor), 1 + (STRETCH_MAX - 1) * Math.random(), Math.PI * Math.random());

  for (let p = count(PATCH_COUNT_MIN, PATCH_COUNT_MAX); p > 0; p--) {
    const { tiles } = blob(PATCH_RADIUS_MIN, PATCH_RADIUS_MAX);
    // Held whole on the near side of the goal row, which the ground past the
    // map's end repeats: a patch on it would run on to the horizon as a strip.
    const far = Math.min(...tiles.map((t) => t.y));
    const nearest = scale.tiles(3);
    const { y, left, right } = bands[nearest + Math.floor(Math.random() * Math.max(1, bands.length - 2 * nearest))];
    const cy = Math.max(y, goalY + 1 - far);
    const cx = left + Math.floor(Math.random() * (right - left + 1));
    const source = SOURCE_WORLDS[Math.floor(Math.random() * SOURCE_WORLDS.length)];
    for (const t of tiles) if (biomeOverride[cy + t.y]?.[cx + t.x] !== undefined) biomeOverride[cy + t.y][cx + t.x] = source;
  }

  // The streams, one long one in each half first and then the others wherever there is room.
  const punch = (map: GeneratedMap): boolean => {
    const { mid, goal } = map;
    const room = roomFor(map, scale, scale.tiles(1, MIN_SEGMENT_WIDTH));
    const between = (from: number, to: number) => from + (to - from) * Math.random();
    for (const [k, { from, to, each }] of STREAMS.entries()) {
      for (const [top, bottom] of [[mid.y, start.y], [goal.y, mid.y]]) {
        for (let i = 0; i < each; i++) {
          const length = between(from, to) * scale.factor;
          const thick = between(STREAM_HALF_MIN, STREAM_HALF_MAX) * scale.factor;
          // A stream swells and thins as it goes, and one that finds no room is a shorter one.
          const swell = meander(1, 0.7);
          const laid = [1, 0.8, 0.6].some((part) => placeIsland(room, streakIsland(length * part, lean, 0.06 * length, (t) => thick * (1 + 0.4 * swell(t)) * Math.min(1, 0.55 + 4 * Math.min(t, 1 - t))), (_, y) => y > top && y < bottom));
          if (!laid && k === 0) return false;
        }
      }
    }
    return true;
  };

  return {
    walkable,
    start,
    goal: { x: landmarkOnRow(walkable, gridW, goalY)!, y: goalY },
    mid: { x: landmarkOnRow(walkable, gridW, midY)!, y: midY },
    regionColor: makeColorGrid(gridW, gridH),
    biomeOverride,
    featureCores: [],
    ends: { over: lean < 0 ? [BLUNT, SLOW] : [SLOW, BLUNT], curve: [0.9, 0.9], turned: true },
    headlands: HEADLANDS,
    punch,
    finish: (map) => leansAlong(map, lean, scale) && keepsRoads(map, scale, ROADS),
  };
}

// Whether the ground on both sides of the guardian leans the way the streams do, or hardly at all: the
// sum of the correlations of x and y over its tiles. The jags of both edges and the gulfs can together
// turn it round, in one map of a few thousand. On the smallest map nothing is asked.
const AGAINST = 0.1;
function leansAlong({ walkable, start, mid, goal }: GeneratedMap, lean: number, { factor }: WorldScale): boolean {
  if (factor < 1) return true;
  const slant = (top: number, bottom: number) => {
    let [n, sx, sy, sxx, syy, sxy] = [0, 0, 0, 0, 0, 0];
    for (let y = top; y <= bottom; y++) {
      walkable[y].forEach((open, x) => {
        if (!open) return;
        n++;
        sx += x;
        sy += y;
        sxx += x * x;
        syy += y * y;
        sxy += x * y;
      });
    }
    return (sxy - (sx * sy) / n) / Math.sqrt((sxx - (sx * sx) / n) * (syy - (sy * sy) / n));
  };
  return Math.sign(lean) * (slant(goal.y + 3, mid.y - 2) + slant(mid.y + 2, start.y - 3)) >= -AGAINST;
}

// A broken edge: how far it stands out at each row, straight from one point to the next.
function jagged(rows: number, scale: WorldScale): (row: number) => number {
  const f = scale.factor;
  const points = [{ at: 0, out: 0 }];
  while (points[points.length - 1].at < rows) {
    points.push({ at: points[points.length - 1].at + (JAG_ROWS_MIN + (JAG_ROWS_MAX - JAG_ROWS_MIN) * Math.random()) * f, out: (-JAG_IN + (JAG_IN + JAG_OUT) * Math.random()) * f });
  }
  return (row) => {
    const k = Math.max(1, points.findIndex(({ at }) => at >= row));
    const [a, b] = [points[k - 1], points[k]];
    return a.out + ((b.out - a.out) * (row - a.at)) / (b.at - a.at);
  };
}
