import Phaser from 'phaser';
import { LANGUAGES, capitals, chooseLanguage, deviceLanguage, languageChosen, say } from '../i18n';
import { changeScene, isLeaving } from '../ui/sceneChange';
import { addPanelFrame } from '../ui/waveFrame';
import { clearSave, hasSave, loadSave } from '../data/save';
import { edition, isUltraposition, setTrial, setUltraposition, switchEdition } from '../data/edition';
import { music } from '../audio/music';
import { CANVAS_W, CANVAS_H } from '../art/perspective';
import { addFastGraphics } from '../art/fastGraphics';
import { bakeLayers } from '../art/bake';
import { killTweensDeep, makeCrystal } from '../art/crystals';
import { buildQumatuomiMap, drawQumatuomiPlate, QUMATUOMI_NATIVE_W } from '../art/qumatuomiMap';
import { hashSeed, seededRandom } from '../art/colors';
import { makeHalo } from '../art/tokens';
import { DISPLAY_FONT_FAMILY, LOGO_FONT_FAMILY } from '../ui/gameFont';
import { MENU_BORDER, ON_BUTTON, ON_CHOSEN, ON_PRIMARY, PLATE_BUTTON, PLATE_CHOSEN, PLATE_PRIMARY } from '../ui/theme';
import { drawStarNetwork } from '../art/stars';
import { makeStripPipeline } from '../art/strip';
import { ensureFxTextures, FX_TEX, paintGroundAhead } from '../art/fxTextures';
import { PLAYER_MATERIAL, findMaterialByName } from '../data/materials';
import { fontPx, fontScale } from '../ui/text';
import { forFinger, widen } from '../ui/touch';
import { isHandheldDevice } from '../data/settings';
import { fullscreenCorner, installFullscreenKey } from '../ui/fullscreen';
import { armPressGrace, inPressGrace } from '../ui/pressGrace';
import { addScrim } from './panels/scrim';
import { paintLabGuardiansAhead } from './HubScene';
import type { Border, TitleLook } from '../ultraquantum/titleLooks';

type ShowcaseEntry = { name: string; size: number; dx: number; dy: number; duration: number; delay: number };

// How the two framing elements sit around the showcase/title/buttons stack:
// the finished star network (art/stars.ts's World 10 form) across the top of
// the sky, and the Qumatuomi map lying behind the whole stack as one
// cut plate, a land the title and the buttons float over. The network is
// meaningless as anything but a constellation until the player has walked
// Worlds 7-10, and a recognition afterwards. The map always shows all ten
// worlds, each with a spark on it: like the showcase, this is a "world full of
// places" branding image, not a reflection of the player's own save.
//
// `horizonY` is where drawStarNetwork lets the network end, and `topReserve`
// the part of it that the content stack centres below.
const TITLE_STARS = { horizonY: 126, topReserve: 40 };
const TITLE_MAP_W = 640;
const TITLE_MAP_Y = 310;
// The land is veiled toward the sky so that the words over it stay the
// brightest thing there.
const TITLE_MAP_VEIL = 0x141c4a;
const TITLE_MAP_VEIL_ALPHA = 0.34;
// The gradient's own top color, which the star network's light is blended
// toward so the constellation sits in this screen's air rather than on top
// of it.
const TITLE_SKY = 0x070a20;
const TITLE_SKY_MID = 0x20255a;
const TITLE_SKY_LOW = 0x4b3a86;
const TITLE_GLOW = 0x8fe6ff;
const TITLE_SHADE = 0x080c28;
// The same under the sky of the edition.
const TITLE_SHADE_EDITION = 0x1a1468;
const TITLE_WORDS = '#dfe7ff';
// They stand on the map, whatever its colour is there.
const TITLE_WORDS_SHADE = { offsetX: 0, offsetY: 0, color: '#060a24', blur: 7, fill: true };
// On the picture of the edition they have a dark edge as well.
const wordsOnMap = () => ({ shadow: TITLE_WORDS_SHADE, ...(edition() ? { stroke: edition()?.titleLook()?.wordsEdge ?? edition()?.titleLook()?.name?.edge ?? '#1a1260', strokeThickness: 4 } : {}) });
// The game's name is a drawn thing and not reading text, so its size does not
// follow the text-size preset.
const TITLE_LOGO_PX = 48;
const TITLE_LOGO_MAX_W = CANVAS_W - 40;
// The line under it that names the edition.
const TITLE_EDITION_PX = 23;

