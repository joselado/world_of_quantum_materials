import Phaser from 'phaser';
import { blend } from '../../../art/colors';
import { BIOMES } from '../../../art/biomes';
import type { Biome } from '../../../art/biomes';
import { MAX_OFFSET } from '../../../art/contours';
import type { ContourPoint, TileContour } from '../../../art/contours';
import { CANVAS_H, FOCAL, LANE_PX } from '../../../art/perspective';
import type { ProjectedPoint } from '../../../art/perspective';
import { DRAW_DISTANCE_TILES, KEPT_TILES, SKYLINE_Y, TILE_SCALE, frame, gridW, laneClipAt, projectInto, projectStanding } from '../projection';
import { seaInSight, seaPoint, seaTop } from '../sea';
import { APERTURE_DEPTH, MIST_UNDER_LINE, drawPassAperture, drawSkylineMist, skylineAir } from '../sky';
import type { Steps } from '../../../art/steps';
import { drawPhaseBorders } from './borders';
import { isShore } from './coast';
import { groundFog, tileLengthInView } from './color';
import { GROUND_MOTIFS_ENABLED, decorateTile } from './decoration';
import { earcut, fillPolygon as fillFlat, fillPolygonRamp, triangulate } from '../../../art/shapes';
import type { TriangulatedPoints } from '../../../art/shapes';
import { TERRAIN_MATERIALS } from './materials';
import { farGroundAhead } from './farGround';
import { beginGround, fillRow, layOnLand } from './ground';
import { LandLayer, Layer, OVER_ALL, orderAt } from './landMesh';
import { NEAR_TILES, addGround, addStanding, beginLand, dropOf, prepareLand, roadOrder, rowsAhead } from './landRows';
import { floorColor, forgetRowColors, groundColors, offPathColor, rowGround } from './rowColor';
import { eyeInView, onDryLand, reliefInView } from './relief';
import { setStandingFront, setStandingOnLand, windPhase } from './standing';
import { drawStormStrikes } from './materials/charged';
import { drawEventHorizon, drawGroundNetwork, networkInView, networkSteps } from './materials/consuming';
import { drawCanyonFloor, drawCanyonRock } from './materials/canyon';
import { drawBank } from './bank';
import { drawVortices } from './materials/ice';
import { drawAdrift, drawPoolRow, isDry, liquidsAt } from './materials/pools';
import { drawSwells, seaInView } from './materials/sea';
import { borderKind, isOpen, openRows, rowAt } from './border';
import { offPathKindOf } from './plan';
import { isSeaTint } from '../../../world/generators/world6';
import { VARIETIES, varietyOf, varietyX, varietyY } from './variety';
import type { AccentDraw, AccentTile, OffPathKind, PhaseBorder, TerrainPlan, TerrainTile, TerrainView, TileFeature } from './types';

// Thinnest projected row still worth painting, in screen pixels. The
// projection is asymptotic, so rows keep compressing toward the horizon long
// after they stop being resolvable; below a pixel they only alias and crawl
// as the camera moves, and the air is opaque there.
const MIN_ROW_PX = 1;
// Where all of the land is drawn on every frame.
const MIN_LEVEL_ROW_PX = 2;
// The depth past which the boundary is too small on screen to be worth the
// extra fills.
const EDGE_MAX_DEPTH = 0.5;
// The lit lip along the walkable side of the same boundary -- a pale edge
// against the darker mass beyond it, which also keeps the walkable region's
// own shape readable further into the distance than its fill alone would.
const CONTOUR_RIM_ALPHA = 0.3;
// Depth past which the detail passes (tile decoration, terrain accents) stop:
// distant tiles stay a cheap flat fill rather than paying the animated-detail
// cost for the couple hundred off-path tiles a single frame can contain. Without
// the graphics card every tree is painted again on each frame, so they stop
// earlier there, except in the arena, which is painted once.
const DETAIL_KEPT = 0.98;
const DETAIL_LEVEL = 0.66;
let detailEnd = DETAIL_KEPT;

// Paints the terrain for the frame's camera, which can stand between two tiles:
// that is what makes the world scroll continuously. Everything that depends on
// the grid and not on the camera comes precomputed in the plan (plan.ts).
//
// Where the graphics card can keep the land, it does (drawKeptLand). Otherwise
// every row is projected and filled here on every frame, on a level plane: that
// is the Canvas renderer, and `?relief=off`.
export function drawTerrain(view: TerrainView) {
  const g = view.gfx;
  g.clear();
  view.standing.clear();
  view.front.clear();
  setStandingFront(view.front, view.avatar);
  forgetRowColors();
  made = null;
  airDepth = NaN;
  flatCount = edgeCount = standingCount = 0;
  flatDone = standingDone = 0;
  open = false;
  const kept = g instanceof LandLayer && !!reliefInView();
  detailEnd = kept || view.arena ? DETAIL_KEPT : DETAIL_LEVEL;
  if (kept) drawKeptLand(view, g as LandLayer);
  else drawLevelLand(view);

  const { wallTheme } = view.biome;
  // The Storm Flats' strikes cross the air as well as the ground, so they are
  // drawn over everything on it. A land without cracks is silent (WORLDS.md section 8).
  if (wallTheme === 'charged' && !view.whole) drawStormStrikes(view.standing, view);
  // The Devouring Mirror's event horizon hangs behind the pass, over the
  // atmosphere for the same reason: a black disc the mist has softened is
  // not black.
  if (wallTheme === 'consuming') drawEventHorizon(view);
}

