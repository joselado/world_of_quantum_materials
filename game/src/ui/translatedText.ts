import Phaser from 'phaser';
import { sourceOf, tr } from '../i18n';
import { accentRoom, hasAccents } from './gameFont';

// Every Text drawn in the language of the game (src/i18n). A Text is given its
// string in one place, `setText`, which its constructor calls too, so a label
// written in English anywhere in the game is looked up here and measured,
// wrapped and drawn in the translation.
//
// Its `text` still answers with the English it was given: code that compares a
// label with the one it is about to set, and the check scripts that look for a
// button by its words, work the same in every language.

interface Drawn {
  _text: string;
  _source?: string;
  // What was added above the text for its accents.
  _accentRoom?: number;
}

// A label is cut at the height of the font's plain capitals (ui/gameFont.ts),
// so the dots of an Ä in its first line would be cut off. A label that has
// one there, and no plate whose padding holds them, is given their height.
function makeRoomForAccents(text: Phaser.GameObjects.Text) {
  const drawn = text as unknown as Drawn;
  const pad = text.padding as { left: number; right: number; top: number; bottom: number };
  const own = pad.top - (drawn._accentRoom ?? 0);
  const need = accentRoom(text.getWrappedText()[0] ?? '', text.style as unknown as Parameters<typeof accentRoom>[1]);
  const room = Math.max(0, need - own);
  if (room === (drawn._accentRoom ?? 0)) return;
  drawn._accentRoom = room;
  text.setPadding(pad.left, own + room, pad.right, pad.bottom);
}

let verbatim = false;

// Runs `draw` with every string taken as it is: for the pieces of a formula
// (ui/mathtext.ts), which are cut from a text already translated.
export function drawVerbatim<T>(draw: () => T): T {
  const before = verbatim;
  verbatim = true;
  try {
    return draw();
  } finally {
    verbatim = before;
  }
}

export function installTranslatedText(): void {
  const proto = Phaser.GameObjects.Text.prototype;
  const setText = proto.setText;
  proto.setText = function (this: Phaser.GameObjects.Text, value: string | string[]) {
    const drawn = this as unknown as Drawn;
    const given = Array.isArray(value) ? value.join('\n') : value;
    if (verbatim || typeof given !== 'string') {
      drawn._source = undefined;
      return setText.call(this, value);
    }
    const shown = tr(given);
    drawn._source = shown === given ? sourceOf(given) : given;
    setText.call(this, shown);
    if (drawn._accentRoom || hasAccents(shown)) makeRoomForAccents(this);
    return this;
  };
  Object.defineProperty(proto, 'text', {
    configurable: true,
    enumerable: true,
    get(this: Drawn) {
      return this._source ?? this._text;
    },
    set(this: Phaser.GameObjects.Text, value: string) {
      this.setText(value);
    },
  });
}
