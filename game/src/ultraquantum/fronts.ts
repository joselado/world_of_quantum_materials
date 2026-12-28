import type Phaser from 'phaser';
import { blend } from '../art/colors';
import { addCanvasTexture } from '../art/paintedTexture';
import { ARENA_HORIZON_Y } from '../scenes/battle/arenaLand';
import { FIELD_W } from '../scenes/battle/hud';
import type { Stage } from './attacks';

// Fronts of light that run out over the land and over the sky, in perspective: a
// front is a circle that lies on the ground, or on a ceiling high above it, so it
// opens wide toward the player and closes up on the horizon.
//
// Along a front the light is stronger and weaker, as where two waves meet: the
// one of the hit and the one of the attacker. Both have the same wavelength, so
// what counts is the difference of the two ways.
//
// All the fronts of one plane are one strip of triangles with one texture, so a
// frame pays for one drawing however many of them run.

// Pixels that one eye height spans at the distance of one eye height.
const FOCUS = 450;
// A front fades out between these two distances from the eye.
const [NEAREST, NEAR] = [0.75, 1.2];
// How long a step along a front is: this many pixels where it is in view, and
// within these angles anywhere.
const STEP_PX = 26;
const [SHORTEST, LONGEST] = [0.012, 0.11];
// Room for this many steps, on average, in each front.
const STEPS = 170;
// The wavelength, in eye heights: the way from one crest of a train to the next.
// Two waves whose ways differ by half of it cancel.
export const WAVELENGTH = 1.05;
// How high the ceiling of the sky is over the eye, in eye heights.
const CEILING = 1.15;

export interface Spot {
  x: number;
  z: number;
}
// The spot of the ground that a point of the arena shows.
export function onGround(sx: number, sy: number): Spot {
  const z = FOCUS / Math.max(4, sy - ARENA_HORIZON_Y);
  return { x: ((sx - FIELD_W / 2) * z) / FOCUS, z };
}

// Across a front, from its inner rim to the outer one: the colour of the attack
// with a white core that leans outward.
function profile(textures: Phaser.Textures.TextureManager, color: number): string {
  const key = `uq-front-${color.toString(16)}`;
  if (textures.exists(key)) return key;
  const canvas = Object.assign(document.createElement('canvas'), { width: 4, height: 64 });
  const ctx = canvas.getContext('2d')!;
  for (let y = 0; y < 64; y++) {
    const s = (y + 0.5) / 64;
    const body = s < 0.72 ? Math.pow(s / 0.72, 1.8) : Math.pow(Math.max(0, (1 - s) / 0.28), 1.1);
    const core = Math.exp(-Math.pow((s - 0.72) / 0.085, 2));
    const c = blend(color, 0xffffff, Math.min(1, 0.15 * body + core));
    ctx.fillStyle = `rgba(${c >> 16},${(c >> 8) & 255},${c & 255},${Math.min(1, 0.62 * body + 0.5 * core).toFixed(3)})`;
    ctx.fillRect(0, y, 4, 1);
  }
  addCanvasTexture(textures, key, canvas);
  return key;
}

// A curtain of light, from its foot on the land to where it is gone.
function curtain(textures: Phaser.Textures.TextureManager, color: number): string {
  const key = `uq-curtain-${color.toString(16)}`;
  if (textures.exists(key)) return key;
  const canvas = Object.assign(document.createElement('canvas'), { width: 4, height: 64 });
  const ctx = canvas.getContext('2d')!;
  for (let y = 0; y < 64; y++) {
    const s = (y + 0.5) / 64;
    const c = blend(color, 0xffffff, Math.pow(1 - s, 5));
    ctx.fillStyle = `rgba(${c >> 16},${(c >> 8) & 255},${c & 255},${(0.95 * Math.pow(1 - s, 1.7) * Math.min(1, s / 0.05)).toFixed(3)})`;
    ctx.fillRect(0, y, 4, 1);
  }
  addCanvasTexture(textures, key, canvas);
  return key;
}

export class Fronts {
  private readonly rope: Phaser.GameObjects.Rope;
  private used = 0;