// The first row drawn: rows only get thinner with distance, so the thin ones come
// first. Where the land ends at the sea there is none past its last row.
function firstRow(view: TerrainView, thinnest: number): number {
  let first = Math.floor(view.camY - (reliefInView() ? KEPT_TILES : DRAW_DISTANCE_TILES));
  while (projectedRowPx(view.camY - first) < thinnest) first++;
  return view.overlook ? Math.max(first, view.plan.farEdgeRow) : first;
}
const lastRow = (view: TerrainView) => Math.min(view.plan.tiles.length - 1, Math.floor(view.camY) + PAST_CAMERA_ROWS);
// The same for what stands on the land. A palm that stands on higher land than the player
// reaches into the frame until just before the camera's eye.
const lastStanding = (view: TerrainView) => Math.min(view.plan.tiles.length - 1, Math.floor(view.camY + PAST_CAMERA_TILES));

// Everything of an arena's land that the graphics card keeps, built a little at a time
// before the arena is in view (battle/arenaLand.ts).
export function* landAhead(view: TerrainView): Steps<void> {
  yield* rowsAhead(view, firstRow(view, MIN_ROW_PX), lastRow(view));
  yield* farGroundAhead(view);
  if (networkInView(view)) yield* networkSteps(view);
}

// The row before which the canyon's rock is drawn: the next world's land begins
// where the canyon ends, and all of the rock stands nearer than that.
const firstRock = (view: TerrainView, first: number) => Math.max(first, openRows(view)![0]);

// Down to here the country past the rows is seen, where the last of them lie lowest. The
// rows have a ground of their own behind them only under this.
const LOWEST = -2;
function backdropTo(): number {
  if (!reliefInView()) return SKYLINE_Y + 120;
  const { scale, y } = projectStanding(0, KEPT_TILES - 1);
  return Math.ceil(y + (eyeInView() - LOWEST) * TILE_SCALE * LANE_PX * scale);
}
// Over so many pixels under that the air clears.
const CLEARS = 80;
// The ground there in its air, which only a crack between two pieces of the land shows.
const farColor = (view: TerrainView) => blend(view.biome.ground, skylineAir(view), groundFog(1));

// What lies behind the country past the rows (farGround.ts): the mist on the skyline and
// under it the depth of the canyon or plain ground, which is all there is of the far
// country where the card does not keep the land.
export function drawBackdrop(g: Phaser.GameObjects.Graphics, view: TerrainView) {
  view.mist?.clear();
  const to = backdropTo();
  const { coast } = view.plan;
  if (coast?.north) {
    // Past the coast there is the sea (../sea.ts), with the mist on its own skyline. Up to
    // there it lies over the land that is too far to be drawn.
    // The level land is one plain up to its last row.
    const hills = reliefInView() !== null;
    const from = Math.max(SKYLINE_Y, hills ? seaPoint(0, view.camY - coast.to, -dropOf(view.biome.wallTheme)).y : seaPoint(0, view.camY - view.plan.farEdgeRow, 0).y);
    if (from >= to) return;
    if (hills) {
      const [air, ground] = [skylineAir(view), farColor(view)];
      g.fillGradientStyle(air, air, ground, ground, 1).fillRect(frame.x0, from, frame.x1 - frame.x0, to - from);
    } else layPlain(g, view, from, to);
    return;
  }
  drawSkylineMist(view.mist ?? g, view, view.mist !== null);
  if (openRows(view)) drawCanyonFloor(g, view, SKYLINE_Y, to);
  else if (reliefInView()) {
    const [air, ground] = [skylineAir(view), farColor(view)];
    g.fillGradientStyle(air, air, ground, ground, 1).fillRect(frame.x0, SKYLINE_Y + MIST_UNDER_LINE, frame.x1 - frame.x0, to - SKYLINE_Y - MIST_UNDER_LINE);
  } else layPlain(g, view, SKYLINE_Y, to);
}

function layPlain(g: Phaser.GameObjects.Graphics, view: TerrainView, from: number, to: number) {
  beginGround(view, 0);
  layOnLand(g, 'ground');
  // In strips, since the drawing gives the air to its corners.
  g.fillStyle(view.biome.ground, 1);
  for (let y = from; y < to; y += 6) g.fillRect(frame.x0, y, frame.x1 - frame.x0, 6);
  layOnLand(g, 'off');
}

