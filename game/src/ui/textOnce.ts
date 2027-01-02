import Phaser from 'phaser';
import { isMeasuring, measureOnly } from './text';

// Every Text is drawn once when it is made. Phaser's constructor sets the words, the
// padding, the line spacing and the letter spacing one after another, and each of them
// draws the whole label and sends it to the graphics card. Here the constructor only
// stores them, and the label is drawn at its end, before `add.text` returns, so its
// size is there for the layout of whoever made it.
//
// Installed after everything else that wraps `updateText` (main.ts), so that none of
// it runs for a drawing that is left out.
type UpdateText = (this: Phaser.GameObjects.Text) => Phaser.GameObjects.Text;
type Factory = Phaser.GameObjects.GameObjectFactory & { scene: Phaser.Scene; displayList: Phaser.GameObjects.DisplayList };

export function installTextOnce(): void {
  const proto = Phaser.GameObjects.Text.prototype as unknown as { updateText: UpdateText };
  let making = false;

  const updateText = proto.updateText;
  proto.updateText = function () {
    return making ? this : updateText.call(this);
  };

  Phaser.GameObjects.GameObjectFactory.prototype.text = function (this: Factory, x, y, words, style) {
    const outer = making;
    making = true;
    let text: Phaser.GameObjects.Text;
    try {
      text = new Phaser.GameObjects.Text(this.scene, x, y, words, style ?? {});
      making = false;
      if (isMeasuring()) measureOnly(text);
      text.updateText();
    } finally {
      making = outer;
    }
    return this.displayList.add(text) as Phaser.GameObjects.Text;
  };
}
