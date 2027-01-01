import { percentage, say } from '../../i18n';
import { setQumatessence } from '../../ui/qumatessence';
import Phaser from 'phaser';
import { addPanelFrame, PANEL_TITLE_PAD } from '../../ui/waveFrame';
import type { GuardianPanelHost } from '../OverworldScene';
import { renderGuardianHeader } from './guardianHeader';
import { guardianQuoteFor } from '../../data/guardianQuotes';
import { storyLength } from '../../data/settings';
import { makeFeynmanAvatar } from '../../art/feynman';
import { CANVAS_W } from '../../art/perspective';
import { armPressGrace, inPressGrace } from '../../ui/pressGrace';
import { fontPx, fontScale } from '../../ui/text';
import { notePx } from '../../ui/touch';
import { makeQuestionText } from '../../ui/mathtext';
import { playAnswerSfx } from '../../audio/sfx';
import { MENU_BORDER, REFERENCE_BLUE_GREY_HEX } from '../../ui/theme';
import {
  MOVES,
  KONDO_CLOUD_BY_MOVE,
  KONDO_MOVE_IDS,
  hostableMoveIds,
  getPlayerMaterial,
  getMoveLevel,
  getUnlockedMoveLevel,
  getTunedMoveClass,
  moveDisplayName,
  feynmanLevelCost,
  MOVE_LEVEL_MULTIPLIERS,
  MOVE_LEVEL_NAMES,
  MOVE_LEVEL_STREAKS,
} from '../../data/materials';
import type { MoveLevel } from '../../data/materials';
import { ANALYTIC_QUESTIONS, getQuestion } from '../../data/quiz';
import { everVisitedWorlds } from '../../data/epochs';
import { persistFromRegistry } from '../../data/save';
import type { Move } from '../../data/types';
import {
  LIST_DETAIL_PANEL_W,
  carriedMoveRowLabel,
  listDetailColumns,
  renderListColumn,
  destroyPanel,
  insertColumnDivider,
  renderWayOut,
  DETAIL_STAGE_H,
  heightOf,
  nameLine,
  noteLine,
  standStill,
  renderMoveDetailHeader,
  renderSelfBuffMoveDetailHeader,
  renderStatusAndConfirm,
} from './listDetail';
import { cloudStrength } from './cloudDescription';
import { stopMoveEffectPreview } from '../../art/moveEffectPreview';
import { keepUntilAnswered } from './scrim';
import { showRightAnswer } from './rightAnswer';
import { ANALYTIC_SHAPES, ULTIMATE_SHAPES } from '../../art/attackEffects';

// Feynman stands at world 7's middle tile (WORLD_GUARDIANS) and offers to
// level up any move the player already carries (`unlockedMoves`, regardless
// of which guardian originally sold it) -- three tiers per move (§5,
// data/materials.ts's MOVE_LEVEL_NAMES/MULTIPLIERS/STREAKS), one at a time
// in sequence. Unlike every other guardian's panel, there's no separate
// purchase step: picking a row here both pays `feynmanLevelCost` up front
// (lost regardless of outcome) and immediately opens the streak of quiz
// questions that decides whether the level actually lands -- see
// showLevelStreak below. A list+detail panel (listDetail.ts): the left
// column lists the moves the player owns, the right pane previews the
// selected one at the tier it is currently carried at, offers every tier it
// has already unlocked as a free pick (renderCarriedLevelRow), and states
// what the next tier up costs and how long a streak it demands. `outcome` is
// the line a streak that has just ended leaves above that status: it stands
// until the panel's next rebuild, so any row or tier picked clears it.
export function showFeynmanPanel(scene: GuardianPanelHost, outcome?: string) {
  scene.dialogueActive = true;

  const panelWidth = LIST_DETAIL_PANEL_W;
  const top = 20;
  const container = scene.add.container(0, 0).setDepth(100);
  scene.dialogueContainer = container;

  let y = top;

  y = renderGuardianHeader(scene, container, {
    y,
    panelWidth,
    avatar: makeFeynmanAvatar,
    quote: guardianQuoteFor('feynman', storyLength(scene.game.registry)),
  });

  y = renderMoveLevelList(scene, container, y, panelWidth, outcome);
  y += 8;

  const panelHeight = y - top;
  const panel = addPanelFrame(scene, CANVAS_W / 2, top + panelHeight / 2, panelWidth, panelHeight, MENU_BORDER);
  container.addAt(panel, 0);
}

