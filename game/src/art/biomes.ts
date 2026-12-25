import type { RimLight } from './crystals';

// Per-world overworld skin: sky/ceiling gradient, distant self, off-path vs.
// on-path ground color, ambient tile decoration, and the fog target color
// distant tiles blend toward. Keeps OverworldScene's rendering generic across
// worlds -- only this table changes per world, matching DESIGN.md's per-world
// biome themes.

export type DecorationKind = 'flowers' | 'mosaic' | 'edgeFlow' | 'crystalGlints' | 'orbitRings' | 'flowLines' | 'networkNodes' | 'ripples' | 'cracks' | 'mistMotes' | 'dissolve';

// What the *off-path* terrain actually is, not just what color it is painted.
// terrain/plan.ts's offPathKindOf resolves this to the TerrainKind whose
// module under terrain/materials/ draws the tile's accent, so each world's
// impassable surround reads as its own substance: 'forest' the Mean Fields'
// summer canopy, 'columns' the Stone Lattice's colonnade, 'deadFloor' the
// Winding Borders' sunken bulk, 'charged' the Storm Flats' live ground, 'ice' the
// Vortex Glacier's frozen lake and its vortex pits, 'coast' the Broken
// Coast's checkered rock and its swelling sea, 'bog' the Screened Swamp's open water, its reeds
// and the moments burning in it, 'lava' the Defect Scars' molten crust, 'consuming'
// the Devouring Mirror's reconfiguring facets, and 'rock' bare ground with no
// accent at all -- which in the Entangled Web means true black, since its
// surround is nothing and there is nothing out there to draw.
//
// The ground plane stays flat under all of them: a theme changes the color
// and what is laid over it, never the height of the floor. What a theme may
// do is stand sprites on that flat ground, which is what the trees, columns
// and reeds are.
export type WallTheme = 'rock' | 'forest' | 'columns' | 'deadFloor' | 'charged' | 'ice' | 'coast' | 'bog' | 'lava' | 'consuming';

export interface Biome {
  name: string;
  skyTop: number;
  skyBottom: number;
  // The world's distant self -- how it looks from a world away (WORLDS.md
  // section 4). `hillColor` is its base color and `hillAlpha` its swallow, how
  // much of the silhouette survives the mist, with zero meaning a world whose
  // horizon is nothing at all. Both belong to the world depicted and are read
  // by its *neighbour's* renderer: standing in world N, the horizon draws from
  // world N+1's entry. Neither carries any atmosphere of its own -- the fog is
  // applied at render from the live haze target, which is what lets the
  // silhouette follow the retint as the player nears a gate. A swallow value
  // is bounded by how far the base color sits from the fog it is drowned into:
  // a world whose profile cannot stay inside a narrow excursion from the mist
  // goes to zero rather than to a slab.
  hillColor: number;
  hillAlpha: number;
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
  // World 7 on there is no sky to receive from (WORLDS.md's light rule), and it
  // is what the ground gives off, from below.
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
  // The Storm Flats' flat bands, and nothing else's. Landau levels are
  // dispersionless flat bands, so "Flats" is the physics rather than the
  // weather, and the ground says so: discrete steps of one hue, `period` rows
  // to a step and `steps` steps before the ramp repeats, with a soft dark
  // strip and a glowing channel at every boundary between two of them. The
  // channel is the subject, not trim -- edge channels live between filled
  // Landau levels. The strip is lighting and claims no elevation: it is what
  // gives flat bands material depth on an engine that cannot draw a hill.
  bands: BandRamp | null;
}

export interface BandRamp {
  color: number;
  // How far along its way to `color` the walkable ground goes on the last
  // step, where the impassable ground goes all of it. `color` is the
  // impassable ground's own value, so a route stepped the whole way would
  // stand on that step in the same colour as the ground beside it, and the
  // break between `ground` and `path` is what says where one can walk.
  pathReach: number;
  period: number;
  steps: number;
  channel: number;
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
  // Never composed into any horizon -- nothing precedes world 1, which
  // simply starts (WORLDS.md section 4). Authored anyway, so every world
  // states how it looks from outside itself in the same place.
  hillColor: 0x2f6b3c,
  hillAlpha: 0.55,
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
  bands: null,
};

