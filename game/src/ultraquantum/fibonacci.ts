import { EFFECT_STYLE } from '../art/attackStyles';
import { SIGNS } from '../art/moveIcons';
import { HALOS } from '../art/passiveHalos';
import {
  EDITION_CRYSTALS,
  HYBRID_RESULT_NAMES,
  MATERIAL_TYPE_NAMES,
  MOVES,
  MOVE_COMPATIBILITY,
  QUASIPARTICLE_NAMES,
  SCREENING_CHANNELS,
  TUNABLE_MOVE_CLASSES,
  TYPE_LOOK,
  findMaterialByName,
} from '../data/materials';
import { DEFEAT_LINES, ENCOUNTER_GREETINGS, VICTORY_LINES } from '../data/greetings';
import { MATERIAL_BLURBS, MATERIAL_BLURBS_BRIEF, TYPE_FALLBACK_BLURBS } from '../data/materialdex';
import { MOVE_CLASS_LORE, MOVE_CLASS_LORE_BRIEF } from '../data/moveLore';
import { BUILT_IN_PASSIVES, EXTRA_AURAS } from '../data/passives';
import type { CrystalVariant, HybridParents, Material, MaterialType, Move } from '../data/types';
import { goldenHalo, goldenSign } from './goldenSpiral';

// The Fibonacci anyon and the three hybrids that host it.
//
// One crystal of each can hold a superconductor in one region and a fractional
// Chern insulator in another. Theory predicts that the two together, at a filling
// of two thirds, host Fibonacci anyons. Nobody has measured one yet, and the texts
// for the player say so.
//
// Everything here stands in the tables of the game only while the edition is on
// (offerFibonacci), like the two new attacks (moves.ts), so the present game, its
// docs and its guide know nothing of it.

export const FIBONACCI_WEAVE = 'fibonacciWeave';
export const FIBONACCI_AURA = 'fibonacciAura';
export const FIBONACCI_COLOR = 0xd7b4ff;
// The same violet, deeper, for the body of the phase: the flame round the crystal has
// the light one, and the body would go under in it.
const PHASE_COLOR = 0x9146ec;

// The third parent. It lives among the quantum Hall crystals of ultraquantum World 4.
export const SUPER_MOIRE = 'Super-Moiré Graphene Multilayer';

const BORON_NITRIDE = 0xdfeaf2;

export interface FibonacciHybrid {
  name: string;
  parent: string;
  // The worlds whose portals hold the parts of its recipe.
  worlds: number[];
  // What shows on the sheet of the parent (data/types.ts's `HybridParents`), and the
  // outlines of the other two. Three different two-dimensional crystals, so no outline
  // comes twice in one of them.
  own: NonNullable<HybridParents['sheetA']>;
  phase: CrystalVariant;
  superconductor: CrystalVariant;
}
export const FIBONACCI_HYBRIDS: FibonacciHybrid[] = [
  { name: 'Fibonacci Twisted MoTe₂', parent: 'Twisted Bilayer MoTe₂', worlds: [1, 2, 3], own: { layers: 2 }, phase: 'layerTriangle', superconductor: 'layerSquare' },
  { name: 'Fibonacci Pentalayer/hBN', parent: 'Rhombohedral Pentalayer Graphene/hBN Moiré', worlds: [4, 5, 6], own: { layers: 5, on: BORON_NITRIDE }, phase: 'layerSquare', superconductor: 'layerTriangle' },
  { name: 'Fibonacci Super-Moiré', parent: SUPER_MOIRE, worlds: [7, 8, 9, 10], own: { layers: 3, domains: 4 }, phase: 'layer', superconductor: 'layerSquare' },
];
const SUPER_MOIRE_WORLD = 4;
export const wildsOf = (world: number): Material[] => (world === SUPER_MOIRE_WORLD ? [superMoire] : []);
export const hybridOfWorld = (world: number): FibonacciHybrid => FIBONACCI_HYBRIDS.find((h) => h.worlds.includes(world))!;
export const isFibonacciHybrid = (name: string) => FIBONACCI_HYBRIDS.some((h) => h.name === name);

