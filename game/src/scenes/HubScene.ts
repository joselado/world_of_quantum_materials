import Phaser from 'phaser';
import { changeScene } from '../ui/sceneChange';
import { addPanelFrame } from '../ui/waveFrame';
import { killTweensDeep, makeCrystal } from '../art/crystals';
import { CANVAS_W, CANVAS_H } from '../art/perspective';
import { bakeLayers } from '../art/bake';
import { getPlayerMaterial, getPlayerDopantLook, allCrystals, TYPE_LOOK, materialDisplayName, materialTypeLabel, worldName } from '../data/materials';
import { wildHpForWorld } from '../data/balance';
import { materialBlurb } from '../data/materialdex';
import { persistFromRegistry } from '../data/save';
import type { DiscoveredMaterial } from '../data/save';
import type { Material, MaterialType, MoveClass } from '../data/types';
import { TUTORIAL_TIPS, hasSeenTip, markTipSeen, tipBodyFor } from '../data/tutorial';
import { tutorialTipsEnabled, storyLength, DEFAULT_SETTINGS_CATEGORY } from '../data/settings';
import type { SettingsCategoryId } from '../data/settings';
import { music } from '../audio/music';
import { playGuardianChime } from '../audio/sfx';
import { fontPx, fontScale, NEXT_LABEL, PREV_LABEL, TURN_ON } from '../ui/text';
import { fingerHeight, forFinger } from '../ui/touch';
import { onKeyPress } from '../ui/keys';
import { installFullscreenKey } from '../ui/fullscreen';
import { armPressGrace, inPressGrace, SCENE_GRACE_MS } from '../ui/pressGrace';
import { hasMath, makeFormulaButton } from '../ui/mathtext';
import { MENU_BORDER, GOLD_ACCENT_HEX, REFERENCE_BLUE_GREY_HEX, ON_BUTTON, PLATE_BUTTON } from '../ui/theme';
import { BUILT_WORLDS, OverworldScene, applySuperpositionUnlocks } from './OverworldScene';
import type { GuardianPanelHost, GuardianRosterEntry } from './OverworldScene';
import { LAB_TITLE_COLOR, LAB_TITLE_PAD, LAB_STATIONS } from './panels/hubStations';
import {
  DETAIL_CRYSTAL_SIZE,
  DETAIL_STAGE_H,
  LIST_DETAIL_PANEL_W,
  listDetailColumns,
  renderListColumn,
  insertColumnDivider,
  renderListColumnFooter,
} from './panels/listDetail';
import { makeQumatexMotif, makeDoorMotif, setDoorMotifDestination } from '../art/labMotifs';
import { blend } from '../art/colors';
import { stopMoveEffectPreview } from '../art/moveEffectPreview';
import { PanelChrome } from './panels/scrim';
import { GAME_FONT_FAMILY } from '../ui/gameFont';
import { addQumatessenceCounter } from '../ui/qumatessence';
import { makePrimary } from '../ui/plates';

// World 0, "The Lab" (DESIGN.md's world table) -- boot destination from
// TitleScene and the return point from Overworld (press Enter). Unlike
// the numbered worlds it isn't a walkable procedural map: it's a single
// static room with up to nine stations -- Qumatex and the door onward,
// which always exist, plus seven reference/settings stations (Moves, Stats,
// Abilities, Tutorial, Story, Settings, Title Screen, built in
// scenes/panels/hubStations.ts's `LAB_STATIONS`) -- since none of the hub's
// jobs need overworld movement or wild encounters of their own, and none of
// those seven stations' own content is tied to being mid-world. Abilities
// only actually appears once the player has learned a first passive
// (`LAB_STATIONS`' own `visible` check) -- a fresh save has nothing to check
// there yet. Alongside the stations, every guardian the player has met
// stands in the room as their own clickable avatar (spawnGuardianAvatars),
// so reopening one costs a single click rather than a trip through a roster
// list. Progress
// autosaves silently after every meaningful state change (data/save.ts's
// `persistFromRegistry`), so the room has no manual save station of its own.

// Every real compound in the game (`allCrystals()`), not just discovered
// ones -- an undiscovered entry still occupies a slot in the index, masked
// down to "???" (renderMaterialdexList), so Qumatex reads as a checklist of
// the whole game rather than only growing entries a player has already
// found.
interface MaterialdexEntry {
  material: Material;
  discovered: boolean;
}

// Fixed-px art for the small motif every station carries on its own
// button in the room (see art/labMotifs.ts) -- small enough to sit inline
// with a compact text button rather than the much larger scale a motif
// drawn inside a full panel would use. Never scaled by the Text Size
// setting, same "art, not text" reasoning as every other motif builder.
const STATION_MOTIF_SIZE = 22;
const STATION_MOTIF_GAP = 6;
const STATION_PAD_X = 10;
const STATION_PAD_Y = 6;
// The console: one lit panel along the counter that carries every station, the
// door in a row of its own on top and the rest in rows of four beneath it.
// It stands on the canvas floor's margin and grows upward with its content, up
// to the height the guardian clusters leave free.
const LAMP_LIGHT = 0x9fc0ff;
const LAMP_REACH = 300;
const CONSOLE_W = 668;
const CONSOLE_BOTTOM = CANVAS_H - 10;
const CONSOLE_TOP_MIN = 300;
const CONSOLE_PAD_X = 16;
const CONSOLE_PAD_Y = 12;
const CONSOLE_GAP = 8;
const CONSOLE_COLUMNS = 4;

// The guardian gallery: every guardian the player has met stands in the room
// as their own avatar (spawnGuardianAvatars), five per cluster in the two
// upper corners, each cluster stacked one-over-two-over-two. Slots are keyed
// to the guardian's own world (GUARDIAN_LEFT_CLUSTER/GUARDIAN_RIGHT_CLUSTER),
// so a guardian never moves between visits as the roster grows -- an unmet
// guardian simply leaves their slot empty, and the corners
// fill in as the player progresses. The corners are the only part of the wall
// wide enough for this: the room's quote sits between them, the instrument
// panels and the player's own crystal hold the middle, and the counter below
// `GUARDIAN_ROW_TOP + 2 * GUARDIAN_ROW_PITCH` is where the console starts.
const GUARDIAN_SLOT_W = 88;
const GUARDIAN_SLOT_H = 72;
const GUARDIAN_ROW_PITCH = 78;
const GUARDIAN_ROW_TOP = 96;
const GUARDIAN_CLUSTER_CX = 96;
const GUARDIAN_AVATAR_SCALE = 0.72;
// How far a guardian rises and sinks in the air of the room, with nothing
// around them. Each on their own time, so that the ten never move as one.
const GUARDIAN_FLOAT = 3;
const GUARDIAN_FLOAT_MS = 2300;
// Where the short name sits relative to the avatar's own origin (its chest),
// and where the slot's click plate is centered between the two.
const GUARDIAN_LABEL_DROP = 28;
const GUARDIAN_LABEL_COLOR = '#c3cdf0';
const GUARDIAN_LABEL_BASE_PX = 9;
const GUARDIAN_LABEL_MIN_PX = 9;
const GUARDIAN_PLATE_DROP = 8;
// The click plate is invisible at rest and a faint wash under the pointer.
// Never fully transparent: a Phaser game object with alpha 0 stops rendering,
// and an unrendered object is skipped by hit-testing too, which would make
// every avatar a dead click target.
const GUARDIAN_PLATE_REST_ALPHA = 0.001;
const GUARDIAN_PLATE_HOVER_ALPHA = 0.14;
// Which world's guardian stands in which slot, each cluster listed in the
// order its slots are read: the solo top avatar first, then the upper pair
// left-to-right, then the lower pair. The two lists run the worlds
// anticlockwise around the room -- 1 at the top of the left corner, down the
// left side, across the bottom, back up the right side to Skłodowska-Curie,
// who leads the circle of guardians, at the top of the right corner. The
// right cluster is the left one mirrored and walked in reverse, so the two
// corners read as one loop rather than two stacks.
const GUARDIAN_LEFT_CLUSTER = [1, 2, 3, 4, 5];
const GUARDIAN_RIGHT_CLUSTER = [10, 8, 9, 6, 7];

