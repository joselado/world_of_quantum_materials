import type { RimLight } from './crystals';

// Per-world overworld skin: sky colours, off-path vs. on-path ground color,
// ambient tile decoration, and the fog target color distant ground blends
// toward. The painted sky and far land of each world are art/skyPainting.ts's.
// Keeps OverworldScene's rendering generic across worlds -- only this table
// changes per world, matching DESIGN.md's per-world biome themes.

export type DecorationKind = 'flowers' | 'mosaic' | 'edgeFlow' | 'crystalGlints' | 'orbitRings' | 'flowLines' | 'networkNodes' | 'ripples' | 'cracks' | 'mistMotes' | 'dissolve';

// What the *off-path* terrain actually is, not just what color it is painted.
// terrain/plan.ts's offPathKindOf resolves this to the TerrainKind whose
// module under terrain/materials/ draws it, so each world's impassable surround
// reads as its own substance: 'forest' the Mean Fields' summer canopy,
// 'columns' the Stone Lattice's colonnade, 'deadFloor' the Winding Borders'
// boulders on the gapped bulk, 'charged' the Storm Flats' flood with its
// heath islands, 'ice' the Vortex Glacier's melt water and its vortex pits,
// 'coast' the Broken Coast's checkered rock and its sea, 'canyon' the
// Entangled Canyon's depth with its pillars and arches, 'lakes' the Screened
// Lakes' water, its islets and the moments burning in it, 'lava' the Defect
// Scars' lava, 'consuming' the Devouring Mirror's reconfiguring facets, and
// 'rock' bare ground with no accent at all, which no world carries.
//
// The ground plane stays flat under all of them: a theme changes the color,
// what is laid over it and what stands on it, never the height of the floor.
// The road stands a step above it (terrain/bank.ts), which is painted.
export type WallTheme = 'rock' | 'forest' | 'columns' | 'deadFloor' | 'charged' | 'ice' | 'coast' | 'canyon' | 'lakes' | 'lava' | 'consuming';

export interface Biome {
  name: string;
  skyTop: number;
  skyBottom: number;
  // One flat colour for this world's land seen from far away, which the
  // Qumatuomi map's miniatures fill its ridge with (art/qumatuomiMap.ts). The
  // horizon of the overworld and of the arena is art/skyPainting.ts's.
  hillColor: number;
  ground: number; // off-path fill
  path: number; // walkable trail fill
  fogTarget: number;
  // The colour of the light that falls on this world's ground: the sun's while
  // there is one, and what the world itself emits after it is gone (WORLDS.md's
  // light rule). The battle arena lights its floor with it, and it is read as
  // a hue only, never as a value (art/colors.ts's `litBy`), so it cannot move
  // the arena's legibility.
  light: number;
  // The light on a crystal's edge (art/crystals.ts's drawRim). From above it is
  // the sky as one sees it over the horizon, at the brightness of a light. From
  // World 9 on there is no sky light to receive (WORLDS.md's light rule), and
  // it is what the ground gives off, from below.
  rim: RimLight;
  clouds: boolean;
  // How fast those clouds cross the sky, in pixels per second, zero for a
  // still sky. Only the Winding Borders run this: racing cloud over ground where
  // nothing can move is that world's whole tension.
  cloudDrift: number;
  decoration: DecorationKind;
  // How much of the walkable route carries that decoration. A scatter (the
  // Mean Fields' flowers, the Defect Scars' cracks) wants a fraction; a floor
  // *pattern* wants all of it, since the Stone Lattice's aisle is an actual
  // repeating wallpaper group and a wallpaper group with holes in it is not
  // one.
  decorationChance: number;
  wallTheme: WallTheme;
}

// World 1, the Mean Fields (mean field, spontaneous symmetry breaking):
// bright morning, and the only world whose value break runs the way a field
// runs rather than the way a track does. You walk *in* the field -- pale
// wheat and mown grass underfoot -- and dark summer canopy is what hems it
// in, so the walkable route is the bright thing on screen and the surround
// is the dark one. A dirt trail through light grass would invert that and
// turn the world into a path across a lawn.
const MEAN_FIELDS: Biome = {
  name: 'meanFields',
  skyTop: 0x8fd0ff,
  skyBottom: 0xe8f6ff,
  hillColor: 0x2f6b3c,
  ground: 0x16341c,
  path: 0xd9d295,
  fogTarget: 0xbfe3ff,
  light: 0xffe08c,
  rim: { color: 0xc4e9ff, from: 'above' },
  clouds: true,
  cloudDrift: 0,
  decoration: 'flowers',
  decorationChance: 0.16,
  wallTheme: 'forest',
};

