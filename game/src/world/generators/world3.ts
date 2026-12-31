// World 3 (topological band theory, protected edge states): the grid is
// partitioned into several colored "domains" (a Voronoi cell per random
// seed point -- each domain a distinct bulk topological phase), and the
// only walkable ground is the boundary strip between two domains of
// different color -- the player only ever travels along a domain wall,
// never through a domain's own interior, the same way a protected edge
// state only lives at the boundary between two topologically distinct
// bulk phases. So two domains that share a seam always have different
// invariants (finishWorld3Map below): between two bulks of the same
// invariant bulk-boundary correspondence asks for no edge state, and there
// would be nothing to walk on. The entrance, the guardian and the pass each lie
// between a pair of domains that stand left and right of them, so a border runs
// through all three. The two domains beside the guardian reach to the sides of the
// map, and the border between them is the one way across. Everywhere else the borders are a
// net, whose outer ones run off to the sides of the map.
//
// The invariant is the spin Chern number, with the spin along z conserved.
// Each spin species has a Chern number, C for spin up and -C for spin down,
// so the total vanishes and time-reversal symmetry holds. The invariant here
// is C, the number of helical pairs that a border with the vacuum carries,
// which is half of C_s = C_up - C_down as session 3 of the course defines it.
// Without the conserved spin only the parity of that number is protected.

import { longestStraight, partings } from './roads';
import {
  GeneratedMap,
  GridPoint,
  WorldScale,
  makeColorGrid,
  makeGrid,
  nearestWalkableOnRow,
  meander,
  passZoneRows,
  shuffled,
  flatGround,
} from './shared';

// How many bulk phases the world is partitioned into -- a count, so it is the
// same at every world size and the domains themselves grow with the map. A
// bigger world is a coarser phase diagram walked further, not a finer one.
//
// This world is deliberately the narrow one. The edge state is the only place
// you can stand, and widening the seam into a field would say the bulk is
// walkable, which is the opposite of what bulk-boundary correspondence means.
// So what opens this world up is the *number* of seams rather than their
// width: a finely divided phase diagram is a network of walls with junctions
// in it, and at a junction the player genuinely chooses which boundary to
// follow north. Freedom without a single extra tile of walkable bulk.
const INNER_MIN = 3;
const INNER_MAX = 5;
const OUTER_MIN = 6;
const OUTER_MAX = 8;
// How wide the edge channel between two domains is opened to, in tiles. The
// raw Voronoi boundary is one tile, so this is delivered by dilating it -- see
// the dilation pass below.
const EDGE_WIDTH = 3;
// No ledge comes nearer than this to the sides of the map. A border that runs off them goes
// on as the thin line where the two phases touch, with no room to walk, and closeDeadEnds
// takes away what would lead there.
const EDGE_MARGIN = 2;
// How far a domain wall wanders off the straight line halfway between its two
// domains, in tiles, and over what length. A real wall is pinned here and there
// and bends between its pins.
const WALL_WANDER = 1.8;
const WALL_WANDER_TILES = 13;
// How many places are tried for each new seed, of which the one furthest from
// the seeds already down is taken: domains of unlike sizes, and no slivers.
const SEED_TRIES = 6;
// How far to its left and to its right the two domains of a landmark have their seeds.
const PAIR_HALF = 4.5;
// How many domains with a road on both sides there are on either side of the guardian, and
// the least such a domain measures. How many partitions are thrown for one map, and the
// longest stretch that one key held may carry over, as a share of the way.
const LEAST_ROUND = 2;
const LEAST_DOMAIN = { rows: 4, cols: 3 };
const THROWS = 40;
const MOST_STRAIGHT = 0.62;
// One tint per bulk phase, blended 0.6 over the biome's own ground by the
// renderer, and the tint is *information*: it is how the player tells one
// phase from the next, and how the surround knows how much rubble to stand up
// on a tile (materials/deadFloor.ts reads the invariant back out of it).
//
// The palette is grouped by topological invariant, three entries to a group,
// so a tint's index carries both which phase it is and what that phase's
// invariant is. The invariant counts helical pairs, so it is an integer and
// the group after 2 is simply 3. Every entry is dark and desaturated, well
// under the lit edge channels: a gapped bulk is matter that is present,
// extended and inert, so it is drawn dead against the one live thing in the
// world. Two families, teal and ochre, interleaved within each group, so that
// whatever invariant a domain has there is a tint of either family to give
// it -- finishWorld3Map takes the one that stands out most from its
// neighbours.
export const DOMAIN_PALETTE = [
  // invariant 0 -- trivial
  0x3f5a55, 0x6b5a3c, 0x4a6b63,
  // invariant 1
  0x7d6a47, 0x35504c, 0x5a4c33,
  // invariant 2
  0x557a70, 0x8a7454, 0x46605a,
  // invariant 3
  0x483c29, 0x2b413e, 0x917f60,
];
// The most phases a map may have: facingDomains keeps them as bits of one
// number.
const MAX_PHASES = 31;
// How many bulk phases the palette above describes, per invariant.
const TINTS_PER_INVARIANT = 3;

