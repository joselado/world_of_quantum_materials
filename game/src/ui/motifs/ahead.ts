import type Phaser from 'phaser';
import { CANVAS_H, CANVAS_W } from '../../config/screen';
import { edition } from '../../data/edition';
import type { WorldLight } from '../../data/edition';
import { getPlayerMaterial } from '../../data/materials';
import type { Material } from '../../data/types';
import { sliceOf } from '../../art/steps';
import type { Steps } from '../../art/steps';
import { BOSS_OPPONENT_POS, OPPONENT_POS, PLAYER_POS } from '../../scenes/battle/hud';
import { motifOf, motifSteps } from './motif';
import type { Fight, Point } from './motif';

// Which motif a fight has, from what the fight begins with, and its picture before it begins.

export interface Road {
  light?: WorldLight | null;
  isRival?: boolean;
  // Which fight of the edition with one that is no crystal: with a mirage on the road or in the last Lab, or the last one.
  guardian?: 'road' | 'lab' | 'last';
  world?: number;
  // With the golem of a portal, which is another one.
  portal?: string;
}
// The Quantum Adapted stands at the end of this world of the original road.
const LAST_WORLD = 10;
// In the morning after the ending the worlds have their own colours again, and the motifs of the normal ones.
export function motifOn(scene: Phaser.Scene, { light, isRival = false, guardian, world, portal }: Road) {
  const quantum = guardian === 'last' || (!!light && light !== 'morning');
  return motifOf(scene, { quantum, golem: isRival, last: guardian === 'last' || (isRival && !quantum && !portal && world === LAST_WORLD) });
}

// The name of the picture of the opponent in the panel before a fight.
export const FOE_PICTURE = 'foe-picture';
// Where that picture is, or null on a page without one.
export function pictureIn(panel: Phaser.GameObjects.Container): Point | null {
  for (const child of panel.list) {
    if (child.name === FOE_PICTURE) {
      const { tx: x, ty: y } = (child as Phaser.GameObjects.Container).getWorldTransformMatrix();
      return { x, y };
    }
    const inner = (child as Phaser.GameObjects.Container).list && pictureIn(child as Phaser.GameObjects.Container);
    if (inner) return inner;
  }
  return null;
}

// Where the two are on the screen that the fight breaks in over. One that is not seen there has the
// place that it has in the fight.
export interface Seen {
  foe?: Point | null;
  own?: Point | null;
}
const inFrame = ({ x, y }: Point): Point => ({ x: Math.max(0, Math.min(CANVAS_W, x)), y: Math.max(0, Math.min(CANVAS_H, y)) });
export function fightOf({ registry }: Phaser.Scene, { wild, world, isRival, guardian }: Road & { wild: Material; world: number }, { foe, own }: Seen): Fight {
  const mirage = guardian === 'road' || guardian === 'lab' ? edition()?.MIRAGE_AT : null;
  const stands = mirage ?? (isRival ? BOSS_OPPONENT_POS : OPPONENT_POS);
  return { color: wild.color, own: getPlayerMaterial(registry).color, world, foeFrom: inFrame(foe ?? stands), foeTo: stands, ownFrom: inFrame(own ?? PLAYER_POS) };
}

export const paintMotif = (scene: Phaser.Scene, road: Road): Steps<void> => motifSteps(scene, motifOn(scene, road));

// The same a little in every frame, for a fight that no panel of this scene works ahead for. It begins once the scene has
// come in.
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
