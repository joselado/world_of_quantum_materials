import Phaser from 'phaser';
import { music } from '../audio/music';
import { latchAnchor, type EffectAnchor } from '../art/attackAnchors';
import { registerShape } from '../art/attackEffects';
import { fxCounter, fxGraphics, fxImage, lightAt } from '../art/attackFx';
import { layFlat, placeAt } from '../art/attackAnalytics';
import { GROUND_DROP } from '../art/attackShapes';
import { DEFAULT_ULTIMATE_STAGE, wreckUnder } from '../art/attackUltimates';
import { blend } from '../art/colors';
import { ensureFxTextures, FX_TEX } from '../art/fxTextures';
import { BREAKS, Wrecks } from '../art/wreck';
import { FIELD_H } from '../scenes/battle/hud';
import { LitArena, clamp01, farX, outQuad, smooth, timeline, type Cast, type Stage } from './attacks';
import { FAR_ZOOM, WIDE, moveCamera, returnCamera } from './camera';
import { Fronts, onGround } from './fronts';
import { GOLDEN, SPIRAL, ensureSpiral } from './goldenSpiral';
import { playMeetingSfx, playWeaveSfx, quantumCue } from './sound';
import { lightOf } from './whirl';

// Fibonacci Weave. Three small lights fly together and pass around each other, and
// each leaves its way behind it, so what crosses the field is a braid. Where it
// arrives, the three run in to one point and a golden spiral opens.

type Point = { x: number; y: number };

const STRANDS = 3;
// How often two of them pass each other on the way.
const CROSSINGS = 5;

// Draws the braid between `tail` and `head` (0 to 1 along the way) on `g`.
function drawBraid(g: Phaser.GameObjects.Graphics, from: Point, to: Point, tail: number, head: number, wide: number, bow: number, light: number, alpha: number, thick: number) {
  if (head <= tail || alpha <= 0.01) return;
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  const len = Math.hypot(dx, dy) || 1;
  const pale = blend(light, 0xffffff, 0.75);
  const at = (strand: number, s: number) => {
    const phase = Math.PI * ((2 / STRANDS) * CROSSINGS * s) + (2 * Math.PI * strand) / STRANDS;
    // They set out from one point and arrive in one.
    const off = wide * Math.sin(phase) * Math.pow(Math.sin(Math.PI * clamp01(s)), 0.6);
    return { x: from.x + dx * s - (dy / len) * off, y: from.y + dy * s + (dx / len) * off - 4 * bow * s * (1 - s), near: Math.cos(phase) };
  };
  const steps = Math.max(3, Math.ceil((26 * (head - tail) * len) / 420));
  for (let strand = 0; strand < STRANDS; strand++) {
    let last = at(strand, tail);
    for (let i = 1; i <= steps; i++) {
      const s = tail + ((head - tail) * i) / steps;
      const p = at(strand, s);
      const along = i / steps;
      const seen = alpha * along * (0.6 + 0.4 * p.near);
      g.lineStyle(thick * 3.4, light, 0.3 * seen).lineBetween(last.x, last.y, p.x, p.y);
      g.lineStyle(thick, pale, 0.95 * seen).lineBetween(last.x, last.y, p.x, p.y);
      last = p;
    }
    const size = thick * (13 + 3 * last.near);
    lightAt(g, FX_TEX.glow, light, last.x, last.y, 2 * size, 2 * size, 0.9 * alpha);
    lightAt(g, FX_TEX.glow, 0xffffff, last.x, last.y, 0.8 * size, 0.8 * size, alpha);
  }
}

// --- The normal form ----------------------------------------------------------

const FLIGHT_MS = 620;
const OPEN_MS = 420;

