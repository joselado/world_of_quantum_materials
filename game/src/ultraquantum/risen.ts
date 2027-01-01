import Phaser from 'phaser';
import { airPipeline, mixAir } from '../art/airPipeline';
import { blend, seededRandom } from '../art/colors';
import { keepPicture } from '../art/keptPictures';
import { LANE_PX } from '../art/perspective';
import { addPaintedTexture } from '../art/paintedTexture';
import { CANVAS_H } from '../config/screen';
import { TILE_SCALE, frame } from '../scenes/overworld/projection';
import { seaAir, seaPoint } from '../scenes/overworld/sea';
import { hex } from '../art/labRoom';
import { DOOR, WHOLE_HALF, paintWholeHouse } from './labHouse';
import { MOUNTAINS, paintMountain, type MountainName } from './mountain';
import type { QuantumEpoch } from './rules';

// What stands in the sea behind the map of the worlds, at the end of World 10: on the original
// road the mountain with the portal (mountain.ts), and on the ultraquantum one the Ultralab
// (labHouse.ts), each with the path that leads to it. They rise out of the water from one epoch
// to the next. In the first there are some rocks, or a light under the water, in the second
// they are half out, and in the third one walks across. Each epoch has its own height, and
// nothing rises before the player's eyes.
//
// The thing is one picture with its reflection, painted once as far as it stands out of the
// water. The path is drawn when the camera moves.

const TILE_PX = TILE_SCALE * LANE_PX;
const PX = 22;
const [W, H] = [2048, 512];
// The line of the water on the picture. Under it is the reflection, which is so much flatter.
const LINE = 366;
const FLAT = 0.75;
// So many rows behind the middle of the place.
export const RISEN_ROWS = 30;
// How high the water stands on each of them in an epoch, in tiles. Of the mountain the first
// epoch shows so much of its highest top.
const TIP = 2.9;
const WATER = { mountain: { 2: 4.9, 3: 0 }, lab: { 2: 3.7, 3: 0 } } as const;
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
  outline?: MountainName;
}

const topOf = (name: MountainName) => Math.max(...MOUNTAINS[name].tops.map(([, y]) => y));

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

export class Risen {
  private readonly picture?: Phaser.GameObjects.Image;
  private readonly light?: Phaser.GameObjects.Image;
  private readonly path: Phaser.GameObjects.Graphics;
  private readonly mixed: boolean;
  private drawnAt = '';

  constructor(scene: Phaser.Scene, private readonly place: RisenPlace) {
    const { kind, epoch, outline = 'massif' } = place;
    const pipeline = airPipeline(scene);
    this.mixed = pipeline !== null;
    if (kind === 'lab' && epoch === 1) {
      if (!scene.textures.exists(LIGHT)) addPaintedTexture(scene.textures, LIGHT, 512, 256, paintLight);
      this.light = scene.add.image(0, 0, LIGHT).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
    } else {
      const water = epoch === 1 ? topOf(outline) - TIP : WATER[kind][epoch];
      const key = `risen-${kind}-${kind === 'mountain' ? outline : ''}-${epoch}`;
      keepPicture(key, key);
      if (!scene.textures.exists(key)) {
        addPaintedTexture(
          scene.textures,
          key,
          W,
          H,
          (ctx) => {
            ctx.translate(W / 2, LINE);
            ctx.scale(PX, PX);
            ctx.translate(0, water);
            if (kind === 'mountain') paintMountain(ctx, outline, AWAKE[epoch], water);
            else paintLab(ctx, water);
            reflect(ctx, place.water);
          },
          { mips: true }
        );
      }
      this.picture = scene.add.image(0, 0, key).setVisible(false).setOrigin(0.5, LINE / H);
      if (pipeline) this.picture.setPipeline(pipeline);
    }
    this.path = scene.add.graphics();
  }

  // The path goes over the land where it leaves it, so this comes after the land is made.
  raisePath() {
    this.path.scene.children.bringToTop(this.path);
  }

