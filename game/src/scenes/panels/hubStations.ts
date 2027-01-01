import Phaser from 'phaser';
import { LANGUAGES, byShownName, chooseLanguage, composed, language, say, sayCount, tr } from '../../i18n';
import { changeScene } from '../../ui/sceneChange';
import { addPanelFrame } from '../../ui/waveFrame';
import type { HubScene } from '../HubScene';
import { CANVAS_W } from '../../art/perspective';
import { fontPx, fontScale, fitProseToBudget, measureOnly, pagesOfSentences } from '../../ui/text';
import { besideTheRows, keepsKeyLight } from '../../ui/keyLight';
import { armPressGrace, inPressGrace } from '../../ui/pressGrace';
import { fingerHeight, forFinger, notePx } from '../../ui/touch';
import { fullscreenOffered, isFullscreen, toggleFullscreen } from '../../ui/fullscreen';
import { MENU_BORDER, GOLD_ACCENT_HEX, REFERENCE_BLUE_GREY_HEX, STORY_LAVENDER_HEX, TUTORIAL_CYAN_HEX, ON_CHOSEN, PLATE_CHOSEN, PLATE_IDLE } from '../../ui/theme';
import { visibleTutorialPages } from '../../data/tutorial';
import { storyLogIndex, type StoryLogRow } from '../../data/storyLog';
import { edition } from '../../data/edition';
import { makeTutorialPicture } from '../../art/tutorialPictures';
import { makeStoryPlate, STORY_PLATE_W, STORY_PLATE_H } from '../../art/storyPlates';
import { cloudDescription } from './cloudDescription';
import {
  LIST_DETAIL_PANEL_W,
  DETAIL_STAGE_H,
  PANE_FLOOR,
  addPageTurns,
  aroundWayOut,
  besideWayOut,
  carriedMoveRowLabel,
  listDetailColumns,
  listRowHeight,
  nameLine,
  noteLine,
  renderListColumn,
  insertColumnDivider,
  renderWayOut,
  standStill,
  toCorner,
  wayOutRoom,
  moveFact,
  renderFactLine,
  renderMoveDetailHeader,
  renderSelfBuffMoveDetailHeader,
  renderPassiveDetailHeader,
  destroyPanel,
  drawPreviewStage,
} from './listDetail';
import { ANALYTIC_SHAPES, ULTIMATE_SHAPES } from '../../art/attackEffects';
import { stopMoveEffectPreview } from '../../art/moveEffectPreview';
import { killTweensDeep, makeCrystal } from '../../art/crystals';
import { makeSlotPips, slotMeterStates, slotPipRadius, slotPipsWidth } from '../../art/slotIcons';
import type { SlotPipState } from '../../art/slotIcons';
import { moveClassLoreFor } from '../../data/moveLore';
import {
  PASSIVES,
  PASSIVE_MAX_SLOTS,
  PASSIVE_OWNERS,
  PASSIVE_OWNER_LABELS,
  BUILT_IN_PASSIVES,
  activePassiveIds,
  builtInPassiveIds,
  passiveName,
  passiveSlotCount,
  passiveSlotsUsed,
} from '../../data/passives';
import {
  DENSITY_PRESETS,
  DEFAULT_ENCOUNTER_DENSITY,
  FONT_SCALE_PRESETS,
  defaultFontScale,
  MUSIC_STYLE_PRESETS,
  MUSIC_VOLUME_PRESETS,
  SFX_VOLUME_PRESETS,
  DEFAULT_VOLUME,
  DEFAULT_MUSIC_STYLE,
  DIFFICULTY_TIER_PRESETS,
  DEFAULT_DIFFICULTY_TIER,
  WORLD_SIZE_PRESETS,
  DEFAULT_WORLD_SIZE,
  TOUCH_CONTROLS_PRESETS,
  DEFAULT_TOUCH_CONTROLS,
  SETTINGS_CATEGORIES,
  ON_OFF_PRESETS,
  tutorialTipsEnabled,
  storyScreensEnabled,
  storyLength,
  STORY_LENGTH_PRESETS,
  isHandheldDevice,
  isTouchDevice,
} from '../../data/settings';
import type { WorldSizeId, TouchControlsMode, SettingsCategoryId } from '../../data/settings';
import { MAX_STAT, STAT_LABELS } from '../../data/balance';
import { persistFromRegistry } from '../../data/save';
import { music } from '../../audio/music';
import { playPickupSfx } from '../../audio/sfx';
import {
  getBattleMoves,
  moveDisplayName,
  getPlayerStats,
  getPlayerMaterial,
  materialDisplayName,
  getMoveLevel,
  getTunedMoveClass,
  MOVES,
  ANALYTIC_MOVE_IDS,
  ULTIMATE_MOVE_IDS,
} from '../../data/materials';
import {
  makeMovesMotif,
  makeStatsMotif,
  makeAbilitiesMotif,
  makeTutorialMotif,
  makeStoryMotif,
  makeSettingsMotif,
  makeTitleScreenMotif,
} from '../../art/labMotifs';
import { makePrimary } from '../../ui/plates';
import { showBalanceOver } from './scrim';

// Every panel below (and HubScene's own Qumatex) shares this gold for its
// fixed "panel name" heading. Tutorial's own page heading is content-specific
// (a different topic's title every time, not a fixed panel name) and keeps
// its own cyan stroke instead.
export const LAB_TITLE_COLOR = GOLD_ACCENT_HEX;

// How far a Lab panel's frame stands above its title. The frame reaches up for
// it and the content stays where it is, so the space costs the panel's text
// and lists no height at the Large text size.
export const LAB_TITLE_PAD = 8;

// Every Lab panel's text/button content lays out centered within its own
// panel width, margined in from both edges. A panel's themed motif
// (art/labMotifs.ts) isn't drawn inside the panel -- it sits in that
// station's own button on the Lab's console instead (HubScene.addStation),
// so the panel gets its full width for content rather than sharing it with a
// left-side icon column.
const CONTENT_MARGIN = 30;

export interface LabPanelColumns {
  contentCenterX: number;
  contentWrapW: number;
}

export function labPanelColumns(panelWidth: number): LabPanelColumns {
  return { contentCenterX: CANVAS_W / 2, contentWrapW: panelWidth - CONTENT_MARGIN * 2 };
}

// The seven stations the Lab (HubScene, World 0) offers alongside Qumatex and
// the door onward -- Moves, Stats, Abilities, Tutorial, Story, Settings, Title
// Screen. Each
// function here is what a station's `onClick` calls directly; every one is a
// pure function of registry/save state (player stats/moves/passives/
// settings), not of anything tied to being mid-world, so none of it needs to
// live on OverworldScene -- these only ever run from the Lab. Takes `scene:
// HubScene` as the first param, same shape every scenes/panels/<guardian>.ts
// file takes `scene: OverworldScene`, since HubScene is now this module's
// only caller.
// Every move the player could actually pick in a fight right now
// (data/materials.ts's getBattleMoves: unlocked, hostable by the current form
// or its dopant, and for Kondo's screenings only the one currently made
// active), in the order the panel reads them: the ordinary attacks by power,
// then Landau's tunable Analytic pair, then whichever cloud Kondo's is
// holding, then Skłodowska-Curie's Ultimates last. Power ascending inside each
// group, so reading down the column is reading up the escalation, and the
// three groups that carry a guardian's own machinery sit past the plain
// strikes rather than interleaved with them by raw number.
function browsableBattleMoves(scene: HubScene): string[] {
  const rank = (id: string): number => {
    if (ULTIMATE_MOVE_IDS.includes(id)) return 3;
    if (MOVES[id].class === 'screening') return 2;
    if (ANALYTIC_MOVE_IDS.includes(id)) return 1;
    return 0;
  };
  return [...getBattleMoves(scene.game.registry)].sort(
    (a, b) => rank(a) - rank(b) || MOVES[a].power - MOVES[b].power || byShownName(MOVES[a].name, MOVES[b].name)
  );
}

