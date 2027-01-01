import type Phaser from 'phaser';

// Large painted pictures that outlive the scene that shows them, so that the next
// one finds them painted: the layers of the guardians, the films of the whirls, the
// instruments of the last Lab. Each would otherwise stay for good, four bytes for a
// pixel on the graphics card and four more in its canvas, and a long run through all
// worlds would hold hundreds of megabytes that nothing shows.
//
// Whoever takes such a picture says so each time (`keepPicture`). As one scene gives
// way to the next (ui/sceneChange.ts), the ones that the scene being left did not take
// go, the plates of the story before the rest and the longest unused first, until those
// that stay fit into KEEP_PIXELS. Nothing on the screen is ever taken away: an object dies
// with its scene, and what a scene took or painted ahead for the next is not touched. The
// room is enough for the rounds between the Lab, a world and its fights to paint nothing
// twice.
const KEEP_PIXELS = 8e6;

interface Kept {
  // Goes before the others when there is no room for all.
  soon: boolean;
  keys: Set<string>;
  visit: number;
}
const kept = new Map<string, Kept>();
// Counts the changes of scene.
let visit = 0;

// `group` names what is painted and dropped as one, `keys` its textures.
export function keepPicture(group: string, ...keys: string[]) {
  const entry = kept.get(group) ?? { soon: false, keys: new Set<string>(), visit };
  entry.visit = visit;
  keys.forEach((key) => entry.keys.add(key));
  // Last used, last in the map.
  kept.delete(group);
  kept.set(group, entry);
}

// The plate of a chapter. A chapter is mostly read once, and a long reading would push out
// the guardians and the instruments that the next visit to the Lab shows again.
export function keepPlate(key: string) {
  keepPicture(key, key);
  kept.get(key)!.soon = true;
}

export function dropOldPictures(textures: Phaser.Textures.TextureManager) {
  const old = [...kept].filter(([, entry]) => entry.visit < visit).sort(([, a], [, b]) => Number(b.soon) - Number(a.soon)).map(([group, { keys }]) => {
    const there = [...keys].filter((key) => textures.exists(key));
    const pixels = there.reduce((sum, key) => sum + textures.get(key).source.reduce((n, s) => n + s.width * s.height, 0), 0);
    return { group, there, pixels };
  });
  let all = old.reduce((sum, { pixels }) => sum + pixels, 0);
  for (const { group, there, pixels } of old) {
    if (all > KEEP_PIXELS || pixels === 0) {
      there.forEach((key) => textures.remove(key));
      kept.delete(group);
      all -= pixels;
    }
  }
  visit += 1;
}
