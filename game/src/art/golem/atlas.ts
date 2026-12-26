import Phaser from 'phaser';
import { shade } from '../colors';
import { getBiome } from '../biomes';
import { displayScale } from '../displayScale';
import { addPaintedTexture } from '../paintedTexture';
import { getRival, RIVAL_9_TYPES, WORLD_RIVALS } from '../../data/materials';
import type { CrystalVariant } from '../../data/types';
import { ANATOMY, type PartName } from './anatomy';
import { golemLook, plainSubstance, SUBSTANCES, type GolemLook, type GolemSubstance } from './looks';
import { sculptGolem, type SculptedPart } from './sculpt';
import SculptWorker from './worker?worker&inline';
import type { SculptJob } from './worker';

// One golem's pictures on one texture: every part of the body, the light of
// every part, the ground under it and the small things that fall off it.
//
// Sculpting one at a display's full resolution takes about half a second and
// a coarse draft a fraction of that, so a worker does both and no frame waits
// for either: the draft stands up while the scene still opens, and the
// finished body takes its place. An atlas is kept while anything shows it and
// the last few are kept after that: a rival is sculpted once and is the same
// picture on the map, on the gate panel and in the battle.
//
// The canvas is the texture's source, so a lost WebGL context gets it back
// like any loaded image.

// Texels per unit of size: at a display scale of 1, for a golem of any size it
// is shown at (64 in battle, 123 on the map and shrunk by the distance); the
// most a large display is given; and a draft's.
const TEXELS = 80;
const MAX_TEXELS = 160;
const DRAFT_TEXELS = 40;
const KEPT = 4;

export interface GolemFrame {
  frame: string;
  // Where its top left corner lies from the golem's centre, in units.
  x: number;
  y: number;
}
export interface GolemAtlas {
  key: string;
  texels: number;
  look: GolemLook;
  parts: Record<PartName, { base: GolemFrame; glow: GolemFrame; pivot: [number, number] }>;
}
interface Entry extends GolemAtlas {
  color: number;
  variant: CrystalVariant;
  users: number;
  used: number;
}

const kept = new Map<string, Entry>();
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
function lookOf(color: number, variant: CrystalVariant): GolemLook {
  for (const [world, substance] of Object.entries(OF_WORLD)) {
    if (WORLD_RIVALS[Number(world)]?.color === color) return golemLook(color, substance, getBiome(Number(world)));
  }
  const rolled = RIVAL_9_TYPES.find((type) => getRival(9, type)?.color === color);
  if (rolled) {
    // Two of the eight are materials that hold a pass of their own elsewhere.
    const twin = { quantumSpinHall: SUBSTANCES.bismuthTelluride, chernInsulator: SUBSTANCES.magneticLayers }[rolled as string];
    return golemLook(color, { ...(twin ?? plainSubstance(variant)), ...SUBSTANCES.defective }, getBiome(9));
  }
  const own = WORLD_RIVALS[10]?.color === color;
  return golemLook(color, own ? SUBSTANCES.adapted : { ...SUBSTANCES.adapted, accent: SUBSTANCES.adapted.stone, stoneMix: 0.5, ...plainSubstance(variant) }, getBiome(10));
}

const finishedTexels = () => Math.min(MAX_TEXELS, TEXELS * Math.max(1, Math.ceil(displayScale() - 1e-6)));
const keyOf = (color: number, variant: CrystalVariant, texels: number) => `golem-${color.toString(16)}-${variant}-${texels}`;
const standing = (textures: Phaser.Textures.TextureManager, key: string) => (textures.exists(key) ? kept.get(key) : undefined);

// Hands `show` the atlas of a golem of this colour, held until `owner` is
// destroyed: at once if it stands, or else a draft and then the finished one,
// each when the worker has it. A golem shown no larger than a draft is content
// with that.
export function golemAtlas(
  owner: Phaser.GameObjects.GameObject,
  color: number,
  variant: CrystalVariant,
  size: number,
  show: (atlas: GolemAtlas) => void
) {
  const { textures } = owner.scene;
  const finished = standing(textures, keyOf(color, variant, finishedTexels()));
  if (finished) {
    show(hold(owner, finished));
    return;
  }
  const draft = standing(textures, keyOf(color, variant, DRAFT_TEXELS));
  if (draft) show(hold(owner, draft));
  const stages = [...(draft ? [] : [DRAFT_TEXELS]), ...(size > DRAFT_TEXELS ? [finishedTexels()] : [])];
  for (const texels of stages) {
    void made(textures, color, variant, texels).then((entry) => {
      // The owner may be gone by now.
      if (owner.scene) show(hold(owner, entry));
      letGo(textures);
    });
  }
}

// Has a golem sculpted before it is needed.
export function sculptAhead(textures: Phaser.Textures.TextureManager, color: number, variant: CrystalVariant) {
  if (standing(textures, keyOf(color, variant, finishedTexels()))) return;
  void made(textures, color, variant, DRAFT_TEXELS);
  void made(textures, color, variant, finishedTexels());
}