export class HubScene extends Phaser.Scene implements GuardianPanelHost {
  // Public, not private -- scenes/panels/hubStations.ts's Moves/Stats/
  // Abilities/Tutorial/Story/Settings stations live outside this class
  // and need to read/replace the currently-open panel, same tradeoff
  // OverworldScene's own dialogue plumbing makes for its guardian panel
  // files (see CODEMAP.md's "Guardian panels").
  //
  // An accessor because this is also what "a panel is open" means in this
  // scene (every guard below reads it, and no panel here is required to set
  // `dialogueActive`): the scrim and the HUD follow this write
  // (scenes/panels/scrim.ts's PanelChrome), so a panel cannot open or close
  // without them.
  private openPanel?: Phaser.GameObjects.Container;
  private panelChrome?: PanelChrome;
  get dialogueContainer(): Phaser.GameObjects.Container | undefined {
    return this.openPanel;
  }
  set dialogueContainer(panel: Phaser.GameObjects.Container | undefined) {
    this.openPanel = panel;
    this.panelChrome?.sync(panel);
  }
  private materialdexTypeFilter: MaterialType | 'all' = 'all';
  // Which page of the left-column name list is showing (renderMaterialdexPanel),
  // reset to 0 whenever the station is (re)opened or the type filter changes.
  private materialdexListPage = 0;
  // The currently-selected compound's own name (not a list/page index) --
  // stable across a type-filter change or list-page flip since it identifies
  // one compound directly rather than a position in whichever subset is
  // currently visible; the right-hand detail pane always renders whichever
  // entry this points at, even if that entry isn't on the list's current
  // page or has been filtered out of it.
  private materialdexSelectedName: string | null = null;
  // The hover readout floating under whichever guardian avatar the pointer is
  // currently over (spawnGuardianAvatars), destroyed the moment it leaves --
  // at most one exists at a time.
  private guardianTooltip?: Phaser.GameObjects.Container;
  // Same shape as materialdexSelectedName above, for the
  // Tutorial station's own list+detail panel (scenes/panels/hubStations.ts's
  // showTutorialTopics) -- also Lab-only. `tutorialPage` is which page of
  // the topic list is showing; `tutorialSelectedIndex` is the previewed
  // topic's own index into the list of topics that panel currently shows
  // (data/tutorial.ts's `visibleTutorialPages`), stable across a page flip
  // the same way materialdexSelectedName survives a type-filter change.
  tutorialPage = 0;
  tutorialSelectedIndex = 0;
  // The same pair for the Moves station's own list+detail panel
  // (scenes/panels/hubStations.ts's showMovesPanel). `movesSelectedId` is the
  // previewed move's own id, stable across a page flip the same way the two
  // pairs below are, and null only before a move has ever been picked in this
  // visit. Panel state rather than save state: which move a player was last
  // looking at is not part of a playthrough.
  movesPage = 0;
  movesSelectedId: string | null = null;
  // The same pair for the Abilities station's list+detail panel
  // (scenes/panels/hubStations.ts's showAbilitiesPanel): the previewed
  // passive's own id, panel state rather than save state.
  abilitiesPage = 0;
  abilitiesSelectedId: string | null = null;
  // The same pair for the Story station's own list+detail panel
  // (scenes/panels/hubStations.ts's showStoryLog). `storySelectedIndex` is an
  // index into data/storyLog.ts's STORY_LOG, which lists the whole arc at
  // every point in a playthrough, so it points at the same chapter across a
  // page flip and as chapters are reached.
  storyPage = 0;
  storySelectedIndex = 0;
  // Which category the Settings station's own panel is showing
  // (scenes/panels/hubStations.ts's showSettingsPanel). Panel state rather
  // than a preference -- it is not persisted and resets to the first category
  // every time the Lab is entered, the same way the guardian shops' open
  // heading does.
  settingsCategory: SettingsCategoryId = DEFAULT_SETTINGS_CATEGORY;

  // GuardianPanelHost implementation (see OverworldScene.ts's GuardianPanelHost
  // and CODEMAP.md's "Guardian panels") -- lets any guardian's own panel
  // (shop/teleport hub/transmutation) render directly in the Lab, opened by
  // clicking that guardian's own avatar in the room
  // (spawnGuardianAvatars), with no scene transition. `world` is fixed at 0
  // (World 0, the Lab itself, is never a BUILT_WORLDS entry) so Bloch's own
  // "exclude the world I'm currently in" destination filter excludes nothing
  // here, listing every visited world instead. `qumatessence`/`playerMaterial`
  // mirror the registry the same way `OverworldScene.create()` does, kept in
  // sync by the same guardian-panel code paths (buy/spend, transmute/fuse)
  // that already write straight through to the registry.
  world = 0;
  dialogueActive = false;
  qumatessence = 0;
  playerMaterial!: Material;
  tokenText!: Phaser.GameObjects.Text;
  shopTab: 'moves' | 'stats' = 'moves';
  blochPage = 0;
  dresselhausPage = 0;
  majoranaPage = 0;
  andersonPage = 0;
  andersonSelection: string | null = null;
  andersonMovePage = 0;
  feynmanPage = 0;
  feynmanPreview: string | null = null;
  dresselhausPreview: string | null = null;
  andersonHostPreview: string | null = null;
  majoranaPreview: string | null = null;
  noetherMovePreview: string | null = null;
  noetherMovePage = 0;
  noetherStatPreview: string | null = null;
  noetherStatPage = 0;
  kondoMovePreview: string | null = null;
  landauMovePreview: string | null = null;
  curieMovePreview: string | null = null;
  landauClassPreview: MoveClass | null = null;
  curieClassPreview: MoveClass | null = null;
  landauClassPage = 0;
  curieClassPage = 0;
  kondoMovePage = 0;
  franklinPreview: string | null = null;
  franklinPage = 0;
  // Same reset rules as dresselhausPreview/majoranaPreview above -- see
  // GuardianPanelHost's own comment on this field.
  // The travel panel's live selection. An accessor rather than a plain field
  // because the Lab's door previews wherever the player is currently going:
  // moving the selection re-points the door in the same gesture, with no
  // separate refresh call for the panel to remember to make.
  blochEpoch: number | null = null;
  private blochPreviewWorld: number | null = null;
  get blochPreview(): number | null {
    return this.blochPreviewWorld;
  }
  set blochPreview(world: number | null) {
    this.blochPreviewWorld = world;
    this.refreshDoorPreview();
  }
  // The door station's own motif, kept so its opening can be re-pointed.
  private doorMotif?: Phaser.GameObjects.Container;
  // Everything buildStationGrid put on screen, so a rebuild can clear exactly
  // what the last one placed, plus the row of labels that grid was built for
  // -- an unchanged signature means there is nothing to rebuild.
  private stationObjects: Phaser.GameObjects.GameObject[] = [];
  private stationSignature = '';
  // A World 10 map left in progress was laid out for the form the player was
  // carrying at the time (world/generators/world10.ts dispatches its shape on
  // the player's own material type), so transmuting or fusing in the Lab
  // invalidates it. Set by applyPlayerForm and spent by whichever way out of
  // the room the player takes (takeWorld10Reshape), which then lays out a
  // fresh map instead of resuming that one.
  private world10NeedsRegenerate = false;
  // The room's light layer, repainted in place whenever the player's crystal
  // changes (relightRoom).
  private roomGlow?: Phaser.GameObjects.Graphics;
  // The room's one floating crystal preview (STYLE.md's "the only crystal
  // render drawn anywhere in the room itself") -- `playerPreview` is the
  // stable tween target (the continuous bob), `playerCrystalGfx` the
  // swappable inner render `applyPlayerForm` destroys/rebuilds after a
  // guardian panel transmutes or fuses the player's crystal, mirroring
  // OverworldScene's own player/playerCrystalGfx split.
  private playerPreview!: Phaser.GameObjects.Container;
  private playerCrystalGfx!: Phaser.GameObjects.Container;

  constructor() {
    super('Hub');
  }

