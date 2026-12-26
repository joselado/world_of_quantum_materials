import Phaser from 'phaser';
import { blend } from '../../../art/colors';
import type { Biome } from '../../../art/biomes';
import { MAX_OFFSET } from '../../../art/contours';
import type { ContourPoint, TileContour } from '../../../art/contours';
import type { ProjectedPoint } from '../../../art/perspective';
import { CAMERA_BACK_TILES, DRAW_DISTANCE_TILES, gridW, laneClipAt, projectStanding, projectTile, projectTileInto } from '../projection';
import { drawGroundFog, drawDepthHaze, hazeTarget, skylineAir } from '../sky';
import { drawPhaseBorders } from './borders';
import { groundFog } from './color';
import { GROUND_MOTIFS_ENABLED, decorateTile } from './decoration';
import { earcut, fillOval, fillPolygon as fillFlat, fillPolygonRamp, triangulate } from '../../../art/shapes';
import type { TriangulatedPoints } from '../../../art/shapes';
import { TERRAIN_MATERIALS } from './materials';
import { setStandingFront } from './standing';
import { drawStormStrikes } from './materials/charged';
import { drawEventHorizon, drawGroundNetwork } from './materials/consuming';
import { CANYON_END_ROWS, drawCanyon, drawFarShore } from './materials/canyon';
import { drawBank } from './bank';
import { drawVortices } from './materials/ice';
import { drawPools, liquidOf } from './materials/pools';
import { drawSwells } from './materials/sea';
import { borderAt, borderKind } from './border';
import { offPathKindOf } from './plan';
import type { AccentDraw, AccentTile, OffPathKind, PhaseBorder, TerrainKind, TerrainTile, TerrainView, TileFeature } from './types';

// Thinnest projected row still worth painting, in screen pixels. The
// projection is asymptotic, so rows keep compressing toward the horizon long
// after they stop being resolvable; below a pixel they only alias and crawl
// as the camera moves, and the air is opaque there.
const MIN_ROW_PX = 1;
// The depth past which the boundary is too small on screen to be worth the
// extra fills.
const EDGE_MAX_DEPTH = 0.7;
// The lit lip along the walkable side of the same boundary -- a pale edge
// against the darker mass beyond it, which also keeps the walkable region's
// own shape readable further into the distance than its fill alone would.
const CONTOUR_RIM_ALPHA = 0.3;
// Depth past which the detail passes (tile decoration, terrain accents) stop:
// distant tiles stay a cheap flat fill rather than paying the animated-detail
// cost for the couple hundred off-path tiles a single frame can contain.
const DETAIL_MAX_DEPTH = 0.98;

