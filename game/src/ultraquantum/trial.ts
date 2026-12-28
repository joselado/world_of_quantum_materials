import type Phaser from 'phaser';
import { findMaterialByName } from '../data/materials';
import { setTrial, type UltraquantumProgress } from '../data/edition';
import { loadSave } from '../data/save';
import { changeScene } from '../ui/sceneChange';
import { MIN_COHERENCE, meterSize } from './rules';
import { announceShow } from './show';

// One fight to try the ultraquantum state with, from the title screen: niobium
// against graphene in World 4. A superconductor cannot host the plasmon of
// graphene, and graphene cannot host the Higgs mode of the condensate, so both
// sides have one attack with the type advantage and one without it.
//
// Both have the same Energy, Momentum and Lifetime, near where a player ends
// the third epoch, so what decides the fight is the state.
const PLAYER = 'Niobium';
const WILD = 'Graphene';
const WORLD = 4;
export const TRIAL_STAT = 40;
const MOVES = ['thermalFluctuation', 'tunnelStrike', 'higgsOscillation', 'skyfallBeam'];
const UPGRADED = ['tunnelStrike', 'higgsOscillation'];

// With `show` the same arena is only a stage for the attacks (show.ts).
export function startTrialFight(scene: Phaser.Scene, show = false) {
  announceShow(show);
  setTrial(true);
  const registry = scene.game.registry;
  // The first trial begins with a full meter, and the next ones with what the
  // last left in it.
  const kept = loadSave(false).ultraquantum;
  const coherence = kept?.coherence ?? MIN_COHERENCE;
  const progress: UltraquantumProgress = { meter: kept?.meter ?? meterSize(coherence), coherence, upgraded: UPGRADED };
  const loadout = {
    superpositionMode: false,
    epoch: 1,
    playerForm: findMaterialByName(PLAYER),
    playerStats: { quantumness: TRIAL_STAT, velocity: TRIAL_STAT, correlation: TRIAL_STAT },
    unlockedMoves: MOVES,
    moveLevels: {},
    carriedMoveLevels: {},
    moveClassTuning: {},
    kondoActiveMove: null,
    activePassivesByOwner: {},
    andersonDopant: null,
    // No life carried over from another fight: the battle then begins at full.
    playerHp: 0,
    ultraquantum: progress,
  };
  for (const [key, value] of Object.entries(loadout)) registry.set(key, value);
  changeScene(scene, 'Battle', { wild: findMaterialByName(WILD), world: WORLD, attackMultiplier: 1, isRival: false, ultraquantum: true, after: 'Title' }, 'facets');
}
