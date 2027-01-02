import Phaser from 'phaser';
import { isLeaving } from '../ui/sceneChange';
import { ANIMATIONS } from './animations';
import { paintLight, type Cast } from './attacks';
import { holdCamera } from './camera';

// The ultraquantum animation of an attack on the small stage of a guardian's panel. It
// is the one of a fight, sound and all, composed for the whole arena. So it plays in a
// scene of its own that lies over the panel and looks through a window of the size of
// the stage, with a camera that stands still and sees both crystals' places.
//
// The scene is made once and then sleeps between two demonstrations. It lives as long
// as the frame of the stage, so closing or rebuilding the panel ends it.

const KEY = 'UltraquantumStage';
// Where the attack starts and lands, wider apart and flatter than in a fight, and what
// the camera looks at.
const FROM = { x: 150, y: 322 };
const TO = { x: 700, y: 222 };
const MIDDLE = { x: 427, y: 248 };
// The height of the arena that the window shows.
const SEEN = 330;
// The waves of an attack run on after its turn, and then comes a short rest.
const REST_MS = 1300;

interface Show {
  host: Phaser.Scene;
  clip: { x: number; y: number; width: number; height: number };
  moveId: string;
  color: number;
  level: Cast['level'];
}
let wanted: Show | null = null;

class SmallStage extends Phaser.Scene {
  private waits = false;

  constructor() {
    super(KEY);
  }

  create() {
    this.input.enabled = false;
    holdCamera(this);
    if (wanted) this.show();
    else this.sleep();
  }

  update() {
    if (!wanted || isLeaving(wanted.host) || !wanted.host.scene.isActive()) return this.sleep();
    // The light is painted piece by piece, one on each frame, the first time.
    if (this.waits && paintLight(this.textures)) this.play();
  }

  show() {
    this.clear();
    const { x, y, width, height } = wanted!.clip;
    this.cameras.main.setViewport(x, y, width, height).setZoom(height / SEEN).centerOn(MIDDLE.x, MIDDLE.y);
    this.scene.bringToTop();
    this.waits = true;
  }

  private play() {
    this.waits = false;
    if (!wanted) return;
    const { moveId, color, level } = wanted;
    const again = () => {
      this.clear();
      this.play();
    };
    ANIMATIONS[moveId](
      { scene: this, onLand: (obj) => obj, shown: true },
      { from: { ...FROM }, to: { ...TO }, color, level, onImpact: () => {}, onComplete: () => void this.time.delayedCall(REST_MS, again) }
    );
  }

  sleep() {
    wanted = null;
    this.clear();
    this.sys.setActive(false).setVisible(false);
  }

  private clear() {
    this.waits = false;
    this.tweens.killAll();
    this.time.removeAllEvents();
    this.cameras.main.resetFX();
    this.children.removeAll(true);
  }
}

export const hasSmallStage = (moveId: string) => moveId in ANIMATIONS;

// Plays it over and over for as long as `frame` stands.
export function playOnSmallStage(show: Show, frame: Phaser.GameObjects.GameObject) {
  wanted = show;
  frame.once(Phaser.GameObjects.Events.DESTROY, () => {
    if (wanted !== show) return;
    wanted = null;
    const stage = show.host.game?.scene.getScene(KEY) as SmallStage | null;
    if (stage?.sys.isActive()) stage.sleep();
  });
  const manager = show.host.game.scene;
  const stage = manager.getScene(KEY) as SmallStage | null;
  if (!stage) return void manager.add(KEY, SmallStage, true);
  const { status } = stage.sys.settings;
  if (status !== Phaser.Scenes.RUNNING && status !== Phaser.Scenes.PAUSED) return void manager.start(KEY);
  stage.sys.setActive(true).setVisible(true);
  stage.show();
}
