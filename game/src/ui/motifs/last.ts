import { BOSS_OPPONENT_POS } from '../../scenes/battle/hud';
import { registerMotif } from './motif';
import type { MotifPipeline, Point } from './motif';
import { NET, bar, bead, facet, farthest, inSight, leanOf, noPicture, take } from './net';
import { worldTones } from './normal';

// The motif before The Quantum Adapted, who has learned from the whole road: all nine lattices, each of which grows
// out of the one before, and the last one breaks. Every way between two of them is one that a plane
// lattice can take:
//
//   0 dimer net    its squares turn until they stand straight, and the bonds of the dimers go
//   1 square       a site comes into the middle of each cell
//   2 centred      it goes, and a site comes onto the middle of each bond
//   3 Lieb         they go, and the cell leans over
//   4 oblique      a strain makes its two sides equal
//   5 rhombic      a strain brings them to 60 degrees, and the short diagonal becomes a bond
//   6 triangular   one site in three is taken out
//   7 honeycomb    each site opens into a triangle, which grows until it meets its neighbours
//   8 kagome
//
// From the square to the triangular lattice, each moment of a strain is a lattice too.

const AT = BOSS_OPPONENT_POS;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (v: number) => v * v * (3 - 2 * v);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

const LAST = 8;
// Of the time of one lattice, when its change begins at the corner of the frame, and how long it takes. The rest of the time it stands still.
const LATER = 0.2;
const CHANGE = 0.44;

// The two sides of the cell of the lattices 1 to 6, as length and angle.
const DEG = Math.PI / 180;
const CELLS = [
  [74, 0, 74, 90],
  [100, 0, 100, 90],
  [104, 0, 104, 90],
  [86, 0, 103, 74],
  [82, -35.26, 82, 35.26],
  [94, -30, 94, 30],
];
// How far the sites of the dimer net stand from those of a square lattice, in units of its cell of four.
const TURNED = 0.25 - 0.18301;
const NET_STEP = [68, 74];

// How far the lattice is at a place that is `d` of the way from the golem to the corner of the frame.
let stage = 0;
let inside = 0;
const phaseAt = (d: number) => stage + ease(clamp01((inside - LATER * d) / CHANGE));

const BAR = 5.5;
const SITE = 11.5;
const R = 16;

// What comes and goes as a whole: how clear it is at a place, and where the pieces are on their way out.
const veil = { seen: 1, x: 0, y: 0, grow: 1 };
const cell = { ax: 0, ay: 0, bx: 0, by: 0 };
function cellAt(p: number) {
  const k = Math.min(CELLS.length - 2, Math.max(0, Math.floor(p - 1)));
  const t = p - 1 - k;
  const [from, to] = [CELLS[k], CELLS[k + 1]];
  const [la, wa, lb, wb] = [mix(from[0], to[0], t), mix(from[1], to[1], t) * DEG, mix(from[2], to[2], t), mix(from[3], to[3], t) * DEG];
  cell.ax = la * Math.cos(wa);
  cell.ay = la * Math.sin(wa);
  cell.bx = lb * Math.cos(wb);
  cell.by = lb * Math.sin(wb);
}

// The sites of one frame, in a table that all families of lattices use.
const W = 2 * R + 1;
const px = new Float32Array(W * W);
const py = new Float32Array(W * W);
const phase = new Float32Array(W * W);
const shown = new Float32Array(W * W);
const index = (i: number, j: number) => (i + R) * W + j + R;

