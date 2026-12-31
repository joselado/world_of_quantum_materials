// The numbers of the Ultraquantum edition, played out: three reference players,
// one for each difficulty tier, walk the ten ultraquantum worlds in the three
// quantum epochs, fight by fight with the real formulas (src/data/balance.ts,
// src/ultraquantum/rules.ts) and the real mirages
// (src/ultraquantum/guardianPlan.ts). `npm run balance-sim` runs it after the
// original game.
//
// For each world it prints the chance to win a wild fight when the player
// arrives, what the player has bought by then, and the fights that the world
// took. A build that does not win often enough goes on farming the world, up to
// its patience. Beside them stand one try at the mirage of the road, when the
// player reaches it, at the golem and at a golem that is made of a hybrid, when the
// world is left, and, after World 10 of the third quantum epoch, at the ten
// guardians of the last Lab: the chance to win and the rounds it takes.
//
// What the model takes for granted:
// - A player enters with the statistics, the levels and the Ultimates that the
//   same build of balance-sim has at the end of Epoch 3.
// - A build answers an ordering question right with `ordering`, any other with
//   `accuracy`, and has the type advantage over a wild with `advantage`.
// - At the end of the third quantum epoch it answers with `prepared`.
// - It enters the state as soon as the meter holds something. It asks for a
//   question in each round while the meter is under 70%, or only when the meter
//   runs out if it is more often wrong than right, and it throws what has the
//   largest expected damage.
// - A wild's attack has the advantage over the player 4 times in 10.
// - Against a guardian and a golem the crystals are real ones, and the player has
//   one with the type advantage with `advantage`. M.Sc. and Ph.D. have Amorphous
//   Halo and Diffraction Shadow there, in their ultraquantum forms from the second
//   quantum epoch on.
// - A guardian asks the ordering questions of its world, answered right with
//   `ordering` on the road and with `prepared` in the last Lab. One that comes back
//   in the same fight is answered right with KNOWN, since the panel has shown its
//   order. A right one costs it its next swing, and what a wrong one gives back is
//   that of the tier.
// - A move has one form at a time. Of the Analytic attacks and the Ultimates, which
//   can carry the same quasiparticle, the player keeps one normal beside the
//   ultraquantum one, and its ordinary attack has only the ultraquantum form.
// - The clouds of the player are left out, so the real one has more than this one.

import { build } from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qwm-quantum-sim-'));
const file = path.join(dir, 'rules.mjs');
// The crystals take their colours from Phaser, which does not load outside a
// browser. The fights ask for no colour.
const noPhaser = {
  name: 'no-phaser',
  setup(b) {
    b.onResolve({ filter: /^phaser$/ }, () => ({ path: 'phaser', namespace: 'none' }));
    b.onLoad({ filter: /.*/, namespace: 'none' }, () => ({
      contents: 'const c = { color: 0, r: 0, g: 0, b: 0, brighten: () => c, darken: () => c };\nexport default { Display: { Color: { IntegerToColor: () => c, HexStringToColor: () => c, ValueToColor: () => c, RGBToHSV: () => ({ h: 0, s: 0, v: 0 }), HSVToRGB: () => c, GetColor: () => 0 } } };',
    }));
  },
};
await build({
  stdin: { contents: "export * from './src/data/materials';\nexport * from './src/data/passives';\nexport * from './src/data/balance';\nexport * from './src/ultraquantum/rules';\nexport * from './src/ultraquantum/guardianPlan';\nexport * from './src/ultraquantum/lastPlan';\nexport * from './src/ultraquantum/orderingQuestions';", resolveDir: root, loader: 'ts' },
  bundle: true,
  plugins: [noPhaser],
  format: 'esm',
  outfile: file,
  logLevel: 'error',
});
const game = await import(pathToFileURL(file).href);
fs.rmSync(dir, { recursive: true, force: true });
// The two attacks that the edition adds, as src/ultraquantum/moves.ts does.
game.MOVES.maelstrom = { class: 'phonon', power: game.MAELSTROM_POWER };
game.MOVES.ultimateCataclysm = { class: 'phonon', power: game.CATACLYSM_POWER };

const FIGHTS = 600;
const WALK = 6; // the wild fights that one walk through a world brings
const ENEMY_ADVANTAGE = 0.4;
const ENEMY_POWER = 10;
const QUIZ = [0.6, 1.5];
// A question that was asked before in the same fight: the panel has shown its order.
const KNOWN = 0.97;

