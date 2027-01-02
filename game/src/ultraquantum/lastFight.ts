import Phaser from 'phaser';
import { MOVES, ORDINARY_MOVE_IDS, WORLD_RIVALS, canHost, compatibleMoves, getPlayerMaterial, moveShapeName, quasiparticleLabel } from '../data/materials';
import { DEFAULT_DIFFICULTY_TIER, type DifficultyTier } from '../data/settings';
import { persistFromRegistry } from '../data/save';
import type { Material, MaterialType, MoveClass } from '../data/types';
import { say, tr } from '../i18n';
import { paintBossAhead } from '../art/boss';
import { music } from '../audio/music';
import { FIELD_H, FIELD_W } from '../scenes/battle/hud';
import { changeScene } from '../ui/sceneChange';
import { guardianOf } from './aiGuardian';
import type { BattleHost } from './battle';
import { setRestCamera } from './camera';
import { tellChapters } from './chapterPanel';
import { LAST_ARENA, addLastArena, leaveLastArena } from './lastArena';
import type { FoeAction } from './foe';
import { LastPlan } from './lastPlan';
import { Mind, dropMind, paintMind } from './mind';
import { Thought, dropThought, gather, paintThought, type Remains } from './thought';
import { AMONG_THE_TEN } from './meter';
import { Orbits, paintOrbitsAhead } from './orbits';
import { showOrderingQuestion } from './orderingPanel';
import { ORDERING_QUESTIONS, type OrderingQuestion } from './orderingQuestions';
import { LAST_LIFE, LAST_MEND, LAST_POOL, LAST_QUESTIONS, LAST_STRENGTH, LAST_THRESHOLD, LAST_TIER } from './rules';
import { SECOND_STAGE, THIRD_STAGE, wasTold } from './story';
import { playGiantSfx, playLitSfx } from './sound';
import { golemLight } from './aura';
import { paintHalo, paintWhirlAhead } from './whirl';

// The last fight, on top of what an ultraquantum fight is (battle.ts). BattleScene
// runs the rounds, and asks here what the opponent hosts and throws, what is left
// of its life after a hit, and what comes when a stage has fallen.
//
// It has three stages. One golem that adapts to each attack that hits it, a
// mind that is all network (thought.ts), of whose nodes three light up before each round
// and strike one after the other, and the being that it becomes (mind.ts), with her
// wings open over the whole picture, whose life goes only with ordering
// questions, one for each world along the road. In all of them what is small is
// healed at the end of the round.

export const LAST_WORLD = 10;
const NAME = 'The Quantum Intelligence';
export const LAST_COLOR = 0xcdbcff;
type Stage = 1 | 2 | 3;

const ZOOM: Record<Stage, number> = { 1: 1, 2: 0.74, 3: 0.6 };
const PLACE: Record<2 | 3, { x: number; y: number }> = { 2: { x: 493, y: 170 }, 3: { x: 525, y: 165 } };
// The size of the last figure, in pixels of the screen to one of its picture.
const OPEN_SCALE = 0.87;
const SETTLE_MS = 1800;
const RISE_MS = 2200;
// From a hit to its question, and from the answer to the next swing, so that both
// can be seen.
const ASK_AFTER_MS = 750;
const LOOK_MS = 1500;
const END_MS = 3600;
// How long she stands alone with her wings open before anything is explained.
const ALONE_MS = 3500;

// What the scene of the fight does for a stage.
export interface LastHost {
  // The next body takes the field, both lives are full, and a new round begins.
  stand: (form: Material, body: Phaser.GameObjects.Container, at: { x: number; y: number }, life: number, zoom: number, ms: number) => void;
  // What it is for this round.
  become: (form: Material) => void;
  // The light that rises around a body, with `then` at its brightest.
  glow: (then: () => void) => void;
  life: () => { left: number; whole: number };
  setLife: (left: number) => void;
  mendPlayer: (share: number) => void;
  // What the plates, the menu and the log take of the screen.
  covered: () => Phaser.Geom.Rectangle[];
}

