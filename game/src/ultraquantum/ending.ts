import Phaser from 'phaser';
import { bakeLayers } from '../art/bake';
import { getBiome } from '../art/biomes';
import { makeCrystal, type DopantLook } from '../art/crystals';
import { ensureFxTextures, FX_TEX } from '../art/fxTextures';
import { guardianFigure } from '../art/guardians/figure';
import { music } from '../audio/music';
import { playAnswerSfx } from '../audio/sfx';
import { CANVAS_H, CANVAS_W } from '../config/screen';
import { findFormByName, findMaterialByName, getPlayerDopantLook, getPlayerMaterial, PLAYER_MATERIAL, WORLD_RIVALS } from '../data/materials';
import { storyScreensEnabled } from '../data/settings';
import type { Material } from '../data/types';
import { tr } from '../i18n';
import { addArenaLand, ARENA_HORIZON_Y, readyArena, somePlace } from '../scenes/battle/arenaLand';
import type { ArenaPlace } from '../scenes/battle/arenaLand';
import { addPainting, paintLandmarkAhead } from '../scenes/overworld/farLand';
import { sliceOf } from '../art/steps';
import { paintSky } from '../art/skyPainting';
import { changeScene } from '../ui/sceneChange';
import { KeyLight } from '../ui/keyLight';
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
import { installFullscreenKey } from '../ui/fullscreen';
import { dropMind, Mind, paintMind } from './mind';
import { Orbits, paintTenAhead } from './orbits';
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
// What the golems of Worlds 1 to 9 were made of, whole and in its own colour. Quartz
// is no wild crystal, and the golem of World 9 has another material on every road, so
// a crystal of that world stands for it. The Adapted was never a material.
const freed = () => [
  PLAYER_MATERIAL,
  { ...WORLD_RIVALS[2]!, color: 0xb8c4cc },
  ...['Bi₂Te₃', 'MnBi₂Te₄', 'YBCO', 'Iron', 'Herbertsmithite', 'α-Ruthenium Trichloride', 'Barium Titanate'].map((name) => findMaterialByName(name)!),
];
// The crystal that won the last fight. The player can have changed it since, when the
// game was closed before the end.
function winnerOf(registry: Phaser.Data.DataManager): { material: Material; dopant: DopantLook | undefined } {
  const { winner } = progressOf(registry);
  const material = winner && findFormByName(winner.crystal);
  if (!material) return { material: getPlayerMaterial(registry), dopant: getPlayerDopantLook(registry) };
  return { material, dopant: winner.dopant ? findMaterialByName(winner.dopant) : undefined };
}
const CENTRE = { x: CANVAS_W / 2, y: 176 };
const APART = 150;
const { ADD } = Phaser.BlendModes;
// Everything here takes its time.
const DAWN_MS = 2600;
const BETWEEN_MS = 1300;
const LETTER_MS = 95;
// How long everybody is seen in the first field before a panel comes, and after the last one.
const EVERYBODY_MS = 3600;
const HAND = 'italic';
const INK = '#4a3b78';
// The size of the ten in the first field.
const TEN_SIZE = 0.7;
const PAGE = { w: 470, h: 190, y: 246 };

export class Ending extends Phaser.Scene {
  private you!: Phaser.GameObjects.Container;
  private she!: Phaser.GameObjects.Container;
  private together!: Phaser.GameObjects.Image;
  // Where on World 1 the morning is.
  private place!: ArenaPlace;

