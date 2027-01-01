import { byShownName, say, tr } from '../../i18n';
import { setQumatessence } from '../../ui/qumatessence';
import { addPanelFrame } from '../../ui/waveFrame';
import type { GuardianPanelHost } from '../OverworldScene';
import { renderGuardianHeader } from './guardianHeader';
import { makeMajoranaAvatar } from '../../art/majorana';
import { killTweensDeep, makeCrystal } from '../../art/crystals';
import { CANVAS_W, CANVAS_H } from '../../art/perspective';
import { fontPx, fontScale } from '../../ui/text';
import { fingerHeight, notePx } from '../../ui/touch';
import { MENU_BORDER, REFERENCE_BLUE_GREY_HEX } from '../../ui/theme';
import { isLeaving } from '../../ui/sceneChange';
import { allCrystals, combineMaterials, combinableHybridResults, MAJORANA_FUSE_COST, type HybridCombo } from '../../data/materials';
import { HYBRID_FUSION_LORE } from '../../data/materialdex';
import { guardianQuoteFor } from '../../data/guardianQuotes';
import { isHandheldDevice, storyLength } from '../../data/settings';
import { persistFromRegistry } from '../../data/save';
import { edition } from '../../data/edition';
import type { Material, MaterialType } from '../../data/types';
import {
  LIST_DETAIL_PANEL_W,
  listDetailColumns,
  renderListColumn,
  destroyPanel,
  insertColumnDivider,
  renderWayOut,
  nameLine,
  standStill,
  renderDetailCrystalHeader,
  renderStatusAndConfirm,
} from './listDetail';

// The room of the fused crystal, lower than elsewhere since its two parents stand over it.
const STAGE_H = 92;

