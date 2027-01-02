import Phaser from 'phaser';
import type { Biome } from '../../../art/biomes';
import type { ProjectedPoint } from '../../../art/perspective';
import type { ContourPoint, TileContour } from '../../../art/contours';
import type { FeatureCore, GridPoint } from '../../../world/mapgen';
import type { AtmosphereView, GroundAir } from '../sky';
import type { CoastLine } from './coast';

// What a tile's terrain actually is, once the grid has been read: 'path' is
// walkable trail, 'solid' plain bare impassable ground, and every other kind
// an off-path material laid and stood on that ground (see materials/), one per
// world's impassable surround.
export type TerrainKind = 'path' | 'solid' | 'forest' | 'palms' | 'deadFloor' | 'charged' | 'ice' | 'coast' | 'canyon' | 'lakes' | 'lava' | 'consuming';

// The kinds an impassable tile can take -- one per off-path material, each
// with its own module under materials/.
export type OffPathKind = Exclude<TerrainKind, 'path'>;

// One tile's terrain, resolved from the grid (walkable, regionColor,
// biomeOverride, flowerMap, midTile) into everything the paint pass needs
// that doesn't depend on where the camera currently is -- see plan.ts.
export interface TerrainTile {
  kind: TerrainKind;
  biome: Biome;
  regionTint: number | null;
  // The tint of the impassable ground that continues this tile past the grid
  // (plan.ts's fillMarginTints): its own, except where a seam runs out there.
  marginTint: number | null;
  // How much of the region's tint this tile's row carries, 0 to 1 (plan.ts's
  // rampTints), and on the rows where that changes the tile's ground cut into
  // the steps it changes in, farthest first.
  tintShare: number;
  tintSteps: TintStep[] | null;
  decorate: boolean;
  // An impassable tile the generator built its shape around, which the
  // world's off-path material draws its named feature on -- the Vortex
  // Glacier's pits (materials/ice.ts), the Screened Lakes' local moments
  // (materials/bog.ts). Handed down from the generator rather than recognised
  // from the shape: a blocked tile ringed by walkable ground is also what an
  // ordinary corridor pinch looks like, so inference puts features where the
  // world has none.
  featureCore: boolean;
  // Ground of the road with an object standing on it that blocks the way: a palm of
  // the Periodic Desert. Its `kind` is 'path', since that is what is drawn under it.
  planted: boolean;
  // Whether nothing stands here, since it would hide a fighter (battle/arenaLand.ts).
  bare?: boolean;
  // Set on every tile of a feature's disc, the core included: where the tile
  // stands relative to the core and how far the feature reaches. The Vortex
  // Glacier's pit tiles carry this so that no floe drifts over the vortex drawn
  // whole across them (materials/ice.ts's drawVortices).
  feature: TileFeature | null;
}

// One step of a tint that comes on along the road: the part of the tile's own
// outline from the step's far side to the tile's near edge, so that each step
// covers the end of the one before it, and the share of the tint it carries.
export interface TintStep {
  outline: ContourPoint[];
  share: number;
}

// A tile's place inside one of the generator's features, in tiles from the
// core, with the radius the feature still holds (TerrainPlan.features).
export interface TileFeature {
  dx: number;
  dy: number;
  radius: number;
}

