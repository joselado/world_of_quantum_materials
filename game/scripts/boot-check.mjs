// Boots the game a player gets, which no other check does: they all drive the
// dev server's unbundled modules, while the site and the downloadable file are
// a minified build, and the file runs from file:// with nothing to fetch.
//
// Bundles the single file into a temporary folder (dist/ is left alone), opens
// it from disk, and goes from the title into the Lab with a real Space. A
// build has no `window.__game`, so what is asked is what can be seen: no error
// anywhere, a canvas with a picture on it, and a different picture after the
// key. An empty browser is asked for its language first, and a Space answers
// that too. Then it is opened once more in Finnish, which on the site is fetched and in
// the file has to be inside it.
//
// Usage (from game/): npm run boot-check

import puppeteer from 'puppeteer-core';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep, tempDir } from './lib/harness.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = tempDir('qm-boot-');

execFileSync(process.execPath, [path.join(here, 'bundle.mjs'), '--out', dir], { stdio: ['ignore', 'ignore', 'inherit'] });
const file = path.join(dir, 'world_of_quantum_materials.html');

const { browser, drawnBy } = await launchChrome(puppeteer);
const problems = [];
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 854, height: 480 });
  page.on('pageerror', (e) => problems.push(`error: ${String(e).slice(0, 300)}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text().slice(0, 300)}`));
  page.on('request', (r) => {
    if (!/^(file|data|blob):/.test(r.url())) problems.push(`the file asked the network for ${r.url()}`);
  });
  await page.goto(`file://${file}?renderer=webgl`);
  await page.waitForSelector('canvas', { timeout: 20000 });

  // The frame on a coarse grid of mean colours, coarse enough that a drifting
  // sparkle does not count as another picture.
  const look = async () => {
    const png = await page.screenshot({ encoding: 'base64' });
    return page.evaluate(async (b64) => {
      const image = new Image();
      image.src = `data:image/png;base64,${b64}`;
      await image.decode();
      const c = document.createElement('canvas');
      [c.width, c.height] = [16, 9];
      const ctx = c.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, 0, 0, 16, 9);
      return [...ctx.getImageData(0, 0, 16, 9).data].filter((_, i) => i % 4 !== 3);
    }, png);
  };
  const spread = (a) => Math.max(...a) - Math.min(...a);
  const apart = (a, b) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length;
  const waitFor = async (test, ms) => {
    for (const end = Date.now() + ms; Date.now() < end; await sleep(250)) {
      const frame = await look();
      if (test(frame)) return frame;
    }
    return null;
  };

  const first = await waitFor((f) => spread(f) > 30, 20000);
  if (!first) problems.push('the canvas stayed blank');
  else {
    for (const where of ['the language menu', 'the title screen']) {
      await sleep(1000);
      const settled = await look();
      const still = apart(settled, await look());
      await page.keyboard.press('Space');
      if (!(await waitFor((f) => apart(f, settled) > Math.max(6, 4 * still) && spread(f) > 30, 15000))) {
        problems.push(`Space on ${where} led to no other picture`);
        break;
      }
    }
  }

  await page.goto(`file://${file}?renderer=webgl&lang=fi`);
  await page.waitForSelector('canvas', { timeout: 20000 });
  const shown = await page.evaluate(() => [document.documentElement.lang, document.getElementById('turn-text')?.textContent]);
  if (shown[0] !== 'fi' || /^Turn/.test(shown[1])) problems.push(`in Finnish the page says ${JSON.stringify(shown)}`);
} finally {
  await browser.close();
}
if (problems.length) {
  console.log(`boot-check: ${problems.length} problem(s)`);
  for (const p of [...new Set(problems)]) console.log(`  - ${p}`);
  process.exit(1);
}
console.log(`boot-check: the built file opens from disk, draws its title and enters the Lab, with no error (${drawnBy}).`);
