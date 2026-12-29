import type Phaser from 'phaser';
import { KONDO_MOVE_IDS, MOVES as ALL_MOVES, PLAYER_MOVE_IDS, RIVAL_ULTIMATE_IDS, WORLD_CRYSTALS, allCrystals, findMaterialByName } from '../data/materials';
import { newProgress, setTrial, setUltraposition, type UltraquantumProgress } from '../data/edition';
import { FRANKLIN_PASSIVE_IDS, PASSIVE_MAX_SLOTS } from '../data/passives';
import { loadSave, persistFromRegistry } from '../data/save';
import type { Material } from '../data/types';
import { OverworldScene } from '../scenes/OverworldScene';
import { changeScene } from '../ui/sceneChange';
import { MIN_COHERENCE, meterSize } from './rules';
import { announceShow } from './show';
import { ALL_TIPS } from './tips';

// Places for the checks to start from (scripts/component-check.mjs), which no screen of
// the game leads to.
//
// One fight to try the ultraquantum state with, begun at the title screen: niobium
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

// Once the trial Lab has been opened, the fight is fought with what was taken
// there, against a crystal of any world.
//
// With `show` the same arena is only a stage for the attacks (show.ts).
export function startTrialFight(scene: Phaser.Scene, load: () => void, show = false) {
  announceShow(show);
  setTrial(true);
  // A trial is a story run, and the title screen comes back in Story Mode after it.
  setUltraposition(false);
  const registry = scene.game.registry;
  if (!show && loadSave(false).ultraquantum?.opened.length) {
    load();
    registry.set('playerHp', 0);
    const world = 1 + Math.floor(Math.random() * 10);
    const pool = WORLD_CRYSTALS[world]!;
    fight(scene, pool[Math.floor(Math.random() * pool.length)], world);
    return;
  }
  // The first trial begins with a full meter, and the next ones with what the
  // last left in it.
  const kept = loadSave(false).ultraquantum;
  const coherence = kept?.coherence ?? MIN_COHERENCE;
  const progress: UltraquantumProgress = { ...newProgress(), tips: ALL_TIPS, meter: kept?.meter ?? meterSize(coherence), coherence, upgraded: UPGRADED };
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
  fight(scene, findMaterialByName(WILD)!, WORLD);
}

const fight = (scene: Phaser.Scene, wild: Material, world: number) =>
  changeScene(scene, 'Battle', { wild, world, attackMultiplier: 1, isRival: false, ultraquantum: true, light: 'own', after: 'Title' }, 'facets');

// The Lab with the ultraquantum offers of all the guardians open and enough of
// everything to try them. What is taken there stays for the trial fights.
const LAB_QUMATESSENCE = 500000;
const LAB_ESSENCE = 20;
export function startTrialLab(scene: Phaser.Scene, load: () => void) {
  announceShow(false);
  setTrial(true);
  setUltraposition(false);
  const registry = scene.game.registry;
  load();
  if (!loadSave(false).ultraquantum?.opened.length) {
    const classes = [...new Set(Object.values(ALL_MOVES).map((m) => m.class))].filter((c) => c !== 'screening');
    const loadout = {
      superpositionMode: false,
      qumatessence: LAB_QUMATESSENCE,
      playerForm: findMaterialByName(PLAYER),
      playerStats: { quantumness: TRIAL_STAT, velocity: TRIAL_STAT, correlation: TRIAL_STAT },
      unlockedMoves: [...PLAYER_MOVE_IDS],
      moveLevels: {},
      carriedMoveLevels: {},
      passivesUnlocked: [...FRANKLIN_PASSIVE_IDS],
      passiveSlotsByOwner: { franklin: PASSIVE_MAX_SLOTS },
      kondoActiveMove: KONDO_MOVE_IDS[0],
      visitedWorlds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      metGuardians: OverworldScene.guardianRoster().map((g) => g.id),
      ultimateClassesUnlocked: Object.fromEntries(RIVAL_ULTIMATE_IDS.map((id) => [id, [ALL_MOVES[id].class]])),
      ultraquantum: {
        ...newProgress(),
        tips: ALL_TIPS,
        meter: meterSize(MIN_COHERENCE),
        opened: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        essence: Object.fromEntries(classes.map((c) => [c, LAB_ESSENCE])),
        crystals: allCrystals().map((m) => m.name),
      },
    };
    for (const [key, value] of Object.entries(loadout)) registry.set(key, value);
    persistFromRegistry(registry);
  }
  changeScene(scene, 'Hub');
}
