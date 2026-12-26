import type Phaser from 'phaser';
import { bloom, css, glowLine, orb, ring, segment, type Ctx, type Pt } from './guardians/light';
import { breathe, carry, floating, paintedLayer } from './guardians/figure';
import { seededRandom } from './colors';

// Franklin's avatar -- world 9's guardian (X-ray diffraction from disordered
// and porous carbon, excitations and defects). She is an experiment. A thin
// beam comes up from below into the sample at the heart, a grain of carbon
// full of pores, and leaves it as cones, one inside the other; where a cone
// meets the film it leaves a ring. The rings are soft, where a perfect crystal
// would leave sharp spots, and that softness is what tells of the disorder.
// The film is square, the only straight-edged halo in the roster, and in the
// middle of the rings the beam itself arrives, which is her head.
const VIOLET = 0xb98bff;
const PALE = 0xf5ebff;
const DEEP = 0x150a28;
const FILM = { x: 0, y: -22, half: 21 };
const SAMPLE: Pt = { x: 0, y: 13 };
const RINGS = [8.4, 13, 18];
const SOURCE = 31.5;

function paintFilm(ctx: Ctx) {
  const { x, y, half } = FILM;
  const g = ctx.createLinearGradient(x - half, y - half, x + half, y + half);
  g.addColorStop(0, css(0x37245c, 0.92));
  g.addColorStop(1, css(0x140a26, 0.92));
  ctx.fillStyle = g;
  ctx.fillRect(x - half, y - half, 2 * half, 2 * half);
  bloom(ctx, x, y, 15, VIOLET, 0.6);
  RINGS.forEach((r, i) => {
    for (const [w, a] of [[4.2, 0.15], [2.5, 0.26], [1, 0.5]]) {
      ctx.strokeStyle = css(i ? VIOLET : PALE, a * (1 - 0.16 * i));
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 2 * Math.PI);
      ctx.stroke();
    }
  });
  // The grain of the film.
  const random = seededRandom(51);
  for (let i = 0; i < 420; i++) {
    const r = RINGS[i % 3] + (random() + random() - 1) * 3;
    const a = random() * 2 * Math.PI;
    ctx.fillStyle = css(PALE, 0.2 + 0.4 * random());
    ctx.fillRect(x + r * Math.cos(a), y + r * Math.sin(a), 0.4, 0.4);
  }
  glowLine(ctx, () => ctx.rect(x - half, y - half, 2 * half, 2 * half), 0.8, VIOLET, PALE);
  // Its corners, by which it is held.
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) glowLine(ctx, () => {
    ctx.moveTo(x + sx * (half - 4.4), y + sy * (half - 1.8));
    ctx.lineTo(x + sx * (half - 1.8), y + sy * (half - 1.8));
    ctx.lineTo(x + sx * (half - 1.8), y + sy * (half - 4.4));
  }, 0.4, VIOLET, PALE);
}

// The cones: straight lines from the sample to their ring on the film.
function paintCones(ctx: Ctx) {
  RINGS.forEach((r, i) => {
    const rays = 9;
    for (let k = 0; k <= rays; k++) {
      // The near half of the ring.
      const a = (Math.PI * k) / rays;
      const edge = k === 0 || k === rays;
      glowLine(ctx, segment(ctx, SAMPLE, { x: FILM.x + r * Math.cos(a), y: FILM.y + r * Math.sin(a) }), edge ? 0.6 : 0.24, VIOLET, edge ? PALE : VIOLET, (edge ? 0.95 : 0.5) * (1 - 0.17 * i));
    }
  });
}

