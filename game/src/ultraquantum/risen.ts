import Phaser from 'phaser';
import { airPipeline, mixAir } from '../art/airPipeline';
import { blend, seededRandom } from '../art/colors';
import { addFastGraphics } from '../art/fastGraphics';
import { keepPicture } from '../art/keptPictures';
import { LANE_PX } from '../art/perspective';
import { addPaintedTexture } from '../art/paintedTexture';
import { CANVAS_H } from '../config/screen';
import { TILE_SCALE, frame } from '../scenes/overworld/projection';
import { seaAir, seaPoint } from '../scenes/overworld/sea';
import { hex } from '../art/labRoom';
import { DOOR, WHOLE_HALF, paintWholeHouse } from './labHouse';
import { RINGS_SIZE, mountainOver, paintMountain, paintRings } from './mountain';
import type { QuantumEpoch } from './rules';

// What stands in the sea behind the map of the worlds, at the end of World 10: on the original
// road the mountain with the portal (mountain.ts), and on the ultraquantum one the Ultralab
// (labHouse.ts), each with the path that leads to it. They rise out of the water from one epoch
// to the next. In the first there are some rocks, or a light under the water, in the second
// they are half out, and in the third one walks across. Each epoch has its own height, and
// nothing rises before the player's eyes.
//
// At the beginning of the world there is only mist in its place, in the colour of the air on the
// skyline. It comes out of it little by little on the walk, and is clear before the pass.
//
// The thing is one picture with its reflection, painted once as far as it stands out of the
// water. The path is worked out once, in tiles, and drawn when the camera moves.

const TILE_PX = TILE_SCALE * LANE_PX;
const PX = 22;
const [W, H] = [2048, 512];
// The line of the water on the picture. Under it is the reflection, which is so much flatter.
const LINE = 366;
const FLAT = 0.75;
// So many rows behind the middle of the place.
export const RISEN_ROWS = 30;
// How high the water stands on each of them in an epoch, in tiles.
const WATER = { mountain: { 1: 12.4, 2: 4.9, 3: 0 }, lab: { 1: 0, 2: 3.7, 3: 0 } };
const AWAKE = { 1: 0, 2: 0.42, 3: 1 };

export type RisenKind = 'mountain' | 'lab';
export interface RisenPlace {
  kind: RisenKind;
  epoch: QuantumEpoch;
  // The middle of the place with the map, and the row at which the path leaves the land.
  end: { x: number; y: number };
  shore: number;
  // How far the sea lies under the road, and its colour.
  drop: number;
  water: number;
}

// One piece of the path, four points of it in tiles with their heights over the road.
interface Piece {
  at: Float32Array;
  color: number;
  alpha: number;
  // The row whose air lies over it.
  y: number;
}
type Point = [number, number, number];

function paintLab(ctx: CanvasRenderingContext2D, water: number) {
  // The light that it gives to the mist around it.
  ctx.save();
  ctx.scale(WHOLE_HALF, 16);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  for (const [at, alpha] of [[0, 0.7], [0.3, 0.42], [0.6, 0.15], [1, 0]]) glow.addColorStop(at, `rgba(236,232,255,${alpha})`);
  ctx.fillStyle = glow;
  ctx.fillRect(-1, -1, 2, 1 - water / 16);
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.rect(-WHOLE_HALF, -40, 2 * WHOLE_HALF, 40 - water);
  ctx.clip();
  paintWholeHouse(ctx);
  ctx.restore();
  if (water) {
    ctx.globalCompositeOperation = 'source-atop';
    const wet = ctx.createLinearGradient(0, -water - 1.6, 0, -water);
    wet.addColorStop(0, 'rgba(20,16,90,0)');
    wet.addColorStop(1, 'rgba(20,16,90,0.5)');
    ctx.fillStyle = wet;
    ctx.fillRect(-WHOLE_HALF, -water - 1.6, 2 * WHOLE_HALF, 1.6);
    ctx.globalCompositeOperation = 'source-over';
  }
  // The light that comes out of its door.
  ctx.translate(0, -DOOR.tall / 2);
  const door = ctx.createRadialGradient(0, 0, 0, 0, 0, 6.5);
  for (const [at, alpha] of [[0, 1], [0.35, 0.85], [0.6, 0.35], [1, 0]]) door.addColorStop(at, `rgba(255,255,255,${alpha * (water ? 0.6 : 1)})`);
  ctx.fillStyle = door;
  ctx.fillRect(-7, -7, 14, 7 + DOOR.tall / 2 - water);
}

