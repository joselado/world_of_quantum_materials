import Phaser from 'phaser';
import { bakeLayers } from '../art/bake';
import { getBiome } from '../art/biomes';
import { makeCrystal } from '../art/crystals';
import { ensureFxTextures, FX_TEX } from '../art/fxTextures';
import { guardianFigure } from '../art/guardians/figure';
import { music } from '../audio/music';
import { playAnswerSfx } from '../audio/sfx';
import { CANVAS_H, CANVAS_W } from '../config/screen';
import { getPlayerDopantLook, getPlayerMaterial } from '../data/materials';
import { storyScreensEnabled } from '../data/settings';
import { tr } from '../i18n';
import { addArenaLand, ARENA_HORIZON_Y, somePlace } from '../scenes/battle/arenaLand';
import { addPainting } from '../scenes/overworld/farLand';
import { paintSky } from '../art/skyPainting';
import { changeScene } from '../ui/sceneChange';
import { armPressGrace, inPressGrace } from '../ui/pressGrace';
import { fontScale } from '../ui/text';
import { MENU_BORDER, ON_BUTTON, PLATE_BUTTON, PLATE_CHOSEN } from '../ui/theme';
import { forFinger } from '../ui/touch';
import { addPanelFrame } from '../ui/waveFrame';
import { guardianOf } from './aiGuardian';
import { showChapter } from './chapterPanel';
import { GOLEM_H, GOLEM_ORIGIN, SHEET, bodyFrame, dropGolemSheet, paintGolemSheet } from './golemSheet';
import { addLastArena } from './lastArena';
import { LAST_COLOR } from './lastFight';
import { LAST_LAB_KEY } from './lastLab';
import { installFullscreenKey } from '../ui/fullscreen';
import { Orbits } from './orbits';
import { progressOf } from './progress';
import { openWholeRoad } from './road';
import { ENDING_SCORE } from './scores';
import { playLitSfx } from './sound';
import { ANSWER, FIRST_FIELD, FIRST_SENTENCE, markTold } from './story';

// After the last fight. The two lights are alone in the quiet arena while the
// answer is told, and the last ordering question stands in the middle of it: its
// three options are right in every order. Then it is morning in the first field,
// where everybody is, and the player writes the first sentence into the empty
// page. After it the player stands in World 1. Once the ending has been seen, it
// stops after the answer and goes back to the last Lab.

const TEN = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const CENTRE = { x: CANVAS_W / 2, y: 176 };
const APART = 150;
const { ADD } = Phaser.BlendModes;
// Everything here takes its time.
const DAWN_MS = 2600;
const BETWEEN_MS = 1300;
const LETTER_MS = 95;
const HAND = 'italic';
const INK = '#4a3b78';
const PAGE = { w: 470, h: 190, y: 246 };

export class Ending extends Phaser.Scene {
  private you!: Phaser.GameObjects.Container;
  private she!: Phaser.GameObjects.Container;
  private together!: Phaser.GameObjects.Image;

