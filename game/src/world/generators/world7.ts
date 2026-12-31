// World 7 (entanglement, tensor networks): a network of islands. Four or five
// lanes run the length of the world, each a chain of islands -- the tensors --
// with a bridge from every one to the next, and between neighbouring lanes there
// are rungs, more bridges, at most of the levels but not at all of them -- the
// bonds. It reads as an actual tensor-network diagram, not one path with dead-end
// spurs, and no two of its tensors are the same rock: the islands differ in size
// and outline and lie a little off the lattice of the diagram, and what is left
// between them is the canyon rather than a row of openings.
//
// A bridge is straight and as narrow as the ground may be, since that is how the
// canyon's material tells a natural arch from a table (terrain/materials/
// canyon.ts). So the islands are thrown about first, and each bridge is then laid
// where the two islands it joins still face each other.
//
// The network ends in one island at the start and one at the goal, and halfway it
// is a single island as well, the guardian's: there the whole network is
// compressed to one bond, which is this world's own gate flavor (DESIGN.md §2).

import { longestStraight, partings } from './roads';
import { GeneratedMap, GridPoint, MIN_SEGMENT_WIDTH, WorldScale, blobIsland, gladeWidth, clamp, makeColorGrid, makeGrid, shuffled } from './shared';

const LANE_SPACING_FOUR = 9.4;
const LANE_SPACING_FIVE = 7.9;
const LEVEL_SPACING = 6.6;
// How far the first and the last level of each half lie from the single
// islands that end it.
const FAN_ROWS = 4.8;
const ISLAND_RADIUS = 2.2;
const BRIDGE_WIDTH = 2;
// How many of the rungs that could be there are, and of the bonds along a lane
// that the rungs beside them can stand in for.
const RUNG_CHANCE = 0.7;
const LANE_CHANCE = 0.65;
// How far a whole lane may lie ahead of the level its islands belong to, so
// that the rungs do not line up across the network.
const LANE_LEAD = 1.7;

