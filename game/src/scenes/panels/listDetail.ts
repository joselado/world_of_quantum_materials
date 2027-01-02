import Phaser from 'phaser';
import { capitals, composed, language, say, tr } from '../../i18n';
import { makeMoveIcon } from '../../art/moveIcons';
import { addQumatessenceIcon } from '../../ui/qumatessence';
import type { GuardianPanelHost } from '../OverworldScene';
import { killTweensDeep, makeCrystal } from '../../art/crystals';
import type { DopantLook } from '../../art/crystals';
import { CANVAS_H, CANVAS_W } from '../../art/perspective';
import { startMoveEffectPreview, stopMoveEffectPreview, type PreviewClipRect } from '../../art/moveEffectPreview';
import { addPassiveHalos } from '../../art/passiveHalos';
import { addScreeningAura } from '../../art/screeningAuras';
import { PLAYER_CRYSTAL_SIZE, PLAYER_HEAD_RISE } from '../battle/hud';
import { MOVES, effectiveMovePower, materialDisplayName, getPlayerDopantLook, quasiparticleLabel, tunedMoveDisplayName } from '../../data/materials';
import type { KondoCloud, MoveLevel } from '../../data/materials';
import type { Material, MoveClass } from '../../data/types';
import type { AttackShape } from '../../audio/sfx';
import { fontPx, fontScale, LIST_OPEN, measureOnly, TURN_BACK, TURN_ON } from '../../ui/text';
import { fingerHeight, forFinger, notePx } from '../../ui/touch';
import { isHandheldDevice } from '../../data/settings';
import { inPressGrace } from '../../ui/pressGrace';
import { MENU_BORDER, GOLD_ACCENT_HEX, REFERENCE_BLUE_GREY_HEX, ON_BUTTON, ON_CHOSEN, PLATE_BUTTON, PLATE_CHOSEN, PLATE_IDLE } from '../../ui/theme';
import { keepsKeyLight, passedByKeys } from '../../ui/keyLight';
import { makePrimary } from '../../ui/plates';
import { addPanelFrame } from '../../ui/waveFrame';

// Shared two-column "list+detail" scaffolding (STYLE.md's "List+detail
// panels"): a left column of paginated, clickable candidate-name rows and a
// right column showing whichever row is currently selected in more detail.
// Originally Qumatex's own layout (HubScene.renderMaterialdexPanel, which
// now calls into renderListColumn/listDetailColumns/fitListLabel here rather
// than keeping its own copy), reused by Dresselhaus's transmute step,
// Anderson's host-pick step, Majorana's own browse-by-hybrid-result step, and
// Noether's Moves tab (scenes/panels/dresselhaus.ts, anderson.ts,
// majorana.ts, noether.ts). The right/detail column stays a per-call-site
// render everywhere -- Qumatex's own pane additionally masks an undiscovered
// entry and appends a physics blurb, while a guardian's pane shows a
// cost/status line and a commit button -- renderDetailCrystalHeader below
// (the crystal-render-plus-name block a crystal-picking guardian's detail
// pane opens with), renderMoveDetailHeader (the looping-animation-plus-name
// block an attack move-picking guardian's detail pane opens with),
// renderSelfBuffMoveDetailHeader (the same idea over a rendered player
// crystal, for a self-buff move -- Kondo's panel), and
// renderPassiveDetailHeader (the player crystal again, wearing a passive's
// ground halo -- Franklin's panel) are four shared detail-pane openers, and
// renderStatusAndConfirm
// is the shared cost/status-line-plus-confirm-button tail every guardian
// panel's pane closes with. Landau's and Skłodowska-Curie's panels
// (scenes/panels/landau.ts/sklodowskaCurie.ts) browse through this same
// scaffolding even though each has only two fixed moves rather than a real
// candidate list: two rows in a left column and one full-width pane cost far
// less height than two half-width panes side by side, and it means every
// guardian who sells a move is read the same way.
//
// A browsed panel's preview click is a *scoped update*, not a panel
// rebuild: the caller keeps its avatar/intro/list rows on screen, moves the
// highlight with renderListColumn's own setSelectedId (below), and
// re-renders only its detail pane and the divider/way-out/panel-background
// chrome whose height depends on it. Committing (a purchase, a
// transmutation, a page flip) still tears the panel down and calls
// showXPanel again, since those change what the list itself shows.

export const LIST_DETAIL_PANEL_W = 720;

// Tears down whichever panel container is currently open, ahead of a
// showXPanel() call that rebuilds it (a page flip, a purchase, a
// transmutation). Phaser's own destroy() reclaims the GameObjects but
// leaves every tween still targeting them running, and a panel is full of
// infinitely-repeating ones -- the guardian avatar's bob, makeCrystal's
// per-shard sparkles, a hybrid halo's glow, Bloch's selection-ring pulse --
// so a plain `dialogueContainer?.destroy(true)` leaks one more set of them
// on every rebuild, forever. Every panel rebuild goes through here instead.
export function destroyPanel(scene: GuardianPanelHost) {
  if (!scene.dialogueContainer) return;
  killTweensDeep(scene, scene.dialogueContainer);
  scene.dialogueContainer.destroy(true);
  scene.dialogueContainer = undefined;
}

// The button that leaves a panel. A guardian's Farewell and the Close of a station of the Lab
// have the bottom right corner of the panel, so the left column is all list. "Step back" only
// turns the map page of the cliff back to its first one, and stands under the rows.
export type WayOut = 'Farewell' | 'Close' | 'Step back';
const inCorner = (wayOut: WayOut) => wayOut !== 'Step back';

export interface ListDetailColumns {
  wayOut: WayOut;
  // What stands at the foot of the pane beside a way out in the corner, such as the status
  // line and the button of renderStatusAndConfirm, which renderWayOut sets down with it.
  foot: { y: number }[];
  // Where the columns end whatever row is chosen, so that the way out stands still while one
  // goes through the list: the whole height for a list of several pages (renderListColumn),
  // and the tallest pane for a shorter one (standStill).
  floor?: number;
  leftX: number;
  leftColW: number;
  dividerX: number;
  rightColLeft: number;
  rightColRight: number;
  rightColW: number;
  rightColCenterX: number;
}

// Column geometry for a LIST_DETAIL_PANEL_W-wide panel whose left edge sits
// at `panelLeft` -- one fixed set of margins shared by every list+detail
// panel rather than each caller hand-tuning its own.
export function listDetailColumns(panelLeft: number, wayOut: WayOut = 'Close'): ListDetailColumns {
  const leftX = panelLeft + 18;
  const leftColW = 200;
  const dividerX = leftX + leftColW + 16;
  const rightColLeft = dividerX + 16;
  const rightColRight = panelLeft + LIST_DETAIL_PANEL_W - 18;
  const rightColW = rightColRight - rightColLeft;
  const rightColCenterX = rightColLeft + rightColW / 2;
  return { wayOut, foot: [], leftX, leftColW, dividerX, rightColLeft, rightColRight, rightColW, rightColCenterX };
}

