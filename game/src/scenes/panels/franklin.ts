import { say, sayCount, tr } from '../../i18n';
import { setQumatessence } from '../../ui/qumatessence';
import { addPanelFrame } from '../../ui/waveFrame';
import type { GuardianPanelHost } from '../OverworldScene';
import { renderGuardianHeader } from './guardianHeader';
import { guardianQuoteFor } from '../../data/guardianQuotes';
import { storyLength } from '../../data/settings';
import { makeFranklinAvatar } from '../../art/franklin';
import { killTweensDeep } from '../../art/crystals';
import { makeSlotPips, slotMeterStates, slotPipRadius, slotPipsWidth } from '../../art/slotIcons';
import { CANVAS_W } from '../../art/perspective';
import { armPressGrace, inPressGrace } from '../../ui/pressGrace';
import { fontScale } from '../../ui/text';
import { notePx } from '../../ui/touch';
import { MENU_BORDER, REFERENCE_BLUE_GREY_HEX } from '../../ui/theme';
import {
  FRANKLIN_PASSIVE_IDS,
  PASSIVES,
  PASSIVE_MAX_SLOTS,
  PASSIVE_SLOT_COSTS,
  activePassiveIds,
  passiveSlotCount,
  passiveSlotsUsed,
} from '../../data/passives';
import type { ActivePassivesByOwner, PassiveOwner, PassiveSlotsByOwner } from '../../data/passives';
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
  renderPassiveDetailHeader,
  renderStatusAndConfirm,
  drawPane,
  DETAIL_STAGE_H,
} from './listDetail';

// Franklin stands at world 9's middle tile (WORLD_GUARDIANS) and teaches
// five passive abilities (data/passives.ts's FRANKLIN_PASSIVE_IDS --
// Diffraction Shadow, Satellite Reflection, Amorphous Halo, Last
// Scattering, Full Reflection) instead of moves: a whole-battle always-on
// modifier picked here rather than something chosen from the move menu each
// turn. Every passive can be bought independently, but running one takes
// room: the crystal starts with no passive slot, Franklin sells up to
// PASSIVE_MAX_SLOTS of them one at a time (PASSIVE_SLOT_COSTS, the button
// under the list -- renderSlotRow below, deliberately not a row among
// the abilities), and each passive takes up `Passive.slots` of them while
// active. Both read as icons (art/slotIcons.ts): every row carries one
// filled diamond per slot that passive takes, and the slot button carries
// the crystal's whole ladder beside it -- used slots filled, owned free ones
// open, unbought ones locked. Which ones are active lives in registry/save
// activePassivesByOwner, oldest-equipped first; making a passive active
// with too little room free sets the oldest-equipped ones aside until it
// fits, and the detail pane's status line names them before the click.
//
// List+detail layout (scenes/panels/listDetail.ts, STYLE.md's "List+detail
// panels"), the same shape Kondo's panel uses: the left column names the
// five passives, a row click only *previews* it (scene.franklinPreview), and
// the right column shows the player's own current crystal standing on its
// ground shadow wearing that passive's own halo (art/passiveHalos.ts, the
// same halo BattleScene draws under the crystal when the passive is active)
// -- an active passive shows the whole active loadout, every active halo
// stacked at full alpha, since that is what the crystal wears in battle; an
// inactive one shows its own halo alone, dimmed -- then the passive's
// physics description, a cost/status line naming how many slots it takes,
// and a confirm button: "Learn <name>" for a still-unbought passive, "Make
// <name> active" for a bought one that isn't (dimmed while the crystal owns
// fewer slots than it needs), "Set <name> aside" for one that is. Buying a
// passive that fits in the free slots activates it in the same click, so a
// purchase is never invisible in the next battle; otherwise it doesn't, and
// switching is always its own explicit click. Like Kondo's self-buff moves,
// a passive is never gated by MOVE_COMPATIBILITY (a player-learned
// technique, not a quasiparticle a crystal has to host), so every row is
// always for sale until bought -- no "wrong form" empty state to render.
//
// A preview click is a scoped update, not a panel rebuild (CODEMAP's
// "scoped update" convention): the avatar, intro and list rows are built
// once per panel open, and clicking a row only restyles the highlighted row
// (listResult.setSelectedId) and re-renders `detailBlock`/`chromeBlock`.
// Buying, activating or setting aside still rebuilds the whole panel, since
// each changes state every row's own pane reads.
const OWNER: PassiveOwner = 'franklin';
// The slot button's own font cap: the left column is 200px wide and the
// label has to stay on one line there at the largest text-size preset,
// which the uncapped size of the other buttons would not.
const SLOT_BUTTON_CAP = 1.3;

