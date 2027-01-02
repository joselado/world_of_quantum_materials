import type Phaser from 'phaser';
import { ANALYTIC_SHAPES, ULTIMATE_SHAPES } from '../art/attackEffects';
import { stopMoveEffectPreview } from '../art/moveEffectPreview';
import { CANVAS_W } from '../art/perspective';
import { KONDO_CLOUD_BY_MOVE, getMoveLevel, moveShapeName, type MoveLevel } from '../data/materials';
import { persistFromRegistry } from '../data/save';
import { isHandheldDevice } from '../data/settings';
import type { MoveClass } from '../data/types';
import { composed, say, tr } from '../i18n';
import type { GuardianPanelHost } from '../scenes/OverworldScene';
import { OverworldScene } from '../scenes/OverworldScene';
import { renderCarriedLevelRow } from '../scenes/panels/feynman';
import { renderGuardianHeader } from '../scenes/panels/guardianHeader';
import {
  LIST_DETAIL_PANEL_W,
  DETAIL_STAGE_H,
  PAGE_OF_SELECTED,
  TREE_ENTRY_INDENT,
  TUNED_MOVE_STAGE_H,
  destroyPanel,
  insertColumnDivider,
  listDetailColumns,
  renderCloudDetailHeader,
  renderDetailCrystalHeader,
  renderListColumn,
  renderWayOut,
  heightOf,
  nameLine,
  standStill,
  drawPane,
  renderMoveDetailHeader,
  renderPassiveDetailHeader,
  renderStatusAndConfirm,
  renderTreeHeading,
  treeHeadingHeight,
} from '../scenes/panels/listDetail';
import { keepUntilAnswered } from '../scenes/panels/scrim';
import { armPressGrace } from '../ui/pressGrace';
import { setQumatessence } from '../ui/qumatessence';
import { isLeaving } from '../ui/sceneChange';
import { fontScale } from '../ui/text';
import { GOLD_ACCENT_HEX, MENU_BORDER, REFERENCE_BLUE_GREY_HEX, STORY_LAVENDER_HEX } from '../ui/theme';
import { notePx } from '../ui/touch';
import { addPanelFrame } from '../ui/waveFrame';
import { blochPages } from './blochTabs';
import { addFormSwitch, quantumStage } from './moveForms';
import { nextQuestion, showOrderingQuestion } from './orderingPanel';
import type { PageTab } from './pageTabs';
import { makePortal } from './portals';
import { addCrystalRing, addGuestRing } from './crystalRing';
import { quantumLevel } from './progress';
import { hasMetTip, meetTip, tellTip, type TipId } from './tips';
import { canAfford, pay, shelfOf, statusOf, type Offer } from './upgrades';

// The ultraquantum offers of a guardian: one panel for all of them, in the
// list+detail shape of the ordinary ones, behind a button in theirs.

type Avatar = (scene: Phaser.Scene, scale?: number) => Phaser.GameObjects.Container;
const TOP = 20;
const PORTAL_STAGE_H = 118;
// The stage of an attack that carries a chosen quasiparticle, whose text is the longest.
const GROUP_STAGE_H = 126;
// The stage of any other attack. It gives the room to a button for a finger, which is
// higher, and to the text at the largest size.
const attackStageH = (scene: Phaser.Scene) => (isHandheldDevice() ? DETAIL_STAGE_H : fontScale(scene) > 1.5 ? GROUP_STAGE_H : TUNED_MOVE_STAGE_H);
const SHOWS_OFFERS = 'ultraquantumOffers';

// The row picked last and the page of the list, by guardian, for as long as the
// game is open.
const picked: Record<string, string> = {};
const pages: Record<string, number> = {};

// Where each ordinary panel keeps the row that is chosen, and the page of its list.
type Row = 'noetherMovePreview' | 'dresselhausPreview' | 'landauMovePreview' | 'majoranaPreview' | 'andersonHostPreview' | 'feynmanPreview' | 'kondoMovePreview' | 'franklinPreview' | 'curieMovePreview';
type ListPage = 'noetherMovePage' | 'dresselhausPage' | 'andersonPage' | 'majoranaPage' | 'feynmanPage' | 'kondoMovePage' | 'franklinPage';
const CHOICE: Record<string, { row: Row; page?: ListPage; kind?: 'landauClassPreview' | 'curieClassPreview' }> = {
  noether: { row: 'noetherMovePreview', page: 'noetherMovePage' },
  dresselhaus: { row: 'dresselhausPreview', page: 'dresselhausPage' },
  landau: { row: 'landauMovePreview', kind: 'landauClassPreview' },
  majorana: { row: 'majoranaPreview', page: 'majoranaPage' },
  anderson: { row: 'andersonHostPreview', page: 'andersonPage' },
  feynman: { row: 'feynmanPreview', page: 'feynmanPage' },
  kondo: { row: 'kondoMovePreview', page: 'kondoMovePage' },
  franklin: { row: 'franklinPreview', page: 'franklinPage' },
  sklodowskaCurie: { row: 'curieMovePreview', kind: 'curieClassPreview' },
};

