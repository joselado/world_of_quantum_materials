import Phaser from 'phaser';
import { BIOMES, getBiome } from '../../art/biomes';
import type { Biome } from '../../art/biomes';
import { CANVAS_H, CANVAS_W } from '../../config/screen';
import { addFastGraphics, vectorsByPhaser } from '../../art/fastGraphics';
import { allOf, sliceOf } from '../../art/steps';
import type { Steps } from '../../art/steps';
import { blend, hashSeed, seededRandom } from '../../art/colors';
import { FOCAL, HORIZON_Y, LANE_PX } from '../../art/perspective';
import { generateWorldMap, isRoomy } from '../../world/mapgen';
import { PASS_HALF_WIDTH, worldScale } from '../../world/generators/shared';
import { gridDimsFor } from '../../data/settings';
import type { GridPoint } from '../../world/mapgen';
import { isDomainTint } from '../../world/generators/world3';
import { isSeaTint } from '../../world/generators/world6';
import { addHorizon, addNextSky } from '../overworld/farLand';
import { CAMERA_BACK_TILES, DRAW_DISTANCE_TILES, SKYLINE_Y, TILE_SCALE, frame, gridH, gridW, setActiveGridDims, setFrame } from '../overworld/projection';
import type { Sea } from '../overworld/sea';
import { addGroundAir, drawSkyMotifs, forwardHazeBlend, overlookAt, routeShare, skylineAir } from '../overworld/sky';
import { ARENA_SIGHT, WorldsEnd } from '../overworld/worldsEnd';
import type { EndPlace } from '../overworld/worldsEnd';
import { LandLayer, addLandLayer } from '../overworld/terrain/landMesh';
import { keepLands } from '../overworld/terrain/landRows';
import { addFarGround, drawFarGround } from '../overworld/terrain/farGround';
import { drawBackdrop, drawTerrain, landAhead } from '../overworld/terrain/paint';
import { planSteps } from '../overworld/terrain/plan';
import type { TerrainSource } from '../overworld/terrain/plan';
import { LEVEL_LAND, keepRelief, heightOf, neighboursOf, reliefSeed, reliefSteps, setRelief, stoopFor } from '../overworld/terrain/relief';
import type { Neighbours, Relief } from '../overworld/terrain/relief';
import { forgetRowColors } from '../overworld/terrain/rowColor';
import type { WorldLook } from '../../ultraquantum';
import type { TerrainPlan, TerrainView } from '../overworld/terrain/types';
import { paintMotif } from '../../ui/motifs/ahead';
import type { Road } from '../../ui/motifs/ahead';
import { FIELD_W, OPPONENT_POS, PLAYER_POS, SHADOW_DROP } from './hud';

// The land of the arena: the place on the map the fight started in, drawn by the
// overworld's own renderer. The camera stands a little nearer than it does on the
// road, and the road is widened into a clearing that holds the two crystals.

// Where a fight takes place.
export interface ArenaPlace {
  source: TerrainSource;
  // The tile the player stands on.
  at: GridPoint;
  goal: GridPoint;
  // The row the walk through the world begins on.
  entrance: number;
  country?: Country;
  // What lies in the open place at the end of World 10, where it is open.
  end?: EndPlace;
  // How many times as large as on the road the land stands there (arenaZoom.ts).
  zoom: number;
  // Adds the sea at the two ends of the country, and what stands in it.
  sea?: (scene: Phaser.Scene) => Sea;
  risen?: (scene: Phaser.Scene) => { raisePath(): void; follow(camX: number, camY: number, air: number, route: number): void } | undefined;
}

// A land that is no world's own (src/ultraquantum/labLand.ts): the number it is drawn
// under, and what stands in it and over it, seen from one place, behind its ground and
// on it. `keep` says whether a tile still has what stood there.
export interface Country {
  number: number;
  neighbours: Neighbours;
  layers(scene: Phaser.Scene, camX: number, camY: number, now: number, keep: (x: number, y: number) => boolean): { behind: Phaser.GameObjects.GameObject[]; before: Phaser.GameObjects.GameObject[] };
}

// How the overworld's frame lies on the arena: this many times larger, with its
// skyline at the arena's horizon. It covers all that the pulled-back camera sees
// (BattleScene's OVERSCAN).
export const ARENA_SCALE = 1.46;
export const ARENA_HORIZON_Y = 100;
export const X0 = FIELD_W / 2 - (CANVAS_W / 2) * ARENA_SCALE;
export const Y0 = ARENA_HORIZON_Y - SKYLINE_Y * ARENA_SCALE;

