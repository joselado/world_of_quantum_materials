import Phaser from 'phaser';
import { addGuardianLight } from '../art/guardianLight';
import { paintFiguresAhead } from '../art/guardians/figure';
import { oncePainted } from '../art/paintedTexture';
import { isUltraposition } from '../data/edition';
import { getWildPool } from '../data/materials';
import { getWorldQuestion, type MaterialQuestion } from '../data/quiz';
import { persistFromRegistry } from '../data/save';
import type { Material } from '../data/types';
import { say } from '../i18n';
import { enemyLine } from '../ui/enemyLine';
import type { GuardianPanelHost } from '../scenes/OverworldScene';
import { addSky } from '../scenes/overworld/farLand';
import type { Country } from '../scenes/battle/arenaLand';
import { music } from '../audio/music';
import { playGuardianChime } from '../audio/sfx';
import { paintMotifAhead } from '../ui/motifs/ahead';
import { HUD_PLATE } from '../ui/theme';
import { fontPx } from '../ui/text';
import type { GridPoint } from '../world/generators/shared';
import { aiGuardianAhead, guardianOf, makeAiGuardian, mirageName, ownColour } from './aiGuardian';
import { showChallenge } from './challengePanel';
import { showChapter } from './chapterPanel';
import { paintHillLight } from './hillLight';
import { LAB_BIOME, LAB_COUNTRY, LAB_NEIGHBOURS, labGround } from './labCountry';
import { freeTiles, isBeside, LAB_TOKENS, placeWilds } from './labMap';
import type { RingState } from './labRing';
import { LabScenery } from './labScenery';
import type { WorldLook } from './look';
import { changeProgress, isInLastLab, progressOf } from './progress';
import { LAB_SLOTS } from './rules';
import { LAB_SCORE } from './scores';
import { LAST_LAB, ORIGIN, markTold, wasTold, type Chapter } from './story';
import { addCrowdWhirl, addHalo, paintCrowd, paintWhirlAhead } from './whirl';

// The land of the last Lab, as OverworldScene walks through it: who stands in it, what
// it says, and where the player was. The map is in labMap.ts, the look of the floor in
// labCountry.ts and all that stands on it in labScenery.ts. It is no world: it has no
// number, no gate of a road and no visit, and the world the player came from waits
// outside with its map.

type Registry = Phaser.Data.DataManager;
const { ADD } = Phaser.BlendModes;
const TEN = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
// The fights with the wild crystals are the ones of World 10 in the third quantum epoch.
const LAB_WORLD = 10;
const LAB_EPOCH = 3;
const SCALE = 2;
// The whirl around one that stands, for a figure of scale 1, in the proportion of its fight (battle.ts).
const MIRAGE_WHIRL = 36;
// How near one of the ten is before its figure is built, in tiles: on the way, so that all
// of them stand there as the player comes in, and those that are seen already at once.
const BUILT_AT = 36;
const SEEN_AT = 27;
// The names of the ones in the next corridors are shown too, and no others.
const NAMED_AT = 5;
// The nodes of one light up in turn and signals run through it from here on.
const LIT_AT = 14;
// After so many tiles of walking the place of the player goes into the save.
const SAVED_EVERY = 3;

// Whether the Ultraquantum Core is open: all of the ten have fallen, or the ending was seen.
export function magnetIsOpen(registry: Registry): boolean {
  const { fallen, met, finished } = progressOf(registry);
  return isUltraposition() || finished || met || TEN.every((world) => fallen.includes(world));
}

const ringState = (registry: Registry): RingState => ({ open: magnetIsOpen(registry), lit: progressOf(registry).fallen, colorOf: ownColour });

const country: Country = {
  number: LAB_COUNTRY,
  neighbours: LAB_NEIGHBOURS,
  layers(scene, camX, camY, now, keep) {
    const scenery = new LabScenery(scene, ringState(scene.game.registry), keep);
    scenery.follow(camX, camY, now);
    return scenery.layers();
  },
};

// The pictures of a figure that are added to what lies behind them. In this land they lie
// over it as every other picture does, since a change to adding costs the card more than
// the figure itself.
function addedLight(figure: Phaser.GameObjects.Container): Phaser.GameObjects.Image[] {
  return figure.list.flatMap((part) => (part.type === 'Container' ? addedLight(part as Phaser.GameObjects.Container) : (part as Phaser.GameObjects.Image).blendMode === ADD ? [part as Phaser.GameObjects.Image] : []));
}

export interface LabFigure extends GridPoint {
  size: number;
  foot: number;
  container: Phaser.GameObjects.Container;
  label?: Phaser.GameObjects.Text;
  labelLanes?: number;
  seed: number;
  still?: boolean;
}

export class LabLand {
  readonly biome = LAB_BIOME;
  readonly country = country;
  readonly world = LAB_WORLD;
  readonly epoch = LAB_EPOCH;
  readonly map;
  readonly marks;
  readonly open: boolean;
  // The tiles that nothing is put on.
  readonly kept: Set<string>;
  private readonly registry: Registry;
  private readonly fallen: number[];
  private readonly finished: boolean;
  private readonly waiting = new Set(TEN);
  private readonly painted = new Set<number>();
  private readonly ten: GridPoint[];
  private readonly lit: { y: number; light: Phaser.GameObjects.Image[] }[] = [];
  private scenery?: LabScenery;
  private savedAt: GridPoint;
  // The one that has just spoken to the player, or was fought, and is still beside it.
  private greeted: number | null;