// Projects and paints the visible slice of the terrain plan every frame
// from the current (possibly mid-tween) camera position -- what makes the
// world scroll continuously rather than snapping tile-by-tile. Only the
// projection, the depth-based fog/detail falloff, and the animated
// (time-driven) accents are computed here; everything that depends on the
// grid rather than the camera comes precomputed in the plan (plan.ts).
export function drawTerrain(view: TerrainView) {
  const g = view.gfx;
  g.clear();
  view.standing.clear();
  view.front.clear();
  setStandingFront(view.front, view.avatar);
  // The camera has moved since the last frame, so no row's cached colors
  // survive into this one.
  rowGroundRow = NaN;
  made = null;
  airDepth = NaN;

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

  // A canyon lies open under the walkable plane: its rock is painted first and
  // the impassable tiles leave it in view.
  open = view.biome.wallTheme === 'canyon';
  if (open) drawCanyon(view);

  // Farthest first, so every nearer row paints over it.
  drawMarginRows(view, deepestRow);
  if (open) drawFarShore(view);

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
        const rg = rowGround(view, tile.biome, y);
        // A row the camera's plane cuts is the nearest one, however little of
        // it is left in the frame.
        if (tile.tintSteps && (pNL.y - pFL.y > TINT_STEPS_MIN_PX || depthNear + CAMERA_BACK_TILES <= 0)) {
          for (const step of tile.tintSteps) {
            if (outlinesOnly && !reachesFrame(step.outline, camY)) continue;
            g.fillStyle(floorColor(tile, rg.path, step.share), 1);
            fillGround(g, step.outline, camX, camY, step.outline === contour?.outline ? fill : undefined);
          }
        } else {
          g.fillStyle(floorColor(tile, rg.path, tile.tintShare), 1);
          if (tile.biome === view.biome) rampRow(view, y, tile, rg.path, tile.regionTint, tile.tintShare, (e) => floorColor(tile, e < 0 ? rg.pathFar : rg.pathNear, tile.tintShare));
          if (contour) fillGround(g, contour.outline, camX, camY, fill);
          else fillPolygon(g, fill);
          ramp = null;
        }
        if (contour) drawGroundFade(view, contour, y, depthRatio, outlinesOnly, true);
        if (contour) holdEdge(contour, tile.biome, y, depthRatio, outlinesOnly);
        if (GROUND_MOTIFS_ENABLED && depthRatio < DETAIL_MAX_DEPTH && tile.decorate) {
          decorateTile(g, view.biome, accentTile(false, null, fill, contour?.outline ?? null, x, y, depthRatio, rg.haze, view, tile.regionTint));
        }
      } else {
        drawOffPathTile(view, tile, fill, contour, x, y, depthRatio, outlinesOnly);
      }
    }
    drawRowBorders(view, view.plan.borders?.rows[y], tiles[y], y, 0);
  }
  drawMidHighlight(g, view);
  // The air over the ground, before anything that lies or stands on it: a flat
  // mark, a shadow and a tree each carry the air at their own distance.
  drawGroundFog(g, view);
  for (let i = 0; i < flatCount; i++) flatDraws[i](g, flatTiles[i]);
  flatCount = 0;
  const liquid = liquidOf(view.biome.wallTheme);
  if (liquid) drawPools(view, liquid);
  if (view.biome.wallTheme === 'coast') drawSwells(view);
  for (let i = 0; i < edgeCount; i++) drawEdge(view, edges[i]);
  edgeCount = 0;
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
  drawStanding(g, view.standing);
  // The Storm Flats' strikes cross the air as well as the ground, so they are
  // drawn over the atmosphere rather than as a per-tile accent inside it --
  // a bolt painted under the haze is a bolt the haze puts out.
  if (view.biome.wallTheme === 'charged') drawStormStrikes(view.standing, view);
  // The Devouring Mirror's event horizon hangs behind the pass, over the
  // atmosphere for the same reason: a black disc the mist has softened is
  // not black.
  if (view.biome.wallTheme === 'consuming') drawEventHorizon(view);
}

// Whether the impassable tiles of this frame are left open.
let open = false;

// In the border country (border.ts) the ground's colour changes along the way.
// It runs through each tile from its far edge to its near one, so the change is
// one slope with no step from row to row: set around a tile's ground fill, null
// for every other fill.
interface Ramp {
  y0: number;
  c0: number;
  y1: number;
  c1: number;
}
let ramp: Ramp | null = null;

// The last ramp made: the tiles of a row share one unless their tints differ.
let made: { gy: number; of: Biome; base: number; tint: number | null; share: number; ramp: Ramp } | null = null;

function rampRow(view: TerrainView, gy: number, tile: { biome: Biome }, base: number, tint: number | null, share: number, colorAt: (edge: -1 | 1) => number) {
  if (!borderAt(view, gy)) return;
  if (made && made.gy === gy && made.of === tile.biome && made.base === base && made.tint === tint && made.share === share) {
    ramp = made.ramp;
    return;
  }
  const ahead = view.camY - gy;
  ramp = { y0: projectStanding(0, ahead + 0.5).y, c0: colorAt(-1), y1: projectStanding(0, Math.max(-4, ahead - 0.5)).y, c1: colorAt(1) };
  made = { gy, of: tile.biome, base, tint, share, ramp };
}

function fillPolygon(g: Phaser.GameObjects.Graphics, pts: TriangulatedPoints) {
  if (ramp) fillPolygonRamp(g, pts, ramp.y0, ramp.c0, ramp.y1, ramp.c1);
  else fillFlat(g, pts, true);
}

