import type * as Edition from '../ultraquantum';
import { worldName } from './materials';
import type { MoveClass } from './types';

// The two versions of the game: the original one, and the Ultraquantum edition
// (dev_notes/DESIGN.md section 11), which is built inside it. Each has a title screen of
// its own, and both play the same run (src/ultraquantum/oneRun.ts). In the original
// game there is nothing of the edition.
//
// Ctrl+Alt+U on the title screen changes from one to the other, and the word
// `ultraquantum` in the address (`?ultraquantum`) opens the edition on a phone or a
// tablet. No button leads there. Until PUBLISHED is true the original game is back when
// the page is loaded again, and after that the version chosen last is kept.
//
// What belongs to the edition lives in src/ultraquantum/ and is fetched the
// first time the switch is turned, so the present game starts without it. The
// rest of the code asks `edition()`, which is null while the switch is off, and
// imports nothing of that folder but types (content-lint, check 21).

export const PUBLISHED: boolean = false;
const WORD = 'ultraquantum';
const CHOSEN_KEY = 'qm-rpg-version';

let code: typeof Edition | null = null;
let on = false;
// A trial of the checks is running, or the game is played in Ultraposition Mode. Each
// has a slot of its own.
let trial = false;
let ultraposition = false;

export function edition(): typeof Edition | null {
  return on ? code : null;
}

export async function switchEdition(to: boolean): Promise<void> {
  if (to && !code) {
    code = await import('../ultraquantum');
    await code.loadTitleFaces();
  }
  on = to;
  code?.offerNewAttacks(to);
  code?.offerFibonacci(to);
  if (!PUBLISHED) return;
  try {
    localStorage.setItem(CHOSEN_KEY, to ? WORD : 'original');
  } catch {
    // Without storage the choice holds until the page is loaded again.
  }
}

// Awaited before the game is made (main.ts), like the language. An edition that
// cannot be fetched leaves the present game.
export async function editionFromAddress(): Promise<void> {
  const asked = new URLSearchParams(window.location.search).has(WORD);
  if (!asked && !(PUBLISHED && chosenBefore())) return;
  await switchEdition(true).catch(() => {});
}

function chosenBefore(): boolean {
  try {
    return localStorage.getItem(CHOSEN_KEY) === WORD;
  } catch {
    return false;
  }
}

// The trial fight, the attack show and the trial Lab (src/ultraquantum/trial.ts).
export function setTrial(running: boolean) {
  trial = running;
}
export const isTrial = () => trial;

// The third mode of the edition: Superposition Mode with everything of the
// edition open as well (src/ultraquantum/ultraposition.ts).
export function setUltraposition(playing: boolean) {
  ultraposition = playing;
}
export const isUltraposition = () => on && ultraposition;

// What the name of a save slot ends with (data/save.ts). Nothing for a run of the
// player, which is the same in both versions.
export function saveSuffix(): string {
  if (!on) return '';
  return trial ? `-${WORD}-trial` : ultraposition ? `-${WORD}-ultraposition` : '';
}

// The light that an ultraquantum world lies in (src/ultraquantum/look.ts): its own, from
// the night of World 1 to the snow of World 10, or the morning after the ending. The
// third one is the light of the land of the last Lab. A scene is told which one and
// never looks it up while it draws.
export type WorldLight = 'own' | 'morning' | 'lab';

