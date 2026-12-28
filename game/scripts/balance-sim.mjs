// Difficulty-curve simulator: walks three reference player builds (B.Sc.,
// M.Sc., Ph.D. -- see BUILDS below) through worlds 1-10 and reports, per
// (build, world), how their qumatessence economy and battle stats stack up
// against that world's ordinary wilds and gating rival. Built to answer one
// question: does move/guardian progression (Feynman leveling, quiz bonuses,
// Franklin passives, Dresselhaus's transmutation, Skłodowska-Curie's
// Ultimates, ...) actually keep pace with `enemyStatsForWorld`'s two-phase
// stat curve (gentle through worlds 1-3, steeper from world 4 on -- see that
// function's own comment in data/balance.ts for the exact rates), or does the
// gap widen past what a reasonably-played character can close.
//
// Two data sources, both read live from the actual game code rather than
// hand-copied, so this script can't silently drift from the game it's
// modeling:
//   1. Static tables (MOVES, MOVE_COMPATIBILITY, WORLD_CRYSTALS,
//      WORLD_RIVALS, PASSIVES, the flat guardian-ability costs) -- read via
//      the TypeScript compiler API's AST-literal parsing, the same approach
//      (and several of the same helpers) as `gen-docs.mjs` uses, since
//      materials.ts pulls in Phaser (art/colors.ts) at module scope and
//      can't be imported directly into Node.
//   2. Live formulas (stat growth, shop/leveling costs, battle stakes, the
//      core damage formula) -- `data/balance.ts` is plain TypeScript with no
//      Phaser dependency, so it's transpiled with `ts.transpileModule` and
//      imported for real, so this script always runs the exact math the
//      game runs, never a hand-copied duplicate.
//
// Run via `npm run balance-sim` (game/package.json) or `node
// scripts/balance-sim.mjs` directly.
//
// ---------------------------------------------------------------------
// MODELING ASSUMPTIONS (read this before trusting a number below)
// ---------------------------------------------------------------------
// - B.Sc. stays in its starting Silicon ('semiconductor') form for the
//   entire run (`transmutes: false`, BUILDS below) -- a deliberate choice,
//   not an accident of a Silicon-locked model: a "low effort" character
//   never spends a guardian visit on Dresselhaus's transmutation panel at
//   all. The dividing line for which systems it touches is *ongoing
//   engagement*, not price: it never uses anything quiz-gated or
//   plan-ahead (Feynman's streak-gated leveling, Landau's per-use
//   Analytic questions, Skłodowska-Curie's 3-question Ultimates,
//   Dresselhaus's transmute-then-reshop play, Kondo's re-cast-every-fight
//   buffs), but it does buy the game's one genuinely fire-and-forget
//   upgrade when losing from world 9 on: Franklin's Diffraction Shadow
//   (data/passives.ts's fractionalGuard -- pay once, permanently active,
//   zero further interaction; see its own PASSIVES comment), exactly the
//   kind of purchase a low-effort player makes precisely *because* it
//   never needs touching again. Silicon only hosts 'electron'/'phonon', so
//   the only ordinary shop move it ever buys is Tunnel Strike (Electron
//   Pulse); its Analytic/Ultimate moves (it never owns any in practice)
//   would tune to whichever TUNABLE_MOVE_CLASSES entry Silicon can host
//   mismatches the most of the current world's wild pool
//   (`bestMismatchClass` below -- for Silicon this always resolves to
//   'electron', since 'phonon' is universally hostable and never
//   mismatches anything).
// - M.Sc. and Ph.D. both transmute-and-shop (`transmutes: true`): from
//   world 3 onward (the world Dresselhaus is first met), `maybeTransmuteAndShop`
//   is the central "transmute into a form that hosts a class this world's
//   opponents don't, then buy that class from Noether's own form-gated
//   shop" play (DESIGN.md's Dresselhaus section) -- treated as ordinary,
//   expected-tier play for M.Sc., not something only Ph.D.-level
//   optimization would bother with. It searches every non-hybrid crystal
//   from worlds 1 through min(world, 9) -- everything a build reaching this
//   world has already fought its way past -- plus staying in its current
//   form, crossed with every not-yet-owned SHOP_MOVE_IDS entry that
//   candidate form can host (plus "buy nothing new"), and commits to
//   whichever affordable (form, purchase) combination maximizes summed
//   wild-pool-plus-rival margin *against this world's own opponents* (max HP
//   is never part of what a candidate form changes -- it's purely a function
//   of the current world, `wildHpForWorld`, the same for every form) and
//   free-retuning every
//   owned Analytic move (paying ULTIMATE_CLASS_UNLOCK_COST again per
//   Ultimate move whose new class isn't already unlocked for it) to
//   whichever TUNABLE_MOVE_CLASSES entry that candidate can host mismatches
//   the most of that world's own wild pool. A newly-bought shop move stays
//   owned forever after (mirrors the real game's global `unlockedMoves`)
//   even once the build later transmutes elsewhere -- it just goes back to
//   being unusable until a form that hosts its class again is worn (see the
//   next bullet). World 10's own wild pool is entirely hybrid-recipe
//   results, which Dresselhaus never offers (matches the real panel's own
//   `!isHybridMaterial` filter), so the accumulation stops at world 9 and
//   never draws candidates from world 10 itself. This idealizes away the
//   real panel's "last 3 defeated" candidate window (it offers every member
//   of the accumulated pool, not just the 3 most recently beaten) on the
//   assumption that a build grinding wins across many worlds can
//   selectively re-fight whichever species it wants into that window before
//   visiting Dresselhaus -- a reasonable idealization for a build that
//   actively uses this strategy, not a realistic one for a build that never
//   bothers (B.Sc.).
// - A build's actually-usable attack moves are its owned moves intersected
//   with what its *current* form's own MOVE_COMPATIBILITY entry hosts
//   (mirrors `getBattleMoves`'s own intersection, keyed off each move's
//   static `class`, not whatever an Analytic/Ultimate move happens to be
//   tuned to -- tuning only changes the mismatch check, never usability).
//   This is a no-op for Silicon-locked B.Sc. (Tunnel Strike's fixed
//   'electron' class stays hostable throughout), but matters for a
//   transmuted M.Sc./Ph.D.: wearing a form with no 'electron' channel
//   (insulator/insulatingMagnet/quantumSpinLiquid/ferroelectric/multiferroic)
//   makes Tunnel Strike unusable until it transmutes somewhere that hosts
//   it again -- Phonon Beam-based Analytic/Ultimate moves stay usable
//   regardless of form (their static class is 'phonon', hosted everywhere),
//   and a class-specific shop move bought while wearing one form (e.g.
//   Magnon Wave, bought as an insulatingMagnet) goes the same way: usable
//   only while the current form still hosts that class.
// - Each build maps to its own real in-game Settings difficulty tier
//   (`tier` on each BUILDS entry -- 'bsc'/'msc'/'phd', data/settings.ts's
//   DifficultyTier), scaling `enemyStatsForWorld` by that tier's own
//   `DIFFICULTY_MULTIPLIERS` entry (`activeDifficultyMultiplier`, set once
//   per `simulateBuild` run) -- M.Sc.'s is 1, so it alone reproduces the raw
//   unscaled curve; B.Sc./Ph.D. verify their own eased/tightened tiers, not
//   just their own spend/accuracy strategy against the M.Sc. curve.
// - When a build wants a purchase it can't currently afford while genuinely
//   losing the world it's on (`farmIfStuck`, gated on the worse of that
//   world's own wild-fight and rival-fight margin), it farms qumatessence
//   from the highest earlier world it can still currently beat
//   (`safestClearedWorld`) instead of just giving up -- the same thing a
//   real player can do by walking back through an earlier world's own door,
//   no guardian tools needed. Drawn from the same per-world grind-patience
//   budget as `findWinsNeeded`'s current-world grind (next bullet), never
//   an unbounded bail-out on top of it.
// - Grinding patience is itself an effort-tier trait, so each build carries
//   its own `grindCap`: one per-world budget of extra wild wins, spent by
//   both `findWinsNeeded`'s current-world grind and `farmIfStuck`'s
//   earlier-world farming (tracked in `state.grindWinsThisWorld`, reset
//   each world). The budget is sized in full corridor re-walks, priced
//   from the game's own map generation rather than a bare guess:
//   OverworldScene.generateMap rolls one wild encounter per corridor row
//   at the Settings station's default density, so a fresh corridor holds
//   ~(GRID_H - 1) * DEFAULT_ENCOUNTER_DENSITY ~= 6 wild fights (both
//   values read live from the game source -- see the grind-patience
//   section below), and grinding N wins means re-walking the whole
//   ~50-row corridor about N/6 times. B.Sc. tolerates ~2 extra re-walks
//   per world (a real low-effort player pushes on or stalls rather than
//   lapping a corridor all evening), M.Sc. ~4, Ph.D. GRIND_CAP (50 wins,
//   ~8.5 re-walks -- grinding is exactly what a high-optimization player
//   does happily, so its patience is bounded by the model's own hard
//   anti-runaway ceiling rather than by temperament). A world whose rival
//   isn't beatable within the budget is reported grind-capped, a direct
//   signal that build would actually stall there in real play.
// - Opponent Stats (Quantumness/Velocity/Correlation) come from
//   `enemyStatsForWorld(world, activeDifficultyMultiplier)` for both an
//   ordinary wild and that world's rival, unmodeled roll aside: in the real game (BattleScene.create) an
//   ordinary wild's stats (and its max HP) additionally get one shared
//   +/-15% `rollEncounterFactor` roll per encounter, which this script
//   doesn't simulate -- `enemyStatsForWorld`'s own unrolled value is that
//   roll's expected value (mean 1.0), the same "expected value, not a
//   stochastic per-fight roll" treatment every other random effect here
//   gets (see below). A rival never rolls at all, in the game or in this
//   script -- max HP (`rivalHpForWorld` vs. an ordinary wild's
//   `wildHpForWorld`) and type/moveset are what actually differ between a
//   wild and its world's rival.
// - "An ordinary wild fight" for a world is the average over that world's
//   *entire* wild pool (`getWildPool`'s own worlds-1-9 merge rule is
//   replicated below), not one hand-picked species -- both the player's
//   chosen move's damage and the enemy's own average damage are averaged
//   across every pool member, weighted equally per crystal (matching
//   `Phaser.Utils.Array.GetRandom` picking uniformly among a crystal's own
//   moves).
// - A World 1 opponent, wild or rival, throws only its phonon-class moves
//   while every stat of the player is below PHONON_ONLY_STAT_CEILING, in the
//   ten-world run and whenever a build farms World 1 (`opponentPool`).
// - World 10's rival is its three stages (`finaleStages`), each on its own bar
//   from `finaleStageHp` and each met by a player at full HP, the refill
//   between stages included. Its margin and its rounds are those of the worst
//   stage, and it counts as beatable only if all three are. Stage 1 opens as
//   the player's own type and after every landed hit becomes a compound that
//   hosts the class just used; stage 2 has the player's type and throws the
//   ordinary moves the build owns and its form hosts, unleveled, and never an
//   Analytic one; stage 3 is a random compound of the whole roster and throws
//   only classes the player's type cannot host -- with the two Analytic moves
//   from Epoch 2 on (as stage 1), and nothing but Ultimates in Epoch 3.
//   The kill rounds of stages 1 and 3 follow the form hit by hit, with an
//   Ultimate counted by its casts, in every epoch. What stays simplified:
//     - the build throws the move that takes most off the bar at the form that
//       stands. It does not plan ahead, for instance a phonon first, which
//       every type hosts, to draw a form the next move is mismatched on;
//     - both Analytic moves carry one class, chosen against World 10's wilds,
//       and nothing is retuned for the finale or between its stages;
//     - "never the compound worn now" is left out of the draw of a form;
//     - Spin Screening is up from the first slot and costs no slot, as in
//       every other fight here.
// - Epoch 3's stage 3 throws an Ultimate that is lethal from full on every
//   slot, so no stat answers it. M.Sc. and Ph.D. buy what DESIGN.md section 6
//   names for it when they reach it: Last Scattering with its three slots, and
//   an unleveled Restoring Cloud (nextPostGamePurchase). Under it
//   an opponent with one swing a round never ends the fight, and one with two
//   does (`pairingHolds`); the cloud costs one player slot in every four
//   rounds. It is used in that fight only, although it would hold against any
//   rival that swings once a round. The other answer, Full Reflection under an
//   Anomalous Cloud, is not modeled. B.Sc. does not cast clouds, by the
//   definition of that build, so it has no answer to this stage.
// - The finale is the one fight that is also played out slot by slot, with
//   every roll of the game (`finaleWinChance`, 2000 attempts on their own
//   seeded stream), for the chance that one attempt wins all three stages.
//   That chance is reported and drives no decision of a build. The search for
//   the wins a world needs stops at a margin of zero on hits that never crit,
//   so in Epoch 1 a build can meet the finale at less than even odds with its
//   grind patience unspent: the chance is that of a build that did not farm
//   for the finale, not a ceiling.
// - World 9's rival has no fixed type (`getRival(9, ...)` rolls one of
//   `RIVAL_9_TYPES` uniformly at battle time) -- its moveset is the rolled
//   type's own decohered signature move plus Phonon Beam (`RIVAL_9_MOVES`,
//   `rival9Golem`) and its max HP is `rivalHpForWorld(9)`
//   regardless of which type gets rolled (world-driven, not per-species), so
//   both the player's own outgoing-mismatch term and the rival's incoming
//   damage are averaged across `RIVAL_9_TYPES`' 8 members.
// - The final reported figures (the per-build tables) are *expected
//   values*, not one stochastic playthrough: each hit is run through the
//   real `resolveHitDamage` HIT_SAMPLES times with the seeded RNG and
//   averaged, rather than rolled once, and the pre-battle quiz / Analytic
//   2x-or-0.5x / Ultimate 3-for-3-or-nothing gates are folded in as their
//   accuracy-weighted expected multiplier (`quizAttackMult`/
//   `analyticBonusMult`/`ultimateBonusMult` below) rather than simulated as
//   individual pass/fail rolls. The pre-battle quiz counts against wilds
//   only, since a rival fight has no such question. Feynman-leveling attempts are charged their
//   *expected* cost to succeed (`feynmanLevelCost(...) / accuracy^streak`)
//   rather than modeling individual failed attempts. Two other things run
//   the same `resolveHitDamage` formula but through a frozen, non-random hit
//   (`frozenHitDamage`: crit never lands, since crit chance is capped at 0.5
//   and the frozen crit roll is 1; damage variance resolves to exactly its
//   1.0 midpoint) instead of the seeded RNG -- Dresselhaus's own
//   transmutation search above, and the per-world "how many wins does this
//   build need" search below. Neither one ever advances the seeded RNG
//   stream, so re-running this script reproduces the same final table
//   regardless of how many candidate forms/win-counts either search tries
//   along the way.
// - Quiz accuracy is one flat per-build rate, deliberately not varied per
//   question: every quiz in the game (the pre-battle encounter question,
//   Landau's per-use Analytic check, Feynman's leveling streaks,
//   Skłodowska-Curie's Ultimate triple) is a two-option choice -- one
//   correct answer shuffled against one authored-to-be-plausible
//   distractor (OverworldScene.showEncounter) -- so 0.5 is exactly
//   chance, the floor even a player who never reads the prompt achieves,
//   which is what pins B.Sc. there. And data/quiz.ts carries no
//   per-question difficulty metadata at all, so an accuracy model that
//   varied by question would run on invented numbers rather than read
//   ones -- a flat rate is the finest model the actual game data can
//   ground. Ph.D.'s 0.95 (rather than a literal 1.0) reflects that the
//   pool spans all ten worlds' course content with distractors built on
//   genuinely subtle distinctions (thermodynamic vs zero-temperature
//   limit, and so on): even a player who has mastered the course misreads
//   occasionally, and a literal 1.0 matters most exactly where it's least
//   plausible -- the Ultimate's all-3-or-nothing gate (accuracy^3) and
//   Feynman's tier-3 8-streak (cost / accuracy^8), both of which a flat
//   1.0 would model as risk-free.
// - Every build picks its best currently-usable move each fight
//   (`bestPlayerHit` maximizes expected damage over the owned set) --
//   deliberately NOT varied by effort tier: BattleScene's own move menu
//   (moveButtonContent) prints every move's effective power ("Pwr N") and
//   an explicit "!!2x" tag whenever that move would mismatch the current
//   opponent, so taking the best hit means reading the annotated menu the
//   game itself provides, not memorizing MOVE_COMPATIBILITY -- at every
//   effort level, "tap the biggest number" and per-fight-optimal coincide
//   for the kits these builds actually own (B.Sc.'s two-move kit most
//   trivially: Tunnel Strike out-damages Thermal Fluctuation whether or
//   not the mismatch bonus lands).
// - "Let me pass" (the free wild-encounter skip, OverworldScene.
//   showEncounter) is folded into the income model rather than simulated
//   per encounter: a build fights exactly the wild fights its own grind
//   search solves for and implicitly passes every other encounter it
//   meets, so encounter avoidance is already maximal for every build --
//   and, symmetrically, no build banks income beyond what its own
//   purchase logic asked for. That undercounts a completionist Ph.D.'s
//   real bankroll (a human who fights every encounter on the way through
//   arrives richer than the solved minimum), the same deliberate-
//   undercount treatment as its Franklin passive switching below.
// - "Rounds-to-kill"/"rounds-to-die" come from each side's average
//   per-hit damage times its hits-per-round (the Velocity-ratio rule,
//   `floor(ratio)` capped at [1, MAX_MULTI_HIT]), not a turn-by-turn battle log.
//   "Margin" is roundsToDie - roundsToKill: positive means the model
//   expects a win with that many rounds of slack, negative means the
//   model expects the enemy to win first.
// - Each build's "wins needed" for a world is solved for, not a fixed
//   input: starting from that world's carryover qumatessence balance, the
//   simulator grinds ordinary-wild wins (`battleStakeForWorld(world)`
//   qumatessence each) one at a time, re-running that build's own purchase
//   logic after each one, until the rival's expected margin turns
//   non-negative or a 50-win-per-world cap (`GRIND_CAP`) is hit. If the
//   rival becomes beatable within the cap, that many wins' worth of income
//   is applied for real (through the seeded, Monte-Carlo hit function)
//   before the reported wild/rival figures are computed. A world where even
//   the cap isn't enough gets *zero* applied income instead of the cap's
//   worth of it -- a build that can't clear the rival doesn't get to bank a
//   50-win windfall into worlds it didn't actually grind -- and is reported
//   as grind-capped, a direct signal that build would actually stall there
//   in real play rather than just take a costly loss and move on.
// - A rival fight's stake is double that world's ordinary stake, applied
//   symmetrically (win: +2x, lose: -2x floored at 0) -- confirmed against
//   `BattleScene.endBattle`'s actual `stake`/`newTokens` logic, not just
//   DESIGN.md's prose (which reads ambiguously enough to suggest an
//   unconditional payout on its own). Beating a world's rival is what
//   actually unlocks the way to the next world (same method, "Beating the
//   world's gating rival crystal is what actually unlocks... the way to the
//   next world"), so a build the model robustly expects to lose a rival
//   (a LOSE verdict, not just a fragile INCONCLUSIVE) is never walked past
//   that world -- `simulateBuild` stops there and every later world is
//   reported as unreached rather than simulated as if progress continued.
// - One Kondo self-buff can ever be *active* in battle at a time, and a
//   Franklin passive only runs inside a bought slot (PASSIVE_SLOT_COSTS,
//   three rungs; each passive takes one to three of them). This model buys
//   exactly the one slot Diffraction Shadow needs (franklinCost/buyFranklin
//   above) and never a second or third, and, outside Epoch 3's finale (see
//   above), never models the two situational passives (Last Scattering's 1-HP
//   floor, Full Reflection's three-in-ten bounce-back): every build that buys Franklin passives keeps
//   Diffraction Shadow (flat incoming-damage reduction) active rather than
//   switching per fight -- the simplest defensive baseline, and a deliberate
//   undercount of Ph.D.'s real ceiling (a human could buy more slots and
//   hold several, or switch to Satellite Reflection or Amorphous Halo when
//   more valuable). Kondo is treated the same way: every build that buys
//   from him holds Spin Screening, active for the whole battle rather than
//   re-cast/ticked down turn by turn. That cloud halves only the incoming
//   attacks whose quasiparticle carries spin (SCREENING_CHANNELS), so an
//   enemy moveset with no spin-carrying move gets no reduction at all here
//   -- the same undercount as above, since a human would hold whichever of
//   the three actually matches what they are about to fight.
// - A printed WIN/LOSE verdict is only trusted at face value when it's
//   robust: each fight's margin is recomputed twice more, once with the
//   player's best hit at -15%/the enemy's average hit at +15% (the model's
//   own worst case for the player) and once with the mirrored +15%/-15%
//   (its best case) -- the same ±15% band `resolveHitDamage`'s own damage
//   variance draws from every hit, and roughly the size of a single crit
//   swinging one hit in a short fight. If that swing flips which side the
//   margin favors, the row prints INCONCLUSIVE instead of a flat call.