// The invariant a domain tint stands for -- the renderer's half of the
// convention above, exported so the two cannot drift apart. Returns 0 for a
// tint this world never issued, since an unknown phase is best drawn as the
// trivial one rather than as nothing at all.
export function invariantOfTint(tint: number): number {
  const index = DOMAIN_PALETTE.indexOf(tint);
  return index < 0 ? 0 : Math.floor(index / TINTS_PER_INVARIANT);
}

export function isDomainTint(tint: number | null): boolean {
  return tint !== null && DOMAIN_PALETTE.includes(tint);
}

export function generateWorld3Map(gridW: number, gridH: number, start: GridPoint, scale: WorldScale): GeneratedMap {
  let map = throwDomains(gridW, gridH, start, scale);
  for (let k = 1; k < THROWS && !hasNet(map, scale); k++) map = throwDomains(gridW, gridH, start, scale);
  return map;
}

// Whether one may pass several domains on either side in both halves of the world.
function hasNet(map: GeneratedMap, scale: WorldScale): boolean {
  const { walkable, start, mid, goal } = map;
  return longestStraight(map) <= MOST_STRAIGHT && ([[start, mid], [mid, goal]] as const).every(([from, to]) => partings(walkable, from, to, LEAST_DOMAIN, scale) >= LEAST_ROUND);
}