// The land kept by the graphics card (landRows.ts), one row after another from
// the farthest. What lies over what goes by its place in the order (landMesh.ts's
// Layer): the land of a row, then what stands on the row beyond it, then the bank
// and the road of the row, which lie higher and nearer than both. So a hill hides
// what is behind it, and the road hides the foot of what stands behind it. Only
// what moves or is near is drawn here.
function drawKeptLand(view: TerrainView, g: LandLayer) {
  const { camY } = view;
  const { wallTheme } = view.biome;
  const drop = dropOf(wallTheme);
  const to = backdropTo();
  const first = firstRow(view, MIN_ROW_PX);
  const last = lastRow(view);
  beginGround(view, drop);
  beginLand(view, g);
  g.begin(view, first);
  // Behind everything, so that a crack of a pixel between two pieces of the land
  // shows ground and not the empty frame. Where the sea is seen it does that (../sea.ts).
  const { coast } = view.plan;
  const sea = seaInSight(view) && !(coast!.north && coast!.to < first) ? seaTop(view) : CANVAS_H;
  if (wallTheme === 'canyon') drawCanyonFloor(g, view, to, CANVAS_H);
  else if (sea < CANVAS_H) g.fillStyle(view.biome.ground, 1).fillRect(frame.x0, to, frame.x1 - frame.x0, Math.max(0, sea - to));
  else {
    const [far, { ground }] = [farColor(view), view.biome];
    g.fillGradientStyle(far, far, ground, ground, 1).fillRect(frame.x0, to, frame.x1 - frame.x0, CLEARS);
    g.fillStyle(ground, 1).fillRect(frame.x0, to + CLEARS, frame.x1 - frame.x0, CANVAS_H - to - CLEARS);
  }
  const lightRow = Math.min(last, Math.max(first, Math.round(camY - APERTURE_DEPTH)));
  // The Devouring Mirror's surround is one connected network and not a tile
  // texture, a link between two tiles being no tile's own, so it is one drawing
  // over all of its land, and one sees through it (consuming.ts).
  const network = wallTheme === 'consuming';
  const swells = seaInView(view) ? drawSwells(view) : null;
  const nearTo = Math.max(NEAR_TILES, flatReach(view));
  for (let y = first; y <= last; y++) {
    addGround(view, g, y);
    g.at(y, Layer.Flat);
    layOnLand(g, 'on');
    for (const liquid of liquidsAt(view, y)) drawAdrift(view, liquid, y);
    swells?.(y, () => g.at(y - 1, Layer.Flat), () => g.at(y, Layer.Flat));
    if (camY - y <= nearTo) holdNear(view, y);
    drawFlats(g, Infinity);
    if (wallTheme === 'ice') drawVortices(view, (row) => Math.min(row, last) === y);
    addStanding(view, g, y);
    g.at(y, Layer.Standing);
    drawStanding(g, drop);
    if (y !== lightRow) continue;
    // Over the road, wherever that lies in the order.
    g.at(y, Layer.OnRoad, network || wallTheme === 'canyon' ? OVER_ALL : roadOrder(view, y) - orderAt(y, Layer.Road));
    layOnLand(g, 'road');
    drawPassAperture(g, view);
  }
  for (let y = last + 1; y <= lastStanding(view); y++) {
    holdNear(view, y);
    g.at(y, Layer.Standing);
    drawStanding(g, drop);
  }
  // It works out its own heights, one for each node.
  layOnLand(g, 'off');
  if (networkInView(view)) {
    g.at(network ? last : view.plan.farEdgeRow - 1, Layer.Flat);
    drawGroundNetwork(view);
  }
  g.onTop();
  prepareLand(view, g, first, last);
}

// Holds what is drawn on every frame of one row: the flat marks, as far as they
// are seen, and the objects near the player.
function holdNear(view: TerrainView, y: number) {
  const { plan, camX, camY } = view;
  if (isOpen(view, y)) return;
  const ahead = camY - y;
  const beyond = y < plan.farEdgeRow;
  const row = rowAt(plan, y);
  const cols = gridW();
  const depth = Phaser.Math.Clamp((ahead + 0.5) / DRAW_DISTANCE_TILES, 0, 1);
  const clip = laneClipAt(ahead + 0.5);
  const roadRunsOn = !view.gate || view.gate.next !== null;
  for (let x = Math.floor(camX - clip); x <= Math.ceil(camX + clip); x++) {
    if (isShore(plan, x, y)) continue;
    const inside = x >= 0 && x < cols;
    const tile = row[Math.min(cols - 1, Math.max(0, x))];
    if (inside && tile.kind === 'path' && !tile.planted && (!beyond || roadRunsOn)) continue;
    const own = tile.kind === 'path' ? offPathKindOf(tile.biome) : tile.kind;
    const contour = inside && !beyond ? (plan.contours[y]?.[x] ?? null) : null;
    drawAccent(borderKind(view, tile, own, x, y), contour, x, y, tile, depth, rowGround(view, tile.biome, y).haze, view, inside && tile.kind !== 'path' ? tile.regionTint : tile.marginTint);
  }
}

// Whether a map has the water of the coast. The mirror of World 10 can bring it there
// without World 6 being next to it.
const watered = new WeakMap<TerrainPlan, boolean>();
function hasCoastWater(plan: TerrainPlan): boolean {
  const has = watered.get(plan) ?? plan.tiles.some((row) => row.some((tile) => isSeaTint(tile.regionTint)));
  watered.set(plan, has);
  return has;
}

