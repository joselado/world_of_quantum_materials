import { say } from '../../i18n';
import { setQumatessence } from '../../ui/qumatessence';
import { addPanelFrame } from '../../ui/waveFrame';
import { MENU_BORDER } from '../../ui/theme';
import type Phaser from 'phaser';
import type { GuardianPanelHost } from '../OverworldScene';
import { renderGuardianHeader } from './guardianHeader';
import { isUltraposition } from '../../data/edition';
import { guardianQuoteFor } from '../../data/guardianQuotes';
import { storyLength } from '../../data/settings';
import { makeSklodowskaCurieAvatar } from '../../art/sklodowskaCurie';
import { ULTIMATE_SHAPES } from '../../art/attackEffects';
import { CANVAS_W } from '../../art/perspective';
import {
  MOVES,
  ULTIMATE_MOVE_IDS,
  ULTIMATE_CLASS_UNLOCK_COST,
  quasiparticleLabel,
  moveDisplayName,
  moveShapeName,
  getTunedMoveClass,
  tunedClassOf,
  getMoveLevel,
} from '../../data/materials';
import { persistFromRegistry } from '../../data/save';
import type { MoveClass } from '../../data/types';
import { hostableClasses, onSale } from './tunableMoveShop';
import {
  LIST_DETAIL_PANEL_W,
  PAGE_OF_SELECTED,
  listDetailColumns,
  renderListColumn,
  renderWayOut,
  nameLine,
  noteLine,
  standStill,
  powerFact,
  renderFactLine,
  renderMoveDetailHeader,
  renderStatusAndConfirm,
  drawPane,
  type ListDetailColumns,
  renderTreeHeading,
  treeHeadingHeight,
  insertColumnDivider,
  destroyPanel,
  TREE_ENTRY_INDENT,
  TUNED_MOVE_STAGE_H,
} from './listDetail';

// Skłodowska-Curie stands at world 10's middle tile (WORLD_GUARDIANS,
// `id: 'sklodowskaCurie'` -- deliberately not `'curie'`, so she's gated
// behind actually reaching World 10 rather than inheriting "met" status from
// an old save's World-6 Curie visit) and sells her two quiz-gated Ultimate
// moves (data/materials.ts's ULTIMATE_MOVE_IDS, a meteor move and a nova
// move). Her pricing model is deliberately NOT the one-price-per-move flow
// Landau's shop uses -- there is no separate "buy the move" step;
// instead each quasiparticle class costs `ULTIMATE_CLASS_UNLOCK_COST`
// qumatessence to unlock per move, the first time it's picked for that move,
// after which retuning back to an already-unlocked class is free forever
// (see renderUltimateColumn/pickUltimateClass below). The move's own
// battle-side 3-question gate lives in BattleScene, not here -- this panel
// only ever sells the quasiparticle tuning.
//
// Ordinary list+detail layout (LIST_DETAIL_PANEL_W, scenes/panels/
// listDetail.ts), the same shape Landau's own panel and every other selling
// guardian's uses: her two moves are two rows in the left column, and
// whichever is selected fills one full-width detail pane. The pane opens with
// that move's own real battle-effect animation on a loop
// (renderMoveDetailHeader), overriding the plain per-class shape via
// ULTIMATE_SHAPES to the longer, multi-phase playMeteor/playNova sequences
// -- the same override BattleScene itself applies -- coloured and captioned
// by the quasiparticle row the player has picked in the column beside it
// (previewClass: the picked row, or the move's current tuning,
// getTunedMoveClass, until one is picked, same fallback rules as Landau's
// Analytic pair) and escalated to the player's real Feynman level for that
// move (getMoveLevel). Below that, a status line reading the previewed
// class's own cost straight off registry/save
// `ultimateClassesUnlocked[moveId]` rather than a single flat cost the way
// Landau's pane does -- free for an already-unlocked class,
// `ULTIMATE_CLASS_UNLOCK_COST` qumatessence otherwise -- and the one button
// that commits: it unlocks (a class never picked for this move before) or
// retunes (one already unlocked) in a single click and, on this move's very
// first-ever class pick, also adds the move id to `unlockedMoves` so it
// appears in the battle menu (pickUltimateClass). That button can be
// genuinely unaffordable -- with no class yet unlocked for a move and too
// little qumatessence it is dimmed and a no-op -- but the pane needs no
// dedicated escape button of its own for that case: the Farewell button in
// the corner is always present regardless of affordability, so a
// too-poor player is never left with nothing clickable and `dialogueActive`
// stuck true.
export function showSklodowskaCuriePanel(scene: GuardianPanelHost) {
  scene.dialogueActive = true;
  // Deliberately does NOT call stopMoveEffectPreview() here -- same
  // reasoning as showLandauPanel's own comment (panels/landau.ts): the
  // pane's own renderMoveDetailHeader call always runs, and the chain
  // restarts on its own when the move or its class changes (a meteor cut
  // off mid-fall is gone at once, the new one summoned from the start) and
  // keeps looping otherwise.

  const panelWidth = LIST_DETAIL_PANEL_W;
  const top = 20;
  const container = scene.add.container(0, 0).setDepth(100);
  scene.dialogueContainer = container;

  let y = top;

  // Skłodowska-Curie's own quote is the longest in the game (it names all
  // ten guardians), so it is the line the header's fit to the portrait band
  // (panels/guardianHeader.ts) shrinks furthest at the larger presets; that
  // fit is what keeps the picker's rows below on the canvas, on top of the
  // full animation-stage pane and the avatar every panel has.
  y = renderGuardianHeader(scene, container, {
    y,
    panelWidth,
    avatar: makeSklodowskaCurieAvatar,
    quote: guardianQuoteFor('sklodowskaCurie', storyLength(scene.game.registry)),
  });

  y = renderUltimateColumns(scene, container, y, panelWidth);
  y += 8;

  const panelHeight = y - top;
  const panel = addPanelFrame(scene, CANVAS_W / 2, top + panelHeight / 2, panelWidth, panelHeight, MENU_BORDER);
  container.addAt(panel, 0);
}

