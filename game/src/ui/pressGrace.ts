// The guard against the second press of a double click. A panel rebuilds
// itself inside the press that changed it, so what stands under the pointer a
// moment later can be another button: the next question's answer, the next
// slot for sale, the "Set aside" of the passive just learned. A panel arms the
// grace once its new content is up, and the buttons that spend or decide
// something ask it before they act. Counted in wall time and shared by every
// panel and by the questions of a battle, since only one is ever open.

// Longer than the gap in a double click, shorter than reading.
const PRESS_GRACE_MS = 250;

let armedAt = -Infinity;

export function armPressGrace() {
  armedAt = performance.now();
}

export function inPressGrace(): boolean {
  return performance.now() - armedAt < PRESS_GRACE_MS;
}
