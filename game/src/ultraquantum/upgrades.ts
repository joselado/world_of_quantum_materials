import { MAX_STAT, statUpgradeCost } from '../data/balance';
import type { GuardianQuoteId } from '../data/guardianQuotes';
import {
  ANALYTIC_MOVE_IDS,
  KONDO_MOVE_IDS,
  MOVES,
  MOVE_LEVEL_NAMES,
  ULTIMATE_MOVE_IDS,
  combinableHybridResults,
  combineMaterials,
  findMaterialByName,
  getTunedMoveClass,
  hostableMoveIds,
  isHybridMaterial,
  materialDisplayName,
  moveDisplayName,
  quasiparticleLabel,
} from '../data/materials';
import { PASSIVES } from '../data/passives';
import type { DiscoveredMaterial } from '../data/save';
import type { Material, MoveClass } from '../data/types';
import { say, tr } from '../i18n';
import {
  ELASTIC_SCATTERING,
  ESSENCES_OF,
  changeProgress,
  hasQuantumImpurity,
  impurityMoves,
  isCloud,
  isQuantumCrystal,
  isUpgraded,
  kindOf,
  passivePrice,
  progressOf,
  quantumLevel,
  quantumName,
  upgradeKey,
  upgradePrice,
} from './progress';
import { FIBONACCI_HYBRIDS, FIBONACCI_WEAVE, type FibonacciHybrid } from './fibonacci';
import { isUltraposition } from '../data/edition';
import { partsFound } from './portals';
import { RECIPES } from './recipes';
import { chooseQuantumEpoch } from './road';
import { FIBONACCI_PRICE, FORM_COST, HYBRID_COST, IMPURITY_COST, LEVEL_STREAK, PORTALS_COST, levelPrice, meterSize, type Price } from './rules';

// What each guardian offers in its ultraquantum form, and what happens when it
// is taken. Without anything of the screen: upgradePanel.ts shows it.

interface Registry {
  get: (key: string) => unknown;
  set: (key: string, value: unknown) => unknown;
}

// What stands on the stage of the panel: an attack, a cloud, the crystal itself
// with a halo or without, another crystal, or a portal of Bloch.
export type Picture = { portal: true } | { move: string } | { cloud: string } | { halo: string | null } | { crystal: Material; dopedIn?: boolean };

export interface Offer {
  id: string;
  // The row in the list, and the name under the picture.
  label: string;
  title: string;
  picture: Picture;
  sign?: MoveClass;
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
  // The road is another one after it, so the player goes on from the Lab.
  toLab?: true;
  take?: (registry: Registry) => void;
}

export interface Shelf {
  world: number;
  line: string;
  // Said when there is nothing on offer yet.
  empty: string;
  offers: (registry: Registry) => Offer[];
}

const addTo = (list: string[], id: string) => (list.includes(id) ? list : [...list, id]);

function attackOffer(registry: Registry, id: string): Offer {
  const carried = getTunedMoveClass(registry, id);
  const upgraded = isUpgraded(registry, id);
  const { qumatessence, essence } = upgradePrice(id);
  return {
    id,
    label: moveDisplayName(registry, id),
    title: quantumName(registry, id),
    picture: { move: id },
    sign: carried,
    about:
      kindOf(id) === 'basic'
        ? say('In the ultraquantum state it hits several times harder, and it passes through normal clouds and passives.')
        : say('In the ultraquantum state it hits several times harder. Each quasiparticle that it can carry has an ultraquantum form of its own.'),
    status: upgraded ? say('You have its ultraquantum form.') : undefined,
    price: upgraded ? undefined : { qumatessence, essence, of: [carried] },
    action: upgraded ? undefined : say('Upgrade {name}', { name: moveDisplayName(registry, id) }),
    take: (r) => changeProgress(r, { upgraded: addTo(progressOf(r).upgraded, upgradeKey(id, getTunedMoveClass(r, id))) }),
  };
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
    label: materialDisplayName(material),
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
    label: materialDisplayName(material),
    title: say('Ultraquantum {name}', { name: materialDisplayName(material) }),
    picture: { crystal: material, dopedIn: true },
    about: say('It brings the ultraquantum form of its own attacks, {names}. They take the whole price from the meter.', { names: names.join(', ') }),
    status: current ? say('It is doped in now.') : paid ? say('Already paid for, free to dope in.') : undefined,
    price: paid ? undefined : { qumatessence: IMPURITY_COST, essence: 0 },
    action: current ? undefined : say('Dope in {name}', { name: materialDisplayName(material) }),
    take: (r) => {
      r.set('unlockedMoves', [...new Set([...known(r), ...impurityMoves(material.name)])]);
      r.set('andersonDopant', material.name);
      changeProgress(r, { impurities: addTo(progressOf(r).impurities, material.name), impurity: material.name });
    },
  };
}

