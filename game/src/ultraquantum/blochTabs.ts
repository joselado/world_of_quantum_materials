import { stopMoveEffectPreview } from '../art/moveEffectPreview';
import { CANVAS_W } from '../art/perspective';
import { makeStoryPlate, STORY_PLATE_H, STORY_PLATE_W } from '../art/storyPlates';
import { onQuantumRoad } from '../data/edition';
import { composed, tr } from '../i18n';
import { OverworldScene, type GuardianPanelHost } from '../scenes/OverworldScene';
import { showBlochHub } from '../scenes/panels/bloch';
import { renderGuardianHeader } from '../scenes/panels/guardianHeader';
import { LIST_DETAIL_PANEL_W, destroyPanel, renderStatusAndConfirm } from '../scenes/panels/listDetail';
import { ON_BUTTON, MENU_BORDER, PLATE_BUTTON, STORY_LAVENDER_HEX } from '../ui/theme';
import { fontPx } from '../ui/text';
import { forFinger, notePx } from '../ui/touch';
import { addPanelFrame } from '../ui/waveFrame';
import { openLastLab } from './lab';
import { addEdgeTabs } from './pageTabs';
import { progressOf } from './progress';
import { lastLabIsOpen, roadIsOpen } from './road';
import { shelfOf } from './upgrades';
import { showUpgrades } from './upgradePanel';

// The tabs of Bloch once the ultraquantum road is open: his table of each of the two
// roads, his offer, and the way to the last Lab.

type Page = 'first' | 'quantum' | 'portals' | 'lab';
const PAGE = 'blochPage';
const TOP = 20;
const BELOW_TOP = 56;

const turnTo = (scene: GuardianPanelHost, open: () => void) => {
  destroyPanel(scene);
  stopMoveEffectPreview();
  [scene.blochPreview, scene.blochEpoch, scene.blochPage] = [null, null, 0];
  open();
};

export function addBlochTabs(scene: GuardianPanelHost, container: Phaser.GameObjects.Container, y: number, showsOffers: boolean) {
  const { registry } = scene.game;
  if (!roadIsOpen(registry)) return;
  const road: Page = scene.blochRoad ?? onQuantumRoad(registry) ? 'quantum' : 'first';
  const now: Page = container.getData(PAGE) ?? (showsOffers ? 'portals' : road);
  const table = (quantum: boolean) => () =>
    turnTo(scene, () => {
      scene.blochRoad = quantum;
      showBlochHub(scene);
    });
  addEdgeTabs(
    scene,
    container,
    [
      { label: 'First\nroad', on: now === 'first', press: table(false) },
      { label: 'UQ\nroad', on: now === 'quantum', press: table(true) },
      ...(lastLabIsOpen(registry) ? [{ label: 'Last\nLab', on: now === 'lab', press: () => turnTo(scene, () => showWayToLab(scene)) }] : []),
      ...(shelfOf(registry, 'bloch') ? [{ label: 'Portals', on: now === 'portals', press: () => turnTo(scene, () => showUpgrades(scene, 'bloch')) }] : []),
    ],
    y + BELOW_TOP
  );
}

// The way to the last Lab, for whoever has stood behind the last pass.
function showWayToLab(scene: GuardianPanelHost) {
  const { registry } = scene.game;
  const bloch = OverworldScene.guardianRoster().find((g) => g.id === 'bloch')!;
  scene.dialogueActive = true;
  const container = scene.add.container(0, 0).setDepth(100).setData(PAGE, 'lab');
  scene.dialogueContainer = container;
  const line = 'Behind the last pass the road goes on for one more step. I have never drawn it on my map, since it is on every page.';
  let y = renderGuardianHeader(scene, container, { y: TOP, panelWidth: LIST_DETAIL_PANEL_W, avatar: bloch.avatar, quote: composed(`"${tr(line)}"`, `"${line}"`) });
  const plate = makeStoryPlate(scene, 'uq-lab');
  if (plate) {
    container.add(plate.setPosition((CANVAS_W - STORY_PLATE_W) / 2, y + 4));
    y += STORY_PLATE_H + 14;
  }
  const about = progressOf(registry).finished ? 'It is quiet there, and everybody is awake.' : 'The ten stand along the way, and at its end there is the magnet.';
  const said = scene.add
    .text(CANVAS_W / 2, y, about, { fontSize: `${notePx(scene, 12, 1.3)}px`, color: STORY_LAVENDER_HEX, align: 'center', wordWrap: { width: LIST_DETAIL_PANEL_W - 80 } })
    .setOrigin(0.5, 0);
  container.add(said);
  y = renderStatusAndConfirm({
    scene,
    container,
    centerX: CANVAS_W / 2,
    y: y + said.height + 6,
    colW: LIST_DETAIL_PANEL_W - 80,
    status: 'The way is free.',
    confirm: { label: 'Travel to the last Lab', onClick: () => openLastLab(scene) },
  });
  const farewell = forFinger(
    scene.add
      .text(CANVAS_W / 2, y + 8, 'Farewell', { fontSize: fontPx(scene, 13), color: ON_BUTTON, backgroundColor: PLATE_BUTTON, padding: { x: 10, y: 5 } })
      .setOrigin(0.5, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => scene.closeDialogue())
  );
  container.add(farewell);
  const height = farewell.y + farewell.height + 14 - TOP;
  container.addAt(addPanelFrame(scene, CANVAS_W / 2, TOP + height / 2, LIST_DETAIL_PANEL_W, height, MENU_BORDER), 0);
}
