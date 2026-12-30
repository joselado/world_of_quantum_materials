import type Phaser from 'phaser';
import { blend } from '../art/colors';
import { hex, polygon, vertical, type Ctx } from '../art/labRoom';
import { addPaintedTexture } from '../art/paintedTexture';
import { keepPicture } from '../art/keptPictures';
import { paintQuantumSky, veil } from './quantumSky';

// The house of the last Lab from outside, seen straight from the front and the same on
// both sides of its axis. It is of the steel and the glass of its hall: two parts that
// rise to the outside, a wide sweep of glass between them, open like a fan, and a low
// wing with one row of light at each side. The light in the glass is that of two waves
// which leave the two sides of the ring at the same time (`wave`), brighter where they add
// up and dark where they cancel. The house is one sheet with two frames, and the sky over
// it a picture of its own. Each is painted once.

export const HOUSE_SHEET = 'last-lab-house';
export const HOUSE_SKY = 'last-lab-house-sky';
export const FRONT = 'front';
export const WING = 'wing';

// Pixels of the sheet for a tile, and the frames in tiles: half of the width of the front
// or the length of a wing, and the height, with a little room under the foot.
export const HOUSE_PX = 56;
const PX = HOUSE_PX;
const UNDER = 0.4;
export const HOUSE = { half: 17, tall: 9.6 };
export const SIDE = { long: 22, tall: 4.7 };
export const DOOR = { half: 2.55, tall: 4.75 };

const [DARK, STEEL_FOOT, STEEL_TOP, PALE_STEEL] = [0x1b1748, 0x34357a, 0x7376c4, 0xa9aee6];
const [GLASS, VIOLET, LIGHT] = [0x4238a4, 0xa390ff, 0xf4f1ff];

export const originOf = (tall: number) => tall / (tall + UNDER);

// The waves. The two sides of the ring are `APART` tiles from the axis and `HIGH` over
// the floor, and both start in step. `x` is counted from the axis, `y` up or away from the
// ring. The first number is the height of the sum at one moment, from -1 to 1, and the
// second how strong the light is there on average, from 0 to 1.
const [APART, HIGH, LENGTH] = [1.8, 2.3, 1.3];
export function wave(x: number, y: number): [number, number] {
  const k = (2 * Math.PI) / LENGTH;
  const [a, b] = [Math.hypot(x - APART, y), Math.hypot(x + APART, y)];
  return [(Math.cos(k * a) + Math.cos(k * b)) / 2, Math.cos((k * (a - b)) / 2) ** 2];
}

// Curves over the place `x` from the axis, in tiles over the ground.
const HALF = 16;
const dip = (x: number) => (x / HALF) ** 2;
const rim = (x: number) => 7.35 + 1.75 * dip(x);
const sill = (x: number) => 2.9 + 1.5 * dip(x);
const ROWS = 5;

function curve(ctx: Ctx, over: (x: number) => number, from: number, to: number, first = false) {
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const x = from + ((to - from) * i) / steps;
    if (first && i === 0) ctx.moveTo(x, -over(x));
    else ctx.lineTo(x, -over(x));
  }
}
function band(ctx: Ctx, upper: (x: number) => number, lower: (x: number) => number, half: number) {
  ctx.beginPath();
  curve(ctx, upper, -half, half, true);
  curve(ctx, lower, half, -half);
  ctx.closePath();
}
// A line of light along the path that was drawn last.
function lit(ctx: Ctx, width: number, alpha: number, color = LIGHT) {
  for (const [w, a] of [[4.5, 0.16], [2.2, 0.34], [1, 1]]) {
    ctx.strokeStyle = hex(w > 1 ? blend(color, VIOLET, 0.6) : color, a * alpha);
    ctx.lineWidth = w * width;
    ctx.stroke();
  }
}

// The light that a window throws on what is round it.
function shine(ctx: Ctx, x: number, y: number, rx: number, ry: number, alpha: number, color = VIOLET) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  for (const [at, k] of [[0, 1], [0.4, 0.45], [0.75, 0.1], [1, 0]]) g.addColorStop(at, hex(color, alpha * k));
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

// The waves in dark glass, from one place to another, painted on a coarse grid,
// which is still 18 places to a wavelength.
function waves(ctx: Ctx, x0: number, x1: number, low: number, high: number) {
  const px = PX / 4;
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.ceil((x1 - x0) * px), height: Math.ceil((high - low) * px) });
  const own = canvas.getContext('2d')!;
  const image = own.createImageData(canvas.width, canvas.height);
  const tones = Array.from({ length: 256 }, (_, i) => {
    const t = i / 255;
    return t < 0.4 ? blend(GLASS, VIOLET, t / 0.4) : blend(VIOLET, LIGHT, Math.min(1, (t - 0.4) / 0.4));
  });
  for (let j = 0, at = 0; j < canvas.height; j++) {
    for (let i = 0; i < canvas.width; i++, at += 4) {
      const [now, strong] = wave(x0 + i / px, high - j / px - HIGH);
      const c = tones[Math.round(255 * (0.22 + 0.78 * strong) * (0.42 + 0.58 * Math.max(0, now)))];
      image.data[at] = c >> 16;
      image.data[at + 1] = (c >> 8) & 255;
      image.data[at + 2] = c & 255;
      image.data[at + 3] = 255;
    }
  }
  own.putImageData(image, 0, 0);
  ctx.drawImage(canvas, x0, -high, canvas.width / px, canvas.height / px);
}