// The Moves station: what the player is currently carrying, browsed one move
// at a time. Same list+detail layout (scenes/panels/listDetail.ts, STYLE.md's
// "List+detail panels") every guardian who deals in moves is read through, so
// a move looks the same in the Lab as it does in the shop it came from, and
// the same layout the Tutorial and Story stations beside it use.
//
// The pane opens with that move's own real battle-effect animation looping on
// a stage (renderMoveDetailHeader), at the tier the move is actually carried
// at (getMoveLevel), so a leveled move demonstrates the same cascade a real
// cast plays rather than a plain single strike. Kondo's screening cloud is the
// one that is not thrown at anybody: it is raised on the caster, so it shows
// over the player's own crystal instead (renderSelfBuffMoveDetailHeader), the
// same way Kondo's own panel shows it. A tunable move (Landau's Analytic pair,
// Skłodowska-Curie's Ultimates) is drawn in whichever quasiparticle it is
// currently tuned to and keeps its own lance/eruption/meteor/nova silhouette
// (ANALYTIC_SHAPES/ULTIMATE_SHAPES), the same override BattleScene itself
// passes.
//
// Under the animation: what the move carries and how hard it lands, then what
// that quasiparticle *is* in physics (data/moveLore.ts's moveClassLoreFor,
// keyed by the class the move currently carries, at the Text Length row's
// length). A screening cloud says what
// the cloud does for the player first, since that is the move's own effect
// text, and the physics of screening under it.
//
// A row click is a scoped update, not a panel rebuild (CODEMAP's "scoped
// update" convention): the title and list rows stay, `setSelectedId` restyles
// the highlighted row, and only `detailBlock`/`chromeBlock` re-render. A page
// flip still rebuilds, since that changes which rows the list shows.
//
// In the Ultraquantum edition a move stands here in the form it has in a fight, normal or
// ultraquantum, with the switch between the two under its name (ultraquantum/moveForms.ts).
export function showMovesPanel(scene: HubScene) {
  destroyPanel(scene);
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
  const title = scene.add
    .text(CANVAS_W / 2, y, 'Your Moves', { fontSize: fontPx(scene, 15), color: LAB_TITLE_COLOR, fontStyle: 'bold' })
    .setOrigin(0.5, 0);
  container.add(title);
  y += title.height + 6;

  // Read once per panel build and closed over, so nothing can shift the rows
  // out from under a click.
  const ids = browsableBattleMoves(scene);
  const extended = edition();
  const quantum = (id: string) => extended?.quantumMove(scene, id) ?? null;
  const levelOf = (id: string) => quantum(id)?.level ?? getMoveLevel(scene.game.registry, id);
  const titleOf = (id: string) => quantum(id)?.title ?? moveDisplayName(scene.game.registry, id);
  const factOf = (id: string) =>
    quantum(id)?.fact ?? (MOVES[id].class === 'screening' ? cloudDescription(id, levelOf(id)) : moveFact(scene.game.registry, id, getTunedMoveClass(scene.game.registry, id)));
  // A handheld has room for the Brief text of a cloud only: the detailed one stands under
  // the longest facts of all and would shrink below what an eye reads there.
  const loreOf = (id: string) =>
    moveClassLoreFor(getTunedMoveClass(scene.game.registry, id), MOVES[id].class === 'screening' && isHandheldDevice() ? 'brief' : storyLength(scene.game.registry));

  const hint = scene.add
    .text(CANVAS_W / 2, y, extended && ids.some(quantum) ? extended.FORM_HINT : 'Pick a move to watch it and read what it carries.', {
      fontSize: fontPx(scene, 11),
      color: REFERENCE_BLUE_GREY_HEX,
    })
    .setOrigin(0.5, 0);
  container.add(hint);
  y += hint.height + 10;

  const panelLeft = CANVAS_W / 2 - panelWidth / 2;
  const columns = listDetailColumns(panelLeft);
  const columnsTop = y;

  let selected = ids.includes(scene.movesSelectedId ?? '') ? (scene.movesSelectedId as string) : ids[0] ?? null;

  const listResult = renderListColumn({
    scene,
    container,
    x: columns.leftX,
    y: columnsTop,
    width: columns.leftColW,
    columns,
    items: ids,
    idFor: (id) => id,
    labelFor: (id) => quantum(id)?.label ?? carriedMoveRowLabel(scene, id),
    signFor: (id) => getTunedMoveClass(scene.game.registry, id),
    selectedId: selected,
    page: scene.movesPage,
    emptyText: 'Your current form can carry no move at all.',
    onPageChange: (page) => {
      scene.movesPage = page;
      destroyPanel(scene);
      showMovesPanel(scene);
    },
    onSelect: (id) => {
      scene.movesSelectedId = id;
      selected = id;
      listResult.setSelectedId(id);
      renderDetail();
    },
  });
  scene.movesPage = listResult.page;

  const detailBlock = scene.add.container(0, 0);
  container.add(detailBlock);

  const renderDetail = () => {
    // The self-buff pane draws a real crystal, whose own sparkle tweens
    // outlive a plain removeAll (listDetail.ts's destroyPanel comment).
    killTweensDeep(scene, detailBlock);
    detailBlock.removeAll(true);
    chromeBlock.removeAll(true);

    let rightY = columnsTop;
    if (selected === null) {
      // Nothing to demonstrate, so stop the loop outright rather than leaving
      // the previous move's effect playing on a stage that is gone.
      stopMoveEffectPreview();
    } else {
      const move = MOVES[selected];
      const moveClass = getTunedMoveClass(scene.game.registry, selected);
      const uq = quantum(selected);
      const level = levelOf(selected);
      const displayName = titleOf(selected);

      rightY =
        move.class === 'screening'
          ? renderSelfBuffMoveDetailHeader(
              scene,
              detailBlock,
              getPlayerMaterial(scene.game.registry),
              displayName,
              move.class,
              columns.rightColCenterX,
              rightY,
              columns.rightColW,
              level
            )
          : renderMoveDetailHeader(
              scene,
              detailBlock,
              displayName,
              moveClass,
              ANALYTIC_SHAPES[selected] ?? ULTIMATE_SHAPES[selected],
              columns.rightColCenterX,
              rightY,
              columns.rightColW,
              level,
              undefined,
              undefined,
              uq?.play(detailBlock)
            );
      const underName = rightY;
      if (extended) rightY = extended.addFormRow(scene, detailBlock, selected, columns.rightColCenterX, rightY, columns.rightColW, () => showMovesPanel(scene));
      const formH = rightY - underName;

      rightY = renderFactLine(scene, detailBlock, factOf(selected), columns.rightColCenterX, rightY, columns.rightColW) + 8;

      const lorePx = Math.round(12 * fontScale(scene));
      standStill(
        scene,
        chromeBlock,
        columns,
        columnsTop + DETAIL_STAGE_H + formH,
        () => ids.map((id) => ({ lines: [nameLine(scene, titleOf(id)), noteLine(scene, factOf(id), 8), { text: loreOf(id), px: lorePx, gap: 0, leading: 4 }] }))
      );
      // Shrink-only fitting: a long blurb at the largest text-size preset has to be made to
      // fit the panel. Its last lines stand beside Close.
      const { centred, height } = besideWayOut(scene, chromeBlock, columns);
      const loreText = scene.add
        .text(columns.rightColCenterX, rightY, '', {
          fontSize: `${lorePx}px`,
          color: '#cfd8ff',
          align: 'center',
          wordWrap: { callback: aroundWayOut(columns, { room: centred, height }) },
          lineSpacing: 4,
        })
        .setOrigin(0.5, 0);
      detailBlock.add(loreText);
      fitProseToBudget(loreText, [loreOf(selected)], PANE_FLOOR - rightY);
      rightY += loreText.height;
    }

    const columnsBottom = renderWayOut(scene, chromeBlock, columns, listResult.bottom, rightY, () => scene.closeDialogue());
    insertColumnDivider(scene, chromeBlock, columns.dividerX, columnsTop, columnsBottom);

    const panelTop = top - LAB_TITLE_PAD;
    const panelHeight = columnsBottom + 14 - panelTop;
    const panel = addPanelFrame(scene, CANVAS_W / 2, panelTop + panelHeight / 2, panelWidth, panelHeight, MENU_BORDER);
    chromeBlock.addAt(panel, 0);
  };
  renderDetail();
}

