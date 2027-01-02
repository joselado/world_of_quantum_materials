import { CANVAS_H, CANVAS_W } from '../../config/screen';
import { seededRandom } from '../../art/colors';
import type { Steps } from '../../art/steps';
import { BOSS_OPPONENT_POS } from '../../scenes/battle/hud';
import { registerMotif } from './motif';
import type { MotifPipeline, Point } from './motif';
import { dye, stoneAt, STONES, worldTones } from './normal';
import { cellsOf, tilingOf } from './tiling';
import type { Lattice } from './tiling';

// The motif for the golem at the end of a normal world. As the crystals of a golem come together, so does
// one lattice here, out of large facets that fly in from around the frame in its dark aura and fit together
// without a seam. Its light comes up between them while the fight is built, and then they break open from where it stands.
// They are cut along the rows of the lattice, so each crack is straight and all of them have three directions.

// The middle of the lattice, where a golem stands in the fight.
const AT = BOSS_OPPONENT_POS;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

// --- The picture: one cell of the lattice, cut as in the motif of the normal worlds --------

const CELL = 256;
const MARGIN = 4;
const INNER = CELL - 2 * MARGIN;
const ROWS = 8;
function* paintCell(lattice: Lattice): Steps<HTMLCanvasElement> {
  const canvas = Object.assign(document.createElement('canvas'), { width: CELL, height: CELL });
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const net = tilingOf(lattice);
  const { a, b } = net;
  const out = [0, 0];
  for (let y0 = 0; y0 < CELL; y0 += ROWS) {
    const image = ctx.createImageData(CELL, ROWS);
    for (let i = 0, y = y0; y < y0 + ROWS; y++)
      for (let x = 0; x < CELL; x++, i += 4) {
        const [u, v] = [(x + 0.5 - MARGIN) / INNER, (y + 0.5 - MARGIN) / INNER];
        stoneAt(net, u * a[0] + v * b[0], u * a[1] + v * b[1]);
        dye(1, out);
        image.data[i] = 255 * out[0];
        image.data[i + 1] = 255 * out[1];
        image.data[i + 3] = 255;
      }
    ctx.putImageData(image, 0, y0);
    yield;
  }
  return canvas;
}

// --- The facets ----------------------------------------------------------------------------

