import Phaser from 'phaser';
import { CANVAS_H, CANVAS_W } from '../../config/screen';
import { addCanvasTexture } from '../../art/paintedTexture';
import { allOf } from '../../art/steps';
import type { Steps } from '../../art/steps';
import { PLAYER_POS } from '../../scenes/battle/hud';
import { takeFrame } from '../framePicture';
import { stillness } from '../motion';
import { LATTICES } from './tiling';
import type { Lattice } from './tiling';

// What lies between the road and a fight: a pattern that closes over the screen that the player has just
// answered, is there while the arena is built, and opens over the fight.
//
// A motif is one quad over the whole canvas and a small program of the graphics card, which
// gets only how far it is. What is dear in its picture is painted once, while the panel before
// the fight is read. So a frame of it costs the processor nothing, and nothing is made in it.

export interface Point {
  x: number;
  y: number;
}
// The fight as far as a motif shows it: the colour of the opponent, that of the crystal of the player, the
// world, and where the two are, the opponent on the screen that is left (`foeFrom`) and in the fight (`foeTo`),
// and the crystal of the player on that screen (`ownFrom`).
export interface Fight {
  color: number;
  own: number;
  world: number;
  foeFrom: Point;
  foeTo: Point;
  ownFrom: Point;
}
export interface Motif {
  closeMs: number;
  openMs: number;
  // The body of the program: `vec4 look(vec2 at)` gives the colour, already times its alpha, at a
  // point of the canvas, from `uRun`, how far the pattern has closed or opened, `uOpen`, 0 while it closes and 1
  // while it opens, and `picture(x, y)`, the painted picture from 0 to 1.
  look: string;
  // The picture of a lattice, without colour.
  paint: (lattice: Lattice) => Steps<HTMLCanvasElement>;
  // The two colours and the light of a world (`uA`, `uB`, `uLight`).
  tones: (world: number) => [number, number, number];
  // What takes a point to its place in the cells of the lattice (`uNet`).
  net?: (lattice: Lattice) => number[];
  // The light of a crystal (`uOwn`, `uFoe`), where it is not its colour.
  light?: (color: number) => number;
  // How long the pattern stays closed over the fight (`uHold`, 0 to 1). In this time the middle of it goes from where
  // the opponent was on the screen that is left to where it stands in the fight (`uFoeAt`), and that
  // of the crystal of the player too (`uOwnAt`).
  holdMs?: number;
  // The fight stands still until the pattern opens. Such a motif is long, so a press goes past it, and where little motion is
  // asked for it comes as a picture that fades in and out (`MotifPipeline.calm`).
  waits?: boolean;
  // What lays the pattern in each frame, where that is not one quad over the whole frame.
  // `middle` is where the opponent is.
  plates?: (lattice: Lattice, middle: Point) => (at: MotifPipeline) => void;
  // More numbers for the program that follow from the lattice, by their names.
  more?: (lattice: Lattice) => Record<string, number[]>;
  // Gives the program, once for each frame, what it would else work out for every point alike.
  each?: (at: MotifPipeline) => void;
}

const motifs = new Map<string, Motif>();
export const registerMotif = (name: string, motif: Motif) => motifs.set(name, motif);

// Whether it is one that comes as a still picture where little motion is asked for.
export const staysCalm = (name: string) => !!motifs.get(name)?.waits;
// The name of the motif of a fight. Null under the Canvas renderer, which has no such program.
export interface MotifKind {
  quantum: boolean;
  golem: boolean;
  // The last fight of its road.
  last: boolean;
}
export function motifOf({ game }: Phaser.Scene, { quantum, golem, last }: MotifKind): string | null {
  const name = `${quantum ? 'ultra-' : ''}${last ? 'last' : golem ? 'golem' : 'usual'}`;
  return game.renderer.type === Phaser.WEBGL && motifs.has(name) ? name : null;
}
const keyOf = (name: string) => `motif-${name}`;
const pictureOf = (name: string, lattice: Lattice) => `${keyOf(name)}-${lattice}`;
// The pictures for the next fight that are there, and the one of each motif that is being painted. The panel paints it a little
// in every frame, and a press before it is ready goes on with the same work, so that none is painted twice.
const painted = new Set<string>();
const painting = new Map<string, { lattice: Lattice; work: Steps<HTMLCanvasElement> }>();

// The lattice of the next motif is drawn when one opens, so that its picture can be painted before the fight.
// None comes twice in a row. The draw has a source of its own, since each number taken from Math.random shifts
// every later map and fight of a fixed seed.
let coming = drawnAfter(null);
export function drawnAfter(last: Lattice | null): Lattice {
  const others = LATTICES.filter((lattice) => lattice !== last);
  return others[crypto.getRandomValues(new Uint32Array(1))[0] % others.length];
}

