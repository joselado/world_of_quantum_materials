import type Phaser from 'phaser';
import type { Material, MoveClass } from '../data/types';
import type { BattleHost } from './battle';
import type { Nameplate } from '../scenes/battle/hud';

// What the opponent does with one of its swings. BattleScene resolves it like the
// action of a golem.
export interface FoeAction {
  moveId: string;
  bonusMultiplier: number;
  carrying?: MoveClass;
  // The whole name of the attack, without the UQ of an ultraquantum one.
  name?: string;
  ultraquantum?: boolean;
  level?: 0 | 1 | 2 | 3;
  // Its strength as a share of the attack's own.
  power?: number;
  // It throws nothing in this swing, and this is what is said instead.
  waits?: string;
}

// An opponent of the edition that is neither a wild crystal nor a golem: it brings
// its own figure, its bar, its life and its way to fight. BattleScene asks it at
// the points where these differ.
export interface Foe {
  // The crystal it stands for, which decides what it can host.
  readonly crystal: Material;
  readonly name: string;
  // The whole life, and where every hit has to stop now.
  readonly life: number;
  floor(): number;
  // Its anchor on the field, and how far the figure reaches above and below it.
  readonly at: { x: number; y: number };
  readonly extent: { headRise: number; footDrop: number };
  passives(): Set<string>;
  // `arena` marks what stands on the ground beside it as a part of the arena.
  figure(scene: Phaser.Scene, arena: <T extends Phaser.GameObjects.GameObject>(o: T) => T): Phaser.GameObjects.Container;
  plate(scene: Phaser.Scene, fontScale: number): Nameplate;
  opening(): string;
  // Once all of the fight stands.
  begin(host: BattleHost): void;
  action(): FoeAction;
  // After each hit, whichever side it landed on, when nobody has won or lost yet
  // by it: true when the opponent takes the moment and goes on itself.
  afterHit(life: number, carried: MoveClass | null, goOn: () => void, won: () => void): boolean;
  // What the summary of the fight says.
  lastLine(won: boolean): string;
}