// The whole grid, read once: its per-tile terrain, the northernmost row the
// corridor reaches, and the smoothed walkable/impassable boundary geometry.
// A tile away from any boundary has no contour entry (null) and is drawn as a
// plain quad. `tiles` and `contours` run a few rows on past the grid's near
// edge, repeating its last row (plan.ts's continuedSouth).
export interface TerrainPlan {
  tiles: TerrainTile[][];
  farEdgeRow: number;
  // The row of the pass: the far edge, but for World 10, whose own land goes on behind it.
  passRow: number;
  closed: boolean;
  // The guardian's tile, on the top of its hill (relief.ts).
  mid: GridPoint;
  contours: (TileContour | null)[][];
  // The row from which the next world's sea comes in on the right, null where
  // there is none or the sea is this world's own, and where this world's own
  // ends, with the tiles that the rows past it have (border.ts).
  seaFrom: number | null;
  seaEnd: { row: number; tiles: TerrainTile[] } | null;
  // The generator's features as the finished grid still holds them: every
  // core the grid left blocked, with the largest radius around it the grid
  // still has blocked whole. What a material that draws its feature whole
  // rather than tile by tile walks each frame (materials/ice.ts's
  // drawVortices).
  features: FeatureCore[];
  // The lit borders between bulk phases that touch, null in a world without
  // them (borders.ts).
  borders: PhaseBorders | null;
  // Where the land ends in the sea, null where it does not (coast.ts).
  coast: CoastLine | null;
  // The lines on the ground of a row, by the row, where the land has any (GroundMark).
  marks: Map<number, GroundMark[]>;
}

// A straight line on the ground from one point of it to another, half as wide as `half`
// says, in tiles: the joints of a floor, or the frost on it. It lies on the road, or on
// the land beside it, where it goes as far as that is seen in detail.
export interface GroundMark {
  a: ContourPoint;
  b: ContourPoint;
  half: number;
  color: number;
  alpha: number;
  onRoad: boolean;
}

// One straight piece of such a border, along a tile edge. `across` is an edge
// that runs across the view, between a row and the row beyond it, where the
// others run away from the camera.
export interface PhaseBorder {
  a: ContourPoint;
  b: ContourPoint;
  across: boolean;
}

export interface PhaseBorders {
  // Per row of `tiles`: the edges inside the row and those on its far side.
  rows: PhaseBorder[][];
  // The borders that a row repeated past the far edge carries, as if it were
  // row 0, where the road runs on through it and where it does not.
  besideRoad: PhaseBorder[];
  pastRoad: PhaseBorder[];
}

// Everything the per-frame paint pass reads, assembled once per frame by the
// scene (OverworldScene.terrainView) so the drawing code itself never reaches
// back into scene state. `biome` is the scene's own biome, which is what tile
// decoration and the whole-screen haze read -- distinct from a tile's own
// `biome`, which World 9's defect patches override per tile.
export interface TerrainView extends AtmosphereView {
  gfx: Phaser.GameObjects.Graphics;
  // The layer of what stands on the ground, over the far land.
  standing: Phaser.GameObjects.Graphics;
  // The layer over the player's crystal, and where the crystal is on screen
  // (null while it is not shown). A standing object nearer the camera than
  // the crystal is drawn into this layer while it crosses the crystal, see-
  // through, so it passes in front of the crystal as it does in the world
  // without hiding it (standing.ts's standingLayer). Cleared with the ground.
  front: Phaser.GameObjects.Graphics;
  // The air over the ground, between `gfx` and `standing`, for the renderer that
  // cannot give it to the ground itself (sky.ts's addGroundAir).
  groundAir: GroundAir | null;
  // The layer of the mist on the skyline where it lies over the landmarks (farLand.ts's
  // Horizon), and null where it is drawn behind them.
  mist: Phaser.GameObjects.Graphics | null;
  avatar: AvatarBox | null;
  // Whether this is the still picture under a battle (battle/arenaLand.ts).
  arena?: boolean;
  // Whether this is a land of the Ultraquantum edition, where nothing is cracked (WORLDS.md
  // section 8).
  whole?: boolean;
  plan: TerrainPlan;
  camX: number;
  camY: number;
  midTile: GridPoint;
  // The player's current crystal color. The Screened Lakes' water shows a
  // wavering reflection of it (materials/bog.ts) -- the first hint that the
  // world contains things like the player, immediately before the last world
  // turns out to be one.
  playerColor: number;
}

