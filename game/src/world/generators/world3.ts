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
// would be nothing to walk on. `start`/`goal`/`mid` are spliced into that
// boundary network with a short carved connector wherever a domain interior
// happens to sit on top of them.

import {
  GeneratedMap,
  GridPoint,
  WorldScale,
  carveThickPath,
  inBounds,
  makeColorGrid,
  makeGrid,
  nearestWalkable,
  shuffled,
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
const SEED_COUNT_MIN = 8;
const SEED_COUNT_MAX = 11;
// How wide the edge channel between two domains is opened to, in tiles. The
// raw Voronoi boundary is one tile, so this is delivered by dilating it -- see
// the dilation pass below.
const EDGE_WIDTH = 3;
// One tint per bulk phase, blended 0.6 over the biome's own ground by the
// renderer, and the tint is *information*: it is how the player tells one
// phase from the next, and how the surround knows how much rubble to stand up
// on a tile (materials/deadFloor.ts reads the invariant back out of it).
//
// The palette is grouped by topological invariant, three entries to a group,
// so a tint's index carries both which phase it is and what that phase's
// invariant is. The invariant is an integer, a Chern number, so the group
// after 2 is simply 3. Every entry is dark and desaturated, well under the
// lit seam the player walks: a gapped bulk is matter that is present,
// extended and inert, so it is drawn dead against the one live thing in the
// world. Two families, teal and ochre, interleaved within each group, so that whatever
// invariant a domain has there is a tint of either family to give it --
// finishWorld3Map takes the one that stands out most from its neighbours.
//
// A saved map keeps the tints themselves (OverworldScene's SavedMapState), so
// an entry that changes its value or its place loses its invariant there.
const DOMAIN_PALETTE = [
  // invariant 0 -- trivial
  0x3f5a55, 0x6b5a3c, 0x4a6b63,
  // invariant 1
  0x7d6a47, 0x35504c, 0x5a4c33,
  // invariant 2
  0x557a70, 0x8a7454, 0x46605a,
  // invariant 3
  0x483c29, 0x2b413e, 0x917f60,
];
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
  const goalOffset = scale.tiles(2);
  const goal = { x: Math.round(gridW / 2) + (Math.random() < 0.5 ? -goalOffset : goalOffset), y: goalY };

  const seedCount = SEED_COUNT_MIN + Math.floor(Math.random() * (SEED_COUNT_MAX - SEED_COUNT_MIN + 1));
  const seeds: GridPoint[] = Array.from({ length: seedCount }, () => ({
    x: Math.floor(Math.random() * gridW),
    y: Math.floor(Math.random() * (start.y - goalY + 1)) + goalY,
  }));

  // Nearest-seed assignment (a Euclidean Voronoi partition) -- cheap at this
  // grid size (gridW*gridH*seedCount comparisons) and gives smooth, roughly
  // straight domain walls rather than needing an explicit growth simulation.
  const domainId = Array.from({ length: gridH }, () => Array(gridW).fill(-1));
  for (let y = 0; y < gridH; y++) {
    for (let x = 0; x < gridW; x++) {
      let best = 0;
      let bestDist = Infinity;
      for (let i = 0; i < seeds.length; i++) {
        const dx = x - seeds[i].x;
        const dy = y - seeds[i].y;
        const d = dx * dx + dy * dy;
        if (d < bestDist) {
          bestDist = d;
          best = i;
        }
      }
      domainId[y][x] = best;
    }
  }

  // Raw boundary: any tile with a 4-neighbor in a different domain. Voronoi
  // cell walls are dual to a connected Delaunay triangulation, so this
  // boundary network is itself connected across the whole grid (barring a
  // seed placement degenerate enough to strand a corner, which the retry
  // loop in mapgen.ts catches via the reachability check).
  const raw = makeGrid(gridW, gridH);
  for (let y = 0; y < gridH; y++) {
    for (let x = 0; x < gridW; x++) {
      const here = domainId[y][x];
      const differs =
        (inBounds(x + 1, y, gridW, gridH) && domainId[y][x + 1] !== here) ||
        (inBounds(x - 1, y, gridW, gridH) && domainId[y][x - 1] !== here) ||
        (inBounds(x, y + 1, gridW, gridH) && domainId[y + 1][x] !== here) ||
        (inBounds(x, y - 1, gridW, gridH) && domainId[y - 1][x] !== here);
      if (differs) raw[y][x] = true;
    }
  }

  // Dilate the one-tile boundary out to the world's own edge width, so the
  // seam reads as a real corridor (invariant A) even right at a Voronoi vertex
  // where three-plus domains meet at a point and the raw boundary pinches to
  // width 1. The radius is what the width asks for: a Manhattan-disc dilation
  // by r opens a 2r+1-wide channel, and rounding is generous rather than
  // sparing, since this is the only walkable ground in the world.
  const dilateRadius = Math.max(1, Math.round((scale.tiles(EDGE_WIDTH) - 1) / 2));
  const walkable = makeGrid(gridW, gridH);
  for (let y = 0; y < gridH; y++) {
    for (let x = 0; x < gridW; x++) {
      if (!raw[y][x]) continue;
      for (let dy = -dilateRadius; dy <= dilateRadius; dy++) {
        const span = dilateRadius - Math.abs(dy);
        for (let dx = -span; dx <= span; dx++) {
          if (inBounds(x + dx, y + dy, gridW, gridH)) walkable[y + dy][x + dx] = true;
        }
      }
    }
  }

  // The world is the ground between its two passes and nothing else, the
  // same goalY..start.y band every other world's shape keeps to: the Voronoi
  // walls and their dilation run over the whole grid, so rows north of the
  // goal (the view past the exit pass) and south of the start (behind the
  // entry pass) are closed here. Once before the splices, so a landmark
  // splices into ground inside the band, and once after, since the start
  // splice's thick carve stamps a row past the arrival.
  const clipToBand = () => {
    for (let y = 0; y < gridH; y++) {
      if (y >= goalY && y <= start.y) continue;
      for (let x = 0; x < gridW; x++) walkable[y][x] = false;
    }
  };
  clipToBand();

  // Splice the three fixed landmark points into the boundary network --
  // none of them is guaranteed to already land on a domain wall.
  const splice = (p: GridPoint) => {
    if (walkable[p.y]?.[p.x]) return;
    const nearest = nearestWalkable(walkable, gridW, gridH, p);
    if (nearest) carveThickPath(walkable, gridW, gridH, p, nearest, scale.tiles(2));
    else walkable[p.y][p.x] = true;
  };
  splice(start);
  splice(goal);
  clipToBand();

  // A Manhattan disc tapers to a single tile at the far end of its own
  // reach, and an interior domain wall always ends at a Voronoi vertex where
  // the walls branching off it fill that taper back in. A wall running down
  // the very edge of the grid has nothing beside it to do that, so the seam
  // can come out one tile wide there -- and since the seam is the only
  // walkable ground in this world, such a row is a single-file crossing
  // rather than a corridor (invariant A). Widen any row the ground touches on
  // exactly one tile back out to two.
  for (let y = 0; y < gridH; y++) {
    let only = -1;
    let count = 0;
    for (let x = 0; x < gridW && count < 2; x++) {
      if (walkable[y][x]) {
        count++;
        only = x;
      }
    }
    if (count !== 1) continue;
    const partner = only + 1 < gridW ? only + 1 : only - 1;
    if (inBounds(partner, y, gridW, gridH)) walkable[y][partner] = true;
  }

  // The guardian stands on the row nearest the middle that has room for the
  // chokepoint. That pass wipes the guardian's row to a three-tile gap, so
  // the gap has to open onto ground two tiles wide on either side of it: all
  // three columns on the next row, and two of them still on the row after. At
  // the rim of a seam, or along one that runs across the map, what is left
  // beside the wall is a single tile everything has to pass over.
  const midY = Math.round((start.y + goalY) / 2);
  const open = (x: number, y: number) => inBounds(x, y, gridW, gridH) && walkable[y][x];
  const roomForGap = (x: number, y: number) =>
    [-1, 0, 1].every((dx) => open(x + dx, y) && open(x + dx, y - 1) && open(x + dx, y + 1)) &&
    [-2, 2].every((dy) => open(x, y + dy) && (open(x - 1, y + dy) || open(x + 1, y + dy)));
  const columns = Array.from({ length: gridW }, (_, x) => x);
  let mid: GridPoint | null = null;
  for (let r = 0; r < gridH && !mid; r++) {
    for (const y of [midY - r, midY + r]) {
      const x = shuffled(columns).find((cx) => roomForGap(cx, y));
      if (x === undefined) continue;
      mid = { x, y };
      break;
    }
  }
  if (!mid) mid = { x: start.x, y: midY };
  splice(mid);
  clipToBand();

  // The tints wait for finishWorld3Map, which needs the finished grid.
  const noColor = () => makeColorGrid(gridW, gridH);
  return { walkable, start, goal, mid, regionColor: noColor(), biomeOverride: noColor(), featureCores: [], domains: domainId, finish: finishWorld3Map };
}

