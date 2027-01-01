import Phaser from 'phaser';
import { getBiome } from '../art/biomes';
import { blend } from '../art/colors';
import type { RimLight } from '../art/crystals';
import type { LandColors } from '../art/labMotifs';
import type { SkyPaint } from '../art/skyPainting';
import type { WorldLight } from '../data/edition';
import { LandLayer, addLandLayer } from '../scenes/overworld/terrain/landMesh';
import { addFastGraphics } from '../art/fastGraphics';
import { paintHillLight } from './hillLight';
import { LAB_AIR, LAB_BIOME } from './labCountry';
import { DyedLand, STOPS, canPaintLand, rgb, type Dye } from './landPaint';
import { paintQuantumSky, quantumSkyEnd, veil, type SkyTones } from './quantumSky';

// The light of the ten ultraquantum worlds: a deep blue and violet night full of light
// in World 1, and nearly white like snow in World 10 (WORLDS.md section 8). After the
// ending the same worlds lie in the morning, each in its own colours again.
//
// The scenes draw what they draw in any world. A look gives the land its colours
// (landPaint.ts), paints the sky (quantumSky.ts), and says which air lies in between.

// Five colours of a ramp and where on it each stands, by the brightness of what is
// drawn, and three colours that it is multiplied with (Dye).
type Stops = [number, number][];
type Tones = [number, number, number];
interface Tint {
  key?: number[];
  land: Stops;
  landTone: Tones;
  road: Stops;
  roadTone: Tones;
  drift: number;
  // The air near the ground, far from the skyline.
  haze: number;
  // The dark of the frame's corners.
  shade: { color: number; strength: number };
  // The side of a cloud that is turned away from the light.
  cloud: number;
  // How much stays of the colours of the original world (Dye).
  keep?: number;
  roadKeep?: number;
  lift?: number;
  vivid?: number;
}

const LUMINANCE = [0.3, 0.55, 0.15, 0];
const NEUTRAL = 0xffffff;
const keyOf = (t: Tint) => t.key ?? LUMINANCE;

