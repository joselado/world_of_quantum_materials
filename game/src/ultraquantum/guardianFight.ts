import Phaser from 'phaser';
import { say, tr } from '../i18n';
import { addGuardianLight } from '../art/guardianLight';
import { FX_TEX, ensureFxTextures } from '../art/fxTextures';
import { MOVES, MOVE_LEVEL_NAMES, canHost, getPlayerMaterial, moveShapeName, quasiparticleLabel } from '../data/materials';
import { builtInPassiveIds, passiveName } from '../data/passives';
import { ULTIMATE_QUESTIONS, WORLD_QUESTIONS, type MaterialQuestion } from '../data/quiz';
import type { Material, MoveClass } from '../data/types';
import { hasMath } from '../ui/mathtext';
import { notePx } from '../ui/touch';
import { guardianOf, makeAiGuardian, nodesOf, showPart } from './aiGuardian';
import type { BattleHost } from './battle';
import type { Foe, FoeAction } from './foe';
import { GuardianPlan, givenBack, slotLife, slotsAt, type Blow, type Change, type Place } from './guardianPlan';
import { difficultyOf } from './progress';
import type { QuantumEpoch } from './rules';
import { drawSlotBar, type SlotBar } from './slotBar';
import { SHAFT, ensureShaft } from './shaft';
import { playGiftSfx } from './sound';
import { lightOf } from './whirl';

// The fight with an AI guardian, on the road and in the last Lab. Its life has
// parts. When a hit empties one, whatever the hit had left over is lost, and the
// guardian asks a question of its own session. A right answer takes the part away,
// a wrong one gives it back, whole or a share of it, and in the last Lab above
// B.Sc. all of them. What it throws is decided in guardianPlan.ts.
//
// The figure is a network in as many parts as the life, so what is gone is dark on
// the body too. At the end nothing breaks: the light of the network rises and goes
// over to the player.

const SCALE = 2.15;
const AT = { x: 678, y: 176 };
const EXTENT = { headRise: 38 * SCALE, footDrop: 32 * SCALE };
// How long the last hit is seen before the question comes, and the line after the
// answer before the round goes on.
const BEFORE_QUESTION_MS = 800;
const AFTER_ANSWER_MS = 1700;
// The answer of a question that was missed is told when it is short enough for the
// line of the log.
const ANSWER_FITS = 80;

export class GuardianFight implements Foe {
  readonly name: string;
  readonly life: number;
  readonly at = AT;
  readonly extent = EXTENT;
  readonly slots: number;
  // How many parts are gone.
  slot = 0;
  private readonly each: number;
  // What a wrong answer gives back.
  private readonly back: number | 'all';
  private readonly plan: GuardianPlan;
  private readonly questions: MaterialQuestion[];
  private asked: MaterialQuestion[] = [];
  private bar?: SlotBar;
  private body!: Phaser.GameObjects.Container;
  private light!: Phaser.GameObjects.Container;
  private host!: BattleHost;
  private lastHit: MoveClass | null = null;

  constructor(
    private readonly registry: Phaser.Data.DataManager,
    readonly world: number,
    epoch: QuantumEpoch,
    readonly place: Place
  ) {
    this.name = say('AI {guardian}', { guardian: guardianOf(world).shortName });
    this.plan = new GuardianPlan(world, epoch, place, getPlayerMaterial(registry).type, difficultyOf(registry));
    this.slots = slotsAt(place);
    this.each = slotLife(world, epoch, place, difficultyOf(registry));
    this.back = givenBack(place, difficultyOf(registry));
    this.life = this.slots * this.each;
    this.questions = WORLD_QUESTIONS[world] ?? ULTIMATE_QUESTIONS;
  }

  get crystal(): Material {
    return this.plan.crystal;
  }

  passives(): Set<string> {
    return new Set([...builtInPassiveIds(this.plan.crystal), ...this.plan.passives]);
  }

  // No hit reaches past the end of the part that stands.
  floor(): number {
    return (this.slots - 1 - this.slot) * this.each;
  }

  // --- On the field -----------------------------------------------------------

  figure(scene: Phaser.Scene, arena: <T extends Phaser.GameObjects.GameObject>(o: T) => T): Phaser.GameObjects.Container {
    this.light = arena(addGuardianLight(scene, Phaser.Display.Color.HexStringToColor(guardianOf(this.world).labelColor).color)).setPosition(AT.x, AT.y + EXTENT.footDrop);
    this.body = makeAiGuardian(scene, this.world, SCALE, this.slots);
    // The anchor moves and is squashed by a hit, and the body keeps its own sway.
    return scene.add.container(0, 0, [this.body]);
  }
  plate(scene: Phaser.Scene, fontScale: number): SlotBar {
    this.bar = drawSlotBar(scene, {
      name: this.name,
      crystal: tr(this.crystal.name),
      next: this.nextLine(),
      passives: [...this.passives()].map((id) => tr(passiveName(id) ?? '')).join(' · '),
      slots: this.slots,
      namePx: Math.round(15 * Math.min(fontScale, 1.35)),
      notePx: notePx(scene, 11, 1.25),
      nextPx: notePx(scene, 13, 1.3),
    });
    return this.bar;
  }

