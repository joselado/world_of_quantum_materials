// World 7 (entanglement, tensor networks): a network of islands. Four or five
// lanes run the length of the world, each a chain of islands -- the tensors --
// with bridges from one to the next, and between neighbouring lanes there are
// rungs, more bridges -- the bonds. Some bonds are left out, and never one whose
// loss would leave an island at the end of a road. It reads as an actual tensor-network diagram, not one path with dead-end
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
// How many of the bonds of the full square net are left out, as far as every island then
// still has two ways on.
const LEFT_OUT = 0.16;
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
    const bonds = bondsOf(laneCount, levels, endLane, guardianLane);
    let last: GridPoint[] = [];
    for (let k = 0; k < levels; k++) {
      const levelY = end.y + toward * (FAN_ROWS * f + (inner * k) / (levels - 1));
      const row = Array.from({ length: laneCount }, (_, lane) => raise(nextToGuardian(k, lane) ? guardian.x : laneX(lane) + jitter(0.9), levelY + lead[lane] + jitter(0.4), 0.8 + 0.45 * Math.random(), 1 + (laneCount === 4 ? 0.6 : 0.2) * Math.random()));
      if (k === 0) bridge(end, row[endLane], true);
      row.forEach((island, lane) => {
        if (bonds.rung(k, lane)) bridge(island, row[lane + 1], false);
        if (k > 0 && bonds.along(k, lane)) bridge(last[lane], island, true);
      });
      last = row;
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

// Which bonds one half of the network has: `rung(k, lane)` from an island to the next one on
// its level, and `along(k, lane)` from the level before. It begins as the full square net and
// loses bonds at random, and one of them never comes away if an island would be left at the
// end of a road, or a part of the net on one island alone: with any one island taken out,
// all the others still hang together with one of the two ends. The guardian's own lane loses
// one first, or one key held would carry through the whole network.
function bondsOf(lanes: number, levels: number, endLane: number, guardianLane: number) {
  const count = lanes * levels;
  const [entry, exit] = [endLane, (levels - 1) * lanes + guardianLane];
  const near: Set<number>[] = Array.from({ length: count }, () => new Set());
  const tie = (a: number, b: number, on: boolean) => {
    if (on) near[a].add(b), near[b].add(a);
    else near[a].delete(b), near[b].delete(a);
  };
  const bonds: [number, number][] = [];
  for (let i = 0; i < count; i++) {
    if (i % lanes < lanes - 1) bonds.push([i, i + 1]);
    if (i >= lanes) bonds.push([i - lanes, i]);
  }
  for (const [a, b] of bonds) tie(a, b, true);
  const holds = () => {
    for (let out = 0; out < count; out++) {
      const ends = [entry, exit].filter((i) => i !== out);
      const seen = new Set(ends);
      for (const i of seen) for (const n of near[i]) if (n !== out) seen.add(n);
      if (seen.size < count - 1) return false;
    }
    return true;
  };
  let left = Math.round(LEFT_OUT * bonds.length);
  const leaveOut = ([a, b]: [number, number]) => {
    tie(a, b, false);
    if (holds()) left--;
    else tie(a, b, true);
  };
  const own = (bond: [number, number]) => bond[1] - bond[0] === lanes && bond[0] % lanes === guardianLane;
  const [first, ...others] = shuffled(bonds.filter(own));
  leaveOut(first);
  for (const bond of shuffled([...bonds.filter((b) => !own(b)), ...others])) if (left > 0) leaveOut(bond);
  return {
    rung: (k: number, lane: number) => lane < lanes - 1 && near[k * lanes + lane].has(k * lanes + lane + 1),
    along: (k: number, lane: number) => near[(k - 1) * lanes + lane].has(k * lanes + lane),
  };
}

// The islands of two lanes can grow into one another, and the network then has fewer
// ways through it. On either side of the guardian a few openings of the canyon have to be
// there that one may pass left or right, and no lane may run through the whole network, or the map
// is rolled again.
const LEAST_OPENING = { rows: 2.4, cols: 2.4 };
const LEAST_OPENINGS = 2;
const MOST_STRAIGHT = 0.7;
function keepsNetwork(map: GeneratedMap, scale: WorldScale): boolean {
  const { walkable, start, mid, goal } = map;
  return partings(walkable, start, mid, LEAST_OPENING, scale) >= LEAST_OPENINGS && partings(walkable, mid, goal, LEAST_OPENING, scale) >= LEAST_OPENINGS && longestStraight(map) <= MOST_STRAIGHT;
}
