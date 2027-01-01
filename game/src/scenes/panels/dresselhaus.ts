import { byShownName, say } from '../../i18n';
import { setQumatessence } from '../../ui/qumatessence';
import { addPanelFrame } from '../../ui/waveFrame';
import { MENU_BORDER } from '../../ui/theme';
import { isLeaving } from '../../ui/sceneChange';
import type Phaser from 'phaser';
import type { GuardianPanelHost } from '../OverworldScene';
import { renderGuardianHeader } from './guardianHeader';
import { guardianQuoteFor } from '../../data/guardianQuotes';
import { storyLength } from '../../data/settings';
import { makeDresselhausAvatar } from '../../art/dresselhaus';
import { killTweensDeep } from '../../art/crystals';
import { CANVAS_W } from '../../art/perspective';
import { PLAYER_MATERIAL, findFormByName, allCrystals, isHybridMaterial, DRESSELHAUS_TRANSMUTE_COST } from '../../data/materials';
import { persistFromRegistry } from '../../data/save';
import {
  LIST_DETAIL_PANEL_W,
  listDetailColumns,
  renderListColumn,
  destroyPanel,
  insertColumnDivider,
  renderWayOut,
  DETAIL_STAGE_H,
  nameLine,
  standStill,
  renderDetailCrystalHeader,
  renderStatusAndConfirm,
} from './listDetail';

