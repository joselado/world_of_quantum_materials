import Phaser from 'phaser';
import { say, tr } from '../i18n';
import { changeScene } from '../ui/sceneChange';
import { addPanelFrame, type PanelFrame } from '../ui/waveFrame';
import { makeMoveIcon } from '../art/moveIcons';
import { PLATE_LABEL_DROP } from '../ui/gameFont';
import { killTweensDeep, makeCrystal, setTweensPausedDeep } from '../art/crystals';
import { makeBossCrystal, paintBossAhead } from '../art/boss';
import { makeModelOfYou } from '../art/modelOfYou';
import { CLOUD_LIFT, HEART_RX, HEART_RY, makeQuantumAdapted, retintQuantumAdapted } from '../art/quantumAdapted';
import { makeQuantumReach } from '../art/quantumReach';
import { addAnswerAura } from '../art/answerAuras';
import { addScreeningAura, removeScreeningAura } from '../art/screeningAuras';
import { getBiome } from '../art/biomes';
import type { Steps } from '../art/steps';
import { ARENA_HORIZON_Y, addArenaLand, aside, goesOn, landBeside, outOfView, somePlace } from './battle/arenaLand';
import type { ArenaGround } from './battle/arenaLand';
import type { ArenaPlace } from './battle/arenaLand';
import { arenaZoom } from './battle/arenaZoom';
import { STARS_FROM_WORLD, drawStarNetwork } from '../art/stars';
import { effectStyle, playAttackEffect, followAnchor, ANALYTIC_SHAPES, ULTIMATE_SHAPES, type EffectAnchor } from '../art/attackEffects';
import { isArena, markArena } from '../art/attackFx';
import { bakeLayers } from '../art/bake';
import { addPaintedTexture } from '../art/paintedTexture';
import { paintSky, skyEnd } from '../art/skyPainting';
import { addFrameShade, addPainting } from './overworld/farLand';
import type { UltimateStage } from '../art/attackUltimates';
import { addPassiveHalos } from '../art/passiveHalos';
import { fontPx, fontScale, measureOnly, TURN_BACK, TURN_ON } from '../ui/text';
import { forFinger, TAP } from '../ui/touch';
import { KeyLight, mayGiveNothing } from '../ui/keyLight';
import { onKeyPress } from '../ui/keys';
import { armPressGrace, inPressGrace, SCENE_GRACE_MS } from '../ui/pressGrace';
import { installFullscreenKey } from '../ui/fullscreen';
import { hasMath, makeQuestionText, makeFormulaButton } from '../ui/mathtext';
import { MENU_BORDER, HUD_PLATE, GOLD_ACCENT, GOLD_ACCENT_HEX, REFERENCE_BLUE_GREY, REFERENCE_BLUE_GREY_HEX, STORY_LAVENDER_HEX, ON_BUTTON, PLATE_BUTTON } from '../ui/theme';
import {
  MOVES,
  canHost,
  getPlayerMaterial,
  getPlayerDopantLook,
  getPlayerStats,
  getBattleMoves,
  getTunedMoveClass,
  moveDisplayName,
  effectiveMovePower,
  getMoveLevel,
  enemyStatsForWorld,
  ANALYTIC_MOVE_IDS,
  ULTIMATE_MOVE_IDS,
  RIVAL_ANALYTIC_IDS,
  RIVAL_ULTIMATE_IDS,
  KONDO_MOVE_IDS,
  SCREENING_CHANNELS,
  KONDO_MOVE_BY_CLOUD,
  KONDO_CLOUD_BY_MOVE,
  isScreeningChannel,
  typesHosting,
  allCrystals,
  qumatexEntries,
  EDITION_CRYSTALS,
  compatibleMoves,
  ORDINARY_MOVE_IDS,
  GOLEM_MOVE_IDS,
  withWholeMoves,
  quasiparticleLabel,
  moveShapeName,
} from '../data/materials';
import {
  battleStakeForWorld,
  resolveHitDamage,
  MISMATCH_MULTIPLIER,
  MOVE_LEVEL_MULTIPLIERS,
  PHONON_ONLY_STAT_CEILING,
  FRACTIONAL_GUARD_DAMAGE_MULT,
  ANYON_ECHO_FRACTION,
  ANYON_ECHO_CRIT_MULTIPLIER,
  EDGE_CURRENT_MISMATCH_MULT,
  LAST_SCATTERING_MIN_HP,
  HYBRID_AURA_ATTACK_MULT,
  HYBRID_AURA_DAMAGE_MULT,
  FULL_REFLECTION_CHANCE,
  STATUS_DURATION,
  SCREEN_REDUCTION_BY_LEVEL,
  restoringHealFraction,
  anomalousPull,
  pullToward,
  wildHpForWorld,
  rivalHpForWorld,
  finaleStageHp,
  rollEncounterFactor,
  MAX_STAT,
  MAX_MULTI_HIT,
  DIFFICULTY_MULTIPLIERS,
  superpositionEnemyStats,
  clampEpoch,
  epochStatMultiplier,
  rivalsThrowAnalytic,
  rivalAnalyticChance,
  QUANTUM_ULTIMATE_EPOCH,
  QUANTUM_ULTIMATE_CHANCE,
  ANALYTIC_CORRECT_MULTIPLIER,
  ANALYTIC_WRONG_MULTIPLIER,
  DEFAULT_EPOCH,
} from '../data/balance';
import type { Epoch } from '../data/balance';
import { everVisitedWorlds } from '../data/epochs';
import type { KondoCloud, ScreeningChannel } from '../data/materials';
import { isHandheldDevice, DEFAULT_DIFFICULTY_TIER, fingerWalks, storyLength, storyScreensEnabled } from '../data/settings';
import { FINALE_STAGES, finaleStageFor, finaleVictoryLineFor, finaleDefeatLineFor, type Meeting } from '../data/story';
import { playMeeting } from './battle/meeting';
import { hasStoryPlate, makeStoryPlate, STORY_PLATE_W, STORY_PLATE_H } from '../art/storyPlates';
import type { DifficultyTier } from '../data/settings';
import { victoryLine, golemVictoryLine, defeatLine, DEFEAT_LESSON } from '../data/greetings';
import { PASSIVES, allActivePassiveIds, builtInPassiveIds } from '../data/passives';
import { materialBlurbFor } from '../data/materialdex';
import { ANALYTIC_QUESTIONS, ULTIMATE_QUESTIONS, getQuestion } from '../data/quiz';
import { persistFromRegistry } from '../data/save';
import { edition, type UltraquantumProgress, type WorldLight } from '../data/edition';
import type { UltraquantumBattle, WorldLook } from '../ultraquantum';
import type { DiscoveredMaterial } from '../data/save';
import type { Material, Move, MoveClass, Stats } from '../data/types';
import { music } from '../audio/music';
import { playAnswerSfx, playDefeatSfx, playVictorySfx } from '../audio/sfx';
import {
  FIELD_W,
  FIELD_H,
  BOTTOM_RAIL,
  PLAYER_POS,
  OPPONENT_POS,
  BOSS_OPPONENT_POS,
  PLAYER_CRYSTAL_SIZE,
  WILD_CRYSTAL_SIZE,
  BOSS_CRYSTAL_SIZE,
  BOSS_GROUND_LIFT,
  SHADOW_DROP,
  PLAYER_HEAD_RISE,
  WILD_HEAD_RISE,
  BOSS_HEAD_RISE,
  BOSS_FOOT_DROP,
  MODEL_HEAD_RISE,
  MODEL_FOOT_DROP,
  SMOKE_HEAD_RISE,
  SMOKE_FOOT_DROP,
  MENU_WIDTH,
  MENU_X,
  MENU_BOTTOM,
  MENU_MIN_TOP,
  TURN_PREVIEW_LENGTH,
  turnPreviewBottom,
  LOG_X,
  LOG_Y,
  LOG_MIN_TOP,
  BOSS_BAR_LEFT,
  LOG_WRAP_WIDTH,
  STATUS_PILL_COLOR,
  drawNameplate,
  drawBossBar,
  drawTurnPreview,
  type Nameplate,
  type OpponentIcon,
} from './battle/hud';
import { addScrim } from './panels/scrim';
import { showRightAnswer } from './panels/rightAnswer';
import { DISPLAY_FONT_FAMILY, GAME_FONT_FAMILY } from '../ui/gameFont';
import { addQumatessenceIcon } from '../ui/qumatessence';

// The arena is painted this far past the field on every side, so a camera
// pulled back for an Ultimate (pullBack, ARENA_ZOOM_OUT) looks at painted
// sky, surround and floor rather than the canvas edge: at ARENA_ZOOM_OUT
// the camera sees FIELD_W / ARENA_ZOOM_OUT by FIELD_H / ARENA_ZOOM_OUT of
// the world (1186 x 667 -- 166 past each side, 93 above and below).
const OVERSCAN_X = 190;
const OVERSCAN_Y = 110;
const ARENA_ZOOM_OUT = 0.72;
// The zoom at which the painted overscan still just covers the viewport:
// nothing may hold the camera further out than this, or the canvas edge
// shows past the arena.
const ARENA_ZOOM_FLOOR = FIELD_W / (FIELD_W + OVERSCAN_X * 2);
// World 10's third finale stage holds the arena pulled back to this zoom for
// the whole stage (standFinaleForm -> settleArenaZoom): The Quantum Adapted
// is built at QUANTUM_SIZE_SCALE times the golem's size, a cloud that fills
// the field's upper right, and the pull-back is what keeps it and the
// player's own crystal in one frame with the player small beneath it. Sits
// just above ARENA_ZOOM_FLOOR, so an Ultimate cast in that stage pulls back
// no further than the floor (pullBack clamps to it).
const QUANTUM_ARENA_ZOOM = 0.7;
const QUANTUM_SIZE_SCALE = 3;
const QUANTUM_SETTLE_MS = 900;
// The texture the painted-once arena is baked into at the start of every
// battle (drawBackground).
const BACKDROP_TEXTURE = 'battle-backdrop';
// The painted arena's horizontal extent.
const ARENA_X0 = -OVERSCAN_X;
// How far under the turn-order row's bottom edge, in screen pixels, a meteor's
// first point of light stands (ultimateStage).
const ULTIMATE_FAR_CLEARANCE = 4;
const ARENA_W = FIELD_W + OVERSCAN_X * 2;
// The sky painted over it, which the star network covers.
const ARENA_SKY = { x0: ARENA_X0, x1: ARENA_X0 + ARENA_W, top: -OVERSCAN_Y };
// How long the camera takes to pull back at an Ultimate's cast, and to ease
// back in from its strike.
const ULTIMATE_PULL_BACK_MS = 1200;
const ULTIMATE_PULL_IN_MS = 900;

// Where the sun stands across the arena's sky: between the turn row and the
// opponent's plate, as a share of the frame's width.
const ARENA_SUN_X = 0.5;
// The moment the arena is drawn at. It is drawn once, so what moves in the world
// holds still in it, and the pulses are bright at this one.
const FROZEN_NOW = 2620;

// How long the end-of-battle summary stays un-dismissable, so that the input
// which ended the fight cannot also be the input that leaves the screen (see
// endBattle). Long enough to swallow a click and its echo, short enough that
// a player reaching for SPACE never feels the screen ignore them. The finale's
// stage screens use it on both sides: before they can be left, and before the
// move menu under them goes live (standFinaleForm).
const VICTORY_DISMISS_GRACE_MS = 400;

// How large the rings behind the golem of a portal are, and how far over its middle
// they are centred.
const PORTAL_RINGS_PX = 250;
const PORTAL_RINGS_RISE = 60;

// How long the sound of the quiz answer waits once the arena is built, so that
// it falls with the fire it belongs to and not under the cover of facets that
// is still lifting (ui/sceneChange.ts).
const ANSWER_CUE_DELAY_S = 0.3;

// Kondo's five self-buff moves (§5, World 8) each deterministically raise
// one cloud on the *caster's own* side, active from the slot it is cast on
// until its caster's last slot STATUS_DURATION rounds later, replacing
// whatever cloud (if any) was
// already there rather than stacking -- exactly one active buff per side at
// a time, matching the "one type-interaction rule, on purpose" simplicity
// DESIGN.md §4 already commits to elsewhere. A screening cloud decides
// *which attacks it damps*: it only screens a quasiparticle carrying the
// quantum number it is made of (screeningMultiplier below, against
// data/materials.ts's SCREENING_CHANNELS), and every other attack goes
// straight through it. Restoring Cloud mends its caster instead (restore),
// and Anomalous Cloud pulls its caster's chance rolls toward their best
// outcome (anomalousPullFor). Battle-ephemeral only (never persisted --
// data/save.ts's SaveData has no field for this), reset fresh at the start
// of every battle. Raising a cloud involves no randomness: the player picks
// which cloud by picking the move, and, since only one of the five can be
// active in battle at a time, by which one they set active with
// OverworldScene.showKondoPanel.
type StatusKind = KondoCloud;

interface ActiveStatus {
  kind: StatusKind;
  turnsLeft: number;
  // A cloud that came between the swings (Kondo's mirage) is spent as each
  // round ends, so it meets the same number of rounds whoever is faster.
  byRound?: boolean;
  // Raised in its ultraquantum form, so it holds against ultraquantum hits too.
  ultraquantum?: boolean;
}

// Deliberately terse (one short clause, no second sentence) -- the log line
// this appends to can already carry a mismatch clause and a crit clause
// (setLogText's clamp was sized/verified against that two-clause worst case,
// see STYLE.md), and the status pill under the HP bar already spells out the
// ongoing effect ("Spin Screening (3)") for as long as it's active, so the log
// line itself only needs to announce the moment, not re-explain the effect.
const STATUS_INFO: Record<StatusKind, { label: string; raised: string; expired: string }> = {
  spin: {
    label: 'Spin Screening',
    raised: 'a spin screening cloud',
    expired: 'spin screening fades',
  },
  charge: {
    label: 'Charge Screening',
    raised: 'a charge screening cloud',
    expired: 'charge screening fades',
  },
  symmetry: {
    label: 'Symmetry Cloud',
    raised: 'a symmetry cloud',
    expired: 'symmetry cloud disperses',
  },
  restoring: {
    label: 'Restoring Cloud',
    raised: 'a restoring cloud',
    expired: 'restoring cloud fades',
  },
  anomalous: {
    label: 'Anomalous Cloud',
    raised: 'an anomalous cloud',
    expired: 'anomalous cloud settles',
  },
};
// The three clauses a cloud adds to a log line. The player's own side is
// "You"/"Your", as in the rest of the line, and only the opponent is named: a
// fused crystal's name alone is as long as a whole clause.
const raiseClause = (isPlayer: boolean, name: string, kind: StatusKind) =>
  ` ${say(isPlayer ? 'You raise {cloud}!' : '{name} raises {cloud}!', { name, cloud: STATUS_INFO[kind].raised })}`;
const expireClause = (isPlayer: boolean, name: string, kind: StatusKind) =>
  ` ${say(isPlayer ? 'Your {expired}.' : "{name}'s {expired}.", { name, expired: STATUS_INFO[kind].expired })}`;
const restoreClause = (isPlayer: boolean, name: string, hp: number) =>
  ` ${say(isPlayer ? 'You recover {hp} HP.' : '{name} recovers {hp} HP.', { name, hp })}`;

// The clause The Adapted's form adds to a line already on screen, a beat
// after the hit it follows (transmuteAdapted, rollQuantumForm). The line is
// sized with room for it from the start (followUpRoom), for a compound name
// as long as FOLLOW_UP_NAME, which nine in ten of the roster are within. The
// answer names its speaker only after a line of the player's, where "it"
// would read as the player's own move or cloud.
const reshapeClause = (who: string, compound: string) => ` ${say('{who} reshapes into {compound}!', { who, compound })}`;
const answerClause = (afterPlayer: boolean, compound: string) =>
  ` ${say(afterPlayer ? '{who} answers as {compound} now.' : 'Now it answers as {compound}.', { who: FINALE_STAGES[3].title, compound })}`;
const FOLLOW_UP_NAME = 'α-Ruthenium Trichloride';
// Single status-pill color for all five (Kondo's own rust-orange, matching
// WORLD_GUARDIANS[8].strokeColor/art/attackEffects.ts's 'screening' entry) --
// the label text itself already names which buff is active.

// Franklin's passive abilities (§5, data/passives.ts) -- unlike Kondo's
// status effects above, a passive has no duration/tick-down: it's simply on
// for the whole battle it's active for, so each one is just a flat
// multiplier/flag term read directly off whichever side currently has it
// active (this.activePassives(isPlayer), populated once in create() from
// registry/save activePassivesByOwner and never touched again mid-battle).
// The same sets also hold each side's built-in passives (data/passives.ts's
// BUILT_IN_PASSIVES, read off the material itself by builtInPassiveIds):
// a hybrid's Hybrid Aura, which a World 10 wild hybrid carries exactly as a
// fused player does, so every hook below reads generically off
// `isPlayer`/`defenderIsPlayer` the same way every other resolveHit term
// does. Three of Franklin's are multipliers inside resolveHit's damage math
// (Diffraction Shadow, Satellite Reflection, Amorphous Halo), as are both
// halves of Hybrid Aura (its holder's hits up, hits on its holder down);
// Franklin's other two act on the hit as a whole -- Full Reflection sends
// it back at the attacker (resolveHit's `reflected` branch) and Last
// Scattering floors what it can take off (damageFloor/applyDamage).
// FRACTIONAL_GUARD_DAMAGE_MULT/ANYON_ECHO_FRACTION/EDGE_CURRENT_MISMATCH_MULT/
// LAST_SCATTERING_MIN_HP/FULL_REFLECTION_CHANCE/HYBRID_AURA_ATTACK_MULT/
// HYBRID_AURA_DAMAGE_MULT live in data/balance.ts, imported above
// (Phaser-free so the balance simulator script can load them too).

// Gap before the next turn fires, measured from the hit's own landing rather
// than from the cast (resolveHit resolves a move inside its animation's
// onImpact -- see that function). It covers what is still playing at that
// point: art/attackShapes.ts's 260ms impact shockwave, plus a beat to read the
// log line the landing just wrote. The windup and travel ahead of the landing
// are not its job: the turn holds for them.
const TURN_GAP_MS = 300;
// How long the Adapted's reshape holds before the turn moves on
// (transmuteAdapted). Sized for the transmutation's own glow rather than for
// an attack beat, so it is its own number.
const TRANSMUTE_HOLD_MS = 850;
// How long the hit that empties a bar stands on screen before the summary or
// the finale's next stage covers it (checkEndOrContinue): time to see it land
// and read its log line, which says what ended the fight.
const KO_HOLD_MS = 900;
// How long a strong hit (a crit, a mismatch, a right answer, an Ultimate)
// holds the field still as it lands (holdTheHit).
const HIT_HOLD_MS = 60;
// The same for an Ultimate, whose hit has the weight of the whole cast behind it.
const ULTIMATE_HOLD_MS = 120;
// How long the line about a swing lost to a wrong ordering answer stands.
const LOST_SWING_MS = 1100;
const LOG_PAD_X = 12;
// The numbers that rise off a crystal (popNumber).
const NUMBER_LOOK = {
  plain: { px: 26, color: '#ffffff', edge: '#a83224' },
  strong: { px: 36, color: '#ffe066', edge: '#a83224' },
  mend: { px: 26, color: '#c9ffd9', edge: '#14613a' },
};
// The number of a Satellite Reflection comes after the hit's own, and beside it.
const NUMBER_ECHO = { delay: 260, dx: 34, dy: 26 };
// How long one stands before it goes, and how long over the light of an ultraquantum strike.
const NUMBER_HOLD_MS = 600;
const NUMBER_HOLD_IN_LIGHT_MS = 1200;
// Every move-menu page is capped at this many rows, however many moves its
// section actually has (moveMenuPages splits a larger section into several
// same-label pages instead) -- a fixed cap is what keeps drawMoveMenu's
// vertical budget from binding except on a page of long labels at the
// largest text preset, so a page renders at the setting's own font size
// rather than shrinking because its section happens to have many moves.
const MOVE_MENU_MAX_ROWS = 3;
// The move buttons' font size at text-size preset 1 (fontScale multiplies
// it): the ceiling drawMoveMenu's budget clamps down from, never up to.
const MOVE_BUTTON_PX = 13;
// Between one move button and the next. Rows are sized to their own button
// (drawMoveMenu), so this gap is the whole of the space between them.
const MOVE_ROW_GAP = 4;
// The pager arrows' glyph size at headerScale 1, and how far past the
// glyph's own frame each one's hit area reaches on every side -- the glyph
// is what is seen, the padded frame is what is clicked, so the target is
// thumb-sized without the header row growing to match.
const MENU_ARROW_PX = 20;
const MENU_ARROW_HIT_PAD = 12;
// The buttons and arrows while turnLock is held and a press on them does
// nothing (update).
const MENU_LOCKED_ALPHA = 0.45;
// On a row of the menu, the id of its attack. The light of the keys goes over these.
const ATTACK_ROW = 'attackRow';
// How fast the menu and the readouts make room for an attack and come back.
const CLEAR_VIEW_MS = 180;
// The one tag the move buttons carry that needs explaining, kept deliberately
// terse -- it sits as a dim strip along the panel's bottom edge, under a page
// that has a move with the tag. What the power beside it is multiplied by stands in the
// row, 2 for a normal attack and 4 for an ultraquantum one.
const MENU_LEGEND = '!! no natural defense';
// The Analytic/Ultimate question panel (renderQuestionPanel): as wide as a
// guardian's list+detail panel (scenes/panels/listDetail.ts's
// LIST_DETAIL_PANEL_W), so a question reads at the same measure as the panel
// of the guardian who taught the move, centred in the field and kept this far
// inside its top and bottom edges.
const QUESTION_PANEL_W = 720;
const QUESTION_PANEL_MARGIN = 16;

// A move row across the panel: the quasiparticle's sign at the left, the name
// after it, and the power at the right edge.
const MOVE_ROW_W = MENU_WIDTH - 24;
export const MOVE_ROW_PAD = 12;
const MOVE_SIGN_GAP = 8;
export const moveSignSize = (btnPx: number) => Math.round(btnPx * 1.35);

// The move buttons' text style, shared by drawMoveMenu's measurement pass
// and addMoveButton's real buttons so that a measured row height is the
// rendered one. `valueW` is the width of the row's own power text, which the
// name wraps clear of. Colour is per button (moveButtonContent) and added on
// top.
export function moveButtonStyle(btnPx: number, padY: number, valueW: number): Phaser.Types.GameObjects.Text.TextStyle {
  const left = MOVE_ROW_PAD + moveSignSize(btnPx) + MOVE_SIGN_GAP;
  const right = MOVE_ROW_PAD + valueW + MOVE_SIGN_GAP;
  return {
    fontSize: `${btnPx}px`,
    backgroundColor: PLATE_BUTTON,
    padding: { left, right, top: padY, bottom: padY },
    wordWrap: { width: MOVE_ROW_W - left - right },
  };
}

function moveValueStyle(btnPx: number): Phaser.Types.GameObjects.Text.TextStyle {
  return { fontSize: `${btnPx}px`, fontStyle: 'bold', align: 'right' };
}

interface BattleInitData {
  wild: Material;
  world?: number;
  attackMultiplier?: number;
  isRival?: boolean;
  // Where on that world's map the fight started. A caller that does not know gets
  // a place on a map of the world made for the fight (battle/arenaLand.ts's
  // somePlace).
  place?: ArenaPlace;
  // A fight by the rules of the Ultraquantum edition (src/ultraquantum/).
  ultraquantum?: boolean;
  // The light of the ultraquantum world it stands in. Without one the arena is the
  // original world.
  light?: WorldLight | null;
  // The opponent is the mirage of the world, met on the road or in the last
  // Lab, and `wild` is the crystal whose attacks it throws.
  guardian?: 'road' | 'lab' | 'last';
  // The talk in the arena before the fight (battle/meeting.ts).
  meeting?: Meeting;
  // The golem of one of Bloch's portals, by the name of the hybrid that it is made of.
  portal?: string;
  // The quantum epoch the enemy is as strong as, the one of the run unless said.
  epoch?: 1 | 2 | 3;
  // The scene to go to from the summary, the world of the fight unless said.
  after?: string;
}

// What the opponent does with one of its slots (opponentAction). An ordinary
// move is its id alone, at bonus 1. One of the two quiz-gated kinds, which a
// rival throws from Epoch 2 on, also carries the quasiparticle it is tuned
// to and the name that tuning gives it -- the opponent's counterpart of the
// player's saved tuning -- and the strength it resolved at.
interface OpponentAction {
  moveId: string;
  bonusMultiplier: number;
  carrying?: MoveClass;
  name?: string;
  // Thrown in its ultraquantum form.
  ultraquantum?: boolean;
  // Of a mirage: a level like the ones of Feynman, a share of the strength
  // of the attack, and what is said when it throws nothing in this swing.
  level?: 0 | 1 | 2 | 3;
  power?: number;
  waits?: string;
}

