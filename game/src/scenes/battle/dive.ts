import type Phaser from 'phaser';
import { CANVAS_H, CANVAS_W } from '../../config/screen';
import { FOCAL, HORIZON_Y, LANE_PX } from '../../art/perspective';
import { CAMERA_BACK_TILES, TILE_SCALE } from '../overworld/projection';
import { stoopFor } from '../overworld/terrain/relief';
import type { ArenaCamera } from './arenaLand';
import { ARENA_SCALE, X0, Y0 } from './arenaLand';
import { BOSS_CRYSTAL_SIZE, BOSS_OPPONENT_POS, PLAYER_CRYSTAL_SIZE, PLAYER_POS, SHADOW_DROP } from './hud';

// The way between the road and a fight. The map that one walks on is a small model of the
// land, and a fight shows the very spot at its real size, so the camera of the road goes down
// into that spot until it sees what the arena shows, and there the arena takes its place. All
// of it is the drawing of the road from another place, so a frame of it costs what a step costs.
// After a fight the camera rises from the ground to its place over the road.

// How long the two take. The dive takes the place of a cover that closes, and the rise goes on
// under one that lifts.
export const DIVE_MS = 540;
export const RISE_MS = 520;
// How deep the camera still is when the road comes back.
export const RISE_FROM = 0.7;

// The point of the frame that stays where it is as the arena's enlargement comes on.
const STILL = { x: X0 / (1 - ARENA_SCALE), y: Y0 / (1 - ARENA_SCALE) };
const into = (at: number, still: number, by: number) => still + (at - still) / by;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export interface Pose {
  camX: number;
  camY: number;
  stoop: number;
  // By how much the whole frame is enlarged about `STILL`, by the scene's own camera.
  zoom: number;
  // The ground that the player's crystal is over, in the frame and in tiles from the camera,
  // its size against that on the road, and how high it is over the ground.
  x: number;
  y: number;
  lane: number;
  ahead: number;
  size: number;
  over: number;
}

// The view a share `t` of the way down, for a player on `at` whose feet are at `groundY` on the
// road. `enlarged` for the way into the fight, where the player's crystal goes over to its place
// in the arena. On the way back it stays where the road has it.
// A crystal of the road is as high over the ground as it is large.
export function poseAt(t: number, to: ArenaCamera, at: { x: number; y: number }, groundY: number, roadSize: number, enlarged = true): Pose {
  const at1 = enlarged ? { x: PLAYER_POS.x, y: PLAYER_POS.y + SHADOW_DROP } : { x: CANVAS_W / 2, y: groundY };
  const seen = (share: number) => {
    const low = to.zoom ** share;
    const zoom = enlarged ? ARENA_SCALE ** share : 1;
    const x = into(mix(CANVAS_W / 2, at1.x, share), STILL.x, zoom);
    const y = into(mix(groundY, at1.y, share), STILL.y, zoom);
    const scale = (low * (y - HORIZON_Y)) / (CANVAS_H - HORIZON_Y);
    const lane = (x - CANVAS_W / 2) / (TILE_SCALE * LANE_PX * scale);
    const ahead = (FOCAL / scale - FOCAL) / TILE_SCALE - CAMERA_BACK_TILES;
    return { low, zoom, x, y, lane, ahead, camX: at.x - lane, camY: at.y + ahead };
  };
  const now = seen(t);
  // Beside a border or a pass the arena moves in, and the camera goes there on the way. The
  // crystal goes with it, since the fight has it at the same place of the frame everywhere.
  const end = enlarged ? seen(1) : null;
  return {
    camX: now.camX + (end ? (to.camX - end.camX) * t : 0),
    camY: now.camY + (end ? (to.camY - end.camY) * t : 0),
    stoop: stoopFor(now.low),
    zoom: now.zoom,
    x: now.x,
    y: now.y,
    lane: now.lane,
    ahead: now.ahead,
    size: enlarged ? mix(1, PLAYER_CRYSTAL_SIZE / roadSize, t) / now.zoom : 1,
    over: mix(roadSize, enlarged ? SHADOW_DROP : roadSize, t) / now.zoom,
  };
}

// Where a golem of the road is on its way to its place in the arena.
export function golemAt(t: number, zoom: number, container: Phaser.GameObjects.Container, roadSize: number, roadFoot: number) {
  const size = BOSS_CRYSTAL_SIZE / roadSize / zoom;
  const [x, y] = [into(BOSS_OPPONENT_POS.x, STILL.x, zoom), into(BOSS_OPPONENT_POS.y + SHADOW_DROP, STILL.y, zoom)];
  const foot = mix(container.y + roadFoot * container.scaleX, y, t);
  container.setScale(mix(container.scaleX, size, t));
  container.setPosition(mix(container.x, x, t), foot - roadFoot * container.scaleX);
}

// Sets the scene's own camera for a pose.
export function lookAt(camera: Phaser.Cameras.Scene2D.Camera, zoom: number) {
  camera.setOrigin(STILL.x / CANVAS_W, STILL.y / CANVAS_H).setZoom(zoom);
}

// Whether the browser is asked for little motion.
export const stillness = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
