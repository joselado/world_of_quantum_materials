import Phaser from 'phaser';
import { isSeaTint } from '../../../../world/generators/world6';
import { blend } from '../../../../art/colors';
import type { ProjectedPoint } from '../../../../art/perspective';
import { DRAW_DISTANCE_TILES, laneClipAt, projectStanding } from '../../projection';
import { skylineAir } from '../../sky';
import { facesCamera, facesOf } from '../bank';
import type { EdgeFace } from '../bank';
import { seaShare } from '../border';
import { groundFog } from '../color';
import type { TerrainPlan, TerrainView } from '../types';

// The swells of the Restless Coast's sea: one travelling wave for all of the
// water, rolling in on the beach. A swell has the shape of a real one, a steep
// front turned to the shore and a long back, light at the crest and dark in the
// trough, with foam where the crest breaks. The crests glow, and they are the light of
// this coast at night. It breaks more the nearer it comes,
// and runs out over the last tile, where the wash on the sand takes over.

// The wavelength in tiles, and how long one takes to pass.
const WAVELENGTH = 2.8;
const PERIOD_MS = 4400;
// How much of a wavelength is the steep front.
const FRONT = 0.2;

const LIGHT = 0x84d8ff;
const DARK = 0x082046;
const FOAM = 0xe6f6fc;

// The glow falters now and then, for about a second, and comes back: the one sign that
// the calm of this coast is a false one. In a whole land it is steady.
const FALTERS_MS = 13000;
const FALTER = 0.72;
const glowAt = (now: number) => 1 - FALTER * Math.max(0, 1 - Math.abs(((now % FALTERS_MS) - FALTERS_MS / 2) / 700));

function hash(a: number, b: number): number {
  const s = Math.sin(a * 63.7 + b * 211.9) * 43758.5453;
  return s - Math.floor(s);
}

// Smooth noise along a crest.
function noise(x: number, seed: number): number {
  const i = Math.floor(x);
  const t = x - i;
  return hash(i, seed) + (hash(i + 1, seed) - hash(i, seed)) * t * t * (3 - 2 * t);
}

interface Shore {
  // Per row, about the first column of the open sea, or null where a row has none.
  from: (number | null)[];
  // Per row, the pieces of the beach's edge with water beyond them, as they are
  // drawn near by and, half as many, farther off.
  wash: [EdgeFace[], EdgeFace[]][];
}
const shores = new WeakMap<TerrainPlan, Shore>();

function shoreOf(plan: TerrainPlan): Shore {
  let found = shores.get(plan);
  if (found) return found;
  const sea = (x: number, y: number) => {
    // Past the pass the shore runs on as it is there.
    const tile = y < plan.tiles.length ? plan.tiles[Math.max(plan.farEdgeRow, y)]?.[x] : undefined;
    return !!tile && tile.kind !== 'path' && isSeaTint(tile.regionTint);
  };
  const from = plan.tiles.map((row, y) => {
    let x = row.length;
    while (x > 0 && sea(x - 1, y)) x--;
    return x < row.length ? x : null;
  });
  // The swells follow the coast as a whole and not each of its corners.
  const smooth = from.map((_, y) => {
    let [sum, count, most] = [0, 0, 0];
    for (let k = Math.max(0, y - 2); k <= Math.min(from.length - 1, y + 2); k++) {
      const x = from[k];
      if (x === null) return null;
      sum += x;
      count++;
      most = Math.max(most, Math.abs(k - y) <= 1 ? x : 0);
    }
    return Math.max(sum / count, most - 0.5);
  });
  const washOf = (stride: 1 | 2) => plan.tiles.map((row, y) =>
    row.flatMap((tile, x) => {
      const contour = plan.contours[y]?.[x];
      if (tile.kind !== 'path' || !contour) return [];
      return facesOf(contour, stride).filter((f) => {
        const k = 0.5 / (Math.hypot(f.nx, f.ny) || 1);
        return sea(Math.round((f.ax + f.bx) / 2 + f.nx * k), Math.round((f.ay + f.by) / 2 + f.ny * k));
      });
    })
  );
  const [fine, coarse] = [washOf(1), washOf(2)];
  shores.set(plan, (found = { from: smooth, wash: fine.map((faces, y) => [faces, coarse[y]]) }));
  return found;
}

