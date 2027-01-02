import Phaser from 'phaser';
import { markArena } from '../../art/attackFx';
import { FX_TEX, ensureFxTextures, ringDisplaySize } from '../../art/fxTextures';
import { playEncounterSfx, playNearerSfx } from '../../audio/sfx';
import { CANVAS_H, CANVAS_W } from '../../config/screen';
import type { Meeting } from '../../data/story';
import { tr } from '../../i18n';
import { spaceForOnlyButton } from '../../ui/onlyButton';
import { makePrimary } from '../../ui/plates';
import { armPressGrace, inPressGrace } from '../../ui/pressGrace';
import { fontScale } from '../../ui/text';
import { MENU_BORDER, ON_BUTTON, PLATE_BUTTON } from '../../ui/theme';
import { forFinger } from '../../ui/touch';
import { isHandheldDevice } from '../../data/settings';
import { addPanelFrame } from '../../ui/waveFrame';

// The meeting before a last fight, in the arena where it is fought, so that the talk
// becomes the fight without a cut. The arena lies in the dark and its score has not
// begun. The opponent forms out of its own light and speaks line by line, and what the
// player says to it stands on the button. With each line the camera comes nearer and the
// light behind the opponent grows. After the last one the camera falls back, the
// arena lights up, and the score and the bars of the fight come in.

const DARK = 0x04050f;
const DARKNESS = [0.93, 0.66];
const ZOOM = [1.1, 1.62];
const FORMS_MS = 1900;
const SPEAKS_AFTER_MS = 1300;
const NEARER_MS = 1500;
const OPENS_MS = 950;
const HUD_AFTER_MS = 420;
// Where the middle of the opponent is on the screen, over the panel.
const SEEN_AT = 158;
const WORDS_MS = 650;
const WORDS_PX = 14;

const PANEL_W = 720;
const PAD = 16;
const MARGIN = 14;

export interface MeetingStage {
  scene: Phaser.Scene;
  boss: Phaser.GameObjects.Container;
  player: Phaser.GameObjects.Container;
  // The middle of the opponent, in the arena.
  at: { x: number; y: number };
  color: number;
  speaker: string;
  // How far the painted arena reaches past the field, left and right, above and below.
  overscan: { x: number; y: number };
  // The fight breaks in: its score begins.
  breaks: () => void;
  // The bars, the menu and the log come back.
  showHud: () => void;
  onDone: () => void;
}

