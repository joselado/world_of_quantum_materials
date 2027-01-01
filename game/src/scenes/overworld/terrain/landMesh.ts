import Phaser from 'phaser';
import { farAirPipeline } from '../../../art/airPipeline';
import { blend } from '../../../art/colors';
import { FastGraphics, vectorsByPhaser } from '../../../art/fastGraphics';
import { CANVAS_H, CANVAS_W, FOCAL, HORIZON_Y, LANE_PX } from '../../../art/perspective';
import { CAMERA_BACK_TILES, DRAW_DISTANCE_TILES, FAR_PART, NEAR_PART, SKYLINE_Y, TILE_SCALE, farthestOrder } from '../projection';
import { hazeTarget, skylineAir } from '../sky';
import { BANKS, EYE_BACK } from './bank';
import { BORDER_ROWS, nextOf } from './border';
import { GROUND_FOG_GLSL, tileLengthInView } from './color';
import { eyeInView } from './relief';
import { offPathColor } from './rowColor';
import { strataMean } from './materials/canyon';
import { COMES_OVER, WIND_MS } from './standing';
import type { TerrainPlan, TerrainView } from './types';

// The land as the graphics card keeps it. Nearly all of what a frame of the
// overworld shows is the same from one frame to the next, only seen from another
// place: the ground, the banks of the road, the shores, the rocks and the far
// woods. So each row of tiles is turned into triangles once (landRows.ts), in
// tiles and not in pixels, and goes into the card's own memory. On every frame
// the card projects them, lifts them by the height of the land, and puts the air
// of their distance over them. The processor says only which rows are in view.
//
// What moves, or is near enough to be drawn with all its detail, is drawn on
// the CPU as in any other layer (art/fastGraphics.ts).
//
// What lies over what is not a matter of who is drawn last. Every vertex has a
// place in the order from the skyline to the player (`orderAt`), which goes into
// the depth buffer: first all that is solid is drawn, the nearest first, so that
// land behind a hill or a wood is never painted at all, and then what one can see
// through, the farthest first. On a phone and on a small graphics chip the
// pixels painted twice were most of the cost of a frame.

const TILE_PX = TILE_SCALE * LANE_PX;

// How a vertex takes the air.
export const enum Look {
  // Ground: all of the air there is over it.
  Ground = 0,
  // Something that stands on it, with its own share of the air (0 to 1). It comes
  // out of the air over the last rows (SEEN_TILES).
  Object = 1,
  // A shadow, which goes as the air comes over it.
  Shadow = 2,
  // A line on the ground, gone at half of the draw distance.
  Line = 3,
  // The side of the road's bank: its offset is the way it faces, and its sway how
  // far under the lip the vertex lies, in tiles. It is nothing while it is
  // turned away.
  Bank = 4,
  // The canyon's rock. Its offset is the way it faces, if it is gone while it is
  // turned away. It comes out of the air like what stands on the land. Its strata are solid
  // at every distance and come out of their mean (`comes`), and their sway is the light on
  // them. As a layer over the rock they would also lie over a nearer pillar of the same
  // place in the order, and leave it on one frame.
  Rock = 5,
  // A mark that belongs to the ground, with its own share of the air. It goes into the
  // air with what stands there, since the country past the rows has none.
  Mark = 6,
}

// Up to how far ahead what stands on the land is all there, and where it has gone
// into the air, in tiles. In between one sees through it.
export const SEEN_TILES = [21, 23.4] as const;

// The road that runs on past the pass is all there up to so many tiles from it, and
// farther than the second number it has gone into the land on its two sides: down the
// height of its bank and into the colour there, so that it is one ground with it. Seen from
// the middle of a world, a strip between the wide ground that ends there and the
// skyline reads as a sheet that stands on the horizon, pale or dark.
const ROAD_FROM = [10, 22] as const;

// What a row of the land is made of, from the bottom up. The things that stand on
// a row lie behind the bank and the road of the row in front of it, and over its
// land.
export const enum Layer {
  Land = 0,
  // Of the row beyond: what lies flat on it, and what stands on it.
  Flat = 1,
  Standing = 2,
  Road = 3,
  OnRoad = 4,
}
const LAYERS = 8;
// How far up in the order the road is where all that is beside it lies under all
// of the road: the network of the Devouring Mirror, which is one drawing over all
// of the land, and the rock of the canyon. All rows in view (DRAW_DISTANCE_TILES and
// the few behind the player) have their places under it, and it and they together
// stay under the 512 that the shader has room for.
export const OVER_ALL = 250;
export const orderAt = (row: number, layer: Layer) => (layer === Layer.Flat || layer === Layer.Standing ? row + 1 : row) * LAYERS + layer;

