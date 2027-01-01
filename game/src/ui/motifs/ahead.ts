import type Phaser from 'phaser';
import { getPlayerMaterial } from '../../data/materials';
import type { Material } from '../../data/types';
import type { WorldLight } from '../../data/edition';
import { sliceOf } from '../../art/steps';
import type { Steps } from '../../art/steps';
import { motifOf, motifSteps } from './motif';
import type { Fight } from './motif';

// Which motif a fight has, from what the fight begins with, and its picture before it begins.

export interface Road {
  light?: WorldLight | null;
  isRival?: boolean;
}
// In the morning after the ending the worlds have their own colours again, and the motifs of the normal ones.
export const motifOn = (scene: Phaser.Scene, { light, isRival = false }: Road) => motifOf(scene, { quantum: !!light && light !== 'morning', golem: isRival });
export const fightOf = ({ registry }: Phaser.Scene, { wild, world }: { wild: Material; world: number }): Fight => ({ color: wild.color, own: getPlayerMaterial(registry).color, world });

export const paintMotif = (scene: Phaser.Scene, road: Road): Steps<void> => motifSteps(scene, motifOn(scene, road));

// The same a little in every frame, for a fight that no panel comes before. It begins once the scene has come in.
const AFTER_MS = 500;
export function paintMotifAhead(scene: Phaser.Scene, road: Road) {
  scene.time.delayedCall(AFTER_MS, () => {
    const work = paintMotif(scene, road);
    const step = () => {
      const until = performance.now() + sliceOf(scene);
      while (performance.now() < until) if (work.next().done) return void scene.events.off('update', step);
    };
    scene.events.on('update', step);
    scene.events.once('shutdown', () => scene.events.off('update', step));
  });
}
