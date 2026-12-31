import { ANALYTIC_CORRECT_MULTIPLIER } from '../data/balance';
import {
  MOVES,
  SCREENING_CHANNELS,
  WORLD_CRYSTALS,
  allCrystals,
  canHost,
  combinableHybridResults,
  findMaterialByName,
} from '../data/materials';
import type { KondoCloud } from '../data/materials';
import type { Material, MaterialType, MoveClass } from '../data/types';
import { ABILITY_WEIGHT, ANALYTIC_SHARE, GUARDIAN_LIFE, GUARDIAN_POWER, LAB_POWER, LAB_SLOTS, NORMAL_POWER, ROAD_POWER, ROAD_SLOTS, ULTIMATE_SHARE, WRONG_ANSWER, tierOf, type QuantumEpoch } from './rules';

// How each of the ten mirages fights: which crystal it stands for, what it
// throws next, and what changes when one part of its life is gone. Without the
// scene, so that scripts/quantum-sim.mjs plays the same guardians as the game
// (guardianFight.ts puts them on the field).
//
// The next swing is always decided one swing ahead, since the bar of the guardian
// says it: every one of them can be answered by a player who reads it.

export type Place = 'road' | 'lab';

export interface Blow {
  moveId: string;
  // The quasiparticle it carries.
  carrying: MoveClass;
  // A level of Feynman, which counts like the one of the player.
  level: 0 | 1 | 2 | 3;
  ultraquantum: boolean;
  // What it does, as a share of the same attack thrown by the player.
  power: number;
  // What a right answer adds to an Analytic one, which a guardian never misses.
  bonus: number;
  // Where it is from: another world, one parent of a hybrid, or the impurity.
  origin?: { world?: number; crystal?: string };
}
// A swing in which the guardian gathers its Ultimate, and throws nothing.
export type Swing = { blow: Blow; gathers: boolean };

// What a new part of its life brings.
export interface Change {
  crystal?: Material;
  cloud?: KondoCloud;
  passive?: string;
  // The Ultimate that it was gathering is gone.
  scattered?: boolean;
}

// The crystal it stands for, one for each quantum epoch, of the session of its
// world.
const CRYSTALS: Record<number, readonly [string, string, string]> = {
  // The three worked examples of the session: a magnet, a charge density wave and
  // a superconductor.
  1: ['Nickel Oxide', 'Titanium Diselenide', 'Aluminum'],
  2: ['Graphene', 'Gallium Nitride', 'Tungsten'],
  3: ['Bi₂Te₃', 'Bismuthene', 'Jacutingaite'],
  4: ['Gallium Arsenide', 'Graphene', 'MnBi₂Te₄'],
  5: ['InAs/Al Majorana Wire', 'CrI₃/NbSe₂ Topological-SC Heterostructure', 'Fe/Pb Majorana Chain'],
  6: ['Manganese Oxide', 'Iron', 'Yttrium Iron Garnet'],
  7: ['Y₂BaNiO₅', 'Strontium Copper Borate', 'Herbertsmithite'],
  8: ['Cerium Cobalt Indide', 'YbRh₂Si₂', 'α-Ruthenium Trichloride'],
  9: ['Niobium Diselenide', 'GeTe', 'Fe(Te,Se)'],
  // Its session has no material of its own, so it is a hybrid of World 10.
  10: ['Twisted Bilayer Graphene', 'Twisted Bilayer MoTe₂', '1T/1H-TaS₂ Heterostructure'],
};

export const slotsAt = (place: Place) => (place === 'road' ? ROAD_SLOTS : LAB_SLOTS);

// The life of one slot.
export function slotLife(world: number, epoch: QuantumEpoch, place: Place, difficulty: number): number {
  const [first, last] = GUARDIAN_LIFE[tierOf(difficulty)][place === 'road' ? epoch : 'lab'];
  return Math.round(first + ((last - first) * (world - 1)) / 9);
}

// What a wrong answer gives back, in parts of its life.
export const givenBack = (place: Place, difficulty: number): number => WRONG_ANSWER[tierOf(difficulty)][place];