// The left column is two levels: each of her two Ultimate moves is a heading,
// and the open one's own hostable quasiparticles are its entries. A heading
// reads the bare shape word, "Meteor" and "Nova" (moveShapeName), rather
// than the move's full resolved name: the quasiparticle in front of it is
// exactly what the entries underneath are for, and the detail pane beside
// them still shows the full name (see moveShapeName's own comment). Picking a
// quasiparticle row only *previews* it; the pane's own button is what unlocks
// or retunes, the same preview-then-confirm flow every other list+detail panel
// uses (STYLE.md's "List+detail panels"). That matters more here than
// anywhere else in the game: an unlock costs ULTIMATE_CLASS_UNLOCK_COST, by
// far the largest single price a player ever pays.
function renderUltimateColumns(scene: GuardianPanelHost, container: Phaser.GameObjects.Container, y: number, panelWidth: number): number {
  const panelLeft = CANVAS_W / 2 - panelWidth / 2;
  const columns = listDetailColumns(panelLeft, 'Farewell');
  const columnsTop = y;

  const ids = onSale(scene, ULTIMATE_MOVE_IDS);
  const openId = ids.includes(scene.curieMovePreview ?? '') ? (scene.curieMovePreview as string) : ids[0];
  const classes = hostableClasses(scene);
  const previewClass = classes.includes(scene.curieClassPreview as MoveClass)
    ? (scene.curieClassPreview as MoveClass)
    : getTunedMoveClass(scene.game.registry, openId);

  let leftY = columnsTop;
  ids.forEach((id, i) => {
    const open = id === openId;
    leftY = renderTreeHeading(scene, container, columns, leftY + (i === 0 ? 0 : 4), moveShapeName(id), open, () => {
      scene.curieMovePreview = id;
      scene.curieClassPreview = null;
      scene.curieClassPage = PAGE_OF_SELECTED;
      destroyPanel(scene);
      showSklodowskaCuriePanel(scene);
    });
    if (!open) return;
    // The class the move fights with in this form, which is phonon when the
    // tuned class is one the form cannot host. A move not bought yet carries
    // nothing, so none of its rows is marked.
    const current = scene.getUnlockedMoves().includes(id) ? getTunedMoveClass(scene.game.registry, id) : undefined;
    const listResult = renderListColumn({
      scene,
      container,
      x: columns.leftX + TREE_ENTRY_INDENT,
      y: leftY,
      width: columns.leftColW - TREE_ENTRY_INDENT,
      columns,
      items: classes,
      idFor: (cls) => cls,
      labelFor: (cls) => (cls === current ? say('{particle} (current)', { particle: quasiparticleLabel(cls) }) : quasiparticleLabel(cls)),
      signFor: (cls) => cls,
      selectedId: previewClass,
      page: scene.curieClassPage,
      reserveBelow: (ids.length - 1 - i) * treeHeadingHeight(scene),
      onPageChange: (page) => {
        scene.curieClassPage = page;
        destroyPanel(scene);
        showSklodowskaCuriePanel(scene);
      },
      onSelect: (cls) => {
        scene.curieClassPreview = cls;
        destroyPanel(scene);
        showSklodowskaCuriePanel(scene);
      },
    });
    scene.curieClassPage = listResult.page;
    leftY = listResult.bottom;
  });

  const pane = scene.add.container(0, 0);
  container.add(pane);
  const rightBottom = drawPane(scene, pane, (less) => renderUltimateColumn(scene, pane, openId, previewClass, columns, columnsTop, TUNED_MOVE_STAGE_H - less));
  const columnsBottom = renderWayOut(scene, container, columns, leftY, rightBottom, () => scene.closeDialogue());
  insertColumnDivider(scene, container, columns.dividerX, columnsTop, columnsBottom);
  return columnsBottom + 6;
}