// The detail pane's own art block -- a crystal render, a looping battle-effect
// animation, or a player crystal with a self-buff ring around it -- is a fixed
// height regardless of the text-size setting ("art, not text", STYLE.md), so a
// pane's height stays predictable across presets. Sized against the vertical
// budget a list+detail panel has with its way out in the last row of a column
// (renderWayOut below) rather than in a full-width row under both columns. This
// is the block height every opener uses unless its caller asks for another
// (TUNED_MOVE_STAGE_H below), and the one that gives way where a pane would leave
// the screen (drawPane below).
export const DETAIL_STAGE_H = 104;
// The taller stage the two tunable-move panels use (Landau's Analytic pair,
// Skłodowska-Curie's Ultimate pair -- scenes/panels/landau.ts,
// sklodowskaCurie.ts), whose pane holds nothing else but a few short lines.
// Every other opener stays on DETAIL_STAGE_H.
export const TUNED_MOVE_STAGE_H = 144;
// The crystal drawn inside that block, and the cap on the name text beneath
// it. Both are shared across the three openers so a crystal-browsing pane and
// a move-browsing pane read at the same weight.
export const DETAIL_CRYSTAL_SIZE = 44;
// Font-scale ceiling for a detail pane's own name heading, shared by the
// openers below and by a pane that renders its heading itself because it has
// no art block to open with (Noether's Stats tab, scenes/panels/noether.ts).
export const DETAIL_NAME_CAP = 1.45;
// The floor renderStatusAndConfirm's confirm button shrinks to where it has a line of
// its own and its label would otherwise wrap: 13px at preset 1, held here at the Normal
// preset's size on both larger presets.
export const CONFIRM_FLOOR_SCALE = 1.3;
// Between the confirm button and a way out in the corner, so that a finger takes the one it means.
const BESIDE_WAY_OUT = 20;
// Between the lines of a confirm button that has two.
const CONFIRM_LEADING = -5;
// The lowest that what stands in a column may reach, with the panel's own margin under it.
export const PANE_FLOOR = CANVAS_H - 20;

// Draws what a pane holds and gives back where it ends. Where that is off the screen, as it
// can be at the largest text with a button on two lines, it is drawn once more with a
// picture that is lower by as much (`less`): the words keep their size.
export function drawPane(scene: Phaser.Scene, pane: Phaser.GameObjects.Container, draw: (less: number) => number): number {
  const bottom = draw(0);
  if (bottom <= PANE_FLOOR) return bottom;
  killTweensDeep(scene, pane);
  pane.removeAll(true);
  return draw(Math.ceil(bottom - PANE_FLOOR));
}

// A move preview is a real battle effect, composed against the whole arena: a
// beam falls in from above the top of the field, an eruption throws debris
// well past where it lands. Played inside a panel it would reach across the
// panel and the room behind it, so the stage block above is a *stage* in the
// literal sense -- the effect is clipped to it (art/attackFx.ts's
// `setPreviewClip`) and the block is drawn as a recessed, bordered pane so
// the clip reads as a screen the demonstration is playing on rather than art
// cut off at nothing. Inset from the column's full width so the two columns of
// a two-up panel keep a visible gap between their stages.
const STAGE_INSET_X = 8;
const STAGE_FILL: [string, string] = ['#0b0d1e', '#05060f'];
const STAGE_GAP = 6;

// The rectangle a pane's preview plays inside, in canvas coordinates, plus the
// frame drawn around it. Also the stage of a page's picture at the Tutorial station.
// Returned so the caller can hand the same rect to
// `startMoveEffectPreview` -- one source of truth for where the stage is, so
// the frame the player sees and the clip the effect obeys can never disagree.
export function drawPreviewStage(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  centerX: number,
  y: number,
  colW: number,
  stageH: number
): PreviewClipRect {
  const width = Math.max(40, colW - STAGE_INSET_X * 2);
  // The name under the stage starts at `y + stageH`, so the frame ends a
  // little above it.
  const height = stageH - STAGE_GAP;
  const rect = { x: centerX - width / 2, y, width, height };
  const frame = addPanelFrame(scene, centerX, y + height / 2, width, height, MENU_BORDER, { fill: STAGE_FILL, radius: 10 });
  container.add(frame);
  return rect;
}

// How far a list with signs may be set below the preset's size.
const SIGNED_ROW_MIN = 0.66;

// Trims a row's already-rendered label down to `maxWidth` (appending an
// ellipsis) rather than wrapping it -- wrapping would make row heights
// uneven, breaking the uniform-row-height page-fit math renderListColumn
// relies on. Checked against the text object's own measured `.width` (so it
// accounts for the current font-scale preset) rather than a fixed character
// count. Where the start that is left is also the start of one of the `others`,
// the two would read the same, so the row is cut in the middle of `name` and
// keeps its last word: "Tantalum Dis… (1T)" beside "Tantalum Dis… (1H)".
// A row that is cut comes back undrawn: what the caller gives it next, its
// padding and its fixed size, draws it.
export function fitListLabel(rowText: Phaser.GameObjects.Text, label: string, maxWidth: number, others: string[] = [], name = label) {
  if (rowText.width <= maxWidth) return;
  measureOnly(rowText);
  cutLabel(rowText, tr(label), maxWidth, others, tr(name));
  delete (rowText as { updateText?: unknown }).updateText;
}

function cutLabel(rowText: Phaser.GameObjects.Text, label: string, maxWidth: number, others: string[], name: string) {
  let trimmed = label;
  while (trimmed.length > 1 && rowText.width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
    rowText.setText(`${trimmed}…`);
  }
  if (!others.some((other) => other !== label && other.startsWith(trimmed))) return;
  const ending = rowText.text;
  const last = name.slice(name.lastIndexOf(' '));
  for (let start = name.slice(0, -last.length); start.length > 3; start = start.slice(0, -1)) {
    rowText.setText(`${start.trimEnd()}…${last}`);
    if (rowText.width <= maxWidth) return;
  }
  rowText.setText(ending);
}

// The label of a row that names a move the player carries (Feynman's list, the
// Lab's Moves station): the tuned name without its level prefix. The prefix is
// the same word on every row of a well-leveled save, and at the largest
// text-size preset it alone fills the 200px column, trimming every row to an
// identical "Infinite ...". The pane beside the list has the width for the
// full leveled name. A Kondo cloud has no quasiparticle to be tuned to, so it
// goes by its own name.
export function carriedMoveRowLabel(scene: Phaser.Scene, moveId: string): string {
  const move = MOVES[moveId];
  return move.class === 'screening' ? move.name : tunedMoveDisplayName(scene.game.registry, moveId);
}

// Same small text-button look every dialogue button in the game uses
// (OverworldScene.addDialogueButtonAt/HubScene.addButton) -- its own tiny
// copy here rather than a dependency on GuardianPanelHost, since this module
// is called with a plain Phaser.Scene (Qumatex's own left column predates
// that interface).
function addColumnButton(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  x: number,
  y: number,
  label: string,
  onClick: () => void
): Phaser.GameObjects.Text {
  const btn = scene.add
    .text(x, y, label, {
      fontSize: fontPx(scene, 10),
      color: ON_BUTTON,
      backgroundColor: PLATE_BUTTON,
      padding: { x: 8, y: 4 },
      align: 'center',
    })
    .setOrigin(0.5, 0)
    .setInteractive({ useHandCursor: true })
    .on('pointerdown', onClick);
  container.add(btn);
  return btn;
}

// Given as the `page` of a list, opens the page that holds the selected row,
// for a panel that comes back after its list was reordered or has another
// number of rows on a page.
export const PAGE_OF_SELECTED = -1;