  create() {
    music.play(ENDING_SCORE);
    ensureFxTextures(this);
    addLastArena(this);
    new KeyLight(this);
    installFullscreenKey(this);
    const { registry } = this.game;
    this.together = this.add.image(CENTRE.x, CENTRE.y, FX_TEX.glow).setDisplaySize(620, 330).setTint(LAST_COLOR).setBlendMode(ADD).setAlpha(0.7);
    this.tweens.add({ targets: this.together, alpha: 0.95, duration: 3400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    const { material, dopant } = winnerOf(registry);
    this.you = this.light(-1, makeCrystal(this, 58, material.color, material.variant, { seed: material.name, hybrid: material.hybridParents, dopant }));
    this.she = this.light(1, this.herLight());
    new Orbits(this, { x: CENTRE.x, y: CENTRE.y + 12 }, false, 1.45);
    this.whiteOut(1, 0, DAWN_MS);
    armPressGrace();
    if (!progressOf(registry).finished) this.paintAhead();
    this.events.once('shutdown', () => {
      dropGolemSheet(this.textures);
      dropMind(this.textures);
    });

    const [before, after] = ANSWER.paragraphs;
    this.time.delayedCall(DAWN_MS, () =>
      this.tell(ANSWER.title, before, 'Onward', () =>
        this.ask(() =>
          this.time.delayedCall(BETWEEN_MS * 1.6, () =>
            this.tell(ANSWER.title, after, 'Onward', () => {
              markTold(registry, ANSWER.id);
              if (progressOf(registry).finished) return changeScene(this, 'Overworld', { lab: true });
              this.whiteOut(0, 1, DAWN_MS, () => this.morning());
            })
          )
        )
      )
    );
  }

  // The first field, a little in every frame: its landmarks, each of which is a long step,
  // while the picture is still white, and its land, the golems and the ten once the panel
  // of the answer has come. The wings over it are there from the last fight (lastFight.ts), if
  // the player comes from it.
  private paintAhead() {
    const place = somePlace(1);
    // At the beginning of the road, where the land has not divided.
    this.place = { ...place, at: { x: place.source.walkable[0].length >> 1, y: place.entrance } };
    const landmarks = () => paintLandmarkAhead(this, 1, null, place.source.walkable.length) && this.events.off('update', landmarks);
    const golems = () => {
      if (!paintGolemSheet(this.textures, sliceOf(this)) || !paintMind(this.textures, sliceOf(this))) return;
      this.events.off('update', golems);
      paintTenAhead(this, TEN_SIZE);
    };
    this.events.on('update', landmarks);
    this.time.delayedCall(DAWN_MS + 500, () => {
      this.events.on('update', golems);
      readyArena(this, 1, this.place, LAST_COLOR, null, () => true);
    });
    this.events.once('shutdown', () => this.events.off('update', landmarks).off('update', golems));
  }

  // She has no body here and is no crystal: a white light in soft rings. They are
  // painted over the light round them, since what is added to white is not seen.
  private herLight() {
    const RINGS = 3;
    const rings = Array.from({ length: RINGS }, (_, i) => this.add.image(0, 0, FX_TEX.ring).setTint(i % 2 ? 0x5f78e8 : 0x8f62e6));
    const core = this.add.image(0, 0, FX_TEX.glow).setBlendMode(ADD);
    this.tweens.addCounter({
      from: 0,
      to: 1,
      duration: 5200,
      repeat: -1,
      onUpdate: (tween) => {
        const t = tween.getValue() ?? 0;
        rings.forEach((ring, i) => {
          const out = (t + i / RINGS) % 1;
          ring.setDisplaySize(60 + 150 * out, 60 + 150 * out).setAlpha(0.75 * Math.sin(Math.PI * out));
        });
        const wide = 118 + 8 * Math.sin(2 * Math.PI * t);
        core.setDisplaySize(wide, wide);
      },
    });
    return this.add.container(0, 0, [...rings, core]);
  }

  private light(side: number, body: Phaser.GameObjects.Container) {
    const glow = this.add.image(0, 0, FX_TEX.glow).setDisplaySize(230, 230).setBlendMode(ADD).setTint(side < 0 ? 0xffffff : LAST_COLOR).setAlpha(0.6);
    const holder = this.add.container(CENTRE.x + side * APART, CENTRE.y, [glow, body]);
    this.tweens.add({ targets: body, y: -7, duration: 2300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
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
    this.time.delayedCall(DAWN_MS + EVERYBODY_MS, () =>
      this.tell(FIRST_FIELD.title, first, 'Open the page', () =>
        this.write(() =>
          this.tell(FIRST_FIELD.title, last, 'Go', () => {
            const { registry } = this.game;
            markTold(registry, FIRST_FIELD.id);
            openWholeRoad(registry);
            this.time.delayedCall(EVERYBODY_MS, () => this.whiteOut(0, 1, DAWN_MS * 0.7, () => changeScene(this, 'Overworld', { world: 1, regenerate: true })));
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
    addArenaLand(this, 1, this.place, LAST_COLOR, 2620);
    const land = bakeLayers(this, 'ending-field', this.children.list.slice(from), { x: 0, y: 0, w: CANVAS_W, h: CANVAS_H });
    land.once('destroy', () => this.textures.exists('ending-field') && this.textures.remove('ending-field'));

    const stand = (o: Phaser.GameObjects.Components.Transform, sway: number, i: number) =>
      this.tweens.add({ targets: o, y: o.y - sway, duration: 1700 + 130 * ((i * 7) % 5), delay: 90 * i, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    // The wings over all of them, in the light of the morning.
    new Mind(this, CANVAS_W / 2, 112, 0.72, true);
    // The golems, each with the material it was made of before it, and then the ten.
    while (!paintGolemSheet(this.textures));
    freed().forEach((material, i) => {
      const u = (i - 4) / 4;
      const [x, y] = [CANVAS_W / 2 + u * 384, 164 + 26 * u * u];
      this.add.ellipse(x, y + 25, 48, 10, 0x1d2a16, 0.3);
      stand(this.add.image(x, y, SHEET, bodyFrame(i + 1)).setOrigin(GOLEM_ORIGIN.x, GOLEM_ORIGIN.y).setScale(70 / GOLEM_H), 2, i);
      const [near, low] = [CANVAS_W / 2 + u * 340, 211 + 30 * u * u];
      this.add.ellipse(near, low + 23, 26, 6, 0x1d2a16, 0.3);
      stand(makeCrystal(this, 17, material.color, material.variant, { seed: material.name, rim: biome.rim }).setPosition(near, low), 3, i + 2);
    });
    for (const world of TEN) {
      const u = (world - 5.5) / 4.5;
      // The row has room in the middle, so that nobody stands behind the crystal there.
      const x = CANVAS_W / 2 + Math.sign(u) * (68 + 341 * (Math.abs(u) - 1 / 9));
      const guardian = guardianFigure(this, guardianOf(world).avatar, TEN_SIZE).setPosition(x, 262 + 26 * u * u);
      stand(guardian, 6, world);
    }
    // In the middle of the ten stands the crystal that won, in the light of the wings.
    const { material, dopant } = winnerOf(this.game.registry);
    const [x, foot, size] = [CANVAS_W / 2, 342, 38];
    this.add.image(x, foot - size, FX_TEX.glow).setDisplaySize(5 * size, 5 * size).setTint(LAST_COLOR).setBlendMode(ADD).setAlpha(0.8);
    this.add.ellipse(x, foot, size * 1.5, 11, 0x1d2a16, 0.35);
    stand(makeCrystal(this, size, material.color, material.variant, { seed: material.name, hybrid: material.hybridParents, dopant, rim: biome.rim }).setPosition(x, foot - size).setName(material.name), 5, 0);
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
