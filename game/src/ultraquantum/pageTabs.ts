import Phaser from 'phaser';
import { CANVAS_W } from '../art/perspective';
import type { StoryVersion } from '../data/storyLog';
import { LIST_DETAIL_PANEL_W } from '../scenes/panels/listDetail';
import { armPressGrace, inPressGrace } from '../ui/pressGrace';
import { forFinger, notePx } from '../ui/touch';
import { ON_BUTTON, ON_CHOSEN, PLATE_BUTTON, PLATE_CHOSEN } from '../ui/theme';

// Tabs at the right edge of a panel, one under the other, so that the panel keeps all of
// its room: the versions of a page of the notebook that is told in another way in each
// epoch, and the pages of Bloch (blochTabs.ts).
const TOP = 84;
const TAB_W = 60;
const GAP = 8;
const LEAST_PX = 8;

export interface EdgeTab {
  label: string;
  on: boolean;
  press: () => void;
}

export function addEdgeTabs(scene: Phaser.Scene, container: Phaser.GameObjects.Container, tabs: EdgeTab[], top = TOP) {
  let y = top;
  for (const { label, on, press } of tabs) {
    let px = notePx(scene, 12, 1.15);
    const tab = scene.add
      .text(CANVAS_W / 2 + LIST_DETAIL_PANEL_W / 2 + 3, y, label, {
        fontSize: `${px}px`,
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
        press();
        armPressGrace();
      });
    // A longer word in another language is set smaller.
    while (tab.width > TAB_W && px > LEAST_PX) tab.setFontSize(--px);
    forFinger(tab);
    tab.setFixedSize(TAB_W, tab.height);
    container.add(tab);
    y += tab.height + GAP;
  }
}

export function addPageTabs(scene: Phaser.Scene, container: Phaser.GameObjects.Container, versions: StoryVersion[], chosen: number, choose: (version: number) => void) {
  addEdgeTabs(scene, container, versions.map((version, i) => ({ label: version.reached ? version.tab : '???', on: i === chosen, press: () => choose(i) })));
}
