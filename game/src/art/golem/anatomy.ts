// The body every golem shares, in units of its `size` (x right, y down, z
// toward the viewer, the origin at its centre): a giant with a small head
// sunk between its shoulders, a slab of a chest open over a burning heart,
// arms that hang past the knees to fists larger than its head, and short
// legs planted wide. A mass is the hull of one or two ellipsoids and is
// broken into `grains` by sculpt.ts; a growth is a free crystal of the
// material's own habit standing out of the body.

export type Vec3 = [number, number, number];
export interface Ball {
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  // 0 an ellipsoid, 1 a box of the same half sizes.
  square: number;
}
export interface Mass {
  balls: Ball[];
  grains: number;
  // How hot its seams run, falling off with the distance from the heart.
  heat?: number;
  // A flat side: the sole of a foot.
  cut?: { n: Vec3; d: number };
}
export interface Growth {
  x: number;
  y: number;
  z: number;
  size: number;
  dir: Vec3;
}
export interface Light {
  x: number;
  y: number;
  z: number;
  size: number;
  eye?: boolean;
}
export interface Part {
  // What is painted, in units: left, top, right, bottom.
  box: [number, number, number, number];
  // The point it turns about when it moves.
  pivot: [number, number];
  masses: Mass[];
  growths: Growth[];
  lights: Light[];
}

export const GOLEM_HALF_W = 1.1;
export const GOLEM_TOP = 1.3;
export const GOLEM_BOTTOM = 0.99;
// Where the soles are flat on the ground.
export const GOLEM_SOLE = 0.98;

export const PART_NAMES = ['legs', 'torso', 'armL', 'armR', 'head'] as const;
export type PartName = (typeof PART_NAMES)[number];

const ball = (x: number, y: number, z: number, rx: number, ry: number, rz: number, square = 0.35): Ball => ({ x, y, z, rx, ry, rz, square });
const SOLE = { n: [0, 1, 0] as Vec3, d: GOLEM_SOLE };

// A leg stands a little forward of the other, so the figure has a stance.
const leg = (s: number, fwd: number): Mass[] => [
  { balls: [ball(s * 0.25, 0.26, 0, 0.19, 0.15, 0.19), ball(s * 0.35, 0.47, 0.06 + fwd, 0.18, 0.13, 0.18)], grains: 6, heat: 0.6 },
  { balls: [ball(s * 0.38, 0.58, 0.05 + fwd, 0.19, 0.12, 0.18, 0.5), ball(s * 0.4, 0.82, fwd, 0.2, 0.1, 0.18, 0.5)], grains: 7, heat: 0.45 },
  { balls: [ball(s * 0.39, 0.52, 0.18 + fwd, 0.115, 0.1, 0.09, 0.4)], grains: 2, heat: 0.4 },
  { balls: [ball(s * 0.4, 0.88, 0.04 + fwd, 0.21, 0.1, 0.19, 0.4), ball(s * 0.42, 0.92, 0.18 + fwd, 0.2, 0.07, 0.1, 0.4)], grains: 3, heat: 0.3, cut: SOLE },
  // Toes.
  ...[-0.105, 0.095].map((dx) => ({ balls: [ball(s * 0.425 + dx, 0.915, 0.31 + fwd, 0.105, 0.07, 0.08, 0.35)], grains: 1, heat: 0, cut: SOLE })),
];

const arm = (s: number, big: number): Part => ({
  box: s < 0 ? [-1.15, -1.3, -0.3, 0.75] : [0.3, -1.3, 1.15, 0.75],
  pivot: [s * 0.64, -0.62],
  masses: [
    // Shoulder, over the upper arm like a boulder laid on it.
    { balls: [ball(s * 0.67, -0.7, 0.06, 0.27 * big, 0.24 * big, 0.27, 0.35), ball(s * 0.79, -0.52, 0.04, 0.16, 0.16, 0.22, 0.35)], grains: 9, heat: 0.75 },
    { balls: [ball(s * 0.76, -0.42, 0, 0.155, 0.16, 0.17), ball(s * 0.81, -0.14, 0.02, 0.13, 0.12, 0.15)], grains: 5, heat: 0.6 },
    // Forearm, widening to the wrist.
    { balls: [ball(s * 0.83, -0.05, 0.08, 0.17, 0.12, 0.17, 0.4), ball(s * 0.855, 0.27, 0.12, 0.235, 0.14, 0.22, 0.45)], grains: 8, heat: 0.55 },
    { balls: [ball(s * 0.84, 0.48, 0.13, 0.2, 0.13, 0.19, 0.5)], grains: 4, heat: 0.4 },
    // Knuckles and thumb of the closed fist.
    ...[-0.135, -0.045, 0.045, 0.135].map((dx, i) => ({
      balls: [ball(s * 0.845 + dx, 0.47 + (i % 2) * 0.012, 0.31, 0.052, 0.075, 0.07, 0.6), ball(s * 0.84 + dx * 0.96, 0.6, 0.25, 0.048, 0.06, 0.07, 0.6)],
      grains: 1,
      heat: 0.25,
    })),
    { balls: [ball(s * 0.655, 0.45, 0.26, 0.055, 0.09, 0.07, 0.5), ball(s * 0.7, 0.55, 0.32, 0.05, 0.06, 0.06, 0.5)], grains: 1, heat: 0.25 },
  ],
  growths: [
    { x: s * 0.8, y: -0.9, z: -0.06, size: 0.21 * big, dir: [s * 0.5, -1, -0.1] },
    { x: s * 0.62, y: -0.97, z: -0.02, size: 0.16 * big, dir: [s * 0.12, -1, 0.1] },
    { x: s * 0.94, y: -0.74, z: 0.02, size: 0.15, dir: [s, -0.65, 0.1] },
    { x: s * 0.98, y: 0.04, z: 0.06, size: 0.13, dir: [s, -0.9, 0.1] },
  ],
  lights: [],
});