// The ground under a point of the arena: lanes from the camera, and tiles ahead. The land is
// enlarged by the eye going down to it (terrain/relief.ts's `stoopFor`), so the same point of
// the screen lies nearer, and the horizon stays in its place.
export function groundAt(x: number, y: number, zoom: number) {
  const scale = (zoom * ((y - Y0) / ARENA_SCALE - HORIZON_Y)) / (CANVAS_H - HORIZON_Y);
  return {
    lane: ((x - X0) / ARENA_SCALE - CANVAS_W / 2) / (TILE_SCALE * LANE_PX * scale),
    ahead: (FOCAL / scale - FOCAL) / TILE_SCALE - CAMERA_BACK_TILES,
  };
}
interface GroundPoint {
  lane: number;
  ahead: number;
}
// The clearing of a fight: it runs from in front of the frame past the player to the
// opponent, and is `reach` tiles wide to either side of each of them. The two do not grow
// with the land, so where it is larger they need fewer tiles of it.
interface Clearing {
  foot: GroundPoint;
  player: GroundPoint;
  opponent: GroundPoint;
  reach: { player: number; opponent: number };
}
export function clearingAt(zoom: number): Clearing {
  return {
    foot: { lane: 0, ahead: -4 },
    player: groundAt(PLAYER_POS.x, PLAYER_POS.y + SHADOW_DROP, zoom),
    opponent: groundAt(OPPONENT_POS.x, OPPONENT_POS.y + SHADOW_DROP, zoom),
    reach: zoom === 1 ? { player: 3.4, opponent: 3.4 } : { player: 3.2 / zoom, opponent: 4.1 / zoom },
  };
}
// Rows of ground kept between the clearing and the pass.
const PASS_ROWS = 1;

// How far outside a clearing a point of the ground lies, under zero inside of it.
function offClearing({ foot, player, opponent, reach }: Clearing, lane: number, ahead: number): number {
  const to = (a: GroundPoint, b: GroundPoint, ra: number, rb: number) => {
    const [u, v] = [b.lane - a.lane, b.ahead - a.ahead];
    const t = Math.min(1, Math.max(0, ((lane - a.lane) * u + (ahead - a.ahead) * v) / (u * u + v * v)));
    return Math.hypot(lane - a.lane - t * u, ahead - a.ahead - t * v) - ra - (rb - ra) * t;
  };
  return Math.min(to(foot, player, reach.player, reach.player), to(player, opponent, reach.player, reach.opponent));
}

// What has to be seen whole of the two fighters: from side to side, the golems with their
// width, and from the plate over the head to the feet. Nothing stands before it.
const SEEN = [
  { x0: PLAYER_POS.x - 70, x1: PLAYER_POS.x + 70, y0: PLAYER_POS.y - 105, of: 'player' },
  { x0: 555, x1: 765, y0: 60, of: 'opponent' },
] as const;
// How high and how wide to either side what stands on a tile can be, in tiles. The palms are
// the largest.
const PALM = { tall: 2.1, half: 1 };
const OTHERS = { tall: 1.4, half: 0.6 };
function bare(plan: TerrainPlan, { camX, camY, zoom }: ArenaCamera) {
  const clearing = clearingAt(zoom);
  const far = Math.ceil(clearing.opponent.ahead);
  for (let ahead = -4 + (((camY % 1) + 1) % 1); ahead <= far; ahead++) {
    const depth = FOCAL + (ahead + CAMERA_BACK_TILES) * TILE_SCALE;
    const row = plan.tiles[Math.round(camY - ahead)];
    if (!row || depth <= 0) continue;
    const tile = (ARENA_SCALE * TILE_SCALE * LANE_PX * FOCAL) / depth;
    const foot = Y0 + ARENA_SCALE * (HORIZON_Y + ((CANVAS_H - HORIZON_Y) * FOCAL) / depth / zoom);
    for (const { x0, x1, y0, of } of SEEN) {
      if (ahead > clearing[of].ahead || foot < y0) continue;
      row.forEach((t, x) => {
        const { tall, half } = t.biome.wallTheme === 'palms' ? PALM : OTHERS;
        const at = FIELD_W / 2 + (x - camX) * tile;
        if (foot - tall * tile < groundLine(of) && at + half * tile > x0 && at - half * tile < x1) t.bare = true;
      });
    }
  }
}
const groundLine = (of: 'player' | 'opponent') => (of === 'player' ? PLAYER_POS : OPPONENT_POS).y + SHADOW_DROP;

