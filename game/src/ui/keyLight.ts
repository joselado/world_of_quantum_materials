import Phaser from 'phaser';
import { onKeyPress } from './keys';
import { armPressGrace, inPressGrace, SCENE_GRACE_MS } from './pressGrace';
import { plateRadius } from './plates';
import { KEY_LIGHT, PLATE_BUTTON, PLATE_CHOSEN } from './theme';
import { hitBox, type Target } from './touch';
import { addPanelFrame, type PanelFrame } from './waveFrame';

// The light that the keys move. It stands around one thing that can be pressed: the
// arrows take it to the next one that way, and Space or Enter presses what it stands on,
// through the same `pointerdown` that the pointer sends. So a panel needs no keys of its
// own. What can be pressed is read off the front panel at each press of a key, and where
// the light goes follows from where the plates stand.
//
// Nothing is lit when a panel opens, and the first arrow lights its first row, so a Space
// that still comes from the walk answers and buys nothing. A press or a move of the
// pointer puts the light out, and a finger never sees one.

// Everything that is read or pressed in front of a scene stands in a container of this
// depth, the last one on top.
const PANEL_DEPTH = 100;
const LIGHT_DEPTH = 103;
// Between a plate and the light around it.
const AROUND = 2;
// A page arrow that leads nowhere is dimmer than this, and the light passes it by.
const LEADS_NOWHERE = 0.5;
// On what can be pressed and gives nothing now, such as an attack the meter does not hold.
const FAINT = 0.45;
// How many pixels to the side count as one that way, and how far two plates may overlap
// and still lie one behind the other.
const SIDE = 2;
const OVERLAP = 6;
const FAR = 2000;
// Up and Down stay in their column, which is this much wider than the plate they come from,
// and leave it only where it ends. Left and Right go to any height, since the one button
// beside a list is at its foot.
const COLUMN = 60;
// A pointer that lies still can still send a move.
const POINTER_MOVED = 3;

const SAME_PANEL = 'keyLightSamePanel';
const ASIDE = 'keyLightAside';
const OWN_KEYS = 'keyLightOwnKeys';
const GIVES_NOTHING = 'keyLightGivesNothing';
const PASSED_BY = 'keyLightPassedBy';
const TURNS_TEXT = 'keyLightTurnsText';

// Marks a panel that draws itself anew when something in it is pressed, as the lists of the
// guardians do. The light then goes over to the new one.
export const keepsKeyLight = (panel: Phaser.GameObjects.Container) => panel.setData(SAME_PANEL, true);
// Marks what stands beside the rows of a panel, as the pages over a list do: it is never the
// first that is lit, and it is not in the way from a list to what is beside it.
export const besideTheRows = <T extends Phaser.GameObjects.GameObject>(plate: T): T => plate.setData(ASIDE, true) as T;
// Marks a plate that the light passes by, since a press on it never does anything.
export const passedByKeys = (plate: Phaser.GameObjects.GameObject) => plate.setData(PASSED_BY, true);
// Marks the arrows under a text that goes on over further pages. Where the last page dims the
// one that was pressed, the light goes over to the other one, and never to an arrow of the list.
export const turnsText = (plate: Phaser.GameObjects.GameObject) => plate.setData(TURNS_TEXT, true);
// Marks a panel with keys of its own.
export const hasOwnKeys = (panel: Phaser.GameObjects.Container) => panel.setData(OWN_KEYS, true);
// `nothing` says whether a press on the plate would give nothing at the moment.
export const mayGiveNothing = (plate: Phaser.GameObjects.GameObject, nothing: () => boolean) => plate.setData(GIVES_NOTHING, nothing);

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
  x: number;
  y: number;
}
const boxOf = (target: Target): Box => {
  const b = hitBox(target)!;
  return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, x: b.centerX, y: b.centerY };
};