const NIGHT_AND_SNOW: Record<number, Tint> = {
  1: {
    land: [[0, 0x080635], [0.2, 0x0e1344], [0.42, 0x1d2f72], [0.66, 0x4a4f8e], [0.95, 0x7a7295]],
    landTone: [NEUTRAL, NEUTRAL, NEUTRAL],
    road: [[0, 0x000f57], [0.35, 0x002175], [0.7, 0x545887], [0.82, 0x686589], [0.95, 0x716c8a]],
    roadTone: [0x9cc9ff, 0xc3c4fb, 0xd3a8fa],
    drift: 1,
    haze: 0x474daa,
    shade: { color: 0x0a0c3a, strength: 1 },
    cloud: 0x212b64,
  },
  2: {
    land: [[0, 0x0d0c3c], [0.22, 0x151659], [0.45, 0x2c297a], [0.66, 0x564e96], [0.95, 0x8d819c]],
    landTone: [0xc4e6ff, NEUTRAL, 0xfff0ff],
    road: [[0, 0x001065], [0.4, 0x22287e], [0.7, 0x6a6691], [0.85, 0x716b92], [1, 0x807b97]],
    roadTone: [0xd8dcff, 0xdcd4ff, 0xdcd4ff],
    drift: 0.9,
    haze: 0x695cb1,
    shade: { color: 0x0f0f48, strength: 0.9 },
    cloud: 0x313472,
  },
  3: {
    land: [[0, 0x091144], [0.2, 0x122468], [0.4, 0x2f4188], [0.65, 0x606caa], [0.95, 0x9796ad]],
    landTone: [0x90f0ff, 0xe6e6ff, 0xffb8ff],
    road: [[0, 0x001964], [0.4, 0x253d8c], [0.75, 0x7a7ca0], [0.9, 0x8080a1], [1, 0x8f8ba3]],
    roadTone: [0xdcdcff, 0xdedcff, 0xdedcff],
    drift: 0.8,
    haze: 0x6375c1,
    shade: { color: 0x101650, strength: 0.85 },
    cloud: 0x3a4471,
  },
  4: {
    land: [[0, 0x051654], [0.16, 0x0e2c78], [0.3, 0x2b4d97], [0.6, 0x6586b9], [0.95, 0xaca9bb]],
    landTone: [0xc8f0ff, NEUTRAL, 0xf4dcff],
    road: [[0, 0x001d6b], [0.32, 0x374b96], [0.5, 0x898cae], [0.85, 0x8e94b1], [1, 0xa29eb3]],
    roadTone: [0xe4e4ff, 0xe4e2ff, 0xe4e2ff],
    drift: 0.75,
    haze: 0x6d8bcc,
    shade: { color: 0x142064, strength: 0.8 },
    cloud: 0x40537d,
  },
  5: {
    land: [[0, 0x001f5a], [0.2, 0x174383], [0.36, 0x366baa], [0.65, 0x7a9bc4], [0.92, 0xbfbccb]],
    landTone: [NEUTRAL, NEUTRAL, 0xf4e6ff],
    road: [[0, 0x00276d], [0.35, 0x4463a1], [0.6, 0x9d9bb8], [0.85, 0xa3a0ba], [1, 0xb2aec0]],
    roadTone: [0xecebff, 0xecebff, 0xecebff],
    drift: 0.65,
    haze: 0x7d9fd6,
    shade: { color: 0x1c2c74, strength: 0.72 },
    cloud: 0x526183,
  },
  6: {
    land: [[0, 0x1f2165], [0.1, 0x3b3b87], [0.24, 0x6262b0], [0.5, 0x8f9cd3], [0.9, 0xcfcdd8]],
    landTone: [0xa4dcff, 0xf4ecff, 0xffe6ff],
    road: [[0, 0x0b2687], [0.32, 0x5f62ab], [0.5, 0xb4b1c7], [0.85, 0xb8b3c8], [1, 0xc2bfcd]],
    roadTone: [0xf0eeff, 0xf0ecff, 0xf0ecff],
    drift: 0.55,
    haze: 0xacacdf,
    shade: { color: 0x24287a, strength: 0.65 },
    cloud: 0x6a6e9a,
  },
  7: {
    land: [[0, 0x27286a], [0.2, 0x55539c], [0.45, 0x7e79c8], [0.7, 0xb4a9e4], [0.95, 0xdedbe9]],
    landTone: [0xc8ecff, NEUTRAL, 0xfff4ff],
    road: [[0, 0x27308b], [0.4, 0x736fbd], [0.65, 0xc8c4d5], [0.85, 0xc9c6d6], [1, 0xd2d0da]],
    roadTone: [0xf4f0ff, 0xf6f0ff, 0xf6f0ff],
    drift: 0.45,
    haze: 0xc7baed,
    shade: { color: 0x34307f, strength: 0.58 },
    cloud: 0x837aab,
  },
  8: {
    land: [[0, 0x2c306f], [0.12, 0x4f5296], [0.22, 0x7c92d4], [0.5, 0xadbde5], [0.9, 0xe8e7ed]],
    landTone: [0xdcf4ff, NEUTRAL, 0xf6e4ff],
    road: [[0, 0x2e398f], [0.3, 0x7c7cc6], [0.5, 0xd5d2e2], [0.85, 0xd7d4e2], [1, 0xe0dfe6]],
    roadTone: [0xf6f2ff, 0xf6f2ff, 0xf6f2ff],
    drift: 0.35,
    haze: 0xd2c9f4,
    shade: { color: 0x3c3a8c, strength: 0.52 },
    cloud: 0x918bb7,
  },
  9: {
    key: [0.6, 0.42, 0.1, 0],
    land: [[0, 0x373979], [0.15, 0x6366aa], [0.45, 0x9f64c2], [0.72, 0xe1a6d3], [0.95, 0xf1f0f3]],
    landTone: [0xf2ecff, NEUTRAL, NEUTRAL],
    road: [[0, 0x3c4090], [0.25, 0x8786ca], [0.38, 0xdcd8ea], [0.85, 0xe1deeb], [1, 0xebeaef]],
    roadTone: [0xf4f1ff, 0xf6f1ff, 0xf6f1ff],
    drift: 0.22,
    haze: 0xdcd6f6,
    shade: { color: 0x4a489c, strength: 0.46 },
    cloud: 0xa19dbe,
  },
  10: {
    // The original is a bright network on black. Read from the light end it is a violet
    // one on snow.
    key: [-0.3, -0.55, -0.15, 1],
    land: [[0, 0x413ba7], [0.55, 0xbeb8e5], [0.7, 0x9aa9e5], [0.88, 0xc2c9e3], [1, 0xd8d6e3]],
    landTone: [NEUTRAL, NEUTRAL, NEUTRAL],
    road: [[0, 0xfefefe], [0.22, 0xfefefe], [0.4, 0xebedfe], [0.7, 0x8282db], [1, 0x605cbe]],
    roadTone: [0xf4f8ff, 0xfbfaff, 0xf9f4ff],
    drift: 0.12,
    haze: 0xe2dfff,
    shade: { color: 0x5a58ac, strength: 0.4 },
    cloud: 0xb1afc8,
  },
};

