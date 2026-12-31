import Phaser from 'phaser';
import { music } from '../../audio/music';
import type { AttackShape } from '../../audio/sfx';
import { fxImage, fxPlace } from '../../art/attackFx';
import { layFlat, placeAt } from '../../art/attackAnalytics';
import { GROUND_DROP } from '../../art/attackShapes';
import { blend } from '../../art/colors';
import { ensureFxTextures, FX_TEX } from '../../art/fxTextures';
import { BREAKS, Wrecks } from '../../art/wreck';
import { FIELD_H } from '../../scenes/battle/hud';
import { LitArena, clamp01, farX, outQuad, smooth, timeline, type Cast, type Stage } from '../attacks';
import { FAR_ZOOM, WIDE, moveCamera, returnCamera } from '../camera';
import { ARENA_VIEW, Fronts, onGround } from '../fronts';
import { Pen } from '../pen';
import { playGatherSong, playStrikeSong, quantumCue, type Song } from '../sound';
import { lightOf } from '../whirl';

// The common part of the ultraquantum attacks: the times, the camera, the strike,
// the light of the sky and the land, and the end. A form (one file of this folder)
// says how long it takes and draws what is its own, out of the parts of a Kit.

export interface Form {
  // Milliseconds until the light has gathered, until the first strike, from one
  // strike to the next, and from the last one until the turn goes on.
  gather: number;
  strike: number;
  step: number;
  fallout: number;
  // How much longer the light on the land takes to go, while the fight goes on.
  ember?: number;
  // How bright the strike is and how strongly the arena is lit, 1 for a basic
  // attack.
  power?: number;
  // The trains of waves that a strike sends over the land and over the sky, in
  // crests. None where the form sends its own.
  waves?: { land?: number; sky?: number };
  // What the strikes do to the ground, for the greatest ones (art/wreck.ts).
  breaks?: keyof typeof BREAKS;
  // The way of the camera until the first strike, in the place of the common one.
  camera?: (kit: Kit) => [at: number, x: number, y: number, zoom: number, ms: number][];
  song: Song;
  // Sets up what the form draws with and returns the drawing of one frame.
  compose: (kit: Kit) => (moment: Moment) => void;
}

export interface Moment {
  now: number;
  // Both run from 0 to 1, first the one and then the other.
  gathered: number;
  flown: number;
  // Milliseconds since the first strike and since the last one, negative before.
  since: number;
  after: number;
  // Goes from 1 to 0 at the end of the fallout.
  fading: number;
  // 1 at a strike and gone at once, and 1 at a strike and slowly less.
  flash: number;
  glow: number;
}

// A place over the land: across and away from the eye, and its height, in eye
// heights.
export interface Place {
  x: number;
  z: number;
  h: number;
}

export interface Seen {
  x: number;
  y: number;
  // Pixels that one eye height spans there.
  px: number;
}

export class Kit {
  readonly scene: Phaser.Scene;
  readonly light: number;
  readonly pale: number;
  readonly level: number;
  readonly hits: number[];
  readonly from: Place;
  readonly to: Place;
  // The points of the two crystals on the screen, and the foot of the one that is
  // hit.
  readonly start: { x: number; y: number };
  readonly end: { x: number; y: number };
  readonly foot: number;
  // The measure of what stands around the one that is hit: 1 for the opponent, and
  // less near the eye, where the same width fills the screen.
  readonly unit: number;
  // How high the top of the arena is over that place.
  readonly sky: number;
  // Draws on the land, under the crystals, and in the air before them.
  readonly low: Pen;
  readonly high: Pen;
  private readonly fronts: Fronts[] = [];
  private readonly parts: { destroy: () => void }[] = [];

