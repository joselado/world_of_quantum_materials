import Phaser from 'phaser';
import { getBiome } from './biomes';
import { blend, hashSeed, seededRandom } from './colors';
import { displayScale, repaintWhenSharper } from './displayScale';
import { FINLAND_COAST, FINLAND_COAST_COARSE, FINLAND_ISLANDS, FINLAND_LAKES } from './finland';
import { addPaintedTexture } from './paintedTexture';
import { keepPicture } from './keptPictures';
import { NATIVE_H, NATIVE_W, paintCountry, rgb, worldsAt, WORLD_POSITIONS, type CountryLook } from './qumatuomiPaint';
import { fillDot } from './shapes';

// The world map of the game: Finland (a Suomi/"Qumatuomi" pun), with its real
// coast and lakes (art/finland.ts), lying on its side so that north is the
// left edge, and every part of it the ground of one of the ten worlds
// (art/qumatuomiPaint.ts). Deliberately has no idea who its caller is: it
// doesn't read scene.game.registry, doesn't know about Bloch/travel costs/
// guardian panels, and wires no interactivity of its own. A caller places the
// returned container wherever it likes and reads the returned marker list to
// attach its own click handling later.
//
// The same country has two builds, and they stay separate. `buildQumatuomiMap`
// is the panel one: the painting, with markers, in a container to click.
// `drawQumatuomiOverlook` is the land below World 10's cliff: the same country
// drawn straight into a Graphics as a slab standing on the plane down there, in
// the world's own perspective.
// Sharing the land is the point: it is what lets a player
// recognise the country below the cliff as the map they have been reading in
// Bloch's panel all game. The overlook therefore takes its colours from the
// panel's own painting, and both draw the same landmarks (`drawLandmarks`).
// What is not shared is the markers and the road between them: those belong to
// a panel.

type Pair = [number, number];
const pairs = (ring: number[]): Pair[] => Array.from({ length: ring.length / 2 }, (_, i) => [ring[2 * i], ring[2 * i + 1]]);
const COAST = pairs(FINLAND_COAST);
const COAST_COARSE = pairs(FINLAND_COAST_COARSE);
// An island as a disc of its own size, where the land is drawn small or often.
const SKERRIES = FINLAND_ISLANDS.map((ring) => {
  const pts = pairs(ring);
  let area = 0;
  pts.forEach(([x, y], i) => {
    const [u, v] = pts[(i + 1) % pts.length];
    area += (x * v - u * y) / 2;
  });
  const mean = (k: 0 | 1) => pts.reduce((sum, p) => sum + p[k], 0) / pts.length;
  return { x: mean(0), y: mean(1), r: Math.sqrt(Math.abs(area) / Math.PI) };
});

const LAND_STROKE = 0x101a30;
const UNDISCOVERED_FILL = 0x33394a;
const UNDISCOVERED_STROKE = 0x565f78;
const ROAD = 0xfff3d0;

function insideRing(pts: Pair[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

type ToScreen = (nx: number, ny: number) => { x: number; y: number };

// A colour transform a caller can put between the map's own palette and the
// ink that reaches the Graphics. The panel build hands its colours through
// untouched; the overlook (below) carries every one of them into the live fog
// by how far away it lies, which is what puts the land past the cliff in the
// same air as everything else in the frame.
type Tint = (color: number) => number;
const NO_TINT: Tint = (c) => c;

// What a landmark is drawn with: a Graphics, or the canvas of a painting.
interface Ink {
  fillStyle(color: number, alpha?: number): unknown;
  lineStyle(width: number, color: number, alpha?: number): unknown;
  lineBetween(x1: number, y1: number, x2: number, y2: number): unknown;
  fillTriangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number): unknown;
  fillRect(x: number, y: number, w: number, h: number): unknown;
}
class CanvasInk implements Ink {
  constructor(private ctx: CanvasRenderingContext2D) {
    ctx.lineCap = 'round';
  }
  private css = (color: number, alpha: number) => `rgba(${rgb(color).join()},${alpha})`;
  fillStyle(color: number, alpha = 1) {
    this.ctx.fillStyle = this.css(color, alpha);
  }
  lineStyle(width: number, color: number, alpha = 1) {
    this.ctx.lineWidth = width;
    this.ctx.strokeStyle = this.css(color, alpha);
  }
  lineBetween(x1: number, y1: number, x2: number, y2: number) {
    this.ctx.beginPath();
    this.ctx.moveTo(x1, y1);
    this.ctx.lineTo(x2, y2);
    this.ctx.stroke();
  }
  fillTriangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number) {
    this.ctx.beginPath();
    this.ctx.moveTo(x0, y0);
    this.ctx.lineTo(x1, y1);
    this.ctx.lineTo(x2, y2);
    this.ctx.fill();
  }
  fillRect(x: number, y: number, w: number, h: number) {
    this.ctx.fillRect(x, y, w, h);
  }
  dot(x: number, y: number, r: number) {
    this.ctx.beginPath();
    this.ctx.arc(x, y, r, 0, 2 * Math.PI);
    this.ctx.fill();
  }
}
const dotOf = (g: Ink, x: number, y: number, r: number) => (g instanceof CanvasInk ? g.dot(x, y, r) : fillDot(g as Phaser.GameObjects.Graphics, x, y, r));

