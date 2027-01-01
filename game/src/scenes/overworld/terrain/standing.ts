import Phaser from 'phaser';
import type { ContourPoint } from '../../../art/contours';
import { HORIZON_Y } from '../../../art/perspective';
import type { ProjectedPoint } from '../../../art/perspective';
import { CANVAS_H } from '../../../config/screen';
import { DRAW_DISTANCE_TILES, frame, projectStanding } from '../projection';
import { riseAt } from './relief';
import type { AccentTile, AvatarBox } from './types';

// What every material that stands an object on its tile places the object
// with (materials/index.ts's `standing` draws): the one ground point the
// object's foot is on, and whether any of the object is in the frame.

// The point of the ground `dLane` tiles to the right of the tile's centre and
// `dNear` tiles nearer the camera than it, on screen, with the depth scale
// there. The object is placed and sized by this one projection, so it moves
// on screen exactly as the ground under it does, at every distance and on
// past the frame's bottom edge (projection.ts's projectStanding has no clamp
// at the camera's plane). An offset under half a tile keeps the object on its
// own tile, and keeps a row's objects nearer than those of the row beyond it,
// which is the order the sweep paints them in.
//
// On a tile at the walkable boundary the tile's own ground is not the whole
// square: the boundary curves through it, and part of the square is road. An
// object thrown off the centre there is drawn back toward the middle of the
// tile's traced outline until its foot, and `reach` tiles to either side of
// it, are on the tile's own ground, so nothing stands on the road. An object
// at the centre itself (a palm, on its lattice) is never moved: the boundary
// stays under half a tile from the tile's edge.
//
// While an object is being recorded (landRows.ts) every point asked for is told
// to the recorder, in tiles from the tile's centre.
let told: ((dLane: number, dNear: number) => void) | null = null;
export function eachStandingPoint(tell: ((dLane: number, dNear: number) => void) | null) {
  told = tell;
}

// How far the wind moves the top of what stands on the next point asked for, as
// a share of its height, for the recorder: a recording sways on the graphics
// card (landMesh.ts), in the same wind as windAt.
let sway = 0;
export function swaying(share: number) {
  sway = share;
}
export function takeSway(): number {
  const s = sway;
  sway = 0;
  return s;
}
// The wind at a place, -1 to 1.
export const windAt = (phase: number, now: number) => Math.sin(now / WIND_MS + phase);
export const windPhase = (gx: number, gy: number) => gx * 0.7 + gy * 0.4;
export const WIND_MS = 420;

// What stands on the land is one shape at every distance, and only its finer parts are
// left out far off, where nobody can tell them apart: a second stone, the light on a crown.
// The land is recorded in three sizes (landRows.ts), and these are the distances ahead, in
// tiles, up to which each of them is shown. A part that a farther size leaves out has gone
// before the size changes, and comes back over COMES_OVER of the way from there. So
// nothing appears, goes or gets another shape from one frame to the next.
export const SIZE_TO = [4.8, 13, DRAW_DISTANCE_TILES] as const;
export const sizeAt = (ahead: number) => (ahead <= SIZE_TO[0] ? 0 : ahead <= SIZE_TO[1] ? 1 : 2);
export const COMES_OVER = 0.4;
// Without a graphics card that keeps the land, every part is drawn again on each frame,
// so there the two finer sizes begin nearer the camera.
export const DRAWN_TO = [2.6, 5] as const;
// The size changes for a whole row, and a part can stand half a tile beyond the middle of it.
const SIZE_ROOM = 0.5;

// How much there is of a part that is only seen in the sizes up to `size`, 0 to 1. One that
// gets solid multiplies its alpha by it, and one that grows its width and its height, from
// the ground up. In a recording both are left to the graphics card, for what stands on the
// next point asked for.
export const comeAt = (from: number, ahead: number) => Math.min(1, Math.max(0, (from - ahead) / (COMES_OVER * from)));
let comes = 0;
function part(tile: AccentTile, size: 0 | 1, sign: 1 | -1): number {
  if (!told) return comeAt(DRAWN_TO[size], tile.ahead);
  const from = SIZE_TO[size] - SIZE_ROOM;
  if (sizeAt(tile.ahead) > size) return 0;
  comes = sign * from;
  return 1;
}
export const getsSolid = (tile: AccentTile, size: 0 | 1) => part(tile, size, 1);
export const growsIn = (tile: AccentTile, size: 0 | 1) => part(tile, size, -1);
export function takeComes(): number {
  const c = comes;
  comes = 0;
  return c;
}

// Whether the points asked for are where the land really lies (relief.ts) or on
// the level plane, for a shadow that is laid over the land with the ground.
// The land beside the road lies `drop` tiles under it.
let onLand = false;
let landDrop = 0;
export function setStandingOnLand(on: boolean, drop = 0) {
  onLand = on;
  landDrop = drop;
}

function groundPoint(tile: AccentTile, lane: number, ahead: number): ProjectedPoint {
  const p = projectStanding(lane, ahead);
  if (onLand && !told) p.y -= riseAt(lane, ahead, p.scale, tile.onRoad ? 0 : landDrop);
  return p;
}