// The colour of a ramp at the brightness `t`.
function along(stops: Stops, t: number): number {
  const after = Math.max(1, stops.findIndex(([at], n) => n > 0 && (at >= t || n === stops.length - 1)));
  const [[t0, c0], [t1, c1]] = [stops[after - 1], stops[after]];
  return blend(c0, c1, Math.min(1, Math.max(0, (t - t0) / (t1 - t0))));
}

// The colour of the land of a world at each of 256 brightnesses, for the map of the
// country (mapLook.ts).
export function landRamp(world: number): { key: number[]; ramp: [number, number, number][] } {
  const { key, land } = { key: keyOf(NIGHT_AND_SNOW[world]), land: NIGHT_AND_SNOW[world].land };
  const ramp = Array.from({ length: 256 }, (_, i) => {
    const c = along(land, i / 255);
    return [(c >> 16) & 255, (c >> 8) & 255, c & 255] as [number, number, number];
  });
  return { key, ramp };
}

const SKIES: Record<number, SkyTones> = {
  1: { ramp: [[0, 0x000745], [0.35, 0x00165d], [0.68, 0x2c2d79], [0.9, 0x53487d], [1, 0x5c5380]], veils: [veil(0.62, 0.6, 0x6fd0ff, 0.5, 0.4), veil(0.78, 0.5, 0xb58cff, 0.5, 2.1), veil(0.5, 0.45, 0xe2d2ff, 0.3, 3.9)], glowing: true, ring: 0xcfd8ff, ringLight: 0.5, sun: 1, stars: 170 },
  2: { ramp: [[0, 0x000f51], [0.35, 0x001b71], [0.68, 0x423780], [0.9, 0x695587], [1, 0x74638b]], veils: [veil(0.6, 0.62, 0xb58cff, 0.5, 1.3), veil(0.8, 0.5, 0x6fc0ff, 0.42, 3), veil(0.46, 0.4, 0xffd2ff, 0.26, 5)], glowing: true, ring: 0xd8d4ff, ringLight: 0.5, sun: 1.02, stars: 130 },
  3: { ramp: [[0, 0x00185d], [0.35, 0x002c7c], [0.68, 0x3e4d90], [0.9, 0x666a9a], [1, 0x7a799e]], veils: [veil(0.64, 0.6, 0x7fd8ff, 0.46, 2.6), veil(0.76, 0.55, 0xc49cff, 0.42, 4.4), veil(0.44, 0.4, 0xd2e2ff, 0.28, 0.9)], glowing: true, ring: 0xd6e0ff, ringLight: 0.52, sun: 1.05, stars: 90 },
  4: { ramp: [[0, 0x001f6f], [0.35, 0x08388e], [0.68, 0x4160a1], [0.9, 0x6c80aa], [1, 0x818eaf]], veils: [veil(0.6, 0.66, 0x8fe4ff, 0.42, 3.4), veil(0.8, 0.5, 0xa89cff, 0.4, 0.2), veil(0.42, 0.4, 0xe2eaff, 0.28, 1.8)], glowing: true, ring: 0xdce8ff, ringLight: 0.54, sun: 1.08, stars: 60 },
  5: { ramp: [[0, 0x002c7c], [0.35, 0x244c98], [0.68, 0x5875ab], [0.9, 0x8094b6], [1, 0x93a1bb]], veils: [veil(0.62, 0.6, 0xa8ecff, 0.36, 4.7), veil(0.78, 0.55, 0xb8a4ff, 0.34, 2.9), veil(0.46, 0.42, 0xffffff, 0.22, 0.6)], glowing: true, ring: 0xe4eeff, ringLight: 0.56, sun: 1.12, stars: 30 },
  6: { ramp: [[0, 0x0f3993], [0.35, 0x3d57ad], [0.68, 0x757ec2], [0.9, 0xa2a0c8], [1, 0xb5b0ca]], veils: [veil(0.7, 0.85, 0x8fe0ff, 0.42, 1.1), veil(0.84, 0.72, 0xc096ff, 0.4, 3.6), veil(0.5, 0.5, 0xffffff, 0.26, 5.4)], glowing: true, ring: 0xeaeaff, ringLight: 0.58, sun: 1.15, stars: 0 },
  7: { ramp: [[0, 0x2c45a5], [0.35, 0x5e63c0], [0.68, 0x9181d1], [0.9, 0xbda8d9], [1, 0xcebddd]], veils: [veil(0.64, 0.62, 0xffffff, 0.65, 2.2), veil(0.8, 0.5, 0x9a6cff, 0.76, 0.8), veil(0.46, 0.42, 0x4fd8e0, 0.68, 4.3)], glowing: false, ring: 0xffffff, ringLight: 0.62, sun: 1.2, stars: 0 },
  8: { ramp: [[0, 0x3e58b1], [0.35, 0x6e7cca], [0.68, 0xa099d9], [0.9, 0xc8bde4], [1, 0xd7cde8]], veils: [veil(0.62, 0.66, 0xffffff, 0.8, 3.1), veil(0.8, 0.5, 0x9a6cff, 0.8, 5.2), veil(0.44, 0.42, 0x4fd8e0, 0.72, 1.6)], glowing: false, ring: 0xffffff, ringLight: 0.68, sun: 1.25, stars: 0, sunX: 0.56 },
  9: { ramp: [[0, 0x526dc4], [0.35, 0x8293d7], [0.68, 0xb3b5e2], [0.9, 0xd2c9e9], [1, 0xe1daed]], veils: [veil(0.62, 0.68, 0xffffff, 0.99, 5.6), veil(0.8, 0.5, 0x9a6cff, 0.84, 1.4), veil(0.45, 0.42, 0x4fd8e0, 0.76, 2.7)], glowing: false, ring: 0xffffff, ringLight: 0.74, sun: 1.3, stars: 0, sunX: 0.56 },
  10: { ramp: [[0, 0x6a85d8], [0.35, 0x9fafe6], [0.7, 0xe4e3fc], [0.92, 0xdbd0f6], [1, 0xccc6f1]], veils: [veil(0.62, 0.7, 0xffffff, 1, 0.4), veil(0.8, 0.5, 0x9a6cff, 0.95, 2.1), veil(0.45, 0.42, 0x4fd8e0, 0.8, 3.9)], glowing: false, ring: 0xffffff, ringLight: 0.8, sun: 1.35, stars: 0, sunX: 0.7 },
};