// Its page of essences belongs to the Ultraquantum edition.
export function showStatsPanel(scene: HubScene, essences = false) {
  const { registry } = scene.game;
  const stats = getPlayerStats(registry);
  const material = getPlayerMaterial(registry);
  // The fourth one belongs to the Ultraquantum edition (null before Noether sells it).
  const coherence = edition()?.coherenceOnSale(registry) ?? null;
  const maxed = [stats.quantumness, stats.velocity, stats.correlation, coherence ?? MAX_STAT].every((value) => value >= MAX_STAT);
  scene.dialogueContainer?.destroy(true);

  const panelWidth = 600;
  const top = 30;
  const container = scene.add.container(0, 0).setDepth(100);
  scene.dialogueContainer = container;
  showBalanceOver(container);
  const left = CANVAS_W / 2 - panelWidth / 2 + CONTENT_MARGIN;
  const right = CANVAS_W / 2 + panelWidth / 2 - CONTENT_MARGIN;

  let y = top;
  const title = scene.add
    .text(CANVAS_W / 2, y, 'Your Stats', { fontSize: fontPx(scene, 15), color: LAB_TITLE_COLOR, fontStyle: 'bold' })
    .setOrigin(0.5, 0);
  container.add(title);
  y += title.height + 14;
  const extended = edition();
  if (extended) {
    const page = (label: string, of: boolean) => ({ label, on: essences === of, press: () => showStatsPanel(scene, of) });
    const bottom = y + fingerHeight(Math.round(parseFloat(fontPx(scene, 13)) * 1.2) + 10);
    extended.addPageButtons(scene, container, [page('Attributes', false), page('Essences', true)], bottom, { center: CANVAS_W / 2, width: right - left });
    y = bottom + 12;
  }
  const close = () => {
    const closeBtn = toCorner(scene.addDialogueButtonAt(container, 0, y, 'Close', () => scene.closeDialogue()), panelWidth);
    y += closeBtn.height + 14;
    const panelTop = top - LAB_TITLE_PAD;
    const panelHeight = y - panelTop;
    container.addAt(addPanelFrame(scene, CANVAS_W / 2, panelTop + panelHeight / 2, panelWidth, panelHeight, MENU_BORDER), 0);
  };
  if (extended && essences) {
    const below = 16 + 14 + fingerHeight(Math.round(parseFloat(fontPx(scene, 13)) * 1.2) + 20) + 16;
    y = extended.addEssencePage(scene, container, left, right, y, below) + 16;
    return close();
  }

  const rule = scene.add.graphics();
  container.add(rule);
  // One row of the table: what it is, how much of it, and what that does.
  const row = (name: string, value: string, note: string, icon?: (x: number, cy: number) => void) => {
    const label = scene.add.text(left + (icon ? 30 : 0), y, name, { fontSize: fontPx(scene, 13), color: '#ffffff', fontStyle: 'bold' });
    const cy = y + label.height / 2;
    const amount = scene.add
      .text(note ? left + panelWidth * 0.36 : right, cy, value, { fontSize: fontPx(scene, 14), color: GOLD_ACCENT_HEX, fontStyle: 'bold' })
      .setOrigin(1, 0.5);
    container.add([label, amount]);
    // A long value, the name of a hybrid, is set smaller beside its label.
    const room = right - (label.x + label.width) - 12;
    if (!note) for (let px = parseFloat(fontPx(scene, 14)); amount.width > room && px > 9; ) amount.setFontSize(`${(px -= 1)}px`);
    if (note) {
      const what = scene.add
        .text(right, cy, note, { fontSize: fontPx(scene, 11), color: REFERENCE_BLUE_GREY_HEX })
        .setOrigin(1, 0.5);
      container.add(what);
    }
    icon?.(left + 11, cy);
    y += label.height + 9;
    rule.lineStyle(1, 0x4a4a70, 0.85);
    rule.lineBetween(left, y - 5, right, y - 5);
    y += 4;
  };
  row(STAT_LABELS.quantumness, String(stats.quantumness), 'more damage dealt');
  row(STAT_LABELS.velocity, String(stats.velocity), 'first to act each round');
  row(STAT_LABELS.correlation, String(stats.correlation), 'less damage taken');
  if (coherence !== null) row('Coherence', String(coherence), 'larger UQ meter');
  row('Current form', materialDisplayName(material), '', (x, cy) => {
    const crystal = makeCrystal(scene, 15, material.color, material.variant, { seed: material.name, hybrid: material.hybridParents });
    edition()?.addFormRings(scene, crystal, registry, 13);
    container.add(crystal.setPosition(x, cy));
  });

  y += 6;
  const hint = scene.add
    .text(CANVAS_W / 2, y, maxed ? (coherence === null ? 'All three are at their maximum.' : 'All four are at their maximum.') : 'Noether raises them for qumatessence.', {
      fontSize: fontPx(scene, 11),
      color: '#cfd8ff',
      align: 'center',
      wordWrap: { width: right - left },
    })
    .setOrigin(0.5, 0);
  container.add(hint);
  y += hint.height + 16;

  close();
}

// The Abilities station: every passive the player's crystal runs right now
// (data/passives.ts, DESIGN.md §5), browsed one at a time in the same
// list+detail layout (scenes/panels/listDetail.ts, STYLE.md's "List+detail
// panels") the Moves station beside it uses. The rows are the built-in ones
// the current form carries by what it is (a hybrid's Hybrid Aura) first,
// then each owner's active passives in the order they were equipped; every
// owner's row carries one filled diamond per slot that passive takes
// (art/slotIcons.ts), and under the rows sits each owner's slot meter --
// used slots filled, owned free ones open, unbought ones locked. The pane opens with the ability's own look on a stage
// (renderPassiveDetailHeader): the player's crystal on its shadow wearing
// that passive's halo (art/passiveHalos.ts, the halo BattleScene draws under
// it in battle), or, for Hybrid Aura, just the hybrid crystal, whose own glow
// is that aura's whole visual. Under it: the slots it takes, its
// description, and where it is switched.
//
// A row click is a scoped update, the same as the Moves station's: only
// `detailBlock`/`chromeBlock` re-render; a page flip rebuilds.
export function showAbilitiesPanel(scene: HubScene) {
  destroyPanel(scene);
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
  const title = scene.add
    .text(CANVAS_W / 2, y, 'Your Abilities', { fontSize: fontPx(scene, 15), color: LAB_TITLE_COLOR, fontStyle: 'bold' })
    .setOrigin(0.5, 0);
  container.add(title);
  y += title.height + 6;

  // Read once per panel build and closed over, so nothing can shift the rows
  // out from under a click. `?.`-style filtering drops a stale id left in an
  // old save by a since-renamed passive.
  const registry = scene.game.registry;
  const material = getPlayerMaterial(registry);
  const builtInIds = builtInPassiveIds(material);
  const owners = PASSIVE_OWNERS.map((owner) => ({
    owner,
    activeIds: activePassiveIds(registry, owner).filter((id) => PASSIVES[id]),
    slots: passiveSlotCount(registry, owner),
  }));
  // The aura of the Ultraquantum edition comes first, while the player wears it.
  const aura = edition()?.wearsAura(registry) ? edition()!.AURA : null;
  const ids = [...(aura ? [aura.id] : []), ...builtInIds, ...owners.flatMap((o) => o.activeIds)];
  // What the pane says about one of them.
  const wordsOf = (id: string) => {
    const passive = PASSIVES[id];
    const worn = id === aura?.id ? aura : null;
    return {
      name: worn?.name ?? passiveName(id) ?? id,
      slot: passive ? sayCount(passive.slots, 'Takes {n} slot', 'Takes {n} slots') : worn?.slot ?? 'Built into your form, takes no slot.',
      description: worn?.description ?? passive?.description ?? BUILT_IN_PASSIVES[id]?.description ?? '',
      where: passive
        ? say('Switch which ones are active by revisiting {guardian}.', { guardian: PASSIVE_OWNER_LABELS[passive.owner] })
        : worn?.where ?? 'Carried for as long as you wear this form.',
    };
  };
  // With no ability in effect the station still has to be true for a player who
  // has learned one and set it aside, or has no slot for it.
  const learnedAny = ((registry.get('passivesUnlocked') as string[]) ?? []).length > 0;

  const hint = scene.add
    .text(CANVAS_W / 2, y, ids.length > 0 ? 'Pick an ability to see it and read what it does.' : 'Franklin teaches abilities and makes them active.', {
      fontSize: fontPx(scene, 11),
      color: REFERENCE_BLUE_GREY_HEX,
    })
    .setOrigin(0.5, 0);
  container.add(hint);
  y += hint.height + 10;

  const panelLeft = CANVAS_W / 2 - panelWidth / 2;
  const columns = listDetailColumns(panelLeft);
  const columnsTop = y;

  let selected = ids.includes(scene.abilitiesSelectedId ?? '') ? (scene.abilitiesSelectedId as string) : ids[0] ?? null;

  const pipR = slotPipRadius(fontScale(scene));
  const meterPx = `${notePx(scene, 11, 1.3)}px`;
  const meterSample = scene.add.text(-1000, -1000, 'Slots', { fontSize: meterPx });
  const meterH = Math.max(meterSample.height, 2 * pipR) + 4;
  meterSample.destroy();
  const metersH = owners.length * (meterH + 2);

  const listResult = renderListColumn({
    scene,
    container,
    x: columns.leftX,
    y: columnsTop,
    width: columns.leftColW,
    columns,
    items: ids,
    idFor: (id) => id,
    labelFor: (id) => (id === aura?.id ? aura.name : passiveName(id) ?? id),
    selectedId: selected,
    page: scene.abilitiesPage,
    emptyText: learnedAny ? 'None active.' : 'No abilities yet.',
    onPageChange: (page) => {
      scene.abilitiesPage = page;
      destroyPanel(scene);
      showAbilitiesPanel(scene);
    },
    onSelect: (id) => {
      scene.abilitiesSelectedId = id;
      selected = id;
      listResult.setSelectedId(id);
      renderDetail();
    },
    reserveBelow: metersH + 6,
    badgeFor: (id) => {
      const n = PASSIVES[id]?.slots ?? 0;
      if (n === 0) return null;
      return {
        width: slotPipsWidth(n, pipR),
        build: (cx, cy) => makeSlotPips(scene, Array(n).fill('filled'), pipR).setPosition(cx, cy),
      };
    },
  });
  scene.abilitiesPage = listResult.page;

  const detailBlock = scene.add.container(0, 0);
  container.add(detailBlock);

  // A text with a group of slot diamonds beside it, the pair centered on
  // `centerX` as one: each owner's meter under the list, and the selected
  // passive's own "Takes" row in the pane. Returns the row's bottom.
  const addPipRow = (
    target: Phaser.GameObjects.Container,
    centerX: number,
    atY: number,
    text: string,
    states: SlotPipState[],
    pipsFirst: boolean,
    style: Phaser.Types.GameObjects.Text.TextStyle
  ): number => {
    const label = scene.add.text(0, 0, text, style).setOrigin(0, 0.5);
    const pipsW = slotPipsWidth(states.length, pipR);
    const gap = states.length > 0 ? 8 : 0;
    const left = centerX - (pipsW + gap + label.width) / 2;
    const rowH = Math.max(label.height, 2 * pipR) + 4;
    const cy = atY + rowH / 2;
    const pipsX = pipsFirst ? left + pipsW / 2 : left + label.width + gap + pipsW / 2;
    label.setPosition(pipsFirst ? left + pipsW + gap : left, cy);
    target.add(label);
    if (states.length > 0) target.add(makeSlotPips(scene, states, pipR).setPosition(pipsX, cy));
    return atY + rowH;
  };

  const renderDetail = () => {
    // The pane draws a real crystal and a halo whose own tweens outlive a
    // plain removeAll (listDetail.ts's destroyPanel comment).
    killTweensDeep(scene, detailBlock);
    detailBlock.removeAll(true);
    chromeBlock.removeAll(true);

    let rightY = columnsTop;
    if (selected !== null) {
      const passive = PASSIVES[selected];
      const worn = selected === aura?.id ? aura : null;
      const { name, slot, description, where } = wordsOf(selected);
      standStill(
        scene,
        chromeBlock,
        columns,
        columnsTop + DETAIL_STAGE_H,
        () => ids.map(wordsOf).map((words) => ({
          lines: [nameLine(scene, words.name), noteLine(scene, words.slot, 8), noteLine(scene, words.description, 8), { text: words.where, px: notePx(scene, 10, 1.2), gap: 0 }],
        }))
      );
      rightY = renderPassiveDetailHeader(
        scene,
        detailBlock,
        material,
        name,
        passive ? [selected] : [],
        1,
        columns.rightColCenterX,
        rightY,
        columns.rightColW,
        worn ? (crystal, size, room) => edition()!.addAura(scene, crystal, material.color, size, room) : undefined
      );

      if (passive) {
        rightY = addPipRow(
          detailBlock,
          columns.rightColCenterX,
          rightY,
          slot,
          Array(passive.slots).fill('filled'),
          false,
          { fontSize: `${notePx(scene, 11, 1.2)}px`, color: GOLD_ACCENT_HEX }
        );
      } else {
        const builtInLine = scene.add
          .text(columns.rightColCenterX, rightY, slot, {
            fontSize: `${notePx(scene, 11, 1.2)}px`,
            color: GOLD_ACCENT_HEX,
            align: 'center',
            wordWrap: { width: columns.rightColW },
          })
          .setOrigin(0.5, 0);
        detailBlock.add(builtInLine);
        rightY += builtInLine.height + 4;
      }
      rightY += 4;

      const descText = scene.add
        .text(columns.rightColCenterX, rightY, description, {
          fontSize: `${notePx(scene, 11, 1.2)}px`,
          color: '#cfd8ff',
          align: 'center',
          wordWrap: { width: columns.rightColW },
        })
        .setOrigin(0.5, 0);
      detailBlock.add(descText);
      rightY += descText.height + 8;

      const whereText = scene.add
        .text(
          columns.rightColCenterX,
          rightY,
          where,
          {
            fontSize: `${notePx(scene, 10, 1.2)}px`,
            color: REFERENCE_BLUE_GREY_HEX,
            align: 'center',
            wordWrap: { width: columns.rightColW },
          }
        )
        .setOrigin(0.5, 0);
      detailBlock.add(whereText);
      rightY += whereText.height;
    }

    // Each owner's slot meter, under the rows.
    let meterY = listResult.bottom + 6;
    for (const { owner, activeIds, slots } of owners) {
      meterY = addPipRow(
        chromeBlock,
        columns.leftX + columns.leftColW / 2,
        meterY,
        say('{guardian} slots', { guardian: PASSIVE_OWNER_LABELS[owner] }),
        slotMeterStates(passiveSlotsUsed(activeIds), slots, PASSIVE_MAX_SLOTS),
        false,
        { fontSize: meterPx, color: REFERENCE_BLUE_GREY_HEX }
      );
      meterY += 2;
    }

    const columnsBottom = renderWayOut(scene, chromeBlock, columns, meterY, rightY, () => scene.closeDialogue());
    insertColumnDivider(scene, chromeBlock, columns.dividerX, columnsTop, columnsBottom);

    const panelTop = top - LAB_TITLE_PAD;
    const panelHeight = columnsBottom + 14 - panelTop;
    const panel = addPanelFrame(scene, CANVAS_W / 2, panelTop + panelHeight / 2, panelWidth, panelHeight, MENU_BORDER);
    chromeBlock.addAt(panel, 0);
  };
  renderDetail();
}