// What the next tier gives, in the number a fight shows, before what it takes.
const LEVEL_OF_AN_ATTACK = 'Power {now} now, {then} at "{level}". It takes {streak} questions in a row, and {cost} qumatessence is paid whether it lands or not.';
const LEVEL_OF_A_CLOUD = 'Effect {now} now, {then} at "{level}". It takes {streak} questions in a row, and {cost} qumatessence is paid whether it lands or not.';
// The same in one line, for the pane that comes up again with the outcome of a streak on it.
const NEXT_OF_AN_ATTACK = 'Power {then} takes {streak} questions and {cost} qumatessence.';
const NEXT_OF_A_CLOUD = 'Effect {then} takes {streak} questions and {cost} qumatessence.';

// One row per unlocked move **the player's current crystal can actually
// host** -- the unlocked list filtered by `hostableMoveIds`: the form they
// are wearing right now plus the channels its doped-in Anderson impurity
// opens, the same set that decides what they can swing in battle. Feynman
// deepens a move the player carries, and a quasiparticle their present
// crystal has no way to support is not one they carry; offering to level it
// is offering to sharpen something they cannot swing. Transmuting, fusing or
// doping into a crystal that hosts it brings it back into the list, at
// whatever level it already had, since the level lives on the move rather
// than on the form.
//
// Kondo's five self-buff moves join that list on their own terms. They are
// self-buffs rather than attacks, so `MOVE_COMPATIBILITY` says nothing about
// them (their 'screening' class is on no type's list) and no form can fail to
// host one -- an unlocked Kondo move is always here. Levels are real on
// them: BattleScene.cloudLevel reads the tier to decide how hard the cloud
// screens, how much Restoring Cloud mends and how far Anomalous Cloud pulls.
// The single-active-move rule is deliberately *not* applied either (so this
// is not simply `getBattleMoves`): which one is held right now is a
// battle-loadout question, and all five are equally real to level. Rows carry
// the move's name without its level prefix (listDetail.ts's
// carriedMoveRowLabel). Level, streak length and cost all live in the
// detail pane instead, beside the move's own animated preview. A maxed-out (level 3) move
// still selects and previews -- its cascade at full level is the reward for
// having leveled it -- but the pane offers no confirm button, the same
// nothing-to-commit convention Dresselhaus's current form and Bloch's
// current world use.
function renderMoveLevelList(
  scene: GuardianPanelHost,
  container: Phaser.GameObjects.Container,
  y: number,
  panelWidth: number,
  outcome?: string
): number {
  const hostable = hostableMoveIds(scene.game.registry);
  const moves = scene
    .getUnlockedMoves()
    .filter((id) => hostable.has(id) || KONDO_MOVE_IDS.includes(id))
    .map((id) => MOVES[id]);

  if (moves.length === 0) {
    const text = scene.add
      .text(CANVAS_W / 2, y, 'You carry no moves for me to correct.', {
        fontSize: fontPx(scene, 13),
        color: '#ffffff',
        align: 'center',
        wordWrap: { width: panelWidth - 80 },
      })
      .setOrigin(0.5, 0);
    container.add(text);
    // No columns render in this branch, so Farewell has a row of its own.
    return scene.renderFarewellFooter(container, y + text.height + 8) + 6;
  }

  const columns = listDetailColumns((CANVAS_W - panelWidth) / 2, 'Farewell');
  const columnsTop = y;

  const preview = scene.feynmanPreview && MOVES[scene.feynmanPreview] ? scene.feynmanPreview : null;
  const effectivePreview = preview && moves.some((m) => m.id === preview) ? preview : moves[0].id;

  const listResult = renderListColumn({
    scene,
    container,
    x: columns.leftX,
    y: columnsTop,
    width: columns.leftColW,
    columns,
    items: moves,
    idFor: (move) => move.id,
    labelFor: (move) => carriedMoveRowLabel(scene, move.id),
    signFor: (move) => getTunedMoveClass(scene.game.registry, move.id),
    selectedId: effectivePreview,
    page: scene.feynmanPage,
    onPageChange: (page) => {
      scene.feynmanPage = page;
      destroyPanel(scene);
      showFeynmanPanel(scene);
    },
    onSelect: (move) => {
      scene.feynmanPreview = move.id;
      destroyPanel(scene);
      showFeynmanPanel(scene);
    },
  });
  scene.feynmanPage = listResult.page;

  const move = MOVES[effectivePreview];
  // Two different levels, and the pane needs both: `unlocked` is the highest
  // tier this move has ever landed (what the next attempt builds on),
  // `carried` is the tier the player currently has it set to swing at (what
  // the name, the stage's cascade and the battle itself use).
  const unlocked = getUnlockedMoveLevel(scene.game.registry, move.id);
  const carried = getMoveLevel(scene.game.registry, move.id) as MoveLevel;
  const tokens = (scene.game.registry.get('qumatessence') as number) || 0;

  // What the foot of the pane says about a move and the level above its own.
  const footOf = (id: string) => {
    const reached = getUnlockedMoveLevel(scene.game.registry, id);
    const next = Math.min(3, reached + 1) as 1 | 2 | 3;
    const cost = feynmanLevelCost(MOVES[id], next);
    if (reached >= 3) return { next, cost, status: say('Already at "{level}", the highest correction I can draw.', { level: MOVE_LEVEL_NAMES[3] }) };
    const cloud = KONDO_CLOUD_BY_MOVE[id];
    const worth = (level: MoveLevel) => (cloud ? percentage(cloudStrength(cloud, level)) : Math.round(MOVES[id].power * MOVE_LEVEL_MULTIPLIERS[level]));
    const [ofAnAttack, ofACloud] = outcome ? [NEXT_OF_AN_ATTACK, NEXT_OF_A_CLOUD] : [LEVEL_OF_AN_ATTACK, LEVEL_OF_A_CLOUD];
    const status = say(cloud ? ofACloud : ofAnAttack, {
      now: worth(getMoveLevel(scene.game.registry, id) as MoveLevel),
      then: worth(next),
      level: MOVE_LEVEL_NAMES[next],
      streak: MOVE_LEVEL_STREAKS[next],
      cost,
    });
    return { next, cost, status, label: say('Level to "{level}"', { level: MOVE_LEVEL_NAMES[next] }) };
  };
  standStill(scene, container, columns, columnsTop + DETAIL_STAGE_H, () => {
    const levelsH = heightOf(scene, (probe) => renderCarriedLevelRow(scene, probe, () => {}, 3, 0, columns.rightColCenterX, 0, columns.rightColW));
    return moves.map(({ id }) => ({
      ...footOf(id),
      lines: [nameLine(scene, moveDisplayName(scene.game.registry, id)), ...(outcome && id === move.id ? [noteLine(scene, outcome, 2)] : [])],
      more: getUnlockedMoveLevel(scene.game.registry, id) > 0 ? levelsH : 0,
    }));
  });

  let rightY = columnsTop;
  // Feynman's list carries every move the player owns, so the pane opens the
  // way that move's own guardian's pane opens. One of Kondo's clouds is
  // cast on the player's own crystal rather than thrown at a defender, so it
  // needs the crystal rendered underneath its ring
  // (renderSelfBuffMoveDetailHeader, the same opener Kondo's own panel uses).
  // Everything else travels, and resolves the same current class/shape
  // override Landau's and Skłodowska-Curie's panels do (listDetail.ts's
  // renderMoveDetailHeader contract) -- otherwise a move titled "Magnon
  // Lance" would preview as its static Phonon bolt.
  rightY =
    move.class === 'screening'
      ? renderSelfBuffMoveDetailHeader(
          scene,
          container,
          getPlayerMaterial(scene.game.registry),
          moveDisplayName(scene.game.registry, move.id),
          move.class,
          columns.rightColCenterX,
          rightY,
          columns.rightColW,
          carried
        )
      : renderMoveDetailHeader(
          scene,
          container,
          moveDisplayName(scene.game.registry, move.id),
          getTunedMoveClass(scene.game.registry, move.id),
          ANALYTIC_SHAPES[move.id] ?? ULTIMATE_SHAPES[move.id],
          columns.rightColCenterX,
          rightY,
          columns.rightColW,
          carried
        );

  rightY = renderCarriedLevelRow(scene, container, (level) => carryMoveLevel(scene, move.id, level), unlocked, carried, columns.rightColCenterX, rightY, columns.rightColW);

  // Two lines at the most: on a phone at Large they and the one of the status under them
  // are all that this pane has room for.
  if (outcome) {
    const outcomeText = scene.add
      .text(columns.rightColCenterX, rightY, outcome, {
        fontSize: `${notePx(scene, 11, 1.2)}px`,
        color: '#ffa64a',
        align: 'center',
        wordWrap: { width: columns.rightColW },
      })
      .setOrigin(0.5, 0);
    container.add(outcomeText);
    rightY += outcomeText.height + 2;
  }

  const now = footOf(move.id);
  rightY = renderStatusAndConfirm({
    scene,
    container,
    columns,
    y: rightY,
    status: now.status,
    confirm: now.label ? { label: now.label, onClick: () => startLevelUp(scene, move, now.next, now.cost), dimmed: tokens < now.cost } : undefined,
  });

  const columnsBottom = renderWayOut(scene, container, columns, listResult.bottom, rightY, () => scene.closeDialogue());
  insertColumnDivider(scene, container, columns.dividerX, columnsTop, columnsBottom);
  return columnsBottom + 6;
}

