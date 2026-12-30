import type { Biome } from '../art/biomes';
import type { GroundMark } from '../scenes/overworld/terrain/types';
import type { Neighbours } from '../scenes/overworld/terrain/relief';
import { wave } from './labHouse';
import { ACROSS, CORRIDOR, DOOR_ROW, HALL, LAB_H, MIDDLE, laneOf, labMap, type LabMap } from './labMap';

// What the land of the last Lab is made of, for the code that draws any land: the
// floor of the Lab in violet and white, with the joints of its plates on the lower
// part and the frost on the road.

// The number it is drawn under. No world has it nor the ones beside it, so nothing of
// another world comes in at its ends.
export const LAB_COUNTRY = 12;
export const LAB_NEIGHBOURS: Neighbours = { theme: 'rock', next: null, before: null };

export const LAB_AIR = 0xe9e3ff;
export const LAB_BIOME: Biome = {
  name: 'lastLab',
  skyTop: 0x3d3aa8,
  skyBottom: LAB_AIR,
  hillColor: 0x8f8ad8,
  ground: 0x6a66bc,
  path: 0xdcd8f8,
  fogTarget: LAB_AIR,
  light: 0xe6deff,
  rim: { color: 0xe6e8ff, from: 'above' },
  clouds: false,
  cloudDrift: 0,
  decoration: 'flowLines',
  decorationChance: 0,
  wallTheme: 'rock',
};

// The plates of the lower floor, in tiles, and how many there are on a side of the axis.
const PLATE = 3;
const PLATES = 9;
const REACH = PLATE * (PLATES - 0.5);
const JOINT = { half: 0.035, color: 0xc9c2ff, alpha: 0.5 };
const PATH_INK = 0x9a8fe0;
const FROST = 0xffffff;
const FROST_BLUE = 0x9fd6ff;

let made: { map: LabMap; marks: GroundMark[] } | null = null;
// The map and what lies on its floor, the same objects every time, so that what was
// built of them is kept from one visit to the next.
export function labGround() {
  return (made ??= build());
}
function build() {
  const map = labMap();
  const marks: GroundMark[] = [];
  // The joints of the plates, the same on both sides of the axis.
  for (let y = -5; y <= DOOR_ROW; y++) {
    for (let k = -PLATES; k < PLATES; k++) marks.push({ ...JOINT, a: { x: MIDDLE + (k + 0.5) * PLATE, y: y - 0.5 }, b: { x: MIDDLE + (k + 0.5) * PLATE, y: y + 0.5 }, onRoad: false });
    if (y % PLATE === 0) marks.push({ ...JOINT, half: 0.05, a: { x: MIDDLE - REACH, y: y + 0.4 }, b: { x: MIDDLE + REACH, y: y + 0.4 }, onRoad: false });
  }
  // On the pale floor the joints draw the plan itself: one along the hall, and one across
  // it into each of the ten corridors. The middle one has the frost.
  const joint = (a: GroundMark['a'], b: GroundMark['b']) => marks.push({ a, b, half: 0.05, color: PATH_INK, alpha: 0.5, onRoad: true });
  const cross = Math.round((ACROSS.north + ACROSS.south) / 2);
  const [first, last] = [MIDDLE + laneOf(1), MIDDLE + laneOf(10)];
  for (let x = first; x < last; x++) joint({ x, y: cross }, { x: x + 1, y: cross });
  for (let world = 1; world <= 10; world++) {
    const x = MIDDLE + laneOf(world);
    for (let y = CORRIDOR.north + 2; y < ACROSS.south; y++) joint({ x, y }, { x, y: y + 1 });
  }
  // Outside, the fronts of the two waves that leave the ring go on over the floor, brighter
  // where they add up (labHouse.ts's `wave`).
  const from = DOOR_ROW + 0.5;
  for (let r = 2.6; r < 26; r += 1.3) {
    const parts = Math.ceil(r * 3.2);
    const at = (i: number) => ({ x: MIDDLE - r * Math.cos((Math.PI * i) / parts), y: from + r * Math.sin((Math.PI * i) / parts) });
    for (let i = 0; i < parts; i++) {
      const [a, b] = [at(i), at(i + 1)];
      const strong = wave((a.x + b.x) / 2 - MIDDLE, (a.y + b.y) / 2 - from)[1];
      if (Math.min(a.y, b.y) < from - 0.01 || a.y > LAB_H + 3) continue;
      marks.push({ a, b, half: 0.045, color: JOINT.color, alpha: 0.14 + 0.66 * strong, onRoad: false });
      marks.push({ a, b, half: 0.035, color: PATH_INK, alpha: 0.1 + 0.4 * strong, onRoad: true });
    }
  }
  // Low lights in the floor, along both sides of the path.
  for (let y = DOOR_ROW + 1.4; y < LAB_H + 2; y += 1.5) {
    for (const x of [MIDDLE - HALL - 1, MIDDLE + HALL + 1]) {
      for (const [half, long, color, alpha] of [[0.26, 0.36, 0xb49cff, 0.25], [0.16, 0.28, 0xd8ccff, 0.5], [0.07, 0.22, FROST, 1]]) marks.push({ a: { x, y: y - long }, b: { x, y: y + long }, half, color, alpha, onRoad: false });
    }
  }
  const { frost } = map;
  for (const [half, color, alpha] of [[0.26, FROST_BLUE, 0.2], [0.12, FROST_BLUE, 0.45], [0.04, FROST, 1]]) {
    for (let i = 1; i < frost.length; i++) marks.push({ a: frost[i - 1], b: frost[i], half, color, alpha, onRoad: true });
  }
  // Ice grows out of it in sixty degrees, and each needle carries two smaller ones.
  for (let i = 2; i < frost.length - 2; i += 1) {
    const roll = (k: number) => {
      const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
      return s - Math.floor(s);
    };
    const from = frost[i];
    const turn = (Math.floor(roll(1) * 6) * Math.PI) / 3 + 0.12;
    const long = 0.14 + 0.36 * roll(2) ** 2;
    const needle = (p: { x: number; y: number }, angle: number, length: number, half: number) => {
      const b = { x: p.x + length * Math.cos(angle), y: p.y + length * Math.sin(angle) };
      marks.push({ a: p, b, half, color: FROST, alpha: 0.85, onRoad: true });
    };
    needle(from, turn, long, 0.014);
    const mid = { x: from.x + 0.5 * long * Math.cos(turn), y: from.y + 0.5 * long * Math.sin(turn) };
    for (const side of [-1, 1]) needle(mid, turn + (side * Math.PI) / 3, 0.4 * long, 0.01);
  }
  return { map, marks };
}