function lay(pipeline: MotifPipeline, middle: Point, reach: number) {
  const { run, opens, hold, calm } = pipeline;
  take(pipeline);
  // With little motion it is the last lattice only.
  const along = calm ? LAST : opens ? hold * LAST * 1.06 : 0;
  stage = Math.min(LAST - 1, Math.floor(along));
  inside = along >= LAST ? 1 : along - stage;
  const gone = opens && !calm ? run : 0;
  // Where each site is.
  const step = mix(NET_STEP[0], NET_STEP[1], 0.5);
  for (let i = -R; i <= R; i++)
    for (let j = -R; j <= R; j++) {
      const at = index(i, j);
      // Its place in the lattice that it comes from says when its change begins.
      const first = Math.max(1, stage);
      if (first <= 6) cellAt(first);
      const [x0, y0] = stage === 0 ? [i * step, j * step] : [i * cell.ax + j * cell.bx, i * cell.ay + j * cell.by];
      const p = phaseAt(Math.hypot(x0, y0) / 740);
      phase[at] = p;
      if (p < 1) {
        const [u, v] = [i & 1, j & 1];
        const e = 2 * TURNED * (1 - p);
        const s = mix(NET_STEP[0], NET_STEP[1], p);
        px[at] = AT.x + s * (i + e * (u === v ? 1 - 2 * u : 2 * u - 1));
        py[at] = AT.y + s * (j + e * (u ? 1 : -1));
      } else {
        cellAt(Math.min(6, p));
        px[at] = AT.x + i * cell.ax + j * cell.bx;
        py[at] = AT.y + i * cell.ay + j * cell.by;
      }
      shown[at] = opens || calm ? 1 : ease(clamp01((run * 1.5 - Math.hypot(px[at] - middle.x, py[at] - middle.y) / reach) / 0.42));
    }
  color(pipeline, gone ? LAST + 1 : along);
  pipeline.ground();
  const p0 = stage;
  if (p0 === 0) dimerNet();
  else if (p0 < 6) plain();
  else honeycombs(gone);
}

// Each of the nine has the colours of one of the first nine worlds, in their order, and the last one breaks in those of the tenth.
const TONES = Array.from({ length: 10 }, (_, k) => worldTones(k + 1).map((c) => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255]));
const NAMES = ['uA', 'uB', 'uLight'];
function color(pipeline: MotifPipeline, along: number) {
  const k = Math.min(LAST, Math.floor(along));
  const t = ease(clamp01((along - k - 0.1) / 0.5));
  for (let n = 0; n < 3; n++) {
    const [from, to, now] = [TONES[k][n], TONES[k + 1][n], pipeline.colors[NAMES[n]]];
    for (let c = 0; c < 3; c++) now[c] = mix(from[c], to[c], k === LAST && along < LAST + 1 ? 0 : t);
    pipeline.set3f(NAMES[n], now[0], now[1], now[2]);
  }
}

const seenAt = (at: number) => {
  veil.grow = shown[at];
  veil.seen = clamp01(3 * shown[at]);
  return veil.seen > 0 && inSight(px[at], py[at], 120);
};
const heatOf = (p: number) => {
  const f = p - Math.floor(p);
  return 0.8 * f * (1 - f) * 4 * 0.5;
};

