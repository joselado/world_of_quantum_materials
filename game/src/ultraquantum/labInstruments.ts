import type Phaser from 'phaser';
import { disc, groundShadow, hex, horizontal, paintFridge, paintMicroscope, paintRack, plate, polygon, RACK, rod, SCREEN, steel, STM, vertical, type Ctx } from '../art/labRoom';
import { addPaintedTexture } from '../art/paintedTexture';
import { keepPicture } from '../art/keptPictures';

// The instruments of the Lab as they stand in the land of the last one, from the size
// of the player to that of a hill. They are the ones of the room (art/labRoom.ts) and
// a few more of the same steel, all on one sheet, so that the card draws a whole land
// of them at once. Light comes from the bright ceiling and from their own screens.

// In the units of the room, with the foot of the instrument at (0, 0).
interface Instrument {
  // Half of its width and its height, and how many pixels of the sheet a unit has.
  half: number;
  tall: number;
  fine: number;
  // How tall it may be in the land, in tiles.
  from: number;
  to: number;
  paint: (ctx: Ctx) => void;
}

const LIGHT = 0xe4dcff;
const GLOW = 0xb9a4ff;
const EDGE = '#0c0e1f';

function glow(ctx: Ctx, x: number, y: number, rx: number, ry: number, a: number, color = LIGHT) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  for (const [at, k] of [[0, 1], [0.35, 0.5], [0.7, 0.13], [1, 0]]) g.addColorStop(at, hex(color, a * k));
  ctx.fillStyle = g;
  ctx.fillRect(-rx, -rx, 2 * rx, 2 * rx);
  ctx.restore();
}
function edged(ctx: Ctx, fill: string | CanvasGradient, width = 1.1) {
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = width;
  ctx.stroke();
}
function bright(ctx: Ctx, width: number, alpha: number, color = LIGHT) {
  for (const [w, a] of [[5, 0.16], [2.4, 0.34], [1, 1]]) {
    ctx.strokeStyle = hex(color, a * alpha);
    ctx.lineWidth = w * width;
    ctx.stroke();
  }
}

// A round can from `top` to `foot`, with a flange at each of `flanges`.
function can(ctx: Ctx, half: number, top: number, foot: number, flanges: number[]) {
  const ry = half * 0.17;
  ctx.beginPath();
  ctx.moveTo(-half, top);
  ctx.lineTo(-half, foot);
  ctx.ellipse(0, foot, half, ry, 0, Math.PI, 0, true);
  ctx.lineTo(half, top);
  ctx.ellipse(0, top, half, ry, 0, 0, Math.PI, false);
  ctx.closePath();
  edged(ctx, steel(ctx, -half, half));
  for (const y of flanges) disc(ctx, 0, y, half + 4);
}

// What a screen shows: a mode that rings on, the lattice under the tip, or a peak.
function screen(ctx: Ctx, x: number, y: number, trace: (u: number) => number) {
  const { w, h } = SCREEN;
  glow(ctx, x + w / 2, y + h / 2, 62, 48, 0.4, GLOW);
  ctx.save();
  plate(ctx, x, y, w, h, 3);
  ctx.clip();
  ctx.fillStyle = vertical(ctx, y, y + h, [[0, '#3a3590'], [1, '#241f66']]);
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = hex(LIGHT, 0.16);
  for (let i = 1; i < 6; i++) ctx.fillRect(x + (i * w) / 6, y, 0.6, h);
  for (let i = 1; i < 4; i++) ctx.fillRect(x, y + (i * h) / 4, w, 0.6);
  ctx.beginPath();
  for (let i = 0; i <= 120; i++) ctx.lineTo(x + (i / 120) * w, y + h * (0.88 - 0.76 * trace(i / 120)));
  bright(ctx, 1.3, 0.95);
  ctx.restore();
}
const ringsOn = (u: number) => 0.5 + 0.4 * Math.cos(2 * Math.PI * 5 * u);
const lattice = (u: number) => 0.3 + 0.42 * Math.abs(Math.sin(Math.PI * 5 * u)) ** 1.4;
const peak = (u: number) => 0.12 + 0.8 / (1 + ((u - 0.52) / 0.07) ** 2);

