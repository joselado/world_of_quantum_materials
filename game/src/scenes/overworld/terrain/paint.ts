import Phaser from 'phaser';
import { blend } from '../../../art/colors';
import type { Biome } from '../../../art/biomes';
import { MAX_OFFSET } from '../../../art/contours';
import type { ContourPoint, TileContour } from '../../../art/contours';
import type { ProjectedPoint } from '../../../art/perspective';
import { CAMERA_BACK_TILES, DRAW_DISTANCE_TILES, gridW, laneClipAt, projectStanding, projectTile, projectTileInto } from '../projection';
import { drawDepthHaze, hazeTarget } from '../sky';
import { drawPhaseBorders } from './borders';
import { groundColor } from './color';
import { GROUND_MOTIFS_ENABLED, decorateTile } from './decoration';
import { earcut, fillPolygon, triangulate } from '../../../art/shapes';
import type { TriangulatedPoints } from '../../../art/shapes';
import { TERRAIN_MATERIALS } from './materials';
import { setStandingFront } from './standing';
import { drawStormStrikes } from './materials/charged';
import { drawEventHorizon, drawGroundNetwork } from './materials/consuming';
import { drawVortices } from './materials/ice';
import { offPathKindOf } from './plan';
import type { AccentDraw, AccentTile, PhaseBorder, TerrainKind, TerrainTile, TerrainView, TileFeature } from './types';

// Thinnest projected row still worth painting, in screen pixels. The
// projection is asymptotic, so rows keep compressing toward the horizon long
// after they stop being resolvable; below a pixel they only alias and crawl
// as the camera moves, and the horizon band covers that strip instead.
const MIN_ROW_PX = 1;
// Contact-shadow strength per band, darkest first (art/contours.ts's
// FLOOR_SHADOW_BANDS / SOLID_SHADOW_BANDS), and the depth past which the
// junction is too small on screen to be worth the extra fills.
const CONTACT_SHADOW_ALPHA = [0.24, 0.12];
const CONTACT_SHADOW_MAX_DEPTH = 0.7;
// The lit lip along the walkable side of the same boundary -- a pale edge
// against the darker mass beyond it, which also keeps the walkable region's
// own shape readable further into the distance than its fill alone would.
const CONTOUR_RIM_ALPHA = 0.3;
// Depth past which the detail passes (tile decoration, terrain accents) stop:
// distant tiles stay a cheap flat fill rather than paying the animated-detail
// cost for the couple hundred off-path tiles a single frame can contain.
const DETAIL_MAX_DEPTH = 0.75;

