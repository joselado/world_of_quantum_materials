import Phaser from 'phaser';
import { blend } from '../../art/colors';
import { BIOMES, getBiome } from '../../art/biomes';
import type { Biome } from '../../art/biomes';
import { FOCAL, HORIZON_Y, CANVAS_W, CANVAS_H, LANE_PX } from '../../art/perspective';
import { drawCloud } from '../../art/clouds';
import type { CloudShape } from '../../art/clouds';
import { DISTANT_SKIES, OVERHEAD_SKIES } from '../../art/horizons';
import { drawQumatuomiOverlook, QUMATUOMI_NATIVE_H, QUMATUOMI_NATIVE_W } from '../../art/qumatuomiMap';
import type { OverlookRow } from '../../art/qumatuomiMap';
import { STARS_FROM_WORLD, drawStarNetwork } from '../../art/stars';
import { CAMERA_BACK_TILES, DRAW_DISTANCE_TILES, SKYLINE_Y, TILE_SCALE, laneClipAt, projectBelow, projectTile } from './projection';
import { FOG_CLOSE, groundFog } from './terrain/color';
import { reliefInView, riseAt } from './terrain/relief';
import { skyFoot } from '../../art/skyPainting';
import { addNextSky, addSky } from './farLand';
import type { WorldLook } from '../../ultraquantum';

// The depth, as a share of the draw distance, where the road last reads clearly
// through the ground's own fog. The opening of a pass is measured there
// (APERTURE_DEPTH).
const HORIZON_BAND_FROM = FOG_CLOSE * 0.65;
// From which share of the route the next world's air comes into this one's, and
// how much of it has arrived at the pass itself. Under 1, so the world keeps
// some of its own air even there; the fog goes with depth, so it recolors the
// distance and leaves the ground underfoot alone.
const HAZE_INHERIT_FROM = 0.55;
const HAZE_INHERIT_MAX = 0.8;
// What hazeTarget needs to resolve a biome's haze: which world the player is
// in, how much of the next world's air has arrived (forwardHazeBlend), and a
// per-frame memo keyed by a biome's own fog color -- the blend factor only
// changes between frames, and world 9's defect patches put several biomes on
// screen at once.
export interface HazeView {
  world: number;
  hazeBlend: number;
  hazeCache: Map<number, number>;
  // The light of an ultraquantum world (src/ultraquantum/look.ts), null in any other.
  // What is drawn on the CPU then takes `held` for its air, a colour that the look
  // turns into the air of the frame together with all the others.
  look?: WorldLook | null;
}

// This world's forward pass, as everything drawing it needs to see it: where
// the throat sits on the grid and in the camera's lane space, how wide its
// walkable aperture is, whether its guard has fallen, and the world beyond.
// One record, read by the light through the pass (drawPassAperture) and by the
// repeated road (terrain/paint.ts), so the two cannot disagree about where the
// way is or what lies beyond it.
export interface GateView {
  /** The throat's grid row -- the northernmost walkable row of the corridor. */
  row: number;
  /** The throat's lane offset from the camera, in tiles. */
  lane: number;
  /** Half the throat's walkable width, in tiles. */
  halfTiles: number;
  /** Whether this world's rival has fallen. */
  open: boolean;
  /** Whether a door of light stands behind the open pass (the end of the ultraquantum road). */
  intoLight?: boolean;
  /**
   * How much of the light through an open pass is shown, 0 far from it to 1
   * near it (passReveal). The road running on through the pass and the next
   * world's land and sky are not part of it: they are there in both gate
   * states.
   */
  reveal: number;
  /**
   * The world on the other side, shut gate or open, or null in the last
   * world, which has none. The light through the gap waits on `open` and
   * `reveal`; this only says there is a world, which is what the repeated road
   * needs to know.
   */
  next: Biome | null;
}