// What one quasiparticle of an Ultimate costs.
const classCost = (moveId: string) => MOVES[moveId].cost ?? ULTIMATE_CLASS_UNLOCK_COST;

const STATUS_CAP = 1.15;

function renderUltimateColumn(
  scene: GuardianPanelHost,
  container: Phaser.GameObjects.Container,
  id: string,
  previewClass: MoveClass,
  columns: ListDetailColumns,
  y: number,
  stageH: number
): number {
  const { rightColCenterX: centerX, rightColW: colW } = columns;
  // The stage and its caption follow the row picked in the column beside
  // them (previewClass), not the move's saved tuning, the same way Landau's
  // pane does: the meteor falls in the previewed class's colour, captioned
  // for it, before that class is unlocked or carried.
  const nameOf = (cls: MoveClass) => moveDisplayName(scene.game.registry, id, cls);
  const level = getMoveLevel(scene.game.registry, id);
  let ny = renderMoveDetailHeader(
    scene,
    container,
    nameOf(previewClass),
    previewClass,
    ULTIMATE_SHAPES[id],
    centerX,
    y,
    colW,
    level,
    undefined,
    stageH
  );
  ny = renderFactLine(scene, container, powerFact(scene.game.registry, id), centerX, ny, colW) + 4;

  const isUnlocked = scene.getUnlockedMoves().includes(id);
  const cost = classCost(id);
  // A move whose class was never picked is carrying phonon (data/materials.ts's
  // tunedClassOf), as Superposition Mode's granted Ultimates are at first.
  const assigned = tunedClassOf(scene.game.registry, id);
  const activeClass = getTunedMoveClass(scene.game.registry, id);
  const reverted = isUnlocked && activeClass !== assigned;
  const superposition = isGranted(scene, id);
  const unlockedForMove = superposition
    ? hostableClasses(scene)
    : ((scene.game.registry.get('ultimateClassesUnlocked') as Partial<Record<string, MoveClass[]>>) ?? {})[id] ?? [];
  const isOwned = (cls: MoveClass) => unlockedForMove.includes(cls);
  const classUnlocked = isOwned(previewClass);
  const tokens = (scene.game.registry.get('qumatessence') as number) || 0;

  const statusOf = (cls: MoveClass) =>
    !isUnlocked
      ? say('Not yet unlocked. {particle} costs {cost} qumatessence.', { particle: quasiparticleLabel(cls), cost })
      : cls === assigned
      ? say('Already carrying {particle}.', { particle: quasiparticleLabel(cls) })
      : reverted && cls === activeClass
      ? say('It carries {fallback} for now, since your crystal cannot host {particle}.', {
          particle: quasiparticleLabel(assigned),
          fallback: quasiparticleLabel(activeClass),
        })
      : isOwned(cls)
      ? say('{particle} is already yours. Carrying it again is free.', { particle: quasiparticleLabel(cls) })
      : say('{particle} costs {cost} qumatessence to unlock.', { particle: quasiparticleLabel(cls), cost });

  // Nothing to sell either where the move has reverted to the previewed class:
  // it already fights with it for free, so an unlock would buy nothing.
  const labelOf = (cls: MoveClass) =>
    isUnlocked && (cls === assigned || (reverted && cls === activeClass && !isOwned(cls))) ? undefined : say(isOwned(cls) ? 'Carry {particle}' : 'Unlock {particle}', { particle: quasiparticleLabel(cls) });
  standStill(
    scene,
    container,
    columns,
    y + TUNED_MOVE_STAGE_H,
    () =>
      hostableClasses(scene).map((cls) => ({
        lines: [nameLine(scene, nameOf(cls)), noteLine(scene, powerFact(scene.game.registry, id), 4)],
        status: statusOf(cls),
        label: labelOf(cls),
      })),
    { statusCap: STATUS_CAP }
  );
  const label = labelOf(previewClass);

  return renderStatusAndConfirm({
    scene,
    container,
    columns,
    y: ny,
    status: statusOf(previewClass),
    statusCap: STATUS_CAP,
    confirm: label ? { label, onClick: () => pickUltimateClass(scene, id, previewClass), dimmed: !classUnlocked && tokens < cost } : undefined,
  });
}