// The passives that Franklin has, one after the other. Each of them can be seen in
// what the next hit does.
const PASSIVES_OF: Record<Place, readonly string[]> = {
  road: ['edgeCurrent', 'lastScattering', 'fullReflection'],
  // Without Full Reflection: a hit of the player is larger here than the player's
  // own life, so one that comes back would end the fight by chance.
  lab: ['edgeCurrent', 'anyonEcho', 'lastScattering', 'fractionalGuard'],
};

// The crystals whose impurity Anderson may have, each with one quasiparticle that
// few others can host.
const IMPURITIES = ['Niobium', 'Herbertsmithite', 'Strontium Copper Borate', 'Barium Titanate', 'Bismuthene', 'Cerium Cobalt Indide', 'MnBi₂Te₄', 'Graphene'];

const ULTIMATES = ['ultimateMeteor', 'ultimateNova', 'ultimateCataclysm'];
const ANALYTIC = 'maelstrom';

const crystal = (name: string): Material => WORLD_CRYSTALS[10]!.find((m) => m.name === name) ?? findMaterialByName(name)!;
// The attack that says most about a crystal: the one that is not a phonon.
const signature = (m: Material) => m.moves.find((id) => MOVES[id].class !== 'phonon') ?? m.moves[0];

export class GuardianPlan {
  crystal: Material;
  passives: string[] = [];
  next!: Swing;
  private slot = 0;
  // How many swings it has had.
  private swings = 0;
  private readonly parents: Material[];
  private readonly impurity: Material;
  private lastWorld = 0;

  constructor(
    readonly world: number,
    private readonly epoch: QuantumEpoch,
    readonly place: Place,
    // The crystal of the player, whose weakness Anderson's impurity finds.
    player: MaterialType,
    // The multiplier of the difficulty.
    private readonly difficulty: number,
    private readonly rng: () => number = Math.random
  ) {
    this.crystal = crystal(CRYSTALS[world][epoch - 1]);
    const fused = combinableHybridResults(allCrystals()).find(({ result }) => result.name === this.crystal.name);
    this.parents = fused ? [fused.parentA, fused.parentB] : [];
    // One that its own crystal cannot host, nor that of the player, and that a
    // cloud can hold.
    const finds = (name: string) => {
      const { class: carried } = MOVES[signature(findMaterialByName(name)!)];
      return !canHost(this.crystal.type, carried) && !canHost(player, carried) && SCREENING_CHANNELS[carried].length > 0;
    };
    this.impurity = findMaterialByName(this.pick(IMPURITIES.filter(finds)) ?? IMPURITIES[0])!;
    this.decide();
  }

