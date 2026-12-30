import Phaser from 'phaser';
import { addPaintedTexture } from '../art/paintedTexture';
import type { Material } from '../data/types';
import type { UltraquantumProgress } from '../data/edition';
import { HYBRID_RESULT_NAMES, MOVE_COMPATIBILITY, findMaterialByName, getPlayerMaterial, isHybridMaterial, quasiparticleLabel } from '../data/materials';
import { say, tr } from '../i18n';
import { keepsWayOpen } from '../world/wilds';
import type { GridPoint } from '../world/generators/shared';
import { hybridOfWorld } from './fibonacci';
import { progressOf } from './progress';
import { RECIPES, type RecipePart } from './recipes';
import type { Chapter } from './story';

// Bloch's portals. While they are open, each world of the original road has one, a
// little off the way: a spot where the air shines in rings. A step into it leads to a
// closed land (portalLand.ts) that the player explores, and somewhere in it stands a
// golem that is built out of a hybrid the player has. Its fight is an ultraquantum one
// like the ones with the golems of the ultraquantum road, and it opens no gate. What it
// leaves is a part of a recipe, once, and essence each time.

interface Registry {
  get: (key: string) => unknown;
  set: (key: string, value: unknown) => unknown;
}

// Whether the portals stand in the original worlds now. The ultraquantum road has none.
export function portalStands(registry: Registry): boolean {
  const { portals, walking } = progressOf(registry);
  return portals === 'on' && !walking;
}

// The spot of the portal: ground off the way where there is some, wide enough to
// walk round it, and never where it would close the way.
export interface Ground {
  walkable: boolean[][];
  // Ground the player can walk to, and the part of it off the way.
  reached: boolean[][];
  detour: boolean[][];
  // Whether something stands on a tile, or it has to stay free.
  taken: (x: number, y: number) => boolean;
  start: GridPoint;
  goal: GridPoint;
  middle: GridPoint;
}
const FROM_ENDS = 5;
const FROM_MIDDLE = 3;
export function portalTile({ walkable, reached, detour, taken, start, goal, middle }: Ground): GridPoint | null {
  const fits: { at: GridPoint; aside: boolean }[] = [];
  for (let y = goal.y + FROM_ENDS; y <= start.y - FROM_ENDS; y++) {
    if (Math.abs(y - middle.y) < FROM_MIDDLE) continue;
    for (let x = 1; x < walkable[0].length - 1; x++) {
      if (!reached[y]?.[x] || taken(x, y)) continue;
      const at = { x, y };
      if (keepsWayOpen(walkable, taken, at)) fits.push({ at, aside: detour[y][x] });
    }
  }
  const aside = fits.filter((f) => f.aside);
  const from = aside.length ? aside : fits;
  return from.length ? from[Math.floor(Math.random() * from.length)].at : null;
}

// The hybrids that a portal answers to: the ones fused at Majorana, in either form, the
// one the player is, and all of them where everything is unlocked.
export function hybridsHeld(registry: Registry): string[] {
  const held = [
    ...((registry.get('majoranaUnlockedResults') as string[] | undefined) ?? []),
    ...progressOf(registry).forms,
    getPlayerMaterial(registry).name,
    ...(registry.get('superpositionMode') ? HYBRID_RESULT_NAMES : []),
  ];
  return [...new Set(held)].filter((name) => isHybridMaterial(name) && findMaterialByName(name));
}

// The golem of a portal, another one than last time where there is one: the hybrid that
// the player is, so that its essence can be looked for, and else one of them drawn at
// random. `portal` is the name of the hybrid, which the fight reads
// its aura and its two colours from. Null for a player without a hybrid.
let last = '';
export function portalGolem(registry: Registry): { wild: Material; portal: string } | null {
  const held = hybridsHeld(registry);
  const others = held.filter((name) => name !== last);
  const from = others.length ? others : held;
  if (!from.length) return null;
  const own = getPlayerMaterial(registry).name;
  last = from.includes(own) ? own : from[Math.floor(Math.random() * from.length)];
  const hybrid = findMaterialByName(last)!;
  return { wild: { ...hybrid, name: say('Golem of {name}', { name: tr(hybrid.name) }) }, portal: last };
}
// The two materials the golem is patched together from.
export const golemColors = (hybrid: string) => findMaterialByName(hybrid)?.hybridParents;

export const partOf = (world: number): RecipePart => RECIPES.find((part) => part.world === world)!;
export const partsFound = (registry: Pick<Registry, 'get'>, worlds: number[]) => worlds.filter((w) => progressOf(registry).recipes.includes(partOf(w).id)).length;

// What a won fight leaves: the part of this world, if it was not found yet, and one
// essence of each quasiparticle that the hybrid hosts.
export function portalReward(progress: UltraquantumProgress, world: number, hybrid: string): { kept: Partial<UltraquantumProgress>; said: string } {
  const part = partOf(world);
  const isNew = !progress.recipes.includes(part.id);
  const kinds = MOVE_COMPATIBILITY[findMaterialByName(hybrid)!.type];
  const essence = { ...progress.essence };
  for (const kind of kinds) essence[kind] = (essence[kind] ?? 0) + 1;
  const gained = say('+1 each of {quasiparticles} essence.', { quasiparticles: kinds.map((kind) => tr(quasiparticleLabel(kind))).join(', ') });
  return {
    kept: { essence, ...(isNew ? { recipes: [...progress.recipes, part.id] } : {}) },
    said: isNew ? `${say('You found a part of a recipe, {title}.', { title: tr(part.title) })}\n${gained}` : gained,
  };
}