// Words per vertex: the point of the ground, its height, the offset on screen
// in pixels at full scale, the colour, how it takes the air and the wind, and
// its place in the order with the distance at which it is first seen (`comes`).
const WORDS = 7;
const STRIDE = WORDS * 4;
// Offsets are kept in sixty-fourths of a pixel, and `comes` in as many of a tile.
const FINE = 64;

class Vertices {
  private f32 = new Float32Array(WORDS * 4096);
  private u32 = new Uint32Array(this.f32.buffer);
  private i16 = new Int16Array(this.f32.buffer);
  count = 0;

  add(v: Vertex) {
    let at = this.count * WORDS;
    if (at + WORDS > this.f32.length) this.grow();
    this.f32[at++] = v.x;
    this.f32[at++] = v.y;
    this.f32[at++] = v.height;
    this.i16[2 * at] = Math.max(-32767, Math.min(32767, Math.round(v.dx * FINE)));
    this.i16[2 * at++ + 1] = Math.max(-32767, Math.min(32767, Math.round(v.dy * FINE)));
    this.u32[at++] = v.tint;
    this.u32[at++] = v.look;
    this.i16[2 * at] = v.order;
    this.i16[2 * at + 1] = Math.round(v.comes * FINE);
    this.count++;
  }

  words = () => this.u32.subarray(0, this.count * WORDS);

  // Vertices `from` to `to` of another set, on another point of the ground.
  copy(of: Uint32Array, from: number, to: number, x: number, y: number, height: number, order: number) {
    while ((this.count + to - from) * WORDS > this.f32.length) this.grow();
    let at = this.count * WORDS;
    this.u32.set(of.subarray(from * WORDS, to * WORDS), at);
    const { f32, i16 } = this;
    for (let n = to - from; n > 0; n--, at += WORDS) {
      f32[at] += x;
      f32[at + 1] += y;
      f32[at + 2] += height;
      i16[2 * at + 12] = order;
    }
    this.count += to - from;
  }

  private grow() {
    const next = new Float32Array(this.f32.length * 2);
    next.set(this.f32);
    this.f32 = next;
    this.u32 = new Uint32Array(next.buffer);
    this.i16 = new Int16Array(next.buffer);
  }
}

interface Vertex {
  x: number;
  y: number;
  height: number;
  dx: number;
  dy: number;
  tint: number;
  look: number;
  order: number;
  comes: number;
}

// Collects the triangles of a row, three vertices at a time, the solid ones apart
// from those one can see through.
export class LandWriter {
  private readonly solid = new Vertices();
  private readonly glass = new Vertices();
  private readonly three: Vertex[] = [0, 1, 2].map(() => ({ x: 0, y: 0, height: 0, dx: 0, dy: 0, tint: 0, look: 0, order: 0, comes: 0 }));
  private n = 0;
  order = 0;
  // From how far ahead what is written now is seen, in tiles, and 0 for what is there at
  // every distance. Over it the thing gets solid, and rock its strata. With a minus it is solid all the time and
  // grows out of the point of the ground it stands on.
  comes = 0;
  // Set while the road and its side are written, for another look of the land
  // (LandPaint), which gives the road colours of its own.
  road = false;

  vertex(x: number, y: number, height: number, tint: number, look: Look, share = 1, dx = 0, dy = 0, sway = 0) {
    const v = this.three[this.n];
    v.x = x;
    v.y = y;
    v.height = height;
    v.dx = dx;
    v.dy = dy;
    v.tint = tint;
    v.look = look | (Math.round(share * 255) << 8) | (Math.round(sway * 255) << 16) | (this.road ? 1 << 24 : 0);
    v.order = this.order;
    v.comes = this.comes;
    if (++this.n < 3) return;
    this.n = 0;
    const [a, b, c] = this.three;
    const all = look === Look.Ground || look === Look.Object || look === Look.Bank || look === Look.Rock || look === Look.Mark ? (a.tint & b.tint & c.tint) >>> 24 : 0;
    const to = all === 255 && (this.comes <= 0 || look === Look.Rock) ? this.solid : this.glass;
    for (const w of this.three) to.add(w);
  }

