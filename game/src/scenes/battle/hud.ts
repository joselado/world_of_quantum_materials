// Battle-screen layout: where every fixed piece of the arena and its HUD
// sits, plus the HUD pieces that are pure geometry (the floating
// nameplates, a rival's boss banner and the turn-order preview row).
//
// Split out of BattleScene so "where things are drawn" lives apart from
// "what a battle does" -- everything here is a plain function taking the
// scene, holding no battle state of its own, the same shape
// scenes/panels/hubStations.ts uses for the Lab's panels. The move menu
// stays in BattleScene: it reads and writes that scene's own paging/turn-lock
// state and wires up move buttons, so it is battle behaviour with a layout,
// not layout on its own.
//
// The composition it lays out: the two combatants on a lower-left/upper-right
// diagonal, each carrying its own nameplate floating directly above its head,
// and every piece of screen chrome (turn-order preview, move menu, combat
// log) seated on a shared margin frame. That split -- a combatant's own
// readouts travel with the combatant, everything else sits on the frame --
// is what keeps the screen reading as one composition instead of a corner
// each. A rival is the one exception: its name and bar are a banner across
// the top rail rather than a plate over its head, since a boss's bar is the
// stake of the whole fight rather than a label on a body, and a bar the width
// of the screen is what makes it read as one.
import Phaser from 'phaser';
import { makeCrystal } from '../../art/crystals';
import type { DopantLook } from '../../art/crystals';
import { BOSS_FOOT, makeBossIcon } from '../../art/boss';
import { makeModelIcon } from '../../art/modelOfYou';
import { makeQuantumIcon } from '../../art/quantumAdapted';
import { GROUND_DROP } from '../../art/attackShapes';
import { fillRoundedRect, strokeRoundedRect } from '../../art/shapes';
import { BOSS_RED, BOSS_RED_HEX, GOLD_ACCENT, HUD_PLATE, REFERENCE_BLUE_GREY } from '../../ui/theme';
import { addPanelFrame } from '../../ui/waveFrame';
import { fontScale } from '../../ui/text';
import { CANVAS_W, CANVAS_H } from '../../config/screen';
import type { Material } from '../../data/types';

// Field size is the shared canvas size (config/screen.ts) -- aliased here
// since every constant below reads as "a distance across the battle field"
// rather than "a distance across the canvas."
export const FIELD_W = CANVAS_W;
export const FIELD_H = CANVAS_H;
export const HORIZON_Y = 262;
// Where the walkable floor's far edge crosses the arena, splitting the near
// ground into the surround the route is hemmed in by (above) and the floor the
// fight is standing on (below). Held above the player's own feet
// (PLAYER_POS.y) with room to spare, since the player must read as standing on
// the floor rather than astride its edge; the opponent sits higher up the
// frame by composition and is not on this plane at all.
export const FLOOR_EDGE_Y = HORIZON_Y + 62;

// The margin frame every screen-anchored element sits on. A single set of
// rails rather than a per-widget margin is what makes the corners read as
// one frame around the fight.
export const LEFT_RAIL = 16;
export const RIGHT_RAIL = FIELD_W - 16;
export const TOP_RAIL = 10;
export const BOTTOM_RAIL = FIELD_H - 16;

// Both combatants and the ground they stand on. A crystal's ground shadow
// is always GROUND_DROP below its own anchor -- the same offset
// art/attackShapes.ts drops a ground-anchored effect (a meteor's rune, an
// impact shockwave) to, so the floor those effects land on and the floor the
// crystal visibly stands on are the same line by construction, at whichever
// position that fight placed either crystal.
export const PLAYER_POS = { x: 240, y: 345 };
export const OPPONENT_POS = { x: 674, y: 162 };
export const BOSS_OPPONENT_POS = { x: 644, y: 184 };
export const PLAYER_CRYSTAL_SIZE = 55;
export const WILD_CRYSTAL_SIZE = 50;
export const BOSS_CRYSTAL_SIZE = 64;
export const SHADOW_DROP = GROUND_DROP;

