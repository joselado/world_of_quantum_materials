import type Phaser from 'phaser';
import type { Steps } from '../art/steps';
import { say } from '../i18n';
import { MISMATCH_MULTIPLIER, STATUS_DURATION, rivalHpForWorld, superpositionEnemyStats } from '../data/balance';
import type { FinaleStage } from '../data/story';
import { MOVES, getPlayerMaterial, getTunedMoveClass } from '../data/materials';
import { isUltraposition, type UltraquantumProgress } from '../data/edition';
import type { KondoCloud } from '../data/materials';
import { builtInPassiveIds, passiveName } from '../data/passives';
import type { Material, MoveClass, Stats } from '../data/types';
import { BOSS_CRYSTAL_SIZE, PLAYER_CRYSTAL_SIZE, WILD_CRYSTAL_SIZE } from '../scenes/battle/hud';
import { GOLEM_WHIRL } from './aura';
import { ANIMATIONS } from './animations';
import { paintLight, type Cast } from './attacks';
import { AttackMist } from './attackMist';
import { WIDE, restAt, restCamera } from './camera';
import { FALL_LINES, STAGES, TURNS } from './finale';
import type { Foe } from './foe';
import { GuardianFight } from './guardianFight';
import { FIBONACCI_AURA } from './fibonacci';
import { portalReward } from './portals';
import { LastFight, type LastHost } from './lastFight';
import { AMONG_THE_TEN, MeterChip } from './meter';
import { nextQuestion, showNote, showOrderingQuestion } from './orderingPanel';
import { essenceName } from './essences';
import { difficultyOf, ELASTIC_SCATTERING, isCloud, isQuantumCrystal, meterCost, progressOf, quantumLevel, quantumName, quantumPower, throwsQuantum } from './progress';
import { ANSWER_SHARE, BOSS_SHARE, GOLEM_POWER, HAIR, HYBRID_GOLEM_SHARE, ROUND_SHARE, STAGE_LIFE, attackFactor, essenceChance, golemLife, lifeFactor, meterSize, quantumEnemyStats, quantumStake, tierPower, wildAttackChance, type QuantumEpoch } from './rules';
import { playLeaveSfx, playStateSfx } from './sound';
import { isShow, openShow } from './show';
import { isTipDue, meetTip, type TipId } from './tips';
import { WideArena } from './wideArena';
import { armPressGrace } from '../ui/pressGrace';
import { addFormRings, type CrystalRing } from './crystalRing';
import { addWhirl, dropWhirl, paintWhirl, quantumImpact, removeWhirl, stopWhirl, type Whirl } from './whirl';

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
  // Lets a word on the player's life rise from the crystal, like the number of a hit.
  tellLife: (text: string) => void;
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
  // The colour in which its sky ends at the top.
  skyTop: number;
  // The colours of its air and of the shade at the corners of the frame.
  air: { sky: number; shade: number };
  // Paints more of the land past the right edge of it, in steps; null where there is none.
  paintBeside: (to: number) => Steps<Phaser.GameObjects.Image | null>;
  // Gives the bars, the menu and the text a camera of their own, so that the one
  // of the arena can move, and takes it back.
  hudApart: (on: boolean) => void;
  // For an opponent with rules of its own (foe.ts).
  setFoeLife: (life: number) => void;
  // A right answer to a question of the opponent costs it the next swing it has.
  skipFoeSwing: () => void;
  // The opponent is another crystal from here on.
  become: (crystal: Material) => void;
  // Raises a cloud on the opponent, and returns the clause for the log.
  raiseCloud: (cloud: KondoCloud, ultraquantum: boolean) => string;
  // Draws the bar of the opponent again, and reads its passives anew.
  newPlate: () => void;
  wait: (ms: number, then: () => void) => void;
  // What only the last fight asks for.
  last: LastHost;
}

// What a fight leaves: the stake, a line for its last screen, and what the save
// keeps.
export interface Spoils {
  stake: number;
  essence: string | null;
  // What the last screen says of an opponent that is no crystal.
  line?: string;
  // The texts of a lost last fight, in place of the usual ones.
  words?: { flavor: string; payout: string; blurb: string; lesson?: string };
}

