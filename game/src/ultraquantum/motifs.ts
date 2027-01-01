import { blend } from '../art/colors';
import type { Steps } from '../art/steps';
import { BOSS_OPPONENT_POS, OPPONENT_POS, PLAYER_POS } from '../scenes/battle/hud';
import { registerMotif } from '../ui/motifs/motif';
import { cellsOf, spot, tilingOf } from '../ui/motifs/tiling';
import type { Lattice } from '../ui/motifs/tiling';
import { landRamp } from './look';
import { flameOf } from './whirl';
import { WORLD_COLOR } from './worldColor';

// The motif between the road and a fight in the Ultraworlds (ui/motifs/motif.ts): two sheets of one lattice,
// turned against each other, whose moiré pattern is nowhere painted and comes out of the two. One
// comes out of the aura of each fighter and goes back into it.

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
// The angle of the closed moment. The moiré has the period a / (2 sin(angle / 2)), nine and a half lattice
// constants.
const TWIST = 0.105;
// A cell of the lattice has about this many pixels a side. The cells of the nets differ by a factor of two, and those
// of the sheets by less, so that the moirés are about as large.
const CELL_PX = 34;
function sheetOf(lattice: Lattice) {
  const { a, b } = tilingOf(lattice);
  return tilingOf(lattice, CELL_PX / Math.sqrt(90 * Math.sqrt(Math.abs(a[0] * b[1] - a[1] * b[0]))));
}

