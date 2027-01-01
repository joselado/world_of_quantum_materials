import { say } from '../../i18n';
import { setQumatessence } from '../../ui/qumatessence';
import { addPanelFrame } from '../../ui/waveFrame';
import { MENU_BORDER } from '../../ui/theme';
import type Phaser from 'phaser';
import type { GuardianPanelHost } from '../OverworldScene';
import { renderGuardianHeader } from './guardianHeader';
import { guardianQuoteFor } from '../../data/guardianQuotes';
import { storyLength } from '../../data/settings';
import { makeLandauAvatar } from '../../art/landau';
import { ANALYTIC_SHAPES } from '../../art/attackEffects';
import { CANVAS_W } from '../../art/perspective';
import { MOVES, ANALYTIC_MOVE_IDS, ANALYTIC_MOVE_COST, moveDisplayName, moveShapeName, getTunedMoveClass, tunedClassOf, getMoveLevel, quasiparticleLabel } from '../../data/materials';
import type { MoveClass } from '../../data/types';
import { hostableClasses, onSale } from './tunableMoveShop';
import {
  LIST_DETAIL_PANEL_W,
  PAGE_OF_SELECTED,
  listDetailColumns,
  renderListColumn,
  renderListColumnFooter,
  powerFact,
  renderFactLine,
  renderMoveDetailHeader,
  renderStatusAndConfirm,
  renderTreeHeading,
  treeHeadingHeight,
  insertColumnDivider,
  destroyPanel,
  TREE_ENTRY_INDENT,
  TUNED_MOVE_STAGE_H,
} from './listDetail';
import { persistFromRegistry } from '../../data/save';

// Landau stands at world 4's middle tile (WORLD_GUARDIANS) and sells his
// two quiz-gated Analytic moves (data/materials.ts's ANALYTIC_MOVE_IDS, a
// lance move and an eruption move, displayed everywhere the player actually
// swings one as "<quasiparticle> Lance"/"<quasiparticle> Eruption" via
// moveDisplayName, which also folds in Feynman's own Double/Triple/Infinite
// level prefix) -- kept out of Noether's own shop (SHOP_MOVE_IDS excludes
// them, see materials.ts's comment) so Landau is their one source.
//
// The two headings in this panel's own left column are the exception: they
// read the bare shape word, "Lance" and "Eruption" (moveShapeName), because
// the quasiparticle is exactly what the picker nested under the open heading
// is for -- see moveShapeName's own comment.
//
// Ordinary list+detail layout (LIST_DETAIL_PANEL_W, scenes/panels/
// listDetail.ts), the same shape every other guardian who sells something is
// read through: his two moves are two rows in the left column, and whichever
// is selected fills one full-width detail pane. Two rows and one pane cost
// far less height than two half-width panes side by side did, which is the
// whole reason this panel is shaped like its neighbours -- with a
// full-height animation stage plus a quasiparticle list under it, half a
// panel was never enough width for either. The pane (renderAnalyticColumn)
// opens with that move's own real battle-effect animation on a loop
// (renderMoveDetailHeader), overriding the plain per-class silhouette via
// ANALYTIC_SHAPES (each Analytic move is 'beam' or 'eruption') the same way
// BattleScene itself does, coloured and captioned by the quasiparticle row
// the player has picked in the column beside it (previewClass: the picked
// row, or the move's current tuning, getTunedMoveClass, until one is picked
// -- a not-yet-tuned move falls back to its own default 'phonon', the same
// fallback the real fight uses), and escalated to the player's real Feynman
// level for that move (getMoveLevel) so a leveled move's preview shows the
// same multi-trigger cascade a real cast plays. Below that, a cost/status
// line naming the previewed class and the one button that spends anything:
// for a still-unbought move it buys and tunes to that class in one step
// (buyLandauMove); for an already-bought move it retunes for free among any
// hostable class (retuneLandauMove), the currently-tuned row in the column
// marked "(current)". Every click re-renders the whole panel (this file's
// own established full-rebuild-per-click convention, same as every other
// guardian panel); the pane's preview chain (art/moveEffectPreview.ts)
// restarts from the first frame when the rebuild changes what it shows --
// the other move opened, another quasiparticle row picked, so the beam or
// the eruption plays in its new colour at once -- and keeps its play in
// flight when the rebuild changed nothing on the stage (a purchase, or a
// retune to the class already previewed).
export function showLandauPanel(scene: GuardianPanelHost) {
  scene.dialogueActive = true;
  // Deliberately does NOT call stopMoveEffectPreview() here -- the pane's
  // own renderMoveDetailHeader call below always runs, and the chain itself
  // decides whether that is a restart or a continuation (art/
  // moveEffectPreview.ts); a stop first would restart it on every click.

  const panelWidth = LIST_DETAIL_PANEL_W;
  const top = 20;
  const container = scene.add.container(0, 0).setDepth(100);
  scene.dialogueContainer = container;

  let y = top;

  // The header fits the quote to the portrait band itself
  // (panels/guardianHeader.ts): a full-height animation stage plus a
  // quasiparticle list under it is the tallest detail pane any guardian has,
  // and that fit is what keeps the list's own rows on the canvas at the
  // largest text-size preset.
  y = renderGuardianHeader(scene, container, {
    y,
    panelWidth,
    avatar: makeLandauAvatar,
    quote: guardianQuoteFor('landau', storyLength(scene.game.registry)),
  });

  // Farewell rides inside the left column beneath its rows
  // (renderListColumnFooter, called from renderAnalyticColumns), not in a full-width row
  // under both columns -- the left column is the shorter of the two, so a
  // footer inside it costs the panel no height at all.
  y = renderAnalyticColumns(scene, container, y, panelWidth);
  y += 8;

  const panelHeight = y - top;
  const panel = addPanelFrame(scene, CANVAS_W / 2, top + panelHeight / 2, panelWidth, panelHeight, MENU_BORDER);
  container.addAt(panel, 0);
}