const SHADER = 'QM_MOTIF';
const VERTEX = `
#define SHADER_NAME ${SHADER}_VS
precision mediump float;
attribute vec2 inPosition;
attribute vec2 inTexCoord;
attribute float inTexId;
attribute float inTintEffect;
attribute vec4 inTint;
varying vec2 outAt;
varying vec2 outTexCoord;
varying float outKind;
varying vec4 outLight;
void main () {
  // In the pixels of the canvas, wherever the camera of the scene is.
  outAt = inPosition;
  outTexCoord = inTexCoord;
  outKind = inTintEffect;
  outLight = inTint;
  gl_Position = vec4(inPosition.x * ${(2 / CANVAS_W).toFixed(8)} - 1.0, 1.0 - inPosition.y * ${(2 / CANVAS_H).toFixed(8)}, 0.0, 1.0);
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
uniform float uHold;
uniform float uSeen;
uniform float uCalm;
uniform vec3 uA;
uniform vec3 uB;
uniform vec3 uLight;
uniform vec3 uOwn;
uniform vec3 uFoe;
uniform vec4 uNet;
uniform vec2 uFoeAt;
uniform vec2 uOwnAt;
varying vec2 outAt;
varying vec2 outTexCoord;
varying float outKind;
varying vec4 outLight;
vec3 picture(float x, float y) { return texture2D(uMainSampler, vec2(x, y)).rgb; }
${look}
void main () { gl_FragColor = uSeen * look(outAt); }`;

export class MotifPipeline extends Phaser.Renderer.WebGL.Pipelines.SinglePipeline {
  run = 0;
  opens = 0;
  hold = 0;
  calm = false;
  colors: Record<string, number[]> = {};
  net = [0, 0, 0, 0];
  foe: [Point, Point] = [PLAYER_POS, PLAYER_POS];
  own: Point = PLAYER_POS;
  plates?: () => void;
  each?: (at: MotifPipeline) => void;
  private texture!: Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper;
  onBind() {
    this.set1f('uRun', this.calm ? 1 - this.opens : this.run);
    this.set1f('uCalm', this.calm ? 1 : 0);
    this.set1f('uSeen', !this.calm ? 1 : this.opens ? 1 - this.run : this.run);
    this.set1f('uOpen', this.opens);
    this.set1f('uHold', this.hold);
    for (const name in this.colors) this.set3f(name, this.colors[name][0], this.colors[name][1], this.colors[name][2]);
    const go = this.opens ? this.hold * this.hold * (3 - 2 * this.hold) : 0;
    const [from, to] = this.foe;
    this.set2f('uFoeAt', from.x + (to.x - from.x) * go, from.y + (to.y - from.y) * go);
    this.set2f('uOwnAt', this.own.x + (PLAYER_POS.x - this.own.x) * go, this.own.y + (PLAYER_POS.y - this.own.y) * go);
    this.set4f('uNet', this.net[0], this.net[1], this.net[2], this.net[3]);
    this.each?.(this);
  }
  batchSprite(quad: Phaser.GameObjects.Image) {
    this.manager!.set(this, quad);
    this.texture = quad.frame.glTexture!;
    if (this.plates) this.plates();
    else this.whole();
  }
  private whole() {
    this.stripe(-1, 1);
  }
  // The part of the frame between two lines that run parallel to its diagonal from the upper left, each
  // given by x / width - y / height, which is -1 at the lower left corner and 1 at the upper right one.
  stripe(from: number, to: number) {
    const [W, H] = [CANVAS_W, CANVAS_H];
    this.batchQuad(null as unknown as Phaser.GameObjects.GameObject, from * W, 0, (1 + from) * W, H, (1 + to) * W, H, to * W, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, this.texture);
  }
  // The dark or the light behind the pieces: the whole frame, with an `outKind` below 0.
  ground() {
    this.corners(WHOLE, WHOLE, WHOLE, -1, 1, 1);
    this.corners(WHOLE_TOO, WHOLE_TOO, WHOLE_TOO, -1, 1, 1);
  }
  // A triangle that carries its own part of the picture: `at` has its three corners on the canvas
  // and `from` where each is in the picture. `share` has two numbers of each corner that go
  // linearly over it (`outLight.rg`), `light` and `seen`, from 0 to 1, are its blue and its alpha there, and `kind` is
  // for the program to read.
  piece(at: Float32Array, from: Float32Array, share: Float32Array, kind: number, light: number, seen: number) {
    this.corners(at, from, share, kind, light, seen);
  }
  private corners(at: Float32Array, from: Float32Array, share: Float32Array, kind: number, light: number, seen: number) {
    if (this.shouldFlush(3)) this.flush();
    if (!this.currentBatch) this.setTexture2D(this.texture);
    for (let k = 0; k < 6; k += 2) {
      const tint = (byte(share[k]) | (byte(share[k + 1]) << 8) | (byte(light) << 16) | (byte(seen) << 24)) >>> 0;
      this.batchVert(at[k], at[k + 1], from[k], from[k + 1], this.currentUnit, kind, tint);
    }
    this.currentBatch!.count = this.vertexCount - this.currentBatch!.start;
  }
}
const WHOLE = new Float32Array([0, 0, 0, CANVAS_H, CANVAS_W, CANVAS_H]);
const WHOLE_TOO = new Float32Array([0, 0, CANVAS_W, CANVAS_H, CANVAS_W, 0]);
const byte = (v: number) => Math.max(0, Math.min(255, (255 * v) | 0));
const partsOf = (color: number) => [((color >> 16) & 255) / 255, ((color >> 8) & 255) / 255, (color & 255) / 255];
// The program of a motif. Null while the card has lost what the game gave it, since none can be made then.
function pipelineOf({ game }: Phaser.Scene, name: string): MotifPipeline | null {
  const { pipelines } = game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
  const key = keyOf(name);
  if (!pipelines.has(key)) {
    try {
      pipelines.add(key, new MotifPipeline({ game, vertShader: VERTEX, fragShader: fragmentOf(motifs.get(name)!.look) } as Phaser.Types.Renderer.WebGL.WebGLPipelineConfig));
    } catch {
      // Phaser keeps one that failed.
      pipelines.remove(key);
      return null;
    }
  }
  return pipelines.get(key) as MotifPipeline;
}
export const canShow = (scene: Phaser.Scene, name: string) => !!pipelineOf(scene, name);