//
// After the ten worlds, each build that cleared them is carried through the
// two post-game epochs (data/balance.ts's Epoch) and a second report says
// how much leveling each one asks for. That pass has its own assumptions,
// stated above simulatePostGame.

import ts from 'typescript';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const gameDir = path.resolve(__dirname, '..');

// --- AST parsing helpers (mirrors gen-docs.mjs's own, see that file's own
// header comment for why this reads source text instead of importing it) ---

function parseFile(relPath) {
  const filePath = path.join(gameDir, relPath);
  const text = fs.readFileSync(filePath, 'utf8');
  const sf = ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  return sf;
}

function findTopLevelConst(sf, name) {
  for (const stmt of sf.statements) {
    if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        if (decl.name.getText(sf) === name && decl.initializer) return decl.initializer;
      }
    }
  }
  throw new Error(`const ${name} not found in ${sf.fileName}`);
}

function evalNode(node, sf) {
  if (ts.isStringLiteralLike(node)) return node.text;
  if (ts.isNumericLiteral(node)) return Number(node.text);
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
  if (ts.isArrayLiteralExpression(node)) return node.elements.map((el) => evalNode(el, sf));
  if (ts.isObjectLiteralExpression(node)) {
    const out = {};
    for (const prop of node.properties) {
      if (!ts.isPropertyAssignment(prop)) continue;
      const key = prop.name.getText(sf).replace(/^['"]|['"]$/g, '');
      out[key] = evalNode(prop.initializer, sf);
    }
    return out;
  }
  if (ts.isCallExpression(node)) {
    return { __call: node.expression.getText(sf), args: node.arguments.map((a) => evalNode(a, sf)) };
  }
  if (ts.isNewExpression(node)) {
    return { __new: node.expression.getText(sf), args: (node.arguments ?? []).map((a) => evalNode(a, sf)) };
  }
  if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node) || ts.isSatisfiesExpression(node)) return evalNode(node.expression, sf);
  if (ts.isIdentifier(node) && node.text === 'undefined') return undefined;
  throw new Error(`balance-sim: don't know how to read a ${ts.SyntaxKind[node.kind]} node: ${node.getText(sf)}`);
}

// No `maxHp` here -- crystal() takes no HP argument at all (no Material
// carries intrinsic HP; every defender's max HP is resolved live from the
// current world instead, see defendersFor below).
function crystalFromCall(call) {
  const [name, type, moves] = call.args;
  return { name, type, moves };
}

// WORLD_RIVALS entries are normally a crystal(...) call like every
// WORLD_CRYSTALS entry (crystalFromCall handles that shape), but
// WORLD_RIVALS[10] ("The Adapted") is a plain object literal instead (its own
// comment in materials.ts explains why: a placeholder type/color that isn't
// meant to run through crystal()'s TYPE_LOOK-derived look). Only {name, type,
// moves} are ever read by this script either way.
function materialFromEvaluated(val) {
  if (val && val.__call) return crystalFromCall(val);
  return { name: val.name, type: val.type, moves: val.moves };
}

// --- Static data: materials.ts -------------------------------------------

const materialsSf = parseFile('src/data/materials.ts');

const MOVES = evalNode(findTopLevelConst(materialsSf, 'MOVES'), materialsSf);
const ANALYTIC_MOVE_IDS = evalNode(findTopLevelConst(materialsSf, 'ANALYTIC_MOVE_IDS'), materialsSf);
const ULTIMATE_MOVE_IDS = evalNode(findTopLevelConst(materialsSf, 'ULTIMATE_MOVE_IDS'), materialsSf);
const GOLEM_MOVE_IDS = evalNode(findTopLevelConst(materialsSf, 'GOLEM_MOVE_IDS'), materialsSf);
const MOVE_COMPATIBILITY = evalNode(findTopLevelConst(materialsSf, 'MOVE_COMPATIBILITY'), materialsSf);
const SCREENING_CHANNELS = evalNode(findTopLevelConst(materialsSf, 'SCREENING_CHANNELS'), materialsSf);
const PLAYER_MATERIAL = evalNode(findTopLevelConst(materialsSf, 'PLAYER_MATERIAL'), materialsSf);
const RIVAL_9_TYPES = evalNode(findTopLevelConst(materialsSf, 'RIVAL_9_TYPES'), materialsSf);
const RIVAL_9_MOVES = evalNode(findTopLevelConst(materialsSf, 'RIVAL_9_MOVES'), materialsSf);
const TUNABLE_MOVE_CLASSES = evalNode(findTopLevelConst(materialsSf, 'TUNABLE_MOVE_CLASSES'), materialsSf);

const ULTIMATE_CLASS_UNLOCK_COST = evalNode(findTopLevelConst(materialsSf, 'ULTIMATE_CLASS_UNLOCK_COST'), materialsSf);
const BLOCH_DESTINATION_COST = evalNode(findTopLevelConst(materialsSf, 'BLOCH_DESTINATION_COST'), materialsSf);
const DRESSELHAUS_TRANSMUTE_COST = evalNode(findTopLevelConst(materialsSf, 'DRESSELHAUS_TRANSMUTE_COST'), materialsSf);
const ANDERSON_DOPE_COST = evalNode(findTopLevelConst(materialsSf, 'ANDERSON_DOPE_COST'), materialsSf);
const MAJORANA_FUSE_COST = evalNode(findTopLevelConst(materialsSf, 'MAJORANA_FUSE_COST'), materialsSf);
// Not spent by any modeled build, each for its own reason (extracted anyway
// so all five guardian-option costs live side by side, and so a future
// change that does model one starts from the live number, not a hand-copy):
// - Bloch's teleport is pure travel convenience -- it never touches a stat,
//   move, or matchup, so it has no place in a fight/economy model beyond a
//   trivial cost no archetype needs to be modeled skipping.
// - Anderson's doping borrows one move channel from a host without changing
//   form. Within this model its benefit is subsumed by the idealized
//   transmute-and-shop search (which already reaches any (form,
//   mismatch-class) combination and freely re-tunes Analytic/Ultimate
//   moves), so modeling it separately would only re-relax a constraint the
//   model already idealizes away -- a small undercount of M.Sc./Ph.D.'s
//   real flexibility, same family as the other deliberate undercounts in
//   the header comment.
// - Majorana's fusion mints hybrid forms, which Dresselhaus never offers and
//   no wild outside world 10 ever is -- modeling it would need
//   HYBRID_RECIPES plus each hybrid's own hosting rules for one or two
//   late-game worlds' worth of marginal advantage; left unmodeled as a
//   small, deliberate undercount of Ph.D.'s ceiling in worlds 9-10. The
//   same undercount covers Hybrid Aura (data/passives.ts's built-in passive,
//   HYBRID_AURA_ATTACK_MULT/HYBRID_AURA_DAMAGE_MULT): a fused player would
//   carry it, and no modeled build ever fuses. The *opponent's* side of it
//   is modeled, though -- every World 10 wild is a hybrid-recipe result
//   (WORLD_CRYSTALS[10] is exactly that set, content-lint's own invariant),
//   so each one hits harder and takes less there (`hybridAura` on the
//   defenders defendersFor builds); rivals never carry it, the Adapted
//   being a model of a material rather than a fused one.
void BLOCH_DESTINATION_COST;
void ANDERSON_DOPE_COST;
void MAJORANA_FUSE_COST;

const WORLD_CRYSTALS_RAW = evalNode(findTopLevelConst(materialsSf, 'WORLD_CRYSTALS'), materialsSf);
const WORLD_CRYSTALS = Object.fromEntries(
  Object.entries(WORLD_CRYSTALS_RAW).map(([world, calls]) => [Number(world), calls.map(crystalFromCall)])
);

const WORLD_RIVALS_RAW = evalNode(findTopLevelConst(materialsSf, 'WORLD_RIVALS'), materialsSf);
const WORLD_RIVALS = Object.fromEntries(
  Object.entries(WORLD_RIVALS_RAW).map(([world, val]) => [Number(world), materialFromEvaluated(val)])
);

// Kondo's self-buff moves and Noether's shop list are computed in
// materials.ts (`Object.values(MOVES).filter(...)`), not literal arrays --
// re-derive them from the already-parsed MOVES table the same way, rather
// than trying to AST-parse a filter expression.
const KONDO_MOVE_IDS = Object.values(MOVES)
  .filter((m) => m.class === 'screening')
  .map((m) => m.id);
const ORDINARY_MOVE_IDS = Object.keys(MOVES).filter(
  (id) => ![ANALYTIC_MOVE_IDS, ULTIMATE_MOVE_IDS, GOLEM_MOVE_IDS, KONDO_MOVE_IDS].some((ids) => ids.includes(id))
);
const SHOP_MOVE_IDS = ORDINARY_MOVE_IDS.filter((id) => id !== 'thermalFluctuation');