// Whether the state is the player's for good, and with it every fight on both
// roads.
export const stateIsPermanent = (registry: Phaser.Data.DataManager) => progressOf(registry).permanent;

// The size of the whirl, by that of the body it stands around.
const RIVAL_WHIRL = BOSS_CRYSTAL_SIZE * GOLEM_WHIRL;
const FOE_WHIRL = 78;
// When the larger life is told: as the white light of the beginning is gone.
const TELL_LIFE_MS = 260;

export class UltraquantumBattle {
  // An enemy on the ultraquantum road is always in the state, so its life is the
  // larger one from the start. `normal` is the one of a wild crystal of this world
  // outside the state. A golem has a life of its own, whatever it is made of, and
  // in World 10 one for each stage.
  enemyLife(normal: number, golem: boolean): number {
    if (this.foe) return this.foe.life;
    if (this.last) return this.last.life;
    if (!golem) return normal * lifeFactor(this.epoch);
    return golemLife(this.world, this.epoch) * (this.isBoss ? STAGE_LIFE[1] : 1);
  }
  // An ordinary wild crystal of the road, neither a mirage nor a golem behind a portal.
  get isWild(): boolean {
    return !this.guardian && !this.portal;
  }
  private get isBoss(): boolean {
    return this.world === 10 && this.atGate;
  }
  // The attacks of a golem, as a share of the same ones thrown by the player.
  golemPower(golem: Material): number {
    if (!this.quantumEnemy) return 1;
    const share = this.isBoss ? BOSS_SHARE : this.portal || builtInPassiveIds(golem).includes('hybridAura') ? HYBRID_GOLEM_SHARE : 1;
    return GOLEM_POWER[this.epoch] * tierPower(difficultyOf(this.registry)) * share;
  }
  // The mirage, where it is the opponent.
  readonly foe: Foe | null = null;
  // Whether a golem that falls opens the way behind it. A golem that is met
  // anywhere else than at the end of a world plays by the same rules, whatever
  // it is made of, and only pays.
  atGate: boolean;
  private readonly epoch: QuantumEpoch;
  // The state cannot end in this fight, and nothing takes from the meter.
  private held: boolean;

  enemyStats(difficulty: number): Stats {
    const stats = quantumEnemyStats(this.world, this.epoch, difficulty);
    if (!isUltraposition()) return stats;
    // The player is at the top of every attribute there, so the others stand where
    // Superposition Mode has them at least.
    const base = superpositionEnemyStats(difficulty);
    return { quantumness: Math.max(stats.quantumness, base.quantumness), velocity: Math.max(stats.velocity, base.velocity), correlation: Math.max(stats.correlation, base.correlation) };
  }

  private host!: BattleHost;
  private chip?: MeterChip;
  private level: number;
  private readonly size: number;
  private whirl: Whirl | null = null;
  // The rings of an ultraquantum crystal and impurity, which give way to the whirl.
  private rings: CrystalRing[] = [];
  // The one of an enemy that is in the state.
  private enemyWhirl: Whirl | null = null;
  private auraTold = false;
  private askedThisRound = false;
  // Whether a swing of this round passed in the state, which is what is paid.
  private roundInState = false;
  // The arena of the last fight is painted wide enough by itself.
  private wide: WideArena | null = null;
  private mist: AttackMist | null = null;
  // The last fight, when this is it.
  readonly last: LastFight | null = null;