// The part found last, to be read once on the road.
export function partToRead(registry: Registry): Chapter[] {
  const { recipes, told } = progressOf(registry);
  return RECIPES.filter((part) => recipes.includes(part.id) && !told.includes(part.id)).map(partPage);
}
export const partPage = (part: RecipePart): Chapter => ({ id: part.id, title: part.title, paragraphs: part.paragraphs, plate: `uq-recipe-${hybridOfWorld(part.world).worlds[0]}` });

// What a portal says to a player without a hybrid.
export const PORTAL_WAITS = ['The rings turn slowly, and they do not open yet. They answer to a hybrid, a crystal that is two at the same time. Majorana can make one with you.'];

// --- The look -----------------------------------------------------------------

const RINGS = 'uq-portal-rings';
const LIGHT = 'uq-portal-light';
const DEEP = 'uq-portal-deep';
const SIDE = 384;
const TALL = 1.28;
function ensurePortal(textures: Phaser.Textures.TextureManager) {
  if (textures.exists(RINGS)) return;
  const round = (key: string, side: number, stops: [number, string][]) =>
    addPaintedTexture(textures, key, side, side, (ctx) => {
      const light = ctx.createRadialGradient(side / 2, side / 2, 0, side / 2, side / 2, side / 2);
      for (const [at, color] of stops) light.addColorStop(at, color);
      ctx.fillStyle = light;
      ctx.fillRect(0, 0, side, side);
    });
  // Rings that stand closer together outward, as the fringes behind a round opening
  // do, blue in the middle and violet at the rim.
  round(
    RINGS,
    SIDE,
    Array.from({ length: 121 }, (_, i): [number, string] => {
      const r = i / 120;
      const fringe = Math.pow(0.5 + 0.5 * Math.cos(2 * Math.PI * (4.6 * r * r + 0.42)), 4);
      const a = fringe * Math.min(1, 6 * r) * Math.min(1, 3.2 * (1 - r));
      return [r, `rgba(${Math.round(120 + 90 * r)},${Math.round(196 - 50 * r)},255,${(0.85 * a).toFixed(3)})`];
    })
  );
  round(DEEP, SIDE / 2, [
    [0, 'rgba(46,44,128,0.62)'],
    [0.5, 'rgba(62,46,150,0.6)'],
    [0.8, 'rgba(120,92,220,0.4)'],
    [0.92, 'rgba(190,170,255,0.16)'],
    [1, 'rgba(200,180,255,0)'],
  ]);
  round(LIGHT, SIDE / 2, [
    [0, 'rgba(196,200,255,0.7)'],
    [0.42, 'rgba(150,150,255,0.3)'],
    [1, 'rgba(146,96,255,0)'],
  ]);
}

export const PORTAL_SIZE = 96;
// How far under its middle a portal meets the ground, in parts of its size.
export const PORTAL_FOOT = 0.62;
// A portal `size` wide: rings of light that stand upright in the air and grow
// slowly, one set inside the other, before a deep violet that they shine against
// also in the brightest world, over a soft light on the ground.
export function makePortal(scene: Phaser.Scene, size = PORTAL_SIZE): Phaser.GameObjects.Container {
  ensurePortal(scene.textures);
  const image = (key: string, w: number, h: number) => scene.add.image(0, 0, key).setDisplaySize(w, h);
  const ground = image(LIGHT, 1.7 * size, 0.36 * size).setY(PORTAL_FOOT * size).setBlendMode(Phaser.BlendModes.ADD);
  const body = image(DEEP, 1.12 * size, 1.12 * TALL * size);
  const rings = [0, 1].map(() => image(RINGS, size, TALL * size).setBlendMode(Phaser.BlendModes.ADD));
  const MS = 5200;
  rings.forEach((ring, i) => {
    const [sx, sy] = [ring.scaleX, ring.scaleY];
    const at = (v: number) => {
      const t = (v + i / 2) % 1;
      const s = 0.55 + 0.6 * t;
      ring.setScale(sx * s, sy * s).setAlpha(0.95 * Math.pow(Math.sin(Math.PI * t), 0.8));
    };
    at(0);
    scene.tweens.add({ targets: ring, turn: { from: 0, to: 1 }, duration: MS, repeat: -1, onUpdate: (tw) => at(tw.progress) });
  });
  scene.tweens.add({ targets: ground, alpha: { from: 0.4, to: 0.7 }, duration: MS / 2, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  return scene.add.container(0, 0, [ground, body, ...rings]);
}

// One of the lights on the ground of the land behind it, that lie closer to each other
// near the golem.
export function makeGroundRing(scene: Phaser.Scene): Phaser.GameObjects.Container {
  ensurePortal(scene.textures);
  const ring = scene.add.image(0, 0, RINGS).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(74, 20);
  scene.tweens.add({ targets: ring, alpha: { from: 0.45, to: 0.95 }, duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  return scene.add.container(0, 0, [scene.add.image(0, 0, DEEP).setDisplaySize(80, 21), ring]);
}
