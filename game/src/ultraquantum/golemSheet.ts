import Phaser from 'phaser';
import { addCanvasTexture } from '../art/paintedTexture';
import { cutGolem, paintEdgeLight, paintGrainOf, type CutPiece } from '../art/golem/cut';
import { golemLook, SUBSTANCES, type GolemSubstance } from '../art/golem/looks';

// The ten golems that the giants of the last fight are built of (giant.ts), small,
// whole and standing still, on one texture: ten bodies, the light of each, and each with its light on. They
// are cut and painted by what paints the golems of the worlds (art/golem/), one
// step in a frame, while the fight before them goes on.
//
// Each has the colour of its world as the player knows it, and not of its
// material: in the third giant they lie as the worlds do on the map.
export const WORLD_COLOR: Record<number, number> = {
  1: 0xf0cd5c,
  2: 0x9cc24e,
  3: 0x46b9b4,
  4: 0x5f73e8,
  5: 0xa9e6f7,
  6: 0x35d992,
  7: 0xea7350,
  8: 0xc88bee,
  9: 0xff7d2e,
  10: 0xe9e0ff,
};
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
  10: SUBSTANCES.adapted,
};

export const SHEET = 'last-golems';
// Texels to the unit of a golem, and its cell in units, with where its middle lies.
const TEXELS = 60;
const CELL = { w: 2.7, h: 2.7, cx: 1.35, cy: 1.52 };
// How tall a golem of scale 1 stands, in pixels, and its origin in its cell.
export const GOLEM_H = 2.24 * TEXELS;
export const GOLEM_ORIGIN = { x: CELL.cx / CELL.w, y: CELL.cy / CELL.h };
const LIGHT_SHRINK = 2;
const LIT = 0xffffff;

export const bodyFrame = (world: number) => `body${world}`;
export const lightFrame = (world: number) => `light${world}`;
export const litFrame = (world: number) => `lit${world}`;
export const LIGHT_SCALE = LIGHT_SHRINK;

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
  canvas.height = 1024;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const cells = new Map<string, { x: number; y: number; w: number; h: number }>();
  // What one golem takes. It is cut when its turn comes, since ten cuts are a long frame.
  const golem = (world: number) => {
    const out: (() => void)[] = [];
    const i = world - 1;
    const body = { x: (i % 6) * (w + 4) + 2, y: Math.floor(i / 6) * (h + 4) + 2, w, h };
    const j = world - 1;
    const light = { x: 4 * (w + 4) + 2 + (j % 4) * (w / 2 + 4), y: h + 6 + Math.floor(j / 4) * (h / 2 + 2), w: w / LIGHT_SHRINK, h: h / LIGHT_SHRINK };
    cells.set(bodyFrame(world), body);
    // Under the third row of the lights.
    const lit = { ...body, y: body.y + Math.ceil(2.5 * h) + 14 };
    cells.set(lightFrame(world), light);
    cells.set(litFrame(world), lit);
    const look = golemLook(WORLD_COLOR[world], { ...SUBSTANCE[world], ...(SUBSTANCE[world].accentMix ? { accentMix: SUBSTANCE[world].accentMix! * 0.5 } : {}), fan: false }, RIM);
    const { pieces } = cutGolem(look);
    const within = (cell: typeof body, piece: CutPiece, texels: number, paint: () => void) => () => {
      ctx.save();
      ctx.translate(cell.x + (CELL.cx + piece.x) * texels, cell.y + (CELL.cy + piece.y) * texels);
      paint();
      ctx.restore();
      ctx.getImageData(cell.x, cell.y, 1, 1);
    };
    for (const piece of pieces) out.push(within(body, piece, TEXELS, () => piece.grains.forEach((_, g) => paintGrainOf(ctx, piece, g, look, TEXELS))));
    // The light is cut out of what lies around it, so each piece has a sheet of its own.
    for (const piece of pieces) {
      out.push(
        within(light, piece, TEXELS / LIGHT_SHRINK, () => {
          const own = document.createElement('canvas');
          const texels = TEXELS / LIGHT_SHRINK;
          own.width = Math.ceil(piece.w * texels) + 2;
          own.height = Math.ceil(piece.h * texels) + 2;
          paintEdgeLight(own.getContext('2d')!, piece, LIT, texels);
          ctx.globalCompositeOperation = 'lighter';
          ctx.drawImage(own, 0, 0);
        })
      );
    }
    // The light in the colour of the world over the body, as the renderer adds them.
    out.push(() => {
      const own = document.createElement('canvas');
      [own.width, own.height] = [Math.ceil(light.w), Math.ceil(light.h)];
      const tinted = own.getContext('2d')!;
      tinted.drawImage(canvas, light.x, light.y, light.w, light.h, 0, 0, light.w, light.h);
      tinted.globalCompositeOperation = 'source-in';
      tinted.fillStyle = `#${WORLD_COLOR[world].toString(16).padStart(6, '0')}`;
      tinted.fillRect(0, 0, own.width, own.height);
      ctx.save();
      ctx.drawImage(canvas, body.x, body.y, w, h, lit.x, lit.y, w, h);
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(own, 0, 0, light.w, light.h, lit.x, lit.y, w, h);
      ctx.restore();
    });
    return out;
  };
  const all: (() => void)[] = [];
  for (let world = 1; world <= 10; world++) all.push(() => all.unshift(...golem(world)));
  all.push(() => {
    const texture = addCanvasTexture(textures, SHEET, canvas, true);
    for (const [name, c] of cells) texture.add(name, 0, c.x, c.y, c.w, c.h);
  });
  return all;
}

export function dropGolemSheet(textures: Phaser.Textures.TextureManager) {
  if (textures.exists(SHEET)) textures.remove(SHEET);
}
