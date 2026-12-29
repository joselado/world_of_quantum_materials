import type Phaser from 'phaser';
import { getPlayerMaterial } from '../data/materials';
import { changeScene } from '../ui/sceneChange';
import { Ending } from './ending';
import { LAST_WORLD, lastOpponent } from './lastFight';
import { LAST_LAB_KEY, LastLab } from './lastLab';
import { addLastScores } from './scores';

// The ways through the last part of the edition: into the land of the last Lab, which
// OverworldScene shows (labLand.ts), through the magnet at its end into the chamber,
// from there to the last fight, and from its end to the ending. Their scenes and their
// music join the game when the last Lab is first opened.
function join(scene: Phaser.Scene) {
  const { manager } = scene.scene;
  if (manager.keys[LAST_LAB_KEY]) return;
  addLastScores();
  scene.scene.add(LAST_LAB_KEY, LastLab);
  scene.scene.add('LastEnding', Ending);
}

export function openLastLab(scene: Phaser.Scene) {
  join(scene);
  changeScene(scene, 'Overworld', { lab: true });
}

export function openChamber(scene: Phaser.Scene) {
  join(scene);
  changeScene(scene, LAST_LAB_KEY);
}

export function startLastFight(scene: Phaser.Scene) {
  join(scene);
  // Both lives are full when it begins.
  scene.game.registry.set('playerHp', 0);
  changeScene(scene, 'Battle', { ultraquantum: true, guardian: 'last', world: LAST_WORLD, wild: lastOpponent(getPlayerMaterial(scene.game.registry)), isRival: true, attackMultiplier: 1, after: LAST_LAB_KEY }, 'facets');
}