// World 2, the Stone Lattice (symmetries, tight-binding, effective models):
// an open-air stone cloister in hard midday sun, and the only architecture in
// the game. Every contrast axis flips against the Mean Fields at once --
// organic against geometric, green against sandstone, soft irregular edges
// against hard straight ones -- which is what stops two consecutive daylight
// worlds from reading as one place.
//
// Cloudless, deliberately: the Mean Fields carry morning cloud and the Edge
// The Winding Borders carry racing cloud, so a hard empty midday sky is this world's own
// slot in that sequence.
const STONE_LATTICE: Biome = {
  name: 'stoneLattice',
  skyTop: 0x5aa6e0,
  skyBottom: 0xd6e6f0,
  // Sandstone: the colonnade seen from a world away. Seen from the Mean
  // Fields, whose mist is the palest in the game, so it runs warm against
  // that pale blue rather than dark under it.
  hillColor: 0xb99a72,
  hillAlpha: 0.75,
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
  bands: null,
};

// World 3, the Winding Borders (topological band theory): a network of lit
// ledges with a shallow drop either side, and the bulk domains as sunken
// fields of dead rubble flanking them. Bulk-boundary correspondence made
// literal -- the edge state is the only place you can stand, and the bulk is
// over the side.
//
// The drop is shallow and never true void. Nothingness belongs to the
// Entangled Web alone, a visible floor below calibrates the eye far better
// than uncalibrated black, and a gapped bulk is genuinely matter -- present,
// extended, inert, just unavailable. That the bulk is scree rather than a flat
// wash is what makes it read as unwalkable at a glance
// (scenes/overworld/terrain/materials/deadFloor.ts). The domain colors come
// from the generator (world/generators/world3.ts's DOMAIN_PALETTE) and label
// each phase; `ground` is the dim slate they are mixed over.
const WINDING_BORDERS: Biome = {
  name: 'windingBorders',
  skyTop: 0x4f9fd8,
  skyBottom: 0xcfe6f2,
  // Dead ochre: the sunken floors restated as low flat-topped plateaus with
  // an abrupt step wherever two domains meet.
  hillColor: 0x8a7a5a,
  hillAlpha: 0.6,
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
  bands: null,
};

// World 4, the Storm Flats (magnetic field, quantum Hall, Landau levels):
// flat bands underfoot in a single-hue indigo ramp under a stormy dusk. The
// ground here is a diagram, and two things stop it reading as a chart: the
// boundary shadow strips that give the bands material depth, and the strikes
// that land in the off-path ground and light it
// (scenes/overworld/terrain/materials/charged.ts). Drop either and the world
// regresses immediately.
//
// Indigo rather than storm-violet. Violet belongs to the Devouring Mirror by
// right, as the finale, and this world is the reason that has to be said out
// loud -- a storm is the one other thing in the game that wants it.
const STORM_FLATS: Biome = {
  name: 'stormFlats',
  skyTop: 0x151a3a,
  skyBottom: 0x3a4270,
  // Dead flat, because this world is flat by locked identity and so is the
  // Winding Borders before it. The two therefore cannot be told apart on shape at
  // all, and the whole distinction is carried by this world's storm.
  //
  // Held far lighter than this world's own dusk, which is what the horizon is
  // drowned into once the gate opens: a storm-lit strip under the arcs. A
  // base colour sampled from the world's own dark ground would be within a
  // couple of values of that fog and its forward horizon would not exist.
  hillColor: 0x8492d8,
  hillAlpha: 0.6,
  ground: 0x1b2044,
  path: 0x6272b8,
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
  bands: { color: 0x1a2044, pathReach: 0.55, period: 4, steps: 4, channel: 0xa8e4ff },
};

// World 5, the Vortex Glacier (superconductivity, Nambu, Majorana): an open
// sheet of ice at overcast twilight, the route parting around one or two
// vortex pits punched through it. The sheet itself is flat and unmarked, as
// every world's floor is (the `decoration` below is the motif it would carry
// with terrain/decoration.ts's GROUND_MOTIFS_ENABLED on); the field it has
// pushed out of itself shows only in the pits, where the trapped flux glows
// with the supercurrent circling it (terrain/materials/ice.ts). The world is
// the place that pushes something invisible away from itself, rather than
// "the ice one".
//
// Held desaturated and in a narrow value range: a wide ice-to-near-black
// spread makes each depth step of the haze a visible band across the floor,
// where a compressed one lets the same falloff read as continuous cold air.
const VORTEX_GLACIER: Biome = {
  name: 'vortexGlacier',
  skyTop: 0x3c4a56,
  skyBottom: 0x6e808c,
  // Pale ice-cyan, and pale deliberately: this is the one distant self read
  // against the Storm Flats' dark indigo dusk, and a cold-dark ridge there
  // sits so close to that world's own fog that its forward horizon
  // disappears. Pressure ridges are pale ice seen from a world away, so the
  // honest color is also the legible one.
  hillColor: 0x9fc8d8,
  hillAlpha: 0.7,
  ground: 0x54707e,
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
  bands: null,
};

