import type Phaser from 'phaser';
import { makeCrystal } from '../art/crystals';
import { ensureFxTextures } from '../art/fxTextures';
import { guardianFigure, paintFiguresAhead } from '../art/guardians/figure';
import { makeMoveIcon } from '../art/moveIcons';
import { oncePainted } from '../art/paintedTexture';
import { addPassiveHalos } from '../art/passiveHalos';
import { addScreeningAura } from '../art/screeningAuras';
import { STORY_PLATE_H, STORY_PLATE_W } from '../art/storyPlates/slab';
import { WILD, crystalOf, leastPx, placeButtons, placeFigure, placeGolem, playerCrystal, type PicturePainter, type Room } from '../art/tutorialPictures';
import { WORLD_CRYSTALS, findMaterialByName, getPlayerMaterial, getTunedMoveClass } from '../data/materials';
import type { Material, MoveClass } from '../data/types';
import { MOVE_ROW_PAD, moveButtonStyle, moveSignSize } from '../scenes/BattleScene';
import { notePx } from '../ui/touch';
import { aiGuardianAhead, guardianOf, makeAiGuardian, ownColour } from './aiGuardian';
import { addAura, golemLight } from './aura';
import { FIBONACCI_HYBRIDS } from './fibonacci';
import { ringLayers, RING_SIZE, FLOOR, cutAtFloor, paintNextRingSheet } from './labRing';
import { lastOpponent } from './lastFight';
import { MeterChip } from './meter';
import { CATACLYSM, MAELSTROM } from './moves';
import { addPageButtons } from './pageTabs';
import { makePlate } from './plates';
import { makeGroundRing, makePortal } from './portals';
import { quantumName } from './progress';
import { drawSlots } from './slotBar';
import type { TipId } from './tips';

// The pictures of the edition's pages at the Tutorial station of the Lab, by the same rules
// as those of the original game (art/tutorialPictures.ts). The page on what a guardian sells
// has the guardian on the left and a thing that it gives on the right.

const TEN = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const SIDE = 104;

const wildOf = (world: number): Material => WORLD_CRYSTALS[world]![0];

// A crystal in the whirl of the ultraquantum state. The flame stands high over its crystal
// and its streams run in under it, so the crystal is small and low.
const WHIRL = { over: 3, under: 1.5 };
const whirledSize = ({ h }: Room) => h / (WHIRL.over + WHIRL.under);
function placeWhirled(scene: Phaser.Scene, into: Phaser.GameObjects.Container, room: Room, x: number, color: number, crystal: (size: number) => Phaser.GameObjects.Container, share = 1) {
  const size = share * whirledSize(room);
  const foot = room.h / 2 - WHIRL.under * whirledSize(room);
  const made = crystal(size).setPosition(x, foot);
  into.add(made);
  addAura(scene, made, color, size, WHIRL.over * size);
}
const placeQuantumCrystal = (scene: Phaser.Scene, into: Phaser.GameObjects.Container, room: Room, x: number, material: Material, share?: number) =>
  placeWhirled(scene, into, room, x, material.color, (size) => crystalOf(scene, material, size), share);
const placeQuantumPlayer = (scene: Phaser.Scene, into: Phaser.GameObjects.Container, room: Room, x: number) =>
  placeWhirled(scene, into, room, x, getPlayerMaterial(scene.game.registry).color, (size) => playerCrystal(scene, size));

// The wheel of the meter with its question mark, `height` tall.
function placeWheel(scene: Phaser.Scene, into: Phaser.GameObjects.Container, height: number, x: number, inState: boolean) {
  const chip = new MeterChip(scene, () => {}, () => {});
  chip.show({ shown: true, free: true, mayAsk: true, level: 66, size: 100, inState, held: false, explained: false });
  into.add(chip.picture(height).setX(x));
}

// The two buttons of a panel with pages, the second one chosen.
function placePages(scene: Phaser.Scene, into: Phaser.GameObjects.Container, x: number, labels: string[]) {
  const row = scene.add.container(x, 0);
  addPageButtons(scene, row, labels.map((label, i) => ({ label, on: i === 1, press: () => {} })), 0, { center: 0, width: 260 });
  const buttons = row.list as Phaser.GameObjects.Text[];
  buttons.forEach((button) => button.disableInteractive().setY(-button.height / 2));
  into.add(row);
}

