import type Phaser from 'phaser';
import { CANVAS_H, CANVAS_W } from '../../config/screen';
import { FOCAL, HORIZON_Y, LANE_PX } from '../../art/perspective';
import { CAMERA_BACK_TILES, SKYLINE_Y, TILE_SCALE, projectStanding } from '../overworld/projection';
import { stoopFor } from '../overworld/terrain/relief';
import type { ArenaCamera } from './arenaLand';
import { ARENA_HORIZON_Y, ARENA_SCALE, X0, Y0, groundAt } from './arenaLand';
import { BOSS_CRYSTAL_SIZE, BOSS_OPPONENT_POS, OPPONENT_POS, PLAYER_CRYSTAL_SIZE, PLAYER_POS, SHADOW_DROP, WILD_CRYSTAL_SIZE } from './hud';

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

// Where an opponent stands in the arena: the middle of what is drawn of it, the ground under it,
// and its size against that of its sprite on the road.
export interface Stand {
  x: number;
  y: number;
  ground: number;
  scale: number;
}
export const wildStand = (roadSize: number): Stand => ({ ...OPPONENT_POS, ground: OPPONENT_POS.y + SHADOW_DROP, scale: WILD_CRYSTAL_SIZE / roadSize });
export function golemStand(roadSize: number, roadFoot: number): Stand {
  const [ground, scale] = [BOSS_OPPONENT_POS.y + SHADOW_DROP, BOSS_CRYSTAL_SIZE / roadSize];
  return { x: BOSS_OPPONENT_POS.x, y: ground - roadFoot * scale, ground, scale };
}

// The opponent goes over the land from the tile `from`, where it was met, to the one that is
// under its place in the arena, so that it is there when the camera is. The ground under it in
// the view of a pose, in tiles from the camera and on the frame, and `level` where it is on the
// frame as level land.
export function wayOf(t: number, pose: Pose, to: ArenaCamera, from: { x: number; y: number }, { x, ground }: Stand) {
  const at = groundAt(x, ground, to.zoom);
  const lane = mix(from.x, to.camX + at.lane, t) - pose.camX;
  const ahead = pose.camY - mix(from.y, to.camY - at.ahead, t);
  const foot = projectStanding(lane, ahead);
  return { lane, ahead, ...foot, level: HORIZON_Y + (foot.y - HORIZON_Y) / to.zoom ** t };
}

// Sets its sprite there, for a ground `y` under it. `first` is its size when the way began.
export function setFoe(t: number, pose: Pose, container: Phaser.GameObjects.Container, x: number, y: number, first: number, foot: number, stand: Stand) {
  container.setPosition(x, y - mix(foot * first, stand.ground - stand.y, t) / pose.zoom).setScale(mix(first, stand.scale, t) / pose.zoom);
}

// The sky and the shade at the edge of the frame are as far as ever while the camera goes down.
// So what begins at the top of the frame stays on the screen as it is, with its height times `tall`.
export function holdBack(o: Phaser.GameObjects.Image | Phaser.GameObjects.Container, zoom: number, own: { x: number; scaleX: number; scaleY: number }, tall = 1) {
  o.setPosition(into(own.x, STILL.x, zoom), into(0, STILL.y, zoom)).setScale(own.scaleX / zoom, (own.scaleY * tall) / zoom);
}
// The skyline of the road goes to that of the arena.
export const skyTall = (t: number) => mix(1, ARENA_HORIZON_Y / SKYLINE_Y, t);

// Sets the scene's own camera for a pose.
export function lookAt(camera: Phaser.Cameras.Scene2D.Camera, zoom: number) {
  camera.setOrigin(STILL.x / CANVAS_W, STILL.y / CANVAS_H).setZoom(zoom);
}

// Whether the browser is asked for little motion.
export const stillness = () => window.matchMedia?.('(prefers-reduced-motion)').matches ?? false;