export interface RenderListColumnParams<T> {
  scene: Phaser.Scene;
  container: Phaser.GameObjects.Container;
  x: number;
  y: number;
  width: number;
  items: T[];
  idFor: (item: T) => string;
  labelFor: (item: T) => string;
  // The name in the label where it holds more than one, for a row that has to
  // be cut in the middle (fitListLabel).
  nameFor?: (item: T) => string;
  // Unselected-row text color -- defaults to the ordinary list blue-grey;
  // Qumatex's own undiscovered rows dim further via this hook.
  colorFor?: (item: T) => string;
  selectedId: string | null;
  page: number;
  onPageChange: (page: number) => void;
  onSelect: (item: T) => void;
  emptyText?: string;
  // The columns of the panel. A way out that stands in this one takes a row from the list.
  columns: ListDetailColumns;
  // Height the caller still needs below this column, on top of the way out
  // the fit already reserves for -- a category heading rendered under
  // the rows (Noether's own two-section list, renderShopCategories below) is
  // the case, since a page that fits right up to the foot would push it off
  // the canvas.
  reserveBelow?: number;
  // An icon group drawn at a row's right edge -- Franklin's slot diamonds
  // (art/slotIcons.ts) are the case. `width` is taken out of the label's own
  // fit so the two never overlap, and `build` returns the group centered on
  // the point it is given. Not interactive, so a click on it still lands on
  // the row beneath.
  badgeFor?: (item: T) => { width: number; build: (cx: number, cy: number) => Phaser.GameObjects.GameObject } | null;
  // The quasiparticle whose sign (art/moveIcons.ts) stands before the row's
  // label, for a list of moves or of quasiparticles.
  signFor?: (item: T) => MoveClass;
}

export interface RenderListColumnResult {
  bottom: number;
  page: number;
  // Moves the chosen plate to a different row by restyling the
  // rows already on screen, without rebuilding the column. A preview-only
  // row click uses this together with a scoped detail-pane re-render (see
  // CODEMAP's "scoped update" convention) rather than tearing the whole
  // panel down and running showXPanel again. Row heights are fixed
  // (setFixedSize below), so nothing above or below needs re-measuring.
  setSelectedId: (id: string | null) => void;
}

// The height of one row of a list with the gap under it, at the player's text size.
export function listRowHeight(scene: Phaser.Scene): { rowH: number; slack: number } {
  const sample = scene.add.text(-1000, -1000, 'Sample', { fontSize: fontPx(scene, 12), padding: { x: 8, y: 4 } });
  const rowH = fingerHeight(sample.height) + 4;
  const slack = rowH - 4 - sample.height;
  sample.destroy();
  return { rowH, slack };
}

// One row, as tall as a row of a list: back, where one is, and on. The two arrows
// are plates as wide as `width` spares them, since their signs are small.
export function addPageTurns(scene: Phaser.Scene, container: Phaser.GameObjects.Container, x: number, y: number, width: number, page: number, pages: number, onPage: (page: number) => void): Phaser.GameObjects.Text[] {
  const { rowH } = listRowHeight(scene);
  const turnW = Math.round(width * 0.31);
  const turn = (sign: string, cx: number, to: number) => {
    const btn = addColumnButton(scene, container, cx, y, sign, () => {
      if (to >= 0 && to < pages && !inPressGrace()) onPage(to);
    });
    const above = 4 + Math.round((rowH - 4 - btn.height) / 2);
    btn.setPadding(8, above, 8, 0).setFixedSize(turnW, rowH - 4);
    (btn.input!.hitArea as Phaser.Geom.Rectangle).setTo(0, 0, turnW, rowH - 4);
    if (to < 0 || to >= pages) btn.setAlpha(0.35);
    return btn;
  };
  const turns = [turn(TURN_BACK, x + turnW / 2, page - 1), turn(TURN_ON, x + width - turnW / 2, page + 1)];
  const where = scene.add
    .text(x + width / 2, y + (rowH - 4) / 2, `${page + 1}/${pages}`, { fontSize: fontPx(scene, 10), color: REFERENCE_BLUE_GREY_HEX })
    .setOrigin(0.5, 0.5);
  container.add(where);
  return [...turns, where];
}

// Renders the left "candidate name" column: as many rows as fit above the
// panel's own trailing content. A selected row stands on the chosen plate; Prev/Next/Page-N/M
// controls appear only once the filtered list outgrows one page.
// `selectedId`/`idFor` identify the current selection by the item's own
// stable id (a crystal's name) rather than a list/page index, so the
// highlighted row survives a page flip.
export function renderListColumn<T>(params: RenderListColumnParams<T>): RenderListColumnResult {
  const {
    scene,
    container,
    x,
    y: columnsTop,
    width,
    items,
    idFor,
    labelFor,
    nameFor,
    colorFor,
    selectedId,
    page,
    onPageChange,
    onSelect,
    emptyText,
    columns,
    reserveBelow,
    badgeFor,
    signFor,
  } = params;

  keepsKeyLight(container);
  // `slack` is what the row is higher than its label asks for, half of it on each side.
  const { rowH, slack } = listRowHeight(scene);
  // The margin of the panel, and a way out beneath the rows with the gap over it: one row.
  const reservedTail = 24 + (inCorner(columns.wayOut) ? 0 : rowH);
  const reservedControls = rowH + 4;
  const available = CANVAS_H - columnsTop - reservedTail - (reserveBelow ?? 0);
  // The row that turns the page only exists once the list actually
  // outgrows one page, so its room is only taken out of the budget
  // when it is going to be there. Reserving it unconditionally is
  // self-fulfilling: a list that would fit whole in the space the row
  // takes gets paginated *into* needing it, which is how three stats ended
  // up spread over two pages at the largest text-size preset.
  const fitWhole = Math.max(1, Math.floor(available / rowH));
  const fitPerPage = items.length <= fitWhole ? fitWhole : Math.max(1, Math.floor((available - reservedControls) / rowH));
  const totalPages = Math.max(1, Math.ceil(items.length / fitPerPage));
  const wantedPage = page === PAGE_OF_SELECTED ? Math.floor(items.findIndex((item) => idFor(item) === selectedId) / fitPerPage) : page;
  const clampedPage = Phaser.Math.Clamp(wantedPage, 0, totalPages - 1);
  const pageItems = items.slice(clampedPage * fitPerPage, clampedPage * fitPerPage + fitPerPage);

  // As they are drawn: a row is measured, cut and told apart from its
  // neighbours by the words on it.
  const shownLabels = items.map((item) => tr(labelFor(item)));
  const signSize = Math.min(20, Math.round(14 * fontScale(scene)));
  // A sign takes room from the name beside it, so a list with signs is set
  // smaller, all rows alike, before any name is cut (fitListLabel).
  const presetPx = parseFloat(fontPx(scene, 12));
  const padLeft = signFor ? 8 + signSize + 6 : 8;
  let rowPx = presetPx;
  if (signFor) {
    // The size is stepped down on one long name at a time and not on the whole
    // list at every size.
    const probe = measureOnly(scene.add.text(-1000, -1000, '', { fontSize: `${rowPx}px` }));
    const room = width - padLeft - 12;
    for (const label of [...shownLabels].sort((a, b) => b.length - a.length)) {
      probe.setText(label);
      while (rowPx > SIGNED_ROW_MIN * presetPx && probe.width > room) probe.setFontSize(`${(rowPx -= 1)}px`);
    }
    probe.destroy();
  }
  const padTop = 4 + Math.floor(slack / 2) + Math.round(0.47 * (presetPx - rowPx));
  const rows: { id: string; text: Phaser.GameObjects.Text; baseColor: string; selected: boolean }[] = [];
  const labels = shownLabels;
  let rowY = columnsTop;
  if (pageItems.length === 0) {
    const empty = scene.add
      .text(x, rowY, emptyText ?? 'Nothing to show.', {
        fontSize: fontPx(scene, 11),
        color: REFERENCE_BLUE_GREY_HEX,
        wordWrap: { width },
      })
      .setOrigin(0, 0);
    container.add(empty);
    rowY += empty.height + 4;
  }
  for (const item of pageItems) {
    const id = idFor(item);
    const selected = id === selectedId;
    const label = labelFor(item);
    const baseColor = colorFor?.(item) ?? '#cfd8ff';
    const rowText = scene.add
      .text(x, rowY, label, {
        fontSize: `${rowPx}px`,
        color: selected ? ON_CHOSEN : baseColor,
        backgroundColor: selected ? PLATE_CHOSEN : PLATE_IDLE,
        padding: { left: padLeft, right: 8, top: padTop, bottom: 4 },
      })
      .setOrigin(0, 0);
    rows.push({ id, text: rowText, baseColor, selected });
    const badge = badgeFor?.(item) ?? null;
    // Trim against the text's own natural (unfixed) width first --
    // setFixedSize below pins .width to the row's uniform box size, which
    // would make every row (even a short one) read as overflowing.
    fitListLabel(rowText, label, width - 4 - (badge ? badge.width + 6 : 0), labels, nameFor?.(item));
    rowText
      .setFixedSize(width, rowH - 4)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => !inPressGrace() && onSelect(item));
    container.add(rowText);
    if (signFor) container.add(makeMoveIcon(scene, signFor(item), signSize, x + 8 + signSize / 2, rowY + (rowH - 4) / 2));
    if (badge) container.add(badge.build(x + width - 8 - badge.width / 2, rowY + (rowH - 4) / 2));
    rowY += rowH;
  }
  if (totalPages > 1) {
    // Under a full page on every page, so that the arrows stay under the finger.
    rowY = columnsTop + fitPerPage * rowH;
    columns.floor = PANE_FLOOR;
    addPageTurns(scene, container, x, rowY, width, clampedPage, totalPages, onPageChange);
    rowY += rowH;
  }
  const setSelectedId = (id: string | null) => {
    for (const row of rows) {
      const selected = row.id === id;
      if (row.selected === selected) continue;
      row.selected = selected;
      // Each setter of a Text draws it, so one colour is only noted and comes
      // with the other.
      row.text.style.color = selected ? ON_CHOSEN : row.baseColor;
      row.text.setBackgroundColor(selected ? PLATE_CHOSEN : PLATE_IDLE);
    }
  };
  return { bottom: rowY, page: clampedPage, setSelectedId };
}

