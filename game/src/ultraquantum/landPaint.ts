import { CANVAS_H, CANVAS_W, FOCAL, HORIZON_Y, LANE_PX } from '../art/perspective';
import { CAMERA_BACK_TILES, CAMERA_HEIGHT_TILES, TILE_SCALE } from '../scenes/overworld/projection';
import { buildLandProgram, landVertex, type LandPaint, type LandProgram } from '../scenes/overworld/terrain/landMesh';
import { eyeHeightInView } from '../scenes/overworld/terrain/relief';

// The colours of an ultraquantum world, given to the land as it is drawn. The land
// itself stays as every world has it, in its own colours: each of them is read as
// one number, how bright it is, and that number is looked up on a ramp of five
// colours. So what stands apart in the original world stands apart here too, and
// every leaf keeps its light and its shade.
//
// It is done for each corner of a triangle and not for each pixel, in a program of
// its own beside the ordinary one of the land (terrain/landMesh.ts), so a pixel
// costs what it costs in any other world.

export type Rgb = [number, number, number];
export const rgb = (c: number): Rgb => [(c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
const hex = (c: ArrayLike<number>) => [0, 1, 2].reduce((all, i) => (all << 8) | Math.round(255 * Math.min(1, Math.max(0, c[i]))), 0);

export const STOPS = 5;

// What a frame is painted with. The arrays go to the card as they are.
export interface Dye {
  // How much red, green and blue count in the brightness, and what is added to it. With
  // negative weights the ramp is read from the light end.
  key: number[];
  landAt: number[];
  landTo: Float32Array;
  roadAt: number[];
  roadTo: Float32Array;
  // What the ramp is multiplied with: for a colour that has more green than red, for
  // one that has as much of both, and for one that has more red. It keeps two
  // materials of one brightness apart.
  landTone: Float32Array;
  roadTone: Float32Array;
  // How much blue and violet move over the land.
  drift: number;
  // How much of the colour of the original world stays in the land and in the road, the
  // power that lifts it, and how much stronger the colour is made.
  keep: number;
  roadKeep: number;
  lift: number;
  vivid: number;
}

// How strongly red against green tells two materials apart.
const SIDE = 4;
// The two colours that move over the land.
const DRIFT_BLUE: Rgb = [0.78, 1, 1.06];
const DRIFT_VIOLET: Rgb = [1.14, 0.84, 1.04];
// Once around in about a minute.
const DRIFT_MS = 10000;
// A colour drawn on the CPU that has all of the air in it (WorldLook.held) is the
// air itself.
const HELD_FROM = 0.9;
// How far up the ramp the air takes the land.
const FAR_UP = '0.7';

const GREY: Rgb = [0.3, 0.55, 0.15];

const v3 = (c: ArrayLike<number>) => `vec3(${[c[0], c[1], c[2]].map((v) => v.toFixed(4)).join(', ')})`;
const TILE_PX = (TILE_SCALE * LANE_PX).toFixed(4);

const DECLARE = `
uniform vec4 uqKey;
uniform float uqLandAt[${STOPS}];
uniform vec3 uqLandTo[${STOPS}];
uniform float uqRoadAt[${STOPS}];
uniform vec3 uqRoadTo[${STOPS}];
uniform vec3 uqLandTone[3];
uniform vec3 uqRoadTone[3];
uniform vec2 uqDrift;
uniform vec4 uqOwn;
uniform vec3 uqAir;
uniform vec3 uqEye;
vec3 uqRamp(float k, float at[${STOPS}], vec3 to[${STOPS}]) {
  vec3 c = to[0];
${Array.from({ length: STOPS - 1 }, (_, i) => `  c = mix(c, to[${i + 1}], clamp((k - at[${i}]) / (at[${i + 1}] - at[${i}]), 0.0, 1.0));`).join('\n')}
  return c;
}
vec3 uqTone(vec3 c, vec3 tone[3]) {
  float side = clamp((c.r - c.g) * ${SIDE.toFixed(1)}, -1.0, 1.0);
  return side < 0.0 ? mix(tone[1], tone[0], -side) : mix(tone[1], tone[2], side);
}
float uqKeyOf(vec3 c) { return dot(c, uqKey.xyz) + uqKey.w; }
vec3 uqLand(vec3 c, float k, vec2 at) {
  float phase = 0.5 + 0.5 * sin(at.x * 0.23 + 1.7 * sin(at.y * 0.11 - uqDrift.y) + at.y * 0.13 + uqDrift.y);
  vec3 drift = mix(vec3(1.0), mix(${v3(DRIFT_BLUE)}, ${v3(DRIFT_VIOLET)}, phase), uqDrift.x);
  return min(vec3(1.0), uqRamp(k, uqLandAt, uqLandTo) * uqTone(c, uqLandTone) * drift);
}
vec3 uqKept(vec3 c, vec3 to, float keep) {
  vec3 own = pow(max(c, vec3(0.004)), vec3(uqOwn.z));
  return mix(to, clamp(mix(vec3(dot(own, ${v3(GREY)})), own, uqOwn.w), 0.0, 1.0), keep);
}
// The far land goes up the ramp before it goes into the air, so a far hill shines
// blue and violet and never turns grey.
vec3 uqGround(vec3 c, vec2 at, float road, vec3 air, float share) {
  float k = uqKeyOf(c);
  if (road > 0.5) return mix(uqKept(c, min(vec3(1.0), uqRamp(k, uqRoadAt, uqRoadTo) * uqTone(c, uqRoadTone)), uqOwn.y), air, share);
  return mix(uqKept(c, uqLand(c, mix(k, 1.0, ${FAR_UP} * share), at), uqOwn.x), air, share * mix(share, 1.0, uqOwn.x));
}
// What the CPU has drawn has only its place on the screen, and the ground under it is
// found from that.
vec3 uqDrawn(vec3 c, vec2 px) {
  float scale = uqEye.z * max(0.45, (px.y - ${HORIZON_Y.toFixed(1)}) / ${(CANVAS_H - HORIZON_Y).toFixed(1)});
  vec2 at = uqEye.xy + vec2((px.x - ${(CANVAS_W / 2).toFixed(1)}) / (${TILE_PX} * scale), ${CAMERA_BACK_TILES.toFixed(4)} - (${FOCAL.toFixed(4)} / scale - ${FOCAL.toFixed(4)}) / ${TILE_SCALE.toFixed(4)});
  float k = uqKeyOf(c);
  return mix(uqKept(c, uqLand(c, k, at), uqOwn.x), uqAir, smoothstep(${HELD_FROM.toFixed(2)}, 1.0, k));
}
`;
const VERTEX = landVertex({ declare: DECLARE, land: 'uqGround(color.bgr, place.xy, look.w, air, share)', drawn: 'uqDrawn(color.bgr, place.xy)' });

const NAMES = ['uqKey', 'uqLandAt', 'uqLandTo', 'uqRoadAt', 'uqRoadTo', 'uqLandTone', 'uqRoadTone', 'uqDrift', 'uqOwn', 'uqAir', 'uqEye'] as const;

// Built once for a card, like the ordinary program. Null on a card that cannot build
// it, whose player walks the road in the ordinary light.
let built: { gl: WebGLRenderingContext; made: LandProgram | null; at: Record<string, WebGLUniformLocation | null>; holds: DyedLand | null } | null = null;
function programOn(gl: WebGLRenderingContext) {
  if (built?.gl === gl && (!built.made || gl.isProgram(built.made.program))) return built;
  let made: LandProgram | null = null;
  try {
    made = buildLandProgram(gl, VERTEX);
  } catch (error) {
    console.warn(error);
  }
  const at = Object.fromEntries(NAMES.map((name) => [name, made && gl.getUniformLocation(made.program, name)]));
  return (built = { gl, made, at, holds: null });
}
export const canPaintLand = (gl: WebGLRenderingContext) => gl.isContextLost() || programOn(gl).made !== null;

// One scene's land in the colours of a dye. The scene changes the dye along the road
// and moves the drift, then every layer of its land is drawn with it.
export class DyedLand implements LandPaint {
  // Where the camera is, and how many times as large it has the land (relief.ts's `stoopFor`).
  private readonly place = [0, 0, 1];
  private phase = 0;
  private readonly air = [0, 0, 0];
  private known: Uint32Array | null = null;

  constructor(readonly dye: Dye) {}

  // The colours, the camera or the clock have changed.
  move(air: number, camX: number, camY: number, now: number) {
    rgb(air).forEach((v, i) => (this.air[i] = v));
    this.place[0] = camX;
    this.place[1] = camY;
    this.place[2] = CAMERA_HEIGHT_TILES / eyeHeightInView();
    this.phase = (now / DRIFT_MS) % (2 * Math.PI);
    if (built?.holds === this) built.holds = null;
  }

  program(gl: WebGLRenderingContext): LandProgram {
    return programOn(gl).made!;
  }

  // The land and what stands before it are layers of one program, which keeps what it
  // was told. The program is the one that `program` has given the layer: asking the
  // card whether it still has it makes the frame wait for the card.
  set(gl: WebGLRenderingContext) {
    const card = built!;
    if (card.holds === this) return;
    card.holds = this;
    const { at } = card;
    const { key, landAt, landTo, roadAt, roadTo, landTone, roadTone, drift, keep, roadKeep, lift, vivid } = this.dye;
    gl.uniform4f(at.uqKey, key[0], key[1], key[2], key[3]);
    gl.uniform1fv(at.uqLandAt, landAt);
    gl.uniform3fv(at.uqLandTo, landTo);
    gl.uniform1fv(at.uqRoadAt, roadAt);
    gl.uniform3fv(at.uqRoadTo, roadTo);
    gl.uniform3fv(at.uqLandTone, landTone);
    gl.uniform3fv(at.uqRoadTone, roadTone);
    gl.uniform2f(at.uqDrift, drift, this.phase);
    gl.uniform4f(at.uqOwn, keep, roadKeep, lift, vivid);
    gl.uniform3f(at.uqAir, this.air[0], this.air[1], this.air[2]);
    gl.uniform3f(at.uqEye, this.place[0], this.place[1], this.place[2]);
  }

  // The same on the CPU, with the drift in its middle: for a picture that is painted
  // once, and for the renderer without a graphics card.
  private painted(r: number, g: number, b: number, out: number[]) {
    const { key, landAt, landTo, landTone, drift, keep, lift, vivid } = this.dye;
    const k = r * key[0] + g * key[1] + b * key[2] + key[3];
    let i = 1;
    while (i < STOPS - 1 && k > landAt[i]) i++;
    const t = Math.min(1, Math.max(0, (k - landAt[i - 1]) / (landAt[i] - landAt[i - 1])));
    const side = Math.min(1, Math.max(-1, (r - g) * SIDE));
    const [from, share] = side < 0 ? [0, 1 + side] : [3, side];
    const own = keep ? [r ** lift, g ** lift, b ** lift] : [0, 0, 0];
    const grey = own[0] * GREY[0] + own[1] * GREY[1] + own[2] * GREY[2];
    for (let c = 0; c < 3; c++) {
      const to = landTo[3 * i - 3 + c] + (landTo[3 * i + c] - landTo[3 * i - 3 + c]) * t;
      const tone = landTone[from + c] + (landTone[from + 3 + c] - landTone[from + c]) * share;
      const moved = 1 + drift * ((DRIFT_BLUE[c] + DRIFT_VIOLET[c]) / 2 - 1);
      const ramp = Math.min(1, to * tone * moved);
      out[c] = ramp + (Math.min(1, Math.max(0, grey + (own[c] - grey) * vivid)) - ramp) * keep;
    }
    return k;
  }

  colorOf(color: number): number {
    const out = [0, 0, 0];
    const k = this.painted(...rgb(color), out);
    const t = Math.min(1, Math.max(0, (k - HELD_FROM) / (1 - HELD_FROM)));
    return hex(out.map((v, i) => v + (this.air[i] - v) * t * t * (3 - 2 * t)));
  }

  // A colour is worked out once to six bits a channel, which is finer than a far
  // mountain shows.
  picture(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const image = ctx.getImageData(0, 0, w, h);
    const pixels = new Uint32Array(image.data.buffer);
    const known = (this.known ??= new Uint32Array(1 << 18));
    const out = [0, 0, 0];
    for (let i = 0; i < pixels.length; i++) {
      const p = pixels[i];
      if (p >>> 24 === 0) continue;
      const at = ((p >> 2) & 63) | ((p >> 4) & 4032) | ((p >> 6) & 258048);
      if (!known[at]) {
        this.painted((p & 255) / 255, ((p >> 8) & 255) / 255, ((p >> 16) & 255) / 255, out);
        known[at] = 0xff000000 | (Math.round(255 * out[2]) << 16) | (Math.round(255 * out[1]) << 8) | Math.round(255 * out[0]);
      }
      pixels[i] = (p & 0xff000000) | (known[at] & 0xffffff);
    }
    ctx.putImageData(image, 0, 0);
  }
}