// Which tier a move is carried at is the player's own pick among the tiers
// they have landed, not automatically the deepest one (§5) -- so this row
// offers every level from the move's uncorrected base up to its unlocked
// ceiling, and picking one is what `getMoveLevel` reads everywhere
// afterward: the move's name, its damage, the cascade its effect animates,
// and (for one of Kondo's) how strong its cloud is. Renders nothing at
// all while a move is still at level 0, since there is no choice to make
// yet, so the pane keeps the height it has always had until the player's
// first tier lands. The carried tier reads as a dimmed no-op button, the
// same "already the active choice" treatment every other pane's confirm
// button uses for a commit that would change nothing.
const CARRIED_LEVEL_LABELS = ['Base', ...MOVE_LEVEL_NAMES.slice(1)];

// `onPick` takes the level that is pressed. The ultraquantum page of this panel has
// the same row for the levels of its own (ultraquantum/upgradePanel.ts).
export function renderCarriedLevelRow(
  scene: GuardianPanelHost,
  container: Phaser.GameObjects.Container,
  onPick: (level: MoveLevel) => void,
  unlocked: MoveLevel,
  carried: MoveLevel,
  centerX: number,
  y: number,
  colW: number
): number {
  if (unlocked <= 0) return y;

  const caption = scene.add
    .text(centerX - colW / 2, y, 'Swing it at', {
      fontSize: `${notePx(scene, 11, 1.15)}px`,
      color: REFERENCE_BLUE_GREY_HEX,
    })
    .setOrigin(0, 0.5);
  container.add(caption);

  // One button per tier, one after the other behind the caption -- four at
  // the most (base plus three corrections), which is why they can be a plain
  // row rather than the paged list every longer set of options uses.
  const levels = Array.from({ length: unlocked + 1 }, (_, i) => i as MoveLevel);
  const gap = 6;
  let left = centerX - colW / 2 + caption.width + 12;
  const buttonW = (centerX + colW / 2 - left - gap * (levels.length - 1)) / levels.length;
  const buttonPx = `${notePx(scene, 12, 1.15)}px`;
  let bottom = y;
  levels.forEach((lvl) => {
    const btn = scene.addDialogueButtonAt(
      container,
      left,
      y,
      CARRIED_LEVEL_LABELS[lvl],
      () => {
        if (lvl === carried) return;
        onPick(lvl);
      },
      buttonW,
      buttonPx
    );
    btn.setX(left + btn.width / 2);
    left += btn.width + gap;
    if (lvl === carried) btn.setAlpha(0.5);
    bottom = Math.max(bottom, y + btn.height);
  });
  caption.setY((y + bottom) / 2);
  return bottom + 6;
}

