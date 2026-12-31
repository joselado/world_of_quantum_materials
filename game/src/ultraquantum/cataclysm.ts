import { music } from '../audio/music';
import { fxGraphics, fxImage } from '../art/attackFx';
import { layFlat, placeAt } from '../art/attackAnalytics';
import { GROUND_DROP } from '../art/attackShapes';
import { blend } from '../art/colors';
import { ensureFxTextures, FX_TEX, shellDisplaySize } from '../art/fxTextures';
import { BREAKS, Wrecks } from '../art/wreck';
import { ARENA_HORIZON_Y } from '../scenes/battle/arenaLand';
import { FIELD_H } from '../scenes/battle/hud';
import { LitArena, clamp01, farX, outQuad, smooth, timeline, type Cast, type Stage } from './attacks';
import { FAR_ZOOM, WIDE, moveCamera, returnCamera } from './camera';
import { Fronts, onGround } from './fronts';
import { Rose } from './rose';
import { SHAFT, ensureShaft } from './shaft';
import { playFallSfx, playGlorySfx, playMeetingSfx, playRiseSfx, quantumCue } from './sound';
import { lightOf } from './whirl';

// Cataclysm. The light of the whole sky comes down while the light of the ground
// rises, and both meet in the crystal.
//
// The sky opens as a rose of interference with its twin on the land, and the
// light that streams into it becomes a sun. For a moment everything is still, and
// the sun shrinks to a point. It falls, and with every meeting a wave runs over
// the land and another one over the sky. A level of Feynman adds a meeting,
// larger than the one before. With the last one a curtain of light runs out over
// the whole land, a dome opens over the arena, and the rose fills the sky.
const CALL_MS = 1400;
const HOLD_AT = 4200;
const FALL_AT = 4860;
const FIRST = 5060;
const WAVE_MS = 700;
const FALLOUT_MS = 5700;
const HOME_MS = 1500;
const WAVE_SIZES = [1, 1.2, 1.4, 1.6];
// Where the sun and the rose stand in the sky.
const SUN_Y = -76;
// Where the shafts of light stand on the land, and the light of the sky comes
// down: the share of the way across the wide arena and the depth.
const SHAFTS = [0.05, 0.17, 0.27, 0.4, 0.5, 0.63, 0.74, 0.86, 0.96].map((x, i) => ({ x, depth: [0.5, 0.16, 0.72, 0.3, 0.1, 0.6, 0.22, 0.8, 0.36][i] }));