  // `fought` is the world of the one that the player comes back from.
  constructor(
    private readonly scene: GuardianPanelHost,
    fought: number | null
  ) {
    this.registry = scene.game.registry;
    ({ map: this.map, marks: this.marks } = labGround());
    this.open = magnetIsOpen(this.registry);
    const { fallen, finished } = progressOf(this.registry);
    this.fallen = fallen;
    this.finished = finished;
    this.greeted = fought;
    const free = new Set(freeTiles(this.map).map(({ x, y }) => `${x},${y}`));
    this.kept = new Set(this.map.walkable.flatMap((row, y) => row.flatMap((_, x) => (free.has(`${x},${y}`) ? [] : [`${x},${y}`]))));
    this.ten = Object.values(this.map.guardians);
    this.savedAt = this.place();
    if (!isInLastLab(this.registry)) this.stay(this.savedAt);
  }

  // --- Where the player is ------------------------------------------------------

  // The tile the player was on, or the one before the house. The ring opens on a step onto
  // its row, so whoever left from there comes back to the row before it.
  place(): GridPoint {
    const { land } = progressOf(this.registry);
    if (!land) return { ...this.map.start };
    const tile = { x: land.x, y: land.y === this.map.gate.y ? land.y + 1 : land.y };
    return this.map.walkable[tile.y]?.[tile.x] && !this.blocks(tile.x, tile.y) ? tile : { ...this.map.start };
  }

  // Keeps the tile, and writes it down now and then on the way.
  stay({ x, y }: GridPoint, now = true) {
    this.registry.set('ultraquantum', { ...progressOf(this.registry), land: { x, y, inside: true } });
    if (!now && Math.max(Math.abs(this.savedAt.x - x), Math.abs(this.savedAt.y - y)) < SAVED_EVERY) return;
    this.savedAt = { x, y };
    persistFromRegistry(this.registry);
  }

  // One of the ten stands on its tile, and nobody goes into the Core while it is
  // closed, nor past it.
  blocks(x: number, y: number): boolean {
    const { gate, guardians } = this.map;
    return y < gate.y || (y === gate.y && !this.open) || Object.values(guardians).some((g) => g.x === x && g.y === y);
  }

  // --- What lives in it ---------------------------------------------------------

  // The place knows all the worlds, so its crystals are of all of them.
  readonly pool = (): Material[] => {
    const seen = new Set<string>();
    return TEN.flatMap((world) => getWildPool(world)).filter(({ name }) => !seen.has(name) && !!seen.add(name));
  };

  // A crystal is asked about as in the world it comes from.
  questionFor(name: string): MaterialQuestion | undefined {
    const home = TEN.find((world) => world !== 9 && getWildPool(world).some((m) => m.name === name)) ?? 9;
    return getWorldQuestion(home, name);
  }

  scatter(): { wilds: GridPoint[]; tokens: GridPoint[] } {
    const spots = freeTiles(this.map);
    for (let i = spots.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [spots[i], spots[j]] = [spots[j], spots[i]];
    }
    const { x, y } = this.place();
    const wilds = placeWilds(this.map, spots.filter((t) => Math.hypot(t.x - x, t.y - y) > 4));
    // A cloud lies aside of the frost.
    const aside = spots.filter((t) => !wilds.some((w) => w.x === t.x && w.y === t.y) && this.map.frost.every((f) => Math.hypot(f.x - t.x, f.y - t.y) > 3));
    return { wilds, tokens: aside.slice(0, LAB_TOKENS) };
  }

  // --- What is seen and heard -------------------------------------------------------------

  // The ceiling and what is far away lie between the painted light and the land, over the
  // far floor.
  readonly behindAll = -9;
  raise(look: WorldLook | null) {
    const sky = addSky(this.scene, LAB_COUNTRY, LAB_BIOME, look).setDepth(-10);
    // The pictures of the ten are painted one in a frame, the nearest first, and before
    // them the film of the state, so that no frame paints two.
    const { x } = this.place();
    const order = [...TEN].sort((a, b) => Math.abs(this.map.guardians[a].x - x) - Math.abs(this.map.guardians[b].x - x));
    const ahead = order.flatMap((world) => [...aiGuardianAhead(world, SCALE), world]);
    const paintTen = () =>
      paintFiguresAhead(this.scene, () => {
        if (typeof ahead[0] === 'number') this.painted.add(ahead.shift() as number);
        return ahead.shift() as ReturnType<typeof aiGuardianAhead>[number] | undefined;
      });
    oncePainted(this.scene, sky, () => paintCrowd(this.scene.textures), paintTen);
    this.scenery = new LabScenery(this.scene, ringState(this.registry));
  }

  playScore() {
    music.play(LAB_SCORE);
  }

