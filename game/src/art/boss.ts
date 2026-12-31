import Phaser from 'phaser';
import type { CrystalVariant } from '../data/types';
import { golemAtlas, ICON_CENTER_Y, ICON_W, LIGHT_SHRINK, paintAhead, SHADOW, STRAND_FRAMES, WISP } from './golem/atlas';
import { AURA_BOX } from './golem/aura';
import { PLANTED } from './golem/body';

// How far the golem's art reaches above and below its own center, in
// multiples of the `size` passed to `makeBossCrystal` -- the silhouette is
// deliberately taller than it is wide and asymmetric about its center, so
// callers placing something directly above or below it (the overworld name
// label in OverworldScene.spawnBossSprite, the pre-fight taunt panel's own
// top-down layout in OverworldScene.renderRivalTauntPage) offset by these
// rather than by a bare `size`. TOP covers the
// tongues of the dark field that stand over the head; BOTTOM covers the
// planted feet plus the contact shadow pooled under them.
export const BOSS_SILHOUETTE_TOP = 1.6;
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
// A world's rival, rendered as a golem: a giant of many grains of one real
// material, which is what "polycrystalline" in every rival's name says
// (WORLD_RIVALS in data/materials.ts). The grains are crystals as the rest of
// the game draws them, they do not touch, and a dark field with violet light
// in it holds them in the shape of a body (golem/body.ts, golem/aura.ts). All
// of it is painted once on one texture (golem/atlas.ts) and moved here as a
// few dozen images, so a frame costs a handful of draw calls whatever the
// material. `color` says which material it is; `variant` is its habit where
// the colour belongs to no single compound (World 9's roll, a form The
// Adapted takes).
//
// Purely a visual landmark where it stands in the throat of a world's forward
// pass (OverworldScene.spawnBossSprite); it doesn't add its own click handler
// -- the fight is reached by pressing at the pass mouth
// (OverworldScene.confirmGate -> showRivalEncounter).
//
// Everything that moves lives in inner containers, never on the returned
// container itself: all three call sites already own the outer transform (the
// overworld re-positions and re-scales it every frame), so an idle tween on
// the root would be silently overwritten. That split is also what keeps the
// golem standing: the creature is *planted*, its feet never leave the ground
// while the pieces above them drift, so no caller may tween the returned
// container's `y` -- lifting the root lifts the contact shadow with it and the
// thing reads as hovering.
//
// `footDrop` is how far below the returned container's origin the golem's
// feet -- and the contact shadow pooled under them -- land, so a caller
// whose anchor point is a ground reference rather than a body centre
// (BattleScene, whose combatant anchor sits GROUND_DROP above the arena
// floor every ground-anchored attack effect also lands on) can hand that
// distance in and have the feet meet exactly that line. Defaults to the
// silhouette's own BOSS_FOOT, which is what a caller placing the golem by
// its own art wants. `learned` is the player's colour, which runs through The
// Adapted as the network it is; no other golem has it. `light` is for a golem of the
// Ultraquantum edition: light of this colour holds it in place of the dark field.
export function makeBossCrystal(
  scene: Phaser.Scene,
  size: number,
  color: number,
  variant: CrystalVariant,
  opts: { footDrop?: number; learned?: number; light?: number } = {}
): Phaser.GameObjects.Container {
  const { NORMAL, ADD } = Phaser.BlendModes;
  const container = scene.add.container(0, 0);
  const atlas = golemAtlas(container, color, variant, opts.learned, opts.light);
  const k = size * atlas.unit;
  // The figure, its origin at the soles, over the ground it stands on.
  const rig = scene.add.container(0, opts.footDrop ?? size * BOSS_FOOT);
  container.add(rig);
  // Places are given in units from the golem's centre.
  const image = (into: Phaser.GameObjects.Container, frame: string, x: number, y: number, blend: Phaser.BlendModes = NORMAL) => {
    const img = scene.add.image(x * size, (y - BOSS_FOOT) * size, atlas.key, frame).setScale(k).setBlendMode(blend);
    into.add(img);
    return img;
  };
  const sway = (targets: Phaser.GameObjects.GameObject[], props: object, duration: number, delay = 0) =>
    scene.tweens.add({ targets, ...props, duration, delay, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

  // First all the stone and all the dark, then all the light, which leaves
  // the renderer a few changes of blend mode instead of one per piece.
  image(rig, 'shadow', 0, BOSS_FOOT).setDisplaySize(SHADOW.w * size, SHADOW.h * size);

  // The field: its dark behind the body, slowly swelling, with wisps of it
  // coming loose and going up.
  const field = (frame: string, blend: Phaser.BlendModes = NORMAL) =>
    image(rig, frame, AURA_BOX.x + AURA_BOX.w / 2, BOSS_FOOT, blend)
      .setDisplaySize(AURA_BOX.w * size, AURA_BOX.h * size)
      .setOrigin(0.5, (BOSS_FOOT - AURA_BOX.y) / AURA_BOX.h);
  const dark = field('aura');
  sway([dark], { scaleX: dark.scaleX * 1.035, scaleY: dark.scaleY * 1.05, alpha: { from: 0.86, to: 1 } }, 2600);
  WISPS.forEach(([x, y], i) => {
    const wisp = image(rig, 'wisp', x, y).setAlpha(0);
    const wide = (WISP * size) / wisp.width;
    const rise = { targets: wisp, duration: 3000 + (i % 3) * 500, delay: i * 520, repeat: -1 };
    scene.tweens.add({ ...rise, y: `-=${0.34 * size}`, x: `+=${(i % 2 ? 0.1 : -0.1) * size}`, scaleX: { from: wide * 0.8, to: wide * 0.35 }, scaleY: { from: wide * 0.8, to: wide }, ease: 'Sine.easeOut' });
    scene.tweens.add({ ...rise, duration: rise.duration / 2, yoyo: true, alpha: { from: 0, to: 0.8 }, ease: 'Sine.easeInOut' });
  });
  // Its strands of light in the gaps: two drawings of them that take turns,
  // so that they never hold still.
  const strands = Array.from({ length: STRAND_FRAMES }, (_, i) => field(`strands${i}`, opts.light === undefined ? ADD : NORMAL));
  strands.forEach((s, i) => sway([s], { alpha: { from: i ? 1 : 0.15, to: i ? 0.15 : 1 } }, 900));

  // The pieces, each adrift about its own place, and none of the feet.
  const stone = atlas.pieces.map((p) => image(rig, p.name, p.x, p.y));
  atlas.splinters.forEach((p, i) => {
    const splinter = image(rig, p.name, p.x, p.y);
    sway([splinter], { y: `-=${0.07 * size}`, angle: { from: -14, to: 16 } }, 1900 + i * 230, i * 300);
  });
  const light = atlas.pieces.map((p) => image(rig, `${p.name}-light`, p.x, p.y, ADD).setScale(k * LIGHT_SHRINK));
  atlas.pieces.forEach((p, i) => {
    if (PLANTED.includes(p.name)) return;
    const both = [stone[i], light[i]];
    // Further from the ground, further adrift.
    const free = (0.012 + 0.012 * (BOSS_FOOT - p.y)) * size;
    sway(both, { y: `-=${free * 1.6}` }, 1900 + (i % 5) * 170, i * 140);
    sway(both, { x: `+=${(i % 2 ? 1 : -1) * free * 0.7}`, angle: { from: -0.9, to: 0.9 } }, 2700 + (i % 4) * 260, i * 90);
  });
  // The pull of the field runs through all of them at once, except where the
  // light is the material's own. What The Adapted has learned stays lit.
  if (atlas.look.edgeLight === undefined) sway(light, { alpha: { from: atlas.look.network === undefined ? 0.35 : 0.7, to: 1 } }, 1500);

  // Sparks of it let go.
  [-0.62, -0.2, 0.3, 0.66].forEach((x, i) => {
    const mote = image(rig, 'mote', x, 0.2 - (i % 2) * 0.5, ADD).setAlpha(0);
    scene.tweens.add({
      targets: mote,
      y: `-=${1.1 * size}`,
      x: `+=${(i % 2 ? 0.1 : -0.08) * size}`,
      alpha: { from: 0.9, to: 0 },
      scale: { from: k, to: k * 0.4 },
      duration: 2300 + i * 330,
      delay: i * 560,
      repeat: -1,
      ease: 'Sine.easeOut',
    });
  });
  return container;
}

// Where wisps of the dark field come loose, in units.
const WISPS = [[-0.95, -0.5], [0.4, -0.85], [-0.45, -0.8], [0.98, -0.45], [0.02, -0.92], [-0.98, 0.35], [1.0, 0.35]];

// The same golem as a still picture at HUD-icon scale -- the battle turn-order
// preview's row (scenes/battle/hud.ts's drawTurnPreview), where the opponent's
// icon has to be tellable from the player's ordinary `makeCrystal` gem beside
// it. Its atlas carries the whole figure shrunk once to about this size, so
// the row shows the fighter the arena does and costs one image an icon.
export function makeBossIcon(scene: Phaser.Scene, size: number, color: number, variant: CrystalVariant, learned?: number, light?: number): Phaser.GameObjects.Container {
  const container = scene.add.container(0, 0);
  // Half of `size`, so the widest span (BOSS_SILHOUETTE_HALF_WIDTH) lands on
  // the same 0.55x half-width art/crystals.ts's own shapes have at that size
  // -- a boss icon drops into a row laid out for crystal icons without
  // needing spacing of its own. It is set a little low, since the figure
  // reaches further above its own center than below it.
  const unit = size * 0.5;
  const icon = scene.add.image(0, unit * 0.17, golemAtlas(container, color, variant, learned, light).key, 'icon').setOrigin(0.5, ICON_CENTER_Y);
  container.add(icon.setScale((unit * ICON_W) / icon.width));
  return container;
}

// Has a golem's pictures made before it is put anywhere, a few milliseconds in
// every frame: the form The Adapted is about to take, while the glow that hides
// the change still rises, and the rival at the far end of a world. The answer says
// whether they are done.
const AHEAD_MS = 4;
export function paintBossAhead(scene: Phaser.Scene, color: number, variant: CrystalVariant, { learned, light, ms = AHEAD_MS }: { learned?: number; light?: number; ms?: number } = {}): () => boolean {
  return paintAhead(scene, color, variant, learned, light, ms);
}
