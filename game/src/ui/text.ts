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
  layThenDraw(text, () => {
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
  });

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
  for (const sentence of sentencesOf(shown)) {
    const longer = page ? `${page} ${sentence}` : sentence;
    if (page && !fits(longer)) {
      pages.push(page);
      page = sentence;
    } else page = longer;
  }
  return [...pages, page];
}

const sentencesOf = (shown: string) => (shown.match(/.+?[.!?]["”)]*(?=\s+["“(]?\p{Lu}|$)|.+$/gsu) ?? [shown]).map((sentence) => sentence.trim());

// The same for prose with paragraphs, which has `whole` where it stands on one page and
// `budget` on each page where it needs more, since the arrows take their row there. Of all
// ways to cut it into as few pages as possible, it is the one with no page of a single line,
// then the one that cuts between paragraphs, or between the lines of a list, and then the one
// with the most even pages. `first` is the room on the first page, where that one has less.
export function pagesOfParagraphs(probe: Phaser.GameObjects.Text, shown: string, whole: number, budget: number, first = budget): string[] {
  const height = (text: string) => probe.setText(composed(text, shown)).height;
  if (height(shown) <= whole) return [shown];
  // With the room for the dots of an Ä on it (ui/translatedText.ts).
  const oneLine = 1.5 * height('X');
  const pieces = shown.split('\n\n').flatMap((paragraph) => {
    const list = paragraph.includes('\n');
    return (list ? paragraph.split('\n') : sentencesOf(paragraph)).map((text, i) => ({ text, before: i === 0 ? '\n\n' : list ? '\n' : ' ' }));
  });
  // The best pages from each piece to the end, found from the last one back.
  const best: { cost: number; pages: string[] }[] = [];
  best[pieces.length] = { cost: 0, pages: [] };
  for (let from = pieces.length - 1; from >= 0; from--) {
    let page = '';
    for (let to = from + 1; to <= pieces.length; to++) {
      page += (page && pieces[to - 1].before) + pieces[to - 1].text;
      const h = height(page);
      if (h > (from ? budget : first) && to > from + 1) break;
      const cost = 1e9 + (h <= oneLine ? 1e8 : 0) + (pieces[to]?.before === ' ' ? 1e7 : 0) + h * h + best[to].cost;
      if (!best[from] || cost < best[from].cost) best[from] = { cost, pages: [page, ...best[to].pages] };
    }
  }
  return best[0].pages;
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

// Runs `lay`, which lays out something whose size is asked and that is then thrown away.
// Every Text made in it is only measured, and a formula (ui/mathtext.ts) makes none.
let measuring = false;
export const isMeasuring = () => measuring;
export function justMeasured<T>(lay: () => T): T {
  const outer = measuring;
  measuring = true;
  try {
    return lay();
  } finally {
    measuring = outer;
  }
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
