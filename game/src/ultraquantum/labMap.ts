import type { GridPoint } from '../world/generators/shared';
import { keepsWayOpen } from '../world/wilds';

// The map of the last Lab, a land that is always the same: a road that winds from the
// door in the south to the great ring in the north, with ten places beside it, each of
// its own shape and with one of the ten in it. None of them stands on the way to
// another one or to the ring. That the player can come back to a tile of it, and that
// its picture can be composed, is why it is not drawn anew on each visit.
//
// Without Phaser, like the generators of the worlds, so that a script can check it
// (scripts/mapgen-check.mjs).

export const LAB_W = 41;
export const LAB_H = 88;
const RIM = 2;
const MIDDLE = 20;
const SOUTH = 83;
// The row in which the ring stands, and how far the floor goes on into it.
const GATE_ROW = 7;
const INTO_RING = 3;
export const LAB_WILDS = 7;
export const LAB_TOKENS = 6;

export interface LabMap {
  walkable: boolean[][];
  start: GridPoint;
  // The tile in the bore of the ring.
  gate: GridPoint;
  // The tile of each guardian, by its world.
  guardians: Record<number, GridPoint>;
  // Where the frost lies on the road, from the door to the ring.
  frost: { x: number; y: number }[];
  // The middles of the islands in the floor, which hold an instrument each.
  islands: GridPoint[];
}

const clamp = (t: number, from = 0, to = 1) => Math.min(to, Math.max(from, t));

// The middle of the road at a row. It is straight at both of its ends.
function roadAt(y: number): number {
  const calm = clamp((SOUTH - y) / 8) * clamp((y - GATE_ROW - 5) / 9);
  return MIDDLE + calm * (5.2 * Math.sin((SOUTH - y) / 6.3) + 1.7 * Math.sin((SOUTH - y) / 2.9 + 1));
}
const halfAt = (y: number) => 1.55 + 0.75 * (0.5 + 0.5 * Math.sin(y / 3.7)) + 0.6 * clamp((GATE_ROW + 7 - y) / 6);

// A place beside the road. `out` runs away from the road and `along` to the north, both
// in tiles from the middle of the place, and `is` says what belongs to it.
interface Place {
  row: number;
  side: -1 | 1;
  // How far its middle is from that of the road, and where the guardian stands in it.
  off: number;
  at: [out: number, along: number];
  is: (out: number, along: number) => boolean;
  island?: [out: number, along: number, r: number];
}
const oval = (x: number, y: number, rx: number, ry: number) => (x / rx) ** 2 + (y / ry) ** 2 <= 1;

const PLACES: Record<number, Place> = {
  // A wide round one, open to the road.
  1: { row: 75, side: -1, off: 7, at: [1.5, 1], is: (x, y) => oval(x, y, 5, 3.3) },
  // A square that stands on its corner.
  2: { row: 68, side: 1, off: 7.5, at: [1, 1], is: (x, y) => Math.abs(x) + Math.abs(y) <= 4.6 },
  // A way that goes round an instrument like the arm of a spiral.
  3: { row: 61, side: -1, off: 8, at: [1, 3], is: (x, y) => oval(x, y, 5, 4.2), island: [0, 0, 1.9] },
  // Two broad steps, one behind the other.
  4: { row: 54, side: 1, off: 8, at: [3, 2], is: (x, y) => (x >= -4 && x <= 2 && y >= -2.5 && y <= 0.5) || (x >= -1 && x <= 5 && y >= 0 && y <= 3.4) },
  // Two halves with a narrow way between them.
  5: { row: 46, side: -1, off: 8.5, at: [3.5, 1], is: (x, y) => oval(x + 3, y, 2.4, 2.4) || oval(x - 3, y - 0.6, 2.9, 2.9) || (Math.abs(y) <= 1 && Math.abs(x) <= 3) },
  // A round hall with an instrument in its middle.
  6: { row: 40, side: 1, off: 8, at: [3, 1], is: (x, y) => oval(x, y, 5, 3.7), island: [-0.5, 0, 1.3] },
  // A fan that opens away from the road.
  7: { row: 33, side: -1, off: 7, at: [2, 0], is: (x, y) => x >= -4 && x <= 4.4 && Math.abs(y) <= 1 + 0.42 * (x + 4) },
  // A small calm pocket.
  8: { row: 27, side: 1, off: 7, at: [0.5, 0], is: (x, y) => oval(x, y, 2.9, 2.7) },
  // A long gallery that follows the road.
  9: { row: 21, side: -1, off: 7, at: [0, 3], is: (x, y) => oval(x + 0.25 * y, y, 2.5, 5) },
  // Half a circle, like a small theatre.
  10: { row: 15, side: 1, off: 8, at: [1, 1], is: (x, y) => oval(x, y + 1.6, 5.4, 5.2) && y >= -1.6 },
};
// Wide spots of the road itself, with an instrument that it goes round.
const SQUARES = [
  { row: 57.5, rx: 4.4, ry: 2.9, r: 1.2 },
  { row: 36.5, rx: 4.6, ry: 3.1, r: 1.35 },
];