// The pages of a guardian's panel, for the buttons that its header stands in it
// (panels/guardianHeader.ts): the ordinary offers and the ultraquantum ones, once there
// are any. Bloch has pages of his own.
export function guardianPages(scene: GuardianPanelHost, container: Phaser.GameObjects.Container, avatar: Avatar): PageTab[] {
  const guardian = OverworldScene.guardianRoster().find((g) => g.avatar === avatar);
  const open = !!container.getData(SHOWS_OFFERS);
  if (guardian?.id === 'bloch') return blochPages(scene, container, open);
  if (!guardian || !shelfOf(scene.game.registry, guardian.id)) return [];
  const turnTo = (show: () => void) => () => {
    destroyPanel(scene);
    stopMoveEffectPreview();
    show();
  };
  // What was chosen on one page is chosen on the other one too, where it is there.
  const { row, page, kind } = CHOICE[guardian.id] ?? {};
  const toNormal = () => {
    const id = picked[guardian.id];
    // The id of a row under a heading is the attack and its quasiparticle.
    const [move, carried] = kind && id ? id.split(' ') : [id];
    tellTip(scene, guardian.id as TipId, () => {
      // Closing the tip forgets what was chosen, so it is set after that.
      if (row && move) scene[row] = move;
      if (kind && carried) scene[kind] = carried as MoveClass;
      if (page) scene[page] = PAGE_OF_SELECTED;
      guardian.open?.(scene);
    });
  };
  const toQuantum = () => {
    const offers = shelfOf(scene.game.registry, guardian.id)!.offers(scene.game.registry);
    const id = row && scene[row];
    const inGroup = offers.some((o) => o.group === id);
    const same = inGroup && id ? (offers.find((o) => o.id === `${id} ${scene[kind!]}`) ?? chosenIn(offers, id)) : (offers.find((o) => o.id === id) ?? offers.find((o) => 'move' in o.picture && !o.group));
    if (same) picked[guardian.id] = same.id;
    delete pages[guardian.id];
    showUpgrades(scene, guardian.id);
  };
  return [
    { label: 'Usual offers', on: !open, press: turnTo(toNormal) },
    { label: 'UQ offers', on: open, press: turnTo(toQuantum) },
  ];
}

// A guardian whose ultraquantum offers the player has not been through yet opens on them,
// and so does any guardian that has just said what it learned (`learned`). Bloch's map is
// what a player comes to him for, so he opens on his portals only then. What the offers
// are about is told once, as the player leaves them. False where the usual panel opens.
export function openOnOffers(scene: GuardianPanelHost, guardianId: string, learned = false): boolean {
  const { registry } = scene.game;
  const shelf = shelfOf(registry, guardianId);
  if (!shelf) return false;
  // The page about the two buttons is only for the Tutorial station.
  if (guardianId !== 'bloch') meetTip(registry, 'offers');
  const fresh = learned || (guardianId !== 'bloch' && !hasMetTip(registry, guardianId as TipId));
  if (!fresh || !shelf.offers(registry).some((offer) => offer.action)) return false;
  showUpgrades(scene, guardianId);
  return true;
}

// The row that an attack opens on: the quasiparticle that it carries now.
const chosenIn = (offers: Offer[], group: string): Offer => {
  const rows = offers.filter((o) => o.group === group);
  return rows.find((o) => o.now) ?? rows[0];
};