// --- Landmarks -------------------------------------------------------------

// What stands up from the ground of a world, drawn on the map the way an old
// atlas draws a few trees for a forest and a cone for a volcano: crowns in the
// Mean Fields, palms of the Stone Lattice, a boulder of the Winding Borders,
// a strike over the Storm Flats, a serac, rocks on the Broken Coast, an arch of
// the canyon, spruces by the lakes, a volcano, a node of the network.
function drawLandmark(g: Ink, world: number, p: { x: number; y: number }, s: number, tint: Tint) {
  const fill = (color: number, alpha = 1) => g.fillStyle(tint(color), alpha);
  const line = (width: number, color: number, alpha = 1) => g.lineStyle(Math.max(0.6, width * s), tint(color), alpha);
  const tri = (a: number, b: number, c: number, d: number, e: number, f: number) => g.fillTriangle(p.x + a * s, p.y + b * s, p.x + c * s, p.y + d * s, p.x + e * s, p.y + f * s);
  const box = (x: number, y: number, w: number, h: number) => g.fillRect(p.x + x * s, p.y + y * s, w * s, h * s);
  switch (world) {
    case 1:
      for (const [x, y, r] of [[-1.5, 0.2, 1.2], [1.3, 0.4, 1.1], [0, -0.9, 1.4]]) {
        fill(0x143a1e);
        dotOf(g, p.x + x * s, p.y + (y + 0.35) * s, r * s);
        fill(0x4f9a4c);
        dotOf(g, p.x + x * s, p.y + y * s, r * 0.85 * s);
      }
      return;
    case 2:
      for (const x of [-1.9, 1.1]) {
        line(0.45, 0x5a3826);
        g.lineBetween(p.x + x * s, p.y + 2 * s, p.x + (x + 0.2) * s, p.y - 1.1 * s);
        for (const side of [-1, 1]) {
          line(0.5, side < 0 ? 0x3f6b35 : 0x7d9d45);
          g.lineBetween(p.x + (x + 0.2) * s, p.y - 1.1 * s, p.x + (x + 0.2 + side * 0.9) * s, p.y - 1.9 * s);
          g.lineBetween(p.x + (x + 0.2 + side * 0.9) * s, p.y - 1.9 * s, p.x + (x + 0.2 + side * 1.5) * s, p.y - 1 * s);
          g.lineBetween(p.x + (x + 0.2) * s, p.y - 1.1 * s, p.x + (x + 0.2 + side * 1.1) * s, p.y - 0.4 * s);
        }
      }
      return;
    case 3:
      fill(0x262e33);
      tri(-1.9, 1.3, 2.3, 1.3, 0.7, -1.7);
      fill(0xc9c6b4);
      tri(-1.9, 1.3, 0.5, 1.3, 0.3, -1.7);
      return;
    case 4:
      line(0.6, 0xe6efff);
      g.lineBetween(p.x + 0.9 * s, p.y - 3.2 * s, p.x - 0.6 * s, p.y - 0.4 * s);
      g.lineBetween(p.x - 0.6 * s, p.y - 0.4 * s, p.x + 0.8 * s, p.y - 0.7 * s);
      g.lineBetween(p.x + 0.8 * s, p.y - 0.7 * s, p.x - 0.5 * s, p.y + 2.2 * s);
      return;
    case 5:
      fill(0x4d7f95);
      tri(-0.2, -2.4, 2, 1.4, -0.2, 1.4);
      fill(0xffffff);
      tri(-0.2, -2.4, -0.2, 1.4, -1.9, 1.4);
      return;
    case 6:
      fill(0x14181c);
      tri(-2.1, 1.1, 2.2, 1.1, 0.4, -1.4);
      fill(0xa3aab2);
      tri(-2.1, 1.1, -0.1, 1.1, 0.4, -1.4);
      return;
    case 7:
      fill(0x43241b);
      for (const x of [-1.5, 1.1]) box(x, -1, 1, 2.8);
      box(-1.9, -1.7, 4.4, 1);
      fill(0xf2c98c);
      for (const x of [-1.8, 0.8]) box(x, -1, 0.9, 2.7);
      box(-2.2, -1.9, 4.4, 0.9);
      return;
    case 8:
      fill(0x142019);
      for (const [x, h] of [[-1.4, 2.8], [0.1, 3.9], [1.5, 2.6]]) tri(x - 0.8, 1.4, x + 0.8, 1.4, x, 1.4 - h);
      return;
    case 9:
      fill(0x1c0b0a);
      tri(-3, 1.7, 3, 1.7, 0, -2.4);
      fill(0x5a2a22);
      tri(-3, 1.7, -0.4, 1.7, 0, -2.4);
      line(0.6, 0xffb050);
      g.lineBetween(p.x - 0.5 * s, p.y - 1.7 * s, p.x + 0.5 * s, p.y - 1.7 * s);
      g.lineBetween(p.x + 0.1 * s, p.y - 1.7 * s, p.x + 0.9 * s, p.y + 0.5 * s);
      return;
    case 10:
      fill(0xcdb8ff, 0.3);
      dotOf(g, p.x, p.y, 1.9 * s);
      fill(0xf4ecff);
      dotOf(g, p.x, p.y, 0.8 * s);
  }
}