// A rival's golem is a standing figure, not a hovering gem: its feet have to
// meet the arena floor exactly, and the arena floor at a combatant's spot is
// GROUND_DROP below that combatant's anchor by the rule above. The golem's
// own art puts its feet BOSS_FOOT*size below wherever it is drawn, which is
// further than that, so it is handed to `makeBossCrystal` as a `footDrop` of
// SHADOW_DROP instead -- its art rides this much higher inside its own
// container, and its feet, its contact shadow, the arena's painted floor
// shadow and every ground-anchored attack effect all land on one line.
// BOSS_OPPONENT_POS is set so that line falls where it does, rather than the
// golem itself moving up the field.
export const BOSS_GROUND_LIFT = BOSS_FOOT * BOSS_CRYSTAL_SIZE - GROUND_DROP;

// How far each crystal's actually-painted art reaches above and below its
// own anchor point -- measured from a live headless-Chromium render (see
// DEVELOPMENT.md), by hiding every other object in the scene, putting a flat
// mid-grey behind it (so a dark contact shadow counts as painted as much as
// a bright rim does) and scanning several seconds of frames for any pixel
// that differs from it, so the idle motion is included in the reach rather
// than only the pose one frame happened to catch. Not computed from the
// art's nominal size (every one of these silhouettes reaches well past it,
// the boss golem most of all). The golem's pair is that of its crystals and
// its shadow: the dark field around it goes some 12 px further up, behind the
// banner. A nameplate floats off the head offset; the move menu's own ceiling
// is derived from the boss's foot offset. The boss's pair is measured from
// its own anchor, so both already carry BOSS_GROUND_LIFT: its head sits
// further above that ground point than a body-centred offset would suggest,
// and its foot drop is the contact shadow's own reach past GROUND_DROP.
export const PLAYER_HEAD_RISE = 57;
export const WILD_HEAD_RISE = 45;
export const BOSS_HEAD_RISE = 113;
export const BOSS_FOOT_DROP = 57;
// The finale's two later forms (art/modelOfYou.ts, art/quantumAdapted.ts),
// measured the same way at BOSS_CRYSTAL_SIZE with the golem's own footDrop:
// the record stands on the golem's contact line. The cloud has no edge, and its
// pair is that of the network's dense heart. BattleScene.opponentExtent picks
// the pair for whichever form stands.
export const MODEL_HEAD_RISE = 97;
export const MODEL_FOOT_DROP = 60;
export const SMOKE_HEAD_RISE = 180;
export const SMOKE_FOOT_DROP = 56;

// Which figure the opponent's icons in the turn row carry: an ordinary
// crystal, the rival golem, the finale's record in the player's own shape,
// or the finale's cloud.
export type OpponentIcon = 'crystal' | 'golem' | 'model' | 'quantum';

// Nameplate geometry, shared by both sides.
export const HP_BAR_W = 140;
export const HP_BAR_H = 10;
export const HP_BAR_FILL_W = 134;
export const HP_BAR_FILL_H = 6;
const PLATE_MAX_W = 380;
const PLATE_PAD_X = 14;
const PLATE_PAD_Y = 7;
const PLATE_HEAD_GAP = 8; // between a plate's bottom edge and the head it floats over
const PLATE_ROW_GAP = 4;
const PLATE_MIN_NAME_PX = 9;
// A plate's frame: the panels' own, with a smaller corner.
const CHIP_STYLE = { radius: 12, big: false };
export const STATUS_PILL_COLOR = '#ff8f6a';
// Franklin's passives read in their own muted blue-violet rather than
// Kondo's rust-orange, so an always-on passive is distinct at a glance from
// a ticking status.
export const PASSIVE_PILL_COLOR = '#8fa0ff';

// Move menu: docked bottom-right on the frame's own rails, its bottom edge
// fixed and its top edge derived fresh on every draw from however tall the
// current page's content is (BattleScene.drawMoveMenu), so the panel grows
// upward from that fixed bottom. MENU_MIN_TOP is how far up that growth is
// ever allowed to reach: the boss golem's own painted feet plus a margin,
// derived from the same measured offset the golem is actually drawn with
// rather than hand-tuned, so moving the boss can never silently leave the
// two overlapping.
export const MENU_WIDTH = 320;
export const MENU_X = RIGHT_RAIL - MENU_WIDTH;
export const MENU_BOTTOM = BOTTOM_RAIL;
export const MENU_MIN_TOP = BOSS_OPPONENT_POS.y + BOSS_FOOT_DROP + 7;

