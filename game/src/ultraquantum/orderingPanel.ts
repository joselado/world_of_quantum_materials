import Phaser from 'phaser';
import { playAnswerSfx } from '../audio/sfx';
import { FIELD_H, FIELD_W, LEFT_RAIL, RIGHT_RAIL } from '../scenes/battle/hud';
import { isHandheldDevice } from '../data/settings';
import { spaceForOnlyButton } from '../ui/onlyButton';
import { makePrimary, followPointer } from '../ui/plates';
import { armPressGrace, inPressGrace } from '../ui/pressGrace';
import { makeQuestionText, stripMath } from '../ui/mathtext';
import { fontScale, justMeasured } from '../ui/text';
import { forFinger, NOTE_PX, TAP } from '../ui/touch';
import { GOLD_ACCENT_HEX, MENU_BORDER, ON_BUTTON, PLATE_BUTTON, PLATE_CHOSEN, PLATE_IDLE, REFERENCE_BLUE_GREY, REFERENCE_BLUE_GREY_HEX, STORY_LAVENDER_HEX } from '../ui/theme';
import { addPanelFrame } from '../ui/waveFrame';
import { ORDERING_QUESTIONS, type OrderingQuestion } from './orderingQuestions';

// The question of the meter: three plates that get the numbers 1, 2 and 3 as
// they are pressed. The last one pressed can be taken back. The third number
// answers. After it, right or wrong, the panel stands in the right order with
// a short explanation until it is closed, so that every question teaches
// something.

// The questions still to come before one comes twice, over all that is asked in
// a visit. The ones of the world `except` stay in the bag: a mirage asks
// them itself in its fight.
let bag: OrderingQuestion[] = [];
export function nextQuestion(except?: number): OrderingQuestion {
  if (!bag.some((q) => q.world !== except)) bag = [...Phaser.Utils.Array.Shuffle([...ORDERING_QUESTIONS]), ...bag];
  const at = bag.map((q) => q.world !== except).lastIndexOf(true);
  return bag.splice(at, 1)[0];
}

const PANEL_W = 720;
const MARGIN = 16;
const ROW_W = 600;
const BADGE = 15;
// The first, the second and the third: red, green and blue, so that the three
// are told apart at a glance.
const PLACE_COLORS = [0xe23f4d, 0x23a455, 0x2f7bf6];

interface Row {
  body: Phaser.GameObjects.Container;
  height: number;
  mark: (n: number | null) => void;
}

interface Asked {
  // Another title for a question that somebody asks (lastFight.ts).
  title?: string;
  // Hears of each panel as it comes, the question and then the right order. A scene with a
  // `dialogueContainer` makes it that one: what stands outside of it does not light up and
  // takes no touch beside it (ui/plates.ts, standsBehindPanel).
  open?: (panel: Phaser.GameObjects.Container) => void;
}
export function showOrderingQuestion(scene: Phaser.Scene, question: OrderingQuestion, onAnswered: (right: boolean) => void, { title = 'Ordering question', open = () => {} }: Asked = {}) {
  // Never in the right order, which would give the answer away, and each of the
  // other five as often as the next.
  const shuffled = [...question.order];
  while (shuffled.every((text, i) => text === question.order[i])) Phaser.Utils.Array.Shuffle(shuffled);

  const picked: number[] = [];
  let answered = false;
  let rows: Row[] = [];
  let panel = build(scene, { title, prompt: question.prompt, hint: 'Press the three in the right order.', options: shuffled, onPress: press }, (made) => (rows = made));
  open(panel);
  armPressGrace();

  function press(i: number) {
    if (answered || inPressGrace()) return;
    const at = picked.indexOf(i);
    if (at !== -1) {
      if (at === picked.length - 1) rows[picked.pop()!].mark(null);
      return;
    }
    picked.push(i);
    rows[i].mark(picked.length);
    if (picked.length < 3) return;
    answered = true;
    const right = picked.every((row, place) => shuffled[row] === question.order[place]);
    playAnswerSfx(right);
    panel.destroy(true);
    const onContinue = () => {
      if (!inPressGrace()) close(right);
    };
    panel = build(scene, { title: right ? 'Right!' : 'The right order', prompt: question.prompt, options: question.order, why: question.why, onContinue }, (made) =>
      made.forEach((row, place) => row.mark(place + 1))
    );
    open(panel);
    armPressGrace();
    spaceForOnlyButton(scene, panel, { enter: true });
  }

  function close(right: boolean) {
    panel.destroy(true);
    armPressGrace();
    onAnswered(right);
  }
}

// A text in the same frame, to be read during a fight. It is narrower, so that the wheel
// of the meter stays in sight beside it. A `low` one is a band along the lower edge, wide
// and flat, under what the player is looking at.
const NOTE_W = 560;
const LOW_W = RIGHT_RAIL - LEFT_RAIL;
const LOW_H = 176;
export function showNote(scene: Phaser.Scene, title: string, text: string, onClose: () => void, low = false) {
  const onContinue = () => {
    if (inPressGrace()) return;
    panel.destroy(true);
    armPressGrace();
    onClose();
  };
  const panel = build(scene, { title, prompt: text, options: [], width: low ? LOW_W : NOTE_W, low, onContinue, go: 'Got it' }, () => {});
  armPressGrace();
  spaceForOnlyButton(scene, panel);
}

