import Phaser from 'phaser';
import { CANVAS_H, CANVAS_W } from '../config/screen';
import { addPainting } from '../scenes/overworld/farLand';
import { blend } from './colors';

// The room of the Lab, a low-temperature laboratory seen from its door. The
// player's crystal hangs over a sample stage in the bore of a magnet; on its
// left an open dilution refrigerator hangs from the ceiling, on its right stands
// a scanning tunneling microscope, and beside each an instrument rack. It is an
// inside and says nothing
// of an outside: walls, a ceiling and a floor, no window and no sky
// (dev_notes/WORLDS.md section 4, "The Lab").
//
// Two paintings, each made once when the scene opens. The structure keeps its
// own dark colours. The light is painted in white on nothing, laid over it
// additively and tinted with the colour of the player's crystal, so lighting the
// room anew is a change of tint and a frame pays for two images.
//
// The instruments are painted for the land of the last Lab as well, where they stand
// as large as hills (src/ultraquantum/labInstruments.ts).
//
// The upper corners belong to the guardians and the strip under the ceiling to
// the room's name, so what stands out is kept between them and the console.

export type Ctx = CanvasRenderingContext2D;

// The back wall; the other surfaces run from its corners to the frame's.
const WALL = { l: 196, r: CANVAS_W - 196, t: 34, b: 284 };
const CX = CANVAS_W / 2;
// The magnet, and the stage under it.
export const RING = { x: CX, y: 216, r: 84, w: 17 };
// Where the magnet begins, which the room's name and its line stay above.
export const LAB_CLEAR_BOTTOM = RING.y - RING.r - RING.w;
export const STAGE = { x: CX, y: 306, rx: 78, ry: 15 };
const RACKS = [190, CANVAS_W - 190 - 66];
export const RACK = { y: 158, w: 66, h: 142 };
export const SCREEN = { dx: 7, dy: 10, w: 52, h: 42 };
const FRIDGE_X = 290;
// The plates of the refrigerator from the warm top to the cold end, each smaller
// and colder than the one above: the flange at room temperature, the two stages
// of the pulse tube (about 50 K and 4 K), the still (about 1 K) and the mixing
// chamber (about 10 mK). So the pulse tube runs down to the third plate, and
// the coils of the helium lines and of the heat exchanger hang under it.
const PLATES = [
  { y: 126, half: 32 },
  { y: 160, half: 29 },
  { y: 194, half: 25 },
  { y: 224, half: 22 },
  { y: 254, half: 19 },
];
// The microscope: the frame that stands on the floor, and the unit that hangs in
// it from two springs, which keep the shaking of the building away from the tip.
// The unit is a head, with the scanner tube and its tip under it, joined by two
// rods to the plate that holds the sample, so tip and sample move as one.
export const STM = { x: CANVAS_W - 290, top: 126, foot: 286, half: 32, head: 178, tip: 245, surface: 249, sample: 260, unit: 23 };
const LAMPS = [-1, 0, 1];

export const hex = (c: number, a = 1) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
export const white = (a: number) => `rgba(255,255,255,${a})`;

// Drawn light, not paint: a crystal of a dark colour still lights its room.
function lightOf(color: number): number {
  const [r, g, b] = [(color >> 16) & 255, (color >> 8) & 255, color & 255];
  const up = Math.max(1, 225 / Math.max(r, g, b, 1));
  const lit = (Math.min(255, r * up) << 16) | (Math.min(255, g * up) << 8) | Math.min(255, b * up);
  return blend(lit, 0xffffff, 0.12);
}

export class LabRoom {
  private readonly light: Phaser.GameObjects.Image;

