import { ANALYTIC_MOVE_IDS, MOVES, ULTIMATE_MOVE_IDS } from '../data/materials';
import { ANALYTIC_SHAPES, ULTIMATE_SHAPES } from '../art/attackEffects';
import type { Move } from '../data/types';
import { progressOf } from './progress';
import { CATACLYSM_COST, CATACLYSM_POWER, MAELSTROM_COST, MAELSTROM_POWER } from './rules';

// The two new attacks, half as strong again as the others of their kind. Like
// those they carry the quasiparticle that the player chooses, and phonon at
// first. They stand in the tables of the game only while the edition is on, so
// the Qumatex, the docs and the shops of the present game know nothing of them.
export const MAELSTROM = 'maelstrom';
export const CATACLYSM = 'ultimateCataclysm';

const NEW: { move: Move; ids: string[]; shapes: typeof ANALYTIC_SHAPES; shape: 'maelstrom' | 'cataclysm'; world: number }[] = [
  { move: { id: MAELSTROM, name: 'Phonon Maelstrom', class: 'phonon', power: MAELSTROM_POWER, cost: MAELSTROM_COST }, ids: ANALYTIC_MOVE_IDS, shapes: ANALYTIC_SHAPES, shape: 'maelstrom', world: 4 },
  { move: { id: CATACLYSM, name: 'Phonon Cataclysm', class: 'phonon', power: CATACLYSM_POWER, cost: CATACLYSM_COST }, ids: ULTIMATE_MOVE_IDS, shapes: ULTIMATE_SHAPES, shape: 'cataclysm', world: 10 },
];

export function offerNewAttacks(on: boolean) {
  for (const { move, ids, shapes, shape } of NEW) {
    if (on === move.id in MOVES) continue;
    if (on) {
      MOVES[move.id] = move;
      shapes[move.id] = shape;
      ids.push(move.id);
    } else {
      delete MOVES[move.id];
      delete shapes[move.id];
      ids.splice(ids.indexOf(move.id), 1);
    }
  }
}

// On sale once the AI guardian of its world is beaten.
export function isNewAttackOnSale(registry: { get: (key: string) => unknown }, moveId: string): boolean {
  return NEW.some(({ move, world }) => move.id === moveId && progressOf(registry).opened.includes(world));
}