// A "character-select roster" branding image: fourteen compounds of the game as
// they are met in it, chosen so that no two look alike: all ten habits a
// crystal can have are here, and two that share one differ in colour. It says "a world full of different materials", whatever the
// player's own save holds; the Hub is where the player's own crystal gets its
// own moment. No fusion stands among them: a fusion is something the player
// makes, and it is drawn as two bodies in one.
//
// They stand in two rows rather than one big cluster so the whole thing stays a
// shallow band instead of eating vertical space the title/buttons below need.
// `dx`/`dy` are offsets from drawShowcaseCrystals's own `(centerX, topY)`
// origin, not absolute canvas coordinates.
//
// Every entry in a row is the same size. A roster image is a comparison, and
// a comparison whose members are drawn at different sizes says one specimen
// matters more than another -- which is not a claim this game makes about its
// materials. Depth is carried by the two rows being different sizes from each
// other, not by ranking within a row.
//
// Back row: smaller, more numerous, spread across most of the canvas width
// -- reads as a shelf of specimens rather than a decorative cluster.
const FAR_SHOWCASE: ShowcaseEntry[] = [
  { name: 'Graphene', size: 15, dx: -360, dy: 14, duration: 1300, delay: 0 },
  { name: 'Strontium Copper Borate', size: 15, dx: -270, dy: 20, duration: 1400, delay: 140 },
  { name: 'Monolayer NiI₂', size: 15, dx: -180, dy: 10, duration: 1250, delay: 260 },
  { name: 'Diamond', size: 15, dx: -90, dy: 16, duration: 1350, delay: 320 },
  { name: 'Monolayer SnTe', size: 15, dx: 0, dy: 18, duration: 1500, delay: 60 },
  { name: 'Fe(Te,Se)', size: 15, dx: 90, dy: 12, duration: 1350, delay: 200 },
  { name: 'Cerium Cobalt Indide', size: 15, dx: 180, dy: 20, duration: 1200, delay: 100 },
  { name: 'Europium Oxide', size: 15, dx: 270, dy: 10, duration: 1450, delay: 40 },
  { name: 'Gallium Nitride', size: 15, dx: 360, dy: 16, duration: 1300, delay: 220 },
];
// Front row: fewer and nearer, so bigger than the back row -- and uniform
// within itself, for the reason above. The centre entry is still drawn last,
// so where the row's own bobbing brings two together the middle one passes in
// front.
const NEAR_SHOWCASE: ShowcaseEntry[] = [
  { name: 'Iron', size: 32, dx: -280, dy: 58, duration: 1150, delay: 260 },
  { name: 'Silicon', size: 32, dx: -140, dy: 54, duration: 1250, delay: 60 },
  { name: 'Bi₂Te₃', size: 32, dx: 0, dy: 58, duration: 1100, delay: 0 },
  { name: 'MnBi₂Te₄', size: 32, dx: 140, dy: 54, duration: 1300, delay: 120 },
  { name: 'Hafnium Oxide', size: 32, dx: 280, dy: 58, duration: 1400, delay: 180 },
];

// How much closer together the back row stands in the edition on a phone or a tablet, whose
// full screen button may lie over the corner that its last crystal reaches there.
const SHOWCASE_BESIDE_BUTTON = () => (fullscreenCorner() ? (CANVAS_W / 2 - fullscreenCorner() - 24) / 360 : 1);

// The game's actual boot scene (main.ts lists this first) -- also where one
// of the two localStorage save slots (data/save.ts, one per starting mode)
// gets loaded into the Phaser registry, the runtime source of truth every
// later scene reads/writes. Every other scene assumes these registry keys
// already exist, so this load has to happen before any of them can run.
export class TitleScene extends Phaser.Scene {
  // The on-screen content (showcase, title, buttons, mode picker, hint) --
  // torn down and rebuilt by redrawContent() every time the mode picker
  // switches, since the "Continue"/"New Game" label (on both the button and
  // the SPACE hint), the "erase save" line, and the mode picker's own
  // highlight all depend on which mode is currently selected.
  private root?: Phaser.GameObjects.Container;
  // The star network's Graphics, redrawn every frame by update() so the
  // finished network twinkles the same way it does in World 10's sky. Lives
  // outside root: the framing elements don't depend on mode/save state, so a
  // mode switch never rebuilds them.
  private starsG?: Phaser.GameObjects.Graphics;
  // The erase confirm while it is up, else null. Every control beneath it
  // (Continue/New Game, SPACE, the mode picker, the erase line itself) checks
  // this and stands down, the same way HubScene's controls check
  // dialogueContainer: the popup draws over the screen but does not stop
  // clicks reaching what is under it, and a mode switch made under an open
  // "erase your save?" would change which save it is about.
  private popup: Phaser.GameObjects.Container | null = null;

  // The version asked for last.
  private wanted = false;
  // Whether the player has picked the mode, or comes back from playing it.
  private modeChosen = false;
  // The baked sky and map with the sparks on it, and whether they are the edition's.
  private backdrop: Phaser.GameObjects.GameObject[] = [];
  private backdropExtended = false;

  constructor() {
    super('Title');
  }

  create() {
    // The spectacle moves' painted textures (art/fxTextures.ts), made once
    // here at boot so no battle pays for them on a first cast.
    ensureFxTextures(this);
    paintGroundAhead(this);
    makeStripPipeline(this);
    const registry = this.game.registry;
    // Phaser reuses the scene instance, so a popup left open when the player
    // last started from here was destroyed with that visit's display list.
    this.popup = null;
    this.wanted = !!edition();
    // A trial of the checks (src/ultraquantum/trial.ts) ends here, and the slot is that
    // of the player's run again.
    setTrial(false);

    // Which mode is preselected when the title screen loads. A player who
    // came back here from the Lab's own Title Screen station mid-session
    // keeps the mode they were already playing -- the registry's flag is the
    // live answer, and re-deciding from the save slots would drop a
    // Superposition-Mode player into their Story save just because they have
    // one. `superpositionMode` is written only by loadIntoRegistry below, so
    // an unset flag is exactly the cold-boot case, and that is where the save
    // slots decide instead: whichever mode has an existing save if only one
    // of the two does, so a returning player lands directly on their own
    // "Continue" instead of an empty picker. Story Mode is the tiebreak when
    // both or neither have a save yet, since it's the primary progression and
    // Superposition Mode is an explicit testing/exploration extra layered on
    // top of it. Ultraposition Mode is taken when it alone has a save.
    const live = registry.get('superpositionMode') as boolean | undefined;
    const storySaved = hasSave(false);
    const superpositionSaved = hasSave(true);
    const initialSuperposition = live ?? (!storySaved && superpositionSaved);
    this.modeChosen = live !== undefined;
    if (!this.modeChosen && this.onlyUltrapositionSaved()) this.loadIntoRegistry(true, true);
    else this.loadIntoRegistry(initialSuperposition, isUltraposition());

    music.play('overworld:1');

    this.backdrop = [];
    this.drawBackdrop();

    // The star network at the top -- the machine already lurking over the
    // title, before the game has said a word about it. update() below
    // redraws it each frame for the twinkle.
    this.starsG = addFastGraphics(this);
    installFullscreenKey(this);
    if (languageChosen()) this.openTitle();
    else this.askLanguage(() => this.openTitle());
  }

