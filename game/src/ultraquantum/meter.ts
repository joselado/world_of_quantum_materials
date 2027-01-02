import Phaser from 'phaser';
import { ensureFxTextures, FX_TEX } from '../art/fxTextures';
import { LEFT_RAIL } from '../scenes/battle/hud';
import { inPressGrace } from '../ui/pressGrace';
import { fingerHeight, notePx } from '../ui/touch';
import { ON_BUTTON, ON_PRIMARY, PLATE_BUTTON, PLATE_IDLE, PLATE_PRIMARY, REFERENCE_BLUE_GREY_HEX, STORY_LAVENDER } from '../ui/theme';
import { HAIR } from './rules';

// The meter on the screen, a wheel at the left of the player's crystal. Its rim is
// what the meter holds, in three thirds that fill from the top on around. Its middle
// says UQ and what it holds, and a press there begins the ultraquantum state, and in
// the state ends it again. The small round plate at its upper left asks a question.

const R = 41;
const CENTRE = { x: LEFT_RAIL + R + 1, y: 338 };
// Where it stands while the ten guardians go around it (orbits.ts), with room for them
// on all sides.
export const AMONG_THE_TEN = { x: 104, y: 314 };
const MOVE_MS = 1400;
const RIM = 9;
const HUB = R - RIM - 3;
const DEPTH = 30;
const LOCKED_ALPHA = 0.45;
// Between two thirds, in radians.
const SEAM = 0.09;
const THIRD = (2 * Math.PI) / 3;
const TURN_MS = 420;
const FULL = 0xb78bff;

// A colour that stands already is left alone, since setting it draws the label again.
const inColour = (text: Phaser.GameObjects.Text, hex: string) => (text.style.color === hex ? text : text.setColor(hex));
const colour = (hex: string) => Phaser.Display.Color.HexStringToColor(hex).color;

// What the wheel shows: whether it is there at all, whether it is the player's moment, whether a question
// can still be asked, the state, and whether it is there for good, as the ten guardians hold it in the
// last fight (lastFight.ts).
export interface MeterView {
  shown: boolean;
  free: boolean;
  mayAsk: boolean;
  level: number;
  size: number;
  inState: boolean;
  held: boolean;
  // It is being explained: it shines, and nothing of it is dim.
  explained: boolean;
}

export class MeterChip {
  private readonly rim: Phaser.GameObjects.Graphics;
  private readonly hub: Phaser.GameObjects.Arc;
  private readonly name: Phaser.GameObjects.Text;
  private readonly number: Phaser.GameObjects.Text;
  private readonly ask: Phaser.GameObjects.Arc;
  private readonly mark: Phaser.GameObjects.Text;
  private readonly glow: Phaser.GameObjects.Image;
  private readonly parts: Phaser.GameObjects.GameObject[];
  // The part of the rim that is lit, which runs after what the meter holds.
  private readonly drawn = { part: -1 };
  private last = '';
  private readonly centre = { ...CENTRE };

  constructor(private readonly scene: Phaser.Scene, onAsk: () => void, onToggle: () => void) {
    ensureFxTextures(scene);
    const { x, y } = CENTRE;
    this.glow = scene.add.image(x, y, FX_TEX.glow).setDisplaySize(3.6 * R, 3.6 * R).setTint(FULL).setBlendMode(Phaser.BlendModes.ADD);
    const ground = scene.add.circle(x, y, R + 2, 0x0b0e2a, 0.92).setStrokeStyle(1.5, STORY_LAVENDER, 0.75);
    this.rim = scene.add.graphics({ x, y });
    const round = (cx: number, cy: number, r: number, reach: number, text: string, press: () => void) => {
      const plate = scene.add.circle(cx, cy, r, 0xffffff).setStrokeStyle(1.5, 0xffffff, 0.55);
      plate.setInteractive(new Phaser.Geom.Circle(r, r, reach), Phaser.Geom.Circle.Contains);
      plate.input!.cursor = 'pointer';
      plate.on('pointerdown', () => !inPressGrace() && press());
      // For the check scripts, which find a button by its text.
      (plate as unknown as { text: string }).text = text;
      return plate;
    };
    this.hub = round(x, y, HUB, R, 'wheel-state', onToggle);
    const [namePx, numberPx] = [notePx(scene, 17, 1.15), notePx(scene, 10, 1.3)];
    this.name = scene.add.text(x, y - 0.1 * HUB, 'UQ', { fontSize: `${namePx}px`, fontStyle: 'bold' }).setOrigin(0.5, 0.62);
    this.number = scene.add.text(x, y + 0.46 * HUB, '0', { fontSize: `${numberPx}px` }).setOrigin(0.5, 0.5);
    const small = fingerHeight(34) / 2;
    // At its upper left, on the same left edge and clear of its rim.
    const left = LEFT_RAIL + small + 1 - x;
    const above = Math.sqrt((R + small + 5) ** 2 - left ** 2);
    this.ask = round(x + left, y - above, small, small + 2, 'wheel-question', onAsk);
    this.mark = scene.add.text(this.ask.x, this.ask.y, '?', { fontSize: `${notePx(scene, 19, 1.2)}px`, fontStyle: 'bold' }).setOrigin(0.5);
    this.parts = [this.glow, ground, this.rim, this.hub, this.name, this.number, this.ask, this.mark];
    this.parts.forEach((part) => (part as Phaser.GameObjects.Image).setDepth(DEPTH));
  }

