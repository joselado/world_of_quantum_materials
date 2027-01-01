import Phaser from 'phaser';
import { blend } from '../../art/colors';
import { BIOMES, getBiome } from '../../art/biomes';
import type { Biome } from '../../art/biomes';
import { FOCAL, HORIZON_Y, CANVAS_W, CANVAS_H, LANE_PX } from '../../art/perspective';
import { drawCloud } from '../../art/clouds';
import type { CloudShape } from '../../art/clouds';
import { DISTANT_SKIES } from '../../art/horizons';
import { STARS_FROM_WORLD, drawStarNetwork } from '../../art/stars';
import { CAMERA_BACK_TILES, DRAW_DISTANCE_TILES, SKYLINE_Y, TILE_SCALE, frame, laneClipAt, projectTile } from './projection';
import { FOG_CLOSE, groundFog } from './terrain/color';
import { reliefInView, riseAt } from './terrain/relief';
import { skyFoot } from '../../art/skyPainting';
import { drawnByWebGL } from '../../art/shapes';
import { SKY, addNextSky, addSky } from './farLand';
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
// drives what moves on the skyline (the Storm Flats' arc-flashes), and this world's forward pass.
export interface AtmosphereView extends HazeView {
  biome: Biome;
  now: number;
  // A land without cracks has no storm either (terrain/types.ts's TerrainView).
  whole?: boolean;
  // How far along the route the camera is, 0 at the entrance and 1 at the pass
  // (routeShare): what the horizon follows.
  ahead: number;
  gate: GateView | null;
  // Set only where the land breaks off rather than running on: the end of the original
  // World 10, behind the place with the map. `lipDepth` is the edge's own depth from the
  // camera in tiles and `lipY` the screen y that projects to, past which there is only the
  // dark. `lane` is the middle of that place as a lane from the camera.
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
  if (biome.cloudDrift > 0) scene.add.container(0, 0, SKY_CLOUDS.map(([x, y, shape, scale]) => addCloud(scene, x, y, shape, scale, biome, look?.skyTop, look?.cloudLight))).setName(SKY);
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
function addCloud(scene: Phaser.Scene, x: number, y: number, shape: CloudShape, scale: number, biome: Biome, skyTop = biome.skyTop, light?: number) {
  const g = scene.add.graphics();
  drawCloud(g, 0, 0, shape, scale, skyTop, light);
  g.setPosition(x, y);
  const drift = biome.cloudDrift * scale;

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
  return g;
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
// (farLand.ts's addHorizon): the stars, and the motif of the next world.
export function drawSkyLife(g: Phaser.GameObjects.Graphics, view: AtmosphereView) {
  const target = hazeTarget(view, view.biome);
  const line = skylineOf(view);
  drawStarNetwork({ g, world: view.world, horizonY: line, target, now: view.now, out: view.world === STARS_FROM_WORLD ? smoothstep(Phaser.Math.Clamp((view.ahead - 0.45) / 0.5, 0, 1)) : 1 });
  drawSkyMotifs(g, view);
}

export function drawSkyMotifs(g: Phaser.GameObjects.Graphics, view: AtmosphereView) {
  const target = hazeTarget(view, view.biome);
  const line = skylineOf(view);
  if (BIOMES[view.world + 1] && view.ahead > 0.6 && !view.whole) DISTANT_SKIES[view.world + 1]?.({ g, horizonY: line, target, now: view.now });
}

// The edge of a land that breaks off, from the camera. The lip is the far side of its last
// row, which is the last one that is drawn there.
export function overlookAt(camX: number, camY: number, edge: { x: number; y: number }): NonNullable<AtmosphereView['overlook']> {
  const lipDepth = camY - edge.y + 0.5;
  return { lipY: projectTile(0, lipDepth).y, lipDepth, lane: edge.x - camX };
}

// The mist on the skyline, behind all of the country: a hill that stands over the
// skyline stands in front of it. The air over the ground itself is in
// the ground's own colours (terrain/ground.ts). `over` is for the level land under
// Canvas, where it lies over the feet of the landmarks and clears toward the rows.
export function drawSkylineMist(g: Phaser.GameObjects.Graphics, view: AtmosphereView, over = false) {
  const target = hazeTarget(view, view.biome);
  const line = skylineOf(view);
  const mist = view.overlook ? target : skylineAir(view);
  fillVerticalFade(g, () => mist, line - SKY_MIST_H, SKY_MIST_H, (t) => SKY_MIST * smoothstep(t) + (1 - SKY_MIST) * smoothstep(Math.max(0, (t - 0.66) / 0.34)));
  // The far end of the land lies a little lower where the player stands on a rise.
  if (!view.overlook) {
    g.fillStyle(mist, 1);
    g.fillRect(frame.x0, line, frame.x1 - frame.x0, MIST_UNDER_LINE);
  }
  if (over) fillVerticalFade(g, () => mist, line + MIST_UNDER_LINE, MIST_CLEARS, (t) => 1 - smoothstep(t));
}

// The mist that stands on the skyline, and how high it reaches. It is thin above
// and closes over the last third, so there is no line where the land takes over from
// the sky.
const SKY_MIST_H = 64;
const SKY_MIST = 0.5;
export const MIST_UNDER_LINE = 16;
const MIST_CLEARS = 28;

// Where the land ends and the sky begins. Past the edge of a land that breaks off the dark
// reaches up to the projection's own horizon.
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
    return [blend(foot, target, smoothstep(Math.min(1, (y - top) / 130))), groundFog(depth / DRAW_DISTANCE_TILES)];
  };
  return { top, at, key: `${top},${foot},${target}` };
}