  constructor(readonly stage: Stage, cast: Cast, form: Form) {
    this.scene = stage.scene;
    ensureFxTextures(this.scene);
    this.light = lightOf(cast.color);
    this.pale = blend(this.light, 0xffffff, 0.55);
    this.level = cast.level;
    this.hits = Array.from({ length: cast.level + 1 }, (_, i) => form.strike + i * form.step);
    this.start = { x: cast.from.x, y: cast.from.y };
    this.end = { x: cast.to.x, y: cast.to.y };
    this.from = over(this.start);
    this.to = over(this.end);
    this.foot = this.end.y + GROUND_DROP;
    this.unit = Math.min(1, Math.sqrt((this.to.z * 84) / ARENA_VIEW.focus));
    this.sky = 1 + ((ARENA_VIEW.horizon - WIDE.top) * this.to.z) / ARENA_VIEW.focus;
    this.low = this.keep(new Pen(stage, this.light));
    this.high = this.keep(new Pen(this.inFront, this.light));
  }

  // Everything that is made goes through here, and is destroyed at the end.
  keep<T extends { destroy: () => void }>(part: T): T {
    this.parts.push(part);
    return part;
  }

  image(key: string, depth: number, tint = 0xffffff): Phaser.GameObjects.Image {
    return this.keep(fxImage(this.scene, depth, 0, key).setTint(tint).setAlpha(0));
  }

  // Waves over the land or the sky, or curtains that stand on the land. The light
  // along them is that of two waves meeting, or even where `alone` is set.
  waves(plane: 'ground' | 'sky' | 'curtain', room: number, alone = false, front = false): Fronts {
    const fronts = new Fronts(front ? this.inFront : this.stage, this.light, room, this.to, alone ? null : this.from, plane);
    this.fronts.push(this.keep(fronts));
    return fronts;
  }

  // Where a place is seen.
  see({ x, z, h }: Place): Seen {
    const px = ARENA_VIEW.focus / Math.max(0.7, z);
    return { x: ARENA_VIEW.x + x * px, y: ARENA_VIEW.horizon + (1 - h) * px, px };
  }

  // A place around the one that is hit: at this angle (0 to the right, a quarter
  // turn away from the eye), this far from it in units, and this share of the way
  // up to the top of the arena.
  around(angle: number, r: number, up: number): Seen {
    const { to, unit, sky } = this;
    return this.over(to, angle, r * unit, up * sky);
  }

  // The same around any place, in eye heights. On the land it follows the ground, and
  // high up it stands straight over the place, so that a tower does not lean.
  private over({ x, z }: Place, angle: number, r: number, h: number): Seen {
    const deep = z + r * Math.sin(angle);
    const seen = this.see({ x: x + r * Math.cos(angle), z: deep, h });
    seen.x -= x * (seen.px - ARENA_VIEW.focus / z) * smooth((3 * h) / this.sky);
    return seen;
  }

  // How much of what stands on the land is shown there. It is left out where it would
  // stand between the eye and the one that is hit.
  clearOf({ px }: Seen): number {
    const most = Math.max(190, (1.7 * ARENA_VIEW.focus) / this.to.z);
    return smooth((most - px) / (0.35 * most));
  }

  // How far along the way a place is that lies this share of the way on the screen.
  even(s: number): number {
    const [a, b] = [this.from.z, this.to.z];
    return (1 / ((1 - s) / a + s / b) - a) / (b - a);
  }

  // A place on the way from the attacker to the one that is hit, on a bow this high.
  way(t: number, bow = 0.25): Place {
    const { from, to } = this;
    return { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t, h: from.h + (to.h - from.h) * t + 4 * t * (1 - t) * bow };
  }

  // A ring that lies flat around a place, or an arc of it.
  ring(pen: Pen, place: Place, r: number, width: number, alpha: number, tint = this.light, from = 0, to = 2 * Math.PI) {
    if (alpha <= 0.01 || r <= 0) return;
    const { z, h } = place;
    // At the height of the eye a ring is seen from its side, as one line. It thins out
    // at its two ends there, where it turns.
    const open = (Math.abs(1 - h) * r) / Math.max(0.7, z - r);
    const flat = smooth(1.3 - open / (2 * width));
    pen.line(Math.max(10, Math.round(((32 + 14 * Math.min(4, r)) * Math.abs(to - from)) / (2 * Math.PI))), (t, dot) => {
      const angle = from + (to - from) * t;
      const seen = this.over(place, angle, r, h);
      const turn = 1 - flat * Math.cos(angle) ** 4;
      dot.x = seen.x;
      dot.y = seen.y;
      dot.w = Math.min(24, width * seen.px) * (0.25 + 0.75 * turn);
      dot.a = alpha * turn * clamp01((z + r * Math.sin(angle) - 0.7) / 0.4);
      dot.tint = tint;
    });
  }

