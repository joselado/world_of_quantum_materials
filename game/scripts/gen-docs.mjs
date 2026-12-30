// Regenerates the generated-table sections of the top-level docs/*.md files
// from the actual game data (src/data/materials.ts, src/data/passives.ts) --
// so a table of moves/crystals/hybrids/passives is never hand-copied out of
// sync with the code that actually defines it. Parses those files with the
// TypeScript compiler API rather than importing them, since materials.ts
// pulls in Phaser (art/colors.ts) at module scope, which needs browser
// globals (`navigator`, `window`) Node doesn't have -- static AST literals
// are all this needs anyway. The numbers of the Ultraquantum edition are the
// exception: src/ultraquantum/rules.ts is without Phaser and holds formulas, so
// it is built and imported, and docs/ultraquantum.md quotes what the game
// computes.
//
// Each docs/*.md file owns its own hand-written prose plus one or more
// `<!-- GENERATED:<name> START -->` / `<!-- GENERATED:<name> END -->`
// marker pairs; this script only ever replaces the text between a matching
// pair, so prose around the tables survives untouched. Run via `npm run
// docs` (or `node scripts/gen-docs.mjs` directly) after any change to
// MOVES/WORLD_CRYSTALS/WORLD_RIVALS/HYBRID_RECIPES/MOVE_COMPATIBILITY/
// PASSIVES -- CLAUDE.md asks for this to be re-run whenever one of those
// changes -- and after a change to the numbers, the essences, the recipes or the
// AI guardians of src/ultraquantum/. `npm run docs:check` writes nothing and exits 1 when a table is
// behind the data.

import ts from 'typescript';
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const gameDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(gameDir, '..');
const docsDir = path.join(repoRoot, 'docs');
const CHECK = process.argv.includes('--check');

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

// Reduces a literal AST node to a plain JS value -- string/number/bool
// literals, array/object literals recursively, and calls/`new` expressions
// as a tagged {__call|__new, args} shape (this file never needs to *run*
// crystal()/namedResult(), just read the literal arguments passed to them).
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
  // `crystal()`'s optional trailing params (variantOverride, shortName) are
  // sometimes skipped positionally via an explicit `undefined` literal
  // rather than omitted -- read as plain JS `undefined`, same as omitting
  // the argument entirely would.
  if (ts.isIdentifier(node) && node.text === 'undefined') return undefined;
  throw new Error(`gen-docs: don't know how to read a ${ts.SyntaxKind[node.kind]} node: ${node.getText(sf)}`);
}

// No `maxHp` here -- crystal() takes no HP argument at all (no Material
// carries intrinsic HP; both an ordinary wild's and a rival's max HP are
// computed live from the current world by BattleScene, data/balance.ts's
// wildHpForWorld/rivalHpForWorld).
function crystalFromCall(call) {
  const [name, type, moves, hueStep, variant] = call.args;
  return { name, type, moves, hueStep: hueStep ?? 0, variant };
}

// --- materials.ts -----------------------------------------------------

const materialsSf = parseFile('src/data/materials.ts');

const MOVES = evalNode(findTopLevelConst(materialsSf, 'MOVES'), materialsSf);
const ANALYTIC_MOVE_IDS = evalNode(findTopLevelConst(materialsSf, 'ANALYTIC_MOVE_IDS'), materialsSf);
const ULTIMATE_MOVE_IDS = evalNode(findTopLevelConst(materialsSf, 'ULTIMATE_MOVE_IDS'), materialsSf);
const GOLEM_MOVE_IDS = evalNode(findTopLevelConst(materialsSf, 'GOLEM_MOVE_IDS'), materialsSf);

const WORLD_CRYSTALS_RAW = evalNode(findTopLevelConst(materialsSf, 'WORLD_CRYSTALS'), materialsSf);
const WORLD_CRYSTALS = Object.fromEntries(
  Object.entries(WORLD_CRYSTALS_RAW).map(([world, calls]) => [world, calls.map(crystalFromCall)])
);