// getWildPool(world)'s own merge rule (data/materials.ts): world 9 also
// spawns every non-hybrid material from worlds 1-8, deduped by name. No
// world 1-8 crystal is ever a hybrid-recipe result (every one of those lives
// only in WORLD_CRYSTALS[10], per that table's own comment), so the
// isHybridMaterial exclusion getWildPool itself applies is a no-op for this
// merge and can be skipped without parsing HYBRID_RECIPES at all. World 10's
// own pool (below) *is* exactly the hybrid-recipe set, so it stays
// unmerged -- and is never offered by Dresselhaus (see `transmuteCandidates`).
function getWildPool(world) {
  const own = WORLD_CRYSTALS[world] ?? [];
  if (world !== 9) return own;
  const seen = new Set(own.map((m) => m.name));
  const fromEarlier = [];
  for (let w = 1; w <= 8; w++) {
    for (const m of WORLD_CRYSTALS[w] ?? []) {
      if (seen.has(m.name)) continue;
      seen.add(m.name);
      fromEarlier.push(m);
    }
  }
  return [...own, ...fromEarlier];
}

// Dresselhaus's own candidate pool for a world: every non-hybrid crystal
// from worlds 1 through min(world, 9) -- a build reaching world W has, by
// definition, already fought its way through every earlier world's own
// wilds, so all of them are fair game for the "last 3 defeated" window (see
// header comment on that idealization), not just the current world's own
// roster. World 10's own pool is entirely hybrid-recipe results Dresselhaus
// never offers (`!isHybridMaterial`), so it's excluded from the
// accumulation entirely rather than parsing HYBRID_RECIPES -- a build
// arriving at world 10 keeps drawing from worlds 1-9's own accumulated set.
function transmuteCandidates(world) {
  const upto = Math.min(world, 9);
  const seen = new Set();
  const out = [];
  for (let w = 1; w <= upto; w++) {
    for (const m of WORLD_CRYSTALS[w] ?? []) {
      if (seen.has(m.name)) continue;
      seen.add(m.name);
      out.push(m);
    }
  }
  return out;
}

function canHost(type, moveClass) {
  return (MOVE_COMPATIBILITY[type] ?? []).includes(moveClass);
}

// How many real compounds of each type the game holds, over the whole roster
// (allCrystals: every world's wild pool, World 10's hybrids included, deduped
// by name). It is what the World 10 rival draws its forms from.
const FORM_COUNTS = new Map();
{
  const seen = new Set();
  for (const m of Object.values(WORLD_CRYSTALS).flat()) {
    if (seen.has(m.name)) continue;
    seen.add(m.name);
    FORM_COUNTS.set(m.type, (FORM_COUNTS.get(m.type) ?? 0) + 1);
  }
}
// The chance of each type for one compound drawn uniformly among those whose
// type hosts `moveClass` -- 'phonon', which every type hosts, is the roster.
const formWeightsByClass = new Map();
function formWeights(moveClass) {
  if (!formWeightsByClass.has(moveClass)) {
    const hosts = [...FORM_COUNTS].filter(([type]) => canHost(type, moveClass));
    const total = hosts.reduce((n, [, count]) => n + count, 0);
    formWeightsByClass.set(moveClass, hosts.map(([type, count]) => ({ type, weight: count / total })));
  }
  return formWeightsByClass.get(moveClass);
}

// --- Static data: passives.ts ---------------------------------------------

const passivesSf = parseFile('src/data/passives.ts');
const PASSIVES = evalNode(findTopLevelConst(passivesSf, 'PASSIVES'), passivesSf);
const PASSIVE_SLOT_COSTS = evalNode(findTopLevelConst(passivesSf, 'PASSIVE_SLOT_COSTS'), passivesSf);

// What it costs this build to buy passive `id` from Franklin *and run it*:
// the passive's own price plus every slot rung still missing for it
// (PASSIVE_SLOT_COSTS, bought one at a time). Only Diffraction Shadow is
// ever run in this model (see the header), so only it pays for slots; every
// later passive is bought as an owned-but-idle purchase at its bare price,
// which is exactly what the game charges for one that isn't activated.
function franklinCost(state, id) {
  if (id !== 'fractionalGuard') return PASSIVES[id].cost;
  return PASSIVES[id].cost + missingSlotsCost(state, id);
}
function missingSlotsCost(state, id) {
  let cost = 0;
  for (let n = state.franklinSlots; n < PASSIVES[id].slots; n++) cost += PASSIVE_SLOT_COSTS[n];
  return cost;
}
function buyFranklin(state, id) {
  const cost = franklinCost(state, id);
  state.qumatessence -= cost;
  state.spentTotal += cost;
  state.franklinOwned.add(id);
  if (id === 'fractionalGuard') {
    state.franklinSlots = Math.max(state.franklinSlots, PASSIVES[id].slots);
    state.franklinActive = 'fractionalGuard';
  }
}

// --- Live formulas: data/balance.ts, transpiled and actually imported ----
// (never a hand-copied duplicate -- see this file's own header comment).

// Works for any module whose runtime imports are nil once type-only imports
// are elided: balance.ts's only import is `import type { Move, Stats } from
// './types'` (always elided by the compiler regardless of module settings)
// and settings.ts has no imports at all -- so each transpiled output has no
// runtime imports left to resolve, and can be written to a standalone temp
// file and imported directly rather than needing a data: URL's
// escaping/size concerns.
async function transpileAndImport(relPath) {
  const src = fs.readFileSync(path.join(gameDir, relPath), 'utf8');
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
    fileName: path.basename(relPath),
  });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qwm-balance-sim-'));
  const tmpFile = path.join(tmpDir, path.basename(relPath, '.ts') + '.mjs');
  fs.writeFileSync(tmpFile, outputText);
  const mod = await import(pathToFileURL(tmpFile).href);
  fs.rmSync(tmpDir, { recursive: true, force: true });
  return mod;
}

const balance = await transpileAndImport('src/data/balance.ts');
// Settings presets (data/settings.ts, also Phaser-free) -- read for the
// default encounter density the grind-patience budgets below are priced
// from, imported live like balance.ts rather than hand-copied.
const { DEFAULT_ENCOUNTER_DENSITY } = await transpileAndImport('src/data/settings.ts');

const {
  BASE_STAT,
  PHONON_ONLY_STAT_CEILING,
  enemyStatsForWorld,
  statUpgradeCost,
  shopCost,
  ANALYTIC_MOVE_COST,
  KONDO_CLOUD_COST,
  MOVE_LEVEL_MULTIPLIERS,
  MOVE_LEVEL_STREAKS,
  feynmanLevelCost,
  battleStakeForWorld,
  resolveHitDamage,
  MISMATCH_MULTIPLIER,
  EDGE_CURRENT_MISMATCH_MULT,
  FRACTIONAL_GUARD_DAMAGE_MULT,
  HYBRID_AURA_ATTACK_MULT,
  HYBRID_AURA_DAMAGE_MULT,
  wildHpForWorld,
  rivalHpForWorld,
  MAX_MULTI_HIT,
  DIFFICULTY_MULTIPLIERS,
  MAX_EPOCH,
  epochStatMultiplier,
  rivalsThrowAnalytic,
  rivalAnalyticChance,
  ANALYTIC_CORRECT_MULTIPLIER,
  ANALYTIC_WRONG_MULTIPLIER,
  QUANTUM_ULTIMATE_EPOCH,
  QUANTUM_ULTIMATE_CHANCE,
  finaleStageHp,
  ANYON_ECHO_FRACTION,
  LAST_SCATTERING_MIN_HP,
  STATUS_DURATION,
  restoringHealFraction,
} = balance;

// --- Seeded RNG (mulberry32) -- deterministic so re-running this script
// reproduces the same table, rather than a fresh Monte-Carlo sample every
// run. ----------------------------------------------------------------------

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HIT_SAMPLES = 120; // Monte-Carlo samples per (move, defender) pair averaged into one expected-damage figure

// One hit's damage, run through the real `resolveHitDamage` -- a "hit
// function" with this exact signature is threaded through every fight
// evaluation below instead of an `rng` parameter, so the same evaluation
// code can be driven either by the seeded Monte-Carlo sampler (the reported
// figures) or by a frozen, non-random hit (every search: Dresselhaus's
// transmutation choice, the per-world "how many wins" grind search, and the
// ±15% robustness check) without duplicating the fight-evaluation math for
// each. `makeMonteCarloHitFn` below is `avgHitDamage` folded into this
// shape; `frozenHitDamage` is the non-random one.
function makeMonteCarloHitFn(rng) {
  return (attackerStats, defenderStats, power, mismatch, mismatchMultiplier, attackMult, bonusMultiplier, screenedMult, fractionalGuardMult, hybridAuraAttackMult = 1, hybridAuraGuardMult = 1) => {
    let total = 0;
    for (let i = 0; i < HIT_SAMPLES; i++) {
      const { damage } = resolveHitDamage({
        attackerStats,
        defenderStats,
        power,
        mismatch,
        mismatchMultiplier,
        attackMult,
        bonusMultiplier,
        screenedMult,
        fractionalGuardMult,
        hybridAuraAttackMult,
        hybridAuraGuardMult,
        critRng: rng,
        varianceRng: rng,
      });
      total += damage;
    }
    return total / HIT_SAMPLES;
  };
}

// Never crits (`1 < chance` is false for any chance, and BASE_CRIT_CHANCE is
// well under 1 regardless) and always resolves damage variance to its exact 1.0 midpoint
// (`floatBetween(0.85, 1.15, 0.5) === 1.0`) -- runs the real
// `resolveHitDamage` like the Monte-Carlo path above, just with the RNG
// frozen so it can be called thousands of times (candidate forms x wins
// counts) without ever advancing the seeded stream the reported figures
// depend on for reproducibility.
function frozenHitDamage(attackerStats, defenderStats, power, mismatch, mismatchMultiplier, attackMult, bonusMultiplier, screenedMult, fractionalGuardMult, hybridAuraAttackMult = 1, hybridAuraGuardMult = 1) {
  return resolveHitDamage({
    attackerStats,
    defenderStats,
    power,
    mismatch,
    mismatchMultiplier,
    attackMult,
    bonusMultiplier,
    screenedMult,
    fractionalGuardMult,
    hybridAuraAttackMult,
    hybridAuraGuardMult,
    critRng: () => 1,
    varianceRng: () => 0.5,
  }).damage;
}

// Velocity-ratio multi-attack rule (DESIGN.md §4/BattleScene.currentHitOrder):
// the faster side swings floor(ratio) times, capped at MAX_MULTI_HIT; the
// slower side always swings exactly once.
function roundHits(playerVelocity, enemyVelocity) {
  if (playerVelocity >= enemyVelocity) {
    const ratio = playerVelocity / enemyVelocity;
    return { playerHits: Math.min(MAX_MULTI_HIT, Math.max(1, Math.floor(ratio))), enemyHits: 1 };
  }
  const ratio = enemyVelocity / playerVelocity;
  return { playerHits: 1, enemyHits: Math.min(MAX_MULTI_HIT, Math.max(1, Math.floor(ratio))) };
}

// --- Quiz/Analytic/Ultimate accuracy-weighted expected multipliers --------
// (OverworldScene.ts's QUIZ_CORRECT_MULTIPLIER/QUIZ_WRONG_MULTIPLIER = 1.5/
// 0.6 are plain scene-local consts, so they are mirrored here as literals;
// the Analytic pair lives in balance.ts and is imported above.)

const QUIZ_CORRECT_MULTIPLIER = 1.5;
const QUIZ_WRONG_MULTIPLIER = 0.6;

// Only a wild encounter asks the pre-battle question. A rival fight always
// starts at 1 (OverworldScene.showRivalEncounter's startBattle(rival, 1, true)).
function quizAttackMult(accuracy, defender) {
  if (defender.isRival) return 1;
  return accuracy * QUIZ_CORRECT_MULTIPLIER + (1 - accuracy) * QUIZ_WRONG_MULTIPLIER;
}
function analyticBonusMult(accuracy) {
  return accuracy * ANALYTIC_CORRECT_MULTIPLIER + (1 - accuracy) * ANALYTIC_WRONG_MULTIPLIER;
}
function ultimateBonusMult(accuracy) {
  return Math.pow(accuracy, 3); // all 3 questions correct or the hit whiffs for 0
}

// --- Player build state -----------------------------------------------

function newState(accuracy, grindCap) {
  return {
    qumatessence: 0,
    earnedTotal: 0,
    grindCap, // per-world budget of extra wild wins (this build's own grinding patience -- see header comment), shared by findWinsNeeded and farmIfStuck
    grindWinsThisWorld: 0, // wins already drawn from that budget in the current world, reset by simulateBuild at each world's start
    spentTotal: 0, // purchases only (moves, stat points, Dresselhaus/Ultimate retunes) -- rival-loss forfeitures are tracked separately, see lostToRivals
    lostToRivals: 0, // qumatessence forfeited on a lost rival fight (2x that world's stake, floored at the pre-loss balance)
    stats: { quantumness: BASE_STAT, velocity: BASE_STAT, correlation: BASE_STAT },
    statRotation: 0, // round-robins quantumness/velocity/correlation for builds that spend leftover currency on stats
    ownedMoves: new Set(['thermalFluctuation']),
    moveLevels: new Map(),
    tunedClass: new Map(), // ANALYTIC_MOVE_IDS/ULTIMATE_MOVE_IDS id -> MoveClass
    kondoOwned: false,
    kondoActive: false,
    franklinOwned: new Set(),
    franklinActive: null,
    franklinSlots: 0, // passive slots bought from Franklin (PASSIVE_SLOT_COSTS rungs)
    finalePairing: false, // Last Scattering, its three slots and Restoring Cloud, bought for Epoch 3's last stage (nextPostGamePurchase)
    accuracy,
    // The player's current crystal form (Dresselhaus's transmutation --
    // see header comment). Starts as Silicon/PLAYER_MATERIAL for every
    // build; only a `transmutes: true` build ever changes these. No
    // `playerMaxHp` here -- max HP is never intrinsic to a crystal form,
    // `evaluateFight`/`marginWithMultipliers` both read `wildHpForWorld(world)`
    // directly for whichever world a fight is being evaluated in instead.
    playerType: PLAYER_MATERIAL.type,
    playerFormName: PLAYER_MATERIAL.name,
    dresselhausUnlocked: new Set([PLAYER_MATERIAL.name]), // crystal names already paid DRESSELHAUS_TRANSMUTE_COST for (free to re-wear)
    ultimateClassUnlocked: new Map(), // ULTIMATE_MOVE_IDS id -> Set<MoveClass> already paid ULTIMATE_CLASS_UNLOCK_COST for
  };
}

// Deep-enough copy for the "what if" trials the grind-size search and
// Dresselhaus's transmutation search both run -- every mutable collection on
// `state` gets its own copy so a discarded trial can never leak a mutation
// into the real run.
function cloneState(state) {
  return {
    ...state,
    stats: { ...state.stats },
    ownedMoves: new Set(state.ownedMoves),
    moveLevels: new Map(state.moveLevels),
    tunedClass: new Map(state.tunedClass),
    franklinOwned: new Set(state.franklinOwned),
    franklinSlots: state.franklinSlots,
    dresselhausUnlocked: new Set(state.dresselhausUnlocked),
    ultimateClassUnlocked: new Map([...state.ultimateClassUnlocked].map(([id, classes]) => [id, new Set(classes)])),
  };
}