  constructor(
    private readonly registry: Phaser.Data.DataManager,
    private readonly world: number,
    private readonly guardian?: 'road' | 'lab' | 'last',
    // False for an enemy of the original worlds, met by a player whose state is
    // permanent: its numbers, its attacks and what the fight pays are the ones of
    // the original game, and BattleScene keeps all of them.
    readonly quantumEnemy = true,
    // The hybrid that the golem behind one of Bloch's portals is made of.
    private readonly portal?: string,
    // The quantum epoch the enemy is as strong as, in a place that is always of one.
    epoch?: QuantumEpoch
  ) {
    const progress = progressOf(registry);
    this.epoch = epoch ?? progress.epoch;
    this.size = meterSize(progress.coherence);
    this.held = progress.permanent;
    this.level = this.held ? this.size : Math.min(this.size, progress.meter);
    this.atGate = !portal;
    if (guardian === 'last') this.last = new LastFight(registry, rivalHpForWorld(world) * lifeFactor(this.epoch), () => { this.hold(); this.chip?.moveTo(AMONG_THE_TEN); }, () => this.keepEnding());
    else if (guardian) this.foe = new GuardianFight(registry, world, this.epoch, guardian);
  }

  // Whether the enemy stands in the state. The mirage of the road does not.
  private get enemyInState(): boolean {
    return this.quantumEnemy && this.guardian !== 'road';
  }

  // Once the crystals and the screen of the fight stand.
  begin(host: BattleHost) {
    this.host = host;
    const { scene } = host;
    if (this.enemyInState) this.enemyWhirl = this.raiseEnemyWhirl();
    this.rings = addFormRings(scene, host.player.crystal, this.registry, PLAYER_CRYSTAL_SIZE);
    this.restsAt(1);
    this.wide = this.last ? null : new WideArena(scene, host.backdrop, host.arena, host.skyTop);
    this.mist = this.last ? null : new AttackMist(scene, host.backdrop, host.arena, host.air);
    this.last?.begin(host);
    this.chip = new MeterChip(scene, () => this.ask(), () => this.toggle());
    // The player's own whirl is painted one drawing a frame while the opening is
    // read, and after it the light of the attacks, so that the press that begins
    // the state or the first attack does not wait for them.
    const paint = () => {
      if (!paintWhirl(scene.textures, host.player.color) || !paintLight(scene.textures)) return;
      scene.events.off('update', paint);
      this.last?.paintAhead();
      this.wide?.goOn(scene, host.paintBeside(WIDE.x1), isShow() ? () => true : host.free);
    };
    scene.events.on('update', paint);
    scene.events.once('shutdown', () => {
      scene.events.off('update', paint);
      // The one of the last fight stays for the next try (art/keptPictures.ts).
      for (const color of this.enemyColors) if (color !== host.player.color && !this.last) dropWhirl(scene.textures, color);
    });
    if (this.held) this.hold(true);
    this.foe?.begin(host);
    const told = this.fillByAura();
    if (told) host.addToLog(told);
    this.update();
    if (isShow()) openShow(host, (moveId, cast) => this.playAttack(moveId, cast), (moveId) => this.hasAnimation(moveId));
  }

  get inState(): boolean {
    return this.whirl !== null;
  }

  // --- The whirl of the enemy ---------------------------------------------------

  private readonly enemyColors = new Set<number>();
  private raiseEnemyWhirl(burst = false): Whirl {
    const { scene, opponent, isRival } = this.host;
    this.enemyColors.add(opponent.color);
    const size = isRival && !this.last ? RIVAL_WHIRL : this.foe ? FOE_WHIRL : WILD_CRYSTAL_SIZE;
    return addWhirl(scene, opponent.crystal, opponent.color, size, burst);
  }

  // The body of the enemy is about to be taken away. The film of its whirl is
  // turned by a tween of its own, which would go on without the pictures.
  bodyGoes() {
    if (this.enemyWhirl) stopWhirl(this.host.scene, this.enemyWhirl);
    this.enemyWhirl = null;
  }

  // Another body stands in its place.
  newBody(crystal: Phaser.GameObjects.Container, color: number) {
    this.host.opponent = { crystal, color };
    if (this.enemyInState) this.enemyWhirl = this.raiseEnemyWhirl();
  }

  // --- The last golem -----------------------------------------------------------

