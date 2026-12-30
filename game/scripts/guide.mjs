// Builds `guide.pdf`, the player's guide: an illustrated book, laid out in
// HTML with the game's own faces and printed to PDF by the headless Chrome the
// other scripts use.
//
// The guide holds no facts of its own. Its text is the text of README.md and
// docs/*.md (guide/markdown.mjs reads them section by section), its lists and
// prices are the game's data tables, and its art is drawn by the running game
// (guide/art.mjs), so a move's power cannot be right in the game and wrong in
// the guide. guide/pages.mjs says what stands on which page, with the
// Ultraquantum edition in files of its own (guide/art-ultra.mjs and
// guide/pages-ultra.mjs), guide/guide.css how it looks, and guide/layout.js breaks the text into sheets inside the
// page and checks the result.
//
// The build stops when a section of the docs is printed nowhere, when a
// picture is missing, when a text leaves its box or its page, when a page
// reference points at nothing, or when a character is drawn in a face that is
// not the guide's own.
//
// Usage (from game/):
//   npm run guide                 art and screenshots fresh from the game, then the PDF
//   npm run guide -- --layout     the PDF alone, from the art of the last run
// The full refresh, in order:  npm run docs && npm run shots && npm run guide
//
// The art and the page itself (index.html, to open in a browser) stay in
// game/.check-artifacts/guide/.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
import { GAME_DIR, launchChrome } from './lib/harness.mjs';
import { exportArt } from './guide/art.mjs';
import { exportUltraArt } from './guide/art-ultra.mjs';
import { buildGuide, chaptersOf, hasEdition } from './guide/pages.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(GAME_DIR, '..');
const WORK = path.join(GAME_DIR, '.check-artifacts', 'guide');
const OUT = path.join(REPO, 'guide.pdf');
const MAX_MB = 15;
// Landscapes for the sheets that stand before a chapter on the wrong side.
const PLATES = { any: [6, 9, 3, 5].map((w) => `art/land-${w}.jpg`), ultra: [3, 6, 7].map((w) => `art/uq-land-${w}.jpg`), end: ['art/uq-house.jpg'] };

const log = (msg) => console.log(`[${new Date().toTimeString().slice(0, 8)}] ${msg}`);

function takeShots() {
  const dir = path.join(WORK, 'shots');
  fs.rmSync(dir, { recursive: true, force: true });
  // The fights are taken once more in a browser of their own: at the end of the long
  // run through all groups they can come out as an empty Lab.
  for (const groups of [[], ['battle']]) {
    const run = spawnSync(process.execPath, [path.join(HERE, 'shots.mjs'), ...groups, '--scale', '2', '--jpeg', '--out', dir], { stdio: 'inherit' });
    if (run.status) throw new Error('the screenshots failed');
  }
}

async function main() {
  fs.mkdirSync(WORK, { recursive: true });
  if (!process.argv.includes('--layout')) {
    log('=== art ===');
    await exportArt(path.join(WORK, 'art'), { log });
    await exportUltraArt(path.join(WORK, 'art'), { log });
    log('=== screenshots ===');
    takeShots();
  }
  if (!fs.existsSync(path.join(WORK, 'art', 'ultra.json'))) throw new Error('no art yet: run npm run guide without --layout');

  log('=== pages ===');
  const [data, ultra] = ['data', 'ultra'].map((name) => JSON.parse(fs.readFileSync(path.join(WORK, 'art', `${name}.json`), 'utf8')));
  for (const file of ['guide.css', 'layout.js']) fs.copyFileSync(path.join(HERE, 'guide', file), path.join(WORK, file));
  for (const dir of [path.join(HERE, 'guide', 'fonts'), path.join(GAME_DIR, 'src', 'ui', 'fonts')]) fs.cpSync(dir, path.join(WORK, 'fonts'), { recursive: true });
  const json = (id, value) => `<script type="application/json" id="${id}">${JSON.stringify(value).replace(/</g, '\\u003c')}</script>`;
  fs.writeFileSync(
    path.join(WORK, 'index.html'),
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>World of Quantum Materials, the player’s guide</title><link rel="stylesheet" href="guide.css"></head><body>${buildGuide({ repo: REPO, data, ultra })}${json('chapters', chaptersOf(hasEdition(REPO)))}${json('plates', PLATES)}<script src="layout.js"></script></body></html>`
  );

  const { browser } = await launchChrome(puppeteer, { args: ['--allow-file-access-from-files'] });
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(path.join(WORK, 'index.html')).href, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__guide, { timeout: 120000 });
    const { pages, errors, notes } = await page.evaluate(() => window.__guide);

    // Which faces the text was really drawn in.
    const cdp = await page.createCDPSession();
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const { root } = await cdp.send('DOM.getDocument', { depth: 1 });
    const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: '.page *' });
    const foreign = new Map();
    for (const nodeId of nodeIds) {
      const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
      for (const f of fonts) if (!f.isCustomFont && !foreign.has(f.familyName)) foreign.set(f.familyName, nodeId);
    }
    for (const [face, nodeId] of foreign) {
      const { outerHTML } = await cdp.send('DOM.getOuterHTML', { nodeId });
      errors.push(`text drawn in ${face}, which is not a face of the guide: ${outerHTML.replace(/<[^>]+>/g, '').slice(0, 80)}`);
    }

    await page.pdf({ path: OUT, width: '794px', height: '1123px', printBackground: true, outline: true, tagged: true, timeout: 180000 });
    const mb = fs.statSync(OUT).size / 1e6;
    for (const n of notes) log(`  note: ${n}`);
    if (mb > MAX_MB) errors.push(`guide.pdf is ${mb.toFixed(1)} MB, more than ${MAX_MB}`);
    const printed = (fs.readFileSync(OUT, 'latin1').match(/\/Type\s*\/Page\b/g) ?? []).length;
    if (printed && printed !== pages) errors.push(`${pages} sheets were laid out and ${printed} printed`);
    log(`guide: ${pages} pages, ${mb.toFixed(1)} MB, ${path.relative(REPO, OUT)}`);
    if (errors.length) {
      for (const e of errors) console.error(`  FAIL ${e}`);
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