// How far ahead any flat mark of this world is drawn, in tiles.
function flatReach(view: TerrainView): number {
  let reach = 0;
  const kinds = [view.biome, BIOMES[view.world + 1], BIOMES[view.world - 1]].flatMap((biome) => (biome ? [offPathKindOf(biome)] : []));
  if (hasCoastWater(view.plan)) kinds.push('coast');
  for (const kind of kinds) {
    const { flat, flatFrom = 0 } = TERRAIN_MATERIALS[kind];
    if (flat && flatFrom < 1) reach = Math.max(reach, flatFrom ? (FOCAL / flatFrom - FOCAL) / TILE_SCALE : DRAW_DISTANCE_TILES);
  }
  return reach;
}

// The level land, drawn whole on every frame: all of the ground first, then what
// lies on it, then what stands on it.
function drawLevelLand(view: TerrainView) {
  let g = view.gfx;
  const { tiles, farEdgeRow, contours } = view.plan;
  const { wallTheme } = view.biome;
  beginGround(view, 0);
  layOnLand(g, 'ground');
  // A canyon lies open under the walkable plane: its rock is painted before the
  // road, and the impassable tiles leave it in view.
  const canyon = openRows(view) !== null;
  if (wallTheme === 'canyon') drawCanyonFloor(g, view, backdropTo(), CANVAS_H);
  const first = firstRow(view, MIN_LEVEL_ROW_PX);
  const rockRow = canyon ? firstRock(view, first) : NaN;
  const last = lastRow(view);

  // Farthest first, so every nearer row paints over it.
  for (let y = first; y <= last; y++) {
    if (y === rockRow) drawCanyonRock(view);
    // The canyon ends in the land of the worlds on its two sides.
    open = isOpen(view, y);
    if (y < farEdgeRow) {
      drawRowBeyond(view, y);
    } else {
      if (y === Math.max(first, farEdgeRow)) {
        drawEdgeTucks(view, tiles[y], y, contours[y]);
      }
      if (y < last) drawEdgeTucks(view, tiles[y + 1], y + 1, contours[y + 1]);
      drawRow(view, tiles[y], contours[y], y);
      drawRowBorders(view, view.plan.borders?.rows[y], tiles[y], y, 0);
    }
  }
  open = false;
  layOnLand(g, 'off');
  // The air over the ground, before anything that lies or stands on it: a flat
  // mark, a shadow and a tree each carry the air at their own distance.
  if (view.groundAir) {
    view.groundAir.lay(view);
    // What comes after the air goes over it.
    view = { ...view, gfx: view.standing };
    g = view.gfx;
  }
  drawPassAperture(g, view);
  drawFlats(g, Infinity);
  for (let y = first; y <= last; y++) for (const liquid of liquidsAt(view, y)) drawPoolRow(view, liquid, y);
  if (seaInView(view)) {
    const swells = drawSwells(view);
    for (let y = first; y <= last; y++) swells(y);
  }
  for (let i = 0; i < edgeCount; i++) drawEdge(view, edges[i]);
  if (networkInView(view)) drawGroundNetwork(view);
  // The Vortex Glacier's pits are each one vortex spanning every tile of
  // their disc -- a swirl assembled tile by tile would break at every seam --
  // so they are drawn whole over the finished ground, from the plan's own
  // list of surviving features.
  if (wallTheme === 'ice') drawVortices(view);
  drawStanding(view.standing, 0);
}

// Whether the impassable tiles of this row are left open.
let open = false;

function drawFlats(g: Phaser.GameObjects.Graphics, y: number) {
  for (; flatDone < flatCount && flatTiles[flatDone].gy < y; flatDone++) flatDraws[flatDone](g, flatTiles[flatDone]);
}