// The same, plus the scene's own biome, which is what the whole-screen washes
// (as opposed to the per-tile fills) haze toward, the scene clock, which
// drives what moves on the skyline (the Storm Flats' arc-flashes, the Broken
// Coast's aurora), and this world's forward pass.
export interface AtmosphereView extends HazeView {
  biome: Biome;
  now: number;
  // How far along the route the camera is, 0 at the entrance and 1 at the pass
  // (routeShare): what the horizon follows.
  ahead: number;
  gate: GateView | null;
  // The worlds the player has walked, in the order they walked them, for the
  // route traced across the Qumatuomi map below the Devouring Mirror's cliff.
  route: number[];
  // Set only where the world ends at a cliff rather than running on: the
  // Devouring Mirror, once The Adapted has fallen. `lipDepth` is the edge's own
  // depth from the camera in tiles and `lipY` the screen y that projects to:
  // the far edge of the last row of ground, past which there is only the drop.
  // `lane` is the goal column as a lane offset from the camera, which is the
  // axis the land below is centred on: measured from the camera rather than the
  // frame, it holds still against the ground when the player walks along the
  // edge instead of sliding with them.
  overlook: { lipY: number; lipDepth: number; lane: number } | null;
}

// The static backdrop, painted once per world entry (art/skyPainting.ts): the
// sky with its sun and clouds, and over its lower part the next world's, which
// is returned for the walk to bring in (farLand.ts's addHorizon).
// Everything that follows the moving fog target is painted per frame instead
// (drawSkyLife). The Winding Borders' clouds race, so they are objects of
// their own.
export function drawSky(scene: Phaser.Scene, world: number, biome: Biome, look: WorldLook | null = null): Phaser.GameObjects.Image | null {
  addSky(scene, world, biome, look);
  const next = addNextSky(scene, world, look);
  if (biome.cloudDrift > 0) for (const [x, y, shape, scale] of SKY_CLOUDS) addCloud(scene, x, y, shape, scale, biome, look?.skyTop);
  return next;
}

const SKY_CLOUDS: [number, number, CloudShape, number][] = [
  [330, 22, 'wisp', 1.1],
  [470, 44, 'tower', 1.35],
  [640, 82, 'puff', 0.8],
  [190, 74, 'bank', 0.95],
  [742, 30, 'heap', 1.1],
];

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

// A cloud is drawn at the origin and positioned by the object's own
// transform, so a drifting world can move it without redrawing anything.
// The Winding Borders are the world this exists for: wind racing overhead while
// the ground beneath stays perfectly still is that world's horror, and it
// only lands if the sky is visibly the only thing moving.
function addCloud(scene: Phaser.Scene, x: number, y: number, shape: CloudShape, scale: number, biome: Biome, skyTop = biome.skyTop) {
  const g = scene.add.graphics();
  drawCloud(g, 0, 0, shape, scale, skyTop);
  g.setPosition(x, y);
  const drift = biome.cloudDrift * scale;
  if (drift <= 0) return;

  // Out past the right edge from wherever it was placed, then every pass
  // after that comes back in from beyond the left edge and crosses the whole
  // sky, so a cloud never appears out of nothing mid-sky.
  const leftX = -70;
  const rightX = CANVAS_W + 70;
  scene.tweens.add({
    targets: g,
    x: rightX,
    duration: (Math.max(0, rightX - x) / drift) * 1000,
    onComplete: () => {
      scene.tweens.add({
        targets: g,
        x: { from: leftX, to: rightX },
        duration: ((rightX - leftX) / drift) * 1000,
        repeat: -1,
      });
    },
  });
}

// What the distance hazes toward: a biome's own fog color, carried toward
// the next world's fog as the player nears the gate, so the air ahead
// becomes the next world's air. Every haze in the scene reads this, so the
// ground's fog and everything drawn in it always agree on where the
// atmosphere is going.
export function hazeTarget(view: HazeView, biome: Biome): number {
  if (view.look) return view.look.held;
  if (view.hazeBlend <= 0) return biome.fogTarget;
  const cached = view.hazeCache.get(biome.fogTarget);
  if (cached != null) return cached;
  const next = getBiome(view.world + 1).fogTarget;
  const mixed = blend(biome.fogTarget, next, view.hazeBlend);
  view.hazeCache.set(biome.fogTarget, mixed);
  return mixed;
}

