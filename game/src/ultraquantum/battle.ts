import type Phaser from 'phaser';
import { say } from '../i18n';
import { MAX_STAT } from '../data/balance';
import { ANALYTIC_MOVE_IDS, MOVES, ULTIMATE_MOVE_IDS, getMoveLevel, moveDisplayName, tunedMoveDisplayName } from '../data/materials';
import type { UltraquantumProgress } from '../data/edition';
import type { Stats } from '../data/types';
import { PLAYER_CRYSTAL_SIZE, WILD_CRYSTAL_SIZE } from '../scenes/battle/hud';
import { paintLight, playHiggs, type Cast, type Stage } from './attacks';
import { restCamera } from './camera';
import { playCataclysm } from './cataclysm';
import { MeterChip } from './meter';
import { showOrderingQuestion } from './orderingPanel';
import { ORDERING_QUESTIONS, type OrderingQuestion } from './orderingQuestions';
import { ANSWER_SHARE, ATTACK_COST, HAIR, ROUND_SHARE, attackFactor, lifeFactor, meterSize, wildAttackChance, type QuantumEpoch } from './rules';
import { playLeaveSfx, playStateSfx } from './sound';
import { isShow, openShow } from './show';
import { TRIAL_STAT } from './trial';
import { WideArena } from './wideArena';
import { addWhirl, dropWhirl, paintWhirl, quantumImpact, removeWhirl, type Whirl } from './whirl';

// What the ultraquantum state adds to a fight: the meter with its questions,
// the state of the player, the whirl of both sides, and the numbers of an
// ultraquantum attack. BattleScene owns the fight itself and hands over what is
// needed of it (BattleHost), and asks here at the points where a rule of the
// edition applies.

export interface BattleHost {
  scene: Phaser.Scene;
  isRival: boolean;
  player: { crystal: Phaser.GameObjects.Container; color: number };
  opponent: { crystal: Phaser.GameObjects.Container; color: number };
  // Whether the move menu stands on the field: the meter comes and goes with it.
  menuShown: () => boolean;
  // Whether the move menu is live and waits for the player.
  free: () => boolean;
  // Takes the turn away from the menu while a question is read, and gives it back.
  hold: (on: boolean) => void;
  // Clears the field for a panel: the menu goes and the dark layer comes.
  coverField: (on: boolean) => void;
  // Draws the move menu again, on its first page.
  freshMenu: () => void;
  // Makes the life of the player this many times larger, the bar and what is
  // left of it.
  stretchLife: (factor: number) => void;
  // Takes the move menu off the field.
  hideMenu: () => void;
  // What a hit does to a crystal to the eye, the shake with it.
  strike: (onPlayer: boolean) => void;
  // The swing is gone, and the round goes on without it.
  loseTurn: () => void;
  log: (text: string) => void;
  addToLog: (clause: string) => void;
  arena: <T extends Phaser.GameObjects.GameObject>(obj: T) => T;
  liftField: (ms: number, color: number, strength: number) => void;
  // The painted land.
  backdrop: Phaser.GameObjects.Image;
  // Gives the bars, the menu and the text a camera of their own, so that the one
  // of the arena can move, and takes it back.
  hudApart: (on: boolean) => void;
}

// The attacks that have their own ultraquantum animation. An attack that is not
// here keeps the normal one, with a flare of its own where it lands.
const ANIMATIONS: Record<string, (stage: Stage, cast: Cast) => void> = {
  higgsOscillation: playHiggs,
  ultimateCataclysm: playCataclysm,
};

const EPOCH: QuantumEpoch = 1;

// The questions still to come before one comes twice, over all the fights of a
// visit.
let bag: OrderingQuestion[] = [];
function nextQuestion(): OrderingQuestion {
  if (!bag.length) {
    bag = [...ORDERING_QUESTIONS];
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
  }
  return bag.pop()!;
}

const costOf = (moveId: string) => ATTACK_COST[ANALYTIC_MOVE_IDS.includes(moveId) ? 'analytic' : ULTIMATE_MOVE_IDS.includes(moveId) ? 'ultimate' : 'basic'];

export class UltraquantumBattle {
  // An enemy on the ultraquantum road is always in the state, so its life is the
  // larger one from the start.
  readonly enemyLife = lifeFactor(EPOCH);