const BUILDS = [
  { id: 'B.Sc.', tier: 'bsc', stat: 81, ordering: 0.4, prepared: 0.65, accuracy: 0.5, advantage: 0.35, ultimates: false, patience: 40 },
  { id: 'B.Sc. (fewer points)', tier: 'bsc', stat: 45, ordering: 0.4, prepared: 0.65, accuracy: 0.5, advantage: 0.35, ultimates: false, patience: 40 },
  { id: 'M.Sc.', tier: 'msc', stat: 42, ordering: 0.65, prepared: 0.8, accuracy: 0.75, advantage: 0.75, ultimates: true, patience: 30 },
  { id: 'Ph.D.', tier: 'phd', stat: 42, ordering: 0.9, prepared: 0.92, accuracy: 0.95, advantage: 0.95, ultimates: true, patience: 40 },
];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The attacks a player can choose from, with what each does before the type
// advantage. An Analytic one doubles or halves with its question, an Ultimate
// needs three right answers.
function attacksOf(player, build) {
  const level = 3;
  const mult = game.MOVE_LEVEL_MULTIPLIERS;
  const list = [
    { kind: 'basic', power: 10 * mult[level], uq: false },
    { kind: 'analytic', power: 10 * mult[level], uq: false },
  ];
  if (build.ultimates) list.push({ kind: 'ultimate', power: 100 * mult[level], uq: false });
  for (const kind of ['basic', 'analytic', 'ultimate']) if (player.owned[kind] !== undefined) list.push({ kind, power: (kind === 'ultimate' ? 100 : 10) * mult[player.owned[kind]], uq: true });
  return list;
}
const answered = (kind, accuracy) => (kind === 'basic' ? 1 : kind === 'analytic' ? 2 * accuracy + 0.5 * (1 - accuracy) : accuracy ** 3);

// What stands against the player. `left` is what a hit can take now, `ways`
// the quasiparticles it can be hit with and what guards it against each,
// `strikes` its next swing, and `takes` a hit that landed, with true for the end
// of the fight and `back` for what a passive sends back.
function wildFoe(rng, player, build, world, epoch) {
  const roll = game.rollEncounterFactor(rng);
  const base = game.quantumEnemyStats(world, epoch, game.DIFFICULTY_MULTIPLIERS[build.tier]);
  let life = Math.round(game.wildHpForWorld(world) * roll) * game.lifeFactor(epoch);
  const advantage = rng() < build.advantage;
  return {
    stats: Object.fromEntries(Object.entries(base).map(([k, v]) => [k, Math.min(game.MAX_STAT, v * roll)])),
    attackMult: QUIZ[rng() < build.accuracy ? 1 : 0],
    left: () => life,
    ways: () => [{ advantage }],
    strikes: () => ({ power: ENEMY_POWER, uq: rng() < game.wildAttackChance(epoch), advantage: rng() < ENEMY_ADVANTAGE }),
    takes: (damage) => (life -= damage) <= 0,
  };
}

// The crystal of the player against one that it knows: with the chance of the
// type advantage one that has it.
function crystalAgainst(rng, build, foe) {
  const some = (list) => list[Math.floor(rng() * list.length)];
  const all = game.allCrystals();
  const good = all.filter((m) => hosted(m.type).some((c) => !game.canHost(foe.type, c)));
  return rng() < build.advantage && good.length ? some(good) : some(all);
}
const CLASSES = [...new Set(game.ORDINARY_MOVE_IDS.map((id) => game.MOVES[id].class))];
const hosted = (type) => CLASSES.filter((c) => game.canHost(type, c));
const SCREEN = 1 - game.SCREEN_REDUCTION_BY_LEVEL[0];

