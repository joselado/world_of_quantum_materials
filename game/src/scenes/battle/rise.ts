import { CANVAS_H } from '../../config/screen';
import { FOCAL, HORIZON_Y } from '../../art/perspective';
import { CAMERA_BACK_TILES, TILE_SCALE } from '../overworld/projection';
import { stoopFor } from '../overworld/terrain/relief';

// The way back from a fight to the road. The map that one walks on is a small model of the land,
// and a fight shows the very spot at its real size, so the camera of the road comes up
// from the ground of that spot to its place over the road. All of it is the drawing of the road
// from another place, so a frame of it costs what a step costs. It goes on under a cover that lifts.

export const RISE_MS = 520;
// How deep the camera still is when the road comes back.
export const RISE_FROM = 0.7;

// How many tiles the camera is from its place over the road, and how deep it stoops.
export interface Pose {
  back: number;
  stoop: number;
}

// The view a share `t` of the way down to where the arena is seen from, which enlarges the land `zoom`
// times, for a player whose feet are at `groundY` of the frame.
export function poseAt(t: number, zoom: number, groundY: number): Pose {
  const low = zoom ** t;
  const scale = (low * (groundY - HORIZON_Y)) / (CANVAS_H - HORIZON_Y);
  return { back: (FOCAL / scale - FOCAL) / TILE_SCALE - CAMERA_BACK_TILES, stoop: stoopFor(low) };
}