export function generateWorld7Map(gridW: number, gridH: number, start: GridPoint, scale: WorldScale): GeneratedMap {
  const goalY = 1;
  const f = scale.factor;
  const walkable = makeGrid(gridW, gridH);
  const open = (x: number, y: number) => {
    if (y >= goalY && y <= start.y && x >= 0 && x < gridW) walkable[y][x] = true;
  };

  // How many legs the network has is a count -- the same diagram at every
  // world size, drawn at the size of that world.
  const laneCount = Math.random() < 0.5 ? 4 : 5;
  const spacing = Math.min((laneCount === 4 ? LANE_SPACING_FOUR : LANE_SPACING_FIVE) * f, (gridW - 2 * ISLAND_RADIUS * f - 2) / (laneCount - 1));
  const laneX = (lane: number) => (gridW - 1) / 2 + (lane - (laneCount - 1) / 2) * spacing;
  const innerLane = (but = 0) => shuffled(Array.from({ length: laneCount - 2 }, (_, i) => i + 1).filter((lane) => lane !== but))[0];

  const raise = (x: number, y: number, size: number, stretch: number): GridPoint => {
    const radius = Math.max(1.5, ISLAND_RADIUS * size * f);
    const reach = Math.ceil(radius);
    const at = { x: Math.round(clamp(x, reach, gridW - 1 - reach)), y: Math.round(y) };
    for (const t of blobIsland(radius, stretch, Math.random() < 0.7 ? 0 : Math.PI / 2).tiles) open(at.x + t.x, at.y + t.y);
    return at;
  };
  const jitter = (tiles: number) => (2 * Math.random() - 1) * tiles * f;

  // A bridge from the middle of one island to the middle of another, `along`
  // for one that runs north. It keeps to the line halfway between the two
  // middles, which no throw below takes outside either island.
  const bridge = (a: GridPoint, b: GridPoint, along: boolean, width = scale.tiles(BRIDGE_WIDTH, MIN_SEGMENT_WIDTH)) => {
    const first = Math.round((along ? a.x + b.x : a.y + b.y) / 2 - (width - 1) / 2);
    const [from, to] = along ? [a.y, b.y] : [a.x, b.x];
    for (let p = Math.min(from, to); p <= Math.max(from, to); p++) {
      for (let w = first; w < first + width; w++) {
        if (along) open(w, p);
        else open(p, w);
      }
    }
  };

  // One half of the network, from the island at its end of the world to the
  // guardian's: its levels of islands, the bonds along the lanes and the rungs.
  const half = (end: GridPoint, endLane: number, guardian: GridPoint, guardianLane: number) => {
    const inner = Math.abs(guardian.y - end.y) - 2 * FAN_ROWS * f;
    const levels = Math.max(2, 1 + Math.round(inner / (LEVEL_SPACING * f)));
    const toward = Math.sign(guardian.y - end.y);
    const lead = Array.from({ length: laneCount }, () => jitter(LANE_LEAD));
    // The island the guardian's bridge comes from lies straight before the gap.
    const nextToGuardian = (k: number, lane: number) => k === levels - 1 && lane === guardianLane;
    // The guardian's own lane has one bond left out in each half, with rungs that lead round it,
    // or one key held would carry through the whole network.
    const gap = 1 + Math.floor(Math.random() * (levels - 1));
    let last: GridPoint[] = [];
    let lastRungs: boolean[] = [];
    let lastCut: boolean[] = [];
    for (let k = 0; k < levels; k++) {
      const levelY = end.y + toward * (FAN_ROWS * f + (inner * k) / (levels - 1));
      const row = Array.from({ length: laneCount }, (_, lane) => raise(nextToGuardian(k, lane) ? guardian.x : laneX(lane) + jitter(0.9), levelY + lead[lane] + jitter(0.4), 0.8 + 0.45 * Math.random(), 1 + (laneCount === 4 ? 0.6 : 0.2) * Math.random()));
      // The first level and the last carry every rung, since there all the
      // lanes part from one island and meet in one.
      const rungs = Array.from({ length: laneCount - 1 }, () => k === 0 || k === levels - 1 || Math.random() < RUNG_CHANCE);
      if (k === gap || k === gap - 1) rungs[guardianLane - 1] = rungs[guardianLane] = true;
      rungs.forEach((there, lane) => there && bridge(row[lane], row[lane + 1], false));
      if (k === 0) bridge(end, row[endLane], true);
      const tied = (lane: number) => [lane - 1, lane].some((r) => rungs[r]) && [lane - 1, lane].some((r) => lastRungs[r]);
      // An island whose bond is left out goes on by its rungs, so none ends a road: it has
      // a rung on both levels, its bond on the other side stands, and so do those of the
      // lanes beside it.
      const cut: boolean[] = [];
      last.forEach((island, lane) => {
        cut[lane] = lane === guardianLane && k === gap;
        cut[lane] ||= tied(lane) && !lastCut[lane] && !cut[lane - 1] && !(lane === guardianLane - 1 && k === gap) && Math.random() >= LANE_CHANCE;
        if (!cut[lane]) bridge(island, row[lane], true);
      });
      lastCut = cut;
      last = row;
      lastRungs = rungs;
    }
    bridge({ x: guardian.x, y: last[guardianLane].y }, guardian, true, Math.min(gladeWidth(scale), scale.tiles(BRIDGE_WIDTH, 3)));
  };

  // The guardian's lane is any of the inner ones, so the way through the network crosses
  // over to it and back.
  const guardianLane = innerLane();
  const mid = raise(laneX(guardianLane) + jitter(0.5), (start.y + goalY) / 2 + jitter(1), 1.15, 1.2);
  const [startLane, goalLane] = [innerLane(guardianLane), innerLane(guardianLane)];
  const endIsland = (lane: number, y: number) => raise((laneX(lane) + start.x) / 2, y, 1.2, 1.5);
  const goalIsland = endIsland(goalLane, goalY + scale.tiles(2));
  half(endIsland(startLane, start.y - scale.tiles(2)), startLane, mid, guardianLane);
  half(goalIsland, goalLane, mid, guardianLane);

  return {
    walkable,
    start,
    goal: { x: goalIsland.x, y: goalY },
    mid,
    regionColor: makeColorGrid(gridW, gridH),
    biomeOverride: makeColorGrid(gridW, gridH),
    featureCores: [],
    network: true,
    finish: keepsNetwork,
  };
}

// The islands of two lanes can grow into one another, and the network then has fewer
// ways through it. On either side of the guardian a few openings of the canyon have to be
// there that one may pass left or right, and no lane may run through the whole network, or the map
// is rolled again.
const LEAST_OPENING = { rows: 2.4, cols: 2.4 };
const LEAST_OPENINGS = 3;
const MOST_STRAIGHT = 0.7;
function keepsNetwork(map: GeneratedMap, scale: WorldScale): boolean {
  const { walkable, start, mid, goal } = map;
  return partings(walkable, start, mid, LEAST_OPENING, scale) >= LEAST_OPENINGS && partings(walkable, mid, goal, LEAST_OPENING, scale) >= LEAST_OPENINGS && longestStraight(map) <= MOST_STRAIGHT;
}
