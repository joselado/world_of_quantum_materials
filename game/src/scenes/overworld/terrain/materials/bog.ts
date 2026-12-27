import Phaser from 'phaser';
import { blend } from '../../../../art/colors';
import { LANE_PX } from '../../../../art/perspective';
import { fillOval, fillPolygon, fillDot } from '../../../../art/shapes';
import { gridH, TILE_SCALE } from '../../projection';
import { standingAlpha, standingLayer, standingPoint } from '../standing';
import { reliefInView } from '../relief';
import type { AccentTile } from '../types';

// What is in the water of the Screened Lakes (world 8), besides the islets that
// lakes.ts stands in it: the local moments burning there, the player's
// reflection, the reeds and the mist.
//
// **The threat is the water, not the reeds.** Reeds are the Mean Fields'
// "you just would not walk there", and reusing that logic at world eight of
// ten would walk the escalation spine backwards. So the water is the hazard:
// it is the medium that screens whatever strays into it, which is Kondo
// screening and spinon confinement made into terrain rather than into a
// diagram.
//
// **Screening is drawn as itself.** A lone bright point in the water is a
// local moment, and the ring of small cool counter-lights gathering around it
// is the conduction sea's own carriers crowding in to cancel it -- the Kondo
// screening cloud. Near the entrance the moment still burns through its halo;
// deeper in the halo has closed and the point is out. That is also this
// world's escalation spine: further in is further screened.
//
// The shelf parts around a lake with a moment in it (world8.ts marks those
// tiles as feature cores), so the split and the screening are one picture --
// the path divides because something in the water is being put out.
const TILE_PX = TILE_SCALE * LANE_PX;

// How often a water tile carries a reed clump. Reeds cluster rather than
// carpet, which is what leaves open water between them to be a pool at all.
const REED_RATE = 0.5;

// How often a tile carries a surface glint. Sparser than the reeds: a still
// pool catches the light in patches, and a glint on every tile is a texture
// rather than a surface.
const GLINT_RATE = 0.3;

// How often open water holds a lone moment of its own, beyond the ones the
// generator places in the lakes that split the shelf. Rare: the marked ones carry the
// picture, and these are the world repeating it where the player is not
// being shown anything.
const AMBIENT_MOMENT_RATE = 0.012;

// How often the water shows the player's own crystal back at them -- rare,
// because it is a hint rather than a feature. This is the recognition seed:
// the first sign that the world contains things like the player, set
// immediately before the last world turns out to be built out of them. A
// suggestion rather than a mirror, per STYLE.md's cost rule -- a few soft
// shapes in the player's colour, wavering on the water.
const REFLECTION_RATE = 0.035;

// Where along the world the halos finish closing. Measured in "deepness",
// zero at the southern entrance row and one at the goal, so the screening
// runs with progress through the world rather than with the camera.
const SCREEN_FROM = 0.12;
const SCREEN_TO = 0.78;

function hash(gx: number, gy: number, salt: number): number {
  const s = Math.sin(gx * 41.7 + gy * 289.1 + salt * 13.3) * 43758.5453;
  return s - Math.floor(s);
}

function smoothstep(from: number, to: number, t: number): number {
  const u = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return u * u * (3 - 2 * u);
}

// The depth scale from which on the lights on the water are drawn.
export const WATER_LIGHTS_SCALE = 0.17;