export const ANATOMY: Record<PartName, Part> = {
  legs: {
    box: [-0.75, 0.0, 0.75, 1.0],
    pivot: [0, GOLEM_SOLE],
    masses: [
      { balls: [ball(0, 0.22, 0, 0.28, 0.13, 0.19), ball(0, 0.38, 0.05, 0.13, 0.1, 0.14)], grains: 5, heat: 0.75 },
      ...leg(-1, 0.05),
      ...leg(1, 0),
    ],
    growths: [
      { x: -0.53, y: 0.56, z: 0.1, size: 0.1, dir: [-1, -0.8, 0.2] },
      { x: 0.54, y: 0.62, z: 0.05, size: 0.09, dir: [1, -0.9, 0.2] },
    ],
    lights: [],
  },
  torso: {
    box: [-0.78, -1.3, 0.78, 0.4],
    pivot: [0, 0.3],
    masses: [
      // The back, a hump that stands higher than the shoulders.
      { balls: [ball(-0.3, -0.82, -0.12, 0.24, 0.18, 0.18), ball(0.3, -0.84, -0.12, 0.25, 0.19, 0.18)], grains: 8, heat: 0.5 },
      { balls: [ball(-0.33, -0.55, -0.02, 0.27, 0.26, 0.2), ball(0.33, -0.55, -0.02, 0.27, 0.26, 0.2), ball(0, -0.12, 0, 0.27, 0.17, 0.18)], grains: 9, heat: 1 },
      // Two slabs over the chest with the heart in the gap between them.
      { balls: [ball(-0.335, -0.57, 0.23, 0.215, 0.18, 0.12, 0.45), ball(-0.21, -0.33, 0.22, 0.13, 0.11, 0.1, 0.45)], grains: 5, heat: 0.9 },
      { balls: [ball(0.335, -0.57, 0.23, 0.215, 0.18, 0.12, 0.45), ball(0.21, -0.33, 0.22, 0.13, 0.11, 0.1, 0.45)], grains: 5, heat: 0.9 },
      // Belly plates.
      { balls: [ball(-0.13, -0.08, 0.17, 0.13, 0.1, 0.09, 0.55), ball(0.13, -0.08, 0.17, 0.13, 0.1, 0.09, 0.55)], grains: 4, heat: 0.95 },
      { balls: [ball(0, 0.11, 0.12, 0.23, 0.09, 0.13, 0.55)], grains: 4, heat: 0.85 },
    ],
    growths: [
      { x: -0.4, y: -0.98, z: -0.2, size: 0.17, dir: [-0.35, -1, -0.1] },
      { x: 0.36, y: -1.0, z: -0.2, size: 0.2, dir: [0.28, -1, -0.1] },
      { x: -0.2, y: -0.98, z: -0.24, size: 0.13, dir: [-0.12, -1, 0] },
    ],
    lights: [{ x: 0, y: -0.47, z: 0.262, size: 0.14 }],
  },
  armL: arm(-1, 1.06),
  armR: arm(1, 1),
  head: {
    box: [-0.3, -1.3, 0.3, -0.7],
    pivot: [0, -0.84],
    masses: [
      { balls: [ball(0, -1.06, 0.08, 0.155, 0.16, 0.16, 0.3), ball(0, -0.92, 0.1, 0.13, 0.1, 0.12, 0.3)], grains: 3, heat: 0.3 },
      // Brow and jaw, with the eyes in the dark between them.
      { balls: [ball(-0.115, -1.11, 0.22, 0.07, 0.045, 0.08, 0.4), ball(0.115, -1.11, 0.22, 0.07, 0.045, 0.08, 0.4), ball(0, -1.06, 0.3, 0.028, 0.05, 0.045, 0.4)], grains: 1, heat: 0 },
      { balls: [ball(0, -0.89, 0.23, 0.13, 0.055, 0.09, 0.5)], grains: 1, heat: 0 },
      { balls: [ball(-0.135, -0.97, 0.17, 0.035, 0.09, 0.08, 0.3)], grains: 1, heat: 0 },
      { balls: [ball(0.135, -0.97, 0.17, 0.035, 0.09, 0.08, 0.3)], grains: 1, heat: 0 },
    ],
    growths: [],
    lights: [
      { x: -0.063, y: -1.005, z: 0.275, size: 0.044, eye: true },
      { x: 0.063, y: -1.005, z: 0.275, size: 0.044, eye: true },
    ],
  },
};