// Which currently active passives a newly activated `id` would push out:
// the oldest-equipped ones, in order, until what is left plus `id` fits in
// `slots`. Shared by the status line (which names them) and activatePassive
// (which does it), so the two can never disagree.
function displacedBy(id: string, active: string[], slots: number): string[] {
  const kept = active.filter((a) => a !== id);
  const out: string[] = [];
  while (kept.length > 0 && passiveSlotsUsed(kept) + PASSIVES[id].slots > slots) out.push(kept.shift() as string);
  return out;
}

type Registry = GuardianPanelHost['game']['registry'] | { get: (key: string) => unknown; set: (key: string, value: unknown) => unknown };

// How a learned passive stands with the player: active or not, whether the crystal
// has the slots for it at all, and the line that says so. The ultraquantum page of
// this panel (ultraquantum/upgrades.ts) says the same.
export function passiveStanding(registry: Registry, id: string): { isActive: boolean; tooFewSlots: boolean; status: string } {
  const active = activePassiveIds(registry, OWNER);
  const slots = passiveSlotCount(registry, OWNER);
  const passive = PASSIVES[id];
  const isActive = active.includes(id);
  const free = slots - passiveSlotsUsed(active);
  const tooFewSlots = passive.slots > slots;
  const displaced = displacedBy(id, active, slots).map((a) => PASSIVES[a].name);
  let status: string;
  if (isActive) status = sayCount(slots, '{name} is active, taking {taken} of your {n} slot.', '{name} is active, taking {taken} of your {n} slots.', { name: passive.name, taken: passive.slots });
  else if (tooFewSlots) status = sayCount(passive.slots, 'Learned, but not active. It takes {n} slot and your crystal owns {slots}.', 'Learned, but not active. It takes {n} slots and your crystal owns {slots}.', { slots });
  else if (displaced.length === 0) status = sayCount(passive.slots, 'Learned, but not currently active. Takes {n} slot, {free} free.', 'Learned, but not currently active. Takes {n} slots, {free} free.', { free });
  else {
    const shown = displaced.map(tr);
    const last = shown[shown.length - 1];
    const names = shown.length > 1 ? say('{names} and {last}', { names: shown.slice(0, -1).join(', '), last }) : last;
    status = sayCount(
      passive.slots,
      'Learned, but not currently active. Takes {n} slot. Making it active sets {names} aside.',
      'Learned, but not currently active. Takes {n} slots. Making it active sets {names} aside.',
      { names }
    );
  }
  return { isActive, tooFewSlots, status };
}

