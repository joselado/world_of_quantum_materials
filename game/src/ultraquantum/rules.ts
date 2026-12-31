// The numbers of the Ultraquantum edition (dev_notes/DESIGN.md, the section on
// it). Without Phaser, like data/balance.ts, so that a script can read them.

import { MAX_STAT, battleStakeForWorld } from '../data/balance';
import type { DifficultyTier } from '../data/settings';
import type { Stats } from '../data/types';

// --- The meter --------------------------------------------------------------

export const MIN_COHERENCE = 1;
export const MAX_COHERENCE = 100;
const METER_AT_MIN = 100;
const METER_AT_MAX = 1000;

// The size of the meter, a straight line in Coherence.
export function meterSize(coherence: number): number {
  const c = Math.min(MAX_COHERENCE, Math.max(MIN_COHERENCE, coherence));
  return METER_AT_MIN + ((METER_AT_MAX - METER_AT_MIN) * (c - MIN_COHERENCE)) / (MAX_COHERENCE - MIN_COHERENCE);
}

// A right answer fills one third of the full meter, and each round in the state
// takes a tenth of it.
export const ANSWER_SHARE = 1 / 3;
export const ROUND_SHARE = 0.1;

// What an attack takes from the meter, whatever its size, and what part of it an
// ultraquantum crystal pays for its own attacks. A cloud counts as basic.
export type AttackKind = 'basic' | 'analytic' | 'ultimate';
export const ATTACK_COST: Record<AttackKind, number> = { basic: 20, analytic: 120, ultimate: 400 };
export const QUANTUM_FORM_SHARE = 0.5;

// --- The state ----------------------------------------------------------------

export type QuantumEpoch = 1 | 2 | 3;

// In the state the life is this many times larger, the bar and what is left of
// it.
export function lifeFactor(epoch: QuantumEpoch): number {
  return 4 * epoch;
}

// What an ultraquantum attack does over the normal one. With the type advantage
// the usual x2 comes on top of it.
export function attackFactor(epoch: QuantumEpoch, advantage: boolean): number {
  return (advantage ? 6 : 3) * epoch;
}

// How often a wild crystal throws the ultraquantum form of its attack. A golem
// always does.
export function wildAttackChance(epoch: QuantumEpoch): number {
  return epoch / 3;
}

// --- The enemies --------------------------------------------------------------

// The tier that a multiplier of the difficulty (data/balance.ts) belongs to.
export const tierOf = (difficulty: number): DifficultyTier => (difficulty < 1 ? 'bsc' : difficulty > 1 ? 'phd' : 'msc');

// Energy, Momentum and Lifetime of an enemy, a straight line from World 1 to
// World 10 in each quantum epoch, times a factor of the tier. The first line
// begins somewhat under where a player ends Epoch 3 of the original game, about 42
// in each at M.Sc. Who moves first, and how often, decides a fight this high up.
// So at Ph.D. the factor is smaller than the one of the original game, which would
// leave a player without a turn, and at B.Sc. a player with few points still has
// twice the Momentum of the enemy or more, which is a second swing. It stops at
// MAX_STAT. The numbers come from scripts/quantum-sim.mjs.
const ENEMY_STAT: Record<QuantumEpoch, readonly [number, number]> = { 1: [36, 44], 2: [40, 52], 3: [53, 70] };
const ENEMY_TIER: Record<DifficultyTier, number> = { bsc: 0.46, msc: 1, phd: 1.2 };
export function quantumEnemyStats(world: number, epoch: QuantumEpoch, difficulty: number): Stats {
  const [first, last] = ENEMY_STAT[epoch];
  const stat = Math.min(MAX_STAT, (first + ((last - first) * (world - 1)) / 9) * ENEMY_TIER[tierOf(difficulty)]);
  return { quantumness: stat, velocity: stat, correlation: stat };
}

// --- What a fight pays --------------------------------------------------------

// A wild win pays this many times what it pays in Epoch 1 of the original game, and
// so does a cloud of qumatessence on the ground.
const STAKE_FACTOR: Record<QuantumEpoch, number> = { 1: 10, 2: 20, 3: 40 };
export const quantumStakeFactor = (epoch: QuantumEpoch): number => STAKE_FACTOR[epoch];
export function quantumStake(world: number, epoch: QuantumEpoch): number {
  return battleStakeForWorld(world) * STAKE_FACTOR[epoch];
}

// The chance that a beaten wild crystal leaves one essence, of one of the
// quasiparticles of its attacks. A golem always leaves one.
export function essenceChance(inState: boolean): number {
  return inState ? 1 / 2 : 1 / 4;
}

