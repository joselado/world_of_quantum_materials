import Phaser from 'phaser';
import { fxCounter, fxDelayedCall, fxPlace } from './attackFx';
import { GROUND_ASPECT } from './attackShapes';
import { blend, darken } from './colors';
import { BILLOW_FRAMES, ensureGroundTextures, FX_TEX, ROCK_FRAMES, ROCK_PX, type CrackPattern } from './fxTextures';

// What an Ultimate does to the ground it strikes: the light goes out of the land
// for a held breath, the floor splits with light in the cracks, slabs of it are
// thrown up and come down again, a wall of dust runs outward, and a column of
// smoke stands over a crater that cools.
//
// Everything is made hidden while the attack still gathers (the constructor), so
// the frame of the hit only places pictures. Nothing here is a particle emitter:
// each piece has a path of its own, worked out from the time alone, so the whole
// wreck stands still with the field when a hit holds it (BattleScene.holdTheHit).
// Its pieces share a few textures, so they are a few draw calls.

export interface Break {
  cracks: CrackPattern;
  // Half the width of the cracked ground, and of the crater in it, in pixels.
  reach: number;
  crater?: number;
  // How many slabs, how far out from the middle they lie, how fast they go outward
  // and up (pixels a second), and how fast around it.
  rocks: number;
  from: number;
  out: number;
  up: number;
  swirl?: number;
  // The slabs leave the ground before the hit and hang around the target.
  lifted?: boolean;
  // Puffs in the column of smoke and in the wall of dust. None in the clear air of
  // an ultraquantum attack.
  column?: number;
  wall?: number;
  // The kick of the camera, in pixels at first and how long it dies away, and how
  // white the flash is.
  kick: [px: number, ms: number];
  flash: number;
}

export const BREAKS = {
  // It strikes one point: a crater, stone thrown up out of it, and a column of smoke.
  meteor: { cracks: 'star', reach: 330, crater: 118, rocks: 20, from: 34, out: 210, up: 620, column: 24, wall: 24, kick: [24, 620], flash: 0.62 },
  // It pulls the ground up and then blows it away to all sides.
  nova: { cracks: 'rings', reach: 350, crater: 0, rocks: 24, from: 190, out: 520, up: 190, lifted: true, wall: 26, kick: [22, 700], flash: 0.62 },
  // The whole land gives way along a few long chasms, and slabs of it stand up.
  cataclysm: { cracks: 'chasms', reach: 470, crater: 84, rocks: 24, from: 230, out: 70, up: 640, kick: [24, 900], flash: 0.7 },
  // It turns the ground with it.
  maelstrom: { cracks: 'spiral', reach: 270, rocks: 14, from: 120, out: 120, up: 380, swirl: 330, kick: [10, 340], flash: 0.22 },
  // Three cuts through the ground.
  weave: { cracks: 'cuts', reach: 360, rocks: 16, from: 150, out: 130, up: 430, kick: [9, 280], flash: 0.22 },
} satisfies Record<string, Break>;

const GRAVITY = 1250;
const FLASH_MS = 50;
const WARM_FRAMES = 8;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v: number) => clamp01(v) ** 2 * (3 - 2 * clamp01(v));
const outCubic = (v: number) => 1 - (1 - clamp01(v)) ** 3;

// Whoever asks the system for less motion gets a weaker flash and hardly a shake.
const CALM = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

interface Rock {
  img: Phaser.GameObjects.Image;
  // Where it lies, across and toward the eye, and how high it hangs before the hit.
  x: number;
  z: number;
  lift: number;
  vx: number;
  vz: number;
  up: number;
  size: number;
  spin: number;
  angle: number;
  // When it first comes down, and when it has bounced and lies still.
  lands: number;
  rests: number;
}
interface Puff {
  img: Phaser.GameObjects.Image;
  a: number;
  b: number;
  c: number;
  born: number;
}

