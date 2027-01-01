import { composed, tr } from '../../i18n';
import { CANVAS_W } from '../../art/perspective';
import { makeStoryPlate, STORY_PLATE_H, STORY_PLATE_W } from '../../art/storyPlates';
import { makePrimary } from '../../ui/plates';
import { armPressGrace, inPressGrace } from '../../ui/pressGrace';
import { fontScale, measureOnly, NEXT_LABEL, pagesOfSentences } from '../../ui/text';
import { GOLD_ACCENT_HEX, MENU_BORDER } from '../../ui/theme';
import { forFinger, NOTE_PX, notePx } from '../../ui/touch';
import { addPanelFrame } from '../../ui/waveFrame';
import type { GuardianPanelHost } from '../OverworldScene';
import { destroyPanel } from './listDetail';
import { keepWorldLit } from './scrim';

// What is read beside the great map in the ground at the end of World 10 (STYLE.md's "The band
// over the map"): a low panel in the sky over the map, as wide as the canvas. Its words are
// about the map, so the map stays in view and lit, and the far side of it is where the panel
// ends. With a painting, that stands at the left over the buttons and the words at the right;
// without one the words run over the whole width and the buttons stand under them.

export interface BandHost extends GuardianPanelHost {
  // How far down the canvas the map in the ground begins.
  mapTop(): number;
}

export interface MapBand {
  title: string;
  // Paragraphs with an empty line between them.
  body: string;
  // The first is the large one.
  buttons: { label: string; onClick: () => void }[];
  // The painting of a chapter (art/storyPlates).
  plate?: string;
}

const W = CANVAS_W - 40;
const TOP = 8;
const PAD = 11;
const SIDE = 22;
// Between the panel and the map, for the light on the panel's edge.
const CLEAR = 5;
const PLATE_SCALE = 0.8;
const BUTTON_GAP = 16;
const LEAST_LABEL_PX = 14;

export function showMapBand(scene: BandHost, band: MapBand, page = 0) {
  destroyPanel(scene);
  scene.dialogueActive = true;
  const container = scene.add.container(0, 0).setDepth(100);
  keepWorldLit(container);
  scene.dialogueContainer = container;

  const scale = Math.min(fontScale(scene), 1.5);
  const inner = scene.mapTop() - CLEAR - TOP - 2 * PAD;
  const left = (CANVAS_W - W) / 2 + SIDE;
  const plate = band.plate ? makeStoryPlate(scene, band.plate) : undefined;
  const plateW = STORY_PLATE_W * PLATE_SCALE;
  const plateH = STORY_PLATE_H * PLATE_SCALE;
  const textW = W - 2 * SIDE - (plate ? plateW + SIDE : 0);
  const textX = left + W - 2 * SIDE - textW / 2;

  const title = scene.add
    .text(textX, 0, band.title, { fontSize: `${Math.round(16 * scale)}px`, color: GOLD_ACCENT_HEX, fontStyle: 'bold', align: 'center', wordWrap: { width: textW } })
    .setOrigin(0.5, 0);
  container.add(title);
  const titleH = title.height + 6;

  // One row of buttons, each on one line.
  const rowW = plate ? plateW : W - 2 * SIDE;
  const labelPx = Math.round(13 * scale);
  const row = (buttons: MapBand['buttons']) => {
    const made = buttons.map(({ label, onClick }) => scene.addDialogueButtonAt(container, 0, 0, label, () => !inPressGrace() && onClick(), rowW, `${labelPx}px`));
    makePrimary(made[0]);
    const across = () => made.reduce((sum, b) => sum + b.width, (made.length - 1) * BUTTON_GAP);
    for (let px = labelPx - 1; px >= LEAST_LABEL_PX && across() > rowW; px -= 1) for (const b of made) forFinger(b.setFontSize(`${px}px`));
    return { made, across: across(), height: Math.max(...made.map((b) => b.height)) };
  };
  let buttons = row(band.buttons);
  const room = inner - titleH - (plate ? 0 : buttons.height + 10);

  // The words in one piece at their size or a little under it, and else on further pages at
  // their full size, which the large button turns.
  const full = notePx(scene, 11, 1.5);
  const style = { color: '#cfd8ff', align: 'center', wordWrap: { width: textW }, lineSpacing: 3 };
  const shown = tr(band.body);
  const probe = measureOnly(scene.add.text(0, 0, '', style)).setVisible(false);
  const fits = (px: number) => probe.setFontSize(`${px}px`).setText(composed(shown, band.body)).height <= room;
  let px = full;
  while (!fits(px) && px > Math.min(full, NOTE_PX)) px -= 1;
  let pages = [shown];
  if (!fits(px)) {
    px = full;
    probe.setFontSize(`${px}px`);
    pages = shown.split('\n\n').flatMap((paragraph) => pagesOfSentences(probe, paragraph, room));
  }
  probe.destroy();
  if (page < pages.length - 1) {
    buttons.made.forEach((b) => b.destroy());
    buttons = row([{ label: NEXT_LABEL, onClick: () => showMapBand(scene, band, page + 1) }, ...band.buttons.slice(1)]);
  }
  const body = scene.add.text(textX, 0, composed(pages[page], band.body), { ...style, fontSize: `${px}px` }).setOrigin(0.5, 0);
  container.add(body);

  const words = titleH + body.height;
  const picture = plateH + 12 + buttons.height;
  // Every page of one text has the same height, so the buttons stay where they are.
  const content = pages.length > 1 ? inner : plate ? Math.max(words, picture) : words + 10 + buttons.height;
  const top = TOP + PAD;
  const textY = Math.round(top + (plate ? (content - words) / 2 : 0));
  title.setY(textY);
  body.setY(textY + titleH);
  let rowY = top + content - buttons.height;
  if (plate) {
    const y = Math.round(top + (content - picture) / 2);
    container.add(plate.setScale(PLATE_SCALE).setPosition(left, y));
    rowY = y + plateH + 12;
  }
  let x = left + (rowW - buttons.across) / 2;
  for (const b of buttons.made) {
    b.setPosition(Math.round(x + b.width / 2), Math.round(rowY));
    x += b.width + BUTTON_GAP;
  }

  const height = content + 2 * PAD;
  container.addAt(addPanelFrame(scene, CANVAS_W / 2, TOP + height / 2, W, height, MENU_BORDER), 0);
  // It can come up under the press that opened it.
  armPressGrace();
}