  // `air` is the colour of the air on the skyline.
  follow(camX: number, camY: number, air: number, stoop = 0) {
    const { place, picture, light } = this;
    const { end, drop, kind } = place;
    const [lane, ahead] = [end.x - camX, camY - end.y + RISEN_ROWS];
    const { x, y, scale } = seaPoint(lane, ahead, -drop);
    const tile = TILE_PX * scale;
    const seen = ahead < 90;
    const share = seaAir(ahead) * (kind === 'lab' ? 0.45 : 0.72);
    if (picture) {
      picture.setVisible(seen).setPosition(x, y).setScale(tile / PX);
      if (this.mixed) mixAir(picture, air, share);
      else picture.setAlpha(1 - share);
    }
    if (light) {
      const [far, near] = [seaPoint(lane, ahead + 13, -drop).y, seaPoint(lane, ahead - 13, -drop).y];
      light.setVisible(seen).setPosition(x, (far + near) / 2).setDisplaySize(44 * tile, 1.25 * (near - far));
    }
    const at = `${camX},${camY},${air},${stoop}`;
    if (at === this.drawnAt) return;
    this.drawnAt = at;
    this.path.clear();
    if (!seen) return;
    if (place.kind === 'mountain') this.drawRocks(camX, camY, air);
    else if (place.epoch > 1) this.drawPlates(camX, camY, air);
  }

  // A shape on the water or over it, by its points in tiles and the height they have over the road.
  private shape(points: [number, number, number][], camX: number, camY: number, color: number, alpha = 1) {
    const g = this.path;
    const pts: Phaser.Types.Math.Vector2Like[] = [];
    let high = CANVAS_H;
    for (const [px, py, h] of points) {
      const p = seaPoint(px - camX, camY - py, h);
      pts.push({ x: p.x, y: p.y });
      high = Math.min(high, p.y);
    }
    if (high >= CANVAS_H || pts.every((p) => p.x! < frame.x0) || pts.every((p) => p.x! > frame.x1)) return;
    g.fillStyle(color, alpha).fillPoints(pts, true);
  }

  // The way of rock: in the third epoch a broad back of it, all the way to the portal, and
  // before that the stones of it that are out of the water already.
  private drawRocks(camX: number, camY: number, air: number) {
    const { end, shore, drop, epoch, water } = this.place;
    const last = end.y - RISEN_ROWS + 0.2;
    const rand = seededRandom(5);
    const shown = (color: number, y: number) => blend(color, air, 0.8 * seaAir(Math.max(0, camY - y)));
    if (epoch === 3) {
      const STEP = 0.6;
      const from = shore + 3.2;
      const rows = Array.from({ length: Math.ceil((from - last) / STEP) + 1 }, (_, i) => {
        const y = Math.max(last, from - i * STEP);
        const wave = (k: number) => 0.5 * Math.sin(0.8 * y + k) + 0.34 * Math.sin(1.9 * y + 2.3 * k) + 0.24 * (rand() - 0.5);
        // It opens toward the mountain, and begins as wide as the road out of the place.
        const free = Math.min(1, Math.max(0, (shore + 0.6 - y) / 2));
        const half = ROAD_HALF + 1.4 * Math.max(0, 1 - (y - last) / 6) ** 2;
        return { y, a: end.x - half - 0.45 * free * wave(1), b: end.x + half + 0.45 * free * wave(5), c: free * (0.95 + 0.35 * wave(9)), d: free * (0.95 + 0.35 * wave(14)) };
      });
      const ribbon = (grow: number, h: number, color: number, alpha = 1) => {
        for (let i = rows.length - 1; i > 0; i--) {
          const [f, n] = [rows[i], rows[i - 1]];
          // On the land there is only its floor.
          if (grow && n.y > shore + 0.6) return;
          this.shape([[f.a - grow * f.c, f.y, h], [f.b + grow * f.d, f.y, h], [n.b + grow * n.d, n.y, h], [n.a - grow * n.c, n.y, h]], camX, camY, shown(color, f.y), alpha);
        }
      };
      ribbon(1.75, -drop, blend(water, 0x6aa8f0, 0.45), 0.35);
      ribbon(1.2, -drop, FOAM, 0.7);
      ribbon(1.05, -drop, 0x2b2352);
      ribbon(0.62, -0.28, 0x4c4280);
      ribbon(0.3, -0.1, 0x85789f);
      ribbon(0, 0, ROAD_COLOR);
      return;
    }
    const count = epoch === 2 ? 19 : 6;
    const stones = Array.from({ length: count }, (_, i) => {
      const t = epoch === 2 ? (i + 0.5) / count : 0.16 + (0.7 * i) / count;
      const spread = epoch === 2 ? 1.5 : 9;
      return { x: end.x + (rand() - 0.5) * spread, y: shore - 0.6 - t * (shore - 1.5 - last), r: (epoch === 2 ? 0.8 : 0.55) + 0.55 * rand(), up: 0.16 + (epoch === 2 ? 0.3 : 0.55) * rand(), seed: rand() };
    }).sort((a, b) => a.y - b.y);
    for (const { x, y, r, up, seed } of stones) this.stone(x, y, r, up, seed, camX, camY, shown);
  }

