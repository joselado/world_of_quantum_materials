import Phaser from 'phaser';
import { ON_PRIMARY, PLATE_BUTTON, PLATE_CHOSEN, PLATE_IDLE, PLATE_PRIMARY } from './theme';
import { WaveLight, type LightHost } from './waveFrame';
import { inPressGrace } from './pressGrace';
import { playPressSfx } from '../audio/sfx';

// The plate behind a label. A Text with a `backgroundColor` is how the game
// draws a button, a HUD readout, a list row and a prompt: Phaser fills the
// Text's own canvas with the colour before drawing the glyphs, so the plate
// is exactly as large as the text and its padding, moves with it, and is its
// hit area. Phaser fills it as a hard rectangle; here the same fill is painted
// as what the label is.
//
// The colour says which (ui/theme.ts names them). A button at rest is a calm
// rounded plate, lit from above, with a thin rim. The button a panel is there
// for, and the row or tab that is chosen, are excited: a wave stands on their
// rim (ui/waveFrame.ts). Any other colour is a readout, a flat plate with
// rounded corners. An interactive plate brightens under the pointer,
// darkens while it is pressed, and sounds as it goes down.
//
// Done where Phaser draws it rather than at each call site, so every plate in
// the game follows one rule and a new label gets it without asking: the fill
// Phaser issues for the background is replaced, for the length of that one
// updateText, by a painted path over the Text's own box. Nothing about the
// Text's size, origin or hit area changes; the wave is drawn around it as part
// of its own render step.
//
// The plate behind a typeset label (ui/mathtext.ts's formula answer button) is
// an empty Text with the same colour, so it sits beside a plain answer button
// as an equal.
export const PLATE_RADIUS = 6;
const BUTTON_RADIUS = 13;

interface PlateLook {
  top: string;
  bottom: string;
  rim: string;
  // The colour of the wave standing on the rim, for a plate that has one.
  wave?: number;
}

const BUTTON: PlateLook = { top: '#303b72', bottom: '#1f2748', rim: '#7585c4' };
const IDLE: PlateLook = { top: '#1f2547', bottom: '#181d38', rim: '#3d4674' };
const CHOSEN: PlateLook = { top: '#54429a', bottom: '#33286a', rim: '#9b7be0', wave: 0xa98bf0 };
const PRIMARY: PlateLook = { top: '#86ebff', bottom: '#2f9fc4', rim: '#9df0ff', wave: 0x5fdcfa };
const LOOKS: Record<string, PlateLook> = {
  [PLATE_BUTTON]: BUTTON,
  [PLATE_PRIMARY]: PRIMARY,
  [PLATE_CHOSEN]: CHOSEN,
  [PLATE_IDLE]: IDLE,
};

type Pointed = 'over' | 'down';

export function plateRadius(color: string, w: number, h: number): number {
  return Math.min(color in LOOKS ? BUTTON_RADIUS : PLATE_RADIUS, w / 2, h / 2);
}

function platePath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Paints the plate of `color` over the box from 0,0 to w,h.
export function paintPlate(ctx: CanvasRenderingContext2D, color: string, w: number, h: number, pointed?: Pointed) {
  const look = LOOKS[color];
  const r = plateRadius(color, w, h);
  ctx.save();
  if (!look) {
    ctx.fillStyle = color;
    platePath(ctx, 0, 0, w, h, r);
    ctx.fill();
    if (pointed) wash(ctx, w, h, r, pointed);
    ctx.restore();
    return;
  }
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, look.top);
  g.addColorStop(1, look.bottom);
  ctx.fillStyle = g;
  platePath(ctx, 0, 0, w, h, r);
  ctx.fill();
  if (pointed) wash(ctx, w, h, r, pointed);
  ctx.strokeStyle = pointed === 'over' ? '#dff4ff' : look.rim;
  ctx.lineWidth = 1;
  platePath(ctx, 0.5, 0.5, w - 1, h - 1, Math.max(0, r - 0.5));
  ctx.stroke();
  ctx.restore();
}

function wash(ctx: CanvasRenderingContext2D, w: number, h: number, r: number, pointed: Pointed) {
  ctx.fillStyle = pointed === 'over' ? 'rgba(255,255,255,0.13)' : 'rgba(0,0,0,0.28)';
  platePath(ctx, 0, 0, w, h, r);
  ctx.fill();
}

// The light a plate of `color` carries, kept by whoever draws the plate.
export class PlateLight {
  private light?: WaveLight;

  constructor(private readonly host: LightHost) {}

  draw(color: string, w: number, h: number, mode: 'renderWebGL' | 'renderCanvas', renderer: unknown, camera: unknown, parentMatrix: unknown) {
    const wave = LOOKS[color]?.wave;
    if (wave === undefined) return;
    this.light ??= new WaveLight(this.host);
    this.light.shape(w, h, { color: wave, radius: plateRadius(color, w, h) });
    this.light.draw(mode, renderer, camera, parentMatrix);
  }

  destroy() {
    this.light?.destroy();
    this.light = undefined;
  }
}

const pointed = new WeakMap<Phaser.GameObjects.Text, Pointed>();
const lights = new WeakMap<Phaser.GameObjects.Text, PlateLight>();
const followed = new WeakSet<Phaser.GameObjects.Text>();