// The ground, the road and the far hills of an ultraquantum world, for the sign on the
// Lab's way out (art/labMotifs.ts).
export function landColors(world: number, light: WorldLight): LandColors {
  if (light === 'lab') return LAB_BIOME;
  const biome = getBiome(world);
  if (light === 'morning') return biome;
  const tint = NIGHT_AND_SNOW[world];
  const key = keyOf(tint);
  const at = (c: number) => key[3] + rgb(c).reduce((sum, part, i) => sum + key[i] * part, 0);
  return { ground: along(tint.land, at(biome.ground)), path: along(tint.road, at(biome.path)), hillColor: along(tint.land, at(biome.hillColor)) };
}

// The morning after the ending. The land has its own colours again, brighter, and the
// same light stands in a clear sky. For each world the sky's top and foot, and the
// power that lifts its colours: the darker the world, the smaller.
const DAWN: Record<number, [number, number, number]> = {
  1: [0x4f98f4, 0xfff1da, 0.74],
  2: [0x62a4f2, 0xffe4d2, 0.8],
  3: [0x4a94f0, 0xe8f5ff, 0.72],
  4: [0x6c8ef2, 0xe0e8ff, 0.48],
  5: [0x54a4f0, 0xe4f6ff, 0.72],
  6: [0x569af0, 0xe2f3ff, 0.62],
  7: [0x74aef0, 0xffe8ca, 0.76],
  8: [0x7a94ee, 0xffe2ea, 0.52],
  9: [0x869cf2, 0xffdccc, 0.62],
  10: [0x8c9eff, 0xf0eaff, 0.6],
};
const WHITE = 0xffffff;
const every = <T>(of: (world: number) => T): Record<number, T> => Object.fromEntries(Object.keys(DAWN).map((w) => [w, of(Number(w))]));