// The left column is two levels: each of his two moves is a heading, and the
// open one's own hostable quasiparticles are its entries. Picking a
// quasiparticle row only *previews* it; the pane's own button is what spends
// anything, the same preview-then-confirm flow every other list+detail panel
// uses (STYLE.md's "List+detail panels").
function renderAnalyticColumns(scene: GuardianPanelHost, container: Phaser.GameObjects.Container, y: number, panelWidth: number): number {
  const panelLeft = CANVAS_W / 2 - panelWidth / 2;
  const columns = listDetailColumns(panelLeft);
  const columnsTop = y;

  const ids = onSale(scene, ANALYTIC_MOVE_IDS);
  const openId = ids.includes(scene.landauMovePreview ?? '') ? (scene.landauMovePreview as string) : ids[0];
  const classes = hostableClasses(scene);
  const previewClass = classes.includes(scene.landauClassPreview as MoveClass)
    ? (scene.landauClassPreview as MoveClass)
    : getTunedMoveClass(scene.game.registry, openId);

  let leftY = columnsTop;
  ids.forEach((id, i) => {
    const open = id === openId;
    leftY = renderTreeHeading(scene, container, columns, leftY + (i === 0 ? 0 : 4), moveShapeName(id), open, () => {
      scene.landauMovePreview = id;
      scene.landauClassPreview = null;
      scene.landauClassPage = PAGE_OF_SELECTED;
      destroyPanel(scene);
      showLandauPanel(scene);
    });
    if (!open) return;
    // The class the move fights with is phonon until its picker is opened
    // (data/materials.ts's tunedClassOf). A move not bought yet carries
    // nothing, so none of its rows is marked.
    const assigned = scene.getUnlockedMoves().includes(id) ? tunedClassOf(scene.game.registry, id) : undefined;
    const listResult = renderListColumn({
      scene,
      container,
      x: columns.leftX + TREE_ENTRY_INDENT,
      y: leftY,
      width: columns.leftColW - TREE_ENTRY_INDENT,
      items: classes,
      idFor: (cls) => cls,
      labelFor: (cls) => (cls === assigned ? say('{particle} (current)', { particle: quasiparticleLabel(cls) }) : quasiparticleLabel(cls)),
      signFor: (cls) => cls,
      selectedId: previewClass,
      page: scene.landauClassPage,
      reserveBelow: (ids.length - 1 - i) * treeHeadingHeight(scene),
      onPageChange: (page) => {
        scene.landauClassPage = page;
        destroyPanel(scene);
        showLandauPanel(scene);
      },
      onSelect: (cls) => {
        scene.landauClassPreview = cls;
        destroyPanel(scene);
        showLandauPanel(scene);
      },
    });
    scene.landauClassPage = listResult.page;
    leftY = listResult.bottom;
  });

  const rightBottom = renderAnalyticColumn(scene, container, openId, previewClass, columns.rightColCenterX, columnsTop, columns.rightColW);
  const leftBottom = renderListColumnFooter(scene, container, columns, leftY + 10, 'Farewell', () => scene.closeDialogue());
  const columnsBottom = Math.max(leftBottom, rightBottom);
  insertColumnDivider(scene, container, columns.dividerX, columnsTop, columnsBottom);
  return columnsBottom + 6;
}