// "Turns" preview widget, top-left on the frame's rails.
export const TURN_PREVIEW_X = LEFT_RAIL;
export const TURN_PREVIEW_Y = TOP_RAIL;
export const TURN_PREVIEW_LENGTH = 5;
export const TURN_PREVIEW_ICON_SIZE = 16;
export const TURN_PREVIEW_ICON_SPACING = 42;
// Whose-turn ring each icon stands in, a little apart from the next.
export const TURN_PREVIEW_RING_RADIUS = 20;
// Between the rings and the label under them.
const TURN_PREVIEW_LABEL_GAP = 4;

// A rival's boss banner: one chip on the top rail running from just past the
// turn-order row's last ring to the right rail, so the two share the rail
// rather than the banner pushing the row off it. Its bar runs the chip's full
// inner width, several times a nameplate's, and its fill sits inset by the
// same margin on every side of its track.
const BOSS_BAR_LEFT =
  TURN_PREVIEW_X + (TURN_PREVIEW_LENGTH - 1) * TURN_PREVIEW_ICON_SPACING + 2 * TURN_PREVIEW_RING_RADIUS + 14;
const BOSS_PAD_X = 14;
const BOSS_PAD_Y = 7;
const BOSS_ROW_GAP = 4;
const BOSS_BAR_H = 22;
const BOSS_FILL_H = 16;
const BOSS_HP_FILL = 0xe53935;
const BOSS_HP_SHINE = 0xff6b6b;

// Combat log: bottom-left on the rails, filling the band the player's own
// cluster leaves free below its ground shadow. Its band is bounded on both
// sides (LOG_MIN_TOP..BOTTOM_RAIL) and its text shrinks to fit that band
// (BattleScene.setLogText) rather than climbing into the player's crystal,
// which is what a long line at the largest text-size preset would otherwise
// do. The end-of-battle summary runs several lines longer and passes its own
// wider wrap/higher ceiling instead -- the move menu is already destroyed by
// then, so there is no panel left for it to stay clear of.
export const LOG_X = 20;
export const LOG_Y = BOTTOM_RAIL - 24;
export const LOG_MIN_TOP = PLAYER_POS.y + SHADOW_DROP + 19;
export const LOG_WRAP_WIDTH = MENU_X - LOG_X - 16;
export const LOG_WRAP_WIDTH_VICTORY = FIELD_W - 40;

export interface Nameplate {
  hpFill: Phaser.GameObjects.Rectangle;
  statusLabel: Phaser.GameObjects.Text;
  top: number;
  // Sets the bar to a fraction of full health. The plate owns the fill's
  // full width, which a nameplate and a boss banner draw at different sizes.
  // The first call places the bar; every later one slides it (makeGauge).
  setHp: (fraction: number) => void;
  // Tears down every object this plate drew. The plate is a one-shot fitted
  // layout -- the name and its chip are fitted to each other's *rendered*
  // width and the bar sits under the name's measured height -- so a plate
  // that has to move (BattleScene.settleArenaZoom) is rebuilt whole through
  // this rather than shifted part by part.
  // The plate draws straight into scene coordinates rather than into a
  // container of its own, so the struct has to own this list itself.
  destroy: () => void;
}

// How a bar moves: the fill runs to its new value at once, and the part that
// was lost stays pale for a moment before it runs out after it, so the size of
// a hit is seen on the bar and not only its result. A gain slides up whole.
const GAUGE_SLIDE_MS = 200;
const GAUGE_LOSS_HOLD_MS = 320;
const GAUGE_LOSS_MS = 380;
const GAUGE_LOSS_COLOR = 0xffe2b8;