// One row of the grid: the runs of tiles of one plain ground as strips, the
// tiles on a boundary as their traced outlines, and the margin at either end.
function drawRow(view: TerrainView, row: TerrainTile[], traced: (TileContour | null)[] | undefined, y: number) {
  const { gfx: g, camX, camY } = view;
  const depthFar = camY - y + 0.5;
  const clip = laneClipAt(depthFar);
  const cols = gridW();
  const depth = Phaser.Math.Clamp(depthFar / DRAW_DISTANCE_TILES, 0, 1);
  drawMargin(view, row, y, 0);
  const from = Math.max(0, Math.ceil(camX - clip - 0.5));
  const to = Math.min(cols - 1, Math.floor(camX + clip + 0.5));
  for (let x = from; x <= to; x++) {
    const tile = row[x];
    const path = tile.kind === 'path';
    const contour = traced?.[x] ?? null;
    const end = contour ? x : plainRun(row, traced, x, to);
    if (path && tile.tintSteps && projectedRowPx(depthFar - 0.5) > TINT_STEPS_MIN_PX) {
      const rg = rowGround(view, tile.biome, y);
      for (const step of tile.tintSteps) {
        g.fillStyle(floorColor(tile, rg.path, step.share), 1);
        fillPolygon(g, projectContour(step.outline, camX, camY));
      }
    } else if (path || !open) {
      const [far, middle, near] = groundColors(view, tile, y, path, path ? null : tile.regionTint);
      if (contour) {
        g.fillStyle(middle, 1);
        if (far !== near) rampRow(view, y, far, near);
        fillPolygon(g, projectContour(contour.outline, camX, camY));
        ramp = null;
      } else fillRow(view, y, x, end, far, near);
    }
    if (contour && (path || !open)) drawGroundFade(view, contour, y, depth, path);
    if (path) {
      if (contour) holdEdge(contour, tile.biome, y, depth);
      if (depth <= detailEnd) for (let gx = x; gx <= end; gx++) if (row[gx].planted) drawAccent(offPathKindOf(tile.biome), contour, gx, y, row[gx], depth, rowGround(view, tile.biome, y).haze, view, tile.regionTint);
      if (GROUND_MOTIFS_ENABLED && depth < detailEnd) {
        for (let gx = x; gx <= end; gx++) if (row[gx].decorate) decorateTile(g, view.biome, accentTile(false, null, squareOf(view, gx, y), contour?.outline ?? null, gx, y, depth, rowGround(view, tile.biome, y).haze, view, tile.regionTint));
      }
    } else if (!open && depth <= detailEnd) {
      const { haze } = rowGround(view, tile.biome, y);
      for (let gx = x; gx <= end; gx++) {
        const t = row[gx];
        drawAccent(borderKind(view, t, t.kind as OffPathKind, gx, y), contour, gx, y, t, depth, haze, view, t.regionTint);
      }
    }
    x = end;
  }
}

// The last tile of the run of plain squares that starts at `x`: one ground, one
// tint and no boundary through it.
function plainRun(row: TerrainTile[], traced: (TileContour | null)[] | undefined, x: number, last: number): number {
  const first = row[x];
  if (first.tintSteps) return x;
  let end = x;
  while (end < last) {
    const next = row[end + 1];
    if (traced?.[end + 1] || next.tintSteps || next.kind !== first.kind || next.biome !== first.biome || next.regionTint !== first.regionTint || next.tintShare !== first.tintShare) break;
    end++;
  }
  return end;
}

const squareOf = (view: TerrainView, gx: number, y: number): ProjectedPoint[] => {
  const [lane, ahead] = [gx - view.camX, view.camY - y];
  return [projectStanding(lane - 0.5, ahead + 0.5), projectStanding(lane + 0.5, ahead + 0.5), projectStanding(lane + 0.5, ahead - 0.5), projectStanding(lane - 0.5, ahead - 0.5)];
};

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
let made: { gy: number; ramp: Ramp } | null = null;

function rampRow(view: TerrainView, gy: number, c0: number, c1: number) {
  if (!made || made.gy !== gy) {
    const ahead = view.camY - gy;
    made = { gy, ramp: { y0: projectStanding(0, ahead + 0.5).y, c0, y1: projectStanding(0, ahead - 0.5).y, c1 } };
  }
  ramp = made.ramp;
  ramp.c0 = c0;
  ramp.c1 = c1;
}

function fillPolygon(g: Phaser.GameObjects.Graphics, pts: TriangulatedPoints) {
  if (ramp) fillPolygonRamp(g, pts, ramp.y0, ramp.c0, ramp.y1, ramp.c1);
  else fillFlat(g, pts, true);
}

// The least height on screen at which a row's tint is painted in its own steps
// (TerrainTile.tintSteps) rather than as one colour.
const TINT_STEPS_MIN_PX = 8;

// How many rows behind the player's own the sweep still visits. The ground of
// a level row leaves the frame about a row and a half back; land that stands
// higher than the player, and the tallest thing that stands on a row, a Periodic
// Desert palm 2.4 tile-widths high, stay in it until the row is 2.7 back.
// Nothing on these rows is as far back as the camera's eye, so they are
// projected like all the others and end below the frame.
const PAST_CAMERA_ROWS = 3;
const PAST_CAMERA_TILES = 3.7;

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
// front of the camera's eye, so those triangles are a triangulation of the
// shape on screen too.
//
// A `strip`, the ground beyond a seam laid along it, can cross itself
// where its two offset edges meet at a tight turn, and then it has no
// triangulation that is exactly it (art/shapes.ts's triangulate says why). It
// keeps the triangulator's answer in tile space, so that the band does not
// change its shape as the camera moves.
interface ProjectedContour {
  points: ProjectedPoint[];
  // Null where there is no triangulation to give.
  tris: number[] | null;
}

const projected = new WeakMap<ContourPoint[], ProjectedContour>();

function projectContour(points: ContourPoint[], camX: number, camY: number, strip = false): TriangulatedPoints<ProjectedPoint> {
  let entry = projected.get(points);
  if (!entry) {
    const made = points.map(() => ({ x: 0, y: 0, scale: 0 }));
    const tris = points.length > 4 ? (triangulate(points) ?? (strip ? earcut(points) : null)) : null;
    entry = { points: tris ? Object.assign(made, { tris }) : made, tris };
    projected.set(points, entry);
  }
  const out = entry.points;
  for (let i = 0; i < points.length; i++) projectInto(out[i], points[i].x - camX, camY - points[i].y);
  return out;
}

