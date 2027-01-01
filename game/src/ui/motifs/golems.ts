import { CANVAS_H, CANVAS_W } from '../../config/screen';
import { seededRandom } from '../../art/colors';
import type { Steps } from '../../art/steps';
import { BOSS_OPPONENT_POS } from '../../scenes/battle/hud';
import { registerMotif } from './motif';
import type { MotifPipeline } from './motif';
import { dye, stoneAt, STONES, worldTones } from './normal';
import { cellsOf, tilingOf } from './tiling';
import type { Lattice } from './tiling';

// The candidates for the golem at the end of a normal world. As the crystals of a golem come together, so does
// one lattice here, out of pieces that fly in from around the frame in its dark aura and fit together
// without a seam. Its light comes up between them while the fight is built, and then they break open from where it stands.

// The middle of the golem in the fight.
const AT = { x: BOSS_OPPONENT_POS.x, y: BOSS_OPPONENT_POS.y };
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

// --- The pieces ----------------------------------------------------------------------------

// A triangle around the middle (`x`, `y`) of its piece, `far` from the golem in the direction
// (`dx`, `dy`), which turns about the axis (`ax`, `ay`) as it flies.
interface Piece {
  at: number[];
  share: Float32Array;
  x: number;
  y: number;
  far: number;
  dx: number;
  dy: number;
  ax: number;
  ay: number;
  spin: number;
  late: number;
  kind: number;
}
// What the program reads in `outKind`: how far in pixels a share of one is from its side, and the mix of
// the two colours of the world, 0 to 1.
const kindOf = (high: number, mix: number) => Math.round(high) + 0.1 + 0.8 * mix;
// How a piece at a place flies.
function flightAt(x: number, y: number, random: () => number) {
  const far = Math.hypot(x - AT.x, y - AT.y);
  const axis = 2 * Math.PI * random();
  return { x, y, far, dx: (x - AT.x) / (far + 1), dy: (y - AT.y) / (far + 1), ax: Math.cos(axis), ay: Math.sin(axis), spin: 1.4 + 1.5 * random(), late: random() };
}