  // The enemy of the trial is as strong as the player, times what the chosen
  // difficulty makes of it.
  enemyStats(difficulty: number): Stats {
    const stat = Math.min(MAX_STAT, TRIAL_STAT * difficulty);
    return { quantumness: stat, velocity: stat, correlation: stat };
  }

  private host!: BattleHost;
  private chip?: MeterChip;
  private level: number;
  private readonly size: number;
  private whirl: Whirl | null = null;
  private askedThisRound = false;
  // Whether a swing of this round passed in the state, which is what is paid.
  private roundInState = false;
  private wide!: WideArena;

  constructor(private readonly progress: UltraquantumProgress) {
    this.size = meterSize(progress.coherence);
    this.level = Math.min(this.size, progress.meter);
  }

  // Once the crystals and the screen of the fight stand.
  begin(host: BattleHost) {
    this.host = host;
    const { scene } = host;
    addWhirl(scene, host.opponent.crystal, host.opponent.color, WILD_CRYSTAL_SIZE, false);
    this.wide = new WideArena(scene, host.backdrop, host.arena);
    this.chip = new MeterChip(scene, () => this.ask(), () => this.toggle());
    // The player's own whirl is painted one drawing a frame while the opening is
    // read, and after it the light of the attacks, so that the press that begins
    // the state or the first attack does not wait for them.
    const paint = () => {
      if (paintWhirl(scene.textures, host.player.color) && paintLight(scene.textures)) scene.events.off('update', paint);
    };
    scene.events.on('update', paint);
    scene.events.once('shutdown', () => {
      scene.events.off('update', paint);
      if (host.opponent.color !== host.player.color) dropWhirl(scene.textures, host.opponent.color);
    });
    this.update();
    if (isShow()) openShow(host, (moveId, cast) => this.playAttack(moveId, cast));
  }

  get inState(): boolean {
    return this.whirl !== null;
  }

  update() {
    this.chip?.show({ shown: this.host.menuShown(), free: this.host.free(), mayAsk: this.mayAsk(), level: this.level, size: this.size, inState: this.inState });
  }

  // --- The meter -------------------------------------------------------------

  private mayAsk(): boolean {
    return !this.askedThisRound && this.level < this.size - HAIR;
  }

  private ask() {
    if (!this.host.free()) return;
    if (!this.mayAsk()) {
      this.host.log(this.askedThisRound ? say('One question each round. The next one comes with the next round.') : say('The meter is full.'));
      return;
    }
    this.askedThisRound = true;
    this.host.hold(true);
    this.host.coverField(true);
    showOrderingQuestion(this.host.scene, nextQuestion(), (right) => {
      this.host.coverField(false);
      if (!right) {
        this.host.loseTurn();
        return;
      }
      const before = this.level;
      this.level = Math.min(this.size, this.level + this.size * ANSWER_SHARE);
      this.host.log(say('Right! The meter rises by {n}, and it is still your turn.', { n: Math.round(this.level - before) }));
      this.host.hold(false);
      this.host.freshMenu();
    });
  }

  // --- The state -------------------------------------------------------------

  // The plate begins the state and ends it again, and the turn stays with the
  // player both times.
  private toggle() {
    if (!this.inState) return this.enter();
    if (!this.host.free()) return;
    this.leave();
    playLeaveSfx();
    this.tell(say('You leave the ultraquantum state. The meter keeps what it holds.'));
  }

  // Says it and draws the menu again, each in a frame of its own: both write
  // text, and the light of the state begins in the frame before.
  private tell(text: string) {
    const { scene } = this.host;
    scene.events.once('update', () => {
      if (!this.host.free()) return;
      this.host.log(text);
      scene.events.once('update', () => this.host.free() && this.host.freshMenu());
    });
  }

  private enter() {
    if (!this.host.free() || this.inState || this.level <= HAIR) return;
    const { scene, player } = this.host;
    this.whirl = addWhirl(scene, player.crystal, player.color, PLAYER_CRYSTAL_SIZE, true);
    playStateSfx();
    this.host.liftField(260, 0xffffff, 0.45);
    this.host.stretchLife(lifeFactor(EPOCH));
    this.tell(say('You enter the ultraquantum state. Every world that you have walked is with you. Each round takes {n} from the meter.', { n: Math.round(this.size * ROUND_SHARE) }));
  }