  // `standing` is what stands on the road besides the ten.
  follow(camX: number, camY: number, now: number, standing: readonly GridPoint[]) {
    this.scenery?.follow(camX, camY, now, [...this.ten, ...standing]);
    for (const { y, light } of this.lit) {
      const near = Math.abs(camY - y) < LIT_AT;
      if (light[0]?.visible !== near) light.forEach((image) => image.setVisible(near));
    }
  }

  // The next of the ten that is near enough to be built, one in a frame, with the light
  // it stands in.
  comeNear(cam: GridPoint, atOnce = false): LabFigure[] {
    const near = [...this.waiting].filter((world) => (atOnce || this.painted.has(world)) && Math.abs(this.map.guardians[world].y - cam.y) < (atOnce ? SEEN_AT : BUILT_AT));
    return near.slice(0, atOnce ? near.length : 1).flatMap((world) => this.figure(world));
  }

  private figure(world: number): LabFigure[] {
    this.waiting.delete(world);
    const { scene } = this;
    const { x, y } = this.map.guardians[world];
    const colour = ownColour(world);
    const light = addGuardianLight(scene, colour, paintHillLight, `last-lab-light-${world}`);
    const figure = makeAiGuardian(scene, world, SCALE);
    const lit = addedLight(figure);
    lit.forEach((image) => image.setBlendMode(Phaser.BlendModes.NORMAL));
    this.lit.push({ y, light: lit });
    if (this.isCalm(world)) addHalo(scene, figure, colour, SCALE);
    else addCrowdWhirl(scene, figure, this.crystalOf(world).color, SCALE * MIRAGE_WHIRL);
    const label = scene.add
      .text(0, 0, this.isCalm(world) ? guardianOf(world).shortName : mirageName(world), { fontSize: fontPx(scene, 11), color: guardianOf(world).labelColor, backgroundColor: HUD_PLATE, padding: { x: 3, y: 1 } })
      .setOrigin(0.5, 1);
    return [
      { x, y: y - 0.15, size: 0, foot: 0, container: light, seed: 0, still: true },
      { x, y, size: SCALE * 38, foot: SCALE * 24, container: figure, label, labelLanes: NAMED_AT, seed: world },
    ];
  }

  // --- The ten ------------------------------------------------------------------

  isCalm(world: number): boolean {
    return this.fallen.includes(world);
  }

  guardianAt(tile: GridPoint): number | null {
    return TEN.find((world) => isBeside(this.map.guardians[world], tile)) ?? null;
  }

  // The first step to one that stands opens its challenge.
  arrive(tile: GridPoint, fight: (world: number) => void) {
    const world = this.guardianAt(tile);
    if (world === this.greeted) return;
    this.greeted = world;
    if (world !== null && !this.isCalm(world)) this.meet(world, fight);
  }

  // One that stands is fought, and one that has fallen tells its piece again. After
  // the ending it can be met once more.
  meet(world: number, fight: (world: number) => void) {
    const { registry, scene } = this;
    playGuardianChime();
    this.greeted = world;
    if (!this.isCalm(world)) {
      showChallenge(scene, world, LAB_SLOTS, () => fight(world));
      paintWhirlAhead(scene, this.crystalOf(world).color, () => scene.dialogueActive);
      paintMotifAhead(scene, { light: 'lab' });
      return;
    }
    const again = () => {
      changeProgress(registry, { fallen: this.fallen.filter((w) => w !== world) });
      // Laid out anew, since a map kept from the last fight has the tile of that fight.
      scene.scene.restart({ lab: true, regenerate: true });
    };
    markTold(registry, ORIGIN[world].id);
    showChapter(scene, ORIGIN[world], () => scene.closeDialogue(), { low: true, more: this.finished ? [{ label: 'Let it stand up again', onPress: again }] : [] }, (panel) => {
      scene.dialogueContainer = panel;
      scene.dialogueActive = !!panel;
    });
  }

  crystalOf(world: number): Material {
    const pool = getWildPool(world);
    return pool[2 % pool.length];
  }

  // What is told on the way in: the place itself, and the pieces of the ones that have
  // fallen. A chapter that was left by a reload or for the Lab is owed until it is read.
  news(): Chapter[] {
    return [LAST_LAB, ...this.fallen.map((world) => ORIGIN[world])].filter((c) => !wasTold(this.registry, c.id));
  }

  // --- What it says -------------------------------------------------------------

  prompt(world: number, press: string): string {
    return this.isCalm(world) ? say('{press} to talk with {guardian}', { press, guardian: guardianOf(world).shortName }) : say('{press} to challenge {rival}', { press, rival: enemyLine(mirageName(world)) });
  }

  countLine(): string {
    return say('Calm guardians {n} of 10', { n: this.fallen.length });
  }

  gateLine(): string {
    const n = TEN.length - this.fallen.length;
    if (this.finished) return 'It is quiet, and everybody is awake.';
    if (this.open) return 'The Ultraquantum Core is open. There is a place in it, just as large as you.';
    return n === 1 ? 'The Ultraquantum Core is closed. One of the ten still waits for you in its corridor.' : say('The Ultraquantum Core is closed. {n} of the ten still wait for you in their corridors.', { n });
  }
}
