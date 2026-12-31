import Phaser from 'phaser';
import { music } from '../audio/music';
import { fxImage, fxPlace } from '../art/attackFx';
import { layFlat, placeAt } from '../art/attackAnalytics';
import { GROUND_DROP } from '../art/attackShapes';
import { ensureFxTextures, FX_TEX } from '../art/fxTextures';
import { BREAKS, Wrecks } from '../art/wreck';
import { FIELD_H } from '../scenes/battle/hud';
import { LitArena, clamp01, farX, outQuad, smooth, timeline, type Cast, type Stage } from './attacks';
import { FAR_ZOOM, WIDE, moveCamera, returnCamera } from './camera';
import { ARENA_VIEW, FAR_HALF, Fronts, NEAR_HALF, onGround } from './fronts';
import { playClosingSfx, playMeetingSfx, playWhirlSfx, quantumCue } from './sound';
import { Whirlpool } from './swirl';
import { lightOf } from './whirl';

// Maelstrom. The light of the whole land begins to turn, wide and flat, from the
// horizon to the eye, and the sky turns with it. It winds up, and rings of waves
// that interfere close in on the crystal from all sides, each behind a curtain of
// light. A level of Feynman adds a ring, wider and faster than the one before.
// With the last one the whirl itself runs in to one point, and from there a wave
// goes out over the land and the sky, and the whirl unwinds.
const NEAR_MS = 1000;
const FIRST = 3000;
// From one ring to the next, and how long each is on its way.
const NEXT_MS = [560, 480, 420];
const CLOSING_MS = [1500, 1300, 1120, 980];
const FALLOUT_MS = 3000;
const HOME_MS = 1100;
const RIM = 9;

