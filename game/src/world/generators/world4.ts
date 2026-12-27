// World 4 (Landau levels, quantum Hall effect): a Hofstadter-butterfly-
// inspired self-similar structure -- a wide main road (the field-swept trunk)
// sprouts a mirrored pair of side branches at intervals, each of which itself
// sprouts a smaller pair perpendicular to it near its end, and so on for a few
// scales, every level's length and width shrinking from its parent by the same
// fixed ratios -- a fractal, roughly mirror-symmetric structure layered on the
// trunk, echoing how the butterfly's own spectrum repeats a self-similar pattern
// across scales.
//
// The pattern is the physics and the ground is a flood plain: each limb is high
// ground standing out of the water, thick where it leaves its parent and thinner
// toward its rounded end, bending a little as it goes, and the trunk's shores
// wind like any other. So the mirror holds for the branching and not for the
// outline.

import {
  GeneratedMap,
  GridPoint,
  MIN_SEGMENT_WIDTH,
  WorldScale,
  clamp,
  groundBands,
  landmarkOnRow,
  makeColorGrid,
  makeGrid,
  meander,
  paintBands,
} from './shared';

const TRUNK_WIDTH = 6.5;
const BRANCH_LENGTH = 9.8;
const BRANCH_WIDTH = 4.7;
const LENGTH_RATIO = 0.47;
const WIDTH_RATIO = 0.6;
const MAX_DEPTH = 3;
// Where along a limb its own pair leaves it, and the width left at its end.
const FORK_AT = 0.72;
const TIP = 0.72;
// How far a limb bends off its line, as a part of its length.
const BEND = 0.11;
// Rows of trunk per branch point, before the count is clamped -- how often
// the structure sprouts, so it scales with the world and the number of
// branch points stays in the same band at every size.
const BRANCH_SPACING_ROWS = 9;

// One limb from `root`, straight along `dir` but for its bend, and the smaller
// pair across it. The recursion ends at invariant A's 2-tile floor, which is
// about what a single spawn can cork rather than about how big the world is. A
// bigger world therefore resolves one more level of the butterfly before hitting
// it, which is the right way round for a self-similar spectrum.
function growLimb(walkable: boolean[][], root: GridPoint, dir: GridPoint, length: number, width: number, depth: number) {
  if (depth <= 0 || width < MIN_SEGMENT_WIDTH || length < 2) return;
  const bend = meander(length, length * 1.6);
  const at = (d: number): GridPoint => {
    const off = BEND * length * (bend(d) - bend(0)) * Math.min(1, d / width);
    return { x: root.x + dir.x * d + dir.y * off, y: root.y + dir.y * d + dir.x * off };
  };
  for (let d = 0; d <= length; d += 0.5) {
    const c = at(d);
    const r = (width / 2) * (1 - (1 - TIP) * (d / length));
    for (let y = Math.ceil(c.y - r); y <= c.y + r; y++) {
      for (let x = Math.ceil(c.x - r); x <= c.x + r; x++) {
        if (walkable[y]?.[x] === false && Math.hypot(x - c.x, y - c.y) <= r) walkable[y][x] = true;
      }
    }
  }
  const fork = at(length * FORK_AT);
  for (const side of [-1, 1]) {
    growLimb(walkable, fork, { x: dir.y * side, y: dir.x * side }, length * LENGTH_RATIO, width * WIDTH_RATIO, depth - 1);
  }
}

export function generateWorld4Map(gridW: number, gridH: number, start: GridPoint, scale: WorldScale): GeneratedMap {
  const goalY = 1;
  const bands = groundBands(gridW, start, goalY, { width: () => TRUNK_WIDTH * scale.factor, sway: 1.8, scale, left: { bends: 0.5, bights: 0.9 }, right: { bends: 0.5, bights: 0.9 } });
  const walkable = makeGrid(gridW, gridH);
  paintBands(walkable, bands);

  // An even number of branch points, so that the guardian stands on bare trunk
  // halfway between two of them.
  const branchPoints = clamp(2 * Math.round(bands.length / scale.tiles(BRANCH_SPACING_ROWS) / 2), 4, 6);
  const ends = scale.tiles(6);
  const spacing = (bands.length - 2 * ends) / (branchPoints - 1);
  for (let i = 0; i < branchPoints; i++) {
    const band = bands[clamp(Math.round(ends + i * spacing + (Math.random() - 0.5) * 2 * scale.factor), 0, bands.length - 1)];
    const root = { x: (band.left + band.right) / 2, y: band.y };
    // The two of a pair are the same size, and one pair differs from the next.
    const size = scale.factor * (0.85 + 0.3 * Math.random());
    for (const side of [-1, 1]) growLimb(walkable, root, { x: side, y: 0 }, BRANCH_LENGTH * size, BRANCH_WIDTH * size, MAX_DEPTH);
  }
  // The ground keeps to the rows between the two passes.
  walkable.forEach((row, y) => (y < goalY || y > start.y) && row.fill(false));

  const midBand = bands[Math.floor(bands.length / 2)];
  return {
    walkable,
    start,
    goal: { x: landmarkOnRow(walkable, gridW, goalY)!, y: goalY },
    mid: { x: Math.round((midBand.left + midBand.right) / 2), y: midBand.y },
    regionColor: makeColorGrid(gridW, gridH),
    biomeOverride: makeColorGrid(gridW, gridH),
    featureCores: [],
  };
}
