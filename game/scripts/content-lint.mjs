// Static source/data-integrity lint for world_of_quantum_materials.
//
// Unlike every other script in this directory, this one checks neither
// runtime behavior (component-check.mjs/playthrough-check.mjs) nor
// difficulty (balance-sim.mjs) nor map shape (mapgen-check.mjs) -- it reads
// the source itself and checks what stays consistent there, catching the
// class of mistake those other checks structurally can't see. Two families:
// the hand-authored data tables' internal consistency (checks 1-16, 18, 19) -- a
// typo'd move id, a world missing from one table but not its sibling, a
// hybrid recipe whose result was never actually added to World 10's pool --
// and source-level assertions the compiler is deliberately told not to make
// (check 17, orphan definite-assignment fields). Check 20 reads what a player
// reads, the game's own strings and the docs, for the dashes, colons and
// semicolons STYLE.md bans. Check 21 holds the hidden edition back from the
// original game's code and tables. Check 22 holds the planted faults of
// check-the-checks.mjs to the code they are planted in.
// This project has shipped exactly these kinds of bug before (a move name
// collision, "fix Beam/Beam name collision"; a never-assigned `!` field that
// froze World 10) -- this script exists so the next one gets caught before a
// commit rather than after.
//
// Parses source files with the TypeScript compiler API rather than
// importing them, same reason and same technique as gen-docs.mjs/
// balance-sim.mjs: materials.ts pulls in Phaser (via art/colors.ts) at
// module scope, which needs browser globals Node doesn't have, and static
// AST literals are all any of these scripts need anyway. Pure Node, no
// browser, no dev server -- runs in well under a second.
//
// Usage: npm run content-lint (from game/), or node scripts/content-lint.mjs
// directly. Exits 1 if anything is found, 0 if clean.

import ts from 'typescript';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { englishTexts } from './i18n.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const gameDir = path.resolve(__dirname, '..');

function parseFile(relPath) {
  const filePath = path.join(gameDir, relPath);
  const text = fs.readFileSync(filePath, 'utf8');
  return ts.createSourceFile(filePath, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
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

function findClassProperty(sf, className, propName) {
  for (const stmt of sf.statements) {
    if (ts.isClassDeclaration(stmt) && stmt.name?.getText(sf) === className) {
      for (const member of stmt.members) {
        if (ts.isPropertyDeclaration(member) && member.name?.getText(sf) === propName && member.initializer) {
          return member.initializer;
        }
      }
    }
  }
  throw new Error(`class property ${className}.${propName} not found in ${sf.fileName}`);
}

// A top-level `export type Name = 'a' | 'b' | ...` string-literal union --
// MaterialType/MoveClass (data/types.ts) are both this shape. A member that is
// the name of another type (EditionClass, EditionType) belongs to the
// Ultraquantum edition, which fills in its own rows (src/ultraquantum/fibonacci.ts).
function findTypeUnionLiterals(sf, name) {
  for (const stmt of sf.statements) {
    if (ts.isTypeAliasDeclaration(stmt) && stmt.name.getText(sf) === name) {
      const t = stmt.type;
      if (!ts.isUnionTypeNode(t)) throw new Error(`${name} in ${sf.fileName} isn't a union type`);
      return t.types.filter((member) => !ts.isTypeReferenceNode(member)).map((member) => {
        if (ts.isLiteralTypeNode(member) && ts.isStringLiteralLike(member.literal)) return member.literal.text;
        throw new Error(`${name} union member isn't a string literal: ${member.getText(sf)}`);
      });
    }
  }
  throw new Error(`type ${name} not found in ${sf.fileName}`);
}

// Reduces a literal AST node to a plain JS value -- string/number/bool
// literals, array/object literals recursively, calls/`new` expressions as a
// tagged {__call|__new, args} shape, and function expressions as a plain
// {__fn: true} marker (this script never needs to *run* a guardian's
// avatar()/open() callback, just know one is present).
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
  if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) return { __fn: true };
  if (ts.isIdentifier(node) && node.text === 'undefined') return undefined;
  // A bare identifier (e.g. `avatar: makeNoetherAvatar`, a function
  // reference rather than an inline arrow) -- this script never needs to
  // resolve what it points to, just know a value is present.
  if (ts.isIdentifier(node)) return { __ref: node.text };
  throw new Error(`content-lint: don't know how to read a ${ts.SyntaxKind[node.kind]} node: ${node.getText(sf)}`);
}

const issues = [];
const flag = (msg) => issues.push(msg);

// Reported in the clean-run summary so a check silently finding nothing to
// look at is distinguishable from one finding everything fine (check 16).
let definiteAssignmentFields = 0;

const setEq = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
const fmtSet = (s) => `{${[...s].sort().join(', ')}}`;

// --- load data ------------------------------------------------------------

const typesSf = parseFile('src/data/types.ts');
const MATERIAL_TYPES = new Set(findTypeUnionLiterals(typesSf, 'MaterialType'));
const MOVE_CLASSES = new Set(findTypeUnionLiterals(typesSf, 'MoveClass'));

const materialsSf = parseFile('src/data/materials.ts');
const MOVES = evalNode(findTopLevelConst(materialsSf, 'MOVES'), materialsSf);
const MOVE_COMPATIBILITY = evalNode(findTopLevelConst(materialsSf, 'MOVE_COMPATIBILITY'), materialsSf);
const GOLEM_MOVE_IDS = evalNode(findTopLevelConst(materialsSf, 'GOLEM_MOVE_IDS'), materialsSf);
const ANALYTIC_MOVE_IDS = evalNode(findTopLevelConst(materialsSf, 'ANALYTIC_MOVE_IDS'), materialsSf);
const ULTIMATE_MOVE_IDS = evalNode(findTopLevelConst(materialsSf, 'ULTIMATE_MOVE_IDS'), materialsSf);
// Kondo's screening moves are identified by class rather than by a literal
// list in materials.ts, so they are identified the same way here.
const KONDO_MOVE_IDS = Object.values(MOVES)
  .filter((m) => m.class === 'screening')
  .map((m) => m.id);
// SHOP_MOVE_IDS is computed rather than declared in materials.ts (a filter over
// MOVES), so it is mirrored here the same way scripts/gen-docs.mjs mirrors the
// player-only exclusions. Keep this in step with materials.ts's own filter.
const SHOP_MOVE_IDS = Object.keys(MOVES).filter(
  (id) =>
    id !== 'thermalFluctuation' &&
    !ANALYTIC_MOVE_IDS.includes(id) &&
    !ULTIMATE_MOVE_IDS.includes(id) &&
    !GOLEM_MOVE_IDS.includes(id) &&
    !KONDO_MOVE_IDS.includes(id)
);
const TYPE_LOOK = evalNode(findTopLevelConst(materialsSf, 'TYPE_LOOK'), materialsSf);
const WORLD_NAMES = evalNode(findTopLevelConst(materialsSf, 'WORLD_NAMES'), materialsSf);

// crystal(name, type, moves, hueStep?, variantOverride?, shortName?) --
// every WORLD_CRYSTALS/WORLD_RIVALS row is one of these calls (materials.ts's
// own comment on `crystal`), so args[0..2] are always name/type/moves. The
// trailing look arguments are carried too, for check 18's cross-pool
// comparison; `hueStep` defaults to 0 in `crystal` itself, so an omitted
// argument is normalized to 0 here rather than left undefined, or a pool that
// spells the default out would read as a difference.
function crystalFromCall(call) {
  if (!call || call.__call !== 'crystal') return null; // World 10's rival ("The Adapted") is a plain object, not a crystal() call
  const [name, type, moves, hueStep, variantOverride, shortName] = call.args;
  return { name, type, moves: moves ?? [], hueStep: hueStep ?? 0, variantOverride, shortName };
}

const WORLD_CRYSTALS_RAW = evalNode(findTopLevelConst(materialsSf, 'WORLD_CRYSTALS'), materialsSf);
const WORLD_CRYSTALS = Object.fromEntries(
  Object.entries(WORLD_CRYSTALS_RAW).map(([world, calls]) => [world, calls.map(crystalFromCall).filter(Boolean)])
);

