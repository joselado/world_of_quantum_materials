import Phaser from 'phaser';
import { isHandheldDevice } from '../data/settings';
import { standsBehindPanel } from './plates';

// What makes the menus work under a finger. The whole game has to be playable
// on a phone held in landscape, where the 854x480 canvas is shown at roughly
// 0.8 of its size, so three rules hold for everything that can be pressed:
//
// - on a handheld a button, a row or a tab is at least TAP tall
//   (`fingerHeight`, `forFinger`),
// - a touch that lands beside a target takes the nearest one within a
//   finger's reach (`installFingerReach`), on any touchscreen,
// - a caption that a panel sets below the text-size preset to save room does
//   not go below NOTE_PX there (`notePx`).
//
// scripts/component-check.mjs measures all of it panel by panel.

// The least height of a plate a finger presses, in canvas pixels.
export const TAP = 42;
// The least size of a secondary line on a handheld, in canvas pixels.
export const NOTE_PX = 15;

export const fingerHeight = (natural: number): number => (isHandheldDevice() ? Math.max(natural, TAP) : natural);

// Gives a plate the height a finger needs, its label staying in the middle.
export function forFinger<T extends Phaser.GameObjects.Text>(plate: T): T {
  return grow(plate, 0, fingerHeight(plate.height) - plate.height);
}

// Makes a plate this wide, its label staying in the middle.
export const widen = <T extends Phaser.GameObjects.Text>(plate: T, width: number): T => grow(plate, width - plate.width, 0);

function grow<T extends Phaser.GameObjects.Text>(plate: T, wider: number, taller: number): T {
  if (wider <= 0 && taller <= 0) return plate;
  const { left, right, top, bottom } = plate.padding as { left: number; right: number; top: number; bottom: number };
  const [before, above] = [Math.max(0, wider) / 2, Math.floor(Math.max(0, taller) / 2)];
  plate.setPadding(left + before, top + above, right + before, bottom + Math.max(0, taller) - above);
  // Phaser leaves the hit area of a Text at the size it had when it was made
  // interactive.
  const area = plate.input?.hitArea as Phaser.Geom.Rectangle | undefined;
  if (area instanceof Phaser.Geom.Rectangle) area.setTo(0, 0, plate.width, plate.height);
  return plate;
}

// The size of a line that a panel caps at `cap` times its base size.
export function notePx(scene: Phaser.Scene, basePx: number, cap: number): number {
  const scale = (scene.game.registry.get('fontScale') as number) ?? 1;
  const px = Math.round(basePx * Math.min(scale, cap));
  return isHandheldDevice() ? Math.max(px, Math.min(NOTE_PX, Math.round(basePx * scale))) : px;
}

// How far from the middle of a target a press still counts, and how far
// beyond its edge however large it is. In CSS pixels: a finger has the same
// size on every screen.
const HALF_FINGER = 24;
const SLOP = 8;

const box = new Phaser.Geom.Rectangle();
const matrix = new Phaser.GameObjects.Components.TransformMatrix();
const parents = new Phaser.GameObjects.Components.TransformMatrix();
const point = new Phaser.Math.Vector2();

export type Target = Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform & Phaser.GameObjects.Components.Origin;

// The upright box of a target's hit area on the canvas; none for a shape with
// corners of its own, which is as large as it is meant to be. The next call writes over
// the rectangle that is given back.
export function hitBox(target: Target): Phaser.Geom.Rectangle | undefined {
  const area = target.input!.hitArea as unknown;
  let x: number, y: number, w: number, h: number;
  if (area instanceof Phaser.Geom.Rectangle) ({ x, y, width: w, height: h } = area);
  else if (area instanceof Phaser.Geom.Circle) [x, y, w, h] = [area.left, area.top, area.diameter, area.diameter];
  else return undefined;
  const m = target.getWorldTransformMatrix(matrix, parents);
  const left = x - (target.displayOriginX ?? 0);
  const top = y - (target.displayOriginY ?? 0);
  return box.setTo(m.tx + left * m.scaleX, m.ty + top * m.scaleY, w * m.scaleX, h * m.scaleY);
}

type HitTestPointer = (this: Phaser.Input.InputPlugin, pointer: Phaser.Input.Pointer) => Phaser.GameObjects.GameObject[];

export function installFingerReach(): void {
  const proto = Phaser.Input.InputPlugin.prototype as unknown as { hitTestPointer: HitTestPointer };
  const hitTestPointer = proto.hitTestPointer;
  proto.hitTestPointer = function (pointer) {
    const hit = hitTestPointer.call(this, pointer);
    // What stands behind an open panel does not answer, so it does not take
    // the touch from the button beside it either.
    if (!pointer.wasTouch || hit.some((o) => !standsBehindPanel(o))) return hit;
    const inside = this as unknown as { _list: Target[]; manager: { inputCandidate(o: unknown, c: unknown): boolean } };
    const camera = pointer.camera;
    if (!camera) return hit;
    // The touch as this camera sees it. `pointer.worldX` is of the last camera
    // Phaser tried, which is another one where a scene has two (BattleScene's
    // settleArenaZoom).
    const at = camera.getWorldPoint(pointer.x, pointer.y, point);
    // Canvas pixels per CSS pixel.
    const unit = this.scene.scale.gameSize.width / Math.max(1, this.scene.scale.displaySize.width);
    let nearest: Target | undefined;
    let least = Infinity;
    for (const target of inside._list) {
      if (!inside.manager.inputCandidate(target, camera) || standsBehindPanel(target)) continue;
      const b = hitBox(target);
      if (!b) continue;
      const dx = Math.max(b.left - at.x, 0, at.x - b.right);
      const dy = Math.max(b.top - at.y, 0, at.y - b.bottom);
      const reach = (size: number) => Math.max(SLOP * unit, HALF_FINGER * unit - size / 2);
      if (dx > reach(b.width) || dy > reach(b.height)) continue;
      const away = Math.hypot(dx, dy);
      if (away < least) [nearest, least] = [target, away];
    }
    return nearest ? [nearest] : hit;
  };
}