// Majorana stands at world 5's middle tile (WORLD_GUARDIANS) and lets the
// player fuse two crystals they've already defeated into a new
// topological hybrid (data/materials.ts's combineMaterials), becoming it
// immediately via the same applyPlayerForm helper Dresselhaus's transmutation
// uses. Superposition Mode replaces "defeated" with every crystal in the
// game (allCrystals()) as the ingredient pool.
// Browsed by *result* rather than by ingredient (`combinableHybridResults`,
// data/materials.ts) -- the left column lists every hybrid the pool can
// currently reach, one row per named HYBRID_RECIPES result, since
// HYBRID_RECIPES has no two different pairs producing the same result, so
// "which pair makes this row" is unambiguous. This is a list+detail layout
// (scenes/panels/listDetail.ts, STYLE.md's "List+detail panels"): clicking a
// row only *previews* it in the right column (`scene.majoranaPreview`, now
// holding the previewed *result's* name); browsing every hybrid, however
// many times, costs nothing. The right column shows the two original
// component crystals, the resulting hybrid crystal below them
// (renderDetailCrystalHeader, the same crystal-plus-name block Dresselhaus's/
// Anderson's own detail panes use), an epic-plus-physics description of the
// fusion (`materialdex.ts`'s HYBRID_FUSION_LORE), and finally the cost/status
// line and confirm button.
// Each individual hybrid *result* is its own one-time MAJORANA_FUSE_COST
// qumatessence unlock (registry/save `majoranaUnlockedResults`, a list of
// result names already paid for), not a single flat unlock for the whole
// mechanic. The confirm button ("Fuse") is the one action that actually
// checks/spends the cost and fuses; for the hybrid the player already is, the
// pane says so and has no button. Superposition Mode bypasses this
// per-result cost entirely (`isSuperpositionMode()`, not the persisted list).
// A preview click is a scoped update, not a panel rebuild (CODEMAP's
// "scoped update" convention): the avatar, intro and list rows are built
// once per panel open, and clicking a row only restyles the highlighted row
// (listResult.setSelectedId) and re-renders `detailBlock`/`chromeBlock` --
// which matters most here, since the detail pane rebuilds three crystals
// (both parents plus the result) on every click. Fusing still rebuilds the
// whole panel, since the player's own form has changed.
// In Ultraposition Mode the hybrids that only the edition has end the list
// (src/ultraquantum/upgrades.ts's openHybrids). They have one parent, two of whose
// phases stand side by side, so their pane has no row of ingredients.
export function showMajoranaPanel(scene: GuardianPanelHost) {
  scene.dialogueActive = true;

  const panelWidth = LIST_DETAIL_PANEL_W;
  const top = 20;
  const container = scene.add.container(0, 0).setDepth(100);
  scene.dialogueContainer = container;

  // Added first so everything below (divider, footer, panel background)
  // renders beneath every row/button added to `container` afterward.
  const chromeBlock = scene.add.container(0, 0);
  container.add(chromeBlock);

  const finishPanel = (yEnd: number, target: Phaser.GameObjects.Container) => {
    const panelHeight = yEnd - top;
    const panel = addPanelFrame(scene, CANVAS_W / 2, top + panelHeight / 2, panelWidth, panelHeight, MENU_BORDER);
    target.addAt(panel, 0);
  };

  let y = top;

  // Kept short -- this panel carries more content below than any other
  // guardian panel, and the header's own wrap grows uncapped at larger
  // text-size presets the same way every guardian's intro does (STYLE.md),
  // so a short quote here is what keeps the worst-case content (a long
  // hybrid name, largest preset) inside the canvas.
  const superposition = scene.isSuperpositionMode();
  y = renderGuardianHeader(scene, container, {
    y,
    panelWidth,
    avatar: makeMajoranaAvatar,
    quote: guardianQuoteFor('majorana', storyLength(scene.game.registry), superposition),
  });

  const pool: { name: string; type: MaterialType }[] = superposition ? allCrystals() : scene.getDefeatedMaterials();
  const combos = [...combinableHybridResults(pool).sort((a, b) => byShownName(a.result.name, b.result.name)), ...(edition()?.openHybrids(scene.game.registry) ?? [])];

  if (combos.length === 0) {
    const text = scene.add
      .text(
        CANVAS_W / 2,
        y,
        "None of the materials you've defeated pair into a known hybrid recipe yet. Majorana only knows specific real pairings (e.g. Aluminum + Indium Arsenide, or two Graphenes together).",
        { fontSize: fontPx(scene, 13), color: '#ffffff', align: 'center', wordWrap: { width: 480 } }
      )
      .setOrigin(0.5, 0);
    container.add(text);
    y += text.height;
    y += 2;
    y = scene.renderFarewellFooter(container, y) + 14;
    finishPanel(y, container);
    return;
  }

  // No "which hybrid?" step label -- Dresselhaus's single-step transmute
  // list has none either, and reclaiming this row's height matters more
  // here than in his panel (see the worst-case-content note above).

  const panelLeft = CANVAS_W / 2 - panelWidth / 2;
  const columns = listDetailColumns(panelLeft, 'Farewell');
  const columnsTop = y;

  let preview = combos.some((c) => c.result.name === scene.majoranaPreview) ? (scene.majoranaPreview as string) : combos[0].result.name;

  const listResult = renderListColumn({
    scene,
    container,
    x: columns.leftX,
    y: columnsTop,
    width: columns.leftColW,
    columns,
    items: combos,
    idFor: (c) => c.result.name,
    labelFor: (c) => c.result.name,
    selectedId: preview,
    page: scene.majoranaPage,
    onPageChange: (page) => {
      scene.majoranaPage = page;
      destroyPanel(scene);
      showMajoranaPanel(scene);
    },
    onSelect: (c) => {
      scene.majoranaPreview = c.result.name;
      preview = c.result.name;
      listResult.setSelectedId(c.result.name);
      renderDetail();
    },
  });
  scene.majoranaPage = listResult.page;

  const unlockedResults = (scene.game.registry.get('majoranaUnlockedResults') as string[]) ?? [];
  const isUnlocked = (resultName: string) => superposition || unlockedResults.includes(resultName);
  const aboutOf = (combo: (typeof combos)[number]) => ('about' in combo ? combo.about : HYBRID_FUSION_LORE[combo.result.name]);
  const statusOf = (name: string) =>
    scene.playerMaterial.name === name
      ? 'This is your current form.'
      : isUnlocked(name)
      ? 'Already unlocked, free to fuse.'
      : say('Costs {cost} qumatessence to unlock (one-time, free after).', { cost: MAJORANA_FUSE_COST });

  const detailBlock = scene.add.container(0, 0);
  container.add(detailBlock);

  const renderDetail = (stageH = STAGE_H): void => {
    killTweensDeep(scene, detailBlock);
    detailBlock.removeAll(true);
    chromeBlock.removeAll(true);

    const combo = combos.find((c) => c.result.name === preview)!;
    let rightY = columnsTop;
    if ('parentA' in combo) rightY = renderParentCrystalsRow(scene, detailBlock, combo.parentA, combo.parentB, columns.rightColCenterX, rightY, columns.rightColW);
    standStill(scene, container, columns, rightY + STAGE_H, () =>
      combos.map((c) => ({ lines: [nameLine(scene, c.result.name), { text: aboutOf(c), px: notePx(scene, 11, 1.2), gap: 6, leading: 3 }], status: statusOf(c.result.name), label: 'Fuse' }))
    );
    rightY = renderDetailCrystalHeader(scene, detailBlock, combo.result, columns.rightColCenterX, rightY, columns.rightColW, { stageH });

    const tokens = (scene.game.registry.get('qumatessence') as number) || 0;
    const resultUnlocked = isUnlocked(combo.result.name);
    const isCurrent = scene.playerMaterial.name === combo.result.name;
    const affordable = resultUnlocked || tokens >= MAJORANA_FUSE_COST;

    // Description shrinks in whole-px steps (floor 9), the same technique
    // HubScene.renderMaterialdexPanel's own blurb uses -- this pane already
    // stacks two crystal renders above it, so a long entry risks pushing the
    // status line/button/footer off the bottom of the canvas. Capped the
    // same way the parent caption/status text/button are (`Math.min(
    // fontScale(scene), 1.2)`) rather than the raw scale Qumatex's own blurb
    // uses -- Qumatex has only its own blurb competing for room below the
    // fold, this pane also carries two crystal renders above it, so letting
    // the description grow uncapped at the largest text-size preset would
    // make the worst case (largest preset) shrink from an even taller
    // starting point than the default preset, backwards from what's needed.
    // reservedBelow covers everything still to come below the description
    // (status line, confirm button, footer) rather than just one button,
    // unlike Qumatex's single-button pane.
    let descPx = notePx(scene, 11, 1.2);
    const floorPx = Math.round(9 * Math.min(fontScale(scene), 1.2));
    const descText = scene.add
      .text(columns.rightColCenterX, rightY, aboutOf(combo), {
        fontSize: `${descPx}px`,
        color: '#cfd8ff',
        align: 'left',
        wordWrap: { width: columns.rightColW },
        lineSpacing: 3,
      })
      .setOrigin(0.5, 0);
    detailBlock.add(descText);
    const reservedBelow = fingerHeight(38) + 38;
    // On a handheld the text keeps its size and the crystal stands smaller.
    const over = rightY + descText.height + reservedBelow - (CANVAS_H - 10);
    if (over > 0 && isHandheldDevice() && stageH === STAGE_H) return renderDetail(STAGE_H - Math.min(over, 40));
    while (rightY + descText.height + reservedBelow > CANVAS_H - 10 && descPx > floorPx) {
      descPx -= 1;
      descText.setFontSize(`${descPx}px`);
    }
    rightY += descText.height + 6;

    // The hybrid's own name is already the large title just above (from
    // renderDetailCrystalHeader), so the button doesn't repeat it -- keeps
    // the label short enough to stay one line even at the largest
    // text-size preset, unlike Dresselhaus's/Anderson's "Become/Dope in
    // <name>" (their result is the only crystal shown, so naming it there
    // is the only place it appears).
    rightY = renderStatusAndConfirm({
      scene,
      container: detailBlock,
      columns,
      y: rightY,
      status: statusOf(combo.result.name),
      confirm: isCurrent
        ? undefined
        : {
            label: 'Fuse',
            onClick: () => {
              if ('parentA' in combo) return createHybrid(scene, combo, unlockedResults);
              combo.take();
              persistFromRegistry(scene.game.registry);
              becomeHybrid(scene, combo.result);
            },
            dimmed: !affordable,
          },
    });

    const columnsBottom = renderWayOut(scene, chromeBlock, columns, listResult.bottom, rightY, () => scene.closeDialogue());
    insertColumnDivider(scene, chromeBlock, columns.dividerX, columnsTop, columnsBottom);
    finishPanel(columnsBottom + 14, chromeBlock);
  };
  renderDetail();
}