// World 9's rival is built by a function rather than declared as a
// WORLD_RIVALS row, so its name/moveset live in these two per-type tables
// instead -- read here so check 6 can hold it to the same hostability rule
// every other opponent is held to.
const RIVAL_9_TYPES = evalNode(findTopLevelConst(materialsSf, 'RIVAL_9_TYPES'), materialsSf);
const RIVAL_9_NAMES = evalNode(findTopLevelConst(materialsSf, 'RIVAL_9_NAMES'), materialsSf);
const RIVAL_9_MOVES = evalNode(findTopLevelConst(materialsSf, 'RIVAL_9_MOVES'), materialsSf);

const WORLD_RIVALS_RAW = evalNode(findTopLevelConst(materialsSf, 'WORLD_RIVALS'), materialsSf);
// World 10's rival ("The Adapted") deliberately has no fixed type/crystal()
// call of its own (its identity is decided live in battle, DESIGN.md §5) --
// kept as null rather than dropped, so world-coverage checks below still see
// its key present while type/move checks skip it.
const WORLD_RIVALS = Object.fromEntries(
  Object.entries(WORLD_RIVALS_RAW).map(([world, call]) => [world, crystalFromCall(call)])
);

// Every HYBRID_RECIPES `result` is `namedResult('Name')` -- a lookup against
// the real WORLD_CRYSTALS entry of that name (materials.ts's own
// `findMaterialByName`), not an independently authored crystal() literal, so
// there's no separate type/look to drift out of sync with the entry it
// names -- only the name itself needs checking against WORLD_CRYSTALS[10].
const HYBRID_RECIPES_RAW = evalNode(findTopLevelConst(materialsSf, 'HYBRID_RECIPES'), materialsSf);
const HYBRID_RECIPES = HYBRID_RECIPES_RAW.map((r) => ({
  parents: r.parents,
  result: r.result.args[0],
}));

const overworldSf = parseFile('src/scenes/OverworldScene.ts');
const WORLD_GUARDIANS_RAW = evalNode(findClassProperty(overworldSf, 'OverworldScene', 'WORLD_GUARDIANS'), overworldSf);

const passivesSf = parseFile('src/data/passives.ts');
const PASSIVES = evalNode(findTopLevelConst(passivesSf, 'PASSIVES'), passivesSf);
const PASSIVE_MAX_SLOTS = evalNode(findTopLevelConst(passivesSf, 'PASSIVE_MAX_SLOTS'), passivesSf);
const PASSIVE_SLOT_COSTS = evalNode(findTopLevelConst(passivesSf, 'PASSIVE_SLOT_COSTS'), passivesSf);

const quizSf = parseFile('src/data/quiz.ts');
const WORLD_QUESTIONS = evalNode(findTopLevelConst(quizSf, 'WORLD_QUESTIONS'), quizSf);

const BUILT_WORLDS = Array.from({ length: 10 }, (_, i) => String(i + 1));

// --- checks -----------------------------------------------------------

// 1. MaterialType (types.ts) and MOVE_COMPATIBILITY's own keys must be the
// exact same set -- a type with no MOVE_COMPATIBILITY row can't host any
// move at all (an unwinnable form), and a MOVE_COMPATIBILITY row for a type
// that no longer exists is dead weight nobody will notice going stale.
{
  const compatTypes = new Set(Object.keys(MOVE_COMPATIBILITY));
  if (!setEq(MATERIAL_TYPES, compatTypes)) {
    const missing = [...MATERIAL_TYPES].filter((t) => !compatTypes.has(t));
    const extra = [...compatTypes].filter((t) => !MATERIAL_TYPES.has(t));
    if (missing.length) flag(`MOVE_COMPATIBILITY is missing a row for MaterialType(s): ${fmtSet(new Set(missing))}`);
    if (extra.length) flag(`MOVE_COMPATIBILITY has a row for non-existent MaterialType(s): ${fmtSet(new Set(extra))}`);
  }
}

// 2. Every type must be able to host 'phonon' (the one universal class every
// crystal's own lattice carries) -- the documented escape hatch that keeps
// getBattleMoves() from ever returning empty. See DESIGN.md §3.
for (const [type, classes] of Object.entries(MOVE_COMPATIBILITY)) {
  if (!classes.includes('phonon')) flag(`MOVE_COMPATIBILITY['${type}'] doesn't include 'phonon' -- this type has no universal fallback move`);
}

// 3. TYPE_LOOK (per-type color/variant) must cover exactly the same set --
// a type with no look would render as undefined/blank.
{
  const lookTypes = new Set(Object.keys(TYPE_LOOK));
  if (!setEq(MATERIAL_TYPES, lookTypes)) {
    const missing = [...MATERIAL_TYPES].filter((t) => !lookTypes.has(t));
    const extra = [...lookTypes].filter((t) => !MATERIAL_TYPES.has(t));
    if (missing.length) flag(`TYPE_LOOK is missing MaterialType(s): ${fmtSet(new Set(missing))}`);
    if (extra.length) flag(`TYPE_LOOK has non-existent MaterialType(s): ${fmtSet(new Set(extra))}`);
  }
}

// 4. Every class MOVE_COMPATIBILITY grants must be a real MoveClass.
for (const [type, classes] of Object.entries(MOVE_COMPATIBILITY)) {
  for (const cls of classes) {
    if (!MOVE_CLASSES.has(cls)) flag(`MOVE_COMPATIBILITY['${type}'] lists unknown MoveClass '${cls}'`);
  }
}

// 5. Every move's own class must be a real MoveClass.
for (const move of Object.values(MOVES)) {
  if (!MOVE_CLASSES.has(move.class)) flag(`MOVES['${move.id}'].class is unknown MoveClass '${move.class}'`);
}

// 6. Every opponent's own moves must be hostable by its own type. A crystal
// that fights with a quasiparticle its physics cannot host contradicts the
// one type-interaction rule the whole battle system rests on (a defender that
// cannot host a class takes double damage from it, DESIGN.md §4), and it is
// invisible to tsc: the moveset is a plain string array, valid whatever it
// contains. This has been a live risk exactly once, when an opponent was
// retyped without its moveset following, so the check is cheap insurance on
// every future retype.
//
// World 9's rival is covered too, at the bottom of this check. It is built
// by `rival9Golem` rather than declared as a WORLD_RIVALS row, so
// the two loops below cannot see it -- and its eight rollable types have no
// hostable class in common beyond 'phonon', which makes a moveset that
// drifts out of step with the roll exactly the mistake this check catches.
for (const [world, entries] of Object.entries(WORLD_CRYSTALS)) {
  for (const c of entries) {
    for (const moveId of c.moves ?? []) {
      const move = MOVES[moveId];
      if (!move) continue; // covered by the unknown-move-id check above
      if (!(MOVE_COMPATIBILITY[c.type] ?? []).includes(move.class)) {
        flag(
          `WORLD_CRYSTALS[${world}] '${c.name}' (${c.type}) carries '${move.name}', whose class '${move.class}' its type cannot host`
        );
      }
    }
  }
}
for (const [world, rival] of Object.entries(WORLD_RIVALS)) {
  if (!rival) continue; // World 10's Adapted has no fixed type
  for (const moveId of rival.moves ?? []) {
    const move = MOVES[moveId];
    if (!move) continue;
    if (!(MOVE_COMPATIBILITY[rival.type] ?? []).includes(move.class)) {
      flag(
        `WORLD_RIVALS[${world}] '${rival.name}' (${rival.type}) carries '${move.name}', whose class '${move.class}' its type cannot host`
      );
    }
  }
}

// World 9's rolled rival: both per-type tables must cover exactly
// RIVAL_9_TYPES (a rolled type with no entry crashes the battle on a
// non-null assertion), and each type's own signature move must be one its
// type can host, in its decohered golem form. The moveset's other slot is 'thermalFluctuation', hostable
// by construction -- check 2 already holds every type to carrying 'phonon'.
{
  const rollable = new Set(RIVAL_9_TYPES);
  for (const [label, table] of [
    ['RIVAL_9_NAMES', RIVAL_9_NAMES],
    ['RIVAL_9_MOVES', RIVAL_9_MOVES],
  ]) {
    const covered = new Set(Object.keys(table));
    if (!setEq(rollable, covered)) {
      flag(`${label} covers ${fmtSet(covered)}, but RIVAL_9_TYPES rolls ${fmtSet(rollable)}`);
    }
  }
  for (const type of RIVAL_9_TYPES) {
    const moveId = RIVAL_9_MOVES[type];
    if (!moveId) continue; // covered by the coverage check just above
    const move = MOVES[moveId];
    if (!move) {
      flag(`RIVAL_9_MOVES['${type}']: move id '${moveId}' doesn't exist in MOVES`);
      continue;
    }
    if (!(MOVE_COMPATIBILITY[type] ?? []).includes(move.class)) {
      flag(
        `RIVAL_9_MOVES['${type}'] is '${move.name}', whose class '${move.class}' that type cannot host ` +
          `(World 9's rival rolls into it as '${RIVAL_9_NAMES[type] ?? type}')`
      );
    }
    if (!GOLEM_MOVE_IDS.includes(moveId)) {
      flag(
        `RIVAL_9_MOVES['${type}'] is the pristine move '${moveId}' -- World 9's rival is a golem like ` +
          `every other, so it carries its host's decohered excitation (GOLEM_MOVE_IDS, WORLDS.md section 6)`
      );
    }
  }
}

