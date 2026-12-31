import Phaser from 'phaser';
import { blend } from '../../art/colors';
import { addFastGraphics } from '../../art/fastGraphics';
import { ensureFxTextures, FX_TEX } from '../../art/fxTextures';
import { GroundPicture } from '../../art/groundPicture';
import { keepPicture } from '../../art/keptPictures';
import { addPaintedTexture } from '../../art/paintedTexture';
import { LANE_PX } from '../../art/perspective';
import type { ProjectedPoint } from '../../art/perspective';
import { paintQumatuomiSlab, QUMATUOMI_NATIVE_H, QUMATUOMI_NATIVE_W } from '../../art/qumatuomiMap';
import { WORLD_POSITIONS } from '../../art/qumatuomiPaint';
import type { CountryLook } from '../../art/qumatuomiPaint';
import { fillOval } from '../../art/shapes';
import { NODE_OUTSIDE, around, nodeAngles } from '../../world/worldsEnd';
import type { End } from '../../world/worldsEnd';
import { CANVAS_H } from '../../config/screen';
import { CAMERA_HEIGHT_TILES, TILE_SCALE, frame, projectInto } from './projection';
import { EYE_BACK } from './terrain/bank';
import { eyeInView, riseAt } from './terrain/relief';

// What lies in the open place at the end of World 10 (world/worldsEnd.ts): the map of all
// worlds on the ground, and round the place the nodes of the network that the world is made
// of. Every world of the map has a node of its own in the colour of its guardian, with two
// small ones behind it, and a light runs from node to node round the place. The one of a
// world whose golem stands in its pass is quiet. No link crosses the ground that is walked on.
//
// The map is one picture, the lights are a few more and the links are lines. They lie over the
// land and under everything that stands on the road, in one batch with it.

const TILE_PX = TILE_SCALE * LANE_PX;

// --- The map -------------------------------------------------------------------

const MAP_KEY = 'worlds-end-map';
// The picture in the units it is painted in, texels to one of them, and the size of the
// country on it, with room for its light. Its sides are powers of two, for the smaller
// copies that it is drawn from when it is far.
const PICTURE = { w: 512, h: 256, res: 2, scale: 1.85 };
const STRIPS = 18;
// How far the country reaches from its middle, in tiles, and how far that lies from the
// middle of the pool. It is drawn deeper than it is, since it is seen so flat.
const COUNTRY = { x: 5.3, y: 3.8, up: -0.2 };