// How the move menu writes the ultraquantum form of an attack: the id of the
// attack with this in front.
const UQ = 'uq_';

interface MoveSection {
  label: string;
  ids: string[];
  legend?: string;
}

export class BattleScene extends Phaser.Scene {
  private wild!: Material;
  private world = 1;
  // Where this fight started, when the caller knows (drawBackground). Assigned
  // in every init(), since Phaser reuses the scene instance and a battle without
  // one must not inherit the place of the last.
  private place?: ArenaPlace;
  private attackMultiplier = 1;
  private isRival = false;
  private portal?: string;
  // The talk before a last fight, and what ends it while it lasts, which the scripts
  // that drive the game call too.
  private meeting: Meeting | null = null;
  endMeeting: (() => void) | null = null;
  // Which pass over the worlds this run is on (data/balance.ts's Epoch),
  // read off the registry in create(): scales the opponent's stats and the
  // stake, and decides whether a rival throws the quiz-gated moves.
  private epoch: Epoch = DEFAULT_EPOCH;
  private playerMaterial!: Material;
  private playerStats!: Stats;
  private enemyStats!: Stats;
  private playerHp = 0;
  private opponentHp = 0;
  // Neither the player's own crystal form nor `this.wild`/`adaptedForm`
  // carries an intrinsic HP number (`data/types.ts`'s `Material`, `data/
  // balance.ts`'s own comment) -- both max HP values are resolved once in
  // create() instead: the player's own from `wildHpForWorld(this.world)`
  // (no roll, their own body isn't a specimen with variance), the
  // opponent's from `wildHpForWorld` scaled by that battle's own
  // `rollEncounterFactor` for an ordinary wild, or from `rivalHpForWorld`
  // (no roll) for a rival -- see create()'s own comment.
  private playerMaxHp = 0;
  private opponentMaxHp = 0;
  private turnLock = false;
  // The pulled-back camera's HUD camera and what the arena camera was told
  // to ignore for it (pullBack).
  private hudCam: Phaser.Cameras.Scene2D.Camera | null = null;
  private hudIgnored = new Set<Phaser.GameObjects.GameObject>();
  // The real compound the Adapted last reshaped into, null before the first
  // time: its form goes by the Adapted's own name (transmuteAdapted).
  private adaptedAs: string | null = null;
  // The zoom the arena rests at between pull-backs: 1 for every fight but
  // World 10's third finale stage (QUANTUM_ARENA_ZOOM). Every HUD element
  // anchored to an arena object goes through hudPoint() so it sits over the
  // object at whichever rest zoom is in force.
  private arenaZoom = 1;
  private opponentCrystal!: Phaser.GameObjects.Container;
  // The opponent's own nameplate (a rival's boss banner), held whole so
  // `drawOpponentPlate` can tear the fitted layout down and rebuild it when
  // World 10's rival reshapes mid-fight, and so updateBars can set its bar.
  private opponentPlate?: Nameplate;
  // The player's plate, held the same way: rebuilt whole when the arena's
  // rest zoom changes under it (settleArenaZoom).
  private playerPlate?: Nameplate;
  private opponentPos: { x: number; y: number } = OPPONENT_POS;
  // The baked backdrop, for the finale's third stage to lay the environment
  // directly over it (standFinaleForm).
  private backdropImage?: Phaser.GameObjects.Image;
  // World 10's rival ("The Adapted") has no fixed type/look of its own
  // -- see data/materials.ts's WORLD_RIVALS[10] comment. Set in create()
  // (mirroring the player's own current type) only for that one fight, then
  // replaced wholesale every time transmuteAdapted() fires and again by each
  // later finale stage (standFinaleForm, rollQuantumForm); `null` for every
  // other fight, in which case opponentView() below falls back to the plain
  // static `this.wild` the same way every read here always did. Only its
  // type/name/color/variant are ever read off this -- what it throws is
  // `finalePool` below, see opponentAction; HP is never read off either
  // `Material` at all (see `opponentMaxHp`'s own comment above).
  private adaptedForm: Material | null = null;
  // World 10's finale is three fights in one scene (DESIGN.md §6): The
  // Adapted, then The Model of You, then The Quantum Adapted, each on a bar
  // of its own, with a screen between them (advanceFinaleStage). 0 for every
  // other fight; 1 from create() for that one, stepped by standFinaleForm.
  // `finalePool` is what the standing stage throws: the Adapted's own
  // authored moves, then the player's own ordinary moves, then every ordinary
  // move (opponentAction). `battleOver` and `lastOpponentMoveId` are read by
  // scripts/component-check.mjs, which cannot take "a bar hit zero" for
  // "the fight ended" when a bar refills mid-scene. All four are
  // battle-ephemeral and reset in create() like every field above.
  private finaleStage: 0 | 1 | 2 | 3 = 0;
  private finalePool: string[] = [];
  // Public rather than private: nothing in the scene reads them, only the
  // check script does, through the scene object.
  battleOver = false;
  lastOpponentMoveId: string | null = null;
  private playerCrystal!: Phaser.GameObjects.Container;
  // Where each side's half of an attack effect draws (art/attackAnchors.ts).
  // Each one reads only its own crystal's live container position, so the
  // attacker's part of an effect and the target's part are computed
  // independently of each other -- neither is pinned to a fixed field
  // coordinate, and neither has to stay in step with the other. Thunks to
  // the *fields*, not to the containers: `transmuteAdapted` replaces
  // `opponentCrystal` outright (from inside `checkEndOrContinue`, which for
  // an ordinary move runs while that move's effect is still on screen), and
  // a thunk keeps tracking the crystal that's actually there.
  private playerAnchor: EffectAnchor = followAnchor(() => this.playerCrystal);
  private opponentAnchor: EffectAnchor = followAnchor(() => this.uq?.last?.striker ?? this.opponentCrystal);
  private logText!: Phaser.GameObjects.Text;
  // The panel the log line is written on, as wide as the line may get and as
  // tall as the line is (setLogText).
  private logFrame!: PanelFrame;
  private logBasePx = 14;
  private turnPreviewRow?: Phaser.GameObjects.Container;
  // What the row on screen was drawn from (drawTurnPreview).
  private turnPreviewOf = '';
  // The dark layer under whichever read-me panel is up (setScrim).
  private scrim?: Phaser.GameObjects.Rectangle;
  private moveMenu?: Phaser.GameObjects.Container;
  // Which page drawMoveMenu is currently showing -- see drawMoveMenu's own
  // comment for why only one renders at a time now. A page is usually one
  // move-kind section (ATTACKS/ANALYTIC/CLOUDS) in full, but a section
  // with more moves than one page can hold at the row-height floor splits
  // into several same-label pages (moveMenuPages), so this indexes the
  // flattened page list, not the section list directly. Reset fresh in
  // create() below, same reasoning as every other battle-ephemeral field
  // here (Phaser reuses the Scene instance across scene.start() calls).
  private movePageIndex = 0;
  private currentMoveIds: string[] = [];
  // The round being played out, one entry per slot -- true for a slot the
  // player acts on, false for one the opponent acts on (beginRound). Empty
  // between rounds. `roundSlot` is the slot about to resolve, so
  // `roundSlots.slice(roundSlot)` is what the "Turns" row shows as still to
  // come. `playerLastSlot`/`enemyLastSlot` are where each side's own cloud
  // ticks; `pendingPlayerMove` is the move a menu click has committed for the
  // player's next slot, held only for as long as it takes that slot to run.
  // `buffCastThisRound` is per side, so a cloud raised this round isn't spent
  // by the same round's own tick. All battle-ephemeral, so all reset in
  // create() below (Phaser reuses the Scene instance across scene.start()).
  private roundSlots: boolean[] = [];
  private roundSlot = 0;
  private playerLastSlot = -1;
  private enemyLastSlot = -1;
  // A `moveId` of null is a swing that a wrong ordering answer has cost.
  private pendingPlayerMove: { moveId: string | null; bonusMultiplier: number; ultraquantum: boolean } | null = null;
  // Set by a right answer to a question of the opponent, until its next swing passes.
  private foeLosesSwing = false;
  // The rules of the Ultraquantum edition for this fight, null for any other.
  private uq: UltraquantumBattle | null = null;
  // What that light paints (src/ultraquantum/look.ts), null in the original world.
  private look: WorldLook | null = null;
  private after = 'Overworld';
  private buffCastThisRound = { player: false, enemy: false };
  // Kondo's status effects (§5) -- battle-ephemeral only, reset fresh in
  // create() below (Phaser reuses the same Scene instance across
  // scene.start() calls, so a field initializer alone wouldn't reset this
  // between battles -- see OverworldScene's own comment on the same gotcha).
  private playerStatus: ActiveStatus | null = null;
  private opponentStatus: ActiveStatus | null = null;
  // The persistent aura wrapped around whichever crystal carries an active
  // cloud (art/screeningAuras.ts) -- owned per side by syncScreeningAura,
  // which setStatus drives, so apply/replace/expire all keep it in step.
  private playerScreeningAura: Phaser.GameObjects.Container | null = null;
  private opponentScreeningAura: Phaser.GameObjects.Container | null = null;
  private playerStatusLabel!: Phaser.GameObjects.Text;
  private opponentStatusLabel!: Phaser.GameObjects.Text;
  // Each side's active passives (§5) -- computed once in create() and held
  // for the whole battle (no tick-down, unlike playerStatus/opponentStatus
  // above): the player's built-in passives (a hybrid form's Hybrid Aura)
  // plus Franklin's from registry/save activePassivesByOwner, and the
  // opponent's built-in ones alone (a wild World 10 hybrid's Hybrid Aura;
  // no opponent ever holds a Franklin passive, and the Adapted, a model
  // rather than a fused material, never carries the aura either).
  private playerActivePassives = new Set<string>();
  private opponentActivePassives = new Set<string>();

  constructor() {
    super('Battle');
  }

  // The opponent's currently-displayed identity -- `adaptedForm` (World 10's
  // rival only, see that field's own comment) if set, otherwise the plain
  // static `this.wild` every other fight always reads. Every read of the
  // opponent's own type/name/color/variant for a mismatch check or a render
  // goes through this rather than `this.wild` directly, so a live
  // transmutation is reflected everywhere the opponent's identity shows up.
  private opponentView(): Material {
    return this.adaptedForm ?? this.wild;
  }

  // Whether the opponent hosts this quasiparticle as it stands.
  private opponentHosts(carried: MoveClass): boolean {
    return this.uq?.last?.hosts(carried) ?? canHost(this.opponentView().type, carried);
  }

  // How the combat log names the opponent. An ordinary encounter is a
  // specimen met in the field, so it is "Wild <compound>", matching the
  // opening line's own "A wild <compound> appeared!"; a rival is a named
  // boss standing in the pass, so it is called by its name alone, the same
  // way its own opening line ("<name> blocks the way onward!") does.
  private opponentLabel(): string {
    const name = this.opponentView().name;
    return this.isRival || this.uq?.foe ? tr(name) : say('Wild {name}', { name });
  }

  init(data: BattleInitData) {
    this.wild = data.wild;
    this.world = data.world ?? 1;
    this.place = data.place;
    this.attackMultiplier = data.attackMultiplier ?? 1;
    this.isRival = data.isRival ?? false;
    this.portal = data.portal;
    this.meeting = data.meeting ?? null;
    this.after = data.after ?? 'Overworld';
    const extended = edition();
    // The permanent state is the player's on the original road too, against an
    // enemy that stays as it is there.
    this.uq =
      extended && (data.ultraquantum || extended.stateIsPermanent(this.game.registry))
        ? new extended.UltraquantumBattle(this.game.registry, this.world, data.guardian, !!data.ultraquantum, data.portal, data.epoch)
        : null;
    if (this.uq?.foe) this.wild = this.uq.foe.crystal;
    else if (this.uq?.quantumEnemy) this.wild = withWholeMoves(this.wild);
    this.look = (data.light && extended?.lookOf(this, this.world, data.light)) || null;
  }

  create() {
    const last = this.uq?.last;
    // The talk before a last fight keeps the score of the way there.
    const score = last?.score ?? `battle:${this.world}`;
    if (!this.meeting) music.play(score);
    // Resolved before drawBackground() (which anchors the opponent's ground
    // shadow off this) and before the opponent's name/bar row below (which
    // anchors off this.opponentPos.x) -- a rival fight's opponent is that
    // world's boss, rendered bigger and at a different position than an
    // ordinary wild encounter (see BOSS_OPPONENT_POS/BOSS_CRYSTAL_SIZE).
    this.opponentPos = this.uq?.foe?.at ?? (this.isRival ? BOSS_OPPONENT_POS : OPPONENT_POS);
    // Also before drawBackground(): the land of the late worlds takes the
    // player's own colour, and Phaser
    // reuses this scene instance, so reading it any later would paint the
    // previous battle's form -- or none at all, in a session's first fight.
    this.playerMaterial = getPlayerMaterial(this.game.registry);
    this.drawBackground();
    // The rings of the portal stand behind its golem.
    if (this.portal) this.arena(edition()!.makePortal(this, PORTAL_RINGS_PX).setPosition(this.opponentPos.x, this.opponentPos.y - PORTAL_RINGS_RISE));

    this.playerStats = getPlayerStats(this.game.registry);

    // Neither side's max HP/stats are intrinsic to a crystal form -- both
    // are resolved fresh here from the current world instead (`data/
    // balance.ts`). A rival is a fixed, known, repeatable challenge (no
    // roll, `rivalHpForWorld`, plain `enemyStatsForWorld`); an ordinary
    // wild gets one shared +/-15% `rollEncounterFactor` roll applied to both
    // its HP and its whole stat block (the stats stop at MAX_STAT), reading
    // as one specimen's own sample-to-sample variance rather than four
    // independent rolls. The player's own max HP uses the same
    // `wildHpForWorld` an ordinary wild's base HP does (their own body isn't
    // a specimen with variance, so no roll),
    // for whichever world they're currently in -- transmuting/fusing
    // into a different form never changes it by itself. `enemyStatsForWorld`'s
    // own multiplier comes from the Lab's Settings station (data/settings.ts's
    // DifficultyTier, DIFFICULTY_MULTIPLIERS), read fresh here rather than
    // cached, so a mid-playthrough difficulty change applies from the very
    // next battle. In Superposition Mode, every stat is already pinned to
    // MAX_STAT (OverworldScene's applySuperpositionUnlocks), so there's no
    // "this world is harder than the last" progression left to track on the
    // opponent's side either -- `superpositionEnemyStats` (still scaled by
    // the same difficulty tier) replaces the per-world climb with one flat,
    // representative value shared by every world.
    const { foe, quantumEnemy } = this.uq ?? {};
    const encounterFactor = this.isRival || foe ? 1 : rollEncounterFactor();
    const difficultyTier = (this.game.registry.get('difficultyTier') as DifficultyTier) ?? DEFAULT_DIFFICULTY_TIER;
    const superposition = !!this.game.registry.get('superpositionMode');
    // The epoch (data/balance.ts) is a second multiplier on the same curve,
    // stacked on the tier's.
    // An ultraquantum fight has numbers of its own.
    this.epoch = quantumEnemy ? DEFAULT_EPOCH : clampEpoch(this.game.registry.get('epoch'));
    const statMultiplier = DIFFICULTY_MULTIPLIERS[difficultyTier] * epochStatMultiplier(this.epoch);
    const baseEnemyStats = quantumEnemy
      ? this.uq!.enemyStats(DIFFICULTY_MULTIPLIERS[difficultyTier])
      : superposition
      ? superpositionEnemyStats(statMultiplier)
      : enemyStatsForWorld(this.world, statMultiplier);
    // The rolled stats stay fractional, unlike the rolled HP below. Nothing
    // ever displays an opponent's stat as a number (they are felt through
    // damage, turn order and hits per round), so there is nothing for a whole
    // number to look right in -- and rounding here would throw away most of
    // what the two inputs are for: `enemyStatsForWorld` sits at 1.0-1.2 for
    // Worlds 1-3, where a round() collapses both the +/-15% specimen roll and
    // the whole B.Sc./M.Sc. difficulty spread onto the same integer.
    // `balance-sim` scores the tiers against these same unrounded values.
    // The roll stops at MAX_STAT, where Superposition Mode pins the player: a
    // specimen past it would act first with no stat left to answer it with.
    const rolled = (stat: number) => Math.min(MAX_STAT, stat * encounterFactor);
    this.enemyStats = this.isRival
      ? baseEnemyStats
      : {
          quantumness: rolled(baseEnemyStats.quantumness),
          velocity: rolled(baseEnemyStats.velocity),
          correlation: rolled(baseEnemyStats.correlation),
        };
    // The epoch lengthens the opponent's bar and never the player's.
    this.playerMaxHp = wildHpForWorld(this.world);
    this.opponentMaxHp = this.isRival
      ? rivalHpForWorld(this.world, this.epoch)
      : Math.round(wildHpForWorld(this.world, this.epoch) * encounterFactor);
    if (quantumEnemy) this.opponentMaxHp = this.uq!.enemyLife(this.opponentMaxHp, this.isRival);

    // World 10's rival mirrors the player's own current type from turn one
    // (literalizing "a model of you" immediately, not just once it first
    // reacts) -- its look stays "The Adapted"'s own until the first
    // transmutation actually fires (checkEndOrContinue, resolveHit below),
    // and its name for the whole fight.
    this.adaptedForm =
      this.isRival && this.world === 10 && !last && (this.uq?.atGate ?? true)
        ? { ...this.wild, type: this.playerMaterial.type }
        : null;
    this.finaleStage = this.adaptedForm ? 1 : 0;
    this.finalePool = this.adaptedForm ? [...this.wild.moves] : [];
    // A mirage goes by its own name, whatever crystal it stands for.
    if (foe) this.adaptedForm = { ...foe.crystal, name: foe.name };
    this.battleOver = false;
    this.lastOpponentMoveId = null;

    // Each side's active passives (§5) -- read once here, held for the whole
    // battle: built-ins off the material itself (a hybrid's Hybrid Aura,
    // listed first, what you are and then what you learned),
    // then Franklin's off the save for the player. The opponent's are read
    // off `this.wild` -- a World 10 wild hybrid carries the aura, while the
    // Adapted (named as the rival, never as a hybrid, whatever real compound
    // it later reshapes into) never does: it is a model of a material, not a
    // fused one.
    this.playerActivePassives = new Set([...builtInPassiveIds(this.playerMaterial), ...allActivePassiveIds(this.game.registry)]);
    this.opponentActivePassives = foe?.passives() ?? new Set(builtInPassiveIds(this.portal ? { name: this.portal } : this.wild));
    // Franklin's ground halos (art/passiveHalos.ts), one per active Franklin
    // passive (`id in PASSIVES` -- a built-in passive has no halo of its own,
    // a hybrid's additive glow already being its aura) painted around the
    // same shadow, once here rather than per-turn -- no Franklin
    // passive is ever active for the opponent side, so only the player's
    // own ground shadow ever gets them. Drawn before the player crystal
    // itself (create()'s own later section) so they render behind it,
    // anchored to the shadow ellipse's position (drawBackground's own
    // `PLAYER_POS.x, 392`) rather than wrapped around the crystal body the
    // way the answer's fire is (art/answerAuras.ts).
    const franklinPassiveIds = [...this.playerActivePassives].filter((id) => id in PASSIVES);
    if (franklinPassiveIds.length > 0) {
      // Part of the arena (they lie on the floor under the crystal), so they
      // follow the crystal under a pulled-back camera rather than staying
      // on the HUD.
      const haloLayer = this.arena(this.add.container(0, 0));
      addPassiveHalos(this, haloLayer, PLAYER_POS.x, PLAYER_POS.y + SHADOW_DROP, franklinPassiveIds, 65, 15);
    }

    const savedHp = (this.game.registry.get('playerHp') as number) || this.playerMaxHp;
    this.playerHp = Math.min(savedHp, this.playerMaxHp);
    this.opponentHp = this.opponentMaxHp;
    this.turnLock = false;
    this.movePageIndex = 0;
    this.foeLosesSwing = false;
    this.roundSlots = [];
    this.roundSlot = 0;
    this.playerLastSlot = -1;
    this.enemyLastSlot = -1;
    this.pendingPlayerMove = null;
    this.buffCastThisRound = { player: false, enemy: false };
    this.playerStatus = null;
    this.opponentStatus = null;
    this.playerScreeningAura = null;
    this.opponentScreeningAura = null;
    // Dropped rather than destroyed: the scene teardown already reclaimed the
    // previous battle's objects, and this is the same battle-ephemeral reset
    // every field above needs because Phaser reuses the Scene instance across
    // scene.start() calls.
    this.opponentPlate = undefined;
    // A scene is one instance re-created per battle, and its cameras are
    // destroyed with it: a pull-back cut short by a KO would otherwise leave
    // the next battle holding a dead HUD camera.
    this.hudCam = null;
    this.menuAway = this.hudAway = false;
    this.menuAlpha = this.hudAlpha = 1;
    this.hudIgnored.clear();
    this.arenaZoom = 1;
    this.playerPlate = undefined;
    this.turnPreviewRow = undefined;
    this.turnPreviewOf = '';
    this.moveMenu = undefined;
    this.scrim = undefined;
    this.sampledName = '';
    this.adaptedAs = foe?.crystal.name ?? null;

    // The arena's own light, on both crystals.
    const { rim } = this.look ?? getBiome(this.world);

    // A rival fight's opponent is that world's boss -- render it with the
    // same gigantic, multi-shard look it has standing at the goal tile in
    // the overworld (art/boss.ts's makeBossCrystal), not the plain shared
    // makeCrystal() every ordinary wild encounter uses.
    this.opponentCrystal = this.arena(
      foe
        ? foe.figure(this, (ground) => this.arena(ground))
        : this.isRival
        ? makeBossCrystal(this, BOSS_CRYSTAL_SIZE, this.opponentView().color, this.opponentView().variant, { footDrop: SHADOW_DROP, learned: this.learned(), light: this.golemLight() })
        : makeCrystal(this, WILD_CRYSTAL_SIZE, this.wild.color, this.wild.variant, { seed: this.wild.name, hybrid: this.wild.hybridParents, rim })
    );
    this.opponentCrystal.setPosition(this.opponentPos.x, this.opponentPos.y);
    // A gem hovers; a golem stands. Only the crystals get the idle bob --
    // lifting a rival's whole container would carry its contact shadow up
    // with it (art/boss.ts), and its own feet-pivoted rig already gives it
    // more idle life than the bob ever did.
    if (!this.isRival) this.bobCrystal(this.opponentCrystal, this.opponentPos.y);

    this.drawOpponentPlate();

    // Player (bottom-left)
    this.playerCrystal = this.arena(
      makeCrystal(this, PLAYER_CRYSTAL_SIZE, this.playerMaterial.color, this.playerMaterial.variant, {
        seed: this.playerMaterial.name,
        hybrid: this.playerMaterial.hybridParents,
        dopant: getPlayerDopantLook(this.game.registry),
        rim,
      })
    );
    this.playerCrystal.setPosition(PLAYER_POS.x, PLAYER_POS.y);
    // In a fight of the edition its state takes the rings away (ultraquantum/battle.ts).
    if (!this.uq) edition()?.addFormRings(this, this.playerCrystal, this.game.registry, PLAYER_CRYSTAL_SIZE);
    this.bobCrystal(this.playerCrystal, PLAYER_POS.y);

    if (this.attackMultiplier !== 1) {
      addAnswerAura(this, this.playerCrystal, this.attackMultiplier > 1);
      playAnswerSfx(this.attackMultiplier > 1, ANSWER_CUE_DELAY_S);
    }

    // Player nameplate, floating above the player's own head exactly the way
    // the opponent's does. Room for the Kondo status pill is reserved only
    // when this form actually has one of his moves to cast (the plate is
    // bottom-anchored, so an unreserved pill would shove the name and bar
    // upward on the turn it lands).
    this.currentMoveIds = getBattleMoves(this.game.registry);
    this.drawPlayerPlate();

    const openingLine = foe?.opening() ?? say(this.portal ? '{name} stands in the rings!' : this.isRival ? '{name} blocks the way onward!' : 'A wild {name} appeared!', { name: this.wild.name });
    this.logFrame = addPanelFrame(this, LOG_X, LOG_Y, LOG_WRAP_WIDTH, 32, MENU_BORDER, { radius: 12, big: false }).setOrigin(0, 0);
    this.logText = this.add.text(LOG_X, LOG_Y, '', {
      fontSize: fontPx(this, 14),
      color: '#ffffff',
      padding: { x: LOG_PAD_X, y: 8 },
      wordWrap: { width: LOG_WRAP_WIDTH },
    });
    this.logBasePx = Math.round(14 * fontScale(this));
    this.setLogText(openingLine);

    this.drawTurnPreview();
    this.drawMoveMenu(this.currentMoveIds);
    // Left/Right cycle which page is showing (drawMoveMenu's own comment) --
    // mirrors the on-screen ◀/▶ arrows for a keyboard-only player, same
    // "no-op if there's nothing to switch to" guard as those.
    new KeyLight(this, {
      menu: () => {
        if (this.turnLock || !this.moveMenu?.visible) return null;
        return [...(this.moveMenu.list as Phaser.GameObjects.Text[]).filter((o) => o.getData(ATTACK_ROW)), ...(this.uq?.wheel() ?? [])];
      },
      rowOf: (target) => target.getData(ATTACK_ROW) as string | undefined,
    });
    onKeyPress(this, 'LEFT', () => this.switchMovePage(-1));
    onKeyPress(this, 'RIGHT', () => this.switchMovePage(1));
    installFullscreenKey(this);

    this.updateBars();
    // The talk before a last fight holds the turn from here on, so that no note of the
    // edition opens until it is over.
    if (this.meeting) this.turnLock = true;
    this.uq?.begin({
      scene: this,
      isRival: this.isRival,
      player: { crystal: this.playerCrystal, color: this.playerMaterial.color },
      opponent: { crystal: this.opponentCrystal, color: this.opponentView().color },
      menuShown: () => !!this.moveMenu?.visible,
      free: () => !this.turnLock && !!this.moveMenu,
      hold: (on) => (this.turnLock = on),
      coverField: (on) => {
        this.moveMenu?.setVisible(!on);
        this.setScrim(on);
      },
      freshMenu: () => {
        this.movePageIndex = 0;
        this.drawMoveMenu(this.currentMoveIds);
      },
      stretchLife: (factor) => {
        this.playerMaxHp *= factor;
        this.playerHp *= factor;
        this.updateBars();
      },
      tellLife: (text) => this.popNumber(true, text, 'mend', { hold: NUMBER_HOLD_IN_LIGHT_MS }),
      hideMenu: () => this.moveMenu?.setVisible(false),
      strike: (onPlayer) => this.impactPunch(onPlayer ? this.playerCrystal : this.opponentCrystal),
      loseTurn: () => this.loseTurn(),
      log: (text) => this.setLogText(text),
      addToLog: (clause) => this.addToLog(clause),
      arena: (obj) => this.arena(obj),
      liftField: (ms, color, strength) => this.liftField(ms, color, strength),
      backdrop: this.backdropImage!,
      skyTop: this.skyTop,
      air: this.airTones,
      paintBeside: (to) => this.paintBeside(to),
      hudApart: (on) => (on ? this.splitHud() : this.arenaZoom === 1 && this.mergeCameras()),
      setFoeLife: (life) => {
        this.opponentHp = life;
        this.updateBars();
      },
      skipFoeSwing: () => (this.foeLosesSwing = true),
      become: (crystal) => {
        this.wild = crystal;
        this.adaptedForm = { ...crystal, name: this.opponentView().name };
        this.adaptedAs = crystal.name;
        this.drawMoveMenu(this.currentMoveIds);
        this.drawTurnPreview();
      },
      raiseCloud: (kind, ultraquantum) => {
        this.setStatus(false, { kind, turnsLeft: STATUS_DURATION, ultraquantum, byRound: true });
        this.buffCastThisRound.enemy = true;
        return raiseClause(false, this.opponentView().name, kind);
      },
      newPlate: () => {
        this.opponentActivePassives = this.uq?.foe?.passives() ?? this.opponentActivePassives;
        this.drawOpponentPlate();
        this.updateBars();
        this.renderStatusLabel(false);
      },
      wait: (ms, then) => this.time.delayedCall(ms, then),
      last: {
        stand: (...form) => this.standLastForm(...form),
        become: (form) => {
          this.adaptedForm = form;
          this.drawMoveMenu(this.currentMoveIds);
          this.drawTurnPreview();
        },
        glow: (then) => this.playTransmuteGlow(then),
        life: () => ({ left: this.opponentHp, whole: this.opponentMaxHp }),
        setLife: (left) => {
          this.opponentHp = left;
          this.updateBars();
        },
        mendPlayer: (share) => {
          this.playerHp = Math.min(this.playerMaxHp, this.playerHp + share * this.playerMaxHp);
          this.updateBars();
        },
        covered: () => this.coveredByHud(),
      },
    });
    // The move menu comes up where the encounter panel had its answers.
    armPressGrace(SCENE_GRACE_MS);
    this.endMeeting = null;
    if (this.meeting) this.meet(this.meeting, score);
  }