// The two original ingredients, rendered small and side by side above the
// resulting hybrid's own (full-size) render below -- so the player can see
// what makes this hybrid without needing to recall which pair produces it.
// A same-name recipe (e.g. Graphene + Graphene) renders the same crystal
// twice with a "x2" caption rather than a redundant "X + X" one, which also
// keeps the caption short for this panel's longest self-paired name
// (Monolayer MoTe₂ (2H)).
function renderParentCrystalsRow(
  scene: GuardianPanelHost,
  container: Phaser.GameObjects.Container,
  parentA: Material,
  parentB: Material,
  centerX: number,
  y: number,
  colW: number
): number {
  const crystalSize = 14;
  const blockH = 30;
  const offset = 28;
  const cA = makeCrystal(scene, crystalSize, parentA.color, parentA.variant, { seed: parentA.name });
  cA.setPosition(centerX - offset, y + blockH / 2);
  container.add(cA);
  const cB = makeCrystal(scene, crystalSize, parentB.color, parentB.variant, { seed: parentB.name });
  cB.setPosition(centerX + offset, y + blockH / 2);
  container.add(cB);
  const plus = scene.add
    .text(centerX, y + blockH / 2, '+', { fontSize: fontPx(scene, 12), color: REFERENCE_BLUE_GREY_HEX })
    .setOrigin(0.5, 0.5);
  container.add(plus);
  let ny = y + blockH;

  // Capped the same way the description below is -- a secondary caption,
  // not worth costing this already-tight panel extra height at the largest
  // text-size preset.
  const caption = parentA.name === parentB.name ? `${tr(parentA.name)} ×2` : `${tr(parentA.name)} + ${tr(parentB.name)}`;
  const captionText = scene.add
    .text(centerX, ny, caption, {
      fontSize: `${notePx(scene, 10, 1.2)}px`,
      color: '#cfd8ff',
      align: 'center',
      wordWrap: { width: colW },
    })
    .setOrigin(0.5, 0);
  container.add(captionText);
  ny += captionText.height + 2;
  return ny;
}

