import { killTweensDeep } from '../../art/crystals';
import { CANVAS_H, CANVAS_W } from '../../config/screen';
import { spaceForOnlyButton } from '../../ui/onlyButton';
import { makePrimary } from '../../ui/plates';
import { armPressGrace, inPressGrace } from '../../ui/pressGrace';
import { fitProseToBudget, fontScale, NEXT_LABEL } from '../../ui/text';
import { MENU_BORDER } from '../../ui/theme';
import { addPanelFrame, PANEL_TITLE_PAD } from '../../ui/waveFrame';
import type { GuardianPanelHost } from '../OverworldScene';

// A tutorial tip as a popup, in the overworld and in the Lab: one topic and a "Got it"
// button. Content is laid out top-down first and the panel is sized and inserted behind
// it afterward, the same pattern as every other panel here. The body is a paragraph list
// and is fitted the way the world-entry lore screen fits its own (ui/text.ts's
// fitProseToBudget): anything past the canvas continues on a further screen, and a
// paragraph with no break left to take shrinks instead. `onClose` runs once the last
// screen is dismissed.
export function showTipPopup(scene: GuardianPanelHost, title: string, paragraphs: string[], onClose?: () => void) {
  // A tip can land on top of a panel that is already up -- the encounter tip
  // renders over the wild's own panel, and the guardian tip over whatever
  // was open when the row was reached -- so the same deep tween kill
  // closeDialogue does is owed here, or the crystal in the panel being
  // replaced goes on being animated after it is destroyed.
  if (scene.dialogueContainer) killTweensDeep(scene, scene.dialogueContainer);
  scene.dialogueContainer?.destroy(true);
  scene.dialogueActive = true;

  const panelWidth = 520;
  const top = 64;
  const bottomMargin = 16;
  const container = scene.add.container(0, 0).setDepth(100);
  scene.dialogueContainer = container;

  // Capped like the lore screen's and the story beat's own prose -- the
  // Settings panel's 2x "Large" preset otherwise makes a tip several times
  // taller than the fixed CANVAS_H can hold.
  const scale = Math.min(fontScale(scene), 1.5);

  let y = top;
  const titleText = scene.add
    .text(CANVAS_W / 2, y, title, {
      fontSize: `${Math.round(16 * scale)}px`,
      color: '#ffffff',
      fontStyle: 'bold',
      align: 'center',
      wordWrap: { width: panelWidth - 60 },
    })
    .setOrigin(0.5, 0);
  container.add(titleText);
  y += titleText.height + 12;

  // Built before the body so the fit budget below uses the button's real
  // measured height; its label and handler are filled in once the body
  // knows whether anything is left over. Both labels are single-line at
  // the same size, so setting the text afterwards can't change the height
  // already budgeted against.
  let onContinue = () => {};
  const gotIt = scene.addDialogueButtonAt(
    container,
    CANVAS_W / 2,
    0,
    'Got it',
    () => {
      if (!inPressGrace()) onContinue();
    },
    140,
    `${Math.round(13 * scale)}px`
  );
  makePrimary(gotIt);

  const body = scene.add
    .text(CANVAS_W / 2, y, '', {
      fontSize: `${Math.round(12 * scale)}px`,
      color: '#cfd8ff',
      align: 'center',
      wordWrap: { width: panelWidth - 60 },
      lineSpacing: 5,
    })
    .setOrigin(0.5, 0);
  container.add(body);

  const rest = fitProseToBudget(body, paragraphs, CANVAS_H - bottomMargin - (18 + gotIt.height + 14) - y);
  y += body.height + 18;

  gotIt.setY(y);
  if (rest.length) {
    gotIt.setText(NEXT_LABEL);
    onContinue = () => showTipPopup(scene, title, rest, onClose);
  } else {
    onContinue = () => {
      scene.closeDialogue();
      onClose?.();
      armPressGrace();
    };
  }
  y += gotIt.height + 14;

  const frameTop = top - PANEL_TITLE_PAD;
  const panelHeight = y - frameTop;
  const panel = addPanelFrame(scene, CANVAS_W / 2, frameTop + panelHeight / 2, panelWidth, panelHeight, MENU_BORDER);
  container.addAt(panel, 0);
  armPressGrace();
  spaceForOnlyButton(scene, container);
}
