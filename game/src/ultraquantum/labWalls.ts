import type Phaser from 'phaser';
import { blend } from '../art/colors';
import { addFastGraphics } from '../art/fastGraphics';
import { CANVAS_W, HORIZON_Y, LANE_PX, type ProjectedPoint } from '../art/perspective';
import { TILE_SCALE, projectInto } from '../scenes/overworld/projection';
import { LAB_AIR } from './labCountry';
import { ACROSS, CORRIDOR, HALL, MIDDLE, PLACE, laneOf } from './labMap';

// The walls of the last Lab from inside. Between two corridors stands one wall of violet
// steel, cut off so low that nobody is hidden behind it, with a line of light along its
// edges, and one more behind the ends of the corridors. Only the outer walls go up to the
// ceiling. On both walls of a corridor and in the floor of its mouth lies a line of light
// in the colour of the one who is at its end, and a lamp stands at the mouth: a ring as
// long as that one waits, and lit once it is calm.
//
// All of it is drawn anew on each frame, as a few hundred triangles in one batch.

const TILE_PX = TILE_SCALE * LANE_PX;
// How high a wall between two corridors is, in tiles.
export const BLOCK = 0.6;
// The outer walls, from the axis, and the one behind the ring. They are so far out that
// from the last lane of the floor a wall leaves the picture before it is cut at NEAREST.
export const OUTER = ACROSS.half + 3.4;
export const END_ROW = 3.4;
// How high they are over the eye: up to the ceiling.
export const CEILING = 8.6;
const EYE = 4.1;
const NEAREST = -1.9;
const FARTHEST = 80;

const [FRONT_TOP, FRONT_FOOT, INNER, TOP, TOP_FAR] = [0x6d70bb, 0x363a78, 0x4a4e95, 0x8d92d2, 0x9ca1dc];
const [WALL_TOP, WALL_FOOT, WALL_LIGHT, WALL_POST] = [0x8a86dc, 0x4a4796, 0xeef0ff, 0x35347a];
const EDGE = 0xf1ecff;

interface Block {
  // Lanes from the axis, the one nearer to it first, and rows, north and south.
  from: number;
  to: number;
  north: number;
  south: number;
  // The worlds whose corridors run along it, on the side of the axis and on the other one.
  along?: [number | null, number | null];
}
const EDGE_OF_FLOOR = 0.6;
// The walls of one side: one along each corridor, and one behind the ends of all five. The
// one on the other side is its mirror, and the worlds are those of the right side. The one
// behind begins so far from the place before the ring that it does not cover who stands there.
export const BACK: Block = { from: HALL + EDGE_OF_FLOOR, to: ACROSS.half + 1.4, north: PLACE.south + 1.4, south: CORRIDOR.north - EDGE_OF_FLOOR };
export const WALLS: Block[] = Array.from({ length: 6 }, (_, i) => {
  const [before, after] = [i ? i + 5 : null, i < 5 ? i + 6 : null];
  const from = before ? laneOf(before) + CORRIDOR.half + EDGE_OF_FLOOR : HALL + EDGE_OF_FLOOR;
  return { from, to: from + 0.8, north: BACK.south, south: CORRIDOR.south + 0.4, along: [before, after] };
});
const BLOCKS = [BACK, ...WALLS];
const MOUTH_ROW = CORRIDOR.south + 0.75;
// The world on the other side of the axis that has the same corridor.
const mirrorOf = (world: number) => 11 - world;

export interface MouthLook {
  colorOf: (world: number) => number;
  calm: (world: number) => boolean;
}

export class LabWalls {
  readonly graphics: Phaser.GameObjects.Graphics;
  private readonly gradients: boolean;
  private readonly far: ProjectedPoint = { x: 0, y: 0, scale: 1 };
  private readonly near: ProjectedPoint = { x: 0, y: 0, scale: 1 };
  private readonly blocks: { block: Block; side: -1 | 1; lane: number }[];
  // The worlds whose corridors have both of their walls.
  private readonly mouths: number[] = [];

  constructor(
    scene: Phaser.Scene,
    private readonly look: MouthLook,
    private readonly airAt: (ahead: number) => number,
    keep: (x: number, y: number) => boolean
  ) {
    this.graphics = addFastGraphics(scene);
    this.gradients = scene.sys.renderer.type === 2;
    // A block goes where a tile under it has been cleared.
    const whole = ({ from, to, north, south }: Block, side: number) => {
      for (let y = Math.ceil(north); y <= south; y++) for (let lane = Math.ceil(from); lane <= to; lane++) if (!keep(MIDDLE + side * lane, y)) return false;
      return true;
    };
    this.blocks = BLOCKS.flatMap((block) => ([-1, 1] as const).filter((side) => whole(block, side)).map((side) => ({ block, side, lane: (side * (block.from + block.to)) / 2 })));
    const beside = this.blocks.flatMap(({ block, side }) => (block.along ?? []).map((world) => world && (side < 0 ? mirrorOf(world) : world)));
    for (let world = 1; world <= 10; world++) if (beside.filter((w) => w === world).length === 2) this.mouths.push(world);
  }

