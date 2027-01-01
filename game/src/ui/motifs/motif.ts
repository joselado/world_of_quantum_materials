import Phaser from 'phaser';
import { CANVAS_H, CANVAS_W } from '../../config/screen';
import { addCanvasTexture } from '../../art/paintedTexture';
import { allOf } from '../../art/steps';
import type { Steps } from '../../art/steps';

// What lies between the road and a fight: a pattern that closes over the frame while the camera
// goes down (scenes/battle/dive.ts), is there while the arena is built, and opens over it.
//
// A motif is one quad over the whole canvas and a small program of the graphics card, which
// gets only how far it is. What is dear in its picture is painted once, while the panel before
// the fight is read. So a frame of it costs the processor nothing, and nothing is made in it.
export interface Motif {
  closeMs: number;
  openMs: number;
  // The body of the program: `vec4 look(vec2 at)` gives the colour, already times its alpha, at a
  // point of the canvas, from `uRun`, how far the pattern has closed or opened, `uOpen`, 0 while it closes and 1
  // while it opens, and `picture(x, y)`, the painted picture from 0 to 1.
  look: string;
  paint?: () => Steps<HTMLCanvasElement>;
}

const motifs = new Map<string, Motif>();
export const registerMotif = (name: string, motif: Motif) => motifs.set(name, motif);

// The candidates are seen with `?motif=n1`, until one is chosen.
const asked = new URLSearchParams(window.location.search).get('motif') ?? '';
// Null under the Canvas renderer, which has no such program.
export const motifOf = ({ game }: Phaser.Scene): string | null => (game.renderer.type === Phaser.WEBGL && motifs.has(asked) ? asked : null);

const keyOf = (name: string) => `motif-${name}`;

const SHADER = 'QM_MOTIF';
const VERTEX = `
#define SHADER_NAME ${SHADER}_VS
precision mediump float;
attribute vec2 inPosition;
attribute vec2 inTexCoord;
attribute float inTexId;
attribute float inTintEffect;
attribute vec4 inTint;
varying vec2 outTexCoord;
void main () {
  // On the corners of the frame itself, wherever the camera of the scene is.
  outTexCoord = inTexCoord;
  gl_Position = vec4(inTexCoord.x * 2.0 - 1.0, 1.0 - inTexCoord.y * 2.0, 0.0, 1.0);
}`;
const fragmentOf = (look: string) => `
#define SHADER_NAME ${SHADER}_FS
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uMainSampler;
uniform float uRun;
uniform float uOpen;
varying vec2 outTexCoord;
vec3 picture(float x, float y) { return texture2D(uMainSampler, vec2(x, y)).rgb; }
${look}
void main () { gl_FragColor = look(outTexCoord * vec2(${CANVAS_W}.0, ${CANVAS_H}.0)); }`;

class MotifPipeline extends Phaser.Renderer.WebGL.Pipelines.SinglePipeline {
  run = 0;
  opens = 0;
  onBind() {
    this.set1f('uRun', this.run);
    this.set1f('uOpen', this.opens);
  }
}
function pipelineOf({ game }: Phaser.Scene, name: string): MotifPipeline {
  const { pipelines } = game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
  const key = keyOf(name);
  if (!pipelines.has(key)) pipelines.add(key, new MotifPipeline({ game, vertShader: VERTEX, fragShader: fragmentOf(motifs.get(name)!.look) } as Phaser.Types.Renderer.WebGL.WebGLPipelineConfig));
  return pipelines.get(key) as MotifPipeline;
}

// Paints the picture and makes the program, a little in each step.
export function* motifSteps(scene: Phaser.Scene): Steps<void> {
  const name = motifOf(scene);
  if (!name) return;
  const key = keyOf(name);
  pipelineOf(scene, name);
  yield;
  const { paint } = motifs.get(name)!;
  if (!paint || scene.textures.exists(key)) return;
  const canvas = yield* paint();
  if (!scene.textures.exists(key)) addCanvasTexture(scene.textures, key, canvas);
  yield;
}

// No single frame takes more of its way than this, so a long one does not swallow it.
const LONGEST_MS = 50;