function paintSample(ctx: Ctx) {
  bloom(ctx, SAMPLE.x, SAMPLE.y, 13, VIOLET, 0.8);
  const corners = [[-6.4, -0.6], [-3, -5.6], [3.2, -5.2], [6.6, 0.4], [3.4, 5.4], [-3.4, 5]];
  const g = ctx.createLinearGradient(SAMPLE.x - 5, SAMPLE.y - 5, SAMPLE.x + 5, SAMPLE.y + 5);
  g.addColorStop(0, '#6b4b9e');
  g.addColorStop(1, '#22123c');
  const outline = () => { for (const [dx, dy] of corners) ctx.lineTo(SAMPLE.x + dx, SAMPLE.y + dy); ctx.closePath(); };
  ctx.fillStyle = g;
  ctx.beginPath();
  outline();
  ctx.fill();
  for (const [dx, dy, r] of [[-2.6, -1.6, 1.35], [1.3, -2.8, 0.95], [0.6, 1.2, 1.6], [3.8, 0.4, 0.9], [-2.5, 2.4, 0.95], [-0.5, -0.9, 0.5], [2.6, 3.3, 0.6]]) {
    ctx.fillStyle = css(PALE);
    ctx.beginPath();
    ctx.arc(SAMPLE.x + dx, SAMPLE.y + dy, r, 0, 2 * Math.PI);
    ctx.fill();
    ctx.fillStyle = css(VIOLET);
    ctx.beginPath();
    ctx.arc(SAMPLE.x + dx + 0.15 * r, SAMPLE.y + dy + 0.15 * r, r * 0.72, 0, 2 * Math.PI);
    ctx.fill();
  }
  glowLine(ctx, outline, 0.65, VIOLET, 0xffffff);
}

export function makeFranklinAvatar(scene: Phaser.Scene, scale = 1): Phaser.GameObjects.Container {
  const { outer, inner } = floating(scene, 1, 3000);
  inner.add(paintedLayer(scene, 'franklin-glow', scale, (ctx) => bloom(ctx, 0, -6, 36, VIOLET, 0.28)));
  inner.add(paintedLayer(scene, 'franklin-film', scale, paintFilm, { body: { edge: DEEP } }));
  // Each ring forms on its own time.
  RINGS.forEach((r, i) => {
    const line = paintedLayer(scene, `franklin-ring${i}`, scale, (ctx) => glowLine(ctx, ring(ctx, FILM.x, FILM.y, r), 0.7, VIOLET, PALE, 0.9));
    inner.add(line);
    breathe(scene, line, { alpha: { from: 0.08, to: 0.95 } }, 1200 + 260 * i, 180 * i);
  });
  const cones = paintedLayer(scene, 'franklin-cones', scale, paintCones, { body: { edge: DEEP } });
  inner.add(cones);
  breathe(scene, cones, { alpha: { from: 0.72, to: 1 } }, 1500);
  inner.add(paintedLayer(scene, 'franklin-beam', scale, (ctx) => {
    glowLine(ctx, segment(ctx, { x: 0, y: SOURCE }, SAMPLE), 1.2, VIOLET, 0xffffff);
    glowLine(ctx, segment(ctx, SAMPLE, FILM), 0.7, VIOLET, 0xffffff, 0.9);
    ctx.save();
    ctx.translate(FILM.x, FILM.y);
    ctx.scale(1, 1.36);
    orb(ctx, 0, 0, 4.6, VIOLET);
    ctx.restore();
    paintSample(ctx);
  }, { body: { edge: DEEP } }));
  const photons = [0, 1, 2].map(() => paintedLayer(scene, 'franklin-photon', scale, (ctx) => orb(ctx, 0, 0, 1.6, VIOLET), { spot: { x: 0, y: 0 } }));
  inner.add(photons);
  // Up the beam, and from the sample out along one of the cones.
  carry(scene, photons, scale, 3000, (u) => {
    const lane = [-1, 0.55, 1][Math.floor(u * 3) % 3];
    const v = (u * 3) % 1;
    const alpha = Math.min(1, 7 * Math.min(v, 1 - v));
    if (v < 0.35) return { x: 0, y: SOURCE + (SAMPLE.y - SOURCE) * (v / 0.35), alpha };
    const w = (v - 0.35) / 0.65;
    return { x: SAMPLE.x + (FILM.x + lane * RINGS[2] - SAMPLE.x) * w, y: SAMPLE.y + (FILM.y - SAMPLE.y) * w, alpha };
  });
  return outer;
}
