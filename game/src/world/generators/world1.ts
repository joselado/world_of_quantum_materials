// World 1 (mean-field theory, spontaneous symmetry breaking): open field, hemmed in
// by forest, that breaks in two twice. A strip of wood stands in the middle of it, on
// the way to the guardian and again on the way from there, and on either side of it lies
// a field tinted apart from the other. These are the two degenerate symmetry-broken
// ground states that a mean-field treatment of an interaction can settle into, and
// there is no reason to prefer one, since both roads are of about the same length and
// lead to the same place.
//
// The symmetry breaking is drawn as the thing dividing the ground: before the wood
// there is one field, while it stands there is no way across, and after it the two are
// one field again. The player picks a state by picking a side, and cannot unpick it until
// the wood ends.
//
// Noether (conservation laws) stands in the single field between the two woods, where the
// symmetry is whole.

import { GeneratedMap, GridPoint, WorldScale, closeNotches, makeColorGrid, makeGrid } from './shared';
import { Fork, layRoads, partsWell } from './roads';

const FIELDS = { roads: 2, width: 7.4, joined: 11, island: 6.2, swing: 2.4, bights: 0.8 } as const;
// How far off the middle of the grid the guardian and the goal may stand, at Meso.
const ASIDE = 1.5;
export const LEFT_COLOR = 0x5ad9ff; // cool blue -- one broken-symmetry ground state
export const RIGHT_COLOR = 0xff6a6a; // warm coral -- the other

export function generateWorld1Map(gridW: number, gridH: number, start: GridPoint, scale: WorldScale): GeneratedMap {
  const goalY = 1;
  const walkable = makeGrid(gridW, gridH);
  const aside = () => Math.round((gridW - 1) / 2 + (2 * Math.random() - 1) * ASIDE * scale.factor);
  const mid = { x: aside(), y: Math.round(start.y - (start.y - goalY) * (0.49 + 0.03 * Math.random())) };
  const goal = { x: aside(), y: goalY };
  const woods = [layRoads(walkable, start, mid, { ...FIELDS, throat: 'from', scale }), layRoads(walkable, mid, goal, { ...FIELDS, throat: 'to', scale })].flat();
  return {
    walkable,
    start,
    goal,
    mid,
    regionColor: makeColorGrid(gridW, gridH),
    biomeOverride: makeColorGrid(gridW, gridH),
    featureCores: [],
    roads: true,
    punch: (map) => partsWell(map, woods, scale) && breakFields(map, woods),
  };
}

// The tint of the two fields beside each wood. It comes off the same tiles as the
// wood, so the colour boundary and the thing causing it can never disagree: a tile is
// tinted for the state it is on the side of, on every row on which nothing joins the two.
function breakFields({ walkable, regionColor }: GeneratedMap, woods: Fork[]): boolean {
  const gridW = walkable[0].length;
  const held = new Uint8Array(gridW * walkable.length);
  for (const { islands } of woods) for (const { y, left, right } of islands[0]) held.fill(1, y * gridW + left, y * gridW + right + 1);
  closeNotches(held, gridW);
  held.forEach((on, i) => on && (walkable[Math.floor(i / gridW)][i % gridW] = false));
  for (const { islands } of woods) {
    for (const { y, left } of islands[0]) {
      walkable[y].forEach((open, x) => {
        if (open) regionColor[y][x] = x < left ? LEFT_COLOR : RIGHT_COLOR;
      });
    }
  }
  return true;
}
