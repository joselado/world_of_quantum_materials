import Phaser from 'phaser';
import { fxGraphics, fxImage } from '../art/attackFx';
import { layFlat, placeAt } from '../art/attackAnalytics';
import { GROUND_DROP } from '../art/attackShapes';
import { blend } from '../art/colors';
import { ensureFxTextures, FX_TEX, shellDisplaySize } from '../art/fxTextures';
import { ARENA_HORIZON_Y } from '../scenes/battle/arenaLand';
import { FIELD_H, FIELD_W } from '../scenes/battle/hud';
import { paintRows } from '../art/paintedTexture';
import { FAR_ZOOM, moveCamera, returnCamera } from './camera';
import { Fronts, onGround } from './fronts';
import { PEN, paintPen } from './pen';
import { paintRose } from './rose';
import { SHAFT, ensureShaft } from './shaft';
import { ARMS, paintArms } from './swirl';
import { dipScore, playBreathSfx, quantumCue } from './sound';
import { lightOf } from './whirl';

// The ultraquantum form of an attack: a white core in the colour of the
// quasiparticle, waves with interference that run over the whole land, and a
// camera that comes close, goes far back and returns.
//
// Each attack is one timeline in milliseconds. A single counter runs over it and
// every part is placed from the time alone, so nothing here can get out of step
// when a hit holds the field still for an instant.

type Point = { x: number; y: number };

export interface Stage {
  scene: Phaser.Scene;
  // Lays something on the painted land, under the crystals and their shadows.
  onLand: <T extends Phaser.GameObjects.GameObject>(obj: T) => T;
  // A demonstration in a panel and no cast, so the score stays as loud as it is (sound.ts's dipScore).
  shown?: boolean;
}

export interface Cast {
  from: Point;
  to: Point;
  color: number;
  // Feynman's level. Each one adds a wave, larger than the one before.
  level: 0 | 1 | 2 | 3;
  // The strike, on the last wave.
  onImpact: () => void;
  // The camera is back at rest.
  onComplete: () => void;
}

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const smooth = (v: number) => {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
};
export const outQuad = (v: number) => 1 - (1 - v) * (1 - v);

// Runs `draw` over `total` milliseconds and each of `beats` once, at its time.
export function timeline(scene: Phaser.Scene, total: number, beats: [number, () => void][], draw: (now: number) => void, end: () => void) {
  const waiting = [...beats].sort((a, b) => a[0] - b[0]);
  const upTo = (now: number) => {
    while (waiting.length && waiting[0][0] <= now) waiting.shift()![1]();
  };
  scene.tweens.addCounter({
    from: 0,
    to: total,
    duration: total,
    onUpdate: (tw) => {
      const now = tw.getValue() ?? total;
      upTo(now);
      draw(now);
    },
    onComplete: () => {
      upTo(total);
      end();
    },
  });
}

// The sky lit by an attack: veils of its light over the horizon, like an aurora,
// and a glow that fills the rest. The land takes the same light.
const VEIL = 'uq-veil';
const [VEIL_W, VEIL_H] = [512, 128];
const paintVeil = (textures: Phaser.Textures.TextureManager) =>
  paintRows(textures, VEIL, VEIL_W, VEIL_H, 64, () => {
    const columns = Array.from({ length: VEIL_W }, (_, x) => {
      const u = (2 * Math.PI * x) / VEIL_W;
      // Folds of the curtain, and where its lower hem runs.
      const fold = 0.5 + 0.5 * Math.sin(7 * u + 1.6 * Math.sin(3 * u) + 0.8 * Math.sin(11 * u));
      const broad = 0.55 + 0.45 * Math.sin(2 * u + 0.9);
      const hem = 0.2 + 0.07 * Math.sin(3 * u + 0.6) + 0.03 * Math.sin(8 * u);
      const side = smooth(x / 60) * smooth((VEIL_W - 1 - x) / 60);
      return { hem, tall: 0.45 + 0.4 * broad, bright: 255 * side * (0.25 + 0.75 * fold * broad) };
    });
    return (data, y, at) => {
      const top = smooth((y + 0.5) / 12);
      for (const { hem, tall, bright } of columns) {
        const up = (VEIL_H - y - 0.5) / VEIL_H - hem;
        const body = up < 0 ? smooth(1 + up / 0.1) : Math.pow(Math.max(0, 1 - up / tall), 1.7);
        data[at] = data[at + 1] = data[at + 2] = 255;
        data[at + 3] = Math.round(bright * body * top);
        at += 4;
      }
    };
  });

// Paints the light of the attacks piece by piece, and true once all is there: BattleScene's
// opening is read meanwhile, so the first attack does not wait for them.
export function paintLight(textures: Phaser.Textures.TextureManager): boolean {
  if (!textures.exists(SHAFT)) ensureShaft(textures);
  else if (!textures.exists(VEIL)) paintVeil(textures);
  else if (!textures.exists(ARMS)) paintArms(textures);
  else if (!textures.exists(PEN)) paintPen(textures);
  else return paintRose(textures);
  return false;
}