function becomeHybrid(scene: GuardianPanelHost, hybrid: Material) {
  scene.applyPlayerForm(hybrid);
  // The Devouring Mirror is entered afresh with a new form.
  if (isLeaving(scene)) return;
  destroyPanel(scene);
  showMajoranaPanel(scene);
}

// `unlockedResults` is the registry snapshot read by the panel just before
// this was called -- if the result isn't unlocked yet, this is also where
// the MAJORANA_FUSE_COST purchase actually happens (Superposition Mode
// never reaches the paid branch, since the panel's own isUnlocked check
// already treats every result as unlocked there).
function createHybrid(scene: GuardianPanelHost, combo: HybridCombo, unlockedResults: string[]) {
  const hybrid = combineMaterials(combo.parentA, combo.parentB);
  if (!scene.isSuperpositionMode() && !unlockedResults.includes(hybrid.name)) {
    if ((scene.game.registry.get('qumatessence') as number) < MAJORANA_FUSE_COST) return;
    scene.qumatessence -= MAJORANA_FUSE_COST;
    scene.game.registry.set('qumatessence', scene.qumatessence);
    setQumatessence(scene.tokenText, scene.qumatessence);
    scene.game.registry.set('majoranaUnlockedResults', [...unlockedResults, hybrid.name]);
    persistFromRegistry(scene.game.registry);
  }
  becomeHybrid(scene, hybrid);
}
