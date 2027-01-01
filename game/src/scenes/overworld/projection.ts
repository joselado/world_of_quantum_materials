import { project, FOCAL, LANE_PX, CANVAS_W, CANVAS_H, HORIZON_Y, ProjectedPoint } from '../../art/perspective';
import { BASE_GRID_H, BASE_GRID_W } from '../../data/settings';

// Grid is deliberately fine-grained (many small tiles) rather than few large
// ones, so each arrow-key step moves the camera a small distance. TILE_SCALE
// shrinks every tile's footprint in world space; DRAW_DISTANCE_TILES and
// LANE_CLIP are widened by the inverse factor so that the
// picture still holds enough of the land.
//
// How many tiles there are is a property of the map currently standing, not a
// constant: the Lab's Settings station's world-size knob (data/settings.ts's
// WORLD_SIZE_PRESETS) builds a bigger or smaller grid out of the same tiles.
// So the dimensions are read through gridW()/gridH() rather than imported as
// numbers, and OverworldScene sets them from the grid it is about to draw --
// before generating a fresh map, and again from a restored one's own
// dimensions, which is what keeps a map that outlived a settings change
// drawn at the size it was actually built at. Everything else here is
// genuinely fixed: a tile is the same size on screen at every world size, so
// a bigger world is a longer walk rather than a wider view.
let activeGridW = BASE_GRID_W;
let activeGridH = BASE_GRID_H;

export function gridW(): number {
  return activeGridW;
}

export function gridH(): number {
  return activeGridH;
}

export function setActiveGridDims(w: number, h: number) {
  activeGridW = w;
  activeGridH = h;
}

export const TILE_SCALE = 0.6;
// How far off-center an actor can stand and still be worth drawing, in
// tile-widths. The ground plane does not use this -- how wide the ground has
// to be painted to fill the frame depends on how far away it is (laneClipAt).
export const LANE_CLIP = 8.5;
// How far ahead the ground is drawn tile by tile, with everything that stands on
// it: the road with its bends, the water and the trees that the player will reach,
// down to rows about a pixel tall.
export const DRAW_DISTANCE_TILES = 28;
// The same where the graphics card keeps the land and the country goes on behind it. The
// farthest rows are the widest and hold the most vertices, and behind them there is land.
export const KEPT_TILES = 24;
// How far the country itself goes on past that, as one surface of the same heights
// (terrain/farGround.ts). At this distance the air over it is all one sees of it
// (terrain/color.ts's groundFog).
export const COUNTRY_TILES = 76;
// How far off a landmark is seen. The ones past the country rise out of the air.
export const FARTHEST_TILES = 150;
// The place of something in that country in the order from the farthest to the nearest,
// which is its row: this many places to the tile. The land is drawn by it
// (terrain/landMesh.ts), and the pictures that stand on it are held against it in the
// depth buffer (art/airPipeline.ts), where farDepthAt is the same place.
const FAR_PLACES = 2;
const FAR_FROM = FARTHEST_TILES + 6;
export const farOrderOf = (y: number) => Math.round(y * FAR_PLACES);
export const farthestOrder = (camY: number) => (camY - FAR_FROM) * FAR_PLACES;
export const farDepthAt = (ahead: number) => 1 - (FAR_PLACES * (FAR_FROM - ahead) + 1) / 256;
// The parts of the depth buffer that belong to the rows drawn tile by tile and to the
// country past them, so the rows are drawn over that country without a clearing between.
export const NEAR_PART: readonly [number, number] = [0, 0.5];
export const FAR_PART: readonly [number, number] = [0.5, 1];
// How far ahead something of the player's own size, a wild crystal or a cloud
// of qumatessence, is seen, in tiles. It comes out of the air over the last
// SIGHT_FADE_TILES of that. OverworldScene's respawn placement stays beyond it
// to the north (and behind CAMERA_BACK_TILES, below, to the south). The
// guardian, the rival and the signs stand as far as the ground is drawn.
export const SIGHT_TILES = 19;
export const SIGHT_FADE_TILES = 5;
// How far behind the player's own tile the camera sits, in tile-lengths.
// Every depth handed to projectTile is measured from the player's tile
// centre, and this is what turns that into the camera-relative depth the
// projection wants. It is the whole reason the avatar can be drawn on-screen
// standing on the tile the collision grid puts it on: at zero pullback the
// player's tile centre projects to the very bottom edge of the canvas, so the
// avatar would have to be drawn somewhere ahead of its own tile to be visible
// at all -- and would then overlap whatever is beyond the tile it can walk on.
export const CAMERA_BACK_TILES = 0.7;