export class LitArena {
  private readonly parts: Phaser.GameObjects.Image[];
  // A pale light turns everything white sooner than a deep one.
  private readonly most: number;

  // Each layer covers most of the picture, so the attacks of forms/ take two of the
  // four: the glow over all of it and one veil.
  constructor({ scene, onLand }: Stage, light: number, layers: 2 | 4 = 4) {
    while (!paintVeil(scene.textures));
    const [r, g, b] = [light >> 16, (light >> 8) & 255, light & 255];
    this.most = 1.12 - (0.68 * (0.3 * r + 0.59 * g + 0.11 * b)) / 255;
    const of = (key: string, tint: number) => onLand(fxImage(scene, 0, 0, key)).setTint(tint).setDepth(0).setAlpha(0);
    this.parts = [of(FX_TEX.glow, light), of(VEIL, light)];
    if (layers > 2) this.parts.push(of(FX_TEX.glow, light), of(VEIL, blend(light, 0x8f7bff, 0.5)).setFlipX(true));
  }

  // How strongly the attack lights them, with `x` the place it comes from.
  set(x: number, now: number, strength: number) {
    const [sky, veil, land, second] = this.parts;
    const s = clamp01(strength) * this.most;
    const middle = FIELD_W / 2;
    sky.setPosition(middle + 0.6 * (x - middle), ARENA_HORIZON_Y - 90).setDisplaySize(2900, 1300).setAlpha(0.62 * s);
    if (!land) return void veil.setPosition(middle + now * 0.012, ARENA_HORIZON_Y - 185).setDisplaySize(2100, 420).setAlpha(s);
    layFlat(land, middle + 0.4 * (x - middle), FIELD_H * 0.62, 2400, 0.5 * s);
    veil.setPosition(middle + now * 0.012, ARENA_HORIZON_Y - 185).setDisplaySize(2100, 420).setAlpha(0.75 * s);
    second.setPosition(middle - now * 0.017, ARENA_HORIZON_Y - 240).setDisplaySize(2300, 460).setAlpha(0.65 * s);
  }

  destroy() {
    this.parts.forEach((part) => part.destroy());
  }
}

// Where the camera stands for the fallout, so that the crystal that is hit is
// nearer to the middle.
export const farX = (to: Point) => FIELD_W / 2 + (to.x > FIELD_W / 2 ? 90 : 0);

// --- Higgs Oscillation ------------------------------------------------------

// The size of the order parameter is what oscillates. A ball of the condensate
// breathes about its rest size, a still white circle, and grows with every
// breath. Where it strikes, the condensate of the whole land is shaken: a dome
// rings around its rest size and calms down, and each time that it swells it
// sends a wave out over the land.
const GATHER_MS = 1150;
const FLIGHT_MS = 620;
const REPEAT_MS = 330;
const RINGING_MS = 2500;
const HOME_MS = 850;
// One breath of the ringing dome, and how fast it calms down.
const BREATH_MS = 430;
const CALM_MS = 900;