// The colour of a floor tile: its row's own (rowGround), with `share` of its
// region's tint.
function floorColor(tile: TerrainTile, path: number, share: number): number {
  return tile.regionTint != null ? blend(path, tile.regionTint, share * 0.55) : path;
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
// what stands on it is drawn. A traced outline keeps being painted, bank and
// accent included, for as long as any of it is in front of the plane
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

// Whether any point of a traced outline, a seam's strip or a rim is in front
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
// Called in the sweep's own order, so these rows, the nearest there are, are
// held last and paint over everything beyond them. Each object drops itself once none of it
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
}

// Holds the standing part of column `gx` of a row for drawStanding, for a tile whose square is behind the camera's plane. `gx` may lie
// past either side of the grid, in the margin columns.
function holdStandingPastCamera(view: TerrainView, row: TerrainTile[], gx: number, y: number) {
  const cols = gridW();
  const tile = row[Phaser.Math.Clamp(gx, 0, cols - 1)];
  // A margin column continues its row's edge tile as impassable ground
  // (drawMarginColumns).
  const inGrid = gx >= 0 && gx < cols;
  const kind = inGrid || tile.kind !== 'path' ? tile.kind : offPathKindOf(tile.biome);
  if (kind === 'path') return;
  const made = borderKind(view, tile, kind, gx, y);
  const standing = TERRAIN_MATERIALS[made].standing;
  if (!standing) return;
  const p = projectTile(gx - view.camX, view.camY - y);
  const outline = inGrid ? view.plan.contours[y]?.[gx]?.outline ?? null : null;
  holdStanding(made, accentTile(tile.featureCore, tile.feature, [p, p, p, p], outline, gx, y, 0, rowGround(view, tile.biome, y).haze, view, inGrid ? tile.regionTint : tile.marginTint));
}

// Projects a cached tile-space outline (art/contours.ts) at the current
// camera position. The projected points are kept with the outline they belong
// to and written over on the next frame, so a frame builds none. Nothing may
// hold a projected outline past the frame it was drawn in: the draws held until
// the ground is down (drawAccent) read it well within that.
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
// A `strip`, the ground beyond a seam laid along it, can cross itself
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

// Fills a traced piece of ground. One the camera's plane cuts through is cut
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
  if (cut.length >= 3) fillPolygon(g, Object.assign(cut, { tris: earcut(cut) }));
}

// Columns just past the grid's left/right edges, drawn wherever the camera
// stands close enough to an edge that the lane window reaches past it.
// Each one continues its row's edge tile -- same biome, same region tint,
// same terrain accent -- but always as impassable ground (an edge tile
// that is walkable floor continues as its biome's off-path terrain, never
// as more floor), so the world runs to the frame edge instead of stopping
// on a stair-stepped strip of bare backdrop. Each margin tile is its own
// square; what the boundary curve vacates inside the grid is covered by
// drawEdgeTucks. No contour work happens out here -- the real grid-edge
// boundary is already part of the traced contour (the trace treats out-of-grid
// as impassable), so the floor side keeps its usual curve, bank and rim.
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
  const cols = gridW();
  for (const [edge, from, to] of [
    [row[0], Math.floor(view.camX - laneClip), -1],
    [row[cols - 1], cols, Math.ceil(view.camX + laneClip)],
  ] as const) {
    if (from > to) continue;
    if (!standingOnly && !open) fillMargin(view, edge, from, to, y, reach);
    for (let gx = from; gx <= to; gx++) {
      if (standingOnly) holdStandingPastCamera(view, row, gx, y);
      else drawMarginTile(view, edge, gx, y);
    }
  }
}

