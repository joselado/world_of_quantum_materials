import Phaser from 'phaser';
import { composed, say, sayCount, sourceOf, tr } from '../../i18n';
import { addPanelFrame } from '../../ui/waveFrame';
import type { GuardianPanelHost } from '../OverworldScene';
import { BUILT_WORLDS } from '../OverworldScene';
import { killTweensDeep } from '../../art/crystals';
import { buildQumatuomiMap } from '../../art/qumatuomiMap';
import { CANVAS_W, CANVAS_H } from '../../art/perspective';
import { fontScale } from '../../ui/text';
import { armPressGrace } from '../../ui/pressGrace';
import { notePx } from '../../ui/touch';
import { MENU_BORDER, GOLD_ACCENT, GOLD_ACCENT_HEX, REFERENCE_BLUE_GREY_HEX, BOSS_RED_HEX } from '../../ui/theme';
import { WORLD_RIVALS } from '../../data/materials';
import { getEpoch, getEpochUnlocked, allRivalsFallen, canBeginNextEpoch, beginNextEpoch, keepClearedEpoch, switchEpoch } from '../../data/epochs';
import {
  MAX_EPOCH,
  epochStatMultiplier,
  epochHpMultiplier,
  epochStakeMultiplier,
  rivalAnalyticChance,
  QUANTUM_ULTIMATE_EPOCH,
} from '../../data/balance';
import type { Epoch } from '../../data/balance';
import type { CountryLook } from '../../art/qumatuomiPaint';
import { edition, nameOnRoad, onQuantumRoad } from '../../data/edition';
import { persistFromRegistry } from '../../data/save';
import {
  LIST_DETAIL_PANEL_W,
  DETAIL_NAME_CAP,
  destroyPanel,
  listDetailColumns,
  renderListColumn,
  insertColumnDivider,
  renderListColumnFooter,
  renderStatusAndConfirm,
} from './listDetail';
import { showMapBand } from './mapBand';
import type { BandHost } from './mapBand';

// The menu of the map that lies in the open place at the end of World 10 (WORLDS.md
// section 4's "The Qumatuomi map"), in two pages.
//
// The first one (showOverlookPanel) says where the player stands on the whole road and
// leads on from there. It is a band over the map in the ground (mapBand.ts), and its large
// button is the way forward. On the original road that is the next epoch
// (data/balance.ts's Epoch, data/epochs.ts): once all ten rivals of the latest epoch have
// fallen it begins another pass over the worlds, in which every one of them stands again,
// stronger, and the worlds are walked in order from the first. All ten, because Bloch folds
// the player to any world reached in the epoch and The Adapted can be brought down with
// other passes still held. While one of them stands, the button shows which. Where the next
// epoch has begun before, the button goes to it, whatever stands here, at no price, as
// beginning it has none. The epoch
// being left stays as it is, and Bloch folds the player back to it. In the last epoch
// the large button steps back, and in the Ultraquantum edition it goes to the first Ultraworld,
// as the path behind the map does (OverworldScene.followPath).
//
// On the ultraquantum road the way forward is the next quantum epoch, which needs only the
// golem of World 10, fallen for whoever stands here, and after the third one the Ultralab. The
// button leads there as the path behind the map does (OverworldScene.followPath), which is open while that golem is fallen in the third quantum epoch.
//
// The second page (showRivalsPage), behind a quiet button, is every world with the
// rival that held its pass, and the one thing the map lets the player do
// about it -- stand a fallen rival back up. Resetting a rival clears its
// `rivalDefeated` entry and nothing else, so that world is exactly as it was
// before the fight: the golem stands in the throat, the pass is shut, and the
// fight (and its stake) is there to be taken again. `rivalDefeated` holds the road and the
// epoch the player is on, so these are the golems of that one.
//
// Laid out like Bloch's panel, which is the other place the player reads this
// map: a list+detail table (scenes/panels/listDetail.ts) of the ten worlds on
// the left, and on the right the Qumatuomi map with the selected world ringed,
// above that world's rival, its state, and the reset button. Picking a row or
// a marker is a preview and a scoped update; the button is the only thing that
// changes the save.
//
// Resetting the rival of the world the player is standing in -- which can only
// be The Adapted, since the map lies in World 10 -- changes that world under
// their feet: the open place this panel was opened in is there only while The
// Adapted is beaten. The world is re-entered from its far end
// (`advanceToWorld(world, 'goal')`), which puts the player at the pass mouth
// facing a rival that stands again.
const MAP_H = 180;

