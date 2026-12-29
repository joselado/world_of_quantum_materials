import { allRivalsFallen } from '../data/epochs';
import { MAX_EPOCH } from '../data/balance';
import { isUltraposition, type Road } from '../data/edition';
import { persistFromRegistry } from '../data/save';
import { leaveLastLab, progressOf } from './progress';
import type { QuantumEpoch } from './rules';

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

// The ultraquantum worlds open when the last epoch of the original ones is over.
export function roadIsOpen(registry: Registry): boolean {
  return isUltraposition() || progressOf(registry).opened.length > 0 || progressOf(registry).told.length > 0 || progressOf(registry).walking || allRivalsFallen(registry, MAX_EPOCH);
}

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

// Whether the AI guardian of this world still stands on the road.
export function guardianStands(registry: Registry, world: number): boolean {
  return !progressOf(registry).passed.includes(world);
}

export function golemStands(registry: Registry, world: number): boolean {
  return !standing(registry).rivalDefeated[world];
}

// Once the last golem has fallen: the next quantum epoch begins at World 1, every
// road closed again. False after the third, where the way leads to the last Lab.
export function beginNextQuantumEpoch(registry: Registry): boolean {
  const progress = progressOf(registry);
  if (progress.epoch >= LAST_QUANTUM_EPOCH || golemStands(registry, 10)) return false;
  registry.set('ultraquantum', { ...progress, epoch: (progress.epoch + 1) as QuantumEpoch, passed: [] });
  walk(registry, { rivalDefeated: {}, visitedWorlds: [] });
  persistFromRegistry(registry);
  return true;
}

// In Ultraposition Mode every quantum epoch is open, and each begins at World 1 with
// its guardians and golems standing.
export function chooseQuantumEpoch(registry: Registry, epoch: QuantumEpoch) {
  leaveLastLab(registry);
  const progress = progressOf(registry);
  const fresh = { rivalDefeated: {}, visitedWorlds: [] };
  registry.set('ultraquantum', { ...progress, epoch, passed: [], away: progress.walking ? progress.away : fresh });
  if (progress.walking) walk(registry, { ...fresh, visitedWorlds: standing(registry).visitedWorlds });
  persistFromRegistry(registry);
}

// The last Lab is open once the golem of World 10 has fallen in the third quantum
// epoch, and stays open.
export function lastLabIsOpen(registry: Registry): boolean {
  const progress = progressOf(registry);
  if (isUltraposition() || progress.finished || progress.fallen.length > 0) return true;
  const { rivalDefeated } = progress.walking ? standing(registry) : progress.away;
  return progress.epoch === LAST_QUANTUM_EPOCH && !!rivalDefeated[10];
}

// After the ending the player walks the ultraquantum worlds with every one of them
// open: the guardians and the golems have been met, and nobody holds the way.
export function openWholeRoad(registry: Registry) {
  const progress = progressOf(registry);
  const all = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  registry.set('ultraquantum', { ...progress, met: true, finished: true, passed: all, walking: true, away: progress.walking ? progress.away : standing(registry) });
  walk(registry, { rivalDefeated: Object.fromEntries(all.map((world) => [world, true])), visitedWorlds: all });
  persistFromRegistry(registry);
}
