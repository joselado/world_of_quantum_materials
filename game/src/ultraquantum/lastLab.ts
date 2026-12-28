import Phaser from 'phaser';
import { music } from '../audio/music';
import { isUltraposition } from '../data/edition';
import { playGuardianChime } from '../audio/sfx';
import { ensureFxTextures, FX_TEX } from '../art/fxTextures';
import { LabRoom, RING, STAGE } from '../art/labRoom';
import { makeCrystal } from '../art/crystals';
import { seededRandom } from '../art/colors';
import { CANVAS_H, CANVAS_W } from '../config/screen';
import { getPlayerDopantLook, getPlayerMaterial, getWildPool } from '../data/materials';
import { HubScene } from '../scenes/HubScene';
import type { GuardianPanelHost } from '../scenes/OverworldScene';
import { addPainting } from '../scenes/overworld/farLand';
import { addScrim, SCRIM_DEPTH } from '../scenes/panels/scrim';
import { changeScene } from '../ui/sceneChange';
import { installFullscreenKey } from '../ui/fullscreen';
import { makePrimary } from '../ui/plates';
import { armPressGrace, inPressGrace, SCENE_GRACE_MS } from '../ui/pressGrace';
import { fontPx, fontScale } from '../ui/text';
import { MENU_BORDER, ON_BUTTON, PLATE_BUTTON, PLATE_CHOSEN, PLATE_IDLE, STORY_LAVENDER_HEX } from '../ui/theme';
import { fingerHeight, forFinger } from '../ui/touch';
import { addPanelFrame } from '../ui/waveFrame';
import { guardianOf, makeAiGuardian } from './aiGuardian';
import { showChallenge } from './challengePanel';
import { showChapter, tellChapters } from './chapterPanel';
import { startLastFight } from './lab';
import { changeProgress, progressOf } from './progress';
import { LAB_SLOTS } from './rules';
import { LAB_SCORE } from './scores';
import { BEFORE_FIGHT, CHAMBER, LAST_LAB, ORIGIN, markTold, wasTold, type Chapter } from './story';
import { addHalo } from './whirl';

// The Lab behind the last pass. It is the room of HubScene with a few things that
// are not the same: nothing floats in the magnet, a thin line of frost runs over
// the floor to it, the signal on the screen rings and does not decay, and the light
// is white and violet. The ten AI guardians stand at the places of the ten. When
// all of them have fallen the magnet opens, and it stays open.

export const LAST_LAB_KEY = 'LastLab';
const LIGHT = 0xc9b4ff;
const FROST = 0xdff1ff;
const TEN = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const AVATAR_SCALE = 0.72;
const FLOAT = 3;
// The time between two of the ten coming up as the room is entered, which is also
// what their painting takes.
const ONE_BY_ONE_MS = 110;
const SLOT = { w: 84, h: 72, drop: 8, label: 28 };
const REST_ALPHA = 0.001;
const CRYSTAL_SIZE = 64;
const CRYSTAL_Y = 212;
const RISE_MS = 2600;

// It rings on: what a mode without any loss gives.
const ringsOn = (u: number) => 0.5 + 0.4 * Math.cos(2 * Math.PI * 6 * u);

export class LastLab extends Phaser.Scene {
  // What the panel of a guardian asks of the scene that it stands in.
  world = 0;
  dialogueActive = false;
  private panel?: Phaser.GameObjects.Container;
  private scrim?: Phaser.GameObjects.Rectangle;
  private figures = new Map<number, Phaser.GameObjects.Container>();
  private busy = false;
  private doors: Phaser.GameObjects.GameObject[] = [];

  get dialogueContainer() {
    return this.panel;
  }
  set dialogueContainer(panel: Phaser.GameObjects.Container | undefined) {
    this.panel = panel;
    this.dialogueActive = !!panel;
    this.doors.forEach((part) => (part as Phaser.GameObjects.Text).setVisible(!panel));
    if (panel && !this.scrim) this.scrim = addScrim(this);
    else if (!panel && this.scrim) {
      this.scrim.destroy();
      this.scrim = undefined;
    }
  }

