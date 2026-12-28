import Phaser from 'phaser';
import type { CourseClass, MoveClass } from '../data/types';
import { EFFECT_STYLE } from './attackStyles';
import { blend } from './colors';
import { addPaintedTexture } from './paintedTexture';

// One small sign per quasiparticle, for the rows a move is chosen from: the
// battle menu and the guardians' lists. Each is the class's own attack
// silhouette (art/attackStyles.ts) reduced to a few strokes, in the class's
// own colour, so the sign on the button and the shape that crosses the field
// are the same thing. Painted once into a texture per class and drawn as an
// image from then on.

// The box the strokes below are written in, and the pixels it is painted at.
const BOX = 24;
const RES = 4;

type Pen = CanvasRenderingContext2D;
type Sign = (c: Pen) => void;

function line(c: Pen, ...pts: [number, number][]) {
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
}
function dot(c: Pen, x: number, y: number, r: number) {
  c.beginPath();
  c.arc(x, y, r, 0, 2 * Math.PI);
  c.fill();
}
function arc(c: Pen, x: number, y: number, r: number, from = 0, to = 2) {
  c.beginPath();
  c.arc(x, y, r, from * Math.PI, to * Math.PI);
  c.stroke();
}
function curve(c: Pen, y: (x: number) => number, from = 2, to = 22) {
  c.beginPath();
  for (let x = from; x <= to; x += 0.5) c.lineTo(x, y(x));
  c.stroke();
}
const wave = (x: number) => 12 - 5 * Math.sin(((x - 2) / 20) * 3 * Math.PI);

export const SIGNS = {
  // A charge with its minus sign, trailing a tail.
  electron: (c) => {
    arc(c, 15, 12, 6);
    line(c, [12.5, 12], [17.5, 12]);
    line(c, [2, 9], [6.5, 9]);
    line(c, [2, 15], [6.5, 15]);
  },
  // A smooth transverse wave.
  magnon: (c) => curve(c, wave),
  // Lattice sites on their springs.
  phonon: (c) => {
    line(c, [4, 12], [7, 12], [8.5, 7], [11, 17], [13, 7], [15.5, 17], [17, 12], [20, 12]);
    dot(c, 3.5, 12, 2.3);
    dot(c, 20.5, 12, 2.3);
  },
  // A bond torn in two, half on each side.
  spinon: (c) => {
    dot(c, 4, 15, 2.6);
    dot(c, 20, 9, 2.6);
    line(c, [6, 14], [10, 12.4]);
    line(c, [14, 11.6], [18, 10]);
  },
  // A packet of three on a dimer.
  triplon: (c) => {
    dot(c, 12, 6, 2.4);
    dot(c, 6.5, 14, 2.4);
    dot(c, 17.5, 14, 2.4);
    line(c, [4, 20], [20, 20]);
  },
  // The magnon's wave, with a charge on it.
  electromagnon: (c) => {
    curve(c, (x) => wave(x) + 2);
    line(c, [12, 2.5], [12, 9.5]);
    line(c, [8.5, 6], [15.5, 6]);
  },
  // A rail with everything on it going one way.
  chiral: (c) => {
    line(c, [2, 18], [22, 18]);
    line(c, [4, 7], [8, 11], [4, 15]);
    line(c, [10, 7], [14, 11], [10, 15]);
    line(c, [16, 7], [20, 11], [16, 15]);
  },
  // Two channels, one each way.
  helical: (c) => {
    line(c, [3, 8], [20, 8]);
    line(c, [16, 4], [20, 8], [16, 12]);
    line(c, [21, 16], [4, 16]);
    line(c, [8, 12], [4, 16], [8, 20]);
  },
  // The amplitude moving in its potential.
  higgs: (c) => {
    curve(c, (x) => 20 - 10 * ((((x - 12) / 6.9) ** 2 - 1) ** 2), 2, 22);
    dot(c, 18.9, 15.6, 2.7);
  },
  // Two worldlines exchanged.
  chargedAnyon: (c) => {
    curve(c, (x) => 12 + 6 * Math.cos(((x - 2) / 20) * 2 * Math.PI));
    c.save();
    c.globalCompositeOperation = 'destination-out';
    c.lineWidth = 6;
    curve(c, (x) => 12 - 6 * Math.cos(((x - 2) / 20) * 2 * Math.PI), 5, 9);
    c.restore();
    curve(c, (x) => 12 - 6 * Math.cos(((x - 2) / 20) * 2 * Math.PI), 2, 15);
    curve(c, (x) => 12 - 6 * Math.cos(((x - 2) / 20) * 2 * Math.PI), 19, 22);
  },
  // One fermion as two far halves.
  majorana: (c) => {
    arc(c, 8, 12, 6, 0.5, 1.5);
    arc(c, 16, 12, 6, -0.5, 0.5);
    c.save();
    c.setLineDash([1.6, 2.8]);
    line(c, [8, 12], [16, 12]);
    c.restore();
  },
  // A massive body with light ones around it.
  heavyFermion: (c) => {
    dot(c, 12, 12, 5.6);
    dot(c, 4, 6, 1.7);
    dot(c, 20.5, 8, 1.7);
    dot(c, 6, 20, 1.7);
    dot(c, 19, 19, 1.7);
  },
  // A polarization that points up or down.
  ferron: (c) => {
    line(c, [12, 3], [12, 21]);
    line(c, [8, 7], [12, 3], [16, 7]);
    line(c, [8, 17], [12, 21], [16, 17]);
  },
  // A flux that turns.
  vison: (c) => {
    arc(c, 12, 12, 7.5, -0.35, 1.35);
    line(c, [11.6, 4.2], [16.4, 5.8], [15, 10.4]);
    dot(c, 12, 12, 2);
  },
  // Fronts following each other.
  plasmon: (c) => {
    dot(c, 4, 12, 2.2);
    arc(c, 4, 12, 7, -0.3, 0.3);
    arc(c, 4, 12, 12, -0.28, 0.28);
    arc(c, 4, 12, 17, -0.24, 0.24);
  },
  // A moment inside its cloud.
  screening: (c) => {
    line(c, [12, 16], [12, 8.5]);
    line(c, [9.4, 11], [12, 8], [14.6, 11]);
    c.save();
    c.setLineDash([3.2, 3.1]);
    arc(c, 12, 12, 9.4);
    c.restore();
  },
} satisfies Record<CourseClass, Sign> as Record<MoveClass, Sign>;

// The class's own colour, lifted until it reads on a dark plate.
export function moveIconColor(moveClass: MoveClass): number {
  return blend(EFFECT_STYLE[moveClass].color, 0xffffff, moveClass === 'majorana' ? 0.75 : 0.4);
}

export function makeMoveIcon(scene: Phaser.Scene, moveClass: MoveClass, size: number, x = 0, y = 0): Phaser.GameObjects.Image {
  const key = `move-sign-${moveClass}`;
  if (!scene.textures.exists(key)) {
    addPaintedTexture(scene.textures, key, BOX * RES, BOX * RES, (c) => {
      c.scale(RES, RES);
      c.strokeStyle = c.fillStyle = '#ffffff';
      c.lineWidth = 2.1;
      c.lineCap = c.lineJoin = 'round';
      SIGNS[moveClass](c);
    });
  }
  return scene.add.image(x, y, key).setDisplaySize(size, size).setTint(moveIconColor(moveClass));
}