export interface WreckPlace {
  color: number;
  // The foot of the one that is hit, on the screen.
  x: number;
  y: number;
  size?: number;
  depthOffset?: number;
  // Lays a piece on the land under the crystals (fxGround, or a Stage's onLand).
  onGround: (obj: Phaser.GameObjects.Image) => Phaser.GameObjects.Image;
  // Less of it, for a strike that is followed by a greater one.
  early?: boolean;
  // Neither smoke nor dust, for an ultraquantum attack, whose air stays clear.
  clear?: boolean;
}

export class Wreck {
  private readonly veil: Phaser.GameObjects.Image;
  private readonly crater?: Phaser.GameObjects.Image;
  private readonly dark: Phaser.GameObjects.Image[];
  private readonly lit: Phaser.GameObjects.Image;
  private readonly bed: Phaser.GameObjects.Image;
  private readonly flash: Phaser.GameObjects.Image;
  private readonly rocks: Rock[];
  private readonly column: Puff[];
  private readonly wall: Puff[];
  private readonly parts: Phaser.GameObjects.Image[] = [];
  private readonly hot: number;
  private readonly smoke: number;
  private readonly dust: number;
  private readonly size: number;
  private readonly x: number;
  private readonly y: number;
  private last = 0;
  private drawn = 0;

  constructor(private readonly scene: Phaser.Scene, private readonly kind: Break, private readonly place: WreckPlace) {
    ensureGroundTextures(scene);
    const { color, x, y, size = 1, depthOffset = 0, onGround, early = false, clear = false } = place;
    [this.x, this.y, this.size] = [x, y, size];
    this.hot = blend(color, 0xffffff, 0.6);
    this.smoke = blend(darken(color, 55), 0x2a2830, 0.62);
    this.dust = blend(color, 0xb9b0a8, 0.62);
    const share = early ? 0.35 : 1;
    const make = (key: string, tint: number, blendMode: Phaser.BlendModes, on: number | 'ground', frame?: string) => {
      const img = scene.add.image(-9999, -9999, key, frame).setTint(tint).setAlpha(0).setBlendMode(blendMode);
      this.parts.push(img);
      return on === 'ground' ? onGround(img) : fxPlace(img, on, depthOffset, blendMode);
    };
    const { NORMAL, ADD } = Phaser.BlendModes;
    const cam = scene.cameras.main;
    this.veil = make('__WHITE', darken(color, 92), NORMAL, 'ground').setPosition(x, y).setDisplaySize((3 * cam.width) / Math.min(1, cam.zoom), (3 * cam.height) / Math.min(1, cam.zoom));
    if (kind.crater && !early) this.crater = make(FX_TEX.crater, blend(color, 0xc9c0b8, 0.6), NORMAL, 'ground');
    this.dark = [0, 1].map(() => make(FX_TEX[kind.cracks], 0x0c0a12, NORMAL, 'ground', '0'));
    this.bed = make(FX_TEX.glow, color, ADD, 'ground');
    this.lit = make(FX_TEX[kind.cracks], this.hot, ADD, 'ground', '1');
    const puffs = (n: number, on: (i: number) => number | 'ground', of: (i: number) => Omit<Puff, 'img'>) =>
      Array.from({ length: Math.round(n * share) }, (_, i) => ({ img: make(FX_TEX.billow, this.dust, NORMAL, on(i), String(i % BILLOW_FRAMES)), ...of(i) }));
    const turn = 2 * Math.PI;
    // The far half of the wall runs behind the crystals and the near half before them.
    const wallAt = (i: number) => ((i + 0.5) / Math.round((kind.wall ?? 0) * share)) * turn;
    this.wall = puffs(clear ? 0 : kind.wall ?? 0, (i) => (Math.sin(wallAt(i)) < 0.2 ? 'ground' : 59), (i) => ({ a: wallAt(i) + 0.12 * Math.random(), b: 0.82 + 0.36 * Math.random(), c: 0.8 + 0.5 * Math.random(), born: 0 }));
    // The first ones go highest and make its head, the later ones its stem.
    this.column = puffs(early || clear ? 0 : kind.column ?? 0, () => 'ground', (i) => {
      const head = i < (kind.column ?? 0) * 0.42;
      return { a: (Math.random() - 0.5) * (head ? 150 : 46), b: head ? 165 + 75 * Math.random() : 30 + 130 * Math.random(), c: head ? 58 + 24 * Math.random() : 34 + 18 * Math.random(), born: head ? 0 : 26 * (i - 8) };
    });
    this.rocks = Array.from({ length: Math.round(kind.rocks * share) }, (_, i) => this.makeRock(i, make));
    this.flash = make('__WHITE', this.hot, ADD, 61).setPosition(x, y).setDisplaySize(this.veil.displayWidth, this.veil.displayHeight);
  }