  private pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.rng() * list.length)];
  }

  // Whether an attack that has nothing special is thrown in its ultraquantum form.
  // On the road none is in the first quantum epoch, every second one in the second,
  // and all of them in the third, like the attacks of the wild crystals.
  private plainIsQuantum(): boolean {
    return this.place === 'lab' || this.epoch === 3 || (this.epoch === 2 && this.swings % 2 === 1);
  }

  private basic(moveId: string, more: Partial<Blow> = {}): Blow {
    const blow = { moveId, carrying: MOVES[moveId].class, level: 0 as const, ultraquantum: this.plainIsQuantum(), power: 1, bonus: 1, ...more };
    const power = !blow.ultraquantum ? NORMAL_POWER[this.epoch] : this.place === 'lab' ? LAB_POWER : ROAD_POWER[this.epoch];
    return { ...blow, power: blow.power * power * ABILITY_WEIGHT[this.world] * GUARDIAN_POWER[tierOf(this.difficulty)][this.place === 'road' ? this.epoch : 'lab'] };
  }

  // Decides the swing that comes next.
  private decide() {
    const all = this.crystal.moves;
    const n = this.swings;
    let gathers = false;
    let blow = this.basic(this.pick(all));
    switch (this.world) {
      case 1: // Noether: every second attack in its ultraquantum form, and always the same two.
        blow = this.basic(all[n % 2], n % 2 ? { ultraquantum: true } : {});
        break;
      case 2: {
        // Bloch: the attack of a crystal of another world, another one each time.
        const worlds = [1, 3, 4, 5, 6, 7, 8, 9].filter((w) => w !== this.lastWorld);
        this.lastWorld = this.pick(worlds);
        const from = this.pick(WORLD_CRYSTALS[this.lastWorld]!.filter((m) => MOVES[signature(m)].class !== 'phonon'));
        blow = this.basic(signature(from), { origin: { world: this.lastWorld, crystal: from.name } });
        break;
      }
      case 4: // Landau: two steps, and the third is an ultraquantum Analytic attack.
        if (n % 3 === 2) blow = this.basic(ANALYTIC, { carrying: MOVES[signature(this.crystal)].class, ultraquantum: true, power: ANALYTIC_SHARE, bonus: ANALYTIC_CORRECT_MULTIPLIER });
        break;
      case 5: {
        // Majorana: one half and then the other.
        const half = this.parents[n % 2];
        blow = this.basic(this.pick(half.moves), { origin: { crystal: half.name } });
        break;
      }
      case 6: {
        // Anderson: every second attack is the one of the impurity. Few crystals host
        // it, so in the second quantum epoch the ultraquantum ones are his own.
        const own = this.place === 'road' && this.epoch === 2 ? { ultraquantum: n % 2 === 0 } : {};
        blow = n % 2 ? this.basic(signature(this.impurity), { origin: { crystal: this.impurity.name }, ...own }) : this.basic(this.pick(all), own);
        break;
      }
      case 7: // Feynman: one more level for each part that is gone.
        blow = { ...blow, level: Math.min(3, this.slot) as Blow['level'] };
        break;
      case 10: // Skłodowska-Curie: an attack, a swing to gather, and the Ultimate.
        if (n % 3) {
          blow = this.basic(ULTIMATES[Math.floor(n / 3) % ULTIMATES.length], { carrying: MOVES[signature(this.crystal)].class, power: ULTIMATE_SHARE });
          gathers = n % 3 === 1;
        }
        break;
    }
    this.next = { blow, gathers };
  }

  // Where Landau stands on his ladder of three.
  get step(): number {
    return (this.swings % 3) + 1;
  }

  // The swing it has now; the one after it is decided.
  take(): Swing {
    const now = this.next;
    this.swings += 1;
    const { blow } = now;
    this.decide();
    // What was gathered is what is thrown.
    if (now.gathers) this.next = { blow, gathers: false };
    return now;
  }

  // Another part of its life begins, the first one with the fight, and an earlier
  // one again after a wrong answer. `last` is the
  // quasiparticle of the last attack that hit it.
  begin(slot: number, last: MoveClass | null): Change {
    const taken = slot > this.slot;
    this.slot = slot;
    const change: Change = {};
    if (this.world === 3 && slot > 0) {
      // Dresselhaus: another crystal, of another type.
      const others = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((w) => WORLD_CRYSTALS[w]!).filter((m) => m.type !== this.crystal.type && m.type !== 'insulator' && MOVES[signature(m)].class !== 'phonon');
      change.crystal = this.crystal = this.pick(others);
    }
    if (this.world === 8) {
      // Kondo: the cloud that fits what hit it last. What no cloud can screen makes
      // the anomalous one.
      const channels = last ? SCREENING_CHANNELS[last] : (['spin'] as const);
      change.cloud = channels[0] ?? 'anomalous';
    }
    if (this.world === 9) {
      const list = PASSIVES_OF[this.place];
      change.passive = list[slot % list.length];
      this.passives = [change.passive];
    }
    if (this.world === 10 && taken && !this.next.gathers && MOVES[this.next.blow.moveId].power >= 100) {
      // The light that was gathered goes with the part that was taken.
      change.scattered = true;
      this.swings += (3 - (this.swings % 3)) % 3;
      this.decide();
    }
    if (this.world === 3 || this.world === 7) this.decide();
    return change;
  }
}

