import Phaser from 'phaser';
import { say, tr } from '../i18n';
import { changeScene, isLeaving } from '../ui/sceneChange';
import { addPanelFrame, PANEL_TITLE_PAD } from '../ui/waveFrame';
import { BIOMES, getBiome } from '../art/biomes';
import type { Biome } from '../art/biomes';
import { drawCrystalSilhouette, killTweensDeep, makeCrystal, setTweensPausedDeep } from '../art/crystals';
import { makeToken } from '../art/tokens';
import { makeNoetherAvatar } from '../art/noether';
import { paintAnswerFiresAhead } from '../art/answerAuras';
import { BOSS_FOOT, BOSS_SILHOUETTE_BOTTOM, BOSS_SILHOUETTE_HALF_WIDTH, BOSS_SILHOUETTE_TOP, makeBossCrystal, paintBossAhead } from '../art/boss';
import { addGuardianLight } from '../art/guardianLight';
import { BOARD_FOOT, BOARD_POSTS, makePassBoard } from '../art/passBoard';
import { makeBlochAvatar } from '../art/bloch';
import { makeFeynmanAvatar } from '../art/feynman';
import { makeDresselhausAvatar } from '../art/dresselhaus';
import { makeLandauAvatar } from '../art/landau';
import { makeMajoranaAvatar } from '../art/majorana';
import { makeSklodowskaCurieAvatar } from '../art/sklodowskaCurie';
import { makeKondoAvatar } from '../art/kondo';
import { addPassiveHalos } from '../art/passiveHalos';
import { makeAndersonAvatar } from '../art/anderson';
import { makeFranklinAvatar } from '../art/franklin';
import { stopMoveEffectPreview } from '../art/moveEffectPreview';
import { project, CANVAS_W, CANVAS_H, LANE_PX } from '../art/perspective';
import {
  CAMERA_BACK_TILES,
  DRAW_DISTANCE_TILES,
  LANE_CLIP,
  TILE_SCALE,
  SIGHT_FADE_TILES,
  SIGHT_TILES,
  gridH,
  gridW,
  laneClipAt,
  projectStanding,
  projectTile,
  setActiveGridDims,
} from './overworld/projection';
import { WorldsEnd } from './overworld/worldsEnd';
import type { EndPlace } from './overworld/worldsEnd';
import { Sea, seaTones } from './overworld/sea';
import { addGroundAir, drawSky, drawSkyLife, forwardHazeBlend, overlookAt, passReveal, routeShare, skylineAir } from './overworld/sky';
import type { GateView, GroundAir } from './overworld/sky';
import { buildTerrainPlan } from './overworld/terrain/plan';
import type { TerrainSource } from './overworld/terrain/plan';
import { arenaCamera, readyArena } from './battle/arenaLand';
import { arenaZoom } from './battle/arenaZoom';
import { DIVE_MS, RISE_FROM, RISE_MS, golemStand, holdBack, lookAt, poseAt, setFoe, skyTall, stillness, wayOf, wildStand } from './battle/dive';
import type { Pose, Stand } from './battle/dive';
import type { ArenaPlace } from './battle/arenaLand';
import { addFarGround, drawFarGround } from './overworld/terrain/farGround';
import { drawBackdrop, drawTerrain } from './overworld/terrain/paint';
import { LEVEL_LAND, buildRelief, neighboursOf, reliefSeed, riseAt, setRelief } from './overworld/terrain/relief';
import type { Relief } from './overworld/terrain/relief';
import { SKY, addFrameShade, addHorizon } from './overworld/farLand';
import type { Horizon } from './overworld/farLand';
import { drawReflectionNet, eventHorizonAt } from './overworld/terrain/materials/consuming';
import type { AvatarBox, TerrainPlan, TerrainView } from './overworld/terrain/types';
import {
  PLAYER_MATERIAL,
  getWildPool,
  getRival,
  rollRival9Type,
  PLAYER_MOVE_IDS,
  KONDO_MOVE_IDS,
  getPlayerMaterial,
  getPlayerDopantLook,
  DEFAULT_STATS,
  allCrystals,
  isHybridMaterial,
} from '../data/materials';
import { canBeginNextEpoch, getEpoch, getEpochUnlocked, wasEpochCleared } from '../data/epochs';
import { guardianFigure } from '../art/guardians/figure';
import type { CountryLook } from '../art/qumatuomiPaint';
import { edition, isUltraposition, nameOnRoad, onQuantumRoad } from '../data/edition';
import type { UltraquantumProgress, WorldLight } from '../data/edition';
import type { QuantumEpoch } from '../ultraquantum/rules';
import type { Chapter, LabLand, Risen, RoadNotes, WorldLook } from '../ultraquantum';
import { wildHpForWorld, MAX_STAT, DEFAULT_EPOCH, MAX_EPOCH, epochStakeMultiplier } from '../data/balance';
import { PASSIVES, PASSIVE_OWNERS, PASSIVE_MAX_SLOTS, allActivePassiveIds, passiveSlotsUsed } from '../data/passives';
import type { ActivePassivesByOwner, PassiveSlotsByOwner } from '../data/passives';
import { pickTokenValue, tokenColorForValue } from '../data/tokens';
import { getWorldQuestion } from '../data/quiz';
import type { MaterialQuestion } from '../data/quiz';
import { hasMath, makeQuestionText, makeFormulaButton } from '../ui/mathtext';
import { encounterGreeting } from '../data/greetings';
import { PanelChrome, waitsForAnswer } from './panels/scrim';
import { showRightAnswer } from './panels/rightAnswer';
import { showTipPopup } from './panels/tipPopup';
import { inAir } from '../art/airPipeline';
import { addFastGraphics } from '../art/fastGraphics';
import { LandLayer, addLandLayer } from './overworld/terrain/landMesh';
import { dropOf } from './overworld/terrain/landRows';
import { TUTORIAL_TIPS, hasSeenTip, markTipSeen, tipBodyFor } from '../data/tutorial';
import type { TutorialTipId } from '../data/tutorial';
import { worldGoalTextFor, FINALE_TITLE, storyBeatFor, hasSeenStoryBeat, markStoryBeatSeen, finaleBodyFor, afterStoryFor, ADAPTED_AGAIN, ADAPTED_MEETING, type Meeting } from '../data/story';
import { makeStoryPlate, STORY_PLATE_W, STORY_PLATE_H } from '../art/storyPlates';
import { worldLoreFor, worldLoreScreens, rivalTauntFor, hasSeenWorldLore, markWorldLoreSeen } from '../data/worldLore';
import type { WorldLore } from '../data/worldLore';
import {
  DEFAULT_ENCOUNTER_DENSITY,
  leastWilds,
  DEFAULT_WORLD_SIZE,
  gridDimsFor,
  fingerWalks,
  tutorialTipsEnabled,
  storyScreensEnabled,
  storyLength,
  worldSizeFactor,
  isHandheldDevice,
} from '../data/settings';
import type { WorldSizeId } from '../data/settings';
import { createTouchPad } from './overworld/touchControls';
import type { TouchPad } from './overworld/touchControls';
import { persistFromRegistry } from '../data/save';
import type { DiscoveredMaterial } from '../data/save';
import type { Material, MaterialType, MoveClass } from '../data/types';
import { END_ROWS, END_WORLD, atMap, edgeOf, endOf, inPool, openEnd, withEnd } from '../world/worldsEnd';
import type { End, EndState } from '../world/worldsEnd';
import { SHORE_END, SHORE_ROWS, SHORE_WORLD, northCoast, roadStart, southCoast, withShore } from '../world/shore';
import type { Coast } from '../world/shore';
import { generateWorldMap, isRoomy } from '../world/mapgen';
import type { FeatureCore, GridPoint } from '../world/mapgen';
import { mirrorsAlike } from '../world/generators/world10';
import { PASS_HALF_WIDTH, detourGround, passZoneRows, reachableGround, scaleOfGrid, worldScale } from '../world/generators/shared';
import type { CorridorRow, WorldScale } from '../world/generators/shared';
import { keepsWayOpen } from '../world/wilds';
import { fontPx, fontScale, fitProseToBudget, layThenDraw, NEXT_LABEL, PREV_LABEL, TURN_LABEL_W } from '../ui/text';
import { fingerHeight, forFinger, NOTE_PX } from '../ui/touch';
import { KeyLight } from '../ui/keyLight';
import { onKeyPress } from '../ui/keys';
import { armPressGrace, inPressGrace, SCENE_GRACE_MS } from '../ui/pressGrace';
import { installFullscreenKey } from '../ui/fullscreen';
import { MENU_BORDER, HUD_PLATE, PANEL_BG, RIVAL_PLATE, GOLD_ACCENT_HEX, REFERENCE_BLUE_GREY_HEX, BOSS_RED_HEX, ON_BUTTON, PLATE_BUTTON } from '../ui/theme';
import { music } from '../audio/music';
import { playGuardianChime, playPickupSfx } from '../audio/sfx';
import { renderGuardianHeader } from './panels/guardianHeader';
import { showNoetherShop } from './panels/noether';
import { showSklodowskaCuriePanel } from './panels/sklodowskaCurie';
import { showKondoPanel } from './panels/kondo';
import { showLandauPanel } from './panels/landau';
import { showFeynmanPanel } from './panels/feynman';
import { showBlochHub } from './panels/bloch';
import { showDresselhausPanel } from './panels/dresselhaus';
import { showMajoranaPanel } from './panels/majorana';
import { showAndersonPanel } from './panels/anderson';
import { showFranklinPanel } from './panels/franklin';
import { showMapBand } from './panels/mapBand';
import { showOverlookPanel } from './panels/overlook';
import { PAGE_OF_SELECTED } from './panels/listDetail';
import { enemyLine, oneLine } from '../ui/enemyLine';
import { DISPLAY_FONT_FAMILY, GAME_FONT_FAMILY } from '../ui/gameFont';
import { spaceForOnlyButton } from '../ui/onlyButton';
import { makePrimary } from '../ui/plates';
import { addQumatessenceCounter, setQumatessence } from '../ui/qumatessence';

// Snapshot of an in-progress map, stashed in the game registry so a round
// trip through BattleScene resumes exactly where the player left off instead
// of generating (and spawning onto) a brand new random map. Ignored when the
// scene is (re)created with `regenerate: true` -- an explicit world change
// via the Hub door, Bloch's teleport, or a debug warp -- which is the one
// situation meant to generate a fresh layout. It belongs to the run that
// built it rather than to a save slot, so the title screen drops it whenever
// it loads a slot (TitleScene.loadIntoRegistry).
interface SavedMapState {
  world: number;
  playerTile: GridPoint;
  walkable: boolean[][];
  tokenTiles: number[][];
  encounterTiles: (Material | null)[][];
  flowerMap: boolean[][];
  goalTile: GridPoint;
  startTile: GridPoint;
  midTile: GridPoint;
  regionColor: (number | null)[][];
  biomeOverride: (number | null)[][];
  featureCores: FeatureCore[];
  reachedGoal: boolean;
  reachedMiddle: boolean;
  // Respawn bookkeeping (see "Respawning" below): the standing population of
  // each kind this map carries. Both are scalars rather than the grids above,
  // so unlike `walkable`/`tokenTiles` they are genuinely copied here rather
  // than shared by reference -- a respawn has to re-snapshot for them to
  // survive a round trip through BattleScene.
  wildTarget: number;
  tokenTarget: number;
  // Where the portal of the Ultraquantum edition stands, if it does.
  portal?: GridPoint | null;
  // Set for the closed land behind a portal.
  place?: PortalPlace;
  // Set for the land of the last Lab (src/ultraquantum/labLand.ts) while a fight is
  // fought there: the one of the ten that is met in it, by its world, and the map that
  // waits outside.
  lab?: { fought: number | null; outside?: SavedMapState };
  // The type of the crystal the player was, whose physics World 10 is laid out for.
  form: MaterialType;
}

// Whether a map in progress is still the one for the crystal the player is. Only
// World 10 is laid out after it, so there a new form asks for a new map unless its
// physics gives the same shape.
export const mapFitsForm = (saved: { world: number; form: MaterialType }, registry: Phaser.Data.DataManager): boolean =>
  saved.world !== FINAL_WORLD || mirrorsAlike(saved.form, getPlayerMaterial(registry).type);

// What the land behind a portal has besides a map (src/ultraquantum/portalLand.ts):
// its golem, null once it has fallen, the lights that lead to it, and the map of the
// original road that waits outside.
interface PortalPlace {
  golem: GridPoint | null;
  wild: Material;
  hybrid: string;
  rings: GridPoint[];
  outside: SavedMapState;
}

// Walking pace: the time the camera takes to cross one tile at full speed.
const WALK_MS_PER_TILE = 220;
// How much of a frame of the walk the painting of the rival may take, in milliseconds.
const BOSS_AHEAD_MS = 2;
// From how near on its painting is not waited for, in tiles, and how fast one that comes late
// grows clear, in tiles of sight a millisecond.
const BOSS_AT_ONCE_TILES = 20;
const BOSS_CLEARS = 0.008;
const CRYSTAL_SIZE = 22;
// The whirl of the state around one, a little wider than in its fight so that it is read from afar.
const WILD_WHIRL = 1.2;
const TOKEN_SIZE = 26;
const PLAYER_CRYSTAL_SIZE = 34;
// Above the ground graphics (the event horizon is drawn into them) and below
// the wild crystals and The Adapted at 20.
const MIRROR_GHOST_DEPTH = 15;
// Where the map in the open place of World 10 is tapped. Only its place in the input
// order matters (a zone draws nothing): under the prompts at 50 and the panels at 100.
const MAP_ZONE_DEPTH = 5;
// A sprite's ground contact -- where its own shadow is drawn, in local px
// below its container origin, before the depth scale is applied. The
// projection puts this point on its tile's centre, so every landmark stands
// on its tile the same way the player's avatar does. Art that deliberately
// hovers with no contact point of its own (a qumatessence cloud, a guardian
// adrift) uses 0, which hangs it over the tile centre instead.
const CRYSTAL_FOOT = CRYSTAL_SIZE;
const PLAYER_FOOT = PLAYER_CRYSTAL_SIZE;
// Half the width and height of the ellipse on the ground that the halos of the
// player's active passives are drawn around: wider than the shadow, so that
// they show around the crystal at its size in a world.
const PLAYER_HALO = { rx: 27, ry: 9 };
// Where the player's avatar plants its shadow on screen: the projection of
// its own tile centre, so the fixed on-screen avatar and the scrolling ground
// under it always agree about which tile the player is standing on.
const PLAYER_GROUND_Y = project(0, CAMERA_BACK_TILES * TILE_SCALE).y;
// The avatar's depth, and the layer just over it for a standing object that
// is nearer the camera than the avatar (terrain/standing.ts). Under the
// prompts at 50.
const PLAYER_DEPTH = 40;
const FRONT_LAYER_DEPTH = 41;
// How much sooner than the camera is in the place of a fight what stands on the map is gone.
const GONE_BY = 2.5;
// The wild that one has walked onto goes aside behind the panel, so many tiles ahead and to the
// right, where the fight has it, and so both are seen from the first frame of a fight. Let
// pass, it fades.
const BESIDE = { lane: 0.8, ahead: 0.25 };
const ASIDE_MS = 260;
const LET_GO_MS = 200;
// Where the avatar is on screen, bob included, for that layer's see-through.
const PLAYER_BOX: AvatarBox = {
  x: CANVAS_W / 2,
  halfWidth: PLAYER_CRYSTAL_SIZE * 0.7,
  top: PLAYER_GROUND_Y - PLAYER_CRYSTAL_SIZE * 2,
  ground: PLAYER_GROUND_Y,
};
// How far a prompt may reach up over the avatar's ground point: its shadow and
// no more (OverworldScene.showPrompt).
const PROMPT_OVER_FOOT = 6;
// The size of an offer before the player's text size, and before it steps down for a
// word that is longer than its room.
const PROMPT_PX = 14;
// The walkable width of a pass throat, in tiles (world/generators/shared.ts's
// taper). Everything sized against the aperture reads off this.
const PASS_APERTURE_TILES = PASS_HALF_WIDTH * 2 + 1;
// The rival is sized to the pass it holds, not to the screen: its widest
// span (art/boss.ts's BOSS_SILHOUETTE_HALF_WIDTH, the outstretched fists)
// covers the throat's full walkable width, so no gap shows past it from the
// approach tile. Scale is not in this ratio because it cancels -- the golem
// and the aperture stand at the same depth, so one number holds at every
// distance the pass is looked at from. Scale is read against the opening
// (WORLDS.md section 4): a figure filling a narrow notch reads larger than a
// giant in an open field, and this comes out far above the player's own 34.
const BOSS_CRYSTAL_SIZE = Math.round((PASS_APERTURE_TILES * TILE_SCALE * LANE_PX) / (2 * BOSS_SILHOUETTE_HALF_WIDTH));
// The golem's full vertical extent per unit of size, head to contact shadow.
const BOSS_SILHOUETTE_HEIGHT = BOSS_SILHOUETTE_TOP + BOSS_SILHOUETTE_BOTTOM;
// How small the rival's taunt-page golem may shrink before the taunt text
// starts giving up size instead (renderRivalTauntPage). A figure below this
// stops reading as the golem standing in the pass and starts reading as an
// icon of one, which is worth more than a point of font size.
const MIN_BOSS_SIZE = 56;
// The taunt page's fixed vertical spacing: headroom above the golem's head,
// the gap from its feet to the first line, from the last line to the button,
// and below the button to the panel edge -- plus the margin the panel itself
// keeps off the bottom of the canvas.
const HEAD_ROOM = 20;
const CRYSTAL_TO_TEXT = 20;
const TEXT_TO_BUTTON = 16;
const BELOW_BUTTON = 20;
const BOTTOM_MARGIN = 10;
// The button of the last pass, where the fight begins with a talk (battle/meeting.ts).
const STEP_CLOSER = 'Step closer';
// Between how far behind the player a sprite goes, in tiles. What stands low is under the frame
// by then, and a guardian and the light on its hill reach up into it from any distance. One that
// stands on the tile behind the player is gone, or a golem there would lie over the whole frame.
const PASSED_TILES = [0.2, 0.9];
// The signboard in a pass. Read at approach distance and no further, so it
// stays a signpost rather than competing with the horizon it captions.
const BOARD_SPRITE_SIZE = 34;
// Its lane from the middle of the forward pass, in tiles: the outer post stands just inside
// the edge of the road.
const PASS_BOARD_LANE = PASS_HALF_WIDTH + 0.3 - (BOARD_SPRITE_SIZE * BOARD_POSTS) / (TILE_SCALE * LANE_PX);
const QUIZ_CORRECT_MULTIPLIER = 1.5;
const QUIZ_WRONG_MULTIPLIER = 0.6;

// A name over a sprite belongs to what the player is about to reach. It comes in
// between these two depth scales, about six and four tiles away, and is drawn at
// no less than LABEL_MIN_PX there (NOTE_PX on a handheld), so that a name on
// screen is one that can be read.
const LABEL_FROM_SCALE = 0.35;
const LABEL_FULL_SCALE = 0.43;
// A rival's is red and stands before the sky, so it comes in within the one step
// from six tiles to five, and nobody stands still before a half faded one.
const RIVAL_LABEL_FROM_SCALE = 0.36;
const RIVAL_LABEL_FULL_SCALE = 0.385;
const LABEL_MIN_PX = 11;

// --- Respawning ------------------------------------------------------------
// A world refills itself while the player walks it: wild crystals drift back
// in and qumatessence condenses again as soon as the ground they land on has
// left the player's view, so a map that has been picked clean doesn't stay a
// dead corridor and walking back to a stretch already cleared finds it grown
// over again. Driven off the player's own steps (`refillHidden`), since which
// ground is hidden can only change when the player moves.
//
// The two margins a respawn must clear, in rows. Nothing may ever appear
// within view, so the world refills only outside the drawn world -- ahead of
// the player past the far edge of their field of vision, or behind them past
// the camera.
//
// The northern margin is the distance a crystal is seen from
// (projection.ts's SIGHT_TILES), plus two rows of slack -- one for the camera
// lagging behind the player's tile mid-step, one for a sprite's own wander --
// so a change of that distance can never start popping respawns into view.
//
// The southern margin exists because the world has to refill *behind* the
// player too: a player walking a corridor back and forth must always find
// more, and refills that only ever land ahead leave the stretch already
// walked permanently bare and stop entirely near the north end of a map. The
// camera faces north permanently and sits CAMERA_BACK_TILES behind the
// player, so a crystal two rows south of the player's own is under the frame
// -- but `playerTile` moves to the destination the instant a step begins
// while the camera is still on its way from the tile behind, so the margin has
// to cover a full step of that lag.
const RESPAWN_MIN_ROWS_AHEAD = SIGHT_TILES + 2;
const RESPAWN_MIN_ROWS_BEHIND = Math.ceil(CAMERA_BACK_TILES) + 2;

// Worlds with a built overworld map (biome + rival, where applicable) --
// bounds Bloch's teleport offers (a "visited" world the player can't
// actually walk isn't a real destination), including the Superposition-Mode
// case where every one of them is marked visited from the start. All
// 10 worlds are built as of DESIGN.md's "full build-out" pass. Exported so
// data/integrity.ts can assert every entry here actually has a biome and a
// rival.
// How large a guardian stands in its world, where its avatar's own size is 1.
const GUARDIAN_SCALE = 2;

// The row of the road out of World 10 where the player stands who comes back from the last
// Lab. It ends two steps further on.
const LAB_ROAD_ROW = 3;
// How long the rest of the path is walked, and how many tiles before what stands there.
const PATH_MS = 1900;
const PATH_STOPS = 5;

export const BUILT_WORLDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

// The last world there is.
export const FINAL_WORLD = Math.max(...BUILT_WORLDS);

// Superposition Mode's blanket "every guardian is already unlocked" grant --
// registry-only and world-independent, so it's shared by
// OverworldScene.applySuperpositionLeveling (re-applied on every world
// entry) and HubScene.create (which stands every guardian's own avatar in the
// Lab regardless of `metGuardians` in this mode, so each one's panel needs to
// be fully unlocked even on a save
// that has never yet stepped through a world door; without this, Kondo/
// Franklin/Noether/Landau/Feynman/Skłodowska-Curie/Bloch's Lab panels
// would show their ordinary locked/empty state until the first world entry
// applied this same grant). Call this before anything reads `playerForm`
// back out (`getPlayerMaterial`, world 10's own map-shape dispatch) --
// see both call sites' own placement, early in `create()`.
export function applySuperpositionUnlocks(registry: Phaser.Data.DataManager) {
  if (!registry.get('superpositionMode')) return;
  // What is owned beyond these lists, such as an attack of the Ultraquantum edition,
  // was bought and stays.
  const owned = (key: string) => (registry.get(key) as string[] | undefined) ?? [];
  registry.set('unlockedMoves', [...new Set([...PLAYER_MOVE_IDS, ...owned('unlockedMoves')])]);
  const visited = (registry.get('visitedWorlds') as number[]) ?? [];
  registry.set('visitedWorlds', Array.from(new Set([...visited, ...BUILT_WORLDS])));
  // Materialdex entries are a passive discovery log, not a player choice
  // (unlike the seed-only-if-unset picks below), so this is unconditional
  // and re-set every time this grant reapplies.
  const all = allCrystals().map((material) => ({ name: material.name, type: material.type }));
  const met = (registry.get('discoveredMaterials') as DiscoveredMaterial[] | undefined) ?? [];
  registry.set('discoveredMaterials', [...all, ...met.filter((m) => !all.some((other) => other.name === m.name))]);
  // Kondo's five self-buff moves are all granted above, but only one is
  // ever the active `kondoActiveMove` getBattleMoves actually surfaces --
  // seeded to a random one of the five (not always the same one) so a
  // fresh Superposition save doesn't always start on the same move. Only
  // seeded if nothing's chosen yet, so a deliberate pick made via
  // showKondoPanel survives every later re-application of this grant.
  if (!registry.get('kondoActiveMove')) {
    registry.set('kondoActiveMove', KONDO_MOVE_IDS[Math.floor(Math.random() * KONDO_MOVE_IDS.length)]);
  }
  // Same "unlock every item, seed random active picks per owner" shape for
  // every passive owner's kit (today just Franklin's five): every passive
  // bought, every slot bought (PASSIVE_MAX_SLOTS), and random picks drawn
  // until no further one fits in the slots (each passive takes `slots` of
  // them), so a fresh Superposition save shows a full loadout in its first
  // battle rather than one random passive with empty slots beside it. Only
  // for an owner with no entry yet: one the player emptied keeps its empty
  // list, a pick like any other.
  registry.set('passivesUnlocked', [...new Set([...Object.keys(PASSIVES), ...owned('passivesUnlocked')])]);
  const slotsByOwner = { ...((registry.get('passiveSlotsByOwner') as PassiveSlotsByOwner) ?? {}) };
  const activeByOwner = { ...((registry.get('activePassivesByOwner') as ActivePassivesByOwner) ?? {}) };
  for (const owner of PASSIVE_OWNERS) {
    slotsByOwner[owner] = PASSIVE_MAX_SLOTS;
    if (activeByOwner[owner] === undefined) {
      const pool = Object.values(PASSIVES)
        .filter((p) => p.owner === owner)
        .map((p) => p.id);
      const picks: string[] = [];
      while (pool.length > 0) {
        const candidate = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
        if (passiveSlotsUsed([...picks, candidate]) <= PASSIVE_MAX_SLOTS) picks.push(candidate);
      }
      activeByOwner[owner] = picks;
    }
  }
  registry.set('passiveSlotsByOwner', slotsByOwner);
  registry.set('activePassivesByOwner', activeByOwner);
  // Anderson's impurity slot is not seeded here: a Superposition save is
  // born with a random dopant (data/save.ts's defaultSave), and seeding it
  // on every entry would undo a deliberate "Remove" in Anderson's panel.
  // Dresselhaus (transmute into a crystal outright) and Majorana (fuse into
  // a hybrid) both drive the same single `playerForm` slot -- only one of
  // the two can seed a starting form, so this coin-flips which mechanic's
  // own candidate pool the seed comes from, then picks randomly within it.
  // Seeded only if the player hasn't already transmuted/fused for real
  // (`playerForm` still null).
  if (!registry.get('playerForm')) {
    const pool =
      Math.random() < 0.5
        ? allCrystals().filter((m) => !isHybridMaterial(m.name))
        : allCrystals().filter((m) => isHybridMaterial(m.name));
    registry.set('playerForm', pool[Math.floor(Math.random() * pool.length)]);
  }
  // Feynman: every move levels independently (`moveLevels`, keyed per move
  // id), with no single-active slot to default the way Kondo/Franklin/
  // Anderson/Dresselhaus-or-Majorana have -- "everything unlocked" for him
  // means every move's ceiling already at max rather than one random pick
  // among mutually-exclusive options. Unconditional, same as
  // unlockedMoves/discoveredMaterials/passivesUnlocked above: this raises
  // the ceiling only, and which tier a move is actually *carried* at is a
  // separate deliberate pick living in `carriedMoveLevels`, which this
  // never touches, so re-applying the grant on every world entry cannot
  // stamp over a player's own choice to swing a move at a lower tier.
  const maxedLevels: Partial<Record<string, number>> = { ...((registry.get('moveLevels') as Partial<Record<string, number>>) ?? {}) };
  PLAYER_MOVE_IDS.forEach((id) => {
    maxedLevels[id] = 3;
  });
  registry.set('moveLevels', maxedLevels);
  // Every stat pinned to MAX_STAT outright -- world-independent (unlike
  // Story Mode's own per-world re-leveling), so it belongs in this shared
  // grant rather than OverworldScene's own per-world leveling step. With
  // every stat already at its ceiling, there's no "this world is harder
  // than the last" progression left for the player's own side to track --
  // see enemyStatsForWorld's own Superposition-Mode branch for the matching
  // flat, difficulty-tier-scaled opponent baseline this pairs with.
  registry.set('playerStats', { quantumness: MAX_STAT, velocity: MAX_STAT, correlation: MAX_STAT });
  if (isUltraposition()) edition()?.openEverything(registry);
  persistFromRegistry(registry);
}

// How long a direction has to be let go of before the portal behind the player opens again.
const PORTAL_RESTS_MS = 600;

// How long Space has to rest, after a won fight at a pass, before a press crosses it.
const SPACE_RESTS_MS = 1500;

interface OverworldInitData {
  world?: number;
  regenerate?: boolean;
  // Only meaningful together with regenerate: true -- lands the player on
  // the freshly generated map's goalTile instead of the default startTile.
  // The backward door (OverworldScene.returnToPreviousWorld) is the one
  // caller that sets this, so walking back into an earlier world arrives
  // from its far end (already at the reached goal) rather than its near one.
  enterFrom?: 'start' | 'goal' | 'lab';
  // Set by BattleScene alone: a fight on a guardian's own row comes back to
  // that guardian's panel, where the Lab door comes back to the prompt.
  afterBattle?: boolean;
  // How that fight ended, and the hybrid of its golem where it was the golem of a
  // portal.
  won?: boolean;
  portal?: string;
  // Enters the land behind the portal of this world, with the golem that waits there.
  into?: { wild: Material; portal: string };
  // Comes out of that land again, beside its portal.
  fromPortal?: true;
  // Enters the land of the last Lab.
  lab?: boolean;
}

// One refill's survey of the ground it may place on (`surveyRespawnGround`):
// the eligible tiles, shuffled, and the rows that already hold an encounter. Both placers consume from it -- a placed
// tile is spliced out -- so the survey is walked once and spent, never rebuilt
// per item.
interface RespawnGround {
  tiles: GridPoint[];
  rowsWithEncounter: Set<number>;
}

interface Opponent {
  sprite: WorldSprite;
  stand: Stand;
}