function playWeaveForm(scene: Phaser.Scene, color: number, from: EffectAnchor, to: EffectAnchor, onImpact?: (dir?: Point) => void, depthOffset = 0, scale = 1, groundDrop = GROUND_DROP) {
  ensureFxTextures(scene);
  ensureSpiral(scene.textures);
  const light = lightOf(color);
  const origin = latchAnchor(from);
  const g = fxGraphics(scene, 60, depthOffset);
  const len = Math.hypot(to.x - origin.x, to.y - origin.y);
  const size = 1 + 0.4 * (scale - 1);
  const wreck = wreckUnder(scene, 'weave', color, to.x, to.y + groundDrop, depthOffset, scale, DEFAULT_ULTIMATE_STAGE);
  fxCounter(scene, depthOffset, {
    from: 0,
    to: 1,
    duration: FLIGHT_MS,
    onUpdate: (tw) => {
      const t = tw.getValue() ?? 0;
      g.clear();
      const head = 0.04 + 0.96 * (0.35 * t + 0.65 * t * t);
      drawBraid(g, origin, to, Math.max(0, head - 0.55), head, Math.min(17, 0.1 * len) * size, Math.min(30, 0.12 * len), light, smooth(t / 0.12), 1.7 * size);
    },
    onComplete: () => {
      g.destroy();
      to = latchAnchor(to);
      const spiral = fxImage(scene, 60, depthOffset, SPIRAL).setTint(light).setAlpha(0);
      const core = fxImage(scene, 61, depthOffset, FX_TEX.glow).setAlpha(0);
      fxCounter(scene, depthOffset, {
        from: 0,
        to: 1,
        duration: OPEN_MS,
        onUpdate: (tw) => {
          const t = tw.getValue() ?? 1;
          const lit = 1 - smooth((t - 0.35) / 0.65);
          placeAt(spiral, to.x, to.y, (34 + 130 * outQuad(t)) * size, lit);
          spiral.setRotation(-2.2 * t);
          placeAt(core, to.x, to.y, 60 * size * (1 - 0.5 * t), 0.9 * lit * (1 - t));
          wreck.draw(t * OPEN_MS);
        },
        onComplete: () => {
          [spiral, core].forEach((part) => part.destroy());
          wreck.linger(1700);
        },
      });
      onImpact?.({ x: (to.x - origin.x) / (len || 1), y: (to.y - origin.y) / (len || 1) });
      wreck.strike(depthOffset ? undefined : DEFAULT_ULTIMATE_STAGE.floor);
    },
  });
}

export function registerWeave() {
  registerShape('weave', { play: playWeaveForm, travelMs: FLIGHT_MS, sound: () => playWeaveSfx(FLIGHT_MS) });
}

// --- The ultraquantum form ----------------------------------------------------

// The three lights rise around the one who attacks, and a spiral of light turns in
// the sky over the whole land. The braid crosses the field and closes, the spiral
// opens behind the one who is hit, and waves go out over the land. The time from one
// wave to the next grows like the Fibonacci numbers, 1, 1, 2, 3, 5. A level of
// Feynman adds a braid.
const GATHER_MS = 1250;
const CROSS_MS = 950;
const NEXT_MS = 420;
const FALLOUT_MS = 2900;
const HOME_MS = 1000;
const WAVES = [0, 1, 2, 4, 7, 12].map((n) => n * 105);