// Sets which unlocked tier `moveId` is carried at (registry/save
// `carriedMoveLevels`). Free and instantly reversible -- the tier itself was
// already paid for when it was landed, and this only decides which of the
// paid-for ones is in effect.
function carryMoveLevel(scene: GuardianPanelHost, moveId: string, level: MoveLevel) {
  const carried = (scene.game.registry.get('carriedMoveLevels') as Partial<Record<string, MoveLevel>>) ?? {};
  scene.game.registry.set('carriedMoveLevels', { ...carried, [moveId]: level });
  persistFromRegistry(scene.game.registry);
  destroyPanel(scene);
  showFeynmanPanel(scene);
}

// Pays up front, then hands off to the streak -- the qumatessence is gone
// the moment this runs, regardless of how the questions go (§5).
function startLevelUp(scene: GuardianPanelHost, move: Move, nextLevel: 1 | 2 | 3, cost: number) {
  if (((scene.game.registry.get('qumatessence') as number) || 0) < cost) return;
  scene.qumatessence -= cost;
  scene.game.registry.set('qumatessence', scene.qumatessence);
  setQumatessence(scene.tokenText, scene.qumatessence);
  persistFromRegistry(scene.game.registry);
  destroyPanel(scene);
  showLevelStreak(scene, move.id, nextLevel);
}

