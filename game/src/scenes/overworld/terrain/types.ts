import Phaser from 'phaser';
import type { Biome } from '../../../art/biomes';
import type { ProjectedPoint } from '../../../art/perspective';
import type { ContourPoint, TileContour } from '../../../art/contours';
import type { FeatureCore, GridPoint } from '../../../world/mapgen';
import type { AtmosphereView } from '../sky';

// What a tile's terrain actually is, once the grid has been read: 'path' is
// walkable trail, 'solid' plain bare impassable ground, and every other kind
// an off-path material laid and stood on that ground (see materials/), one per
// world's impassable surround.
export type TerrainKind = 'path' | 'solid' | 'forest' | 'columns' | 'deadFloor' | 'charged' | 'ice' | 'coast' | 'canyon' | 'lakes' | 'lava' | 'consuming';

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

// Where a fight started, read off the same plan the corridor is drawn from
// (plan.ts's sampleBattleLocale) and handed to BattleScene, which colors the
// arena from it. Enough to place the battle on the map without carrying any
// of the projection geometry the overworld's own accents need: the arena
// synthesises its own tiles.
export interface BattleLocale {
  // The encounter tile's own grid coordinates -- what seeds the arena, so each
  // spot in a world has its own (BattleScene.drawRealisticBackdrop).
  x: number;
  y: number;
  // That tile's own biome, which is the scene's biome everywhere except a
  // World 9 defect patch, where it is the borrowed world's instead.
  biome: Biome;
  // The off-path material that dominates the neighbourhood around the tile,
  // falling back to the tile biome's own where the tile stands too far from
  // anything impassable to see one.
  surround: OffPathKind;
  // The dominant mapgen domain tint around the tile (the colored
  // regions of worlds 1 and 3, and world 6's sea), null where the surround carries none.
  regionTint: number | null;
  // How much of that tint the ground there carries (TerrainTile.tintShare),
  // on average over the tiles that carry it.
  tintShare: number;
  // How far the tile stands short of the pass, in rows, and where it stands
  // along the corridor (0 at the entrance row, 1 at the pass row). What the
  // Devouring Mirror's arena reads to show the same approach the overworld
  // showed from that spot -- the density of its network and whether the
  // event horizon is in view yet (materials/consuming.ts).
  rowsToPass: number;
  convergence: number;
}

// The whole grid, read once: its per-tile terrain, the northernmost row the
// corridor reaches, and the smoothed walkable/impassable boundary geometry.
// A tile away from any boundary has no contour entry (null) and is drawn as a
// plain quad. `tiles` and `contours` run a few rows on past the grid's near
// edge, repeating its last row (plan.ts's continuedSouth).
export interface TerrainPlan {
  tiles: TerrainTile[][];
  farEdgeRow: number;
  contours: (TileContour | null)[][];
  // The generator's features as the finished grid still holds them: every
  // core the grid left blocked, with the largest radius around it the grid
  // still has blocked whole. What a material that draws its feature whole
  // rather than tile by tile walks each frame (materials/ice.ts's
  // drawVortices).
  features: FeatureCore[];
  // The lit borders between bulk phases that touch, null in a world without
  // them (borders.ts).
  borders: PhaseBorders | null;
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
  avatar: AvatarBox | null;
  plan: TerrainPlan;
  camX: number;
  camY: number;
  midTile: GridPoint;
  // This world's guardian color, for the chokepoint glow (drawMidHighlight).
  chokepointColor: number;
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
// the screen. Anything anchored to the map -- the Broken Coast's checkerboard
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
  // The scale of what stands on the tile, where it is not the tile's own `s`:
  // the battle arena sizes some flat marks in raw pixels.
  standS?: number;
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
  // Null in the battle arena's stand, whose tiles are placed on screen and
  // seen from one spot (BattleScene.arenaAccentTile).
  lane: number | null;
  ahead: number | null;
  // The tile's traced outline in grid coordinates where it lies on the
  // walkable boundary (art/contours.ts), null for a plain quad. `fill` is the
  // same outline as the ground fill draws it, held on the frame's bottom edge
  // wherever it passes behind the camera's plane; a material that builds a
  // standing object on the outline itself (the Broken Coast's boulders)
  // projects this one with no clamp instead.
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
  // This tile's mapgen domain tint, or null where it carries none. The fill
  // pass has already blended it into the tile's colour; an accent needs it
  // unblended where the tint carries *information* rather than mood -- the
  // Winding Borders label each bulk phase with one, and materials/deadFloor.ts
  // reads which phase it is standing on (and so how many slabs to stand up)
  // back out of it.
  regionTint: number | null;
}

export type AccentDraw = (g: Phaser.GameObjects.Graphics, tile: AccentTile) => void;