  stageLife(stage: 2 | 3): number {
    return golemLife(this.world, this.epoch) * STAGE_LIFE[stage];
  }
  stageText(stage: 2 | 3): FinaleStage {
    return STAGES[stage];
  }
  stageTurns(stage: 2 | 3, name: string): string {
    return say(TURNS[stage], { name });
  }
  // What the last screen says when the boss falls, or when it holds the pass.
  bossLine(won: boolean): string {
    return FALL_LINES[won ? 'won' : 'lost'];
  }

  update() {
    this.tellTip();
    this.chip?.show({ shown: this.host.menuShown() || this.looksAtHer, free: this.host.free(), mayAsk: this.mayAsk(), level: this.level, size: this.size, inState: this.inState, held: this.held, explained: this.explaining });
  }

  // --- The tips ----------------------------------------------------------------

  private explaining = false;
  private looked: TipId | null = null;

  // The meter is explained in the first turn that has one, and each stage of the last
  // fight in its own first turn.
  private tellTip() {
    const tip: TipId | null = this.last ? `stage${this.last.stage}` : this.held ? null : 'meter';
    if (!tip || tip === this.looked) return;
    // The menu comes with the next body, and here nothing stands before her.
    this.looksAtHer = tip === 'stage3' && isTipDue(this.registry, tip);
    if (this.looksAtHer) this.host.hideMenu();
    if (!this.host.free() || !(this.looksAtHer || this.host.menuShown())) return;
    this.looked = tip;
    if (this.looksAtHer) this.explainAfterTheLook(tip);
    else this.explain(tip, () => {});
  }

  // The third stage is a picture first. The turn and the menu wait until she has stood
  // there alone with her wings open, and the text then lies at the lower edge, under her.
  private looksAtHer = false;
  private explainAfterTheLook(tip: TipId) {
    this.host.hold(true);
    const go = () => {
      this.looksAtHer = false;
      this.host.coverField(false);
      this.host.hold(false);
    };
    this.last!.onceSeen(() => this.explain(tip, go, true) || go());
  }

  // Shows a tip that was not met before, with the turn kept meanwhile. False where there
  // is nothing to show, and `then` does not run.
  private explain(id: TipId, then: () => void, low = false): boolean {
    const tip = meetTip(this.registry, id);
    if (!tip) return false;
    this.explaining = true;
    this.host.hold(true);
    showNote(this.host.scene, tip.title, tip.body, () => {
      this.explaining = false;
      this.host.hold(false);
      then();
    }, low);
    return true;
  }

  // --- The meter -------------------------------------------------------------

  private mayAsk(): boolean {
    return !this.askedThisRound && this.level < this.size - HAIR;
  }

  private ask() {
    if (!this.host.free()) return;
    if (this.held) return this.sayHeld();
    if (!this.mayAsk()) {
      this.host.log(this.askedThisRound ? say('One question each round. The next one comes with the next round.') : say('The meter is full.'));
      return;
    }
    this.askedThisRound = true;
    this.host.hold(true);
    this.host.coverField(true);
    showOrderingQuestion(this.host.scene, nextQuestion(this.foe ? this.world : undefined), (right) => {
      this.host.coverField(false);
      if (!right) {
        this.host.loseTurn();
        return;
      }
      const before = this.level;
      this.level = Math.min(this.size, this.level + this.size * ANSWER_SHARE);
      this.host.log(say('Right! The meter rises by {n}, and the swing is still yours.', { n: Math.round(this.level - before) }));
      this.host.hold(false);
      this.host.freshMenu();
    });
  }

  // --- The state -------------------------------------------------------------

  private sayHeld() {
    this.host.log(this.last?.stage === 3 ? say('The ten hold it with you. This time it does not end.') : say('The state stays with you now. It does not end.'));
  }

