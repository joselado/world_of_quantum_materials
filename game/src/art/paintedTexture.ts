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
//
// `mips` keeps smaller copies of it for where it is shown much smaller than
// painted, a crystal far down the road: read from the full one there, its
// edges would flicker as it comes closer. The canvas is then rounded up to
// powers of two, which these copies need, and the painting lies at its corner.
export function addPaintedTexture(
  textures: Phaser.Textures.TextureManager,
  key: string,
  width: number,
  height: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
  { onGpu = false, mips = false } = {}
): Phaser.Textures.Texture {
  const canvas = document.createElement('canvas');
  const room = (n: number) => (mips ? 2 ** Math.ceil(Math.log2(n)) : n);
  canvas.width = room(width);
  canvas.height = room(height);
  const ctx = canvas.getContext('2d', { willReadFrequently: !onGpu });
  if (!ctx) throw new Error(`no canvas to paint the texture ${key} on`);
  paint(ctx);
  return addCanvasTexture(textures, key, canvas, mips);
}

// Runs `add` as soon as `paint`, asked once in a frame, answers that everything it paints
// is there, so that no frame waits for a large painting. It ends with `owner` and with the
// scene.
export function oncePainted(scene: Phaser.Scene, owner: Phaser.GameObjects.GameObject, paint: () => boolean, add: () => void) {
  const show = () => {
    if (!paint()) return;
    scene.events.off('update', show);
    add();
  };
  scene.events.on('update', show);
  const stop = () => scene.events.off('update', show);
  owner.once('destroy', stop);
  scene.events.once('shutdown', stop);
}

// The same for a canvas that is painted already.
export function addCanvasTexture(textures: Phaser.Textures.TextureManager, key: string, canvas: HTMLCanvasElement, mips = false): Phaser.Textures.Texture {
  // A canvas is a texture source like an image, which the types leave out.
  const renderer = textures.game.renderer as { mipmapFilter?: number | null; gl?: WebGLRenderingContext };
  const usual = renderer.mipmapFilter;
  if (mips && renderer.gl) renderer.mipmapFilter = renderer.gl.LINEAR_MIPMAP_LINEAR;
  const texture = textures.addImage(key, canvas as unknown as HTMLImageElement);
  if (mips && renderer.gl) renderer.mipmapFilter = usual;
  if (!texture) throw new Error(`the texture ${key} could not be created`);
  return texture;
}

// A texture worked out pixel by pixel, painted a few rows in each call, and true once it is
// there: asked once in a frame, no frame waits for all of it. `begin` is called at the first
// piece, for what all rows share, and gives the painter of one row, which writes the bytes
// of row `y` from `at` on. They are written one by one, since an array for each pixel costs
// about as much as working the pixel out.
type PaintRow = (data: Uint8ClampedArray, y: number, at: number) => void;
const begun = new Map<string, { ctx: CanvasRenderingContext2D; row: number; paintRow: PaintRow }>();

export function paintRows(textures: Phaser.Textures.TextureManager, key: string, w: number, h: number, atOnce: number, begin: () => PaintRow): boolean {
  if (textures.exists(key)) return true;
  let work = begun.get(key);
  if (!work) {
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    begun.set(key, (work = { ctx: canvas.getContext('2d')!, row: 0, paintRow: begin() }));
  }
  const { ctx, row, paintRow } = work;
  const rows = Math.min(atOnce, h - row);
  const pixels = ctx.createImageData(w, rows);
  for (let y = 0; y < rows; y++) paintRow(pixels.data, row + y, 4 * w * y);
  ctx.putImageData(pixels, 0, row);
  work.row += rows;
  if (work.row < h) return false;
  begun.delete(key);
  addCanvasTexture(textures, key, ctx.canvas);
  return true;
}