// The title of a page of the Tutorial and the Story station, always one line: one too long
// for the column at the player's text size is set smaller until it fits, and the line keeps
// the height it has at full size either way. So every page leaves its picture and its text
// exactly the same room, whatever its name. Returns that height.
const LEAST_TITLE_PX = 10;
function addOneLineTitle(scene: Phaser.Scene, into: Phaser.GameObjects.Container, columns: ReturnType<typeof listDetailColumns>, y: number, title: string, px: number): number {
  const text = scene.add.text(columns.rightColCenterX, y, title, { fontSize: `${px}px`, color: '#ffffff', fontStyle: 'bold', align: 'center' }).setOrigin(0.5, 0);
  into.add(text);
  const lineH = text.height;
  while (text.width > columns.rightColW && px > LEAST_TITLE_PX) text.setFontSize(`${--px}px`);
  text.setY(y + Math.round((lineH - text.height) / 2));
  return lineH;
}

// What the picture of a Tutorial page takes of the column, with the gap under it, and how
// far the picture keeps from the frame of its stage.
const TUTORIAL_PICTURE_H = 104;
const TUTORIAL_PICTURE_GAP = 4;
const TUTORIAL_PICTURE_INSET = 5;

// List+detail layout (scenes/panels/listDetail.ts, STYLE.md's "List+detail
// panels") over data/tutorial.ts's `visibleTutorialPages` -- the topics this
// save has reached, in the order the game reveals them (Story Mode; every
// topic in Superposition Mode) -- the same shape a guardian's own browsed
// panel uses, with a picture of its subject over each topic's text: the left column
// names each topic (its own `listLabel` if it has one, its `title`
// otherwise), paginated once the set outgrows one page; the right column
// shows the selected topic's full title, its picture and its body. The list is read once per
// panel build and closed over, so a topic discovered while this panel is
// open can't shift the rows out from under a click.
// Selecting a row is a scoped update (CODEMAP's "scoped
// update" convention), not a panel rebuild: `renderListColumn`'s own
// `setSelectedId` restyles the row in place and only `detailBlock`/
// `chromeBlock` re-render. A page flip still tears the panel down via
// `destroyPanel` and rebuilds, since that changes which rows the list
// itself shows -- the same split every other list+detail panel in the game
// uses. Identifies a topic by its own index into that visible list
// (stringified for `idFor`/`selectedId`) rather than by title, since two
// topics could in principle share a shortened `listLabel`.
export function showTutorialTopics(scene: HubScene) {
  destroyPanel(scene);
  scene.dialogueActive = true;

  const panelWidth = LIST_DETAIL_PANEL_W;
  const top = 20;
  const container = scene.add.container(0, 0).setDepth(100);
  scene.dialogueContainer = container;

  // Added first so everything below (divider, footer, panel background)
  // renders beneath every row/button added to `container` afterward -- same
  // ordering every guardian's own list+detail panel uses.
  const chromeBlock = scene.add.container(0, 0);
  container.add(chromeBlock);

  // The panel's title, its hint and the topic itself are capped at the 1.5x preset, the
  // cap of the story screens and the tips in play, so that a topic takes few pages. The
  // list rows keep the player's full size.
  const proseScale = Math.min(fontScale(scene), 1.5);
  let y = top;
  const title = scene.add
    .text(CANVAS_W / 2, y, 'Tutorial', { fontSize: `${Math.round(15 * proseScale)}px`, color: TUTORIAL_CYAN_HEX, fontStyle: 'bold' })
    .setOrigin(0.5, 0);
  container.add(title);
  y += title.height + 6;

  // On a handheld the line's room goes to the topic's text.
  if (isHandheldDevice()) y += 4;
  else {
    const hint = scene.add
      .text(CANVAS_W / 2, y, 'Pick a topic to read it.', { fontSize: `${Math.round(11 * proseScale)}px`, color: REFERENCE_BLUE_GREY_HEX })
      .setOrigin(0.5, 0);
    container.add(hint);
    y += hint.height + 10;
  }

  const panelLeft = CANVAS_W / 2 - panelWidth / 2;
  const columns = listDetailColumns(panelLeft);
  const columnsTop = y;

  const pages = [...visibleTutorialPages(scene.game.registry), ...(edition()?.tipPages(scene.game.registry) ?? [])];
  const items = pages.map((page, index) => ({ page, id: String(index) }));
  let selected = items.some((it) => it.id === String(scene.tutorialSelectedIndex)) ? String(scene.tutorialSelectedIndex) : items[0].id;

  const listResult = renderListColumn({
    scene,
    container,
    x: columns.leftX,
    y: columnsTop,
    width: columns.leftColW,
    columns,
    items,
    idFor: (it) => it.id,
    labelFor: (it) => it.page.listLabel ?? it.page.title,
    selectedId: selected,
    page: scene.tutorialPage,
    onPageChange: (page) => {
      scene.tutorialPage = page;
      destroyPanel(scene);
      showTutorialTopics(scene);
    },
    onSelect: (it) => {
      scene.tutorialSelectedIndex = Number(it.id);
      selected = it.id;
      bodyPage = 0;
      listResult.setSelectedId(it.id);
      renderDetail();
    },
  });
  scene.tutorialPage = listResult.page;
  // Which page of the chosen topic is shown.
  let bodyPage = 0;

  const detailBlock = scene.add.container(0, 0);
  container.add(detailBlock);

  const renderDetail = () => {
    killTweensDeep(scene, detailBlock);
    detailBlock.removeAll(true);
    chromeBlock.removeAll(true);

    const page = pages[Number(selected)];
    let rightY = columnsTop;

    rightY += addOneLineTitle(scene, detailBlock, columns, rightY, page.title, Math.round(15 * proseScale)) + 10;

    // A topic is read at its own size, so a long one goes on over further pages, turned
    // by the arrows of a list, which stand beside Close at the foot of this column. Its picture (art/tutorialPictures.ts), a fixed block whatever the text size, heads the
    // topic, so it stands over the first of these pages and the others are all text.
    const bodyPx = Math.round(12 * proseScale);
    const style = { fontSize: `${bodyPx}px`, color: '#cfd8ff', align: 'center', wordWrap: { width: columns.rightColW }, lineSpacing: 5 };
    const budget = PANE_FLOOR - rightY - wayOutRoom(scene, chromeBlock, columns);
    standStill(scene, chromeBlock, columns, rightY + TUTORIAL_PICTURE_H, () => pages.map(({ body }) => ({ lines: [{ text: body, px: bodyPx, gap: 0, leading: 5 }] })));
    const probe = measureOnly(scene.add.text(0, 0, '', style)).setVisible(false);
    const body = tr(page.body);
    const bodyPages = pagesOfSentences(probe, body, budget, budget - TUTORIAL_PICTURE_H);
    probe.destroy();
    let textY = rightY;
    if (bodyPage === 0) {
      const stage = drawPreviewStage(scene, detailBlock, columns.rightColCenterX, rightY, columns.rightColW, TUTORIAL_PICTURE_H - TUTORIAL_PICTURE_GAP);
      const picture = makeTutorialPicture(scene, page.id, { w: stage.width, h: stage.height - 2 * TUTORIAL_PICTURE_INSET });
      if (picture) detailBlock.add(picture.setPosition(Math.round(stage.x + stage.width / 2), Math.round(stage.y + stage.height / 2)));
      textY += TUTORIAL_PICTURE_H;
    }
    const bodyText = scene.add.text(columns.rightColCenterX, textY, composed(bodyPages[bodyPage], page.body), style).setOrigin(0.5, 0);
    detailBlock.add(bodyText);
    if (bodyPages.length > 1) {
      // On the same spot on every page of the topic, in the middle of the row of Close.
      const { x, height } = besideWayOut(scene, chromeBlock, columns);
      const turnH = listRowHeight(scene).rowH - 4;
      rightY = PANE_FLOOR;
      columns.foot = addPageTurns(scene, detailBlock, x - columns.leftColW / 2, rightY - (height + turnH) / 2, columns.leftColW, bodyPage, bodyPages.length, (to) => {
        bodyPage = to;
        renderDetail();
      });
    } else rightY = textY + bodyText.height;

    const columnsBottom = renderWayOut(scene, chromeBlock, columns, listResult.bottom, rightY, () => scene.closeDialogue());
    insertColumnDivider(scene, chromeBlock, columns.dividerX, columnsTop, columnsBottom);

    const panelTop = top - LAB_TITLE_PAD;
    const panelHeight = columnsBottom + 14 - panelTop;
    const panel = addPanelFrame(scene, CANVAS_W / 2, panelTop + panelHeight / 2, panelWidth, panelHeight, MENU_BORDER);
    chromeBlock.addAt(panel, 0);
  };
  renderDetail();
}