// 7. The golems' decohered moves are opponent-only: no shop sells them and no
// wild crystal carries one. The mirror of the player-only Analytic/Ultimate
// moves, and the same kind of leak (a boss-only move reachable by the player,
// or a golem move handed to a wild) would be silent otherwise.
{
  const golemOnly = new Set(GOLEM_MOVE_IDS);
  for (const id of SHOP_MOVE_IDS) {
    if (golemOnly.has(id)) flag(`SHOP_MOVE_IDS offers golem-only move '${id}'`);
  }
  for (const [world, entries] of Object.entries(WORLD_CRYSTALS)) {
    for (const c of entries) {
      for (const moveId of c.moves ?? []) {
        if (golemOnly.has(moveId)) flag(`WORLD_CRYSTALS[${world}] '${c.name}' carries golem-only move '${moveId}'`);
      }
    }
  }
}

// 8. No two moves share a display name -- this project has shipped exactly
// this bug before (a "Beam"/"Beam" collision), and it's otherwise invisible
// until two colliding moves happen to appear on screen together.
{
  const byName = new Map();
  for (const move of Object.values(MOVES)) {
    const existing = byName.get(move.name);
    if (existing) flag(`Move name collision: '${move.name}' used by both '${existing}' and '${move.id}'`);
    else byName.set(move.name, move.id);
  }
}

// 7 & 8. Every crystal/rival's type must be real, and every move id it
// carries must resolve to a real MOVES entry -- a typo'd id here would
// silently make that move unusable (or, for a rival, unattackable-with)
// without throwing anywhere.
{
  const moveIds = new Set(Object.keys(MOVES));
  const checkCrystal = (label, c) => {
    if (!MATERIAL_TYPES.has(c.type)) flag(`${label}: unknown MaterialType '${c.type}'`);
    for (const m of c.moves) {
      if (!moveIds.has(m)) flag(`${label}: move id '${m}' doesn't exist in MOVES`);
    }
  };
  for (const [world, crystals] of Object.entries(WORLD_CRYSTALS)) {
    crystals.forEach((c) => checkCrystal(`WORLD_CRYSTALS[${world}] '${c.name}'`, c));
  }
  for (const [world, rival] of Object.entries(WORLD_RIVALS)) {
    if (!rival) continue; // World 10's rival has no fixed crystal() of its own, see WORLD_RIVALS construction above
    checkCrystal(`WORLD_RIVALS[${world}] '${rival.name}'`, rival);
  }
}

// 9. WORLD_NAMES must cover every built world 1-10 -- CODEMAP.md's own
// warning: "a mismatched rival name is easy to miss if only one table is
// updated," the same risk applies to a world missing its name entirely.
{
  const namedWorlds = new Set(Object.keys(WORLD_NAMES));
  const missing = BUILT_WORLDS.filter((w) => !namedWorlds.has(w));
  if (missing.length) flag(`WORLD_NAMES is missing world(s): ${fmtSet(new Set(missing))}`);
}

// 10. WORLD_RIVALS must cover every built world except World 9 (whose rival
// is rolled at random every visit, data/materials.ts's rollRival9Type/
// RIVAL_9_TYPES, not a fixed table row -- see DESIGN.md §2).
{
  const rivalWorlds = new Set(Object.keys(WORLD_RIVALS));
  const expected = new Set(BUILT_WORLDS.filter((w) => w !== '9'));
  const missing = [...expected].filter((w) => !rivalWorlds.has(w));
  const unexpected = [...rivalWorlds].filter((w) => !expected.has(w));
  if (missing.length) flag(`WORLD_RIVALS is missing world(s): ${fmtSet(new Set(missing))}`);
  if (unexpected.length) flag(`WORLD_RIVALS has (an) unexpected world(s) (World 9's rival should be rolled, not fixed): ${fmtSet(new Set(unexpected))}`);
}

// 11. WORLD_GUARDIANS must cover every built world with a unique id -- a
// missing entry means that world's mid-corridor chokepoint has no guardian
// to stand on it.
{
  const guardianWorlds = new Set(Object.keys(WORLD_GUARDIANS_RAW));
  const missing = BUILT_WORLDS.filter((w) => !guardianWorlds.has(w));
  if (missing.length) flag(`WORLD_GUARDIANS is missing world(s): ${fmtSet(new Set(missing))}`);
  const idsSeen = new Map();
  for (const [world, g] of Object.entries(WORLD_GUARDIANS_RAW)) {
    const prevWorld = idsSeen.get(g.id);
    if (prevWorld) flag(`Guardian id '${g.id}' used by both World ${prevWorld} and World ${world}`);
    else idsSeen.set(g.id, world);
  }
}

// 12. Every passive's owner must be a real guardian id (today, always
// 'franklin' -- PassiveOwner is a single-member union -- but this check
// stays meaningful the day a second passive-owning guardian is added).
{
  const guardianIds = new Set(Object.values(WORLD_GUARDIANS_RAW).map((g) => g.id));
  for (const p of Object.values(PASSIVES)) {
    if (!guardianIds.has(p.owner)) flag(`PASSIVES['${p.id}'].owner '${p.owner}' isn't a real guardian id`);
  }
}

// 12a. Every passive's slot size is a whole number of the crystal's slots
// (1..PASSIVE_MAX_SLOTS) -- a size above the ladder's top rung could never
// be activated by anyone, and PASSIVE_SLOT_COSTS has to price exactly one
// rung per slot, or Franklin's slot button reads an undefined price.
{
  for (const p of Object.values(PASSIVES)) {
    if (!Number.isInteger(p.slots) || p.slots < 1 || p.slots > PASSIVE_MAX_SLOTS) {
      flag(`PASSIVES['${p.id}'].slots ${p.slots} is not a whole number in 1..${PASSIVE_MAX_SLOTS}`);
    }
  }
  if (!Array.isArray(PASSIVE_SLOT_COSTS) || PASSIVE_SLOT_COSTS.length !== PASSIVE_MAX_SLOTS) {
    flag(`PASSIVE_SLOT_COSTS has ${PASSIVE_SLOT_COSTS?.length} entries; PASSIVE_MAX_SLOTS is ${PASSIVE_MAX_SLOTS}`);
  }
}

// 12b. Every passive has a ground halo: art/passiveHalos.ts's HALOS holds one
// painter per passive id, and a passive it doesn't name draws nothing in a
// world, in battle or in Franklin's pane -- valid TypeScript, invisible in the
// game. Checked as a plain text search for the quoted id in that file.
{
  const halosSrc = fs.readFileSync(path.join(gameDir, 'src/art/passiveHalos.ts'), 'utf8');
  for (const p of Object.values(PASSIVES)) {
    if (!halosSrc.includes(`'${p.id}'`)) flag(`PASSIVES['${p.id}'] has no halo painter in art/passiveHalos.ts`);
  }
}

// 12c. Every built-in passive (passives.ts's BUILT_IN_PASSIVES -- the ones
// a crystal carries by what it is, never bought or slotted) is actually
// hooked into battle: BattleScene reads each one off a side's active set as
// `.has('<id>')`, and one it never names is listed on the pill and at the
// Lab's Abilities station while doing nothing -- valid TypeScript, inert in
// the game. A plain text search for that call, like 12b.
{
  const BUILT_IN_PASSIVES = evalNode(findTopLevelConst(passivesSf, 'BUILT_IN_PASSIVES'), passivesSf);
  const battleSrc = fs.readFileSync(path.join(gameDir, 'src/scenes/BattleScene.ts'), 'utf8');
  for (const [key, p] of Object.entries(BUILT_IN_PASSIVES)) {
    if (p.id !== key) flag(`BUILT_IN_PASSIVES['${key}'].id is '${p.id}', not its own key`);
    if (PASSIVES[p.id]) flag(`BUILT_IN_PASSIVES['${p.id}'] collides with a PASSIVES id`);
    if (!battleSrc.includes(`has('${p.id}')`)) flag(`BUILT_IN_PASSIVES['${p.id}'] is never read by BattleScene (no .has('${p.id}') hook)`);
  }
}