// Projects and paints the visible slice of the terrain plan every frame
// from the current (possibly mid-tween) camera position -- what makes the
// world scroll continuously rather than snapping tile-by-tile. Only the
// projection, the depth-based fog/detail falloff, and the animated
// (time-driven) accents are computed here; everything that depends on the
// grid rather than the camera comes precomputed in the plan (plan.ts).
export function drawTerrain(view: TerrainView) {
  const g = view.gfx;
  g.clear();
  view.front.clear();
  setStandingFront(view.front, view.avatar);
  // The camera has moved since the last frame, so no row's cached colors
  // survive into this one.
  rowGroundRow = NaN;

  const { tiles, farEdgeRow, contours } = view.plan;
  const camX = view.camX;
  const camY = view.camY;
  // The deepest row drawn at all: where the depth fog saturates
  // (depthRatio 1), which is the same bound the depth margin runs to.
  const deepestRow = Math.floor(camY - DRAW_DISTANCE_TILES);
  const minY = Math.max(farEdgeRow, deepestRow);
  // Rows behind the player are still in frame -- the camera stands
  // CAMERA_BACK_TILES behind the player's tile, so the ground the player
  // has already walked over is what fills the bottom of the screen. A row's
  // ground leaves the frame once all of it is behind the camera's plane
  // (groundPastCamera); the sweep runs on past that for what stands on those
  // rows.
  const maxY = Math.min(tiles.length - 1, Math.floor(camY) + PAST_CAMERA_ROWS);
  const cols = gridW();

  // Farthest first, so every nearer row paints over it.
  drawMarginRows(view, deepestRow);

  for (let y = minY; y <= maxY; y++) {
    // None of the row's ground is in the frame. What stands on it can be.
    if (groundPastCamera(camY, y)) {
      drawRowPastCamera(view, tiles[y], y);
      continue;
    }
    // The row's squares are behind the plane, and its traced outlines are
    // what is left of its ground.
    const outlinesOnly = squaresPastCamera(camY, y);
    if (y === minY) drawEdgeTucks(view, tiles[y], y, contours[y]);
    if (y + 1 < tiles.length) drawEdgeTucks(view, tiles[y + 1], y + 1, contours[y + 1]);
    drawMarginColumns(view, tiles[y], y, 0);
    const laneClip = laneClipAt(camY - y + 0.5);
    // A tile's right lane is the next tile's left lane exactly -- both are
    // `x - camX + 0.5` -- and both sit at this row's two depths, so the pair
    // of points projected for one column's right edge is the pair the next
    // column needs for its left edge. Carried across only while the columns
    // are genuinely adjacent: either clip test below can skip a column, and a
    // carry across a gap would place the tile at its neighbour's edge.
    let carryCol = -2;
    let carryF: ProjectedPoint | null = null;
    let carryN: ProjectedPoint | null = null;
    for (let x = 0; x < cols; x++) {
      const laneL = x - camX - 0.5;
      const laneR = x - camX + 0.5;
      if (laneL > laneClip || laneR < -laneClip) continue;

      const tile = tiles[y][x];
      const contour = contours[y]?.[x] ?? null;
      if (outlinesOnly && !(contour && reachesFrame(contour.outline, camY))) {
        holdStandingPastCamera(view, tiles[y], x, y);
        continue;
      }

      const depthFar = camY - y + 0.5;
      const depthNear = camY - y - 0.5;

      const adjacent = carryCol === x - 1 && carryF !== null && carryN !== null;
      const pFL = adjacent ? carryF! : projectTile(laneL, depthFar);
      const pNL = adjacent ? carryN! : projectTile(laneL, depthNear);
      const pFR = projectTile(laneR, depthFar);
      const pNR = projectTile(laneR, depthNear);
      carryCol = x;
      carryF = pFR;
      carryN = pNR;

      const depthRatio = Phaser.Math.Clamp(depthFar / DRAW_DISTANCE_TILES, 0, 1);
      const fill = contour ? projectContour(contour.outline, camX, camY) : [pFL, pFR, pNR, pNL];

      if (tile.kind === 'path') {
        const rg = rowGround(view, tile.biome, y, depthRatio);
        // A row the camera's plane cuts is the nearest one, however little of
        // it is left in the frame.
        if (tile.tintSteps && (pNL.y - pFL.y > TINT_STEPS_MIN_PX || depthNear + CAMERA_BACK_TILES <= 0)) {
          for (const step of tile.tintSteps) {
            if (outlinesOnly && !reachesFrame(step.outline, camY)) continue;
            g.fillStyle(floorColor(view, tile, rg.path, step.share, depthRatio, y), 1);
            fillGround(g, step.outline, camX, camY, step.outline === contour?.outline ? fill : undefined);
          }
        } else {
          g.fillStyle(floorColor(view, tile, rg.path, tile.tintShare, depthRatio, y), 1);
          if (contour) fillGround(g, contour.outline, camX, camY, fill);
          else fillPolygon(g, fill);
        }
        if (contour) drawGroundFade(view, contour, y, depthRatio, outlinesOnly, true);
        if (contour) drawContactShadow(g, contour, tile.biome, camX, camY, depthRatio, outlinesOnly);
        if (GROUND_MOTIFS_ENABLED && depthRatio < DETAIL_MAX_DEPTH && tile.decorate) {
          decorateTile(g, view.biome, accentTile(false, null, fill, contour?.outline ?? null, x, y, depthRatio, rg.haze, view, tile.regionTint));
        }
        if (tile.midHighlight) {
          // The glow falls off radially from the guardian's own tile, so the
          // gate reads as a pool of light: at a uniform alpha the same nine
          // tiles read as a hard rectangle laid over a floor whose every
          // other edge curves.
          const spread = Math.hypot(x - view.midTile.x, y - view.midTile.y);
          drawMidHighlight(g, view, fill, depthRatio, 1 - 0.45 * spread);
        }
      } else {
        drawOffPathTile(view, tile, fill, contour, x, y, depthRatio, outlinesOnly);
      }
    }
    drawBandBoundaries(view, y);
    drawRowBorders(view, view.plan.borders?.rows[y], tiles[y], y, 0);
    drawRowStanding(g);
  }
  // The Devouring Mirror's surround is one connected network rather than a
  // tile texture -- a link between two tiles cannot be drawn by either tile
  // alone -- so it is drawn as its own pass over the finished ground, under
  // the atmosphere, from a graph built once per plan.
  if (view.biome.wallTheme === 'consuming') drawGroundNetwork(view);
  // The Vortex Glacier's pits are each one vortex spanning every tile of
  // their disc -- a swirl assembled tile by tile would break at every seam --
  // so they are drawn whole over the finished ground, under the atmosphere,
  // from the plan's own list of surviving features.
  if (view.biome.wallTheme === 'ice') drawVortices(view);
  drawDepthHaze(g, view);
  // The Storm Flats' strikes cross the air as well as the ground, so they are
  // drawn over the atmosphere rather than as a per-tile accent inside it --
  // a bolt painted under the haze is a bolt the haze puts out.
  if (view.biome.wallTheme === 'charged') drawStormStrikes(g, view);
  // The Devouring Mirror's event horizon hangs behind the pass, over the
  // atmosphere for the same reason: a black disc the mist has softened is
  // not black.
  if (view.biome.wallTheme === 'consuming') drawEventHorizon(view);
}

// The colour of a floor tile: its biome's own at that depth, with `share` of
// its region's tint, and the next world's near an open pass.
function floorColor(view: TerrainView, tile: TerrainTile, path: number, share: number, depthRatio: number, y: number): number {
  return seamed(view, tile.regionTint != null ? blend(path, tile.regionTint, share * regionTintAt(depthRatio, 0.55)) : path, y);
}

// The least height on screen at which a row's tint is painted in its own steps
// (TerrainTile.tintSteps) rather than as one colour.
const TINT_STEPS_MIN_PX = 8;

// How many rows behind the player's own the sweep still visits. The ground of
// a row leaves the frame about a row and a half back; the tallest thing that
// stands on it, a Stone Lattice column 2.2 tile-widths high, keeps its
// capital in the frame until its foot is 2.7 rows back.
const PAST_CAMERA_ROWS = 3;

// A row's ground leaves the frame in two steps, because a tile on the
// walkable boundary is not drawn as its square: it is drawn as its traced
// outline (art/contours.ts), and the boundary curve carries that outline up
// to MAX_OFFSET past the square's edge, into the square of the tile beyond.
// That tile's own outline gives the same ground up, so the nearer row is the
// only one that paints it.
//
// First the row's squares pass behind the camera's plane (squaresPastCamera).
// A plain quad lies flat on the frame's bottom edge from there on, and only
// what stands on it is drawn. A traced outline keeps being painted, shadow
// and accent included, for as long as any of it is in front of the plane
// (reachesFrame), which ends for the whole row once the camera has passed
// the curve too (groundPastCamera). A row dropped whole with its squares
// leaves the ground its outlines reach unpainted, a hole on the frame's
// bottom edge for a third of a step.
function squaresPastCamera(camY: number, y: number): boolean {
  return camY - y + 0.5 + CAMERA_BACK_TILES <= 0;
}

function groundPastCamera(camY: number, y: number): boolean {
  return camY - y + 0.5 + MAX_OFFSET + CAMERA_BACK_TILES <= 0;
}