// The tier in the strength of the attacks of a golem. It counts for more than in
// the numbers of the enemy above, which move little in these long fights: a B.Sc.
// player has time to answer wrongly, and a Ph.D. player, who rarely does, has to
// use a cloud or the state in time.
const GOLEM_TIER: Record<DifficultyTier, number> = { bsc: 0.16, msc: 1, phd: 1.7 };
export const tierPower = (difficulty: number) => GOLEM_TIER[tierOf(difficulty)];

// --- The mirages --------------------------------------------------------

// The parts of the life of a mirage, on the road and in the last Lab.
export const ROAD_SLOTS = 3;
export const LAB_SLOTS = 5;
export type GuardianFightKind = QuantumEpoch | 'lab';
// The life of one part, a straight line from World 1 to World 10 in each quantum
// epoch of the road and in the last Lab. The Ultimates that a player brings do the
// same in every world, so the lines rise only slowly. The parts are largest at
// Ph.D., where a player rarely misses an Ultimate and would empty a small one with
// each. In the last Lab the later guardians move before a Ph.D. player, and their
// parts are smaller for it, and at B.Sc. they are small enough for a player whose
// state ends before the fight does.
export const GUARDIAN_LIFE: Record<DifficultyTier, Record<GuardianFightKind, readonly [number, number]>> = {
  bsc: { 1: [80, 110], 2: [90, 140], 3: [170, 260], lab: [600, 700] },
  msc: { 1: [90, 130], 2: [130, 200], 3: [500, 750], lab: [800, 1100] },
  phd: { 1: [600, 650], 2: [620, 750], 3: [2200, 2800], lab: [3900, 2200] },
};
// The strength of its attacks in each tier, on top of the shares below.
export const GUARDIAN_POWER: Record<DifficultyTier, Record<GuardianFightKind, number>> = {
  bsc: { 1: 0.4, 2: 0.25, 3: 0.17, lab: 0.18 },
  msc: { 1: 0.86, 2: 0.84, 3: 0.86, lab: 0.87 },
  phd: { 1: 0.95, 2: 1.05, 3: 0.94, lab: 1.14 },
};
// What a wrong answer gives back, in parts: the one that was emptied, or a share of
// it, and in the last Lab the one before it too. A B.Sc. player answers wrongly more
// often, and it costs less on the road there.
export const WRONG_ANSWER: Record<DifficultyTier, Record<'road' | 'lab', number>> = {
  bsc: { road: 1 / 3, lab: 2 },
  msc: { road: 1, lab: 2 },
  phd: { road: 1, lab: 2 },
};

// What an attack of a mirage does, as a share of the same attack thrown by
// the player: a normal one on the road, and an ultraquantum one in each quantum
// epoch of the road and in the last Lab. Their fights are long, and an
// ultraquantum attack with the type advantage at its full strength would end them
// at once.
export const NORMAL_POWER: Record<QuantumEpoch, number> = { 1: 1.2, 2: 0.95, 3: 0.9 };
export const ROAD_POWER: Record<QuantumEpoch, number> = { 1: 0.26, 2: 0.43, 3: 0.3 };
export const LAB_POWER = 0.155;
// The abilities differ in how hard they are to answer, and this evens them out.
export const ABILITY_WEIGHT: Record<number, number> = { 1: 1, 2: 0.85, 3: 1.1, 4: 0.55, 5: 0.95, 6: 1.1, 7: 0.5, 8: 0.95, 9: 0.75, 10: 0.9 };
// The Analytic attack of Landau's mirage and the Ultimate of
// Skłodowska-Curie's, which every player sees coming, as a share of that again.
export const ANALYTIC_SHARE = 0.75;
export const ULTIMATE_SHARE = 0.2;

// --- The golems -------------------------------------------------------------

// The life of a golem in the state, a straight line from World 1 to World 10 in
// each quantum epoch, times a weight of the world. The Ultimates and the levels
// that a player brings from the original game do the same in every world, so the
// line is nearly flat, except in the second quantum epoch, on whose road the first
// ultraquantum Ultimate comes. The weight is small where few crystals can host
// what the golem of the world throws, which makes it the harder one.
const GOLEM_WEIGHT: Record<number, number> = { 1: 1.05, 2: 1.1, 3: 0.85, 4: 0.9, 5: 0.9, 6: 1, 7: 0.8, 8: 0.85, 9: 1.1, 10: 1.05 };
const GOLEM_LIFE: Record<QuantumEpoch, readonly [number, number]> = { 1: [1450, 1300], 2: [1500, 3200], 3: [5800, 7000] };
export function golemLife(world: number, epoch: QuantumEpoch): number {
  const [first, last] = GOLEM_LIFE[epoch];
  return Math.round((first + ((last - first) * (world - 1)) / 9) * GOLEM_WEIGHT[world]);
}
// The three stages of the one in World 10, as shares of it.
export const STAGE_LIFE: Record<1 | 2 | 3, number> = { 1: 0.5, 2: 0.3, 3: 0.5 };
// Its attacks, as a share of the same ones thrown by the player, and what is left
// of that in World 10, where the fight has three stages, and for a golem that is
// made of a hybrid, whose Hybrid Aura strengthens all it does.
export const GOLEM_POWER: Record<QuantumEpoch, number> = { 1: 0.19, 2: 0.25, 3: 0.33 };
export const BOSS_SHARE = 0.5;
export const HYBRID_GOLEM_SHARE = 0.3;