  // The talk before a last fight (battle/meeting.ts). The turn is held (create), and
  // everything that is not arena is away until the fight breaks in.
  private meet(meeting: Meeting, score: string) {
    const hud = this.children.list.filter((obj) => !isArena(obj) && (obj as Phaser.GameObjects.Image).visible) as Phaser.GameObjects.Image[];
    hud.forEach((obj) => obj.setVisible(false));
    this.splitHud();
    const { headRise, footDrop } = this.opponentExtent();
    this.endMeeting = playMeeting(
      {
        scene: this,
        boss: this.opponentCrystal,
        player: this.playerCrystal,
        at: { x: this.opponentPos.x, y: this.opponentPos.y - (headRise - footDrop) / 2 },
        color: this.learned() ?? this.opponentView().color,
        speaker: this.opponentView().name,
        overscan: { x: OVERSCAN_X, y: OVERSCAN_Y },
        breaks: () => {
          this.endMeeting = null;
          music.play(score);
        },
        showHud: () => {
          this.hudAlpha = 0;
          this.hudCam?.setAlpha(0);
          hud.forEach((obj) => obj.active && obj.setVisible(true));
        },
        onDone: () => {
          this.mergeCameras();
          this.turnLock = false;
        },
      },
      meeting
    );
  }

  // Rebuilds the current page list from currentMoveIds and steps
  // movePageIndex by `delta`, wrapping around -- the actual redraw happens
  // inside drawMoveMenu, called fresh each time so a mid-battle change to
  // currentMoveIds (there isn't one today, but drawMoveMenu already takes
  // moveIds as a parameter rather than assuming it's static) is picked up
  // automatically. A no-op while turnLock is held (mid-swing, and also true
  // for the rest of the scene's life once a KO ends the battle --
  // resolveHit's win/lose branch returns before ever releasing it, see
  // runNextSlot's own comment) or if there's only one page to begin with,
  // same guard `addMoveButton` already applies to clicks. Paging between
  // move kinds while the menu is live on one of the round's own player slots
  // is exactly what the arrows are for, so the guard is on the lock rather
  // than on being between rounds. `!this.moveMenu`
  // is a second, explicit belt-and-suspenders check -- endBattle destroys
  // it -- so a Left/Right press after the results screen is up can never
  // resurrect the panel even if the turnLock invariant above is ever
  // refactored away.
  private switchMovePage(delta: number) {
    if (this.turnLock || !this.moveMenu) return;
    const pageCount = this.moveMenuPages(this.currentMoveIds).length;
    if (pageCount <= 1) return;
    this.movePageIndex = (this.movePageIndex + delta + pageCount) % pageCount;
    this.drawMoveMenu(this.currentMoveIds);
  }

  // The four possible move-kind sections (DESIGN.md §4's "group moves by
  // kind"), filtered down to whichever ones actually have a usable move.
  private moveSections(allIds: string[]): MoveSection[] {
    // Each move stands there in one form.
    const quantum = this.uq?.attacks(allIds) ?? [];
    const moveIds = allIds.filter((id) => !quantum.includes(id));
    return [
      {
        label: 'ULTRAQUANTUM',
        ids: quantum.map((id) => UQ + id),
        legend: 'nothing normal stands against it',
      },
      {
        label: 'ATTACKS',
        ids: moveIds.filter(
          (id) => !ANALYTIC_MOVE_IDS.includes(id) && !ULTIMATE_MOVE_IDS.includes(id) && MOVES[id].class !== 'screening'
        ),
      },
      {
        label: 'ANALYTIC',
        ids: moveIds.filter((id) => ANALYTIC_MOVE_IDS.includes(id)),
        legend: '★ right doubles it, wrong halves it',
      },
      {
        label: 'ULTIMATE',
        ids: moveIds.filter((id) => ULTIMATE_MOVE_IDS.includes(id)),
        legend: '★★★ all three right or no hit',
      },
      {
        label: 'CLOUDS',
        ids: moveIds.filter((id) => MOVES[id].class === 'screening'),
        legend: say('on yourself, no damage, {n} rounds', { n: STATUS_DURATION }),
      },
    ].filter((s) => s.ids.length > 0);
  }

  // moveSections() split so no single page ever holds more than
  // MOVE_MENU_MAX_ROWS moves -- a section within the cap stays one page,
  // unchanged. An oversized one splits into evenly-sized pages sharing the
  // section's own label -- `chernSuperconductor` (electron/phonon/higgs/
  // chiral/majorana, the broadest single main type's own MOVE_COMPATIBILITY
  // list) is the one form whose ATTACKS section needs this today, once every
  // matching move is unlocked, splitting its 5 moves into two pages (3 + 2).
  // The header's own "(i/N)" page count already disambiguates "ATTACKS" page
  // 1 from page 2, the same way a paginated candidate list elsewhere in the
  // game numbers its pages, rather than needing a second label scheme of its
  // own. On a handheld a page holds one move fewer, so that every row can be
  // as tall as a finger needs (ui/touch.ts).
  private moveMenuPages(moveIds: string[]): MoveSection[] {
    const most = isHandheldDevice() ? MOVE_MENU_MAX_ROWS - 1 : MOVE_MENU_MAX_ROWS;
    return this.moveSections(moveIds).flatMap((section) => {
      if (section.ids.length <= most) return [section];
      const pageCount = Math.ceil(section.ids.length / most);
      const perPage = Math.ceil(section.ids.length / pageCount);
      const pages: MoveSection[] = [];
      for (let i = 0; i < section.ids.length; i += perPage) {
        pages.push({ label: section.label, ids: section.ids.slice(i, i + perPage), legend: section.legend });
      }
      return pages;
    });
  }

  // A dedicated docked panel, bottom-right, sized to fit however many moves
  // are on the current page (getBattleMoves -- the player's learned moves
  // intersected with what their current crystal form's physics supports),
  // instead of scattering individually positioned buttons across the field.
  //
  // Move menu matchup info (DESIGN.md §4): each ordinary attack button also
  // shows the move's power and, against *this* opponent, whether the
  // opponent has no natural way to host it at all -- the "quasiparticle
  // mismatch" double-damage rule, the sole type-interaction term in battle,
  // marked !! 2x -- previously only visible after the hit landed in the
  // battle log, so a first-time player had no way to plan a move before
  // swinging. Kondo's self-buff moves show neither (see moveButtonContent),
  // since they never deal damage or mismatch at all.
  //
  // Shows exactly one page at a time (DESIGN.md §4's "group moves by kind"
  // -- physics-gated attacks, Landau's two answer-gated Analytic moves,
  // and Kondo's currently-active self-buff move work differently enough
  // that a flat list blurred the distinction), paged with on-screen ◀/▶
  // arrows and the Left/Right keys (movePageIndex/switchMovePage) -- a
  // move-kind section only produces a page at all if it has at least one
  // usable move, so a player with none of Landau's moves bought or no
  // Kondo move active never sees an empty page, and the pager itself is
  // hidden entirely if there's only one page to begin with. Every page holds
  // at most MOVE_MENU_MAX_ROWS moves (moveMenuPages splits a larger section
  // into several same-label pages instead), so the vertical budget below
  // binds only on a page of long labels at the largest text preset and every
  // other page renders at the setting's own font size. Called again
  // (destroying the old container first) on every page switch, not just once
  // at battle start.
  //
  // Bottom-anchored: the panel's bottom edge is fixed
  // (FIELD_H - MENU_BOTTOM_MARGIN) and its top edge is derived from however
  // tall the current page's content actually is, rather than a fixed top the
  // panel only ever grows downward from. Since the real content height isn't
  // known until every line/row has been laid out, and every line here is
  // positioned in absolute field coordinates (not container-local, so a
  // button's `pointerdown` handler keeps working exactly like every other
  // interactive text in the scene), this runs the same title/legend/header
  // layout twice: a throwaway measurement pass (destroyed immediately,
  // mirroring the measurement pattern moveButtonContent's own width-fit used
  // to use) that exists only to learn the real chrome/row height so
  // MENU_TOP can be computed, then the real render pass at the now-known
  // absolute y.
  private drawMoveMenu(moveIds: string[]) {
    this.moveMenu?.destroy(true);
    const scale = fontScale(this);
    // Title/legend are capped the same way the section header below already
    // is (headerScale) -- letting them scale all the way to the 2x 'Large'
    // preset would eat directly into the row budget below, since both feed
    // into the panel's own chrome height.
    const chromeScale = Math.min(scale, 1.35);
    const headerScale = Math.min(scale, 1.15);

    const container = this.add.container(0, 0).setDepth(30);
    this.moveMenu = container;

    const legendStyle = {
      fontSize: `${Math.round(10 * chromeScale)}px`,
      wordWrap: { width: MENU_WIDTH - 12 },
      lineSpacing: 2,
    };

    if (moveIds.length === 0) {
      const empty = this.add
        .text(MENU_X + MENU_WIDTH / 2, MENU_BOTTOM - 8, 'No usable moves', {
          fontSize: fontPx(this, 11),
          color: '#cfd8ff',
          align: 'center',
          wordWrap: { width: MENU_WIDTH - 16 },
        })
        .setOrigin(0.5, 1);
      container.add(empty);
      const height = empty.height + 16;
      const bg = addPanelFrame(this, MENU_X, MENU_BOTTOM - height, MENU_WIDTH, height, MENU_BORDER).setOrigin(0, 0);
      container.addAt(bg, 0);
      return;
    }

    const pages = this.moveMenuPages(moveIds);
    if (this.movePageIndex >= pages.length) this.movePageIndex = 0;
    const section = pages[this.movePageIndex];
    const showPager = pages.length > 1;
    const headerLabelText = showPager ? `${tr(section.label)} (${this.movePageIndex + 1}/${pages.length})` : section.label;

    const HEADER_LEGEND_GAP = 1; // between the header's label and its own legend sub-line
    const HEADER_ROWS_GAP = 3; // from the header (or its legend) down to the first move row
    const headerStyle = { fontSize: `${Math.round(15 * headerScale)}px`, fontStyle: 'bold' as const };
    const arrowStyle = { fontSize: `${Math.round(MENU_ARROW_PX * headerScale)}px`, fontStyle: 'bold' as const };
    const sectionLegendStyle = { fontSize: legendStyle.fontSize };

    // --- Measurement pass: throwaway Text objects, destroyed immediately,
    // just to learn how tall this page's chrome (title/legend/header/pager/
    // section-legend) and rows actually render at the current text-size
    // setting -- see this method's own comment for why the panel being
    // bottom-anchored means this has to happen before anything permanent
    // can be positioned.
    const marked = section.ids.some((id) => this.moveButtonContent(id).value.startsWith('!!'));
    const measureLegend = marked ? this.add.text(0, 0, MENU_LEGEND, legendStyle) : null;
    const legendH = measureLegend ? measureLegend.height + 6 : 0;
    measureLegend?.destroy();
    const rowsTop = 10;

    const measureHeader = this.add.text(0, 0, headerLabelText, headerStyle);
    const measureArrow = showPager ? this.add.text(0, 0, TURN_BACK, arrowStyle) : null;
    const measureSectionLegend = section.legend ? this.add.text(0, 0, section.legend, sectionLegendStyle) : null;
    let headerTotalH = Math.max(measureHeader.height, measureArrow?.height ?? 0) + HEADER_ROWS_GAP;
    if (measureSectionLegend) headerTotalH += measureSectionLegend.height + HEADER_LEGEND_GAP;
    measureHeader.destroy();
    measureArrow?.destroy();
    measureSectionLegend?.destroy();

    // Rows are sized to their content, and the panel to its rows: each move
    // button is exactly as tall as its own label (one line, or two for a
    // genuinely long one) plus its padding, stacked MOVE_ROW_GAP apart, so
    // the panel holds its moves and nothing else. The text-size setting
    // asks for `desiredPx`; the budget the panel is allowed to grow into
    // (MENU_MIN_TOP down to FIELD_H - MENU_BOTTOM_MARGIN, minus the chrome
    // above) is the hard cap it can never grow past. Measured with a
    // Text in the buttons' own style (moveButtonStyle) that is never drawn rather than
    // assumed, and shrunk in whole-pixel steps -- uniformly across the page,
    // every row sharing one btnPx -- until every label on this page wraps to
    // two lines or fewer, none of its words is wider than its line, *and* the
    // rows as measured fit the budget. Since a
    // page never holds more than MOVE_MENU_MAX_ROWS moves (moveMenuPages
    // splits anything larger), the budget binds only on a page of long
    // labels at the largest preset, and everything else renders at the
    // setting's own size. Verified against a live browser render (headless-
    // Chromium harness, DEVELOPMENT.md) at every text-size preset with a form
    // carrying every attack class at once (the worst case any
    // MOVE_COMPATIBILITY entry can reach) and with Skłodowska-Curie's Ultimate
    // moves tuned to 'heavyFermion' (the longest quasiparticle name) and
    // mismatched against the opponent -- no page overflows the field, and no
    // label reaches a 3rd line, at any preset.
    const budget = MENU_BOTTOM - MENU_MIN_TOP;
    const chromeH = rowsTop + headerTotalH + legendH + 8; // +8 matches the panel's own trailing bottom pad below
    const avail = budget - chromeH;

    let padY = 5;
    const desiredPx = Math.round(MOVE_BUTTON_PX * scale);
    let btnPx = desiredPx;
    const contents = section.ids.map((moveId) => this.moveButtonContent(moveId));
    const power = measureOnly(this.add.text(0, 0, '', moveValueStyle(btnPx)));
    // With the plate from the start, which is what gives a label the face of a button (ui/gameFont.ts).
    const name = measureOnly(this.add.text(0, 0, '', moveButtonStyle(btnPx, 0, 0)));
    // The rows at this size of the text, with no room above and below yet. `accents` is what the
    // dots of an Ä need above the name (ui/translatedText.ts), and it counts toward that room.
    const measureRows = () =>
      contents.map(({ text, value }) => {
        power.setStyle(moveValueStyle(btnPx)).setText(value);
        const style = moveButtonStyle(btnPx, 0, power.width);
        name.setText('').setStyle(style).setPadding(style.padding as Phaser.Types.GameObjects.Text.TextPadding).setText(text);
        const { top: accents } = name.padding as { top: number };
        // A single word is never broken, so one longer than its line runs on
        // over the power beside it.
        return { name: name.height - accents, accents, power: power.height, lines: name.getWrappedText().length, tooWide: name.width > MOVE_ROW_W };
      });
    let measured = measureRows();
    const layoutRows = () => {
      // An ultraquantum attack has its price under its power.
      const heights = measured.map((row) => Math.max(row.name + Math.max(row.accents, padY) + padY, row.power + 2 * padY));
      const total = heights.reduce((sum, h) => sum + h, 0) + MOVE_ROW_GAP * (heights.length - 1);
      return { heights, lines: Math.max(...measured.map((row) => row.lines)), tooWide: measured.some((row) => row.tooWide), total };
    };
    let rows = layoutRows();
    // Floored at 9px -- legibility wins over both guarantees below that
    // floor, on the assumption a label long enough to still wrap 3 lines at
    // 9px never actually occurs (verified for every current move/tag
    // combination, see above). A future move whose tuned name is long enough
    // to break that assumption would need this floor revisited, not just a
    // bigger MENU_WIDTH.
    while (btnPx > 9 && (rows.lines > 2 || rows.tooWide || rows.total > avail)) {
      btnPx -= 1;
      measured = measureRows();
      rows = layoutRows();
    }
    power.destroy();
    name.destroy();

    // What is left of the budget goes to the rows on a handheld, up to the
    // height a finger needs.
    while (isHandheldDevice() && Math.min(...rows.heights) < TAP) {
      padY += 1;
      const roomier = layoutRows();
      if (roomier.total > avail) {
        padY -= 1;
        break;
      }
      rows = roomier;
    }

    const height = chromeH + rows.total;
    const menuTop = MENU_BOTTOM - height;

    // --- Render pass: identical layout math to the measurement pass above,
    // now building the real, permanent, absolutely-positioned elements at
    // the now-known menuTop.
    const bg = addPanelFrame(this, MENU_X, menuTop, MENU_WIDTH, height, MENU_BORDER).setOrigin(0, 0);
    container.addAt(bg, 0);

    if (marked) {
      const legend = this.add
        .text(MENU_X + MENU_WIDTH / 2, menuTop + height - 8, MENU_LEGEND, {
          ...legendStyle,
          color: REFERENCE_BLUE_GREY_HEX,
          align: 'center',
        })
        .setOrigin(0.5, 1);
      container.add(legend);
    }

    let rowY = menuTop + rowsTop;
    let pagerRowH = 0;
    if (showPager) {
      // The glyph is drawn at arrowStyle's size; what is clicked is its frame
      // grown by MENU_ARROW_HIT_PAD above and below and twice that to
      // the sides (a hit area in the Text's
      // own local space, which Phaser measures from its top-left whatever
      // its origin), so the target is far larger than the glyph without the
      // header row growing to hold it.
      const arrow = (x: number, glyph: string, delta: number) => {
        const t = this.add.text(x, rowY, glyph, { ...arrowStyle, color: GOLD_ACCENT_HEX }).setOrigin(0.5, 0);
        const hit = new Phaser.Geom.Rectangle(
          -2 * MENU_ARROW_HIT_PAD,
          -MENU_ARROW_HIT_PAD,
          t.width + 4 * MENU_ARROW_HIT_PAD,
          t.height + 2 * MENU_ARROW_HIT_PAD
        );
        t.setInteractive({ hitArea: hit, hitAreaCallback: Phaser.Geom.Rectangle.Contains, useHandCursor: true }).on('pointerdown', () =>
          this.switchMovePage(delta)
        );
        container.add(t);
        return t;
      };
      const leftArrow = arrow(MENU_X + 18, TURN_BACK, -1);
      const rightArrow = arrow(MENU_X + MENU_WIDTH - 18, TURN_ON, 1);
      pagerRowH = Math.max(leftArrow.height, rightArrow.height);
    }
    const headerLabel = this.add
      .text(MENU_X + MENU_WIDTH / 2, rowY, headerLabelText, { ...headerStyle, color: GOLD_ACCENT_HEX })
      .setOrigin(0.5, 0);
    container.add(headerLabel);
    // The arrow glyphs render at a larger px than the header label, so
    // advancing by the label's own height alone would let the taller arrows
    // bleed into the first move row -- advance by whichever is taller.
    rowY += Math.max(headerLabel.height, pagerRowH);
    if (section.legend) {
      const legendLine = this.add
        .text(MENU_X + MENU_WIDTH / 2, rowY, section.legend, { ...sectionLegendStyle, color: REFERENCE_BLUE_GREY_HEX })
        .setOrigin(0.5, 0);
      container.add(legendLine);
      rowY += legendLine.height + HEADER_LEGEND_GAP;
    }
    rowY += HEADER_ROWS_GAP;

    // Each button sits in a row exactly its own height, MOVE_ROW_GAP below
    // the one before -- the rows were measured in the buttons' own style, so
    // this is the same stack the measurement pass priced.
    let y = rowY;
    section.ids.forEach((moveId, i) => {
      const h = rows.heights[i];
      this.addMoveButton(container, moveId, y + h / 2, btnPx, padY, h);
      y += h + MOVE_ROW_GAP;
    });
  }