// The tiles of the pit in the road that this tile belongs to, or none where it is
// the open land beside the road, or a pit too large to go.
const PIT_TILES = 40;
// How far outside the clearing a pit still goes, in tiles: one that lies just
// behind a fighter reads as a part of the crystal.
const PIT_MARGIN = 1.5;
// The largest rest of a bay that goes with the clearing.
const REMNANT_TILES = 6;
function pitAt(walkable: boolean[][], x: number, y: number): GridPoint[] {
  const found = [{ x, y }];
  const seen = new Set([y * 1024 + x]);
  for (const p of found) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [nx, ny] = [p.x + dx, p.y + dy];
      const there = walkable[ny]?.[nx];
      if (there === undefined || found.length > PIT_TILES) return [];
      if (there || seen.has(ny * 1024 + nx)) continue;
      seen.add(ny * 1024 + nx);
      found.push({ x: nx, y: ny });
    }
  }
  return found;
}

// The colours of the two branches of the Mean Fields, the two states that one
// symmetry breaks into. The fight stands in one of them, the player's own or else
// the nearest: a clearing that takes away the wood between the branches would
// have both on one floor, with the edge of a tile between them.
const isBranch = (tint: number | null | undefined): tint is number => typeof tint === 'number' && !isDomainTint(tint) && !isSeaTint(tint);
function oneState(source: TerrainSource, walkable: boolean[][], regionColor: (number | null)[][], cleared: GridPoint[], from: GridPoint) {
  const rows = source.regionColor.map((row, y) => row.some((tint, x) => source.walkable[y][x] && isBranch(tint)));
  const nearest = (y: number) => source.regionColor[y].reduce<{ tint: number | null; off: number }>((best, tint, x) => (isBranch(tint) && Math.abs(x - from.x) < best.off ? { tint, off: Math.abs(x - from.x) } : best), { tint: null, off: Infinity }).tint;
  const own = source.regionColor[from.y][from.x];
  const first = cleared.map((p) => p.y).filter((y) => rows[y]).sort((a, b) => Math.abs(a - from.y) - Math.abs(b - from.y))[0];
  const state = isBranch(own) ? own : first === undefined ? null : nearest(first);
  if (state === null) return;
  const next = cleared.filter((p) => rows[p.y]);
  for (const p of cleared) regionColor[p.y][p.x] = rows[p.y] ? state : null;
  for (const p of next) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [x, y] = [p.x + dx, p.y + dy];
      const tint = regionColor[y]?.[x];
      if (!walkable[y]?.[x] || !isBranch(tint) || tint === state) continue;
      regionColor[y][x] = state;
      next.push({ x, y });
    }
  }
}

const HOUSE_REACH = 2;
// The last lane of a house that a fight is seen from, from the right border of its map. From
// one nearer to it the opponent would stand in the outer wall.
const HOUSE_RIGHT = 7;
// Where the land grows, its sides would go out of the frame. So the road is made narrower by
// as much: what grows or lies beside it stands where it is seen from the road, and larger.
// Returns what is no road there any more.
function* narrow(walkable: boolean[][], regionColor: (number | null)[][], biomeOverride: (number | null)[][], zoom: number): Steps<GridPoint[]> {
  const closed: GridPoint[] = [];
  const [rows, cols] = [walkable.length, walkable[0].length];
  // The nearest tile beside the road of every tile of it, and how far off that is.
  const near = new Int32Array(rows * cols).fill(-1);
  const off = new Float32Array(rows * cols);
  const at = (from: number, x: number, y: number) => Math.hypot((from % cols) - x, ((from / cols) | 0) - y);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) if (!walkable[y][x]) near[y * cols + x] = y * cols + x;
  // Handed on over the grid from its first corner to its last, and back.
  for (const back of [false, true]) {
    for (let j = 0; j < rows; j++) {
      if (j % 16 === 0) yield;
      const y = back ? rows - 1 - j : j;
      for (const turned of [false, true]) {
        for (let i = 0; i < cols; i++) {
          const x = turned ? cols - 1 - i : i;
          const k = y * cols + x;
          for (const [dx, dy] of [[turned ? 1 : -1, 0], [-1, back ? 1 : -1], [0, back ? 1 : -1], [1, back ? 1 : -1]]) {
            if (x + dx < 0 || x + dx >= cols || y + dy < 0 || y + dy >= rows) continue;
            const from = near[(y + dy) * cols + x + dx];
            if (from >= 0 && (near[k] < 0 || at(from, x, y) < at(near[k], x, y))) near[k] = from;
          }
        }
      }
    }
  }
  for (let k = 0; k < near.length; k++) off[k] = near[k] < 0 ? 0 : at(near[k], k % cols, (k / cols) | 0);
  yield;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (!walkable[y][x]) continue;
      const from = x;
      let middle = 0;
      for (; x < cols && walkable[y][x]; x++) middle = Math.max(middle, off[y * cols + x]);
      for (let i = from; i < x; i++) {
        const k = y * cols + i;
        if (near[k] < 0 || off[k] > middle * (1 - 1 / zoom)) continue;
        const [bx, by] = [near[k] % cols, (near[k] / cols) | 0];
        walkable[y][i] = false;
        regionColor[y][i] = regionColor[by][bx];
        biomeOverride[y][i] = biomeOverride[by][bx];
        closed.push({ x: i, y });
      }
    }
  }
  return closed;
}

