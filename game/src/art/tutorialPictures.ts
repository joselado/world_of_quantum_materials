import type Phaser from 'phaser';
import { edition } from '../data/edition';
import { WORLD_CRYSTALS, WORLD_RIVALS, getPlayerDopantLook, getPlayerMaterial } from '../data/materials';
import { SETTINGS_CATEGORIES, isHandheldDevice } from '../data/settings';
import { TIER_COLORS } from '../data/tokens';
import type { TutorialTipId } from '../data/tutorial';
import type { Material } from '../data/types';
import { drawTurnPreview } from '../scenes/battle/hud';
import { drawTouchPad } from '../scenes/overworld/touchControls';
import { ON_BUTTON, ON_CHOSEN, PLATE_BUTTON, PLATE_CHOSEN } from '../ui/theme';
import { NOTE_PX, notePx } from '../ui/touch';
import { makeAndersonAvatar } from './anderson';
import { getBiome } from './biomes';
import { makeBlochAvatar } from './bloch';
import { BOSS_SILHOUETTE_BOTTOM, BOSS_SILHOUETTE_TOP, makeBossCrystal, paintBossAhead } from './boss';
import { makeCrystal } from './crystals';
import { makeDresselhausAvatar } from './dresselhaus';
import { makeFeynmanAvatar } from './feynman';
import { makeFranklinAvatar } from './franklin';
import { guardianFigure, type AvatarBuilder } from './guardians/figure';
import { makeKondoAvatar } from './kondo';
import { makeQumatexMotif, makeRoadMotif, makeSettingsMotif } from './labMotifs';
import { makeLandauAvatar } from './landau';
import { makeMajoranaAvatar } from './majorana';
import { makeNoetherAvatar } from './noether';
import { oncePainted } from './paintedTexture';
import { makeSklodowskaCurieAvatar } from './sklodowskaCurie';
import { makeToken } from './tokens';

// The picture between the title and the text of each page of the Lab's Tutorial station
// (scenes/panels/hubStations.ts's showTutorialTopics). It shows the thing that the page is
// about as the game itself draws it: every painter here calls the builder that the game
// uses for it and paints nothing of its own, so a picture follows whatever happens to the
// thing. One thing, or two or three side by side, on the recessed stage of the detail panes.
//
// A painter puts its objects around the middle of `into`, inside `room`. Nothing in a
// picture can be pressed. What is large is painted a little in each frame, before it is
// shown (`oncePainted`).
//
// The pages of the Ultraquantum edition have theirs in src/ultraquantum/tipPictures.ts.

export interface Room {
  w: number;
  h: number;
}
export type PicturePainter = (scene: Phaser.Scene, into: Phaser.GameObjects.Container, room: Room) => void;

type Part = Phaser.GameObjects.Container | Phaser.GameObjects.Text | Phaser.GameObjects.Image;

// A figure of a guardian covers 80 units, and its middle lies 5 of them over its origin.
const FIGURE = { units: 80, over: 5 };
export function placeFigure(into: Phaser.GameObjects.Container, room: Room, x: number, build: (scale: number) => Phaser.GameObjects.Container) {
  const scale = room.h / FIGURE.units;
  into.add(build(scale).setPosition(x, FIGURE.over * scale));
}

const guardians =
  (...avatars: AvatarBuilder[]): PicturePainter =>
  (scene, into, room) =>
    avatars.forEach((avatar, i) => placeFigure(into, room, (i - (avatars.length - 1) / 2) * 110, (scale) => guardianFigure(scene, avatar, scale)));

export const crystalOf = (scene: Phaser.Scene, { name, color, variant, hybridParents }: Material, size: number) => makeCrystal(scene, size, color, variant, { seed: name, hybrid: hybridParents });
export function playerCrystal(scene: Phaser.Scene, size: number) {
  const { name, color, variant, hybridParents } = getPlayerMaterial(scene.game.registry);
  return makeCrystal(scene, size, color, variant, { seed: name, hybrid: hybridParents, dopant: getPlayerDopantLook(scene.game.registry) });
}

// A golem as large as the room lets it be, in the middle of it.
export function placeGolem(scene: Phaser.Scene, into: Phaser.GameObjects.Container, room: Room, x: number, { color, variant }: Material, learned?: number, light?: number) {
  const size = (0.96 * room.h) / (BOSS_SILHOUETTE_TOP + BOSS_SILHOUETTE_BOTTOM);
  oncePainted(scene, into, paintBossAhead(scene, color, variant, { learned, light }), () => {
    const golem = makeBossCrystal(scene, size, color, variant, { learned, light }).setPosition(x, ((BOSS_SILHOUETTE_TOP - BOSS_SILHOUETTE_BOTTOM) / 2) * size);
    scene.tweens.add({ targets: golem, alpha: { from: 0, to: 1 }, duration: 220 });
    into.add(golem);
  });
}