// How far along the route the camera is, from the entrance row to the goal row.
export function routeShare(camY: number, startRow: number, goalRow: number): number {
  return Phaser.Math.Clamp(1 - (camY - goalRow) / Math.max(1, startRow - goalRow), 0, 1);
}

// How much of the next world's air has arrived. It comes over the last third of
// the route, together with that world's land and sky (farLand.ts's
// addHorizon), and whether the guardian at the pass still stands makes no
// difference to it: the guardian closes the road and not the view. World 10 has
// no next world and keeps its own air the whole way.
export function forwardHazeBlend(world: number, ahead: number): number {
  if (!BIOMES[world + 1]) return 0;
  return smoothstep(Phaser.Math.Clamp((ahead - HAZE_INHERIT_FROM) / (1 - HAZE_INHERIT_FROM), 0, 1)) * HAZE_INHERIT_MAX;
}

// The colour of the air on the skyline: the foot of this world's sky, going over
// to the foot of the next one's. The mist, the ground's fog and everything that
// stands far off end in it, so land and sky meet in one colour all the way.
export function skylineAir(view: HazeView): number {
  if (view.look) return view.look.held;
  const own = skyFoot(view.world);
  return view.hazeBlend > 0 ? blend(own, skyFoot(view.world + 1), view.hazeBlend) : own;
}

// How much of the light through an open pass is shown, from the camera's
// distance to the goal row: nothing from further than REVEAL_FROM_TILES, all
// of it from REVEAL_FULL_TILES in, and a fade between. An open pass is not a beacon seen from the whole world; it
// is something the player comes upon.
const REVEAL_FROM_TILES = 12;
const REVEAL_FULL_TILES = 6;
export function passReveal(gateOpen: boolean, camY: number, goalRow: number): number {
  if (!gateOpen) return 0;
  const rows = camY - goalRow;
  return Phaser.Math.Clamp((REVEAL_FROM_TILES - rows) / (REVEAL_FROM_TILES - REVEAL_FULL_TILES), 0, 1);
}

// What lives in the sky, in a layer of its own behind the landmarks
// (farLand.ts's addHorizon): the stars, and the motifs of the next world and of
// this one.
export function drawSkyLife(g: Phaser.GameObjects.Graphics, view: AtmosphereView) {
  g.clear();
  const target = hazeTarget(view, view.biome);
  const line = skylineOf(view);
  drawStarNetwork({ g, world: view.world, horizonY: line, target, now: view.now, out: view.world === STARS_FROM_WORLD ? smoothstep(Phaser.Math.Clamp((view.ahead - 0.45) / 0.5, 0, 1)) : 1 });
  drawSkyMotifs(g, view);
}

export function drawSkyMotifs(g: Phaser.GameObjects.Graphics, view: AtmosphereView) {
  const target = hazeTarget(view, view.biome);
  const line = skylineOf(view);
  if (BIOMES[view.world + 1] && view.ahead > 0.6) DISTANT_SKIES[view.world + 1]?.({ g, horizonY: line, target, now: view.now });
  OVERHEAD_SKIES[view.world]?.({ g, horizonY: line, target, now: view.now });
}

// The far edge of a world that ends at a cliff, from the camera. The lip is the
// far edge of the goal row, which is the last row that is drawn there.
export function overlookAt(camX: number, camY: number, goal: { x: number; y: number }): NonNullable<AtmosphereView['overlook']> {
  const lipDepth = camY - goal.y + 0.5;
  return { lipY: projectTile(0, lipDepth).y, lipDepth, lane: goal.x - camX };
}

