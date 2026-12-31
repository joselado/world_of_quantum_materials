import type Phaser from 'phaser';
import { blend } from '../art/colors';
import { FX_TEX } from '../art/fxTextures';
import { hex, polygon, vertical, type Ctx } from '../art/labRoom';
import { addPaintedTexture } from '../art/paintedTexture';
import { keepPicture } from '../art/keptPictures';

// The great ring of the Ultraquantum Core at the end of the land of the last Lab, half as wide
// as the frame when one stands before it. It stands in the floor, so that the road
// runs into its bore. Ten lamps lie around it, one for each of the ten.

export const RING_SHEET = 'last-lab-ring';
export const CLOSED = 'last-lab-iris';
export const LIGHT_SHEET = 'last-lab-heart';
const SIZE = 1024;
const MID = SIZE / 2;
// Of the sheet: the middle line of the torus, half of its thickness, and the bore.
const R = 416;
const W = 84;
export const BORE = R - W;
// From the middle of the ring down to the floor.
export const FLOOR = 318;
export const RING_SIZE = SIZE;
const LIGHT = 0xe6deff;
const VIOLET = 0xb49cff;
const EDGE = '#0c0e1f';

const around = (a: number, r: number): [number, number] => [MID + r * Math.cos(a), MID + r * Math.sin(a)];
// The places of the ten lamps, from the lower left over the top to the lower right.
export const lampAt = (world: number) => {
  const a = Math.PI * (0.94 + ((world - 1) * 1.12) / 9);
  const [x, y] = around(a, R);
  return { x: x - MID, y: y - MID };
};

function arc(ctx: Ctx, r: number, width: number, style: string | CanvasGradient) {
  ctx.beginPath();
  ctx.arc(MID, MID, r, 0, 2 * Math.PI);
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.stroke();
}

function paintRing(ctx: Ctx) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, SIZE, MID + FLOOR);
  ctx.clip();
  const across = ctx.createRadialGradient(MID, MID, R - W, MID, MID, R + W);
  for (const [at, c] of [[0, '#20264e'], [0.1, '#4d5891'], [0.16, '#2a305c'], [0.3, '#6d79b4'], [0.5, '#d3daf4'], [0.62, '#8f9bcb'], [0.84, '#3b4474'], [0.9, '#6f7bb2'], [1, '#1d2247']] as const) across.addColorStop(at, c);
  arc(ctx, R, 2 * W + 6, EDGE);
  arc(ctx, R, 2 * W, across);
  // The windings, in a groove of the inner side.
  for (let i = 0; i < 260; i++) {
    const a = (i / 260) * 2 * Math.PI;
    ctx.beginPath();
    ctx.moveTo(...around(a, R - W + 5));
    ctx.lineTo(...around(a + 0.012, R - W + 25));
    ctx.strokeStyle = i % 2 ? 'rgba(12,14,38,0.65)' : 'rgba(214,220,255,0.55)';
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }
  arc(ctx, R - W + 29, 3, 'rgba(12,14,38,0.7)');
  // Sections, each with its clamp and its bolts.
  const sections = 20;
  for (let i = 0; i < sections; i++) {
    const a = ((i + 0.5) / sections) * 2 * Math.PI;
    ctx.beginPath();
    ctx.moveTo(...around(a, R - W + 30));
    ctx.lineTo(...around(a, R + W));
    ctx.lineWidth = 9;
    ctx.strokeStyle = 'rgba(12,14,38,0.8)';
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(196,206,248,0.8)';
    ctx.stroke();
    for (const off of [-0.05, 0.05]) {
      for (const r of [R - 26, R + 58]) {
        ctx.beginPath();
        ctx.arc(...around(a + off, r), 6, 0, 2 * Math.PI);
        ctx.fillStyle = '#e4e9ff';
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = 'rgba(12,14,38,0.8)';
        ctx.stroke();
      }
    }
    // The lines that keep it cold, from one clamp to the next.
    const b = a + (2 * Math.PI) / sections;
    ctx.beginPath();
    ctx.arc(MID, MID, R + 30, a + 0.05, b - 0.05);
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(12,14,38,0.55)';
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(220,226,255,0.75)';
    ctx.stroke();
  }
  // Light from above on all of it, and the shade of the floor.
  arc(ctx, R, 2 * W, vertical(ctx, MID - R - W, MID + FLOOR, [[0, 'rgba(240,236,255,0.55)'], [0.4, 'rgba(240,236,255,0.05)'], [1, 'rgba(26,18,84,0.42)']]));
  // The sockets of the ten lamps.
  for (let world = 1; world <= 10; world++) {
    const { x, y } = lampAt(world);
    ctx.beginPath();
    ctx.arc(MID + x, MID + y, 23, 0, 2 * Math.PI);
    ctx.fillStyle = '#1d2047';
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#ccd4f6';
    ctx.stroke();
  }
  // The line of light round the bore.
  for (const [w, a] of [[34, 0.12], [18, 0.24], [8, 0.6], [3.4, 1]]) arc(ctx, BORE - 2, w, hex(LIGHT, a));
  ctx.restore();
  // The plinth on both sides of the road.
  for (const side of [-1, 1]) {
    const x = (d: number) => MID + side * d;
    polygon(ctx, [[x(250), MID + FLOOR - 78], [x(452), MID + FLOOR - 150], [x(498), MID + FLOOR], [x(216), MID + FLOOR]]);
    ctx.fillStyle = vertical(ctx, MID + FLOOR - 150, MID + FLOOR, [[0, '#a7b2de'], [0.3, '#5f6aa2'], [1, '#2c3262']]);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = EDGE;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x(250), MID + FLOOR - 78);
    ctx.lineTo(x(452), MID + FLOOR - 150);
    ctx.lineWidth = 4;
    ctx.strokeStyle = hex(LIGHT, 0.75);
    ctx.stroke();
  }
}

