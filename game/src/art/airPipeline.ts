import Phaser from 'phaser';

// Draws images with a share of the air's colour mixed into their own, which is how
// a thing far away goes into the distance: Phaser's own drawing can only multiply
// a colour in, or fill the whole shape with one. The share goes where Phaser hands
// the shader its kind of tint, a number of each corner.

const NAME = 'QmAir';
// The landmarks of two worlds, four pictures each, and the mist
// (scenes/overworld/farLand.ts). The shader asks for each pixel which of them it is
// from, and Phaser's own asks through all that the card can hold. A card that holds
// fewer draws them in two batches.
const PICTURES = 9;
const fragment = (pictures: number) => `
#define SHADER_NAME QM_AIR_FS
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uMainSampler[${pictures}];
varying vec2 outTexCoord;
varying float outTexId;
varying float outTintEffect;
varying vec4 outTint;
void main () {
  vec4 texture;
  ${Array.from({ length: pictures }, (_, i) => `${i ? 'else ' : ''}${i < pictures - 1 ? `if (outTexId < ${i}.5) ` : ''}texture = texture2D(uMainSampler[${i}], outTexCoord);`).join('\n  ')}
  gl_FragColor = vec4(mix(texture.rgb, outTint.bgr * texture.a, outTintEffect), texture.a) * outTint.a;
}`;

// Null under the Canvas renderer.
export function airPipeline(scene: Phaser.Scene): Phaser.Renderer.WebGL.WebGLPipeline | null {
  const renderer = scene.sys.renderer;
  if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return null;
  const { pipelines } = renderer;
  if (!pipelines.has(NAME)) pipelines.add(NAME, new Phaser.Renderer.WebGL.Pipelines.MultiPipeline({ game: scene.game, fragShader: fragment(Math.min(PICTURES, renderer.maxTextures)) } as Phaser.Types.Renderer.WebGL.WebGLPipelineConfig));
  return pipelines.get(NAME);
}

// Draws an image by Phaser's shader for one picture at a time, for one that covers
// much of the frame. Only for the first things of a frame: a second use of the same
// pipeline in one frame writes to a buffer that the card is reading, and that costs
// more than the shader saves.
export function drawPlain(image: Phaser.GameObjects.Image): Phaser.GameObjects.Image {
  const { renderer } = image.scene.sys;
  return renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer ? image.setPipeline(renderer.pipelines.MOBILE_PIPELINE) : image;
}

// How much of the air lies over an image drawn by the air's pipeline.
export function mixAir(image: Phaser.GameObjects.Image, color: number, share: number) {
  image.setTint(color);
  image.tintFill = share as unknown as boolean;
}