function moveLevel(state, moveId) {
  return state.moveLevels.get(moveId) ?? 0;
}
function effectivePower(state, moveId) {
  return MOVES[moveId].power * MOVE_LEVEL_MULTIPLIERS[moveLevel(state, moveId)];
}
// A tunable move's *mismatch* class -- falls back to 'phonon' if the class
// it's tuned to isn't hostable by the player's *current* form (mirrors
// materials.ts's getTunedMoveClass, e.g. after transmuting away from
// whatever form it was tuned under without retuning).
function moveClassFor(state, moveId) {
  if (ANALYTIC_MOVE_IDS.includes(moveId) || ULTIMATE_MOVE_IDS.includes(moveId)) {
    const assigned = state.tunedClass.get(moveId);
    return assigned && canHost(state.playerType, assigned) ? assigned : 'phonon';
  }
  return MOVES[moveId].class;
}
function bonusMultiplierFor(state, moveId) {
  if (ANALYTIC_MOVE_IDS.includes(moveId)) return analyticBonusMult(state.accuracy);
  if (ULTIMATE_MOVE_IDS.includes(moveId)) return ultimateBonusMult(state.accuracy);
  return 1;
}
// Attack-capable, currently-*usable* owned moves: excludes Kondo's
// self-buffs (deal no damage, never gated by MOVE_COMPATIBILITY at all) and,
// mirroring `getBattleMoves`'s own intersection, any move whose *static*
// class (MOVES[id].class -- always 'phonon' for an Analytic/Ultimate move,
// regardless of what it's tuned to) the player's current form can't host.
// A no-op for Silicon-locked B.Sc.; for a transmuted M.Sc./Ph.D. this is
// what makes Tunnel Strike (or any other class-specific shop move) drop out
// of the usable set in a form that doesn't host its class.
function ownedAttackMoves(state) {
  return [...state.ownedMoves].filter((id) => !KONDO_MOVE_IDS.includes(id) && canHost(state.playerType, MOVES[id].class));
}

const STAT_ROTATION = ['quantumness', 'velocity', 'correlation'];
function buyStatPoint(state) {
  const stat = STAT_ROTATION[state.statRotation % STAT_ROTATION.length];
  const cost = statUpgradeCost(state.stats[stat], stat);
  if (state.qumatessence < cost) return false;
  state.qumatessence -= cost;
  state.spentTotal += cost;
  state.stats[stat] += 1;
  state.statRotation += 1;
  return true;
}

// Defensive multipliers the *player* carries into a fight as the defender
// (an opponent never has Kondo/Franklin -- see DESIGN.md §5/CODEMAP.md).
function playerScreenedMult(state, moveClass) {
  // Unleveled base half (SCREEN_REDUCTION_BY_LEVEL[0]) -- see the header
  // comment on why buffs aren't leveled in this model, and on why the
  // modelled cloud is always the spin one.
  const screened = state.kondoActive && SCREENING_CHANNELS[moveClass].includes('spin');
  return screened ? 0.5 : 1;
}
function playerFractionalGuardMult(state) {
  return state.franklinActive === 'fractionalGuard' ? FRACTIONAL_GUARD_DAMAGE_MULT : 1;
}
function playerMismatchMultiplierAsDefender(state) {
  return state.franklinActive === 'edgeCurrent' ? EDGE_CURRENT_MISMATCH_MULT : MISMATCH_MULTIPLIER;
}

// The single TUNABLE_MOVE_CLASSES entry a given form can host that
// mismatches the most of a defender pool -- every other term in the damage
// formula (power/attackMult/bonusMultiplier/defenseFactor) is identical
// across every hostable class for a fixed move against a fixed pool, so
// maximizing mismatch *count* is exactly maximizing expected damage, not
// just a proxy for it. Backs both Dresselhaus's own choice of which class to
// retune into and Landau's/Skłodowska-Curie's own purchase-time tuning
// pick below. 'phonon' (never mismatches anything, but always hostable) is
// the guaranteed floor if nothing scores better.
function bestMismatchClass(type, pool) {
  let best = 'phonon';
  let bestCount = -1;
  for (const cls of TUNABLE_MOVE_CLASSES) {
    if (!canHost(type, cls)) continue;
    const count = pool.reduce((n, d) => n + (canHost(d.type, cls) ? 0 : 1), 0);
    if (count > bestCount) {
      bestCount = count;
      best = cls;
    }
  }
  return best;
}

// --- Fight evaluation --------------------------------------------------

// Player's best average damage-per-hit against one defender {type,
// hybridAura} (a hybrid defender softens every hit it takes by
// HYBRID_AURA_DAMAGE_MULT; the player never carries the aura here, see the
// header's Majorana bullet), maximized over every owned, currently-usable
// attack move -- for every
// effort tier, not just Ph.D.: BattleScene's move menu itself prints each
// move's effective power and a "!!2x" mismatch tag against the current
// opponent (moveButtonContent), so this pick models "tap the biggest number
// on the annotated menu", not memorized type-chart optimization. See header
// comment.
function bestPlayerHit(hitFn, state, playerStats, enemyStats, defender) {
  let best = 0;
  for (const moveId of ownedAttackMoves(state)) {
    const cls = moveClassFor(state, moveId);
    const mismatch = !canHost(defender.type, cls);
    const dmg = hitFn(
      playerStats,
      enemyStats,
      effectivePower(state, moveId),
      mismatch,
      MISMATCH_MULTIPLIER, // player is always the attacker here -- the opponent never softens mismatch (Amorphous Halo is player-only)
      quizAttackMult(state.accuracy, defender),
      bonusMultiplierFor(state, moveId),
      1,
      1,
      1,
      defender.hybridAura ? HYBRID_AURA_DAMAGE_MULT : 1
    );
    if (dmg > best) best = dmg;
  }
  return best;
}

// What an opponent rolls its own slots from: its whole moveset, except in
// World 1 while every stat of the player is below PHONON_ONLY_STAT_CEILING,
// where only its phonon-class moves are left (BattleScene.opponentAction, the
// wilds and the rival alike, in every epoch).
function opponentPool(playerStats, enemy) {
  if (enemy.world !== 1 || !Object.values(playerStats).every((v) => v < PHONON_ONLY_STAT_CEILING)) return enemy.moves;
  const phonons = enemy.moves.filter((id) => MOVES[id].class === 'phonon');
  return phonons.length > 0 ? phonons : enemy.moves;
}

// Enemy's average damage-per-hit against the player, averaged uniformly
// across the enemy's own moveset (Phaser.Utils.Array.GetRandom picks
// uniformly), factoring in the enemy's own Hybrid Aura if it is a hybrid
// (HYBRID_AURA_ATTACK_MULT on every hit it throws), whatever defensive
// buffs/passives the player currently holds and whichever form the player
// currently wears (mismatch as the defender).
//
// From Epoch 2 on a rival also throws the two Analytic moves, uniformly
// with its own (BattleScene.opponentAction): each carries the class of a
// uniformly rolled move of that same pool and resolves at its full-power
// multiplier with the epoch's chance, folded in here as the expected
// multiplier the way the player's own quiz gates are.
function avgEnemyHit(hitFn, state, playerStats, enemyStats, enemy) {
  const hit = (power, moveClass, bonusMultiplier) =>
    hitFn(
      enemyStats,
      playerStats,
      power,
      !canHost(state.playerType, moveClass),
      playerMismatchMultiplierAsDefender(state),
      1,
      bonusMultiplier,
      playerScreenedMult(state, moveClass),
      playerFractionalGuardMult(state),
      enemy.hybridAura ? HYBRID_AURA_ATTACK_MULT : 1,
      1
    );
  const pool = opponentPool(playerStats, enemy);
  let total = 0;
  for (const moveId of pool) total += hit(MOVES[moveId].power, MOVES[moveId].class, 1);
  let slots = pool.length;
  if (enemy.isRival && !enemy.isRecord && rivalsThrowAnalytic(activeEpoch)) {
    const chance = rivalAnalyticChance(activeEpoch);
    const bonus = chance * ANALYTIC_CORRECT_MULTIPLIER + (1 - chance) * ANALYTIC_WRONG_MULTIPLIER;
    for (const analyticId of ANALYTIC_MOVE_IDS) {
      let carried = 0;
      for (const sourceId of pool) carried += hit(MOVES[analyticId].power, MOVES[sourceId].class, bonus);
      total += carried / pool.length;
    }
    slots += ANALYTIC_MOVE_IDS.length;
  }
  const ordinary = total / slots;
  if (!enemy.castsUltimates) return ordinary;
  let cast = 0;
  for (const ultimateId of ULTIMATE_MOVE_IDS) {
    for (const sourceId of pool) cast += hit(MOVES[ultimateId].power, MOVES[sourceId].class, 1);
  }
  cast /= ULTIMATE_MOVE_IDS.length * pool.length;
  return QUANTUM_ULTIMATE_CHANCE * cast + (1 - QUANTUM_ULTIMATE_CHANCE) * ordinary;
}

// One fight's full evaluation against a single defender {type, maxHp,
// moves}. Neither side's max HP is intrinsic to a crystal any more (data/
// balance.ts's own comment) -- `defender.maxHp` is attached fresh by
// defendersFor below (wildHpForWorld/rivalHpForWorld, the defender's own
// un-rolled expected value, matching how BattleScene's own +/-15%
// rollEncounterFactor averages out over many fights), and the player's own
// max HP is always `wildHpForWorld(world)` for whichever world this fight is
// in, regardless of which form they're currently wearing (state.playerMaxHp
// is retired -- see newState's own comment).
// Set once per simulateBuild() run, from that build's own `tier` field --
// mirrors the real game reading data/settings.ts's DifficultyTier live off
// the registry (data/balance.ts's DIFFICULTY_MULTIPLIERS), just as a
// module-level value here since this script has no per-call state to thread
// it through otherwise (evaluateFight/marginWithMultipliers are called from
// many places, including from inside each build's own `spend()`).
let activeDifficultyMultiplier = 1;
// Which epoch (data/balance.ts's Epoch) the fights being evaluated are in:
// 1 for the ten-world run simulateBuild walks, raised by simulatePostGame for
// the two passes after it. Read wherever the game itself reads the epoch --
// the opponent's stat multiplier, what a rival throws, the stake.
let activeEpoch = 1;
function activeEnemyStats(world) {
  return enemyStatsForWorld(world, activeDifficultyMultiplier * epochStatMultiplier(activeEpoch));
}

// The post-game's rounds-to-kill, counted in casts rather than through the
// expected-multiplier fold bestPlayerHit uses. Past Epoch 1 a landed
// Ultimate is many times the bar it hits, so averaging its three-question
// gate into the damage would report a one-round kill for a move that lands
// only accuracy^3 of the time; here each move is asked how many landed
// casts the bar takes, an Ultimate needs 1/accuracy^3 casts per landed one,
// and the build throws whichever move gets there in the fewest rounds.
function castRoundsToKill(hitFn, state, playerStats, enemyStats, defender, playerHits) {
  let best = Infinity;
  for (const moveId of ownedAttackMoves(state)) {
    const isUltimate = ULTIMATE_MOVE_IDS.includes(moveId);
    const landed = hitFn(
      playerStats,
      enemyStats,
      effectivePower(state, moveId),
      !canHost(defender.type, moveClassFor(state, moveId)),
      MISMATCH_MULTIPLIER,
      quizAttackMult(state.accuracy, defender),
      isUltimate ? 1 : bonusMultiplierFor(state, moveId),
      1,
      1,
      1,
      defender.hybridAura ? HYBRID_AURA_DAMAGE_MULT : 1
    );
    if (landed <= 0) continue;
    const casts = Math.ceil(defender.maxHp / landed) / (isUltimate ? ultimateBonusMult(state.accuracy) : 1);
    best = Math.min(best, Math.ceil(casts / playerHits));
  }
  return best;
}

// `beatable` is the margin read with turn order: the faster side swings
// first every round (ties go to the player), so a build that is outpaced has
// to kill a full round before it would die, not in the same one. The
// ten-world run above reads the bare margin; the post-game, where an
// opponent can be several times the build's Momentum, reads this.
function evaluateFight(hitFn, state, world, defender, enemyHitFn = hitFn) {
  const playerStats = state.stats;
  const enemyStats = activeEnemyStats(world);
  const { playerHits, enemyHits } = roundHits(playerStats.velocity, enemyStats.velocity);
  // The player's side first: both draw from the same seeded stream.
  let roundsToKill;
  if (defender.formAfter) {
    roundsToKill = Math.ceil(castsAgainstChangingForm(hitFn, state, playerStats, enemyStats, defender) / playerHits - 1e-9);
  } else if (activeEpoch > 1) {
    roundsToKill = castRoundsToKill(hitFn, state, playerStats, enemyStats, defender, playerHits);
  } else {
    const playerDmgPerRound = bestPlayerHit(hitFn, state, playerStats, enemyStats, defender) * playerHits;
    roundsToKill = playerDmgPerRound > 0 ? Math.ceil(defender.maxHp / playerDmgPerRound) : Infinity;
  }
  const enemyDmgPerRound = avgEnemyHit(enemyHitFn, state, playerStats, enemyStats, defender) * enemyHits;
  const roundsToDie = enemyDmgPerRound > 0 ? Math.ceil(wildHpForWorld(world) / enemyDmgPerRound) : Infinity;
  const margin = roundsToDie - roundsToKill;
  const playerFirst = playerStats.velocity >= enemyStats.velocity;
  return { roundsToKill, roundsToDie, margin, beatable: playerFirst ? margin >= 0 : margin >= 1 };
}

// --- World 10's rival: three stages on three bars --------------------------
// (BattleScene's finaleStage. The assumptions are in the header comment.)

// The three stages as defenders. `formAfter(moveClass)` is there for the two
// whose form changes: the weights of the type standing after a landed hit of
// that class.
function finaleStages(state) {
  const hosted = (id) => canHost(state.playerType, MOVES[id].class);
  return [
    // The Adapted opens as the player's own type and takes a form that hosts
    // the class that has just hit it.
    { type: state.playerType, moves: WORLD_RIVALS[10].moves, formAfter: formWeights },
    // The Model of You is the player's bare form with their ordinary moves,
    // and never holds the Analytic ones (`isRecord`).
    { type: state.playerType, moves: [...state.ownedMoves].filter((id) => ORDINARY_MOVE_IDS.includes(id) && hosted(id)), isRecord: true },
    // The Quantum Adapted is a compound of the whole roster, drawn afresh, and
    // throws only what the player's type cannot host.
    {
      type: null,
      moves: ORDINARY_MOVE_IDS.filter((id) => !hosted(id)),
      formAfter: () => formWeights('phonon'),
      formPerRound: true,
      castsUltimates: activeEpoch >= QUANTUM_ULTIMATE_EPOCH,
    },
  ].map((stage, i) => ({ ...stage, world: 10, isRival: true, hybridAura: false, maxHp: finaleStageHp(i + 1, 10, activeEpoch) }));
}

// What each usable move does to a stage of the finale: the chance that a cast
// lands (an Ultimate's three questions, 1 for the rest) and what a landed one
// takes from a form that hosts its class and from one that does not.
function finaleKit(hitFn, state, playerStats, enemyStats, stage) {
  return ownedAttackMoves(state).map((id) => {
    const isUltimate = ULTIMATE_MOVE_IDS.includes(id);
    const damage = (mismatch) =>
      hitFn(
        playerStats,
        enemyStats,
        effectivePower(state, id),
        mismatch,
        MISMATCH_MULTIPLIER,
        quizAttackMult(state.accuracy, stage),
        isUltimate ? 1 : bonusMultiplierFor(state, id),
        1,
        1
      );
    return { id, cls: moveClassFor(state, id), lands: isUltimate ? ultimateBonusMult(state.accuracy) : 1, hosted: damage(false), mismatched: damage(true) };
  });
}

