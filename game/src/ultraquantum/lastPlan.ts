import { ANALYTIC_MOVE_IDS, MOVES, ULTIMATE_MOVE_IDS } from '../data/materials';
import { LAST_BLOW } from './rules';

// What The Quantum Intelligence throws in the last fight, one swing after the other:
// an ordinary attack, an Analytic one, a swing in which she gathers light, and the
// Ultimate that comes out of it. In the second stage each of the three nodes has its own
// part of this, and the third one gathers and strikes in turn. Without the scene, so that
// scripts/quantum-sim.mjs plays the same as the game (lastFight.ts).

export type LastKind = 'ordinary' | 'analytic' | 'ultimate';

export interface LastSwing {
  // The attack, null for an ordinary one, which is that of the quasiparticle.
  moveId: string | null;
  kind: LastKind;
  gathers: boolean;
  // A share of the attack's own strength. An Ultimate has ten times that of the others.
  power: number;
}

const AROUND: readonly (LastKind | 'gathers')[] = ['ordinary', 'analytic', 'gathers', 'ultimate'];

export class LastPlan {
  private swings = 0;
  // The Ultimate whose light is gathered.
  private ready: string | null = null;

  constructor(private readonly rng: () => number = Math.random) {}

  // A stage begins with an ordinary attack.
  begin() {
    this.swings = 0;
    this.ready = null;
  }

  // The next swing, of this node in the second stage.
  take(node: number | null = null): LastSwing {
    const step = node === null ? AROUND[this.swings++ % AROUND.length] : node < 2 ? AROUND[node] : this.ready ? 'ultimate' : 'gathers';
    if (step === 'ordinary') return { moveId: null, kind: step, gathers: false, power: LAST_BLOW.ordinary };
    if (step === 'analytic') return { moveId: this.pick(ANALYTIC_MOVE_IDS), kind: step, gathers: false, power: LAST_BLOW.analytic };
    const moveId = this.ready ?? this.pick(ULTIMATE_MOVE_IDS);
    this.ready = step === 'gathers' ? moveId : null;
    return { moveId, kind: 'ultimate', gathers: step === 'gathers', power: (LAST_BLOW.ultimate * MOVES.thermalFluctuation.power) / MOVES[moveId].power };
  }

  private pick(ids: readonly string[]): string {
    return ids[Math.floor(this.rng() * ids.length)];
  }
}
