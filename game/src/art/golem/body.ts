import type { Habit } from './solids';

// The body every golem shares, in units of its `size` (x right, y down, the
// origin at its centre): a giant put together from whole crystals. One
// crystal is the head; two big ones are the chest; the arms hang past the
// knees to fists larger than the head; the legs are short and planted wide.
// It has no face and no fingers.
//
// The pieces do not touch. Their grains have lost what tied them to one
// another, and what keeps them in the shape of a body is the field in the
// gaps between them (aura.ts), so a gap here is a place where that field
// shows.

export interface Grain {
  x: number;
  y: number;
  // Half its width and half its height along its own axis.
  w: number;
  h: number;
  // How far its axis leans to the right (radians).
  lean?: number;
  // A free crystal, standing out of the body.
  free?: boolean;
  // One of the large faces that carry the gloss of a crystal.
  gloss?: boolean;
  // Cut flat by the ground under it.
  sole?: boolean;
}
// A piece: grains that move as one, back to front.
export type Piece = Grain[];

export const GOLEM_SOLE = 0.98;

const both = (name: string, piece: (s: number) => Piece): [string, Piece][] => [
  [`${name}L`, piece(-1)],
  [`${name}R`, piece(1)],
];

// Back to front.
export const BODY: Record<string, Piece> = Object.fromEntries([
  ...both('thigh', (s) => [{ x: s * 0.27, y: 0.42, w: 0.18, h: 0.18, lean: -s * 0.3 }]),
  ...both('foot', (s) => [
    { x: s * 0.42, y: 0.74, w: 0.19, h: 0.17, lean: -s * 0.06, gloss: true },
    { x: s * 0.58, y: 0.89, w: 0.1, h: 0.12, lean: s * 0.3, sole: true },
    { x: s * 0.42, y: 0.92, w: 0.24, h: 0.14, sole: true },
  ]),
  ['belly', [
    { x: -0.12, y: 0.0, w: 0.14, h: 0.15, lean: -0.25 },
    { x: 0.13, y: -0.01, w: 0.14, h: 0.15, lean: 0.25 },
    { x: 0, y: 0.13, w: 0.19, h: 0.17 },
  ]],
  ['chest', [
    { x: 0.35, y: -0.92, w: 0.1, h: 0.2, lean: 0.24, free: true },
    { x: -0.36, y: -0.9, w: 0.09, h: 0.18, lean: -0.3, free: true },
    { x: -0.24, y: -0.72, w: 0.2, h: 0.17, lean: -0.2 },
    { x: 0.24, y: -0.73, w: 0.2, h: 0.18, lean: 0.24 },
    { x: -0.21, y: -0.48, w: 0.24, h: 0.25, lean: -0.16, gloss: true },
    { x: 0.21, y: -0.48, w: 0.24, h: 0.25, lean: 0.2 },
    { x: 0.01, y: -0.35, w: 0.13, h: 0.17 },
  ]],
  ...both('forearm', (s) => [
    { x: s * 1.0, y: -0.02, w: 0.08, h: 0.15, lean: s * 0.7, free: true },
    { x: s * 0.84, y: 0.06, w: 0.18, h: 0.23, lean: -s * 0.04, gloss: true },
  ]),
  ...both('elbow', (s) => [{ x: s * 0.77, y: -0.27, w: 0.09, h: 0.1, lean: s * 0.3 }]),
  ...both('fist', (s) => [
    { x: s * 0.7, y: 0.48, w: 0.09, h: 0.11, lean: s * 0.25 },
    { x: s * 0.86, y: 0.5, w: 0.2, h: 0.17, lean: s * 0.08 },
  ]),
  ...both('shoulder', (s) => [
    { x: s * 0.62, y: -0.86, w: 0.09, h: 0.19, lean: s * 0.12, free: true },
    { x: s * 0.98, y: -0.68, w: 0.09, h: 0.17, lean: s * 0.95, free: true },
    { x: s * 0.83, y: -0.87, w: 0.12, h: 0.23, lean: s * 0.42, free: true },
    { x: s * 0.74, y: -0.62, w: 0.26, h: 0.24, lean: s * 0.18, gloss: true },
  ]),
  ['head', [{ x: 0, y: -1.06, w: 0.2, h: 0.2, lean: 0.05, gloss: true }]],
]);
// The pieces that stand on the ground, which nothing lifts off it.
export const PLANTED = ['footL', 'footR'];

// Where the field runs from piece to piece, from the middle of one to the
// middle of the next.
export type Link = [number, number, number, number];
export const LINKS: Link[] = [
  [0, -1.06, 0, -0.6],
  [0, -0.4, 0, 0.08],
  ...[-1, 1].flatMap((s): Link[] => [
    [s * 0.2, -0.55, s * 0.74, -0.62],
    [s * 0.74, -0.6, s * 0.77, -0.27],
    [s * 0.77, -0.27, s * 0.84, 0.06],
    [s * 0.84, 0.06, s * 0.86, 0.5],
    [s * 0.06, 0.1, s * 0.27, 0.42],
    [s * 0.27, 0.42, s * 0.42, 0.74],
  ]),
];

// The fan of shards at the back of The Adapted, which no other golem has: four
// on a side, standing out from the chest like the rays of a sign, and where
// the field reaches out to them.
const FAN = [-0.12, 0.26, 0.64, 1.0].flatMap((up, i) =>
  [-1, 1].map((s) => ({ s, x: s * 1.1 * Math.cos(up), y: -0.52 - 0.72 * Math.sin(up), lean: s * (Math.PI / 2 - up * 1.05), h: [0.2, 0.25, 0.25, 0.2][i] }))
);
export const FAN_PIECES: Record<string, Piece> = Object.fromEntries(FAN.map((f, i) => [`fan${i}`, [{ x: f.x, y: f.y, w: 0.075, h: f.h, lean: f.lean, free: true }]]));
export const FAN_LINKS: Link[] = FAN.map((f) => [f.s * 0.62, -0.6, f.x, f.y]);

// Splinters too small to belong to a piece, adrift in the field.
export const SPLINTERS: [number, number][] = [
  [-0.5, -0.12],
  [0.52, 0.02],
  [-0.62, 0.3],
  [0.12, 0.56],
  [0.55, -1.13],
];

// What a habit is made larger by to fill the same body: a solid that comes to
// a point leaves the corners of its box empty.
export const FILL: Record<Habit, number> = {
  cubic: 1,
  octahedral: 1.26,
  prism: 1,
  spire: 1.04,
  tetragonal: 1.06,
  rhombohedral: 1,
  layer: 1,
  shard: 1.2,
};
