import Phaser from 'phaser';

const KEY = 'frame-picture';

// Takes the frame that is about to be drawn as one picture, and then calls `then`. Under WebGL
// it goes from the screen into a texture on the graphics card itself, so that no frame waits
// for it. At most one is there at a time.
export function takeFrame(scene: Phaser.Scene, then: () => void) {
  const { game, textures } = scene;
  game.events.once(Phaser.Core.Events.POST_RENDER, () => {
    const { width, height } = game.canvas;
    const { renderer } = game;
    if (textures.exists(KEY)) textures.remove(KEY);
    if (renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer) {
      const { gl } = renderer;
      const picture = renderer.createTexture2D(0, gl.LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE, gl.RGBA, null as unknown as object, width, height, false, true, false);
      gl.bindTexture(gl.TEXTURE_2D, picture.webGLTexture);
      gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGB, 0, 0, width, height, 0);
      gl.bindTexture(gl.TEXTURE_2D, null);
      textures.addGLTexture(KEY, picture);
    } else textures.createCanvas(KEY, width, height)?.draw(0, 0, game.canvas as unknown as HTMLImageElement);
    then();
  });
}

// Lays the picture over a scene, as large as the canvas.
export function addFrame(scene: Phaser.Scene): Phaser.GameObjects.Image {
  const { width, height } = scene.scale.gameSize;
  // The card has its rows from the bottom up.
  const image = scene.add.image(0, 0, KEY).setOrigin(0).setScrollFactor(0).setDisplaySize(width, height).setFlipY(scene.game.renderer.type === Phaser.WEBGL);
  image.once(Phaser.GameObjects.Events.DESTROY, () => scene.textures.exists(KEY) && scene.textures.remove(KEY));
  return image;
}
