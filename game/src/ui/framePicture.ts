import Phaser from 'phaser';

const KEY = 'frame-picture';

// Takes the frame that is about to be drawn as one picture, and gives it to `then` as an image over the scene, as large as
// the canvas. Nothing comes of it once `beside` is gone, which goes with the visit of its scene. It goes from the screen into a texture on the graphics card itself, so that no frame waits
// for it. At most one is there at a time. Only for the WebGL renderer.
export function takeFrame(scene: Phaser.Scene, beside: Phaser.GameObjects.GameObject, then: (picture: Phaser.GameObjects.Image) => void) {
  const { game, textures } = scene;
  game.events.once(Phaser.Core.Events.POST_RENDER, () => {
    if (!beside.active) return;
    const { width, height } = game.canvas;
    const renderer = game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
    const { gl } = renderer;
    if (textures.exists(KEY)) textures.remove(KEY);
    const picture = renderer.createTexture2D(0, gl.LINEAR, gl.LINEAR, gl.CLAMP_TO_EDGE, gl.CLAMP_TO_EDGE, gl.RGBA, null as unknown as object, width, height, false, true, false);
    gl.bindTexture(gl.TEXTURE_2D, picture.webGLTexture);
    gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGB, 0, 0, width, height, 0);
    gl.bindTexture(gl.TEXTURE_2D, null);
    textures.addGLTexture(KEY, picture);
    const size = scene.scale.gameSize;
    // The card has its rows from the bottom up.
    const image = scene.add.image(0, 0, KEY).setOrigin(0).setScrollFactor(0).setDisplaySize(size.width, size.height).setFlipY(true);
    image.once(Phaser.GameObjects.Events.DESTROY, () => textures.exists(KEY) && textures.remove(KEY));
    then(image);
  });
}