// What a save keeps of the edition.
export interface UltraquantumProgress {
  // What the meter holds, and the attribute that sets its size.
  meter: number;
  coherence: number;
  // The pass over the ultraquantum worlds, 1 to 3, the highest one ever begun, and what
  // stands on the road in the ones that are not walked now (src/ultraquantum/road.ts).
  epoch: 1 | 2 | 3;
  unlocked: 1 | 2 | 3;
  epochs: Partial<Record<number, QuantumRoad>>;
  // The worlds whose mirage has been beaten at least once, which is what
  // opens the ultraquantum offers of the guardian of that world.
  opened: number[];
  // What has its ultraquantum form: an ordinary attack, a cloud or a passive by
  // its id, and an attack that carries a chosen quasiparticle by both
  // (src/ultraquantum/progress.ts, upgradeKey).
  upgraded: string[];
  // The moves with an ultraquantum form that the player has in their normal form now,
  // by id. The switch under a move changes it (src/ultraquantum/moveForms.ts).
  normal: string[];
  // The levels of Feynman that ultraquantum attacks have earned, by move id.
  levels: Partial<Record<string, 1 | 2 | 3>>;
  // The level the player throws one at, where that is not the highest one earned.
  carried: Partial<Record<string, 0 | 1 | 2 | 3>>;
  essence: Partial<Record<MoveClass, number>>;
  // The ultraquantum crystals that were beaten, and the ones that were paid for
  // at Dresselhaus, at Majorana and at Anderson.
  crystals: string[];
  forms: string[];
  impurities: string[];
  // The ultraquantum crystal the player became last, and the one doped in last.
  // Each counts for as long as the player still is that crystal, or still has
  // that impurity.
  form: string | null;
  impurity: string | null;
  // Whether the player walks the ultraquantum worlds now. Their gates and visits
  // then stand in the registry's own fields, and the ones of the road that is not
  // walked wait in `away` (src/ultraquantum/road.ts).
  walking: boolean;
  away: Road;
  // The worlds whose mirage has been beaten in this quantum epoch, which is
  // what opens the road behind it.
  passed: number[];
  // The texts of the edition that were read, by id (src/ultraquantum/story.ts).
  told: string[];
  // The tutorial tips that were met, by id (src/ultraquantum/tips.ts).
  tips: string[];
  // The worlds of the guardians beaten in the last Lab, whether the last fight
  // has been won, and whether it was ever won, which a reset does not take back.
  fallen: number[];
  met: boolean;
  finished: boolean;
  // The crystal that won the last fight, and what was doped into it. The ending shows it.
  winner: { crystal: string; dopant: string | null } | null;
  // The tile of the land of the last Lab the player was on last, and whether the door of
  // the player's own Lab leads back to it. Null before the first visit.
  land: { x: number; y: number; inside: boolean } | null;
  // The ultraquantum state for good, once it has been won.
  permanent: boolean;
  // Bloch's portals, and what was found behind them.
  portals: 'unpaid' | 'on' | 'off';
  recipes: string[];
  // Only in a save, and in the registry of the original game, which hands it on as it
  // is: what of the run only the edition knows (src/ultraquantum/oneRun.ts).
  aside?: unknown;
}

// What a road keeps of the worlds along it.
export interface Road {
  rivalDefeated: Record<number, boolean>;
  visitedWorlds: number[];
}
// The same for one quantum epoch, with the worlds whose mirage has been beaten in it.
export interface QuantumRoad extends Road {
  passed: number[];
}

// Whether the player walks the ultraquantum worlds, for the code that has to ask
// it without the edition loaded.
export function onQuantumRoad(registry: { get: (key: string) => unknown }): boolean {
  return on && !!(registry.get('ultraquantum') as UltraquantumProgress | null)?.walking;
}

// What a world is called on a road: the ten Ultraworlds have names of their own.
export const nameOnRoad = (world: number, quantum: boolean): string => (quantum && code ? code.ultraworldName(world) : worldName(world));

export function newProgress(): UltraquantumProgress {
  return { meter: 0, coherence: 1, epoch: 1, unlocked: 1, epochs: {}, opened: [], upgraded: [], normal: [], levels: {}, carried: {}, essence: {}, crystals: [], forms: [], impurities: [], form: null, impurity: null,
    walking: false, away: { rivalDefeated: {}, visitedWorlds: [] }, passed: [], told: [], tips: [], fallen: [], met: false, finished: false, winner: null, land: null, permanent: false, portals: 'unpaid', recipes: [] };
}