  private makeRock(i: number, make: (key: string, tint: number, blendMode: Phaser.BlendModes, on: number | 'ground', frame?: string) => Phaser.GameObjects.Image): Rock {
    const { kind, size } = this;
    const { color } = this.place;
    const angle = (i * 2.39996 + 0.5 * Math.random()) % (2 * Math.PI);
    const far = kind.from * (0.35 + 0.65 * Math.sqrt(Math.random())) * size;
    const big = i % 5 === 0;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const pace = 0.45 + 0.9 * Math.random();
    const swirl = (kind.swirl ?? 0) * (0.6 + 0.6 * Math.random());
    const up = kind.up * (0.45 + 0.65 * Math.random()) * (big ? 0.8 : 1) * Math.sqrt(size);
    const lift = kind.lifted ? (50 + 150 * Math.random()) * Math.sqrt(size) : 0;
    const lands = (up + Math.sqrt(up * up + 2 * GRAVITY * lift)) / GRAVITY;
    const stone = blend(blend(color, 0xffffff, 0.25), 0x8f8a92, 0.55 + 0.25 * Math.random());
    return {
      img: make(FX_TEX.rock, stone, Phaser.BlendModes.NORMAL, sin > 0.1 ? 60 : 'ground', String(i % ROCK_FRAMES)),
      x: cos * far,
      z: sin * far,
      lift,
      vx: (cos * kind.out * pace - sin * swirl) * size,
      vz: (sin * kind.out * pace + cos * swirl) * size,
      up,
      size: ((big ? 34 : 9) + 12 * Math.random()) * Math.sqrt(size),
      spin: (Math.random() - 0.5) * (big ? 300 : 900),
      angle: 360 * Math.random(),
      lands,
      rests: lands + 0.36 * lands,
    };
  }

  private rockAt(rock: Rock, s: number, held: number, alpha: number) {
    const { x, z, lift, vx, vz, up, lands, rests } = rock;
    // Out of the air it hits the ground, jumps once more and lies still.
    const flown = Math.min(s, lands) + 0.4 * Math.max(0, Math.min(s, rests) - lands);
    const back = s - lands;
    const jump = 0.18 * GRAVITY * lands;
    const h = s <= 0 ? lift * held : s < lands ? lift + up * s - 0.5 * GRAVITY * s * s : s < rests ? Math.max(0, jump * back - 0.5 * GRAVITY * back * back) : 0;
    const [px, pz] = [x + vx * flown, z + vz * flown];
    const near = 1 + Phaser.Math.Clamp(pz / 420, -0.4, 1.1);
    const wide = (rock.size * near) / ROCK_PX;
    rock.img
      .setPosition(this.x + px, this.y + pz * GROUND_ASPECT - h - 0.2 * rock.size * near)
      .setScale(wide)
      .setAngle(rock.angle + rock.spin * flown * 0.9)
      .setAlpha(alpha);
  }