export function playCataclysm(stage: Stage, { from, to, color, level, onImpact, onComplete }: Cast) {
  const { scene } = stage;
  ensureFxTextures(scene);
  ensureShaft(scene.textures);
  const light = lightOf(color);
  const pale = blend(light, 0xffffff, 0.55);
  const origin = { x: from.x, y: from.y };
  const meetings = Array.from({ length: level + 1 }, (_, i) => FIRST + i * WAVE_MS);
  const last = meetings[level];
  const total = last + FALLOUT_MS;
  music.duck(total);

  const foot = to.y + GROUND_DROP;
  const [here, there] = [onGround(to.x, foot), onGround(origin.x, origin.y + GROUND_DROP)];
  const overLand = new Fronts(stage, light, 16, here, there, 'ground');
  const overSky = new Fronts(stage, light, 16, here, there, 'sky');
  const walls = new Fronts(stage, light, 3, here, there, 'curtain');
  const roses = { land: new Rose(stage, [light, pale]), sky: new Rose(stage, [light, pale]) };
  const arena = new LitArena(stage, light);
  const shafts = SHAFTS.map(({ x, depth }) => ({
    x: WIDE.x0 + x * (WIDE.x1 - WIDE.x0),
    y: ARENA_HORIZON_Y + 30 + depth * 330,
    near: 0.45 + depth,
    up: stage.onLand(fxImage(scene, 0, 0, SHAFT)).setOrigin(0.5, 1).setTint(light).setDepth(0),
    down: stage.onLand(fxImage(scene, 0, 0, SHAFT)).setOrigin(0.5, 0).setFlipY(true).setTint(pale).setDepth(0),
  }));
  const image = (key: string, depth: number, tint = 0xffffff) => fxImage(scene, depth, 0, key).setTint(tint).setAlpha(0);
  const pillar = [light, pale, 0xffffff].map((tint) => image(FX_TEX.column, 60, tint).setOrigin(0.5, 1));
  const pool = image(FX_TEX.glow, 59, pale);
  const g = fxGraphics(scene, 60, 0);
  const sun = { halo: image(FX_TEX.glow, 59, light), shell: image(FX_TEX.shell, 60, light), body: image(FX_TEX.plasma, 60, pale), core: image(FX_TEX.glow, 61), flare: image(FX_TEX.flare, 61) };
  const core = image(FX_TEX.glow, 61);
  const flare = image(FX_TEX.flare, 61);
  const rays = image(FX_TEX.rays, 60, light);
  const bloom = image(FX_TEX.glow, 61, pale);
  const shells = meetings.map(() => image(FX_TEX.shell, 60, light));
  const dome = image(FX_TEX.shell, 60, pale);

  const broken = new Wrecks(scene, BREAKS.cataclysm, meetings, { color: light, x: to.x, y: foot, size: 1.35, onGround: stage.onLand }, WIDE);

  // Low at the crystal that will be hit, then back as the sky opens, a little
  // closer again while all is still, and far back with the strike.
  moveCamera(scene, to.x - 40, to.y + 50, 1.3, CALL_MS * 0.8);
  playRiseSfx(HOLD_AT);
  const cue = quantumCue('cataclysm', FIRST);

  timeline(
    scene,
    total,
    [
      [CALL_MS * 0.8, () => moveCamera(scene, farX(to), FIELD_H / 2 - 130, 0.62, 2000)],
      [HOLD_AT, () => moveCamera(scene, farX(to), FIELD_H / 2 - 105, 0.7, FIRST - HOLD_AT)],
      [FALL_AT, () => playFallSfx(FIRST - FALL_AT + 40)],
      ...cue.beats,
      ...meetings.map((at, i): [number, () => void] => [
        at,
        () => {
          if (i === level) playGlorySfx(FALLOUT_MS - 400);
          else playMeetingSfx(i);
          cue.land();
          if (i === 0) moveCamera(scene, farX(to), FIELD_H / 2 - 82, level ? 0.6 : FAR_ZOOM, 700, 'Cubic.easeOut');
          if (i < level) return;
          if (level) moveCamera(scene, farX(to), FIELD_H / 2 - 82, FAR_ZOOM, 900, 'Cubic.easeOut');
          onImpact();
        },
      ]),
      [total - HOME_MS, () => returnCamera(scene, HOME_MS)],
    ],
    (now) => {
      overLand.clear();
      overSky.clear();
      walls.clear();
      g.clear();
      const called = smooth(now / CALL_MS);
      const opened = smooth((now - CALL_MS * 0.8) / 1700);
      // One while the light gathers, and next to nothing while all is still.
      const still = 1 - 0.8 * smooth((now - HOLD_AT) / 420);
      const gathering = now < FIRST ? still : 0;
      const after = now - last;
      const fading = after < 0 ? 1 : smooth((FALLOUT_MS - 700 - after) / 2600);

      // The light of the land and of the sky runs together, ring after ring, and
      // the two are in step.
      if (now < FIRST) for (let k = 0; k < 11; k++) {
        const t = (now - 150 - 360 * k) / 1400;
        if (t <= 0 || t >= 1) continue;
        const [r, alpha] = [0.12 + 5.5 * Math.pow(1 - t, 1.5), Math.sin(Math.PI * Math.pow(t, 0.8)) * still];
        overLand.add(r, 0.2 + 0.5 * (1 - t), alpha);
        overSky.add(r, 0.2 + 0.5 * (1 - t), 0.9 * alpha);
      }

      // Shafts of light: up from the land first, then down from the sky, and they
      // lean toward the crystal as their light goes there.
      const leaning = 0.6 * smooth((now - 2200) / (HOLD_AT - 2200));
      shafts.forEach(({ x, y, near, up, down }, i) => {
        const on = smooth((now - 130 * i) / 600) * (1 - smooth((now - HOLD_AT + 250) / 450));
        const swing = 0.8 + 0.2 * Math.sin(now / 210 + 2.1 * i);
        const nearer = x + (to.x - x) * leaning;
        up.setPosition(nearer, y).setDisplaySize(100 * near * swing, (280 + 420 * called) * near).setAlpha(0.65 * on);
        const drop = smooth((now - CALL_MS * 0.6 - 110 * i) / 1000);
        down.setPosition(nearer, WIDE.top).setDisplaySize(150 * near, (ARENA_HORIZON_Y - WIDE.top) * (0.25 + 0.85 * drop)).setAlpha(0.45 * drop * on);
      });

      // The rose opens, draws together while all is still, and fills the sky with
      // the last meeting.
      const glory = after < 0 ? 0 : smooth(after / 1100);
      const turn = now * 0.006 + 26 * glory * (1 + after / 4000);
      const close = 1 - 0.62 * smooth((now - HOLD_AT) / 600);
      const roseR = after < 0 ? (now < FIRST ? 470 * opened * close : 300) : 300 + 560 * outQuad(clamp01(after / 1900));
      const roseA = after < 0 ? opened * (now < FIRST ? 0.5 + 0.5 * still : 0.8) : fading;
      roses.sky.set(to.x, SUN_Y, roseR, 0.36, turn, roseA);
      // The rose of the land gives its light to the cracks while they close.
      const healing = smooth((after - 420) / 420) * (1 - smooth((after - 2150) / 500));
      roses.land.set(to.x, foot, 0.8 * roseR, 0.25, -turn, 0.85 * roseA * (1 - 0.8 * healing));

      // The sun, fed by the light, then one point, and then it falls.
      const grown = smooth((now - 2100) / (HOLD_AT - 2100));
      const shrunk = smooth((now - HOLD_AT) / 480);
      const fallen = clamp01((now - FALL_AT) / (FIRST - FALL_AT));
      const there = now < FIRST ? smooth((now - 2000) / 500) : 0;
      const sunR = (14 + 92 * grown) * (1 - 0.88 * shrunk) * (1 + 0.05 * Math.sin(now / 90) * (1 - shrunk));
      const sunY = SUN_Y + (to.y - SUN_Y) * fallen * fallen;
      placeAt(sun.halo, to.x, sunY, sunR * 7 + 120 * shrunk, 0.7 * there);
      placeAt(sun.shell, to.x, sunY, shellDisplaySize(sunR * 1.45), 0.9 * there);
      placeAt(sun.body, to.x, sunY, sunR * 1.7, 0.6 * there);
      placeAt(sun.core, to.x, sunY, sunR * (2.6 + 1.9 * shrunk), there);
      placeAt(sun.flare, to.x, sunY, sunR * 4 + 250 * shrunk, there * (0.35 + 0.65 * shrunk));
      sun.body.setAngle(now * 0.03);

      let [flash, glow, beam] = [0, 0.7 * opened * still, 0.22 * grown * still];
      beam = Math.max(beam, 0.5 * fallen);
      meetings.forEach((hit, i) => {
        const since = now - hit;
        if (since < 0) return void shells[i].setAlpha(0);
        const wave = WAVE_SIZES[i];
        const glorious = i === level;
        flash = Math.max(flash, Math.pow(clamp01(1 - since / (glorious ? 900 : 480)), 2) * (glorious ? 2.2 : wave));
        glow = Math.max(glow, wave * Math.exp(-since / 1300));
        beam = Math.max(beam, glorious ? 0.75 * fading + 2.1 * Math.exp(-since / 420) : wave * Math.exp(-since / 420));
        const gone = since / (3300 + 200 * i);
        if (gone < 1) {
          const [r, alpha] = [0.2 + (6.5 + 1.8 * wave) * outQuad(gone), Math.pow(1 - gone, 0.8)];
          overLand.train(r, glorious ? 7 : 3, alpha);
          overSky.train(r, glorious ? 7 : 3, 0.9 * alpha);
          // The curtain is the front of the wave, and the last one is the tallest.
          walls.add(r + 0.3, (glorious ? 1.5 : 0.55) * smooth(since / 260), (glorious ? 1 : 0.7) * Math.pow(1 - gone, 0.7));
        }
        const t = clamp01(since / 900);
        placeAt(shells[i], to.x, to.y, shellDisplaySize(30 + 210 * wave * outQuad(t)), 0.85 * Math.pow(1 - t, 1.4));
      });
      // The dome goes over the whole arena.
      const wide = clamp01(after / 2100);
      placeAt(dome, to.x, to.y, shellDisplaySize(40 + 960 * outQuad(wide)), after < 0 ? 0 : 0.9 * Math.pow(1 - wide, 1.2));

      broken.draw(now);
      const crest = to.y + 14;
      pillar.forEach((part, i) => part.setPosition(to.x, crest).setDisplaySize([300, 170, 64][i] * (0.3 + beam), crest - WIDE.top + 20).setAlpha(clamp01(beam * [0.75, 0.8, 1][i])));
      layFlat(pool, to.x, foot, 220 + 460 * beam, clamp01(0.25 * called * still + beam) * fading);
      placeAt(core, to.x, to.y, 70 + 150 * Math.max(beam, flash), clamp01(0.2 * grown * gathering + (now < FIRST ? 0 : beam)));
      placeAt(flare, to.x, to.y, 240 + 420 * flash, clamp01(flash));
      placeAt(rays, to.x, to.y, 1300 - 260 * flash, 0.75 * clamp01(flash));
      rays.setAngle(now * 0.012);
      placeAt(bloom, to.x, to.y - 60, 2600, after < 0 ? 0 : 0.8 * Math.pow(clamp01(1 - after / 650), 1.5));

      // Rings that close around the light where it comes down, and after the last
      // meeting rings that climb the pillar into the open sky.
      const ring = (y: number, r: number, a: number) => {
        g.lineStyle(9, light, 0.35 * a).strokeEllipse(to.x, y, 2 * r, 0.52 * r);
        g.lineStyle(2.4, 0xffffff, 0.9 * a).strokeEllipse(to.x, y, 2 * r, 0.52 * r);
      };
      if (now < HOLD_AT + 300) for (let i = 0; i < 6; i++) {
        const t = (now - CALL_MS - 360 * i) / 1300;
        if (t > 0 && t < 1) ring(SUN_Y + (to.y - SUN_Y) * t, 26 + 250 * Math.pow(1 - t, 1.4), Math.sin(Math.PI * t) * still);
      }
      if (after > 0) for (let i = 0; i < 9; i++) {
        const t = (after - 250 - 330 * i) / 1700;
        if (t > 0 && t < 1) ring(foot + (SUN_Y - foot) * t * t, 50 + 250 * t, Math.sin(Math.PI * t) * fading);
      }
      arena.set(to.x, now, after < 0 ? clamp01(glow) : clamp01(0.3 * glow + 0.85) * fading);
    },
    () => {
      [overLand, overSky, walls, broken, roses.land, roses.sky, arena, g, pool, core, flare, rays, bloom, dome, ...pillar, ...shells, ...Object.values(sun), ...shafts.flatMap(({ up, down }) => [up, down])].forEach((o) => o.destroy());
      onComplete();
    }
  );
}