// A two-level left column: headings the caller draws with this, and the open
// heading's own entries paginated under it by renderListColumn (indented by
// TREE_ENTRY_INDENT, so the column reads as two levels at a glance). Noether's
// panel splits what he sells into Moves and Stats this way, and Landau's and
// Skłodowska-Curie's split their two moves into one heading each, with that
// move's hostable quasiparticles as its entries.
//
// Headings are chrome, not list items, and that is the point: paginated as
// items, a second heading lands on page 2 at the largest text-size preset,
// where a page holds three or four rows, and the way to the other section
// would be a page flip away with nothing on screen saying so. An open list is
// told what a heading below it still needs through renderListColumn's own
// `reserveBelow`.
export const TREE_ENTRY_INDENT = 14;

export function renderTreeHeading(
  scene: GuardianPanelHost,
  container: Phaser.GameObjects.Container,
  columns: ListDetailColumns,
  y: number,
  label: string,
  open: boolean,
  onOpen: () => void
): number {
  const marker = open ? LIST_OPEN : TURN_ON;
  const heading = composed(`${marker} ${capitals(label)}`, `${marker} ${label.toUpperCase()}`);
  const row = scene.add
    .text(columns.leftX, y, heading, {
      fontSize: fontPx(scene, 12),
      fontStyle: 'bold',
      color: open ? ON_CHOSEN : REFERENCE_BLUE_GREY_HEX,
      backgroundColor: open ? PLATE_CHOSEN : PLATE_IDLE,
      padding: { x: 8, y: 4 },
    })
    .setOrigin(0, 0);
  // Trimmed to the column the same way a row's own label is, then given the
  // column's full width so open and closed headings line up as one stack --
  // a long move name (Skłodowska-Curie's own two are the longest headings in
  // the game) would otherwise run out past the chip at the largest text-size
  // preset.
  fitListLabel(row, heading, columns.leftColW - 16);
  forFinger(row).setFixedSize(columns.leftColW, 0);
  row
    .setInteractive({ useHandCursor: true })
    .on('pointerdown', () => {
      if (open || inPressGrace()) return;
      onOpen();
    });
  if (open) passedByKeys(row);
  container.add(row);
  return y + row.height + (isHandheldDevice() ? 0 : 2);
}

// Measured off a throwaway row rather than assumed, the same way
// renderListColumn sizes its own rows, so the room reserved for a closed
// heading tracks the text-size preset.
export function treeHeadingHeight(scene: GuardianPanelHost): number {
  const sample = scene.add.text(-1000, -1000, `${TURN_ON} SAMPLE`, { fontSize: fontPx(scene, 12), fontStyle: 'bold', padding: { x: 8, y: 4 } });
  const h = fingerHeight(sample.height) + (isHandheldDevice() ? 4 : 6);
  sample.destroy();
  return h;
}

// The button that leaves the panel. In the left column it stands under the rows, `gap` below
// `leftBottom`. In the corner it stands at the right edge of the panel, on one row with the
// foot of the pane (`columns.foot`), which goes down to it where the list is the longer
// column, and on a row of its own under a pane that has no foot. So it is in the same corner
// of every panel, and the confirm button, which never reaches over it, stays what the eye
// finds first. Gives back where the columns end, for the divider and the frame. A row that
// turns out taller than standStill expected moves the corner down once, and it stays there.
export function renderWayOut(
  scene: GuardianPanelHost,
  container: Phaser.GameObjects.Container,
  columns: ListDetailColumns,
  leftBottom: number,
  rightBottom: number,
  onClick: () => void,
  gap = 10
): number {
  const { wayOut, foot, leftX, leftColW, rightColRight } = columns;
  // It can stand where the button that opened the panel was.
  const btn = scene.addDialogueButtonAt(container, leftX + leftColW / 2, leftBottom + gap, wayOut, () => !inPressGrace() && onClick(), leftColW);
  if (inCorner(wayOut)) {
    const paneBottom = foot.length ? rightBottom : Math.min(PANE_FLOOR, rightBottom + gap + btn.height);
    const bottom = Math.max(leftBottom, paneBottom, columns.floor ?? 0);
    columns.floor = bottom;
    for (const part of foot) part.y += bottom - paneBottom;
    columns.foot = [];
    btn.setPosition(rightColRight - btn.width / 2, bottom - btn.height);
    return bottom;
  }
  // At the largest text under a finger three headings fill the column, and the gap over
  // the button gives way before the frame of the panel leaves the screen.
  btn.y -= Phaser.Math.Clamp(btn.y + btn.height - (CANVAS_H - 20), 0, 8);
  return Math.max(btn.y + btn.height, rightBottom);
}