// Where they stand: scattered once for good, well inside the ground of their
// own world, apart from each other, on dry land and clear of the markers.
const LANDMARK_GAP = 8;
const LANDMARK_SCALE = 0.85;
let landmarks: { world: number; x: number; y: number }[] | null = null;
function landmarkPlaces() {
  if (landmarks) return landmarks;
  const lakes = FINLAND_LAKES.map(pairs);
  const rand = seededRandom(hashSeed('qumatuomi-landmarks'));
  const placed: { world: number; x: number; y: number }[] = [];
  for (let i = 0; i < 900; i++) {
    const x = rand() * NATIVE_W;
    const y = rand() * NATIVE_H;
    if (placed.some((m) => Math.hypot(m.x - x, m.y - y) < LANDMARK_GAP)) continue;
    if (Object.values(WORLD_POSITIONS).some((m) => Math.hypot(m.x - x, m.y - y) < 6.5)) continue;
    if (![[-3, -3], [3, -3], [3, 2], [-3, 2]].every(([dx, dy]) => insideRing(COAST, x + dx, y + dy))) continue;
    if (lakes.some((ring) => insideRing(ring, x, y))) continue;
    const [most] = worldsAt(x, y);
    if (most.share < 0.85) continue;
    placed.push({ world: most.world, x, y });
  }
  return (landmarks = placed.sort((a, b) => a.y - b.y));
}

function drawLandmarks(
  g: Ink,
  discovered: Set<number>,
  toScreen: ToScreen,
  look: (ny: number, world: number) => { scale: number; tint: Tint }
) {
  for (const m of landmarkPlaces()) {
    if (!discovered.has(m.world)) continue;
    const { scale, tint } = look(m.y, m.world);
    drawLandmark(g, m.world, toScreen(m.x, m.y), scale * LANDMARK_SCALE, tint);
  }
}

export interface QumatuomiWorldMarker {
  world: number;
  marker: Phaser.GameObjects.Shape;
}

export interface QumatuomiMapBuild {
  container: Phaser.GameObjects.Container;
  markers: QumatuomiWorldMarker[];
  /** Actual rendered width/height in px -- uniform scale-to-fit means these are usually smaller than the requested budget on one axis. */
  width: number;
  height: number;
}

export interface QumatuomiMapOptions {
  /** Target width budget in px -- the silhouette is scaled uniformly (never stretched) to fit within width x height. */
  width: number;
  /** Target height budget in px. */
  height: number;
  /** World numbers (1-10) that currently count as discovered; every other world renders shrouded. */
  discoveredWorlds: Set<number> | number[];
  /** Leave the ten world markers out, for a caller that puts its own there. */
  unmarked?: boolean;
  /** Another light over the same country (art/qumatuomiPaint.ts). */
  look?: CountryLook;
}