  get solids(): number {
    return this.solid.count;
  }
  get glasses(): number {
    return this.glass.count;
  }

  // Puts a part of a piece down on another point of the ground: solid vertices
  // `from` to `to`, and of the others those from `fromGlass` to `toGlass`.
  copy(of: Piece, from: number, to: number, fromGlass: number, toGlass: number, x: number, y: number, height: number) {
    this.solid.copy(of.data, from, to, x, y, height, this.order);
    this.glass.copy(of.data, of.solid + fromGlass, of.solid + toGlass, x, y, height, this.order);
  }

  // The solid part and then the other, in one piece.
  take(row: number, near = -8, far = DRAW_DISTANCE_TILES + 4): Piece {
    const solid = this.solid.count;
    const data = new Uint32Array((solid + this.glass.count) * WORDS);
    data.set(this.solid.words());
    data.set(this.glass.words(), solid * WORDS);
    this.solid.count = this.glass.count = 0;
    return { data, at: -1, row, near, far, solid, end: data.length / WORDS };
  }
}

// A row's triangles in the card's memory.
export interface Piece {
  data: Uint32Array;
  // The first vertex, or -1 while it is not there.
  at: number;
  // The row it belongs to, and between which distances ahead of the camera it is
  // wanted, in tiles. Outside of them its place can go to another.
  row: number;
  near: number;
  far: number;
  // Where the solid part ends, and the whole.
  solid: number;
  end: number;
}