const WORLD_RIVALS_RAW = evalNode(findTopLevelConst(materialsSf, 'WORLD_RIVALS'), materialsSf);
const WORLD_RIVALS = Object.fromEntries(
  Object.entries(WORLD_RIVALS_RAW)
    // World 10's rival ("The Adapted") has no fixed type -- its `type` field
    // in the source is only a placeholder for the pre-battle overworld/
    // dialogue preview (BattleScene decides its type live, see that file's
    // own comment), so it's excluded here the same way World 9's rival
    // already is by having no WORLD_RIVALS entry at all (see docs/crystals.md's
    // own prose). It's also not a `crystal(...)` call like every other entry
    // here (a plain object literal instead, since its look isn't derived
    // from any real type), so it wouldn't survive crystalFromCall() below
    // anyway.
    .filter(([world]) => world !== '10')
    .map(([world, call]) => [world, crystalFromCall(call)])
);

const HYBRID_RECIPES_RAW = evalNode(findTopLevelConst(materialsSf, 'HYBRID_RECIPES'), materialsSf);
const HYBRID_RECIPES = HYBRID_RECIPES_RAW.map((r) => ({ parents: r.parents, result: r.result.args[0] }));

const MOVE_COMPATIBILITY = evalNode(findTopLevelConst(materialsSf, 'MOVE_COMPATIBILITY'), materialsSf);
const QUASIPARTICLE_NAMES = evalNode(findTopLevelConst(materialsSf, 'QUASIPARTICLE_NAMES'), materialsSf);
const MATERIAL_TYPE_NAMES = evalNode(findTopLevelConst(materialsSf, 'MATERIAL_TYPE_NAMES'), materialsSf);

// Player-facing labels, never a raw camelCase identifier -- same maps
// materials.ts's own quasiparticleLabel()/materialTypeLabel() read from at
// runtime, so a docs table and the in-game UI always agree on a name.
const classLabel = (cls) => QUASIPARTICLE_NAMES[cls] ?? cls;
const typeLabel = (type) => MATERIAL_TYPE_NAMES[type] ?? type;

// --- passives.ts --------------------------------------------------------

const passivesSf = parseFile('src/data/passives.ts');
const PASSIVES = evalNode(findTopLevelConst(passivesSf, 'PASSIVES'), passivesSf);

// --- markdown builders ----------------------------------------------------

function table(headers, rows) {
  const line = (cells) => `| ${cells.join(' | ')} |`;
  return [line(headers), line(headers.map(() => '---')), ...rows.map(line)].join('\n');
}

// Mirrors README.md's "The ten worlds" table -- not itself derivable from
// materials.ts (world/topic names only exist there as comments), so this is
// the one hand-maintained lookup in this script; keep the two in sync if a
// world's topic ever changes.
const WORLD_TOPICS = {
  1: 'Second quantization, mean-field, symmetry breaking',
  2: 'Symmetries, tight-binding band structure',
  3: 'Topological band theory',
  4: 'Integer and fractional quantum Hall effect',
  5: 'Superconductivity, Nambu representation, Majoranas',
  6: 'Classical magnetism and magnons',
  7: 'Quantum entanglement and tensor networks',
  8: 'Quantum magnetism, spinons, Kondo physics',
  9: 'Excitations and defects',
  10: 'Machine learning for quantum materials',
};

function genQuasiparticles() {
  const classToTypes = {};
  for (const [type, classes] of Object.entries(MOVE_COMPATIBILITY)) {
    for (const cls of classes) (classToTypes[cls] ??= []).push(type);
  }
  const allTypeCount = Object.keys(MOVE_COMPATIBILITY).length;
  const moveRows = Object.values(MOVES)
    // Golem moves are opponent-only, so they stay out of a table that tells a
    // player which moves they can use.
    .filter(
      (m) =>
        !ANALYTIC_MOVE_IDS.includes(m.id) &&
        !ULTIMATE_MOVE_IDS.includes(m.id) &&
        !GOLEM_MOVE_IDS.includes(m.id) &&
        m.class !== 'screening'
    )
    .sort((a, b) => a.power - b.power)
    .map((m) => {
      const types = classToTypes[m.class] ?? [];
      const typesCell = types.length === allTypeCount ? 'Every type' : types.map(typeLabel).sort().join(', ');
      return [m.name, classLabel(m.class), String(m.power), typesCell];
    });
  const movesTable = table(['Move', 'Quasiparticle', 'Power', 'Crystal types that can use it'], moveRows);

  const compatRows = Object.entries(MOVE_COMPATIBILITY)
    .map(([type, classes]) => [typeLabel(type), classes.map(classLabel).sort().join(', ')])
    .sort((a, b) => a[0].localeCompare(b[0]));
  const compatTable = table(['Crystal type', 'Quasiparticles it can host'], compatRows);

  return { movesTable, compatTable };
}

