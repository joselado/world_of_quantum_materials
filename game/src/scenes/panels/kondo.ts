import { say } from '../../i18n';
import { setQumatessence } from '../../ui/qumatessence';
import { addPanelFrame } from '../../ui/waveFrame';
import type { GuardianPanelHost } from '../OverworldScene';
import { renderGuardianHeader } from './guardianHeader';
import { guardianQuoteFor } from '../../data/guardianQuotes';
import { storyLength } from '../../data/settings';
import { makeKondoAvatar } from '../../art/kondo';
import { killTweensDeep } from '../../art/crystals';
import { CANVAS_W } from '../../art/perspective';
import { armPressGrace } from '../../ui/pressGrace';
import { notePx } from '../../ui/touch';
import { MENU_BORDER, REFERENCE_BLUE_GREY_HEX } from '../../ui/theme';
import { MOVES, KONDO_MOVE_IDS, KONDO_CLOUD_BY_MOVE, KONDO_CLOUD_COST, getMoveLevel, moveDisplayName } from '../../data/materials';
import { persistFromRegistry } from '../../data/save';
import {
  LIST_DETAIL_PANEL_W,
  listDetailColumns,
  renderListColumn,
  destroyPanel,
  insertColumnDivider,
  renderWayOut,
  nameLine,
  noteLine,
  standStill,
  renderCloudDetailHeader,
  renderStatusAndConfirm,
  drawPane,
  DETAIL_STAGE_H,
} from './listDetail';
import { cloudDescription } from './cloudDescription';