// The mist on the skyline, over the feet of the landmarks behind it and under
// all of the land, drawn into worldGfx before the ground: a hill that stands
// over the skyline stands in front of it. The air over the ground itself is in
// the ground's own colours (terrain/ground.ts).
export function drawSkylineMist(g: Phaser.GameObjects.Graphics, view: AtmosphereView) {
  const target = hazeTarget(view, view.biome);
  const line = skylineOf(view);
  const mist = view.overlook ? target : skylineAir(view);
  fillVerticalFade(g, () => mist, line - SKY_MIST_H, SKY_MIST_H, (t) => SKY_MIST * smoothstep(t) + (1 - SKY_MIST) * smoothstep(Math.max(0, (t - 0.66) / 0.34)));
  // The ground's first rows lie a little lower where the player stands on a rise.
  if (!view.overlook) {
    g.fillStyle(mist, 1);
    g.fillRect(0, line, CANVAS_W, MIST_UNDER_LINE);
  }
}

// The mist that stands on the skyline, and how high it reaches. It is thin above
// and closes over the last third, so the foot of the far land goes out of sight
// in it and there is no line where the ground takes over.
const SKY_MIST_H = 64;
const SKY_MIST = 0.5;
const MIST_UNDER_LINE = 16;

// Where the land ends and the sky begins. The Devouring Mirror's cliff looks
// out over a plane that runs to the projection's own horizon.
function skylineOf(view: AtmosphereView): number {
  return view.overlook ? HORIZON_Y : SKYLINE_Y;
}

// The air over level ground, for the renderer that cannot give it to the ground
// vertex by vertex (terrain/ground.ts). On a plane a row of the screen is one
// distance, so the air over it is one ramp down the screen: its colour and how
// much of it there is, at a height.
function airRamp(view: AtmosphereView, shown = false) {
  const target = shown && view.look ? view.look.haze : hazeTarget(view, view.biome);
  const top = view.overlook ? Math.max(HORIZON_Y, view.overlook.lipY) : SKYLINE_Y;
  // On the skyline the ground's air is the sky's own foot, so the two meet in
  // one colour.
  const foot = shown && view.look ? view.look.air : view.overlook ? target : skylineAir(view);
  const at = (y: number): [number, number] => {
    const scale = (y - HORIZON_Y) / (CANVAS_H - HORIZON_Y);
    const depth = scale > 0 ? (FOCAL / scale - FOCAL) / TILE_SCALE - CAMERA_BACK_TILES : DRAW_DISTANCE_TILES;
    return [blend(foot, target, smoothstep(Math.min(1, (y - top) / 130))), groundFog(Math.min(1, Math.max(0, depth / DRAW_DISTANCE_TILES)))];
  };
  return { top, at, key: `${top},${foot},${target}` };
}

// The same air as fills of a drawing, for one that is drawn once.
const GROUND_FOG_BANDS = 40;
export function drawGroundFog(g: Phaser.GameObjects.Graphics, view: AtmosphereView) {
  const { top, at } = airRamp(view);
  // Closer together near the skyline, where the distance runs fastest.
  let y0 = top;
  for (let i = 1; i <= GROUND_FOG_BANDS; i++) {
    const y1 = top + (CANVAS_H - top) * Math.pow(i / GROUND_FOG_BANDS, 1.8);
    const [[c0, a0], [c1, a1]] = [at(y0), at(y1)];
    g.fillGradientStyle(c0, c0, c1, c1, a0, a0, a1, a1);
    g.fillRect(0, y0, CANVAS_W, y1 - y0);
    y0 = y1;
  }
}

// And as a picture one pixel wide, laid across the frame, for one that is drawn on
// every frame: it is painted again only when the air changes its colour.
export interface GroundAir {
  lay(view: AtmosphereView): void;
}
export function addGroundAir(scene: Phaser.Scene): GroundAir {
  const key = 'ground-air';
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const texture = scene.textures.createCanvas(key, 1, CANVAS_H)!;
  const image = scene.add.image(0, 0, key).setOrigin(0, 0).setScale(CANVAS_W, 1);
  image.once(Phaser.GameObjects.Events.DESTROY, () => scene.textures.exists(key) && scene.textures.remove(key));
  let laid = '';
  return {
    lay(view) {
      const { top, at, key: now } = airRamp(view, true);
      if (now === laid) return;
      laid = now;
      const ctx = texture.context;
      ctx.clearRect(0, 0, 1, CANVAS_H);
      for (let y = Math.floor(top); y < CANVAS_H; y++) {
        const [c, a] = at(Math.max(top, y + 0.5));
        ctx.fillStyle = `rgba(${c >> 16},${(c >> 8) & 255},${c & 255},${a})`;
        ctx.fillRect(0, y, 1, 1);
      }
      texture.refresh();
    },
  };
}

