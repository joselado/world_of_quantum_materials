import type Phaser from 'phaser';
import { REBAKED } from '../art/bake';

// More arena around the painted one, for a camera that goes further back than
// the one of a normal Ultimate. It goes on as its own mirror image, the land at
// both sides and the sky above, so no seam shows and nothing more is painted. It
// is shown only while the camera is away from its rest.
export class WideArena {
  private readonly pieces: Phaser.GameObjects.Image[];

  constructor(
    scene: Phaser.Scene,
    private readonly backdrop: Phaser.GameObjects.Image,
    arena: <T extends Phaser.GameObjects.GameObject>(o: T) => T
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
    this.follow();
    this.show(false);
    backdrop.on(REBAKED, () => this.follow());
  }

  show(on: boolean) {
    for (const image of this.pieces) image.setVisible(on);
  }

  // The painting is made anew when the game changes its resolution (art/bake.ts),
  // also in the middle of an attack, and the mirror images then show the new one.
  private follow() {
    const { texture, scaleX, scaleY } = this.backdrop;
    for (const image of this.pieces) image.setTexture(texture.key).setScale(scaleX, scaleY);
  }
}