const isPlate = (o: Phaser.GameObjects.GameObject): o is Target => !!o.input?.enabled && !o.getData(PASSED_BY) && (o instanceof Phaser.GameObjects.Text || o instanceof Phaser.GameObjects.Container);

// The plates of a panel. A mark on a map is not one: the list beside the map has its row.
const platesOf = (list: Phaser.GameObjects.GameObject[]): Target[] =>
  list.flatMap((o) => {
    const { visible, alpha } = o as Phaser.GameObjects.Text;
    if (!visible || alpha < LEADS_NOWHERE) return [];
    return isPlate(o) ? [o] : o instanceof Phaser.GameObjects.Container ? platesOf(o.list) : [];
  });

function frontPanel(scene: Phaser.Scene): Phaser.GameObjects.Container | undefined {
  const { list } = scene.children;
  for (let i = list.length - 1; i >= 0; i--) {
    const o = list[i];
    if (o instanceof Phaser.GameObjects.Container && o.visible && o.depth >= PANEL_DEPTH) return o;
  }
  return undefined;
}

const labelOf = (target: Target): string => (target as unknown as { text?: string }).text ?? '';
const isChosen = (target: Target) => target instanceof Phaser.GameObjects.Text && target.style.backgroundColor === PLATE_CHOSEN;
const rootOf = (target: Target): Phaser.GameObjects.GameObject => {
  let o: Phaser.GameObjects.GameObject = target;
  while (o.parentContainer) o = o.parentContainer;
  return o;
};

// The first row: the highest of what is not beside the rows, and of two at the same height
// the left one.
function firstOf(targets: Target[]): Target {
  const rows = targets.filter((t) => !t.getData(ASIDE));
  return (rows.length ? rows : targets)
    .map((t) => ({ t, at: boxOf(t) }))
    .sort((a, b) => (Math.abs(a.at.top - b.at.top) > OVERLAP ? a.at.top - b.at.top : a.at.left - b.at.left))[0].t;
}

// The nearest one that way, where a step to the side counts more than one ahead.
function nextOf(targets: Target[], lit: Target, dx: number, dy: number, column = Infinity): Target | undefined {
  const from = boxOf(lit);
  let best: Target | undefined;
  let least = Infinity;
  for (const target of targets) {
    if (target === lit) continue;
    const to = boxOf(target);
    const gap = dx > 0 ? to.left - from.right : dx < 0 ? from.left - to.right : dy > 0 ? to.top - from.bottom : from.top - to.bottom;
    const ahead = (to.x - from.x) * dx + (to.y - from.y) * dy;
    if (ahead <= 0 || gap < -OVERLAP) continue;
    const beside = dx ? Math.max(0, to.top - from.bottom, from.top - to.bottom) : Math.max(0, to.left - from.right, from.left - to.right);
    if (dy && beside > column) continue;
    const offLine = Math.abs(dx ? to.y - from.y : to.x - from.x);
    const aside = dx && target.getData(ASIDE) && !lit.getData(ASIDE) ? FAR : 0;
    const away = Math.max(0, gap) + SIDE * beside + 0.01 * offLine + aside;
    if (away < least) [best, least] = [target, away];
  }
  return best;
}

export interface KeyLightOptions {
  // What the keys choose from while no panel is in front: the attacks of a fight, the
  // stations and guardians of the Lab. The first one is lit first. Null while nothing there
  // can be pressed.
  menu?: () => Target[] | null;
  // Whether it is a room, where each arrow goes to the nearest one that way at any distance.
  // Otherwise Up and Down go through it round and round.
  room?: boolean;
  // The name of a row of it, and none for what is no row. The light comes back to the row it
  // was on last when the menu does.
  rowOf?: (target: Target) => string | undefined;
}

