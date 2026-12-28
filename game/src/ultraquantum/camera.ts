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

const moving = new WeakMap<Phaser.Scene, Phaser.Tweens.Tween>();

// Eases the arena to stand with (x, y) in the middle of the screen. The place is
// moved as far as it takes to keep the edge of the painting out of view.
export function moveCamera(scene: Phaser.Scene, x: number, y: number, zoom: number, ms: number, ease = 'Sine.easeInOut') {
  const cam = scene.cameras.main;
  const from = { x: cam.scrollX + FIELD_W / 2, y: cam.scrollY + FIELD_H / 2, zoom: cam.zoom };
  moving.get(scene)?.stop();
  const tween = scene.tweens.addCounter({
    from: 0,
    to: 1,
    duration: ms,
    ease,
    onUpdate: (tw) => {
      const t = tw.getValue() ?? 1;
      const z = from.zoom + (zoom - from.zoom) * t;
      const [w, h] = [FIELD_W / 2 / z + SHAKE_ROOM, FIELD_H / 2 / z + SHAKE_ROOM];
      cam.setZoom(z).centerOn(
        Phaser.Math.Clamp(from.x + (x - from.x) * t, WIDE.x0 + w, WIDE.x1 - w),
        Phaser.Math.Clamp(from.y + (y - from.y) * t, WIDE.top + h, WIDE.bottom - h)
      );
    },
  });
  moving.set(scene, tween);
}

export const returnCamera = (scene: Phaser.Scene, ms: number) => moveCamera(scene, FIELD_W / 2, FIELD_H / 2, 1, ms);

// Exactly at rest, for the moment the two cameras become one again.
export function restCamera(scene: Phaser.Scene) {
  moving.get(scene)?.stop();
  moving.delete(scene);
  scene.cameras.main.setZoom(1).setScroll(0, 0);
}