// Tight enough for the longest chapter at 15px over the row of Close, also where
// that row is as high as a finger.
const STORY_BODY_LINE_SPACING = 3;
// What stands free over and under the picture of a chapter.
const STORY_PLATE_GAP = 8;

// The one size every Story station chapter is set in: the player's own text
// size, brought down until every chapter of the arc fits in `budget`, the
// height the pane has under a chapter's title and picture. Measured over the
// whole of the station's rows, reached or not, so the size is the same from the first
// chapter a save can read to the last, and cached for the pane it was measured
// for and the language it is in: nothing else changes the texts.
const storyBodyPxCache = new Map<string, number>();
function storyBodyPx(scene: Phaser.Scene, rows: StoryLogRow[], width: number, budget: number): number {
  const nominal = Math.round(12 * fontScale(scene));
  const key = `${language()}:${nominal}:${width}:${budget}:${rows.length}`;
  const cached = storyBodyPxCache.get(key);
  if (cached !== undefined) return cached;
  const probe = measureOnly(scene.add.text(0, 0, '', { fontSize: `${nominal}px`, align: 'center', wordWrap: { width }, lineSpacing: STORY_BODY_LINE_SPACING })).setVisible(false);
  let px = nominal;
  for (const body of rows.flatMap((row) => row.versions?.filter((v) => !v.list).map((v) => v.body) ?? row.entry.body)) {
    probe.setFontSize(`${px}px`);
    fitProseToBudget(probe, [body], budget);
    px = Math.min(px, parseInt(String(probe.style.fontSize), 10));
  }
  probe.destroy();
  storyBodyPxCache.set(key, px);
  return px;
}

// The Decoherence arc, re-readable in the order a playthrough delivers it
// (data/storyLog.ts's `storyLogIndex`) -- the same list+detail layout the
// Tutorial station above uses, with Qumatex's checklist masking over it: the
// whole arc is always listed, and a chapter the save hasn't reached yet keeps
// its slot and its number as a dimmed "???" row whose detail pane says only that the player
// hasn't walked that far, rather than being absent from the list or spelling
// out what is coming. The list is read once per panel build and closed over,
// so nothing can shift the rows out from under a click.
// Selecting a row is a scoped update (CODEMAP's "scoped update" convention),
// not a panel rebuild: `renderListColumn`'s own `setSelectedId` restyles the
// row in place and only `detailBlock`/`chromeBlock` re-render. A page flip
// still tears the panel down via `destroyPanel` and rebuilds, since that
// changes which rows the list itself shows. Identifies a chapter by its own
// index into storyLogIndex() (stringified for `idFor`/`selectedId`), which is
// stable: the list is the whole arc at every point in a playthrough, so a
// row never moves as chapters are reached.
export function showStoryLog(scene: HubScene) {
  destroyPanel(scene);
  scene.dialogueActive = true;

  const panelWidth = LIST_DETAIL_PANEL_W;
  const top = 20;
  const container = scene.add.container(0, 0).setDepth(100);
  scene.dialogueContainer = container;

  // Added first so everything below (divider, footer, panel background)
  // renders beneath every row/button added to `container` afterward -- same
  // ordering every guardian's own list+detail panel uses.
  const chromeBlock = scene.add.container(0, 0);
  container.add(chromeBlock);

  // The panel's own title and the chapter title are capped at the
  // 1.5x preset, the cap the story screens in play use for their prose. The
  // right column holds a fixed picture and a whole chapter, so what these
  // lines take at the 2x "Large" preset would come straight out of the
  // chapter's text and leave it smaller there than at "Normal". The list rows
  // keep the player's full size.
  const chromeScale = Math.min(fontScale(scene), 1.5);
  let y = top;
  const title = scene.add
    .text(CANVAS_W / 2, y, 'Story', { fontSize: `${Math.round(15 * chromeScale)}px`, color: STORY_LAVENDER_HEX, fontStyle: 'bold' })
    .setOrigin(0.5, 0);
  container.add(title);
  y += title.height + 6;

  // No line says to pick a chapter: its room goes to the chapter's text.
  y += 4;

  const panelLeft = CANVAS_W / 2 - panelWidth / 2;
  const columns = listDetailColumns(panelLeft);
  const columnsTop = y;

  const rows = storyLogIndex(scene.game.registry);
  const items = rows.map((row, index) => ({ row, id: String(index) }));
  let selected = items.some((it) => it.id === String(scene.storySelectedIndex)) ? String(scene.storySelectedIndex) : items[0].id;

  const listResult = renderListColumn({
    scene,
    container,
    x: columns.leftX,
    y: columnsTop,
    width: columns.leftColW,
    columns,
    items,
    idFor: (it) => it.id,
    labelFor: (it) => (it.row.empty ? '' : `${it.row.entry.number} ${it.row.reached ? it.row.entry.listLabel ?? tr(it.row.entry.title) : '???'}`),
    colorFor: (it) => (it.row.reached ? '#cfd8ff' : '#6a7396'),
    selectedId: selected,
    page: scene.storyPage,
    onPageChange: (page) => {
      scene.storyPage = page;
      destroyPanel(scene);
      showStoryLog(scene);
    },
    onSelect: (it) => {
      scene.storySelectedIndex = Number(it.id);
      selected = it.id;
      listResult.setSelectedId(it.id);
      renderDetail();
    },
  });
  scene.storyPage = listResult.page;

  const detailBlock = scene.add.container(0, 0);
  container.add(detailBlock);

  // The version of a page with tabs that is shown: the last one reached, until
  // another tab is chosen.
  let shown: { id: string; version: number } | undefined;

  const renderDetail = () => {
    killTweensDeep(scene, detailBlock);
    detailBlock.removeAll(true);
    chromeBlock.removeAll(true);

    const row = rows[Number(selected)];
    const { versions } = row;
    if (versions && shown?.id !== selected) shown = { id: selected, version: Math.max(0, versions.map((v) => v.reached).lastIndexOf(true)) };
    const version = versions?.[shown!.version];
    const entry = { ...row.entry, ...version, title: version?.title && version.reached ? version.title : row.entry.title };
    const reached = version ? version.reached : row.reached;
    if (versions && row.reached)
      edition()?.addPageTabs(scene, detailBlock, versions, shown!.version, (picked) => {
        shown = { id: selected, version: picked };
        renderDetail();
      });
    let rightY = columnsTop;

    rightY += addOneLineTitle(scene, detailBlock, columns, rightY, row.reached ? entry.title : '???', Math.round(15 * chromeScale)) + STORY_PLATE_GAP;

    // The chapter's picture (art/storyPlates/), a fixed block whatever the
    // text size, between the title and the text. A masked chapter shows none:
    // the picture would say what is on the road ahead.
    const plate = reached ? makeStoryPlate(scene, entry.plate) : undefined;
    if (plate) {
      plate.setPosition(Math.round(columns.rightColCenterX - STORY_PLATE_W / 2), Math.round(rightY));
      detailBlock.add(plate);
      rightY += STORY_PLATE_H + STORY_PLATE_GAP;
    }

    // Every chapter is set in one size: the largest at which the longest
    // chapter of the whole arc fits under a picture (`storyBodyPx`), so
    // paging through the list never changes the size of the type. The body
    // is still run through the shrink-only fit, as the guard for a chapter that outgrows its
    // room over the row of Close. An unreached chapter
    // shows one short line in place of its body -- a masked row's pane owes
    // the player the fact that there is more road, not a pane of question
    // marks (the same treatment Bloch's own table gives an unvisited world).
    const bodyBudget = PANE_FLOOR - rightY - wayOutRoom(scene, chromeBlock, columns);
    const bodyStyle = {
      fontSize: `${storyBodyPx(scene, rows, columns.rightColW, plate ? bodyBudget : bodyBudget - STORY_PLATE_H - STORY_PLATE_GAP)}px`,
      color: '#cfd8ff',
      align: 'center',
      wordWrap: { width: columns.rightColW },
      lineSpacing: STORY_BODY_LINE_SPACING,
    };
    const bodyText = scene.add.text(columns.rightColCenterX, rightY, '', bodyStyle).setOrigin(0.5, 0);
    detailBlock.add(bodyText);
    fitProseToBudget(bodyText, [reached ? entry.body : 'You have not walked this far down the road yet.'], bodyBudget);
    rightY += bodyText.height;

    const columnsBottom = renderWayOut(scene, chromeBlock, columns, listResult.bottom, rightY, () => scene.closeDialogue());
    insertColumnDivider(scene, chromeBlock, columns.dividerX, columnsTop, columnsBottom);

    const panelTop = top - LAB_TITLE_PAD;
    const panelHeight = columnsBottom + 14 - panelTop;
    const panel = addPanelFrame(scene, CANVAS_W / 2, panelTop + panelHeight / 2, panelWidth, panelHeight, MENU_BORDER);
    chromeBlock.addAt(panel, 0);
  };
  renderDetail();
}