function rivalDefeatedMap(scene: GuardianPanelHost): Record<number, boolean> {
  return (scene.game.registry.get('rivalDefeated') as Record<number, boolean>) ?? {};
}

// World 9's rival is rolled afresh on every arrival there (data/materials.ts's
// rollRival9Type), so seen from here it has no one name.
function rivalName(world: number): string {
  if (world === 9) return 'A polycrystalline golem';
  return WORLD_RIVALS[world]?.name ?? 'Its rival';
}

// What an epoch does, in the terms the player reads beside the button that begins
// it: its multipliers and what the rivals throw. In Superposition Mode the
// stat multiplier says nothing, since the opponents' stats stop where the
// player's own are pinned (data/balance.ts's superpositionEnemyStats), and
// every epoch the map can begin is past that point.
function epochSummary(epoch: Epoch, superposition: boolean): string {
  const chance = rivalAnalyticChance(epoch);
  const analytic =
    chance >= 1
      ? "rivals' Analytic moves always land at double damage"
      : say('rivals throw Analytic moves, at double damage {percent}% of the time', { percent: Math.round(chance * 100) });
  const ultimate = epoch >= QUANTUM_ULTIMATE_EPOCH;
  const stats = superposition ? "every opponent's stats level with yours" : say('{times}x stats for every opponent', { times: epochStatMultiplier(epoch) });
  return say(
    ultimate
      ? 'It brings {stats} and {hp}x HP, {stakes}x stakes, {analytic}, and The Quantum Adapted casts Ultimates.'
      : 'It brings {stats} and {hp}x HP, {stakes}x stakes, {analytic}.',
    { stats, hp: epochHpMultiplier(epoch), stakes: epochStakeMultiplier(epoch), analytic }
  );
}

export type MapHost = BandHost & {
  // Begins the next quantum epoch, or goes to it where it has begun.
  endQuantumEpoch(): void;
  // How the map shows the country.
  mapLook(): CountryLook | undefined;
};

// Where the player stands on the road, and the way on from there, where there is one.
interface Standing {
  title: string;
  body: string;
  onward?: { label: string; onClick: () => void };
}

export function showOverlookPanel(scene: MapHost) {
  const { title, body, onward } = onQuantumRoad(scene.game.registry) ? quantumStanding(scene) : epochStanding(scene);
  const rivals = { label: 'Set a rival up again', onClick: () => showRivalsPage(scene) };
  const back = { label: 'Step back', onClick: () => scene.closeDialogue() };
  showMapBand(scene, { title, body, buttons: !onward ? [back, rivals] : onward.label === SEE_STANDING ? [onward, back] : [onward, rivals, back] });
}

const SEE_STANDING = 'See which rivals stand';

// Sentences that are put together already, one after the other or each on a line of its own.
const joined = (parts: string[], between = ' ') => composed(parts.map(tr).join(between), parts.map((part) => sourceOf(part) ?? part).join(between));

