import type Phaser from 'phaser';

// Work that can rest after each of its steps, so that what is dear to make can be made a
// little in every frame before it is needed.
export type Steps<T> = Generator<void, T, void>;

// All of it at once.
export function allOf<T>(work: Steps<T>): T {
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}

// The milliseconds of this frame that such work may take. It is a share of the frame, so
// that a slow machine is ready about as soon as a quick one, and never more than is felt.
export const sliceOf = (scene: Phaser.Scene) => Math.min(8, 0.18 * scene.game.loop.delta);