  // The plate begins the state and ends it again, and the turn stays with the
  // player both times.
  private toggle() {
    if (!this.host.free()) return;
    // A double click enters and does not leave again.
    armPressGrace();
    if (!this.inState) return this.enter();
    if (this.held) return this.sayHeld();
    this.leave();
    playLeaveSfx();
    // A round that had a swing in the state still takes its share at its end.
    const n = this.roundInState ? Math.round(Math.min(this.level, this.roundCost())) : 0;
    this.tell(n ? say('You leave the ultraquantum state. The end of this round still takes {n} from the meter.', { n }) : say('You leave the ultraquantum state. The meter keeps what it holds.'));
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

  private raise(quiet = false) {
    const { scene, player } = this.host;
    this.whirl = addWhirl(scene, player.crystal, player.color, PLAYER_CRYSTAL_SIZE, true);
    this.rings.forEach((ring) => ring.setVisible(false));
    if (!quiet) {
      playStateSfx();
      this.host.liftField(260, 0xffffff, 0.45);
      // The bar is as full as before, so the number says what has changed.
      this.host.wait(TELL_LIFE_MS, () => this.inState && this.host.tellLife(say('{n}x life', { n: lifeFactor(this.epoch) })));
    }
    this.host.stretchLife(lifeFactor(this.epoch));
  }

  private enter() {
    if (!this.host.free() || this.inState || this.level <= HAIR) return;
    if (this.explain('state', () => this.enter())) return;
    this.raise();
    const round = Math.round(this.roundCost());
    this.tell(
      round
        ? say('You enter the ultraquantum state. Every world that you have walked is with you. Each round takes {n} from the meter.', { n: round })
        : say('You enter the ultraquantum state. Every world that you have walked is with you. The rounds take nothing from the meter.')
    );
  }

  // The state is there and stays until the end of the fight, whatever is thrown. The
  // meter stays full and nothing is taken from it. `begun` is for a fight that opens
  // with it, which has no moment to show.
  hold(begun = false) {
    this.held = true;
    this.level = this.size;
    if (!this.inState) this.raise(begun);
    this.host.freshMenu();
  }

  // At the start of each round of the player, in the state and outside it. It is
  // said once, and the bar shows it after that.
  private fillByAura(quiet = false): string {
    if (this.held || !builtInPassiveIds(getPlayerMaterial(this.registry)).includes(FIBONACCI_AURA)) return '';
    const before = this.level;
    this.level = Math.min(this.size, this.level + this.size * ANSWER_SHARE);
    if (quiet || this.auraTold || this.level - before < 1) return '';
    this.auraTold = true;
    return ` ${say('{passive} fills the meter by {n}.', { passive: passiveName(FIBONACCI_AURA)!, n: Math.round(this.level - before) })}`;
  }

  private leave() {
    if (!this.whirl) return;
    removeWhirl(this.host.scene, this.whirl);
    this.whirl = null;
    this.rings.forEach((ring) => ring.setVisible(true));
    this.host.stretchLife(1 / lifeFactor(this.epoch));
  }

  private roundCost(): number {
    return progressOf(this.registry).upgraded.includes(ELASTIC_SCATTERING) ? 0 : this.size * ROUND_SHARE;
  }

  // Between two swings. A round with a swing in the state takes its share of the
  // meter, also when the player has left the state since, and an empty meter ends
  // the state.
  betweenSlots(roundOver: boolean) {
    this.last?.betweenSlots(roundOver);
    if (this.held) return;
    if (this.inState) this.roundInState = true;
    let told = '';
    if (roundOver) {
      this.askedThisRound = false;
      // A round takes no more than there is, and what the aura brings comes on top.
      if (this.roundInState) this.level = Math.max(0, this.level - this.roundCost());
      this.roundInState = false;
      told = this.fillByAura();
    }
    if (told) this.host.addToLog(told);
    if (!this.inState || this.level > HAIR) return;
    this.level = 0;
    this.leave();
    this.host.addToLog(` ${say('The meter is empty, and the ultraquantum state ends.')}`);
    this.host.freshMenu();
  }

  // The next body of the enemy opens a round of its own, whatever was left of the one
  // in which the last body fell. A share of the meter that is still owed is taken with
  // the end of the new round.
  newStage() {
    this.askedThisRound = false;
    this.fillByAura(true);
  }

  // The end of the fight: writes what the run keeps of it, for the caller to
  // save. The round that ends it takes no share of the meter. Returns what it pays, or null where the original game pays it.
  finish(won: boolean, beaten: Material): Spoils | null {
    const { isRival } = this.host;
    const inState = this.inState;
    this.leave();
    this.chip?.destroy();
    this.chip = undefined;
    const progress = progressOf(this.registry);
    // The last fight costs nothing, won or lost.
    const kept: UltraquantumProgress = { ...progress, meter: this.held || this.last ? progress.meter : this.level };
    if (!this.quantumEnemy) return null;
    let essence: MoveClass | null = null;
    if (won && this.portal) {
      const { kept: gained, said } = portalReward(progress, this.world, this.portal);
      Object.assign(kept, gained);
      this.registry.set('ultraquantum', kept);
      return { stake: quantumStake(this.world, this.epoch), essence: said };
    }
    if (this.last) {
      this.registry.set('ultraquantum', kept);
      return { stake: 0, essence: null, words: this.last.words() };
    }
    if (won) {
      if (isRival || this.guardian || Math.random() < essenceChance(inState)) {
        const carried = [...new Set(beaten.moves.map((id) => MOVES[id].class))];
        essence = carried[Math.floor(Math.random() * carried.length)];
        kept.essence = { ...progress.essence, [essence]: (progress.essence[essence] ?? 0) + 1 };
      }
      if (this.guardian === 'road') {
        kept.passed = [...new Set([...progress.passed, this.world])];
        kept.opened = [...new Set([...progress.opened, this.world])];
      } else if (this.guardian === 'lab') {
        kept.fallen = [...new Set([...progress.fallen, this.world])];
      } else if (isRival) {
        const { registry } = this;
        if (this.atGate) registry.set('rivalDefeated', { ...(registry.get('rivalDefeated') as Record<number, boolean>), [this.world]: true });
      } else if (!progress.crystals.includes(beaten.name)) kept.crystals = [...progress.crystals, beaten.name];
    }
    this.registry.set('ultraquantum', kept);
    return {
      stake: ((isRival && !this.portal) || this.guardian ? 2 : 1) * quantumStake(this.world, this.epoch),
      line: this.foe?.lastLine(won),
      essence: essence && say('+1 {essence}!', { essence: essenceName(essence) }),
    };
  }

  // The last fight is won, and the ending comes next, with the crystal that won it.
  private keepEnding() {
    const winner = { crystal: getPlayerMaterial(this.registry).name, dopant: (this.registry.get('andersonDopant') as string | null) ?? null };
    this.registry.set('ultraquantum', { ...progressOf(this.registry), met: true, winner });
  }

  // --- The attacks -----------------------------------------------------------

  // The moves of these that stand in the menu in their ultraquantum form now, and not in
  // their normal one.
  attacks(moveIds: string[]): string[] {
    if (!this.inState) return [];
    const { registry } = this;
    return moveIds.filter((id) => throwsQuantum(registry, id));
  }

  // What the meter takes of the screen, also while it is away.
  meterBox(): Phaser.Geom.Rectangle[] {
    return this.chip ? [this.chip.box()] : [];
  }

  // What of the meter the light of the keys reaches, after the attacks.
  wheel(): Phaser.GameObjects.Arc[] {
    return this.held ? [] : (this.chip?.plates() ?? []);
  }

  canPay(moveId: string): boolean {
    return this.held || this.level + HAIR >= meterCost(this.registry, moveId);
  }

  pay(moveId: string) {
    if (this.held) return;
    this.level -= meterCost(this.registry, moveId);
  }

  // What stands at the right of the attack in the menu: the Power that the panes of the
  // Lab and of the guardians give (progress.ts, formFact), and under it the price. The
  // number at !! is what a hit on a crystal without a natural defense does over that
  // Power, as in the row of a normal attack. It is 4 here, since an ultraquantum attack
  // doubles its own factor there (rules.ts, attackFactor) before the usual x2.
  worth(moveId: string, advantage: boolean): string {
    const takes = this.held ? '' : `\n${say('takes {n}', { n: meterCost(this.registry, moveId) })}`;
    if (isCloud(moveId)) return `${say('{n} rounds', { n: STATUS_DURATION })}${takes}`;
    const power = Math.round(quantumPower(moveId, this.playerLevel(moveId), this.epoch));
    const over = (MISMATCH_MULTIPLIER * attackFactor(this.epoch, true)) / attackFactor(this.epoch, false);
    return `${advantage ? `!!${over}x ` : ''}${say('Pwr {power}', { power })}${takes}`;
  }

  tooDear(moveId: string) {
    this.host.log(say('The meter holds {has}, and this attack takes {cost}. Press the wheel to leave the state, and it is a normal one again.', { has: Math.floor(this.level + HAIR), cost: meterCost(this.registry, moveId) }));
  }

  // The power of the ultraquantum form, before the usual x2. The levels of
  // Feynman that count here are the ones it has earned itself. The one of an enemy
  // is what its own action says.
  power(moveId: string, advantage: boolean, level: 0 | 1 | 2 | 3): number {
    return quantumPower(moveId, level, this.epoch, advantage);
  }
  playerLevel(moveId: string): 0 | 1 | 2 | 3 {
    return quantumLevel(this.registry, moveId);
  }

  // Which of the passives of a side still work against an ultraquantum hit. An
  // enemy in the state is ultraquantum with all that it has.
  holding(isPlayer: boolean, passives: Set<string>): Set<string> {
    if (!isPlayer) return this.enemyInState ? passives : new Set();
    const { upgraded } = progressOf(this.registry);
    return new Set([...passives].filter((id) => (id === 'hybridAura' || id === FIBONACCI_AURA ? isQuantumCrystal(this.registry) : upgraded.includes(id))));
  }

  enemyThrowsIt(): boolean {
    return this.quantumEnemy && (this.host.isRival || Math.random() < wildAttackChance(this.epoch));
  }

  nameOf(isPlayer: boolean, moveId: string, enemyName: string): string {
    return isPlayer ? quantumName(this.registry, moveId) : say('UQ {move}', { move: enemyName });
  }

  advantage(moveId: string, hosts: (carried: MoveClass) => boolean): boolean {
    return !isCloud(moveId) && !hosts(getTunedMoveClass(this.registry, moveId));
  }

  // Plays the ultraquantum animation of an attack, camera and all; false where it
  // has none yet.
  playAttack(moveId: string, cast: Cast): boolean {
    const play = ANIMATIONS[moveId];
    if (!play) return false;
    const { scene, backdrop, hudApart } = this.host;
    hudApart(true);
    this.wide?.show(true);
    this.mist?.show(true);
    // Right over the land and under the crystals, each one above the last.
    const land = this.mist?.layer ?? backdrop;
    let below: Phaser.GameObjects.GameObject = land;
    const onLand = <T extends Phaser.GameObjects.GameObject>(obj: T): T => {
      this.host.arena(obj);
      scene.children.moveTo(obj as Phaser.GameObjects.GameObject, scene.children.getIndex(below.scene ? below : land) + 1);
      below = obj;
      return obj;
    };
    play({ scene, onLand }, {
      ...cast,
      onComplete: () => {
        restCamera(scene);
        this.wide?.show(false);
        this.mist?.show(false);
        hudApart(false);
        cast.onComplete();
      },
    });
    return true;
  }

  // The arena rests at this zoom from here on, and the camera of an attack comes back to
  // it. The last fight has an arena of its own (lastFight.ts).
  restsAt(zoom: number) {
    if (!this.last) restAt(this.host.scene, zoom);
  }

  // What the camera of an attack may see past each side of the painted arena.
  readonly beyond = -WIDE.x0;

  hasAnimation(moveId: string, byPlayer = true): boolean {
    return moveId in ANIMATIONS && (byPlayer || !this.last?.quick);
  }

  landed(at: { x: number; y: number }, byPlayer: boolean) {
    quantumImpact(this.host.scene, at, byPlayer ? this.host.player.color : this.host.opponent.color, this.host.arena);
  }
}