function lay(scene: Phaser.Scene, name: string, opens: boolean, depth: number) {
  allOf(motifSteps(scene));
  const pipeline = pipelineOf(scene, name);
  const key = keyOf(name);
  pipeline.opens = opens ? 1 : 0;
  pipeline.run = 0;
  const quad = scene.add.image(0, 0, scene.textures.exists(key) ? key : '__WHITE').setOrigin(0).setScrollFactor(0).setDepth(depth).setPipeline(pipeline);
  return { pipeline, quad };
}

// Closes it over the last part of a way of `wayMs`, and calls `then` at its end.
export function closeMotif(scene: Phaser.Scene, name: string, wayMs: number, depth: number, then: () => void) {
  const { pipeline } = lay(scene, name, false, depth);
  const { closeMs } = motifs.get(name)!;
  const at = { run: 0 };
  scene.tweens.add({ targets: at, run: 1, duration: closeMs, delay: Math.max(0, wayMs - closeMs), onUpdate: () => (pipeline.run = at.run), onComplete: () => ((pipeline.run = 1), then()) });
}

export function openMotif(scene: Phaser.Scene, name: string, depth: number) {
  const { pipeline, quad } = lay(scene, name, true, depth);
  const { openMs } = motifs.get(name)!;
  let ms = 0;
  let first = true;
  const step = (_: number, delta: number) => {
    // The first frame of the fight is the one that was long in the making.
    if (!first) ms += Math.min(LONGEST_MS, delta);
    first = false;
    pipeline.run = Math.min(1, ms / openMs);
    if (ms >= openMs) quad.destroy();
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, step);
  quad.once(Phaser.GameObjects.Events.DESTROY, () => scene.events.off(Phaser.Scenes.Events.UPDATE, step));
}

// --- Motifs that are one painted picture --------------------------------------------------

const ROWS = 12;
// The picture, and under it on the same canvas the order in which it comes and goes: the red of
// a point says when it is covered, the green when it is free again. `point` writes the red, green
// and blue of the picture and these two, each from 0 to 1.
export function* paintPoints(point: (x: number, y: number, out: Float32Array) => void): Steps<HTMLCanvasElement> {
  const canvas = Object.assign(document.createElement('canvas'), { width: CANVAS_W, height: 2 * CANVAS_H });
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const out = new Float32Array(5);
  for (let y0 = 0; y0 < CANVAS_H; y0 += ROWS) {
    const colors = ctx.createImageData(CANVAS_W, ROWS);
    const order = ctx.createImageData(CANVAS_W, ROWS);
    const [a, b] = [colors.data, order.data];
    for (let i = 0, y = y0; y < y0 + ROWS; y++)
      for (let x = 0; x < CANVAS_W; x++, i += 4) {
        point(x + 0.5, y + 0.5, out);
        a[i] = 255 * out[0];
        a[i + 1] = 255 * out[1];
        a[i + 2] = 255 * out[2];
        b[i] = 255 * out[3];
        b[i + 1] = 255 * out[4];
        a[i + 3] = b[i + 3] = 255;
      }
    ctx.putImageData(colors, 0, y0);
    ctx.putImageData(order, 0, CANVAS_H + y0);
    yield;
  }
  return canvas;
}

// The program of such a motif. `light` is the colour of its front, `wide` how far the light of the
// front reaches behind it, `edge` how soft the front is, both as shares of the whole way.
export const paintedLook = (light: [number, number, number], wide: number, edge: number) => `
vec4 look(vec2 at) {
  float y = at.y / ${2 * CANVAS_H}.0;
  float x = at.x / ${CANVAS_W}.0;
  vec3 order = picture(x, 0.5 + clamp(y, 0.0008, 0.4992));
  float past = uRun * ${(1 + 2 * wide + edge).toFixed(3)} - mix(order.r, order.g, uOpen) - ${(0.5 * wide).toFixed(3)};
  float reached = smoothstep(0.0, ${edge.toFixed(4)}, past);
  float cover = mix(reached, 1.0 - reached, uOpen);
  float near = max(0.0, 1.0 - abs(past - ${(0.5 * edge).toFixed(4)}) / ${wide.toFixed(3)});
  float glow = near * near * smoothstep(0.0, 0.06, uRun) * smoothstep(1.0, 0.94, uRun * uOpen);
  vec3 color = picture(x, clamp(y, 0.0008, 0.4992)) * cover + vec3(${light.join(', ')}) * glow * mix(0.55, 0.85, cover);
  return vec4(color, max(cover, 0.5 * glow));
}`;