// Whether any point of a traced outline, a shadow strip or a rim is in front
// of the camera's plane. One that is not is held whole on the frame's bottom
// edge, where a fill of it still covers half the last row of pixels. The
// farthest point of each is kept for as long as the plan holds the points.
const farthestY = new WeakMap<ContourPoint[], number>();

function reachesFrame(points: ContourPoint[], camY: number): boolean {
  let far = farthestY.get(points);
  if (far === undefined) {
    far = Infinity;
    for (const p of points) far = Math.min(far, p.y);
    farthestY.set(points, far);
  }
  return camY - far + CAMERA_BACK_TILES > 0;
}

// A row whose ground has passed under the camera: the standing parts of its
// materials (materials/index.ts), over the row's own tiles and the margin
// columns either side of them. A tree or a column beside the player has its
// foot below the frame's bottom edge and its top well inside it, so a sweep
// that stopped with the ground would take it away a tile early, top and all.
// Called in the sweep's own order, so these rows, the nearest there are,
// paint over everything beyond them. Each object drops itself once none of it
// is in the frame (standing.ts's outOfFrame).
//
// The tile handed to the draw has no projected outline left to give: its four
// corners are the one point the projection holds every corner behind the
// plane at, on the frame's bottom edge. `lane`/`ahead` and the grid-space
// `outline` are what a standing draw reads.
function drawRowPastCamera(view: TerrainView, row: TerrainTile[], y: number) {
  const laneClip = laneClipAt(view.camY - y + 0.5);
  for (let gx = Math.floor(view.camX - laneClip); gx <= Math.ceil(view.camX + laneClip); gx++) {
    holdStandingPastCamera(view, row, gx, y);
  }
  drawRowStanding(view.gfx);
}

// Holds the standing part of column `gx` of a row for the end of the row's
// sweep, for a tile whose square is behind the camera's plane. `gx` may lie
// past either side of the grid, in the margin columns.
function holdStandingPastCamera(view: TerrainView, row: TerrainTile[], gx: number, y: number) {
  const cols = gridW();
  const tile = row[Phaser.Math.Clamp(gx, 0, cols - 1)];
  // A margin column continues its row's edge tile as impassable ground
  // (drawMarginColumns).
  const inGrid = gx >= 0 && gx < cols;
  const kind = inGrid || tile.kind !== 'path' ? tile.kind : offPathKindOf(tile.biome);
  if (kind === 'path') return;
  const standing = TERRAIN_MATERIALS[kind].standing;
  if (!standing) return;
  const p = projectTile(gx - view.camX, view.camY - y);
  const outline = inGrid ? view.plan.contours[y]?.[gx]?.outline ?? null : null;
  holdStanding(standing, accentTile(tile.featureCore, tile.feature, [p, p, p, p], outline, gx, y, 0, rowGround(view, tile.biome, y, 0).haze, view, inGrid ? tile.regionTint : tile.marginTint));
}

// Projects a cached tile-space outline (art/contours.ts) at the current
// camera position. The projected points are kept with the outline they belong
// to and written over on the next frame, so a frame builds none. Nothing may
// hold a projected outline past the frame it was drawn in: a standing draw
// waiting for the end of its row (holdStanding) reads it well within that.
// Every drawing call copies the numbers out as it is made, in both renderers.
//
// The projected outline carries the outline's own triangulation, worked out
// once in tile space and kept for as long as the plan holds the outline, so
// fillPolygon fills it as the triangles it already is (art/shapes.ts). The
// ground projection carries straight lines to straight lines everywhere in
// front of the camera, so those triangles are a triangulation of the shape on
// screen too. Not behind it: a point nearer than the camera's own plane is
// clamped onto that plane (art/perspective.ts's project), which the triangles
// do not survive, so an outline reaching there goes to the triangulator.
//
// A `strip`, a band of shadow or of the ground beyond a seam, can cross itself
// where its two offset edges meet at a tight turn, and then it has no
// triangulation that is exactly it (art/shapes.ts's triangulate says why). It
// keeps the triangulator's answer in tile space, so that the band does not
// change its shape as the camera moves.
interface ProjectedContour {
  // The projected points, without and with the stored triangulation: which of
  // the two a frame hands out depends on whether a point was clamped.
  plain: TriangulatedPoints<ProjectedPoint>;
  // Undefined until first asked for, null where there is none to give.
  filled: TriangulatedPoints<ProjectedPoint> | null | undefined;
}

const projected = new WeakMap<ContourPoint[], ProjectedContour>();

function projectContour(points: ContourPoint[], camX: number, camY: number, strip = false): TriangulatedPoints<ProjectedPoint> {
  let entry = projected.get(points);
  if (!entry) {
    entry = { plain: points.map(() => ({ x: 0, y: 0, scale: 0 })), filled: undefined };
    projected.set(points, entry);
  }
  const out = entry.plain;
  let clamped = false;
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const depth = camY - p.y;
    if (depth + CAMERA_BACK_TILES < 0) clamped = true;
    projectTileInto(out[i], p.x - camX, depth);
  }
  if (clamped || points.length <= 4) return out;
  if (entry.filled === undefined) {
    const tris = triangulate(points) ?? (strip ? earcut(points) : null);
    // The same point objects under a second array, so both see each frame's
    // projection.
    entry.filled = tris ? Object.assign(out.slice(), { tris }) : null;
  }
  return entry.filled ?? out;
}

// Fills a traced piece of ground, or the shadow lying on it. One the camera's plane cuts through is cut
// there first, in the frame's bottom edge. With its far-behind points only held
// on the plane, the same stretch of that edge would be run over forth and back,
// which the triangulator does not always survive: it leaves a sliver open.
// `projected` is the same outline as projectContour gave it, for a caller that
// already has it.
function fillGround(g: Phaser.GameObjects.Graphics, points: ContourPoint[], camX: number, camY: number, projected?: ProjectedPoint[]) {
  const plane = camY + CAMERA_BACK_TILES;
  // No piece of one tile's ground is two tiles deep, so its first point settles
  // it for every row but the nearest few.
  if (points[0].y + 2 < plane || !points.some((p) => p.y > plane)) {
    fillPolygon(g, projected ?? projectContour(points, camX, camY));
    return;
  }
  const cut: ProjectedPoint[] = [];
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length];
    if (a.y <= plane) cut.push(projectTile(a.x - camX, camY - a.y));
    if (a.y <= plane !== b.y <= plane) cut.push(projectTile(a.x + ((b.x - a.x) * (plane - a.y)) / (b.y - a.y) - camX, -CAMERA_BACK_TILES));
  });
  if (cut.length >= 3) fillPolygon(g, cut);
}