// The move the player throws at the form that stands (its !!2x tags are on the
// menu): the one expected to take the most off what is left of the bar.
function pickFinaleMove(kit, type, hp) {
  let best = null;
  let bestTaken = -1;
  for (const move of kit) {
    const taken = move.lands * Math.min(hp, damageTo(type, move));
    if (taken > bestTaken) [best, bestTaken] = [move, taken];
  }
  return best;
}
function damageTo(type, move) {
  return canHost(type, move.cls) ? move.hosted : move.mismatched;
}

// The expected number of player attacks that empty a bar whose form changes
// under them. A whiffed Ultimate leaves the bar and the form as they were. The
// Quantum Adapted draws its form once per round in the game and once per
// attack here, which is the same thing for a player with one swing a round and
// the same average for a faster one.
function castsAgainstChangingForm(hitFn, state, playerStats, enemyStats, stage) {
  const kit = finaleKit(hitFn, state, playerStats, enemyStats, stage);
  // Expected attacks still to come against a form drawn from `forms`.
  const memo = new Map();
  const remaining = (forms, hp) => {
    if (hp <= 0) return 0;
    if (!memo.has(forms)) memo.set(forms, new Map());
    const known = memo.get(forms);
    if (known.has(hp)) return known.get(hp);
    let casts = 0;
    for (const { type, weight } of forms) {
      const move = pickFinaleMove(kit, type, hp);
      casts += weight * (1 / move.lands + remaining(stage.formAfter(move.cls), hp - damageTo(type, move)));
    }
    known.set(hp, casts);
    return casts;
  };
  return remaining(stage.type ? [{ type: stage.type, weight: 1 }] : stage.formAfter('phonon'), stage.maxHp);
}

// Last Scattering under a Restoring Cloud (DESIGN.md §6): the floor leaves one
// point after any hit, and the heal of the cloud, on its cast and on each of
// its turns, takes the holder off that point before the next one, so one swing
// a round never ends the fight, whatever it deals. Two swings a round do. The
// cloud costs one player slot in every STATUS_DURATION + 1 rounds.
function pairingHolds(state) {
  const heal = Math.round(wildHpForWorld(10) * restoringHealFraction(0));
  return state.finalePairing && heal >= LAST_SCATTERING_MIN_HP && roundHits(state.stats.velocity, activeEnemyStats(10).velocity).enemyHits === 1;
}
function roundsWithClouds(attacks, playerHits) {
  let rounds = 0;
  for (let done = 0; done < attacks - 1e-9; rounds++) done += rounds % (STATUS_DURATION + 1) === 0 ? playerHits - 1 : playerHits;
  return rounds;
}

// The three stages one after the other. Both bars refill between them, so each
// is a fight of its own and the rival is beaten only if every one of them is:
// the figures reported for the rival are those of its worst stage. Passives and
// the active cloud are fixed for the whole battle, so the pairing, which leaves
// no slot for Diffraction Shadow and no turn for Spin Screening, is taken in
// for all three stages or for none.
function evaluateFinale(hitFn, state, enemyHitFn = hitFn) {
  let stages = finaleStages(state).map((stage) => evaluateFight(hitFn, state, 10, stage, enemyHitFn));
  if (pairingHolds(state) && !stages.every((f) => f.beatable)) {
    const { playerHits } = roundHits(state.stats.velocity, activeEnemyStats(10).velocity);
    stages = finaleStages(state).map((stage) => {
      const attacks = stage.formAfter
        ? castsAgainstChangingForm(hitFn, state, state.stats, activeEnemyStats(10), stage)
        : castRoundsToKill(hitFn, state, state.stats, activeEnemyStats(10), stage, 1);
      return { roundsToKill: roundsWithClouds(attacks, playerHits), roundsToDie: Infinity, margin: Infinity, beatable: true };
    });
  }
  const worst = stages.reduce((a, b) => (b.margin < a.margin || (b.margin === a.margin && b.roundsToKill > a.roundsToKill) ? b : a));
  return { ...worst, beatable: stages.every((f) => f.beatable), stages };
}

// The chance that one attempt at the finale ends in a win: the three stages
// played slot by slot, with every roll of the game on its own seeded stream --
// crit, damage variance, the answers to the questions, what the opponent
// throws, the form it takes. It is reported beside the expected-value figures
// and never searched on: a margin counts whole rounds of one stage, and the
// rival is beaten only by three stages in a row.
const FINALE_ATTEMPTS = 2000;
function finaleWinChance(state) {
  const rng = mulberry32(0xf17a1e);
  const stages = finaleStages(state).map((stage) => ({ ...stage, kit: finaleKit(frozenHitDamage, state, state.stats, activeEnemyStats(10), stage) }));
  const pairing = pairingHolds(state) && !stages.every((stage) => evaluateFight(frozenHitDamage, state, 10, stage).beatable);
  let wins = 0;
  for (let i = 0; i < FINALE_ATTEMPTS; i++) if (stages.every((stage) => playFinaleStage(rng, state, stage, pairing))) wins++;
  return wins / FINALE_ATTEMPTS;
}
function playFinaleStage(rng, state, stage, pairing) {
  const playerStats = state.stats;
  const enemyStats = activeEnemyStats(10);
  const { playerHits, enemyHits } = roundHits(playerStats.velocity, enemyStats.velocity);
  const playerFirst = playerStats.velocity >= enemyStats.velocity;
  const round = playerFirst ? [...Array(playerHits).fill(true), false] : [...Array(enemyHits).fill(false), true];
  const oneOf = (list) => list[Math.floor(rng() * list.length)];
  const draw = (forms) => {
    let left = rng();
    return (forms.find(({ weight }) => (left -= weight) < 0) ?? forms[forms.length - 1]).type;
  };
  const strike = (params) => resolveHitDamage({ attackMult: 1, screenedMult: 1, fractionalGuardMult: 1, ...params, critRng: rng, varianceRng: rng }).damage;

  const maxHp = wildHpForWorld(10);
  const heal = Math.round(maxHp * restoringHealFraction(0));
  let hp = maxHp;
  let bar = stage.maxHp;
  let type = stage.type ?? draw(stage.formAfter('phonon'));
  let cloud = 0; // turns left on the Restoring Cloud
  let raised = false; // cast in this round, which spends no turn of it (BattleScene.tickBuff)

  const playerSlot = (lastOfRound) => {
    if (pairing && cloud === 0 && hp < maxHp) {
      cloud = STATUS_DURATION;
      raised = !lastOfRound;
      hp = Math.min(maxHp, hp + heal);
      return;
    }
    const move = pickFinaleMove(stage.kit, type, bar);
    const landed = rng() < move.lands;
    if (landed) {
      const answered = ANALYTIC_MOVE_IDS.includes(move.id) ? (rng() < state.accuracy ? ANALYTIC_CORRECT_MULTIPLIER : ANALYTIC_WRONG_MULTIPLIER) : 1;
      bar -= strike({
        attackerStats: playerStats,
        defenderStats: enemyStats,
        power: effectivePower(state, move.id),
        mismatch: !canHost(type, move.cls),
        mismatchMultiplier: MISMATCH_MULTIPLIER,
        bonusMultiplier: answered,
      });
      if (!stage.formPerRound) type = draw(stage.formAfter ? stage.formAfter(move.cls) : [{ type, weight: 1 }]);
    }
    if (lastOfRound) {
      if (cloud > 0 && !raised) {
        cloud -= 1;
        hp = Math.min(maxHp, hp + heal);
      }
      raised = false;
    }
  };
  const enemySlot = () => {
    const source = oneOf(stage.moves);
    let power = MOVES[source].power;
    let bonusMultiplier = 1;
    if (stage.castsUltimates && rng() < QUANTUM_ULTIMATE_CHANCE) {
      power = MOVES[oneOf(ULTIMATE_MOVE_IDS)].power;
    } else if (!stage.isRecord && rivalsThrowAnalytic(activeEpoch) && rng() * (stage.moves.length + ANALYTIC_MOVE_IDS.length) >= stage.moves.length) {
      power = MOVES[oneOf(ANALYTIC_MOVE_IDS)].power;
      bonusMultiplier = rng() < rivalAnalyticChance(activeEpoch) ? ANALYTIC_CORRECT_MULTIPLIER : ANALYTIC_WRONG_MULTIPLIER;
    }
    const damage = strike({
      attackerStats: enemyStats,
      defenderStats: playerStats,
      power,
      mismatch: !canHost(state.playerType, MOVES[source].class),
      mismatchMultiplier: playerMismatchMultiplierAsDefender(state),
      bonusMultiplier,
      screenedMult: pairing ? 1 : playerScreenedMult(state, MOVES[source].class),
      fractionalGuardMult: pairing ? 1 : playerFractionalGuardMult(state),
    });
    hp = Math.max(pairing && hp > LAST_SCATTERING_MIN_HP ? LAST_SCATTERING_MIN_HP : 0, hp - damage);
  };

  for (;;) {
    for (let slot = 0; slot < round.length; slot++) {
      if (round[slot]) playerSlot(slot === round.lastIndexOf(true));
      else enemySlot();
      if (bar <= 0) return true;
      if (hp <= 0) return false;
    }
    if (stage.formPerRound) type = draw(stage.formAfter('phonon'));
  }
}

// Averages evaluateFight's own numeric fields across several defenders
// (a world's whole wild pool, or World 9's eight possible rival types).
function averageFights(fights) {
  const n = fights.length;
  const sum = (key) => fights.reduce((acc, f) => acc + (Number.isFinite(f[key]) ? f[key] : 999), 0) / n;
  // Beatable when at least half the defenders are (World 9's rolled rival is
  // the one fight with more than one).
  const beatable = fights.filter((f) => f.beatable).length * 2 >= n;
  return { roundsToKill: sum('roundsToKill'), roundsToDie: sum('roundsToDie'), margin: sum('margin'), beatable };
}

// The defender(s) a wild/rival fight is evaluated against for a world --
// shared by evaluateWildFight/evaluateRivalFight below and by the ±15%
// robustness check, so the two can't drift apart. Attaches each defender's
// own live `maxHp` here (wildHpForWorld/rivalHpForWorld -- see
// evaluateFight's own comment) rather than reading one off the parsed
// WORLD_CRYSTALS/WORLD_RIVALS data, which never carries HP at all, and
// `hybridAura` -- true for every World 10 wild, since that world's pool is
// exactly the hybrid-recipe set (header comment), false for every other
// wild and every rival.
// World 10's rival is not in here: its stages are fought in sequence
// (evaluateFinale), not one of them drawn at random.
function defendersFor(world, isRival) {
  if (!isRival) {
    const maxHp = wildHpForWorld(world, activeEpoch);
    const hybridAura = world === 10;
    return getWildPool(world).map((d) => ({ ...d, world, maxHp, hybridAura }));
  }
  const maxHp = rivalHpForWorld(world, activeEpoch);
  if (world === 9) {
    // No fixed WORLD_RIVALS[9] entry -- getRival(9, t) rolls t uniformly
    // from RIVAL_9_TYPES at battle time (rollRival9Type); average over all 8.
    // Each rolled type brings its own moveset (RIVAL_9_MOVES' signature move
    // plus Phonon Beam, mirroring rival9Golem), so the eight
    // defenders differ in what they throw as well as in what they are.
    return RIVAL_9_TYPES.map((type) => ({
      type,
      world,
      maxHp,
      moves: [RIVAL_9_MOVES[type], 'thermalFluctuation'],
      hybridAura: false,
      isRival: true,
    }));
  }
  return [{ ...WORLD_RIVALS[world], world, maxHp, hybridAura: false, isRival: true }];
}

function evaluateWildFight(hitFn, state, world, enemyHitFn = hitFn) {
  return averageFights(defendersFor(world, false).map((d) => evaluateFight(hitFn, state, world, d, enemyHitFn)));
}

function evaluateRivalFight(hitFn, state, world, enemyHitFn = hitFn) {
  if (world === 10) return evaluateFinale(hitFn, state, enemyHitFn);
  return averageFights(defendersFor(world, true).map((d) => evaluateFight(hitFn, state, world, d, enemyHitFn)));
}

// The ±15%-variance/single-crit robustness check (see header comment):
// recomputes a fight's margin with the player's hits and the enemy's hits each
// independently scaled, using the frozen hit function throughout (this is a
// decision/classification aid, not a reported figure, so it never touches the
// seeded RNG).
function marginWithMultipliers(state, world, isRival, playerMult, enemyMult) {
  const scaled = (mult) => (...hit) => frozenHitDamage(...hit) * mult;
  const evaluate = isRival ? evaluateRivalFight : evaluateWildFight;
  return evaluate(scaled(playerMult), state, world, scaled(enemyMult)).margin;
}

// WIN/LOSE/INCONCLUSIVE for one fight, given its already-computed base
// margin -- INCONCLUSIVE whenever the ±15% swing (see header comment) flips
// which side the margin favors, and always INCONCLUSIVE at an exact 0.00
// margin (dies the same round it kills -- the definitional coin flip,
// regardless of what either perturbed margin happens to land on).
function verdictFor(state, world, isRival, baseMargin) {
  if (baseMargin === 0) return 'INCONCLUSIVE';
  const pessimistic = marginWithMultipliers(state, world, isRival, 0.85, 1.15);
  const optimistic = marginWithMultipliers(state, world, isRival, 1.15, 0.85);
  if (pessimistic >= 0 !== optimistic >= 0) return 'INCONCLUSIVE';
  return baseMargin >= 0 ? 'WIN' : 'LOSE';
}

// --- Dresselhaus's transmutation + Noether's form-gated shop -------------
// (M.Sc. and Ph.D. -- both `transmutes: true` builds)

function markUltimateClassUnlocked(state, moveId, cls) {
  const set = state.ultimateClassUnlocked.get(moveId) ?? new Set();
  set.add(cls);
  state.ultimateClassUnlocked.set(moveId, set);
}

// Retunes every currently-owned Analytic/Ultimate move to `cls` on `state`
// directly (no cost bookkeeping -- callers charge whatever's needed before
// calling this).
function retuneOwnedTunableMoves(state, cls) {
  for (const moveId of [...ANALYTIC_MOVE_IDS, ...ULTIMATE_MOVE_IDS]) {
    if (state.ownedMoves.has(moveId)) state.tunedClass.set(moveId, cls);
  }
}