function epochStanding(scene: MapHost): Standing {
  const { registry } = scene.game;
  const epoch = getEpoch(registry);
  const title = say('Epoch {n} of {of}', { n: epoch, of: MAX_EPOCH });
  const defeated = rivalDefeatedMap(scene);
  const fallenCount = BUILT_WORLDS.filter((w) => defeated[w]).length;
  const cleared = allRivalsFallen(registry);
  const next = (epoch + 1) as Epoch;
  const superposition = scene.isSuperpositionMode();
  const fallenLine = sayCount(fallenCount, '{n} of {of} rivals has fallen.', '{n} of {of} rivals have fallen.', { of: BUILT_WORLDS.length });
  if (canBeginNextEpoch(registry))
    return {
      title,
      // What begins anew, and under it what stays.
      body: joined(
        [
          say('All ten have fallen. Epoch {n} starts again from {world}, every pass shut. {summary}', { n: next, world: nameOnRoad(1, false), summary: epochSummary(next, superposition) }),
          say('You keep everything you have, and Bloch leads back to Epoch {n} as you left it.', { n: epoch }),
        ],
        '\n'
      ),
      onward: { label: say('Begin Epoch {n}', { n: next }), onClick: () => beginEpoch(scene) },
    };
  if (epoch < getEpochUnlocked(registry))
    return {
      title,
      body: joined([fallenLine, say('Epoch {n} is open. You find it as you left it.', { n: next })]),
      onward: { label: say('Go to Epoch {n}', { n: next }), onClick: () => goToEpoch(scene, next) },
    };
  const last = cleared ? ['The last epoch, and every rival of it has fallen.'] : ['The last epoch.', fallenLine];
  const extended = edition();
  // The portal in the mountain stands open in this epoch, for whoever has come to the map.
  if (epoch >= MAX_EPOCH && extended)
    return {
      title,
      body: joined([...last, 'Behind this map a mountain has risen from the sea, and the path leads to the portal in it.']),
      onward: { label: 'Go to the Ultraworlds', onClick: () => extended.enterUltraworlds(scene) },
    };
  const body =
    epoch >= MAX_EPOCH
      ? joined(last)
      : joined([fallenLine, say('All ten open Epoch {n}. {summary}', { n: next, summary: epochSummary(next, superposition) })]);
  const standing = BUILT_WORLDS.find((w) => !defeated[w]);
  return { title, body, onward: standing === undefined ? undefined : { label: SEE_STANDING, onClick: () => showRivalsPage(scene, standing) } };
}

function quantumStanding(scene: MapHost): Standing {
  const { registry } = scene.game;
  const quantumEpoch = edition()!.quantumEpochOf(registry);
  const title = say('Quantum epoch {n} of {of}', { n: quantumEpoch, of: MAX_EPOCH });
  if (quantumEpoch === MAX_EPOCH)
    return { title, body: 'The last quantum epoch. The path goes on over the sea behind this map.', onward: { label: 'Go to the Ultralab', onClick: () => edition()!.openLastLab(scene) } };
  const n = quantumEpoch + 1;
  const begun = edition()!.quantumEpochs(registry) >= n;
  const onClick = () => {
    scene.closeDialogue();
    scene.endQuantumEpoch();
  };
  return begun
    ? { title, body: say('Quantum epoch {n} is open. You find it as you left it.', { n }), onward: { label: say('Go to quantum epoch {n}', { n }), onClick } }
    : {
        title,
        body: say('The last golem of this quantum epoch has fallen. The next one starts again from {world}, with every golem in its pass.', { world: nameOnRoad(1, true) }),
        onward: { label: say('Begin quantum epoch {n}', { n }), onClick },
      };
}

