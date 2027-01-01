import Phaser from 'phaser';
import { CANVAS_H } from '../../config/screen';
import { REFERENCE_BLUE_GREY } from '../../ui/theme';

// The overworld's on-screen walking arrows: the one control a player without
// a keyboard would otherwise have no way to press. Everything else the game
// asks for is already a click target (stations, guardians, panel buttons,
// answers, moves, the pass prompt, the Lab hint), so this file is the whole
// of what a phone or a tablet needs to play.
//
// Built as a small handle rather than a per-frame render function (the shape
// the rest of scenes/overworld/ uses): the pad holds the one piece of state
// nothing else can derive, which direction is currently being held, and
// OverworldScene.update() reads it beside the cursor keys.
//
// Interface, not scenery: fixed on screen at the bottom-left corner, drawn
// over the world at a depth below the dialogue panels (which sit at 100), and
// unaffected by the camera the world itself is projected through.

export interface TouchPadHeld {
  dx: number;
  dy: number;
}

export interface TouchPad {
  // The direction being held right now, {0,0} when nothing is pressed.
  held(): TouchPadHeld;
  setVisible(visible: boolean): void;
  destroy(): void;
}

// Sized for a finger on a phone held in landscape, where the 854x480 canvas
// is letterboxed to roughly 0.8 of its authored size: a 62px plate lands at
// about 50 real pixels, which is the size a touch target needs to be to be
// hit reliably.
const PLATE = 62;
const GAP = 4;
const ARROW = 18;
const PAD_CENTER_X = 8 + PLATE * 1.5 + GAP;
const PAD_CENTER_Y = CANVAS_H - 8 - PLATE * 1.5 - GAP;

// Same dark-plate-over-the-world treatment the other two pieces of overworld
// interface use (the Lab hint and the pass prompt): a black wash the world
// reads through, brightening under a finger so a held arrow is visibly held.
const PLATE_FILL = 0x000000;
const PLATE_ALPHA = 0.45;
const PLATE_ALPHA_HELD = 0.72;

interface PadButton {
  dx: number;
  dy: number;
  plate: Phaser.GameObjects.Rectangle;
}

// One arrow of the pad on its plate. The arrow itself points the way the plate walks.
// Drawn as its own triangle above the plate and left non-interactive, so the whole plate
// stays the hit area rather than just the glyph.
function addArrow(scene: Phaser.Scene, container: Phaser.GameObjects.Container, x: number, y: number, dx: number, dy: number): Phaser.GameObjects.Rectangle {
  const plate = scene.add.rectangle(x, y, PLATE, PLATE, PLATE_FILL, PLATE_ALPHA);
  plate.setStrokeStyle(2, REFERENCE_BLUE_GREY, 0.7);
  container.add(plate);
  const tip = { x: dx * ARROW, y: dy * ARROW };
  const baseL = { x: -dx * ARROW * 0.5 - dy * ARROW * 0.8, y: -dy * ARROW * 0.5 - dx * ARROW * 0.8 };
  const baseR = { x: -dx * ARROW * 0.5 + dy * ARROW * 0.8, y: -dy * ARROW * 0.5 + dx * ARROW * 0.8 };
  const arrow = scene.add.triangle(x, y, tip.x, tip.y, baseL.x, baseL.y, baseR.x, baseR.y, REFERENCE_BLUE_GREY, 0.95);
  arrow.setOrigin(0, 0);
  container.add(arrow);
  return plate;
}

const ARROWS = [[0, -1], [-1, 0], [1, 0], [0, 1]] as const;

// The pad as a picture, `height` tall around the middle of its container, with nothing
// to press (art/tutorialPictures.ts).
export function drawTouchPad(scene: Phaser.Scene, height: number): Phaser.GameObjects.Container {
  const pad = scene.add.container(0, 0);
  for (const [dx, dy] of ARROWS) addArrow(scene, pad, dx * (PLATE + GAP), dy * (PLATE + GAP), dx, dy);
  return pad.setScale(height / (3 * PLATE + 2 * GAP + 2));
}

export function createTouchPad(scene: Phaser.Scene, depth: number): TouchPad {
  const container = scene.add.container(0, 0).setDepth(depth);
  const step = PLATE + GAP;
  const buttons: PadButton[] = [];
  // The fingers that pressed the pad, each until it lifts, and the arrow each
  // is on: one lifted does not end the walk of another, and one that slid off
  // an arrow (null) can slide onto another. The one that came onto its arrow
  // last stands last, and the player walks its way.
  const fingers = new Map<number, Phaser.GameObjects.Rectangle | null>();
  const shine = (plate: Phaser.GameObjects.Rectangle) => plate.setFillStyle(PLATE_FILL, [...fingers.values()].includes(plate) ? PLATE_ALPHA_HELD : PLATE_ALPHA);

  const add = (dx: number, dy: number) => {
    const x = PAD_CENTER_X + dx * step;
    const y = PAD_CENTER_Y + dy * step;

    const plate = addArrow(scene, container, x, y, dx, dy);
    plate.setInteractive({ useHandCursor: true });

    const press = (pointer: Phaser.Input.Pointer) => {
      const before = fingers.get(pointer.id);
      fingers.delete(pointer.id);
      fingers.set(pointer.id, plate);
      if (before) shine(before);
      shine(plate);
    };
    const release = (pointer: Phaser.Input.Pointer) => {
      if (fingers.get(pointer.id) !== plate) return;
      fingers.set(pointer.id, null);
      shine(plate);
    };

    // Held rather than tapped: a press starts walking and holds it until the
    // finger lifts or slides off, so crossing a world is one gesture instead
    // of one tap per tile. OverworldScene's own `moving` gate already paces
    // the steps. The finger that pressed one arrow takes the next one by
    // sliding onto it. Held means the main button of a mouse, read off
    // `buttons`: `isDown` stays set after a right press whose release went to
    // the browser's own menu.
    plate.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (pointer.buttons & 1) press(pointer);
    });
    plate.on('pointerover', (pointer: Phaser.Input.Pointer) => {
      if (pointer.buttons & 1 && fingers.has(pointer.id)) press(pointer);
    });
    plate.on('pointerup', release);
    plate.on('pointerout', release);

    buttons.push({ dx, dy, plate });
  };

  for (const [dx, dy] of ARROWS) add(dx, dy);

  // A finger lifted anywhere else (over a panel, off the canvas) still ends
  // the press: without this the pad could be left holding a direction that
  // no plate will ever hear a pointerup for.
  const clearAll = () => {
    fingers.clear();
    for (const { plate } of buttons) shine(plate);
  };
  const lifted = (pointer: Phaser.Input.Pointer) => {
    const plate = fingers.get(pointer.id);
    fingers.delete(pointer.id);
    if (plate) shine(plate);
  };
  scene.input.on(Phaser.Input.Events.POINTER_UP, lifted);
  scene.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, lifted);

  return {
    held() {
      if (!fingers.size || !container.visible) return { dx: 0, dy: 0 };
      const last = [...fingers.values()].filter(Boolean).pop();
      const btn = buttons.find((b) => b.plate === last);
      return btn ? { dx: btn.dx, dy: btn.dy } : { dx: 0, dy: 0 };
    },
    setVisible(visible: boolean) {
      if (container.visible === visible) return;
      container.setVisible(visible);
      if (!visible) clearAll();
    },
    destroy() {
      scene.input.off(Phaser.Input.Events.POINTER_UP, lifted);
      scene.input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, lifted);
      container.destroy(true);
    },
  };
}
