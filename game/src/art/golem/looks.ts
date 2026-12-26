import type { CrystalVariant } from '../../data/types';

// What one material puts on the shared body (anatomy.ts): how its grains are
// cut, how they return the light, what they carry on their faces, and what
// glows in the boundaries between them. The colour is the Material's own and
// the light is the world's; everything here is about the substance.

export interface GolemLook {
  seed: number;
  color: number;
  // A second colour of the same substance, and how much of it is mixed in
  // from grain to grain.
  accent: number;
  accentMix: number;
  // The raw stone under the colour: what the colour is pulled toward and how
  // far, and how much light the whole gives back.
  stone: number;
  stoneMix: number;
  albedo: number;

  habit: 'cubic' | 'octahedral' | 'prism' | 'tetragonal' | 'rhombohedral' | 'layer' | 'shard';
  // The habit and the slenderness of the free crystals on the shoulders, and
  // the share of the places for them that carry one.
  growth?: GolemLook['habit'];
  growthStretch: number;
  growths: number;
  // How far the lattices of the grains are turned from one another (radians),
  // how unevenly the grains stand out, how deep the habit's faces cut into
  // the mass, and how much the grains differ in value.
  disorder: number;
  relief: number;
  facetDepth: number;
  grainContrast: number;

  // The boundary: half its width, how deep the glowing matrix lies, its
  // colour, the size of its hot stretches and the share left cold.
  seamWidth: number;
  coreDepth: number;
  seam: number;
  seamScale: number;
  seamCold: number;
  eye: number;
  bloom: number;

  keyLight: number;
  skyLight: number;
  key: number;
  ambient: number;
  rim: number;
  rimFrom: 'above' | 'below';
  rimStrength: number;

  gloss: number;
  polish: number;
  bevel: number;
  wear: number;
  // Light passed through the grain, 0 for an opaque one.
  clear: number;
  mottle: number;

  // Layers across the c axis: their thickness, how dark the gap between two
  // and the difference between alternate ones.
  layers?: { pitch: number; depth: number; alternate: number };
  domains?: { width: number; contrast: number };
  // Share of the surface that is pore.
  pits?: number;
  weave?: { pitch: number; contrast: number };
  vacancies?: { pitch: number; share: number };
}

export type GolemSubstance = Partial<Omit<GolemLook, 'color' | 'keyLight' | 'skyLight' | 'rim' | 'rimFrom'>>;

// The heat every golem has in it, and the colour of its eyes and its heart:
// the family's shared mark, whatever the body is made of.
const EMBER = 0xffb04a;
const EYE = 0xffd27a;

const COMMON: Omit<GolemLook, 'color' | 'keyLight' | 'skyLight' | 'rim' | 'rimFrom' | 'habit' | 'accent'> = {
  seed: 7,
  accentMix: 0.12,
  stone: 0x3a3d44,
  stoneMix: 0.25,
  albedo: 0.85,
  growthStretch: 1.4,
  growths: 0.85,
  disorder: 1.5,
  relief: 0.1,
  facetDepth: 0.97,
  grainContrast: 0.14,
  seamWidth: 0.008,
  coreDepth: 0.74,
  seam: EMBER,
  seamScale: 4.2,
  seamCold: 0.42,
  eye: EYE,
  bloom: 1,
  key: 1.95,
  ambient: 0.46,
  rimStrength: 2,
  gloss: 0.12,
  polish: 18,
  bevel: 0.016,
  wear: 0.5,
  clear: 0,
  mottle: 0.16,
};

const HABIT_OF: Record<CrystalVariant, GolemLook['habit']> = {
  shard: 'shard',
  spire: 'prism',
  prism: 'prism',
  cubic: 'cubic',
  octahedral: 'octahedral',
  rhombohedral: 'rhombohedral',
  tetragonal: 'tetragonal',
  layer: 'layer',
  layerTriangle: 'layer',
  layerSquare: 'layer',
};

// A compound with no substance of its own below (whatever The Adapted has
// taken the form of) wears its habit, and its layers if it has them.
export function plainSubstance(variant: CrystalVariant): GolemSubstance {
  const habit = HABIT_OF[variant];
  return habit === 'layer' ? { habit, layers: { pitch: 0.036, depth: 0.3, alternate: 0 }, growthStretch: 1 } : { habit };
}