const inkOf = ([r, g, b]: number[]) => (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
const tintOf = (look: CountryLook | undefined, world: number): Tint => (look ? (c) => inkOf(look.land(world, ...rgb(c))) : NO_TINT);

// A picture painted for the display's scale (`res` texels to a pixel) and
// shown at `w` by `h`. Of those nothing shows any more the last few are kept
// within a scene, so that a panel opened again finds its map painted, and from
// one scene to the next as many as art/keptPictures.ts has room for.
const KEPT = 6;
const paintings = new Map<string, { users: number; used: number }>();
let clock = 0;

function picture(scene: Phaser.Scene, name: string, w: number, h: number, paint: (ctx: CanvasRenderingContext2D, res: number) => void): Phaser.GameObjects.Image {
  const { textures } = scene;
  const image = scene.add.image(0, 0, '__DEFAULT');
  let shown: { users: number; used: number } | undefined;
  const show = () => {
    const res = Math.max(1, Math.ceil(displayScale() - 1e-6));
    const key = `${name}-${res}`;
    keepPicture(key, key);
    if (!textures.exists(key)) {
      addPaintedTexture(textures, key, Math.ceil(w * res), Math.ceil(h * res), (ctx) => paint(ctx, res));
      paintings.set(key, { users: 0, used: 0 });
    }
    if (shown) shown.users--;
    shown = paintings.get(key)!;
    shown.users++;
    shown.used = ++clock;
    image.setTexture(key).setDisplaySize(w, h);
    const idle = [...paintings].filter(([, p]) => p.users === 0).sort((a, b) => b[1].used - a[1].used);
    for (const [old] of idle.slice(KEPT)) {
      paintings.delete(old);
      if (textures.exists(old)) textures.remove(old);
    }
  };
  show();
  repaintWhenSharper(image, show);
  image.once(Phaser.GameObjects.Events.DESTROY, () => shown!.users--);
  return image;
}

/**
 * Builds the Qumatuomi map -- the painted country with one small circle marker
 * per world (1-10) in that world's own colour and the road between the ones
 * met, everything else lying under mist. Returns a container (positioned with
 * its own local origin at the middle of the map, so the caller can
 * `setPosition` it anywhere), the actual rendered width/height (uniform
 * scale-to-fit means these are often smaller than the requested budget on one
 * axis), and the individual marker shapes, each tagged with
 * `setData('world', n)`, so a caller can attach its own click handling/
 * tooltips/travel logic -- this module wires none of that itself.
 */
export function buildQumatuomiMap(scene: Phaser.Scene, opts: QumatuomiMapOptions): QumatuomiMapBuild {
  const { look } = opts;
  const discovered = opts.discoveredWorlds instanceof Set ? opts.discoveredWorlds : new Set(opts.discoveredWorlds);
  const scale = Math.min(opts.width / NATIVE_W, opts.height / NATIVE_H);

  const container = scene.add.container(0, 0);

  const toScreen = (nx: number, ny: number) => ({
    x: (nx - NATIVE_W / 2) * scale,
    y: (ny - NATIVE_H / 2) * scale,
  });

  // The painting, kept for each size and set of worlds it was asked for in.
  const known = Array.from({ length: 10 }, (_, i) => (discovered.has(i + 1) ? 1 : 0)).join('');
  container.add(
    picture(scene, `qumatuomi-${look?.name ?? 'day'}-${known}-${scale.toFixed(3)}`, NATIVE_W * scale, NATIVE_H * scale, (ctx, res) => paintCountry(ctx, scale * res, discovered, look))
  );

  const over = scene.add.graphics();
  container.add(over);
  drawLandmarks(over, discovered, toScreen, (_, world) => ({ scale, tint: tintOf(look, world) }));

  const markers: QumatuomiWorldMarker[] = [];
  if (!opts.unmarked) {
    // The road walked so far, as a row of dots from world to world.
    for (let world = 1; world < 10; world++) {
      if (!discovered.has(world) || !discovered.has(world + 1)) continue;
      const [a, b] = [WORLD_POSITIONS[world], WORLD_POSITIONS[world + 1]];
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      const bend = (world % 2 ? 1 : -1) * 0.12;
      for (let d = 5; d <= length - 5; d += 2.4) {
        const t = d / length;
        const off = 4 * t * (1 - t) * bend;
        const p = toScreen(a.x + (b.x - a.x) * t - (b.y - a.y) * off, a.y + (b.y - a.y) * t + (b.x - a.x) * off);
        over.fillStyle(look?.ring ?? LAND_STROKE, 0.55);
        fillDot(over, p.x, p.y, 0.85 * scale);
        over.fillStyle(look?.road ?? ROAD, 0.95);
        fillDot(over, p.x, p.y, 0.5 * scale);
      }
    }
  }

  for (let world = 1; world <= 10 && !opts.unmarked; world++) {
    const pos = WORLD_POSITIONS[world];
    const isDiscovered = discovered.has(world);
    const p = toScreen(pos.x, pos.y);
    const markerRadius = Math.max(2.5, 3.2 * scale);
    // A dark ring round a light one, so that a marker stands out on every
    // ground.
    over.fillStyle(look?.ring ?? LAND_STROKE, isDiscovered ? 0.9 : 0.5);
    fillDot(over, p.x, p.y, markerRadius + 1.4 * scale);
    const marker = scene.add.circle(p.x, p.y, markerRadius, isDiscovered ? look?.marker(world) ?? getBiome(world).path : UNDISCOVERED_FILL, 1);
    marker.setStrokeStyle(Math.max(1, 0.8 * scale), isDiscovered ? 0xffffff : UNDISCOVERED_STROKE, 1);
    marker.setData('world', world);
    container.add(marker);
    markers.push({ world, marker });
  }

  return { container, markers, width: NATIVE_W * scale, height: NATIVE_H * scale };
}

// ---------------------------------------------------------------------------
// The Devouring Mirror's overlook (WORLDS.md section 4's "The Qumatuomi map
// below").
//
// The Mirror's world ends at a cliff, and what lies below the edge is *every*
// world at once, seen from above -- which is precisely the view a trained
// model has of its training data. It can show the whole map because it has
// consumed all of it.
//
// Drawn as a thing that is actually there: a slab of country standing on the
// plane below the cliff, in the same perspective as the ground the player is
// standing on. The caller hands in where each row of the land lies on screen
// (`OverlookRow`), projected through the world's own camera, so the far coast
// is narrower than the near one, the land slides against the cliff edge as the
// player walks, and the edge can stand in front of it. Three things then make
// it an object rather than a picture of one: it has a side (the wall its coast
// drops down), it stands on something (the wall's reflection in the plane),
// and its far coast is further into the air than its near one.
//
// The land itself is the panel's: the same coastline, painted into the same
// ten regions with the same texture marks, so the country below is
// recognisably the map Bloch's panel shows -- that recognition is the point of
// the view. Markers and labels stay out of it. They belong to a panel, and
// what the player is offered here is the land (OverworldScene raises a prompt
// at the edge, the way it does beside a guardian).

// The land as one cut plate, for the title screen: the map above lying on a
// slab that has a side and a lit edge. `below` and `above` are drawn under and
// over the map's own container, in the same coordinates as its children, and
// `places` are where the ten worlds stand on it.
export interface QumatuomiPlate {
  below: Phaser.GameObjects.Image;
  above: Phaser.GameObjects.Image;
  places: { x: number; y: number }[];
  /** A flat fill of the land's own shape, to veil the map with. */
  veil(color: number): Phaser.GameObjects.Graphics;
}

const PLATE_GLOW = '#3fc3ee';
const PLATE_EDGE = 'rgba(191,243,255,0.85)';
const PLATE_LIT = '214,248,255';
const PLATE_DARK = '8,16,52';
const PLATE_SHADOW = 'rgba(8,12,40,0.8)';
const PLATE_SIDE = ['#2c6f9c', '#10204e'];
// The bevel's width, the slab's height and the room left for its glow, in
// screen pixels.
const PLATE_BEVEL = 4;
const PLATE_HEIGHT = 8;
const PLATE_ROOM = 30;

// The slab under the country, and the bevel over it, on a canvas whose unit is a pixel of
// the game. `res` is how many texels that is, for the reach of the glow.
interface PlateInk {
  glow: string;
  side: string[];
  edge: string;
}
const DAY_PLATE: PlateInk = { glow: PLATE_GLOW, side: PLATE_SIDE, edge: PLATE_EDGE };
// The outline of the country, coast and islands, from the upper left corner of the map.
export function qumatuomiOutline(scale: number): Path2D {
  const land = new Path2D();
  for (const ring of [FINLAND_COAST, ...FINLAND_ISLANDS]) {
    pairs(ring).forEach(([x, y], i) => (i ? land.lineTo(x * scale, y * scale) : land.moveTo(x * scale, y * scale)));
    land.closePath();
  }
  return land;
}
function paintSlab(ctx: CanvasRenderingContext2D, land: Path2D, res: number, ink: PlateInk) {
  ctx.save();
  ctx.shadowColor = ink.glow;
  ctx.shadowBlur = 20 * res;
  ctx.fillStyle = ink.side[1];
  ctx.fill(land);
  ctx.restore();
  ctx.save();
  ctx.translate(3, PLATE_HEIGHT + 5);
  ctx.fillStyle = PLATE_SHADOW;
  ctx.fill(land);
  ctx.restore();
  // The side of the slab, from its foot up.
  for (let d = PLATE_HEIGHT; d >= 0; d--) {
    ctx.save();
    ctx.translate((2 * d) / PLATE_HEIGHT, d);
    ctx.fillStyle = d > PLATE_HEIGHT / 2 ? ink.side[1] : ink.side[0];
    ctx.fill(land);
    ctx.restore();
  }
}
// The bevel, lit from the upper left: the light and the dark are the land's own outline
// moved a little each way and cut to the land.
function paintBevel(ctx: CanvasRenderingContext2D, land: Path2D, ink: PlateInk) {
  ctx.save();
  ctx.clip(land);
  for (const [ink, by] of [[PLATE_LIT, 1], [PLATE_DARK, -1]] as const) {
    for (let d = PLATE_BEVEL; d >= 1; d--) {
      ctx.save();
      ctx.translate(by * d * 0.5, by * d * 0.85);
      ctx.strokeStyle = `rgba(${ink},0.16)`;
      ctx.lineWidth = 2;
      ctx.stroke(land);
      ctx.restore();
    }
  }
  ctx.restore();
  ctx.strokeStyle = ink.edge;
  ctx.lineWidth = 1.2;
  ctx.stroke(land);
}

// The whole country as a slab in another light, painted in one go with its middle at the
// canvas's origin, for a picture that is cut out of it.
export function paintQumatuomiSlab(ctx: CanvasRenderingContext2D, scale: number, res: number, look: CountryLook, ink: PlateInk) {
  ctx.save();
  ctx.translate((-NATIVE_W * scale) / 2, (-NATIVE_H * scale) / 2);
  ctx.lineJoin = 'round';
  const land = qumatuomiOutline(scale);
  paintSlab(ctx, land, res, ink);
  paintCountry(ctx, scale, ALL_WORLDS, look);
  drawLandmarks(new CanvasInk(ctx), ALL_WORLDS, (x, y) => ({ x: x * scale, y: y * scale }), (_, world) => ({ scale, tint: tintOf(look, world) }));
  paintBevel(ctx, land, ink);
  ctx.restore();
}

export function drawQumatuomiPlate(scene: Phaser.Scene, scale: number): QumatuomiPlate {
  const place = (x: number, y: number) => ({ x: (x - NATIVE_W / 2) * scale, y: (y - NATIVE_H / 2) * scale });
  const [w, h] = [NATIVE_W * scale + 2 * PLATE_ROOM, NATIVE_H * scale + 2 * PLATE_ROOM];
  const rings = [FINLAND_COAST, ...FINLAND_ISLANDS].map((ring) => pairs(ring).map(([x, y]): Pair => [x * scale + PLATE_ROOM, y * scale + PLATE_ROOM]));
  const layer = (name: string, paint: (ctx: CanvasRenderingContext2D, land: Path2D, res: number) => void) =>
    picture(scene, `qumatuomi-plate-${name}-${scale.toFixed(3)}`, w, h, (ctx, res) => {
      ctx.scale(res, res);
      ctx.translate(PLATE_ROOM, PLATE_ROOM);
      ctx.lineJoin = 'round';
      paint(ctx, qumatuomiOutline(scale), res);
    });
  const below = layer('below', (ctx, land, res) => paintSlab(ctx, land, res, DAY_PLATE));
  const above = layer('above', (ctx, land) => paintBevel(ctx, land, DAY_PLATE));

  const veil = (color: number) => {
    const g = scene.add.graphics();
    g.fillStyle(color, 1);
    for (const ring of rings) g.fillPoints(ring.map(([x, y]) => new Phaser.Math.Vector2(x - w / 2, y - h / 2)), true);
    return g;
  };
  return { below, above, veil, places: Array.from({ length: 10 }, (_, i) => place(WORLD_POSITIONS[i + 1].x, WORLD_POSITIONS[i + 1].y)) };
}

export const QUMATUOMI_NATIVE_W = NATIVE_W;
export const QUMATUOMI_NATIVE_H = NATIVE_H;

// The land below is lit by nothing, so it lights itself: the panel's own land
// hue, held at a value that survives the atmosphere stacked over it. The light
// rule is what forces this rather than taste -- the record glows and nothing
// shines on it -- and legibility asks the same, since the whole point of the
// view is the player recognising the coastline they have been travelling.
// Lifted in its own green rather than toward white, which washes the land to
// the same grey as the air it is seen through and loses it.
const OVERLOOK_LAND = 0x6f9e72;
const OVERLOOK_SHORE = 0xe8f2e0;
// How far the land is carried into the live fog target at its near coast and
// at its far one. Enough that the far coast sits visibly deeper in the air
// than the near one -- an edge as crisp at the back as at the front is a decal.
const OVERLOOK_DROWN = 0.08;
const OVERLOOK_FAR_DROWN = 0.46;
// The painted country, lifted a little toward the record's own self-lit green,
// so that ten kinds of ground read as one country glowing in the dark. The
// landmarks take the same transform.
const OVERLOOK_REGION_LIFT = 0.14;
// The smallest island drawn down there, in native pixels: a smaller one is all
// wall and no top from that height.
const SKERRY_LEAST = 0.9;
// How far the land stands proud of the plane it lies on, in native map px. The
// wall is what gives the coast a side.
const OVERLOOK_RELIEF = 3.2;
// The wall is the land's own colour in its own shade: the top glows, the
// sides do not.
const OVERLOOK_WALL_SHADE = 0.66;
// What the plane shows of the land standing on it: the land's own light, lying
// in the plane under every stretch of coast and falling off with distance from
// it. Drawn as a stack of layers, each reaching a step further below the plane
// than the last, so what they add up to is a glow that is brightest against
// the foot of the wall and gone a few native px out. This is what puts a floor
// under the slab -- without it the wall ends in nothing and the land hangs.
const OVERLOOK_GLOW_REACH = 9;
const OVERLOOK_GLOW_LAYERS = 6;
const OVERLOOK_GLOW_ALPHA = 0.05;
// The route traced across it: a mark left on the land, kept well under the
// coastline so it reads as part of the record rather than as a line charted
// over it.
const OVERLOOK_ROUTE = 0xf0e4ff;
// Widths of the two lines drawn on the land -- its coast and the player's own
// route -- in native map px rather than screen px, so both thin as the country
// recedes. A line held at a fixed screen width is drawn on the glass rather
// than on the ground.
const OVERLOOK_SHORE_W = 0.8;
const OVERLOOK_ROUTE_W = 0.7;
const OVERLOOK_ROUTE_GLOW_W = 1.9;

/**
 * Where one east-west row of the land lies on screen: native point `(nx, ny)`
 * is drawn at `(x0 + nx * sx, y)`. A row of the map is a line of constant
 * depth, so it projects to a horizontal run at one scale -- `sx` screen px per
 * native px -- and the whole placement of a row is these three numbers.
 */
export interface OverlookRow {
  y: number;
  x0: number;
  sx: number;
}

export interface QumatuomiOverlookOptions {
  /**
   * The land's placement in the world. `ny` runs from the far coast (0) to the
   * near one (QUMATUOMI_NATIVE_H); `nz` is height above the plane the land
   * stands on, in native px, negative for the reflection below it.
   */
  row: (ny: number, nz: number) => OverlookRow;
  /** The live fog colour everything else in the frame is hazing toward. */
  target: number;
  /** Worlds the player has actually walked, in the order they walked them. */
  route: number[];
}

interface OverlookPoint {
  x: number;
  y: number;
  /** Screen px per native px where this point lies. */
  s: number;
  /** 0 at the far coast, 1 at the near one. */
  t: number;
}

function overlookPoint(o: QumatuomiOverlookOptions, nx: number, ny: number, nz: number): OverlookPoint {
  const r = o.row(ny, nz);
  return { x: r.x0 + nx * r.sx, y: r.y, s: r.sx, t: ny / NATIVE_H };
}

// How deep into the air a row of the land is: the far coast takes the most of
// the fog, the near one almost none.
function overlookDrown(ny: number): number {
  return OVERLOOK_DROWN + (OVERLOOK_FAR_DROWN - OVERLOOK_DROWN) * Math.pow(1 - ny / NATIVE_H, 1.3);
}

function fillQuad(g: Phaser.GameObjects.Graphics, a: OverlookPoint, b: OverlookPoint, c: OverlookPoint, d: OverlookPoint) {
  g.beginPath();
  g.moveTo(a.x, a.y);
  g.lineTo(b.x, b.y);
  g.lineTo(c.x, c.y);
  g.lineTo(d.x, d.y);
  g.closePath();
  g.fillPath();
}

// A polyline drawn one segment at a time, each at the width the land's own
// scale gives it there and dimmed by how far away that part of the land is.
// Phaser strokes a path at one width and one alpha, so a line lying on ground
// that recedes has to be broken up to recede with it.
function strokeReceding(g: Phaser.GameObjects.Graphics, pts: OverlookPoint[], color: number, widthNative: number, alpha: number) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const fade = 0.4 + 0.6 * ((a.t + b.t) / 2);
    g.lineStyle(Math.max(0.5, widthNative * ((a.s + b.s) / 2)), color, alpha * fade);
    g.lineBetween(a.x, a.y, b.x, b.y);
  }
}

