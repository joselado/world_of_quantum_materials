import { MAX_STAT, statUpgradeCost } from '../data/balance';
import type { GuardianQuoteId } from '../data/guardianQuotes';
import {
  ANALYTIC_MOVE_IDS,
  TUNABLE_MOVE_CLASSES,
  KONDO_MOVE_IDS,
  MOVES,
  MOVE_LEVEL_NAMES,
  PLAYER_MATERIAL,
  ULTIMATE_MOVE_IDS,
  canHost,
  combinableHybridResults,
  combineMaterials,
  findMaterialByName,
  getPlayerMaterial,
  getTunedMoveClass,
  hostableMoveIds,
  isHybridMaterial,
  materialDisplayName,
  quasiparticleLabel,
  type MoveLevel,
} from '../data/materials';
import { PASSIVES } from '../data/passives';
import type { DiscoveredMaterial } from '../data/save';
import { isUltraposition } from '../data/edition';
import type { Material, MoveClass } from '../data/types';
import { say, tr } from '../i18n';
import { makePassiveActive, passiveStanding, setPassiveAside } from '../scenes/panels/franklin';
import {
  ELASTIC_SCATTERING,
  ESSENCES_OF,
  bareName,
  changeProgress,
  earnedLevel,
  hasQuantumForm,
  hasQuantumImpurity,
  impurityMoves,
  isCloud,
  isQuantumCrystal,
  kindOf,
  passivePrice,
  progressOf,
  quantumLevel,
  quantumPower,
  quantumName,
  throwsQuantum,
  upgradeKey,
  upgradePrice,
} from './progress';
import { essenceName } from './essences';
import { FIBONACCI_HYBRIDS, FIBONACCI_WEAVE, type FibonacciHybrid } from './fibonacci';
import { partsFound } from './portals';
import { RECIPES } from './recipes';
import { FIBONACCI_PRICE, FORM_COST, HYBRID_COST, IMPURITY_COST, LEVEL_STREAK, PORTALS_COST, levelPrice, meterSize, type Price } from './rules';

// What each guardian offers in its ultraquantum form, and what happens when it
// is taken. Without anything of the screen: upgradePanel.ts shows it.

interface Registry {
  get: (key: string) => unknown;
  set: (key: string, value: unknown) => unknown;
}

// What stands on the stage of the panel: an attack, a cloud, the crystal itself
// with a halo or without, another crystal, or a portal of Bloch.
export type Picture = { portal: true } | { move: string; kind: MoveClass } | { cloud: string } | { halo: string | null } | { crystal: Material; dopedIn?: boolean };

export interface Offer {
  id: string;
  // The row in the list, and the name under the picture.
  label: string;
  title: string;
  picture: Picture;
  sign?: MoveClass;
  // The attack whose heading the row stands under, in a list with headings.
  group?: string;
  // Whether that attack carries the quasiparticle of this row now.
  now?: boolean;
  // The levels it has earned, the one it is thrown at, and how another one is chosen.
  levels?: { earned: MoveLevel; now: MoveLevel; carry: (registry: Registry, level: MoveLevel) => void };
  // What it does, in a line.
  about: string;
  // How it stands with the player, where that is not the price.
  status?: string;
  price?: Price & { of?: MoveClass[] };
  // The button; without it there is nothing to take.
  action?: string;
  // The ordering questions in a row that decide it, after the price is paid.
  streak?: number;
  // A crystal the player becomes.
  become?: Material;
  take?: (registry: Registry) => void;
}

export interface Shelf {
  world: number;
  line: string;
  // Said when there is nothing on offer yet.
  empty: string;
  offers: (registry: Registry) => Offer[];
}

// The form that a move with an ultraquantum one is thrown in, which Noether changes for
// all of them, also for those that got theirs from another guardian.
function formOf(registry: Registry, id: string): Pick<Offer, 'label' | 'about' | 'status' | 'action' | 'take'> {
  const quantum = throwsQuantum(registry, id);
  return {
    label: quantum ? quantumName(registry, id, 0) : bareName(registry, id),
    about: isCloud(id)
      ? say('Each cloud has one form at a time. In the ultraquantum state the ultraquantum form holds against ultraquantum hits too and takes from the meter. The normal form takes nothing.')
      : say('Each move has one form at a time. In the ultraquantum state the ultraquantum form hits harder and takes from the meter. The normal form takes nothing.'),
    status: quantum ? say('It is in its ultraquantum form now.') : say('It is in its normal form now.'),
    action: quantum ? say('Choose the normal form') : say('Choose the ultraquantum form'),
    take: (r) => changeProgress(r, { normal: quantum ? addTo(progressOf(r).normal, id) : without(progressOf(r).normal, id) }),
  };
}