// A mirage, played by the plan that the game plays (guardianPlan.ts).
function guardianFoe(rng, player, build, world, epoch, place) {
  const stats = game.quantumEnemyStats(world, epoch, game.DIFFICULTY_MULTIPLIERS[build.tier]);
  const mine = crystalAgainst(rng, build, new game.GuardianPlan(world, epoch, place, 'insulator', 1, rng).crystal);
  const plan = new game.GuardianPlan(world, epoch, place, mine.type, game.DIFFICULTY_MULTIPLIERS[build.tier], rng);
  const slots = game.slotsAt(place);
  const each = game.slotLife(world, epoch, place, game.DIFFICULTY_MULTIPLIERS[build.tier]);
  const back = game.givenBack(place, game.DIFFICULTY_MULTIPLIERS[build.tier]);
  const questions = game.ORDERING_QUESTIONS.filter((q) => q.world === world).length;
  let asked = 0;
  let slot = 0;
  let life = each;
  let cloud = null;
  let last = null;
  const begin = () => {
    const change = plan.begin(slot, last);
    if (change.cloud) cloud = { kind: change.cloud, turns: 3 };
  };
  begin();
  const has = (id) => plan.passives.includes(id);
  // On the road its cloud and its passives are normal ones.
  const holds = (uq) => place === 'lab' || !uq;
  return {
    stats,
    attackMult: 1,
    left: () => life,
    ways: () =>
      hosted(mine.type).map((carried) => {
        const advantage = !game.canHost(plan.crystal.type, carried);
        const guard = (uq) => {
          if (!holds(uq)) return 1;
          const screened = cloud && game.SCREENING_CHANNELS[carried].includes(cloud.kind) ? SCREEN : 1;
          return screened * (has('edgeCurrent') && advantage ? 0.75 : 1) * (has('fractionalGuard') ? game.FRACTIONAL_GUARD_DAMAGE_MULT : 1) * (world === 5 || world === 10 ? game.HYBRID_AURA_DAMAGE_MULT : 1);
        };
        return { carried, advantage, guard, reflects: (uq) => holds(uq) && has('fullReflection') };
      }),
    strikes: () => {
      const { blow, gathers } = plan.take();
      if (cloud && --cloud.turns <= 0) cloud = null;
      if (gathers) return null;
      return {
        power: game.MOVES[blow.moveId].power * blow.power * blow.bonus * game.MOVE_LEVEL_MULTIPLIERS[blow.level] * (world === 5 || world === 10 ? game.HYBRID_AURA_ATTACK_MULT : 1),
        uq: blow.ultraquantum,
        advantage: !game.canHost(mine.type, blow.carrying),
      };
    },
    takes: (damage, way, uq) => {
      if (holds(uq) && has('fullReflection') && rng() < game.FULL_REFLECTION_CHANCE) return { back: damage };
      last = way.carried;
      life -= damage;
      if (life <= 0 && holds(uq) && has('lastScattering') && life + damage > 1) life = 1;
      if (life > 0) return false;
      // None comes twice before all have been asked.
      if (rng() < (asked++ >= questions ? KNOWN : place === 'lab' ? build.prepared : build.ordering)) slot++;
      else {
        const earlier = Math.min(slot, Math.max(0, back - 1));
        life = Math.round(Math.min(1, back) * each);
        slot -= earlier;
        if (earlier) begin();
        return false;
      }
      if (slot >= slots) return true;
      life = each;
      begin();
      return { skips: true };
    },
  };
}

// The golem at the end of a world, and in World 10 the three stages of the boss.
//
// `made` is the material of a golem that stands anywhere else, which has one
// stage in every world.
function golemFoe(rng, player, build, world, epoch, made) {
  const stats = game.quantumEnemyStats(world, epoch, game.DIFFICULTY_MULTIPLIERS[build.tier]);
  const pick = (list) => list[Math.floor(rng() * list.length)];
  let form = made ?? (world === 9 || world === 10 ? pick(game.allCrystals()) : game.WORLD_RIVALS[world]);
  const mine = crystalAgainst(rng, build, form);
  let stage = 1;
  const whole = game.golemLife(world, epoch);
  let life = whole * (world === 10 && !made ? game.STAGE_LIFE[1] : 1);
  // A golem made of a hybrid has its Hybrid Aura.
  const aura = !!made && game.builtInPassiveIds(made).includes('hybridAura');
  const boss = world === 10 && !made;
  return {
    stats,
    attackMult: 1,
    left: () => life,
    ways: () => hosted(mine.type).map((carried) => ({ carried, advantage: !game.canHost(form.type, carried), guard: () => (aura ? game.HYBRID_AURA_DAMAGE_MULT : 1) })),
    strikes: () => {
      const all = boss && stage === 2 ? game.ORDINARY_MOVE_IDS.filter((id) => game.canHost(mine.type, game.MOVES[id].class)) : boss && stage === 3 ? game.ORDINARY_MOVE_IDS.filter((id) => !game.canHost(mine.type, game.MOVES[id].class)) : boss ? game.WORLD_RIVALS[10].moves : form.moves;
      const move = game.MOVES[pick(all)];
      return { power: move.power * game.GOLEM_POWER[epoch] * game.tierPower(game.DIFFICULTY_MULTIPLIERS[build.tier]) * (aura ? game.HYBRID_AURA_ATTACK_MULT * game.HYBRID_GOLEM_SHARE : boss ? game.BOSS_SHARE : 1), uq: true, advantage: !game.canHost(mine.type, move.class) };
    },
    takes: (damage, way) => {
      life -= damage;
      if (life > 0) {
        if (boss && stage === 1) form = pick(game.allCrystals().filter((m) => game.canHost(m.type, way.carried)));
        return false;
      }
      if (!boss || stage === 3) return true;
      stage++;
      life = whole * game.STAGE_LIFE[stage];
      form = stage === 2 ? mine : pick(game.allCrystals());
      return false;
    },
  };
}