function throwDomains(gridW: number, gridH: number, start: GridPoint, scale: WorldScale): GeneratedMap {
  const f = scale.factor;
  const goalY = 1;
  // The pass lies to one side of the entrance's column and the guardian to the other.
  const side = Math.random() < 0.5 ? -1 : 1;
  const goal = { x: Math.round(gridW / 2) + side * scale.tiles(3), y: goalY };
  const mid = { x: start.x - side * scale.tiles(2 + 5 * Math.random()), y: Math.round((start.y + goalY) / 2 + (2 * Math.random() - 1) * 2 * f) };

  // Nearest-seed assignment (a Euclidean Voronoi partition) on coordinates that
  // are themselves bent, each along the other: every tile still belongs to one
  // domain and the walls still join at their vertices, but they wind.
  const wander = (length: number) => {
    const slow = meander(length, WALL_WANDER_TILES * f);
    const quick = meander(length, (WALL_WANDER_TILES / 2) * f);
    return (at: number) => WALL_WANDER * f * (slow(at) + 0.4 * quick(at));
  };
  const across = Array.from({ length: gridH }, (_, y) => y).map(wander(gridH));
  const along = Array.from({ length: gridW }, (_, x) => x).map(wander(gridW));

  // The pairs first, one on either side of each landmark, in the bent coordinates.
  const pair = PAIR_HALF * f;
  const seeds: GridPoint[] = [];
  for (const { x, y } of [start, mid, goal]) for (const side of [-pair, pair]) seeds.push({ x: x + across[y] + side, y: y + along[x] });
  const apart = (a: GridPoint) => Math.min(...seeds.map((b) => Math.hypot(a.x - b.x, a.y - b.y)));
  const sow = (count: number, place: () => GridPoint) => {
    for (let k = 0; k < count; k++) seeds.push(Array.from({ length: SEED_TRIES }, place).reduce((best, p) => (apart(p) > apart(best) ? p : best)));
  };
  const between = (a: number, b: number) => a + (b - a) * Math.random();
  // Then the domains in the middle of either half, which have a border on every side, and
  // the ones at the sides of the map, whose borders run off it.
  for (const [north, south] of [[mid.y, start.y], [goalY, mid.y]]) {
    const rows = south - north;
    sow(INNER_MIN + Math.floor(Math.random() * (INNER_MAX - INNER_MIN + 1)), () => ({ x: gridW * between(0.24, 0.76), y: between(north + 0.22 * rows, south - 0.22 * rows) }));
  }
  sow(OUTER_MIN + Math.floor(Math.random() * (OUTER_MAX - OUTER_MIN + 1)), () => ({ x: gridW * (Math.random() < 0.5 ? between(0, 0.13) : between(0.87, 1)), y: between(goalY, start.y) }));

  // In the largest world this is most of the work of the map, so it is a loop over plain
  // numbers.
  const count = seeds.length;
  const seedX = Float64Array.from(seeds, ({ x }) => x);
  const seedY = Float64Array.from(seeds, ({ y }) => y);
  const bentY = Float64Array.from(along, (off) => off);
  const domainId: number[][] = [];
  for (let y = 0; y < gridH; y++) {
    const row = new Array<number>(gridW).fill(0);
    const bentX = across[y];
    for (let x = 0; x < gridW; x++) {
      const atX = x + bentX;
      const atY = y + bentY[x];
      let best = 0;
      let bestDist = Infinity;
      for (let i = 0; i < count; i++) {
        const dx = atX - seedX[i];
        const dy = atY - seedY[i];
        const d = dx * dx + dy * dy;
        if (d < bestDist) {
          bestDist = d;
          best = i;
        }
      }
      row[x] = best;
    }
    domainId.push(row);
  }

  // Every domain that the row of a landmark runs through is one with the landmark's own on that
  // side, so the border between these two is the only one across. The headlands along the
  // guardian's row then stand in the bulk and cut no road off, and no border ends at the first
  // or the last row beside its pass.
  const own = seeds.map((_, i) => i);
  [start, mid, goal].forEach(({ x, y }, k) => {
    const reach = k === 1 ? scale.tiles(2) : 1;
    for (let dy = -reach; dy <= reach; dy++) {
      domainId[y + dy]?.forEach((id, at) => {
        if (id >= 6 && own[id] === id) own[id] = 2 * k + Number(at > x);
      });
    }
  });
  for (const row of domainId) row.forEach((id, x) => (row[x] = own[id]));

  // The border is every tile with a neighbor in another domain. Voronoi
  // cell walls are dual to a connected Delaunay triangulation, so this
  // network is itself connected across the whole grid.
  //
  // It is opened to the world's own edge width, so that the
  // seam reads as a real corridor (invariant A) even right at a Voronoi vertex
  // where three-plus domains meet at a point and the raw boundary pinches to
  // width 1. The radius is what the width asks for: a Manhattan-disc dilation
  // by r opens a 2r+1-wide channel, and rounding is generous rather than
  // sparing, since this is the only walkable ground in the world. The ground lies
  // between the two passes and nowhere else, the same goalY..start.y band as every
  // other world's.
  const dilateRadius = Math.max(1, Math.round((scale.tiles(EDGE_WIDTH) - 1) / 2));
  const walkable = makeGrid(gridW, gridH);
  const open = (x: number, y: number) => {
    for (let dy = -dilateRadius; dy <= dilateRadius; dy++) {
      const span = dilateRadius - Math.abs(dy);
      if (y + dy < goalY || y + dy > start.y) continue;
      for (let at = Math.max(EDGE_MARGIN, x - span); at <= Math.min(gridW - 1 - EDGE_MARGIN, x + span); at++) walkable[y + dy][at] = true;
    }
  };
  for (let y = 0; y < gridH; y++) {
    for (let x = 0; x < gridW; x++) {
      const here = domainId[y][x];
      const beside = [x > 0 && domainId[y][x - 1] !== here, x < gridW - 1 && domainId[y][x + 1] !== here, y > 0 && domainId[y - 1][x] !== here, y < gridH - 1 && domainId[y + 1][x] !== here];
      if (beside[0] || beside[1] || beside[2] || beside[3]) open(x, y);
    }
  }
  for (const p of [start, mid, goal]) walkable[p.y][p.x] = true;

  // The tints wait for finishWorld3Map, which needs the finished grid.
  const noColor = () => makeColorGrid(gridW, gridH);
  return { walkable, start, goal, mid, regionColor: noColor(), biomeOverride: noColor(), featureCores: [], domains: domainId, network: true, finish: (map, at) => hasNet(map, at) && finishWorld3Map(map, at) };
}