const isHouse = ({ source }: ArenaPlace) => source.biome.wallTheme === 'rock';

// Where the camera of a fight stands on the map, so that the player's crystal is over the
// tile the player stands on.
export interface ArenaCamera {
  camX: number;
  camY: number;
  zoom: number;
}
// The land grows only where the graphics card keeps it with its heights, and a house is as
// large as it is.
export function arenaCamera(scene: Phaser.Scene, place: ArenaPlace): ArenaCamera {
  const { source, at, goal } = place;
  const zoom = hasRelief(scene) && !place.country ? place.zoom : 1;
  const { player, opponent, reach } = clearingAt(zoom);
  const lane = isHouse(place) ? Math.min(at.x, source.walkable[0].length - HOUSE_RIGHT) : at.x;
  // Half a tile of a land that is larger would be seen beside the crystal.
  const whole = zoom === 1 ? Math.round : (v: number) => v;
  return {
    zoom,
    // At the map's left border the fight moves in as far as the clearing needs.
    camX: whole(Math.max(lane, reach.player) - player.lane),
    // Beside the pass the opponent stands in it, with the next world behind.
    camY: whole(Math.max(at.y + player.ahead, goal.y + PASS_ROWS + opponent.ahead + reach.opponent)),
  };
}

// The map with the clearing in it. The map goes on to the right by as much as the clearing
// needs.
function* clear(place: ArenaPlace, { camX, camY, zoom }: ArenaCamera): Steps<{ cols: number; source: TerrainSource }> {
  const { source, at } = place;
  const rand = seededRandom(hashSeed(`arena-${at.x},${at.y}`));
  const house = isHouse(place);
  const clearing = clearingAt(zoom);
  const { foot, player, opponent, reach } = clearing;
  const cols = source.walkable[0].length;
  const more = Math.max(0, Math.ceil(camX + opponent.lane + reach.opponent + 3) - cols);
  const wider = <T>(rows: T[][], fill: (row: T[]) => T) => rows.map((row) => [...row, ...Array.from({ length: more }, () => fill(row))]);
  const walkable = wider(source.walkable, () => false);
  const regionColor = wider(source.regionColor, (row) => row[cols - 1]);
  const biomeOverride = wider(source.biomeOverride, () => null);
  // Where the road runs along the border of the Winding Borders, the land beyond
  // it belongs to the phase nearest along the border: no ground lies between two.
  for (let y = 0; more && y < regionColor.length; y++) {
    if (source.regionColor[y][cols - 1] !== null) continue;
    for (let d = 1; d < regionColor.length; d++) {
      const tint = [y - d, y + d].map((row) => source.regionColor[row]?.[cols - 1] ?? null).find(isDomainTint);
      if (tint === undefined) continue;
      regionColor[y].fill(tint, cols);
      break;
    }
  }
  const closed = zoom > 1 ? yield* narrow(walkable, regionColor, biomeOverride, zoom) : [];
  const waves = Array.from({ length: 3 }, (_, i) => ({ k: 2 + i, phase: 2 * Math.PI * rand(), high: 0.5 / (1 + i) }));
  const from = { x: Math.min(cols - 1, Math.max(0, at.x)), y: Math.min(walkable.length - 1, Math.max(0, at.y)) };
  const cleared: GridPoint[] = [];
  const open = (x: number, y: number) => {
    walkable[y][x] = true;
    cleared.push({ x, y });
    regionColor[y][x] = source.regionColor[from.y][from.x];
    biomeOverride[y][x] = source.biomeOverride[from.y][from.x];
  };
  const [lanes, aheads] = [[foot.lane, player.lane, opponent.lane], [foot.ahead, player.ahead, opponent.ahead]];
  const within = (v: number, all: number[], reach: number) => v >= Math.min(...all) - reach && v <= Math.max(...all) + reach;
  for (let y = 0; y < walkable.length; y++) {
    if (y % 8 === 0) yield;
    for (let x = 0; x < walkable[0].length; x++) {
      if (walkable[y][x]) continue;
      const [lane, ahead] = [x - camX, camY - y];
      // In a house the floor keeps straight edges.
      if (house) {
        if (within(lane, lanes, HOUSE_REACH) && within(ahead, aheads, HOUSE_REACH)) open(x, y);
        continue;
      }
      const off = offClearing(clearing, lane, ahead);
      const angle = Math.atan2(ahead - 6 / zoom, lane - 2 / zoom);
      const edge = waves.reduce((sum, w) => sum + w.high * Math.sin(w.k * angle + w.phase), 0) / zoom;
      if (off > edge + PIT_MARGIN / zoom) continue;
      // A pit that reaches into the clearing goes whole, or a sliver of it stays.
      for (const p of source.walkable[y]?.[x] === false ? pitAt(source.walkable, x, y) : []) open(p.x, p.y);
      if (off <= edge) open(x, y);
    }
  }
  // A bay the clearing cuts off from its land would stay as a hole in the floor.
  for (const { x, y } of [...cleared]) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (walkable[y + dy]?.[x + dx] !== false) continue;
      const rest = pitAt(walkable, x + dx, y + dy);
      if (rest.length <= REMNANT_TILES) for (const p of rest) open(p.x, p.y);
    }
  }
  yield;
  // What was closed belongs to the land beside the road, or it is a hole in the floor.
  const joined = new Set<GridPoint>();
  if (closed.length) {
    const own = new Map(closed.map((p) => [p.y * 1024 + p.x, p]));
    for (let grew = true; grew; ) {
      grew = false;
      for (const p of closed) {
        if (joined.has(p) || walkable[p.y][p.x]) continue;
        const land = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
          const [x, y] = [p.x + dx, p.y + dy];
          if (walkable[y]?.[x] !== false) return false;
          const next = own.get(y * 1024 + x);
          return !next || joined.has(next);
        });
        if (land) {
          joined.add(p);
          grew = true;
        }
      }
    }
    for (const p of closed) {
      if (walkable[p.y][p.x] || joined.has(p)) continue;
      walkable[p.y][p.x] = true;
      regionColor[p.y][p.x] = source.regionColor[p.y][p.x];
      biomeOverride[p.y][p.x] = source.biomeOverride[p.y][p.x];
    }
  }
  oneState(source, walkable, regionColor, cleared, from);
  return { cols, source: { ...source, walkable, regionColor, biomeOverride } };
}