export function showUpgrades(scene: GuardianPanelHost, guardianId: string, outcome?: string) {
  const { registry } = scene.game;
  const guardian = OverworldScene.guardianRoster().find((g) => g.id === guardianId)!;
  const shelf = shelfOf(registry, guardianId)!;
  scene.dialogueActive = true;
  const container = scene.add.container(0, 0).setDepth(100).setData(SHOWS_OFFERS, true);
  scene.dialogueContainer = container;
  const again = (said?: string) => {
    destroyPanel(scene);
    showUpgrades(scene, guardianId, said);
  };

  const columnsTop = renderGuardianHeader(scene, container, { y: TOP, panelWidth: LIST_DETAIL_PANEL_W, avatar: guardian.avatar, quote: composed(`"${tr(shelf.line)}"`, `"${shelf.line}"`) });
  const columns = listDetailColumns(CANVAS_W / 2 - LIST_DETAIL_PANEL_W / 2, 'Farewell');
  const offers = shelf.offers(registry);
  const offer = offers.find((o) => o.id === picked[guardianId]) ?? (offers[0]?.group ? chosenIn(offers, offers[0].group) : offers[0]);

  const column = (items: Offer[], y: number, indent = 0, reserveBelow = 0): number => {
    const list = renderListColumn({
      scene,
      container,
      x: columns.leftX + indent,
      y,
      width: columns.leftColW - indent,
      columns,
      items,
      idFor: (o) => o.id,
      labelFor: (o) => o.label,
      selectedId: offer?.id ?? null,
      page: pages[guardianId] ?? PAGE_OF_SELECTED,
      reserveBelow,
      onPageChange: (page) => {
        pages[guardianId] = page;
        again();
      },
      onSelect: (o) => {
        picked[guardianId] = o.id;
        again();
      },
      emptyText: '',
      // Only a list of attacks has signs to show.
      signFor: items.length && items.every((o) => o.sign) ? (o) => o.sign! : undefined,
    });
    pages[guardianId] = list.page;
    return list.bottom;
  };
  // An attack that carries a chosen quasiparticle is a heading, and the open one has its
  // quasiparticles under it.
  const groups = [...new Set(offers.flatMap((o) => o.group ?? []))];
  let leftY = groups.length ? columnsTop : column(offers, columnsTop);
  groups.forEach((group, i) => {
    const open = offer.group === group;
    leftY = renderTreeHeading(scene, container, columns, leftY + (i ? 4 : 0), moveShapeName(group), open, () => {
      picked[guardianId] = chosenIn(offers, group).id;
      delete pages[guardianId];
      again();
    });
    if (open) leftY = column(offers.filter((o) => o.group === group), leftY, TREE_ENTRY_INDENT, i < groups.length - 1 ? treeHeadingHeight(scene) * (groups.length - 1 - i) : 0);
  });

  const px = notePx(scene, 11, 1.2);
  standStill(scene, container, columns, columnsTop, () =>
    offers
      .filter((o) => o.group === offer.group)
      .map((o) => ({
        lines: [...('portal' in o.picture ? [] : [nameLine(scene, o.title)]), { text: outcome && o === offer ? outcome : o.about, px, gap: o.levels ? 2 : 6 }],
        more:
          pictureH(scene, o) +
          (o.form ? heightOf(scene, (probe) => addFormSwitch(scene, probe, o.form!, 0, 0, columns.rightColW, () => {})) : 0) +
          (o.levels ? heightOf(scene, (probe) => renderCarriedLevelRow(scene, probe, () => {}, o.levels!.earned, o.levels!.now, 0, 0, columns.rightColW)) : 0),
        status: statusOf(registry, o),
        label: o.action,
      }))
  );
  const pane = scene.add.container(0, 0);
  container.add(pane);
  const rightBottom = drawPane(scene, pane, (less) => {
    let rightY = columnsTop;
    // A row of levels leaves less room under it on a phone, so the lines stand closer there.
    const gap = offer?.levels ? 2 : 6;
    const say1 = (text: string, color: string) => {
      const said = scene.add
        .text(columns.rightColCenterX, rightY, text, { fontSize: `${px}px`, color, align: 'center', wordWrap: { width: columns.rightColW } })
        .setOrigin(0.5, 0);
      pane.add(said);
      rightY += said.height + gap;
    };
    if (!offer) {
      stopMoveEffectPreview();
      say1(shelf.empty, REFERENCE_BLUE_GREY_HEX);
      return rightY;
    }
    rightY = drawPicture(scene, pane, offer, columns.rightColCenterX, rightY, columns.rightColW, less);
    if (offer.form) rightY = addFormSwitch(scene, pane, offer.form, columns.rightColCenterX, rightY, columns.rightColW, () => again());
    if (offer.levels) {
      const { earned, now, carry } = offer.levels;
      const pick = (level: MoveLevel) => {
        carry(registry, level);
        persistFromRegistry(registry);
        again();
      };
      rightY = renderCarriedLevelRow(scene, pane, pick, earned, now, columns.rightColCenterX, rightY, columns.rightColW);
    }
    // How a streak went stands in the place of what it takes, which was read before it.
    if (outcome) say1(outcome, '#ffa64a');
    else say1(offer.about, offer.form ? GOLD_ACCENT_HEX : STORY_LAVENDER_HEX);
    return renderStatusAndConfirm({
      scene,
      container: pane,
      columns,
      y: rightY,
      status: statusOf(registry, offer),
      confirm: offer.action ? { label: offer.action, onClick: () => take(scene, offer, again), dimmed: !canAfford(registry, offer) } : undefined,
    });
  });

  const bottom = renderWayOut(scene, container, columns, leftY, rightBottom, () => {
    scene.closeDialogue();
    tellTip(scene, guardianId as TipId);
  });
  insertColumnDivider(scene, container, columns.dividerX, columnsTop, bottom);
  const height = bottom + 14 - TOP;
  container.addAt(addPanelFrame(scene, CANVAS_W / 2, TOP + height / 2, LIST_DETAIL_PANEL_W, height, MENU_BORDER), 0);
}

