import type Phaser from 'phaser';
import { say } from '../i18n';
import { QumatessenceIcon } from '../art/tokens';
import { DISPLAY_FONT_FAMILY } from './gameFont';
import { decorateText } from './plates';
import { fontPx } from './text';
import { GOLD_ACCENT_HEX, HUD_PLATE } from './theme';

// A quantity of qumatessence, written as its icon (art/tokens.ts) and a
// number. The label stays an ordinary Text, so everything that places, hides
// or measures it goes on working; the icon stands in padding on its left.

// In letter heights: the room before the first word, and the largest the cloud is drawn
// there. At the widest moment of its breath it still ends before the word.
const ICON_ROOM = 1.3;
const ICON_MAX = 1.4;

// Puts the icon in front of `label`. `size` is the icon's height over the
// label's own; the cloud is soft, so it may stand a little outside the plate.
export function addQumatessenceIcon(label: Phaser.GameObjects.Text, size = 1.15): Phaser.GameObjects.Text {
  const pad = label.padding as unknown as { left: number; right: number; top: number; bottom: number };
  const { left, right, top, bottom } = pad;
  const px = parseFloat(String(label.style.fontSize));
  const room = Math.round(px * ICON_ROOM);
  label.setPadding({ left: left + room, right, top, bottom });
  const icon = new QumatessenceIcon(label.scene);
  // Before the first word: the middle of the first line, and how far that line is
  // set in from the widest one, with the height (`tall`) that the label has with that
  // line alone. Measured anew only when the label changes.
  let seen = { width: 0, height: 0, text: '' };
  let first = { x: 0, y: 0, tall: 0 };
  const firstLine = () => {
    const { width, height, text } = label;
    if (width === seen.width && height === seen.height && text === seen.text) return first;
    seen = { width, height, text };
    const lines = label.getWrappedText();
    const line = (label.height - top - bottom - label.lineSpacing * (lines.length - 1)) / lines.length;
    const widths = lines.map((words) => label.context.measureText(words).width);
    const inset = label.style.align === 'center' ? (Math.max(...widths) - widths[0]) / 2 : 0;
    first = { x: left + inset + room / 2 - 1, y: top + line / 2, tall: label.height - (line + label.lineSpacing) * (lines.length - 1) };
    return first;
  };
  decorateText(label, (mode, renderer, camera, parentMatrix) => {
    const { x, y, tall } = firstLine();
    icon.draw(mode, renderer, camera, parentMatrix, {
      x: label.x + (x - label.displayOriginX) * label.scaleX,
      y: label.y + (y - label.displayOriginY) * label.scaleY,
      size: Math.min(tall, px * ICON_MAX) * size * label.scaleY,
      alpha: label.alphaTopLeft,
      scrollFactorX: label.scrollFactorX,
      scrollFactorY: label.scrollFactorY,
    });
  });
  label.once('destroy', () => icon.destroy());
  return label;
}

// The balance in the top left corner of the Lab and of every world, with the
// word beside the icon so that a new player knows what the number counts.
export function addQumatessenceCounter(scene: Phaser.Scene, x: number, y: number, amount: number): Phaser.GameObjects.Text {
  const counter = scene.add.text(x, y, '', {
    fontSize: fontPx(scene, 14),
    fontFamily: DISPLAY_FONT_FAMILY,
    color: GOLD_ACCENT_HEX,
    backgroundColor: HUD_PLATE,
    padding: { x: 9, y: 3 },
  });
  setQumatessence(counter, amount);
  return addQumatessenceIcon(counter);
}

const AMOUNT = 'amount';
const BRIEF = 'brief';

export function setQumatessence(counter: Phaser.GameObjects.Text, amount: number) {
  counter.setData(AMOUNT, amount);
  counter.setText(counter.getData(BRIEF) ? String(amount) : say('Qumatessence {n}', { n: amount }));
}

// Only the icon and the number, for as long as the counter rides on a panel
// (scenes/panels/scrim.ts), where room is short and the prices beside it say
// what it counts.
export function setQumatessenceBrief(counter: Phaser.GameObjects.Text, brief: boolean) {
  counter.setData(BRIEF, brief);
  setQumatessence(counter, counter.getData(AMOUNT) as number);
}
