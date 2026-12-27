import Phaser from 'phaser';
import regularUrl from './fonts/game-regular.woff2';
import italicUrl from './fonts/game-italic.woff2';
import boldUrl from './fonts/game-bold.woff2';
import symbolsUrl from './fonts/symbols-regular.woff2';
import symbolsBoldUrl from './fonts/symbols-bold.woff2';
import displayUrl from './fonts/display.woff2';
import logoUrl from './fonts/logo.woff2';
import { PLATE_BUTTON, PLATE_CHOSEN, PLATE_IDLE, PLATE_PRIMARY } from './theme';

// The faces the game is set in, carried by the game itself: one for every
// sentence, and a second for headings and buttons (DISPLAY_FONT_FAMILY below).
//
// A Text that names no family is drawn in whatever the machine calls
// "Courier", which is a different face on every operating system, thin on
// most of them, and absent on some. So the game ships one monospace face and
// makes it the default: the same glyphs, the same widths and the same line
// heights on every machine a player opens it on.
//
// The face is JetBrains Mono NL 2.304 (the cut without ligatures, so `->` and
// `!=` stay the characters that were typed), regular, italic and bold, under
// the SIL Open Font License (fonts/OFL.txt; the files carry the same notice
// in their own name table). Each file is a subset holding the characters the
// game's text can contain -- Latin with its accents, Greek, the super- and
// subscripts of a chemical formula, arrows, the mathematical operators -- at
// about 30 kB a style; DEVELOPMENT.md's "The game's typefaces" says how the
// subset is made.
//
// The characters of the game's text that face lacks (the sparkle glyphs and
// the star, the proportional-to sign, the superscript minus of an anion, the
// subscript and superscript letters) are carried too, in a second face that
// stands behind the first in the stack: a subset of DejaVu Sans Mono 2.37
// holding exactly those characters, regular and bold (fonts/
// DEJAVU-LICENSE.txt). It is drawn at SYMBOLS_SIZE_ADJUST, the size at which
// its advance equals the first face's, so a column padded with spaces stays
// a column whichever face a character came from; at that size every glyph in
// it stands inside ASCENT and DESCENT. It is registered under a name of the
// game's own, not as DejaVu Sans Mono, which ui/mathtext.ts's formula stack
// asks for by name and has to keep getting from the machine.
//
// It stays a monospace on purpose: panels pad columns with spaces and
// measure wraps by the character, and the advance is the same 0.6 em
// Courier's is before the adjustment below.
//
// Size. Every font size in the game is written for Courier's proportions,
// which is also the fallback, and at the same nominal size this face is much
// larger on the body (an x-height of 0.55 em against about 0.43). So it is
// drawn at SIZE_ADJUST of the size a style asks for: a line comes out as
// tall as a Courier line to within a pixel, a string a little narrower than
// the same string in Courier rather than wider, and the letters still larger
// than Courier's.
//
// Vertical metrics. Phaser measures a font's ascent and descent by asking
// the browser for the bounding box of a test string, and that answer moves:
// by a pixel between operating systems, and in Chrome by a pixel on one
// machine depending on whether the canvas has been resized. Every panel
// stacks its content by those numbers. Since the face is known, they are
// computed from it instead (ASCENT and DESCENT, in em of the size asked
// for), so a panel that fits here fits everywhere.
const FACE = 'WQM Mono';
const SIZE_ADJUST = 0.88;
const SYMBOLS_FACE = 'WQM Symbols';
// The first face advances 0.6 em and DejaVu Sans Mono 0.602 em: this is
// SIZE_ADJUST * 0.6 / 0.602.
const SYMBOLS_SIZE_ADJUST = 0.877;
// How far the face's ASCII reaches above and below the baseline once
// adjusted: brackets and the bar are its tallest characters (0.87 em of the
// face), `g`/`y`/`|` its lowest (0.18 em).
const ASCENT = 0.77;
const DESCENT = 0.16;

