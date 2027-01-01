// The player's guide as a web page, in the folder guide/ beside the game: the
// text of README.md and docs/*.md, the facts of the game's tables and the pictures
// in scripts/guide/pictures/ (guide/web.mjs). It needs no browser, so the deploy
// job makes it from every push.
//
// The build checks what it made and fails on a link or an address that leads
// nowhere, a picture that is missing, unnamed or without a size, a request to
// another place, more than 15 MB, or a word or a picture of the Ultraquantum
// edition while README.md says nothing of it.
//
// Usage (from game/):
//   npm run guide:web                  into dist/guide/ (after npm run build, which empties dist/)
//   npm run guide:web -- --check       into a temporary folder, as the gate does. Where README.md
//                                      has the edition, once more with the docs cut to the
//                                      original game, as they are on master
//   npm run guide:web -- --look [DIR]  also in a browser at four widths: nothing wider than the
//                                      screen, no error, no foreign face. DIR takes the pictures.
//   --repo DIR   README.md, docs/ and guide.pdf from another folder
//   --out DIR    somewhere else than dist/guide/

import fs from 'node:fs';
import path from 'node:path';
import { GAME_DIR, tempDir } from './lib/harness.mjs';
import { readFacts } from './guide/facts.mjs';
import { FILES, hasEdition } from './guide/pages.mjs';
import { check, PICTURES, writeSite } from './guide/web.mjs';

const after = (flag) => {
  const i = process.argv.indexOf(flag);
  const value = i === -1 ? undefined : process.argv[i + 1];
  return value?.startsWith('--') ? undefined : value;
};
const repo = path.resolve(after('--repo') ?? path.join(GAME_DIR, '..'));
const out = after('--out') ? path.resolve(after('--out')) : process.argv.includes('--check') ? path.join(tempDir('qm-guide-'), 'guide') : path.join(GAME_DIR, 'dist', 'guide');

// The docs as they are for the original game: without the sections about the
// Ultraquantum edition and the paragraphs that name it.
function originalDocs(from, to) {
  fs.mkdirSync(path.join(to, 'docs'));
  for (const file of FILES.filter((f) => !f.endsWith('ultraquantum.md'))) {
    let inside = 0;
    const kept = fs.readFileSync(path.join(from, file), 'utf8').split('\n').filter((line) => {
      const level = /^(#+) /.exec(line)?.[1].length;
      // The title of README.md names the edition, and what stands under it does not go with it.
      if (level > 1 && level <= (inside || 9)) inside = /Ultraquantum/.test(line) ? level : 0;
      return !inside;
    });
    fs.writeFileSync(path.join(to, file), kept.join('\n').split(/\n{2,}/).filter((p) => p.startsWith('|') || !/ultra(?!violet)/i.test(p)).join('\n\n'));
  }
  fs.copyFileSync(path.join(from, 'guide.pdf'), path.join(to, 'guide.pdf'));
}

async function main() {
  const edition = hasEdition(repo);
  const { data, ultra } = await readFacts({ edition });
  const places = JSON.parse(fs.readFileSync(path.join(PICTURES, 'places.json'), 'utf8'));
  const { pictures } = writeSite({ repo, out, data, ultra, places });
  const { wrong, mb } = check(out, { edition });
  if (edition && process.argv.includes('--check')) {
    const [cut, plain] = [tempDir('qm-docs-'), path.join(tempDir('qm-guide-'), 'guide')];
    originalDocs(repo, cut);
    writeSite({ repo: cut, out: plain, data, ultra: null, places });
    wrong.push(...check(plain, { edition: false, pdf: false }).wrong);
  }
  if (process.argv.includes('--look')) wrong.push(...(await (await import('./guide/web-look.mjs')).look(out, { shots: after('--look') })));
  for (const w of wrong) console.error(`FAIL ${w}`);
  console.log(`guide-web: ${pictures} pictures, ${mb.toFixed(1)} MB without the PDF, ${edition ? 'with' : 'without'} the edition, ${wrong.length ? `${wrong.length} faults` : 'no fault'}`);
  process.exitCode = wrong.length ? 1 : 0;
}

main().catch((e) => {
  console.error(`FAIL ${e.message}`);
  process.exitCode = 1;
});
