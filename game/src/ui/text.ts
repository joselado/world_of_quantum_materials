import Phaser from 'phaser';
import { defaultFontScale } from '../data/settings';
import { composed } from '../i18n';

// Every readable UI/dialogue font size in the game (titles, buttons, hints,
// labels, logs) is authored as a base px number and passed through this
// helper rather than a literal 'Npx' string, so the Lab's Settings station
// (scenes/panels/hubStations.ts's showSettingsPanel/data/settings.ts's
// FONT_SCALE_PRESETS) can scale all of it consistently by multiplying the
// current registry setting in. Decorative glyph sizes that scale off an art
// asset's own size (crystal/token sparkles, guardian-avatar orbiting motes)
// deliberately do NOT go through this -- those aren't reading text, and
// scaling them independently of the art around them would look broken.
export function fontPx(scene: Phaser.Scene, basePx: number): string {
  return `${Math.round(basePx * fontScale(scene))}px`;
}

// The raw multiplier, for the handful of call sites (BattleScene's move
// menu) that need to do their own layout math -- e.g. clamping a font size
// to whatever a geometrically fixed box can actually fit -- rather than
// just handing a px string straight to a text style.
export function fontScale(scene: Phaser.Scene): number {
  return (scene.game.registry.get('fontScale') as number) ?? defaultFontScale();
}

// Fits a block of authored prose into a fixed vertical budget, for the
// panels that render per-world/per-topic copy whose length the layout can't
// assume anything about (the world-entry lore screen, the tutorial tip
// popup). Two mechanisms, in order of how much
// they cost the reader: first drop trailing paragraphs, which the caller
// continues on a further screen, so the text a reader does see stays at
// full size; then, once only one paragraph is left and there's no break to
// take, shrink the font down to `minPx`.
//
// `budget` is the height the body actually has -- the caller measures its
// own title and continue button rather than estimating them, since an
// estimate that drifts is exactly how a panel ends up off the canvas. The
// floor is an absolute px value, not a base size the caller's text scale is
// re-applied to afterwards, so it stays a real floor at every
// FONT_SCALE_PRESETS setting rather than one that rises with the preset.
//
// Returns the paragraphs that did not fit, in order; empty when everything
// fit. A caller with nowhere to continue to (a fixed detail pane) passes
// the whole body as a single-element list and gets shrink-only behavior.
export function fitProseToBudget(
  text: Phaser.GameObjects.Text,
  paragraphs: string[],
  budget: number,
  minPx = 9
): string[] {
  let shown = paragraphs.length;
  text.setText(paragraphs.join('\n\n'));
  while (shown > 1 && text.height > budget) {
    shown -= 1;
    text.setText(paragraphs.slice(0, shown).join('\n\n'));
  }

  let px = parseInt(String(text.style.fontSize), 10);
  while (text.height > budget && px > minPx) {
    px -= 1;
    text.setFontSize(`${px}px`);
  }

  return paragraphs.slice(shown);
}

// Cuts prose that has no break of its own into pages of whole sentences, as many on each
// as `probe`, a Text in the style it will be drawn in, holds within `budget`. `shown` is
// the text as it is read, so a caller translates it first. `first` is the room on the first
// page, where that one has less.
export function pagesOfSentences(probe: Phaser.GameObjects.Text, shown: string, budget: number, first = budget): string[] {
  const fits = (text: string) => probe.setText(composed(text, shown)).height <= (pages.length ? budget : first);
  const pages: string[] = [];
  if (fits(shown)) return [shown];
  let page = '';
  for (const sentence of shown.match(/.+?[.!?]["”)]*(?=\s+["“(]?\p{Lu}|$)|.+$/gsu) ?? [shown]) {
    const longer = page ? `${page} ${sentence.trim()}` : sentence.trim();
    if (page && !fits(longer)) {
      pages.push(page);
      page = sentence.trim();
    } else page = longer;
  }
  return [...pages, page];
}

// Makes `text` a Text that is only measured: a change of it gives it its new width and
// height, and nothing is drawn on its canvas or sent to the graphics card, which is
// nearly all that a Text costs. For a probe that is set many times and never shown.
export function measureOnly(text: Phaser.GameObjects.Text): Phaser.GameObjects.Text {
  text.updateText = function () {
    const padding = this.padding as { left: number; right: number; top: number; bottom: number };
    const size = Phaser.GameObjects.GetTextSize(this, this.style.getTextMetrics() as Phaser.Types.GameObjects.Text.TextMetrics, this.getWrappedText());
    this.width = size.width + padding.left + padding.right;
    this.height = size.height + padding.top + padding.bottom;
    return this;
  };
  return text;
}

// Runs `lay`, which sets a label one property after another and measures it in between,
// and draws the label once, as it stands at the end. Each setter of a Text draws all of it.
export function layThenDraw(text: Phaser.GameObjects.Text, lay: () => void) {
  measureOnly(text);
  try {
    lay();
  } finally {
    delete (text as { updateText?: unknown }).updateText;
  }
  text.updateText();
}

// How a page is turned, the same words and signs in every panel. The signs
// are in the game's own face (ui/fonts/), so a phone does not put its coloured
// emoji of them there.
export const TURN_BACK = '◀';
export const TURN_ON = '▶';
export const LIST_OPEN = '▼';
export const PREV_LABEL = `${TURN_BACK} Prev`;
export const NEXT_LABEL = `Next ${TURN_ON}`;
// The most either of them takes on one line, in every language and at every text size.
export const TURN_LABEL_W = 160;
