// One look at one scene: opens the game on a given save and scene, runs a line
// of code in it, writes a screenshot, and says whether the open panel fits the
// canvas and whether anything threw. For a change to a panel or a scene, in
// place of a throwaway script (the verify-ui skill).
//
// Usage (from game/):
//   npm run look -- --scene Hub --run "s.showMaterialdex()"
//   npm run look -- --scene Overworld --data '{"world":3}' --text 2
//   npm run look -- --scene Battle --data '{"world":6,"isRival":true}' --scale 2
//
//   --scene NAME   Title, Hub, Overworld or Battle (default Hub)
//   --data JSON    what the scene is started with; a battle gets a foe and an
//                  overworld a fresh map without being asked
//   --save JSON    registry values on top of a fresh save, whose tips and
//                  stories count as seen so that nothing opens by itself
//   --run CODE     run in the page once the scene is up; `s` is the scene and
//                  `r` the registry
//   --text N       text size: 1, 1.5 or 2; `all` looks at each (default 1.5)
//   --scale N      drawn pixels per game pixel, as on a sharper screen
//   --out FILE     the picture (default .check-artifacts/look.png; the text
//                  size is added to the name with `--text all`)
// Exits 1 on an overflow or an error.

import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { GAME_DIR, launchChrome, startGameServer } from './lib/harness.mjs';
import * as game from './lib/game-page.mjs';

const option = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? fallback : process.argv[i + 1];
};
const scene = option('scene', 'Hub');
const data = JSON.parse(option('data', '{}'));
const save = JSON.parse(option('save', '{}'));
const code = option('run', '');
const text = option('text', '1.5');
const scale = Number(option('scale', 1));
const out = path.resolve(option('out', path.join(GAME_DIR, '.check-artifacts', 'look.png')));
if (!game.SCENES.includes(scene)) throw new Error(`--scene is one of ${game.SCENES.join(', ')}`);
fs.mkdirSync(path.dirname(out), { recursive: true });

const start = {
  Battle: { world: 1, attackMultiplier: 1, isRival: false, wild: { name: 'Iron', type: 'metal', color: 0x7a8a99, variant: 'shard', moves: ['tunnelStrike'] } },
  Overworld: { world: 1, regenerate: true },
}[scene];

const server = await startGameServer();
const { browser } = await launchChrome(puppeteer);
let wrong = false;
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.setViewport({ width: game.CANVAS_W, height: game.CANVAS_H, deviceScaleFactor: scale });
  await page.goto(`${server.url}?renderer=webgl${scale === 1 ? '' : `&scale=${scale}`}`);
  await game.until(page, () => window.__game && window.__game.scene.isActive('Title'), null, 60000);
  for (const size of text === 'all' ? [1, 1.5, 2] : [Number(text)]) {
    await page.evaluate(
      async ({ save, size }) => {
        const { defaultSave } = await import('/src/data/save.ts');
        const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
        const r = window.__game.registry;
        r.reset();
        const seen = { tutorialTipsSeen: Object.keys(TUTORIAL_TIPS), worldLoreSeen: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], fontScale: size };
        for (const [k, v] of Object.entries({ ...defaultSave(false), ...seen, ...save })) r.set(k, v);
      },
      { save, size }
    );
    await game.jumpToScene(page, scene, { ...start, ...data });
    await game.until(page, (k) => window.__game.scene.isActive(k), scene);
    await game.frames(page, 5);
    if (code) {
      await page.evaluate(({ scene, code }) => new Function('s', 'r', code)(window.__game.scene.getScene(scene), window.__game.registry), { scene, code });
      await game.frames(page, 10);
    }
    const file = text === 'all' ? out.replace(/(\.\w+)?$/, `-${size}$1`) : out;
    await page.screenshot({ path: file });
    const over = (await game.panelBounds(page)) ? await game.panelOverflow(page) : null;
    if (over?.length || errors.length) wrong = true;
    console.log(`text ${size}: ${file}\n  panel ${over === null ? 'none open' : over.length ? `OVERFLOWS: ${over.join(', ')}` : 'fits'}${errors.length ? `\n  errors: ${errors.join(' | ')}` : ''}`);
  }
} finally {
  await browser.close();
  await server.close();
}
process.exit(wrong ? 1 : 0);