// What a pane without a status line leaves free at its foot for a way out in the corner.
export function wayOutRoom(scene: GuardianPanelHost, container: Phaser.GameObjects.Container, columns: ListDetailColumns): number {
  return inCorner(columns.wayOut) ? wayOutSize(scene, container, columns).height + 10 : 0;
}

// What is free left of a way out in the corner, for what shares its row: the middle and the
// width, the width of what stays in the middle of the column, and how tall the button is.
export function besideWayOut(scene: GuardianPanelHost, container: Phaser.GameObjects.Container, columns: ListDetailColumns) {
  const { rightColLeft, rightColW } = columns;
  const { width, height } = wayOutSize(scene, container, columns);
  const room = rightColW - width - BESIDE_WAY_OUT;
  return { x: rightColLeft + room / 2, room, centred: rightColW - 2 * (width + BESIDE_WAY_OUT), height };
}

// Breaks a text so that it goes on beside the way out in the corner: the lines that come
// down to the button end before it. For a pane that is all text and may need the full height
// of the panel. `room` is the one of `besideWayOut` for a text set from the left, and its
// `centred` for one in the middle of the column.
export function aroundWayOut(columns: ListDetailColumns, { room, height }: { room: number; height: number }) {
  const top = PANE_FLOOR - height - 4;
  return (text: string, of: Phaser.GameObjects.Text): string[] => {
    const lineH = (of.style.getTextMetrics() as { fontSize: number }).fontSize + of.lineSpacing;
    const wide = (line: string) => of.context.measureText(line).width;
    const lines: string[] = [];
    let line = '';
    for (const word of text.split(' ')) {
      const longer = line ? `${line} ${word}` : word;
      const width = of.y + (lines.length + 1) * lineH > top ? room : columns.rightColW;
      if (line && wide(longer) > width) {
        lines.push(line);
        line = word;
      } else line = longer;
    }
    return [...lines, line];
  };
}

// What was measured on a throwaway button or foot, which is the same each time a panel
// opens or is drawn anew with the same words, text size and language.
const measured = new Map<string, unknown>();
function remembered<T>(scene: Phaser.Scene, what: string, measure: () => T): T {
  const key = `${language()} ${fontScale(scene)} ${isHandheldDevice()} ${what}`;
  if (!measured.has(key)) measured.set(key, measure());
  return measured.get(key) as T;
}

function wayOutSize(scene: GuardianPanelHost, container: Phaser.GameObjects.Container, { wayOut }: ListDetailColumns) {
  return remembered(scene, wayOut, () => {
    const sample = scene.addDialogueButtonAt(container, -1000, -1000, wayOut, () => {});
    const { width, height } = sample;
    sample.destroy();
    return { width, height };
  });
}

// The way out in the corner of a panel that has no columns.
export function toCorner(btn: Phaser.GameObjects.Text, panelWidth = LIST_DETAIL_PANEL_W): Phaser.GameObjects.Text {
  return btn.setX(CANVAS_W / 2 + panelWidth / 2 - 18 - btn.width / 2);
}

// Draws the vertical divider between the two columns, spanning from just
// above the columns' shared top down to the taller of their two measured
// bottoms -- inserted at container index 0 (below every row/button already
// added, above the panel background inserted afterward), same order Qumatex
// always used.
export function insertColumnDivider(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  dividerX: number,
  columnsTop: number,
  columnsBottom: number
) {
  const divider = scene.add.graphics();
  divider.lineStyle(1, 0x3a3a5c, 0.6);
  divider.lineBetween(dividerX, columnsTop - 4, dividerX, columnsBottom);
  container.addAt(divider, 0);
}

// Crystal-render-plus-name header for a guardian panel's detail pane --
// identical across Dresselhaus/Anderson/Majorana's crystal-pick steps (a
// real makeCrystal render, size 36, plus the compound's own display name),
// factored here rather than tripled across their three files. Font size
// capped the same way Franklin's own passive rows are (STYLE.md) -- these
// panels already stack an avatar/intro/step-label/two columns/footer, and an
// uncapped name at the largest text-size preset risks pushing the footer off
// the canvas. Qumatex's own detail pane (HubScene.renderMaterialdexPanel)
// stays separate since it additionally masks an undiscovered entry to "???"
// with a flat silhouette color and appends its own physics blurb --
// genuinely different content from a guardian's cost/status/commit-button
// pane.
// `opts.drawAs` renders a different crystal than the one `material` names,
// for a pane whose picture is the *result* of the choice rather than the
// choice itself -- Anderson's, which draws the player's own crystal carrying
// the browsed impurity while the name below still identifies the impurity
// being browsed. `opts.dopant` is the impurity that crystal is carrying.
// Both default off, so every other detail pane draws exactly its own
// `material` and nothing else.
export function renderDetailCrystalHeader(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  material: Material,
  centerX: number,
  y: number,
  rightColW: number,
  opts?: { drawAs?: Material; dopant?: DopantLook; stageH?: number; dress?: (crystal: Phaser.GameObjects.Container, size: number) => void }
): number {
  const drawn = opts?.drawAs ?? material;
  const crystal = makeCrystal(scene, DETAIL_CRYSTAL_SIZE, drawn.color, drawn.variant, {
    seed: drawn.name,
    hybrid: drawn.hybridParents,
    dopant: opts?.dopant,
  });
  opts?.dress?.(crystal, DETAIL_CRYSTAL_SIZE);
  const crystalBlockH = opts?.stageH ?? DETAIL_STAGE_H;
  crystal.setPosition(centerX, y + crystalBlockH / 2).setScale(Math.min(1, crystalBlockH / (2 * DETAIL_CRYSTAL_SIZE)));
  container.add(crystal);
  let ny = y + crystalBlockH;

  const nameScale = Math.min(fontScale(scene), DETAIL_NAME_CAP);
  const nameText = scene.add
    .text(centerX, ny, materialDisplayName(material), {
      fontSize: `${Math.round(14 * nameScale)}px`,
      color: '#ffffff',
      fontStyle: 'bold',
      align: 'center',
      wordWrap: { width: rightColW },
    })
    .setOrigin(0.5, 0);
  container.add(nameText);
  return ny + nameText.height + 6;
}

