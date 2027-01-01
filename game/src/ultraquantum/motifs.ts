import { CANVAS_H, CANVAS_W } from '../config/screen';
import type { Steps } from '../art/steps';
import { OPPONENT_POS, PLAYER_POS } from '../scenes/battle/hud';
import { paintPoints, paintedLook, registerMotif } from '../ui/motifs/motif';

// The candidates of the Ultraworlds (ui/motifs/motif.ts). Each is light in blue, violet and rose.

// U1, two sheets of graphene that turn against each other. In each the atoms come first, then the
// bonds between them, and then the hexagons close, last where the two lie on each other, which
// draws the cells of the moiré. As it opens they turn back until they are one.
const LATTICE = 54;
const MIDDLE = { x: CANVAS_W / 2, y: 236 };
const moireLook = `
const float K = ${((4 * Math.PI) / Math.sqrt(3) / LATTICE).toFixed(6)};
vec3 waves(vec2 p, float turn) {
  float c = cos(turn) * K;
  float s = sin(turn) * K;
  vec2 q = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  return vec3(q.x, -0.5 * q.x + 0.8660254 * q.y, -0.5 * q.x - 0.8660254 * q.y);
}
// 1 in the middle of a hexagon, 0.11 on a bond and 0 on an atom.
float sheet(vec3 phase) { return (1.5 + dot(cos(phase), vec3(1.0))) / 4.5; }
vec4 look(vec2 at) {
  vec2 p = at - vec2(${MIDDLE.x.toFixed(1)}, ${MIDDLE.y.toFixed(1)});
  float turn = mix(mix(0.4, 0.2, uRun), mix(0.2, 0.03, uRun), uOpen);
  vec3 a = waves(p, 0.16 + 0.5 * turn);
  vec3 b = waves(p, 0.16 - 0.5 * turn);
  float one = sheet(a);
  float two = sheet(b);
  // From the middle of the frame to its corners.
  float run = clamp(1.45 * uRun - 0.45 * length(p) / 490.0, 0.0, 1.0);
  float gone = mix(1.0 - run, run * (1.6 - 0.6 * run), uOpen);
  float shut = 1.05 - 1.1 * gone;
  float least = min(one, two);
  float cover = smoothstep(-0.02, 0.02, shut - least);
  float rim = (1.0 - smoothstep(0.0, 0.16, abs(shut - least))) * smoothstep(0.0, 0.1, gone);
  float bond1 = 1.0 - smoothstep(0.1, 0.17, one);
  float bond2 = 1.0 - smoothstep(0.1, 0.17, two);
  // The moiré: 1 where the hexagons of the two lie on each other.
  float both = sheet(a - b);
  vec3 color = mix(vec3(0.1, 0.09, 0.36), vec3(0.34, 0.27, 0.84), both);
  color = mix(color, mix(vec3(0.17, 0.3, 0.8), vec3(0.42, 0.68, 1.0), both), 0.9 * bond1);
  color = mix(color, mix(vec3(0.44, 0.2, 0.7), vec3(0.84, 0.6, 1.0), both), 0.9 * bond2 * (1.0 - 0.5 * bond1));
  return vec4(mix(color, vec3(0.66, 0.64, 1.0), 0.5 * rim * rim), 1.0) * cover * smoothstep(0.0, 0.16, 1.0 - gone);
}`;

// U2, two waves that go out from where the two crystals of the fight are, and interfere. Where
// they cancel there is nothing, and there the fight is seen first.
// Their distance is six and a half wavelengths, so they also cancel behind each of the two.
const WAVELENGTH = Math.hypot(OPPONENT_POS.x - PLAYER_POS.x, OPPONENT_POS.y - PLAYER_POS.y) / 6.5;
const FAR = 560;
const wavesLook = `
const float K = ${((2 * Math.PI) / WAVELENGTH).toFixed(6)};
vec4 look(vec2 at) {
  float r1 = length(at - vec2(${PLAYER_POS.x}.0, ${PLAYER_POS.y}.0));
  float r2 = length(at - vec2(${OPPONENT_POS.x}.0, ${OPPONENT_POS.y}.0));
  float front = mix(${FAR}.0 * uRun, ${FAR}.0 + 420.0 * uRun, uOpen);
  float a1 = smoothstep(0.0, 70.0, front - r1);
  float a2 = smoothstep(0.0, 70.0, front - r2);
  float beat = 6.2831853 * mix(0.8 * uRun, 0.8 + 1.0 * uRun, uOpen);
  vec2 w1 = a1 * vec2(cos(K * r1 - beat), sin(K * r1 - beat));
  vec2 w2 = a2 * vec2(cos(K * r2 - beat), sin(K * r2 - beat));
  vec2 sum = w1 + w2;
  float strong = 0.25 * dot(sum, sum);
  float crest = 0.25 * sum.x + 0.5;
  float ahead = front - min(r1, r2);
  float cover = smoothstep(0.0, 14.0, ahead);
  float ring = smoothstep(-26.0, 0.0, ahead) * (1.0 - smoothstep(0.0, 60.0, ahead));
  // What the two make together, also where the second has not come yet.
  float size = abs(2.0 * fract(${(1 / WAVELENGTH).toFixed(6)} * (r1 - r2)) - 1.0);
  float past = size + 0.05 - 1.1 * uRun;
  float stays = smoothstep(-0.03, 0.03, past);
  float rim = (1.0 - smoothstep(0.0, 0.16, abs(past))) * smoothstep(0.0, 0.1, uRun) * (1.0 - smoothstep(0.88, 1.0, uRun)) * uOpen;
  cover *= mix(1.0, stays, uOpen);
  ring *= smoothstep(0.0, 0.08, uRun) * (1.0 - uOpen);
  vec3 color = mix(vec3(0.1, 0.09, 0.34), vec3(0.28, 0.25, 0.78), strong);
  color += crest * crest * mix(vec3(0.2, 0.46, 0.9), vec3(0.72, 0.42, 0.8), a1 * a2 * strong) * (0.5 + 0.5 * strong);
  return vec4(color * cover + vec3(0.7, 0.7, 1.0) * (0.6 * ring + 0.5 * rim), max(cover, 0.5 * max(ring, rim)));
}`;