// The blades that close the bore, with a little of the light between them.
function paintIris(ctx: Ctx) {
  ctx.beginPath();
  ctx.arc(MID, MID, BORE + 4, 0, 2 * Math.PI);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#3c3f86';
  ctx.fillRect(0, 0, SIZE, SIZE);
  const blades = 10;
  const turn = (2 * Math.PI) / blades;
  const inner = BORE * 0.15;
  for (let i = 0; i < blades; i++) {
    const a = i * turn - Math.PI / 2;
    const [x0, y0] = around(a, inner);
    const [x1, y1] = around(a + turn, inner);
    const dir = Math.atan2(y1 - y0, x1 - x0);
    const far = (x: number, y: number, by: number): [number, number] => [x + by * Math.cos(dir), y + by * Math.sin(dir)];
    const dirNext = dir + turn;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.lineTo(x1 + 700 * Math.cos(dirNext), y1 + 700 * Math.sin(dirNext));
    ctx.lineTo(...far(x1, y1, 700));
    ctx.closePath();
    // Darker under the blade that lies over it, and lighter where it faces the ceiling.
    const shine = ctx.createLinearGradient(x0, y0, x0 + 210 * Math.cos(dir + Math.PI / 2 - turn), y0 + 210 * Math.sin(dir + Math.PI / 2 - turn));
    const up = 0.5 - 0.5 * Math.sin(a + 1.2);
    const tone = (k: number) => hex(blend(0x434c8c, 0xc3ccf4, k));
    for (const [at, k] of [[0, 0.75 * up + 0.2], [0.5, 0.5 * up + 0.1], [1, 0.1 * up]]) shine.addColorStop(at, tone(k));
    ctx.fillStyle = shine;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(...far(x1, y1, 700));
    for (const [w, a2] of [[16, 0.18], [7, 0.4], [2.6, 1]]) {
      ctx.lineWidth = w;
      ctx.strokeStyle = hex(LIGHT, a2);
      ctx.stroke();
    }
  }
  const heart = ctx.createRadialGradient(MID, MID, 0, MID, MID, BORE * 0.62);
  for (const [at, a] of [[0, 1], [0.2, 0.95], [0.26, 0.5], [0.6, 0.16], [1, 0]]) heart.addColorStop(at, hex(at < 0.24 ? 0xffffff : VIOLET, a));
  ctx.fillStyle = heart;
  ctx.fillRect(0, 0, SIZE, SIZE);
  ctx.restore();
}

// What stands in the bore once it is open: white, with the soft rings of a light that
// goes out from it, and thin toward the ring, so that the road is seen to go on.
function paintHeart(ctx: Ctx) {
  const g = ctx.createRadialGradient(MID / 2, MID / 2, 0, MID / 2, MID / 2, BORE / 2 + 2);
  for (let i = 0; i <= 80; i++) {
    const t = i / 80;
    const wave = 0.5 + 0.5 * Math.cos(26 * t);
    const c = [255 - 34 * t * (1 - wave), 255 - 48 * t * (1 - wave) - 14 * t, 255];
    const a = t > 0.985 ? 0 : 1 - 0.72 * Math.max(0, (t - 0.3) / 0.7) ** 0.8;
    g.addColorStop(t, `rgba(${c.map(Math.round).join()},${a.toFixed(3)})`);
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, MID, MID);
}

export interface RingState {
  open: boolean;
  // The worlds of the ones that have fallen, whose lamps are lit, and their colours.
  lit: number[];
  colorOf: (world: number) => number;
}

// What the ring is put together of, from the back to the front, in the pixels of its sheet
// around its middle: what stands in the bore, the ring, and the light of the lamps that are
// lit, which is a texture of light in one colour.
export interface RingLayer {
  key: string;
  x: number;
  y: number;
  size: number;
  color?: number;
}
export const ringLayers = ({ open, lit, colorOf }: RingState): RingLayer[] => [
  { key: open ? LIGHT_SHEET : CLOSED, x: 0, y: 0, size: SIZE },
  { key: RING_SHEET, x: 0, y: 0, size: SIZE },
  ...lit.flatMap((world) => {
    const spot = lampAt(world);
    return [
      { key: FX_TEX.glow, ...spot, size: 150, color: blend(colorOf(world), 0xffffff, 0.15) },
      { key: FX_TEX.orb, ...spot, size: 50, color: blend(colorOf(world), 0xffffff, 0.55) },
    ];
  }),
];

// What lies under the floor is not seen.
export function cutAtFloor(bore: Phaser.GameObjects.Image) {
  bore.setCrop(0, 0, bore.width, (bore.height * (FLOOR + SIZE / 2)) / SIZE);
}

const SHEETS: [key: string, side: number, paint: (ctx: Ctx) => void][] = [
  [RING_SHEET, SIZE, paintRing],
  [CLOSED, SIZE, paintIris],
  [LIGHT_SHEET, MID, paintHeart],
];

// Paints the next one of them; true once all are there.
export function paintNextRingSheet(textures: Phaser.Textures.TextureManager): boolean {
  keepPicture(RING_SHEET, RING_SHEET, CLOSED, LIGHT_SHEET);
  const missing = SHEETS.filter(([key]) => !textures.exists(key));
  if (missing.length) {
    const [key, side, paint] = missing[0];
    addPaintedTexture(textures, key, side, side, paint, { mips: true });
  }
  return missing.length < 2;
}

export function paintRingSheets(textures: Phaser.Textures.TextureManager) {
  while (!paintNextRingSheet(textures));
}
