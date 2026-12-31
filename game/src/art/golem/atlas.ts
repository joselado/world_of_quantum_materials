import Phaser from 'phaser';
import { getBiome } from '../biomes';
import { displayScale, repaintWhenSharper } from '../displayScale';
import { addCanvasTexture } from '../paintedTexture';
import { getRival, RIVAL_9_TYPES, WORLD_RIVALS } from '../../data/materials';
import type { CrystalVariant } from '../../data/types';
import { AURA_BOX, AURA_DARK, AURA_DARK_LAYERS, AURA_LIGHT, auraLightLayers, paintAuraNetwork, paintAuraStrand, paintLightThreads } from './aura';
import { LINKS } from './body';
import { channels, cutGolem, paintEdgeLight, paintNetworkLight, paintGrainOf, rng, type CutPiece } from './cut';
import { golemLook, plainSubstance, SUBSTANCES, type GolemLook, type GolemSubstance } from './looks';

// One golem's pictures on one texture: every piece of the body, the light on
// every piece, the field that holds them, the shadow under it and the small
// things adrift around it. They are painted when a golem is first shown, and
// the last few atlases are kept, so a rival is painted once and is the same
// picture on the map, on the gate panel and in the battle.
//
// The canvas is the texture's source, so a lost WebGL context gets it back
// like any loaded image.

// Texels per unit of size at a display scale of 1, for a golem of any size it
// is shown at (64 in battle, 123 on the map and shrunk by the distance), and
// the most a large display is given.
const TEXELS = 110;
const MAX_TEXELS = 220;
// The field is a blur, so it is painted this much smaller than the body.
const AURA_SHRINK = 4;
const STRANDS_SHRINK = 1.5;
export const LIGHT_SHRINK = 2;
const KEPT = 4;

export interface GolemPiece {
  name: string;
  // Its middle, in units from the golem's centre.
  x: number;
  y: number;
}
export interface GolemAtlas {
  key: string;
  // Units of size per pixel of an image of the body.
  unit: number;
  look: GolemLook;
  // Back to front. A piece's light is the frame of its name and '-light', at LIGHT_SHRINK.
  pieces: GolemPiece[];
  splinters: GolemPiece[];
}
interface Entry extends GolemAtlas {
  users: number;
  used: number;
}
// An atlas on its way: what is still to be painted, and what hands it over.
interface Draft {
  steps: (() => void)[];
  finish: () => GolemAtlas;
}

const kept = new Map<string, Entry>();
const drafts = new Map<string, Draft>();
let clock = 0;

// Which material a colour belongs to. A rival's colour is its own and no wild
// crystal's (data/materials.ts), so it says which substance the body is made
// of and which world's light it stands in; any other colour is a form The
// Adapted has taken: half that compound, half its own dark stone.
const OF_WORLD: Record<number, GolemSubstance> = {
  1: SUBSTANCES.silicon,
  2: SUBSTANCES.silica,
  3: SUBSTANCES.bismuthTelluride,
  4: SUBSTANCES.magneticLayers,
  5: SUBSTANCES.cuprate,
  6: SUBSTANCES.iron,
  7: SUBSTANCES.herbertsmithite,
  8: SUBSTANCES.rutheniumChloride,
};
function lookOf(color: number, variant: CrystalVariant, learned?: number): GolemLook {
  for (const [world, substance] of Object.entries(OF_WORLD)) {
    if (WORLD_RIVALS[Number(world)]?.color === color) return golemLook(color, substance, getBiome(Number(world)).rim);
  }
  const rolled = RIVAL_9_TYPES.some((type) => getRival(9, type)?.color === color);
  if (rolled) return golemLook(color, { ...plainSubstance(variant), ...SUBSTANCES.defective }, getBiome(9).rim);
  // A form it takes is that compound with the same dark in it.
  const form = WORLD_RIVALS[10]?.color === color ? {} : { ...plainSubstance(variant), accentMix: 0.4, networkStrength: 0.5 };
  return golemLook(color, { ...SUBSTANCES.adapted, ...form, network: learned }, getBiome(10).rim);
}

