import { DIFFICULTY_MULTIPLIERS, MOVE_LEVEL_MULTIPLIERS } from '../data/balance';
import { DEFAULT_DIFFICULTY_TIER, type DifficultyTier } from '../data/settings';
import { newProgress, type UltraquantumProgress } from '../data/edition';
import {
  ANALYTIC_MOVE_IDS,
  KONDO_MOVE_IDS,
  MOVES,
  MOVE_LEVEL_NAMES,
  ULTIMATE_MOVE_IDS,
  compatibleMoves,
  effectiveMovePower,
  findMaterialByName,
  getMoveLevel,
  getPlayerMaterial,
  getTunedMoveClass,
  moveShapeName,
  quasiparticleLabel,
  tunedMoveDisplayName,
  type MoveLevel,
} from '../data/materials';
import { persistFromRegistry } from '../data/save';
import type { MoveClass } from '../data/types';
import { composed, say, sourceOf, tr } from '../i18n';
import { cloudDescription } from '../scenes/panels/cloudDescription';
import { ATTACK_COST, ELASTIC_SCATTERING_COST, NEW_ATTACK_UPGRADE, PASSIVE_ESSENCE, PASSIVE_UPGRADE_PER_SLOT, QUANTUM_FORM_SHARE, UPGRADE_PRICE, attackFactor, type AttackKind, type Price, type QuantumEpoch } from './rules';
import { PASSIVES } from '../data/passives';

// What a run has of the edition, read and written in the registry, and what
// follows from it for an attack of the player. The fight (battle.ts) and the
// offers of the guardians (upgradePanel.ts) both ask here.

// The multiplier of the difficulty that the player has chosen.
export const difficultyOf = (registry: Pick<Registry, 'get'>) => DIFFICULTY_MULTIPLIERS[(registry.get('difficultyTier') as DifficultyTier) ?? DEFAULT_DIFFICULTY_TIER];

interface Registry {
  get: (key: string) => unknown;
  set: (key: string, value: unknown) => unknown;
}

export function progressOf(registry: Pick<Registry, 'get'>): UltraquantumProgress {
  return (registry.get('ultraquantum') as UltraquantumProgress | null) ?? newProgress();
}

export function changeProgress(registry: Registry, change: Partial<UltraquantumProgress>) {
  registry.set('ultraquantum', { ...progressOf(registry), ...change });
  persistFromRegistry(registry);
}

// Whether the door of the player's own Lab leads back into the land of the last one,
// and what makes it lead to the road again.
export const isInLastLab = (registry: Pick<Registry, 'get'>) => !!progressOf(registry).land?.inside;
export function leaveLastLab(registry: Registry) {
  const { land } = progressOf(registry);
  if (land?.inside) changeProgress(registry, { land: { ...land, inside: false } });
}

export function kindOf(moveId: string): AttackKind {
  return ANALYTIC_MOVE_IDS.includes(moveId) ? 'analytic' : ULTIMATE_MOVE_IDS.includes(moveId) ? 'ultimate' : 'basic';
}
// The ability of Franklin that only the edition has: a round in the state takes
// nothing from the meter.
export const ELASTIC_SCATTERING = 'elasticScattering';

export const isCloud = (moveId: string) => KONDO_MOVE_IDS.includes(moveId);

// The name an ultraquantum form is kept under. An attack that carries a chosen
// quasiparticle has one form for each of them, since each takes essence of its
// own.
export function upgradeKey(moveId: string, carrying: MoveClass): string {
  return kindOf(moveId) === 'basic' ? moveId : `${moveId} ${carrying}`;
}

export function isUpgraded(registry: Pick<Registry, 'get'>, moveId: string): boolean {
  return progressOf(registry).upgraded.includes(upgradeKey(moveId, getTunedMoveClass(registry, moveId)));
}

export function upgradePrice(moveId: string): Price {
  if (isCloud(moveId)) return UPGRADE_PRICE.cloud;
  const { qumatessence, essence } = UPGRADE_PRICE[kindOf(moveId)];
  return { qumatessence: MOVES[moveId].cost ? qumatessence * NEW_ATTACK_UPGRADE : qumatessence, essence };
}
export function passivePrice(id: string): Price {
  return { qumatessence: id === ELASTIC_SCATTERING ? ELASTIC_SCATTERING_COST : PASSIVES[id].slots * PASSIVE_UPGRADE_PER_SLOT, essence: PASSIVE_ESSENCE };
}

// The combination of essences that a cloud or a passive takes, of the
// quasiparticles behind its physics.
export const ESSENCES_OF: Record<string, MoveClass[]> = {
  // Carriers of spin without charge.
  spinScreening: ['magnon', 'spinon', 'triplon'],
  // Carriers of charge, and the collective mode of the charge.
  chargeScreening: ['electron', 'chargedAnyon', 'plasmon'],
  // Modes of a broken symmetry, of the lattice, of the spins and of the amplitude.
  symmetryCloud: ['phonon', 'magnon', 'higgs'],
  // The electrons and the spin of the moment bind, and become heavy.
  restoringCloud: ['electron', 'spinon', 'heavyFermion'],
  // At the quantum critical point of a heavy fermion metal the spins fluctuate
  // and the amplitude mode goes soft.
  anomalousCloud: ['magnon', 'higgs', 'heavyFermion'],
  // The electrons absorb the X-rays, and the vibrations scatter them away.
  fractionalGuard: ['electron', 'phonon'],
  // A spiral of spins and a wave in the lattice both give satellite peaks.
  anyonEcho: ['magnon', 'phonon'],
  // Vibrations scatter diffusely, and spinons give a continuum without peaks.
  edgeCurrent: ['phonon', 'spinon'],
  // States of an end and of an edge, whose tail into the bulk never reaches zero.
  lastScattering: ['chiral', 'helical', 'majorana'],
  // The plasma of the electrons reflects, and a superconductor below its gap.
  fullReflection: ['electron', 'higgs', 'plasmon'],
  // Quantum Hall and quantum spin Hall states, which carry a current without loss.
  [ELASTIC_SCATTERING]: ['chiral', 'helical', 'chargedAnyon'],
};