// Settles the bulk against the finished grid, once the shared passes have
// opened and walled their tiles: every tile the player can walk is the lit
// seam and carries no tint, and every tile they cannot is the bulk of the
// phase it lies in and carries that phase's. The phases and their invariants
// are given out here too, since only the finished grid says where the roads
// run and which phases face each other across them. Answers false if a road
// into a pass keeps one phase on both its sides, or if no assignment works.
export function finishWorld3Map(map: GeneratedMap, scale: WorldScale): boolean {
  const { walkable, start, goal, mid } = map;
  const domains = bulkPhases(map);
  const count = domains.reduce((most, row) => Math.max(most, ...row), -1) + 1;
  if (count > MAX_PHASES) return false;
  const facing = facingDomains(walkable, domains, count);
  // In the wide rows of a pass the two sides can be too far apart to meet in
  // facingDomains, and they have to differ there as well. The road is followed
  // from the throat, since it winds.
  const passRows = passZoneRows(start, goal, mid, scale, walkable.length);
  for (const [throat, step] of [[goal, 1], [start, -1], [start, 1]] as [GridPoint, number][]) {
    let x: number | null = throat.x;
    for (let y = throat.y; passRows.has(y); y += step) {
      x = nearestWalkableOnRow(walkable, walkable[0].length, y, x);
      if (x === null) break;
      const [a, b] = roadsides(walkable, x, y).map((side) => domains[y][side]);
      if (a === undefined || b === undefined) continue;
      if (a === b) return false;
      facing[a].add(b);
      facing[b].add(a);
    }
  }
  const invariants = invariantsFor(facing);
  if (!invariants) return false;
  map.domains = domains;

  // Which phase of its invariant a domain is: the tint furthest from the ones
  // already across a seam from it, since some of one family are close.
  const tints: number[] = [];
  invariants.forEach((invariant, domain) => {
    const across = tints.filter((_, other) => facing[domain].has(other));
    const contrast = (tint: number) => Math.min(...across.map((other) => tintDistance(tint, other)));
    const group = shuffled(DOMAIN_PALETTE.slice(invariant * TINTS_PER_INVARIANT, (invariant + 1) * TINTS_PER_INVARIANT));
    tints.push(group.reduce((best, tint) => (contrast(tint) > contrast(best) ? tint : best)));
  });

  map.regionColor = domains.map((row, y) => row.map((domain, x) => (walkable[y][x] ? null : tints[domain])));
  return true;
}

// The blocked columns on the two sides of the walkable run that holds (x, y).
function roadsides(walkable: boolean[][], x: number, y: number): [number, number] {
  let left = x;
  let right = x;
  while (walkable[y][left]) left--;
  while (walkable[y][right]) right++;
  return [left, right];
}

// Which bulk phase each blocked tile of the finished grid belongs to, and -1
// on walkable ground. A phase is one connected piece of a Voronoi cell, so a
// road that runs through the inside of a cell has a different phase on each
// of its sides, as the seam between two cells does. The road of a pass ends
// inside its cell, whose two sides would join again around that end. There
// the cell is parted by a border that runs on from the end of the road.
function bulkPhases({ walkable, domains, start, goal }: GeneratedMap): number[][] {
  const whole = connectedPieces(walkable, domains!, []);
  const joined = [start, goal].filter(({ x, y }) => {
    const [left, right] = roadsides(walkable, x, y);
    return whole[y][left] === whole[y][right];
  });
  return joined.length ? connectedPieces(walkable, domains!, joined) : whole;
}

// Tiles that touch at a corner count as connected, since two walkable tiles
// that touch only there are no road between them. `roadEnds` are the throats
// behind which the ground is parted, between the throat's column and the next.
function connectedPieces(walkable: boolean[][], domains: number[][], roadEnds: GridPoint[]): number[][] {
  const gridH = walkable.length;
  const gridW = walkable[0].length;
  const { tiles, w, at } = flatGround(walkable, gridW, gridH);
  const cell = new Int32Array(tiles.length);
  domains.forEach((row, y) => cell.set(row, at(0, y)));
  // The two columns of a border, 1 and 2, which are not joined to each other.
  const border = new Uint8Array(tiles.length);
  for (const end of roadEnds) {
    for (let y = end.y < gridH / 2 ? 0 : end.y + 1; y < (end.y < gridH / 2 ? end.y : gridH); y++) {
      border[at(end.x, y)] = 1;
      border[at(end.x + 1, y)] = 2;
    }
  }

  const pieces = new Int32Array(tiles.length).fill(-1);
  const around = [1, -1, w, -w, w + 1, w - 1, 1 - w, -w - 1];
  let count = 0;
  for (let first = 0; first < tiles.length; first++) {
    if (tiles[first] !== 0 || pieces[first] >= 0) continue;
    pieces[first] = count;
    const stack = [first];
    while (stack.length) {
      const i = stack.pop()!;
      for (let k = 0; k < around.length; k++) {
        const n = i + around[k];
        if (tiles[n] !== 0 || pieces[n] >= 0 || cell[n] !== cell[i] || border[n] + border[i] === 3) continue;
        pieces[n] = count;
        stack.push(n);
      }
    }
    count++;
  }
  return walkable.map((_, y) => Array.from(pieces.subarray(at(0, y), at(gridW, y))));
}