  // One stone in the water: the foam round it, its wet sides and its top.
  private stone(x: number, y: number, r: number, up: number, seed: number, camX: number, camY: number, shown: (color: number, y: number) => number) {
    const { drop } = this.place;
    const rand = seededRandom(Math.floor(seed * 1e6));
    const corners = Array.from({ length: 8 }, (_, i) => {
      const a = ((i + 0.5 * rand()) * Math.PI) / 4;
      const far = r * (0.75 + 0.45 * rand());
      return [Math.cos(a) * far, Math.sin(a) * far * 0.85];
    });
    const ring = (grow: number, h: number): [number, number, number][] => corners.map(([dx, dy]) => [x + dx * grow, y + dy * grow, h]);
    const base = -drop;
    this.shape(ring(1.32, base), camX, camY, shown(FOAM, y), 0.55);
    // A way of stones is flat on top, and a rock out in the sea ends in a tip.
    const tip = this.place.epoch === 1;
    const [lx, ly] = tip ? [0.25 * r * (rand() - 0.3), -0.1 * r] : [0, 0];
    const foot = ring(1.1, base);
    const top = corners.map(([dx, dy], i): [number, number, number] => [x + lx + dx * (tip ? 0.24 : 0.78), y + ly + dy * (tip ? 0.24 : 0.78), base + up * (tip ? 2 + 0.5 * Math.sin(i + seed) : 1)]);
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      // The sides that are turned to the camera, lighter on the right.
      const facing = Math.sin(((i + 0.75) * Math.PI) / 4);
      if (facing < -0.2) continue;
      this.shape([foot[i], foot[j], top[j], top[i]], camX, camY, shown(blend(0x1c1640, 0x4c4280, 0.5 + 0.5 * Math.cos(((i + 0.75) * Math.PI) / 4)), y));
    }
    this.shape(top, camX, camY, shown(0x8579b4, y));
  }

  // The way to the Ultralab: plates as straight as the house. In the second epoch the water
  // still stands over some of them.
  private drawPlates(camX: number, camY: number, air: number) {
    const { end, shore, drop, epoch } = this.place;
    const last = end.y - RISEN_ROWS;
    const shown = (color: number, y: number) => blend(color, air, 0.8 * seaAir(Math.max(0, camY - y)));
    const rand = seededRandom(9);
    // It begins on the land, where the road leaves the place.
    const from = epoch === 3 ? shore + 3.2 : shore - 0.4;
    const plate = (y0: number, y1: number, h: number, light: number) => {
      const quad = (half: number, at: number): [number, number, number][] => [[end.x - half, y1, at], [end.x + half, y1, at], [end.x + half, y0, at], [end.x - half, y0, at]];
      if (y0 < shore + 0.6) this.shape(quad(ROAD_HALF + 0.5, -drop), camX, camY, shown(0xdfe4ff, y0), 0.35);
      if (y0 <= shore) this.shape([[end.x - ROAD_HALF, y0, h], [end.x + ROAD_HALF, y0, h], [end.x + ROAD_HALF, y0, -drop], [end.x - ROAD_HALF, y0, -drop]], camX, camY, shown(0x6f6cc4, y0));
      this.shape(quad(ROAD_HALF, h), camX, camY, shown(blend(0x9a98dc, 0xfbfaff, light), y0));
      for (const side of [-1, 1]) {
        const x = end.x + side * (ROAD_HALF - 0.14);
        this.shape([[x - 0.07, y1, h], [x + 0.07, y1, h], [x + 0.07, y0, h], [x - 0.07, y0, h]], camX, camY, shown(0x9fa4ff, y0), 0.9);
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
      if (roll < 0.28) this.shape([[end.x - ROAD_HALF, y, -drop], [end.x + ROAD_HALF, y, -drop], [end.x + ROAD_HALF, near, -drop], [end.x - ROAD_HALF, near, -drop]], camX, camY, shown(0x8f97ff, near), 0.3);
      else plate(near - 0.25, y + 0.25, -drop + 0.06 + 0.24 * roll, 0.35 + 0.4 * roll);
    }
  }
}

const ROAD_HALF = 1.5;
const ROAD_COLOR = 0xd8c8ee;
const FOAM = 0xbfe2ff;
