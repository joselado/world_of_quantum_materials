import type Phaser from 'phaser';
import { CANVAS_W } from '../config/screen';
import { fingerWalks, isHandheldDevice } from '../data/settings';
import type { GuardianPanelHost } from '../scenes/OverworldScene';
import { destroyPanel } from '../scenes/panels/listDetail';
import { keepWorldLit } from '../scenes/panels/scrim';
import { hasOwnKeys } from '../ui/keyLight';
import { onKeyPress } from '../ui/keys';
import { makePrimary } from '../ui/plates';
import { armPressGrace, inPressGrace } from '../ui/pressGrace';
import { fontPx } from '../ui/text';
import { MENU_BORDER, PLATE_CHOSEN, PLATE_IDLE, REFERENCE_BLUE_GREY_HEX, STORY_LAVENDER_HEX } from '../ui/theme';
import { addPanelFrame } from '../ui/waveFrame';
import { wearsAura } from './aura';
import { changeProgress, progressOf } from './progress';

// The panel at the great ring of the last Lab, for whoever owns the Ultraquantum Aura
// (aura.ts): the switch of the aura, the way into the last fight, and a step
// back. It stands high, so that the player's own crystal is seen under it with the
// aura or without it.

const W = 560;
const TOP = 12;
const COLUMN = 236;
const APART = 130;

// `back` is what happens as the player steps back from the ring.
export function showRingPanel(scene: GuardianPanelHost, begin: () => void, back: () => void) {
  const { registry } = scene.game;
  destroyPanel(scene);
  scene.dialogueActive = true;
  const container = scene.add.container(0, 0).setDepth(100);
  keepWorldLit(container);
  hasOwnKeys(container);
  scene.dialogueContainer = container;
  let y = TOP + 12;
  const line = (text: string, px: number, color: string, bold = false) => {
    const made = scene.add.text(CANVAS_W / 2, y, text, { fontSize: fontPx(scene, px), color, fontStyle: bold ? 'bold' : '', align: 'center', lineSpacing: 3, wordWrap: { width: W - 50 } }).setOrigin(0.5, 0);
    container.add(made);
    y += made.height + 8;
  };
  line('The Ultraquantum Core', 15, '#ffffff', true);
  line('With the Ultraquantum Aura your ultraquantum state does not end. Nothing is lost here if you fall.', 12, STORY_LAVENDER_HEX);
  // The keys stand on every computer, one with the arrows up included (data/tutorial.ts's tipBodyFor).
  if (!(fingerWalks(registry) && isHandheldDevice())) line('Left and Right switch it, Space begins, Down leads back.', 11, REFERENCE_BLUE_GREY_HEX);

  const wear = (on: boolean) => {
    if (inPressGrace() || on === wearsAura(registry)) return;
    changeProgress(registry, { permanent: on });
    scene.refreshPlayerCrystal();
    showRingPanel(scene, begin, back);
  };
  const enter = () => {
    if (inPressGrace()) return;
    scene.closeDialogue();
    begin();
  };
  const leave = () => {
    if (inPressGrace()) return;
    scene.closeDialogue();
    armPressGrace();
    back();
  };
  const pair = (labels: [string, () => void][]) => {
    const made = labels.map(([label, act], i) => scene.addDialogueButtonAt(container, CANVAS_W / 2 + (i ? APART : -APART), y, label, act, COLUMN));
    y += Math.max(...made.map((b) => b.height)) + 12;
    return made;
  };
  pair([['Aura on', () => wear(true)], ['Aura off', () => wear(false)]]).forEach((plate, i) => plate.setBackgroundColor((i === 0) === wearsAura(registry) ? PLATE_CHOSEN : PLATE_IDLE));
  makePrimary(pair([[progressOf(registry).finished ? 'Meet her once more' : 'Take your place', enter], ['Step back', leave]])[0]);
  container.addAt(addPanelFrame(scene, CANVAS_W / 2, (TOP + y) / 2, W, y - TOP, MENU_BORDER) as Phaser.GameObjects.GameObject, 0);

  const keys = ([['LEFT', () => wear(true)], ['RIGHT', () => wear(false)], ['SPACE', enter], ['DOWN', leave]] as const).map(([key, act]) => onKeyPress(scene, key, act));
  container.once('destroy', () => keys.forEach((off) => off()));
  armPressGrace();
}
