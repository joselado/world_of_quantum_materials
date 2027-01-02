import Phaser from 'phaser';
import { inAir } from '../../art/airPipeline';
import { blend, seededRandom } from '../../art/colors';
import { addFastGraphics } from '../../art/fastGraphics';
import { CANVAS_H, CANVAS_W, HORIZON_Y, LANE_PX } from '../../art/perspective';
import type { Coast } from '../../world/shore';
import { DRAW_DISTANCE_TILES, KEPT_TILES, TILE_SCALE, frame, projectInto } from './projection';
import { drawSeaMist, smoothstep } from './sky';
import type { CoastLine } from './terrain/coast';
import { groundFog } from './terrain/color';
import { dropOf } from './terrain/landRows';
import { eyeInView } from './terrain/relief';
import type { TerrainView } from './terrain/types';

// The sea around the country, at the shore where one wakes up and at the one behind the map
// of the worlds (world/shore.ts). It is one calm dark sheet, like the water round the map, and
// it has no swells: those are the magnons of the Restless Coast (terrain/materials/sea.ts).
//
// The sheet lies behind all of the land. The land has its beach, its foam and its shallows
// itself (terrain/landRows.ts). What moves are a few small lights on the water, each in its own
// place of the sea.

const TILE_PX = TILE_SCALE * LANE_PX;

export interface SeaTones {
  // The water at one's feet, and the lights on it. Toward the skyline it goes into the air, or
  // into the light of its own sky where the air is no light to see water by.
  water: number;
  light: number;
  sky?: number;
  // Where across the frame the sun or the moon stands, under which the lights are the most.
  sun?: number;
}
const DAY: Record<number, SeaTones> = { 1: { water: 0x0f4470, light: 0xdff4ff, sun: 0.79 }, 10: { water: 0x0b1340, light: 0x8f9cff } };
const OWN: Record<number, SeaTones> = { 1: { water: 0x112070, light: 0xcfdcff, sky: 0x4656c4, sun: 0.77 }, 10: { water: 0x211f78, light: 0xe6e2ff } };
const MORNING: SeaTones = { water: 0x3474c0, light: 0xffffff, sun: 0.77 };
export const seaTones = (world: number, light: 'own' | 'morning' | 'lab' | null): SeaTones => (light === 'morning' ? MORNING : (light ? OWN : DAY)[world]);

// How much of the air lies over what stands on the water or is in it, so many tiles ahead. It is
// the one of the ground as far as the shore is seen, and grows slowly after that, since the air
// over the sea is clear.
const CLEAR_FROM = 13;
export function seaAir(ahead: number): number {
  const shore = groundFog(Math.max(0, Math.min(CLEAR_FROM, ahead)) / DRAW_DISTANCE_TILES);
  return ahead <= CLEAR_FROM ? shore : 1 - (1 - shore) * Math.exp(-(ahead - CLEAR_FROM) / 95);
}

// A point over the level of the road, or under it: the sea lies `drop` under.
const spot = { x: 0, y: 0, scale: 1 };
export function seaPoint(lane: number, ahead: number, height: number): { x: number; y: number; scale: number } {
  projectInto(spot, lane, Math.max(-3, ahead));
  spot.y += (eyeInView() - height) * TILE_PX * spot.scale;
  return spot;
}

// The light of the sun or the moon on the water: how strong it is, where it ends on the
// screen, and how it falls off to both sides of its middle.
const GLEAM = 0.34;
const GLEAM_FOOT = 400;
const GLEAM_SIDES = [[-150, 0], [-95, 0.2], [-48, 0.68], [0, 1], [48, 0.68], [95, 0.2], [150, 0]];

// The sheet, in bands that end at these distances.
const BANDS = [-2, 0, 2, 4, 7, 11, 16, 24, 36, 56, 90, 150, 300];

// The lights on it. They stand on two lattices, a fine one near by and a coarse one far off,
// and each comes and goes at its own time.
interface Lattice {
  // How far ahead its lights are seen, and the rows from the coast that it covers.
  from: number;
  to: number;
  rows: number;
  wide: number;
  deep: number;
  half: number;
  share: number;
}
const LATTICES: Lattice[] = [
  { from: -1, to: 16, rows: 14, wide: 1.5, deep: 0.9, half: 0.34, share: 0.5 },
  { from: 15, to: 76, rows: 64, wide: 7, deep: 5, half: 1.6, share: 0.45 },
];
const LIGHTS_SIDE = 30;
const TWINKLE_MS = 2600;
interface Glint {
  x: number;
  y: number;
  half: number;
  roll: number;
  from: number;
  to: number;
}
function glintsOf(coast: CoastLine, cols: number): Glint[] {
  const rand = seededRandom(3);
  const made: Glint[] = [];
  for (const { from, to, rows, wide, deep, half, share } of LATTICES) {
    const [top, foot] = coast.north ? [coast.to - rows, coast.to] : [coast.from, coast.to + 4];
    // The far ones are for the sea that goes to the horizon.
    if (from > 0 && !coast.north) continue;
    const side = from > 0 ? 3 * LIGHTS_SIDE : LIGHTS_SIDE;
    for (let y = top; y < foot; y += deep) {
      for (let x = -side; x < cols + side; x += wide) {
        const roll = rand();
        const at = { x: x + wide * rand(), y: y + deep * rand() };
        if (roll < share && coast.at(at.x, at.y) < -1.2) made.push({ ...at, half: half * (0.6 + roll), roll, from, to });
      }
    }
  }
  return made;
}

