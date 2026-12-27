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

// Puts the icon in front of `label`. `size` is the icon's height over the
// label's own; the cloud is soft, so it may stand a little outside the plate.
export function addQumatessenceIcon(label: Phaser.GameObjects.Text, size = 1.15): Phaser.GameObjects.Text {
  const pad = label.padding as unknown as { left: number; right: number; top: number; bottom: number };
  const { left, right, top, bottom } = pad;
  const px = parseFloat(String(label.style.fontSize));
  const room = Math.round(px * 1.15);
  label.setPadding({ left: left + room, right, top, bottom });
  const icon = new QumatessenceIcon(label.scene);
  decorateText(label, (mode, renderer, camera, parentMatrix) => {
    icon.draw(mode, renderer, camera, parentMatrix, {
      x: label.x - label.displayOriginX * label.scaleX + (left + room / 2 - 1) * label.scaleX,
      y: label.y - label.displayOriginY * label.scaleY + (label.height / 2) * label.scaleY,
      size: Math.min(label.height, px * 1.6) * size * label.scaleY,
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