const MOVE: Move = { id: FIBONACCI_WEAVE, name: 'Fibonacci Weave', class: 'fibonacci', power: 12 };

const superMoire: Material = {
  name: SUPER_MOIRE,
  type: 'fractionalChern',
  color: 0xf0b45a,
  variant: 'layerTriangle',
  moves: ['fluxTwist', 'thermalFluctuation'],
};

// What such a crystal is made of, in the look of a fusion. All three compounds are
// two-dimensional materials, so each is three thin sheets: the region that is a fractional
// Chern insulator, cut and coloured as the parent is, the region that is a superconductor,
// in its blue, and between them the predicted phase of the two together, in the violet of
// the anyon. The outlines of the last two are signs that tell three crystals apart, and
// name no material.
function hybrid({ name, parent, own, phase, superconductor }: FibonacciHybrid): Material {
  const { color, variant } = parent === SUPER_MOIRE ? superMoire : findMaterialByName(parent)!;
  return {
    name,
    type: 'fibonacciPhase',
    color: FIBONACCI_COLOR,
    variant,
    moves: [FIBONACCI_WEAVE, 'fluxTwist', 'higgsOscillation'],
    hybridParents: { colorA: color, variantA: variant, colorB: 0x7fd1e8, variantB: superconductor, third: { color: PHASE_COLOR, variant: phase }, sheetA: own },
  };
}

const LORE =
  'An anyon that remembers. Bring two of them together, and they become either nothing or one of them again. So the number of states that a group of them shares grows like the Fibonacci numbers, 1, 2, 3, 5, 8, and each new one multiplies it by almost the golden ratio, about 1.618. Moving them around each other changes this shared state, and it can come as close as we like to every superposition in which the whole group joins to the same result. Theory predicts them where many superconducting regions sit inside a fractional Chern insulator. Nobody has measured one in a material yet.';
const LORE_BRIEF = 'Two of them join to nothing or to one again, so their shared states grow like the Fibonacci numbers. Predicted, and not measured in a material yet.';

const PREDICTED = 'This phase is predicted by theory, and nobody has measured it yet.';
const BLURBS: Record<string, [string, string]> = {
  [SUPER_MOIRE]: [
    'Several graphene sheets, each one turned by a small angle against the one below. Each pair of neighbors makes a moiré pattern, and the two patterns beat like two tones that almost agree, so a third and much longer pattern appears, the super-moiré. Superconductivity has been seen in such stacks, and fractional Chern states are predicted in their flat bands.',
    'Graphene sheets, each one turned by a small angle against the next. Their moiré patterns beat and make a much longer one, the super-moiré.',
  ],
  'Fibonacci Twisted MoTe₂': [
    `One twisted bilayer with two regions. In one of them the electrons form a fractional Chern insulator, in the other one they pair. Where the two regions work together, an anyon appears that neither of them has alone, the Fibonacci anyon. Lead two of these anyons around each other, and the whole crystal remembers the way they went. No single part of it does. ${PREDICTED}`,
    `One twisted bilayer that is a fractional Chern insulator on one side and a superconductor on the other. Its anyons would leave a memory of their way that no single part holds. ${PREDICTED}`,
  ],
  'Fibonacci Pentalayer/hBN': [
    `Five graphene layers on boron nitride. The electric field across them and the filling choose what the electrons do, so one region could hold a fractional Chern insulator and the region beside it a superconductor. Together they are predicted to host the Fibonacci anyon. What a group of them shares lies in no single place, so a small noise in one place hardly reaches it. A thought would be safe there. ${PREDICTED}`,
    `Five graphene layers on boron nitride, with a fractional Chern insulator beside a superconductor. What its anyons share would lie in no single place, and a thought would be safe there. ${PREDICTED}`,
  ],
  'Fibonacci Super-Moiré': [
    `The long pattern of a super-moiré divides the crystal into domains. Imagine that one domain holds a fractional Chern insulator and its neighbor a superconductor, again and again over the whole sheet. When the many lines between them work together, the Fibonacci anyon is predicted. The ways of many such anyons make one braid. Nobody knows what a braid as large as the world would remember. ${PREDICTED}`,
    `A super-moiré sheet whose domains are fractional Chern insulators and superconductors in turn. The ways of its anyons would make one braid. ${PREDICTED}`,
  ],
};