  // The name, the buttons and the key that begins.
  private openTitle() {
    this.redrawContent(this.game.registry);

    // Once, so a held or repeated SPACE can't queue the Hub twice; a press
    // an open popup refuses re-arms it for the next one, and so does the key
    // still held down from picking a language.
    const onSpace = (event: KeyboardEvent) => {
      if (this.popup || event.repeat) this.input.keyboard!.once('keydown-SPACE', onSpace);
      else this.start();
    };
    this.input.keyboard!.once('keydown-SPACE', onSpace);

    // The switch between the original game and the Ultraquantum edition
    // (data/edition.ts), which no button on this screen shows. Read off
    // the place of the key, since Alt makes another letter of it on some
    // keyboards. Phaser hands the same event over again when several keys go
    // down within one frame, so each one counts once.
    let taken: KeyboardEvent | null = null;
    this.input.keyboard!.on('keydown', (event: KeyboardEvent) => {
      if (event.code !== 'KeyU' || !event.ctrlKey || !event.altKey || event.repeat || event === taken || this.popup) return;
      taken = event;
      event.preventDefault();
      void this.play(!this.wanted);
    });
  }

  // Changes to the original game or to the Ultraquantum edition. Both play the same run,
  // so the save is read again as the other version sees it. Ultraposition Mode belongs
  // to the edition, and the original game goes on in Superposition Mode.
  private async play(extended: boolean) {
    this.wanted = extended;
    await switchEdition(extended).catch(() => {});
    if (!this.scene.isActive() || isLeaving(this) || this.wanted !== extended) {
      // While the edition was still being fetched somebody has begun to play, with the
      // run as the original game reads it, or has gone back. So the original game it stays.
      if (extended) void switchEdition(false);
      return;
    }
    // An edition that could not be fetched leaves the original game.
    this.wanted = !!edition();
    if (!this.modeChosen && this.onlyUltrapositionSaved()) this.loadIntoRegistry(true, true);
    else this.loadIntoRegistry(!!this.game.registry.get('superpositionMode'));
    if (this.backdropExtended !== !!edition()) this.drawBackdrop();
    this.redrawContent(this.game.registry);
    armPressGrace();
  }

  // Whether Ultraposition Mode is the only mode of the edition with a save. The name of
  // its slot goes by the mode that is on.
  private onlyUltrapositionSaved(): boolean {
    if (!edition() || hasSave(false) || hasSave(true)) return false;
    setUltraposition(true);
    const saved = hasSave(true);
    setUltraposition(false);
    return saved;
  }

  update(time: number) {
    if (!this.starsG) return;
    this.starsG.clear();
    drawStarNetwork({ g: this.starsG, world: 10, horizonY: TITLE_STARS.horizonY, target: edition()?.titleLook()?.ramp[0][1] ?? TITLE_SKY, now: time, drown: 0.35 });
  }

  // The sky and the map never change while this screen is up, and the map
  // is the most expensive thing the game draws anywhere -- thousands of
  // region fills and texture marks re-tessellated every frame -- so both
  // are baked into one texture (art/bake.ts). The edition has a picture of its
  // own, so it is made again when the version changes.
  private drawBackdrop() {
    this.backdrop.forEach((part) => {
      this.tweens.killTweensOf(part);
      part.destroy();
    });
    this.backdropExtended = !!edition();
    const { layers, places } = this.paintBackdrop();
    const image = bakeLayers(this, 'title-backdrop', layers, { x: 0, y: 0, w: CANVAS_W, h: CANVAS_H });
    const sparks = this.addWorldSparks(places);
    // The hidden layers go with it: it is painted from them after a lost context.
    this.backdrop = [image, ...sparks, ...layers];
    // Behind the content that stands there already.
    [...sparks].reverse().forEach((spark) => this.children.sendToBack(spark));
    this.children.sendToBack(image);
  }

  // Everything behind the content that stands still, bottom layer first: the
  // sky with its small stars and the light behind the network, the map as a
  // cut plate (art/qumatuomiMap.ts), and the shade the buttons stand on. Built
  // once at create(), and kept beneath root in the display list.
  private paintBackdrop(): { layers: Phaser.GameObjects.GameObject[]; places: { x: number; y: number }[] } {
    const sky = this.add.graphics();
    const midY = Math.round(CANVAS_H * 0.6);
    sky.fillGradientStyle(TITLE_SKY, TITLE_SKY, TITLE_SKY_MID, TITLE_SKY_MID, 1);
    sky.fillRect(0, 0, CANVAS_W, midY);
    sky.fillGradientStyle(TITLE_SKY_MID, TITLE_SKY_MID, TITLE_SKY_LOW, TITLE_SKY_LOW, 1);
    sky.fillRect(0, midY, CANVAS_W, CANVAS_H - midY);
    const rand = seededRandom(hashSeed('title-sky'));
    for (let i = 0; i < 90; i++) {
      sky.fillStyle(0xcfe0ff, 0.15 + rand() * 0.45);
      sky.fillCircle(rand() * CANVAS_W, rand() * 330, 0.4 + rand() * 0.8);
    }
    const glow = this.add.image(CANVAS_W / 2, 120, FX_TEX.glow).setDisplaySize(720, 620).setTint(TITLE_GLOW).setAlpha(0.3);

    const map = buildQumatuomiMap(this, {
      width: TITLE_MAP_W,
      height: TITLE_MAP_W,
      discoveredWorlds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      unmarked: true,
    });
    const plate = drawQumatuomiPlate(this, TITLE_MAP_W / QUMATUOMI_NATIVE_W);
    const veil = plate.veil(TITLE_MAP_VEIL).setAlpha(TITLE_MAP_VEIL_ALPHA);
    const x = CANVAS_W / 2;
    for (const part of [plate.below, map.container, veil, plate.above]) part.setPosition(x, TITLE_MAP_Y);
    const shade = this.add.image(x, 352, FX_TEX.glow).setDisplaySize(860, 380).setTint(TITLE_SHADE).setAlpha(0.8);
    // The edition has a sky of its own, and the lower part of the country in its light.
    const place = { x, y: TITLE_MAP_Y, scale: TITLE_MAP_W / QUMATUOMI_NATIVE_W };
    const uqSky = edition()?.paintTitleSky(this, place);
    const half = edition()?.paintTitleHalf(this, place);
    if (half) {
      veil.setAlpha(TITLE_MAP_VEIL_ALPHA / 2);
      const [tint, alpha] = edition()?.titleLook()?.shade ?? [TITLE_SHADE_EDITION, 0.62];
      shade.setTint(tint).setAlpha(alpha);
    }
    if (uqSky) {
      this.children.sendToBack(uqSky);
      [sky, glow].forEach((part) => part.destroy());
    }
    const over = [map.container, veil, plate.above, ...(half ? [half] : []), shade];
    over.forEach((part) => this.children.bringToTop(part));
    return {
      layers: [...(uqSky ? [uqSky] : [sky, glow]), plate.below, ...over],
      places: plate.places.map((p) => ({ x: x + p.x, y: TITLE_MAP_Y + p.y })),
    };
  }

