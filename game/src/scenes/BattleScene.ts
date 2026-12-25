import Phaser from 'phaser';
import { changeScene } from '../ui/sceneChange';
import { addPanelFrame, type PanelFrame } from '../ui/waveFrame';
import { makeMoveIcon } from '../art/moveIcons';
import { PLATE_LABEL_DROP } from '../ui/gameFont';
import { killTweensDeep, makeCrystal, setTweensPausedDeep } from '../art/crystals';
import { makeBossCrystal } from '../art/boss';
import { makeModelOfYou } from '../art/modelOfYou';
import { makeQuantumAdapted, retintQuantumAdapted } from '../art/quantumAdapted';
import { addScreeningAura, removeScreeningAura } from '../art/screeningAuras';
import { shade, blend, beyond, litBy, hashSeed, seededRandom } from '../art/colors';
import { getBiome } from '../art/biomes';
import type { Biome, WallTheme } from '../art/biomes';
import { wallThemeOf } from './overworld/terrain/plan';
import { TERRAIN_ACCENTS } from './overworld/terrain/materials';
import { drawConsumingStandRow } from './overworld/terrain/materials/consuming';
import { drawSeaStandRow } from './overworld/terrain/materials/coast';
import { isSeaTint } from '../world/generators/world6';
import type { AccentTile, BattleLocale, OffPathKind } from './overworld/terrain/types';
import { DISTANT_SELVES, MAX_CREST, type DistantSelf, type HorizonPoint } from '../art/horizons';
import { drawStarNetwork, drawStarCanopy } from '../art/stars';
import type { ProjectedPoint } from '../art/perspective';
import { playAttackEffect, followAnchor, ANALYTIC_SHAPES, ULTIMATE_SHAPES, type EffectAnchor } from '../art/attackEffects';
import { isArena, markArena } from '../art/attackFx';
import { bakeLayers } from '../art/bake';
import { drawCloud } from '../art/clouds';
import type { UltimateStage } from '../art/attackUltimates';
import { drawFranklinPassiveHalo } from '../art/passiveHalos';
import { fontPx, fontScale } from '../ui/text';
import { onKeyPress } from '../ui/keys';
import { armPressGrace, inPressGrace, SCENE_GRACE_MS } from '../ui/pressGrace';
import { installFullscreenKey } from '../ui/fullscreen';
import { hasMath, makeQuestionText, makeFormulaButton } from '../ui/mathtext';
import { HUD_PLATE, GOLD_ACCENT, GOLD_ACCENT_HEX, REFERENCE_BLUE_GREY, REFERENCE_BLUE_GREY_HEX, ON_BUTTON, PLATE_BUTTON } from '../ui/theme';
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
  KONDO_MOVE_IDS,
  SCREENING_CHANNELS,
  KONDO_MOVE_BY_CLOUD,
  KONDO_CLOUD_BY_MOVE,
  isScreeningChannel,
  typesHosting,
  allCrystals,
  compatibleMoves,
  ORDINARY_MOVE_IDS,
  GOLEM_MOVE_IDS,
  quasiparticleLabel,
  moveShapeName,
} from '../data/materials';
import {
  battleStakeForWorld,
  resolveHitDamage,
  MISMATCH_MULTIPLIER,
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
import { DEFAULT_DIFFICULTY_TIER, DEFAULT_TOUCH_CONTROLS, touchControlsActive, storyLength, storyScreensEnabled } from '../data/settings';
import { FINALE_STAGES, finaleStageFor, finaleVictoryLineFor, finaleDefeatLineFor } from '../data/story';
import { hasStoryPlate, makeStoryPlate, STORY_PLATE_W, STORY_PLATE_H } from '../art/storyPlates';
import type { DifficultyTier, TouchControlsMode } from '../data/settings';
import { victoryLine, defeatLine } from '../data/greetings';
import { PASSIVES, allActivePassiveIds, builtInPassiveIds, passiveName } from '../data/passives';
import { materialBlurbFor } from '../data/materialdex';
import { ANALYTIC_QUESTIONS, ULTIMATE_QUESTIONS, getQuestions } from '../data/quiz';
import { persistFromRegistry } from '../data/save';
import type { DiscoveredMaterial } from '../data/save';
import type { Material, Move, MoveClass, Stats } from '../data/types';
import { music } from '../audio/music';
import {
  FIELD_W,
  FIELD_H,
  FLOOR_EDGE_Y,
  HORIZON_Y,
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
  LOG_WRAP_WIDTH,
  LOG_WRAP_WIDTH_VICTORY,
  STATUS_PILL_COLOR,
  drawNameplate,
  drawBossBar,
  drawTurnPreview,
  type Nameplate,
  type OpponentIcon,
} from './battle/hud';
import { addScrim } from './panels/scrim';
import { GAME_FONT_FAMILY } from '../ui/gameFont';

// Which backdrop the arena draws. 'realistic' is the one the game ships
// (drawRealisticBackdrop: a projected ground plane, the world's own surround
// standing in it, its distant self on the horizon and depth-interleaved
// mist). 'layered' (sky wash, seeded ridgelines, two flat ground bands) and
// 'bands' (four gradient bands) are the earlier treatments, kept switchable so
// the three can be compared on the same encounter rather than from memory.
const BACKDROP_MODE: 'layered' | 'bands' | 'realistic' = 'realistic';

// The arena is painted this far past the field on every side, so a camera
// pulled back for an Ultimate (pullBack, ARENA_ZOOM_OUT) looks at painted
// sky, surround and floor rather than the canvas edge: at ARENA_ZOOM_OUT
// the camera sees FIELD_W / ARENA_ZOOM_OUT by FIELD_H / ARENA_ZOOM_OUT of
// the world (1186 x 667 -- 166 past each side, 93 above and below). Only
// the realistic backdrop, the mode in use, paints the overscan; the layered
// and band modes paint the field alone.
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
// The texture the realistic backdrop's painted-once layers are baked into
// at the start of every battle (drawRealisticBackdrop).
const BACKDROP_TEXTURE = 'battle-backdrop';
// The painted arena's horizontal extent.
const ARENA_X0 = -OVERSCAN_X;
// How far under the turn-order row's bottom edge, in screen pixels, a meteor's
// first point of light stands (ultimateStage).
const ULTIMATE_FAR_CLEARANCE = 4;
const ARENA_W = FIELD_W + OVERSCAN_X * 2;
// How long the camera takes to pull back at an Ultimate's cast, and to ease
// back in from its strike.
const ULTIMATE_PULL_BACK_MS = 1200;
const ULTIMATE_PULL_IN_MS = 900;

// The four-band backdrop's own geometry, top down. The floor takes whatever is
// left, which is most of the lower half -- it is where the fight happens.
const BAND_SKY_H = 96;
// Above the opponent's own feet (OPPONENT_POS.y 162, BOSS_OPPONENT_POS.y 184),
// which is what puts both fighters on the walkable ground instead of leaving
// one of them hovering over the surround.
const BAND_FLOOR_EDGE_Y = 172;
// The mist's reach above and below the horizon, and how dense it gets. Alpha,
// never a fill: mist with an edge is a wall.
const BAND_MIST_RISE = 34;
const BAND_MIST_FALL = 46;
const BAND_MIST_ALPHA = 0.5;

// ---------------------------------------------------------------------------
// The realistic backdrop (drawRealisticBackdrop), top down.
// ---------------------------------------------------------------------------
// Where the furthest ground meets the sky. Everything below it is one ground
// plane seen in perspective; everything above it is air.
const R_HORIZON_Y = 124;
// The near edge of the impassable surround, which is the far edge of the
// walkable floor the fight stands on. Above both fighters' ground contact
// (a crystal's shadow sits at its own y + SHADOW_DROP, the wild opponent's
// lowest at 208), so both of them stand on walkable ground.
const R_FLOOR_EDGE_Y = 172;
// How that plane is projected: screen y = R_HORIZON_Y + R_FLOOR_K / d, so
// distance 1 lands on the bottom edge of the frame and the floor's far edge
// falls at d ≈ 5. One-over-distance is the whole of perspective on a flat
// plane, and every size, spacing and density drawn on the floor is derived
// from it rather than picked per row -- which is what makes the texture
// gradient (marks growing and thinning out as they come forward) read as
// distance instead of as decoration.
const R_FLOOR_K = FIELD_H - R_HORIZON_Y;
// Lane width at unit distance, in pixels. Sets how fast the ground's own
// texture converges toward the vanishing point.
const R_LANE_K = 118;
// The impassable surround stands beyond the floor's far edge, in rows at these
// fractions of the way from the horizon down to that edge. Spaced like
// one-over-distance rather than evenly: the far rows crowd toward the horizon
// the way real ground does.
const R_SURROUND_ROWS = [0.14, 0.22, 0.34, 0.5, 0.72, 1] as const;
// How much ground one tile of the surround covers at the row standing on the
// floor's own far edge, in pixels. Further rows divide it by their own
// perspective scale, so the stand thickens toward the horizon by itself.
const R_STAND_TILE = 74;
// How much of the air a surface has behind it at the horizon, and at the
// floor's far edge. Aerial perspective is the backdrop's main depth cue and
// its main legibility control at once: everything distant converges on one
// colour, so nothing far away can carry enough local contrast to compete with
// the crystals in front of it.
const R_DROWN_FAR = 0.88;
const R_DROWN_NEAR = 0.16;
// How much of the world's light (art/biomes.ts's `light`) lies on the walkable
// floor and on the impassable ground. It moves their hue and leaves their
// value (art/colors.ts's `litBy`), which is what lets the ground be rich in
// colour while the crystals keep the contrast they are found by.
const R_LIGHT_FLOOR = 0.58;
const R_LIGHT_GROUND = 0.35;
// The share of its air that the surround standing beyond the floor keeps in the
// worlds with a clear bright sky (`Biome.clouds`). Their air is the palest
// there is, and a wood or a bed of rubble a few tiles off, drowned in all of
// it, comes out as grey as the sky.
const R_STAND_CLEAR = 0.6;
// The clock the once-drawn backdrop freezes its animated materials and sky
// extras at. A backdrop painted at scene creation would otherwise sample
// whatever millisecond the battle happened to start on, so a swamp moment
// could be caught mid-blink and the Defect Scars' embers between pulses.
// Fixed instead, and chosen so the pulses land bright and the Storm Flats'
// arcs are mid-flash rather than in the nine-tenths of their cycle they are
// dark for -- a storm caught between two flashes is a colour change.
const R_FROZEN_NOW = 2620;
// How many tiles of ground one unit of distance covers, which is what lets a
// world's flat-band ramp (art/biomes.ts's `bands`, the Storm Flats' Landau
// levels) be stepped across the arena floor on the same row numbering the
// overworld steps it on.
const R_ROWS_PER_UNIT = 1.1;

// What each off-path material needs to be drawn at arena scale rather than
// overworld scale. A material sizes its feature off `AccentTile.s` (most of
// them as u = 90·s pixels, a few -- the Storm Flats' scorches, the Vortex
// Glacier's cleavage lines -- in raw `s` pixels), and those two conventions
// are three orders of magnitude apart, so the arena converts its own
// per-row perspective scale into each material's own units here. `core` is
// how often a tile is offered as the material's named feature (a vortex pit,
// a burning moment); `coreScale` overrides the scale for those, since the
// Vortex Glacier's pit is sized in u while the lake around it is not.
interface ArenaMaterial {
  scale: number;
  coreScale?: number;
  core: number;
  // How wide a tile is on the ground, relative to the row's own perspective
  // width -- a colonnade stands further apart than a wood.
  spacing: number;
}

// How much of the air stands between the camera and a point at distance `d`
// on the ground plane. One curve answers for the whole picture -- the floor
// underfoot, the surround beyond it, the stand growing out of it -- which is
// what makes them read as one continuous space rather than as three layers
// that happen to share a palette. Rooted at R_DROWN_NEAR rather than zero
// because even the ground at the player's feet is being seen through the
// world's own air.
function drownAt(d: number): number {
  return R_DROWN_NEAR + (R_DROWN_FAR - R_DROWN_NEAR) * Math.pow(Phaser.Math.Clamp((d - 1) / 29, 0, 1), 0.45);
}

const R_MATERIALS: Record<OffPathKind, ArenaMaterial | null> = {
  // Bare ground draws nothing, which is the Entangled Web's whole surround:
  // there is nothing out there, and the arena says so by leaving it empty.
  solid: null,
  forest: { scale: 0.8, core: 0, spacing: 0.62 },
  // 2.2 tiles of shaft per column, so a quarter of the others' scale still
  // stands the tallest thing in the frame.
  columns: { scale: 0.5, core: 0.12, spacing: 1.4 },
  deadFloor: { scale: 0.9, core: 0, spacing: 1 },
  // Raw-pixel geometry: a scorch spans about 5.4·s, so arena scale is in the
  // tens rather than around one.
  charged: { scale: 14, core: 0, spacing: 1.15 },
  // The lake's cleavage lines are raw-pixel too; its pits are sized in u.
  ice: { scale: 9, coreScale: 0.5, core: 0.3, spacing: 1.1 },
  // Two full-tile washes, the checkerboard and the sea, sized like the bog's.
  coast: { scale: 0.62, core: 0, spacing: 1 },
  bog: { scale: 0.62, core: 0.1, spacing: 1 },
  lava: { scale: 0.8, core: 0, spacing: 1 },
  // Nodes are sized in u like the pits, but a network is many small points
  // rather than one feature per tile, so the scale sits well under one.
  consuming: { scale: 0.55, core: 0, spacing: 0.7 },
};

// How long the end-of-battle summary stays un-dismissable, so that the input
// which ended the fight cannot also be the input that leaves the screen (see
// endBattle). Long enough to swallow a click and its echo, short enough that
// a player reaching for SPACE never feels the screen ignore them. The finale's
// stage screens use it on both sides: before they can be left, and before the
// move menu under them goes live (standFinaleForm).
const VICTORY_DISMISS_GRACE_MS = 400;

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
  ` ${isPlayer ? 'You raise' : `${name} raises`} ${STATUS_INFO[kind].raised}!`;
const expireClause = (isPlayer: boolean, name: string, kind: StatusKind) =>
  ` ${isPlayer ? 'Your' : `${name}'s`} ${STATUS_INFO[kind].expired}.`;
const restoreClause = (isPlayer: boolean, name: string, hp: number) =>
  ` ${isPlayer ? 'You recover' : `${name} recovers`} ${hp} HP.`;

// The clause The Adapted's form adds to a line already on screen, a beat
// after the hit it follows (transmuteAdapted, rollQuantumForm). The line is
// sized with room for it from the start (followUpRoom), for a compound name
// as long as FOLLOW_UP_NAME, which nine in ten of the roster are within. The
// answer names its speaker only after a line of the player's, where "it"
// would read as the player's own move or cloud.
const reshapeClause = (who: string, compound: string) => ` ${who} reshapes into ${compound}!`;
const answerClause = (afterPlayer: boolean, compound: string) =>
  afterPlayer ? ` ${FINALE_STAGES[3].title} answers as ${compound} now.` : ` Now it answers as ${compound}.`;
const FOLLOW_UP_NAME = 'α-Ruthenium Trichloride';
// Single status-pill color for all five (Kondo's own rust-orange, matching
// WORLD_GUARDIANS[8].strokeColor/art/attackEffects.ts's 'screening' entry) --
// the label text itself already names which buff is active.

// Passive pill color -- a fixed blue-violet, deliberately far from
// STATUS_PILL_COLOR's rust-orange so an always-on passive reads as visually
// distinct from a ticking status at a glance.

// A side holds its built-in passives (a hybrid's Hybrid Aura, listed
// first) plus up to PASSIVE_MAX_SLOTS Franklin passives at a time
// (data/passives.ts) -- joined onto a single pill line, '' when empty, the
// same convention STATUS_INFO's pill uses, so a future second owner could
// stack onto the same line without changing this function. passiveName()
// rather than a direct index -- every other read of playerActivePassives/
// opponentActivePassives (activePassives() below) only ever calls .has(id),
// so this is the first spot that actually dereferences one; it answers
// undefined for a stale id left over from a since-renamed passive in an old
// save, which degrades to "that name just doesn't show" instead of throwing
// out of create().
function passivePillText(ids: Set<string>): string {
  return [...ids]
    .map((id) => passiveName(id))
    .filter((name): name is string => !!name)
    .join(' · ');
}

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
const LOG_PAD_X = 12;
// The numbers that rise off a crystal (popNumber).
const NUMBER_LOOK = {
  plain: { px: 26, color: '#ffffff', edge: '#a83224' },
  strong: { px: 36, color: '#ffe066', edge: '#a83224' },
  mend: { px: 26, color: '#c9ffd9', edge: '#14613a' },
};
// The number of a Satellite Reflection comes after the hit's own, and beside it.
const NUMBER_ECHO = { delay: 260, dx: 34, dy: 26 };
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
const MENU_ARROW_HIT_PAD = 10;
// The buttons and arrows while turnLock is held and a press on them does
// nothing (update).
const MENU_LOCKED_ALPHA = 0.45;
// The one tag the move buttons carry that needs explaining, kept deliberately
// terse -- it sits as a dim strip along the panel's bottom edge, out of the
// row budget's way.
const MENU_LEGEND = '!! no natural defense (2x)';
// The Analytic/Ultimate question panel (renderQuestionPanel): as wide as a
// guardian's list+detail panel (scenes/panels/listDetail.ts's
// LIST_DETAIL_PANEL_W), so a question reads at the same measure as the panel
// of the guardian who taught the move, centred in the field and kept this far
// inside its top and bottom edges.
const QUESTION_PANEL_W = 720;
const QUESTION_PANEL_MARGIN = 16;

// A move row across the panel: the quasiparticle's sign at the left, the name
// from MOVE_NAME_X, and the power at the right edge.
const MOVE_ROW_W = MENU_WIDTH - 24;
const MOVE_ROW_PAD = 12;
const MOVE_SIGN_GAP = 8;
const moveSignSize = (btnPx: number) => Math.round(btnPx * 1.35);

// The move buttons' text style, shared by drawMoveMenu's measurement pass
// and addMoveButton's real buttons so that a measured row height is the
// rendered one. `valueW` is the width of the row's own power text, which the
// name wraps clear of. Colour is per button (moveButtonContent) and added on
// top.
function moveButtonStyle(btnPx: number, padY: number, valueW: number): Phaser.Types.GameObjects.Text.TextStyle {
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
  return { fontSize: `${btnPx}px`, fontStyle: 'bold' };
}

interface BattleInitData {
  wild: Material;
  world?: number;
  attackMultiplier?: number;
  isRival?: boolean;
  // Where on that world's map the fight started (scenes/overworld/terrain/
  // plan.ts's sampleBattleLocale). Optional: without it the arena falls back
  // to the world's own default biome and skyline.
  locale?: BattleLocale;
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
}

interface MoveSection {
  label: string;
  ids: string[];
  legend?: string;
}

export class BattleScene extends Phaser.Scene {
  private wild!: Material;
  private world = 1;
  // Where this fight started, when the caller knows (drawBackground). Assigned
  // unconditionally in init() -- Phaser reuses the scene instance across
  // scene.start(), so a battle entered without one has to clear the previous
  // battle's locale rather than inherit it.
  private locale?: BattleLocale;
  private attackMultiplier = 1;
  private isRival = false;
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
  // The baked backdrop and the air its painted stars are drowned toward
  // (drawRealisticBackdrop), for the finale's third stage to lay its own sky
  // directly over the one and in the other (standFinaleForm).
  private backdropImage?: Phaser.GameObjects.GameObject;
  private arenaAir = 0x000000;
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
  // authored moves, then the player's own basic moves, then every basic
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
  private opponentAnchor: EffectAnchor = followAnchor(() => this.opponentCrystal);
  private logText!: Phaser.GameObjects.Text;
  // The panel the log line is written on, as wide as the line may get and as
  // tall as the line is (setLogText).
  private logFrame!: PanelFrame;
  private logBasePx = 14;
  private turnPreviewRow?: Phaser.GameObjects.Container;
  // The dark layer under whichever read-me panel is up (setScrim).
  private scrim?: Phaser.GameObjects.Rectangle;
  private moveMenu?: Phaser.GameObjects.Container;
  // Which page drawMoveMenu is currently showing -- see drawMoveMenu's own
  // comment for why only one renders at a time now. A page is usually one
  // move-kind section (ATTACKS/ANALYTIC/BUFFS) in full, but a section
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
  private pendingPlayerMove: { moveId: string; bonusMultiplier: number } | null = null;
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

  // How the combat log names the opponent. An ordinary encounter is a
  // specimen met in the field, so it is "Wild <compound>", matching the
  // opening line's own "A wild <compound> appeared!"; a rival is a named
  // boss standing in the pass, so it is called by its name alone, the same
  // way its own opening line ("<name> blocks the way onward!") does.
  private opponentLabel(): string {
    const name = this.opponentView().name;
    return this.isRival ? name : `Wild ${name}`;
  }

  init(data: BattleInitData) {
    this.wild = data.wild;
    this.world = data.world ?? 1;
    this.locale = data.locale;
    this.attackMultiplier = data.attackMultiplier ?? 1;
    this.isRival = data.isRival ?? false;
  }

  create() {
    music.play(`battle:${this.world}`);
    // Resolved before drawBackground() (which anchors the opponent's ground
    // shadow off this) and before the opponent's name/bar row below (which
    // anchors off this.opponentPos.x) -- a rival fight's opponent is that
    // world's boss, rendered bigger and at a different position than an
    // ordinary wild encounter (see BOSS_OPPONENT_POS/BOSS_CRYSTAL_SIZE).
    this.opponentPos = this.isRival ? BOSS_OPPONENT_POS : OPPONENT_POS;
    // Also before drawBackground(): the surround's accent tiles take the
    // player's own colour (arenaAccentTile's `playerColor`), and Phaser
    // reuses this scene instance, so reading it any later would paint the
    // previous battle's form -- or none at all, in a session's first fight.
    this.playerMaterial = getPlayerMaterial(this.game.registry);
    this.drawBackground();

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
    const encounterFactor = this.isRival ? 1 : rollEncounterFactor();
    const difficultyTier = (this.game.registry.get('difficultyTier') as DifficultyTier) ?? DEFAULT_DIFFICULTY_TIER;
    const superposition = !!this.game.registry.get('superpositionMode');
    // The epoch (data/balance.ts) is a second multiplier on the same curve,
    // stacked on the tier's.
    this.epoch = clampEpoch(this.game.registry.get('epoch'));
    const statMultiplier = DIFFICULTY_MULTIPLIERS[difficultyTier] * epochStatMultiplier(this.epoch);
    const baseEnemyStats = superposition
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

    // World 10's rival mirrors the player's own current type from turn one
    // (literalizing "a model of you" immediately, not just once it first
    // reacts) -- its look stays "The Adapted"'s own until the first
    // transmutation actually fires (checkEndOrContinue, resolveHit below),
    // and its name for the whole fight.
    this.adaptedForm =
      this.isRival && this.world === 10
        ? { ...this.wild, type: this.playerMaterial.type }
        : null;
    this.finaleStage = this.adaptedForm ? 1 : 0;
    this.finalePool = this.adaptedForm ? [...this.wild.moves] : [];
    this.battleOver = false;
    this.lastOpponentMoveId = null;

    // Each side's active passives (§5) -- read once here, held for the whole
    // battle: built-ins off the material itself (a hybrid's Hybrid Aura,
    // listed first so the pill reads "what you are, then what you learned"),
    // then Franklin's off the save for the player. The opponent's are read
    // off `this.wild` -- a World 10 wild hybrid carries the aura, while the
    // Adapted (named as the rival, never as a hybrid, whatever real compound
    // it later reshapes into) never does: it is a model of a material, not a
    // fused one.
    this.playerActivePassives = new Set([...builtInPassiveIds(this.playerMaterial), ...allActivePassiveIds(this.game.registry)]);
    this.opponentActivePassives = new Set(builtInPassiveIds(this.wild));
    // Franklin's ground halos (art/passiveHalos.ts), one per active Franklin
    // passive (`id in PASSIVES` -- a built-in passive has no halo of its own,
    // a hybrid's additive glow already being its aura) stacked around the
    // same shadow, drawn once here rather than per-turn -- no Franklin
    // passive is ever active for the opponent side, so only the player's
    // own ground shadow ever gets them. Drawn before the player crystal
    // itself (create()'s own later section) so they render behind it,
    // anchored to the shadow ellipse's position (drawBackground's own
    // `PLAYER_POS.x, 392`) rather than wrapped around the crystal body the
    // way addBoostHalo's temporary aura is.
    const franklinPassiveIds = [...this.playerActivePassives].filter((id) => id in PASSIVES);
    if (franklinPassiveIds.length > 0) {
      // Part of the arena (they lie on the floor under the crystal), so they
      // follow the crystal under a pulled-back camera rather than staying
      // on the HUD.
      const haloLayer = this.arena(this.add.container(0, 0));
      for (const id of franklinPassiveIds) {
        drawFranklinPassiveHalo(this, haloLayer, PLAYER_POS.x, PLAYER_POS.y + SHADOW_DROP, id, 65, 15);
      }
    }

    const savedHp = (this.game.registry.get('playerHp') as number) || this.playerMaxHp;
    this.playerHp = Math.min(savedHp, this.playerMaxHp);
    this.opponentHp = this.opponentMaxHp;
    this.turnLock = false;
    this.movePageIndex = 0;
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
    this.hudIgnored.clear();
    this.arenaZoom = 1;
    this.playerPlate = undefined;
    this.turnPreviewRow = undefined;
    this.moveMenu = undefined;
    this.scrim = undefined;
    this.sampledName = '';
    this.adaptedAs = null;

    // The sky over the arena, on both crystals.
    const { rim } = this.locale?.biome ?? getBiome(this.world);

    // A rival fight's opponent is that world's boss -- render it with the
    // same gigantic, multi-shard look it has standing at the goal tile in
    // the overworld (art/boss.ts's makeBossCrystal), not the plain shared
    // makeCrystal() every ordinary wild encounter uses.
    this.opponentCrystal = this.arena(
      this.isRival
        ? makeBossCrystal(this, BOSS_CRYSTAL_SIZE, this.opponentView().color, this.opponentView().variant, { footDrop: SHADOW_DROP })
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
    this.bobCrystal(this.playerCrystal, PLAYER_POS.y);

    if (this.attackMultiplier !== 1) {
      if (this.attackMultiplier > 1) this.addBoostHalo(this.playerCrystal);
      else this.addFailCloud(this.playerCrystal);
    }

    // Player nameplate, floating above the player's own head exactly the way
    // the opponent's does. Room for the Kondo status pill is reserved only
    // when this form actually has one of his moves to cast (the plate is
    // bottom-anchored, so an unreserved pill would shove the name and bar
    // upward on the turn it lands).
    this.currentMoveIds = getBattleMoves(this.game.registry);
    this.drawPlayerPlate();

    const openingLine = this.isRival ? `${this.wild.name} blocks the way onward!` : `A wild ${this.wild.name} appeared!`;
    this.logFrame = addPanelFrame(this, LOG_X, LOG_Y, LOG_WRAP_WIDTH, 32, REFERENCE_BLUE_GREY, { radius: 12, big: false }).setOrigin(0, 0);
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
    onKeyPress(this, 'LEFT', () => this.switchMovePage(-1));
    onKeyPress(this, 'RIGHT', () => this.switchMovePage(1));
    installFullscreenKey(this);

    this.updateBars();
    // The move menu comes up where the encounter panel had its answers.
    armPressGrace(SCENE_GRACE_MS);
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
  private moveSections(moveIds: string[]): MoveSection[] {
    return [
      {
        label: 'ATTACKS',
        ids: moveIds.filter(
          (id) => !ANALYTIC_MOVE_IDS.includes(id) && !ULTIMATE_MOVE_IDS.includes(id) && MOVES[id].class !== 'screening'
        ),
      },
      {
        label: 'ANALYTIC',
        ids: moveIds.filter((id) => ANALYTIC_MOVE_IDS.includes(id)),
        legend: '★ right=2x wrong=½x',
      },
      {
        label: 'ULTIMATE',
        ids: moveIds.filter((id) => ULTIMATE_MOVE_IDS.includes(id)),
        legend: '★★★ 3/3 correct or it whiffs',
      },
      {
        label: 'BUFFS',
        ids: moveIds.filter((id) => MOVES[id].class === 'screening'),
        legend: `self-buff, no damage, ${STATUS_DURATION} turns`,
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
  // own.
  private moveMenuPages(moveIds: string[]): MoveSection[] {
    return this.moveSections(moveIds).flatMap((section) => {
      if (section.ids.length <= MOVE_MENU_MAX_ROWS) return [section];
      const pageCount = Math.ceil(section.ids.length / MOVE_MENU_MAX_ROWS);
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
      const measureLegend = this.add.text(0, 0, MENU_LEGEND, legendStyle);
      const measureEmpty = this.add.text(0, 0, 'No usable moves', { fontSize: fontPx(this, 11), wordWrap: { width: MENU_WIDTH - 16 } });
      const height = 8 + measureEmpty.height + 8 + measureLegend.height + 8;
      measureLegend.destroy();
      measureEmpty.destroy();
      const menuTop = MENU_BOTTOM - height;

      const empty = this.add
        .text(MENU_X + MENU_WIDTH / 2, menuTop + 8, 'No usable moves', {
          fontSize: fontPx(this, 11),
          color: '#cfd8ff',
          align: 'center',
          wordWrap: { width: MENU_WIDTH - 16 },
        })
        .setOrigin(0.5, 0);
      container.add(empty);
      const legend = this.add
        .text(MENU_X + MENU_WIDTH / 2, menuTop + height - 8, MENU_LEGEND, { ...legendStyle, color: REFERENCE_BLUE_GREY_HEX, align: 'center' })
        .setOrigin(0.5, 1);
      container.add(legend);
      const bg = addPanelFrame(this, MENU_X, menuTop, MENU_WIDTH, height, GOLD_ACCENT).setOrigin(0, 0);
      container.addAt(bg, 0);
      return;
    }

    const pages = this.moveMenuPages(moveIds);
    if (this.movePageIndex >= pages.length) this.movePageIndex = 0;
    const section = pages[this.movePageIndex];
    const showPager = pages.length > 1;
    const headerLabelText = showPager ? `${section.label} (${this.movePageIndex + 1}/${pages.length})` : section.label;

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
    const measureLegend = this.add.text(0, 0, MENU_LEGEND, legendStyle);
    const legendH = measureLegend.height + 6;
    measureLegend.destroy();
    const rowsTop = 10;

    const measureHeader = this.add.text(0, 0, headerLabelText, headerStyle);
    const measureArrow = showPager ? this.add.text(0, 0, '◀', arrowStyle) : null;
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
    // throwaway Text in the buttons' own style (moveButtonStyle) rather than
    // assumed, and shrunk in whole-pixel steps -- uniformly across the page,
    // every row sharing one btnPx -- until every label on this page wraps to
    // two lines or fewer *and* the rows as measured fit the budget. Since a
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

    const padY = 5;
    const desiredPx = Math.round(MOVE_BUTTON_PX * scale);
    let btnPx = desiredPx;
    const layoutRows = () => {
      const heights: number[] = [];
      let lines = 1;
      section.ids.forEach((moveId) => {
        const { text, value } = this.moveButtonContent(moveId);
        const power = this.add.text(0, 0, value, moveValueStyle(btnPx));
        const name = this.add.text(0, 0, text, moveButtonStyle(btnPx, padY, power.width));
        lines = Math.max(lines, name.getWrappedText().length);
        heights.push(name.height);
        name.destroy();
        power.destroy();
      });
      const total = heights.reduce((sum, h) => sum + h, 0) + MOVE_ROW_GAP * (heights.length - 1);
      return { heights, lines, total };
    };
    let rows = layoutRows();
    // Floored at 9px -- legibility wins over both guarantees below that
    // floor, on the assumption a label long enough to still wrap 3 lines at
    // 9px never actually occurs (verified for every current move/tag
    // combination, see above). A future move whose tuned name is long enough
    // to break that assumption would need this floor revisited, not just a
    // bigger MENU_WIDTH.
    while (btnPx > 9 && (rows.lines > 2 || rows.total > avail)) {
      btnPx -= 1;
      rows = layoutRows();
    }

    const height = chromeH + rows.total;
    const menuTop = MENU_BOTTOM - height;

    // --- Render pass: identical layout math to the measurement pass above,
    // now building the real, permanent, absolutely-positioned elements at
    // the now-known menuTop.
    const bg = addPanelFrame(this, MENU_X, menuTop, MENU_WIDTH, height, GOLD_ACCENT).setOrigin(0, 0);
    container.addAt(bg, 0);

    const legend = this.add
      .text(MENU_X + MENU_WIDTH / 2, menuTop + height - 8, MENU_LEGEND, {
        ...legendStyle,
        color: REFERENCE_BLUE_GREY_HEX,
        align: 'center',
      })
      .setOrigin(0.5, 1);
    container.add(legend);

    let rowY = menuTop + rowsTop;
    let pagerRowH = 0;
    if (showPager) {
      // The glyph is drawn at arrowStyle's size; what is clicked is its frame
      // grown by MENU_ARROW_HIT_PAD on every side (a hit area in the Text's
      // own local space, which Phaser measures from its top-left whatever
      // its origin), so the target is far larger than the glyph without the
      // header row growing to hold it.
      const arrow = (x: number, glyph: string, delta: number) => {
        const t = this.add.text(x, rowY, glyph, { ...arrowStyle, color: GOLD_ACCENT_HEX }).setOrigin(0.5, 0);
        const hit = new Phaser.Geom.Rectangle(
          -MENU_ARROW_HIT_PAD,
          -MENU_ARROW_HIT_PAD,
          t.width + 2 * MENU_ARROW_HIT_PAD,
          t.height + 2 * MENU_ARROW_HIT_PAD
        );
        t.setInteractive({ hitArea: hit, hitAreaCallback: Phaser.Geom.Rectangle.Contains, useHandCursor: true }).on('pointerdown', () =>
          this.switchMovePage(delta)
        );
        container.add(t);
        return t;
      };
      const leftArrow = arrow(MENU_X + 18, '◀', -1);
      const rightArrow = arrow(MENU_X + MENU_WIDTH - 18, '▶', 1);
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
      this.addMoveButton(container, moveId, y + h / 2, btnPx, padY);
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
  // lasts. Only a genuinely long name (a long tuned name plus an Ultimate's
  // ★★★) breaks onto a second line. Always the player's own move menu, so Feynman's level prefix/
  // effective power apply unconditionally here (unlike resolveHit's own
  // isPlayer-gated read, see that method's own comment).
  private moveButtonContent(moveId: string): { text: string; value: string; color: string } {
    if (KONDO_MOVE_IDS.includes(moveId)) {
      return { text: moveDisplayName(this.game.registry, moveId), value: `${STATUS_DURATION} turns`, color: STATUS_PILL_COLOR };
    }
    const mismatch = !canHost(this.opponentView().type, getTunedMoveClass(this.game.registry, moveId));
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
    return { text: `${displayName}${stars}`, value: `${mismatch ? '!!2x  ' : ''}Pwr ${power}`, color };
  }

  // One move button -- factored out of drawMoveMenu so the per-section loop
  // above doesn't duplicate the click-handler logic three times over.
  private addMoveButton(container: Phaser.GameObjects.Container, moveId: string, centerY: number, btnPx: number, padY: number) {
    const move = MOVES[moveId];
    const { text, value, color } = this.moveButtonContent(moveId);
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
        if (ANALYTIC_MOVE_IDS.includes(moveId)) {
          this.turnLock = true;
          this.showAnalyticQuestion(move, (bonusMultiplier) => {
            this.turnLock = false;
            this.playerAttack(moveId, bonusMultiplier);
          });
        } else if (ULTIMATE_MOVE_IDS.includes(moveId)) {
          this.turnLock = true;
          this.showUltimateQuestions(move, (allCorrect) => {
            this.turnLock = false;
            this.playerAttack(moveId, allCorrect ? 1 : 0);
          });
        } else {
          this.playerAttack(moveId);
        }
      });
    btn.setFixedSize(MOVE_ROW_W, btn.height);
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
    const question = getQuestions(ANALYTIC_QUESTIONS, 1, everVisitedWorlds(this.game.registry))[0];
    this.renderQuestionPanel({
      title: moveDisplayName(this.game.registry, move.id),
      titleColor: GOLD_ACCENT_HEX,
      strokeColor: GOLD_ACCENT,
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
  // again as the answer is picked, before onPick runs: whatever the answer
  // leads to finds the menu in place, and an Ultimate's next question, which
  // onPick opens synchronously, hides it again before a frame is drawn.
  // The title's length varies a lot at runtime: Feynman's level prefix
  // ('Infinite') plus whichever quasiparticle the move is tuned to (e.g.
  // 'Heavy Fermion') can produce "Infinite Heavy Fermion Meteor (question
  // 3/3)", so the title wraps like the prompt below it. If the measured panel
  // still doesn't fit between QUESTION_PANEL_MARGIN and the field's bottom
  // edge -- a long prompt/answer pair on top of a long title at the Large
  // preset -- the whole panel shrinks in fixed steps down to a floor where
  // the 12px body text bottoms out at 9px, the same floor
  // HubScene.renderMaterialdexPanel's own blurb-shrink loop uses.
  private renderQuestionPanel(params: {
    title: string;
    titleColor: string;
    strokeColor: number;
    prompt: string;
    options: { text: string; correct: boolean }[];
    onPick: (correct: boolean) => void;
  }) {
    const { title, titleColor, strokeColor, prompt, options, onPick } = params;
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

      const finish = (correct: boolean) => {
        if (inPressGrace()) return;
        container.destroy(true);
        this.setScrim(false);
        this.moveMenu?.setVisible(true);
        onPick(correct);
      };

      shuffled.forEach((opt) => {
        const btn = this.addAnswerButton(container, y, opt.text, scale, contentWidth, () => finish(opt.correct));
        y += btn.height + 8;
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

    const panel = addPanelFrame(this, FIELD_W / 2, panelHeight / 2, panelWidth, panelHeight, strokeColor);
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
          padY: 5,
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
    container.add(btn);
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
    const questions = getQuestions(ULTIMATE_QUESTIONS, 3);
    let index = 0;

    const askNext = () => {
      if (index >= questions.length) {
        onAnswered(true);
        return;
      }
      const question = questions[index];
      index += 1;
      this.renderQuestionPanel({
        title: `${moveDisplayName(this.game.registry, move.id)} (question ${index}/${questions.length})`,
        titleColor: '#ff66ff',
        strokeColor: 0xff66ff,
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

  // The whole battle backdrop, colored from where on the map the fight
  // started (`locale`, scenes/overworld/terrain/plan.ts's sampleBattleLocale)
  // rather than from the world alone: the encounter tile's own biome supplies
  // the palette, its surroundings the color grade, its coordinates the
  // skyline. Without a locale the world's own biome answers all three, which
  // is the arena a caller that doesn't know where it stands gets.
  //
  // Drawn once per battle entry (not per frame), which is what affords the
  // layered-atmosphere treatment below: eased sky wash, four curved parallax
  // ridgelines, fog/mist blending, theme-keyed color grade, drifting haze,
  // and a corner vignette. It stays a backdrop -- the local read tints and
  // grades an arena rather than restaging the overworld's terrain in it, and
  // the whole value range stays compressed so the crystals read in front.
  private drawBackground() {
    const base = this.locale?.biome ?? getBiome(this.world);
    const tint = this.locale?.regionTint ?? null;
    // A domain tint from the ground around the tile (worlds 1/3/8's colored
    // regions) pulled into the arena's own ground at a fraction, so two
    // domains of one world are distinguishable underfoot without the arena
    // reading as a different world.
    const biome: Biome = tint == null ? base : { ...base, ground: blend(base.ground, tint, 0.3 * this.locale!.tintShare) };

    if (BACKDROP_MODE === 'realistic') {
      this.drawRealisticBackdrop(biome);
      return;
    }
    if (BACKDROP_MODE === 'bands') {
      this.drawBandBackdrop(biome);
      return;
    }

    const g = this.arena(this.add.graphics());

    // Sky as an eased two-segment vertical wash (dark zenith easing into a
    // brighter horizon) rather than one linear gradient -- the mid-stop sits
    // above the geometric middle so the brightening accelerates toward the
    // horizon the way real atmospheric scattering does.
    const skyMid = blend(biome.skyTop, biome.skyBottom, 0.45);
    const skyMidY = Math.round(HORIZON_Y * 0.52);
    g.fillGradientStyle(biome.skyTop, biome.skyTop, skyMid, skyMid, 1);
    g.fillRect(0, 0, FIELD_W, skyMidY);
    g.fillGradientStyle(skyMid, skyMid, biome.skyBottom, biome.skyBottom, 1);
    g.fillRect(0, skyMidY, FIELD_W, HORIZON_Y - skyMidY);
    // A soft glow hugging the horizon, tinted off the biome's own fog color,
    // so the sky melts into the ridgelines instead of meeting them at a
    // clean band boundary.
    const horizonGlow = blend(biome.skyBottom, shade(biome.fogTarget, 20), 0.7);
    g.fillGradientStyle(horizonGlow, horizonGlow, horizonGlow, horizonGlow, 0, 0, 0.5, 0.5);
    g.fillRect(0, HORIZON_Y - 70, FIELD_W, 70);

    if (biome.clouds) {
      this.drawSun(560, 55);
      this.drawClouds(biome);
    }

    // Four stacked ridgeline layers behind the field, each further layer
    // flatter and blended harder toward the sky/fog color (aerial
    // perspective), the nearer ones darker and more sculpted. Silhouettes
    // are Catmull-Rom curves through seeded peak heights, seeded off the
    // encounter tile as well as the world, so every place in a world has its
    // own rolling skyline -- the same spot always the same one -- and the
    // value range stays compressed relative to the crystals fighting in
    // front of it.
    const ridgeLayers: {
      baseY: number;
      count: number;
      minH: number;
      maxH: number;
      color: number;
      alpha: number;
      rim: boolean;
    }[] = [
      // Each layer's color takes an explicit brighten/darken step on top of
      // the sky/fog blend -- in dark biomes the raw blend endpoints sit so
      // close together that the layers would otherwise merge into one lump.
      // The alphas are the backdrop's own: `hillColor` is borrowed as a
      // per-world ridge tone, but `hillAlpha` is the overworld's swallow knob
      // (`art/biomes.ts`) and means nothing here -- the arena is a near view,
      // where a world whose horizon is swallowed still has a skyline.
      { baseY: HORIZON_Y - 26, count: 6, minH: 46, maxH: 122, color: shade(blend(biome.hillColor, biome.skyBottom, 0.58), 11), alpha: 0.95, rim: false },
      { baseY: HORIZON_Y - 16, count: 7, minH: 26, maxH: 84, color: shade(blend(biome.hillColor, biome.skyBottom, 0.34), 4), alpha: 0.95, rim: false },
      { baseY: HORIZON_Y - 4, count: 8, minH: 12, maxH: 46, color: shade(blend(biome.hillColor, biome.fogTarget, 0.15), -5), alpha: 0.85, rim: true },
      { baseY: HORIZON_Y + 6, count: 9, minH: 5, maxH: 24, color: blend(shade(biome.ground, 20), biome.fogTarget, 0.1), alpha: 1, rim: true },
    ];
    const spot = this.locale ? `${this.locale.x},${this.locale.y}-` : '';
    ridgeLayers.forEach((layer, i) => {
      const rand = seededRandom(hashSeed(`battle-ridge-${this.world}-${spot}${i}`));
      const heights = Array.from({ length: layer.count }, () => layer.minH + rand() * (layer.maxH - layer.minH));
      this.drawRidge(g, layer.baseY, layer.color, layer.alpha, heights, layer.rim);
    });

    // The near ground is the corridor seen from where the player was standing:
    // a band of the impassable ground that hems the route in, and in front of
    // it the walkable floor they are actually fighting on. Both colours come
    // from the same `art/biomes.ts` entry the overworld draws that world from,
    // so the arena states which of the two grounds this fight started on --
    // the one thing the backdrop could not say before, and the reason a fight
    // beside a seam looked like a fight in an open field.
    //
    // This is still palette rather than a re-render of the corridor
    // (`STYLE.md`'s battle backdrop rule): two flat bands and an edge, no
    // projection and nothing from `terrain/materials/`, and the walkable band
    // is pulled well down toward the surround's own value rather than drawn at
    // the floor's full brightness, since the backdrop's whole value range is
    // compressed so the crystals and the UI stay in front of it.
    const groundFar = blend(shade(biome.ground, 20), biome.fogTarget, 0.3);
    const groundNear = shade(biome.ground, -18);
    g.fillGradientStyle(groundFar, groundFar, groundNear, groundNear, 1);
    g.fillRect(0, HORIZON_Y, FIELD_W, FIELD_H - HORIZON_Y);

    // The floor's far edge meanders a few pixels around FLOOR_EDGE_Y -- a
    // Catmull-Rom polyline seeded like the ridges (same spot, same edge) --
    // because a terrain boundary drawn ruler-straight across the whole frame
    // reads as stagecraft rather than ground.
    const waver = 5;
    const edgeRand = seededRandom(hashSeed(`battle-floor-${this.world}-${spot}edge`));
    const edgeMargin = 40;
    const edgeCount = 9;
    const edgeStep = (FIELD_W + edgeMargin * 2) / (edgeCount - 1);
    const edgeControls = Array.from(
      { length: edgeCount },
      (_, i) => new Phaser.Math.Vector2(-edgeMargin + i * edgeStep, FLOOR_EDGE_Y + (edgeRand() * 2 - 1) * waver)
    );
    const edgePts = new Phaser.Curves.Spline(edgeControls).getPoints(80);

    // Walkable floor, overdrawn on top of the surround gradient: a solid
    // strip hugging the wavering edge, then the vertical gradient from just
    // below the deepest waver (against a 150px gradient the seam between the
    // two is far too small to see).
    const floorFar = shade(blend(biome.path, biome.ground, 0.34), -4);
    const floorNear = shade(blend(biome.path, biome.ground, 0.26), -14);
    const floorFlatBottom = FLOOR_EDGE_Y + waver + 2;
    g.fillStyle(floorFar, 1);
    g.beginPath();
    g.moveTo(edgePts[0].x, edgePts[0].y);
    edgePts.forEach((p) => g.lineTo(p.x, p.y));
    g.lineTo(FIELD_W + edgeMargin, floorFlatBottom);
    g.lineTo(-edgeMargin, floorFlatBottom);
    g.closePath();
    g.fillPath();
    g.fillGradientStyle(floorFar, floorFar, floorNear, floorNear, 1);
    g.fillRect(0, floorFlatBottom, FIELD_W, FIELD_H - floorFlatBottom);

    // The far edge of the walkable ground, quoting the overworld's own
    // boundary: the impassable side darkens into the join, and a thin lit lip
    // runs along the walkable side of it. Without the lip the two bands read
    // as one gradient; with it, the floor has an edge and the player is
    // standing on something. The shadow is stacked thin translucent bands
    // hugging the curve (a gradient fill can't follow a path), each step
    // small enough not to read as a stripe of its own.
    const edgeShadow = shade(biome.ground, -38);
    [18, 13, 9, 6, 3.5, 1.5].forEach((off) => {
      g.fillStyle(edgeShadow, 0.1);
      g.beginPath();
      g.moveTo(edgePts[0].x, edgePts[0].y - off);
      edgePts.forEach((p) => g.lineTo(p.x, p.y - off));
      for (let i = edgePts.length - 1; i >= 0; i--) g.lineTo(edgePts[i].x, edgePts[i].y);
      g.closePath();
      g.fillPath();
    });
    g.lineStyle(2, blend(floorFar, 0xffffff, 0.45), 0.6);
    g.beginPath();
    g.moveTo(edgePts[0].x, edgePts[0].y + 1);
    edgePts.forEach((p) => g.lineTo(p.x, p.y + 1));
    g.strokePath();
    // Mist pooling just below the horizon, fading out down the field.
    const mist = shade(biome.fogTarget, 25);
    g.fillGradientStyle(mist, mist, mist, mist, 0.32, 0.32, 0, 0);
    g.fillRect(0, HORIZON_Y, FIELD_W, 64);

    this.drawColorGrade(g, biome);
    this.drawHazeBands(biome);

    this.drawBackgroundCrystals(biome);
    this.drawGroundDetail(biome);

    // Corner-only vignette, in a near-black derived from the biome's own
    // sky, pulling the eye toward center-frame. Drawn before the crystals/
    // UI are added so only the backdrop is dimmed, never the foreground.
    this.drawVignette(biome);

    const shadowColor = shade(biome.ground, -40);
    // Anchored to the live this.opponentPos (set before drawBackground() is
    // called, see create()'s own comment) rather than the plain OPPONENT_POS
    // constant, so the shadow still sits under the crystal in a rival fight,
    // where the opponent actually renders at BOSS_OPPONENT_POS instead.
    this.arena(this.add.ellipse(this.opponentPos.x, this.opponentPos.y + SHADOW_DROP, 120, 28, shadowColor, 0.35));
    this.arena(this.add.ellipse(PLAYER_POS.x, PLAYER_POS.y + SHADOW_DROP, 130, 30, shadowColor, 0.35));
  }

  // The four-band backdrop: walkable, impassable, mist, sky, bottom to top,
  // every colour taken from the encounter's own biome so one function serves
  // all ten worlds and each one arrives in its own palette without a line of
  // per-world code.
  //
  // The bands are not equal and their edges are not lines. This is the same
  // depth model the overworld draws with, restated without projection: the
  // floor the fight is on fills the near half of the frame, and everything
  // beyond it -- the impassable ground, the mist, the sky -- compresses toward
  // the horizon the way distance actually compresses. Both fighters stand on
  // the floor, since a corridor seen from inside it puts what is further along
  // it higher up the frame rather than on different ground.
  //
  // What sells it is the air rather than the bands. Every surface fades toward
  // `fogTarget` as it recedes, so the floor's far end, the surround above it
  // and the sky all meet in the same haze instead of butting against each
  // other; the mist itself is drawn as a band whose *alpha* rises and falls,
  // never a stripe with edges of its own. A hard edge across the full width of
  // the frame is the highest-contrast thing that can be in it -- higher than
  // any crystal or HP bar -- which is why the flat version of this backdrop
  // failed the arena's legibility gate in seven worlds out of ten.
  private drawBandBackdrop(biome: Biome) {
    const g = this.arena(this.add.graphics());

    // Everything distant converges on one air colour, so the bands have
    // somewhere to meet. Held between the fog and the sky's own bottom, which
    // is what stops the horizon reading as a line drawn across the frame.
    const air = blend(biome.fogTarget, biome.skyBottom, 0.45);
    const skyLow = blend(biome.skyBottom, air, 0.55);

    g.fillGradientStyle(biome.skyTop, biome.skyTop, skyLow, skyLow, 1);
    g.fillRect(0, 0, FIELD_W, BAND_SKY_H);

    // The impassable ground beyond the floor's far edge: almost entirely air
    // where it meets the sky, resolving into its own colour as it comes
    // forward to the edge.
    const surroundFar = blend(biome.ground, air, 0.85);
    const surroundNear = blend(biome.ground, air, 0.12);
    g.fillGradientStyle(surroundFar, surroundFar, surroundNear, surroundNear, 1);
    g.fillRect(0, BAND_SKY_H, FIELD_W, BAND_FLOOR_EDGE_Y - BAND_SKY_H);

    // The floor, from a far end deep in the same air to full colour underfoot.
    const floorFar = blend(biome.path, air, 0.45);
    const floorNear = shade(biome.path, -6);
    g.fillGradientStyle(floorFar, floorFar, floorNear, floorNear, 1);
    g.fillRect(0, BAND_FLOOR_EDGE_Y, FIELD_W, FIELD_H - BAND_FLOOR_EDGE_Y);

    // The mist, as a rise and fall of alpha rather than a band with edges --
    // it is air gathering at distance, and air has no boundary.
    const mist = shade(biome.fogTarget, 18);
    g.fillGradientStyle(mist, mist, mist, mist, 0, 0, BAND_MIST_ALPHA, BAND_MIST_ALPHA);
    g.fillRect(0, BAND_SKY_H - BAND_MIST_RISE, FIELD_W, BAND_MIST_RISE);
    g.fillGradientStyle(mist, mist, mist, mist, BAND_MIST_ALPHA, BAND_MIST_ALPHA, 0, 0);
    g.fillRect(0, BAND_SKY_H, FIELD_W, BAND_MIST_FALL);

    // The floor's far edge, marked but never ruled: a few pixels of light on
    // the walkable side, faint enough that it reads as the ground catching the
    // sky rather than as a line drawn between two fills. Without it the two
    // grounds dissolve into each other at this much haze and the backdrop
    // stops saying which one the fight is on, which is the only thing it is
    // here to say.
    g.fillStyle(blend(floorFar, 0xffffff, 0.3), 0.28);
    g.fillRect(0, BAND_FLOOR_EDGE_Y, FIELD_W, 3);

    const shadowColor = shade(biome.ground, -40);
    this.arena(this.add.ellipse(this.opponentPos.x, this.opponentPos.y + SHADOW_DROP, 120, 28, shadowColor, 0.35));
    this.arena(this.add.ellipse(PLAYER_POS.x, PLAYER_POS.y + SHADOW_DROP, 130, 30, shadowColor, 0.35));
  }

  // The arena as the place the fight started in, built from one ground plane
  // in perspective rather than from stacked bands:
  //
  //   sky  ->  this world's distant self  ->  mist  ->  the world's own
  //   impassable surround standing beyond the floor, in receding rows  ->
  //   the walkable floor, textured on the same projection, coming forward
  //   to the bottom of the frame.
  //
  // Two things do the work. The first is **one projection for everything
  // below the horizon**: screen y = R_HORIZON_Y + R_FLOOR_K / d, so a mark's
  // size, the spacing between marks and how many of them fall in a row are
  // all one over the same distance. That is what a texture gradient is, and
  // it is the depth cue a stack of gradients cannot fake. The second is
  // **air between the layers**: every surface is blended toward one air
  // colour by how far away it is, and the mist is drawn as veils *between*
  // the rows rather than as a coat over them, so what is behind a veil is
  // dimmer than what is in front of it and distance reads as volume.
  //
  // The place itself comes from `terrain/materials/` -- the same modules the
  // overworld draws that world's impassable ground with, so the Mean Fields
  // stand a wood beyond the floor, the Stone Lattice a colonnade, the Broken
  // Coast its checkered rock or its sea -- and from `art/horizons.ts`, whose per-world
  // profile stands on the skyline as more of the same world further off.
  // Both arrive already drowned in the arena's air, which is what keeps a
  // loud local material from becoming a loud arena.
  private drawRealisticBackdrop(unlit: Biome) {
    // The impassable ground under the world's own light. The floor takes the
    // same light below, more of it, since it is the nearer and the paler.
    const biome: Biome = { ...unlit, ground: litBy(unlit.ground, unlit.light, R_LIGHT_GROUND) };
    const spot = this.locale ? `${this.locale.x},${this.locale.y}` : 'default';
    const seed = `battle-real-${this.world}-${spot}`;
    // Everything distant converges here. Held between the biome's own fog and
    // the bottom of its sky, so the ground arrives at the same colour from
    // below that the sky arrives at from above and the horizon is a place
    // inside one atmosphere rather than a seam between two.
    const air = blend(biome.fogTarget, biome.skyBottom, 0.4);
    // Kept for the finale's third stage, whose own sky (standFinaleForm's
    // canopy) is drowned toward the same air the painted stars are.
    this.arenaAir = air;
    // Where the painted-once layers begin: everything added from here to the
    // horizon veil is flattened into one texture below (art/bake.ts).
    const paintedFrom = this.children.length;
    const g = this.arena(this.add.graphics());

    // Sky: a three-stop wash whose brightening accelerates downward, the way
    // scattering does, ending in the air colour at the horizon line itself.
    const skyLow = blend(biome.skyBottom, air, 0.75);
    const skyMid = blend(biome.skyTop, skyLow, 0.5);
    const skyMidY = Math.round(R_HORIZON_Y * 0.42);
    // Above the field the wash carries on for the pulled-back camera -- the
    // finale's third stage looks at this band for a whole stage
    // (QUANTUM_ARENA_ZOOM) -- as the same gradient continued: it leaves the
    // field's top edge at exactly the slope the field's own sky has there
    // (so there is no seam to see, neither a crease against a flat band nor
    // a kink against a slower one) and eases off toward the zenith, the
    // darkening per pixel decaying over SKY_EASE_PX. Drawn as a stack of
    // linear strips that trace that curve; the top ends about half a
    // skyTop-to-skyMid step beyond skyTop, dark but not black.
    const SKY_EASE_PX = 28;
    const SKY_STRIPS = 8;
    const skyAbove = (up: number) => beyond(biome.skyTop, skyMid, (SKY_EASE_PX * (1 - Math.exp(-up / SKY_EASE_PX))) / skyMidY);
    for (let i = 0; i < SKY_STRIPS; i++) {
      const upLow = (OVERSCAN_Y * i) / SKY_STRIPS;
      const upHigh = (OVERSCAN_Y * (i + 1)) / SKY_STRIPS;
      const cHigh = skyAbove(upHigh);
      const cLow = skyAbove(upLow);
      g.fillGradientStyle(cHigh, cHigh, cLow, cLow, 1);
      g.fillRect(ARENA_X0, -upHigh, ARENA_W, upHigh - upLow + 1);
    }
    g.fillGradientStyle(biome.skyTop, biome.skyTop, skyMid, skyMid, 1);
    g.fillRect(ARENA_X0, 0, ARENA_W, skyMidY);
    g.fillGradientStyle(skyMid, skyMid, skyLow, skyLow, 1);
    g.fillRect(ARENA_X0, skyMidY, ARENA_W, R_HORIZON_Y - skyMidY);

    if (biome.clouds) {
      this.drawSun(596, 34);
      this.drawClouds(biome);
    }

    // The starfield the last four worlds carry (art/stars.ts): the network
    // the overworld assembles overhead from World 7 and finishes in World 10,
    // in the arena's sky at the same stage, under the mist as the overworld
    // draws it, and frozen at R_FROZEN_NOW with everything else painted once.
    drawStarNetwork({ g, world: this.world, horizonY: R_HORIZON_Y, target: air, now: R_FROZEN_NOW });
    // The same network again a field's width to either side, so the
    // overscan's sky carries stars out to the edge of what a pulled-back
    // camera sees rather than ending at the field's own.
    for (const shift of [-FIELD_W, FIELD_W]) {
      g.save();
      g.translateCanvas(shift, 0);
      drawStarNetwork({ g, world: this.world, horizonY: R_HORIZON_Y, target: air, now: R_FROZEN_NOW });
      g.restore();
    }

    // The distance, in two passes of this world's own profile: a far echo
    // half the height and nearly all air, and the profile itself in front of
    // it. A distant self is how a world looks from a world away, and what is
    // a world away across the world being stood in is more of the same
    // world -- the arena has no forward direction for a neighbour to sit in.
    const self = DISTANT_SELVES[this.world];
    if (self && self.points.length > 1) {
      this.drawArenaSilhouette(g, self, 0.5, blend(biome.hillColor, air, 0.92), 0.75, 14);
      this.drawArenaSilhouette(g, self, 1, blend(biome.hillColor, air, R_DROWN_FAR), 0.85, 0);
    }
    // The half of a distant self a filled outline cannot say -- the Storm
    // Flats' arcs, the Entangled Web's filament glints, the Screened Swamp's
    // reed beds, the Defect Scars' burning notches. Frozen at R_FROZEN_NOW,
    // since the backdrop is painted once.
    self?.sky?.({ g, horizonY: R_HORIZON_Y, target: air, now: R_FROZEN_NOW, world: this.world, route: [] });

    // The mist the silhouette's feet stand in: densest along the horizon
    // line, thinning up into the world's own sky and down onto the ground.
    this.drawArenaVeil(g, air, 0.4, 58, 22);

    // The impassable ground beyond the floor, as a plane rather than a band:
    // all air where it meets the horizon, its own colour by the time it
    // reaches the floor's edge.
    const baseGy = this.locale?.y ?? 40;
    this.drawGroundPlane(g, biome.ground, biome, air, R_HORIZON_Y, R_FLOOR_EDGE_Y + 2, baseGy);

    this.drawSurroundStand(biome, air, seed);

    // The floor. Its far edge meanders a few pixels rather than ruling a line
    // across the frame, and it is drawn over the stand so the near row of the
    // surround stands behind the lip instead of on top of it.
    const edgeRand = seededRandom(hashSeed(`${seed}-edge`));
    const edgeCount = 11;
    const edgeMargin = 40;
    const edgeStep = (FIELD_W + edgeMargin * 2) / (edgeCount - 1);
    const edgeControls = Array.from(
      { length: edgeCount },
      (_, i) => new Phaser.Math.Vector2(-edgeMargin + i * edgeStep, R_FLOOR_EDGE_Y + (edgeRand() * 2 - 1) * 4)
    );
    // Past the field the edge runs on level into the overscan at the height
    // it reached the field's side.
    edgeControls.unshift(new Phaser.Math.Vector2(ARENA_X0 - 10, edgeControls[0].y));
    edgeControls.push(new Phaser.Math.Vector2(ARENA_X0 + ARENA_W + 10, edgeControls[edgeControls.length - 1].y));
    const edgePts = new Phaser.Curves.Spline(edgeControls).getPoints(120);

    // The walkable colour is pulled toward the surround's own before anything
    // else happens to it: several worlds paint their route far brighter than
    // the ground around it (the Entangled Web's gold thread over true black),
    // and a value break that wide across the whole frame is the loudest thing
    // in the picture -- louder than either crystal standing on it.
    const floorBase = litBy(blend(biome.path, biome.ground, 0.3), biome.light, R_LIGHT_FLOOR);
    const floorFar = blend(floorBase, air, drownAt(R_FLOOR_K / (R_FLOOR_EDGE_Y - R_HORIZON_Y)));
    g.fillStyle(floorFar, 1);
    g.beginPath();
    g.moveTo(edgePts[0].x, edgePts[0].y);
    edgePts.forEach((p) => g.lineTo(p.x, p.y));
    g.lineTo(ARENA_X0 + ARENA_W + 10, R_FLOOR_EDGE_Y + 6);
    g.lineTo(ARENA_X0 - 10, R_FLOOR_EDGE_Y + 6);
    g.closePath();
    g.fillPath();
    this.drawGroundPlane(g, floorBase, biome, air, R_FLOOR_EDGE_Y + 6, FIELD_H, baseGy, biome.bands?.pathReach);
    // The floor carries on below the field's bottom edge for the
    // pulled-back camera, as a plane of its own so the field's own strips
    // stay exactly where they are.
    this.drawGroundPlane(g, floorBase, biome, air, FIELD_H, FIELD_H + OVERSCAN_Y, baseGy, biome.bands?.pathReach);

    // What the stand casts onto the ground in front of it, and the lit lip of
    // the walkable side under it. A contact shadow is what stops the surround
    // reading as a picture hung behind the floor.
    const contact = shade(biome.ground, -34);
    [11, 8, 5.5, 3.5, 2].forEach((off) => {
      g.fillStyle(contact, 0.09);
      g.beginPath();
      g.moveTo(edgePts[0].x, edgePts[0].y);
      edgePts.forEach((p) => g.lineTo(p.x, p.y));
      for (let i = edgePts.length - 1; i >= 0; i--) g.lineTo(edgePts[i].x, edgePts[i].y + off);
      g.closePath();
      g.fillPath();
    });
    g.lineStyle(1.5, blend(floorFar, 0xffffff, 0.35), 0.3);
    g.beginPath();
    g.moveTo(edgePts[0].x, edgePts[0].y + 1);
    edgePts.forEach((p) => g.lineTo(p.x, p.y + 1));
    g.strokePath();

    this.drawFloorTexture(biome, air, floorBase, seed);

    // A last thin veil along the horizon over everything, so the far stand
    // and the sky share the same air after all the detail has been laid in.
    this.drawArenaVeil(this.arena(this.add.graphics()), air, 0.16, 40, 30);
    // Every layer above is still -- frozen at R_FROZEN_NOW where anything in
    // it could move -- so it is painted into one texture here, and the frame
    // pays for one image instead of re-tessellating tens of thousands of
    // fills. The haze banks drift and the vignette belongs to the HUD
    // camera, so both stay live above it.
    const painted = this.children.list.slice(paintedFrom);
    this.backdropImage = this.arena(
      bakeLayers(this, BACKDROP_TEXTURE, painted, { x: ARENA_X0, y: -OVERSCAN_Y, w: ARENA_W, h: FIELD_H + OVERSCAN_Y * 2 }, ARENA_ZOOM_OUT)
    );
    this.drawArenaHaze(air);
    this.drawVignette(biome);

    const shadowColor = shade(biome.ground, -40);
    this.arena(this.add.ellipse(this.opponentPos.x, this.opponentPos.y + SHADOW_DROP, 120, 28, shadowColor, 0.35));
    this.arena(this.add.ellipse(PLAYER_POS.x, PLAYER_POS.y + SHADOW_DROP, 130, 30, shadowColor, 0.35));
  }

  // A horizon profile filled at the arena's own horizon line, drowned in the
  // arena's air. Painted as nested copies of itself, each starting a step
  // higher up its own local height, so alpha accumulates from nothing at the
  // base to the full swallow at the crest -- mist pooling at the foot of a
  // distant ridge, and a base that meets the mist with no line in it.
  // `lift` raises the whole profile, which is how the far echo sits behind
  // the near one rather than exactly under it.
  private drawArenaSilhouette(
    g: Phaser.GameObjects.Graphics,
    self: DistantSelf,
    heightScale: number,
    color: number,
    swallow: number,
    lift: number
  ) {
    const steps = 5;
    const baseY = R_HORIZON_Y + lift;
    const profile = self.points;
    // The profile is tuned to the field's width; past it, either end runs
    // on level at its own height into the overscan rather than the profile
    // being stretched to fit, which would change the horizon the field sees.
    const extended: HorizonPoint[] = [{ x: ARENA_X0, h: profile[0].h }, ...profile, { x: ARENA_X0 + ARENA_W, h: profile[profile.length - 1].h }];
    g.fillStyle(color, 1 - Math.pow(1 - swallow, 1 / steps));
    for (let step = 0; step < steps; step++) {
      const foot = step / steps;
      let prevX = 0;
      let prevCrest = 0;
      let prevFloor = 0;
      for (let i = 0; i < extended.length; i++) {
        const p = extended[i];
        const h = Math.min(p.h, MAX_CREST) * heightScale;
        const crest = baseY - h;
        const floor = Math.max(baseY - h * foot, crest);
        if (i > 0 && (floor > crest || prevFloor > prevCrest)) {
          g.fillTriangle(prevX, prevCrest, p.x, crest, p.x, floor);
          g.fillTriangle(prevX, prevCrest, p.x, floor, prevX, prevFloor);
        }
        prevX = p.x;
        prevCrest = crest;
        prevFloor = floor;
      }
      for (const cap of self.caps ?? []) {
        g.fillRect(cap.x0, baseY - cap.top * heightScale, cap.x1 - cap.x0, (cap.top - cap.foot) * heightScale);
      }
    }
  }

  // One layer of air, peaking on the horizon line and falling away above and
  // below it. Never a fill with an edge: mist with a boundary is a wall, and
  // a hard horizontal edge is the highest-contrast thing that can be in the
  // frame -- higher than either crystal in front of it.
  private drawArenaVeil(g: Phaser.GameObjects.Graphics, air: number, alpha: number, rise: number, fall: number) {
    g.fillGradientStyle(air, air, air, air, 0, 0, alpha, alpha);
    g.fillRect(ARENA_X0, R_HORIZON_Y - rise, ARENA_W, rise);
    g.fillGradientStyle(air, air, air, air, alpha, alpha, 0, 0);
    g.fillRect(ARENA_X0, R_HORIZON_Y, ARENA_W, fall);
  }

  // Two slow banks of air drifting along the horizon. The only thing in the
  // backdrop that moves: still air over a still landscape reads as a
  // painting of one.
  private drawArenaHaze(air: number) {
    const bank1 = this.arena(this.add.ellipse(FIELD_W * 0.28, R_HORIZON_Y - 12, 520, 46, air, 0.11));
    const bank2 = this.arena(this.add.ellipse(FIELD_W * 0.74, R_HORIZON_Y + 4, 600, 34, air, 0.13));
    this.tweens.add({ targets: bank1, x: bank1.x + 54, duration: 21000, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.tweens.add({ targets: bank2, x: bank2.x - 44, duration: 26000, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  }

  // The world's own impassable surround, standing beyond the floor's far edge
  // in rows that recede: each row further back is smaller, more densely
  // packed across the frame, deeper in the air, and separated from the row in
  // front of it by a veil of that air. The tiles handed to the material are
  // synthesised for a flat near view -- the arena has no projection of its
  // own -- but their grid coordinates come from the encounter's own tile, so
  // everything a material anchors to the map (which sublattice a Broken
  // Coast square is on, where the Screened Swamp's moments burn) is what it was at
  // the spot the fight started.
  private drawSurroundStand(biome: Biome, air: number, seed: string) {
    const kind: OffPathKind = this.locale?.surround ?? (biome.wallTheme === 'rock' ? 'solid' : biome.wallTheme);
    const spec = R_MATERIALS[kind];
    const draw = TERRAIN_ACCENTS[kind];
    if (!spec || !draw) return;

    const rand = seededRandom(hashSeed(`${seed}-stand-${kind}`));
    // The overscan's columns draw from an RNG of their own, so the field's
    // tiles take exactly the draws they take without them.
    const randOver = seededRandom(hashSeed(`${seed}-stand-${kind}-over`));
    const baseGx = this.locale?.x ?? 13;
    const baseGy = this.locale?.y ?? 40;
    const span = R_FLOOR_EDGE_Y - R_HORIZON_Y;

    // The Devouring Mirror's stand is one network rather than a scatter of
    // features, so its rows are handed whole to the material with the row
    // behind each (drawConsumingStandRow), and it links them itself.
    const network = kind === 'consuming';
    // The Broken Coast's sea is one body of water: a fight started beside it
    // faces out to sea, so each row of the stand is one swell receding rather
    // than a row of separate cells (drawSeaStandRow). Beside the rock the
    // per-tile boulders stand as they do everywhere else.
    const sea = kind === 'coast' && isSeaTint(this.locale?.regionTint ?? null);
    let farNodes: AccentTile[] | null = null;
    const approach = { rowsToPass: this.locale?.rowsToPass ?? 40, convergence: this.locale?.convergence ?? 0 };

    // Back to front, so nearer rows overlap further ones -- occlusion is the
    // depth cue that costs nothing and cannot be argued with.
    for (let row = R_SURROUND_ROWS.length - 1; row >= 0; row--) {
      const f = R_SURROUND_ROWS[row];
      const rowY = R_HORIZON_Y + span * f;
      const tileW = R_STAND_TILE * f * spec.spacing;
      const cols = Math.ceil((FIELD_W + tileW * 2) / tileW);
      const drown = drownAt(R_FLOOR_K / (rowY - R_HORIZON_Y)) * (biome.clouds ? R_STAND_CLEAR : 1);
      // Rows behind the front one are drawn into their own layer at reduced
      // opacity, which is the only distance control some materials have: the
      // Defect Scars' crust and the Stone Lattice's shafts paint at fixed
      // saturation and full alpha whatever depth they are handed.
      const layer = this.arena(this.add.graphics());
      layer.setAlpha(0.3 + 0.7 * f);

      // The cell the tile occupies on the ground, which is what the two
      // materials that wash their whole tile (the Defect Scars' crust, the
      // Screened Swamp's water) are handed. Taken from the column index with
      // no jitter in it and stretched to meet the rows either side, so those
      // washes tile the receding plane instead of showing their own quads.
      const rowTop = row === R_SURROUND_ROWS.length - 1 ? R_HORIZON_Y : R_HORIZON_Y + span * ((f + R_SURROUND_ROWS[row + 1]) / 2);
      const rowBot = row === 0 ? R_FLOOR_EDGE_Y + 4 : R_HORIZON_Y + span * ((f + R_SURROUND_ROWS[row - 1]) / 2);

      if (sea) {
        drawSeaStandRow(layer, { top: rowTop, bot: rowBot, left: ARENA_X0 - tileW, right: ARENA_X0 + ARENA_W + tileW }, row, air, drown, Math.min(1, 0.3 + f * 0.8), R_FROZEN_NOW);
        if (row > 0) this.drawArenaVeil(layer, air, 0.1 + 0.1 * (1 - f), 46, span);
        continue;
      }

      const rowTiles: AccentTile[] = [];
      const placeTile = (col: number, cellX: number, r: () => number) => {
        const cx = cellX + (r() - 0.5) * tileW * 0.5;
        const cy = rowY + (r() - 0.5) * span * f * 0.22;
        const core = r() < spec.core;
        const s = (core && spec.coreScale != null ? spec.coreScale : spec.scale) * f;
        const tile = this.arenaAccentTile(biome, air, cx, cy, s, drown, f, core, baseGx + col, baseGy - row * 2, {
          x: cellX,
          w: tileW,
          top: rowTop,
          bot: rowBot,
        });
        if (network) rowTiles.push(tile);
        else draw(layer, tile);
      };
      for (let col = 0; col < cols; col++) placeTile(col, -tileW + (col + 0.5) * tileW, rand);
      // The overscan's columns either side.
      const extra = Math.ceil(OVERSCAN_X / tileW) + 1;
      for (let k = 0; k < extra; k++) {
        placeTile(-1 - k, -tileW - (k + 0.5) * tileW, randOver);
        placeTile(cols + k, -tileW + (cols + k + 0.5) * tileW, randOver);
      }
      if (network) farNodes = drawConsumingStandRow(layer, rowTiles, farNodes, approach, row * 2 + 2);

      // The air standing between this row and the next one forward. Applied
      // per row rather than once at the end: what is behind a veil has to be
      // dimmer than what is in front of it, or the mist is a coat of paint
      // over a flat picture instead of a depth in it.
      if (row > 0) this.drawArenaVeil(layer, air, 0.1 + 0.1 * (1 - f), 46, span);
    }
  }

  // One synthesised tile for a material that expects the overworld's
  // projection. The polygon is a proper ground-plane trapezoid (narrower at
  // its far edge) rather than a rectangle, since the two materials that use
  // it -- the Defect Scars' crust and the Screened Swamp's water -- wash the
  // whole tile, and a rectangle would tile the receding ground with squares.
  private arenaAccentTile(
    biome: Biome,
    air: number,
    cx: number,
    cy: number,
    s: number,
    drown: number,
    perspective: number,
    core: boolean,
    gx: number,
    gy: number,
    cell: { x: number; w: number; top: number; bot: number }
  ): AccentTile {
    // Narrower at its far edge, wider at its near one, and exactly as wide as
    // the row's own cell: a ground quad in perspective, so a wash laid over
    // the whole of it meets its neighbours without a seam or an overlap.
    const halfFar = (cell.w * 0.5 * (cell.top - R_HORIZON_Y)) / Math.max(1, cell.bot - R_HORIZON_Y);
    const at = (x: number, y: number): ProjectedPoint => ({ x, y, scale: s });
    return {
      fill: [
        at(cell.x - halfFar, cell.top),
        at(cell.x + halfFar, cell.top),
        at(cell.x + cell.w * 0.5, cell.bot),
        at(cell.x - cell.w * 0.5, cell.bot),
      ],
      featureCore: core,
      // The arena's stand has no generator behind it, so no feature reaches
      // across its tiles; the one material that draws its feature whole (the
      // Vortex Glacier's pits) has nothing to draw here either way.
      feature: null,
      cx,
      cy,
      s,
      gx,
      gy,
      lane: null,
      ahead: null,
      outline: null,
      depth: drown,
      haze: air,
      // Full detail only on the row standing at the floor's edge: `detail` is
      // a level-of-detail tier as well as an alpha in several materials, and
      // a far row drawn at the near row's fidelity is what makes a wood look
      // like wallpaper.
      detail: Math.min(1, 0.3 + perspective * 0.8),
      playerColor: this.playerMaterial?.color ?? biome.path,
      now: R_FROZEN_NOW,
      regionTint: this.locale?.regionTint ?? null,
    };
  }

  // One stretch of the ground plane, painted as strips at constant world
  // spacing rather than as a vertical gradient. Each strip is drowned in the
  // air by its own distance, so the plane arrives at the horizon in the same
  // colour the sky does; and each is stepped onto its world's flat band where
  // the world has them, on the same row numbering the overworld steps the
  // ramp on (art/biomes.ts's `bands`, terrain/paint.ts's `bandBase`). The
  // bands are a property of the world rather than of the route through it, so
  // this is called for the impassable surround and the walkable floor alike --
  // the Storm Flats' Landau levels stratify the whole arena, and the glowing
  // channel between two filled levels is the subject rather than trim.
  private drawGroundPlane(
    g: Phaser.GameObjects.Graphics,
    base: number,
    biome: Biome,
    air: number,
    topY: number,
    botY: number,
    baseGy: number,
    // The last step's way toward the ramp's colour, shorter for the floor
    // (art/biomes.ts's `pathReach`).
    reach = 1
  ) {
    const ramp = biome.bands;
    const strips = 72;
    // Capped rather than run to the vanishing point: the plane compresses
    // without limit toward the horizon, and beyond this the strips are thinner
    // than a pixel and a banded world stacks a ladder of channels into the
    // last few rows. What lies past it is the mist and the silhouette.
    const dTop = Math.min(26, R_FLOOR_K / Math.max(1, topY - R_HORIZON_Y));
    const dBot = R_FLOOR_K / Math.max(1, botY - R_HORIZON_Y);
    const boundaries: { y: number; fade: number }[] = [];
    let prevY = topY;
    let prevStep = -1;
    for (let i = 1; i <= strips; i++) {
      const d = dTop * Math.pow(dBot / dTop, i / strips);
      const y = Math.min(botY, R_HORIZON_Y + R_FLOOR_K / d);
      const drown = drownAt(d);
      let color = base;
      if (ramp) {
        const gy = Math.round(baseGy - d * R_ROWS_PER_UNIT);
        const step = ((Math.floor(gy / ramp.period) % ramp.steps) + ramp.steps) % ramp.steps;
        color = blend(base, ramp.color, (reach * step) / (ramp.steps - 1));
        // A boundary too far off to hold its own value is left to the mist
        // rather than drawn as a faint rule across the whole frame.
        if (prevStep >= 0 && step !== prevStep && drown < 0.72) boundaries.push({ y: prevY, fade: 1 - drown });
        prevStep = step;
      }
      g.fillStyle(blend(color, air, drown), 1);
      // Half a pixel of overlap: adjacent strips must not leave a seam of the
      // layer beneath showing between them.
      g.fillRect(ARENA_X0, prevY - 0.5, ARENA_W, y - prevY + 1);
      prevY = y;
    }
    // Drawn after the strips so a boundary's shadow lies on the band below it
    // rather than under the next strip painted. Neither the strip nor the
    // channel claims any elevation: both are lighting on a flat plane.
    boundaries.forEach(({ y, fade }) => {
      const depth = Math.max(2, (botY - topY) * 0.02 + 60 / Math.max(1, R_FLOOR_K / (y - R_HORIZON_Y)));
      g.fillGradientStyle(0x000000, 0x000000, 0x000000, 0x000000, 0.3 * fade, 0.3 * fade, 0, 0);
      g.fillRect(ARENA_X0, y, ARENA_W, depth);
      if (ramp) {
        g.lineStyle(1.5, ramp.channel, 0.45 * fade);
        g.lineBetween(ARENA_X0, y, ARENA_X0 + ARENA_W, y);
      }
    });
  }

  // The walkable floor's own surface, drawn on the same one-over-distance
  // projection as everything else: rows at constant world spacing, marks
  // whose size and lateral spacing are both one over their distance, so they
  // grow and thin out as they come forward. Nothing here is a shape the eye
  // is meant to find -- it is grain, held a few values off the floor it lies
  // on. The depth is in the *gradient* of it, and a texture gradient is what
  // separates a receding plane from a painted one.
  private drawFloorTexture(biome: Biome, air: number, floorBase: number, seed: string) {
    const g = this.arena(this.add.graphics());
    const rand = seededRandom(hashSeed(`${seed}-floor`));
    // Stones past the field's sides draw from an RNG of their own, so the
    // field's pattern is the same with or without the overscan.
    const randOver = seededRandom(hashSeed(`${seed}-floor-over`));
    const overscanOnly = (x: number, size: number) => x < -size || x > FIELD_W + size;
    const cx0 = FIELD_W * 0.5;
    const dNear = R_FLOOR_K / (FIELD_H - R_HORIZON_Y);
    const dFar = R_FLOOR_K / (R_FLOOR_EDGE_Y - R_HORIZON_Y);

    // The route itself, running away from the player: a few scuffed lanes
    // converging on the vanishing point. Straight lines on the ground stay
    // straight on screen, so this costs two points each and is the single
    // clearest statement that the floor is a floor going somewhere.
    const lanePale = shade(floorBase, 18);
    [-3.1, -1.4, 1.5, 3.2].forEach((lane) => {
      g.lineStyle(1.5, lanePale, 0.06);
      g.lineBetween(cx0 + (lane * R_LANE_K) / dNear, FIELD_H, cx0 + (lane * R_LANE_K) / dFar, R_FLOOR_EDGE_Y);
    });

    const light = blend(shade(floorBase, 16), 0xffffff, 0.1);
    const dark = shade(floorBase, -18);
    const rows = 46;
    for (let i = 0; i < rows; i++) {
      const d = dNear * Math.pow(dFar / dNear, i / (rows - 1));
      const y = R_HORIZON_Y + R_FLOOR_K / d;
      const lane = R_LANE_K / d;
      const size = 26 / d;
      // Grain fades into the same air everything else does, so the floor's
      // far end dissolves rather than stopping.
      const fade = Phaser.Math.Clamp((y - R_FLOOR_EDGE_Y) / 90, 0, 1);
      for (let l = -26; l <= 26; l++) {
        if (rand() > 0.42) continue;
        const x = cx0 + (l + (rand() - 0.5) * 0.85) * lane;
        if (x < ARENA_X0 - size || x > ARENA_X0 + ARENA_W + size) continue;
        const r = overscanOnly(x, size) ? randOver : rand;
        const pale = r() < 0.45;
        g.fillStyle(pale ? light : dark, (pale ? 0.13 : 0.17) * fade);
        g.fillEllipse(x, y + (r() - 0.5) * size * 0.4, size * (0.5 + r() * 0.7), size * (0.2 + r() * 0.2));
      }
    }

    // Clutter standing on the near floor: a scatter of small clumps, each
    // with the bit of shadow that puts it *on* the ground rather than in
    // front of it. Sized and spaced one over their own distance like
    // everything else, and thinned out to nothing before the floor's far end,
    // so the near ground has something the eye can measure the far ground
    // against. Held a few values off the floor it stands on -- ground clutter
    // that can be picked out individually is a field of objects, and the only
    // objects in the arena are the two fighting on it.
    for (let i = 0; i < rows; i++) {
      const d = dNear * Math.pow(dFar / dNear, i / (rows - 1));
      if (d > 3.4) break;
      const y = R_HORIZON_Y + R_FLOOR_K / d;
      const lane = R_LANE_K / d;
      const size = 15 / d;
      for (let l = -14; l <= 14; l++) {
        if (rand() > 0.09) continue;
        const x = cx0 + (l + (rand() - 0.5) * 0.9) * lane;
        if (x < ARENA_X0 - size || x > ARENA_X0 + ARENA_W + size) continue;
        const r = overscanOnly(x, size) ? randOver : rand;
        g.fillStyle(shade(floorBase, -26), 0.16);
        g.fillEllipse(x + size * 0.2, y + size * 0.22, size * 1.1, size * 0.34);
        g.fillStyle(r() < 0.5 ? shade(floorBase, 22) : shade(floorBase, -14), 0.22);
        g.fillEllipse(x, y, size * (0.5 + r() * 0.4), size * (0.4 + r() * 0.3));
      }
    }

    // A broad soft pool of the world's light across the floor, strongest at the
    // far right, under the sun where there is one, so the ground is lit rather
    // than merely coloured.
    const lit = blend(shade(floorBase, 10), biome.light, 0.5);
    const poolTop = R_FLOOR_EDGE_Y + 2;
    const poolY = R_FLOOR_EDGE_Y + 62;
    // It comes on over the floor's far end, so it has no edge there, and is
    // carried into the overscan at the values it has on the field's own edges
    // (nothing on the left, where it is zero).
    g.fillGradientStyle(lit, lit, lit, lit, 0, 0, 0, 0.3);
    g.fillRect(0, poolTop, FIELD_W, poolY - poolTop);
    g.fillGradientStyle(lit, lit, lit, lit, 0, 0.3, 0, 0.04);
    g.fillRect(0, poolY, FIELD_W, FIELD_H - poolY);
    g.fillGradientStyle(lit, lit, lit, lit, 0, 0, 0.3, 0.3);
    g.fillRect(FIELD_W, poolTop, OVERSCAN_X, poolY - poolTop);
    g.fillGradientStyle(lit, lit, lit, lit, 0.3, 0.3, 0.04, 0.04);
    g.fillRect(FIELD_W, poolY, OVERSCAN_X, FIELD_H - poolY);
    g.fillGradientStyle(lit, lit, lit, lit, 0, 0.04, 0, 0.04);
    g.fillRect(0, FIELD_H, FIELD_W, OVERSCAN_Y);
    g.fillGradientStyle(lit, lit, lit, lit, 0.04, 0.04, 0.04, 0.04);
    g.fillRect(FIELD_W, FIELD_H, OVERSCAN_X, OVERSCAN_Y);
    // and the air itself lying over the ground's far reach.
    g.fillGradientStyle(air, air, air, air, 0.26, 0.26, 0, 0);
    g.fillRect(ARENA_X0, R_FLOOR_EDGE_Y, ARENA_W, 96);
  }

  // One rolling ridge silhouette spanning the field width: a Catmull-Rom
  // spline through the given peak heights (sampled densely, so the fill is
  // a smooth curve rather than straight segments), filled down to its
  // baseline. `rim` adds a thin lighter stroke along just the top edge --
  // directional skylight on the nearer ridges, without any per-shape
  // internal shading.
  private drawRidge(
    g: Phaser.GameObjects.Graphics,
    baseY: number,
    color: number,
    alpha: number,
    peaks: number[],
    rim = false
  ) {
    // Control points overshoot both edges so the visible curve never sags
    // toward an endpoint inside the frame.
    const margin = 60;
    const stepX = (FIELD_W + margin * 2) / (peaks.length - 1);
    const controls = peaks.map((h, i) => new Phaser.Math.Vector2(-margin + i * stepX, baseY - h));
    const curvePts = new Phaser.Curves.Spline(controls).getPoints(80);

    g.fillStyle(color, alpha);
    g.beginPath();
    g.moveTo(-margin, baseY + 4);
    curvePts.forEach((p) => g.lineTo(p.x, p.y));
    g.lineTo(FIELD_W + margin, baseY + 4);
    g.closePath();
    g.fillPath();

    if (rim) {
      g.lineStyle(1.5, blend(color, 0xffffff, 0.38), 0.32);
      g.beginPath();
      g.moveTo(curvePts[0].x, curvePts[0].y);
      curvePts.forEach((p) => g.lineTo(p.x, p.y));
      g.strokePath();
    }
  }

  // Whole-scene translucent color-grade keyed off what the ground around the
  // encounter tile is actually made of (the locale's sampled surround,
  // falling back to the biome's own terrain theme) -- zone-level tinting (a
  // cool wash over a frozen field, embers glowing at a scorched horizon),
  // never per-shape shading. Every tint here is held at or below 0.14 alpha:
  // the grade says what kind of place this is and then gets out of the way.
  private drawColorGrade(g: Phaser.GameObjects.Graphics, biome: Biome) {
    const theme: WallTheme = this.locale ? wallThemeOf(this.locale.surround) : biome.wallTheme;
    switch (theme) {
      case 'ice': {
        // Cool cyan wash deepening down the field, as if lit through ice.
        const cool = 0x3a8ab8;
        g.fillGradientStyle(cool, cool, cool, cool, 0, 0, 0.1, 0.1);
        g.fillRect(0, HORIZON_Y, FIELD_W, FIELD_H - HORIZON_Y);
        break;
      }
      case 'lava': {
        // Warm ember glow straddling the horizon, strongest at the ridge
        // bases, as if lit from molten ground beyond them.
        const ember = 0xff5a22;
        g.fillGradientStyle(ember, ember, ember, ember, 0, 0, 0.14, 0.14);
        g.fillRect(0, HORIZON_Y - 60, FIELD_W, 60);
        g.fillGradientStyle(ember, ember, ember, ember, 0.1, 0.1, 0, 0);
        g.fillRect(0, HORIZON_Y, FIELD_W, 70);
        break;
      }
      case 'coast': {
        // Aurora green pooled along the horizon, the only light this world
        // has left and emitted rather than received.
        const aurora = 0x3fd97a;
        g.fillGradientStyle(aurora, aurora, aurora, aurora, 0, 0, 0.1, 0.1);
        g.fillRect(0, HORIZON_Y - 70, FIELD_W, 70);
        break;
      }
      default: {
        // Open-sky daylight worlds get a faint warm sunlight wash from
        // above; enclosed rock worlds stay untinted.
        if (biome.clouds) {
          const sun = 0xfff0c0;
          g.fillGradientStyle(sun, sun, sun, sun, 0.08, 0.08, 0, 0);
          g.fillRect(0, 0, FIELD_W, HORIZON_Y);
        }
      }
    }
  }

  // Two wide, faint fog bands drifting slowly across the horizon --
  // just enough ambient motion that the arena reads as a place with air in
  // it, kept far too translucent and slow to compete with move effects or
  // UI. Cheap: two ellipses on infinite yoyo tweens, no per-frame redraw.
  private drawHazeBands(biome: Biome) {
    const hazeColor = shade(biome.fogTarget, 35);
    const haze1 = this.arena(this.add.ellipse(FIELD_W * 0.3, HORIZON_Y - 26, 460, 44, hazeColor, 0.08));
    const haze2 = this.arena(this.add.ellipse(FIELD_W * 0.72, HORIZON_Y - 6, 540, 36, hazeColor, 0.1));
    this.tweens.add({ targets: haze1, x: haze1.x + 46, duration: 17000, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.tweens.add({ targets: haze2, x: haze2.x - 54, duration: 21000, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
  }

  // Corner-only translucent vignette: four gradient rects whose alpha peaks
  // at the frame corner and falls to zero toward center-frame, leaving the
  // middle of the arena (where both crystals live) untouched.
  // The vignette frames the screen, not the field: it carries no arena tag,
  // so while the camera is pulled back (pullBack) the HUD camera draws it
  // over the arena at screen size, and the field's corners are as bright as
  // the overscan around them. Drawn here, before any HUD element, so on
  // either camera it sits under the plates and the log.
  private drawVignette(biome: Biome) {
    const g = this.add.graphics();
    const c = blend(biome.skyTop, 0x000000, 0.75);
    const w = 300;
    const h = 200;
    const a = 0.2;
    // top-left / top-right
    g.fillGradientStyle(c, c, c, c, a, 0, 0, 0);
    g.fillRect(0, 0, w, h);
    g.fillGradientStyle(c, c, c, c, 0, a, 0, 0);
    g.fillRect(FIELD_W - w, 0, w, h);
    // bottom-left / bottom-right
    g.fillGradientStyle(c, c, c, c, 0, 0, a, 0);
    g.fillRect(0, FIELD_H - h, w, h);
    g.fillGradientStyle(c, c, c, c, 0, 0, 0, a);
    g.fillRect(FIELD_W - w, FIELD_H - h, w, h);
  }

  private drawSun(x: number, y: number) {
    const g = this.arena(this.add.graphics());
    g.fillStyle(0xfff6c9, 0.35);
    g.fillCircle(x, y, 34);
    g.fillStyle(0xfff9e0, 0.9);
    g.fillCircle(x, y, 18);
  }

  private drawClouds(biome: Biome) {
    const g = this.arena(this.add.graphics());
    drawCloud(g, 128, 30, 'bank', 0.95, biome.skyTop);
    drawCloud(g, 300, 50, 'puff', 0.8, biome.skyTop);
    drawCloud(g, 384, 24, 'wisp', 0.9, biome.skyTop);
    drawCloud(g, 488, 34, 'heap', 0.95, biome.skyTop);
  }

  // A couple of small crystal outcrops jutting from the field itself --
  // purely decorative (no gameplay meaning), giving the arena a "quantum
  // materials" identity instead of a generic pastoral RPG field. Tinted off
  // the biome's own path color so they still read as an accent rather than
  // clashing with a world whose palette isn't blue/green.
  private drawBackgroundCrystals(biome: Biome) {
    const outcrop = this.arena(makeCrystal(this, 16, shade(biome.path, 10), 'prism'));
    outcrop.setPosition(70, 250);
    outcrop.setAlpha(0.8);

    const outcrop2 = this.arena(makeCrystal(this, 11, shade(biome.path, -10), 'shard'));
    outcrop2.setPosition(95, 258);
    outcrop2.setAlpha(0.75);

    // Sits just inside the move menu's left edge (MENU_X).
    const outcrop3 = this.arena(makeCrystal(this, 13, shade(biome.hillColor, 25), 'shard'));
    outcrop3.setPosition(MENU_X - 40, 252);
    outcrop3.setAlpha(0.8);
  }

  // Scattered pebbles and ground tufts across the field so the ground
  // reads as textured, not a flat gradient fill -- tufts tint off the
  // biome's path color (pale wheat in the Mean Fields, swept ice on the
  // Vortex Glacier, ...) rather than a hardcoded grass green everywhere.
  private drawGroundDetail(biome: Biome) {
    const g = this.arena(this.add.graphics());
    // Spread across the field's visible width, staying just inside the
    // move menu's left edge (MENU_X).
    const spots: [number, number][] = [
      [36, 300], [590, 290], [549, 340], [111, 380], [25, 420],
      [MENU_X - 25, 400], [356, 300], [271, 440], [453, 420], [527, 460],
      [153, 300], [MENU_X - 44, 286],
    ];
    spots.forEach(([x, y], i) => {
      // Tufts above the floor's far edge stand in the impassable surround and
      // tint from its ground colour; tufts below it stand on the walkable
      // floor and tint from the path colour -- each band's detail speaks that
      // band's own ground.
      const tuftColor = shade(y < FLOOR_EDGE_Y ? biome.ground : biome.path, -10 - (y - HORIZON_Y) * 0.15);
      if (i % 3 === 0) {
        g.fillStyle(shade(biome.ground, -30), 0.55);
        g.fillEllipse(x, y, 10, 4);
        g.fillEllipse(x + 5, y + 2, 6, 3);
      } else {
        g.fillStyle(tuftColor, 0.6);
        [0, 1, 2].forEach((j) => {
          const ang = -Math.PI / 2 + (j - 1) * 0.5;
          g.fillTriangle(x, y, x + Math.cos(ang) * 3, y + Math.sin(ang) * 9, x + 3, y);
        });
      }
    });
  }

  // Correct-answer bonus: a "super saiyan" golden aura -- concentric glow
  // rings, a rotating ring of radiant spikes (additive-blended so they
  // actually glow instead of just being solid gold shapes), and rising
  // embers -- all added behind the crystal's own shapes (index 0) so the
  // crystal itself stays on top and readable.
  private addBoostHalo(container: Phaser.GameObjects.Container) {
    const glow = this.arena(this.add.graphics());
    glow.setBlendMode(Phaser.BlendModes.ADD);
    glow.fillStyle(GOLD_ACCENT, 0.18);
    glow.fillCircle(0, 0, 58);
    glow.lineStyle(3, GOLD_ACCENT, 0.9);
    glow.strokeCircle(0, 0, 44);
    glow.lineStyle(6, 0xffcc33, 0.4);
    glow.strokeCircle(0, 0, 52);
    container.addAt(glow, 0);
    this.tweens.add({
      targets: glow,
      alpha: { from: 0.6, to: 1 },
      scaleX: { from: 0.9, to: 1.18 },
      scaleY: { from: 0.9, to: 1.18 },
      duration: 500,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    const spikes = this.arena(this.add.graphics());
    spikes.setBlendMode(Phaser.BlendModes.ADD);
    const spikeCount = 10;
    for (let i = 0; i < spikeCount; i++) {
      const ang = (i / spikeCount) * Math.PI * 2;
      spikes.lineStyle(2, 0xfff2b0, 0.85);
      spikes.lineBetween(Math.cos(ang) * 34, Math.sin(ang) * 34, Math.cos(ang) * 72, Math.sin(ang) * 72);
    }
    container.addAt(spikes, 0);
    this.tweens.add({ targets: spikes, angle: 360, duration: 2200, repeat: -1, ease: 'Linear' });

    for (let i = 0; i < 6; i++) {
      const ember = this.add.circle(Phaser.Math.Between(-22, 22), 34, Phaser.Math.Between(2, 3), GOLD_ACCENT, 0.9);
      container.add(ember);
      this.tweens.add({
        targets: ember,
        y: -70,
        alpha: 0,
        duration: 1000 + Math.random() * 500,
        delay: i * 180,
        repeat: -1,
        ease: 'Sine.easeOut',
      });
    }
  }

  // Wrong-answer penalty: a small grey raincloud drooping above the
  // player's crystal.
  private addFailCloud(container: Phaser.GameObjects.Container) {
    const cloud = this.arena(this.add.graphics());
    cloud.fillStyle(0x777788, 0.9);
    cloud.fillEllipse(0, -58, 36, 16);
    cloud.fillEllipse(-15, -53, 22, 13);
    cloud.fillEllipse(15, -53, 22, 13);
    cloud.fillStyle(0x9999aa, 0.7);
    cloud.fillEllipse(0, -63, 26, 10);
    container.add(cloud);

    this.tweens.add({
      targets: cloud,
      y: '+=5',
      duration: 850,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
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
  // one-shot fitted layout (see `Nameplate.destroy`) and World 10's rival
  // reshapes mid-fight: transmuteAdapted rebuilds the whole plate through
  // this after swapping `adaptedForm`, re-binding the hp bar and status pill
  // to the new body. Reads the name off `opponentView()`, so it picks up
  // whichever identity is current with no argument to keep in step.
  private drawOpponentPlate() {
    this.opponentPlate?.destroy();
    const plateScale = Math.min(fontScale(this), 1.5);
    const passiveText = passivePillText(this.opponentActivePassives);
    if (this.isRival) {
      this.opponentPlate = drawBossBar(this, {
        name: this.opponentView().name,
        namePx: Math.round(15 * plateScale),
        pillPx: Math.round(14 * plateScale * 0.8),
        passiveText,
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
        passiveText,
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
      passiveText: passivePillText(this.playerActivePassives),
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
    if (!this.hudCam) {
      this.hudCam = this.cameras.add(0, 0, FIELD_W, FIELD_H, false, 'hud');
      this.splitCameras();
    }
    this.drawOpponentPlate();
    this.drawPlayerPlate();
    this.updateBars();
    this.renderStatusLabel(false);
    this.renderStatusLabel(true);
    this.cameras.main.zoomTo(this.arenaZoom, ms, 'Sine.easeInOut', true);
  }

  // World 10's rival transmutation (§5/§6, DESIGN.md) -- called from
  // resolveHit's checkEndOrContinue once per player attack that lands on a
  // still-living Adapted (a whiffed Ultimate doesn't). Picks a new type at random from among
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
  private transmuteAdapted(moveClass: MoveClass, onDone: () => void) {
    const hostTypes = typesHosting(moveClass);
    const hosts = allCrystals().filter((m) => hostTypes.includes(m.type));
    if (hosts.length === 0) {
      onDone();
      return;
    }
    const others = hosts.filter((m) => m.name !== this.adaptedAs);
    const picked = Phaser.Utils.Array.GetRandom(others.length > 0 ? others : hosts);
    const newForm: Material = { ...picked, name: this.wild.name };

    this.playTransmuteGlow(() => {
      this.adaptedForm = newForm;
      this.adaptedAs = picked.name;

      // The old crystal's destroy(true) reclaims any screening aura mounted
      // inside it, so only the reference needs dropping here; the rebuild
      // below re-raises the aura on the new body if a cloud is active.
      this.opponentScreeningAura = null;
      killTweensDeep(this, this.opponentCrystal);
      this.opponentCrystal.destroy(true);
      this.opponentCrystal = this.arena(makeBossCrystal(this, BOSS_CRYSTAL_SIZE, newForm.color, newForm.variant, { footDrop: SHADOW_DROP }));
      this.opponentCrystal.setPosition(this.opponentPos.x, this.opponentPos.y);
      this.flashHit(this.opponentCrystal);

      // Rebuilt whole rather than patched in place: the plate is a one-shot
      // fitted layout, and the rebuild re-binds the hp bar and status pill,
      // so both have to be re-rendered onto the new objects.
      this.drawOpponentPlate();
      this.updateBars();
      this.renderStatusLabel(false);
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
    if (!this.isRival) return { headRise: WILD_HEAD_RISE, footDrop: 0 };
    if (this.finaleStage === 2) return { headRise: MODEL_HEAD_RISE, footDrop: MODEL_FOOT_DROP };
    if (this.finaleStage === 3) return { headRise: SMOKE_HEAD_RISE, footDrop: SMOKE_FOOT_DROP };
    return { headRise: BOSS_HEAD_RISE, footDrop: BOSS_FOOT_DROP };
  }

  // Which figure the turn row's opponent icons carry (hud.ts's
  // drawTurnPreview): the same one standing on the field.
  private opponentIconKind(): OpponentIcon {
    if (!this.isRival) return 'crystal';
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
    const stage = finaleStageFor(next, storyLength(this.game.registry));
    const fallen = this.opponentView().name;
    this.setLogText(next === 2 ? `${fallen} goes still and comes apart. Nothing anneals.` : `${fallen} breaks along no grain, and the pass is not empty.`);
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

  // The next stage takes the field. Stage 2, The Model of You, is the
  // player's bare form -- type, habit and colour, nothing doped in -- and
  // throws only the player's own basic moves (ORDINARY_MOVE_IDS) that this
  // form itself hosts: no Feynman level (an opponent's copy of a move is
  // never leveled, see resolveHit), no passive, no cloud, and no impurity's
  // channel, since compatibleMoves reads the form alone -- a doped-in class
  // stays the player's own edge over it, and the Model can never throw it
  // back. Phonon Beam is always unlocked and always hostable, so the pool is
  // never empty. Stage 3, The Quantum Adapted, holds every basic move (at the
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
    // and the camera eases the arena to them. The stage's own sky goes in
    // with it: a second star network over the whole painted sky, up through
    // the overscan the pulled-back camera looks at (art/stars.ts's
    // drawStarCanopy), slotted into the display list directly above the
    // baked backdrop so it lies under the haze, the floor shadows and both
    // crystals like the painted stars do.
    if (stage === 3) {
      this.arenaZoom = QUANTUM_ARENA_ZOOM;
      const sky = this.arena(this.add.graphics());
      drawStarCanopy({
        g: sky,
        x0: ARENA_X0,
        x1: ARENA_X0 + ARENA_W,
        top: -OVERSCAN_Y,
        horizonY: R_HORIZON_Y,
        target: this.arenaAir,
        now: R_FROZEN_NOW,
      });
      if (this.backdropImage) this.children.moveTo(sky, this.children.getIndex(this.backdropImage) + 1);
    }
    this.opponentCrystal.setPosition(this.opponentPos.x, this.opponentPos.y);
    this.flashHit(this.opponentCrystal);
    this.liftField(160, 0xe6dcff, 0.4);

    this.opponentMaxHp = finaleStageHp(stage, this.world, this.epoch);
    this.opponentHp = this.opponentMaxHp;
    this.playerHp = this.playerMaxHp;
    this.game.registry.set('playerHp', this.playerHp);
    persistFromRegistry(this.game.registry);
    this.setStatus(true, null);
    this.setStatus(false, null);
    this.buffCastThisRound = { player: false, enemy: false };
    this.roundSlots = [];
    this.roundSlot = 0;
    this.playerLastSlot = -1;
    this.enemyLastSlot = -1;
    this.pendingPlayerMove = null;

    if (stage === 3) this.settleArenaZoom(QUANTUM_SETTLE_MS);
    else this.drawOpponentPlate();
    this.updateBars();
    this.renderStatusLabel(false);
    this.drawMoveMenu(this.currentMoveIds);
    this.drawTurnPreview();
    this.setLogText(
      stage === 2
        ? `${view.name} stands where the golem stood, in your own shape.`
        : `${view.name} fills the pass. This round it answers as ${this.sampledName}.`
    );
    // The screen before this form closes on a tap anywhere, the menu's place
    // included, so the second tap of a double tap must not pick a move.
    this.time.delayedCall(VICTORY_DISMISS_GRACE_MS, () => {
      this.turnLock = false;
    });
  }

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
      const btn = this.addAnswerButton(c, y, buttonLabel, scale, contentWidth, finish);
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
    const panel = addPanelFrame(this, FIELD_W / 2, top + built.panelHeight / 2, panelWidth, built.panelHeight, GOLD_ACCENT);
    container.addAt(panel, 0);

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
  // Each icon's sparkles (`makeCrystal`/`addHighlightAndSparkles`) carry an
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
  private drawTurnPreview() {
    if (this.turnPreviewRow) {
      killTweensDeep(this, this.turnPreviewRow);
      this.turnPreviewRow.destroy(true);
    }
    const { fasterIsPlayer, fasterHits } = this.currentHitOrder();
    const roundPattern: boolean[] = [];
    for (let i = 0; i < fasterHits; i++) roundPattern.push(fasterIsPlayer);
    roundPattern.push(!fasterIsPlayer);
    const remaining = this.roundSlots.slice(this.roundSlot);
    const sequence = Array.from({ length: TURN_PREVIEW_LENGTH }, (_, i) =>
      i < remaining.length ? remaining[i] : roundPattern[(i - remaining.length) % roundPattern.length]
    );
    this.turnPreviewRow = drawTurnPreview(
      this,
      sequence,
      this.playerMaterial,
      this.opponentView(),
      this.opponentIconKind(),
      getPlayerDopantLook(this.game.registry)
    );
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
  // basic moves whose class fails `canHost` against the player's bare type,
  // the same read resolveHit makes for the player as defender -- so every
  // one of its hits takes the mismatch bonus. Every type hosts a minority
  // of the classes, so that set is never empty in practice; it falls back
  // to the whole pool if it were. The player's Anderson impurity is not
  // read here, as it is not read for the defender anywhere.
  //
  // From Epoch 2 on a rival also holds Landau's two Analytic moves beside
  // that pool (every rival fight but the finale's second stage, whose record
  // of the player is their basic moves and nothing else): the roll is uniform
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
    // moves, and named for it: decohered when that move is a golem's.
    const tuned = (moveId: string, bonusMultiplier: number): OpponentAction => {
      const source = Phaser.Utils.Array.GetRandom(pool);
      const carrying = MOVES[source].class;
      const decohered = GOLEM_MOVE_IDS.includes(source) ? 'Decohered ' : '';
      return { moveId, bonusMultiplier, carrying, name: `${decohered}${quasiparticleLabel(carrying)} ${moveShapeName(moveId)}` };
    };

    let action: OpponentAction;
    if (this.finaleStage === 3 && this.epoch >= QUANTUM_ULTIMATE_EPOCH && Math.random() < QUANTUM_ULTIMATE_CHANCE) {
      action = tuned(Phaser.Utils.Array.GetRandom(ULTIMATE_MOVE_IDS), 1);
    } else if (this.isRival && this.finaleStage !== 2 && rivalsThrowAnalytic(this.epoch)) {
      const roll = Phaser.Math.Between(0, pool.length + ANALYTIC_MOVE_IDS.length - 1);
      action =
        roll < pool.length
          ? { moveId: pool[roll], bonusMultiplier: 1 }
          : tuned(
              ANALYTIC_MOVE_IDS[roll - pool.length],
              Math.random() < rivalAnalyticChance(this.epoch) ? ANALYTIC_CORRECT_MULTIPLIER : ANALYTIC_WRONG_MULTIPLIER
            );
    } else {
      action = { moveId: Phaser.Utils.Array.GetRandom(pool), bonusMultiplier: 1 };
    }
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
    const { fasterIsPlayer, fasterHits } = this.currentHitOrder();
    this.roundSlots = [];
    for (let i = 0; i < fasterHits; i++) this.roundSlots.push(fasterIsPlayer);
    this.roundSlots.push(!fasterIsPlayer);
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
  private playerAttack(moveId: string, bonusMultiplier = 1) {
    if (this.turnLock) return;
    this.turnLock = true;
    if (this.roundSlot >= this.roundSlots.length) this.beginRound();
    this.pendingPlayerMove = { moveId, bonusMultiplier };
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
      const action = this.opponentAction();
      this.resolveHit(false, action.moveId, onDone, action.bonusMultiplier, tickStatus, action);
      return;
    }
    const pending = this.pendingPlayerMove!;
    this.pendingPlayerMove = null;
    this.resolveHit(true, pending.moveId, onDone, pending.bonusMultiplier, tickStatus);
  }

  // Sets the combat-log text and repositions it upward just enough to keep
  // it on screen. Most per-turn messages are one line and rest at the usual
  // bottom-anchored LOG_Y, but a message that wraps to two lines (e.g. a
  // quasiparticle-mismatch hit's "No natural defense against this!" suffix)
  // would otherwise run its second line off the bottom of the canvas at a
  // fixed y -- `restY` lets endBattle's much longer summary reuse the same
  // clamp with a higher ceiling instead of duplicating it. `wrapWidth`
  // defaults to the ordinary in-battle width (kept clear of the move menu,
  // which shares this row's vertical band while a battle is still in
  // progress) -- endBattle passes the much wider LOG_WRAP_WIDTH_VICTORY
  // instead, since it destroys the move menu before ever calling this, so
  // there's no panel left to stay clear of.
  // Every combat-log update goes through here, clamped into the band the
  // frame leaves free at the bottom-left (LOG_MIN_TOP..BOTTOM_RAIL) rather
  // than sitting at a fixed y regardless of how many lines it wraps to. A
  // line too tall for that band shrinks in whole-px steps (floor 10, the
  // same shrink-to-fit every other fixed-budget text block in the game uses)
  // instead of climbing up into the player's own crystal and nameplate. The
  // end-of-battle summary passes its own much higher ceiling and wider wrap,
  // since it runs several lines longer and the move menu it would otherwise
  // have to stay clear of is already destroyed by then. `room` is a clause
  // still to come (followUpRoom), fitted with the line but not shown, and
  // addToLog starts from the size the line already has, so a line keeps its
  // size when a clause is added while it is being read.
  private setLogText(
    text: string,
    { minTop = LOG_MIN_TOP, wrapWidth = LOG_WRAP_WIDTH, room = '', maxPx = this.logBasePx } = {}
  ) {
    this.logText.setWordWrapWidth(wrapWidth - 2 * LOG_PAD_X);
    let px = maxPx;
    this.logText.setFontSize(`${px}px`);
    this.logText.setText(text + room);
    while (px > 10 && this.logText.height > BOTTOM_RAIL - minTop) {
      px -= 1;
      this.logText.setFontSize(`${px}px`);
    }
    if (room) this.logText.setText(text);
    const y = Math.max(minTop, BOTTOM_RAIL - this.logText.height);
    this.logText.setPosition(LOG_X, y);
    this.logFrame.setPosition(LOG_X, y).setSize(wrapWidth, this.logText.height);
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

  // Lifts the log out of the field and onto a panel of its own, once the
  // fight is over. During combat the log is a caption on the action -- one
  // line at a time, deliberately not covering the crystals it is describing
  // -- and a strip along the bottom is the right weight for that. The
  // closing summary is a different thing: several lines of flavour, payout
  // and the physics the fight was actually teaching, which is the one text in
  // a battle the player is meant to stop and read. Over an arena of lit
  // crystals, a shaded strip is not enough to read a paragraph off, so it
  // takes the same panel every other block of read-me text in this scene gets
  // (renderQuestionPanel) -- opaque, bordered, and above everything left on
  // the field.
  private raiseLogToPanel(won: boolean) {
    const pad = 14;
    const b = this.logText.getBounds();
    // Centred on the field rather than left-anchored where the log sat: with
    // the move menu gone there is nothing to dodge, and a paragraph reads
    // from the middle of the frame.
    const panelW = Math.min(FIELD_W - 24, b.width + pad * 2);
    const panelH = b.height + pad * 2;
    const cx = FIELD_W / 2;
    const cy = Math.min(b.centerY, FIELD_H - panelH / 2 - 10);
    this.logText.setPosition(cx - b.width / 2, cy - b.height / 2);
    this.logFrame.setVisible(false);
    this.logText.setDepth(101);
    this.setScrim(true);

    addPanelFrame(this, cx, cy, panelW, panelH, won ? GOLD_ACCENT : REFERENCE_BLUE_GREY)
      .setDepth(100);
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
    opponentTuning?: OpponentAction
  ) {
    const move = MOVES[moveId];
    if (KONDO_MOVE_IDS.includes(moveId)) {
      this.resolveSelfBuff(isPlayer, move, onDone);
      return;
    }
    const attackerStats = isPlayer ? this.playerStats : this.enemyStats;
    const defenderStats = isPlayer ? this.enemyStats : this.playerStats;
    const defenderType = isPlayer ? this.opponentView().type : this.playerMaterial.type;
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
    const mismatch = !canHost(defenderType, effectiveClass);
    const mismatchMultiplier = this.activePassives(defenderIsPlayer).has('edgeCurrent')
      ? EDGE_CURRENT_MISMATCH_MULT
      : MISMATCH_MULTIPLIER;
    const mismatchMult = mismatch ? mismatchMultiplier : 1;

    const attackMult = isPlayer ? this.attackMultiplier : 1;
    // Kondo's screening clouds (§5): a defender holding a cloud takes half
    // damage from this hit only if the hit's own quasiparticle carries the
    // quantum number that cloud screens, so which attack is coming decides
    // whether the buff does anything at all. Symmetric like every other
    // resolveHit term, not hardcoded to "opponent only".
    const screenedMult = this.screeningMultiplier(defenderIsPlayer, effectiveClass);
    // Franklin's Diffraction Shadow (§5): incoming damage to whichever side
    // has it active is multiplied down for the whole battle -- a defect-
    // riddled lattice scatters and attenuates the blow, the way porous
    // carbon attenuates an X-ray beam.
    const fractionalGuardMult = this.activePassives(defenderIsPlayer).has('fractionalGuard')
      ? FRACTIONAL_GUARD_DAMAGE_MULT
      : 1;
    // Feynman's move-leveling (§5): a leveled move's own base power is
    // scaled up by its current tier's multiplier -- the player's own save
    // state only, so an opponent's copy of the same move id is never
    // affected by it. `level` feeds playAttackEffect below (art/
    // attackEffects.ts) purely for presentation -- the escalating repeat
    // animation there never touches damage, which is already fully decided
    // by `power` here.
    const power = isPlayer ? effectiveMovePower(this.game.registry, moveId) : move.power;
    const level = isPlayer ? getMoveLevel(this.game.registry, moveId) : 0;
    // Franklin's Satellite Reflection (§5) doubles its holder's own crit
    // rate. Keyed off the *attacker*, unlike fractionalGuardMult above --
    // a crit is something the attacking side rolls.
    const critChanceMult = this.activePassives(isPlayer).has('anyonEcho') ? ANYON_ECHO_CRIT_MULTIPLIER : 1;
    // Hybrid Aura (§5, every hybrid material's built-in passive): the
    // attacker's own hits land harder for the whole battle, and the hits a
    // defender takes are softened -- one term keyed off each side, so a
    // hybrid hitting a hybrid resolves both.
    const hybridAuraAttackMult = this.activePassives(isPlayer).has('hybridAura') ? HYBRID_AURA_ATTACK_MULT : 1;
    const hybridAuraGuardMult = this.activePassives(defenderIsPlayer).has('hybridAura') ? HYBRID_AURA_DAMAGE_MULT : 1;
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
      this.activePassives(defenderIsPlayer).has('fullReflection') &&
      Math.random() < pullToward(FULL_REFLECTION_CHANCE, 1, this.anomalousPullFor(defenderIsPlayer));
    // The side this hit's damage actually lands on.
    const hitPlayer = reflected ? isPlayer : defenderIsPlayer;

    // Applies the hit's damage/log/echo, called from the animation's own
    // impact beat for every move (see the two branches at the bottom of this
    // method), so the HP bar and the log line land in sync with what is on
    // screen rather than ahead of the silhouette that is still travelling.
    const applyResult = () => {
      const who = isPlayer ? 'You' : this.opponentLabel();
      // Feynman's level prefix (§5) and Landau's class tuning are both the
      // player's own save state -- an opponent's own use of a move id never
      // carries either, so its side of the log reads the move's static name
      // straight off MOVES (the same read resolveSelfBuff makes), or the
      // name its own tuning gave a quiz-gated move (opponentAction).
      const displayName = isPlayer ? moveDisplayName(this.game.registry, moveId) : opponentTuning?.name ?? move.name;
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
      const floor = this.damageFloor(hitPlayer);
      const strong = crit || mismatch || bonusMultiplier > 1 || isUltimate;
      let held = this.applyDamage(hitPlayer, dmg, floor);
      this.popNumber(hitPlayer, `${dmg}`, dmg <= 0 ? 'none' : strong ? 'strong' : 'plain');
      if (strong && !whiff) this.holdTheHit();

      const mismatchText = mismatch ? ' No natural defense against this!' : '';
      // Which of an Analytic move's two strengths this hit took. The question
      // panel closes on the pick without marking it, so for the player this
      // clause is what says whether the answer was right; a rival is asked
      // nothing, so its own only names the strength.
      const fullPower = bonusMultiplier >= ANALYTIC_CORRECT_MULTIPLIER;
      const analyticText = !ANALYTIC_MOVE_IDS.includes(moveId)
        ? ''
        : isPlayer
          ? fullPower
            ? ' Right answer: full power!'
            : ' Wrong answer: half power.'
          : fullPower
            ? ' It lands at full power!'
            : ' It lands scattered, at half power.';
      const critText = crit ? ' A coherent critical hit!' : '';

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
          this.popNumber(defenderIsPlayer, `${echoDmg}`, 'plain', NUMBER_ECHO);
          this.impactPunch(targetCrystal());
          echoText = ` ${PASSIVES.anyonEcho.name} strikes again for ${echoDmg}!`;
        }
      }
      const heldText = held ? ` ${PASSIVES.lastScattering.name} holds one point of life!` : '';

      // The possessive: "Your" for the player, "<name>'s" for the opponent.
      const whose = isPlayer ? 'Your' : `${who}'s`;
      this.setLogText(
        whiff
          ? `${whose} ${displayName} fizzles out. The pattern never locked!${buffText}`
          : reflected
          ? `${who} used ${displayName}! ${PASSIVES.fullReflection.name} sends it straight back for ${dmg}!${buffText}${heldText}`
          : `${who} used ${displayName}! (${dmg} dmg)${analyticText}${mismatchText}${critText}${buffText}${echoText}${heldText}`,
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
      if (this.opponentHp <= 0 || this.playerHp <= 0) {
        const end = () => {
          if (this.opponentHp > 0) this.endBattle(false);
          // The finale's first two stages coming to zero is a stage falling,
          // not the fight ending (advanceFinaleStage); only its third is.
          else if (this.finaleStage === 1 || this.finaleStage === 2) this.advanceFinaleStage();
          else this.endBattle(true);
        };
        if (isUltimate) end();
        else this.time.delayedCall(KO_HOLD_MS, end);
        return;
      }
      if (isPlayer && this.finaleStage === 1 && !whiff) {
        this.transmuteAdapted(effectiveClass, onDone);
        return;
      }
      onDone();
    };

    if (isUltimate) {
      // The camera pulls back for the cast and eases in again from the
      // strike (pullBack), so it is at 1 before onComplete can end the
      // battle or swap the boss's form.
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
          if (!whiff) this.impactPunch(reflected ? attackerCrystal() : targetCrystal());
          applyResult();
        },
        mismatchMult * bonusMultiplier,
        shapeOverride,
        () => checkEndOrContinue(),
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
  private damageFloor(toPlayer: boolean): number {
    const hp = toPlayer ? this.playerHp : this.opponentHp;
    return this.activePassives(toPlayer).has('lastScattering') && hp > LAST_SCATTERING_MIN_HP ? LAST_SCATTERING_MIN_HP : 0;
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
      this.opponentHp = after;
    }
    this.updateBars();
    return floor > 0 && before - amount < floor;
  }

  // The strength of a hit, as the log line gives it, or what a cloud mended, rising off the crystal it happened to.
  // It belongs to the arena, so it stays with the crystal under a pulled-back
  // camera.
  private popNumber(onPlayer: boolean, text: string, kind: 'plain' | 'strong' | 'mend' | 'none', { delay, dx, dy } = { delay: 0, dx: 0, dy: 0 }) {
    if (kind === 'none') return;
    const at = onPlayer ? PLAYER_POS : this.opponentPos;
    const rise = onPlayer ? PLAYER_HEAD_RISE : this.opponentExtent().headRise;
    const look = NUMBER_LOOK[kind];
    const number = this.arena(
      this.add
        .text(at.x + 78 + dx, at.y - rise * 0.45 + dy, text, {
          fontSize: `${look.px}px`,
          fontStyle: 'bold',
          color: look.color,
          stroke: look.edge,
          strokeThickness: 6,
        })
        .setOrigin(0.5)
        .setAngle(-6)
        .setDepth(58)
        .setAlpha(0)
    );
    this.tweens.add({ targets: number, alpha: { from: 0, to: 1 }, scale: { from: 1.7, to: 1 }, delay, duration: 130, ease: 'Back.easeOut' });
    this.tweens.add({ targets: number, y: number.y - 26, delay: delay + 130, duration: 900, ease: 'Sine.easeOut' });
    this.tweens.add({ targets: number, alpha: { from: 1, to: 0 }, delay: delay + 730, duration: 300, onComplete: () => number.destroy() });
  }

  // The field stands still for an instant when a strong hit lands: every
  // tween of the fight, the bar and the squash with it, while the shake goes
  // on.
  private holdTheHit() {
    this.tweens.timeScale = 0;
    this.time.delayedCall(HIT_HOLD_MS, () => (this.tweens.timeScale = 1));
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
        aura = addScreeningAura(this, this.opponentCrystal, status.kind, WILD_HEAD_RISE + 5);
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
    if (after <= before) return '';
    if (isPlayer) {
      this.playerHp = after;
      this.game.registry.set('playerHp', this.playerHp);
    } else {
      this.opponentHp = after;
    }
    this.updateBars();
    this.popNumber(isPlayer, `+${after - before}`, 'mend');
    return restoreClause(isPlayer, this.opponentView().name, after - before);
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
  private resolveSelfBuff(isPlayer: boolean, move: Move, onDone: () => void) {
    const who = isPlayer ? 'You' : this.opponentLabel();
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

    const buffText = this.castBuff(move, isPlayer);
    // Feynman's level prefix (§5) is the player's own save state -- see
    // resolveHit's own applyResult for the same isPlayer-gated read.
    const displayName = isPlayer ? moveDisplayName(this.game.registry, move.id) : move.name;
    this.setLogText(`${who} used ${displayName}!${buffText}`, { room: this.followUpRoom(isPlayer, false) });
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
  private castBuff(move: Move, isPlayer: boolean): string {
    const cloud = KONDO_CLOUD_BY_MOVE[move.id];
    if (!cloud) return '';
    this.setStatus(isPlayer, { kind: cloud, turnsLeft: STATUS_DURATION });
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
  // Returns the log clause to append, empty when there is nothing to
  // report.
  private tickBuff(isPlayer: boolean): string {
    if (isPlayer ? this.buffCastThisRound.player : this.buffCastThisRound.enemy) return '';
    const status = this.getStatus(isPlayer);
    if (!status) return '';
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
    label.setText(status ? `${STATUS_INFO[status.kind].label} (${status.turnsLeft})` : '');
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
  private flashHit(container: Phaser.GameObjects.Container) {
    this.tweens.add({ targets: container, scaleX: { from: 1, to: 1.18 }, scaleY: { from: 1, to: 0.82 }, duration: 90, yoyo: true });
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
  // rather than a cut. The HUD does not move: while the camera is pulled
  // back a second camera renders the HUD alone at zoom 1 over the arena
  // camera, and the two split the display list by the arena tag
  // (art/attackFx.ts's markArena -- the backdrop, the crystals, their
  // shadows and every effect object carry it; everything else is HUD). The
  // split is re-run every frame while the pull-back lasts (update), so a
  // log line or an HP bar redrawn mid-cast lands on the right camera, and
  // it is undone once the zoom is back at 1, so between casts there is one
  // camera as ever and the scripts that walk the display list see it whole.
  // The overscan the backdrop paints (OVERSCAN_X/Y) is what the pulled-back
  // camera looks at past the field's edges; the vignette is HUD-side
  // (drawVignette) and keeps framing the screen. impactPunch's shake and
  // flash are the arena camera's, so the HUD holds still through the strike
  // as well.
  private pullBack(out: boolean, ms: number) {
    const main = this.cameras.main;
    if (out && !this.hudCam) {
      this.hudCam = this.cameras.add(0, 0, FIELD_W, FIELD_H, false, 'hud');
      this.splitCameras();
    }
    const target = out ? Math.max(ARENA_ZOOM_OUT * this.arenaZoom, ARENA_ZOOM_FLOOR) : this.arenaZoom;
    main.zoomTo(target, ms, 'Sine.easeInOut', true, (_cam, progress) => {
      if (!out && progress >= 1 && this.arenaZoom === 1 && this.scene.isActive()) this.mergeCameras();
    });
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

  update() {
    if (this.hudCam) this.splitCameras();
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
  private impactPunch(container: Phaser.GameObjects.Container) {
    this.flashHit(container);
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

  private endBattle(won: boolean) {
    this.battleOver = true;
    // Nulled, not just destroyed -- switchMovePage's `!this.moveMenu`
    // guard checks the field itself, and a destroy()ed Container is still a
    // truthy JS reference, so leaving this set would make that guard clause
    // permanently inert instead of the real second line of defense it's
    // meant to be (turnLock alone already blocks it today, see that guard's
    // own comment, but this is the one that has to keep working if that
    // ever changes).
    this.moveMenu?.destroy(true);
    this.moveMenu = undefined;

    const stake = (this.isRival ? 2 : 1) * battleStakeForWorld(this.world, this.epoch);
    const tokens = (this.game.registry.get('qumatessence') as number) || 0;
    const newTokens = won ? tokens + stake : Math.max(0, tokens - stake);
    this.game.registry.set('qumatessence', newTokens);

    // Win or lose, the player crystal is fully healed afterward -- only the
    // qumatessence stake is on the line, not attrition into the next fight.
    this.game.registry.set('playerHp', this.playerMaxHp);

    // Beating the world's gating rival crystal is what actually unlocks
    // the guardian's shop/panel and the way to the next world -- see
    // OverworldScene.showRivalEncounter.
    if (won && this.isRival) {
      const rivalDefeated = (this.game.registry.get('rivalDefeated') as Record<number, boolean>) ?? {};
      this.game.registry.set('rivalDefeated', { ...rivalDefeated, [this.world]: true });
    }

    // Rivals are gate encounters, not collectible materials (same rule as
    // OverworldScene's discoveredMaterials), so only an ordinary wild win is
    // ever offered to Dresselhaus's transmutation panel.
    if (won && !this.isRival) {
      const defeated = (this.game.registry.get('defeatedMaterials') as DiscoveredMaterial[]) ?? [];
      if (!defeated.some((m) => m.name === this.wild.name)) {
        this.game.registry.set('defeatedMaterials', [...defeated, { name: this.wild.name, type: this.wild.type }]);
      }
    }
    persistFromRegistry(this.game.registry);

    const lost = tokens - newTokens;
    const tokenText = won ? `+${stake} qumatessence!` : lost > 0 ? `-${lost} qumatessence...` : 'No qumatessence to lose.';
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
    const flavor = finaleWon
      ? finaleVictoryLineFor(storyLength(this.game.registry))
      : finaleLost
        ? finaleDefeatLineFor(storyLength(this.game.registry))
        : won
          ? victoryLine(this.opponentView())
          : defeatLine(this.opponentView());
    // Looked up under the compound's own name, which the Adapted's form does
    // not carry (transmuteAdapted).
    const fought = this.opponentView();
    const blurbOf = { name: this.adaptedAs ?? fought.name, type: fought.type };
    const blurb = finaleWon || finaleLost ? '' : `\n\n${materialBlurbFor(blurbOf, storyLength(this.game.registry))}`;
    // The end-of-battle summary runs several lines longer than an in-combat
    // log line (flavor + token delta + the physics blurb), so it needs a
    // much higher clamp ceiling than setLogText's default LOG_Y -- a big
    // text size or a long blurb still can't push the bottom off-canvas. It
    // also spreads across nearly the full field width (LOG_WRAP_WIDTH_VICTORY)
    // rather than the narrower in-battle width -- the move menu (destroyed
    // above, at the top of this method) is gone by now, so there's nothing
    // left to dodge.
    // The way out of the summary is a key and a tap alike, and it says
    // whichever one the player is holding the game by: on a touchscreen this
    // is the one screen in the game with no button of its own, so without the
    // tap there would be no way off it at all.
    const touchOn = touchControlsActive((this.game.registry.get('touchControls') as TouchControlsMode) ?? DEFAULT_TOUCH_CONTROLS);
    const returnHint = touchOn ? 'Tap the screen, or press SPACE, to return.' : 'Press SPACE to return.';
    this.setLogText(`${flavor}\n${tokenText}${blurb}\n\n${returnHint}`, { minTop: 150, wrapWidth: LOG_WRAP_WIDTH_VICTORY });
    this.raiseLogToPanel(won);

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
      changeScene(this, 'Overworld', { world: this.world });
    };
    this.time.delayedCall(VICTORY_DISMISS_GRACE_MS, () => {
      onKeyPress(this, 'SPACE', leave);
      this.input.once(Phaser.Input.Events.POINTER_DOWN, leave);
    });
  }
}
