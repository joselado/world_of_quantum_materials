import Phaser from 'phaser';
import { getBiome } from './biomes';
import { hashSeed, seededRandom } from './colors';
import { displayScale, repaintWhenSharper } from './displayScale';
import { FINLAND_COAST, FINLAND_ISLANDS, FINLAND_LAKES } from './finland';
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
// The same country is painted for a panel (`buildQumatuomiMap`, with markers, in a container
// to click), for the title as a cut plate (`drawQumatuomiPlate`) and as one slab for a picture
// that is cut out of it or laid on the ground (`paintQumatuomiSlab`). All of them share the
// land and the landmarks, so that it is recognised everywhere as one map.

type Pair = [number, number];
const pairs = (ring: number[]): Pair[] => Array.from({ length: ring.length / 2 }, (_, i) => [ring[2 * i], ring[2 * i + 1]]);
const COAST = pairs(FINLAND_COAST);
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
// ink that reaches the Graphics, for a map in another light.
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
// Mean Fields, palms of the Periodic Desert, a boulder of the Winding Borders,
// a strike over the Storm Flats, a serac, rocks on the Restless Coast, an arch of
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
  for (let i = 0; i < 2400; i++) {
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
export interface PlateInk {
  glow: string;
  side: string[];
  edge: string;
}
const DAY_PLATE: PlateInk = { glow: PLATE_GLOW, side: PLATE_SIDE, edge: PLATE_EDGE };
const ALL_WORLDS = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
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
export function paintQumatuomiSlab(ctx: CanvasRenderingContext2D, scale: number, res: number, look?: CountryLook, ink: PlateInk = DAY_PLATE) {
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