// The pool of a bright land is a deep night, so that the country shines in it as it does in
// the dark one: over all of the pool, softly out before the sides of it.
const NIGHT = { x: 6.6, y: 4.56, square: 6, soft: 8 };
function paintNight(ctx: CanvasRenderingContext2D, scale: number) {
  const [w, h] = [(QUMATUOMI_NATIVE_W * scale) / (2 * COUNTRY.x), (QUMATUOMI_NATIVE_H * scale) / (2 * COUNTRY.y)];
  const outline = (by: number) => {
    ctx.beginPath();
    for (let i = 0; i <= 96; i++) {
      const [c, s] = [Math.cos((i * Math.PI) / 48), Math.sin((i * Math.PI) / 48)];
      const far = (Math.abs(c / (NIGHT.x * by)) ** NIGHT.square + Math.abs(s / (NIGHT.y * by)) ** NIGHT.square) ** (-1 / NIGHT.square);
      ctx.lineTo(far * c * w, (far * s - COUNTRY.up) * h);
    }
  };
  const g = ctx.createRadialGradient(0, 0, 20, 0, 0, NIGHT.x * w * 1.1);
  g.addColorStop(0, 'rgb(38,30,112)');
  g.addColorStop(1, 'rgb(20,14,70)');
  ctx.fillStyle = g;
  for (let i = 0; i < NIGHT.soft; i++) {
    outline(1 - (0.04 * i) / NIGHT.soft);
    ctx.globalAlpha = 0.4;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// The route of the player, from world to world in the order they were walked: a thin bright
// line with a little light round it, and some shade for the bright parts of the country. Each
// stroke as wide as this, in the units of the picture.
const ROUTE: [number, string][] = [[9, 'rgba(255,244,214,0.16)'], [5, 'rgba(28,16,60,0.42)'], [2.2, 'rgba(255,248,226,0.9)']];
function paintRoute(ctx: CanvasRenderingContext2D, scale: number, route: number[]) {
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const world of route) {
    const { x, y } = WORLD_POSITIONS[world];
    ctx.lineTo((x - QUMATUOMI_NATIVE_W / 2) * scale, (y - QUMATUOMI_NATIVE_H / 2) * scale);
  }
  for (const [width, color] of ROUTE) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
}

function mapTexture(scene: Phaser.Scene, { look, route }: EndPlace): string {
  const key = `${MAP_KEY}-${look?.name ?? 'day'}-${route.join('-')}`;
  keepPicture(key, key);
  const { w, h, res, scale } = PICTURE;
  if (!scene.textures.exists(key)) {
    addPaintedTexture(
      scene.textures,
      key,
      w * res,
      h * res,
      (ctx) => {
        ctx.scale(res, res);
        ctx.translate(w / 2, h / 2);
        if (look) paintNight(ctx, scale);
        paintQumatuomiSlab(ctx, scale, res, look, look && { glow: '#9d8cff', side: ['#8a7cf0', '#4436a4'], edge: 'rgba(236,238,255,0.95)' });
        paintRoute(ctx, scale, route);
      },
      { mips: true }
    );
  }
  return key;
}

// --- The nodes ----------------------------------------------------------------

// The nodes on the two sides of the roads, from the far one to the near one. Each sends to
// the ones next to it.
const SIDES = [[5, 3, 1, 2, 4], [6, 7, 10, 9, 8]];
// How far outside the clearing the small node halfway between two of them stands.
const BETWEEN = 4.6;
// A link is a line of light in a soft shade, which lets it be seen on a pale land: each half
// as wide as this, in tiles.
const SHADE = 0x3a2670;
const SHADE_HALF = 0.11;
const LIGHT = 0.04;
// What the light of a world whose golem stands goes toward.
const QUIET = 0x6a6f86;

// How a light goes: to the next node, a rest, back, and a rest. The link after it begins when
// it has arrived, so a signal passes from node to node.
const TURN_MS = 5200;
const RUN = 0.34;
const REST = 0.16;
// How far away the place is seen, in tiles: it comes out of the air over the last of them.
// A fight is seen from further back than the player's own place.
const SIGHT = { from: 26, full: 13 };
export const ARENA_SIGHT = { from: 44, full: 24 };

type At = [number, number];
// A point of the ground on the screen, with the size of a tile there and how much of the
// place is seen at it.
interface Seen {
  x: number;
  y: number;
  size: number;
  alpha: number;
}
// A line on the land: its points and the direction across it at each. And as it is seen from
// where the camera stands: its points, whether the clearing hides each, and its one side at
// the width of the shade, from the point on.
interface Way {
  at: At[];
  across: At[];
  hidden: boolean[];
  seen: Seen[];
  sides: Float32Array;
}

interface Known {
  world: number;
  color: number;
  // Whether its golem has fallen, and the colour it has then.
  lit: boolean;
  tone: number;
  // The links to the two small nodes behind it. They begin at its own place.
  small: Way[];
  halo: Phaser.GameObjects.Image;
  node: Phaser.GameObjects.Image;
  // How bright it is for the moment, from 0 to 1.
  glow: number;
}
// A link between two of them, with the small node halfway.
interface Link {
  ends: [Known, Known];
  way: Way;
  run: Phaser.GameObjects.Image;
  halo: Phaser.GameObjects.Image;
  // By how much of a turn it begins later.
  late: number;
}

const nowhere = (): Seen => ({ x: 0, y: 0, size: 0, alpha: 0 });
const spare = nowhere();

// A way over these points, with some more between them, since the clearing may hide a part.
function wayThrough(through: At[], steps: number): Way {
  const at = through.flatMap((b, i): At[] => {
    const a = through[i - 1];
    return a ? Array.from({ length: steps }, (_, k): At => [a[0] + ((k + 1) / steps) * (b[0] - a[0]), a[1] + ((k + 1) / steps) * (b[1] - a[1])]) : [b];
  });
  const across = at.map((_, i): At => {
    const [a, b] = [at[Math.max(0, i - 1)], at[Math.min(at.length - 1, i + 1)]];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / long, (b[0] - a[0]) / long];
  });
  return { at, across, hidden: at.map(() => false), seen: at.map(nowhere), sides: new Float32Array(2 * at.length) };
}

