import { project, FOCAL, LANE_PX, CANVAS_W, CANVAS_H, HORIZON_Y, ProjectedPoint } from '../../art/perspective';
import { BASE_GRID_H, BASE_GRID_W } from '../../data/settings';

// Grid is deliberately fine-grained (many small tiles) rather than few large
// ones, so each arrow-key step moves the camera a small distance. TILE_SCALE
// shrinks every tile's footprint in world space; DRAW_DISTANCE_TILES and
// LANE_CLIP are widened by the inverse factor so the visible world (in
// screen terms) covers the same ground as before, just in smaller steps.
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
export const DRAW_DISTANCE_TILES = 15;
// The fraction of DRAW_DISTANCE_TILES a world sprite is still drawn within
// (OverworldScene.updateWorldSprites) -- past it a crystal/pickup/landmark is
// too deep into the fog to read, so it is culled rather than painted as a
// speck. Exported because it is also the far edge of the player's field of
// vision, which is the northern bound OverworldScene's respawn placement has
// to stay beyond (its southern bound is CAMERA_BACK_TILES, below).
export const VISIBLE_DEPTH_FRACTION = 0.75;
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

// projectTile written into a point the caller owns: the terrain projects a few
// thousand outline points on every frame (terrain/paint.ts's projectContour).
export function projectTileInto(out: ProjectedPoint, lane: number, depth: number): ProjectedPoint {
  const scale = FOCAL / (FOCAL + Math.max(0, (depth + CAMERA_BACK_TILES) * TILE_SCALE));
  out.x = CANVAS_W / 2 + lane * TILE_SCALE * LANE_PX * scale;
  out.y = HORIZON_Y + scale * (CANVAS_H - HORIZON_Y);
  out.scale = scale;
  return out;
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
  const scale = FOCAL / (FOCAL + (depth + CAMERA_BACK_TILES) * TILE_SCALE);
  return {
    x: CANVAS_W / 2 + lane * TILE_SCALE * LANE_PX * scale,
    y: HORIZON_Y + scale * (CANVAS_H - HORIZON_Y),
    scale,
  };
}

// How high the camera stands over the ground plane, in tile-lengths. Not a
// setting: it is what the projection already implies. A pinhole camera puts a
// point `X` to the side and `H` below it at `f*X/Z` and `f*H/Z` on screen, and
// `project` draws one world unit of lane at `LANE_PX * scale` and the ground
// itself at `(CANVAS_H - HORIZON_Y) * scale`, so `H` is the ratio of the two.
const CAMERA_HEIGHT_TILES = (CANVAS_H - HORIZON_Y) / (LANE_PX * TILE_SCALE);

// A point on a horizontal plane lying `drop` tiles below the ground plane (a
// negative `drop` lies above it), seen by the same camera. Lane and depth mean
// what they mean in projectTile; only the height differs, which moves the
// point down the screen by the ratio of the two heights under the camera and
// leaves its x and its scale alone. That is what makes something drawn through
// here lie *below* the ground rather than further along it: it slides against
// the ground as the camera moves, slower the deeper it lies, and the nearer
// ground can stand in front of it.
export function projectBelow(lane: number, depth: number, drop: number): ProjectedPoint {
  const p = projectTile(lane, depth);
  return { x: p.x, y: HORIZON_Y + (p.y - HORIZON_Y) * (1 + drop / CAMERA_HEIGHT_TILES), scale: p.scale };
}

// How far off-center the ground has to be painted, in tile-widths, for the
// row at this depth to reach both sides of the frame. A fixed lane window
// cannot do this job: the projection shrinks a tile-width toward the
// vanishing point, so one that fills the frame up close covers a narrowing
// wedge in the distance and leaves the far corners of the screen on bare
// backdrop. One tile of slack past the frame edge keeps the outermost tile's
// own width in play rather than ending exactly on it.
export function laneClipAt(depth: number): number {
  return CANVAS_W / 2 / (TILE_SCALE * LANE_PX * projectTile(0, depth).scale) + 1;
}

// Where the land ends on screen and the sky begins. The projection's own
// horizon (HORIZON_Y) is where a plane without end would arrive; the land is
// drawn to DRAW_DISTANCE_TILES and stops well below it, as land that curves
// away does, so the skyline stands on the last of the ground and not on a band
// of empty air above it.
export const SKYLINE_Y = 172;
