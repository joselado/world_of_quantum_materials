import Phaser from 'phaser';
import { BIOMES, getBiome } from '../../art/biomes';
import type { Biome } from '../../art/biomes';
import { CANVAS_H, CANVAS_W } from '../../config/screen';
import { addFastGraphics } from '../../art/fastGraphics';
import { blend, hashSeed, seededRandom } from '../../art/colors';
import { FOCAL, HORIZON_Y, LANE_PX } from '../../art/perspective';
import { generateWorldMap } from '../../world/mapgen';
import { PASS_HALF_WIDTH, scaleOfGrid } from '../../world/generators/shared';
import type { GridPoint } from '../../world/mapgen';
import { isDomainTint } from '../../world/generators/world3';
import { isSeaTint } from '../../world/generators/world6';
import { addHorizon, addNextSky } from '../overworld/farLand';
import { CAMERA_BACK_TILES, DRAW_DISTANCE_TILES, SKYLINE_Y, TILE_SCALE, gridH, gridW, setActiveGridDims } from '../overworld/projection';
import { drawOverlook, drawSkyMotifs, forwardHazeBlend, overlookAt, routeShare, skylineAir } from '../overworld/sky';
import { LandLayer, addLandLayer } from '../overworld/terrain/landMesh';
import { dropOf } from '../overworld/terrain/landRows';
import { drawTerrain } from '../overworld/terrain/paint';
import { buildTerrainPlan } from '../overworld/terrain/plan';
import type { TerrainSource } from '../overworld/terrain/plan';
import { LEVEL_LAND, buildRelief, neighboursOf, reliefSeed, setRelief } from '../overworld/terrain/relief';
import type { Neighbours } from '../overworld/terrain/relief';
import type { WorldLook } from '../../ultraquantum';
import type { TerrainView } from '../overworld/terrain/types';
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
const ARENA_SCALE = 1.46;
export const ARENA_HORIZON_Y = 124;
const X0 = FIELD_W / 2 - (CANVAS_W / 2) * ARENA_SCALE;
const Y0 = ARENA_HORIZON_Y - SKYLINE_Y * ARENA_SCALE;

// The ground under a point of the arena: lanes from the camera, and tiles ahead.
function groundAt(x: number, y: number) {
  const scale = ((y - Y0) / ARENA_SCALE - HORIZON_Y) / (CANVAS_H - HORIZON_Y);
  return {
    lane: ((x - X0) / ARENA_SCALE - CANVAS_W / 2) / (TILE_SCALE * LANE_PX * scale),
    ahead: (FOCAL / scale - FOCAL) / TILE_SCALE - CAMERA_BACK_TILES,
  };
}
const PLAYER_AT = groundAt(PLAYER_POS.x, PLAYER_POS.y + SHADOW_DROP);
const OPPONENT_AT = groundAt(OPPONENT_POS.x, OPPONENT_POS.y + SHADOW_DROP);
// The clearing runs from in front of the frame past the player to the opponent.
const CLEARING = [{ lane: 0, ahead: -4 }, PLAYER_AT, OPPONENT_AT];
const CLEARING_REACH = 3.4;
// Rows of ground kept between the clearing and the pass.
const PASS_ROWS = 1;

const toSegment = (lane: number, ahead: number, a: { lane: number; ahead: number }, b: { lane: number; ahead: number }) => {
  const [u, v] = [b.lane - a.lane, b.ahead - a.ahead];
  const t = Math.min(1, Math.max(0, ((lane - a.lane) * u + (ahead - a.ahead) * v) / (u * u + v * v)));
  return Math.hypot(lane - a.lane - t * u, ahead - a.ahead - t * v);
};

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