export function standingPoint(tile: AccentTile, dLane: number, dNear: number, reach = 0): ProjectedPoint {
  if (tile.outline && (dLane !== 0 || dNear !== 0)) {
    holdOnTile(tile.outline, tile.gx, tile.gy, dLane, dNear, reach);
    told?.(heldLane, heldNear);
    return groundPoint(tile, tile.lane + heldLane, tile.ahead - heldNear);
  }
  told?.(dLane, dNear);
  return groundPoint(tile, tile.lane + dLane, tile.ahead - dNear);
}

// The throw holdOnTile settled on, relative to the tile's centre. Module
// state rather than a returned pair: this runs for every object on every
// boundary tile of every frame.
let heldLane = 0;
let heldNear = 0;
// How many times the throw is halved toward the outline's middle before the
// object is left where it is: by then it stands a sixteenth of the way out.
const HOLD_STEPS = 4;

// The middle of each traced outline, the mean of its points, kept for as long
// as the plan holds the outline.
const outlineMiddles = new WeakMap<ContourPoint[], ContourPoint>();

function holdOnTile(outline: ContourPoint[], gx: number, gy: number, dLane: number, dNear: number, reach: number) {
  let mid = outlineMiddles.get(outline);
  if (!mid) {
    mid = { x: 0, y: 0 };
    for (const p of outline) {
      mid.x += p.x / outline.length;
      mid.y += p.y / outline.length;
    }
    outlineMiddles.set(outline, mid);
  }
  // Grid y grows toward the camera, so `dNear` adds to it.
  let x = gx + dLane;
  let y = gy + dNear;
  for (let step = 0; step < HOLD_STEPS; step++) {
    if (inOutline(outline, x, y) && (reach === 0 || (inOutline(outline, x - reach, y) && inOutline(outline, x + reach, y)))) break;
    x = (x + mid.x) / 2;
    y = (y + mid.y) / 2;
  }
  heldLane = x - gx;
  heldNear = y - gy;
}

// Whether a ground point lies inside a traced outline: the crossings of a ray
// from the point with the outline's sides are odd in number.
function inOutline(outline: ContourPoint[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const a = outline[i];
    const b = outline[j];
    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

// The layer over the player's crystal and the crystal's place on screen, for
// the frame being painted (paint.ts's drawTerrain sets them).
let frontLayer: Phaser.GameObjects.Graphics | null = null;
let avatar: AvatarBox | null = null;

export function setStandingFront(front: Phaser.GameObjects.Graphics | null, box: AvatarBox | null) {
  frontLayer = front;
  avatar = box;
}

// How solid the object standingLayer last placed is to be drawn: every fill
// and stroke of it multiplies its alpha by this.
export let standingAlpha = 1;
// How solid an object is while it stands squarely in front of the crystal.
const SEE_THROUGH = 0.4;
// The see-through comes on over these distances, so nothing changes on one
// frame of walking: how far below the crystal's ground line the object's foot
// is, which is how much nearer the camera it stands, and how far its box
// reaches into the crystal's, sideways and from below. All are zero where the
// object changes layer, so it changes layer at full strength and only the few
// pixels it shares with the crystal change hands. The reach from below is the
// longest: an object leaving by the bottom edge drops fastest of all.
const SEE_THROUGH_NEARER_PX = 30;
const SEE_THROUGH_SIDE_PX = 16;
const SEE_THROUGH_BELOW_PX = 48;

// Which layer a tall standing object is drawn into, or null when none of it
// is in the frame (outOfFrame). The object is centred on its foot's x,
// reaches `halfWidth` to either side and up to `top`.
//
// An object whose foot is nearer the camera than the crystal's own ground
// point is in front of the crystal. While its box crosses the crystal's it
// goes into the layer over the crystal, at a strength (`standingAlpha`) that
// falls to SEE_THROUGH as it comes squarely in front: the depth reads right
// and the crystal stays in view. Everything else stays on the layer it was
// handed, under every actor. Only what is tall enough to reach the crystal from
// behind it needs this: a palm, a tree, a clump of reeds.
export function standingLayer(g: Phaser.GameObjects.Graphics, foot: ProjectedPoint, halfWidth: number, top: number): Phaser.GameObjects.Graphics | null {
  standingAlpha = 1;
  if (outOfFrame(foot.x, halfWidth, top)) return null;
  if (!frontLayer || !avatar) return g;
  // On the level plane, where lower on screen is nearer whatever the land does.
  const nearer = HORIZON_Y + foot.scale * (CANVAS_H - HORIZON_Y) - avatar.ground;
  if (nearer <= 0) return g;
  const side = halfWidth + avatar.halfWidth - Math.abs(foot.x - avatar.x);
  const below = avatar.ground - top;
  if (side <= 0 || below <= 0) return g;
  const across = Math.min(1, side / SEE_THROUGH_SIDE_PX, below / SEE_THROUGH_BELOW_PX);
  standingAlpha = 1 - (1 - SEE_THROUGH) * Math.min(1, nearer / SEE_THROUGH_NEARER_PX) * across;
  return frontLayer;
}

// Whether an object centred on `x`, reaching `halfWidth` to either side and
// up to `top`, has none of it in the frame: below the bottom edge, or past
// either side. The sweep's lane window is sized for a row's ground, and a row
// near the camera reaches well past the frame's sides; a row whose ground has
// passed under the camera is swept for as long as its tallest object could
// still show (paint.ts's PAST_CAMERA_ROWS).
export function outOfFrame(x: number, halfWidth: number, top: number): boolean {
  return top > CANVAS_H || x + halfWidth < frame.x0 || x - halfWidth > frame.x1;
}