  // One spark on each world of the map, glowing up and down in turn.
  private addWorldSparks(places: { x: number; y: number }[]) {
    return places.map(({ x, y }, i) => {
      const spark = this.add.graphics({ x, y });
      spark.fillStyle(0x9fe9ff, 0.22);
      spark.fillCircle(0, 0, 9);
      spark.fillStyle(0xffffff, 0.95);
      const arm = 6.5;
      const waist = 1.2;
      const star = Array.from({ length: 8 }, (_, k) => {
        const r = k % 2 ? waist * 1.4 : arm;
        return new Phaser.Math.Vector2(r * Math.cos((k * Math.PI) / 4), r * Math.sin((k * Math.PI) / 4));
      });
      spark.fillPoints(star, true);
      this.tweens.add({ targets: spark, alpha: { from: 0.3, to: 1 }, duration: 1700, delay: (i * 730) % 3400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      return spark;
    });
  }

  // Loads one mode's save slot into the registry wholesale -- every field,
  // not just `superpositionMode` -- called both at boot and every time the
  // mode picker switches, so switching modes never leaves the *other*
  // mode's qumatessence/unlockedMoves/playerForm/etc. sitting in the
  // registry under the newly-selected mode's flag (which is exactly the
  // save-mixing bug this two-slot split exists to prevent). The in-progress
  // map snapshot (`mapState`, OverworldScene's SavedMapState) belongs to one
  // run rather than to a save slot, so it is dropped rather than reloaded:
  // whichever run is picked from this screen starts by laying out its own
  // world, not by resuming the corridor the previous one left standing.
  private loadIntoRegistry(superposition: boolean, ultraposition = false) {
    const registry = this.game.registry;
    // What The Adapted said belongs to one run, too.
    if (registry.get('superpositionMode') !== superposition || isUltraposition() !== ultraposition) registry.remove('adaptedMet');
    setUltraposition(ultraposition);
    const save = loadSave(superposition);
    registry.remove('mapState');
    registry.set('qumatessence', save.qumatessence);
    registry.set('unlockedMoves', save.unlockedMoves);
    registry.set('playerHp', save.playerHp);
    registry.set('rivalDefeated', save.rivalDefeated);
    registry.set('epoch', save.epoch);
    registry.set('epochUnlocked', save.epochUnlocked);
    registry.set('clearedEpoch', save.clearedEpoch);
    registry.set('epochProgress', save.epochProgress);
    registry.set('discoveredMaterials', save.discoveredMaterials);
    registry.set('playerStats', save.playerStats);
    registry.set('visitedWorlds', save.visitedWorlds);
    registry.set('defeatedMaterials', save.defeatedMaterials);
    registry.set('playerForm', save.playerForm);
    registry.set('metGuardians', save.metGuardians);
    registry.set('tutorialTipsSeen', save.tutorialTipsSeen);
    registry.set('worldLoreSeen', save.worldLoreSeen);
    registry.set('storyBeatsSeen', save.storyBeatsSeen);
    registry.set('superpositionMode', save.superpositionMode);
    registry.set('encounterDensity', save.encounterDensity);
    registry.set('fontScale', save.fontScale);
    registry.set('kondoActiveMove', save.kondoActiveMove);
    registry.set('passivesUnlocked', save.passivesUnlocked);
    registry.set('activePassivesByOwner', save.activePassivesByOwner);
    registry.set('passiveSlotsByOwner', save.passiveSlotsByOwner);
    registry.set('moveClassTuning', save.moveClassTuning);
    registry.set('ultimateClassesUnlocked', save.ultimateClassesUnlocked);
    registry.set('rival9Type', save.rival9Type);
    registry.set('andersonDopant', save.andersonDopant);
    registry.set('musicStyle', save.musicStyle);
    registry.set('musicVolume', save.musicVolume);
    registry.set('sfxVolume', save.sfxVolume);
    registry.set('difficultyTier', save.difficultyTier);
    registry.set('worldSize', save.worldSize);
    registry.set('touchControls', save.touchControls);
    registry.set('tutorialTipsEnabled', save.tutorialTipsEnabled);
    registry.set('storyScreensEnabled', save.storyScreensEnabled);
    registry.set('storyLength', save.storyLength);
    registry.set('blochUnlockedWorlds', save.blochUnlockedWorlds);
    registry.set('dresselhausUnlockedCrystals', save.dresselhausUnlockedCrystals);
    registry.set('andersonUnlockedHosts', save.andersonUnlockedHosts);
    registry.set('majoranaUnlockedResults', save.majoranaUnlockedResults);
    registry.set('moveLevels', save.moveLevels);
    registry.set('carriedMoveLevels', save.carriedMoveLevels);
    registry.set('ultraquantum', save.ultraquantum);
    music.setVolumes(save.musicVolume, save.sfxVolume);
    music.setStyle(save.musicStyle);
    paintLabGuardiansAhead(this);
  }

  // (Re)builds the whole visible screen from the registry's current state,
  // destroying whatever this.root held before -- called at boot and again
  // after every mode-picker switch/erase, so the label, the "erase save"
  // line, and the picker's own highlight always reflect whichever mode is
  // currently loaded rather than a value captured once at create() time.
  // Old children have their tweens killed before anything is torn down,
  // since Phaser doesn't auto-stop a running tween just because its target
  // GameObject is destroyed -- otherwise every mode switch would leave the
  // previous screen's ~14 crystals/buttons still being animated by dead
  // tweens. `killTweensDeep` walks each child's own descendants too, which is
  // what a showcase crystal needs: makeCrystal hangs `repeat: -1` sparkle
  // tweens on objects *inside* the crystal container, and a kill that only
  // saw root's direct children would leave every one of them running. The
  // explicit per-child destroy() beside it makes that list the same one the
  // kill walked, rather than relying on the container's own teardown to reach
  // exactly those objects.
  private redrawContent(registry: Phaser.Data.DataManager) {
    if (this.root) {
      const oldChildren = this.root.list.slice() as Phaser.GameObjects.GameObject[];
      oldChildren.forEach((child) => killTweensDeep(this, child));
      oldChildren.forEach((child) => child.destroy());
      this.root.destroy();
    }

    // Everything below (showcase, title, buttons, mode picker, hint) is laid
    // out top-down in this container's local coordinates first, then the
    // container itself is offset so the *whole composition* centers
    // vertically in the canvas -- the same measure-then-center pattern
    // confirmNewGame below uses for its own popup, needed here because the
    // captions' line counts (and whether the "erase save" line is present)
    // depend on the Settings panel's text-size setting and the save state,
    // so the total height isn't a fixed number to hand-center against.
    const root = this.add.container(0, 0);
    this.root = root;

    // In the picture of the edition they hang higher, over the country and not before it.
    const top = edition()?.titleLook()?.crystalsTop;
    const showcase = top === undefined ? root : this.add.container(0, 0);
    if (showcase !== root) root.add(showcase);
    let y = this.drawShowcaseCrystals(showcase, 8, top === undefined ? 1 : SHOWCASE_BESIDE_BUTTON());

    const title = this.add
      .text(CANVAS_W / 2, y, capitals('World of Quantum Materials'), {
        fontFamily: LOGO_FONT_FAMILY,
        fontSize: `${TITLE_LOGO_PX}px`,
        color: '#ffffff',
        stroke: edition()?.titleLook()?.name?.edge ?? '#0a0d26',
        strokeThickness: 9,
      })
      .setOrigin(0.5, 0);
    // One line in every language: a longer name is set smaller.
    if (title.width > TITLE_LOGO_MAX_W) title.setFontSize(Math.floor((TITLE_LOGO_PX * TITLE_LOGO_MAX_W) / title.width));
    // Lit from above like every plate, with the horizon of the light through
    // the middle of the letters.
    const shine = title.context.createLinearGradient(0, title.height * 0.2, 0, title.height * 0.84);
    const look = edition()?.titleLook();
    (look?.name?.ink ?? [[0, '#ffffff'], [0.3, '#ffffff'], [0.49, '#bdf1ff'], [0.5, '#5fc6e8'], [0.8, '#a9ecff'], [1, '#e8fbff']]).forEach(([at, c]) =>
      shine.addColorStop(at as number, c as string)
    );
    title.setFill(shine);
    root.add(title);
    y = title.y + title.height + 8;
    if (look) {
      y = this.addEditionLine(root, y, look);
    } else if (edition()) {
      const name = this.add
        .text(CANVAS_W / 2, y - 10, 'Ultraquantum edition', { fontFamily: DISPLAY_FONT_FAMILY, fontSize: `${TITLE_EDITION_PX}px`, color: '#e6dcff', stroke: '#1b1450', strokeThickness: 6 })
        .setOrigin(0.5, 0);
      root.add(name);
      y = name.y + name.height + 6;
    }

    const superposition = !!registry.get('superpositionMode');
    const existingSave = hasSave(superposition);
    const label = existingSave ? 'Continue' : 'New Game';
    const startButton = this.add
      .text(CANVAS_W / 2, y, label, {
        fontSize: fontPx(this, 16),
        color: ON_PRIMARY,
        backgroundColor: PLATE_PRIMARY,
        padding: { x: 44, y: 8 },
      })
      .setOrigin(0.5, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        if (!inPressGrace()) this.start();
      });
    root.add(forFinger(startButton));
    y += startButton.height + 8;

    // A save already exists for the currently selected mode, so "Continue"
    // above resumes it -- this is the only path to actually start over,
    // since there is otherwise no way to discard progress once a save has
    // been written once.
    if (existingSave) {
      const erase = this.add
        .text(CANVAS_W / 2, y, 'New Game (erase save)', {
          fontSize: fontPx(this, 12),
          color: '#ff8fa0',
          ...wordsOnMap(),
        })
        .setOrigin(0.5, 0)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => {
          if (!inPressGrace()) this.confirmNewGame();
        });
      root.add(forFinger(erase));
      y += erase.height + 6;
    }

    // Mode picker before the SPACE hint, not after -- it's an actual
    // control (vs. the hint's passive reminder), so it's the one that should
    // stay on-screen if a big text-size setting plus the extra "erase save"
    // line (a returning player only) leaves no room for both above the fold.
    y = this.addModeSelector(root, registry, y);
    // A finger needs no telling which key begins, so where a handheld's taller
    // buttons leave no room for the line it is left out.
    if (!isHandheldDevice() || !existingSave) y = this.addBeginHint(root, y + 12, label);

    // Centered in the space left between what the constellation claims at the
    // top and the bottom of the canvas; the map it is allowed to overlap. Clamped so a tall
    // stack -- an existing save's erase line at the Large text preset -- runs
    // off neither end rather than being centered off the bottom of the screen.
    const centered = TITLE_STARS.topReserve + Math.round((CANVAS_H - TITLE_STARS.topReserve - y) / 2);
    root.y = Phaser.Math.Clamp(centered, 6, Math.max(6, CANVAS_H - y - 6));
    // At one height, wherever the texts below leave the stack.
    if (top !== undefined) showcase.y = top - 8 - root.y;
  }