// The reflection: each column of the picture again upside down from where it ends, in the colour
// of the water and less of it the deeper it lies.
function reflect(ctx: CanvasRenderingContext2D, water: number) {
  const { canvas } = ctx;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  const { data } = ctx.getImageData(0, LINE - PX, W, 3 * PX);
  const turned = document.createElement('canvas');
  [turned.width, turned.height] = [W, H];
  const t = turned.getContext('2d')!;
  for (let x = 0; x < W; x++) {
    let foot = 3 * PX - 1;
    while (foot >= 0 && data[4 * (foot * W + x) + 3] < 128) foot--;
    if (foot < 0) continue;
    const from = LINE - PX + foot + 1;
    const tall = Math.min(from, Math.ceil((H - from) / FLAT));
    t.setTransform(1, 0, 0, -FLAT, 0, from * (1 + FLAT));
    t.drawImage(canvas, x, from - tall, 1, tall, x, from - tall, 1, tall);
  }
  t.setTransform(1, 0, 0, 1, 0, 0);
  t.globalCompositeOperation = 'source-atop';
  t.fillStyle = hex(water, 0.55);
  t.fillRect(0, 0, W, H);
  t.globalCompositeOperation = 'destination-in';
  const fade = t.createLinearGradient(0, LINE, 0, H);
  for (const [at, alpha] of [[0, 0.75], [0.3, 0.45], [1, 0]]) fade.addColorStop(at, `rgba(0,0,0,${alpha})`);
  t.fillStyle = fade;
  t.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'destination-over';
  ctx.drawImage(turned, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
}

const LIGHT = 'risen-light';
function paintLight(ctx: CanvasRenderingContext2D) {
  const light = ctx.createRadialGradient(256, 128, 0, 256, 128, 128);
  for (let i = 0; i <= 60; i++) {
    const r = i / 60;
    const ring = 0.8 + 0.2 * Math.cos(2 * Math.PI * 3.1 * r * r);
    light.addColorStop(r, `rgba(${Math.round(232 - 90 * r)},${Math.round(236 - 90 * r)},255,${(0.9 * ring * (1 - r) ** 1.7).toFixed(3)})`);
  }
  ctx.setTransform(2, 0, 0, 1, -256, 0);
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 512, 256);
}

