import type Phaser from 'phaser';
import {
  KONDO_MOVE_IDS,
  ORDINARY_MOVE_IDS,
  RIVAL_ANALYTIC_IDS,
  RIVAL_ULTIMATE_IDS,
  MOVES,
  WORLD_CRYSTALS,
  allCrystals,
  findMaterialByName,
} from '../data/materials';
import { MAX_EPOCH } from '../data/balance';
import { newProgress } from '../data/edition';
import { FRANKLIN_PASSIVE_IDS } from '../data/passives';
import { hasSave, persistFromRegistry } from '../data/save';
import { OverworldScene } from '../scenes/OverworldScene';
import { changeScene } from '../ui/sceneChange';

// A run that stands where the Ultraquantum edition begins, for as long as the
// edition is hidden: the ten worlds walked three times, with what an ordinary
// player has by then (scripts/balance-sim.mjs). It fills the Story save of the
// edition where there is none, and a run that exists is only continued.
const STAT = 42;
const QUMATESSENCE = 15000;
const ALL_WORLDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export function finishedOriginal(): Record<string, unknown> {
  const road = { rivalDefeated: Object.fromEntries(ALL_WORLDS.map((w) => [w, true])), visitedWorlds: ALL_WORLDS };
  const beaten = ALL_WORLDS.slice(0, 9).flatMap((w) => WORLD_CRYSTALS[w] ?? []);
  return {
    superpositionMode: false,
    qumatessence: QUMATESSENCE,
    playerForm: findMaterialByName('Niobium'),
    playerStats: { quantumness: STAT, velocity: STAT, correlation: STAT },
    unlockedMoves: [...ORDINARY_MOVE_IDS, ...RIVAL_ANALYTIC_IDS, ...RIVAL_ULTIMATE_IDS, ...KONDO_MOVE_IDS],
    ultimateClassesUnlocked: Object.fromEntries(RIVAL_ULTIMATE_IDS.map((id) => [id, [MOVES[id].class]])),
    passivesUnlocked: [...FRANKLIN_PASSIVE_IDS],
    passiveSlotsByOwner: { franklin: 3 },
    kondoActiveMove: KONDO_MOVE_IDS[0],
    ...road,
    epoch: MAX_EPOCH,
    epochUnlocked: MAX_EPOCH,
    epochProgress: Object.fromEntries(Array.from({ length: MAX_EPOCH - 1 }, (_, i) => [i + 1, road])),
    metGuardians: OverworldScene.guardianRoster().map((g) => g.id),
    discoveredMaterials: allCrystals().map(({ name, type }) => ({ name, type })),
    defeatedMaterials: beaten.map(({ name, type }) => ({ name, type })),
    blochUnlockedWorlds: ALL_WORLDS,
    worldLoreSeen: ALL_WORLDS,
    storyBeatsSeen: ALL_WORLDS,
    ultraquantum: newProgress(),
  };
}

export function startRun(scene: Phaser.Scene, load: () => void) {
  load();
  if (!hasSave(false)) {
    const { registry } = scene.game;
    for (const [key, value] of Object.entries(finishedOriginal())) registry.set(key, value);
    persistFromRegistry(registry);
  }
  changeScene(scene, 'Hub');
}
