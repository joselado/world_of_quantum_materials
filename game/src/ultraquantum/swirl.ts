import Phaser from 'phaser';
import { blend } from '../art/colors';
import type { Stage } from './attacks';
import { ARENA_VIEW, CEILING, NEAR, NEAREST, type Spot, type View } from './fronts';
import { addStrip, asLight, paintStripLight } from '../art/strip';

// Light that streams: a sheet of triangles whose painting runs over it. What
// moves is where the painting is read, so a frame writes a few hundred numbers
// and draws one strip, however large the sheet is.

// One arm of light, side by side with itself once around the whirl. Both edges
// of the painting meet, so it repeats in both directions.
export const ARMS = 'uq-arms';

// A soft line at `at`, steep on the side that it moves to and long on the other,
// as a wave seen from above.
const line = (u: number, at: number, steep: number, long: number) => {
  const off = ((((u - at) % 1) + 1.5) % 1) - 0.5;
  return Math.exp(-((off / (off < 0 ? steep : long)) ** 2));
};

// What depends on the way across is worked out once for all rows.
const [ARMS_W, ARMS_H] = [128, 256];
const across = Array.from({ length: ARMS_W }, (_, x) => {
  const u = (x + 0.5) / ARMS_W;
  return [line(u, 0.4, 0.09, 0.26), line(u, 0.86, 0.05, 0.1), line(u, 0.4, 0.028, 0.07), line(u, 0.86, 0.02, 0.03), line(u, 0.62, 0.015, 0.02)];
});

export const paintArms = (textures: Phaser.Textures.TextureManager) =>
  paintStripLight(textures, ARMS, ARMS_W, ARMS_H, 64, (along) => {
    const v = 2 * Math.PI * along;
    const [surge, ripple] = [Math.sin(v + 0.7 * Math.sin(2 * v)), Math.sin(2 * v + 2)];
    const [a, b, c, d, e] = [0.86 * (0.72 + 0.28 * surge), 0.36 * (0.6 + 0.4 * ripple), 0.62 + 0.38 * surge, 0.4 * (0.5 + 0.5 * ripple), 0.22 * (0.5 + 0.5 * Math.sin(3 * v))];
    return (u) => {
      const [arm, second, core, secondCore, thread] = across[Math.floor(u * ARMS_W)];
      return [0.1 + a * arm + b * second, c * core + d * secondCore + e * thread];
    };
  });

// A sheet of `columns` by `rows` cells. Its owner sets the nodes, row after row,
// and hands them over.
export class LightSheet {
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly u: Float32Array;
  readonly v: Float32Array;
  readonly light: Float32Array;
  readonly tint: Uint32Array;
  private readonly node: Uint16Array;
  private readonly rope: Phaser.GameObjects.Rope;
  private readonly corners: Float32Array;

  constructor({ scene, onLand }: Stage, readonly columns: number, readonly rows: number) {
    while (!paintArms(scene.textures));
    const nodes = (columns + 1) * (rows + 1);
    [this.x, this.y, this.u, this.v, this.light] = Array.from({ length: 5 }, () => new Float32Array(nodes));
    this.tint = new Uint32Array(nodes);
    // Each row of cells is a strip, and a point more at both of its ends leads on
    // to the next one without a line between them.
    const order: number[] = [];
    for (let row = 0; row < rows; row++) {
      const [inner, outer] = [row * (columns + 1), (row + 1) * (columns + 1)];
      order.push(inner);
      for (let i = 0; i <= columns; i++) order.push(inner + i, outer + i);
      order.push(outer + columns);
    }
    this.node = Uint16Array.from(order);
    this.rope = onLand(addStrip(scene, ARMS, order.length / 2)).setVisible(false);
    this.rope.dirty = false;
    this.corners = this.rope.vertices;
  }

  // `moved` says that the nodes have new places too. Only the first `rows` rows
  // of cells are drawn, since a dark one costs the graphics card as much as a lit
  // one.
  show(moved: boolean, cores = 1, rows = this.rows) {
    const { node, x, y, u, v, light, tint, rope, corners: vertices } = this;
    const { uv, alphas, colors } = rope;
    asLight(rope, cores);
    for (let i = 0; i < node.length; i++) {
      const n = node[i];
      uv[2 * i] = u[n];
      uv[2 * i + 1] = v[n];
      alphas[i] = light[n];
      colors[i] = tint[n];
      if (!moved) continue;
      vertices[2 * i] = x[n];
      vertices[2 * i + 1] = y[n];
    }
    rope.vertices = vertices.subarray(0, 4 * (this.columns + 2) * rows);
    rope.setVisible(rows > 0);
  }

  hide() {
    this.rope.setVisible(false);
  }

  destroy() {
    this.rope.destroy();
  }
}

// How much of the painting one step inward by a factor of e takes.
const ALONG = 0.42;
const wrap = (v: number) => v - Math.floor(v);

export interface Whirling {
  // How many arms it has, and how far they wind: 0 is straight to the middle.
  arms: number;
  wind: number;
  // From its eye to its rim, in eye heights.
  eye: number;
  rim: number;
  plane?: 'ground' | 'sky';
  view?: View;
  columns?: number;
  rows?: number;
}

