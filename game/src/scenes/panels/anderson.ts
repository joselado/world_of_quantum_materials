import { byShownName, say, tr } from '../../i18n';
import { setQumatessence } from '../../ui/qumatessence';
import { addPanelFrame } from '../../ui/waveFrame';
import { MENU_BORDER } from '../../ui/theme';
import type Phaser from 'phaser';
import type { GuardianPanelHost } from '../OverworldScene';
import { renderGuardianHeader } from './guardianHeader';
import { guardianQuoteFor } from '../../data/guardianQuotes';
import { storyLength } from '../../data/settings';
import { makeAndersonAvatar } from '../../art/anderson';
import { killTweensDeep } from '../../art/crystals';
import { CANVAS_W } from '../../art/perspective';
import { fontPx } from '../../ui/text';
import { notePx } from '../../ui/touch';
import { armPressGrace, inPressGrace } from '../../ui/pressGrace';
import {
  MOVES,
  allCrystals,
  isHybridMaterial,
  findMaterialByName,
  compatibleMoves,
  hostableMoveIds,
  getPlayerMaterial,
  ANDERSON_DOPE_COST,
} from '../../data/materials';
import { persistFromRegistry } from '../../data/save';
import type { Material } from '../../data/types';
import {
  LIST_DETAIL_PANEL_W,
  listDetailColumns,
  renderListColumn,
  destroyPanel,
  insertColumnDivider,
  renderWayOut,
  nameLine,
  standStill,
  PAGE_OF_SELECTED,
  renderDetailCrystalHeader,
  renderStatusAndConfirm,
  drawPane,
  DETAIL_STAGE_H,
} from './listDetail';

// Capped tighter than the 1.2 of the other panels, for the same reason the headline of this
// panel is: the pane sits under two extra header lines of Anderson's own.
const HOST_STATUS_CAP = 1.1;