// The atlas of a golem of this colour, held until `owner` is destroyed.
// `learned` is the colour of what The Adapted is a model of: the player's. `light` is that of
// the light which holds a golem of the Ultraquantum edition together (golem/aura.ts).
export function golemAtlas(owner: Phaser.GameObjects.GameObject, color: number, variant: CrystalVariant, learned?: number, light?: number): GolemAtlas {
  const { textures } = owner.scene;
  let entry = made(textures, color, variant, learned, light);
  const first = entry;
  entry.users++;
  owner.once(Phaser.GameObjects.Events.DESTROY, () => entry.users--);
  // A frame has the same name and the same nominal size at every scale, so
  // the standing figure takes the finer pictures without its motion noticing.
  repaintWhenSharper(owner, () => {
    const finer = made(textures, color, variant, learned, light);
    if (finer === entry) return;
    const swap = (o: Phaser.GameObjects.GameObject) => {
      if (o instanceof Phaser.GameObjects.Container) o.list.forEach(swap);
      else if (o instanceof Phaser.GameObjects.Image && o.texture.key === entry.key) o.setTexture(finer.key, o.frame.name);
    };
    swap(owner);
    entry.users--;
    finer.users++;
    entry = finer;
    letGo(textures);
  });
  letGo(textures);
  return first;
}

// Has a golem painted before it is needed, a little in every frame, for at most
// about `ms` of it. The answer says whether all of it is painted.
export function paintAhead(scene: Phaser.Scene, color: number, variant: CrystalVariant, learned: number | undefined, light: number | undefined, ms: number): () => boolean {
  const { key, texels } = nameOf(color, variant, learned, light);
  if (scene.textures.exists(key)) return () => true;
  const draft = drafts.get(key) ?? draftAtlas(scene.textures, key, lookOf(color, variant, learned), texels, light);
  drafts.set(key, draft);
  // A draft is kept over a fight on the way, and gives way to newer ones.
  for (const old of [...drafts.keys()].slice(0, -2)) drafts.delete(old);
  const paint = () => {
    const until = performance.now() + ms;
    while (draft.steps.length && performance.now() < until) draft.steps.shift()!();
    if (!draft.steps.length) scene.events.off(Phaser.Scenes.Events.UPDATE, paint);
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, paint);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.UPDATE, paint));
  return () => !draft.steps.length;
}

function nameOf(color: number, variant: CrystalVariant, learned?: number, light?: number) {
  const texels = Math.min(MAX_TEXELS, TEXELS * Math.max(1, displayScale()));
  return { texels, key: `golem-${color.toString(16)}-${variant}-${learned?.toString(16) ?? ''}-${light?.toString(16) ?? ''}-${Math.round(texels)}` };
}

function made(textures: Phaser.Textures.TextureManager, color: number, variant: CrystalVariant, learned?: number, light?: number): Entry {
  const { key, texels } = nameOf(color, variant, learned, light);
  let entry = textures.exists(key) ? kept.get(key) : undefined;
  if (!entry) {
    // Whatever is left to do of it is done now.
    const draft = drafts.get(key) ?? draftAtlas(textures, key, lookOf(color, variant, learned), texels, light);
    drafts.delete(key);
    while (draft.steps.length) draft.steps.shift()!();
    entry = { ...draft.finish(), users: 0, used: 0 };
    kept.set(key, entry);
  }
  entry.used = ++clock;
  return entry;
}

// Of the atlases that nothing shows, the last few stay.
function letGo(textures: Phaser.Textures.TextureManager) {
  const idle = [...kept.values()].filter((e) => e.users === 0).sort((a, b) => b.used - a.used);
  for (const { key } of idle.slice(KEPT)) {
    kept.delete(key);
    if (textures.exists(key)) textures.remove(key);
  }
}

