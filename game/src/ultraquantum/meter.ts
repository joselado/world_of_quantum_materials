import Phaser from 'phaser';
import { LEFT_RAIL, makeGauge } from '../scenes/battle/hud';
import { inPressGrace } from '../ui/pressGrace';
import { fingerHeight, notePx } from '../ui/touch';
import { ON_BUTTON, ON_PRIMARY, PLATE_BUTTON, PLATE_IDLE, PLATE_PRIMARY, REFERENCE_BLUE_GREY_HEX, STORY_LAVENDER, STORY_LAVENDER_HEX } from '../ui/theme';
import { HAIR } from './rules';

// The meter on the screen, at the left of the player's crystal, between its
// nameplate and the message box. The upper plate is the meter itself, with a
// mark at each third, and a press on it asks a question. The plate under it
// begins the ultraquantum state, and in the state it ends it again.

const [X, Y, WIDTH] = [LEFT_RAIL, 292, 140];
const GAUGE = { w: 116, h: 8 };
const GAP = 4;
const DEPTH = 30;
const LOCKED_ALPHA = 0.45;

// What the plates show: whether they are there at all, whether it is the player's moment, whether a question
// can still be asked, and the state.
export interface MeterView {
  shown: boolean;
  free: boolean;
  mayAsk: boolean;
  level: number;
  size: number;
  inState: boolean;
}

export class MeterChip {
  private readonly ask: Phaser.GameObjects.Text;
  private readonly number: Phaser.GameObjects.Text;
  private readonly begin: Phaser.GameObjects.Text;
  private readonly gauge: ReturnType<typeof makeGauge>;
  private readonly parts: Phaser.GameObjects.GameObject[];
  private last = '';

  constructor(scene: Phaser.Scene, onAsk: () => void, onToggle: () => void) {
    const [labelPx, numberPx] = [notePx(scene, 12, 1.25), notePx(scene, 11, 1.25)];
    const pad = 6;
    const label = { fontSize: `${labelPx}px`, color: ON_BUTTON, align: 'center' };
    this.ask = scene.add.text(X, Y, 'Fill the meter', { ...label, backgroundColor: PLATE_BUTTON, padding: { x: 4, y: pad } });
    this.number = scene.add.text(X + WIDTH / 2, 0, '0', { fontSize: `${numberPx}px`, color: STORY_LAVENDER_HEX }).setOrigin(0.5, 0);
    fitWidth(this.ask, WIDTH);
    const barY = Y + this.ask.height - pad + 3;
    this.gauge = makeGauge(scene, X + (WIDTH - GAUGE.w) / 2, barY, GAUGE.w, GAUGE.h, { fill: 0x9a6bff, shine: 0xffffff, accent: STORY_LAVENDER, margin: 2 });
    const marks = scene.add.graphics().lineStyle(1, 0xffffff, 0.75);
    for (const third of [1, 2]) {
      const x = Math.round(X + (WIDTH - GAUGE.w) / 2 + (GAUGE.w * third) / 3) + 0.5;
      marks.lineBetween(x, barY - 1, x, barY + GAUGE.h + 1);
    }
    this.number.setY(barY + GAUGE.h + 4);
    const height = Math.round(this.number.y + this.number.height + 3 - Y);
    this.ask.setFixedSize(WIDTH, height).setInteractive({ useHandCursor: true }).on('pointerdown', () => !inPressGrace() && onAsk());

    this.begin = scene.add.text(X, Y + height + GAP, 'Ultraquantum', { ...label, backgroundColor: PLATE_PRIMARY, padding: { x: 4, y: pad } });
    const tall = fingerHeight(this.begin.height);
    this.begin.setPadding(4, Math.floor((tall - this.begin.height) / 2) + pad, 4, 0);
    this.begin.setFixedSize(WIDTH, tall).setInteractive({ useHandCursor: true }).on('pointerdown', () => !inPressGrace() && onToggle());

    this.parts = [this.ask, ...this.gauge.parts, marks, this.number, this.begin];
    this.parts.forEach((part) => (part as Phaser.GameObjects.Text).setDepth(DEPTH));
  }

  // Called every frame; draws only what is different from the last one.
  show(view: MeterView) {
    const now = JSON.stringify(view);
    if (now === this.last) return;
    this.last = now;
    const { shown, free, mayAsk, level, size, inState } = view;
    this.parts.forEach((part) => (part as Phaser.GameObjects.Text).setVisible(shown));
    this.gauge.set(level / size);
    this.number.setText(`${Math.floor(level + HAIR)} / ${Math.round(size)}`);
    this.ask.setBackgroundColor(mayAsk ? PLATE_BUTTON : PLATE_IDLE).setColor(mayAsk ? ON_BUTTON : REFERENCE_BLUE_GREY_HEX);
    this.ask.setAlpha(free ? 1 : LOCKED_ALPHA);
    const canBegin = !inState && level > HAIR;
    this.begin
      .setText(inState ? 'End the state' : 'Ultraquantum')
      .setBackgroundColor(inState ? PLATE_BUTTON : canBegin ? PLATE_PRIMARY : PLATE_IDLE)
      .setColor(inState ? ON_BUTTON : canBegin ? ON_PRIMARY : REFERENCE_BLUE_GREY_HEX)
      .setAlpha(free ? 1 : LOCKED_ALPHA);
  }

  destroy() {
    this.gauge.stop();
    this.parts.forEach((part) => part.destroy());
  }
}

// A label that has to stay on one line in a plate of this width.
function fitWidth(text: Phaser.GameObjects.Text, width: number) {
  let px = parseInt(String(text.style.fontSize), 10);
  while (text.width > width && px > 9) text.setFontSize(`${--px}px`);
}
