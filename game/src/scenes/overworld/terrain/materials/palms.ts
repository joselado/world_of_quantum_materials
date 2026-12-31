import type { TerrainView } from '../types';

// 'palms' (the Periodic Desert, world 2): date palms in the desert, on a strict
// lattice.
//
// Two lattices meet, and both are strict. The generator's own palms -- the ones
// standing inside the open ground, on the periodic array with the two-atom basis
// the player walks through (world/generators/world2.ts) -- arrive tagged as
// feature cores, and a palm stands on every one of them. Everything else
// impassable is the grove the open ground is cut out of: a palm on every second
// tile across, in the same rows as those in the sand, so that the rows run on through
// the grove on both sides. No palm is moved off its site: what differs from one to
// the next is how tall it is and how it leans, never where it stands.
const ACROSS = 2;
const ROWS = 3;

// Which tiles are sites of the lattice.
export function isPalmSite(view: TerrainView, gx: number, gy: number, core: boolean): boolean {
  const row = view.plan.features[0]?.y ?? 0;
  return core || (gx % ACROSS === 0 && (gy - row) % ROWS === 0);
}