// A lit bar in its track: the fill, a lighter band along its top, and the pale
// remainder of the last loss under both.
function makeGauge(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  look: { fill: number; shine: number; accent: number; margin: number }
): { fill: Phaser.GameObjects.Rectangle; parts: Phaser.GameObjects.GameObject[]; set: (fraction: number) => void; stop: () => void } {
  const m = look.margin;
  const track = scene.add.graphics();
  track.fillStyle(0x070a18, 0.95);
  fillRoundedRect(track, x - m, y - m, w + 2 * m, h + 2 * m, Math.min(6, h / 2 + m));
  track.lineStyle(1, look.accent, 0.6);
  strokeRoundedRect(track, x - m, y - m, w + 2 * m, h + 2 * m, Math.min(6, h / 2 + m));
  const strip = (color: number, height: number, alpha: number) => scene.add.rectangle(x, y, w, height, color, alpha).setOrigin(0, 0);
  const lost = strip(GAUGE_LOSS_COLOR, h, 0.9);
  const fill = strip(look.fill, h, 1);
  const shine = strip(look.shine, Math.round(h / 3), 0.6);
  const bars = [fill, shine];
  const stop = () => scene.tweens.killTweensOf([lost, fill, shine]);
  let shown: number | null = null;
  const set = (fraction: number) => {
    const width = Phaser.Math.Clamp(fraction, 0, 1) * w;
    // Both sides' bars are set whenever either changes, and one that stays
    // where it is keeps running out its last loss.
    if (width === shown) return;
    stop();
    const first = shown === null;
    shown = width;
    if (first) {
      [lost, fill, shine].forEach((bar) => (bar.width = width));
      return;
    }
    // A loss leaves behind what the bar showed, with what is still pale of the
    // loss before it. A gain leaves nothing.
    if (width < fill.width) {
      lost.width = Math.max(lost.width, fill.width);
      scene.tweens.add({ targets: lost, width, delay: GAUGE_LOSS_HOLD_MS, duration: GAUGE_LOSS_MS, ease: 'Sine.easeInOut' });
    } else {
      lost.width = 0;
    }
    scene.tweens.add({ targets: bars, width, duration: GAUGE_SLIDE_MS, ease: 'Cubic.easeOut' });
  };
  return { fill, parts: [track, lost, fill, shine], set, stop };
}

export interface NameplateOptions {
  // Anchor of the crystal this plate belongs to, and how far its painted art
  // reaches above that anchor -- the plate floats just above that head.
  centerX: number;
  headTop: number;
  name: string;
  namePx: number;
  // Gold for the player's own plate, dim blue-grey for the opponent's --
  // the same "gold means the player" code the turn-order rings and the move
  // menu already use, carried onto the nameplates so a glance at any piece
  // of chrome says whose it is.
  accent: number;
  // Reserved height for the Kondo status pill, which appears and disappears
  // mid-battle: a side that can never cast one (no wild ever does) leaves no
  // gap for it. Reserved rather than measured live because the plate is
  // bottom-anchored -- an unreserved pill appearing mid-fight would shove the
  // name and bar upward on the turn it lands.
  reserveStatus: boolean;
  passiveText: string;
  // The quiz result's own one-off note ('Attack boosted!'), stacked at the
  // top of the plate for the battles that carry one.
  note?: { text: string; color: string; px: number };
}