// The central transmute-for-mismatch play (DESIGN.md's Dresselhaus section):
// pick a crystal form whose type hosts a class the target opponents don't,
// pay Dresselhaus once to wear it, and -- since Noether's own shop is
// filtered to whatever the *current* form can host (`noether.ts`'s
// `compatibleMoves` intersection) -- that new form can also unlock buying a
// brand-new attack class outright, not just re-tuning an Analytic/Ultimate
// move already owned. Searches every reachable crystal form (plus staying
// put) crossed with every not-yet-owned SHOP_MOVE_IDS entry that form can
// host (plus "buy nothing new"), and commits to whichever affordable
// (form, shop purchase) combination maximizes summed wild-pool-plus-rival
// margin against this world's own opponents. Costs: DRESSELHAUS_TRANSMUTE_COST
// once per never-before-worn crystal *name* (free forever after), `shopCost`
// for a newly-bought move (a normal Noether purchase, priced the same as
// anywhere else), and ULTIMATE_CLASS_UNLOCK_COST per owned Ultimate move
// whose new tuned class isn't already unlocked for it. A no-op before
// world 3 (Dresselhaus hasn't been met yet); after that, always evaluates
// (even "stay put, buy nothing") so a stray beneficial Ultimate retune for
// the current form isn't missed just because the form itself didn't change.
function maybeTransmuteAndShop(state, world) {
  if (world < 3) return;
  const pool = getWildPool(world);
  const stayOption = { name: state.playerFormName, type: state.playerType };
  const options = [stayOption, ...transmuteCandidates(world)];

  let best = null;
  for (const c of options) {
    const isStay = c === stayOption;
    const tunedClass = bestMismatchClass(c.type, pool);
    const transmuteCost = isStay || state.dresselhausUnlocked.has(c.name) ? 0 : DRESSELHAUS_TRANSMUTE_COST;
    let ultimateRetuneCost = 0;
    for (const moveId of ULTIMATE_MOVE_IDS) {
      if (!state.ownedMoves.has(moveId)) continue;
      const unlocked = state.ultimateClassUnlocked.get(moveId) ?? new Set();
      if (!unlocked.has(tunedClass)) ultimateRetuneCost += ULTIMATE_CLASS_UNLOCK_COST;
    }

    // Every not-yet-owned ordinary shop move this candidate form can host,
    // plus `null` ("don't buy anything new") -- mirrors noether.ts's own
    // `forSale = SHOP_MOVE_IDS.filter(id => !unlocked.includes(id) &&
    // compatible.has(id))`.
    const shopPicks = [null, ...SHOP_MOVE_IDS.filter((id) => !state.ownedMoves.has(id) && canHost(c.type, MOVES[id].class))];

    for (const shopPick of shopPicks) {
      const shopPickCost = shopPick ? shopCost(MOVES[shopPick]) : 0;
      const totalCost = transmuteCost + ultimateRetuneCost + shopPickCost;
      if (totalCost > state.qumatessence) continue; // can't currently afford this combination

      const trial = cloneState(state);
      trial.playerType = c.type;
      if (shopPick) trial.ownedMoves.add(shopPick);
      retuneOwnedTunableMoves(trial, tunedClass);
      const score = evaluateWildFight(frozenHitDamage, trial, world).margin + evaluateRivalFight(frozenHitDamage, trial, world).margin;
      if (!best || score > best.score) best = { c, shopPick, tunedClass, transmuteCost, ultimateRetuneCost, shopPickCost, score };
    }
  }

  if (!best) return; // nothing (not even the zero-cost status quo) was affordable/applicable

  const totalCost = best.transmuteCost + best.ultimateRetuneCost + best.shopPickCost;
  state.qumatessence -= totalCost;
  state.spentTotal += totalCost;
  state.dresselhausUnlocked.add(best.c.name);
  state.playerType = best.c.type;
  state.playerFormName = best.c.name;
  if (best.shopPick) state.ownedMoves.add(best.shopPick);
  for (const moveId of ULTIMATE_MOVE_IDS) {
    if (state.ownedMoves.has(moveId)) markUltimateClassUnlocked(state, moveId, best.tunedClass);
  }
  retuneOwnedTunableMoves(state, best.tunedClass);
}

// --- Grind patience, priced in corridor re-walks ---------------------------

// The model's hard per-world grind ceiling, and (equivalently) the most
// patient build's own `grindCap`: a world that isn't beatable/farmable even
// at a build's cap comes back with `capped: true` (findWinsNeeded) or
// however much of the budget farmIfStuck actually bought, rather than an
// unbounded search. Every build's own `grindCap` is <= this.
const GRIND_CAP = 50;

// OverworldScene.generateMap rolls one wild encounter per corridor row
// (never the player's own start row) at the Settings station's default
// density, so one full walk of a freshly generated corridor meets about
// this many wild fights -- ~6 at current values (the grid's own height and the
// encounter density both read live off data/settings.ts, which is where both
// now live: the overworld's grid dimensions became a property of the map
// currently standing rather than a constant in the scene, once the Settings
// station gained a world-size knob).
// Grinding N wins therefore costs roughly N / this many whole-corridor
// re-walks (each re-entry through a world door regenerates the map), which
// is what each build's `grindCap` below is sized in: re-walk tolerance is a
// concrete, per-effort-tier behavior in a way a bare win count isn't.
const settingsSf = parseFile('src/data/settings.ts');
const GRID_H = evalNode(findTopLevelConst(settingsSf, 'BASE_GRID_H'), settingsSf);
const ENCOUNTERS_PER_CORRIDOR_WALK = (GRID_H - 1) * DEFAULT_ENCOUNTER_DENSITY;
function grindWinsForWalks(walks) {
  return Math.max(1, Math.round(walks * ENCOUNTERS_PER_CORRIDOR_WALK));
}

// --- Builds --------------------------------------------------------------
// Every purchase-priority ruleset below is a modeling assumption, not
// derived from anything -- see the task brief's own framing of the three
// reference builds and this file's header comment for what each is meant to
// represent. `spend(state, world, hitFn)` runs once per world, after that
// world's grind income has already landed, and keeps re-scanning its own
// priority list from the top after every successful purchase (so a build
// always buys its single highest-priority still-affordable thing next)
// until nothing on the list is affordable/applicable anymore.

function mainMoveId(state) {
  // Whichever move is worth leveling at Feynman's panel -- prefers an
  // Analytic move once owned (higher base power, and always usable
  // regardless of the player's current form, since its static class is
  // 'phonon' -- unlike Tunnel Strike's fixed 'electron', which a
  // transmuted M.Sc./Ph.D. can lose access to) over the shop's own Tunnel
  // Strike.
  if (state.ownedMoves.has('skyfallBeam')) return 'skyfallBeam';
  if (state.ownedMoves.has('tunnelStrike')) return 'tunnelStrike';
  return 'thermalFluctuation';
}

// Charges the *expected* qumatessence cost to land the next Feynman tier
// (feynmanLevelCost / accuracy^streak -- see header comment) and applies it
// if affordable. Returns whether a level-up happened.
function tryFeynmanLevel(state) {
  const moveId = mainMoveId(state);
  const level = moveLevel(state, moveId);
  if (level >= 3) return false;
  const nextLevel = level + 1;
  const streak = MOVE_LEVEL_STREAKS[nextLevel];
  const rawCost = feynmanLevelCost(MOVES[moveId], nextLevel);
  const expectedCost = rawCost / Math.pow(state.accuracy, streak);
  if (state.qumatessence < expectedCost) return false;
  state.qumatessence -= expectedCost;
  state.spentTotal += expectedCost;
  state.moveLevels.set(moveId, nextLevel);
  return true;
}

const BUILDS = [
  {
    id: 'B.Sc.',
    label: 'B.Sc. (low effort)',
    tier: 'bsc', // data/settings.ts's DifficultyTier -- this archetype's own real in-game difficulty pick, DIFFICULTY_MULTIPLIERS applied via activeDifficultyMultiplier
    accuracy: 0.5, // exactly chance: every quiz is one correct answer shuffled against one authored-to-be-plausible distractor (OverworldScene.showEncounter), so a skim-and-click player lands at the coin flip -- and can't do worse than it. See header comment on why accuracy stays flat per build.
    transmutes: false, // low effort: never visits Dresselhaus at all, let alone the "last 3 defeated" grinding this model's own transmutation search assumes -- see header comment
    grindCap: grindWinsForWalks(2), // ~2 extra whole-corridor re-walks per world (~12 wild wins) before giving up -- a low-effort player retries a bit, but doesn't lap a 50-row corridor all evening; see the grind-patience section above
    // Reactive only: never spends while winning, and when losing patches the
    // matchup with whatever's cheapest among the zero-ongoing-engagement
    // options -- Tunnel Strike (one-time), the cheapest of the three stat
    // points (Noether's stat shop lists all three with prices, so "buy the
    // cheap one" is zero-knowledge behavior; since all three share
    // statUpgradeCost's identical curve this spreads points evenly, which
    // also means Velocity's multi-hit and Quantumness's crit accrue
    // incidentally, not by plan), and from world 9 Franklin's Diffraction
    // Shadow (the game's one pay-once-permanently-active upgrade -- see
    // header comment on why that one purchase fits this archetype while
    // every quiz-gated/plan-ahead system doesn't). Capped so a single world
    // can't spend unboundedly. Never touches Landau/Feynman/Kondo/
    // Skłodowska-Curie/Dresselhaus. Unlike `findWinsNeeded`'s own grind
    // loop (which assumes the *current* world's wilds are freely farmable
    // even when this build is actually losing there), a still-short build
    // farms qumatessence from the highest earlier world it can currently
    // still beat instead -- the same thing a real low-effort player can
    // always do (walk back through an earlier world's own door, no guardian
    // tools needed), and the realistic way this archetype affords a fix
    // when the world it's stuck on genuinely isn't safe to grind directly.
    postGameFeynman: false, // the post-game epochs' spending policy (simulatePostGame): stat points only, this build never having used Feynman
    finalePairing: false, // nor a cloud, which has to be cast again every four rounds -- so nothing here answers Epoch 3's last stage (header comment)
    spend(state, world, hitFn) {
      for (let i = 0; i < 30; i++) {
        // Both margins, not just the wild one -- a comfortably positive wild
        // margin doesn't mean this world is actually clear, since its own
        // rival (the real gate to the next world) is a stronger, separate
        // fight. See farmIfStuck's own comment on why this matters for it too.
        const wildMargin = evaluateWildFight(hitFn, state, world).margin;
        const rivalMargin = evaluateRivalFight(hitFn, state, world).margin;
        const margin = Math.min(wildMargin, rivalMargin);
        if (margin >= 0) break; // not currently losing anywhere -- B.Sc. stops touching the wallet
        const tunnelCost = state.ownedMoves.has('tunnelStrike') ? Infinity : shopCost(MOVES.tunnelStrike);
        const cheapestStat = STAT_ROTATION.reduce((a, b) =>
          statUpgradeCost(state.stats[a], a) <= statUpgradeCost(state.stats[b], b) ? a : b
        );
        const statCost = statUpgradeCost(state.stats[cheapestStat], cheapestStat);
        const passiveCost = world >= 9 && !state.franklinOwned.has('fractionalGuard') ? franklinCost(state, 'fractionalGuard') : Infinity;
        const cheapestFix = Math.min(tunnelCost, statCost, passiveCost);
        if (state.qumatessence < cheapestFix) farmIfStuck(hitFn, state, world, cheapestFix - state.qumatessence, margin);
        if (!state.ownedMoves.has('tunnelStrike') && state.qumatessence >= tunnelCost) {
          state.qumatessence -= tunnelCost;
          state.spentTotal += tunnelCost;
          state.ownedMoves.add('tunnelStrike');
          continue;
        }
        // Diffraction Shadow (with the one slot it needs, franklinCost)
        // before another stat point once affordable: by world 9 the next
        // stat point costs a comparable sum, and the passive's 15%
        // incoming-damage cut applies to every fight from then on with zero
        // further interaction.
        if (passiveCost !== Infinity && state.qumatessence >= passiveCost) {
          buyFranklin(state, 'fractionalGuard');
          continue;
        }
        if (state.qumatessence >= statCost) {
          state.qumatessence -= statCost;
          state.spentTotal += statCost;
          state.stats[cheapestStat] += 1;
          continue;
        }
        break; // still can't afford a fix even after farming everywhere safe/patience allows -- B.Sc. just goes in anyway
      }
    },
  },
  {
    id: 'M.Sc.',
    label: 'M.Sc. (intended default)',
    tier: 'msc', // this archetype's own real in-game difficulty pick -- DIFFICULTY_MULTIPLIERS.msc is 1, so this reproduces the raw curve
    accuracy: 0.75, // midway between the coin-flip floor (0.5, two-option quizzes) and mastery: engaged with the course material but imperfect on it, which is exactly the "intended default" player
    transmutes: true, // transmuting into a mismatch-hosting form (and buying whatever it newly unlocks from Noether) is treated as ordinary, expected-tier play, not Ph.D.-only optimization -- see maybeTransmuteAndShop
    grindCap: grindWinsForWalks(4), // ~4 extra whole-corridor re-walks per world (~24 wild wins): a typical player grinds when visibly stuck, but not indefinitely -- see the grind-patience section above
    postGameFeynman: true,
    finalePairing: true,
    spend(state, world, hitFn) {
      maybeTransmuteAndShop(state, world);
      let statsBoughtThisWorld = 0;
      for (let guard = 0; guard < 50; guard++) {
        if (!state.ownedMoves.has('tunnelStrike') && state.qumatessence >= shopCost(MOVES.tunnelStrike)) {
          state.qumatessence -= shopCost(MOVES.tunnelStrike);
          state.spentTotal += shopCost(MOVES.tunnelStrike);
          state.ownedMoves.add('tunnelStrike');
          continue;
        }
        if (world >= 4) {
          const landauMove = ANALYTIC_MOVE_IDS.find((id) => !state.ownedMoves.has(id));
          if (landauMove && state.qumatessence >= ANALYTIC_MOVE_COST) {
            state.qumatessence -= ANALYTIC_MOVE_COST;
            state.spentTotal += ANALYTIC_MOVE_COST;
            state.ownedMoves.add(landauMove);
            state.tunedClass.set(landauMove, bestMismatchClass(state.playerType, getWildPool(world)));
            continue;
          }
        }
        // Balanced spend: up to 2 stat points per world, round-robin.
        if (statsBoughtThisWorld < 2 && state.qumatessence >= statUpgradeCost(state.stats[STAT_ROTATION[state.statRotation % 3]], STAT_ROTATION[state.statRotation % 3])) {
          if (buyStatPoint(state)) {
            statsBoughtThisWorld += 1;
            continue;
          }
        }
        if (world >= 7 && tryFeynmanLevel(state)) continue;
        if (world >= 9 && !state.franklinOwned.has('fractionalGuard') && state.qumatessence >= franklinCost(state, 'fractionalGuard')) {
          buyFranklin(state, 'fractionalGuard');
          continue;
        }
        if (world >= 10 && !state.ownedMoves.has('ultimateMeteor') && state.qumatessence >= ULTIMATE_CLASS_UNLOCK_COST) {
          const cls = bestMismatchClass(state.playerType, getWildPool(world));
          state.qumatessence -= ULTIMATE_CLASS_UNLOCK_COST;
          state.spentTotal += ULTIMATE_CLASS_UNLOCK_COST;
          state.ownedMoves.add('ultimateMeteor');
          state.tunedClass.set('ultimateMeteor', cls);
          markUltimateClassUnlocked(state, 'ultimateMeteor', cls);
          continue;
        }
        // Nothing on the priority list above is currently affordable --
        // before giving up, farm an earlier safe world (farmIfStuck) for
        // whichever of the cheap, always-relevant options (Tunnel Strike, the
        // next Landau move, one more stat point) is nearest, same as B.Sc.
        // above. Skips Feynman/Franklin/Ultimate's own costs here -- those
        // are optimizations this build takes when they fall into its lap,
        // not what a stuck M.Sc. would specifically grind toward.
        const wantCosts = [];
        if (!state.ownedMoves.has('tunnelStrike')) wantCosts.push(shopCost(MOVES.tunnelStrike));
        if (world >= 4) {
          const landauMove = ANALYTIC_MOVE_IDS.find((id) => !state.ownedMoves.has(id));
          if (landauMove) wantCosts.push(ANALYTIC_MOVE_COST);
        }
        if (statsBoughtThisWorld < 2) {
          const statKey = STAT_ROTATION[state.statRotation % 3];
          wantCosts.push(statUpgradeCost(state.stats[statKey], statKey));
        }
        const cheapestWant = wantCosts.length > 0 ? Math.min(...wantCosts) : null;
        const margin = Math.min(evaluateWildFight(hitFn, state, world).margin, evaluateRivalFight(hitFn, state, world).margin);
        if (cheapestWant !== null && farmIfStuck(hitFn, state, world, cheapestWant - state.qumatessence, margin) > 0) continue;
        break;
      }
    },
  },
  {
    id: 'Ph.D.',
    label: 'Ph.D. (high optimization)',
    tier: 'phd', // this archetype's own real in-game difficulty pick
    accuracy: 0.95, // near-mastery, not literal infallibility: the quiz pool spans all ten worlds' course content with authored-to-be-plausible distractors, and even a player who knows the material misreads occasionally -- which matters most exactly where a flat 1.0 would erase real risk, the Ultimate's all-3-or-nothing gate (0.95^3 ~= 0.86, not 1) and Feynman's tier-3 8-streak (expected cost x1.5, not x1). See header comment.
    transmutes: true, // near-optimal, aggressive: chases the same transmute-and-shop play as M.Sc. -- see maybeTransmuteAndShop -- plus everything else this build's own priority list below adds on top
    grindCap: GRIND_CAP, // grinding is what a high-optimization player does happily -- patience bounded only by the model's own hard anti-runaway ceiling (50 wins, ~8.5 corridor re-walks per world), not by temperament
    postGameFeynman: true,
    finalePairing: true,
    spend(state, world, hitFn) {
      maybeTransmuteAndShop(state, world);
      for (let guard = 0; guard < 100; guard++) {
        if (!state.ownedMoves.has('tunnelStrike') && state.qumatessence >= shopCost(MOVES.tunnelStrike)) {
          state.qumatessence -= shopCost(MOVES.tunnelStrike);
          state.spentTotal += shopCost(MOVES.tunnelStrike);
          state.ownedMoves.add('tunnelStrike');
          continue;
        }
        if (world >= 4) {
          const landauMove = ANALYTIC_MOVE_IDS.find((id) => !state.ownedMoves.has(id));
          if (landauMove && state.qumatessence >= ANALYTIC_MOVE_COST) {
            state.qumatessence -= ANALYTIC_MOVE_COST;
            state.spentTotal += ANALYTIC_MOVE_COST;
            state.ownedMoves.add(landauMove);
            state.tunedClass.set(landauMove, bestMismatchClass(state.playerType, getWildPool(world)));
            continue;
          }
        }
        if (world >= 8 && !state.kondoOwned && state.qumatessence >= KONDO_CLOUD_COST) {
          state.qumatessence -= KONDO_CLOUD_COST;
          state.spentTotal += KONDO_CLOUD_COST;
          state.kondoOwned = true;
          state.kondoActive = true;
          continue;
        }
        if (world >= 9) {
          const nextPassive = Object.keys(PASSIVES).find((id) => !state.franklinOwned.has(id));
          if (nextPassive && state.qumatessence >= franklinCost(state, nextPassive)) {
            // Diffraction Shadow (the first key) is the one bought with its
            // slot and kept active for the whole battle regardless of what
            // is bought after it -- see the header comment on why it
            // specifically is the one modeled as always-active.
            buyFranklin(state, nextPassive);
            continue;
          }
        }
        if (world >= 7 && tryFeynmanLevel(state)) continue;
        if (world >= 10 && !state.ownedMoves.has('ultimateMeteor') && state.qumatessence >= ULTIMATE_CLASS_UNLOCK_COST) {
          const cls = bestMismatchClass(state.playerType, getWildPool(world));
          state.qumatessence -= ULTIMATE_CLASS_UNLOCK_COST;
          state.spentTotal += ULTIMATE_CLASS_UNLOCK_COST;
          state.ownedMoves.add('ultimateMeteor');
          state.tunedClass.set('ultimateMeteor', cls);
          markUltimateClassUnlocked(state, 'ultimateMeteor', cls);
          continue;
        }
        if (world >= 10 && !state.ownedMoves.has('ultimateNova') && state.qumatessence >= ULTIMATE_CLASS_UNLOCK_COST) {
          const cls = bestMismatchClass(state.playerType, getWildPool(world));
          state.qumatessence -= ULTIMATE_CLASS_UNLOCK_COST;
          state.spentTotal += ULTIMATE_CLASS_UNLOCK_COST;
          state.ownedMoves.add('ultimateNova');
          state.tunedClass.set('ultimateNova', cls);
          markUltimateClassUnlocked(state, 'ultimateNova', cls);
          continue;
        }
        // Near-optimal ordering exhausted -- anything left over goes into
        // stats rather than sitting idle.
        if (buyStatPoint(state)) continue;
        // Not even a single stat point is affordable -- before giving up,
        // farm an earlier safe world (farmIfStuck) for whichever of the
        // cheap, always-relevant options is nearest, same fallback M.Sc.
        // uses above. Skips Feynman/Ultimate's own costs here -- those are
        // optimizations this build takes when they fall into its lap, not
        // what a genuinely stuck Ph.D. would specifically grind toward.
        const wantCosts = [statUpgradeCost(state.stats[STAT_ROTATION[state.statRotation % 3]], STAT_ROTATION[state.statRotation % 3])];
        if (!state.ownedMoves.has('tunnelStrike')) wantCosts.push(shopCost(MOVES.tunnelStrike));
        if (world >= 4) {
          const landauMove = ANALYTIC_MOVE_IDS.find((id) => !state.ownedMoves.has(id));
          if (landauMove) wantCosts.push(ANALYTIC_MOVE_COST);
        }
        if (world >= 8 && !state.kondoOwned) wantCosts.push(KONDO_CLOUD_COST);
        if (world >= 9) {
          const nextPassive = Object.keys(PASSIVES).find((id) => !state.franklinOwned.has(id));
          if (nextPassive) wantCosts.push(franklinCost(state, nextPassive));
        }
        const cheapestWant = Math.min(...wantCosts);
        const margin = Math.min(evaluateWildFight(hitFn, state, world).margin, evaluateRivalFight(hitFn, state, world).margin);
        if (farmIfStuck(hitFn, state, world, cheapestWant - state.qumatessence, margin) > 0) continue;
        break;
      }
    },
  },
];

