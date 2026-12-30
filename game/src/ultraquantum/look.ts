import Phaser from 'phaser';
import { blend } from '../art/colors';
import type { RimLight } from '../art/crystals';
import type { SkyPaint } from '../art/skyPainting';
import type { WorldLight } from '../data/edition';
import { LandLayer, addLandLayer } from '../scenes/overworld/terrain/landMesh';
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
    land: [[0, 0x12174e], [0.2, 0x232b7c], [0.42, 0x4f63cc], [0.66, 0x9a9cf4], [0.95, 0xe2d9ff]],
    landTone: [NEUTRAL, NEUTRAL, NEUTRAL],
    road: [[0, 0x2a2c86], [0.35, 0x5a5cc0], [0.7, 0xd2d2ff], [0.82, 0xf2f0ff], [0.95, 0xffffff]],
    roadTone: [0x9cc9ff, 0xc3c4fb, 0xd3a8fa],
    drift: 1,
    haze: 0xb9b2fb,
    shade: { color: 0x0a0c3a, strength: 1 },
    cloud: 0x6a72d8,
  },
  2: {
    land: [[0, 0x1b1e70], [0.22, 0x3633a0], [0.45, 0x5f55d2], [0.66, 0xa294f6], [0.95, 0xf0e4ff]],
    landTone: [0xc4e6ff, NEUTRAL, 0xfff0ff],
    road: [[0, 0x35309a], [0.4, 0x6a62d2], [0.7, 0xdcd6ff], [0.85, 0xe6e0ff], [1, 0xffffff]],
    roadTone: [0xd8dcff, 0xdcd4ff, 0xdcd4ff],
    drift: 0.9,
    haze: 0xc2b2fc,
    shade: { color: 0x0f0f48, strength: 0.9 },
    cloud: 0x7a7ae0,
  },
  3: {
    land: [[0, 0x202c84], [0.2, 0x3a4cb8], [0.4, 0x6478e0], [0.65, 0xaab4fb], [0.95, 0xecebff]],
    landTone: [0x90f0ff, 0xe6e6ff, 0xffb8ff],
    road: [[0, 0x2c3696], [0.4, 0x6c7ade], [0.75, 0xe4e4ff], [0.9, 0xecebff], [1, 0xffffff]],
    roadTone: [0xdcdcff, 0xdedcff, 0xdedcff],
    drift: 0.8,
    haze: 0xb8c0ff,
    shade: { color: 0x101650, strength: 0.85 },
    cloud: 0x9aa8f4,
  },
  4: {
    land: [[0, 0x2438a2], [0.16, 0x3a58cc], [0.3, 0x5c84ec], [0.6, 0xaccaff], [0.95, 0xf2f7ff]],
    landTone: [0xc8f0ff, NEUTRAL, 0xf4dcff],
    road: [[0, 0x2f3fa8], [0.32, 0x7486e8], [0.5, 0xe2e4ff], [0.85, 0xecefff], [1, 0xffffff]],
    roadTone: [0xe4e4ff, 0xe4e2ff, 0xe4e2ff],
    drift: 0.75,
    haze: 0xacc2ff,
    shade: { color: 0x142064, strength: 0.8 },
    cloud: 0x9ab4f8,
  },
  5: {
    land: [[0, 0x2f50b8], [0.2, 0x4a7cdc], [0.36, 0x72a8f4], [0.65, 0xbcd8ff], [0.92, 0xf8fbff]],
    landTone: [NEUTRAL, NEUTRAL, 0xf4e6ff],
    road: [[0, 0x3a56bc], [0.35, 0x86a4f0], [0.6, 0xeae8ff], [0.85, 0xf0eeff], [1, 0xffffff]],
    roadTone: [0xecebff, 0xecebff, 0xecebff],
    drift: 0.65,
    haze: 0xc4d8ff,
    shade: { color: 0x1c2c74, strength: 0.72 },
    cloud: 0xb0c6fa,
  },
  6: {
    land: [[0, 0x4a48b4], [0.1, 0x6866d0], [0.24, 0x9290ee], [0.5, 0xc2ccff], [0.9, 0xffffff]],
    landTone: [0xa4dcff, 0xf4ecff, 0xffe6ff],
    road: [[0, 0x4648b0], [0.32, 0x8c8ee8], [0.5, 0xf0edff], [0.85, 0xf4f0ff], [1, 0xffffff]],
    roadTone: [0xf0eeff, 0xf0ecff, 0xf0ecff],
    drift: 0.55,
    haze: 0xcecdff,
    shade: { color: 0x24287a, strength: 0.65 },
    cloud: 0xb8bcfa,
  },
  7: {
    land: [[0, 0x5a58c0], [0.2, 0x8480e0], [0.45, 0xa9a2f6], [0.7, 0xd6ccff], [0.95, 0xfaf5ff]],
    landTone: [0xc8ecff, NEUTRAL, 0xfff4ff],
    road: [[0, 0x5a58c0], [0.4, 0xa09af2], [0.65, 0xf6f2ff], [0.85, 0xf8f4ff], [1, 0xffffff]],
    roadTone: [0xf4f0ff, 0xf6f0ff, 0xf6f0ff],
    drift: 0.45,
    haze: 0xdccfff,
    shade: { color: 0x34307f, strength: 0.58 },
    cloud: 0xc8bcfc,
  },
  8: {
    land: [[0, 0x6668cc], [0.12, 0x8486e2], [0.22, 0xaabcfc], [0.5, 0xd2deff], [0.9, 0xffffff]],
    landTone: [0xdcf4ff, NEUTRAL, 0xf6e4ff],
    road: [[0, 0x6264ca], [0.3, 0xa6a4f2], [0.5, 0xf6f3ff], [0.85, 0xf8f5ff], [1, 0xffffff]],
    roadTone: [0xf6f2ff, 0xf6f2ff, 0xf6f2ff],
    drift: 0.35,
    haze: 0xe0d8ff,
    shade: { color: 0x3c3a8c, strength: 0.52 },
    cloud: 0xd0c8ff,
  },
  9: {
    key: [0.6, 0.42, 0.1, 0],
    land: [[0, 0x7a78dc], [0.15, 0x9a9cf0], [0.45, 0xd894ff], [0.72, 0xffc8f2], [0.95, 0xffffff]],
    landTone: [0xf2ecff, NEUTRAL, NEUTRAL],
    road: [[0, 0x7472d8], [0.25, 0xb0aef6], [0.38, 0xf4f0ff], [0.85, 0xf8f5ff], [1, 0xffffff]],
    roadTone: [0xf4f1ff, 0xf6f1ff, 0xf6f1ff],
    drift: 0.22,
    haze: 0xe8e2ff,
    shade: { color: 0x4a489c, strength: 0.46 },
    cloud: 0xdcd6ff,
  },
  10: {
    // The original is a bright network on black. Read from the light end it is a violet
    // one on snow.
    key: [-0.3, -0.55, -0.15, 1],
    land: [[0, 0x5a50c8], [0.55, 0xdcd6ff], [0.7, 0xb9c6ff], [0.88, 0xe2e8ff], [1, 0xf4f6ff]],
    landTone: [NEUTRAL, NEUTRAL, NEUTRAL],
    road: [[0, 0xffffff], [0.22, 0xffffff], [0.4, 0xeef0ff], [0.7, 0x8f8eea], [1, 0x6f6ad6]],
    roadTone: [0xc4d6ff, 0xd9d8ff, 0xdcc9ff],
    drift: 0.12,
    haze: 0xe4e2ff,
    shade: { color: 0x5a58ac, strength: 0.4 },
    cloud: 0xe4e2ff,
  },
};