// While a panel is open the controls of the screen behind it do nothing, so
// they do not light up either. The same holds for the move menu of a battle
// while the turn is locked, whatever stands over the field then. They stay
// interactive, since Phaser sends no pointerout to a control that is switched
// off, and a pressed plate would stay lit.
export function standsBehindPanel(text: Phaser.GameObjects.GameObject): boolean {
  const scene = text.scene as unknown as {
    dialogueContainer?: Phaser.GameObjects.Container;
    popup?: Phaser.GameObjects.Container | null;
    turnLock?: boolean;
    moveMenu?: Phaser.GameObjects.Container;
  };
  if (scene.turnLock && scene.moveMenu && text.parentContainer === scene.moveMenu) return true;
  // The title's one panel goes by a name of its own.
  const panel = scene.dialogueContainer ?? scene.popup;
  if (!panel) return false;
  for (let p = text.parentContainer; p; p = p.parentContainer) if (p === panel) return false;
  return true;
}

// Makes `button` the main action of its panel: the bright plate with the wave
// on it, one per panel at most.
export function makePrimary(button: Phaser.GameObjects.Text): Phaser.GameObjects.Text {
  return button.setColor(ON_PRIMARY).setBackgroundColor(PLATE_PRIMARY);
}

// `target` is what the pointer actually meets, for a plate that is one part
// of a larger control (ui/mathtext.ts's formula button).
export function followPointer(text: Phaser.GameObjects.Text, target: Phaser.GameObjects.GameObject = text) {
  if (followed.has(text)) return;
  followed.add(text);
  const show = (state: Pointed | undefined) => {
    if (!text.active || !text.style.backgroundColor || pointed.get(text) === state) return;
    if (state) pointed.set(text, state);
    else pointed.delete(text);
    text.updateText();
  };
  target.on('pointerover', () => !standsBehindPanel(text) && show('over'));
  target.on('pointerdown', () => {
    if (standsBehindPanel(text)) return;
    // Before the button's own handler, which can take the button away. A press
    // that the grace swallows does nothing, so it says nothing.
    if (text.active && text.style.backgroundColor && !inPressGrace()) playPressSfx(text.style.backgroundColor === PLATE_PRIMARY);
    show('down');
  });
  target.on('pointerup', () => show(pointed.has(text) ? 'over' : undefined));
  target.on('pointerout', () => show(undefined));
}

// Anything else a Text draws with itself, after its glyphs and in its own
// place in the display list (ui/qumatessence.ts's icon).
type Decoration = (mode: 'renderWebGL' | 'renderCanvas', renderer: unknown, camera: unknown, parentMatrix: unknown) => void;
const decorations = new WeakMap<Phaser.GameObjects.Text, Decoration>();
export function decorateText(text: Phaser.GameObjects.Text, draw: Decoration) {
  decorations.set(text, draw);
}

type UpdateText = (this: Phaser.GameObjects.Text) => Phaser.GameObjects.Text;
type SetInteractive = (this: Phaser.GameObjects.Text, ...args: unknown[]) => Phaser.GameObjects.Text;
type Render = (renderer: unknown, src: Phaser.GameObjects.Text, camera: unknown, parentMatrix?: unknown) => void;

export function installTextPlates(): void {
  const proto = Phaser.GameObjects.Text.prototype as unknown as {
    updateText: UpdateText;
    setInteractive: SetInteractive;
    renderWebGL: Render;
    renderCanvas: Render;
  };

  const updateText = proto.updateText;
  proto.updateText = function () {
    const color = this.style.backgroundColor as string | undefined;
    if (!color) return updateText.call(this);
    const text = this;
    const ctx = this.context;
    // Phaser calls fillRect once in updateText, for the background, after
    // scaling the context by the Text's resolution -- so the path is laid
    // out in the Text's own units, whatever it is rasterized at.
    ctx.fillRect = () => paintPlate(ctx, color, text.width, text.height, pointed.get(text));
    try {
      return updateText.call(this);
    } finally {
      // Back to the context's own method, which the assignment above shadowed.
      delete (ctx as { fillRect?: unknown }).fillRect;
    }
  };

  const setInteractive = proto.setInteractive;
  proto.setInteractive = function (...args) {
    // A label that was switched off under the pointer was sent no pointerout.
    if (this.input && !this.input.enabled && pointed.delete(this)) this.updateText();
    const result = setInteractive.apply(this, args);
    if (this.style.backgroundColor) followPointer(this);
    return result;
  };

  for (const mode of ['renderWebGL', 'renderCanvas'] as const) {
    const render = proto[mode];
    proto[mode] = function (renderer, src, camera, parentMatrix) {
      render.call(this, renderer, src, camera, parentMatrix);
      const color = src.style.backgroundColor as string | undefined;
      const decorate = decorations.get(src);
      if (!color || LOOKS[color]?.wave === undefined) {
        decorate?.(mode, renderer, camera, parentMatrix);
        return;
      }
      let light = lights.get(src);
      if (!light) {
        light = new PlateLight(src as unknown as LightHost);
        lights.set(src, light);
        src.once(Phaser.GameObjects.Events.DESTROY, () => lights.get(src)?.destroy());
      }
      light.draw(color, src.width, src.height, mode, renderer, camera, parentMatrix);
      decorate?.(mode, renderer, camera, parentMatrix);
    };
  }
}
