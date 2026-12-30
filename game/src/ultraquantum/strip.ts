import Phaser from 'phaser';
import { addCanvasTexture } from '../art/paintedTexture';

// A strip of triangles with room for as many corners as it needs. Phaser's own
// pipeline for them holds 1536 and draws a longer strip as far as that and then
// as a stray line, so the strips here have a larger one. None of them is longer
// than CORNERS.
//
// It asks for one texture a pixel, and it draws light: a painting whose red is the
// body, in the tint of its corner, and whose green is the white core that is added
// on top. So a sheet of light covers the screen once and not once for each.
const PIPELINE = 'uq-strips';
const CORNERS = 6144;
const FRAGMENT = `
#define SHADER_NAME UQ_STRIP_FS
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uMainSampler[1];
varying vec2 outTexCoord;
varying float outTexId;
varying float outTintEffect;
varying vec4 outTint;
void main () {
  vec4 painted = texture2D(uMainSampler[0], outTexCoord);
  vec4 tint = vec4(outTint.bgr * outTint.a, outTint.a);
  float core = painted.g * (outTintEffect - 1.0) * outTint.a;
  gl_FragColor = outTintEffect < 0.5 ? painted * tint : vec4(tint.rgb * painted.r + core, tint.a * painted.r);
}`;

// Whether strips are seen at all: the Canvas renderer has no triangles.
export const drawsStrips = (scene: Phaser.Scene) => scene.sys.renderer.type === Phaser.WEBGL;

// Called by the title of the edition too: a pipeline cannot be made while the graphics
// context is lost, but Phaser brings back one that is there.
export function makeStripPipeline(scene: Phaser.Scene) {
  if (!drawsStrips(scene)) return;
  const { pipelines } = scene.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
  if (pipelines.has(PIPELINE)) return;
  const config = { game: scene.game, batchSize: CORNERS / 6, fragShader: FRAGMENT };
  pipelines.add(PIPELINE, new Phaser.Renderer.WebGL.Pipelines.RopePipeline(config as Phaser.Types.Renderer.WebGL.WebGLPipelineConfig));
}

export function addStrip(scene: Phaser.Scene, key: string, points: number): Phaser.GameObjects.Rope {
  const places = Array.from({ length: points }, (_, i) => ({ x: i, y: 0 }));
  const rope = scene.add.rope(0, 0, key, undefined, places as Phaser.Math.Vector2[]);
  if (drawsStrips(scene)) {
    makeStripPipeline(scene);
    rope.setPipeline(PIPELINE);
  }
  return rope;
}

// Says that the strip shows a painting of light, and how strong its white core is.
// Phaser hands the shader its kind of tint, which is a number of each corner.
export const asLight = (rope: Phaser.GameObjects.Rope, cores: number) => {
  rope.tintFill = (1 + Math.min(1, Math.max(0, cores))) as unknown as boolean;
};

// Paints light, once: how strong the body and the white core are at a place, both
// from 0 to 1 across and down.
export function paintStripLight(textures: Phaser.Textures.TextureManager, key: string, w: number, h: number, light: (u: number, v: number) => [number, number]) {
  if (textures.exists(key)) return;
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const ctx = canvas.getContext('2d')!;
  const pixels = ctx.createImageData(w, h);
  const byte = (v: number) => Math.round(255 * Math.min(1, Math.max(0, v)));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [body, core] = light((x + 0.5) / w, (y + 0.5) / h);
      pixels.data.set([byte(body), byte(core), 0, 255], 4 * (y * w + x));
    }
  }
  ctx.putImageData(pixels, 0, 0);
  addCanvasTexture(textures, key, canvas);
}
