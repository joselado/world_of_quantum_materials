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

// Puts it around a crystal of this size, once its film is painted. That takes one drawing
// a frame, so no frame waits for it. `room` is what is free over the crystal, in a pane.
export function addAura(scene: Phaser.Scene, crystal: Phaser.GameObjects.Container, color: number, size: number, room?: number) {
  const show = () => {
    if (!paintWhirl(scene.textures, color)) return;
    scene.events.off('update', show);
    addWhirl(scene, crystal, color, size, false, room);
  };
  scene.events.on('update', show);
  const stop = () => scene.events.off('update', show);
  crystal.once('destroy', stop);
  scene.events.once('shutdown', stop);
}