// Dresselhaus stands at world 3's middle tile like every other guardian (see
// spawnGuardianSprite/WORLD_GUARDIANS), triggered on reaching that row
// (maybeAutoOpenMiddleDialogue). Lets the player transmute into any
// crystal they've defeated -- the physics rationale being that a material's
// properties come from how its atoms are structured, not just which atoms
// they are, so understanding a defeated crystal's structure well enough is
// what lets the player rebuild themselves into it for a while.
// Superposition Mode replaces "defeated" with every crystal in the game
// (allCrystals()).
// Each individual crystal is its own one-time DRESSELHAUS_TRANSMUTE_COST
// qumatessence unlock (registry/save `dresselhausUnlockedCrystals`, a list
// of crystal names already paid for), not a single flat unlock for the
// whole ability: becoming a given crystal for the first time costs
// qumatessence and records that crystal as unlocked, every later
// transmutation back into it is free. Superposition Mode bypasses this
// per-crystal cost entirely (`isSuperpositionMode()`, not the persisted
// list).
// The starting crystal (PLAYER_MATERIAL) is the one form that is always on
// offer and never priced, in both modes. No wild of it exists to defeat, so
// without a place of its own here a player could leave it and never return.
// It is added to this list alone: `defeatedMaterials` and
// `dresselhausUnlockedCrystals` do not hold it.
// List+detail layout (scenes/panels/listDetail.ts, STYLE.md's "List+detail
// panels"): the left column just names candidates; clicking one only
// *previews* it in the right column (`scene.dresselhausPreview`) --
// browsing costs nothing. The right column's own "Become <name>" button is
// the one action that actually checks/spends the unlock cost and
// transmutes, so a candidate can be looked at at length before committing.
// Content laid out top-down first (running `y`), panel sized/inserted
// behind everything afterward -- same pattern as showSettingsPanel.
// A preview click is a scoped update, not a panel rebuild (CODEMAP's
// "scoped update" convention): the avatar, intro and list rows are built
// once per panel open, and clicking a row only restyles the highlighted row
// (listResult.setSelectedId) and re-renders `detailBlock`/`chromeBlock`.
// Committing (transmuteInto) still rebuilds the whole panel, since the
// player's own form -- and with it every status line -- has changed.
export function showDresselhausPanel(scene: GuardianPanelHost) {
  scene.dialogueActive = true;

  const panelWidth = LIST_DETAIL_PANEL_W;
  const top = 20;
  const container = scene.add.container(0, 0).setDepth(100);
  scene.dialogueContainer = container;

  // Added first so everything below (divider, footer, panel background)
  // renders beneath every row/button added to `container` afterward -- the
  // same "underneath" ordering insertColumnDivider's own addAt(_, 0) gives a
  // single-container panel.
  const chromeBlock = scene.add.container(0, 0);
  container.add(chromeBlock);

  const finishPanel = (yEnd: number, target: Phaser.GameObjects.Container) => {
    const panelHeight = yEnd - top;
    const panel = addPanelFrame(scene, CANVAS_W / 2, top + panelHeight / 2, panelWidth, panelHeight, MENU_BORDER);
    target.addAt(panel, 0);
  };

  let y = top;

  const superposition = scene.isSuperpositionMode();
  y = renderGuardianHeader(scene, container, {
    y,
    panelWidth,
    avatar: makeDresselhausAvatar,
    quote: guardianQuoteFor('dresselhaus', storyLength(scene.game.registry), superposition),
  });

  // Every crystal the player has defeated is on offer, listed in the order
  // they were beaten after the starting one -- studying a structure is what earns the right to
  // rebuild yourself into it, and that knowledge doesn't lapse. The list
  // column paginates, so a long roster costs nothing but pages.
  //
  // Excludes every hybrid-recipe result (isHybridMaterial) -- becoming a
  // fused state is Majorana's mechanic, not this one, even for the ones
  // that are also ordinary wild encounters.
  const candidates: { name: string }[] = superposition
    ? [PLAYER_MATERIAL, ...allCrystals().filter((m) => !isHybridMaterial(m.name))].sort((a, b) => byShownName(a.name, b.name))
    : [PLAYER_MATERIAL, ...scene.getDefeatedMaterials().filter((m) => !isHybridMaterial(m.name))];

  const panelLeft = CANVAS_W / 2 - panelWidth / 2;
  const columns = listDetailColumns(panelLeft, 'Farewell');
  const columnsTop = y;

  // Opens on the first form the player is not wearing, so on something to
  // become whenever there is one.
  const opening = candidates.find((c) => c.name !== scene.playerMaterial.name) ?? candidates[0];
  let preview = candidates.some((c) => c.name === scene.dresselhausPreview) ? (scene.dresselhausPreview as string) : opening.name;

  const listResult = renderListColumn({
    scene,
    container,
    x: columns.leftX,
    y: columnsTop,
    width: columns.leftColW,
    columns,
    items: candidates,
    idFor: (c) => c.name,
    labelFor: (c) => c.name,
    selectedId: preview,
    page: scene.dresselhausPage,
    onPageChange: (page) => {
      scene.dresselhausPage = page;
      destroyPanel(scene);
      showDresselhausPanel(scene);
    },
    onSelect: (c) => {
      scene.dresselhausPreview = c.name;
      preview = c.name;
      listResult.setSelectedId(c.name);
      renderDetail();
    },
  });
  scene.dresselhausPage = listResult.page;

  const unlockedCrystals = (scene.game.registry.get('dresselhausUnlockedCrystals') as string[]) ?? [];
  const isOwned = (name: string) => superposition || name === PLAYER_MATERIAL.name || unlockedCrystals.includes(name);
  const statusOf = (name: string) =>
    name === scene.playerMaterial.name
      ? candidates.length > 1
        ? 'This is your current form.'
        : 'Your current form. Materials you defeat join this list.'
      : name === PLAYER_MATERIAL.name
      ? 'Your starting form, always free to become.'
      : isOwned(name)
      ? 'Already unlocked, free to become.'
      : say('Costs {cost} qumatessence to unlock (one-time, free after).', { cost: DRESSELHAUS_TRANSMUTE_COST });
  const become = (name: string) => say('Become {name}', { name });
  standStill(
    scene,
    container,
    columns,
    columnsTop + DETAIL_STAGE_H,
    () => candidates.map((c) => ({ lines: [nameLine(scene, c.name)], status: statusOf(c.name), label: c.name === scene.playerMaterial.name ? undefined : become(c.name) }))
  );

  const detailBlock = scene.add.container(0, 0);
  container.add(detailBlock);

  const renderDetail = () => {
    killTweensDeep(scene, detailBlock);
    detailBlock.removeAll(true);
    chromeBlock.removeAll(true);

    const previewMaterial = findFormByName(preview);
    let rightY = columnsTop;
    if (previewMaterial) {
      rightY = renderDetailCrystalHeader(scene, detailBlock, previewMaterial, columns.rightColCenterX, rightY, columns.rightColW);

      const isUnlocked = isOwned(previewMaterial.name);
      const isCurrent = scene.playerMaterial.name === previewMaterial.name;
      const tokens = (scene.game.registry.get('qumatessence') as number) || 0;
      const affordable = isUnlocked || tokens >= DRESSELHAUS_TRANSMUTE_COST;

      rightY = renderStatusAndConfirm({
        scene,
        container: detailBlock,
        columns,
        y: rightY,
        status: statusOf(previewMaterial.name),
        confirm: isCurrent
          ? undefined
          : {
              label: become(previewMaterial.name),
              onClick: () => transmuteInto(scene, previewMaterial.name, isUnlocked, unlockedCrystals),
              dimmed: !affordable,
            },
      });
    }

    const columnsBottom = renderWayOut(scene, chromeBlock, columns, listResult.bottom, rightY, () => scene.closeDialogue());
    insertColumnDivider(scene, chromeBlock, columns.dividerX, columnsTop, columnsBottom);
    finishPanel(columnsBottom + 14, chromeBlock);
  };
  renderDetail();
}

function transmuteInto(scene: GuardianPanelHost, name: string, isUnlocked: boolean, unlockedCrystals: string[]) {
  const material = findFormByName(name);
  if (!material) return;
  if (!isUnlocked) {
    if ((scene.game.registry.get('qumatessence') as number) < DRESSELHAUS_TRANSMUTE_COST) return;
    scene.qumatessence -= DRESSELHAUS_TRANSMUTE_COST;
    scene.game.registry.set('qumatessence', scene.qumatessence);
    setQumatessence(scene.tokenText, scene.qumatessence);
    scene.game.registry.set('dresselhausUnlockedCrystals', [...unlockedCrystals, name]);
    persistFromRegistry(scene.game.registry);
  }
  scene.applyPlayerForm(material);
  // The Devouring Mirror is entered afresh with a new form.
  if (isLeaving(scene)) return;
  // The pane stays on the form just taken, also when no row was picked first.
  scene.dresselhausPreview = name;

  // Rebuild the panel in place (dialogueActive already true from the open
  // showDresselhausPanel call) so the new form's status line updates.
  destroyPanel(scene);
  showDresselhausPanel(scene);
}
