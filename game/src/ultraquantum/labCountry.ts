import type { Biome } from '../art/biomes';
import type { GroundMark } from '../scenes/overworld/terrain/types';
import type { Neighbours } from '../scenes/overworld/terrain/relief';
import { LAB_H, LAB_W, labMap, type LabMap } from './labMap';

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

// The plates of the lower floor, in tiles, and how far past the map they are drawn.
const PLATE = 3;
const PAST = 32;
const JOINT = { half: 0.035, color: 0xc9c2ff, alpha: 0.5 };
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
  for (let y = -PAST; y < LAB_H + 3; y++) {
    for (let x = -PAST; x <= LAB_W + PAST; x += PLATE) marks.push({ ...JOINT, a: { x, y: y - 0.5 }, b: { x, y: y + 0.5 }, onRoad: false });
    if (y % PLATE) continue;
    for (let x = -PAST; x < LAB_W + PAST; x += PLATE) marks.push({ ...JOINT, half: 0.05, a: { x, y: y + 0.4 }, b: { x: x + PLATE, y: y + 0.4 }, onRoad: false });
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