// World 2, the Stone Lattice (symmetries, tight-binding, effective models):
// an open-air stone cloister in hard midday sun, and the only architecture in
// the game. Every contrast axis flips against the Mean Fields at once --
// organic against geometric, green against sandstone, soft irregular edges
// against hard straight ones -- which is what stops two consecutive daylight
// worlds from reading as one place.
//
// Cloudless, deliberately: the Mean Fields carry morning cloud and the
// Winding Borders carry racing cloud, so a hard empty midday sky is this
// world's own slot in that sequence.
const STONE_LATTICE: Biome = {
  name: 'stoneLattice',
  skyTop: 0x5aa6e0,
  skyBottom: 0xd6e6f0,
  // Sandstone: the colonnade seen from a world away.
  hillColor: 0xb99a72,
  // The deep cast shadow *between* the columns, which is what the off-path
  // fill actually is here -- the lit stone is the accent standing in it.
  ground: 0x4a3427,
  path: 0xdcc9a8,
  fogTarget: 0xe0d3ba,
  light: 0xffdca8,
  rim: { color: 0xffeec8, from: 'above' },
  clouds: false,
  cloudDrift: 0,
  decoration: 'mosaic',
  // A tiled aisle is a wallpaper group, so it covers the whole floor. A
  // wallpaper group with holes in it is not one.
  decorationChance: 1,
  wallTheme: 'columns',
};

// World 3, the Winding Borders (topological band theory): a network of lit
// ledges a shallow step above the bulk domains, which are fields of dead
// boulders flanking them. Bulk-boundary correspondence made literal -- the
// edge state is the only place you can stand, and the bulk is over the side.
//
// The step is shallow because a gapped bulk is genuinely matter -- present,
// extended, inert, just unavailable. That the bulk is boulders rather than a flat
// wash is what makes it read as unwalkable at a glance
// (scenes/overworld/terrain/materials/deadFloor.ts). The domain colors come
// from the generator (world/generators/world3.ts's DOMAIN_PALETTE) and label
// each phase; `ground` is the dim slate they are mixed over.
const WINDING_BORDERS: Biome = {
  name: 'windingBorders',
  skyTop: 0x4f9fd8,
  skyBottom: 0xcfe6f2,
  // Dead ochre: the bulk as low flat-topped plateaus with an abrupt step
  // wherever two domains meet.
  hillColor: 0x8a7a5a,
  ground: 0x394349,
  path: 0xdfe6e2,
  fogTarget: 0xbcd6e0,
  light: 0xffd592,
  rim: { color: 0x96d6ff, from: 'above' },
  clouds: true,
  cloudDrift: 22,
  decoration: 'edgeFlow',
  decorationChance: 1,
  wallTheme: 'deadFloor',
};

// World 4, the Storm Flats (magnetic field, quantum Hall, Landau levels): a
// plain under flood in a storm, with a wet gravel road through the water and
// islands of heath in it. A smooth landscape filled up to a level is the
// percolation picture of the quantum Hall plateau: the states of the bulk run
// along closed shorelines around the islands, and the road is the one line
// that goes through (scenes/overworld/terrain/materials/pools.ts, heath.ts).
// The strikes land in the water and light it (charged.ts).
//
// Indigo rather than storm-violet. Violet belongs to the Devouring Mirror by
// right, as the finale, and this world is the reason that has to be said out
// loud -- a storm is the one other thing in the game that wants it.
const STORM_FLATS: Biome = {
  name: 'stormFlats',
  skyTop: 0x151a3a,
  skyBottom: 0x3a4270,
  // The plain's far edge in the light of the storm.
  hillColor: 0x8492d8,
  // Flood water under a storm, and a wet gravel road through it.
  ground: 0x22305c,
  path: 0x8488a4,
  fogTarget: 0x2b3260,
  light: 0xa4b8ff,
  rim: { color: 0x9fb0ff, from: 'above' },
  // The cloud sprite is a fair-weather cumulus and a storm is not made of
  // those; this world's sky activity is its arcs.
  clouds: false,
  cloudDrift: 0,
  decoration: 'orbitRings',
  decorationChance: 0.26,
  wallTheme: 'charged',
};