  // The button label text and its color -- shared by addMoveButton (the
  // real interactive button) below. Kondo's self-buff moves (KONDO_MOVE_IDS)
  // get their own early return: no mismatch check (they never attack, so
  // canHost doesn't apply -- calling it here would read every one of them
  // as mismatched, since 'screening' is deliberately off every type's
  // MOVE_COMPATIBILITY list) and no power number (never read as damage, see
  // MOVES' own comment), just moveDisplayName's own fallback for a
  // 'screening'-class move (its fixed name plus Feynman's level prefix, see
  // that function's own comment for why it can't read tunedMoveDisplayName
  // directly here).
  //
  // `text` is the name at the left of the row and `value` what it is worth at
  // the right: the power with the mismatch tag before it, or how long a buff
  // lasts, and under it what an ultraquantum one takes from the meter. Only a genuinely long name (a long tuned name plus an Ultimate's
  // ★★★) breaks onto a second line. Always the player's own move menu, so Feynman's level prefix/
  // effective power apply unconditionally here (unlike resolveHit's own
  // isPlayer-gated read, see that method's own comment).
  private moveButtonContent(moveId: string): { text: string; value: string; color: string } {
    if (this.uq && moveId.startsWith(UQ)) {
      const id = moveId.slice(UQ.length);
      const advantage = this.uq.advantage(id, (carried) => this.opponentHosts(carried));
      return { text: this.uq.nameOf(true, id, ''), value: this.uq.worth(id, advantage), color: advantage ? '#ffaa44' : STORY_LAVENDER_HEX };
    }
    if (KONDO_MOVE_IDS.includes(moveId)) {
      return { text: moveDisplayName(this.game.registry, moveId), value: say('{n} rounds', { n: STATUS_DURATION }), color: STATUS_PILL_COLOR };
    }
    const mismatch = !this.opponentHosts(getTunedMoveClass(this.game.registry, moveId));
    let stars = '';
    let color = ON_BUTTON;
    if (ANALYTIC_MOVE_IDS.includes(moveId)) {
      stars = ' ★';
      color = GOLD_ACCENT_HEX;
    }
    if (ULTIMATE_MOVE_IDS.includes(moveId)) {
      stars = ' ★★★';
      color = '#ff66ff';
    }
    if (mismatch) {
      color = '#ffaa44';
    }
    const displayName = moveDisplayName(this.game.registry, moveId);
    const power = Math.round(effectiveMovePower(this.game.registry, moveId));
    return { text: `${displayName}${stars}`, value: `${mismatch ? '!!2x  ' : ''}${say('Pwr {power}', { power })}`, color };
  }

