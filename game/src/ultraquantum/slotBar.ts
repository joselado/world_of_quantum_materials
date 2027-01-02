import Phaser from 'phaser';
import { MENU_BORDER, HUD_PLATE, STORY_LAVENDER, STORY_LAVENDER_HEX } from '../ui/theme';
import { addPanelFrame } from '../ui/waveFrame';
import { BOSS_BAR_LEFT, RIGHT_RAIL, STATUS_PILL_COLOR, TOP_RAIL, makeGauge, type Nameplate } from '../scenes/battle/hud';

// The bar of a mirage: the place and the size of a golem's, with one gauge
// for each part of its life. The parts empty from the right to the left, and one
// that is gone stays there as an empty frame.
const [PAD_X, PAD_Y, ROW_GAP] = [14, 7, 5];
const [GAUGE_H, INSET, BETWEEN] = [14, 3, 12];
const LEAST_PX = 9;
// As far as the figure, which reaches up to the bar.
const NEXT_WIDTH = 345;

export interface SlotBarLook {
  name: string;
  // The crystal it stands for, at the right of the name.
  crystal: string;
  // What it does next, under the bar.
  next: string;
  slots: number;
  namePx: number;
  notePx: number;
  // What it does next is what the player answers, so it is the larger line.
  nextPx: number;
}

export interface SlotBar extends Nameplate {
  say: (next: string) => void;
}

// A life in `slots` parts, a gauge for each, from `x` on over `width`.
export function drawSlots(scene: Phaser.Scene, x: number, y: number, width: number, slots: number) {
  const each = (width - (slots - 1) * BETWEEN) / slots;
  return Array.from({ length: slots }, (_, i) => makeGauge(scene, x + i * (each + BETWEEN) + INSET, y, each - 2 * INSET, GAUGE_H, { fill: 0x7c8cff, shine: 0xe6dcff, accent: STORY_LAVENDER, margin: INSET }));
}

export function drawSlotBar(scene: Phaser.Scene, look: SlotBarLook): SlotBar {
  const width = RIGHT_RAIL - BOSS_BAR_LEFT;
  const innerX = BOSS_BAR_LEFT + PAD_X;
  const innerW = width - 2 * PAD_X;
  const name = scene.add.text(innerX, TOP_RAIL + PAD_Y, look.name, { fontSize: `${look.namePx}px`, fontStyle: 'bold', color: '#ffffff' });
  const crystal = scene.add.text(innerX + innerW, 0, look.crystal, { fontSize: `${look.notePx}px`, color: STORY_LAVENDER_HEX }).setOrigin(1, 1);
  let px = look.notePx;
  while (px > LEAST_PX && name.width + crystal.width + 16 > innerW) crystal.setFontSize(`${--px}px`);
  crystal.setY(name.y + name.height - 1);

  const barY = name.y + name.height + ROW_GAP + INSET;
  const height = barY + GAUGE_H + INSET + PAD_Y - TOP_RAIL;
  const chip = addPanelFrame(scene, BOSS_BAR_LEFT + width / 2, TOP_RAIL + height / 2, width, Math.round(height), MENU_BORDER, { radius: 12, big: false }).setDepth(4);
  const gauges = drawSlots(scene, innerX, barY, innerW, look.slots);

  const rowY = TOP_RAIL + height + 2;
  const pill = { fontSize: `${look.notePx}px`, backgroundColor: HUD_PLATE, padding: { x: 5, y: 2 } };
  const next = scene.add.text(BOSS_BAR_LEFT, rowY, '', { ...pill, fontSize: `${look.nextPx}px`, color: '#ffffff', wordWrap: { width: NEXT_WIDTH } });
  const statusLabel = scene.add.text(BOSS_BAR_LEFT, rowY, '', { fontSize: `${look.notePx}px`, color: STATUS_PILL_COLOR, padding: { x: 5, y: 2 } });
  const say = (text: string) => {
    next.setText(text).setVisible(!!text);
    statusLabel.setY(text ? next.y + next.height + 2 : rowY);
  };
  say(look.next);

  const above = [name, crystal, ...gauges.flatMap((g) => g.parts), next, statusLabel] as (Phaser.GameObjects.Text | null)[];
  above.forEach((o) => o?.setDepth(5));
  return {
    hpFill: gauges[0].fill,
    statusLabel,
    top: TOP_RAIL,
    box: new Phaser.Geom.Rectangle(BOSS_BAR_LEFT, TOP_RAIL, width, height),
    // A hair of life is still a part that stands.
    setHp: (fraction) => gauges.forEach((g, i) => g.set(Phaser.Math.Clamp(fraction * look.slots - i, 0, 1))),
    say,
    destroy: () => {
      gauges.forEach((g) => g.stop());
      [chip, ...above].forEach((o) => o?.destroy());
    },
  };
}