interface WorldSprite {
  x: number;
  y: number;
  // Height of this sprite's art above its own container origin, in px before
  // the depth scale -- what the label rides on, not the art's overall size.
  size: number;
  // This sprite's ground contact below its container origin, in the same
  // units (see CRYSTAL_FOOT). updateWorldSprites lands it on the projected
  // centre of tile (x, y), so the sprite stands on that tile rather than
  // straddling its edge.
  foot: number;
  container: Phaser.GameObjects.Container;
  label?: Phaser.GameObjects.Text;
  labelPx?: number; // its text size, read off its style once
  seed: number;
  // A rival's golem is wide enough to stand well inside the frame with its
  // centre past the side of it, so its name stays for as long as the sprite
  // does. Every other name goes with its sprite's tile (updateWorldSprites).
  keepLabel?: boolean;
  // How many lanes aside its label is still shown, where figures stand side by side.
  labelLanes?: number;
  // How clear it is in the air, 1 where it is left out.
  clear?: number;
  // Planted: no wander, no bob. A loose crystal glints and drifts because it
  // is a gem hovering over the tile it sits on, but anything that meets the
  // ground -- a signboard nailed to two posts, a rival's golem standing on
  // its own two feet -- has to stay where it is put. Drifting reads as a
  // prop rather than as part of the road; bobbing carries the sprite's own
  // contact shadow up with it and reads as floating. A planted sprite is
  // still free to be alive, from art of its own that moves without leaving
  // the ground (art/boss.ts's feet-pivoted idle rig).
  still?: boolean;
  // Last visibility the culler set, so updateWorldSprites can tell a flip
  // from a frame that simply agrees with the one before it and only pause or
  // resume this sprite's tweens on the flip.
  culled?: boolean;
}

// The interface every guardian-panel file (scenes/panels/<guardian>.ts,
// tunableMoveShop.ts) is written against instead of the
// concrete `OverworldScene` class -- both `OverworldScene` (a guardian met
// mid-walk) and `HubScene` (the same guardian reopened by clicking their own
// avatar in the Lab, see HubScene.spawnGuardianAvatars) implement it,
// so a panel opens identically -- same shop, same state -- regardless of
// which scene the player is actually standing in when they open it. Genuinely
// cross-cutting dialogue infrastructure (`addDialogueButton(At)`,
// `renderPagedButtons`, `renderFarewellFooter`, `closeDialogue`, the state
// accessors, `applyPlayerForm`) plus every guardian's own per-panel session
// field (pagination/selection state) -- see CODEMAP.md's "Guardian panels"
// section for the full duplication rationale between the two classes.
// Extends Phaser.Scene (both implementers already are one -- `add`/`tweens`/
// `game`/etc. come along for free) rather than redeclaring just the handful
// of Scene members panel files happen to touch, since several also pass
// `scene` straight through to Phaser.Scene-typed helpers (avatar builders,
// `fontPx`).
export interface GuardianPanelHost extends Phaser.Scene {
  dialogueActive: boolean;
  dialogueContainer?: Phaser.GameObjects.Container;
  addDialogueButton(container: Phaser.GameObjects.Container, y: number, label: string, onClick: () => void): Phaser.GameObjects.Text;
  addQuestionButton(
    container: Phaser.GameObjects.Container,
    y: number,
    label: string,
    onClick: () => void
  ): Phaser.GameObjects.Text | Phaser.GameObjects.Container;
  addDialogueButtonAt(
    container: Phaser.GameObjects.Container,
    x: number,
    y: number,
    label: string,
    onClick: () => void,
    wrapWidth?: number,
    fontSizePxOverride?: string
  ): Phaser.GameObjects.Text;
  closeDialogue(): void;
  renderPagedButtons<T extends { name: string }>(
    container: Phaser.GameObjects.Container,
    y: number,
    items: T[],
    page: number,
    maxPerPage: number,
    labelFor: (item: T) => string,
    onPick: (item: T) => void,
    onPageChange: (page: number) => void,
    isDim?: (item: T) => boolean
  ): number;
  renderFarewellFooter(container: Phaser.GameObjects.Container, footerY: number): number;
  renderCancelFarewellFooter(
    container: Phaser.GameObjects.Container,
    footerY: number,
    cancelLabel: string,
    onCancel: () => void
  ): number;
  tokenText: Phaser.GameObjects.Text;
  qumatessence: number;
  playerMaterial: Material;
  applyPlayerForm(material: Material): void;
  // Rebuild the player's on-screen crystal in place, for a panel that
  // changes how it looks without changing the form itself (Anderson's dope
  // adds/replaces the small guest at the base, Franklin's active passives change
  // the halos on the ground under it). Both hosts draw a persistent
  // player crystal built once at scene create -- the overworld avatar and the
  // Lab's floating preview -- so neither picks up a registry change on its
  // own.
  refreshPlayerCrystal(): void;
  getUnlockedMoves(): string[];
  getVisitedWorlds(): number[];
  getDefeatedMaterials(): DiscoveredMaterial[];
  isSuperpositionMode(): boolean;
  // Bloch-only: the world to exclude from (and, via advanceToWorld, travel
  // from) the destination list -- 0 for HubScene, since the Lab isn't a
  // built world and offering every visited world (never excluding one) is
  // correct there.
  world: number;
  advanceToWorld(world: number, enterFrom?: 'start' | 'goal' | 'lab'): void;
  // Noether-only.
  shopTab: 'moves' | 'stats';
  blochPage: number;
  dresselhausPage: number;
  majoranaPage: number;
  andersonPage: number;
  andersonSelection: string | null;
  andersonMovePage: number;
  feynmanPage: number;
  // Same convention as noetherMovePreview below, for Feynman's own
  // list+detail layout (scenes/panels/feynman.ts) -- holds the id of the
  // already-unlocked move currently previewed in its detail pane. Feynman
  // has no committed-choice field of its own: leveling a move writes
  // registry/save moveLevels straight from the detail pane's confirm button.
  feynmanPreview: string | null;
  // list+detail crystal-pick step (scenes/panels/listDetail.ts) without yet
  // being committed to -- distinct from andersonSelection above, which
  // records Anderson's *committed* host choice once the player has actually
  // confirmed it (Majorana has no such committed-choice field: its panel is
  // a single browse-by-result step, so majoranaPreview alone -- holding the
  // previewed *hybrid result's* name -- drives its whole detail pane). Null
  // means "nothing previewed yet," in which case the panel falls back to
  // previewing the first candidate on the current page. Reset alongside the
  // existing per-guardian fields on both OverworldScene.create()/
  // closeDialogue() and HubScene.closeDialogue().
  dresselhausPreview: string | null;
  andersonHostPreview: string | null;
  majoranaPreview: string | null;
  // Same "which row is currently previewed" convention as
  // dresselhausPreview/majoranaPreview above, for Noether's own Moves tab
  // list+detail layout (scenes/panels/noether.ts, STYLE.md's "Noether's
  // shop"), holding a move id rather than a crystal/hybrid-result name.
  // noetherMovePage paginates its own left column the same way
  // dresselhausPage/majoranaPage do. Same reset rules (scene create,
  // closeDialogue()) as every other per-guardian field above.
  noetherMovePreview: string | null;
  noetherMovePage: number;
  // The same pair again for Noether's other tab, holding a `Stats` key
  // (data/balance.ts's STAT_LABELS) rather than a move id. Kept separate from
  // the Moves pair so switching tabs never drags one tab's selection into the
  // other's list.
  noetherStatPreview: string | null;
  noetherStatPage: number;
  // Same convention as noetherMovePreview above, for Landau's and
  // Skłodowska-Curie's own list+detail panels -- which of their two fixed
  // moves is open. Two is few enough that the moves themselves never
  // paginate; the quasiparticle list underneath the open one does.
  landauMovePreview: string | null;
  curieMovePreview: string | null;
  // Which quasiparticle those two panels are currently *previewing* for the
  // open move -- the pick only commits from the pane's own button, so this is
  // browsing state like every other preview field here. Null falls back to the
  // move's own currently-tuned class.
  landauClassPreview: MoveClass | null;
  curieClassPreview: MoveClass | null;
  // Which page of that quasiparticle list is showing, paginated by
  // renderListColumn exactly as noetherMovePage is. A form's hostable classes
  // outgrow one page at the larger text-size presets (STYLE.md's picker
  // section), and without a page field the column's own Prev/Next would have
  // nothing to write to. Reset alongside the class preview whenever the open
  // move changes, since the new move's list is a different list.
  landauClassPage: number;
  curieClassPage: number;
  // Same convention as noetherMovePreview above, for Kondo's own list+detail
  // layout (scenes/panels/kondo.ts) -- holds one of KONDO_MOVE_IDS. Kondo's
  // own panel has no committed-choice field of its own (like Majorana, not
  // like Anderson's two-step pick): this preview field alone drives its
  // whole detail pane, while the actually-committed "which one is usable in
  // battle" choice lives in registry/save kondoActiveMove instead, set only
  // by the detail pane's own confirm button.
  kondoMovePreview: string | null;
  kondoMovePage: number;
  // Franklin's own list+detail layout (scenes/panels/franklin.ts) -- holds
  // one of FRANKLIN_PASSIVE_IDS or the panel's own second-slot row id. Same
  // preview-only role as kondoMovePreview above: the committed loadout lives
  // in registry/save activePassivesByOwner/passiveSlotsByOwner, set only by
  // the detail pane's own confirm button.
  franklinPreview: string | null;
  franklinPage: number;
  // Bloch's own table+map layout (scenes/panels/bloch.ts): which world
  // number is currently previewed (highlighted in the destination table AND
  // pulsing on the Qumatuomi map), independent of and reset the same way as
  // dresselhausPreview/majoranaPreview above. Null means "nothing previewed
  // yet," in which case the panel falls back to the first travelable
  // destination.
  blochPreview: number | null;
  // Bloch-only: which unlocked epoch his table is showing the worlds of
  // (data/epochs.ts), reset with blochPreview. Null means the epoch the save
  // is on.
  blochEpoch: number | null;
  // Bloch-only: whether his table is the one of the ultraquantum road. Null means the
  // road the player is on.
  blochRoad: boolean | null;
}

// One entry per world with a guardian, dispatched data-driven through
// spawnGuardianSprite/openGuardian rather than by a per-guardian branch on
// the world number -- the same "reusable rather than per-world bespoke"
// approach the map generator and biome table use. Every guardian sets `open` explicitly: Noether (shop), Bloch
// (teleport hub), Dresselhaus (transmutation), Landau (analytic moves),
// Majorana (hybrid materials), Anderson (impurity doping, World 6), Feynman
// (move-leveling, World 7), Kondo (self-buff moves), Franklin (passive
// abilities, World 9). World 10 hosts Skłodowska-Curie (Ultimate moves), the
// guardians' own capstone. A future guardian added with no mechanic yet can
// still leave `open` unset and fall through to the shared showGuardianLore
// panel below.
// The public projection of GuardianDef the Lab reads (OverworldScene.guardianRoster).
export interface GuardianRosterEntry {
  id: string;
  name: string;
  shortName: string;
  world: number;
  blurb: string;
  labelColor: string;
  avatar: (scene: Phaser.Scene, scale?: number) => Phaser.GameObjects.Container;
  open?: (scene: GuardianPanelHost) => void;
}

interface GuardianDef {
  id: string;
  name: string;
  // The person, where `name` is their store: for the prompt that offers a talk
  // with them and for the label under the guardian's own avatar in the Lab
  // (HubScene.spawnGuardianAvatars) -- one slot in the corner clusters is far
  // too narrow for the full "Noether's Currents" form the overworld sprite's
  // own label uses.
  shortName: string;
  labelColor: string;
  strokeColor: number;
  // Shown only by showGuardianLore, the fallback panel for a guardian with no
  // `open` of their own. A guardian with a panel shows that panel's own quote
  // (scenes/panels/*.ts) instead, so this line has to stay true to the same
  // mechanic but is not what the player reads while `open` is set.
  quote: string;
  // One-line "what they do" -- the same copy docs/guardians.md's own
  // roster table uses, surfaced in-game by the hover readout on that
  // guardian's own Lab avatar (HubScene.spawnGuardianAvatars) so the room
  // isn't ten unlabelled figures with no way to tell what each one offers
  // before clicking one.
  blurb: string;
  avatar: (scene: Phaser.Scene, scale?: number) => Phaser.GameObjects.Container;
  // Every guardian now stands mid-corridor ('middle', see DESIGN.md §5) so the
  // goal tile is free for that world's boss avatar (spawnBossSprite) --
  // 'start'/'goal' stay valid tile choices for a future guardian, but nothing
  // currently uses them.
  tile: 'goal' | 'start' | 'middle';
  open?: (scene: GuardianPanelHost) => void;
}

export class OverworldScene extends Phaser.Scene implements GuardianPanelHost {
  world = 1;
  private regenerate = false;
  // 'start' (the default) spawns the player at the freshly generated map's
  // startTile, same as ever; 'goal' is set only by the backward door
  // (returnToPreviousWorld/advanceToWorld) so the player instead lands on
  // goalTile, arriving from that world's far end.
  private enterFrom: 'start' | 'goal' | 'lab' = 'start';
  private afterBattle = false;
  // The open place behind the pass of World 10 (world/worldsEnd.ts), read once per visit:
  // whether it is there, and what lies in it.
  private worldsEnd?: WorldsEnd;
  private endState: EndState = 'shut';
  private seen?: { of: boolean[][]; ground: boolean[][] };
  private risen?: Risen;
  // Whether this is the ultraquantum form of the world (src/ultraquantum/road.ts).
  private quantum = false;
  // The light it lies in, chosen in init() and nowhere else, and what is painted in it
  // (src/ultraquantum/look.ts). Both null in a world of the original road.
  private light: WorldLight | null = null;
  private look: WorldLook | null = null;
  // The pages that lie along its road (src/ultraquantum/roadNotes.ts).
  private roadNotes: RoadNotes | undefined;
  // The tile of this world's portal, while Bloch's portals are open
  // (src/ultraquantum/portals.ts).
  private portal: GridPoint | null = null;
  // Whether the player is in the land behind it, and what this land has. The fights
  // and the look are the ultraquantum ones there (`quantum`), while the run stands on
  // the original road.
  private place: PortalPlace | null = null;
  // The land of the last Lab, while it is walked, and the map of the road that waits
  // for the player outside of it.
  private lab: LabLand | null = null;
  private labOutside?: SavedMapState;
  private into: OverworldInitData['into'];
  private biome: Biome = getBiome(1);
  // True while a step is under way; stepTarget is the tile the camera is on
  // its way to (playerTile already, since a step moves the tile at once).
  private moving = false;
  private stepTarget: GridPoint | null = null;
  private playerTile = { x: 0, y: 0 };
  // Whether the player has taken a step since the scene came up (spaceTakes).
  private walked = false;
  // Whether the player last turned toward the way they came in by, which is what offers
  // it (gateAtPlayer). Sideways keeps it, and a step forward ends it.
  private facesBack = false;
  // Whether it came up from a won fight, and when Space was last pressed since (spaceTakes).
  private justWon = false;
  private lastSpace = 0;
  // Camera position, carried toward playerTile a frame at a time by
  // advanceWalk, giving a continuous "world flows past a fixed camera" feel
  // instead of a snap-cut between grid cells.
  private camPos = { x: 0, y: 0 };
  private walkable: boolean[][] = [];
  // The subset of `walkable` the player can actually walk to from the start
  // tile (world/generators/shared.ts's reachableGround). A network-shaped
  // world can carry branches the guardian's chokepoint severed from the
  // route; they are still drawn as ground, but nothing is ever placed on
  // them, since a wild or a pickup there is visible and unreachable forever.
  // Derived from the grid rather than stored in the map snapshot: the grid
  // never changes while a world is being walked, so this is recomputed
  // wherever `walkable` itself is set.
  private routeGround: boolean[][] = [];
  // The part of it that lies off the way (detourGround there), where a pickup
  // belongs. Derived from the grid as well.
  private detour: boolean[][] = [];
  private encounterTiles: (Material | null)[][] = [];
  private tokenTiles: number[][] = [];
  // How many wild crystals this map stood up at generation, which is also the
  // ceiling respawns refill it back toward -- so the Settings station's
  // encounter-density preset sets the world's standing population, not just
  // its opening one.
  private wildTarget = 0;
  // The same standing population for qumatessence. A map refills toward it
  // for as long as the player walks it: farming is intended, so the ceiling
  // is on how much sits out at once, never on how much a map gives in total
  // (DESIGN.md §2's pickup economy).
  private tokenTarget = 0;
  private flowerMap: boolean[][] = [];
  // How big the map currently standing is (data/settings.ts's world-size
  // knob, world/generators/shared.ts's WorldScale). Held per map rather than
  // read from the setting on demand: the pass geometry recomputed here
  // (respawnTiles) has to agree with the geometry the generator used, and a
  // map restored after a settings change was built at the old size.
  private mapScale: WorldScale = worldScale(1);
  private goalTile: GridPoint = { x: 0, y: 0 };
  private startTile: GridPoint = { x: 0, y: 0 };
  private midTile: GridPoint = { x: 0, y: 0 };
  // Per-tile mapgen decoration (world/mapgen.ts's WorldMap) -- `regionColor`
  // tints a tile (world 1's/3's/8's colored branches/domains), `biomeOverride`
  // swaps which world's whole biome table a tile renders with (world 9's
  // borrowed-look defect patches). Both null-filled (no override) for a world
  // whose generator doesn't use them.
  private regionColor: (number | null)[][] = [];
  private biomeOverride: (number | null)[][] = [];
  // Impassable tiles the generator built its shape around, each with the
  // radius it was punched at; the world's own off-path material draws its
  // named feature at each -- world 5's vortex pits, world 8's local moments
  // (world/generators/shared.ts's `featureCores`).
  private featureCores: FeatureCore[] = [];
  // Whole-grid terrain classification and boundary geometry, built on demand
  // by terrainPlan(). create() drops it (checkTerrainPlan) unless the map for this
  // visit is the one it was built of. Phaser reuses the same scene instance across every scene.start, so
  // a plan built for a previous visit would otherwise survive into the next
  // one; anything that ever mutates the grid mid-visit (destructible walls,
  // revealed terrain) has to drop it the same way.
  private terrainPlanCache?: TerrainPlan;
  // How that plan lies in the country (overworld/terrain/relief.ts), null where
  // the renderer can only draw level ground.
  private reliefCache: Relief | null = null;
  private planSource?: TerrainSource;
  private groundAir: GroundAir | null = null;
  private bounceTweens: Phaser.Tweens.Tween[] = [];
  // Set once this visit has asked for another scene. The change happens at
  // the end of the frame, so a second key or tap in the same frame still
  // reaches this scene, and a second change queued behind the first would
  // leave two scenes running.
  private leaving = false;
  // The player has just come out of the portal: for so many milliseconds without a direction
  // held, one still held from the way there does not lead into it again. A long frame counts
  // as a short one, since on a slow device the first ones are longer than all of it.
  private portalRests = 0;
  // Whether the portals were open when the world was laid out.
  private portalsStood = false;
  // The way to the Lab was taken while a step was under way (returnToHub).
  private hubOnArrival = false;
  // Per-frame memo for hazeTarget's forward blend, keyed by a biome's own fog
  // color: the blend factor only changes between frames, and world 9's defect
  // patches put several biomes on screen at once.
  private hazeBlend = 0;
  // What moves in the sky and the country past the rows that are drawn tile by tile
  // (terrain/farGround.ts), what stands in that country, and how far the walk has come.
  private farGfx!: Phaser.GameObjects.Graphics;
  // The sky's own life where the sea lies between it and the far country, and null elsewhere.
  private skyGfx: Phaser.GameObjects.Graphics | null = null;
  private horizon?: Horizon;
  private routeAhead = 0;
  // The least size of a sprite's name on the screen.
  private labelMinPx = LABEL_MIN_PX;
  private hazeCache = new Map<number, number>();
  // This world's forward pass as the drawing code sees it, rebuilt each frame
  // by drawWorld from gateView().
  private gate: GateView | null = null;
  private reachedGoal = false;
  private reachedMiddle = false;
  // Whether the mirage has made its offer since the player came to its row.
  // It makes the next one when they come again, so "Not yet" lets go of them.
  private challenged = false;
  // Public rather than private: read/written directly by the extracted
  // scenes/panels/*.ts guardian-panel modules (Noether/Landau/Kondo/
  // Skłodowska-Curie sell moves and stats for qumatessence), which live outside
  // this class and so can't reach a `private` field. Same reasoning applies
  // to every other field/method below marked public instead of private.
  qumatessence = 0;
  private crystalSprites: (WorldSprite & { material: Material })[] = [];
  private tokenSprites: WorldSprite[] = [];
  // 0 or 1 entries -- reuses the same WorldSprite projection/wander/bob
  // machinery as crystals and tokens (spawnGuardianSprite) so a guardian is a
  // visible, wandering landmark standing on the map rather than only
  // appearing once their dialogue triggers.
  private guardianSprites: WorldSprite[] = [];
  // 0 or 1 entries -- this world's rival, standing in the forward pass and
  // barring it for as long as it lives (spawnBossSprite/art/boss.ts's
  // makeBossCrystal). The guard is the whole of what signals a shut gate, so
  // this emptying is what "the way is open" looks like.
  private bossSprites: WorldSprite[] = [];
  // The rival whose pictures are still being painted (bringBoss).
  private bossDue: { boss: Material; learned: number | undefined; at: GridPoint; painted: () => boolean } | null = null;
  // How far away the rival can be seen, in tiles.
  private bossSight = DRAW_DISTANCE_TILES;
  // The scenery in this world's two passes: a board naming the destination at
  // each (art/passBoard.ts), except that World 1's backward exit is a door
  // instead (it leads to the Lab, which is not a place) and World 10's
  // forward pass gets no board (nothing lies beyond). The forward board only
  // stands once the rival has fallen; the backward one always does.
  private gateSprites: WorldSprite[] = [];
  private worldGfx!: Phaser.GameObjects.Graphics;
  private standingGfx!: Phaser.GameObjects.Graphics;
  private frontGfx!: Phaser.GameObjects.Graphics;
  private frameShade!: Phaser.GameObjects.Container;
  // The sea at the two ends of the country, in layers of its own under the terrain, and where
  // the land ends in it (world/shore.ts).
  private sea?: Sea;
  private coast?: Coast;
  // Where a tap takes hold of the map in the open place, live only while the player
  // stands beside it.
  private mapZone?: Phaser.GameObjects.Zone;
  private player!: Phaser.GameObjects.Container;
  private playerCrystalGfx!: Phaser.GameObjects.Container;
  private playerGround!: Phaser.GameObjects.Container;
  // The player's reflection inside the Devouring Mirror's event horizon (see
  // buildMirrorGhost): the network drawn each frame, and the silhouette it
  // is clipped to. Null in every other world.
  private mirrorNet: Phaser.GameObjects.Graphics | null = null;
  private mirrorSilhouette: Phaser.GameObjects.Graphics | null = null;
  private mirrorRotation = 0;
  playerMaterial!: Material;
  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  // The arrow keys that were down while a panel was open, each with the moment it went
  // down. There the arrows move the light over the panel (ui/keyLight.ts), so a key
  // walks again only once it has been let go and pressed anew.
  private readonly restingKeys = new Map<Phaser.Input.Keyboard.Key, number>();
  // The on-screen walking arrows (scenes/overworld/touchControls.ts), built
  // only when the Settings station's Touch Controls row resolves to on --
  // null on a keyboard machine, where nothing should sit over the world.
  private touchPad: TouchPad | null = null;
  tokenText!: Phaser.GameObjects.Text;
  private goalText!: Phaser.GameObjects.Text;
  // The interact prompt: interface, not scenery. It obeys every text-size
  // preset, sits at a fixed place on screen rather than on a tile, and is
  // what carries the choice -- approach, read, press.
  private gatePrompt!: Phaser.GameObjects.Text;
  // The same offer, made for a guardian the player has already met: its own
  // object rather than a second label on the pass prompt above, so each offer
  // owns its own text, its own hit area and its own visibility.
  private guardianPrompt!: Phaser.GameObjects.Text;
  // The canvas y both prompts stand on, just above the Lab hint, and their padding before
  // a finger's height is given to them.
  private promptBottom = 0;
  private promptPadding = { x: 8, y: 4 };
  private labHint?: Phaser.GameObjects.Text;
  dialogueActive = false;
  // The open panel, and the one place the screen learns that a panel has
  // opened or closed: every panel in the game assigns its container here
  // and every way out clears it, so the scrim and the HUD follow this write
  // (scenes/panels/scrim.ts's PanelChrome) rather than any one panel.
  // `dialogueActive` is the wider movement lock and is not that signal: the
  // pass crossing holds it with no panel up.
  private openPanel?: Phaser.GameObjects.Container;
  private panelChrome?: PanelChrome;
  get dialogueContainer(): Phaser.GameObjects.Container | undefined {
    return this.openPanel;
  }
  set dialogueContainer(panel: Phaser.GameObjects.Container | undefined) {
    this.openPanel = panel;
    this.panelChrome?.sync(panel, !!this.passFade);
  }
  // The pass crossing's own full-canvas fade (crossPass), for as long as it
  // is up: the story beat that opens over it takes no scrim on top.
  private passFade?: Phaser.GameObjects.Rectangle;
  // Which section of Noether's panel is showing -- reset to 'moves' on
  // every fresh scene create so re-entering the world doesn't strand the
  // player on the stats tab.
  shopTab: 'moves' | 'stats' = 'moves';
  // Dresselhaus's transmute list and Majorana's hybrid-result list both
  // paginate (Superposition Mode's candidate pool is every crystal in the
  // game, far more than one panel can show at once). Reset on every fresh
  // scene create and every closeDialogue().
  dresselhausPage = 0;
  majoranaPage = 0;
  // Anderson's impurity-doping panel (§5, World 6): the host crystal picked
  // to "dope in," while the panel rebuilds to ask which one of its moves to
  // learn -- null means "no doping in progress, show the host pick list."
  // Same reset/pagination rules as dresselhausPage/majoranaPage above.
  andersonSelection: string | null = null;
  andersonPage = 0;
  // Paginates the second step's own learnable-move list (renderPagedButtons)
  // -- a host only ever offers 1-2 moves in practice, but a cost-suffixed
  // label at a large text-size preset still needs the same measured
  // shrink-to-fit protection every other candidate list gets, rather than
  // an unprotected fixed render. Same reset rules as andersonPage above.
  andersonMovePage = 0;
  // Bloch's teleport hub (§5, World 2): paginated for the same reason as
  // Dresselhaus/Majorana/Anderson above -- Superposition Mode pre-seeds every
  // built world as visited, so a well-traveled player is no longer the rare
  // case Bloch's own destination list has to handle, it's the common one
  // (up to 9 destinations at once). Same reset rules.
  blochPage = 0;
  // Feynman's move-leveling list (§5, World 7): paginated for the same
  // reason as Bloch/Dresselhaus/Majorana/Anderson above -- every move the
  // player has ever unlocked across the whole game (SHOP_MOVE_IDS plus
  // Landau's/Kondo's/Anderson's own) can outgrow one panel well before
  // Superposition Mode's "every crystal" case even comes into it. Same
  // reset rules.
  feynmanPage = 0;
  feynmanPreview: string | null = null;
  // Which row is currently highlighted (not yet committed) in a list+detail
  // crystal-pick step's left column -- Dresselhaus's single step, Anderson's
  // host-pick step, and Majorana's own single browse-by-result step
  // (majoranaPreview holds the previewed *hybrid result's* name there). Same
  // reset rules as andersonSelection above.
  dresselhausPreview: string | null = null;
  andersonHostPreview: string | null = null;
  majoranaPreview: string | null = null;
  // Same reset rules as dresselhausPreview/majoranaPreview above -- see the
  // GuardianPanelHost interface's own comment on these fields.
  noetherMovePreview: string | null = null;
  noetherMovePage = 0;
  noetherStatPreview: string | null = null;
  noetherStatPage = 0;
  landauMovePreview: string | null = null;
  curieMovePreview: string | null = null;
  landauClassPreview: MoveClass | null = null;
  curieClassPreview: MoveClass | null = null;
  landauClassPage = PAGE_OF_SELECTED;
  curieClassPage = PAGE_OF_SELECTED;
  kondoMovePreview: string | null = null;
  kondoMovePage = 0;
  franklinPreview: string | null = null;
  franklinPage = 0;
  // Same reset rules as dresselhausPreview/majoranaPreview above -- see the
  // GuardianPanelHost interface's own comment on this field.
  blochPreview: number | null = null;
  blochEpoch: number | null = null;
  blochRoad: boolean | null = null;