export interface EndPlace {
  end: End;
  worlds: { world: number; color: number }[];
  // Whether the golem of a world has fallen. It can be stood up again while the place is open.
  fallen: (world: number) => boolean;
  // Whether a tile lies as high as the road. The land beside that lies `drop` under it.
  level: (x: number, y: number) => boolean;
  drop: number;
  // The worlds in the order the player walked them, and the look of the country on the map.
  route: number[];
  look?: CountryLook;
}
export interface EndView {
  camX: number;
  camY: number;
  now: number;
  sight?: { from: number; full: number };
}

export class WorldsEnd {
  private readonly map: GroundPicture;
  private readonly lines: Phaser.GameObjects.Graphics;
  private readonly known: Known[];
  private readonly links: Link[];
  private readonly point: ProjectedPoint = { x: 0, y: 0, scale: 1 };
  private view: EndView = { camX: NaN, camY: NaN, now: 0 };

  constructor(scene: Phaser.Scene, private readonly place: EndPlace) {
    ensureFxTextures(scene);
    this.map = new GroundPicture(scene, mapTexture(scene, place), STRIPS).setDepth(0.7);
    this.lines = addFastGraphics(scene).setDepth(0.72);
    const light = (key: string, depth: number) => scene.add.image(0, 0, key).setDepth(depth);
    const angle = nodeAngles(place.end, place.level);
    this.known = place.worlds.map(({ world, color }) => {
      const at = around(place.end, angle[world], NODE_OUTSIDE);
      const small = [-1, 1].map((k) => wayThrough([at, around(place.end, angle[world] - 7 * k, NODE_OUTSIDE + 1.5 + 0.3 * k)], 1));
      const one: Known = { world, color, lit: false, tone: color, small, halo: light(FX_TEX.glow, 0.74), node: light(FX_TEX.orb, 0.76), glow: 0 };
      this.turn(one, place.fallen(world));
      return one;
    });
    const of = (world: number) => this.known.find((one) => one.world === world)!;
    this.links = SIDES.flatMap((side, s) =>
      side.slice(1).map((world, i): Link => {
        const [a, b] = [side[i], world];
        const way = wayThrough([around(place.end, angle[a], NODE_OUTSIDE), around(place.end, between(angle[a], angle[b]), BETWEEN), around(place.end, angle[b], NODE_OUTSIDE)], 4);
        return { ends: [of(a), of(b)], way, run: light(FX_TEX.orb, 0.76), halo: light(FX_TEX.glow, 0.74), late: i * RUN + 0.45 * s };
      })
    );
  }

  // Lights a world up, or lets it be quiet.
  private turn(one: Known, lit: boolean) {
    one.lit = lit;
    one.tone = lit ? one.color : blend(one.color, QUIET, 0.65);
    one.halo.setTint(one.tone);
    one.node.setTint(blend(one.tone, 0xffffff, lit ? 0.35 : 0));
  }

  // A point of the land, or with `level` of the map, which lies flat where the road has no height.
  private see(x: number, y: number, out: Seen, level = false): Seen {
    const { point, place, view } = this;
    const { from, full } = view.sight ?? SIGHT;
    const [lane, ahead] = [x - view.camX, view.camY - y];
    projectInto(point, lane, Math.max(-3, ahead));
    out.x = point.x;
    out.size = TILE_PX * point.scale;
    out.y = point.y - (level ? -eyeInView() * out.size : riseAt(lane, ahead, point.scale, place.drop));
    out.alpha = ahead < -3 ? 0 : Phaser.Math.Clamp((from - ahead) / (from - full), 0, 1);
    return out;
  }