const formOffer = (registry: Registry, id: string): Offer => ({
  id,
  title: quantumName(registry, id),
  picture: isCloud(id) ? { cloud: id } : { move: id, kind: getTunedMoveClass(registry, id) },
  sign: isCloud(id) ? MOVES[id].class : getTunedMoveClass(registry, id),
  ...formOf(registry, id),
});

// Noether has the ordinary attacks, to upgrade or to change, and behind them every other
// move that has its ultraquantum form.
function noetherOffers(registry: Registry): Offer[] {
  const all = known(registry);
  const isBasic = (id: string) => kindOf(id) === 'basic' && !isCloud(id);
  return [
    ...all.filter(isBasic).map((id) => (progressOf(registry).upgraded.includes(id) ? formOffer(registry, id) : attackOffer(registry, id))),
    ...all.filter((id) => !isBasic(id) && hasQuantumForm(registry, id)).map((id) => formOffer(registry, id)),
  ];
}

const without = (list: string[], id: string) => list.filter((other) => other !== id);
const addTo = (list: string[], id: string) => (list.includes(id) ? list : [...list, id]);

// Landau and Skłodowska-Curie list an attack once for each quasiparticle that the
// crystal hosts, and `kind` is the one of this row. Its button upgrades the attack for
// that quasiparticle and lets it carry it, or, once upgraded, only the second.
function attackOffer(registry: Registry, id: string, kind?: MoveClass): Offer {
  const now = getTunedMoveClass(registry, id);
  const carried = kind ?? now;
  const key = upgradeKey(id, carried);
  const upgraded = progressOf(registry).upgraded.includes(key);
  const { qumatessence, essence } = upgradePrice(id);
  const name = bareName(registry, id, kind);
  const particle = tr(quasiparticleLabel(carried));
  const locked = !!kind && !canCarry(registry, id, kind);
  const other = carried !== now;
  return {
    id: kind ? key : id,
    label: !kind ? name : other ? particle : say('{particle} (current)', { particle }),
    group: kind && id,
    now: !other,
    title: quantumName(registry, id, undefined, kind),
    picture: { move: id, kind: carried },
    sign: carried,
    about:
      kindOf(id) === 'basic'
        ? say('In the ultraquantum state it hits several times harder, and it passes through normal clouds and passives.')
        : say('In the ultraquantum state it hits several times harder. Each quasiparticle has an ultraquantum form of its own.'),
    status: locked ? say('It cannot carry {particle} yet. Unlock that among the normal offers first.', { particle }) : upgraded ? say('You have its ultraquantum form.') : undefined,
    price: locked || upgraded ? undefined : { qumatessence, essence, of: [carried] },
    action: locked ? undefined : !upgraded ? say('Upgrade {name}', { name }) : other ? say('Carry {particle}', { particle }) : undefined,
    take: (r) => {
      if (other) r.set('moveClassTuning', { ...(r.get('moveClassTuning') as object | undefined), [id]: carried });
      changeProgress(r, { upgraded: addTo(progressOf(r).upgraded, key), ...(upgraded ? {} : { normal: without(progressOf(r).normal, id) }) });
    },
  };
}

// Landau tunes for free. An Ultimate carries only what was unlocked for it, and what
// it fights with now.
function canCarry(registry: Registry, id: string, kind: MoveClass): boolean {
  if (kindOf(id) !== 'ultimate' || kind === getTunedMoveClass(registry, id)) return true;
  if (registry.get('superpositionMode') && (!MOVES[id].cost || isUltraposition())) return true;
  return !!(registry.get('ultimateClassesUnlocked') as Partial<Record<string, MoveClass[]>> | undefined)?.[id]?.includes(kind);
}

const known = (registry: Registry) => (registry.get('unlockedMoves') as string[] | undefined) ?? [];