function rack(ctx: Ctx, x: number, trace: (u: number) => number) {
  ctx.save();
  ctx.translate(x - RACK.w / 2, -RACK.y - RACK.h);
  paintRack(ctx, 0);
  screen(ctx, SCREEN.dx, RACK.y + SCREEN.dy, trace);
  for (const [dx, dy, a] of [[13, 72, 0.9], [20, 72, 0.5], [13, 98, 0.8], [54, 124, 0.9]]) {
    glow(ctx, dx, RACK.y + dy, 6, 6, a);
    ctx.beginPath();
    ctx.arc(dx, RACK.y + dy, 1.5, 0, 2 * Math.PI);
    ctx.fillStyle = hex(0xffffff, a);
    ctx.fill();
  }
  ctx.restore();
}

// A bundle of cables that hangs from one point to another.
function cables(ctx: Ctx, from: [number, number], to: [number, number], sag: number, n: number) {
  ctx.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    ctx.beginPath();
    ctx.moveTo(from[0], from[1] + 3 * t);
    const low = Math.max(from[1], to[1]) + sag * (0.55 + 0.45 * t);
    ctx.bezierCurveTo(from[0] + 0.25 * (to[0] - from[0]), low, from[0] + 0.75 * (to[0] - from[0]), low, to[0], to[1] + 3 * t);
    for (const [color, w] of [['#0e1026', 3.4], [i % 3 ? '#4a5390' : '#8b7fd6', 2], ['#aab4ea', 0.5]] as const) {
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.stroke();
    }
  }
  ctx.lineCap = 'butt';
}

// A ring of a magnet with its middle at (0, y): a torus in clamped sections with a
// line of light round the bore.
function ring(ctx: Ctx, x: number, y: number, r: number, w: number, sections: number, squeeze = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(squeeze, 1);
  glow(ctx, 0, 0, r, r, 0.5, GLOW);
  const across = ctx.createRadialGradient(0, 0, r - w, 0, 0, r + w);
  for (const [at, c] of [[0, '#1c2146'], [0.25, '#4b558c'], [0.52, '#b4bedf'], [0.7, '#6d79b4'], [1, '#20254a']] as const) across.addColorStop(at, c);
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, 2 * Math.PI);
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 2 * w + 2;
  ctx.stroke();
  ctx.strokeStyle = across;
  ctx.lineWidth = 2 * w;
  ctx.stroke();
  ctx.strokeStyle = vertical(ctx, -r - w, r + w, [[0, 'rgba(236,232,255,0.45)'], [0.45, 'rgba(236,232,255,0)'], [1, 'rgba(14,12,44,0.5)']]);
  ctx.stroke();
  for (let i = 0; i < sections; i++) {
    const a = ((i + 0.5) / sections) * 2 * Math.PI;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    ctx.strokeStyle = 'rgba(12,14,38,0.7)';
    ctx.lineWidth = Math.max(1, w * 0.11);
    ctx.beginPath();
    ctx.moveTo(c * (r - w), s * (r - w));
    ctx.lineTo(c * (r + w), s * (r + w));
    ctx.stroke();
    for (const off of [-0.8 / sections, 0.8 / sections]) {
      ctx.beginPath();
      ctx.arc(Math.cos(a + off) * (r + 0.55 * w), Math.sin(a + off) * (r + 0.55 * w), w * 0.1, 0, 2 * Math.PI);
      ctx.fillStyle = '#dfe4ff';
      ctx.fill();
    }
  }
  ctx.beginPath();
  ctx.arc(0, 0, r - w - 1, 0, 2 * Math.PI);
  bright(ctx, 1.6, 1);
  ctx.restore();
}

function block(ctx: Ctx, x: number, y: number, w: number, h: number) {
  plate(ctx, x, y, w, h, 3);
  edged(ctx, vertical(ctx, y, y + h, [[0, '#7c88bf'], [0.14, '#4a5388'], [1, '#262b54']]));
  ctx.fillStyle = hex(LIGHT, 0.4);
  ctx.fillRect(x + 3, y + 0.8, w - 6, 1);
}

