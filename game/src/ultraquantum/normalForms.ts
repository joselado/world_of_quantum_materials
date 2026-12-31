import Phaser from 'phaser';
import { latchAnchor, type EffectAnchor } from '../art/attackAnchors';
import { registerShape } from '../art/attackEffects';
import { fxCounter, fxGround, fxImage, fxPlace } from '../art/attackFx';
import { hot, layFlat, placeAt } from '../art/attackAnalytics';
import { GROUND_ASPECT, GROUND_DROP } from '../art/attackShapes';
import { DEFAULT_ULTIMATE_STAGE, wreckUnder, type UltimateStage } from '../art/attackUltimates';
import { blend } from '../art/colors';
import { ensureFxTextures, FX_TEX, ringDisplaySize, shellDisplaySize } from '../art/fxTextures';
import { clamp01, outQuad, smooth, type Stage } from './attacks';
import { ARENA_VIEW, FAR_HALF, Fronts, NEAR_HALF, onGround, type View } from './fronts';
import { BREATH_MS } from '../audio/sfx';
import { FIELD_H } from '../scenes/battle/hud';
import { SHAFT, ensureShaft } from './shaft';
import { playClosingSfx, playDescentSfx } from './sound';
import { Fan, Whirlpool } from './swirl';
import { lightOf } from './whirl';

// The normal forms of the two new attacks. They keep to the contract of the
// game's own (art/attackEffects.ts), a panel's small clipped stage included:
// everything they make goes through attackFx's helpers with the depth offset, so
// that closing the panel takes it away.

type Point = { x: number; y: number };

// How far the land goes down from the horizon to the foot of the one who is hit,
// on a panel's stage, and in the arena where the opponent stands.
const PANEL_DROP = 52;
const ARENA_DROP = 84;

// The land around a foot, and where on it things are laid: under the crystals in
// a fight, or above the panel on its stage. `front` is for what passes before the
// crystal.
function landAt(scene: Phaser.Scene, foot: Point, depthOffset: number) {
  const inArena = depthOffset === 0;
  const view: View = inArena ? { ...ARENA_VIEW, near: 2.1 } : { x: foot.x, horizon: foot.y - PANEL_DROP, focus: (ARENA_VIEW.focus * PANEL_DROP) / ARENA_DROP };
  const at = (depth: number) => <T extends Phaser.GameObjects.GameObject>(obj: T): T => {
    fxPlace(obj as unknown as Phaser.GameObjects.Image, depth, depthOffset, Phaser.BlendModes.NORMAL);
    return obj;
  };
  // Each goes right over the one before it, and all of them under the crystals.
  const onLand = fxGround(scene, depthOffset);
  const land: Stage = { scene, onLand };
  const front: Stage = { scene, onLand: at(60) };
  const spot = onGround(foot.x, foot.y, view);
  // Near the eye the same width of land fills the screen, so less of it is lit.
  const near = Math.min(1, Math.sqrt((spot.z * ARENA_DROP) / ARENA_VIEW.focus));
  return { land, front, view, spot, near };
}

// Light that lies on the land.
const poolOn = ({ scene, onLand }: Stage, light: number) =>
  onLand(scene.add.image(0, 0, FX_TEX.glow)).setBlendMode(Phaser.BlendModes.ADD).setTint(light).setAlpha(0);

// --- Maelstrom --------------------------------------------------------------

// A wide whirl of light, flat on the land around the one who is hit. It turns,
// its rim closes from all sides behind a low curtain of light, and it lands where
// it has no radius left. A level of Feynman adds a whirl, wider and faster than
// the one before, so the rims run in one after the other.
const CLOSE_MS = 860;
const EBB_MS = 260;

