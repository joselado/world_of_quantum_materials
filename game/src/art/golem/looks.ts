import type { CrystalVariant } from '../../data/types';
import type { RimLight } from '../crystals';
import type { Habit } from './solids';

// What one material puts on the shared body (body.ts): the habit its grains
// are cut in, how far they are turned from one another, and what tells one
// grain from the next. The colour is the Material's own and the light is the
// world's; everything here is about the substance.

export interface GolemLook {
  seed: number;
  color: number;
  rim: RimLight;
  habit: Habit;
  // The habit of the free crystals on the shoulders and the back, where it is
  // another one.
  free?: Habit;
  // How far the lattices of the grains are turned from one another (radians)
  // and how much the grains differ in value.
  disorder: number;
  contrast: number;
  // A second colour of the same substance: the share of the grains that have
  // some of it, and how much.
  accent: number;
  accentShare: number;
  accentMix: number;
  // Of a layered material: how thick one sheet is, how far it slips against
  // the next, and how much of the accent every second one takes.
  sheet: number;
  slip: number;
  alternate: number;
  // The share of the small grains that are not there.
  missing: number;
  // A light of the material's own on the boundary of every grain, which never
  // moves.
  edgeLight?: number;
  // A network runs through the body in this colour, over the edges of its
  // crystals and through the gaps between them.
  network?: number;
  // How strong it is on the crystals, 1 where not said.
  networkStrength?: number;
  // Whether a fan of shards stands at its back.
  fan?: boolean;
}

export type GolemSubstance = Partial<Omit<GolemLook, 'color' | 'rim'>>;

const COMMON = {
  seed: 7,
  disorder: 0.36,
  contrast: 0.22,
  accentShare: 0.4,
  accentMix: 0.3,
  sheet: 0.1,
  slip: 0.05,
  alternate: 0,
  missing: 0,
};

const HABIT_OF: Record<CrystalVariant, Habit> = {
  shard: 'shard',
  spire: 'spire',
  prism: 'prism',
  cubic: 'cubic',
  octahedral: 'octahedral',
  rhombohedral: 'rhombohedral',
  tetragonal: 'tetragonal',
  layer: 'layer',
  layerTriangle: 'layer',
  layerSquare: 'layer',
};

// A compound with no substance of its own below wears the habit it has as a
// crystal.
export const plainSubstance = (variant: CrystalVariant): GolemSubstance => ({ habit: HABIT_OF[variant] });

export const SUBSTANCES = {
  // Scoured silicon: the mosaic of a solar wafer, each grain throwing back a
  // different share of the same light.
  silicon: { seed: 11, habit: 'octahedral', contrast: 0.34, accent: 0x5c86c4, accentMix: 0.45 },
  // Clouded quartz: flat columns, and on the shoulders the pointed ones that
  // quartz ends in where it grew free.
  silica: { seed: 23, habit: 'prism', free: 'spire', accent: 0xb9d4e6, accentMix: 0.45 },
  // Tarnished bismuth telluride, a topological insulator: dull inside, with
  // the current-carrying light on its boundary.
  bismuthTelluride: { seed: 34, habit: 'rhombohedral', accent: 0x7a55d0, accentMix: 0.3, edgeLight: 0xb9a2ff },
  // Septuple layers whose magnetization turns over from one to the next.
  magneticLayers: { seed: 43, habit: 'layer', sheet: 0.125, slip: 0.035, accent: 0xb4c04c, accentShare: 0, alternate: 0.26 },
  // Black ceramic, its grains unevenly charged with oxygen.
  cuprate: { seed: 53, habit: 'tetragonal', accent: 0x23282c, accentShare: 1, accentMix: 0.72, contrast: 0.3 },
  // Grey iron, its domains two tones of the same metal.
  iron: { seed: 61, habit: 'cubic', accent: 0xa07058, accentShare: 0.45, accentMix: 0.4 },
  // Green kagome mineral, every grain closed by a roof of triangles.
  herbertsmithite: { seed: 71, habit: 'spire', accent: 0x2f9a72, accentShare: 0.5, accentMix: 0.5 },
  // Brown-black honeycomb sheets, stacked loosely enough to slip.
  rutheniumChloride: { seed: 83, habit: 'layer', sheet: 0.095, slip: 0.09, accent: 0xa8683a, accentShare: 0.5, accentMix: 0.35 },
  // Whatever was thrown into the Scars: its grains put together roughly, and
  // some of their places empty.
  defective: { seed: 97, disorder: 0.6, missing: 0.4, contrast: 0.32, accent: 0xb0a8a4, accentMix: 0.4 },
  // The one body that is no material: dark and sharp, and what runs through it
  // is the model it is, in the colour of what it has learned (`network`, the
  // player's own).
  adapted: { seed: 107, habit: 'shard', fan: true, accent: 0x17131f, accentShare: 1, accentMix: 0.72, contrast: 0.3 },
} satisfies Record<string, GolemSubstance>;

export const golemLook = (color: number, substance: GolemSubstance, rim: RimLight): GolemLook => ({
  ...COMMON,
  habit: 'shard',
  accent: color,
  ...substance,
  color,
  rim,
});
