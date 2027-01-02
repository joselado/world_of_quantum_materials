import type Phaser from 'phaser';
import { onQuantumRoad } from '../data/edition';
import { getPlayerMaterial } from '../data/materials';
import type { GuardianPanelHost } from '../scenes/OverworldScene';
import { changeScene, type Move } from '../ui/sceneChange';
import { ownsAura } from './aura';
import { tellChapters } from './chapterPanel';
import { Ending } from './ending';
import { LAST_WORLD, lastOpponent, paintLastFightAhead } from './lastFight';
import { progressOf } from './progress';
import { showRingPanel } from './ringPanel';
import { LAST_QUANTUM_EPOCH, changeRoad, chooseQuantumEpoch } from './road';
import { addLastScores } from './scores';
import { CHAMBER, LAST_AGAIN, LAST_MEETING, MEETING_TOLD, markTold, wasTold } from './story';
import { storyScreensEnabled } from '../data/settings';

// The ways through the last part of the edition: into the land of the last Lab, which
// OverworldScene shows (labLand.ts), through the great ring at the end of its middle corridor
// into the last fight, and from its end to the ending. The scene of the ending and the music
// join the game when the last Lab is first opened.
function join(scene: Phaser.Scene) {
  if (scene.scene.manager.keys.LastEnding) return;
  addLastScores();
  scene.scene.add('LastEnding', Ending);
}

// Through the portal in the mountain behind World 10, which is the first way onto the
// ultraquantum road: out on the shore of its World 1, where one wakes up in the original one
// too. `move` is the last of the way to it, for whoever walks there.
export function enterUltraworlds(scene: Phaser.Scene, move?: Move) {
  const { registry } = scene.game;
  if (!onQuantumRoad(registry)) changeRoad(registry);
  changeScene(scene, 'Overworld', { world: 1, regenerate: true }, 'fade', { move });
}

// The last Lab lies behind World 10 of the ultraquantum road in its third epoch, from
// wherever it is entered, so that is the road the player finds outside.
export function openLastLab(scene: Phaser.Scene, move?: Move) {
  const { registry } = scene.game;
  join(scene);
  if (!onQuantumRoad(registry)) changeRoad(registry);
  chooseQuantumEpoch(registry, LAST_QUANTUM_EPOCH);
  changeScene(scene, 'Overworld', { lab: true }, 'fade', { move });
}

// Through the ring. Whoever owns the Ultraquantum Aura chooses first (ringPanel.ts). For
// anybody else the last fight begins at once, and the first time after the chapter of the Core.
// A won fight whose ending was not seen leads to the ending. `leave` holds the scene and gives
// back what keeps the land, which a fight comes back to, once nothing of it is seen. `back` is for whoever turns around at the panel.
export function enterCore(scene: GuardianPanelHost, leave: () => () => void, back: () => void) {
  const { registry } = scene.game;
  const { met, finished } = progressOf(registry);
  if (met && !finished) {
    return changeScene(scene, 'LastEnding', undefined, 'fade', { covered: leave() });
  }
  const begin = () => {
    const start = () => startLastFight(scene, leave());
    const untold = wasTold(registry, CHAMBER.id) ? [] : [CHAMBER];
    if (untold.length) scene.closeDialogue();
    tellChapters(scene, untold, start, { low: true }, (panel) => {
      scene.dialogueContainer = panel;
      scene.dialogueActive = !!panel;
    });
  };
  if (ownsAura(registry)) showRingPanel(scene, begin, back);
  else begin();
  if (scene.dialogueActive) paintLastFightAhead(scene, () => scene.dialogueActive);
}

export function startLastFight(scene: Phaser.Scene, covered?: () => void) {
  join(scene);
  // Both lives are full when it begins.
  const { registry } = scene.game;
  registry.set('playerHp', 0);
  // She speaks first, in full the first time and with one line after that. The notebook keeps
  // the talk from here on, also for whoever skips it or has the Story Screens off.
  const meeting = !storyScreensEnabled(registry) ? undefined : wasTold(registry, MEETING_TOLD) ? LAST_AGAIN : LAST_MEETING;
  markTold(registry, MEETING_TOLD);
  changeScene(scene, 'Battle', { ultraquantum: true, guardian: 'last', world: LAST_WORLD, wild: lastOpponent(getPlayerMaterial(registry)), isRival: true, attackMultiplier: 1, meeting }, 'facets', { covered });
}
