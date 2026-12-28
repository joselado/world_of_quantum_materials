import { pickTokenValue } from '../data/tokens';
import { LEFT_COLOR, RIGHT_COLOR } from '../world/generators/world1';
import { DOMAIN_PALETTE } from '../world/generators/world3';
import { SEA_TINT } from '../world/generators/world6';
import {
  blobIsland,
  clamp,
  discIsland,
  makeColorGrid,
  makeGrid,
  makeNumberGrid,
  meander,
  placeIsland,
  punchIslands,
  reachableGround,
  roomFor,
  shuffled,
  worldScale,
  type FeatureCore,
  type GridPoint,
  type NullableNumberGrid,
} from '../world/generators/shared';
import { keepsWayOpen } from '../world/wilds';

// The land behind a portal: a small closed piece of the world it stands in, a little
// less than half of a map. Clearings lie on a loose grid of three by three, and winding
// ways lead from one to the next, with side branches that end. It begins at one of the
// clearings and the golem waits in another one, far from it on foot. Every world has its
// own kind of clearings and ways, and the tints and the features of its own ground, so
// the terrain is drawn as that world draws it.
//
// Without Phaser, like the generators of the worlds, so that a script can check it
// (scripts/mapgen-check.mjs).

export const LAND_W = 27;
export const LAND_H = 24;
// The outermost tiles that are never ground, so that the land closes all around.
const RIM = 2;
const COLUMNS = [5, 13, 21];
const ROWS = [4, 11, 18];

interface Style {
  // How many of the nine places are clearings, and how large, in tiles.
  clearings: number;
  radius: [number, number];
  // How much wider than deep a clearing is.
  stretch: number;
  // The width of the ways, and how far they swing.
  way: number;
  swing: number;
  // Ways that join two clearings a second time.
  loops: number;
}
const STYLES: Record<number, Style> = {
  1: { clearings: 7, radius: [2.6, 3.2], stretch: 1.3, way: 3, swing: 1, loops: 1 },
  2: { clearings: 7, radius: [2.8, 3.3], stretch: 1.2, way: 3, swing: 0.4, loops: 2 },
  3: { clearings: 8, radius: [1.8, 2.4], stretch: 1.2, way: 2, swing: 2.2, loops: 1 },
  4: { clearings: 7, radius: [2.4, 3], stretch: 1.7, way: 3, swing: 0.8, loops: 0 },
  5: { clearings: 7, radius: [2.9, 3.4], stretch: 1.1, way: 3, swing: 1.4, loops: 1 },
  6: { clearings: 7, radius: [2, 2.8], stretch: 1.6, way: 2, swing: 1.6, loops: 0 },
  7: { clearings: 9, radius: [1.8, 2.3], stretch: 1.3, way: 2, swing: 1.8, loops: 2 },
  8: { clearings: 7, radius: [2.8, 3.3], stretch: 1.4, way: 3, swing: 1.2, loops: 1 },
  9: { clearings: 8, radius: [1.9, 3], stretch: 1.6, way: 2, swing: 1.4, loops: 1 },
  10: { clearings: 9, radius: [1.9, 2.6], stretch: 1.2, way: 2, swing: 1.2, loops: 1 },
};

// The golem is at least so many steps from the portal, and so many tiles off, which is
// farther than it can be seen from (GOLEM_SIGHT).
export const GOLEM_SIGHT = 9;
export const GOLEM_STEPS = 17;
const GOLEM_OFF = 11;
const WILDS = 3;
const TOKENS = 4;
// Rings of light lie on the way at these distances from the golem, so they come closer
// to each other near it, as the Fibonacci numbers do.
const RINGS_AT = [2, 3, 5, 8, 13, 21, 34];

export interface PortalLand {
  walkable: boolean[][];
  // The tile of the portal, the one beside it where the player arrives, and the golem's.
  portal: GridPoint;
  start: GridPoint;
  golem: GridPoint;
  wilds: GridPoint[];
  tokens: number[][];
  rings: GridPoint[];
  regionColor: NullableNumberGrid;
  biomeOverride: NullableNumberGrid;
  featureCores: FeatureCore[];
}

const between = (min: number, max: number) => min + (max - min) * Math.random();
const oneOf = <T>(list: T[]): T => list[Math.floor(Math.random() * list.length)];
const NEIGHBOURS = [[0, 1], [-1, 0], [1, 0], [0, -1]];

// Rolls lands until one keeps the rules. A roll in a hundred or so fails, so the loop
// ends at once in practice.
export function generatePortalLand(world: number): PortalLand {
  for (;;) {
    const land = roll(world);
    if (land) return land;
  }
}