// Columns just past the grid's left/right edges, drawn wherever the camera
// stands close enough to an edge that the lane window reaches past it.
// Each one continues its row's edge tile -- same biome, same region tint,
// same terrain accent -- but always as impassable ground (an edge tile
// that is walkable floor continues as its biome's off-path terrain, never
// as more floor), so the world runs to the frame edge instead of stopping
// on a stair-stepped strip of bare backdrop. Each margin tile is its own
// square; what the boundary curve vacates inside the grid is covered by
// drawEdgeTucks. No contour/contact-shadow work happens out
// here -- the real grid-edge boundary is already part of the traced contour
// (the trace treats out-of-grid as impassable), so the floor side keeps its
// usual curve, shadow and rim.
// `row` supplies the terrain and `y` the depth, which the depth margin
// (drawMarginRows) separates: its rows lie past the grid's far edge and
// take their terrain from the far edge row. `reach` is how far the row's flat ground runs
// on past its near edge (drawMarginRows says why its nearest row does).
function drawMarginColumns(view: TerrainView, row: TerrainTile[], y: number, reach: number) {
  const depthFar = view.camY - y + 0.5;
  // A margin tile is a plain quad, so once the row's squares are behind the
  // camera's plane only what stands on it is left.
  const standingOnly = squaresPastCamera(view.camY, y);
  const laneClip = laneClipAt(depthFar);
  for (let gx = Math.floor(view.camX - laneClip); gx < 0; gx++) {
    if (standingOnly) holdStandingPastCamera(view, row, gx, y);
    else drawMarginTile(view, row[0], gx, y, reach);
  }
  const rightEnd = Math.ceil(view.camX + laneClip);
  const cols = gridW();
  for (let gx = cols; gx <= rightEnd; gx++) {
    if (standingOnly) holdStandingPastCamera(view, row, gx, y);
    else drawMarginTile(view, row[cols - 1], gx, y, reach);
  }
}

// Rows past the grid's far edge, drawn wherever the camera stands close
// enough to that edge that the draw distance reaches beyond it -- the depth
// counterpart of drawMarginColumns, so the ground plane runs to the horizon
// instead of terminating on a strip of bare backdrop. Each one repeats the
// far edge row (plan.ts's findFarEdgeRow) whole, terrain kind included, so
// the walkable path repeats with it and the road continues past the world's
// own end; the haze is what ends it. Two bounds keep that honest: the sweep
// stops where the depth fog saturates (`deepestRow`, the same bound the
// real rows use, beyond which nothing is distinguishable anyway and the
// horizon band takes over), and it leaves out any row whose projected
// thickness has fallen under a pixel, which would alias and crawl as the
// camera moves. No contour, contact shadow or floor motif out here: the far
// edge row's own contour already runs unbroken into these rows (see
// plan.ts's depthContinued).
//
// The accents are drawn, since at the pass these rows start one tile ahead of
// the player. So the rows go farthest first like the grid's own: a tree or a
// column rises over the ground of the rows beyond it, and a farther row
// painted later would cut it down to its foot.
//
// The nearest of these rows meets the far edge row, whose tiles are traced
// outlines while these are plain squares. The trace smooths the corners on
// the line between the two like any others, and a corner it has drawn toward
// the camera leaves a wedge that neither row's own shape covers. So the
// ground of that nearest row reaches MAX_OFFSET, the most a corner travels,
// under the far edge row, which then paints over all of it but the wedge.
// Its margin columns reach as far, so that every square of the row still
// shares its whole side with the next one.
//
// The repeated road runs on in both gate states. The far edge row *is* the
// pass throat, so repeating it repeats the pass: the road runs on to the
// horizon through the gate, and while the rival lives it runs on under the
// guard standing in it. The path between two worlds is always there to be
// seen; what the rival decides is whether it can be walked (tryMove refuses
// the throat row until the rival falls), not whether it exists. Only a world
// with no next world at all -- the Devouring Mirror -- has no road to run to.
function drawMarginRows(view: TerrainView, deepestRow: number) {
  // A world that ends at a cliff has nothing past its last row: no repeated
  // road, no repeated surround, no ground at all. What fills the gap instead
  // is the drop and the map lying below it (sky.ts's drawOverlook), and the
  // gap has to actually be empty for there to be anything to fill.
  if (view.overlook) return;
  const g = view.gfx;
  const camX = view.camX;
  const camY = view.camY;
  const edge = view.plan.tiles[view.plan.farEdgeRow];
  // The road runs on wherever there is a world for it to run to, shut gate
  // or open. What the pass opens *onto* -- the aperture, the seam, the next
  // world's air -- is what waits on the rival falling, not the road itself.
  const roadRunsOn = !view.gate || view.gate.next !== null;
  const cols = gridW();
  const nearestRow = view.plan.farEdgeRow - 1;
  // Rows only get thinner with distance, so the thin ones come first.
  let farthestRow = deepestRow;
  while (farthestRow <= nearestRow && projectedRowPx(camY - farthestRow) < MIN_ROW_PX) farthestRow++;
  for (let gy = farthestRow; gy <= nearestRow; gy++) {
    const depthFar = camY - gy + 0.5;
    const depthNear = camY - gy - 0.5;
    const reach = gy === nearestRow ? MAX_OFFSET : 0;
    drawMarginColumns(view, edge, gy, reach);
    const depthRatio = Phaser.Math.Clamp(depthFar / DRAW_DISTANCE_TILES, 0, 1);
    const laneClip = laneClipAt(depthFar);
    // Same shared-edge carry as the main sweep above.
    let carryCol = -2;
    let carryF: ProjectedPoint | null = null;
    let carryN: ProjectedPoint | null = null;
    for (let x = 0; x < cols; x++) {
      const laneL = x - camX - 0.5;
      const laneR = x - camX + 0.5;
      if (laneL > laneClip || laneR < -laneClip) continue;

      const adjacent = carryCol === x - 1 && carryF !== null && carryN !== null;
      const pFL = adjacent ? carryF! : projectTile(laneL, depthFar);
      const pNL = adjacent ? carryN! : projectTile(laneL, depthNear);
      const pFR = projectTile(laneR, depthFar);
      const pNR = projectTile(laneR, depthNear);
      carryCol = x;
      carryF = pFR;
      carryN = pNR;
      const fill = [pFL, pFR, pNR, pNL];
      // Only the flat ground reaches under the far edge row. What a material
      // lays or stands on the tile keeps the tile's own square.
      const ground = reach > 0 ? [pFL, pFR, projectTile(laneR, depthNear - reach), projectTile(laneL, depthNear - reach)] : fill;
      const tile = edge[x];

      if (tile.kind === 'path' && roadRunsOn) {
        let color = rowGround(view, tile.biome, gy, depthRatio).path;
        if (tile.regionTint != null) color = blend(color, tile.regionTint, regionTintAt(depthRatio, 0.55));
        g.fillStyle(color, 1);
        fillPolygon(g, ground);
      } else if (tile.kind === 'path') {
        g.fillStyle(offPathColor(view, tile.biome, tile.marginTint, gy, depthRatio), 1);
        fillPolygon(g, ground);
      } else {
        drawOffPathTile(view, tile, fill, null, x, gy, depthRatio, false, ground);
      }
    }
    drawBandBoundaries(view, gy);
    drawRowBorders(view, roadRunsOn ? view.plan.borders?.besideRoad : view.plan.borders?.pastRoad, edge, gy, gy);
    drawRowStanding(g);
  }
}