// Whether the mode has given this Ultimate with every quasiparticle. Superposition Mode
// gives the ones of the original game, and one that is sold in the Ultraquantum edition
// alone (`cost`) is earned there as in Story Mode.
const isGranted = (scene: GuardianPanelHost, moveId: string) => scene.isSuperpositionMode() && (!MOVES[moveId].cost || isUltraposition());

// Unlocks (first time) or retunes (already unlocked) `moveId` to `cls` in a
// single click -- see this file's own top comment for the exact pricing
// rules. In Superposition Mode every hostable class reads and behaves as
// already unlocked (matches OverworldScene.applySuperpositionLeveling's
// blanket-grant treatment of every other guardian's gated content): retuning
// either Ultimate move to any hostable quasiparticle is free, with no
// qumatessence deducted and no dependence on `ultimateClassesUnlocked`
// actually holding the class.
function pickUltimateClass(scene: GuardianPanelHost, moveId: string, cls: MoveClass) {
  const superposition = isGranted(scene, moveId);
  const allUnlocked = (scene.game.registry.get('ultimateClassesUnlocked') as Partial<Record<string, MoveClass[]>>) ?? {};
  const forThisMove = allUnlocked[moveId] ?? [];
  const assigned = (scene.game.registry.get('moveClassTuning') as Partial<Record<string, MoveClass>>) ?? {};
  if (superposition || forThisMove.includes(cls)) {
    scene.game.registry.set('moveClassTuning', { ...assigned, [moveId]: cls });
  } else {
    const tokensNow = (scene.game.registry.get('qumatessence') as number) || 0;
    const cost = classCost(moveId);
    if (tokensNow < cost) return;
    scene.qumatessence -= cost;
    scene.game.registry.set('qumatessence', scene.qumatessence);
    setQumatessence(scene.tokenText, scene.qumatessence);
    scene.game.registry.set('ultimateClassesUnlocked', { ...allUnlocked, [moveId]: [...forThisMove, cls] });
    scene.game.registry.set('moveClassTuning', { ...assigned, [moveId]: cls });
    const unlockedMoves = scene.getUnlockedMoves();
    if (!unlockedMoves.includes(moveId)) {
      scene.game.registry.set('unlockedMoves', [...unlockedMoves, moveId]);
    }
  }
  persistFromRegistry(scene.game.registry);
  destroyPanel(scene);
  showSklodowskaCuriePanel(scene);
}