// World 6, the Broken Coast (classical magnetism, magnons): night under a
// green aurora, walked along a shingle beach with the topic's two halves
// standing either side of it. Seaward, open water carrying spin waves as
// swells, their crests and troughs coloured by the two signs of the
// transverse spin; landward, an antiferromagnet as checkered rock, two greys
// on two sublattices, broken along its domain walls
// (scenes/overworld/terrain/materials/coast.ts).
//
// The hinge of the light arc: the sky still exists, but it is already lying
// about where light comes from. Everything visible here is emitted by the
// world rather than received from above, one world before the sky is taken
// away for good.
//
// The false calm, and anatomically so -- the mood relaxes after ice and
// storm while the lethality does not: the sea beside the beach is open water
// at night, and the rock is broken along every wall.
const BROKEN_COAST: Biome = {
  name: 'brokenCoast',
  skyTop: 0x050a14,
  skyBottom: 0x0d1622,
  // Checkered blocks on the left, flat sea on the right: the coast seen from
  // a world away, a crenellated rock whose tops alternate like the top row of
  // its own checkerboard, dropping to a dead-flat water line. The regular
  // alternation and the flat half are what separate this from the Vortex
  // Glacier before it, which is jagged, cold-dark and under failing light in
  // exactly the same way but whose pressure ridges are random and vertical.
  //
  // Aurora green rather than rock grey: the aurora on the rock's tops is the
  // only thing a world away can see of it, and a dark base against this
  // world's own near-black air is a horizon that is not there.
  hillColor: 0x6a8f7c,
  hillAlpha: 0.55,
  // Cool dark rock, which is what both the checkerboard and the far sea
  // dissolve back into once the accent pass has faded: the checks straddle
  // it, and the sea's tint blends into it.
  ground: 0x262c33,
  path: 0x5d625b,
  fogTarget: 0x18241f,
  light: 0xa4e2c2,
  rim: { color: 0x62e8a2, from: 'above' },
  clouds: false,
  cloudDrift: 0,
  decoration: 'ripples',
  decorationChance: 0.55,
  wallTheme: 'coast',
  bands: null,
};

// World 7, the Entangled Web (entanglement, tensor networks): no sky, no
// ground, only the network -- taut white-gold filaments strung as the ladder
// of lanes and rungs the generator builds, hanging in true void.
//
// In a tensor network the geometry *is* the entanglement: outside the network
// there is no space. Rendering the surround as actual nothing is the honest
// picture rather than a mood choice, and this world holds the monopoly on it,
// which is why nowhere else in the game spends it.
//
// The game's one warm glow before the Defect Scars burn. Kept still and
// structural: "shifting and alive" belongs entirely to the Devouring Mirror.
const ENTANGLED_WEB: Biome = {
  name: 'entangledWeb',
  skyTop: 0x000000,
  skyBottom: 0x000000,
  hillColor: 0x3a2f18,
  // Swallowed: this world's impassable is nothing, so it has no surround to
  // restate at horizon scale. Its distant self is an absence with structure
  // instead -- the sky ending, with filament glints hanging in blackness
  // (art/horizons.ts). The Broken Coast looking forward into a horizon that
  // empties out is exactly the tell its false calm needs, and the composition
  // system supplies it for free.
  hillAlpha: 0,
  ground: 0x000000,
  path: 0xefdaa4,
  fogTarget: 0x050505,
  light: 0xf2d48a,
  rim: { color: 0xf4dea6, from: 'below' },
  clouds: false,
  cloudDrift: 0,
  decoration: 'networkNodes',
  decorationChance: 1,
  // Bare, and bare means black here: the void needs no accent drawn over it,
  // because there is nothing there to draw.
  wallTheme: 'rock',
  bands: null,
};

