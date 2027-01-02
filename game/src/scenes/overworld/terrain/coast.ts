import type { ContourPoint } from '../../../art/contours';
import type { Coast } from '../../../world/shore';
import type { TerrainPlan } from './types';

// Where the country ends in the sea (world/shore.ts), read once per plan at the corners of
// half tiles. The land is the part of the ground above zero. Past it the ground of the plan
// is left out, and the water that is seen there is one sheet behind all of the land
// (scenes/overworld/sea.ts).

// The land goes on at least so far around every tile that is walked on.
const AROUND_ROAD = 2;
// How far around a road the water is no deeper than its distance, well past that.
const SEEN = 5;
// Nothing stands nearer to the water than this, in tiles.
const BARE = 3.4;
// And the beach is so wide.
export const GREEN = 3;
// The hills go down to the water over so many tiles.
const SLOPE = 9;
// How far past the sides of the grid it is worked out. Past that it goes on as it ends there. The
// one in the south is only seen from near by.
const SIDE = { north: 120, south: 60 };
const FAR = 99;
// Points of it per tile.
const FINE = 2;

export class CoastLine {
  readonly north: boolean;
  // The first and the last row of tiles that it goes through.
  readonly from: number;
  readonly to: number;
  private readonly side: number;
  private readonly w: number;
  private readonly land: Float32Array;

  constructor(coast: Coast, walkable: boolean[][]) {
    const cols = walkable[0].length;
    this.north = coast.north;
    this.from = Math.floor(coast.from);
    this.to = Math.ceil(coast.to);
    this.side = coast.north ? SIDE.north : SIDE.south;
    this.w = FINE * (cols + 2 * this.side) + 1;
    this.land = new Float32Array(this.w * (FINE * (this.to - this.from + 1) + 1));
    // One column after the other, which is the cheaper way for the line of the coast.
    for (let i = 0; i < this.w; i++) {
      const x = i / FINE - this.side - 0.5;
      for (let k = i, y = this.from - 0.5; k < this.land.length; k += this.w, y += 1 / FINE) this.land[k] = coast.land(x, y);
    }
    // Where the sea lies to the north a road may lead out into it, and that one is not of the land.
    if (!this.north) for (let y = Math.max(0, this.from - SEEN); y < Math.min(walkable.length, this.to + SEEN + 1); y++) for (let x = 0; x < cols; x++) if (walkable[y][x]) this.keepAround(x, y);
  }

  // The land goes on around a tile that is walked on. Each such tile sees to the points near it,
  // since there are few of them, and many points of the sea.
  private keepAround(tx: number, ty: number) {
    const { land, w, side, from, to } = this;
    for (let y = Math.max(ty - SEEN, from - 0.5); y <= Math.min(ty + SEEN, to + 0.5); y += 1 / FINE) {
      for (let x = tx - SEEN; x <= tx + SEEN; x += 1 / FINE) {
        const k = FINE * (y + 0.5 - from) * w + FINE * (x + 0.5 + side);
        land[k] = Math.max(land[k], AROUND_ROAD - Math.hypot(Math.max(0, Math.abs(tx - x) - 0.5), Math.max(0, Math.abs(ty - y) - 0.5)));
      }
    }
  }

  // The land at a point, about the distance to the water in tiles and less than zero in it.
  at(x: number, y: number): number {
    const v = FINE * (y + 0.5 - this.from);
    if (v <= 0) return this.north ? -FAR : FAR;
    if (v >= FINE * (this.to - this.from + 1)) return this.north ? FAR : -FAR;
    const u = Math.min(this.w - 1.001, Math.max(0, FINE * (x + 0.5 + this.side)));
    const [i, j] = [u | 0, v | 0];
    const [s, t] = [u - i, v - j];
    const k = j * this.w + i;
    const { land, w } = this;
    return (land[k] * (1 - s) + land[k + 1] * s) * (1 - t) + (land[k + w] * (1 - s) + land[k + w + 1] * s) * t;
  }

  crosses = (row: number) => row >= this.from && row <= this.to;
  // How much of its height a hill has there.
  slope(x: number, y: number): number {
    const t = Math.min(1, Math.max(0, this.at(x, y) / SLOPE));
    return t * t * (3 - 2 * t);
  }
}

// Whether a tile is too near to the water for anything to stand on it, or in it.
export const isShore = ({ coast }: TerrainPlan, gx: number, gy: number): boolean => coast !== null && coast.at(gx, gy) < BARE;
export const isSea = ({ coast }: TerrainPlan, gx: number, gy: number): boolean => coast !== null && coast.at(gx, gy) < 0.7;

// The part of a shape that lies above a level (`side` 1) or under it. A corner on the level is of both
// parts, since around the road the land ends in whole rows of such corners.
export type Deep = ContourPoint & { z: number };
export function cut(pts: Deep[], level: number, side: 1 | -1): Deep[] {
  const part: Deep[] = [];
  let a = pts[pts.length - 1];
  for (const b of pts) {
    const [da, db] = [side * (a.z - level), side * (b.z - level)];
    const t = da / (da - db);
    if (da * db < 0) part.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: level });
    if (db >= 0) part.push(b);
    a = b;
  }
  return part;
}