// A picture of it one pixel wide, laid across the frame. It is painted again only when
// the air changes its colour.
export interface GroundAir {
  lay(view: AtmosphereView): void;
}
export function addGroundAir(scene: Phaser.Scene, key = 'ground-air'): GroundAir {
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

// What lies past the edge of a world that ends at one (WORLDS.md section 4's "The end of
// the road"): nothing but the dark, from the colour of the air at the horizon down to black
// under the edge. It is painted in a layer of its own *under* the terrain, so the edge
// stands in front of it.
const DARK = 0x05030b;
const DARK_MIX = 0.92;

// The lowest the edge of the land lies on screen. It goes up and down with the
// land (terrain/relief.ts), and the dark has to be there wherever it dips.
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

// Paints the dark. `drop` is how far the land beside the road lies under it.
export function drawOverlook(g: Phaser.GameObjects.Graphics, view: AtmosphereView, drop: number) {
  if (!view.overlook || view.overlook.lipY <= HORIZON_Y) return;
  const target = hazeTarget(view, view.biome);
  const foot = lowestLip(view.overlook, drop);
  // Abutting bands, each one colour, so no two share a scanline.
  const bandH = 3;
  const deep = Math.max(60, Math.min(160, foot - HORIZON_Y));
  for (let y = HORIZON_Y; y < foot + bandH; y += bandH) {
    g.fillStyle(blend(target, DARK, DARK_MIX * smoothstep(Math.min(1, (y - HORIZON_Y) / deep))), 1);
    g.fillRect(frame.x0, y, frame.x1 - frame.x0, bandH);
  }
}

// The depth at which the light at the end of the road ends toward the player, which is
// where the road last *reads*: the fog takes the deepest rows well before the terrain
// sweep stops. Its size is taken from the road's own width there.
export const APERTURE_DEPTH = DRAW_DISTANCE_TILES * HORIZON_BAND_FROM;
// It is one soft glow around the point where the road goes into the skyline, a fan of
// triangles whose strength falls to nothing at its rim on every side. Whatever has an
// edge there, or is darker than the air behind it, reads as a thing that stands at the
// end of the road, a tower or a beam. Over the skyline it is only as tall as APERTURE_H.
const APERTURE_H = 14;
const APERTURE_WIDE = 2.6;
const APERTURE_PEAK = 0.62;
// How far the far world's sky has gone into the air of this one.
const APERTURE_DROWN = 0.35;
// The strength from the middle to the rim, as rings of the fan.
const APERTURE_RINGS = [[0, 1], [0.48, 0.4], [1, 0]] as const;
const APERTURE_SIDES = 16;
// Its triangles, three times across, down and strength each.
const APERTURE_FAN = APERTURE_RINGS.slice(1).flatMap(([r1, s1], n) => {
  const [r0, s0] = APERTURE_RINGS[n];
  return Array.from({ length: APERTURE_SIDES }, (_, i) => {
    const at = (r: number, s: number, side: number) => [r * Math.cos((2 * Math.PI * side) / APERTURE_SIDES), r * Math.sin((2 * Math.PI * side) / APERTURE_SIDES), s];
    const [a, b, c, d] = [at(r0, s0, i), at(r0, s0, i + 1), at(r1, s1, i + 1), at(r1, s1, i)];
    return r0 > 0 ? [[...a, ...c, ...d], [...a, ...b, ...c]] : [[...a, ...c, ...d]];
  }).flat();
});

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

  // The road converges toward the vanishing point, so the light sits where this
  // world's own corridor runs out rather than dead centre of the frame.
  const cx = projectTile(gate.lane, DRAW_DISTANCE_TILES).x;
  const p = projectTile(0, APERTURE_DEPTH);
  const rx = APERTURE_WIDE * gate.halfTiles * TILE_SCALE * LANE_PX * p.scale;
  const down = p.y - SKYLINE_Y;
  // The far world's own low sky, laid over the air of this one so that it never takes
  // light away: each of the three colours is the brighter of the two.
  const air = skylineAir(view);
  const light = view.look ? target : brighter(air, blend(gate.next.skyBottom, air, APERTURE_DROWN));
  const peak = APERTURE_PEAK * gate.reveal;
  // The Canvas renderer has no gradients.
  const smooth = drawnByWebGL(g);
  const y = (dy: number) => SKYLINE_Y + dy * (dy < 0 ? APERTURE_H : down);
  for (const [x0, y0, s0, x1, y1, s1, x2, y2, s2] of APERTURE_FAN) {
    if (smooth) g.fillGradientStyle(light, light, light, light, peak * s0, peak * s1, peak * s2);
    else g.fillStyle(light, (peak * (s0 + s1 + s2)) / 3);
    g.fillTriangle(cx + x0 * rx, y(y0), cx + x1 * rx, y(y1), cx + x2 * rx, y(y2));
  }
}

function brighter(a: number, b: number): number {
  return Math.max(a & 0xff0000, b & 0xff0000) | Math.max(a & 0xff00, b & 0xff00) | Math.max(a & 0xff, b & 0xff);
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
    g.fillRect(frame.x0, y0, frame.x1 - frame.x0, y1 - y0);
  }
}

