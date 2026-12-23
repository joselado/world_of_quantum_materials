import Phaser from 'phaser';

// A key that does one thing per press. A key held down repeats its keydown,
// and Phaser drops the repeats only for a key it already holds a Key object
// for as pressed: never for Enter or F, and not for a Space that was already
// down when the scene started. Through here a held key acts once, wherever it
// was first pressed. The binding belongs to the scene's own keyboard plugin
// and goes with it at shutdown; the function handed back drops it earlier.
export function onKeyPress(scene: Phaser.Scene, key: string, action: () => void): () => void {
  const name = `keydown-${key}`;
  const handler = (event?: KeyboardEvent) => {
    if (!event?.repeat) action();
  };
  scene.input.keyboard?.on(name, handler);
  return () => {
    scene.input.keyboard?.off(name, handler);
  };
}
