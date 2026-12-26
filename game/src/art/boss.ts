import Phaser from 'phaser';
import type { CrystalVariant } from '../data/types';
import { killTweensDeep } from './crystals';
import { CHIPS, golemAtlas, ICON_CENTER_Y, ICON_W, POOL, SHADOW, sculptAhead, standingAtlas, type GolemAtlas } from './golem/atlas';
import type { PartName } from './golem/anatomy';

// How far the golem's art reaches above and below its own center, in
// multiples of the `size` passed to `makeBossCrystal` -- the silhouette is
// deliberately taller than it is wide and asymmetric about its center, so
// callers placing something directly above or below it (the overworld name
// label in OverworldScene.spawnBossSprite, the pre-fight taunt panel's own
// top-down layout in OverworldScene.renderRivalTauntPage) offset by these
// rather than by a bare `size`. TOP covers the crystals standing out of the
// shoulders and the motes of heat rising past them; BOTTOM covers the planted
// feet plus the contact shadow pooled under them.
export const BOSS_SILHOUETTE_TOP = 1.4;
export const BOSS_SILHOUETTE_BOTTOM = 1.16;
// Half the golem's widest span, at the fists -- what OverworldScene sizes the
// boss from, so its silhouette spans the pass it holds rather than a number
// chosen against the screen (WORLDS.md section 4).
export const BOSS_SILHOUETTE_HALF_WIDTH = 1.1;
// Where the golem plants its feet and pools its contact shadow, in the same
// units -- the point a caller standing it on a tile lands on that tile's
// ground (OverworldScene.spawnBossSprite's `foot`), and the default for
// `makeBossCrystal`'s own `footDrop` option.
export const BOSS_FOOT = 0.98;
// Where the breath starts from.
const WAIST = 0.3;

// A world's rival, rendered as a golem: a giant of many grains of one real
// material fused into one body, which is what "polycrystalline" in every
// rival's name says (WORLD_RIVALS in data/materials.ts). The body is sculpted
// once, on the CPU and off the frame loop, as five parts and the light in each of them
// (golem/sculpt.ts), kept on one texture (golem/atlas.ts), and moved here as a
// handful of images, so a frame costs a few textured quads whatever the
// material. `color` says which material it is; `variant` is its habit where
// the colour belongs to no single compound (World 9's roll, a form The
// Adapted takes).
//
// Purely a visual landmark where it stands in the throat of a world's forward
// pass (OverworldScene.spawnBossSprite); it doesn't add its own click handler
// -- the fight is reached by pressing at the pass mouth
// (OverworldScene.confirmGate -> showRivalEncounter).
//
// Everything that moves lives in inner containers pivoted at the golem's
// feet and waist, never on the returned container itself: all three call
// sites already own the outer transform (the overworld re-positions and
// re-scales it every frame), so an idle tween on the root would be silently
// overwritten. That split is also what keeps the golem standing: the whole
// creature is *planted*, so no caller may tween the returned container's `y`
// -- lifting the root lifts the contact shadow with it and the thing reads
// as hovering.
//
// `footDrop` is how far below the returned container's origin the golem's
// feet -- and the contact shadow pooled under them -- land, so a caller
// whose anchor point is a ground reference rather than a body centre
// (BattleScene, whose combatant anchor sits GROUND_DROP above the arena
// floor every ground-anchored attack effect also lands on) can hand that
// distance in and have the feet meet exactly that line. Defaults to the
// silhouette's own BOSS_FOOT, which is what a caller placing the golem by
// its own art wants.
export function makeBossCrystal(
  scene: Phaser.Scene,
  size: number,
  color: number,
  variant: CrystalVariant,
  opts: { footDrop?: number } = {}
): Phaser.GameObjects.Container {
  const container = scene.add.container(0, 0);
  // The rig goes in under whatever a scene has mounted on the golem since (a
  // screening aura): the finished body takes the draft's place.
  let rig: Phaser.GameObjects.Container | undefined;
  golemAtlas(container, color, variant, size, (atlas) => {
    if (rig) {
      killTweensDeep(scene, rig);
      rig.destroy(true);
    }
    rig = addRig(scene, size, atlas).setY(opts.footDrop ?? size * BOSS_FOOT);
    container.addAt(rig, 0);
  });
  return container;
}

