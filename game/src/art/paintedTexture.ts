import Phaser from 'phaser';

// Paints a texture on a canvas and hands it to the game finished. Phaser's own
// createCanvas uploads the canvas to the GPU while it is still empty and once
// more on refresh(), and copies its pixels back for an access nothing here
// uses. The upload is the larger part of what a panel's frame costs when it is
// first shown, so it is made once.
//
// `onGpu` paints on a canvas the browser keeps on the GPU, as it does a Text's.
// The upload is then a copy within the GPU, several times cheaper for a large
// canvas, but its pixels can go with a lost graphics context: only for a
// texture its owner paints again after one (ui/waveFrame.ts).
export function addPaintedTexture(
  textures: Phaser.Textures.TextureManager,
  key: string,
  width: number,
  height: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
  onGpu = false
): Phaser.Textures.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: !onGpu });
  if (!ctx) throw new Error(`no canvas to paint the texture ${key} on`);
  paint(ctx);
  // A canvas is a texture source like an image, which the types leave out.
  const texture = textures.addImage(key, canvas as unknown as HTMLImageElement);
  if (!texture) throw new Error(`the texture ${key} could not be created`);
  return texture;
}