function levelOffer(registry: Registry, id: string): Offer {
  const level = quantumLevel(registry, id);
  const carried = getTunedMoveClass(registry, id);
  const next = Math.min(3, level + 1) as 1 | 2 | 3;
  const name = MOVE_LEVEL_NAMES[next];
  return {
    id,
    label: quantumName(registry, id, 0),
    title: quantumName(registry, id),
    picture: { move: id },
    sign: carried,
    about:
      level === 3
        ? say('Already at "{level}", the highest correction I can draw.', { level: tr(name) })
        : say('"{level}" takes ordering questions, {n} right in a row. The price is paid whether it lands or not.', { level: tr(name), n: LEVEL_STREAK[next] }),
    price: level === 3 ? undefined : { qumatessence: levelPrice(upgradePrice(id), next), essence: 0 },
    action: level === 3 ? undefined : say('Level to "{level}"', { level: tr(name) }),
    streak: LEVEL_STREAK[next],
    take: (r) => changeProgress(r, { levels: { ...progressOf(r).levels, [id]: next } }),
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
    ...learned.map((id) =>
      offer(id, tr(PASSIVES[id].name), say('It holds against ultraquantum hits too, for as long as it is active.'), id, say('Upgrade {name}', { name: tr(PASSIVES[id].name) }))
    ),
  ];
}

function cloudOffer(registry: Registry, id: string): Offer {
  const upgraded = progressOf(registry).upgraded.includes(id);
  const name = tr(MOVES[id].name);
  return {
    id,
    label: name,
    title: quantumName(registry, id),
    picture: { cloud: id },
    about: say('Raised in its ultraquantum form, it holds against ultraquantum hits too.'),
    status: upgraded ? say('You have its ultraquantum form.') : undefined,
    price: upgraded ? undefined : { ...upgradePrice(id), of: ESSENCES_OF[id] },
    action: upgraded ? undefined : say('Upgrade {name}', { name }),
    take: (r) => changeProgress(r, { upgraded: addTo(progressOf(r).upgraded, id) }),
  };
}

const beaten = (registry: Registry): Material[] =>
  progressOf(registry)
    .crystals.map(findMaterialByName)
    .filter((m): m is Material => !!m);

const carriedOf = (ids: string[]) => (registry: Registry) => known(registry).filter((id) => ids.includes(id)).map((id) => attackOffer(registry, id));

// Bloch opens the portals of the original worlds once, and closes and opens them for
// free after that (portals.ts).
function portalOffer(registry: Registry): Offer {
  const { portals, recipes } = progressOf(registry);
  const paid = portals !== 'unpaid';
  const open = portals === 'on';
  return {
    id: 'portals',
    label: say('Portals'),
    title: say('Portals'),
    picture: { portal: true },
    about: say('Each world of the original road then has a place where the air shines in rings. A small land lies behind it, and somewhere in it a golem made of a hybrid that you have. It keeps a part of a recipe. You have {n} of {of}.', { n: recipes.length, of: RECIPES.length }),
    status: open ? say('The portals are open.') : paid ? say('The portals are closed, and free to open.') : undefined,
    price: paid ? undefined : { qumatessence: PORTALS_COST, essence: 0 },
    action: open ? say('Close the portals') : say('Open the portals'),
    take: (r) => changeProgress(r, { portals: open ? 'off' : 'on' }),
  };
}