// No Max HP column -- no Material carries intrinsic HP (data/types.ts's own
// comment on Material); both an ordinary wild's and a rival's max HP in
// battle are computed live from the current world, not per-species, so
// there's no fixed per-crystal number left to show here.
function genCrystals() {
  const worldSections = Object.entries(WORLD_CRYSTALS)
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([world, crystals]) => {
      const rows = [...crystals]
        .sort((a, b) => typeLabel(a.type).localeCompare(typeLabel(b.type)) || a.name.localeCompare(b.name))
        .map((c) => [c.name, typeLabel(c.type)]);
      // A comma, since this heading is player-facing output, which carries
      // neither a dash nor a colon (STYLE.md).
      return `### World ${world}, ${(WORLD_TOPICS[world] ?? '').replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}\n\n${table(['Crystal', 'Type'], rows)}`;
    });
  const rivalRows = Object.entries(WORLD_RIVALS)
    .sort(([a], [b]) => Number(a) - Number(b))
    .map(([world, c]) => [world, c.name, typeLabel(c.type)]);
  const rivalsTable = table(['World', 'Rival', 'Type'], rivalRows);
  return { worldsBlock: worldSections.join('\n\n'), rivalsTable };
}

function genHybrids() {
  const recipeRows = HYBRID_RECIPES.map((r) => [r.parents[0], r.parents[1], r.result]);
  const recipesTable = table(['Parent A', 'Parent B', 'Result'], recipeRows);
  return { recipesTable };
}

function genGuardianPassives() {
  const section = (owner, title) => {
    const rows = Object.values(PASSIVES)
      .filter((p) => p.owner === owner)
      .map((p) => [p.name, p.description, String(p.slots), String(p.cost)]);
    return `#### ${title}\n\n${table(['Passive', 'Effect', 'Slots', 'Cost'], rows)}`;
  };
  return {
    franklinTable: section('franklin', "Franklin's passives"),
  };
}

// --- write into marker blocks ----------------------------------------------

function applyGenerated(relPath, replacements) {
  const filePath = path.join(docsDir, relPath);
  let text = fs.readFileSync(filePath, 'utf8');
  for (const [name, content] of Object.entries(replacements)) {
    const re = new RegExp(`<!-- GENERATED:${name} START -->\\n[\\s\\S]*?<!-- GENERATED:${name} END -->`);
    if (!re.test(text)) throw new Error(`gen-docs: no GENERATED:${name} markers found in ${relPath}`);
    text = text.replace(re, `<!-- GENERATED:${name} START -->\n${content}\n<!-- GENERATED:${name} END -->`);
  }
  if (CHECK) {
    if (text !== fs.readFileSync(filePath, 'utf8')) {
      console.error(`docs/${relPath} is behind the game data -- run "npm run docs".`);
      process.exitCode = 1;
    }
    return;
  }
  fs.writeFileSync(filePath, text);
  console.log(`updated ${relPath}`);
}

// --- the Ultraquantum edition --------------------------------------------------

// Everything of the edition stands in docs/ultraquantum.md and nowhere else: the
// tables above are of the original game (content-lint, check 21).

