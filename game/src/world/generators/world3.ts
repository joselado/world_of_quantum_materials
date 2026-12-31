// World 3 (topological band theory, protected edge states): the land is
// partitioned into colored domains, each a distinct bulk topological phase,
// and the only walkable ground is the boundary strip between two of them. The
// player only ever travels along a domain wall, never through a domain's own
// interior, the same way a protected edge state only lives at the boundary
// between two topologically distinct bulk phases. So two domains that share a
// seam always have different invariants (finishWorld3Map below): between two
// bulks of the same invariant bulk-boundary correspondence asks for no edge
// state, and there would be nothing to walk on.
//
// The road parts because of the same rule. On the way to the guardian and
// again on the way from there, one or two islands of another phase lie in the
// middle of the land. The border of an island is closed, and there is an edge
// state everywhere along it, so there is a road on both of its sides (three
// roads, where two islands lie side by side), and they meet again behind it.
// The bulk to the left and to the right of all roads is parted into domains as
// well, whose borders are lit lines with no room to walk.
//
// The invariant is the spin Chern number, with the spin along z conserved.
// Each spin species has a Chern number, C for spin up and -C for spin down,
// so the total vanishes and time-reversal symmetry holds. The invariant here
// is C, the number of helical pairs that a border with the vacuum carries,
// which is half of C_s = C_up - C_down as session 3 of the course defines it.
// Without the conserved spin only the parity of that number is protected.

import {
  GeneratedMap,
  GridPoint,
  WorldScale,
  inBounds,
  makeColorGrid,
  makeGrid,
  nearestWalkableOnRow,
  meander,
  passZoneRows,
  shuffled,
  flatGround,
} from './shared';
import { layRoads, partsWell } from './roads';

// The seams: how wide the edge channel between two domains is, and how wide
// where all of them are one, in tiles at Meso. This world is deliberately the narrow
// one. The edge state is the only place you can stand, and widening the seam into a field
// would say the bulk is walkable, which is the opposite of what bulk-boundary
// correspondence means. So what opens this world up is the *number* of seams.
const SEAM_JOINED = 8.5;
// The islands of another phase between them, for two roads and for three.
const PARTINGS = {
  2: { roads: 2, bights: 0.6, width: 4.5, island: 7.5, swing: 3 },
  3: { roads: 3, bights: 0.4, width: 4.1, island: 5.4, swing: 0.5, weave: 3.6 },
  small: { roads: 2, bights: 0.6, width: 7.6, joined: 10, island: 6.6, swing: 3.2 },
} as const;
// How far off the middle of the grid the guardian and the goal may stand, at Meso.
const ASIDE = 2;
// How many domains the bulk to either side of the roads is parted into.
const SIDE_DOMAINS_MIN = 2;
const SIDE_DOMAINS_MAX = 3;
// How far a domain wall wanders off the straight line halfway between its two
// domains, in tiles, and over what length. A real wall is pinned here and there
// and bends between its pins.
const WALL_WANDER = 1.9;
const WALL_WANDER_TILES = 13;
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
  const goalY = 1;
  const walkable = makeGrid(gridW, gridH);
  const aside = () => Math.round((gridW - 1) / 2 + (2 * Math.random() - 1) * ASIDE * scale.factor);
  const mid = { x: aside(), y: Math.round(start.y - (start.y - goalY) * (0.48 + 0.04 * Math.random())) };
  const goal = { x: aside(), y: goalY };
  // Three roads on one side of the guardian and two on the other. The smallest world has
  // room for two, a little wider for its size.
  const [before, after] = scale.factor < 1 ? [PARTINGS.small, PARTINGS.small] : Math.random() < 0.5 ? [PARTINGS[2], PARTINGS[3]] : [PARTINGS[3], PARTINGS[2]];
  const forks = [layRoads(walkable, start, mid, { joined: SEAM_JOINED, ...before, throat: 'from', scale }), layRoads(walkable, mid, goal, { joined: SEAM_JOINED, ...after, throat: 'to', scale })].flat();

  // The tints wait for finishWorld3Map, which needs the finished grid.
  const noColor = () => makeColorGrid(gridW, gridH);
  return { walkable, start, goal, mid, regionColor: noColor(), biomeOverride: noColor(), featureCores: [], domains: partition(walkable, start, goal, scale), roads: true, punch: (map) => partsWell(map, forks, scale), finish: finishWorld3Map };
}