// --- Simulation ------------------------------------------------------------

// How many ordinary-wild wins (each worth battleStakeForWorld(world)
// qumatessence) this build needs to grind in this world, on top of its
// carryover balance, before its own purchase logic makes the rival's
// expected margin non-negative -- solved for by trying 0, 1, 2, ... wins
// (up to this build's own per-world grind patience, state.grindCap) on a
// disposable clone of `state` (never mutating the real run), using the
// frozen hit function throughout (fast, and never touches the seeded RNG).
// Each trial charges its own wins against the trial's grind budget before
// spend() runs, so any farmIfStuck the trial's purchase logic triggers
// draws only what that trial's patience has left.
function findWinsNeeded(build, state, world) {
  const stake = battleStakeForWorld(world);
  for (let wins = 0; wins <= state.grindCap; wins++) {
    const trial = cloneState(state);
    trial.qumatessence += wins * stake;
    trial.grindWinsThisWorld += wins;
    build.spend(trial, world, frozenHitDamage);
    if (evaluateRivalFight(frozenHitDamage, trial, world).margin >= 0) return { winsNeeded: wins, capped: false };
  }
  return { winsNeeded: state.grindCap, capped: true };
}

// The highest-numbered earlier world (currentWorld-1 down to 1) the given
// state can still currently beat outright (non-negative wild-fight margin,
// using its stats/moves as they stand right now, not as they were when
// first cleared) -- the safe farming target farmIfStuck below falls back to
// when the world a build is actually stuck on isn't safe to grind directly.
// Prefers the highest-paying safe option (`battleStakeForWorld` grows with
// world number) over always defaulting to World 1. Returns null if nothing
// earlier is currently winnable either (only possible before World 2, or for
// a build so far behind even World 1 has stopped being safe).
function safestClearedWorld(hitFn, state, currentWorld) {
  for (let w = currentWorld - 1; w >= 1; w--) {
    if (evaluateWildFight(hitFn, state, w).margin >= 0) return w;
  }
  return null;
}

// Shared by every build's own spend(): called right before it would
// otherwise give up on a purchase it wants but can't currently afford.
// `neededExtra` is that shortfall (the item's cost minus current
// qumatessence) -- a no-op if already affordable (neededExtra <= 0).
// `currentMargin` is the caller's own read of how much trouble this world is
// -- the worse of its wild-fight and rival-fight margins, not just the wild
// one alone: a build can sit on a comfortably positive wild margin while
// still losing outright to that world's own (stronger) rival, and it's the
// rival that actually gates progression, so a build stuck there needs to
// farm too even though it isn't "currently losing" in the wild-only sense.
// Only actually farms if `currentMargin` is negative, i.e. this build is
// genuinely losing somewhere right now, which is exactly when
// findWinsNeeded's own current-world grind assumption above stops being
// realistic and a real player would go farm somewhere safer instead of
// throwing themselves at a fight they're currently losing. Wins come out of
// the same per-world grind-patience budget findWinsNeeded charges
// (state.grindCap minus state.grindWinsThisWorld -- see header comment):
// walking laps of an *earlier* world's corridor is the same chore as
// lapping the current one, so a build's tolerance for it doesn't reset just
// because the door being re-entered is a different one. Returns how much
// was actually earned (0 if nothing needed farming, this build isn't
// actually in trouble, nowhere earlier is safe, or this world's patience is
// already spent) -- callers `continue` their loop on a positive return so
// the purchase this was raising funds for gets picked up on the next pass.
function farmIfStuck(hitFn, state, world, neededExtra, currentMargin) {
  if (neededExtra <= 0) return 0;
  if (currentMargin >= 0) return 0;
  const remainingPatience = state.grindCap - state.grindWinsThisWorld;
  if (remainingPatience <= 0) return 0;
  const farmWorld = safestClearedWorld(hitFn, state, world);
  if (farmWorld === null) return 0;
  const grindStake = battleStakeForWorld(farmWorld);
  const wins = Math.min(Math.ceil(neededExtra / grindStake), remainingPatience);
  state.grindWinsThisWorld += wins;
  const income = wins * grindStake;
  state.qumatessence += income;
  state.earnedTotal += income;
  return income;
}

function simulateBuild(build) {
  activeDifficultyMultiplier = DIFFICULTY_MULTIPLIERS[build.tier];
  activeEpoch = 1;
  const rng = mulberry32(0xb0ba1a); // fixed seed -- same seed reused per world/build so the whole table is reproducible run to run
  const state = newState(build.accuracy, build.grindCap);
  const rows = [];
  for (let world = 1; world <= 10; world++) {
    const stake = battleStakeForWorld(world);
    state.grindWinsThisWorld = 0; // fresh per-world patience budget -- see header comment
    const { winsNeeded, capped } = findWinsNeeded(build, state, world);

    // A capped world (the rival never became beatable, even at this
    // build's full patience) gets zero applied income, not the budget's
    // worth of it -- a build that can't clear the rival doesn't get to bank
    // a full-budget windfall into later worlds it didn't actually grind.
    // `winsNeeded` still reports the budget for visibility, it just isn't
    // paid out -- and the patience budget stays uncharged, so the build's
    // own spend() below can still farm within it for whatever reactive
    // fixes it can actually afford before the (likely lost) rival fight.
    const income = capped ? 0 : winsNeeded * stake;
    if (!capped) state.grindWinsThisWorld += winsNeeded;
    state.qumatessence += income;
    state.earnedTotal += income;

    const hitFn = makeMonteCarloHitFn(rng);
    build.spend(state, world, hitFn);

    const wild = evaluateWildFight(hitFn, state, world);
    const rival = evaluateRivalFight(hitFn, state, world);
    const wildVerdict = verdictFor(state, world, false, wild.margin);
    const rivalVerdict = verdictFor(state, world, true, rival.margin);

    const rivalStake = 2 * stake;
    const rivalWon = rival.margin >= 0;
    const balanceBeforeRival = state.qumatessence;
    if (rivalWon) {
      state.qumatessence = balanceBeforeRival + rivalStake;
      state.earnedTotal += rivalStake;
    } else {
      state.qumatessence = Math.max(0, balanceBeforeRival - rivalStake);
      // Currency actually removed, floored at 0 -- capped at the
      // pre-loss balance rather than the full rivalStake, since a loss can
      // never remove more than the player actually had. Tracked separately
      // from `spentTotal` (which is purchases only, see newState) so the
      // report can't misread a forfeited stake as a shop purchase.
      state.lostToRivals += Math.min(rivalStake, balanceBeforeRival);
    }

    rows.push({
      winChance: world === 10 ? finaleWinChance(state) : null,
      world,
      earnedTotal: state.earnedTotal,
      spentTotal: state.spentTotal,
      lostToRivals: state.lostToRivals,
      qumatessence: state.qumatessence,
      winsNeeded,
      capped,
      playerFormName: state.playerFormName,
      wild,
      rival,
      wildVerdict,
      rivalVerdict,
      rivalWon,
    });

    // Beating a world's rival is what unlocks the way to the next world
    // (BattleScene.endBattle) -- a build the model robustly expects to lose
    // the rival (verdict LOSE, not just a fragile INCONCLUSIVE) would
    // actually be stuck at this world in real play, never reaching the
    // next one. Stop simulating rather than printing a full 1-10 table that
    // implies progress a real playthrough could never make; remaining
    // worlds are reported as unreached instead (see printBuildTable).
    if (rivalVerdict === 'LOSE') break;
  }
  return { rows, state };
}

// --- The post-game epochs --------------------------------------------------
// (data/balance.ts's Epoch: the two passes over the ten worlds that follow
// the run above, begun from the map below World 10's cliff.)
//
// Each build is carried on from the state it finished World 10 in, through
// Epoch 2's ten worlds and then Epoch 3's, and what is reported is what the
// epoch multipliers exist to set: how many ordinary wild wins a build has to
// take, world by world, before that world's rival becomes beatable, and
// what its stats are when it is. Five things differ from simulateBuild:
//
// - There is no grind-patience cap. The question here is not whether a build
//   would stall but how much leveling an epoch asks for, so the search runs
//   until the rival is beatable (POST_GAME_WIN_CEILING guards a runaway).
// - Income is farmed where it pays best among the worlds the build can
//   stand in: the current epoch's worlds up to the one it has reached (a new
//   epoch is walked in order from World 1, data/epochs.ts), and every world
//   of an earlier epoch, which Bloch folds it back to. It takes the
//   best-paying of those whose wilds it reliably beats.
// - Spending is one post-game policy rather than the build's own spend():
//   the kit is already bought, so what is left to buy is stat points, spread
//   evenly, cheapest first, and -- for the two builds that use Feynman at
//   all -- a tier on the main move whenever one is affordable.
// - A fight is read with turn order and in casts (evaluateFight's
//   `beatable`, castRoundsToKill): an opponent several times the build's
//   Momentum swings first, and a landed Ultimate is many times the bar.
// - At Epoch 3's World 10 the pairing that answers its last stage is bought
//   before any more stat points, by the builds that use it (`finalePairing`,
//   header comment). For a build that does not, a stage it is still behind
//   in with MAX_STAT in every stat is reported and left out of the search.
//
// A build that robustly lost a rival in Epoch 1 never reached the cliff and
// is not carried on.