  // The line that names the edition, in the look of a candidate (ultraquantum/titleLooks.ts).
  // Its glow needs room around the letters, which is no part of the layout.
  private addEditionLine(root: Phaser.GameObjects.Container, y: number, { line }: TitleLook): number {
    const room = line.borders ? 32 : 18;
    const text = line.capitals ? capitals('Ultraquantum edition') : 'Ultraquantum edition';
    if (line.borders) {
      // Each border is the same text once more with a wider stroke, and the letters
      // themselves come last, so that no stroke runs over its neighbour.
      let bottom = 0;
      for (const { width, ink, alpha = 1, blur = 0 } of [...line.borders, { width: 0, ink: line.ink }] as Border[]) {
        const layer = this.add
          .text(CANVAS_W / 2, y - 4 - line.up - room - width / 2, text, {
            fontFamily: edition()!.LINE_FONTS[line.font],
            fontSize: `${line.px}px`,
            color: '#ffffff',
            strokeThickness: width,
            letterSpacing: line.spacing,
            padding: { x: room, y: room },
          })
          .setOrigin(0.5, 0)
          .setAlpha(alpha);
        let paint: string | CanvasGradient = ink as string;
        if (typeof ink !== 'string') {
          paint = layer.context.createLinearGradient(width / 2, 0, layer.width - 2 * room - width / 2, 0);
          for (const [at, c] of ink) paint.addColorStop(at, c);
        }
        if (blur) layer.setShadow(0, 0, typeof ink === 'string' ? ink : ink[ink.length >> 1][1], blur * layer.style.resolution, true, false);
        if (width) layer.setStroke(paint as string, width);
        layer.setFill(paint);
        // The ground lies under the name, which is the last thing there so far.
        if (ink === line.borders[0].ink) root.addAt(layer, root.list.length - 1);
        else root.add(layer);
        bottom = layer.y + layer.height - room;
      }
      return bottom + 6;
    }
    const name = this.add
      .text(CANVAS_W / 2, y - 4 - line.up - room, text, {
        fontFamily: edition()!.LINE_FONTS[line.font],
        fontSize: `${line.px}px`,
        color: '#ffffff',
        stroke: line.edge,
        strokeThickness: 6,
        letterSpacing: line.spacing,
        padding: { x: room, y: room },
      })
      .setOrigin(0.5, 0);
    // A blur is counted in drawn pixels and not in the ones of the game.
    name.setShadow(0, 0, line.glow, 9 * name.style.resolution, true, false);
    // The letters are drawn from inside the room around them.
    const ink = line.along
      ? name.context.createLinearGradient(0, 0, name.width - 2 * room, 0)
      : name.context.createLinearGradient(0, line.px * 0.25, 0, line.px);
    line.ink.forEach(([at, c]) => ink.addColorStop(at, c));
    name.setFill(ink);
    root.add(name);
    return name.y + name.height - room + 6;
  }