// Kondo stands at world 8's middle tile (WORLD_GUARDIANS) and sells five
// self-buff moves (data/materials.ts's KONDO_MOVE_IDS -- Spin
// Screening/Charge Screening/Symmetry Cloud/Restoring Cloud/Anomalous
// Cloud, kept out of Noether's and Landau's own lists so Kondo is their one
// source), usable from any crystal form the player is currently wearing
// since a self-buff isn't gated by MOVE_COMPATIBILITY at all. The first
// three each raise a cloud that screens one quantum number, halving only
// those incoming attacks whose quasiparticle carries it (data/materials.ts's
// SCREENING_CHANNELS); Restoring Cloud mends its caster and Anomalous Cloud
// pulls its caster's chance rolls toward their best outcome. Which one to
// hold is a read of the next fight rather than a strictly-better/worse
// ranking.
//
// List+detail layout (scenes/panels/listDetail.ts, STYLE.md's "List+detail
// panels"), the same shape Noether's/Landau's/Skłodowska-Curie's own
// move-browsing steps use: the left column names all five KONDO_MOVE_IDS
// by their plain names, without Feynman's level prefix, which would fill the
// column on every row alike (listDetail.ts's carriedMoveRowLabel says why);
// the pane's heading carries the prefix. A row
// click only *previews* it (scene.kondoMovePreview), free regardless of how
// many rows are looked at. Unlike those three guardians' own moves, a Kondo
// move is a self-buff, not a travelling attack, and what tells the five apart
// is the cloud a cast leaves standing rather than the cast itself (one
// screening ring for all five) -- so the right column's own detail header
// (renderCloudDetailHeader, listDetail.ts) shows the player's own current
// crystal standing on a ground shadow wrapped in that move's persistent
// battle aura (art/screeningAuras.ts), with no cast playing. Below that: the move's own physics
// description at the tier it is carried at (cloudDescription.ts), then a cost/status line and a confirm button -- "Learn
// <name> (<cost> qumatessence)" for a still-unbought move (buying the very
// first Kondo move ever bought auto-activates it, so a purchase is never
// silently unusable), "Make <name> active" for an already-bought, inactive
// move, or a dimmed "<name> (active)" tag (no-op click) for whichever one is
// currently active (registry/save kondoActiveMove) -- only one of the five
// is ever usable in battle at a time, switched by returning to this panel,
// never a per-turn choice in the battle move menu. None of the five is
// gated by MOVE_COMPATIBILITY, so all five are always for sale until
// bought -- no empty/wrong-form state to render here.
//
// A preview click is a scoped update, not a panel rebuild (CODEMAP's
// "scoped update" convention): the avatar, intro and list rows are built
// once per panel open, and clicking a row only restyles the highlighted row
// (listResult.setSelectedId) and re-renders `detailBlock`/`chromeBlock`.
// Buying or activating still rebuilds the whole panel, since both change
// state every row's own label reads.
export function showKondoPanel(scene: GuardianPanelHost) {
  scene.dialogueActive = true;

  const panelWidth = LIST_DETAIL_PANEL_W;
  const top = 20;
  const container = scene.add.container(0, 0).setDepth(100);
  scene.dialogueContainer = container;

  // Added first so everything below (divider, footer, panel background)
  // renders beneath every row/button added to `container` afterward.
  const chromeBlock = scene.add.container(0, 0);
  container.add(chromeBlock);

  let y = top;

  y = renderGuardianHeader(scene, container, {
    y,
    panelWidth,
    avatar: makeKondoAvatar,
    quote: guardianQuoteFor('kondo', storyLength(scene.game.registry)),
  });

  const panelLeft = CANVAS_W / 2 - panelWidth / 2;
  const columns = listDetailColumns(panelLeft, 'Farewell');
  const columnsTop = y;

  let preview = KONDO_MOVE_IDS.includes(scene.kondoMovePreview ?? '') ? (scene.kondoMovePreview as string) : KONDO_MOVE_IDS[0];

  const listResult = renderListColumn({
    scene,
    container,
    x: columns.leftX,
    y: columnsTop,
    width: columns.leftColW,
    columns,
    items: KONDO_MOVE_IDS,
    idFor: (id) => id,
    labelFor: (id) => MOVES[id].name,
    signFor: (id) => MOVES[id].class,
    selectedId: preview,
    page: scene.kondoMovePage,
    onPageChange: (page) => {
      scene.kondoMovePage = page;
      destroyPanel(scene);
      showKondoPanel(scene);
    },
    onSelect: (id) => {
      scene.kondoMovePreview = id;
      preview = id;
      listResult.setSelectedId(id);
      renderDetail();
    },
  });
  scene.kondoMovePage = listResult.page;

  const unlocked = scene.getUnlockedMoves();
  const active = (scene.game.registry.get('kondoActiveMove') as string | null) ?? null;
  const cost = KONDO_CLOUD_COST;
  const nameOf = (id: string) => moveDisplayName(scene.game.registry, id);
  const aboutOf = (id: string) => cloudDescription(id, getMoveLevel(scene.game.registry, id));
  const statusOf = (id: string) =>
    !unlocked.includes(id)
      ? say('Costs {cost} qumatessence to learn.', { cost })
      : id === active
      ? say('{move} is your active cloud.', { move: nameOf(id) })
      : 'Learned, but not currently active.';
  const labelOf = (id: string) => say(!unlocked.includes(id) ? 'Learn {name}' : id === active ? '{name} (active)' : 'Make {name} active', { name: nameOf(id) });
  standStill(
    scene,
    container,
    columns,
    columnsTop + DETAIL_STAGE_H,
    () => KONDO_MOVE_IDS.map((id) => ({ lines: [nameLine(scene, nameOf(id)), noteLine(scene, aboutOf(id))], status: statusOf(id), label: labelOf(id) }))
  );

  const detailBlock = scene.add.container(0, 0);
  container.add(detailBlock);

  const drawDetail = (less: number): number => {
    const id = preview;
    const displayName = nameOf(id);
    let rightY = columnsTop;
    rightY = renderCloudDetailHeader(
      scene,
      detailBlock,
      scene.playerMaterial,
      displayName,
      KONDO_CLOUD_BY_MOVE[id],
      columns.rightColCenterX,
      rightY,
      columns.rightColW,
      DETAIL_STAGE_H - less
    );

    const descText = scene.add
      .text(columns.rightColCenterX, rightY, aboutOf(id), {
        fontSize: `${notePx(scene, 11, 1.2)}px`,
        color: REFERENCE_BLUE_GREY_HEX,
        align: 'center',
        wordWrap: { width: columns.rightColW },
      })
      .setOrigin(0.5, 0);
    detailBlock.add(descText);
    rightY += descText.height + 6;

    const isLearned = unlocked.includes(id);
    const isActive = id === active;
    const tokens = (scene.game.registry.get('qumatessence') as number) || 0;
    const affordable = isLearned || tokens >= cost;

    rightY = renderStatusAndConfirm({
      scene,
      container: detailBlock,
      columns,
      y: rightY,
      status: statusOf(id),
      confirm: {
        label: labelOf(id),
        onClick: () => {
          if (isActive) return;
          if (isLearned) activateKondoMove(scene, id);
          else buyKondoMove(scene, id, cost);
        },
        dimmed: isActive || !affordable,
      },
    });
    return rightY;
  };

  const renderDetail = () => {
    killTweensDeep(scene, detailBlock);
    detailBlock.removeAll(true);
    chromeBlock.removeAll(true);

    const rightY = drawPane(scene, detailBlock, drawDetail);
    const columnsBottom = renderWayOut(scene, chromeBlock, columns, listResult.bottom, rightY, () => scene.closeDialogue());
    insertColumnDivider(scene, chromeBlock, columns.dividerX, columnsTop, columnsBottom);
    const panelHeight = columnsBottom + 14 - top;
    const panel = addPanelFrame(scene, CANVAS_W / 2, top + panelHeight / 2, panelWidth, panelHeight, MENU_BORDER);
    chromeBlock.addAt(panel, 0);
  };
  renderDetail();
}

function buyKondoMove(scene: GuardianPanelHost, id: string, cost: number) {
  if ((scene.game.registry.get('qumatessence') as number) < cost) return;
  scene.qumatessence -= cost;
  scene.game.registry.set('qumatessence', scene.qumatessence);
  setQumatessence(scene.tokenText, scene.qumatessence);
  scene.game.registry.set('unlockedMoves', [...scene.getUnlockedMoves(), id]);
  // The very first Kondo move ever bought becomes active automatically --
  // "picked for the first time" happens right here, in this same
  // conversation with Kondo, so there's no dead-purchase state where a
  // freshly bought move shows up nowhere in battle. Buying a second or third
  // afterward doesn't -- switching between already-bought moves always
  // requires its own explicit "Make active" click.
  if (!scene.game.registry.get('kondoActiveMove')) {
    scene.game.registry.set('kondoActiveMove', id);
  }
  persistFromRegistry(scene.game.registry);
  destroyPanel(scene);
  showKondoPanel(scene);
  // "Learn" leaves "Make active" in its own place.
  armPressGrace();
}

function activateKondoMove(scene: GuardianPanelHost, id: string) {
  scene.game.registry.set('kondoActiveMove', id);
  persistFromRegistry(scene.game.registry);
  destroyPanel(scene);
  showKondoPanel(scene);
}