// The whole panel, at the text size of the player or as much smaller as it has
// to be to fit the field.
interface PanelText {
  title: string;
  prompt: string;
  hint?: string;
  options: string[];
  why?: string;
  onPress?: (i: number) => void;
  onContinue?: () => void;
  // What the button says that closes it, and the width of the panel.
  go?: string;
  width?: number;
  low?: boolean;
}
function build(scene: Phaser.Scene, { title, prompt, hint, options, why, onPress, onContinue, go = 'Go on', width = PANEL_W, low = false }: PanelText, ready: (rows: Row[]) => void): Phaser.GameObjects.Container {
  const lay = (scale: number) => {
    const container = scene.add.container(0, 0).setDepth(100);
    const line = (text: string, px: number, color: string, bold = false) => {
      const t = scene.add
        .text(FIELD_W / 2, y, text, { fontSize: `${Math.round(px * scale)}px`, color, fontStyle: bold ? 'bold' : 'normal', align: 'center', wordWrap: { width: width - 60 } })
        .setOrigin(0.5, 0);
      container.add(t);
      return t.height;
    };
    let y = 14;
    y += line(title, 15, GOLD_ACCENT_HEX, true) + 6;
    const asked = makeQuestionText(scene, FIELD_W / 2, y, prompt, { fontSizePx: 12 * scale, color: '#ffffff', wrapWidth: width - 60 });
    container.add(asked);
    y += asked.height + 8;
    if (hint) y += line(hint, 11, REFERENCE_BLUE_GREY_HEX) + 8;
    const rows = options.map((text, i) => {
      const row = addRow(scene, y, text, scale, onPress ? () => onPress(i) : null);
      container.add(row.body);
      y += row.height + 7;
      return row;
    });
    if (why) {
      const said = makeQuestionText(scene, FIELD_W / 2, y + 3, why, { fontSizePx: 12 * scale, color: STORY_LAVENDER_HEX, wrapWidth: width - 60 });
      container.add(said);
      y += said.height + 9;
    }
    if (onContinue) {
      const button = makePrimary(
        scene.add
          .text(FIELD_W / 2, y + 4, go, { fontSize: `${Math.round(13 * scale)}px`, backgroundColor: PLATE_BUTTON, padding: { x: 30, y: 6 } })
          .setOrigin(0.5, 0)
          .setInteractive({ useHandCursor: true })
          .on('pointerdown', onContinue)
      );
      container.add(forFinger(button));
      y += button.height + 11;
    }
    return { container, rows, height: y + 8 };
  };
  // On a handheld the smallest size is the one of a note (ui/touch.ts).
  const leastScale = low && isHandheldDevice() ? NOTE_PX / 12 : 0.75;
  const room = low ? LOW_H : FIELD_H - 2 * MARGIN;
  const heightAt = (scale: number) =>
    justMeasured(() => {
      const { container, height } = lay(scale);
      container.destroy(true);
      return height;
    });
  let scale = fontScale(scene);
  // A question alone nearly always fits at the size of the player, so it is drawn there at
  // once. With its explanation it hardly ever does, and its size is found before it is drawn.
  let made = why ? undefined : lay(scale);
  while (scale > leastScale && (made?.height ?? heightAt(scale)) > room) {
    made?.container.destroy(true);
    made = undefined;
    scale = Math.max(leastScale, scale - 0.1);
  }
  made ??= lay(scale);
  made.container.setY(low ? FIELD_H - MARGIN - made.height : Math.max(MARGIN, Math.round((FIELD_H - made.height) / 2)));
  made.container.addAt(addPanelFrame(scene, FIELD_W / 2, made.height / 2, width, made.height, MENU_BORDER), 0);
  ready(made.rows);
  return made.container;
}

// One option: a plate over the width of the panel with the place for its number
// at the left.
function addRow(scene: Phaser.Scene, y: number, label: string, scale: number, onPress: (() => void) | null): Row {
  const text = makeQuestionText(scene, 0, 0, label, { fontSizePx: 12 * scale, color: ON_BUTTON, wrapWidth: ROW_W - 2 * (2 * BADGE + 20) });
  const height = Math.round(Math.max(text.height + 12, 2 * BADGE + 8, isHandheldDevice() ? TAP : 0));
  text.setPosition(0, Math.round(-text.height / 2));
  const plate = scene.add.text(-ROW_W / 2, -height / 2, '', { fontSize: '10px', backgroundColor: PLATE_BUTTON }).setFixedSize(ROW_W, height);
  const badge = scene.add.graphics({ x: -ROW_W / 2 + BADGE + 8, y: 0 });
  const number = scene.add.text(badge.x, 0, '', { fontSize: '16px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5);
  const body = scene.add.container(FIELD_W / 2, y + height / 2, [plate, badge, number, text]);
  body.setSize(ROW_W, height);
  if (onPress) {
    // Measured from the container's own corner (ui/mathtext.ts, makeFormulaButton).
    body.setInteractive({ hitArea: new Phaser.Geom.Rectangle(0, 0, ROW_W, height), hitAreaCallback: Phaser.Geom.Rectangle.Contains, useHandCursor: true });
    followPointer(plate, body);
    body.on('pointerdown', onPress);
    // For the check scripts, which find a button by its English text.
    (body as unknown as { text: string }).text = stripMath(label);
  }
  const mark = (n: number | null) => {
    badge.clear();
    if (n !== null) {
      badge.fillStyle(PLACE_COLORS[n - 1], 1);
      badge.fillCircle(0, 0, BADGE);
    }
    badge.lineStyle(2, n === null ? REFERENCE_BLUE_GREY : 0xffffff, n === null ? 0.8 : 0.9);
    badge.strokeCircle(0, 0, BADGE);
    number.setText(n === null ? '' : `${n}`);
    plate.setBackgroundColor(n === null ? PLATE_BUTTON : onPress ? PLATE_CHOSEN : PLATE_IDLE);
  };
  mark(null);
  return { body, height, mark };
}
