import type Phaser from 'phaser';
import { fxGraphics } from '../art/attackFx';
import type { Stage } from './attacks';
import { addStrip, asLight, drawsStrips, paintStripLight } from '../art/strip';

// Draws lines and marks of light, each a coloured body with a white core. All that
// one pen draws in a frame is one strip of triangles with one painting, so a frame
// pays for one drawing however much there is of it.

// The marks, side by side in the painting. The first cell is the light across a
// line.
const CELLS = ['line', 'arrow', 'dot', 'pair', 'needle'] as const;
export type Mark = Exclude<(typeof CELLS)[number], 'line'>;
export const PEN = 'uq-pen';
const [CELL, COLUMNS] = [64, 8];

const hump = (d: number, w: number) => Math.exp(-((d / w) ** 2));
// How far a place is from the piece of a straight line between two others.
function off(x: number, y: number, ax: number, ay: number, bx: number, by: number) {
  const [dx, dy] = [bx - ax, by - ay];
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
}
// How far a place in a cell is from the drawing in it. Both run from -1 to 1, and
// y points down.
const DISTANCE: Record<Mark, (x: number, y: number) => number> = {
  arrow: (x, y) => Math.min(off(x, y, 0, 0.66, 0, -0.66), off(Math.abs(x), y, 0, -0.68, 0.3, -0.26)),
  needle: (x, y) => Math.min(off(x, y, 0, 0.66, 0, -0.66), off(Math.abs(x), Math.abs(y), 0, 0.7, 0.24, 0.36)),
  dot: (x, y) => Math.max(0, Math.hypot(x, y) - 0.16),
  // A dimer seen from above: two sites and the bond around them.
  pair: (x, y) => Math.min(Math.max(0, Math.hypot(Math.abs(x) - 0.36, y) - 0.04), Math.abs(off(x, y, -0.36, 0, 0.36, 0) - 0.4) + 0.05),
};

// Paints the next rows of the marks, and true once they are a texture.
export const paintPen = (textures: Phaser.Textures.TextureManager) =>
  paintStripLight(textures, PEN, CELL * COLUMNS, CELL, 16, (v) => {
    const y = 2 * v - 1;
    const line: [number, number] = [(1 - y * y) * (0.5 * hump(y, 0.5) + 0.5 * hump(y, 0.2)), hump(y, 0.12)];
    return (u) => {
      const cell = CELLS[Math.floor(u * COLUMNS)];
      if (!cell) return [0, 0];
      if (cell === 'line') return line;
      const x = 2 * ((u * COLUMNS) % 1) - 1;
      const d = DISTANCE[cell](x, y);
      const rim = Math.min(1, 6 * (1 - Math.max(Math.abs(x), Math.abs(y))));
      return [rim * (0.45 * hump(d, 0.26) + 0.55 * hump(d, 0.1)), rim * hump(d, 0.055)];
    };
  });

// One place on a line: where it is, how far the light reaches to either side of it,
// how bright it is there and in which colour.
export interface Dot {
  x: number;
  y: number;
  w: number;
  a: number;
  tint: number;
}

export class Pen {
  private readonly rope: Phaser.GameObjects.Rope;
  private readonly corners: Float32Array;
  // The Canvas renderer has no strips. There the same lines are stroked.
  private readonly ink: Phaser.GameObjects.Graphics | null;
  private readonly dots: Dot[] = [];
  private used = 0;
  private wide = 1;

  constructor(private readonly stage: Stage, private readonly color: number, room = 4800) {
    const { scene, onLand } = stage;
    while (!paintPen(scene.textures));
    this.rope = onLand(addStrip(scene, PEN, Math.ceil(room / 2))).setVisible(false);
    this.rope.dirty = false;
    this.corners = this.rope.vertices;
    asLight(this.rope, 1);
    this.ink = drawsStrips(scene) ? null : fxGraphics(scene, 60, 0);
  }

  // The lines grow wider in the arena as the camera goes back, so that they keep
  // most of their width on the screen.
  clear() {
    this.wide = Math.max(1, 1 / this.stage.scene.cameras.main.zoom) ** 0.85;
    this.used = 0;
    this.ink?.clear();
  }

  // Hands over what has been drawn since clear().
  show() {
    this.rope.vertices = this.corners.subarray(0, 2 * this.used);
    this.rope.setVisible(this.used > 3);
  }

