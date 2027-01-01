import type { Material, MaterialType, MoveClass, Stats } from './types';
import { PLAYER_MATERIAL, DEFAULT_STATS, MOVES, TYPE_LOOK, findMaterialByName, findFormByName, allCrystals, isHybridMaterial } from './materials';
import { wildHpForWorld, clampEpoch, DEFAULT_EPOCH, MAX_EPOCH } from './balance';
import type { Epoch } from './balance';
import {
  DEFAULT_ENCOUNTER_DENSITY,
  DENSITY_PRESETS,
  defaultFontScale,
  DEFAULT_MUSIC_STYLE,
  DEFAULT_VOLUME,
  MUSIC_VOLUME_PRESETS,
  SFX_VOLUME_PRESETS,
  MUSIC_STYLE_PRESETS,
  DEFAULT_DIFFICULTY_TIER,
  DIFFICULTY_TIER_PRESETS,
  DEFAULT_WORLD_SIZE,
  WORLD_SIZE_PRESETS,
  DEFAULT_TOUCH_CONTROLS,
  TOUCH_CONTROLS_PRESETS,
  DEFAULT_TUTORIAL_TIPS,
  defaultStoryScreens,
  DEFAULT_STORY_LENGTH,
  STORY_LENGTH_PRESETS,
} from './settings';
import type { MusicStyle, DifficultyTier, WorldSizeId, TouchControlsMode, StoryLength } from './settings';
import { PASSIVE_MAX_SLOTS, PASSIVE_OWNERS, passiveSlotsUsed } from './passives';
import type { ActivePassivesByOwner, PassiveSlotsByOwner } from './passives';
import { clearedProgress, finishedStory, type EpochProgressMap } from './epochs';
import { edition, progressFrom, saveSuffix, type UltraquantumProgress } from './edition';

// Two independent localStorage-backed save slots, one per starting mode
// (Story Mode / Superposition Mode -- see the `superpositionMode` field
// below), no cloud sync (matches DESIGN.md §7). Story and Superposition
// progress must never mix: Superposition Mode bypasses normal unlock
// gating everywhere (every crystal/hybrid/impurity offered regardless of
// what's been defeated, every world pre-marked visited, stats re-leveled on
// every world entry), so a save written under one mode would be exploitable
// if it could ever be resumed under the other's rules. TitleScene reads the
// selected mode's slot at boot (and again on every mode-picker switch) into
// the Phaser registry, the runtime source of truth every scene already
// reads/writes; persistFromRegistry() is then called after each registry
// mutation that should survive a reload (token pickup, move purchase, rival
// defeat, battle outcome), routing the write to whichever slot matches the
// registry's own current `superpositionMode` flag, so the two never drift
// far apart.
const STORY_SAVE_KEY = 'qm-rpg-save-story-v1';
const SUPERPOSITION_SAVE_KEY = 'qm-rpg-save-superposition-v1';

// A slot the browser refused to write (blocked or full storage), as it would
// have been stored. Read in place of the stored one for as long as the page
// lives, so that only a reload loses the progress and not a visit to the
// title screen, which loads its slot again.
const unwritten = new Map<string, string>();

function readSlot(key: string): string | null {
  return unwritten.get(key) ?? localStorage.getItem(key);
}

// Both versions of the game write a run to the same slot. Only what the Ultraquantum
// edition has for itself, its trials and its third mode, goes to slots of its own
// (data/edition.ts).
function saveKeyFor(superposition: boolean): string {
  return (superposition ? SUPERPOSITION_SAVE_KEY : STORY_SAVE_KEY) + saveSuffix();
}

export interface DiscoveredMaterial {
  name: string;
  type: MaterialType;
}