// What lies past the edge of a world that ends at one (WORLDS.md section 4's
// "The Qumatuomi map below"): a plane far below the cliff, and the country
// standing on it. Painted into a layer of its own *under* the terrain, so the
// cliff the player stands on is in front of it exactly the way it is in front
// of anything else lower than itself -- nothing here is clipped to the lip, the
// ground simply covers it -- and it goes into the same air as everything else.

// How far below the ground plane that plane lies, in tiles. This is what makes
// the land a place rather than a backdrop. Something this far down moves
// against the cliff edge as the camera moves, and much more slowly than the
// edge does: from back along the road the lip hides the country altogether,
// its far coast rises over the lip on the walk up, and at the edge the whole
// of it lies open with a strip of the plane between it and the rock.
const OVERLOOK_DROP_TILES = 8;
// Where the land lies on that plane and how big it is: its near coast this
// many tiles past the lip, and this many tiles of ground per native map px.
// Together with the drop they are set so that from the edge the near coast
// clears the lip with room for the wall and its reflection under it, and the
// country fills most of the width of the frame.
const OVERLOOK_NEAR_TILES = 10.3;
const OVERLOOK_TILES_PER_NATIVE = 0.135;
// The plane itself: the fog colour where it meets the horizon, running down to
// something much deeper under the cliff, where the sightline goes steeply down
// into it instead of along it.
const OVERLOOK_DEEP = 0x07040f;
const OVERLOOK_DEEP_MIX = 0.72;
// The graticule ruled across the plane: lines of constant depth and constant
// lane, a fixed number of tiles apart and tied to the land's own position. A
// bare plane of one colour has no distance in it; lines that converge on the
// vanishing point and close up toward the horizon are what say it is a floor,
// how far down it is, and that the land is standing on it.
const OVERLOOK_GRID_TILES = 4;
const OVERLOOK_GRID_COLOR = 0xb9a8f0;
const OVERLOOK_GRID_ALPHA = 0.13;
// Closer together than this on screen and the parallels stop being lines and
// become a tone, so they fade out over the last few px before it.
const OVERLOOK_GRID_MIN_PX = 3;
// How dark the plane runs directly beyond the lip, and over how many pixels.
// The ground the player is standing on has to visibly stop having anything
// under it, or what is beyond simply looks like more of the road.
const DROP_SHADE = 0x000000;
const DROP_ALPHA = 0.5;
const DROP_FRACTION = 0.2;
const DROP_MAX_H = 46;

// The lowest the edge of the land lies on screen. It goes up and down with the
// land (terrain/relief.ts), and the plane has to be there wherever it dips.
function lowestLip({ lipY, lipDepth }: { lipY: number; lipDepth: number }, drop: number): number {
  if (!reliefInView()) return lipY;
  const clip = laneClipAt(lipDepth);
  let low = lipY;
  for (let lane = -clip; lane <= clip; lane += 0.5) {
    const p = projectTile(lane, lipDepth);
    low = Math.max(low, p.y - riseAt(lane, lipDepth, p.scale, drop));
  }
  return Math.min(CANVAS_H, low + 2);
}

/**
 * Paints the plane below the cliff and the land on it, and returns the outline
 * a tap on the land is tested against, in screen px: the hull of its coast as
 * far as the cliff leaves it in view, so a tap in a bay counts as a tap on the
 * country around it. Null while none of the land is in view. `drop` is how far
 * the land beside the road lies under it.
 */
