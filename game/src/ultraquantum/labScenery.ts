import Phaser from 'phaser';
import { airPipeline, drawPlain, farAirPipeline, mixAir, mixFarAir } from '../art/airPipeline';
import { blend } from '../art/colors';
import { addFastGraphics } from '../art/fastGraphics';
import { ensureFxTextures, FX_TEX } from '../art/fxTextures';
import { CANVAS_W, HORIZON_Y, LANE_PX } from '../art/perspective';
import type { ProjectedPoint } from '../art/perspective';
import { DRAW_DISTANCE_TILES, SKYLINE_Y, TILE_SCALE, projectInto } from '../scenes/overworld/projection';
import { dropOf } from '../scenes/overworld/terrain/landRows';
import { riseAt } from '../scenes/overworld/terrain/relief';
import { LAB_AIR, labGround } from './labCountry';
import { DOOR, FRONT, HOUSE, HOUSE_PX, HOUSE_SHEET, HOUSE_SKY, SIDE, WING, originOf, paintHouse } from './labHouse';
import { INSTRUMENTS, SHEET, footOf, paintInstruments } from './labInstruments';
import { CORRIDOR, DOOR_ROW, MIDDLE, laneOf } from './labMap';
import { BORE, CLOSED, FLOOR, LIGHT_SHEET, RING_SHEET, RING_SIZE, lampAt, paintRingSheets } from './labRing';
import { BACK, BLOCK, CEILING, END_ROW, LabWalls, WALLS, drawEndWall } from './labWalls';


// What stands in the last Lab and over it: the front of the house as long as the player is
// outside, the walls (labWalls.ts), the instruments on the walls between the corridors, on
// both sides of the ring and along the hall, the lamps at the mouths, the ceiling with its
// lamps, and the great ring at the end of the middle corridor. The left side is the mirror
// of the right one. Besides the walls and the ceiling all of it is pictures that are moved,
// one batch for the card.

const TILE_PX = TILE_SCALE * LANE_PX;
const TEN = Array.from({ length: 10 }, (_, i) => i + 1);
// How far away an instrument is still drawn, in tiles, and how much of the air lies
// over it there. Near the camera there is none.
const FARTHEST = 78;
const CLEAR = 8;
const airAt = (ahead: number) => 0.93 * (1 - Math.exp(-Math.max(0, ahead - CLEAR) / 27));

interface Stand {
  kind: number;
  x: number;
  y: number;
  tall: number;
  // How high over the floor its foot is.
  lift: number;
  flip: boolean;
  // Half of its width, in tiles.
  half: number;
}

// What stands on the walls, from the middle to the side, with its height: in turn on the
// end of a wall, level with the ten, and on the wall behind them. So none of them hides one
// of the ten, wherever the player is.
const ON_WALLS: [number, number][] = [[2, 1.5], [1, 1.9], [3, 1.2], [7, 1.7], [2, 1.5], [1, 1.9]];
// The large ones on the lower floor: at both sides of the ring, with nothing behind them,
// and along the outer walls of the hall. Kind, lane, row and height.
const ON_FLOOR: [number, number, number, number][] = [
  [2, 8.4, 12.6, 3], [1, 9.4, 9.4, 5.6], [5, 12.4, 9, 5], [0, 9, 5, 9.2], [5, 12.4, 5, 7.4], [8, 16.6, 10, 3.8], [1, 20.2, 9, 5],
  [7, 24.2, 29, 2.4], [2, 24.2, 33, 2.8], [1, 24.2, 37, 3],
];
let stands: Stand[] | null = null;
function placeStands(): Stand[] {
  const all: Stand[] = [];
  const add = (kind: number, lane: number, y: number, tall: number, lift: number) => {
    const half = (tall * INSTRUMENTS[kind].half) / INSTRUMENTS[kind].tall;
    for (const side of [-1, 1]) all.push({ kind, x: MIDDLE + side * lane, y, tall, lift, flip: side < 0, half });
  };
  WALLS.forEach(({ from, to }, i) => add(ON_WALLS[i][0], (from + to) / 2, i % 2 ? (BACK.north + BACK.south) / 2 : CORRIDOR.north + 1, ON_WALLS[i][1], BLOCK));
  for (const [kind, lane, row, tall] of ON_FLOOR) add(kind, lane, row, tall, 0);
  return all.sort((a, b) => a.y - b.y);
}

// The lamp at the mouth of a corridor: on the end of its outer wall, so high over it.
const MOUTH = { aside: CORRIDOR.half + 1, y: CORRIDOR.south + 0.1, lift: BLOCK + 0.32, ring: 0.62, orb: 0.62, glow: 2.2 };

// The lamps let into the ceiling, in five rows along the house.
const LAMP = { across: 9, half: 1.2, along: 5, long: 3.3 };
const LAMP_NEAR = 18;
const LAMP_FAR = 90;