const FOES = { wild: wildFoe, guardian: (...a) => guardianFoe(...a, 'road'), lab: (...a) => guardianFoe(...a, 'lab'), golem: golemFoe, hybrid: (rng, ...a) => golemFoe(rng, ...a, game.WORLD_CRYSTALS[10][Math.floor(rng() * game.WORLD_CRYSTALS[10].length)]) };

export function fight(rng, player, build, world, epoch, meter, kind = 'wild') {
  const life = game.lifeFactor(epoch);
  const foe = FOES[kind](rng, player, build, world, epoch);
  const enemy = foe.stats;
  const me = { quantumness: player.stat, velocity: player.stat, correlation: player.stat };
  const bar = game.wildHpForWorld(world);
  let hp = bar;
  let inState = false;
  const size = game.meterSize(player.coherence);
  const attacks = attacksOf(player, build);
  const cost = (kind) => game.ATTACK_COST[kind] * (player.form ? game.QUANTUM_FORM_SHARE : 1);
  const hit = (from, to, power, mismatch, mult) =>
    game.resolveHitDamage({ attackerStats: from, defenderStats: to, power, mismatch, mismatchMultiplier: 2, attackMult: mult, bonusMultiplier: 1, screenedMult: 1, fractionalGuardMult: 1, critRng: rng, varianceRng: rng }).damage;
  // What Franklin's passives leave of a hit. Their ultraquantum forms come with
  // the second quantum epoch.
  const guarded = kind !== 'wild' && build.ultimates;
  const armour = (uq, advantage) => (guarded && (!uq || epoch > 1) ? game.FRACTIONAL_GUARD_DAMAGE_MULT * (advantage ? 0.75 : 1) : 1);
  const fast = player.stat >= enemy.velocity;
  const swings = Math.min(game.MAX_MULTI_HIT, Math.max(1, Math.floor(fast ? player.stat / enemy.velocity : enemy.velocity / player.stat)));
  const slots = [...Array(swings).fill(fast), !fast];
  const end = (won, round) => ({ won, meter: Math.max(0, meter), round, inState });
  // A right answer to a question of the guardian costs it its next swing.
  let skips = false;
  for (let round = 1; round <= 60; round++) {
    let used = false;
    // The menu is open before the first swing of the round, also when the enemy
    // moves first, so the state and the question of the round come before it. A
    // wrong answer costs the next swing of the player.
    let lost = false;
    const enter = () => {
      if (inState || meter <= 0) return;
      inState = true;
      hp *= life;
    };
    enter();
    if (meter < (build.ordering > 0.5 ? size * 0.7 : cost('basic') + size * game.ROUND_SHARE)) {
      if (rng() >= build.ordering) lost = true;
      else {
        meter = Math.min(size, meter + size * game.ANSWER_SHARE);
        enter();
      }
    }
    for (const mine of slots) {
      if (inState) used = true;
      if (!mine) {
        if (skips) {
          skips = false;
          continue;
        }
        const blow = foe.strikes();
        if (blow) hp -= hit(enemy, me, blow.power * armour(blow.uq, blow.advantage) * (blow.uq ? game.attackFactor(epoch, blow.advantage) : 1), blow.advantage, 1);
        if (hp <= 0) return end(false, round);
        continue;
      }
      if (lost) {
        lost = false;
        continue;
      }
      let best = null;
      // In the state a move is thrown in the form chosen at Noether alone.
      const now = attacks.filter((a) => (a.uq ? inState && meter >= cost(a.kind) : !(inState && a.kind === 'basic' && player.owned.basic !== undefined)));
      const hard = game.energyFactor(me.quantumness) / game.lifetimeFactor(enemy.correlation);
      for (const a of now)
        for (const way of foe.ways()) {
          const force = a.power * (a.uq ? game.attackFactor(epoch, way.advantage) : 1) * (way.guard ? way.guard(a.uq) : 1);
          let worth = Math.min(foe.left(), force * hard * (way.advantage ? 2 : 1) * foe.attackMult) * answered(a.kind, build.accuracy);
          // The passive stands under the bar, so a hit that would take half of the
          // player's own life when it comes back is thrown only when nothing else does
          // a fair part of it.
          if (way.reflects?.(a.uq) && force * hard > hp / 2) worth /= 4;
          // Of two that do the same, the one that is thrown for less.
          const price = a.uq ? cost(a.kind) : 0;
          if (!best || worth > best.worth + 1e-9 || (worth > best.worth - 1e-9 && price < best.price)) best = { ...a, way, force, worth, price };
        }
      if (best.uq) meter -= cost(best.kind);
      const k = best.kind;
      const bonus = k === 'basic' ? 1 : k === 'analytic' ? (rng() < build.accuracy ? 2 : 0.5) : rng() < build.accuracy ** 3 ? 1 : 0;
      if (!bonus) continue;
      const done = foe.takes(hit(me, enemy, best.force * bonus, best.way.advantage, foe.attackMult), best.way, best.uq);
      if (done === true) return end(true, round);
      if (done?.skips) skips = true;
      if (done?.back) hp -= done.back;
      if (hp <= 0) return end(false, round);
    }
    if (used && !player.elastic) meter -= size * game.ROUND_SHARE;
    if (inState && meter <= game.HAIR) {
      meter = 0;
      inState = false;
      hp /= life;
    }
  }
  return end(false, 60);
}