  // The moment before: `held` runs from 0 to 1, the light goes out of the land, and
  // what is lifted hangs in the air and trembles.
  hold(held: number) {
    // Its first frames are drawn once ahead, too faint to be seen: the first draw of
    // a picture costs more than the later ones, and the hit has no time for it.
    if (held <= 0 && this.drawn < WARM_FRAMES) {
      this.drawn++;
      this.draw(this.drawn * 30);
      const over = this.drawn === WARM_FRAMES;
      for (const part of this.parts) part.setAlpha(over ? 0 : 0.003);
      return;
    }
    this.veil.setAlpha(0.62 * smooth(held));
    if (!this.kind.lifted) return;
    const up = smooth(held);
    for (const rock of this.rocks) {
      rock.angle += 0.25 * up;
      this.rockAt(rock, 0, up + 0.03 * Math.sin(this.scene.time.now / 23 + rock.angle), clamp01(held * 4));
    }
  }

  // The hit: one short flash, and then what stands while the field is held, the land
  // dark and the cracks alight. The flash goes by the clock and not by the tweens,
  // which the hold stops, so it is over before the ground flies. `room` is what the
  // camera may show, and without it the camera keeps still.
  strike(room?: { x0: number; x1: number }) {
    const { early, depthOffset = 0 } = this.place;
    const [px, ms] = this.kind.kick;
    this.draw(0);
    this.flash.setAlpha(Math.min(this.kind.flash, CALM ? 0.15 : early || depthOffset ? 0.24 : 1));
    fxDelayedCall(this.scene, depthOffset, FLASH_MS, () => this.flash.setAlpha(0));
    if (room) kick(this.scene, early ? 0.4 * px : px, early ? 0.4 * ms : ms, room);
  }

  // The wreck at `ms` after the hit.
  draw(ms: number, fade = 1) {
    const { kind, size, x, y } = this;
    this.last = ms;
    this.veil.setAlpha((this.place.early ? 0.3 : 0.7) * (1 - smooth((ms - 30) / 420)));
    const open = 0.42 + 0.58 * outCubic(ms / 210);
    const wide = 2 * kind.reach * size;
    const flat = (img: Phaser.GameObjects.Image, w: number, alpha: number) => img.setPosition(x, y).setDisplaySize(w, w * GROUND_ASPECT).setAlpha(alpha * fade);
      this.dark.forEach((dark, i) => flat(dark, wide * open, 0.8).setPosition(x + (i ? 2 : -2), y + (i ? 1.2 : -1.8)));
    // It cools from white through the colour of the move, and what stays is a dark
    // split with an ember in it.
    const cold = clamp01(ms / 1500);
    this.lit.setTint(blend(this.hot, darken(this.place.color, 30), cold));
    flat(this.lit, wide * open, (0.1 + 0.9 * Math.exp(-ms / 560)) * (0.93 + 0.07 * Math.sin(ms / 60)));
    flat(this.bed, wide * open * 0.95, 0.75 * Math.exp(-ms / 700) + 0.1 * (1 - clamp01(ms / 3000)));
    if (this.crater) flat(this.crater, 2 * kind.crater! * size * (0.7 + 0.3 * outCubic(ms / 160)), clamp01(0.4 + ms / 60));
    for (const rock of this.rocks) this.rockAt(rock, ms / 1000, 1, fade);
    this.drawWall(ms);
    this.drawColumn(ms);
  }

  // A blast wave's pace, the two-fifths power of time: it leaps out and slows.
  private drawWall(ms: number) {
    const t = ms / 1250;
    for (const { img, a, b, c } of this.wall) {
      if (t <= 0 || t >= 1) {
        img.setAlpha(0);
        continue;
      }
      const r = 330 * this.size * b * t ** 0.4;
      const near = 1 + 0.4 * Math.sin(a);
      const wide = (26 + 62 * t ** 0.6) * c * near * Math.sqrt(this.size);
      img
        .setPosition(this.x + Math.cos(a) * r, this.y + Math.sin(a) * r * GROUND_ASPECT - 0.3 * wide)
        .setDisplaySize(wide * 1.25, wide)
        .setAngle(Math.cos(a) * 160 * t)
        .setAlpha(0.8 * (1 - t) ** 1.1 * clamp01(ms / 45));
    }
  }