// Where the colour of a vertex comes in, for a program that paints the same land in
// other colours: what it declares, a colour of the land with its share of the air, and
// one that the CPU has drawn with the air in it already.
interface Dress {
  declare: string;
  land: string;
  drawn: string;
}
// The land's own colour of a vertex is `hue`, and `own` is the same on the road past the pass.
const mean = (i: 0 | 1) => `vec3(${strataMean()[i].map((v) => v.toFixed(4)).join(', ')})`;
export const landVertex = ({ declare, land, drawn }: Dress = { declare: '', land: 'mix(own, air, share)', drawn: 'color.bgr' }) => `
precision highp float;
attribute vec3 place;
attribute vec2 offset;
attribute vec4 color;
attribute vec4 look;
attribute vec2 order;
uniform mat4 projection;
uniform mat3 camera;
uniform vec4 eye;
uniform vec3 foot;
uniform vec3 haze;
uniform float top;
uniform float first;
uniform float wind;
uniform vec4 past;
uniform vec2 pass;
varying vec4 tint;
${declare}${GROUND_FOG_GLSL}
float ease(float t) { t = clamp(t, 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
void main() {
  float near = 1.0 - 2.0 * (order.x - first + 1.0) / 512.0;
  if (look.x > 7.5) {
    gl_Position = projection * vec4((camera * vec3(place.xy, 1.0)).xy, 0.0, 1.0);
    gl_Position.z = near;
    tint = vec4(${drawn} * color.a, color.a);
    return;
  }
  float ahead = eye.y - place.y;
  float w = max(0.05, ${FOCAL.toFixed(4)} + (ahead + ${CAMERA_BACK_TILES.toFixed(4)}) * ${TILE_SCALE.toFixed(4)});
  bool mark = look.x > 5.5;
  bool rock = look.x > 4.5 && !mark;
  bool bank = look.x > 3.5 && !mark;
  bool turned = dot(offset, eye.xy + vec2(0.0, ${EYE_BACK.toFixed(4)}) - place.xy) < 0.0;
  vec2 shift = offset;
  float from = abs(order.y) / ${FINE.toFixed(1)};
  float here = from > 0.0 ? clamp((from - ahead) / (${COMES_OVER.toFixed(4)} * from), 0.0, 1.0) : 1.0;
  if (order.y < 0.0) { shift *= here; here = 1.0; }
  vec3 hue = color.bgr;
  if (rock) { hue = mix(mix(${mean(0)}, ${mean(1)}, look.z / 255.0), hue, here); here = 1.0; }
  float gone = past.a * look.w * clamp((pass.x - place.y) * 0.5, 0.0, 1.0);
  float height = place.z - pass.y * gone;
  if (bank) {
    if (!turned && !rock) height -= look.z / 255.0 * (1.0 - gone);
    shift = vec2(0.0);
  }
  float rise = height - eye.z;
  float bent = bank ? 0.0 : -shift.y * look.z / 255.0 * sin(wind + mod(place.x * 0.7 + place.y * 0.4, 6.2831853));
  vec2 at = vec2((place.x - eye.x) * ${TILE_PX.toFixed(4)}, ${(CANVAS_H - HORIZON_Y).toFixed(1)} - rise * ${TILE_PX.toFixed(4)}) + (shift + vec2(bent, 0.0)) / ${FINE.toFixed(1)};
  vec2 px = vec2(${(CANVAS_W / 2).toFixed(1)}, ${HORIZON_Y.toFixed(1)}) * w + at * ${FOCAL.toFixed(4)};
  vec3 to = camera * vec3(px, w);
  // Divided here and not by the card: two shapes of one place in the order must
  // have the same depth to the last bit, or bits of the one show through the other.
  gl_Position = vec4((projection * vec4(to.xy, 0.0, w)).xy / w, near, 1.0);
  float depth = max(ahead / ${DRAW_DISTANCE_TILES.toFixed(1)}, 0.0001);
  float fog = groundFog(ahead / ${DRAW_DISTANCE_TILES.toFixed(1)}, eye.w);
  float scale = ${FOCAL.toFixed(4)} / w;
  vec3 air = mix(foot, haze, ease((${HORIZON_Y.toFixed(1)} + ${(CANVAS_H - HORIZON_Y).toFixed(1)} * scale - top) / 130.0));
  float share = fog;
  float alpha = color.a * here;
  if (look.x > 2.5 && look.x < 3.5) alpha *= max(0.0, 1.0 - depth * 2.0);
  else if (look.x > 0.5) {
    air = mix(haze, foot, min(1.0, fog * 1.1));
    share = min(1.0, fog * 1.2) * look.y / 255.0;
    float seen = clamp((${SEEN_TILES[1].toFixed(1)} - ahead) / ${(SEEN_TILES[1] - SEEN_TILES[0]).toFixed(1)}, 0.0, 1.0);
    if (!bank || rock) alpha *= seen;
    if (look.x > 1.5 && !bank && !mark) { alpha *= 1.0 - share; share = 0.0; }
  }
  vec3 own = mix(hue, past.rgb, gone);
  tint = vec4(${land} * alpha, alpha);
  if (rock && turned) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
const FRAGMENT = `
precision mediump float;
varying vec4 tint;
void main() { gl_FragColor = tint; }`;

const ATTRIBUTES = ['place', 'offset', 'color', 'look', 'order'];
const UNIFORMS = ['projection', 'camera', 'eye', 'foot', 'haze', 'top', 'first', 'wind', 'past', 'pass'] as const;

export interface LandProgram {
  program: WebGLProgram;
  at: Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>;
}
// Another look of the land: a program of its own, built of `landVertex`, and what it
// has to be told before each drawing.
export interface LandPaint {
  program(gl: WebGLRenderingContext): LandProgram;
  set(gl: WebGLRenderingContext): void;
}

interface Card extends LandProgram {
  gl: WebGLRenderingContext;
  land: WebGLBuffer;
  moving: WebGLBuffer;
  // The two layouts, and many ranges drawn with one order, where the browser has
  // them (nearly all do).
  arrays: OES_vertex_array_object | null;
  landArray: WebGLVertexArrayObjectOES | null;
  movingArray: WebGLVertexArrayObjectOES | null;
  many: { multiDrawArraysWEBGL(mode: number, first: Int32Array, firstAt: number, count: Int32Array, countAt: number, n: number): void } | null;
}

// The program that draws the land, built once and used by every scene after: a
// phone takes long enough over it to be felt at the start of a fight. A context
// that was lost takes its program with it.
let built: (LandProgram & { gl: WebGLRenderingContext }) | null = null;
function programOn(gl: WebGLRenderingContext): LandProgram {
  if (built?.gl !== gl || !gl.isProgram(built.program)) built = { gl, ...buildLandProgram(gl, landVertex()) };
  return { program: built.program, at: built.at };
}

export function buildLandProgram(gl: WebGLRenderingContext, vertex: string): LandProgram {
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    // Goes with the program.
    gl.deleteShader(shader);
  }
  ATTRIBUTES.forEach((name, i) => gl.bindAttribLocation(program, i, name));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(`LandLayer: ${gl.getProgramInfoLog(program)}`);
  return { program, at: Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)])) as LandProgram['at'] };
}

// Something the frame draws: vertices of a piece of the land, or where there is
// none of this object's own.
interface Part {
  piece: Piece | null;
  from: number;
  to: number;
  order: number;
  // Whether it goes into the depth buffer although one sees through it (`addLand`).
  deep: boolean;
}
// Over everything, whatever its place.
const ON_TOP = 32000;

// Phaser clears the depth buffer of the screen at the start of a frame and on every
// `rebind`, so a layer finds it clean. Only the far country keeps what it wrote: what
// stands there is still to be held against it, and the rows have their own part of the
// buffer (NEAR_PART). After the rows Phaser's clearing has to stay. With it the graphics
// card has no depth to save at the end of the frame, which on a small one is 7 % of all
// its work.
let farDrawnOn = -1;
// To set up a pipeline again is most of the cost of a `rebind`, and Phaser would take the
// one of before. So it is told which one comes next: that of the pictures in the far
// country, or after the rows its common one.
const clearNothing = () => {};
function rebind(scene: Phaser.Scene, { gl, pipelines }: Phaser.Renderer.WebGL.WebGLRenderer, far: boolean) {
  if (!far) {
    pipelines.rebind(pipelines.MULTI_PIPELINE);
    return;
  }
  const { clear } = gl;
  gl.clear = clearNothing;
  pipelines.rebind(farAirPipeline(scene) ?? undefined);
  gl.clear = clear;
}

// The land's memory is made for the first frame's rows with this much room to
// spare, and at least for so many vertices. A walk goes on in it: writing all of it
// again is a step the player feels.
const SPARE = 1.8;
export const ROOM = 1 << 17;

export class LandLayer extends FastGraphics {
  private card: Card | null = null;
  // How many vertices the card's memory for the land holds, 0 while there is none,
  // and the parts of it that are free, in their order.
  private space = 0;
  private free: { at: number; n: number }[] = [];
  // What has still to be written there. That waits for the frame to be drawn:
  // between frames the buffer that is bound is Phaser's own, and it counts on it.
  private waiting: Piece[] = [];
  private pieces = new Set<Piece>();
  private solids: Part[] = [];
  private solidCount = 0;
  private glasses: Part[] = [];
  private glassCount = 0;
  private drawnTo = 0;
  private order = 0;
  private first = 0;
  private readonly firsts = new Int32Array(512);
  private readonly counts = new Int32Array(512);
  private batched = 0;
  private part = NEAR_PART;
  private camera = { x: 0, y: 0, height: 0, foot: 0, haze: 0, top: SKYLINE_Y, wind: 0, past: 0, away: 0, pass: 0, drop: 0, tile: 1 };
  // The plan whose land `past` is the colour of.
  private pastOf: TerrainPlan | null = null;
  // At the loss and not at the return: Phaser asks for what is drawn once to be
  // drawn again (art/bake.ts) before anybody else hears of the return.
  private onLost = () => this.forget();

  constructor(scene: Phaser.Scene, private readonly paint: LandPaint | null = null, private readonly least = ROOM) {
    super(scene);
    const { canvas } = scene.game;
    canvas.addEventListener('webglcontextlost', this.onLost);
    this.once(Phaser.GameObjects.Events.DESTROY, () => {
      canvas.removeEventListener('webglcontextlost', this.onLost);
      const card = this.card;
      this.forget();
      if (!card || card.gl.isContextLost()) return;
      card.gl.deleteBuffer(card.land);
      card.gl.deleteBuffer(card.moving);
      card.arrays?.deleteVertexArrayOES(card.landArray);
      card.arrays?.deleteVertexArrayOES(card.movingArray);
    });
  }

  private forget() {
    this.card = null;
    this.space = 0;
    this.dropLand();
  }

  clear(): this {
    super.clear();
    // The parent's constructor clears before the fields here exist.
    this.solidCount = this.glassCount = 0;
    this.drawnTo = 0;
    return this;
  }

  // Lets every piece go, for a plan that is gone.
  dropLand() {
    for (const piece of this.pieces) piece.at = -1;
    this.pieces.clear();
    this.waiting.length = 0;
    this.free = this.space ? [{ at: 0, n: this.space }] : [];
  }

  // `first` is the farthest row of the frame.
  begin(view: TerrainView, first: number) {
    this.part = NEAR_PART;
    this.look(view, orderAt(first, Layer.Land) - 1);
  }

  // The same for the country past the rows.
  beginFar(view: TerrainView) {
    this.part = FAR_PART;
    this.look(view, farthestOrder(view.camY));
  }

  private look(view: TerrainView, first: number) {
    const { camera } = this;
    this.first = first;
    this.order = first;
    camera.x = view.camX;
    camera.y = view.camY;
    camera.height = eyeInView();
    camera.tile = tileLengthInView();
    camera.wind = (view.now / WIND_MS) % (2 * Math.PI);
    camera.haze = view.look?.haze ?? hazeTarget(view, view.biome);
    camera.foot = view.look?.air ?? (view.overlook ? camera.haze : skylineAir(view));
    const { farEdgeRow, tiles } = view.plan;
    const next = nextOf(view);
    // Where a canyon comes, the road runs over the open depth and there is no such land.
    camera.away = !this.paint && next && next.wallTheme !== 'canyon' ? Math.min(1, Math.max(0, (view.camY - farEdgeRow - ROAD_FROM[0]) / (ROAD_FROM[1] - ROAD_FROM[0]))) : 0;
    if (camera.away && this.pastOf !== view.plan) {
      this.pastOf = view.plan;
      const [west, east] = [0, tiles[farEdgeRow].length - 1].map((x) => offPathColor(view, tiles[farEdgeRow][x].biome, tiles[farEdgeRow][x].marginTint, farEdgeRow - BORDER_ROWS));
      camera.past = blend(west, east, 0.5);
    }
    camera.pass = farEdgeRow - 0.5;
    camera.drop = BANKS[view.biome.wallTheme]?.height ?? 0;
    camera.top = view.overlook ? Math.max(HORIZON_Y, view.overlook.lipY) : SKYLINE_Y;
  }

  // The place in the order of what is drawn from here on: behind all of the land
  // (`begin`), on a row, or over everything.
  at(row: number, layer: Layer, over = 0) {
    this.setOrder(orderAt(row, layer) + over);
  }
  onTop() {
    this.setOrder(ON_TOP);
  }
  private setOrder(order: number) {
    this.closePart();
    this.order = order;
  }

  // Draws vertices `from` to `to` of a piece, all of them solid or none. One sees
  // through `thin` ones, solid or not. `deep` ones of them still hide what has an earlier
  // place in the order and is drawn after them, as solid ones do: where the vertices of a
  // row are not in their order, they would otherwise change places where the row gets solid.
  addLand(piece: Piece, from: number, to: number, thin = false, deep = false) {
    if (to <= from) return;
    this.keep(piece);
    if (to <= piece.solid && !thin) this.note(this.solids, this.solidCount++, piece, from, to);
    else {
      this.closePart();
      this.note(this.glasses, this.glassCount++, piece, from, to, thin && deep);
    }
  }

  private closePart() {
    if (this.vertices > this.drawnTo) this.note(this.glasses, this.glassCount++, null, this.drawnTo, this.vertices);
    this.drawnTo = this.vertices;
  }

  private note(list: Part[], i: number, piece: Piece | null, from: number, to: number, deep = false) {
    const part = (list[i] ??= { piece, from, to, order: 0, deep });
    part.piece = piece;
    part.from = from;
    part.to = to;
    part.order = this.order;
    part.deep = deep;
  }

  private open(): Card {
    if (this.card) return this.card;
    const { gl } = this.scene.game.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
    const arrays = gl.getExtension('OES_vertex_array_object');
    const card: Card = {
      gl,
      ...(this.paint?.program(gl) ?? programOn(gl)),
      land: gl.createBuffer()!,
      moving: gl.createBuffer()!,
      arrays,
      landArray: arrays?.createVertexArrayOES() ?? null,
      movingArray: arrays?.createVertexArrayOES() ?? null,
      many: gl.getExtension('WEBGL_multi_draw') as Card['many'],
    };
    if (arrays) {
      for (const land of [true, false]) {
        arrays.bindVertexArrayOES(land ? card.landArray : card.movingArray);
        this.point(card, land);
      }
      arrays.bindVertexArrayOES(null);
    }
    return (this.card = card);
  }

  // Says where in the bound buffers each attribute is.
  private point({ gl, land: kept, moving }: Card, land: boolean) {
    gl.bindBuffer(gl.ARRAY_BUFFER, land ? kept : moving);
    gl.enableVertexAttribArray(0);
    gl.enableVertexAttribArray(2);
    for (const k of [1, 3, 4]) {
      if (land) gl.enableVertexAttribArray(k);
      else gl.disableVertexAttribArray(k);
    }
    if (!land) {
      this.pointAtOwn(gl, 0, 2);
      return;
    }
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, STRIDE, 0);
    gl.vertexAttribPointer(1, 2, gl.SHORT, false, STRIDE, 12);
    gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, STRIDE, 16);
    gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, false, STRIDE, 20);
    gl.vertexAttribPointer(4, 2, gl.SHORT, false, STRIDE, 24);
  }

  // Gives a piece its place in the card's memory.
  keep(piece: Piece) {
    if (piece.at >= 0) return;
    this.pieces.add(piece);
    if (!this.space) return;
    const n = piece.data.length / WORDS;
    if (!this.place(piece, n)) {
      // A row built ahead lies past its reach and is let go with the others.
      this.letGo();
      this.pieces.add(piece);
      if (!this.place(piece, n)) {
        // Too small for what is in view: made anew when the frame is drawn.
        this.space = 0;
        for (const other of this.pieces) other.at = -1;
        return;
      }
    }
    this.waiting.push(piece);
  }

  private place(piece: Piece, n: number): boolean {
    if (!n) {
      piece.at = 0;
      return true;
    }
    const i = this.free.findIndex((gap) => gap.n >= n);
    if (i < 0) return false;
    const gap = this.free[i];
    piece.at = gap.at;
    gap.at += n;
    gap.n -= n;
    if (!gap.n) this.free.splice(i, 1);
    return true;
  }

  // Lets the pieces go that are not wanted where the camera is.
  private letGo() {
    for (const piece of this.pieces) {
      const ahead = this.camera.y - piece.row;
      if (ahead <= piece.far && ahead >= piece.near) continue;
      this.pieces.delete(piece);
      if (piece.at >= 0 && piece.data.length) this.free.push({ at: piece.at, n: piece.data.length / WORDS });
      piece.at = -1;
    }
    this.waiting = this.waiting.filter((piece) => piece.at >= 0);
    this.free.sort((a, b) => a.at - b.at);
    let last = 0;
    for (let i = 1; i < this.free.length; i++) {
      if (this.free[last].at + this.free[last].n === this.free[i].at) this.free[last].n += this.free[i].n;
      else this.free[++last] = this.free[i];
    }
    this.free.length = Math.min(this.free.length, last + 1);
  }

  private write({ gl, land }: Card) {
    if (this.space && !this.waiting.length) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, land);
    if (!this.space) {
      // What is drawn in this frame has to be there, wherever it has gone.
      for (let i = 0; i < this.solidCount; i++) this.pieces.add(this.solids[i].piece!);
      for (let i = 0; i < this.glassCount; i++) if (this.glasses[i].piece) this.pieces.add(this.glasses[i].piece!);
      let need = 0;
      for (const piece of this.pieces) need += piece.data.length / WORDS;
      this.space = Math.max(this.least, Math.ceil(need * SPARE));
      this.free = [{ at: 0, n: this.space }];
      this.waiting = [...this.pieces];
      for (const piece of this.waiting) this.place(piece, piece.data.length / WORDS);
      gl.bufferData(gl.ARRAY_BUFFER, this.space * STRIDE, gl.DYNAMIC_DRAW);
    }
    for (const piece of this.waiting) gl.bufferSubData(gl.ARRAY_BUFFER, piece.at * STRIDE, piece.data);
    this.waiting.length = 0;
  }

  // Holds a range of the land back, to be drawn together with the ones after it.
  private batch(card: Card, { piece, from, to }: Part) {
    const i = this.batched - 1;
    const first = piece!.at + from;
    if (i >= 0 && this.firsts[i] + this.counts[i] === first) {
      this.counts[i] += to - from;
      return;
    }
    if (this.batched === this.firsts.length) this.flush(card);
    this.firsts[this.batched] = first;
    this.counts[this.batched++] = to - from;
  }

  private flush({ gl, many }: Card) {
    const n = this.batched;
    this.batched = 0;
    if (many && n > 1) many.multiDrawArraysWEBGL(gl.TRIANGLES, this.firsts, 0, this.counts, 0, n);
    else for (let i = 0; i < n; i++) gl.drawArrays(gl.TRIANGLES, this.firsts[i], this.counts[i]);
  }

  renderWebGL(renderer: Phaser.Renderer.WebGL.WebGLRenderer, src: Phaser.GameObjects.Graphics, camera: Phaser.Cameras.Scene2D.Camera, parentMatrix: Phaser.GameObjects.Components.TransformMatrix) {
    if (import.meta.env.DEV && this.commandBuffer.length > 0) throw new Error('LandLayer: a drawing call it does not support was made on it (see art/fastGraphics.ts)');
    this.closePart();
    if (!this.solidCount && !this.glassCount) return;
    // What is made on a lost context stays dead when it comes back.
    if (!this.card && renderer.gl.isContextLost()) return;
    camera.addToRenderList(src);
    renderer.pipelines.clear();
    const card = this.open();
    const { gl, at } = card;
    const m = Phaser.GameObjects.GetCalcMatrix(src, camera, parentMatrix).calc;
    gl.useProgram(card.program);
    gl.uniformMatrix4fv(at.projection, false, renderer.projectionMatrix.val);
    gl.uniformMatrix3fv(at.camera, false, [m.a, m.b, 0, m.c, m.d, 0, m.e, m.f, 1]);
    const { x, y, height, foot, haze, top, wind, past, away, pass, drop, tile } = this.camera;
    gl.uniform4f(at.eye, x, y, height, tile);
    gl.uniform3f(at.foot, (foot >> 16) / 255, ((foot >> 8) & 255) / 255, (foot & 255) / 255);
    gl.uniform3f(at.haze, (haze >> 16) / 255, ((haze >> 8) & 255) / 255, (haze & 255) / 255);
    gl.uniform1f(at.top, top);
    gl.uniform1f(at.wind, wind);
    gl.uniform4f(at.past, (past >> 16) / 255, ((past >> 8) & 255) / 255, (past & 255) / 255, away);
    gl.uniform2f(at.pass, pass, drop);
    gl.uniform1f(at.first, this.first);
    this.paint?.set(gl);
    this.write(card);
    this.upload(gl, card.moving);
    gl.vertexAttrib4f(1, 0, 0, 0, 0);
    gl.vertexAttrib4f(3, 8, 0, 0, 0);
    const far = this.part === FAR_PART;
    const target = renderer.currentFramebuffer?.renderTexture;
    gl.depthRange(...this.part);
    // A layer that has nothing of the land in it is drawn in its own order.
    if (this.solidCount) {
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(true);
      // In a bake nobody has cleared it.
      const { frame } = renderer.game.loop;
      if (target || (far && farDrawnOn === frame)) gl.clear(gl.DEPTH_BUFFER_BIT);
      if (far) farDrawnOn = frame;
    }
    let bound: boolean | null = null;
    const use = (land: boolean) => {
      if (bound === land) return;
      bound = land;
      if (card.arrays) card.arrays.bindVertexArrayOES(land ? card.landArray : card.movingArray);
      else this.point(card, land);
    };
    gl.disable(gl.BLEND);
    use(true);
    // The nearest first.
    for (let i = this.solidCount - 1; i >= 0; i--) this.batch(card, this.solids[i]);
    this.flush(card);
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    let deep = false;
    for (let i = 0; i < this.glassCount; i++) {
      const part = this.glasses[i];
      if (part.deep !== deep) {
        this.flush(card);
        gl.depthMask((deep = part.deep));
      }
      if (part.piece) {
        use(true);
        this.batch(card, part);
        continue;
      }
      this.flush(card);
      use(false);
      gl.vertexAttrib1f(4, Math.min(part.order, this.first + 510));
      gl.drawArrays(gl.TRIANGLES, part.from, part.to - part.from);
    }
    this.flush(card);
    gl.depthMask(true);
    gl.depthRange(0, 1);
    if (card.arrays) card.arrays.bindVertexArrayOES(null);
    else for (let k = 0; k < ATTRIBUTES.length; k++) gl.disableVertexAttribArray(k);
    rebind(this.scene, renderer, far);
    // Phaser takes up its own work again on the whole screen, whatever is drawn to.
    // In a bake (art/bake.ts) that is a texture of another size.
    if (target) gl.viewport(0, 0, target.width, target.height);
  }
}

// The terrain's own layer: this one, or a plain Graphics where the land is drawn
// on the level (paint.ts's drawTerrain).
export function addLandLayer(scene: Phaser.Scene, paint: LandPaint | null = null, room = ROOM): Phaser.GameObjects.Graphics {
  if (vectorsByPhaser(scene)) return scene.add.graphics();
  const g = new LandLayer(scene, paint, room);
  scene.add.existing(g);
  return g;
}