// How tall the row `ahead` tiles in front of the player's own is on screen.
function projectedRowPx(ahead: number): number {
  return projectTile(0, ahead - 0.5).y - projectTile(0, ahead + 0.5).y;
}

// The strip of ground color that lies MAX_OFFSET under each of the grid's two
// edge tiles of a row. The traced outline of an edge tile can stand that far
// in from the grid line -- a walkable one gives up a whole rounded corner, an
// impassable one a thin wedge where a corner it shares with a walkable tile
// has been smoothed inward -- and this is what shows in the gap. An edge tile
// with no contour is a plain square on the grid line and needs none.
//
// Drawn before the tiles of the row beyond (y - 1), not with its own row: that
// row's outline and rim curve up to MAX_OFFSET into this one's square, and a
// strip painted after them would cut a notch out of the rim.
function drawEdgeTucks(view: TerrainView, row: TerrainTile[], y: number, traced: (TileContour | null)[] | undefined) {
  if (!traced || squaresPastCamera(view.camY, y)) return;
  const depthFar = view.camY - y + 0.5;
  const depthNear = depthFar - 1;
  const laneClip = laneClipAt(depthFar);
  const last = gridW() - 1;
  for (const x of [0, last]) {
    if (!traced[x]) continue;
    const laneL = (x === 0 ? -0.5 : last + 0.5 - MAX_OFFSET) - view.camX;
    const laneR = laneL + MAX_OFFSET;
    if (laneL > laneClip || laneR < -laneClip) continue;
    const depthRatio = Phaser.Math.Clamp(depthFar / DRAW_DISTANCE_TILES, 0, 1);
    view.gfx.fillStyle(offPathColor(view, row[x].biome, row[x].marginTint, y, depthRatio, row[x].tintShare), 1);
    fillPolygon(view.gfx, [
      projectTile(laneL, depthFar),
      projectTile(laneR, depthFar),
      projectTile(laneR, depthNear),
      projectTile(laneL, depthNear),
    ]);
  }
}

function drawMarginTile(view: TerrainView, edge: TerrainTile, gx: number, y: number, reach: number) {
  const g = view.gfx;
  const camX = view.camX;
  const camY = view.camY;
  const laneL = gx - camX - 0.5;
  const laneR = gx - camX + 0.5;
  const laneClip = laneClipAt(camY - y + 0.5);
  if (laneL > laneClip || laneR < -laneClip) return;

  const depthFar = camY - y + 0.5;
  const depthNear = camY - y - 0.5;
  const depthRatio = Phaser.Math.Clamp(depthFar / DRAW_DISTANCE_TILES, 0, 1);
  const pFL = projectTile(laneL, depthFar);
  const pFR = projectTile(laneR, depthFar);
  const pNR = projectTile(laneR, depthNear);
  const pNL = projectTile(laneL, depthNear);
  const fill = [pFL, pFR, pNR, pNL];
  const ground = reach > 0 ? [pFL, pFR, projectTile(laneR, depthNear - reach), projectTile(laneL, depthNear - reach)] : fill;

  g.fillStyle(offPathColor(view, edge.biome, edge.marginTint, y, depthRatio, edge.tintShare), 1);
  fillPolygon(g, ground);

  if (depthRatio <= DETAIL_MAX_DEPTH) {
    const kind = edge.kind !== 'path' ? edge.kind : offPathKindOf(edge.biome);
    drawAccent(g, kind, fill, null, gx, y, edge.featureCore, edge.feature, depthRatio, rowGround(view, edge.biome, y, depthRatio).haze, view, edge.marginTint);
  }
}