// Same "art block + name" shape renderDetailCrystalHeader above gives a
// crystal-pick panel's detail pane, but for a *move* -- the "art" is the
// move's own real battle-effect animation (art/moveEffectPreview.ts's
// startMoveEffectPreview), looping inside this block: a move whose real cast
// crosses the field demonstrates that whole beat here, the caster's windup
// on one side of the block, the flight, the impact on the other; one that
// summons itself where it lands plays on the block's centre. Shared by
// Feynman's move-leveling pane,
// Noether's Moves tab and Landau's/Skłodowska-Curie's own bespoke
// two-column panels (scenes/panels/noether.ts, landau.ts,
// sklodowskaCurie.ts -- Kondo's own self-buff moves use the sibling
// renderSelfBuffMoveDetailHeader below instead, since a self-buff needs a
// crystal rendered underneath the effect to read as buffing anything): each resolves its own
// move's current class/shape override (Noether: the move's own static
// class, no override; Landau/Curie: getTunedMoveClass plus
// ANALYTIC_SHAPES/ULTIMATE_SHAPES) and passes it in here rather than this
// module reaching into materials.ts/attackEffects.ts's per-move-id override
// tables itself. `level` (default 0) is the player's actual Feynman
// MoveLevel for this move (`getMoveLevel`) -- Noether's own unbought-move
// rows never carry one above 0 (leveling requires already owning the move),
// Landau's/Curie's pass their move's real level so a leveled Analytic/
// Ultimate move's preview escalates into the same multi-trigger cascade a
// real cast plays instead of always showing the flat unleveled loop.
// `displayName` doubles as the preview's `subject`: the chain restarts from
// the first frame whenever the caption changes (another move picked, a
// retune, a different carried level), and keeps its play in flight through
// a rebuild that changed nothing on the stage (a purchase, a page turn) --
// see startMoveEffectPreview. `previewKey` (default 'default', see
// art/moveEffectPreview.ts) distinguishes one call site's own preview chain
// from another's -- every caller here has exactly one detail pane open at a
// time and so never passes one.
export function renderMoveDetailHeader(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  displayName: string,
  moveClass: MoveClass,
  shapeOverride: AttackShape | undefined,
  centerX: number,
  y: number,
  rightColW: number,
  level: MoveLevel = 0,
  previewKey?: string,
  stageH: number = DETAIL_STAGE_H,
  // Plays something else on the stage than the move's own effect.
  play?: (clip: PreviewClipRect) => void
): number {
  const clip = drawPreviewStage(scene, container, centerX, y, rightColW, stageH);
  if (play) stopMoveEffectPreview(previewKey);
  if (play) play(clip);
  else startMoveEffectPreview(
    {
      scene,
      moveClass,
      shapeOverride,
      level,
      subject: displayName,
      at: { x: centerX, y: y + stageH / 2 },
      clip,
    },
    previewKey
  );
  let ny = y + stageH;

  const nameScale = Math.min(fontScale(scene), DETAIL_NAME_CAP);
  const nameText = scene.add
    .text(centerX, ny, displayName, {
      fontSize: `${Math.round(14 * nameScale)}px`,
      color: '#ffffff',
      fontStyle: 'bold',
      align: 'center',
      wordWrap: { width: rightColW },
    })
    .setOrigin(0.5, 0);
  container.add(nameText);
  return ny + nameText.height + 6;
}

// What a move is worth in a fight, under its name on every pane that has one:
// what carries it and the power its button in the menu shows.
export const moveFact = (registry: Phaser.Data.DataManager, moveId: string, moveClass: MoveClass): string =>
  say('{particle} carrier. Power {power}.', { particle: quasiparticleLabel(moveClass), power: Math.round(effectiveMovePower(registry, moveId)) });

// The same on a pane whose row and price name the carrier already.
export const powerFact = (registry: Phaser.Data.DataManager, moveId: string): string =>
  say('Power {power}.', { power: Math.round(effectiveMovePower(registry, moveId)) });

export function renderFactLine(scene: Phaser.Scene, container: Phaser.GameObjects.Container, fact: string, centerX: number, y: number, colW: number): number {
  const text = scene.add
    .text(centerX, y, fact, { fontSize: `${notePx(scene, 11, 1.2)}px`, color: GOLD_ACCENT_HEX, align: 'center', wordWrap: { width: colW } })
    .setOrigin(0.5, 0);
  container.add(text);
  return y + text.height;
}

export interface StatusAndConfirmParams {
  scene: GuardianPanelHost;
  container: Phaser.GameObjects.Container;
  columns: ListDetailColumns;
  y: number;
  // The cost/state line: what this row costs, that it's already unlocked,
  // that it's the form/world/technique the player is already on, etc.
  status: string;
  // Omitted when the previewed row has nothing to commit to -- Dresselhaus's
  // current form, Bloch's current or still-undiscovered world -- in which
  // case the status line stands alone.
  confirm?: {
    label: string;
    onClick: () => void;
    // Half-alpha "you can't do this right now" treatment: unaffordable, or
    // already the active choice. Never blocks the click itself -- the
    // handler's own guard does that, same as every other buy row.
    dimmed?: boolean;
  };
  // Font-scale ceiling for the status line. 1.2 everywhere except Anderson's
  // host-pick pane, which sits under two extra header lines of its own and
  // buys the room back here.
  statusCap?: number;
  // Gap between the status line and the confirm button. 6 everywhere except
  // Bloch's, the densest pane in the game (table + map + blurb + status +
  // button), where the 2px matters.
  gapAfterStatus?: number;
  // The y the bottom edge of a confirm button with a row of its own may not pass,
  // for a pane whose height is set by its own content rather than by the column
  // beside it (the map menu's): the button's font shrinks toward its floor until
  // the button fits above this line.
  maxBottom?: number;
}

// A status that opens with a price: the icon says what the number is of.
// Alone, it is a price tag and takes no full stop.
const PRICE = /^Costs (\d+) qumatessence(\.$)?/;
// In every language: a price has two digits at least, a count of slots or an epoch one.
const NAMES_PRICE = /\d\d/;