// The player's crystal on screen: the column it stands in, how far it reaches
// to either side, its top, and the ground line under it.
export interface AvatarBox {
  x: number;
  halfWidth: number;
  top: number;
  ground: number;
}

// One impassable tile, ready for its material's accent: the tile's projected
// outline (for a full-tile wash), its centre and depth scale on screen, its
// own grid coordinates, and the scene clock. Built only for a tile whose
// material actually draws an accent, so a bare-ground tile costs nothing
// beyond its fill.
//
// `gx`/`gy` are what make a feature stand still in the world rather than on
// the screen. Anything anchored to the map -- the Restless Coast's checkerboard
// keeping each square on its own sublattice up to the domain wall, the
// Vortex Glacier's vortex turning about its fixed core -- must derive its
// geometry from these; a feature phased off `cx`/`cy` swims across the ground
// as the camera moves, which is right for a drifting shimmer and wrong for
// anything the world is supposed to *contain*.
export interface AccentTile {
  fill: ProjectedPoint[];
  // Whether this tile is a feature's core, and where it stands inside a
  // feature's disc if it does, both from its TerrainTile (see above).
  featureCore: boolean;
  feature: TileFeature | null;
  cx: number;
  cy: number;
  s: number;
  gx: number;
  gy: number;
  // Where the tile's centre lies on the ground plane as the camera sees it,
  // in tiles: `lane` to the right of the camera and `ahead` in front of the
  // player's own tile, the two arguments of projectTile. `cx`/`cy`/`s` are
  // that centre on screen and the scale there, which is all a mark drawn
  // about the centre needs. Whatever is thrown off the centre reads these two
  // instead, adds its throw in tiles and projects the one ground point it
  // stands on (standing.ts's standingPoint): an offset from `cx`/`cy` in
  // screen pixels is a different distance on the ground at every depth, so
  // whatever is placed that way drifts over the ground as the player walks.
  lane: number;
  ahead: number;
  // Whether what stands here stands on the road, a step above the land beside it
  // (TerrainTile.planted).
  onRoad?: boolean;
  // Whether this is land that stands out of the liquid of its world (relief.ts).
  dry?: boolean;
  // Whether the land has no cracks (TerrainView.whole).
  whole?: boolean;
  // The tile's traced outline in grid coordinates where it lies on the
  // walkable boundary (art/contours.ts), null for a plain quad. `fill` is the
  // same outline on screen.
  outline: ContourPoint[] | null;
  // How far out this tile is, 0 at the camera and 1 where the depth fog
  // saturates, and the colour of the air it is heading toward (paint.ts's
  // accentTile takes both from the ground's own fog). An accent that ignores
  // these keeps its full contrast to the last row it is drawn on and stands
  // its world's palette straight up against the mist.
  depth: number;
  haze: number;
  // The detail pass's own falloff, 1 near the camera and reaching 0 at the
  // depth accents stop being drawn at. Fading on this is what keeps a
  // material from ending on a visible line across the middle distance --
  // most obvious with the Mean Fields' trees, where the cutoff would read as
  // the wood simply being mown flat at a fixed range.
  detail: number;
  // The player's own crystal color, for the recognition seed (see
  // TerrainView.playerColor).
  playerColor: number;
  now: number;
  // Drawn in still air, for a recording that the graphics card moves
  // (landRows.ts).
  still?: boolean;
  // Where in the wind the tile is, which goes by its real place on the grid.
  windPhase: number;
  // This tile's mapgen domain tint, or null where it carries none. The fill
  // pass has already blended it into the tile's colour; an accent needs it
  // unblended where the tint carries *information* rather than mood -- the
  // Winding Borders label each bulk phase with one, and materials/deadFloor.ts
  // reads which phase it is standing on (and so how many slabs to stand up)
  // back out of it.
  regionTint: number | null;
}

export type AccentDraw = (g: Phaser.GameObjects.Graphics, tile: AccentTile) => void;