export function drawBogAccent(g: Phaser.GameObjects.Graphics, tile: AccentTile) {
  const { s, gx, gy, depth, haze, now } = tile;
  // What lies on the water is too small to see far down the lakes, and comes in
  // over the next few rows.
  const detail = tile.detail * Math.min(1, (s - WATER_LIGHTS_SCALE) / 0.06);
  if (detail <= 0) return;
  if (detail !== tile.detail) tile = { ...tile, detail };
  const u = TILE_PX * s;
  const air = depth * 0.8;

  // The land that the graphics card keeps has the glints in it (index.ts), and
  // its own air for the mist.
  const kept = reliefInView() !== null;
  if (!kept) drawGlint(g, tile);

  if (hash(gx, gy, 11) < REFLECTION_RATE) drawReflection(g, tile, u, air);

  // The generator's own marked lakes first, then the scatter the rest of the
  // water carries.
  if (tile.featureCore || hash(gx, gy, 5) < AMBIENT_MOMENT_RATE) drawMoment(g, tile, u, air);

  if (kept) return;
  // The mist, lying on the water rather than through the air: near nothing at
  // the camera, where the water has to keep its own dark blue, and gathering
  // with distance.
  const drift = Math.sin(now / 2600 + gx * 0.5 + gy * 0.3);
  g.fillStyle(blend(0xd8b4c8, haze, 0.35), (0.02 + 0.1 * depth + 0.02 * drift) * detail);
  fillPolygon(g, tile.fill);
}

// Whether a tile's water has more on it than a glint.
export const hasWaterLight = (gx: number, gy: number, core: boolean) => core || hash(gx, gy, 5) < AMBIENT_MOMENT_RATE || hash(gx, gy, 11) < REFLECTION_RATE;

// A glint lying flat on the surface: without one the water is a matte
// fill and reads as ground rather than as a medium something could sink into.
// Horizontal, always, because a still water surface has no other direction.
// Thrown along the tile, so it lies on a ground point of its own
// (standing.ts's standingPoint), held on the tile's own water.
export function drawGlint(g: Phaser.GameObjects.Graphics, tile: AccentTile) {
  const { gx, gy, haze } = tile;
  if (tile.dry || hash(gx, gy, 17) >= GLINT_RATE) return;
  const jy = (hash(gx, gy, 19) - 0.5) * 0.5;
  const at = standingPoint(tile, 0, jy, 0.3);
  const w = TILE_PX * at.scale;
  g.lineStyle(1, blend(0xf0b6b4, haze, tile.depth * 0.8), 0.4 * tile.detail);
  g.lineBetween(at.x - 0.3 * w, at.y, at.x + 0.28 * w, at.y);
}

// The screening cloud. The moment is a bright cold point; the counter-lights
// are a ring of smaller, dimmer ones that draw inward and brighten as the
// halo shuts, until between them there is nothing left burning.
const HALO_LIGHTS = 6;

function drawMoment(g: Phaser.GameObjects.Graphics, tile: AccentTile, u: number, air: number) {
  const { cx, cy, gx, gy, haze, detail, now } = tile;
  // Deepness, with a little per-moment jitter so the world does not close its
  // halos along one line drawn straight across the map.
  const deep = 1 - gy / (gridH() - 1) + (hash(gx, gy, 23) - 0.5) * 0.12;
  const shut = smoothstep(SCREEN_FROM, SCREEN_TO, deep);
  const burn = 1 - shut;
  const pulse = 0.75 + 0.25 * Math.sin(now / 1300 + gx * 0.7);

  if (burn > 0.02) {
    // What the moment throws onto the water around it, which is the half the
    // halo is visibly taking away. Two nested washes rather than one: a
    // single flat ellipse has an edge, and light on water does not.
    g.fillStyle(blend(0xdff0e0, haze, air), 0.07 * burn * detail);
    fillOval(g, cx, cy, 0.7 * u, 0.4 * u);
    fillOval(g, cx, cy, 0.4 * u, 0.24 * u);
    g.fillStyle(blend(0xeaf8ec, haze, air * 0.5), 0.85 * burn * pulse * detail);
    fillDot(g, cx, cy, 0.085 * u);
    // Its image in the water under it.
    g.fillStyle(blend(0xeaf8ec, haze, air), 0.3 * burn * pulse * detail);
    fillOval(g, cx, cy + 0.2 * u, 0.07 * u, 0.24 * u);
  }

  // The counter-lights: out wide and faint while the moment still burns, in
  // close and solid once it is gone.
  const radius = (0.46 - 0.2 * shut) * u;
  g.fillStyle(blend(0x8fb4c8, haze, air), (0.2 + 0.45 * shut) * detail);
  for (let i = 0; i < HALO_LIGHTS; i++) {
    const a = (i * Math.PI * 2) / HALO_LIGHTS + gx * 0.4 + gy * 0.2;
    fillDot(g, cx + Math.cos(a) * radius, cy + Math.sin(a) * radius * 0.6, (0.035 + 0.02 * shut) * u);
  }
}