const POST_GAME_WIN_CEILING = 600;

// The purchase the post-game policy makes next from this state, as
// { cost, apply(state) }, or null once every stat is at MAX_STAT.
function nextPostGamePurchase(build, state, world) {
  if (build.finalePairing && !state.finalePairing && world === 10 && activeEpoch >= QUANTUM_ULTIMATE_EPOCH) {
    const passiveCost = state.franklinOwned.has('lastScattering') ? 0 : PASSIVES.lastScattering.cost;
    return {
      cost: passiveCost + missingSlotsCost(state, 'lastScattering') + KONDO_CLOUD_COST,
      apply: (st) => {
        st.franklinOwned.add('lastScattering');
        st.franklinSlots = PASSIVES.lastScattering.slots;
        st.finalePairing = true;
      },
    };
  }
  if (build.postGameFeynman) {
    const moveId = mainMoveId(state);
    const level = moveLevel(state, moveId);
    if (level < 3) {
      const cost = feynmanLevelCost(MOVES[moveId], level + 1) / Math.pow(state.accuracy, MOVE_LEVEL_STREAKS[level + 1]);
      if (state.qumatessence >= cost) return { cost, apply: (st) => { st.moveLevels.set(moveId, level + 1); } };
    }
  }
  const open = STAT_ROTATION.filter((stat) => state.stats[stat] < balance.MAX_STAT);
  if (open.length === 0) return null;
  const stat = open.reduce((a, b) => (statUpgradeCost(state.stats[a], a) <= statUpgradeCost(state.stats[b], b) ? a : b));
  return { cost: statUpgradeCost(state.stats[stat], stat), apply: (st) => { st.stats[stat] += 1; } };
}

// The best-paying place this state can farm from `world` of `epoch`: that
// epoch's worlds up to `world`, or any world of an earlier epoch. Prefers a
// fight won with a full round to spare, and falls back to any it wins.
function bestFarm(state, epoch, world) {
  const standing = activeEpoch;
  let best = null;
  let fallback = null;
  for (let e = epoch; e >= 1; e--) {
    activeEpoch = e;
    for (let w = e === epoch ? world : 10; w >= 1; w--) {
      const fight = evaluateWildFight(frozenHitDamage, state, w);
      if (!fight.beatable) continue;
      const option = { epoch: e, world: w, stake: battleStakeForWorld(w, e) };
      if (fight.margin >= 1.5 && (!best || option.stake > best.stake)) best = option;
      if (!fallback || option.stake > fallback.stake) fallback = option;
    }
  }
  activeEpoch = standing;
  return best ?? fallback;
}

function simulatePostGame(build, state) {
  const rows = [];
  for (let epoch = 2; epoch <= MAX_EPOCH; epoch++) {
    activeEpoch = epoch;
    for (let world = 1; world <= 10; world++) {
      if (build.transmutes) maybeTransmuteAndShop(state, world);
      // The stages of the finale, by number, that no leveling puts this build ahead in.
      const unanswered = [];
      if (world === 10 && !build.finalePairing) {
        const maxed = cloneState(state);
        for (const stat of STAT_ROTATION) maxed.stats[stat] = balance.MAX_STAT;
        evaluateFinale(frozenHitDamage, maxed).stages.forEach((stage, i) => {
          if (!stage.beatable) unanswered.push(i + 1);
        });
      }
      const beaten = (fight) => (fight.stages ? fight.stages.every((stage, i) => stage.beatable || unanswered.includes(i + 1)) : fight.beatable);
      let wins = 0;
      let stuck = false;
      const farmed = new Map();
      while (!beaten(evaluateRivalFight(frozenHitDamage, state, world))) {
        const purchase = nextPostGamePurchase(build, state, world);
        if (!purchase) { stuck = true; break; }
        if (state.qumatessence >= purchase.cost) {
          state.qumatessence -= purchase.cost;
          state.spentTotal += purchase.cost;
          purchase.apply(state);
          continue;
        }
        const farm = bestFarm(state, epoch, world);
        if (farm === null || wins >= POST_GAME_WIN_CEILING) { stuck = true; break; }
        state.qumatessence += farm.stake;
        state.earnedTotal += farm.stake;
        const where = `E${farm.epoch}W${farm.world}`;
        farmed.set(where, (farmed.get(where) ?? 0) + 1);
        wins += 1;
      }
      const rival = evaluateRivalFight(frozenHitDamage, state, world);
      const wild = evaluateWildFight(frozenHitDamage, state, world);
      const winChance = world === 10 ? finaleWinChance(state) : null;
      rows.push({ epoch, world, wins, stuck, unanswered, winChance, farmed, stats: { ...state.stats }, form: state.playerFormName, rival, wild, enemy: activeEnemyStats(world).quantumness });
      if (stuck || unanswered.length > 0) return rows;
      const rivalStake = 2 * battleStakeForWorld(world, epoch);
      state.qumatessence += rivalStake;
      state.earnedTotal += rivalStake;
    }
  }
  return rows;
}

// What The Quantum Adapted's Ultimate does to this build at the last epoch,
// outside the expected-value tables above, which would average a one-shot
// away: one cast at the middle of its variance band, mismatched (the last
// stage only throws what the player's type cannot host), against the
// build's Lifetime and whatever it holds, beside the bar it lands on. Then
// the other way round: the largest single attack this build could open the
// stage with, before anything is thrown -- a mismatched Ultimate at
// Feynman's top tier that crits at the top of its variance band, from a
// hybrid form, with Satellite Reflection's echo (a rival fight carries no
// pre-battle quiz bonus) -- beside the stage's own bar, which is meant to
// stand it, and how many swings the build gets before the stage's first.
function quantumUltimateReport(state) {
  activeEpoch = QUANTUM_ULTIMATE_EPOCH;
  const enemyStats = activeEnemyStats(10);
  const damage = frozenHitDamage(
    enemyStats,
    state.stats,
    MOVES.ultimateMeteor.power,
    true,
    playerMismatchMultiplierAsDefender(state),
    1,
    1,
    1,
    playerFractionalGuardMult(state)
  );
  const strike = resolveHitDamage({
    attackerStats: state.stats,
    defenderStats: enemyStats,
    power: MOVES.ultimateMeteor.power * MOVE_LEVEL_MULTIPLIERS[MOVE_LEVEL_MULTIPLIERS.length - 1],
    mismatch: true,
    mismatchMultiplier: MISMATCH_MULTIPLIER,
    attackMult: 1,
    bonusMultiplier: 1,
    screenedMult: 1,
    fractionalGuardMult: 1,
    hybridAuraAttackMult: HYBRID_AURA_ATTACK_MULT,
    critRng: () => 0,
    varianceRng: () => 1,
  }).damage;
  const { playerHits, enemyHits } = roundHits(state.stats.velocity, enemyStats.velocity);
  return {
    damage,
    hp: wildHpForWorld(10),
    strike: strike + Math.round(strike * ANYON_ECHO_FRACTION),
    opening: state.stats.velocity >= enemyStats.velocity ? playerHits : 0,
    stageHp: finaleStageHp(3, 10, QUANTUM_ULTIMATE_EPOCH),
  };
}

// --- Report -----------------------------------------------------------

function fmt(n, digits = 1) {
  if (!Number.isFinite(n)) return '∞';
  return n.toFixed(digits);
}

// The World 10 rival stage by stage (kill/die each) and the chance that one
// attempt at the three in a row is won.
function finaleText({ rival, winChance }) {
  const stages = rival.stages.map((f, i) => `stage ${i + 1} ${fmt(f.roundsToKill)}/${fmt(f.roundsToDie)}`).join(', ');
  return `World 10 rival k/d by stage: ${stages}. One attempt is won ${Math.round(winChance * 100)}% of the time.`;
}

function printBuildTable(build, rows) {
  console.log(`\n=== ${build.label} -- quizAccuracy=${build.accuracy}, transmutes=${build.transmutes}, grindPatience=${build.grindCap} wins/world ===`);
  const header = [
    'W',
    'Earned(cum)',
    'SpentOnPurchases(cum)',
    'LostToRivals(cum)',
    'Balance',
    'Wins',
    'Form',
    'Wild k/d/margin/verdict',
    'Rival k/d/margin/verdict',
  ];
  console.log(header.join('\t'));
  for (const r of rows) {
    console.log(
      [
        r.world,
        Math.round(r.earnedTotal),
        Math.round(r.spentTotal),
        Math.round(r.lostToRivals),
        Math.round(r.qumatessence),
        r.capped ? `${r.winsNeeded}+ (CAPPED)` : r.winsNeeded,
        r.playerFormName,
        `${fmt(r.wild.roundsToKill)}/${fmt(r.wild.roundsToDie)}/${fmt(r.wild.margin, 2)}/${r.wildVerdict}`,
        `${fmt(r.rival.roundsToKill)}/${fmt(r.rival.roundsToDie)}/${fmt(r.rival.margin, 2)}/${r.rivalVerdict}`,
      ].join('\t')
    );
  }
  if (rows.length === 10) console.log(finaleText(rows[9]));
  // simulateBuild stops at the first world this build robustly loses its
  // rival in (see its own comment) -- every world after that is never
  // actually reached in real play, so it's reported as such rather than
  // silently omitted or, worse, simulated as if the walk had continued.
  for (let world = rows.length + 1; world <= 10; world++) {
    console.log([world, '-', '-', '-', '-', '-', '-', 'UNREACHABLE (blocked at world ' + rows.length + ')', 'UNREACHABLE'].join('\t'));
  }
}

console.log('Difficulty-curve simulation -- k=rounds-to-kill, d=rounds-to-die, margin=d-k (positive=player favored).');
console.log('All figures are expected values (Monte-Carlo averaged through the real resolveHitDamage, seeded for reproducibility), not one stochastic playthrough, except the win chance of the World 10 rival, which is played out. See this file\'s own header comment for every modeling assumption before reading these as literal predictions.');

const allResults = BUILDS.map((build) => ({ build, ...simulateBuild(build) }));
for (const { build, rows } of allResults) {
  printBuildTable(build, rows);
}

console.log('\n=== Summary: rival-fight margin by world (positive = model expects a win) ===');
console.log(['World', ...BUILDS.map((b) => b.id)].join('\t'));
for (let i = 0; i < 10; i++) {
  const world = i + 1;
  console.log(
    [world, ...allResults.map(({ rows }) => (rows[i] ? `${fmt(rows[i].rival.margin, 2)} (${rows[i].rivalVerdict})` : 'UNREACHABLE'))].join('\t')
  );
}

console.log('\n=== Summary: ordinary-wild-fight margin by world (positive = model expects a win) ===');
console.log(['World', ...BUILDS.map((b) => b.id)].join('\t'));
for (let i = 0; i < 10; i++) {
  const world = i + 1;
  console.log(
    [world, ...allResults.map(({ rows }) => (rows[i] ? `${fmt(rows[i].wild.margin, 2)} (${rows[i].wildVerdict})` : 'UNREACHABLE'))].join('\t')
  );
}

// --- Post-game report ------------------------------------------------------

console.log('\n=== Post-game epochs: wild wins farmed before each rival is beatable, and the stats it is beaten at ===');
console.log('Stats are Energy/Momentum/Lifetime. "Enemy" is each opponent stat in that world at that epoch and tier.');
for (const { build, rows, state } of allResults) {
  activeDifficultyMultiplier = DIFFICULTY_MULTIPLIERS[build.tier];
  if (rows.length < 10 || rows[9].rivalVerdict === 'LOSE') {
    console.log(`\n${build.label}: did not clear Epoch 1, not carried on.`);
    continue;
  }
  // Standing in Epoch 2 means that the finale was won in the end: a build whose
  // first attempt was booked as a loss (simulateBuild) is paid for that win.
  if (!rows[9].rivalWon) {
    state.qumatessence += 2 * battleStakeForWorld(10);
    state.earnedTotal += 2 * battleStakeForWorld(10);
  }
  console.log(`\n${build.label} -- enters at ${state.stats.quantumness}/${state.stats.velocity}/${state.stats.correlation} with ${Math.round(state.qumatessence)} qumatessence`);
  console.log(['Epoch', 'W', 'Enemy', 'Wins', 'FarmedIn', 'Stats', 'Form', 'Wild k/d', 'Rival k/d'].join('\t'));
  const post = simulatePostGame(build, state);
  const totals = new Map();
  for (const r of post) {
    totals.set(r.epoch, (totals.get(r.epoch) ?? 0) + r.wins);
    console.log(
      [
        r.epoch,
        r.world,
        fmt(r.enemy),
        r.stuck ? `${r.wins}+ (STUCK)` : r.wins,
        [...r.farmed].map(([where, n]) => `${where}x${n}`).join(' ') || '-',
        `${r.stats.quantumness}/${r.stats.velocity}/${r.stats.correlation}`,
        r.form,
        `${fmt(r.wild.roundsToKill)}/${fmt(r.wild.roundsToDie)}`,
        `${fmt(r.rival.roundsToKill)}/${fmt(r.rival.roundsToDie)}`,
      ].join('\t')
    );
    if (r.rival.stages) {
      const lost = r.unanswered.length > 0 ? ` Behind on expected values with this kit at MAX_STAT too, so not leveled for: stage ${r.unanswered.join(' and ')}.` : '';
      console.log(`\t${finaleText(r)}${lost}`);
    }
  }
  console.log([...totals].map(([epoch, wins]) => `Epoch ${epoch}: ${wins} wild wins (${fmt(wins / 10)} per world)`).join('; '));
  if (post.length === 20 && !post[19].stuck) {
    const { damage, hp, strike, opening, stageHp } = quantumUltimateReport(state);
    console.log(
      `The Quantum Adapted's Ultimate at Epoch ${QUANTUM_ULTIMATE_EPOCH}: ${damage} damage against a ${hp}-point bar ` +
        `(${damage >= hp ? 'lethal from full' : 'survivable from full'}), cast on ${Math.round(QUANTUM_ULTIMATE_CHANCE * 100)}% of its slots. ` +
        `Its own bar is ${stageHp}; this build's largest single Ultimate is ${strike}, ` +
        (opening > 0 ? `with ${opening} swing${opening > 1 ? 's' : ''} before its first slot.` : 'and the stage moves first.')
    );
  }
}

// --- The Ultraquantum edition ----------------------------------------------

console.log('\n=== Ultraquantum worlds: the chance to win a wild fight, on arrival and when the world is left (scripts/quantum-sim.mjs) ===');
(await import('./quantum-sim.mjs')).run();