export function playHiggs(stage: Stage, { from, to, color, level, onImpact, onComplete }: Cast) {
  const { scene } = stage;
  ensureFxTextures(scene);
  const light = lightOf(color);
  const origin = { x: from.x, y: from.y };
  const strikes = Array.from({ length: level + 1 }, (_, i) => GATHER_MS + FLIGHT_MS + i * REPEAT_MS);
  const last = strikes[level];
  const total = last + RINGING_MS;
  dipScore(stage, total);

  const gather = new Fronts(stage, light, 4, onGround(origin.x, origin.y + GROUND_DROP), onGround(to.x, to.y + GROUND_DROP), 'ground');
  const spread = new Fronts(stage, light, 14, onGround(to.x, to.y + GROUND_DROP), onGround(origin.x, origin.y + GROUND_DROP), 'ground');
  const arena = new LitArena(stage, light);
  const g = fxGraphics(scene, 61, 0);
  const balls = strikes.map(() => ({
    halo: fxImage(scene, 60, 0, FX_TEX.glow).setTint(light).setAlpha(0),
    shell: fxImage(scene, 60, 0, FX_TEX.shell).setTint(light).setAlpha(0),
    body: fxImage(scene, 60, 0, FX_TEX.plasma).setTint(light).setAlpha(0),
    core: fxImage(scene, 61, 0, FX_TEX.glow).setAlpha(0),
  }));
  const dome = fxImage(scene, 60, 0, FX_TEX.shell).setTint(light).setAlpha(0);
  const flare = fxImage(scene, 61, 0, FX_TEX.flare).setAlpha(0);
  const rays = fxImage(scene, 60, 0, FX_TEX.rays).setTint(light).setAlpha(0);

  const size = (i: number) => 1 + 0.3 * i;
  // Close to the one who attacks, along with the ball, and far back.
  moveCamera(scene, origin.x - 10, origin.y - 40, 1.4, GATHER_MS * 0.85);
  playBreathSfx(GATHER_MS + FLIGHT_MS);
  const cue = quantumCue(stage, 'swell', GATHER_MS + FLIGHT_MS);

  timeline(
    scene,
    total,
    [
      [GATHER_MS, () => moveCamera(scene, to.x - 60, to.y + 40, 1.12, FLIGHT_MS, 'Sine.easeIn')],
      ...cue.beats,
      ...strikes.map((at, i): [number, () => void] => [
        at,
        () => {
          cue.land(1 + 0.15 * i);
          if (i === 0) moveCamera(scene, farX(to), FIELD_H / 2 - 50, FAR_ZOOM, 900 + (last - at), 'Cubic.easeOut');
          if (i === level) onImpact();
        },
      ]),
      [total - HOME_MS, () => returnCamera(scene, HOME_MS)],
    ],
    (now) => {
      g.clear();
      gather.clear();
      spread.clear();
      // The light of the land comes together under the attacker.
      if (now < GATHER_MS) for (let k = 0; k < 4; k++) {
        const t = (now - 160 * k) / 640;
        if (t > 0 && t < 1) gather.add(0.12 + 1.9 * (1 - t) * (1 - t), 0.2 + 0.35 * (1 - t), Math.sin(Math.PI * t));
      }
      balls.forEach((ball, i) => {
        const [out, hit] = [strikes[i] - FLIGHT_MS, strikes[i]];
        const grown = smooth(now / GATHER_MS);
        const t = clamp01((now - out) / FLIGHT_MS);
        const there = now < hit && (i === 0 || now > out);
        const p = t * t * (1.6 - 0.6 * t);
        const bow = 4 * p * (1 - p) * 46;
        const [x, y] = [origin.x + (to.x - origin.x) * p, origin.y - 26 * (1 - p) + (to.y - origin.y) * p - bow];
        // Three breaths while it gathers and two on its way.
        const rest = (12 + 20 * (i ? 1 : grown)) * size(i);
        const breath = 1 + (0.16 + 0.26 * grown) * Math.sin((now / 195) * Math.PI);
        const r = rest * breath;
        const seen = there ? (i ? 1 : smooth(now / 260)) : 0;
        placeAt(ball.halo, x, y, r * 6, 0.45 * seen);
        placeAt(ball.shell, x, y, shellDisplaySize(r * 1.5), 0.75 * seen);
        placeAt(ball.body, x, y, r * 2.5, 0.9 * seen);
        placeAt(ball.core, x, y, r * 1.5, 0.7 * seen);
        ball.body.setAngle(now * 0.09);
        if (seen) {
          g.lineStyle(1.8, 0xffffff, 0.85 * seen);
          g.strokeCircle(x, y, rest * 1.5);
        }
      });
      // After each strike the condensate rings.
      let [ringing, flash] = [0, 0];
      strikes.forEach((hit, i) => {
        const since = now - hit;
        if (since < 0) return;
        ringing = Math.max(ringing, size(i) * Math.exp(-since / CALM_MS));
        flash = Math.max(flash, Math.pow(clamp01(1 - since / 420), 2) * size(i));
        // A crest each time that it swells, and they run as one train.
        const t = since / (RINGING_MS - 250);
        if (t < 1) spread.train(0.2 + (7 + i) * outQuad(t), i === level ? 5 : 3, 0.95 * Math.pow(1 - t, 0.9));
      });
      const since = now - strikes[0];
      if (since >= 0) {
        const rest = 74 * size(level) * smooth(since / 190);
        const r = rest * (1 - 0.4 * Math.exp(-since / CALM_MS) * Math.cos((2 * Math.PI * since) / BREATH_MS));
        const fade = clamp01((RINGING_MS - HOME_MS - (now - last)) / 500);
        placeAt(dome, to.x, to.y + 6, shellDisplaySize(r), 0.75 * fade * (0.5 + 0.5 * Math.min(1, ringing)));
        g.lineStyle(2, 0xffffff, 0.55 * fade);
        g.strokeCircle(to.x, to.y + 6, rest);
        placeAt(flare, to.x, to.y, 200 + 200 * flash, 0.85 * clamp01(flash));
        placeAt(rays, to.x, to.y, 420 - 160 * flash, 0.55 * clamp01(flash));
        rays.setAngle(now * 0.02);
      }
      const glow = now < strikes[0] ? 0.2 * smooth(now / GATHER_MS) : 0.75 * smooth((now - strikes[0]) / 200) * smooth((RINGING_MS - (now - last)) / 1900) + 0.25 * ringing;
      arena.set(to.x, now, glow);
    },
    () => {
      [gather, spread, arena, g, dome, flare, rays].forEach((o) => o.destroy());
      balls.forEach((ball) => Object.values(ball).forEach((o) => o.destroy()));
      onComplete();
    }
  );
}