  // A line through `steps` + 1 places. `at` sets each, with t from 0 to 1 along it.
  line(steps: number, at: (t: number, dot: Dot) => void) {
    const { dots } = this;
    let light = 0;
    for (let i = 0; i <= steps; i++) {
      const dot = (dots[i] ??= { x: 0, y: 0, w: 0, a: 0, tint: 0 });
      dot.tint = this.color;
      at(i / steps, dot);
      dot.w *= this.wide;
      light = Math.max(light, dot.a);
    }
    if (light <= 0.01) return;
    if (this.ink) return this.stroke(steps);
    if (this.used + 4 * steps + 6 > this.corners.length / 2) return;
    const u = 0.5 / COLUMNS;
    const [first, last] = [dots[0], dots[steps]];
    const closed = steps > 2 && Math.abs(first.x - last.x) + Math.abs(first.y - last.y) < 0.5;
    const around = (i: number) => [i ? dots[i - 1] : closed ? dots[steps - 1] : first, dots[i], i < steps ? dots[i + 1] : closed ? dots[1] : last];
    // The light is no wider than the bend it goes around, or its inner side would fold
    // over, and it thins out toward such a bend and widens again behind it.
    for (let i = 0; i <= steps; i++) {
      const [before, dot, next] = around(i);
      const [ax, ay, bx, by] = [dot.x - before.x, dot.y - before.y, next.x - dot.x, next.y - dot.y];
      const [long, on] = [Math.hypot(ax, ay), Math.hypot(bx, by)];
      const bend = long && on ? Math.abs(ax * by - ay * bx) / (long * on) : 0;
      if (bend > 0.05) dot.w = Math.min(dot.w, Math.max(1.5, (0.45 * (long + on)) / bend));
      if (i) dot.w = Math.min(dot.w, before.w + 0.5 * long);
    }
    for (let i = steps - 1; i >= 0; i--) dots[i].w = Math.min(dots[i].w, dots[i + 1].w + 0.5 * Math.hypot(dots[i].x - dots[i + 1].x, dots[i].y - dots[i + 1].y));
    // Out along one side and back along the other, both from the middle, so that the core
    // lies on the line itself also where the two rims differ in length.
    for (const side of [1, -1]) {
      for (let k = 0; k <= steps; k++) {
        const i = side > 0 ? k : steps - k;
        const [before, dot, next] = around(i);
        const [dx, dy] = [next.x - before.x, next.y - before.y];
        const far = (side * dot.w) / (Math.hypot(dx, dy) || 1);
        const alpha = Math.min(1, dot.a);
        if (side > 0 && !k) this.corner(dot.x, dot.y, u, 0.5, 0, dot.tint);
        this.corner(dot.x, dot.y, u, 0.5, alpha, dot.tint);
        this.corner(dot.x - dy * far, dot.y + dx * far, u, side > 0 ? 0 : 1, alpha, dot.tint);
        if (side < 0 && !i) this.corner(dot.x - dy * far, dot.y + dx * far, u, 1, 0, dot.tint);
      }
    }
  }

  // A mark with its middle at (x, y), `turn` in radians.
  mark(kind: Mark, x: number, y: number, w: number, h: number, turn: number, alpha: number, tint = this.color) {
    if (alpha <= 0.01) return;
    if (this.ink) {
      const ink = this.ink.lineStyle(2, tint, Math.min(1, alpha));
      if (kind === 'dot') ink.fillStyle(tint, 0.4 * Math.min(1, alpha)).fillEllipse(x, y, 0.36 * w, 0.36 * h).fillStyle(0xffffff, Math.min(1, alpha)).fillEllipse(x, y, 0.2 * w, 0.2 * h);
      else if (kind === 'pair') ink.strokeEllipse(x, y, 0.76 * w, 0.4 * h);
      else {
        const [c, s] = [Math.sin(turn) * h * 0.33, -Math.cos(turn) * h * 0.33];
        ink.lineBetween(x - c, y - s, x + c + 0.5, y + s);
        for (const side of [-1, 1]) ink.lineBetween(x + c, y + s, x + 0.4 * c - side * 0.45 * s * (w / h), y + 0.4 * s + side * 0.45 * c * (w / h));
      }
      return;
    }
    if (this.used + 6 > this.corners.length / 2) return;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    // A little inside its cell, so that nothing of the next one shows.
    const [u0, u1] = [CELLS.indexOf(kind) + 0.01, CELLS.indexOf(kind) + 0.99].map((c) => c / COLUMNS);
    const place = (sx: number, sy: number, a: number) =>
      this.corner(x + 0.5 * (sx * w * cos - sy * h * sin), y + 0.5 * (sx * w * sin + sy * h * cos), sx < 0 ? u0 : u1, sy < 0 ? 0.01 : 0.99, a, tint);
    const a = Math.min(1, alpha);
    place(-1, -1, 0);
    place(-1, -1, a);
    place(-1, 1, a);
    place(1, -1, a);
    place(1, 1, a);
    place(1, 1, 0);
  }

  destroy() {
    this.rope.destroy();
    this.ink?.destroy();
  }

  private corner(x: number, y: number, u: number, v: number, alpha: number, tint: number) {
    const { rope, corners, used } = this;
    corners[2 * used] = x;
    corners[2 * used + 1] = y;
    rope.uv[2 * used] = u;
    rope.uv[2 * used + 1] = v;
    rope.alphas[used] = alpha;
    rope.colors[used] = tint;
    this.used += 1;
  }

  private stroke(steps: number) {
    for (let i = 0; i < steps; i++) {
      const [a, b] = [this.dots[i], this.dots[i + 1]];
      const light = Math.min(1, 0.5 * (a.a + b.a));
      if (light < 0.02) continue;
      this.ink!.lineStyle(Math.max(1, 0.8 * a.w), a.tint, 0.4 * light).lineBetween(a.x, a.y, b.x, b.y);
      this.ink!.lineStyle(Math.max(1, 0.2 * a.w), 0xffffff, 0.9 * light).lineBetween(a.x, a.y, b.x, b.y);
    }
  }
}
