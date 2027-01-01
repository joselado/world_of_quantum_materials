import { stopMoveEffectPreview } from '../art/moveEffectPreview';
import { CANVAS_W } from '../art/perspective';
import { makeStoryPlate, STORY_PLATE_H, STORY_PLATE_W } from '../art/storyPlates';
import { onQuantumRoad } from '../data/edition';
import { composed, tr } from '../i18n';
import { OverworldScene, type GuardianPanelHost } from '../scenes/OverworldScene';
import { showBlochHub } from '../scenes/panels/bloch';
import { renderGuardianHeader } from '../scenes/panels/guardianHeader';
import { LIST_DETAIL_PANEL_W, destroyPanel, listDetailColumns, renderStatusAndConfirm } from '../scenes/panels/listDetail';
import { ON_BUTTON, MENU_BORDER, PLATE_BUTTON, STORY_LAVENDER_HEX } from '../ui/theme';
import { fontPx } from '../ui/text';
import { forFinger, notePx } from '../ui/touch';
import { addPanelFrame } from '../ui/waveFrame';
import { openLastLab } from './lab';
import type { PageTab } from './pageTabs';
import { progressOf } from './progress';
import { lastLabIsOpen, roadIsOpen } from './road';
import { tellTip } from './tips';
import { shelfOf } from './upgrades';
import { showUpgrades } from './upgradePanel';

// The pages of Bloch once the ultraquantum road is open: his table of each of the two
// roads, the way to the last Lab, and his offer.

const PAGE = 'blochPage';
const TOP = 20;

const turnTo = (scene: GuardianPanelHost, open: () => void) => {
  destroyPanel(scene);
  stopMoveEffectPreview();
  [scene.blochPreview, scene.blochEpoch, scene.blochRoad, scene.blochPage] = [null, null, null, 0];
  open();
};

// "Worlds" are the ones of the first road, "Ultraworlds" the ones of the second, and the
// "Ultralab" is the last Lab, there once it is open.
export function blochPages(scene: GuardianPanelHost, container: Phaser.GameObjects.Container, showsOffers: boolean): PageTab[] {
  const { registry } = scene.game;
  if (!roadIsOpen(registry)) return [];
  const now = container.getData(PAGE) ?? (showsOffers ? 'portals' : scene.blochRoad ?? onQuantumRoad(registry) ? 'ultraworlds' : 'worlds');
  const page = (id: string, label: string, open: () => void): PageTab => ({ label, on: now === id, press: () => turnTo(scene, showsOffers ? () => tellTip(scene, 'bloch', open) : open) });
  const table = (quantum: boolean) => () => {
    scene.blochRoad = quantum;
    showBlochHub(scene);
  };
  return [
    page('worlds', 'Worlds', table(false)),
    page('ultraworlds', 'Ultraworlds', table(true)),
    ...(shelfOf(registry, 'bloch') ? [page('portals', 'Ultraportals', () => showUpgrades(scene, 'bloch'))] : []),
    ...(lastLabIsOpen(registry) ? [page('ultralab', 'Ultralab', () => showWayToLab(scene))] : []),
  ];
}

// The way to the last Lab, for whoever has stood behind the last pass.
function showWayToLab(scene: GuardianPanelHost) {
  const { registry } = scene.game;
  const bloch = OverworldScene.guardianRoster().find((g) => g.id === 'bloch')!;
  scene.dialogueActive = true;
  const container = scene.add.container(0, 0).setDepth(100).setData(PAGE, 'ultralab');
  scene.dialogueContainer = container;
  const line = 'Behind the last pass lies a map of all the worlds, and behind it the road goes on. I have never drawn that part on my own map, since it is on every page.';
  let y = renderGuardianHeader(scene, container, { y: TOP, panelWidth: LIST_DETAIL_PANEL_W, avatar: bloch.avatar, quote: composed(`"${tr(line)}"`, `"${line}"`) });
  // Everything stands in the column of the map, under the buttons, so that the travel stays
  // where it is on the pages of the roads.
  const { leftX, leftColW, rightColCenterX: x, rightColW } = listDetailColumns(CANVAS_W / 2 - LIST_DETAIL_PANEL_W / 2);
  const plate = makeStoryPlate(scene, 'uq-lab');
  if (plate) {
    container.add(plate.setPosition(x - STORY_PLATE_W / 2, y + 4));
    y += STORY_PLATE_H + 14;
  }
  const about = progressOf(registry).finished ? 'It is quiet there, and everybody is awake.' : 'One of the ten waits at the end of each corridor, and at the end of the middle one there is the Ultraquantum Core.';
  const said = scene.add
    .text(x, y, about, { fontSize: `${notePx(scene, 12, 1.3)}px`, color: STORY_LAVENDER_HEX, align: 'center', wordWrap: { width: rightColW } })
    .setOrigin(0.5, 0);
  container.add(said);
  y = renderStatusAndConfirm({
    scene,
    container,
    centerX: x,
    y: y + said.height + 6,
    colW: rightColW,
    status: 'The way is free.',
    confirm: { label: 'Travel to the Ultralab', onClick: () => openLastLab(scene) },
  });
  const farewell = forFinger(
    scene.add
      .text(leftX + leftColW / 2, y, 'Farewell', { fontSize: fontPx(scene, 13), color: ON_BUTTON, backgroundColor: PLATE_BUTTON, padding: { x: 10, y: 5 } })
      .setOrigin(0.5, 1)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => scene.closeDialogue())
  );
  container.add(farewell);
  const height = y + 14 - TOP;
  container.addAt(addPanelFrame(scene, CANVAS_W / 2, TOP + height / 2, LIST_DETAIL_PANEL_W, height, MENU_BORDER), 0);
}
