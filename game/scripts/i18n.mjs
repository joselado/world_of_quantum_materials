// The translations against the game's English: which texts a language still
// lacks, and what is wrong with the ones it has.
//
// The English is read out of the source with the TypeScript parser, like
// content-lint does, so nothing is registered anywhere: a sentence written in
// a data table or in a panel is found where it stands. What this reading can
// miss is a text put together at run time; `npm run component-check -- --lang
// fi` plays the game in the language and reports every text that was drawn and
// had no translation.
//
// Usage (from game/):
//   npm run i18n                       what each language lacks, by file
//   npm run i18n -- --missing DIR      the missing texts as JSON, one file per
//                                      kind and language, to be filled in
//   npm run i18n -- --add fi FILE.json put filled-in pairs into their files
//   npm run i18n -- --try FILE.json    look at such a file without putting it in
//   npm run i18n -- --prune            drop pairs whose English is gone
//   npm run i18n -- --check            only what is broken; exits 1 on it
//
// A missing translation is never an error: the game shows that text in
// English. Broken is a pair that would show something wrong: a slot or a
// formula that is not there, a dash, a colon (STYLE.md bans them in what a player
// reads), a character the game's fonts do not hold.

import ts from 'typescript';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const gameDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(gameDir, 'src');
const i18nDir = path.join(srcDir, 'i18n');
const LANGS = fs.readdirSync(i18nDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
export const KINDS = ['ui', 'names', 'story', 'blurbs', 'quiz'];

const KIND_OF = {
  'data/quiz.ts': 'quiz',
  'ultraquantum/orderingQuestions.ts': 'quiz',
  'data/materialdex.ts': 'blurbs',
  'data/moveLore.ts': 'blurbs',
  'data/statLore.ts': 'blurbs',
  'data/worldFlavor.ts': 'blurbs',
  'data/worldLore.ts': 'story',
  'data/story.ts': 'story',
  'data/storyLog.ts': 'story',
  'data/tutorial.ts': 'story',
  'data/guardianQuotes.ts': 'story',
  'data/greetings.ts': 'story',
  'data/materials.ts': 'names',
  'ultraquantum/worldNames.ts': 'names',
};
// Nothing in these is read by a player.
const SKIP = [/^i18n\//, /^audio\//, /^art\/(?!passBoard)/, /^world\//, /^scenes\/overworld\//, /^data\/integrity\.ts$/, /^data\/save\.ts$/, /^ui\/motifs\//, /^main\.ts$/, /^scenes\/panels\/cloudDescription\.ts$/, /^ultraquantum\/(landPaint|strip|scores|motifs)\.ts$/, /\.d\.ts$/];
// Words that look like a label and are none: scenes, easings, fonts, media
// queries, a text measured and never shown.
const NOT_TEXT = /^(Hub|Battle|Overworld|Title|Meta|Sample|Linear|(Sine|Cubic|Back|Quad|Expo)\.\w+|rgba?\(.*|WQM .*|SPACE|ENTER|ESC|\(pointer.*|\(prefers-.*|.*monospace|\w+:\d+|Decohered )$/;
const KEPT = new Set();

// A text a player reads: a sentence or a label, or a single word if it is
// written like one. A lone token of another make (an id, a key, a colour) is
// the program's own, and so is a formula, which reads the same in every
// language.
function isText(s, name) {
  if (KEPT.has(s) || NOT_TEXT.test(s)) return false;
  if (/^[A-Z]{4,}$/.test(s)) return name === 'label';
  if (/^[#./@\w-]+$/.test(s)) return /^[A-Z][a-z]+((-[A-Z]?[a-z]+)*|\.)$/.test(s) && (s.length > 2 || name === 'label');
  return /[a-z]{2}|\p{Ll}{3}/u.test(s) && !/^([A-Z][a-z]?[₀-₉]*|[()/,]|1[TH])+$/u.test(s.replace(/ \(1[TH]\)$/, ''));
}

function literal(node, constants) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
    const [a, b] = [literal(node.left, constants), literal(node.right, constants)];
    return a !== null && b !== null ? a + b : null;
  }
  // A sentence that ends in another one of its file, which is a constant there.
  if (ts.isTemplateExpression(node) && node.templateSpans.every((span) => constants.has(span.expression.getText()))) {
    return node.head.text + node.templateSpans.map((span) => constants.get(span.expression.getText()) + span.literal.text).join('');
  }
  return null;
}

// Whether a string stands where the program and not the player reads it.
function internal(node) {
  const p = node.parent;
  if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isLiteralTypeNode(p) || ts.isExternalModuleReference(p)) return true;
  if (ts.isPropertyAssignment(p)) {
    if (p.name === node) return true;
    if (['id', 'shortName', 'plate', 'variant', 'type', 'kind', 'owner', 'class', 'key', 'parents', 'ease', 'color', 'fontStyle'].includes(p.name.getText())) return true;
  }
  if (ts.isElementAccessExpression(p) || ts.isCaseClause(p)) return true;
  if (ts.isBinaryExpression(p) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken, ts.SyntaxKind.InKeyword].includes(p.operatorToken.kind)) return true;
  if (ts.isNewExpression(p) && /Error$/.test(p.expression.getText())) return true;
  if (ts.isCallExpression(p)) {
    const callee = p.expression.getText();
    if (/(registry|console)\.\w+$|\.(get|set|has|includes|startsWith|endsWith|replace|on|once|off|getData|setData|split|join|test)$|^(super|changeScene|registerPainter|onKeyPress|hybrid)$/.test(callee)) return true;
  }
  return false;
}

// Every English text a player can read, with its kind and where it stands.
export function englishTexts() {
  const texts = new Map();
  const add = (text, kind, at) => {
    for (const part of text.split('\n\n')) if (!texts.has(part)) texts.set(part, { kind, at });
  };
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (file.endsWith('.ts')) read(file);
    }
  };
  const read = (file) => {
    const rel = path.relative(srcDir, file).split(path.sep).join('/');
    if (SKIP.some((re) => re.test(rel))) return;
    const sf = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
    const kind = KIND_OF[rel] ?? 'ui';
    const constants = new Map(
      sf.statements
        .filter(ts.isVariableStatement)
        .flatMap((s) => [...s.declarationList.declarations])
        .filter((d) => d.initializer && ts.isStringLiteral(d.initializer) && isText(d.initializer.text, ''))
        .map((d) => [d.name.getText(), d.initializer.text])
    );
    const visit = (node) => {
      const text = literal(node, constants);
      if (text !== null) {
        if (!internal(node) && isText(text, ts.isPropertyAssignment(node.parent) ? node.parent.name.getText() : '')) {
          const at = `${rel}:${sf.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
          // Of a sentence that counts, the plural is the key.
          const singular = ts.isCallExpression(node.parent) && node.parent.expression.getText() === 'sayCount' && node.parent.arguments[1] === node;
          if (!singular) add(text, kind, at);
        }
        return;
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  };
  walk(srcDir);
  for (const [text, kind, at] of puttogether()) add(text, kind, at);
  add('Turn your phone sideways to play.', 'ui', 'index.html');
  add('World of Quantum Materials', 'ui', 'index.html');
  // Three plates of one short word each, which look like an id.
  for (const word of ['you', 'me', 'Go']) add(word, 'ui', 'ultraquantum/ending.ts');
  return texts;
}

// The names and sentences the game makes out of others, by the same rules:
// a quiz-gated move is named by its quasiparticle and its shape
// (data/materials.ts's tunedMoveDisplayName, BattleScene's opponentAction), a
// corrected cloud swaps the phrase of its strength (panels/cloudDescription.ts).
function puttogether() {
  const out = [];
  const src = fs.readFileSync(path.join(srcDir, 'data/materials.ts'), 'utf8');
  const table = src.match(/const QUASIPARTICLE_NAMES[^{]*\{([\s\S]*?)\n\};/)[1];
  // The last quasiparticle and the last two shapes are the ones of the Ultraquantum
  // edition (src/ultraquantum/fibonacci.ts and moves.ts).
  const particles = [...[...table.matchAll(/: '([^']+)'/g)].map((m) => m[1]), 'Fibonacci'];
  // A golem throws only the first four, so only those are decohered.
  const shapes = ['Lance', 'Eruption', 'Meteor', 'Nova', 'Maelstrom', 'Cataclysm'];
  const at = 'data/materials.ts (tuned names)';
  const decohered = new Set([...src.matchAll(/'Decohered ([^']+)'/g)].map((m) => particles.find((p) => m[1].startsWith(p))));
  for (const p of particles) {
    // The essence of each (src/ultraquantum/essences.ts).
    out.push([`${p} essence`, 'names', at]);
    for (const shape of shapes) {
      out.push([`${p} ${shape}`, 'names', at]);
      if (decohered.has(p) && shapes.indexOf(shape) < 4) out.push([`Decohered ${p} ${shape}`, 'names', at]);
    }
  }
  for (const shape of shapes) out.push([shape, 'names', at]);
  // ui/text.ts's labels, a word beside a sign.
  for (const turn of ['◀ Prev', 'Next ▶']) out.push([turn, 'ui', 'ui/text.ts']);
  const cloud = 'scenes/panels/cloudDescription.ts';
  let corrected = 0;
  // In either kind of quotes, since a text with an apostrophe stands in the other.
  for (const m of src.matchAll(/description: (['"])((?:(?!\1)[^\\]|\\.)*)\1/g)) {
    const text = m[2].replace(/\\(['"])/g, '$1');
    for (const [from, to] of [
      ['restores 5%', 'restores {percent}'],
      ['lean toward', 'always reach'],
      ['lean toward', 'lean {percent} of the way toward'],
      ['halves the damage of', 'takes {percent} off the damage of'],
    ]) {
      if (text.includes(from)) corrected += out.push([text.replace(from, to), 'names', cloud]) && 1;
    }
  }
  // One for each cloud, and a second for the one whose chances can reach certainty.
  const clouds = src.match(/class: 'screening'/g).length;
  if (corrected !== clouds + 1) throw new Error(`${cloud}: ${corrected} sentences found for the corrected forms of ${clouds} clouds`);
  return out;
}

const fileOf = (lang, kind) => path.join(i18nDir, lang, `${kind}.json`);
export const readPack = (lang, kind) => JSON.parse(fs.readFileSync(fileOf(lang, kind), 'utf8'));
const writePack = (lang, kind, pairs) => fs.writeFileSync(fileOf(lang, kind), `${JSON.stringify(pairs, null, 1)}\n`);
const forms = (entry) => (typeof entry === 'string' ? [entry] : Object.values(entry));
const slots = (s) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort().join(' ');

// The characters the game's own faces hold (src/ui/fonts/glyphs.json, written
// with the font subsets).
const glyphFile = path.join(srcDir, 'ui/fonts/glyphs.json');
const glyphs = new Set(fs.existsSync(glyphFile) ? JSON.parse(fs.readFileSync(glyphFile, 'utf8')) : '');

// STYLE.md bans the colon and the semicolon in what a player reads. A colon
// inside a word, which joins an ending to a formula or an abbreviation
// ("NiO:n" in Finnish), is spelling.
export const COLON = /[:;]/;
const SPELLING_COLON = /(?<=[^\s:]):(?=\p{Ll})/gu;

export function faults(source, entry) {
  const out = [];
  for (const text of forms(entry)) {
    // A plural form may leave its count out ("one slot"), nothing else.
    const lacking = slots(source).split(' ').filter((s) => s && !text.includes(s) && !(typeof entry !== 'string' && s === '{n}'));
    const extra = slots(text).split(' ').filter((s) => s && !source.includes(s));
    if (lacking.length || extra.length) out.push(`slots: lacks ${lacking.join(' ') || 'none'}, adds ${extra.join(' ') || 'none'}`);
    if (text.includes('$') !== source.includes('$') || (text.split('$').length % 2) === 0) out.push('the $ of its formulas do not match');
    if (/[—–]|--/.test(text)) out.push('has a dash');
    if (COLON.test(text.replace(SPELLING_COLON, ''))) out.push('has a colon or a semicolon');
    if (!text.trim() || text !== text.trim()) out.push('empty, or has a space at an end');
    if (text.includes('\n\n')) out.push('has a paragraph break: paragraphs are kept one by one');
    const strange = glyphs.size ? [...new Set(text)].filter((c) => c !== '\n' && c !== '\u00a0' && !glyphs.has(c) && !source.includes(c)) : [];
    if (strange.length) out.push(`characters the fonts lack: ${strange.join(' ')}`);
  }
  return out;
}

// Words that the glossary of LANGUAGES.md rules out, with what stands for them.
const RULED_OUT = [
  [/paritta(?!i)|paritus|paritett/i, '"sitoa pareiksi", "pariutuminen" or "parijako"'],
  [/pari(ton|ttoma\S*) elektroni(?!en|m|l)/i, '"ilman paria jäänyt"'],
  [/hyökkäy/i, '"isku"'],
  [/välilyön/i, '"Space"'],
  [/aikakau(dessa|sissa)/i, '"aikakaudella"'],
  [/tavallisi(ssa|sta) tarjouksi/i, '"perustarjoukset"'],
  [/(Bloch|Kramers|Anderson|Goldstone)in lause(?!k)/i, '"teoreema"'],
  [/Kane-Mele(n|-malli)/, '"Kanen ja Melen malli"'],
  [/Dzyaloshinskiin ja/, '"Dzyaloshinskii-Moriya-vuorovaikutus"'],
];

function main() {
  const args = process.argv.slice(2);
  const english = englishTexts();
  if (args[0] === '--try') {
    let wrong = 0;
    for (const file of args.slice(1)) {
      const pairs = Object.entries(JSON.parse(fs.readFileSync(file, 'utf8')));
      for (const [source, entry] of pairs) {
        const found = english.has(source) ? (forms(entry).join('') === '' ? ['not translated yet'] : faults(source, entry)) : ['not a text of the game'];
        for (const fault of found) console.log(`${fault}: ${JSON.stringify(source.slice(0, 90))}`);
        wrong += found.length;
      }
      console.log(`${path.basename(file)}: ${pairs.length} pairs, ${wrong} faults`);
    }
    process.exit(wrong ? 1 : 0);
  }
  if (args[0] === '--add') {
    const [, lang, ...files] = args;
    const packs = Object.fromEntries(KINDS.map((k) => [k, readPack(lang, k)]));
    let added = 0;
    for (const file of files) {
      for (const [source, entry] of Object.entries(JSON.parse(fs.readFileSync(file, 'utf8')))) {
        const known = english.get(source);
        if (!known) console.log(`not a text of the game: ${JSON.stringify(source.slice(0, 90))}`);
        else {
          packs[known.kind][source] = entry;
          added += 1;
        }
      }
    }
    // In the order of the source, so that a file reads like the game.
    for (const kind of KINDS) {
      const pairs = {};
      for (const [text, info] of english) if (info.kind === kind && text in packs[kind]) pairs[text] = packs[kind][text];
      writePack(lang, kind, pairs);
    }
    console.log(`${lang}: ${added} pairs put in`);
    return;
  }

  let broken = 0;
  for (const lang of LANGS) {
    const total = {};
    const lacking = {};
    const pairs = new Map();
    const problems = [];
    for (const kind of KINDS) {
      const pack = readPack(lang, kind);
      const kept = {};
      for (const [source, entry] of Object.entries(pack)) {
        const known = english.get(source);
        if (!known) {
          if (!args.includes('--prune')) problems.push(`${kind}.json: its English is gone from the game (--prune drops it): ${JSON.stringify(source.slice(0, 80))}`);
          continue;
        }
        kept[source] = entry;
        pairs.set(source, entry);
        const found = faults(source, entry);
        // Finnish joins two equal vowels of a compound with a hyphen, "rauta-atomi".
        if (lang === 'fi' && forms(entry).some((text) => /aatom/i.test(text))) found.push('lacks the hyphen before "atomi"');
        if (lang === 'fi') for (const [word, instead] of RULED_OUT) if (forms(entry).some((text) => word.test(text))) found.push(`has a word that the glossary rules out, and ${instead} stands for it`);
        for (const fault of found) {
          problems.push(`${kind}.json: ${fault}: ${JSON.stringify(source.slice(0, 80))}`);
          broken += 1;
        }
      }
      if (args.includes('--prune')) writePack(lang, kind, kept);
    }
    // A translation that is itself an English key with another translation
    // would be translated a second time.
    for (const [source, entry] of pairs) {
      for (const text of forms(entry)) {
        if (text !== source && pairs.has(text) && pairs.get(text) !== text) {
          problems.push(`${JSON.stringify(text)}, for ${JSON.stringify(source)}, is itself an English text with a translation`);
          broken += 1;
        }
      }
    }
    for (const [text, { kind, at }] of english) {
      total[kind] = (total[kind] ?? 0) + 1;
      if (!pairs.has(text)) (lacking[kind] ??= []).push([text, at]);
    }
    if (args.includes('--missing')) {
      const dir = args[args.indexOf('--missing') + 1];
      fs.mkdirSync(dir, { recursive: true });
      for (const [kind, list] of Object.entries(lacking)) {
        fs.writeFileSync(path.join(dir, `${lang}-${kind}.json`), `${JSON.stringify(Object.fromEntries(list.map(([t]) => [t, ''])), null, 1)}\n`);
      }
    }
    for (const p of problems) console.log(`${lang}: ${p}`);
    const missing = Object.values(lacking).reduce((n, l) => n + l.length, 0);
    console.log(`${lang}: ${english.size - missing} of ${english.size} texts translated${missing ? `, lacking ${KINDS.filter((k) => lacking[k]).map((k) => `${lacking[k].length} ${k}`).join(', ')}` : ''}`);
    if (!args.includes('--check') && !args.includes('--missing') && missing && missing <= 40) for (const l of Object.values(lacking)) for (const [t, at] of l) console.log(`   ${at}  ${JSON.stringify(t.slice(0, 120))}`);
  }
  if (args.includes('--check') && broken) process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