const MORNING_SKIES = every((world): SkyTones => {
  const [top, foot] = DAWN[world];
  const [a, b, c] = SKIES[world].veils;
  return {
    ramp: [[0, top], [0.35, blend(top, WHITE, 0.32)], [0.7, blend(blend(top, WHITE, 0.5), foot, 0.6)], [0.92, foot], [1, foot]],
    veils: [{ ...a, color: WHITE, light: 0.5 }, { ...b, color: 0xffcfe8, light: 0.4 }, { ...c, color: 0xc4e8ff, light: 0.4 }],
    glowing: false,
    ring: WHITE,
    ringLight: 0.75,
    sun: SKIES[world].sun,
    stars: 0,
  };
});
const MORNING = every((world): Tint => {
  const [top, foot, lift] = DAWN[world];
  const light: Stops = [[0, 0xc9c4ee], [0.25, 0xf2eef8], [0.5, WHITE], [0.75, WHITE], [1, WHITE]];
  return {
    land: light,
    landTone: [WHITE, WHITE, WHITE],
    road: light,
    roadTone: [WHITE, WHITE, WHITE],
    drift: 0,
    haze: blend(foot, top, 0.16),
    shade: { color: 0x2c4486, strength: 0.36 },
    cloud: blend(top, WHITE, 0.32),
    keep: 0.92,
    roadKeep: 0.45,
    lift,
    vivid: 1.3,
  };
});
// The last world is a net of light on black. In the morning the black is a clear violet.
Object.assign(MORNING[10], {
  land: [[0, 0x8480e2], [0.1, 0x9f9af0], [0.3, 0xbcc8ff], [0.6, 0xe8e6ff], [1, WHITE]],
  keep: 0.15,
});

// What a crystal's edge catches, and every sky of the edition gives it.
const RIM: RimLight = { color: 0xe6e8ff, from: 'above' };

const MOONLIGHT = 0xc6ccff;

const LAST_WORLD = 10;
const near = (world: number) => Math.min(LAST_WORLD, Math.max(1, world));
const flat = (colors: number[]) => new Float32Array(colors.flatMap(rgb));
const smooth = (from: number, to: number, t: number) => {
  const x = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return x * x * (3 - 2 * x);
};
// At a pass the ramps of the two worlds that meet there have half and half, and this
// much of a road from each end belongs to that.
const MEETING = 0.3;