// Rows past the grid's far edge, drawn wherever the camera stands close
// enough to that edge that the draw distance reaches beyond it -- the depth
// counterpart of drawMarginColumns, so the ground plane runs to the skyline
// instead of terminating on a strip of bare backdrop. Each one repeats the
// far edge row (plan.ts's findFarEdgeRow) whole, terrain kind included, so
// the walkable path repeats with it and the road continues past the world's
// own end; the haze is what ends it. Two bounds keep that honest: the sweep
// stops where the depth fog saturates (`deepestRow`, the same bound the
// real rows use, beyond which the ground is the colour of the air), and it leaves out any row whose projected
// thickness has fallen under a pixel, which would alias and crawl as the
// camera moves. No contour, bank or floor motif out here: the far
// edge row's own contour already runs unbroken into these rows (see
// plan.ts's depthContinued).
//
// The accents are drawn, since at the pass these rows start one tile ahead of
// the player. They are held like the grid's own, so the rows go farthest first
// here too.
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
  // or open. Only the light through the pass waits on the rival falling.
  const roadRunsOn = !view.gate || view.gate.next !== null;
  const cols = gridW();
  const canyon = open;
  const nearestRow = view.plan.farEdgeRow - 1;
  // Rows only get thinner with distance, so the thin ones come first.
  let farthestRow = deepestRow;
  while (farthestRow <= nearestRow && projectedRowPx(camY - farthestRow) < MIN_ROW_PX) farthestRow++;
  for (let gy = farthestRow; gy <= nearestRow; gy++) {
    // The canyon ends on the next world's land, a little way past the pass.
    open = canyon && gy > view.plan.farEdgeRow - CANYON_END_ROWS;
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
        const rg = rowGround(view, tile.biome, gy);
        const tinted = (c: number) => (tile.regionTint != null ? blend(c, tile.regionTint, 0.55) : c);
        g.fillStyle(tinted(rg.path), 1);
        if (tile.biome === view.biome) rampRow(view, gy, tile, rg.path, tile.regionTint, 1, (e) => tinted(e < 0 ? rg.pathFar : rg.pathNear));
        fillPolygon(g, ground);
        ramp = null;
      } else if (tile.kind === 'path') {
        if (open) continue;
        g.fillStyle(offPathColor(view, tile.biome, tile.marginTint, gy), 1);
        fillPolygon(g, ground);
      } else {
        drawOffPathTile(view, tile, fill, null, x, gy, depthRatio, false, ground);
      }
    }
    drawRowBorders(view, roadRunsOn ? view.plan.borders?.besideRoad : view.plan.borders?.pastRoad, edge, gy, gy);
  }
  open = canyon;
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
  if (open || !traced || squaresPastCamera(view.camY, y)) return;
  const depthFar = view.camY - y + 0.5;
  const depthNear = depthFar - 1;
  const laneClip = laneClipAt(depthFar);
  const last = gridW() - 1;
  for (const x of [0, last]) {
    if (!traced[x]) continue;
    const laneL = (x === 0 ? -0.5 : last + 0.5 - MAX_OFFSET) - view.camX;
    const laneR = laneL + MAX_OFFSET;
    if (laneL > laneClip || laneR < -laneClip) continue;
    view.gfx.fillStyle(offPathColor(view, row[x].biome, row[x].marginTint, y, row[x].tintShare), 1);
    fillPolygon(view.gfx, [
      projectTile(laneL, depthFar),
      projectTile(laneR, depthFar),
      projectTile(laneR, depthNear),
      projectTile(laneL, depthNear),
    ]);
  }
}

function drawMarginTile(view: TerrainView, edge: TerrainTile, gx: number, y: number) {
  if (open) return;
  const laneL = gx - view.camX - 0.5;
  const laneR = gx - view.camX + 0.5;
  const depthFar = view.camY - y + 0.5;
  const depthNear = view.camY - y - 0.5;
  const laneClip = laneClipAt(depthFar);
  if (laneL > laneClip || laneR < -laneClip) return;
  const depthRatio = Phaser.Math.Clamp(depthFar / DRAW_DISTANCE_TILES, 0, 1);
  if (depthRatio > DETAIL_MAX_DEPTH) return;
  const fill = [projectTile(laneL, depthFar), projectTile(laneR, depthFar), projectTile(laneR, depthNear), projectTile(laneL, depthNear)];
  const kind = edge.kind !== 'path' ? edge.kind : offPathKindOf(edge.biome);
  drawAccent(borderKind(view, edge, kind, gx, y), fill, null, gx, y, edge.featureCore, edge.feature, depthRatio, rowGround(view, edge.biome, y).haze, view, edge.marginTint);
}