// A soft ambient-occlusion band hugging the walkable/impassable boundary,
// drawn over the ground fill from both sides of the junction, so the floor
// reads as tucking under the terrain beyond it rather than butting flat
// against it. With no per-tile seam stroke, this and the rim light are what
// mark the boundary, so a run of same-kind tiles reads as one continuous
// region while the edge between regions stays sharp.
function drawContactShadow(
  g: Phaser.GameObjects.Graphics,
  contour: TileContour,
  biome: Biome,
  camX: number,
  camY: number,
  depthRatio: number,
  outlinesOnly: boolean
) {
  if (depthRatio > CONTACT_SHADOW_MAX_DEPTH) return;
  const fade = 1 - depthRatio / CONTACT_SHADOW_MAX_DEPTH;
  for (const strip of contour.shadow) {
    if (outlinesOnly && !reachesFrame(strip.points, camY)) continue;
    g.fillStyle(0x000000, (CONTACT_SHADOW_ALPHA[strip.band] ?? 0) * fade);
    fillGround(g, strip.points, camX, camY, projectContour(strip.points, camX, camY, true));
  }
  if (contour.rim.length === 0) return;
  g.lineStyle(1.5, blend(biome.path, 0xffffff, 0.45), CONTOUR_RIM_ALPHA * fade);
  for (const lip of contour.rim) {
    if (outlinesOnly && !reachesFrame(lip, camY)) continue;
    g.strokePoints(projectContour(lip, camX, camY), false);
  }
}

// How much of the ground beyond a seam shows on this side of it.
const GROUND_FADE_ALPHA = 0.34;

// The seam between two grounds, World 9's floor and a patch of another world's
// lying in it: along its own side of the seam each tile takes a part of the
// other's colour, so the two run into each other over a short step.
function drawGroundFade(view: TerrainView, contour: TileContour, gy: number, depthRatio: number, outlinesOnly: boolean, path: boolean) {
  if (depthRatio > CONTACT_SHADOW_MAX_DEPTH) return;
  const alpha = GROUND_FADE_ALPHA * (1 - depthRatio / CONTACT_SHADOW_MAX_DEPTH);
  for (const { points, x, y } of contour.fade) {
    if (outlinesOnly && !reachesFrame(points, view.camY)) continue;
    const beyond = rowGround(view, view.plan.tiles[y][x].biome, gy, depthRatio);
    view.gfx.fillStyle(path ? seamed(view, beyond.path, gy) : beyond.ground, alpha);
    fillGround(view.gfx, points, view.camX, view.camY, projectContour(points, view.camX, view.camY, true));
  }
}

// How many rows of walkable ground the next world's own floor colour bleeds
// back across, once the pass is open -- the seam the player visibly steps
// over on the way out (WORLDS.md section 4). Short enough to be a threshold
// rather than a gradient across the last stretch of corridor.
const SEAM_ROWS = 3;
const SEAM_STRENGTH = 0.45;

// The ground seam: a short apron of the next world's own floor colour across
// the throat row and the two south of it, strongest at the throat. Short and
// square to the direction of travel on purpose -- a threshold is something
// the player takes in one step, where a long gradient is indistinguishable
// from distance haze and a recolour of the whole far corridor reads as a
// terrain error. Nothing at all while the gate is shut.
function seamed(view: TerrainView, color: number, gy: number): number {
  const gate = view.gate;
  if (!gate?.open || !gate.next || gate.reveal <= 0) return color;
  const rows = gy - gate.row;
  if (rows < 0 || rows >= SEAM_ROWS) return color;
  return blend(color, gate.next.path, SEAM_STRENGTH * gate.reveal * (1 - rows / SEAM_ROWS));
}

// Distant walkable ground hazes toward a lighter target than its
// surroundings do, so the route the player is planning stays readable far
// into the distance -- letting floor and off-path converge on one haze color
// erases the boundary at exactly the range it is being read from. The
// lightening is itself faded out over the last of the draw distance, on a
// curve flat enough to hold the route to nearly the end: every fill has to
// arrive at the same haze color on the deepest row drawn, or the repeated
// road (drawMarginRows) surfaces as a bright stub against the horizon band.
function walkableHazeTarget(view: TerrainView, biome: Biome, depthRatio: number): number {
  return blend(hazeTarget(view, biome), biome.path, 0.35 * (1 - Math.pow(depthRatio, 3)));
}

// The guardian chokepoint (invariant B, world/mapgen.ts's forceChokepoint)
// gets its own floor treatment -- a soft pulsing glow over the same path
// fill, in that world's own guardian color (the same per-guardian color
// coding every panel/pill already uses) -- covering `midTile` and its
// immediate neighbors so the forced pinch reads as a deliberate gate the
// player is walking through, not an arbitrary narrow spot.
function drawMidHighlight(
  g: Phaser.GameObjects.Graphics,
  view: TerrainView,
  fill: ProjectedPoint[],
  depthRatio: number,
  falloff: number
) {
  if (depthRatio > 0.9) return;
  const pulse = 0.5 + 0.5 * Math.sin(view.now / 320);
  g.fillStyle(view.chokepointColor, 0.28 * pulse * (1 - depthRatio) * falloff);
  fillPolygon(g, fill);
}

// Paints one impassable tile. Every off-path tile is flat ground in that
// biome's own off-path color, sitting in the same plane as the walkable
// floor; what its material decides (through the terrain kind resolved in
// plan.ts) is only the accent laid over that fill, so each world's
// impassable terrain still reads as its own material. The "you cannot walk
// here" read comes from the color break plus the contact shadow and rim light
// at the boundary, which every material gets alike. A region-tinted tile
// resolves to 'solid' and so keeps its domain color clean of any accent.
function drawOffPathTile(
  view: TerrainView,
  tile: TerrainTile,
  fill: ProjectedPoint[],
  contour: TileContour | null,
  gx: number,
  gy: number,
  depthRatio: number,
  outlinesOnly = false,
  // The shape the flat ground is filled as, where that is wider than the
  // tile's own shape (drawMarginRows).
  ground: ProjectedPoint[] = fill
) {
  const g = view.gfx;
  g.fillStyle(offPathColor(view, tile.biome, tile.regionTint, gy, depthRatio, tile.tintShare), 1);
  if (contour && ground === fill) fillGround(g, contour.outline, view.camX, view.camY, fill);
  else fillPolygon(g, ground);
  if (contour) drawGroundFade(view, contour, gy, depthRatio, outlinesOnly, false);

  if (depthRatio <= DETAIL_MAX_DEPTH) {
    drawAccent(g, tile.kind, fill, contour?.outline ?? null, gx, gy, tile.featureCore, tile.feature, depthRatio, rowGround(view, tile.biome, gy, depthRatio).haze, view, tile.regionTint);
  }

  // The impassable side of the contact shadow, over the accent's flat part
  // rather than under it, so the junction is shaded from both sides no matter
  // which material this tile draws. What a material stands on the tile is
  // drawn at the end of the row (drawRowStanding) and so rises over the
  // shadow, which lies on the ground at its foot.
  if (contour) drawContactShadow(g, contour, tile.biome, view.camX, view.camY, depthRatio, outlinesOnly);
}