// Where the camera of a frame is.
export interface LookView {
  // How far along the route, and how much of the next world's air has come.
  ahead: number;
  hazeBlend: number;
  camX: number;
  camY: number;
  now: number;
}

const COLOURS = ['landTo', 'roadTo', 'landTone', 'roadTone'] as const;
type Colours = Record<(typeof COLOURS)[number], Float32Array>;
// `like` turns the road around for a world whose ramp is read from the other end.
const coloursOf = (t: Tint, like = t): Colours => ({ landTo: flat(t.land.map(([, c]) => c)), roadTo: flat((keyOf(t)[0] * keyOf(like)[0] > 0 ? t.road : [...t.road].reverse()).map(([, c]) => c)), landTone: flat(t.landTone), roadTone: flat(t.roadTone) });

export class WorldLook {
  readonly tag: string;
  readonly rim = RIM;
  // In the morning a hill has the light that it has in the original worlds.
  readonly paintHill?: typeof paintHillLight;
  readonly skyTop: number;
  // What falls on a cloud. At night it is the white light of the sky, half as strong as
  // the day, and in the morning a cloud is white.
  readonly cloudLight?: number;
  readonly shade: Tint['shade'];
  // The air on the skyline and near the ground, and the colour that stands for it in
  // what is drawn on the CPU: the end of the ramp, which the land's program turns
  // into the air.
  air: number;
  haze: number;
  readonly held: number;
  private readonly land: DyedLand;
  private readonly own: Colours;
  private readonly before: Colours;
  private readonly after: Colours;

  constructor(
    private readonly world: number,
    private readonly tints: Record<number, Tint>,
    private readonly skies: Record<number, SkyTones>,
    name: string
  ) {
    if (name !== 'morning') this.paintHill = paintHillLight;
    const tint = tints[world];
    this.tag = `${name}${world}-`;
    this.skyTop = tint.cloud;
    if (name === 'own') this.cloudLight = blend(tint.cloud, MOONLIGHT, 0.5);
    this.shade = tint.shade;
    this.air = this.foot(world);
    this.haze = tint.haze;
    this.own = coloursOf(tint);
    this.before = coloursOf(tints[near(world - 1)], tint);
    this.after = coloursOf(tints[near(world + 1)], tint);
    const key = keyOf(tint);
    this.held = key[0] < 0 ? 0x000000 : 0xffffff;
    const own = coloursOf(tint);
    const dye: Dye = { key, landAt: tint.land.map(([at]) => at), roadAt: tint.road.map(([at]) => at), ...own, drift: tint.drift, keep: tint.keep ?? 0, roadKeep: tint.roadKeep ?? 0, lift: tint.lift ?? 1, vivid: tint.vivid ?? 1 };
    if (dye.landAt.length !== STOPS || dye.roadAt.length !== STOPS) throw new Error(`the look of World ${world} needs ${STOPS} colours`);
    this.land = new DyedLand(dye);
    this.land.move(this.air, 0, 0, 0);
  }

  private foot(world: number): number {
    const { ramp } = this.skies[near(world)];
    return ramp[ramp.length - 1][1];
  }

  // Takes in the camera of a frame. Toward a pass the colours go over to the ones of
  // the world behind it, as the air does.
  follow({ ahead, hazeBlend, camX, camY, now }: LookView) {
    const { dye } = this.land;
    const back = 0.5 * (1 - smooth(0, MEETING, ahead));
    const on = 0.5 * smooth(1 - MEETING, 1, ahead);
    for (const name of COLOURS) {
      const [own, before, after, to] = [this.own[name], this.before[name], this.after[name], dye[name]];
      for (let i = 0; i < to.length; i++) to[i] = own[i] + (before[i] - own[i]) * back + (after[i] - own[i]) * on;
    }
    const kept = this.tints[this.world].keep ?? 0;
    const keptAt = (world: number) => Math.min(kept, this.tints[near(world)].keep ?? 0);
    dye.keep = kept + (keptAt(this.world - 1) - kept) * back + (keptAt(this.world + 1) - kept) * on;
    this.air = blend(this.foot(this.world), this.foot(this.world + 1), hazeBlend);
    this.haze = blend(this.tints[this.world].haze, this.tints[near(this.world + 1)].haze, hazeBlend);
    this.land.move(this.air, camX, camY, now);
  }