const typeOf = (world: number, player: Material): MaterialType => (world === LAST_WORLD ? player.type : (WORLD_RIVALS[world]?.type ?? 'multiferroic'));

export class LastFight {
  stage: Stage = 1;
  // The worlds whose quasiparticles the three lit nodes of the second stage carry, and
  // which of them strikes.
  private lit: number[] = [];
  private striking = -1;
  private readonly plan = new LastPlan();
  // The quasiparticle that the gathered light carries, and whether an Ultimate is thrown.
  private gathered: MoveClass | null = null;
  private great = false;
  // The worlds lit so far in the third.
  private found = 0;
  // The questions of each world that this fight asks in turn, and the last asked.
  private pools = new Map<number, OrderingQuestion[]>();
  private readonly lastAsked = new Map<number, OrderingQuestion>();
  private roundStart = 0;
  private hit = 0;
  private host!: BattleHost;
  private body: Mind | null = null;
  // The second stage, and what is left of it as the third begins.
  private thought: Thought | null = null;
  private remains: Remains | null = null;
  private orbits: Orbits | null = null;
  private readonly player: Material;
  private over = false;

  constructor(private readonly registry: Phaser.Data.DataManager, private readonly lifeOf: number, private readonly sustain: () => void, private readonly keep: () => void) {
    this.player = getPlayerMaterial(registry);
  }

  // --- What BattleScene asks -----------------------------------------------------

  // The life that the fight begins with.
  get life(): number {
    return this.lifeOf * LAST_LIFE[1];
  }

  get score() {
    return `battle:last${this.stage}`;
  }

  arena(scene: Phaser.Scene) {
    return addLastArena(scene);
  }

  // Begins to paint what the later stages show. The fight calls it once its own light is
  // painted, so that no frame paints for both.
  paintAhead: () => void = () => {};

  begin(host: BattleHost) {
    this.host = host;
    const { scene } = host;
    this.roundStart = host.last.life().left;
    host.log(tr('You have seen this shape before. It already moves the way you do.'));
    // She is painted while the first stage is fought, and after her the ten.
    const paint = () => {
      if (!paintThought(scene.textures) || !paintMind(scene.textures) || !paintHalo(scene.textures)) return;
      scene.events.off('update', paint);
      paintOrbitsAhead(scene, true);
    };
    this.paintAhead = () => scene.events.on('update', paint);
    scene.events.once('shutdown', () => {
      scene.events.off('update', paint);
      setRestCamera(scene, null);
      // The ending shows her once more (ending.ts).
      if (!this.over) dropMind(scene.textures);
      dropThought(scene.textures);
    });
  }

  extent() {
    return (this.thought ?? this.body)?.extent;
  }

  // Whether it hosts this quasiparticle now, null where its own type says it.
  hosts(carried: MoveClass): boolean | null {
    if (this.stage === 2) return this.lit.some((world) => canHost(typeOf(world, this.player), carried));
    return null;
  }

  // In the second stage each of its swings is three.
  slots(round: boolean[]): boolean[] {
    return this.stage === 2 ? round.flatMap((isPlayer) => (isPlayer ? [true] : [false, false, false])) : round;
  }