  create() {
    // Applied before `playerMaterial` is read a few lines down (and before
    // any guardian panel can open from this scene) -- Superposition Mode
    // stands every guardian's avatar in the room regardless of
    // `metGuardians`, so a save that has never yet stepped through a world
    // door still needs this same blanket "already unlocked" grant
    // OverworldScene.applySuperpositionLeveling applies on world entry -- see
    // applySuperpositionUnlocks's own comment.
    applySuperpositionUnlocks(this.game.registry);
    this.guardianTooltip = undefined;
    this.shopTab = 'moves';
    music.play('overworld:1');
    this.dialogueContainer = undefined;
    // Read before the room is lit: the Lab's accent lighting is the player's
    // own crystal colour, so the room changes as the player does.
    this.playerMaterial = getPlayerMaterial(this.game.registry);
    this.drawRoom();

    const roomTitle = this.add
      .text(CANVAS_W / 2, 30, 'The Lab', { fontSize: fontPx(this, 18), fontStyle: 'bold', color: '#ffffff' })
      .setOrigin(0.5, 0);

    const roomLine = this.add
      .text(
        CANVAS_W / 2,
        62,
        'A Decoherence is spreading through the quantum material worlds. Master each phase of matter to stabilize it.',
        // Wrapped narrow enough to stay clear of the guardian clusters
        // standing in the two upper corners (spawnGuardianAvatars).
        { fontSize: fontPx(this, 12), fontStyle: 'italic', color: '#cfd8ff', align: 'center', wordWrap: { width: 420 } }
      )
      .setOrigin(0.5, 0);

    // Corner readout, top left with the same look as OverworldScene's own
    // qumatessence HUD -- a guardian's shop panel (Noether/Landau/Majorana/
    // Anderson/Kondo/Feynman/Skłodowska-Curie/Bloch's per-destination unlock)
    // can now open and spend directly from the Lab, so the balance it reads
    // and deducts from needs to be visible here too, not just mid-world.
    this.qumatessence = (this.game.registry.get('qumatessence') as number) || 0;
    this.tokenText = addQumatessenceCounter(this, 8, 8, this.qumatessence).setDepth(50);
    // A long balance at the large text size keeps clear of the room's name.
    for (let px = parseFloat(String(this.tokenText.style.fontSize)); px > 12 && this.tokenText.x + this.tokenText.width > roomTitle.x - roomTitle.width / 2 - 8; px--) {
      this.tokenText.setFontSize(px - 1);
    }
    // The room's own name and line stand down for a panel: they are centred
    // where every panel opens, and read through its backing. The stations
    // and the guardians are the room itself and stay, dimmed with it.
    this.panelChrome = new PanelChrome(this, this.tokenText, [roomTitle, roomLine]);

    this.playerMaterial = getPlayerMaterial(this.game.registry);
    this.playerPreview = this.add.container(CANVAS_W / 2, 230);
    this.playerCrystalGfx = makeCrystal(this, 46, this.playerMaterial.color, this.playerMaterial.variant, {
      seed: this.playerMaterial.name,
      hybrid: this.playerMaterial.hybridParents,
      dopant: getPlayerDopantLook(this.game.registry),
    });
    this.playerPreview.add(this.playerCrystalGfx);
    this.tweens.add({ targets: this.playerPreview, y: 220, duration: 1000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    this.spawnGuardianAvatars();

    this.buildStationGrid(true);

    // Reverse direction of OverworldScene's own keydown-ENTER (which sends
    // the player *to* the Hub, always via returnToHub()'s saveMapState()) --
    // pressing Enter while standing in the Lab sends them back *out*, to
    // exactly the world and position they left (resumeWorld() above), not
    // necessarily the door station's own frontier-world target -- so opening
    // and closing the Lab from *any* world (not just the player's furthest
    // one) always lands them back exactly where they were. Same one-panel-
    // at-a-time guard the door station's own click handler uses. A fresh
    // save with nothing in progress yet (no resumable `mapState`) leaves
    // Enter a no-op here. Resuming in place is the point of this key, so it
    // regenerates only where the door does: a World 10 map whose shape the
    // player's new form has outdated.
    onKeyPress(this, 'ENTER', () => {
      if (this.dialogueContainer) return;
      const world = this.resumeWorld();
      if (world === undefined) return;
      changeScene(this, 'Overworld', { world, regenerate: this.takeWorld10Reshape(world) });
    });
    installFullscreenKey(this);

    // The stations stand where a world's own way into the Lab was pressed.
    armPressGrace(SCENE_GRACE_MS);
    this.maybeShowLabTip();
  }

  // Every station in the room -- Qumatex and the door (which always exist),
  // then the reference/settings stations (scenes/panels/hubStations.ts's
  // LAB_STATIONS) filtered down to whichever the player has actually
  // unlocked, Abilities needing a first passive learned (LAB_STATIONS' own
  // `visible` checks) -- on one console: the door in a row of its own, the rest
  // in rows of CONSOLE_COLUMNS with no gap for a station that isn't visible
  // yet. Every station carries its own small `art/labMotifs.ts` motif --
  // Qumatex a crystal grid, the door a freestanding lit archway.
  //
  // Rebuilt rather than built once, because what belongs here can change
  // without the player leaving the room: buying a first passive from
  // Franklin's avatar is what makes Abilities visible. `closeDialogue` calls
  // this after every panel, and the signature check makes that a no-op unless
  // the row of labels actually differs.
  //
  // The signature is labels only, deliberately. The Settings station's
  // text-size preset also feeds this layout, but changing it re-renders only
  // that panel -- the room's title, blurb and guardian labels, all built in
  // create(), keep the size they were built at until the scene next starts.
  // Rebuilding the stations alone on a font change would single them out as
  // the one thing in the room at the new size.
  private buildStationGrid(afterSceneCreate = false) {
    // A scene restart re-runs create() but not the class field initializers
    // above (this scene is long-lived -- see closeDialogue), so the previous
    // visit's tracking has to be dropped here. Without it the signature check
    // below would match against a grid Phaser has already torn down, and skip
    // drawing one at all.
    if (afterSceneCreate) {
      this.stationObjects = [];
      this.stationSignature = '';
    }

    const doorMotif = (scene: Phaser.Scene, size: number) => makeDoorMotif(scene, size, this.doorDestination());
    const stations: { label: string; onClick: () => void; motif?: (scene: Phaser.Scene, size: number) => Phaser.GameObjects.Container }[] = [
      { label: this.doorLabel(), onClick: () => this.enterWorld(), motif: doorMotif },
      { label: 'Qumatex', onClick: () => this.showMaterialdex(), motif: makeQumatexMotif },
      ...LAB_STATIONS.filter((station) => station.visible(this)).map((station) => ({
        label: station.label,
        onClick: () => station.onClick(this),
        motif: station.motif,
      })),
    ];

    const signature = stations.map((station) => station.label).join('|');
    if (this.stationObjects.length && signature === this.stationSignature) return;
    this.stationSignature = signature;
    // The door's motif pulses on a `repeat: -1` tween hung on a Graphics child
    // inside its container (art/labMotifs.ts), and Phaser keeps running a tween
    // whose target has been destroyed, so the kill has to walk descendants.
    for (const obj of this.stationObjects) {
      killTweensDeep(this, obj);
      obj.destroy();
    }
    this.stationObjects = [];
    this.doorMotif = undefined;

    // Every station button is the same size, so the console reads as one
    // instrument: the text size is the preset's until the longest label no
    // longer fits its cell, or the rows the height there is.
    const [door, ...rest] = stations;
    const rows = Math.ceil(rest.length / CONSOLE_COLUMNS);
    const cellW = Math.floor((CONSOLE_W - 2 * CONSOLE_PAD_X - (CONSOLE_COLUMNS - 1) * CONSOLE_GAP) / CONSOLE_COLUMNS);
    const heights = (px: number) => {
      const button = fingerHeight(Math.ceil(px * 0.93) + 2 * STATION_PAD_Y);
      return { button, total: 2 * CONSOLE_PAD_Y + button + rows * (button + CONSOLE_GAP) };
    };
    let px = Math.round(13 * fontScale(this));
    const widest = (at: number) => {
      const probe = this.add.text(0, 0, '', { fontSize: `${at}px`, backgroundColor: PLATE_BUTTON });
      const w = Math.max(...rest.map((station) => probe.setText(station.label).width));
      probe.destroy();
      return w;
    };
    const labelLeft = STATION_PAD_X + STATION_MOTIF_SIZE + STATION_MOTIF_GAP;
    while (px > 10 && (widest(px) > cellW - labelLeft - STATION_PAD_X || heights(px).total > CONSOLE_BOTTOM - CONSOLE_TOP_MIN)) px -= 1;
    const { button, total } = heights(px);
    const top = CONSOLE_BOTTOM - total;
    const left = Math.round((CANVAS_W - CONSOLE_W) / 2);

    this.stationObjects.push(addPanelFrame(this, CANVAS_W / 2, top + total / 2, CONSOLE_W, total, MENU_BORDER));
    const doorRow = this.addStation(CANVAS_W / 2, top + CONSOLE_PAD_Y, 0, button, door, px, 0);
    makePrimary(doorRow.button);
    this.doorMotif = doorRow.motif;
    rest.forEach((station, i) => {
      const x = left + CONSOLE_PAD_X + (i % CONSOLE_COLUMNS) * (cellW + CONSOLE_GAP);
      const y = top + CONSOLE_PAD_Y + (1 + Math.floor(i / CONSOLE_COLUMNS)) * (button + CONSOLE_GAP);
      this.addStation(x + cellW / 2, y, cellW, button, station, px, i + 1);
    });
  }

  // One station of the console: a button with its small motif
  // (`art/labMotifs.ts`) standing inside it, left of the label. Centred at
  // `x`; `width` 0 lets the button take the width its label asks for. The
  // motif is a decorative echo of the station's own panel and not a second
  // target, and a click is refused while a panel is open.
  private addStation(
    x: number,
    y: number,
    width: number,
    height: number,
    station: { label: string; onClick: () => void; motif?: (scene: Phaser.Scene, size: number) => Phaser.GameObjects.Container },
    px: number,
    slot: number
  ): { button: Phaser.GameObjects.Text; motif?: Phaser.GameObjects.Container } {
    const wide = width === 0;
    const padX = wide ? 3 * STATION_PAD_X : STATION_PAD_X;
    const btn = this.add
      .text(0, y, station.label, {
        fontSize: `${px}px`,
        color: ON_BUTTON,
        backgroundColor: PLATE_BUTTON,
        padding: { left: padX + STATION_MOTIF_SIZE + STATION_MOTIF_GAP, right: padX, top: (height - Math.ceil(px * 0.93)) / 2, bottom: STATION_PAD_Y },
      })
      .setOrigin(0, 0);
    // The longest world name on the door, at the largest text size.
    while (wide && btn.width > CONSOLE_W - 2 * CONSOLE_PAD_X && px > 10) btn.setFontSize(`${--px}px`);
    btn.setFixedSize(wide ? btn.width : width, height);
    btn.setX(Math.round(x - btn.width / 2));
    btn.setInteractive({ useHandCursor: true }).on('pointerdown', () => {
      if (this.dialogueContainer || inPressGrace()) return;
      station.onClick();
      // The panel's own way out can stand where this button does.
      armPressGrace();
    });
    this.stationObjects.push(btn);
    if (!station.motif) return { button: btn };

    const motif = station.motif(this, STATION_MOTIF_SIZE);
    motif.setPosition(btn.x + padX + STATION_MOTIF_SIZE / 2, y + height / 2);
    this.stationObjects.push(motif);
    // Each motif's line art is one Graphics drawn once and never touched
    // again, painted into a texture of its own (art/bake.ts) in its own place
    // among the container's children, keyed by the station's slot in the
    // grid. The door's portal is repainted as the destination changes and
    // blends additively, so it stays live.
    const live = motif.getData('portal') as Phaser.GameObjects.GameObject | undefined;
    const s = STATION_MOTIF_SIZE;
    motif.list
      .filter((child) => child instanceof Phaser.GameObjects.Graphics && child !== live)
      .forEach((art, i) => bakeLayers(this, `lab-motif-${slot}-${i}`, [art], { x: -s, y: -s, w: s * 2, h: s * 2 }));
    return { button: btn, motif };
  }

  // Where the guardian of world `world` stands: each upper corner holds one
  // cluster, read top-down as one avatar over a pair over a pair, filled in
  // the order GUARDIAN_LEFT_CLUSTER/GUARDIAN_RIGHT_CLUSTER list their worlds.
  // A guardian's slot is fixed by their world, so it never shifts as other
  // guardians are met.
  //
  // `labelRoom` is how wide that slot's name may be drawn, which is not the
  // same as how wide the slot is: the top row of each cluster holds a single
  // guardian with the whole cluster's width to itself, while the two rows
  // under it hold a pair each and have to share. The longest name in the game
  // (Skłodowska-Curie) stands in one of those top rows, and it is only the
  // paired rows that ever have a neighbour close enough to run into. A top row
  // takes the cluster's full width, which still lands inside the frame at both
  // corners and is what lets the longest name hold the gallery's own size at
  // every text-size preset.
  private guardianSlot(world: number): { x: number; y: number; labelRoom: number } {
    const leftIndex = GUARDIAN_LEFT_CLUSTER.indexOf(world);
    const onLeft = leftIndex >= 0;
    const index = onLeft ? leftIndex : GUARDIAN_RIGHT_CLUSTER.indexOf(world);
    const row = index === 0 ? 0 : index <= 2 ? 1 : 2;
    const centerX = onLeft ? GUARDIAN_CLUSTER_CX : CANVAS_W - GUARDIAN_CLUSTER_CX;
    const x = row === 0 ? centerX : centerX + ((index - 1) % 2 === 0 ? -GUARDIAN_SLOT_W / 2 : GUARDIAN_SLOT_W / 2);
    return {
      x,
      y: GUARDIAN_ROW_TOP + row * GUARDIAN_ROW_PITCH,
      labelRoom: row === 0 ? 2 * GUARDIAN_SLOT_W : GUARDIAN_SLOT_W - 6,
    };
  }

  // The Lab's guardian gallery: every guardian the player has met (every
  // guardian at all in Superposition Mode) stands in the room as their own
  // avatar -- the same `art/<guardian>.ts` builder their overworld sprite and
  // their panel's own header use -- and clicking one opens that guardian's
  // panel directly, with no roster list in between. An unmet guardian leaves
  // their slot empty (guardianSlot), so the corners fill in as the player
  // works through the worlds.
  private spawnGuardianAvatars() {
    const met = (this.game.registry.get('metGuardians') as string[]) ?? [];
    const superposition = this.isSuperpositionMode();

    for (const guardian of OverworldScene.guardianRoster()) {
      if (!superposition && !met.includes(guardian.id)) continue;
      const slot = this.guardianSlot(guardian.world);

      // The whole slot -- avatar plus label -- is one click target. It lives
      // on a plain rectangle rather than on the avatar container itself
      // because a Phaser Container has no hit area of its own, so making one
      // interactive without an explicit geometry is exactly the dead target
      // this is meant to avoid.
      const plate = this.add
        .rectangle(slot.x, slot.y + GUARDIAN_PLATE_DROP, GUARDIAN_SLOT_W - 4, GUARDIAN_SLOT_H, 0x8fa0ff, GUARDIAN_PLATE_REST_ALPHA)
        .setInteractive({ useHandCursor: true });

      const avatar = guardian.avatar(this, GUARDIAN_AVATAR_SCALE);
      avatar.setPosition(slot.x, slot.y + GUARDIAN_FLOAT / 2);
      this.tweens.add({
        targets: avatar,
        y: slot.y - GUARDIAN_FLOAT / 2,
        duration: GUARDIAN_FLOAT_MS + 170 * guardian.world,
        delay: (guardian.world * 730) % GUARDIAN_FLOAT_MS,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });

      const label = this.add
        .text(slot.x, slot.y + GUARDIAN_LABEL_DROP, guardian.shortName, {
          fontSize: fontPx(this, GUARDIAN_LABEL_BASE_PX),
          color: GUARDIAN_LABEL_COLOR,
        })
        .setOrigin(0.5, 0);
      // A long surname is stepped down in whole pixels until it fits the room
      // its own slot has (guardianSlot's `labelRoom`) rather than wrapped or
      // trimmed, so neighbouring slots' labels never touch. Stepped on the
      // *rendered* size rather than the base one, since the same base px is
      // 1.5x wider at the Large text-size preset. Every name in the game fits
      // its own room at every preset, so the gallery reads at one size; the
      // step-down is the guard that keeps that true if a longer one is added.
      let labelPx = Math.round(GUARDIAN_LABEL_BASE_PX * fontScale(this));
      while (label.width > slot.labelRoom && labelPx > GUARDIAN_LABEL_MIN_PX) {
        labelPx -= 1;
        label.setFontSize(`${labelPx}px`);
      }

      plate.on('pointerover', () => {
        // A slot offers nothing while a panel is open (the click below is a
        // no-op then), so it doesn't light up or float a readout either.
        if (this.dialogueContainer) return;
        plate.setFillStyle(0x8fa0ff, GUARDIAN_PLATE_HOVER_ALPHA);
        label.setColor(guardian.labelColor);
        avatar.setScale(1.12);
        this.showGuardianTooltip(guardian, slot);
      });
      plate.on('pointerout', () => {
        plate.setFillStyle(0x8fa0ff, GUARDIAN_PLATE_REST_ALPHA);
        label.setColor(GUARDIAN_LABEL_COLOR);
        avatar.setScale(1);
        this.hideGuardianTooltip();
      });
      plate.on('pointerdown', () => {
        // Same guard every station click uses.
        if (this.dialogueContainer || inPressGrace()) return;
        this.hideGuardianTooltip();
        playGuardianChime();
        guardian.open?.(this);
      });
    }
  }

  // Full name plus the one-line "what they teach" blurb, floating just under
  // the hovered avatar and clamped horizontally to stay on canvas -- the room
  // itself only has width for a surname, so this is where a guardian says what
  // they actually offer before the player commits a click to finding out. Even
  // the bottom row's readout lands well above the canvas floor, so it always
  // opens downward.
  private showGuardianTooltip(guardian: GuardianRosterEntry, slot: { x: number; y: number }) {
    this.hideGuardianTooltip();

    const width = 200;
    const padding = 6;
    const container = this.add.container(0, 0).setDepth(60);
    this.guardianTooltip = container;

    // Capped text scale, the same tradeoff Franklin's pane/showAbilitiesPanel
    // make: a guardian's full name is one long unbreakable word ("Skłodowska-
    // Curie's"), which word wrap can't split, so at the Large preset an
    // uncapped size would push it past this fixed-width box.
    const scale = Math.min(fontScale(this), 1.3);
    const wrapW = width - padding * 2;

    const name = this.add
      .text(0, 0, guardian.name, {
        fontSize: `${Math.round(10 * scale)}px`,
        color: guardian.labelColor,
        fontStyle: 'bold',
        align: 'center',
        wordWrap: { width: wrapW },
      })
      .setOrigin(0.5, 0);
    const blurb = this.add
      .text(0, 0, guardian.blurb, { fontSize: `${Math.round(9 * scale)}px`, color: '#cfd8ff', align: 'center', wordWrap: { width: wrapW } })
      .setOrigin(0.5, 0);

    const height = name.height + 3 + blurb.height + padding * 2;
    const centerX = Phaser.Math.Clamp(slot.x, width / 2 + 4, CANVAS_W - width / 2 - 4);
    const top = slot.y + GUARDIAN_LABEL_DROP + 18;

    const bg = addPanelFrame(this, centerX, top + height / 2, width, height, MENU_BORDER);
    name.setPosition(centerX, top + padding);
    blurb.setPosition(centerX, top + padding + name.height + 3);
    container.add([bg, name, blurb]);
  }

  private hideGuardianTooltip() {
    this.guardianTooltip?.destroy(true);
    this.guardianTooltip = undefined;
  }

  // First contextual tutorial tip (data/tutorial.ts): the Lab is always the
  // very first scene a new save ever sees (TitleScene hands off here before
  // the player has left for World 1), so it's the natural place for a
  // one-time "welcome, here's this room" popup -- the rest of the tutorial
  // tips fire contextually in OverworldScene as each later feature comes up.
  private maybeShowLabTip() {
    if (this.dialogueContainer) return;
    if (hasSeenTip(this.game.registry, 'lab')) return;
    markTipSeen(this.game.registry, 'lab');
    persistFromRegistry(this.game.registry);
    // Marked either way, popup only when the Settings station's Tutorial Tips
    // row is on -- the Lab's own Tutorial and Story stations both key a topic
    // off this tip, and they fill in on the same schedule for a player who
    // asked not to be stopped by it.
    if (!tutorialTipsEnabled(this.game.registry)) return;
    this.showPanel(TUTORIAL_TIPS.lab.title, tipBodyFor('lab', storyLength(this.game.registry)));
  }

  // Builds the Lab as an actual room -- ceiling, back wall with built-in
  // furniture/machinery, and a tiled floor -- rather than one undifferentiated
  // gradient from top to bottom. Static (drawn once here, never redrawn in an
  // `update()` -- this scene has none), so the extra shape count is free.
  private drawRoom() {
    const floorTop = 340; // the console straddles this seam, standing against the counter
    const g = this.add.graphics();
    const glow = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
    this.roomGlow = glow;

    // Ceiling band, visually distinct from the wall below it (a seam line at
    // the boundary) so the room reads as having actual architecture instead
    // of one flat gradient -- a few recessed light panels along it read as
    // overhead lab lighting.
    const ceilingH = 46;
    g.fillStyle(0x0d0d1f, 1);
    g.fillRect(0, 0, CANVAS_W, ceilingH);
    // Evenly spaced across the ceiling as a fraction of CANVAS_W, so the
    // light panels stay symmetric at any canvas width.
    for (const cx of [CANVAS_W * 0.25, CANVAS_W * 0.5, CANVAS_W * 0.75]) {
      g.fillStyle(0x2a3a5c, 0.6);
      g.fillRect(cx - 40, 14, 80, 9);
    }
    g.lineStyle(2, 0x3a3a5c, 0.7);
    g.lineBetween(0, ceilingH, CANVAS_W, ceilingH);

    // Back wall -- the same dark blue-purple gradient the room always had,
    // now confined between the ceiling seam and the floor instead of running
    // the full canvas height.
    g.fillGradientStyle(0x1a1a2e, 0x1a1a2e, 0x242440, 0x242440, 1);
    g.fillRect(0, ceilingH, CANVAS_W, floorTop - ceilingH);

    // Conduit pipes running the width of the wall, with rivets at regular
    // intervals -- machinery implied without drawing an actual machine.
    g.lineStyle(3, 0x2a2a48, 0.6);
    g.lineBetween(0, 92, CANVAS_W, 92);
    g.lineBetween(0, 100, CANVAS_W, 100);
    g.fillStyle(0x1e1e36, 0.85);
    for (let x = 18; x < CANVAS_W; x += 46) {
      g.fillCircle(x, 92, 2.4);
      g.fillCircle(x, 100, 2.4);
    }

    // Two wall-mounted instrument panels, dark screens with a faint glow and
    // a couple of scanlines -- readable as lab monitors without drawing an
    // actual UI on them. Symmetric about the room's center.
    for (const px of [CANVAS_W / 2 - 145, CANVAS_W / 2 + 145]) {
      g.fillStyle(0x1c1c34, 1);
      g.fillRect(px - 45, 176, 90, 56);
      g.lineStyle(2, 0x3a3a5c, 0.8);
      g.strokeRect(px - 45, 176, 90, 56);
      g.lineStyle(1, 0x3a4a6c, 0.5);
      g.lineBetween(px - 39, 196, px + 39, 196);
      g.lineBetween(px - 39, 212, px + 39, 212);
    }

    // The light the ceiling panels throw, each a shaft that widens and fades on
    // its way down to the counter.
    for (const cx of [CANVAS_W * 0.25, CANVAS_W * 0.5, CANVAS_W * 0.75]) {
      const steps = 56;
      for (let i = 0; i < steps; i++) {
        const f = i / steps;
        const y = 23 + f * (LAMP_REACH - 23);
        const half = 40 + 62 * f;
        g.fillStyle(LAMP_LIGHT, 0.16 * (1 - f) ** 1.3);
        g.fillRect(cx - half, y, 2 * half, (LAMP_REACH - 23) / steps);
      }
    }

    // Workbench/counter along the base of the wall, with cabinet-door seams
    // and a lit countertop edge -- the stations (added after this, in
    // `create()`) stand in front of it rather than floating in empty space.
    const counterY = 272;
    g.fillStyle(0x14142a, 1);
    g.fillRect(0, counterY, CANVAS_W, floorTop - counterY);
    g.lineStyle(2, 0x4a4a7c, 0.6);
    g.lineBetween(0, counterY, CANVAS_W, counterY);
    g.lineStyle(1, 0x2a2a48, 0.7);
    for (let x = 40; x < CANVAS_W; x += 80) g.lineBetween(x, counterY, x, floorTop);

    // Floor: a tiled/grating look (alternating tile shading plus a grid of
    // seam lines) rather than a flat fill with only vertical rules -- each
    // tile is still a single flat color (no per-tile diagonal shading; floors
    // read better flat, per the overworld's own ground tiles).
    const tileW = 40;
    const tileH = 35;
    for (let ty = floorTop; ty < CANVAS_H; ty += tileH) {
      for (let tx = 0; tx < CANVAS_W; tx += tileW) {
        const parity = (Math.round((tx - 0) / tileW) + Math.round((ty - floorTop) / tileH)) % 2;
        g.fillStyle(parity === 0 ? 0x14142a : 0x18182f, 1);
        g.fillRect(tx, ty, tileW, tileH);
      }
    }
    g.lineStyle(1, 0x3a3a5c, 0.35);
    for (let tx = 0; tx <= CANVAS_W; tx += tileW) g.lineBetween(tx, floorTop, tx, CANVAS_H);
    for (let ty = floorTop; ty <= CANVAS_H; ty += tileH) g.lineBetween(0, ty, CANVAS_W, ty);

    // The structure never changes once drawn, so it is painted into a texture
    // (art/bake.ts); the lighting above it is repainted when the player
    // transmutes, and blends additively, so it stays live.
    bakeLayers(this, 'lab-room', [g], { x: 0, y: 0, w: CANVAS_W, h: CANVAS_H });
    this.relightRoom();
  }

  // Everything in the room that reads as *light* -- the ceiling panels, the
  // instrument screens, and the pool on the floor beneath where the player's
  // crystal floats -- painted in the player's own crystal colour. That is one
  // of the Lab's two signals (the other being its door), and it is what makes
  // a functional hub reflect the player rather than decorate itself: the room
  // changes as the player does. Structure -- wall, counter, monitor bezels,
  // floor tiles -- keeps its own colours, so this reads as lighting rather
  // than as a repaint.
  //
  // Repainted into the same Graphics rather than a fresh one, so a
  // transmutation re-lights the room without lifting the glow above the
  // stations standing in front of it.
  private relightRoom() {
    const glow = this.roomGlow;
    if (!glow) return;
    const accent = this.playerMaterial.color;
    glow.clear();
    for (const cx of [CANVAS_W * 0.25, CANVAS_W * 0.5, CANVAS_W * 0.75]) {
      glow.fillStyle(blend(accent, 0xffffff, 0.5), 0.35);
      glow.fillRect(cx - 34, 16, 68, 4);
    }
    for (const px of [CANVAS_W / 2 - 145, CANVAS_W / 2 + 145]) {
      glow.fillStyle(accent, 0.14);
      glow.fillRect(px - 39, 182, 78, 44);
    }
    for (let r = 90; r >= 30; r -= 20) {
      glow.fillStyle(accent, 0.05);
      glow.fillCircle(CANVAS_W / 2, 250, r);
    }
  }

  private rivalDefeated(): Record<number, boolean> {
    return (this.game.registry.get('rivalDefeated') as Record<number, boolean>) ?? {};
  }

  // The furthest world the player has unlocked: world 1 until its rival
  // falls, then world 2, and so on -- each world's own rival being beaten is
  // what opens the next one, so this just walks the chain rather than
  // hardcoding a fixed handful of worlds. Capped at the last built world
  // (BUILT_WORLDS's own max) so a player who beats World 10's rival and
  // returns to the Hub before the finale panel fires lands back in World 10
  // itself, rather than a nonexistent World 11 no world data/wild pool/rival/
  // guardian is ever defined for.
  private highestUnlockedWorld(): number {
    const defeated = this.rivalDefeated();
    const maxWorld = Math.max(...BUILT_WORLDS);
    let world = 1;
    while (defeated[world] && world < maxWorld) world += 1;
    return world;
  }

  // Public, not private -- part of GuardianPanelHost (see the class-level
  // comment above), read by guardian panel files the same way they read
  // OverworldScene's own copy.
  isSuperpositionMode(): boolean {
    return !!this.game.registry.get('superpositionMode');
  }

  // Whether stepping through the door into `world` actually resumes the
  // player's in-progress position there rather than generating a fresh map.
  // `visitedWorlds` alone isn't enough to promise that -- it's part of the
  // persisted save (data/save.ts), but the map snapshot it would resume from
  // (OverworldScene's `mapState` registry key, written by its own
  // saveMapState()/returnToHub()) is deliberately registry-only and does not
  // survive a page reload -- so this checks both, the same two facts
  // OverworldScene.create() itself checks (`saved.world === this.world &&
  // !this.regenerate`) before deciding whether to restoreMap() or
  // generateMap(). Read only through resumeWorld() below, which asks it about
  // whatever world `mapState` actually holds; the door station (doorTarget())
  // and the Enter key both go through that one accessor, so they agree on
  // where "back" is. Superposition Mode resumes in place the same way Story
  // Mode does -- it pre-seeds `visitedWorlds` with all of BUILT_WORLDS (see
  // OverworldScene.create), so this reduces to just the `mapState` check.
  private canResumeWorld(world: number): boolean {
    const visited = (this.game.registry.get('visitedWorlds') as number[]) ?? [];
    if (!visited.includes(world)) return false;
    const mapState = this.game.registry.get('mapState') as { world: number } | undefined;
    return mapState?.world === world;
  }

  // The label names the destination itself (data/materials.ts's WORLD_NAMES,
  // the same names Bloch's destination rows and each world's own entry banner
  // use) rather than its number, so the door reads as a way back to a place
  // the player remembers walking rather than an index into a list.
  private doorLabel(): string {
    const { world, resume } = this.doorTarget();
    return resume ? `Back to ${worldName(world)}` : `Enter ${worldName(world)}`;
  }

  // Where the door station leads, and whether that trip resumes a map in
  // progress or lays out a fresh one. "Back to exactly where I was"
  // (`resumeWorld()`) comes first in both modes, so opening the Lab from an
  // earlier world and stepping straight back out through the door lands the
  // player in that world rather than somewhere they never chose to go. Only
  // when there is genuinely nothing to resume -- a fresh save that has never
  // left the Lab, or a page reload, `mapState` being registry-only -- does
  // the door fall back to a first trip out: the player's frontier world in
  // Story Mode (`highestUnlockedWorld()`), World 1 in Superposition Mode,
  // which has no frontier since every world unlocks at once. Bloch's
  // destination rows stay the way to jump somewhere other than where the
  // player stands, the door itself being a way back rather than a way
  // onward.
  private doorTarget(): { world: number; resume: boolean } {
    const resumed = this.resumeWorld();
    if (resumed !== undefined) return { world: resumed, resume: true };
    return { world: this.isSuperpositionMode() ? 1 : this.highestUnlockedWorld(), resume: false };
  }

  private enterWorld() {
    const { world, resume } = this.doorTarget();
    const reshape = this.takeWorld10Reshape(world);
    changeScene(this, 'Overworld', { world, regenerate: !resume || reshape });
  }

  // Whether this trip out has to lay out a fresh map even though there is one
  // to resume: only World 10, and only after a transmutation/fusion in the Lab
  // has changed the type its shape was dispatched on.
  //
  // Consumed rather than merely read, and consumed on the way out rather than
  // cleared on the way in: the mark has to outlive anything that re-enters
  // this room (the Title Screen station and back, say) and be spent by the
  // trip that actually acts on it, or the map it describes could be resumed
  // later still wearing the old shape. Every exit spends it -- the door, the
  // Enter key, and Bloch's `advanceToWorld` -- and it clears for any
  // destination, since once the player has walked out to some other world
  // there is no World 10 map left in `mapState` for the mark to be about.
  private takeWorld10Reshape(world: number): boolean {
    const stale = this.world10NeedsRegenerate;
    this.world10NeedsRegenerate = false;
    return world === 10 && stale;
  }

  // Where the door currently leads, and therefore what its opening shows:
  // whatever world the travel panel has selected while that panel is open,
  // and otherwise the door's own destination -- by default the world and
  // position the player left.
  private doorDestination(): number {
    if (this.blochPreviewWorld != null) return this.blochPreviewWorld;
    return this.doorTarget().world;
  }

  private refreshDoorPreview() {
    if (this.doorMotif) setDoorMotifDestination(this.doorMotif, this.doorDestination());
  }

  // The world (and, via canResumeWorld's own mapState check, exact
  // position) the player actually left from when OverworldScene's own
  // keydown-ENTER sent them here (returnToHub -- always saveMapState()
  // first) -- not necessarily their highest-unlocked world. A player who
  // opens the Lab from an earlier world (Bloch's teleport hub, or walking
  // back through an earlier world's own door, both of which land somewhere
  // other than the frontier) gets handed back that exact world, by the Enter
  // key and the door station alike; sending them to `highestUnlockedWorld()`
  // instead would silently generate a fresh map on a world they never chose
  // to (re)start. Undefined only when there's genuinely nowhere to return
  // to: a fresh save that has never left the Lab, or (mapState being
  // registry-only) after a page reload.
  private resumeWorld(): number | undefined {
    const mapState = this.game.registry.get('mapState') as { world: number } | undefined;
    return mapState && this.canResumeWorld(mapState.world) ? mapState.world : undefined;
  }

  // GuardianPanelHost state accessors -- identical bodies to OverworldScene's
  // own (both just read the registry), duplicated rather than shared per
  // CODEMAP.md's "Guardian panels" tradeoff.
  getUnlockedMoves(): string[] {
    return (this.game.registry.get('unlockedMoves') as string[]) ?? [];
  }

  getVisitedWorlds(): number[] {
    return (this.game.registry.get('visitedWorlds') as number[]) ?? [];
  }

  getDefeatedMaterials(): DiscoveredMaterial[] {
    return (this.game.registry.get('defeatedMaterials') as DiscoveredMaterial[]) ?? [];
  }

  // Bloch's own explicit travel action (his destination rows) -- the one
  // deliberate way a guardian panel can move the player, whether opened by
  // walking up to Bloch mid-world or clicking his avatar in the Lab. Always
  // a fresh map (`regenerate: true`), matching OverworldScene's own
  // `advanceToWorld` -- picking a destination is a genuine, first-class trip
  // there, not a "resume" the way the Hub door's own `enterWorld` is.
  advanceToWorld(world: number, enterFrom: 'start' | 'goal' = 'start') {
    this.closeDialogue();
    // Already regenerating, so the reshape mark has nothing left to ask for --
    // but it still has to be spent here, or it would outlive this trip and
    // force a spurious regeneration of a World 10 map that is already correct.
    this.takeWorld10Reshape(world);
    changeScene(this, 'Overworld', { world, regenerate: true, enterFrom });
  }

  // Sets the player's current crystal form and persists it -- HubScene's
  // counterpart to OverworldScene.applyPlayerForm, called by the same
  // Dresselhaus/Majorana panel code (transmuteInto/becomeHybrid) regardless
  // of which scene the player opened that guardian in. Redraws the Lab's own
  // floating crystal preview in place rather than an overworld sprite. The
  // World 10 map-shape rule OverworldScene.applyPlayerForm handles by
  // regenerating on the spot is handled here by marking the map in progress
  // stale (`world10NeedsRegenerate`), since the room the player is standing
  // in is the Lab and the new shape is only owed on the way out.
  // HP is never intrinsic to a crystal form (see
  // that function's own comment) -- capped by `wildHpForWorld` for the world
  // the door will actually take the player to (`doorTarget()`), so
  // transmuting after Bloch-teleporting or walking back to an earlier world
  // doesn't leave an HP cap for a world they aren't headed to. Arriving in
  // that world tops the number back up to its own cap anyway
  // (OverworldScene's levelHpToWorld), so this clamp only matters for the
  // stretch of Lab time between the transmutation and the trip out.
  applyPlayerForm(material: Material) {
    this.game.registry.set('playerForm', material);
    const { world, resume } = this.doorTarget();
    if (world === 10 && resume) this.world10NeedsRegenerate = true;
    const worldMaxHp = wildHpForWorld(world);
    const clampedHp = Math.min((this.game.registry.get('playerHp') as number) ?? worldMaxHp, worldMaxHp);
    this.game.registry.set('playerHp', clampedHp);
    persistFromRegistry(this.game.registry);

    this.playerMaterial = material;
    // The room's light follows the crystal it is keyed to, so a transmutation
    // re-lights the Lab in the same gesture. A dope leaves the form alone, so
    // refreshPlayerCrystal on its own doesn't re-light anything.
    this.relightRoom();
    this.refreshPlayerCrystal();
  }

  // Rebuilds the Lab's floating crystal preview from the player's current
  // form and doped-in impurity -- HubScene's counterpart to
  // OverworldScene.refreshPlayerCrystal, called by applyPlayerForm above and
  // by Anderson's dope (a new impurity guest on an unchanged body).
  refreshPlayerCrystal() {
    killTweensDeep(this, this.playerCrystalGfx);
    this.playerCrystalGfx.destroy();
    this.playerCrystalGfx = makeCrystal(this, 46, this.playerMaterial.color, this.playerMaterial.variant, {
      seed: this.playerMaterial.name,
      hybrid: this.playerMaterial.hybridParents,
      dopant: getPlayerDopantLook(this.game.registry),
    });
    this.playerPreview.add(this.playerCrystalGfx);
  }

  // Farewell-only footer (no Face-the-Rival/Continue action) -- every
  // guardian panel but the rival gate itself (OverworldScene-only,
  // never opened from the Lab) uses this, so it's the only footer variant
  // GuardianPanelHost needs to provide.
  renderFarewellFooter(container: Phaser.GameObjects.Container, footerY: number): number {
    const btn = this.addDialogueButtonAt(container, CANVAS_W / 2, footerY, 'Farewell', () => this.closeDialogue(), 260);
    return footerY + btn.height;
  }

  // See OverworldScene.renderCancelFarewellFooter for the rationale --
  // duplicated rather than shared, same tradeoff as every other cross-cutting
  // dialogue helper both GuardianPanelHost implementers provide.
  renderCancelFarewellFooter(
    container: Phaser.GameObjects.Container,
    footerY: number,
    cancelLabel: string,
    onCancel: () => void
  ): number {
    const a = this.addDialogueButtonAt(container, CANVAS_W / 2 - 118, footerY, cancelLabel, () => { if (!inPressGrace()) onCancel(); }, 210);
    const b = this.addDialogueButtonAt(container, CANVAS_W / 2 + 118, footerY, 'Farewell', () => { if (!inPressGrace()) this.closeDialogue(); }, 210);
    return footerY + Math.max(a.height, b.height);
  }

  addDialogueButton(container: Phaser.GameObjects.Container, y: number, label: string, onClick: () => void) {
    return this.addDialogueButtonAt(container, CANVAS_W / 2, y, label, onClick, 480);
  }

  // A quiz answer, which unlike every other dialogue button may carry a
  // formula in its label (ui/mathtext.ts) and then needs a drawn plate and
  // an explicit hit area instead of a text background. Answers with no
  // formula in them stay ordinary dialogue buttons.
  addQuestionButton(container: Phaser.GameObjects.Container, y: number, label: string, onClick: () => void) {
    // An answer is a sentence, so it is set in the face of the question.
    if (!hasMath(label)) return this.addDialogueButton(container, y, label, onClick).setFontFamily(GAME_FONT_FAMILY);
    const btn = makeFormulaButton(
      this,
      CANVAS_W / 2,
      y,
      label,
      {
        fontSizePx: 13 * fontScale(this),
        color: ON_BUTTON,
        wrapWidth: 480,
        backgroundColor: PLATE_BUTTON,
        padX: 10,
        padY: 5,
      },
      onClick
    );
    container.add(btn);
    return btn;
  }

  // Shared pager for candidate-crystal lists -- identical to OverworldScene's
  // own renderPagedButtons (see that method's own comment for the
  // measure-real-row-height-and-pack rationale), duplicated per
  // CODEMAP.md's "Guardian panels" tradeoff rather than shared.
  renderPagedButtons<T extends { name: string }>(
    container: Phaser.GameObjects.Container,
    y: number,
    items: T[],
    page: number,
    maxPerPage: number,
    labelFor: (item: T) => string,
    onPick: (item: T) => void,
    onPageChange: (page: number) => void,
    isDim?: (item: T) => boolean
  ): number {
    const sample = this.add.text(-1000, -1000, 'Sample', { fontSize: fontPx(this, 13), padding: { x: 10, y: 5 } });
    const rowH = fingerHeight(sample.height) + 6;
    sample.destroy();
    const reservedTail = rowH * 2;
    const reservedControls = rowH;

    const measureRowHeight = (label: string) => {
      const t = this.add.text(-2000, -2000, label, {
        fontSize: fontPx(this, 13),
        padding: { x: 10, y: 5 },
        align: 'center',
        wordWrap: { width: 480 },
      });
      const h = fingerHeight(t.height) + 6;
      t.destroy();
      return h;
    };
    const rowHeights = items.map((item) => measureRowHeight(labelFor(item)));
    const pack = (available: number): T[][] => {
      const result: T[][] = [];
      let current: T[] = [];
      let used = 0;
      items.forEach((item, i) => {
        const h = rowHeights[i];
        if (current.length > 0 && (current.length >= maxPerPage || used + h > available)) {
          result.push(current);
          current = [];
          used = 0;
        }
        current.push(item);
        used += h;
      });
      result.push(current);
      return result;
    };
    const withoutControls = pack(CANVAS_H - y - reservedTail);
    const pages = withoutControls.length <= 1 ? withoutControls : pack(CANVAS_H - y - reservedTail - reservedControls);

    const totalPages = pages.length;
    const clampedPage = Phaser.Math.Clamp(page, 0, totalPages - 1);
    const pageItems = pages[clampedPage];
    pageItems.forEach((item) => {
      const btn = this.addDialogueButton(container, y, labelFor(item), () => onPick(item));
      if (isDim?.(item)) btn.setAlpha(0.5);
      y += btn.height + 6;
    });
    if (totalPages > 1) {
      const prev = this.addDialogueButtonAt(
        container,
        CANVAS_W / 2 - 170,
        y,
        PREV_LABEL,
        () => {
          if (clampedPage > 0) onPageChange(clampedPage - 1);
        },
        120
      );
      if (clampedPage === 0) prev.setAlpha(0.35);
      const next = this.addDialogueButtonAt(
        container,
        CANVAS_W / 2 + 170,
        y,
        NEXT_LABEL,
        () => {
          if (clampedPage < totalPages - 1) onPageChange(clampedPage + 1);
        },
        120
      );
      if (clampedPage === totalPages - 1) next.setAlpha(0.35);
      const controlsRowH = Math.max(prev.height, next.height);
      const pageLabel = this.add
        .text(CANVAS_W / 2, y, `Page ${clampedPage + 1}/${totalPages}`, { fontSize: fontPx(this, 11), color: REFERENCE_BLUE_GREY_HEX })
        .setOrigin(0.5, 0);
      pageLabel.setY(y + (controlsRowH - pageLabel.height) / 2);
      container.add(pageLabel);
      y += controlsRowH + 6;
    }
    return y;
  }

  private addButton(x: number, y: number, label: string, onClick: () => void, fontSizePxOverride?: string): Phaser.GameObjects.Text {
    const btn = this.add
      .text(x, y, label, {
        fontSize: fontSizePxOverride ?? fontPx(this, 14),
        color: ON_BUTTON,
        backgroundColor: PLATE_BUTTON,
        padding: { x: 8, y: 4 },
        align: 'center',
        wordWrap: { width: 320 },
      })
      .setOrigin(0.5, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', onClick);
    return forFinger(btn);
  }

  // Same button look as addButton above, but taking an explicit container
  // (so a panel's content can be built top-down, each button appended to
  // that panel's own container) and wrap width -- the shape
  // scenes/panels/hubStations.ts's ported panels need, mirroring
  // OverworldScene's own addDialogueButtonAt exactly (same cross-cutting
  // dialogue-infrastructure tradeoff CODEMAP.md's "Guardian panels" section
  // documents for that scene).
  addDialogueButtonAt(
    container: Phaser.GameObjects.Container,
    x: number,
    y: number,
    label: string,
    onClick: () => void,
    wrapWidth = 230,
    fontSizePxOverride?: string
  ): Phaser.GameObjects.Text {
    const btn = this.add
      .text(x, y, label, {
        fontSize: fontSizePxOverride ?? fontPx(this, 13),
        color: ON_BUTTON,
        backgroundColor: PLATE_BUTTON,
        padding: { x: 10, y: 5 },
        align: 'center',
        wordWrap: { width: wrapWidth },
      })
      .setOrigin(0.5, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', onClick);
    container.add(forFinger(btn));
    return btn;
  }

  // Every real compound in the game (allCrystals()), each paired with
  // whether the player has actually discovered it (registry
  // discoveredMaterials, set by OverworldScene.recordDiscovery) -- an
  // undiscovered entry still has a slot in this list, masked down to "???"
  // by renderMaterialdexPanel, so the index reads as a checklist of the
  // whole game rather than only ever growing entries already found.
  // Alphabetical by the compound's real name regardless of discovery state,
  // so the left-column list has one stable order rather than reshuffling as
  // more crystals are found.
  private materialdexIndex(): MaterialdexEntry[] {
    const discoveredNames = new Set(
      ((this.game.registry.get('discoveredMaterials') as DiscoveredMaterial[]) ?? []).map((m) => m.name)
    );
    return allCrystals()
      .map((material) => ({ material, discovered: discoveredNames.has(material.name) }))
      .sort((a, b) => a.material.name.localeCompare(b.material.name));
  }

  // materialdexIndex() narrowed by the current type filter.
  private filteredMaterialdexIndex(): MaterialdexEntry[] {
    return this.materialdexIndex().filter(
      ({ material }) => this.materialdexTypeFilter === 'all' || material.type === this.materialdexTypeFilter
    );
  }

  private showMaterialdex() {
    this.materialdexListPage = 0;
    this.materialdexTypeFilter = 'all';
    this.materialdexSelectedName = this.materialdexIndex()[0]?.material.name ?? null;
    this.renderMaterialdexPanel();
  }

  // Two-column layout: every compound's name as its own clickable row in a
  // left column (as many as fit on one screen, paginated only once the full
  // list outgrows that), and a right-hand detail pane (crystal render, name,
  // physics blurb) for whichever row is currently selected
  // (materialdexSelectedName) -- lets a player scan ~90+ compound names at
  // once instead of stepping through them one at a time.
  private renderMaterialdexPanel() {
    this.closeDialogue();
    const container = this.add.container(0, 0).setDepth(100);
    this.dialogueContainer = container;

    const totalAll = this.materialdexIndex().length;
    const discoveredAll = this.materialdexIndex().filter((e) => e.discovered).length;
    const entries = this.filteredMaterialdexIndex();

    const panelW = LIST_DETAIL_PANEL_W;
    const top = 16;
    const bottomMargin = 14;
    const panelLeft = CANVAS_W / 2 - panelW / 2;
    let y = top;

    const titleText = this.add
      .text(CANVAS_W / 2, y, `Qumatex: ${discoveredAll}/${totalAll} discovered`, {
        fontSize: fontPx(this, 14),
        color: GOLD_ACCENT_HEX,
        fontStyle: 'bold',
      })
      .setOrigin(0.5, 0);
    container.add(titleText);
    // A small purple prism by the title -- this panel's detail pane already
    // renders the selected compound's own real crystal (below), which
    // already carries the "themed motif" STYLE.md's Lab-panels section asks
    // for, so the title only gets this flourish rather than a second full
    // left-side motif column competing with the two-column list/detail
    // layout. Distinct from the small crystal-grid motif this station's own
    // room button carries (art/labMotifs.ts's makeQumatexMotif).
    const titleIcon = makeCrystal(this, 16, 0x9a6ad9, 'prism');
    titleIcon.setPosition(titleText.x - titleText.width / 2 - 16, titleText.y + titleText.height / 2);
    container.add(titleIcon);
    y += titleText.height + 8;

    // Type filter -- cycles through every MaterialType (TYPE_LOOK's own
    // keys) plus "All," narrowing which rows appear in the left column.
    const filterBtn = this.addButton(
      CANVAS_W / 2,
      y,
      `Type: ${this.materialdexTypeFilter === 'all' ? 'All' : materialTypeLabel(this.materialdexTypeFilter)} ${TURN_ON}`,
      () => {
        const types = Object.keys(TYPE_LOOK) as MaterialType[];
        const options: (MaterialType | 'all')[] = ['all', ...types];
        const currentIndex = options.indexOf(this.materialdexTypeFilter);
        this.materialdexTypeFilter = options[(currentIndex + 1) % options.length];
        this.materialdexListPage = 0;
        const filtered = this.filteredMaterialdexIndex();
        this.materialdexSelectedName = filtered[0]?.material.name ?? null;
        this.renderMaterialdexPanel();
      },
      fontPx(this, 10)
    );
    container.add(filterBtn);
    y += filterBtn.height + 10;

    const columnsTop = y;
    const columns = listDetailColumns(panelLeft);
    const { leftX, leftColW, dividerX, rightColW, rightColCenterX } = columns;

    // Left column: as many name rows as fit (renderListColumn, STYLE.md's
    // "List+detail panels") -- reserves space for this column's own
    // Prev/Next+page-label row and the panel's shared Close-button footer
    // whether or not either ends up showing, so a page that happens to fit
    // exactly doesn't get a taller neighbor once one of them appears.
    const listResult = renderListColumn({
      scene: this,
      container,
      x: leftX,
      y: columnsTop,
      width: leftColW,
      items: entries,
      idFor: (e) => e.material.name,
      labelFor: (e) => (e.discovered ? materialDisplayName(e.material) : '???'),
      nameFor: (e) => e.material.name,
      colorFor: (e) => (e.discovered ? '#cfd8ff' : '#6a7396'),
      selectedId: this.materialdexSelectedName,
      page: this.materialdexListPage,
      onPageChange: (page) => {
        this.materialdexListPage = page;
        this.renderMaterialdexPanel();
      },
      onSelect: (e) => {
        this.materialdexSelectedName = e.material.name;
        this.renderMaterialdexPanel();
      },
      emptyText: 'No materials\nof this type.',
    });
    this.materialdexListPage = listResult.page;
    const leftY = listResult.bottom;

    // Right column: the selected compound's crystal render, name, and
    // physics blurb, driven by materialdexSelectedName.
    const selectedEntry =
      this.materialdexIndex().find((e) => e.material.name === this.materialdexSelectedName) ?? entries[0] ?? null;

    let rightY = columnsTop;
    if (selectedEntry) {
      const { material, discovered } = selectedEntry;
      const crystal = makeCrystal(
        this,
        DETAIL_CRYSTAL_SIZE,
        discovered ? material.color : 0x33394a,
        material.variant,
        discovered ? { seed: material.name, hybrid: material.hybridParents } : { plain: true }
      );
      // Same fixed art block every list+detail detail pane opens with
      // (scenes/panels/listDetail.ts), so this pane and a guardian's read at
      // the same weight.
      const crystalBlockH = DETAIL_STAGE_H;
      crystal.setPosition(rightColCenterX, rightY + crystalBlockH / 2);
      container.add(crystal);
      rightY += crystalBlockH;

      const nameText = this.add
        .text(rightColCenterX, rightY, discovered ? materialDisplayName(material) : '???', {
          fontSize: fontPx(this, 14),
          color: '#ffffff',
          fontStyle: 'bold',
          align: 'center',
          wordWrap: { width: rightColW },
        })
        .setOrigin(0.5, 0);
      container.add(nameText);
      rightY += nameText.height + 8;

      // Blurb length varies a lot (one line for a short entry, half a dozen
      // for a longer one) -- shrink the font in whole-px steps, floor 9,
      // rather than letting a long blurb push the panel's shared footer off
      // the bottom of the canvas.
      const blurb = discovered
        ? materialBlurb(material)
        : 'Not yet discovered. Find and battle this quantum material out in the field to catalogue it.';
      const scale = fontScale(this);
      let blurbBase = 12;
      const blurbText = this.add
        .text(rightColCenterX, rightY, blurb, {
          fontSize: `${Math.round(blurbBase * scale)}px`,
          color: '#cfd8ff',
          align: 'left',
          wordWrap: { width: rightColW },
          lineSpacing: 5,
        })
        .setOrigin(0.5, 0);
      container.add(blurbText);
      const reservedBelow = 8 + 30 + bottomMargin; // gap + footer-button estimate + margin
      while (rightY + blurbText.height + reservedBelow > CANVAS_H - 10 && blurbBase > 9) {
        blurbBase -= 1;
        blurbText.setFontSize(`${Math.round(blurbBase * scale)}px`);
      }
      // The longest blurbs at the Large text size still pass the bottom of the
      // canvas at that floor; closing the lines up is what is left to give.
      if (rightY + blurbText.height + 8 + bottomMargin > CANVAS_H - 4) blurbText.setLineSpacing(2);
      rightY += blurbText.height + 8;
    }

    const leftBottom = renderListColumnFooter(this, container, columns, leftY + 10, 'Close', () => this.closeDialogue());
    const columnsBottom = Math.max(leftBottom, rightY);
    insertColumnDivider(this, container, dividerX, columnsTop, columnsBottom);

    const panelTop = top - LAB_TITLE_PAD;
    this.insertMaterialdexPanelBg(container, panelW, panelTop, columnsBottom + bottomMargin - panelTop);
  }

  // Background rectangle for the Qumatex panel, inserted behind
  // everything once renderMaterialdexPanel above knows the real content
  // height.
  private insertMaterialdexPanelBg(container: Phaser.GameObjects.Container, panelW: number, top: number, height: number) {
    const panel = addPanelFrame(this, CANVAS_W / 2, top + height / 2, panelW, height, MENU_BORDER);
    container.addAt(panel, 0);
  }

  // The Lab's one-off welcome tip (maybeShowLabTip) is this method's only
  // caller -- Qumatex builds its own panel (renderMaterialdexPanel) since it
  // isn't one of scenes/panels/hubStations.ts's seven stations. Kept on the
  // same measured-top-down-layout/shrink-to-fit pattern as those anyway, so
  // a one-off popup doesn't look like a different panel era.
  private showPanel(title: string, body: string) {
    const container = this.add.container(0, 0).setDepth(100);
    this.dialogueContainer = container;

    const panelWidth = 560;
    const top = 20;
    let y = top;

    const titleText = this.add
      .text(CANVAS_W / 2, y, title, {
        fontSize: fontPx(this, 15),
        color: LAB_TITLE_COLOR,
        fontStyle: 'bold',
        align: 'center',
        wordWrap: { width: panelWidth - 60 },
      })
      .setOrigin(0.5, 0);
    container.add(titleText);
    y += titleText.height + 14;

    const scale = fontScale(this);
    let bodyBase = 12;
    const bodyText = this.add
      .text(CANVAS_W / 2, y, body, {
        fontSize: `${Math.round(bodyBase * scale)}px`,
        color: '#cfd8ff',
        align: 'center',
        wordWrap: { width: panelWidth - 60 },
        lineSpacing: 6,
      })
      .setOrigin(0.5, 0);
    container.add(bodyText);
    const reservedBelow = 18 + 46 + 12; // gap + close-button estimate + bottom margin
    while (y + bodyText.height + reservedBelow > CANVAS_H - 10 && bodyBase > 9) {
      bodyBase -= 1;
      bodyText.setFontSize(`${Math.round(bodyBase * scale)}px`);
    }
    y += bodyText.height + 18;

    const closeBtn = this.addDialogueButtonAt(container, CANVAS_W / 2, y, 'Close', () => this.closeDialogue(), 260);
    y += closeBtn.height + 12;

    const panelTop = top - LAB_TITLE_PAD;
    const panelHeight = y - panelTop;
    const panel = addPanelFrame(this, CANVAS_W / 2, panelTop + panelHeight / 2, panelWidth, panelHeight, MENU_BORDER);
    container.addAt(panel, 0);
  }

  // Public, not private -- see the dialogueContainer field comment above.
  // Shared by every panel this scene opens -- the Lab tip, Qumatex, and
  // scenes/panels/hubStations.ts's seven stations --
  // renderMaterialdexPanel/hubStations.ts's own panels call this first to
  // clear their own previous container on a redraw (filter change, row
  // pick, list paging, settings change) before rebuilding.
  closeDialogue() {
    stopMoveEffectPreview();
    if (this.dialogueContainer) killTweensDeep(this, this.dialogueContainer);
    this.dialogueContainer?.destroy(true);
    this.dialogueContainer = undefined;
    // The room's stations, the door among them, lie under a panel's "Close".
    armPressGrace();
    // Same per-guardian session-field reset as OverworldScene.closeDialogue()
    // -- without it, walking away mid-pick (Farewell rather than Never mind)
    // from Anderson's two-step panel left the stale host pick in place for
    // the rest of the session, since this scene is long-lived and never
    // re-runs its class field initializers.
    this.dresselhausPage = 0;
    this.majoranaPage = 0;
    this.andersonSelection = null;
    this.andersonPage = 0;
    this.andersonMovePage = 0;
    this.blochPage = 0;
    this.feynmanPage = 0;
    this.feynmanPreview = null;
    this.tutorialPage = 0;
    this.tutorialSelectedIndex = 0;
    this.storyPage = 0;
    this.storySelectedIndex = 0;
    this.movesPage = 0;
    this.movesSelectedId = null;
    this.abilitiesPage = 0;
    this.abilitiesSelectedId = null;
    this.settingsCategory = DEFAULT_SETTINGS_CATEGORY;
    this.dresselhausPreview = null;
    this.andersonHostPreview = null;
    this.majoranaPreview = null;
    this.noetherMovePreview = null;
    this.noetherMovePage = 0;
    this.noetherStatPreview = null;
    this.noetherStatPage = 0;
    this.kondoMovePreview = null;
    this.landauMovePreview = null;
    this.curieMovePreview = null;
    this.landauClassPreview = null;
    this.curieClassPreview = null;
    this.landauClassPage = 0;
    this.curieClassPage = 0;
    this.kondoMovePage = 0;
    this.franklinPreview = null;
    this.franklinPage = 0;
    this.blochPreview = null;
    this.blochEpoch = null;

    // A panel that just closed may have changed which stations belong in the
    // room: learning a first passive from Franklin's avatar is what puts
    // Abilities there. No-op unless the row of labels actually differs.
    this.buildStationGrid();
  }
}