export const INSTRUMENTS: Instrument[] = [
  // The refrigerator with its cans taken off, hung in a frame.
  { half: 62, tall: 296, fine: 1.72, from: 2, to: 13, paint: (ctx) => {
    groundShadow(ctx, 0, 0, 62, 10, 0.6);
    for (const [x, w, c] of [[-38, 4, '#39406c'], [38, 4, '#39406c']] as const) rod(ctx, x, -276, -8, w, c);
    rod(ctx, 0, -276, -40, 5, '#2c3260');
    ctx.save();
    ctx.translate(0, -300);
    paintFridge(ctx, 0);
    ctx.restore();
    glow(ctx, 0, -26, 40, 40, 0.75, GLOW);
    for (const x of [-52, 52]) {
      rod(ctx, x, -290, 0, 8, steel(ctx, x - 4, x + 4));
      block(ctx, x - 9, -7, 18, 8);
    }
    block(ctx, -60, -294, 120, 14);
    cables(ctx, [-50, -262], [-24, -170], 16, 3);
    cables(ctx, [50, -250], [26, -200], 14, 2);
  } },
  // The same one closed.
  { half: 48, tall: 250, fine: 1.9, from: 1.6, to: 12, paint: (ctx) => {
    groundShadow(ctx, 0, 0, 48, 9, 0.7);
    for (const x of [-30, 30]) rod(ctx, x, -46, 0, 6, steel(ctx, x - 3, x + 3));
    can(ctx, 25, -150, -26, []);
    can(ctx, 33, -206, -128, [-206, -128]);
    disc(ctx, 0, -26, 25);
    for (const [x, h] of [[-18, 30], [-6, 40], [8, 34], [20, 24]]) {
      rod(ctx, x, -206 - h, -206, 5, steel(ctx, x - 3, x + 3));
      disc(ctx, x, -206 - h, 5.5);
    }
    ctx.beginPath();
    ctx.ellipse(0, -80, 25, 4.2, 0, 0, Math.PI);
    bright(ctx, 1.5, 0.9);
    ctx.beginPath();
    ctx.arc(0, -168, 8, 0, 2 * Math.PI);
    edged(ctx, '#1c1c50');
    glow(ctx, 0, -168, 14, 14, 0.9);
    cables(ctx, [20, -222], [44, -6], -90, 3);
  } },
  // The microscope.
  { half: 48, tall: 192, fine: 2.3, from: 1.4, to: 9, paint: (ctx) => {
    ctx.save();
    ctx.translate(-STM.x, -STM.foot - 18);
    paintMicroscope(ctx);
    ctx.restore();
    const gap = STM.tip - STM.foot - 16;
    glow(ctx, 0, gap, 34, 26, 0.9, GLOW);
    glow(ctx, 0, gap, 8, 6, 1, 0xffffff);
  } },
  { half: 54, tall: 150, fine: 2.4, from: 1.1, to: 5, paint: (ctx) => rack(ctx, 0, ringsOn) },
  // Racks side by side, with a bench and the lines between them.
  { half: 134, tall: 150, fine: 1.8, from: 1.2, to: 6, paint: (ctx) => {
    rack(ctx, -78, peak);
    rack(ctx, 82, ringsOn);
    groundShadow(ctx, 4, 0, 50, 9, 0.6);
    block(ctx, -42, -66, 88, 8);
    for (const x of [-34, 38]) rod(ctx, x, -58, 0, 5, '#39406c');
    rod(ctx, 2, -78, -66, 8, '#39406c');
    plate(ctx, -26, -122, SCREEN.w + 4, SCREEN.h + 4, 4);
    edged(ctx, '#0a0c1a');
    screen(ctx, -24, -120, lattice);
    cables(ctx, [-46, -110], [-26, -96], 12, 3);
    cables(ctx, [30, -94], [50, -104], 12, 3);
  } },
  // A ring of a magnet on its feet.
  { half: 118, tall: 236, fine: 2, from: 2, to: 15, paint: (ctx) => {
    groundShadow(ctx, 0, -2, 112, 12, 0.7);
    ring(ctx, 0, -122, 88, 22, 16);
    for (const side of [-1, 1]) {
      polygon(ctx, [[side * 46, -34], [side * 82, -62], [side * 98, 0], [side * 52, 0]]);
      edged(ctx, vertical(ctx, -60, 0, [[0, '#7c88bf'], [1, '#2a2f5a']]));
    }
    block(ctx, -104, -8, 208, 9);
  } },
  // Rings one behind the other, seen from the side, with the tube through them.
  { half: 134, tall: 190, fine: 1.7, from: 1.8, to: 12, paint: (ctx) => {
    groundShadow(ctx, 0, 0, 132, 11, 0.7);
    ctx.save();
    ctx.translate(0, -98);
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.rect(-15, -130, 30, 260);
    edged(ctx, steel(ctx, -15, 15));
    ctx.restore();
    for (let i = 0; i < 4; i++) {
      const x = -84 + 56 * i;
      polygon(ctx, [[x - 18, -34], [x + 18, -34], [x + 26, 0], [x - 26, 0]]);
      edged(ctx, vertical(ctx, -34, 0, [[0, '#6a76ae'], [1, '#262b54']]));
      ring(ctx, x, -98, 66, 15, 14, 0.4);
    }
    // The tube comes out of each of them again.
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = vertical(ctx, -113, -83, [[0, '#272c48'], [0.3, '#b4bedf'], [0.6, '#717ba6'], [1, '#2a2f55']]);
      ctx.fillRect(-103 + 56 * i, -113, 51, 30);
    }
    block(ctx, -128, -7, 256, 8);
  } },
  // A dewar that holds the helium.
  { half: 50, tall: 176, fine: 2.1, from: 1.1, to: 8, paint: (ctx) => {
    groundShadow(ctx, 0, 0, 48, 9, 0.7);
    for (const x of [-30, 30]) {
      ctx.beginPath();
      ctx.arc(x, -5, 5, 0, 2 * Math.PI);
      edged(ctx, '#2a2f55');
    }
    ctx.beginPath();
    ctx.moveTo(-40, -28);
    ctx.quadraticCurveTo(-40, -8, -20, -8);
    ctx.lineTo(20, -8);
    ctx.quadraticCurveTo(40, -8, 40, -28);
    ctx.lineTo(40, -86);
    ctx.bezierCurveTo(40, -116, 14, -112, 12, -134);
    ctx.lineTo(-12, -134);
    ctx.bezierCurveTo(-14, -112, -40, -116, -40, -86);
    ctx.closePath();
    edged(ctx, steel(ctx, -40, 40));
    disc(ctx, 0, -134, 16);
    rod(ctx, 0, -164, -134, 6, steel(ctx, -3, 3));
    disc(ctx, 0, -164, 8);
    rod(ctx, 14, -152, -134, 3, '#aab4ea');
    // How full it is.
    plate(ctx, -5, -84, 10, 52, 5);
    edged(ctx, '#1c1c50', 0.8);
    glow(ctx, 0, -48, 14, 24, 0.7, GLOW);
    ctx.fillStyle = hex(0xffffff, 0.95);
    ctx.fillRect(-2, -62, 4, 27);
  } },
  // A chamber with nothing in it, not even air, and its windows.
  { half: 96, tall: 184, fine: 2, from: 1.5, to: 11, paint: (ctx) => {
    groundShadow(ctx, 0, 0, 84, 11, 0.7);
    for (const x of [-46, 46]) {
      polygon(ctx, [[x * 0.72 - 5, -60], [x * 0.72 + 5, -60], [x + 7, 0], [x - 7, 0]]);
      edged(ctx, horizontal(ctx, x - 9, x + 9, [[0, '#333a5c'], [0.4, '#a9b2dd'], [1, '#333a5c']]));
    }
    rod(ctx, 0, -178, -140, 26, steel(ctx, -13, 13));
    disc(ctx, 0, -178, 18);
    ctx.save();
    ctx.translate(0, -100);
    ctx.rotate(Math.PI / 2);
    for (const [y, h] of [[-92, 40], [52, 40]]) {
      ctx.beginPath();
      ctx.rect(-11, y, 22, h);
      edged(ctx, steel(ctx, -11, 11));
    }
    ctx.restore();
    for (const x of [-92, 92]) {
      plate(ctx, x - 3.5, -118, 7, 36, 2);
      edged(ctx, steel(ctx, x - 4, x + 4));
    }
    const ball = ctx.createRadialGradient(-18, -128, 4, 0, -100, 62);
    for (const [at, c] of [[0, '#eef0ff'], [0.3, '#aeb9e2'], [0.66, '#5f6aa0'], [1, '#232850']] as const) ball.addColorStop(at, c);
    ctx.beginPath();
    ctx.arc(0, -100, 58, 0, 2 * Math.PI);
    edged(ctx, ball);
    for (const [x, y, r] of [[0, -98, 21], [-36, -72, 8], [37, -126, 8], [35, -72, 7]]) {
      ctx.beginPath();
      ctx.arc(x, y, r + 0.3 * r, 0, 2 * Math.PI);
      edged(ctx, horizontal(ctx, x - r, x + r, [[0, '#8d98c4'], [1, '#39406c']]), 0.9);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 2 * Math.PI);
      edged(ctx, '#3a2f9c', 0.7);
      glow(ctx, x, y, r * 1.5, r * 1.5, 1);
    }
  } },
  // A bundle of cables over two posts.
  { half: 130, tall: 104, fine: 1.6, from: 0.7, to: 4.5, paint: (ctx) => {
    groundShadow(ctx, 0, 0, 120, 8, 0.4);
    cables(ctx, [-66, -90], [62, -86], 52, 8);
    cables(ctx, [-126, -2], [-66, -92], -60, 5);
    cables(ctx, [62, -88], [126, -2], -58, 5);
    for (const [x, h] of [[-66, 96], [62, 92]]) {
      rod(ctx, x, -h, 0, 6, steel(ctx, x - 3, x + 3));
      block(ctx, x - 14, -h - 3, 28, 7);
      block(ctx, x - 10, -5, 20, 6);
    }
  } },
];

