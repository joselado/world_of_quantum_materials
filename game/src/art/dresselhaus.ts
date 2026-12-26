import type Phaser from 'phaser';
import { bloom, glowLine, mind, orb, segment, type Ctx, type Pt } from './guardians/light';
import { breathe, carry, floating, paintedLayer } from './guardians/figure';

// Dresselhaus's avatar -- world 3's guardian (nanostructured carbon: the same
// atoms, joined another way, are another material, which is her own gift of
// becoming a crystal one understands). She is three of those ways at once. The
// head is a fullerene, sixty atoms closed into a ball; the body is one sheet
// of the honeycomb rolled up into a tube, wide at the shoulder; and at its foot
// the roll comes open into the flat sheet, loose rings drifting off it.
const GREEN = 0x3fe0a2;
const PALE = 0xdcfff0;
const DEEP = 0x04231a;
const HEAD: Pt = { x: 0, y: -28 };
const BALL = 11.5;

type Pt3 = Pt & { z: number };

// The sixty atoms, on a ball of radius 1, turned a little so that a hexagon
// faces the front.
const PHI = (1 + Math.sqrt(5)) / 2;
const ATOMS: Pt3[] = (() => {
  const out: Pt3[] = [];
  const signs = [-1, 1];
  const seeds = [[0, 1, 3 * PHI], [1, 2 + PHI, 2 * PHI], [PHI, 2, 2 * PHI + 1]];
  for (const [a, b, c] of seeds) {
    for (const sa of a ? signs : [1]) for (const sb of signs) for (const sc of signs) {
      const v = [a * sa, b * sb, c * sc];
      for (let k = 0; k < 3; k++) out.push({ x: v[k], y: v[(k + 1) % 3], z: v[(k + 2) % 3] });
    }
  }
  const r = Math.hypot(1, 3 * PHI);
  const [ca, sa, cb, sb] = [Math.cos(0.36), Math.sin(0.36), Math.cos(0.2), Math.sin(0.2)];
  return out.map(({ x, y, z }) => {
    const [y1, z1] = [y * ca - z * sa, y * sa + z * ca];
    return { x: (x * cb + z1 * sb) / r, y: y1 / r, z: (z1 * cb - x * sb) / r };
  });
})();
const BOND = 2 / Math.hypot(1, 3 * PHI);

function paintBall(ctx: Ctx, front: boolean) {
  const place = (p: Pt3): Pt => ({ x: HEAD.x + BALL * p.x, y: HEAD.y + BALL * p.y });
  for (let i = 0; i < ATOMS.length; i++) {
    for (let j = i + 1; j < ATOMS.length; j++) {
      const [p, q] = [ATOMS[i], ATOMS[j]];
      if (Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) > BOND * 1.05) continue;
      if (p.z + q.z > 0 !== front) continue;
      glowLine(ctx, segment(ctx, place(p), place(q)), front ? 0.5 : 0.32, GREEN, front ? PALE : GREEN, front ? 0.95 : 0.35);
    }
  }
  if (front) for (const p of ATOMS) if (p.z > 0) orb(ctx, place(p).x, place(p).y, 1.05, GREEN);
}

// The tube: a place on the rolled sheet, `a` round it (radians, 0 in front)
// and `y` down it.
const TOP = -13.5;
const FOOT = 24;
const radius = (y: number) => {
  const t = (y - TOP) / (FOOT - TOP);
  return 7.2 + 8.6 * Math.exp(-((t - 0.06) ** 2) / 0.05) + 6.5 * Math.max(0, t - 0.62) ** 1.2;
};
const onTube = (a: number, y: number): Pt3 => ({ x: radius(y) * Math.sin(a), y: y + 2.2 * Math.cos(a), z: Math.cos(a) });
const AROUND = 9;