function coherenceOffer(registry: Registry): Offer {
  const { coherence } = progressOf(registry);
  const size = Math.round(meterSize(coherence));
  const full = coherence >= MAX_STAT;
  return {
    id: 'coherence',
    label: say('Coherence'),
    title: say('Coherence'),
    picture: { halo: null },
    about: say('How long a superposition keeps its phase. The meter grows with it. At Coherence {value} it holds {size}.', { value: coherence, size }),
    status: full ? say('Already at {value}, as high as I can raise it.', { value: MAX_STAT }) : undefined,
    price: full ? undefined : { qumatessence: statUpgradeCost(coherence, 'correlation'), essence: 0 },
    action: full ? undefined : say('Raise {stat}', { stat: say('Coherence') }),
    take: (r) => changeProgress(r, { coherence: progressOf(r).coherence + 1 }),
  };
}

function crystalOffer(registry: Registry, material: Material, cost: number, become: Material): Offer {
  const { form, forms } = progressOf(registry);
  const paid = forms.includes(material.name);
  const current = isQuantumCrystal(registry) && form === material.name;
  return {
    id: material.name,
    label: material.name,
    title: say('Ultraquantum {name}', { name: materialDisplayName(material) }),
    picture: { crystal: become },
    about: say('In this form your own ultraquantum attacks take half as much from the meter. Only the attacks of an impurity take the whole.'),
    status: current ? say('This is your current form.') : paid ? say('Already unlocked, free to become.') : undefined,
    price: paid ? undefined : { qumatessence: cost, essence: 0 },
    action: current ? undefined : say('Become {name}', { name: materialDisplayName(material) }),
    become,
    take: (r) => changeProgress(r, { forms: addTo(progressOf(r).forms, material.name), form: material.name }),
  };
}

function impurityOffer(registry: Registry, material: Material): Offer {
  const { impurity, impurities } = progressOf(registry);
  const paid = impurities.includes(material.name);
  const current = hasQuantumImpurity(registry) && impurity === material.name;
  const names = impurityMoves(material.name).map((id) => tr(MOVES[id].name));
  return {
    id: material.name,
    label: material.name,
    title: say('Ultraquantum {name}', { name: materialDisplayName(material) }),
    picture: { crystal: material, dopedIn: true },
    about: say('It brings the ultraquantum form of its own attacks, {names}. They take the whole price from the meter.', { names: names.join(', ') }),
    status: current ? say('It is doped in now.') : paid ? say('Already paid for, free to dope in.') : undefined,
    price: paid ? undefined : { qumatessence: IMPURITY_COST, essence: 0 },
    action: current ? say('Remove') : say('Dope in {name}', { name: materialDisplayName(material) }),
    take: (r) => {
      if (current) return void r.set('andersonDopant', null);
      r.set('unlockedMoves', [...new Set([...known(r), ...impurityMoves(material.name)])]);
      r.set('andersonDopant', material.name);
      changeProgress(r, { impurities: addTo(progressOf(r).impurities, material.name), impurity: material.name });
    },
  };
}

function levelOffer(registry: Registry, id: string): Offer {
  const earned = earnedLevel(registry, id);
  const next = Math.min(3, earned + 1) as 1 | 2 | 3;
  const name = MOVE_LEVEL_NAMES[next];
  const kind = getTunedMoveClass(registry, id);
  const power = (level: MoveLevel) => Math.round(quantumPower(id, level, progressOf(registry).epoch));
  return {
    id,
    label: quantumName(registry, id, 0),
    title: quantumName(registry, id),
    picture: { move: id, kind },
    sign: kind,
    levels: {
      earned,
      now: quantumLevel(registry, id),
      carry: (r, level) => changeProgress(r, { carried: { ...progressOf(r).carried, [id]: level } }),
    },
    about:
      earned === 3
        ? say('Already at "{level}", the highest correction I can draw.', { level: tr(name) })
        : say('Power {now} now, {then} at "{level}". It takes ordering questions, {n} right in a row, and is paid either way.', { now: power(quantumLevel(registry, id)), then: power(next), level: tr(name), n: LEVEL_STREAK[next] }),
    price: earned === 3 ? undefined : { qumatessence: levelPrice(upgradePrice(id), next), essence: 0 },
    action: earned === 3 ? undefined : say('Level to "{level}"', { level: tr(name) }),
    streak: LEVEL_STREAK[next],
    take: (r) => changeProgress(r, { levels: { ...progressOf(r).levels, [id]: next }, carried: { ...progressOf(r).carried, [id]: next } }),
  };
}