// The domain every tile belongs to, walkable ones too, since the shared passes
// may still close some. An island is one domain. The bulk on either side of the
// roads is a partition of its own: each tile belongs to the nearest of a few
// points beside the road, measured on coordinates that are themselves bent,
// each along the other, so that the walls wind.
function partition(walkable: boolean[][], start: GridPoint, goal: GridPoint, scale: WorldScale): number[][] {
  const gridH = walkable.length;
  const gridW = walkable[0].length;
  const f = scale.factor;
  const wander = (length: number) => {
    const curve = meander(length, WALL_WANDER_TILES * f);
    return Array.from({ length }, (_, at) => WALL_WANDER * f * curve(at));
  };
  const [across, along] = [wander(gridH), wander(gridW)];
  let count = 0;
  const seeds = [0, 1].map((side) => {
    const n = SIDE_DOMAINS_MIN + Math.floor(Math.random() * (SIDE_DOMAINS_MAX - SIDE_DOMAINS_MIN + 1));
    return Array.from({ length: n }, (_, i) => ({ id: count++, x: (side ? 0.85 : 0.15) * gridW, y: ((i + 0.2 + 0.6 * Math.random()) / n) * gridH }));
  });
  const besideRoads = (x: number, y: number, side: number) => {
    const far = (p: GridPoint) => Math.hypot(x + across[y] - p.x, y + along[x] - p.y);
    return seeds[side].reduce((best, p) => (far(p) < far(best) ? p : best)).id;
  };

  const domains = walkable.map((row) => row.map(() => -1));
  const queue: GridPoint[] = [];
  const give = (x: number, y: number, domain: number) => {
    domains[y][x] = domain;
    queue.push({ x, y });
  };
  for (let y = 0; y < gridH; y++) {
    const end = y < goal.y ? goal.x : start.x;
    const [left, right] = walkable[y].includes(true) ? [walkable[y].indexOf(true), walkable[y].lastIndexOf(true)] : [end + 1, end];
    for (let x = 0; x < gridW; x++) if (x < left || x > right) give(x, y, besideRoads(x, y, x < left ? 0 : 1));
  }
  const spread = (from: number, onto: (x: number, y: number) => boolean) => {
    for (let k = from; k < queue.length; k++) {
      const { x, y } = queue[k];
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (inBounds(nx, ny, gridW, gridH) && domains[ny][nx] < 0 && onto(nx, ny)) give(nx, ny, domains[y][x]);
    }
  };
  for (let y = 0; y < gridH; y++) {
    for (let x = 0; x < gridW; x++) {
      if (walkable[y][x] || domains[y][x] >= 0) continue;
      const first = queue.length;
      give(x, y, count++);
      spread(first, (nx, ny) => !walkable[ny][nx]);
    }
  }
  spread(0, () => true);
  return domains;
}

// Settles the bulk against the finished grid, once the shared passes have
// opened and walled their tiles: every tile the player can walk is the lit
// seam and carries no tint, and every tile they cannot is the bulk of the
// phase it lies in and carries that phase's. The phases and their invariants
// are given out here too, since only the finished grid says where the roads
// run and which phases face each other across them. Answers false if a road
// into a pass keeps one phase on both its sides, or if no assignment works.
function finishWorld3Map(map: GeneratedMap, scale: WorldScale): boolean {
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
// on walkable ground. A phase is one connected piece of a domain of the partition, so a
// road that runs through the inside of a domain has a different phase on each
// of its sides, as the seam between two domains does. The road of a pass ends
// inside its domain, whose two sides would join again around that end. There
// the domain is parted by a border that runs on from the end of the road.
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