// A place for a fight that did not start on a map: the middle of one of the
// world's own.
export function somePlace(world: number, zoom = 1): ArenaPlace {
  const { w, h } = gridDimsFor(1, isRoomy(world, 'metal'));
  const start = { x: Math.floor(w / 2), y: h - 5 };
  const map = generateWorldMap(w, h, start, world, worldScale(1), 'metal');
  const row = Math.round((map.mid.y + start.y) / 2);
  const lanes = map.walkable[row].flatMap((open, x) => (open ? [x] : []));
  return {
    source: { ...map, midTile: map.mid, flowerMap: [], biome: getBiome(world), endsAtCliff: false, next: BIOMES[world + 1] ?? null },
    at: { x: lanes[lanes.length >> 1] ?? map.mid.x, y: row },
    goal: map.goal,
    entrance: start.y,
    zoom,
  };
}

// How far the floor's colour goes toward that of the land beside it. A road much
// paler than its land is the loudest thing in the picture, louder than the crystals
// and their plates (scripts/greyscale-check.mjs).
const FLOOR_PULL = 0.24;
const arenaBiome = (biome: Biome): Biome => ({ ...biome, path: blend(biome.path, biome.ground, FLOOR_PULL) });

// What a fight at a place stands on, all that is worked out before anything is drawn.
export interface ArenaGround extends ArenaCamera {
  place: ArenaPlace;
  // How wide the map is without what the clearing adds to it.
  cols: number;
  source: TerrainSource;
  biome: Biome;
  world: number;
  plan: TerrainPlan;
  // None where the land is drawn on the level.
  relief: Relief | null;
}
const hasRelief = (scene: Phaser.Scene) => !vectorsByPhaser(scene) && !LEVEL_LAND;

