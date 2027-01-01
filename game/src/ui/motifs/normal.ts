import { CANVAS_H, CANVAS_W } from '../../config/screen';
import { seededRandom } from '../../art/colors';
import { OPPONENT_POS, PLAYER_POS } from '../../scenes/battle/hud';
import { paintPoints, paintedLook, registerMotif } from './motif';
import type { Steps } from '../../art/steps';

// The candidates of the normal worlds.

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
// From the lower left to the upper right of the frame.
const alongOf = (x: number, y: number) => clamp01((x / CANVAS_W + 1 - y / CANVAS_H) / 2);

// N1, the tiling of a crystal plane: rhombic facets, each cut like a stone.
const TABLE = 0.56;
const FACET = { w: 122, h: 96, spread: 0.62 };
// Night blue, the blue of the plates, and teal.
const FACET_TONES = [
  [0.1, 0.14, 0.36],
  [0.13, 0.2, 0.46],
  [0.08, 0.2, 0.4],
  [0.17, 0.16, 0.42],
];
function facets(): Steps<HTMLCanvasElement> {
  const { w, h, spread } = FACET;
  return paintPoints((x, y, out) => {
    // The two halves of the centred lattice, and the nearer centre.
    const [i, j] = [Math.round(x / w), Math.round(y / h)];
    const [i2, j2] = [Math.floor(x / w), Math.floor(y / h)];
    let [dx, dy] = [(2 * (x - i * w)) / w, (2 * (y - j * h)) / h];
    let half = 0;
    if (Math.abs(dx) + Math.abs(dy) > 1) {
      half = 1;
      dx = (2 * (x - (i2 + 0.5) * w)) / w;
      dy = (2 * (y - (j2 + 0.5) * h)) / h;
    }
    const [a, b] = half ? [i2, j2] : [i, j];
    const far = Math.abs(dx) + Math.abs(dy);
    const along = alongOf((a + half / 2) * w, (b + half / 2) * h);
    const tone = FACET_TONES[(((a * 7 + b * 5 + half * 4 + a * b) % 4) + 4) % 4];
    // The light comes from the upper left. The table of the stone lies flat in its middle.
    const table = far < TABLE;
    const side = table ? 1.5 : dx < 0 ? (dy < 0 ? 1.55 : 1.05) : dy < 0 ? 1.2 : 0.8;
    const sheen = table ? 0.9 * clamp01(0.45 - 1.3 * (dx + dy)) ** 2 : 0.5 * (1 - far);
    const seam = Math.max(clamp01(1 - Math.abs(far - TABLE) * 22) * 0.5, clamp01(1 - (1 - far) * 24) * 0.55, table ? 0 : clamp01(1 - Math.min(Math.abs(dx) * w, Math.abs(dy) * h) / 2.6) * 0.2);
    const lift = 0.8 + 0.5 * along;
    out[0] = clamp01(tone[0] * (side + sheen) * lift + 0.4 * seam);
    out[1] = clamp01(tone[1] * (side + sheen) * lift + 0.72 * seam);
    out[2] = clamp01(tone[2] * (side + sheen) * lift + 0.85 * seam);
    out[3] = along * spread + (1 - spread) * far;
    out[4] = along * spread + (1 - spread) * (1 - far);
  });
}