// The joints between the plates of steel follow the fronts that go out from the ring.
function joints(ctx: Ctx, alpha: number) {
  for (let r = 3.2; r < 19; r += LENGTH) {
    ctx.beginPath();
    ctx.arc(0, -HIGH, r, Math.PI, 2 * Math.PI);
    ctx.moveTo(-r, -HIGH);
    ctx.lineTo(-r, 0);
    ctx.moveTo(r, -HIGH);
    ctx.lineTo(r, 0);
    lit(ctx, 0.025, alpha);
  }
}

// Between the outer edges of the two parts that rise.
function fan(ctx: Ctx) {
  polygon(ctx, [[-16.6, -9.4], [16.6, -9.4], [14.4, 0], [-14.4, 0]]);
  ctx.clip();
}

function paintFront(ctx: Ctx) {
  // The dark steel behind the door.
  ctx.save();
  band(ctx, (x) => sill(x) + 0.1, () => 0, 14.4);
  ctx.clip();
  ctx.fillStyle = vertical(ctx, -4.5, 0, [[0, hex(blend(STEEL_FOOT, STEEL_TOP, 0.25))], [1, hex(blend(DARK, STEEL_FOOT, 0.35))]]);
  ctx.fillRect(-15, -5, 30, 5);
  joints(ctx, 0.32);
  ctx.restore();
  // The fan of glass, cut into rows that hang through as its rim does.
  ctx.save();
  fan(ctx);
  band(ctx, rim, sill, HALF);
  ctx.clip();
  waves(ctx, -HALF, HALF, 2.8, 9.2);
  for (let row = 1; row < ROWS; row++) {
    const at = (x: number) => sill(x) + ((rim(x) - sill(x)) * row) / ROWS;
    band(ctx, (x) => at(x) + 0.07, (x) => at(x) - 0.07, HALF);
    ctx.fillStyle = hex(blend(DARK, STEEL_FOOT, 0.6));
    ctx.fill();
    ctx.beginPath();
    curve(ctx, (x) => at(x) + 0.07, -HALF, HALF, true);
    lit(ctx, 0.035, 0.55);
  }
  ctx.restore();
  ctx.save();
  fan(ctx);
  for (const [over, w, a] of [[rim, 0.09, 1], [sill, 0.05, 0.7]] as const) {
    ctx.beginPath();
    curve(ctx, over, -HALF, HALF, true);
    lit(ctx, w, a);
  }
  ctx.restore();
  // The parts that rise to the outside, each with a smaller one of dark glass before it.
  for (const side of [-1, 1]) {
    const x = (d: number) => side * d;
    const sweep = (tipX: number, tipY: number, footX: number, bend: [number, number]) => {
      ctx.beginPath();
      ctx.moveTo(x(tipX), -tipY);
      ctx.quadraticCurveTo(x(bend[0]), -bend[1], x(footX), 0);
    };
    ctx.save();
    sweep(16.6, 9.4, 4.4, [9.6, 1.9]);
    ctx.lineTo(x(14.4), 0);
    ctx.closePath();
    ctx.fillStyle = vertical(ctx, -9.4, 0, [[0, hex(blend(STEEL_TOP, PALE_STEEL, 0.55))], [0.45, hex(STEEL_TOP)], [1, hex(STEEL_FOOT)]]);
    ctx.fill();
    ctx.clip();
    // Its outer face turns away and takes the light of the sky.
    polygon(ctx, [[x(16.6), -9.4], [x(12.3), 0], [x(17), 0], [x(17), -9.4]]);
    ctx.fillStyle = vertical(ctx, -9.4, 0, [[0, hex(PALE_STEEL, 0.75)], [1, hex(STEEL_TOP, 0.5)]]);
    ctx.fill();
    joints(ctx, 0.36);
    shine(ctx, x(8.4), -3.8, 3.8, 3.4, 0.45);
    ctx.restore();
    sweep(16.6, 9.4, 4.4, [9.6, 1.9]);
    lit(ctx, 0.09, 1);
    ctx.beginPath();
    ctx.moveTo(x(16.6), -9.4);
    ctx.lineTo(x(14.4), 0);
    lit(ctx, 0.04, 0.6);
    ctx.save();
    sweep(11.4, 3.7, 4.1, [7.4, 0.9]);
    ctx.lineTo(x(10.6), 0);
    ctx.closePath();
    ctx.fillStyle = vertical(ctx, -3.7, 0, [[0, hex(blend(GLASS, VIOLET, 0.45))], [1, hex(DARK)]]);
    ctx.fill();
    ctx.clip();
    joints(ctx, 0.2);
    ctx.restore();
    sweep(11.4, 3.7, 4.1, [7.4, 0.9]);
    lit(ctx, 0.05, 0.85);
  }
  // The door: a frame of steel round an opening through which the hall is seen.
  const { half, tall } = DOOR;
  const FRAME = 0.32;
  shine(ctx, 0, -2.6, 5, 4, 0.6);
  ctx.fillStyle = vertical(ctx, -tall - FRAME, 0, [[0, hex(PALE_STEEL)], [0.25, hex(STEEL_TOP)], [1, hex(STEEL_FOOT)]]);
  ctx.fillRect(-half - FRAME, -tall - FRAME, 2 * (half + FRAME), tall + FRAME);
  for (const [out, w, a] of [[FRAME, 0.03, 0.6], [0, 0.09, 1]]) {
    ctx.beginPath();
    ctx.moveTo(-half - out, 0);
    ctx.lineTo(-half - out, -tall - out);
    ctx.lineTo(half + out, -tall - out);
    ctx.lineTo(half + out, 0);
    lit(ctx, w, a);
  }
  ctx.clearRect(-half, -tall, 2 * half, tall + 1);
}