function dimerNet() {
  for (let i = -R; i < R; i++)
    for (let j = -R; j < R; j++) {
      const [o, a, b, d] = [index(i, j), index(i + 1, j), index(i, j + 1), index(i + 1, j + 1)];
      if (!seenAt(o)) continue;
      const { seen } = veil;
      const p = phase[o];
      const first = (i & 1) === 1 && (j & 1) === 0;
      const second = (i & 1) === 0 && (j & 1) === 1;
      const [mx, my] = [(px[o] + px[a] + px[b] + px[d]) / 4, (py[o] + py[a] + py[b] + py[d]) / 4];
      const open = first || second ? 0 : 1 - p;
      const tone = first || second ? 0.55 : 0.1;
      tile(o, a, mx, my, mix(tone, toneOf(i, j), p), open, seen);
      tile(a, d, mx, my, mix(tone, toneOf(i, j), p), open, seen);
      tile(d, b, mx, my, mix(tone, toneOf(i, j), p), open, seen);
      tile(b, o, mx, my, mix(tone, toneOf(i, j), p), open, seen);
    }
  bonds(1, 0);
  bonds(0, 1);
  for (let i = -R; i < R; i++)
    for (let j = -R; j < R; j++) {
      const first = (i & 1) === 1 && (j & 1) === 0;
      const second = (i & 1) === 0 && (j & 1) === 1;
      if (first) bond(index(i, j), index(i + 1, j + 1), 1 - phase[index(i, j)]);
      if (second) bond(index(i, j + 1), index(i + 1, j), 1 - phase[index(i, j)]);
    }
  sites(1);
}
const toneOf = (i: number, j: number) => [0.05, 0.3, 0.72, 0.45][(((i + 2 * j) % 4) + 4) % 4];
function tile(o: number, a: number, mx: number, my: number, tone: number, open: number, seen: number) {
  const lean = leanOf(mx, my, (px[o] + px[a]) / 2, (py[o] + py[a]) / 2);
  facet(px[o], py[o], px[a], py[a], mx, my, tone, 0.5 + 0.42 * lean, open, seen);
}
function bond(o: number, a: number, much: number) {
  if (much <= 0 || (!inSight(px[o], py[o], 20) && !inSight(px[a], py[a], 20))) return;
  const g = Math.min(shown[o], shown[a]);
  if (g <= 0) return;
  const [mx, my] = [(px[o] + px[a]) / 2, (py[o] + py[a]) / 2];
  bar(mix(mx, px[o], g), mix(my, py[o], g), mix(mx, px[a], g), mix(my, py[a], g), BAR * Math.min(1, much * 1.4), 1, heatOf(phase[o]) + (g < 1 ? 0.7 * (1 - g) : 0), 1);
}
function bonds(di: number, dj: number) {
  for (let i = -R; i < R; i++) for (let j = -R; j < R; j++) bond(index(i, j), index(i + di, j + dj), 1);
}
function sites(size: number) {
  for (let i = -R; i < R; i++)
    for (let j = -R; j < R; j++) {
      const at = index(i, j);
      if (shown[at] > 0 && inSight(px[at], py[at], 20)) bead(px[at], py[at], SITE * size * shown[at], 1, heatOf(phase[at]), 1);
    }
}

// Lattices with one parallelogram, and what stands in it.
function plain() {
  for (let i = -R; i < R; i++)
    for (let j = -R; j < R; j++) {
      const [o, a, b, d] = [index(i, j), index(i + 1, j), index(i, j + 1), index(i + 1, j + 1)];
      const p = phase[o];
      const [mx, my] = [(px[a] + px[b]) / 2, (py[a] + py[b]) / 2];
      if (!inSight(mx, my, 120)) continue;
      // The Lieb lattice is open.
      const open = clamp01(1 - Math.abs(p - 3));
      const flat = clamp01(p - 5);
      const tone = toneOf(i, j);
      const low = mix(tone, 0.12, flat);
      const high = mix(tone, 0.62, flat);
      tile(o, a, mx, my, low, open, 1);
      tile(b, o, mx, my, low, open, 1);
      tile(a, d, mx, my, high, open, 1);
      tile(d, b, mx, my, high, open, 1);
    }
  bonds(1, 0);
  bonds(0, 1);
  for (let i = -R; i < R; i++)
    for (let j = -R; j < R; j++) {
      const [o, a, b, d] = [index(i, j), index(i + 1, j), index(i, j + 1), index(i + 1, j + 1)];
      const p = phase[o];
      const [mx, my] = [(px[a] + px[b]) / 2, (py[a] + py[b]) / 2];
      if (!inSight(mx, my, 80)) continue;
      // The site in the middle with its four bonds, those on the sides, and the short diagonal.
      const centre = clamp01(1 - Math.abs(p - 2));
      const side = clamp01(1 - Math.abs(p - 3));
      const across = clamp01(p - 5);
      if (centre > 0) {
        for (const c of [o, a, b, d]) bar(mx, my, mix(mx, px[c], centre), mix(my, py[c], centre), BAR * centre * 0.8, 1, heatOf(p), 1);
        bead(mx, my, SITE * 0.95 * centre, 1, heatOf(p), 1, true);
      }
      if (across > 0) bar(mx, my, mix(mx, px[a], across), mix(my, py[a], across), BAR * Math.min(1, 1.4 * across), 1, heatOf(p), 1);
      if (across > 0) bar(mx, my, mix(mx, px[b], across), mix(my, py[b], across), BAR * Math.min(1, 1.4 * across), 1, heatOf(p), 1);
      if (side > 0) {
        bead((px[o] + px[a]) / 2, (py[o] + py[a]) / 2, SITE * 0.95 * side, 1, heatOf(p), 1, true);
        bead((px[o] + px[b]) / 2, (py[o] + py[b]) / 2, SITE * 0.95 * side, 1, heatOf(p), 1, true);
      }
    }
  sites(1);
}