const pictureH = (scene: Phaser.Scene, { picture, levels, group }: Offer): number =>
  'portal' in picture ? PORTAL_STAGE_H : 'move' in picture && !levels ? (group ? GROUP_STAGE_H : attackStageH(scene)) : DETAIL_STAGE_H;

function drawPicture(scene: GuardianPanelHost, container: Phaser.GameObjects.Container, offer: Offer, x: number, y: number, width: number, less: number): number {
  const { picture, title } = offer;
  const { registry } = scene.game;
  if ('move' in picture) {
    const { move, kind: moveClass, normal } = picture;
    const level = normal ? getMoveLevel(registry, move) : quantumLevel(registry, move);
    const height = pictureH(scene, offer) - less;
    return renderMoveDetailHeader(scene, container, title, moveClass, ANALYTIC_SHAPES[move] ?? ULTIMATE_SHAPES[move], x, y, width, level, undefined, height, normal ? undefined : quantumStage(scene, container, move, moveClass));
  }
  stopMoveEffectPreview();
  if ('portal' in picture) {
    container.add(makePortal(scene, 78).setPosition(x, y + PORTAL_STAGE_H / 2));
    return y + PORTAL_STAGE_H;
  }
  const stageH = DETAIL_STAGE_H - less;
  if ('cloud' in picture) return renderCloudDetailHeader(scene, container, scene.playerMaterial, title, KONDO_CLOUD_BY_MOVE[picture.cloud], x, y, width, stageH);
  if ('halo' in picture) return renderPassiveDetailHeader(scene, container, scene.playerMaterial, title, picture.halo ? [picture.halo] : [], 1, x, y, width, undefined, stageH);
  const { crystal, dopedIn } = picture;
  if (!dopedIn) return renderDetailCrystalHeader(scene, container, crystal, x, y, width, { stageH, dress: (drawn, size) => addCrystalRing(scene, drawn, crystal.color, size) });
  return renderDetailCrystalHeader(scene, container, crystal, x, y, width, { stageH, drawAs: scene.playerMaterial, dopant: { color: crystal.color, variant: crystal.variant }, dress: (drawn, size) => addGuestRing(scene, drawn, crystal.color, size) });
}

function take(scene: GuardianPanelHost, offer: Offer, again: (outcome?: string) => void) {
  const { registry } = scene.game;
  if (!canAfford(registry, offer)) return;
  pay(registry, offer);
  scene.qumatessence = registry.get('qumatessence') as number;
  setQumatessence(scene.tokenText, scene.qumatessence);
  persistFromRegistry(registry);
  if (offer.streak) return askInARow(scene, offer, again);
  finish(scene, offer);
  if (isLeaving(scene)) return;
  again();
  // The next offer may stand where this one was, such as closing the portals.
  armPressGrace();
}

function finish(scene: GuardianPanelHost, offer: Offer) {
  const { registry } = scene.game;
  offer.take?.(registry);
  persistFromRegistry(registry);
  if (offer.become) scene.applyPlayerForm(offer.become);
  else if ('crystal' in offer.picture || 'halo' in offer.picture) scene.refreshPlayerCrystal();
}

// A level is paid for and then asked for, one ordering question after the other
// until one goes wrong. Each question is the open panel of the scene meanwhile.
function askInARow(scene: GuardianPanelHost, offer: Offer, again: (outcome?: string) => void) {
  destroyPanel(scene);
  stopMoveEffectPreview();
  scene.dialogueActive = true;
  const open = (panel: Phaser.GameObjects.Container) => {
    keepUntilAnswered(panel);
    scene.dialogueContainer = panel;
  };
  const of = offer.streak!;
  const ask = (n: number) =>
    showOrderingQuestion(
      scene,
      nextQuestion(),
      (right) => {
        if (right && n < of) return ask(n + 1);
        if (right) finish(scene, offer);
        again(right ? say('All {n} right. The level is yours.', { n: of }) : say('Not right at question {n} of {of}. Good, now we both know where to look.', { n, of }));
        armPressGrace();
      },
      { open }
    );
  ask(1);
}