export interface SaveData {
  qumatessence: number;
  unlockedMoves: string[];
  playerHp: number;
  rivalDefeated: Record<number, boolean>;
  // Which pass over the ten worlds this run is on (data/balance.ts's Epoch,
  // data/epochs.ts for the state): 1 for the game as first played. Scales
  // every opponent's stats and every stake, and decides what the rivals
  // throw. Each epoch keeps its own progress: `rivalDefeated` above and
  // `visitedWorlds` below are the current epoch's, and `epochProgress` holds
  // the same pair for every other epoch entered, swapped in and out by
  // data/epochs.ts's switchEpoch. `epochUnlocked` is the highest epoch ever
  // begun -- raised one at a time from the map at the end of World 10 once
  // all ten rivals of the latest one have fallen -- and Bloch folds the
  // player between the epochs up to it. All three have begun in Superposition Mode.
  epoch: Epoch;
  epochUnlocked: Epoch;
  epochProgress: EpochProgressMap;
  // The highest epoch all ten rivals of which had fallen when one of them was stood up
  // again (data/epochs.ts's keepClearedEpoch), 0 before that.
  clearedEpoch: number;
  discoveredMaterials: DiscoveredMaterial[];
  // Added alongside the stats/teleport/transmutation batch:
  playerStats: Stats;
  visitedWorlds: number[];
  defeatedMaterials: DiscoveredMaterial[];
  playerForm: Material | null; // null = still the default PLAYER_MATERIAL (Silicon)
  // Guardian ids (WORLD_GUARDIANS' `id` field) the player has opened the panel
  // of at least once -- decides which guardians stand in the Lab as their own
  // clickable avatar (HubScene.spawnGuardianAvatars), so the room only offers
  // guardians actually met rather than every guardian in the game. A save with
  // no entry for this field opens an empty Lab, which is the same thing a new
  // save shows.
  metGuardians: string[];
  // Which contextual tutorial tips (data/tutorial.ts's TutorialTipId) have
  // already fired -- each one plays once, the first time its own feature
  // becomes relevant (HubScene.maybeShowLabTip, OverworldScene
  // .showTutorialTip), rather than one paged sequence up front. Also what
  // the Lab's Tutorial station gates those topics on in Story Mode
  // (data/tutorial.ts's `visibleTutorialPages`) -- a tip that hasn't fired
  // yet isn't in its topic menu either.
  tutorialTipsSeen: string[];
  // Which worlds' entry lore screen (data/worldLore.ts's WORLD_LORE, shown
  // by OverworldScene on first entering that world) has already played --
  // deliberately its own field, not folded into `visitedWorlds`, because
  // Superposition Mode's applySuperpositionLeveling pre-seeds
  // `visitedWorlds` with every built world on entry, which would wrongly
  // suppress every world's lore screen at once if this reused that list.
  worldLoreSeen: number[];
  // Which worlds' release beat (data/story.ts's STORY_BEATS, keyed by the
  // world whose rival has fallen) has been told. Once per save, like the lore
  // above and whatever the epoch: a pass crossed again, or a rival beaten
  // again, tells nothing new. A world missing here whose rival stands beaten
  // still owes its beat, which the next world's first entry then tells
  // (OverworldScene.create).
  storyBeatsSeen: number[];
  // Title-screen toggle (TitleScene), "Superposition Mode" -- a testing/
  // exploration aid, not part of the normal progression. While on,
  // OverworldScene.create() re-levels the player's stats/moves/HP to match
  // enemyStatsForWorld() on every world entry, pre-seeds `visitedWorlds`
  // with every BUILT_WORLDS entry so Bloch's existing teleport hub (no
  // separate warp UI needed) can fold the player to any world immediately,
  // and Dresselhaus/Majorana/Anderson's panels offer every crystal/hybrid
  // pairing rather than only ones actually defeated. Also doubles as the
  // save-routing key: this field, read off the registry (not this struct),
  // is what saveKeyFor()/persistFromRegistry() use to decide which of the
  // two localStorage slots above a given write belongs to, so it is always
  // forced to match the slot a given SaveData was actually loaded from
  // (see loadSave()) rather than trusted from the stored blob alone.
  superpositionMode: boolean;
  // The Lab's Settings station (scenes/panels/hubStations.ts's showSettingsPanel): the
  // per-corridor-row chance a wild crystal spawns, one of data/settings.ts's
  // DENSITY_PRESETS. Only affects maps generated after the change (a fresh
  // world entry/regenerate), not the map the player is currently standing
  // on -- including the standing population respawns refill that map toward,
  // which is counted once at generation rather than re-read live.
  encounterDensity: number;
  // Same Settings panel, second row: the multiplier ui/text.ts's fontPx()
  // applies to every scene's authored base px size, one of data/settings.ts's
  // FONT_SCALE_PRESETS. Unlike encounterDensity this takes effect immediately
  // (read live on every fontPx() call), not just on the next map generation.
  // The one setting whose default depends on the device: a save that has
  // never picked one starts at defaultFontScale(), 'Large' on a handheld and
  // 'Normal' anywhere else.
  fontScale: number;
  // Same Settings panel, third row: which of data/settings.ts's
  // MUSIC_STYLE_PRESETS (audio/music.ts's SCORES or audio/modernScores.ts) the
  // MusicEngine draws from. Applies immediately (MusicEngine.setStyle
  // restarts whatever's currently playing in the new style).
  musicStyle: MusicStyle;
  // The same panel's two volumes, each one of data/settings.ts's
  // MUSIC_VOLUME_PRESETS / SFX_VOLUME_PRESETS, a gain from 0 to 1. Applied
  // immediately (MusicEngine.setVolumes).
  musicVolume: number;
  sfxVolume: number;
  // Same Settings panel, fourth row: which of data/settings.ts's
  // DIFFICULTY_TIER_PRESETS scales data/balance.ts's enemyStatsForWorld
  // (DIFFICULTY_MULTIPLIERS). Unlike the three settings above, meant to be
  // revisited mid-playthrough -- BattleScene/OverworldScene both read it
  // live on every fight/re-level rather than caching it, so a change here
  // applies to the player's very next battle.
  difficultyTier: DifficultyTier;
  // Same Settings panel, fifth row: how big a world is built, one of
  // data/settings.ts's WORLD_SIZE_PRESETS. Like encounterDensity above it,
  // this is read at map-generation time, so it applies to the next world
  // entered rather than to the one the player is standing in.
  worldSize: WorldSizeId;
  // Same Settings panel, sixth row: whether the overworld's on-screen walking
  // arrows are drawn, one of data/settings.ts's TOUCH_CONTROLS_PRESETS
  // ('auto' resolves per device via touchControlsActive). Read live by
  // OverworldScene/BattleScene, so a change here lands on the next world
  // entry and the next end-of-battle prompt without a restart.
  touchControls: TouchControlsMode;
  // Same Settings panel, Story category: whether the contextual tutorial tips
  // and the story screens (world-entry lore, rival taunt, between-worlds beat)
  // stop play to be read, data/settings.ts's ON_OFF_PRESETS. Off suppresses
  // the screen only -- its trigger still marks `tutorialTipsSeen`/
  // `worldLoreSeen`/`storyBeatsSeen` on the way past, so the Lab's Tutorial
  // and Story stations unmask on the same schedule either way and hold the
  // skipped text. Read live by OverworldScene/HubScene, so a change lands on
  // the next screen either would have shown. `storyScreensEnabled` is the one
  // setting whose default depends on the slot (see settings.ts's defaultStoryScreens): on
  // for Story Mode, off for Superposition Mode.
  tutorialTipsEnabled: boolean;
  storyScreensEnabled: boolean;
  // Same Story category, the "Text Length" row: whether those story screens
  // and tutorial popups read their Brief or their Detailed text
  // (data/settings.ts's STORY_LENGTH_PRESETS). Read live at the moment a
  // screen opens, so a change lands on the next one.
  storyLength: StoryLength;
  // Which of Kondo's five screening-class moves (data/materials.ts's
  // KONDO_MOVE_IDS) is currently the active/usable one -- null until the
  // player picks one for the first time in OverworldScene.showKondoPanel.
  // All five can be bought independently (they stay in unlockedMoves
  // regardless), but getBattleMoves only ever surfaces this one.
  kondoActiveMove: string | null;
  // Every passive ability the player has ever bought, flat across every
  // owner (data/passives.ts's PassiveOwner) since passive ids are globally
  // unique across PASSIVES -- the same "buy several, keep a few active,
  // switch by revisiting the guardian" shape as Kondo's moves above, but a
  // passive is a whole-battle always-on modifier rather than a move picked
  // from the battle menu each turn.
  passivesUnlocked: string[];
  // Which passives are currently active for each owner, oldest-equipped
  // first (BattleScene reads this once at battle start, see its own
  // comments; Franklin's panel sets the oldest aside when a new pick needs
  // their room) -- an owner missing from this map has nothing equipped yet.
  activePassivesByOwner: ActivePassivesByOwner;
  // How many passive slots have been bought for each owner's kit
  // (0..data/passives.ts's PASSIVE_MAX_SLOTS, one at a time from Franklin at
  // PASSIVE_SLOT_COSTS); every active passive takes up `Passive.slots` of
  // them. An owner missing from this map owns none.
  passiveSlotsByOwner: PassiveSlotsByOwner;
  // Which quasiparticle class a given tunable move (by move id) is
  // currently tuned to (data/materials.ts's getTunedMoveClass,
  // scenes/panels/tunableMoveShop.ts's showMoveClassPicker) -- shared by
  // Landau's two Analytic moves and Skłodowska-Curie's two Ultimate moves
  // alike, since it's keyed by move id, not by owner. An id missing from
  // this map is "untuned," falling back to the move's own always-safe
  // default 'phonon' class for the quasiparticle-mismatch check.
  moveClassTuning: Partial<Record<string, MoveClass>>;
  // Which quasiparticle classes have been paid for (1000 qumatessence each)
  // for each of Skłodowska-Curie's two Ultimate moves (data/materials.ts's
  // ULTIMATE_MOVE_IDS/ULTIMATE_CLASS_UNLOCK_COST) -- once a (move, class)
  // pair appears here, retuning back to it via her panel is free forever,
  // mirroring how ordinary move retuning is already free once a move is
  // owned; the difference is the unlock is per-class here, not per-move.
  ultimateClassesUnlocked: Partial<Record<string, MoveClass[]>>;
  // World 9's rival's randomly rolled type (data/materials.ts's
  // rollRival9Type/RIVAL_9_TYPES) -- null until rolled
  // (OverworldScene.resolveRival9Type), rolled afresh on every arrival in
  // world 9 and then fixed for that visit, so the goal-tile boss preview and
  // the actual battle always agree on which crystal it turned out to be.
  rival9Type: MaterialType | null;
  // The crystal name currently doped in as an impurity via Anderson's panel
  // (scenes/panels/anderson.ts) -- null while nothing is doped in: a fresh
  // Story save, or after the player removes the impurity in that panel. getBattleMoves unions this host's own
  // MOVE_COMPATIBILITY classes into the player's for as long as it stays set,
  // so a move learned from the dopant is battle-usable even if the player's
  // own type can't host it. Picking a different host in Anderson overwrites
  // this rather than adding to it -- only one impurity species is doped in at
  // a time, so switching dopants drops whichever classes only the old one
  // granted.
  andersonDopant: string | null;
  // Which individual *options* of each of the four repeatable-action
  // guardians' abilities have been paid for at least once (data/
  // materials.ts's BLOCH_DESTINATION_COST/DRESSELHAUS_TRANSMUTE_COST/
  // ANDERSON_DOPE_COST/MAJORANA_FUSE_COST) -- every option is its own
  // separate one-time purchase, not a single whole-ability flag, so each of
  // these is a list of option keys rather than a boolean: a Bloch world
  // number once traveled to for the first time, a Dresselhaus crystal name
  // once transmuted into, an Anderson host crystal name once a move was learned from it, a
  // Majorana hybrid *result* name once fused into. A key present in the
  // matching list means that specific option is free forever after; a key
  // absent means picking it again costs qumatessence. Majorana keys by the
  // hybrid *result*'s own name rather than by parent pair, since
  // HYBRID_RECIPES currently has no two different pairs producing the same
  // result -- paying to become a given hybrid is what stays free, however
  // it was first reached. Superposition Mode bypasses all four by checking
  // `OverworldScene.isSuperpositionMode()` directly in each panel rather
  // than writing these lists, so toggling the mode back off doesn't leave a
  // permanent free unlock behind.
  blochUnlockedWorlds: number[];
  dresselhausUnlockedCrystals: string[];
  andersonUnlockedHosts: string[];
  majoranaUnlockedResults: string[];
  // Feynman's move-leveling (§5, World 7, data/materials.ts's
  // MOVE_LEVEL_MULTIPLIERS/getUnlockedMoveLevel/effectiveMovePower) --
  // moveId -> the highest tier (0-3) that move has ever landed, missing
  // entry means never attempted (level 0). Permanent once a tier is
  // reached, the same "first time costs, permanent afterward" shape every
  // other guardian's one-time unlock already uses.
  moveLevels: Partial<Record<string, 0 | 1 | 2 | 3>>;
  // Which of those unlocked tiers each move is currently *carried* at
  // (data/materials.ts's getMoveLevel), picked at Feynman's panel. A move
  // with no entry here is carried at its `moveLevels` ceiling, so this stays
  // empty for a player who never uses the picker.
  carriedMoveLevels: Partial<Record<string, 0 | 1 | 2 | 3>>;
  // What a run has of the Ultraquantum edition (data/edition.ts), null for one
  // that has nothing of it, which is every save of the present game.
  ultraquantum: UltraquantumProgress | null;
}