export function playFibonacci(stage: Stage, { from, to, color, level, onImpact, onComplete }: Cast) {
  const { scene } = stage;
  ensureFxTextures(scene);
  ensureSpiral(scene.textures);
  const light = lightOf(color);
  const origin = { x: from.x, y: from.y };
  const landings = Array.from({ length: level + 1 }, (_, i) => GATHER_MS + CROSS_MS + (i ? NEXT_MS * (1 - Math.pow(GOLDEN, -i)) * (GOLDEN / (GOLDEN - 1)) : 0));
  const last = landings[level];
  const total = last + FALLOUT_MS;
  music.duck(total);

  const [here, there] = [onGround(to.x, to.y + GROUND_DROP), onGround(origin.x, origin.y + GROUND_DROP)];
  const arena = new LitArena(stage, light);
  const overSky = new Fronts(stage, light, WAVES.length, here, there, 'sky');
  const overLand = new Fronts(stage, light, 2 * WAVES.length, here, there, 'ground');
  const image = (key: string, depth: number, tint = 0xffffff) => fxImage(scene, depth, 0, key).setTint(tint).setAlpha(0);
  const pool = stage.onLand(image(FX_TEX.glow, 0, light)).setDepth(0);
  // One spiral opens inside the other, so that the light never stops to come.
  const spirals = [image(SPIRAL, 59, light), image(SPIRAL, 59, blend(light, 0x8fb4ff, 0.55))];
  const g = fxGraphics(scene, 60, 0);
  const halo = image(FX_TEX.glow, 60, light);
  const core = image(FX_TEX.glow, 61);
  const flare = image(FX_TEX.flare, 61);

  const broken = new Wrecks(scene, BREAKS.weave, landings, { color: light, x: to.x, y: to.y + GROUND_DROP, size: 1.3, onGround: stage.onLand }, WIDE);

  moveCamera(scene, origin.x + 20, origin.y - 50, 1.35, GATHER_MS * 0.8);
  playWeaveSfx(last);
  const cue = quantumCue('weave', GATHER_MS + CROSS_MS);

  timeline(
    scene,
    total,
    [
      [GATHER_MS, () => moveCamera(scene, farX(to), FIELD_H / 2 - 40, 0.7, CROSS_MS)],
      ...cue.beats,
      ...landings.map((at, i): [number, () => void] => [
        at,
        () => {
          playMeetingSfx(i);
          cue.land(1 + 0.15 * i);
          if (i < level) return;
          moveCamera(scene, farX(to), FIELD_H / 2 - 50, FAR_ZOOM, 900, 'Cubic.easeOut');
          onImpact();
        },
      ]),
      [total - HOME_MS, () => returnCamera(scene, HOME_MS)],
    ],
    (now) => {
      g.clear();
      overLand.clear();
      overSky.clear();
      const after = now - last;
      const fading = after < 0 ? 1 : smooth((FALLOUT_MS - 350 - after) / 1700);
      const gather = clamp01(now / GATHER_MS);

      // The three on their circle, which closes before they set out.
      if (now < GATHER_MS) {
        const r = 62 * smooth(gather / 0.35) * (1 - 0.72 * smooth((gather - 0.55) / 0.45));
        for (let strand = 0; strand < STRANDS; strand++) {
          for (let k = 12; k >= 0; k--) {
            const t = gather - 0.012 * k;
            if (t < 0) continue;
            const angle = 7.5 * t + 6 * t * t + (2 * Math.PI * strand) / STRANDS;
            const [x, y] = [origin.x + r * Math.cos(angle), origin.y - 8 + 0.55 * r * Math.sin(angle)];
            const lit = smooth(gather / 0.2) * Math.pow(1 - k / 13, 1.5);
            lightAt(g, FX_TEX.glow, k ? light : 0xffffff, x, y, 26 - 1.4 * k, 26 - 1.4 * k, 0.85 * lit);
          }
        }
      }
      let flash = 0;
      landings.forEach((hit, i) => {
        const t = (now - hit + CROSS_MS) / CROSS_MS;
        const size = 1 + 0.3 * i;
        if (t > 0 && t < 1.25) {
          const head = Math.min(1, 0.3 * t + 0.7 * t * t);
          // What it left behind stays a moment longer.
          drawBraid(g, origin, to, Math.max(0, head - 0.8, 4 * (t - 1)), head, 34 * size, 70 + 20 * i, light, smooth(t / 0.1) * (1 - clamp01(4 * (t - 1))), 2.8 * size);
        }
        const since = now - hit;
        if (since >= 0) flash = Math.max(flash, Math.pow(clamp01(1 - since / (i === level ? 700 : 300)), 2) * size);
      });

      // The spiral. It turns by growing, and the second one is half a step behind.
      const wound = now / last;
      spirals.forEach((spiral, i) => {
        const run = after < 0 ? 0.5 * wound : 0.5 + 0.75 * outQuad(clamp01(after / FALLOUT_MS));
        const size = after < 0 ? 90 + 230 * wound * wound : 320 + 1500 * outQuad(clamp01(after / 1900));
        const lit = after < 0 ? 0.5 * smooth((now - GATHER_MS) / 500) : (0.85 - 0.35 * clamp01(after / 1500)) * fading;
        placeAt(spiral, to.x, to.y - 6, size * (i ? 0.62 : 1), lit * (i ? 0.8 : 1));
        spiral.setRotation((i ? 1 : -1) * 5.5 * run + i);
      });

      if (after >= 0) {
        WAVES.forEach((from, k) => {
          const t = (after - from) / 1700;
          if (t <= 0 || t >= 1) return;
          const r = 0.1 + 7.5 * outQuad(t);
          const lit = Math.pow(1 - t, 1.2) * (1 - 0.09 * k);
          overLand.add(r, 0.55, lit);
          overLand.add(r / GOLDEN, 0.35, 0.55 * lit);
          overSky.add(r, 0.6, 0.7 * lit);
        });
      }
      const glow = after < 0 ? 0.55 * smooth(now / 900) : 0.4 + 0.7 * fading;
      arena.set(after < 0 ? origin.x + (to.x - origin.x) * wound : to.x, now, glow * (after < 0 ? 1 : fading));
      layFlat(pool, to.x, to.y + GROUND_DROP, 300 + 900 * clamp01(after / 600), after < 0 ? 0 : 0.6 * fading);
      broken.draw(now, fading);
      placeAt(halo, to.x, to.y, 120 + 220 * flash, 0.9 * flash);
      placeAt(core, to.x, to.y, 60 + 120 * flash, flash);
      placeAt(flare, to.x, to.y, 160 + 420 * flash, 0.9 * flash);
      flare.setAngle(now * 0.03);
    },
    () => {
      [arena, overLand, overSky, broken, pool, ...spirals, g, halo, core, flare].forEach((part) => part.destroy());
      onComplete();
    }
  );
}