// Leaves the dimensions of the map as those of the arena's.
function* groundSteps(scene: Phaser.Scene, ofWorld: number, place: ArenaPlace): Steps<ArenaGround> {
  const { country } = place;
  const world = country?.number ?? ofWorld;
  const camera = arenaCamera(scene, place);
  const { source, cols } = yield* clear(place, camera);
  const biome = arenaBiome(source.biome);
  setActiveGridDims(source.walkable[0].length, source.walkable.length);
  const plan = yield* planSteps({ ...source, biome });
  if (!country) bare(plan, camera);
  yield;
  const ground = { place, ...camera, cols, source, biome, world, plan, relief: null };
  return hasRelief(scene) ? { ...ground, relief: yield* heightsOf(ground) } : ground;
}

// The ground of the clearing lies as high as that under the eye, so that the feet of both are
// on it, and goes over into the land round it within so many tiles. The lower the eye is, the
// more one sees of a rise between the two.
const LEVEL_GOES = 3;
function* heightsOf({ place, camX, camY, zoom, source, world, plan }: ArenaGround): Steps<Relief> {
  const relief = yield* reliefSteps(plan, place.country?.neighbours ?? neighboursOf(world, source.endsAtCliff), reliefSeed(place.source.walkable, world), { x: camX, y: camY, stoop: stoopFor(zoom) });
  if (zoom === 1) return relief;
  const { x0, y0, w, h, height, light } = relief;
  const clearing = clearingAt(zoom);
  const flat = heightOf(relief, camX, camY);
  const [i0, i1] = [Math.max(0, Math.floor(camX - x0 - 16)), Math.min(w - 1, Math.ceil(camX - x0 + 16))];
  for (let j = Math.max(0, Math.floor(camY - y0 - 16)); j < Math.min(h, camY - y0 + 8); j++) {
    for (let i = i0; i <= i1; i++) {
      const off = offClearing(clearing, x0 + i - camX, camY - y0 - j);
      if (off >= LEVEL_GOES) continue;
      const t = Math.max(0, off / LEVEL_GOES);
      const own = t * t * (3 - 2 * t);
      const k = j * w + i;
      height[k] = flat + (height[k] - flat) * own;
      light[k] = 1 + (light[k] - 1) * own;
    }
  }
  return relief;
}

const seeFrom = ({ relief, camX, camY, zoom }: ArenaGround) => setRelief(relief, camX, camY, stoopFor(zoom));

// Works all the rows of an arena's land out, before a layer for it is there.
function* rowsOf(scene: Phaser.Scene, ground: ArenaGround, playerColor: number, look: WorldLook | null): Steps<void> {
  seeFrom(ground);
  // What is built takes only its scene from the layer.
  const layer = { scene } as Phaser.GameObjects.Graphics;
  yield* landAhead({ ...viewOf(ground, playerColor, look), gfx: layer, standing: layer, front: layer, groundAir: null, mist: null, now: 0 });
}

// What the terrain's own painting is told of the arena, without the layers it draws on.
function viewOf({ place, camX, camY, source, biome, world, plan }: ArenaGround, playerColor: number, look: WorldLook | null) {
  const { goal, entrance, country } = place;
  const ahead = routeShare(camY, entrance, goal.y);
  return {
    avatar: null,
    arena: true,
    whole: !!look,
    plan,
    camX,
    camY,
    biome,
    world,
    // The guardian's light is out of view.
    midTile: { x: 0, y: -DRAW_DISTANCE_TILES },
    playerColor,
    hazeBlend: forwardHazeBlend(world, ahead),
    ahead,
    hazeCache: new Map<number, number>(),
    look,
    // Shut, and in the last world with no road beyond it.
    gate: { row: goal.y, lane: goal.x - camX, halfTiles: PASS_HALF_WIDTH + 0.5, open: !!place.end, reveal: 0, next: country ? null : (BIOMES[world + 1] ?? (look && !source.endsAtCliff ? biome : null)) },
    overlook: source.endsAtCliff ? overlookAt(camX, camY, { x: goal.x, y: source.edgeRow ?? goal.y }) : null,
  };
}

// The arena of a fight that may be about to begin. The panel before a fight is read for
// some seconds, and in these its ground is worked out a little in every frame of the
// world behind the panel: the clearing, the plan, the heights and the rows of the land,
// which are most of the frame that the fight begins in. Nothing is drawn here. The fight
// takes what there is of it and works out the rest itself.
let ready: { place: ArenaPlace; ofWorld: number; ground: ArenaGround | null } | null = null;