// Where the open sea begins at a point along the beach, held clear of the
// traced shoreline.
function seaFrom(shore: Shore, y: number): number | null {
  const last = shore.from.length - 1;
  const at = (k: number) => shore.from[Math.min(last, Math.max(0, k))];
  const i = Math.floor(y);
  const [a, b] = [at(i), at(i + 1)];
  return a === null || b === null ? null : a + (b - a) * (y - i);
}

// Four corners, each with its own colour and strength.
function quad(g: Phaser.GameObjects.Graphics, p: ProjectedPoint[], c: number[], a: number[]) {
  g.fillGradientStyle(c[0], c[1], c[2], c[2], a[0], a[1], a[2], a[2]);
  g.fillTriangle(p[0].x, p[0].y, p[1].x, p[1].y, p[2].x, p[2].y);
  g.fillGradientStyle(c[0], c[2], c[3], c[3], a[0], a[2], a[3], a[3]);
  g.fillTriangle(p[0].x, p[0].y, p[2].x, p[2].y, p[3].x, p[3].y);
}

// One point along a crest: where it stands, the ground points across it, and
// how strong it is there.
interface Slice {
  p: ProjectedPoint[];
  light: number;
  dark: number;
  foam: number;
  a: number;
  spray: number;
}

// How far out the swells are seen, in tiles.
const SWELLS_TO = DRAW_DISTANCE_TILES * 0.68;

// Whether there is a sea with swells in view.
export const seaInView = ({ plan, biome, camY }: TerrainView) => biome.wallTheme === 'coast' || (plan.seaFrom !== null && camY - plan.seaFrom < SWELLS_TO);

// How strong they are at a row: they come up where the sea begins (../border.ts)
// and run out where it ends.
const strengthAt = (plan: TerrainPlan, y: number) => seaShare(plan, y) * (plan.seaEnd ? Math.min(1, Math.max(0, (y - plan.seaEnd.row - 0.5) / 3)) : 1);