// 13. Every hybrid recipe's parents must resolve to a real crystal (any
// world), and its result -- looked up by name via materials.ts's own
// `namedResult`/`findMaterialByName`, which already throws at module-load
// time if the name matches nothing at all -- must specifically be in
// WORLD_CRYSTALS[10], not just exist somewhere: World 10's whole wild pool
// is defined as being exactly these results and nothing else (DESIGN.md
// §5), so a name that resolves elsewhere but never made it into World 10's
// own pool would pass `namedResult`'s own guard while still being a material
// that's creatable via Majorana but can never actually spawn wild.
{
  const allCrystalNames = new Set();
  for (const crystals of Object.values(WORLD_CRYSTALS)) crystals.forEach((c) => allCrystalNames.add(c.name));
  const world10Names = new Set((WORLD_CRYSTALS['10'] ?? []).map((c) => c.name));

  for (const recipe of HYBRID_RECIPES) {
    for (const parent of recipe.parents) {
      if (!allCrystalNames.has(parent)) flag(`Hybrid recipe result '${recipe.result}': parent '${parent}' doesn't match any WORLD_CRYSTALS entry`);
    }
    if (!world10Names.has(recipe.result)) {
      flag(`Hybrid recipe result '${recipe.result}' isn't in WORLD_CRYSTALS[10] -- it's creatable via Majorana but will never spawn wild`);
    }
  }

  // The reverse direction: every WORLD_CRYSTALS[10] entry should trace back
  // to some recipe (DESIGN.md §5's "hosts exactly the game's actual named
  // hybrid-recipe results ... and nothing else").
  const recipeResultNames = new Set(HYBRID_RECIPES.map((r) => r.result));
  for (const c of WORLD_CRYSTALS['10'] ?? []) {
    if (!recipeResultNames.has(c.name)) flag(`WORLD_CRYSTALS[10] entry '${c.name}' doesn't match any HYBRID_RECIPES result`);
  }
}

// 14. Every world 1-9 needs at least one quiz question -- an empty pool
// would make getWorldQuestion(world, ...) fall through with nothing to ask
// (harmless for a specific material with its own MATERIAL_QUESTIONS pool,
// but not for the world's baseline pool going empty outright).
for (const w of BUILT_WORLDS.filter((w) => w !== '10')) {
  const pool = WORLD_QUESTIONS[w];
  if (!pool || pool.length === 0) flag(`WORLD_QUESTIONS[${w}] is empty`);
}