  stands(x: number, y: number): boolean {
    return this.blocks.some(({ block: b, side }) => (x - MIDDLE) * side > b.from && (x - MIDDLE) * side < b.to && y > b.north && y < b.south);
  }

  // Four corners, the first two in one colour and the last two in another.
  private quad(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number, first: number, second = first, alpha = 1) {
    if (Math.max(ax, bx, cx, dx) < 0 || Math.min(ax, bx, cx, dx) > CANVAS_W) return;
    const g = this.graphics;
    if (this.gradients) {
      g.fillGradientStyle(first, first, second, second, alpha);
      g.fillTriangle(ax, ay, bx, by, cx, cy);
      g.fillGradientStyle(first, second, second, second, alpha);
      g.fillTriangle(ax, ay, cx, cy, dx, dy);
      return;
    }
    g.fillStyle(blend(first, second, 0.5), alpha);
    g.fillTriangle(ax, ay, bx, by, cx, cy);
    g.fillTriangle(ax, ay, cx, cy, dx, dy);
  }

  // `inside` is false as long as the front of the house stands before them.
  follow(camX: number, camY: number, inside: boolean) {
    this.graphics.clear();
    if (inside) this.drawOuter(camX, camY);
    // The wall behind the corridors first, and then the others from the sides to the camera.
    const off = camX - MIDDLE;
    const far = (b: { block: Block; lane: number }) => (b.block === BACK ? Infinity : Math.abs(b.lane - off));
    this.blocks.sort((a, b) => (far(a) === far(b) ? 0 : far(b) - far(a)));
    for (const { block, side } of this.blocks) this.drawBlock(block, side, camX, camY);
    this.drawMouths(camX, camY);
  }

  private drawOuter(camX: number, camY: number) {
    const { far, near } = this;
    const step = 5;
    // To the camera, since from the corners of the hall they are seen past the row of the door.
    const last = camY - NEAREST;
    for (let row = END_ROW; row < last; row += step) {
      const south = Math.min(last, row + step);
      const [a, b] = [camY - row, camY - south];
      const [airFar, airNear] = [this.airAt(a), this.airAt(b)];
      projectInto(far, 0, a);
      projectInto(near, 0, b);
      const [f, n] = [TILE_PX * far.scale, TILE_PX * near.scale];
      const strip = (side: number, low: number, high: number, foot: number, top: number, from = 0, to = 1) => {
        const lane = MIDDLE + side * OUTER - camX;
        // Along the wall, true to the picture: what is halfway is not in the middle.
        const at = (t: number) => {
          const size = 1 / ((1 - t) / f + t / n);
          return { x: CANVAS_W / 2 + lane * size, size };
        };
        const [p, q] = [from ? at(from) : { x: CANVAS_W / 2 + lane * f, size: f }, to < 1 ? at(to) : { x: CANVAS_W / 2 + lane * n, size: n }];
        const y = (high: number, size: number) => HORIZON_Y + (EYE - high) * size;
        this.quad(p.x, y(high, p.size), q.x, y(high, q.size), q.x, y(low, q.size), p.x, y(low, p.size), blend(top, LAB_AIR, (airFar + airNear) / 2), blend(foot, LAB_AIR, (airFar + airNear) / 2));
      };
      for (const side of [-1, 1]) {
        const lane = CANVAS_W / 2 + (MIDDLE + side * OUTER - camX) * f;
        if (lane < 0 || lane > CANVAS_W) continue;
        strip(side, 0, EYE + CEILING, WALL_FOOT, WALL_TOP);
        // Two rows of windows, and a post at each fifth tile.
        strip(side, 2.6, 4.6, 0xb4b0ff, WALL_LIGHT, 0.09, 1);
        strip(side, 6.4, 9.6, 0xc4c2ff, WALL_LIGHT, 0.09, 1);
        strip(side, 0, EYE + CEILING, WALL_POST, 0x5d5bb4, 0, 0.09);
        strip(side, 0, 0.12, EDGE, EDGE);
      }
    }
  }

