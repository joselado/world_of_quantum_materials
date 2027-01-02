import type { Steps } from '../../art/steps';
import type { MotifPipeline, Point } from './motif';

// A lattice as sites, bonds and the tiles between them, laid anew in every frame, for the motifs of
// the last fights in which it changes. Nothing is made in a frame: all goes through the same few arrays.

const at = new Float32Array(6);
const from = new Float32Array(6);
const share = new Float32Array(6);
// Where the light comes from.
const SUN = { x: -0.6, y: -0.8 };

let pen: MotifPipeline;
export const take = (pipeline: MotifPipeline) => void (pen = pipeline);

// A bond from one point to another, `half` pixels to each side. `light` is how light it is, from 0 to 1, `heat` how
// much of the light of the motif burns in it, and `seen` how clear it is.
export function bar(ax: number, ay: number, bx: number, by: number, half: number, light: number, heat: number, seen: number) {
  const long = Math.hypot(bx - ax, by - ay);
  if (long < 0.5 || seen <= 0.004) return;
  const [nx, ny] = [((ay - by) / long) * half, ((bx - ax) / long) * half];
  const lean = 0.5 + (0.5 * (nx * SUN.x + ny * SUN.y)) / half;
  for (let k = 0; k < 6; k += 2) {
    share[k] = lean;
    share[k + 1] = heat;
  }
  from[1] = from[3] = from[5] = 0;
  corner(0, ax + nx, ay + ny, 1);
  corner(2, ax - nx, ay - ny, -1);
  corner(4, bx - nx, by - ny, -1);
  pen.piece(at, from, share, 1, light, seen);
  corner(2, bx + nx, by + ny, 1);
  pen.piece(at, from, share, 1, light, seen);
}
function corner(k: number, x: number, y: number, across: number) {
  at[k] = x;
  at[k + 1] = y;
  from[k] = across;
}

// A site, `second` for one of the second kind.
export const bead = (x: number, y: number, r: number, light: number, heat: number, seen: number, second = false) => disc(2, x, y, r, light, heat, seen, second);
// The light around one that shines.
export const halo = (x: number, y: number, r: number, light: number) => disc(5, x, y, r, light, 0, 1, false);
function disc(kind: number, x: number, y: number, r: number, light: number, heat: number, seen: number, second: boolean) {
  if (r < 0.6 || seen <= 0.004) return;
  for (let k = 0; k < 6; k += 2) {
    share[k] = second ? 1 : 0;
    share[k + 1] = heat;
  }
  const put = (k: number, u: number, v: number) => {
    at[k] = x + r * u;
    at[k + 1] = y + r * v;
    from[k] = u;
    from[k + 1] = v;
  };
  put(0, -1, -1);
  put(2, 1, -1);
  put(4, -1, 1);
  pen.piece(at, from, share, kind, light, seen);
  put(0, 1, 1);
  pen.piece(at, from, share, kind, light, seen);
}

// A piece of a tile between three points, the last of them in its middle. `tone` is the mix of the two colours, and `open` how much of
// it is an opening between the bonds.
export function facet(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, tone: number, light: number, open: number, seen: number) {
  if (seen <= 0.004) return;
  corner(0, ax, ay, 1);
  corner(2, bx, by, 1);
  corner(4, cx, cy, 0);
  from[1] = from[3] = from[5] = 0;
  for (let k = 0; k < 6; k += 2) {
    share[k] = 0;
    share[k + 1] = open;
  }
  pen.piece(at, from, share, 3 + 0.98 * tone, light, seen);
}
// How much a tile that leans to one side faces the light: `cx`, `cy` is its middle and the other point is on its outer side.
export function leanOf(cx: number, cy: number, x: number, y: number): number {
  const long = Math.hypot(x - cx, y - cy) || 1;
  return ((x - cx) * SUN.x + (y - cy) * SUN.y) / long;
}

// Where it is, a little outside of the frame too.
export const inSight = (x: number, y: number, by: number) => x > -by && x < 854 + by && y > -by && y < 480 + by;
export const farthest = ({ x, y }: Point) => Math.hypot(Math.max(x, 854 - x), Math.max(y, 480 - y));

// The colour of such a piece in the program of a motif. `body` is what it is made of.
export const NET = `
vec4 piece() {
  float heat = outLight.g;
  if (outKind > 4.5) {
    // The light that a site throws around it.
    float r = length(outTexCoord);
    return vec4(uLight * outLight.b * exp(-3.6 * r * r) * smoothstep(1.0, 0.7, r), 0.0) * outLight.a;
  }
  if (outKind < 1.5) {
    float c = outTexCoord.x;
    float round = sqrt(max(0.0, 1.0 - c * c));
    float lit = 0.42 + 0.5 * round + 0.42 * c * (2.0 * outLight.r - 1.0);
    vec3 body = mix(uB, uLight, 0.25) * 1.5;
    vec3 color = body * lit * outLight.b + uLight * (0.35 * pow(round, 6.0) * outLight.b + 1.1 * heat * round);
    float edge = smoothstep(1.0, 0.78, abs(c)) * outLight.a;
    return vec4(min(color, 0.96) * smoothstep(1.0, 0.6, abs(c)), 1.0) * edge;
  }
  if (outKind < 2.5) {
    float r = length(outTexCoord);
    float ball = sqrt(max(0.0, 1.0 - r * r * 1.5));
    vec3 body = mix(mix(uLight, vec3(1.0), 0.15), mix(uA, uLight, 0.25), outLight.r);
    vec3 color = body * (0.34 + 0.62 * ball - 0.18 * dot(outTexCoord, vec2(0.6, 0.8))) * outLight.b;
    color += uLight * (1.2 * heat * ball) + vec3(0.5) * outLight.b * smoothstep(0.34, 0.0, length(outTexCoord + vec2(0.3, 0.36)));
    float inside = smoothstep(0.84, 0.74, r);
    return vec4(min(color, 0.96) * inside, 1.0) * smoothstep(1.0, 0.86, r) * outLight.a;
  }
  float far = outTexCoord.x;
  vec3 body = mix(uA, uB, fract(outKind) / 0.98);
  // A stone with a table, or the floor of an opening.
  float cut = smoothstep(0.56, 0.6, far);
  float stone = mix(1.25 - 0.3 * far, 0.55 + 1.15 * outLight.b, cut);
  float ground = 0.68 + 0.35 * outLight.b - 0.28 * far;
  vec3 color = body * mix(stone, ground, outLight.g);
  color += uLight * 0.16 * (1.0 - outLight.g) * smoothstep(0.05, 0.0, abs(far - 0.58));
  return vec4(min(color, 0.94), 1.0) * outLight.a;
}`;

// Such a motif has no painted picture.
export function* noPicture(): Steps<HTMLCanvasElement> {
  const canvas = Object.assign(document.createElement('canvas'), { width: 2, height: 2 });
  const ctx = canvas.getContext('2d')!;
  ctx.putImageData(ctx.createImageData(2, 2), 0, 0);
  yield;
  return canvas;
}