function playMaelstromForm(
  scene: Phaser.Scene,
  color: number,
  _from: EffectAnchor,
  to: EffectAnchor,
  onImpact?: (dir?: Point) => void,
  depthOffset = 0,
  scale = 1,
  groundDrop = GROUND_DROP
) {
  ensureFxTextures(scene);
  const light = lightOf(color);
  const pale = blend(light, 0xffffff, 0.5);
  // A repeat at 3.5 would be wider than the arena.
  const size = 1 + 0.42 * (scale - 1);
  const foot = { x: to.x, y: to.y + groundDrop };
  const { land, front, view, spot, near } = landAt(scene, foot, depthOffset);
  const rim = 3.6 * size * near;
  const whirl = new Whirlpool(land, spot, { arms: 5, wind: 1.5, eye: 0.07 * near, rim: 1.15 * rim, view });
  const crest = new Fronts(land, light, 2, spot, null, 'ground', view);
  const [behind, before] = [land, front].map((stage) => new Fronts(stage, light, 1, spot, null, 'curtain', view));
  const pool = poolOn(land, light);
  const halo = fxImage(scene, 60, depthOffset, FX_TEX.glow).setTint(light).setAlpha(0);
  const core = fxImage(scene, 61, depthOffset, FX_TEX.glow).setTint(hot(light)).setAlpha(0);
  const flare = fxImage(scene, 61, depthOffset, FX_TEX.flare).setTint(pale).setAlpha(0);
  // The Canvas renderer draws no strips, so there the rim is a painted ring.
  const ring = scene.sys.renderer.type === Phaser.CANVAS ? fxImage(scene, 58, depthOffset, FX_TEX.ring).setTint(light).setAlpha(0) : undefined;
  // Pixels that one eye height spans where the crystal stands, and the measure of
  // the glows, which grow less toward the eye.
  const px = view.focus / spot.z;
  const glow = px * near;
  const lift = groundDrop || 0.2 * px;
  const wreck = wreckUnder(scene, 'maelstrom', color, foot.x, foot.y, depthOffset, scale, DEFAULT_ULTIMATE_STAGE);

  const draw = (t: number, ebb: number) => {
    const closed = Math.pow(t, 1.7);
    const r = rim * (1 - closed) + 0.02;
    const on = smooth(t / 0.18) * (1 - ebb);
    // Bright at the rim, the arms fainter inside it, and nothing left outside.
    whirl.draw(
      (1.5 * t + 3.4 * t * t) * (0.8 + 0.2 * size) + 0.8 * ebb,
      0.5 * t + 0.9 * t * t,
      light,
      (at) => on * (at < r ? 0.45 + 0.45 * t + 0.6 * Math.pow(at / r, 2) : Math.exp(-(((at - r) / (0.16 * rim)) ** 2))),
      (at) => 0.1 + 0.7 * Math.exp(-(((at - r) / (0.14 * rim)) ** 2)) + 0.8 * t * Math.exp(-at / (0.3 * near)),
      0.55 + 0.35 * t
    );
    for (const f of [crest, behind, before]) f.clear();
    if (ebb <= 0) {
      const edge = on * (0.75 + 0.25 * t);
      crest.add(r, (0.34 + 0.2 * (1 - t)) * size * near, edge);
      const high = (0.16 + 0.5 * t * t) * near * (0.8 + 0.2 * size);
      behind.add(r, high, 0.8 * edge, FAR_HALF);
      before.add(r, high, 0.62 * edge, NEAR_HALF);
    } else {
      // What has come together goes up as one low crown.
      const out = 0.25 * near + 0.8 * near * outQuad(ebb);
      behind.add(out, 0.7 * near * (1 - 0.5 * ebb), 1 - ebb, FAR_HALF);
      before.add(out, 0.7 * near * (1 - 0.5 * ebb), 0.7 * (1 - ebb), NEAR_HALF);
      crest.add(out, 0.4 * near, 1 - ebb);
    }
    const come = t * t * (1 - ebb);
    if (ring) layFlat(ring, foot.x, foot.y, ringDisplaySize(r * px), 0.8 * on);
    layFlat(pool, foot.x, foot.y, Math.min(1100, (3.4 * rim * (1 - 0.72 * closed) + 1.2) * px), (0.4 / size) * on);
    placeAt(halo, to.x, foot.y - lift, (0.8 + 1.9 * t) * glow * (0.8 + 0.2 * size), 0.5 * come);
    placeAt(core, to.x, foot.y - lift, (0.4 + 0.9 * t) * glow, 0.75 * come * t * t);
    placeAt(flare, to.x, foot.y - lift, (0.6 + 2.6 * t) * glow, 0.75 * come * t * t);
    flare.setAngle(60 * t);
  };

  fxCounter(scene, depthOffset, {
    from: 0,
    to: 1,
    duration: CLOSE_MS,
    ease: 'Linear',
    onUpdate: (tw) => draw(tw.getValue() ?? 1, 0),
    onComplete: () => {
      to = latchAnchor(to);
      fxCounter(scene, depthOffset, {
        from: 0,
        to: 1,
        duration: EBB_MS,
        onUpdate: (tw) => {
          const ebb = tw.getValue() ?? 1;
          draw(1, ebb);
          wreck.draw(ebb * EBB_MS);
        },
        onComplete: () => {
          [whirl, crest, behind, before, pool, halo, core, flare, ring].forEach((o) => o?.destroy());
          wreck.linger(1900);
        },
      });
      onImpact?.();
      wreck.strike(depthOffset ? undefined : DEFAULT_ULTIMATE_STAGE.floor);
    },
  });
}