  // `afterBattle` with the world of the guardian that was fought.
  create(data: { world?: number; afterBattle?: boolean } = {}) {
    this.panel = undefined;
    this.scrim = undefined;
    this.dialogueActive = false;
    this.busy = false;
    this.figures = new Map();
    this.doors = [];
    music.play(LAB_SCORE);
    ensureFxTextures(this);
    new LabRoom(this, LIGHT, ringsOn);
    // The room is lighter than the other one, and lighter still with the magnet open.
    this.add.image(CANVAS_W / 2, RING.y + 20, FX_TEX.glow).setDisplaySize(1500, 900).setTint(LIGHT).setBlendMode(Phaser.BlendModes.ADD).setAlpha(this.isOpen() ? 0.42 : 0.26);
    this.paintFrost();
    const { fallen, finished } = progressOf(this.game.registry);
    this.add.text(CANVAS_W / 2, 30, 'The Lab', { fontSize: fontPx(this, 18), fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5, 0);
    const line = this.add
      .text(
        CANVAS_W / 2,
        62,
        finished ? 'It is quiet, and everybody is awake.' : this.isOpen() ? 'The magnet is open. There is a place in it, just as large as you.' : fallen.length ? 'The ones who have told their piece of the first night are calm.' : 'The same floor, the same cold light, the same hum.',
        { fontSize: fontPx(this, 12), fontStyle: 'italic', color: '#e2dcff', align: 'center', wordWrap: { width: 420 } }
      )
      .setOrigin(0.5, 0);
    for (let px = parseFloat(String(line.style.fontSize)); px > 12 && line.y + line.height > RING.y - RING.r - RING.w; px--) line.setFontSize(px - 1);
    if (this.isOpen()) this.openMagnet();
    if (finished) this.crystal().setPosition(CANVAS_W / 2, CRYSTAL_Y);
    this.addDoors();
    TEN.forEach((world, i) => this.time.delayedCall(200 + i * ONE_BY_ONE_MS, () => this.stand(world)));
    installFullscreenKey(this);
    armPressGrace(SCENE_GRACE_MS);

    const news: Chapter[] = [];
    if (!wasTold(this.game.registry, LAST_LAB.id)) news.push(LAST_LAB);
    if (data.afterBattle && data.world && fallen.includes(data.world)) news.push(ORIGIN[data.world]);
    const untold = news.filter((c) => !wasTold(this.game.registry, c.id));
    if (untold.length) this.time.delayedCall(700, () => this.tell(untold, () => {}));
  }

  // --- What the panels ask for -------------------------------------------------

  closeDialogue() {
    this.dialogueContainer?.destroy(true);
    this.dialogueContainer = undefined;
    armPressGrace();
  }

  addDialogueButtonAt(container: Phaser.GameObjects.Container, x: number, y: number, label: string, onClick: () => void, wrapWidth = 230, fontSize = fontPx(this, 13)): Phaser.GameObjects.Text {
    const button = this.add
      .text(x, y, label, { fontSize, color: ON_BUTTON, backgroundColor: PLATE_BUTTON, padding: { x: 10, y: 5 }, align: 'center', wordWrap: { width: wrapWidth } })
      .setOrigin(0.5, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', onClick);
    container.add(forFinger(button));
    return button;
  }

  private tell(chapters: Chapter[], onDone: () => void) {
    tellChapters(this, chapters, onDone, { low: true }, (panel) => (this.dialogueContainer = panel));
  }

  // --- The room ----------------------------------------------------------------

  private isOpen(): boolean {
    const { fallen, met, finished } = progressOf(this.game.registry);
    return isUltraposition() || finished || met || TEN.every((world) => fallen.includes(world));
  }

  // The frost lies on the floor from the door, in front of the picture, to the
  // stage of the magnet: a thin bright line with needles of ice along it.
  private paintFrost() {
    addPainting(this, 'last-lab-frost', CANVAS_W, CANVAS_H, (ctx) => {
      const rand = seededRandom(20);
      const end = STAGE.y + STAGE.ry + 12;
      const at = (t: number) => ({ x: CANVAS_W / 2 + (1 - t) * (64 * Math.sin(3.4 * t + 0.5) - 58) + 10 * Math.sin(9 * t) * (1 - t), y: CANVAS_H + (end - CANVAS_H) * t ** 0.72 });
      const css = (a: number) => `rgba(${FROST >> 16},${(FROST >> 8) & 255},${FROST & 255},${a})`;
      ctx.lineCap = 'round';
      for (const [width, alpha] of [[13, 0.07], [6, 0.14], [2.2, 0.5], [1, 0.95]]) {
        ctx.strokeStyle = css(alpha);
        for (let i = 0; i < 60; i++) {
          const [a, b] = [at(i / 60), at((i + 1) / 60)];
          ctx.lineWidth = width * (1.25 - (0.75 * i) / 60);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
      // Ice grows in sixty degrees.
      for (let i = 0; i < 150; i++) {
        const t = rand();
        const p = at(t);
        const near = 1.2 - 0.8 * t;
        const long = (3 + 9 * rand() ** 2) * near;
        const turn = (Math.floor(rand() * 6) * Math.PI) / 3 + 0.15 * (rand() - 0.5);
        const tip = { x: p.x + long * Math.cos(turn), y: p.y + long * Math.sin(turn) * 0.5 };
        ctx.strokeStyle = css(0.25 + 0.5 * rand());
        ctx.lineWidth = 0.7 * near;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(tip.x, tip.y);
        for (const side of [-1, 1]) {
          const mid = { x: (p.x + tip.x) / 2, y: (p.y + tip.y) / 2 };
          ctx.moveTo(mid.x, mid.y);
          ctx.lineTo(mid.x + long * 0.35 * Math.cos(turn + (side * Math.PI) / 3), mid.y + long * 0.35 * Math.sin(turn + (side * Math.PI) / 3) * 0.5);
        }
        ctx.stroke();
      }
    }).setAlpha(0.9);
  }

  // The magnet once it is open: light stands in it, and rings of it go out slowly.
  private openMagnet() {
    const { ADD } = Phaser.BlendModes;
    const heart = this.add.image(RING.x, RING.y, FX_TEX.glow).setDisplaySize(330, 330).setTint(LIGHT).setBlendMode(ADD).setAlpha(0.75);
    this.tweens.add({ targets: heart, alpha: 1, duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.add.image(RING.x, RING.y, FX_TEX.glow).setDisplaySize(150, 150).setBlendMode(ADD).setAlpha(0.8);
    for (let i = 0; i < 3; i++) {
      const ring = this.add.image(RING.x, RING.y, FX_TEX.ring).setTint(i % 2 ? 0x9fb8ff : LIGHT).setBlendMode(ADD).setAlpha(0);
      this.tweens.add({ targets: ring, displayWidth: { from: 60, to: 420 }, displayHeight: { from: 60, to: 420 }, duration: 6000, delay: i * 2000, repeat: -1, ease: 'Sine.easeOut' });
      this.tweens.add({ targets: ring, alpha: { from: 0, to: 0.5 }, duration: 3000, delay: i * 2000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    const press = this.add.circle(RING.x, RING.y, RING.r, 0xffffff, REST_ALPHA).setInteractive({ useHandCursor: true });
    press.on('pointerdown', () => this.pressed(() => this.enterChamber()));
  }

  // One of the ten at its place: the figure, its name and the plate that is pressed.
  private stand(world: number) {
    const { registry } = this.game;
    const { x, y, labelRoom } = HubScene.guardianSlot(world);
    const calm = progressOf(registry).fallen.includes(world);
    const figure = makeAiGuardian(this, world, AVATAR_SCALE).setPosition(x, y + FLOAT / 2).setAlpha(0);
    const { shortName, labelColor } = guardianOf(world);
    const colour = Phaser.Display.Color.HexStringToColor(labelColor).color;
    if (calm) {
      figure.addAt(this.add.image(0, 0, FX_TEX.glow).setDisplaySize(104, 104).setTint(colour).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.5), 0);
      addHalo(this, figure, colour, AVATAR_SCALE);
    }
    this.figures.set(world, figure);
    const depth = this.panel ? 0 : figure.depth;
    figure.setDepth(depth);
    this.tweens.add({ targets: figure, alpha: calm ? 1 : 0.8, duration: 700, ease: 'Sine.easeOut' });
    this.tweens.add({ targets: figure, y: y - FLOAT / 2, duration: 2300 + 170 * world, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const label = this.add.text(x, y + SLOT.label, shortName, { fontSize: fontPx(this, 9), color: calm ? labelColor : '#c3cdf0' }).setOrigin(0.5, 0);
    for (let px = Math.round(9 * fontScale(this)); label.width > labelRoom && px > 9; px--) label.setFontSize(`${px - 1}px`);
    const plate = this.add.rectangle(x, y + SLOT.drop, SLOT.w, SLOT.h, LIGHT, REST_ALPHA).setInteractive({ useHandCursor: true });
    // For the check scripts, which find a button by its text.
    (plate as unknown as { text: string }).text = shortName;
    plate.on('pointerover', () => !this.panel && plate.setFillStyle(LIGHT, 0.14));
    plate.on('pointerout', () => plate.setFillStyle(LIGHT, REST_ALPHA));
    plate.on('pointerdown', () => this.pressed(() => this.meet(world)));
  }

  private pressed(act: () => void) {
    if (this.panel || this.busy || inPressGrace()) return;
    act();
    armPressGrace();
  }

  // One that stands is fought, and one that has fallen tells its piece again. After
  // the ending it can be met once more.
  private meet(world: number) {
    const { registry } = this.game;
    playGuardianChime();
    const { fallen, finished } = progressOf(registry);
    if (!fallen.includes(world)) {
      showChallenge(this as unknown as GuardianPanelHost, world, LAB_SLOTS, () => this.fight(world));
      return;
    }
    const again = () => {
      this.dialogueContainer = undefined;
      changeProgress(registry, { fallen: progressOf(registry).fallen.filter((w) => w !== world) });
      this.scene.restart({});
    };
    markTold(registry, ORIGIN[world].id);
    showChapter(this, ORIGIN[world], () => (this.dialogueContainer = undefined), { low: true, more: finished ? [{ label: 'Let it stand up again', onPress: again }] : [] }, (panel) => (this.dialogueContainer = panel));
  }

  private fight(world: number) {
    const pool = getWildPool(world);
    this.closeDialogue();
    // Every fight here begins at full life, whatever world the last one was of.
    this.game.registry.set('playerHp', 0);
    changeScene(this, 'Battle', { wild: pool[2 % pool.length], world, attackMultiplier: 1, isRival: false, ultraquantum: true, guardian: 'lab', after: LAST_LAB_KEY }, 'facets');
  }

  // --- The chamber ---------------------------------------------------------------

  private crystal(): Phaser.GameObjects.Container {
    const { registry } = this.game;
    const material = getPlayerMaterial(registry);
    const crystal = makeCrystal(this, CRYSTAL_SIZE, material.color, material.variant, { seed: material.name, hybrid: material.hybridParents, dopant: getPlayerDopantLook(registry) });
    const glow = this.add.image(0, 0, FX_TEX.glow).setDisplaySize(230, 230).setTint(LIGHT).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.7);
    const holder = this.add.container(CANVAS_W / 2, CRYSTAL_Y, [glow, crystal]);
    this.tweens.add({ targets: crystal, y: -8, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    return holder;
  }

  // The crystal of the player takes its place in the magnet, the two chapters are
  // told the first time, and the fight begins.
  private enterChamber() {
    const { registry } = this.game;
    const { met, finished } = progressOf(registry);
    if (finished) return this.showChamber();
    if (met) return changeScene(this, 'LastEnding');
    this.busy = true;
    this.doors.forEach((part) => part.destroy());
    this.doors = [];
    // Over the scrim, so that it stays bright while the chapters are told.
    const crystal = this.crystal().setPosition(CANVAS_W / 2, CANVAS_H + 60).setScale(1.7).setDepth(SCRIM_DEPTH + 0.5);
    const untold = [CHAMBER, BEFORE_FIGHT].filter((c) => !wasTold(registry, c.id));
    const ms = untold.length ? RISE_MS : RISE_MS / 3;
    this.tweens.add({ targets: crystal, y: CRYSTAL_Y, scale: 1, duration: ms, ease: 'Sine.easeInOut' });
    this.time.delayedCall(ms, () => {
      const wave = this.add.image(RING.x, RING.y, FX_TEX.ring).setBlendMode(Phaser.BlendModes.ADD).setTint(LIGHT);
      this.tweens.add({ targets: wave, displayWidth: { from: 80, to: 1300 }, displayHeight: { from: 80, to: 1300 }, alpha: { from: 0.9, to: 0 }, duration: 1500, ease: 'Sine.easeOut', onComplete: () => wave.destroy() });
    });
    this.time.delayedCall(ms + (untold.length ? 900 : 250), () => this.tell(untold, () => startLastFight(this)));
  }

  // After the ending: whether the state stays for good, and the last fight again.
  private showChamber() {
    const { registry } = this.game;
    const container = this.add.container(0, 0).setDepth(100);
    this.dialogueContainer?.destroy(true);
    this.dialogueContainer = container;
    const { permanent } = progressOf(registry);
    const W = 560;
    let y = 0;
    const line = (text: string, px: number, color: string, bold = false) => {
      const made = this.add.text(CANVAS_W / 2, y, text, { fontSize: fontPx(this, px), color, fontStyle: bold ? 'bold' : '', align: 'center', lineSpacing: 3, wordWrap: { width: W - 60 } }).setOrigin(0.5, 0);
      container.add(made);
      y += made.height + 10;
    };
    y = 14;
    line('The chamber', 15, '#ffffff', true);
    line('You feel all the worlds at the same time. It can stay like this in every fight, and the meter is then always full.', 12, STORY_LAVENDER_HEX);
    const choose = (stays: boolean) => () => {
      if (inPressGrace() || stays === permanent) return;
      changeProgress(registry, { permanent: stays });
      this.showChamber();
    };
    const choices = ([['The state stays', true], ['Only when I call it', false]] as const).map(([label, stays], i) => {
      const plate = this.addDialogueButtonAt(container, CANVAS_W / 2 + (i ? 130 : -130), y, label, choose(stays), 236);
      return plate.setBackgroundColor(stays === permanent ? PLATE_CHOSEN : PLATE_IDLE);
    });
    y += Math.max(...choices.map((c) => c.height)) + 16;
    const again = this.addDialogueButtonAt(container, CANVAS_W / 2 - 130, y, 'Meet her once more', () => {
      if (inPressGrace()) return;
      this.dialogueContainer = undefined;
      container.destroy(true);
      startLastFight(this);
    }, 236);
    const back = makePrimary(this.addDialogueButtonAt(container, CANVAS_W / 2 + 130, y, 'Back to the room', () => !inPressGrace() && this.closeDialogue(), 236));
    y += Math.max(again.height, back.height) + 14;
    container.addAt(addPanelFrame(this, CANVAS_W / 2, y / 2, W, y, MENU_BORDER), 0);
    container.setY(Math.max(12, CANVAS_H - 18 - y));
    armPressGrace();
  }

  // --- The doors ------------------------------------------------------------------

  private addDoors() {
    const px = Math.round(13 * Math.min(fontScale(this), 1.7));
    const doors = [{ label: 'Back to your own Lab', act: () => changeScene(this, 'Hub') }];
    if (this.isOpen()) doors.push({ label: progressOf(this.game.registry).finished ? 'The chamber' : 'Take your place', act: () => this.enterChamber() });
    const plates = doors.map(({ label, act }) => {
      const plate = this.add.text(0, 0, label, { fontSize: `${px}px`, color: ON_BUTTON, backgroundColor: PLATE_BUTTON, padding: { x: 20, y: 7 }, align: 'center' }).setInteractive({ useHandCursor: true });
      return forFinger(plate).on('pointerdown', () => this.pressed(act));
    });
    makePrimary(plates[plates.length - 1]);
    const gap = 14;
    const wide = plates.reduce((sum, p) => sum + p.width, gap * (plates.length - 1));
    const high = fingerHeight(plates[0].height);
    const top = CANVAS_H - 12 - high - 2 * 12;
    const frame = addPanelFrame(this, CANVAS_W / 2, top + (high + 24) / 2, wide + 36, high + 24, MENU_BORDER);
    this.children.moveBelow(frame as Phaser.GameObjects.GameObject, plates[0]);
    this.doors = [frame as Phaser.GameObjects.GameObject, ...plates];
    let x = CANVAS_W / 2 - wide / 2;
    for (const plate of plates) {
      plate.setPosition(Math.round(x), top + 12);
      x += plate.width + gap;
    }
  }
}
