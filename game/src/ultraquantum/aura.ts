import type Phaser from 'phaser';
import { isUltraposition } from '../data/edition';
import { progressOf } from './progress';
import { addWhirl, paintWhirl } from './whirl';

// The Ultraquantum Aura, the last thing that a run earns. While the player wears it the
// ultraquantum state does not end: each fight begins in it and the meter stays full
// (battle.ts). It is the whirl of the state itself, around the player's crystal in the
// Lab and on the road too, and it stands among the abilities. It is given by the ending,
// or by Ultraposition Mode from the start, and switched at the great ring of the last Lab (ringPanel.ts).

type Registry = Pick<Phaser.Data.DataManager, 'get'>;

export const ownsAura = (registry: Registry): boolean => progressOf(registry).finished || isUltraposition();
export const wearsAura = (registry: Registry): boolean => progressOf(registry).permanent;

export const AURA = {
  id: 'ultraquantumAura',
  name: 'Ultraquantum Aura',
  description: 'All ten worlds keep step with you, and your superposition does not end. Each fight begins in the ultraquantum state, and the meter stays full.',
  slot: 'It takes no slot.',
  where: 'Switch it on and off at the gate, at the end of the middle corridor of the Ultralab.',
};

// Puts it around a crystal of this size. `room` is what is free over the crystal, in a pane.
export function addAura(scene: Phaser.Scene, crystal: Phaser.GameObjects.Container, color: number, size: number, room?: number) {
  oncePainted(scene, crystal, color, () => addWhirl(scene, crystal, color, size, false, room));
}

// How much larger than the crystal of a golem its whirl is (art/boss.ts), in its fight and on the road.
export const GOLEM_WHIRL = 74 / 64;
const GOLEM_COMES_MS = 900;
// The state around a golem that stands on the road, the ribbons and the ring without the
// light between them, which costs more than both and would wash out the golem before a pale
// sky. It comes slowly, since the golem is in sight before its film is painted.
export function addGolemAura(scene: Phaser.Scene, golem: Phaser.GameObjects.Container, color: number, size: number) {
  oncePainted(scene, golem, color, () => {
    const { parts } = addWhirl(scene, golem, color, size * GOLEM_WHIRL, false, Infinity, false);
    scene.tweens.add({ targets: parts, alpha: { from: 0, to: 1 }, duration: GOLEM_COMES_MS, ease: 'Sine.easeOut' });
  });
}

// Painting the film takes one drawing a frame, so no frame waits for it.
function oncePainted(scene: Phaser.Scene, crystal: Phaser.GameObjects.Container, color: number, add: () => void) {
  const show = () => {
    if (!paintWhirl(scene.textures, color)) return;
    scene.events.off('update', show);
    add();
  };
  scene.events.on('update', show);
  const stop = () => scene.events.off('update', show);
  crystal.once('destroy', stop);
  scene.events.once('shutdown', stop);
}