  private drawBlock({ from, to, north, south, along }: Block, side: -1 | 1, camX: number, camY: number) {
    const [a, b] = [Math.min(FARTHEST, camY - north), Math.max(NEAREST, camY - south)];
    if (a <= b) return;
    const { far, near } = this;
    projectInto(far, 0, a);
    projectInto(near, 0, b);
    const [f, n] = [TILE_PX * far.scale, TILE_PX * near.scale];
    const [inner, outer] = [MIDDLE + side * from - camX, MIDDLE + side * to - camX];
    const at = (lane: number, size: number) => CANVAS_W / 2 + lane * size;
    const [topFar, topNear, foot] = [far.y - BLOCK * f, near.y - BLOCK * n, near.y];
    const [airFar, airNear] = [this.airAt(a), this.airAt(b)];
    const near3 = (c: number) => blend(c, LAB_AIR, airNear);
    const far3 = (c: number) => blend(c, LAB_AIR, airFar);
    this.quad(at(inner, f), topFar, at(outer, f), topFar, at(outer, n), topNear, at(inner, n), topNear, far3(TOP_FAR), near3(TOP));
    // The side toward the camera's own lane, and the one that faces south.
    const facing = side * inner > 0 ? inner : side * outer < 0 ? outer : null;
    if (facing !== null) {
      const [fx, nx] = [at(facing, f), at(facing, n)];
      this.quad(fx, topFar, nx, topNear, nx, foot, fx, far.y, blend(INNER, LAB_AIR, (airFar + airNear) / 2), blend(FRONT_FOOT, LAB_AIR, (airFar + airNear) / 2));
      const [wf, wn] = [Math.max(0.6, 0.05 * f), Math.max(0.6, 0.05 * n)];
      this.quad(fx, topFar, fx, topFar + wf, nx, topNear + wn, nx, topNear, far3(EDGE), near3(EDGE));
      const right = along?.[facing === inner ? 0 : 1];
      if (right) {
        const world = side < 0 ? mirrorOf(right) : right;
        const [low, high] = this.look.calm(world) ? [0.16, 0.42] : [0.24, 0.34];
        const [farColor, nearColor] = [airFar, airNear].map((air) => blend(this.lightOf(world), LAB_AIR, 0.6 * air));
        this.quad(fx, far.y - high * f, nx, near.y - high * n, nx, near.y - low * n, fx, far.y - low * f, blend(farColor, nearColor, 0.5));
      }
    }
    if (camY - south < NEAREST) return;
    const [x0, x1] = [at(inner, n), at(outer, n)];
    this.quad(x0, topNear, x1, topNear, x1, foot, x0, foot, near3(FRONT_TOP), near3(FRONT_FOOT));
    const line = Math.max(0.8, 0.055 * n);
    this.quad(x0, topNear, x1, topNear, x1, topNear + line, x0, topNear + line, near3(EDGE));
  }

  private lightOf(world: number): number {
    return blend(this.look.colorOf(world), 0xffffff, this.look.calm(world) ? 0.35 : 0.05);
  }

  // The line in the floor across the mouth of each corridor.
  private drawMouths(camX: number, camY: number) {
    const ahead = camY - MOUTH_ROW;
    if (ahead < NEAREST) return;
    const { y, scale } = projectInto(this.far, 0, ahead);
    const size = TILE_PX * scale;
    for (const world of this.mouths) {
      const [x0, x1] = [-1, 1].map((end) => CANVAS_W / 2 + (MIDDLE + laneOf(world) + end * (CORRIDOR.half + 0.4) - camX) * size);
      const wide = Math.max(1, (this.look.calm(world) ? 0.2 : 0.08) * size);
      this.quad(x0, y - wide / 2, x1, y - wide / 2, x1, y + wide / 2, x0, y + wide / 2, blend(this.lightOf(world), LAB_AIR, 0.6 * this.airAt(ahead)));
    }
  }
}

// The wall behind the ring, from side to side, with its rows of windows.
export function drawEndWall(g: Phaser.GameObjects.Graphics, camX: number, camY: number, air: number) {
  const { y, scale } = projectInto({ x: 0, y: 0, scale: 1 }, 0, camY - END_ROW);
  const size = TILE_PX * scale;
  const [x0, x1] = [-1, 1].map((side) => CANVAS_W / 2 + (MIDDLE + side * OUTER - camX) * size);
  const row = (low: number, high: number, color: number) => g.fillStyle(blend(color, LAB_AIR, air)).fillRect(x0, y - high * size, x1 - x0, (high - low) * size);
  row(0, EYE + CEILING, WALL_FOOT);
  row(5.6, EYE + CEILING, blend(WALL_FOOT, WALL_TOP, 0.5));
  row(2.6, 4.6, 0xcfcfff);
  row(6.4, 9.6, WALL_LIGHT);
  g.fillStyle(blend(WALL_POST, LAB_AIR, air));
  for (let lane = -OUTER; lane <= OUTER + 0.01; lane += OUTER / 6) g.fillRect(CANVAS_W / 2 + (MIDDLE + lane - camX - 0.16) * size, y - (EYE + CEILING) * size, 0.32 * size, (EYE + CEILING) * size);
}