  // The four corners of the map on the screen, as far as it is in view.
  corners(): { x: number; y: number }[] {
    const [far, near] = [this.map.edges[0], this.map.edges[STRIPS]];
    const y = Math.min(CANVAS_H, near.y);
    return [{ x: far.left, y: far.y }, { x: far.right, y: far.y }, { x: near.right, y }, { x: near.left, y }];
  }

  follow(view: EndView) {
    const { camX, camY, now, sight = SIGHT } = view;
    const moved = camX !== this.view.camX || camY !== this.view.camY;
    this.view = view;
    const { known, links } = this;
    const { end } = this.place;
    this.lines.clear();
    const seen = camY - (end.y + end.half.y) < sight.from;
    this.map.setVisible(seen);
    if (!seen) {
      for (const { halo, node } of known) for (const image of [halo, node]) image.setVisible(false);
      for (const { run, halo } of links) for (const image of [run, halo]) image.setVisible(false);
      return;
    }
    if (moved) {
      this.layMap();
      for (const { small } of known) for (const way of small) this.lay(way);
      for (const { way } of links) this.lay(way);
    }
    for (const one of known) {
      const lit = this.place.fallen(one.world);
      if (lit !== one.lit) this.turn(one, lit);
      one.glow = 0;
    }
    for (const link of links) this.showLink(link, (((now / TURN_MS - link.late) % 1) + 1) % 1);
    for (const one of known) this.showNode(one);
  }

  private layMap() {
    const { map } = this;
    const { end } = this.place;
    const w = (PICTURE.w / (QUMATUOMI_NATIVE_W * PICTURE.scale)) * 2 * COUNTRY.x;
    const h = (PICTURE.h / (QUMATUOMI_NATIVE_H * PICTURE.scale)) * 2 * COUNTRY.y;
    map.edges.forEach((edge, i) => {
      const { x, y, size, alpha } = this.see(end.x, end.y + COUNTRY.up - h / 2 + (i * h) / STRIPS, spare, true);
      [edge.y, edge.left, edge.right, edge.alpha] = [y, x - (w / 2) * size, x + (w / 2) * size, alpha];
    });
  }

  // One link at the moment `t` of its turn, from 0 to 1. A light runs on it while both of its
  // worlds are lit, and each end is brighter for a moment when it leaves and when it comes.
  private showLink({ ends: [a, b], way, run, halo }: Link, t: number) {
    const lit = a.lit && b.lit;
    const strength = lit ? 1 : 0.35;
    this.ribbon(way, SHADE_HALF, SHADE, SHADE, 0.24 * strength);
    this.ribbon(way, LIGHT, a.tone, b.tone, 0.8 * strength);
    const middle = (way.at.length - 1) / 2;
    if (!way.hidden[middle]) this.dot(way.seen[middle], blend(a.tone, b.tone, 0.5), 0.8 * strength);

    const back = t >= RUN + REST;
    const gone = back ? t - RUN - REST : t;
    const goes = lit && gone < RUN;
    run.setVisible(goes);
    halo.setVisible(goes);
    if (!lit) return;
    const since = (from: number) => Math.exp((-((((t - from) % 1) + 1) % 1) * TURN_MS) / 600);
    a.glow = Math.max(a.glow, since(0), since(2 * RUN + REST));
    b.glow = Math.max(b.glow, since(RUN), since(RUN + REST));
    if (!goes) return;
    const share = back ? 1 - gone / RUN : gone / RUN;
    const at = Math.min(way.seen.length - 1 - 1e-6, share * (way.seen.length - 1));
    const k = Math.floor(at);
    const [from, to, u] = [way.seen[k], way.seen[k + 1], at - k];
    const mix = (p: keyof Seen) => from[p] + (to[p] - from[p]) * u;
    const here: Seen = { x: mix('x'), y: mix('y'), size: mix('size'), alpha: way.hidden[k] || way.hidden[k + 1] ? 0 : mix('alpha') * Math.min(1, 8 * share, 8 * (1 - share)) };
    const color = blend(a.tone, b.tone, share);
    this.put(halo.setTint(blend(color, 0x7038ff, 0.25)), here, 0, 1.4, 0.8, 0.9);
    this.put(run.setTint(blend(color, 0xffffff, 0.75)), here, 0, 0.32, 0.22, 1);
  }