// The columns past the grid's left and right edges, drawn wherever the camera
// stands close enough to an edge that the lane window reaches past it.
// They continue their row's edge tile -- same biome, same region tint,
// same terrain accent -- but always as impassable ground (an edge tile
// that is walkable floor continues as its biome's off-path terrain, never
// as more floor), so the world runs to the frame edge. What the boundary curve
// vacates inside the grid is covered by drawEdgeTucks. No contour work happens
// out here -- the real grid-edge boundary is already part of the traced contour
// (the trace treats out-of-grid as impassable), so the floor side keeps its
// usual curve, bank and rim. `row` supplies the terrain and `y` the depth, which
// the rows past the far edge separate. `reach` is how far the row's flat ground
// runs on past its near edge (drawRowBeyond says why its nearest row does).
function drawMargin(view: TerrainView, row: TerrainTile[], y: number, reach: number) {
  if (open) return;
  const depthFar = view.camY - y + 0.5;
  const clip = laneClipAt(depthFar);
  const cols = gridW();
  const depth = Phaser.Math.Clamp(depthFar / DRAW_DISTANCE_TILES, 0, 1);
  for (let side = 0; side < 2; side++) {
    const edge = row[side ? cols - 1 : 0];
    const from = side ? cols : Math.floor(view.camX - clip);
    const to = side ? Math.ceil(view.camX + clip) : -1;
    if (from > to) continue;
    const [far, , near] = groundColors(view, edge, y, false, edge.marginTint);
    fillRow(view, y, from, to, far, near, reach);
    if (depth > detailEnd) continue;
    const own = edge.kind !== 'path' ? edge.kind : offPathKindOf(edge.biome);
    const { haze } = rowGround(view, edge.biome, y);
    for (let gx = from; gx <= to; gx++) drawAccent(borderKind(view, edge, own, gx, y), null, gx, y, edge, depth, haze, view, edge.marginTint);
  }
}

// A row past the grid's far edge, drawn wherever the camera stands close
// enough to that edge that the draw distance reaches beyond it -- the depth
// counterpart of drawMargin, so the ground runs to the skyline. Each one repeats
// the far edge row (plan.ts's findFarEdgeRow) whole, terrain kind included, so
// the walkable path repeats with it and the road continues past the world's
// own end; the haze is what ends it. No contour, bank or floor motif out here:
// the far edge row's own contour already runs unbroken into these rows (see
// plan.ts's depthContinued).
//
// The nearest of these rows meets the far edge row, whose tiles are traced
// outlines while these are plain squares. The trace smooths the corners on
// the line between the two like any others, and a corner it has drawn toward
// the camera leaves a wedge that neither row's own shape covers. So the
// ground of that nearest row reaches MAX_OFFSET, the most a corner travels,
// under the far edge row, which then paints over all of it but the wedge.
//
// The repeated road runs on in both gate states. The far edge row *is* the
// pass throat, so repeating it repeats the pass: the road runs on to the
// horizon through the gate, and while the rival lives it runs on under the
// guard standing in it. The path between two worlds is always there to be
// seen; what the rival decides is whether it can be walked (tryMove refuses
// the throat row until the rival falls), not whether it exists. A world with no
// next world at all -- the Devouring Mirror -- has no road to run to, and once
// its pass is open it has no such rows either: what fills the gap is the sea
// (../sea.ts).
function drawRowBeyond(view: TerrainView, gy: number) {
  const { camX, camY, plan } = view;
  const edge = rowAt(plan, gy);
  const roadRunsOn = !view.gate || view.gate.next !== null;
  const reach = gy === plan.farEdgeRow - 1 ? MAX_OFFSET : 0;
  const depthFar = camY - gy + 0.5;
  const clip = laneClipAt(depthFar);
  const depth = Phaser.Math.Clamp(depthFar / DRAW_DISTANCE_TILES, 0, 1);
  drawMargin(view, edge, gy, reach);
  const from = Math.max(0, Math.ceil(camX - clip - 0.5));
  const to = Math.min(gridW() - 1, Math.floor(camX + clip + 0.5));
  for (let x = from; x <= to; x++) {
    const tile = edge[x];
    const path = tile.kind === 'path' && roadRunsOn;
    let end = x;
    while (end < to && edge[end + 1].kind === tile.kind && edge[end + 1].biome === tile.biome && edge[end + 1].regionTint === tile.regionTint && edge[end + 1].marginTint === tile.marginTint) end++;
    if (path || !open) {
      const [far, , near] = groundColors(view, tile, gy, path, tile.kind === 'path' ? tile.marginTint : tile.regionTint, 1);
      fillRow(view, gy, x, end, far, near, reach);
    }
    if (tile.kind !== 'path' && !open && depth <= detailEnd) {
      const { haze } = rowGround(view, tile.biome, gy);
      for (let gx = x; gx <= end; gx++) drawAccent(borderKind(view, edge[gx], tile.kind, gx, gy), null, gx, gy, edge[gx], depth, haze, view, tile.regionTint);
    }
    x = end;
  }
  drawRowBorders(view, roadRunsOn ? plan.borders?.besideRoad : plan.borders?.pastRoad, edge, gy, gy);
}