  // Called every frame; draws only what is different from the last one.
  show(view: MeterView) {
    const now = JSON.stringify(view);
    if (now === this.last) return;
    this.last = now;
    const { shown, free, mayAsk, level, size, inState, held, explained } = view;
    this.parts.forEach((part) => (part as Phaser.GameObjects.Image).setVisible(shown));
    this.turnTo(Phaser.Math.Clamp(level / size, 0, 1));
    const dim = free || explained ? 1 : LOCKED_ALPHA;

    const canBegin = !inState && level > HAIR;
    this.glow.setAlpha(inState || explained ? 0.85 : canBegin && level >= size - HAIR ? 0.4 : 0);
    this.hub.setFillStyle(inState ? FULL : colour(canBegin ? PLATE_PRIMARY : PLATE_IDLE)).setAlpha(held ? 1 : dim);
    const words = inState || canBegin ? ON_PRIMARY : REFERENCE_BLUE_GREY_HEX;
    inColour(this.name, words).setAlpha(held ? 1 : dim);
    inColour(this.number.setText(`${Math.floor(level + HAIR)}`), words).setAlpha(held ? 1 : dim);

    this.ask.setVisible(shown && !held);
    this.mark.setVisible(shown && !held);
    this.ask.setFillStyle(colour(mayAsk ? PLATE_BUTTON : PLATE_IDLE)).setAlpha(dim);
    inColour(this.mark, mayAsk ? ON_BUTTON : REFERENCE_BLUE_GREY_HEX).setAlpha(dim);
  }

  // The wheel with its question mark as a picture (tipPictures.ts), `height` tall and level
  // with y = 0, with nothing to press.
  picture(height: number): Phaser.GameObjects.Container {
    [this.hub, this.ask].forEach((plate) => plate.disableInteractive());
    const parts = this.parts as Phaser.GameObjects.Image[];
    const [top, bottom] = [this.ask.y - this.ask.radius - 1, this.centre.y + R + 1];
    return this.scene.add
      .container(0, 0, parts.map((part) => part.setPosition(part.x - this.centre.x, part.y - (top + bottom) / 2)))
      .setScale(height / (bottom - top));
  }

  // The two that are pressed, while they are there.
  plates(): Phaser.GameObjects.Arc[] {
    return [this.ask, this.hub].filter((plate) => plate.visible);
  }

  box(): Phaser.Geom.Rectangle {
    const top = this.ask.y - this.ask.radius;
    return new Phaser.Geom.Rectangle(this.centre.x - R, top, 2 * R, this.centre.y + R - top);
  }

  // Goes to another place, all of it together.
  moveTo(to: { x: number; y: number }) {
    const parts = this.parts as Phaser.GameObjects.Image[];
    let { x, y } = this.centre;
    this.scene.tweens.add({
      targets: this.centre,
      ...to,
      duration: MOVE_MS,
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        const [dx, dy] = [this.centre.x - x, this.centre.y - y];
        parts.forEach((part) => part.setPosition(part.x + dx, part.y + dy));
        ({ x, y } = this.centre);
      },
    });
  }

  private turnTo(part: number) {
    const { tweens } = this.scene;
    tweens.killTweensOf(this.drawn);
    if (this.drawn.part < 0) {
      this.drawn.part = part;
      return this.draw();
    }
    if (part !== this.drawn.part) tweens.add({ targets: this.drawn, part, duration: TURN_MS, ease: 'Cubic.easeOut', onUpdate: () => this.draw() });
  }

  private draw() {
    const { part } = this.drawn;
    const at = R - RIM / 2;
    this.rim.clear();
    for (let third = 0; third < 3; third++) {
      const from = -Math.PI / 2 + third * THIRD + SEAM / 2;
      const whole = THIRD - SEAM;
      const lit = Phaser.Math.Clamp(3 * part - third, 0, 1);
      const arc = (width: number, color: number, alpha: number, share: number) => {
        if (share <= 0) return;
        this.rim.lineStyle(width, color, alpha);
        this.rim.beginPath();
        this.rim.arc(0, 0, at, from, from + whole * share);
        this.rim.strokePath();
      };
      arc(RIM - 2, 0x35307a, 1, 1);
      arc(RIM - 2, lit >= 1 - HAIR ? FULL : 0x8a5cf0, 1, lit);
      arc(2, 0xffffff, 0.6, lit);
    }
  }

  destroy() {
    this.scene.tweens.killTweensOf([this.drawn, this.centre]);
    this.parts.forEach((part) => part.destroy());
  }
}
