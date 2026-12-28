// The numbers of the ultraquantum state (dev_notes/DESIGN.md, the section on the
// Ultraquantum edition). Without Phaser, like data/balance.ts, so that a script
// can read them.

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

// What an attack takes from the meter, whatever its size.
export type AttackKind = 'basic' | 'analytic' | 'ultimate';
export const ATTACK_COST: Record<AttackKind, number> = { basic: 20, analytic: 120, ultimate: 400 };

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

// Meters are sums of thirds, so a level that should be enough may lie a hair
// below.
export const HAIR = 1e-6;