// One floating name-over-bar plate, laid out as a bottom-anchored stack
// (note, name, bar, status pill, passive pill) whose bottom edge sits just
// above the crystal's own painted head, clamped so a tall stack rides down
// onto the top rail instead of off the top of the field. The player and every
// wild build theirs from this same function -- the plate is a combatant's own
// readout, so it travels with the combatant rather than living in a screen
// corner. A rival carries the boss banner instead (drawBossBar below).
export function drawNameplate(scene: Phaser.Scene, opts: NameplateOptions): Nameplate {
  const maxWidth = Math.min(PLATE_MAX_W, 2 * Math.min(opts.centerX - LEFT_RAIL, RIGHT_RAIL - opts.centerX));
  const wrapW = maxWidth - PLATE_PAD_X * 2;
  const plateBottom = opts.headTop - PLATE_HEAD_GAP;
  const room = plateBottom - TOP_RAIL;

  const note = opts.note
    ? scene.add
        .text(0, 0, opts.note.text, {
          fontSize: `${opts.note.px}px`,
          color: opts.note.color,
          backgroundColor: HUD_PLATE,
          padding: { x: 4, y: 2 },
        })
        .setOrigin(0.5, 0)
    : null;
  const statusLabel = scene.add
    .text(0, 0, '', { fontSize: `${Math.round(opts.namePx * 0.8)}px`, color: STATUS_PILL_COLOR, padding: { x: 4, y: 1 } })
    .setOrigin(0.5, 0);
  // Wrapped at the plate's own width like the name above it: a hybrid's
  // Hybrid Aura plus three one-slot Franklin passives at the largest
  // text-size preset join into a line wider than the field, and a second
  // or third pill line costs the stack less than a clipped one costs the
  // reading.
  const passive = opts.passiveText
    ? scene.add
        .text(0, 0, opts.passiveText, {
          fontSize: `${Math.round(opts.namePx * 0.8)}px`,
          color: PASSIVE_PILL_COLOR,
          backgroundColor: HUD_PLATE,
          padding: { x: 4, y: 1 },
          align: 'center',
          wordWrap: { width: wrapW },
        })
        .setOrigin(0.5, 0)
    : null;

  // `useAdvancedWrap` lets Phaser break mid-word where it has to -- plain
  // wordWrap only breaks at spaces, and a rival's name carries single words
  // ('Polycrystalline') long enough to run past the plate on their own.
  const nameText = scene.add
    .text(0, 0, opts.name, {
      fontSize: `${opts.namePx}px`,
      fontStyle: 'bold',
      color: '#ffffff',
      align: 'center',
      wordWrap: { width: wrapW, useAdvancedWrap: true },
    })
    .setOrigin(0.5, 0);

  // Shrink-to-fit against the room the crystal's own head leaves above it,
  // the same whole-px-steps-down-to-a-floor treatment every other text block
  // in the game that has to live inside a fixed budget uses. It only ever
  // bites for a long rival name at a large text-size preset, where the boss's
  // head reaches highest and leaves least room.
  const chipH = () => PLATE_PAD_Y * 2 + nameText.height + PLATE_ROW_GAP + HP_BAR_H;
  const stackH = () =>
    (note ? note.height + PLATE_ROW_GAP : 0) +
    chipH() +
    (opts.reserveStatus ? statusLabel.height + 2 : 0) +
    (passive ? passive.height + 2 : 0);
  let namePx = opts.namePx;
  while (namePx > PLATE_MIN_NAME_PX && stackH() > room) {
    namePx -= 1;
    nameText.setFontSize(`${namePx}px`);
  }

  const height = stackH();
  const top = Math.max(TOP_RAIL, plateBottom - height);
  // The chip is sized to what it actually holds -- its own name at whatever
  // width that name really rendered to, floored at the bar it has to contain
  // -- rather than every plate stretching to the full width the rails would
  // allow. A short name gets a small plate, so the plate reads as a label on
  // its crystal rather than a banner across the field.
  const width = Phaser.Math.Clamp(Math.ceil(nameText.width) + PLATE_PAD_X * 2, HP_BAR_W + PLATE_PAD_X * 2, maxWidth);

  let y = top;
  if (note) {
    note.setPosition(opts.centerX, y);
    y += note.height + PLATE_ROW_GAP;
  }

  const chipHeight = chipH();
  const chip = addPanelFrame(scene, opts.centerX, y + chipHeight / 2, Math.round(width), Math.round(chipHeight), opts.accent, CHIP_STYLE).setDepth(4);

  nameText.setPosition(opts.centerX, y + PLATE_PAD_Y);
  const barY = y + PLATE_PAD_Y + nameText.height + PLATE_ROW_GAP;
  const inset = (HP_BAR_H - HP_BAR_FILL_H) / 2;
  const gauge = makeGauge(scene, opts.centerX - HP_BAR_FILL_W / 2, barY + inset, HP_BAR_FILL_W, HP_BAR_FILL_H, {
    fill: 0x33c46a,
    shine: 0xa6ffc4,
    accent: opts.accent,
    margin: inset,
  });

  y += chipHeight;
  statusLabel.setPosition(opts.centerX, y + 2);
  if (opts.reserveStatus) y += statusLabel.height + 2;
  passive?.setPosition(opts.centerX, y + 2);

  // Above the combat log (default depth), whose own box grows upward on a
  // long wrapped line and shares the field with the player's plate.
  const above = [note, nameText, ...gauge.parts, statusLabel, passive] as (Phaser.GameObjects.Text | null)[];
  above.forEach((obj) => obj?.setDepth(5));

  return {
    hpFill: gauge.fill,
    statusLabel,
    top,
    setHp: gauge.set,
    destroy: () => {
      gauge.stop();
      [chip, ...above].forEach((obj) => obj?.destroy());
    },
  };
}