// A triangle around the middle (`x`, `y`) of its facet, which turns about the axis (`ax`, `ay`) as it flies, and
// how far it is from the middle of the motif, in pixels (`far`) and as a share of the whole way to the corner of the frame (`way`), and
// in which direction.
interface Facet {
  at: number[];
  x: number;
  y: number;
  far: number;
  way: number;
  dx: number;
  dy: number;
  ax: number;
  ay: number;
  spin: number;
  late: number;
  kind: number;
}
// How long the sides of a facet are, about, and how near the middle of the motif they are half as long.
const SIDE = 250;
const FINE = 300;
// The size of the lattice against the one of the usual motif.
const SIZE = 0.8;
const SHARE = new Float32Array([1, 0, 0, 1, 0, 0]);
type Side = [number, number];
// The three directions of the cuts: two sides of the cell, so many cells long that a facet has its size, and the shorter
// diagonal between them.
function cutsOf(lattice: Lattice): { a: Side; b: Side; c: Side } {
  const net = tilingOf(lattice, SIZE);
  const long = ([x, y]: Side): Side => {
    // Even, so that half of it ends on a row of the lattice too.
    const n = 2 * Math.max(1, Math.round(SIDE / 2 / Math.hypot(x, y)));
    return [n * x, n * y];
  };
  const a = long(net.a);
  let b = long(net.b);
  // With an angle under 90 degrees between the two, the diagonal from end to end is the shorter one.
  if (a[0] * b[0] + a[1] * b[1] < 0) b = [-b[0], -b[1]];
  return { a, b, c: [b[0] - a[0], b[1] - a[1]] };
}
// What the program reads in `outKind`: its whole part has 1 for half a facet and 2 for one that stands the other way round, and
// the rest is the mix of the two colours of the world.
const kindOf = (half: boolean, turned: boolean, mix: number) => 1 + (half ? 1 : 0) + (turned ? 2 : 0) + 0.1 + 0.8 * mix;
// Around the middle `to`, where the golem is.
function facetsOf(lattice: Lattice, to: Point): Facet[] {
  const random = seededRandom(11);
  const { a, b, c } = cutsOf(lattice);
  const sides = [a, b, c].map(([x, y]) => [x / Math.hypot(x, y), y / Math.hypot(x, y)]);
  const out: Facet[] = [];
  const reach = SIDE;
  // From the corner (`x`, `y`) along `k` times the two sides, `k` below 0 for one that stands the other way round.
  const add = (x: number, y: number, k: number) => {
    const [px, py, qx, qy] = [x + k * a[0], y + k * a[1], x + k * b[0], y + k * b[1]];
    const [mx, my] = [(x + px + qx) / 3, (y + py + qy) / 3];
    if (mx < -reach || mx > CANVAS_W + reach || my < -reach || my > CANVAS_H + reach) return;
    const far = Math.hypot(mx - to.x, my - to.y);
    if (Math.abs(k) === 1 && (Math.hypot(mx - AT.x, my - AT.y) < FINE || random() < 0.3)) {
      const h = k / 2;
      add(x, y, h);
      add(x + h * a[0], y + h * a[1], h);
      add(x + h * b[0], y + h * b[1], h);
      add(x + h * (a[0] + b[0]), y + h * (a[1] + b[1]), -h);
      return;
    }
    const [ax, ay] = sides[Math.floor(3 * random())];
    out.push({ at: [x - mx, y - my, px - mx, py - my, qx - mx, qy - my], x: mx, y: my, far, way: 0, dx: (mx - to.x) / (far + 1), dy: (my - to.y) / (far + 1), ax, ay, spin: (random() < 0.5 ? -1 : 1) * (1.3 + random()), late: random(), kind: kindOf(Math.abs(k) < 1, k < 0, 0.12 * random()) });
  };
  for (let n = -12; n <= 12; n++)
    for (let m = -12; m <= 12; m++) {
      const [x, y] = [AT.x + n * a[0] + m * b[0], AT.y + n * a[1] + m * b[1]];
      add(x, y, 1);
      add(x + a[0] + b[0], y + a[1] + b[1], -1);
    }
  const farthest = Math.hypot(Math.max(to.x, CANVAS_W - to.x), Math.max(to.y, CANVAS_H - to.y)) + reach / 2;
  for (const facet of out) facet.way = Math.min(1, facet.far / farthest);
  // The ones by the golem come last, so they are always the nearest.
  return out.sort((p, q) => q.far - p.far);
}
// For the program: how high a facet is over each of its sides, and how much each side faces the light.
// The corners are in the order of `SHARE`, and the side across from the first one is the diagonal.
function facesOf(lattice: Lattice) {
  const { a, b, c } = cutsOf(lattice);
  const area = Math.abs(a[0] * b[1] - a[1] * b[0]);
  const wide = [c, b, a].map(([x, y]) => Math.hypot(x, y));
  // From the corner across to the side, along its normal.
  const face = ([x, y]: Side, [tx, ty]: Side) => {
    const [nx, ny] = [-y / Math.hypot(x, y), x / Math.hypot(x, y)];
    return -(nx * 0.6 + ny * 0.8) * Math.sign(nx * tx + ny * ty);
  };
  return { uHigh: wide.map((w) => area / w), uFace: [face(c, a), face(b, [-a[0], -a[1]]), face(a, [-b[0], -b[1]])] };
}

// --- Their way -----------------------------------------------------------------------------

const DEEP = 700;
// Where the light comes from, and how light a facet is that lies flat.
const SUN = { x: -0.5, y: -0.58 };
const FLAT = 0.74;
const corners = new Float32Array(6);
// Where a facet is: its way out from the golem and toward the eye, its turn, and how much lighter it is.
const pose = { out: 0, z: 0, turn: 0, seen: 1, flare: 0 };

