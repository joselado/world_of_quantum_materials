import Phaser from 'phaser';
import { airPipeline, mixAir } from '../art/airPipeline';
import { blend, seededRandom } from '../art/colors';
import { addFastGraphics } from '../art/fastGraphics';
import { ensureFxTextures, FX_TEX } from '../art/fxTextures';
import { CANVAS_W, HORIZON_Y, LANE_PX } from '../art/perspective';
import type { ProjectedPoint } from '../art/perspective';
import { DRAW_DISTANCE_TILES, SKYLINE_Y, TILE_SCALE, projectInto } from '../scenes/overworld/projection';
import { dropOf } from '../scenes/overworld/terrain/landRows';
import { riseAt } from '../scenes/overworld/terrain/relief';
import { LAB_AIR, labGround } from './labCountry';
import { INSTRUMENTS, SHEET, footOf, paintInstruments } from './labInstruments';
import { LAB_H, LAB_W, type LabMap } from './labMap';
import { BORE, CLOSED, FLOOR, LIGHT_SHEET, RING_SHEET, RING_SIZE, lampAt, paintRingSheets } from './labRing';

// What stands in the land of the last Lab and over it: the instruments beside the road
// and far beyond it, the ceiling with its lamps, which has no end either, and the great
// ring of the Ultraquantum Core at the end of the road. All of it is pictures that are moved, one
// batch for the card.

const TILE_PX = TILE_SCALE * LANE_PX;
// How far away an instrument is still drawn, in tiles, and how much of the air lies
// over it there. Near the camera there is none.
const FARTHEST = 78;
// The low ones go first, since the others stand before them: how tall one has to be for
// each tile it is away once it is past the land.
const TALL_ENOUGH = 0.085;
const CLEAR = 8;
const airAt = (ahead: number) => 0.93 * (1 - Math.exp(-Math.max(0, ahead - CLEAR) / 27));
// The land curves away past its last row, as in every world (scenes/overworld/farLand.ts).
const sunk = (ahead: number) => (ahead - DRAW_DISTANCE_TILES) ** 2 / 2600;

interface Stand {
  kind: number;
  x: number;
  y: number;
  tall: number;
  flip: boolean;
  // Half of its width, in tiles.
  half: number;
}