export interface BossBarOptions {
  name: string;
  namePx: number;
  // The status and passive pills' size, the same the nameplates' pills take.
  pillPx: number;
  passiveText: string;
}

// A rival's boss banner on the frame's top rail: its name over one long bar
// on a chip stroked in the rival's red, and under the chip a row carrying the
// status pill at the left and the passive pill at the right. Top-anchored, so
// a status pill appearing mid-fight moves nothing, and so no room is reserved
// for one. The name stays on one line, shrinking in whole-px steps when it
// runs wider than the chip (the longest rival names do at the larger presets),
// and keeps its own case: a formula in it (Bi₂Te₃) is notation.
export function drawBossBar(scene: Phaser.Scene, opts: BossBarOptions): Nameplate {
  const width = RIGHT_RAIL - BOSS_BAR_LEFT;
  const innerW = width - BOSS_PAD_X * 2;
  const innerX = BOSS_BAR_LEFT + BOSS_PAD_X;
  const top = TOP_RAIL;

  const nameText = scene.add
    .text(innerX, top + BOSS_PAD_Y, opts.name, { fontSize: `${opts.namePx}px`, fontStyle: 'bold', color: BOSS_RED_HEX })
    .setOrigin(0, 0);
  let namePx = opts.namePx;
  while (namePx > PLATE_MIN_NAME_PX && nameText.width > innerW) {
    namePx -= 1;
    nameText.setFontSize(`${namePx}px`);
  }

  const barY = top + BOSS_PAD_Y + nameText.height + BOSS_ROW_GAP;
  const chipH = BOSS_PAD_Y * 2 + nameText.height + BOSS_ROW_GAP + BOSS_BAR_H;
  const chip = addPanelFrame(scene, BOSS_BAR_LEFT + width / 2, top + chipH / 2, width, Math.round(chipH), BOSS_RED, CHIP_STYLE).setDepth(4);

  const inset = (BOSS_BAR_H - BOSS_FILL_H) / 2;
  const fillW = innerW - inset * 2;
  const gauge = makeGauge(scene, innerX + inset, barY + inset, fillW, BOSS_FILL_H, {
    fill: BOSS_HP_FILL,
    shine: BOSS_HP_SHINE,
    accent: BOSS_RED,
    margin: inset,
  });
  // Quarter marks over the fill, so a bar this long still says how much of
  // it a hit took.
  const ticks = scene.add.graphics();
  ticks.lineStyle(1, 0x0b1020, 0.7);
  for (let q = 1; q < 4; q++) {
    const x = Math.round(innerX + inset + (fillW * q) / 4) + 0.5;
    ticks.lineBetween(x, barY + inset, x, barY + inset + BOSS_FILL_H);
  }

  const rowY = top + chipH + 2;
  const statusLabel = scene.add
    .text(BOSS_BAR_LEFT, rowY, '', { fontSize: `${opts.pillPx}px`, color: STATUS_PILL_COLOR, padding: { x: 4, y: 1 } })
    .setOrigin(0, 0);
  const passive = opts.passiveText
    ? scene.add
        .text(RIGHT_RAIL, rowY, opts.passiveText, {
          fontSize: `${opts.pillPx}px`,
          color: PASSIVE_PILL_COLOR,
          backgroundColor: HUD_PLATE,
          padding: { x: 4, y: 1 },
          align: 'right',
          wordWrap: { width: width / 2 },
        })
        .setOrigin(1, 0)
    : null;

  const above = [nameText, ...gauge.parts, ticks, statusLabel, passive] as (Phaser.GameObjects.Text | null)[];
  above.forEach((obj) => obj?.setDepth(5));

  return {
    hpFill: gauge.fill,
    statusLabel,
    top,
    setHp: gauge.set,
    destroy: () => {
      gauge.stop();
      [chip, ...above].forEach((obj) => obj?.destroy());
    },
  };
}