  opening(): string {
    return say(this.place === 'road' ? '{name} stands on the road as {crystal}.' : '{name} remembers {crystal}, and the light around it rises.', { name: this.name, crystal: this.crystal.name });
  }

  // Once the fight stands.
  begin(host: BattleHost) {
    this.host = host;
    ensureFxTextures(host.scene);
    ensureShaft(host.scene.textures);
    const change = this.tellChange(this.plan.begin(0, null));
    if (change) host.addToLog(change);
  }

  // --- Its swings -------------------------------------------------------------

  action(): FoeAction {
    const { blow, gathers } = this.plan.take();
    this.bar?.say(this.nextLine());
    const action: FoeAction = {
      moveId: blow.moveId,
      carrying: blow.carrying,
      name: this.moveName(blow),
      level: blow.level,
      power: blow.power,
      ultraquantum: blow.ultraquantum,
      bonusMultiplier: blow.bonus,
    };
    if (gathers) action.waits = say('{name} gathers light for {move}. It comes with its next turn, unless you take this part of its life first.', { name: this.name, move: this.fullName(blow) });
    return action;
  }

  private moveName(blow: Blow): string {
    const move = tr(MOVES[blow.moveId].class === blow.carrying ? MOVES[blow.moveId].name : `${quasiparticleLabel(blow.carrying)} ${moveShapeName(blow.moveId)}`);
    return blow.level ? say('{level} {move}', { level: MOVE_LEVEL_NAMES[blow.level], move }) : move;
  }
  private fullName(blow: Blow): string {
    return blow.ultraquantum ? say('UQ {move}', { move: this.moveName(blow) }) : this.moveName(blow);
  }

  // What stands under the bar: the attack of its next turn, marked like in the move
  // menu when the crystal of the player cannot host it.
  private nextLine(): string {
    const { blow, gathers } = this.plan.next;
    const move = `${canHost(getPlayerMaterial(this.registry).type, blow.carrying) ? '' : '!! '}${this.fullName(blow)}`;
    if (gathers) return say('Next it gathers light for {move}', { move });
    if (this.world === 10 && MOVES[blow.moveId].power >= 100) return say('The light is ready, next comes {move}', { move });
    const { origin } = blow;
    if (origin?.world) return say('Next from World {n}, {move}', { n: origin.world, move });
    if (origin?.crystal) return say(this.world === 6 ? 'Next from its impurity {crystal}, {move}' : 'Next from its half of {crystal}, {move}', { crystal: origin.crystal, move });
    if (this.world === 4) return say('Step {n} of 3, {move}', { n: this.plan.step, move });
    return say('Next, {move}', { move });
  }

  private tellChange({ crystal, cloud, passive, scattered }: Change): string {
    const { host, name } = this;
    let told = '';
    if (crystal) {
      host.become(crystal);
      told += ` ${say('It turns another side to the light, and now it is {crystal}.', { crystal: crystal.name })}`;
    }
    if (cloud) told += host.raiseCloud(cloud, this.place === 'lab');
    if (passive) told += ` ${say('{name} has {passive} now.', { name, passive: passiveName(passive)! })}`;
    if (scattered) told += ` ${say('The light that it was gathering is gone with it.')}`;
    if (crystal || passive) host.newPlate();
    else this.bar?.say(this.nextLine());
    return told;
  }

  // --- The parts --------------------------------------------------------------

  afterHit(life: number, carried: MoveClass | null, goOn: () => void, won: () => void): boolean {
    this.lastHit = carried ?? this.lastHit;
    if (life > this.floor()) return false;
    const { host } = this;
    host.wait(BEFORE_QUESTION_MS, () => {
      const question = this.nextQuestion();
      host.askQuestion(say('{name} asks', { name: this.name }), question, (right) => (right ? this.letGo(goOn, won) : this.takeBack(question, goOn)));
    });
    return true;
  }

  // None comes twice in one fight, as long as there are others.
  private nextQuestion(): MaterialQuestion {
    let left = this.questions.filter((q) => !this.asked.includes(q));
    if (!left.length) {
      const last = this.asked[this.asked.length - 1];
      this.asked = [];
      left = this.questions.filter((q) => q !== last);
    }
    const question = Phaser.Utils.Array.GetRandom(left);
    this.asked.push(question);
    return question;
  }

  private letGo(goOn: () => void, won: () => void) {
    const { host, name } = this;
    const { scene } = host;
    showPart(scene, this.body, this.slot, false);
    this.slot += 1;
    const left = this.slots - this.slot;
    if (!left) {
      host.log(say('Right! {name} lets go, and its light is yours now.', { name }));
      this.give(won);
      return;
    }
    this.flare(0xffffff);
    const told = left === 1 ? say('Right! One part of {name} is left.', { name }) : say('Right! {n} parts of {name} are left.', { n: left, name });
    host.log(told + this.tellChange(this.plan.begin(this.slot, this.lastHit)));
    host.wait(AFTER_ANSWER_MS, goOn);
  }