// Hands one tile to its off-path material's own module (materials/): the
// flat part is drawn now, and the standing part is held for the end of the
// row. The per-tile geometry both work from is derived here, once, and only
// for a material that actually draws something.
function drawAccent(
  g: Phaser.GameObjects.Graphics,
  kind: TerrainKind,
  fill: ProjectedPoint[],
  outline: ContourPoint[] | null,
  gx: number,
  gy: number,
  featureCore: boolean,
  feature: TileFeature | null,
  depth: number,
  haze: number,
  view: TerrainView,
  regionTint: number | null
) {
  if (kind === 'path') return;
  // The Mirror's network is drawn whole by drawGroundNetwork; its per-tile
  // accent is for the battle arena's stand, where there is no grid to link.
  if (kind === 'consuming') return;
  const { flat, standing } = TERRAIN_MATERIALS[kind];
  if (!flat && !standing) return;
  const tile = accentTile(featureCore, feature, fill, outline, gx, gy, depth, haze, view, regionTint);
  if (flat) flat(g, tile);
  if (standing) holdStanding(standing, tile);
}

// The standing parts of the row being swept, held until every ground fill
// and flat accent of the row is down. A tree's crown reaches sideways over
// the tiles next to its own, and those tiles lie at the same depth, so the
// neighbour's ground painted after the tree would cut the crown along the
// tile's edge. Whatever stands on a row is in front of all of that row's
// ground and of every row beyond it, which is this order. The two arrays are
// reused from row to row.
const standingDraws: AccentDraw[] = [];
const standingTiles: AccentTile[] = [];
let standingCount = 0;

function holdStanding(draw: AccentDraw, tile: AccentTile) {
  standingDraws[standingCount] = draw;
  standingTiles[standingCount] = tile;
  standingCount++;
}

function drawRowStanding(g: Phaser.GameObjects.Graphics) {
  for (let i = 0; i < standingCount; i++) standingDraws[i](g, standingTiles[i]);
  standingCount = 0;
}

// The per-tile geometry every accent and every decoration works from: the
// projected outline for a full-tile wash, the tile's centre and depth scale
// on screen, where it sits on the grid and on the ground plane under the
// camera, and the clock.
//
// The centre is the tile's own centre on the ground, projected with no clamp
// at the camera's plane (projection.ts's projectStanding), and the scale is
// the scale there. So a mark drawn about `cx`/`cy` lies on one ground point
// and leaves the frame by the bottom edge with the ground under it. The mean
// of the outline's corners would not do: the projection holds every corner
// behind the plane on the frame's bottom edge, and their mean then moves at
// under half the ground's speed.
function accentTile(
  featureCore: boolean,
  feature: TileFeature | null,
  fill: ProjectedPoint[],
  outline: ContourPoint[] | null,
  gx: number,
  gy: number,
  depth: number,
  haze: number,
  view: TerrainView,
  regionTint: number | null
): AccentTile {
  const lane = gx - view.camX;
  const ahead = view.camY - gy;
  const centre = projectStanding(lane, ahead);
  return {
    featureCore,
    feature,
    fill,
    cx: centre.x,
    cy: centre.y,
    s: centre.scale,
    gx,
    gy,
    lane,
    ahead,
    outline,
    depth,
    haze,
    detail: detailFade(depth),
    playerColor: view.playerColor,
    now: view.now,
    regionTint,
  };
}

// The detail pass fades over its last stretch rather than stopping dead, so
// no material ends on a line drawn across the middle distance.
const DETAIL_FADE_FROM = DETAIL_MAX_DEPTH * 0.62;

function detailFade(depth: number): number {
  return Phaser.Math.Clamp((DETAIL_MAX_DEPTH - depth) / (DETAIL_MAX_DEPTH - DETAIL_FADE_FROM), 0, 1);
}

// Ground colors memoized per row. Everything feeding a tile's base color is
// fixed across one grid row except the tile's own biome: the row index picks
// the band step, and the row index plus the camera fix the depth, so the
// depth fog, the haze target and the walkable haze lightening are all
// constant along the row. Only the region tint and the gate seam are genuinely
// per-tile, and both are applied by the caller on top of what is cached here.
//
// A row spans one or two biomes in practice, so a short linear scan is
// cheaper than hashing, and entries are rewritten in place rather than
// reallocated. The row sweep is strictly row-major (drawMarginRows, then the
// main sweep, each doing its margin columns and its own tiles at one row
// index), so a single row's worth of entries is all that ever needs to be
// live. Keyed on the row index and reset at the top of every frame, because
// the camera moves between frames and the same row index then sits at a
// different depth.
interface RowGround {
  biome: Biome;
  haze: number;
  path: number;
  ground: number;
}

const rowGroundCache: RowGround[] = [];
let rowGroundCount = 0;
let rowGroundRow = NaN;