// The frames that are not pieces of the body, in units: the shadow it pools
// on the ground, a wisp of the dark field and a mote of its light.
export const SHADOW = { w: 2, h: 0.4 };
export const WISP = 0.7;
const MOTE = 0.12;
export const STRAND_FRAMES = 2;
// The figure at the size of an icon, near the size it is shown at, so that it
// is shrunk once and well.
export const ICON_W = 2.3;
const ICON_H = 2.4;
const ICON_TOP = 1.32;
export const ICON_CENTER_Y = ICON_TOP / ICON_H;
const ICON_SHRINK = 6;

const GAP = 2;
const SHEET_W = 5;

function draftAtlas(textures: Phaser.Textures.TextureManager, key: string, look: GolemLook, texels: number, light?: number): Draft {
  const { pieces, splinters } = cutGolem(look);
  const held = light ?? AURA_LIGHT;
  const cells = new Map<string, { x: number; y: number; w: number; h: number }>();
  const px = (u: number) => Math.max(2, Math.ceil(u * texels));

  // Everything laid out in rows, the tallest first.
  const wanted: [string, number, number][] = [
    ...[...pieces, ...splinters].map((p): [string, number, number] => [p.name, p.w, p.h]),
    ...pieces.map((p): [string, number, number] => [`${p.name}-light`, p.w / LIGHT_SHRINK, p.h / LIGHT_SHRINK]),
    ['aura', AURA_BOX.w / AURA_SHRINK, AURA_BOX.h / AURA_SHRINK],
    ...Array.from({ length: STRAND_FRAMES }, (_, i): [string, number, number] => [`strands${i}`, AURA_BOX.w / STRANDS_SHRINK, AURA_BOX.h / STRANDS_SHRINK]),
    ['shadow', SHADOW.w, SHADOW.h],
    ['wisp', WISP / 2, WISP / 2],
    ['mote', MOTE, MOTE],
    ['icon', ICON_W / ICON_SHRINK, ICON_H / ICON_SHRINK],
  ];
  const width = px(SHEET_W);
  let [x, y, row] = [GAP, GAP, 0];
  for (const [name, w, h] of wanted.sort((a, b) => b[2] - a[2])) {
    if (x + px(w) + GAP > width) [x, y, row] = [GAP, y + row + GAP, 0];
    cells.set(name, { x, y, w: px(w), h: px(h) });
    x += px(w) + GAP;
    row = Math.max(row, px(h));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = y + row + GAP;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const steps: Draft['steps'] = [];
  const into = (name: string, paint: (w: number, h: number) => void) =>
    steps.push(() => {
      const cell = cells.get(name)!;
      ctx.save();
      ctx.beginPath();
      ctx.rect(cell.x, cell.y, cell.w, cell.h);
      ctx.clip();
      ctx.translate(cell.x, cell.y);
      paint(cell.w, cell.h);
      ctx.restore();
      // A canvas only notes down what is drawn on it until somebody looks at it.
      // Looked at here, or the last step would do the work of all of them.
      ctx.getImageData(cell.x, cell.y, 1, 1);
    });
  for (const p of [...pieces, ...splinters]) p.grains.forEach((_, i) => into(p.name, () => paintGrainOf(ctx, p, i, look, texels)));
  for (const p of pieces) into(`${p.name}-light`, () =>
    look.network === undefined ? paintEdgeLight(ctx, p, look.edgeLight ?? held, texels / LIGHT_SHRINK) : paintNetworkLight(ctx, p, look.network, texels / LIGHT_SHRINK, look.networkStrength ?? 1)
  );
  for (const layer of light === undefined ? AURA_DARK_LAYERS : auraLightLayers(light)) into('aura', () => layer(ctx, pieces, texels / AURA_SHRINK));
  const rand = rng(look.seed);
  for (let i = 0; i < STRAND_FRAMES; i++) {
    const { network } = look;
    if (light !== undefined) into(`strands${i}`, () => paintLightThreads(ctx, texels / STRANDS_SHRINK, i / STRAND_FRAMES, light));
    if (network !== undefined) into(`strands${i}`, () => paintAuraNetwork(ctx, texels / STRANDS_SHRINK, rand, network, !!look.fan));
    else LINKS.forEach((_, link) => into(`strands${i}`, () => paintAuraStrand(ctx, texels / STRANDS_SHRINK, rand, link, held)));
  }

  // A soft ellipse, solid to `core` of its radius.
  const soft = (cx: number, cy: number, rx: number, ry: number, color: number, alpha: number, core = 0) => {
    const rgb = `${(color >> 16) & 255},${(color >> 8) & 255},${color & 255}`;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, rx * core, 0, 0, rx);
    for (const t of [0, 0.25, 0.5, 0.75, 1]) g.addColorStop(t, `rgba(${rgb},${alpha * (1 - t) ** 1.7})`);
    ctx.fillStyle = g;
    ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
    ctx.restore();
  };
  // Wide and faint under the whole figure, dark under each foot.
  into('shadow', (w, h) => {
    soft(w / 2, h / 2, w / 2, h / 2, 0x06050c, 0.62, 0.1);
    for (const side of [-0.43, 0.43]) soft(w / 2 + side * texels, h / 2, w * 0.2, h * 0.3, 0x040308, 0.85, 0.3);
  });
  into('wisp', (w, h) => soft(w / 2, h / 2, w / 2, h / 2, light ?? AURA_DARK, 0.7));
  into('mote', (w, h) => soft(w / 2, h / 2, w / 2, h / 2, look.network ?? held, 1, 0.15));

  // The whole figure once more, as an icon. It is put together on a canvas of
  // its own, since a canvas drawn onto itself is copied whole for every piece.
  const k = 1 / ICON_SHRINK;
  const icon = document.createElement('canvas');
  icon.width = cells.get('icon')!.w;
  icon.height = cells.get('icon')!.h;
  const on = icon.getContext('2d', { willReadFrequently: true })!;
  on.imageSmoothingQuality = 'high';
  const small = (name: string, left: number, top: number, w: number, h: number, blend: GlobalCompositeOperation = 'source-over') =>
    steps.push(() => {
      const c = cells.get(name)!;
      on.globalCompositeOperation = blend;
      on.drawImage(canvas, c.x, c.y, c.w, c.h, (left + ICON_W / 2) * texels * k, (top + ICON_TOP) * texels * k, w * texels * k, h * texels * k);
    });
  small('strands0', AURA_BOX.x, AURA_BOX.y, AURA_BOX.w, AURA_BOX.h, 'lighter');
  for (const p of pieces) small(p.name, p.x, p.y, p.w, p.h);
  into('icon', () => {
    // Brightened as a whole, the darker the material the more: the row's
    // plates are near black.
    const [r, g, b] = channels(look.color);
    on.globalCompositeOperation = 'source-atop';
    on.fillStyle = `rgba(214,226,255,${Math.max(0.04, Math.min(0.38, 0.46 - (0.35 * (r + g + b)) / 480))})`;
    on.fillRect(0, 0, ICON_W * texels * k, ICON_H * texels * k);
    ctx.drawImage(icon, 0, 0);
  });

  const placed = ({ name, x: left, y: top, w, h }: CutPiece): GolemPiece => ({ name, x: left + w / 2, y: top + h / 2 });
  return {
    steps,
    finish: () => {
      const texture = addCanvasTexture(textures, key, canvas);
      // An image of a frame is as large as the frame would be at a display
      // scale of 1, however many texels it holds: the size it is laid out at
      // (width) and the size WebGL draws it at (cutWidth). Where it lies on
      // the sheet is settled by then. The Canvas renderer reads cutWidth as
      // the size on the sheet, and stays at a scale of 1, where they agree.
      const finer = texels / TEXELS;
      for (const [name, { x: left, y: top, w, h }] of cells) {
        const frame = texture.add(name, 0, left, top, w, h)!;
        frame.width = frame.cutWidth = w / finer;
        frame.height = frame.cutHeight = h / finer;
        (frame as unknown as { data: { sourceSize: { w: number; h: number } } }).data.sourceSize = { w: w / finer, h: h / finer };
      }
      return { key, unit: 1 / TEXELS, look, pieces: pieces.map(placed), splinters: splinters.map(placed) };
    },
  };
}