  // The same around the one that is hit, with the radius in units and the height as
  // a share of the way up.
  hoop(pen: Pen, r: number, up: number, width: number, alpha: number, tint = this.light, from = 0, to = 2 * Math.PI) {
    this.ring(pen, { x: this.to.x, z: this.to.z, h: up * this.sky }, r * this.unit, width * this.unit, alpha, tint, from, to);
  }

  // A small flat ring around a point of the screen, its half width in pixels.
  hoopAt(pen: Pen, { x, y }: { x: number; y: number }, half: number, alpha: number, tint = this.light) {
    pen.line(Math.round(24 + Math.min(40, half / 6)), (t, dot) => Object.assign(dot, { x: x + half * Math.cos(2 * Math.PI * t), y: y + 0.3 * half * Math.sin(2 * Math.PI * t), w: Math.min(11, 0.13 * half), a: alpha, tint }));
  }

  // A shaft of light from the foot of the one that is hit up into the sky.
  beam(pen: Pen, width: number, alpha: number, top = 1, tint = this.light) {
    if (alpha <= 0.01) return;
    const px = this.around(0, 0, 0).px * this.unit;
    pen.line(6, (t, dot) => {
      dot.x = this.end.x;
      dot.y = this.foot + (WIDE.top - 20 - this.foot) * t * top;
      dot.w = width * px * (1 + 0.5 * (1 - t) ** 3);
      dot.a = alpha * Math.min(1, 9 * t + 0.35) * (1 - t ** 3);
      dot.tint = tint;
    });
  }

  clear() {
    for (const f of this.fronts) f.clear();
    this.low.clear();
    this.high.clear();
  }

  show() {
    this.low.show();
    this.high.show();
  }

  destroy() {
    for (const part of this.parts) part.destroy();
  }

  private get inFront(): Stage {
    return {
      scene: this.scene,
      onLand: (obj) => {
        fxPlace(obj as unknown as Phaser.GameObjects.Image, 60, 0, Phaser.BlendModes.NORMAL);
        return obj;
      },
    };
  }
}

// The place of a crystal: over the land at its foot.
function over(p: { x: number; y: number }): Place {
  const spot = onGround(p.x, p.y + GROUND_DROP);
  return { ...spot, h: 1 - ((p.y - ARENA_VIEW.horizon) * spot.z) / ARENA_VIEW.focus };
}

// How far a stretch of `ms` that begins at `at` has come, from 0 to 1.
export const part = (now: number, at: number, ms: number) => clamp01((now - at) / ms);
// Comes and goes once as t runs from 0 to 1.
export const swell = (t: number) => (t <= 0 || t >= 1 ? 0 : Math.sin(Math.PI * t));

const HOME_MS = 700;