// Draws the swells and the wash of one row of tiles after another, called with each
// from the farthest on, so that a beach hides the water behind it. `beside` is
// called before what lies beside the road of the row, under its edge, and `before`
// before what lies in front of it.
export function drawSwells(view: TerrainView): (gy: number, beside?: () => void, before?: () => void) => void {
  const { gfx: g, camX, camY, now, plan } = view;
  const shore = shoreOf(plan);
  const air = skylineAir(view);
  const roll = now / PERIOD_MS;
  const crestLight = blend(DARK, LIGHT, view.whole ? 1 : glowAt(now));
  // The rows sampled along a crest: close together near by, where one is long
  // on screen.
  const rows: { y: number; ahead: number; from: number | null; light: number; dark: number; foam: number; fade: number; clip: number }[] = [];
  for (let ahead = SWELLS_TO; ahead > -2; ahead -= ahead > 7 ? 1.4 : ahead > 3 ? 0.7 : 0.4) {
    const y = camY - ahead;
    const fog = groundFog(Math.min(1, Math.max(0, ahead / DRAW_DISTANCE_TILES)));
    rows.push({
      y,
      ahead,
      from: seaFrom(shore, y),
      light: blend(crestLight, air, fog * 0.7),
      dark: blend(DARK, air, fog * 0.7),
      foam: blend(FOAM, air, fog * 0.6),
      fade: strengthAt(plan, y) * Math.min(1, (SWELLS_TO - ahead) / 4),
      clip: laneClipAt(ahead) + 1,
    });
  }
  let nearest = Infinity;
  for (const r of rows) if (r.from !== null) nearest = Math.min(nearest, r.from);
  const firstCrest = Math.ceil(nearest / WAVELENGTH + roll) - 1;
  // Each crest as it was on the row before.
  let last: (Slice | null)[] = [];
  let done = 0;
  // The wash runs up to the sand and draws back with every swell.
  const surge = 0.5 + 0.5 * Math.cos(Math.PI * 2 * roll);

  const crests = (r: (typeof rows)[number], next: (typeof rows)[number] | undefined) => {
    const slices: (Slice | null)[] = [];
    // The last row without a swell is where the first one with it begins, at nothing.
    if (r.from !== null && (r.fade > 0 || (next && next.fade > 0))) {
      const from = Math.max(firstCrest, Math.floor((camX - r.clip - WAVELENGTH - 1) / WAVELENGTH + roll));
      for (let n = from; (n - roll) * WAVELENGTH < camX + r.clip + 2; n++) {
        const x = (n - roll) * WAVELENGTH + 0.4 * Math.sin(r.y * 0.55) + 0.3 * (noise(r.y * 0.8, n) - 0.5);
        const out = x - r.from;
        const lane = x - camX;
        if (lane < -r.clip - WAVELENGTH || lane > r.clip + 1) continue;
        // Over the last tile the swell runs out, and just before it breaks.
        const a = r.fade * Math.min(1, Math.max(0, out / 0.8)) * (0.65 + 0.35 * noise(r.y * 0.5 + 9, n));
        const breaking = Math.max(0, noise(r.y * 1.1 + now / 2600, n + 50) - 0.56 + 0.3 * Math.max(0, 1 - out / 5));
        const front = Math.max(0, Math.min(out, FRONT * WAVELENGTH));
        const at = (dx: number) => projectStanding(lane + dx, r.ahead);
        const t: Slice = { p: [at(-front), at(0), at(Math.min(0.5, breaking * 0.9)), at(0.62 * WAVELENGTH)], light: r.light, dark: r.dark, foam: r.foam, a, spray: Math.min(1, breaking * 4) * a };
        slices[n - firstCrest] = t;
        const s = last[n - firstCrest];
        if (!s || s.a + t.a <= 0) continue;
        // The back, the front, and the foam over the crest.
        quad(g, [s.p[1], s.p[3], t.p[3], t.p[1]], [s.light, s.dark, t.dark, t.light], [0.95 * s.a, 0, 0, 0.95 * t.a]);
        quad(g, [s.p[0], s.p[1], t.p[1], t.p[0]], [s.dark, s.light, t.light, t.dark], [0.9 * s.a, 0.95 * s.a, 0.95 * t.a, 0.9 * t.a]);
        if (s.spray + t.spray > 0) quad(g, [s.p[1], s.p[2], t.p[2], t.p[1]], [s.foam, s.foam, t.foam, t.foam], [0.95 * s.spray, 0.25 * s.spray, 0.25 * t.spray, 0.95 * t.spray]);
      }
    }
    last = slices;
  };

  return (gy, beside, before) => {
    for (; done < rows.length && Math.round(rows[done].y) <= gy; done++) crests(rows[done], rows[done + 1]);
    const strength = 0.8 * strengthAt(plan, gy) * Math.min(1, (SWELLS_TO - camY + gy) / 4);
    if (strength <= 0) return;
    const foam = blend(FOAM, air, groundFog(Math.min(1, Math.max(0, (camY - gy) / DRAW_DISTANCE_TILES))) * 0.6);
    const wash = (f: EdgeFace) => {
      const k = 1 / (Math.hypot(f.nx, f.ny) || 1);
      const edge = (px: number, py: number) => (0.05 + 0.1 * surge + 0.14 * noise(py * 2.3 + px * 1.7, 5)) * k;
      const point = (px: number, py: number, d: number) => projectStanding(px + f.nx * d - camX, Math.max(-3, camY - py - f.ny * d));
      quad(
        g,
        [point(f.ax, f.ay, 0), point(f.bx, f.by, 0), point(f.bx, f.by, edge(f.bx, f.by)), point(f.ax, f.ay, edge(f.ax, f.ay))],
        [foam, foam, foam, foam],
        [strength, strength, 0.15 * strength, 0.15 * strength]
      );
    };
    const faces = shore.wash[gy]?.[camY - gy > 5 ? 1 : 0];
    if (!faces?.length) return;
    // A side turned away from the camera goes under the road of its row.
    const inFront = (f: EdgeFace) => f.ny > 0.6 * Math.abs(f.nx) && facesCamera(f, camX, camY);
    beside?.();
    for (const f of faces) if (!inFront(f)) wash(f);
    before?.();
    for (const f of faces) if (inFront(f)) wash(f);
  };
}