function chance(player, build, world, epoch, kind = 'wild') {
  const rng = mulberry32(world * 100 + epoch);
  let won = 0;
  let rounds = 0;
  let meter = game.meterSize(player.coherence) / 2;
  for (let i = 0; i < FIGHTS; i++) {
    const r = fight(rng, player, build, world, epoch, meter, kind);
    // Wild fights follow one another. The others begin with a filled half.
    if (kind === 'wild') meter = r.meter;
    rounds += r.round;
    if (r.won) won++;
  }
  return { rate: won / FIGHTS, rounds: rounds / FIGHTS };
}

// The last fight (src/ultraquantum/lastFight.ts), stage after stage, with what the
// player has at the end of the third quantum epoch.
const LAST_ADVANTAGE = { 1: 0.7, 2: 0.45, 3: 0.75 };
const LAST_ENEMY_ADVANTAGE = { 1: 0.4, 2: 0.6, 3: 0.65 };
export function lastFight(rng, player, build) {
  const factor = game.lifeFactor(3);
  const enemy = game.quantumEnemyStats(10, 3, game.DIFFICULTY_MULTIPLIERS[build.tier]);
  const me = { quantumness: player.stat, velocity: player.stat, correlation: player.stat };
  const bar = game.wildHpForWorld(10) * factor;
  const size = game.meterSize(player.coherence);
  const cost = (kind) => game.ATTACK_COST[kind] * (player.form ? game.QUANTUM_FORM_SHARE : 1);
  const attacks = attacksOf(player, build).filter((a) => a.uq);
  const hit = (from, to, power, mismatch) =>
    game.resolveHitDamage({ attackerStats: from, defenderStats: to, power, mismatch, mismatchMultiplier: 2, attackMult: 1, bonusMultiplier: 1, screenedMult: 1, fractionalGuardMult: 1, critRng: rng, varianceRng: rng }).damage;
  const fast = player.stat >= enemy.velocity;
  const swings = Math.min(game.MAX_MULTI_HIT, Math.max(1, Math.floor(fast ? player.stat / enemy.velocity : enemy.velocity / player.stat)));
  let meter = size;
  let rounds = 0;
  let asked = 0;
  const plan = new game.LastPlan(rng);
  for (const stage of [1, 2, 3]) {
    plan.begin();
    const whole = game.rivalHpForWorld(10) * factor * game.LAST_LIFE[stage];
    const least = whole * game.LAST_THRESHOLD[stage];
    let [foe, hp, found, skips] = [whole, bar, 0, false];
    const seen = Array.from({ length: 10 }, () => new Set());
    const last = Array(10).fill(-1);
    for (let round = 1; ; round++) {
      if (round > 250) return { won: false, stage, rounds, asked };
      rounds++;
      const start = foe;
      let used = false;
      for (const mine of [...Array(swings).fill(fast), !fast]) {
        if (!mine) {
          if (skips) {
            skips = false;
            continue;
          }
          for (let i = 0; i < (stage === 2 ? 3 : 1); i++) {
            const swing = plan.take(stage === 2 ? i : null);
            const adv = rng() < LAST_ENEMY_ADVANTAGE[stage];
            if (swing.gathers) continue;
            hp -= hit(enemy, me, (swing.moveId ? game.MOVES[swing.moveId].power : 9) * swing.power * game.attackFactor(3, adv) * game.LAST_STRENGTH[stage] * game.LAST_TIER[build.tier], adv);
            if (hp <= 0) return { won: false, stage, rounds, asked };
          }
          continue;
        }
        if (stage < 3 && !used && meter < size * 0.35) {
          used = true;
          if (rng() >= build.ordering) continue;
          meter = Math.min(size, meter + size * game.ANSWER_SHARE);
        }
        const adv = rng() < LAST_ADVANTAGE[stage];
        const able = attacks.filter((a) => stage === 3 || meter >= cost(a.kind));
        if (!able.length) continue;
        const a = able.map((x) => ({ ...x, worth: x.power * answered(x.kind, build.accuracy) })).sort((x, y) => y.worth - x.worth)[0];
        if (stage < 3) meter -= cost(a.kind);
        const bonus = a.kind === 'basic' ? 1 : a.kind === 'analytic' ? (rng() < build.accuracy ? 2 : 0.5) : rng() < build.accuracy ** 3 ? 1 : 0;
        const did = bonus ? hit(me, enemy, a.power * bonus * game.attackFactor(3, adv), adv) : 0;
        if (stage < 3) foe -= did;
        else if (did >= least) {
          const pool = Array.from({ length: game.LAST_POOL[build.tier] }, (_, q) => q).filter((q) => q !== last[found]);
          const q = pool[Math.floor(rng() * pool.length)];
          const right = rng() < (seen[found].has(q) ? KNOWN : build.prepared);
          seen[found].add(q);
          last[found] = q;
          asked++;
          found = right ? found + 1 : 0;
          if (right) {
            hp = Math.min(bar, hp + bar * game.LAST_MEND);
            skips = true;
          }
          if (found === game.LAST_QUESTIONS) return { won: true, stage, rounds, asked };
        }
        if (foe <= 0) break;
      }
      if (stage < 3 && !player.elastic) meter -= size * game.ROUND_SHARE;
      meter = Math.max(0, meter);
      if (foe <= 0) break;
      if (start - foe < least) foe = start;
    }
  }
}