function renderAnalyticColumn(
  scene: GuardianPanelHost,
  container: Phaser.GameObjects.Container,
  id: string,
  previewClass: MoveClass,
  centerX: number,
  y: number,
  colW: number
): number {
  // The stage and its caption follow the row picked in the column beside
  // them (previewClass), not the move's saved tuning: picking Magnon shows a
  // magnon-coloured lance captioned "Magnon Lance" at once, before anything
  // is bought or retuned, which is what a preview-then-confirm pane is for.
  // The status line below still reads the saved tuning (activeClass).
  const displayName = moveDisplayName(scene.game.registry, id, previewClass);
  const activeClass = getTunedMoveClass(scene.game.registry, id);
  const level = getMoveLevel(scene.game.registry, id);
  // The stage runs at the taller TUNED_MOVE_STAGE_H rather than the ordinary
  // detail-pane block: this panel's height is set by its left column, so the
  // room is already reserved (listDetail.ts).
  let ny = renderMoveDetailHeader(
    scene,
    container,
    displayName,
    previewClass,
    ANALYTIC_SHAPES[id],
    centerX,
    y,
    colW,
    level,
    undefined,
    TUNED_MOVE_STAGE_H
  );
  ny = renderFactLine(scene, container, powerFact(scene.game.registry, id), centerX, ny, colW) + 4;

  const unlocked = scene.getUnlockedMoves();
  const isLearned = unlocked.includes(id);
  const cost = MOVES[id].cost ?? ANALYTIC_MOVE_COST;
  const tokens = (scene.game.registry.get('qumatessence') as number) || 0;
  // Never undefined: a move whose picker was never opened is carrying phonon,
  // which is what the fight has always played it as (data/materials.ts's
  // tunedClassOf), so the panel says so rather than offering an "untuned"
  // state the battle side does not have.
  const assigned = tunedClassOf(scene.game.registry, id);

  const statusLabel = !isLearned
    ? say('Costs {cost} qumatessence to learn, carried by {particle}.', { cost, particle: quasiparticleLabel(previewClass) })
    : previewClass === assigned
    ? say('Already tuned to {particle}.', { particle: quasiparticleLabel(assigned) })
    : activeClass === assigned
    ? say('Tuned to {particle}. Retuning is free.', { particle: quasiparticleLabel(assigned) })
    : say('It carries {fallback} for now, since your crystal cannot host {particle}.', {
        particle: quasiparticleLabel(assigned),
        fallback: quasiparticleLabel(activeClass),
      });

  const commit =
    isLearned && previewClass === assigned
      ? undefined
      : {
          // Named for the class being bought, not the move's current tuning
          // (always phonon before it is learned): the click buys it tuned to
          // previewClass.
          label: isLearned
            ? say('Tune to {particle}', { particle: quasiparticleLabel(previewClass) })
            : say('Learn {name}', { name: `${quasiparticleLabel(previewClass)} ${moveShapeName(id)}` }),
          onClick: () => (isLearned ? retuneLandauMove(scene, id, previewClass) : buyLandauMove(scene, id, cost, previewClass)),
          dimmed: !isLearned && tokens < cost,
        };

  return renderStatusAndConfirm({
    scene,
    container,
    centerX,
    y: ny,
    colW,
    status: statusLabel,
    statusCap: 1.15,
    confirm: commit,
  });
}

function buyLandauMove(scene: GuardianPanelHost, id: string, cost: number, chosenClass: MoveClass) {
  if ((scene.game.registry.get('qumatessence') as number) < cost) return;
  const assigned = (scene.game.registry.get('moveClassTuning') as Partial<Record<string, MoveClass>>) ?? {};
  scene.qumatessence -= cost;
  scene.game.registry.set('qumatessence', scene.qumatessence);
  setQumatessence(scene.tokenText, scene.qumatessence);
  scene.game.registry.set('unlockedMoves', [...scene.getUnlockedMoves(), id]);
  scene.game.registry.set('moveClassTuning', { ...assigned, [id]: chosenClass });
  persistFromRegistry(scene.game.registry);
  destroyPanel(scene);
  showLandauPanel(scene);
}

function retuneLandauMove(scene: GuardianPanelHost, id: string, chosenClass: MoveClass) {
  const assigned = (scene.game.registry.get('moveClassTuning') as Partial<Record<string, MoveClass>>) ?? {};
  scene.game.registry.set('moveClassTuning', { ...assigned, [id]: chosenClass });
  persistFromRegistry(scene.game.registry);
  destroyPanel(scene);
  showLandauPanel(scene);
}