// Tile lanes/depths are defined in grid-index units, measured from the
// player's own tile (lane 0, depth 0 is the tile the player stands on).
// Every projection goes through here so the world-space size of a tile
// (TILE_SCALE) and the camera's pullback behind the player
// (CAMERA_BACK_TILES) are applied consistently for both the ground mesh and
// the crystal sprites -- code drawing at depth must never apply the pullback
// itself on top of this.
export function projectTile(lane: number, depth: number): ProjectedPoint {
  return project(lane * TILE_SCALE, (depth + CAMERA_BACK_TILES) * TILE_SCALE);
}

// The ground point under something that stands on the plane, with lane and
// depth meaning what they mean in projectTile. `project` holds every point
// nearer than the camera's own plane on that plane, which is right for a
// ground fill (the plane ends at the frame's bottom edge) and wrong for a
// standing object's foot: the foot of a tree beside the player lies below the
// frame while its crown is still in it, and a foot held at the edge leaves
// the tree sliding against the ground it stands on. So this is the same
// pinhole with no clamp, good for any point in front of the eye itself
// (depth above -(FOCAL / TILE_SCALE + CAMERA_BACK_TILES), about -4.4 tiles),
// where the scale runs past 1 and the point falls below the canvas.
export function projectStanding(lane: number, depth: number): ProjectedPoint {
  return projectInto({ x: 0, y: 0, scale: 1 }, lane, depth);
}

// The same written into a point the caller owns: the terrain projects a few
// thousand outline points on every frame (terrain/paint.ts's projectContour).
export function projectInto(out: ProjectedPoint, lane: number, depth: number): ProjectedPoint {
  const scale = FOCAL / (FOCAL + (depth + CAMERA_BACK_TILES) * TILE_SCALE);
  out.x = CANVAS_W / 2 + lane * TILE_SCALE * LANE_PX * scale;
  out.y = HORIZON_Y + scale * (CANVAS_H - HORIZON_Y);
  out.scale = scale;
  return out;
}

// The point of the level plane that is seen at a point of the screen under the horizon.
export function groundAt(x: number, y: number): { lane: number; ahead: number } {
  const scale = (y - HORIZON_Y) / (CANVAS_H - HORIZON_Y);
  return { lane: (x - CANVAS_W / 2) / (TILE_SCALE * LANE_PX * scale), ahead: (FOCAL / scale - FOCAL) / TILE_SCALE - CAMERA_BACK_TILES };
}

// How high the camera stands over the ground plane, in tile-lengths. Not a
// setting: it is what the projection already implies. A pinhole camera puts a
// point `X` to the side and `H` below it at `f*X/Z` and `f*H/Z` on screen, and
// `project` draws one world unit of lane at `LANE_PX * scale` and the ground
// itself at `(CANVAS_H - HORIZON_Y) * scale`, so `H` is the ratio of the two.
export const CAMERA_HEIGHT_TILES = (CANVAS_H - HORIZON_Y) / (LANE_PX * TILE_SCALE);

// What of the land is painted, from side to side. That is the screen, and for the arena
// of an ultraquantum fight once more a strip beside it (battle/arenaLand.ts's
// `landBeyond`). The middle of the projection stays where it is.
export const frame = { x0: 0, x1: CANVAS_W };
export function setFrame(x0: number, x1: number) {
  frame.x0 = x0;
  frame.x1 = x1;
}

// How far off-center the ground has to be painted, in tile-widths, for the
// row at this depth to reach both sides of the frame. A fixed lane window
// cannot do this job: the projection shrinks a tile-width toward the
// vanishing point, so one that fills the frame up close covers a narrowing
// wedge in the distance and leaves the far corners of the screen on bare
// backdrop. One tile of slack past the frame edge keeps the outermost tile's
// own width in play rather than ending exactly on it.
export function laneClipAt(depth: number): number {
  return Math.max(CANVAS_W / 2 - frame.x0, frame.x1 - CANVAS_W / 2) / (TILE_SCALE * LANE_PX * projectTile(0, depth).scale) + 1;
}

// Where the land ends on screen and the sky begins: the row in which a plane at the
// level of the road is FARTHEST_TILES away, nine pixels under the projection's own
// horizon (HORIZON_Y). Nothing bends away toward it. A thing in the country has one
// place and one height, and the camera alone moves it on the screen, so on a walk
// toward it its foot goes down the screen from here and never up.
export const SKYLINE_Y = Math.round(projectTile(0, FARTHEST_TILES).y);
