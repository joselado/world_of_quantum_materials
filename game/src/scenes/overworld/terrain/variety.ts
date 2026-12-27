// Which of a limited number of different objects a tile carries. A material makes
// its object from the numbers of its tile, and these stand in for them, so a wood
// of a thousand trees is made of some hundred different ones, each drawn once
// (landRows.ts). They are strewn with no period, and keep whether the tile's own
// numbers are odd or even, which is what a lattice is laid out by.
const WIDE = 8;
const HIGH = 4;
export const VARIETIES = 4 * WIDE * HIGH;

export function varietyOf(gx: number, gy: number): number {
  let h = Math.imul(gx, 0x5bd1e995) ^ Math.imul(gy, 0x27d4eb2d);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h ^= h >>> 13;
  return ((h >>> 0) % (WIDE * HIGH)) * 4 + (gx & 1) * 2 + (gy & 1);
}
export const varietyX = (k: number) => 2 * ((k >> 2) % WIDE) + ((k >> 1) & 1) + 16;
export const varietyY = (k: number) => 2 * Math.floor((k >> 2) / WIDE) + (k & 1) + 16;
