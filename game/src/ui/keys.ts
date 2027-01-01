import Phaser from 'phaser';

const spent = new WeakSet<KeyboardEvent>();

// A key that does one thing per press. A key held down repeats its keydown,
// and Phaser drops the repeats only for a key it already holds a Key object
// for as pressed: never for Enter or F, and not for a Space that was already
// down when the scene started. Through here a held key acts once, wherever it
// was first pressed. So does a key pressed twice within one frame: Phaser goes
// over every event of the frame again at each new one, so the events already
// taken are remembered. With Ctrl, Cmd or Alt held the key is a shortcut of
// the browser's own (Ctrl+F searches the page) and is left to it. The binding
// belongs to the scene's own keyboard plugin
// and goes with it at shutdown; the function handed back drops it earlier.
//
// An action that gives back true has taken the press, and whatever is bound to the same key
// after it does not hear of it.
export function onKeyPress(scene: Phaser.Scene, key: string, action: () => boolean | void): () => void {
  const name = `keydown-${key}`;
  const taken = new WeakSet<KeyboardEvent>();
  const handler = (event?: KeyboardEvent) => {
    if (event) {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || taken.has(event) || spent.has(event)) return;
      taken.add(event);
    }
    if (action() === true && event) spent.add(event);
  };
  scene.input.keyboard?.on(name, handler);
  return () => {
    scene.input.keyboard?.off(name, handler);
  };
}
