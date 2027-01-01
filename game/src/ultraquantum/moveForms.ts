import type Phaser from 'phaser';
import { effectStyle } from '../art/attackEffects';
import type { PreviewClipRect } from '../art/moveEffectPreview';
import { getTunedMoveClass, type MoveLevel } from '../data/materials';
import type { MoveClass } from '../data/types';
import { REFERENCE_BLUE_GREY_HEX } from '../ui/theme';
import { notePx } from '../ui/touch';
import { addPageButtons } from './pageTabs';
import { chooseForm, formFact, hasQuantumForm, isCloud, isOwn, isUpgraded, kindOf, quantumLevel, quantumName, throwsQuantum } from './progress';
import { hasSmallStage, playOnSmallStage } from './smallStage';
import { shelfOf } from './upgrades';

// A move has one form at a time, normal or ultraquantum. The switch between them stands
// under the picture of the move, in the Moves of the Lab and on the ultraquantum page of
// the guardian who upgrades it, and is the same in both places.

type Container = Phaser.GameObjects.Container;
const BELOW = 6;

export const FORM_HINT = 'UQ moves are normal outside the ultraquantum state.';

// Gives the y under it, and draws nothing for a move without an ultraquantum form.
export function addFormSwitch(scene: Phaser.Scene, container: Container, moveId: string, center: number, y: number, width: number, changed: () => void): number {
  const { registry } = scene.game;
  if (!hasQuantumForm(registry, moveId)) return y;
  const now = throwsQuantum(registry, moveId);
  const form = (label: string, quantum: boolean) => ({
    label,
    on: now === quantum,
    press: () => {
      chooseForm(registry, moveId, quantum);
      changed();
    },
  });
  const plates = addPageButtons(scene, container, [form('Normal', false), form('Ultraquantum', true)], 0, { center, width });
  plates.forEach((plate) => plate.setY(y));
  return y + plates[0].height + BELOW;
}

const UPGRADERS = {
  basic: { id: 'noether', line: 'Noether can give it its ultraquantum form.' },
  analytic: { id: 'landau', line: 'Landau can give it its ultraquantum form.' },
  ultimate: { id: 'sklodowskaCurie', line: 'Skłodowska-Curie can give it its ultraquantum form.' },
  cloud: { id: 'kondo', line: 'Kondo can give it its ultraquantum form.' },
};

// The same in the Lab, where a move that could still get its ultraquantum form says from
// whom.
export function addFormRow(scene: Phaser.Scene, container: Container, moveId: string, center: number, y: number, width: number, changed: () => void): number {
  const { registry } = scene.game;
  const { id, line } = UPGRADERS[isCloud(moveId) ? 'cloud' : kindOf(moveId)];
  if (hasQuantumForm(registry, moveId) || isUpgraded(registry, moveId) || !isOwn(registry, moveId) || !shelfOf(registry, id)) return addFormSwitch(scene, container, moveId, center, y, width, changed);
  const said = scene.add
    .text(center, y, line, { fontSize: `${notePx(scene, 11, 1.2)}px`, color: REFERENCE_BLUE_GREY_HEX, align: 'center', wordWrap: { width } })
    .setOrigin(0.5, 0);
  container.add(said);
  return y + said.height + BELOW;
}

// Plays the ultraquantum animation of an attack on the stage of a pane, for as long as
// that pane stands. A move without one plays its normal effect.
export function quantumStage(scene: Phaser.Scene, container: Container, moveId: string, kind: MoveClass): ((clip: PreviewClipRect) => void) | undefined {
  if (!hasSmallStage(moveId)) return undefined;
  return (clip) => {
    const frame = scene.add.zone(clip.x, clip.y, 1, 1);
    container.add(frame);
    playOnSmallStage({ host: scene, clip, moveId, color: effectStyle(kind).color, level: quantumLevel(scene.game.registry, moveId) }, frame);
  };
}

// What the Moves of the Lab show of a move that is thrown in its ultraquantum form, null
// for one in its normal form.
export interface QuantumMove {
  label: string;
  title: string;
  fact: string;
  level: MoveLevel;
  play: (container: Container) => ReturnType<typeof quantumStage>;
}
export function quantumMove(scene: Phaser.Scene, moveId: string): QuantumMove | null {
  const { registry } = scene.game;
  if (!throwsQuantum(registry, moveId)) return null;
  return {
    label: quantumName(registry, moveId, 0),
    title: quantumName(registry, moveId),
    fact: formFact(registry, moveId),
    level: quantumLevel(registry, moveId),
    play: (container) => quantumStage(scene, container, moveId, getTunedMoveClass(registry, moveId)),
  };
}
