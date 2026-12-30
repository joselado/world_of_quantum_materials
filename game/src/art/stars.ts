import Phaser from 'phaser';
import { blend } from './colors';
import { CANVAS_W } from './perspective';
import { fillDot, fillOval } from './shapes';

// The starfield the last four worlds carry (WORLDS.md section 1's "The
// stars"), and what it is doing is telling the player what the final enemy is
// before the game says so. A machine-learning model is a network -- nodes and
// the weights between them -- so the sky assembles one across four worlds, and
// by the time it is finished the player has been looking at a picture of World
// 10's boss for three worlds:
//
//   7  The Entangled Canyon    scattered     faint unconnected points
//   8  The Screened Lakes   first links   strange connections between a few
//   9  The Defective Volcano     occluded      cloud hides part of the pattern
//  10  The Devouring Mirror the network   every point joined
//
// Three rules hold it together, and all three are structural rather than
// decorative:
//
// **The stages only ever add.** A link drawn in World 8 is still there in
// World 10 -- one thing being built across four worlds, not four different
// skies. A link that came and went would read as weather.
//
// **World 7's points stay unconnected.** That world's ground is already nodes
// joined by bonds (its lanes and cross-link rungs), so a connected sky above
// it would restate the terrain and read as tensor networks rather than as the
// enemy.
//
// **The pattern is fixed.** Every position and every link follows from its
// place in the lattice alone, never from a roll, so the network is the same
// one in every session -- a player who looks up in World 10 is seeing the sky
// they saw in World 7 finished, and a re-rolled one could not be.

// The nodes: a triangular lattice, every site scattered off its place, so
// that the network covers the whole sky evenly and still reads as something
// that grew. COLS sites across the frame and ROWS down the sky, and the same
// again beyond every edge, so a wider or a taller sky (the arena's, which a
// camera can pull back from) carries on with the same network and no seam.
const COLS = 13;
const ROWS = 4;
const SCATTER = 0.62;

