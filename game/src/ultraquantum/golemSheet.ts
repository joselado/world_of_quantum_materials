import Phaser from 'phaser';
import { addCanvasTexture } from '../art/paintedTexture';
import { cutGolem, paintGrainOf } from '../art/golem/cut';
import { golemLook, SUBSTANCES, type GolemSubstance } from '../art/golem/looks';
import { WORLD_COLOR } from './worldColor';

// The golems of Worlds 1 to 9 for the last morning (ending.ts), small, whole and standing
// still, on one texture. They are cut and painted by what paints the golems of the worlds
// (art/golem/), one step in a frame, while the answer is told. Each has the colour of its
// world as the player knows it.
const SUBSTANCE: Record<number, GolemSubstance> = {
  1: SUBSTANCES.silicon,
  2: SUBSTANCES.silica,
  3: SUBSTANCES.bismuthTelluride,
  4: SUBSTANCES.magneticLayers,
  5: SUBSTANCES.cuprate,
  6: SUBSTANCES.iron,
  7: SUBSTANCES.herbertsmithite,
  8: SUBSTANCES.rutheniumChloride,
  9: SUBSTANCES.defective,
};

export const SHEET = 'last-golems';
// Texels to the unit of a golem, and its cell in units, with where its middle lies.
const TEXELS = 60;
const CELL = { w: 2.7, h: 2.7, cx: 1.35, cy: 1.52 };
// How tall a golem of scale 1 stands, in pixels, and its origin in its cell.
export const GOLEM_H = 2.24 * TEXELS;
export const GOLEM_ORIGIN = { x: CELL.cx / CELL.w, y: CELL.cy / CELL.h };

export const bodyFrame = (world: number) => `body${world}`;

const RIM = { color: 0xf4efff, from: 'above' as const };

let steps: (() => void)[] | null = null;

// Paints on, for about `ms` of this frame; true once the texture stands.
export function paintGolemSheet(textures: Phaser.Textures.TextureManager, ms = 4): boolean {
  if (textures.exists(SHEET)) return true;
  steps ??= draft(textures);
  const until = performance.now() + ms;
  while (steps.length && performance.now() < until) steps.shift()!();
  if (steps.length) return false;
  steps = null;
  return textures.exists(SHEET);
}

function draft(textures: Phaser.Textures.TextureManager): (() => void)[] {
  const [w, h] = [Math.ceil(CELL.w * TEXELS), Math.ceil(CELL.h * TEXELS)];
  const canvas = document.createElement('canvas');
  // Powers of two, for the smaller copies of it that a small golem is drawn from.
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const cells = new Map<string, { x: number; y: number; w: number; h: number }>();
  // What one golem takes. It is cut when its turn comes, since nine cuts are a long frame.
  const golem = (world: number) => {
    const i = world - 1;
    const cell = { x: (i % 6) * (w + 4) + 2, y: Math.floor(i / 6) * (h + 4) + 2, w, h };
    cells.set(bodyFrame(world), cell);
    const substance = SUBSTANCE[world];
    const look = golemLook(WORLD_COLOR[world], { ...substance, ...(substance.accentMix ? { accentMix: substance.accentMix * 0.5 } : {}), fan: false }, RIM);
    return cutGolem(look).pieces.map((piece) => () => {
      ctx.save();
      ctx.translate(cell.x + (CELL.cx + piece.x) * TEXELS, cell.y + (CELL.cy + piece.y) * TEXELS);
      piece.grains.forEach((_, g) => paintGrainOf(ctx, piece, g, look, TEXELS));
      ctx.restore();
      ctx.getImageData(cell.x, cell.y, 1, 1);
    });
  };
  const all: (() => void)[] = [];
  for (let world = 1; world <= 9; world++) all.push(() => all.unshift(...golem(world)));
  all.push(() => {
    const texture = addCanvasTexture(textures, SHEET, canvas, true);
    for (const [name, c] of cells) texture.add(name, 0, c.x, c.y, c.w, c.h);
  });
  return all;
}

export function dropGolemSheet(textures: Phaser.Textures.TextureManager) {
  if (textures.exists(SHEET)) textures.remove(SHEET);
}