// The triangular lattice without one site in three, and with each of the others opened into a triangle.
const classOf = (i: number, j: number) => (((i - j) % 3) + 3) % 3;
const AROUND = [
  [1, 0],
  [-1, 1],
  [0, -1],
];
const ring = [
  [1, 0],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [0, -1],
  [1, -1],
];
// The way out of a piece: where it goes from its place, and how clear it still is.
const fling = { k: 1, x: 0, y: 0, turn: 0, seen: 1, heat: 0 };
function flung(x: number, y: number, gone: number, n: number) {
  const far = Math.hypot(x - AT.x, y - AT.y);
  const late = ((n * 7919) % 97) / 97;
  const go = clamp01((gone - 0.42 * Math.min(1, far / 740) - 0.06 * late) / 0.5);
  const out = go * go * (1.5 - 0.5 * go);
  fling.k = 700 / Math.max(150, 700 - 430 * out);
  fling.x = AT.x + (x - AT.x + ((x - AT.x) / (far + 1)) * 320 * out) * fling.k;
  fling.y = AT.y + (y - AT.y + ((y - AT.y) / (far + 1)) * 320 * out) * fling.k;
  fling.turn = (late - 0.5) * 5 * out;
  fling.seen = clamp01((1 - go) * 3);
  fling.heat = 0.9 * clamp01(1 - Math.abs(go - 0.08) / 0.1);
}
const corners = new Float32Array(6);
function honeycombs(gone: number) {
  // The openings, each around a site that was taken out.
  if (!gone)
    for (let i = -R + 1; i < R; i++)
      for (let j = -R + 1; j < R; j++) {
        const at = index(i, j);
        if (classOf(i, j) || !inSight(px[at], py[at], 110)) continue;
        const open = clamp01(phase[at] - 6);
        for (let k = 0; k < 6; k++) {
          const [a, b] = [ring[k], ring[(k + 1) % 6]];
          const [o, d] = [index(i + a[0], j + a[1]), index(i + b[0], j + b[1])];
          const lean = leanOf(px[at], py[at], (px[o] + px[d]) / 2, (py[o] + py[d]) / 2);
          facet(px[o], py[o], px[d], py[d], px[at], py[at], mix(k & 1 ? 0.12 : 0.62, 0.3, open), 0.5 + 0.42 * lean * open, open, 1);
        }
      }
  for (let i = -R + 1; i < R; i++)
    for (let j = -R + 1; j < R; j++) {
      const at = index(i, j);
      const c = classOf(i, j);
      const p = phase[at];
      if (!c) {
        // Taken out, with its six bonds.
        const left = 1 - clamp01(1.6 * (p - 6));
        if (left <= 0 || !inSight(px[at], py[at], 100)) continue;
        for (const [di, dj] of ring) {
          const a = index(i + di, j + dj);
          bar(px[a], py[a], mix(px[a], px[at], left), mix(py[a], py[at], left), BAR * left, 1, heatOf(p), 1);
        }
        bead(px[at], py[at], SITE * left, 1, 1 - left, 1);
        continue;
      }
      if (!inSight(px[at], py[at], 110)) continue;
      const s = c === 1 ? 1 : -1;
      const q = 0.5 * clamp01(p - 7);
      let [x, y, k, turn, seen, heat] = [px[at], py[at], 1, 0, 1, heatOf(p)];
      if (gone) {
        flung(x, y, gone, i * 31 + j);
        ({ x, y, k, turn, seen, heat } = fling);
        if (seen <= 0) continue;
      }
      const [cos, sin] = [Math.cos(turn) * k, Math.sin(turn) * k];
      for (let n = 0; n < 3; n++) {
        const a = index(i + s * AROUND[n][0], j + s * AROUND[n][1]);
        const [dx, dy] = [(px[a] - px[at]) * q, (py[a] - py[at]) * q];
        corners[2 * n] = x + dx * cos - dy * sin;
        corners[2 * n + 1] = y + dx * sin + dy * cos;
        // What is left of the bond to the neighbour, drawn from one of the two.
        if (c === 1 && q < 0.5) bar(px[at] + dx, py[at] + dy, px[a] - dx, py[a] - dy, BAR, 1, heat, 1);
      }
      if (q > 0)
        for (let n = 0; n < 3; n++) {
          const m = (n + 1) % 3;
          const [ax, ay, bx, by] = [corners[2 * n], corners[2 * n + 1], corners[2 * m], corners[2 * m + 1]];
          facet(ax, ay, bx, by, x, y, c === 1 ? 0.66 : 0.24, 0.5 + 0.42 * leanOf(x, y, (ax + bx) / 2, (ay + by) / 2), 0, seen);
        }
      if (q > 0)
        for (let n = 0; n < 3; n++) {
          const m = (n + 1) % 3;
          bar(corners[2 * n], corners[2 * n + 1], corners[2 * m], corners[2 * m + 1], BAR * k * Math.min(1, 5 * q), 1, heat, seen);
        }
    }
  for (let i = -R + 1; i < R; i++)
    for (let j = -R + 1; j < R; j++) {
      const at = index(i, j);
      const c = classOf(i, j);
      if (!c || !inSight(px[at], py[at], 60)) continue;
      const s = c === 1 ? 1 : -1;
      const q = 0.5 * clamp01(phase[at] - 7);
      if (!q) bead(px[at], py[at], SITE, 1, heatOf(phase[at]), 1);
      else if (!gone || c === 1)
        for (let n = 0; n < 3; n++) {
          const a = index(i + s * AROUND[n][0], j + s * AROUND[n][1]);
          let [x, y, k, seen, heat] = [px[at] + (px[a] - px[at]) * q, py[at] + (py[a] - py[at]) * q, 1, 1, heatOf(phase[at])];
          if (gone) {
            flung(x, y, gone, i * 17 + j * 3 + n);
            ({ x, y, k, seen, heat } = fling);
          }
          bead(x, y, SITE * k * (gone ? 1 : 1), 1, heat, seen);
        }
    }
}