// The ground of the margin tiles `from` to `to` of a row, which all repeat the
// one edge tile and so are one strip of one colour.
function fillMargin(view: TerrainView, edge: TerrainTile, from: number, to: number, y: number, reach: number) {
  const g = view.gfx;
  const laneL = from - view.camX - 0.5;
  const laneR = to - view.camX + 0.5;
  const depthFar = view.camY - y + 0.5;
  const depthNear = view.camY - y - 0.5 - reach;
  g.fillStyle(offPathColor(view, edge.biome, edge.marginTint, y, edge.tintShare), 1);
  if (edge.biome === view.biome) rampRow(view, y, edge, -1, edge.marginTint, edge.tintShare, (e) => offPathColor(view, edge.biome, edge.marginTint, y, edge.tintShare, e));
  fillPolygon(g, [projectTile(laneL, depthFar), projectTile(laneR, depthFar), projectTile(laneR, depthNear), projectTile(laneL, depthNear)]);
  ramp = null;
}

// The edge of the walkable ground: the side of the step down (bank.ts) and the
// light its lip catches. With no per-tile seam stroke, these two are what mark
// the boundary, so a run of same-kind tiles reads as one continuous region
// while the edge between regions stays sharp.
function drawEdge(view: TerrainView, { contour, biome, gy, depthRatio, outlinesOnly }: Edge) {
  const { gfx: g, camX, camY } = view;
  drawBank(g, view, contour, view.biome.wallTheme, gy);
  if (contour.rim.length === 0) return;
  g.lineStyle(1.5, blend(biome.path, 0xffffff, 0.45), CONTOUR_RIM_ALPHA * (1 - depthRatio / EDGE_MAX_DEPTH));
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
  if (depthRatio > EDGE_MAX_DEPTH) return;
  const alpha = GROUND_FADE_ALPHA * (1 - depthRatio / EDGE_MAX_DEPTH);
  for (const { points, x, y } of contour.fade) {
    if (outlinesOnly && !reachesFrame(points, view.camY)) continue;
    const beyond = rowGround(view, view.plan.tiles[y][x].biome, gy);
    view.gfx.fillStyle(path ? beyond.path : beyond.ground, alpha);
    fillGround(view.gfx, points, view.camX, view.camY, projectContour(points, view.camX, view.camY, true));
  }
}

// The guardian chokepoint (invariant B, world/mapgen.ts's forceChokepoint)
// gets its own floor treatment -- a soft pulsing glow over the same path
// fill, in that world's own guardian color (the same per-guardian color
// coding every panel/pill already uses) -- covering `midTile` and its
// immediate neighbors so the forced pinch reads as a deliberate gate the
// player is walking through, not an arbitrary narrow spot.
function drawMidHighlight(g: Phaser.GameObjects.Graphics, view: TerrainView) {
  const ahead = view.camY - view.midTile.y;
  if (ahead < -2.5 || ahead > DRAW_DISTANCE_TILES * 0.9) return;
  const lane = view.midTile.x - view.camX;
  const strength = 0.06 * (0.55 + 0.45 * Math.sin(view.now / 320)) * (1 - Math.max(0, ahead) / DRAW_DISTANCE_TILES);
  g.fillStyle(view.chokepointColor, strength);
  for (let r = 1.45; r > 0.2; r -= 0.18) {
    const far = projectStanding(lane, ahead + r);
    const near = projectStanding(lane, ahead - r);
    const side = projectStanding(lane + r, ahead);
    const mid = projectStanding(lane, ahead);
    fillOval(g, mid.x, (far.y + near.y) / 2, 2 * (side.x - mid.x), near.y - far.y);
  }
}