// One cell of the lattice, with a margin of its own pixels around, so that it goes on without a seam where a
// point falls back into the cell. The red of a point is how near a bond is, the green how near a site, and the
// blue how near the corner of the cell.
const CELL = 72;
const MARGIN = 4;
const INNER = CELL - 2 * MARGIN;
function* paintCell(lattice: Lattice): Steps<HTMLCanvasElement> {
  const canvas = Object.assign(document.createElement('canvas'), { width: CELL, height: CELL });
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const image = ctx.createImageData(CELL, CELL);
  const here = spot();
  const { a, b, at } = sheetOf(lattice);
  const wide = 0.34 * Math.sqrt(Math.abs(a[0] * b[1] - a[1] * b[0]));
  const px = CELL_PX / 90;
  for (let j = 0, i = 0; j < CELL; j++) {
    for (let c = 0; c < CELL; c++, i += 4) {
      const [u, v] = [(c + 0.5 - MARGIN) / INNER, (j + 0.5 - MARGIN) / INNER];
      const [x, y] = [u * a[0] + v * b[0], u * a[1] + v * b[1]];
      at(x, y, here);
      let corner = Infinity;
      for (const n of [-1, 0, 1, 2]) for (const m of [-1, 0, 1, 2]) corner = Math.min(corner, Math.hypot(x - n * a[0] - m * b[0], y - n * a[1] - m * b[1]));
      // A bond is never wider than a small tile leaves room for.
      image.data[i] = 255 * clamp01(1 - Math.max(here.side / (24 * px), (1 - here.far) / 0.7));
      image.data[i + 1] = 255 * clamp01(1 - here.site / ((here.kind ? 18 : 24) * px));
      image.data[i + 2] = 255 * Math.exp(-((corner / wide) ** 2));
      image.data[i + 3] = 255;
    }
    if (j % 12 === 11) yield;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

// The world is in the sheets and the floor under them: its land in the night, and the colour that one
// knows the world by, on the lines. The last worlds are light, and there the floor is lighter too, but
// never so that the lines go under.
function sheetTones(world: number): [number, number, number] {
  const { ramp } = landRamp(world);
  const land = (t: number) => ramp[Math.round(255 * t)].reduce((all, c) => (all << 8) | c, 0);
  const own = WORLD_COLOR[world];
  return [deep(blend(land(0.35), own, 0.22), 74 + 2.4 * world), deep(blend(land(0.6), own, 0.7), 168), blend(own, 0xffffff, 0.35)];
}
// The same colour with its brightest part at `high`.
function deep(color: number, high: number): number {
  const parts = [(color >> 16) & 255, (color >> 8) & 255, color & 255];
  const k = high / Math.max(...parts);
  return parts.reduce((all, c) => (all << 8) | Math.round(c * k), 0);
}

const SHEETS = `
vec3 net(vec2 p) {
  vec2 f = (fract(vec2(dot(uNet.xy, p), dot(uNet.zw, p))) * ${INNER}.0 + ${MARGIN}.0) / ${CELL}.0;
  return picture(f.x, f.y);
}
vec2 turned(vec2 p, float by) { float c = cos(by); float s = sin(by); return vec2(c * p.x + s * p.y, c * p.y - s * p.x); }
// The streams of an aura around the origin (whirl.ts), three that run in while they turn: how
// much of its colour there is, and of the white in the middle of a stream.
vec2 aura(vec2 p, float r, float turn) {
  float arm = 0.5 + 0.5 * cos(3.0 * (atan(p.y, p.x) + turn) + 4.2 * log(r + 12.0));
  float far = exp(-r * r / 90000.0);
  float core = exp(-r / 34.0);
  arm *= arm;
  return vec2(0.88 * max(core, far * arm), 0.7 * far * (1.0 - core) * smoothstep(0.8, 1.0, arm));
}`;


const moireLook = `${SHEETS}
vec4 look(vec2 at) {
  vec2 p1 = at - vec2(${PLAYER_POS.x}.0, ${PLAYER_POS.y}.0);
  vec2 p2 = at - vec2(${OPPONENT_POS.x}.0, ${OPPONENT_POS.y}.0);
  float r1 = length(p1);
  float r2 = length(p2);
  // How much of its way from the aura to the edge of the frame each sheet has come.
  float out1 = mix(uRun, 1.0 - uRun, uOpen);
  float front = 860.0 * out1 * (0.45 + 0.55 * out1);
  // Where neither has come yet there is nothing to work out.
  if (min(r1, r2) > front + 140.0) return vec4(0.0);
  float t = mix(uRun, 1.0 + uRun, uOpen);
  float twist = ${TWIST} * (1.0 + 1.6 * (1.0 - min(t, 1.0)) * (1.0 - min(t, 1.0)) - 0.5 * max(t - 1.0, 0.0));
  float spin = -0.22 * t;
  vec2 q1 = turned(p2, spin + 0.5 * twist);
  vec2 q2 = turned(p2, spin - 0.5 * twist);
  vec3 one = net(q1);
  vec3 two = net(q2);
  // Each sheet ends at its front with its bonds first.
  float m1 = smoothstep(0.0, 60.0, front - r1 + 46.0 * one.r - 30.0);
  float m2 = smoothstep(0.0, 60.0, front - r2 + 46.0 * two.r - 30.0);
  float cover = max(smoothstep(0.0, 70.0, front - min(r1, r2) - 20.0), max(m1 * smoothstep(0.55, 0.75, one.r), m2 * smoothstep(0.55, 0.75, two.r)));
  // Where the cells of the two lie on each other, as far as both are there.
  vec2 apart = q1 - q2;
  float both = net(apart).b * m1 * m2;
  vec3 color = mix(uA * 0.9, uB * 0.6, 0.55 * both);
  float bond1 = m1 * smoothstep(0.58, 0.84, one.r);
  float bond2 = m2 * smoothstep(0.58, 0.84, two.r);
  float lit = 0.5 + 0.5 * both;
  color = mix(color, uB * 1.25, bond1 * lit);
  color = mix(color, mix(uB * 1.25, uLight, 0.3 + 0.5 * both), bond2 * lit * (1.0 - 0.5 * bond1));
  color = mix(color, uLight, both * max(m1 * smoothstep(0.55, 0.8, one.g), m2 * smoothstep(0.55, 0.8, two.g)));
  // The two auras, each in the light of its crystal. They are strongest at the two ends, when the sheets
  // leave them and when they come back.
  float burn = mix(1.0, 0.72, smoothstep(0.55, 1.0, out1));
  vec2 a1 = burn * aura(p1, r1, 1.9 * t);
  vec2 a2 = burn * aura(p2, r2, 1.9 * t + 1.0);
  color = mix(color, uOwn, a1.x);
  color = mix(color, uFoe, a2.x);
  color = mix(color, mix(r1 < r2 ? uOwn : uFoe, vec3(1.0), 0.72), max(a1.y, a2.y));
  float near = front - min(r1, r2);
  float rim = exp(-abs(near - 10.0) / 22.0) * smoothstep(0.0, 0.08, out1) * (1.0 - smoothstep(0.75, 0.95, out1));
  vec3 flame = r1 < r2 ? uOwn : uFoe;
  return vec4(min(color, 0.94) * cover + flame * rim * 0.55, max(cover, 0.45 * rim)) * smoothstep(0.0, 0.1, out1);
}`;

// For the golems of the Ultraworlds. Its aura leads both, and both are around its middle.
const GOLEM = `
const vec2 GOLEM = vec2(${BOSS_OPPONENT_POS.x}.0, ${BOSS_OPPONENT_POS.y}.0);
float ease(float x) { return x * x * (3.0 - 2.0 * x); }`;

// C1, a stack without end: each sheet is twice as wide as the one behind it and turned against it, and they
// come toward the eye out of the aura. While it builds up the twist goes to zero, and as twice a lattice
// lies on the same lattice, all sheets lie in each other around the golem. Then they go past the eye.
const stackLook = `${SHEETS}${GOLEM}
vec4 look(vec2 at) {
  vec2 p = at - GOLEM;
  float r = length(p);
  float calm = uOpen * ease(uHold);
  float travel = fract(uOpen > 0.5 ? 1.25 + 0.25 * uHold + 2.2 * uRun * uRun : 1.25 * uRun);
  float t = uRun + uOpen * (1.0 + 0.4 * uHold);
  float twist = ${(2.4 * TWIST).toFixed(3)} * (1.0 - calm);
  float build = mix(0.3 * uRun, 0.3 + 0.7 * uHold, uOpen);
  float light = build * exp(-r / (80.0 + 230.0 * build));
  vec3 color = mix(uA * 0.6, mix(uA, uFoe, 0.35), exp(-r / 240.0)) + 0.5 * light * uFoe;
  float solid = 0.0;
  // From the farthest to the nearest, and each lays its shadow on what is behind it.
  for (int i = 0; i < 4; i++) {
    float d = float(i) + travel;
    float clear = smoothstep(0.0, 0.9, d) * (1.0 - smoothstep(3.1, 4.0, d));
    vec3 s = net(turned(p, twist * (d - 2.0) - 0.3) * (1.9 * exp2(-d)));
    float near = 0.25 * d;
    float bar = clear * smoothstep(0.7, 0.76, s.r);
    float site = clear * smoothstep(0.58, 0.68, s.g);
    color *= 1.0 - 0.55 * clear * smoothstep(0.2, 0.7, s.r);
    vec3 tone = mix(uB * 0.3, uB * 1.25, near * near) + uFoe * light * 0.45;
    color = mix(color, tone * (0.5 + 2.2 * max(0.0, s.r - 0.7)), bar);
    color = mix(color, mix(uFoe, uLight, near), site * (0.25 + 0.65 * near));
    solid = max(solid, max(bar, site));
  }
  // The aura of the golem winds in over them and out of it comes the light between the sheets.
  vec2 a = aura(p, r, 2.6 * t) * mix(smoothstep(0.0, 0.5, uRun), 1.0 - uRun, uOpen);
  color = mix(color, uFoe, a.x * (0.75 + 0.25 * calm));
  color = mix(color, mix(uFoe, vec3(1.0), 0.72), a.y);
  // They close from the golem outward and open from it outward, the bars first and last.
  float front = mix(-120.0, 960.0, uRun * mix(0.55 + 0.45 * uRun, 1.5 - 0.5 * uRun, uOpen));
  float past = front - r + 90.0 * mix(solid, -solid, uOpen);
  float cover = mix(smoothstep(0.0, 70.0, past), 1.0 - smoothstep(0.0, 70.0, past), uOpen);
  float rim = exp(-abs(past - 20.0) / 30.0) * smoothstep(0.0, 0.1, uRun) * (1.0 - smoothstep(0.7, 0.95, uRun));
  return vec4(min(color, 0.94) * cover + uFoe * 0.6 * rim, max(cover, 0.5 * rim));
}`;

// C2, one moiré around the golem. One sheet comes out of each aura as in the usual motif. While it
// builds up the twist goes to zero, and as the period of a moiré goes as one over the angle, the cell around the
// golem grows over the whole frame. Then both sheets go back into the aura of the golem.
const meltLook = `${SHEETS}${GOLEM}
vec4 look(vec2 at) {
  vec2 p1 = at - vec2(${PLAYER_POS.x}.0, ${PLAYER_POS.y}.0);
  vec2 p2 = at - GOLEM;
  float r1 = length(p1);
  float r2 = length(p2);
  float calm = uOpen * ease(uHold);
  float t = uRun + uOpen * (1.0 + 0.5 * uHold);
  float out1 = mix(uRun, 1.0 - uRun, uOpen);
  float front = 900.0 * out1 * (0.45 + 0.55 * out1);
  if (mix(min(r1, r2), r2, uOpen) > front + 140.0) return vec4(0.0);
  float twist = ${TWIST} * mix(1.0 + 1.9 * (1.0 - uRun), 1.0, uOpen) * (1.0 - calm);
  float spin = -0.3 * t;
  vec2 q1 = turned(p2, spin + 0.5 * twist) * 0.8;
  vec2 q2 = turned(p2, spin - 0.5 * twist) * 0.8;
  vec3 one = net(q1);
  vec3 two = net(q2);
  float m1 = mix(smoothstep(0.0, 60.0, front - r1 + 46.0 * one.r - 30.0), smoothstep(0.0, 60.0, front - r2 + 46.0 * one.r - 30.0), uOpen);
  float m2 = smoothstep(0.0, 60.0, front - r2 + 46.0 * two.r - 30.0);
  float least = mix(min(r1, r2), r2, uOpen);
  float cover = max(smoothstep(0.0, 70.0, front - least - 20.0), max(m1 * smoothstep(0.55, 0.75, one.r), m2 * smoothstep(0.55, 0.75, two.r)));
  float both = net(q1 - q2).b * m1 * m2;
  // The cell around the golem is the one that grows, and it has the light of its aura.
  float cell = both * exp(-r2 / mix(160.0, 620.0, calm));
  vec3 color = mix(uA * 0.9, mix(uB, uFoe, 0.5) * 0.6, 0.35 * both + 0.5 * cell);
  float lit = 0.5 + 0.5 * both;
  float bond1 = m1 * smoothstep(0.58, 0.84, one.r);
  float bond2 = m2 * smoothstep(0.58, 0.84, two.r);
  color = mix(color, uB * 1.25, bond1 * lit);
  color = mix(color, mix(uB * 1.25, uLight, 0.3 + 0.5 * both), bond2 * lit * (1.0 - 0.5 * bond1));
  color = mix(color, uLight, (both * 0.8 + 0.2 * calm) * max(m1 * smoothstep(0.55, 0.8, one.g), m2 * smoothstep(0.55, 0.8, two.g)));
  float burn = mix(0.6 + 0.4 * (1.0 - uRun), 0.6 + 0.4 * calm, uOpen);
  vec2 a1 = burn * (1.0 - calm) * aura(p1, r1, 1.9 * t);
  // That of the golem reaches farther the more the cell grows.
  vec2 a2 = burn * aura(p2 / (1.0 + 0.55 * calm), r2 / (1.0 + 0.55 * calm), 2.6 * t + 1.0);
  color = mix(color, uOwn, a1.x);
  color = mix(color, uFoe, a2.x);
  color = mix(color, mix(r1 < r2 ? uOwn : uFoe, vec3(1.0), 0.72), max(a1.y, a2.y));
  float rim = exp(-abs(front - least - 10.0) / 24.0) * smoothstep(0.0, 0.08, out1) * (1.0 - smoothstep(0.75, 0.95, out1));
  vec3 flame = r1 < r2 && uOpen < 0.5 ? uOwn : uFoe;
  return vec4(min(color, 0.94) * cover + flame * rim * 0.65, max(cover, 0.5 * rim)) * smoothstep(0.0, 0.1, out1);
}`;

export function registerMotifs() {
  const sheets = { tones: sheetTones, light: flameOf, net: (lattice: Lattice) => cellsOf(sheetOf(lattice)), paint: paintCell };
  registerMotif('ultra-usual', { ...sheets, closeMs: 380, openMs: 480, look: moireLook });
  registerMotif('ultra-golem1', { ...sheets, wayMs: 760, closeMs: 660, holdMs: 420, openMs: 680, look: stackLook });
  registerMotif('ultra-golem2', { ...sheets, wayMs: 760, closeMs: 660, holdMs: 420, openMs: 680, look: meltLook });
}