// The family a Text gets when its style names none, and the one ui/mathtext.ts
// sets the prose around a formula in so the two are the same face. Courier
// stays behind the two bundled faces for a character neither holds, and for
// a browser that could not load them at all.
export const GAME_FONT_FAMILY = `"${FACE}", "${SYMBOLS_FACE}", Courier, monospace`;

// The second face, for what is a heading or a button and not a sentence: the
// game's name, world and panel titles, the names in battle, every button. It
// is Exo 2 at weight 600, also under the SIL Open Font License
// (fonts/EXO2-OFL.txt), a subset of Latin and its accents; anything else in a
// label (a subscript, a Greek letter, an arrow) comes from the first face
// behind it. It is proportional, so it is never used where a column is padded
// with spaces.
//
// Its size is adjusted so that a label comes out no wider than the same label
// in the first face, and its ascent and descent add up to the same line
// height, so a panel measured with one face fits with the other. The split
// between the two differs because its descenders hang lower.
const DISPLAY_FACE = 'WQM Display';
const DISPLAY_SIZE_ADJUST = 0.94;
const DISPLAY_DESCENT = 0.21;
// On a button's plate, whose padding has room for the descenders, the line
// sits lower, so that the capitals stand in the middle of the plate.
const DISPLAY_PLATE_DESCENT = 0.14;
// How far below its own middle, in font sizes, a bold label without a plate has
// to stand to share the baseline of a plate's label centred on the same line.
export const PLATE_LABEL_DROP = DISPLAY_DESCENT - DISPLAY_PLATE_DESCENT;
export const DISPLAY_FONT_FAMILY = `"${DISPLAY_FACE}", ${GAME_FONT_FAMILY}`;

// The game's own name on the title screen, and nothing else: the display face
// at weight 800, holding only capitals, those of every Latin alphabet.
export const LOGO_FONT_FAMILY = `"WQM Logo", ${DISPLAY_FONT_FAMILY}`;

const BUTTON_PLATES = new Set([PLATE_BUTTON, PLATE_PRIMARY, PLATE_CHOSEN, PLATE_IDLE]);

let loaded = false;
let displayLoaded = false;

// Registers the face with the page and waits until it can be drawn with.
// Awaited before the game exists (main.ts): a Text created before its font
// is ready is measured and rasterized in the fallback, and stays that way.
// A browser that cannot scale a face (no `size-adjust`) or that fails to
// load it keeps Courier and Phaser's own measured metrics, which is the game
// as it looks without this module.
export async function loadGameFont(): Promise<void> {
  if (typeof FontFace === 'undefined' || !document.fonts || !('sizeAdjust' in FontFace.prototype)) return;
  // `sizeAdjust` is newer than the DOM typings the project compiles against.
  const face = (url: string, weight: string, style: string) =>
    new FontFace(FACE, `url(${url}) format('woff2')`, { weight, style, sizeAdjust: `${SIZE_ADJUST * 100}%` } as FontFaceDescriptors);
  // One weight of the display face stands for all: a style asking for bold gets
  // the same drawing rather than a smeared copy of it.
  const display = new FontFace(DISPLAY_FACE, `url(${displayUrl}) format('woff2')`, {
    weight: '400 700',
    sizeAdjust: `${DISPLAY_SIZE_ADJUST * 100}%`,
  } as FontFaceDescriptors);
  const logo = new FontFace('WQM Logo', `url(${logoUrl}) format('woff2')`, { weight: '400 800' });
  const symbol = (url: string, weight: string) =>
    new FontFace(SYMBOLS_FACE, `url(${url}) format('woff2')`, { weight, sizeAdjust: `${SYMBOLS_SIZE_ADJUST * 100}%` } as FontFaceDescriptors);
  // Fetched all at once, and each group on its own: one that does not come is
  // left to what stands behind it in the stack, and changes nothing about the
  // others.
  const group = async (faces: FontFace[]): Promise<boolean> => {
    try {
      const late = new Promise<never>((_, reject) => setTimeout(() => reject(new Error('font load timed out')), 4000));
      await Promise.race([Promise.all(faces.map((f) => f.load())), late]);
      for (const f of faces) document.fonts.add(f);
      return true;
    } catch {
      return false;
    }
  };
  [loaded, displayLoaded] = await Promise.all([
    group([face(regularUrl, '400', 'normal'), face(italicUrl, '400', 'italic'), face(boldUrl, '700', 'normal')]),
    group([display, logo]),
    group([symbol(symbolsUrl, '400'), symbol(symbolsBoldUrl, '700')]),
  ]);
}