export function drawOverlook(g: Phaser.GameObjects.Graphics, view: AtmosphereView, drop: number): { x: number; y: number }[] | null {
  if (!view.overlook) return null;
  const { lipY, lipDepth, lane } = view.overlook;
  if (lipY <= HORIZON_Y) return null;
  const target = hazeTarget(view, view.biome);

  // The plane, from the horizon line down to the lip (and a little under it,
  // where the terrain layer covers the join). Abutting bands, each one colour.
  const span = CANVAS_H - HORIZON_Y;
  const bandH = 3;
  const foot = lowestLip(view.overlook, drop);
  for (let y = HORIZON_Y; y < foot + bandH; y += bandH) {
    const t = Math.min(1, (y - HORIZON_Y) / span);
    g.fillStyle(blend(target, OVERLOOK_DEEP, OVERLOOK_DEEP_MIX * Math.pow(t, 0.75)), 1);
    g.fillRect(0, y, CANVAS_W, bandH);
  }

  // Parallels: rows of the plane a fixed number of tiles apart, counted from
  // the land's own near coast so the land sits on the grid rather than across
  // it. Walked outward until they close up.
  const grid = blend(target, OVERLOOK_GRID_COLOR, 0.7);
  const nearCoast = lipDepth + OVERLOOK_NEAR_TILES;
  const parallelY = (k: number) => projectBelow(0, nearCoast + k * OVERLOOK_GRID_TILES, OVERLOOK_DROP_TILES).y;
  for (let k = -Math.floor(OVERLOOK_NEAR_TILES / OVERLOOK_GRID_TILES); k < 80; k++) {
    const y = parallelY(k);
    const gap = y - parallelY(k + 1);
    if (gap < OVERLOOK_GRID_MIN_PX) break;
    if (y > foot) continue;
    g.lineStyle(1, grid, OVERLOOK_GRID_ALPHA * Math.min(1, (gap - OVERLOOK_GRID_MIN_PX) / 14));
    g.lineBetween(0, y, CANVAS_W, y);
  }
  // Meridians: lines of constant lane, which on a plane all run to the
  // vanishing point. Counted from the land's own axis, for the same reason.
  const reach = Math.ceil(laneClipAt(DRAW_DISTANCE_TILES * 4) / OVERLOOK_GRID_TILES);
  const first = Math.round(-lane / OVERLOOK_GRID_TILES);
  g.lineStyle(1, grid, OVERLOOK_GRID_ALPHA * 0.8);
  for (let m = first - reach; m <= first + reach; m++) {
    const l = lane + m * OVERLOOK_GRID_TILES;
    const far = projectBelow(l, lipDepth + DRAW_DISTANCE_TILES * 12, OVERLOOK_DROP_TILES);
    const near = projectBelow(l, lipDepth + OVERLOOK_NEAR_TILES * 0.5, OVERLOOK_DROP_TILES);
    g.lineBetween(far.x, far.y, near.x, near.y);
  }

  // The land: each of its rows is a row of the plane (raised by the land's own
  // relief), at the depth its place on the map puts it and centred on the goal
  // column's lane.
  const s = OVERLOOK_TILES_PER_NATIVE;
  const row = (ny: number, nz: number): OverlookRow => {
    const p = projectBelow(lane, nearCoast + (QUMATUOMI_NATIVE_H - ny) * s, OVERLOOK_DROP_TILES - nz * s);
    const sx = s * TILE_SCALE * LANE_PX * p.scale;
    return { y: p.y, x0: p.x - (QUMATUOMI_NATIVE_W / 2) * sx, sx };
  };
  // Skipped while the lip still hides its far coast: nothing of it is in view.
  const inView = row(0, 0).y < lipY;
  const coast = inView ? drawQumatuomiOverlook(g, { row, target, route: view.route }) : null;

  // The dark under the lip, over the plane and whatever of the land reaches
  // that far: what is nearest the foot of a cliff is deepest in its shade.
  // Abutting rows, so no two share a scanline and double-blend.
  const dropH = Math.min(DROP_MAX_H, (lipY - HORIZON_Y) * DROP_FRACTION) + foot - lipY;
  const rows = Math.max(4, Math.round(dropH / 2));
  for (let i = 0; i < rows; i++) {
    const y0 = Math.round(foot - dropH + (i / rows) * dropH);
    const y1 = Math.round(foot - dropH + ((i + 1) / rows) * dropH);
    if (y1 <= y0 || y0 < HORIZON_Y) continue;
    g.fillStyle(DROP_SHADE, DROP_ALPHA * Math.pow((i + 1) / rows, 1.8));
    g.fillRect(0, y0, CANVAS_W, y1 - y0);
  }

  const seen = coast ? clipAbove(coast, lipY) : null;
  return seen ? convexHull(seen) : null;
}

