import Phaser from 'phaser';
import { CANVAS_W } from '../art/perspective';
import type { StoryVersion } from '../data/storyLog';
import { LIST_DETAIL_PANEL_W } from '../scenes/panels/listDetail';
import { armPressGrace, inPressGrace } from '../ui/pressGrace';
import { forFinger, notePx } from '../ui/touch';
import { ON_BUTTON, ON_CHOSEN, PLATE_BUTTON, PLATE_CHOSEN } from '../ui/theme';

// The tabs of a page of the notebook that is told in another way in each epoch.
// They stand at the right edge of the panel, like the tab of a guardian with
// ultraquantum offers, so the page keeps all of its room.
const TOP = 84;
const TAB_W = 60;
const GAP = 8;

export function addPageTabs(scene: Phaser.Scene, container: Phaser.GameObjects.Container, versions: StoryVersion[], chosen: number, choose: (version: number) => void) {
  let y = TOP;
  versions.forEach((version, i) => {
    const on = i === chosen;
    const tab = scene.add
      .text(CANVAS_W / 2 + LIST_DETAIL_PANEL_W / 2 + 3, y, version.reached ? version.tab : '???', {
        fontSize: `${notePx(scene, 12, 1.15)}px`,
        fontStyle: 'bold',
        color: on ? ON_CHOSEN : ON_BUTTON,
        backgroundColor: on ? PLATE_CHOSEN : PLATE_BUTTON,
        align: 'center',
        padding: { x: 3, y: 9 },
      })
      .setOrigin(0, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        if (on || inPressGrace()) return;
        choose(i);
        armPressGrace();
      });
    forFinger(tab);
    tab.setFixedSize(TAB_W, tab.height);
    container.add(tab);
    y += tab.height + GAP;
  });
}