// Paints one impassable tile: flat ground in that biome's own off-path color,
// with the accent of its material held for later (drawAccent), so each world's
// impassable terrain reads as its own substance. The "you cannot walk here"
// read comes from the color break and from the step at the boundary (drawEdge),
// which every material gets alike.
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
  if (open) return;
  const g = view.gfx;
  g.fillStyle(offPathColor(view, tile.biome, tile.regionTint, gy, tile.tintShare), 1);
  if (tile.biome === view.biome) rampRow(view, gy, tile, -1, tile.regionTint, tile.tintShare, (e) => offPathColor(view, tile.biome, tile.regionTint, gy, tile.tintShare, e));
  if (contour && ground === fill) fillGround(g, contour.outline, view.camX, view.camY, fill);
  else fillPolygon(g, ground);
  ramp = null;
  if (contour) drawGroundFade(view, contour, gy, depthRatio, outlinesOnly, false);

  if (depthRatio <= DETAIL_MAX_DEPTH) {
    drawAccent(tile.kind === 'path' ? tile.kind : borderKind(view, tile, tile.kind, gx, gy), fill, contour?.outline ?? null, gx, gy, tile.featureCore, tile.feature, depthRatio, rowGround(view, tile.biome, gy).haze, view, tile.regionTint);
  }
}

// Hands one tile to its off-path material's own module (materials/): the
// flat part is held until the air lies over the ground, the standing part and
// its shadow until the liquids and the edges are down. The per-tile geometry both work from is derived here, once, and only
// for a material that actually draws something.
function drawAccent(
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
  if (flat) {
    flatDraws[flatCount] = flat;
    flatTiles[flatCount++] = tile;
  }
  if (standing) holdStanding(kind, tile);
}

// The standing parts of every row, held until all of the ground and what lies
// on it are down. A tree's crown reaches sideways and up over the tiles beside
// and beyond its own, whose ground painted after it would cut the crown along
// the tile's edge. The rows are swept farthest first, so the arrays are in that
// order as well. They are reused from frame to frame.
const standingKinds: OffPathKind[] = [];
const standingTiles: AccentTile[] = [];
let standingCount = 0;

function holdStanding(kind: OffPathKind, tile: AccentTile) {
  standingKinds[standingCount] = kind;
  standingTiles[standingCount] = tile;
  standingCount++;
}

// What stands, farthest first, over all of the ground: the ground is one
// plane, so none of it is ever in front of something standing on it. First the
// shadows on the ground, all of them, then the objects in a layer of their
// own, with the far land (overworld/farLand.ts) between the two.
function drawStanding(ground: Phaser.GameObjects.Graphics, over: Phaser.GameObjects.Graphics) {
  for (let i = 0; i < standingCount; i++) TERRAIN_MATERIALS[standingKinds[i]].cast?.(ground, standingTiles[i]);
  for (let i = 0; i < standingCount; i++) TERRAIN_MATERIALS[standingKinds[i]].standing?.(over, standingTiles[i]);
  standingCount = 0;
}

const flatDraws: AccentDraw[] = [];
const flatTiles: AccentTile[] = [];
let flatCount = 0;

interface Edge {
  contour: TileContour;
  biome: Biome;
  gy: number;
  depthRatio: number;
  outlinesOnly: boolean;
}
const edges: Edge[] = [];
let edgeCount = 0;

function holdEdge(contour: TileContour, biome: Biome, gy: number, depthRatio: number, outlinesOnly: boolean) {
  if (depthRatio > EDGE_MAX_DEPTH) return;
  const held = (edges[edgeCount++] ??= { contour, biome, gy, depthRatio, outlinesOnly });
  held.contour = contour;
  held.biome = biome;
  held.gy = gy;
  held.depthRatio = depthRatio;
  held.outlinesOnly = outlinesOnly;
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
// The air at the depth last asked for, which a whole row shares.
let airDepth = NaN;
let airHaze = 0;
let airFog = 0;
let airColor = 0;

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
  if (depth !== airDepth || haze !== airHaze) {
    airDepth = depth;
    airHaze = haze;
    airFog = groundFog(depth);
    // Far off, the air is the colour the sky has on the skyline.
    airColor = blend(haze, skylineAir(view), Math.min(1, airFog * 1.1));
  }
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
    // In the air the ground fog has at that distance (materials take four
    // fifths of `depth` as their share of haze).
    depth: Math.min(1, airFog * 1.2),
    haze: airColor,
    detail: detailFade(depth),
    playerColor: view.playerColor,
    now: view.now,
    regionTint,
  };
}