// The map with the clearing in it, and where the camera stands on it. The map goes
// on to the right by as much as the clearing needs.
function clear(place: ArenaPlace) {
  const { source, at, goal } = place;
  const rand = seededRandom(hashSeed(`arena-${at.x},${at.y}`));
  // At the map's left border the fight moves in as far as the clearing needs.
  const camX = Math.max(Math.round(at.x - PLAYER_AT.lane), Math.ceil(CLEARING_REACH - PLAYER_AT.lane));
  // Beside the pass the opponent stands in it, with the next world behind.
  const camY = Math.max(at.y + Math.round(PLAYER_AT.ahead), goal.y + PASS_ROWS + Math.ceil(OPPONENT_AT.ahead + CLEARING_REACH));
  const cols = source.walkable[0].length;
  const more = Math.max(0, Math.ceil(camX + OPPONENT_AT.lane + CLEARING_REACH + 3) - cols);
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
  const waves = Array.from({ length: 3 }, (_, i) => ({ k: 2 + i, phase: 2 * Math.PI * rand(), high: 0.5 / (1 + i) }));
  const from = { x: Math.min(cols - 1, Math.max(0, at.x)), y: Math.min(walkable.length - 1, Math.max(0, at.y)) };
  const cleared: GridPoint[] = [];
  const open = (x: number, y: number) => {
    walkable[y][x] = true;
    cleared.push({ x, y });
    regionColor[y][x] = source.regionColor[from.y][from.x];
    biomeOverride[y][x] = source.biomeOverride[from.y][from.x];
  };
  for (let y = 0; y < walkable.length; y++) {
    for (let x = 0; x < walkable[0].length; x++) {
      if (walkable[y][x]) continue;
      const [lane, ahead] = [x - camX, camY - y];
      const off = Math.min(toSegment(lane, ahead, CLEARING[0], CLEARING[1]), toSegment(lane, ahead, CLEARING[1], CLEARING[2]));
      const angle = Math.atan2(ahead - 6, lane - 2);
      const edge = CLEARING_REACH + waves.reduce((sum, w) => sum + w.high * Math.sin(w.k * angle + w.phase), 0);
      if (off > edge + PIT_MARGIN) continue;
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
  oneState(source, walkable, regionColor, cleared, from);
  return { camX, camY, cols, source: { ...source, walkable, regionColor, biomeOverride } };
}

// A place for a fight that did not start on a map: the middle of one of the
// world's own.
export function somePlace(world: number): ArenaPlace {
  const start = { x: Math.floor(gridW() / 2), y: gridH() - 5 };
  const map = generateWorldMap(gridW(), gridH(), start, world, scaleOfGrid(gridH()), 'metal');
  const row = Math.round((map.mid.y + start.y) / 2);
  const lanes = map.walkable[row].flatMap((open, x) => (open ? [x] : []));
  return {
    source: { ...map, midTile: map.mid, flowerMap: [], biome: getBiome(world), endsAtCliff: false, next: BIOMES[world + 1] ?? null },
    at: { x: lanes[lanes.length >> 1] ?? map.mid.x, y: row },
    goal: map.goal,
    entrance: start.y,
  };
}

// How far the floor's colour goes toward that of the land beside it. A road much
// paler than its land is the loudest thing in the picture, louder than the crystals
// and their plates (scripts/greyscale-check.mjs).
const FLOOR_PULL = 0.24;
const arenaBiome = (biome: Biome): Biome => ({ ...biome, path: blend(biome.path, biome.ground, FLOOR_PULL) });

// Draws the land and what stands behind it, everything but the sky, and returns
// the layers in their order. They are drawn once, at the moment `now`.
export function addArenaLand(scene: Phaser.Scene, ofWorld: number, place: ArenaPlace, playerColor: number, route: number[], now: number, look: WorldLook | null = null) {
  const { camX, camY, cols, source } = clear(place);
  const { goal, entrance, country } = place;
  const world = country?.number ?? ofWorld;
  const biome = arenaBiome(source.biome);
  const ahead = routeShare(camY, entrance, goal.y);
  const from = scene.children.length;

  setActiveGridDims(cols, source.walkable.length);
  const nextSky = addNextSky(scene, world, look);
  const layer = () => look?.layer(scene) ?? addFastGraphics(scene);
  const motifs = layer();
  const horizon = source.endsAtCliff || country ? null : addHorizon(scene, world, nextSky, look);
  const overlook = source.endsAtCliff ? scene.add.graphics() : null;
  const gfx = look?.layer(scene) ?? addLandLayer(scene);
  const standing = layer();
  const front = layer();

  setActiveGridDims(source.walkable[0].length, source.walkable.length);
  const plan = buildTerrainPlan({ ...source, biome });
  setRelief(gfx instanceof LandLayer && !LEVEL_LAND ? buildRelief(plan, country?.neighbours ?? neighboursOf(world, source.endsAtCliff), reliefSeed(place.source.walkable, world), { x: camX, y: camY }) : null, camX, camY);
  const hazeBlend = forwardHazeBlend(world, ahead);
  look?.follow({ ahead, hazeBlend, camX, camY, now });
  const view: TerrainView = {
    gfx,
    standing,
    front,
    avatar: null,
    arena: true,
    plan,
    camX,
    camY,
    biome,
    world,
    // The guardian's light is out of view.
    midTile: { x: 0, y: -DRAW_DISTANCE_TILES },
    playerColor,
    now,
    hazeBlend,
    ahead,
    hazeCache: new Map(),
    look,
    // Shut, and in the last world with no road beyond it.
    gate: { row: goal.y, lane: goal.x - camX, halfTiles: PASS_HALF_WIDTH + 0.5, open: false, reveal: 0, next: country ? null : (BIOMES[world + 1] ?? (look && biome)) },
    route,
    overlook: source.endsAtCliff ? overlookAt(camX, camY, goal) : null,
  };
  const air = look?.air ?? skylineAir(view);
  horizon?.follow({ lane: camX - (cols - 1) / 2, walked: entrance - camY, left: camY - goal.y, ahead, air, now });
  if (!country) drawSkyMotifs(motifs, view);
  if (overlook) drawOverlook(overlook, view, dropOf(biome.wallTheme));
  drawTerrain(view);
  const land = scene.children.list.slice(from);
  const own = country?.layers(scene, camX, camY, now, (x, y) => !source.walkable[y]?.[x]);
  setRelief(null, 0, 0);

  const layers = [...(own?.behind ?? []), ...land, ...(own?.before ?? [])] as (Phaser.GameObjects.Graphics | Phaser.GameObjects.Image)[];
  // They are baked in the order of the scene's list.
  if (own) layers.forEach((layer, i) => scene.children.moveTo(layer.setDepth(0), from + i));
  for (const o of layers) o.setPosition(X0 + ARENA_SCALE * o.x, Y0 + ARENA_SCALE * o.y).setScale(ARENA_SCALE * o.scaleX, ARENA_SCALE * o.scaleY);
  // The horizon is the skyline, or as high as the eye where a plane goes on far
  // below a cliff.
  return { layers, air, horizonY: source.endsAtCliff ? Y0 + ARENA_SCALE * HORIZON_Y : ARENA_HORIZON_Y };
}