export const SUBSTANCES = {
  // Scoured silicon: the mirror-bright mosaic of a solar wafer, each grain
  // throwing back a different share of the same light.
  silicon: { seed: 11, stoneMix: 0.1, habit: 'octahedral', grainContrast: 0.3, gloss: 0.5, polish: 26, accent: 0x5c86c4, accentMix: 0.5, wear: 0.7, mottle: 0.06, facetDepth: 0.94, growthStretch: 1.15 },
  // Clouded quartz: clear columns gone milky, in a film of cold glass.
  silica: { seed: 23, stone: 0x8fa0ac, stoneMix: 0.6, albedo: 1, habit: 'prism', growthStretch: 1.7, growths: 1, clear: 0.42, accent: 0xb9d4e6, accentMix: 0.25, gloss: 0.45, polish: 40, mottle: 0.3, seam: 0xbfeaff, seamWidth: 0.011, seamCold: 0.34, bloom: 0.55 },
  // Tarnished bismuth telluride: silver books of layers, violet in the gaps.
  bismuthTelluride: { seed: 34, habit: 'rhombohedral', growth: 'layer', growthStretch: 1, layers: { pitch: 0.04, depth: 0.34, alternate: 0 }, accent: 0x7a55d0, accentMix: 0.16, gloss: 0.4, polish: 14 },
  // Septuple layers whose magnetization turns over from one to the next.
  magneticLayers: { seed: 43, habit: 'layer', layers: { pitch: 0.052, depth: 0.42, alternate: 0.3 }, accent: 0xb4c04c, accentMix: 0.16, gloss: 0.22, polish: 12, seam: 0xffc45a },
  // Sintered black ceramic, full of pores, its boundaries hot only in places:
  // the weak links that a current has to tunnel through.
  cuprate: { seed: 53, stone: 0x14181c, stoneMix: 0.84, habit: 'tetragonal', pits: 0.2, gloss: 0.14, polish: 8, accent: 0x2f7f86, accentMix: 0.12, seamCold: 0.5, seamScale: 9, seamWidth: 0.009, seam: 0x7fe8ff, mottle: 0.3, grainContrast: 0.18, growthStretch: 1.25 },
  // Grey iron with its domains etched out.
  iron: { seed: 61, habit: 'cubic', domains: { width: 0.105, contrast: 0.15 }, gloss: 0.36, polish: 12, accent: 0xa07058, accentMix: 0.34, wear: 0.75, growths: 0.55, growthStretch: 1, facetDepth: 0.93 },
  // Green kagome mineral, half clear.
  herbertsmithite: { seed: 71, stone: 0x1f5a48, stoneMix: 0.55, albedo: 0.78, habit: 'rhombohedral', growthStretch: 1.2, growths: 1, weave: { pitch: 0.055, contrast: 0.2 }, clear: 0.26, accent: 0x2fae84, accentMix: 0.4, gloss: 0.4, polish: 30, seam: 0xd8ff8a },
  // Brown-black honeycomb sheets, stacked loosely enough to slip.
  rutheniumChloride: { seed: 83, habit: 'layer', layers: { pitch: 0.03, depth: 0.5, alternate: 0.12 }, accent: 0xa8683a, accentMix: 0.3, gloss: 0.26, polish: 10 },
  // Whatever was thrown into the Scars: sites missing from its lattice.
  defective: { seed: 97, stone: 0x9a9498, stoneMix: 0.52, albedo: 1.08, key: 2.3, ambient: 0.52, vacancies: { pitch: 0.075, share: 0.07 }, gloss: 0.24, polish: 14, accentMix: 0.2, seam: 0xff8a3c },
  // The one body that is no material: dark, sharp, and lit by the network.
  adapted: { seed: 107, stone: 0x2c2a36, habit: 'shard', growths: 1, growthStretch: 1.5, grainContrast: 0.22, gloss: 0.3, polish: 22, accent: 0x6a5a86, accentMix: 0.25, seam: 0xb488ff, seamCold: 0.34, seamWidth: 0.011, bloom: 0.9, eye: 0xe6d2ff },
} satisfies Record<string, GolemSubstance>;

export interface GolemLight {
  light: number;
  rim: { color: number; from: 'above' | 'below' };
}

export function golemLook(color: number, substance: GolemSubstance, world: GolemLight): GolemLook {
  return {
    ...COMMON,
    habit: 'shard',
    accent: color,
    ...substance,
    color,
    keyLight: world.light,
    skyLight: world.rim.from === 'below' ? 0x6f6f92 : 0x9fb4d8,
    rim: world.rim.color,
    rimFrom: world.rim.from,
  };
}
