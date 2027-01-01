import Phaser from 'phaser';
import { CANVAS_W } from '../art/perspective';
import type { StoryVersion } from '../data/storyLog';
import { LIST_DETAIL_PANEL_W, listDetailColumns } from '../scenes/panels/listDetail';
import { besideTheRows } from '../ui/keyLight';
import { armPressGrace, inPressGrace } from '../ui/pressGrace';
import { forFinger, notePx } from '../ui/touch';
import { ON_BUTTON, ON_CHOSEN, PLATE_BUTTON, PLATE_CHOSEN } from '../ui/theme';

// Tabs at the right edge of a panel, one under the other, so that the panel keeps all of
// its room: the versions of a page of the notebook that is told in another way in each
// epoch.
const TOP = 84;
const TAB_W = 60;
const GAP = 8;
const LEAST_PX = 8;

export interface PageTab {
  label: string;
  on: boolean;
  press: () => void;
}

export function addEdgeTabs(scene: Phaser.Scene, container: Phaser.GameObjects.Container, tabs: PageTab[], top = TOP) {
  let px = notePx(scene, 12, 1.15);
  const made = tabs.map(({ label, on, press }) =>
    scene.add
      .text(CANVAS_W / 2 + LIST_DETAIL_PANEL_W / 2 + 3, 0, label, {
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
      })
  );
  // A longer word in another language sets the whole column smaller.
  while (px > LEAST_PX && made.some((tab) => tab.width > TAB_W)) {
    px -= 1;
    made.forEach((tab) => tab.setFontSize(px));
  }
  let y = top;
  for (const tab of made) {
    forFinger(tab.setY(y));
    tab.setFixedSize(TAB_W, tab.height);
    container.add(besideTheRows(tab));
    y += tab.height + GAP;
  }
}

// The pages of a panel side by side. In a guardian's panel they stand at the foot of its
// header, over the right column: the ordinary offers and the ultraquantum ones, or the
// places of Bloch. `span` says where they stand in any other panel. The one that is shown
// stands on the chosen plate. The two forms of a move are such a pair too (moveForms.ts).
const BUTTON_W = 124;
const BUTTON_GAP = 7;

export function addPageButtons(scene: Phaser.Scene, container: Phaser.GameObjects.Container, tabs: PageTab[], bottom: number, span?: { center: number; width: number }): Phaser.GameObjects.Text[] {
  const { rightColCenterX, rightColW } = span ? { rightColCenterX: span.center, rightColW: span.width } : listDetailColumns(CANVAS_W / 2 - LIST_DETAIL_PANEL_W / 2);
  const width = Math.min(BUTTON_W, Math.floor((rightColW - (tabs.length - 1) * BUTTON_GAP) / tabs.length));
  const left = rightColCenterX - (tabs.length * (width + BUTTON_GAP) - BUTTON_GAP) / 2;
  return tabs.map(({ label, on, press }, i) => {
    let px = notePx(scene, 13, 1.2);
    const button = scene.add
      .text(left + i * (width + BUTTON_GAP), 0, label, {
        fontSize: `${px}px`,
        fontStyle: 'bold',
        color: on ? ON_CHOSEN : ON_BUTTON,
        backgroundColor: on ? PLATE_CHOSEN : PLATE_BUTTON,
        align: 'center',
        padding: { x: 4, y: 5 },
      })
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        if (on || inPressGrace()) return;
        press();
        armPressGrace();
      });
    while (button.width > width && px > LEAST_PX) button.setFontSize(--px);
    forFinger(button);
    button.setFixedSize(width, button.height);
    container.add(besideTheRows(button).setY(bottom - button.height));
    return button;
  });
}

export function addPageTabs(scene: Phaser.Scene, container: Phaser.GameObjects.Container, versions: StoryVersion[], chosen: number, choose: (version: number) => void) {
  addEdgeTabs(scene, container, versions.map((version, i) => ({ label: version.reached ? version.tab : '???', on: i === chosen, press: () => choose(i) })));
}