// Paints the picture for the next lattice and makes the program, a little in each step.
export function* motifSteps(scene: Phaser.Scene, name: string | null): Steps<void> {
  if (!name) return;
  pipelineOf(scene, name);
  yield;
  while (!scene.textures.exists(pictureOf(name, coming))) {
    const lattice = coming;
    let picture = painting.get(name);
    if (picture?.lattice !== lattice) painting.set(name, (picture = { lattice, work: motifs.get(name)!.paint(lattice) }));
    const step = picture.work.next();
    if (step.done) {
      painting.delete(name);
      const key = pictureOf(name, lattice);
      addCanvasTexture(scene.textures, key, step.value);
      painted.add(key);
    }
    yield;
  }
}

// How long a long motif stays where little motion is asked for.
const CALM_MS = 900;
const WARM_FRAMES = 4;
// No single frame takes more of its way than this, so a long one does not swallow it.
const LONGEST_MS = 50;

function lay(scene: Phaser.Scene, name: string, opens: boolean, depth: number, fight: Fight) {
  allOf(motifSteps(scene, name));
  const pipeline = pipelineOf(scene, name)!;
  const { plates, net, more, each, tones, light = (color: number) => color } = motifs.get(name)!;
  const [a, b, lit] = tones(fight.world).map(partsOf);
  pipeline.colors = { uA: a, uB: b, uLight: lit, uOwn: partsOf(light(fight.own)), uFoe: partsOf(light(fight.color)), ...more?.(coming) };
  pipeline.foe = [fight.foeFrom, fight.foeTo];
  pipeline.own = fight.ownFrom;
  pipeline.each = each;
  pipeline.opens = opens ? 1 : 0;
  pipeline.run = pipeline.hold = 0;
  pipeline.calm = stillness();
  const layPieces = plates?.(coming, opens ? fight.foeTo : fight.foeFrom);
  pipeline.plates = layPieces && (() => layPieces(pipeline));
  if (net) pipeline.net = net(coming);
  const quad = scene.add.image(0, 0, pictureOf(name, coming)).setOrigin(0).setScrollFactor(0).setDepth(depth).setPipeline(pipeline);
  return { pipeline, quad };
}

// Closes it, and calls `then` once it covers the frame. The screen that is left is at rest from here on, so it is drawn
// one last time and shown as one picture, and a frame of a motif costs less than one of the road.
export function closeMotif(scene: Phaser.Scene, name: string, depth: number, fight: Fight, then: () => void) {
  const { pipeline, quad } = lay(scene, name, false, depth, fight);
  const { closeMs, waits } = motifs.get(name)!;
  const at = { run: 0 };
  if (waits) listenForPress();
  quad.setVisible(false);
  takeFrame(scene, quad, (picture) => {
    quad.setVisible(true);
    resting.add(scene);
    quad.once(Phaser.GameObjects.Events.DESTROY, () => resting.delete(scene));
    showOnly(scene, [picture.setDepth(depth - 1), quad], () => true);
    scene.tweens.add({ targets: at, run: 1, duration: closeMs, onUpdate: () => (pipeline.run = at.run), onComplete: () => ((pipeline.run = 1), then()) });
  });
}
// Whether a scene is shown as that picture, so that it has nothing to work out for its next frame.
const resting = new WeakSet<Phaser.Scene>();
export const isResting = (scene: Phaser.Scene) => resting.has(scene);