// Anderson stands at world 6's middle tile (WORLD_GUARDIANS) and lets the
// player "dope in" a crystal they've defeated (or, in Superposition Mode,
// any crystal in the game) as an impurity, learning one specific move from
// its moveset or none -- an Anderson-impurity take on the same idea
// Dresselhaus/Majorana explore differently: Dresselhaus becomes the whole
// state, Majorana fuses two states together, Anderson borrows just one
// excitation channel from a state without becoming it. Picking a host only
// records which one the player is browsing (`scene.andersonSelection`) -- it
// does *not* touch the active impurity, so looking at a candidate's moveset
// and backing out leaves whatever was doped in before untouched. The
// registry/save `andersonDopant` (persists across battles and reloads,
// replacing whatever was doped in before -- only one impurity species at a
// time) is written by dopeInSelected below, reached from learnImpurityMove,
// where the chosen move becomes a completely ordinary entry in
// `unlockedMoves` at the same moment, or from the second step's own "Dope in
// <host>" row, which teaches nothing. Either way the player's own crystal is
// redrawn with the new guest at its base (`scene.refreshPlayerCrystal`).
// MOVE_COMPATIBILITY still gates whether a move actually shows up in the
// battle move menu (getBattleMoves), but that gate checks the player's own
// current form *or* the currently doped-in impurity's type -- an impurity
// state is a real, local excitation for as long as the impurity itself stays
// doped in, and it goes away the moment a different crystal is doped in
// instead, the same way a real dopant atom's bound states vanish if you swap
// in a different dopant species. Host pool excludes any `isHybridMaterial`
// (a Majorana fusion, or one of world 10's own named recipe-result wilds) --
// doping in an impurity is meant to be one real, single-crystal excitation,
// not a channel a fusion has borrowed from elsewhere.
// The host-pick step below is a list+detail layout (scenes/panels/
// listDetail.ts, STYLE.md's "List+detail panels"): the left column just
// names candidates; clicking one only *previews* it in the right column
// (`scene.andersonHostPreview`), free to browse -- the right column's own
// "Dope in <name>" button is what actually commits to that host and
// advances to the second step (`scene.andersonSelection`), still costing
// nothing itself; the ANDERSON_DOPE_COST charge only ever happens on the
// *second* step, picking a specific move to learn (learnImpurityMove). A
// preview click there is a scoped update, not a panel rebuild (CODEMAP's
// "scoped update" convention): the avatar, intro and list rows are built
// once per panel open, and clicking a row only restyles the highlighted row
// (listResult.setSelectedId) and re-renders `detailBlock`/`chromeBlock`.
// The second step (which move to learn) is a flat paginated button list
// (renderPagedButtons, scene.andersonMovePage) -- a move has no crystal art
// of its own to preview, so it doesn't get a list+detail treatment.
// The second step offers two kinds of row. A *learn* row is a move of the
// host's own moveset the player has not learned yet. The one *dope* row
// (hostDoping below) brings the impurity in without a new move, for free,
// where it opens a channel the player lacks or the host is paid for already.
// An impurity opens every channel of its type, so a host can be worth having
// for moves the player already knows, and an impurity taken out with Remove
// can be put back. Superposition Mode grants every move id from the start, so
// there the dope row is the whole step.
// Each individual host is its own one-time ANDERSON_DOPE_COST qumatessence
// unlock (registry/save `andersonUnlockedHosts`, a list of host crystal
// names already paid for), keyed by host rather than by which move was
// learned -- once a host is unlocked, learning *any* of its moves (now or
// later) is free. The dope row neither asks for this price nor marks the
// host as paid. Superposition Mode bypasses this per-host cost entirely
// (`isSuperpositionMode()`, not the persisted list).
export function showAndersonPanel(scene: GuardianPanelHost) {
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

  const superposition = scene.isSuperpositionMode();
  y = renderGuardianHeader(scene, container, {
    y,
    panelWidth,
    avatar: makeAndersonAvatar,
    quote: guardianQuoteFor('anderson', storyLength(scene.game.registry), superposition),
  });

  // Font capped tighter than the detail-pane content below (Franklin's own
  // precedent for capping a font against overflow, STYLE.md, applied more
  // aggressively here) -- this line plus the "Dope in which crystal?" label
  // sit above the two-column area, so their size pushes columnsTop (and with
  // it the fixed-height right column below) down; an uncapped or lightly
  // capped size at the largest text-size preset was enough on its own to
  // overflow the canvas.
  const headlinePx = notePx(scene, 12, 1.05);
  const currentDopant = (scene.game.registry.get('andersonDopant') as string | null) ?? null;
  if (currentDopant) {
    const dopedText = scene.add
      .text(CANVAS_W / 2, y, say('Currently doped with {name}', { name: currentDopant }), {
        fontSize: `${headlinePx}px`,
        color: '#8fd6a0',
        align: 'center',
      })
      .setOrigin(0.5, 0);
    container.add(dopedText);
    let rowHeight = dopedText.height;
    // The remove button shares the "Currently doped with" line rather than
    // taking a row of its own: this header area is what pushes the
    // fixed-height columns below down, so a full extra row here is what
    // would overflow the canvas at the largest text-size preset. Offered
    // only on the host-pick step, the step that decides what is doped in.
    if (scene.andersonSelection === null) {
      const gap = 12;
      const removeBtn = scene.addDialogueButtonAt(
        container,
        0,
        y,
        'Remove',
        () => {
          if (!inPressGrace()) removeImpurity(scene);
        },
        200,
        `${headlinePx}px`
      );
      const rowWidth = dopedText.width + gap + removeBtn.width;
      const rowLeft = CANVAS_W / 2 - rowWidth / 2;
      dopedText.setX(rowLeft + dopedText.width / 2);
      removeBtn.setX(rowLeft + dopedText.width + gap + removeBtn.width / 2);
      dopedText.setY(y + (removeBtn.height - dopedText.height) / 2);
      rowHeight = Math.max(rowHeight, removeBtn.height);
    }
    y += rowHeight + 6;
  }

  // Doping in a hybrid (isHybridMaterial -- a Majorana fusion, or one of
  // world 10's own named recipe-result wilds) isn't offered here: an
  // impurity is meant to be one real, single-crystal excitation, not a
  // channel already borrowed from elsewhere.
  const pool: { name: string }[] = (superposition ? allCrystals() : scene.getDefeatedMaterials()).filter(
    (m) => !isHybridMaterial(m.name)
  );

  // Set true only when the "Never mind"+Farewell combined row below
  // renders, so the generic single-Farewell footer at the very end of this
  // function is skipped in that case rather than adding a second one.
  let footerRendered = false;
  if (scene.andersonSelection === null) {
    if (pool.length === 0) {
      const text = scene.add
        .text(CANVAS_W / 2, y, "You haven't defeated any original materials yet, so there is nothing to dope in.", {
          fontSize: fontPx(scene, 13),
          color: '#ffffff',
          align: 'center',
          wordWrap: { width: 480 },
        })
        .setOrigin(0.5, 0);
      container.add(text);
      y += text.height;
    } else {
      const label = scene.add
        .text(CANVAS_W / 2, y, 'Dope in which material?', {
          fontSize: `${headlinePx}px`,
          color: '#e8b27a',
          align: 'center',
        })
        .setOrigin(0.5, 0);
      container.add(label);
      y += label.height + 4;

      const sorted = pool.slice().sort((a, b) => byShownName(a.name, b.name));
      const panelLeft = CANVAS_W / 2 - panelWidth / 2;
      const columns = listDetailColumns(panelLeft, 'Farewell');
      const columnsTop = y;

      let preview = sorted.some((c) => c.name === scene.andersonHostPreview) ? (scene.andersonHostPreview as string) : sorted[0].name;

      const listResult = renderListColumn({
        scene,
        container,
        x: columns.leftX,
        y: columnsTop,
        width: columns.leftColW,
        columns,
        items: sorted,
        idFor: (m) => m.name,
        labelFor: (m) => m.name,
        selectedId: preview,
        page: scene.andersonPage,
        onPageChange: (page) => {
          scene.andersonPage = page;
          destroyPanel(scene);
          showAndersonPanel(scene);
        },
        onSelect: (m) => {
          scene.andersonHostPreview = m.name;
          preview = m.name;
          listResult.setSelectedId(m.name);
          renderDetail();
        },
      });
      scene.andersonPage = listResult.page;

      const unlockedHosts = (scene.game.registry.get('andersonUnlockedHosts') as string[]) ?? [];
      const known = scene.getUnlockedMoves();
      const statusOf = (host: Material) => {
        const hostUnlocked = superposition || unlockedHosts.includes(host.name);
        if (hostUnlocked) return 'Already unlocked, free to learn its moves.';
        // Moves of its own can have come from another guardian, and then the
        // next step sells nothing.
        if (!host.moves.every((id) => known.includes(id))) return say('Costs {cost} qumatessence to learn its moves (one-time, for all of them).', { cost: ANDERSON_DOPE_COST });
        return hostDoping(scene, host, hostUnlocked) ? 'You already know its moves, so doping it in is free.' : 'You already know its moves.';
      };
      const dopeIn = (host: Material) => say('Dope in {name}', { name: host.name });
      standStill(
        scene,
        container,
        columns,
        columnsTop + DETAIL_STAGE_H,
        () => sorted.flatMap((m) => findMaterialByName(m.name) ?? []).map((host) => ({ lines: [nameLine(scene, host.name)], status: statusOf(host), label: dopeIn(host) })),
        { statusCap: HOST_STATUS_CAP }
      );

      const detailBlock = scene.add.container(0, 0);
      container.add(detailBlock);

      const drawDetail = (less: number): number => {
        const previewMaterial = findMaterialByName(preview);
        let rightY = columnsTop;
        if (previewMaterial) {
          // The picture is what doping this impurity in would make of you:
          // your own crystal, carrying the browsed material at its base. The
          // name below it still reads the impurity's, since that is what the
          // list to the left is selecting.
          rightY = renderDetailCrystalHeader(scene, detailBlock, previewMaterial, columns.rightColCenterX, rightY, columns.rightColW, {
            drawAs: getPlayerMaterial(scene.game.registry),
            dopant: { color: previewMaterial.color, variant: previewMaterial.variant },
            stageH: DETAIL_STAGE_H - less,
          });

          rightY = renderStatusAndConfirm({
            scene,
            container: detailBlock,
            columns,
            y: rightY,
            statusCap: HOST_STATUS_CAP,
            status: statusOf(previewMaterial),
            // Picking a host to browse its moveset is always free -- only
            // learning one of its actual moves at the second step
            // (learnImpurityMove) can spend ANDERSON_DOPE_COST -- so this
            // confirm button just advances to that step, and never dims on
            // affordability the way every other guardian's buy button does.
            confirm: {
              label: dopeIn(previewMaterial),
              onClick: () => {
                scene.andersonSelection = previewMaterial.name;
                scene.andersonMovePage = 0;
                // Coming back to this step finds the same row.
                scene.andersonHostPreview = previewMaterial.name;
                destroyPanel(scene);
                showAndersonPanel(scene);
                // Its rows and its way out stand where this button does.
                armPressGrace();
              },
            },
          });
        }
        return rightY;
      };

      const renderDetail = () => {
        killTweensDeep(scene, detailBlock);
        detailBlock.removeAll(true);
        chromeBlock.removeAll(true);

        const rightY = drawPane(scene, detailBlock, drawDetail);
        const columnsBottom = renderWayOut(scene, chromeBlock, columns, listResult.bottom, rightY, () => scene.closeDialogue());
        insertColumnDivider(scene, chromeBlock, columns.dividerX, columnsTop, columnsBottom);
        finishPanel(columnsBottom + 14, chromeBlock);
      };
      renderDetail();
      return;
    }
  } else {
    const host = findMaterialByName(scene.andersonSelection);
    const unlockedHosts = (scene.game.registry.get('andersonUnlockedHosts') as string[]) ?? [];
    const hostUnlocked = superposition || unlockedHosts.includes(scene.andersonSelection);
    const known = scene.getUnlockedMoves();
    const learnable = host ? host.moves.filter((id) => !known.includes(id)) : [];
    const doping = host ? hostDoping(scene, host, hostUnlocked) : null;
    const label = scene.add
      .text(
        CANVAS_W / 2,
        y,
        learnable.length > 0 || !doping
          ? say('Learn which move from {name}?', { name: scene.andersonSelection })
          : say('Dope in {name}?', { name: scene.andersonSelection }),
        {
          fontSize: fontPx(scene, 12),
          color: '#e8b27a',
          align: 'center',
          wordWrap: { width: 480 },
        }
      )
      .setOrigin(0.5, 0);
    container.add(label);
    y += label.height + 6;

    if (learnable.length === 0 && !doping) {
      const text = scene.add
        .text(CANVAS_W / 2, y, say('You already carry every move {name} has to offer.', { name: scene.andersonSelection }), {
          fontSize: fontPx(scene, 13),
          color: '#ffffff',
          align: 'center',
          wordWrap: { width: 480 },
        })
        .setOrigin(0.5, 0);
      container.add(text);
      y += text.height + 6;
    } else {
      const tokens = (scene.game.registry.get('qumatessence') as number) || 0;
      const affordable = hostUnlocked || tokens >= ANDERSON_DOPE_COST;
      // Paginated (renderPagedButtons) even though a host only ever offers
      // 1-2 moves in practice (crystal() never assigns more) -- a
      // not-yet-unlocked host's cost suffix on each row still needs the
      // same measured shrink-to-fit protection every other candidate list
      // gets, rather than an unprotected fixed render. A flat button list
      // rather than the list+detail layout the host-pick step above uses --
      // a move has no crystal art of its own to preview.
      const rows: { name: string; moveId: string | null }[] = learnable.map((id) => ({
        name: say(hostUnlocked ? '{move} (Pwr {power})' : '{move} (Pwr {power}), {cost} qumatessence', {
          move: MOVES[id].name,
          power: MOVES[id].power,
          cost: ANDERSON_DOPE_COST,
        }),
        moveId: id,
      }));
      if (doping) {
        const moves = doping.opens.map((id) => tr(MOVES[id].name)).join(', ');
        const name = say(moves ? 'Dope in {name} (free), opens {moves}' : 'Dope in {name} (free)', { name: scene.andersonSelection, moves });
        rows.push({ name, moveId: null });
      }
      y = scene.renderPagedButtons(
        container,
        y,
        rows,
        scene.andersonMovePage,
        4,
        (row) => row.name,
        (row) => {
          if (inPressGrace()) return;
          if (row.moveId) learnImpurityMove(scene, row.moveId, hostUnlocked, unlockedHosts);
          else dopeInSelected(scene);
        },
        (page) => {
          scene.andersonMovePage = page;
          destroyPanel(scene);
          showAndersonPanel(scene);
        },
        (row) => row.moveId !== null && !affordable
      );
    }
    // Shares one row with Farewell, which has its corner, rather than stacking two
    // separate footer rows -- this step already carries the most chrome of
    // any state in the panel (avatar, intro, "Learn which move" label, the
    // move list itself), so reclaiming a full row's height here is what
    // keeps it inside the canvas at the largest text-size preset.
    y =
      scene.renderCancelFarewellFooter(container, y, 'Never mind', () => {
        scene.andersonSelection = null;
        scene.andersonPage = PAGE_OF_SELECTED;
        scene.andersonMovePage = 0;
        destroyPanel(scene);
        showAndersonPanel(scene);
      }) + 14;
    footerRendered = true;
  }
  if (!footerRendered) {
    y += 8;
    y = scene.renderFarewellFooter(container, y) + 14;
  }

  finishPanel(y, container);
}

