// What no test of the game sees about the two published branches.
//
//   node check.mjs split [master] [ultraquantum]   the two branches differ only where they may
//   node check.mjs live <folder>                   the public page opens, with pictures of it
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const git = (...args) => execFileSync('git', ['-C', root, ...args], { maxBuffer: 1 << 28 });
const problems = [];
const [what, ...rest] = process.argv.slice(2);

if (what === 'split') {
  const [original = 'master', edition = 'ultraquantum'] = rest;
  const EDITION = /ultraquantum|ultraworld|ultralab|mirage/i;
  const MAY_DIFFER = /^(README\.md|guide\.pdf|docs\/[\w-]+\.(md|pdf))$/;
  for (const file of git('diff', '--name-only', original, edition).toString().split('\n').filter(Boolean)) {
    if (!MAY_DIFFER.test(file)) problems.push(`${file} is not the same on both branches`);
  }
  const docs = git('ls-tree', '--name-only', original, 'README.md', 'docs/').toString().split('\n').filter((f) => f.endsWith('.md'));
  for (const file of docs) {
    if (file === 'docs/ultraquantum.md') continue;
    git('show', `${original}:${file}`).toString().split('\n').forEach((line, i) => {
      if (EDITION.test(line)) problems.push(`${original}:${file}:${i + 1} speaks of the edition`);
    });
  }
  const pdf = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'qwm-')), 'guide.pdf');
  fs.writeFileSync(pdf, git('show', `${original}:guide.pdf`));
  const told = execFileSync('pdftotext', [pdf, '-'], { maxBuffer: 1 << 26 }).toString().split('\n').filter((line) => EDITION.test(line));
  fs.rmSync(path.dirname(pdf), { recursive: true });
  if (told.length) problems.push(`the guide.pdf of ${original} speaks of the edition ${told.length} times, first "${told[0].trim()}"`);
  const blob = (ref) => git('ls-tree', ...ref.split(':')).toString().split(/\s+/)[2] ?? `no ${ref}`;
  if (blob(`${original}:docs/ultraquantum-guide.pdf`) !== blob(`${edition}:guide.pdf`)) {
    problems.push(`docs/ultraquantum-guide.pdf on ${original} is not the guide.pdf of ${edition}`);
  }
  if (!/\?ultraquantum/.test(git('show', `${edition}:README.md`).toString())) problems.push(`the README of ${edition} does not open the edition`);
} else if (what === 'live') {
  const folder = rest[0];
  if (!folder) throw new Error('usage: node check.mjs live <folder for the pictures>');
  const { default: puppeteer } = await import(pathToFileURL(path.join(root, 'game/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js')).href);
  const { launchChrome } = await import(pathToFileURL(path.join(root, 'game/scripts/lib/harness.mjs')).href);
  const site = 'https://joselado.github.io/world_of_quantum_materials/';
  const { browser } = await launchChrome(puppeteer);
  await Promise.all(
    [['original', '?lang=en'], ['edition', '?ultraquantum&lang=en'], ['guide', 'guide/']].map(async ([name, query]) => {
      const page = await (await browser.createBrowserContext()).newPage();
      page.on('pageerror', (e) => problems.push(`${name}: ${e.message}`));
      await page.setViewport({ width: 1280, height: 720 });
      await page.goto(site + query, { waitUntil: 'networkidle2' });
      await new Promise((r) => setTimeout(r, 4000));
      if (name !== 'guide' && !(await page.$('canvas'))) problems.push(`${name}: there is no game on the page`);
      await page.screenshot({ path: path.join(folder, `live-${name}.png`) });
    })
  );
  await browser.close();
  for (const file of ['world_of_quantum_materials.html', 'guide/guide.pdf', 'trailer.mp4', 'ultraquantum-trailer.mp4']) {
    const { status } = await fetch(site + file, { method: 'HEAD' });
    if (status !== 200) problems.push(`${file} answers ${status}`);
  }
} else {
  console.error('usage: node check.mjs split|live ...');
  process.exit(2);
}
for (const problem of problems) console.log(problem);
console.log(problems.length ? `${what}: ${problems.length} problem(s)` : `${what}: clean`);
process.exit(problems.length ? 1 : 0);