function roll(world: number): PortalLand | null {
  const style = STYLES[world];
  const walkable = makeGrid(LAND_W, LAND_H);
  const open = (x: number, y: number) => {
    if (x >= RIM && x < LAND_W - RIM && y >= RIM && y < LAND_H - RIM) walkable[y][x] = true;
  };

  // The clearings, grown from one to the next. Mostly the last one goes on, which
  // makes a winding way, and now and then an earlier one branches.
  const centre = COLUMNS.flatMap((x) => ROWS.map((y) => ({ x: x + Math.round(between(-1, 1)), y: y + Math.round(between(-1, 1)) })));
  const beside = (k: number) => [k % 3 > 0 ? k - 1 : -1, k % 3 < 2 ? k + 1 : -1, k - 3, k + 3].filter((n) => n >= 0 && n < 9);
  const chosen = [Math.floor(Math.random() * 9)];
  const ways: [number, number][] = [];
  const joined = (a: number, b: number) => ways.some(([p, q]) => (p === a && q === b) || (p === b && q === a));
  while (chosen.length < style.clearings) {
    const from = Math.random() < 0.65 ? chosen[chosen.length - 1] : oneOf(chosen);
    const free = beside(from).filter((n) => !chosen.includes(n));
    if (!free.length) {
      chosen.unshift(...chosen.splice(chosen.indexOf(from), 1));
      continue;
    }
    const next = oneOf(free);
    chosen.push(next);
    ways.push([from, next]);
  }
  const more = shuffled(chosen.flatMap((a) => beside(a).filter((b) => b > a && chosen.includes(b) && !joined(a, b)).map((b): [number, number] => [a, b])));
  ways.push(...more.slice(0, style.loops));

  for (const k of chosen) {
    const { tiles } = blobIsland(between(...style.radius), between(1, style.stretch), between(-0.3, 0.3));
    for (const t of tiles) open(centre[k].x + t.x, centre[k].y + t.y);
  }
  for (const [a, b] of ways) {
    const [from, to] = [centre[a], centre[b]];
    const long = Math.hypot(to.x - from.x, to.y - from.y);
    const sway = meander(long, 9);
    const swing = style.swing * (Math.random() < 0.5 ? -1 : 1);
    const steps = Math.ceil(3 * long);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const off = Math.sin(Math.PI * t) * (swing + 0.6 * sway(t * long));
      const x = Math.round(from.x + (to.x - from.x) * t - ((to.y - from.y) / long) * off - (style.way - 1) / 2);
      const y = Math.round(from.y + (to.y - from.y) * t + ((to.x - from.x) / long) * off - (style.way - 1) / 2);
      for (let dy = 0; dy < style.way; dy++) for (let dx = 0; dx < style.way; dx++) open(x + dx, y + dy);
    }
  }

  // The two ends: the portal in one clearing, and the golem in another one, far away.
  // The camera looks north, so the portal is never in the northern row, where the
  // player would arrive with the whole land behind.
  const portal = centre[oneOf(chosen.filter((k) => k % 3 > 0))];
  if (!walkable[portal.y][portal.x + 1]) return null;
  const start = { x: portal.x + 1, y: portal.y };
  const far = stepsFrom(walkable, start);
  const golem = oneOf(chosen.map((k) => centre[k]).filter((c) => far[c.y][c.x] >= GOLEM_STEPS && Math.hypot(c.x - start.x, c.y - start.y) >= GOLEM_OFF));
  if (!golem) return null;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) open(golem.x + dx, golem.y + dy);

  const land = { walkable, portal, start, golem, regionColor: makeColorGrid(LAND_W, LAND_H), biomeOverride: makeColorGrid(LAND_W, LAND_H), featureCores: [] as FeatureCore[] };
  dress(land, world, chosen.map((k) => centre[k]));

  const steps = stepsFrom(walkable, start, golem);
  const last = NEIGHBOURS.map(([dx, dy]) => ({ x: golem.x + dx, y: golem.y + dy })).filter((t) => steps[t.y]?.[t.x] >= 0);
  if (!last.length || !walkable[portal.y][portal.x]) return null;

  // The rings, back along the shortest way.
  const way = [last.reduce((a, b) => (steps[b.y][b.x] < steps[a.y][a.x] ? b : a))];
  while (steps[way[0].y][way[0].x] > 0) {
    const { x, y } = way[0];
    way.unshift(NEIGHBOURS.map(([dx, dy]) => ({ x: x + dx, y: y + dy })).find((t) => steps[t.y]?.[t.x] === steps[y][x] - 1)!);
  }
  const rings = RINGS_AT.map((d) => way[way.length - d]).filter((t) => t && steps[t.y][t.x] > 5);

  // The wilds and the qumatessence, clear of both ends. No wild closes the way.
  const reached = reachableGround(walkable, LAND_W, LAND_H, start);
  const ground: GridPoint[] = [];
  reached.forEach((row, y) => row.forEach((on, x) => on && steps[y][x] >= 6 && Math.hypot(x - golem.x, y - golem.y) > 3 && ground.push({ x, y })));
  const wilds: GridPoint[] = [];
  const taken = (x: number, y: number) => (x === golem.x && y === golem.y) || wilds.some((w) => w.x === x && w.y === y);
  const spots = shuffled(ground);
  for (const spot of spots) {
    if (wilds.length === WILDS) break;
    if (wilds.some((w) => Math.hypot(w.x - spot.x, w.y - spot.y) < 6) || !keepsWayOpen(walkable, taken, spot)) continue;
    wilds.push(spot);
  }
  const tokens = makeNumberGrid(LAND_W, LAND_H);
  spots.filter((t) => !taken(t.x, t.y)).slice(-TOKENS).forEach((t) => (tokens[t.y][t.x] = pickTokenValue(world)));
  return { ...land, wilds, tokens, rings };
}