// 15. Formula markup in the quiz pools. Question prompts and answers mark
// their formulas with `$...$` and ui/mathtext.ts typesets what is inside
// (subscripts, superscripts, a real square root); a malformed span renders
// as literal `$` in front of a player mid-battle, which nothing else here
// would catch since the string is still a perfectly valid string. Read from
// the raw source rather than the parsed tables so every pool is covered at
// once -- WORLD_QUESTIONS, MATERIAL_QUESTIONS, and the Analytic/Ultimate/
// machine-learning pools alike.
//
// Two further ways a formula reaches the player wrong while its markup is
// well formed. A `_` or `^` outside the delimiters is prose, so it is printed
// as it stands. And a script assigned twice on one atom keeps only the last
// one: a bare script takes the whole run of letters after its marker, so
// `c_iK_i` is c with the subscript `iK` and then with the subscript `i`, and
// the K is gone (`c_{i}K_i` keeps it). That one is found by running the game's
// own parser, lifted out of ui/mathtext.ts, and asking that every glyph written
// is a glyph drawn, so this check has no second copy of the grammar.
//
// An option that completes its prompt must not bring the article again: "is
// called a..." with the option "A vison".
{
  const mathSf = parseFile('src/ui/mathtext.ts');
  const PARSER_PARTS = ['UPRIGHT_WORDS', 'ITALIC_LETTER', 'SUP_CHARS', 'SUB_CHARS', 'row', 'mergeRuns', 'MathParser'];
  const nameOf = (stmt) => (ts.isVariableStatement(stmt) ? stmt.declarationList.declarations[0].name : stmt.name)?.getText(mathSf);
  const parts = PARSER_PARTS.map((name) => {
    const stmt = mathSf.statements.find((s) => nameOf(s) === name);
    if (!stmt) throw new Error(`content-lint: ${name} not found in ${mathSf.fileName}`);
    return stmt.getText(mathSf);
  });
  const js = ts.transpileModule(parts.join('\n'), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const { MathParser, SUP_CHARS, SUB_CHARS } = new Function(`${js}\nreturn { MathParser, SUP_CHARS, SUB_CHARS };`)();
  const drawnBy = (node) => {
    if (!node) return '';
    if (node.t === 'run') return node.text;
    if (node.t === 'script') return drawnBy(node.base) + drawnBy(node.sub) + drawnBy(node.sup);
    if (node.t === 'sqrt') return drawnBy(node.inner);
    if (node.t === 'row') return node.items.map(drawnBy).join('');
    return '';
  };
  // Fences, braces and spaces may group instead of being drawn, and the root
  // sign and the angle brackets are strokes, so none of them is counted.
  const glyphs = (text) => [...text].filter((c) => !/[\s(){}_^√⟨⟩]/.test(c)).map((c) => SUP_CHARS[c] ?? SUB_CHARS[c] ?? c);
  const lostIn = (span) => {
    const drawn = glyphs(new MathParser(span).parseSpan().map((item) => (item.t === 'node' ? drawnBy(item.node) : '')).join(''));
    return glyphs(span).filter((c) => {
      const at = drawn.indexOf(c);
      if (at === -1) return true;
      drawn.splice(at, 1);
      return false;
    });
  };
  const quizText = fs.readFileSync(path.join(gameDir, 'src/data/quiz.ts'), 'utf8');
  const fieldRe = /(prompt|correct|incorrect):\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')/g;
  const short = (t) => (t.length > 70 ? `${t.slice(0, 70)}...` : t);
  let m;
  let prompt = '';
  while ((m = fieldRe.exec(quizText)) !== null) {
    const body = m[2].slice(1, -1);
    if (m[1] === 'prompt') prompt = body;
    else if (/\b(a|an|the) ?\.\.\.$/i.test(prompt) && /^(a|an|the) /i.test(body)) flag(`quiz.ts ${m[1]} brings the article of its prompt again: "${short(body)}"`);
    const spans = body.split('$');
    if (spans.length % 2 === 0) {
      flag(`quiz.ts ${m[1]} has an unclosed formula span: "${short(body)}"`);
      continue;
    }
    if (spans.some((text, i) => i % 2 === 0 && /[_^]/.test(text))) {
      flag(`quiz.ts ${m[1]} has a _ or ^ outside a formula span, which is printed as it stands: "${short(body)}"`);
    }
    for (let i = 1; i < spans.length; i += 2) {
      const span = spans[i];
      const where = `quiz.ts ${m[1]} formula "${short(span)}"`;
      if (span.trim() === '') flag(`${where} is empty`);
      if (/[_^]$/.test(span)) flag(`${where} ends on a script marker with nothing to raise or drop`);
      if (/√$/.test(span)) flag(`${where} ends on a root sign with nothing under it`);
      for (const [open, close] of [['(', ')'], ['{', '}'], ['[', ']']]) {
        const depth = [...span].reduce((d, c) => d + (c === open ? 1 : c === close ? -1 : 0), 0);
        if (depth !== 0) flag(`${where} has unbalanced '${open}${close}'`);
      }
      const lost = lostIn(span);
      if (lost.length) flag(`${where} loses ${lost.join(' ')}: a second script on one atom replaces the first`);
    }
  }
}

// 16. The Lab's Tutorial station lists whichever topics a Story Mode save
// has actually reached, in TUTORIAL_TIPS' own declaration order (data/
// tutorial.ts's `visibleTutorialPages`), so that order has to be the order
// the game reveals them in and every topic has to be reachable at all.
// Three ways that goes wrong silently, none of which `tsc --noEmit` can
// see: a `kind: 'guardian'` topic naming a guardian who doesn't exist (the
// topic is then unreachable in Story Mode forever), those topics declared
// out of world order (the list reads out of sequence), and a `kind: 'tip'`
// topic with no contextual trigger site to fire it (also unreachable).
{
  const tutorialSf = parseFile('src/data/tutorial.ts');
  const TUTORIAL_TIPS = evalNode(findTopLevelConst(tutorialSf, 'TUTORIAL_TIPS'), tutorialSf);
  const guardianWorldById = new Map(Object.entries(WORLD_GUARDIANS_RAW).map(([world, g]) => [g.id, Number(world)]));
  const triggerSites =
    fs.readFileSync(path.join(gameDir, 'src/scenes/OverworldScene.ts'), 'utf8') +
    fs.readFileSync(path.join(gameDir, 'src/scenes/HubScene.ts'), 'utf8');

  let previousWorld = 0;
  let previousId = null;
  for (const [id, page] of Object.entries(TUTORIAL_TIPS)) {
    const unlock = page.unlock;
    if (unlock.kind === 'tip') {
      if (!triggerSites.includes(`showTutorialTip('${id}'`) && !triggerSites.includes(`TUTORIAL_TIPS.${id}`)) {
        flag(`TUTORIAL_TIPS['${id}'] is unlocked by its own contextual tip but nothing in OverworldScene/HubScene ever fires it`);
      }
      continue;
    }
    if (unlock.kind !== 'guardian') continue;
    const worlds = unlock.ids.map((guardianId) => {
      const world = guardianWorldById.get(guardianId);
      if (world === undefined) flag(`TUTORIAL_TIPS['${id}'] unlocks on guardian '${guardianId}', who isn't in WORLD_GUARDIANS`);
      return world;
    });
    const earliest = Math.min(...worlds.filter((w) => w !== undefined));
    if (!Number.isFinite(earliest)) continue;
    if (earliest < previousWorld) {
      flag(
        `TUTORIAL_TIPS['${id}'] unlocks in World ${earliest} but is declared after '${previousId}' (World ${previousWorld}) -- ` +
          `declaration order is the order the Tutorial station lists topics in, so it has to match the order the game reveals them`
      );
    }
    previousWorld = earliest;
    previousId = id;
  }
}

// 17. Orphan definite-assignment fields. A `private x!: T` declaration
// asserts to the compiler "something will assign this before any read," and
// the compiler then stops checking -- so if nothing ever does, every read is
// `undefined` with no diagnostic from `tsc --noEmit` anywhere, and the first
// method call on it throws at runtime. This project has shipped exactly that
// (a BattleScene text field declared, never assigned, read only on World
// 10's transmute path, which froze the game); a passing typecheck is
// structurally incapable of seeing it and a behavior check only sees it if
// its own route happens to reach that one read.
//
// What counts as an assignment is deliberately generous and name-only,
// matched across all of `src/` rather than within the declaring class: any
// assignment operator (`=`, `+=`, `??=`, ...) writing to a property access
// or a string-literal bracket access, `++`/`--`, a property target inside a
// destructuring assignment pattern, and a `for (obj.x of ...)` binding. Public
// `!:` fields on the scenes really are assigned from other files (panels
// under scenes/panels/ write `scene.playerMaterial`), and a same-named write
// anywhere suppressing a genuine orphan elsewhere is the failure mode worth
// having: a hit here always means something, which is the only way a check
// like this stays enabled.
{
  const srcDir = path.join(gameDir, 'src');
  const tsFiles = [];
  (function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.ts')) tsFiles.push(full);
    }
  })(srcDir);

  const declared = [];
  const assigned = new Set();
  const unquote = (s) => s.replace(/^['"`]|['"`]$/g, '');

  // Records whatever field name(s) `node` writes to when it appears on the
  // left of an assignment -- recursing through destructuring patterns, whose
  // targets parse as ordinary object/array *literals* rather than binding
  // patterns when they're assignment targets rather than declarations.
  const recordTarget = (node, sf) => {
    if (ts.isParenthesizedExpression(node)) return recordTarget(node.expression, sf);
    if (ts.isPropertyAccessExpression(node)) return void assigned.add(node.name.getText(sf));
    if (ts.isElementAccessExpression(node)) {
      const arg = node.argumentExpression;
      if (arg && ts.isStringLiteralLike(arg)) assigned.add(arg.text);
      return;
    }
    if (ts.isObjectLiteralExpression(node)) {
      for (const prop of node.properties) {
        if (ts.isPropertyAssignment(prop)) recordTarget(prop.initializer, sf);
        else if (ts.isSpreadAssignment(prop)) recordTarget(prop.expression, sf);
      }
      return;
    }
    if (ts.isArrayLiteralExpression(node)) return void node.elements.forEach((el) => recordTarget(el, sf));
    if (ts.isSpreadElement(node)) return recordTarget(node.expression, sf);
    // `[a = fallback] = xs` -- the target is the left of the default.
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) return recordTarget(node.left, sf);
  };

  for (const file of tsFiles) {
    const sf = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    const visit = (node) => {
      if (ts.isPropertyDeclaration(node) && node.exclamationToken && !node.initializer) {
        const owner = ts.isClassLike(node.parent) ? node.parent.name?.getText(sf) ?? '<anonymous class>' : '<unknown>';
        declared.push({
          file: path.relative(gameDir, file),
          line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1,
          owner,
          name: unquote(node.name.getText(sf)),
        });
      }
      if (
        ts.isBinaryExpression(node) &&
        node.operatorToken.kind >= ts.SyntaxKind.FirstAssignment &&
        node.operatorToken.kind <= ts.SyntaxKind.LastAssignment
      ) {
        recordTarget(node.left, sf);
      }
      if (
        (ts.isPrefixUnaryExpression(node) || ts.isPostfixUnaryExpression(node)) &&
        (node.operator === ts.SyntaxKind.PlusPlusToken || node.operator === ts.SyntaxKind.MinusMinusToken)
      ) {
        recordTarget(node.operand, sf);
      }
      if ((ts.isForOfStatement(node) || ts.isForInStatement(node)) && !ts.isVariableDeclarationList(node.initializer)) {
        recordTarget(node.initializer, sf);
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }

  definiteAssignmentFields = declared.length;
  for (const d of declared) {
    if (assigned.has(d.name)) continue;
    flag(
      `${d.file}:${d.line} ${d.owner}.${d.name} is declared with a definite-assignment '!' but nothing in src/ ever assigns it -- ` +
        `every read of it is undefined at runtime, and the '!' is exactly what stops tsc from saying so`
    );
  }
}

// 18. A compound that appears in more than one world's pool must look and
// fight the same in each. `hueStep` is chosen to separate siblings *within*
// one pool, so nothing stops two pools from picking different steps for the
// same compound -- and then it renders as two different colors, while
// `allCrystals()` keeps only the first pool's entry, so the Materialdex shows
// one of them and a field encounter in the other world shows the other. Type
// and variant are checked alongside it for the same reason, and so is the
// moveset (compared as a set): a compound's excitations are its own physics,
// not its host world's, and a by-name lookup (findMaterialByName, which
// Anderson's learnable-move step reads the host's moves from) returns the
// first pool's entry, so a second moveset would never be offered there.
{
  const byName = new Map();
  for (const world of BUILT_WORLDS) {
    for (const c of WORLD_CRYSTALS[world] ?? []) {
      if (!byName.has(c.name)) byName.set(c.name, []);
      byName.get(c.name).push({ world, ...c });
    }
  }
  for (const [name, entries] of byName) {
    if (entries.length < 2) continue;
    for (const field of ['type', 'hueStep', 'variantOverride', 'shortName', 'moves']) {
      const values = new Map();
      for (const e of entries) {
        const key = field === 'moves' ? JSON.stringify([...(e.moves ?? [])].sort()) : JSON.stringify(e[field] ?? null);
        if (!values.has(key)) values.set(key, []);
        values.get(key).push(e.world);
      }
      if (values.size < 2) continue;
      const shown = Array.from(values, ([v, worlds]) => `${v} in world ${worlds.join('/')}`).join(', ');
      flag(
        `'${name}' appears in ${entries.length} world pools with a different ${field} in each (${shown}) -- ` +
          `one compound has to look and fight the same everywhere it spawns, and allCrystals() keeps only the first pool's entry, ` +
          `so the Materialdex and a field encounter would disagree`
      );
    }
  }
}

// 19. Text Length. Every text the Settings station's Text Length row governs
// is written twice, and this check is what keeps the two lengths consistent
// across all of it: the story screens (world lore, rival taunts, the beats
// between worlds, the finale), the tutorial popups, the guardians' panel
// prose (opening lines, Noether's stat paragraphs, Bloch's world blurbs),
// the Qumatex blurb the end-of-battle summary shows, and the Moves station's
// quasiparticle paragraphs. One rule for all of them:
//   - a governed text of BRIEF_MIN_WORDS words or more (data/settings.ts) has
//     a Brief sibling, and a shorter one is already brief and has none, so it
//     reads the same at both lengths;
//   - each Brief is between ENTRY_RATIO_MIN and ENTRY_RATIO_MAX of its
//     Detailed sibling's words: short enough to be brief, long enough that it
//     gave up texture rather than a claim;
//   - each table as a whole stays at or under TABLE_RATIO_MAX, held table by
//     table, so a long table cannot hide a short one that drifted (the
//     finale's five texts against the lore's twenty pages).
// The readers (worldLoreFor, materialBlurbFor, ...) fall back to Detailed for
// a missing Brief, so a text written once still plays; this check is what
// keeps that fallback a safety net rather than the quiet reason a Brief
// setting shows the full text.
//
// The one-line effect descriptions (a Kondo cloud's Move.description, a
// passive's) are the other side of the same rule: they have a single version,
// so each has to stay under BRIEF_MIN_WORDS words.
{
  const settingsSf = parseFile('src/data/settings.ts');
  const BRIEF_MIN_WORDS = evalNode(findTopLevelConst(settingsSf, 'BRIEF_MIN_WORDS'), settingsSf);
  const ENTRY_RATIO_MIN = 0.25;
  const ENTRY_RATIO_MAX = 0.45;
  const TABLE_RATIO_MAX = 0.4;
  const words = (s) => s.split(/\s+/).filter(Boolean).length;

  // pairs: [label, detailed, brief | undefined].
  const holdTable = (label, pairs) => {
    let detailedTotal = 0;
    let briefTotal = 0;
    for (const [entry, detailed, brief] of pairs) {
      const hasBrief = typeof brief === 'string' && brief.trim() !== '';
      if (words(detailed) < BRIEF_MIN_WORDS) {
        if (hasBrief) {
          flag(
            `${entry} is ${words(detailed)} words, under the ${BRIEF_MIN_WORDS} a Brief version starts at -- ` +
              `it is already brief, so drop its Brief sibling and let it read the same at both lengths`
          );
        }
        continue;
      }
      if (!hasBrief) {
        flag(`${entry} has no Brief version -- the Text Length setting's Brief default would show the Detailed text here`);
        continue;
      }
      const ratio = words(brief) / words(detailed);
      if (ratio > ENTRY_RATIO_MAX) {
        flag(`${entry}'s Brief text is ${words(brief)} words against ${words(detailed)} Detailed (${ratio.toFixed(2)}, over ${ENTRY_RATIO_MAX}), not brief`);
      } else if (ratio < ENTRY_RATIO_MIN) {
        flag(
          `${entry}'s Brief text is ${words(brief)} words against ${words(detailed)} Detailed (${ratio.toFixed(2)}, under ${ENTRY_RATIO_MIN}) -- ` +
            `cut that far it has given up a claim, not just texture`
        );
      }
      detailedTotal += words(detailed);
      briefTotal += words(brief);
    }
    if (detailedTotal && briefTotal / detailedTotal > TABLE_RATIO_MAX) {
      flag(
        `the Brief ${label} text totals ${briefTotal} words against ${detailedTotal} Detailed (${(briefTotal / detailedTotal).toFixed(2)}), ` +
          `above the ${TABLE_RATIO_MAX} that keeps Brief near the third the Settings panel promises`
      );
    }
  };

  // A table keyed the same way at both lengths, each value one string.
  const flatTable = (file, name) => {
    const sf = parseFile(file);
    const detailed = evalNode(findTopLevelConst(sf, name), sf);
    const brief = evalNode(findTopLevelConst(sf, `${name}_BRIEF`), sf);
    for (const key of Object.keys(brief)) {
      if (!(key in detailed)) flag(`${name}_BRIEF[${key}] names no ${name} entry`);
    }
    return Object.keys(detailed).map((key) => [`${name}[${key}]`, detailed[key], brief[key]]);
  };
  // A table keyed by world, each value an object of named parts.
  const nestedTable = (file, name, fields) => {
    const sf = parseFile(file);
    const detailed = evalNode(findTopLevelConst(sf, name), sf);
    const brief = evalNode(findTopLevelConst(sf, `${name}_BRIEF`), sf);
    for (const key of Object.keys(brief)) {
      if (!(key in detailed)) flag(`${name}_BRIEF[${key}] names no ${name} entry`);
    }
    const pairs = [];
    for (const key of Object.keys(detailed)) {
      for (const field of fields) pairs.push([`${name}[${key}].${field}`, detailed[key][field], brief[key]?.[field]]);
    }
    return pairs;
  };

  // The story screens, one table each.
  holdTable('world lore', nestedTable('src/data/worldLore.ts', 'WORLD_LORE', ['page1', 'page2']));
  holdTable('rival taunt', nestedTable('src/data/worldLore.ts', 'RIVAL_TAUNTS', ['part1', 'part2']));
  holdTable('story beat', flatTable('src/data/story.ts', 'STORY_BEATS'));
  {
    const storySf = parseFile('src/data/story.ts');
    const single = (name) => [
      name,
      evalNode(findTopLevelConst(storySf, name), storySf),
      evalNode(findTopLevelConst(storySf, `${name}_BRIEF`), storySf),
    ];
    const pairs = [single('FINALE_BODY'), single('FINALE_VICTORY_LINE'), single('FINALE_DEFEAT_LINE')];
    // The finale's stage screens: both stages, each with a title, a body and
    // a button at both lengths, the body paired like every other
    // twice-written text and the title and button identical at both (the
    // name a stage stands under is not a matter of length).
    const detailed = evalNode(findTopLevelConst(storySf, 'FINALE_STAGES'), storySf);
    const brief = evalNode(findTopLevelConst(storySf, 'FINALE_STAGES_BRIEF'), storySf);
    for (const stage of ['2', '3']) {
      const d = detailed[stage];
      const b = brief[stage];
      if (!d) { flag(`FINALE_STAGES[${stage}] is missing`); continue; }
      for (const field of ['title', 'body', 'button']) {
        if (typeof d[field] !== 'string' || !d[field].trim()) flag(`FINALE_STAGES[${stage}].${field} is empty`);
      }
      if (!b) { flag(`FINALE_STAGES_BRIEF[${stage}] is missing`); continue; }
      if (b.title !== d.title) flag(`FINALE_STAGES_BRIEF[${stage}].title '${b.title}' differs from the Detailed '${d.title}'`);
      if (b.button !== d.button) flag(`FINALE_STAGES_BRIEF[${stage}].button '${b.button}' differs from the Detailed '${d.button}'`);
      pairs.push([`FINALE_STAGES[${stage}].body`, d.body, b.body]);
    }
    // The after-story, one screen per later epoch: a title and a body at both
    // lengths, held the way the stage screens are.
    const after = evalNode(findTopLevelConst(storySf, 'AFTER_STORY'), storySf);
    const afterBrief = evalNode(findTopLevelConst(storySf, 'AFTER_STORY_BRIEF'), storySf);
    for (const epoch of ['2', '3']) {
      const d = after[epoch];
      const b = afterBrief[epoch];
      if (!d) { flag(`AFTER_STORY[${epoch}] is missing`); continue; }
      for (const field of ['title', 'body']) {
        if (typeof d[field] !== 'string' || !d[field].trim()) flag(`AFTER_STORY[${epoch}].${field} is empty`);
      }
      if (!b) { flag(`AFTER_STORY_BRIEF[${epoch}] is missing`); continue; }
      if (b.title !== d.title) flag(`AFTER_STORY_BRIEF[${epoch}].title '${b.title}' differs from the Detailed '${d.title}'`);
      pairs.push([`AFTER_STORY[${epoch}].body`, d.body, b.body]);
    }
    holdTable('finale', pairs);
  }

  // The tutorial popups: every topic that plays as a popup
  // (`unlock.kind === 'tip'`) is governed, and nothing else carries a Brief
  // body, since a station-only topic never pops up and the Tutorial station
  // always shows the full body.
  {
    const tutorialSf = parseFile('src/data/tutorial.ts');
    const tips = evalNode(findTopLevelConst(tutorialSf, 'TUTORIAL_TIPS'), tutorialSf);
    const tipBrief = evalNode(findTopLevelConst(tutorialSf, 'TUTORIAL_TIP_BRIEF'), tutorialSf);
    const pairs = [];
    for (const [id, page] of Object.entries(tips)) {
      if (page.unlock?.kind !== 'tip') {
        if (tipBrief[id] !== undefined) flag(`TUTORIAL_TIP_BRIEF.${id} exists, but '${id}' never plays as a popup, so nothing reads it`);
        continue;
      }
      pairs.push([`tutorial popup '${id}'`, page.body, tipBrief[id]]);
    }
    for (const id of Object.keys(tipBrief)) {
      if (!(id in tips)) flag(`TUTORIAL_TIP_BRIEF.${id} names no TUTORIAL_TIPS topic`);
    }
    // Where the walking arrows are on screen a topic that names a key or a click
    // has bodies of its own, and those name neither.
    const finger = evalNode(findTopLevelConst(tutorialSf, 'TUTORIAL_TIP_FINGER'), tutorialSf);
    const KEYS = /\b(Space|Enter|arrow keys|keyboard|click(ed)?)\b/i;
    for (const [id, page] of Object.entries(tips)) {
      const named = [page.body, tipBrief[id]].map((text) => KEYS.exec(text ?? '')?.[0]).find(Boolean);
      if (named && !finger[id]) flag(`the tutorial topic '${id}' names '${named}' and has no TUTORIAL_TIP_FINGER entry for a phone`);
      for (const [length, text] of Object.entries(finger[id] ?? {})) {
        const key = KEYS.exec(text)?.[0];
        if (key) flag(`TUTORIAL_TIP_FINGER.${id}.${length} names '${key}', which a phone does not have`);
      }
      if (finger[id]) pairs.push([`tutorial popup '${id}' for a finger`, finger[id].body, finger[id].brief]);
    }
    holdTable('tutorial popup', pairs);
  }

  // The guardian panels' own prose: the paragraph under a stat in Noether's
  // shop, the blurb under a destination in Bloch's, and every guardian's
  // opening line in both modes.
  holdTable('stat', flatTable('src/data/statLore.ts', 'STAT_LORE'));
  holdTable('world blurb', flatTable('src/data/worldFlavor.ts', 'WORLD_FLAVOR'));
  {
    const sf = parseFile('src/data/guardianQuotes.ts');
    const detailed = evalNode(findTopLevelConst(sf, 'GUARDIAN_QUOTES'), sf);
    const brief = evalNode(findTopLevelConst(sf, 'GUARDIAN_QUOTES_BRIEF'), sf);
    const pairs = [];
    for (const [id, quote] of Object.entries(detailed)) {
      for (const field of ['story', 'superposition']) {
        const line = quote[field];
        const briefLine = brief[id]?.[field];
        if (line === undefined) {
          if (briefLine !== undefined) flag(`GUARDIAN_QUOTES_BRIEF.${id}.${field} exists, but ${id} has no ${field} line to shorten`);
          continue;
        }
        pairs.push([`GUARDIAN_QUOTES.${id}.${field}`, line, briefLine]);
      }
    }
    for (const id of Object.keys(brief)) {
      if (!(id in detailed)) flag(`GUARDIAN_QUOTES_BRIEF.${id} names no guardian`);
    }
    holdTable('guardian quote', pairs);
  }

  // The Qumatex blurb the end-of-battle summary shows (per compound, and the
  // per-type fallback a compound without its own entry takes), and the
  // quasiparticle paragraph in the Lab's Moves station.
  holdTable('Qumatex blurb', flatTable('src/data/materialdex.ts', 'MATERIAL_BLURBS'));
  {
    const materialdexSf = parseFile('src/data/materialdex.ts');
    const blurbs = evalNode(findTopLevelConst(materialdexSf, 'MATERIAL_BLURBS'), materialdexSf);
    for (const name of new Set(Object.values(WORLD_CRYSTALS).flat().map((c) => c.name))) {
      if (!(name in blurbs)) flag(`MATERIAL_BLURBS has no entry for the wild crystal '${name}' -- its page would show the text of its type`);
    }
  }
  holdTable('type fallback blurb', flatTable('src/data/materialdex.ts', 'TYPE_FALLBACK_BLURBS'));
  holdTable('quasiparticle', flatTable('src/data/moveLore.ts', 'MOVE_CLASS_LORE'));

  // The single-version one-liners.
  const BUILT_IN_PASSIVES = evalNode(findTopLevelConst(passivesSf, 'BUILT_IN_PASSIVES'), passivesSf);
  const oneLiners = [
    ...Object.values(MOVES).map((m) => [`MOVES['${m.id}'].description`, m.description]),
    ...Object.values(PASSIVES).map((p) => [`PASSIVES['${p.id}'].description`, p.description]),
    ...Object.values(BUILT_IN_PASSIVES).map((p) => [`BUILT_IN_PASSIVES['${p.id}'].description`, p.description]),
  ];
  for (const [entry, text] of oneLiners) {
    if (typeof text !== 'string') continue;
    if (words(text) >= BRIEF_MIN_WORDS) {
      flag(
        `${entry} is ${words(text)} words -- an effect description has a single version, shown at both Text Length settings, ` +
          `so it has to stay under ${BRIEF_MIN_WORDS}`
      );
    }
  }
}

// The panes that describe a Kondo cloud swap a phrase of its description for
// the number of the level it is carried at (panels/cloudDescription.ts). A
// phrase that a description does not contain would leave the uncorrected text up.
{
  const source = fs.readFileSync(path.join(gameDir, 'src/scenes/panels/cloudDescription.ts'), 'utf8');
  const phrases = [...source.matchAll(/base\.replace\('([^']+)'/g)].map((m) => m[1]);
  const clouds = KONDO_MOVE_IDS.map((id) => MOVES[id].description);
  if (phrases.length === 0) flag('panels/cloudDescription.ts: no phrase found to check');
  for (const phrase of phrases) {
    if (!clouds.some((text) => text.includes(phrase))) flag(`panels/cloudDescription.ts replaces '${phrase}', which no Kondo cloud's description contains`);
  }
  for (const id of KONDO_MOVE_IDS) {
    if (!phrases.some((phrase) => MOVES[id].description.includes(phrase))) flag(`MOVES['${id}'].description has none of the phrases panels/cloudDescription.ts replaces`);
  }
}

// Charge Screening halves what mobile charge can screen, and some of it is neutral.
{
  const channels = evalNode(findTopLevelConst(materialsSf, 'SCREENING_CHANNELS'), materialsSf);
  const neutral = ['plasmon', 'ferron', 'electromagnon'].filter((c) => channels[c].includes('charge'));
  if (neutral.length && /carr(y|ies|ying) charge/.test(MOVES.chargeScreening.description)) {
    flag(`MOVES['chargeScreening'].description asks for a quasiparticle that carries charge, but it also halves ${neutral.join(', ')}`);
  }
}

// 20. No dash punctuation, no colon or semicolon, no `->`, and no paper citation in
// anything a player reads (STYLE.md): no em or en dash, no spaced `--`, no "et al.", arXiv number, DOI
// or journal, in any string literal of src/, in README.md or in
// docs/. A string handed to `console` or to an Error is for whoever is
// developing the game and is left alone, as is data/integrity.ts, whose
// strings are all of that kind. A colon is common in an id or a shader, so it
// is looked for in the texts scripts/i18n.mjs reads out of the source and in
// what is handed to `say`, `sayCount` and `tr`.
{
  const COLON = /[:;]/;
  for (const text of englishTexts().keys()) {
    if (COLON.test(text)) flag(`has a colon or a semicolon in text a player reads: ${JSON.stringify(text.slice(0, 90))}`);
    if (/[-=]>/.test(text)) flag(`has an arrow of code in text a player reads: ${JSON.stringify(text.slice(0, 90))}`);
  }
  const DASH = /[\u2013\u2014]|(^|\s)--(\s|$)/;
  const CITATION = /\bet al\b|\barxiv\b|\bdoi\b|\bPhys\. ?Rev|\bNat\. (Phys|Mater|Commun)|\bPRL\b|\bPRB\b/i;
  const wrongIn = (text) => (DASH.test(text) ? 'a dash' : CITATION.test(text) ? 'a paper citation' : null);
  const forDevelopers = (node) => {
    for (let n = node.parent; n; n = n.parent) {
      if (ts.isNewExpression(n) && /Error$/.test(n.expression.getText())) return true;
      if (ts.isCallExpression(n) && /^console\./.test(n.expression.getText())) return true;
    }
    return false;
  };
  const sources = (dir) =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = path.join(dir, e.name);
      return e.isDirectory() ? sources(p) : e.name.endsWith('.ts') ? [p] : [];
    });
  for (const file of sources(path.join(gameDir, 'src'))) {
    const rel = path.relative(gameDir, file);
    if (rel === path.join('src', 'data', 'integrity.ts')) continue;
    const sf = parseFile(rel);
    const visit = (node) => {
      const literal = ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node);
      const said = literal && ts.isCallExpression(node.parent) && /^(say|sayCount|tr)$/.test(node.parent.expression.getText());
      const wrong = literal && (wrongIn(node.text) ?? (said && COLON.test(node.text) ? 'a colon or a semicolon' : null));
      if (wrong && !forDevelopers(node)) {
        const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
        flag(`${rel}:${line} has ${wrong} in text a player reads: ${JSON.stringify(node.text.slice(0, 90))}`);
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  const repoRoot = path.resolve(gameDir, '..');
  const pages = ['README.md', ...fs.readdirSync(path.join(repoRoot, 'docs')).filter((f) => f.endsWith('.md')).map((f) => path.join('docs', f))];
  for (const page of pages) {
    let fenced = false;
    // Comments are not rendered; blanked rather than cut, to keep line numbers.
    const text = fs.readFileSync(path.join(repoRoot, page), 'utf8').replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ' '));
    text.split('\n').forEach((line, i) => {
      if (/^\s*```/.test(line)) fenced = !fenced;
      else if (!fenced) {
        const read = line.replace(/`[^`]*`/g, '');
        // What is left of a line once addresses, tags and table rules are out;
        // the alternative text of a picture is read aloud, so it stays.
        const prose = read
          .replace(/\]\([^)]*\)/g, ']')
          .replace(/<[^>]*>/g, (tag) => /alt="([^"]*)"/.exec(tag)?.[1] ?? '')
          .replace(/https?:\/\/\S+/g, '')
          .replace(/&\w+;/g, '');
        const wrong = wrongIn(read) ?? (COLON.test(prose) && !/^[\s|:-]+$/.test(prose) ? 'a colon or a semicolon' : null);
        if (wrong) flag(`${page}:${i + 1} has ${wrong} in text a player reads: ${JSON.stringify(line.trim().slice(0, 90))}`);
      }
    });
  }
}

