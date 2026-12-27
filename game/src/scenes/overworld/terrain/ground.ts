import Phaser from 'phaser';
import { FastGraphics } from '../../../art/fastGraphics';
import { blend } from '../../../art/colors';
import { CANVAS_H, CANVAS_W, FOCAL, HORIZON_Y, LANE_PX } from '../../../art/perspective';
import { CAMERA_BACK_TILES, DRAW_DISTANCE_TILES, SKYLINE_Y, TILE_SCALE, projectStanding } from '../projection';
import { hazeTarget, skylineAir } from '../sky';
import { groundFog } from './color';
import { eyeInView, reliefInView, sample, sinkAt } from './relief';
import type { Relief } from './relief';
import type { TerrainView } from './types';

// What is drawn on the ground on every frame. Every material and every pass
// works out its shapes on a level plane, and this is what lays them over the
// land: each vertex is one point of that plane, so its place on screen says which
// ground point it is, and it is moved up or down by the height there (relief.ts).
// The land itself is kept by the graphics card, which does the same with it
// (landMesh.ts).
//
// Only the terrain's own drawing object can do it (art/fastGraphics.ts). Under
// the Canvas renderer the land is level and its air is laid over it as a ramp
// down the screen (sky.ts's drawGroundFog).

const TILE_PX = TILE_SCALE * LANE_PX;
const MIDDLE = CANVAS_W / 2;
const SPAN = CANVAS_H - HORIZON_Y;

let of: Relief | null = null;
let eye = 0;
let camX = 0;
let camY = 0;
// How far the land beside the road lies under the road, in tiles, and whether
// what is drawn lies on the land.
let drop = 0;
let down = 0;
let airy = false;

// The air over each half row of the screen, on a level plane: how much of it
// there is, which never changes, and its colour.
const AIR_STEPS = 2;
const AIR_ROWS = SPAN * AIR_STEPS + 1;
const airShare = new Float32Array(AIR_ROWS);
const airRed = new Uint8Array(AIR_ROWS);
const airGreen = new Uint8Array(AIR_ROWS);
const airBlue = new Uint8Array(AIR_ROWS);
for (let i = 0; i < AIR_ROWS; i++) {
  const ahead = aheadOf(Math.max(1e-3, i / AIR_STEPS / SPAN));
  airShare[i] = groundFog(Math.min(1, Math.max(0, ahead / DRAW_DISTANCE_TILES)));
}
let airKey = '';

function aheadOf(scale: number): number {
  return (FOCAL / scale - FOCAL) / TILE_SCALE - CAMERA_BACK_TILES;
}

// Takes in the frame's camera, and the air's colours where they have changed.
export function beginGround(view: TerrainView, landDrop: number) {
  drop = landDrop;
  of = reliefInView();
  eye = eyeInView();
  camX = view.camX;
  camY = view.camY;
  const target = hazeTarget(view, view.biome);
  // On the skyline the ground's air is the sky's own foot, so the two meet in
  // one colour.
  const foot = view.overlook ? target : skylineAir(view);
  const top = view.overlook ? Math.max(HORIZON_Y, view.overlook.lipY) : SKYLINE_Y;
  const key = `${target},${foot},${top}`;
  if (key === airKey) return;
  airKey = key;
  for (let i = 0; i < AIR_ROWS; i++) {
    const t = Math.min(1, Math.max(0, (HORIZON_Y + i / AIR_STEPS - top) / 130));
    const c = blend(foot, target, t * t * (3 - 2 * t));
    airRed[i] = c >> 16;
    airGreen[i] = (c >> 8) & 255;
    airBlue[i] = c & 255;
  }
}

// How the drawing that follows is laid: `ground` takes the air (on the level
// land), `on` and `road` have their own colours and only follow the land beside
// the road, or the road, and `off` is drawn as it is.
export function layOnLand(g: Phaser.GameObjects.Graphics, how: 'ground' | 'on' | 'road' | 'off') {
  if (!(g instanceof FastGraphics)) return;
  airy = how === 'ground';
  down = how === 'on' ? drop : 0;
  g.bend = how === 'off' || (!airy && !of) ? null : bend;
}

function shade(tint: number, row: number): number {
  const a = airShare[row];
  const k = 1 - a;
  const red = ((tint >> 16) & 255) * k + airRed[row] * a;
  const green = ((tint >> 8) & 255) * k + airGreen[row] * a;
  const blue = (tint & 255) * k + airBlue[row] * a;
  return ((tint & 0xff000000) | ((red > 255 ? 255 : red) << 16) | ((green > 255 ? 255 : green) << 8) | (blue > 255 ? 255 : blue)) >>> 0;
}

function bend(f32: Float32Array, u32: Uint32Array, i: number) {
  const y = f32[i + 1];
  const scale = (y - HORIZON_Y) / SPAN;
  if (scale < 0.02) return;
  if (of) {
    const ahead = aheadOf(scale);
    const lane = (f32[i] - MIDDLE) / (TILE_PX * scale);
    f32[i + 1] = y - (sample(of.height, of, camX + lane, camY - ahead) - down - eye) * sinkAt(ahead) * TILE_PX * scale;
  }
  if (airy) u32[i + 6] = shade(u32[i + 6], Math.min(AIR_ROWS - 1, ((y - HORIZON_Y) * AIR_STEPS) | 0));
}

// One row of tiles of one ground on the level land, `from` to `to`, as a strip.
// `far` and `near` are its colours on its two edges, and it reaches `reach` tiles
// farther on its near side than its own row.
export function fillRow(view: TerrainView, gy: number, from: number, to: number, far: number, near: number, reach = 0) {
  const g = view.gfx;
  const ahead = view.camY - gy;
  const a = projectStanding(0, ahead + 0.5);
  const b = projectStanding(0, ahead - 0.5 - reach);
  const at = (x: number, scale: number) => MIDDLE + (x - 0.5 - view.camX) * TILE_PX * scale;
  const [al, ar, bl, br] = [at(from, a.scale), at(to + 1, a.scale), at(from, b.scale), at(to + 1, b.scale)];
  if (far === near && !(g instanceof FastGraphics)) {
    // In one piece and a little over the row in front, which is drawn after it: the
    // Canvas renderer softens every edge, and shows the seams.
    g.fillStyle(far, 1).fillPoints([{ x: al, y: a.y }, { x: ar, y: a.y }, { x: br, y: b.y }, { x: br, y: b.y + 0.7 }, { x: bl, y: b.y + 0.7 }, { x: bl, y: b.y }] as Phaser.Math.Vector2[], true);
    return;
  }
  g.fillGradientStyle(far, far, near, near, 1);
  g.fillTriangle(al, a.y, ar, a.y, bl, b.y);
  g.fillGradientStyle(far, near, near, near, 1);
  g.fillTriangle(ar, a.y, br, b.y, bl, b.y);
}
