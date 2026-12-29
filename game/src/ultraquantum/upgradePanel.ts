import type Phaser from 'phaser';
import { ANALYTIC_SHAPES, ULTIMATE_SHAPES } from '../art/attackEffects';
import { stopMoveEffectPreview } from '../art/moveEffectPreview';
import { CANVAS_W } from '../art/perspective';
import type { GuardianQuoteId } from '../data/guardianQuotes';
import { KONDO_CLOUD_BY_MOVE, getTunedMoveClass, type MoveLevel } from '../data/materials';
import { persistFromRegistry } from '../data/save';
import { composed, say, tr } from '../i18n';
import type { GuardianPanelHost } from '../scenes/OverworldScene';
import { OverworldScene } from '../scenes/OverworldScene';
import { renderGuardianHeader } from '../scenes/panels/guardianHeader';
import {
  LIST_DETAIL_PANEL_W,
  PAGE_OF_SELECTED,
  destroyPanel,
  insertColumnDivider,
  listDetailColumns,
  renderCloudDetailHeader,
  renderDetailCrystalHeader,
  renderListColumn,
  renderListColumnFooter,
  renderMoveDetailHeader,
  renderPassiveDetailHeader,
  renderStatusAndConfirm,
} from '../scenes/panels/listDetail';
import { keepUntilAnswered } from '../scenes/panels/scrim';
import { armPressGrace, inPressGrace } from '../ui/pressGrace';
import { setQumatessence } from '../ui/qumatessence';
import { isLeaving } from '../ui/sceneChange';
import { MENU_BORDER, ON_BUTTON, ON_CHOSEN, PLATE_BUTTON, PLATE_CHOSEN, REFERENCE_BLUE_GREY_HEX, STORY_LAVENDER_HEX } from '../ui/theme';
import { forFinger, notePx } from '../ui/touch';
import { addPanelFrame } from '../ui/waveFrame';
import { addBlochTabs } from './blochTabs';
import { nextQuestion, showOrderingQuestion } from './orderingPanel';
import { makePortal } from './portals';
import { quantumLevel } from './progress';
import { tellTip } from './tips';
import { canAfford, pay, shelfOf, statusOf, type Offer } from './upgrades';

// The ultraquantum offers of a guardian: one panel for all of them, in the
// list+detail shape of the ordinary ones, behind a tab at the edge of theirs.

type Avatar = (scene: Phaser.Scene, scale?: number) => Phaser.GameObjects.Container;
const TOP = 20;
const TAB_W = 54;
const PORTAL_STAGE_H = 118;
const SHOWS_OFFERS = 'ultraquantumOffers';

// The row picked last and the page of the list, by guardian, for as long as the
// game is open.
const picked: Record<string, string> = {};
const pages: Record<string, number> = {};

// The tab at the right edge of a guardian's panel (panels/guardianHeader.ts). It
// changes between the ordinary offers and the ultraquantum ones. Bloch has tabs of his own.
export function addUpgradeTab(scene: GuardianPanelHost, container: Phaser.GameObjects.Container, avatar: Avatar, y: number) {
  const guardian = OverworldScene.guardianRoster().find((g) => g.avatar === avatar);
  const open = !!container.getData(SHOWS_OFFERS);
  if (guardian?.id === 'bloch') return addBlochTabs(scene, container, y, open);
  if (!guardian || !shelfOf(scene.game.registry, guardian.id)) return;
  const tab = scene.add
    .text(CANVAS_W / 2 + LIST_DETAIL_PANEL_W / 2 + 4, y + 56, 'UQ', {
      fontSize: `${notePx(scene, 14, 1.3)}px`,
      fontStyle: 'bold',
      color: open ? ON_CHOSEN : ON_BUTTON,
      backgroundColor: open ? PLATE_CHOSEN : PLATE_BUTTON,
      align: 'center',
      padding: { x: 6, y: 12 },
    })
    .setOrigin(0, 0)
    .setInteractive({ useHandCursor: true })
    .on('pointerdown', () => {
      if (inPressGrace()) return;
      destroyPanel(scene);
      stopMoveEffectPreview();
      if (open) guardian.open?.(scene);
      else showUpgrades(scene, guardian.id as GuardianQuoteId);
      armPressGrace();
    });
  forFinger(tab);
  tab.setFixedSize(TAB_W, tab.height);
  container.add(tab);
}

// The first time, what this guardian offers is explained before it.
export function showUpgrades(scene: GuardianPanelHost, guardianId: GuardianQuoteId) {
  tellTip(scene, guardianId, () => layUpgrades(scene, guardianId));
}