  // "New Game (erase save)" is destructive and irreversible (localStorage,
  // no undo), so it goes through an inline yes/no confirm rather than
  // wiping on a single click. Erases only the currently selected mode's own
  // save slot, never both. Content laid out top-down first (running `y`,
  // wordWrap on the confirm text) with the panel sized/inserted behind and
  // the whole container re-centered afterward, the
  // pattern every other panel in the game uses, so the confirm text fits its
  // frame at every Text Size preset.
  private confirmNewGame() {
    if (this.popup) return;
    // The slot this popup asks about, fixed when it opens: the question on
    // screen is about the save the player was looking at when they asked.
    const superposition = !!this.game.registry.get('superpositionMode');
    const ultraposition = isUltraposition();
    const panelWidth = 420;
    const top = 20;
    const container = this.add.container(0, 0).setDepth(200);
    this.popup = container;
    // The same dark layer every other panel in the game stands on
    // (scenes/panels/scrim.ts), directly under this one.
    const scrim = addScrim(this).setDepth(199);
    const close = () => {
      scrim.destroy();
      container.destroy();
      this.popup = null;
      // The main button lies under the two of this popup.
      armPressGrace();
    };

    // The same air above the question as the buttons get below them.
    let y = top + top;

    const text = this.add
      .text(CANVAS_W / 2, y, 'Erase your current save and start over?\nThis cannot be undone.', {
        fontSize: fontPx(this, 13),
        color: '#ffffff',
        align: 'center',
        wordWrap: { width: panelWidth - 40 },
        lineSpacing: 6,
      })
      .setOrigin(0.5, 0);
    container.add(text);
    y += text.height + 20;

    // Positioned by measured width (button width grows with the Text Size
    // preset) rather than a fixed +/-70 offset, which let the two buttons
    // touch/overlap at the larger presets.
    const yes = this.add
      .text(0, y, 'Erase', {
        fontSize: fontPx(this, 14),
        color: '#ff8fa0',
        backgroundColor: PLATE_BUTTON,
        padding: { x: 10, y: 6 },
      })
      .setOrigin(0.5, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        if (inPressGrace()) return;
        // Reload (rather than this.scene.restart()) so the picker stays on
        // the mode the player was just looking at -- a restart would rerun
        // create()'s own initial-mode tiebreak, which could flip the picker
        // to the *other* mode if that one happens to still have a save,
        // right after the player asked to erase this one.
        const registry = this.game.registry;
        clearSave(superposition);
        registry.remove('adaptedMet');
        close();
        this.loadIntoRegistry(superposition, ultraposition);
        this.redrawContent(registry);
      });
    container.add(forFinger(yes));
    const no = this.add
      .text(0, y, 'Cancel', {
        fontSize: fontPx(this, 14),
        color: '#cfd8ff',
        backgroundColor: PLATE_BUTTON,
        padding: { x: 10, y: 6 },
      })
      .setOrigin(0.5, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => !inPressGrace() && close());
    container.add(forFinger(no));
    const buttonGap = 16;
    const buttonsTotalW = yes.width + no.width + buttonGap;
    yes.setX(CANVAS_W / 2 - buttonsTotalW / 2 + yes.width / 2);
    no.setX(CANVAS_W / 2 + buttonsTotalW / 2 - no.width / 2);
    y += Math.max(yes.height, no.height) + top;