// The painting as the overlook lays it down: read off once in cells of
// REGION_CELL native pixels, and neighbours of nearly the same colour joined
// into one stretch, since the land is drawn again on every frame the camera
// moves. Only cells wholly on land are kept, which leaves a thin rim of the
// base land along every coast as its shore.
const REGION_CELL = 2;
const SAME_COLOR = 14;
interface CountryRun {
  x: number;
  y: number;
  /** Native width of the run -- one or more REGION_CELLs. */
  w: number;
  color: number;
}
let countryRunCache: CountryRun[] | null = null;
function countryRuns(): CountryRun[] {
  if (countryRunCache) return countryRunCache;
  // Painted at four pixels a cell and averaged over the cell and half of each
  // neighbour, so that one cell goes over into the next.
  const per = 4;
  const [cols, rowsN] = [Math.floor(NATIVE_W / REGION_CELL), Math.floor(NATIVE_H / REGION_CELL)];
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [cols * per, rowsN * per];
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  paintCountry(ctx, per / REGION_CELL, ALL_WORLDS);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const runs: CountryRun[] = [];
  for (let j = 0; j < rowsN; j++) {
    let run: (CountryRun & { sum: number[] }) | null = null;
    for (let i = 0; i < cols; i++) {
      const [x, y] = [i * REGION_CELL, j * REGION_CELL];
      const on = [0, 1].every((u) => [0, 1].every((v) => insideRing(COAST_COARSE, x + u * REGION_CELL, y + v * REGION_CELL) && insideRing(COAST, x + u * REGION_CELL, y + v * REGION_CELL)));
      if (!on) {
        run = null;
        continue;
      }
      const c = [0, 0, 0];
      let n = 0;
      for (let v = -per / 2; v < 1.5 * per; v++) {
        for (let u = -per / 2; u < 1.5 * per; u++) {
          const [px, py] = [i * per + u, j * per + v];
          if (px < 0 || py < 0 || px >= canvas.width || py >= canvas.height) continue;
          const at = 4 * (py * canvas.width + px);
          if (data[at + 3] < 255) continue;
          n++;
          for (let k = 0; k < 3; k++) c[k] += data[at + k];
        }
      }
      for (let k = 0; k < 3; k++) c[k] /= Math.max(1, n);
      if (run && Math.max(...c.map((v, k) => Math.abs(v - run!.sum[k]))) < SAME_COLOR) {
        run.w += REGION_CELL;
      } else {
        run = { x, y, w: REGION_CELL, color: (Math.round(c[0]) << 16) | (Math.round(c[1]) << 8) | Math.round(c[2]), sum: c };
        runs.push(run);
      }
    }
  }
  return (countryRunCache = runs);
}