// Andrew's monotone chain.
function convexHull(pts: { x: number; y: number }[]): { x: number; y: number }[] {
  const sorted = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  const turn = (o: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list: { x: number; y: number }[]) => {
    const out: { x: number; y: number }[] = [];
    for (const p of list) {
      while (out.length >= 2 && turn(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    out.pop();
    return out;
  };
  return half(sorted).concat(half(sorted.reverse()));
}

// The part of a closed outline that lies above screen row `maxY`: what is left
// of the coast once the cliff in front of it has cut the rest off. One pass of
// Sutherland-Hodgman against a single horizontal edge.
function clipAbove(pts: { x: number; y: number }[], maxY: number): { x: number; y: number }[] | null {
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const aIn = a.y <= maxY;
    const bIn = b.y <= maxY;
    if (aIn) out.push({ x: a.x, y: a.y });
    if (aIn !== bIn) out.push({ x: a.x + ((b.x - a.x) * (maxY - a.y)) / (b.y - a.y), y: maxY });
  }
  return out.length >= 3 ? out : null;
}

// How far above the skyline the opening reaches. Only a sliver of the far
// world's sky is drawn up there: a tall shape standing out of the line reads as
// a beam of light rather than as a gap.
const APERTURE_H = 10;
// The depth the opening's base and width are both taken at, which is where the
// road last *reads*. The fog takes the deepest rows well before the terrain
// sweep stops, so an opening anchored on the last row drawn hangs above a road
// the player can no longer see -- and a gap the road does not visibly run into
// is a beam. Taking the width here too means the base matches the road's own
// width there exactly, since both are the same three tiles at the same depth.
export const APERTURE_DEPTH = DRAW_DISTANCE_TILES * HORIZON_BAND_FROM;
// What sits inside the opening is the far world itself, split at the skyline: its low sky above, its walkable ground below. An opening filled with
// one flat glow is a lamp; an opening with a horizon in it is a place.
//
// Painted as abutting rows, each exactly as tall as its own step so no two
// ever share a scanline (the trap fillVerticalFade's comment describes). Rows
// are what let the strength fall to nothing at both ends: strongest at the
// skyline, where the sightline through the gap is longest, and gone by
// the top and again well before the road below is still clearly this world's.
// So the opening has no edge anywhere, and spills onto the road rather than
// standing on it as a slab.
const APERTURE_ROWS = 48;
const APERTURE_PEAK = 0.5;
// How far the view through the gap is carried into the live fog target. It is
// scenery seen at the limit of the draw distance, so it obeys the same
// atmosphere as everything else out there -- an unhazed one would read as an
// interface element cut into the sky.
const APERTURE_DROWN = 0.35;

// The light through the doorway: once a world's rival has fallen, the pass
// clears and what stands at the end of the road is the next world's own
// palette -- the brightest thing on screen in the early worlds and the most
// wrongly-coloured in the late ones. Diegetic, because what shows through the
// gap is the destination itself.
//
// Nothing at all is drawn while the gate is shut: the guard standing in the gap
// says it, and the light is what beating it wins. The next world's land stands
// on the skyline in both states.
// An open one is drawn at the gate's `reveal`, so the light through the gap
// comes up as the player nears it rather than standing at the end of the
// road from anywhere in the world.
export function drawPassAperture(g: Phaser.GameObjects.Graphics, view: AtmosphereView) {
  const target = hazeTarget(view, view.biome);
  const gate = view.gate;
  if (!gate?.open || !gate.next || gate.reveal <= 0) return;

  // The road converges toward the vanishing point, so the opening sits where
  // this world's own corridor runs out rather than dead centre of the frame.
  const cx = projectTile(gate.lane, DRAW_DISTANCE_TILES).x;
  const p = projectTile(0, APERTURE_DEPTH);
  const halfW = gate.halfTiles * TILE_SCALE * LANE_PX * p.scale;
  const foot = p.y;
  const top = SKYLINE_Y - APERTURE_H;
  // The far world's own sky and ground, read straight off the neighbour's
  // entry and never off this world's -- what makes the opening read is that
  // the palette inside it is foreign. Both drowned into the live fog target.
  const sky = view.look ? target : blend(gate.next.skyBottom, target, APERTURE_DROWN);
  const ground = view.look ? target : blend(gate.next.path, target, APERTURE_DROWN);
  const rowH = (foot - top) / APERTURE_ROWS;
  // Where the skyline falls as a fraction of the whole opening. The two
  // planes are one plane -- the world through the gap stands on the same
  // ground this one does -- so it shares this world's skyline.
  const splitT = (SKYLINE_Y - top) / (foot - top);

  for (let i = 0; i < APERTURE_ROWS; i++) {
    const t = i / APERTURE_ROWS;
    const y = top + i * rowH;
    // The road's own convergence: below the line the gap is as wide as the
    // throat is at the depth that row sits at, so the opening *is* the far end
    // of the road rather than a shape standing on it. Floored so the sliver of
    // sky above the line is still a slot rather than a point.
    const w = halfW * Math.max(0.14, (t - splitT) / (1 - splitT));
    const strength = t < splitT ? t / splitT : Math.pow(1 - (t - splitT) / (1 - splitT), 1.4);
    g.fillStyle(t < splitT ? sky : ground, APERTURE_PEAK * strength * gate.reveal);
    g.fillRect(cx - w, y, w * 2, rowH);
  }
}

// A vertical alpha ramp, painted as a few abutting gradient bands between the
// colors `colorAt` gives at each band's two edges. The bands must not overlap:
// two translucent rects sharing a scanline blend twice there, which draws a
// bright line at every seam -- invisible while the color is close to what lies
// under it, and stripes across the sky as soon as it is not.
//
// How tall one band of a vertical fade is. A band interpolates linearly where
// the ramp it stands in may curve, and that error falls with the square of the
// band count -- ten pixels holds it near a thousandth of an alpha step on the
// steepest ramp here, which is well under what a screen can show.
const FADE_BAND_PX = 10;

function fillVerticalFade(
  g: Phaser.GameObjects.Graphics,
  colorAt: (y: number) => number,
  top: number,
  height: number,
  alphaAt: (t: number) => number
) {
  // Painted as a handful of gradient bands rather than a row of flat ones.
  // Phaser interpolates both colour and alpha across a rect's corners, so one
  // band covering ten scanlines carries the ramp ten flat rows would spell out
  // one at a time, for a tenth of the calls, in a pass that is repainted every
  // frame in every world.
  //
  // Bands still abut exactly rather than overlapping: two translucent rects
  // sharing a scanline blend twice there and draw a bright line at every seam.
  const bands = Math.max(1, Math.min(Math.round(height), Math.ceil(height / FADE_BAND_PX)));
  for (let i = 0; i < bands; i++) {
    const t0 = i / bands;
    const t1 = (i + 1) / bands;
    const y0 = top + t0 * height;
    const y1 = top + t1 * height;
    // The ramp still arrives at alphaAt(1) exactly on the last band's lower
    // edge. A fade that has to arrive opaque (the sky blend meeting the
    // horizon line) otherwise stops short and leaves a sliver of un-hazed sky
    // against fully-hazed mist -- a hairline seam at precisely the join this
    // pass exists to remove.
    const cTop = colorAt(y0);
    const cBot = colorAt(y1);
    g.fillGradientStyle(cTop, cTop, cBot, cBot, alphaAt(t0), alphaAt(t0), alphaAt(t1), alphaAt(t1));
    g.fillRect(0, y0, CANVAS_W, y1 - y0);
  }
}

