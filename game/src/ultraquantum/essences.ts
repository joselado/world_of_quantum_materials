import Phaser from 'phaser';
import { CANVAS_H } from '../art/perspective';
import { makeMoveIcon } from '../art/moveIcons';
import { quasiparticleLabel } from '../data/materials';
import type { MoveClass } from '../data/types';
import { addQumatessenceIcon } from '../ui/qumatessence';
import { fontPx } from '../ui/text';
import { GOLD_ACCENT_HEX } from '../ui/theme';
import { notePx } from '../ui/touch';
import { progressOf } from './progress';

// What the player collects: qumatessence, and one essence for each quasiparticle.

// "Magnon essence", a name of its own that a language translates as a whole.
export const essenceName = (kind: MoveClass): string => `${quasiparticleLabel(kind)} essence`;

const ICON = 30;
const GUTTER = 28;
const LEAST_PX = 9;

// The page "Essences" of the Stats in the Lab, between `left` and `right` from `y` on,
// with `below` left free under it. Qumatessence comes first and then the essences that
// the player holds, the most frequent first, in two columns. Returns where it ends.
export function addEssencePage(scene: Phaser.Scene, container: Phaser.GameObjects.Container, left: number, right: number, y: number, below: number): number {
  const { registry } = scene.game;
  const held = (Object.entries(progressOf(registry).essence) as [MoveClass, number][]).filter(([, n]) => n > 0).sort(([, a], [, b]) => b - a);
  const text = (x: number, content: string, px: number, color: string) => scene.add.text(x, 0, content, { fontSize: `${px}px`, color, fontStyle: 'bold' }).setOrigin(0, 0.5);
  const rule = scene.add.graphics().lineStyle(1, 0x4a4a70, 0.85);
  container.add(rule);

  const hint = scene.add
    .text((left + right) / 2, 0, held.length ? 'The guardians take them for ultraquantum upgrades.' : 'Beaten ultraquantum crystals leave quasiparticle essences.', {
      fontSize: `${notePx(scene, 11, 1.4)}px`,
      color: '#cfd8ff',
      align: 'center',
      wordWrap: { width: right - left },
    })
    .setOrigin(0.5, 0);

  const rows = 1 + Math.ceil(held.length / 2);
  const room = CANVAS_H - below - y - hint.height - 14;
  const natural = parseFloat(fontPx(scene, 13));
  const pitch = Math.min(natural * 1.2 + 13, room / rows);
  const width = (right - left - GUTTER) / 2;

  const cells = [
    { name: text(left, 'Qumatessence', natural, GOLD_ACCENT_HEX), count: ((registry.get('qumatessence') as number) ?? 0), kind: null, x: left, width: right - left, row: 0 },
    ...held.map(([kind, count], i) => ({ name: text(0, essenceName(kind), natural, '#ffffff'), count, kind, x: left + (i % 2) * (width + GUTTER), width, row: 1 + Math.floor(i / 2) })),
  ].map((cell) => ({ ...cell, amount: text(cell.x + cell.width, String(cell.count), natural, GOLD_ACCENT_HEX).setOrigin(1, 0.5) }));
  // One size for the whole page, the one at which the longest row fits.
  for (let px = natural; px > LEAST_PX && cells.some((c) => c.name.height > pitch - 3 || ICON + c.name.width + 10 + c.amount.width > c.width); ) {
    px--;
    for (const { name, amount } of cells) (name.setFontSize(px), amount.setFontSize(px));
  }
  for (const { name, amount, kind, x, width, row } of cells) {
    const cy = y + (row + 0.5) * pitch - 2;
    amount.setY(cy);
    name.setPosition(kind ? x + ICON : x, cy);
    if (kind) container.add(makeMoveIcon(scene, kind, Math.min(22, pitch - 6), x + 11, cy));
    else addQumatessenceIcon(name);
    container.add([name, amount]);
    rule.lineBetween(x, y + (row + 1) * pitch - 3, x + width, y + (row + 1) * pitch - 3);
  }
  y += rows * pitch + 8;
  container.add(hint.setY(y));
  return y + hint.height;
}