// 21. The Ultraquantum edition stays hidden until it is published. Its files
// are fetched only through data/edition.ts, so nothing else imports more than
// types of them. The docs explain it in sections of its own, and only
// docs/ultraquantum.md has tables of it, so no table of the original game lists
// a crystal, an attack or a passive of it. Its ordering
// questions have three different options each, and each world has at least six,
// so that a new try of the last fight does not repeat them.
{
  const inside = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? inside(path.join(dir, e.name)) : [path.join(dir, e.name)]));
  for (const file of inside(path.join(gameDir, 'src')).filter((f) => f.endsWith('.ts'))) {
    const rel = path.relative(path.join(gameDir, 'src'), file);
    if (rel.startsWith('ultraquantum') || rel === path.join('data', 'edition.ts')) continue;
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      if (/(from|import\()\s*'[^']*\/ultraquantum(\/[^']*)?'/.test(line) && !/^import type /.test(line)) flag(`src/${rel} loads the hidden edition: ${line.trim().slice(0, 90)}`);
    }
  }
  const root = path.resolve(gameDir, '..');
  for (const page of fs.readdirSync(path.join(root, 'docs')).filter((f) => f.endsWith('.md') && f !== 'ultraquantum.md')) {
    for (const [block, name] of fs.readFileSync(path.join(root, 'docs', page), 'utf8').matchAll(/<!-- GENERATED:(\w+) START -->[\s\S]*?<!-- GENERATED:\1 END -->/g)) {
      if (/ultra|fibonacci|maelstrom|cataclysm|super-moir|elastic scattering/i.test(block)) flag(`docs/${page} lists something of the edition in ${name}`);
    }
  }
  const questions = findTopLevelConst(parseFile('src/ultraquantum/orderingQuestions.ts'), 'ORDERING_QUESTIONS');
  const perWorld = new Map();
  for (const q of questions.elements) {
    const world = Number(q.properties.find((p) => p.name.getText() === 'world').initializer.text);
    perWorld.set(world, (perWorld.get(world) ?? 0) + 1);
    const order = q.properties.find((p) => p.name.getText() === 'order').initializer.elements.map((e) => e.text);
    if (new Set(order).size !== 3) flag(`an ordering question has not three different options: ${JSON.stringify(order)}`);
  }
  for (let world = 1; world <= 10; world++) {
    if ((perWorld.get(world) ?? 0) < 6) flag(`world ${world} has ${perWorld.get(world) ?? 0} ordering questions, and the last fight needs 6`);
  }
}

