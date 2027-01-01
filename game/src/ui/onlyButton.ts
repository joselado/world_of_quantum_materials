import Phaser from 'phaser';
import { onKeyPress } from './keys';
import { armPressGrace, inPressGrace, SCENE_GRACE_MS } from './pressGrace';
import { PLATE_PRIMARY } from './theme';

const pressable = (list: Phaser.GameObjects.GameObject[]): Phaser.GameObjects.GameObject[] =>
  list.flatMap((o) => [...(o.input?.enabled ? [o] : []), ...(o instanceof Phaser.GameObjects.Container ? pressable(o.list) : [])]);

// Lets Space press the bright button of a panel that is only read: a tip, the
// lore, a page of a taunt, a chapter, the right order after a question, the last
// line before a last fight. Counted at the press, so a panel that
// offers anything else beside it (another choice, a page to turn, an answer)
// leaves the key alone, and a panel that sells or still asks never comes here. The
// grace keeps out a press that comes too early (ui/pressGrace.ts), and
// `onKeyPress` a key that is held. After a press the grace is the longer one of
// a scene: somebody who goes through the pages with the key presses in a steady
// rhythm, and once the last page is closed Space takes what the tile offers.
// The way out of the world just entered is not among it, since it is offered only to a
// player who turns toward it (OverworldScene's gateAtPlayer).
//
// Enter does it only where `enter` says so, in what follows an answer: after the last page of
// anything read in a world the next Enter would leave for the Lab.
export function spaceForOnlyButton(scene: Phaser.Scene, panel: Phaser.GameObjects.Container, { enter = false } = {}): void {
  const press = () => {
    if (inPressGrace()) return;
    const [button, more] = pressable(panel.list);
    if (more || !(button instanceof Phaser.GameObjects.Text) || button.style.backgroundColor !== PLATE_PRIMARY) return;
    button.emit(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN);
    armPressGrace(SCENE_GRACE_MS);
  };
  const keys = (enter ? ['SPACE', 'ENTER'] : ['SPACE']).map((key) => onKeyPress(scene, key, press));
  panel.once(Phaser.GameObjects.Events.DESTROY, () => keys.forEach((drop) => drop()));
}