async function importRules() {
  const { outputFiles } = await build({
    entryPoints: [path.join(gameDir, 'src/ultraquantum/rules.ts')],
    bundle: true,
    format: 'esm',
    write: false,
    logLevel: 'error',
  });
  return import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`);
}

const textConst = (sf, name) => evalNode(findTopLevelConst(sf, name), sf);

// The guardians by world, from OverworldScene's own list of them.
function guardianNames() {
  const sf = parseFile('src/scenes/OverworldScene.ts');
  const names = {};
  const visit = (node) => {
    if (ts.isPropertyDeclaration(node) && node.name.getText(sf) === 'WORLD_GUARDIANS') {
      for (const { name, initializer } of node.initializer.properties) {
        const short = initializer.properties.find((p) => p.name?.getText(sf) === 'shortName');
        names[name.getText(sf)] = evalNode(short.initializer, sf);
      }
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return names;
}

// Four digits stand together, as in the tables of the original game.
const thousands = (n) => (n < 10000 ? String(Math.round(n)) : String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ' '));
const EPOCHS = [1, 2, 3];
const WORLDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

async function genUltraquantum() {
  const rules = await importRules();
  const progressSf = parseFile('src/ultraquantum/progress.ts');
  const fibonacciSf = parseFile('src/ultraquantum/fibonacci.ts');
  const { meterSize, ANSWER_SHARE, ROUND_SHARE, ATTACK_COST, QUANTUM_FORM_SHARE, UPGRADE_PRICE, NEW_ATTACK_UPGRADE } = rules;

  const meterTable = table(
    ['Coherence', 'Full meter', 'One right order fills', 'One round in the state takes'],
    [1, 25, 50, 75, 100].map((c) => [String(c), ...[1, ANSWER_SHARE, ROUND_SHARE].map((share) => thousands(meterSize(c) * share))])
  );

  const costTable = table(
    ['Thrown in the state', 'Takes from the meter', 'The own attacks of an ultraquantum crystal'],
    [
      ['Ordinary attack or cloud', 'basic'],
      ['Analytic attack', 'analytic'],
      ['Ultimate attack', 'ultimate'],
    ].map(([name, kind]) => [name, thousands(ATTACK_COST[kind]), thousands(ATTACK_COST[kind] * QUANTUM_FORM_SHARE)])
  );

  const chance = (epoch) => (rules.wildAttackChance(epoch) === 1 ? 'Always' : `${Math.round(rules.wildAttackChance(epoch) * 3)} in 3`);
  const epochsTable = table(
    ['Quantum epoch', 'Your life in the state', 'Your ultraquantum hit', 'With the type advantage', 'A wild crystal throws one'],
    EPOCHS.map((e) => [String(e), `${rules.lifeFactor(e)}x`, `${rules.attackFactor(e, false)}x`, `${rules.attackFactor(e, true) * 2}x`, chance(e)])
  );

  const stakesTable = table(
    ['World', ...EPOCHS.map((e) => `Quantum epoch ${e}`)],
    WORLDS.map((w) => [String(w), ...EPOCHS.map((e) => thousands(rules.quantumStake(w, e)))])
  );

  const planSf = parseFile('src/ultraquantum/guardianPlan.ts');
  const guardians = guardianNames();
  const guardiansTable = table(
    ['World', 'AI guardian', ...EPOCHS.map((e) => `Quantum epoch ${e}`)],
    Object.entries(textConst(planSf, 'CRYSTALS')).map(([w, crystals]) => [w, `AI ${guardians[w]}`, ...crystals])
  );

  const price = (name, { qumatessence, essence }, of) => [name, thousands(qumatessence), of(essence)];
  const own = (n) => `${n} of the quasiparticle it carries`;
  const none = () => 'None';
  const dearer = (p) => ({ ...p, qumatessence: p.qumatessence * NEW_ATTACK_UPGRADE });
  const flat = (qumatessence) => ({ qumatessence, essence: 0 });
  const pricesTable = table(
    ['What you take', 'Qumatessence', 'Essences'],
    [
      price('An ordinary attack in its ultraquantum form', UPGRADE_PRICE.basic, own),
      price('Lance or Eruption, for one quasiparticle', UPGRADE_PRICE.analytic, own),
      price('Maelstrom, for one quasiparticle', dearer(UPGRADE_PRICE.analytic), own),
      price('Meteor or Nova, for one quasiparticle', UPGRADE_PRICE.ultimate, own),
      price('Cataclysm, for one quasiparticle', dearer(UPGRADE_PRICE.ultimate), own),
      price('An ultraquantum crystal at Dresselhaus', flat(rules.FORM_COST), none),
      price('An ultraquantum hybrid at Majorana', flat(rules.HYBRID_COST), none),
      price('An ultraquantum impurity at Anderson', flat(rules.IMPURITY_COST), none),
      price('The ultraportals at Bloch, once', flat(rules.PORTALS_COST), none),
      price('A Fibonacci hybrid at Majorana', rules.FIBONACCI_PRICE, (n) => `${n} ${classLabel('higgs')} and ${n} ${classLabel('chargedAnyon')}`),
    ]
  );

  const levels = [1, 2, 3];
  const levelsTable = table(
    ['Attack', ...['Double', 'Triple', 'Infinite'].map((name, i) => `${name}, ${rules.LEVEL_STREAK[levels[i]]} in a row`)],
    [
      ['Ordinary', UPGRADE_PRICE.basic],
      ['Lance or Eruption', UPGRADE_PRICE.analytic],
      ['Maelstrom', dearer(UPGRADE_PRICE.analytic)],
      ['Meteor or Nova', UPGRADE_PRICE.ultimate],
      ['Cataclysm', dearer(UPGRADE_PRICE.ultimate)],
    ].map(([name, p]) => [name, ...levels.map((level) => thousands(rules.levelPrice(p, level)))])
  );

  // The key of the passive that only the edition has is a constant.
  const elastic = '[ELASTIC_SCATTERING]';
  const essenceRows = Object.entries(textConst(progressSf, 'ESSENCES_OF')).map(([id, kinds]) => {
    const cost = id === elastic ? rules.ELASTIC_SCATTERING_COST : PASSIVES[id] ? PASSIVES[id].slots * rules.PASSIVE_UPGRADE_PER_SLOT : UPGRADE_PRICE.cloud.qumatessence;
    return [id === elastic ? 'Elastic Scattering' : (PASSIVES[id] ?? MOVES[id]).name, MOVES[id] ? 'Kondo' : 'Franklin', thousands(cost), kinds.map(classLabel).join(', ')];
  });
  const essencesTable = table(['Cloud or passive', 'At', 'Qumatessence', 'One essence of each'], essenceRows);

  const superMoire = textConst(fibonacciSf, 'SUPER_MOIRE');
  const hybrids = findTopLevelConst(fibonacciSf, 'FIBONACCI_HYBRIDS').elements.map((h) => {
    const field = (name) => h.properties.find((p) => p.name.getText(fibonacciSf) === name).initializer;
    return { name: evalNode(field('name'), fibonacciSf), parent: ts.isIdentifier(field('parent')) ? superMoire : evalNode(field('parent'), fibonacciSf), worlds: evalNode(field('worlds'), fibonacciSf) };
  });
  const list = (items) => `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
  const fibonacciTable = table(
    ['Fibonacci hybrid', 'Made from', 'Recipe behind the portals of'],
    hybrids.map((h) => [h.name, h.parent, `Worlds ${list(h.worlds)}`])
  );

  const recipesSf = parseFile('src/ultraquantum/recipes.ts');
  const recipesBlock = textConst(recipesSf, 'RECIPES')
    .map(({ args: [world, title, ...paragraphs] }) => `- **World ${world}, ${title.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}.** ${paragraphs.join(' ')}`)
    .join('\n');

  return {
    METER_TABLE: meterTable,
    METER_COST_TABLE: costTable,
    EPOCHS_TABLE: epochsTable,
    STAKES_TABLE: stakesTable,
    AI_GUARDIANS_TABLE: guardiansTable,
    PRICES_TABLE: pricesTable,
    LEVELS_TABLE: levelsTable,
    ESSENCES_TABLE: essencesTable,
    FIBONACCI_TABLE: fibonacciTable,
    RECIPE_PARTS: recipesBlock,
  };
}

const { movesTable, compatTable } = genQuasiparticles();
applyGenerated('quasiparticles.md', { MOVES_TABLE: movesTable, COMPATIBILITY_TABLE: compatTable });

const { worldsBlock, rivalsTable } = genCrystals();
applyGenerated('crystals.md', { WORLDS: worldsBlock, RIVALS_TABLE: rivalsTable });

const { recipesTable } = genHybrids();
applyGenerated('hybrids.md', { RECIPES_TABLE: recipesTable });

const { franklinTable } = genGuardianPassives();
applyGenerated('guardians.md', { FRANKLIN_PASSIVES_TABLE: franklinTable });

applyGenerated('ultraquantum.md', await genUltraquantum());