// A reflection, not a mirror: three soft shapes in the player's own colour,
// broken apart and sliding against each other the way a shape on moving water
// does. Drowned into the same air as everything else out here, and gone with
// the rest of the detail before the horizon.
function drawReflection(g: Phaser.GameObjects.Graphics, tile: AccentTile, u: number, air: number) {
  const { cx, cy, gx, playerColor, haze, detail, now } = tile;
  const tint = blend(playerColor, haze, 0.35 + air * 0.5);
  for (let i = 0; i < 3; i++) {
    const waver = Math.sin(now / 900 + gx * 0.6 + i * 2.1);
    const w = (0.34 - i * 0.07) * u;
    const h = (0.09 - i * 0.015) * u;
    g.fillStyle(tint, (0.3 - i * 0.07) * detail);
    fillOval(g, cx + waver * 0.05 * u, cy + (i - 1) * 0.13 * u, w, h);
  }
}

// A clump of stalks leaning off one another, darker than both the water they
// stand in and the mist they stand through.
const REED_STALKS = 5;
// Below this much detail left, the clump is a smudge and only its two tallest
// stalks survive the haze, so the rest cost strokes to change nothing.
const REED_SILHOUETTE_DETAIL = 0.45;

// The reeds are part of the lakes' standing draw, painted after all of the
// water and its mist, so they stand out of the mist instead of under it.
// Stalks only -- a reed is a line, and the clump is what reads, so nothing
// here is tessellated.
export function drawBogReeds(ground: Phaser.GameObjects.Graphics, tile: AccentTile) {
  const { gx, gy, depth, haze, detail } = tile;
  if (detail <= 0 || hash(gx, gy, 3) >= REED_RATE) return;
  const air = depth * 0.8;
  const stalks = detail < REED_SILHOUETTE_DETAIL ? 2 : REED_STALKS;
  // Jittered off the tile centre in both axes: clumps pinned to row centres
  // read as planted rows rather than as wild growth. The clump's root is one
  // point of its tile's ground, and the stalks are sized by that point's
  // distance (terrain/standing.ts).
  const jx = hash(gx, gy, 21) - 0.5;
  const jy = hash(gx, gy, 22);
  // The clump spreads 0.35 of a tile to either side of its root, all of it
  // over the tile's own water.
  const foot = standingPoint(tile, jx * 0.8, (jy - 0.5) * 0.8, 0.35);
  const root = foot.x;
  const base = foot.y;
  const u = TILE_PX * foot.scale;
  // The layer handed in, or the layer over the player's crystal for a clump
  // that stands in front of it.
  const g = standingLayer(ground, foot, 0.5 * u, base - 0.85 * u);
  if (!g) return;
  g.lineStyle(1.2, blend(0x0d120e, haze, air), 0.85 * detail * standingAlpha);
  // The whole clump as one path. Every stalk is the same stroke, and the reeds
  // are the most numerous stroke in the game, so one path per clump rather
  // than one per stalk cuts the stroke calls to a fifth for the same drawing.
  g.beginPath();
  for (let i = 0; i < stalks; i++) {
    const off = (hash(gx, gy, 30 + i) - 0.5) * 0.7 * u;
    const height = (0.4 + hash(gx, gy, 40 + i) * 0.45) * u;
    const lean = (hash(gx, gy, 50 + i) - 0.5) * 0.3 * u;
    g.moveTo(root + off, base);
    g.lineTo(root + off + lean, base - height);
  }
  g.strokePath();
}
