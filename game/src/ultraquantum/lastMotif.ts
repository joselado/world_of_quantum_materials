import { seededRandom } from '../art/colors';
import { BOSS_OPPONENT_POS } from '../scenes/battle/hud';
import { registerMotif } from '../ui/motifs/motif';
import type { Motif, MotifPipeline, Point } from '../ui/motifs/motif';
import { NET, bar, bead, farthest, halo, inSight, noPicture, take } from '../ui/motifs/net';
import { graphOf } from '../ui/motifs/tiling';
import type { Graph, Lattice } from '../ui/motifs/tiling';

// The motif before the last fight of the edition: a lattice whose sites all shine, and it goes out site by site, those
// far from the Core first, until only the light of the Core is left.

const AT = BOSS_OPPONENT_POS;
const SIZE = 0.82;
const HALO = 46;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (v: number) => v * v * (3 - 2 * v);

// The lattice is worked out ahead of the fight, where another motif paints its picture.
let graph: Graph;
function* paint(lattice: Lattice) {
  graph = yield* graphOf(lattice, SIZE, (x, y) => inSight(x + AT.x, y + AT.y, 90), (x, y) => inSight(x + AT.x, y + AT.y, 320));
  return yield* noPicture();
}

function plates(_: Lattice, middle: Point) {
  const { sites, bonds } = graph;
  const random = seededRandom(29);
  const reach = farthest(AT);
  const from = farthest(middle);
  const n = sites.length;
  const [x, y, ends, comes, second] = [new Float32Array(n), new Float32Array(n), new Float32Array(n), new Float32Array(n), new Uint8Array(n)];
  sites.forEach((site, i) => {
    x[i] = site.x + AT.x;
    y[i] = site.y + AT.y;
    second[i] = site.kind;
    const far = Math.min(1, Math.hypot(site.x, site.y) / reach);
    // The time of its end, in shares of the whole, and that of its coming.
    ends[i] = 0.1 + 0.78 * (0.6 * (1 - far) ** 0.8 + 0.4 * random());
    comes[i] = Math.hypot(x[i] - middle.x, y[i] - middle.y) / from;
  });
  const joins = new Uint16Array(bonds.flat());
  const [light, heat, here] = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  return (pipeline: MotifPipeline) => {
    const { run, opens, hold, calm } = pipeline;
    take(pipeline);
    pipeline.ground();
    // What is out goes under in the dark.
    const fades = opens * clamp01(1.15 * hold);
    for (let i = 0; i < n; i++) {
      here[i] = opens || calm ? 1 : ease(clamp01((run * 1.5 - comes[i]) / 0.4));
      const past = opens ? (calm ? hold - 0.3 : hold - ends[i]) : -1;
      // It flares up once and is out.
      light[i] = past < 0 ? 1 : calm ? 1 - clamp01(past / 0.6) : clamp01(1 - past / 0.09);
      heat[i] = calm ? 0 : past < 0 ? 0.28 * clamp01(1 + past / 0.05) + 0.5 * (here[i] < 1 ? 1 - here[i] : 0) : 0.28 * light[i];
    }
    for (let i = 0; i < n; i++) if (light[i] > 0.02 && here[i] > 0) halo(x[i], y[i], HALO * here[i], 0.34 * light[i] * (1 + 1.5 * heat[i]));
    for (let k = 0; k < joins.length; k += 2) {
      const [a, b] = [joins[k], joins[k + 1]];
      const g = Math.min(here[a], here[b]);
      if (g <= 0) continue;
      const shine = Math.min(light[a], light[b]);
      const [mx, my] = [(x[a] + x[b]) / 2, (y[a] + y[b]) / 2];
      bar(mx + (x[a] - mx) * g, my + (y[a] - my) * g, mx + (x[b] - mx) * g, my + (y[b] - my) * g, 4.2, 0.12 + 0.7 * shine, 0.05 * shine, 1 - (1 - shine) * fades);
    }
    for (let i = 0; i < n; i++) if (here[i] > 0) bead(x[i], y[i], 9 * here[i], 0.12 + 0.88 * light[i], heat[i] + 0.12 * light[i], 1 - (1 - light[i]) * fades, second[i] > 0);
  };
}

// `aura` is the function of the program that gives the streams of an aura (motifs.ts).
const lookOf = (aura: string) => `${NET}${aura}
vec4 look(vec2 at) {
  if (outKind >= 0.0) return piece();
  vec2 p = at - uFoeAt;
  float r = length(p);
  float reach = length(max(uFoeAt, vec2(854.0, 480.0) - uFoeAt));
  float shut = 1.0 - smoothstep(0.0, 130.0, r - mix(-140.0, reach + 40.0, min(1.0, 1.35 * uRun)));
  float left = uOpen * uHold;
  // The dark under the lattice, and in it the light of the Core, which is all that is left.
  vec3 color = mix(uA * 0.42, vec3(0.016, 0.02, 0.06), left);
  // In the end it draws together around the Core.
  p *= 1.0 + 1.6 * uOpen * uRun;
  r *= 1.0 + 1.6 * uOpen * uRun;
  // With little motion it stands.
  float turn = mix(uRun + uOpen * (1.0 + 2.2 * uHold), 2.0, uCalm);
  float wide = 1.3 - 0.35 * max(left, uCalm);
  float burn = mix(0.55 * smoothstep(0.2, 0.9, uRun), mix(0.55, 1.0, left) * (1.0 - uRun), uOpen);
  vec2 a = burn * aura(p * wide, r * wide, 1.7 * turn);
  float core = burn * left * exp(-r / 52.0);
  color = mix(color, uFoe, a.x);
  color = mix(color, mix(uFoe, vec3(1.0), 0.6), min(0.9, a.y + 0.75 * core));
  float cover = mix(shut, 1.0 - uRun * uRun * (3.0 - 2.0 * uRun), uOpen);
  return vec4(min(color, 0.94) * cover, cover);
}`;

export const registerLastMotif = (motif: Pick<Motif, 'tones' | 'light'>, aura: string) => registerMotif('ultra-last', { ...motif, closeMs: 560, holdMs: 1900, openMs: 560, waits: true, look: lookOf(aura), paint, plates });