// Whether the sea is in the frame, behind the land.
export function seaInSight({ plan: { coast }, overlook, camY }: TerrainView): boolean {
  return coast !== null && (coast.north ? overlook !== null : coast.from < camY + 3);
}
// The upper edge of the sheet on the screen: the horizon, or where the land that lies north
// of it begins.
export function seaTop({ plan: { coast }, biome, camY }: TerrainView): number {
  return coast!.north ? HORIZON_Y : seaPoint(0, camY - coast!.from + 1, -dropOf(biome.wallTheme)).y;
}

// How far ahead the end of the land is where the sea behind it is all in the air, and where it is
// clear, in tiles. The last of the land is built at COUNTRY_TILES, and nobody sees it come.
const OPENS = [84, 68];

export class Sea {
  // The sheet with its lights, in one object: on a phone each further one costs more than all
  // of its triangles.
  private readonly water: Phaser.GameObjects.Graphics;
  private glints?: Glint[];
  // How much of it one sees through the air over the land before it.
  private open = 1;

  // `air` is the colour of the air on the skyline. What rises from the sea goes between the
  // water and the land, so this is made before both.
  // It is drawn by the program of its neighbours (art/airPipeline.ts), since a change of the
  // program costs more than the sheet: the sea behind the map has the picture of what rises from
  // it over it, and the one of the first shore comes after the landmarks of the horizon.
  constructor(scene: Phaser.Scene, private readonly tones: SeaTones, { north }: Coast) {
    this.water = addFastGraphics(scene);
    inAir(this.water, !north);
  }

  follow(view: TerrainView, air: number) {
    const seen = seaInSight(view);
    this.water.setVisible(seen);
    if (!seen) return;
    const { coast, farEdgeRow } = view.plan;
    this.open = coast!.north ? smoothstep(Math.min(1, Math.max(0, (OPENS[0] - view.camY + farEdgeRow) / (OPENS[0] - OPENS[1])))) : 1;
    this.water.clear();
    this.paintSheet(view, air);
    this.paintLights(view, air);
  }

  private paintSheet(view: TerrainView, air: number) {
    const { water: g } = this;
    const { water } = this.tones;
    if (view.plan.coast!.north) drawSeaMist(g, air);
    const far = this.tones.sky ?? air;
    const level = -dropOf(view.biome.wallTheme);
    const top = seaTop(view);
    const wide = frame.x1 - frame.x0;
    // The sheet begins where the water does, some rows before the last of the coast. Far off it
    // begins with the coast, since the land there is built little by little.
    const { coast } = view.plan;
    const from = view.camY - coast!.to;
    const begins = coast!.north ? from + (from > KEPT_TILES ? 0 : 7) : -3;
    const colorAt = (ahead: number) => blend(water, far, 1 - this.open * (1 - seaAir(ahead)));
    let [y0, c0] = [begins > 0 ? seaPoint(0, begins, level).y : CANVAS_H + 200, begins > 0 ? colorAt(begins) : water];
    const band = (y: number, c: number) => {
      if (y < CANVAS_H && y < y0) {
        g.fillGradientStyle(c, c, c0, c0, 1).fillRect(frame.x0, y, wide, y0 - y);
        this.paintGleam(y, y0, top);
      }
      [y0, c0] = [y, c];
    };
    for (const ahead of BANDS) {
      if (ahead <= begins) continue;
      band(Math.max(top, seaPoint(0, ahead, level).y), colorAt(ahead));
      if (y0 <= top) return;
    }
    band(top, far);
  }

  // The part of that light between two heights of the screen. It is the strongest in the middle
  // of its way, and goes out at the far edge of the water.
  private paintGleam(y: number, y0: number, top: number) {
    const { water: g, tones } = this;
    if (tones.sun === undefined || y > GLEAM_FOOT) return;
    const at = (height: number) => this.open * GLEAM * Math.sin(Math.PI * Math.min(1, Math.max(0, (height - top) / (GLEAM_FOOT - top)))) ** 1.5;
    const [far, near] = [at(y), at(y0)];
    const middle = tones.sun * CANVAS_W;
    for (let i = 1; i < GLEAM_SIDES.length; i++) {
      const [[x0, a0], [x1, a1]] = [GLEAM_SIDES[i - 1], GLEAM_SIDES[i]];
      g.fillGradientStyle(tones.light, tones.light, tones.light, tones.light, far * a0, far * a1, near * a0, near * a1).fillRect(middle + x0, y, x1 - x0, y0 - y);
    }
  }

  private paintLights(view: TerrainView, air: number) {
    const { water: g, tones } = this;
    const { camX, camY, now } = view;
    const level = -dropOf(view.biome.wallTheme);
    this.glints ??= glintsOf(view.plan.coast!, view.plan.tiles[0].length);
    for (const { x, y, half, roll, from, to } of this.glints) {
      const ahead = camY - y;
      if (ahead < from || ahead > to) continue;
      const shine = Math.sin(now / TWINKLE_MS + 40 * roll);
      if (shine <= 0) continue;
      const { x: px, y: py, scale } = seaPoint(x - camX, ahead, level);
      const w = half * TILE_PX * scale;
      if (py > CANVAS_H || px + w < frame.x0 || px - w > frame.x1) continue;
      const h = Math.max(0.35, 0.05 * w);
      const near = Math.min(1, (to - ahead) / (0.25 * to), (ahead - from) / (from < 0 ? 1 : 3));
      const under = tones.sun === undefined ? 0 : Math.exp(-(((px - tones.sun * CANVAS_W) / 95) ** 2));
      g.fillStyle(blend(tones.light, air, seaAir(ahead) * (1 - under)), (0.45 + 0.5 * under) * shine * near * this.open);
      g.fillTriangle(px - w, py, px + w, py, px + 0.2 * w, py - h);
      g.fillTriangle(px - w, py, px + w, py, px - 0.1 * w, py + h);
    }
  }
}