// Takes the slot it is being built for. A save of Superposition Mode begins where a
// finished Story Mode stands (data/epochs.ts's finishedStory), with an impurity doped in
// and with `storyScreensEnabled` off (data/settings.ts's defaultStoryScreens). All of it
// is given here, once, and not with the grant that every scene gives anew
// (OverworldScene's applySuperpositionUnlocks), so a rival that the map stands up again
// stays up and an epoch chosen at Bloch stays chosen. `superpositionMode` itself is
// still forced by loadSave() on the way out rather than trusted from here.
export function defaultSave(superposition: boolean): SaveData {
  return {
    qumatessence: 0,
    unlockedMoves: [...PLAYER_MATERIAL.moves],
    // A fresh save always starts at World 1 -- HP is never intrinsic to a
    // crystal form (data/balance.ts's wildHpForWorld, driven purely by the
    // player's current world), so this is the same World 1 baseline
    // OverworldScene/HubScene fall back to when there's nowhere else to
    // resume.
    playerHp: wildHpForWorld(1),
    rivalDefeated: {},
    epoch: DEFAULT_EPOCH,
    epochUnlocked: DEFAULT_EPOCH,
    epochProgress: {},
    clearedEpoch: 0,
    discoveredMaterials: [],
    playerStats: { ...DEFAULT_STATS },
    visitedWorlds: [],
    defeatedMaterials: [],
    playerForm: null,
    metGuardians: [],
    tutorialTipsSeen: [],
    worldLoreSeen: [],
    storyBeatsSeen: [],
    superpositionMode: false,
    encounterDensity: DEFAULT_ENCOUNTER_DENSITY,
    fontScale: defaultFontScale(),
    musicStyle: DEFAULT_MUSIC_STYLE,
    musicVolume: DEFAULT_VOLUME,
    sfxVolume: DEFAULT_VOLUME,
    difficultyTier: DEFAULT_DIFFICULTY_TIER,
    worldSize: DEFAULT_WORLD_SIZE,
    touchControls: DEFAULT_TOUCH_CONTROLS,
    tutorialTipsEnabled: DEFAULT_TUTORIAL_TIPS,
    storyScreensEnabled: defaultStoryScreens(superposition),
    storyLength: DEFAULT_STORY_LENGTH,
    kondoActiveMove: null,
    passivesUnlocked: [],
    activePassivesByOwner: {},
    passiveSlotsByOwner: {},
    moveClassTuning: {},
    ultimateClassesUnlocked: {},
    rival9Type: null,
    andersonDopant: superposition ? randomAndersonHost() : null,
    blochUnlockedWorlds: [],
    dresselhausUnlockedCrystals: [],
    andersonUnlockedHosts: [],
    majoranaUnlockedResults: [],
    moveLevels: {},
    carriedMoveLevels: {},
    ultraquantum: null,
    ...(superposition ? finishedStory() : {}),
  };
}