// What is bought next, in the order of the road: the world that opens it, the
// price, and what it does.
const statPrice = (p) => 3 * game.statUpgradeCost(p.stat, 'velocity');
const upgrade = (kind, share = 1) => game.UPGRADE_PRICE[kind].qumatessence * share;
const LADDER = [
  { name: 'UQ basic', world: 1, price: () => 2 * upgrade('basic'), do: (p) => (p.owned.basic = 0) },
  { name: 'Coherence 10', world: 1, price: (p) => coherencePrice(p, 10), do: (p) => (p.coherence = 10) },
  { name: 'UQ crystal', world: 3, price: () => game.FORM_COST, do: (p) => (p.form = true) },
  { name: 'UQ analytic', world: 4, price: () => 2 * upgrade('analytic'), do: (p) => (p.owned.analytic = 0) },
  { name: 'Coherence 25', world: 5, price: (p) => coherencePrice(p, 25), do: (p) => (p.coherence = 25) },
  { name: 'levels', world: 7, price: () => 6 * (upgrade('analytic') / 2), do: (p) => (p.owned.analytic = 3) },
  { name: 'Elastic', world: 9, price: () => game.ELASTIC_SCATTERING_COST, do: (p) => (p.elastic = true) },
  { name: 'UQ Ultimate', world: 10, price: () => 2 * upgrade('ultimate'), do: (p) => (p.owned.ultimate = 0), needs: (b) => b.ultimates },
  { name: 'Coherence 60', world: 10, price: (p) => coherencePrice(p, 60), do: (p) => (p.coherence = 60) },
  { name: 'Ultimate levels', world: 10, price: () => 6 * (upgrade('ultimate') / 2), do: (p) => (p.owned.ultimate = 3), needs: (b) => b.ultimates },
];
function coherencePrice(p, to) {
  let sum = 0;
  for (let c = p.coherence; c < to; c++) sum += game.statUpgradeCost(c, 'correlation');
  return sum;
}