// A whirl of light that lies on the land or on the sky, in perspective. Its arms
// are wound against the way it turns, and this is what makes it close to the eye.
export class Whirlpool {
  private readonly sheet: LightSheet;
  private readonly radius: number[];
  // Where the painting lies while the whirl is still, and how the light fades
  // before the eye and far away.
  private readonly round: Float32Array;
  private readonly seen: Float32Array;
  private placed = false;

  constructor(stage: Stage, center: Spot, private readonly shape: Whirling) {
    const { arms: count, wind, eye, rim, plane = 'ground', view = ARENA_VIEW, columns = 60, rows = 16 } = shape;
    this.sheet = new LightSheet(stage, columns, rows);
    const high = plane === 'sky' ? -view.focus * CEILING : view.focus;
    this.radius = Array.from({ length: rows + 1 }, (_, i) => eye * Math.pow(rim / eye, i / rows));
    this.round = new Float32Array(this.sheet.x.length);
    this.seen = new Float32Array(this.sheet.x.length);
    this.radius.forEach((r, row) => {
      for (let i = 0; i <= columns; i++) {
        const [n, angle] = [row * (columns + 1) + i, (2 * Math.PI * i) / columns];
        const z = center.z + r * Math.sin(angle);
        const near = Math.max(NEAREST, z);
        this.sheet.x[n] = view.x + (view.focus * (center.x + r * Math.cos(angle))) / near;
        this.sheet.y[n] = view.horizon + high / near;
        this.round[n] = (count * (angle + wind * Math.log(r))) / (2 * Math.PI);
        this.seen[n] = Math.min(1, Math.max(0, (z - NEAREST) / ((view.near ?? NEAR) - NEAREST))) * Math.min(1, 9 / near);
      }
    });
  }

  // `turn` is how far it has turned, `run` how far the surges have run along the
  // arms, and `light` how bright it is at a radius.
  draw(turn: number, run: number, color: number, light: (r: number) => number, white: (r: number) => number, cores = 1) {
    const { sheet, radius, round, seen, shape } = this;
    const across = sheet.columns + 1;
    const turned = wrap((shape.arms * turn) / (2 * Math.PI));
    let lit = 0;
    for (let row = 0; row < radius.length; row++) {
      const r = radius[row];
      const seenLight = Math.min(1, Math.max(0, light(r)));
      const bright = seenLight < 0.012 ? 0 : seenLight;
      if (bright) lit = Math.min(sheet.rows, row + 1);
      const tint = blend(color, 0xffffff, Math.min(1, Math.max(0, white(r))));
      const along = ALONG * Math.log(r / shape.eye) + wrap(run);
      for (let i = 0; i < across; i++) {
        const n = row * across + i;
        sheet.u[n] = round[n] + turned;
        sheet.v[n] = along;
        sheet.light[n] = bright * seen[n];
        sheet.tint[n] = tint;
      }
    }
    sheet.show(!this.placed, cores, lit);
    this.placed = true;
  }

  hide() {
    this.sheet.hide();
  }

  destroy() {
    this.sheet.destroy();
  }
}

// The light of the sky on its way down: a fan that opens upward from a point, and
// the painting runs down along it.
const FAN_COLUMNS = 28;
const FAN_ROWS = 9;
export class Fan {
  private readonly sheet: LightSheet;

  constructor(stage: Stage, private readonly shafts: number) {
    this.sheet = new LightSheet(stage, FAN_COLUMNS, FAN_ROWS);
  }

  // From (x, y) up to `top`, `half` wide to each side there and `foot` wide at the
  // point itself. `front` is how far down the light has come, 0 to 1.
  draw(x: number, y: number, top: number, half: number, foot: number, front: number, run: number, sway: number, color: number, light: number, cores = 1) {
    const { sheet } = this;
    for (let row = 0; row <= FAN_ROWS; row++) {
      // 0 at the point and 1 at the top.
      const up = row / FAN_ROWS;
      const wide = foot + (half - foot) * Math.pow(up, 0.8);
      const come = Math.min(1, Math.max(0, (up - (1 - front)) / 0.3));
      const bright = light * come * (0.35 + 0.65 * Math.min(1, 2.2 * up)) * Math.min(1, (1 - up) / 0.2 + 0.25);
      const tint = blend(color, 0xffffff, 0.7 * (1 - up) * (1 - up));
      for (let i = 0; i <= FAN_COLUMNS; i++) {
        const n = row * (FAN_COLUMNS + 1) + i;
        const across = (2 * i) / FAN_COLUMNS - 1;
        sheet.x[n] = x + across * wide;
        sheet.y[n] = y + (top - y) * up;
        sheet.u[n] = 0.5 * across * this.shafts + sway;
        sheet.v[n] = 0.55 * up + wrap(run);
        sheet.light[n] = bright * Math.pow(1 - across * across, 1.5);
        sheet.tint[n] = tint;
      }
    }
    sheet.show(true, cores);
  }

  hide() {
    this.sheet.hide();
  }

  destroy() {
    this.sheet.destroy();
  }
}