// N2, grains that grow from seeds until they meet, and melt from the boundaries between them. Each
// has the lattice turned another way, so each has other faces and shines differently.
function* grains(): Steps<HTMLCanvasElement> {
  const random = seededRandom(41);
  // The first two stand where the two crystals of the fight do.
  const seeds = [{ ...PLAYER_POS, from: 0 }, { ...OPPONENT_POS, from: 0.04 }];
  for (let tries = 0; seeds.length < 19 && tries < 4000; tries++) {
    const s = { x: random() * (CANVAS_W + 60) - 30, y: random() * (CANVAS_H + 60) - 30, from: 0 };
    const near = Math.min(...seeds.map((o) => Math.hypot(o.x - s.x, o.y - s.y)));
    if (near < 118) continue;
    s.from = 0.12 + 0.3 * random();
    seeds.push(s);
  }
  const SPEED = 1 / 215;
  const all = seeds.map(({ x, y, from }, i) => {
    const turn = i * 0.618 * (Math.PI / 3);
    return { x, y, from, tone: (i * 0.618) % 1, faces: [0, 1, 2].map((k) => ({ x: Math.cos(turn + (k * Math.PI) / 3), y: Math.sin(turn + (k * Math.PI) / 3) })) };
  });
  let latest = 0;
  const reach = (x: number, y: number, out: { mine: number; first: number; second: number; face: number }) => {
    out.first = out.second = 9;
    for (let i = 0; i < all.length; i++) {
      const g = all[i];
      const [dx, dy] = [x - g.x, y - g.y];
      // A hexagon with its faces at right angles to these three.
      let far = 0;
      let face = 0;
      for (let k = 0; k < 3; k++) {
        const d = dx * g.faces[k].x + dy * g.faces[k].y;
        if (Math.abs(d) > far) [far, face] = [Math.abs(d), k + (d > 0 ? 0 : 3)];
      }
      const t = g.from + far * SPEED;
      if (t < out.first) [out.second, out.first, out.mine, out.face] = [out.first, t, i, face];
      else if (t < out.second) out.second = t;
    }
  };
  const r = { mine: 0, first: 0, second: 0, face: 0 };
  for (let y = 0; y <= CANVAS_H; y += 16) for (let x = 0; x <= CANVAS_W; x += 14) (reach(x, y, r), (latest = Math.max(latest, r.first)));
  const LIGHT = [0.5, 0.86, 1];
  return yield* paintPoints((x, y, out) => {
    reach(x, y, r);
    const g = all[r.mine];
    const between = r.second - r.first;
    const own = r.first - g.from;
    const [dx, dy] = [x - g.x, y - g.y];
    // Its atoms, a triangular lattice along its own axes.
    const u = (dx * g.faces[0].x + dy * g.faces[0].y) / 15;
    const v = (dx * g.faces[1].x + dy * g.faces[1].y) / 15;
    const w = u - v;
    const atoms = (1.5 + Math.cos(2 * Math.PI * u) + Math.cos(2 * Math.PI * v) + Math.cos(2 * Math.PI * w)) / 4.5;
    const dot = clamp01(3.2 * atoms - 1.9);
    // Each of its six sides leans another way.
    const f = g.faces[r.face % 3];
    const lean = (r.face < 3 ? 1 : -1) * -(0.6 * f.x + 0.8 * f.y);
    const bright = (0.72 + 0.62 * g.tone) * (1 + 0.24 * lean);
    const seam = clamp01(1 - between / 0.022);
    const low = [0.09 + 0.12 * g.tone, 0.17 + 0.1 * (1 - g.tone), 0.42];
    for (let k = 0; k < 3; k++) out[k] = clamp01(low[k] * bright * (1 + 0.5 * dot) + LIGHT[k] * (0.07 * dot + 0.75 * seam * seam));
    out[3] = clamp01(r.first / latest);
    // The smaller it is, the faster it goes.
    out[4] = 1 - clamp01((1.5 * own) / (between + 1.5 * own + 0.0001)) ** 1.5;
  });
}