// Where everything stands. It is worked out once and is the same on every visit: large
// and small, near and far, none of it on the road, and nothing tall between the camera
// and a piece of road behind it.
let stands: Stand[] | null = null;
function placeStands({ walkable, islands, guardians }: LabMap): Stand[] {
  const rand = seededRandom(1911);
  const isRoad = (x: number, y: number) => !!walkable[y]?.[x];
  const road = walkable.flatMap((row, y) => row.flatMap((open, x) => (open ? [{ x, y }] : [])));
  // How far it is to the road. Asked thousands of times before the land is seen, so it
  // is a plain loop over squares.
  const toRoad = (x: number, y: number) => {
    let best = Infinity;
    for (const r of road) {
      const d = (r.x - x) * (r.x - x) + (r.y - y) * (r.y - y);
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  };
  const all: Stand[] = [];
  const widthOf = (kind: number, tall: number) => (tall * INSTRUMENTS[kind].half) / INSTRUMENTS[kind].tall;
  // How tall something may be here before it hides road that lies behind it.
  const roomAbove = (x: number, y: number, half: number) => {
    for (let k = 1; k <= 13; k++) for (let dx = -Math.ceil(half + 0.4); dx <= Math.ceil(half + 0.4); dx++) if (isRoad(Math.round(x) + dx, Math.round(y) - k)) return 0.75 + 0.27 * k;
    return Infinity;
  };
  // And how tall before one of the ten, whom the camera sees over it from far away: a
  // line from the eye, 4.1 tiles high, to its foot.
  const roomBefore = (x: number, y: number, half: number) =>
    Math.min(...Object.values(guardians).map((g) => (y > g.y && y - g.y < 16 && Math.abs(g.x - x) < half + 1.4 ? (4.1 * (y - g.y)) / (y - g.y + 23) : Infinity)));
  const add = (x: number, y: number, kind: number, tall: number) => all.push({ kind, x, y, tall, flip: rand() < 0.5, half: widthOf(kind, tall) });
  islands.forEach(({ x, y }, i) => add(x, y + 0.5, [0, 8, 2, 6][i % 4], [2.2, 1.5, 1.9, 1.6][i % 4]));
  // The large ones first, and the small ones where there is still room.
  for (const [tries, least, most] of [[700, 6, 13], [1600, 3, 6], [3200, 1.2, 3]]) {
    for (let i = 0; i < tries; i++) {
      const [x, y] = [-34 + rand() * (LAB_W + 68), -62 + rand() * (LAB_H + 64)];
      const off = toRoad(x, y);
      if (off < 1.1 || (least > 3 && off < 0.62 * least)) continue;
      // The small ones keep to the road, where they are seen.
      if (most <= 3 && off > 9) continue;
      const kinds = INSTRUMENTS.flatMap(({ from, to }, k) => (from <= most && to >= least ? [k] : []));
      const kind = kinds[Math.floor(rand() * kinds.length)];
      const { from, to } = INSTRUMENTS[kind];
      let tall = Math.max(from, Math.min(to, least + (most - least) * rand() ** 1.4));
      const half = widthOf(kind, tall);
      tall = Math.min(tall, roomAbove(x, y, half), roomBefore(x, y, half));
      if (tall < from * 0.8) continue;
      // The way to the ring is open to the eye.
      if (y < 6 && Math.abs(x - LAB_W / 2) < 9 + half && y > -30) continue;
      if (all.some((s) => Math.abs(s.x - x) < 0.8 * (s.half + half) + 0.25 && Math.abs(s.y - y) < 0.7 + 0.35 * (s.half + half))) continue;
      add(x, y, kind, tall);
    }
  }
  return all.sort((a, b) => a.y - b.y);
}

// The ceiling: how high it is over the eye, in tiles, and the lamps let into it.
const CEILING = 8.6;
const LAMP = { across: 8, half: 1.25, along: 7.5, long: 5.4 };
const LAMPS = 13;
const LAMP_NEAR = 18;
const LAMP_FAR = 125;

// The ring, in tiles from one side to the other, and the row in which it stands.
const RING_TILES = 13;
const BEHIND_GATE = 1;
// Far away it is larger than it would be, so that it is seen from the door on.
const RING_LAW = 0.36;
// Its glow in the air goes as the player comes near, where it would cover the picture.
const HALO_ENDS = 14;
const WAVES = 2;
const WAVE_MS = 5200;

const behindLand = (ahead: number) => -5 - ahead / 1000;
// They lie under all that stands on the road, so that the card draws them together: a
// second batch of the same kind in one frame costs it more than all of these pictures.
// Only one in clear air that hides something is drawn between the things of the road, and
// as they are. Farther away none stands before one of the ten (placeStands).
const onLand = (ahead: number) => 1 - ahead / 1000;
const FAR_AIR = 'QmFarAir';

export interface RingState {
  open: boolean;
  // The worlds of the ones that have fallen, whose lamps are lit, and their colours.
  lit: number[];
  colorOf: (world: number) => number;
}

export class LabScenery {
  private readonly images: { stand: Stand; image: Phaser.GameObjects.Image }[];
  private readonly ceiling: Phaser.GameObjects.Graphics;
  private readonly ring: Phaser.GameObjects.Container;
  private readonly ringParts: { image: Phaser.GameObjects.Image; share: number }[] = [];
  private readonly halo: Phaser.GameObjects.Image;
  private readonly waves: Phaser.GameObjects.Image[] = [];
  private readonly mixed: boolean;
  private readonly air: { near: Phaser.Renderer.WebGL.WebGLPipeline; far: Phaser.Renderer.WebGL.WebGLPipeline } | null;
  private readonly gate: { x: number; y: number };
  private readonly point: ProjectedPoint = { x: 0, y: 0, scale: 1 };

  // `keep` leaves out what stands on a tile that has been cleared.
  constructor(scene: Phaser.Scene, { open, lit, colorOf }: RingState, keep: (x: number, y: number) => boolean = () => true) {
    paintInstruments(scene.textures);
    paintRingSheets(scene.textures);
    ensureFxTextures(scene);
    const { map } = labGround();
    this.gate = { x: map.gate.x, y: map.gate.y - BEHIND_GATE };
    this.ceiling = addFastGraphics(scene).setDepth(-8);
    const [near, far] = [airPipeline(scene), airPipeline(scene, FAR_AIR)];
    this.air = near && far ? { near, far } : null;
    if (far) this.ceiling.setPipeline(far);
    this.mixed = this.air !== null;
    // Something that is only light, in one colour.
    const light = (key: string, x: number, y: number, size: number, color: number) => {
      const image = scene.add.image(x, y - FLOOR, key).setDisplaySize(size, size);
      if (!this.mixed) return image.setTint(color);
      mixAir(image, color, 1);
      return image;
    };
    this.images = (stands ??= placeStands(map))
      .filter(({ x, y, half }) => [x - half, x, x + half].every((at) => keep(Math.round(at), Math.round(y))))
      .map((stand) => {
        const image = scene.add.image(0, 0, SHEET, stand.kind).setOrigin(0.5, footOf(INSTRUMENTS[stand.kind])).setFlipX(stand.flip).setVisible(false);
        return { stand, image };
      });
    this.halo = light(FX_TEX.glow, 0, 0, 1, 0xffffff);
    // The parts of the ring, in the pixels of its sheet, with the floor at zero.
    const part = (key: string, x: number, y: number, size: number, share = 1) => {
      const image = scene.add.image(x, y - FLOOR, key).setDisplaySize(size, size);
      this.ringParts.push({ image, share });
      return image;
    };
    const parts = [open ? part(LIGHT_SHEET, 0, 0, RING_SIZE, 0.25) : part(CLOSED, 0, 0, RING_SIZE)];
    for (let i = 0; open && i < WAVES; i++) this.waves.push(light(FX_TEX.ring, 0, 0, 1, i % 2 ? 0xb9c4ff : 0xffffff));
    parts.push(part(RING_SHEET, 0, 0, RING_SIZE));
    for (const world of lit) {
      const { x, y } = lampAt(world);
      parts.push(light(FX_TEX.glow, x, y, 150, blend(colorOf(world), 0xffffff, 0.15)));
      parts.push(light(FX_TEX.orb, x, y, 50, blend(colorOf(world), 0xffffff, 0.55)));
    }
    // What lies under the floor is not seen.
    this.ring = scene.add.container(0, 0, [parts[0], ...parts.slice(1), ...this.waves]);
    const bore = this.ringParts[0].image;
    bore.setCrop(0, 0, bore.width, (bore.height * (FLOOR + bore.displayHeight / 2)) / bore.displayHeight);
  }

  // `standing` is what stands on the road.
  follow(camX: number, camY: number, now: number, standing: readonly { x: number; y: number }[] = []) {
    const shown = standing.flatMap(({ x, y }) => {
      const ahead = camY - y;
      if (ahead < 0 || ahead > DRAW_DISTANCE_TILES) return [];
      const { x: at, y: foot, scale } = projectInto(this.point, x - camX, ahead);
      const size = TILE_PX * scale;
      return [{ ahead, left: at - 0.5 * size, right: at + 0.5 * size, foot: foot - riseAt(x - camX, ahead, scale) + 0.1 * size }];
    });
    this.drawCeiling(camX, camY);
    const { point } = this;
    for (const { stand, image } of this.images) {
      const ahead = camY - stand.y;
      if (ahead < -1.6 || ahead > FARTHEST || (ahead > DRAW_DISTANCE_TILES && stand.tall < TALL_ENOUGH * ahead)) {
        if (image.visible) image.setVisible(false);
        continue;
      }
      const lane = stand.x - camX;
      projectInto(point, lane, ahead);
      const half = stand.half * TILE_PX * point.scale;
      if (point.x + half < 0 || point.x - half > CANVAS_W) {
        if (image.visible) image.setVisible(false);
        continue;
      }
      const near = ahead < DRAW_DISTANCE_TILES;
      const y = near ? point.y - riseAt(lane, ahead, point.scale, dropOf('rock')) : SKYLINE_Y + 2 + sunk(ahead) * TILE_PX * point.scale;
      const { fine, tall } = INSTRUMENTS[stand.kind];
      const high = stand.tall * TILE_PX * point.scale;
      const hides = ahead < CLEAR && shown.some((s) => s.ahead > ahead && s.foot > y - high && s.right > point.x - half && s.left < point.x + half);
      image.setVisible(true).setPosition(point.x, y).setScale(high / (tall * fine)).setDepth(!near ? behindLand(ahead) : hides ? 30 - ahead : onLand(ahead));
      if (hides) image.clearTint().resetPipeline();
      else {
        this.drawIn(image, near);
        this.inAir(image, airAt(ahead));
      }
    }
    this.placeRing(camX, camY, now);
  }

  // Everything in the order it lies in, for a picture that is painted once: what is
  // behind the land and what stands on it. The rest is let go.
  layers(): { behind: Phaser.GameObjects.GameObject[]; before: Phaser.GameObjects.GameObject[] } {
    const parts = [this.ceiling, this.halo, this.ring, ...this.images.map(({ image }) => image)] as (Phaser.GameObjects.Image | Phaser.GameObjects.Container)[];
    const shown = parts.filter((part) => part.visible).sort((a, b) => a.depth - b.depth);
    parts.forEach((part) => part.visible || part.destroy());
    return { behind: shown.filter((part) => part.depth < 0), before: shown.filter((part) => part.depth >= 0) };
  }

  private drawIn(image: Phaser.GameObjects.Image, near: boolean) {
    if (this.air) image.pipeline = near ? this.air.near : this.air.far;
  }

  private inAir(image: Phaser.GameObjects.Image, share: number) {
    if (this.mixed) mixAir(image, LAB_AIR, share);
    else image.setAlpha(1 - 0.8 * share);
  }

  private placeRing(camX: number, camY: number, now: number) {
    const { ring, halo, point } = this;
    const ahead = camY - this.gate.y;
    const lane = this.gate.x - camX;
    projectInto(point, lane, ahead);
    const near = ahead < DRAW_DISTANCE_TILES;
    let { scale } = point;
    let y = point.y - riseAt(lane, ahead, scale);
    if (!near) {
      const last = projectInto({ x: 0, y: 0, scale: 1 }, 0, DRAW_DISTANCE_TILES).scale;
      scale = last * (scale / last) ** RING_LAW;
      y = SKYLINE_Y + 3;
    }
    const depth = near ? onLand(ahead) : behindLand(ahead);
    this.drawIn(halo, near);
    for (const part of ring.list) this.drawIn(part as Phaser.GameObjects.Image, near);
    const share = 0.62 * airAt(ahead);
    const k = (RING_TILES * TILE_PX * scale) / RING_SIZE;
    // Its light breathes slowly.
    const breath = 0.5 + 0.5 * Math.sin(now / 1500);
    ring.setPosition(point.x, y).setScale(k).setDepth(depth);
    for (const part of this.ringParts) this.inAir(part.image, share * part.share);
    halo.setPosition(point.x, y - FLOOR * k).setDisplaySize(RING_SIZE * k * (2.1 + 0.1 * breath), RING_SIZE * k * (1.8 + 0.1 * breath)).setAlpha(0.85 * Math.min(1, (ahead - HALO_ENDS) / 8)).setVisible(ahead > HALO_ENDS).setDepth(depth - 0.0005);
    this.waves.forEach((wave, i) => {
      const t = (now / WAVE_MS + i / WAVES) % 1;
      const size = 2 * BORE * (0.3 + 1.25 * t);
      wave.setDisplaySize(size, size).setAlpha(0.26 * Math.sin(Math.PI * t) ** 1.2);
    });
  }

  private drawCeiling(camX: number, camY: number) {
    const g = this.ceiling;
    g.clear();
    const { across, half, along, long } = LAMP;
    const lift = CEILING * TILE_PX;
    const first = Math.floor((camY - LAMP_FAR) / along);
    const last = Math.floor((camY - LAMP_NEAR) / along);
    const middle = Math.round((camX - LAB_W / 2) / across);
    for (let j = first; j <= last; j++) {
      const farScale = projectInto(this.point, 0, camY - j * along).scale;
      const nearScale = projectInto(this.point, 0, camY - (j * along + long)).scale;
      const [y0, y1] = [HORIZON_Y - lift * farScale, HORIZON_Y - lift * nearScale];
      if (y0 < 0) continue;
      const share = Math.min(1, Math.max(0, (camY - j * along - LAMP_NEAR) / (LAMP_FAR - LAMP_NEAR)));
      g.fillStyle(blend(0xffffff, LAB_AIR, share), 0.92 * (1 - share) ** 0.8);
      for (let i = middle - LAMPS; i <= middle + LAMPS; i++) {
        const x = LAB_W / 2 + i * across - camX;
        const at = (lane: number, scale: number) => CANVAS_W / 2 + lane * TILE_PX * scale;
        const [ax, bx, cx, dx] = [at(x - half, farScale), at(x + half, farScale), at(x + half, nearScale), at(x - half, nearScale)];
        if (Math.max(bx, cx) < 0 || Math.min(ax, dx) > CANVAS_W) continue;
        g.fillTriangle(ax, y0, bx, y0, cx, y1);
        g.fillTriangle(ax, y0, cx, y1, dx, y1);
      }
    }
  }
}
