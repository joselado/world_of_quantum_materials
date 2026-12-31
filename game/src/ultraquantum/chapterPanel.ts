import type Phaser from 'phaser';
import { CANVAS_H, CANVAS_W } from '../config/screen';
import { storyScreensEnabled } from '../data/settings';
import { spaceForOnlyButton } from '../ui/onlyButton';
import { makePrimary } from '../ui/plates';
import { armPressGrace, inPressGrace } from '../ui/pressGrace';
import { ON_BUTTON, MENU_BORDER, PLATE_BUTTON } from '../ui/theme';
import { NEXT_LABEL, fitProseToBudget, fontScale } from '../ui/text';
import { forFinger } from '../ui/touch';
import { addPanelFrame } from '../ui/waveFrame';
import { markTold, type Chapter } from './story';

// A chapter of the last part of the edition on a panel, for the last Lab, the last
// fight and the ending: the same block of text on all of them. The text comes up
// slowly, and the buttons are there from the start for a player in a hurry.

const PANEL_W = 760;
const MARGIN = 18;
const COMES_MS = 700;

export interface ChapterButton {
  label: string;
  onPress: () => void;
}
export interface ChapterLook {
  // Where the panel stands: in the middle, or low, so that what the text is about
  // is seen over it.
  low?: boolean;
  last?: string;
  // More to choose from, after the button that goes on.
  more?: ChapterButton[];
}

// Hears of each panel as it comes, and of none once the last has gone.
export type Opened = (panel: Phaser.GameObjects.Container | undefined) => void;

export function showChapter(scene: Phaser.Scene, chapter: Pick<Chapter, 'title' | 'paragraphs'>, onDone: () => void, look: ChapterLook = {}, open: Opened = () => {}): Phaser.GameObjects.Container {
  const { low = false, last = 'Onward', more = [] } = look;
  const container = scene.add.container(0, 0).setDepth(100);
  const scale = Math.min(fontScale(scene), 1.6);
  const wrap = PANEL_W - 64;
  const title = scene.add
    .text(CANVAS_W / 2, 14, chapter.title, { fontSize: `${Math.round(15 * scale)}px`, fontStyle: 'bold', color: '#ffffff', align: 'center', wordWrap: { width: wrap } })
    .setOrigin(0.5, 0);
  const text = scene.add
    .text(CANVAS_W / 2, title.y + title.height + 10, '', { fontSize: `${Math.round(12 * scale)}px`, color: '#e9e2ff', align: 'center', wordWrap: { width: wrap }, lineSpacing: 5 })
    .setOrigin(0.5, 0);
  container.add([title, text]);

  let onward = onDone;
  const buttons = [{ label: last, onPress: () => onward() }, ...more].map(({ label, onPress }) =>
    forFinger(
      scene.add
        .text(0, 0, label, { fontSize: `${Math.round(13 * scale)}px`, color: ON_BUTTON, backgroundColor: PLATE_BUTTON, padding: { x: 18, y: 6 }, align: 'center' })
        .setOrigin(0.5, 0)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => {
          if (inPressGrace()) return;
          container.destroy(true);
          armPressGrace();
          onPress();
        })
    )
  );
  container.add(buttons);
  // What does not fit goes on on a further panel, and the choices stand there.
  const rest = fitProseToBudget(text, chapter.paragraphs, CANVAS_H - 2 * MARGIN - text.y - buttons[0].height - 28, 11);
  if (rest.length) {
    onward = () => showChapter(scene, { title: chapter.title, paragraphs: rest }, onDone, look, open);
    buttons[0].setText(NEXT_LABEL);
    buttons.splice(1).forEach((button) => button.destroy());
  }
  makePrimary(buttons[0]);
  // In one row, and smaller where the row is wider than the panel.
  const gap = 14;
  const width = () => buttons.reduce((sum, b) => sum + b.width, gap * (buttons.length - 1));
  for (let px = Math.round(13 * scale); width() > wrap && px > 10; px--) buttons.forEach((b) => b.setFontSize(`${px - 1}px`));
  const top = text.y + text.height + 14;
  let x = CANVAS_W / 2 - width() / 2;
  for (const button of buttons) {
    button.setPosition(Math.round(x + button.width / 2), top);
    x += button.width + gap;
  }
  const height = top + Math.max(...buttons.map((b) => b.height)) + 14;
  container.addAt(addPanelFrame(scene, CANVAS_W / 2, height / 2, PANEL_W, height, MENU_BORDER), 0);
  container.setY(low ? CANVAS_H - MARGIN - height : Math.max(MARGIN, Math.round((CANVAS_H - height) / 2)));
  // Its text is laid out in this frame, and its frame painted in the next one.
  container.setVisible(false);
  scene.time.delayedCall(0, () => container.setVisible(true));
  text.setAlpha(0);
  title.setAlpha(0);
  scene.tweens.add({ targets: title, alpha: 1, duration: COMES_MS, ease: 'Sine.easeOut' });
  scene.tweens.add({ targets: text, alpha: 1, duration: COMES_MS * 1.5, delay: 250, ease: 'Sine.easeOut' });
  armPressGrace();
  spaceForOnlyButton(scene, container);
  open(container);
  return container;
}

// Chapters one after another, each marked as told when it is left. With Story
// Screens off they are only marked.
export function tellChapters(scene: Phaser.Scene, chapters: Chapter[], onDone: () => void, look: ChapterLook = {}, open: Opened = () => {}) {
  const [chapter, ...rest] = chapters;
  if (!chapter) return onDone();
  const told = () => {
    markTold(scene.game.registry, chapter.id);
    open(undefined);
    tellChapters(scene, rest, onDone, look, open);
  };
  if (!storyScreensEnabled(scene.game.registry)) return told();
  showChapter(scene, chapter, told, look, open);
}