// The Lab's preferences, laid out as a table: one row per setting, its name
// (and when a change to it lands) on the left, every value it can take on the
// right, with the current one on the chosen plate the same way a
// selected row reads in every list+detail panel (panels/listDetail.ts). A
// value is picked by clicking it directly, and the panel rebuilds in place
// around the new selection (the same click-to-rebuild pattern Noether's shop
// tabs use) -- so a setting's whole range is readable at a glance rather than
// something the player has to click through one step at a time.
//
// The table shows one category at a time (data/settings.ts's
// SETTINGS_CATEGORIES), picked from a strip of category plates between the
// title and the first row. The whole roster does not fit one screenful at the
// largest text-size preset -- a value plate is ~43px tall there, so no row is
// shorter than ~55px and one carrying a multi-line "when" runs to ~100px, once
// the title, the Close button and the margins are paid for; Story's three
// rows reach 457 of the canvas's 480 pixels. Splitting by category buys
// that room without giving up the direct-click table: a list+detail panel
// would scale further but would hide every unselected setting's current value
// behind a row, which is the one thing this panel exists to show.
//
// The thirteen settings (twelve where full screen is not offered) and what
// reads them -- Gameplay: difficulty tier (DIFFICULTY_TIER_PRESETS,
// data/balance.ts's DIFFICULTY_MULTIPLIERS applied to enemyStatsForWorld),
// wild-encounter density (DENSITY_PRESETS, read by OverworldScene.generateMap
// via encounterChance()), world size (WORLD_SIZE_PRESETS). Story: story
// screens and tutorial tips (ON_OFF_PRESETS, read by OverworldScene's
// lore/taunt/beat screens and showTutorialTip, and by HubScene.maybeShowLabTip),
// and text length (STORY_LENGTH_PRESETS, read by every `...For(length)` text
// reader data/settings.ts's StoryLength comment lists). Presentation: text size (FONT_SCALE_PRESETS, read
// live by every fontPx() call), full screen (ON_OFF_PRESETS over ui/
// fullscreen.ts's live state, the one row with no save field
// behind it), touch controls (TOUCH_CONTROLS_PRESETS, the overworld's on-screen
// walking arrows). Sound: music style (MUSIC_STYLE_PRESETS, which of the two
// soundtracks MusicEngine draws from), and the volumes of the music and of the
// effects (MUSIC_VOLUME_PRESETS and SFX_VOLUME_PRESETS, MusicEngine.setVolumes).
//
// Difficulty is the one meant to be revisited mid-playthrough rather than set
// once -- Battle/OverworldScene both read it live, so a change here lands on
// the player's very next fight, not just future maps/panels.
//
// The category strip, the name column and the "when" line under it are capped
// at the 1.5x text preset (the same cap tutorial popups use, STYLE.md), while
// the values themselves -- the part that is clicked -- keep the player's full
// chosen size.
interface SettingsOption {
  label: string;
  selected: boolean;
  onPick: () => void;
  // Fires on the pointer's release rather than its press, and only for a
  // release that follows a press on this same chip. Only the Full Screen chips
  // need it: a browser grants fullscreen only inside a user activation, and on
  // a touchscreen the press arrives as touchstart, which does not count as one
  // -- the release (touchend) does. The press has to be the chip's own because
  // a press on another chip can rebuild the panel (a Text Size pick moves
  // every row), leaving its release over whatever now sits under the finger.
  onRelease?: boolean;
}

interface SettingsRow {
  category: SettingsCategoryId;
  label: string;
  when: string;
  options: SettingsOption[];
}

const SETTINGS_NAME_COL_W = 300;
const SETTINGS_COL_GAP = 16;
const SETTINGS_OPTION_GAP = 6;
const SETTINGS_TAB_GAP = 8;