  private takeBack(question: MaterialQuestion, goOn: () => void) {
    const { host, name } = this;
    const answer = !hasMath(question.correct) && question.correct.length <= ANSWER_FITS ? say('The answer was this. {answer}.', { answer: tr(question.correct).replace(/\.$/, '') }) : '';
    let told: string;
    if (this.back === 'all') {
      told = say('Not this time. {name} gets all of its life back.', { name });
      for (let part = 0; part < this.slot; part++) showPart(host.scene, this.body, part, true);
      this.slot = 0;
      told += this.tellChange(this.plan.begin(0, this.lastHit));
      host.setFoeLife(this.life);
    } else {
      told = this.back < 1 ? say('Not this time. {name} gets a little of this part of its life back.', { name }) : say('Not this time. {name} gets this part of its life back.', { name });
      host.setFoeLife(this.floor() + Math.round(this.back * this.each));
    }
    host.log(told);
    host.wait(AFTER_ANSWER_MS, () => {
      if (!answer) return goOn();
      host.log(answer);
      host.wait(AFTER_ANSWER_MS, goOn);
    });
  }

  // A ring of light from the middle of the network.
  private flare(tint: number) {
    const { scene, arena } = this.host;
    const ring = arena(scene.add.image(AT.x, AT.y, FX_TEX.ring).setDisplaySize(40, 40).setTint(tint).setBlendMode(Phaser.BlendModes.ADD).setDepth(61));
    scene.tweens.add({ targets: ring, displayWidth: 330, displayHeight: 330, alpha: { from: 0.8, to: 0 }, duration: 700, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
  }

  // The end of a fight that was won. The links let go, the nodes rise as light, and
  // they come over to the crystal of the player and stay there.
  private give(done: () => void) {
    const { scene, arena, player } = this.host;
    this.bar?.say('');
    playGiftSfx();
    const tint = lightOf(Phaser.Display.Color.HexStringToColor(guardianOf(this.world).labelColor).color);
    scene.tweens.add({ targets: [this.body, this.light], alpha: 0, duration: 1100, ease: 'Sine.easeInOut' });
    const shaft = arena(scene.add.image(AT.x, AT.y + EXTENT.footDrop, SHAFT).setOrigin(0.5, 1).setDisplaySize(230, 480).setTint(tint).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(60));
    scene.tweens.add({ targets: shaft, alpha: { from: 0, to: 0.7 }, duration: 600, hold: 300, yoyo: true, ease: 'Sine.easeInOut', onComplete: () => shaft.destroy() });
    const nodes = nodesOf(scene, this.world).filter((_, i) => i % 4 === 0);
    const to = player.crystal;
    nodes.forEach((p, i) => {
      const from = { x: AT.x + SCALE * p.x, y: AT.y + SCALE * p.y };
      const orb = arena(scene.add.image(from.x, from.y, FX_TEX.glow).setDisplaySize(26, 26).setTint(i % 3 ? tint : 0xffffff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(61));
      // Up first, and then over in one arc.
      const top = { x: from.x * 0.75 + to.x * 0.25, y: from.y - 95 };
      const way = new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(from.x, from.y), new Phaser.Math.Vector2(top.x, top.y), new Phaser.Math.Vector2(to.x, to.y));
      const at = { u: 0 };
      scene.tweens.add({ targets: orb, alpha: 0.95, duration: 380, delay: 25 * i });
      scene.tweens.add({
        targets: at,
        u: 1,
        delay: 260 + 45 * i,
        duration: 1250,
        ease: 'Sine.easeInOut',
        onUpdate: () => {
          const point = way.getPoint(at.u);
          orb.setPosition(point.x, point.y);
        },
        onComplete: () => orb.destroy(),
      });
    });
    const arrives = 260 + 1250;
    const all = arrives + 45 * nodes.length;
    const glow = arena(scene.add.image(to.x, to.y, FX_TEX.glow).setDisplaySize(90, 90).setTint(tint).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(61));
    scene.tweens.add({ targets: glow, alpha: 0.75, displayWidth: 260, displayHeight: 260, delay: arrives - 150, duration: all - arrives + 150, ease: 'Sine.easeOut' });
    scene.tweens.add({ targets: glow, alpha: 0, delay: all + 100, duration: 600, ease: 'Sine.easeIn', onComplete: () => glow.destroy() });
    this.host.wait(all + 750, done);
  }

  lastLine(won: boolean): string {
    const { name } = this;
    if (won) return this.place === 'road' ? say('What {name} knew is with you, and the road is open.', { name }) : say('{name} is quiet, and its piece of the first night is yours to keep.', { name });
    return say('{name} is still there, and it will be glad to see you again.', { name });
  }
}