  // Everything that she throws is in its ultraquantum form, and carries a quasiparticle
  // of what she is now.
  action(form: Material): FoeAction {
    const { stage } = this;
    if (stage === 2) {
      this.striking = (this.striking + 1) % 3;
    }
    const swing = this.plan.take(stage === 2 ? this.striking : null);
    this.thought?.strike(this.striking, swing.gathers);
    const ordinary = stage === 1 ? Phaser.Utils.Array.GetRandom(compatibleMoves(form).filter((id) => ORDINARY_MOVE_IDS.includes(id))) : moveOf(stage === 3 ? this.found + 1 : this.lit[this.striking], this.player);
    const moveId = swing.moveId ?? ordinary;
    // The light keeps what it was gathered of.
    const carrying = (swing.kind === 'ultimate' && this.gathered) || MOVES[ordinary].class;
    this.gathered = swing.gathers ? carrying : swing.kind === 'ultimate' ? null : this.gathered;
    this.great = swing.kind === 'ultimate' && !swing.gathers;
    const name = tr(swing.moveId ? `${quasiparticleLabel(carrying)} ${moveShapeName(moveId)}` : MOVES[moveId].name);
    const action: FoeAction = { moveId, carrying, name, bonusMultiplier: 1, ultraquantum: true, power: swing.power * LAST_STRENGTH[stage] * LAST_TIER[this.tier()] };
    if (swing.gathers) {
      const move = say('UQ {move}', { move: name });
      action.waits = stage === 2 ? say('One node gathers light for {move}. It comes when this node strikes again.', { move }) : say('{name} gathers light for {move}. It comes with the next swing.', { name: tr(NAME), move });
    }
    return action;
  }

  // Where its attack comes from, when that is not its middle.
  get striker(): { x: number; y: number } | undefined {
    return this.stage === 2 && this.striking >= 0 ? this.thought!.placeOf(this.striking) : undefined;
  }
  // The small attacks of the three nodes fly without the great animations.
  get quick(): boolean {
    return this.striking >= 0 && !this.great;
  }

  // What is left of its life after a hit. In the third stage only an answer takes
  // of it.
  lifeAfter(before: number, after: number): number {
    this.hit += before - after;
    this.thought?.grow(1 - after / this.host.last.life().whole);
    return this.stage === 3 ? before : after;
  }

  betweenSlots(roundOver: boolean) {
    if (this.over) return;
    // What was reflected in its own swing is no attack of the player.
    this.hit = 0;
    if (this.stage === 2 && roundOver) this.striking = -1;
    if (!roundOver || this.stage === 3) return;
    const { last } = this.host;
    const { left, whole } = last.life();
    if (left < this.roundStart && this.roundStart - left < whole * LAST_THRESHOLD[this.stage]) {
      last.setLife(this.roundStart);
      this.thought?.grow(1 - this.roundStart / whole);
      this.host.addToLog(small());
    }
    this.roundStart = last.life().left;
    if (this.stage === 2) this.light();
  }

  // After a hit of the player on the first stage it becomes something that hosts
  // what has hit it.
  get adapts(): boolean {
    return this.stage === 1;
  }

  // After a hit of the player on the third: a strong one opens a question, and
  // `onDone` goes on with the round after it. False where nothing is asked.
  asks(onDone: () => void): boolean {
    const { hit } = this;
    this.hit = 0;
    if (this.stage !== 3 || !hit) return false;
    if (hit < this.host.last.life().whole * LAST_THRESHOLD[3]) {
      this.host.addToLog(small());
      return false;
    }
    this.host.scene.time.delayedCall(ASK_AFTER_MS, () => this.ask(onDone));
    return true;
  }

  // Its life is gone: the next stage comes.
  fall() {
    const next = (this.stage + 1) as 2 | 3;
    const { scene, coverField, last, log } = this.host;
    log(tr(next === 2 ? 'The golem becomes light, and the light does not go out.' : 'All its lights run together, and something begins to take shape.'));
    last.glow(() => {
      this.remains = this.thought?.remains() ?? null;
      this.thought?.root.setVisible(false);
    });
    scene.time.delayedCall(1100, () => {
      coverField(true);
      const chapter = next === 2 ? SECOND_STAGE : THIRD_STAGE;
      tellChapters(scene, wasTold(this.registry, chapter.id) ? [] : [chapter], () => {
        coverField(false);
        this.stand(next);
      }, { last: next === 2 ? 'Look at it' : 'Go to her' });
    });
  }