// A save can say that this crystal was beaten, and the roster has none of that name. It
// counts as the crystal that Majorana makes the third Fibonacci hybrid from.
const beatenAs = (name: string) => (name === 'Super-Moiré Graphene Multilayer' ? 'Twisted Bilayer Graphene' : name);

// What a save holds of it, each damaged field at its default. Null for a save
// that has nothing of the edition.
export function progressFrom(stored: unknown): UltraquantumProgress | null {
  const p = stored as Partial<UltraquantumProgress> | null;
  if (!p || typeof p !== 'object') return null;
  const fresh = newProgress();
  const names = (list: unknown) => (Array.isArray(list) ? [...new Set(list.filter((id): id is string => typeof id === 'string'))] : []);
  const counts = <T>(table: unknown, most: number, least = 1) =>
    Object.fromEntries(Object.entries((table && typeof table === 'object' ? table : {}) as Record<string, unknown>).filter(([, n]) => Number.isInteger(n) && (n as number) >= least && (n as number) <= most)) as T;
  const worlds = (list: unknown) => (Array.isArray(list) ? [...new Set(list.filter((w): w is number => Number.isInteger(w) && w >= 1 && w <= 10))] : []);
  const tableOf = (value: unknown) => (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
  const road = (value: unknown): Road => {
    const { rivalDefeated, visitedWorlds } = tableOf(value);
    return { rivalDefeated: Object.fromEntries(Object.entries(tableOf(rivalDefeated)).filter(([, fell]) => fell === true)) as Record<number, boolean>, visitedWorlds: worlds(visitedWorlds) };
  };
  const epoch = p.epoch === 2 || p.epoch === 3 ? p.epoch : 1;
  const oneOf = (name: unknown) => (typeof name === 'string' ? name : null);
  return {
    meter: Number.isFinite(p.meter) ? Math.max(0, p.meter!) : fresh.meter,
    coherence: Number.isFinite(p.coherence) ? Math.min(100, Math.max(1, Math.round(p.coherence!))) : fresh.coherence,
    epoch,
    unlocked: Math.max(epoch, p.unlocked === 2 || p.unlocked === 3 ? p.unlocked : 1) as 1 | 2 | 3,
    epochs: Object.fromEntries(Object.entries(tableOf(p.epochs)).filter(([n]) => ['1', '2', '3'].includes(n) && Number(n) !== epoch).map(([n, kept]) => [n, { ...road(kept), passed: worlds(tableOf(kept).passed) }])),
    opened: worlds(p.opened),
    upgraded: names(p.upgraded),
    normal: names(p.normal),
    levels: counts(p.levels, 3),
    carried: counts(p.carried, 3, 0),
    essence: counts(p.essence, Number.MAX_SAFE_INTEGER),
    crystals: [...new Set(names(p.crystals).map(beatenAs))],
    forms: names(p.forms),
    impurities: names(p.impurities),
    form: oneOf(p.form),
    impurity: oneOf(p.impurity),
    walking: p.walking === true,
    away: road(p.away),
    passed: worlds(p.passed),
    told: names(p.told),
    tips: names(p.tips),
    fallen: worlds(p.fallen),
    met: p.met === true,
    finished: p.finished === true,
    winner: typeof p.winner?.crystal === 'string' ? { crystal: p.winner.crystal, dopant: oneOf(p.winner.dopant) } : null,
    land: Number.isInteger(p.land?.x) && Number.isInteger(p.land?.y) ? { x: p.land!.x, y: p.land!.y, inside: p.land!.inside === true } : null,
    permanent: p.permanent === true,
    portals: p.portals === 'on' || p.portals === 'off' ? p.portals : 'unpaid',
    recipes: names(p.recipes),
    ...('aside' in p ? { aside: p.aside && typeof p.aside === 'object' && !Array.isArray(p.aside) ? p.aside : {} } : {}),
  };
}