function passiveOffers(registry: Registry): Offer[] {
  const { upgraded } = progressOf(registry);
  const learned = ((registry.get('passivesUnlocked') as string[] | undefined) ?? []).filter((id) => PASSIVES[id]);
  const offer = (id: string, name: string, about: string, halo: string | null, action: string): Offer => ({
    id,
    label: name,
    title: say('Ultraquantum {name}', { name }),
    picture: { halo },
    about,
    status: upgraded.includes(id) ? say('You have it.') : undefined,
    price: upgraded.includes(id) ? undefined : { ...passivePrice(id), of: ESSENCES_OF[id] },
    action: upgraded.includes(id) ? undefined : action,
    take: (r) => changeProgress(r, { upgraded: addTo(progressOf(r).upgraded, id) }),
  });
  const elastic = say('Elastic Scattering');
  return [
    {
      ...offer(ELASTIC_SCATTERING, elastic, say('An elastic collision loses no energy. A round in the ultraquantum state takes nothing from the meter, and only the attacks do. It needs no slot.'), null, say('Learn {name}', { name: elastic })),
      title: elastic,
    },
    ...learned.map((id) => {
      const name = tr(PASSIVES[id].name);
      const sold = offer(id, name, say('It holds against ultraquantum hits too, for as long as it is active.'), id, say('Upgrade {name}', { name }));
      if (!upgraded.includes(id)) return sold;
      // Once upgraded it is made active and set aside here as well.
      const { isActive, tooFewSlots, status } = passiveStanding(registry, id);
      const action = isActive ? say('Set {name} aside', { name }) : tooFewSlots ? undefined : say('Make {name} active', { name });
      return { ...sold, status, action, take: (r: Registry) => (isActive ? setPassiveAside(r, id) : makePassiveActive(r, id)) };
    }),
  ];
}

function cloudOffer(registry: Registry, id: string): Offer {
  const upgraded = progressOf(registry).upgraded.includes(id);
  const active = registry.get('kondoActiveMove') === id;
  const name = tr(MOVES[id].name);
  return {
    id,
    label: name,
    title: quantumName(registry, id),
    picture: { cloud: id },
    about: say('Raised in its ultraquantum form, it holds against ultraquantum hits too.'),
    status: !upgraded ? undefined : active ? say('{move} is your active technique.', { move: quantumName(registry, id) }) : say('Learned, but not currently active.'),
    price: upgraded ? undefined : { ...upgradePrice(id), of: ESSENCES_OF[id] },
    action: !upgraded ? say('Upgrade {name}', { name }) : active ? undefined : say('Make {name} active', { name }),
    take: (r) => (upgraded ? void r.set('kondoActiveMove', id) : changeProgress(r, { upgraded: addTo(progressOf(r).upgraded, id), normal: without(progressOf(r).normal, id) })),
  };
}

const beaten = (registry: Registry): Material[] =>
  progressOf(registry)
    .crystals.map(findMaterialByName)
    .filter((m): m is Material => !!m);

const carriedOf = (ids: string[]) => (registry: Registry) => {
  const { type } = getPlayerMaterial(registry);
  const kinds = TUNABLE_MOVE_CLASSES.filter((kind) => canHost(type, kind));
  return ids.filter((id) => known(registry).includes(id)).flatMap((id) => kinds.map((kind) => attackOffer(registry, id, kind)));
};

// Bloch opens the portals of the original worlds once, and closes and opens them for
// free after that (portals.ts).
function portalOffer(registry: Registry): Offer {
  const { portals, recipes } = progressOf(registry);
  const paid = portals !== 'unpaid';
  const open = portals === 'on';
  return {
    id: 'portals',
    label: say('Ultraportals'),
    title: say('Ultraportals'),
    picture: { portal: true },
    about: say('Each world of the first road then has a place where the air shines in rings. A small land lies behind it, and somewhere in it a golem made of a hybrid that you have. It keeps a part of a recipe. You have {n} of {of}.', { n: recipes.length, of: RECIPES.length }),
    status: open ? say('The ultraportals are open.') : paid ? say('The ultraportals are closed, and free to open.') : undefined,
    price: paid ? undefined : { qumatessence: PORTALS_COST, essence: 0 },
    action: open ? say('Close the ultraportals') : say('Open the ultraportals'),
    take: (r) => changeProgress(r, { portals: open ? 'off' : 'on' }),
  };
}