// The front of the house stands before the row of the door, and its wings a little behind.
// It is whole on the last tile before the door, and it goes within the step onto the next one.
const FRONT_ROW = DOOR_ROW + 0.5;
const WING_ROW = FRONT_ROW - 0.5;
const GOES = { from: 1.4, to: 0.6 };

// The ring, in tiles from one side to the other, and the row in which it stands.
const RING_TILES = 13;
const BEHIND_GATE = 1;
// Its glow in the air goes as the player comes near, where it would cover the picture.
const HALO_ENDS = 14;
const WAVES = 2;
const WAVE_MS = 5200;

const behindLand = (ahead: number) => -5 - ahead / 1000;
// They lie under all that stands on the road, so that the card draws them together: a
// second batch of the same kind in one frame costs it more than all of these pictures.
// Only one in clear air that hides something is drawn between the things of the road, and
// as they are.
const onLand = (ahead: number) => 1 - ahead / 1000;
const WALLS_AT = 0.8;
// The sky before the house lies over that of the hall.
const OUTSIDE_AT = -9.9;

export interface RingState {
  open: boolean;
  // The worlds of the ones that have fallen, whose lamps are lit, and their colours.
  lit: number[];
  colorOf: (world: number) => number;
}

export class LabScenery {
  private readonly images: { stand: Stand; image: Phaser.GameObjects.Image }[];
  private readonly mouths: { x: number; y: number; parts: { image: Phaser.GameObjects.Image; size: number }[] }[];
  private readonly front: { row: number; lane: number; image: Phaser.GameObjects.Image }[];
  private readonly outside: Phaser.GameObjects.Image | null;
  private readonly walls: LabWalls;
  private readonly ceiling: Phaser.GameObjects.Graphics;
  private readonly ring: Phaser.GameObjects.Container;
  private readonly ringParts: { image: Phaser.GameObjects.Image; share: number }[] = [];
  private readonly halo: Phaser.GameObjects.Image;
  private readonly waves: Phaser.GameObjects.Image[] = [];
  private readonly mixed: boolean;
  private readonly air: { near: Phaser.Renderer.WebGL.WebGLPipeline; far: Phaser.Renderer.WebGL.WebGLPipeline } | null;
  private readonly gate: { x: number; y: number };
  private readonly point: ProjectedPoint = { x: 0, y: 0, scale: 1 };