// One for each scene that has panels, made before the scene binds its other keys: a key that
// the light takes goes no further.
export class KeyLight {
  private lit?: Target;
  // The panel it stands in, none for the menu, and whether that panel comes back.
  private panel?: Phaser.GameObjects.Container;
  private comesBack = false;
  private label = '';
  private aside = false;
  private turns = false;
  private at?: Box;
  private row?: { name: string; index: number };
  private ring?: PanelFrame;
  private watching = false;
  private pointer = { x: 0, y: 0 };

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly options: KeyLightOptions = {}
  ) {
    onKeyPress(scene, 'UP', () => this.step(0, -1));
    onKeyPress(scene, 'DOWN', () => this.step(0, 1));
    onKeyPress(scene, 'LEFT', () => this.step(-1, 0));
    onKeyPress(scene, 'RIGHT', () => this.step(1, 0));
    onKeyPress(scene, 'SPACE', () => this.press());
    onKeyPress(scene, 'ENTER', () => this.press());
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.out, this);
  }

  private step(dx: number, dy: number): boolean {
    const front = frontPanel(this.scene);
    const { room } = this.options;
    if (front?.getData(OWN_KEYS)) return false;
    if (!front && dx && !room) return false;
    const targets = front ? platesOf(front.list) : this.options.menu?.();
    if (!targets?.length) return false;
    const lit = this.stands(front) ? this.lit! : undefined;
    let to: Target | undefined;
    if (!lit) to = front ? firstOf(targets) : targets[0];
    else if (front || room) to = (front && nextOf(targets, lit, dx, dy, COLUMN)) ?? nextOf(targets, lit, dx, dy);
    else to = targets[(targets.indexOf(lit) + dy + targets.length) % targets.length];
    if (to) this.light(to, front);
    return true;
  }

  private press(): boolean {
    const { lit, panel, comesBack } = this;
    if (!lit || !this.stands(frontPanel(this.scene))) return false;
    if (inPressGrace()) return true;
    lit.emit(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN);
    if (lit.active) lit.emit(Phaser.Input.Events.GAMEOBJECT_POINTER_UP);
    // Whoever presses in a steady rhythm stops at what comes up in the place of a panel
    // (ui/onlyButton.ts). A list that only draws itself anew is walked as fast as one likes.
    const now = frontPanel(this.scene);
    if (panel && now !== panel && !(comesBack && now?.getData(SAME_PANEL))) armPressGrace(SCENE_GRACE_MS);
    return true;
  }

  // Whether the light stands on something that can still be pressed.
  private stands(front: Phaser.GameObjects.Container | undefined): boolean {
    const { lit } = this;
    if (!lit?.active || !lit.input?.enabled || front !== this.panel) return false;
    return !!front || !!this.options.menu?.()?.includes(lit);
  }

  private light(target: Target, panel: Phaser.GameObjects.Container | undefined) {
    if (target !== this.lit) {
      this.dark();
      this.lit = target;
      // The plate under it is as bright as under the pointer.
      target.emit(Phaser.Input.Events.GAMEOBJECT_POINTER_OVER);
    }
    this.panel = panel;
    this.comesBack = !!panel?.getData(SAME_PANEL);
    this.label = labelOf(target);
    this.aside = !!target.getData(ASIDE);
    this.turns = !!target.getData(TURNS_TEXT);
    if (!panel) {
      const name = this.options.rowOf?.(target);
      if (name !== undefined) this.row = { name, index: this.options.menu!()!.indexOf(target) };
    }
    this.place();
    if (this.watching) return;
    this.watching = true;
    const { input, events } = this.scene;
    const { x, y } = input.activePointer;
    this.pointer = { x, y };
    events.on(Phaser.Scenes.Events.POST_UPDATE, this.follow, this);
    input.on(Phaser.Input.Events.POINTER_DOWN, this.out, this);
    input.on(Phaser.Input.Events.POINTER_MOVE, this.pointerMoved, this);
  }

  // After every update while there is a light: it goes with its plate, and where the plate is
  // gone it finds its place again or goes out.
  private follow() {
    const front = frontPanel(this.scene);
    if (this.stands(front)) return this.place();
    const { at, lit } = this;
    if (lit) {
      this.dark();
      if (front && this.comesBack && front.getData(SAME_PANEL)) {
        const again = this.again(platesOf(front.list), at!);
        if (again) return this.light(again, front);
      }
    }
    if (!this.row) return this.out();
    if (front) return;
    const rows = this.options.menu?.()?.filter((t) => this.options.rowOf!(t) !== undefined);
    if (!rows?.length) return;
    const { name, index } = this.row;
    this.light(rows.find((t) => this.options.rowOf!(t) === name) ?? rows[Math.min(index, rows.length - 1)], undefined);
  }

  // In a panel that came back: the plate of the same name, for what stands beside the rows the
  // one in its place, such as a filter with its next value, else the chosen row, which is what
  // was just bought, else what stands nearest.
  private again(targets: Target[], at: Box): Target | undefined {
    const near = (some: Target[]) => some.map((t) => ({ t, b: boxOf(t) })).sort((a, b) => Math.hypot(a.b.x - at.x, a.b.y - at.y) - Math.hypot(b.b.x - at.x, b.b.y - at.y))[0]?.t;
    const turn = this.turns ? near(targets.filter((t) => t.getData(TURNS_TEXT))) : undefined;
    if (turn) return turn;
    const beside = this.aside ? near(targets.filter((t) => t.getData(ASIDE))) : undefined;
    return near(targets.filter((t) => labelOf(t) === this.label)) ?? beside ?? near(targets.filter((t) => isChosen(t) && !t.getData(ASIDE))) ?? near(targets);
  }

  private place() {
    const lit = this.lit!;
    const at = boxOf(lit);
    const [w, h] = [Math.round(at.right - at.left) + 2 * AROUND, Math.round(at.bottom - at.top) + 2 * AROUND];
    if (this.ring && (this.ring.width !== w || this.ring.height !== h)) this.dropRing();
    if (!this.ring) {
      const round = !(lit instanceof Phaser.GameObjects.Text || lit instanceof Phaser.GameObjects.Container || lit instanceof Phaser.GameObjects.Rectangle);
      const radius = round ? w / 2 : plateRadius((lit as Phaser.GameObjects.Text).style?.backgroundColor ?? PLATE_BUTTON, w, h) + AROUND;
      this.ring = addPanelFrame(this.scene, 0, 0, w, h, KEY_LIGHT, { fill: undefined, big: false, radius }).setDepth(LIGHT_DEPTH);
    }
    const root = rootOf(lit) as Phaser.GameObjects.Container;
    // A fight can have a camera for its bars and panels alone.
    this.ring.cameraFilter = root.cameraFilter;
    const faint = (lit as Phaser.GameObjects.Text).alpha < 1 || (lit.getData(GIVES_NOTHING) as (() => boolean) | undefined)?.();
    this.ring.setPosition(at.x, at.y).setAlpha(root.alpha * (faint ? FAINT : 1));
    this.at = at;
  }

  private dropRing() {
    this.ring?.destroy();
    this.ring = undefined;
  }

  private dark() {
    if (this.lit?.active) this.lit.emit(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT);
    this.lit = undefined;
    this.dropRing();
  }

  private out() {
    this.dark();
    this.row = this.panel = this.at = undefined;
    if (!this.watching) return;
    this.watching = false;
    const { input, events } = this.scene;
    events.off(Phaser.Scenes.Events.POST_UPDATE, this.follow, this);
    input.off(Phaser.Input.Events.POINTER_DOWN, this.out, this);
    input.off(Phaser.Input.Events.POINTER_MOVE, this.pointerMoved, this);
  }

  private pointerMoved(pointer: Phaser.Input.Pointer) {
    if (Math.hypot(pointer.x - this.pointer.x, pointer.y - this.pointer.y) > POINTER_MOVED) this.out();
  }
}