// A Superposition save is born with a random non-hybrid crystal doped in, so
// the mode starts with the single impurity slot filled the way it starts with
// every host unlocked. Rolled here, once per new save, rather than on every
// world entry, so a dopant the player removes in Anderson's panel stays
// removed.
function randomAndersonHost(): string {
  const hostPool = allCrystals().filter((m) => !isHybridMaterial(m.name));
  return hostPool[Math.floor(Math.random() * hostPool.length)].name;
}

// Wipes one mode's save slot so the next loadSave(superposition) for that
// same mode starts a fresh run -- TitleScene's "New Game" reset button,
// which only ever erases the currently-selected mode's own slot, never
// both. Callers must also re-seed the registry (e.g. via
// loadSave(superposition)) since this only clears localStorage.
export function clearSave(superposition: boolean) {
  unwritten.delete(saveKeyFor(superposition));
  try {
    localStorage.removeItem(saveKeyFor(superposition));
  } catch {
    // localStorage unavailable -- nothing to clear.
  }
}

export function hasSave(superposition: boolean): boolean {
  try {
    return readSlot(saveKeyFor(superposition)) !== null;
  } catch {
    return false;
  }
}

// What keeps a save playable across updates, in three layers, weakest first.
//
// **New fields are free.** loadSave() merges a parsed save over defaultSave(),
// so a save written before a field existed simply takes that field's default.
// Most changes to this file need nothing else: add the field to SaveData and
// to defaultSave() together and every existing save keeps working.
//
// **Stale references are dropped, always.** A save can name a move id or a
// material type that this version has since renamed or retired. MOVES and
// TYPE_LOOK are plain lookups with no fallback of their own, so an
// unrecognised name would crash the next panel render or battle rather than
// degrade; loadSave() therefore filters those fields on every load, and the
// preset-backed settings fall back to their defaults the same way. These are
// permanent and unversioned, because content gets renamed in any version, not
// only when the save format changes.
//
// **Restructuring gets a migration.** When a change is *not* just a new field
// -- a field holding real progress (currency, an unlock list, stats) renamed
// or restructured, where taking the default would erase play rather than a
// cheap-to-redo selection -- append one function here rather than bolting a
// check onto loadSave(). MIGRATIONS[i] patches a save from version
// SCHEMA_BASELINE + i to the next, and loadSave() replays every one from the
// version a save was written at up to the current one. Append when such a
// change ships; never edit one already shipped, since a save sitting in a
// browser could be at any past version and still has to replay it as written.
//
// SCHEMA_BASELINE is the format every save this version writes is stamped
// with, and the oldest one that is read. Saves older than it are not
// supported: they still load rather than being discarded, but through the
// merge alone, so anything a migration would have carried across is lost.
type SaveMigration = (raw: Record<string, unknown>) => Record<string, unknown>;