const look = `${NET}
vec4 look(vec2 at) {
  if (outKind >= 0.0) return piece();
  // The dark behind them, which comes with the first lattice and goes after the last.
  float r = length(at - uFoeAt);
  float reach = length(max(uFoeAt, vec2(854.0, 480.0) - uFoeAt));
  float shut = 1.0 - smoothstep(0.0, 120.0, r - mix(-130.0, reach + 40.0, min(1.0, 1.35 * uRun)));
  float stays = smoothstep(0.0, 170.0, r - mix(-180.0, reach + 60.0, uRun * (1.35 - 0.35 * uRun)));
  float cover = mix(shut, stays, uOpen);
  float glow = exp(-r / mix(150.0, 260.0, uRun)) * uOpen * smoothstep(0.0, 0.12, uRun) * (1.0 - uRun);
  vec3 flame = uFoe * 0.6 + 0.4;
  return vec4(min(uA * 0.22 + flame * 0.8 * glow, 0.92) * cover + flame * 0.5 * glow * (1.0 - cover), max(cover, 0.5 * glow));
}`;

registerMotif('last', {
  waits: true,
  closeMs: 520,
  holdMs: 1900,
  openMs: 620,
  tones: worldTones,
  look,
  paint: noPicture,
  plates: (_, middle) => {
    const reach = farthest(middle);
    return (pipeline) => lay(pipeline, middle, reach);
  },
});