// Steps on foot from a tile, and -1 where nobody gets. `blocked` is a tile that is
// stood on.
export function stepsFrom(walkable: boolean[][], from: GridPoint, blocked?: GridPoint): number[][] {
  const steps = walkable.map((row) => row.map(() => -1));
  steps[from.y][from.x] = 0;
  const queue = [from];
  for (const { x, y } of queue) {
    for (const [dx, dy] of NEIGHBOURS) {
      const [nx, ny] = [x + dx, y + dy];
      if (!walkable[ny]?.[nx] || steps[ny][nx] >= 0 || (blocked?.x === nx && blocked.y === ny)) continue;
      steps[ny][nx] = steps[y][x] + 1;
      queue.push({ x: nx, y: ny });
    }
  }
  return steps;
}

// What the ground of the world has of its own: one of the two broken-symmetry states of
// World 1, the palms on their lattice, the domains of World 3, the vortices, the sea on one
// side, the pools and the borrowed patches.
function dress(land: Omit<PortalLand, 'wilds' | 'tokens' | 'rings'>, world: number, clearings: GridPoint[]) {
  const { walkable, portal, start, golem, regionColor, biomeOverride, featureCores } = land;
  const away = (x: number, y: number, by: number) => [portal, start, golem].every((p) => Math.hypot(x - p.x, y - p.y) >= by);
  const each = (paint: (x: number, y: number) => void) => walkable.forEach((row, y) => row.forEach((_, x) => paint(x, y)));
  const room = () => roomFor({ walkable, mid: golem } as Parameters<typeof roomFor>[0], worldScale(1), 1);
  if (world === 1) {
    const state = oneOf([LEFT_COLOR, RIGHT_COLOR]);
    each((x, y) => walkable[y][x] && (regionColor[y][x] = state));
  }
  if (world === 2) {
    const phase = Math.floor(Math.random() * 8);
    const sites: GridPoint[][] = [];
    for (let y = 1 + Math.floor(Math.random() * 3); y < LAND_H; y += 3) for (let x = phase - 8; x < LAND_W; x += 8) for (const at of [x, x + 3]) if (away(at, y, 2)) sites.push([{ x: at, y }]);
    featureCores.push(...punchIslands(walkable, LAND_W, LAND_H, sites, 1).map((core) => ({ ...core, radius: 0 })));
  }
  if (world === 3) {
    const seeds = shuffled(clearings).slice(0, 5).map((at, i) => ({ ...at, tint: DOMAIN_PALETTE[(3 * i + Math.floor(Math.random() * 3)) % DOMAIN_PALETTE.length] }));
    each((x, y) => {
      if (walkable[y][x]) return;
      regionColor[y][x] = seeds.reduce((a, b) => (Math.hypot(x - b.x, y - b.y) < Math.hypot(x - a.x, y - a.y) ? b : a)).tint;
    });
  }
  if (world === 5) {
    const ice = room();
    for (let i = 0; i < 3; i++) {
      const at = placeIsland(ice, discIsland(0, 0, 1), (x, y) => away(x, y, 4));
      if (at) featureCores.push({ ...at, radius: 1 });
    }
  }
  if (world === 6) {
    const shore = meander(LAND_H, 14);
    each((x, y) => !walkable[y][x] && x > LAND_W / 2 + 3 + 2 * shore(y) && (regionColor[y][x] = SEA_TINT));
  }
  if (world === 8) {
    const shelf = room();
    for (let i = 0; i < 4; i++) {
      const { tiles, core } = blobIsland(between(1, 1.6), 1.4, Math.PI * Math.random());
      const at = placeIsland(shelf, tiles, (x, y) => away(x, y, 4));
      if (at) featureCores.push({ ...at, radius: core });
    }
  }
  if (world === 9) {
    for (const at of shuffled(clearings).slice(0, 4)) {
      const source = 1 + Math.floor(Math.random() * 8);
      for (const t of blobIsland(between(2, 3.2), 1.5, Math.PI * Math.random()).tiles) {
        const [x, y] = [clamp(at.x + t.x, 0, LAND_W - 1), clamp(at.y + t.y, 1, LAND_H - 2)];
        biomeOverride[y][x] = source;
      }
    }
  }
}