function spend(p, build, reached) {
  for (;;) {
    const next = LADDER.find((s) => !p.bought.includes(s.name) && s.world <= reached && (!s.needs || s.needs(build)));
    if (next && p.purse >= next.price(p)) {
      p.purse -= next.price(p);
      next.do(p);
      p.bought.push(next.name);
      continue;
    }
    // One half of what is earned goes into the statistics while something is
    // being saved for.
    if (p.stat < game.MAX_STAT && p.purse >= statPrice(p) && (!next || p.purse >= next.price(p) / 2)) {
      p.purse -= statPrice(p);
      p.stat++;
      continue;
    }
    return;
  }
}

export function run() {
  for (const build of BUILDS) {
    const p = { stat: build.stat, coherence: 1, owned: {}, form: false, elastic: false, purse: 0, bought: [] };
    console.log(`\n${build.id}: ordering questions ${Math.round(build.ordering * 100)}% right, others ${Math.round(build.accuracy * 100)}%, type advantage ${Math.round(build.advantage * 100)}%`);
    console.log(['QE', 'World', 'enemy', 'on arrival', 'rounds', 'fights', 'at the end', 'mirage', 'golem', 'hybrid golem', 'stats', 'bought'].join('\t'));
    let reached = 0;
    for (const epoch of [1, 2, 3]) {
      let total = 0;
      for (let world = 1; world <= 10; world++) {
        const before = p.bought.length;
        const first = chance(p, build, world, epoch);
        // The guardian stands in the middle of the walk, and the golem at its end.
        const other = {};
        const meet = (kind, as = build) => {
          const { rate, rounds } = chance(p, as, world, epoch, kind);
          other[kind] = `${Math.round(rate * 100)}% ${rounds.toFixed(0)}r`;
        };
        reached = Math.max(reached, world);
        let fights = 0;
        let now = first;
        // Half of the walk comes before the guardian in its middle.
        while (fights < WALK || (now.rate < 0.6 && fights < build.patience)) {
          p.purse += now.rate * game.quantumStake(world, epoch);
          fights++;
          // Nothing that this guardian opens is there yet when it is fought.
          if (fights === WALK / 2) meet('guardian');
          if (fights >= WALK / 2) spend(p, build, reached);
          if (fights >= WALK) now = chance(p, build, world, epoch);
        }
        total += fights;
        meet('golem');
        meet('hybrid');
        const stat = game.quantumEnemyStats(world, epoch, game.DIFFICULTY_MULTIPLIERS[build.tier]).velocity;
        console.log([epoch, world, stat.toFixed(0), `${Math.round(first.rate * 100)}%`, first.rounds.toFixed(1), fights, `${Math.round(now.rate * 100)}%`, other.guardian, other.golem, other.hybrid, p.stat, p.bought.slice(before).join(', ') || '-'].join('\t'));
      }
      console.log(`Quantum epoch ${epoch}: ${total} wild fights`);
    }
    const lab = Array.from({ length: 10 }, (_, i) => chance(p, build, i + 1, 3, 'lab'));
    console.log(`Last Lab, World 1 to 10: ${lab.map(({ rate, rounds }) => `${Math.round(rate * 100)}% ${rounds.toFixed(0)}r`).join(', ')}`);
    const rng = mulberry32(7);
    const tries = Array.from({ length: FIGHTS }, () => lastFight(rng, p, build));
    const share = (f) => `${Math.round((100 * tries.filter(f).length) / FIGHTS)}%`;
    const mean = (f, of = tries) => (of.reduce((sum, t) => sum + f(t), 0) / Math.max(1, of.length)).toFixed(0);
    const won = tries.filter((t) => t.won);
    console.log(`The last fight, one try: won ${share((t) => t.won)}, ended in stage 1 ${share((t) => !t.won && t.stage === 1)}, in stage 2 ${share((t) => !t.won && t.stage === 2)}, in stage 3 ${share((t) => !t.won && t.stage === 3)}. A won one takes ${mean((t) => t.rounds, won)} rounds and ${mean((t) => t.asked, won)} questions.`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) run();