const TYPE: MaterialType = 'fibonacciPhase';
// Set in one table of the game while the edition is on, and taken out again.
type Row = [table: Record<string, unknown>, key: string, value: unknown];

const rows = (): Row[] => [
  [MOVES, FIBONACCI_WEAVE, MOVE],
  [QUASIPARTICLE_NAMES, 'fibonacci', 'Fibonacci'],
  // Neutral, without a spin of its own, and no order parameter behind it.
  [SCREENING_CHANNELS, 'fibonacci', []],
  [EFFECT_STYLE, 'fibonacci', { color: FIBONACCI_COLOR, shape: 'weave' }],
  [SIGNS, 'fibonacci', goldenSign],
  [MOVE_CLASS_LORE, 'fibonacci', LORE],
  [MOVE_CLASS_LORE_BRIEF, 'fibonacci', LORE_BRIEF],
  // The electrons and the lattice of any conductor, the amplitude mode of its
  // superconducting region, the anyons of its fractional one, and its own.
  [MOVE_COMPATIBILITY, TYPE, ['electron', 'phonon', 'higgs', 'chargedAnyon', 'fibonacci']],
  [TYPE_LOOK, TYPE, { color: FIBONACCI_COLOR, variant: 'layer' }],
  [MATERIAL_TYPE_NAMES, TYPE, 'Fibonacci Phase'],
  [TYPE_FALLBACK_BLURBS, TYPE, `One crystal that is a superconductor in one region and a fractional Chern insulator in another. Together they are predicted to host the Fibonacci anyon. ${PREDICTED}`],
  [ENCOUNTER_GREETINGS, TYPE, '{name} remembers every way it was ever turned.'],
  [VICTORY_LINES, TYPE, '{name} keeps every turn it was given, and now this one too. Victory!'],
  [DEFEAT_LINES, TYPE, '{name} closes its spiral around you. Defeat.'],
  [
    BUILT_IN_PASSIVES,
    FIBONACCI_AURA,
    { id: FIBONACCI_AURA, name: 'Fibonacci Aura', description: 'Each new anyon keeps the memory of all the ones before it. In an ultraquantum fight one third of the meter fills by itself in every round.' },
  ],
  [HALOS, FIBONACCI_AURA, goldenHalo],
  ...FIBONACCI_HYBRIDS.map(({ name }): Row => [EXTRA_AURAS, name, [FIBONACCI_AURA]]),
  ...Object.entries(BLURBS).flatMap(([name, [full, brief]]): Row[] => [[MATERIAL_BLURBS, name, full], [MATERIAL_BLURBS_BRIEF, name, brief]]),
];

export function offerFibonacci(on: boolean) {
  const there = FIBONACCI_WEAVE in MOVES;
  if (on === there) return;
  for (const [table, key, value] of rows()) {
    if (on) table[key] = value;
    else delete table[key];
  }
  if (on) {
    TUNABLE_MOVE_CLASSES.push('fibonacci');
    EDITION_CRYSTALS.push(superMoire, ...FIBONACCI_HYBRIDS.map(hybrid));
    FIBONACCI_HYBRIDS.forEach((h) => HYBRID_RESULT_NAMES.add(h.name));
  } else {
    TUNABLE_MOVE_CLASSES.splice(TUNABLE_MOVE_CLASSES.indexOf('fibonacci'), 1);
    EDITION_CRYSTALS.length = 0;
    FIBONACCI_HYBRIDS.forEach((h) => HYBRID_RESULT_NAMES.delete(h.name));
  }
}