const SCHEMA_BASELINE = 1;

// Kondo's three buffs became screenings of one quantum number each (§5),
// which renamed all three move ids. Rewriting them here rather than letting
// the stale-id filter below drop them keeps whichever ones a player had
// already bought, whichever one they had set active, and the Feynman levels
// they had put into them -- real progress, not a cheap-to-redo selection.
const RENAMED_MOVES: Record<string, string> = {
  screeningCloud: 'spinScreening',
  scatteringDrag: 'chargeScreening',
  kondoBreakdown: 'symmetryCloud',
};

const MIGRATIONS: SaveMigration[] = [
  (raw) => {
    const rename = (id: string) => RENAMED_MOVES[id] ?? id;
    const unlocked = raw.unlockedMoves;
    if (Array.isArray(unlocked)) {
      raw.unlockedMoves = unlocked.map((id) => (typeof id === 'string' ? rename(id) : id));
    }
    if (typeof raw.kondoActiveMove === 'string') raw.kondoActiveMove = rename(raw.kondoActiveMove);
    const levels = raw.moveLevels;
    if (levels && typeof levels === 'object') {
      raw.moveLevels = Object.fromEntries(
        Object.entries(levels as Record<string, unknown>).map(([id, level]) => [rename(id), level])
      );
    }
    return raw;
  },
  // A crystal holds Franklin's passives in bought slots, several at once,
  // so the per-owner active pick is a list (`activePassivesByOwner`) rather
  // than a single id (`activePassiveByOwner`), and running one needs a slot
  // (`passiveSlotsByOwner`). Which passive is equipped is a cheap-to-redo
  // selection by the letter of the rule above, but taking the default here
  // would send a player who bought and equipped one into their next battle
  // silently unprotected, with nothing on screen saying why -- so the one
  // equipped id is carried across as a one-entry list, together with the
  // one slot its holding implied.
  (raw) => {
    const single = raw.activePassiveByOwner;
    if (single && typeof single === 'object' && raw.activePassivesByOwner === undefined) {
      const carried = Object.entries(single as Record<string, unknown>).filter(([, id]) => typeof id === 'string' && id);
      raw.activePassivesByOwner = Object.fromEntries(carried.map(([owner, id]) => [owner, [id]]));
      if (raw.passiveSlotsByOwner === undefined) raw.passiveSlotsByOwner = Object.fromEntries(carried.map(([owner]) => [owner, 1]));
    }
    delete raw.activePassiveByOwner;
    return raw;
  },
  // Which release beats have been told (`storyBeatsSeen`) is a field of its
  // own, and its default would tell the beat of every world already behind
  // the player over again. A world was left by its pass once its rival fell,
  // in whichever epoch, and the lore of the next one was read. Either alone
  // still owes the beat: a rival beaten with the next world unread, or a
  // world Bloch folded the player past in Superposition Mode.
  (raw) => {
    if (raw.storyBeatsSeen === undefined && Array.isArray(raw.worldLoreSeen)) {
      const epochs = [raw, ...Object.values((raw.epochProgress as Record<string, unknown> | null) ?? {})] as { rivalDefeated?: Record<number, boolean> }[];
      const fell = (world: number) => epochs.some((epoch) => !!epoch?.rivalDefeated?.[world]);
      raw.storyBeatsSeen = raw.worldLoreSeen
        .filter((world) => typeof world === 'number' && world > 1)
        .map((world) => world - 1)
        .filter(fell);
    }
    return raw;
  },
  // Which epoch was cleared before a rival was stood up again is a number
  // (`clearedEpoch`), where `lastEpochCleared` says it of the last epoch alone.
  (raw) => {
    if (raw.lastEpochCleared === true) raw.clearedEpoch = MAX_EPOCH;
    delete raw.lastEpochCleared;
    return raw;
  },
  // A run of Superposition Mode stands where a finished Story Mode does
  // (finishedStory), and the defaults reach only the fields that a save does not have.
  // What the player chose stays: the epoch, once they have changed it or stood a rival
  // up again, the rivals stood up again in an epoch they had cleared, and the texts
  // still ahead of somebody who has the story screens on. The ultraquantum road keeps
  // what stands on it.
  (raw) => {
    if (!raw.superpositionMode) return raw;
    const table = (value: unknown) => (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
    // A save in which nothing was laid aside (src/ultraquantum/oneRun.ts) holds the road
    // that is walked in its fields, and the original one waits.
    const extended = table(raw.ultraquantum);
    const waits = extended.walking === true && !('aside' in extended);
    const was = clampEpoch(raw.epoch);
    const others = table(raw.epochProgress);
    const cleared = typeof raw.clearedEpoch === 'number' ? raw.clearedEpoch : 0;

    const finished = finishedStory();
    const epoch = Object.keys(others).length > 0 || cleared > 0 ? was : finished.epoch;
    const roads: EpochProgressMap = { ...finished.epochProgress, [finished.epoch]: clearedProgress() };
    const fallen = table(cleared === was ? (waits ? table(extended.away) : raw).rivalDefeated : table(others[cleared]).rivalDefeated);
    if (roads[cleared]) roads[cleared]!.rivalDefeated = fallen as Record<number, boolean>;

    const { [epoch]: road, ...epochProgress } = roads;
    Object.assign(raw, { epoch, epochUnlocked: finished.epochUnlocked, epochProgress });
    if (waits) raw.ultraquantum = { ...extended, away: road };
    else Object.assign(raw, road);
    if (raw.storyScreensEnabled !== true) Object.assign(raw, { worldLoreSeen: finished.worldLoreSeen, storyBeatsSeen: finished.storyBeatsSeen });
    return raw;
  },
];
const CURRENT_SCHEMA_VERSION = SCHEMA_BASELINE + MIGRATIONS.length;

// The fields of a stored object that hold the kind of value the default does.
// One damaged field then falls back to its own default rather than taking the
// rest of the run with it. A field whose default is null says nothing about
// what it may hold and is passed through, as is one with no default at all.
function ofTheSameShape(stored: object, defaults: object): Record<string, unknown> {
  const kind = (v: unknown) => (Array.isArray(v) ? 'array' : v === null ? 'null' : typeof v);
  const expected = defaults as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(stored).filter(([key, value]) => {
      const fallback = expected[key];
      return fallback === undefined || fallback === null || kind(fallback) === kind(value);
    })
  );
}