// Before any Text exists: the default family, and the metrics of a Text set
// in it.
export function installGameFont(): void {
  const proto = Phaser.GameObjects.TextStyle.prototype as unknown as StylePrototype;

  // A style that names no family gets one of the game's: the display face for
  // a bold label (every bold label in the game is a heading) and for a label
  // on a button's plate, the first face for everything else. Only where Phaser applies
  // its own defaults (a Text being created), so a later setStyle that leaves
  // the family alone still leaves it alone.
  const setStyle = proto.setStyle;
  proto.setStyle = function (style, updateText, setDefaults) {
    if (setDefaults && (!style || (style.fontFamily === undefined && style.font === undefined))) {
      const heading = !!style && (String(style.fontStyle ?? '').includes('bold') || BUTTON_PLATES.has(String(style.backgroundColor)));
      style = { ...(style ?? {}), fontFamily: heading ? DISPLAY_FONT_FAMILY : GAME_FONT_FAMILY };
    }
    return setStyle.call(this, style, updateText, setDefaults);
  };

  // Phaser assigns `metrics` wherever it has measured the font (a style being
  // set, a size or a family changing), always after the size and family are
  // in place. Assigning it for a Text in the game's face stores the face's
  // own numbers at that size instead of the browser's measurement.
  Object.defineProperty(proto, 'metrics', {
    configurable: true,
    get(this: StyleInstance) {
      return this._gameMetrics;
    },
    set(this: StyleInstance, measured: FontMetrics) {
      const display = displayLoaded && this.fontFamily === DISPLAY_FONT_FAMILY;
      const known = display || (loaded && (this.fontFamily === GAME_FONT_FAMILY || this.fontFamily === DISPLAY_FONT_FAMILY));
      const px = known ? parseFloat(String(this.fontSize)) : NaN;
      if (!Number.isFinite(px) || !/px$/.test(String(this.fontSize))) {
        this._gameMetrics = measured;
        return;
      }
      // The line height is the first face's whichever face draws the line.
      const height = Math.ceil(px * ASCENT) + Math.ceil(px * DESCENT);
      const ascent = display ? height - Math.ceil(px * (BUTTON_PLATES.has(String(this.backgroundColor)) ? DISPLAY_PLATE_DESCENT : DISPLAY_DESCENT)) : Math.ceil(px * ASCENT);
      const descent = height - ascent;
      this._gameMetrics = { ascent, descent, fontSize: ascent + descent };
    },
  });
}

// How far an accented capital reaches above the baseline, in em of the size
// asked for: the tallest of them, in either face. ASCENT is the height of the
// plain ones, so that a line is no higher than it has to be.
const ACCENT_ASCENT = 0.885;
const ACCENTED = /[\u00c0-\u00d6\u00d8-\u00de\u0100-\u017d\u0386-\u038f]/;

export const hasAccents = (text: string): boolean => ACCENTED.test(text);

// The pixels a line needs above its ascent for the accents in it.
export function accentRoom(line: string, style: { fontSize: string | number; metrics: FontMetrics }): number {
  if (!ACCENTED.test(line)) return 0;
  return Math.max(0, Math.ceil(parseFloat(String(style.fontSize)) * ACCENT_ASCENT) - style.metrics.ascent);
}

interface FontMetrics {
  ascent: number;
  descent: number;
  fontSize: number;
}

interface StyleInstance {
  backgroundColor?: string | null;
  fontFamily: string;
  fontSize: string | number;
  _gameMetrics: FontMetrics;
}

interface StyleConfig {
  fontFamily?: string;
  font?: string;
  [key: string]: unknown;
}

interface StylePrototype {
  setStyle: (this: unknown, style: StyleConfig | null | undefined, updateText?: boolean, setDefaults?: boolean) => unknown;
}