// 22. Every fault that check-the-checks.mjs plants still finds its text, once, so that the long
// run of that script does not stop on a line that was written anew.
{
  const script = fs.readFileSync(path.join(gameDir, 'scripts/check-the-checks.mjs'), 'utf8');
  const from = script.indexOf('const FAULTS = [');
  const faults = new Function(`return ${script.slice(from + 'const FAULTS = '.length, script.indexOf('\n];', from) + 2)}`)();
  for (const fault of faults) {
    for (const { file = fault.file, find } of [fault, ...(fault.also ?? [])]) {
      const times = fs.readFileSync(path.join(gameDir, file), 'utf8').split(find).length - 1;
      if (times !== 1) flag(`the planted fault "${fault.name}" finds its text ${times} times in ${file}`);
    }
  }
}

// What the Lab is. The welcome says it in all four of its texts, and the quantum
// intelligence answers it in the last talk of the edition, so the two share their
// words, and so does the song that the player half remembers. Nobody has been met at
// the first welcome, so its words on the room name no guardian.
{
  const tutorialSf = parseFile('src/data/tutorial.ts');
  const again = evalNode(findTopLevelConst(tutorialSf, 'SUPERPOSITION_WELCOME'), tutorialSf);
  const welcomes = {
    'TUTORIAL_TIPS.lab': evalNode(findTopLevelConst(tutorialSf, 'TUTORIAL_TIPS'), tutorialSf).lab.body,
    'TUTORIAL_TIP_BRIEF.lab': evalNode(findTopLevelConst(tutorialSf, 'TUTORIAL_TIP_BRIEF'), tutorialSf).lab,
    'SUPERPOSITION_WELCOME.body': again.body,
    'SUPERPOSITION_WELCOME.brief': again.brief,
  };
  for (const [name, text] of Object.entries(welcomes)) {
    const room = text.split('\n\n').find((p) => p.startsWith('This room is the Lab.')) ?? '';
    for (const words of ['mind palace', 'cool and quiet', 'feels like home']) if (!room.includes(words)) flag(`${name} does not say '${words}' of the Lab`);
    if (/guardian/i.test(room)) flag(`${name} names the guardians where it says what the Lab is`);
  }
  const talk = fs.readFileSync(path.join(gameDir, 'src/ultraquantum/story.ts'), 'utf8');
  if (!/reply: 'And the Lab\?' \},\n\s*\{ says: 'A cool and quiet room,[^']*You were always at home\.'/.test(talk)) flag("the last talk does not answer 'And the Lab?' in the words of the welcome");
  if (!/id: 'end2'.*in a cool and quiet room, and you almost remember the door/.test(talk)) flag("'One song' does not have the room of the welcome");
}

// --- report -----------------------------------------------------------

if (issues.length === 0) {
  console.log(
    `content-lint: clean -- ${Object.keys(MOVES).length} moves, ${MATERIAL_TYPES.size} types, ${HYBRID_RECIPES.length} hybrid recipes, ` +
      `${BUILT_WORLDS.length} worlds, ${definiteAssignmentFields} definite-assignment fields, no issues found.`
  );
  process.exit(0);
} else {
  console.log(`content-lint: ${issues.length} issue(s) found:\n`);
  issues.forEach((msg) => console.log(`  - ${msg}`));
  process.exit(1);
}