  // A layer of the scene that takes these colours.
  layer(scene: Phaser.Scene, room?: number): Phaser.GameObjects.Graphics {
    const g = addLandLayer(scene, this.land, room);
    if (!(g instanceof LandLayer)) this.dress(g);
    return g;
  }

  // The same without the program of the land.
  plainLayer(scene: Phaser.Scene): Phaser.GameObjects.Graphics {
    const g = addFastGraphics(scene);
    this.dress(g);
    return g;
  }

  // The colours are given to each drawing call.
  private dress(g: Phaser.GameObjects.Graphics) {
    const known = new Map<number, number>();
    const of = (c: number) => {
      let to = known.get(c);
      if (to === undefined) {
        if (known.size > 4000) known.clear();
        known.set(c, (to = this.land.colorOf(c)));
      }
      return to;
    };
    const { fillStyle, lineStyle, fillGradientStyle } = g;
    g.fillStyle = (color, alpha) => fillStyle.call(g, of(color), alpha);
    g.lineStyle = (width, color, alpha) => lineStyle.call(g, width, of(color), alpha);
    g.fillGradientStyle = (a, b, c, d, ...alphas) => fillGradientStyle.call(g, of(a), of(b), of(c), of(d), ...alphas);
  }

  // A picture that is painted once, in its place.
  dressPicture(ctx: CanvasRenderingContext2D, w: number, h: number) {
    this.land.picture(ctx, w, h);
  }

  readonly skyEnd = (world: number) => quantumSkyEnd(this.skies[near(world)]);
  readonly paintSky = (ctx: CanvasRenderingContext2D, frame: SkyPaint) => paintQuantumSky(ctx, this.skies[near(frame.world)], frame);
}

// The land of the last Lab has the colours of its own ground (labCountry.ts) and a
// ceiling in the place of a sky.
const LAB_TINT = every((): Tint => {
  const own: Stops = [[0, WHITE], [0.25, WHITE], [0.5, WHITE], [0.75, WHITE], [1, WHITE]];
  return { land: own, landTone: [WHITE, WHITE, WHITE], road: own, roadTone: [WHITE, WHITE, WHITE], drift: 0, haze: 0xd6cfff, shade: { color: 0x2a2486, strength: 0.42 }, cloud: LAB_BIOME.skyTop, keep: 1, roadKeep: 1 };
});
const LAB_CEILING = every((): SkyTones => ({
  ramp: [[0, LAB_BIOME.skyTop], [0.3, 0x655fd2], [0.6, 0xa79cf2], [0.84, 0xd8cfff], [1, LAB_AIR]],
  veils: [],
  glowing: false,
  ring: WHITE,
  ringLight: 0,
  sun: 0,
  stars: 0,
}));

// The look of an ultraquantum world, or null where the graphics card cannot paint it.
export function lookOf(scene: Phaser.Scene, world: number, light: WorldLight): WorldLook | null {
  const { renderer } = scene.sys.game;
  if (renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer && !canPaintLand(renderer.gl)) return null;
  if (light === 'lab') return new WorldLook(LAST_WORLD, LAB_TINT, LAB_CEILING, 'lab');
  return light === 'morning' ? new WorldLook(near(world), MORNING, MORNING_SKIES, 'morning') : new WorldLook(near(world), NIGHT_AND_SNOW, SKIES, 'own');
}