// An attack as it stands in the menu of a fight, on two lines where its name is too long.
function placeAttack(scene: Phaser.Scene, into: Phaser.GameObjects.Container, x: number, name: string, kind: MoveClass, most: number) {
  let px = notePx(scene, 13, 1.25);
  const row = scene.add.text(x, 0, name, moveButtonStyle(px, 9, 0)).setOrigin(0.5);
  row.setWordWrapWidth(null);
  while (row.width > most && px > leastPx()) row.setFontSize(--px);
  if (row.width > most) row.setWordWrapWidth(most - (row.padding.left ?? 0) - (row.padding.right ?? 0));
  const sign = moveSignSize(px);
  into.add([row, makeMoveIcon(scene, kind, sign, x - row.width / 2 + MOVE_ROW_PAD + sign / 2, 0)]);
}

const guardian = (scene: Phaser.Scene, into: Phaser.GameObjects.Container, room: Room, world: number, x = -SIDE) => placeFigure(into, room, x, (scale) => guardianFigure(scene, guardianOf(world).avatar, scale));
const offer =
  (world: number, give: PicturePainter): PicturePainter =>
  (scene, into, room) => {
    guardian(scene, into, room, world);
    const right = scene.add.container(SIDE * 0.8, 0);
    into.add(right);
    give(scene, right, room);
  };
const attack =
  (moveId: string, level: 0 | 2 = 0, quantum = true): PicturePainter =>
  (scene, into) => {
    const { registry } = scene.game;
    const kind = getTunedMoveClass(registry, moveId);
    const name = quantumName(registry, moveId, level, kind);
    placeAttack(scene, into, 0, quantum ? name : name.replace(/^UQ /, ''), kind, 244);
  };

// The great ring with the lamps of `lit`, standing on the floor of the picture.
function placeRing(scene: Phaser.Scene, into: Phaser.GameObjects.Container, { h }: Room, open: boolean, lit: number[]) {
  const top = RING_SIZE / 2 - 12;
  const scale = h / (top + FLOOR);
  const holder = scene.add.container(0, h / 2 - FLOOR * scale).setScale(scale);
  into.add(holder);
  oncePainted(scene, holder, () => paintNextRingSheet(scene.textures), () => {
    ensureFxTextures(scene);
    const layers = ringLayers({ open, lit, colorOf: ownColour }).map(({ key, x, y, size, color }) => {
      const image = scene.add.image(x, y, key).setDisplaySize(size, size);
      return color === undefined ? image : image.setTint(color);
    });
    cutAtFloor(layers[0]);
    holder.add(layers);
  });
}

// One of the pictures of the story, where the thing itself is as large as a whole fight.
function placeStoryPlate(scene: Phaser.Scene, into: Phaser.GameObjects.Container, { h }: Room, id: string) {
  const scale = h / STORY_PLATE_H;
  into.add(makePlate(scene, id)!.setScale(scale).setPosition((-STORY_PLATE_W / 2) * scale, -h / 2));
}