// B1: large facets around the golem, each with its part of the lattice. The rings of their corners, from the golem out to behind the edge of the frame.
const RINGS = [
  { count: 1, far: 0 },
  { count: 6, far: 118 },
  { count: 8, far: 262 },
  { count: 10, far: 450 },
  { count: 12, far: 700 },
  { count: 12, far: 1080 },
];
const FACET = new Float32Array([1, 0, 0, 1, 0, 0]);
function facets(): Piece[] {
  const random = seededRandom(11);
  const rings = RINGS.map(({ count, far }, k) =>
    Array.from({ length: count }, (_, i) => {
      const turn = (2 * Math.PI * (i + 0.5 * (k % 2) + 0.42 * (random() - 0.5))) / count;
      const r = far * (0.86 + 0.28 * random());
      return { turn, x: AT.x + r * Math.cos(turn), y: AT.y + r * Math.sin(turn) };
    })
  );
  type Corner = (typeof rings)[0][0];
  const out: Piece[] = [];
  const add = (a: Corner, b: Corner, c: Corner) => {
    const [x, y] = [(a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3];
    const side = Math.max(Math.hypot(a.x - b.x, a.y - b.y), Math.hypot(b.x - c.x, b.y - c.y), Math.hypot(c.x - a.x, c.y - a.y));
    const high = Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / side;
    out.push({ at: [a.x - x, a.y - y, b.x - x, b.y - y, c.x - x, c.y - y], share: FACET, ...flightAt(x, y, random), kind: kindOf(high, 0.12 * random()) });
  };
  for (let k = 1; k < rings.length; k++) {
    const [inner, outer] = [rings[k - 1], rings[k]];
    if (inner.length === 1) {
      outer.forEach((b, i) => add(inner[0], b, outer[(i + 1) % outer.length]));
      continue;
    }
    // Around both rings at once, always on from the one that is behind.
    const turnOf = (ring: Corner[], i: number) => ring[i % ring.length].turn + 2 * Math.PI * Math.floor(i / ring.length);
    for (let i = 0, o = 0; i < inner.length || o < outer.length; ) {
      const [a, b] = [inner[i % inner.length], outer[o % outer.length]];
      if (o >= outer.length || (i < inner.length && turnOf(inner, i + 1) < turnOf(outer, o + 1))) add(a, b, inner[++i % inner.length]);
      else add(a, b, outer[++o % outer.length]);
    }
  }
  // The ones by the golem come last, so they are always the nearest.
  return out.sort((p, q) => q.far - p.far);
}

// B2: the stones of the lattice themselves, much larger than in the usual motif.
const LARGE = 1.55;
const INSIDE = new Float32Array([1 / 3, 1 / 3, 0, 0.5, 0, 0.5]);
const REACH = 150;
function stones(lattice: Lattice): Piece[] {
  const random = seededRandom(31);
  const { a, b, tiles } = tilingOf(lattice, LARGE);
  const out: Piece[] = [];
  const many = 14;
  for (let n = -many; n <= many; n++)
    for (let m = -many; m <= many; m++)
      for (const corners of tiles) {
        const points = corners.map(([x, y]) => [AT.x + x + n * a[0] + m * b[0], AT.y + y + n * a[1] + m * b[1]]);
        const [x, y] = [0, 1].map((c) => points.reduce((sum, p) => sum + p[c], 0) / points.length);
        if (x < -REACH || x > CANVAS_W + REACH || y < -REACH || y > CANVAS_H + REACH) continue;
        const flight = flightAt(x, y, random);
        // Near one of the two colours, since half of each is grey.
        const mix = random() < 0.5 ? 0.16 * random() : 1 - 0.16 * random();
        points.forEach(([px, py], i) => {
          const [qx, qy] = points[(i + 1) % points.length];
          const at = [0, 0, px - x, py - y, qx - x, qy - y];
          const high = Math.abs(at[2] * at[5] - at[3] * at[4]) / Math.hypot(qx - px, qy - py);
          out.push({ ...flight, at, share: INSIDE, kind: kindOf(3 * high, mix) });
        });
      }
  return out.sort((p, q) => q.far - p.far);
}

// --- Their way -----------------------------------------------------------------------------

const DEEP = 700;
// Where the light comes from, and how light a piece is that lies flat.
const SUN = { x: -0.5, y: -0.58 };
const FLAT = 0.74;
const corners = new Float32Array(6);
// Where a piece is: its way out from the golem and toward the eye, its turn, and how much lighter it is.
const pose = { out: 0, z: 0, turn: 0, seen: 1, flare: 0 };

function layPieces(piecesOf: (lattice: Lattice) => Piece[], size: number) {
  return (lattice: Lattice) => {
    const pieces = piecesOf(lattice);
    // Where each corner is in the cells of the lattice, which goes on from piece to piece.
    const net = cellsOf(tilingOf(lattice, size));
    const from = pieces.map(({ at, x, y }) => {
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
      for (let i = 0; i < pieces.length; i++) {
        const t = pieces[i];
        pose.seen = 1;
        if (opens ? !breakOpen(t, run, hold) : !flyIn(t, run)) continue;
        const { out, z, turn, seen, flare } = pose;
        const [c, s] = [Math.cos(turn), Math.sin(turn)];
        const { ax, ay } = t;
        const [ox, oy] = [t.x + t.dx * out - AT.x, t.y + t.dy * out - AT.y];
        // The three corners turned about the axis, and seen from the eye over the golem.
        for (let k = 0; k < 6; k += 2) {
          const [x, y] = [t.at[k], t.at[k + 1]];
          const along = (ax * x + ay * y) * (1 - c);
          const near = DEEP / Math.max(120, DEEP - z - (ax * y - ay * x) * s);
          corners[k] = AT.x + (ox + x * c + ax * along) * near;
          corners[k + 1] = AT.y + (oy + y * c + ay * along) * near;
        }
        const light = clamp01(FLAT * Math.abs(c) + 0.9 * Math.abs(ay * s * SUN.x - ax * s * SUN.y) + flare);
        pipeline.piece(corners, from[i], t.share, t.kind, 0.85 * light, seen);
      }
    };
  };
}

// From behind the edge of the frame, turning, into its place, where it flares.
function flyIn(t: Piece, run: number): boolean {
  const way = Math.min(1, t.far / 700);
  const go = clamp01((run - 0.5 * (1 - way) - 0.06 * t.late) / 0.44);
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
function breakOpen(t: Piece, run: number, hold: number): boolean {
  const way = Math.min(1, t.far / 700);
  const lit = clamp01((1.5 * hold - 1.2 * way) / 0.3);
  const go = clamp01((run - 0.3 * way - 0.06 * t.late) / 0.64);
  if (go === 1) return false;
  const gone = go * go * (1.5 - 0.5 * go);
  pose.z = 40 * lit * (1 - 0.7 * way) + 560 * gone;
  pose.out = 15 * lit * (1 - 0.6 * way) + 640 * gone;
  pose.turn = (0.07 * lit * (1 - way) + 1.3 * gone) * t.spin * (t.late > 0.5 ? 1 : -1);
  pose.seen = clamp01((1 - go) * 4);
  pose.flare = 0.14 * lit * (1 - 0.7 * way);
  return true;
}

// --- The program ---------------------------------------------------------------------------

// `aura` is the dark field behind the pieces, which closes from the edge of the frame and is opaque when it
// has, with the light of the golem in it. The pieces fit without a mark, and the light of the golem is in the cracks.
const look = `${STONES}
const vec2 GOLEM = vec2(${AT.x}.0, ${AT.y}.0);
const vec3 VIOLET = vec3(0.64, 0.36, 1.0);
float lightAt(float r) { return exp(-r / mix(90.0, 330.0, uHold)) * uHold * (1.0 - 0.6 * uRun * uOpen); }
vec3 cell(vec2 p) { vec2 f = (fract(p) * ${INNER}.0 + ${MARGIN}.0) / ${CELL}.0; return picture(f.x, f.y); }
vec4 aura(vec2 at, float r, vec3 glow) {
  float tongues = 46.0 * sin(at.x * 0.021 + 2.0 * sin(at.y * 0.013)) + 30.0 * sin(at.y * 0.034 + at.x * 0.012);
  float shut = smoothstep(0.0, 190.0, r + tongues - mix(860.0, -290.0, uRun));
  float edge = mix(-260.0, 1000.0, uRun * (1.6 - 0.6 * uRun));
  float stays = smoothstep(0.0, 170.0, r + tongues - edge);
  float cover = mix(shut, stays, uOpen);
  float ring = exp(-abs(r - edge - 110.0) / 46.0) * uOpen * smoothstep(0.0, 0.12, uRun) * (1.0 - uRun);
  // Deeper in the dark lies one more layer of the same lattice, half as large.
  vec2 p = 2.0 * (at - GOLEM);
  vec3 deep = cell(vec2(dot(uNet.xy, p), dot(uNet.zw, p)));
  vec3 color = vec3(0.075, 0.03, 0.135) + uA * 0.34 * deep.r + uLight * 0.16 * deep.g + glow * (0.95 * lightAt(r) + 0.1 * exp(-r / 420.0));
  return vec4(min(color, 0.92) * cover + glow * 0.6 * ring, max(cover, 0.5 * ring));
}
vec4 look(vec2 at) {
  float r = length(at - GOLEM);
  vec3 glow = mix(VIOLET, uFoe * 0.6 + 0.4, 0.45);
  if (outKind < 0.0) return aura(at, r, glow);
  float rim = min(outLight.r, min(outLight.g, 1.0 - outLight.r - outLight.g)) * floor(outKind);
  vec3 p = cell(outTexCoord);
  p.b = fract(outKind) * 1.25 - 0.125;
  float light = outLight.b / 0.85;
  vec3 color = stones(p) * (0.28 + 0.95 * light);
  // The light comes from the golem, and far from it the pieces are in the dark.
  color *= 0.72 + 0.48 * exp(-r / 340.0);
  float l = lightAt(r);
  // A piece shows its edge while it flies and where the light of the golem is behind it.
  float loose = clamp(4.0 * abs(light - ${FLAT}), 0.0, 1.0);
  float line = 1.0 - smoothstep(0.8, 3.4, rim);
  color += uLight * (0.4 * loose * line) + glow * (l * (0.3 * p.g + 0.2) + line * l * 1.5);
  return vec4(min(color, 0.96), 1.0) * outLight.a;
}`;

const FACETS = 0.8;
const motif = { wayMs: 760, closeMs: 660, holdMs: 380, openMs: 720, tones: worldTones, look, paint: paintCell };
const cells = (size: number) => (lattice: Lattice) => cellsOf(tilingOf(lattice, size));
registerMotif('golem1', { ...motif, net: cells(FACETS), plates: layPieces(facets, FACETS) });
registerMotif('golem2', { ...motif, net: cells(LARGE), plates: layPieces(stones, LARGE) });