// A Fibonacci hybrid is always listed, so that the player knows what the recipes are
// for, and offered with the whole recipe and its parent beaten. Its attack comes with
// it, in both forms.
function fibonacciOffer(registry: Registry, { name, parent, worlds }: FibonacciHybrid): Offer {
  const material = findMaterialByName(name)!;
  const offer = crystalOffer(registry, material, FIBONACCI_PRICE.qumatessence, material);
  const found = partsFound(registry, worlds);
  const ready = found === worlds.length && progressOf(registry).crystals.includes(parent);
  return {
    ...offer,
    about: say('One region of it is a superconductor, another one a fractional Chern insulator. Together they are predicted to host the Fibonacci anyon, and nobody has measured it in a material yet. Its attack comes with it.'),
    price: offer.price && { ...FIBONACCI_PRICE, of: ['higgs', 'chargedAnyon'] },
    ...(ready
      ? {}
      : {
          status:
            found < worlds.length
              ? say('You have {n} of {of} parts of its recipe. They are behind the ultraportals of Bloch, in Worlds {first} to {last}. Its parent is {parent}, beaten in the Ultraworlds.', {
                  n: found,
                  of: worlds.length,
                  first: worlds[0],
                  last: worlds[worlds.length - 1],
                  parent: tr(parent),
                })
              : say('The recipe is complete. Beat an ultraquantum {name} first.', { name: tr(parent) }),
          price: undefined,
          action: undefined,
        }),
    take: (r) => {
      offer.take!(r);
      r.set('unlockedMoves', addTo(known(r), FIBONACCI_WEAVE));
      const met = (r.get('discoveredMaterials') as DiscoveredMaterial[] | undefined) ?? [];
      if (!met.some((m) => m.name === name)) r.set('discoveredMaterials', [...met, { name, type: material.type }]);
      changeProgress(r, { upgraded: addTo(progressOf(r).upgraded, FIBONACCI_WEAVE) });
    },
  };
}

// The Fibonacci hybrids for Majorana's first list, in Ultraposition Mode, where they are
// free from the start.
export interface OpenHybrid {
  result: Material;
  about: string;
  take: () => void;
}
export const openHybrids = (registry: Registry): OpenHybrid[] =>
  isUltraposition()
    ? FIBONACCI_HYBRIDS.map((h) => fibonacciOffer(registry, h)).map(({ become, about, take }) => ({ result: become!, about, take: () => take!(registry) }))
    : [];

export const SHELVES: Partial<Record<GuardianQuoteId, Shelf>> = {
  noether: {
    world: 1,
    line: 'Turn the phase of every electron by the same angle, and nothing changes. This is a symmetry too, and what it conserves is the number of particles. Bring me a quasiparticle essence, and its attack will act on every branch of the superposition at once.',
    empty: '',
    offers: (r) => [coherenceOffer(r), ...noetherOffers(r)],
  },
  bloch: {
    world: 2,
    line: 'A wave in a crystal is the same in every cell, up to a phase. So every place on my roads is also a place somewhere else, with another phase. I can open the way between them.',
    empty: '',
    offers: (r) => [portalOffer(r)],
  },
  dresselhaus: {
    world: 3,
    line: 'The atoms stand where they stood. What is new is that all of them keep one phase together. Beat an ultraquantum crystal, and you can take its form.',
    empty: 'No ultraquantum crystal beaten yet. The ones that you beat join this list.',
    // The first crystal of the player lives in no world, so it is there only where
    // everything is open.
    offers: (r) => [...(isUltraposition() ? [PLAYER_MATERIAL] : []), ...beaten(r).filter((m) => !isHybridMaterial(m.name))].map((m) => crystalOffer(r, m, FORM_COST, m)),
  },
  landau: {
    world: 4,
    line: 'When a Landau level is full, the Hall conductance is exact, whatever shape the sample has. Your attacks can be as exact. I have a third one too, for a crystal that can carry it.',
    empty: 'You carry no Analytic attack yet. Learn one from me first.',
    offers: carriedOf(ANALYTIC_MOVE_IDS),
  },
  majorana: {
    world: 5,
    line: 'Two ends of one wire can share a single electron, and no measurement at one end finds it. Bring me two ultraquantum crystals, and I join them in the same way.',
    empty: '',
    offers: (r) => [
      ...combinableHybridResults(beaten(r)).map(({ result, parentA, parentB }) => crystalOffer(r, result, HYBRID_COST, combineMaterials(parentA, parentB))),
      ...FIBONACCI_HYBRIDS.map((h) => fibonacciOffer(r, h)),
    ],
  },
  anderson: {
    world: 6,
    line: 'One impurity changes every wave in the crystal a little. An ultraquantum impurity keeps its phase inside you, and its attacks come with it.',
    empty: 'No ultraquantum crystal beaten yet. The ones that you beat join this list.',
    offers: (r) => beaten(r).filter((m) => !isHybridMaterial(m.name)).map((m) => impurityOffer(r, m)),
  },
  feynman: {
    world: 7,
    line: 'Every path counts, and each one brings its own phase. Put three things in the right order, and we can add the next path to your ultraquantum attack.',
    empty: 'You carry no ultraquantum attack that this crystal can throw.',
    offers: (r) => {
      const hostable = hostableMoveIds(r);
      return known(r).filter((id) => !isCloud(id) && hostable.has(id) && hasQuantumForm(r, id)).map((id) => levelOffer(r, id));
    },
  },
  kondo: {
    world: 8,
    line: 'The spin and its cloud form one state, a singlet, and neither has a spin of its own any more. Such a cloud holds also against an ultraquantum hit.',
    empty: 'You know none of my clouds yet. Learn one from me first.',
    offers: (r) => known(r).filter((id) => KONDO_MOVE_IDS.includes(id)).map((id) => cloudOffer(r, id)),
  },
  franklin: {
    world: 9,
    line: 'When a wave scatters elastically it leaves no energy behind, and all the scattered waves can still interfere. I can teach your crystal to stand in the ultraquantum state in that way.',
    empty: '',
    offers: passiveOffers,
  },
  sklodowskaCurie: {
    world: 10,
    line: 'I worked for years to separate a tenth of a gram of a pure radium salt, and it shone in the dark. The last upgrade is like that, slow to earn and worth it. I also have a third Ultimate for you.',
    empty: 'You carry no Ultimate yet. Learn one from me first.',
    offers: carriedOf(ULTIMATE_MOVE_IDS),
  },
};