// Over which share of the route it comes out of the mist, and when the path to it is there. So
// far away the path is not seen at all, in tiles.
const CLEAR = [0.3, 0.94];
const PATH = [0.5, 0.86];
const PATH_FAR = [90, 64];
const ease = ([from, to]: number[], at: number) => {
  const t = Math.min(1, Math.max(0, (at - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

const RINGS = 'risen-rings';
const BREATH_MS = 7000;

export class Risen {
  private readonly picture?: Phaser.GameObjects.Image;
  private readonly rings?: Phaser.GameObjects.Image;
  private readonly light?: Phaser.GameObjects.Image;
  private readonly path: Phaser.GameObjects.Graphics;
  private readonly pieces: Piece[] = [];
  private readonly mixed: boolean;
  private drawnAt = '';

  constructor(scene: Phaser.Scene, private readonly place: RisenPlace) {
    const { kind, epoch } = place;
    const pipeline = airPipeline(scene);
    this.mixed = pipeline !== null;
    if (kind === 'lab' && epoch === 1) {
      if (!scene.textures.exists(LIGHT)) addPaintedTexture(scene.textures, LIGHT, 512, 256, paintLight);
      this.light = scene.add.image(0, 0, LIGHT).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    } else {
      this.picture = scene.add.image(0, 0, this.painted(scene), SHOWN).setVisible(false);
      const { frame: shown } = this.picture;
      this.picture.setOrigin((W / 2 - shown.cutX) / shown.cutWidth, (LINE - shown.cutY) / shown.cutHeight);
      if (pipeline) this.picture.setPipeline(pipeline);
    }
    if (kind === 'mountain' && epoch === 3) {
      if (!scene.textures.exists(RINGS))
        addPaintedTexture(scene.textures, RINGS, 256, 256, (ctx) => {
          ctx.translate(128, 256);
          ctx.scale(128 / RINGS_SIZE.half, 256 / RINGS_SIZE.tall);
          paintRings(ctx);
        });
      this.rings = scene.add.image(0, 0, RINGS).setVisible(false).setOrigin(0.5, 1);
      if (pipeline) this.rings.setPipeline(pipeline);
    }
    this.path = addFastGraphics(scene);
    if (kind === 'mountain') this.layRocks();
    else if (epoch > 1) this.layPlates();
  }

  // The picture of it in this epoch, and the part of it where there is something.
  private painted({ textures }: Phaser.Scene): string {
    const { kind, epoch, water: sea } = this.place;
    const key = `risen-${kind}-${epoch}-${sea.toString(16)}`;
    keepPicture(key, key);
    if (textures.exists(key)) return key;
    const water = WATER[kind][epoch];
    const paint = (ctx: CanvasRenderingContext2D) => {
      ctx.translate(W / 2, LINE);
      ctx.scale(PX, PX);
      ctx.translate(0, water);
      if (kind === 'mountain') paintMountain(ctx, AWAKE[epoch], water);
      else paintLab(ctx, water);
      reflect(ctx, sea);
    };
    const { left, right, top } = kind === 'mountain' ? mountainOver(water) : { left: -WHOLE_HALF, right: WHOLE_HALF, top: 16 - water };
    const [x, y] = [Math.floor(W / 2 + left * PX), Math.max(0, Math.floor(LINE - top * PX))];
    addPaintedTexture(textures, key, W, H, paint, { mips: true }).add(SHOWN, 0, x, y, Math.ceil((right - left) * PX), Math.min(H, LINE + Math.ceil(top * PX * FLAT) + PX) - y);
    return key;
  }

  // The path goes over the land where it leaves it, so this comes after the land is made.
  raisePath() {
    this.path.scene.children.bringToTop(this.path);
  }

  // `air` is the colour of the air on the skyline, and `route` how far along the world the
  // camera is, from 0 to 1.
  follow(camX: number, camY: number, air: number, route: number, now = 0, stoop = 0) {
    const { place, picture, rings, light } = this;
    const { end, drop, kind } = place;
    const [lane, ahead] = [end.x - camX, camY - end.y + RISEN_ROWS];
    const { x, y, scale } = seaPoint(lane, ahead, -drop);
    const tile = TILE_PX * scale;
    const there = ease(CLEAR, route);
    const seen = there > 0;
    // Most of the mist is in how little of it there is, since one colour of the mist over all of
    // it would be a pale block before the dark sea.
    const share = 1 - (0.5 + 0.5 * there) * (1 - seaAir(ahead) * (kind === 'lab' ? 0.45 : 0.72));
    if (picture) {
      picture.setVisible(seen).setPosition(x, y).setScale(tile / PX).setAlpha(this.mixed ? there : there * (1 - share));
      if (this.mixed) mixAir(picture, air, share);
    }
    if (rings) {
      const breath = 0.5 - 0.5 * Math.cos((2 * Math.PI * now) / BREATH_MS);
      rings.setVisible(seen).setPosition(x, y).setDisplaySize(2 * RINGS_SIZE.half * tile, RINGS_SIZE.tall * tile).setAlpha(there * breath * (this.mixed ? 0.75 : 0.75 * (1 - share)));
      if (this.mixed) mixAir(rings, air, share);
    }
    if (light) {
      const [far, near] = [seaPoint(lane, ahead + 13, -drop).y, seaPoint(lane, ahead - 13, -drop).y];
      light.setVisible(seen).setPosition(x, (far + near) / 2).setDisplaySize(44 * tile, 1.25 * (near - far)).setAlpha(there);
    }
    const path = ease(PATH, route) * ease(PATH_FAR, ahead);
    const at = `${camX},${camY},${air},${stoop},${path}`;
    if (at === this.drawnAt) return;
    this.drawnAt = at;
    this.path.clear();
    if (path > 0) this.drawPath(camX, camY, air, path);
  }

  private drawPath(camX: number, camY: number, air: number, there: number) {
    const g = this.path;
    for (const { at, color, alpha, y } of this.pieces) {
      let [low, left, right] = [CANVAS_H, Infinity, -Infinity];
      for (let i = 0; i < 4; i++) {
        const p = seaPoint(at[3 * i] - camX, camY - at[3 * i + 1], at[3 * i + 2]);
        corner[2 * i] = p.x;
        corner[2 * i + 1] = p.y;
        low = Math.min(low, p.y);
        left = Math.min(left, p.x);
        right = Math.max(right, p.x);
      }
      if (low >= CANVAS_H || right < frame.x0 || left > frame.x1) continue;
      g.fillStyle(blend(color, air, 0.8 * seaAir(Math.max(0, camY - y))), alpha * there);
      g.fillTriangle(corner[0], corner[1], corner[2], corner[3], corner[4], corner[5]);
      g.fillTriangle(corner[0], corner[1], corner[4], corner[5], corner[6], corner[7]);
    }
  }

  // A shape of the path, by its points in order around it.
  private lay(points: Point[], color: number, y: number, alpha = 1) {
    for (let i = 1; i + 1 < points.length; i += 2) this.pieces.push({ at: new Float32Array([points[0], points[i], points[i + 1], points[i + 2] ?? points[0]].flat()), color, alpha, y });
  }

  // The way of rock: in the third epoch a broad back of it, all the way to the portal, and
  // before that the stones of it that are out of the water already.
  private layRocks() {
    const { end, shore, drop, epoch, water } = this.place;
    const last = end.y - RISEN_ROWS + 0.2;
    if (epoch === 3) {
      const STEP = 1.4;
      const from = shore + 3.2;
      const count = Math.ceil((from - last) / STEP);
      const rows = Array.from({ length: count + 1 }, (_, i) => {
        const y = Math.max(last, from - i * STEP);
        // It bends slowly, opens toward the mountain, and begins as wide as the road out of
        // the place.
        const bend = (k: number) => 0.42 * Math.sin(0.43 * y + k) + 0.16 * Math.sin(1.07 * y + 2.3 * k);
        const free = Math.min(1, Math.max(0, (shore + 0.6 - y) / 3));
        const half = ROAD_HALF + 1.4 * Math.max(0, 1 - (y - last) / 6) ** 2;
        return { y, a: end.x - half - free * bend(1), b: end.x + half + free * bend(5), c: free * (1 + 0.5 * bend(9)), d: free * (1 + 0.5 * bend(14)) };
      });
      const ribbon = (grow: number, h: number, color: number, alpha = 1) => {
        for (let i = rows.length - 1; i > 0; i--) {
          const [f, n] = [rows[i], rows[i - 1]];
          // On the land there is only its floor.
          if (grow && n.y > shore + 0.9) return;
          this.lay([[f.a - grow * f.c, f.y, h], [f.b + grow * f.d, f.y, h], [n.b + grow * n.d, n.y, h], [n.a - grow * n.c, n.y, h]], color, f.y, alpha);
        }
      };
      ribbon(1.35, -drop, blend(water, FOAM, 0.62));
      ribbon(1.08, -drop, 0x2b2352);
      ribbon(0.45, -0.2, 0x64588e);
      ribbon(0, 0, ROAD_COLOR);
      return;
    }
    const rand = seededRandom(5);
    // So far apart that each stands alone on the picture, also the far ones.
    const count = 6;
    for (let i = count - 1; i >= 0; i--) {
      const t = (i + 0.5) / count;
      const y = epoch === 2 ? shore - 1.4 - (shore - 4 - last) * t ** 1.25 : shore - 3.5 - 0.7 * t * (shore - last);
      const spread = epoch === 2 ? 1.1 : 9;
      this.layStone(end.x + (rand() - 0.5) * spread, y, (epoch === 2 ? 0.8 : 0.55) + (epoch === 2 ? 0.25 : 0.45) * rand(), (epoch === 2 ? 0.2 : 0.3) + (epoch === 2 ? 0.22 : 0.9) * rand(), rand);
    }
  }

  // One stone in the water: the foam round it, its wet sides and its top. A way of stones is
  // flat on top, and a rock out in the sea ends in a tip.
  private layStone(x: number, y: number, r: number, up: number, rand: () => number) {
    const base = -this.place.drop;
    const tip = this.place.epoch === 1;
    const corners = Array.from({ length: 8 }, (_, i) => {
      const a = ((i + 0.5 * rand()) * Math.PI) / 4;
      const far = r * (0.75 + 0.45 * rand());
      return [Math.cos(a) * far, Math.sin(a) * far * 0.85];
    });
    const ring = (grow: number, h: number, dx = 0): Point[] => corners.map(([cx, cy]) => [x + dx + cx * grow, y + cy * grow, h]);
    this.lay(ring(1.3, base), blend(this.place.water, FOAM, 0.5), y);
    const foot = ring(1.1, base);
    const top = ring(tip ? 0.22 : 0.78, base + up, tip ? 0.3 * r * (rand() - 0.3) : 0);
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      const turned = ((i + 0.75) * Math.PI) / 4;
      // The sides that are turned to the camera, lighter on the right.
      if (Math.sin(turned) < -0.2) continue;
      this.lay([foot[i], foot[j], top[j], top[i]], blend(0x1c1640, 0x4c4280, 0.5 + 0.5 * Math.cos(turned)), y);
    }
    this.lay(top, 0x8579b4, y);
  }

  // The way to the Ultralab: plates as straight as the house. In the second epoch the water
  // still stands over some of them.
  private layPlates() {
    const { end, shore, drop, epoch } = this.place;
    const last = end.y - RISEN_ROWS;
    const rand = seededRandom(9);
    const flat = (half: number, y0: number, y1: number, h: number): Point[] => [[end.x - half, y1, h], [end.x + half, y1, h], [end.x + half, y0, h], [end.x - half, y0, h]];
    // It begins on the land, where the road leaves the place.
    const from = epoch === 3 ? shore + 3.2 : shore - 0.4;
    const plate = (y0: number, y1: number, h: number, light: number) => {
      if (y0 < shore + 0.6) this.lay(flat(ROAD_HALF + 0.5, y0, y1, -drop), 0xdfe4ff, y0, 0.35);
      if (y0 <= shore) this.lay([[end.x - ROAD_HALF, y0, h], [end.x + ROAD_HALF, y0, h], [end.x + ROAD_HALF, y0, -drop], [end.x - ROAD_HALF, y0, -drop]], 0x6f6cc4, y0);
      this.lay(flat(ROAD_HALF, y0, y1, h), blend(0x9a98dc, 0xfbfaff, light), y0);
      for (const side of [-1, 1]) {
        const x = end.x + side * (ROAD_HALF - 0.14);
        this.lay([[x - 0.07, y1, h], [x + 0.07, y1, h], [x + 0.07, y0, h], [x - 0.07, y0, h]], 0x9fa4ff, y0, 0.9);
      }
    };
    const LONG = 2.2;
    for (let y = last; y < from; y += LONG) {
      const near = Math.min(from, y + LONG);
      if (epoch === 3) {
        plate(near, y, 0, 1);
        continue;
      }
      const roll = rand();
      if (roll < 0.28) this.lay(flat(ROAD_HALF, near, y, -drop), 0x8f97ff, near, 0.3);
      else plate(near - 0.25, y + 0.25, -drop + 0.06 + 0.24 * roll, 0.35 + 0.4 * roll);
    }
  }
}

const corner = new Float64Array(8);
// The part of a picture where there is something.
const SHOWN = 'shown';
const ROAD_HALF = 1.5;
const ROAD_COLOR = 0xd8c8ee;
const FOAM = 0xbfe2ff;
