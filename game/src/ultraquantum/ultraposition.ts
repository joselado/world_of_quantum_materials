import { EDITION_CRYSTALS, MOVES, MOVE_COMPATIBILITY, PLAYER_MATERIAL, TUNABLE_MOVE_CLASSES, allCrystals, canHost, getPlayerMaterial, isHybridMaterial } from '../data/materials';
import { PASSIVES } from '../data/passives';
import type { MoveClass } from '../data/types';
import { FIBONACCI_WEAVE, isFibonacciHybrid } from './fibonacci';
import { CATACLYSM, MAELSTROM } from './moves';
import { ELASTIC_SCATTERING, kindOf, progressOf, upgradeKey } from './progress';
import { RECIPES } from './recipes';
import { MAX_COHERENCE } from './rules';

// Ultraposition Mode, the third mode of the edition: Superposition Mode with all of
// the edition open from the start. It is given anew wherever Superposition Mode gives
// its own part (OverworldScene, applySuperpositionUnlocks), so that a save of it
// always has everything there is, and leaves alone what the player chooses: which
// crystal and which impurity, what an attack carries and in which form, whether the portals are open, and what is beaten.

interface Registry {
  get: (key: string) => unknown;
  set: (key: string, value: unknown) => unknown;
}

const ALL_WORLDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export function openEverything(registry: Registry) {
  const moves = [...new Set([...((registry.get('unlockedMoves') as string[] | undefined) ?? []), MAELSTROM, CATACLYSM, FIBONACCI_WEAVE])];
  registry.set('unlockedMoves', moves);

  const crystals = [...allCrystals(), ...EDITION_CRYSTALS];
  registry.set('discoveredMaterials', crystals.map(({ name, type }) => ({ name, type })));
  const names = crystals.map((m) => m.name);
  const kinds = [...new Set(Object.values(MOVE_COMPATIBILITY).flat())] as MoveClass[];
  const known = moves.filter((id) => MOVES[id]);
  const carried = known.filter((id) => kindOf(id) !== 'basic');

  // Superposition Mode gives the third level to the attacks of the original game.
  registry.set('moveLevels', { ...(registry.get('moveLevels') as object | undefined), ...Object.fromEntries(known.map((id) => [id, 3])) });

  const progress = progressOf(registry);
  // A save that begins stands in the ultraquantum form of its first crystal.
  const begins = !registry.get('ultraquantum');
  // It has a random quasiparticle in each attack that carries a chosen one, as it has a
  // random crystal, impurity, cloud and abilities, all in their ultraquantum form.
  if (begins) {
    const { type } = getPlayerMaterial(registry);
    const hosted = TUNABLE_MOVE_CLASSES.filter((kind) => canHost(type, kind));
    registry.set('moveClassTuning', Object.fromEntries(carried.map((id) => [id, hosted[Math.floor(Math.random() * hosted.length)]])));
  }
  registry.set('ultraquantum', {
    ...progress,
    coherence: MAX_COHERENCE,
    opened: ALL_WORLDS,
    upgraded: [...known.filter((id) => kindOf(id) === 'basic'), ...carried.flatMap((id) => kinds.map((kind) => upgradeKey(id, kind))), ...Object.keys(PASSIVES), ELASTIC_SCATTERING],
    levels: Object.fromEntries(known.map((id) => [id, 3])),
    crystals: names,
    forms: [PLAYER_MATERIAL.name, ...names],
    impurities: names.filter((name) => !isHybridMaterial(name) && !isFibonacciHybrid(name)),
    form: begins ? getPlayerMaterial(registry).name : progress.form,
    impurity: begins ? ((registry.get('andersonDopant') as string | null) ?? null) : progress.impurity,
    recipes: RECIPES.map((part) => part.id),
    portals: progress.portals === 'unpaid' ? 'on' : progress.portals,
    // On from the start, and the panel at the ring of the last Lab changes it.
    permanent: begins || progress.permanent,
  });
}