// The offers of a guardian, once its mirage has been beaten.
export function shelfOf(registry: Registry, guardian: string): Shelf | null {
  const shelf = SHELVES[guardian as GuardianQuoteId];
  return shelf && progressOf(registry).opened.includes(shelf.world) ? shelf : null;
}

// The Coherence of the player, once Noether raises it.
export const coherenceOnSale = (registry: Registry): number | null => (shelfOf(registry, 'noether') ? progressOf(registry).coherence : null);

export function canAfford(registry: Registry, offer: Offer): boolean {
  if (!offer.price) return true;
  const { qumatessence, essence, of = [] } = offer.price;
  const held = progressOf(registry).essence;
  return ((registry.get('qumatessence') as number) ?? 0) >= qumatessence && of.every((kind) => (held[kind] ?? 0) >= essence);
}

// Takes the price. The caller has asked canAfford.
export function pay(registry: Registry, offer: Offer) {
  if (!offer.price) return;
  const { qumatessence, essence, of = [] } = offer.price;
  registry.set('qumatessence', (registry.get('qumatessence') as number) - qumatessence);
  const held = { ...progressOf(registry).essence };
  for (const kind of of) held[kind] = (held[kind] ?? 0) - essence;
  changeProgress(registry, { essence: held });
}

const WHERE: Record<string, string> = {
  chargedAnyon: 'It lives in Worlds 4 and 10 of the Ultraworlds and behind the ultraportals.',
  fibonacci: 'A golem behind the ultraportals leaves it when it is made of a Fibonacci hybrid.',
};

// The line over the button.
export function statusOf(registry: Registry, offer: Offer): string {
  if (offer.status) return offer.status;
  if (!offer.price) return '';
  const { qumatessence, essence, of = [] } = offer.price;
  if (!of.length) return say('Costs {cost} qumatessence.', { cost: qumatessence });
  const held = progressOf(registry).essence;
  const names = (kinds: MoveClass[]) => kinds.map((kind) => tr(quasiparticleLabel(kind))).join(', ');
  const words = { cost: qumatessence, n: essence, quasiparticle: names(of) };
  const missing = of.filter((kind) => (held[kind] ?? 0) < essence);
  const status =
    of.length === 1
      ? say('Costs {cost} qumatessence and {n} {essence}. You hold {held}.', { ...words, essence: essenceName(of[0]), held: held[of[0]] ?? 0 })
      : missing.length
        ? say('Costs {cost} qumatessence and {n} each of {quasiparticle} essence. You still need {missing}.', { ...words, missing: names(missing) })
        : say('Costs {cost} qumatessence and {n} each of {quasiparticle} essence. You have them all.', words);
  // An essence that is hard to find by walking, told when it is the last one.
  const where = WHERE[missing.join()];
  return where ? `${status} ${tr(where)}` : status;
}