    const panelHeight = y - top;
    const bg = addPanelFrame(this, CANVAS_W / 2, top + panelHeight / 2, panelWidth, panelHeight, 0xff5a7a);
    container.addAt(bg, 0);

    container.y = Math.max(0, Math.round((CANVAS_H - panelHeight) / 2)) - top;
    // At the largest text size both buttons reach the link that opened this.
    armPressGrace();
  }

  // The question of the very first visit, before the title says a word: every
  // language under its own name, in columns of six, over the sky and the map.
  // The plate it starts on is the language of the device. A finger or the
  // mouse picks one, and so do the arrow keys with Space or Enter. Once
  // answered it is not asked again, and Settings changes it.
  private askLanguage(answered: () => void) {
    const container = this.add.container(0, 0).setDepth(200);
    let at = LANGUAGES.findIndex((l) => l.id === deviceLanguage());
    let picking = false;
    const pick = (i: number) => {
      if (picking || inPressGrace()) return;
      picking = true;
      void chooseLanguage(LANGUAGES[i].id).then((changed) => {
        picking = false;
        if (!changed) return;
        this.input.keyboard!.off('keydown', onKey);
        container.destroy();
        armPressGrace();
        answered();
      });
    };
    const plates = LANGUAGES.map((l, i) => {
      const plate = this.add
        .text(0, 0, l.name, { fontSize: fontPx(this, 16), backgroundColor: PLATE_BUTTON, padding: { x: 24, y: 8 } })
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => pick(i));
      container.add(plate);
      return plate;
    });
    const light = () =>
      plates.forEach((plate, i) => plate.setColor(i === at ? ON_CHOSEN : ON_BUTTON).setBackgroundColor(i === at ? PLATE_CHOSEN : PLATE_BUTTON));
    light();
    plates.forEach((plate) => forFinger(plate).setOrigin(0.5, 0));

    const perColumn = 6;
    const steps: Record<string, number> = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -perColumn, ArrowRight: perColumn };
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (event.key === ' ' || event.key === 'Enter') return pick(at);
      const next = at + (steps[event.key] ?? 0);
      if (next === at || !LANGUAGES[next]) return;
      at = next;
      light();
    };
    this.input.keyboard!.on('keydown', onKey);

    const gap = 12;
    const pad = 24;
    const columnW = Math.max(...plates.map((p) => p.width)) + 2 * gap;
    const rowH = plates[0].height + gap;
    const columns = Math.ceil(plates.length / perColumn);
    const rows = Math.min(perColumn, plates.length);
    const width = columns * columnW + 2 * pad;
    const height = rows * rowH - gap + 2 * pad;
    const left = CANVAS_W / 2 - width / 2 + pad;
    const top = Math.round((CANVAS_H - height) / 2);
    plates.forEach((plate, i) =>
      plate.setPosition(left + (Math.floor(i / perColumn) + 0.5) * columnW, top + pad + (i % perColumn) * rowH)
    );
    container.addAt(addPanelFrame(this, CANVAS_W / 2, top + height / 2, width, height, MENU_BORDER), 0);
  }

  private addBeginHint(root: Phaser.GameObjects.Container, y: number, label: string): number {
    const hint = this.add
      .text(CANVAS_W / 2, y, say(isHandheldDevice() ? 'Tap {label} to begin' : 'Press Space or click {label} to begin', { label }), {
        fontSize: fontPx(this, 12),
        color: TITLE_WORDS,
        ...wordsOnMap(),
      })
      .setOrigin(0.5, 0);
    root.add(hint);
    return y + hint.height;
  }

  // Two mutually exclusive starting modes, both backed by the same
  // data/save.ts `superpositionMode` boolean (Story Mode is just its
  // `false` state, not a separate field). Story Mode is the normal
  // progression: start at World 1, defeat each world's rival to open the
  // next one, meet each guardian in turn. Superposition Mode is a testing/
  // exploration mode: OverworldScene re-levels the player to match every
  // world it enters, every world counts as already visited so Bloch's
  // teleport hub can fold the player to any of them immediately (no
  // separate warp UI needed -- Bloch already does that job), and
  // Dresselhaus/Majorana/Anderson's panels offer every crystal/hybrid pairing rather than
  // only ones actually defeated. Picked here rather than mid-run so it's a
  // deliberate choice made before starting, not something stumbled into
  // during play. Returns the y position just past the whole control (label,
  // two buttons, and each button's own caption line), for the caller's
  // running `y`.
  private addModeSelector(root: Phaser.GameObjects.Container, registry: Phaser.Data.DataManager, y: number): number {
    const heading = this.add
      .text(CANVAS_W / 2, y, 'Choose your mode', {
        fontSize: fontPx(this, 12),
        color: TITLE_WORDS,
        ...wordsOnMap(),
      })
      .setOrigin(0.5, 0);
    root.add(heading);
    y += heading.height + 4;

    const superposition = !!registry.get('superpositionMode');
    const ultraposition = isUltraposition();
    // The third one belongs to the Ultraquantum edition and is there with it.
    const modes = [
      { label: 'Story Mode', caption: 'Trace the Decoherence.', chosen: !superposition, load: () => this.loadIntoRegistry(false) },
      { label: 'Superposition Mode', caption: 'All worlds unlocked.', chosen: superposition && !ultraposition, load: () => this.loadIntoRegistry(true) },
      ...(edition() ? [{ label: 'Ultraposition Mode', caption: 'Ultraworlds unlocked.', chosen: ultraposition, load: () => this.loadIntoRegistry(true, true) }] : []),
    ];

    const buttons = modes.map(({ label, chosen, load }) => {
      const button = this.add
        .text(0, y, label, {
          fontSize: fontPx(this, 12),
          color: chosen ? ON_CHOSEN : ON_BUTTON,
          backgroundColor: chosen ? PLATE_CHOSEN : PLATE_BUTTON,
          padding: { x: 18, y: 6 },
        })
        .setOrigin(0.5, 0)
        .setInteractive({ useHandCursor: true });
      // Switching modes reloads that mode's own save slot wholesale (see
      // loadIntoRegistry) and rebuilds the whole screen from it, rather than
      // just flipping the `superpositionMode` flag in place -- otherwise the
      // registry would still be carrying the *other* mode's qumatessence/
      // unlockedMoves/playerForm/etc. under the newly-selected mode's flag.
      // Deliberately doesn't call persistFromRegistry() here (unlike this
      // control's other write sites elsewhere in the game): nothing has
      // actually changed yet for a mode with no save of its own, so writing
      // here would create a save file -- and show "Continue" plus an "erase
      // save" line -- for a slot the player has never actually played.
      // Real progress in the newly-selected mode persists itself the moment
      // it happens, via the same ~40 persistFromRegistry() call sites every
      // other scene already uses.
      // The grace is for the second press of a double one: the screen is laid
      // out anew, and the erase link may now lie where the button was.
      button.on('pointerdown', () => {
        if (this.popup || chosen) return;
        this.modeChosen = true;
        load();
        this.redrawContent(registry);
        armPressGrace();
      });
      root.add(forFinger(button));
      return button;
    });

    // A gap noticeably wider than the buttons' own internal padding, so each
    // button plus its own caption below it reads as its own self-contained
    // choice rather than options crammed together. A gap near the padding's
    // own size reads as one combined control instead.
    const gap = modes.length > 2 ? 30 : 50;
    // The three of the edition are as wide as the widest of them, so that the middle one
    // stands under the main button and the row is the same to both sides.
    const widest = () => Math.max(...buttons.map((button) => button.width));
    const width = () => (modes.length > 2 ? modes.length * widest() : buttons.reduce((sum, button) => sum + button.width, 0)) + gap * (buttons.length - 1);
    for (let px = parseInt(fontPx(this, 12), 10) - 1; px > 10 && width() > CANVAS_W - 40; px--) buttons.forEach((button) => button.setFontSize(px));
    if (modes.length > 2) {
      const wide = widest();
      buttons.forEach((button) => widen(button, wide));
    }
    let left = CANVAS_W / 2 - width() / 2;
    for (const button of buttons) {
      button.setX(left + button.width / 2);
      left += button.width + gap;
    }
    y += Math.max(...buttons.map((button) => button.height)) + 4;

    // Each caption sits under its own button rather than centered under the
    // row, and wraps to a width derived from how far apart the buttons
    // actually landed (not a fixed constant) so no two caption boxes ever
    // meet in the middle regardless of text-size preset or how wide
    // "Superposition Mode" itself renders.
    const captionScale = Math.min(fontScale(this), 1.5);
    const captionWrap = Math.max(140, Math.min(...buttons.slice(1).map((button, i) => button.x - buttons[i].x)) - 12);
    const captions = modes.map(({ caption }, i) =>
      this.add
        .text(buttons[i].x, y, caption, {
          fontSize: `${Math.round(10 * captionScale)}px`,
          color: TITLE_WORDS,
          ...wordsOnMap(),
          align: 'center',
          wordWrap: { width: captionWrap },
        })
        .setOrigin(0.5, 0)
    );
    root.add(captions);
    y += Math.max(...captions.map((caption) => caption.height));

    return y;
  }

  // Draws both showcase rows (FAR_SHOWCASE/NEAR_SHOWCASE above) into `root`,
  // each crystal bobbing on its own independent duration/delay so the whole
  // roster reads as alive rather than a single synchronized animation.
  // Returns the y position just past the showcase, for the caller's running
  // `y`.
  private drawShowcaseCrystals(root: Phaser.GameObjects.Container, topY: number, closer: number): number {
    const centerX = CANVAS_W / 2;
    let maxBottom = topY;
    [...FAR_SHOWCASE, ...NEAR_SHOWCASE].forEach((entry) => {
      const look = findMaterialByName(entry.name) ?? PLAYER_MATERIAL;
      const crystal = makeCrystal(this, entry.size, look.color, look.variant, { seed: look.name });
      crystal.addAt(makeHalo(this, entry.size * 3.1, look.color, entry.delay * 9), 0);
      const entryY = topY + entry.dy;
      crystal.setPosition(centerX + (FAR_SHOWCASE.includes(entry) ? closer : 1) * entry.dx, entryY);
      root.add(crystal);
      this.tweens.add({
        targets: crystal,
        y: entryY - 10,
        duration: entry.duration,
        delay: entry.delay,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      maxBottom = Math.max(maxBottom, entryY + entry.size * 0.9);
    });
    return maxBottom + 12;
  }

  // Reads the slot again, since this screen may have been open for long and
  // another tab may have played on: everything from here on writes the whole
  // slot back.
  private start() {
    if (this.popup) return;
    this.loadIntoRegistry(!!this.game.registry.get('superpositionMode'), isUltraposition());
    changeScene(this, 'Hub');
  }
}
