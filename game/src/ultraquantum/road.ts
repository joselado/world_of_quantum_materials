import { wasEpochCleared } from '../data/epochs';
import { MAX_EPOCH } from '../data/balance';
import { PUBLISHED, isUltraposition, type QuantumRoad, type Road } from '../data/edition';
import { persistFromRegistry } from '../data/save';
import { changeProgress, leaveLastLab, progressOf } from './progress';
import type { QuantumEpoch } from './rules';
import { EPOCH_END, GIFT, wasTold } from './story';

// The road through the ten ultraquantum worlds: which road is walked, what has
// fallen on it, and its three quantum epochs. The gates of a world, the door of
// the Lab and Bloch's table read `rivalDefeated` and `visitedWorlds` on both
// roads, so changing the road changes what stands there.

interface Registry {
  get: (key: string) => unknown;
  set: (key: string, value: unknown) => unknown;
  remove: (key: string) => unknown;
}

export const LAST_QUANTUM_EPOCH: QuantumEpoch = 3;

// The ultraquantum worlds open when the last epoch of the original ones is over, and
// from the start in the two modes that have everything unlocked.
export function roadIsEarned(registry: Pick<Registry, 'get'>): boolean {
  return isUltraposition() || !!registry.get('superpositionMode') || progressOf(registry).opened.length > 0 || progressOf(registry).told.length > 0 || progressOf(registry).walking || wasEpochCleared(registry, MAX_EPOCH);
}

// Whether Bloch leads there. While the edition is hidden he does in every run, so that
// the road can be tried from any save.
export const roadIsOpen = (registry: Registry): boolean => !PUBLISHED || roadIsEarned(registry);

const standing = (registry: Registry): Road => ({
  rivalDefeated: (registry.get('rivalDefeated') as Record<number, boolean>) ?? {},
  visitedWorlds: (registry.get('visitedWorlds') as number[]) ?? [],
});

function walk(registry: Registry, road: Road) {
  registry.set('rivalDefeated', road.rivalDefeated);
  registry.set('visitedWorlds', road.visitedWorlds);
  // The land the player stood on belongs to the other road.
  registry.remove('mapState');
}

// Changes from one road to the other. What stands in the fields goes to wait, and
// what waited stands there. The door of the Lab leads to the new road from then on.
export function changeRoad(registry: Registry) {
  leaveLastLab(registry);
  const progress = progressOf(registry);
  const left = standing(registry);
  registry.set('ultraquantum', { ...progress, walking: !progress.walking, away: left });
  walk(registry, progress.away);
  persistFromRegistry(registry);
}

// Once the last epoch of the original road is over and its ending was read at the map, the
// door of the Lab leads onto the second one, until the player has chosen a road: this one
// by entering it, or the first one in Bloch's table or by setting a golem up again. Before
// the ending is read the door leads back to where the player stood, and where there is no
// such place, as after a reload, it opens the road at once. In the two modes that have
// everything unlocked nobody has come to the end of the first road, so the door stays on it.
const CHOSEN = 'road-chosen';
const ENDING = 'ending-read';
export const doorOpensRoad = (registry: Registry): boolean => isRoadUnchosen(registry) && (!registry.get('mapState') || wasTold(registry, ENDING));

function isRoadUnchosen(registry: Registry): boolean {
  const { walking } = progressOf(registry);
  return !walking && !isUltraposition() && !registry.get('superpositionMode') && !wasTold(registry, GIFT.id) && !wasTold(registry, CHOSEN) && wasEpochCleared(registry, MAX_EPOCH);
}
const note = (registry: Registry, id: string) => changeProgress(registry, { told: [...progressOf(registry).told, id] });
// A trip with Bloch along the first road, or a golem of it that is set up again.
export function staysOnFirstRoad(registry: Registry) {
  if (isRoadUnchosen(registry)) note(registry, CHOSEN);
}
// The ending of the last epoch has come up at the map.
export function endingRead(registry: Registry) {
  if (isRoadUnchosen(registry) && !wasTold(registry, ENDING)) note(registry, ENDING);
}

// Whether the mirage of this world still stands on the road.
export function guardianStands(registry: Registry, world: number): boolean {
  return !progressOf(registry).passed.includes(world);
}

export function golemStands(registry: Registry, world: number): boolean {
  return !standing(registry).rivalDefeated[world];
}