// How tall the row `ahead` tiles in front of the player's own is on screen.
function projectedRowPx(ahead: number): number {
  return projectStanding(0, ahead - 0.5).y - projectStanding(0, ahead + 0.5).y;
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
  if (open || !traced) return;
  const { gfx: g, camX, camY } = view;
  const [far, near] = [camY - y + 0.5, camY - y - 0.5];
  const clip = laneClipAt(far);
  const last = gridW() - 1;
  for (const x of [0, last]) {
    if (!traced[x]) continue;
    const laneL = (x === 0 ? -0.5 : last + 0.5 - MAX_OFFSET) - camX;
    const laneR = laneL + MAX_OFFSET;
    if (laneL > clip || laneR < -clip) continue;
    g.fillStyle(offPathColor(view, row[x].biome, row[x].marginTint, y, row[x].tintShare), 1);
    fillPolygon(g, [projectStanding(laneL, far), projectStanding(laneR, far), projectStanding(laneR, near), projectStanding(laneL, near)]);
  }
}

const NO_FILL: ProjectedPoint[] = [];

// The edge of the walkable ground: the side of the step down (bank.ts) and the
// light its lip catches. With no per-tile seam stroke, these two are what mark
// the boundary, so a run of same-kind tiles reads as one continuous region
// while the edge between regions stays sharp.
function drawEdge(view: TerrainView, { contour, biome, gy, depthRatio }: Edge) {
  const { gfx: g, camX, camY } = view;
  drawBank(g, view, contour, view.biome.wallTheme, gy);
  if (contour.rim.length === 0) return;
  g.lineStyle(1.5, blend(biome.path, 0xffffff, 0.45), CONTOUR_RIM_ALPHA * (1 - depthRatio / EDGE_MAX_DEPTH));
  for (const lip of contour.rim) {
    g.strokePoints(projectContour(lip, camX, camY), false);
  }
}

// How much of the ground beyond a seam shows on this side of it.
const GROUND_FADE_ALPHA = 0.34;

// The seam between two grounds, World 9's floor and a patch of another world's
// lying in it: along its own side of the seam each tile takes a part of the
// other's colour, so the two run into each other over a short step.
function drawGroundFade(view: TerrainView, contour: TileContour, gy: number, depthRatio: number, path: boolean) {
  if (depthRatio > EDGE_MAX_DEPTH) return;
  const alpha = GROUND_FADE_ALPHA * (1 - depthRatio / EDGE_MAX_DEPTH);
  for (const { points, x, y } of contour.fade) {
    const beyond = rowGround(view, view.plan.tiles[y][x].biome, gy);
    view.gfx.fillStyle(path ? beyond.path : beyond.ground, alpha);
    fillPolygon(view.gfx, projectContour(points, view.camX, view.camY, true));
  }
}

// Drawn on every frame, what stands on the land is most of the cost of a picture,
// and most of it is far away and small. Beyond this many tiles only some of it is
// drawn, fewer the farther off, about as many at every distance. Each comes out of the
// air over a row or two: how much of it there is, 0 to 1.
const ALL_STAND_TILES = 4.5;
const thinned = (gx: number, gy: number, ahead: number) => {
  if (ahead <= ALL_STAND_TILES) return 1;
  const share = ((varietyOf(gx, gy) >> 2) + 0.5) / (VARIETIES >> 2);
  return Math.min(1, Math.max(0, 5 * (ALL_STAND_TILES / ahead) ** 1.5 / share - 4));
};

// Hands one tile to its off-path material's own module (materials/): the flat
// part is held until the air lies over the ground, the standing part and its
// shadow until the liquids and the edges are down. The per-tile geometry both
// work from is derived here, once, and only for a material that draws something.
function drawAccent(kind: OffPathKind, contour: TileContour | null, gx: number, gy: number, of: TerrainTile, depth: number, haze: number, view: TerrainView, regionTint: number | null) {
  const { featureCore, feature } = of;
  const outline = contour?.outline ?? null;
  const { flat, standing, solid, flatOn, standsOn, flatFrom = 0 } = TERRAIN_MATERIALS[kind];
  if (standsOn && !standsOn(view, gx, gy, featureCore)) return;
  const ahead = view.camY - gy;
  const kept = reliefInView() !== null;
  const lies = flat && ahead > -PAST_CAMERA_ROWS && projectStanding(0, ahead).scale > flatFrom && !(kept && flatOn && !flatOn(gx, gy, featureCore, regionTint)) && !onDryLand(gx, gy);
  // What is far, or is a block, the graphics card has.
  const there = !standing || of.bare ? 0 : kept ? (solid || ahead > NEAR_TILES ? 0 : 1) : kind === 'palms' ? 1 : thinned(gx, gy, ahead);
  const stands = there > 0;
  if (!lies && !stands) return;
  // Only what lies on the tile reads its shape, and the ripples of the sea lie about its centre.
  const fill = !lies || (kind === 'coast' && isSeaTint(regionTint)) ? NO_FILL : contour ? projectContour(contour.outline, view.camX, view.camY).slice() : squareOf(view, gx, gy);
  const tile = accentTile(featureCore, feature, fill, outline, gx, gy, depth, haze, view, regionTint);
  tile.onRoad = of.planted;
  if (lies) {
    flatDraws[flatCount] = flat;
    flatTiles[flatCount++] = tile;
  }
  if (!stands) return;
  const detail = tile.detail * there;
  if (!outline && (!feature || of.planted)) {
    const k = varietyOf(gx, gy);
    holdStanding(kind, { ...tile, detail, gx: varietyX(k), gy: varietyY(k) });
  } else holdStanding(kind, there < 1 ? { ...tile, detail } : tile);
}