const mod = (n: number, m: number) => ((n % m) + m) % m;
function hash01(x: number, y: number): number {
  return Math.abs((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1);
}

// The connections that appear in World 8, as a site (row, column) and how far
// on the other end is: few, long, and crossing each other -- lines no
// constellation would draw, which is the whole point. They are what the
// player is meant to notice as wrong. One in every stretch of the sky, so that
// no part of it is without.
const FIRST_LINKS: [number, number, number, number][] = [
  [0, 0, 2, 2],
  [3, 1, -2, 3],
  [1, 4, 1, 3],
  [0, 6, 3, 1],
  [2, 8, -2, 2],
  [1, 10, 2, 2],
  [0, 11, 1, 3],
];

// What World 10 adds to finish it: every site joined to its neighbours, but
// for the share of links left out so that the mesh is not a grid.
const NEIGHBOURS = (row: number): [number, number][] => [
  [0, 1],
  [1, mod(row, 2) - 1],
  [1, mod(row, 2)],
];
const LEFT_OUT = 0.24;

// Where the usable sky is: nearly all of it, down to just above the skyline.
// The field is drawn *under* the mist on the skyline (scenes/overworld/
// sky.ts), so how far a star fades is the atmosphere's answer, not this
// module's -- which is what puts the network in the world's air instead of on
// the front of the frame, and what lets it use the whole sky.
const BAND_TOP = 0;
const BAND_FLOOR_LIFT = 14;
// A last touch of fade at the very floor, so a node never lands exactly on
// the horizon line, where it would read as a light on the ground.
const BAND_FADE = 24;

const STAR_LIGHT = 0xeef2ff;
const LINK_LIGHT = 0xb9c8ff;
// How far the field is carried into the live fog target. Stars are the one
// thing in the frame that is genuinely beyond the atmosphere, so they take
// only a little of it -- but not none, or they sit in front of the sky.
const STAR_DROWN = 0.25;
// Per-node twinkle. Slow, shallow and out of phase, so the field breathes
// rather than flickering.
const TWINKLE_RATE = 0.0009;
const TWINKLE_DEPTH = 0.3;

export interface StarSky {
  g: Phaser.GameObjects.Graphics;
  /** The world the player is standing in. */
  world: number;
  /** The horizon line, which the band is measured up from. */
  horizonY: number;
  /** The live fog colour everything else in the frame is hazing toward. */
  target: number;
  /** The scene clock, driving the twinkle and World 9's drifting cloud. */
  now: number;
  /** How far the light is blended toward the fog (STAR_DROWN by default), and
   *  how heavy the links are drawn, for the title screen, where the network is
   *  over a dark sky of its own, and for the finale's last sky. */
  drown?: number;
  weight?: number;
  /** The sky's left, right and top edges, the frame's own by default. */
  x0?: number;
  x1?: number;
  top?: number;
  /** How far the stars have come out, 0 to 1 (1 by default): World 7 still has
   *  the sun in its sky, and they come with the dusk on the way to its pass. */
  out?: number;
}

// The first world that carries any of this, and the one that carries all of
// it. Between them the stages only add.
export const STARS_FROM_WORLD = 7;
export const STARS_COMPLETE_WORLD = 10;

interface StarNode {
  x: number;
  y: number;
  fade: number;
}

function nodeAt(row: number, col: number, o: Omit<StarSky, 'g'>): StarNode {
  const [i, j] = [mod(row, ROWS), mod(col, COLS)];
  const floor = o.horizonY - BAND_FLOOR_LIFT;
  const x = (col + 0.25 + mod(row, 2) * 0.5 + (hash01(i * 7 + 3, j * 11 + 5) - 0.5) * SCATTER) * (CANVAS_W / COLS);
  const y = BAND_TOP + (row + 0.5 + (hash01(i * 13 + 7, j * 17 + 3) - 0.5) * SCATTER) * ((floor - BAND_TOP) / ROWS);
  // Fades into the mist over the last stretch of the band rather than
  // stopping at a line, so the field has no floor of its own.
  return { x, y, fade: Phaser.Math.Clamp((floor - y) / BAND_FADE, 0, 1) * 0.35 + 0.65 };
}

// World 9's occlusion: cloud drifting across the pattern so that what is being
// assembled cannot be seen whole. It is the only stage that takes something
// away, and it takes it away by covering, never by unbuilding -- the links
// under it are still there, which is what makes the world after it land.
function drawOcclusion(o: StarSky) {
  const drift = (o.now * 0.004) % (CANVAS_W + 500);
  const floor = o.horizonY - BAND_FLOOR_LIFT;
  // The smoke is as dark as the sky it hangs in, and only takes stars away.
  const smoke = blend(o.target, 0x1a0808, 0.75);
  [
    { x: drift - 250, w: 300, h: 26, y: 0.3 },
    { x: drift - 620, w: 380, h: 30, y: 0.62 },
  ].forEach((bank) => {
    const cy = BAND_TOP + bank.y * (floor - BAND_TOP);
    // Nested ellipses rather than one, so the bank has no edge: a hard-edged
    // occluder reads as a shape drawn over the stars instead of as air in
    // front of them.
    for (let f = 1; f > 0.2; f -= 0.2) {
      o.g.fillStyle(smoke, 0.2);
      fillOval(o.g, bank.x, cy, bank.w * f, bank.h * f, 20);
    }
  });
}

// Where the points of the sky stand, for what reaches up into it.
export function starPoints(o: Omit<StarSky, 'g'>): { x: number; y: number }[] {
  const across = CANVAS_W / COLS;
  const down = (o.horizonY - BAND_FLOOR_LIFT - BAND_TOP) / ROWS;
  const points: StarNode[] = [];
  for (let row = Math.floor(((o.top ?? 0) - BAND_TOP) / down); row < ROWS; row++) {
    for (let col = Math.floor((o.x0 ?? 0) / across); col < (o.x1 ?? CANVAS_W) / across; col++) points.push(nodeAt(row, col, o));
  }
  return points;
}

export function drawStarNetwork(o: StarSky) {
  if (o.world < STARS_FROM_WORLD || o.out === 0) return;
  const g = o.g;
  const star = blend(STAR_LIGHT, o.target, o.drown ?? STAR_DROWN);
  const link = blend(LINK_LIGHT, o.target, o.drown ?? STAR_DROWN);
  const complete = o.world >= STARS_COMPLETE_WORLD;

  // Every site of the sky asked for, and one more on each side for the links
  // that leave it.
  const across = CANVAS_W / COLS;
  const down = (o.horizonY - BAND_FLOOR_LIFT - BAND_TOP) / ROWS;
  const [col0, col1] = [Math.floor((o.x0 ?? 0) / across) - 2, Math.ceil((o.x1 ?? CANVAS_W) / across) + 1];
  const row0 = Math.floor(((o.top ?? 0) - BAND_TOP) / down) - 1;
  const nodes = new Map<string, StarNode>();
  const at = (row: number, col: number) => {
    const key = `${row},${col}`;
    let node = nodes.get(key);
    if (!node) nodes.set(key, (node = nodeAt(row, col, o)));
    return node;
  };

  // Links first, so a node always sits on top of every line that reaches it
  // -- a network is points joined by weights, not lines with points buried
  // under them.
  //
  // The finished network's weights carry visibly more than the first strange
  // connections did. In World 8 a link is something the player half-notices
  // and is not sure they saw; in World 10 the thing is switched on, and the
  // sky has to be readable as one connected object at a glance for the reveal
  // to land at all.
  const join = (row: number, col: number, di: number, dj: number, weight: number) => {
    if (row + di >= ROWS) return;
    const [a, b] = [at(row, col), at(row + di, col + dj)];
    g.lineStyle((o.weight ?? 1) * (complete ? 0.8 + 0.7 * weight : 1), link, (complete ? 0.3 + 0.3 * weight : 0.36) * Math.min(a.fade, b.fade));
    g.lineBetween(a.x, a.y, b.x, b.y);
  };
  for (let row = row0; row < ROWS; row++) {
    for (let col = col0; col <= col1; col++) {
      const [i, j] = [mod(row, ROWS), mod(col, COLS)];
      if (o.world > STARS_FROM_WORLD) {
        for (const [li, lj, di, dj] of FIRST_LINKS) if (li === i && lj === j) join(row, col, di, dj, 0.5);
      }
      if (!complete) continue;
      NEIGHBOURS(row).forEach(([di, dj], k) => {
        const weight = hash01(i * 19 + k * 23 + 1, j * 29 + 2);
        if (weight >= LEFT_OUT) join(row, col, di, dj, (weight - LEFT_OUT) / (1 - LEFT_OUT));
      });
    }
  }

  for (let row = row0; row < ROWS; row++) {
    for (let col = col0; col <= col1; col++) {
      const p = at(row, col);
      const h = hash01(mod(row, ROWS) * 31 + 5, mod(col, COLS) * 7 + 1);
      const twinkle = 1 - TWINKLE_DEPTH * (0.5 + 0.5 * Math.sin(o.now * TWINKLE_RATE + h * 40));
      // The finished network's nodes carry more light than the scattered ones
      // did: what was a field of ordinary stars in World 7 is a thing that is
      // switched on by World 10.
      const lit = complete ? 1 : 0.72;
      const r = (complete ? 1.4 : 1) + 0.8 * h * h;
      g.fillStyle(star, 0.9 * p.fade * twinkle * lit * (o.out ?? 1));
      fillDot(g, p.x, p.y, r);
      // A soft halo on the finished network only, which is the difference
      // between points in a sky and nodes that are doing something.
      if (complete) {
        g.fillStyle(star, 0.16 * p.fade * twinkle);
        fillDot(g, p.x, p.y, r * 2.3);
      }
    }
  }

  if (o.world === 9) drawOcclusion(o);
}