// `to` is where the golem is, on the screen that is left while they come, and in the fight while they go.
function layFacets(lattice: Lattice, to: Point) {
  const facets = facetsOf(lattice, to);
  // Where each corner is in the cells of the lattice, which goes on from facet to facet.
  const net = cellsOf(tilingOf(lattice, SIZE));
  const from = facets.map(({ at, x, y }) => {
    const out = new Float32Array(6);
    for (let k = 0; k < 6; k += 2) {
      const [px, py] = [x + at[k] - AT.x, y + at[k + 1] - AT.y];
      out[k] = px * net[0] + py * net[1];
      out[k + 1] = px * net[2] + py * net[3];
    }
    return out;
  });
  return (pipeline: MotifPipeline) => {
    const { run, opens, hold } = pipeline;
    pipeline.ground();
    for (let i = 0; i < facets.length; i++) {
      const t = facets[i];
      if (opens ? !breakOpen(t, run, hold) : !flyIn(t, run)) continue;
      const { out, z, turn, seen, flare } = pose;
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      const { ax, ay } = t;
      const [ox, oy] = [t.x + t.dx * out - to.x, t.y + t.dy * out - to.y];
      // The three corners turned about the axis, and seen from the eye over the golem.
      for (let k = 0; k < 6; k += 2) {
        const [x, y] = [t.at[k], t.at[k + 1]];
        const along = (ax * x + ay * y) * (1 - c);
        const near = DEEP / Math.max(120, DEEP - z - (ax * y - ay * x) * s);
        corners[k] = to.x + (ox + x * c + ax * along) * near;
        corners[k + 1] = to.y + (oy + y * c + ay * along) * near;
      }
      const light = clamp01(FLAT * Math.abs(c) + 0.9 * Math.abs(ay * s * SUN.x - ax * s * SUN.y) + flare);
      pipeline.piece(corners, from[i], SHARE, t.kind, 0.85 * light, seen);
    }
  };
}

// From behind the edge of the frame, turning, into its place, where it flares.
function flyIn(t: Facet, run: number): boolean {
  const go = clamp01((run - 0.48 * (1 - t.way) - 0.06 * t.late) / 0.46);
  if (!go) return false;
  const left = (1 - go) ** 2.2;
  pose.out = 420 * left;
  pose.z = 480 * left;
  pose.turn = t.spin * 1.4 * left;
  pose.seen = clamp01(6 * go);
  pose.flare = 0.3 * clamp01(1 - Math.abs(go - 0.86) / 0.14);
  return true;
}
// What is by the golem lifts first, in its light, and goes first.
function breakOpen(t: Facet, run: number, hold: number): boolean {
  const lit = clamp01((1.5 * hold - 1.2 * t.way) / 0.3);
  const go = clamp01((run - 0.46 * t.way - 0.06 * t.late) / 0.48);
  if (go === 1) return false;
  const gone = go * go * (1.5 - 0.5 * go);
  pose.z = 40 * lit * (1 - 0.7 * t.way) + 440 * gone;
  pose.out = 15 * lit * (1 - 0.6 * t.way) + 330 * gone;
  pose.turn = (0.07 * lit * (1 - t.way) + 1.3 * gone) * t.spin;
  pose.seen = clamp01((1 - go) * 4);
  pose.flare = 0.14 * lit * (1 - 0.7 * t.way);
  return true;
}

// --- The program ---------------------------------------------------------------------------