// The pay-then-answer-a-streak gamble itself (§5) -- the qumatessence is
// already spent by the time this opens (renderMoveLevelList's own click
// handler), so every path out of here just decides whether the move's
// level actually changes, never whether the payment is refunded. Draws
// `MOVE_LEVEL_STREAKS[targetLevel]` questions from the same
// visited-world-filtered pool Landau's Analytic moves use
// (getQuestion), each one drawn when it is asked -- stops at the first wrong
// answer, the same no-partial-credit shape
// BattleScene.showUltimateQuestions uses for Skłodowska-Curie's Ultimate
// gate, generalized to a variable streak length instead of a fixed 3.
// Every path through this panel ends by rebuilding showFeynmanPanel, same
// "destroy container, re-show the guardian panel" convention every other
// in-panel action already uses, with the line that says how the streak ended.
// Each question, and the list the streak ends on, opens under the press grace
// (ui/pressGrace.ts): the second press of a double click would otherwise
// answer the next question unread, or start another paid attempt.
function showLevelStreak(scene: GuardianPanelHost, moveId: string, targetLevel: 1 | 2 | 3) {
  // The streak panel demonstrates nothing, so nothing in it will ever
  // retarget the battle-effect loop the move list left running against its
  // detail pane -- stop it explicitly, the same way Noether's panes that
  // start no preview of their own do, rather than leaving the move's impact
  // flashing over the questions (it draws above a dialogue container by
  // design, art/moveEffectPreview.ts).
  stopMoveEffectPreview();
  const length = MOVE_LEVEL_STREAKS[targetLevel];
  let index = 0;

  const finishStreak = (success: boolean) => {
    if (success) {
      const levels = (scene.game.registry.get('moveLevels') as Partial<Record<string, MoveLevel>>) ?? {};
      scene.game.registry.set('moveLevels', { ...levels, [moveId]: targetLevel });
      // Landing a tier also carries it: the correction the player just paid
      // for and answered for is the one they walk away swinging, and the
      // picker is there to step back down afterward if they want to.
      const carried = (scene.game.registry.get('carriedMoveLevels') as Partial<Record<string, MoveLevel>>) ?? {};
      scene.game.registry.set('carriedMoveLevels', { ...carried, [moveId]: targetLevel });
      persistFromRegistry(scene.game.registry);
    }
    const tier = CARRIED_LEVEL_LABELS[getUnlockedMoveLevel(scene.game.registry, moveId)];
    destroyPanel(scene);
    showFeynmanPanel(
      scene,
      success
        ? say('All {n} right. The move is now at "{level}".', { n: length, level: tier })
        : say('Not right at question {n} of {of}. Good, now we both know where to look. Still at "{level}".', { n: index + 1, of: length, level: tier })
    );
    armPressGrace();
  };

  const askNext = () => {
    if (index >= length) {
      finishStreak(true);
      return;
    }
    // Each question replaces the one before it: the streak walks through
    // several panels in a row, and the previous one has to come down before
    // the next goes up or its own answer buttons stay live underneath.
    destroyPanel(scene);
    const question = getQuestion(ANALYTIC_QUESTIONS, everVisitedWorlds(scene.game.registry));
    scene.dialogueActive = true;
    const container = scene.add.container(0, 0).setDepth(100);
    keepUntilAnswered(container);
    scene.dialogueContainer = container;

    const panelWidth = 600;
    const top = 20;
    let y = top;

    const title = scene.add
      .text(
        CANVAS_W / 2,
        y,
        say('{move} to {level}, question {n} of {of}', {
          move: moveDisplayName(scene.game.registry, moveId),
          level: MOVE_LEVEL_NAMES[targetLevel],
          n: index + 1,
          of: length,
        }),
        { fontSize: fontPx(scene, 13), color: '#ffa64a', fontStyle: 'bold', align: 'center', wordWrap: { width: panelWidth - 60 } }
      )
      .setOrigin(0.5, 0);
    container.add(title);
    y += title.height + 10;

    const prompt = makeQuestionText(scene, CANVAS_W / 2, y, question.prompt, {
      fontSizePx: 12 * fontScale(scene),
      color: '#ffffff',
      wrapWidth: panelWidth - 60,
    });
    container.add(prompt);
    y += prompt.height + 14;

    const options = Phaser.Utils.Array.Shuffle([
      { text: question.correct, correct: true },
      { text: question.incorrect, correct: false },
    ]);

    const buttons = options.map((opt) => {
      const btn = scene.addQuestionButton(container, y, opt.text, () => {
        if (inPressGrace()) return;
        playAnswerSfx(opt.correct);
        if (!opt.correct) {
          showRightAnswer(scene, container, buttons[options.findIndex((o) => o.correct)], () => finishStreak(false));
          return;
        }
        index += 1;
        askNext();
      });
      y += btn.height + 8;
      return btn;
    });
    y += top;

    const frameTop = top - PANEL_TITLE_PAD;
    const panelHeight = y - frameTop;
    const panel = addPanelFrame(scene, CANVAS_W / 2, frameTop + panelHeight / 2, panelWidth, panelHeight, MENU_BORDER);
    container.addAt(panel, 0);
    armPressGrace();
  };

  askNext();
}
