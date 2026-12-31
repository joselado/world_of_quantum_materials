// World 10 (ML for quantum materials, the Devouring Mirror): the map shape
// isn't its own motif -- it's dispatched by the player's *current* crystal's
// own main type, reusing whichever of worlds 1-8's own generator matches
// that type family's physics, so the world literally mirrors the
// player's own form back at them (DESIGN.md's "a model of you"). Without a type
// to mirror it is World 2, whose lattice every crystal has.
//
// OverworldScene.applyPlayerForm re-triggers map generation immediately
// whenever the player transmutes/fuses while standing in World 10, so this
// dispatch is re-evaluated live, not just on first entry.

import type { MaterialType } from '../../data/types';
import { GeneratedMap, GridPoint, WorldScale } from './shared';
import { generateWorld1Map } from './world1';
import { generateWorld2Map } from './world2';
import { generateWorld3Map } from './world3';
import { generateWorld4Map } from './world4';
import { generateWorld5Map } from './world5';
import { generateWorld6Map } from './world6';
import { generateWorld7Map } from './world7';
import { generateWorld8Map } from './world8';

const GENERATORS = {
  1: generateWorld1Map,
  2: generateWorld2Map,
  3: generateWorld3Map,
  4: generateWorld4Map,
  5: generateWorld5Map,
  6: generateWorld6Map,
  7: generateWorld7Map,
  8: generateWorld8Map,
};
type Mirrored = keyof typeof GENERATORS;

// Ordinary band physics (metal/semiconductor/insulator) all key off world 2
// (Bloch/tight-binding) -- the topic that actually distinguishes the three
// by band filling/gap width in the first place, rather than world 1's
// mean-field symmetry-breaking, which is about how *ordered* phases emerge
// from this baseline, not the baseline types themselves.
const TYPE_TO_WORLD: Record<MaterialType, Mirrored> = {
  metal: 2,
  semiconductor: 2,
  insulator: 2,
  metallicMagnet: 6,
  insulatingMagnet: 6,
  multiferroic: 6,
  ferroelectric: 6,
  quantumSpinLiquid: 7,
  kondoHeavyFermion: 8,
  superconductor: 5,
  chernSuperconductor: 5,
  quantumSpinHall: 3,
  chernInsulator: 4,
  fractionalChern: 4,
  // Its chiral edge comes from its fractional Chern half.
  fibonacciPhase: 4,
};

// Whether two types are mirrored by the same world.
export const mirrorsAlike = (a: MaterialType, b: MaterialType): boolean => TYPE_TO_WORLD[a] === TYPE_TO_WORLD[b];

// The world whose shape a type is given.
export const mirroredWorld = (type: MaterialType | undefined): Mirrored => (type && TYPE_TO_WORLD[type]) ?? 2;

export function generateWorld10Map(
  gridW: number,
  gridH: number,
  start: GridPoint,
  scale: WorldScale,
  playerType: MaterialType | undefined
): GeneratedMap {
  return GENERATORS[mirroredWorld(playerType)](gridW, gridH, start, scale);
}