// Settles the bulk against the finished grid, once the shared passes have
// opened and walled their tiles: every tile the player can walk is the lit
// seam and carries no tint, and every tile they cannot is the bulk of the
// domain it lies in and carries that domain's. The invariants are given out
// here too, since only the finished grid says which domains face each other
// across a walkable seam. Answers false if no assignment works.
function finishWorld3Map(map: GeneratedMap): boolean {
  const domains = map.domains!;
  const facing = facingDomains(map.walkable, domains);
  const invariants = invariantsFor(facing);
  if (!invariants) return false;

  // Which phase of its invariant a domain is: the tint furthest from the ones
  // already across a seam from it, since some of one family are close.
  const tints: number[] = [];
  invariants.forEach((invariant, domain) => {
    const across = tints.filter((_, other) => facing[domain].has(other));
    const contrast = (tint: number) => Math.min(...across.map((other) => tintDistance(tint, other)));
    const group = shuffled(DOMAIN_PALETTE.slice(invariant * TINTS_PER_INVARIANT, (invariant + 1) * TINTS_PER_INVARIANT));
    tints.push(group.reduce((best, tint) => (contrast(tint) > contrast(best) ? tint : best)));
  });

  map.regionColor = domains.map((row, y) => row.map((domain, x) => (map.walkable[y][x] ? null : tints[domain])));
  return true;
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
function facingDomains(walkable: boolean[][], domains: number[][]): Set<number>[] {
  const gridH = walkable.length;
  const gridW = walkable[0].length;
  // The nearest domains of a tile as bits of one number, and its distance.
  const nearest = domains.map((row, y) => row.map((domain, x) => (walkable[y][x] ? 0 : 1 << domain)));
  const steps = nearest.map((row) => row.map((bits) => (bits ? 0 : Infinity)));
  const around = (x: number, y: number) =>
    [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].filter(([nx, ny]) => inBounds(nx, ny, gridW, gridH));

  const queue: number[][] = [];
  nearest.forEach((row, y) => row.forEach((bits, x) => bits && queue.push([x, y])));
  for (let k = 0; k < queue.length; k++) {
    const [x, y] = queue[k];
    for (const [nx, ny] of around(x, y)) {
      if (steps[ny][nx] <= steps[y][x]) continue;
      if (steps[ny][nx] === Infinity) {
        steps[ny][nx] = steps[y][x] + 1;
        queue.push([nx, ny]);
      }
      nearest[ny][nx] |= nearest[y][x];
    }
  }

  const facing = Array.from({ length: SEED_COUNT_MAX }, () => new Set<number>());
  const meet = (bits: number) => {
    const met = facing.map((_, domain) => domain).filter((domain) => bits & (1 << domain));
    for (const a of met) for (const b of met) if (a !== b) facing[a].add(b);
  };
  const seen = new Set<number>();
  for (let y = 0; y < gridH; y++) {
    for (let x = 0; x < gridW; x++) {
      for (const [nx, ny] of [[x + 1, y], [x, y + 1]]) {
        if (!inBounds(nx, ny, gridW, gridH)) continue;
        const bits = nearest[y][x] | nearest[ny][nx];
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
// The three lowest are tried alone first, and the fourth enters only where
// the domains cannot be told apart without it -- four that all meet each
// other, say. Then it is still the last one tried, so the high invariant is
// the rare one.
function invariantsFor(facing: Set<number>[]): number[] | null {
  const most = DOMAIN_PALETTE.length / TINTS_PER_INVARIANT;
  for (let values = most - 1; values <= most; values++) {
    const given: number[] = [];
    const place = (domain: number): boolean => {
      if (domain === facing.length) return true;
      const order = shuffled([0, 1, 2]).concat([3]).slice(0, values);
      for (const invariant of order) {
        if (given.some((other, i) => other === invariant && facing[domain].has(i))) continue;
        given.push(invariant);
        if (place(domain + 1)) return true;
        given.pop();
      }
      return false;
    };
    if (place(0)) return given;
  }
  return null;
}