// The active passives that fit the slots the save owns, the oldest set aside
// first, the way Franklin's own panel makes room: a passive may take more
// slots in this version than in the one that equipped it. In Superposition
// Mode every slot is owned, whatever is stored (applySuperpositionUnlocks).
function withinSlots(active: ActivePassivesByOwner, slots: PassiveSlotsByOwner, superposition: boolean): ActivePassivesByOwner {
  const kept = { ...active };
  for (const owner of PASSIVE_OWNERS) {
    const ids = kept[owner];
    if (!Array.isArray(ids)) {
      delete kept[owner];
      continue;
    }
    const owned = superposition ? PASSIVE_MAX_SLOTS : slots[owner] ?? 0;
    let from = 0;
    while (from < ids.length && passiveSlotsUsed(ids.slice(from)) > owned) from += 1;
    kept[owner] = ids.slice(from);
  }
  return kept;
}

export function loadSave(superposition: boolean): SaveData {
  try {
    const raw = readSlot(saveKeyFor(superposition));
    // `superpositionMode` is forced to the requested slot on every return
    // path below (rather than trusted from `defaultSave()`, which hardcodes
    // `false`, or from the stored blob) so the registry key every other
    // scene reads (isSuperpositionMode()) always matches the slot this save
    // actually came from, even for a slot that's never been written yet.
    if (!raw) return { ...defaultSave(superposition), superpositionMode: superposition };
    let parsed = JSON.parse(raw) as Record<string, unknown>;
    // Clamped up to the baseline rather than trusted outright, so a save from
    // before it skips straight to the merge instead of indexing off the front
    // of MIGRATIONS -- and one written by a *newer* build than this (a player
    // who ran a later version, then an older one) simply runs no migrations
    // and keeps every field this version still understands.
    const stamped = typeof parsed.schemaVersion === 'number' ? (parsed.schemaVersion as number) : 0;
    let version = Math.max(stamped, SCHEMA_BASELINE);
    parsed.superpositionMode = superposition;
    while (version < CURRENT_SCHEMA_VERSION) {
      parsed = MIGRATIONS[version - SCHEMA_BASELINE](parsed);
      version += 1;
    }
    parsed = edition()?.takeUp(parsed) ?? parsed;
    const defaults = defaultSave(superposition);
    // The impurity is matched as the nullable field it is, whatever a new save
    // is born with: in Superposition Mode the default is a crystal's name, and
    // a stored null is the player's own "Remove".
    const shape = { ...defaults, andersonDopant: null };
    const data: SaveData = { ...defaults, ...(ofTheSameShape(parsed, shape) as Partial<SaveData>), superpositionMode: superposition };
    data.playerStats = { ...defaults.playerStats, ...(ofTheSameShape(data.playerStats, defaults.playerStats) as Partial<Stats>) };
    // The permanent safety nets (see the comment above MIGRATIONS): drop any
    // move id, crystal or material type this version does not define, and fall back
    // to the default for any preset-backed setting whose stored value is not
    // one of the offered ones. `playerForm: null` already means "still the
    // default PLAYER_MATERIAL", so resetting to it is the same state a save
    // that never set a form is in.
    data.unlockedMoves = data.unlockedMoves.filter((id) => id in MOVES);
    data.defeatedMaterials = data.defeatedMaterials.filter((m) => m && findMaterialByName(m.name));
    data.discoveredMaterials = data.discoveredMaterials.filter((m) => m && findMaterialByName(m.name));
    if (data.andersonDopant !== null && !findMaterialByName(data.andersonDopant)) data.andersonDopant = null;
    data.activePassivesByOwner = withinSlots(data.activePassivesByOwner, data.passiveSlotsByOwner, superposition);
    if (data.playerForm && !(data.playerForm.type in TYPE_LOOK)) data.playerForm = null;
    // A stored form carries the whole Material, so its *look* can be stale in
    // ways the type check above can't see: a habit outside this version's
    // `CrystalVariant`, or a hybrid missing `hybridParents`, which would
    // render as a single shape rather than the fused pair a hybrid is
    // always drawn as.
    // Both are repaired from the roster entry of the same name -- every form
    // the player can be in is one, or the starting crystal, since Dresselhaus
    // transmutes into those and Majorana fuses into a roster entry -- leaving the form itself, and
    // everything else stored about the run, untouched. A form without such an
    // entry is a crystal that does not exist, and goes the way of a stale type.
    if (data.playerForm) {
      const roster = findFormByName(data.playerForm.name);
      data.playerForm = roster ? { ...data.playerForm, variant: roster.variant, hybridParents: roster.hybridParents } : null;
    }
    if (data.rival9Type && !(data.rival9Type in TYPE_LOOK)) data.rival9Type = null;
    data.epoch = clampEpoch(data.epoch);
    data.epochUnlocked = Math.max(clampEpoch(data.epochUnlocked), data.epoch) as Epoch;
    data.ultraquantum = progressFrom(data.ultraquantum);
    data.clearedEpoch = Math.min(MAX_EPOCH, Math.max(0, data.clearedEpoch));
    if (!data.epochProgress || typeof data.epochProgress !== 'object') data.epochProgress = {};
    if (!DENSITY_PRESETS.some((p) => p.value === data.encounterDensity)) data.encounterDensity = DEFAULT_ENCOUNTER_DENSITY;
    if (!MUSIC_STYLE_PRESETS.some((p) => p.value === data.musicStyle)) data.musicStyle = DEFAULT_MUSIC_STYLE;
    if (!MUSIC_VOLUME_PRESETS.some((p) => p.value === data.musicVolume)) data.musicVolume = DEFAULT_VOLUME;
    if (!SFX_VOLUME_PRESETS.some((p) => p.value === data.sfxVolume)) data.sfxVolume = DEFAULT_VOLUME;
    if (!DIFFICULTY_TIER_PRESETS.some((p) => p.value === data.difficultyTier)) data.difficultyTier = DEFAULT_DIFFICULTY_TIER;
    if (!WORLD_SIZE_PRESETS.some((p) => p.value === data.worldSize)) data.worldSize = DEFAULT_WORLD_SIZE;
    if (!TOUCH_CONTROLS_PRESETS.some((p) => p.value === data.touchControls)) data.touchControls = DEFAULT_TOUCH_CONTROLS;
    // Both toggles fall back the same way, except that story screens fall back
    // to this slot's own default rather than to a single module-level constant.
    if (typeof data.tutorialTipsEnabled !== 'boolean') data.tutorialTipsEnabled = DEFAULT_TUTORIAL_TIPS;
    if (typeof data.storyScreensEnabled !== 'boolean') data.storyScreensEnabled = defaultStoryScreens(superposition);
    if (!STORY_LENGTH_PRESETS.some((p) => p.value === data.storyLength)) data.storyLength = DEFAULT_STORY_LENGTH;
    return data;
  } catch {
    return { ...defaultSave(superposition), superpositionMode: superposition };
  }
}

