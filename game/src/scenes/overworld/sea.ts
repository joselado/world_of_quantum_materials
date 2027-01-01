import Phaser from 'phaser';
import { blend } from '../../art/colors';
import { addFastGraphics } from '../../art/fastGraphics';
import { CANVAS_H, HORIZON_Y, LANE_PX } from '../../art/perspective';
import { DRAW_DISTANCE_TILES, TILE_SCALE, frame, laneClipAt, projectInto } from './projection';
import { drawSeaMist } from './sky';
import { groundFog } from './terrain/color';
import { dropOf } from './terrain/landRows';
import { eyeInView } from './terrain/relief';
import type { TerrainView } from './terrain/types';

// The sea around the country, at the shore where one wakes up and at the one behind the map
// of the worlds (world/shore.ts). It is one calm dark sheet, like the water round the map, and
// it has no swells: those are the magnons of the Restless Coast (terrain/materials/sea.ts).
//
// The sheet lies behind all of the land and is painted when the camera moves. The land has
// its beach, its foam and its shallows itself (terrain/landRows.ts). What moves are a few
// small lights on the water, each in its own place of the sea.

const TILE_PX = TILE_SCALE * LANE_PX;

export interface SeaTones {
  // The water at one's feet, and the lights on it. Toward the skyline it goes into the air.
  water: number;
  light: number;
}
const DAY: Record<number, SeaTones> = { 1: { water: 0x0f4470, light: 0xbfe9ff }, 10: { water: 0x0b1340, light: 0x8f9cff } };
const OWN: Record<number, SeaTones> = { 1: { water: 0x060a3a, light: 0x7f9cff }, 10: { water: 0x211f78, light: 0xe6e2ff } };
const MORNING: SeaTones = { water: 0x3474c0, light: 0xffffff };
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

// The sheet, in bands that end at these distances.
const BANDS = [-2, 0, 2, 4, 7, 11, 16, 24, 36, 56, 90, 150, 300];

// The lights on it. They stand on two lattices, a fine one near by and a coarse one far off,
// and each comes and goes at its own time.
interface Lattice {
  from: number;
  to: number;
  wide: number;
  deep: number;
  half: number;
  share: number;
}
const LATTICES: Lattice[] = [
  { from: -1, to: 15, wide: 2.4, deep: 1.5, half: 0.3, share: 0.4 },
  { from: 15, to: 76, wide: 9, deep: 5.5, half: 1.7, share: 0.5 },
];
const TWINKLE_MS = 2600;
function hash(a: number, b: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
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

export class Sea {
  private readonly sheet: Phaser.GameObjects.Graphics;
  private readonly lights: Phaser.GameObjects.Graphics;
  private drawnAt = '';

  // `air` is the colour of the air on the skyline. What rises from the sea goes between the
  // sheet and the land, so this is made before both.
  constructor(scene: Phaser.Scene, private readonly tones: SeaTones) {
    this.sheet = scene.add.graphics();
    this.lights = addFastGraphics(scene);
  }

  follow(view: TerrainView, air: number, stoop = 0) {
    const { sheet, lights } = this;
    const seen = seaInSight(view);
    sheet.setVisible(seen);
    lights.setVisible(seen);
    if (!seen) return;
    const at = `${view.camX},${view.camY},${stoop},${air}`;
    if (at !== this.drawnAt) {
      this.drawnAt = at;
      sheet.clear();
      this.paintSheet(view, air);
    }
    lights.clear();
    this.paintLights(view, air);
  }

  private paintSheet(view: TerrainView, air: number) {
    const { sheet: g } = this;
    const { water } = this.tones;
    const level = -dropOf(view.biome.wallTheme);
    const top = seaTop(view);
    if (view.plan.coast!.north) drawSeaMist(g, air);
    const wide = frame.x1 - frame.x0;
    // The sheet begins where the water does, some rows before the last of the coast.
    const { coast } = view.plan;
    const begins = coast!.north ? view.camY - coast!.to + 7 : -3;
    let [y0, c0] = [begins > 0 ? seaPoint(0, begins, level).y : CANVAS_H + 200, blend(water, air, begins > 0 ? seaAir(begins) : 0)];
    for (const ahead of BANDS) {
      if (ahead <= begins) continue;
      const y = Math.max(top, seaPoint(0, ahead, level).y);
      const c = blend(water, air, seaAir(ahead));
      if (y < CANVAS_H && y < y0) g.fillGradientStyle(c, c, c0, c0, 1).fillRect(frame.x0, y, wide, y0 - y);
      [y0, c0] = [y, c];
      if (y <= top) return;
    }
    g.fillGradientStyle(air, air, c0, c0, 1).fillRect(frame.x0, top, wide, y0 - top);
  }

  private paintLights(view: TerrainView, air: number) {
    const { lights: g } = this;
    const { camX, camY, now } = view;
    const coast = view.plan.coast!;
    const level = -dropOf(view.biome.wallTheme);
    for (const { from, to, wide, deep, half, share } of LATTICES) {
      for (let j = Math.floor((camY - to) / deep); j * deep < camY - from; j++) {
        const clip = laneClipAt(Math.max(0, camY - j * deep)) + half;
        for (let i = Math.floor((camX - clip) / wide); i * wide < camX + clip; i++) {
          const roll = hash(i, j);
          if (roll > share) continue;
          const shine = Math.sin(now / TWINKLE_MS + 40 * roll);
          if (shine <= 0) continue;
          const [x, y] = [(i + hash(j, i)) * wide, (j + hash(i + 7, j)) * deep];
          const ahead = camY - y;
          if (ahead < from || ahead > to || coast.at(x, y) > -1.2) continue;
          // Out of the frame, or behind the eye.
          const p = seaPoint(x - camX, ahead, level);
          if (p.y > CANVAS_H) continue;
          const w = half * TILE_PX * p.scale * (0.6 + roll);
          const h = Math.max(0.35, 0.05 * w);
          const { x: px, y: py } = p;
          const near = Math.min(1, (to - ahead) / (0.25 * to), (ahead - from) / (from < 0 ? 1 : 3));
          g.fillStyle(blend(this.tones.light, air, seaAir(ahead)), 0.5 * shine * near);
          g.fillTriangle(px - w, py, px + w, py, px + 0.2 * w, py - h);
          g.fillTriangle(px - w, py, px + w, py, px - 0.1 * w, py + h);
        }
      }
    }
  }
}