const EVERY_WORLD = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const allFallen = () => Object.fromEntries(EVERY_WORLD.map((world) => [world, true]));

// The highest quantum epoch that Bloch leads to. Ultraposition Mode has all of them.
export function quantumEpochs(registry: Registry): QuantumEpoch {
  return isUltraposition() ? LAST_QUANTUM_EPOCH : progressOf(registry).unlocked;
}
export const quantumEpochOf = (registry: Registry): QuantumEpoch => progressOf(registry).epoch;

// What stands on the ultraquantum road in one of its epochs, whichever road and epoch is
// walked now. One that was never entered is untouched.
export function quantumRoadOf(registry: Registry, epoch: QuantumEpoch): QuantumRoad {
  const progress = progressOf(registry);
  if (epoch === progress.epoch) return { ...(progress.walking ? standing(registry) : progress.away), passed: progress.passed };
  const kept = progress.epochs[epoch];
  if (kept) return kept;
  // An epoch is only left behind once it has been walked to its end, but in
  // Ultraposition Mode, where each can be chosen from the start.
  if (epoch < progress.unlocked && !isUltraposition()) return { rivalDefeated: allFallen(), visitedWorlds: EVERY_WORLD, passed: EVERY_WORLD };
  return { rivalDefeated: {}, visitedWorlds: [], passed: [] };
}

// Once the last golem has fallen: the next quantum epoch begins at World 1, every
// road closed again, or goes on as it was left if it had begun before. False after the
// third, where the way leads to the last Lab.
export function beginNextQuantumEpoch(registry: Registry): boolean {
  const progress = progressOf(registry);
  if (progress.epoch >= LAST_QUANTUM_EPOCH || golemStands(registry, 10)) return false;
  const next = (progress.epoch + 1) as QuantumEpoch;
  registry.set('ultraquantum', { ...progress, unlocked: Math.max(progress.unlocked, next) as QuantumEpoch });
  chooseQuantumEpoch(registry, next);
  return true;
}

// Changes to another quantum epoch that has begun. Each keeps its own guardians, golems
// and visits, and is found again as it was left.
export function chooseQuantumEpoch(registry: Registry, epoch: QuantumEpoch) {
  leaveLastLab(registry);
  const progress = progressOf(registry);
  if (epoch === progress.epoch || epoch > quantumEpochs(registry)) return;
  const { [epoch]: _, ...epochs } = progress.epochs;
  const { passed, ...road } = quantumRoadOf(registry, epoch);
  epochs[progress.epoch] = quantumRoadOf(registry, progress.epoch);
  registry.set('ultraquantum', { ...progress, epoch, unlocked: Math.max(progress.unlocked, epoch) as QuantumEpoch, passed, epochs, away: progress.walking ? progress.away : road });
  if (progress.walking) walk(registry, road);
  persistFromRegistry(registry);
}

// The last Lab is open once the golem of World 10 has fallen in the third quantum
// epoch, and stays open for a player who was in it, also when that golem stands up again.
export function lastLabIsOpen(registry: Registry): boolean {
  const progress = progressOf(registry);
  if (isUltraposition() || progress.finished || progress.fallen.length > 0 || progress.told.includes('lab')) return true;
  return !!quantumRoadOf(registry, LAST_QUANTUM_EPOCH).rivalDefeated[10];
}

// After the ending the player walks the ultraquantum worlds with every one of them
// open, in each quantum epoch: the guardians and the golems have been met, and nobody
// holds the way. The chapters of the road count as told, also for a player of Ultraposition
// Mode who went straight to the last Lab: they ask who is calling, and the ending says it.
export function openWholeRoad(registry: Registry) {
  const progress = progressOf(registry);
  const open: QuantumRoad = { rivalDefeated: allFallen(), visitedWorlds: EVERY_WORLD, passed: EVERY_WORLD };
  const epochs = Object.fromEntries([1, 2, 3].filter((epoch) => epoch !== progress.epoch).map((epoch) => [epoch, open]));
  const told = [...new Set([...progress.told, GIFT.id, EPOCH_END[1].id, EPOCH_END[2].id])];
  registry.set('ultraquantum', { ...progress, told, met: true, finished: true, epochs, passed: EVERY_WORLD, walking: true, away: progress.walking ? progress.away : standing(registry) });
  walk(registry, { rivalDefeated: allFallen(), visitedWorlds: EVERY_WORLD });
  persistFromRegistry(registry);
}