  // `keep`, for the place of a fight, leaves out what stands on a tile that has been
  // cleared. A fight is never outside.
  constructor(scene: Phaser.Scene, { open, lit, colorOf }: RingState, keep?: (x: number, y: number) => boolean) {
    paintInstruments(scene.textures);
    paintRingSheets(scene.textures);
    paintHouse(scene.textures, CANVAS_W, SKYLINE_Y);
    ensureFxTextures(scene);
    const { map } = labGround();
    this.gate = { x: map.gate.x, y: map.gate.y - BEHIND_GATE };
    this.ceiling = addFastGraphics(scene).setDepth(-8);
    const [near, far] = [airPipeline(scene), farAirPipeline(scene)];
    this.air = near && far ? { near, far } : null;
    if (far) this.ceiling.setPipeline(far);
    this.mixed = this.air !== null;
    this.walls = new LabWalls(scene, { colorOf, calm: (world) => lit.includes(world) }, airAt, keep ?? (() => true));
    this.walls.graphics.setDepth(WALLS_AT);
    if (near) this.walls.graphics.setPipeline(near);
    // Something that is only light, in one colour.
    const light = (key: string, x: number, y: number, size: number, color: number) => {
      const image = scene.add.image(x, y - FLOOR, key).setDisplaySize(size, size);
      if (!this.mixed) return image.setTint(color);
      mixAir(image, color, 1);
      return image;
    };
    this.images = (stands ??= placeStands())
      .filter(({ x, y, half, lift }) => (lift ? this.walls.stands(x, y) : !keep || [x - half, x, x + half].every((at) => keep(Math.round(at), Math.round(y)))))
      .map((stand) => {
        const image = scene.add.image(0, 0, SHEET, stand.kind).setOrigin(0.5, footOf(INSTRUMENTS[stand.kind])).setFlipX(stand.flip).setVisible(false);
        return { stand, image };
      });
    this.mouths = TEN.map((world) => ({ x: MIDDLE + laneOf(world) + Math.sign(laneOf(world)) * MOUTH.aside, y: MOUTH.y, world }))
      .filter(({ x, y }) => this.walls.stands(x, y))
      .map(({ x, y, world }) => {
        const part = (key: string, size: number, white: number) => ({ image: light(key, 0, 0, 1, blend(colorOf(world), 0xffffff, white)), size });
        return { x, y, parts: lit.includes(world) ? [part(FX_TEX.glow, MOUTH.glow, 0.1), part(FX_TEX.orb, MOUTH.orb, 0.6)] : [part(FX_TEX.ring, MOUTH.ring, 0.25)] };
      });
    const wing = (side: number) => ({ row: WING_ROW, lane: side * 13, image: scene.add.image(0, 0, HOUSE_SHEET, WING).setOrigin(side < 0 ? 1 : 0, originOf(SIDE.tall)).setFlipX(side < 0) });
    this.outside = keep ? null : drawPlain(scene.add.image(0, 0, HOUSE_SKY).setOrigin(0).setDepth(OUTSIDE_AT));
    this.front = keep ? [] : [wing(-1), wing(1), { row: FRONT_ROW, lane: 0, image: scene.add.image(0, 0, HOUSE_SHEET, FRONT).setOrigin(0.5, originOf(HOUSE.tall)) }];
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
    const { point } = this;
    const door = this.placeFront(camX, camY);
    this.drawCeiling(camX, camY, door === null);
    this.walls.follow(camX, camY, door === null);
    for (const { stand, image } of this.images) {
      const ahead = camY - stand.y;
      const lane = stand.x - camX;
      if (ahead > -1.6 && ahead < FARTHEST) projectInto(point, lane, ahead);
      const size = TILE_PX * point.scale;
      const half = stand.half * size;
      const [left, right] = door ?? [0, CANVAS_W];
      if (ahead < -1.6 || ahead > FARTHEST || point.x + half < left || point.x - half > right) {
        if (image.visible) image.setVisible(false);
        continue;
      }
      const near = this.overLand(ahead);
      const y = point.y - stand.lift * size - (stand.lift ? 0 : riseAt(lane, ahead, point.scale, dropOf('rock')));
      const high = stand.tall * size;
      const hides = ahead < CLEAR && shown.some((s) => s.ahead > ahead && s.foot > y - high && s.right > point.x - half && s.left < point.x + half);
      const { fine, tall } = INSTRUMENTS[stand.kind];
      image.setVisible(true).setPosition(point.x, y).setScale(high / (tall * fine)).setDepth(!near ? behindLand(ahead) : hides ? 30 - ahead : onLand(ahead));
      if (hides) image.clearTint().resetPipeline();
      else {
        this.drawIn(image, near);
        this.inAir(image, airAt(ahead), near ? 0 : ahead);
      }
    }
    for (const { x, y, parts } of this.mouths) {
      const ahead = camY - y;
      const seen = ahead > 0 && ahead < DRAW_DISTANCE_TILES;
      if (seen) projectInto(point, x - camX, ahead);
      const size = TILE_PX * point.scale;
      const [left, right] = door ?? [0, CANVAS_W];
      for (const { image, size: wide } of parts) {
        const visible = seen && point.x + wide * size > left && point.x - wide * size < right;
        if (image.visible !== visible) image.setVisible(visible);
        if (!visible) continue;
        image.setPosition(point.x, point.y - MOUTH.lift * size).setDisplaySize(wide * size, wide * size).setAlpha(1 - 0.5 * airAt(ahead)).setDepth(onLand(ahead));
        this.drawIn(image, true);
      }
    }
    this.placeRing(camX, camY, now);
  }

  // Puts the front of the house before the hall, and gives back from where to where on the
  // canvas its door is open as long as nothing else of the inside is seen.
  // It is drawn as the figures on the road are, which it hides, and without the air: a
  // second batch in the air of the land costs the card as much as the rest of the frame.
  private placeFront(camX: number, camY: number): [number, number] | null {
    const { point } = this;
    const alpha = Math.min(1, Math.max(0, (camY - FRONT_ROW - GOES.to) / (GOES.from - GOES.to)));
    this.outside?.setAlpha(alpha).setVisible(alpha > 0);
    for (const { row, lane, image } of this.front) {
      if (image.visible !== alpha > 0) image.setVisible(alpha > 0);
      if (alpha === 0) continue;
      const ahead = camY - row;
      projectInto(point, MIDDLE + lane - camX, ahead);
      image.setPosition(point.x, point.y).setScale((TILE_PX * point.scale) / HOUSE_PX).setAlpha(alpha).setDepth(30 - ahead);
    }
    if (alpha < 1 || !this.front.length) return null;
    const size = TILE_PX * projectInto(point, 0, camY - FRONT_ROW).scale;
    const at = (lane: number) => CANVAS_W / 2 + (MIDDLE + lane - camX) * size;
    return [at(-DOOR.half), at(DOOR.half)];
  }