// The atlas, made once however many ask for it.
const coming = new Map<string, Promise<Entry>>();
function made(textures: Phaser.Textures.TextureManager, color: number, variant: CrystalVariant, texels: number): Promise<Entry> {
  const key = keyOf(color, variant, texels);
  const there = standing(textures, key);
  if (there) return Promise.resolve(there);
  const asked = coming.get(key);
  if (asked) return asked;
  const look = lookOf(color, variant);
  const job = sculptAway(look, texels).then((parts) => {
    coming.delete(key);
    const entry: Entry = { ...paintAtlas(textures, key, look, texels, parts), color, variant, users: 0, used: ++clock };
    kept.set(key, entry);
    return entry;
  });
  coming.set(key, job);
  return job;
}

// The finest atlas standing for a colour, whatever its habit.
export function standingAtlas(owner: Phaser.GameObjects.GameObject, color: number): GolemAtlas | undefined {
  const [best] = [...kept.values()]
    .filter((e) => e.color === color && owner.scene.textures.exists(e.key))
    .sort((a, b) => b.texels - a.texels);
  return best && hold(owner, best);
}

// The worker answers in the order it is asked. Where a browser gives none, or
// it breaks, the sculpting is done here.
let worker: Worker | null | undefined;
let jobs = 0;
const waiting = new Map<number, { job: SculptJob; done: (parts: SculptedPart[]) => void }>();
function sculptAway(look: GolemLook, texels: number): Promise<SculptedPart[]> {
  if (worker === undefined) {
    try {
      worker = new SculptWorker();
      worker.onmessage = ({ data }: MessageEvent<{ id: number; parts: SculptedPart[] }>) => {
        waiting.get(data.id)?.done(data.parts);
        waiting.delete(data.id);
      };
      worker.onerror = () => {
        worker = null;
        for (const { job, done } of waiting.values()) done(sculptGolem(job.look, job.texels));
        waiting.clear();
      };
    } catch {
      worker = null;
    }
  }
  if (!worker) return Promise.resolve(sculptGolem(look, texels));
  const job: SculptJob = { id: jobs++, look, texels };
  worker.postMessage(job);
  return new Promise((done) => waiting.set(job.id, { job, done }));
}

// A draft goes as soon as nothing shows it and the finished one stands; of the
// rest that nothing shows, the last few stay.
function letGo(textures: Phaser.Textures.TextureManager) {
  const drop = (entry: Entry) => {
    kept.delete(entry.key);
    if (textures.exists(entry.key)) textures.remove(entry.key);
  };
  const idle = () => [...kept.values()].filter((e) => e.users === 0).sort((a, b) => b.used - a.used);
  for (const e of idle()) {
    const finished = keyOf(e.color, e.variant, finishedTexels());
    if (e.key !== finished && kept.has(finished)) drop(e);
  }
  idle().slice(KEPT).forEach(drop);
}

function hold(owner: Phaser.GameObjects.GameObject, entry: Entry): Entry {
  entry.users++;
  entry.used = ++clock;
  owner.once(Phaser.GameObjects.Events.DESTROY, () => entry.users--);
  return entry;
}

// The frames that are not parts of the body, in units: the shadow it pools on
// the ground, the light it throws there, a mote of heat, a puff of dust, a
// crumb of the stone, and the figure at the size of an icon.
export const SHADOW = { w: 2, h: 0.4 };
export const POOL = { w: 2, h: 0.5 };
const MOTE = 0.14;
const DUST = 0.5;
const CHIP = 0.12;
export const CHIPS = 3;
export const ICON_W = 2.3;
const ICON_H = 2.4;
const ICON_TOP = 1.35;
export const ICON_CENTER_Y = ICON_TOP / ICON_H;
// The icon is stored this much smaller than the body, near the size it is
// shown at, so that it is shrunk once and well.
const ICON_SHRINK = 5;

const GAP = 2;

