import Phaser from 'phaser';
import { DRAW_DISTANCE_TILES, FAR_PART, farDepthAt } from '../scenes/overworld/projection';
import { GROUND_FOG_GLSL } from '../scenes/overworld/terrain/color';

// Draws images with a share of the air's colour mixed into their own, which is how
// a thing far away goes into the distance: Phaser's own drawing can only multiply
// a colour in, or fill the whole shape with one. The share goes where Phaser hands
// the shader its kind of tint, a number of each corner. A plain shape (art/fastGraphics.ts) has it above one and stays
// in its own colour, whichever picture its batch begins with.

const NAME = 'QmAir';
// The landmarks of two worlds, four pictures each, and the mist
// (scenes/overworld/farLand.ts). The shader asks for each pixel which of them it is
// from, and Phaser's own asks through all that the card can hold. A card that holds
// fewer draws them in two batches.
const PICTURES = 9;
const fragment = (pictures: number, declare = '', share = 'min(outTintEffect, 1.0)') => `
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
${declare}void main () {
  vec4 texture;
  if (outTintEffect > 1.5) texture = vec4(1.0);
  ${Array.from({ length: pictures }, (_, i) => `else ${i < pictures - 1 ? `if (outTexId < ${i}.5) ` : ''}texture = texture2D(uMainSampler[${i}], outTexCoord);`).join('\n  ')}
  gl_FragColor = vec4(mix(texture.rgb, outTint.bgr * texture.a, ${share}), texture.a) * outTint.a;
}`;

type InGame = Pick<Phaser.Scene, 'game'>;

// Null under the Canvas renderer.
export function airPipeline({ game }: InGame): Phaser.Renderer.WebGL.WebGLPipeline | null {
  const { renderer } = game;
  if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return null;
  const { pipelines } = renderer;
  if (!pipelines.has(NAME)) pipelines.add(NAME, new Phaser.Renderer.WebGL.Pipelines.MultiPipeline({ game, fragShader: fragment(Math.min(PICTURES, renderer.maxTextures)) } as Phaser.Types.Renderer.WebGL.WebGLPipelineConfig));
  return pipelines.get(NAME);
}

// The same for what stands in the country past the rows of the land
// (scenes/overworld/terrain/farGround.ts), which has written its distance into the depth
// buffer: of a picture only that shows which no nearer land hides. The kind of tint holds
// the distance as well, as a number below zero. One without a distance lies over all of it.
// The share of the air is that at the picture's top. Toward its lower edge it goes over
// into that of the land there, so the foot of a mountain is as far in the air as the
// ground it stands on.
const FAR_NAME = 'QmFarAir';
const PLACES = 4;
const farVertex = `
#define SHADER_NAME QM_FAR_AIR_VS
precision highp float;
uniform mat4 uProjectionMatrix;
attribute vec2 inPosition;
attribute vec2 inTexCoord;
attribute float inTexId;
attribute float inTintEffect;
attribute vec4 inTint;
varying vec2 outTexCoord;
varying float outTexId;
varying float outTintEffect;
varying vec4 outTint;
varying float outFoot;
${GROUND_FOG_GLSL}
void main () {
  gl_Position = uProjectionMatrix * vec4(inPosition, 1.0, 1.0);
  bool far = inTintEffect < 0.0;
  float ahead = floor(-inTintEffect) / ${PLACES.toFixed(1)};
  gl_Position.z = far ? ${farDepthAt(0).toFixed(6)} + ahead * ${(farDepthAt(1) - farDepthAt(0)).toFixed(6)} : -1.0;
  outTexCoord = inTexCoord;
  outTexId = inTexId;
  outTint = inTint;
  outTintEffect = far ? fract(-inTintEffect) : inTintEffect;
  outFoot = far ? max(outTintEffect, groundFog(ahead / ${DRAW_DISTANCE_TILES.toFixed(1)}, 1.0)) : outTintEffect;
}`;
class FarAir extends Phaser.Renderer.WebGL.Pipelines.MultiPipeline {
  onBeforeFlush() {
    const { gl } = this;
    gl.enable(gl.DEPTH_TEST);
    gl.depthRange(...FAR_PART);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(false);
  }
  onAfterFlush() {
    const { gl } = this;
    gl.disable(gl.DEPTH_TEST);
    gl.depthRange(0, 1);
    gl.depthMask(true);
  }
}
export function farAirPipeline({ game }: InGame): Phaser.Renderer.WebGL.WebGLPipeline | null {
  const { renderer } = game;
  if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return null;
  const { pipelines } = renderer;
  if (!pipelines.has(FAR_NAME)) pipelines.add(FAR_NAME, new FarAir({ game, vertShader: farVertex, fragShader: fragment(Math.min(PICTURES, renderer.maxTextures), 'varying float outFoot;\n', 'min(mix(outTintEffect, outFoot, outTexCoord.y * outTexCoord.y * outTexCoord.y), 1.0)') } as Phaser.Types.Renderer.WebGL.WebGLPipelineConfig));
  return pipelines.get(FAR_NAME);
}

// Has a shape of its own colours drawn by one of them, in one batch with the pictures beside it.
export function inAir(shape: Phaser.GameObjects.Graphics, far = false) {
  const program = (far ? farAirPipeline : airPipeline)(shape.scene);
  if (program) shape.setPipeline(program);
}

// Makes both once the game is ready. A pipeline cannot be made while the graphics context
// is lost, which can happen in the middle of a door, but Phaser brings back one that is there.
export function makeAirPipelines(game: Phaser.Game) {
  airPipeline({ game });
  farAirPipeline({ game });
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

// The same for an image drawn by the pipeline of the far country, so many tiles ahead.
export function mixFarAir(image: Phaser.GameObjects.Image, color: number, share: number, ahead: number) {
  mixAir(image, color, -Math.round(Math.max(1, ahead) * PLACES) - Math.min(0.99, share));
}