  // One entry per world with a guardian (see GuardianDef above). Most `open`
  // callbacks call an imported scenes/panels/<guardian>.ts function with `s`
  // rather than a method on this class -- see CODEMAP.md's "Guardian
  // panels" section for which state/helpers had to become public so those
  // external modules can reach them.
  private static readonly WORLD_GUARDIANS: Partial<Record<number, GuardianDef>> = {
    1: {
      id: 'noether',
      name: "Noether's Currents",
      shortName: 'Noether',
      labelColor: '#ffe066',
      strokeColor: 0xffe066,
      quote: 'Every symmetry hides a conservation law.',
      blurb: 'Teaches ordinary moves and raises your stats.',
      avatar: makeNoetherAvatar,
      tile: 'middle',
      open: (s) => showNoetherShop(s),
    },
    2: {
      id: 'bloch',
      name: "Bloch's States",
      shortName: 'Bloch',
      labelColor: '#8fe8ff',
      strokeColor: 0x4adde0,
      quote: 'Every quantum material is a superposition of the worlds it has touched.',
      blurb: "Teleports you between worlds you've visited.",
      avatar: makeBlochAvatar,
      tile: 'middle',
      open: (s) => showBlochHub(s),
    },
    3: {
      id: 'dresselhaus',
      name: "Dresselhaus's Nanostructures",
      shortName: 'Dresselhaus',
      labelColor: '#6ee8ba',
      strokeColor: 0x4ad9a0,
      quote: 'Structure decides everything. The same carbon atoms, built as graphite, a nanotube or a single sheet, make different materials entirely.',
      blurb: 'Lets you transmute into a defeated material.',
      avatar: makeDresselhausAvatar,
      tile: 'middle',
      open: (s) => showDresselhausPanel(s),
    },
    4: {
      id: 'landau',
      name: "Landau's Formulas",
      shortName: 'Landau',
      labelColor: '#8fa0ff',
      strokeColor: 0x6a7fff,
      quote:
        'Switch on a field across the plane and every electron orbit closes. The smooth band breaks into flat levels, one fixed quantum of energy apart, with nothing in between. Learn a move from me and every strike will ask you that physics before it lands.',
      blurb: 'Teaches two quiz-gated Analytic moves.',
      avatar: makeLandauAvatar,
      tile: 'middle',
      open: (s) => showLandauPanel(s),
    },
    5: {
      id: 'majorana',
      name: "Majorana's Fusion",
      shortName: 'Majorana',
      labelColor: '#9fffb0',
      strokeColor: 0x4fd97a,
      quote: 'Split one fermion into two halves, each its own antiparticle, and see what a superconductor can hide at its edge.',
      blurb: 'Fuses two materials into a hybrid state.',
      avatar: makeMajoranaAvatar,
      tile: 'middle',
      open: (s) => showMajoranaPanel(s),
    },
    6: {
      id: 'anderson',
      name: "Anderson's Impurities",
      shortName: 'Anderson',
      labelColor: '#e8b27a',
      strokeColor: 0xc9884a,
      quote: 'Enough disorder and a wave stops spreading. It localizes, trapped by the very randomness around it.',
      blurb: 'Lets you dope in an impurity move.',
      avatar: makeAndersonAvatar,
      tile: 'middle',
      open: (s) => showAndersonPanel(s),
    },
    7: {
      id: 'feynman',
      name: "Feynman's Diagrammatics",
      shortName: 'Feynman',
      labelColor: '#ffa64a',
      strokeColor: 0xffa64a,
      quote: 'A tensor network and a Feynman diagram draw the same trick two ways, with a vertex for every point and a line for every leg.',
      blurb: 'Lets you level up a move you already know.',
      avatar: makeFeynmanAvatar,
      tile: 'middle',
      open: (s) => showFeynmanPanel(s),
    },
    8: {
      id: 'kondo',
      name: "Kondo's Clouds",
      shortName: 'Kondo',
      labelColor: '#ff8f6a',
      strokeColor: 0xe86a44,
      quote: 'A single stray spin, screened by a sea of conduction electrons until it all but disappears at low temperature.',
      blurb: 'Teaches five clouds that you raise around yourself.',
      avatar: makeKondoAvatar,
      tile: 'middle',
      open: (s) => showKondoPanel(s),
    },
    9: {
      id: 'franklin',
      name: "Franklin's Scatterings",
      shortName: 'Franklin',
      labelColor: '#c9a8e0',
      strokeColor: 0xa878c9,
      quote:
        'Fire X-rays through a crystal full of defects and the sharp spots blur into a diffuse halo. Every pore and dislocation leaves its own mark in how the beam scatters. I can teach your crystal to scatter a blow the same way.',
      blurb: 'Teaches always-on passive abilities.',
      avatar: makeFranklinAvatar,
      tile: 'middle',
      open: (s) => showFranklinPanel(s),
    },
    10: {
      id: 'sklodowskaCurie',
      name: "Skłodowska-Curie's Experiments",
      shortName: 'Skłodowska-Curie',
      labelColor: '#d9e86a',
      strokeColor: 0xc9d84a,
      quote:
        'I lead this circle of guardians, and here is our last lesson. Answer three questions in a row on everything you have learned, and your crystal will strike with a force none of the others can match.',
      blurb: 'Teaches two quiz-gated Ultimate moves.',
      avatar: makeSklodowskaCurieAvatar,
      tile: 'middle',
      open: (s) => showSklodowskaCuriePanel(s),
    },
  };

  // Everything the Lab needs to stand a met guardian in the room as their own
  // clickable avatar (HubScene.spawnGuardianAvatars): who they are (id, both
  // name forms, world), how they draw and label (avatar builder, labelColor),
  // what they offer (blurb, the hover readout's second line), and how to open
  // them (`open`, the exact same callback the walk-up path uses, rather than
  // keeping a second dispatch table in sync with WORLD_GUARDIANS by hand).
  // Everything else on GuardianDef (strokeColor, quote, tile) stays private to
  // this class.
  static guardianRoster(): GuardianRosterEntry[] {
    return Object.entries(OverworldScene.WORLD_GUARDIANS)
      .filter((entry): entry is [string, GuardianDef] => !!entry[1])
      .map(([world, guardian]) => ({
        id: guardian.id,
        name: guardian.name,
        shortName: guardian.shortName,
        world: Number(world),
        blurb: guardian.blurb,
        labelColor: guardian.labelColor,
        avatar: guardian.avatar,
        open: guardian.open,
      }));
  }

  constructor() {
    super('Overworld');
  }

  init(data: OverworldInitData) {
    this.world = data?.world ?? 1;
    this.regenerate = data?.regenerate ?? false;
    this.enterFrom = data?.enterFrom ?? 'start';
    this.afterBattle = data?.afterBattle ?? false;
    this.justWon = this.afterBattle && !!data.won;
    this.challenged = false;
    this.portalRests = data?.fromPortal ? PORTAL_RESTS_MS : 0;
    this.into = data?.into;
    this.lab = this.labToEnter(data);
    if (this.lab) this.world = this.lab.world;
    this.place = this.into || this.lab ? null : this.placeToResume(data);
    this.quantum = !!this.into || !!this.place || !!this.lab || onQuantumRoad(this.game.registry);
    this.light = this.lab ? 'lab' : this.into || this.place ? 'own' : this.quantum ? this.roadLight() : null;
    this.endState = !this.hasEnd() || !this.isRivalDefeated() ? 'shut' : edition() && this.epochHere() === MAX_EPOCH ? 'road' : 'open';
  }

  // The land of the last Lab, asked for by its door or come back to from a fight in it.
  // Any other land has the door of the Lab lead to the road again.
  private labToEnter(data?: OverworldInitData): LabLand | null {
    const extended = edition();
    const { registry } = this.game;
    const outside = registry.get('mapState') as SavedMapState | undefined;
    if (!extended || (!data?.lab && (data?.regenerate || !outside?.lab))) {
      extended?.leaveLastLab(registry);
      return null;
    }
    this.labOutside = outside?.lab ? outside.lab.outside : outside;
    return new extended.LabLand(this, outside?.lab?.fought ?? null);
  }

  // Whether the land has nothing of a world's road: no gates, no guardian of a world and
  // no visit.
  private get apart(): boolean {
    return !!this.place || !!this.lab;
  }

  // The ultraquantum road lies in the morning once the edition has ended.
  private roadLight(): WorldLight {
    return (this.game.registry.get('ultraquantum') as UltraquantumProgress | undefined)?.finished ? 'morning' : 'own';
  }

