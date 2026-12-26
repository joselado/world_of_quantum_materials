import type { AccentDraw, OffPathKind } from '../types';
import { drawRockAccent } from './rock';
import { drawForestAccent } from './forest';
import { castColumnShadow, drawColumnsAccent } from './columns';
import { castTreeShadow } from '../../../../art/trees';
import { drawDeadFloorAccent } from './deadFloor';
import { drawChargedAccent } from './charged';
import { drawLavaAccent, drawLavaDrum } from './lava';
import { drawIceAccent } from './ice';
import { drawCoastAccent, drawCoastBoulder } from './coast';
import { drawLakesAccent, drawLakesStanding } from './lakes';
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
// tree, a column, a boulder, a clump of reeds. It stands on a ground point of
// its own, found from the tile's `lane`/`ahead` with no clamp at the camera's
// plane (../standing.ts). `cast` is the shadow it throws on the ground.
//
// The paint pass (../paint.ts) holds the standing parts until all of the
// ground is down (drawStanding), so the ground of the tiles beside an object
// is painted before the object that reaches over it. And it still draws them on
// a row whose ground has passed under the camera (drawRowPastCamera), where the
// foot is below the frame and the top is not. Something that stands but is
// drawn in the flat part lies under the edge of the road and is removed with
// its tile's ground, while still in view, so a new standing object belongs in
// `standing`. A tall one also asks ../standing.ts which layer it goes in, since
// it can stand in front of the player's crystal.
//
// Adding a material means adding a module here and a `wallTheme` in
// art/biomes.ts, with the matching TerrainKind in ../types.ts, a bank in
// ../bank.ts and a far land in art/skyPainting.ts -- nothing in the paint pass
// itself has to change.
export interface TerrainMaterial {
  flat: AccentDraw | null;
  standing: AccentDraw | null;
  // The shadow the standing part casts on the ground.
  cast?: AccentDraw;
}

const PRESSURE_ICE: CragStyle = { rate: 0.2, low: 0.3, high: 1.25, slim: 0.24, lit: 0xeaf8fd, dark: 0x6f9aae, edge: 0xffffff, foot: 0x1e3542, footAlpha: 0.16 };
const BASALT: CragStyle = { rate: 0.17, low: 0.35, high: 1.35, slim: 0.26, lit: 0x7a3220, dark: 0x1d0a0a, edge: 0xff8a3a, foot: 0xff6a20, footAlpha: 0.3 };
const SLATE: CragStyle = { rate: 0.1, low: 0.14, high: 0.42, slim: 0.6, lit: 0x5a68a8, dark: 0x10142e, edge: 0x9fb4ff, foot: 0x05081c, footAlpha: 0.22 };

export const TERRAIN_MATERIALS: Record<OffPathKind, TerrainMaterial> = {
  solid: { flat: drawRockAccent, standing: null },
  forest: { flat: null, standing: drawForestAccent, cast: castTreeShadow },
  columns: { flat: null, standing: drawColumnsAccent, cast: castColumnShadow },
  deadFloor: { flat: null, standing: drawDeadFloorAccent },
  charged: { flat: drawChargedAccent, standing: (g, t) => {
      drawCrag(g, t, SLATE);
      drawHeath(g, t);
    }, cast: (g, t) => castCrag(g, t, SLATE) },
  lava: {
    flat: drawLavaAccent,
    standing: (g, t) => {
      drawLavaDrum(g, t);
      drawCrag(g, t, BASALT);
    },
    cast: (g, t) => castCrag(g, t, BASALT),
  },
  ice: { flat: drawIceAccent, standing: (g, t) => drawCrag(g, t, PRESSURE_ICE), cast: (g, t) => castCrag(g, t, PRESSURE_ICE) },
  coast: { flat: drawCoastAccent, standing: drawCoastBoulder },
  // Drawn whole, before the ground (canyon.ts's drawCanyon).
  canyon: { flat: null, standing: null },
  lakes: { flat: drawLakesAccent, standing: drawLakesStanding },
  // One network over the whole ground (consuming.ts).
  consuming: { flat: null, standing: null },
};

// The whole accent of each material as one draw, its flat part and then its
// standing part: what the battle arena's stand draws (BattleScene's
// drawSurroundStand), tile by tile, with no row to hold anything back for.
function whole({ flat, standing }: TerrainMaterial): AccentDraw | null {
  if (!flat || !standing) return flat ?? standing;
  return (g, tile) => {
    flat(g, tile);
    standing(g, tile);
  };
}

export const TERRAIN_ACCENTS = Object.fromEntries(
  Object.entries(TERRAIN_MATERIALS).map(([kind, material]) => [kind, whole(material)])
) as Record<OffPathKind, AccentDraw | null>;