// World 8, the Screened Swamp (quantum magnetism, spinons, Kondo): an open
// bog. Near-black water in pools, reed clumps standing out of it, and peat
// banks threading between the pools as the only footing. The silhouette is
// horizontal -- flat water, flat mist, upright reeds -- which is what keeps
// it apart from the Entangled Web's overhead lattice and the Defect Scars'
// broken ground.
//
// The threat is the water, not the reeds. Reeds are the Mean Fields' "you
// just would not walk there", and reusing that at world eight of ten would
// walk the escalation spine backwards; the water is what takes you, which is
// Kondo screening and spinon confinement made into a hazard.
//
// The mist lies on the water rather than through the air, so the sky is open
// above it. The light is still the world's own -- mist-glow and the moments
// burning in the pools (terrain/materials/bog.ts) -- so nothing is received
// from above.
//
// Muted in hue, but the ground/path value break is held wide anyway: this is
// the haziest world in the game and the walkable route has to stay readable
// through that on its own colour break.
const SCREENED_SWAMP: Biome = {
  name: 'screenedSwamp',
  // Dark above, pale at the horizon: the mist is a layer sitting on the bog,
  // and open sky is what the world has over it.
  skyTop: 0x1c231e,
  skyBottom: 0x616d60,
  // Swallow zero: this world's distant self is a dead flat band of mist
  // glowing off standing water with reed clumps in it, and neither half can be
  // said as a drowned silhouette, so both are drawn as a sky extra instead
  // (art/horizons.ts's swampSky). The base colour still stands, since the
  // battle arena borrows it as its own ridge tone whatever the swallow is --
  // dark reed-green, so those ridges keep off the values gameplay owns.
  hillColor: 0x33403a,
  hillAlpha: 0,
  ground: 0x121815,
  path: 0x625f50,
  fogTarget: 0x616d60,
  light: 0xa8c49a,
  rim: { color: 0xb2ccac, from: 'below' },
  clouds: false,
  cloudDrift: 0,
  decoration: 'mistMotes',
  decorationChance: 0.5,
  wallTheme: 'bog',
  bands: null,
};

// World 9, the Defect Scars (excitations and defects): damage past and damage
// present in the same frame. The walkable scorched clay reads as old scars,
// closed and healed over, while the impassable molten crust is wounds still
// open and glowing -- and a lattice defect is exactly that, frozen-in damage
// that never heals. Its ground decoration is literally cracks.
//
// Self-luminous, per the light rule: after world seven the sun does not come
// back, and everything lit here is lit by the crust.
const DEFECT_SCARS: Biome = {
  name: 'defectScars',
  skyTop: 0x1a0808,
  skyBottom: 0x3a1414,
  // A cracked ridge with glow veins in its notches (art/horizons.ts), lit by
  // its own crust and held well clear of this world's dark red air, which is
  // what the horizon is drowned into once the gate opens. Seen from the
  // Screened Swamp, where the sun is long gone, so the only thing that can
  // announce the world beyond is light that world emits itself.
  hillColor: 0x8a4c33,
  // Bounded by how far this base colour sits from the mist it is drowned into
  // (WORLDS.md section 4): the Screened Swamp's air is a cool near-black
  // grey-green, and a warm crust profile held at a high swallow stands against
  // it as a lit slab rather than as land a world away. The molten identity is
  // carried by the glow veins in `scarSky`, which are self-luminous and
  // unaffected by this, so the ridge itself can afford to stay close to the
  // mist.
  hillAlpha: 0.22,
  ground: 0x2a0e0a,
  path: 0x9c6a52,
  fogTarget: 0x2e1010,
  light: 0xffa474,
  rim: { color: 0xff8a52, from: 'below' },
  clouds: false,
  cloudDrift: 0,
  decoration: 'cracks',
  decorationChance: 0.4,
  wallTheme: 'lava',
  bands: null,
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
  // Swallowed: this world is seen from the Defect Scars and has no silhouette
  // to show there. Its own road ends at a cliff with the Qumatuomi map lying
  // below it -- every world at once, seen from above, which is the view a
  // trained model has of its training data -- and a violet ridge would
  // announce a shape the Mirror never had.
  hillAlpha: 0,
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
  bands: null,
};

export const BIOMES: Partial<Record<number, Biome>> = {
  1: MEAN_FIELDS,
  2: STONE_LATTICE,
  3: WINDING_BORDERS,
  4: STORM_FLATS,
  5: VORTEX_GLACIER,
  6: BROKEN_COAST,
  7: ENTANGLED_WEB,
  8: SCREENED_SWAMP,
  9: DEFECT_SCARS,
  10: DEVOURING_MIRROR,
};

export function getBiome(world: number): Biome {
  return BIOMES[world] ?? MEAN_FIELDS;
}