function showRivalsPage(scene: MapHost, selected?: number, page = 0) {
  destroyPanel(scene);
  scene.dialogueActive = true;

  const superposition = scene.isSuperpositionMode();
  const discoveredWorlds = new Set<number>(
    superposition ? BUILT_WORLDS : scene.getVisitedWorlds().filter((w) => BUILT_WORLDS.includes(w))
  );
  const defeated = rivalDefeatedMap(scene);
  const quantum = onQuantumRoad(scene.game.registry);

  const panelWidth = LIST_DETAIL_PANEL_W;
  const top = 20;
  const container = scene.add.container(0, 0).setDepth(100);
  scene.dialogueContainer = container;

  // Added first so everything below (divider, footer, panel background)
  // renders beneath every row/button added to `container` afterward.
  const chromeBlock = scene.add.container(0, 0);
  container.add(chromeBlock);

  let y = top + 14;
  const headScale = Math.min(fontScale(scene), 1.5);
  const title = scene.add
    .text(CANVAS_W / 2, y, quantum ? 'The worlds of this quantum epoch' : 'The map of the worlds', {
      fontSize: `${Math.round(15 * headScale)}px`,
      color: GOLD_ACCENT_HEX,
      fontStyle: 'bold',
      align: 'center',
    })
    .setOrigin(0.5, 0);
  container.add(title);
  y += title.height + 4;
  const intro = scene.add
    .text(CANVAS_W / 2, y, 'Every pass you opened is on the record. Choose a world to stand its rival up again.', {
      fontSize: `${notePx(scene, 11, 1.2)}px`,
      color: REFERENCE_BLUE_GREY_HEX,
      align: 'center',
      wordWrap: { width: panelWidth - 60 },
    })
    .setOrigin(0.5, 0);
  container.add(intro);
  y += intro.height + 12;

  const panelLeft = CANVAS_W / 2 - panelWidth / 2;
  const columns = listDetailColumns(panelLeft);
  const columnsTop = y;

  let preview = selected ?? BUILT_WORLDS.find((w) => defeated[w]) ?? BUILT_WORLDS[0];

  const selectWorld = (w: number) => {
    preview = w;
    listResult.setSelectedId(String(w));
    renderDetail();
  };

  const listResult = renderListColumn({
    scene,
    container,
    x: columns.leftX,
    y: columnsTop,
    width: columns.leftColW,
    items: BUILT_WORLDS,
    idFor: (w) => String(w),
    labelFor: (w) => (discoveredWorlds.has(w) ? nameOnRoad(w, quantum) : '???'),
    // A world whose rival stands is dimmed: there is nothing here to do to it.
    colorFor: (w) => (discoveredWorlds.has(w) && defeated[w] ? '#cfd8ff' : '#6a7396'),
    selectedId: String(preview),
    page,
    onPageChange: (next) => showRivalsPage(scene, preview, next),
    onSelect: (w) => selectWorld(w),
  });

  // Right column: the map, built once per panel open, then the selected
  // world's rival, its state, and the reset button.
  const mapTop = columnsTop;
  const mapBuild = buildQumatuomiMap(scene, { width: columns.rightColW, height: MAP_H, discoveredWorlds, look: scene.mapLook() });
  mapBuild.container.setPosition(columns.rightColCenterX, mapTop + mapBuild.height / 2);
  container.add(mapBuild.container);
  const detailTop = mapTop + mapBuild.height + 6;

  // A marker selects its world, the same as its row; the hit circle is far
  // larger than the marker, which is only a few px across.
  mapBuild.markers.forEach(({ world, marker }) => {
    marker.setInteractive(new Phaser.Geom.Circle(marker.width / 2, marker.height / 2, 12), Phaser.Geom.Circle.Contains).on('pointerdown', () => selectWorld(world));
  });

  // Lives inside the map's own container, since the ring is positioned in the
  // map's local coordinates.
  const ringBlock = scene.add.container(0, 0);
  mapBuild.container.add(ringBlock);

  const detailBlock = scene.add.container(0, 0);
  container.add(detailBlock);

  const renderDetail = () => {
    killTweensDeep(scene, ringBlock);
    ringBlock.removeAll(true);
    detailBlock.removeAll(true);
    chromeBlock.removeAll(true);

    const selectedMarker = mapBuild.markers.find((m) => m.world === preview);
    if (selectedMarker) {
      const ring = scene.add.circle(selectedMarker.marker.x, selectedMarker.marker.y, 8, 0x000000, 0).setStrokeStyle(2, GOLD_ACCENT, 1);
      ringBlock.add(ring);
      scene.tweens.add({ targets: ring, scale: 1.8, alpha: { from: 1, to: 0 }, duration: 900, repeat: -1, ease: 'Sine.easeOut' });
    }

    const discovered = discoveredWorlds.has(preview);
    const fallen = !!defeated[preview];
    const rival = rivalName(preview);

    const nameText = scene.add
      .text(columns.rightColCenterX, detailTop, discovered ? rival : '???', {
        fontSize: `${Math.round(13 * Math.min(fontScale(scene), DETAIL_NAME_CAP))}px`,
        color: fallen ? '#cfd8ff' : BOSS_RED_HEX,
        fontStyle: 'bold',
        align: 'center',
        wordWrap: { width: columns.rightColW },
      })
      .setOrigin(0.5, 0);
    detailBlock.add(nameText);

    const status = !discovered
      ? 'Mist covers this land. You have not walked it yet.'
      : !fallen
      ? say('It stands in the pass of {world}, unbeaten. There is nothing to reset.', { world: nameOnRoad(preview, quantum) })
      : preview === scene.world
      ? 'Fallen. Reset it and it stands in the pass again. The way to this map is shut until you beat it once more.'
      : say('Fallen. Reset it and it stands in the pass of {world} again. The way on is shut until you beat it once more.', { world: nameOnRoad(preview, quantum) });

    const rightY = renderStatusAndConfirm({
      scene,
      container: detailBlock,
      centerX: columns.rightColCenterX,
      y: detailTop + nameText.height + 6,
      colW: columns.rightColW,
      maxBottom: CANVAS_H - 16,
      status,
      confirm: discovered && fallen ? { label: 'Reset this rival', onClick: () => resetRival(scene, preview, listResult.page) } : undefined,
    });
    closePanel(rightY);
  };

  // The footer, the divider and the panel behind everything, sized to
  // whichever column runs lower.
  const closePanel = (rightY: number) => {
    const leftBottom = renderListColumnFooter(scene, chromeBlock, columns, listResult.bottom + 10, 'Step back', () => showOverlookPanel(scene));
    const columnsBottom = Math.max(leftBottom, rightY);
    insertColumnDivider(scene, chromeBlock, columns.dividerX, columnsTop, columnsBottom);

    const panelHeight = columnsBottom + 14 - top;
    const panel = addPanelFrame(scene, CANVAS_W / 2, top + panelHeight / 2, panelWidth, panelHeight, MENU_BORDER);
    chromeBlock.addAt(panel, 0);
  };
  renderDetail();
  // It can come up under the press that opened it.
  armPressGrace();
}

// Begins the next epoch (data/epochs.ts's beginNextEpoch) and puts the
// player where that epoch starts: World 1, with nothing in it reached and no
// rival fallen.
function beginEpoch(scene: MapHost) {
  const registry = scene.game.registry;
  if (!beginNextEpoch(registry)) return;
  persistFromRegistry(registry);
  scene.advanceToWorld(1);
}

// Goes to an epoch that has begun, found as it was left, and into its World 1.
function goToEpoch(scene: MapHost, epoch: Epoch) {
  const registry = scene.game.registry;
  switchEpoch(registry, epoch);
  persistFromRegistry(registry);
  scene.advanceToWorld(1);
}

function resetRival(scene: MapHost, world: number, page: number) {
  const next = { ...rivalDefeatedMap(scene) };
  if (!next[world]) return;
  delete next[world];
  keepClearedEpoch(scene.game.registry);
  scene.game.registry.set('rivalDefeated', next);
  persistFromRegistry(scene.game.registry);

  if (world === scene.world) {
    scene.advanceToWorld(world, 'goal');
    return;
  }
  showRivalsPage(scene, world, page);
}