// Draws nothing else of a scene while `when` says so, until the last of them is gone.
function showOnly({ cameras }: Phaser.Scene, only: Phaser.GameObjects.GameObject[], when: () => boolean) {
  const seenBy = cameras.getVisibleChildren.bind(cameras);
  cameras.getVisibleChildren = (children, camera) => seenBy(when() ? only : children, camera);
  only[only.length - 1].once(Phaser.GameObjects.Events.DESTROY, () => Reflect.deleteProperty(cameras, 'getVisibleChildren'));
}

// A press while a long motif runs, heard from the page itself, since neither scene takes one in that time. The rest of it then goes
// by this many times as fast, so that it still opens and does not break off.
const HURRY = 9;
let pressed = false;
let deafen = () => {};
function listenForPress() {
  deafen();
  pressed = false;
  const press = (e: Event) => void (pressed ||= !(e as KeyboardEvent).repeat);
  const kinds = ['keydown', 'pointerdown', 'touchstart'];
  kinds.forEach((kind) => window.addEventListener(kind, press, true));
  deafen = () => kinds.forEach((kind) => window.removeEventListener(kind, press, true));
}

export function openMotif(scene: Phaser.Scene, name: string, depth: number, fight: Fight) {
  const { pipeline, quad } = lay(scene, name, true, depth, fight);
  // The next one has another lattice, so the pictures of this one go, and the one that is shown goes with its quad.
  const { textures } = scene;
  const shown = pictureOf(name, coming);
  painted.forEach((key) => key !== shown && textures.remove(key));
  painted.clear();
  painting.clear();
  coming = drawnAfter(coming);
  const { openMs, waits = false, holdMs: whole = 0 } = motifs.get(name)!;
  const holdMs = pipeline.calm ? Math.min(CALM_MS, whole) : whole;
  // Nobody picks an attack that is not seen yet.
  const listen = (on: boolean) => {
    scene.input.enabled = on;
    if (scene.input.keyboard) scene.input.keyboard.enabled = on;
  };
  if (holdMs) listen(false);
  // What it covers is not drawn. The first frames draw it all the same, so that the card has
  // every picture of the fight before it opens.
  let frames = 0;
  showOnly(scene, [quad], () => pipeline.run === 0 && frames > WARM_FRAMES);
  const stand = (still: boolean) => {
    scene.time.paused = still;
    if (still) scene.tweens.pauseAll();
    else scene.tweens.resumeAll();
  };
  let waiting = waits;
  if (waiting) stand(true);
  let ms = 0;
  const step = (_: number, delta: number) => {
    // The first frame of the fight is the one that was long in the making.
    if (frames++) ms += Math.min(LONGEST_MS, delta) * (waiting && pressed ? HURRY : 1);
    pipeline.hold = holdMs ? Math.min(1, ms / holdMs) : 1;
    pipeline.run = Math.max(0, Math.min(1, (ms - holdMs) / openMs));
    if (waiting && ms >= holdMs) stand((waiting = false));
    if (ms >= holdMs + openMs) quad.destroy();
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, step);
  quad.once(Phaser.GameObjects.Events.DESTROY, () => {
    scene.events.off(Phaser.Scenes.Events.UPDATE, step);
    if (waits) deafen();
    if (waiting) stand(false);
    if (holdMs) listen(true);
    textures.remove(shown);
  });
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

// The program of such a motif. `colored` is the function of the program that gives the colour of a point of
// the picture, `wide` how far the light of the front reaches behind it, and `edge` how soft
// the front is, both as shares of the whole way.
export const paintedLook = (colored: string, wide: number, edge: number) => `
vec4 look(vec2 at) {
  float y = at.y / ${2 * CANVAS_H}.0;
  float x = at.x / ${CANVAS_W}.0;
  vec3 order = picture(x, 0.5 + clamp(y, 0.0008, 0.4992));
  float past = uRun * ${(1 + 2 * wide + edge).toFixed(3)} - mix(order.r, order.g, uOpen) - ${(0.5 * wide).toFixed(3)};
  float reached = smoothstep(0.0, ${edge.toFixed(4)}, past);
  float cover = mix(reached, 1.0 - reached, uOpen);
  float near = max(0.0, 1.0 - abs(past - ${(0.5 * edge).toFixed(4)}) / ${wide.toFixed(3)});
  float glow = near * near * smoothstep(0.0, 0.06, uRun) * smoothstep(1.0, 0.94, uRun * uOpen);
  vec3 color = ${colored}(picture(x, clamp(y, 0.0008, 0.4992))) * cover + uLight * glow * mix(0.5, 0.75, cover);
  return vec4(color, max(cover, 0.5 * glow));
}`;