// U3, a braid. Every strand passes its neighbours one after the other, over one and under the next,
// and the order of these passings is all that counts.
const BRAID = { apart: 58, pass: 138, spread: 0.55, lean: -0.3 };
// Half the width of a strand, in lanes.
const TUBE = 0.4;
const DEEP = [0.13, 0.11, 0.38];
const RIGHT = [
  [0.22, 0.44, 0.95],
  [0.36, 0.36, 0.98],
  [0.2, 0.6, 0.94],
];
const LEFT = [
  [0.72, 0.38, 0.86],
  [0.56, 0.32, 0.95],
  [0.88, 0.46, 0.74],
];
function braid(): Steps<HTMLCanvasElement> {
  const { apart, pass, spread, lean } = BRAID;
  const [cos, sin] = [Math.cos(lean), Math.sin(lean)];
  const mod = (n: number, m: number) => ((n % m) + m) % m;
  const corners = [0, CANVAS_W].flatMap((x) => [0, CANVAS_H].map((y) => x * cos + y * sin));
  const [least, most] = [Math.min(...corners), Math.max(...corners)];
  return paintPoints((x, y, out) => {
    const s = x * cos + y * sin;
    const n = (-x * sin + y * cos) / apart;
    const column = Math.floor(s / pass);
    const shift = mod(column, 2);
    const mid = 2 * Math.floor((n - shift) / 2) + 1 + shift;
    const angle = Math.PI * (s / pass - column);
    const off = 0.5 * Math.cos(angle);
    // How steep the two run there.
    const steep = Math.hypot(1, (0.5 * Math.PI * Math.sin(angle) * apart) / pass);
    const down = Math.abs(n - mid + off) / steep;
    const up = Math.abs(n - mid - off) / steep;
    const downOver = shift === 0;
    const [over, under] = downOver ? [down, up] : [up, down];
    // How much of a pixel lies on a tube.
    const on = (d: number) => Math.min(1, Math.max(0, (TUBE - d) * apart + 0.5));
    const veil = Math.max(0, 1 - (Math.min(over, under) - TUBE) / 0.4);
    for (let k = 0; k < 3; k++) out[k] = DEEP[k] * (0.6 + 0.9 * Math.min(1, veil));
    // First the lower one, in the shade of the upper one where they cross, and then the upper one.
    for (const upper of [false, true]) {
      const d = upper ? over : under;
      const share = on(d);
      if (!share) continue;
      const isDown = upper === downOver;
      // A strand that runs down is one lane farther after each column.
      const lane = isDown ? Math.round(mid - 1.5) - column : Math.round(mid - 0.5) + column;
      const tone = (isDown ? RIGHT : LEFT)[mod(lane, 3)];
      const round = Math.sqrt(Math.max(0, 1 - (d / TUBE) ** 2));
      const shade = upper ? 1 : 0.55 + 0.45 * Math.min(1, Math.max(0, (over - TUBE) / 0.22));
      const core = Math.max(0, 1 - d / 0.13) ** 2;
      for (let k = 0; k < 3; k++) out[k] += share * (Math.min(1, shade * (tone[k] * (0.2 + 0.72 * round) + 0.42 * core)) - out[k]);
    }
    const along = (s - least) / (most - least);
    const far = Math.min(1, Math.min(over, under));
    out[3] = along * spread + (1 - spread) * far;
    out[4] = along * spread + (1 - spread) * (1 - far);
  });
}

export function registerMotifs() {
  registerMotif('u1', { closeMs: 360, openMs: 480, look: moireLook });
  registerMotif('u2', { closeMs: 380, openMs: 460, look: wavesLook });
  registerMotif('u3', { closeMs: 360, openMs: 440, look: paintedLook([0.78, 0.74, 1], 0.08, 0.012), paint: braid });
}