export function showSettingsPanel(scene: HubScene) {
  scene.dialogueContainer?.destroy(true);

  const panelWidth = CANVAS_W - 60;
  const top = 14;
  const container = scene.add.container(0, 0).setDepth(100);
  scene.dialogueContainer = scene.settingsPanel = container;
  // Every pick draws it anew.
  keepsKeyLight(container);

  let y = top;

  const title = scene.add
    .text(CANVAS_W / 2, y, 'Settings', { fontSize: fontPx(scene, 15), color: LAB_TITLE_COLOR, fontStyle: 'bold' })
    .setOrigin(0.5, 0);
  container.add(title);
  y += title.height + 8;

  const columns = labPanelColumns(panelWidth);
  const registry = scene.game.registry;
  const contentLeft = columns.contentCenterX - columns.contentWrapW / 2;
  const contentRight = columns.contentCenterX + columns.contentWrapW / 2;
  const optionsLeft = contentLeft + SETTINGS_NAME_COL_W + SETTINGS_COL_GAP;

  const labelScale = Math.min(fontScale(scene), 1.5);
  const namePx = `${Math.round(13 * labelScale)}px`;
  const whenPx = `${Math.round(11 * labelScale)}px`;

  // The category strip, centered above the table and separated from it by the
  // same hairline the rows use between themselves. Bold, centered and capped
  // where the value plates below are left-aligned in their own column and
  // uncapped, so the two never read as one longer row of values.
  const tabs = SETTINGS_CATEGORIES.map((category) =>
    scene.add
      .text(0, y, category.label, {
        fontSize: `${Math.round(14 * labelScale)}px`,
        color: category.id === scene.settingsCategory ? ON_CHOSEN : REFERENCE_BLUE_GREY_HEX,
        backgroundColor: category.id === scene.settingsCategory ? PLATE_CHOSEN : PLATE_IDLE,
        fontStyle: 'bold',
        padding: { x: 14, y: 6 },
      })
      .setOrigin(0, 0)
  );
  tabs.forEach(forFinger);
  const tabsWidth = tabs.reduce((sum, tab) => sum + tab.width, 0) + SETTINGS_TAB_GAP * (tabs.length - 1);
  let tabX = CANVAS_W / 2 - tabsWidth / 2;
  tabs.forEach((tab, index) => {
    tab.setPosition(tabX, y);
    tab.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
      scene.settingsCategory = SETTINGS_CATEGORIES[index].id;
      showSettingsPanel(scene);
    });
    container.add(besideTheRows(tab));
    tabX += tab.width + SETTINGS_TAB_GAP;
  });
  y += (tabs[0]?.height ?? 0) + 14;
  const stripRule = scene.add.graphics();
  stripRule.lineStyle(1, 0x4a4a70, 0.85);
  stripRule.lineBetween(contentLeft, y - 6, contentRight, y - 6);
  container.add(stripRule);

  // Every row is written the same way: pick a value, write it to the
  // registry, save, and rebuild the panel so the highlight follows. A new
  // text size lays the plates out anew under the pointer.
  const choose = (key: string, value: unknown, after?: () => void) => () => {
    if (inPressGrace()) return;
    registry.set(key, value);
    persistFromRegistry(registry);
    after?.();
    showSettingsPanel(scene);
    armPressGrace();
  };

  const density = DENSITY_PRESETS[encounterDensityIndex(registry)].value;
  const font = FONT_SCALE_PRESETS[fontScaleIndex(registry)].value;
  const style = MUSIC_STYLE_PRESETS[musicStyleIndex(registry)].value;
  const musicVolume = volumeOf(registry, 'musicVolume');
  const sfxVolume = volumeOf(registry, 'sfxVolume');
  const applyVolumes = () => music.setVolumes(volumeOf(registry, 'musicVolume'), volumeOf(registry, 'sfxVolume'));
  const tier = DIFFICULTY_TIER_PRESETS[difficultyTierIndex(registry)].value;
  const size = WORLD_SIZE_PRESETS[worldSizeIndex(registry)].value;
  const touch = TOUCH_CONTROLS_PRESETS[touchControlsIndex(registry)].value;
  // Asked of the browser, not the registry: fullscreen is the one row
  // with no save field behind it (ui/fullscreen.ts's own comment for why).
  const fullscreen = isFullscreen();

  const tips = tutorialTipsEnabled(registry);
  const storyScreens = storyScreensEnabled(registry);
  const length = storyLength(registry);

  const allRows: SettingsRow[] = [
    {
      category: 'gameplay',
      label: 'Difficulty',
      when: 'How strong the enemies are. On your next battle.',
      options: DIFFICULTY_TIER_PRESETS.map((p) => ({
        label: p.label,
        selected: p.value === tier,
        onPick: choose('difficultyTier', p.value),
      })),
    },
    {
      category: 'gameplay',
      label: 'Enemy Density',
      when: 'On the next map.',
      options: DENSITY_PRESETS.map((p) => ({
        label: p.label,
        selected: p.value === density,
        onPick: choose('encounterDensity', p.value),
      })),
    },
    {
      category: 'presentation',
      label: 'Text Size',
      when: 'Every menu and dialogue. Immediately.',
      options: FONT_SCALE_PRESETS.map((p) => ({
        label: p.label,
        selected: p.value === font,
        onPick: choose('fontScale', p.value),
      })),
    },
    // Each language under its own name. Its file can take a while, and the room is
    // drawn anew once it is there (HubScene.update). A press on the present language
    // takes back another one that is still on its way.
    {
      category: 'presentation',
      label: 'Language',
      when: 'The whole game. Immediately.',
      options: LANGUAGES.map((l) => ({
        label: l.name,
        selected: l.id === language(),
        onPick: () => {
          if (!inPressGrace()) void chooseLanguage(l.id);
        },
      })),
    },
    // On a phone or a tablet whose browser has no fullscreen to give, On says
    // how else to fill the screen. A desktop browser without it gets no row,
    // since a row whose values do nothing is worse than a row that isn't there.
    ...(fullscreenOffered()
      ? [
          {
            category: 'presentation' as const,
            label: 'Full Screen',
            when: isHandheldDevice() ? 'The game fills the screen. The button in the corner does the same. Immediately.' : 'The game fills the screen. Press F anywhere. Immediately.',
            options: ON_OFF_PRESETS.map((p) => ({
              label: p.label,
              selected: p.value === fullscreen,
              // No registry write and no rebuild here: the browser only grants
              // the request a tick later, so the panel redraws on its
              // ENTER_FULLSCREEN/LEAVE_FULLSCREEN event instead (below).
              onPick: () => {
                if (p.value !== isFullscreen()) toggleFullscreen();
              },
              onRelease: true,
            })),
          },
        ]
      : []),
    {
      category: 'gameplay',
      label: 'World Size',
      when: 'How large a world is. On the next world.',
      options: WORLD_SIZE_PRESETS.map((p) => ({
        label: p.label,
        selected: p.value === size,
        onPick: choose('worldSize', p.value),
      })),
    },
    {
      category: 'presentation',
      label: 'Touch Controls',
      // Auto says what it resolved to on this machine, so the row is never
      // just a word whose effect the player has to guess.
      when: isTouchDevice()
        ? 'Walking arrows on screen. Auto is on here. On the next world.'
        : 'Walking arrows on screen. Auto is off here. On the next world.',
      options: TOUCH_CONTROLS_PRESETS.map((p) => ({
        label: p.label,
        selected: p.value === touch,
        onPick: choose('touchControls', p.value),
      })),
    },
    {
      category: 'sound',
      label: 'Music Style',
      when: 'Immediately.',
      options: MUSIC_STYLE_PRESETS.map((p) => ({
        label: p.label,
        selected: p.value === style,
        onPick: choose('musicStyle', p.value, () => music.setStyle(p.value)),
      })),
    },
    {
      category: 'sound',
      label: 'Music Volume',
      when: 'Immediately.',
      options: MUSIC_VOLUME_PRESETS.map((p) => ({
        label: p.label,
        selected: p.value === musicVolume,
        onPick: choose('musicVolume', p.value, applyVolumes),
      })),
    },
    {
      category: 'sound',
      label: 'Effects Volume',
      when: 'Attacks, answers, buttons. Immediately.',
      options: SFX_VOLUME_PRESETS.map((p) => ({
        label: p.label,
        selected: p.value === sfxVolume,
        // An answer to the pick at the loudness picked.
        onPick: choose('sfxVolume', p.value, () => {
          applyVolumes();
          playPickupSfx();
        }),
      })),
    },
    // Both Story rows suppress a screen, never its text: an Off trigger still
    // marks itself seen on the way past, so the Lab's Story and Tutorial
    // stations fill in on the same schedule and keep what was skipped.
    {
      category: 'story',
      label: 'Story Screens',
      when: 'The lore, taunts and beats between worlds. Immediately.',
      options: ON_OFF_PRESETS.map((p) => ({
        label: p.label,
        selected: p.value === storyScreens,
        onPick: choose('storyScreensEnabled', p.value),
      })),
    },
    {
      category: 'story',
      label: 'Text Length',
      when: 'Story, tips, guardians, blurbs and moves. Brief is a third as long. Immediately.',
      options: STORY_LENGTH_PRESETS.map((p) => ({
        label: p.label,
        selected: p.value === length,
        onPick: choose('storyLength', p.value),
      })),
    },
    {
      category: 'story',
      label: 'Tutorial Tips',
      when: 'The popups explaining a feature. Immediately.',
      options: ON_OFF_PRESETS.map((p) => ({
        label: p.label,
        selected: p.value === tips,
        onPick: choose('tutorialTipsEnabled', p.value),
      })),
    },
  ];

  // One category's rows at a time; the strip above is how the player reaches
  // the rest. Declaration order within a category is the order it reads in.
  const rows = allRows.filter((row) => row.category === scene.settingsCategory);

  rows.forEach((row, index) => {
    if (index > 0) {
      const rule = scene.add.graphics();
      rule.lineStyle(1, 0x4a4a70, 0.85);
      rule.lineBetween(contentLeft, y - 6, contentRight, y - 6);
      container.add(rule);
    }

    const name = scene.add
      .text(contentLeft, y, row.label, { fontSize: namePx, color: '#ffffff', wordWrap: { width: SETTINGS_NAME_COL_W } })
      .setOrigin(0, 0);
    container.add(name);
    const when = scene.add
      .text(contentLeft, y + name.height + 2, row.when, {
        fontSize: whenPx,
        color: REFERENCE_BLUE_GREY_HEX,
        wordWrap: { width: SETTINGS_NAME_COL_W },
        lineSpacing: 2,
      })
      .setOrigin(0, 0);
    container.add(when);

    // Values run along the row and wrap to a second line if this preset's
    // text is wide enough to need it, so no value is ever pushed off the
    // panel's right edge.
    let cx = optionsLeft;
    let cy = y;
    let lineHeight = 0;
    row.options.forEach((option) => {
      const chip = scene.add
        .text(cx, cy, option.label, {
          fontSize: fontPx(scene, 13),
          color: option.selected ? ON_CHOSEN : REFERENCE_BLUE_GREY_HEX,
          backgroundColor: option.selected ? PLATE_CHOSEN : PLATE_IDLE,
          padding: { x: 10, y: 5 },
        })
        .setOrigin(0, 0);
      forFinger(chip);
      if (cx > optionsLeft && cx + chip.width > contentRight) {
        cx = optionsLeft;
        cy += lineHeight + SETTINGS_OPTION_GAP;
        lineHeight = 0;
        chip.setPosition(cx, cy);
      }
      chip.setInteractive({ useHandCursor: true });
      if (option.onRelease) {
        let pressed = false;
        chip.on('pointerdown', () => (pressed = true));
        chip.on('pointerup', () => {
          if (!pressed) return;
          pressed = false;
          option.onPick();
        });
      } else {
        chip.on('pointerdown', option.onPick);
      }
      container.add(chip);
      cx += chip.width + SETTINGS_OPTION_GAP;
      lineHeight = Math.max(lineHeight, chip.height);
    });

    y = Math.max(when.y + when.height, cy + lineHeight) + 12;
  });

  const closeBtn = toCorner(scene.addDialogueButtonAt(container, 0, y, 'Close', () => scene.closeDialogue()), panelWidth);
  y += closeBtn.height + 14;

  const panelTop = top - LAB_TITLE_PAD;
  const panelHeight = y - panelTop;
  const panel = addPanelFrame(scene, CANVAS_W / 2, panelTop + panelHeight / 2, panelWidth, panelHeight, MENU_BORDER);
  container.addAt(panel, 0);

  // The Full Screen row draws the browser's state rather than a saved value,
  // and that state moves without the panel: the request resolves a tick after
  // the click, Esc leaves fullscreen on its own, and F works while the panel
  // is open. So the redraw hangs off the browser's own events, which is what
  // keeps the gold plate on the value the player is actually in. Torn down
  // with the container, so a closed panel leaves nothing listening.
  if (fullscreenOffered()) {
    const redraw = () => {
      if (scene.dialogueContainer !== container) return;
      showSettingsPanel(scene);
    };
    scene.scale.on(Phaser.Scale.Events.ENTER_FULLSCREEN, redraw);
    scene.scale.on(Phaser.Scale.Events.LEAVE_FULLSCREEN, redraw);
    container.once('destroy', () => {
      scene.scale.off(Phaser.Scale.Events.ENTER_FULLSCREEN, redraw);
      scene.scale.off(Phaser.Scale.Events.LEAVE_FULLSCREEN, redraw);
    });
  }
}