export function readyArena(scene: Phaser.Scene, ofWorld: number, place: ArenaPlace, playerColor: number, look: WorldLook | null, reading: () => boolean, road?: Road) {
  const mine: NonNullable<typeof ready> = { place, ofWorld, ground: null };
  ready = mine;
  const work = (function* (): Steps<void> {
    if (road) yield* paintMotif(scene, road);
    const ground = yield* groundSteps(scene, ofWorld, place);
    mine.ground = ground;
    if (ground.relief) yield* rowsOf(scene, ground, playerColor, look);
  })();
  // The world behind the panel goes on meanwhile, on a map and heights of its own.
  let [cols, rows] = [gridW(), gridH()];
  const go = () => {
    const [ownCols, ownRows, relief] = [gridW(), gridH(), keepRelief()];
    setActiveGridDims(cols, rows);
    const { ground } = mine;
    if (ground) seeFrom(ground);
    forgetRowColors();
    const until = performance.now() + sliceOf(scene);
    let done = false;
    while (!done && performance.now() < until) done = !!work.next().done;
    [cols, rows] = [gridW(), gridH()];
    setActiveGridDims(ownCols, ownRows);
    relief();
    forgetRowColors();
    return done;
  };
  const step = () => {
    if (ready === mine && !reading()) ready = null;
    if (ready !== mine || go()) stop();
  };
  // Both go together, since each of them holds the whole ground.
  const stop = () => {
    scene.events.off(Phaser.Scenes.Events.UPDATE, step);
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, stop);
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, step);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, stop);
}

// Whether the two are one place on one map. A scene lets go of a grid that it changes, so
// the same grid is the same map.
function samePlace(a: ArenaPlace, b: ArenaPlace): boolean {
  const same = <T extends object>(p: T, q: T) => (Object.keys(q) as (keyof T)[]).every((key) => p[key] === q[key]);
  return same(a.source, b.source) && same(a.at, b.at) && same(a.goal, b.goal) && a.entrance === b.entrance && a.zoom === b.zoom && a.country === b.country;
}

// The ground for a fight at a place, the one made ready where it is that.
function groundFor(scene: Phaser.Scene, ofWorld: number, place: ArenaPlace): ArenaGround {
  const made = ready?.ofWorld === ofWorld && samePlace(ready.place, place) ? ready.ground : null;
  ready = null;
  return made ?? allOf(groundSteps(scene, ofWorld, place));
}

// Draws the land and what stands behind it, everything but the sky, and returns
// the layers in their order. They are drawn once, at the moment `now`.
export function addArenaLand(scene: Phaser.Scene, ofWorld: number, place: ArenaPlace, playerColor: number, now: number, look: WorldLook | null = null) {
  const ground = groundFor(scene, ofWorld, place);
  return { ...allOf(drawLand(scene, ground, playerColor, now, look)), ground };
}

// Everything that the drawing of a land goes by beside its view, and what puts it there again.
function keepDrawing(): () => void {
  const [cols, rows, { x0, x1 }, relief, lands] = [gridW(), gridH(), frame, keepRelief(), keepLands()];
  return () => {
    setActiveGridDims(cols, rows);
    setFrame(x0, x1);
    relief();
    lands();
  };
}

// Does work on a land in steps, without a trace of it on what is drawn between two of them.
export function* aside<T>(work: Steps<T>): Steps<T> {
  let own: (() => void) | null = null;
  for (;;) {
    const usual = keepDrawing();
    own?.();
    forgetRowColors();
    const step = work.next();
    own = keepDrawing();
    usual();
    forgetRowColors();
    if (step.done) return step.value;
    yield;
  }
}

// Whether the land of an arena can go on past what is painted of it (`landBeside`). A
// house ends at its walls, and the level land is as wide as the screen.
export const goesOn = ({ relief, place }: ArenaGround) => !!relief && !place.country;

// The land of an arena between two of its x, past the right edge of what is painted: the
// same land in the same perspective. Only in `aside`.
export function* landBeside(scene: Phaser.Scene, ground: ArenaGround, playerColor: number, now: number, look: WorldLook | null, x0: number, x1: number): Steps<ArenaLand> {
  setActiveGridDims(ground.source.walkable[0].length, ground.source.walkable.length);
  setFrame((x0 - X0) / ARENA_SCALE, (x1 - X0) / ARENA_SCALE);
  // Its rows are wider, so they are not those of the arena.
  const own = { ...ground, plan: { ...ground.plan } };
  own.relief = yield* heightsOf(own);
  yield* rowsOf(scene, own, playerColor, look);
  yield;
  return yield* drawLand(scene, own, playerColor, now, look);
}