// --- Cataclysm --------------------------------------------------------------

// The light of the whole sky comes down as a fan of shafts while the light of the
// land runs together under the crystal and rises, and both meet in it. A level of
// Feynman adds a meeting, wider than the one before, and the last one fills the
// arena.
const MEET_MS = 3400;
const FALLOUT_MS = 2600;
const CATACLYSM_MS = MEET_MS + FALLOUT_MS;
// The light grows thin before it meets, and this is when it begins to.
const GATHER_MS = 2700;
// A cast that comes apart loses its light from here on.
const SLACK_MS = 2650;
const GREY = 0x9a9a9a;
// Where the shafts stand on the land: to the side and beyond or on this side of
// the crystal, in eye heights.
const SHAFTS = [
  [-2.5, 0.6],
  [2.3, 1],
  [-1.25, -0.9],
  [1.45, -1.2],
  [-0.5, 1.7],
  [3.3, -0.4],
];
const SKY_RINGS = 3;
const CLIMBING = 4;

function playCataclysmForm(
  scene: Phaser.Scene,
  color: number,
  to: EffectAnchor,
  whiff: boolean,
  onImpact: () => void,
  onComplete: () => void,
  depthOffset = 0,
  scale = 1,
  groundDrop = GROUND_DROP,
  stage: UltimateStage = DEFAULT_ULTIMATE_STAGE
) {
  ensureFxTextures(scene);
  ensureShaft(scene.textures);
  const light = lightOf(color);
  const pale = blend(light, 0xffffff, 0.5);
  const size = 1 + 0.45 * (scale - 1);
  const foot = { x: to.x, y: to.y + groundDrop };
  const { land, front, view, spot, near } = landAt(scene, foot, depthOffset);
  const px = view.focus / spot.z;
  const glow = px * near;
  const lift = groundDrop || 0.5 * px;
  // The upper edge of what the camera sees, or just above a panel's stage.
  const top = depthOffset === 0 ? FIELD_H - stage.floor.y1 : stage.far.y - 0.1 * (stage.floor.y1 - stage.far.y);
  const span = Math.min(1.15, 0.66 + 0.2 * (scale - 1)) * 0.5 * (stage.floor.x1 - stage.floor.x0);

  const rim = 4 * size * near;
  const whirl = new Whirlpool(land, spot, { arms: 9, wind: 0.35, eye: 0.08 * near, rim, view, columns: 54, rows: 12 });
  const crests = new Fronts(land, light, 5, spot, null, 'ground', view);
  const fan = new Fan(front, 5);
  const image = (key: string, depth: number, tint: number) => fxImage(scene, depth, depthOffset, key).setTint(tint).setAlpha(0);
  const sky = image(FX_TEX.glow, 58, light);
  const pool = poolOn(land, light);
  const shafts = SHAFTS.map(([x, z]) => ({ x, z, img: image(SHAFT, 59, light).setOrigin(0.5, 1) }));
  const rings = Array.from({ length: SKY_RINGS + CLIMBING }, (_, i) => image(FX_TEX.ring, 60, i % 2 ? light : pale));
  const pillar = [light, pale, 0xffffff].map((tint) => image(FX_TEX.column, 60, tint).setOrigin(0.5, 0));
  const halo = image(FX_TEX.glow, 60, light);
  const core = image(FX_TEX.glow, 61, hot(light));
  const flare = image(FX_TEX.flare, 61, pale);
  const rays = image(FX_TEX.rays, 60, light);
  const shell = image(FX_TEX.shell, 60, light);
  const parts = [whirl, crests, fan, sky, pool, halo, core, flare, rays, shell, ...pillar, ...rings, ...shafts.map(({ img }) => img)];

  const wreck = whiff ? undefined : wreckUnder(scene, 'cataclysm', color, foot.x, foot.y, depthOffset, scale, stage);
  let met = false;
  const draw = (now: number) => {
    const after = now - MEET_MS;
    const called = smooth(now / 1100);
    const close = smooth((now - GATHER_MS) / (MEET_MS - GATHER_MS));
    // A cast that fails goes grey and the light runs back to where it came from.
    const slack = whiff ? smooth((now - SLACK_MS) / 700) : 0;
    const lost = whiff ? 1 - smooth((now - SLACK_MS - 250) / 2300) : 1;
    const tint = slack ? blend(light, GREY, slack) : light;
    const struck = !whiff && after >= 0;
    const fading = struck ? smooth((FALLOUT_MS - after) / 1500) : lost;
    const flash = struck ? Math.pow(clamp01(1 - after / 620), 2) : 0;
    const y = foot.y - lift;

    // The land gives its light: it runs in from all sides, and after the meeting a
    // wave of it goes out.
    const grip = whiff ? 0 : close;
    const reach = rim * (struck ? 0.25 + 0.75 * outQuad(clamp01(after / 1500)) : 1 - 0.72 * grip);
    whirl.draw(
      0.00042 * now,
      whiff ? 0.0011 * Math.min(now, SLACK_MS) - 0.0004 * Math.max(0, now - SLACK_MS) : 0.0011 * now + 0.4 * grip,
      tint,
      (r) => called * fading * (struck ? 0.55 : 0.5 + 0.4 * grip) * Math.min(1, 1.25 - 0.25 * (r / reach)) * smooth((1.15 * reach - r) / (0.5 * reach)),
      (r) => (0.55 + 0.4 * grip) * Math.exp(-r / (0.7 * near)),
      0.7 * lost
    );
    crests.clear();
    if (!struck) {
      for (let k = 0; k < 6; k++) {
        const t = (now - 250 - 480 * k) / 1150;
        if (t > 0 && t < 1) crests.add(0.1 * near + 0.85 * rim * Math.pow(1 - t, 1.3), (0.2 + 0.4 * (1 - t)) * near * size, 0.75 * Math.sin(Math.PI * Math.pow(t, 0.8)) * (1 - slack));
      }
    } else {
      for (let k = 0; k < 3; k++) {
        const t = (after - 170 * k) / 1500;
        if (t > 0 && t < 1) crests.add(0.2 * near + 1.35 * rim * outQuad(t), (0.8 - 0.15 * k) * near * size, (1 - 0.22 * k) * Math.pow(1 - t, 1.1));
      }
    }

    // The sky gives its own: a fan of shafts comes down and narrows into one.
    const down = whiff ? smooth((now - 350) / 1900) * (1 - 0.75 * smooth((now - SLACK_MS) / 1500)) : smooth((now - 350) / 1900);
    const thin = 1 - 0.86 * grip;
    if (!struck || after < 420) {
      const left = struck ? 1 - after / 420 : 1;
      fan.draw(to.x, y, top, span * thin, 10 + 14 * size, down, 0.0008 * now + 0.5 * grip, 0.00005 * now, tint, (0.62 + 0.38 * grip) * smooth((now - 200) / 700) * lost * left, 0.75 * lost);
    } else fan.hide();
    sky.setPosition(to.x, top).setDisplaySize(2.6 * span, 1.1 * (y - top)).setAlpha((struck ? 0.3 + 0.7 * flash : 0.5 * smooth(now / 1500)) * fading * (1 - 0.5 * slack));

    // Shafts rise from the land and draw together.
    const risen = smooth((now - 300) / 1700);
    shafts.forEach(({ x, z, img }, i) => {
      if (struck) return void img.setAlpha(0);
      const on = smooth((now - 250 - 170 * i) / 600) * (1 - smooth((now - GATHER_MS - 350) / 330));
      const away = (1 - 0.8 * smooth((now - 1500) / (MEET_MS - 1700)) * (whiff ? 1 - slack : 1)) * size * near;
      const depth = Math.max(1.05, spot.z + z * away);
      const wide = view.focus / depth;
      const swing = 0.85 + 0.15 * Math.sin(now / 190 + 2 * i);
      img
        .setPosition(view.x + (spot.x + x * away) * wide, view.horizon + wide)
        .setDisplaySize(0.55 * wide * swing, (0.7 + 1.5 * risen) * wide * (1 - 0.6 * slack))
        .setTint(tint)
        .setAlpha(0.6 * on * lost);
    });

    // Rings come down along the fan, and climb the pillar after the meeting.
    rings.forEach((ring, i) => {
      const climbs = i >= SKY_RINGS;
      const t = climbs ? (after - 120 - 260 * (i - SKY_RINGS)) / 1300 : (now - 900 - 560 * i) / 1150;
      if (whiff && (climbs || slack > 0.9)) return void ring.setAlpha(0);
      if (t <= 0 || t >= 1) return void ring.setAlpha(0);
      const along = climbs ? t * t : Math.pow(1 - t, 1.2);
      const r = climbs ? (0.3 + 0.9 * t) * px * (0.7 + 0.3 * size) : 0.3 * px + 0.75 * Math.min(span, 360) * along;
      const w = ringDisplaySize(r);
      ring.setPosition(to.x, (climbs ? foot.y : y) + (top - y) * along).setDisplaySize(w, w * GROUND_ASPECT).setAlpha(0.7 * Math.sin(Math.PI * t) * (1 - slack));
    });

    // What has met: a pillar from the land into the sky, and a shell of light.
    const beam = struck ? (0.24 / size) * fading + 0.9 * Math.exp(-after / 380) : 0;
    pillar.forEach((part, i) => part.setPosition(to.x, top - 10).setDisplaySize([1.5, 0.8, 0.28][i] * glow * (0.45 + beam) * (0.7 + 0.3 * size), foot.y - top + 14).setAlpha(clamp01(beam * [0.7, 0.8, 1][i])));
    layFlat(pool, foot.x, foot.y, (2 + 3 * (struck ? beam : close)) * glow * size, clamp01((struck ? 0.25 + 0.6 * beam : 0.3 * called + 0.3 * grip) * fading) / size);
    const held = struck ? Math.max((0.5 / size) * fading * Math.exp(-after / 700), flash) : (0.25 * smooth((now - 1200) / 1200) + 0.6 * grip) * lost * (1 - slack);
    placeAt(halo, to.x, y, (1.6 + 1.2 * close + 3.4 * flash) * glow * (0.7 + 0.3 * size), 0.55 * held);
    placeAt(core, to.x, y, (0.6 + 0.6 * close + 1.6 * flash) * glow, held);
    placeAt(flare, to.x, y, (1 + 1.2 * close + 4.4 * flash) * glow, struck ? flash : 0.7 * grip);
    placeAt(rays, to.x, y, (5 + 4 * (1 - flash)) * glow * size, 0.7 * flash);
    rays.setAngle(0.02 * after);
    const t = clamp01(after / 1100);
    placeAt(shell, to.x, y, shellDisplaySize((0.3 + 2.6 * size * outQuad(t)) * glow), struck ? 0.8 * Math.pow(1 - t, 1.3) : 0);
  };

  fxCounter(scene, depthOffset, {
    from: 0,
    to: CATACLYSM_MS,
    duration: CATACLYSM_MS,
    ease: 'Linear',
    onUpdate: (tw) => {
      const now = tw.getValue() ?? CATACLYSM_MS;
      if (!met && now >= MEET_MS) {
        met = true;
        to = latchAnchor(to);
        onImpact();
        wreck?.strike(depthOffset ? undefined : stage.floor);
      }
      draw(now);
      if (met) wreck?.draw(now - MEET_MS);
      else wreck?.hold(1 - (MEET_MS - now) / 700);
    },
    onComplete: () => {
      parts.forEach((o) => o.destroy());
      wreck?.linger();
      onComplete();
    },
  });
}

// Hands both to the game's own engine of attacks.
export function registerShapes() {
  registerShape('maelstrom', { play: playMaelstromForm, travelMs: CLOSE_MS, sound: () => playClosingSfx(CLOSE_MS) });
  registerShape('cataclysm', { play: playCataclysmForm, totalMs: CATACLYSM_MS, strikeMs: MEET_MS, sound: () => playDescentSfx(MEET_MS - BREATH_MS) });
}