// The way out of the game, asked before it is taken. The Lab is where a run
// sits between worlds, so it is where a player who is finished stops -- and
// the confirm step is here because this station sits in the same grid as
// Qumatex and the door, where every other click opens something rather than
// leaving.
//
// The save is written before the scene switches: TitleScene.create() reloads
// a mode's whole save slot into the registry, so anything still only in the
// registry at that moment would be dropped on the way out.
export function showTitleScreenPanel(scene: HubScene) {
  scene.dialogueContainer?.destroy(true);

  const panelWidth = 520;
  const top = 90;
  const container = scene.add.container(0, 0).setDepth(100);
  scene.dialogueContainer = container;

  let y = top + 14;

  const title = scene.add
    .text(CANVAS_W / 2, y, 'Title Screen', { fontSize: fontPx(scene, 15), color: LAB_TITLE_COLOR, fontStyle: 'bold' })
    .setOrigin(0.5, 0);
  container.add(title);
  y += title.height + 10;

  const body = scene.add
    .text(CANVAS_W / 2, y, 'Leave the Lab and return to the title screen? Your progress is saved.', {
      fontSize: fontPx(scene, 12),
      color: '#ffffff',
      align: 'center',
      wordWrap: { width: panelWidth - 60 },
      lineSpacing: 4,
    })
    .setOrigin(0.5, 0);
  container.add(body);
  y += body.height + 14;

  const goBtn = scene.addDialogueButtonAt(
    container,
    CANVAS_W / 2,
    y,
    'Return to Title Screen',
    () => {
      persistFromRegistry(scene.game.registry);
      scene.closeDialogue();
      changeScene(scene, 'Title');
    },
    300
  );
  makePrimary(goBtn);
  y += goBtn.height + 6;

  const stayBtn = toCorner(scene.addDialogueButtonAt(container, 0, y, 'Stay in the Lab', () => scene.closeDialogue(), 300), panelWidth);
  y += stayBtn.height + 14;

  const panelHeight = y - top;
  const panel = addPanelFrame(scene, CANVAS_W / 2, top + panelHeight / 2, panelWidth, panelHeight, MENU_BORDER);
  container.addAt(panel, 0);
}

function encounterDensityIndex(registry: Phaser.Data.DataManager): number {
  const value = (registry.get('encounterDensity') as number) ?? DEFAULT_ENCOUNTER_DENSITY;
  const idx = DENSITY_PRESETS.findIndex((p) => p.value === value);
  if (idx !== -1) return idx;
  return DENSITY_PRESETS.findIndex((p) => p.value === DEFAULT_ENCOUNTER_DENSITY);
}

function fontScaleIndex(registry: Phaser.Data.DataManager): number {
  const value = (registry.get('fontScale') as number) ?? defaultFontScale();
  const idx = FONT_SCALE_PRESETS.findIndex((p) => p.value === value);
  if (idx !== -1) return idx;
  return FONT_SCALE_PRESETS.findIndex((p) => p.value === defaultFontScale());
}

function musicStyleIndex(registry: Phaser.Data.DataManager): number {
  const value = (registry.get('musicStyle') as 'classic' | 'modern') ?? DEFAULT_MUSIC_STYLE;
  const idx = MUSIC_STYLE_PRESETS.findIndex((p) => p.value === value);
  if (idx !== -1) return idx;
  return MUSIC_STYLE_PRESETS.findIndex((p) => p.value === DEFAULT_MUSIC_STYLE);
}

function volumeOf(registry: Phaser.Data.DataManager, key: 'musicVolume' | 'sfxVolume'): number {
  const value = registry.get(key) as number | undefined;
  const presets = key === 'musicVolume' ? MUSIC_VOLUME_PRESETS : SFX_VOLUME_PRESETS;
  return presets.some((p) => p.value === value) ? value! : DEFAULT_VOLUME;
}

function difficultyTierIndex(registry: Phaser.Data.DataManager): number {
  const value = (registry.get('difficultyTier') as 'bsc' | 'msc' | 'phd') ?? DEFAULT_DIFFICULTY_TIER;
  const idx = DIFFICULTY_TIER_PRESETS.findIndex((p) => p.value === value);
  if (idx !== -1) return idx;
  return DIFFICULTY_TIER_PRESETS.findIndex((p) => p.value === DEFAULT_DIFFICULTY_TIER);
}

function touchControlsIndex(registry: Phaser.Data.DataManager): number {
  const value = (registry.get('touchControls') as TouchControlsMode) ?? DEFAULT_TOUCH_CONTROLS;
  const idx = TOUCH_CONTROLS_PRESETS.findIndex((p) => p.value === value);
  if (idx !== -1) return idx;
  return TOUCH_CONTROLS_PRESETS.findIndex((p) => p.value === DEFAULT_TOUCH_CONTROLS);
}

function worldSizeIndex(registry: Phaser.Data.DataManager): number {
  const value = (registry.get('worldSize') as WorldSizeId) ?? DEFAULT_WORLD_SIZE;
  const idx = WORLD_SIZE_PRESETS.findIndex((p) => p.value === value);
  if (idx !== -1) return idx;
  return WORLD_SIZE_PRESETS.findIndex((p) => p.value === DEFAULT_WORLD_SIZE);
}

function isSuperpositionMode(scene: HubScene): boolean {
  return !!scene.game.registry.get('superpositionMode');
}

// Abilities starts out absent from the Lab room entirely on a fresh save
// (HubScene.create() filters LAB_STATIONS by `visible` below) -- there's
// nothing to check until the crystal actually runs a passive: one learned
// from Franklin, or one built into the current form (a hybrid's Hybrid
// Aura, data/passives.ts's builtInPassiveIds), so a player who fuses at
// Majorana's before ever meeting Franklin still finds the aura listed.
// Re-evaluated by HubScene.buildStationGrid on every closeDialogue, which is
// what makes the station appear the moment a panel in the room (Franklin's,
// Majorana's Farewell) changes the answer. Superposition Mode (a
// testing/exploration aid, DESIGN.md §5) always treats it as visible: it
// grants every passive unconditionally the first time an Overworld scene
// runs (OverworldScene.applySuperpositionLeveling), which wouldn't cover the
// very first Lab visit of a fresh Superposition save.
function hasLearnedAnyAbility(scene: HubScene): boolean {
  return (
    isSuperpositionMode(scene) ||
    !!edition()?.wearsAura(scene.game.registry) ||
    ((scene.game.registry.get('passivesUnlocked') as string[]) ?? []).length > 0 ||
    builtInPassiveIds(getPlayerMaterial(scene.game.registry)).length > 0
  );
}

export interface LabStation {
  label: string;
  motif: (scene: Phaser.Scene, size: number) => Phaser.GameObjects.Container;
  onClick: (scene: HubScene) => void;
  visible: (scene: HubScene) => boolean;
}

// The Lab's seven reference/settings stations, each paired with its own
// `art/labMotifs.ts` icon (planted inside its button by
// HubScene.addStation, see labPanelColumns' own comment above) and a
// `visible` check -- HubScene.create() filters this list down to whichever
// stations currently pass and fills the console's cells with the result, with no gap
// for a station that isn't visible yet.
export const LAB_STATIONS: LabStation[] = [
  { label: 'Moves', motif: makeMovesMotif, onClick: showMovesPanel, visible: () => true },
  { label: 'Stats', motif: makeStatsMotif, onClick: showStatsPanel, visible: () => true },
  { label: 'Abilities', motif: makeAbilitiesMotif, onClick: showAbilitiesPanel, visible: hasLearnedAnyAbility },
  { label: 'Tutorial', motif: makeTutorialMotif, onClick: showTutorialTopics, visible: () => true },
  { label: 'Story', motif: makeStoryMotif, onClick: showStoryLog, visible: () => true },
  { label: 'Settings', motif: makeSettingsMotif, onClick: showSettingsPanel, visible: () => true },
  { label: 'Title Screen', motif: makeTitleScreenMotif, onClick: showTitleScreenPanel, visible: () => true },
];