// The moving figure, its origin at the soles.
function addRig(scene: Phaser.Scene, size: number, atlas: GolemAtlas): Phaser.GameObjects.Container {
  const { NORMAL, ADD } = Phaser.BlendModes;
  const k = size / atlas.texels;
  const feetY = size * BOSS_FOOT;
  const rig = scene.add.container(0, 0);
  const image = (into: Phaser.GameObjects.Container, frame: string, x: number, y: number, blend: Phaser.BlendModes = NORMAL) => {
    const img = scene.add.image(x, y, atlas.key, frame).setScale(k).setBlendMode(blend);
    into.add(img);
    return img;
  };
  const sway = (targets: Phaser.GameObjects.GameObject[], props: object, duration: number, delay = 0, hold = 0) =>
    scene.tweens.add({ targets, ...props, duration, delay, hold, repeatDelay: hold, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

  // Ground: the light the body throws on it, and over that the shadow, so
  // the darkest point on screen is the point the golem touches (STYLE.md's
  // contact rule).
  const pool = image(rig, 'pool', 0, 0, ADD).setDisplaySize(POOL.w * size, POOL.h * size);
  image(rig, 'shadow', 0, 0).setDisplaySize(SHADOW.w * size, SHADOW.h * size);

  // The figure twice over: its stone, and the light in its stone drawn over
  // it, each hung the same way so that one tween moves both. All the stone
  // comes first and all the light after it, which leaves the renderer one
  // change of blend mode instead of one per part.
  const hang = (glow: boolean) => {
    const body = scene.add.container(0, 0);
    const upper = scene.add.container(0, (WAIST - BOSS_FOOT) * size);
    const part = (name: PartName) => {
      const { base, glow: light, pivot } = atlas.parts[name];
      const f = glow ? light : base;
      const [into, floor] = name === 'legs' ? [body, BOSS_FOOT] : [upper, WAIST];
      const img = image(into, f.frame, pivot[0] * size, (pivot[1] - floor) * size, glow ? ADD : NORMAL);
      return img.setOrigin(((pivot[0] - f.x) * atlas.texels) / img.width, ((pivot[1] - f.y) * atlas.texels) / img.height);
    };
    const legs = part('legs');
    body.add(upper);
    rig.add(body);
    return { body, upper, legs, torso: part('torso'), head: part('head'), armL: part('armL'), armR: part('armR') };
  };
  const stone = hang(false);

  // Crumbs that work loose and fall, each a long while after the last.
  for (let i = 0; i < CHIPS; i++) {
    const from = [-0.3, 0.05, -0.75][i] * size - feetY;
    const chip = image(rig, `chip${i}`, [-0.78, 0.86, 0.3][i] * size, from).setAlpha(0);
    const fall = { targets: chip, duration: 620, delay: 1800 + i * 2600, repeatDelay: 7100 + i * 1300, repeat: -1 };
    scene.tweens.add({ ...fall, y: { from, to: -0.03 * size }, angle: { from: 0, to: [220, -160, 300][i] }, ease: 'Quad.easeIn' });
    scene.tweens.add({ ...fall, alpha: { from: 1, to: 0 }, ease: 'Expo.easeIn' });
  }

  const light = hang(true);

  // Weight: the figure leans from one planted foot to the other, slowly.
  sway([stone.body, light.body], { angle: { from: -0.55, to: 0.55 } }, 3700);
  // Breath, from the waist up, with the arms swinging a little after it.
  sway([stone.upper, light.upper], { scaleY: { from: 1, to: 1.022 }, scaleX: { from: 1, to: 1.008 } }, 2300);
  sway([stone.armL, light.armL], { angle: { from: -0.9, to: 1.3 } }, 2300, 260);
  sway([stone.armR, light.armR], { angle: { from: 1, to: -1.2 } }, 2300, 520);
  // The head turns to one side, waits, and turns back.
  sway([stone.head, light.head], { x: { from: -0.018 * size, to: 0.018 * size }, angle: { from: -1.4, to: 1.4 } }, 1500, 0, 1300);

  // The heart beats, and the light runs out from it into the limbs.
  sway([light.torso, pool], { alpha: { from: 0.45, to: 1 } }, 1700);
  sway([light.armL, light.armR], { alpha: { from: 0.3, to: 0.95 } }, 1700, 420);
  sway([light.legs], { alpha: { from: 0.3, to: 0.95 } }, 1700, 640);
  sway([light.head], { alpha: { from: 0.72, to: 1 } }, 900);

  // Dust pressed out from under each foot as the weight comes down on it.
  [-1, 1].forEach((side, i) => {
    const dust = image(rig, 'dust', side * 0.5 * size, -0.02 * size).setAlpha(0);
    scene.tweens.add({
      targets: dust,
      x: side * 0.78 * size,
      scaleX: { from: k * 0.5, to: k * 1.5 },
      scaleY: { from: k * 0.2, to: k * 0.55 },
      alpha: { from: 0.7, to: 0 },
      duration: 1500,
      delay: 3200 + i * 3700,
      repeatDelay: 5900,
      repeat: -1,
      ease: 'Quad.easeOut',
    });
  });

  // Heat venting off the body, each mote on its own clock.
  [-0.55, -0.12, 0.2, 0.6].forEach((dx, i) => {
    const mote = image(rig, 'mote', dx * size, 0, ADD).setAlpha(0);
    scene.tweens.add({
      targets: mote,
      y: { from: (0.1 - (i % 2) * 0.5) * size - feetY, to: -size * 1.3 - feetY },
      x: (dx + (i % 2 ? 0.1 : -0.08)) * size,
      alpha: { from: 0.9, to: 0 },
      scale: { from: k, to: k * 0.4 },
      duration: 2100 + i * 330,
      delay: i * 560,
      repeat: -1,
      ease: 'Sine.easeOut',
    });
  });

  return rig;
}

// The same golem as a still picture at HUD-icon scale -- the battle turn-order
// preview's row (scenes/battle/hud.ts's drawTurnPreview), where the opponent's
// icon has to be tellable from the player's ordinary `makeCrystal` gem beside
// it. Its atlas carries the whole figure shrunk once to about this size, so
// the row shows the fighter the arena does and costs one image an icon.
export function makeBossIcon(scene: Phaser.Scene, size: number, color: number, variant: CrystalVariant): Phaser.GameObjects.Container {
  const container = scene.add.container(0, 0);
  // Half of `size`, so the widest span (BOSS_SILHOUETTE_HALF_WIDTH) lands on
  // the same 0.55x half-width art/crystals.ts's own shapes have at that size
  // -- a boss icon drops into a row laid out for crystal icons without
  // needing spacing of its own. It is set a little low, since the figure
  // reaches further above its own center than below it.
  const unit = size * 0.5;
  const show = (atlas: GolemAtlas) => {
    container.removeAll(true);
    const icon = scene.add.image(0, unit * 0.17, atlas.key, 'icon').setOrigin(0.5, ICON_CENTER_Y);
    container.add(icon.setScale((unit * ICON_W) / icon.width));
  };
  const atlas = standingAtlas(container, color);
  if (atlas) show(atlas);
  else golemAtlas(container, color, variant, size, show);
  return container;
}

// Has a golem's pictures made before it is put anywhere (the form The Adapted
// is about to take, while the glow that hides the change still rises).
export function sculptBossAhead(scene: Phaser.Scene, color: number, variant: CrystalVariant) {
  sculptAhead(scene.textures, color, variant);
}