export function showFranklinPanel(scene: GuardianPanelHost) {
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
    avatar: makeFranklinAvatar,
    quote: guardianQuoteFor('franklin', storyLength(scene.game.registry)),
  });

  const panelLeft = CANVAS_W / 2 - panelWidth / 2;
  const columns = listDetailColumns(panelLeft, 'Farewell');
  const columnsTop = y;
  const slotButtonPx = `${notePx(scene, 12, SLOT_BUTTON_CAP)}px`;

  // The slot button sits under the rows, so the list is told
  // to keep that much room free (measured off a throwaway sample, the same
  // technique renderListColumn itself uses for its rows) rather than fitting
  // its rows right up to the foot of the column.
  const sample = scene.addDialogueButtonAt(container, -1000, -1000, 'Sample', () => {}, columns.leftColW, slotButtonPx);
  const slotButtonH = sample.height;
  sample.destroy();
  const pipR = slotPipRadius(fontScale(scene));

  let preview = FRANKLIN_PASSIVE_IDS.includes(scene.franklinPreview ?? '') ? (scene.franklinPreview as string) : FRANKLIN_PASSIVE_IDS[0];

  const listResult = renderListColumn({
    scene,
    container,
    x: columns.leftX,
    y: columnsTop,
    width: columns.leftColW,
    columns,
    items: FRANKLIN_PASSIVE_IDS,
    idFor: (id) => id,
    labelFor: (id) => PASSIVES[id].name,
    selectedId: preview,
    page: scene.franklinPage,
    onPageChange: (page) => {
      scene.franklinPage = page;
      destroyPanel(scene);
      showFranklinPanel(scene);
    },
    onSelect: (id) => {
      scene.franklinPreview = id;
      preview = id;
      listResult.setSelectedId(id);
      renderDetail();
    },
    reserveBelow: slotButtonH + 6,
    badgeFor: (id) => {
      const n = PASSIVES[id].slots;
      return {
        width: slotPipsWidth(n, pipR),
        build: (cx, cy) => makeSlotPips(scene, Array(n).fill('filled'), pipR).setPosition(cx, cy),
      };
    },
  });
  scene.franklinPage = listResult.page;

  const detailBlock = scene.add.container(0, 0);
  container.add(detailBlock);

  // The crystal's slot ladder and the next rung of it, on one row: one
  // diamond per slot the crystal could ever own (`used` filled, the rest of
  // the owned ones open, the unbought ones locked), then "Buy slot N
  // (<cost>)" -- or, with every slot bought, a dimmed "All slots owned" tag
  // (the same dimmed-current convention every guardian panel's "(active)"
  // tag uses). Sharing the button's row is what keeps the ladder from costing
  // the list a row at the largest text-size preset; where the full label and
  // the diamonds would not fit the column side by side, the label drops to
  // its short form. Rendered into chromeBlock with the way out, since both sit
  // under the list and are laid out together.
  const renderSlotRow = (used: number, slots: number, tokens: number, atY: number): number => {
    const full = slots >= PASSIVE_MAX_SLOTS;
    const cost = full ? 0 : PASSIVE_SLOT_COSTS[slots];
    const pipsW = slotPipsWidth(PASSIVE_MAX_SLOTS, pipR);
    const gap = 8;
    const room = columns.leftColW - pipsW - gap;
    const onClick = () => {
      if (!full && !inPressGrace()) buySlot(scene);
    };
    const labels = full ? ['All slots owned', 'All owned'] : [say('Buy slot {n} ({cost})', { n: slots + 1, cost }), say('Buy ({cost})', { cost })];
    let btn = scene.addDialogueButtonAt(chromeBlock, 0, atY, labels[0], onClick, columns.leftColW, slotButtonPx);
    if (btn.width > room) {
      btn.destroy();
      btn = scene.addDialogueButtonAt(chromeBlock, 0, atY, labels[1], onClick, columns.leftColW, slotButtonPx);
    }
    const left = columns.leftX + columns.leftColW / 2 - (pipsW + gap + btn.width) / 2;
    btn.setX(left + pipsW + gap + btn.width / 2);
    chromeBlock.add(
      makeSlotPips(scene, slotMeterStates(used, slots, PASSIVE_MAX_SLOTS), pipR).setPosition(left + pipsW / 2, atY + btn.height / 2)
    );
    if (full || tokens < cost) btn.setAlpha(0.5);
    return atY + btn.height;
  };

  const registry = scene.game.registry;
  const active = activePassiveIds(registry, OWNER);
  const tokens = (registry.get('qumatessence') as number) || 0;

  const unlocked = (registry.get('passivesUnlocked') as string[]) ?? [];
  const statusOf = (id: string) => {
    const { slots, cost } = PASSIVES[id];
    return unlocked.includes(id)
      ? passiveStanding(registry, id).status
      : sayCount(slots, 'Costs {cost} qumatessence to learn. Takes {n} slot.', 'Costs {cost} qumatessence to learn. Takes {n} slots.', { cost });
  };
  const labelOf = (id: string) => say(!unlocked.includes(id) ? 'Learn {name}' : active.includes(id) ? 'Set {name} aside' : 'Make {name} active', { name: PASSIVES[id].name });
  standStill(scene, container, columns, columnsTop + DETAIL_STAGE_H, () =>
    FRANKLIN_PASSIVE_IDS.map((id) => ({ lines: [nameLine(scene, PASSIVES[id].name), noteLine(scene, PASSIVES[id].description)], status: statusOf(id), label: labelOf(id) }))
  );

  const drawDetail = (less: number): number => {
    const id = preview;
    const passive = PASSIVES[id];
    const name = passive.name;
    const isLearned = unlocked.includes(id);
    const isActive = active.includes(id);

    let rightY = columnsTop;
    rightY = renderPassiveDetailHeader(
      scene,
      detailBlock,
      scene.playerMaterial,
      name,
      isActive ? active : [id],
      isActive ? 1 : 0.45,
      columns.rightColCenterX,
      rightY,
      columns.rightColW,
      undefined,
      DETAIL_STAGE_H - less
    );

    const descText = scene.add
      .text(columns.rightColCenterX, rightY, passive.description, {
        fontSize: `${notePx(scene, 11, 1.2)}px`,
        color: REFERENCE_BLUE_GREY_HEX,
        align: 'center',
        wordWrap: { width: columns.rightColW },
      })
      .setOrigin(0.5, 0);
    detailBlock.add(descText);
    rightY += descText.height + 6;

    const { tooFewSlots } = passiveStanding(registry, id);
    rightY = renderStatusAndConfirm({
      scene,
      container: detailBlock,
      columns,
      y: rightY,
      status: statusOf(id),
      confirm: {
        label: labelOf(id),
        onClick: () => {
          if (!isLearned) buyPassive(scene, id, passive.cost);
          else if (isActive) deactivatePassive(scene, id);
          else if (!tooFewSlots) activatePassive(scene, id);
        },
        dimmed: (!isLearned && tokens < passive.cost) || (isLearned && !isActive && tooFewSlots),
      },
    });
    return rightY;
  };

  const renderDetail = () => {
    killTweensDeep(scene, detailBlock);
    detailBlock.removeAll(true);
    chromeBlock.removeAll(true);

    const rightY = drawPane(scene, detailBlock, drawDetail);
    const slotBottom = renderSlotRow(passiveSlotsUsed(active), passiveSlotCount(registry, OWNER), tokens, listResult.bottom + 6);
    const columnsBottom = renderWayOut(scene, chromeBlock, columns, slotBottom, rightY, () => scene.closeDialogue(), 4);
    insertColumnDivider(scene, chromeBlock, columns.dividerX, columnsTop, columnsBottom);
    const panelHeight = columnsBottom + 14 - top;
    const panel = addPanelFrame(scene, CANVAS_W / 2, top + panelHeight / 2, panelWidth, panelHeight, MENU_BORDER);
    chromeBlock.addAt(panel, 0);
  };
  renderDetail();
}