// What the second step's dope row has to say for this host, or null when it
// has none: the host is what is doped in already, or its type opens no channel
// the player lacks. `opens` is the learned moves it would make usable, read
// against the player's form and whatever is doped in right now. A host already
// paid for keeps its row in every form, so that Remove can always be undone,
// also when the present form hosts all of its channels by itself.
function hostDoping(scene: GuardianPanelHost, host: Material, hostUnlocked: boolean): { opens: string[] } | null {
  if (scene.game.registry.get('andersonDopant') === host.name) return null;
  const hostable = hostableMoveIds(scene.game.registry);
  const opened = compatibleMoves(host).filter((id) => !hostable.has(id));
  if (opened.length === 0 && !hostUnlocked) return null;
  const known = scene.getUnlockedMoves();
  return { opens: opened.filter((id) => known.includes(id)) };
}

// Learning a move from the host appends it to `unlockedMoves` in the ordinary
// way and dopes the host in. `hostUnlocked`/`unlockedHosts` are the panel's
// own snapshot from just before this was called -- if the host isn't unlocked
// yet, this is also where the ANDERSON_DOPE_COST purchase happens (guarded by
// an affordability check, same as any other paid row's click handler); once
// paid, every move of this host is free to learn for the rest of the save.
function learnImpurityMove(scene: GuardianPanelHost, moveId: string, hostUnlocked: boolean, unlockedHosts: string[]) {
  if (!hostUnlocked) {
    if ((scene.game.registry.get('qumatessence') as number) < ANDERSON_DOPE_COST) return;
    scene.qumatessence -= ANDERSON_DOPE_COST;
    scene.game.registry.set('qumatessence', scene.qumatessence);
    setQumatessence(scene.tokenText, scene.qumatessence);
    scene.game.registry.set('andersonUnlockedHosts', [...unlockedHosts, scene.andersonSelection]);
  }
  const unlocked = scene.getUnlockedMoves();
  if (!unlocked.includes(moveId)) {
    scene.game.registry.set('unlockedMoves', [...unlocked, moveId]);
  }
  dopeInSelected(scene);
}

