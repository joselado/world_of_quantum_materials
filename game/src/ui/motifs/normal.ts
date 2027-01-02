import Phaser from 'phaser';
import { CANVAS_H, CANVAS_W } from '../../config/screen';
import { getBiome } from '../../art/biomes';
import type { Steps } from '../../art/steps';
import { paintPoints, paintedLook, registerMotif } from './motif';
import type { MotifPipeline } from './motif';
import { spot, tilingOf } from './tiling';
import type { Lattice, Tiling } from './tiling';

// The motif of the normal worlds: a lattice, each of its tiles cut like a stone, grows over the frame from the lower left and goes the same way.

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
// From the lower left to the upper right of the frame.
const alongOf = (x: number, y: number) => clamp01((x / CANVAS_W + 1 - y / CANVAS_H) / 2);

const TABLE = 0.6;
// How much of the second colour of the world a tile has.
const TONES = [0, 0.3, 0.72, 0.45];
// The two kinds of sites: a light one, and a dark one in a ring of light.
const SITE_PX = [7.5, 6.2];
// How much of the way a tile takes for itself.
const SPREAD = 0.66;

const here = spot();
// What is at a point of a tiling.
export function stoneAt(net: Tiling, x: number, y: number) {
  net.at(x, y, here);
  cutStone(x - here.x, y - here.y);
  return here;
}
// The stone at a point of a tiling, without its place in the frame: its light against its tone, and how
// much of the light of a seam and of a site lies on it.
const stone = { side: 0, seam: 0, site: 0, kind: 0 };
function cutStone(dx: number, dy: number) {
  const { far, open, side, nx, ny } = here;
  const table = far < TABLE;
  // The light comes from the upper left. The table of the stone lies flat in its middle.
  const lean = -(0.6 * nx + 0.8 * ny);
  const shine = (dx * 0.6 + dy * 0.8) / 40;
  const line = (d: number, w: number) => clamp01(1 - d / w);
  if (open) {
    // An opening between the bonds: a dark floor, and the bonds as raised bars around it.
    const bar = side < 6;
    stone.side = bar ? 1.5 + 0.25 * lean : 0.6 + 0.2 * lean + 0.14 * clamp01(0.5 + shine);
    stone.seam = Math.max(bar ? 0.34 : 0, line(Math.abs(side - 6.5), 1.6) * 0.8);
  } else {
    const sheen = table ? 0.9 * clamp01(0.45 - shine) ** 2 : 0.5 * (1 - far);
    stone.side = (table ? 1.45 : 1.15 + 0.42 * lean) + sheen;
    stone.seam = Math.max(line(Math.abs(far - TABLE) * 40, 2) * 0.5, line(side, 2) * 0.6);
  }
  const r = SITE_PX[here.kind];
  stone.site = clamp01((r - here.site) * 0.8);
  stone.kind = here.kind;
  // A dark rim lifts a light site off the stones.
  const ring = line(Math.abs(here.site - r - 0.6), 2.2);
  if (here.kind) stone.seam = Math.max(stone.seam, ring);
  else stone.side *= 1 - 0.6 * ring;
}

function crystalPlane(lattice: Lattice): Steps<HTMLCanvasElement> {
  const net = tilingOf(lattice);
  return paintPoints((x, y, out) => {
    // The middle of the frame is a site, or the middle of an opening.
    stoneAt(net, x - CANVAS_W / 2, y - CANVAS_H / 2);
    const along = alongOf(here.x + CANVAS_W / 2, here.y + CANVAS_H / 2);
    dye(0.84 + 0.36 * along, out);
    out[2] = TONES[((here.tile % 4) + 4) % 4];
    out[3] = along * SPREAD + (1 - SPREAD) * here.far;
    out[4] = along * SPREAD + (1 - SPREAD) * (1 - here.far);
  });
}
// The point that was asked for last, without colour: how light the stone is, and the light on it.
export function dye(lift: number, out: Float32Array | number[]) {
  const { side, seam, site, kind } = stone;
  out[0] = clamp01((side * lift * (1 - site) + 0.55 * kind * site) / 2.6);
  out[1] = Math.max(seam * (1 - site), site * (1 - kind));
}

// The colours that the world already has: its hills, its sky, and the light that lies on an edge
// there (art/biomes.ts). Of the two ends of the sky it is the one whose hue is farther from the hills. Both
// colours are brought to about the same depth, so that the light shows in all ten.
export function worldTones(world: number): [number, number, number] {
  const { hillColor, skyTop, skyBottom, rim } = getBiome(world);
  const [hill, top, foot] = [hillColor, skyTop, skyBottom].map((c) => Phaser.Display.Color.IntegerToColor(c));
  const apart = (c: Phaser.Display.Color) => (c.s < 0.2 ? 0 : 0.5 - Math.abs(Math.abs(c.h - hill.h) - 0.5));
  return [deep(hillColor), deep(apart(foot) > apart(top) + 0.05 ? skyBottom : skyTop), rim.color];
}
function deep(color: number): number {
  const parts = [(color >> 16) & 255, (color >> 8) & 255, color & 255];
  const high = Math.max(...parts);
  const k = (92 + 0.22 * high) / high;
  return parts.reduce((all, c) => (all << 8) | Math.round(c * k), 0);
}

// The colour of a point of such a picture.
export const STONES = `
vec3 stones(vec3 p) {
  vec3 body = mix(uA, uB, p.b) * p.r * 2.3;
  return body + (uLight - 0.55 * body) * p.g;
}`;

// How far the light of the front reaches, and how soft it is (paintedLook).
const [WIDE, EDGE] = [0.07, 0.016];
// Of the frame only the part that the front has come to is drawn, or that it has not left yet. The middle of a
// tile is at most this far before or behind its points.
const TILE = 0.09;
function drawReached(at: MotifPipeline) {
  const front = at.run * (1 + 2 * WIDE + EDGE) - 0.5 * WIDE;
  if (at.opens) at.stripe(Math.max(-1, 2 * ((front - WIDE - EDGE - (1 - SPREAD)) / SPREAD - TILE) - 1), 1);
  else at.stripe(-1, Math.min(1, 2 * ((front + WIDE) / SPREAD + TILE) - 1));
}

registerMotif('usual', { closeMs: 360, openMs: 440, tones: worldTones, look: `${STONES}${paintedLook('stones', WIDE, EDGE)}`, paint: crystalPlane, plates: () => drawReached });