export function labMap(): LabMap {
  const walkable = Array.from({ length: LAB_H }, () => Array.from({ length: LAB_W }, () => false));
  const guardians: Record<number, GridPoint> = {};
  const islands: GridPoint[] = [];
  const paint = (is: (x: number, y: number) => boolean, to = true) => {
    for (let y = RIM; y < LAB_H - RIM; y++) for (let x = RIM; x < LAB_W - RIM; x++) if (is(x, y)) walkable[y][x] = to;
  };
  paint((x, y) => y <= SOUTH && y > GATE_ROW - INTO_RING && Math.abs(x - roadAt(y)) <= halfAt(y));
  // The place in front of the ring.
  paint((x, y) => oval(x - MIDDLE, y - GATE_ROW - 4.5, 5.4, 3.4));
  const middles = Object.fromEntries(Object.entries(PLACES).map(([world, { row, side, off }]) => [world, { x: Math.round(roadAt(row) + side * off), y: row }]));
  for (const [world, place] of Object.entries(PLACES)) {
    const { row, side, off, at, is } = place;
    const { x: mx } = middles[world];
    paint((x, y) => is(side * (x - mx), row - y));
    // The way in.
    paint((x, y) => Math.abs(y - row) <= 1 && side * (x - roadAt(row)) >= 0 && side * (x - roadAt(row)) <= off - 1);
    guardians[Number(world)] = { x: mx + side * Math.round(at[0]), y: row - Math.round(at[1]) };
  }
  for (const { row, rx, ry } of SQUARES) paint((x, y) => oval(x - roadAt(row), y - row, rx, ry));
  // The instruments stand in holes of the floor.
  const hole = (cx: number, cy: number, r: number) => {
    paint((x, y) => Math.hypot(x - cx, y - cy) <= r, false);
    islands.push({ x: cx, y: cy });
  };
  for (const [world, { row, side, island }] of Object.entries(PLACES)) if (island) hole(middles[world].x + side * island[0], row - island[1], island[2]);
  for (const { row, r } of SQUARES) hole(Math.round(roadAt(row)), row, r);

  const frost: LabMap['frost'] = [];
  for (let y = SOUTH + 1; y >= GATE_ROW - INTO_RING; y -= 0.25) {
    // It keeps to one side of the instruments that stand in the way.
    const round = SQUARES.reduce((sum, { row, r }) => sum + (r + 1.1) * Math.exp(-(((y - row) / 1.9) ** 2)), 0);
    frost.push({ x: roadAt(y) + round + 0.35 * Math.sin(y * 0.9) * clamp((y - GATE_ROW - 3) / 6), y });
  }
  return { walkable, start: { x: MIDDLE, y: SOUTH - 1 }, gate: { x: MIDDLE, y: GATE_ROW }, guardians, frost, islands };
}

export const isBeside = (a: GridPoint, b: GridPoint) => Math.abs(a.x - b.x) <= 1 && Math.abs(a.y - b.y) <= 1;

// Where a wild or a cloud may be: off both ends, not next to one of the ten, and for a
// wild where it leaves every way open, with all of the ten standing.
export function freeTiles({ walkable, start, gate, guardians }: LabMap): GridPoint[] {
  const ten = Object.values(guardians);
  return walkable.flatMap((row, y) => row.flatMap((open, x) => (open && start.y - y > 5 && y - gate.y > 5 && ten.every((g) => Math.hypot(g.x - x, g.y - y) > 2.3) ? [{ x, y }] : [])));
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