// World 5, the Vortex Glacier (superconductivity, Nambu, Majorana): an open
// sheet of ice at overcast twilight, lying in dark melt water with floes and
// pressure ice, and the route parting around one or two vortex pits punched
// through it. The ice has pushed the field out of itself, and it shows only in the
// pits, where the trapped flux glows with the supercurrent circling it
// (terrain/materials/ice.ts). The world is the place that pushes something
// invisible away from itself, rather than "the ice one".
//
// Held desaturated: the cold is in the narrow range of hues, and the value
// break between pale ice and dark water is what says where one can walk.
const VORTEX_GLACIER: Biome = {
  name: 'vortexGlacier',
  skyTop: 0x3c4a56,
  skyBottom: 0x6e808c,
  // Pale ice-cyan: pressure ridges seen from a world away.
  hillColor: 0x9fc8d8,
  // Dark melt water, beside the sheet of ice one walks on.
  ground: 0x26485a,
  path: 0xa8c8d4,
  fogTarget: 0x7e939e,
  light: 0xb0dcf0,
  rim: { color: 0xc6e4f0, from: 'above' },
  // Overcast: an unbroken lid rather than discrete clouds.
  clouds: false,
  cloudDrift: 0,
  decoration: 'flowLines',
  decorationChance: 1,
  wallTheme: 'ice',
};

// World 6, the Broken Coast (classical magnetism, magnons): night under a
// green aurora, walked along a shingle beach with the topic's two halves
// standing either side of it. Seaward, open water carrying the spin wave as one
// swell that travels onto the beach, dark blue in its troughs and light blue
// on its crests (terrain/materials/sea.ts); landward, an antiferromagnet as
// checkered rock, two greys on two sublattices, broken along its domain walls
// (terrain/materials/coast.ts).
//
// The darkest point of the light arc before the sun comes back low once more
// in World 7: everything visible here is lit by the aurora.
//
// The false calm, and anatomically so -- the mood relaxes after ice and
// storm while the lethality does not: the sea beside the beach is open water
// at night, and the rock is broken along every wall.
const BROKEN_COAST: Biome = {
  name: 'brokenCoast',
  skyTop: 0x050a14,
  skyBottom: 0x0d1622,
  // Aurora green rather than rock grey: the aurora on the rock's tops is what
  // a world away can see of it.
  hillColor: 0x6a8f7c,
  // Cool dark rock, which the checkerboard straddles; the sea's own dark blue
  // comes from the generator (world/generators/world6.ts's SEA_TINT).
  ground: 0x262c33,
  path: 0x858a80,
  fogTarget: 0x18241f,
  light: 0xa4e2c2,
  rim: { color: 0x62e8a2, from: 'above' },
  clouds: false,
  cloudDrift: 0,
  decoration: 'ripples',
  decorationChance: 0.55,
  wallTheme: 'coast',
};

// World 7, the Entangled Canyon (entanglement, tensor networks): a canyon in
// the last sun. The road runs on islands of rock joined by bridges, the ladder
// of sites and bonds the generator builds, and in the depth beside it stand
// more pillars, some joined by natural arches and some alone
// (terrain/materials/canyon.ts).
//
// In a tensor network the bond is what carries the entanglement between two
// sites: an arch is one, and a pillar without an arch is a product state.
//
// Kept still and structural: "shifting and alive" belongs entirely to the
// Devouring Mirror. The sky darkens and the first stars come out on the way to
// the pass, since this is the last sun of the game.
const ENTANGLED_CANYON: Biome = {
  name: 'entangledCanyon',
  skyTop: 0x4f6f94,
  skyBottom: 0xf4cf94,
  hillColor: 0xa06a4a,
  ground: 0x4b3029,
  path: 0xf0d9a6,
  fogTarget: 0xdcae82,
  light: 0xffc67a,
  rim: { color: 0xffdca0, from: 'above' },
  clouds: false,
  cloudDrift: 0,
  decoration: 'networkNodes',
  decorationChance: 1,
  wallTheme: 'canyon',
};