function paintTube(ctx: Ctx, front: boolean) {
  // Hexagons with a corner up, `AROUND` of them in a ring, each next ring half
  // a cell on.
  const wide = (2 * Math.PI) / AROUND;
  const side = 3.7;
  const rows = Math.floor((FOOT - TOP) / (1.5 * side));
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < AROUND; i++) {
      const [a, y] = [(i + (j % 2) / 2) * wide, TOP + side + 1.5 * side * j];
      const corner = (k: number) => onTube(a + (wide / 2) * [0, 1, 1, 0, -1, -1][k], y + side * [-1, -0.5, 0.5, 1, 0.5, -0.5][k]);
      const fade = 1 - 0.55 * (j / rows) ** 2;
      // Three sides of each: the neighbours bring the others.
      for (const k of j === rows - 1 ? [0, 1, 2, 5, 3] : [0, 1, 5]) {
        const [p, q] = [corner(k), corner((k + 1) % 6)];
        const near = (p.z + q.z) / 2;
        if (near > 0 !== front) continue;
        glowLine(ctx, segment(ctx, p, q), front ? 0.62 : 0.36, GREEN, front ? PALE : GREEN, fade * (front ? 0.5 + 0.5 * near : 0.3));
      }
      if (front) for (const k of [0, 1]) if (corner(k).z > 0) orb(ctx, corner(k).x, corner(k).y, 1.25, GREEN, fade);
    }
  }
}

const LOOSE: [number, number, number, number][] = [
  [-15, 28, 3, 0.8],
  [14.5, 29.5, 2.6, 0.6],
  [-22, 22, 2, 0.4],
  [21.5, 21.5, 2.2, 0.45],
  [1, 31, 2.4, 0.5],
];
function paintLoose(ctx: Ctx) {
  for (const [x, y, r, alpha] of LOOSE) {
    const at = (i: number): Pt => ({ x: x + r * Math.sin((i * Math.PI) / 3 + 0.2), y: y - r * Math.cos((i * Math.PI) / 3 + 0.2) });
    for (let i = 0; i < 6; i++) glowLine(ctx, segment(ctx, at(i), at(i + 1)), 0.4, GREEN, PALE, alpha);
    for (let i = 0; i < 6; i++) orb(ctx, at(i).x, at(i).y, 0.8, GREEN, alpha);
  }
}

export function makeDresselhausAvatar(scene: Phaser.Scene, scale = 1): Phaser.GameObjects.Container {
  const { outer, inner } = floating(scene, 1.6, 2700);
  inner.add(paintedLayer(scene, 'dresselhaus-back', scale, (ctx) => {
    bloom(ctx, 0, 2, 32, GREEN, 0.26);
    bloom(ctx, HEAD.x, HEAD.y, 17, GREEN, 0.35);
    paintBall(ctx, false);
    paintTube(ctx, false);
  }));
  const core = paintedLayer(scene, 'dresselhaus-core', scale, (ctx) => {
    mind(ctx, GREEN, 0x0f6b4a, { ...HEAD, rx: 3.7, ry: 5 });
    bloom(ctx, 0, -5, 12, GREEN, 0.55);
  });
  inner.add(core);
  breathe(scene, core, { alpha: { from: 0.75, to: 1 } }, 1700);
  inner.add(paintedLayer(scene, 'dresselhaus-front', scale, (ctx) => {
    paintTube(ctx, true);
    paintBall(ctx, true);
  }, { body: { edge: DEEP } }));
  const loose = paintedLayer(scene, 'dresselhaus-loose', scale, paintLoose, { body: { edge: DEEP } });
  inner.add(loose);
  breathe(scene, loose, { y: { from: -0.7 * scale, to: 1.6 * scale }, alpha: { from: 1, to: 0.6 } }, 2100);
  // Electrons on their way down the tube, round and round.
  const electrons = [0, 1, 2].map(() => paintedLayer(scene, 'dresselhaus-electron', scale, (ctx) => orb(ctx, 0, 0, 1.7, 0xffffff), { spot: { x: 0, y: 0 } }));
  inner.add(electrons);
  carry(scene, electrons, scale, 7000, (u) => {
    const p = onTube(6 * Math.PI * u, TOP + 2 + (FOOT - TOP - 5) * u);
    return { x: p.x, y: p.y, alpha: (p.z > 0 ? 1 : 0.15) * Math.min(1, 12 * Math.min(u, 1 - u)) };
  });
  return outer;
}