export function perform(form: Form, shape: AttackShape, stage: Stage, cast: Cast) {
  const { scene } = stage;
  const { level, onImpact, onComplete } = cast;
  const { gather, strike, fallout, ember = 700, power = 1, waves = { land: 5 }, breaks, song } = form;
  const kit = new Kit(stage, cast, form);
  const { hits, light, end, start } = kit;
  const last = hits[level];
  // The turn goes on here, with the camera at rest and only the land still lit.
  const free = last + fallout;
  music.duck(free);

  const arena = kit.keep(new LitArena(stage, light, 2));
  const land = waves.land ? kit.waves('ground', level + waves.land) : null;
  const sky = waves.sky ? kit.waves('sky', level + waves.sky) : null;
  const broken = breaks && kit.keep(new Wrecks(scene, BREAKS[breaks], hits, { color: light, x: end.x, y: kit.foot, size: 1.65 * kit.unit ** 0.5, onGround: stage.onLand }, WIDE));
  const pool = kit.image(FX_TEX.glow, 59, light);
  const halo = kit.image(FX_TEX.glow, 60, light);
  const core = kit.image(FX_TEX.glow, 61);
  const flare = kit.image(FX_TEX.flare, 61);
  const rays = kit.image(FX_TEX.rays, 60, light);
  const draw = form.compose(kit);

  const way = form.camera?.(kit) ?? [
    [0, start.x - 10, start.y - 40, 1.35, gather * 0.9],
    [gather, end.x - 50, end.y + 40, 1.1, strike - gather],
  ];
  playGatherSong(song, strike);
  const cue = quantumCue(shape, strike);

  let done = false;
  timeline(
    scene,
    free + ember,
    [
      ...way.map(([at, x, y, zoom, ms]): [number, () => void] => [at, () => moveCamera(scene, x, y, zoom, ms, at ? 'Sine.easeIn' : 'Sine.easeInOut')]),
      ...cue.beats,
      ...hits.map((at, i): [number, () => void] => [
        at,
        () => {
          playStrikeSong(song, i, i === level, fallout);
          cue.land(1 + 0.15 * i);
          if (i === 0) moveCamera(scene, farX(end), FIELD_H / 2 - 82, FAR_ZOOM, 600 + 0.7 * (last - at), 'Cubic.easeOut');
          if (i < level) return;
          onImpact();
          if (power > 1 && !breaks) scene.cameras.main.shake(260 * power, 0.004 * power, true);
        },
      ]),
      [free - HOME_MS * Math.max(1, 0.8 * power), () => returnCamera(scene, HOME_MS * Math.max(1, 0.8 * power))],
      [
        free,
        () => {
          done = true;
          onComplete();
        },
      ],
    ],
    (now) => {
      kit.clear();
      const [since, after] = [now - strike, now - last];
      const fading = after < 0 ? 1 : smooth((fallout - 250 - after) / Math.min(1300, fallout * 0.5));
      let [flash, glow] = [0, 0];
      hits.forEach((hit, i) => {
        const past = now - hit;
        if (past < 0) return;
        const size = (1 + 0.18 * i) * (i === level ? 1 : 0.75);
        flash = Math.max(flash, Math.pow(clamp01(1 - past / (380 + 120 * power)), 2) * size);
        glow = Math.max(glow, size * Math.exp(-past / (600 + 300 * power)));
        // The waves outlast the turn, and are thin by then.
        const gone = past / (fallout + ember - 100);
        if (gone >= 1) return;
        const [r, alpha] = [0.2 + (6.4 + i) * outQuad(gone), 0.95 * Math.pow(1 - gone, 1.1)];
        // The last strike sends a whole train, and those before it one crest.
        const crests = (all: number) => (i === level ? all : 1);
        land?.train(r, crests(waves.land!), alpha);
        sky?.train(r, crests(waves.sky!), 0.85 * alpha * fading);
      });
      const gathered = clamp01(now / gather);
      const flown = clamp01((now - gather) / (strike - gather));
      if (!done) {
        const bright = clamp01(flash) * (0.7 + 0.15 * power);
        const wide = kit.unit ** 0.4 * (0.8 + 0.2 * power);
        placeAt(halo, end.x, end.y + 6, (120 + 330 * flash) * wide, 0.6 * bright);
        placeAt(core, end.x, end.y + 6, (40 + 130 * flash) * wide, bright);
        placeAt(flare, end.x, end.y + 6, (120 + 330 * flash) * wide, bright);
        placeAt(rays, end.x, end.y + 6, (900 - 200 * flash) * wide, 0.5 * bright);
        rays.setAngle(now * 0.016);
        layFlat(pool, end.x, kit.foot, (320 + 260 * glow) * wide, since < 0 ? 0 : 0.5 * clamp01(glow) * fading);
      }
      broken?.draw(now, smooth((free + ember - now) / 1500));
      draw({ now, gathered, flown, since, after, fading, flash, glow });
      kit.show();
      const lit = since < 0 ? 0.22 * smooth(gathered) + 0.12 * flown : clamp01(0.28 * glow + 0.62 * smooth(since / 220)) * smooth((free + ember - now) / (fallout + ember - 300));
      arena.set(end.x, now, lit * (0.72 + 0.14 * power));
    },
    () => kit.destroy()
  );
}