  create() {
    music.play(ENDING_SCORE);
    ensureFxTextures(this);
    addLastArena(this);
    installFullscreenKey(this);
    const { registry } = this.game;
    this.together = this.add.image(CENTRE.x, CENTRE.y, FX_TEX.glow).setDisplaySize(620, 330).setTint(LAST_COLOR).setBlendMode(ADD).setAlpha(0.7);
    this.tweens.add({ targets: this.together, alpha: 0.95, duration: 3400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const material = getPlayerMaterial(registry);
    const look = { seed: material.name, hybrid: material.hybridParents };
    this.you = this.light(-1, makeCrystal(this, 58, material.color, material.variant, { ...look, dopant: getPlayerDopantLook(registry) }));
    // The same crystal, out of her light.
    this.she = this.light(1, makeCrystal(this, 58, LAST_COLOR, material.variant, look).setScale(-1, 1));
    new Orbits(this, { x: CENTRE.x, y: CENTRE.y + 12 }, false, 1.45);
    this.whiteOut(1, 0, DAWN_MS);
    armPressGrace();
    if (!progressOf(registry).finished) this.paintAhead();

    const [before, after] = ANSWER.paragraphs;
    this.time.delayedCall(DAWN_MS, () =>
      this.tell(ANSWER.title, before, 'Onward', () =>
        this.ask(() =>
          this.time.delayedCall(BETWEEN_MS * 1.6, () =>
            this.tell(ANSWER.title, after, 'Onward', () => {
              markTold(registry, ANSWER.id);
              if (progressOf(registry).finished) return changeScene(this, LAST_LAB_KEY);
              this.whiteOut(0, 1, DAWN_MS, () => this.morning());
            })
          )
        )
      )
    );
  }

  // The golems of the first field, which are most of what it takes to make it.
  private paintAhead() {
    const paint = () => paintGolemSheet(this.textures) && this.events.off('update', paint);
    // After the panel of the answer has come.
    this.time.delayedCall(DAWN_MS + 500, () => this.events.on('update', paint));
    this.events.once('shutdown', () => {
      this.events.off('update', paint);
      dropGolemSheet(this.textures);
    });
  }

  private light(side: number, crystal: Phaser.GameObjects.Container) {
    const glow = this.add.image(0, 0, FX_TEX.glow).setDisplaySize(230, 230).setBlendMode(ADD).setTint(side < 0 ? 0xffffff : LAST_COLOR).setAlpha(0.6);
    const holder = this.add.container(CENTRE.x + side * APART, CENTRE.y, [glow, crystal]);
    this.tweens.add({ targets: crystal, y: -7, duration: 2300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    return holder;
  }

  // A white sheet over the picture, but under what is told.
  private whiteOut(from: number, to: number, ms: number, then = () => {}) {
    const sheet = this.add.rectangle(0, 0, CANVAS_W, CANVAS_H, 0xf8f4ff, 1).setOrigin(0, 0).setDepth(90).setAlpha(from);
    this.tweens.add({
      targets: sheet,
      alpha: to,
      duration: ms,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        then();
        if (!to) sheet.destroy();
        else this.time.delayedCall(60, () => sheet.destroy());
      },
    });
  }

  private tell(title: string, text: string, last: string, onDone: () => void) {
    if (!storyScreensEnabled(this.game.registry)) return onDone();
    showChapter(this, { title, paragraphs: [text] }, onDone, { low: true, last });
  }

  // "What are you?", and there is no wrong order.
  private ask(onDone: () => void) {
    const scale = fontScale(this);
    const panel = this.add.container(0, 0).setDepth(100);
    const title = this.add.text(CENTRE.x, 16, 'What are you?', { fontSize: `${Math.round(17 * Math.min(scale, 1.6))}px`, fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5, 0);
    const hint = this.add.text(CENTRE.x, title.height + 22, 'Press the three in the right order.', { fontSize: `${Math.round(11 * Math.min(scale, 1.6))}px`, color: '#d9d0ff' }).setOrigin(0.5, 0);
    const top = hint.y + hint.height + 14;
    const picked: number[] = [];
    const [wide, gap] = [210, 18];
    const plates = ['you', 'me', 'all of us'].map((label, i) => {
      const plate = forFinger(
        this.add
          .text(CENTRE.x + (i - 1) * (wide + gap), top, label, { fontSize: `${Math.round(15 * Math.min(scale, 1.6))}px`, color: ON_BUTTON, backgroundColor: PLATE_BUTTON, align: 'center', padding: { x: 10, y: 9 }, fixedWidth: wide })
          .setOrigin(0.5, 0)
          .setInteractive({ useHandCursor: true })
      );
      plate.on('pointerdown', () => {
        if (inPressGrace() || picked.includes(i)) return;
        picked.push(i);
        plate.setBackgroundColor(PLATE_CHOSEN);
        playLitSfx(1 + 2 * picked.length);
        if (picked.length === 3) this.time.delayedCall(450, () => this.allRight(panel, plates, onDone));
      });
      return plate;
    });
    const height = top + Math.max(...plates.map((p) => p.height)) + 20;
    panel.add([addPanelFrame(this, CENTRE.x, height / 2, 3 * wide + 2 * gap + 60, height, MENU_BORDER) as Phaser.GameObjects.GameObject, title, hint, ...plates]);
    panel.setY(CANVAS_H - 26 - height);
    panel.setAlpha(0);
    this.tweens.add({ targets: panel, alpha: 1, duration: 700, ease: 'Sine.easeOut' });
    armPressGrace();
  }

  // The three light up together, and the two lights become one.
  private allRight(panel: Phaser.GameObjects.Container, plates: Phaser.GameObjects.Text[], onDone: () => void) {
    playAnswerSfx(true);
    for (const plate of plates) {
      this.tweens.add({ targets: plate, scale: 1.06, duration: 700, yoyo: true, hold: 500, ease: 'Sine.easeInOut' });
      const glow = this.add.image(plate.x, plate.y + plate.height / 2, FX_TEX.glow).setDisplaySize(330, 150).setBlendMode(ADD).setAlpha(0);
      // Behind the plates, so that their words stay.
      panel.addAt(glow, 1);
      this.tweens.add({ targets: glow, alpha: 0.9, duration: 700, yoyo: true, hold: 500, ease: 'Sine.easeInOut' });
    }
    this.tweens.add({ targets: [this.you, this.she], x: CENTRE.x, duration: 2600, ease: 'Sine.easeInOut' });
    this.tweens.add({ targets: this.she, alpha: 0, delay: 1500, duration: 1100, ease: 'Sine.easeInOut' });
    this.tweens.add({ targets: this.together, displayWidth: 900, displayHeight: 620, duration: 2600, ease: 'Sine.easeInOut' });
    this.time.delayedCall(2300, () => {
      for (let i = 0; i < 3; i++) {
        const ring = this.add.image(CENTRE.x, CENTRE.y, FX_TEX.ring).setBlendMode(ADD).setTint(i % 2 ? 0x9fb8ff : 0xffffff).setAlpha(0);
        this.tweens.add({ targets: ring, displayWidth: { from: 60, to: 1500 }, displayHeight: { from: 60, to: 1500 }, alpha: { from: 0.9, to: 0 }, delay: i * 350, duration: 2400, ease: 'Sine.easeOut', onComplete: () => ring.destroy() });
      }
    });
    this.tweens.add({ targets: panel, alpha: 0, delay: 1900, duration: 700, ease: 'Sine.easeIn', onComplete: () => panel.destroy(true) });
    this.time.delayedCall(2700, onDone);
  }

  // --- The first field ------------------------------------------------------------

  private morning() {
    const veil = this.children.list.filter((o) => (o as Phaser.GameObjects.Image).depth === 90);
    const old = this.children.list.filter((o) => !veil.includes(o));
    for (const o of old) {
      this.tweens.killTweensOf(o);
      if (o instanceof Phaser.GameObjects.Container) this.tweens.killTweensOf(o.getAll());
    }
    old.forEach((o) => o.destroy(true));
    this.field();
    this.whiteOut(1, 0, DAWN_MS);
    const [first, , last] = FIRST_FIELD.paragraphs;
    this.time.delayedCall(DAWN_MS + BETWEEN_MS, () =>
      this.tell(FIRST_FIELD.title, first, 'Open the page', () =>
        this.write(() =>
          this.tell(FIRST_FIELD.title, last, 'Go', () => {
            const { registry } = this.game;
            markTold(registry, FIRST_FIELD.id);
            openWholeRoad(registry);
            this.whiteOut(0, 1, DAWN_MS * 0.7, () => changeScene(this, 'Overworld', { world: 1, regenerate: true }));
          })
        )
      )
    );
  }

  // World 1 in the morning, with everybody in it.
  private field() {
    const biome = getBiome(1);
    const from = this.children.length;
    const sky = addPainting(this, 'ending-sky', CANVAS_W, ARENA_HORIZON_Y + 14, (ctx) => paintSky(ctx, { world: 1, biome, x0: 0, x1: CANVAS_W, horizonY: ARENA_HORIZON_Y, sunX: 0.5, top: 0 }));
    sky.setPosition(0, 0);
    // At the beginning of the road, where the land has not divided.
    const place = somePlace(1);
    addArenaLand(this, 1, { ...place, at: { x: place.source.walkable[0].length >> 1, y: place.entrance } }, LAST_COLOR, TEN, 2620);
    const land = bakeLayers(this, 'ending-field', this.children.list.slice(from), { x: 0, y: 0, w: CANVAS_W, h: CANVAS_H });
    land.once('destroy', () => this.textures.exists('ending-field') && this.textures.remove('ending-field'));

    while (!paintGolemSheet(this.textures));
    const stand = (o: Phaser.GameObjects.Components.Transform, sway: number, i: number) =>
      this.tweens.add({ targets: o, y: o.y - sway, duration: 1700 + 130 * ((i * 7) % 5), delay: 90 * i, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    // The golems behind, in a wide bow, and the ten before them.
    for (const world of TEN) {
      const u = (world - 5.5) / 4.5;
      const golem = this.add.image(CANVAS_W / 2 + u * 372, 176 + 34 * u * u, SHEET, bodyFrame(world)).setOrigin(GOLEM_ORIGIN.x, GOLEM_ORIGIN.y).setScale(92 / GOLEM_H);
      this.children.moveBelow(this.add.ellipse(golem.x, golem.y + 32, 62, 13, 0x1d2a16, 0.3), golem);
      stand(golem, 2, world);
    }
    for (const world of TEN) {
      const u = (world - 5.5) / 4.5;
      const guardian = guardianFigure(this, guardianOf(world).avatar, 0.78).setPosition(CANVAS_W / 2 + u * 330, 236 + 42 * u * u);
      stand(guardian, 6, world);
    }
    const { registry } = this.game;
    const mine = getPlayerMaterial(registry);
    // The player, and the surveyor, who is an earlier walk of the same one.
    const crystals = [
      { material: mine, x: CANVAS_W / 2 - 46, size: 40, dopant: getPlayerDopantLook(registry) },
      { material: mine, x: CANVAS_W / 2 + 48, size: 26, dopant: undefined },
    ];
    crystals.forEach(({ material, x, size, dopant }, i) => {
      this.add.ellipse(x, 292, size * 1.5, 11, 0x1d2a16, 0.35);
      const crystal = makeCrystal(this, size, material.color, material.variant, { seed: material.name, hybrid: material.hybridParents, dopant, rim: biome.rim }).setPosition(x, 292 - size);
      stand(crystal, 5, 3 * i);
    });
  }

  // The empty page, and the first sentence letter after letter.
  private write(onDone: () => void) {
    const page = this.add.container(CENTRE.x, PAGE.y).setDepth(100).setAlpha(0);
    page.add(
      addPainting(this, 'ending-page', PAGE.w + 60, PAGE.h + 60, (ctx) => {
        ctx.translate(30, 26);
        ctx.shadowColor = 'rgba(30,24,60,0.55)';
        ctx.shadowBlur = 26;
        ctx.shadowOffsetY = 8;
        const paper = ctx.createLinearGradient(0, 0, PAGE.w, PAGE.h);
        paper.addColorStop(0, '#fffdf4');
        paper.addColorStop(1, '#f1e9d8');
        ctx.fillStyle = paper;
        ctx.beginPath();
        ctx.roundRect(0, 0, PAGE.w, PAGE.h, 7);
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = 'rgba(120,120,190,0.28)';
        ctx.lineWidth = 1;
        for (let y = 38; y < PAGE.h - 12; y += 30) {
          ctx.beginPath();
          ctx.moveTo(20, y);
          ctx.lineTo(PAGE.w - 20, y);
          ctx.stroke();
        }
        // The fold beside the page before it.
        const fold = ctx.createLinearGradient(0, 0, 26, 0);
        fold.addColorStop(0, 'rgba(80,66,110,0.3)');
        fold.addColorStop(1, 'rgba(80,66,110,0)');
        ctx.fillStyle = fold;
        ctx.fillRect(0, 0, 26, PAGE.h);
      }).setPosition(-PAGE.w / 2 - 30, -PAGE.h / 2 - 26)
    );
    const sentence = tr(FIRST_SENTENCE);
    const line = this.add.text(0, -PAGE.h / 2 + 38, sentence, { fontSize: '26px', fontStyle: HAND, color: INK }).setOrigin(0, 1);
    while (line.width > PAGE.w - 56) line.setFontSize(parseFloat(String(line.style.fontSize)) - 1);
    line.setPosition(-line.width / 2, -PAGE.h / 2 + 72).setText('');
    page.add(line);
    this.tweens.add({ targets: page, alpha: 1, duration: 900, ease: 'Sine.easeOut' });

    // One press writes it, and a second one is not needed.
    const px = Math.round(14 * Math.min(fontScale(this), 1.6));
    const pen = forFinger(
      this.add
        .text(0, PAGE.h / 2 - 16, 'Write', { fontSize: `${px}px`, color: ON_BUTTON, backgroundColor: PLATE_BUTTON, padding: { x: 34, y: 7 } })
        .setOrigin(0.5, 1)
        .setInteractive({ useHandCursor: true })
    );
    page.add(pen);
    pen.on('pointerdown', () => {
      if (inPressGrace()) return;
      pen.destroy();
      let n = 0;
      this.time.addEvent({
        delay: LETTER_MS,
        repeat: sentence.length - 1,
        callback: () => {
          n += 1;
          line.setText(sentence.slice(0, n));
          if (n < sentence.length) return;
          this.time.delayedCall(BETWEEN_MS * 1.6, () =>
            this.tweens.add({ targets: page, alpha: 0, duration: 800, ease: 'Sine.easeIn', onComplete: () => (page.destroy(true), onDone()) })
          );
        },
      });
    });
    armPressGrace();
  }
}