function rowGround(view: TerrainView, biome: Biome, gy: number, depthRatio: number): RowGround {
  if (gy !== rowGroundRow) {
    rowGroundRow = gy;
    rowGroundCount = 0;
  }
  for (let i = 0; i < rowGroundCount; i++) {
    if (rowGroundCache[i].biome === biome) return rowGroundCache[i];
  }
  let entry = rowGroundCache[rowGroundCount];
  if (!entry) {
    entry = { biome, haze: 0, path: 0, ground: 0 };
    rowGroundCache[rowGroundCount] = entry;
  }
  entry.biome = biome;
  entry.haze = hazeTarget(view, biome);
  entry.path = groundColor(bandBase(biome, biome.path, gy, biome.bands?.pathReach), depthRatio, walkableHazeTarget(view, biome, depthRatio));
  entry.ground = groundColor(bandBase(biome, biome.ground, gy), depthRatio, entry.haze);
  rowGroundCount++;
  return entry;
}

// The flat fill color of an impassable tile: the biome's own off-path
// ground, stepped onto its band where the biome has bands, hazed for depth,
// and tinted toward a mapgen domain's color where the tile belongs to one.
function offPathColor(view: TerrainView, biome: Biome, regionTint: number | null, gy: number, depthRatio: number, share = 1): number {
  const base = rowGround(view, biome, gy, depthRatio).ground;
  return regionTint != null ? blend(base, regionTint, share * regionTintAt(depthRatio, 0.6)) : base;
}

// Which step of the flat-band ramp a row sits on. Applied to walkable and
// impassable ground alike: the bands are a property of the world, not of the
// route through it, so a band that stopped at the corridor's edge would read
// as paint on the road rather than as the ground being stratified. `reach` is
// how far the last step goes toward the ramp's colour: the walkable ground's is
// shorter (art/biomes.ts's `pathReach`), so the two never meet on one value.
// The row index is a true modulo, not a remainder. The depth margin
// (drawMarginRows) continues the ground past the grid's far edge on negative
// row numbers, and a remainder there would run the ramp backwards past its
// own base -- which does not merely look wrong, it leaves the blend
// extrapolating outside 0-255 and overflowing one channel into the next.
function bandBase(biome: Biome, base: number, gy: number, reach = 1): number {
  const ramp = biome.bands;
  if (!ramp) return base;
  const step = ((Math.floor(gy / ramp.period) % ramp.steps) + ramp.steps) % ramp.steps;
  return blend(base, ramp.color, (reach * step) / (ramp.steps - 1));
}

// The boundary between two bands: a glowing channel along it, and a soft dark
// strip on the band's lower side. The channel is the subject -- edge channels
// live between filled Landau levels -- and the strip is what keeps a stack of
// flat fills reading as material rather than as a bar chart. Neither claims
// any elevation; both are lighting on a plane.
//
// bandBase steps the colour between the last row of one band and the first row
// of the next, and the two parts lie on either side of that line. The strip is
// drawn with the last row, along its near edge. The channel is drawn with the
// first row of the band nearer the camera, along its far edge: drawn with the
// row beyond, half its width would go under the next row's ground.
//
// Drawn for a whole row at once, over the row's ground and under what stands
// on it. A tile's traced outline reaches into its neighbour's square, so a
// piece laid down with each tile is cut wherever the next tile's ground comes
// over it. It runs from one side of the frame to the other, floor, surround and
// margin alike. A patch of this ground lying in the Defect Scars keeps the
// steps of colour and has no lines: its edge is a curve, and a row's line would
// run past it.
const BAND_CHANNEL_ALPHA = 0.8;
const BAND_STRIP_ALPHA = 0.38;
// How far up the band the strip reaches, in rows.
const BAND_STRIP_ROWS = 0.4;

function drawBandBoundaries(view: TerrainView, gy: number) {
  const ramp = view.biome.bands;
  if (!ramp) return;
  const depthFar = view.camY - gy + 0.5;
  if (squaresPastCamera(view.camY, gy) || depthFar > DETAIL_MAX_DEPTH * DRAW_DISTANCE_TILES) return;
  const laneClip = laneClipAt(depthFar);
  const laneL = Math.floor(view.camX - laneClip) - view.camX - 0.5;
  const laneR = Math.ceil(view.camX + laneClip) - view.camX + 0.5;
  const g = view.gfx;
  const inBand = ((gy % ramp.period) + ramp.period) % ramp.period;
  const fade = 1 - Math.max(0, depthFar) / (DETAIL_MAX_DEPTH * DRAW_DISTANCE_TILES);
  const stripTop = depthFar - 1 + BAND_STRIP_ROWS;
  if (inBand === ramp.period - 1 && stripTop + CAMERA_BACK_TILES > 0) {
    g.fillStyle(0x000000, BAND_STRIP_ALPHA * fade);
    fillPolygon(g, [projectTile(laneL, stripTop), projectTile(laneR, stripTop), projectTile(laneR, depthFar - 1), projectTile(laneL, depthFar - 1)]);
  }
  if (inBand === 0) {
    const l = projectTile(laneL, depthFar);
    const r = projectTile(laneR, depthFar);
    g.lineStyle(1.5, ramp.channel, BAND_CHANNEL_ALPHA * fade);
    g.lineBetween(l.x, l.y, r.x, r.y);
  }
}

// The lit line between two bulk phases that touch (borders.ts).
function drawRowBorders(view: TerrainView, borders: PhaseBorder[] | undefined, row: TerrainTile[], gy: number, rowShift: number) {
  if (!borders?.length || squaresPastCamera(view.camY, gy)) return;
  const depthRatio = Phaser.Math.Clamp((view.camY - gy + 0.5) / DRAW_DISTANCE_TILES, 0, 1);
  drawPhaseBorders(view, borders, rowGround(view, row[0].biome, gy, depthRatio).path, rowShift);
}

// A mapgen domain tint drowns with everything else. The tint is mixed over
// ground that has already been hazed, so a fixed strength would carry a raw
// saturated hue all the way to the deepest row and stand the world's own
// palette straight up against the mist -- undoing, for exactly the worlds
// that use domains (world 1's branches, world 3's Voronoi cells), the
// arrival at the haze color the depth fog is built to guarantee. The curve
// is flat until late so a domain keeps its full strength across the range it
// is actually read at.
function regionTintAt(depthRatio: number, strength: number): number {
  return strength * (1 - Math.pow(depthRatio, 3));
}