export function playMaelstrom(stage: Stage, { from, to, color, level, onImpact, onComplete }: Cast) {
  const { scene } = stage;
  ensureFxTextures(scene);
  const light = lightOf(color);
  const landings: number[] = [];
  for (let i = 0; i <= level; i++) landings.push(i ? landings[i - 1] + NEXT_MS[i - 1] : FIRST);
  const last = landings[level];
  const total = last + FALLOUT_MS;
  music.duck(total);

  const origin = { x: from.x, y: from.y };
  const foot = to.y + GROUND_DROP;
  const [here, there] = [onGround(to.x, foot), onGround(origin.x, origin.y + GROUND_DROP)];
  const arena = new LitArena(stage, light);
  const winding = { arms: 5, wind: 1.7, eye: 0.09, rim: RIM, columns: 96, rows: 22, view: { ...ARENA_VIEW, near: 1.9 } };
  const above = new Whirlpool(stage, here, { ...winding, plane: 'sky', columns: 64, rows: 16 });
  const whirl = new Whirlpool(stage, here, winding);
  const overSky = new Fronts(stage, light, 8, here, there, 'sky');
  const overLand = new Fronts(stage, light, 16, here, there, 'ground');
  // The curtains pass behind the crystal and before it.
  const behind = new Fronts(stage, light, 3, here, there, 'curtain');
  const inFront = <T extends Phaser.GameObjects.GameObject>(obj: T): T => {
    fxPlace(obj as unknown as Phaser.GameObjects.Image, 60, 0, Phaser.BlendModes.NORMAL);
    return obj;
  };
  const before = new Fronts({ scene, onLand: inFront }, light, 3, here, there, 'curtain');

  const image = (key: string, depth: number, tint = 0xffffff) => fxImage(scene, depth, 0, key).setTint(tint).setAlpha(0);
  const pool = image(FX_TEX.glow, 59, light);
  const halo = image(FX_TEX.glow, 60, light);
  const core = image(FX_TEX.glow, 61);
  const flare = image(FX_TEX.flare, 61);
  const rays = image(FX_TEX.rays, 60, light);

  const broken = new Wrecks(scene, BREAKS.maelstrom, landings, { color: light, x: to.x, y: foot, size: 1.4, onGround: stage.onLand }, WIDE);

  moveCamera(scene, to.x - 30, to.y + 60, 1.25, NEAR_MS * 0.9);
  playWhirlSfx(last);
  const cue = quantumCue('maelstrom', FIRST);

  timeline(
    scene,
    total,
    [
      [NEAR_MS, () => moveCamera(scene, farX(to), FIELD_H / 2 - 30, 0.62, 1500)],
      ...landings.map((at): [number, () => void] => [at - 700, () => playClosingSfx(700)]),
      ...cue.beats,
      ...landings.map((at, i): [number, () => void] => [
        at,
        () => {
          playMeetingSfx(i);
          cue.land(1 + 0.15 * i);
          if (i === 0) moveCamera(scene, farX(to), FIELD_H / 2 - 45, FAR_ZOOM, 900 + (last - at), 'Cubic.easeOut');
          if (i < level) return;
          onImpact();
        },
      ]),
      [total - HOME_MS, () => returnCamera(scene, HOME_MS)],
    ],
    (now) => {
      for (const f of [overLand, overSky, behind, before]) f.clear();
      const after = now - last;
      const fading = after < 0 ? 1 : smooth((FALLOUT_MS - 500 - after) / 1900);
      const wound = now / last;

      // The whirl. Its light comes in from the rim while it winds up, runs in to one
      // point with the last ring, and opens again as it unwinds.
      const inner = RIM * Math.pow(1 - smooth(now / 1700), 1.6);
      const shut = smooth((now - last + 520) / 520);
      const outer = after < 0 ? RIM * (1.05 - shut) : 0.3 + (RIM - 0.3) * outQuad(clamp01(after / 1500));
      const speed = after < 0 ? 2.2 * wound + 7.5 * wound * wound * wound * (1 + 0.25 * level) : 0;
      const turn = after < 0 ? speed : 2.2 + 7.5 * (1 + 0.25 * level) + 2.6 * outQuad(clamp01(after / FALLOUT_MS));
      const run = after < 0 ? 0.6 * wound + 1.5 * wound * wound : 2.1 - 1.1 * outQuad(clamp01(after / FALLOUT_MS));
      const strength = after < 0 ? 0.62 + 0.3 * wound : 0.85 * fading;
      const lit = (r: number) => strength * smooth((r - inner + 0.8) / 1.6) * smooth((outer + 0.25 - r) / (0.25 * outer + 0.2)) * (after < 0 ? 1 : 0.45 + 0.55 * Math.exp(-(((r - outer) / 2.2) ** 2)));
      const white = (r: number) => 0.06 + 0.8 * Math.exp(-r / (0.5 + 0.7 * wound)) * wound;
      whirl.draw(turn, run, light, lit, white, 0.5 + 0.4 * wound);
      above.draw(turn, run, light, (r) => 0.62 * lit(r), white, 0.4);

      let [flash, glow] = [0, 0.75 * smooth(now / 2200)];
      landings.forEach((hit, i) => {
        // The ring on its way in, a train of crests with the tallest in front.
        const t = (now - hit + CLOSING_MS[i]) / CLOSING_MS[i];
        const size = 1 + 0.25 * i;
        if (t > 0 && t < 1) {
          const r = 0.05 + (6.2 + 1.3 * i) * (1 - Math.pow(t, 1.5));
          const seen = smooth(t / 0.25);
          for (let k = 0; k < 3; k++) overLand.add(r + 0.62 * k * (0.4 + 0.6 * (1 - t)), 0.5 * (0.35 + 0.65 * (1 - t)), seen * [1, 0.55, 0.28][k]);
          overSky.add(r, 0.6 * (0.35 + 0.65 * (1 - t)), 0.7 * seen);
          const high = (0.45 + 0.5 * t) * size;
          behind.add(r, high, 0.9 * seen, FAR_HALF);
          before.add(r, high, 0.75 * seen, NEAR_HALF);
        }
        const since = now - hit;
        if (since < 0) return;
        const glorious = i === level;
        flash = Math.max(flash, Math.pow(clamp01(1 - since / (glorious ? 620 : 340)), 2) * (glorious ? 1.25 : size * 0.7));
        glow = Math.max(glow, size * Math.exp(-since / 900));
      });
      // The answer of the land: one wide train of waves, with a crown of light as
      // its front.
      if (after >= 0) {
        const t = after / (FALLOUT_MS - 400);
        if (t < 1) {
          const r = 0.2 + 7.6 * outQuad(t);
          overLand.train(r, 6, 0.95 * Math.pow(1 - t, 0.9));
          overSky.train(r, 4, 0.8 * Math.pow(1 - t, 0.9));
          const crown = 1.25 * smooth(after / 240);
          behind.add(r + 0.3, crown, Math.pow(1 - t, 0.8), FAR_HALF);
          before.add(r + 0.3, crown, 0.8 * Math.pow(1 - t, 0.8), NEAR_HALF);
        }
      }

      broken.draw(now, fading);
      const gathered = after < 0 ? smooth((now - 1200) / (last - 1200)) : 0;
      const ember = after < 0 ? 0 : Math.exp(-after / 900) * fading;
      layFlat(pool, to.x, foot, 260 + 420 * Math.max(flash, 0.4 * gathered), clamp01(0.4 * gathered + 0.6 * flash + 0.4 * ember));
      placeAt(halo, to.x, to.y + 14, 130 + 110 * gathered + 260 * flash, clamp01(0.4 * gathered + 0.5 * flash + 0.35 * ember));
      placeAt(core, to.x, to.y + 14, 36 + 50 * gathered + 130 * flash, clamp01(0.55 * gathered + flash));
      placeAt(flare, to.x, to.y + 14, 90 + 130 * gathered + 420 * flash, clamp01(0.4 * gathered + flash));
      placeAt(rays, to.x, to.y + 14, 1050 - 220 * flash, 0.5 * clamp01(flash));
      rays.setAngle(now * 0.014);
      arena.set(to.x, now, after < 0 ? 0.8 * clamp01(glow) : clamp01(0.2 * glow + 0.6) * fading);
    },
    () => {
      [arena, whirl, above, broken, overLand, overSky, behind, before, pool, halo, core, flare, rays].forEach((o) => o.destroy());
      onComplete();
    }
  );
}