function layUpgrades(scene: GuardianPanelHost, guardianId: string, outcome?: string) {
  const { registry } = scene.game;
  const guardian = OverworldScene.guardianRoster().find((g) => g.id === guardianId)!;
  const shelf = shelfOf(registry, guardianId)!;
  scene.dialogueActive = true;
  const container = scene.add.container(0, 0).setDepth(100).setData(SHOWS_OFFERS, true);
  scene.dialogueContainer = container;
  const again = (said?: string) => {
    destroyPanel(scene);
    layUpgrades(scene, guardianId, said);
  };

  const columnsTop = renderGuardianHeader(scene, container, { y: TOP, panelWidth: LIST_DETAIL_PANEL_W, avatar: guardian.avatar, quote: composed(`"${tr(shelf.line)}"`, `"${shelf.line}"`) });
  const columns = listDetailColumns(CANVAS_W / 2 - LIST_DETAIL_PANEL_W / 2);
  const offers = shelf.offers(registry);
  const offer = offers.find((o) => o.id === picked[guardianId]) ?? offers[0];

  const list = renderListColumn({
    scene,
    container,
    x: columns.leftX,
    y: columnsTop,
    width: columns.leftColW,
    items: offers,
    idFor: (o) => o.id,
    labelFor: (o) => o.label,
    selectedId: offer?.id ?? null,
    page: pages[guardianId] ?? PAGE_OF_SELECTED,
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
    signFor: offers.length && offers.every((o) => o.sign) ? (o) => o.sign! : undefined,
  });
  pages[guardianId] = list.page;

  let rightY = columnsTop;
  const say1 = (text: string, color: string) => {
    const said = scene.add
      .text(columns.rightColCenterX, rightY, text, { fontSize: `${notePx(scene, 11, 1.2)}px`, color, align: 'center', wordWrap: { width: columns.rightColW } })
      .setOrigin(0.5, 0);
    container.add(said);
    rightY += said.height + 6;
  };
  if (offer) {
    rightY = drawPicture(scene, container, offer, columns.rightColCenterX, rightY, columns.rightColW);
    say1(offer.about, STORY_LAVENDER_HEX);
    if (outcome) say1(outcome, '#ffa64a');
    rightY = renderStatusAndConfirm({
      scene,
      container,
      centerX: columns.rightColCenterX,
      y: rightY,
      colW: columns.rightColW,
      status: statusOf(registry, offer),
      confirm: offer.action ? { label: offer.action, onClick: () => take(scene, offer, again), dimmed: !canAfford(registry, offer) } : undefined,
    });
  } else {
    stopMoveEffectPreview();
    say1(shelf.empty, REFERENCE_BLUE_GREY_HEX);
  }

  const leftBottom = renderListColumnFooter(scene, container, columns, list.bottom + 10, 'Farewell', () => scene.closeDialogue());
  const bottom = Math.max(leftBottom, rightY);
  insertColumnDivider(scene, container, columns.dividerX, columnsTop, bottom);
  const height = bottom + 14 - TOP;
  container.addAt(addPanelFrame(scene, CANVAS_W / 2, TOP + height / 2, LIST_DETAIL_PANEL_W, height, MENU_BORDER), 0);
}

function drawPicture(scene: GuardianPanelHost, container: Phaser.GameObjects.Container, { picture, title }: Offer, x: number, y: number, width: number): number {
  const { registry } = scene.game;
  if ('move' in picture) {
    const { move } = picture;
    return renderMoveDetailHeader(scene, container, title, getTunedMoveClass(registry, move), ANALYTIC_SHAPES[move] ?? ULTIMATE_SHAPES[move], x, y, width, quantumLevel(registry, move) as MoveLevel);
  }
  stopMoveEffectPreview();
  if ('portal' in picture) {
    container.add(makePortal(scene, 78).setPosition(x, y + PORTAL_STAGE_H / 2));
    return y + PORTAL_STAGE_H;
  }
  if ('cloud' in picture) return renderCloudDetailHeader(scene, container, scene.playerMaterial, title, KONDO_CLOUD_BY_MOVE[picture.cloud], x, y, width);
  if ('halo' in picture) return renderPassiveDetailHeader(scene, container, scene.playerMaterial, title, picture.halo ? [picture.halo] : [], 1, x, y, width);
  const { crystal, dopedIn } = picture;
  if (!dopedIn) return renderDetailCrystalHeader(scene, container, crystal, x, y, width);
  return renderDetailCrystalHeader(scene, container, crystal, x, y, width, { drawAs: scene.playerMaterial, dopant: { color: crystal.color, variant: crystal.variant } });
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
  else if ('crystal' in offer.picture) scene.refreshPlayerCrystal();
}

// A level is paid for and then asked for, one ordering question after the other
// until one goes wrong. The panel is down meanwhile, and an empty one keeps the
// room dark.
function askInARow(scene: GuardianPanelHost, offer: Offer, again: (outcome?: string) => void) {
  destroyPanel(scene);
  stopMoveEffectPreview();
  scene.dialogueActive = true;
  const room = scene.add.container(0, 0).setDepth(100);
  keepUntilAnswered(room);
  scene.dialogueContainer = room;
  const of = offer.streak!;
  const ask = (n: number) =>
    showOrderingQuestion(scene, nextQuestion(), (right) => {
      if (right && n < of) return ask(n + 1);
      if (right) finish(scene, offer);
      again(right ? say('All {n} right. The level is yours.', { n: of }) : say('Not right at question {n} of {of}. Good, now we both know where to look.', { n, of }));
      armPressGrace();
    });
  ask(1);
}