  // One move button -- factored out of drawMoveMenu so the per-section loop
  // above doesn't duplicate the click-handler logic three times over.
  private addMoveButton(container: Phaser.GameObjects.Container, rowId: string, centerY: number, btnPx: number, padY: number, rowH: number) {
    const ultraquantum = rowId.startsWith(UQ);
    const moveId = ultraquantum ? rowId.slice(UQ.length) : rowId;
    const move = MOVES[moveId];
    const { text, value, color } = this.moveButtonContent(rowId);
    const left = MENU_X + (MENU_WIDTH - MOVE_ROW_W) / 2;
    const power = this.add
      .text(left + MOVE_ROW_W - MOVE_ROW_PAD, centerY + Math.round(btnPx * PLATE_LABEL_DROP), value, { ...moveValueStyle(btnPx), color })
      .setOrigin(1, 0.5);
    const sign = moveSignSize(btnPx);
    const moveClass = KONDO_MOVE_IDS.includes(moveId) ? 'screening' : getTunedMoveClass(this.game.registry, moveId);
    const icon = makeMoveIcon(this, moveClass, sign, left + MOVE_ROW_PAD + sign / 2, centerY);
    const btn = this.add
      .text(left, centerY, text, { ...moveButtonStyle(btnPx, padY, power.width), color })
      .setOrigin(0, 0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        if (this.turnLock || inPressGrace()) return;
        if (ultraquantum && !this.uq?.canPay(moveId)) {
          this.uq?.tooDear(moveId);
          return;
        }
        if (ANALYTIC_MOVE_IDS.includes(moveId)) {
          this.turnLock = true;
          this.showAnalyticQuestion(move, (bonusMultiplier) => {
            this.turnLock = false;
            this.playerAttack(moveId, bonusMultiplier, ultraquantum);
          });
        } else if (ULTIMATE_MOVE_IDS.includes(moveId)) {
          this.turnLock = true;
          this.showUltimateQuestions(move, (allCorrect) => {
            this.turnLock = false;
            this.playerAttack(moveId, allCorrect ? 1 : 0, ultraquantum);
          });
        } else {
          this.playerAttack(moveId, 1, ultraquantum);
        }
      });
    // A name of one line stands in the middle of a higher row.
    if (rowH > btn.height) btn.setPadding({ ...btn.padding, top: (btn.padding.top ?? padY) + (rowH - btn.height) / 2 });
    btn.setFixedSize(MOVE_ROW_W, rowH).setData(ATTACK_ROW, rowId);
    if (ultraquantum) mayGiveNothing(btn, () => !this.uq?.canPay(moveId));
    // Part of the button to the eye, so they dim with it (update).
    [icon, power].forEach((part) => part.setData('dims', true));
    container.add([btn, icon, power]);
  }

  // The question panel an analytic move (Landau's `skyfallBeam`/`groundEruption`,
  // §5) opens before it resolves -- turnLock is already true by
  // the time this is called (the move button handler sets it before
  // calling this), so no other move/menu interaction can happen underneath
  // it. Both options lead to `onAnswered`, which the caller uses to release
  // turnLock and re-enter the normal attack flow via playerAttack -- there
  // is no third way out (no cancel), so every path this panel can take
  // ends in the lock being released, same invariant playerAttack/resolveHit
  // already rely on.
  private showAnalyticQuestion(move: Move, onAnswered: (bonusMultiplier: number) => void) {
    // Every world reached in any epoch: a new epoch sends the player back to
    // World 1, and a topic once met stays askable.
    const question = getQuestion(ANALYTIC_QUESTIONS, everVisitedWorlds(this.game.registry));
    this.renderQuestionPanel({
      title: moveDisplayName(this.game.registry, move.id),
      titleColor: GOLD_ACCENT_HEX,
      prompt: question.prompt,
      options: [
        { text: question.correct, correct: true },
        { text: question.incorrect, correct: false },
      ],
      onPick: (correct) => onAnswered(correct ? ANALYTIC_CORRECT_MULTIPLIER : ANALYTIC_WRONG_MULTIPLIER),
    });
  }

  // Shared panel builder for showAnalyticQuestion's single question and
  // showUltimateQuestions' 3-question streak -- both are otherwise the same
  // title/prompt/two-shuffled-answers layout on a bordered rectangle, just
  // with a different title, color and onPick outcome. The panel takes the
  // field: QUESTION_PANEL_W wide, centred vertically, and the move menu is
  // hidden for as long as it is up. A question is the one thing on screen
  // while it is asked (turnLock already holds every other input), so nothing
  // else needs the room, and the text is drawn at the player's own text-size
  // preset rather than capped below it. The menu is hidden rather than
  // destroyed, so the page it was on comes back as it was, and it is shown
  // again as the panel closes, on a right pick at once and on a wrong one after the right
  // answer was shown (panels/rightAnswer.ts), before onPick runs: whatever the answer
  // leads to finds the menu in place, and an Ultimate's next question, which
  // onPick opens synchronously, hides it again before a frame is drawn.
  // The title's length varies a lot at runtime: Feynman's level prefix
  // ('Infinite') plus whichever quasiparticle the move is tuned to (e.g.
  // 'Heavy Fermion') can produce "Infinite Heavy Fermion Meteor, question
  // 3 of 3", so the title wraps like the prompt below it. If the measured panel
  // still doesn't fit between QUESTION_PANEL_MARGIN and the field's bottom
  // edge -- a long prompt/answer pair on top of a long title at the Large
  // preset -- the whole panel shrinks in fixed steps down to a floor where
  // the 12px body text bottoms out at 9px, the same floor
  // HubScene.renderMaterialdexPanel's own blurb-shrink loop uses.
  private renderQuestionPanel(params: {
    title: string;
    titleColor: string;
    prompt: string;
    options: { text: string; correct: boolean }[];
    onPick: (correct: boolean) => void;
  }) {
    const { title, titleColor, prompt, options, onPick } = params;
    const panelWidth = QUESTION_PANEL_W;
    const contentWidth = panelWidth - 60;
    const shuffled = Phaser.Utils.Array.Shuffle(options.slice());
    this.moveMenu?.setVisible(false);
    this.setScrim(true);

    // Laid out from y = 0 inside the container, which is then moved down to
    // wherever a panel of the measured height sits centred in the field.
    const attempt = (scale: number) => {
      const container = this.add.container(0, 0).setDepth(100);
      let y = 16;

      const titleText = this.add
        .text(FIELD_W / 2, y, title, {
          fontSize: `${Math.round(15 * scale)}px`,
          color: titleColor,
          fontStyle: 'bold',
          align: 'center',
          wordWrap: { width: contentWidth },
        })
        .setOrigin(0.5, 0);
      container.add(titleText);
      y += titleText.height + 8;

      const promptText = makeQuestionText(this, FIELD_W / 2, y, prompt, {
        fontSizePx: 12 * scale,
        color: '#ffffff',
        wrapWidth: contentWidth,
      });
      container.add(promptText);
      y += promptText.height + 14;

      const close = (correct: boolean) => {
        container.destroy(true);
        this.setScrim(false);
        this.moveMenu?.setVisible(true);
        onPick(correct);
      };
      const buttons = shuffled.map((opt) => {
        const btn = this.addAnswerButton(container, y, opt.text, scale, contentWidth, () => {
          if (inPressGrace()) return;
          playAnswerSfx(opt.correct);
          if (opt.correct) close(true);
          else showRightAnswer(this, container, buttons[shuffled.findIndex((o) => o.correct)], () => close(false));
        });
        y += btn.height + 8;
        return btn;
      });

      const panelHeight = y + 10;
      return { container, panelHeight };
    };

    let scale = fontScale(this);
    let { container, panelHeight } = attempt(scale);
    while (panelHeight > FIELD_H - 2 * QUESTION_PANEL_MARGIN && scale > 0.75) {
      container.destroy(true);
      scale = Math.max(0.75, scale - 0.1);
      ({ container, panelHeight } = attempt(scale));
    }
    const top = Math.max(QUESTION_PANEL_MARGIN, Math.round((FIELD_H - panelHeight) / 2));
    container.setY(top);

    const panel = addPanelFrame(this, FIELD_W / 2, panelHeight / 2, panelWidth, panelHeight, MENU_BORDER);
    container.addAt(panel, 0);
    // An Ultimate's next question opens inside the click that answered the
    // last one, with its buttons about where the last ones stood: the second
    // press of a double-click would answer it unread.
    armPressGrace();
  }

  // The three read-me panels of a battle (a question, a finale stage's
  // screen, the closing summary) are modal, and each stands over a field of
  // lit crystals: the same dark layer the overworld and the Lab put under a
  // panel (scenes/panels/scrim.ts) goes under these, on the HUD side of the
  // camera split so it covers the canvas at any arena zoom. One at a time, so
  // a chain of questions hands the layer on rather than stacking it.
  private setScrim(on: boolean) {
    this.scrim?.destroy();
    this.scrim = on ? addScrim(this) : undefined;
  }

  // An answer button. A label carrying a formula (ui/mathtext.ts) is typeset
  // onto a drawn plate with an explicit hit area, since a container has
  // neither a text background nor input bounds of its own; a label without
  // one stays a plain text button. Both are built fresh at whatever `scale`
  // renderQuestionPanel's shrink-to-fit has reached, so the panel keeps its
  // overflow safety valve either way.
  private addAnswerButton(
    container: Phaser.GameObjects.Container,
    y: number,
    label: string,
    scale: number,
    width: number,
    onClick: () => void
  ) {
    if (hasMath(label)) {
      const formulaBtn = makeFormulaButton(
        this,
        FIELD_W / 2,
        y,
        label,
        {
          fontSizePx: 12 * scale,
          color: ON_BUTTON,
          wrapWidth: width,
          backgroundColor: PLATE_BUTTON,
          padX: 10,
          padY: isHandheldDevice() ? 9 : 5,
        },
        onClick
      );
      container.add(formulaBtn);
      return formulaBtn;
    }
    const btn = this.add
      .text(FIELD_W / 2, y, label, {
        fontSize: `${Math.round(12 * scale)}px`,
        fontFamily: GAME_FONT_FAMILY,
        color: ON_BUTTON,
        backgroundColor: PLATE_BUTTON,
        padding: { x: 10, y: 5 },
        align: 'center',
        wordWrap: { width },
      })
      .setOrigin(0.5, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', onClick);
    container.add(forFinger(btn));
    return btn;
  }

  // The three-question gate an Ultimate move (Skłodowska-Curie's two moves,
  // §5) opens before it resolves -- turnLock is already true by the time
  // this is called (the move button handler sets it before calling this),
  // same invariant showAnalyticQuestion relies on. Unlike Analytic's single
  // question, ALL 3 must be answered correctly for the move to land at all --
  // stops at the first wrong answer rather than forcing the player through
  // all 3 regardless, since the outcome (whiff) is already decided at that
  // point. Every path through this panel ends in onAnswered being called
  // exactly once, which the caller uses to release turnLock and re-enter the
  // normal attack flow via playerAttack (bonusMultiplier 1 or 0) -- same
  // "no third way out" invariant showAnalyticQuestion already relies on.
  private showUltimateQuestions(move: Move, onAnswered: (allCorrect: boolean) => void) {
    const length = 3;
    let index = 0;

    const askNext = () => {
      if (index >= length) {
        onAnswered(true);
        return;
      }
      const question = getQuestion(ULTIMATE_QUESTIONS);
      index += 1;
      this.renderQuestionPanel({
        title: say('{move}, question {n} of {of}', { move: moveDisplayName(this.game.registry, move.id), n: index, of: length }),
        titleColor: '#ff66ff',
        prompt: question.prompt,
        options: [
          { text: question.correct, correct: true },
          { text: question.incorrect, correct: false },
        ],
        onPick: (correct) => {
          if (!correct) {
            onAnswered(false);
            return;
          }
          askNext();
        },
      });
    };

    askNext();
  }

  // The arena is the place on the map where the fight started: the overworld's own
  // land, drawn from there into a clearing (battle/arenaLand.ts), under the
  // world's painted sky. It is drawn once per battle and baked into one texture
  // (art/bake.ts), so a frame pays for one image. The haze and the
  // shade at the frame's corners stay live above it.
  private skyTop = 0;
  private airTones = { sky: 0, shade: 0 };
  private drawBackground() {
    const biome = this.place?.source.biome ?? getBiome(this.world);
    const lastArena = this.uq?.last?.arena(this);
    if (lastArena) {
      this.backdropImage = this.arena(lastArena);
      this.drawArenaShadows();
      return;
    }
    const paintedFrom = this.children.length;
    this.paintArenaSky('arena-sky', ARENA_X0, ARENA_W);
    const stars = this.arena(this.look?.layer(this) ?? this.add.graphics());
    const { ground, ...land } = addArenaLand(this, this.world, (this.place ??= somePlace(this.world, arenaZoom(this.game.registry))), this.playerMaterial.color, FROZEN_NOW, this.look);
    const { air, horizonY } = land;
    this.arenaGround = ground;
    this.drawArenaStars(stars, land, ARENA_X0, ARENA_W);
    this.backdropImage = this.bakeArena(BACKDROP_TEXTURE, this.children.list.slice(paintedFrom), ARENA_X0, ARENA_W);
    this.drawArenaHaze(air, horizonY);
    this.skyTop = (this.look?.skyEnd ?? skyEnd)(this.world);
    this.airTones = { sky: air, shade: this.look?.shade.color ?? biome.skyTop };
    addFrameShade(this, this.airTones.shade, this.look?.shade.strength).setDepth(0);
    this.drawArenaShadows();
  }

  private arenaGround?: ArenaGround;
  private paintArenaSky(key: string, x: number, w: number) {
    const biome = this.place?.source.biome ?? getBiome(this.world);
    const beside = x === ARENA_X0 ? undefined : { from: x, to: x + w };
    const sky = { world: this.world, biome, x0: ARENA_X0, x1: ARENA_X0 + ARENA_W, top: -OVERSCAN_Y, horizonY: ARENA_HORIZON_Y, sunX: ARENA_SUN_X, beside };
    return this.arenaPainting(key, x, -OVERSCAN_Y, w, OVERSCAN_Y + ARENA_HORIZON_Y + 14, (ctx) => (this.look?.paintSky ?? paintSky)(ctx, sky));
  }

  // The star network that the last four worlds carry (art/stars.ts).
  private drawArenaStars(stars: Phaser.GameObjects.Graphics, { air, horizonY }: { air: number; horizonY: number }, x: number, w: number) {
    if (!this.place?.country) drawStarNetwork({ g: stars, world: this.world, horizonY, now: FROZEN_NOW, x0: x, x1: x + w, top: ARENA_SKY.top, target: this.look?.held ?? air, out: this.world === STARS_FROM_WORLD ? 0 : 1 });
  }

  private bakeArena(key: string, layers: Phaser.GameObjects.GameObject[], x: number, w: number) {
    for (const layer of layers) this.arena(layer);
    return this.arena(bakeLayers(this, key, layers, { x, y: -OVERSCAN_Y, w, h: FIELD_H + OVERSCAN_Y * 2 }, ARENA_ZOOM_OUT));
  }

  // The arena past the right edge of its painting, as far as `to`, for the camera of an
  // ultraquantum attack (ultraquantum/wideArena.ts). It is made in steps, and lies under the
  // painting by a little, so that no line shows between them.
  private *paintBeside(to: number): Steps<Phaser.GameObjects.Image | null> {
    const ground = this.arenaGround;
    if (!ground || !goesOn(ground)) return null;
    const x = ARENA_X0 + ARENA_W - 2;
    const w = to - x;
    const sky = this.paintArenaSky('arena-sky-beside', x, w);
    const stars = this.arena(this.look?.layer(this) ?? this.add.graphics());
    for (const layer of [sky, stars]) layer.setVisible(false);
    yield;
    const land = yield* aside(landBeside(this, ground, this.playerMaterial.color, FROZEN_NOW, this.look, x, to));
    this.drawArenaStars(stars, land, x, w);
    yield* outOfView(land.layers);
    const layers = [sky, stars, ...land.layers];
    for (const layer of [sky, stars]) layer.setVisible(true);
    return this.bakeArena(`${BACKDROP_TEXTURE}-beside`, layers, x, w);
  }

  private opponentShadow: Phaser.GameObjects.Image | null = null;
  private drawArenaShadows() {
    // A mirage brings the light it stands in.
    if (!this.uq?.foe) this.opponentShadow = this.softShadow(this.opponentPos.x, this.opponentPos.y + SHADOW_DROP, 150, 40);
    this.softShadow(PLAYER_POS.x, PLAYER_POS.y + SHADOW_DROP, 172, 46);
  }

  // The shadow under a crystal: dark at the point it hovers over and gone at
  // its edge.
  private softShadow(x: number, y: number, w: number, h: number): Phaser.GameObjects.Image {
    if (!this.textures.exists('soft-shadow')) {
      addPaintedTexture(this.textures, 'soft-shadow', 256, 64, (ctx) => {
        ctx.scale(1, 0.25);
        const spot = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
        spot.addColorStop(0, 'rgba(6,8,16,0.62)');
        spot.addColorStop(0.45, 'rgba(6,8,16,0.4)');
        spot.addColorStop(0.8, 'rgba(6,8,16,0.1)');
        spot.addColorStop(1, 'rgba(6,8,16,0)');
        ctx.fillStyle = spot;
        ctx.fillRect(0, 0, 256, 256);
      });
    }
    return this.arena(this.add.image(x, y, 'soft-shadow').setDisplaySize(w, h));
  }

  // A painting laid on the arena, from (x, y) down.
  private arenaPainting(key: string, x: number, y: number, w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) {
    const image = addPainting(
      this,
      key,
      w,
      h,
      (ctx) => {
        ctx.translate(-x, -y);
        paint(ctx);
      },
      { onGpu: true }
    );
    return this.arena(image.setPosition(x, y));
  }

  // Two slow banks of air drifting along the horizon, since still air over a still
  // landscape reads as a painting of one.
  private drawArenaHaze(air: number, horizonY: number) {
    const bank1 = this.arena(this.add.ellipse(FIELD_W * 0.28, horizonY - 12, 520, 46, air, 0.11));
    const bank2 = this.arena(this.add.ellipse(FIELD_W * 0.74, horizonY + 4, 600, 34, air, 0.13));
    this.tweens.add({ targets: bank1, x: bank1.x + 54, duration: 21000, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.tweens.add({ targets: bank2, x: bank2.x - 44, duration: 26000, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  }

  private bobCrystal(container: Phaser.GameObjects.Container, baseY: number) {
    this.tweens.add({
      targets: container,
      y: baseY - 6,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private updateBars() {
    this.opponentPlate?.setHp(this.opponentHp / this.opponentMaxHp);
    this.playerPlate?.setHp(this.playerHp / this.playerMaxHp);
  }

  // The opponent's readout. A wild gets the floating name-over-bar plate the
  // player gets in create(), centered on the opponent and floating just above
  // its own painted head; no wild ever casts a Kondo move (KONDO_MOVE_IDS), so
  // that plate reserves no room for a status pill. A rival gets the boss
  // banner across the top rail instead (hud.ts's drawBossBar), whatever form
  // stands, so the finale's tallest forms never have a plate to fit over
  // their heads.
  //
  // Its own method rather than inline in create() because the plate is a
  // one-shot fitted layout (see `Nameplate.destroy`), rebuilt whole when the
  // arena's rest zoom moves the head under it (settleArenaZoom).
  private drawOpponentPlate() {
    this.opponentPlate?.destroy();
    const plateScale = Math.min(fontScale(this), 1.5);
    if (this.uq?.foe) {
      this.opponentPlate = this.uq.foe.plate(this, fontScale(this));
    } else if (this.isRival) {
      this.opponentPlate = drawBossBar(this, {
        name: this.opponentView().name,
        namePx: Math.round(15 * plateScale),
        pillPx: Math.round(14 * plateScale * 0.8),
      });
    } else {
      const head = this.hudPoint(this.opponentPos.x, this.opponentPos.y - this.opponentExtent().headRise);
      this.opponentPlate = drawNameplate(this, {
        centerX: head.x,
        headTop: head.y,
        name: this.opponentView().name,
        namePx: Math.round(14 * plateScale),
        accent: REFERENCE_BLUE_GREY,
        reserveStatus: false,
      });
    }
    this.opponentStatusLabel = this.opponentPlate.statusLabel;
  }

  // The player's own plate, floating above their head exactly the way the
  // opponent's does. Room for the Kondo status pill is reserved only when
  // this form actually has one of his moves to cast (the plate is
  // bottom-anchored, so an unreserved pill would shove the name and bar
  // upward on the turn it lands). Rebuilt whole, like the opponent's, when
  // the arena's rest zoom moves the crystal under it.
  private drawPlayerPlate() {
    this.playerPlate?.destroy();
    const boosted = this.attackMultiplier > 1;
    const head = this.hudPoint(PLAYER_POS.x, PLAYER_POS.y - PLAYER_HEAD_RISE);
    this.playerPlate = drawNameplate(this, {
      centerX: head.x,
      headTop: head.y,
      name: this.playerMaterial.name,
      namePx: Math.round(14 * Math.min(fontScale(this), 1.5)),
      accent: GOLD_ACCENT,
      reserveStatus: this.currentMoveIds.some((id) => KONDO_MOVE_IDS.includes(id)),
      note:
        this.attackMultiplier === 1
          ? undefined
          : {
              text: boosted ? 'Attack boosted!' : 'Attack weakened...',
              color: boosted ? '#88ff88' : '#ff8888',
              px: Math.round(12 * Math.min(fontScale(this), 1.5)),
            },
    });
    this.playerStatusLabel = this.playerPlate.statusLabel;
  }

  // What the bars, the menu and the log take of the screen, for a figure that keeps its lights
  // out from under them (ultraquantum/thought.ts). The menu and the log count as high as they
  // can grow, since they change with each page and each line.
  private coveredByHud(): Phaser.Geom.Rectangle[] {
    const { Rectangle } = Phaser.Geom;
    const plates = [this.playerPlate, this.opponentPlate].flatMap((plate) => (plate ? [plate.box, ...(plate.statusLabel.text ? [plate.statusLabel.getBounds()] : [])] : []));
    return [
      ...plates,
      new Rectangle(0, 0, BOSS_BAR_LEFT, this.turnPreviewRow ? turnPreviewBottom(this.turnPreviewRow) : 0),
      new Rectangle(MENU_X, MENU_MIN_TOP, FIELD_W - MENU_X, FIELD_H - MENU_MIN_TOP),
      new Rectangle(0, LOG_MIN_TOP, MENU_X, FIELD_H - LOG_MIN_TOP),
      ...(this.uq?.meterBox() ?? []),
    ];
  }

  // Where an arena point sits on the HUD at the arena's rest zoom: the main
  // camera zooms about the field's centre, so a HUD element anchored to an
  // arena object (a plate over a head) is placed through this. The identity
  // at zoom 1, which is every fight but the finale's third stage.
  private hudPoint(x: number, y: number): { x: number; y: number } {
    const z = this.arenaZoom;
    return { x: FIELD_W / 2 + (x - FIELD_W / 2) * z, y: FIELD_H / 2 + (y - FIELD_H / 2) * z };
  }

  // Holds the arena at `arenaZoom` for the rest of the fight: the HUD camera
  // is split off the way an Ultimate's pull-back splits it (pullBack), the
  // main camera eases to the rest zoom, and both plates are rebuilt over the
  // heads they now float above. The cameras are not merged back afterwards;
  // pullBack's own ease-in returns to this zoom rather than to 1.
  private settleArenaZoom(ms: number) {
    this.uq?.restsAt(this.arenaZoom);
    this.splitHud();
    this.drawOpponentPlate();
    this.drawPlayerPlate();
    this.updateBars();
    this.renderStatusLabel(false);
    this.renderStatusLabel(true);
    this.cameras.main.zoomTo(this.arenaZoom, ms, 'Sine.easeInOut', true);
  }

  // The compound that The Adapted becomes after a hit of this class. It is drawn at the cast
  // (resolveHit), so that its golem is painted while the attack is on its way, and not in the
  // frame of the swap.
  private formAgainst(moveClass: MoveClass): Material | null {
    const hostTypes = typesHosting(moveClass);
    // A quasiparticle that only the crystals of the edition host is answered with one of them.
    const known = allCrystals().filter((m) => hostTypes.includes(m.type));
    const hosts = known.length > 0 ? known : EDITION_CRYSTALS.filter((m) => hostTypes.includes(m.type));
    const others = hosts.filter((m) => m.name !== this.adaptedAs);
    return Phaser.Utils.Array.GetRandom(others.length > 0 ? others : hosts) ?? null;
  }

  private paintFormAhead({ color, variant }: Material) {
    paintBossAhead(this, color, variant, { learned: this.learned(), light: this.golemLight() });
  }

  // World 10's rival transmutation (§5/§6, DESIGN.md) -- called from
  // resolveHit's checkEndOrContinue once per player attack that lands on a
  // still-living Adapted (a whiffed Ultimate doesn't). Picks (formAgainst) a new type at random from among
  // every MaterialType that genuinely hosts `moveClass` (typesHosting,
  // data/materials.ts's reverse MOVE_COMPATIBILITY lookup), then a real,
  // already-defined compound of that type from the full roster (allCrystals())
  // to become, leaving out the one it is wearing now so that a reshape always
  // changes it -- so the opponent reacts by taking on a type it can actually
  // host the class the player just used. Its name stays "The Adapted"
  // through every form: World 10 carries no material name (WORLDS.md §6),
  // and a form it models is a copy, never one of the golems worn as a
  // disguise, so the compound is named in the log line alone. The
  // swap plays out as an in-field glow/dissolve/reform effect directly on
  // the boss's own sprite (playTransmuteGlow below), the same way an ordinary
  // attack effect or impactPunch's crit flash already renders in the field
  // rather than a separate panel/overlay. `this.wild.moves` (its real attack
  // moveset) is never touched by any of this, so it keeps fighting at the
  // same power it was authored with, just in a new form -- and HP was
  // never tied to its identity in the first place (`opponentMaxHp` stays
  // fixed for the whole battle regardless of how many times it transmutes).
  // `onDone` fires after a fixed TRANSMUTE_HOLD_MS beat, independent of the
  // glow effect's own exact runtime -- the reshape is a piece of information
  // the player has to take in ("which crystal am I fighting now"), so the hold
  // is sized for reading it rather than gated on the decoration finishing.
  private transmuteAdapted(moveClass: MoveClass, onDone: () => void, picked = this.formAgainst(moveClass)) {
    if (!picked) {
      onDone();
      return;
    }
    const newForm: Material = { ...picked, name: this.wild.name };
    this.paintFormAhead(newForm);

    this.playTransmuteGlow(() => {
      this.adaptedForm = newForm;
      this.adaptedAs = picked.name;

      // The old crystal's destroy(true) reclaims any screening aura mounted
      // inside it, so only the reference needs dropping here; the rebuild
      // below re-raises the aura on the new body if a cloud is active.
      this.opponentScreeningAura = null;
      this.uq?.bodyGoes();
      killTweensDeep(this, this.opponentCrystal);
      this.opponentCrystal.destroy(true);
      this.opponentCrystal = this.arena(makeBossCrystal(this, BOSS_CRYSTAL_SIZE, newForm.color, newForm.variant, { footDrop: SHADOW_DROP, learned: this.learned(), light: this.golemLight() }));
      this.opponentCrystal.setPosition(this.opponentPos.x, this.opponentPos.y);
      // Its whirl keeps one light in every form, which is painted already.
      this.uq?.newBody(this.opponentCrystal, this.wild.color);
      this.flashHit(this.opponentCrystal);

      // The plate stands: every form goes by the same name, and its bar is
      // still running out the hit that set the reshape off.
      this.syncScreeningAura(false);
      // Each button's `!!2x` tag is a mismatch check against whoever the
      // opponent is right now (moveButtonContent), so the menu is redrawn
      // against the new form -- a move that reads as double damage has to be
      // one that still is.
      this.drawMoveMenu(this.currentMoveIds);
      // The turn row's opponent icons carry the boss silhouette in this
      // form's own colour (hud.ts's drawTurnPreview reads opponentView()),
      // so it is redrawn here with the plate and the menu rather than
      // waiting for the end of the turn -- the three read as one opponent,
      // and a row still showing the previous form beside a plate naming the
      // new one is the same "which crystal am I fighting" confusion the
      // silhouette exists to prevent.
      this.drawTurnPreview();
      // After the hit that set it off, whose result is still being read.
      this.addToLog(reshapeClause(this.wild.name, picked.name));
    });

    this.time.delayedCall(TRANSMUTE_HOLD_MS, onDone);
  }

  // The transmutation's own light effect, playing directly on/around the
  // boss's current sprite -- a bright glow rises in place (the "dissolve"
  // beat; `onSwap` fires right at its peak, hidden inside the flash, which
  // is where transmuteAdapted actually destroys the old crystal and builds
  // the new one), then fades back out scattering a handful of sparks
  // outward (the "reform" beat, now revealing the new crystal already
  // sitting underneath). Teal-green (`0x4ad9a0`) throughout, plus a matching
  // camera flash at the swap -- the same accent color Dresselhaus's own
  // transmutation panel uses (art/dresselhaus.ts), a stylistic nod tying
  // this to the game's one other "become a different crystal" moment,
  // distinct from any ordinary attack's own EFFECT_STYLE color. Part of the
  // arena like every other effect drawn on a crystal (pullBack), so it stays
  // on the golem's body under a pulled-back camera.
  private playTransmuteGlow(onSwap: () => void) {
    // Centred on the golem's own body rather than on `opponentPos`, which is
    // a ground reference (see hud.ts's BOSS_GROUND_LIFT) and would put the
    // rising glow around its shins.
    const { x } = this.opponentPos;
    const y = this.opponentPos.y - BOSS_GROUND_LIFT;
    const RISE_MS = 360;
    const FALL_MS = 320;
    const g = this.arena(this.add.graphics().setDepth(59).setBlendMode(Phaser.BlendModes.ADD));
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: RISE_MS,
      ease: 'Cubic.easeIn',
      onUpdate: (tw) => {
        const t = tw.getValue() ?? 0;
        g.clear();
        g.fillStyle(0x4ad9a0, 0.6 * t);
        g.fillCircle(x, y, 12 + t * 84);
        g.lineStyle(3, 0xffffff, 0.85 * t);
        g.strokeCircle(x, y, 16 + t * 66);
      },
      onComplete: () => {
        onSwap();
        this.liftField(180, 0x4ad9a0, 0.4);

        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          const spark = this.arena(this.add.circle(x, y, 3, 0xbdffe8, 0.95).setBlendMode(Phaser.BlendModes.ADD));
          this.tweens.add({
            targets: spark,
            x: x + Math.cos(ang) * 60,
            y: y + Math.sin(ang) * 60,
            alpha: 0,
            duration: FALL_MS,
            ease: 'Cubic.easeOut',
            onComplete: () => spark.destroy(),
          });
        }

        this.tweens.addCounter({
          from: 1,
          to: 0,
          duration: FALL_MS,
          ease: 'Cubic.easeOut',
          onUpdate: (tw) => {
            const t = tw.getValue() ?? 0;
            g.clear();
            g.fillStyle(0x4ad9a0, 0.6 * t);
            g.fillCircle(x, y, 12 + t * 96);
            g.lineStyle(3, 0xffffff, 0.85 * t);
            g.strokeCircle(x, y, 16 + t * 82);
          },
          onComplete: () => g.destroy(),
        });
      },
    });
  }

  // How far the standing opponent's painted art reaches above and below its
  // anchor (hud.ts's measured *_HEAD_RISE/*_FOOT_DROP pairs), for the aura
  // sized to its body and a wild's plate over its head: an ordinary wild,
  // the rival golem, or the finale's record or cloud.
  private opponentExtent(): { headRise: number; footDrop: number } {
    if (this.uq?.foe) return this.uq.foe.extent;
    if (!this.isRival) return { headRise: WILD_HEAD_RISE, footDrop: 0 };
    const last = this.uq?.last?.extent();
    if (last) return last;
    if (this.finaleStage === 2) return { headRise: MODEL_HEAD_RISE, footDrop: MODEL_FOOT_DROP };
    if (this.finaleStage === 3) return { headRise: SMOKE_HEAD_RISE, footDrop: SMOKE_FOOT_DROP };
    return { headRise: BOSS_HEAD_RISE, footDrop: BOSS_FOOT_DROP };
  }

  // Which figure the turn row's opponent icons carry (hud.ts's
  // drawTurnPreview): the same one standing on the field.
  private opponentIconKind(): OpponentIcon {
    if (!this.isRival || this.uq?.last?.stage === 3) return 'crystal';
    if (this.uq?.last?.stage === 2) return 'quantum';
    if (this.finaleStage === 2) return 'model';
    if (this.finaleStage === 3) return 'quantum';
    return 'golem';
  }

  // World 10's finale (DESIGN.md §6): the stage just brought to zero comes
  // apart and the next form stands, with the stage's screen between them
  // (data/story.ts's FINALE_STAGES). Called from resolveHit's
  // checkEndOrContinue in place of endBattle(true) while a stage remains.
  // turnLock stays held from the KO until the new form's menu goes live
  // (standFinaleForm), so nothing can be picked under the panel. The old form
  // is hidden at the glow's peak rather than destroyed: every effect anchor
  // is a thunk to `opponentCrystal` and the aura mounts inside it, so it
  // stays a live object until the swap replaces it whole. Nothing is freed
  // here -- a record does not anneal -- so no story beat plays; the screen is
  // the Adapted's own voice carried into the fight, and it is skipped like
  // every other story screen when the Settings station has them off.
  private advanceFinaleStage() {
    const next = (this.finaleStage + 1) as 2 | 3;
    const road = this.uq?.quantumEnemy ? this.uq : null;
    const stage = road?.stageText(next) ?? finaleStageFor(next, storyLength(this.game.registry));
    const fallen = this.opponentView().name;
    this.setLogText(road?.stageTurns(next, fallen) ?? say(next === 2 ? '{name} goes still and comes apart. Nothing anneals.' : '{name} breaks along no grain, and the pass is not empty.', { name: fallen }));
    this.setStatus(false, null);
    this.playTransmuteGlow(() => {
      this.opponentCrystal.setVisible(false);
      setTweensPausedDeep(this, this.opponentCrystal, true);
    });
    this.time.delayedCall(TRANSMUTE_HOLD_MS, () => {
      const stand = () => this.standFinaleForm(next);
      if (!storyScreensEnabled(this.game.registry)) {
        stand();
        return;
      }
      this.renderStagePanel({ title: stage.title, body: stage.body, buttonLabel: stage.button, onContinue: stand, plate: `10-stage${next}` });
    });
  }

  // The light that holds a golem of the edition together, in the colour of its flame.
  private golemLight() {
    return this.uq?.quantumEnemy ? edition()?.golemLight(this.wild.color) : undefined;
  }

  // The colour of what The Adapted is a model of, which runs through its body
  // (art/boss.ts); no other rival has one.
  private learned() {
    if (this.portal) return edition()?.golemColors(this.portal)?.colorB;
    return this.finaleStage || this.uq?.last ? this.playerMaterial.color : undefined;
  }

  // The next stage takes the field. Stage 2, The Model of You, is the
  // player's bare form -- type, habit and colour, nothing doped in -- and
  // throws only the player's own ordinary moves (ORDINARY_MOVE_IDS) that this
  // form itself hosts: no Feynman level (an opponent's copy of a move is
  // never leveled, see resolveHit), no passive, no cloud, and no impurity's
  // channel, since compatibleMoves reads the form alone -- a doped-in class
  // stays the player's own edge over it, and the Model can never throw it
  // back. Phonon Beam is always unlocked and always hostable, so the pool is
  // never empty. Stage 3, The Quantum Adapted, holds every ordinary move (at the
  // last epoch only as the quasiparticles its Ultimates carry, see
  // opponentAction) and answers as a fresh sample of the environment each
  // round (rollQuantumForm).
  // Both bars refill -- the player's to full as well; the screen between
  // stages is the breath, and a lost stage restarts the whole finale from the
  // pass -- every cloud and status clears, the round is laid out afresh and
  // the menu goes live against the new form.
  private standFinaleForm(stage: 2 | 3) {
    this.finaleStage = stage;
    if (stage === 2) {
      const unlocked = (this.game.registry.get('unlockedMoves') as string[]) ?? [];
      const hostable = new Set(compatibleMoves(this.playerMaterial));
      const pool = unlocked.filter((id) => ORDINARY_MOVE_IDS.includes(id) && hostable.has(id));
      this.finalePool = pool.length > 0 ? pool : ['thermalFluctuation'];
      this.adaptedForm = { ...this.playerMaterial, name: FINALE_STAGES[2].title, moves: this.finalePool };
    } else {
      this.finalePool = [...ORDINARY_MOVE_IDS];
      this.adaptedForm = { ...this.sampleEnvironment(), name: FINALE_STAGES[3].title, moves: this.finalePool };
    }

    this.opponentScreeningAura = null;
    this.uq?.bodyGoes();
    killTweensDeep(this, this.opponentCrystal);
    this.opponentCrystal.destroy(true);
    const view = this.opponentView();
    this.opponentCrystal = this.arena(
      stage === 2
        ? makeModelOfYou(this, BOSS_CRYSTAL_SIZE, this.playerMaterial, this.opponentPos, { footDrop: SHADOW_DROP })
        : makeQuantumAdapted(this, BOSS_CRYSTAL_SIZE * QUANTUM_SIZE_SCALE, view.color, this.playerMaterial.color, { footDrop: SHADOW_DROP })
    );
    // The cloud is built at three times the golem's size, so the arena is
    // held pulled back for the whole stage to keep it and the player in one
    // frame (QUANTUM_ARENA_ZOOM); set before the plates below are drawn, so
    // they are laid out over the heads' pulled-back positions from the start
    // and the camera eases the arena to them. The rest of the environment
    // closes around the whole scene (art/quantumReach.ts), slotted into the
    // display list directly above the baked backdrop so it lies under the
    // haze, the floor shadows and both crystals.
    if (stage === 3) {
      this.arenaZoom = QUANTUM_ARENA_ZOOM;
      const size = BOSS_CRYSTAL_SIZE * QUANTUM_SIZE_SCALE;
      const reach = this.arena(
        makeQuantumReach(this, this.opponentCrystal, view.color, this.playerMaterial.color, {
          x0: ARENA_X0,
          x1: ARENA_X0 + ARENA_W,
          top: -OVERSCAN_Y,
          bottom: FIELD_H + OVERSCAN_Y,
          heart: { x: this.opponentPos.x, y: this.opponentPos.y + SHADOW_DROP - size * CLOUD_LIFT },
          heartRx: size * HEART_RX,
          heartRy: size * HEART_RY,
          horizonY: ARENA_HORIZON_Y,
          floorK: FIELD_H - ARENA_HORIZON_Y,
          stars: { world: this.world, horizonY: ARENA_HORIZON_Y, now: FROZEN_NOW, target: 0, ...ARENA_SKY },
          player: { x: PLAYER_POS.x, y: PLAYER_POS.y + SHADOW_DROP },
          beyond: this.uq ? this.uq.beyond + ARENA_X0 : 0,
        })
      );
      this.quantumReach = reach;
      if (this.backdropImage) this.children.moveTo(reach, this.children.getIndex(this.backdropImage) + 1);
    }
    this.opponentCrystal.setPosition(this.opponentPos.x, this.opponentPos.y);
    this.uq?.newBody(this.opponentCrystal, view.color);
    this.flashHit(this.opponentCrystal);
    this.liftField(160, 0xe6dcff, 0.4);

    this.opponentMaxHp = this.uq?.quantumEnemy ? this.uq.stageLife(stage) : finaleStageHp(stage, this.world, this.epoch);
    this.opponentHp = this.opponentMaxHp;
    this.playerHp = this.playerMaxHp;
    this.game.registry.set('playerHp', this.playerHp);
    persistFromRegistry(this.game.registry);
    this.clearRound();

    if (stage === 3) this.settleArenaZoom(QUANTUM_SETTLE_MS);
    else this.drawOpponentPlate();
    this.updateBars();
    this.renderStatusLabel(false);
    this.drawMoveMenu(this.currentMoveIds);
    this.drawTurnPreview();
    this.setLogText(
      stage === 2
        ? say('{name} stands where the golem stood, in your own shape.', { name: view.name })
        : say('{name} fills the pass. This round it answers as {compound}.', { name: view.name, compound: this.sampledName ?? '' })
    );
    // The screen before this form closes on a tap anywhere, the menu's place
    // included, so the second tap of a double tap must not pick a move.
    this.time.delayedCall(VICTORY_DISMISS_GRACE_MS, () => {
      this.turnLock = false;
    });
  }

  // A stage begins: no cloud on either side, and a round to be laid out.
  private clearRound() {
    this.setStatus(true, null);
    this.setStatus(false, null);
    this.buffCastThisRound = { player: false, enemy: false };
    this.roundSlots = [];
    this.roundSlot = 0;
    this.playerLastSlot = -1;
    this.enemyLastSlot = -1;
    this.pendingPlayerMove = null;
    this.uq?.newStage();
  }

  // The next form of the last fight of the Ultraquantum edition takes the field
  // (src/ultraquantum/lastFight.ts): its body at its place, both lives full, and
  // the arena at its zoom.
  private standLastForm(form: Material, body: Phaser.GameObjects.Container, at: { x: number; y: number }, life: number, zoom: number, ms: number) {
    this.adaptedForm = form;
    this.opponentPos = at;
    this.opponentScreeningAura = null;
    if (this.opponentCrystal.active) {
      this.uq?.bodyGoes();
      killTweensDeep(this, this.opponentCrystal);
      this.opponentCrystal.destroy(true);
    }
    this.opponentShadow?.setVisible(false);
    this.opponentCrystal = body;
    this.opponentMaxHp = life;
    this.opponentHp = life;
    this.playerHp = this.playerMaxHp;
    this.clearRound();
    this.arenaZoom = zoom;
    this.settleArenaZoom(ms);
    this.drawMoveMenu(this.currentMoveIds);
    this.drawTurnPreview();
    this.time.delayedCall(ms, () => (this.turnLock = false));
  }

  // What of The Quantum Adapted lies around the fight (art/quantumReach.ts);
  // it goes with the opponent's crystal.
  private quantumReach?: Phaser.GameObjects.Container;

  // The compound the environment is answering as, for the log: the sample
  // itself is folded into adaptedForm under the stage's own name.
  private sampledName = '';

  // One sample of the environment's mixed state: any real compound in the
  // game, uniform -- everything it consumed, and each round one of them. The
  // compound it is answering as now is left out, so each round answers as a
  // different one (the bath has moved on between asks, which is what the
  // stage's own text says); the player's own is not excluded.
  private sampleEnvironment(): Material {
    const pool = allCrystals().filter((m) => m.name !== this.sampledName);
    const picked = Phaser.Utils.Array.GetRandom(pool.length > 0 ? pool : allCrystals());
    this.sampledName = picked.name;
    return picked;
  }

  // Stage 3's form for the round about to be picked: a fresh sample, whose
  // type is what the player's moves are now checked against (the menu's
  // !!2x tags) and whose colour the cloud takes (retintQuantumAdapted, a
  // crossfade rather than a rebuild). Called where a round ends and the
  // menu goes live (runNextSlot), never inside beginRound, which runs lazily
  // inside playerAttack after the pick is already made: rolled there, the
  // tags the player just read would be stale. What it throws is unaffected
  // (opponentAction reads the player's type, not this one). The plate is not
  // rebuilt: the name it carries does not change.
  private rollQuantumForm() {
    const picked = this.sampleEnvironment();
    this.adaptedForm = { ...picked, name: FINALE_STAGES[3].title, moves: this.finalePool };
    retintQuantumAdapted(this.opponentCrystal, picked.color);
    if (this.quantumReach) retintQuantumAdapted(this.quantumReach, picked.color);
    this.drawMoveMenu(this.currentMoveIds);
    this.drawTurnPreview();
    // After the round's last hit, whose result landed only TURN_GAP_MS ago.
    this.addToLog(answerClause(this.roundSlots[this.roundSlots.length - 1], picked.name));
  }

  // The screen between two finale stages (advanceFinaleStage): a title, the
  // stage's prose and one button, on the same opaque bordered panel every
  // block of read-me text in this scene gets (renderQuestionPanel), gold like
  // the end-of-battle summary, shrinking to fit the field the same way.
  // SPACE and a tap leave it too, armed after the grace the summary uses: on
  // a touchscreen the button is small, and a held key or the click that
  // ended the stage must not skip the one screen that says what happened.
  //
  // `plate` names the picture that heads the screen (art/storyPlates), the
  // one the stage's chapter carries at the Story station. A screen with a
  // picture takes nearly the field's width and starts higher, so the prose
  // under it runs in long lines and keeps its size.
  private renderStagePanel(params: { title: string; body: string; buttonLabel: string; onContinue: () => void; plate?: string }) {
    const { title, body, buttonLabel, onContinue } = params;
    const pictured = hasStoryPlate(params.plate);
    const panelWidth = pictured ? FIELD_W - 60 : 560;
    const top = pictured ? 20 : 50;
    const contentWidth = panelWidth - 60;
    let done = false;
    let container: Phaser.GameObjects.Container | undefined;
    let dropKey: (() => void) | undefined;
    const finish = () => {
      if (done) return;
      done = true;
      dropKey?.();
      this.input.off(Phaser.Input.Events.POINTER_DOWN, finish);
      container?.destroy(true);
      this.setScrim(false);
      onContinue();
    };
    this.setScrim(true);

    const attempt = (scale: number) => {
      const c = this.add.container(0, 0).setDepth(100);
      let y = top + 16;
      const titleText = this.add
        .text(FIELD_W / 2, y, title, {
          fontSize: `${Math.round(16 * scale)}px`,
          color: GOLD_ACCENT_HEX,
          fontStyle: 'bold',
          align: 'center',
          wordWrap: { width: contentWidth },
        })
        .setOrigin(0.5, 0);
      c.add(titleText);
      y += titleText.height + 10;
      const plate = makeStoryPlate(this, params.plate);
      if (plate) {
        plate.setPosition(Math.round(FIELD_W / 2 - STORY_PLATE_W / 2), Math.round(y));
        c.add(plate);
        y += STORY_PLATE_H + 10;
      }
      const bodyText = this.add
        .text(FIELD_W / 2, y, body, {
          fontSize: `${Math.round(12 * scale)}px`,
          color: '#ffffff',
          wordWrap: { width: contentWidth },
          lineSpacing: 2,
        })
        .setOrigin(0.5, 0);
      c.add(bodyText);
      y += bodyText.height + 14;
      const btn = this.addAnswerButton(c, y, buttonLabel, scale, contentWidth, () => {
        if (!inPressGrace()) finish();
      });
      y += btn.height + 8;
      return { container: c, panelHeight: y - top + 10 };
    };

    let scale = Math.min(fontScale(this), 1.5);
    let built = attempt(scale);
    while (top + built.panelHeight > FIELD_H - 10 && scale > 0.7) {
      built.container.destroy(true);
      scale = Math.max(0.7, scale - 0.1);
      built = attempt(scale);
    }
    container = built.container;
    const panel = addPanelFrame(this, FIELD_W / 2, top + built.panelHeight / 2, panelWidth, built.panelHeight, MENU_BORDER);
    container.addAt(panel, 0);
    // A tap meant for the fight can land where the button appears.
    armPressGrace();

    this.time.delayedCall(VICTORY_DISMISS_GRACE_MS, () => {
      if (done) return;
      dropKey = onKeyPress(this, 'SPACE', finish);
      this.input.once(Phaser.Input.Events.POINTER_DOWN, finish);
    });
  }

  // Velocity decides who swings first each round, and by how much faster it
  // is, how many extra times it swings (DESIGN.md §4): `ratio` is the faster
  // side's effective Velocity divided by the slower side's, and the faster
  // side gets `clamp(floor(ratio), 1, MAX_MULTI_HIT)` hits this round -- the
  // cap keeps an extreme velocity gap from producing an unbounded hit
  // sequence. The slower side always still gets exactly one hit. Ties (ratio
  // exactly 1) keep the player going first, one hit each. Shared by
  // `playerAttack` (which actually resolves the round's hits) and
  // `drawTurnPreview` (which reads it to render the "Turns" widget) so the
  // two can't drift apart.
  private currentHitOrder(): { fasterIsPlayer: boolean; fasterHits: number } {
    const playerVelocity = this.playerStats.velocity;
    const enemyVelocity = this.enemyStats.velocity;
    const fasterIsPlayer = playerVelocity >= enemyVelocity;
    const ratio = fasterIsPlayer ? playerVelocity / enemyVelocity : enemyVelocity / playerVelocity;
    const fasterHits = Phaser.Math.Clamp(Math.floor(ratio), 1, MAX_MULTI_HIT);
    return { fasterIsPlayer, fasterHits };
  }

  // The slots of one round, true for the player's.
  private roundPattern(): boolean[] {
    const { fasterIsPlayer, fasterHits } = this.currentHitOrder();
    const slots = [...Array<boolean>(fasterHits).fill(fasterIsPlayer), !fasterIsPlayer];
    return this.uq?.last?.slots(slots) ?? slots;
  }

  // Redraws the small "Turns" preview row in the field's top-left corner
  // (`TURN_PREVIEW_X/Y`): the next `TURN_PREVIEW_LENGTH` slots in order. The
  // leading icons are the current round's own remaining slots, read straight
  // off `roundSlots` -- so a player three slots into a five-slot round can
  // see how many picks they still have before the opponent swings, which is
  // what makes a multi-slot round playable rather than a surprise. Whatever
  // room is left over is filled by tiling `currentHitOrder`'s round pattern
  // (the faster side's `fasterHits` icons, then the slower side's one), a
  // look-ahead at rounds not laid out yet. Neither side's stats move during a
  // battle, and a round's shape is decided by Momentum alone rather than by
  // which moves get picked, so that tail is a real prediction rather than a
  // guess. Redrawn on every slot (`runNextSlot`), so the leftmost icon is
  // always whoever acts next.
  //
  // Each icon's sparkles (`makeCrystal`) carry an
  // infinitely-repeating tween -- `Container.destroy(true)` destroys the
  // sparkle Text objects themselves but doesn't stop tweens still targeting
  // them, so a plain destroy-and-rebuild every round would leak a handful of
  // dead-but-still-ticking tweens per round for the rest of the battle.
  // Killing tweens of every descendant of the old row before destroying it
  // keeps this redraw actually cheap to call every round. The whose-turn
  // ring added behind each icon (below) is a static PanelFrame with no tween
  // of its own, so it needs no special handling here -- killTweensOf on it
  // is just a harmless no-op, and `destroy(true)` still reclaims it along
  // with everything else in the row.
  // A row that would come out the same is left standing: a pick asks for it
  // again on the very frame its attack starts.
  private drawTurnPreview() {
    const roundPattern = this.roundPattern();
    const remaining = this.roundSlots.slice(this.roundSlot);
    const sequence = Array.from({ length: TURN_PREVIEW_LENGTH + 1 }, (_, i) =>
      i < remaining.length ? remaining[i] : roundPattern[(i - remaining.length) % roundPattern.length]
    );
    // The row shows who swings, so a swing that the opponent has lost is not in it.
    const lost = this.foeLosesSwing ? sequence.indexOf(false) : -1;
    sequence.splice(lost < 0 ? TURN_PREVIEW_LENGTH : lost, 1);
    const opponent = this.opponentView();
    const dopant = getPlayerDopantLook(this.game.registry);
    const of = JSON.stringify([sequence, this.playerMaterial, opponent, this.opponentIconKind(), dopant, this.learned(), this.golemLight()]);
    if (this.turnPreviewRow && of === this.turnPreviewOf) return;
    this.turnPreviewOf = of;
    if (this.turnPreviewRow) {
      killTweensDeep(this, this.turnPreviewRow);
      this.turnPreviewRow.destroy(true);
    }
    this.turnPreviewRow = drawTurnPreview(this, sequence, this.playerMaterial, opponent, this.opponentIconKind(), dopant, this.learned(), this.golemLight());
  }

  // What the opponent throws on one of its own slots, rolled fresh each time.
  // World 1 opponents (wilds and the rival alike) are restricted to their
  // phonon-class moves while the player is still unbuilt -- every one of
  // their three stats below PHONON_ONLY_STAT_CEILING (data/balance.ts).
  // `phonon` is the one class every type hosts, so a phonon hit can never
  // take the quasiparticle-mismatch double-damage bonus (§4): the opening
  // world cannot punish a player who has not met the mismatch rule yet with
  // a doubled hit out of a moveset they had no way to read. Once any stat
  // reaches the ceiling the player is building, and World 1 rolls its whole
  // authored moveset like every other world. The filter reads each move's
  // own static `MOVES` class rather than `getTunedMoveClass`, which only
  // remaps the Analytic/Ultimate ids no wild or rival moveset carries.
  // Falls back to the full moveset if a World 1 opponent were ever
  // authored without a phonon move at all, so the roll can never come up
  // empty.
  //
  // In World 10's finale the roll is from `finalePool`, the standing stage's
  // own moves, and the last stage does not roll blind: The Quantum Adapted
  // throws what the player's own lattice cannot carry -- uniform among the
  // ordinary moves whose class fails `canHost` against the player's bare type,
  // the same read resolveHit makes for the player as defender -- so every
  // one of its hits takes the mismatch bonus. Every type hosts a minority
  // of the classes, so that set is never empty in practice; it falls back
  // to the whole pool if it were. The player's Anderson impurity is not
  // read here, as it is not read for the defender anywhere.
  //
  // From Epoch 2 on a rival also holds Landau's two Analytic moves beside
  // that pool (every rival fight but the finale's second stage, whose record
  // of the player is their ordinary moves and nothing else): the roll is uniform
  // over the pool and the two together. An opponent's Analytic move has no
  // question to answer, so it lands at full power with the epoch's own chance
  // (rivalAnalyticChance) and at the wrong-answer strength otherwise, and it
  // is tuned the way the player's is: it carries the quasiparticle of one of
  // the moves in that same pool, rolled per cast, so a golem's Lance is its
  // own world's excitation, World 1's phonon-only rule still holds, and the
  // last stage's still fails to be hosted. At the last epoch The Quantum
  // Adapted casts Skłodowska-Curie's Ultimates instead, on every slot
  // (QUANTUM_ULTIMATE_CHANCE), tuned the same way, so its pool and the two
  // Analytic moves are only ever thrown at the epoch before; an opponent's
  // Ultimate never fizzles.
  private opponentAction(): OpponentAction {
    if (this.uq?.foe) {
      const action = this.uq.foe.action();
      this.lastOpponentMoveId = action.moveId;
      return action;
    }
    const last = this.uq?.last;
    if (last) {
      const action = last.action(this.opponentView());
      this.lastOpponentMoveId = action.moveId;
      return action;
    }
    const moves = this.finaleStage ? this.finalePool : this.wild.moves;
    const phononOnly =
      this.world === 1 && Object.values(this.playerStats).every((v) => v < PHONON_ONLY_STAT_CEILING);
    let pool = phononOnly ? moves.filter((id) => MOVES[id]?.class === 'phonon') : moves;
    if (this.finaleStage === 3) {
      const vulnerable = moves.filter((id) => !canHost(this.playerMaterial.type, MOVES[id].class));
      if (vulnerable.length > 0) pool = vulnerable;
    }
    if (pool.length === 0) pool = moves;

    // A quiz-gated move tuned to the quasiparticle of one of the pool's own
    // moves, and named for it: decohered when that move is one of GOLEM_MOVE_IDS.
    const tuned = (moveId: string, bonusMultiplier: number): OpponentAction => {
      const source = Phaser.Utils.Array.GetRandom(pool);
      const carrying = MOVES[source].class;
      const decohered = GOLEM_MOVE_IDS.includes(source) ? 'Decohered ' : '';
      return { moveId, bonusMultiplier, carrying, name: tr(`${decohered}${quasiparticleLabel(carrying)} ${moveShapeName(moveId)}`) };
    };

    let action: OpponentAction;
    if (this.finaleStage === 3 && this.epoch >= QUANTUM_ULTIMATE_EPOCH && Math.random() < QUANTUM_ULTIMATE_CHANCE) {
      action = tuned(Phaser.Utils.Array.GetRandom([...RIVAL_ULTIMATE_IDS]), 1);
    } else if (this.isRival && this.finaleStage !== 2 && rivalsThrowAnalytic(this.epoch)) {
      const roll = Phaser.Math.Between(0, pool.length + RIVAL_ANALYTIC_IDS.length - 1);
      action =
        roll < pool.length
          ? { moveId: pool[roll], bonusMultiplier: 1 }
          : tuned(
              RIVAL_ANALYTIC_IDS[roll - pool.length],
              Math.random() < rivalAnalyticChance(this.epoch) ? ANALYTIC_CORRECT_MULTIPLIER : ANALYTIC_WRONG_MULTIPLIER
            );
    } else {
      action = { moveId: Phaser.Utils.Array.GetRandom(pool), bonusMultiplier: 1 };
    }
    action.ultraquantum = this.uq?.enemyThrowsIt();
    if (this.isRival) action.power = this.uq?.golemPower(this.wild);
    this.lastOpponentMoveId = action.moveId;
    return action;
  }

  // Lays out the round about to be played: the faster side gets `fasterHits`
  // slots, the slower side one, in that order (DESIGN.md §4). A slot is one
  // action by one side -- on the player's slots the move menu goes live and
  // the pick is made there, so a player swinging three times this round picks
  // three times, and an Analytic/Ultimate pick answers its own question on
  // each of the slots it is picked for. Nothing resolves here: `runNextSlot`
  // waits for the round's first pick before the first slot runs, so a faster
  // opponent's swings still land in answer to a move the player has already
  // committed rather than out of an idle screen.
  private beginRound() {
    this.roundSlots = this.roundPattern();
    this.roundSlot = 0;
    // Which slot is each side's last one this round -- where that side's own
    // cloud ticks down (see `tickBuff`). Read off the laid-out slots rather
    // than derived from `fasterHits`, so the two can't disagree.
    this.playerLastSlot = this.roundSlots.lastIndexOf(true);
    this.enemyLastSlot = this.roundSlots.lastIndexOf(false);
    this.buffCastThisRound = { player: false, enemy: false };
  }

  // The player has committed a move for their next slot. Every path into a
  // player action lands here: an ordinary move button, and the two quiz-gated
  // kinds once their own panel has been answered (addMoveButton), which is
  // where `bonusMultiplier` comes from.
  private playerAttack(moveId: string, bonusMultiplier = 1, ultraquantum = false) {
    if (this.turnLock) return;
    this.turnLock = true;
    if (this.roundSlot >= this.roundSlots.length) this.beginRound();
    this.pendingPlayerMove = { moveId, bonusMultiplier, ultraquantum };
    this.runNextSlot();
  }

  // A wrong ordering answer takes the player's next swing: the round is played
  // out with nothing in its place.
  private loseTurn() {
    this.turnLock = true;
    if (this.roundSlot >= this.roundSlots.length) this.beginRound();
    this.pendingPlayerMove = { moveId: null, bonusMultiplier: 1, ultraquantum: false };
    this.runNextSlot();
  }

  // Walks the round one slot at a time. An opponent slot resolves on its own;
  // a player slot resolves the move already committed, or -- when there is
  // none -- hands the screen back to the move menu and waits for the pick
  // that supplies one. A round walked to its end releases the lock the same
  // way and leaves `roundSlot` past the last slot, which is `playerAttack`'s
  // cue to lay the next round out; so the menu is live at exactly the moments
  // the next slot is the player's, round boundaries included.
  //
  // `resolveHit` only calls back when neither side's HP has hit 0 (it goes
  // to `endBattle` otherwise), so a KO partway through a round
  // simply never reaches the remaining slots and never releases `turnLock`.
  private runNextSlot() {
    const roundOver = this.roundSlot >= this.roundSlots.length;
    this.uq?.betweenSlots(roundOver);
    const spent = roundOver ? this.tickBuff(false, true) : '';
    if (spent) this.addToLog(spent);
    // rollQuantumForm below draws the row itself, for the form it rolls.
    if (!(roundOver && this.finaleStage === 3)) this.drawTurnPreview();
    if (roundOver) {
      // The finale's last stage answers as a new compound for the round about
      // to be picked -- here, where the menu goes live, so the form the
      // player reads their !!2x tags against is the one they then fight.
      if (this.finaleStage === 3) this.rollQuantumForm();
      this.turnLock = false;
      return;
    }
    const isPlayer = this.roundSlots[this.roundSlot];
    if (isPlayer && !this.pendingPlayerMove) {
      this.turnLock = false;
      return;
    }
    const tickStatus = this.roundSlot === (isPlayer ? this.playerLastSlot : this.enemyLastSlot);
    const onDone = () => this.time.delayedCall(TURN_GAP_MS, () => this.runNextSlot());
    this.roundSlot += 1;
    if (!isPlayer) {
      // The committed move is left where it is: it belongs to the player's
      // own next slot, which a faster opponent's swings run ahead of.
      if (this.foeLosesSwing) {
        this.foeLosesSwing = false;
        this.setLogText(say('{name} thinks about your answer. This swing passes.', { name: this.opponentView().name }) + (tickStatus ? this.tickBuff(false) : ''));
        this.time.delayedCall(LOST_SWING_MS, onDone);
        return;
      }
      const action = this.opponentAction();
      if (action.waits) {
        this.setLogText(action.waits + (tickStatus ? this.tickBuff(false) : ''));
        this.time.delayedCall(LOST_SWING_MS, onDone);
        return;
      }
      this.resolveHit(false, action.moveId, onDone, action.bonusMultiplier, tickStatus, action, !!action.ultraquantum);
      return;
    }
    const pending = this.pendingPlayerMove!;
    this.pendingPlayerMove = null;
    if (pending.moveId === null) {
      this.setLogText(tr('Now you know the order. Your swing passes.') + (tickStatus ? this.tickBuff(true) : ''));
      this.time.delayedCall(LOST_SWING_MS, () => this.runNextSlot());
      return;
    }
    if (pending.ultraquantum) this.uq?.pay(pending.moveId);
    this.resolveHit(true, pending.moveId, onDone, pending.bonusMultiplier, tickStatus, undefined, pending.ultraquantum);
  }

  // Sets the combat-log text and repositions it upward just enough to keep
  // it on screen. Most per-turn messages are one line and rest at the usual
  // bottom-anchored LOG_Y, but a message that wraps to two lines (e.g. a
  // quasiparticle-mismatch hit's "No natural defense against this!" suffix)
  // would otherwise run its second line off the bottom of the canvas at a
  // fixed y. LOG_WRAP_WIDTH keeps it clear of the move menu, which shares
  // this row's vertical band.
  // Every combat-log update goes through here, clamped into the band the
  // frame leaves free at the bottom-left (LOG_MIN_TOP..BOTTOM_RAIL) rather
  // than sitting at a fixed y regardless of how many lines it wraps to. A
  // line too tall for that band shrinks in whole-px steps (floor 10, the
  // same shrink-to-fit every other fixed-budget text block in the game uses)
  // instead of climbing up into the player's own crystal and nameplate. `room` is a clause
  // still to come (followUpRoom), fitted with the line but not shown, and
  // addToLog starts from the size the line already has, so a line keeps its
  // size when a clause is added while it is being read.
  //
  // Every setter of a Text draws all of it again and uploads it, and this one runs in the
  // frame an attack lands in, so only what differs is set.
  private setLogText(
    text: string,
    { room = '', maxPx = this.logBasePx } = {}
  ) {
    const { style } = this.logText;
    const wrap = LOG_WRAP_WIDTH - 2 * LOG_PAD_X;
    if (style.wordWrapWidth !== wrap) this.logText.setWordWrapWidth(wrap);
    let px = maxPx;
    if (style.fontSize !== `${px}px`) this.logText.setFontSize(`${px}px`);
    this.logText.setText(text + room);
    while (px > 10 && this.logText.height > BOTTOM_RAIL - LOG_MIN_TOP) {
      px -= 1;
      this.logText.setFontSize(`${px}px`);
    }
    if (room) this.logText.setText(text);
    const y = Math.max(LOG_MIN_TOP, BOTTOM_RAIL - this.logText.height);
    this.logText.setPosition(LOG_X, y);
    this.logFrame.setPosition(LOG_X, y).setSize(LOG_WRAP_WIDTH, this.logText.height);
  }

  private addToLog(clause: string) {
    this.setLogText(this.logText.text + clause, { maxPx: parseInt(String(this.logText.style.fontSize), 10) });
  }

  // The clause the finale will add to the line a move is about to write: the
  // reshape after a player's hit that lands on its first stage, the next
  // answer after the last slot of a round of its third. None once a bar is
  // empty, which ends the stage instead.
  private followUpRoom(isPlayer: boolean, landed: boolean): string {
    if (this.opponentHp <= 0 || this.playerHp <= 0) return '';
    if (this.finaleStage === 1 && isPlayer && landed) return reshapeClause(this.wild.name, FOLLOW_UP_NAME);
    if (this.finaleStage === 3 && this.roundSlot >= this.roundSlots.length) return answerClause(isPlayer, FOLLOW_UP_NAME);
    return '';
  }

  // What the fight ends on. During combat the log is a caption on the action,
  // one line at a time along the bottom. The closing summary is the one text
  // in a battle the player is meant to stop and read, so it stands on a panel
  // of its own, over the scrim, like every other block of read-me text here
  // (renderQuestionPanel): how it ended, what it paid, the physics of what
  // was fought and the way out, each set as what it is. At a text size where
  // the four do not fit under one another, all of them are set smaller.
  // `listed` is the line on the Qumatex after the first win over a crystal.
  private showSummary(flavor: string, payout: string, won: boolean, blurb: string, hint: string, lesson = DEFEAT_LESSON, listed = '') {
    this.logFrame.setVisible(false);
    this.logText.setVisible(false);
    this.setScrim(true);
    const pad = 22;
    const width = Math.min(FIELD_W - 60, 720);
    const container = this.add.container(0, 0).setDepth(101);
    const build = (scale: number) => {
      let y = 0;
      const line = (text: string, px: number, color: string, gap: number, style: Phaser.Types.GameObjects.Text.TextStyle = {}) => {
        const t = this.add
          .text(FIELD_W / 2, y, text, { fontSize: `${Math.round(px * scale)}px`, color, align: 'center', wordWrap: { width: width - 2 * pad }, lineSpacing: 3, ...style })
          .setOrigin(0.5, 0);
        container.add(t);
        y += t.height + gap;
        return t;
      };
      line(flavor, 13, won ? GOLD_ACCENT_HEX : '#ff9aa8', 12, { fontStyle: 'bold' });
      const [paid, found] = payout.split('\n\n');
      addQumatessenceIcon(line(paid, 14, '#ffffff', found || listed ? 8 : 14, { fontFamily: DISPLAY_FONT_FAMILY }));
      if (found) line(found, 13, '#ffffff', listed ? 8 : 14, { fontFamily: DISPLAY_FONT_FAMILY });
      if (listed) {
        const sign = line(listed, 12, STORY_LAVENDER_HEX, 14, { fontFamily: DISPLAY_FONT_FAMILY });
        // The prism that stands at the title of the Qumatex.
        const size = Math.round(7 * scale);
        container.add(makeCrystal(this, size, 0x9a6ad9, 'prism', { plain: true }).setPosition(sign.x - sign.width / 2 - 1.6 * size, sign.y + sign.height / 2));
      }
      if (blurb) line(blurb, 12, '#cfd8ff', won ? 16 : 8);
      if (blurb && !won) line(lesson, 12, GOLD_ACCENT_HEX, 16);
      line(hint, 10, REFERENCE_BLUE_GREY_HEX, 0);
      return y;
    };
    let scale = fontScale(this);
    let height = build(scale);
    while (height > FIELD_H - 2 * pad - 24 && scale > 0.8) {
      container.removeAll(true);
      scale -= 0.1;
      height = build(scale);
    }
    const panelH = height + 2 * pad;
    const top = Math.round((FIELD_H - panelH) / 2);
    container.setY(top + pad);
    addPanelFrame(this, FIELD_W / 2, top + panelH / 2, width, panelH, MENU_BORDER).setDepth(100);
  }

  // Shared by both the player's and the opponent's swings -- the only
  // difference is which side is attacking, so the damage/crit/log/effect
  // logic lives here once instead of duplicated per side. `bonusMultiplier`
  // is the Analytic-move correct/wrong multiplier or the Ultimate-move
  // all-correct/whiff multiplier (default 1, a no-op for every ordinary
  // move) -- always already decided by the time this runs
  // (showAnalyticQuestion/showUltimateQuestions resolve before playerAttack
  // ever calls this, and a rival's is rolled in opponentAction). The tail below (damage/log/win-lose/onDone) hangs off
  // the animation's own callbacks rather than running inline, so a hit
  // resolves where it lands: for an ordinary move all of it fires on the
  // impact beat. For Skłodowska-Curie's two Ultimate moves (§5,
  // World 10) the two halves split apart: their 4-6s multi-phase animation
  // (art/attackEffects.ts's playMeteor/playNova) needs the damage/log to
  // land in sync with the animation's own impact beat (not ~5s early) and
  // the win/lose check + onDone (which schedules the opponent's counter-
  // swing) to wait until the full animation has actually finished playing --
  // see applyResult/checkEndOrContinue and the isUltimate branch at the
  // bottom of this method. `tickStatus` (default true) gates whether this
  // call is allowed to apply/tick down the *attacking* side's own Kondo buff
  // (§5) -- `runNextSlot` passes true only on that side's *last* slot of the
  // round, so a side acting more than once this round (the velocity-ratio
  // multi-attack rule, DESIGN.md §4) still only ticks its own cloud once.
  // Raising a cloud is not gated by it: each of Kondo's moves (§5) is a
  // self-buff, not an attack, routed to `resolveSelfBuff` below before any of
  // the attack-only terms (mismatch, crit, damage) are computed at all, and
  // it takes hold on whichever slot it is cast on.
  private resolveHit(
    isPlayer: boolean,
    moveId: string,
    onDone: () => void,
    bonusMultiplier = 1,
    tickStatus = true,
    opponentTuning?: OpponentAction,
    ultraquantum = false
  ) {
    this.menuAway = true;
    const move = MOVES[moveId];
    if (KONDO_MOVE_IDS.includes(moveId)) {
      this.resolveSelfBuff(isPlayer, move, onDone, ultraquantum);
      return;
    }
    const attackerStats = isPlayer ? this.playerStats : this.enemyStats;
    const defenderStats = isPlayer ? this.enemyStats : this.playerStats;
    const defenderIsPlayer = !isPlayer;
    // A defender whose own physics can't host this quasiparticle at all (no
    // magnetic order to carry a magnon pulse, no gauge structure for an
    // anyon braid, ...) has no natural way to dampen it -- it lands at
    // double force. This is the only type-interaction term battle damage
    // has (DESIGN.md §4) -- there is no separate strong/weak type chart on
    // top of it. Every move's own fixed `class` decides this, except for a
    // tunable move (Landau's Analytic pair, Skłodowska-Curie's Ultimate
    // pair) once tuned via the owning guardian's picker: getTunedMoveClass
    // swaps in whatever quasiparticle the player assigned instead of the
    // move's default 'phonon', so a tuned move mismatches like an ordinary
    // attack of that class would -- on top of, not instead of,
    // bonusMultiplier from the question. Tuning is the player's own save
    // state, read on the player's side only (the same isPlayer gate
    // `effectiveMovePower`/`getMoveLevel` below use): an opponent's move
    // carries its own static class, or, for a quiz-gated move a rival throws
    // in a later epoch, the class its own action was tuned to
    // (`opponentTuning`, opponentAction), and getTunedMoveClass would
    // otherwise judge its hostability against the *player's* form. Franklin's
    // Amorphous Halo (§5) softens this to a smaller multiplier for
    // whichever side has it active as the defender -- a defect-broadened
    // diffraction halo partially shrugging off a hit that would otherwise
    // land unmitigated.
    const effectiveClass = isPlayer ? getTunedMoveClass(this.game.registry, moveId) : opponentTuning?.carrying ?? move.class;
    const mismatch = !(isPlayer ? this.opponentHosts(effectiveClass) : canHost(this.playerMaterial.type, effectiveClass));
    // An ultraquantum hit passes through every normal cloud and passive of the
    // defender, for this one hit. Their ultraquantum forms hold against it.
    const quantum = ultraquantum ? this.uq : null;
    const guard = quantum ? quantum.holding(defenderIsPlayer, this.activePassives(defenderIsPlayer)) : this.activePassives(defenderIsPlayer);
    const cloudHolds = !quantum || !!this.getStatus(defenderIsPlayer)?.ultraquantum;
    const mismatchMultiplier = guard.has('edgeCurrent')
      ? EDGE_CURRENT_MISMATCH_MULT
      : MISMATCH_MULTIPLIER;
    const mismatchMult = mismatch ? mismatchMultiplier : 1;

    const attackMult = isPlayer ? this.attackMultiplier : 1;
    // Kondo's screening clouds (§5): a defender holding a cloud takes half
    // damage from this hit only if the hit's own quasiparticle carries the
    // quantum number that cloud screens, so which attack is coming decides
    // whether the buff does anything at all. Symmetric like every other
    // resolveHit term, not hardcoded to "opponent only".
    const screenedMult = cloudHolds ? this.screeningMultiplier(defenderIsPlayer, effectiveClass) : 1;
    // Franklin's Diffraction Shadow (§5): incoming damage to whichever side
    // has it active is multiplied down for the whole battle -- a defect-
    // riddled lattice scatters and attenuates the blow, the way porous
    // carbon attenuates an X-ray beam.
    const fractionalGuardMult = guard.has('fractionalGuard')
      ? FRACTIONAL_GUARD_DAMAGE_MULT
      : 1;
    // Feynman's move-leveling (§5): a leveled move's own base power is
    // scaled up by its current tier's multiplier -- the player's own save
    // state only, so an opponent's copy of the same move id is never
    // affected by it. `level` feeds playAttackEffect below (art/
    // attackEffects.ts) purely for presentation -- the escalating repeat
    // animation there never touches damage, which is already fully decided
    // by `power` here.
    const level = !isPlayer ? opponentTuning?.level ?? 0 : quantum ? quantum.playerLevel(moveId) : getMoveLevel(this.game.registry, moveId);
    const power = (quantum ? quantum.power(moveId, mismatch, level) : move.power * MOVE_LEVEL_MULTIPLIERS[level]) * (opponentTuning?.power ?? 1);
    // Franklin's Satellite Reflection (§5) doubles its holder's own crit
    // rate. Keyed off the *attacker*, unlike fractionalGuardMult above --
    // a crit is something the attacking side rolls.
    const critChanceMult = this.activePassives(isPlayer).has('anyonEcho') ? ANYON_ECHO_CRIT_MULTIPLIER : 1;
    // Hybrid Aura (§5, every hybrid material's built-in passive): the
    // attacker's own hits land harder for the whole battle, and the hits a
    // defender takes are softened -- one term keyed off each side, so a
    // hybrid hitting a hybrid resolves both.
    const hybridAuraAttackMult = this.activePassives(isPlayer).has('hybridAura') ? HYBRID_AURA_ATTACK_MULT : 1;
    const hybridAuraGuardMult = guard.has('hybridAura') ? HYBRID_AURA_DAMAGE_MULT : 1;
    // Kondo's Anomalous Cloud (§5) on the attacker's side pulls this hit's
    // crit roll and damage-variance roll toward their best outcome -- keyed
    // off the attacker like critChanceMult, since both are the attacker's
    // own rolls. The defender's cloud never touches them.
    const luck = this.anomalousPullFor(isPlayer);
    // The Energy/Lifetime-lever/final-product math lives in
    // data/balance.ts's resolveHitDamage (Phaser-free, shared with the
    // balance simulator script) -- this just assembles this hit's own
    // per-term multipliers and reads back the damage + whether it crit.
    const { damage: dmg, crit } = resolveHitDamage({
      attackerStats,
      defenderStats,
      power,
      mismatch,
      mismatchMultiplier,
      attackMult,
      bonusMultiplier,
      screenedMult,
      fractionalGuardMult,
      critChanceMult,
      hybridAuraAttackMult,
      hybridAuraGuardMult,
      luck,
    });
    const from = isPlayer ? this.playerAnchor : this.opponentAnchor;
    const to = isPlayer ? this.opponentAnchor : this.playerAnchor;
    // A thunk to the *field*, not the container, for the same reason
    // playerAnchor/opponentAnchor are (see their own comment above):
    // `transmuteAdapted` replaces `opponentCrystal` outright from inside
    // `checkEndOrContinue`, which for an ordinary move runs while that move's
    // effect is still in flight, so the impact beat has to land on whichever
    // crystal is actually there when it fires.
    const targetCrystal = () => (isPlayer ? this.opponentCrystal : this.playerCrystal);
    const attackerCrystal = () => (isPlayer ? this.playerCrystal : this.opponentCrystal);
    const shapeOverride = ANALYTIC_SHAPES[move.id] ?? ULTIMATE_SHAPES[move.id];
    const isUltimate = ULTIMATE_MOVE_IDS.includes(moveId);
    const whiff = isUltimate && bonusMultiplier === 0;
    // Franklin's Full Reflection (§5): a defender with it active turns one
    // hit in FULL_REFLECTION_CHANCE straight back onto the attacker, for the
    // same damage number this hit would have done, and takes nothing --
    // total external reflection, the beam never entering the crystal. Rolled
    // here, before the animation starts, so the impact beat below already
    // knows which crystal it lands on. Never on a whiff: nothing reaches the
    // defender to reflect. The roll is the defender's own, so an Anomalous
    // Cloud on the defender's side (§5) pulls its chance toward certainty.
    const reflected =
      !whiff &&
      guard.has('fullReflection') &&
      Math.random() < pullToward(FULL_REFLECTION_CHANCE, 1, cloudHolds ? this.anomalousPullFor(defenderIsPlayer) : 0);
    const nextForm = isPlayer && !whiff && (this.finaleStage === 1 || this.uq?.last?.adapts) ? this.formAgainst(effectiveClass) : undefined;
    if (nextForm && dmg < this.opponentHp) this.paintFormAhead(nextForm);
    // The side this hit's damage actually lands on.
    const hitPlayer = reflected ? isPlayer : defenderIsPlayer;

    // Applies the hit's damage/log/echo, called from the animation's own
    // impact beat for every move (see the two branches at the bottom of this
    // method), so the HP bar and the log line land in sync with what is on
    // screen rather than ahead of the silhouette that is still travelling.
    const applyResult = () => {
      const who = this.opponentLabel();
      // Feynman's level prefix (§5) and Landau's class tuning are both the
      // player's own save state -- an opponent's own use of a move id never
      // carries either, so its side of the log reads the move's static name
      // straight off MOVES (the same read resolveSelfBuff makes), or the
      // name its own tuning gave a quiz-gated move (opponentAction).
      const displayName =
        quantum
          ? quantum.nameOf(isPlayer, moveId, opponentTuning?.name ?? move.name)
          : isPlayer
            ? moveDisplayName(this.game.registry, moveId)
            : opponentTuning?.name ?? move.name;
      // The attacker's own Kondo cloud (§5) ticks down regardless of whether
      // this particular hit lands -- it's the attacker's own technique, not
      // something that depends on the defender. Gated by `tickStatus` (see
      // resolveHit's own comment) rather than firing on every hit, since a
      // side can act more than once in a single round. See tickBuff.
      const buffText = tickStatus ? this.tickBuff(isPlayer) : '';

      // Franklin's Last Scattering (§5): the floor this whole attack can
      // take the side it lands on down to, decided once here before any of
      // its damage lands, so the hit and its Satellite Reflection echo tick
      // below count as one attack -- the echo can't finish what the hit was
      // held from finishing. Each swing of a multi-hit round is its own
      // attack, so a side already at the floor is not protected again.
      const floor = this.damageFloor(hitPlayer, !quantum || quantum.holding(hitPlayer, this.activePassives(hitPlayer)).has('lastScattering'));
      if (ultraquantum && !whiff && !this.uq?.hasAnimation(moveId, isPlayer)) this.uq?.landed(reflected ? attackerCrystal() : targetCrystal(), isPlayer);
      const strong = ultraquantum || crit || mismatch || bonusMultiplier > 1 || isUltimate;
      let held = this.applyDamage(hitPlayer, dmg, floor);
      const hold = ultraquantum ? NUMBER_HOLD_IN_LIGHT_MS : NUMBER_HOLD_MS;
      this.popNumber(hitPlayer, `${dmg}`, dmg <= 0 ? 'none' : strong ? 'strong' : 'plain', { hold });
      if (strong && !whiff) this.holdTheHit(isUltimate ? ULTIMATE_HOLD_MS : HIT_HOLD_MS);

      const mismatchText = mismatch ? ` ${tr('No natural defense against this!')}` : '';
      // Which of an Analytic move's two strengths this hit took. For
      // the player it also says whether the answer was right; a rival is asked
      // nothing, so its own only names the strength. The Quantum Intelligence
      // throws them at neither strength, and then there is nothing to name.
      const doubled = bonusMultiplier >= ANALYTIC_CORRECT_MULTIPLIER;
      const analyticText = !ANALYTIC_MOVE_IDS.includes(moveId)
        ? ''
        : isPlayer
          ? doubled
            ? ` ${tr('Right answer, double damage!')}`
            : ` ${tr('Wrong answer, half damage.')}`
          : doubled
            ? ` ${tr('It lands at double damage!')}`
            : bonusMultiplier < 1
              ? ` ${tr('It lands scattered, at half damage.')}`
              : '';
      const critText = crit ? ` ${tr('A critical hit!')}` : '';

      // Franklin's Satellite Reflection (§5): a crit from a side with it
      // active (and its holder crits twice as often, see critChanceMult
      // above) triggers a bonus follow-up tick against the same defender,
      // computed after the buff clause above so it still reads as part of
      // the same hit's log line -- fixed order (mismatch, crit, buff, echo,
      // held), same "stack a clause onto the existing line" pattern every
      // other term here uses. A reflected hit never landed on the defender,
      // so it throws off no echo.
      let echoText = '';
      if (crit && !reflected && this.activePassives(isPlayer).has('anyonEcho')) {
        const echoDmg = Math.round(dmg * ANYON_ECHO_FRACTION);
        if (echoDmg > 0) {
          held = this.applyDamage(defenderIsPlayer, echoDmg, floor) || held;
          this.popNumber(defenderIsPlayer, `${echoDmg}`, 'plain', { ...NUMBER_ECHO, hold });
          this.impactPunch(targetCrystal());
          echoText = ` ${say('It strikes again for {dmg}!', { dmg: echoDmg })}`;
        }
      }
      const heldText = held ? ` ${tr('One point of life holds!')}` : '';

      const used = say(isPlayer ? 'You used {move}!' : '{who} used {move}!', { who, move: displayName });
      this.setLogText(
        whiff
          ? `${say(isPlayer ? 'Not all three this time. Your {move} fades before it lands.' : "{who}'s {move} fades before it lands.", { who, move: displayName })}${buffText}`
          : reflected
          ? `${used} ${say('It goes straight back for {dmg}!', { dmg })}${buffText}${heldText}`
          : `${used} ${say('({dmg} dmg)', { dmg })}${analyticText}${mismatchText}${critText}${buffText}${echoText}${heldText}`,
        { room: this.followUpRoom(isPlayer, !whiff) }
      );
    };

    // Win/lose check + turn handoff. Never fired on the cast: a move's whole
    // result -- its damage, its log line and what the turn does next --
    // belongs to the moment the hit actually lands, not to the moment the
    // silhouette leaves the attacker. An ordinary move resolves on the
    // animation's own impact beat (`onImpact` below); an Ultimate waits for
    // the full summon sequence to finish (`onComplete`, above), since its
    // aftermath is part of the same landing.
    //
    // World 10's rival transmutation (transmuteAdapted below, the finale's
    // first stage only -- its later two forms never reshape on a hit, see
    // standFinaleForm) fires from here rather than from applyResult --
    // `isPlayer` already excludes the opponent's own swings, the two win/lose
    // branches above already return before it, and Kondo's self-buff moves
    // never reach this function at all (resolveHit's own early return
    // above), so with the `!whiff` guard this is exactly "every player
    // Attack/Analytic/Ultimate move that lands on a living Adapted." A
    // whiffed Ultimate comes apart before it reaches the defender, so there
    // is no hit for the boss to adapt to and it keeps its current form. The
    // *current* hit already checked its own mismatch above against whatever
    // type the opponent was *before* this -- the adaptation is a reaction to
    // the class just used, not a precognitive dodge of this hit.
    //
    // The hit that empties a bar holds for KO_HOLD_MS first, turnLock still
    // taken, since everything it leads to covers its log line. An Ultimate's
    // aftermath has already given its own line that time.
    const checkEndOrContinue = () => {
      const { foe } = this.uq ?? {};
      if (foe && this.playerHp > 0 && foe.afterHit(this.opponentHp, isPlayer && !whiff && !reflected ? effectiveClass : null, onDone, () => this.endBattle(true))) return;
      if (this.opponentHp <= 0 || this.playerHp <= 0) {
        const end = () => {
          // A mirage falls only by an answer (afterHit), so one that is still
          // here has won.
          if (this.opponentHp > 0 || foe) this.endBattle(false);
          else if (this.uq?.last) this.uq.last.fall();
          // The finale's first two stages coming to zero is a stage falling,
          // not the fight ending (advanceFinaleStage); only its third is.
          else if (this.finaleStage === 1 || this.finaleStage === 2) this.advanceFinaleStage();
          else this.endBattle(true);
        };
        if (isUltimate) end();
        else this.time.delayedCall(KO_HOLD_MS, end);
        return;
      }
      if (isPlayer && this.uq?.last?.asks(onDone)) return;
      if (isPlayer && (this.finaleStage === 1 || this.uq?.last?.adapts) && !whiff) {
        this.transmuteAdapted(effectiveClass, onDone, nextForm);
        return;
      }
      onDone();
    };

    // The ultraquantum form of an attack plays its own animation, with the camera
    // (src/ultraquantum/attacks.ts). The turn goes on once the camera is back.
    if (ultraquantum && !whiff && this.uq?.hasAnimation(moveId, isPlayer)) {
      this.hudAway = true;
      this.uq.playAttack(moveId, {
        from,
        to,
        color: effectStyle(effectiveClass).color,
        level,
        onImpact: () => {
          this.hudAway = false;
          if (reflected) this.reflectFlash(targetCrystal());
          this.impactPunch(reflected ? attackerCrystal() : targetCrystal(), isUltimate);
          applyResult();
        },
        onComplete: checkEndOrContinue,
      });
      return;
    }

    if (isUltimate) {
      // The camera pulls back for the cast and eases in again from the
      // strike (pullBack), so it is at 1 before onComplete can end the
      // battle or swap the boss's form. The HUD keeps its own camera until the
      // blast is over, or the blast would come to lie on the plates.
      this.pullBack(true, ULTIMATE_PULL_BACK_MS);
      playAttackEffect(
        this,
        effectiveClass,
        from,
        to,
        () => {
          this.pullBack(false, ULTIMATE_PULL_IN_MS);
          // A whiff never reaches the defender at all -- the summoned mass
          // comes apart in mid-air (art/attackUltimates.ts) -- so it gets
          // none of the flash/shake that reads as a hit landing, just the
          // log line and its zero damage. A reflected hit lands on the
          // attacker instead, with the mirror's own flash at the defender.
          if (reflected) this.reflectFlash(targetCrystal());
          if (!whiff) this.impactPunch(reflected ? attackerCrystal() : targetCrystal(), isUltimate);
          applyResult();
        },
        mismatchMult * bonusMultiplier,
        shapeOverride,
        () => {
          if (this.arenaZoom === 1) this.mergeCameras();
          checkEndOrContinue();
        },
        whiff,
        0,
        level,
        this.ultimateStage()
      );
      return;
    }

    // Everything the hit does happens in `onImpact`, which the animation
    // fires once, on the last repeat's landing (art/attackEffects.ts's
    // playOrdinaryRepeats). `TURN_GAP_MS` then runs from the landing rather
    // than from the cast, which is what keeps the opponent's counter-swing
    // behind the player's own silhouette instead of beside it.
    playAttackEffect(
      this,
      effectiveClass,
      from,
      to,
      () => {
        if (reflected) this.reflectFlash(targetCrystal());
        this.impactPunch(reflected ? attackerCrystal() : targetCrystal());
        applyResult();
        checkEndOrContinue();
      },
      mismatchMult * bonusMultiplier,
      shapeOverride,
      undefined,
      false,
      0,
      level
    );
  }

  // Which passives (data/passives.ts -- Franklin's and built-in alike) are
  // currently active for a given side -- read once per battle in create(),
  // see that field's own comment. Generic over `isPlayer` the same way
  // getStatus/statusShieldMultiplier below are.
  private activePassives(isPlayer: boolean): Set<string> {
    return isPlayer ? this.playerActivePassives : this.opponentActivePassives;
  }

  // Franklin's Last Scattering (§5): the HP a side with it active can be
  // taken down to by the attack about to land -- LAST_SCATTERING_MIN_HP
  // while it still has more than that, 0 (no floor) otherwise, and 0 for a
  // side without it. Read once per attack by resolveHit's applyResult, not
  // per applyDamage call, so a hit and its echo tick share one floor.
  //
  // A part of the life of a mirage ends at a floor of its own, which every
  // hit stops at, and the passive then holds one point over it. `holds` is false
  // for a hit that the passive does not hold against.
  private damageFloor(toPlayer: boolean, holds: boolean): number {
    const hp = toPlayer ? this.playerHp : this.opponentHp;
    const end = toPlayer ? 0 : this.uq?.foe?.floor() ?? 0;
    return holds && this.activePassives(toPlayer).has('lastScattering') && hp > end + LAST_SCATTERING_MIN_HP ? end + LAST_SCATTERING_MIN_HP : end;
  }

  // Applies damage to whichever side it lands on (the defender, or the
  // attacker for a reflected hit), mirroring the registry-write/persist
  // rule the original inline branch used: only the player's HP needs to
  // survive a reload, so only that branch touches the registry. Shared by
  // resolveHit's primary hit and Anyon Echo's bonus tick so both go through
  // the exact same bookkeeping. `floor` is damageFloor's answer for this
  // attack; returns whether the floor actually held (the hit would have
  // gone below it), so the log line can say so.
  private applyDamage(toPlayer: boolean, amount: number, floor = 0): boolean {
    const before = toPlayer ? this.playerHp : this.opponentHp;
    const after = Math.max(floor, before - amount);
    if (toPlayer) {
      this.playerHp = after;
      this.game.registry.set('playerHp', this.playerHp);
    } else {
      this.opponentHp = this.uq?.last?.lifeAfter(before, after) ?? after;
    }
    this.updateBars();
    return floor > 0 && before - amount < floor && floor !== (toPlayer ? 0 : this.uq?.foe?.floor());
  }

  // The strength of a hit, as the log line gives it, or what a cloud mended, rising off the crystal it happened to.
  // It belongs to the arena, so it stays with the crystal wherever the camera goes, and it
  // is drawn against the zoom, so that it has the same size on the screen in the far view of the
  // greatest attacks.
  private popNumber(onPlayer: boolean, text: string, kind: 'plain' | 'strong' | 'mend' | 'none', { delay = 0, dx = 0, dy = 0, hold = NUMBER_HOLD_MS } = {}) {
    if (kind === 'none') return;
    const at = onPlayer ? PLAYER_POS : this.opponentPos;
    const top = at.y - (onPlayer ? PLAYER_HEAD_RISE : this.opponentExtent().headRise) * 0.45;
    const look = NUMBER_LOOK[kind];
    const number = this.arena(
      this.add
        .text(0, 0, text, {
          fontSize: `${look.px}px`,
          fontStyle: 'bold',
          color: look.color,
          stroke: look.edge,
          strokeThickness: 6,
        })
        .setOrigin(0.5)
        .setAngle(-6)
        // Over the fire of an Ultimate (art/attackUltimates.ts).
        .setDepth(62)
        .setAlpha(0)
    );
    // Beside the crystal by half of its own width, which the zoom changes, and half of the number's.
    const now = { size: 1.7, up: 0 };
    const place = () => {
      const px = 1 / this.cameras.main.zoom;
      number.setScale(now.size * px).setPosition(at.x + 40 + (38 + dx) * px, top + (dy - now.up) * px);
    };
    place();
    this.tweens.add({ targets: number, alpha: { from: 0, to: 1 }, delay, duration: 130, ease: 'Back.easeOut' });
    this.tweens.add({ targets: now, size: 1, delay, duration: 130, ease: 'Back.easeOut', onUpdate: place });
    this.tweens.add({ targets: now, up: 26, delay: delay + 130, duration: hold + 300, ease: 'Sine.easeOut', onUpdate: place });
    this.tweens.add({ targets: number, alpha: { from: 1, to: 0 }, delay: delay + 130 + hold, duration: 300, onComplete: () => number.destroy() });
  }

  // The field stands still for an instant when a strong hit lands: every
  // tween of the fight, the bar and the squash with it, while the shake goes
  // on.
  private holdTheHit(ms: number) {
    this.tweens.timeScale = 0;
    this.time.delayedCall(ms, () => (this.tweens.timeScale = 1));
  }

  private getStatus(isPlayer: boolean): ActiveStatus | null {
    return isPlayer ? this.playerStatus : this.opponentStatus;
  }

  private setStatus(isPlayer: boolean, status: ActiveStatus | null) {
    if (isPlayer) this.playerStatus = status;
    else this.opponentStatus = status;
    this.renderStatusLabel(isPlayer);
    this.syncScreeningAura(isPlayer);
  }

  // Keeps a side's persistent screening aura (art/screeningAuras.ts) in
  // step with its status: the old aura (if any) fades out and the current
  // cloud's fades in wrapped around that side's crystal, sized off the
  // crystal's own measured painted extent (the hud.ts *_HEAD_RISE/FOOT_DROP
  // offsets) rather than a hand-tuned literal. The boss golem's anchor is a
  // ground reference, not a body center, so its aura is centered on the
  // body's measured midpoint. A same-channel recast rebuilds the aura too
  // -- re-raising the cloud is the cast's own beat.
  private syncScreeningAura(isPlayer: boolean) {
    const existing = isPlayer ? this.playerScreeningAura : this.opponentScreeningAura;
    if (existing) removeScreeningAura(this, existing);
    const status = this.getStatus(isPlayer);
    let aura: Phaser.GameObjects.Container | null = null;
    if (status) {
      if (isPlayer) {
        aura = addScreeningAura(this, this.playerCrystal, status.kind, PLAYER_HEAD_RISE + 5);
      } else if (this.isRival) {
        // A rival's form spans head to feet off a ground anchor, so its aura
        // is centered on the body's measured midpoint and reaches its head.
        const { headRise, footDrop } = this.opponentExtent();
        aura = addScreeningAura(this, this.opponentCrystal, status.kind, (headRise + footDrop) / 2, -(headRise - footDrop) / 2);
      } else {
        aura = addScreeningAura(this, this.opponentCrystal, status.kind, this.opponentExtent().headRise + 5);
      }
    }
    if (isPlayer) this.playerScreeningAura = aura;
    else this.opponentScreeningAura = aura;
  }

  // How much of an incoming hit whichever Kondo cloud this side is holding
  // actually takes off (§5). A cloud screens one quantum number, so it only
  // damps a quasiparticle that carries it (data/materials.ts's
  // SCREENING_CHANNELS): a Symmetry Cloud halves a Phonon Beam and does
  // nothing whatsoever against an Anyon Braid. The class read here is the
  // hit's *effective* one (getTunedMoveClass, resolved by the caller), so a
  // tuned Analytic/Ultimate move is screened as the quasiparticle the player
  // assigned it rather than as its default. Restoring and Anomalous Cloud
  // screen nothing, so a side holding one of those takes every hit in full.
  private screeningMultiplier(isPlayer: boolean, moveClass: MoveClass): number {
    const status = this.getStatus(isPlayer);
    if (!status || !isScreeningChannel(status.kind) || !SCREENING_CHANNELS[moveClass].includes(status.kind)) return 1;
    return 1 - this.screenReduction(isPlayer, status.kind);
  }

  // The *caster's own* Feynman level (§5) of the Kondo move that raises
  // `cloud` -- what every cloud's strength scales by. Gated on `isPlayer` the
  // same way `effectiveMovePower` is: `moveLevels` is the player's own save
  // state, and no wild ever casts a Kondo move in the first place (see
  // `KONDO_MOVE_IDS`' own comment in data/materials.ts), so an opponent's
  // copy of the same cloud always acts at the unleveled base.
  private cloudLevel(isPlayer: boolean, cloud: KondoCloud): number {
    return isPlayer ? getMoveLevel(this.game.registry, KONDO_MOVE_BY_CLOUD[cloud]) : 0;
  }

  // The screened fraction itself, deepened by the caster's level.
  private screenReduction(isPlayer: boolean, channel: ScreeningChannel): number {
    return SCREEN_REDUCTION_BY_LEVEL[this.cloudLevel(isPlayer, channel)];
  }

  // How far this side's Anomalous Cloud (§5) pulls each of its own chance
  // rolls toward the best outcome -- 0 when that side holds no such cloud.
  // Read by resolveHit for the attacker's crit and variance rolls and for the
  // defender's Full Reflection roll.
  private anomalousPullFor(isPlayer: boolean): number {
    return this.getStatus(isPlayer)?.kind === 'anomalous' ? anomalousPull(this.cloudLevel(isPlayer, 'anomalous')) : 0;
  }

  // Restoring Cloud's heal (§5): mends restoringHealFraction of this side's
  // max HP, deepened by the caster's level, never past max, through the same
  // registry-write/persist rule applyDamage uses. Returns the log clause to
  // append, empty when the side was already at full and nothing was mended.
  private restore(isPlayer: boolean): string {
    const maxHp = isPlayer ? this.playerMaxHp : this.opponentMaxHp;
    const before = isPlayer ? this.playerHp : this.opponentHp;
    const after = Math.min(maxHp, before + Math.round(maxHp * restoringHealFraction(this.cloudLevel(isPlayer, 'restoring'))));
    if (after - before < 0.01) return '';
    if (isPlayer) {
      this.playerHp = after;
      this.game.registry.set('playerHp', this.playerHp);
    } else {
      this.opponentHp = after;
    }
    this.updateBars();
    // Leaving the ultraquantum state can leave a fraction of a point.
    const mended = Math.max(1, Math.round(after - before));
    this.popNumber(isPlayer, `+${mended}`, 'mend');
    return restoreClause(isPlayer, this.opponentView().name, mended);
  }

  // Resolves one of Kondo's five self-buff moves (§5, KONDO_MOVE_IDS) --
  // routed here from resolveHit's own early branch, before any attack-only
  // term (mismatch, crit, damage) is ever computed, since a self-buff never
  // hits the opponent at all. Plays the same windup+ring beat an ordinary
  // 'screening'-class hit would (art/attackEffects.ts's EFFECT_STYLE still
  // has an entry for it), just centered on the caster's own position instead
  // of traveling to the opponent's -- a squash bounce on the caster's own
  // crystal reads as the buff taking hold without the camera shake/flash
  // `impactPunch` gives an ordinary "hit landed" beat, which would read as
  // the caster taking damage instead. The ring is only the cast's beat:
  // what it leaves behind is the persistent aura castBuff's
  // setStatus raises around the caster's crystal (syncScreeningAura),
  // fading in under the ring and staying for the cloud's whole duration.
  // Never lowers either side's HP (Restoring Cloud's cast can only raise the
  // caster's), so there is no win/lose check to make here the way
  // resolveHit's own tail has to. Kondo's five moves are as leveled-by-Feynman
  // as any attack move (cloudLevel deepens each cloud by the caster's
  // level) -- `level` here
  // gets the same escalating-repeat ring pulse resolveHit's own attack path
  // gets, gated `isPlayer`-only the same way (no wild ever casts a Kondo
  // move, see KONDO_MOVE_IDS' own comment).
  private resolveSelfBuff(isPlayer: boolean, move: Move, onDone: () => void, ultraquantum = false) {
    const pos = isPlayer ? this.playerAnchor : this.opponentAnchor;
    const targetCrystal = isPlayer ? this.playerCrystal : this.opponentCrystal;
    const level = isPlayer ? getMoveLevel(this.game.registry, move.id) : 0;

    // The turn moves on from the buff's landing, not its cast, like every
    // other move (TURN_GAP_MS runs from a landing): a leveled buff's last
    // ring lands most of a second after the cast, and handing the turn over
    // at the cast would put the opponent's own hit on this same crystal
    // while the buff's squash is still playing.
    playAttackEffect(
      this,
      move.class,
      pos,
      pos,
      () => {
        this.flashHit(targetCrystal);
        onDone();
      },
      1,
      undefined,
      undefined,
      false,
      0,
      level
    );

    const buffText = this.castBuff(move, isPlayer, ultraquantum);
    // Feynman's level prefix (§5) is the player's own save state -- see
    // resolveHit's own applyResult for the same isPlayer-gated read.
    const displayName = ultraquantum && this.uq ? this.uq.nameOf(isPlayer, move.id, move.name) : isPlayer ? moveDisplayName(this.game.registry, move.id) : move.name;
    const used = say(isPlayer ? 'You used {move}!' : '{who} used {move}!', { who: this.opponentLabel(), move: displayName });
    this.setLogText(`${used}${buffText}`, { room: this.followUpRoom(isPlayer, false) });
  }

  // Raises the cloud one of Kondo's five moves raises (KONDO_CLOUD_BY_MOVE),
  // on whichever slot the caster spent on it, so it acts from that slot on:
  // a screening cloud screens the hits still to come this round, an
  // Anomalous Cloud pulls the rolls still to come, and a Restoring Cloud
  // mends its caster right here, on the cast itself. It replaces whatever
  // cloud that side already had outright -- one cloud per side, never
  // stacked, so raising a second cloud always means giving up the first.
  // The round is marked as having seen a cast, which is what keeps
  // `tickBuff` from spending a turn of a cloud raised in the same round.
  // Returns the log clause to append (same "stack a clause onto the
  // existing line" pattern as mismatchText/critText use elsewhere).
  private castBuff(move: Move, isPlayer: boolean, ultraquantum: boolean): string {
    const cloud = KONDO_CLOUD_BY_MOVE[move.id];
    if (!cloud) return '';
    this.setStatus(isPlayer, { kind: cloud, turnsLeft: STATUS_DURATION, ultraquantum });
    if (isPlayer) this.buffCastThisRound.player = true;
    else this.buffCastThisRound.enemy = true;
    const healText = cloud === 'restoring' ? this.restore(isPlayer) : '';
    return raiseClause(isPlayer, this.opponentView().name, cloud) + healText;
  }

  // Spends one turn of whatever cloud this side is carrying, and clears and
  // announces it once it runs out. Called on that side's *last* slot of the
  // round only, so a cloud on its final turn keeps screening through every
  // one of that side's earlier slots before it expires; and skipped entirely
  // on a round the same side raised a cloud in, so a cloud is never short a
  // turn for having been cast in a round its caster also attacked in. Either
  // way a cloud lasts exactly STATUS_DURATION rounds past the one it was cast
  // in. A Restoring Cloud mends its caster on each turn it spends, the last
  // one included, so with the cast's own heal a cast mends four times.
  // A cloud of the round itself (`byRound`) is the one kind spent at
  // `roundOver`, and at no swing.
  // Returns the log clause to append, empty when there is nothing to
  // report.
  private tickBuff(isPlayer: boolean, roundOver = false): string {
    if (isPlayer ? this.buffCastThisRound.player : this.buffCastThisRound.enemy) return '';
    const status = this.getStatus(isPlayer);
    if (!status || !!status.byRound !== roundOver) return '';
    const healText = status.kind === 'restoring' ? this.restore(isPlayer) : '';
    status.turnsLeft -= 1;
    if (status.turnsLeft <= 0) {
      this.setStatus(isPlayer, null);
      return healText + expireClause(isPlayer, this.opponentView().name, status.kind);
    }
    this.renderStatusLabel(isPlayer);
    return healText;
  }

  // Updates (or clears) the small status pill under that side's HP bar --
  // called from setStatus (apply/expire) and from tickBuff's plain
  // tick-down path (turnsLeft changed but the buff is still active).
  private renderStatusLabel(isPlayer: boolean) {
    const label = isPlayer ? this.playerStatusLabel : this.opponentStatusLabel;
    const status = this.getStatus(isPlayer);
    label.setText(status ? `${tr(STATUS_INFO[status.kind].label)} (${status.turnsLeft})` : '');
    // Phaser fills a Text object's backgroundColor even when its string is
    // empty (nonzero line-height + padding still gives it an area to fill),
    // so the pill's background has to be toggled off explicitly rather than
    // left set -- otherwise an inactive status still renders as a bare box.
    label.setBackgroundColor(status ? HUD_PLATE : '');
  }


  // Quick punchy scale-squash on the target crystal when a projectile
  // effect lands, so hits register even before the HP bar visibly moves.
  // Explicit `from: 1`: a tween with no start value captures whatever scale
  // the crystal has when it begins, so a squash starting while another is
  // still mid-yoyo would capture the squashed scale and settle back on it.
  // An Ultimate throws the crystal back, away from the one who struck, and presses
  // it down: it is there at once and comes back slowly. The x and the angle are
  // free for this, since the bob of a crystal is in its y.
  private flashHit(container: Phaser.GameObjects.Container, thrown = false) {
    // Her figure in the last fight (ultraquantum/mind.ts) moves less.
    const great = container === this.opponentCrystal && !!this.uq?.last?.extent();
    const by = great ? 0.025 : 0.18;
    if (thrown && !great) {
      const mine = container === this.playerCrystal;
      const home = mine ? PLAYER_POS.x : this.opponentPos.x;
      // A golem has more to throw.
      const far = (mine ? -1 : 1) * (!mine && this.isRival ? 0.5 : 1);
      // Set here too, since the hold of the hit stops the tween before it begins.
      const now = { x: home + 30 * far, angle: 13 * far, scaleX: 1.24, scaleY: 0.7 };
      Object.assign(container, now);
      this.tweens.add({
        targets: container,
        x: { from: now.x, to: home },
        angle: { from: now.angle, to: 0 },
        scaleX: { from: now.scaleX, to: 1 },
        scaleY: { from: now.scaleY, to: 1 },
        duration: 760,
        ease: 'Back.easeOut',
      });
      return;
    }
    this.tweens.add({ targets: container, scaleX: { from: 1, to: 1 + by }, scaleY: { from: 1, to: 1 - by }, duration: 90, yoyo: true });
  }

  // Marks an object as part of the arena rather than the HUD (see pullBack).
  private arena<T extends Phaser.GameObjects.GameObject>(obj: T): T {
    return markArena(obj);
  }

  // What lies beyond the target for Skłodowska-Curie's Ultimates
  // (art/attackUltimates.ts's UltimateStage): the point out past the
  // field's left edge, near its top, a meteor is first seen at -- inside
  // what the pulled-back camera sees, outside what the field alone would,
  // and below where the turn-order row sits on the HUD camera, so the point
  // of light is not first seen behind it -- and the painted floor, out to
  // the overscan, a nova gathers from. The row is as tall as the text size
  // makes its label, so the point's height is taken from the row's own bottom
  // edge, carried through the pulled-back zoom into arena coordinates: the
  // arena camera zooms about the field's centre, and ARENA_ZOOM_OUT is the
  // least pulled-back zoom a cast settles at (pullBack), which is where an
  // arena point stands highest on screen.
  private ultimateStage(): UltimateStage {
    const rowBottom = this.turnPreviewRow ? turnPreviewBottom(this.turnPreviewRow) : 0;
    const farY = FIELD_H / 2 + (rowBottom + ULTIMATE_FAR_CLEARANCE - FIELD_H / 2) / ARENA_ZOOM_OUT;
    return {
      far: { x: ARENA_X0 + 50, y: farY },
      floor: { x0: ARENA_X0, x1: ARENA_X0 + ARENA_W, y1: FIELD_H + OVERSCAN_Y },
    };
  }

  // The pulled-back camera. Skłodowska-Curie's Ultimates play against the
  // whole sky and floor, so for their cast the arena camera pulls back to
  // ARENA_ZOOM_OUT -- the meteor is first seen far out at the top-left of
  // what the camera can now see, the nova draws energy up out of the whole
  // visible floor -- and eases back in from the strike, both ways on a Sine
  // rather than a cut. The HUD does not move: from the cast until
  // the blast is over a second camera renders the HUD alone at zoom 1 over the arena
  // camera, and the two split the display list by the arena tag
  // (art/attackFx.ts's markArena -- the backdrop, the crystals, their
  // shadows and every effect object carry it; everything else is HUD). The
  // split is re-run every frame while it lasts (update), so a
  // log line or an HP bar redrawn mid-cast lands on the right camera, and
  // it is undone when the effect ends (resolveHit), so between casts there is one
  // camera as ever and the scripts that walk the display list see it whole.
  // The overscan the backdrop paints (OVERSCAN_X/Y) is what the pulled-back
  // camera looks at past the field's edges; the shade at the frame's corners is
  // HUD-side (farLand.ts's addFrameShade) and keeps framing the screen. impactPunch's shake and
  // flash are the arena camera's, so the HUD holds still through the strike
  // as well.
  private pullBack(out: boolean, ms: number) {
    const main = this.cameras.main;
    if (out) this.splitHud();
    this.hudAway = out;
    const target = out ? Math.min(this.arenaZoom, Math.max(ARENA_ZOOM_OUT * this.arenaZoom, ARENA_ZOOM_FLOOR)) : this.arenaZoom;
    main.zoomTo(target, ms, 'Sine.easeInOut', true);
  }

  // Gives the HUD a camera of its own, so that the arena's can move.
  private splitHud() {
    if (this.hudCam) return;
    this.hudCam = this.cameras.add(0, 0, FIELD_W, FIELD_H, false, 'hud');
    this.splitCameras();
  }

  private splitCameras() {
    const main = this.cameras.main;
    const hud = this.hudCam;
    if (!hud) return;
    for (const obj of this.children.list) {
      if (isArena(obj)) {
        if (!(obj.cameraFilter & hud.id)) hud.ignore(obj);
      } else if (!(obj.cameraFilter & main.id)) {
        main.ignore(obj);
        this.hudIgnored.add(obj);
      }
    }
  }

  private mergeCameras() {
    const main = this.cameras.main;
    const hud = this.hudCam;
    if (!hud) return;
    for (const obj of this.hudIgnored) obj.cameraFilter &= ~main.id;
    this.hudIgnored.clear();
    for (const obj of this.children.list) obj.cameraFilter &= ~hud.id;
    this.cameras.remove(hud);
    this.hudCam = null;
  }

  // An attack is seen without the menu, from its cast until the player is to pick
  // again. Where the camera moves (an Ultimate, an ultraquantum attack) all of the HUD
  // goes, and the bars and the log are back with the hit that they show.
  private menuAway = false;
  private hudAway = false;
  private menuAlpha = 1;
  private hudAlpha = 1;
  private clearView(ms: number) {
    if (!this.turnLock) this.menuAway = false;
    const toward = (at: number, away: boolean) => Phaser.Math.Clamp(at + (away ? -ms : ms) / CLEAR_VIEW_MS, 0, 1);
    this.menuAlpha = toward(this.menuAlpha, this.menuAway);
    this.hudAlpha = toward(this.hudAlpha, this.hudAway);
    // Set anew on every frame, since the menu is also redrawn while it is away.
    this.moveMenu?.setAlpha(this.menuAlpha);
    this.hudCam?.setAlpha(this.hudAlpha);
  }

  update(_time: number, ms: number) {
    if (this.hudCam) this.splitCameras();
    this.clearView(ms);
    this.uq?.update();
    // The menu shows whether it is live: under the lock its buttons and
    // arrows dim. Read every frame rather than set where the lock is taken or
    // released, so a menu redrawn under the lock (the Adapted's reshape)
    // follows it too.
    for (const item of this.moveMenu?.list ?? []) {
      if (item.input || item.getData('dims')) (item as Phaser.GameObjects.Text).setAlpha(this.turnLock ? MENU_LOCKED_ALPHA : 1);
    }
  }

  // The full "hit landed" beat on top of art/attackEffects.ts's own impact
  // shockwave: the crystal squash, a small camera shake (kept subtle --
  // main.ts's canvas background is solid black, so anything punchier reveals
  // it at the field's fixed-coordinate edges), and a brief pale lift of the
  // whole field. The lift is deliberately dim and short: the impact's own
  // shockwave already carries the hit locally, and a full-brightness
  // white flash washes the field out for long enough to swallow whichever
  // silhouette just landed -- the flashier the move, the more it costs.
  private impactPunch(container: Phaser.GameObjects.Container, thrown = false) {
    this.flashHit(container, thrown);
    this.cameras.main.shake(140, 0.006);
    this.liftField(70, 0xe1e8ff, 0.25);
  }

  // A camera flash that tints the field instead of covering it. Phaser's
  // flash() takes a colour and a duration and starts from the effect's own
  // alpha, which is 1, an opaque sheet; the effect keeps the alpha it started
  // from and restores it at its end, so it is set only between flashes.
  private liftField(ms: number, color: number, strength: number) {
    const cam = this.cameras.main;
    if (!cam.flashEffect.isRunning) cam.flashEffect.alpha = strength;
    cam.flash(ms, (color >> 16) & 0xff, (color >> 8) & 0xff, color & 0xff, false);
  }

  // The mirror's own beat for Franklin's Full Reflection (§5): a bright
  // pale-lavender ring bursting outward from the reflecting crystal and
  // fading in about the time the impact shockwave takes, so the eye reads
  // "it bounced off here" before the attacker's own squash lands. Additive
  // and short, in Franklin's own palette rather than gold (STYLE.md's
  // passive-halo rule), and part of the arena so it follows the crystal
  // under a pulled-back camera.
  private reflectFlash(container: Phaser.GameObjects.Container) {
    const ring = this.arena(this.add.graphics());
    ring.setBlendMode(Phaser.BlendModes.ADD);
    ring.lineStyle(3, 0xe8dcff, 0.9);
    ring.strokeEllipse(0, 0, 70, 70);
    ring.lineStyle(1, 0xc9a8ff, 0.6);
    ring.strokeEllipse(0, 0, 50, 50);
    ring.setPosition(container.x, container.y);
    this.tweens.add({
      targets: ring,
      scaleX: { from: 0.5, to: 1.7 },
      scaleY: { from: 0.5, to: 1.7 },
      alpha: { from: 1, to: 0 },
      duration: 300,
      ease: 'Cubic.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  // Whether this fight is with an ordinary wild crystal that the player has met and not
  // beaten yet, on either road. Superposition Mode lists every crystal from the start.
  private neverBeaten(road: UltraquantumBattle | null): boolean {
    const { registry } = this.game;
    if (this.isRival || (road && !road.isWild) || registry.get('superpositionMode')) return false;
    const names = (key: string) => ((registry.get(key) as DiscoveredMaterial[] | undefined) ?? []).map((m) => m.name);
    const beaten = [...names('defeatedMaterials'), ...((registry.get('ultraquantum') as UltraquantumProgress | null)?.crystals ?? [])];
    return names('discoveredMaterials').includes(this.wild.name) && !beaten.includes(this.wild.name);
  }

  private endBattle(won: boolean) {
    this.battleOver = true;
    if (won) playVictorySfx();
    else playDefeatSfx();
    // Nulled, not just destroyed -- switchMovePage's `!this.moveMenu`
    // guard checks the field itself, and a destroy()ed Container is still a
    // truthy JS reference, so leaving this set would make that guard clause
    // permanently inert instead of the real second line of defense it's
    // meant to be (turnLock alone already blocks it today, see that guard's
    // own comment, but this is the one that has to keep working if that
    // ever changes).
    this.moveMenu?.destroy(true);
    this.moveMenu = undefined;
    // Before the life of the player is written back: outside the state it is
    // measured on the normal bar.
    const road = this.uq?.quantumEnemy ? this.uq : null;
    const firstWin = won && this.neverBeaten(road);
    const spoils = this.uq?.finish(won, this.wild);
    this.uq = null;

    const stake = spoils?.stake ?? (this.isRival ? 2 : 1) * battleStakeForWorld(this.world, this.epoch);
    const tokens = (this.game.registry.get('qumatessence') as number) || 0;
    const newTokens = won ? tokens + stake : Math.max(0, tokens - stake);
    this.game.registry.set('qumatessence', newTokens);

    // Win or lose, the player crystal is fully healed afterward -- only the
    // qumatessence stake is on the line, not attrition into the next fight.
    this.game.registry.set('playerHp', this.playerMaxHp);

    // Beating the world's gating rival crystal is what actually unlocks
    // the guardian's shop/panel and the way to the next world -- see
    // OverworldScene.showRivalEncounter.
    if (won && this.isRival && !spoils) {
      const rivalDefeated = (this.game.registry.get('rivalDefeated') as Record<number, boolean>) ?? {};
      this.game.registry.set('rivalDefeated', { ...rivalDefeated, [this.world]: true });
    }

    // Rivals are gate encounters, not collectible materials (same rule as
    // OverworldScene's discoveredMaterials), so only an ordinary wild win is
    // ever offered to Dresselhaus's transmutation panel.
    if (won && !this.isRival && !spoils) {
      const defeated = (this.game.registry.get('defeatedMaterials') as DiscoveredMaterial[]) ?? [];
      if (!defeated.some((m) => m.name === this.wild.name)) {
        this.game.registry.set('defeatedMaterials', [...defeated, { name: this.wild.name, type: this.wild.type }]);
      }
    }
    persistFromRegistry(this.game.registry);

    const lost = tokens - newTokens;
    const tokenText = won ? say('+{n} qumatessence!', { n: stake }) + (spoils?.essence ? `${this.portal ? '\n\n' : '  '}${spoils.essence}` : '') : lost > 0 ? say('-{n} qumatessence...', { n: lost }) : 'Nothing is lost this time.';
    // opponentView() rather than this.wild -- for World 10's rival, this
    // reads the type of whatever real compound it last reshaped into (or the
    // player's own mirrored type, if the fight ended before its first
    // transmutation), so the closing flavor and blurb actually match whichever
    // form was just beaten instead of a placeholder type that was never meant to
    // be shown.
    // The finale's last stage falling gets its own closing line in place of
    // both (data/story.ts's FINALE_VICTORY_LINE): what was beaten was a
    // sample of the environment, and a compound's greeting and Materialdex
    // blurb would describe whichever compound it happened to be answering as.
    // A loss to its later two stages likewise: the record and the bath are
    // not compounds, and the whole finale restarts from the first form, which
    // is what the finale's own defeat line says (FINALE_DEFEAT_LINE). A loss
    // to the first stage keeps the compound-keyed line and blurb every rival
    // loss shows, for whichever real compound the Adapted was wearing.
    // The blurb follows the Settings station's Text Length row
    // (data/materialdex.ts's materialBlurbFor), as the finale's two lines do.
    const finaleWon = won && this.finaleStage === 3;
    const finaleLost = !won && this.finaleStage >= 2;
    const words = spoils?.words;
    const flavor = words
      ? words.flavor
      : spoils?.line
      ? spoils.line
      : finaleWon
      ? road?.bossLine(true) ?? finaleVictoryLineFor(storyLength(this.game.registry))
      : finaleLost
        ? road?.bossLine(false) ?? finaleDefeatLineFor(storyLength(this.game.registry))
        : won
          ? this.portal || this.isRival
            ? golemVictoryLine(this.opponentView(), this.portal ? 'portal' : road ? 'quantumPass' : 'pass')
            : victoryLine(this.opponentView())
          : defeatLine(this.opponentView());
    // Looked up under the compound's own name, which the Adapted's form does
    // not carry (transmuteAdapted).
    const fought = this.opponentView();
    const blurbOf = { name: this.portal ?? this.adaptedAs ?? fought.name, type: fought.type };
    const blurb = words ? words.blurb : finaleWon || finaleLost ? '' : materialBlurbFor(blurbOf, storyLength(this.game.registry));
    // The way out of the summary is a key and a tap alike, and it says
    // whichever one the player is holding the game by: on a touchscreen this
    // is the one screen in the game with no button of its own, so without the
    // tap there would be no way off it at all.
    const returnHint = !fingerWalks(this.game.registry)
      ? 'Press Space to return.'
      : isHandheldDevice()
        ? 'Tap the screen to return.'
        : 'Tap the screen, or press Space, to return.';
    const listed = qumatexEntries(this.game.registry);
    const sign = firstWin ? say('Now in your Qumatex, {n} of {of}', { n: listed.filter((e) => e.discovered).length, of: listed.length }) : undefined;
    this.showSummary(flavor, words?.payout ?? tokenText, won, blurb, returnHint, words?.lesson, sign);

    // Both ways out are armed only after a short grace period, which absorbs
    // a stray double-click on the move button that just ended the fight: it
    // would otherwise dismiss the summary (the one screen where the fight's
    // physics is actually stated) before it has been read. A SPACE already
    // held down does not count at all (ui/keys.ts). The grace also guards the general hazard any
    // scene-level dismiss listener armed from inside a click handler faces:
    // Phaser emits the scene-level POINTER_DOWN for the very press that armed
    // it, so a listener registered on the spot fires immediately.
    let left = false;
    const leave = () => {
      if (left) return;
      left = true;
      changeScene(this, this.after, { world: this.world, afterBattle: true, won, portal: this.portal });
    };
    this.time.delayedCall(VICTORY_DISMISS_GRACE_MS, () => {
      onKeyPress(this, 'SPACE', leave);
      this.input.once(Phaser.Input.Events.POINTER_DOWN, leave);
    });
  }
}
