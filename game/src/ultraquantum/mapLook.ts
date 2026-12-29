import { WORLD_POSITIONS, rgb, type CountryLook, type Rgb } from '../art/qumatuomiPaint';
import { landRamp } from './look';

// The country of the map (art/qumatuomiMap.ts) on the ultraquantum road: the same land in
// the light of its ten worlds, from the violet night of World 1 to the snow of World 10.
// Every world sends out one soft wave, and the ground is brighter where they meet in step.

const WAVE = 7.5;
const DEPTH = 0.24;
const REACH = 46;
const SOURCES = Object.values(WORLD_POSITIONS);

function shine(x: number, y: number): number {
  let [re, im, all] = [0, 0, 0];
  for (const p of SOURCES) {
    const d = Math.hypot(x - p.x, y - p.y);
    const a = Math.exp(-d / REACH);
    re += a * Math.cos((2 * Math.PI * d) / WAVE);
    im += a * Math.sin((2 * Math.PI * d) / WAVE);
    all += a * a;
  }
  // The intensity of the waves, one on average.
  const light = (re * re + im * im) / all;
  return 1 + DEPTH * (Math.min(2.2, light) - 0.9);
}

let look: CountryLook | null = null;
export function quantumMap(): CountryLook {
  if (look) return look;
  const ramps = Array.from({ length: 11 }, (_, world) => landRamp(Math.max(1, world)));
  const land = (world: number, r: number, g: number, b: number): Rgb => {
    const { key, ramp } = ramps[world];
    const at = key[0] * r + key[1] * g + key[2] * b + 255 * key[3];
    return ramp[Math.round(Math.min(255, Math.max(0, at)))];
  };
  const WATER = [0x3f6cf0, 0x3f6cf0, 0x5a78f6, 0x5f94ff, 0x66b0ff, 0x7cd2ff, 0x86c8ff, 0x9ab8ff, 0xa6b4ff, 0xe08cf6, 0x8f86f0].map(rgb);
  look = {
    name: 'ultraquantum',
    land,
    shine,
    water: (world) => WATER[world],
    mist: [rgb(0x1a1c52), rgb(0x3c3f8c)],
    shore: 'rgba(214,240,255,0.75)',
    coast: '#1b1a5c',
    road: 0xffffff,
    ring: 0x2a1f7a,
    marker: (world) => (world < 9 ? 0xe9e4ff : 0xffffff),
  };
  return look;
}