// Ultraposition Mode has all three quantum epochs, and Bloch leads to each of them.
function epochOffers(registry: Registry): Offer[] {
  const { epoch } = progressOf(registry);
  return ([1, 2, 3] as const).map((n) => ({
    id: `epoch${n}`,
    label: say('Quantum epoch {n}', { n }),
    title: say('Quantum epoch {n}', { n }),
    picture: { portal: true },
    about: say('The ultraquantum worlds as they are in this epoch, with all their guardians and golems on the road again. Each epoch is stronger than the one before, and so are you in the ultraquantum state.'),
    status: n === epoch ? say('You walk in this epoch.') : undefined,
    action: n === epoch ? undefined : say('Go to quantum epoch {n}', { n }),
    toLab: true,
    take: (r) => chooseQuantumEpoch(r as Parameters<typeof chooseQuantumEpoch>[0], n),
  }));
}

// A Fibonacci hybrid is listed from the first part of its recipe on, and offered with
// the whole recipe and its parent beaten. Its attack comes with it, in both forms.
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
              ? say('You have {n} of {of} parts of its recipe. The others are in the portals.', { n: found, of: worlds.length })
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

export const SHELVES: Partial<Record<GuardianQuoteId, Shelf>> = {
  noether: {
    world: 1,
    line: 'Turn the phase of every electron by the same angle, and nothing changes. This is a symmetry too, and what it conserves is the number of particles. Bring me the essence of a quasiparticle, and its attack will act on every branch of the superposition at once.',
    empty: '',
    offers: (r) => [coherenceOffer(r), ...known(r).filter((id) => kindOf(id) === 'basic' && !isCloud(id)).map((id) => attackOffer(r, id))],
  },
  bloch: {
    world: 2,
    line: 'A wave in a crystal is the same in every cell, up to a phase. So every place on my roads is also a place somewhere else, with another phase. I can open the way between them.',
    empty: '',
    offers: (r) => [portalOffer(r), ...(isUltraposition() ? epochOffers(r) : [])],
  },
  dresselhaus: {
    world: 3,
    line: 'The atoms stand where they stood. What is new is that all of them keep one phase together. Beat an ultraquantum crystal, and you can take its form.',
    empty: 'No ultraquantum crystal beaten yet. The ones that you beat join this list.',
    offers: (r) => beaten(r).filter((m) => !isHybridMaterial(m.name)).map((m) => crystalOffer(r, m, FORM_COST, m)),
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
    empty: 'I need two ultraquantum crystals that can be joined. Beat both, and their hybrid joins this list.',
    offers: (r) => [
      ...FIBONACCI_HYBRIDS.filter(({ worlds }) => partsFound(r, worlds) > 0).map((h) => fibonacciOffer(r, h)),
      ...combinableHybridResults(beaten(r)).map(({ result, parentA, parentB }) => crystalOffer(r, result, HYBRID_COST, combineMaterials(parentA, parentB))),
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
      return known(r).filter((id) => !isCloud(id) && hostable.has(id) && isUpgraded(r, id)).map((id) => levelOffer(r, id));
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

// The offers of a guardian, once its AI form has been beaten.
export function shelfOf(registry: Registry, guardian: string): Shelf | null {
  const shelf = SHELVES[guardian as GuardianQuoteId];
  return shelf && progressOf(registry).opened.includes(shelf.world) ? shelf : null;
}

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
      ? say('Costs {cost} qumatessence and {n} essence of {quasiparticle}. You hold {held}.', { ...words, held: held[of[0]] ?? 0 })
      : missing.length
        ? say('Costs {cost} qumatessence and {n} essence each of {quasiparticle}. You still need {missing}.', { ...words, missing: names(missing) })
        : say('Costs {cost} qumatessence and {n} essence each of {quasiparticle}. You have them all.', words);
  // The one essence that is hard to find by walking, told when it is the last one.
  return missing.join() === 'chargedAnyon' ? `${status} ${say('It lives in World 10 and behind the portals.')}` : status;
}