// The power of the ultraquantum form of an attack at a level of Feynman, before the usual x2.
export function quantumPower(moveId: string, level: number, epoch: QuantumEpoch, advantage = false): number {
  return MOVES[moveId].power * MOVE_LEVEL_MULTIPLIERS[level] * attackFactor(epoch, advantage);
}

// The level that an ultraquantum attack is thrown at, which is the player's choice
// among the ones it has earned. An ultraquantum cloud is as strong as the cloud itself.
export function quantumLevel(registry: Pick<Registry, 'get'>, moveId: string): MoveLevel {
  if (isCloud(moveId)) return getMoveLevel(registry, moveId);
  const earned = earnedLevel(registry, moveId);
  return Math.min(progressOf(registry).carried[moveId] ?? earned, earned) as MoveLevel;
}
export const earnedLevel = (registry: Pick<Registry, 'get'>, moveId: string): MoveLevel => progressOf(registry).levels[moveId] ?? 0;

// Whether the player is an ultraquantum crystal now, and whether the impurity in
// it is one.
export function isQuantumCrystal(registry: Pick<Registry, 'get'>): boolean {
  return progressOf(registry).form === getPlayerMaterial(registry).name;
}
export function hasQuantumImpurity(registry: Pick<Registry, 'get'>): boolean {
  const { impurity } = progressOf(registry);
  return impurity !== null && impurity === registry.get('andersonDopant');
}

// An attack is the player's own when the crystal itself hosts its quasiparticle,
// and not only the impurity in it. A cloud is always the player's own.
export function isOwn(registry: Pick<Registry, 'get'>, moveId: string): boolean {
  return isCloud(moveId) || compatibleMoves(getPlayerMaterial(registry)).includes(moveId);
}

// Whether the player has its ultraquantum form. An
// ordinary impurity gives the crystal only normal attacks. An ultraquantum one
// brings the ultraquantum form of its own attacks, bought or not.
export function hasQuantumForm(registry: Pick<Registry, 'get'>, moveId: string): boolean {
  const doped = hasQuantumImpurity(registry);
  if (doped && impurityMoves(progressOf(registry).impurity!).includes(moveId)) return true;
  return isUpgraded(registry, moveId) && (doped || isOwn(registry, moveId));
}
// A move has one form at a time, the one chosen on its switch (moveForms.ts): in the state
// it is thrown in this one alone. Outside the state there is one branch only, and every
// move is a normal one.
export const throwsQuantum = (registry: Pick<Registry, 'get'>, moveId: string): boolean => hasQuantumForm(registry, moveId) && !progressOf(registry).normal.includes(moveId);
export const chooseForm = (registry: Registry, moveId: string, quantum: boolean) => {
  const others = progressOf(registry).normal.filter((id) => id !== moveId);
  changeProgress(registry, { normal: quantum ? others : [...others, moveId] });
};
export const impurityMoves = (name: string): string[] => findMaterialByName(name)?.moves ?? [];

// What the ultraquantum form takes from the meter.
export function meterCost(registry: Pick<Registry, 'get'>, moveId: string): number {
  return ATTACK_COST[kindOf(moveId)] * (isQuantumCrystal(registry) && isOwn(registry, moveId) ? QUANTUM_FORM_SHARE : 1);
}

// The name of an attack without its level, for the quasiparticle it is tuned to or for
// another one.
export const bareName = (registry: Pick<Registry, 'get'>, moveId: string, carrying?: MoveClass): string =>
  tr(carrying ? `${quasiparticleLabel(carrying)} ${moveShapeName(moveId)}` : tunedMoveDisplayName(registry, moveId));

// The name of the ultraquantum form of an attack of the player: UQ in front, and
// Infinite cut short.
export function quantumName(registry: Pick<Registry, 'get'>, moveId: string, level = quantumLevel(registry, moveId), carrying?: MoveClass): string {
  const move = isCloud(moveId) ? tr(MOVES[moveId].name) : bareName(registry, moveId, carrying);
  return say('UQ {move}', { move: level === 3 ? say('Inf. {move}', { move }) : level ? say('{level} {move}', { level: MOVE_LEVEL_NAMES[level], move }) : move });
}

// What a move is worth in the form that it has now, as `moveFact` of the ordinary panes
// says it, with what the ultraquantum form takes from the meter. A meter that stays full
// gives nothing away. `brief` leaves out what a cloud does in both of its forms.
export function formFact(registry: Pick<Registry, 'get'>, moveId: string, brief = false): string {
  const quantum = throwsQuantum(registry, moveId);
  const { epoch, permanent } = progressOf(registry);
  const level = quantum ? quantumLevel(registry, moveId) : getMoveLevel(registry, moveId);
  const power = Math.round(quantum ? quantumPower(moveId, level, epoch) : effectiveMovePower(registry, moveId));
  const parts = isCloud(moveId)
    ? [...(brief ? [] : [cloudDescription(moveId, level)]), quantum ? say('It holds against ultraquantum hits too.') : say('Ultraquantum hits pass through it.')]
    : [say('{particle} carrier. Power {power}.', { particle: quasiparticleLabel(getTunedMoveClass(registry, moveId)), power })];
  if (quantum && !permanent) parts.push(say('Takes {n} from the meter.', { n: meterCost(registry, moveId) }));
  return composed(parts.map(tr).join(' '), parts.map((part) => sourceOf(part) ?? part).join(' '));
}