  private leave() {
    if (!this.whirl) return;
    removeWhirl(this.host.scene, this.whirl);
    this.whirl = null;
    this.host.stretchLife(1 / lifeFactor(EPOCH));
  }

  // Between two swings. A round with a swing in the state takes its share of the
  // meter, also when the player has left the state since, and an empty meter ends
  // the state.
  betweenSlots(roundOver: boolean) {
    if (this.inState) this.roundInState = true;
    if (roundOver) {
      this.askedThisRound = false;
      if (this.roundInState) this.level -= this.size * ROUND_SHARE;
      this.roundInState = false;
    }
    this.level = Math.max(0, this.level);
    if (!this.inState || this.level > HAIR) return;
    this.level = 0;
    this.leave();
    this.host.addToLog(` ${say('The meter is empty, and the ultraquantum state ends.')}`);
    this.host.freshMenu();
  }

  // The end of the fight. Returns what the save keeps.
  finish(): UltraquantumProgress {
    this.leave();
    this.chip?.destroy();
    this.chip = undefined;
    return { ...this.progress, meter: this.level };
  }

  // --- The attacks -----------------------------------------------------------

  // The attacks of these that can be thrown in their ultraquantum form now.
  attacks(moveIds: string[]): string[] {
    return this.inState ? moveIds.filter((id) => this.progress.upgraded.includes(id)) : [];
  }

  canPay(moveId: string): boolean {
    return this.level + HAIR >= costOf(moveId);
  }

  pay(moveId: string) {
    this.level -= costOf(moveId);
  }

  // What stands at the right of the attack in the menu. The factor there is the
  // whole one, with the usual x2 of the advantage in it.
  worth(moveId: string, advantage: boolean): string {
    const factor = attackFactor(EPOCH, advantage) * (advantage ? 2 : 1);
    return `${advantage ? '!!' : ''}${factor}x  ${say('takes {n}', { n: costOf(moveId) })}`;
  }

  tooDear(moveId: string) {
    this.host.log(say('The meter holds {has}, and this attack takes {cost}.', { has: Math.floor(this.level + HAIR), cost: costOf(moveId) }));
  }

  // What the ultraquantum form does over the normal one, before the usual x2.
  power(advantage: boolean): number {
    return attackFactor(EPOCH, advantage);
  }

  enemyThrowsIt(): boolean {
    return this.host.isRival || Math.random() < wildAttackChance(EPOCH);
  }

  // The name of an ultraquantum attack: UQ in front, and Infinite cut short.
  nameOf(isPlayer: boolean, moveId: string, registry: Phaser.Data.DataManager): string {
    if (!isPlayer) return say('UQ {move}', { move: MOVES[moveId].name });
    const infinite = getMoveLevel(registry, moveId) === 3;
    const move = infinite ? say('Inf. {move}', { move: tunedMoveDisplayName(registry, moveId) }) : moveDisplayName(registry, moveId);
    return say('UQ {move}', { move });
  }

  // Plays the ultraquantum animation of an attack, camera and all; false where it
  // has none yet.
  playAttack(moveId: string, cast: Cast): boolean {
    const play = ANIMATIONS[moveId];
    if (!play) return false;
    const { scene, backdrop, hudApart } = this.host;
    hudApart(true);
    this.wide.show(true);
    const onLand = <T extends Phaser.GameObjects.GameObject>(obj: T): T => {
      this.host.arena(obj);
      scene.children.moveAbove(obj as Phaser.GameObjects.GameObject, backdrop);
      return obj;
    };
    play({ scene, onLand }, {
      ...cast,
      onComplete: () => {
        restCamera(scene);
        this.wide.show(false);
        hudApart(false);
        cast.onComplete();
      },
    });
    return true;
  }

  hasAnimation(moveId: string): boolean {
    return moveId in ANIMATIONS;
  }

  landed(at: { x: number; y: number }, byPlayer: boolean) {
    quantumImpact(this.host.scene, at, byPlayer ? this.host.player.color : this.host.opponent.color, this.host.arena);
  }
}
