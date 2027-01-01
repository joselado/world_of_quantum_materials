import Phaser from 'phaser';
import { onKeyPress } from '../../ui/keys';
import { GOLD_ACCENT } from '../../ui/theme';
import { SCENE_GRACE_MS, armPressGrace, inPressGrace } from '../../ui/pressGrace';
import { CANVAS_H, CANVAS_W } from '../../art/perspective';
import { keepUntilAnswered } from './scrim';

// After a wrong answer the panel stays: the right one gets a line of light around it,
// everything else that could be pressed goes dim, and one press anywhere, Space or Enter goes on. So a
// question that was missed still teaches its answer. A right answer needs none of this
// and goes on at once.
export function showRightAnswer(scene: Phaser.Scene, panel: Phaser.GameObjects.Container, right: Phaser.GameObjects.Text | Phaser.GameObjects.Container, goOn: () => void) {
  // The answer is given, so nothing leads out of the panel but the press.
  keepUntilAnswered(panel);
  for (const other of panel.list as Phaser.GameObjects.Text[]) {
    if (other !== right && other.input?.enabled) other.disableInteractive().setAlpha(0.35);
  }

  const { x, y, width, height } = right.getBounds();
  const light = scene.add.graphics();
  light.lineStyle(6, GOLD_ACCENT, 0.25).strokeRoundedRect(x - panel.x - 4, y - panel.y - 4, width + 8, height + 8, 10);
  light.lineStyle(2, GOLD_ACCENT, 1).strokeRoundedRect(x - panel.x - 3, y - panel.y - 3, width + 6, height + 6, 9);

  let gone = false;
  const press = () => {
    if (gone || inPressGrace()) return;
    gone = true;
    goOn();
  };
  // After the key the grace is the longer one, as after every page (ui/onlyButton.ts).
  const keys = ['SPACE', 'ENTER'].map((key) =>
    onKeyPress(scene, key, () => {
      if (gone || inPressGrace()) return;
      press();
      armPressGrace(SCENE_GRACE_MS);
    })
  );
  panel.once(Phaser.GameObjects.Events.DESTROY, () => keys.forEach((drop) => drop()));
  const anywhere = scene.add
    .zone(CANVAS_W / 2 - panel.x, CANVAS_H / 2 - panel.y, CANVAS_W, CANVAS_H)
    .setInteractive({ useHandCursor: true })
    .on('pointerdown', press);
  panel.addAt(anywhere, 1);
  panel.add(light);
  right.off('pointerdown').on('pointerdown', press);
  armPressGrace();
}