// `aura` is the dark field behind the facets, which closes from the edge of the frame and is opaque when it
// has, with the light of the golem in it. At rest the lattice goes on from facet to facet, and each facet is cut: along its
// sides runs a bevel, light where it faces the light and dark on the other side.
const look = `${STONES}
uniform vec3 uHigh;
uniform vec3 uFace;
const vec3 VIOLET = vec3(0.64, 0.36, 1.0);
float lightAt(float r) { return exp(-r / mix(90.0, 330.0, uHold)) * uHold * (1.0 - 0.6 * uRun * uOpen); }
vec3 cell(vec2 p) { vec2 f = (fract(p) * ${INNER}.0 + ${MARGIN}.0) / ${CELL}.0; return picture(f.x, f.y); }
vec4 aura(vec2 at, float r, vec3 glow) {
  // Far from the front nothing of it is left, and that needs no work.
  float reach = length(max(uFoeAt, vec2(${CANVAS_W}.0, ${CANVAS_H}.0) - uFoeAt));
  float border = mix(reach + 76.0, -290.0, uRun);
  float edge = mix(-260.0, reach + 80.0, uRun * (1.3 - 0.3 * uRun));
  if (uOpen < 0.5 ? r < border - 80.0 : r < edge - 450.0) return vec4(0.0);
  float tongues = 0.0;
  if (r < mix(border, edge, uOpen) + 270.0) tongues = 46.0 * sin(at.x * 0.021 + 2.0 * sin(at.y * 0.013)) + 30.0 * sin(at.y * 0.034 + at.x * 0.012);
  float shut = smoothstep(0.0, 190.0, r + tongues - border);
  float stays = smoothstep(0.0, 170.0, r + tongues - edge);
  float cover = mix(shut, stays, uOpen);
  float ring = exp(-abs(r - edge - 110.0) / 46.0) * uOpen * smoothstep(0.0, 0.12, uRun) * (1.0 - uRun);
  // Deeper in the dark lies one more layer of the same lattice, half as large.
  vec2 p = 2.0 * (at - vec2(${AT.x}.0, ${AT.y}.0));
  vec3 deep = cell(vec2(dot(uNet.xy, p), dot(uNet.zw, p)));
  vec3 color = vec3(0.075, 0.03, 0.135) + uA * 0.34 * deep.r + uLight * 0.16 * deep.g + glow * (0.95 * lightAt(r) + 0.1 * exp(-r / 420.0));
  return vec4(min(color, 0.92) * cover + glow * 0.6 * ring, max(cover, 0.5 * ring));
}
vec4 look(vec2 at) {
  float r = length(at - uFoeAt);
  vec3 glow = mix(VIOLET, uFoe * 0.6 + 0.4, 0.45);
  if (outKind < 0.0) return aura(at, r, glow);
  float sort = floor(outKind) - 1.0;
  float turned = step(1.5, sort);
  float size = 1.0 - 0.5 * (sort - 2.0 * turned);
  vec3 far = vec3(outLight.r, outLight.g, 1.0 - outLight.r - outLight.g) * uHigh * size;
  float rim = min(far.x, min(far.y, far.z));
  float face = (far.x <= rim ? uFace.x : far.y <= rim ? uFace.y : uFace.z) * (1.0 - 2.0 * turned);
  vec3 p = cell(outTexCoord);
  p.b = fract(outKind) * 1.25 - 0.125;
  float light = outLight.b / 0.85;
  float l = lightAt(r);
  // A facet shows its cut most while it flies and where the light of the golem is behind it.
  float loose = clamp(4.0 * abs(light - ${FLAT}) + 1.6 * l, 0.0, 1.0);
  float bevel = 1.0 - smoothstep(6.0, 7.5, rim);
  float crest = 1.0 - smoothstep(0.0, 1.3, abs(rim - 7.2));
  // Its table is a little lighter toward one corner, as a polished face is.
  float polish = 0.14 * (outLight.r - 0.33) * (1.0 - 2.0 * turned);
  vec3 color = stones(p) * (0.24 + 0.8 * light) * (1.0 + polish + bevel * face * mix(0.28, 0.6, loose));
  // The light comes from the golem, and far from it the facets are in the dark.
  color *= 0.72 + 0.48 * exp(-r / 340.0);
  color += uLight * (crest * mix(0.06, 0.3, loose)) + glow * l * (0.24 * p.g + 0.14 + 0.6 * bevel);
  return vec4(min(color, 0.96), 1.0) * outLight.a;
}`;

registerMotif('golem', {
  closeMs: 660,
  holdMs: 380,
  openMs: 660,
  tones: worldTones,
  look,
  paint: paintCell,
  net: (lattice) => cellsOf(tilingOf(lattice, SIZE)),
  plates: layFacets,
  more: facesOf,
});