// The detail pass fades over its last stretch rather than stopping dead, so
// no material ends on a line drawn across the middle distance.
const DETAIL_FADE_FROM = DETAIL_MAX_DEPTH * 0.72;

function detailFade(depth: number): number {
  return Phaser.Math.Clamp((DETAIL_MAX_DEPTH - depth) / (DETAIL_MAX_DEPTH - DETAIL_FADE_FROM), 0, 1);
}

// Ground colors memoized per row. Everything feeding a tile's base color is
// fixed across one grid row except the tile's own biome: the row index and
// the camera fix the depth, so the haze target and the share of the
// neighbouring world's ground (border.ts) are constant along the row. Only the
// region tint is genuinely per-tile, and the caller applies it on top of what
// is cached here.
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
  // The same on the row's far and near edges, where the colour runs.
  pathFar: number;
  pathNear: number;
  groundFar: number;
  groundNear: number;
}

const rowGroundCache: RowGround[] = [];
let rowGroundCount = 0;
let rowGroundRow = NaN;

function rowGround(view: TerrainView, biome: Biome, gy: number): RowGround {
  if (gy !== rowGroundRow) {
    rowGroundRow = gy;
    rowGroundCount = 0;
  }
  for (let i = 0; i < rowGroundCount; i++) {
    if (rowGroundCache[i].biome === biome) return rowGroundCache[i];
  }
  let entry = rowGroundCache[rowGroundCount];
  if (!entry) {
    entry = { biome, haze: 0, path: 0, ground: 0, pathFar: 0, pathNear: 0, groundFar: 0, groundNear: 0 };
    rowGroundCache[rowGroundCount] = entry;
  }
  entry.biome = biome;
  entry.haze = hazeTarget(view, biome);
  // Without the air in it: that lies over the whole ground at once
  // (sky.ts's drawGroundFog), as one ramp with no step from row to row.
  entry.path = biome.path;
  entry.ground = biome.ground;
  if (biome === view.biome && borderAt(view, gy)) {
    const { path, ground } = entry;
    const mixed = (at: number): [number, number] => {
      const border = borderAt(view, at);
      if (!border) return [path, ground];
      const other = border.biome;
      // At the canyon's own rim the land is its stone, not its depth.
      const land = other.wallTheme === 'canyon' ? blend(other.path, other.ground, 0.45) : other.ground;
      return [blend(path, other.path, border.share), blend(ground, land, border.share)];
    };
    [entry.path, entry.ground] = mixed(gy);
    [entry.pathFar, entry.groundFar] = mixed(gy - 0.5);
    [entry.pathNear, entry.groundNear] = mixed(gy + 0.5);
  }
  rowGroundCount++;
  return entry;
}

// The flat fill color of an impassable tile: its row's off-path ground, tinted
// toward a mapgen domain's color where the tile belongs to one.
function offPathColor(view: TerrainView, biome: Biome, regionTint: number | null, gy: number, share = 1, edge: -1 | 0 | 1 = 0): number {
  const row = rowGround(view, biome, gy);
  const base = edge < 0 ? row.groundFar : edge > 0 ? row.groundNear : row.ground;
  return regionTint != null ? blend(base, regionTint, share * 0.6) : base;
}

// The lit line between two bulk phases that touch (borders.ts).
function drawRowBorders(view: TerrainView, borders: PhaseBorder[] | undefined, row: TerrainTile[], gy: number, rowShift: number) {
  if (!borders?.length || squaresPastCamera(view.camY, gy)) return;
  drawPhaseBorders(view, borders, rowGround(view, row[0].biome, gy).path, rowShift);
}