export const SHEET = 'last-lab-instruments';
const SHEET_W = 2048;
const SHEET_H = 1024;
const GAP = 8;
// Room for the shadow and the light under the foot.
const UNDER = 14;

// Paints the sheet once, and names the frame of each instrument by its number.
export function paintInstruments(textures: Phaser.Textures.TextureManager) {
  keepPicture(SHEET, SHEET);
  if (textures.exists(SHEET)) return;
  const places: { x: number; y: number; w: number; h: number }[] = [];
  let [x, y, row] = [GAP, GAP, 0];
  for (const { half, tall, fine } of INSTRUMENTS) {
    const [w, h] = [Math.ceil(2 * half * fine), Math.ceil((tall + UNDER) * fine)];
    if (x + w + GAP > SHEET_W) [x, y, row] = [GAP, y + row + GAP, 0];
    places.push({ x, y, w, h });
    x += w + GAP;
    row = Math.max(row, h);
  }
  if (y + row > SHEET_H) throw new Error('the instruments of the last Lab do not fit on their sheet');
  const texture = addPaintedTexture(
    textures,
    SHEET,
    SHEET_W,
    SHEET_H,
    (ctx) =>
      INSTRUMENTS.forEach(({ half, tall, fine, paint }, i) => {
        const at = places[i];
        ctx.save();
        ctx.beginPath();
        ctx.rect(at.x, at.y, at.w, at.h);
        ctx.clip();
        ctx.translate(at.x + half * fine, at.y + tall * fine);
        ctx.scale(fine, fine);
        paint(ctx);
        // The bright ceiling, on all that is turned up.
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = vertical(ctx, -tall, 0, [[0, 'rgba(206,196,255,0.34)'], [0.6, 'rgba(160,150,255,0.2)'], [1, 'rgba(120,110,240,0.1)']]);
        ctx.fillRect(-half, -tall, 2 * half, tall + UNDER);
        ctx.restore();
      }),
    { mips: true }
  );
  places.forEach(({ x: fx, y: fy, w, h }, i) => texture.add(i, 0, fx, fy, w, h));
}
// Where the foot of an instrument is in its frame, as an origin.
export const footOf = ({ tall }: Instrument) => tall / (tall + UNDER);