// Plays it, and returns what ends it at once: the fight breaks in from wherever the
// talk is.
export function playMeeting(stage: MeetingStage, meeting: Meeting): () => void {
  const { scene, boss, player, at, color } = stage;
  const cam = scene.cameras.main;
  ensureFxTextures(scene);
  // Both stand right behind the opponent, so the crystals are lit and the land is not.
  const dark = markArena(scene.add.rectangle(-CANVAS_W, -CANVAS_H, 3 * CANVAS_W, 3 * CANVAS_H, DARK, 1).setOrigin(0, 0).setDepth(boss.depth));
  const glow = markArena(scene.add.image(at.x, at.y, FX_TEX.glow).setDisplaySize(120, 120).setTint(color).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(boss.depth));
  scene.children.moveBelow(dark as Phaser.GameObjects.GameObject, boss);
  scene.children.moveBelow(glow as Phaser.GameObjects.GameObject, boss);
  boss.setAlpha(0);
  player.setAlpha(0.3);

  // The camera, from where it is to a zoom with the opponent over the panel (`near` 1) or
  // to the whole field (`near` 0), inside what is painted.
  const view = { zoom: 1, near: 0 };
  const look = () => {
    const { zoom, near } = view;
    const [w, h] = [CANVAS_W / 2 / zoom, CANVAS_H / 2 / zoom];
    const x = Phaser.Math.Linear(CANVAS_W / 2, at.x, near);
    const y = Phaser.Math.Linear(CANVAS_H / 2, at.y + (CANVAS_H / 2 - SEEN_AT) / zoom, near);
    cam.setZoom(zoom).centerOn(
      Phaser.Math.Clamp(x, w - stage.overscan.x, CANVAS_W + stage.overscan.x - w),
      Phaser.Math.Clamp(y, h - stage.overscan.y, CANVAS_H + stage.overscan.y - h)
    );
  };
  const nearer = (share: number, ms: number) => {
    scene.tweens.killTweensOf([view, dark, glow]);
    scene.tweens.add({ targets: view, zoom: Phaser.Math.Linear(ZOOM[0], ZOOM[1], share), near: 1, duration: ms, ease: 'Sine.easeInOut', onUpdate: look });
    scene.tweens.add({ targets: dark, alpha: Phaser.Math.Linear(DARKNESS[0], DARKNESS[1], share), duration: ms });
    const size = Phaser.Math.Linear(300, 560, share);
    scene.tweens.add({ targets: glow, alpha: Phaser.Math.Linear(0.35, 0.7, share), displayWidth: size, displayHeight: size, duration: ms, ease: 'Sine.easeOut' });
  };

  let panel: Phaser.GameObjects.Container | undefined;
  let over = false;
  const breakIn = () => {
    if (over) return;
    over = true;
    panel?.destroy(true);
    armPressGrace();
    // Not those of the player, which are the hovering of its crystal.
    scene.tweens.killTweensOf([view, dark, glow, boss]);
    playEncounterSfx();
    stage.breaks();
    cam.shake(260, 0.004);
    const ring = markArena(scene.add.image(at.x, at.y, FX_TEX.ring).setTint(color).setBlendMode(Phaser.BlendModes.ADD).setDepth(boss.depth + 1));
    ring.setDisplaySize(60, 60);
    const wide = ringDisplaySize(420);
    scene.tweens.add({ targets: ring, displayWidth: wide, displayHeight: wide, alpha: { from: 0.95, to: 0 }, duration: OPENS_MS, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
    scene.tweens.add({ targets: [boss, player], alpha: 1, duration: 260 });
    scene.tweens.add({ targets: [dark, glow], alpha: 0, duration: OPENS_MS * 0.8, ease: 'Sine.easeOut' });
    scene.tweens.add({
      targets: view,
      zoom: 1,
      near: 0,
      duration: OPENS_MS,
      ease: 'Cubic.easeInOut',
      onUpdate: look,
      onComplete: () => {
        cam.setZoom(1).setScroll(0, 0);
        dark.destroy();
        glow.destroy();
        stage.onDone();
      },
    });
    scene.time.delayedCall(HUD_AFTER_MS, stage.showHud);
  };

  const { lines } = meeting;
  const say = (i: number) => {
    const last = i === lines.length - 1;
    const share = lines.length > 1 ? i / (lines.length - 1) : 1;
    nearer(share, NEARER_MS);
    playNearerSfx(share);
    panel = speak(scene, stage.speaker, lines[i].says, lines[i].reply, () => (last ? breakIn() : say(i + 1)), last ? undefined : breakIn);
  };
  nearer(0, FORMS_MS);
  scene.tweens.add({ targets: boss, alpha: 1, duration: FORMS_MS, ease: 'Sine.easeIn' });
  scene.time.delayedCall(SPEAKS_AFTER_MS, () => !over && say(0));
  return breakIn;
}

// One line of the opponent at the foot of the screen, and under it what the player says.
function speak(scene: Phaser.Scene, speaker: string, says: string, reply: string, onReply: () => void, onSkip?: () => void): Phaser.GameObjects.Container {
  const container = scene.add.container(0, 0).setDepth(100);
  const scale = Math.min(fontScale(scene), 1.6);
  const wrap = PANEL_W - 2 * PAD - 16;
  // On a phone no line is smaller than the words.
  const px = (base: number) => `${Math.round((isHandheldDevice() ? Math.max(base, WORDS_PX) : base) * scale)}px`;
  const name = scene.add.text(CANVAS_W / 2, 10, tr(speaker), { fontSize: px(11), fontStyle: 'bold', color: '#b9a9ff' }).setOrigin(0.5, 0);
  const words = scene.add
    .text(CANVAS_W / 2, name.y + name.height + 5, `"${tr(says)}"`, { fontSize: px(WORDS_PX), color: '#ffffff', align: 'center', wordWrap: { width: wrap }, lineSpacing: 4 })
    .setOrigin(0.5, 0);
  const button = (label: string, onPress: () => void) =>
    forFinger(
      scene.add
        .text(0, 0, tr(label), { fontSize: px(13), color: ON_BUTTON, backgroundColor: PLATE_BUTTON, padding: { x: 18, y: 6 }, align: 'center' })
        .setOrigin(0.5, 0)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => {
          if (inPressGrace()) return;
          container.destroy(true);
          armPressGrace();
          onPress();
        })
    );
  const answer = makePrimary(button(reply, onReply));
  const y = words.y + words.height + 12;
  answer.setPosition(CANVAS_W / 2, y);
  container.add([name, words, answer]);
  if (onSkip) {
    const skip = button('Skip', onSkip);
    skip.setPosition(CANVAS_W / 2 + PANEL_W / 2 - PAD - skip.width / 2, y);
    // A long answer stands left of the middle, where it leaves room for the other one.
    const room = skip.x - skip.width / 2 - 12 - answer.width / 2;
    if (answer.x > room) answer.setX(room);
    container.add(skip);
  }
  const height = y + answer.height + 12;
  container.addAt(addPanelFrame(scene, CANVAS_W / 2, height / 2, PANEL_W, height, MENU_BORDER), 0);
  container.setY(CANVAS_H - MARGIN - height);
  words.setAlpha(0);
  scene.tweens.add({ targets: words, alpha: 1, duration: WORDS_MS, ease: 'Sine.easeOut' });
  armPressGrace();
  spaceForOnlyButton(scene, container);
  return container;
}