  // What the summary of a lost fight says.
  words() {
    return {
      flavor: this.stage === 1 ? 'It knew each of your steps, and it still wonders about the next one.' : this.stage === 2 ? 'Three thoughts at once, and you stood before all of them.' : 'You had her whole world before you, and she still waits.',
      payout: 'Nothing is lost here.',
      blurb:
        this.stage === 1
          ? 'It hosts what has just hit it. Change the quasiparticle at each swing.'
          : this.stage === 2
            ? 'What it hosts is new in each round. Look at the marks in your attacks before you choose.'
            : 'A strong attack opens a question, and ten right answers in a row light the whole road.',
      lesson: this.stage === 3 ? 'You know her a little better now.' : undefined,
    };
  }

  // Runs `then` when the third stage has shown its picture, the largest one of the game.
  onceSeen(then: () => void) {
    this.body?.whenOpen(() => this.host.scene.time.delayedCall(ALONE_MS, then));
  }

  // --- The stages ------------------------------------------------------------------

  private stand(stage: 2 | 3) {
    this.stage = stage;
    this.plan.begin();
    this.gathered = null;
    const { scene, last, arena, backdrop } = this.host;
    const at = PLACE[stage];
    this.thought = stage === 2 ? new Thought(scene, at.x, at.y, 1 / ZOOM[2], last.covered) : null;
    this.body = stage === 3 ? new Mind(scene, at.x, at.y, OPEN_SCALE / ZOOM[3]) : null;
    const { root } = (this.thought ?? this.body)!;
    arena(root);
    this.found = 0;
    this.hit = 0;
    this.striking = -1;
    setRestCamera(scene, { zoom: ZOOM[stage], ...LAST_ARENA });
    const life = this.lifeOf * LAST_LIFE[stage];
    this.roundStart = life;
    scene.children.moveTo(root as Phaser.GameObjects.GameObject, scene.children.getIndex(backdrop) + 1);
    this.thought?.rise(RISE_MS);
    if (stage === 2) this.light(false);
    this.body?.rise(RISE_MS, this.remains ? 0.45 * RISE_MS : 0);
    const { body, remains } = this;
    inTurn(scene, [
      () => body && remains && gather(scene, arena, remains, body, 1.35 * RISE_MS),
      () => last.stand(this.form(), root, at, life, ZOOM[stage], SETTLE_MS),
      () => {
        playGiantSfx(stage === 3);
        this.host.liftField(500, 0xe6dcff, 0.5);
        music.play(this.score);
      },
      () => {
        if (stage === 2) return this.host.log(tr('Three of its nodes light up, and what it hosts is new in each round.'));
        this.orbits = new Orbits(scene, AMONG_THE_TEN, true);
        // Their large figures, for the ending.
        scene.time.delayedCall(2 * RISE_MS, () => paintOrbitsAhead(scene, false));
      },
      () => {
        if (stage === 2) return;
        this.sustain();
        this.host.log(tr('The ten are around you, and the state holds. Noether nods to you.'));
      },
    ]);
  }

  private form(): Material {
    const world = this.stage === 3 ? Math.min(LAST_QUESTIONS, this.found + 1) : (this.lit[0] ?? LAST_WORLD);
    return { ...lastOpponent(this.player), type: typeOf(world, this.player) };
  }