const PLATE_GAP = 14;
// The least size of a word in a picture.
export const leastPx = () => (isHandheldDevice() ? NOTE_PX : 11);
// Buttons side by side as they stand in the game, all in the size in which the row fits.
export function placeButtons(scene: Phaser.Scene, into: Phaser.GameObjects.Container, width: number, y: number, buttons: { label: string; chosen: boolean }[], pad = 14) {
  let px = notePx(scene, 13, 1.25);
  const plates = buttons.map(({ label, chosen }) =>
    scene.add.text(0, y, label, { fontSize: `${px}px`, color: chosen ? ON_CHOSEN : ON_BUTTON, backgroundColor: chosen ? PLATE_CHOSEN : PLATE_BUTTON, padding: { x: pad, y: 6 } }).setOrigin(0, 0.5)
  );
  const whole = () => plates.reduce((sum, plate) => sum + plate.width, PLATE_GAP * (plates.length - 1));
  while (whole() > width && px > leastPx()) {
    px -= 1;
    plates.forEach((plate) => plate.setFontSize(px));
  }
  let x = -whole() / 2;
  for (const plate of plates) {
    into.add(plate.setX(x));
    x += plate.width + PLATE_GAP;
  }
}

const at = <T extends Part>(part: T, x: number, y = 0): T => part.setPosition(x, y) as T;

// The wild crystal of the pictures, one of World 1.
export const WILD = WORLD_CRYSTALS[1]!.find((m) => m.name === 'Nickel Oxide') ?? WORLD_CRYSTALS[1]![0];

const PICTURES: Record<TutorialTipId, PicturePainter> = {
  // The player in the Lab, between Qumatex and the road out into World 1.
  lab: (scene, into) => into.add([at(makeQumatexMotif(scene, 54), -120), at(playerCrystal(scene, 34), 0), at(makeRoadMotif(scene, 54, getBiome(1)), 120)]),
  modes: (scene, into, { w }) => placeButtons(scene, into, w - 24, 0, ['Story Mode', 'Superposition Mode'].map((label, i) => ({ label, chosen: i === 0 }))),
  settings: (scene, into, { w }) => {
    into.add(at(makeSettingsMotif(scene, 36), 0, -20));
    placeButtons(scene, into, w - 24, 22, SETTINGS_CATEGORIES.map(({ label }, i) => ({ label, chosen: i === 0 })), 10);
  },
  controls: (scene, into, { h }) => into.add(drawTouchPad(scene, h - 8)),
  encounter: (scene, into) => into.add([at(playerCrystal(scene, 26), -70, 6), at(crystalOf(scene, WILD, 34), 62)]),
  // The two in a fight, and the row that says whose turn comes.
  battle: (scene, into) => {
    const { game } = scene;
    const row = drawTurnPreview(scene, [true, false, true, true, false], getPlayerMaterial(game.registry), WILD, 'crystal', getPlayerDopantLook(game.registry));
    into.add([at(playerCrystal(scene, 32), -160), at(crystalOf(scene, WILD, 32), 160), at(row, -104, -30)]);
  },
  qumatessence: (scene, into) => into.add([at(makeToken(scene, 15, TIER_COLORS[0]), -78, 8), makeToken(scene, 25, TIER_COLORS[1]), at(makeToken(scene, 15, TIER_COLORS[0]), 78, 8)]),
  guardian: guardians(makeNoetherAvatar, makeBlochAvatar, makeDresselhausAvatar),
  goal: (scene, into, room) => placeGolem(scene, into, room, 0, WORLD_RIVALS[1]!),
  teleport: guardians(makeBlochAvatar),
  transmutation: guardians(makeDresselhausAvatar),
  analyticMoves: guardians(makeLandauAvatar),
  hybridFusion: guardians(makeMajoranaAvatar),
  hostDoping: guardians(makeAndersonAvatar),
  moveLeveling: guardians(makeFeynmanAvatar),
  statusEffects: guardians(makeKondoAvatar),
  passives: guardians(makeFranklinAvatar),
  ultimateMoves: guardians(makeSklodowskaCurieAvatar),
};

// The picture of a page around the middle of its container, which has its name, or undefined for a page
// without one.
export function makeTutorialPicture(scene: Phaser.Scene, id: string, room: Room): Phaser.GameObjects.Container | undefined {
  const paint = (PICTURES as Record<string, PicturePainter | undefined>)[id] ?? edition()?.tipPicture(id);
  if (!paint) return undefined;
  const picture = scene.add.container(0, 0).setName(id);
  paint(scene, picture, room);
  return picture;
}
