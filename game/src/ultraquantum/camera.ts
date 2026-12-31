import Phaser from 'phaser';
import { FIELD_H, FIELD_W } from '../scenes/battle/hud';

// The camera of an ultraquantum attack. It comes close while the light gathers,
// goes far back at the impact and up into the sky, and returns. Only the arena
// moves: the bars, the menu and the text have a camera of their own meanwhile
// (BattleScene's hudApart).

// What the camera may show of the widened arena (wideArena.ts). Above, it ends
// before the mirror image of the sky comes to the horizon.
export const WIDE = { x0: -480, x1: FIELD_W + 480, top: -318, bottom: FIELD_H + 110 };
// As far back as the camera goes. A normal Ultimate stops at 0.72.
export const FAR_ZOOM = 0.55;
// Room for the shake of a hit, in pixels of the arena.
const SHAKE_ROOM = 16;

// Where the arena rests in a fight that is seen from further away (lastFight.ts),
// and how much of it is painted there. At zoom 1 and WIDE without one.
export interface RestCamera {
  zoom: number;
  x: number;
  y: number;
  w: number;
  h: number;
}
const resting = new WeakMap<Phaser.Scene, RestCamera>();
export function setRestCamera(scene: Phaser.Scene, rest: RestCamera | null) {
  if (rest) resting.set(scene, rest);
  else resting.delete(scene);
}
// The same for a stage of an ordinary fight that is held further back, in the arena
// that every fight has.
export const restAt = (scene: Phaser.Scene, zoom: number) =>
  setRestCamera(scene, zoom === 1 ? null : { zoom, x: WIDE.x0, y: WIDE.top, w: WIDE.x1 - WIDE.x0, h: WIDE.bottom - WIDE.top });
export const restZoom = (scene: Phaser.Scene) => resting.get(scene)?.zoom ?? 1;

// A scene whose camera stays where it was put, whatever an attack asks for
// (smallStage.ts).
const held = new WeakSet<Phaser.Scene>();
export const holdCamera = (scene: Phaser.Scene) => void held.add(scene);

const moving = new WeakMap<Phaser.Scene, Phaser.Tweens.Tween>();

// Eases the arena to stand with (x, y) in the middle of the screen. The place is
// moved as far as it takes to keep the edge of the painting out of view.
export function moveCamera(scene: Phaser.Scene, x: number, y: number, zoom: number, ms: number, ease = 'Sine.easeInOut', back = false) {
  if (held.has(scene)) return;
  const cam = scene.cameras.main;
  const from = { x: cam.scrollX + FIELD_W / 2, y: cam.scrollY + FIELD_H / 2, zoom: cam.zoom };
  const rest = resting.get(scene);
  const seen = rest ? { x0: rest.x, x1: rest.x + rest.w, top: rest.y, bottom: rest.y + rest.h } : WIDE;
  moving.get(scene)?.stop();
  const tween = scene.tweens.addCounter({
    from: 0,
    to: 1,
    duration: ms,
    ease,
    onUpdate: (tw) => {
      const t = tw.getValue() ?? 1;
      const z = from.zoom + (zoom - from.zoom) * t;
      // On the way back the room for the shake goes, so that it ends exactly at rest.
      const room = back ? SHAKE_ROOM * (1 - t) : SHAKE_ROOM;
      const [w, h] = [FIELD_W / 2 / z + room, FIELD_H / 2 / z + room];
      cam.setZoom(z).centerOn(
        Phaser.Math.Clamp(from.x + (x - from.x) * t, seen.x0 + w, seen.x1 - w),
        Phaser.Math.Clamp(from.y + (y - from.y) * t, seen.top + h, seen.bottom - h)
      );
    },
  });
  moving.set(scene, tween);
}

export const returnCamera = (scene: Phaser.Scene, ms: number) => moveCamera(scene, FIELD_W / 2, FIELD_H / 2, restZoom(scene), ms, undefined, true);

// Exactly at rest, for the moment the two cameras become one again.
export function restCamera(scene: Phaser.Scene) {
  moving.get(scene)?.stop();
  moving.delete(scene);
  scene.cameras.main.setZoom(restZoom(scene)).setScroll(0, 0);
}
