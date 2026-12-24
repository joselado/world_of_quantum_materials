// The guard against the second press of a double click. What stands under the
// pointer a moment after a press can be another button: a panel rebuilds
// itself inside the press that changed it, a closed panel uncovers the room,
// a new scene comes up in place of the last one. Whatever takes the place
// arms the grace once it is up, and the buttons that spend, decide or leave
// ask it before they act. Counted in wall time and shared by every scene and
// panel, since only one is ever in front.

// Longer than the gap in a double click, shorter than reading.
const PRESS_GRACE_MS = 250;

// What a scene arms as it opens. The first press is then further back, by the
// time the scene took to build.
export const SCENE_GRACE_MS = 400;

let until = -Infinity;

export function armPressGrace(ms = PRESS_GRACE_MS) {
  until = Math.max(until, performance.now() + ms);
}

export function inPressGrace(): boolean {
  return performance.now() < until;
}