// The standing parts, held until the ground and what lies on it are down. A
// tree's crown reaches sideways and up over the tiles beside and beyond its own,
// whose ground painted after it would cut the crown along the tile's edge. The
// rows are swept farthest first, so the arrays are in that order as well. They
// are reused from frame to frame.
const standingKinds: OffPathKind[] = [];
const standingTiles: AccentTile[] = [];
let standingCount = 0;
let standingDone = 0;

function holdStanding(kind: OffPathKind, tile: AccentTile) {
  standingKinds[standingCount] = kind;
  standingTiles[standingCount++] = tile;
}

// What is held to stand, farthest first: the shadows on the ground, all of them,
// then the objects.
function drawStanding(over: Phaser.GameObjects.Graphics, drop: number) {
  if (standingDone === standingCount) return;
  const kept = reliefInView() !== null;
  // The land that the card keeps has the shadows in it. An object is moved by the
  // height under its foot.
  if (kept) layOnLand(over, 'off');
  else for (let i = standingDone; i < standingCount; i++) TERRAIN_MATERIALS[standingKinds[i]].cast?.(over, standingTiles[i]);
  setStandingOnLand(kept, drop);
  for (; standingDone < standingCount; standingDone++) TERRAIN_MATERIALS[standingKinds[standingDone]].standing?.(over, standingTiles[standingDone]);
  setStandingOnLand(false);
}

const flatDraws: AccentDraw[] = [];
const flatTiles: AccentTile[] = [];
let flatCount = 0;
let flatDone = 0;

interface Edge {
  contour: TileContour;
  biome: Biome;
  gy: number;
  depthRatio: number;
}
const edges: Edge[] = [];
let edgeCount = 0;

function holdEdge(contour: TileContour, biome: Biome, gy: number, depthRatio: number) {
  if (depthRatio > EDGE_MAX_DEPTH) return;
  const held = (edges[edgeCount++] ??= { contour, biome, gy, depthRatio });
  held.contour = contour;
  held.biome = biome;
  held.gy = gy;
  held.depthRatio = depthRatio;
}

// The per-tile geometry every accent and every decoration works from: the
// projected outline for a full-tile wash, the tile's centre and depth scale
// on screen, where it sits on the grid and on the ground plane under the
// camera, and the clock.
//
// The centre is the tile's own centre on the ground, projected with no clamp
// at the camera's plane (projection.ts's projectStanding), and the scale is
// the scale there. So a mark drawn about `cx`/`cy` lies on one ground point
// and leaves the frame by the bottom edge with the ground under it.
// The air at the depth last asked for, which a whole row shares.
let airDepth = NaN;
let airLength = 1;
let airHaze = 0;
let airFog = 0;
let airColor = 0;

function airOver(depth: number, haze: number, view: TerrainView) {
  const length = tileLengthInView();
  if (depth === airDepth && haze === airHaze && length === airLength) return;
  airDepth = depth;
  airLength = length;
  airHaze = haze;
  airFog = groundFog(depth);
  // Far off, the air is the colour the sky has on the skyline.
  airColor = blend(haze, skylineAir(view), Math.min(1, airFog * 1.1));
}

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
  airOver(depth, haze, view);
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
    windPhase: windPhase(gx, gy),
    dry: isDry(view, gx, gy),
    whole: view.whole,
    regionTint,
  };
}

// The detail pass fades over its last stretch rather than stopping dead, so
// no material ends on a line drawn across the middle distance.
const DETAIL_FADE_FROM = 0.72;

function detailFade(depth: number): number {
  return Phaser.Math.Clamp((detailEnd - depth) / (detailEnd * (1 - DETAIL_FADE_FROM)), 0, 1);
}

// The lit line between two bulk phases that touch (borders.ts).
function drawRowBorders(view: TerrainView, borders: PhaseBorder[] | undefined, row: TerrainTile[], gy: number, rowShift: number) {
  if (!borders?.length) return;
  drawPhaseBorders(view, borders, rowGround(view, row[0].biome, gy).path, rowShift);
}