// World 8, the Screened Lakes (quantum magnetism, spinons, Kondo): lakes at
// dusk that hold the last colour of the sky, islets with trees and reeds
// standing in them, and grassy banks between the lakes as the only footing.
// The silhouette is horizontal -- flat water, flat mist, upright reeds --
// which is what keeps it apart from the canyon before it and the lava after.
//
// The threat is the water, and what is in it: a local moment burns in the
// middle of the larger lakes with its screening rings around it, which is Kondo
// screening made into a place (terrain/materials/lakes.ts, bog.ts).
//
// The mist lies on the water rather than through the air, so the sky is open
// above it, with its first links between the stars.
//
// The ground/path value break is held wide: this is the haziest world in the
// game and the walkable route has to stay readable through that on its own
// colour break.
const SCREENED_LAKES: Biome = {
  name: 'screenedLakes',
  // Dark above, rose on the skyline: the sun is just gone.
  skyTop: 0x232b56,
  skyBottom: 0xe39a94,
  hillColor: 0x3c3f63,
  ground: 0x2b3260,
  path: 0x84906a,
  fogTarget: 0xb58ba6,
  light: 0xd2d096,
  rim: { color: 0xf2b6bc, from: 'above' },
  clouds: false,
  cloudDrift: 0,
  decoration: 'mistMotes',
  decorationChance: 0.5,
  wallTheme: 'lakes',
};

// World 9, the Defect Scars (excitations and defects): damage past and damage
// present in the same frame. The walkable scorched clay reads as old scars,
// closed and healed over, while everything one cannot walk on is lava, wounds
// still open and glowing -- and a lattice defect is exactly that, frozen-in
// damage that never heals.
//
// Self-luminous, per the light rule: the last sun set over World 7, and
// everything here is lit by the lava.
const DEFECT_SCARS: Biome = {
  name: 'defectScars',
  skyTop: 0x1a0808,
  skyBottom: 0x3a1414,
  // Hot rock, lit by its own lava.
  hillColor: 0x8a4c33,
  // Molten, and beside it the plain of cooled rock one walks on.
  ground: 0xa8300f,
  path: 0x6e4c40,
  fogTarget: 0x2e1010,
  light: 0xffa474,
  rim: { color: 0xff8a52, from: 'below' },
  clouds: false,
  cloudDrift: 0,
  decoration: 'cracks',
  decorationChance: 0.4,
  wallTheme: 'lava',
};

// World 10, the Devouring Mirror (machine learning for quantum materials):
// the world that is not a world. Shifting silver-violet, the terrain
// reconfiguring around whatever crystal the player currently is, and the path
// dissolving behind them as the world re-forms ahead -- the name has to be a
// description rather than a boast, so the world must visibly take something.
//
// Violet belongs here by right, as the finale, which is why the Storm Flats
// are indigo and the Broken Coast's aurora is pure green.
const DEVOURING_MIRROR: Biome = {
  name: 'devouringMirror',
  skyTop: 0x2a1a3a,
  skyBottom: 0x6a4a8a,
  hillColor: 0x5a3a7a,
  // Near-black, so the network lying on it is the only light the ground has,
  // and the surround reads as a drop rather than as darker floor.
  ground: 0x0a0612,
  path: 0xd8c8ee,
  fogTarget: 0x30204a,
  light: 0xcbb0fa,
  rim: { color: 0xcfa6ff, from: 'below' },
  clouds: false,
  cloudDrift: 0,
  decoration: 'dissolve',
  decorationChance: 1,
  wallTheme: 'consuming',
};

export const BIOMES: Partial<Record<number, Biome>> = {
  1: MEAN_FIELDS,
  2: STONE_LATTICE,
  3: WINDING_BORDERS,
  4: STORM_FLATS,
  5: VORTEX_GLACIER,
  6: BROKEN_COAST,
  7: ENTANGLED_CANYON,
  8: SCREENED_LAKES,
  9: DEFECT_SCARS,
  10: DEVOURING_MIRROR,
};

export function getBiome(world: number): Biome {
  return BIOMES[world] ?? MEAN_FIELDS;
}