  create() {
    this.labelMinPx = isHandheldDevice() ? NOTE_PX : LABEL_MIN_PX;
    this.moving = false;
    this.walked = false;
    this.facesBack = false;
    this.lastSpace = performance.now();
    this.stepTarget = null;
    this.bounceTweens = [];
    this.leaving = false;
    this.pose = null;
    this.met = null;
    this.hubOnArrival = false;
    // Phaser reuses the same Scene instance across scene.start()/restart()
    // calls -- only init()/create() rerun, class field initializers don't --
    // so a dialogue left open when the player switches away (a debug warp,
    // Bloch's teleport -- all skip straight
    // to scene.start without closing whatever's open first) would otherwise
    // leave dialogueActive stuck true forever on this instance, freezing
    // movement (update()'s dialogueActive guard) on every future visit. Any
    // stale reference to the old (now-destroyed) panel container needs
    // clearing too.
    this.dialogueActive = false;
    this.dialogueContainer = undefined;
    this.passFade = undefined;
    this.dresselhausPage = 0;
    this.majoranaPage = 0;
    this.andersonSelection = null;
    this.andersonPage = 0;
    this.andersonMovePage = 0;
    this.blochPage = 0;
    this.feynmanPage = 0;
    this.feynmanPreview = null;
    this.dresselhausPreview = null;
    this.andersonHostPreview = null;
    this.majoranaPreview = null;
    this.noetherMovePreview = null;
    this.noetherMovePage = 0;
    this.noetherStatPreview = null;
    this.noetherStatPage = 0;
    this.landauMovePreview = null;
    this.curieMovePreview = null;
    this.landauClassPreview = null;
    this.curieClassPreview = null;
    this.landauClassPage = PAGE_OF_SELECTED;
    this.curieClassPage = PAGE_OF_SELECTED;
    this.kondoMovePreview = null;
    this.kondoMovePage = 0;
    this.franklinPreview = null;
    this.franklinPage = 0;
    this.blochPreview = null;
    this.blochEpoch = null;
    this.blochRoad = null;
    this.biome = this.lab?.biome ?? getBiome(this.world);
    this.look = (this.light && edition()?.lookOf(this, this.world, this.light)) || null;

    const state = this.game.registry;
    // Applied before any map generation or playerForm read below -- world
    // 10's own map-shape dispatch (generateMap) and `getPlayerMaterial` both
    // read `playerForm` straight from the registry, so this grant (which can
    // seed `playerForm` itself, see applySuperpositionUnlocks) has to land
    // first, not after.
    this.applySuperpositionLeveling();
    this.levelHpToWorld();
    const saved = state.get('mapState') as SavedMapState | undefined;
    // A create() that restores the map it left is the same visit resumed (a
    // battle just fought, the Lab just visited); anything else is a fresh
    // arrival, laying out a new corridor to walk.
    const resuming = saved !== undefined && saved.world === this.world && !!saved.lab === !!this.lab && !this.regenerate && mapFitsForm(saved, state);

    // World 9's rival re-rolls every time the player *arrives* in this world
    // (Hub door, Bloch's teleport, a crossed pass, a debug warp -- every path
    // that lands here goes through this same create()): clearing the cached
    // value forces resolveRival9Type()'s first read of the visit to roll
    // fresh. It then stays cached for the rest of that visit, through every
    // battle and Lab round trip, so the goal-tile boss the player walked up
    // to read is the one they end up fighting.
    // The land behind a portal is part of the visit too.
    if (this.world === 9 && !resuming && !this.into) this.game.registry.remove('rival9Type');

    if (resuming) {
      this.restoreMap(saved);
    } else {
      this.generateMap();
    }
    this.portalsStood = !!edition()?.portalStands(state);
    if (!this.apart) this.standPortal(resuming ? saved.portal : undefined);
    else if (this.lab) this.portal = null;
    else if (resuming) this.portal = saved.portal ?? null;
    this.camPos = { x: this.playerTile.x, y: this.playerTile.y };

    const nextSky = this.lab ? null : drawSky(this, this.world, this.biome, this.look);
    // The sky's own life with the country past the rows of the ground, and what stands on
    // it, all behind the ground itself.
    const layer = () => this.look?.layer(this) ?? addFastGraphics(this);
    // In the last world the sea lies between the sky and that country. The sky's life is then a
    // layer of its own, drawn with the sea and by its program (sea.ts).
    this.coast = this.coastHere();
    const overSea = !!this.coast?.north;
    this.skyGfx = overSea ? (this.look?.plainLayer(this) ?? addFastGraphics(this)) : null;
    if (this.skyGfx) {
      inAir(this.skyGfx);
      this.sea = this.addSea();
      this.risen = this.addRisen();
    }
    this.farGfx = addFarGround(this, this.look);
    if (this.lab) this.farGfx.setDepth(this.lab.behindAll);
    const from = this.children.length;
    this.horizon = this.lab ? undefined : addHorizon(this, this.world, nextSky, this.look, this.coast, this.entranceRow());
    const farThings = this.children.list.slice(from);
    this.lab?.raise(this.look);
    if (!overSea) {
      this.sea = this.coast && this.addSea();
      this.risen = undefined;
    }
    // Cleared and painted again on every frame (drawWorld), which is what a
    // FastGraphics is for.
    this.worldGfx = this.look?.layer(this) ?? addLandLayer(this);
    this.groundAir = this.worldGfx instanceof LandLayer ? null : addGroundAir(this);
    // The level land has its air in a layer over it. What stands there far away goes over
    // that layer where it has air of its own, and else stays behind the mist and the land.
    if (this.groundAir && !this.horizon?.mist) for (const thing of farThings) this.children.bringToTop(thing);
    this.checkTerrainPlan();
    this.standingGfx = layer();
    this.risen?.raisePath();
    this.frameShade = addFrameShade(this, this.look?.shade.color ?? this.biome.skyTop, this.look?.shade.strength);
    // What stands in front of the player's crystal, over it and under every
    // prompt (terrain/standing.ts's standingLayer). Painted with the ground.
    this.frontGfx = layer().setDepth(FRONT_LAYER_DEPTH);
    this.spawnCrystalSprites();
    this.spawnTokenSprites();
    this.spawnGuardianSprite();
    this.spawnBossSprite();
    this.spawnGateSprites();
    const place = this.endPlace();
    this.worldsEnd = place && new WorldsEnd(this, place);
    this.mapZone = this.worldsEnd && this.makeMapZone();
    if (this.lab) this.lab.playScore();
    else music.play(`overworld:${this.world}`);

    this.qumatessence = (state.get('qumatessence') as number) || 0;
    this.playerMaterial = getPlayerMaterial(state);
    this.shopTab = 'moves';
    if (!this.lab) this.recordVisit();

    // Corner HUD block, top left: the world name, and under it the
    // qumatessence counter, one column of plates at the same margin. A long
    // world name or a big text-size setting wraps onto a second line, and the
    // rest of the column moves down with it. No permanent key-hint lines for
    // movement or Space live in this corner -- the Lab's Tutorial station is
    // the canonical replayable recap for those (data/tutorial.ts), and a fixed
    // on-screen reminder here would just duplicate it while adding more
    // overflow risk to a corner that's already tight. The one deliberate
    // exception is the Enter hint in the opposite (bottom-right) corner --
    // Enter's world<->Lab shuttle is used far more often than the other
    // keys, so it stays visible on every screen rather than relying on the
    // one-time tip/replayable recap alone.
    const name = this.nameOf(this.world);
    const worldLabel = this.add
      .text(8, 8, this.lab ? 'The Ultralab' : this.place ? say('Behind the ultraportal, {world}', { world: name }) : say('World {n}, {world}', { n: this.world, world: name }), {
        fontSize: fontPx(this, 16),
        fontStyle: 'bold',
        color: '#ffffff',
        backgroundColor: HUD_PLATE,
        padding: { x: 9, y: 3 },
        wordWrap: { width: CANVAS_W - 16 },
      })
      .setDepth(50);
    // Once a second epoch is unlocked the label carries which one this is,
    // on a line of its own under the world's name: the same world can be
    // stood in at any epoch unlocked, and nothing else on screen tells them
    // apart.
    const hudLabels = [worldLabel];
    if (this.quantum || getEpochUnlocked(this.game.registry) > DEFAULT_EPOCH) {
      const line = this.lab
        ? this.lab.countLine()
        : this.quantum
        ? say('Quantum epoch {n} of {of}', { n: (this.game.registry.get('ultraquantum') as UltraquantumProgress).epoch, of: MAX_EPOCH })
        : say('Epoch {n} of {of}', { n: getEpoch(this.game.registry), of: MAX_EPOCH });
      const epochLabel = this.add
        .text(8, 8 + worldLabel.height + 2, line, {
          fontSize: fontPx(this, 12),
          fontFamily: DISPLAY_FONT_FAMILY,
          color: GOLD_ACCENT_HEX,
          backgroundColor: HUD_PLATE,
          padding: { x: 9, y: 2 },
        })
        .setDepth(50);
      hudLabels.push(epochLabel);
    }
    const above = hudLabels[hudLabels.length - 1];
    this.tokenText = addQumatessenceCounter(this, 8, above.y + above.height + 3, this.qumatessence).setDepth(50);
    // Directly under the corner block, whatever height the text size and a
    // wrapped world name give that, and set no larger than the Normal preset:
    // the rival's name hangs over its head not far below.
    const hudBottom = Math.max(...[...hudLabels, this.tokenText].map((label) => label.y + label.height));
    this.goalText = this.add
      .text(CANVAS_W / 2, hudBottom + 6, this.lab?.gateLine() ?? (this.quantum ? edition()?.goalLine(this.game.registry, this.world, this.isRivalDefeated()) : worldGoalTextFor(this.world, this.isRivalDefeated())) ?? 'You reached the far edge of this world!', {
        fontSize: `${Math.round(14 * Math.min(fontScale(this), 1.5))}px`,
        color: '#ffffff',
        backgroundColor: HUD_PLATE,
        padding: { x: 6, y: 4 },
        align: 'center',
        wordWrap: { width: CANVAS_W - 40 },
      })
      .setOrigin(0.5, 0)
      .setDepth(50)
      .setVisible(false);
    // The way back to the Lab, said and offered in the same object: the hint
    // is itself the button, so a player who cannot press Enter can tap it.
    // With the walking arrows up it says so in the words a touchscreen player
    // is reading it in, and it is a target a finger can hit (ui/touch.ts).
    const touchOn = this.touchControlsOn();
    const labHint = this.add
      .text(CANVAS_W - 8, CANVAS_H - 8, this.lab ? (touchOn ? 'Tap here for your own Lab' : 'Press Enter to go to your own Lab') : touchOn ? 'Tap here for the Lab' : 'Press Enter to go to the Lab', {
        fontSize: fontPx(this, 12),
        color: ON_BUTTON,
        backgroundColor: HUD_PLATE,
        padding: touchOn ? { x: 12, y: 10 } : { x: 8, y: 3 },
      })
      .setOrigin(1, 1)
      .setDepth(50);
    forFinger(labHint).setInteractive({ useHandCursor: true });
    labHint.on('pointerdown', () => {
      if (!inPressGrace()) this.returnToHub();
    });
    // The labels that stand on screen whenever no panel is open; the prompts
    // and the far-edge line below come and go with where the player is
    // standing, and already stand down for a panel in update(). The Lab hint
    // is one of them at a keyboard, where Enter leaves for the Lab only while
    // no panel is open. On a touchscreen the hint is the way out of a panel
    // too, so there it stays tappable above one wherever that leaves it room.
    if (!touchOn) hudLabels.push(labHint);
    // With the golem of a portal beaten, a way straight back out of its land.
    if (this.place && !this.place.golem) {
      const back = this.add
        .text(8, hudBottom + 8, 'Back through the ultraportal', { fontSize: fontPx(this, 13), color: ON_BUTTON, backgroundColor: HUD_PLATE, padding: { x: 10, y: 5 } })
        .setDepth(50)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => {
          if (!inPressGrace() && !this.dialogueActive) this.leavePlace();
        });
      forFinger(back);
      hudLabels.push(back);
    }
    this.panelChrome = new PanelChrome(this, this.tokenText, hudLabels, touchOn ? labHint : undefined);
    // Interface, not scenery: fixed on screen, sized by the text preset, and
    // sitting low and centred where the pass itself is, so the offer reads as
    // attached to what the player is looking at without being painted into
    // the world. It is the only thing that arrives at the threshold -- the
    // board and the guard were always there.
    //
    // Stacked above the Lab hint by measuring it rather than by a fixed
    // offset: both grow with the text-size preset, and at the largest one a
    // guessed gap puts the two plates through each other. Where exactly is
    // showPrompt's to decide, since it depends on how the offer wraps.
    this.labHint = labHint;
    this.promptBottom = labHint.y - labHint.height - 6;
    this.promptPadding = touchOn ? { x: 12, y: 10 } : { x: 8, y: 4 };
    const promptStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontSize: fontPx(this, PROMPT_PX),
      color: '#e6d9ff',
      backgroundColor: HUD_PLATE,
      padding: this.promptPadding,
      align: 'center',
    };
    this.gatePrompt = this.add.text(0, 0, '', promptStyle).setDepth(50).setVisible(false);
    // Clicking the prompt does what the key does, at once also where the key
    // rests after a won fight (spaceTakes). The prompt is interactive exactly while it
    // is on screen -- so the affordance and the hit area are the same object
    // and cannot drift apart.
    this.gatePrompt.on('pointerdown', () => {
      if (!inPressGrace()) this.confirmGate();
    });

    // Standing with a guardian is offered the same way standing at a pass is,
    // in the same place on screen and in the same words, since it is the same
    // kind of thing: a landmark the player has walked up to, and a keypress
    // that accepts what it offers.
    this.guardianPrompt = this.add.text(0, 0, '', promptStyle).setDepth(50).setVisible(false);
    this.guardianPrompt.on('pointerdown', () => {
      if (!inPressGrace()) this.talkToGuardian();
    });

    // The player is a crystal too, not a trainer commanding one -- the
    // overworld avatar is just the player's current form (playerMaterial,
    // Silicon by default or whatever Dresselhaus transmuted them into) rendered
    // the same way a wild crystal is, floating and bobbing rather than
    // walking.
    this.player = this.add.container(CANVAS_W / 2, PLAYER_GROUND_Y - PLAYER_FOOT);
    this.playerCrystalGfx = makeCrystal(this, PLAYER_CRYSTAL_SIZE, this.playerMaterial.color, this.playerMaterial.variant, {
      seed: this.playerMaterial.name,
      hybrid: this.playerMaterial.hybridParents,
      dopant: getPlayerDopantLook(this.game.registry),
      rim: this.look?.rim ?? this.biome.rim,
    });
    this.playerGround = this.add.container(0, 0);
    this.player.add([this.playerGround, this.playerCrystalGfx]);
    this.dressPlayerCrystal();
    this.drawPlayerGround();
    this.player.setDepth(PLAYER_DEPTH);
    this.idleBob();
    this.buildMirrorGhost();
    this.roadNotes = this.quantum && !this.apart ? edition()?.layRoadNotes(this, this.world, this.goalText) : undefined;

    this.cursors = this.input.keyboard!.createCursorKeys();
    // macOS sends no keyup for a key let go while Cmd is down, which would
    // leave the player walking on: every key counts as up once Cmd is.
    this.input.keyboard!.on('keyup', (event: KeyboardEvent) => {
      if (event.key === 'Meta') this.input.keyboard!.resetKeys();
    });
    // Below the dialogue panels' depth 100: a panel covers the arrows while
    // it is open, and update() hides them outright for as long as it is.
    this.touchPad = touchOn ? createTouchPad(this, 60) : null;
    // A second quick press of a key or a finger lands here, in the scene that
    // has just come up in the place of the last one, and would cross the pass
    // or leave for the Lab unasked.
    armPressGrace(SCENE_GRACE_MS);
    new KeyLight(this);
    onKeyPress(this, 'ENTER', () => {
      if (!this.dialogueActive && !inPressGrace()) this.returnToHub();
    });
    onKeyPress(this, 'SPACE', () => {
      if (!inPressGrace()) this.confirmAction();
    });
    // After the confirm, which asks for the press before this one. It hears every press of
    // Space, also one that the light of the arrows has taken.
    this.input.keyboard!.on('keydown-SPACE', (event: KeyboardEvent) => {
      if (!event.repeat) this.lastSpace = performance.now();
    });
    installFullscreenKey(this);

    // Defensive fallback only -- TitleScene normally seeds all of these
    // from localStorage (data/save.ts) before Overworld ever runs. Only
    // relevant if this scene is ever launched directly (ad hoc dev testing).
    if (state.get('qumatessence') === undefined) {
      state.set('qumatessence', 0);
      state.set('unlockedMoves', [...PLAYER_MATERIAL.moves]);
      state.set('playerHp', wildHpForWorld(this.world));
      state.set('rivalDefeated', {});
      state.set('epoch', DEFAULT_EPOCH);
      state.set('epochUnlocked', DEFAULT_EPOCH);
      state.set('epochProgress', {});
      state.set('discoveredMaterials', []);
      state.set('playerStats', { ...DEFAULT_STATS });
      state.set('visitedWorlds', []);
      state.set('defeatedMaterials', []);
      state.set('playerForm', null);
      state.set('metGuardians', []);
      state.set('kondoActiveMove', null);
      state.set('passivesUnlocked', []);
      state.set('activePassivesByOwner', {});
      state.set('passiveSlotsByOwner', {});
      state.set('moveClassTuning', {});
      state.set('ultimateClassesUnlocked', {});
      state.set('andersonDopant', null);
    }

    // Same "don't stack on top of an already-open panel" guard the old
    // first-run tutorial used -- the player's starting tile is never on the
    // middle row, so this only actually skips in practice if a future change
    // moves the start closer to it.
    const finishEntry = () => {
      this.maybeAutoOpenMiddleDialogue(!this.afterBattle);
      if (this.dialogueActive) return;
      // One tip at a time: the one of the edition waits for the next entry after the first.
      if (!hasSeenTip(this.game.registry, 'controls')) return this.showTutorialTip('controls');
      const land = this.lab ? 'lab' : this.place ? 'portal' : this.quantum ? 'road' : null;
      if (land) edition()?.tellTip(this, edition()!.entryTip(this.game.registry, land));
    };
    // World lore is the more "establishing" content when both are due on
    // the same entry, so it plays first and finishEntry (the guardian's
    // auto-dialogue, then the controls tip) only runs once it's dismissed.
    // Ahead of a first entry's lore comes the release of the world before it,
    // when that is still untold: its rival fell and the player got here by
    // the Lab's door or Bloch rather than through the pass.
    const lore = worldLoreFor(this.world, storyLength(this.game.registry));
    const extended = this.quantum ? edition() : null;
    // Back from a portal with a part of a recipe.
    const parts = this.place && this.afterBattle ? edition()?.partToRead(this.game.registry) : undefined;
    if (this.lab) {
      this.showChapters(this.lab.news(), finishEntry);
    } else if (this.place) {
      this.showChapters(parts ?? [], finishEntry);
    } else if (extended) {
      this.showChapters(extended.entryChapters(this.game.registry), finishEntry);
    } else if (lore && !hasSeenWorldLore(this.game.registry, this.world)) {
      const tellLore = () => this.showWorldLore(lore, finishEntry);
      if (this.isRivalDefeated(this.world - 1)) this.showStoryBeat(this.world - 1, tellLore);
      else tellLore();
    } else {
      finishEntry();
    }
    if (this.afterBattle && !this.dialogueActive) this.riseFrom();
  }

  isSuperpositionMode(): boolean {
    return !!this.game.registry.get('superpositionMode');
  }

  // Superposition Mode (Title screen toggle, data/save.ts's `superpositionMode`):
  // every guardian's own blanket "already unlocked" grant -- moves, passives,
  // visited worlds, Materialdex, the random active picks for Kondo/Franklin/
  // Dresselhaus-or-Majorana, Feynman's moves all maxed, and the
  // player's own stats all pinned to MAX_STAT -- lives in the shared
  // applySuperpositionUnlocks above BUILT_WORLDS, world-independent (no
  // "this world is harder than the last" progression left to re-level once
  // every stat is already at its ceiling), so HubScene.create applies it too,
  // on the Lab itself. The HP half of "re-level for the world just entered"
  // is levelHpToWorld below, which both modes run.
  private applySuperpositionLeveling() {
    if (!this.isSuperpositionMode()) return;
    applySuperpositionUnlocks(this.game.registry);
    persistFromRegistry(this.game.registry);
  }

  // Max HP is a function of the world the fight happens in, not of the
  // crystal the player is wearing (data/balance.ts's `wildHpForWorld`), so
  // arriving in a world sets the player's HP to that world's own number --
  // on every entry, whether it came from the Hub door, a crossed pass,
  // Bloch's teleport or a world door. Nothing outside a battle damages the
  // player and BattleScene heals them to full win or lose, so the number
  // being reset here is always another world's cap rather than real
  // attrition: without this, the first fight after moving up a world would
  // open at the previous world's smaller maximum. Walking back to an earlier
  // world lands at that world's lower cap by the same rule.
  private levelHpToWorld() {
    this.game.registry.set('playerHp', wildHpForWorld(this.world));
    persistFromRegistry(this.game.registry);
  }

  // Contextual onboarding (data/tutorial.ts's TUTORIAL_TIPS): each tip fires
  // once per save, the moment its own feature actually becomes relevant --
  // see the call sites in maybeTriggerEncounter (encounter), startBattle
  // (battle), maybeCollectToken (qumatessence), openGuardian (guardian), and
  // maybeReachGoal (goal), plus the 'controls' call right above this
  // method. `onClose` is whatever the caller was about to do next (open
  // the encounter panel, launch the battle, ...) -- it always still runs,
  // either immediately (tip already seen) or after the player dismisses the
  // popup (first time), so callers don't need their own seen/unseen branch.
  private showTutorialTip(id: TutorialTipId, onClose?: () => void) {
    if (hasSeenTip(this.game.registry, id)) {
      onClose?.();
      return;
    }
    markTipSeen(this.game.registry, id);
    persistFromRegistry(this.game.registry);
    // With the Settings station's Tutorial Tips row off, the tip is marked on
    // the way past and the popup itself skipped, so the Lab's Tutorial station
    // still lists this topic on the same schedule and holds its text.
    if (!tutorialTipsEnabled(this.game.registry)) {
      onClose?.();
      return;
    }
    const body = tipBodyFor(id, storyLength(this.game.registry), this.game.registry);
    this.renderTutorialTipPopup(TUTORIAL_TIPS[id].title, body.split('\n\n'), onClose);
  }

  private renderTutorialTipPopup(title: string, paragraphs: string[], onClose?: () => void) {
    showTipPopup(this, title, paragraphs, onClose);
  }

  // Fresh random layout -- used on first load and whenever the player
  // explicitly changes worlds (Hub door, Bloch's teleport, a debug warp),
  // which is the one action meant to reshuffle the map.
  private generateMap() {
    this.reachedGoal = false;
    this.reachedMiddle = false;
    if (this.into) return this.generatePlace(this.into);
    if (this.lab) return this.generateLab(this.lab);

    // How big this world is, read fresh from the Settings station's knob
    // (like the encounter density below it) and applied to the grid before
    // anything is laid out on it -- the projection's own dimensions, the
    // generator's lengths, and every grid this scene allocates below all
    // have to be the same size as each other.
    this.mapScale = worldScale(worldSizeFactor(this.worldSize()));
    // World 10's own shape is dispatched by the player's current material
    // type (world/generators/world10.ts) -- every other world ignores this
    // param.
    const playerType = this.world === 10 ? getPlayerMaterial(this.game.registry).type : undefined;
    const dims = gridDimsFor(this.mapScale.factor, isRoomy(this.world, playerType));
    setActiveGridDims(dims.w, dims.h);
    this.playerTile = { x: Math.floor(gridW() / 2), y: gridH() - this.mapScale.tiles(5) };

    const wildPool = this.wildPool();
    const made = generateWorldMap(gridW(), gridH(), this.playerTile, this.world, this.mapScale, playerType);
    const map = this.hasEnd() ? withEnd(made) : this.hasShore() ? withShore(made) : made;
    setActiveGridDims(gridW(), map.walkable.length);
    this.playerTile = { ...map.start };
    this.walkable = this.hasEnd() ? openEnd(map.walkable, map.goal, this.endState) : map.walkable;
    this.routeGround = reachableGround(this.walkable, gridW(), gridH(), map.start);
    this.tokenTiles = map.tokens;
    this.goalTile = map.goal;
    this.startTile = map.start;
    this.detour = detourGround(this.walkable, gridW(), gridH(), map.start, map.goal, this.mapScale);
    this.midTile = map.mid;
    this.regionColor = map.regionColor;
    this.biomeOverride = map.biomeOverride;
    this.featureCores = map.featureCores;

    // The backward door (returnToPreviousWorld) lands the player on this
    // freshly generated map's goalTile instead of the corridor's south-edge
    // startTile -- walking in from the far end, already at the reached
    // goal, rather than re-walking the whole corridor. Overriding playerTile
    // here (after generateWorldMap already used the default south-edge
    // point to lay the corridor out) leaves map generation itself untouched.
    // Landing on the pass mouth rather than in the throat itself: the throat
    // is the rival's tile whenever this world's rival still stands, and
    // walking in from the far end must not put the player on the wrong side
    // of a guard they have not beaten.
    if (this.enterFrom !== 'start') {
      this.playerTile = { x: this.goalTile.x, y: this.goalTile.y + 1 };
      this.reachedGoal = true;
    }
    // Out of the last Lab one comes back on the road that leads there.
    if (this.enterFrom === 'lab' && this.endState === 'road') this.playerTile = { x: this.end().x, y: LAB_ROAD_ROW };

    this.encounterTiles = Array.from({ length: gridH() }, () => Array(gridW()).fill(null));
    this.flowerMap = Array.from({ length: gridH() }, () => Array(gridW()).fill(false));
    this.crystalSprites = [];
    this.tokenSprites = [];

    // Ground decoration is scattered over the walkable route itself
    // (terrain/decoration.ts): each world's motif is a property of the
    // ground it teaches with -- orbit rings, spin-wave ripples, cracks --
    // and belongs underfoot. Impassable tiles carry their material's own
    // accent instead (terrain/materials/), so decorating them too would
    // stack two treatments on one fill.
    for (let y = 0; y < gridH(); y++) {
      for (let x = 0; x < gridW(); x++) {
        if (this.walkable[y][x]) {
          this.flowerMap[y][x] = Math.random() < this.biome.decorationChance;
        }
      }
    }

    // One wild encounter roll per corridor row (not per tile) so encounter
    // density stays roughly constant regardless of how wide the corridor
    // is -- placed at a random column within that row's walkable band.
    const encounterChance = this.encounterChance();
    const landmarks = this.landmarkKeys();
    // One row's attempt: a random column inside that row's walkable band,
    // taken unless something already owns the tile. Both the density roll
    // and the guarantee under it go through this, so a wild placed either
    // way obeys the same rules.
    const placeWildOn = (r: CorridorRow): boolean => {
      if (r.y === this.playerTile.y) return false; // never spawn right on the player
      const x = r.left + Math.floor(Math.random() * (r.right - r.left + 1));
      if (this.tokenTiles[r.y][x]) return false;
      if (landmarks.has(`${x},${r.y}`)) return false;
      if (this.encounterTiles[r.y].some(Boolean)) return false;
      if (!this.leavesWayOpen({ x, y: r.y })) return false;
      this.encounterTiles[r.y][x] = Phaser.Utils.Array.GetRandom(wildPool);
      return true;
    };

    if (wildPool.length > 0) {
      let placed = 0;
      map.rows.forEach((r) => {
        if (Math.random() >= encounterChance) return;
        if (placeWildOn(r)) placed++;
      });

      // The refill ceiling below is read off this very scatter, so a map that
      // rolled few wilds would stay poor for the whole visit, and one that
      // rolled none would stay empty. The rest up to the preset's own least
      // number is therefore stood up outright, on rows still free -- what keeps
      // DESIGN.md §2's promise that walking a corridor can always find more.
      const least = Math.round(leastWilds(encounterChance) * map.room);
      for (const r of Phaser.Utils.Array.Shuffle(map.rows.slice())) {
        if (placed >= least) break;
        if (placeWildOn(r)) placed++;
      }
    }

    // What this map stood up is what respawns refill it back toward -- both
    // read off the actual placements above rather than re-derived, so density
    // and the token scatter's own count each stay the single knob they
    // already are.
    this.wildTarget = this.encounterTiles.reduce((n, row) => n + row.filter(Boolean).length, 0);
    this.tokenTarget = this.tokenTiles.reduce((n, row) => n + row.filter((v) => v > 0).length, 0);

    // Landing via the backward door (enterFrom === 'goal', above) needs this
    // freshly generated layout snapshotted immediately, not just held in
    // memory -- a wild fight fought anywhere in this world (e.g. answering
    // pressing at the pass mouth) round
    // trips through BattleScene with no `regenerate` flag, and create()
    // restores from this saved snapshot rather than calling generateMap()
    // again; without saving here that restore would fall back to whatever
    // was saved for a *different* world and regenerate from the ordinary
    // south-edge startTile instead.
    if (this.enterFrom !== 'start') this.saveMapState();
  }

  // The Lab's Settings station (panels/hubStations.ts's showSettingsPanel)
  // knob: the per-corridor-row chance a wild crystal spawns, one of
  // data/settings.ts's DENSITY_PRESETS. Read fresh at map-generation time
  // rather than cached, so a mid-run Settings change takes effect the next
  // time a map is (re)generated.
  private encounterChance(): number {
    return (this.game.registry.get('encounterDensity') as number) ?? DEFAULT_ENCOUNTER_DENSITY;
  }

  // The same station's touch-controls knob, resolved through
  // data/settings.ts's fingerWalks so 'Auto' means "whatever this
  // device is". Read once per scene create: the arrows, the Lab hint's own
  // wording and the pass prompt's width are all built from one answer, so
  // a change made in the Lab lands on the next world entered.
  private touchControlsOn(): boolean {
    return fingerWalks(this.game.registry);
  }

  // The same station's world-size knob, read at the same moment and for the
  // same reason: a world is built at whatever size the setting says when it
  // is generated, and keeps that size for as long as it stands.
  private worldSize(): WorldSizeId {
    return (this.game.registry.get('worldSize') as WorldSizeId) ?? DEFAULT_WORLD_SIZE;
  }

  // Round trip through BattleScene resumes here -- restores the exact
  // layout and player position saveMapState() captured right before the
  // battle started, instead of rolling a brand new map.
  private restoreMap(saved: SavedMapState) {
    // The size the saved grid was actually built at, taken from the grid
    // itself rather than from the setting: the player may have changed the
    // world-size knob in the Lab and come back through the door to a world
    // still standing at its old size, and the projection has to draw the map
    // in hand, not the one the setting would generate next.
    setActiveGridDims(saved.walkable[0]?.length ?? gridW(), saved.walkable.length);
    this.mapScale = scaleOfGrid(saved.walkable.length - (this.hasEnd() ? END_ROWS : this.hasShore() ? SHORE_ROWS : 0));
    this.playerTile = { ...saved.playerTile };
    this.walkable = this.hasEnd() ? openEnd(saved.walkable, saved.goalTile, this.endState) : saved.walkable;
    this.routeGround = reachableGround(this.walkable, gridW(), gridH(), saved.startTile);
    this.tokenTiles = saved.tokenTiles;
    this.encounterTiles = saved.encounterTiles;
    this.flowerMap = saved.flowerMap;
    this.goalTile = saved.goalTile;
    this.startTile = saved.startTile;
    this.detour = detourGround(this.walkable, gridW(), gridH(), saved.startTile, saved.goalTile, this.mapScale);
    this.midTile = saved.midTile;
    this.regionColor = saved.regionColor;
    this.biomeOverride = saved.biomeOverride;
    this.featureCores = saved.featureCores;
    this.reachedGoal = saved.reachedGoal;
    this.reachedMiddle = saved.reachedMiddle;
    this.wildTarget = saved.wildTarget;
    this.tokenTarget = saved.tokenTarget;
    this.crystalSprites = [];
    this.tokenSprites = [];
  }

  private saveMapState(fought: number | null = null) {
    const saved: SavedMapState = {
      world: this.world,
      playerTile: { ...this.playerTile },
      walkable: this.walkable,
      tokenTiles: this.tokenTiles,
      encounterTiles: this.encounterTiles,
      flowerMap: this.flowerMap,
      goalTile: this.goalTile,
      startTile: this.startTile,
      midTile: this.midTile,
      regionColor: this.regionColor,
      biomeOverride: this.biomeOverride,
      featureCores: this.featureCores,
      reachedGoal: this.reachedGoal,
      reachedMiddle: this.reachedMiddle,
      wildTarget: this.wildTarget,
      tokenTarget: this.tokenTarget,
      portal: this.portal,
      place: this.place ?? undefined,
      lab: this.lab ? { fought, outside: this.labOutside } : undefined,
      form: getPlayerMaterial(this.game.registry).type,
    };
    this.game.registry.set('mapState', saved);
  }

  // Every path back to the Hub (Enter, the World 10 finale, stepping back
  // through World 1's own start door) goes through this rather than calling
  // `scene.start('Hub')` directly -- saveMapState() only fires at specific
  // event tiles (encounter/goal/middle) otherwise, so a player who simply
  // walks around and leaves without hitting one of those would find `mapState`
  // stale or (on a world visited for the first time) entirely absent, and the
  // Hub door's next "resume in place" attempt would silently regenerate a
  // fresh map instead (HubScene.canResumeWorld() checks this same `mapState`
  // key to decide whether its door/Enter-key promise a resume at all).
  // Leaves through closeDialogue() first, the same way advanceToWorld/
  // returnToPreviousWorld do: a touchscreen's Lab line works over an open panel, and a
  // panel's move-effect preview chain (art/moveEffectPreview.ts) is keyed on
  // this scene instance, which Phaser reuses across scene.start -- so a chain
  // left registered here would be seen as already running the next time the
  // same panel opens, with its timer long since destroyed by the scene's own
  // shutdown and nothing left to restart it.
  // Asked for in the middle of a step, it waits for the step to arrive
  // (advanceWalk), so the tile the player is saved on is one whose arrival has
  // happened: its wild, its token or its guardian would otherwise be passed
  // over. An arrival that opens a panel takes the place of leaving.
  private returnToHub() {
    if (this.leaving || waitsForAnswer(this.dialogueContainer)) return;
    if (this.moving) {
      this.hubOnArrival = true;
      return;
    }
    this.closeDialogue();
    this.saveMapState();
    // The Lab's door leads back to the portal, and not behind it.
    if (this.place) this.game.registry.set('mapState', this.place.outside);
    this.leaveLab();
    this.leaveTo('Hub');
  }

  // The last Lab keeps the tile the player is on in the save, and gives the map of the
  // road back to its door.
  private leaveLab() {
    if (!this.lab) return;
    this.lab.stay(this.playerTile);
    if (this.labOutside) this.game.registry.set('mapState', this.labOutside);
    else this.game.registry.remove('mapState');
  }

  private leaveTo(scene: string, data?: object, foe: () => Opponent | null = () => null) {
    if (this.leaving) return;
    this.leaving = true;
    // A battle breaks in, unless its opponent speaks first.
    if (scene !== 'Battle') return changeScene(this, scene, data);
    const { meeting, place } = data as { meeting?: Meeting; place: ArenaPlace };
    if (stillness()) return changeScene(this, scene, data);
    changeScene(this, scene, data, meeting ? 'fade' : 'dive', this.diveInto(place, foe()));
  }

  // How far the camera is on its way from the road into the place of a fight, or back from it
  // (battle/dive.ts). `camPos` stays where the player is.
  private pose: (Pose & { share: number; into: boolean }) | null = null;

  private diveInto(place: ArenaPlace, foe: Opponent | null) {
    const to = arenaCamera(this, place);
    // It leaves from where it hovers at this moment, a little beside the middle of its tile.
    const from = foe && this.metAt(foe.sprite);
    const sky = this.children.list.filter((o): o is Phaser.GameObjects.Image | Phaser.GameObjects.Container => o.name === SKY);
    const far = [...sky, this.frameShade].map((o) => ({ o, own: { x: o.x, scaleX: o.scaleX, scaleY: o.scaleY } }));
    this.bounceTweens.forEach((tween) => tween.remove());
    this.tweens.killTweensOf(this.player);
    const lifted = this.player.y - (PLAYER_GROUND_Y - PLAYER_FOOT);
    // Only the world is seen on the way.
    for (const o of this.children.list as Phaser.GameObjects.Text[]) if (o.depth > FRONT_LAYER_DEPTH && (o as unknown) !== this.frameShade) o.setVisible(false);
    return {
      ms: DIVE_MS,
      to: (share: number) => {
        const pose = poseAt(share, to, this.camPos, PLAYER_GROUND_Y, PLAYER_CRYSTAL_SIZE);
        this.pose = { ...pose, share, into: true };
        lookAt(this.cameras.main, pose.zoom);
        const foot = projectStanding(pose.lane, pose.ahead);
        const uneven = foot.y - this.inView(pose, () => riseAt(pose.lane, pose.ahead, foot.scale));
        // The ground of the arena lies level under it.
        const y = Phaser.Math.Linear(uneven, pose.y, share);
        this.player.setScale(pose.size).setAngle(0);
        this.player.setPosition(pose.x, y - pose.over + lifted * (1 - share));
        for (const { o, own } of far) holdBack(o, pose.zoom, own, o.name === SKY ? skyTall(share) : 1);
        if (!foe) return;
        const { sprite, stand } = foe;
        const way = wayOf(share, pose, to, sprite, stand);
        const hilly = way.y - this.inView(pose, () => riseAt(way.lane, way.ahead, way.scale));
        const left = 1 - share;
        // Over all that stands on the map, the light a mirage has stood in too.
        sprite.container.setVisible(true).setDepth(PLAYER_DEPTH - 1).setAlpha(Math.max(from!.clear, Math.min(1, GONE_BY * share)));
        setFoe(share, pose, sprite.container, way.x + from!.dx * left, Phaser.Math.Linear(hilly, way.level, share) + from!.dy * left, from!.scale, sprite.foot, stand);
      },
    };
  }

  // The size of a sprite on the road, how clear it is, and how far it is from the middle of its
  // tile there. One that stands behind the camera is not seen and has no place on the frame yet.
  private metAt({ x, y, foot, container }: WorldSprite) {
    const [lane, ahead] = [x - this.camPos.x, this.camPos.y - y];
    const at = projectStanding(lane, ahead);
    if (!container.visible) return { clear: 0, scale: at.scale, dx: 0, dy: 0 };
    const rise = this.inView({ camX: this.camPos.x, camY: this.camPos.y, stoop: 0 } as Pose, () => riseAt(lane, ahead, at.scale));
    const { scaleX: scale } = container;
    return { clear: container.alpha, scale, dx: container.x - at.x, dy: container.y + foot * scale - at.y + rise };
  }

  // The camera comes up from the place of the fight, while the player stands on the road again
  // and can walk on. Under a panel it is up at once.
  private riseFrom() {
    if (stillness()) return;
    const to = arenaCamera(this, this.battlePlace());
    if (to.zoom === 1) return;
    const set = (share: number) => (this.pose = share > 0 ? { ...poseAt(share, to, { x: 0, y: 0 }, PLAYER_GROUND_Y, PLAYER_CRYSTAL_SIZE, false), share, into: false } : null);
    set(RISE_FROM);
    this.tweens.addCounter({ from: RISE_FROM, to: 0, duration: RISE_MS, ease: 'Sine.easeInOut', onUpdate: (tween) => !this.leaving && set(this.dialogueActive ? 0 : (tween.getValue() ?? 0)), onComplete: () => !this.leaving && set(0) });
  }

  // Does something with the camera where a pose has it.
  private inView<T>(pose: Pose | null, draw: () => T): T {
    if (!pose) return draw();
    const { x, y } = this.camPos;
    this.camPos.x = pose.camX;
    this.camPos.y = pose.camY;
    setRelief(this.reliefCache, pose.camX, pose.camY, pose.stoop);
    const drawn = draw();
    this.camPos.x = x;
    this.camPos.y = y;
    return drawn;
  }

  private idleBob() {
    this.tweens.add({
      targets: this.player,
      y: '+=4',
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  update() {
    // A key read while standing starts its step in this same frame, and the
    // walk is advanced before the world is drawn, so the first frame of a
    // step already shows the camera under way.
    if (this.dialogueActive) this.restArrows();
    if (!this.moving && !this.dialogueActive && !this.leaving) {
      const held = this.heldDirection();
      if (this.portalRests > 0) this.portalRests = held ? PORTAL_RESTS_MS : this.portalRests - Math.min(50, this.game.loop.delta);
      if (held) this.tryMove(held.dx, held.dy);
    }
    this.advanceWalk();
    const { pose } = this;
    if (!this.dialogueActive && !this.leaving) this.letMetGo();
    // The rise goes on from wherever the player walks.
    this.inView(pose && !pose.into ? { ...pose, camX: pose.camX + this.camPos.x, camY: pose.camY + this.camPos.y } : pose, () => {
      this.drawWorld();
      if (pose?.into && GONE_BY * pose.share >= 1) return;
      this.updateWorldSprites(this.crystalSprites);
      if (this.met) this.updateWorldSprites([this.met]);
      this.updateWorldSprites(this.tokenSprites);
      this.bringLabFigures();
      this.updateWorldSprites(this.guardianSprites, DRAW_DISTANCE_TILES);
      this.bringBoss(true);
      this.bossSight = Math.min(this.golemClear() ? DRAW_DISTANCE_TILES : 0, this.bossSight + this.game.loop.delta * BOSS_CLEARS);
      this.updateWorldSprites(this.bossSprites, this.bossSight);
      this.updateWorldSprites(this.gateSprites, DRAW_DISTANCE_TILES);
    });
    if (pose?.into) return this.bringDown(pose);
    this.updateGatePrompt();
    this.updateGuardianPrompt();
    this.updateMapZone();
    this.updateGoalBanner();
    this.touchPad?.setVisible(!this.dialogueActive && !this.leaving);
  }

  // The world's own things lose their names and go, before the first of them is behind the
  // camera. The arena has none of them.
  private bringDown({ share }: { share: number }) {
    for (const sprites of [this.crystalSprites, this.tokenSprites, this.guardianSprites, this.bossSprites, this.gateSprites])
      for (const { label, container } of sprites) {
        label?.setVisible(false);
        container.setAlpha(container.alpha * Math.max(0, 1 - GONE_BY * share));
      }
  }

  // The wild that the player has walked onto. It stands beside the player behind the panel,
  // and goes when the panel closes without a fight.
  private met: WorldSprite | null = null;

  // Who a fight is with, taken out of what stands on the map, and where the arena has it.
  private opponentOnRoad(kind: 'wild' | 'golem' | 'mirage', at?: GridPoint): Opponent | null {
    if (kind === 'wild') {
      const { met } = this;
      if (!met) return null;
      this.tweens.killTweensOf(met);
      this.met = null;
      return { sprite: met, stand: wildStand(CRYSTAL_SIZE) };
    }
    const sprites = kind === 'golem' ? this.bossSprites : this.guardianSprites;
    // The light that a mirage stands in has no foot, and stays where it is.
    const index = sprites.findIndex((c) => c.foot > 0 && (!at || (c.x === at.x && c.y === at.y)));
    if (index === -1) return null;
    const [sprite] = sprites.splice(index, 1);
    sprite.label?.destroy();
    return { sprite, stand: kind === 'golem' ? golemStand(BOSS_CRYSTAL_SIZE, sprite.foot) : edition()!.mirageStand(GUARDIAN_SCALE) };
  }

  // The direction the player is holding, if any. The arrow keys and the
  // on-screen arrows are read as held state beside each other, not as
  // events, so holding one walks exactly the way holding the other does.
  // With one sideways and one along the world, the sideways one is walked
  // while its tile is free and the other where it is not, so a player holding
  // both against a wall slides along it.
  private heldDirection(): { dx: number; dy: number } | null {
    const touch = this.touchPad?.held() ?? { dx: 0, dy: 0 };
    const { left, right, up, down } = this.cursors;
    const walks = (key: Phaser.Input.Keyboard.Key) => key.isDown && this.restingKeys.get(key) !== key.timeDown;
    const sideways = walks(left) || touch.dx < 0 ? -1 : walks(right) || touch.dx > 0 ? 1 : 0;
    if (sideways !== 0 && this.canStep(sideways, 0)) return { dx: sideways, dy: 0 };
    if (walks(up) || touch.dy < 0) return { dx: 0, dy: -1 };
    if (walks(down) || touch.dy > 0) return { dx: 0, dy: 1 };
    return null;
  }

  private restArrows() {
    const { left, right, up, down } = this.cursors;
    for (const key of [left, right, up, down]) if (key.isDown) this.restingKeys.set(key, key.timeDown);
  }

  // Whether the mirage of an ultraquantum world still holds the road.
  private guardianHolds(): boolean {
    return this.quantum && !this.apart && !!edition()?.guardianStands(this.game.registry, this.world);
  }

  // Whether the tile one step that way is ground the player may stand on.
  private canStep(dx: number, dy: number): boolean {
    const nx = this.playerTile.x + dx;
    const ny = this.playerTile.y + dy;
    if (!this.walkable[ny]?.[nx]) return false;
    if (this.lab) return !this.lab.blocks(nx, ny);
    // The rival physically holds the throat while it lives, so the throat
    // row is not walkable while it does. This is the state signal made
    // literal -- the way is barred by the thing barring it. A mirage
    // holds the row it stands on in the same way.
    // Whoever stands behind it, having come back over the pass, walks both ways there.
    if (this.guardianHolds() && ny < this.midTile.y && this.playerTile.y >= this.midTile.y) return false;
    if (this.place?.golem?.x === nx && this.place.golem.y === ny) return false;
    return ny !== this.goalTile.y || this.isRivalDefeated();
  }

  // Starts one step: playerTile moves to the destination at once (the
  // prompts, the respawn margin and the save all read the tile the player is
  // stepping onto) and advanceWalk carries the camera there. Refused while a
  // step is under way -- a held key is read again the moment that step
  // arrives -- and refused off the walkable ground.
  private tryMove(dx: number, dy: number) {
    if (this.moving || (dx === 0 && dy === 0)) return;
    // Also where there is no ground to step on: World 1 ends at the tile it is entered on.
    if (dy !== 0) this.facesBack = dy > 0;
    if (!this.canStep(dx, dy)) return;

    const nx = this.playerTile.x + dx;
    const ny = this.playerTile.y + dy;
    if (this.portalRests > 0 && this.portal?.x === nx && this.portal.y === ny) return;
    this.moving = true;
    this.walked = true;
    this.playerTile = { x: nx, y: ny };
    this.stepTarget = { x: nx, y: ny };
    this.stepBounce(dx);
  }

  // Walking is integrated here frame by frame rather than tweened a tile at
  // a time. The camera glides toward the step's tile at WALK_MS_PER_TILE, and
  // a step that arrives with a key still held spends the frame's leftover
  // distance on the next step straight away, so a held key is one continuous
  // motion: the camera crosses every tile boundary at full speed instead of
  // easing to a stop on each one. A step that arrives with nothing held stops
  // exactly on its tile.
  private advanceWalk() {
    if (!this.stepTarget) return;
    // Paced on wall time (the loop's raw delta) rather than the smoothed
    // delta update() is handed: Phaser pins that one to the 60 fps target
    // while the page is out of focus or in its post-reset cooldown, and on a
    // slow machine that would stretch a tile to a dozen slow frames. Never
    // more than one tile a frame, however long the frame was (a tab back
    // from the background): arrival runs at most once per frame and the
    // camera never skips ground.
    let dist = Math.min(this.game.loop.rawDelta, WALK_MS_PER_TILE) / WALK_MS_PER_TILE;
    while (this.stepTarget && dist > 0) {
      const cam = this.camPos;
      const dx = this.stepTarget.x - cam.x;
      const dy = this.stepTarget.y - cam.y;
      const len = Math.hypot(dx, dy);
      if (dist < len) {
        cam.x += (dx / len) * dist;
        cam.y += (dy / len) * dist;
        return;
      }
      const { x, y } = this.stepTarget;
      cam.x = x;
      cam.y = y;
      dist -= len;
      this.stepTarget = null;
      this.moving = false;
      this.arriveAt(x, y);
      const toHub = this.hubOnArrival;
      this.hubOnArrival = false;
      // Whatever arrival opened owns the screen now, or it leads out of the
      // scene; the rest of this frame's distance is not walked into it.
      if (this.dialogueActive || this.leaving) return;
      if (toHub) {
        this.returnToHub();
        return;
      }
      const held = this.heldDirection();
      if (!held) return;
      this.tryMove(held.dx, held.dy);
    }
  }

  // The land behind a portal, a new one on each visit. No refill comes there, so that
  // the search stays the point of it.
  private generatePlace({ wild, portal }: NonNullable<OverworldInitData['into']>) {
    const extended = edition()!;
    const outside = this.game.registry.get('mapState') as SavedMapState;
    const land = extended.generatePortalLand(this.world);
    setActiveGridDims(land.walkable[0].length, land.walkable.length);
    this.mapScale = scaleOfGrid(gridH());
    this.walkable = land.walkable;
    this.portal = land.portal;
    this.startTile = land.start;
    this.playerTile = { ...land.start };
    this.midTile = land.golem;
    // Far beyond its northern shore, since no road leaves it.
    this.goalTile = { x: Math.floor(gridW() / 2), y: -gridH() };
    this.routeGround = reachableGround(land.walkable, gridW(), gridH(), land.start);
    this.detour = this.routeGround;
    this.tokenTiles = land.tokens;
    this.regionColor = land.regionColor;
    this.biomeOverride = land.biomeOverride;
    this.featureCores = land.featureCores;
    this.flowerMap = land.walkable.map((row) => row.map((open) => open && Math.random() < this.biome.decorationChance));
    this.encounterTiles = land.walkable.map((row) => row.map(() => null));
    const pool = this.wildPool();
    for (const { x, y } of land.wilds) this.encounterTiles[y][x] = Phaser.Utils.Array.GetRandom(pool);
    [this.wildTarget, this.tokenTarget] = [0, 0];
    this.crystalSprites = [];
    this.tokenSprites = [];
    this.place = { golem: land.golem, wild, hybrid: portal, rings: land.rings, outside };
    this.saveMapState();
  }

  // The land of the last Lab. Its map is always the same, and its crystals and clouds are
  // new on each visit.
  private generateLab(lab: LabLand) {
    const { walkable, start, gate } = lab.map;
    setActiveGridDims(walkable[0].length, walkable.length);
    this.mapScale = scaleOfGrid(gridH());
    this.walkable = walkable;
    this.startTile = start;
    this.playerTile = lab.place();
    // No hill of a guardian rises in a house.
    this.midTile = { x: gate.x, y: -gridH() };
    this.goalTile = gate;
    this.routeGround = reachableGround(walkable, gridW(), gridH(), start);
    this.detour = this.routeGround;
    const empty = <T>(of: T): T[][] => walkable.map((row) => row.map(() => of));
    [this.regionColor, this.biomeOverride, this.featureCores, this.flowerMap] = [empty(null), empty(null), [], empty(false)];
    [this.tokenTiles, this.encounterTiles] = [empty(0), empty<Material | null>(null)];
    const pool = this.wildPool();
    const { wilds, tokens } = lab.scatter();
    for (const { x, y } of wilds) this.encounterTiles[y][x] = Phaser.Utils.Array.GetRandom(pool);
    for (const { x, y } of tokens) this.tokenTiles[y][x] = pickTokenValue(this.world);
    [this.wildTarget, this.tokenTarget] = [wilds.length, tokens.length];
    this.crystalSprites = [];
    this.tokenSprites = [];
  }

  // The land the player comes back to from a fight in it. A golem that was beaten is
  // gone from it, and one that won leaves the player at the portal on the original road.
  private placeToResume(data?: OverworldInitData): PortalPlace | null {
    const { registry } = this.game;
    const saved = registry.get('mapState') as SavedMapState | undefined;
    const place = saved?.world === this.world && !data?.regenerate ? saved.place : undefined;
    if (!place) return null;
    if (!data?.portal) return place;
    if (data.won) return (saved!.place = { ...place, golem: null, rings: [] });
    registry.set('mapState', place.outside);
    return null;
  }

  // The portal keeps its place for as long as the map stands, and goes when Bloch
  // closes them.
  private standPortal(kept: GridPoint | null | undefined) {
    const extended = edition();
    this.portal = null;
    if (!extended?.portalStands(this.game.registry)) return;
    const landmarks = this.landmarkKeys();
    this.portal =
      kept ??
      extended.portalTile({
        walkable: this.walkable,
        reached: this.routeGround,
        detour: this.detour,
        taken: (x, y) => !!this.encounterTiles[y][x] || !!this.tokenTiles[y][x] || landmarks.has(`${x},${y}`) || (x === this.playerTile.x && y === this.playerTile.y),
        start: this.startTile,
        goal: this.goalTile,
        middle: this.midTile,
      });
  }

  // A step into the portal leads to the land behind it, and there a step into it leads
  // back. The player comes out on the tile beside it.
  private stepIntoPortal({ x, y }: GridPoint) {
    const extended = edition();
    if (!extended) return;
    if (this.place) return this.leavePlace();
    const beside = [[0, 1], [-1, 0], [1, 0], [0, -1]].map(([dx, dy]) => ({ x: x + dx, y: y + dy })).find((t) => this.walkable[t.y]?.[t.x] && !this.encounterTiles[t.y][t.x]);
    if (beside) this.playerTile = beside;
    const golem = extended.portalGolem(this.game.registry);
    if (golem) {
      this.saveMapState();
      this.leaveTo('Overworld', { world: this.world, regenerate: true, into: golem });
      return;
    }
    this.camPos = { ...this.playerTile };
    this.renderWorldLorePage(extended.PORTAL_WAITS, 'Onward', () => this.closeDialogue(), undefined, say('Ultraportals'));
  }

  // Bloch has opened or closed the portals in this world: it is laid out again as it
  // stands, with the portal or without it.
  private showPortalChange(): boolean {
    if (this.apart || this.dialogueActive || isLeaving(this) || this.portalsStood === !!edition()?.portalStands(this.game.registry)) return false;
    this.saveMapState();
    this.leaveTo('Overworld', { world: this.world });
    return true;
  }

  private leavePlace() {
    if (!this.place) return;
    this.closeDialogue();
    this.game.registry.set('mapState', this.place.outside);
    this.leaveTo('Overworld', { world: this.world, fromPortal: true });
  }

  // Whether what stands in the pass can be seen from where the player is. The golem
  // behind a portal has to be searched for, so it comes out of the air only near it.
  private golemClear(): boolean {
    const golem = this.place?.golem;
    return !golem || Math.hypot(this.camPos.x - golem.x, this.camPos.y - golem.y) < edition()!.GOLEM_SIGHT;
  }

  private atGolem(): boolean {
    const golem = this.place?.golem;
    return !!golem && Math.abs(this.playerTile.x - golem.x) <= 1 && Math.abs(this.playerTile.y - golem.y) <= 1;
  }

  // The wilds of this world, the same on both roads, or those of the last Lab.
  private wildPool(): Material[] {
    return this.lab ? this.lab.pool() : getWildPool(this.world);
  }

  // Everything a step's arrival on a tile sets off, in this order: the world
  // refills its hidden ground first, then the tile's own events, any of
  // which can open a panel.
  private arriveAt(x: number, y: number) {
    if (this.portal?.x === x && this.portal.y === y) return this.stepIntoPortal(this.portal);
    this.refillHidden();
    this.roadNotes?.step(this.isRivalDefeated() ? Infinity : y - this.goalTile.y, this.midTile.y - y);
    this.maybeTriggerEncounter(x, y);
    this.maybeCollectToken(x, y);
    if (this.lab) {
      this.lab.stay({ x, y }, false);
      if (y === this.goalTile.y) this.enterCore();
      else if (!this.dialogueActive) this.lab.arrive({ x, y }, this.fightInLab);
      return;
    }
    this.maybeReachMiddle(x, y);
    this.maybeReachGoal(x, y);
    if (this.endState === 'road' && y < LAB_ROAD_ROW - 1) this.followPath();
  }

  // The path over the water goes on past the grid. It is walked to its end without a key, and
  // leads through the portal in the mountain, or into the land of the last Lab.
  private followPath() {
    const extended = edition();
    if (!extended || this.leaving) return;
    this.leaving = true;
    const [from, to] = [this.camPos.y, this.end().y - extended.RISEN_ROWS + PATH_STOPS];
    const move = stillness() ? undefined : { ms: PATH_MS, to: (share: number) => void (this.camPos.y = from + (to - from) * share) };
    if (this.quantum) extended.openLastLab(this, move);
    else extended.enterUltraworlds(this, move);
  }

  // A step takes about as long as its bounce, so on a held key the next one
  // starts while the last is still settling. Each starts from rest: a tween
  // yoyos back to wherever it began, and one begun mid-bounce would leave the
  // crystal a little squashed and tilted for good.
  private stepBounce(dx: number) {
    this.bounceTweens.forEach((tween) => tween.remove());
    this.player.scaleY = 1;
    this.player.angle = 0;
    this.bounceTweens = [this.tweens.add({ targets: this.player, scaleY: 0.9, duration: 110, yoyo: true })];
    if (dx !== 0) {
      this.bounceTweens.push(this.tweens.add({ targets: this.player, angle: dx * 6, duration: 110, yoyo: true }));
    }
  }

  // Terrain rendering splits in two: reading the grid (overworld/terrain/
  // plan.ts) and projecting/painting it (overworld/terrain/paint.ts, every
  // frame). The read half is cached here for as long as the grid stands
  // still. Phaser reuses the same scene instance across every scene.start, so
  // create() compares the grid of this visit with the one the plan was built of
  // (checkTerrainPlan): after a fight it is the same one and the plan is kept,
  // with the heights and the rows built of it (terrain/landRows.ts), since
  // building them is the larger part of the wait at the entrance. Anything that
  // mutates the grid in place has to drop the plan itself.
  private terrainPlan(): TerrainPlan {
    if (!this.terrainPlanCache) {
      this.planSource = this.terrainSource();
      this.terrainPlanCache = buildTerrainPlan(this.planSource);
      this.reliefCache = this.worldGfx instanceof LandLayer && !LEVEL_LAND ? buildRelief(this.terrainPlanCache, this.lab?.country.neighbours ?? neighboursOf(this.world, this.hasEnd()), reliefSeed(this.groundSeen(), this.world)) : null;
    }
    return this.terrainPlanCache;
  }

  // Drops the plan unless the grid is still the one it was built of.
  private checkTerrainPlan() {
    const [was, now] = [this.planSource, this.terrainSource()];
    if (was && (Object.keys(now) as (keyof TerrainSource)[]).every((k) => was[k] === now[k])) return;
    this.terrainPlanCache = undefined;
    this.reliefCache = null;
  }

  private terrainSource(): TerrainSource {
    return {
      walkable: this.groundSeen(),
      regionColor: this.regionColor,
      biomeOverride: this.biomeOverride,
      featureCores: this.featureCores,
      flowerMap: this.flowerMap,
      midTile: this.midTile,
      biome: this.biome,
      endsAtCliff: this.hasEnd(),
      edgeRow: this.hasEnd() ? edgeOf(this.end()) : undefined,
      passRow: this.hasEnd() ? this.goalTile.y : undefined,
      coast: this.coast,
      closed: this.apart,
      marks: this.lab?.marks,
      next: this.apart ? null : (BIOMES[this.world + 1] ?? null),
    };
  }

  // Everything the terrain paint pass reads, gathered once per frame so the
  // drawing modules never reach back into this scene -- the same
  // written-against-an-interface split the guardian panels already use
  // (GuardianPanelHost). Assembled fresh every frame, since all of it except
  // the plan is camera- or clock-dependent.
  private terrainView(): TerrainView {
    return {
      gfx: this.worldGfx,
      standing: this.standingGfx,
      front: this.frontGfx,
      groundAir: this.groundAir,
      mist: this.horizon?.mist ?? null,
      // On its way into a fight the crystal has left its place on the road.
      avatar: this.player?.visible && !this.pose?.into ? PLAYER_BOX : null,
      plan: this.terrainPlan(),
      whole: this.quantum,
      camX: this.camPos.x,
      camY: this.camPos.y,
      biome: this.biome,
      world: this.lab?.country.number ?? this.world,
      midTile: this.midTile,
      playerColor: this.playerMaterial.color,
      now: this.time.now,
      hazeBlend: this.hazeBlend,
      ahead: this.routeAhead,
      hazeCache: this.hazeCache,
      look: this.look,
      gate: this.gate,
      overlook: this.overlookView(),
    };
  }

  // The ground as it is drawn, and as a fight shows it. The open place at the end of World 10
  // lies there from the first step, and what the golem in the pass holds is the way to it, which
  // is `walkable`. So nothing of the land changes when it falls.
  private groundSeen(): boolean[][] {
    const { walkable } = this;
    if (!this.hasEnd()) return walkable;
    if (this.seen?.of === walkable) return this.seen.ground;
    let ground = openEnd(walkable, this.goalTile, edition() && this.epochHere() === MAX_EPOCH ? 'road' : 'open');
    // The same ground is the same array, so that what is built of it is kept (checkTerrainPlan).
    const was = this.seen?.ground;
    if (was?.length === ground.length && was.every((row, y) => row.length === ground[y].length && row.every((open, x) => open === ground[y][x]))) ground = was;
    this.seen = { of: walkable, ground };
    return ground;
  }

  // The land of World 10 ends at the sea behind its open place, since no world comes after it.
  // Null everywhere else.
  private overlookView(): { lipY: number; lipDepth: number; lane: number } | null {
    if (!this.hasEnd()) return null;
    const end = this.end();
    return overlookAt(this.camPos.x, this.camPos.y, { x: end.x, y: edgeOf(end) });
  }

  // The map of the worlds and the lights round it, in the open place behind the last pass. They
  // come when its golem has fallen.
  private endPlace(): EndPlace | undefined {
    if (this.endState === 'shut') return undefined;
    const { walkable } = this;
    const end = this.end();
    return {
      end,
      worlds: OverworldScene.guardianRoster().map(({ world, labelColor }) => ({ world, color: Phaser.Display.Color.HexStringToColor(labelColor).color })),
      fallen: (world) => this.isRivalDefeated(world),
      level: (x, y) => walkable[y]?.[x] || inPool(end, x, y),
      drop: dropOf(this.biome.wallTheme),
      route: [...new Set([...this.getVisitedWorlds(), this.world])],
      look: this.mapLook(),
    };
  }
  // The country as the map of the worlds shows it, on the ground and in its panel: that of
  // the ultraquantum road under the light of that road, and the ordinary one otherwise.
  mapLook(): CountryLook | undefined {
    return this.light === 'own' ? edition()?.quantumMap() : undefined;
  }

  // How far down the canvas the far side of the map in the ground lies, for what is read over it.
  mapTop(): number {
    return this.worldsEnd!.corners()[0].y;
  }

  // The epoch of the road that one is on.
  private epochHere(): QuantumEpoch {
    return (this.quantum ? edition()!.quantumEpochOf(this.game.registry) : getEpoch(this.game.registry)) as QuantumEpoch;
  }

  // The sea at the two ends of the country.
  private coastHere(): Coast | undefined {
    if (this.hasEnd()) return northCoast(this.end());
    return this.hasShore() ? southCoast(this.startTile) : undefined;
  }
  private addSea = (scene: Phaser.Scene = this) => new Sea(scene, seaTones(this.world, this.light), this.coast!);

  // What rises from the sea behind the map in the Ultraquantum edition, in the world or in the
  // picture of a fight.
  private addRisen(scene: Phaser.Scene = this): Risen | undefined {
    const extended = edition();
    if (!extended || !this.hasEnd()) return undefined;
    const end = this.end();
    return new extended.Risen(scene, {
      kind: this.quantum ? 'lab' : 'mountain',
      epoch: this.epochHere(),
      end,
      shore: end.y - end.half.y - 3,
      drop: dropOf(this.biome.wallTheme),
      water: seaTones(this.world, this.light).water,
    });
  }

  // Whether this land has the open place at the end of World 10 on its map.
  private hasEnd(): boolean {
    return this.world === END_WORLD && !this.apart && !this.into;
  }
  // Whether it has the shore on which one wakes up, at the beginning of World 1.
  private hasShore(): boolean {
    return this.world === SHORE_WORLD && !this.apart && !this.into;
  }
  private end(): End {
    return endOf(gridW(), this.goalTile);
  }

  private drawWorld() {
    this.gate = this.gateView();
    const entrance = this.entranceRow();
    this.routeAhead = this.apart ? 0 : routeShare(this.camPos.y, entrance, this.goalTile.y);
    this.hazeBlend = forwardHazeBlend(this.world, this.routeAhead);
    this.hazeCache.clear();
    this.look?.follow({ ahead: this.routeAhead, hazeBlend: this.hazeBlend, camX: this.camPos.x, camY: this.camPos.y, now: this.time.now });
    const view = this.terrainView();
    setRelief(this.reliefCache, view.camX, view.camY, this.pose?.stoop);
    this.horizon?.follow({
      lane: this.camPos.x - (gridW() - 1) / 2,
      walked: entrance - this.camPos.y,
      left: this.camPos.y - this.goalTile.y,
      ahead: this.routeAhead,
      air: this.look?.air ?? skylineAir(view),
      now: view.now,
    });
    const air = this.look?.air ?? skylineAir(view);
    this.sea?.follow(view, air);
    this.risen?.follow(view.camX, view.camY, air, this.routeAhead, view.now, this.pose?.stoop);
    if (this.lab) this.lab.follow(view.camX, view.camY, view.now, this.crystalSprites);
    this.skyGfx?.clear();
    if (this.skyGfx) drawSkyLife(this.skyGfx, view);
    drawFarGround(this.farGfx, view, () => {
      if (!this.lab && !this.skyGfx) drawSkyLife(this.farGfx, view);
      drawBackdrop(this.farGfx, view);
    });
    drawTerrain(view);
    this.worldsEnd?.follow(view);
    this.placeMirrorGhost(view);
  }

  // The map in the open place can be taken hold of directly: a tap on it does what the
  // prompt beside it does. Under every prompt and panel, so anything drawn over the land
  // takes the tap instead.
  private makeMapZone(): Phaser.GameObjects.Zone {
    const zone = this.add.zone(0, 0, CANVAS_W, CANVAS_H).setOrigin(0, 0).setDepth(MAP_ZONE_DEPTH);
    zone.setInteractive({ hitArea: new Phaser.Geom.Polygon([]), hitAreaCallback: Phaser.Geom.Polygon.Contains, useHandCursor: true });
    zone.disableInteractive();
    zone.on('pointerdown', () => {
      if (!inPressGrace()) this.confirmGate();
    });
    return zone;
  }

  // Live under the same rule as the prompt: only while the player stands beside the map
  // with nothing else on screen.
  private updateMapZone() {
    const zone = this.mapZone;
    if (!zone?.input) return;
    const live = !this.dialogueActive && !this.moving && !this.leaving && this.gateAtPlayer() === 'map';
    if (live === zone.input.enabled) return;
    if (!live) return void zone.disableInteractive(true);
    (zone.input.hitArea as Phaser.Geom.Polygon).setTo(this.worldsEnd!.corners());
    zone.setInteractive();
  }

  // The player's reflection inside the Devouring Mirror's event horizon
  // (terrain/materials/consuming.ts): a network in the player's own shape,
  // inverted, clipped to the avatar's silhouette and brightening as the
  // approach closes. The silhouette is built from the same form the avatar
  // is, so a transmuted or doped player sees exactly their own outline --
  // which is the point -- filled with the thing that has been learning them
  // rather than with themselves. Sits above the ground it is drawn into and
  // below every actor, so The Adapted stands in front of it.
  private buildMirrorGhost() {
    this.destroyMirrorGhost();
    if (this.biome.wallTheme !== 'consuming') return;
    this.mirrorSilhouette = this.make.graphics({ x: 0, y: 0 }, false);
    this.mirrorRotation = drawCrystalSilhouette(this.mirrorSilhouette, PLAYER_CRYSTAL_SIZE, this.playerMaterial.variant, {
      seed: this.playerMaterial.name,
      hybrid: this.playerMaterial.hybridParents,
    });
    // Redrawn on every frame the horizon is in view, a few hundred links and
    // nodes of it: the per-frame layer (art/fastGraphics.ts).
    this.mirrorNet = addFastGraphics(this).setDepth(MIRROR_GHOST_DEPTH).setVisible(false);
    this.mirrorNet.setMask(this.mirrorSilhouette.createGeometryMask());
    // The mask source is never on the display list, so the scene's own
    // teardown does not reach it.
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroyMirrorGhost());
  }

  private destroyMirrorGhost() {
    this.mirrorNet?.destroy();
    this.mirrorNet = null;
    this.mirrorSilhouette?.destroy();
    this.mirrorSilhouette = null;
  }

  // Every frame, from the same view the terrain was just drawn from: the
  // reflection follows the disc, and is gone with it once the pass opens.
  private placeMirrorGhost(view: TerrainView) {
    if (!this.mirrorNet || !this.mirrorSilhouette) return;
    const hole = eventHorizonAt(view);
    if (!hole) {
      this.mirrorNet.setVisible(false);
      return;
    }
    // A reflection on something that is not still: it sways, slightly, and
    // never quite settles into a likeness (WORLDS.md section 2 -- the copies
    // never resolve completely).
    const sway = Math.sin(view.now / 900) * 0.04;
    const scale = (hole.r * 0.95) / PLAYER_CRYSTAL_SIZE;
    this.mirrorSilhouette
      .setPosition(hole.x + hole.r * sway, hole.y + hole.r * 0.1)
      .setRotation(this.mirrorRotation)
      .setScale(scale * (1 + sway), -scale);
    this.mirrorNet.setVisible(true).clear();
    drawReflectionNet(this.mirrorNet, hole, this.playerMaterial.color, view.now);
  }

  // One Container(+Text) per encounter/token tile, created once and
  // repositioned every frame in updateWorldSprites() -- unlike the ground (a
  // single Graphics mesh cheaply rebuilt from scratch each frame), a crystal
  // is a handful of shaded shapes plus sparkle tweens, too costly to
  // recreate every frame.
  private spawnCrystalSprites() {
    for (let y = 0; y < gridH(); y++) {
      for (let x = 0; x < gridW(); x++) {
        const material = this.encounterTiles[y]?.[x];
        if (material) this.addCrystalSprite(x, y, material);
      }
    }
  }

  // One wild crystal's own sprite. Built hidden: updateWorldSprites decides
  // visibility from the tile's own projected depth on the very next frame, and
  // a sprite added mid-walk (respawnWild) must never be painted before that
  // check has run.
  private addCrystalSprite(x: number, y: number, material: Material) {
    const container = makeCrystal(this, CRYSTAL_SIZE, material.color, material.variant, {
      seed: material.name,
      hybrid: material.hybridParents,
      rim: this.look?.rim ?? this.biome.rim,
    });
    // The same contact shadow the player's avatar and the boss golem
    // carry, at the same CRYSTAL_FOOT offset: it is what makes a floating
    // crystal read as hovering over one particular tile rather than
    // drifting at an unplaceable distance, which matters most right up
    // against the edge of the walkable region.
    const shadow = this.add.ellipse(0, CRYSTAL_FOOT, CRYSTAL_SIZE, CRYSTAL_SIZE * 0.32, 0x000000, 0.28);
    container.addAt(shadow, 0);
    // A wild crystal of the edition is in the ultraquantum state, here as in its fight.
    if (this.quantum) edition()?.addCrowdWhirl(this, container, material.color, CRYSTAL_SIZE * WILD_WHIRL);
    container.setDepth(20).setVisible(false);

    const label = this.add
      .text(0, 0, material.name, {
        fontSize: fontPx(this, 11),
        color: '#ffffff',
        backgroundColor: HUD_PLATE,
        padding: { x: 3, y: 1 },
      })
      .setOrigin(0.5, 1)
      .setDepth(22)
      .setVisible(false);

    this.crystalSprites.push({
      x,
      y,
      size: CRYSTAL_SIZE,
      foot: CRYSTAL_FOOT,
      material,
      container,
      label,
      seed: Math.random() * Math.PI * 2,
    });
  }

  // Qumatessence pickups live only at the dead end of branches -- shiny little
  // clouds (see art/tokens.ts), colored by value tier (data/tokens.ts) and
  // labeled with the exact value so the payout reads at a glance before the
  // player walks all the way out there.
  private spawnTokenSprites() {
    for (let y = 0; y < gridH(); y++) {
      for (let x = 0; x < gridW(); x++) {
        const value = this.tokenTiles[y]?.[x];
        if (value) this.addTokenSprite(x, y, value);
      }
    }
  }

  // A cloud on the map holds its value on the ladder (data/tokens.ts), and is worth
  // that many times what a won fight pays here over Epoch 1.
  private stakeFactor(): number {
    const extended = this.quantum ? edition() : null;
    return extended ? extended.quantumStakeFactor(this.lab?.epoch ?? extended.quantumEpochOf(this.game.registry)) : epochStakeMultiplier(getEpoch(this.game.registry));
  }

  // One pickup's own sprite, built hidden for the same reason a wild
  // crystal's is (addCrystalSprite above).
  private addTokenSprite(x: number, y: number, tier: number) {
    const container = makeToken(this, TOKEN_SIZE, tokenColorForValue(tier));
    container.setDepth(19).setVisible(false);

    const label = this.add
      .text(0, 0, `+${tier * this.stakeFactor()}`, {
        fontSize: fontPx(this, 12),
        color: '#ffffff',
        backgroundColor: HUD_PLATE,
        padding: { x: 3, y: 1 },
      })
      .setOrigin(0.5, 1)
      .setDepth(22)
      .setVisible(false);

    // A qumatessence cloud hangs over its tile rather than resting on it,
    // so its own centre is what the tile's ground point carries.
    this.tokenSprites.push({ x, y, size: TOKEN_SIZE, foot: 0, container, label, seed: Math.random() * Math.PI * 2 });
  }

  // The world refills its hidden ground, run on every step the player takes.
  // Both kinds fill all the way back to the ceiling the map stood up
  // (`wildTarget`/`tokenTarget`), so ground that has left view is restored
  // toward its normal density rather than stacking each time it is hidden.
  // A refill re-snapshots the map: the grids themselves are shared by
  // reference with `mapState`, but the scalar budgets are not (see
  // SavedMapState).
  // The eligible ground is surveyed once per refill and then consumed, rather
  // than re-surveyed per thing placed: a survey walks the whole grid, so
  // re-running it for every item turned a refill of n things into n grid walks. That is the shape that
  // spikes exactly when a player has just cleared a stretch and the refill has
  // the most to do -- one long frame in the middle of walking, which is the
  // thing STYLE.md's cost rule forbids. Surveying once makes a refill one walk
  // regardless of how much it restores.
  private refillHidden() {
    if (this.crystalSprites.length >= this.wildTarget && this.tokenSprites.length >= this.tokenTarget) return;
    const open = this.surveyRespawnGround();
    let changed = false;
    while (this.respawnWild(open)) changed = true;
    while (this.respawnToken(open)) changed = true;
    if (changed) this.saveMapState();
  }

  // One walk of the grid: every tile a respawn may land on, plus the set of rows
  // that already hold an encounter. Shuffled here so a placer can take the first
  // tile that suits it and still be picking uniformly at random. What a tile has to
  // satisfy is asked by the placer, of the few tiles it looks at before one fits: the
  // largest map has thousands of open tiles, and this runs in the middle of a walk.
  private surveyRespawnGround(): RespawnGround {
    const rowsWithEncounter = new Set<number>();
    for (let y = 0; y < gridH(); y++) {
      if (this.encounterTiles[y]?.some(Boolean)) rowsWithEncounter.add(y);
    }
    const tiles = this.respawnTiles();
    Phaser.Utils.Array.Shuffle(tiles);
    return { tiles, rowsWithEncounter };
  }

  // A wild drifts back in, drawn from exactly the pool generation drew from --
  // `wildPool()`, so World 10 stays hybrid-only and World 9 stays
  // everything. Capped at the population the map stood up (`wildTarget`),
  // which is what keeps the Settings station's density preset meaningful:
  // respawns replace what was fought, they never outpace the setting.
  private respawnWild(open: RespawnGround): boolean {
    if (this.crystalSprites.length >= this.wildTarget) return false;
    const pool = this.wildPool();
    if (pool.length === 0) return false;
    // One encounter per row at most and never in a run narrower than two
    // tiles, and never where it would close a way together with the others: the
    // three rules generation obeys, and why wilds can never fully block the
    // route (DESIGN.md §2). The row rule reads the survey's own set, which this
    // placer keeps current as it fills.
    const i = open.tiles.findIndex((t) => !open.rowsWithEncounter.has(t.y) && this.walkableRunWidth(t.x, t.y) >= 2 && this.leavesWayOpen(t));
    if (i < 0) return false;

    const tile = open.tiles.splice(i, 1)[0];
    const material = Phaser.Utils.Array.GetRandom(pool);
    this.encounterTiles[tile.y][tile.x] = material;
    open.rowsWithEncounter.add(tile.y);
    this.addCrystalSprite(tile.x, tile.y, material);
    return true;
  }

  // Whether a wild on this tile leaves the player a way past it and the wilds
  // already standing.
  private leavesWayOpen(tile: GridPoint): boolean {
    return keepsWayOpen(this.walkable, (x, y) => this.encounterTiles[y][x] !== null || !!this.lab?.blocks(x, y), tile);
  }

  // Qumatessence condenses again, valued by the same per-world tier window as
  // the original scatter (data/tokens.ts). Capped only on the *concurrent*
  // population, exactly as wilds are: a map never carries more pickups at once
  // than it stood up, and over time it gives back without limit, so a player
  // walking it can always find more (DESIGN.md §2's respawn rule).
  private respawnToken(open: RespawnGround): boolean {
    if (this.tokenSprites.length >= this.tokenTarget) return false;
    if (open.tiles.length === 0) return false;

    // The same preference for a detour the generator's own scatter has
    // (world/generators/shared.ts's scatterTokens) -- ground off the way first,
    // any open tile only if the survey turned up none.
    const aside = open.tiles.findIndex((t) => this.detour[t.y][t.x]);
    const tile = open.tiles.splice(aside >= 0 ? aside : 0, 1)[0];
    const value = pickTokenValue(this.world);
    this.tokenTiles[tile.y][tile.x] = value;
    this.addTokenSprite(tile.x, tile.y, value);
    return true;
  }

  // Every tile a respawn is allowed to land on: outside the drawn world in
  // either direction (past RESPAWN_MIN_ROWS_AHEAD to the north or
  // RESPAWN_MIN_ROWS_BEHIND to the south), on ground the player can actually
  // walk to, empty, outside both passes, and off the three landmark tiles the
  // guardian, the rival and the backward exit stand on. Refilling in both
  // directions is what lets a player walk a corridor back and forth and always
  // find more -- a rule that only reached ahead would leave the walked stretch
  // bare and stop refilling at all once the player neared the north end of a
  // map.
  private respawnTiles(): GridPoint[] {
    const aheadOf = this.playerTile.y - RESPAWN_MIN_ROWS_AHEAD;
    const behind = this.playerTile.y + RESPAWN_MIN_ROWS_BEHIND;
    // A pass is the one place a walkable run is allowed to be narrower than
    // two tiles, and that exception only holds while nothing can stand in it
    // (world/generators/shared.ts's passZoneRows) -- the same suppression the
    // generator applies, recomputed from the three points mapState already
    // carries. The shore of World 1 is south of its pass, and is kept free with it.
    const passRows = passZoneRows(this.hasShore() ? roadStart(this.startTile) : this.startTile, this.goalTile, this.midTile, this.mapScale, gridH());
    const landmarks = this.landmarkKeys();
    // The few rows they lie in. Only there is a key written for each open tile.
    const landmarkRows = new Set([...landmarks].map((key) => Number(key.split(',')[1])));

    const tiles: GridPoint[] = [];
    for (let y = this.goalTile.y; y < gridH(); y++) {
      if (y > aheadOf && y < behind) continue;
      if (passRows.has(y)) continue;
      for (let x = 0; x < gridW(); x++) {
        if (!this.routeGround[y]?.[x]) continue;
        if (this.tokenTiles[y][x] || this.encounterTiles[y][x]) continue;
        if (landmarkRows.has(y) && landmarks.has(`${x},${y}`)) continue;
        tiles.push({ x, y });
      }
    }
    return tiles;
  }

  // The three tiles that read as landmarks rather than ground: the guardian's
  // chokepoint, the rival's throat and the backward exit. Nothing is ever
  // placed on one of them, at generation or on a respawn, so the thing
  // standing there is the only thing standing there.
  private landmarkKeys(): Set<string> {
    if (this.lab) return this.lab.kept;
    return new Set([this.startTile, this.goalTile, this.midTile, this.portal].flatMap((p) => (p ? [`${p.x},${p.y}`] : [])));
  }

  // Width of the contiguous walkable run this tile sits in, along its own row.
  private walkableRunWidth(x: number, y: number): number {
    let left = x;
    while (left > 0 && this.walkable[y][left - 1]) left--;
    let right = x;
    while (right < gridW() - 1 && this.walkable[y][right + 1]) right++;
    return right - left + 1;
  }

  // This world's guardian (if any) stands (floats) mid-corridor as a visible
  // landmark, not just something that materializes once its dialogue opens
  // -- the player sees and walks up to them, the same way a wild encounter
  // is seen coming rather than sprung from nowhere. Every guardian uses
  // `tile: 'middle'` now (see WORLD_GUARDIANS/DESIGN.md §5), freeing the goal
  // tile for that world's boss (spawnBossSprite below); 'start'/'goal'
  // remain valid lookups here for any future guardian that wants them. Reuses
  // the crystal/token WorldSprite machinery (projection, wander, bob) so
  // they scroll and fade with the rest of the world for free.
  private spawnGuardianSprite() {
    this.guardianSprites = [];
    this.bringLabFigures(true);
    const guardian = OverworldScene.WORLD_GUARDIANS[this.world];
    if (!guardian || this.apart) return;

    const tile = guardian.tile === 'start' ? this.startTile : guardian.tile === 'middle' ? this.midTile : this.goalTile;
    // The light that falls on the top of the hill.
    const light = addGuardianLight(this, guardian.strokeColor, this.look?.paintHill);
    // The deep light of an ultraquantum hill always stays behind the figure, which
    // drifts a little around its tile.
    this.guardianSprites.push({ x: tile.x, y: tile.y - (this.look ? 0.15 : 0), size: 0, foot: 0, container: light, seed: 0, still: true });

    const avatar = (this.guardianHolds() && edition()?.makeAiGuardian(this, this.world, GUARDIAN_SCALE)) || guardianFigure(this, guardian.avatar, GUARDIAN_SCALE);
    avatar.setDepth(20);

    const label = this.add
      .text(0, 0, this.guardianHolds() ? edition()!.mirageName(this.world) : guardian.name, {
        fontSize: fontPx(this, 11),
        color: guardian.labelColor,
        backgroundColor: HUD_PLATE,
        padding: { x: 3, y: 1 },
      })
      .setOrigin(0.5, 1)
      .setDepth(22);

    // A guardian is a figure adrift, not a standing one (see the sway/glow in
    // its avatar builder), so like a qumatessence cloud it hovers over its
    // tile's ground point instead of planting a contact on it.
    this.guardianSprites.push({ x: tile.x, y: tile.y, size: GUARDIAN_SCALE * 38, foot: GUARDIAN_SCALE * 24, container: avatar, label, seed: Math.random() * Math.PI * 2 });
  }

  // The ten of the last Lab are built as the player comes near them, one in a frame.
  private bringLabFigures(atOnce = false) {
    for (const figure of this.lab?.comeNear(this.camPos, atOnce) ?? []) {
      if (!figure.still) figure.container.setDepth(20);
      figure.label?.setDepth(22);
      this.guardianSprites.push(figure);
    }
  }

  // World 9's rival golem has no fixed type --
  // it's re-rolled (data/materials.ts's rollRival9Type) every time the player
  // reaches World 9 (create()'s own `rival9Type` registry clear above forces
  // the first read below each visit to roll fresh) and then cached in the
  // registry/save for the rest of that visit, so the goal-tile boss preview
  // (spawnBossSprite) and the actual battle (showRivalEncounter) still agree
  // on which crystal it turned out to be within a single visit.
  private resolveRival9Type(): MaterialType {
    const cached = this.game.registry.get('rival9Type') as MaterialType | undefined;
    if (cached) return cached;
    const rolled = rollRival9Type();
    this.game.registry.set('rival9Type', rolled);
    persistFromRegistry(this.game.registry);
    return rolled;
  }

  private getWorldRival(): Material | undefined {
    return getRival(this.world, this.world === 9 ? this.resolveRival9Type() : undefined);
  }

  // This world's rival (getWorldRival), standing in the throat of the forward
  // pass and physically barring it (no world has a WORLD_RIVALS gap, so this
  // always finds one for a built world). Every rival is its world's physics
  // made incorruptible, so holding the boundary is its job rather than a
  // staging choice, and a body in the way is a plainer statement of "shut"
  // than any weather drawn over the gap. Walking up to it triggers nothing on
  // its own -- the fight starts on the confirm keypress the approach prompt
  // offers (confirmGate). Stops rendering once the rival is beaten, which is
  // the whole of what "the way is open" looks like.
  private spawnBossSprite() {
    this.bossSprites = [];
    this.bossDue = null;
    this.bossSight = DRAW_DISTANCE_TILES;
    if (this.lab) return;
    if (this.place) {
      const { golem, wild, hybrid } = this.place;
      if (!golem) return;
      const learned = edition()?.golemColors(hybrid)?.colorB;
      this.bossDue = { boss: wild, learned, at: golem, painted: paintBossAhead(this, wild.color, wild.variant, { learned, light: this.golemLight(wild), ms: BOSS_AHEAD_MS }) };
      this.bringBoss();
      return;
    }
    if (this.isRivalDefeated()) return;
    const boss = this.getWorldRival();
    if (!boss) return;
    const learned = this.world === 10 ? getPlayerMaterial(this.game.registry).color : undefined;
    this.bossDue = { boss, learned, at: this.goalTile, painted: paintBossAhead(this, boss.color, boss.variant, { learned, light: this.golemLight(boss), ms: BOSS_AHEAD_MS }) };
    this.bringBoss();
  }

  // The light that holds a golem of the edition together, in place of the dark of the others.
  private golemLight = ({ color }: Material) => (this.quantum ? edition()?.golemLight(color) : undefined);

  // Puts the rival in its pass once its pictures are painted. Painting them is a
  // good part of the wait at the entrance of a world, and from there the pass is
  // out of sight or nearly so. They are painted during the walk, or at once where the
  // player is already near. One that is brought in sight of a player on the way comes
  // out of the air there (bossSight).
  private bringBoss(onTheWay = false) {
    if (!this.bossDue) return;
    const { boss, learned, at, painted } = this.bossDue;
    const depth = this.place ? Math.hypot(this.camPos.x - at.x, this.camPos.y - at.y) : this.camPos.y - at.y;
    if (!painted() && depth > BOSS_AT_ONCE_TILES) return;
    this.bossDue = null;
    if (onTheWay) this.bossSight = Math.min(this.bossSight, depth);

    const avatar = makeBossCrystal(this, BOSS_CRYSTAL_SIZE, boss.color, boss.variant, { learned, light: this.golemLight(boss) });
    avatar.setDepth(20);
    // A golem of the edition is in the ultraquantum state, here as in its fight.
    if (this.quantum) edition()?.addGolemAura(this, avatar, boss.color, BOSS_CRYSTAL_SIZE);

    // Wrapped and centered (not just single-line) since a polycrystalline-
    // golem name (e.g. "Polycrystalline Manganese Bismuth Telluride Golem")
    // runs far longer than any other landmark's label.
    const label = this.add
      .text(0, 0, boss.name, {
        fontSize: fontPx(this, 12),
        fontStyle: 'bold',
        color: BOSS_RED_HEX,
        backgroundColor: RIVAL_PLATE,
        padding: { x: 4, y: 2 },
        align: 'center',
        wordWrap: { width: 220, useAdvancedWrap: true },
      })
      .setOrigin(0.5, 1)
      .setDepth(22);

    this.bossSprites.push({
      x: at.x,
      y: at.y,
      // The golem's head reaches BOSS_SILHOUETTE_TOP multiples of its own
      // size above its center, further than any other landmark's art does,
      // so the label rides that measured height rather than a bare
      // BOSS_CRYSTAL_SIZE -- which would put the name across its face.
      size: BOSS_CRYSTAL_SIZE * BOSS_SILHOUETTE_TOP,
      foot: BOSS_CRYSTAL_SIZE * BOSS_FOOT,
      container: avatar,
      label,
      seed: Math.random() * Math.PI * 2,
      keepLabel: true,
      // It stands in the pass on its own two feet -- see `still`. What
      // makes it read as alive rather than as scenery is its own idle rig
      // (art/boss.ts), which breathes and shifts its weight without ever
      // lifting off the tile.
      still: true,
    });
  }

  // The scenery standing in this world's two passes. Both are always there,
  // depth-scaled and unreadably small from far off; what arrives as the
  // player walks up is *interactivity* (the HUD prompt), never the object.
  //
  // The backward pass carries a board from the moment the player arrives,
  // since the way back is open from then on and carries no state. The
  // forward pass carries one only once its guard has fallen -- while the
  // rival stands there, there is nothing to name, because nothing of the
  // next world is visible past it.
  //
  // Two exceptions, both ontology rather than convenience: World 1's
  // backward exit names no world, because it leads to the Lab and the Lab is
  // not a place; and World 10's forward pass gets no board, because the
  // grammar means "another world lies beyond" and the finale's meaning is
  // that there is not one.
  //
  // World 1's exit carries no landmark of its own at all. Only a crystal, a
  // guardian and a cloud of qumatessence hover over the ground in this game,
  // so an archway floating at the world's edge would read as a misplaced
  // creature rather than as a way out. The prompt the approach raises is what
  // says the Lab is back there, and the exit's geography already says the
  // rest: it is the one boundary in the game that never narrows into a pass.
  private spawnGateSprites() {
    this.gateSprites = [];
    const extended = edition();
    if (extended && this.portal) {
      const size = extended.PORTAL_SIZE;
      this.gateSprites.push({ ...this.portal, size, foot: extended.PORTAL_FOOT * size, container: extended.makePortal(this, size), seed: 0, still: true });
      if (this.place) {
        for (const at of this.place.rings) this.gateSprites.push({ ...at, size: 0, foot: 0, container: extended.makeGroundRing(this), seed: 0, still: true });
        return;
      }
    }

    if (this.lab) return;

    // Drawn one row north of startTile itself (still walkable -- the start
    // mouth's own throat row is centred on startTile.x, world/generators/
    // shared.ts's openStartMouth), not on top of it. The camera looks forward
    // from just behind the player, so anything sitting exactly on startTile
    // would only ever be visible stacked under the player's own crystal.
    if (this.world > 1) {
      this.gateSprites.push(this.makeBoardSprite(this.startTile.x, this.startTile.y - 1, this.nameOf(this.world - 1)));
    }

    if (!this.isRivalDefeated()) return;
    if (this.world >= FINAL_WORLD) return;
    // On the edge of the throat's own ground, since what lies beside it can be water, lava
    // or open air. The middle of the way stays free.
    this.gateSprites.push(this.makeBoardSprite(this.goalTile.x + PASS_BOARD_LANE, this.goalTile.y, this.nameOf(this.world + 1)));
  }

  private makeBoardSprite(x: number, y: number, destination: string): WorldSprite {
    return {
      x,
      y,
      size: BOARD_SPRITE_SIZE * 1.9,
      foot: BOARD_SPRITE_SIZE * BOARD_FOOT,
      container: makePassBoard(this, BOARD_SPRITE_SIZE, destination),
      seed: Math.random() * Math.PI * 2,
      still: true,
    };
  }

  // Wanders each sprite a little around its home tile (small sinusoidal
  // drift + bob) rather than leaving it pinned dead-center, so tiles read as
  // living/glinting things instead of static map decoration. Shared by both
  // wild-encounter crystals and qumatessence pickups.
  private updateWorldSprites(sprites: WorldSprite[], sight = SIGHT_TILES) {
    const camX = this.camPos.x;
    const camY = this.camPos.y;
    const t = this.time.now;

    for (const c of sprites) {
      const wanderLane = c.still ? 0 : Math.sin(t * 0.0012 + c.seed) * 0.18;
      const wanderDepth = c.still ? 0 : Math.cos(t * 0.0009 + c.seed * 1.7) * 0.12;

      const lane = c.x - camX + wanderLane;
      const depth = camY - c.y + wanderDepth;
      const laneL = lane - 0.5;
      const laneR = lane + 0.5;

      // How far off-center this sprite may stand and still be on screen,
      // which depends on how far away it is: the projection narrows a
      // tile-width toward the vanishing point, so ground that runs off the
      // frame edge up close is well inside it further out. The ground itself
      // is already painted to that same widening bound (laneClipAt), and a
      // wide world -- Macro's corridors run three times the width of Meso's
      // -- puts real walkable ground, and the crystals standing on it, out
      // past a fixed lane window that a narrow corridor never reached.
      const laneClip = Math.max(LANE_CLIP, laneClipAt(depth));
      const visible = depth > -PASSED_TILES[1] && laneL <= laneClip && laneR >= -laneClip && depth < sight;
      if (c.culled !== !visible) {
        c.culled = !visible;
        c.container.setVisible(visible);
        c.label?.setVisible(visible);
        // A hidden sprite's sparkles are still tweens the manager steps every
        // frame, so they are parked for as long as it stays off screen.
        setTweensPausedDeep(this, c.container, !visible);
      }
      if (!visible) continue;

      // `p` is the sprite's tile centre on the ground plane, so the art is
      // lifted by its own ground-contact offset to stand on that point rather
      // than being centred over it. One that the player has passed goes on
      // under the frame with the ground it stands on.
      const p = projectStanding(lane, depth);
      const bob = c.still ? 0 : Math.sin(t * 0.004 + c.seed * 2.3) * 3 * p.scale;
      const originY = p.y - riseAt(lane, depth, p.scale) - c.foot * p.scale + bob;

      c.container.setPosition(p.x, originY);
      c.container.setScale(p.scale);
      // It comes out of the air and goes once it is passed, never from one frame to the next.
      const clear = Phaser.Math.Clamp(Math.min((sight - depth) / SIGHT_FADE_TILES, (depth + PASSED_TILES[1]) / (PASSED_TILES[1] - PASSED_TILES[0])), 0, 1);
      c.container.setAlpha(clear * (c.clear ?? 1));
      // Every actor standing on the map sorts by its own projected depth, so
      // whatever is nearer the camera is drawn over whatever is further --
      // the rival in a pass among the boards and crystals around it included,
      // rather than any one of them being a fixed-depth special case. Sits
      // under the player (40) and well under any dialogue (100).
      c.container.setDepth(30 - depth);
      c.label?.setDepth(30 - depth + 0.5);
      // A name is drawn whole: it is held inside the frame while its sprite
      // stands near the side of it, and goes when the sprite's tile has left.
      // The tile and not the sprite: one drifting across the side of the frame
      // would blink its name at a player standing still.
      if (c.label) {
        c.labelPx ??= parseFloat(String(c.label.style.fontSize));
        const scale = Math.max(p.scale, Math.min(1, this.labelMinPx / c.labelPx));
        const half = (c.label.width * scale) / 2;
        const homeX = projectTile(c.x - camX, camY - c.y).x;
        const [from, full] = c.keepLabel ? [RIVAL_LABEL_FROM_SCALE, RIVAL_LABEL_FULL_SCALE] : [LABEL_FROM_SCALE, LABEL_FULL_SCALE];
        const read = Phaser.Math.Clamp((p.scale - from) / (full - from), 0, 1);
        c.label.setVisible(read > 0 && Math.abs(c.x - camX) <= (c.labelLanes ?? Infinity) && (!!c.keepLabel || (homeX >= 0 && homeX <= CANVAS_W)));
        c.label.setAlpha(read * clear);
        c.label.setPosition(Phaser.Math.Clamp(p.x, half, CANVAS_W - half), originY - c.size * p.scale - 4);
        c.label.setScale(scale);
      }
    }
  }

  private maybeTriggerEncounter(x: number, y: number) {
    const material = this.encounterTiles[y]?.[x];
    if (!material) return;

    this.encounterTiles[y][x] = null;
    const spriteIndex = this.crystalSprites.findIndex((c) => c.x === x && c.y === y);
    if (spriteIndex !== -1) {
      this.removeMet();
      [this.met] = this.crystalSprites.splice(spriteIndex, 1);
      this.met.label?.destroy();
      this.met.label = undefined;
      this.standAside(this.met);
    }

    this.recordDiscovery(material);

    // Saved now (tile already cleared) so that if the player fights, the
    // round trip through BattleScene resumes with this encounter gone.
    // "Let me pass" never triggers a scene change at all, so it doesn't
    // need this snapshot, but saving unconditionally is simplest.
    this.saveMapState();
    this.showTutorialTip('encounter', () => this.showEncounter(material));
  }

  // Also where there is no road on that side. It hovers, and the way into the fight goes over
  // the land there, which from the other side would lead behind the player's crystal.
  private standAside(met: WorldSprite) {
    const to = { x: met.x + BESIDE.lane, y: met.y - BESIDE.ahead };
    if (stillness()) Object.assign(met, to);
    else this.tweens.add({ targets: met, ...to, duration: ASIDE_MS, ease: 'Sine.easeInOut' });
  }

  private letMetGo() {
    const { met } = this;
    if (!met || met.clear !== undefined) return;
    met.clear = 1;
    this.tweens.add({ targets: met, clear: 0, duration: LET_GO_MS, onComplete: () => this.removeMet() });
  }

  // Destroying a container does not stop the tweens running on it, and a crystal's
  // sparkles are `repeat: -1` -- so without killing them they animate a dead object
  // for the rest of the visit.
  private removeMet() {
    if (!this.met) return;
    this.tweens.killTweensOf(this.met);
    killTweensDeep(this, this.met.container);
    this.met.container.destroy();
    this.met = null;
  }

  // Adds a wild material to the Materialdex the Hub scene reads from, the
  // first time it's ever encountered (not per-battle) -- only called from
  // maybeTriggerEncounter's ordinary wild-tile path, never from
  // showRivalEncounter, so a world's rival/boss is never recorded here.
  private recordDiscovery(material: Material) {
    const discovered = (this.game.registry.get('discoveredMaterials') as DiscoveredMaterial[]) ?? [];
    if (discovered.some((m) => m.name === material.name)) return;
    this.game.registry.set('discoveredMaterials', [...discovered, { name: material.name, type: material.type }]);
    persistFromRegistry(this.game.registry);
  }

  // In-map dialogue for a wild encounter: the greeting and (for materials
  // with a quiz entry) the physics question, or straight to a fight/pass
  // choice if there's no question yet. Deliberately an overlay inside this
  // scene rather than a separate scene -- asking a question shouldn't feel
  // like leaving the map.
  //
  // The question and the shuffled answer order are drawn once here rather
  // than inside the page renderer, so paging back and forth re-shows the
  // same question with the answers in the same places instead of rerolling
  // both on every arrow press.
  private showEncounter(material: Material) {
    const question = this.lab ? this.lab.questionFor(material.name) : getWorldQuestion(this.world, material.name);
    const options = question
      ? Phaser.Utils.Array.Shuffle([
          { text: question.correct, correct: true },
          { text: question.incorrect, correct: false },
        ])
      : undefined;
    this.renderEncounterPage(material, question, options, 0);
    this.readyFight();
    if (question) paintAnswerFiresAhead(this, () => this.dialogueActive);
    if (this.quantum) edition()?.paintWhirlAhead(this, material.color, () => this.dialogueActive);
  }

  // One page of the wild-encounter panel.
  //
  // Content is laid out top-down first (running `y`, each element's own
  // height advancing it) and the panel sized/inserted behind it afterward --
  // the same pattern as showSettingsPanel/renderTutorialPage, needed here
  // because this is the single most-seen dialogue in the game and both the
  // greeting and the physics question vary in length per material.
  //
  // At the larger text-size presets a long question and two long answers
  // together outgrow the canvas, so the panel splits across pages joined by
  // the same Prev/Next row every paginated list in the game uses
  // (renderPagedButtons). Three layouts are measured in order and the first
  // one whose every page fits the canvas wins, so a short encounter keeps
  // the single uninterrupted screen and only a long one pays for the split:
  //
  //   'single'    everything on one page, no arrows -- what almost every
  //               encounter at the default text size gets.
  //   'split'     page 1 greets and asks; page 2 repeats the question above
  //               the answers, so the question is still on screen while the
  //               player picks.
  //   'splitBare' as 'split', but page 2 carries the answers alone -- the
  //               fallback for a question so long it cannot share a page
  //               with them at all, one arrow press away from being re-read.
  //               If even its prompt page overflows the canvas, the greeting
  //               and prompt shrink stepwise (floor 0.7) until it fits.
  //
  // The 'single' layout is built to be shown and kept when it fits, as it
  // nearly always does. The measuring passes for the others leave out the
  // crystal art, which is expensive to build and contributes a fixed offset
  // rather than a measured height.
  private renderEncounterPage(
    material: Material,
    question: MaterialQuestion | undefined,
    options: { text: string; correct: boolean }[] | undefined,
    page: number
  ) {
    // Same teardown closeDialogue does, since paging replaces a panel that is
    // already up: the wild's crystal carries `repeat: -1` bob/sparkle tweens
    // on objects inside its container, and Phaser keeps running a tween whose
    // target has been destroyed.
    if (this.dialogueContainer) killTweensDeep(this, this.dialogueContainer);
    this.dialogueContainer?.destroy(true);
    this.dialogueActive = true;
    const choose = (pick: () => void) => () => {
      if (!inPressGrace()) pick();
    };

    const panelWidth = 600;
    const contentWidth = panelWidth - 60;
    const top = 20;
    const crystalY = top + 34;

    type Layout = 'single' | 'split' | 'splitBare';

    // `shrink` scales the greeting and prompt down when even 'splitBare'
    // cannot fit the canvas -- its page 1 is nothing but the answer buttons,
    // so a page that still overflows is the prompt page, and the prompt is
    // what has to give (same safety valve BattleScene.renderQuestionPanel
    // uses for its whole panel).
    const build = (layout: Layout, shownPage: number, withCrystal: boolean, shrink = 1) => {
      const container = this.add.container(0, 0).setDepth(100);
      const split = layout !== 'single';
      // Page 1 of a split panel greets and asks; page 2 answers. An unsplit
      // panel does both at once.
      const showGreeting = !split || shownPage === 0;
      const showPrompt = !!question && (!split || shownPage === 0 || layout === 'split');
      const showChoices = !split || shownPage === 1;

      let y = top;
      if (showGreeting) {
        if (withCrystal) {
          const crystal = makeCrystal(this, 30, material.color, material.variant, {
            seed: material.name,
            hybrid: material.hybridParents,
          });
          crystal.setPosition(CANVAS_W / 2, crystalY);
          container.add(crystal);
          this.tweens.add({ targets: crystal, y: crystalY + 8, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        }
        y = crystalY + 40;

        const greeting = this.add
          .text(CANVAS_W / 2, y, encounterGreeting(material), {
            fontSize: `${Math.round(12 * fontScale(this) * shrink)}px`,
            fontStyle: 'italic',
            color: '#cfd8ff',
            align: 'center',
            wordWrap: { width: contentWidth },
          })
          .setOrigin(0.5, 0);
        container.add(greeting);
        y += greeting.height + 14;
      }

      if (question && showPrompt) {
        const prompt = makeQuestionText(this, CANVAS_W / 2, y, question.prompt, {
          fontSizePx: 13 * fontScale(this) * shrink,
          color: GOLD_ACCENT_HEX,
          wrapWidth: contentWidth,
        });
        container.add(prompt);
        y += prompt.height + 14;
      }

      if (showChoices) {
        if (question && options) {
          const buttons = options.map((opt) => {
            const btn = this.addQuestionButton(container, y, opt.text, choose(() => {
              if (opt.correct) this.startBattle(material, QUIZ_CORRECT_MULTIPLIER);
              else showRightAnswer(this, container, buttons[options.findIndex((o) => o.correct)], () => this.startBattle(material, QUIZ_WRONG_MULTIPLIER));
            }));
            y += btn.height + 8;
            return btn;
          });
          const btn3 = this.addDialogueButton(container, y, 'Let me pass', () => this.closeDialogue());
          y += btn3.height;
        } else {
          const btn1 = makePrimary(this.addDialogueButton(container, y, 'Fight!', choose(() => this.startBattle(material, 1))));
          y += btn1.height + 8;
          const btn2 = this.addDialogueButton(container, y, 'Let me pass', () => this.closeDialogue());
          y += btn2.height;
        }
      }

      if (split) {
        y += 8;
        // Same shared Prev/Next-and-page-label row renderPagedButtons uses,
        // so a paged encounter reads like every other paged panel.
        const prev = this.addDialogueButtonAt(
          container,
          CANVAS_W / 2 - 170,
          y,
          PREV_LABEL,
          () => {
            if (shownPage > 0) this.renderEncounterPage(material, question, options, shownPage - 1);
          },
          TURN_LABEL_W
        );
        if (shownPage === 0) prev.setAlpha(0.35);
        const next = this.addDialogueButtonAt(
          container,
          CANVAS_W / 2 + 170,
          y,
          NEXT_LABEL,
          () => {
            if (shownPage < 1) this.renderEncounterPage(material, question, options, shownPage + 1);
          },
          TURN_LABEL_W
        );
        if (shownPage === 1) next.setAlpha(0.35);
        const controlsRowH = Math.max(prev.height, next.height);
        const pageLabel = this.add
          .text(CANVAS_W / 2, y, say('Page {n}/{of}', { n: shownPage + 1, of: 2 }), { fontSize: fontPx(this, 11), color: REFERENCE_BLUE_GREY_HEX })
          .setOrigin(0.5, 0);
        pageLabel.setY(y + (controlsRowH - pageLabel.height) / 2);
        container.add(pageLabel);
        y += controlsRowH;
      }

      y += top;
      const frameTop = top - PANEL_TITLE_PAD;
      const panelHeight = y - frameTop;
      const panel = addPanelFrame(this, CANVAS_W / 2, frameTop + panelHeight / 2, panelWidth, panelHeight, MENU_BORDER);
      container.addAt(panel, 0);
      return { container, bottom: y };
    };

    // First layout whose every page fits the canvas. 'splitBare' is the
    // floor rather than another candidate to fall past, since its page 2
    // carries nothing but the answer buttons -- and when even its prompt
    // page overflows (a very long question at the largest text preset), the
    // greeting and prompt shrink in steps until it fits, down to a 0.7
    // floor.
    const fits = (layout: Layout, shrink = 1) => {
      const built = [0, 1].map((p) => build(layout, p, false, shrink));
      const ok = built.every((b) => b.bottom <= CANVAS_H);
      built.forEach((b) => b.container.destroy(true));
      return ok;
    };
    let shown = build('single', 0, true);
    if (shown.bottom > CANVAS_H) {
      killTweensDeep(this, shown.container);
      shown.container.destroy(true);
      const layout: Layout = fits('split') ? 'split' : 'splitBare';
      let shrink = 1;
      if (layout === 'splitBare') {
        while (shrink > 0.7 && !fits('splitBare', shrink)) {
          shrink = Math.round((shrink - 0.05) * 100) / 100;
        }
      }
      shown = build(layout, Phaser.Math.Clamp(page, 0, 1), true, shrink);
    }

    this.dialogueContainer = shown.container;
    // The button of the tip shown before this panel, or the "Next" of its
    // first page, can lie where an answer does. Neither reaches down to "Let me
    // pass", which is taken at once.
    armPressGrace();
  }

  addDialogueButton(container: Phaser.GameObjects.Container, y: number, label: string, onClick: () => void) {
    return this.addDialogueButtonAt(container, CANVAS_W / 2, y, label, onClick, 480);
  }

  // A quiz answer, which unlike every other dialogue button may carry a
  // formula in its label (ui/mathtext.ts) and then needs a drawn plate and
  // an explicit hit area instead of a text background. Answers with no
  // formula in them stay ordinary dialogue buttons.
  addQuestionButton(container: Phaser.GameObjects.Container, y: number, label: string, onClick: () => void) {
    // An answer is a sentence, so it is set in the face of the question.
    if (!hasMath(label)) return this.addDialogueButton(container, y, label, onClick).setFontFamily(GAME_FONT_FAMILY);
    const btn = makeFormulaButton(
      this,
      CANVAS_W / 2,
      y,
      label,
      {
        fontSizePx: 13 * fontScale(this),
        color: ON_BUTTON,
        wrapWidth: 480,
        backgroundColor: PLATE_BUTTON,
        padX: 10,
        padY: isHandheldDevice() ? 9 : 5,
      },
      onClick
    );
    container.add(btn);
    return btn;
  }

  // Underlies addDialogueButton -- broken out so a footer row can place two
  // buttons side by side (a guardian panel's "Farewell" / "Not yet")
  // instead of stacking them, which would otherwise push the panel past the
  // bottom of the canvas.
  addDialogueButtonAt(
    container: Phaser.GameObjects.Container,
    x: number,
    y: number,
    label: string,
    onClick: () => void,
    wrapWidth = 230,
    fontSizePxOverride?: string
  ) {
    const btn = this.add
      .text(x, y, label, {
        fontSize: fontSizePxOverride ?? fontPx(this, 13),
        color: ON_BUTTON,
        backgroundColor: PLATE_BUTTON,
        padding: { x: 10, y: 5 },
        align: 'center',
        wordWrap: { width: wrapWidth },
      })
      .setOrigin(0.5, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', onClick);
    container.add(forFinger(btn));
    return btn;
  }

  // Where the fight takes place. Every battle is entered through startBattle
  // below, rivals included, so this is the one place the arena is told of it.
  private battlePlace(): ArenaPlace {
    return { source: this.terrainSource(), at: { ...this.playerTile }, goal: this.goalTile, entrance: this.entranceRow(), zoom: arenaZoom(this.game.registry), country: this.lab?.country, end: this.endPlace(), sea: this.sea && this.addSea, risen: (scene) => this.addRisen(scene) };
  }

  // Works the arena out while a panel that may end in a fight is read.
  private readyFight() {
    readyArena(this, this.world, this.battlePlace(), this.playerMaterial.color, this.look, () => this.dialogueActive || this.leaving);
  }

  // The row the walk through this world begins on.
  private entranceRow(): number {
    return gridH() - (this.hasShore() ? SHORE_ROWS : 0) - this.mapScale.tiles(5);
  }

  // Every battle leaves the scene, and create() resumes from the map
  // snapshot, so every battle snapshots first -- here, at the one door all
  // of them go through. Without it a fight resumes at whatever position was
  // last written for some other reason (a respawn refill, an earlier
  // encounter), which for a rival fight means walking to the pass, winning
  // it, and being put back wherever the player happened to be standing the
  // last time the world refilled itself -- most visibly at the guardian.
  private startBattle(material: Material, attackMultiplier: number, isRival = false, guardian = false, portal?: string, meeting?: Meeting) {
    this.showTutorialTip('battle', () => {
      this.closeDialogue();
      this.saveMapState();
      this.leaveTo('Battle', {
        wild: material,
        world: this.world,
        attackMultiplier,
        isRival,
        ultraquantum: this.quantum || !!portal,
        light: this.light,
        portal,
        epoch: this.lab?.epoch,
        guardian: guardian ? 'road' : undefined,
        meeting,
        place: this.battlePlace(),
      }, () => this.opponentOnRoad(isRival ? 'golem' : guardian ? 'mirage' : 'wild'));
    });
  }

  // One of the ten, which has numbers of its own. The fight begins at full life, whatever
  // world the last one was of.
  private fightInLab = (world: number) => {
    const { lab } = this;
    if (!lab) return;
    this.closeDialogue();
    this.saveMapState(world);
    lab.stay(this.playerTile);
    this.game.registry.set('playerHp', 0);
    this.leaveTo('Battle', { wild: lab.crystalOf(world), world, attackMultiplier: 1, isRival: false, ultraquantum: true, light: this.light, guardian: 'lab', epoch: lab.epoch, place: this.battlePlace() }, () => this.opponentOnRoad('mirage', lab.map.guardians[world]));
  };

  // Closes whatever dialogue panel is open (wild encounter, the rival gate,
  // or Noether's shop) and lets the player carry on -- no scene change
  // either way.
  closeDialogue() {
    stopMoveEffectPreview();
    if (this.dialogueContainer) killTweensDeep(this, this.dialogueContainer);
    this.dialogueContainer?.destroy(true);
    this.dialogueContainer = undefined;
    this.dialogueActive = false;
    this.dresselhausPage = 0;
    this.majoranaPage = 0;
    this.andersonSelection = null;
    this.andersonPage = 0;
    this.andersonMovePage = 0;
    this.blochPage = 0;
    this.feynmanPage = 0;
    this.feynmanPreview = null;
    this.dresselhausPreview = null;
    this.andersonHostPreview = null;
    this.majoranaPreview = null;
    this.noetherMovePreview = null;
    this.noetherMovePage = 0;
    this.noetherStatPreview = null;
    this.noetherStatPage = 0;
    this.landauMovePreview = null;
    this.curieMovePreview = null;
    this.landauClassPreview = null;
    this.curieClassPreview = null;
    this.landauClassPage = PAGE_OF_SELECTED;
    this.curieClassPage = PAGE_OF_SELECTED;
    this.kondoMovePreview = null;
    this.kondoMovePage = 0;
    this.franklinPreview = null;
    this.franklinPage = 0;
    this.blochPreview = null;
    this.blochEpoch = null;
    this.blochRoad = null;
    // What the panel stood over can be pressed again, the map in the open
    // place among it.
    armPressGrace();

    // An introduction owed from a step that also opened something else (the
    // wild or the token on the same tile, see maybeReachMiddle) is taken now
    // that the panel is out of the way. Deferred a frame because closing is
    // often a handoff rather than an ending -- a tutorial tip closes into the
    // encounter it was explaining -- and whatever opens next should win; the
    // guardian is still owed after that one closes too. The scene-leaving
    // callers (returnToHub, advanceToWorld, the fights) close first and then
    // leave, and the world being left has no panel to open. A step already under way
    // when the timer fires (a held direction key, which `update` acts on as
    // soon as the panel is gone) is left to finish: `playerTile` has moved
    // ahead of the sprite by then, and that step's own completion runs
    // maybeReachMiddle, which asks again from wherever it actually landed.
    this.time.delayedCall(0, () => {
      if (this.moving || this.leaving) return;
      if (this.showPortalChange()) return;
      this.maybeAutoOpenMiddleDialogue(true);
    });
  }

  private isRivalDefeated(world = this.world): boolean {
    const rivalDefeated = (this.game.registry.get('rivalDefeated') as Record<number, boolean>) ?? {};
    return !!rivalDefeated[world];
  }

  // This world's forward pass, as everything that draws it needs to see it
  // (sky.ts's GateView): where the throat sits, how wide it is, whether its
  // guard has fallen and what lies beyond. One record, so the aperture in the
  // horizon and the ground seam cannot disagree about whether the way is
  // open, and the repeated road cannot disagree with them about whether there
  // is a world for it to run to. `next` is set whenever a next world exists,
  // shut or open: the road runs on toward it in either state, and the
  // consumers that show something *of* it (the aperture, the seam, the haze)
  // each read `open` themselves.
  private gateView(): GateView {
    const open = this.isRivalDefeated() || this.apart;
    return {
      row: this.goalTile.y,
      lane: this.goalTile.x - this.camPos.x,
      halfTiles: PASS_HALF_WIDTH + 0.5,
      open,
      // Behind the pass of World 10 lies its own land.
      reveal: this.hasEnd() ? 0 : passReveal(open, this.camPos.y, this.goalTile.y),
      next: this.apart ? null : (BIOMES[this.world + 1] ?? (this.quantum && !this.hasEnd() ? this.biome : null)),
    };
  }

  // Whether the player is standing where a pass is taken, which is where its
  // prompt shows and its keypress commits. The forward pass counts from its
  // mouth -- one tile south of the throat, close enough that the pass fills
  // the frame -- and from the throat row itself, which is walkable ground the
  // moment the rival holding it falls. Both, not just the mouth: the offer to
  // cross has to survive the player walking the last step into the gap they
  // are being offered, or stepping forward takes the way onward off the
  // screen. The backward pass is the tile the player arrived on and the road behind it, and in
  // World 1 the south end of the shore.
  private gateAtPlayer(): 'forward' | 'backward' | 'golem' | 'map' | null {
    if (this.place) return this.atGolem() ? 'golem' : null;
    const { x, y } = this.playerTile;
    if (this.lab && !this.lab.open && y <= this.goalTile.y + 1) return null;
    if (this.endState !== 'shut') {
      if (y < this.goalTile.y && atMap(this.end(), x, y)) return 'map';
    } else if ((y === this.goalTile.y || y === this.goalTile.y + 1) && Math.abs(x - this.goalTile.x) <= PASS_HALF_WIDTH) return 'forward';
    // The way back is only offered to a player who has turned toward it. Whoever has just
    // come in looks at the way on.
    if (!this.facesBack) return null;
    // In World 1 it is at the south end of the round place, and not where one wakes up. In any
    // other world it is on the start tile and all along the road that runs on behind it
    // (world/generators/shared.ts's carryEntryRoad).
    if (this.hasShore()) return y >= this.startTile.y + SHORE_END ? 'backward' : null;
    if (y === this.startTile.y && x === this.startTile.x) return 'backward';
    if (y > this.startTile.y) return 'backward';
    return null;
  }

  // The prompt: shown a tile out from either pass, hidden everywhere else and
  // while anything else owns the screen. Arrival alone never transitions or
  // starts a fight -- a pass is the most interesting object in a world and
  // players walk into it to look -- so what a step into range buys is the
  // offer, and the keypress is what accepts it.
  private updateGatePrompt() {
    const gate = this.dialogueActive || this.moving || this.leaving ? null : this.gateAtPlayer();
    // Where World 1 begins the pass is itself the way to the Lab, so there the
    // corner does not say it a second time.
    this.labHint?.setAlpha(gate === 'backward' && this.world === 1 ? 0 : 1);
    if (!gate) {
      this.hidePrompt(this.gatePrompt);
      return;
    }
    this.showPrompt(this.gatePrompt, this.gatePromptLabel(gate));
  }

  // Shows an offer, the pass's or a guardian's, clear of the player's own
  // crystal. It sits low and centred under the crystal where it fits there; an
  // offer too tall for that stands to the right of the crystal instead,
  // on the same baseline. With the walking arrows up it always does: a plate a
  // finger can hit is too tall for the middle, and the corner it takes is the
  // free thumb's, over the Lab hint and away from the arrows.
  // An enemy's name comes behind a line break (`enemyLine`), which holds only where the
  // offer needs more than one line, so that the name begins a line of its own.
  private showPrompt(prompt: Phaser.GameObjects.Text, offer: string) {
    if (prompt.getData('offer') !== offer) {
      prompt.setData('offer', offer);
      // It opens under the last step of a walk, so it is drawn once.
      layThenDraw(prompt, () => this.layPrompt(prompt, offer));
    }
    prompt.setVisible(true).setInteractive({ useHandCursor: true });
  }

  private layPrompt(prompt: Phaser.GameObjects.Text, offer: string) {
    const label = oneLine(offer);
    prompt
      .setOrigin(0.5, 1)
      .setPosition(CANVAS_W / 2, this.promptBottom)
      .setFontSize(fontPx(this, PROMPT_PX))
      .setPadding(this.promptPadding.x, this.promptPadding.y)
      .setWordWrapWidth(CANVAS_W - 60)
      .setText(label);
    forFinger(prompt);
    if (this.touchPad || this.promptBottom - prompt.height < PLAYER_BOX.ground - PROMPT_OVER_FOOT) {
      const right = CANVAS_W - 8;
      const left = PLAYER_BOX.x + PLAYER_BOX.halfWidth + 8;
      prompt
        .setOrigin(1, 1)
        .setPosition(right, this.promptBottom)
        .setWordWrapWidth(right - left - 2 * (prompt.padding.left ?? 0));
      if (label !== offer && prompt.getWrappedText().length > 1) prompt.setText(offer);
      // One long word, such as the Finnish name of a golem, does not wrap.
      for (let px = parseFloat(String(prompt.style.fontSize)); px > NOTE_PX && prompt.width > right - left; px--) prompt.setFontSize(px - 1);
      forFinger(prompt);
    }
  }

  // Takes an offer off the screen, and the hand cursor with it: Phaser sends no
  // pointerout for an object that stops being interactive under the pointer.
  private hidePrompt(prompt: Phaser.GameObjects.Text) {
    if (prompt.visible) prompt.setVisible(false).disableInteractive(true);
  }

  // The land behind an ultraportal lies in an original world and has its name.
  private nameOf(world: number): string {
    return nameOnRoad(world, onQuantumRoad(this.game.registry));
  }

  // After a won fight at a pass Space leaves the way on alone until the player has taken a
  // step or has rested, so that the press on the summary does not lead out of the world. A
  // click or a tap on the prompt works at once, and the prompt names the click for as long.
  // The way back needs no such rest: it is only offered to whoever turns toward it, so a
  // steady Space through the pages at the entry of a world does not find it.
  private spaceTakes(gate: 'forward' | 'backward' | 'golem' | 'map'): boolean {
    if (this.walked || gate !== 'forward' || !this.justWon) return true;
    return performance.now() - this.lastSpace > SPACE_RESTS_MS;
  }

  // The prompt names the input that works right now: the tap on the prompt itself
  // when the walking arrows are up, else the key, or the click while the key
  // still rests (spaceTakes). Each of them reaches confirmGate.
  private gatePromptLabel(gate: 'forward' | 'backward' | 'golem' | 'map'): string {
    const press = this.touchPad ? 'Tap here' : this.spaceTakes(gate) ? 'Press Space' : 'Click here';
    if (gate === 'golem') return say('{press} to challenge {rival}', { press, rival: enemyLine(this.place!.wild.name) });
    if (gate === 'map') return say('{press} to study the map', { press });
    // A world's name goes to the next line whole.
    const whole = (name: string) => tr(name).replace(/ /g, '\u00a0');
    if (this.lab && gate === 'forward') return say('{press} to enter the Ultraquantum Core', { press });
    if (this.lab) return say('{press} to go back to {world}', { press, world: whole(this.nameOf(FINAL_WORLD)) });
    if (gate === 'backward' && this.world === 1) return say('{press} to go back to the Lab', { press });
    if (gate === 'backward') return say('{press} to go back to {world}', { press, world: whole(this.nameOf(this.world - 1)) });
    if (!this.isRivalDefeated()) return say('{press} to challenge {rival}', { press, rival: enemyLine(this.getWorldRival()?.name ?? 'the rival') });
    return say('{press} to cross into {world}', { press, world: whole(this.nameOf(this.world + 1)) });
  }

  // This world's guardian when the player is standing with them: on the
  // guardian's own tile or on any of the eight around it, close enough that
  // the avatar and the player are plainly together on screen. Only after they
  // have been met -- the first meeting is the walk onto their row
  // (maybeReachMiddle/maybeAutoOpenMiddleDialogue), which is the introduction,
  // and this is the way back to someone already introduced. A mirage holds
  // its whole row, and takes the challenge from anywhere on it.
  private guardianAtPlayer(): GuardianDef | null {
    const guardian = OverworldScene.WORLD_GUARDIANS[this.world];
    if (!guardian || this.apart) return null;
    const met = (this.game.registry.get('metGuardians') as string[]) ?? [];
    if (this.guardianHolds() && this.playerTile.y === this.midTile.y) return guardian;
    if (!met.includes(guardian.id) && !this.guardianHolds()) return null;
    const tile = guardian.tile === 'start' ? this.startTile : guardian.tile === 'middle' ? this.midTile : this.goalTile;
    if (!tile) return null;
    return Math.abs(this.playerTile.x - tile.x) <= 1 && Math.abs(this.playerTile.y - tile.y) <= 1 ? guardian : null;
  }

  // Same rule the pass prompt follows: shown while the player is standing
  // where the offer can be accepted, hidden while anything else owns the
  // screen. A pass offer wins if both are somehow live at once, so the two
  // plates can never stack in the one spot they share.
  private updateGuardianPrompt() {
    const free = !this.dialogueActive && !this.moving && !this.leaving;
    const one = free && this.lab ? this.lab.guardianAt(this.playerTile) : null;
    if (one !== null) return this.showPrompt(this.guardianPrompt, this.lab!.prompt(one, this.touchPad ? 'Tap here' : 'Press Space'));
    const guardian = !free || this.gateAtPlayer() ? null : this.guardianAtPlayer();
    if (!guardian) {
      this.hidePrompt(this.guardianPrompt);
      return;
    }
    const press = this.touchPad ? 'Tap here' : 'Press Space';
    this.showPrompt(this.guardianPrompt, this.guardianHolds() ? say('{press} to challenge {rival}', { press, rival: enemyLine(edition()!.mirageName(this.world)) }) : say('{press} to talk with {guardian}', { press, guardian: guardian.shortName }));
  }

  // Opening a met guardian's own panel from the world, the deliberate way in
  // beside the automatic one that fires on first reaching their row.
  private talkToGuardian() {
    if (this.dialogueActive || this.moving) return;
    const one = this.lab?.guardianAt(this.playerTile) ?? null;
    if (one !== null) {
      this.hidePrompt(this.guardianPrompt);
      return this.lab!.meet(one, this.fightInLab);
    }
    const guardian = this.guardianAtPlayer();
    if (!guardian) return;
    this.hidePrompt(this.guardianPrompt);
    this.openGuardian(guardian);
  }

  // What Space does, which depends on what the player is standing with: a
  // pass is the more consequential of the two, so it is offered first.
  private confirmAction() {
    if (this.dialogueActive || this.moving || this.leaving) return;
    const gate = this.gateAtPlayer();
    if (!gate) this.talkToGuardian();
    else if (this.spaceTakes(gate)) this.confirmGate();
  }

  // The keypress at a pass, which is the whole of the commitment. Challenging
  // in the shut state, crossing in the open one -- the confirmation the
  // retired gate panels carried, relocated into the prompt rather than
  // removed.
  private confirmGate() {
    if (this.dialogueActive || this.moving || this.leaving) return;
    const gate = this.gateAtPlayer();
    if (!gate) return;
    this.hidePrompt(this.gatePrompt);

    if (gate === 'golem') {
      const { wild, hybrid } = this.place!;
      this.startBattle(wild, 1, true, false, hybrid);
      return;
    }
    if (gate === 'map') {
      if (this.quantum) showOverlookPanel(this);
      else this.showFinalePanel();
      return;
    }
    if (this.lab) {
      // It is the land behind World 10, so the way back leads there.
      if (gate === 'backward') {
        this.leaveLab();
        this.advanceToWorld(FINAL_WORLD, 'lab');
        return;
      }
      this.enterCore();
      return;
    }
    if (gate === 'backward') {
      this.returnToPreviousWorld();
      return;
    }
    if (!this.isRivalDefeated()) {
      this.showRivalEncounter();
      return;
    }
    this.crossPass();
  }

  // Through the great ring of the last Lab, whose fight comes back to the tile before it,
  // as does whoever turns around at its panel.
  private enterCore() {
    const before = () => {
      this.playerTile = { x: this.playerTile.x, y: this.goalTile.y + 1 };
      this.camPos = { ...this.playerTile };
      this.lab?.stay(this.playerTile);
    };
    const leave = () => {
      this.closeDialogue();
      before();
      this.saveMapState();
      this.leaving = true;
    };
    edition()?.enterCore(this, leave, before);
  }

  // Crossing, with the story beat riding the transition rather than standing
  // beside it: the screen fades to the connective lavender first, and
  // STORY_BEATS is read over that fade, the first time the pass is crossed.
  // Playing it over the fade is what stops it stacking against the board and
  // the horizon reveal the player is in the middle of looking at.
  private crossPass() {
    const fade = this.add
      .rectangle(CANVAS_W / 2, CANVAS_H / 2, CANVAS_W, CANVAS_H, PANEL_BG, 0)
      .setDepth(90);
    this.passFade = fade;
    this.dialogueActive = true;
    this.tweens.add({
      targets: fade,
      fillAlpha: 0.92,
      duration: 420,
      ease: 'Sine.easeIn',
      onComplete: () => {
        // The Lab can still be asked for while the screen fades.
        if (this.leaving) return;
        this.dialogueActive = false;
        const cross = () => this.advanceToWorld(this.world + 1);
        if (this.quantum) cross();
        else this.showStoryBeat(this.world, cross);
      },
    });
  }

  // Opens a guardian's panel and records the first time this guardian is met,
  // so the Lab's own guardian gallery (HubScene.spawnGuardianAvatars) fills in
  // as the player reaches each world's middle tile -- regardless of which panel that
  // guardian actually shows (shop, teleport hub, transmutation, or lore).
  // Every guardian in WORLD_GUARDIANS sets `open`, pointing at that
  // guardian's own panel.
  private openGuardian(guardian: GuardianDef, justLearned = false) {
    const extended = this.quantum ? edition() : null;
    if (extended && this.guardianHolds()) {
      this.challenged = true;
      extended.showChallenge(this, this.world, undefined, () => this.startBattle(this.guardianMaterial(), 1, false, true));
      this.readyFight();
      return;
    }
    // The first time that its mirage has fallen, the real one says what they learned.
    const learned = extended?.guardianChapter(this.game.registry, this.world);
    if (learned) {
      this.showChapters([learned], () => this.openGuardian(guardian, true));
      return;
    }
    const met = (this.game.registry.get('metGuardians') as string[]) ?? [];
    if (!met.includes(guardian.id)) {
      this.game.registry.set('metGuardians', [...met, guardian.id]);
      persistFromRegistry(this.game.registry);
    }
    const open = () => {
      playGuardianChime();
      if (!edition()?.openOnOffers(this, guardian.id, justLearned)) (guardian.open ?? ((s: OverworldScene) => s.showGuardianLore(guardian)))(this);
      // The second tap on the offer can land on a button that buys.
      armPressGrace();
    };
    if (!hasSeenTip(this.game.registry, 'guardian')) return this.showTutorialTip('guardian', open);
    open();
  }

  // A crystal of this world stands for its mirage in the fight, another one in
  // each quantum epoch. World 10 has only hybrids, and there it is one of them.
  private guardianMaterial(): Material {
    const pool = getWildPool(this.world);
    const { epoch } = this.game.registry.get('ultraquantum') as UltraquantumProgress;
    return pool[(epoch - 1) % pool.length];
  }

  // Chapters of the Ultraquantum edition, one screen each, marked as told when
  // they are left. With Story Screens off they are only marked.
  private showChapters(chapters: Chapter[], onDone: () => void) {
    const [chapter, ...rest] = chapters;
    if (!chapter) return onDone();
    const told = () => {
      edition()?.markTold(this.game.registry, chapter.id);
      this.closeDialogue();
      this.showChapters(rest, onDone);
    };
    if (!storyScreensEnabled(this.game.registry)) return told();
    this.renderWorldLorePage(chapter.paragraphs, 'Onward', told, chapter.plate, chapter.title);
  }

  // From the map at the end of the last ultraquantum world: the next quantum epoch begins at
  // World 1. In the third the road goes on to the Ultralab instead.
  endQuantumEpoch() {
    const extended = edition();
    if (!extended) return;
    const { registry } = this.game;
    const { epoch } = registry.get('ultraquantum') as UltraquantumProgress;
    if (epoch === 3) return;
    const end = extended.EPOCH_END[epoch];
    this.showChapters(extended.wasTold(registry, end.id) ? [] : [end], () => extended.beginNextQuantumEpoch(registry) && this.advanceToWorld(1));
  }

  // World-entry lore (data/worldLore.ts's worldLoreFor, the Brief or Detailed
  // table per the Settings station's Text Length row) -- a two-page history
  // of this world shown once per save the first time the player steps into
  // it (gated by hasSeenWorldLore/markWorldLoreSeen, its own save field
  // independent of visitedWorlds, see save.ts's worldLoreSeen comment).
  // Chained single-page panels rather than one scrolling page, the same
  // destroy-and-rebuild idiom renderTutorialTipPopup uses, since nothing
  // else in this file paginates body text (renderPagedButtons only
  // paginates candidate-list buttons). Each authored page is handed over as
  // its own paragraph list so a page too tall for CANVAS_H splits across
  // screens at a paragraph break instead of running off the canvas, and so
  // a page break never falls mid-paragraph or bridges the authored page
  // boundary. onDone runs once the last screen of page 2 is dismissed, so
  // create() doesn't need its own branch for "lore already seen" vs "lore
  // just finished."
  private showWorldLore(lore: WorldLore, onDone: () => void) {
    // Story Screens off: mark the lore read and hand straight back, so the
    // Lab's Story station unmasks this world's two chapters exactly as it
    // would have and keeps the text the player chose not to be stopped by.
    if (!storyScreensEnabled(this.game.registry)) {
      markWorldLoreSeen(this.game.registry, this.world);
      persistFromRegistry(this.game.registry);
      onDone();
      return;
    }
    // One screen per chapter (data/worldLore.ts's worldLoreScreens), each
    // under the picture the Story station shows for it.
    const screens = worldLoreScreens(this.world, lore);
    const finish = () => {
      markWorldLoreSeen(this.game.registry, this.world);
      persistFromRegistry(this.game.registry);
      this.closeDialogue();
      onDone();
    };
    const show = (index: number) => {
      const last = index === screens.length - 1;
      this.renderWorldLorePage(screens[index].paragraphs, last ? 'Onward' : NEXT_LABEL, last ? finish : () => show(index + 1), screens[index].plate);
    };
    show(0);
  }

  // Renders as many of `paragraphs` as fit the canvas, then continues with
  // whatever is left over on a further screen; `lastLabel` is the button on
  // the screen that exhausts the list, intermediate screens read "Next".
  private renderWorldLorePage(paragraphs: string[], lastLabel: string, onDone: () => void, plateId?: string, name = this.nameOf(this.world)) {
    this.dialogueContainer?.destroy(true);
    this.dialogueActive = true;

    const panelWidth = CANVAS_W - 40;
    const top = 16;
    const bottomMargin = 16;
    const container = this.add.container(0, 0).setDepth(100);
    this.dialogueContainer = container;

    // Capped like BattleScene.drawMoveMenu's own chromeScale/headerScale --
    // the Settings panel's 2x "Large" preset would otherwise make this
    // panel's multi-paragraph prose far taller than the fixed CANVAS_H, the
    // same fixed-budget problem that cap already solves for the move menu's
    // title/legend.
    const scale = Math.min(fontScale(this), 1.5);

    let y = top;
    const title = this.add
      .text(CANVAS_W / 2, y, name, {
        fontSize: `${Math.round(15 * scale)}px`,
        color: '#ffffff',
        fontStyle: 'bold',
        align: 'center',
        wordWrap: { width: panelWidth - 60 },
      })
      .setOrigin(0.5, 0);
    container.add(title);
    y += title.height + 8;

    // The chapter's picture (art/storyPlates), a fixed block between the
    // title and the text. A screen that continues the same chapter keeps it.
    const plate = makeStoryPlate(this, plateId);
    if (plate) {
      plate.setPosition(Math.round(CANVAS_W / 2 - STORY_PLATE_W / 2), Math.round(y));
      container.add(plate);
      y += STORY_PLATE_H + 10;
    }

    // Built before the body so the fit budget below can use the button's
    // real measured height. Its label and handler both depend on how much
    // of the list actually fits, so they're filled in once that's known --
    // the two labels are single-line at the same size, so setting the text
    // afterwards can't change the height already budgeted against.
    // fontSizePxOverride is capped the same way the body text is, otherwise
    // the button falls through to addDialogueButtonAt's own uncapped
    // default and eats into the margin the cap exists to protect.
    let onContinue = () => {};
    const btn = this.addDialogueButtonAt(
      container,
      CANVAS_W / 2,
      0,
      lastLabel,
      () => {
        if (!inPressGrace()) onContinue();
      },
      180,
      `${Math.round(13 * scale)}px`
    );

    makePrimary(btn);

    const text = this.add
      .text(CANVAS_W / 2, y, '', {
        fontSize: `${Math.round(11 * scale)}px`,
        color: '#e6d9ff',
        align: 'center',
        wordWrap: { width: panelWidth - 60 },
        lineSpacing: 3,
      })
      .setOrigin(0.5, 0);
    container.add(text);

    const rest = fitProseToBudget(text, paragraphs, CANVAS_H - bottomMargin - (12 + btn.height + 12) - y);
    y += text.height + 12;

    btn.setY(y);
    if (rest.length) {
      btn.setText(NEXT_LABEL);
      onContinue = () => this.renderWorldLorePage(rest, lastLabel, onDone, plateId, name);
    } else {
      onContinue = onDone;
    }
    y += btn.height + 12;

    const frameTop = top - PANEL_TITLE_PAD;
    const panelHeight = y - frameTop;
    const panel = addPanelFrame(this, CANVAS_W / 2, frameTop + panelHeight / 2, panelWidth, panelHeight, MENU_BORDER);
    container.addAt(panel, 0);
    // The next page's button stands about where this one's does, and the last
    // one's marks the whole history as read.
    armPressGrace();
    spaceForOnlyButton(this, container);
  }

  // Decoherence-arc flavor told once per world and save (hasSeenStoryBeat),
  // between beating that world's rival and actually stepping into the next one:
  // over the fade of the pass being crossed, or, for a player who left by the
  // Lab instead, on the next world's first entry (create()). It is the connective
  // tissue DESIGN.md's plot hook otherwise only surfaces at the very start
  // (the tutorial's first page) and the very end (showFinalePanel). Falls
  // straight through to `onDone` if the beat was told already or a world has no
  // STORY_BEATS entry, so a missing beat is never a dead end, and the same way,
  // marked as told, when the Settings station's Story Screens row is off.
  private showStoryBeat(completedWorld: number, onDone: () => void) {
    const line = storyBeatFor(completedWorld, storyLength(this.game.registry));
    if (!line || hasSeenStoryBeat(this.game.registry, completedWorld)) {
      onDone();
      return;
    }
    const told = () => {
      markStoryBeatSeen(this.game.registry, completedWorld);
      persistFromRegistry(this.game.registry);
    };
    if (!storyScreensEnabled(this.game.registry)) {
      told();
      onDone();
      return;
    }

    this.dialogueActive = true;
    const container = this.add.container(0, 0).setDepth(100);
    this.dialogueContainer = container;

    // Capped the same way renderWorldLorePage caps its own prose -- these
    // beats wrap to several more lines at the Settings panel's 2x "Large"
    // preset than at the default, so the panel is sized to the text rather
    // than the text being trusted to fit a fixed box.
    const scale = Math.min(fontScale(this), 1.5);
    // The release's picture (art/storyPlates) heads the beat, the same one
    // its chapter carries at the Story station. With it the panel is tall
    // enough to be centred on the canvas itself.
    const plate = makeStoryPlate(this, `${completedWorld}-release`);
    const centerY = plate ? CANVAS_H / 2 : 260;
    const padding = plate ? 20 : 30;
    const plateBlock = plate ? STORY_PLATE_H + 12 : 0;
    if (plate) container.add(plate);

    const text = this.add
      .text(CANVAS_W / 2, 0, line, {
        fontSize: `${Math.round(13 * scale)}px`,
        color: '#e6d9ff',
        align: 'center',
        wordWrap: { width: 500 },
      })
      .setOrigin(0.5, 0);
    container.add(text);

    const btn = this.addDialogueButtonAt(
      container,
      CANVAS_W / 2,
      0,
      'Onward',
      () => {
        if (inPressGrace()) return;
        told();
        this.closeDialogue();
        onDone();
      },
      200,
      `${Math.round(13 * scale)}px`
    );
    makePrimary(btn);

    // The beat keeps its size unless the panel would leave the canvas with
    // the picture on it; only then does it give up font size (ui/text.ts).
    fitProseToBudget(text, [line], CANVAS_H - 32 - (padding + plateBlock + 18 + btn.height + padding));
    const panelHeight = padding + plateBlock + text.height + 18 + btn.height + padding;
    const top = Math.max(16, Math.round(centerY - panelHeight / 2));
    plate?.setPosition(Math.round(CANVAS_W / 2 - STORY_PLATE_W / 2), top + padding);
    text.setY(top + padding + plateBlock);
    btn.setY(top + padding + plateBlock + text.height + 18);

    const panel = addPanelFrame(this, CANVAS_W / 2, top + panelHeight / 2, 560, panelHeight, MENU_BORDER);
    container.addAt(panel, 0);
    armPressGrace();
    spaceForOnlyButton(this, container);
  }

  // What the map at the end of the last world opens once its rival is beaten -- a
  // real ending rather than a dead crossing into a world that doesn't exist,
  // and the standing answer to "study the map", so it opens on every press
  // beside it. Its text (data/story.ts's FINALE_BODY) speaks from there: the
  // map is how the Adapted saw the worlds it trained on, and what it kept is a record, which holds only what was
  // measured. It stands over the map (scenes/panels/mapBand.ts), which stays in view.
  //
  // Once all ten rivals have fallen in a later epoch the same panel carries
  // that epoch's after-story instead (data/story.ts's AFTER_STORY), also
  // while a rival that was stood up again holds its pass: the
  // ending was read at this map an epoch ago, and what is new is what
  // answers from the dark behind it.
  //
  // The large button leads to the map's own page (scenes/panels/overlook.ts), and says so
  // when the next epoch can be begun there or is open. Farewell leaves the player standing at the map.
  // The way to the Lab is the one every world has (Enter, or the Lab hint).
  private showFinalePanel() {
    const { registry } = this.game;
    const epoch = getEpoch(registry);
    const after = epoch >= 2 && wasEpochCleared(registry, epoch) ? afterStoryFor(epoch as 2 | 3, storyLength(registry)) : null;
    showMapBand(this, {
      title: after?.title ?? FINALE_TITLE,
      body: after?.body ?? finaleBodyFor(storyLength(registry)),
      plate: after ? `after${epoch}` : 'ending',
      buttons: [
        { label: canBeginNextEpoch(registry) || epoch < getEpochUnlocked(registry) ? say('On to Epoch {n}', { n: epoch + 1 }) : 'Study the map', onClick: () => showOverlookPanel(this) },
        { label: 'Farewell', onClick: () => this.closeDialogue() },
      ],
    });
  }

  // The "beat the world's rival crystal" gate DESIGN.md's world table lists
  // per world -- triggered by the confirm keypress at the pass mouth rather
  // than automatically on reaching it, so the player can prepare with the
  // mid-corridor guardian first. Same in-map dialogue pattern as a wild encounter.
  // The last page has "Not yet" beside "Battle!", since a lost fight here costs double:
  // it closes the panel, and the pass stays shut.
  private showRivalEncounter() {
    const rival = this.getWorldRival();
    // Safety net for a world with no WORLD_RIVALS entry yet -- no world has
    // one, but a gate that cannot open would strand the player behind it.
    if (!rival) return;

    // RIVAL_TAUNTS (data/worldLore.ts) gives most worlds a two-part taunt --
    // a narration+dialogue line, then a second that raises the stakes --
    // chained as two pages the same destroy-and-rebuild way showWorldLore
    // chains its own two pages above. A world with no entry yet (a future/
    // unbuilt world) falls back to a single generic line so it's never a
    // dead end.
    // Story Screens off: straight into the fight, as the press on the prompt that
    // names the golem asked for. The story log unmasks this world's chapter on the win itself.
    if (!storyScreensEnabled(this.game.registry)) {
      this.startBattle(rival, 1, true);
      return;
    }

    const extended = this.quantum ? edition() : null;
    if (extended) {
      const { epoch } = this.game.registry.get('ultraquantum') as UltraquantumProgress;
      const line = extended.golemLine(this.world, epoch);
      extended.markTold(this.game.registry, extended.golemTold(this.world, epoch));
      extended.paintWhirlAhead(this, rival.color, () => this.dialogueActive);
      this.renderRivalTauntPage(rival, `"${tr(line)}"`, 'Battle!', () => this.startBattle(rival, 1, true));
      this.readyFight();
      return;
    }

    const taunt = rivalTauntFor(this.world, storyLength(this.game.registry));
    if (taunt && this.world === FINAL_WORLD) {
      // The Adapted says the rest in the arena, where the talk becomes the fight.
      this.renderRivalTauntPage(rival, taunt.part1, STEP_CLOSER, () => {
        const met = !!this.game.registry.get('adaptedMet');
        this.game.registry.set('adaptedMet', true);
        this.startBattle(rival, 1, true, false, undefined, met ? ADAPTED_AGAIN : ADAPTED_MEETING);
      });
    } else if (taunt) {
      this.renderRivalTauntPage(rival, taunt.part1, NEXT_LABEL, () =>
        this.renderRivalTauntPage(rival, taunt.part2, 'Battle!', () => this.startBattle(rival, 1, true))
      );
    } else {
      this.renderRivalTauntPage(
        rival,
        say('{name} blocks the path onward. "You don\'t get past me that easily."', { name: rival.name }),
        'Battle!',
        () => this.startBattle(rival, 1, true)
      );
    }
    this.readyFight();
  }

  private renderRivalTauntPage(rival: Material, line: string, buttonLabel: string, onButton: () => void) {
    // Paging between taunts replaces a panel holding the boss golem, whose
    // pool pulses on a `repeat: -1` tween hung inside its container
    // (art/boss.ts) -- same deep kill before teardown as everywhere else.
    if (this.dialogueContainer) killTweensDeep(this, this.dialogueContainer);
    this.dialogueContainer?.destroy(true);
    this.dialogueActive = true;

    const panelWidth = 600;
    const top = 20;
    const container = this.add.container(0, 0).setDepth(100);
    this.dialogueContainer = container;

    const scale = Math.min(fontScale(this), 1.5);

    // Everything on this page is measured before anything is placed, because
    // the button is the one element that must never leave the canvas: this
    // dialogue is the only way into a rival fight, so a button pushed past
    // CANVAS_H doesn't just look wrong, it strands the player at the pass
    // with no way onward. The order is button, then taunt, then the golem
    // last with whatever height the other two didn't need -- the reverse of
    // the reading order, and deliberately so, since the golem is the only
    // one of the three that can give ground without costing the player
    // anything.
    //
    // fontSizePxOverride matches the taunt's own cap below; addDialogueButton
    // has no override parameter, so this goes through addDialogueButtonAt.
    const last = buttonLabel === 'Battle!' || buttonLabel === STEP_CLOSER;
    const button = (x: number, label: string, press: () => void) =>
      this.addDialogueButtonAt(container, CANVAS_W / 2 + x, 0, label, () => !inPressGrace() && press(), 230, `${Math.round(13 * scale)}px`);
    const btn = makePrimary(button(last ? -90 : 0, buttonLabel, onButton));
    const notYet = last ? button(90, 'Not yet', () => this.closeDialogue()) : undefined;

    // The taunt shrinks only against the budget left once the golem is at its
    // smallest, so a long taunt (worlds 9/10) costs reading size only after
    // the golem has already given up everything it can.
    const text = this.add
      .text(CANVAS_W / 2, 0, line, {
        fontSize: `${Math.round(12 * scale)}px`,
        fontStyle: 'italic',
        color: '#ffb3b3',
        align: 'center',
        wordWrap: { width: panelWidth - 80 },
      })
      .setOrigin(0.5, 0);
    container.add(text);
    const chrome = top + HEAD_ROOM + CRYSTAL_TO_TEXT + TEXT_TO_BUTTON + btn.height + BELOW_BUTTON + BOTTOM_MARGIN;
    // A single-element list: this page has nowhere to continue to, so
    // fitProseToBudget shrinks rather than paginating (ui/text.ts).
    fitProseToBudget(text, [line], CANVAS_H - chrome - MIN_BOSS_SIZE * BOSS_SILHOUETTE_HEIGHT);

    // Same makeBossCrystal golem spawnBossSprite renders standing at the goal
    // tile (and BattleScene renders as the opponent once the fight starts) --
    // the rival shouldn't revert to an ordinary plain-crystal look just
    // because this pre-fight taunt dialogue is up. Redrawn on every page
    // (rather than kept across the destroy-and-rebuild) so it's on screen
    // for both parts of the taunt, not just the first.
    //
    // Its size is what the page has left rather than the fixed
    // BOSS_CRYSTAL_SIZE, which is sized for the pass aperture out in the
    // world (see its own definition) and is far taller than a dialogue panel
    // sharing the canvas with prose and a button can afford. A short taunt at
    // a small text preset leaves enough room that the clamp lands back on the
    // full BOSS_CRYSTAL_SIZE, so the common case is the golem at full height.
    const crystalSize = Phaser.Math.Clamp(
      (CANVAS_H - chrome - text.height) / BOSS_SILHOUETTE_HEIGHT,
      MIN_BOSS_SIZE,
      BOSS_CRYSTAL_SIZE
    );

    let y = top;
    // The golem's silhouette is taller than it is wide and asymmetric about
    // its own center (art/boss.ts's BOSS_SILHOUETTE_TOP/BOTTOM), so both the
    // headroom above it and the gap to the taunt text below come off those
    // two extents rather than a bare size -- the head clears the panel's top
    // border, and the contact shadow under its feet clears the first line of
    // text.
    const crystalY = y + crystalSize * BOSS_SILHOUETTE_TOP + HEAD_ROOM;
    const crystal = makeBossCrystal(this, crystalSize, rival.color, rival.variant, { learned: this.world === 10 ? getPlayerMaterial(this.game.registry).color : undefined, light: this.golemLight(rival) });
    crystal.setPosition(CANVAS_W / 2, crystalY);
    container.add(crystal);
    y = crystalY + crystalSize * BOSS_SILHOUETTE_BOTTOM + CRYSTAL_TO_TEXT;

    text.setY(y);
    y += text.height + TEXT_TO_BUTTON;

    btn.setY(y);
    notYet?.setY(y);
    y += btn.height;
    y += BELOW_BUTTON;

    const panelHeight = y - top;
    const panel = addPanelFrame(this, CANVAS_W / 2, top + panelHeight / 2, panelWidth, panelHeight, 0xff6666);
    container.addAt(panel, 0);
    // "Battle!" stands where the first page's "Next" does.
    armPressGrace();
    spaceForOnlyButton(this, container);
  }

  // A guardian panel only ever needs a way to close. Leaving a world is a
  // thing the player walks to and presses at (confirmGate), never a button
  // inside a shop, so no guardian's panel carries one.
  renderFarewellFooter(container: Phaser.GameObjects.Container, footerY: number): number {
    const btn = this.addDialogueButtonAt(container, CANVAS_W / 2, footerY, 'Farewell', () => this.closeDialogue(), 260);
    return footerY + btn.height;
  }

  // Two-button variant for a guardian panel with a pending two-step pick
  // (Majorana's first-crystal choice, Anderson's dope-in choice) --
  // `cancelLabel`'s handler backs out of just the pending pick, Farewell
  // backs out of the whole panel, side by side in one row rather than
  // stacking two
  // separate footer rows.
  renderCancelFarewellFooter(
    container: Phaser.GameObjects.Container,
    footerY: number,
    cancelLabel: string,
    onCancel: () => void
  ): number {
    const a = this.addDialogueButtonAt(container, CANVAS_W / 2 - 118, footerY, cancelLabel, () => { if (!inPressGrace()) onCancel(); }, 210);
    const b = this.addDialogueButtonAt(container, CANVAS_W / 2 + 118, footerY, 'Farewell', () => { if (!inPressGrace()) this.closeDialogue(); }, 210);
    return footerY + Math.max(a.height, b.height);
  }

  advanceToWorld(world: number, enterFrom: 'start' | 'goal' | 'lab' = 'start') {
    this.closeDialogue();
    this.leaveTo('Overworld', { world, regenerate: true, enterFrom });
  }

  // Backward counterpart to crossPass/advanceToWorld -- World 1's backward
  // exit leads to the Lab (there is no World 0 overworld map to land on),
  // every other world's to World N-1, landing the player at that world's own
  // goalTile with reachedGoal already true (advanceToWorld's `enterFrom:
  // 'goal'`) rather than its startTile, so stepping back reads as walking in
  // from the far end, not re-walking the whole corridor. No confirm panel:
  // the keypress at the pass mouth is itself the confirmation, and arriving
  // at the mouth alone does nothing.
  private returnToPreviousWorld() {
    this.closeDialogue();
    if (this.world === 1) {
      this.returnToHub();
      return;
    }
    this.advanceToWorld(this.world - 1, 'goal');
  }

  getUnlockedMoves(): string[] {
    return (this.game.registry.get('unlockedMoves') as string[]) ?? [...PLAYER_MATERIAL.moves];
  }

  getVisitedWorlds(): number[] {
    return (this.game.registry.get('visitedWorlds') as number[]) ?? [];
  }

  // Records the current world as visited the moment this scene is created
  // in it -- distinct from `rivalDefeated`, since Bloch's teleport should
  // offer anywhere the player has set foot, not just worlds they've beaten.
  private recordVisit() {
    const visited = this.getVisitedWorlds();
    if (visited.includes(this.world)) return;
    this.game.registry.set('visitedWorlds', [...visited, this.world]);
    persistFromRegistry(this.game.registry);
  }

  getDefeatedMaterials(): DiscoveredMaterial[] {
    return (this.game.registry.get('defeatedMaterials') as DiscoveredMaterial[]) ?? [];
  }

  // Shared pager for candidate-crystal lists (Dresselhaus's transmute list,
  // Majorana's two combine-pick steps, Anderson's host list, Bloch's
  // destination list) -- Superposition Mode's candidate pool (or, for
  // Bloch, every world pre-marked visited) is far bigger than one panel can
  // show at once, so this renders one page of buttons plus Prev/Next
  // controls when there's more than a page's worth. `page`/`onPageChange`
  // are the caller's own page field and setter (each panel keeps its own
  // independent page number), and `onPageChange` is expected to rebuild the
  // whole panel in place (same "destroy container, re-call showXPanel"
  // pattern every other in-panel action already uses).
  //
  // `maxPerPage` is a ceiling, not the actual row count: row height (and
  // therefore how many rows actually fit before the panel runs off the
  // canvas) grows with the Settings panel's own text-size preset
  // (ui/text.ts's fontScale) -- the *default* preset is already 1.5x, not
  // 1x, and a fixed 4-row page overflowed the canvas at that default once
  // Bloch's destination list started routinely hitting 9 entries
  // (Superposition Mode pre-seeding every world as visited). Row height
  // also isn't uniform across a page: a long, multi-word candidate label (a
  // crystal name like "Rhombohedral Pentalayer Graphene/hBN Moiré", or a
  // guardian-shop label with a cost suffix) can word-wrap to two lines at a
  // large text-size preset while a short one stays on one, so a fixed
  // per-row estimate can under-count how much vertical space a page
  // actually needs once it holds a realistic mix of long and short labels.
  // This measures every candidate's own label height for real (off-canvas,
  // destroyed immediately after) and packs each page until the next label
  // wouldn't fit -- reserving space above the caller's own trailing content
  // (its Farewell/Close button, and for Majorana's/Anderson's second step,
  // an extra "Never mind" cancel row above that) the same way a uniform
  // estimate did, but sizing each row from its actual rendered height
  // rather than a single short sample string. Packing runs twice: once
  // without reserving room for this function's own Prev/Next-and-page-label
  // row (a single shared row, not two stacked ones -- see below), and if
  // every item already fits on that one page, that's the real answer -- no
  // point reserving space for controls that will never actually render.
  // Only when the whole list doesn't fit on one page does a second pass
  // reserve that row's height too, since now it genuinely will show. This
  // matters most for a guardian whose avatar/intro text already leaves
  // little slack at the largest text-size preset (Majorana, Anderson): a
  // short candidate list that would fit together on one page must not be
  // needlessly split into two by a reservation for controls it doesn't
  // need. Verified via headless-Chromium bounds checks at every font-scale
  // preset, see DEVELOPMENT.md's "Verifying UI changes" section.
  renderPagedButtons<T extends { name: string }>(
    container: Phaser.GameObjects.Container,
    y: number,
    items: T[],
    page: number,
    maxPerPage: number,
    labelFor: (item: T) => string,
    onPick: (item: T) => void,
    onPageChange: (page: number) => void,
    isDim?: (item: T) => boolean
  ): number {
    const sample = this.add.text(-1000, -1000, 'Sample', { fontSize: fontPx(this, 13), padding: { x: 10, y: 5 } });
    const rowH = fingerHeight(sample.height) + 6;
    sample.destroy();
    const reservedTail = rowH * 2; // caller's own footer button + margin below this function's return
    const reservedControls = rowH; // this function's own Prev/Next-and-page-label row (a single shared row, see below), reserved only once a second pass confirms it's actually needed

    // addDialogueButton's own default wrap width (480) -- matched here so
    // this measurement wraps exactly the way the real button below will.
    const measureRowHeight = (label: string) => {
      const t = this.add.text(-2000, -2000, label, {
        fontSize: fontPx(this, 13),
        padding: { x: 10, y: 5 },
        align: 'center',
        wordWrap: { width: 480 },
      });
      const h = fingerHeight(t.height) + 6;
      t.destroy();
      return h;
    };
    const rowHeights = items.map((item) => measureRowHeight(labelFor(item)));
    const pack = (available: number): T[][] => {
      const result: T[][] = [];
      let current: T[] = [];
      let used = 0;
      items.forEach((item, i) => {
        const h = rowHeights[i];
        if (current.length > 0 && (current.length >= maxPerPage || used + h > available)) {
          result.push(current);
          current = [];
          used = 0;
        }
        current.push(item);
        used += h;
      });
      result.push(current); // always at least one page, even for a short/empty list
      return result;
    };
    const withoutControls = pack(CANVAS_H - y - reservedTail);
    const pages = withoutControls.length <= 1 ? withoutControls : pack(CANVAS_H - y - reservedTail - reservedControls);

    const totalPages = pages.length;
    const clampedPage = Phaser.Math.Clamp(page, 0, totalPages - 1);
    const pageItems = pages[clampedPage];
    pageItems.forEach((item) => {
      const btn = this.addDialogueButton(container, y, labelFor(item), () => onPick(item));
      if (isDim?.(item)) btn.setAlpha(0.5);
      y += btn.height + 6;
    });
    if (totalPages > 1) {
      // Prev/Next and the "Page N/M" label share one row (rather than a
      // button row followed by a separate label row below it) -- this
      // alone reclaims a full row's height plus its trailing gap on every
      // paginated list, real margin a two-row layout was spending on
      // chrome rather than actual content, which matters most for a
      // guardian whose avatar/intro text already leaves little slack
      // before the canvas bottom at the largest text-size preset.
      const prev = this.addDialogueButtonAt(
        container,
        CANVAS_W / 2 - 170,
        y,
        PREV_LABEL,
        () => {
          if (clampedPage > 0) onPageChange(clampedPage - 1);
        },
        TURN_LABEL_W
      );
      if (clampedPage === 0) prev.setAlpha(0.35);
      const next = this.addDialogueButtonAt(
        container,
        CANVAS_W / 2 + 170,
        y,
        NEXT_LABEL,
        () => {
          if (clampedPage < totalPages - 1) onPageChange(clampedPage + 1);
        },
        TURN_LABEL_W
      );
      if (clampedPage === totalPages - 1) next.setAlpha(0.35);
      const controlsRowH = Math.max(prev.height, next.height);
      const pageLabel = this.add
        .text(CANVAS_W / 2, y, say('Page {n}/{of}', { n: clampedPage + 1, of: totalPages }), { fontSize: fontPx(this, 11), color: REFERENCE_BLUE_GREY_HEX })
        .setOrigin(0.5, 0);
      pageLabel.setY(y + (controlsRowH - pageLabel.height) / 2);
      container.add(pageLabel);
      y += controlsRowH + 6;
    }
    return y;
  }

  // Sets the player's current crystal form to `material` and persists it --
  // shared by Dresselhaus's ordinary transmutation (transmuteInto, looks the
  // form up by name in WORLD_CRYSTALS) and Majorana's hybrid panel
  // (becomeHybrid, whose synthesized Material was never in WORLD_CRYSTALS to
  // look up by name in the first place). Doesn't heal -- HP is never
  // intrinsic to a crystal form at all (`data/balance.ts`'s `wildHpForWorld`,
  // driven purely by the player's current world), so transmuting/fusing only
  // ever clamps HP down if it's above that world's own cap, same as it
  // always has.
  applyPlayerForm(material: Material) {
    this.game.registry.set('playerForm', material);
    const worldMaxHp = wildHpForWorld(this.world);
    const clampedHp = Math.min((this.game.registry.get('playerHp') as number) ?? worldMaxHp, worldMaxHp);
    this.game.registry.set('playerHp', clampedHp);
    persistFromRegistry(this.game.registry);

    this.playerMaterial = material;
    this.refreshPlayerCrystal();

    // World 10's map shape is dispatched by the player's own material type
    // (world/generators/world10.ts) -- transmuting (Dresselhaus) or fusing
    // (Majorana) while standing there needs the map regenerated immediately
    // to reflect the new form, via the same regenerate-map path the Hub
    // door/Bloch's teleport/the world doors already use. Anderson's dope
    // never calls applyPlayerForm (it only unlocks a move and swaps the
    // doped-in impurity, leaving playerForm/type untouched -- see
    // CODEMAP.md); it calls refreshPlayerCrystal directly instead, so it
    // has no map shape to trigger here.
    if (this.world === 10) {
      this.advanceToWorld(10, 'start');
    }
  }

  // What lies on the ground under the player's crystal: its shadow, and round it
  // the halos of the active passives (art/passiveHalos.ts), the ones it wears in
  // battle. With halos the whole is one still image, so a frame pays no more for
  // them than for the shadow alone.
  private drawPlayerGround() {
    const ground = this.playerGround;
    ground.removeAll(true);
    const shadow = { rx: 17, ry: 5.5, alpha: 0.28 };
    const ids = allActivePassiveIds(this.game.registry);
    if (ids.length > 0) addPassiveHalos(this, ground, 0, PLAYER_FOOT, ids, PLAYER_HALO.rx, PLAYER_HALO.ry, { still: true, shadow });
    else ground.add(this.add.ellipse(0, PLAYER_FOOT, 2 * shadow.rx, 2 * shadow.ry, 0x000000, shadow.alpha));
  }

  // Rebuilds the overworld avatar from whatever the player's form, doped-in
  // impurity and active passives currently are. Called by applyPlayerForm (a new
  // form), by Anderson's dope (a new impurity guest on the same body) and by
  // Franklin's panel (a passive made active or set aside) -- the
  // sprite is built once in create(), so anything that changes how the
  // player looks mid-scene has to come back through here.
  refreshPlayerCrystal() {
    killTweensDeep(this, this.playerCrystalGfx);
    this.playerCrystalGfx.destroy();
    this.playerCrystalGfx = makeCrystal(this, PLAYER_CRYSTAL_SIZE, this.playerMaterial.color, this.playerMaterial.variant, {
      seed: this.playerMaterial.name,
      hybrid: this.playerMaterial.hybridParents,
      dopant: getPlayerDopantLook(this.game.registry),
      rim: this.look?.rim ?? this.biome.rim,
    });
    this.player.add(this.playerCrystalGfx);
    this.dressPlayerCrystal();
    this.drawPlayerGround();
    this.buildMirrorGhost();
  }

  // The aura that the Ultraquantum edition gives at its end (ultraquantum/aura.ts).
  private dressPlayerCrystal() {
    edition()?.addFormRings(this, this.playerCrystalGfx, this.game.registry, PLAYER_CRYSTAL_SIZE);
    if (edition()?.wearsAura(this.game.registry)) edition()!.addAura(this, this.playerCrystalGfx, this.playerMaterial.color, PLAYER_CRYSTAL_SIZE);
  }

  // Fallback panel for a guardian left without a bespoke `open` handler
  // (see WORLD_GUARDIANS -- every current guardian sets one, but a future
  // guardian added before its own mechanic is built can leave `open` unset
  // and land here instead): avatar + a topic-tied quote, no shop tabs. Ends
  // in renderFarewellFooter -- every guardian stands mid-corridor, and
  // leaving the world is something the player walks the rest of the way to
  // the pass and presses at.
  // Content laid out top-down first (running `y`), panel sized/inserted
  // behind everything afterward -- same pattern as showSettingsPanel.
  private showGuardianLore(guardian: GuardianDef) {
    this.dialogueActive = true;

    const panelWidth = 600;
    const top = 20;
    const container = this.add.container(0, 0).setDepth(100);
    this.dialogueContainer = container;

    let y = top;

    y = renderGuardianHeader(this, container, {
      y,
      panelWidth,
      avatar: guardian.avatar,
      quote: `"${tr(guardian.quote)}"`,
      trades: false,
    });

    const note = this.add
      .text(CANVAS_W / 2, y, say('{guardian} has nothing to teach you yet. More to come.', { guardian: guardian.shortName }), {
        fontSize: fontPx(this, 11),
        color: REFERENCE_BLUE_GREY_HEX,
        align: 'center',
        wordWrap: { width: 480 },
      })
      .setOrigin(0.5, 0);
    container.add(note);
    y += note.height + 16;

    y = this.renderFarewellFooter(container, y);
    y += 12;

    const panelHeight = y - top;
    const panel = addPanelFrame(this, CANVAS_W / 2, top + panelHeight / 2, panelWidth, panelHeight, MENU_BORDER);
    container.addAt(panel, 0);
  }

  // The middle row every guardian now
  // stands on: reopens their panel when the player is currently standing on
  // the middle row and it's already been reached -- the first time the
  // player arrives there, and again after a battle fought right on that row
  // -- rather than on every battle fought anywhere in the world.
  //
  // `onlyIfUnmet` is for a return from the Lab and for the retries that chase
  // a *missed* introduction (maybeReachMiddle, closeDialogue): the retries
  // fire on every step onto the row and every panel close, so without it an
  // already-introduced guardian's panel would pop open again each time the
  // player crossed their row. A mirage that still holds the road makes its
  // offer once each time the player comes to its row (`challenged`), and after it has
  // fallen the row opens until the chapter of what the real one learned has been read.
  private maybeAutoOpenMiddleDialogue(onlyIfUnmet = false) {
    if (!this.reachedMiddle || this.dialogueActive) return;
    if (this.playerTile.y !== this.midTile.y || this.apart) return;
    const guardian = OverworldScene.WORLD_GUARDIANS[this.world];
    if (!guardian || guardian.tile !== 'middle') return;
    const met = (this.game.registry.get('metGuardians') as string[]) ?? [];
    const owed = this.quantum && !!edition()?.guardianChapter(this.game.registry, this.world);
    if (this.guardianHolds() ? this.challenged : onlyIfUnmet && met.includes(guardian.id) && !owed) return;
    this.openGuardian(guardian);
  }

  private maybeCollectToken(x: number, y: number) {
    const tier = this.tokenTiles[y]?.[x];
    if (!tier) return;

    this.tokenTiles[y][x] = 0;
    const spriteIndex = this.tokenSprites.findIndex((c) => c.x === x && c.y === y);
    if (spriteIndex !== -1) {
      const [sprite] = this.tokenSprites.splice(spriteIndex, 1);
      // Same as a crystal pickup: the token's own sparkle tweens outlive the
      // container, and collecting one never changes scene.
      killTweensDeep(this, sprite.container);
      sprite.container.destroy();
      sprite.label?.destroy();
    }

    playPickupSfx();
    this.qumatessence += tier * this.stakeFactor();
    this.game.registry.set('qumatessence', this.qumatessence);
    setQumatessence(this.tokenText, this.qumatessence);
    persistFromRegistry(this.game.registry);
    this.showTutorialTip('qumatessence');
  }

  // The goal event fires at the pass mouth, the row the throat is entered
  // from, rather than on the throat row itself: the throat is where the
  // rival stands, so while the gate is shut the throat row cannot be walked
  // onto at all, and a goal event waiting there would never fire. Reaching
  // the mouth anywhere along its row counts -- it is a whole row, and the
  // corridor is still wide there.
  private maybeReachGoal(_x: number, y: number) {
    if (this.reachedGoal || y > this.goalTile.y + 1) return;
    this.reachedGoal = true;
    this.saveMapState();
    this.showTutorialTip('goal');
  }

  // The far-edge line belongs to the far edge. It is a caption on a place, so
  // it is shown while the player is standing in that place and not otherwise
  // -- driven by where they are rather than latched on by `reachedGoal`, which
  // is a fact about progress and stays true for the rest of the run. Latching
  // it left the line sitting over the whole world once reached, and over a
  // finished world from the first step back into it.
  //
  // Same "the whole row counts" rule maybeReachGoal uses: the mouth is a row,
  // and the throat beyond it is where the rival stands.
  //
  // Where the open place lies behind the pass the line goes with the first step into
  // the throat, so that the view is free.
  //
  // Hidden while a panel owns the screen, like the pass prompt: the line runs
  // nearly the width of the canvas, wider than any panel, so its two ends
  // would show on either side of one.
  //
  // Where a tall name leaves the line no room above the rival's head (two
  // lines of banner under an epoch label, at the largest text), the name gives
  // way: the pass prompt beside the player says it. updateWorldSprites shows
  // it again on the next frame.
  private updateGoalBanner() {
    const shown = !this.dialogueActive && !this.leaving && !!this.goalTile && this.playerTile.y <= this.goalTile.y + 1 && this.playerTile.y >= this.goalTile.y + (this.endState === 'shut' ? -1 : 1);
    this.goalText?.setVisible(shown);
    const rival = this.bossSprites[0]?.label;
    if (shown && rival && Phaser.Geom.Rectangle.Overlaps(this.goalText.getBounds(), rival.getBounds())) rival.setVisible(false);
  }

  // Same "whole row counts, not a single tile" rule as maybeReachGoal,
  // applied to the guardian's mid-corridor row instead.
  //
  // The introduction is owed until it has actually happened, which is why the
  // auto-open is attempted on every step onto the row rather than only on the
  // step that latches `reachedMiddle`. The tile walked onto can carry a wild
  // or a qumatessence token, and both are handled earlier in the same
  // onComplete (tryMove) and leave a panel up -- `maybeAutoOpenMiddleDialogue`
  // is then a no-op, and `openGuardian` is the only thing in the game that
  // ever writes this guardian into `metGuardians`. Missing it would leave
  // them standing there unmeetable, with no walk-up prompt (guardianAtPlayer
  // needs the same record) and an empty slot in the Lab's gallery.
  private maybeReachMiddle(_x: number, y: number) {
    if (y !== this.midTile.y) {
      this.challenged = false;
      return;
    }
    if (this.apart) return;
    if (!this.reachedMiddle) {
      this.reachedMiddle = true;
      this.saveMapState();
    }
    this.maybeAutoOpenMiddleDialogue(true);
  }
}