// Minimal structural type instead of importing Phaser here, so this module
// stays a plain data/storage concern -- any object with `.get` (a real
// Phaser.Data.DataManager, in practice) works.
interface RegistryLike {
  get: (key: string) => unknown;
}

// The run as it was before it first met the Ultraquantum edition, kept once beside the
// slot. Nothing reads it. It is there for a repair by hand.
const ORIGINAL_SUFFIX = '-before-ultraquantum';
const originalKeyFor = (key: string) => key + ORIGINAL_SUFFIX;

function keepOriginal(key: string) {
  try {
    const [stored, copy] = [localStorage.getItem(key), originalKeyFor(key)];
    if (stored && localStorage.getItem(copy) === null && !(JSON.parse(stored) as Partial<SaveData>).ultraquantum) localStorage.setItem(copy, stored);
  } catch {
    // No room for a second copy.
  }
}

// In a storage that is almost full the run comes first: the copies of the originals give
// their room back one at a time until it fits, the slot's own before those of the others.
// Where that does not help either, they are put back.
function writeSlot(key: string, raw: string) {
  const own = originalKeyFor(key);
  const removed: [string, string][] = [];
  for (;;) {
    try {
      localStorage.setItem(key, raw);
      return;
    } catch (refused) {
      const copies = Object.keys(localStorage).filter((k) => k.endsWith(ORIGINAL_SUFFIX));
      const next = copies.includes(own) ? own : copies[0];
      if (next === undefined) {
        for (const [copy, text] of removed) localStorage.setItem(copy, text);
        throw refused;
      }
      removed.push([next, localStorage.getItem(next) ?? '']);
      localStorage.removeItem(next);
    }
  }
}

