import Phaser from 'phaser';
import type { WallTheme } from '../../../art/biomes';
import { blend } from '../../../art/colors';
import { MAX_OFFSET } from '../../../art/contours';
import type { TileContour } from '../../../art/contours';
import { LANE_PX } from '../../../art/perspective';
import { CAMERA_BACK_TILES, DRAW_DISTANCE_TILES, SKYLINE_Y, TILE_SCALE, projectStanding } from '../projection';
import { skylineAir } from '../sky';
import { groundFog } from './color';
import type { TerrainPlan, TerrainView } from './types';

// The step at the edge of the walkable ground. In every world the way one
// walks stands above what one cannot walk on, and the side of it is in view
// wherever it is turned to the camera, so the edge reads as a drop before the
// eye has sorted out what lies beyond it.
const TILE_PX = TILE_SCALE * LANE_PX;
// How far behind the player's tile the camera's eye is, in tiles.
export const EYE_BACK = CAMERA_BACK_TILES + 2.2 / TILE_SCALE;

interface Bank {
  // In tiles.
  height: number;
  // The colour of the side under the edge and at its foot.
  top: number;
  foot: number;
}

// The canyon is all rock face and paints its own (materials/canyon.ts).
export const BANKS: Record<WallTheme, Bank | null> = {
  rock: { height: 0.25, top: 0x6a6660, foot: 0x24221f },
  forest: { height: 0.16, top: 0x8a7a4a, foot: 0x1c2414 },
  columns: { height: 0.42, top: 0xb08c64, foot: 0x3a2418 },
  deadFloor: { height: 0.6, top: 0xa8aca6, foot: 0x1c2428 },
  charged: { height: 0.24, top: 0x565a78, foot: 0x10162c },
  ice: { height: 0.4, top: 0xd2ecf6, foot: 0x3c7088 },
  coast: { height: 0.2, top: 0x5a5c56, foot: 0x0c1014 },
  canyon: null,
  lakes: { height: 0.2, top: 0x6a6a48, foot: 0x1c2038 },
  lava: { height: 0.36, top: 0x4a2a22, foot: 0x2a100c },
  consuming: { height: 0.5, top: 0x8c78b0, foot: 0x140a24 },
};

export interface EdgeFace {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  nx: number;
  ny: number;
  // The light on it, 0 to 1, from the right.
  light: number;
  // The room in front of either end, once it has been asked for.
  room?: [number, number];
}

// How much open ground lies in front of a point of the edge before the road
// begins again, in tiles: the near lip of a hole hides the foot of its far
// side. Taken at the points and not at the faces, so that two faces that meet
// have their foot at one height.
const ROOM_MAX = 2;
const ROOM_STEP = 0.125;

function roomAt(plan: TerrainPlan, px: number, py: number): number {
  let best = 0;
  const isPath = (x: number, y: number) => plan.tiles[Math.round(y)]?.[Math.round(x)]?.kind === 'path';
  for (const dx of [-0.45, 0, 0.45]) {
    let y = py;
    // The outline can run a little inside the walkable tile.
    while (y < py + 2 * MAX_OFFSET && isPath(px + dx, y)) y += ROOM_STEP;
    if (isPath(px + dx, y)) continue;
    while (y < py + ROOM_MAX && !isPath(px + dx, y)) y += ROOM_STEP;
    best = Math.max(best, y - py);
  }
  return best >= ROOM_MAX ? Infinity : Math.max(0, best - MAX_OFFSET);
}

const faces = [new WeakMap<TileContour, EdgeFace[]>(), new WeakMap<TileContour, EdgeFace[]>()];

function hash(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7 + 666.3) * 43758.5453;
  return s - Math.floor(s);
}

// The sides of a walkable tile along its share of the edge, each `stride`
// steps of the outline wide.
export function facesOf(contour: TileContour, stride: 1 | 2): EdgeFace[] {
  let found = faces[stride - 1].get(contour);
  if (found) return found;
  found = [];
  for (const { line, outer } of contour.shadow) {
    for (let k = 0; k < line.length - 1; k += stride) {
      const i = Math.min(line.length - 1, k + stride);
      const [a, b] = [line[k], line[i]];
      const nx = a.x + b.x - outer[k].x - outer[i].x;
      const ny = a.y + b.y - outer[k].y - outer[i].y;
      // Flutes in the wall: each step of it catches the light a little apart.
      const flute = 0.16 * (hash(Math.round(a.x * 8), Math.round(a.y * 8)) - 0.5);
      const light = Math.min(1, Math.max(0, 0.46 - (0.5 * nx) / (Math.hypot(nx, ny) || 1) + flute));
      found.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, nx, ny, light });
    }
  }
  faces[stride - 1].set(contour, found);
  return found;
}

// Whether a face is turned to the camera's eye.
export const facesCamera = (f: EdgeFace, camX: number, camY: number) => f.nx * (camX - f.ax) + f.ny * (camY + EYE_BACK - f.ay) > 0;

export function drawBank(g: Phaser.GameObjects.Graphics, view: TerrainView, contour: TileContour, theme: WallTheme, gy: number) {
  const bank = BANKS[theme];
  if (!bank) return;
  const { camX, camY } = view;
  const ahead = camY - gy;
  // The height that hides one tile of ground behind it, at this distance.
  const eye = projectStanding(0, 0);
  const eyeHeight = (eye.y - SKYLINE_Y) / (TILE_PX * eye.scale);
  const cover = eyeHeight / Math.max(0.5, ahead + EYE_BACK);
  const fog = groundFog(Math.min(1, Math.max(0, ahead / DRAW_DISTANCE_TILES)));
  const air = skylineAir(view);
  const foot = blend(bank.foot, air, fog);
  for (const f of facesOf(contour, ahead > 4 ? 2 : 1)) {
    if (!facesCamera(f, camX, camY)) continue;
    const room = (f.room ??= [roomAt(view.plan, f.ax, f.ay), roomAt(view.plan, f.bx, f.by)]);
    if (room[0] + room[1] <= 0) continue;
    const a = projectStanding(f.ax - camX, Math.max(-3, camY - f.ay));
    const b = projectStanding(f.bx - camX, Math.max(-3, camY - f.by));
    const top = blend(blend(bank.foot, bank.top, 0.45 + 0.55 * f.light), air, fog);
    const ya = a.y + TILE_PX * a.scale * Math.min(bank.height, 0.8 * cover * room[0]);
    const yb = b.y + TILE_PX * b.scale * Math.min(bank.height, 0.8 * cover * room[1]);
    g.fillGradientStyle(top, top, foot, foot, 1);
    g.fillTriangle(a.x, a.y, b.x, b.y, b.x, yb);
    g.fillGradientStyle(top, foot, foot, foot, 1);
    g.fillTriangle(a.x, a.y, b.x, yb, a.x, ya);
  }
}
