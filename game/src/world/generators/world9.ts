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
//  - **Vacancy**: a hole punched clean out of the plain, molten crust in the
//    gap where the lattice is missing. This one the player has to walk
//    around, which is the difference between a site occupied wrongly and a
//    site not occupied at all.
//
// Both are counts held fixed across world sizes while their radii scale, so
// the defect concentration the player walks through is the same in a Nano
// world as in a Macro one -- which is what makes them defects in a material
// rather than a decoration sprinkled per tile.

import {
  GeneratedMap,
  GridPoint,
  MIN_SEGMENT_WIDTH,
  WorldScale,
  blobIsland,
  groundBands,
  landmarkOnRow,
  makeColorGrid,
  makeGrid,
  paintBands,
  placeIsland,
  roomFor,
} from './shared';

const FIELD_WIDTH = 17.6;
// The plain's edge is a torn one: more short bights than other shores have.
const EDGE = { bends: 0.9, bights: 1.4 };
const PATCH_COUNT_MIN = 3;
const PATCH_COUNT_MAX = 6;
const PATCH_RADIUS_MIN = 2;
const PATCH_RADIUS_MAX = 4;
const VACANCY_COUNT_MIN = 3;
const VACANCY_COUNT_MAX = 5;
const VACANCY_RADIUS_MIN = 1.7;
const VACANCY_RADIUS_MAX = 3.2;
const STRETCH_MAX = 1.7;
const SOURCE_WORLDS = [1, 2, 3, 4, 5, 6, 7, 8];

export function generateWorld9Map(gridW: number, gridH: number, start: GridPoint, scale: WorldScale): GeneratedMap {
  const goalY = 1;
  const bands = groundBands(gridW, start, goalY, { width: () => FIELD_WIDTH * scale.factor, scale, left: EDGE, right: EDGE });
  const walkable = makeGrid(gridW, gridH);
  paintBands(walkable, bands);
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

  // Vacancies, wherever in the plain there is room for one and its way around.
  // The plain always carries at least one: when none of the count finds room, the
  // smallest there is gets a last try, and a plain too narrow even for that is
  // rolled again.
  const punch = (map: GeneratedMap): boolean => {
    const room = roomFor(map.walkable, scale.tiles(1, MIN_SEGMENT_WIDTH));
    const vacate = (tiles: GridPoint[]) => placeIsland(room, tiles, () => true) !== null;
    let vacancies = 0;
    for (let v = count(VACANCY_COUNT_MIN, VACANCY_COUNT_MAX); v > 0; v--) if (vacate(blob(VACANCY_RADIUS_MIN, VACANCY_RADIUS_MAX).tiles)) vacancies++;
    return vacancies > 0 || vacate(blob(1, 1).tiles);
  };

  return {
    walkable,
    start,
    goal: { x: landmarkOnRow(walkable, gridW, goalY)!, y: goalY },
    mid: { x: landmarkOnRow(walkable, gridW, midY)!, y: midY },
    regionColor: makeColorGrid(gridW, gridH),
    biomeOverride,
    featureCores: [],
    punch,
  };
}