  // Everything in the order it lies in, for a picture that is painted once: what is
  // behind the land and what stands on it. The rest is let go.
  layers(): { behind: Phaser.GameObjects.GameObject[]; before: Phaser.GameObjects.GameObject[] } {
    const pictures = [...this.images.map(({ image }) => image), ...this.mouths.flatMap(({ parts }) => parts.map(({ image }) => image))];
    const parts = [this.ceiling, this.walls.graphics, this.halo, this.ring, ...pictures] as (Phaser.GameObjects.Image | Phaser.GameObjects.Container)[];
    const shown = parts.filter((part) => part.visible).sort((a, b) => a.depth - b.depth);
    parts.forEach((part) => part.visible || part.destroy());
    return { behind: shown.filter((part) => part.depth < 0), before: shown.filter((part) => part.depth >= 0) };
  }

  // Whether something stands over the rows of the land and not behind them. Canvas has no
  // far country, and its land fills the canvas up to the skyline, so there all of it does.
  private overLand(ahead: number): boolean {
    return !this.air || ahead < DRAW_DISTANCE_TILES;
  }

  private drawIn(image: Phaser.GameObjects.Image, near: boolean) {
    if (this.air) image.pipeline = near ? this.air.near : this.air.far;
  }

  // `far` is how far away it is past the rows of the land, where nearer land hides it.
  private inAir(image: Phaser.GameObjects.Image, share: number, far: number) {
    if (this.mixed && far) mixFarAir(image, LAB_AIR, share, far);
    else if (this.mixed) mixAir(image, LAB_AIR, share);
    else image.setAlpha(1 - 0.8 * share);
  }

  private placeRing(camX: number, camY: number, now: number) {
    const { ring, halo, point } = this;
    const ahead = camY - this.gate.y;
    const lane = this.gate.x - camX;
    projectInto(point, lane, ahead);
    const near = this.overLand(ahead);
    const { scale } = point;
    const y = point.y - riseAt(lane, ahead, scale);
    const depth = near ? onLand(ahead) : behindLand(ahead);
    this.drawIn(halo, near);
    for (const part of ring.list) this.drawIn(part as Phaser.GameObjects.Image, near);
    const share = 0.62 * airAt(ahead);
    const k = (RING_TILES * TILE_PX * scale) / RING_SIZE;
    // Its light breathes slowly.
    const breath = 0.5 + 0.5 * Math.sin(now / 1500);
    ring.setPosition(point.x, y).setScale(k).setDepth(depth);
    for (const part of this.ringParts) this.inAir(part.image, share * part.share, 0);
    halo.setPosition(point.x, y - FLOOR * k).setDisplaySize(RING_SIZE * k * (2.1 + 0.1 * breath), RING_SIZE * k * (1.8 + 0.1 * breath)).setAlpha(0.85 * Math.min(1, (ahead - HALO_ENDS) / 8)).setVisible(ahead > HALO_ENDS).setDepth(depth - 0.0005);
    this.waves.forEach((wave, i) => {
      const t = (now / WAVE_MS + i / WAVES) % 1;
      const size = 2 * BORE * (0.3 + 1.25 * t);
      wave.setDisplaySize(size, size).setAlpha(0.26 * Math.sin(Math.PI * t) ** 1.2);
    });
  }

  // The wall behind the ring, and from inside the lamps of the ceiling.
  private drawCeiling(camX: number, camY: number, inside: boolean) {
    const g = this.ceiling;
    g.clear();
    drawEndWall(g, camX, camY, 0.75 * airAt(camY - END_ROW));
    if (!inside) return;
    const { across, half, along, long } = LAMP;
    const lift = CEILING * TILE_PX;
    const first = Math.ceil(Math.max(END_ROW, camY - LAMP_FAR) / along);
    const last = Math.floor((camY - LAMP_NEAR) / along);
    for (let j = first; j <= last; j++) {
      const farScale = projectInto(this.point, 0, camY - j * along).scale;
      const nearScale = projectInto(this.point, 0, camY - (j * along + long)).scale;
      const [y0, y1] = [HORIZON_Y - lift * farScale, HORIZON_Y - lift * nearScale];
      if (y0 < 0) continue;
      const share = Math.min(1, Math.max(0, (camY - j * along - LAMP_NEAR) / (LAMP_FAR - LAMP_NEAR)));
      g.fillStyle(blend(0xffffff, LAB_AIR, share), 0.92 * (1 - share) ** 0.8);
      for (let i = -2; i <= 2; i++) {
        const x = MIDDLE + i * across - camX;
        const at = (lane: number, scale: number) => CANVAS_W / 2 + lane * TILE_PX * scale;
        const [ax, bx, cx, dx] = [at(x - half, farScale), at(x + half, farScale), at(x + half, nearScale), at(x - half, nearScale)];
        if (Math.max(bx, cx) < 0 || Math.min(ax, dx) > CANVAS_W) continue;
        g.fillTriangle(ax, y0, bx, y0, cx, y1);
        g.fillTriangle(ax, y0, cx, y1, dx, y1);
      }
    }
  }
}
