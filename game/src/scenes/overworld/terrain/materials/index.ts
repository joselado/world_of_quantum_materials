import type { Block } from '../landRows';
import type { AccentDraw, OffPathKind, TerrainView } from '../types';
import { drawRockAccent } from './rock';
import { drawForestAccent } from './forest';
import { castPalmShadow, drawPalm } from '../../../../art/palms';
import { isPalmSite } from './palms';
import { castTreeShadow } from '../../../../art/trees';
import { castRubble, drawRubble } from './deadFloor';
import { RIPPLE_SCALE, coastRock, drawCoastAccent, drawCoastBoulder, hasCoastMark } from './coast';
import { WATER_LIGHTS_SCALE, drawBogAccent, drawGlint, hasWaterLight } from './bog';
import { drawIslet, drawLakesStanding } from './lakes';
import { castCrag, drawCrag } from './crag';
import { drawHeath } from './heath';
import type { CragStyle } from './crag';

// One off-path material per module, reached through this table. Every
// impassable tile is flat ground in its biome's own off-path color; what its
// material decides is what lies and stands on that fill, so each world's
// impassable terrain reads as its own substance. A material that is bare
// ground has no part and pays nothing per tile beyond its fill. What is one
// thing for the whole world rather than a tile's -- the liquids, the sea, the
// canyon -- is drawn by a pass of its own (pools.ts, sea.ts, canyon.ts).
//
// A material may have any of three parts. `flat` is what lies on the tile's
// ground: a crack, a ripple, a light on the water. It is drawn from the tile's
// outline as the ground fill draws it and about the tile's centre, which is a
// point of the ground (`cx`/`cy`). `standing` is what rises off the ground: a
// tree, a palm, a boulder, a clump of reeds. It stands on a ground point of
// its own, found from the tile's `lane`/`ahead` with no clamp at the camera's
// plane (../standing.ts). `cast` is the shadow it throws on the ground.
//
// The paint pass (../paint.ts) holds the standing parts until all of the
// ground is down (drawStanding), so the ground of the tiles beside an object
// is painted before the object that reaches over it. And it still draws them on
// a row whose ground has passed under the camera (PAST_CAMERA_ROWS there), where the
// foot is below the frame and the top is not. Something that stands but is
// drawn in the flat part lies under the edge of the road and is removed with
// its tile's ground, while still in view, so a new standing object belongs in
// `standing`. A tall one also asks ../standing.ts which layer it goes in, since
// it can stand in front of the player's crystal.
//
// Adding a material means adding a module here and a `wallTheme` in
// art/biomes.ts, with the matching TerrainKind in ../types.ts, a bank in
// ../bank.ts and a height in ../relief.ts. Nothing in the paint pass itself has
// to change.
export interface TerrainMaterial {
  flat: AccentDraw | null;
  standing: AccentDraw | null;
  // The shadow the standing part casts on the ground.
  cast?: AccentDraw;
  // The standing part is a picture that stands upright on the ground points
  // it asks for (../standing.ts's standingPoint), the same wherever across the
  // frame it is, so that far off it can be recorded once (../landRows.ts). A
  // material that projects its corners one by one is not, and one whose shadow
  // is asked for in the same way says so with `uprightCast`. With 'lies' the shadow
  // asks for one point too, and every corner of it is a point of the ground.
  upright?: boolean;
  uprightCast?: true | 'lies';
  // Which tiles have a standing part at all, where that is a rule of the grid.
  standsOn?: (view: TerrainView, gx: number, gy: number, core: boolean) => boolean;
  // What is cast is a thing of its own colour and not a shadow, like an islet
  // and its mirror image, so it goes into the air instead of fading.
  castInAir?: boolean;
  // The standing part as a block with its corners on the ground, for a material
  // whose object lies over its whole tile and never moves. It is then a part of
  // the land at every distance.
  solid?: (gx: number, gy: number, outline: { x: number; y: number }[] | null, tint: number | null) => Block | null;
  // The depth scale under which the flat part draws nothing.
  flatFrom?: number;
  // Which tiles have a flat part at all, where only a few do.
  flatOn?: (gx: number, gy: number, core: boolean, tint: number | null) => boolean;
  // What of the flat part never moves, for the land that is built once.
  flatKept?: AccentDraw;
}

// Its light side is a little under white, which the paint of an ultraquantum world takes for
// air on what is near the player (ultraquantum/landPaint.ts's HELD_FROM).
const PRESSURE_ICE: CragStyle = { rate: 0.2, low: 0.3, high: 1.25, slim: 0.24, lit: 0xd9ebf3, dark: 0x6f9aae, edge: 0xffffff, foot: 0x1e3542, footAlpha: 0.16 };
const BASALT: CragStyle = { rate: 0.17, low: 0.35, high: 1.35, slim: 0.26, lit: 0x7a3220, dark: 0x1d0a0a, edge: 0xff8a3a, foot: 0xff6a20, footAlpha: 0.3 };
const SLATE: CragStyle = { rate: 0.1, low: 0.14, high: 0.42, slim: 0.6, lit: 0x5a68a8, dark: 0x10142e, edge: 0x9fb4ff, foot: 0x05081c, footAlpha: 0.22 };

export const TERRAIN_MATERIALS: Record<OffPathKind, TerrainMaterial> = {
  solid: { flat: drawRockAccent, standing: null },
  forest: { flat: null, standing: drawForestAccent, cast: castTreeShadow, upright: true, uprightCast: true },
  palms: { flat: null, standing: drawPalm, cast: castPalmShadow, upright: true, uprightCast: 'lies', standsOn: isPalmSite },
  deadFloor: { flat: null, standing: drawRubble, cast: castRubble, upright: true, uprightCast: true },
  charged: { flat: null, standing: (g, t) => {
      drawCrag(g, t, SLATE);
      drawHeath(g, t);
    }, cast: (g, t) => castCrag(g, t, SLATE), upright: true, uprightCast: true },
  lava: { flat: null, standing: (g, t) => drawCrag(g, t, BASALT), cast: (g, t) => castCrag(g, t, BASALT), upright: true, uprightCast: true },
  ice: { flat: null, standing: (g, t) => drawCrag(g, t, PRESSURE_ICE), cast: (g, t) => castCrag(g, t, PRESSURE_ICE), upright: true, uprightCast: true },
  coast: { flat: drawCoastAccent, flatFrom: RIPPLE_SCALE, flatOn: hasCoastMark, standing: drawCoastBoulder, solid: coastRock },
  // Drawn whole, before the ground (canyon.ts's drawCanyonRock).
  canyon: { flat: null, standing: null },
  lakes: { flat: drawBogAccent, flatFrom: WATER_LIGHTS_SCALE, flatOn: hasWaterLight, standing: drawLakesStanding, cast: drawIslet, flatKept: drawGlint, castInAir: true, upright: true, uprightCast: true },
  // One network over the whole ground (consuming.ts).
  consuming: { flat: null, standing: null },
};