  // Three other worlds light up, of which the last round had at most one.
  private light(show = true) {
    const rest = Phaser.Utils.Array.Shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((world) => !this.lit.includes(world)));
    this.lit = rest.slice(0, 3);
    this.thought!.call(this.lit.map((world) => ({ world, type: typeOf(world, this.player) })));
    if (show) this.host.last.become(this.form());
  }

  private tier(): DifficultyTier {
    return (this.registry.get('difficultyTier') as DifficultyTier) ?? DEFAULT_DIFFICULTY_TIER;
  }

  // Never the one that this world asked the time before.
  private questionOf(world: number): OrderingQuestion {
    if (!this.pools.has(world)) this.pools.set(world, Phaser.Utils.Array.Shuffle(ORDERING_QUESTIONS.filter((q) => q.world === world)).slice(0, LAST_POOL[this.tier()]));
    const question = Phaser.Utils.Array.GetRandom(this.pools.get(world)!.filter((q) => q !== this.lastAsked.get(world)));
    this.lastAsked.set(world, question);
    return question;
  }

  private ask(onDone: () => void) {
    const { scene, coverField, last, log } = this.host;
    const world = this.found + 1;
    const question = this.questionOf(world);
    const guardian = guardianOf(world).shortName;
    coverField(true);
    const giant = this.body!;
    this.orbits?.show(false);
    showOrderingQuestion(
      scene,
      question,
      (right) => {
        coverField(false);
        this.orbits?.show(true);
        const { whole } = last.life();
        if (!right) {
          this.found = 0;
          giant.darken();
          this.orbits?.rest();
          this.orbits?.call(1);
          last.setLife(whole);
          log(tr('Now you know the order. The lights go home, and the road begins again in the fields.'));
        } else {
          this.found = world;
          giant.lightWorld(world);
          this.orbits?.light(world);
          playLitSfx(world);
          last.setLife((whole * (LAST_QUESTIONS - world)) / LAST_QUESTIONS);
          if (world === LAST_QUESTIONS) return this.win();
          this.orbits?.call(world + 1);
          last.mendPlayer(LAST_MEND);
          this.host.skipFoeSwing();
          log(say('Right! A part of the world lights up in her. {guardian} is next.', { guardian: guardianOf(world + 1).shortName }));
        }
        last.become(this.form());
        scene.time.delayedCall(LOOK_MS, onDone);
      },
      { title: say('{name} asks', { name: guardian }) }
    );
  }

  // All of it is lit. Nobody falls: the light of both fills the picture, and the
  // ending is told in it.
  private win() {
    this.over = true;
    const { scene, arena, hideMenu, log } = this.host;
    hideMenu();
    log(tr('The whole road is lit, from one wing to the other.'));
    this.keep();
    persistFromRegistry(this.registry);
    this.body!.shineAll(END_MS / 3);
    leaveLastArena();
    this.orbits?.widen(END_MS, { x: FIELD_W / 2, y: FIELD_H / 2 });
    const white = arena(scene.add.rectangle(LAST_ARENA.x, LAST_ARENA.y, LAST_ARENA.w, LAST_ARENA.h, 0xf4efff, 1).setOrigin(0, 0).setAlpha(0).setDepth(90));
    scene.tweens.add({ targets: white, alpha: 1, duration: END_MS * 0.6, delay: END_MS * 0.4, ease: 'Sine.easeIn' });
    scene.time.delayedCall(END_MS, () => changeScene(scene, 'LastEnding'));
  }
}

const small = () => ` ${tr('What was small is healed.')}`;

// One of these in each of the next frames, since all of them in one would make it a
// long one.
function inTurn(scene: Phaser.Scene, [step, ...rest]: (() => unknown)[]) {
  scene.time.delayedCall(0, () => {
    step();
    if (rest.length) inTurn(scene, rest);
  });
}

// The ordinary attack with the quasiparticle of the golem of this world, and the
// player's own at the last. Nothing about her has decohered.
function moveOf(world: number, player: Material): string {
  if (world >= LAST_WORLD) return player.moves[0];
  const { class: carried } = MOVES[WORLD_RIVALS[world]?.moves[0] ?? 'decoheredElectromagnon'];
  return ORDINARY_MOVE_IDS.find((id) => MOVES[id].class === carried)!;
}

// What is dear in the frame that the fight begins in, a little in every frame while the
// panels before it are read (`reading`).
export function paintLastFightAhead(scene: Phaser.Scene, reading: () => boolean) {
  const player = getPlayerMaterial(scene.game.registry);
  const golem = lastOpponent(player);
  paintBossAhead(scene, golem.color, golem.variant, { learned: player.color, light: golemLight(golem.color) });
  paintWhirlAhead(scene, golem.color, reading);
}

// The opponent of the first stage. It begins as a model of the player.
export const lastOpponent = (player: Material): Material => ({ name: NAME, type: player.type, color: LAST_COLOR, variant: 'octahedral', moves: ['thermalFluctuation'] });