function paintAtlas(textures: Phaser.Textures.TextureManager, key: string, look: GolemLook, texels: number, sculpted: SculptedPart[]): GolemAtlas {
  const px = (u: number) => Math.max(2, Math.ceil(u * texels));
  const rowW = sculpted.reduce((w, p) => w + p.px + GAP, GAP);
  const rowH = Math.max(...sculpted.map((p) => p.py)) + GAP;
  const extrasW = px(POOL.w) + px(DUST) + px(MOTE) + px(ICON_W / ICON_SHRINK) + CHIPS * px(CHIP) + GAP * (CHIPS + 6);
  const extrasH = Math.max(px(DUST), px(POOL.h) + px(SHADOW.h) + GAP, px(ICON_H / ICON_SHRINK)) + GAP;
  const cells = new Map<string, { x: number; y: number; w: number; h: number }>();
  const parts = {} as GolemAtlas['parts'];

  const texture = addPaintedTexture(textures, key, Math.max(rowW, extrasW), GAP + rowH * 2 + extrasH, (ctx) => {
    const place = (p: SculptedPart, pixels: Uint8ClampedArray, frame: string, x: number, y: number): GolemFrame => {
      const data = ctx.createImageData(p.px, p.py);
      data.data.set(pixels);
      ctx.putImageData(data, x, y);
      cells.set(frame, { x, y, w: p.px, h: p.py });
      return { frame, x: p.x, y: p.y };
    };
    let x = GAP;
    for (const p of sculpted) {
      parts[p.name] = {
        base: place(p, p.base, p.name, x, GAP),
        glow: place(p, p.glow, `${p.name}-glow`, x, GAP + rowH),
        pivot: ANATOMY[p.name].pivot,
      };
      x += p.px + GAP;
    }

    const top = GAP + rowH * 2;
    x = GAP;
    const cell = (frame: string, w: number, h: number, y = top) => {
      const at = { x, y, w: px(w), h: px(h) };
      cells.set(frame, at);
      return at;
    };
    const next = (at: { w: number }) => {
      x += at.w + GAP;
    };
    const rgb = (c: number) => `${(c >> 16) & 255},${(c >> 8) & 255},${c & 255}`;
    // A soft ellipse, solid to `core` of its radius.
    const soft = (cx: number, cy: number, rx: number, ry: number, color: string, alpha: number, core = 0) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      const g = ctx.createRadialGradient(0, 0, rx * core, 0, 0, rx);
      for (const t of [0, 0.25, 0.5, 0.75, 1]) g.addColorStop(t, `rgba(${color},${alpha * (1 - t) ** 1.7})`);
      ctx.fillStyle = g;
      ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
      ctx.restore();
    };
    const fill = (at: { x: number; y: number; w: number; h: number }, color: string, alpha: number, core = 0) =>
      soft(at.x + at.w / 2, at.y + at.h / 2, at.w / 2, at.h / 2, color, alpha, core);

    const pool = cell('pool', POOL.w, POOL.h);
    fill(pool, rgb(look.seam), 0.5);
    // Wide and faint under the whole figure, dark under each foot.
    const shadow = cell('shadow', SHADOW.w, SHADOW.h, top + pool.h + GAP);
    fill(shadow, '6,5,12', 0.62, 0.1);
    for (const side of [-0.41, 0.41]) {
      soft(shadow.x + shadow.w / 2 + side * texels, shadow.y + shadow.h / 2, shadow.w * 0.2, shadow.h * 0.3, '4,3,8', 0.85, 0.3);
    }
    next(pool);
    const dust = cell('dust', DUST, DUST);
    fill(dust, '206,198,186', 0.55);
    next(dust);
    const mote = cell('mote', MOTE, MOTE);
    fill(mote, rgb(look.seam), 1, 0.12);
    next(mote);
    for (let i = 0; i < CHIPS; i++) {
      const c = cell(`chip${i}`, CHIP, CHIP);
      const face = (tone: number, points: [number, number][]) => {
        ctx.fillStyle = `rgb(${rgb(shade(look.color, tone))})`;
        ctx.beginPath();
        for (const [u, v] of points) ctx.lineTo(c.x + u * c.w, c.y + v * c.h);
        ctx.fill();
      };
      const apex: [number, number] = [[0.4, 0.62, 0.5][i], 0.05];
      face(-38, [[0.1, 0.45], apex, [0.92, 0.4], [0.7, 0.95], [0.25, 0.85]]);
      face(14, [[0.1, 0.45], apex, [0.55, 0.5], [0.25, 0.85]]);
      face(-10, [apex, [0.92, 0.4], [0.55, 0.5]]);
      next(c);
    }
    // The whole figure once more, light and all, at the size of an icon.
    const icon = cell('icon', ICON_W / ICON_SHRINK, ICON_H / ICON_SHRINK);
    const k = 1 / ICON_SHRINK;
    ctx.imageSmoothingQuality = 'high';
    for (const suffix of ['', '-glow']) {
      ctx.globalCompositeOperation = suffix ? 'lighter' : 'source-over';
      for (const p of sculpted) {
        const f = cells.get(p.name + suffix)!;
        const left = icon.x + (p.x + ICON_W / 2) * texels * k;
        ctx.drawImage(ctx.canvas, f.x, f.y, f.w, f.h, left, icon.y + (p.y + ICON_TOP) * texels * k, f.w * k, f.h * k);
      }
    }
    // Brightened as a whole, the darker the stone the more: the row's plates
    // are near black.
    const { r, g, b } = Phaser.Display.Color.IntegerToRGB(look.color);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = `rgba(214,226,255,${Phaser.Math.Clamp(0.42 - (0.35 * (r + g + b)) / 480, 0.04, 0.34)})`;
    ctx.fillRect(icon.x, icon.y, icon.w, icon.h);
    ctx.globalCompositeOperation = 'source-over';
  });
  for (const [name, { x, y, w, h }] of cells) texture.add(name, 0, x, y, w, h);
  return { key, texels, look, parts };
}