// A world's ground as one colour: its own carried toward its road's.
const regionColor = (world: number) => blend(getBiome(world).ground, getBiome(world).path, 0.35);

// Every world at once is what the view is of, so nothing here is shrouded:
// the mist over an unvisited region is a state of the player's knowledge, and
// the country below the cliff is not.
const ALL_WORLDS = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);

/**
 * Draws the land below the cliff and returns its coastline as drawn, top face,
 * in screen px -- the shape a caller hit-tests a pointer against.
 */
export function drawQumatuomiOverlook(g: Phaser.GameObjects.Graphics, o: QumatuomiOverlookOptions): { x: number; y: number }[] {
  const top = COAST_COARSE.map(([x, y]) => overlookPoint(o, x, y, OVERLOOK_RELIEF));
  const base = COAST_COARSE.map(([x, y]) => overlookPoint(o, x, y, 0));
  const n = COAST_COARSE.length;
  const landAt = (ny: number) => blend(OVERLOOK_LAND, o.target, overlookDrown(ny));

  // Laid down first, so the wall and the land cover every part of the glow
  // that is not actually out in the open.
  for (let layer = OVERLOOK_GLOW_LAYERS; layer >= 1; layer--) {
    const reach = (OVERLOOK_GLOW_REACH * layer) / OVERLOOK_GLOW_LAYERS;
    const mirror = COAST_COARSE.map(([x, y]) => overlookPoint(o, x, y, -reach));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const ny = (COAST_COARSE[i][1] + COAST_COARSE[j][1]) / 2;
      g.fillStyle(landAt(ny), OVERLOOK_GLOW_ALPHA * (0.45 + 0.55 * (ny / NATIVE_H)));
      fillQuad(g, base[i], base[j], mirror[j], mirror[i]);
    }
  }
  // The wall the coast drops down, one face per stretch of coastline. Every
  // face is drawn, not only the ones turned toward the camera: the land's own
  // top goes over them next and hides the ones on its far side.
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ny = (COAST_COARSE[i][1] + COAST_COARSE[j][1]) / 2;
    g.fillStyle(blend(landAt(ny), 0x000000, OVERLOOK_WALL_SHADE), 1);
    fillQuad(g, top[i], top[j], base[j], base[i]);
  }

  // A skerry is a disc lying on the same plane, so it is seen as an ellipse:
  // as wide as the land's scale at its row makes it and as tall as that row's
  // own foreshortening leaves it.
  const skerries = SKERRIES.filter((isl) => isl.r > SKERRY_LEAST).map((isl) => {
    const c = overlookPoint(o, isl.x, isl.y, OVERLOOK_RELIEF);
    const squash = Math.abs(o.row(isl.y + 1, OVERLOOK_RELIEF).y - c.y) / c.s;
    return { isl, c, squash, foot: overlookPoint(o, isl.x, isl.y, 0) };
  });
  skerries.forEach(({ isl, c, squash, foot }) => {
    g.fillStyle(blend(landAt(isl.y), 0x000000, OVERLOOK_WALL_SHADE), 1);
    g.fillEllipse(foot.x, foot.y, isl.r * 2 * c.s, isl.r * 2 * c.s * squash);
    g.fillRect(c.x - isl.r * c.s, c.y, isl.r * 2 * c.s, foot.y - c.y);
  });

  g.fillStyle(landAt(NATIVE_H * 0.6), 1);
  g.fillPoints(top, true);

  // The panel's own painting over the base land and under the coastline, each
  // row of it at its own place in the perspective, lifted into the record's own
  // light and carried into the live fog by how far away it lies.
  const rows: OverlookRow[] = [];
  for (let ny = 0; ny <= NATIVE_H; ny += REGION_CELL) rows.push(o.row(ny, OVERLOOK_RELIEF));
  // Half a pixel of overlap on each run, so two neighbours meet rather than
  // leaving a hairline of the land fill between them.
  const bleed = 0.5;
  for (const run of countryRuns()) {
    const a = rows[run.y / REGION_CELL];
    const b = rows[run.y / REGION_CELL + 1];
    const drown = overlookDrown(run.y);
    g.fillStyle(blend(blend(run.color, OVERLOOK_LAND, OVERLOOK_REGION_LIFT), o.target, drown), 1);
    g.beginPath();
    g.moveTo(a.x0 + run.x * a.sx, a.y);
    g.lineTo(a.x0 + (run.x + run.w) * a.sx + bleed, a.y);
    g.lineTo(b.x0 + (run.x + run.w) * b.sx + bleed, b.y + bleed);
    g.lineTo(b.x0 + run.x * b.sx, b.y + bleed);
    g.closePath();
    g.fillPath();
  }
  skerries.forEach(({ isl, c, squash }) => {
    g.fillStyle(landAt(isl.y), 1);
    g.fillEllipse(c.x, c.y, isl.r * 2 * c.s, isl.r * 2 * c.s * squash);
    const own = regionColor(worldsAt(isl.x, isl.y)[0].world);
    g.fillStyle(blend(blend(own, OVERLOOK_LAND, OVERLOOK_REGION_LIFT), o.target, overlookDrown(isl.y)), 1);
    g.fillEllipse(c.x, c.y, Math.max(1, (isl.r - 0.6) * 2 * c.s), Math.max(1, (isl.r - 0.6) * 2 * c.s * squash));
  });
  drawLandmarks(
    g,
    ALL_WORLDS,
    (nx, ny) => overlookPoint(o, nx, ny, OVERLOOK_RELIEF),
    (ny) => {
      const drown = overlookDrown(ny);
      return { scale: o.row(ny, OVERLOOK_RELIEF).sx, tint: (c) => blend(blend(c, OVERLOOK_LAND, OVERLOOK_REGION_LIFT), o.target, drown) };
    }
  );

  // The coastline, self-luminous per the light rule: the record glows,
  // nothing shines on it. It is the rim of the slab's top face, and the line
  // the player recognises the map by.
  strokeReceding(g, top.concat(top[0]), blend(OVERLOOK_SHORE, o.target, OVERLOOK_DROWN), OVERLOOK_SHORE_W, 0.8);

  // *It has your whole walk.* The one thing no other copy of this map carries:
  // a dim luminous trace of the player's own route across it, world by world
  // in the order they were walked. No marker sits at either end of it; it is a
  // mark left on the land, not a pointer to anything.
  const legs = o.route.map((w) => WORLD_POSITIONS[w]).filter(Boolean);
  if (legs.length >= 2) {
    // Sampled along each leg rather than drawn corner to corner, so the trace
    // thins and dims as the land under it recedes.
    const trace: OverlookPoint[] = [];
    for (let i = 0; i < legs.length - 1; i++) {
      for (let k = 0; k < 6; k++) {
        const f = k / 6;
        trace.push(overlookPoint(o, legs[i].x + (legs[i + 1].x - legs[i].x) * f, legs[i].y + (legs[i + 1].y - legs[i].y) * f, OVERLOOK_RELIEF));
      }
    }
    trace.push(overlookPoint(o, legs[legs.length - 1].x, legs[legs.length - 1].y, OVERLOOK_RELIEF));
    strokeReceding(g, trace, OVERLOOK_ROUTE, OVERLOOK_ROUTE_GLOW_W, 0.1);
    strokeReceding(g, trace, OVERLOOK_ROUTE, OVERLOOK_ROUTE_W, 0.34);
  }

  return top;
}