  // `trace` is what the left screen shows, for the other Lab of the Ultraquantum
  // edition (src/ultraquantum/lastLab.ts).
  constructor(scene: Phaser.Scene, color: number, trace: (u: number) => number = ringing) {
    addPainting(scene, 'lab-room', CANVAS_W, CANVAS_H, paintStructure, { onGpu: true });
    this.light = addPainting(scene, 'lab-light', CANVAS_W, CANVAS_H, (ctx) => paintLight(ctx, [trace, lineScan]), { onGpu: true }).setBlendMode(Phaser.BlendModes.ADD);
    // The light breathes, slowly enough to be felt and not watched.
    scene.tweens.add({ targets: this.light, alpha: { from: 1, to: 0.84 }, duration: 3400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.relight(color);
  }

  relight(color: number) {
    this.light.setTint(lightOf(color));
  }
}

export function polygon(ctx: Ctx, points: [number, number][]) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

export function vertical(ctx: Ctx, y0: number, y1: number, stops: [number, string][]) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  for (const [at, color] of stops) g.addColorStop(at, color);
  return g;
}

export function horizontal(ctx: Ctx, x0: number, x1: number, stops: [number, string][]) {
  const g = ctx.createLinearGradient(x0, 0, x1, 0);
  for (const [at, color] of stops) g.addColorStop(at, color);
  return g;
}

export function plate(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// A point of a side wall: `u` from the frame (0) to the back wall (1), `v` from
// the ceiling (0) to the floor (1). `side` is -1 on the left and 1 on the right.
function onSide(side: number, u: number, v: number): [number, number] {
  const near = side < 0 ? 0 : CANVAS_W;
  const far = side < 0 ? WALL.l : WALL.r;
  const x = near + (far - near) * u;
  const top = -70 + (WALL.t + 70) * u;
  const bottom = 420 + (WALL.b - 420) * u;
  return [x, top + (bottom - top) * v];
}

function paintStructure(ctx: Ctx) {
  ctx.fillStyle = '#0b0c1a';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  paintCeiling(ctx);
  paintFloor(ctx);
  for (const side of [-1, 1]) paintSideWall(ctx, side);
  paintBackWall(ctx);
  for (const x of RACKS) paintRack(ctx, x);
  paintFridge(ctx, FRIDGE_X);
  paintMicroscope(ctx);
  paintCables(ctx);
  paintStage(ctx);
  paintMagnet(ctx);
  // The corners of the frame fall away.
  const shade = ctx.createRadialGradient(CX, 230, 190, CX, 230, 520);
  shade.addColorStop(0, 'rgba(6,7,18,0)');
  shade.addColorStop(1, 'rgba(6,7,18,0.62)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
}

function paintCeiling(ctx: Ctx) {
  polygon(ctx, [onSide(-1, 0, 0), onSide(1, 0, 0), [WALL.r, WALL.t], [WALL.l, WALL.t]]);
  ctx.fillStyle = vertical(ctx, 0, WALL.t, [[0, '#0a0b18'], [1, '#14162b']]);
  ctx.fill();
}

function paintFloor(ctx: Ctx) {
  polygon(ctx, [[WALL.l, WALL.b], [WALL.r, WALL.b], onSide(1, 0, 1), [CANVAS_W, CANVAS_H], [0, CANVAS_H], onSide(-1, 0, 1)]);
  ctx.fillStyle = vertical(ctx, WALL.b, CANVAS_H, [[0, '#1d2140'], [0.35, '#15182f'], [1, '#0b0d1c']]);
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Joints of the floor plates, running to the same point as the walls.
  ctx.strokeStyle = hex(0x4a5288, 0.34);
  ctx.lineWidth = 1;
  for (let i = -9; i <= 9; i++) {
    ctx.beginPath();
    ctx.moveTo(CX + i * 52, WALL.b);
    ctx.lineTo(CX + i * 116, CANVAS_H);
    ctx.stroke();
  }
  for (const y of [WALL.b + 13, WALL.b + 34, WALL.b + 68, WALL.b + 122]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(CANVAS_W, y);
    ctx.stroke();
  }
  ctx.restore();
}

function paintSideWall(ctx: Ctx, side: number) {
  const x0 = side < 0 ? 0 : CANVAS_W;
  const x1 = side < 0 ? WALL.l : WALL.r;
  polygon(ctx, [onSide(side, 0, 0), onSide(side, 1, 0), onSide(side, 1, 1), onSide(side, 0, 1)]);
  ctx.fillStyle = horizontal(ctx, x0, x1, [[0, '#0f1122'], [1, '#1b1e3a']]);
  ctx.fill();
  // Ribs that carry the ceiling, closer together the further away they are.
  for (const u of [0.1, 0.42, 0.66, 0.85]) {
    const w = 0.055 * (1.15 - u);
    polygon(ctx, [onSide(side, u, 0), onSide(side, u + w, 0), onSide(side, u + w, 1), onSide(side, u, 1)]);
    ctx.fillStyle = hex(0x2a2f55, 0.75);
    ctx.fill();
    ctx.strokeStyle = hex(0x5a64a0, 0.3);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(...onSide(side, u + w, 0));
    ctx.lineTo(...onSide(side, u + w, 1));
    ctx.stroke();
  }
  // A skirting along the floor.
  polygon(ctx, [onSide(side, 0, 0.93), onSide(side, 1, 0.93), onSide(side, 1, 1), onSide(side, 0, 1)]);
  ctx.fillStyle = hex(0x0c0e1e, 0.8);
  ctx.fill();
}

function paintBackWall(ctx: Ctx) {
  const { l, r, t, b } = WALL;
  ctx.fillStyle = vertical(ctx, t, b, [[0, '#1a1d38'], [0.55, '#252a4e'], [1, '#1b1f3b']]);
  ctx.fillRect(l, t, r - l, b - t);
  // Wall plates, each lit along its upper edge.
  const columns = 6;
  const w = (r - l) / columns;
  for (let i = 0; i < columns; i++) {
    for (const [y0, y1] of [[t, 150], [150, b]]) {
      ctx.strokeStyle = 'rgba(8,9,22,0.55)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(l + i * w, y0, w, y1 - y0);
      ctx.fillStyle = hex(0x6a76b8, 0.13);
      ctx.fillRect(l + i * w + 1.5, y0 + 1.5, w - 3, 1);
    }
  }
  // Where the walls meet, the light is lost.
  ctx.fillStyle = horizontal(ctx, l, r, [[0, 'rgba(6,7,18,0.5)'], [0.1, 'rgba(6,7,18,0)'], [0.9, 'rgba(6,7,18,0)'], [1, 'rgba(6,7,18,0.5)']]);
  ctx.fillRect(l, t, r - l, b - t);
  ctx.fillStyle = vertical(ctx, b - 30, b, [[0, 'rgba(6,7,18,0)'], [1, 'rgba(6,7,18,0.5)']]);
  ctx.fillRect(l, b - 30, r - l, 30);
}

export function groundShadow(ctx: Ctx, x: number, y: number, rx: number, ry: number, a: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(3,4,12,${a})`);
  g.addColorStop(0.6, `rgba(3,4,12,${a * 0.6})`);
  g.addColorStop(1, 'rgba(3,4,12,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-rx, -rx, 2 * rx, 2 * rx);
  ctx.restore();
}

export function paintRack(ctx: Ctx, x: number) {
  const { y, w, h } = RACK;
  groundShadow(ctx, x + w / 2, y + h, w * 0.75, 12, 0.8);
  plate(ctx, x, y, w, h, 4);
  ctx.fillStyle = horizontal(ctx, x, x + w, [[0, '#262b4d'], [0.5, '#353c68'], [1, '#22264a']]);
  ctx.fill();
  ctx.strokeStyle = '#0c0e1f';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = hex(0x9aa8e8, 0.35);
  ctx.fillRect(x + 4, y + 1, w - 8, 1);
  // The screen, dark; what it shows is light.
  plate(ctx, x + SCREEN.dx - 2, y + SCREEN.dy - 2, SCREEN.w + 4, SCREEN.h + 4, 4);
  ctx.fillStyle = '#0a0c1a';
  ctx.fill();
  // Three units under it, each with its handles, vents or knobs.
  [62, 88, 114].forEach((dy, i) => {
    const uy = y + dy;
    plate(ctx, x + 6, uy, w - 12, 21, 2);
    ctx.fillStyle = vertical(ctx, uy, uy + 21, [[0, '#2f3560'], [1, '#1f2344']]);
    ctx.fill();
    ctx.strokeStyle = 'rgba(8,9,22,0.7)';
    ctx.lineWidth = 1;
    ctx.stroke();
    if (i === 1) {
      ctx.fillStyle = 'rgba(8,9,22,0.7)';
      for (let k = 0; k < 9; k++) ctx.fillRect(x + 21 + k * 4.2, uy + 5, 2, 11);
      return;
    }
    for (const dx of i ? [17, 29, 41] : [42, 53]) {
      ctx.beginPath();
      ctx.arc(x + dx, uy + 10.5, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#4a5388';
      ctx.fill();
      ctx.strokeStyle = '#0c0e1f';
      ctx.stroke();
    }
  });
}

// Polished steel, in the cool greys of the room and darker than the crystal, so
// that these machines stay behind it.
export const steel = (ctx: Ctx, l: number, r: number) =>
  horizontal(ctx, l, r, [[0, '#272c48'], [0.2, '#5f6890'], [0.38, '#b4bedf'], [0.55, '#717ba6'], [0.85, '#333a5c'], [1, '#49527a']]);

export function rod(ctx: Ctx, x: number, y0: number, y1: number, width: number, fill: string | CanvasGradient) {
  ctx.fillStyle = 'rgba(10,8,14,0.8)';
  ctx.fillRect(x - width / 2 - 0.6, y0, width + 1.2, y1 - y0);
  ctx.fillStyle = fill;
  ctx.fillRect(x - width / 2, y0, width, y1 - y0);
}

// A dilution refrigerator with its cans taken off: round steel plates hung under
// one another on thin posts, the lines that carry the helium and the signals
// between them, and a sample holder under the last and coldest plate.
export function paintFridge(ctx: Ctx, x: number) {
  groundShadow(ctx, x, 306, 40, 9, 0.7);
  // What it hangs from.
  rod(ctx, x, WALL.t - 8, PLATES[0].y, 9, horizontal(ctx, x - 5, x + 5, [[0, '#1d2140'], [0.4, '#3a4270'], [1, '#1a1d38']]));
  const posts = horizontal(ctx, x - 30, x + 30, [[0, '#59628f'], [0.5, '#a9b2dd'], [1, '#454d78']]);
  PLATES.forEach((plateOf, i) => {
    const next = PLATES[i + 1];
    if (!next) return;
    const [y0, y1] = [plateOf.y, next.y];
    // Posts at the rim of the smaller plate, the two behind it thinner.
    for (const at of [-0.45, 0.45]) rod(ctx, x + at * next.half, y0, y1, 1.2, '#5f6898');
    for (const at of [-0.86, 0.86]) rod(ctx, x + at * next.half, y0, y1, 2, posts);
    const middle = (y0 + y1) / 2 + 2;
    if (i < 2) {
      // The pulse tube, to its first stage and to its second.
      rod(ctx, x, y0, y1, 11 - 2 * i, steel(ctx, x - 6, x + 6));
      ctx.fillStyle = 'rgba(10,12,28,0.5)';
      for (let y = y0 + 9; y < y1 - 5; y += 4) ctx.fillRect(x - 5 + i, y, 10 - 2 * i, 1);
    } else {
      // Lines wound into a coil, so that they carry little heat to the cold end.
      for (let k = -2; k <= 2; k++) {
        ctx.beginPath();
        ctx.ellipse(x, middle + k * 3.4, 7, 2.6, 0, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(10,12,26,0.8)';
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.strokeStyle = '#8f9ac6';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }
    // Signal lines with the loop that takes up their shrinking.
    for (const side of [-1, 1]) {
      const lx = x + side * next.half * 0.62;
      ctx.beginPath();
      ctx.moveTo(lx, y0 + 4);
      ctx.bezierCurveTo(lx, middle - 6, lx + side * 6, middle - 6, lx + side * 4, middle);
      ctx.bezierCurveTo(lx + side * 2, middle + 6, lx, middle + 4, lx, y1);
      ctx.strokeStyle = '#7681b0';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  });
  // The holder at the cold end.
  const last = PLATES[PLATES.length - 1];
  rod(ctx, x, last.y, last.y + 10, 7, steel(ctx, x - 4, x + 4));
  plate(ctx, x - 8, last.y + 9, 16, 26, 3);
  ctx.fillStyle = steel(ctx, x - 8, x + 8);
  ctx.fill();
  ctx.strokeStyle = '#0c0e1f';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  // The plates last, from below upward, each seen a little from beneath the
  // eye's height or above it.
  for (const { y, half } of [...PLATES].reverse()) disc(ctx, x, y, half);
}

// A round plate with its holes.
export function disc(ctx: Ctx, x: number, y: number, half: number) {
  const ry = half * 0.17;
  ctx.beginPath();
  ctx.ellipse(x, y + 4, half, ry, 0, 0, Math.PI);
  ctx.lineTo(x - half, y);
  ctx.ellipse(x, y, half, ry, 0, Math.PI, 0, true);
  ctx.closePath();
  ctx.fillStyle = steel(ctx, x - half, x + half);
  ctx.fill();
  ctx.strokeStyle = '#0c0e1f';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(x, y, half, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = horizontal(ctx, x - half, x + half, [[0, '#3a4166'], [0.4, '#8d98c4'], [1, '#454d76']]);
  ctx.fill();
  ctx.strokeStyle = 'rgba(205,216,255,0.45)';
  ctx.lineWidth = 0.7;
  ctx.stroke();
  ctx.fillStyle = 'rgba(12,14,32,0.75)';
  for (const at of [-0.62, -0.3, 0.3, 0.62]) {
    ctx.beginPath();
    ctx.ellipse(x + at * half, y + ry * 0.25, 1.7, 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// A scanning tunneling microscope: a sharp tip held just above the flat surface
// of a sample by a piezo tube. The tip and its gap are drawn far larger than
// they are, since they are what tells the instrument.
export function paintMicroscope(ctx: Ctx) {
  const { x, top, foot, half, head, tip, surface, sample, unit } = STM;
  groundShadow(ctx, x, 306, 44, 9, 0.8);
  // The foot, and the posts of the frame.
  plate(ctx, x - half, foot, 2 * half, 18, 3);
  ctx.fillStyle = vertical(ctx, foot, foot + 18, [[0, '#4a5382'], [0.2, '#2f3660'], [1, '#191d3a']]);
  ctx.fill();
  ctx.strokeStyle = '#0c0e1f';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  for (const side of [-1, 1]) {
    const px = x + side * (half - 3);
    rod(ctx, px, top, foot + 2, 3.4, steel(ctx, px - 2, px + 2));
  }
  // The springs, and the rods from the head to the sample's plate.
  for (const side of [-1, 1]) {
    const sx = x + side * 15;
    for (let y = top + 7; y < head - 2; y += 3.1) {
      ctx.beginPath();
      ctx.ellipse(sx, y, 3.4, 1.5, -0.25, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(10,12,26,0.8)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = '#8f9ac6';
      ctx.lineWidth = 0.9;
      ctx.stroke();
    }
    const rx = x + side * (unit - 3);
    rod(ctx, rx, head, sample, 2.2, steel(ctx, rx - 1.5, rx + 1.5));
  }
  // The piezo tube, with the seams between its electrodes.
  const tube = { half: 8, top: head + 4, bottom: tip - 20 };
  rod(ctx, x, tube.top, tube.bottom, 2 * tube.half, horizontal(ctx, x - tube.half, x + tube.half, [[0, '#4b5273'], [0.35, '#c9cfe4'], [0.6, '#949cbd'], [1, '#3c4260']]));
  ctx.fillStyle = 'rgba(14,16,36,0.65)';
  for (const at of [-3.2, 3.6]) ctx.fillRect(x + at, tube.top + 2, 1, tube.bottom - tube.top - 9);
  ctx.fillRect(x - tube.half, tube.bottom - 7, 2 * tube.half, 1);
  // The holder of the tip and the tip.
  rod(ctx, x, tube.bottom, tube.bottom + 5, 9, steel(ctx, x - 5, x + 5));
  polygon(ctx, [[x - 3.6, tube.bottom + 5], [x + 3.6, tube.bottom + 5], [x + 0.5, tip], [x - 0.5, tip]]);
  ctx.fillStyle = horizontal(ctx, x - 4, x + 4, [[0, '#6d77a2'], [0.4, '#e4e9fb'], [1, '#535c88']]);
  ctx.fill();
  ctx.strokeStyle = '#0c0e1f';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  // The sample's plate, and on it the sample, a flat polished piece.
  disc(ctx, x, sample, unit);
  polygon(ctx, [[x - 13, surface + 3], [x + 13, surface + 3], [x + 13, sample + 1], [x - 13, sample + 1]]);
  ctx.fillStyle = steel(ctx, x - 13, x + 13);
  ctx.fill();
  ctx.strokeStyle = '#0c0e1f';
  ctx.lineWidth = 1;
  ctx.stroke();
  polygon(ctx, [[x - 13, surface + 3], [x - 10, surface - 1], [x + 10, surface - 1], [x + 13, surface + 3]]);
  ctx.fillStyle = horizontal(ctx, x - 13, x + 13, [[0, '#59628c'], [0.45, '#c3cced'], [1, '#606a96']]);
  ctx.fill();
  ctx.stroke();
  disc(ctx, x, head, unit);
  disc(ctx, x, top, half);
}

// Lines from the racks to the magnet, lying on the floor.
function paintCables(ctx: Ctx) {
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    for (const [from, y, sag, width] of [[186, 299, 20, 4], [214, 300, 28, 5]] as const) {
      for (const [color, w] of [['#080a18', width], ['#3a4272', width * 0.35]] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(CX + side * from, y);
        ctx.bezierCurveTo(CX + side * (from - 34), y + sag, CX + side * 112, y + sag, CX + side * (STAGE.rx - 6), STAGE.y + 6);
        ctx.stroke();
      }
    }
  }
}

function paintStage(ctx: Ctx) {
  const { x, y, rx, ry } = STAGE;
  groundShadow(ctx, x, y + 16, rx * 1.5, 26, 0.85);
  // Two steps of a round plinth, the upper one narrower.
  for (const [scale, drop, lift] of [[1.18, 14, 8], [1, 10, 0]] as const) {
    const w = rx * scale;
    const h = ry * scale;
    const cy = y + lift;
    ctx.beginPath();
    ctx.ellipse(x, cy + drop, w, h, 0, 0, Math.PI);
    ctx.lineTo(x - w, cy);
    ctx.ellipse(x, cy, w, h, 0, Math.PI, 0, true);
    ctx.closePath();
    ctx.fillStyle = horizontal(ctx, x - w, x + w, [[0, '#191d3a'], [0.3, '#454e84'], [0.5, '#5a659c'], [0.7, '#363e6e'], [1, '#171a35']]);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x, cy, w, h, 0, 0, Math.PI * 2);
    ctx.fillStyle = vertical(ctx, cy - h, cy + h, [[0, '#262b50'], [1, '#3b4374']]);
    ctx.fill();
    ctx.strokeStyle = hex(0x8f9cdc, 0.4);
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

// The magnet: a torus of dark metal round the crystal, in clamped sections, on
// two feet.
function paintMagnet(ctx: Ctx) {
  const { x, y, r, w } = RING;
  for (const side of [-1, 1]) {
    polygon(ctx, [[x + side * 50, y + 66], [x + side * 68, y + 52], [x + side * 82, STAGE.y + 8], [x + side * 58, STAGE.y + 8]]);
    ctx.fillStyle = vertical(ctx, y + 52, STAGE.y + 8, [[0, '#3a4272'], [1, '#1c2040']]);
    ctx.fill();
    ctx.strokeStyle = '#0c0e1f';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  // Behind the bore the wall is in the magnet's own shadow.
  ctx.beginPath();
  ctx.arc(x, y, r - w / 2, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(6,7,20,0.82)';
  ctx.fill();
  const across = ctx.createRadialGradient(x, y, r - w, x, y, r + w);
  across.addColorStop(0, '#12152c');
  across.addColorStop(0.28, '#2c335e');
  across.addColorStop(0.55, '#6d79b4');
  across.addColorStop(0.72, '#3f4778');
  across.addColorStop(1, '#141730');
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = '#0a0c1c';
  ctx.lineWidth = 2 * w + 3;
  ctx.stroke();
  ctx.strokeStyle = across;
  ctx.lineWidth = 2 * w;
  ctx.stroke();
  // Lit from above.
  ctx.strokeStyle = vertical(ctx, y - r - w, y + r + w, [[0, 'rgba(190,205,255,0.2)'], [0.45, 'rgba(190,205,255,0)'], [1, 'rgba(4,5,16,0.55)']]);
  ctx.stroke();
  // Sections, and the bolts of their clamps.
  const sections = 12;
  for (let i = 0; i < sections; i++) {
    const a = ((i + 0.5) / sections) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    ctx.strokeStyle = 'rgba(8,9,22,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + c * (r - w), y + s * (r - w));
    ctx.lineTo(x + c * (r + w), y + s * (r + w));
    ctx.stroke();
    for (const off of [-0.07, 0.07]) {
      ctx.beginPath();
      ctx.arc(x + Math.cos(a + off) * (r + 9), y + Math.sin(a + off) * (r + 9), 1.7, 0, Math.PI * 2);
      ctx.fillStyle = '#a3afe6';
      ctx.fill();
    }
  }
}

// ---------------------------------------------------------------------------
// The light, in white
// ---------------------------------------------------------------------------

function soft(ctx: Ctx, x: number, y: number, rx: number, ry: number, a: number, core = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, core * rx, 0, 0, rx);
  g.addColorStop(0, white(a));
  g.addColorStop(0.35, white(a * 0.5));
  g.addColorStop(0.7, white(a * 0.13));
  g.addColorStop(1, white(0));
  ctx.fillStyle = g;
  ctx.fillRect(-rx, -rx, 2 * rx, 2 * rx);
  ctx.restore();
}

function paintLight(ctx: Ctx, traces: ((u: number) => number)[]) {
  // Lamps let into the ceiling, running away from the door, and what they throw
  // on the wall and into the air.
  for (const at of LAMPS) {
    const near = CX + at * 178;
    const far = CX + at * 136;
    polygon(ctx, [[near - 38, 0], [near + 38, 0], [far + 28, WALL.t - 8], [far - 28, WALL.t - 8]]);
    ctx.fillStyle = vertical(ctx, 0, WALL.t, [[0, white(0.5)], [1, white(0.8)]]);
    ctx.fill();
    soft(ctx, far, WALL.t, 120, 66, 0.2);
  }
  // The shaft over the crystal, laid from many thin cones so that it has no
  // edge, and fading before it reaches the stage.
  const cones = 14;
  for (let i = 1; i <= cones; i++) {
    const f = i / cones;
    polygon(ctx, [[CX - 34 * f, 24], [CX + 34 * f, 24], [CX + 112 * f, 300], [CX - 112 * f, 300]]);
    ctx.fillStyle = vertical(ctx, 24, 300, [[0, white(0.018)], [0.5, white(0.009)], [1, white(0.002)]]);
    ctx.fill();
  }

  // The bore of the magnet: a line of light round it and a glow inside.
  const { x, y, r, w } = RING;
  soft(ctx, x, y, r + 40, r + 40, 0.3);
  ctx.beginPath();
  ctx.arc(x, y, r - w - 1, 0, Math.PI * 2);
  for (const [width, a] of [[11, 0.08], [6, 0.16], [2, 0.55]]) {
    ctx.strokeStyle = white(a);
    ctx.lineWidth = width;
    ctx.stroke();
  }
  // A line of it along the front of the stage, and its light on the floor.
  ctx.beginPath();
  ctx.ellipse(STAGE.x, STAGE.y + 8, STAGE.rx * 1.18 - 4, STAGE.ry * 1.18 - 1.5, 0, 0.06, Math.PI - 0.06);
  for (const [width, a] of [[5, 0.14], [1.5, 0.7]]) {
    ctx.strokeStyle = white(a);
    ctx.lineWidth = width;
    ctx.stroke();
  }
  soft(ctx, STAGE.x, STAGE.y + 40, 300, 62, 0.2);

  RACKS.forEach((left, screen) => {
    const sx = left + SCREEN.dx;
    const sy = RACK.y + SCREEN.dy;
    soft(ctx, sx + SCREEN.w / 2, sy + SCREEN.h / 2, 66, 50, 0.16);
    ctx.save();
    plate(ctx, sx, sy, SCREEN.w, SCREEN.h, 3);
    ctx.clip();
    ctx.fillStyle = vertical(ctx, sy, sy + SCREEN.h, [[0, white(0.16)], [1, white(0.07)]]);
    ctx.fillRect(sx, sy, SCREEN.w, SCREEN.h);
    ctx.fillStyle = white(0.1);
    for (let i = 1; i < 6; i++) ctx.fillRect(sx + (i * SCREEN.w) / 6, sy, 0.6, SCREEN.h);
    for (let i = 1; i < 4; i++) ctx.fillRect(sx, sy + (i * SCREEN.h) / 4, SCREEN.w, 0.6);
    ctx.beginPath();
    for (let i = 0; i <= 120; i++) {
      const u = i / 120;
      const py = sy + SCREEN.h * (0.88 - 0.76 * traces[screen](u));
      if (i) ctx.lineTo(sx + u * SCREEN.w, py);
      else ctx.moveTo(sx, py);
    }
    ctx.strokeStyle = white(0.22);
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = white(0.95);
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.restore();
    // Lamps of the units under the screen.
    for (const [dx, dy, a] of [[13, 72, 0.9], [20, 72, 0.4], [13, 98, 0.7], [54, 124, 0.9]]) {
      soft(ctx, left + dx, RACK.y + dy, 5, 5, a * 0.6);
      ctx.beginPath();
      ctx.arc(left + dx, RACK.y + dy, 1.4, 0, Math.PI * 2);
      ctx.fillStyle = white(a);
      ctx.fill();
    }
  });
  // The cold end of the refrigerator and the gap under the tip, where the
  // current flows, and the rims of the plates on the side that faces the magnet.
  soft(ctx, FRIDGE_X, PLATES[4].y + 22, 34, 34, 0.3);
  soft(ctx, STM.x, STM.tip + 3, 30, 22, 0.42);
  soft(ctx, STM.x, STM.tip + 2, 6, 5, 0.9);
  const rims = [
    ...PLATES.map((p) => ({ ...p, x: FRIDGE_X })),
    ...[{ y: STM.top, half: STM.half }, { y: STM.head, half: STM.unit }, { y: STM.sample, half: STM.unit }].map((p) => ({ ...p, x: STM.x })),
  ];
  for (const { x: px, y: py, half } of rims) {
    ctx.beginPath();
    if (px < CX) ctx.ellipse(px, py + 4, half, half * 0.17, 0, 0, Math.PI * 0.4);
    else ctx.ellipse(px, py + 4, half, half * 0.17, 0, Math.PI * 0.6, Math.PI);
    ctx.strokeStyle = white(0.5);
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
}

// What the two screens show holds for any crystal the player can be: on the
// left a mode that is struck and rings down in time, on the right the height of
// the microscope's tip along a line over the surface, which has the period of
// the lattice.
function ringing(u: number): number {
  const t = Math.max(0, u - 0.08);
  return 0.5 + (u < 0.08 ? 0 : 0.5 * Math.exp(-3.4 * t) * Math.cos(2 * Math.PI * 7 * t));
}

function lineScan(u: number): number {
  return 0.3 + 0.42 * Math.abs(Math.sin(Math.PI * 5 * u)) ** 1.4;
}