// The only place `andersonDopant` gets a host written: the host-pick step in
// showAndersonPanel only records which host the player is browsing, so looking
// at a candidate's moves and backing out via "Never mind"/"Farewell" leaves
// whatever was doped in before untouched. getBattleMoves unions this dopant's
// MOVE_COMPATIBILITY classes into the player's own to decide what's actually
// usable in battle.
function dopeInSelected(scene: GuardianPanelHost) {
  scene.game.registry.set('andersonDopant', scene.andersonSelection);
  persistFromRegistry(scene.game.registry);
  // The new guest has to show up on the player's own crystal right away --
  // both hosts build that sprite once at scene create, so without this the
  // dope is only visible after the scene is rebuilt.
  scene.refreshPlayerCrystal();
  scene.andersonSelection = null;
  scene.andersonPage = PAGE_OF_SELECTED;
  scene.andersonMovePage = 0;
  destroyPanel(scene);
  showAndersonPanel(scene);
  // "Remove" can stand where the pressed row was.
  armPressGrace();
}

// Takes the impurity back out: the slot goes back to empty, the state a
// fresh save starts in, so getBattleMoves stops adding the old dopant's
// classes and its guest leaves the player's crystal. Moves learned from it
// stay in `unlockedMoves`, the same as when a different dopant replaces it,
// and the host stays paid for in `andersonUnlockedHosts`, so its dope row
// (hostDoping) brings the impurity and its channels straight back for free.
function removeImpurity(scene: GuardianPanelHost) {
  scene.game.registry.set('andersonDopant', null);
  persistFromRegistry(scene.game.registry);
  scene.refreshPlayerCrystal();
  scene.andersonPage = PAGE_OF_SELECTED;
  destroyPanel(scene);
  showAndersonPanel(scene);
}