const PICTURES: Record<TipId, PicturePainter> = {
  roads: (scene, into, room) => {
    guardian(scene, into, room, 2, -146);
    placePages(scene, into, 52, ['Worlds', 'Ultraworlds']);
  },
  road: (scene, into, room) => placeQuantumCrystal(scene, into, room, 0, WILD),
  meter: (scene, into, { h }) => placeWheel(scene, into, h, 0, false),
  state: (scene, into, room) => {
    placeWheel(scene, into, 0.72 * room.h, -64, true);
    placeQuantumPlayer(scene, into, room, 46);
  },
  // Its life stands beside it, in its three parts.
  guardian: (scene, into, room) => {
    const [first] = TEN;
    const figure = scene.add.container(0, 0);
    into.add(figure);
    const ahead = aiGuardianAhead(first, room.h / 80);
    paintFiguresAhead(scene, () => {
      if (!ahead.length && figure.active) placeFigure(figure, room, -70, (scale) => makeAiGuardian(scene, first, scale));
      return figure.active ? ahead.shift() : undefined;
    });
    const gauges = drawSlots(scene, 0, -7, 190, 3);
    gauges.forEach((gauge, i) => (gauge.set(i < 2 ? 1 : 0), into.add(gauge.parts)));
  },
  essence: (scene, into) => into.add((['phonon', 'magnon', 'plasmon', 'electron', 'spinon'] as MoveClass[]).map((kind, i) => makeMoveIcon(scene, kind, 42, (i - 2) * 66, 0))),
  offers: (scene, into, room) => {
    guardian(scene, into, room, 1, -146);
    placePages(scene, into, 52, ['Usual offers', 'UQ offers']);
  },
  noether: offer(1, attack('magneticField')),
  bloch: offer(2, (scene, into, { h }) => into.add(makePortal(scene, h / 1.36).setY(-1))),
  dresselhaus: offer(3, (scene, into, room) => placeQuantumCrystal(scene, into, room, 0, wildOf(3))),
  landau: offer(4, attack(MAELSTROM, 0, false)),
  majorana: offer(5, (scene, into) => into.add(crystalOf(scene, findMaterialByName(FIBONACCI_HYBRIDS[0].name)!, 36))),
  anderson: offer(6, (scene, into) => {
    const { color, variant } = wildOf(6);
    const { name, color: own, variant: shape, hybridParents } = getPlayerMaterial(scene.game.registry);
    into.add(makeCrystal(scene, 36, own, shape, { seed: name, hybrid: hybridParents, dopant: { color, variant } }));
  }),
  feynman: offer(7, attack('magneticField', 2)),
  kondo: offer(8, (scene, into, { h }) => {
    const crystal = playerCrystal(scene, 32);
    into.add(crystal);
    addScreeningAura(scene, crystal, 'spin', h / 2 - 1);
  }),
  franklin: offer(9, (scene, into) => {
    addPassiveHalos(scene, into, 0, 22, ['fullReflection'], 36, 9);
    into.add(playerCrystal(scene, 30).setY(-6));
  }),
  sklodowskaCurie: offer(10, attack(CATACLYSM, 0, false)),
  // The rings on the ground lie closer to each other on the way to the golem.
  portalLand: (scene, into, room) => {
    into.add(makePortal(scene, room.h / 1.36).setPosition(-160, -1));
    into.add([-90, -38, 2, 30].map((x) => makeGroundRing(scene).setScale(0.42).setPosition(x, 26)));
    const hybrid = findMaterialByName('Twisted Bilayer Graphene') ?? wildOf(5);
    placeGolem(scene, into, room, 116, hybrid, undefined, golemLight(hybrid.color));
  },
  // The same crystal in the three epochs.
  epochs: (scene, into, room) => [0.55, 0.77, 1].forEach((share, i) => placeQuantumCrystal(scene, into, room, (i - 1) * 104 - 10, WILD, share)),
  lastLab: (scene, into, room) => placeRing(scene, into, room, false, TEN),
  stage1: (scene, into, room) => {
    const player = getPlayerMaterial(scene.game.registry);
    const golem = lastOpponent(player);
    placeGolem(scene, into, room, 0, golem, player.color, golemLight(golem.color));
  },
  stage2: (scene, into, room) => placeStoryPlate(scene, into, room, 'uq-stage2'),
  stage3: (scene, into, room) => placeStoryPlate(scene, into, room, 'uq-orbits'),
  after: (scene, into, room) => {
    placeRing(scene, into, room, true, TEN);
    placeQuantumPlayer(scene, into, room, 0);
  },
  ultraposition: (scene, into, room) => {
    placeQuantumPlayer(scene, into, room, -110);
    const button = scene.add.container(62, 0);
    placeButtons(scene, button, 230, 0, [{ label: 'Ultraposition Mode', chosen: true }]);
    into.add(button);
  },
};

export const tipPicture = (page: string): PicturePainter | undefined => PICTURES[page.replace(/^uq-/, '') as TipId];