// The row of upcoming-hit icons over the "Turns" label, rebuilt whole
// (label included) every time the predicted order changes.
export function drawTurnPreview(
  scene: Phaser.Scene,
  sequence: boolean[],
  playerMaterial: Material,
  opponentMaterial: Material,
  opponentIcon: OpponentIcon,
  playerDopant?: DopantLook,
  // The colour The Adapted has learned (art/boss.ts).
  learned?: number
): Phaser.GameObjects.Container {
  const container = scene.add.container(TURN_PREVIEW_X, TURN_PREVIEW_Y).setDepth(5);
  const label = scene.add
    .text(0, 2 * TURN_PREVIEW_RING_RADIUS + TURN_PREVIEW_LABEL_GAP, 'Turns', {
      fontSize: `${Math.round(11 * Math.min(fontScale(scene), 1.35))}px`,
      fontStyle: 'bold',
      color: '#ffffff',
      stroke: '#0f1433',
      strokeThickness: 4,
    })
    .setOrigin(0, 0);
  container.add(label);

  sequence.forEach((isPlayer, i) => {
    const material = isPlayer ? playerMaterial : opponentMaterial;
    // The opponent's icons carry the figure the same opponent has on the
    // field, reduced to what reads at this size -- the rival golem
    // (art/boss.ts's makeBossIcon), the finale's record in the player's own
    // shape (art/modelOfYou.ts's makeModelIcon, built from the player's form
    // so its habit is theirs) or the finale's cloud in the round's colour
    // (art/quantumAdapted.ts's makeQuantumIcon) -- so the row shows the same
    // two fighters the arena does rather than demoting a boss to an
    // ordinary crystal.
    const kind = isPlayer ? 'crystal' : opponentIcon;
    const icon =
      kind === 'golem'
        ? makeBossIcon(scene, TURN_PREVIEW_ICON_SIZE, material.color, material.variant, learned)
        : kind === 'model'
          ? makeModelIcon(scene, TURN_PREVIEW_ICON_SIZE, playerMaterial)
          : kind === 'quantum'
            ? makeQuantumIcon(scene, TURN_PREVIEW_ICON_SIZE, material.color, playerMaterial.color)
            : makeCrystal(scene, TURN_PREVIEW_ICON_SIZE, material.color, material.variant, {
                seed: material.name,
                hybrid: material.hybridParents,
                // Only the player's own icons carry the doped look -- the row is
                // the two fighters as they actually are, and an impurity doped
                // into the player is not something the opponent is carrying.
                dopant: isPlayer ? playerDopant : undefined,
              });
    // The ring each stands in says whose turn it is: gold for the player's
    // hits, this project's color for "you", and blue-grey for the
    // opponent's, so the row reads even when both sides share the exact same
    // crystal color (same-material matchups, routine from world 9 onward).
    const cx = i * TURN_PREVIEW_ICON_SPACING + TURN_PREVIEW_RING_RADIUS;
    const across = 2 * TURN_PREVIEW_RING_RADIUS;
    container.add(
      addPanelFrame(scene, cx, TURN_PREVIEW_RING_RADIUS, across, across, isPlayer ? GOLD_ACCENT : REFERENCE_BLUE_GREY, {
        radius: TURN_PREVIEW_RING_RADIUS,
      })
    );
    icon.setPosition(cx, TURN_PREVIEW_RING_RADIUS);
    container.add(icon);
  });
  return container;
}

// The screen y of the lowest pixel a row built by drawTurnPreview paints,
// for whatever has to stay clear below it.
export function turnPreviewBottom(row: Phaser.GameObjects.Container): number {
  const label = row.list[0] as Phaser.GameObjects.Text;
  return row.y + label.y + label.height;
}