// N3, a magnet that turns over. Each site of the lattice carries a spin, and where the wall passes,
// one after the other turns over, from up to down, and up again as it opens.
const SITE = { px: 78, spread: 0.6 };
function* plates(): Steps<HTMLCanvasElement> {
  const S = 256;
  const canvas = Object.assign(document.createElement('canvas'), { width: 2 * S, height: S });
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 2 * S, S);
  const hexagon = (r: number) => {
    ctx.beginPath();
    for (let k = 0; k < 6; k++) ctx.lineTo(r * Math.sin((k * Math.PI) / 3), r * Math.cos((k * Math.PI) / 3));
    ctx.closePath();
  };
  // `R` is from its middle to a corner. The picture is a
  // little larger than the site.
  const R = S / 2 / 1.06;
  const arrow = (up: number) => {
    ctx.beginPath();
    ctx.moveTo(0, -up * 74);
    ctx.lineTo(25, -up * 20);
    ctx.lineTo(8.5, -up * 26);
    ctx.lineTo(8.5, up * 66);
    ctx.lineTo(-8.5, up * 66);
    ctx.lineTo(-8.5, -up * 26);
    ctx.lineTo(-25, -up * 20);
    ctx.closePath();
  };
  // The dark side, down.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, S, S);
  ctx.clip();
  ctx.translate(S / 2, S / 2);
  ctx.fillStyle = '#16225a';
  ctx.fillRect(-S / 2, -S / 2, S, S);
  const fill = ctx.createLinearGradient(-90, -110, 90, 110);
  fill.addColorStop(0, '#3d5aa8');
  fill.addColorStop(0.5, '#22357c');
  fill.addColorStop(1, '#131d50');
  hexagon(R * 0.97);
  ctx.fillStyle = fill;
  ctx.fill();
  const inner = ctx.createLinearGradient(-70, -90, 70, 90);
  inner.addColorStop(0, '#1a2a68');
  inner.addColorStop(1, '#2c4590');
  hexagon(R * 0.82);
  ctx.fillStyle = inner;
  ctx.fill();
  hexagon(R * 0.97);
  ctx.strokeStyle = 'rgba(143,230,255,0.55)';
  ctx.lineWidth = 3;
  ctx.stroke();
  arrow(-1);
  ctx.shadowColor = '#6fd6ff';
  ctx.shadowBlur = 26;
  ctx.fillStyle = '#a9ecff';
  ctx.fill();
  ctx.restore();
  yield;
  // The light side, up: only its rim and its spin, over the world.
  ctx.save();
  ctx.beginPath();
  ctx.rect(S, 0, S, S);
  ctx.clip();
  ctx.translate(1.5 * S, S / 2);
  ctx.shadowColor = '#6fd6ff';
  ctx.shadowBlur = 18;
  hexagon(R * 0.93);
  ctx.strokeStyle = '#bff3ff';
  ctx.lineWidth = 8;
  ctx.stroke();
  arrow(1);
  ctx.fillStyle = '#d8f7ff';
  ctx.fill();
  ctx.restore();
  yield;
  return canvas;
}
const platesLook = `
const vec2 ROW = vec2(1.0, 1.7320508);
vec4 look(vec2 at) {
  vec2 p = at / ${SITE.px}.0 + vec2(0.13, 0.31);
  vec4 cell = floor(vec4(p, p - vec2(0.5, 0.8660254)) / ROW.xyxy) + 0.5;
  vec2 a = p - cell.xy * ROW;
  vec2 b = p - (cell.zw * ROW + vec2(0.5, 0.8660254));
  bool one = dot(a, a) < dot(b, b);
  vec2 q = one ? a : b;
  vec2 c = (p - q) * ${SITE.px}.0;
  float along = clamp((c.x / ${CANVAS_W}.0 + 0.35 * (1.0 - c.y / ${CANVAS_H}.0)) / 1.35, 0.0, 1.0);
  float own = fract(sin(dot(floor(c * 0.1), vec2(12.9898, 4.1414))) * 437.5453);
  float turn = clamp((uRun - (along * 0.92 + 0.08 * own) * ${SITE.spread}) / ${(1 - SITE.spread).toFixed(2)}, 0.0, 1.0);
  turn = turn * turn * (3.0 - 2.0 * turn);
  if (uOpen > 0.5) turn = 1.0 - turn;
  float c2 = cos(3.14159265 * turn);
  float wide = max(abs(c2), 0.001);
  vec2 f = vec2(q.x, q.y / wide);
  // The edge of the site, a shade past it where it is closed.
  float off = max(abs(f.x), dot(abs(f), vec2(0.5, 0.8660254)));
  float inside = 1.0 - smoothstep(0.0, 0.016, off - 0.5 - 0.02 * smoothstep(0.9, 1.0, wide) * step(c2, 0.0));
  vec2 uv = clamp(f * 0.81698 + 0.5, 0.004, 0.996);
  if (c2 > 0.0) {
    float light = picture(0.5 + 0.5 * uv.x, uv.y).g * inside * smoothstep(0.0, 0.16, turn);
    return vec4(vec3(0.45, 0.82, 1.0) * light, 0.55 * light);
  }
  vec3 face = picture(0.5 * uv.x, uv.y) * (1.0 + 1.1 * (1.0 - wide) * (1.0 - wide)) * (1.25 - 0.6 * length(c / vec2(${CANVAS_W}.0, ${CANVAS_H}.0) - vec2(0.42, 0.4)));
  return vec4(face, 1.0) * inside;
}`;

registerMotif('n1', { closeMs: 340, openMs: 440, look: paintedLook([0.56, 0.9, 1], 0.07, 0.016), paint: facets });
registerMotif('n2', { closeMs: 360, openMs: 440, look: paintedLook([0.56, 0.9, 1], 0.06, 0.014), paint: grains });
registerMotif('n3', { closeMs: 380, openMs: 460, look: platesLook, paint: plates });
