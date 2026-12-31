import type Phaser from 'phaser';
import { REBAKED } from '../art/bake';
import { sliceOf } from '../art/steps';
import type { Steps } from '../art/steps';

// How far over the painting its mirror image is gone.
const SKY_FADE = 80;

// More arena around the painted one, for a camera that goes further back than
// the one of a normal Ultimate. It goes on as its own mirror image, the land at
// both sides and the sky above, so no seam shows. The mirrored
// sky goes over into its plain colour before a second sun or cloud would show in it. It
// is shown only while the camera is away from its rest.
//
// To the right the camera goes far enough that one sees the mirror, so there the land
// itself goes on (`goOn`). It is painted while the player chooses a move, a little in every
// frame, and the mirror image is there until it is ready.
export class WideArena {
  private pieces: Phaser.GameObjects.Image[];
  private readonly sky: Phaser.GameObjects.Image[];
  private shown = false;
  private beside: Phaser.GameObjects.Image[] = [];

  constructor(
    scene: Phaser.Scene,
    private readonly backdrop: Phaser.GameObjects.Image,
    arena: <T extends Phaser.GameObjects.GameObject>(o: T) => T,
    skyTop: number
  ) {
    const { x, y, displayWidth: w, displayHeight: h, texture } = backdrop;
    this.pieces = [false, true].flatMap((sky) =>
      [-1, 0, 1]
        .filter((side) => sky || side !== 0)
        .map((side) => {
          const image = arena(scene.add.image(x + side * w, sky ? y - h : y, texture.key));
          image.setOrigin(0, 0).setFlip(side !== 0, sky).setDepth(backdrop.depth);
          scene.children.moveBelow(image as Phaser.GameObjects.GameObject, backdrop);
          return image;
        })
    );
    const plain = (bottom: number, height: number, foot: number) => {
      const image = arena(scene.add.image(x - w, bottom, '__WHITE')).setOrigin(0, 1).setDisplaySize(3 * w, height).setTint(skyTop).setAlpha(1, 1, foot, foot).setDepth(backdrop.depth);
      scene.children.moveBelow(image as Phaser.GameObjects.GameObject, backdrop);
      return image;
    };
    this.sky = [plain(y, SKY_FADE, 0), plain(y - SKY_FADE, h - SKY_FADE, 1)];
    this.follow();
    this.show(false);
    backdrop.on(REBAKED, () => this.follow());
  }

  // Takes `work`, the land past the right edge, in steps while `free`, and shows it once it
  // is there.
  goOn(scene: Phaser.Scene, work: Steps<Phaser.GameObjects.Image | null>, free: () => boolean) {
    const step = () => {
      if (this.shown || !free()) return;
      const until = performance.now() + sliceOf(scene);
      let made = work.next();
      while (!made.done && performance.now() < until) made = work.next();
      if (!made.done) return;
      stop();
      if (made.value) this.take(scene, made.value);
    };
    const stop = () => {
      scene.events.off('update', step);
      scene.events.off('shutdown', stop);
    };
    scene.events.on('update', step);
    scene.events.once('shutdown', stop);
  }

  // The land and, over it, the mirror image of its sky, in place of those of the painting.
  private take(scene: Phaser.Scene, land: Phaser.GameObjects.Image) {
    const { backdrop } = this;
    const right = this.pieces.filter((image) => image.x > backdrop.x);
    const [, sky] = right;
    this.pieces = this.pieces.filter((image) => !right.includes(image));
    right[0].destroy();
    const follow = () => sky.setTexture(land.texture.key).setScale(land.scaleX, land.scaleY);
    follow();
    sky.setFlipX(false).setPosition(land.x, land.y - land.displayHeight);
    land.on(REBAKED, follow);
    for (const image of [land, sky]) scene.children.moveBelow(image.setDepth(backdrop.depth).setVisible(false) as Phaser.GameObjects.GameObject, backdrop);
    // The plain colour lies over the mirrored sky.
    for (const image of this.sky) scene.children.moveBelow(image as Phaser.GameObjects.GameObject, backdrop);
    this.beside = [land, sky];
  }

  show(on: boolean) {
    this.shown = on;
    for (const image of [...this.pieces, ...this.beside, ...this.sky]) image.setVisible(on);
  }

  // The painting is made anew when the game changes its resolution (art/bake.ts),
  // also in the middle of an attack, and the mirror images then show the new one.
  private follow() {
    const { texture, scaleX, scaleY } = this.backdrop;
    for (const image of this.pieces) image.setTexture(texture.key).setScale(scaleX, scaleY);
  }
}