// The cost/status line plus its confirm button -- the tail every guardian's
// list+detail pane ends with, below whichever detail header (crystal, move,
// self-buff move) that pane opens with. Shared by Dresselhaus/Anderson/
// Majorana/Noether/Kondo/Bloch (scenes/panels/), which differ only in the
// wording, the affordability check, and what the button actually commits --
// none of which belongs here. Returns the y the pane continues at.
export function renderStatusAndConfirm(params: StatusAndConfirmParams): number {
  const { scene, container, columns, y, status, confirm, statusCap = 1.2, gapAfterStatus = 6, maxBottom } = params;
  const { rightColCenterX: centerX, rightColW: colW } = columns;
  // With the way out in the corner, the last of the two shares its row, in the middle of
  // the room left of it.
  const beside = inCorner(columns.wayOut) ? besideWayOut(scene, container, columns) : undefined;
  const { x: roomX, room } = beside ?? { x: centerX, room: colW };
  const [statusX, statusW] = confirm ? [centerX, colW] : [roomX, room];

  const statusText = scene.add
    .text(statusX, y, status.replace(PRICE, '$1'), {
      fontSize: `${notePx(scene, 11, statusCap)}px`,
      color: REFERENCE_BLUE_GREY_HEX,
      align: 'center',
      wordWrap: { width: statusW },
    })
    .setOrigin(0.5, 0);
  if (PRICE.test(status)) addQumatessenceIcon(statusText.setWordWrapWidth(statusW - 24));
  container.add(statusText);
  columns.foot = beside ? [statusText] : [];
  if (beside && !confirm) {
    const rowH = Math.max(statusText.height, beside.height);
    statusText.y += (rowH - statusText.height) / 2;
    return y + rowH;
  }
  let ny = y + statusText.height + gapAfterStatus;
  // The answer to a press that could do nothing: the line that says why swells for a
  // moment, and with a price the balance does too.
  const sayWhyNot = () => {
    const lines = NAMES_PRICE.test(status) ? [statusText, scene.tokenText] : [statusText];
    for (const line of lines) if (!scene.tweens.isTweening(line)) scene.tweens.add({ targets: line, scale: 1.12, duration: 110, yoyo: true, repeat: 1, ease: 'Sine.easeInOut' });
  };

  if (confirm) {
    // Drawn at the size every other dialogue button reads at (13px at preset 1, the way
    // out of the panel included). Beside the corner a label that is wider than the room goes
    // onto a second line, and only a word wider than the room is set smaller. In a pane with
    // a row of its own it is shrunk in whole-pixel steps until it is on one line, never below
    // CONFIRM_FLOOR_SCALE, and, where a pane passes maxBottom, until the button clears that
    // line. Measured on the button itself: setFontSize re-runs the wrap, and getWrappedText
    // reports the lines it produced.
    const fullPx = Math.round(13 * fontScale(scene));
    const floorPx = Math.round(13 * Math.min(fontScale(scene), CONFIRM_FLOOR_SCALE));
    const onClick = () => {
      if (inPressGrace()) return;
      confirm.onClick();
      if (confirm.dimmed && statusText.active) sayWhyNot();
    };
    const confirmBtn = makePrimary(scene.addDialogueButtonAt(container, roomX, ny, confirm.label, onClick, beside ? room - 20 : colW, `${fullPx}px`));
    if (beside) confirmBtn.setLineSpacing(CONFIRM_LEADING);
    const overruns = () =>
      beside
        ? confirmBtn.getWrappedText().length > 2 || confirmBtn.width > room
        : confirmBtn.getWrappedText().length > 1 || (maxBottom !== undefined && ny + confirmBtn.height > maxBottom);
    for (let px = fullPx - 1; px >= floorPx && overruns(); px -= 1) {
      // A label that gave up its second line gave up height with it.
      forFinger(confirmBtn.setFontSize(`${px}px`));
    }
    (confirmBtn.input!.hitArea as Phaser.Geom.Rectangle).setSize(confirmBtn.width, confirmBtn.height);
    if (confirm.dimmed) confirmBtn.setAlpha(0.5);
    columns.foot.push(...(beside ? [confirmBtn] : []));
    ny += Math.max(confirmBtn.height, beside?.height ?? 0);
  }
  return ny;
}

// One text of a pane, as far as its height goes.
export interface PaneLine {
  text: string;
  px: number;
  // What is left free under it.
  gap: number;
  bold?: boolean;
  leading?: number;
}
export interface Pane {
  lines: PaneLine[];
  // What else stands in it, in pixels, such as a row of buttons.
  more?: number;
  // The status line and the button of renderStatusAndConfirm.
  status?: string;
  label?: string;
}
export const nameLine = (scene: Phaser.Scene, text: string): PaneLine => ({ text, px: Math.round(14 * Math.min(fontScale(scene), DETAIL_NAME_CAP)), gap: 6, bold: true });
export const noteLine = (scene: Phaser.Scene, text: string, gap = 6): PaneLine => ({ text, px: notePx(scene, 11, 1.2), gap });

// Sets the floor of the columns to the tallest pane of a list on one page, so that Farewell
// and the lower edge of the panel stand still. Nothing is drawn for it: the texts are
// measured, in the language that is shown, and the foot is the one of the longest status and
// the longest button. `top` is where the first text of a pane stands, under its picture.
export function standStill(
  scene: GuardianPanelHost,
  container: Phaser.GameObjects.Container,
  columns: ListDetailColumns,
  top: number,
  panesOf: () => Pane[],
  foot: { statusCap?: number; gapAfterStatus?: number } = {}
) {
  if (columns.floor !== undefined) return;
  const panes = panesOf();
  if (panes.length === 0) return;
  const probes = new Map<string, Phaser.GameObjects.Text>();
  const height = ({ text, px, gap, bold, leading = 0 }: PaneLine) => {
    const key = `${px} ${bold} ${leading}`;
    let probe = probes.get(key);
    if (!probe) {
      probe = measureOnly(scene.add.text(0, 0, '', { fontSize: `${px}px`, fontStyle: bold ? 'bold' : 'normal', lineSpacing: leading, wordWrap: { width: columns.rightColW } })).setVisible(false);
      probes.set(key, probe);
    }
    return probe.setText(text).height + gap;
  };
  const words = Math.max(...panes.map(({ lines, more = 0 }) => lines.reduce((sum, line) => sum + height(line), more)));
  probes.forEach((probe) => probe.destroy());
  const longest = (texts: (string | undefined)[]) => texts.reduce<string>((a, b = '') => (tr(b).length > tr(a).length ? b : a), '');
  const sold = panes.filter((pane) => pane.label);
  const status = longest((sold.length ? sold : panes).map((pane) => pane.status));
  const label = longest(sold.map((pane) => pane.label));
  const end = status
    ? remembered(scene, [columns.wayOut, status, label, foot.statusCap, foot.gapAfterStatus].join('|'), () =>
        footHeight({ scene, columns, status, ...foot, confirm: label ? { label, onClick: () => {} } : undefined })
      )
    : wayOutRoom(scene, container, columns);
  columns.floor = Math.min(PANE_FLOOR, Math.ceil(top + words + end));
}

// How tall the foot of a pane is with this status and this button, for a pane that has to
// know it before it is drawn.
export function footHeight(params: Omit<StatusAndConfirmParams, 'container' | 'y'>): number {
  const { columns } = params;
  const { foot } = columns;
  const height = heightOf(params.scene, (container) => renderStatusAndConfirm({ ...params, container, y: 0 }));
  columns.foot = foot;
  return height;
}

// How tall something is that is drawn downward from 0.
export function heightOf(scene: Phaser.Scene, draw: (container: Phaser.GameObjects.Container) => number): number {
  const probe = scene.add.container(0, 0).setVisible(false);
  const height = draw(probe);
  probe.destroy(true);
  return height;
}