type Layer = Phaser.GameObjects.Graphics | Phaser.GameObjects.Image;
interface ArenaLand {
  layers: Layer[];
  air: number;
  horizonY: number;
}

// Rests with these out of view.
export function* outOfView(layers: Phaser.GameObjects.GameObject[]): Steps<void> {
  const shown = (layers as Layer[]).filter((layer) => layer.visible);
  for (const layer of shown) layer.setVisible(false);
  yield;
  for (const layer of shown) layer.setVisible(true);
}

function* drawLand(scene: Phaser.Scene, ground: ArenaGround, playerColor: number, now: number, look: WorldLook | null): Steps<ArenaLand> {
  const { camX, camY, cols, source, world } = ground;
  const { goal, entrance, country } = ground.place;
  const { place } = ground;
  const from = scene.children.length;

  setActiveGridDims(cols, source.walkable.length);
  const nextSky = addNextSky(scene, world, look);
  const layer = () => look?.layer(scene) ?? addFastGraphics(scene);
  // The sea behind World 10 lies behind all of the land, and the one of the first shore before
  // the far country.
  const behindLand = !!source.coast?.north;
  let sea = behindLand ? place.sea?.(scene) : undefined;
  const risen = behindLand ? place.risen?.(scene) : undefined;
  const farGround = addFarGround(scene, look);
  const farFrom = scene.children.length;
  const horizon = country ? null : addHorizon(scene, world, nextSky, look, source.coast, entrance);
  const farThings = scene.children.list.slice(farFrom);
  if (!behindLand) sea = place.sea?.(scene);
  const gfx = look?.layer(scene) ?? addLandLayer(scene);
  risen?.raisePath();
  const groundAir = gfx instanceof LandLayer ? null : addGroundAir(scene, 'arena-ground-air');
  // As in the world (OverworldScene.ts): over the air of the level land, or behind it.
  if (groundAir && !horizon?.mist) for (const thing of farThings) scene.children.bringToTop(thing);
  const standing = layer();
  const front = layer();
  const land = scene.children.list.slice(from);
  const rest = () => outOfView(land);
  yield* rest();

  setActiveGridDims(source.walkable[0].length, source.walkable.length);
  seeFrom(ground);
  const told = viewOf(ground, playerColor, look);
  const { ahead, hazeBlend } = told;
  look?.follow({ ahead, hazeBlend, camX, camY, now });
  const view: TerrainView = {
    ...told,
    gfx,
    standing,
    front,
    groundAir,
    mist: horizon?.mist ?? null,
    now,
  };
  const air = look?.air ?? skylineAir(view);
  horizon?.follow({ lane: camX - (cols - 1) / 2, walked: entrance - camY, left: camY - goal.y, ahead, air, now });
  sea?.follow(view, air);
  risen?.follow(camX, camY, air, ahead);
  drawFarGround(farGround, view, () => {
    if (!country) drawSkyMotifs(farGround, view);
    drawBackdrop(farGround, view);
  });
  yield* rest();
  drawTerrain(view);
  yield* rest();
  const last = scene.children.length;
  if (place.end) new WorldsEnd(scene, place.end).follow({ camX, camY, now, sight: ARENA_SIGHT });
  land.push(...scene.children.list.slice(last));
  const own = country?.layers(scene, camX, camY, now, (x, y) => !source.walkable[y]?.[x]);
  setRelief(null, 0, 0);

  const floor = land.indexOf(farGround) + 1;
  const layers = [...land.slice(0, floor), ...(own?.behind ?? []), ...land.slice(floor), ...(own?.before ?? [])] as Layer[];
  // They are baked in the order of the scene's list.
  if (own) layers.forEach((layer, i) => scene.children.moveTo(layer.setDepth(0), from + i));
  for (const o of layers) o.setPosition(X0 + ARENA_SCALE * o.x, Y0 + ARENA_SCALE * o.y).setScale(ARENA_SCALE * o.scaleX, ARENA_SCALE * o.scaleY);
  // The horizon is the skyline, or as high as the eye where there is only the dark past
  // the edge of the land.
  return { layers, air, horizonY: source.endsAtCliff ? Y0 + ARENA_SCALE * HORIZON_Y : ARENA_HORIZON_Y };
}