// A wing, from the wall of the house at the left to its far end, with one row of light in
// which the waves go on.
function paintWing(ctx: Ctx) {
  const { long, tall } = SIDE;
  ctx.fillStyle = vertical(ctx, -tall, 0, [[0, hex(blend(STEEL_TOP, PALE_STEEL, 0.3))], [0.4, hex(STEEL_TOP)], [1, hex(STEEL_FOOT)]]);
  ctx.fillRect(0, -tall, long, tall);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, -3.75, long, 1.6);
  ctx.clip();
  ctx.translate(-13, 0);
  waves(ctx, 13, 13 + long, 2.15, 3.75);
  ctx.restore();
  for (let x = 1; x < long; x += 2 * LENGTH) {
    ctx.beginPath();
    ctx.moveTo(x, -tall);
    ctx.lineTo(x, 0);
    lit(ctx, 0.025, 0.4);
  }
  for (const [y, w, a] of [[-tall + 0.05, 0.08, 1], [-3.75, 0.035, 0.7], [-2.15, 0.035, 0.7], [-0.9, 0.025, 0.4]]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(long, y);
    lit(ctx, w, a);
  }
}

// The whole house in one picture, with the light of its hall in the door, for when it is seen
// from far away (farHouse.ts). In tiles, with the middle of its foot at zero.
const WING_FROM = 13;
export const WHOLE_HALF = WING_FROM + SIDE.long;
export function paintWholeHouse(ctx: Ctx) {
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.translate(WING_FROM, 0);
    paintWing(ctx);
    ctx.restore();
  }
  paintFront(ctx);
  ctx.fillStyle = hex(LIGHT);
  ctx.fillRect(-DOOR.half, -DOOR.tall, 2 * DOOR.half, DOOR.tall);
}

// The sky before the house is that of the ultraquantum worlds, with its white light on the
// axis, behind the fan.
const SKY = {
  ramp: [[0, 0x5560d4], [0.35, 0x858cf2], [0.68, 0xb9b0fc], [0.9, 0xdfd4ff], [1, 0xe9e3ff]] as [number, number][],
  veils: [veil(0.62, 0.66, 0x8fe0ff, 0.42, 3.1), veil(0.8, 0.6, 0xc096ff, 0.42, 5.2), veil(0.46, 0.42, 0xffffff, 0.26, 1.6)],
  glowing: true,
  ring: 0xf0ecff,
  ringLight: 0.7,
  sun: 1.6,
  stars: 60,
};
const SKY_H = 124;

export function paintHouse(textures: Phaser.Textures.TextureManager, width: number, horizonY: number) {
  keepPicture(HOUSE_SHEET, HOUSE_SHEET, HOUSE_SKY);
  if (textures.exists(HOUSE_SHEET)) return;
  addPaintedTexture(textures, HOUSE_SKY, width, SKY_H, (ctx) => paintQuantumSky(ctx, SKY, { x0: 0, x1: width, top: 0, horizonY, sunX: 0.5 }));
  const frames: [string, number, number, number, number, (ctx: Ctx) => void][] = [
    // name, the row in the sheet, width, height, the axis in it, and what paints it
    [FRONT, 0, 2 * HOUSE.half, HOUSE.tall, HOUSE.half, paintFront],
    [WING, 600, SIDE.long, SIDE.tall, 0, paintWing],
  ];
  const texture = addPaintedTexture(
    textures,
    HOUSE_SHEET,
    2048,
    1024,
    (ctx) => {
      for (const [, y, w, h, axis, paint] of frames) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, y, w * PX, (h + UNDER) * PX);
        ctx.clip();
        ctx.translate(axis * PX, y + h * PX);
        ctx.scale(PX, PX);
        paint(ctx);
        ctx.restore();
      }
    },
    { mips: true }
  );
  for (const [name, y, w, h] of frames) texture.add(name, 0, 0, y, w * PX, (h + UNDER) * PX);
}