function writeActive(registry: Registry, ids: string[]) {
  registry.set('activePassivesByOwner', { ...((registry.get('activePassivesByOwner') as ActivePassivesByOwner) ?? {}), [OWNER]: ids });
}

// Fills the free slots, or, when they are not enough, sets the
// oldest-equipped passives aside until they are (displacedBy above -- the
// same list the status line named before the click). Never called with a
// passive that needs more slots than the crystal owns (its button is inert).
export function makePassiveActive(registry: Registry, id: string) {
  const active = activePassiveIds(registry, OWNER);
  const displaced = new Set(displacedBy(id, active, passiveSlotCount(registry, OWNER)));
  writeActive(registry, [...active.filter((a) => a !== id && !displaced.has(a)), id]);
}

export function setPassiveAside(registry: Registry, id: string) {
  writeActive(
    registry,
    activePassiveIds(registry, OWNER).filter((a) => a !== id)
  );
}

// Every button here that changes something leaves another one in its own place
// ("Learn" becomes "Set aside", slot 1 becomes slot 2), so the rebuilt panel
// opens under the grace that a double click's second press falls in.
function reopen(scene: GuardianPanelHost) {
  scene.refreshPlayerCrystal();
  persistFromRegistry(scene.game.registry);
  destroyPanel(scene);
  showFranklinPanel(scene);
  armPressGrace();
}

function buyPassive(scene: GuardianPanelHost, id: string, cost: number) {
  if ((scene.game.registry.get('qumatessence') as number) < cost) return;
  scene.qumatessence -= cost;
  scene.game.registry.set('qumatessence', scene.qumatessence);
  setQumatessence(scene.tokenText, scene.qumatessence);
  const unlocked = (scene.game.registry.get('passivesUnlocked') as string[]) ?? [];
  scene.game.registry.set('passivesUnlocked', [...unlocked, id]);
  // A purchase that fits in the free slots goes straight into them --
  // "picked by talking to Franklin" happens right here, in this same
  // conversation, so there's no dead-purchase state where a freshly bought
  // passive shows up nowhere in battle. One that doesn't fit doesn't: which
  // active passive to give up (or which slot to buy) is the player's own
  // explicit click.
  const active = activePassiveIds(scene.game.registry, OWNER);
  if (passiveSlotsUsed(active) + PASSIVES[id].slots <= passiveSlotCount(scene.game.registry, OWNER)) writeActive(scene.game.registry, [...active, id]);
  reopen(scene);
}

function activatePassive(scene: GuardianPanelHost, id: string) {
  makePassiveActive(scene.game.registry, id);
  reopen(scene);
}

function deactivatePassive(scene: GuardianPanelHost, id: string) {
  setPassiveAside(scene.game.registry, id);
  reopen(scene);
}

function buySlot(scene: GuardianPanelHost) {
  const slots = passiveSlotCount(scene.game.registry, OWNER);
  if (slots >= PASSIVE_MAX_SLOTS) return;
  const cost = PASSIVE_SLOT_COSTS[slots];
  if ((scene.game.registry.get('qumatessence') as number) < cost) return;
  scene.qumatessence -= cost;
  scene.game.registry.set('qumatessence', scene.qumatessence);
  setQumatessence(scene.tokenText, scene.qumatessence);
  const byOwner = { ...((scene.game.registry.get('passiveSlotsByOwner') as PassiveSlotsByOwner) ?? {}) };
  byOwner[OWNER] = slots + 1;
  scene.game.registry.set('passiveSlotsByOwner', byOwner);
  reopen(scene);
}
