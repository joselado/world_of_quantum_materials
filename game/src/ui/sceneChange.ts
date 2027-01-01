import Phaser from 'phaser';
import { CANVAS_H, CANVAS_W } from '../config/screen';
import { playEncounterSfx } from '../audio/sfx';
import { dropOldPictures } from '../art/keptPictures';
import { addFrame, takeFrame } from './framePicture';
import { fightOf, motifOn } from './motifs/ahead';
import { closeMotif, openMotif, wayOf } from './motifs/motif';
import './motifs/normal';
import './motifs/golems';

// How one screen gives way to the next. The scene being left is covered, the
// next one starts under the cover, and the cover lifts once its create() is
// done. A walk through a door is a short fade to the dark of the
// night sky; a battle breaks in as a front of rhombic facets, the tiling of a
// crystal plane, sweeping across from the lower left. A battle that starts on the
// road has no cover: the scene being left moves its own camera into the place of the
// fight (`Move`), and its last picture goes over into the arena.
//
// Only a change asked for through `changeScene` leaves a cover to lift, so a
// scene started any other way (a check script's jump, the first Title) is
// simply there.
export type SceneCover = 'fade' | 'facets' | 'dive';

// What the scene being left does until the next one starts, told how far it is, 0 to 1.
export interface Move {
  ms: number;
  to(share: number): void;
}

const COVER_COLOR = 0x070a20;
const COVER_MS: Record<SceneCover, number> = { fade: 140, facets: 260, dive: 0 };
const LIFT_MS: Record<SceneCover, number> = { fade: 240, facets: 380, dive: 260 };
const COVER_DEPTH = 100000;

const FACET_W = 122;
const FACET_H = 96;
const FACET_COLORS = [0x151c42, 0x1d2658, 0x101637];
const FACET_EDGE = 0x8fe6ff;
// How much of the sweep separates the first facet from the last.
const FACET_SPREAD = 0.62;

const leaving = new WeakSet<Phaser.Scene>();

// Whether `scene` is on its way out, covered or being covered. For a script
// that drives the game (scripts/lib/game-page.mjs) and has to wait it out.
export const isLeaving = (scene: Phaser.Scene): boolean => leaving.has(scene);

// Covers the screen and starts `key` behind the cover. Nothing pressed
// meanwhile reaches the scene that is going away, and a second call while one
// is under way does nothing.
export function changeScene(scene: Phaser.Scene, key: string, data?: object, cover: SceneCover = 'fade', move?: Move) {
  if (leaving.has(scene)) return;
  leaving.add(scene);
  if (cover !== 'fade') playEncounterSfx();
  scene.input.enabled = false;
  if (scene.input.keyboard) {
    scene.input.keyboard.resetKeys();
    scene.input.keyboard.enabled = false;
  }
  // Phaser takes the pointer back when a scene starts, but not the keyboard,
  // and the same scene object is used for the next visit.
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    leaving.delete(scene);
    if (scene.input.keyboard) scene.input.keyboard.enabled = true;
  });
  const motif = cover === 'dive' ? motifOn(scene, data as Parameters<typeof motifOn>[1]) : null;
  const fight = motif ? fightOf(scene, data as Parameters<typeof fightOf>[1]) : null;
  const wayMs = move && motif ? wayOf(motif, move.ms) : (move?.ms ?? 0);
  const start = () => {
    scene.scene.get(key).events.once(Phaser.Scenes.Events.CREATE, (next: Phaser.Scene) => (motif ? openMotif(next, motif, COVER_DEPTH, fight!) : cover === 'dive' ? dissolve(next, LIFT_MS.dive) : play(next, cover, LIFT_MS[cover], 1, 0)));
    dropOldPictures(scene.textures);
    scene.scene.start(key, data);
  };
  if (move) {
    scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration: wayMs,
      ease: 'Sine.easeInOut',
      onUpdate: (tween) => move.to(tween.getValue() ?? 1),
      onComplete: () => {
        move.to(1);
        if (cover === 'dive' && !motif) takeFrame(scene, start);
      },
    });
  }
  if (motif) closeMotif(scene, motif, wayMs, COVER_DEPTH, fight!, start);
  // A cover closes over the last of the way.
  if (cover !== 'dive') play(scene, cover, COVER_MS[cover], 0, 1, start, move ? wayMs - COVER_MS[cover] : 0);
}

// The last picture of the scene that was left, over the next one, until it is gone.
function dissolve(scene: Phaser.Scene, duration: number) {
  const picture = addFrame(scene).setDepth(COVER_DEPTH);
  scene.tweens.add({ targets: picture, alpha: 0, duration, ease: 'Sine.easeInOut', onComplete: () => picture.destroy() });
}

function play(scene: Phaser.Scene, cover: SceneCover, duration: number, from: number, to: number, onDone?: () => void, delay = 0) {
  const g = scene.add.graphics().setScrollFactor(0).setDepth(COVER_DEPTH);
  const draw = cover === 'fade' ? drawFade : drawFacets;
  draw(g, from, to > from);
  scene.tweens.addCounter({
    from,
    to,
    delay,
    duration,
    ease: cover === 'fade' ? 'Sine.easeInOut' : 'Linear',
    onUpdate: (tween) => draw(g, tween.getValue() ?? to, to > from),
    onComplete: () => {
      if (onDone) onDone();
      else g.destroy();
    },
  });
}

// Past the canvas on every side, for a camera that is pulled back.
function drawFade(g: Phaser.GameObjects.Graphics, amount: number) {
  g.clear();
  g.fillStyle(COVER_COLOR, amount);
  g.fillRect(-CANVAS_W, -CANVAS_H, 3 * CANVAS_W, 3 * CANVAS_H);
}

// Each facet grows from its own centre to its full rhombus as the front
// reaches it, and on the far side shrinks away in the same order.
function drawFacets(g: Phaser.GameObjects.Graphics, amount: number, covering: boolean) {
  g.clear();
  const run = covering ? amount : 1 - amount;
  const cols = Math.ceil(CANVAS_W / FACET_W);
  const rows = Math.ceil(CANVAS_H / FACET_H);
  for (let half = 0; half < 2; half++) {
    for (let i = -half; i <= cols; i++) {
      for (let j = -half; j <= rows; j++) {
        const x = (i + half / 2) * FACET_W;
        const y = (j + half / 2) * FACET_H;
        const along = Phaser.Math.Clamp((x / CANVAS_W + 1 - y / CANVAS_H) / 2, 0, 1);
        const reached = Phaser.Math.Clamp((run - along * FACET_SPREAD) / (1 - FACET_SPREAD), 0, 1);
        const size = covering ? reached : 1 - reached;
        if (size <= 0) continue;
        // A shade past the lattice's own size, so two full facets leave no
        // seam between them.
        const w = (FACET_W / 2) * size * 1.02;
        const h = (FACET_H / 2) * size * 1.02;
        const points = [new Phaser.Math.Vector2(x, y - h), new Phaser.Math.Vector2(x + w, y), new Phaser.Math.Vector2(x, y + h), new Phaser.Math.Vector2(x - w, y)];
        g.fillStyle(FACET_COLORS[(((i * 7 + j * 5 + half * 4 + i * j) % 3) + 3) % 3], 1);
        g.fillPoints(points, true);
        if (size < 1) {
          g.lineStyle(2, FACET_EDGE, 0.75 * (1 - size));
          g.strokePoints(points, true, true);
        }
      }
    }
  }
}