function tintDistance(a: number, b: number): number {
  return Math.hypot(...[16, 8, 0].map((shift) => ((a >> shift) & 0xff) - ((b >> shift) & 0xff)));
}

// Which domains face each other, as one set of neighbours per domain. Read off
// the finished grid rather than off the partition: a sliver of a domain can
// disappear under the seams that run along its two sides, and what then lies
// across the walkable ground from each other are the two domains beyond it.
// Every walkable tile is given the domains of the impassable ground nearest to
// it, all of them where several are equally near, so at a junction of four
// domains the two diagonal pairs count as neighbours like the rest.
function facingDomains(walkable: boolean[][], domains: number[][], count: number): Set<number>[] {
  const gridH = walkable.length;
  const gridW = walkable[0].length;
  const { tiles, w, at } = flatGround(walkable, gridW, gridH);
  // The nearest domains of a tile as bits of one number, and its distance.
  const nearest = new Int32Array(tiles.length);
  const steps = new Int32Array(tiles.length).fill(-1);
  const queue: number[] = [];
  for (let y = 0; y < gridH; y++) {
    for (let x = 0; x < gridW; x++) {
      if (walkable[y][x]) continue;
      nearest[at(x, y)] = 1 << domains[y][x];
      steps[at(x, y)] = 0;
      queue.push(at(x, y));
    }
  }
  const around = [1, -1, w, -w];
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k];
    for (let d = 0; d < around.length; d++) {
      const n = i + around[d];
      if (tiles[n] !== 1 || (steps[n] >= 0 && steps[n] <= steps[i])) continue;
      if (steps[n] < 0) {
        steps[n] = steps[i] + 1;
        queue.push(n);
      }
      nearest[n] |= nearest[i];
    }
  }

  const facing = Array.from({ length: count }, () => new Set<number>());
  const meet = (bits: number) => {
    const met = facing.map((_, domain) => domain).filter((domain) => bits & (1 << domain));
    for (const a of met) for (const b of met) if (a !== b) facing[a].add(b);
  };
  const seen = new Set<number>();
  let last = 0;
  for (let y = 0; y < gridH; y++) {
    for (let x = 0; x < gridW; x++) {
      const i = at(x, y);
      for (const n of [i + 1, i + w]) {
        if (tiles[n] === 2) continue;
        const bits = nearest[i] | nearest[n];
        if (bits === last) continue;
        last = bits;
        if (seen.has(bits)) continue;
        seen.add(bits);
        meet(bits);
      }
    }
  }
  return facing;
}

// An invariant for every domain such that no two that face each other share
// one, found by trying the values in turn and stepping back out of dead ends.
// The domain with the most neighbours that already have theirs comes next, and
// of those the one that faces the most: the tightest choices are made while
// there is still a choice, so a dead end shows at once instead of after every
// domain in between has been tried through. The three lowest values are tried
// alone first, and the fourth enters only where the domains cannot be told
// apart without it -- four that all meet each other, say. Then it is still the
// last one tried, so the high invariant is the rare one. An assignment that
// exists is found within some hundred placements, so a search that runs past
// its budget is given up, and the map rolled again.
const PLACEMENTS_TRIED = 300;
function invariantsFor(facing: Set<number>[]): number[] | null {
  const order: number[] = [];
  const left = new Set(facing.keys());
  while (left.size) {
    const rank = (domain: number) => [...facing[domain]].filter((other) => !left.has(other)).length * (facing.length + 1) + facing[domain].size;
    const next = [...left].reduce((best, domain) => (rank(domain) > rank(best) ? domain : best));
    order.push(next);
    left.delete(next);
  }

  const most = DOMAIN_PALETTE.length / TINTS_PER_INVARIANT;
  for (let values = most - 1; values <= most; values++) {
    const given: (number | undefined)[] = facing.map(() => undefined);
    let budget = PLACEMENTS_TRIED;
    const place = (k: number): boolean => {
      if (k === order.length) return true;
      if (budget-- <= 0) return false;
      const domain = order[k];
      for (const invariant of shuffled([0, 1, 2]).concat([3]).slice(0, values)) {
        if ([...facing[domain]].some((other) => given[other] === invariant)) continue;
        given[domain] = invariant;
        if (place(k + 1)) return true;
      }
      given[domain] = undefined;
      return false;
    };
    if (place(0)) return given as number[];
  }
  return null;
}