// The colour of the land of a world at each of 256 brightnesses, for the map of the
// country (mapLook.ts).
export function landRamp(world: number): { key: number[]; ramp: [number, number, number][] } {
  const { key, land } = { key: keyOf(NIGHT_AND_SNOW[world]), land: NIGHT_AND_SNOW[world].land };
  const ramp = Array.from({ length: 256 }, (_, i) => {
    const t = i / 255;
    const after = Math.max(1, land.findIndex(([at], n) => n > 0 && (at >= t || n === land.length - 1)));
    const [[t0, c0], [t1, c1]] = [land[after - 1], land[after]];
    const c = blend(c0, c1, Math.min(1, Math.max(0, (t - t0) / (t1 - t0))));
    return [(c >> 16) & 255, (c >> 8) & 255, c & 255] as [number, number, number];
  });
  return { key, ramp };
}

const SKIES: Record<number, SkyTones> = {
  1: { ramp: [[0, 0x1a2273], [0.35, 0x3f46b4], [0.68, 0x8d83ea], [0.9, 0xcfc0fd], [1, 0xe2d9ff]], veils: [veil(0.62, 0.6, 0x6fd0ff, 0.5, 0.4), veil(0.78, 0.5, 0xb58cff, 0.5, 2.1), veil(0.5, 0.45, 0xe2d2ff, 0.3, 3.9)], glowing: true, ring: 0xcfd8ff, ringLight: 0.5, sun: 1, stars: 170 },
  2: { ramp: [[0, 0x222a88], [0.35, 0x4a4cc2], [0.68, 0x9a86f0], [0.9, 0xd9c0fd], [1, 0xeadaff]], veils: [veil(0.6, 0.62, 0xb58cff, 0.5, 1.3), veil(0.8, 0.5, 0x6fc0ff, 0.42, 3), veil(0.46, 0.4, 0xffd2ff, 0.26, 5)], glowing: true, ring: 0xd8d4ff, ringLight: 0.5, sun: 1.02, stars: 130 },
  3: { ramp: [[0, 0x27389c], [0.35, 0x4a62d2], [0.68, 0x8f9cf6], [0.9, 0xc9cbff], [1, 0xe4e2ff]], veils: [veil(0.64, 0.6, 0x7fd8ff, 0.46, 2.6), veil(0.76, 0.55, 0xc49cff, 0.42, 4.4), veil(0.44, 0.4, 0xd2e2ff, 0.28, 0.9)], glowing: true, ring: 0xd6e0ff, ringLight: 0.52, sun: 1.05, stars: 90 },
  4: { ramp: [[0, 0x2a3fae], [0.35, 0x4c6ce0], [0.68, 0x86a6fa], [0.9, 0xbfd2ff], [1, 0xdbe4ff]], veils: [veil(0.6, 0.66, 0x8fe4ff, 0.42, 3.4), veil(0.8, 0.5, 0xa89cff, 0.4, 0.2), veil(0.42, 0.4, 0xe2eaff, 0.28, 1.8)], glowing: true, ring: 0xdce8ff, ringLight: 0.54, sun: 1.08, stars: 60 },
  5: { ramp: [[0, 0x3a58c4], [0.35, 0x6488ec], [0.68, 0x9dbcff], [0.9, 0xcfe0ff], [1, 0xe6eeff]], veils: [veil(0.62, 0.6, 0xa8ecff, 0.36, 4.7), veil(0.78, 0.55, 0xb8a4ff, 0.34, 2.9), veil(0.46, 0.42, 0xffffff, 0.22, 0.6)], glowing: true, ring: 0xe4eeff, ringLight: 0.56, sun: 1.12, stars: 30 },
  6: { ramp: [[0, 0x4460d2], [0.35, 0x7288f0], [0.68, 0xaab2ff], [0.9, 0xd6d4ff], [1, 0xe8e3ff]], veils: [veil(0.7, 0.85, 0x8fe0ff, 0.42, 1.1), veil(0.84, 0.72, 0xc096ff, 0.4, 3.6), veil(0.5, 0.5, 0xffffff, 0.26, 5.4)], glowing: true, ring: 0xeaeaff, ringLight: 0.58, sun: 1.15, stars: 0 },
  7: { ramp: [[0, 0x5668d8], [0.35, 0x8a8cf4], [0.68, 0xbba9ff], [0.9, 0xe2ccff], [1, 0xf0dfff]], veils: [veil(0.64, 0.62, 0xffffff, 0.65, 2.2), veil(0.8, 0.5, 0x9a6cff, 0.76, 0.8), veil(0.46, 0.42, 0x4fd8e0, 0.68, 4.3)], glowing: false, ring: 0xffffff, ringLight: 0.62, sun: 1.2, stars: 0 },
  8: { ramp: [[0, 0x6a80e6], [0.35, 0x98a4fa], [0.68, 0xc4bcff], [0.9, 0xe4d9ff], [1, 0xefe5ff]], veils: [veil(0.62, 0.66, 0xffffff, 0.8, 3.1), veil(0.8, 0.5, 0x9a6cff, 0.8, 5.2), veil(0.44, 0.42, 0x4fd8e0, 0.72, 1.6)], glowing: false, ring: 0xffffff, ringLight: 0.68, sun: 1.25, stars: 0 },
  9: { ramp: [[0, 0x7c94f4], [0.35, 0xa8b8ff], [0.68, 0xd0d2ff], [0.9, 0xe9e0ff], [1, 0xf3ecff]], veils: [veil(0.62, 0.68, 0xffffff, 0.99, 5.6), veil(0.8, 0.5, 0x9a6cff, 0.84, 1.4), veil(0.45, 0.42, 0x4fd8e0, 0.76, 2.7)], glowing: false, ring: 0xffffff, ringLight: 0.74, sun: 1.3, stars: 0 },
  10: { ramp: [[0, 0x8fa8ff], [0.35, 0xb9c8ff], [0.7, 0xe9e8ff], [0.92, 0xe6dcff], [1, 0xdcd6ff]], veils: [veil(0.62, 0.7, 0xffffff, 1, 0.4), veil(0.8, 0.5, 0x9a6cff, 0.95, 2.1), veil(0.45, 0.42, 0x4fd8e0, 0.8, 3.9)], glowing: false, ring: 0xffffff, ringLight: 0.8, sun: 1.35, stars: 0 },
};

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

  // Without the program of the land the colours are given to each drawing call.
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