  constructor(
    { scene, onLand }: Stage,
    color: number,
    // How many fronts run at the same time.
    room: number,
    // The spots the two waves come from.
    private readonly center: Spot,
    private readonly other: Spot,
    // A front of a curtain stands on the land, and its width is its height.
    private readonly plane: 'ground' | 'sky' | 'curtain'
  ) {
    const across = plane === 'curtain' ? curtain : profile;
    const points = Array.from({ length: room * STEPS }, (_, i) => ({ x: i, y: 0 }));
    this.rope = onLand(scene.add.rope(0, 0, across(scene.textures, color), undefined, points as Phaser.Math.Vector2[]));
    const { uv } = this.rope;
    for (let i = 0; i < uv.length; i += 4) uv.set([0.5, 0.02, 0.5, 0.98], i);
    this.clear();
    this.rope.dirty = false;
  }

  clear() {
    this.used = 0;
    this.rope.alphas.fill(0);
    this.rope.visible = false;
  }

  // One front of radius `r` and this width, both in eye heights.
  add(r: number, width: number, alpha: number) {
    const { vertices, alphas } = this.rope;
    const last = alphas.length - 1;
    if (alpha <= 0.01 || r <= 0 || this.used > last - 8) return;
    this.rope.visible = true;
    const { center, other } = this;
    const standing = this.plane === 'curtain';
    const high = this.plane === 'sky' ? -FOCUS * CEILING : FOCUS;
    const [inner, outer] = standing ? [r, r] : [Math.max(0, r - 0.72 * width), r + 0.28 * width];
    // A curtain is tall, so it goes earlier.
    const gone = standing ? 4 * NEAR : NEAR;
    const start = this.used + 1;
    let at = start;
    const point = (rim: number, cos: number, sin: number, light: number, up = 0) => {
      const z = center.z + rim * sin;
      const near = Math.max(NEAREST, z);
      vertices[2 * at] = FIELD_W / 2 + (FOCUS * (center.x + rim * cos)) / near;
      vertices[2 * at + 1] = ARENA_HORIZON_Y + (high * (1 - up)) / near;
      // Gone before it reaches the eye, and thin far away.
      alphas[at] = light * Math.min(1, Math.max(0, (z - NEAREST) / (gone - NEAREST))) * Math.min(1, 9 / near);
      at += 1;
    };
    // Once around, with short steps where the front is near and in view.
    for (let angle = 0, more = true; more && at < last - 1; ) {
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
      const [x, z] = [center.x + r * cos, center.z + r * sin];
      const fringe = Math.cos((Math.PI * (Math.hypot(x - other.x, z - other.z) - r)) / WAVELENGTH);
      const light = alpha * (0.12 + 0.88 * fringe * fringe);
      point(inner, cos, sin, light);
      point(outer, cos, sin, light, standing ? width : 0);
      more = angle < 2 * Math.PI;
      const seen = z > NEAREST - 0.3 && Math.abs(x) < 2.6 * Math.max(z, NEAREST);
      const step = seen ? Math.min(LONGEST, Math.max(SHORTEST, (STEP_PX * z) / (FOCUS * r))) : 0.05;
      angle = Math.min(2 * Math.PI, angle + step);
    }
    // One point more at each end leads on to the next front without a line
    // between them, and what is not used stays on the last one.
    const copy = (to: number, from: number) => {
      vertices[2 * to] = vertices[2 * from];
      vertices[2 * to + 1] = vertices[2 * from + 1];
      alphas[to] = 0;
    };
    copy(this.used, start);
    for (let i = at; i <= last; i++) copy(i, at - 1);
    this.used = at + 1;
  }

  // A train of crests one wavelength apart whose middle has run out to `r`: the
  // light is strongest there, and the train grows longer and fainter on its way.
  train(r: number, crests: number, alpha: number) {
    for (let k = 0; k < crests; k++) {
      const at = r + ((crests - 1) / 2 - k) * WAVELENGTH;
      const off = (2 * k - (crests - 1)) / (crests + 1);
      this.add(at, 0.62 * WAVELENGTH, alpha * (1 - off * off) * Math.min(1, at / 0.6));
    }
  }

  destroy() {
    this.rope.destroy();
  }
}