  private drawColumn(ms: number) {
    for (const { img, a, b, c, born } of this.column) {
      const age = ms - Math.max(0, born);
      const t = age / 2350;
      if (t <= 0 || t >= 1) {
        img.setAlpha(0);
        continue;
      }
      // Thrown up, held by the air, and then it only drifts on.
      const up = (1 - Math.exp(-age / 210)) * b + 26 * t;
      const wide = 2 * c * (0.42 + 0.58 * (1 - Math.exp(-age / 300)) + 0.22 * t) * this.size;
      const aside = a * (0.35 + 0.65 * (1 - Math.exp(-age / 380)));
      img
        .setPosition(this.x + aside * this.size, this.y - (up + 0.24 * c) * this.size)
        .setDisplaySize(wide, wide)
        .setAngle(a * (1.2 - 0.5 * t) + 30 * t * Math.sign(a))
        .setTint(age < 90 ? this.hot : age < 330 ? blend(this.hot, this.place.color, (age - 90) / 240) : blend(this.place.color, this.smoke, clamp01((age - 330) / 480)))
        .setAlpha(0.95 * clamp01(age / 30) * (1 - smooth((t - 0.42) / 0.58)));
    }
  }

  // The ground goes on cooling after the attack has ended and the turn has gone on.
  // On a panel's stage the next loop begins there instead.
  linger(ms = 2600) {
    if (this.place.depthOffset) return this.destroy();
    const from = this.last;
    fxCounter(this.scene, this.place.depthOffset ?? 0, {
      from: 0,
      to: ms,
      duration: ms,
      onUpdate: (tw) => {
        const now = tw.getValue() ?? ms;
        this.draw(from + now, 1 - smooth(now / ms));
      },
      onComplete: () => this.destroy(),
    });
  }

  destroy() {
    for (const part of this.parts) part.destroy();
  }
}

// A hard kick of the arena camera that dies away at once, `px` pixels at first. It
// never shows what lies past `seen`, which is as far as the arena is painted.
export function kick(scene: Phaser.Scene, px: number, ms: number, seen: { x0: number; x1: number }) {
  const cam = scene.cameras.main;
  const { x, right } = cam.worldView;
  const room = Math.max(0, Math.min(x - seen.x0, seen.x1 - right));
  const hard = (Math.min(px, room) * (CALM ? 0.25 : 1)) / cam.width;
  cam.shake(ms, hard, true, (_cam: Phaser.Cameras.Scene2D.Camera, t: number) => cam.shakeEffect.intensity.set(hard * (1 - t) ** 2));
}

// The wrecks of a cascade in one place, a strike at each of `hits` (milliseconds of
// the attack's own time), every one larger than the last. For the ultraquantum
// attacks, which place all they draw from that time.
export class Wrecks {
  private readonly wrecks: Wreck[];
  private struck = 0;

  constructor(scene: Phaser.Scene, kind: Break, private readonly hits: number[], place: Omit<WreckPlace, 'early' | 'clear'>, private readonly room: { x0: number; x1: number }) {
    const { size = 1 } = place;
    this.wrecks = hits.map((_, i) => new Wreck(scene, kind, { ...place, size: size * (1 + 0.12 * i), early: i < hits.length - 1, clear: true }));
  }

  draw(now: number, fade = 1) {
    this.wrecks.forEach((wreck, i) => {
      const past = now - this.hits[i];
      if (past < 0) return wreck.hold(i ? 0 : 1 + past / 520);
      if (this.struck === i) {
        this.struck++;
        wreck.strike(this.room);
      }
      wreck.draw(past, fade);
    });
  }

  destroy() {
    for (const wreck of this.wrecks) wreck.destroy();
  }
}