// Self-buff variant of renderMoveDetailHeader above, for the panes that show
// one of Kondo's five self-buff moves being *cast* (Feynman's move-leveling
// pane, the Lab's Moves station; Kondo's own panel shows the cloud a cast
// leaves instead, renderCloudDetailHeader below). A self-buff never travels
// from an attacker to a target the way an ordinary move does: BattleScene.resolveSelfBuff plays
// the real battle effect centered on the caster's own position, so the
// centred ring the preview draws is the whole effect rather than one half of
// it. What a self-buff pane needs
// beyond that is a crystal to center the ring *on* -- renderMoveDetailHeader
// above has no crystal render at all -- so this renders the player's own
// current crystal standing on a ground-shadow ellipse (the same makeCrystal
// call and shadow geometry Franklin's panel already established, see
// scenes/panels/franklin.ts's showFranklinPanel) with the move's effect
// looping around it, before the same name-text tail every detail header
// here uses. Not named after Kondo specifically so a future self-buff
// guardian's panel can reuse it. `level` (default 0) is the player's actual
// Feynman MoveLevel for this move (`getMoveLevel`), threaded through the
// same way renderMoveDetailHeader above threads its own, so a leveled
// self-buff previews the escalating multi-trigger cascade a real cast plays
// rather than the flat unleveled loop. `displayName` is the preview's
// `subject` here too, and it is what makes the switch between two of
// Kondo's moves visible at all: all five play the one screening ring, so
// only the caption tells the chain a different move was picked and the ring
// should rise again from its first frame.
export function renderSelfBuffMoveDetailHeader(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  material: Material,
  displayName: string,
  moveClass: MoveClass,
  centerX: number,
  y: number,
  rightColW: number,
  level: MoveLevel = 0
): number {
  const stageH = DETAIL_STAGE_H;
  const crystalSize = DETAIL_CRYSTAL_SIZE;
  const crystalCenterY = y + crystalSize;
  const shadowY = crystalCenterY + crystalSize * 0.85;
  const shadowRx = crystalSize * 1.18;
  const shadowRy = crystalSize * 0.27;

  // Stage first, so the crystal it is cast on stands inside it rather than
  // behind its backing.
  const clip = drawPreviewStage(scene, container, centerX, y, rightColW, stageH);

  container.add(scene.add.ellipse(centerX, shadowY, shadowRx * 2, shadowRy * 2, 0x000000, 0.3));

  // `material` here is always the player's own current form (this pane
  // exists to show a self-buff rising on the caster), so the doped look is
  // read straight off the registry rather than threaded through the call.
  const crystal = makeCrystal(scene, crystalSize, material.color, material.variant, {
    seed: material.name,
    hybrid: material.hybridParents,
    dopant: getPlayerDopantLook(scene.game.registry),
  });
  crystal.setPosition(centerX, crystalCenterY);
  container.add(crystal);

  startMoveEffectPreview({
    scene,
    moveClass,
    level,
    subject: displayName,
    at: { x: centerX, y: crystalCenterY },
    clip,
  });

  let ny = y + stageH;

  const nameScale = Math.min(fontScale(scene), DETAIL_NAME_CAP);
  const nameText = scene.add
    .text(centerX, ny, displayName, {
      fontSize: `${Math.round(14 * nameScale)}px`,
      color: '#ffffff',
      fontStyle: 'bold',
      align: 'center',
      wordWrap: { width: rightColW },
    })
    .setOrigin(0.5, 0);
  container.add(nameText);
  return ny + nameText.height + 6;
}

// Cloud variant of renderSelfBuffMoveDetailHeader above, for Kondo's own
// panel (scenes/panels/kondo.ts): what tells his five moves apart is not the
// cast, which is the one screening ring for all five, but the cloud the cast
// leaves standing around the caster for its whole duration. So this renders
// the player's own crystal on its shadow inside the same recessed stage with
// that cloud's persistent battle aura (art/screeningAuras.ts's
// addScreeningAura, the very call BattleScene.syncScreeningAura makes) wrapped
// around it, and plays no cast at all -- the same "show what stays" choice
// renderPassiveDetailHeader below makes for a Franklin passive. The aura keeps
// battle's proportion to its crystal (PLAYER_HEAD_RISE + 5 around a
// PLAYER_CRYSTAL_SIZE body), capped so it stays inside the stage, and the
// crystal stands at the stage's middle so the ring has room on both sides.
export function renderCloudDetailHeader(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  material: Material,
  displayName: string,
  cloud: KondoCloud,
  centerX: number,
  y: number,
  rightColW: number,
  stageH = DETAIL_STAGE_H
): number {
  const crystalSize = (DETAIL_CRYSTAL_SIZE * stageH) / DETAIL_STAGE_H;
  const crystalCenterY = y + stageH / 2;
  const shadowY = crystalCenterY + crystalSize * 0.85;
  const shadowRx = crystalSize * 1.18;
  const shadowRy = crystalSize * 0.27;
  const auraR = Math.min(stageH / 2 - 2, (crystalSize * (PLAYER_HEAD_RISE + 5)) / PLAYER_CRYSTAL_SIZE);

  drawPreviewStage(scene, container, centerX, y, rightColW, stageH);

  container.add(scene.add.ellipse(centerX, shadowY, shadowRx * 2, shadowRy * 2, 0x000000, 0.3));

  const crystal = makeCrystal(scene, crystalSize, material.color, material.variant, {
    seed: material.name,
    hybrid: material.hybridParents,
    dopant: getPlayerDopantLook(scene.game.registry),
  });
  crystal.setPosition(centerX, crystalCenterY);
  container.add(crystal);
  addScreeningAura(scene, crystal, cloud, auraR);

  const ny = y + stageH;

  const nameScale = Math.min(fontScale(scene), DETAIL_NAME_CAP);
  const nameText = scene.add
    .text(centerX, ny, displayName, {
      fontSize: `${Math.round(14 * nameScale)}px`,
      color: '#ffffff',
      fontStyle: 'bold',
      align: 'center',
      wordWrap: { width: rightColW },
    })
    .setOrigin(0.5, 0);
  container.add(nameText);
  return ny + nameText.height + 6;
}

// Passive variant of renderSelfBuffMoveDetailHeader above -- Franklin's
// passives (scenes/panels/franklin.ts) have no battle effect of their own to
// loop: what a passive looks like is its ground halo (art/passiveHalos.ts),
// drawn around the ground shadow the player's own crystal stands on, in
// battle and here alike. So this renders that crystal on its shadow inside
// the same recessed stage every other opener uses, with `haloIds`' halos
// around the shadow at `haloAlpha` (full for a loadout that is really
// active, reduced for a passive only being looked at -- the same
// preview-vs-active split BattleScene never needs, since anything it draws
// is active by definition), then the same name-text tail. The crystal is a
// little smaller than DETAIL_CRYSTAL_SIZE so the widest halo stays
// inside the stage rather than spilling past its frame.
export function renderPassiveDetailHeader(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  material: Material,
  displayName: string,
  haloIds: string[],
  haloAlpha: number,
  centerX: number,
  y: number,
  rightColW: number,
  // Puts an aura around the crystal that stands high over it, so the crystal is small
  // and low on the stage.
  dress?: (crystal: Phaser.GameObjects.Container, size: number, room: number) => void,
  stageH = DETAIL_STAGE_H
): number {
  const full = stageH / DETAIL_STAGE_H;
  const crystalSize = (dress ? 20 : 40) * full;
  const crystalCenterY = dress ? y + 64 * full : y + crystalSize * 0.95;
  const shadowY = crystalCenterY + crystalSize * 0.85;
  const shadowRx = crystalSize * 1.18;
  const shadowRy = crystalSize * 0.27;

  drawPreviewStage(scene, container, centerX, y, rightColW, stageH);

  container.add(scene.add.ellipse(centerX, shadowY, shadowRx * 2, shadowRy * 2, 0x000000, 0.3));
  addPassiveHalos(scene, container, centerX, shadowY, haloIds, shadowRx, shadowRy, { alpha: haloAlpha });

  const crystal = makeCrystal(scene, crystalSize, material.color, material.variant, {
    seed: material.name,
    hybrid: material.hybridParents,
    dopant: getPlayerDopantLook(scene.game.registry),
  });
  crystal.setPosition(centerX, crystalCenterY);
  container.add(crystal);
  dress?.(crystal, crystalSize, crystalCenterY - y);

  let ny = y + stageH;

  const nameScale = Math.min(fontScale(scene), DETAIL_NAME_CAP);
  const nameText = scene.add
    .text(centerX, ny, displayName, {
      fontSize: `${Math.round(14 * nameScale)}px`,
      color: '#ffffff',
      fontStyle: 'bold',
      align: 'center',
      wordWrap: { width: rightColW },
    })
    .setOrigin(0.5, 0);
  container.add(nameText);
  return ny + nameText.height + 6;
}