export function persistFromRegistry(registry: RegistryLike) {
  // Which of the two slots this write belongs to -- read off the registry
  // itself rather than taking a parameter, so every one of this function's
  // ~40 call sites across the codebase can stay a plain `persistFromRegistry
  // (registry)` with no awareness of the two-slot split.
  const superposition = !!registry.get('superpositionMode');
  const data: SaveData = {
    qumatessence: (registry.get('qumatessence') as number) ?? 0,
    unlockedMoves: (registry.get('unlockedMoves') as string[]) ?? [...PLAYER_MATERIAL.moves],
    // Defensive fallback only (playerHp is always set by the time this
    // runs) -- same World 1 baseline defaultSave() itself uses.
    playerHp: (registry.get('playerHp') as number) ?? wildHpForWorld(1),
    rivalDefeated: (registry.get('rivalDefeated') as Record<number, boolean>) ?? {},
    epoch: clampEpoch(registry.get('epoch')),
    epochUnlocked: Math.max(clampEpoch(registry.get('epochUnlocked')), clampEpoch(registry.get('epoch'))) as Epoch,
    epochProgress: (registry.get('epochProgress') as EpochProgressMap) ?? {},
    clearedEpoch: (registry.get('clearedEpoch') as number) ?? 0,
    discoveredMaterials: (registry.get('discoveredMaterials') as DiscoveredMaterial[]) ?? [],
    playerStats: (registry.get('playerStats') as Stats) ?? { ...DEFAULT_STATS },
    visitedWorlds: (registry.get('visitedWorlds') as number[]) ?? [],
    defeatedMaterials: (registry.get('defeatedMaterials') as DiscoveredMaterial[]) ?? [],
    playerForm: (registry.get('playerForm') as Material | null) ?? null,
    metGuardians: (registry.get('metGuardians') as string[]) ?? [],
    tutorialTipsSeen: (registry.get('tutorialTipsSeen') as string[]) ?? [],
    worldLoreSeen: (registry.get('worldLoreSeen') as number[]) ?? [],
    storyBeatsSeen: (registry.get('storyBeatsSeen') as number[]) ?? [],
    superpositionMode: superposition,
    encounterDensity: (registry.get('encounterDensity') as number) ?? DEFAULT_ENCOUNTER_DENSITY,
    fontScale: (registry.get('fontScale') as number) ?? defaultFontScale(),
    musicStyle: (registry.get('musicStyle') as MusicStyle) ?? DEFAULT_MUSIC_STYLE,
    musicVolume: (registry.get('musicVolume') as number) ?? DEFAULT_VOLUME,
    sfxVolume: (registry.get('sfxVolume') as number) ?? DEFAULT_VOLUME,
    difficultyTier: (registry.get('difficultyTier') as DifficultyTier) ?? DEFAULT_DIFFICULTY_TIER,
    worldSize: (registry.get('worldSize') as WorldSizeId) ?? DEFAULT_WORLD_SIZE,
    touchControls: (registry.get('touchControls') as TouchControlsMode) ?? DEFAULT_TOUCH_CONTROLS,
    tutorialTipsEnabled: (registry.get('tutorialTipsEnabled') as boolean) ?? DEFAULT_TUTORIAL_TIPS,
    storyScreensEnabled: (registry.get('storyScreensEnabled') as boolean) ?? defaultStoryScreens(superposition),
    storyLength: (registry.get('storyLength') as StoryLength) ?? DEFAULT_STORY_LENGTH,
    kondoActiveMove: (registry.get('kondoActiveMove') as string | null) ?? null,
    passivesUnlocked: (registry.get('passivesUnlocked') as string[]) ?? [],
    activePassivesByOwner: (registry.get('activePassivesByOwner') as ActivePassivesByOwner) ?? {},
    passiveSlotsByOwner: (registry.get('passiveSlotsByOwner') as PassiveSlotsByOwner) ?? {},
    moveClassTuning: (registry.get('moveClassTuning') as Partial<Record<string, MoveClass>>) ?? {},
    ultimateClassesUnlocked: (registry.get('ultimateClassesUnlocked') as Partial<Record<string, MoveClass[]>>) ?? {},
    rival9Type: (registry.get('rival9Type') as MaterialType | null) ?? null,
    andersonDopant: (registry.get('andersonDopant') as string | null) ?? null,
    blochUnlockedWorlds: (registry.get('blochUnlockedWorlds') as number[]) ?? [],
    dresselhausUnlockedCrystals: (registry.get('dresselhausUnlockedCrystals') as string[]) ?? [],
    andersonUnlockedHosts: (registry.get('andersonUnlockedHosts') as string[]) ?? [],
    majoranaUnlockedResults: (registry.get('majoranaUnlockedResults') as string[]) ?? [],
    moveLevels: (registry.get('moveLevels') as Partial<Record<string, 0 | 1 | 2 | 3>>) ?? {},
    carriedMoveLevels: (registry.get('carriedMoveLevels') as Partial<Record<string, 0 | 1 | 2 | 3>>) ?? {},
    ultraquantum: (registry.get('ultraquantum') as UltraquantumProgress | null) ?? null,
  };
  // schemaVersion is a wire-format-only stamp read by loadSave() to know
  // which MIGRATIONS have already applied -- it's never part of SaveData
  // itself/the registry, only added here at serialize time.
  const key = saveKeyFor(superposition);
  const raw = JSON.stringify({ ...(edition()?.layAside(data, findMaterialByName) ?? data), schemaVersion: CURRENT_SCHEMA_VERSION });
  try {
    if (data.ultraquantum) keepOriginal(key);
    writeSlot(key, raw);
    unwritten.delete(key);
  } catch {
    // localStorage unavailable (private browsing, quota) -- progress just
    // won't survive a reload this session.
    unwritten.set(key, raw);
  }
}