  private showNode({ tone, lit, small, halo, node, glow }: Known) {
    const strength = lit ? 1 : 0.35;
    for (const way of small) {
      this.ribbon(way, 0.6 * LIGHT, tone, tone, 0.7 * strength);
      if (!way.hidden[1]) this.dot(way.seen[1], tone, 0.8 * strength);
    }
    const there = small[0].seen[0];
    this.put(halo, there, 0.28, 2.2 + 0.9 * glow, 1.8 + 0.7 * glow, strength * (0.5 + 0.4 * glow));
    this.put(node, there, 0.28, 0.78, 0.78, lit ? 0.95 : 0.55);
  }

  private put(image: Phaser.GameObjects.Image, at: Seen, up: number, wide: number, tall: number, alpha: number) {
    image.setVisible(at.alpha > 0).setPosition(at.x, at.y - up * at.size).setDisplaySize(wide * at.size, tall * at.size).setAlpha(at.alpha * alpha);
  }

  // Sees a way anew from where the camera stands. A narrower line lies between its two sides.
  private lay({ at, across, hidden, seen, sides }: Way) {
    const { camX, camY } = this.view;
    // The part of the way from the eye to a point of the land at which it goes through the floor.
    const through = CAMERA_HEIGHT_TILES / (CAMERA_HEIGHT_TILES + this.place.drop);
    at.forEach(([x, y], i) => {
      const side = this.see(x + SHADE_HALF * across[i][0], y + SHADE_HALF * across[i][1], spare);
      const [u, v] = [side.x, side.y];
      this.see(x, y, seen[i]);
      hidden[i] = this.place.level(Math.round(camX + through * (x - camX)), Math.round(camY + EYE_BACK + through * (y - camY - EYE_BACK)));
      sides[2 * i] = u - seen[i].x;
      sides[2 * i + 1] = v - seen[i].y;
    });
  }

  // A line as wide on the ground as it is there, in one piece, from one colour to another.
  private ribbon({ hidden, seen, sides }: Way, half: number, from: number, to: number, alpha: number) {
    const g = this.lines;
    const share = half / SHADE_HALF;
    let [x0, y0, x1, y1, a0] = [0, 0, 0, 0, 0];
    for (let i = 0; i < seen.length; i++) {
      const { x, y, alpha: a } = seen[i];
      const [dx, dy] = [share * sides[2 * i], share * sides[2 * i + 1]];
      const [u, v, s, t] = [x + dx, y + dy, x - dx, y - dy];
      const inView = i > 0 && !hidden[i] && !hidden[i - 1] && Math.min(a0, a) > 0.02 && Math.min(y0, v) < CANVAS_H && Math.max(x0, u) > frame.x0 - 20 && Math.min(x0, u) < frame.x1 + 20;
      if (inView) g.fillStyle(from === to ? from : blend(from, to, (i - 0.5) / (seen.length - 1)), (alpha * (a0 + a)) / 2).fillTriangle(x0, y0, x1, y1, u, v).fillTriangle(x1, y1, s, t, u, v);
      [x0, y0, x1, y1, a0] = [u, v, s, t, a];
    }
  }

  private dot({ x, y, size, alpha: seen }: Seen, color: number, alpha: number) {
    if (seen * alpha <= 0.01 || y > CANVAS_H + size) return;
    const g = this.lines;
    g.fillStyle(SHADE, 0.35 * seen * alpha);
    fillOval(g, x, y, 0.46 * size, 0.25 * size, 16);
    g.fillStyle(blend(color, 0xffffff, 0.3), seen * alpha);
    fillOval(g, x, y, 0.27 * size, 0.15 * size, 14);
  }
}

// The angle halfway between two, on the shorter way round.
function between(a: number, b: number): number {
  return a + ((((b - a) % 360) + 540) % 360 - 180) / 2;
}