// --- Prices -------------------------------------------------------------------

export interface Price {
  qumatessence: number;
  // So many of each kind that it takes.
  essence: number;
}
// The ultraquantum form of an attack takes essence of its quasiparticle. A cloud
// and a passive take a combination, some of each quasiparticle behind their
// physics (progress.ts, ESSENCES_OF).
export const UPGRADE_PRICE: Record<AttackKind | 'cloud', Price> = {
  basic: { qumatessence: 1000, essence: 1 },
  analytic: { qumatessence: 4000, essence: 2 },
  ultimate: { qumatessence: 15000, essence: 3 },
  cloud: { qumatessence: 3500, essence: 1 },
};
// Maelstrom and Cataclysm are half as strong again as the others of their kind,
// and so is the price of their ultraquantum form.
export const NEW_ATTACK_UPGRADE = 1.5;
export const MAELSTROM_POWER = 15;
export const CATACLYSM_POWER = 150;
export const MAELSTROM_COST = 10 * quantumStake(4, 1);
export const CATACLYSM_COST = 20 * quantumStake(10, 1);

// The ultraquantum form of a passive, for each slot that it takes, and the
// passive that only the edition has.
export const PASSIVE_UPGRADE_PER_SLOT = 4000;
export const PASSIVE_ESSENCE = 1;
export const ELASTIC_SCATTERING_COST = 20000;

// To become an ultraquantum crystal, an ultraquantum hybrid, or to dope one in.
export const FORM_COST = 3000;
export const HYBRID_COST = 9000;
export const IMPURITY_COST = 4000;

// Bloch opens the portals once, and closes and opens them for free after that.
export const PORTALS_COST = 5000;
// A Fibonacci hybrid takes the essences of its two phases as well.
export const FIBONACCI_PRICE: Price = { qumatessence: 20000, essence: 3 };

// A level of Feynman on an ultraquantum attack costs half of what its
// ultraquantum form costs in qumatessence, times the level, and takes this many
// ordering questions in a row.
export function levelPrice(upgrade: Price, level: 1 | 2 | 3): number {
  return (upgrade.qumatessence / 2) * level;
}
export const LEVEL_STREAK: Record<1 | 2 | 3, number> = { 1: 1, 2: 2, 3: 3 };

// Meters are sums of thirds, so a level that should be enough may lie a hair
// below.
export const HAIR = 1e-6;

// --- The last fight -------------------------------------------------------------

// The life of each stage over that of the boss at the end of World 10, and the
// part of it that a round has to take at least, or all of it is repaired. In the
// third stage the part counts for each attack, and a stronger one opens a
// question. The numbers come from scripts/quantum-sim.mjs.
export const LAST_LIFE: Record<1 | 2 | 3, number> = { 1: 3, 2: 4, 3: 4 };
export const LAST_THRESHOLD: Record<1 | 2 | 3, number> = { 1: 0.08, 2: 0.08, 3: 0.07 };
// The strength of one attack of each stage. The second strikes
// three times with it.
export const LAST_STRENGTH: Record<1 | 2 | 3, number> = { 1: 0.45, 2: 0.12, 3: 0.34 };
// What each kind of attack does of it. She gathers light for one swing before an
// Ultimate, so four swings together do a little more than four equal ones.
export const LAST_BLOW: Record<'ordinary' | 'analytic' | 'ultimate', number> = { ordinary: 0.85, analytic: 1.3, ultimate: 2.5 };
// What the tier of the difficulty makes of it, over what it makes of the statistics.
export const LAST_TIER: Record<'bsc' | 'msc' | 'phd', number> = { bsc: 1, msc: 1, phd: 1.15 };
// The right answers in a row that the third stage takes, one for each world, and
// the part of the player's life that comes back with each.
export const LAST_QUESTIONS = 10;
export const LAST_MEND = 0.2;
// How many questions of a world it asks in turn, by the tier of the difficulty. A
// question that comes back has shown its order before, so with fewer of them the
// whole road is learned sooner.
export const LAST_POOL: Record<'bsc' | 'msc' | 'phd', number> = { bsc: 2, msc: 3, phd: 6 };
