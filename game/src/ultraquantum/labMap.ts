import type { GridPoint } from '../world/generators/shared';
import { keepsWayOpen } from '../world/wilds';

// The map of the last Lab, a house that is always the same and the same on both sides of
// its axis. It is a fork: a path over the forecourt leads to the door in the south, and
// behind it one hall runs across. From the hall eleven corridors run north side by side.
// The middle one leads to the great ring, and at the end of each of the others, all of one
// length and at equal distances, stands one of the ten, Worlds 1 to 5 on the left and 6 to
// 10 on the right. None of them stands on the way to another one or to the ring.
//
// Without Phaser, like the generators of the worlds, so that a script can check it
// (scripts/mapgen-check.mjs).

export const LAB_W = 53;
export const LAB_H = 59;
export const MIDDLE = 26;
// The row in which the ring stands, and how far the floor goes on into it.
const GATE_ROW = 9;
const INTO_RING = 3;
// How far to each side of the axis the path and the middle corridor reach, in tiles, and
// the place before the ring with its last row.
export const HALL = 2;
export const PLACE = { half: 5, south: 13 };
// The other corridors: half of their width, their first and last row, the lane of the one
// next to the middle, and from one to the next.
export const CORRIDOR = { half: 1, north: 17, south: 26 };
const FIRST_LANE = 5;
const PITCH = 4;
// The hall, from the mouths of the corridors to the door, so deep that all of them are seen
// from there, and the last row of the path.
export const ACROSS = { half: FIRST_LANE + 4 * PITCH + CORRIDOR.half, north: CORRIDOR.south + 1, south: CORRIDOR.south + 14 };
export const DOOR_ROW = ACROSS.south + 1;
const SOUTH = DOOR_ROW + 14;
export const LAB_WILDS = 7;
export const LAB_TOKENS = 6;

export interface LabMap {
  walkable: boolean[][];
  start: GridPoint;
  // The tile in the bore of the ring.
  gate: GridPoint;
  // The tile of each guardian, by its world.
  guardians: Record<number, GridPoint>;
  // Where the frost lies on the floor, from the path outside to the ring.
  frost: { x: number; y: number }[];
}

// The lane of the corridor of a world, from the axis.
export const laneOf = (world: number) => (world <= 5 ? -(FIRST_LANE + PITCH * (5 - world)) : FIRST_LANE + PITCH * (world - 6));

export function labMap(): LabMap {
  const walkable = Array.from({ length: LAB_H }, () => Array.from({ length: LAB_W }, () => false));
  const guardians: Record<number, GridPoint> = {};
  // A floor from one lane to another and from one row to another, all four included.
  const floor = (from: number, to: number, north: number, south: number) => {
    for (let y = north; y <= south; y++) for (let lane = from; lane <= to; lane++) walkable[y][MIDDLE + lane] = true;
  };
  floor(-HALL, HALL, GATE_ROW - INTO_RING + 1, SOUTH);
  floor(-PLACE.half, PLACE.half, GATE_ROW + 1, PLACE.south);
  floor(-ACROSS.half, ACROSS.half, ACROSS.north, ACROSS.south);
  for (let world = 1; world <= 10; world++) {
    const lane = laneOf(world);
    floor(lane - CORRIDOR.half, lane + CORRIDOR.half, CORRIDOR.north, CORRIDOR.south);
    guardians[world] = { x: MIDDLE + lane, y: CORRIDOR.north + 1 };
  }
  const frost: LabMap['frost'] = [];
  for (let y = SOUTH; y >= GATE_ROW - INTO_RING; y -= 0.25) frost.push({ x: MIDDLE, y });
  return { walkable, start: { x: MIDDLE, y: SOUTH - 1 }, gate: { x: MIDDLE, y: GATE_ROW }, guardians, frost };
}

export const isBeside = (a: GridPoint, b: GridPoint) => Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1;

// Where a wild or a cloud may be: in the house and off both of its ends, not next to one
// of the ten, and for a wild where it leaves every way open, with all of the ten standing.
export function freeTiles({ walkable, gate, guardians }: LabMap): GridPoint[] {
  const ten = Object.values(guardians);
  return walkable.flatMap((row, y) => row.flatMap((open, x) => (open && DOOR_ROW - y > 3 && y - gate.y > 5 && ten.every((g) => Math.hypot(g.x - x, g.y - y) > 2.3) ? [{ x, y }] : [])));
}
export function placeWilds(map: LabMap, spots: GridPoint[], n = LAB_WILDS): GridPoint[] {
  const wilds: GridPoint[] = [];
  const taken = (x: number, y: number) => [...Object.values(map.guardians), ...wilds].some((t) => t.x === x && t.y === y);
  for (const spot of spots) {
    if (wilds.length === n) break;
    if (taken(spot.x, spot.y) || wilds.some((w) => Math.hypot(w.x - spot.x, w.y - spot.y) < 7) || !keepsWayOpen(map.walkable, taken, spot)) continue;
    wilds.push(spot);
  }
  return wilds;
}
