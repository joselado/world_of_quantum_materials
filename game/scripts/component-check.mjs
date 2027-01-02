// Fast, component-level test suite for world_of_quantum_materials.
//
// Unlike playthrough-check.mjs (which walks every world tile-by-tile and
// fights every encounter -- thorough but slow), this suite jumps directly
// into scenes/states via window.__game.scene.start(...) and scene-private
// fields, so each test takes a couple of minutes instead of tens of minutes
// to an hour-plus. Run this FIRST while iterating on a bug -- it catches
// most regressions in individual mechanisms (world-entry dialogue chains,
// battle round-trips, guardian panels, rival gates, save/boot resilience)
// far faster than a full playthrough, which is better reserved for the
// question this suite can't answer: whether the whole 1-10 chain actually
// completes. A SEPARATE file from playthrough-check.mjs -- do not import/
// edit that file from here. See dev_notes/DEVELOPMENT.md's "Full-playthrough
// and component checks" section for the fuller writeup (headless-Chrome
// gotchas, when to reach for which script, how to read a failure).
//
// Headless Chrome here renders through software WebGL (SwiftShader) and its
// renderer process occasionally dies mid-suite. That is an artifact of this
// environment, not the game, so a test killed by it is retried once on a
// freshly relaunched browser (relaunchBrowser/isCrashError below) instead of
// being recorded as a failure -- the same treatment playthrough-check.mjs
// gives it, and simpler here, since every test opens with its own registry
// reset and scene jump and so needs no state carried across. The summary
// line says how many relaunches a run took.
//
// Usage (from game/):
//   npm run component-check                      the whole suite
//   npm run component-check -- --only finale     tests whose name matches
//   npm run component-check -- --list            the names, nothing run
//   npm run component-check -- --shards 1        one browser instead of several
//   npm run component-check -- --seed 12345      the random draws of that run
//   npm run component-check -- --lang fi         the game in another language
// CHROME_BIN and QM_URL name another Chrome or a server that is already up;
// otherwise the run finds Puppeteer's cached Chrome and serves this checkout
// itself on a free port (lib/harness.mjs).
//
// The tests are independent, so they are dealt out to a few browsers at once
// (`--shards`), the slowest first by the times of the last full run. Every
// draw of Math.random is seeded afresh at the start of each test from the
// run's seed and the test's name, so a map or a roll that breaks something
// comes back with the command a failure prints.

// With `--lang` every test runs as it stands, since a label gives back its
// English to a script (src/ui/translatedText.ts), while what is measured is
// what is drawn. At the end the run names every text that was drawn and had no
// translation, and fails on it.

import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { GAME_DIR, launchChrome, sleep, startGameServer } from './lib/harness.mjs';
import * as game from './lib/game-page.mjs';
import { coastSweep } from './lib/coast-sweep.mjs';
import { landSweep } from './lib/land-sweep.mjs';
import { KINDS, englishTexts, readPack } from './i18n.mjs';

const { CANVAS_W, CANVAS_H } = game;

const option = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i === -1 ? null : process.argv[i + 1] ?? '';
};
const ONLY = option('only') ? new RegExp(option('only'), 'i') : null;
const LIST = process.argv.includes('--list');
const SHARDS = option('shards') ? Math.max(1, Number(option('shards'))) : null;
const SEED = Number(option('seed') ?? process.env.QM_SEED ?? Math.floor(Math.random() * 1e6));
const LANG = option('lang');
// "i/n" in a child process that runs one shard, unset in the parent.
const SHARD = process.env.QM_SHARD ? process.env.QM_SHARD.split('/').map(Number) : null;

// Screenshots/logs from a run -- gitignored, not meant to be committed.
const SHOT_DIR = path.join(GAME_DIR, '.check-artifacts');
fs.mkdirSync(SHOT_DIR, { recursive: true });
const SUMMARY = path.join(SHOT_DIR, 'component-tests-summary.json');
// ---------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------
// Runs this process's share of the suite against `url` and returns its
// results, or with `--list` just the names.
async function runSuite(url, { list = false, names = null } = {}) {
  // The game is loaded with ?renderer=webgl: headless Chrome's WebGL is a
  // software one, which the game would otherwise pass over for its Canvas
  // renderer (src/main.ts's chooseRenderer), and this script measures the
  // WebGL path players with a GPU get.
  const GAME_URL = `${url}${url.includes('?') ? '&' : '?'}renderer=webgl${LANG ? `&lang=${LANG}` : ''}`;
  const log = (msg) => console.log(`[${new Date().toISOString().slice(11, 19)}]${SHARD ? ` ${SHARD[0]}|` : ''} ${msg}`);

  // Reassignable, not const: headless Chrome here renders through software
  // WebGL (SwiftShader) and its renderer process can die mid-suite, which
  // relaunchBrowser() below recovers from by building a fresh browser and
  // page. Every helper in this function reads these bindings rather than
  // capturing a page object, so they all follow a relaunch automatically.
  let browser;
  let page;

  const consoleErrors = []; // { t: epoch-ms, text }

  // Everything a freshly-created page needs: viewport plus the four
  // listeners that feed consoleErrors. Called once at launch and again on
  // every relaunch, so a recovered page reports errors exactly like the
  // original.
  async function wirePage() {
    page = await browser.newPage();
    await page.setViewport({ width: CANVAS_W, height: CANVAS_H });
    await page.evaluateOnNewDocument((seed) => {
      // The browser lists the first 250 files of a page, and the game has more. The tests of the
      // edition look in this list for its files.
      performance.setResourceTimingBufferSize(5000);
      let state = seed;
      window.__qmSeed = (n) => (state = n >>> 0);
      Math.random = () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }, SEED);
    // What is wrong with the way out of the open panel, a guardian's Farewell or the Close of a
    // station: it stands in the bottom right corner of the frame, clear of every other word and
    // plate. Nothing for a panel without one.
    await page.evaluateOnNewDocument(() => {
      // The boxes of the words: a plate is one, and a text has one for each of its lines, since
      // the last lines of a long one may end before the way out.
      window.__boxesOf = (o) => {
        const b = o.getBounds();
        if (o.input?.enabled || typeof o.getWrappedText !== 'function') return [b];
        const lines = o.getWrappedText();
        const h = b.height / lines.length;
        return lines.map((line, i) => {
          const w = (o.context.measureText(line).width * b.width) / o.width;
          const left = o.style.align === 'left' ? b.left : o.style.align === 'right' ? b.right - w : b.centerX - w / 2;
          return { left, right: left + w, top: b.top + i * h, bottom: b.top + (i + 1) * h };
        });
      };
      window.__wayOutFaults = () => {
        const flat = (list) => list.filter((o) => o.visible && o.alpha > 0).flatMap((o) => (o.list ? [o, ...flat(o.list)] : [o]));
        const out = [];
        for (const scene of window.__game.scene.getScenes(true)) {
          const drawn = flat(scene.dialogueContainer?.list ?? []);
          const way = drawn.find((o) => /^(Farewell|Close|Stay in the Lab)$/.test(o.text) && o.input?.enabled);
          const frame = drawn.find((o) => o.constructor.name === 'PanelFrame');
          // The band over the map in the ground has its buttons in one row (STYLE.md, "The band over the map").
          if (!way || !frame || scene.dialogueContainer.getData('worldStaysLit')) continue;
          const b = way.getBounds();
          const corner = { right: frame.x + frame.width / 2 - 18, bottom: frame.y + frame.height / 2 - 14 };
          if (Math.abs(b.right - corner.right) > 1.5 || Math.abs(b.bottom - corner.bottom) > 1.5) {
            out.push(`${way.text} ends at ${[b.right, b.bottom].map(Math.round)} and the corner is at ${[corner.right, corner.bottom].map(Math.round)}`);
          }
          for (const o of drawn) {
            if (o === way || typeof o.text !== 'string' || !o.text.trim()) continue;
            // A finger needs room between two plates, and a word only has to be clear.
            const room = o.input?.enabled ? 12 : 0;
            const meets = (a) => Math.min(a.right + room, b.right) - Math.max(a.left - room, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
            if (window.__boxesOf(o).some(meets)) {
              out.push(`${way.text} and "${o.text.slice(0, 26)}" stand in one place`);
            }
          }
        }
        return out;
      };
    });
    page.on('console', (msg) => {
      // Chrome's console text for a failed resource load is a generic
      // "Failed to load resource: the server responded with a status of 404
      // (Not Found)" string with no URL in it, so a favicon.ico substring
      // filter can never match it -- the response/requestfailed listeners
      // below are the URL-aware, authoritative source for bad resource
      // loads instead, so this generic message is dropped here entirely
      // rather than risk masking (or wrongly flagging) a real one.
      if (msg.text().startsWith('Failed to load resource:')) return;
      if (msg.type() === 'error' && !msg.text().includes('favicon.ico')) {
        consoleErrors.push({ t: Date.now(), text: msg.text() });
      }
    });
    page.on('pageerror', (err) => {
      consoleErrors.push({ t: Date.now(), text: String(err) });
    });
    // favicon.ico 404s are expected (this dev server serves no favicon) and
    // benign -- every other resource failing is a real finding.
    page.on('response', (res) => {
      if (res.status() >= 400 && !res.url().includes('favicon.ico')) {
        consoleErrors.push({ t: Date.now(), text: `HTTP ${res.status()} ${res.url()}` });
      }
    });
    page.on('requestfailed', (req) => {
      if (!req.url().includes('favicon.ico')) {
        consoleErrors.push({ t: Date.now(), text: `request failed: ${req.url()} (${req.failure()?.errorText})` });
      }
    });
  }

  // Puppeteer's default is 180s, which is how long a *hung* renderer (as
  // opposed to a cleanly closed one) takes to surface as an error -- three
  // minutes of a run spent waiting on a browser that is never coming back.
  // 45s is far above any call this suite legitimately makes and turns a
  // hang into a prompt relaunch.
  const launch = async () => (await launchChrome(puppeteer, { protocolTimeout: 45000 })).browser;

  // A dead renderer surfaces as one of these, thrown from whatever page call
  // happened to be in flight -- never as a clean "the browser crashed"
  // signal. Matching on the message is the only way to tell a crashed tab
  // apart from a genuine game failure, and getting that wrong in the
  // permissive direction is the expensive mistake: an unrecovered crash
  // reports every remaining test as a named failure, which reads exactly
  // like a catastrophic regression.
  const CRASH_SIGNATURES = [
    'Target closed',
    'Target crashed',
    'Session closed',
    'Execution context was destroyed',
    'detached Frame',
    'frame was detached',
    'Connection closed',
    'protocolTimeout',
  ];
  // Matched on Puppeteer's own error *classes* first: ProtocolError and
  // TargetCloseError are raised at the CDP layer and mean the browser
  // connection itself is sick, never that the game misbehaved. A plain
  // TimeoutError is deliberately NOT in here -- that one means a wait on the
  // game's own state expired, which is exactly the stuck-panel/stuck-scene
  // bug this suite exists to catch, and retrying it on a fresh browser would
  // hide a real finding.
  const isCrashError = (e) => {
    const name = e && e.name ? String(e.name) : '';
    if (name === 'ProtocolError' || name === 'TargetCloseError') return true;
    const text = String((e && (e.message || e.toString())) ?? '');
    return CRASH_SIGNATURES.some((sig) => text.includes(sig));
  };

  // Rebuild the browser and reload the page after a renderer death. Unlike
  // playthrough-check.mjs -- which has to resume a run in progress from the
  // persisted save -- every test here opens with resetRegistryOnly() and its
  // own jumpToScene(), so there is no state to carry across: a fresh page at
  // the title screen is a complete recovery, and the interrupted test can
  // simply be run again. Capped, so a change that genuinely crashes the
  // renderer every time still fails the suite instead of looping forever.
  const MAX_BROWSER_RELAUNCHES = 8;
  let browserRelaunches = 0;
  async function freshBrowser() {
    // A hung renderer may not answer a request to close.
    const old = browser;
    await Promise.race([old.close().catch(() => {}), sleep(5000)]);
    old.process()?.kill('SIGKILL');
    browser = await launch();
    await wirePage();
    await page.goto(GAME_URL);
    await waitScene('Title', 60000);
    // The dying renderer emits its own console/pageerror noise; attributing
    // that to the next test would fail it for the crash it just survived.
    consoleErrors.length = 0;
  }
  async function relaunchBrowser(during) {
    browserRelaunches++;
    log(`  !!! headless-Chrome renderer died during "${during}" -- relaunching (${browserRelaunches}/${MAX_BROWSER_RELAUNCHES}) and retrying that test`);
    await freshBrowser();
  }

  // ---- page-context helpers ----
  const getActiveScenes = () => game.activeScenes(page);
  const until = (fn, arg, timeout) => game.until(page, fn, arg, timeout);
  // Frames to lay a screen out, and the change to another one if that is what
  // the last press asked for.
  const settle = async (n = 3) => (await game.frames(page, n)) && game.arrived(page);
  const clickText = (wanted, opts) => game.clickText(page, wanted, opts);
  const offers = (wanted) => game.offers(page, wanted);
  // `clicked: null` said in words, for a failure's detail.
  const why = (r) => (r.blocked ? `the button "${r.blocked}" is drawn but a press on it does not reach it` : `on offer: ${JSON.stringify(r.available)}`);
  const waitScene = (key, timeout = 15000) => until((k) => !!window.__game && window.__game.scene.isActive(k), key, timeout);

  // Dismisses the end-of-battle summary and waits until the Battle scene is
  // actually gone. Never a fixed sleep, because the thing being waited on runs
  // on *game* time while a sleep runs on wall time: a timer in the game counts
  // frames, each worth about a sixtieth of a second however long it really
  // took (Phaser's TimeStep smooths and caps the step). `endBattle` arms its
  // dismissal inside a `delayedCall(VICTORY_DISMISS_GRACE_MS)`, 400ms, which is
  // 0.4s on a GPU and has been measured at 2.8s in software on a loaded
  // machine -- so no single sleep is right at both
  // frame rates. Press and re-check the way a player would, only ever pressing
  // while the Battle scene is genuinely still up, so a stray press can never
  // land on the Overworld behind it. A summary that outlasts every attempt is
  // still a real failure and is still reported as one by the caller.
  async function dismissBattleSummary(attempts = 20) {
    for (let attempt = 0; attempt < attempts; attempt++) {
      if (!(await getActiveScenes()).includes('Battle')) return true;
      await page.keyboard.press('Space');
      await sleep(300);
    }
    // One last beat, for a scene.start already in flight when the loop ran out.
    await sleep(200);
    return !(await getActiveScenes()).includes('Battle');
  }

  const jumpToScene = (key, data) => game.jumpToScene(page, key, data);

  // OverworldScene always sets dialogueActive and dialogueContainer
  // together (unlike HubScene, whose own native panels only ever set
  // dialogueContainer -- not relevant here since every test in this suite
  // only opens dialogues on Overworld), so dialogueActive alone is a
  // reliable "is a panel open" signal for every check below.
  const readOverworldDialogueActive = () =>
    page.evaluate(() => {
      const s = window.__game.scene.getScene('Overworld');
      if (!s || !window.__game.scene.isActive('Overworld')) return null;
      return !!s['dialogueActive'];
    });

  const dumpOverworldDialogue = () =>
    page.evaluate(() => {
      const s = window.__game.scene.getScene('Overworld');
      const c = s ? s['dialogueContainer'] : null;
      return {
        world: s ? s['world'] : null,
        dialogueActive: s ? s['dialogueActive'] : null,
        containerTexts: c ? c.list.filter((o) => typeof o.text === 'string').map((o) => o.text) : null,
      };
    });

  // The state a new game starts from: the fresh save, as the title screen
  // seeds it. A bare registry is one no player ever has -- OverworldScene has
  // its own fallback for it, which sets several fields after the world has
  // already been entered.
  const resetRegistryOnly = () =>
    page.evaluate(async () => {
      const { defaultSave } = await import('/src/data/save.ts');
      const registry = window.__game.registry;
      registry.reset();
      localStorage.clear();
      for (const [key, value] of Object.entries(defaultSave(false))) registry.set(key, value);
    });

  // Priority-order clicker used by the world-entry test: prefer the known
  // lore/tip-page buttons, else click the first available button that isn't
  // 'Let me pass' (a wild-encounter escape, never appropriate to click while
  // resolving an entry sequence).
  async function clickEntryDialogueOnce() {
    // 'Farewell' is included ahead of the generic fallback so a guardian
    // panel opened mid-chain closes out rather than the fallback's "click
    // whatever's first" logic wandering into a purchase.
    const priority = ['Next ▶', 'Onward', 'Got it', 'Farewell'];
    const r = await clickText(priority, { wait: 1500 });
    if (r.clicked) return r.clicked;
    const alt = (r.available || []).filter((t) => t !== 'Let me pass' && t.trim().length > 0);
    if (alt.length) {
      const r2 = await clickText([alt[0]]);
      return r2.clicked;
    }
    return null;
  }

  // Clicks through whatever Overworld dialogue is currently open (lore,
  // tutorial tips, gate/story-beat panels, ...) up to maxClicks times,
  // stopping as soon as dialogueActive clears. Shared by every test that
  // needs to get past an entry sequence before doing its own thing, and by
  // Test 1 itself, which grades exactly this loop's outcome.
  async function resolveOverworldDialogue(maxClicks = 15) {
    const clicks = [];
    let active = await readOverworldDialogueActive();
    if (active === null) return { cleared: false, clicks, reason: 'overworld-not-active' };
    for (let i = 0; i < maxClicks && active; i++) {
      const clicked = await clickEntryDialogueOnce();
      if (!clicked) return { cleared: false, clicks, reason: 'no-button' };
      clicks.push(clicked);
      await settle();
      active = await readOverworldDialogueActive();
      // A click landed us outside Overworld entirely (e.g. into a Battle)
      // -- that's not "dialogue cleared," it's a different, unintended
      // path; fail explicitly rather than reading a null as "not active."
      if (active === null) return { cleared: false, clicks, reason: 'left-overworld-scene' };
    }
    return { cleared: !active, clicks, reason: active ? 'exhausted' : null };
  }

  const errorsInWindow = (fromT, toT) =>
    consoleErrors.filter((e) => e.t >= fromT && e.t <= toT).map((e) => e.text);

  // ---- test-result bookkeeping ----
  const results = [];
  const untranslated = new Set();
  const seedFor = (name) => [...name].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, (SEED ^ 2166136261) >>> 0);
  // Errors are counted from the end of the previous test, so one thrown while
  // booting or between two tests belongs to the test it precedes.
  let errorsFrom = 0;

  // What has to hold after any test, whatever it was about: one scene is up
  // (a second one left running underneath draws, listens and saves), and the
  // loop still advances (a throw inside a tween's callback stops it and leaves
  // the last frame on the canvas).
  async function afterTest() {
    const one = await until(
      (keys) => keys.filter((k) => window.__game.scene.isActive(k)).length === 1,
      game.SCENES,
      8000
    );
    if (!one) return `scenes left running: ${JSON.stringify(await getActiveScenes())}`;
    if (!(await settle(2))) return 'the game loop has stopped';
    return null;
  }

  // A test that dies to a crashed renderer (isCrashError) is retried once on
  // a freshly relaunched browser rather than recorded as a failure, since
  // the crash is an artifact of this environment's software WebGL and says
  // nothing about the game. Bounded twice over: one retry per test, and
  // MAX_BROWSER_RELAUNCHES across the whole run, so a change that really does
  // kill the renderer still fails.
  //
  // Bounded in time as well: a frozen game can leave a test waiting for
  // something that never comes. The browser is replaced after that, which also
  // ends whatever the abandoned test was still doing.
  const TEST_LIMIT_MS = 300000;
  async function withinLimit(fn) {
    let timer;
    const work = fn();
    work.catch(() => {});
    try {
      return await Promise.race([
        work,
        new Promise((resolve) => {
          timer = setTimeout(() => resolve({ pass: false, overran: true, detail: `not finished after ${TEST_LIMIT_MS / 1000}s` }), TEST_LIMIT_MS);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }
  async function runTest(name, fn) {
    let pass = false;
    let detail = '';
    let t0 = Date.now();
    for (let attempt = 0; attempt < 2; attempt++) {
      t0 = Date.now();
      try {
        // Every test begins with an empty storage, as it does when it runs alone. A page that it
        // opens would otherwise load the save of the test before it, with Story Screens or
        // Tutorial Tips off, and which one that is depends on how the tests are dealt out.
        await page.evaluate((n) => {
          window.__qmSeed(n);
          localStorage.clear();
        }, seedFor(name));
        const r = await withinLimit(fn);
        pass = r === undefined ? true : !!r.pass;
        detail = r && r.detail ? r.detail : '';
        if (r && r.overran) await freshBrowser();
        if (pass) {
          const wrong = await afterTest();
          if (wrong) {
            pass = false;
            detail = `${wrong} | ${detail}`;
          }
        }
      } catch (e) {
        if (isCrashError(e) && attempt === 0 && browserRelaunches < MAX_BROWSER_RELAUNCHES) {
          await relaunchBrowser(name);
          continue;
        }
        pass = false;
        detail = `threw: ${e && e.stack ? e.stack : e}`;
      }
      break;
    }
    if (LANG) for (const text of await page.evaluate(() => window.__untranslated?.() ?? []).catch(() => [])) untranslated.add(text);
    const t1 = Date.now();
    const errs = errorsInWindow(errorsFrom, t1);
    errorsFrom = t1 + 1;
    if (errs.length) {
      pass = false;
      detail += (detail ? ' | ' : '') + `console errors: ${JSON.stringify(errs)}`;
    }
    log(`${pass ? 'PASS' : 'FAIL'} [${((t1 - t0) / 1000).toFixed(1)}s] ${name}${detail ? ' -- ' + detail : ''}`);
    results.push({ name, pass, detail, ms: t1 - t0 });
    return pass;
  }

  // =====================================================================
  // Test 1: world-entry dialogue termination
  // =====================================================================
  // `world` standing in the Overworld, its create() done.
  const waitOverworldActive = (world) =>
    until(
      (w) => {
        const s = window.__game.scene.getScene('Overworld');
        return window.__game.scene.isActive('Overworld') && s['world'] === w && !!s['playerTile'];
      },
      world,
      20000
    );

  // Plain case: a totally fresh save, entering a world for the first time
  // via an external (out-of-scene) jump straight to its start tile -- the
  // shape Test 1's own per-world/per-repeat loop below uses.
  async function testWorldEntry(world, iteration, extraData = {}, label = '') {
    await resetRegistryOnly();
    await jumpToScene('Overworld', { world, regenerate: true, ...extraData });
    if (!(await waitOverworldActive(world))) {
      return { pass: false, detail: `${label}world ${world}: Overworld scene never became active after jump` };
    }
    const r = await resolveOverworldDialogue(15);
    if (!r.cleared) {
      const dump = await dumpOverworldDialogue();
      await page.screenshot({ path: `${SHOT_DIR}/fail-world-entry-w${world}-i${iteration}.png` });
      return {
        pass: false,
        detail: `${label}world ${world} iter ${iteration}: dialogueActive stuck (${r.reason}) after clicks=${JSON.stringify(
          r.clicks
        )} dump=${JSON.stringify(dump)}`,
      };
    }
    // The way in is the world's story, screen by screen, and then the tips.
    const lore = await page.evaluate(() => window.__game.registry.get('worldLoreSeen'));
    if (!r.clicks.includes('Onward') || !lore.includes(world)) {
      return { pass: false, detail: `${label}world ${world}: a first entry did not tell the world's story. clicks=${JSON.stringify(r.clicks)} worldLoreSeen=${JSON.stringify(lore)}` };
    }
    return {
      pass: true,
      detail: `${label}world ${world} iter ${iteration}: cleared in ${r.clicks.length} click(s) [${r.clicks.join(', ')}]`,
    };
  }

  const dialogueClosed = () => until(() => !window.__game.scene.getScene('Overworld')['dialogueActive'], null, 5000);

  // A row of a paged list, turning its pages until the row is on one.
  async function clickListed(label, pages = 6) {
    for (let i = 0; i < pages && !(await offers([label])); i++) {
      if (!(await clickText(['▶', 'Next ▶'], { wait: 1000 })).clicked) break;
    }
    return clickText([label], { wait: 1000 });
  }

  // Exercises the other entry variant: stepping back through a world's
  // backward pass (`enterFrom: 'goal'`) puts the player at the far end's
  // pass mouth with the goal already marked reached before create() runs, so
  // the entry chain runs with `reachedGoal` already true. This does NOT
  // reproduce -- and isn't
  // designed to reproduce -- the full bot's intermittent stuck-repeat,
  // which would need a second entry chain to start while one is already
  // live (e.g. a scene re-start arriving mid-panel); that condition isn't
  // exercised anywhere in this suite and remains an open, unreproduced gap
  // (see the report this test suite was built for).
  async function testWorldEntryFromGoal(world, iteration) {
    return testWorldEntry(world, iteration, { enterFrom: 'goal' }, 'enterFrom=goal, ');
  }

  // Re-enters the same world a second time in the same session (no
  // registry.reset() in between, so lore/tip flags are already marked
  // seen) -- exercises the "already seen, should be a near-instant no-op"
  // path rather than only ever testing the fresh-save first-visit case.
  async function testWorldReentry(world) {
    await resetRegistryOnly();
    await jumpToScene('Overworld', { world, regenerate: true });
    if (!(await waitOverworldActive(world))) return { pass: false, detail: `world ${world}: first entry never active` };
    const first = await resolveOverworldDialogue(15);
    if (!first.cleared) {
      return { pass: false, detail: `world ${world}: first entry itself got stuck (${first.reason}), can't test re-entry` };
    }
    // Re-enter without resetting the registry -- lore/tips are already
    // marked seen, so nothing may open.
    await jumpToScene('Overworld', { world, regenerate: true });
    if (!(await waitOverworldActive(world))) return { pass: false, detail: `world ${world}: re-entry never active` };
    const second = await resolveOverworldDialogue(15);
    if (!second.cleared) {
      const dump = await dumpOverworldDialogue();
      await page.screenshot({ path: `${SHOT_DIR}/fail-world-reentry-w${world}.png` });
      return {
        pass: false,
        detail: `world ${world}: re-entry got stuck (${second.reason}) after clicks=${JSON.stringify(second.clicks)} dump=${JSON.stringify(
          dump
        )}`,
      };
    }
    if (second.clicks.length) return { pass: false, detail: `world ${world}: a second entry opened something again: ${JSON.stringify(second.clicks)}` };
    return { pass: true, detail: `world ${world}: told once (${first.clicks.join(', ')}), and a second entry opens nothing` };
  }

  // =====================================================================
  // Test 2: battle round-trip
  // =====================================================================
  // Bounded by casts the player actually commits, never by poll iterations: a
  // single in-game turn takes an unpredictable amount of *real* time here (see
  // dismissBattleSummary for why), so counting polls fails a perfectly healthy
  // battle for the crime of running on a slow renderer. A fight that genuinely
  // will not end is what MAX_CASTS catches. The wall-clock deadline is only a
  // runaway guard so a wedged scene can't hang the suite -- it is not the
  // thing being asserted, and it is set far above any real battle's length.
  //
  // The end of a fight is the scene's own `battleOver`, not a bar at zero:
  // World 10's rival is three stages on three bars (BattleScene's
  // finaleStage), and a bar at zero there is a stage falling, with the next
  // one's screen to press through. While the lock is held over a zero bar the
  // fight is between stages -- the glow, then the panel -- and SPACE is what
  // leaves the panel; pressed during the glow it lands on nothing, so it is
  // simply pressed on every poll until the next form's bar is up. The budget
  // counts the chain's casts together: a random-world round trip that draws
  // World 10 as a rival plays all three stages in one activation.
  const MAX_CASTS = 40;
  const BATTLE_DEADLINE_MS = 240000;
  async function resolveBattleLoop(label) {
    let rounds = 0;
    const deadline = Date.now() + BATTLE_DEADLINE_MS;
    while (rounds < MAX_CASTS && Date.now() < deadline) {
      const st = await page.evaluate(() => {
        const s = window.__game.scene.getScene('Battle');
        if (!s || !window.__game.scene.isActive('Battle')) return null;
        // The talk before a last fight has a test of its own.
        s['endMeeting']?.();
        return {
          turnLock: s['turnLock'],
          playerHp: s['playerHp'],
          opponentHp: s['opponentHp'],
          moveIds: s['currentMoveIds'],
          battleOver: s['battleOver'],
        };
      });
      if (!st) return { outcome: 'scene-gone', rounds };
      if (st.battleOver) {
        return { outcome: st.playerHp <= 0 ? 'LOST' : 'WON', rounds };
      }
      if (st.turnLock && st.opponentHp <= 0) {
        await page.keyboard.press('Space');
        await sleep(300);
        continue;
      }
      if (!st.turnLock) {
        if (!st.moveIds || st.moveIds.length === 0) {
          await page.screenshot({ path: `${SHOT_DIR}/fail-battle-${label}-no-moves.png` });
          return { outcome: 'no-moves', rounds };
        }
        await page.evaluate((moveId) => {
          const s = window.__game.scene.getScene('Battle');
          s['playerAttack'](moveId);
        }, st.moveIds[0]);
        rounds += 1;
      }
      // Short enough that a freed turn is picked up promptly; polls are free
      // here, since the budget above counts casts rather than iterations.
      await sleep(300);
    }
    await page.screenshot({ path: `${SHOT_DIR}/fail-battle-${label}-timeout.png` });
    return { outcome: 'timeout', rounds };
  }

  // A fight from a cold start to the Overworld, one per shape of fight: a
  // save the scene has to fill in by itself, a rival met with little HP left,
  // and a win, which has to pay.
  const ROUND_TRIPS = {
    'wild, bare save': { world: 2, type: 'insulator', color: 0xb8c4cc, isRival: false, startHp: 0, bare: true },
    'rival, low HP': { world: 7, type: 'metallicMagnet', color: 0xc97a3a, isRival: true, startHp: 40 },
    'wild, won': { world: 4, type: 'superconductor', color: 0x7fd1e8, isRival: false, startHp: 999999, win: true },
  };
  async function testBattleRoundTrip(i) {
    const { world, type, color, isRival, startHp, win, bare } = ROUND_TRIPS[i];
    await resetRegistryOnly();
    await page.evaluate(({ hp, win, bare }) => {
      const r = window.__game.registry;
      if (bare) r.reset();
      if (hp) r.set('playerHp', hp);
      if (win) r.set('playerStats', { quantumness: 30, velocity: 30, correlation: 99999 });
      r.set('qumatessence', 100);
    }, { hp: startHp, win, bare });

    await jumpToScene('Battle', {
      wild: { name: `Test Foe`, type, color, variant: 'shard', moves: ['tunnelStrike'] },
      world,
      attackMultiplier: 1,
      isRival,
    });

    if (!(await waitScene('Battle'))) return { pass: false, detail: `iter ${i}: Battle scene never became active (world ${world}, type ${type}, startHp ${startHp})` };

    const result = await resolveBattleLoop(i.replace(/\W+/g, '-'));
    if (result.outcome !== 'WON' && result.outcome !== 'LOST') {
      return {
        pass: false,
        detail: `iter ${i}: battle ended abnormally (${result.outcome}) after ${result.rounds} rounds, world ${world}, type ${type}, isRival ${isRival}, startHp ${startHp}`,
      };
    }

    const tokens = await page.evaluate(() => window.__game.registry.get('qumatessence'));
    if (win && result.outcome !== 'WON') return { pass: false, detail: `${i}: an unbeatable player ${result.outcome} after ${result.rounds} rounds` };
    if (result.outcome === 'WON' ? !(tokens > 100) : !(tokens <= 100)) {
      return { pass: false, detail: `${i}: ${result.outcome}, and qumatessence went from 100 to ${tokens}` };
    }
    // A loss teaches: under the physics of what won stands the line that says so.
    if (result.outcome === 'LOST') {
      const taught = await until(
        () => {
          const texts = (o) => (o.list ? o.list.flatMap(texts) : o.type === 'Text' && o.visible ? [o.text] : []);
          return window.__game.scene.getScene('Battle').children.list.flatMap(texts).some((t) => t.startsWith('You know it a little better'));
        },
        null,
        30000
      );
      if (!taught) return { pass: false, detail: `${i}: the summary of a lost fight says nothing about what it taught` };
    }
    await dismissBattleSummary();

    const scenesAfter = await getActiveScenes();
    if (scenesAfter.includes('Battle')) {
      await page.screenshot({ path: `${SHOT_DIR}/fail-battle-${i.replace(/\W+/g, '-')}-leftover.png` });
      return {
        pass: false,
        detail: `iter ${i}: Battle scene still active after Space dismissal (${result.outcome}, ${result.rounds} rounds). scenes=${JSON.stringify(
          scenesAfter
        )}`,
      };
    }
    if (!scenesAfter.includes('Overworld')) {
      await page.screenshot({ path: `${SHOT_DIR}/fail-battle-${i.replace(/\W+/g, '-')}-no-overworld.png` });
      return {
        pass: false,
        detail: `iter ${i}: did not return to Overworld after battle (${result.outcome}). scenes=${JSON.stringify(scenesAfter)}`,
      };
    }
    return {
      pass: true,
      detail: `${i}: ${result.outcome} in ${result.rounds} rounds (world ${world}, type ${type}, isRival ${isRival}, startHp ${startHp}), clean return to Overworld`,
    };
  }

  // =====================================================================
  // Test 2b: WebGL context loss/restore
  // =====================================================================
  // A browser can take the WebGL context away at any moment -- backgrounding
  // a tab on mobile, a GPU driver reset, a laptop switching graphics chips --
  // and hand it back a moment later. Unhandled, that is a black canvas the
  // player can only escape by reloading, so it is worth a standing check
  // rather than an assumption.
  //
  // Phaser 3.80+ restores its own resources across that cycle and emits
  // RESTORE_WEBGL when it is done. Its one documented exception is dynamic,
  // GPU-bound textures (RenderTexture/DynamicTexture, anything drawn into on
  // the GPU): Phaser gives them back empty, and their owner has to paint them
  // again. The battle's backdrop is one (art/bake.ts, which repaints on
  // RESTORE_WEBGL), and a texture nobody repaints fails silently -- what a
  // player sees is a half-blank screen after their phone comes back from the
  // lock screen. So this asserts both halves: the cycle really does recover,
  // and every dynamic texture the game owns comes back with the pixels it
  // had before the context went away.
  async function testContextLossRecovery(begin = beginLiveBattle, again = false) {
    // Run it on a live battle -- the busiest scene, with the most tweens,
    // effects and per-frame redraws in flight when the context vanishes.
    const stuck = await begin();
    if (stuck) return { pass: false, detail: stuck };

    const prepared = await page.evaluate(async () => {
      const g = window.__game;
      const gl = g.renderer && g.renderer.gl;
      if (!gl) return { ok: false, reason: 'no WebGL renderer (canvas fallback)' };
      const ext = gl.getExtension('WEBGL_lose_context');
      if (!ext) return { ok: false, reason: 'WEBGL_lose_context extension unavailable' };
      window.__ctxLossExt = ext;
      window.__ctxLossSeen = { lost: 0, restored: 0 };
      g.canvas.addEventListener('webglcontextlost', () => window.__ctxLossSeen.lost++);
      g.canvas.addEventListener('webglcontextrestored', () => window.__ctxLossSeen.restored++);
      // Every GPU-bound dynamic texture read back whole, now and again after the
      // restore: one its owner never repainted comes back transparent.
      // Matched by instanceof, not by constructor name: Vite's pre-bundled
      // Phaser renames the class (DynamicTexture2), and a RenderTexture draws
      // into a DynamicTexture of its own, so this catches both.
      window.__readDynamic = async () => {
        const out = {};
        for (const [key, t] of Object.entries(g.textures.list)) {
          if (!(t instanceof Phaser.Textures.DynamicTexture)) continue;
          const image = await new Promise((done) => t.snapshot(done));
          const canvas = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(image, 0, 0);
          // And small, for one that is painted again at another display scale in
          // between, when a change of the window settles just then.
          const small = Object.assign(document.createElement('canvas'), { width: 64, height: 36 }).getContext('2d', { willReadFrequently: true });
          small.imageSmoothingQuality = 'high';
          small.drawImage(canvas, 0, 0, 64, 36);
          out[key] = { data: ctx.getImageData(0, 0, image.width, image.height).data, small: small.getImageData(0, 0, 64, 36).data };
        }
        return out;
      };
      window.__dynamicBefore = await window.__readDynamic();
      return { ok: true, frame: g.loop.frame };
    });
    // The page is loaded with ?renderer=webgl, so a context there is no way to
    // lose is a run that is not testing the renderer it says it is.
    if (!prepared.ok) return { pass: false, detail: `no WebGL context to lose: ${prepared.reason}` };

    await page.evaluate(() => window.__ctxLossExt.loseContext());
    await until(() => window.__ctxLossSeen.lost > 0 && window.__game.renderer.contextLost, null, 10000);
    const lost = await page.evaluate(() => ({
      ...window.__ctxLossSeen,
      contextLost: !!window.__game.renderer.contextLost,
    }));
    if (!lost.lost || !lost.contextLost) {
      return { pass: false, detail: `context did not actually drop (events=${JSON.stringify(lost)})` };
    }

    await page.evaluate(() => window.__ctxLossExt.restoreContext());
    // Restoration is asynchronous and rebuilds every texture, so the verdict
    // waits for the context to be back and for frames to have been drawn on it.
    await until(() => window.__ctxLossSeen.restored > 0 && !window.__game.renderer.contextLost, null, 20000);
    await settle(8);
    const after = await page.evaluate(async () => {
      const g = window.__game;
      // Every texture the GPU owns and the game has to redraw itself, with the
      // share of its pixels that are not what they were.
      const now = await window.__readDynamic();
      const dynamic = Object.entries(window.__dynamicBefore).filter(([key]) => now[key]).map(([key, before]) => {
        const same = now[key].data.length === before.data.length;
        const [was, is] = same ? [before.data, now[key].data] : [before.small, now[key].small];
        let [moved, blank] = [0, true];
        for (let i = 0; i < was.length; i += 4) {
          if (is[i + 3] > 0) blank = false;
          if ([0, 1, 2, 3].some((c) => Math.abs(was[i + c] - is[i + c]) > (same ? 2 : 24))) moved += 1;
        }
        return { key, same, moved: (4 * moved) / was.length, blank: blank && moved > 0, most: same ? 1e-4 : 0.02 };
      });
      delete window.__dynamicBefore;
      return {
        ...window.__ctxLossSeen,
        contextLost: !!g.renderer.contextLost,
        glLost: !!(g.renderer.gl && g.renderer.gl.isContextLost && g.renderer.gl.isContextLost()),
        running: g.loop.running,
        frame: g.loop.frame,
        scenes: g.scene.getScenes(true).map((sc) => sc.scene.key),
        dynamic,
      };
    });
    if (!after.restored) return { pass: false, detail: `no webglcontextrestored event (${JSON.stringify(after)})` };
    if (after.contextLost || after.glLost) return { pass: false, detail: `context still lost after restore (${JSON.stringify(after)})` };
    if (!after.running || after.frame <= prepared.frame) {
      return { pass: false, detail: `game loop not advancing after restore (frame ${prepared.frame} -> ${after.frame})` };
    }
    if (!after.scenes.includes('Battle')) {
      return { pass: false, detail: `Battle scene did not survive the context cycle (scenes=${JSON.stringify(after.scenes)})` };
    }
    const repainted = [];
    // Painted anew for another scale, it shows nothing about the lost context, so once more.
    if (!again && after.dynamic.some(({ same }) => !same)) return testContextLossRecovery(begin, true);
    for (const { key, moved, blank, most } of after.dynamic) {
      // An edge that falls exactly between two pixels may take the other one, which
      // is a handful of pixels in a whole arena.
      if (blank || moved > most) {
        return {
          pass: false,
          detail:
            `dynamic texture "${key}" came back ${blank ? 'blank' : `changed (${(100 * moved).toFixed(3)}% of its pixels)`} after the ` +
            `context cycle -- Phaser gives GPU-bound textures back empty, so whatever painted it must paint it again on the ` +
            `renderer's RESTORE_WEBGL event (art/bake.ts does this for the battle backdrop)`,
        };
      }
      repainted.push(`${key} (${(1e6 * moved).toFixed(0)} pixels in a million moved)`);
    }
    return {
      pass: true,
      detail:
        `context lost and restored cleanly on a live battle; loop advanced ${prepared.frame} -> ${after.frame}; ` +
        `dynamic texture(s) repainted to their pre-loss pixels: ${repainted.length ? repainted.join(', ') : 'none owned'}`,
    };
  }

  async function beginLiveBattle() {
    await resetRegistryOnly();
    await jumpToScene('Battle', {
      wild: { name: 'Context Foe', type: 'metal', color: 0x7a8a99, variant: 'shard', moves: ['tunnelStrike'] },
      world: 1,
      attackMultiplier: 1,
      isRival: false,
    });
    await waitScene('Battle');
    return null;
  }

  // The context is away while `Battle` or another scene is created, and comes back after
  // it. `leave` is called in the page and changes the scene.
  async function createWithoutContext(key, leave) {
    await page.evaluate(`(() => {
      window.__lostExt = window.__game.renderer.gl.getExtension('WEBGL_lose_context');
      (${leave})();
      window.__lostExt.loseContext();
    })()`);
    const there = await waitScene(key, 10000);
    await page.evaluate(() => window.__lostExt.restoreContext());
    await until(() => !window.__game.renderer.contextLost && !window.__game.renderer.gl.isContextLost(), null, 20000);
    return there && (await settle(8));
  }

  // A fight whose arena is painted while the context is away. The picture that it has
  // after the return has to be the one that a sound context paints.
  const testContextLostUnderCover = () =>
    testContextLossRecovery(async () => {
      const bad = await standInWorld(3);
      if (bad) return bad;
      const there = await createWithoutContext('Battle', () => {
        const s = window.__game.scene.getScene('Overworld');
        s.registry.set('tutorialTipsSeen', [...s.registry.get('tutorialTipsSeen'), 'battle']);
        s.startBattle(s.wildPool()[0], 1);
      });
      return there ? null : 'a fight that begins without the context never comes up';
    });

  // Every pipeline of the game is there before the first world, since Phaser cannot make
  // one while the context is away: the first door of a page then stops the game, and an
  // attack of the edition the fight.
  async function testContextLostBehindDoor() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      const missing = await page.evaluate(() => ['QmAir', 'QmFarAir', 'uq-strips'].filter((name) => !window.__game.renderer.pipelines.has(name)));
      if (missing.length) return { pass: false, detail: `pipelines that are not there on the title: ${missing.join(', ')}` };
      await page.evaluate(async () => {
        const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
        const { ALL_TIPS } = await import('/src/ultraquantum/tips.ts');
        const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
        const r = window.__game.registry;
        for (const [key, value] of Object.entries(finishedOriginal())) r.set(key, value);
        r.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
        r.set('ultraquantum', { ...r.get('ultraquantum'), tips: ALL_TIPS, told: ['gift'], walking: true, meter: 100, upgraded: ['higgsOscillation'] });
      });
      await jumpToScene('Hub', {});
      await waitScene('Hub');
      await settle(4);
      if (!(await createWithoutContext('Overworld', () => window.__game.scene.getScene('Hub').enterWorld()))) return { pass: false, detail: 'the door leads nowhere when the context is lost behind it' };
      // The same for an attack thrown while the context is away.
      await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        s.closeDialogue();
        s.startBattle(s.wildPool()[0], 1);
      });
      if (!(await waitScene('Battle')) || (await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return { pass: false, detail: 'the fight never offered a turn' };
      await page.evaluate(() => {
        const s = window.__game.scene.getScene('Battle');
        s.opponentHp = s.opponentMaxHp = 1e6;
        s.playerHp = s.playerMaxHp = 1e6;
        window.__lostExt.loseContext();
        s.playerAttack('higgsOscillation', 1, true);
      });
      await settle(20);
      await page.evaluate(() => window.__lostExt.restoreContext());
      if (!(await until(() => !window.__game.renderer.contextLost, null, 20000)) || (await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return { pass: false, detail: 'no turn comes back after an attack without the context' };
      return { pass: true, detail: 'the door and an attack go on when the context comes back' };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // =====================================================================
  // Test 2c: the Canvas renderer draws what the WebGL one does
  // =====================================================================
  // A machine without a usable GPU is put on Phaser's Canvas renderer
  // (src/main.ts's chooseRenderer), which art/canvasRenderer.ts teaches to
  // draw gradients and tints; out of the box it paints skies black and every
  // tinted effect white. Every other test here runs on WebGL, so this one
  // loads the game a second time with ?renderer=canvas, stands up the same
  // battle in both, lays the same tinted glow over each, and compares pixels:
  // flat sky and open floor, where the two renderers must agree to within
  // rounding, and the glow's centre, which must carry its tint.
  async function testCanvasRenderer() {
    // The arena is a place on a map, so the second page fights where the first did. The
    // land is larger there only with heights, which Canvas has not, so both see it as large
    // as on the road. Otherwise the same point of the screen is other ground.
    const sample = (p, place) =>
      p.evaluate(async (at) => {
        const g = window.__game;
        g.scene.getScenes(true).forEach((sc) => g.scene.stop(sc.scene.key));
        g.scene.start('Battle', {
          wild: { name: 'Parity Foe', type: 'metal', color: 0x7a8a99, variant: 'shard', moves: ['tunnelStrike'] },
          world: 1,
          attackMultiplier: 1,
          isRival: false,
          place: at && JSON.parse(at),
        });
        const s = g.scene.getScene('Battle');
        const frames = (n) =>
          new Promise((res) => {
            const f0 = g.loop.frame;
            const tick = () => (g.loop.frame >= f0 + n && g.scene.isActive('Battle') ? res() : requestAnimationFrame(tick));
            tick();
          });
        await frames(2);
        s.tweens.getTweens().forEach((t) => {
          try {
            t.seek(0);
          } catch (e) {
            /* a tween that cannot seek is still paused */
          }
          t.pause();
        });
        s.add.image(90, 260, 'fx-glow').setTint(0xff2020).setDepth(10000);
        await frames(3);
        const px = (x, y) => new Promise((res) => g.renderer.snapshotPixel(x, y, (c) => res([c.r, c.g, c.b])));
        return {
          renderer: g.renderer.gl ? 'webgl' : 'canvas',
          sky: await px(427, 8),
          floor: await px(427, 300),
          floorNear: await px(90, 400),
          tint: await px(90, 260),
          place: JSON.stringify(s.place),
        };
      }, place);

    await resetRegistryOnly();
    const place = JSON.parse((await sample(page)).place);
    const webgl = await sample(page, JSON.stringify({ ...place, zoom: 1 }));
    const canvasPage = await browser.newPage();
    try {
      await canvasPage.setViewport({ width: CANVAS_W, height: CANVAS_H });
      canvasPage.on('pageerror', (e) => consoleErrors.push({ t: Date.now(), text: `canvas page: ${e.message}` }));
      await canvasPage.goto(GAME_URL.replace('renderer=webgl', 'renderer=canvas'));
      await canvasPage.waitForFunction(() => window.__game && window.__game.scene.getScenes(true).length, { timeout: 60000 });
      const canvas = await sample(canvasPage, webgl.place);
      if (webgl.renderer !== 'webgl' || canvas.renderer !== 'canvas') {
        return { pass: false, detail: `renderers were ${webgl.renderer} and ${canvas.renderer}, not webgl and canvas` };
      }
      const off = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
      const worst = ['sky', 'floor', 'floorNear', 'tint']
        .map((k) => ({ k, d: off(webgl[k], canvas[k]) }))
        .sort((a, b) => b.d - a.d)[0];
      const [r, gr, b] = canvas.tint;
      if (!(r > 200 && gr < 90 && b < 90)) {
        return { pass: false, detail: `a glow tinted 0xff2020 drew as ${JSON.stringify(canvas.tint)} under Canvas -- tints are not reaching its sprites` };
      }
      if (worst.d > 6) {
        return {
          pass: false,
          detail:
            `Canvas and WebGL disagree by ${worst.d} at the ${worst.k} sample (webgl ${JSON.stringify(webgl[worst.k])}, ` +
            `canvas ${JSON.stringify(canvas[worst.k])}) -- a black or flat sky means gradients are not being drawn`,
        };
      }
      // The landmarks have no air of their own there, so the mist lies over their feet.
      // Each picture is read twice, the second time with the landmarks wiped out.
      const feet = await canvasPage.evaluate(async () => {
        const { SKYLINE_Y } = await import('/src/scenes/overworld/projection.ts');
        const { ARENA_HORIZON_Y } = await import('/src/scenes/battle/arenaLand.ts');
        const g = window.__game;
        const frames = (n) =>
          new Promise((res) => {
            const f0 = g.loop.frame;
            const tick = () => (g.loop.frame >= f0 + n ? res() : requestAnimationFrame(tick));
            tick();
          });
        const starts = async (key, data) => {
          g.scene.getScenes(true).forEach((s) => g.scene.stop(s.scene.key));
          g.scene.start(key, data);
          await frames(2);
          while (!g.scene.isActive(key)) await frames(1);
          await frames(3);
          return g.scene.getScene(key);
        };
        const pictures = () => g.textures.getTextureKeys().filter((k) => k.startsWith('landmark-')).map((k) => g.textures.get(k).getSourceImage());
        const wipe = () => pictures().forEach((c) => c.getContext('2d').clearRect(0, 0, c.width, c.height));
        // Whether the rows and the air over them come after all landmarks.
        const inOrder = (s, air) => {
          const keys = s.children.list.map((o) => o.texture?.key ?? '');
          return keys.findLastIndex((k) => k.startsWith('landmark-')) < keys.indexOf(air);
        };
        // The most that a colour changes over the middle of the landmarks, and where they
        // meet the skyline.
        const between = (a, b, line) => {
          const most = (from, to) => {
            let d = 0;
            for (let i = (line + from) * a.width * 4; i < (line + to) * a.width * 4; i++) d = Math.max(d, Math.abs(a.data[i] - b.data[i]));
            return d;
          };
          return { seen: most(-60, -15), feet: most(0, 14) };
        };
        const s = await starts('Overworld', { world: 7, regenerate: true });
        // From where on the road the landmarks fill most of the picture.
        let best = -1;
        for (let y = s['startTile'].y; y > s['goalTile'].y; y--) {
          s['camPos'] = { x: s['walkable'][y].indexOf(true), y };
          s['drawWorld']();
          const wide = s.children.list.filter((o) => o.visible && o.texture?.key.startsWith('landmark-')).reduce((sum, o) => sum + o.alpha * (Math.min(854, o.getBounds().right) - Math.max(0, o.getBounds().left)), 0);
          if (wide > best) [best, s['playerTile']] = [wide, { ...s['camPos'] }];
        }
        s['camPos'] = { ...s['playerTile'] };
        await frames(2);
        const place = s['battlePlace']();
        const wild = s['encounterTiles'].flat().find(Boolean);
        g.scene.pause('Overworld');
        // What lies over the picture, as the notice of a new world.
        s.children.list.forEach((o) => o.depth > 45 && o.setVisible(false));
        const world = async () => {
          await frames(2);
          return g.renderer.gameContext.getImageData(0, 0, 854, 480);
        };
        const arena = async () => {
          const s = await starts('Battle', { wild, world: 7, place, attackMultiplier: 1 });
          const c = s['backdropImage'].texture.getSourceImage();
          return { data: c.getContext('2d').getImageData(0, 0, c.width, c.height), line: ARENA_HORIZON_Y - s['backdropImage'].y, behind: inOrder(s, 'arena-ground-air') };
        };
        const road = await world();
        const behind = inOrder(s, 'ground-air');
        const kept = pictures().map((c) => c.getContext('2d').getImageData(0, 0, c.width, c.height));
        wipe();
        const bare = await world();
        pictures().forEach((c, i) => c.getContext('2d').putImageData(kept[i], 0, 0));
        g.scene.stop('Overworld');
        const fight = await arena();
        wipe();
        const bareFight = await arena();
        return { world: { ...between(road, bare, SKYLINE_Y), behind }, arena: { ...between(fight.data, bareFight.data, fight.line), behind: fight.behind } };
      });
      for (const [where, { seen, feet: at, behind }] of Object.entries(feet)) {
        if (seen < 20) return { pass: false, detail: `no landmark is seen in the ${where} under Canvas (${JSON.stringify(feet)})` };
        if (at > 6) return { pass: false, detail: `the landmarks stand in front of the mist in the ${where} under Canvas (${JSON.stringify(feet)})` };
        if (!behind) return { pass: false, detail: `the landmarks stand in front of the rows in the ${where} under Canvas (${JSON.stringify(feet)})` };
      }
      return { pass: true, detail: `sky, floor and a tinted glow agree across renderers (worst channel off by ${worst.d}, at ${worst.k}), and the feet of the landmarks are in the mist (${JSON.stringify(feet)})` };
    } finally {
      await canvasPage.close();
    }
  }

  // =====================================================================
  // Test 2d: how much the Canvas renderer paints for tints in the last fight
  // =====================================================================
  // Under Canvas a picture in a tint is a copy of its own (art/canvasRenderer.ts), kept
  // while there is room. The second and the third stage show the most pictures in the
  // most tints. When their copies do not fit, all of them are painted anew in each frame:
  // the fight falls to a few frames a second and the page takes gigabytes. So this counts
  // the canvases that are made while a frame is drawn, and their pixels.
  async function testCanvasTints() {
    const FRAMES = 120;
    // Small enough that a fault is stopped before it takes gigabytes. The halos of the third
    // stage turn with the clock, so slower frames copy more of them each, up to all twenty.
    const MOST = { 2: { copies: 15, mpx: 1 }, 3: { copies: 30, mpx: 2 } };
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL.replace('renderer=webgl', 'renderer=canvas')}&ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      const type = await page.evaluate(async () => {
        const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
        const { startLastFight } = await import('/src/ultraquantum/lab.ts');
        const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
        const { registry, scene, renderer, events } = window.__game;
        for (const [key, value] of Object.entries(finishedOriginal())) registry.set(key, value);
        registry.set('ultraquantum', { ...registry.get('ultraquantum'), opened: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] });
        registry.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
        registry.set('storyScreensEnabled', false);
        // Only what is made while a frame is drawn: the game paints other pictures between them.
        const seen = (window.__tinted = { frames: 0, copies: 0, mpx: 0 });
        let made = null;
        const create = document.createElement.bind(document);
        document.createElement = (tag, options) => {
          const element = create(tag, options);
          if (made && tag === 'canvas') made.push(element);
          return element;
        };
        events.on('prerender', () => (made = []));
        events.on('postrender', () => {
          seen.frames += 1;
          seen.copies += made.length;
          for (const { width, height } of made) seen.mpx += (width * height) / 1e6;
          made = null;
        });
        startLastFight(scene.getScene('Title'));
        return renderer.gl ? 'webgl' : 'canvas';
      });
      if (type !== 'canvas') return { pass: false, detail: `the page runs on ${type}` };
      if (!(await waitScene('Battle')) || (await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return { pass: false, detail: 'the last fight never offered a turn' };
      const found = [];
      for (const stage of [2, 3]) {
        const count = () => page.evaluate(() => Object.assign(window.__tinted, { frames: 0, copies: 0, mpx: 0 }));
        await count();
        await page.evaluate((stage) => window.__game.scene.getScene('Battle')['uq'].last.stand(stage), stage);
        // The ten around her wear a halo each, which are most of the tints of the third.
        if (stage === 3) {
          const halos = await until(() => {
            const { orbits } = window.__game.scene.getScene('Battle')['uq'].last;
            const within = (o) => (o.list ? o.list.reduce((n, child) => n + within(child), 0) : Number(o.visible && /^whirl-/.test(o.texture?.key)));
            return !!orbits && within(orbits.before) === 20;
          }, null, 30000);
          if (!halos) return { pass: false, detail: 'the halos of the ten never came' };
          await settle(30);
          await count();
        }
        // It ends early when the whole allowance is gone, since such frames are slow and dear.
        const done = await until(({ FRAMES, MOST }) => {
          const { frames, copies, mpx } = window.__tinted;
          return frames >= FRAMES || copies > FRAMES * MOST.copies || mpx > FRAMES * MOST.mpx;
        }, { FRAMES, MOST: MOST[stage] }, 60000);
        const { frames, copies, mpx } = await page.evaluate(() => ({ ...window.__tinted }));
        const said = `stage ${stage}: ${(copies / FRAMES).toFixed(1)} copies and ${(mpx / FRAMES).toFixed(2)} Mpx a frame`;
        if (!done) return { pass: false, detail: `stage ${stage}: only ${frames} frames in a minute` };
        if (!copies) return { pass: false, detail: `stage ${stage}: no tinted copy was seen at all, so nothing was measured` };
        if (frames < FRAMES) return { pass: false, detail: `the tinted copies of ${FRAMES} frames were used up in ${frames}, in stage ${stage}` };
        found.push(said);
      }
      return { pass: true, detail: found.join(', ') };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // =====================================================================
  // Test 3: guardian panel open/close round-trip
  // =====================================================================
  async function testGuardianPanel(world) {
    await resetRegistryOnly();
    await jumpToScene('Overworld', { world, regenerate: true });
    if (!(await waitOverworldActive(world))) return { pass: false, detail: `world ${world}: Overworld never active` };

    const entry = await resolveOverworldDialogue(15);
    if (!entry.cleared) {
      return {
        pass: false,
        detail: `world ${world}: entry sequence never cleared (${entry.reason}), can't reach guardian test. clicks=${JSON.stringify(entry.clicks)}`,
      };
    }

    // Walk the player onto the guardian's middle row and trigger the
    // same "reached this row" path a step's arrival (OverworldScene.arriveAt)
    // uses, rather than duplicating its open logic here.
    const openResult = await page.evaluate(() => {
      const s = window.__game.scene.getScene('Overworld');
      const mid = s['midTile'];
      s['playerTile'] = { x: mid.x, y: mid.y };
      s['maybeReachMiddle'](mid.x, mid.y);
      return { dialogueActive: s['dialogueActive'] };
    });
    if (!openResult.dialogueActive) {
      return { pass: false, detail: `world ${world}: maybeReachMiddle did not open any panel (dialogueActive stayed false) -- guardian may be missing from WORLD_GUARDIANS` };
    }

    const closeClicks = [];
    let stillActive = true;
    for (let i = 0; i < 6; i++) {
      stillActive = await readOverworldDialogueActive();
      if (!stillActive) break;
      const misplaced = await page.evaluate(() => window.__wayOutFaults());
      if (misplaced.length) return { pass: false, detail: `world ${world}: ${misplaced.join(', ')}` };
      const r = await clickText(['Got it', 'Farewell', 'Close'], { wait: 3000 });
      if (!r.clicked) {
        const dump = await dumpOverworldDialogue();
        await page.screenshot({ path: `${SHOT_DIR}/fail-guardian-w${world}.png` });
        return {
          pass: false,
          detail: `world ${world}: no Got it/Farewell/Close button found (${why(r)}). closeClicks=${JSON.stringify(closeClicks)} dump=${JSON.stringify(dump)}`,
        };
      }
      closeClicks.push(r.clicked);
      await settle();
    }
    stillActive = await readOverworldDialogueActive();
    if (stillActive) {
      const dump = await dumpOverworldDialogue();
      await page.screenshot({ path: `${SHOT_DIR}/fail-guardian-w${world}-stuck.png` });
      return { pass: false, detail: `world ${world}: guardian panel still open after ${closeClicks.length} closing clicks. dump=${JSON.stringify(dump)}` };
    }

    const met = await page.evaluate(() => window.__game.registry.get('metGuardians'));
    return {
      pass: true,
      detail: `world ${world}: opened+closed in ${closeClicks.length} click(s) [${closeClicks.join(', ')}], metGuardians=${JSON.stringify(met)}`,
    };
  }

  // =====================================================================
  // Walks the player to the mouth of this world's forward pass -- the tile a
  // gate is entered from -- the same way a step's arrival does, and
  // dismisses the one-time goal tip if this is the first time that row has
  // been reached. Arrival alone must never open anything else and must never
  // transition or start a fight: that is the whole point of the pass
  // interaction, so every gate test asserts it here rather than assuming it.
  //
  // Note for anyone extending this: a step onto the mouth tile is a genuine
  // no-op at the panel level. A clicker that reads "nothing opened" as a
  // stuck game will misreport this every time -- what proves the gate is
  // alive is the prompt, not a dialogue.
  async function standAtPassMouth() {
    const arrival = await page.evaluate(() => {
      const s = window.__game.scene.getScene('Overworld');
      const goal = s['goalTile'];
      const tile = { x: goal.x, y: goal.y + 1 };
      s['playerTile'] = tile;
      s['camPos'] = { x: tile.x, y: tile.y };
      s['maybeReachGoal'](tile.x, tile.y);
      return { dialogueActive: s['dialogueActive'] };
    });
    // The only thing arrival is allowed to raise is the one-time 'goal'
    // tutorial tip, which is onboarding rather than the gate.
    if (arrival.dialogueActive) {
      await clickText(['Got it']);
    }
    await settle();
    return page.evaluate(() => {
      const s = window.__game.scene.getScene('Overworld');
      return {
        dialogueActive: s['dialogueActive'],
        prompt: s['gatePrompt'].visible ? s['gatePrompt'].text : null,
      };
    });
  }

  // The confirm keypress, which is the whole of the commitment -- challenging
  // the guard while the gate is shut, crossing once it is open. A real Space,
  // and what it opens (the taunt, the story beat over the fade, the finale)
  // is waited for. The scene ignores a Space for a moment after it opens
  // (ui/pressGrace.ts), so the key is pressed again until it is taken.
  async function pressAtPass() {
    // The prompt comes back a moment after a panel is closed, and a press before
    // that is lost, while a prompt gone from view reads below as one taken.
    await until(
      () => {
        const s = window.__game.scene.getScene('Overworld');
        return s['dialogueActive'] || s['gatePrompt'].visible;
      },
      null,
      5000
    );
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press('Space');
      const taken = await until(
        () => {
          const s = window.__game.scene.getScene('Overworld');
          return !window.__game.scene.isActive('Overworld') || s['dialogueActive'] || !s['gatePrompt'].visible;
        },
        null,
        600
      );
      if (taken) break;
    }
    return until(() => window.__game.scene.getScene('Overworld')['dialogueActive'], null, 15000);
  }

  // What is wrong with the picture of the map at the end of World 10 and with the links round
  // it. The line of the route has to be brighter than the land on both sides of it, on most
  // points between two worlds that were walked one after the other, and no link may lie on
  // the ground that is walked on or on the map.
  const placeFaults = () =>
    page.evaluate(async () => {
      const s = window.__game.scene.getScene('Overworld');
      const { map, links, place } = s['worldsEnd'];
      const { WORLD_POSITIONS } = await import('/src/art/qumatuomiPaint.ts');
      const picture = map.texture.getSourceImage();
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [picture.width, picture.height];
      const ctx = canvas.getContext('2d');
      ctx.drawImage(picture, 0, 0);
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const light = (x, y) => {
        const i = 4 * (Math.round(y) * canvas.width + Math.round(x));
        return data[i] + data[i + 1] + data[i + 2];
      };
      const scale = 2 * 1.85;
      const at = (world) => [canvas.width / 2 + (WORLD_POSITIONS[world].x - 107.5) * scale, canvas.height / 2 + (WORLD_POSITIONS[world].y - 55) * scale];
      const route = window.__game.registry.get('visitedWorlds');
      const legs = route.slice(1).map((world, i) => {
        const [[x0, y0], [x1, y1]] = [at(route[i]), at(world)];
        const long = Math.hypot(x1 - x0, y1 - y0);
        const [nx, ny] = [(-4.5 * (y1 - y0)) / long, (4.5 * (x1 - x0)) / long];
        let bright = 0;
        for (let k = 1; k < 20; k++) {
          const [x, y] = [x0 + (k / 20) * (x1 - x0), y0 + (k / 20) * (y1 - y0)];
          if (light(x, y) > Math.max(light(x + nx, y + ny), light(x - nx, y - ny))) bright++;
        }
        return bright / 19;
      });
      const faults = [];
      if (Math.min(...legs) < 0.7) faults.push(`the route is not seen on the map: ${legs.map((n) => n.toFixed(2)).join(' ')}`);
      const crosses = links.filter(({ way }) => way.at.some(([x, y]) => place.level(Math.round(x), Math.round(y))));
      if (links.length !== 8 || crosses.length) faults.push(`${crosses.length} of ${links.length} links lie on the ground that is walked on`);
      return faults.join(', ') || null;
    });

  // Looks in each frame for the ball of the last world, while one leaves that world with its
  // golem fallen. The save may already have the golem standing again.
  const watchForBall = () =>
    page.evaluate(async () => {
      const { eventHorizonAt } = await import('/src/scenes/overworld/terrain/materials/consuming.ts');
      const { events, scene } = window.__game;
      const s = scene.getScene('Overworld');
      const end = s['worldsEnd'];
      const seen = (window.ballSeen = { frames: 0, near: 0, balls: 0 });
      const look = () => {
        if (s['worldsEnd'] !== end || !scene.isActive('Overworld')) return;
        const view = s['terrainView']();
        seen.frames++;
        if (view.camY - view.plan.passRow < 12) seen.near++;
        if (eventHorizonAt(view)) seen.balls++;
      };
      events.on('postrender', look);
      window.ballWatched = () => {
        events.off('postrender', look);
        return seen;
      };
    });
  const ballWatched = () => page.evaluate(() => window.ballWatched());

  // What stands in the sea behind the map: how wide and high the picture of it is on the screen,
  // and of how many pieces its path is.
  const readRisen = () =>
    page.evaluate(() => {
      window.risenSeen = ({ risen, sea }) => {
        const { picture, light, pieces = [], place } = risen ?? {};
        const shown = picture?.visible ? picture : null;
        return { sea: !!sea?.water.visible, kind: place?.kind ?? null, light: !!light?.visible, wide: Math.round(shown?.displayWidth ?? 0), tall: Math.round(shown?.displayHeight ?? 0), path: pieces.length };
      };
    });

  // Walks from the pass of World 10 to the map in the open place behind it, with the
  // arrow key as a player does, and says what the prompt reads there.
  async function walkToMap() {
    await standAtPassMouth();
    await game.pressable(page);
    await page.keyboard.down('ArrowUp');
    await until(
      () => {
        const s = window.__game.scene.getScene('Overworld');
        return s['gateAtPlayer']() === 'map' && !s['moving'];
      },
      null,
      15000
    );
    await page.keyboard.up('ArrowUp');
    await settle();
    return page.evaluate(() => {
      const s = window.__game.scene.getScene('Overworld');
      return { dialogueActive: s['dialogueActive'], prompt: s['gatePrompt'].visible ? s['gatePrompt'].text : null };
    });
  }

  // What the prompt reads at the mouth right now -- the gate's whole state
  // signal, and what carries the choice.
  async function passPromptLabel() {
    return (await standAtPassMouth()).prompt;
  }

  // Test 4: rival gate round-trip
  // =====================================================================
  // "Loss path": a fresh, unleveled level-1 player (registry.reset()'s
  // defaults) facing a full rival almost always loses -- this deliberately
  // exercises that branch (the pass still shut and its prompt still offering
  // the challenge, so the fight can be retried), not the win branch. See testRivalGateWinPath and
  // testRivalGateActualWin below for the "rival defeated" / "actually WON"
  // branches, which this function structurally cannot reach on its own.
  async function testRivalGate(world) {
    await resetRegistryOnly();
    await jumpToScene('Overworld', { world, regenerate: true });
    if (!(await waitOverworldActive(world))) return { pass: false, detail: `world ${world}: Overworld never active` };

    const entry = await resolveOverworldDialogue(15);
    if (!entry.cleared) {
      return { pass: false, detail: `world ${world}: entry sequence never cleared (${entry.reason}). clicks=${JSON.stringify(entry.clicks)}` };
    }

    const at = await standAtPassMouth();
    if (at.dialogueActive) {
      return { pass: false, detail: `world ${world}: arriving at the pass mouth opened a panel -- arrival alone must never do anything` };
    }
    if (!at.prompt || !at.prompt.includes('challenge')) {
      return { pass: false, detail: `world ${world}: shut gate offered no challenge prompt at the mouth (prompt=${JSON.stringify(at.prompt)})` };
    }
    await pressAtPass();

    // Click through the two-part taunt ('Next ▶' then 'Battle!') the confirm
    // keypress opens, plus the one-time 'battle' tutorial tip that fires on
    // the way into the fight itself.
    const clicks = [];
    let reachedBattle = false;
    for (let i = 0; i < 8; i++) {
      const scenes = await getActiveScenes();
      if (scenes.includes('Battle')) {
        reachedBattle = true;
        break;
      }
      const r = await clickText(['Next ▶', 'Battle!', 'Step closer', 'Got it']);
      if (!r.clicked) {
        const dump = await dumpOverworldDialogue();
        await page.screenshot({ path: `${SHOT_DIR}/fail-rivalgate-w${world}-preBattle.png` });
        return { pass: false, detail: `world ${world}: stuck before reaching Battle. clicks=${JSON.stringify(clicks)} dump=${JSON.stringify(dump)}` };
      }
      clicks.push(r.clicked);
      await settle();
    }
    if (!reachedBattle) {
      const scenes = await getActiveScenes();
      return { pass: false, detail: `world ${world}: never reached Battle scene after 8 clicks. clicks=${JSON.stringify(clicks)} scenes=${JSON.stringify(scenes)}` };
    }

    const result = await resolveBattleLoop(`rival-w${world}`);
    if (result.outcome !== 'WON' && result.outcome !== 'LOST') {
      return { pass: false, detail: `world ${world}: rival battle ended abnormally (${result.outcome}) after ${result.rounds} rounds. clicks=${JSON.stringify(clicks)}` };
    }
    await dismissBattleSummary();

    const scenesAfter = await getActiveScenes();
    if (!scenesAfter.includes('Overworld') || scenesAfter.includes('Battle')) {
      await page.screenshot({ path: `${SHOT_DIR}/fail-rivalgate-w${world}-afterBattle.png` });
      return { pass: false, detail: `world ${world}: did not return cleanly to Overworld after rival battle (${result.outcome}). scenes=${JSON.stringify(scenesAfter)}` };
    }

    // Read ground truth from the registry rather than trusting our own
    // outcome parse, then re-open the gate panel and check the offered
    // button matches.
    const rivalDefeated = await page.evaluate((w) => {
      const rd = window.__game.registry.get('rivalDefeated') || {};
      return !!rd[w];
    }, world);

    // The last world's beaten pass leads to the map of the worlds, not into another world.
    const prompt = rivalDefeated && world >= 10 ? (await walkToMap()).prompt : await passPromptLabel();
    const expectSubstr = !rivalDefeated ? 'challenge' : world >= 10 ? 'study the map' : 'cross into';
    if (!prompt || !prompt.includes(expectSubstr)) {
      await page.screenshot({ path: `${SHOT_DIR}/fail-rivalgate-w${world}-wrongprompt.png` });
      return {
        pass: false,
        detail: `world ${world}: prompt after battle (${result.outcome}, rivalDefeated=${rivalDefeated}) expected to contain "${expectSubstr}" but read ${JSON.stringify(prompt)}`,
      };
    }

    return {
      pass: true,
      detail: `world ${world} (loss path): rival battle ${result.outcome} (${result.rounds} rounds), rivalDefeated=${rivalDefeated}, pass prompt correctly reads "${prompt}"`,
    };
  }

  // Pre-sets rivalDefeated so the pass is already open without needing to
  // actually win a fight -- exercises confirmGate's open branch, crossPass's
  // fade plus showStoryBeat over it (or showFinalePanel in World 10), and
  // (for a mid world) lands on the next world via advanceToWorld's in-scene
  // scene.start, so the next world's own entry-dialogue chain gets resolved
  // through the same in-scene transition path a real winning playthrough
  // uses (an external page-level scene jump, used everywhere else in this
  // suite, never exercises that path).
  async function testRivalGateWinPath(world) {
    const isLastWorld = world >= 10;
    await resetRegistryOnly();
    await jumpToScene('Overworld', { world, regenerate: true });
    if (!(await waitOverworldActive(world))) return { pass: false, detail: `world ${world}: Overworld never active` };

    const entry = await resolveOverworldDialogue(15);
    if (!entry.cleared) {
      return { pass: false, detail: `world ${world}: entry sequence never cleared (${entry.reason}). clicks=${JSON.stringify(entry.clicks)}` };
    }

    await page.evaluate((w) => {
      const rd = window.__game.registry.get('rivalDefeated') || {};
      window.__game.registry.set('rivalDefeated', { ...rd, [w]: true });
    }, world);
    // The place behind the last pass is laid out on entry, as after the fight.
    if (isLastWorld) {
      await jumpToScene('Overworld', { world, regenerate: true, enterFrom: 'goal' });
      if (!(await waitOverworldActive(world))) return { pass: false, detail: `world ${world}: Overworld never active on re-entry` };
    }

    const at = isLastWorld ? await walkToMap() : await standAtPassMouth();
    if (at.dialogueActive) {
      return { pass: false, detail: `world ${world}: arriving at an open pass opened a panel -- arrival alone must never do anything` };
    }
    const expectPrompt = isLastWorld ? 'study the map' : 'cross into';
    if (!at.prompt || !at.prompt.includes(expectPrompt)) {
      await page.screenshot({ path: `${SHOT_DIR}/fail-rivalgate-winpath-w${world}.png` });
      return { pass: false, detail: `world ${world}: open pass prompt expected to contain "${expectPrompt}" but read ${JSON.stringify(at.prompt)}` };
    }

    // The keypress commits. In a mid world it fades and plays the story beat
    // over the fade; in World 10 it opens the finale. Kept as an explicit
    // step-by-step sequence rather than one open-ended loop, because the
    // mid-world path's button label ('Onward') overlaps with the NEXT
    // world's own fresh entry-dialogue buttons once advanceToWorld's
    // in-scene scene.start fires -- an open-ended loop here could silently
    // consume clicks meant for verification below.
    const clicks = ['<press>'];
    await pressAtPass();

    if (!isLastWorld) {
      const step3 = await clickText(['Onward']);
      if (!step3.clicked) {
        await page.screenshot({ path: `${SHOT_DIR}/fail-rivalgate-winpath-w${world}-storybeat.png` });
        return { pass: false, detail: `world ${world}: story beat panel did not offer 'Onward'. clicks=${JSON.stringify(clicks)}, ${why(step3)}` };
      }
      clicks.push(step3.clicked);
      await waitOverworldActive(world + 1);
    } else {
      const step3 = await clickText(['Farewell']);
      if (!step3.clicked) {
        await page.screenshot({ path: `${SHOT_DIR}/fail-rivalgate-winpath-w${world}-finale.png` });
        return { pass: false, detail: `world ${world}: finale panel did not offer 'Farewell'. clicks=${JSON.stringify(clicks)}, ${why(step3)}` };
      }
      clicks.push(step3.clicked);
      await until(() => !window.__game.scene.getScene('Overworld')['dialogueActive'], null, 5000);
    }

    if (isLastWorld) {
      // World 10 win -> showFinalePanel -> 'Farewell' -> the panel closes and
      // the player is still standing at the map, the offer live again.
      const active = await getActiveScenes();
      const stillOpen = await readOverworldDialogueActive();
      if (!active.includes('Overworld') || active.includes('Hub') || stillOpen) {
        await page.screenshot({ path: `${SHOT_DIR}/fail-rivalgate-winpath-w${world}-farewell.png` });
        return { pass: false, detail: `world ${world}: Farewell did not close the finale panel in place. clicks=${JSON.stringify(clicks)} scenes=${JSON.stringify(active)} dialogueActive=${stillOpen}` };
      }
      const { prompt } = await walkToMap();
      if (!prompt || !prompt.includes(expectPrompt)) {
        await page.screenshot({ path: `${SHOT_DIR}/fail-rivalgate-winpath-w${world}-farewell.png` });
        return { pass: false, detail: `world ${world}: after Farewell the offer at the map expected to contain "${expectPrompt}" but read ${JSON.stringify(prompt)}` };
      }
      return { pass: true, detail: `world ${world} (finale win path): clicks=[${clicks.join(', ')}], panel closed, still at the map ("${prompt}")` };
    }

    // Mid-world win -> showStoryBeat -> 'Onward' -> advanceToWorld (in-scene
    // scene.start) -> next world's own fresh entry-dialogue chain, which
    // must also resolve cleanly.
    const nextWorldEntry = await resolveOverworldDialogue(15);
    const nextWorldNum = await page.evaluate(() => window.__game.scene.getScene('Overworld')?.['world']);
    if (nextWorldNum !== world + 1) {
      return { pass: false, detail: `world ${world}: expected to land in world ${world + 1} via advanceToWorld, got ${nextWorldNum}. clicks=${JSON.stringify(clicks)}` };
    }
    if (!nextWorldEntry.cleared) {
      await page.screenshot({ path: `${SHOT_DIR}/fail-rivalgate-winpath-w${world}-nextentry.png` });
      return {
        pass: false,
        detail: `world ${world}: won and advanced to world ${nextWorldNum}, but ITS entry dialogue (reached via in-scene advanceToWorld, not an external jump) got stuck (${nextWorldEntry.reason}). clicks=${JSON.stringify(
          nextWorldEntry.clicks
        )}`,
      };
    }
    return {
      pass: true,
      detail: `world ${world} (win path): clicks=[${clicks.join(', ')}], advanced to world ${nextWorldNum} via in-scene transition, its entry cleared in ${nextWorldEntry.clicks.length} click(s)`,
    };
  }

  // Back in a world on the row of a guardian already met: from the Lab the
  // player finds the prompt to talk, from a fight on that row the panel.
  async function testReturnToGuardianRow() {
    await resetRegistryOnly();
    await page.evaluate(async () => {
      const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
      const r = window.__game.registry;
      r.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
      r.set('worldLoreSeen', [1, 2]);
      r.set('visitedWorlds', [1, 2]);
      r.set('metGuardians', ['bloch']);
    });
    await jumpToScene('Overworld', { world: 2, regenerate: true });
    if (!(await waitOverworldActive(2))) return { pass: false, detail: 'Overworld never active' };
    await page.evaluate(() => {
      const s = window.__game.scene.getScene('Overworld');
      const { x, y } = s['midTile'];
      s['playerTile'] = { x, y };
      s['camPos'] = { x, y };
      s['reachedMiddle'] = true;
      s['returnToHub']();
    });
    if (!(await waitScene('Hub'))) return { pass: false, detail: 'the Lab never opened' };
    await game.arrived(page);
    await settle(6);
    await game.pressable(page);
    await page.keyboard.press('Enter');
    if (!(await waitScene('Overworld'))) return { pass: false, detail: 'the Lab door did not lead back' };
    await game.arrived(page);
    await settle(6);
    const at = await page.evaluate(() => {
      const s = window.__game.scene.getScene('Overworld');
      return { row: s['playerTile'].y === s['midTile'].y, open: s['dialogueActive'] };
    });
    if (!at.row) return { pass: false, detail: "the Lab door did not lead back to the guardian's row" };
    if (at.open) return { pass: false, detail: "a met guardian's panel opened unasked on the way back from the Lab" };

    // The way out of a real fight, taken from its summary.
    await page.evaluate(async () => {
      const { getWildPool } = await import('/src/data/materials.ts');
      const s = window.__game.scene.getScene('Overworld');
      s['saveMapState']();
      s['leaveTo']('Battle', { wild: getWildPool(2)[0], world: 2, place: s['battlePlace']() });
    });
    if (!(await waitScene('Battle'))) return { pass: false, detail: 'the fight never opened' };
    await game.arrived(page);
    await page.evaluate(() => window.__game.scene.getScene('Battle')['endBattle'](true));
    for (let i = 0; i < 20 && !(await getActiveScenes()).includes('Overworld'); i++) {
      await page.keyboard.press('Space');
      await settle(6);
    }
    if (!(await waitScene('Overworld'))) return { pass: false, detail: 'the fight did not lead back' };
    if (!(await until(() => window.__game.scene.getScene('Overworld')['dialogueActive'], null, 3000))) {
      return { pass: false, detail: "a fight on the guardian's row did not come back to the panel" };
    }
    return { pass: true, detail: 'the Lab door comes back to the prompt, a fight on the row to the panel' };
  }

  // A scene runs on under the cover that closes over it (ui/sceneChange.ts).
  // In that time it opens nothing of its own: a guardian owed an introduction
  // is not met by it. And the scene that comes back takes keys again.
  async function testLeavingScene() {
    await resetRegistryOnly();
    await page.evaluate(async () => {
      const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
      const r = window.__game.registry;
      r.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
      r.set('worldLoreSeen', [1, 2]);
      r.set('visitedWorlds', [1, 2]);
      r.set('metGuardians', []);
    });
    await jumpToScene('Overworld', { world: 2, regenerate: true });
    if (!(await waitOverworldActive(2))) return { pass: false, detail: 'Overworld never active' };
    // Left with a panel open on the row of a guardian not met yet, the way a
    // wild met there leads to the Lab.
    const open = await page.evaluate(() => {
      const s = window.__game.scene.getScene('Overworld');
      s['closeDialogue']();
      const { x, y } = s['midTile'];
      s['playerTile'] = { x, y };
      s['camPos'] = { x, y };
      s['reachedMiddle'] = true;
      s['dialogueActive'] = true;
      s['returnToHub']();
      return s['leaving'];
    });
    if (!open) return { pass: false, detail: 'the world was not left' };
    if (!(await waitScene('Hub'))) return { pass: false, detail: 'the Lab never opened' };
    const met = await page.evaluate(() => window.__game.registry.get('metGuardians'));
    if (met.length) return { pass: false, detail: `met under the cover: ${JSON.stringify(met)}` };
    for (const to of ['Overworld', 'Hub', 'Overworld', 'Hub']) {
      await game.arrived(page);
      await settle(6);
      await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        if (window.__game.scene.isActive('Overworld') && s['dialogueActive']) s['closeDialogue']();
      });
      await game.pressable(page);
      await page.keyboard.press('Enter');
      if (!(await until((key) => window.__game.scene.isActive(key), to, 5000))) return { pass: false, detail: `Enter did not lead to ${to}: a scene that came back takes no keys` };
    }

    // Left for the Lab in the last moments of a pass's fade: the release that
    // ends the fade must not open in the world that is going.
    await page.evaluate(() => {
      window.__game.registry.set('rivalDefeated', { 1: true, 2: true });
      window.__game.registry.set('storyBeatsSeen', []);
    });
    await jumpToScene('Overworld', { world: 2, regenerate: true });
    if (!(await waitOverworldActive(2))) return { pass: false, detail: 'Overworld never active for the crossing' };
    await page.evaluate(() => {
      const s = window.__game.scene.getScene('Overworld');
      if (s['dialogueActive']) s['closeDialogue']();
      window.__toldWhileLeaving = null;
      const show = s['showStoryBeat'];
      s['showStoryBeat'] = (...args) => {
        window.__toldWhileLeaving = s['leaving'];
        delete s['showStoryBeat'];
        return show.apply(s, args);
      };
      const watch = () => {
        if (s['passFade'].fillAlpha < 0.6) return;
        s.events.off('update', watch);
        s['returnToHub']();
      };
      s['crossPass']();
      s.events.on('update', watch);
    });
    if (!(await waitScene('Hub'))) return { pass: false, detail: 'the Lab never opened from a crossing' };
    const told = await page.evaluate(() => {
      delete window.__game.scene.getScene('Overworld')['showStoryBeat'];
      return window.__toldWhileLeaving;
    });
    if (told !== null) return { pass: false, detail: 'a release was told in a world already being left' };
    return { pass: true, detail: 'no guardian met and no release told under the cover, and Enter works on every return' };
  }

  // The sign of the next world has both posts on the road and leaves its middle free. Beside
  // the road of World 5 there is only the sea.
  async function testBoardOnTheRoad() {
    await resetRegistryOnly();
    await page.evaluate(() => window.__game.registry.set('rivalDefeated', { 5: true }));
    await jumpToScene('Overworld', { world: 5, regenerate: true });
    if (!(await waitOverworldActive(5))) return { pass: false, detail: 'Overworld never active' };
    const { posts, middle } = await page.evaluate(async () => {
      const [{ BOARD_FOOT, BOARD_POSTS }, { TILE_SCALE }, { LANE_PX }] = await Promise.all([import('/src/art/passBoard.ts'), import('/src/scenes/overworld/projection.ts'), import('/src/art/perspective.ts')]);
      const s = window.__game.scene.getScene('Overworld');
      const board = s.gateSprites.find((b) => b.y <= s.goalTile.y + 2);
      const reach = ((board.foot / BOARD_FOOT) * BOARD_POSTS) / (TILE_SCALE * LANE_PX);
      return { posts: [-1, 1].map((side) => ({ x: board.x + side * reach, on: !!s.walkable[board.y]?.[Math.round(board.x + side * (reach + 0.08))] })), middle: s.goalTile.x };
    });
    if (posts.some((p) => !p.on)) return { pass: false, detail: `a post of the sign stands beside the road: ${JSON.stringify(posts)}` };
    if (posts[0].x - middle < 0.3) return { pass: false, detail: `the sign stands in the middle of the way: ${JSON.stringify(posts)}, the middle at ${middle}` };
    return { pass: true, detail: 'both posts on the road, and its middle is free' };
  }

  // The road past the pass is all there where one stands at the end of a world, and from
  // the middle it is one ground with the land beside it. It is read off the picture of the
  // land alone: how far the colours on the two sides of each edge of the road are apart.
  async function testRoadPastThePass() {
    const seen = [];
    for (const world of [3, 8, 9]) {
      const bad = await standInWorld(world);
      if (bad) return { pass: false, detail: bad };
      const steps = await page.evaluate(async () => {
        const { projectTile } = await import('/src/scenes/overworld/projection.ts');
        const { riseAt } = await import('/src/scenes/overworld/terrain/relief.ts');
        const { PASS_HALF_WIDTH } = await import('/src/world/generators/shared.ts');
        const s = window.__game.scene.getScene('Overworld');
        const { renderer, events } = window.__game;
        const { x, y } = s['goalTile'];
        const land = [s['farGfx'], s['worldGfx']];
        s.cameras.main.ignore(s.children.list.filter((o) => !land.includes(o)));
        const out = [];
        for (const rows of [4, 8, 26, 32]) {
          s['camPos'] = { x, y: y + rows };
          for (let drawn = 0; drawn < 2; drawn++) await new Promise((done) => events.once('postrender', done));
          const image = await new Promise((done) => renderer.snapshot(done));
          const canvas = document.createElement('canvas');
          [canvas.width, canvas.height] = [854, 480];
          const ctx = canvas.getContext('2d');
          ctx.drawImage(image, 0, 0, 854, 480);
          const px = ctx.getImageData(0, 0, 854, 480).data;
          const apart = [];
          for (const past of [6, 9, 12, 16]) {
            const at = projectTile(PASS_HALF_WIDTH + 0.5, rows + past);
            const line = Math.round(at.y - riseAt(0, rows + past, at.scale));
            for (const side of [-1, 1]) {
              const [on, off] = [-4, 5].map((d) => (line * 854 + Math.round(427 + side * (at.x - 427 + d))) * 4);
              apart.push(Math.max(...[0, 1, 2].map((c) => Math.abs(px[on + c] - px[off + c]))));
            }
          }
          out.push(Math.max(...apart));
        }
        return out;
      });
      seen.push(`World ${world}: ${steps.join(', ')}`);
      if (Math.min(steps[0], steps[1]) < 12) return { pass: false, detail: `the road past the pass is not all there at the end of the world: ${seen.at(-1)}` };
      if (Math.max(steps[2], steps[3]) > 5) return { pass: false, detail: `the road past the pass stands on the horizon from the middle of the world: ${seen.at(-1)}` };
    }
    return { pass: true, detail: `the edge of the road from 4, 8, 26 and 32 rows away, in levels of 255. ${seen.join('. ')}` };
  }

  // Every pool of questions is asked through before one of its questions comes
  // again, and none comes twice in a row, however the draws are made: one swing,
  // one encounter or a streak at a time. The meter leaves the questions of a
  // mirage to it.
  async function testQuestionsInTurn() {
    await resetRegistryOnly();
    const wrong = await page.evaluate(async () => {
      // An instance of its own, since the pools of the game's may be half asked.
      const { ANALYTIC_QUESTIONS, ULTIMATE_QUESTIONS, WORLD_QUESTIONS, ML_LECTURE_QUESTIONS, getQuestion, getWorldQuestion } = await import('/src/data/quiz.ts?fresh');
      const { nextQuestion } = await import('/src/ultraquantum/orderingPanel.ts');
      const wrong = [];
      const seen = (name, draw, size) => {
        const asked = Array.from({ length: 4 * size }, draw);
        if (asked.some((q, i) => q === asked[i + 1])) wrong.push(`${name}: the same question twice in a row`);
        const first = new Set(asked.slice(0, size)).size;
        if (first < size) wrong.push(`${name}: ${first} different questions in the first ${size}`);
      };
      const early = [1, 2, 3, 4];
      seen('Landau in World 4', () => getQuestion(ANALYTIC_QUESTIONS, early), ANALYTIC_QUESTIONS.filter((q) => q.worlds.some((w) => early.includes(w))).length);
      seen('an Ultimate', () => getQuestion(ULTIMATE_QUESTIONS), ULTIMATE_QUESTIONS.length);
      for (const world of [1, 4, 7, 9]) seen(`the crystals of World ${world}`, () => getWorldQuestion(world), WORLD_QUESTIONS[world].length);
      seen('the crystals of World 10', () => getWorldQuestion(10), ML_LECTURE_QUESTIONS.length);
      if (Array.from({ length: 200 }, () => nextQuestion(3)).some((q) => q.world === 3)) wrong.push('the meter asks a question of the mirage it fights');
      return wrong;
    });
    return wrong.length ? { pass: false, detail: wrong.join(' | ') } : { pass: true, detail: 'every pool is asked through before a question comes again' };
  }

  // After a wrong answer the panel shows the right one and waits for a press: before a wild
  // fight, for an Analytic attack and for an Ultimate, a press anywhere or Space. The second press of a double click does
  // not close it, and the key to the Lab does not lead out of it.
  async function testWrongAnswerTeaches() {
    const problems = [];
    for (const [name, scene, open, key] of [
      ['a wild crystal', 'Overworld', (s, foe) => s.showEncounter(foe), 'Space'],
      ['a wild crystal', 'Overworld', (s, foe) => s.showEncounter(foe), 'Enter'],
      ['a wild crystal', 'Overworld', (s, foe) => s.showEncounter(foe)],
      ['an Analytic attack', 'Battle', (s) => s.showAnalyticQuestion({ id: 'skyfallBeam' }, (by) => (window.__answered = by))],
      ['an Ultimate', 'Battle', (s) => s.showUltimateQuestions({ id: 'ultimateMeteor' }, (all) => (window.__answered = all)), 'Space'],
    ]) {
      await resetRegistryOnly();
      await page.evaluate(async () => {
        const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
        window.__game.registry.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
        window.__game.registry.set('worldLoreSeen', [1]);
      });
      const foe = { name: 'Iron', type: 'metal', color: 0x7a8a99, variant: 'shard', moves: ['tunnelStrike'] };
      await jumpToScene(scene, scene === 'Battle' ? { world: 1, attackMultiplier: 1, isRival: false, wild: foe } : { world: 1, regenerate: true });
      if (!(await waitScene(scene))) return { pass: false, detail: `${scene} never opened` };
      await game.pressable(page);
      await page.evaluate(
        async ({ scene, open, foe }) => {
          const quiz = await import('/src/data/quiz.ts');
          const { stripMath } = await import('/src/ui/mathtext.ts');
          const { composed, tr } = await import('/src/i18n/index.ts');
          const all = [quiz.ANALYTIC_QUESTIONS, quiz.ULTIMATE_QUESTIONS, ...Object.values(quiz.WORLD_QUESTIONS), ...Object.values(quiz.MATERIAL_QUESTIONS)].flat();
          window.__answered = undefined;
          const s = window.__game.scene.getScene(scene);
          const before = new Set(s.children.list);
          new Function('s', 'foe', `(${open})(s, foe)`)(s, foe);
          window.__asking = () => s.dialogueContainer ?? s.children.list.find((o) => o.list && o.depth === 100 && !before.has(o));
          // The right answer of the question on the panel. The wrong option of one question
          // can be the right one of another, so the question is known by its two options,
          // and by its prompt where two questions share them.
          const bare = (text) => stripMath(text).replace(/\s+/g, '');
          const said = (shown, text) => shown.includes(bare(text)) || shown.includes(bare(tr(text)));
          window.__rightOf = () => {
            const shown = (window.__asking()?.list ?? []).filter((o) => typeof o.text === 'string').map((o) => bare(o.text));
            const pair = all.filter((q) => said(shown, q.correct) && said(shown, q.incorrect));
            const alike = pair.every((q) => q.correct === pair[0].correct);
            const q = alike ? pair[0] : pair.find((q) => said(shown, q.prompt));
            return q && [stripMath(q.correct), stripMath(tr(q.correct))];
          };
          window.__plates = () => (window.__asking()?.list ?? []).filter((o) => typeof o.text === 'string' && (o.input || o.alpha < 1) && !/Let me pass/.test(o.text));
        },
        { scene, open: open.toString(), foe }
      );
      await game.pressable(page);
      const wrongAt = await page.evaluate(() => {
        window.__rights = window.__rightOf();
        const b = window.__rights && window.__plates().find((o) => o.input?.enabled && !window.__rights.includes(o.text))?.getBounds();
        return b && [b.centerX, b.centerY];
      });
      if (!wrongAt) {
        problems.push(`${name}: no wrong answer found`);
        continue;
      }
      await page.mouse.click(...wrongAt);
      await page.mouse.click(...wrongAt);
      await game.pressable(page);
      const lit = await page.evaluate(() => window.__plates().filter((o) => o.input?.enabled && o.alpha === 1).map((o) => window.__rights.includes(o.text)));
      if (lit.length !== 1 || !lit[0]) {
        problems.push(`${name}: after a wrong answer ${lit.length} plates are lit`);
        continue;
      }
      if (key) await page.keyboard.press(key);
      else await page.mouse.click(20, CANVAS_H - 20);
      const on = await game.until(page, (wild) => (wild ? window.__game.scene.isActive('Battle') : window.__answered !== undefined), scene === 'Overworld', 6000);
      if (!on) problems.push(`${name}: ${key ?? 'a press beside the answer'} does not go on`);
    }
    return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'the right answer is lit after a mistake, and one press, Space or Enter goes on' };
  }

  // Every move alone on its page of the battle menu at the largest text size,
  // tagged and untagged: its name keeps clear of the power beside it, and the
  // line that explains the tag stands under a tagged row only. A word is never
  // broken, so a long one runs on past its line. A long word in the name of a
  // crystal is not cut on its nameplate either.
  async function testMoveRowsAtLarge() {
    await resetRegistryOnly();
    await page.evaluate(async () => {
      const { FONT_SCALE_PRESETS } = await import('/src/data/settings.ts');
      window.__game.registry.set('fontScale', Math.max(...FONT_SCALE_PRESETS.map((p) => p.value)));
    });
    await jumpToScene('Battle', {
      wild: { name: 'Layout Foe', type: 'metal', color: 0x7a8a99, variant: 'shard', moves: ['tunnelStrike'] },
      world: 1,
      attackMultiplier: 1,
      isRival: false,
    });
    if (!(await waitScene('Battle'))) return { pass: false, detail: 'Battle never active' };
    const { rows, over } = await page.evaluate(async () => {
      const { MOVES } = await import('/src/data/materials.ts');
      const s = window.__game.scene.getScene('Battle');
      const content = s['moveButtonContent'].bind(s);
      const over = [];
      let rows = 0;
      for (const id of Object.keys(MOVES)) {
        for (const tagged of [false, true]) {
          s['moveButtonContent'] = (moveId) => {
            const c = content(moveId);
            return tagged && !c.value.startsWith('!!') && /\d/.test(c.value) ? { ...c, value: `!!2x  ${c.value}` } : c;
          };
          s['drawMoveMenu']([id]);
          const { text, value } = s['moveButtonContent'](id);
          const texts = [];
          const walk = (o) => (o.list ? o.list.forEach(walk) : o.type === 'Text' && texts.push(o));
          s.children.list.forEach(walk);
          const name = texts.filter((t) => t.text === text || t._text === text).pop();
          const power = texts.filter((t) => t.text === value || t._text === value).pop();
          if (!name || !power) {
            over.push(`${id}: no row found`);
            continue;
          }
          rows++;
          if (texts.some((t) => /no natural defense/.test(t.text)) !== value.startsWith('!!')) over.push(`${text} with the wrong foot, its value is ${value}`);
          const widest = Math.max(...name.getWrappedText().map((line) => name.context.measureText(line).width));
          const past = name.getBounds().x + name.padding.left + widest - power.getBounds().x;
          if (past > 0) over.push(`${text} by ${Math.round(past)}`);
        }
      }
      delete s['moveButtonContent'];
      const { drawNameplate } = await import('/src/scenes/battle/hud.ts');
      const long = 'Topologinen NbSe₂/CrBr₃-suprajohderakenne';
      const plate = drawNameplate(s, { centerX: 674, headTop: 117, name: long, namePx: 21, accent: 0xffffff, reserveStatus: false });
      const lines = s.children.list.filter((o) => o.type === 'Text' && (o.text === long || o._text === long)).pop().getWrappedText().map((line) => line.trim());
      if (lines.join(' ') !== long) over.push(`the nameplate cuts a word, ${lines.join(' / ')}`);
      plate.destroy();
      window.__game.registry.remove('fontScale');
      return { rows, over };
    });
    if (over.length) return { pass: false, detail: `${over.join(', ')}` };
    return { pass: true, detail: `${rows} rows, every name clear of its power` };
  }

  // The menu finds the size of its rows by measuring their texts many times over, and draws
  // none of them for it: a text that is not shown is at most made once and given its room.
  async function testMenuMeasures() {
    return onPhone(async () => {
      await resetRegistryOnly();
      const problems = [];
      let most = 0;
      for (const size of [1, 1.5, 2]) {
        await page.evaluate((size) => window.__game.registry.set('fontScale', size), size);
        await jumpToScene('Battle', { wild: { name: 'Layout Foe', type: 'metal', color: 0x7a8a99, variant: 'shard', moves: ['tunnelStrike'] }, world: 1, attackMultiplier: 1, isRival: false });
        if (!(await waitScene('Battle'))) return { pass: false, detail: 'Battle never active' };
        await settle(10);
        const { drawn, shown, heights, loose } = await page.evaluate(async () => {
          const { ORDINARY_MOVE_IDS } = await import('/src/data/materials.ts');
          const s = window.__game.scene.getScene('Battle');
          const proto = Phaser.GameObjects.Text.prototype;
          const draw = proto.updateText;
          const times = new Map();
          proto.updateText = function () {
            times.set(this, (times.get(this) ?? 0) + 1);
            return draw.call(this);
          };
          try {
            s['drawMoveMenu'](ORDINARY_MOVE_IDS);
          } finally {
            proto.updateText = draw;
          }
          const rows = () => s['moveMenu'].list.filter((o) => o.type === 'Text' && o.input && o.padding.left > 20);
          const shown = s['moveMenu'].list.filter((o) => o.type === 'Text').length;
          const drawn = Math.max(0, ...[...times].filter(([text]) => !s['moveMenu'].list.includes(text)).map(([, n]) => n));
          const heights = rows().map((o) => o.input.hitArea.height);
          // A row is as high as its name with the same room above and below, so a name that is
          // measured otherwise than it is drawn leaves more above it. The longest names wrap.
          window.__game.registry.set('moveLevels', Object.fromEntries(ORDINARY_MOVE_IDS.map((id) => [id, 3])));
          const loose = [];
          for (let i = 0; i < ORDINARY_MOVE_IDS.length; i += 3) {
            s['drawMoveMenu'](ORDINARY_MOVE_IDS.slice(i, i + 3));
            loose.push(...rows().filter((o) => Math.abs(o.padding.top - o.padding.bottom) > 1).map((o) => o.text));
          }
          window.__game.registry.remove('moveLevels');
          return { drawn, shown, heights, loose };
        });
        most = Math.max(most, drawn);
        if (!shown) problems.push(`text size ${size}: no menu`);
        if (heights.some((h) => h < LEAST_TARGET)) problems.push(`text size ${size}: a row is ${Math.min(...heights).toFixed(0)} tall`);
        if (loose.length) problems.push(`text size ${size}: the row is not as high as its name, ${loose.join(', ')}`);
        if (drawn > 3) problems.push(`text size ${size}: a text that only measures is drawn ${drawn} times`);
      }
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: `no text that only measures is drawn more than ${most} times` };
    });
  }

  // The release that follows a rival's fall is told once per save: over the
  // fade as its pass is crossed, never on a later crossing, and on the next
  // world's first entry, ahead of its lore, for a player who beat the rival
  // and left by the Lab. With Story Screens off it is only marked as told.
  async function testReleaseToldOnce() {
    await resetRegistryOnly();
    const beats = await page.evaluate(async () => {
      const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
      const { storyBeatFor } = await import('/src/data/story.ts');
      const r = window.__game.registry;
      r.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
      r.set('worldLoreSeen', [1, 2]);
      r.set('visitedWorlds', [1, 2]);
      r.set('rivalDefeated', { 1: true });
      return [1, 2, 3].map((w) => storyBeatFor(w, r.get('storyLength')));
    });
    const told = () => page.evaluate(() => window.__game.registry.get('storyBeatsSeen'));
    const showing = async () => (await dumpOverworldDialogue()).containerTexts ?? [];
    const crossFrom1 = async () => {
      await jumpToScene('Overworld', { world: 1, regenerate: true, enterFrom: 'goal' });
      if (!(await waitOverworldActive(1))) return false;
      await standAtPassMouth();
      return pressAtPass();
    };

    if (!(await crossFrom1())) return { pass: false, detail: 'the open pass of world 1 took no press' };
    // Past the fade, which holds the screen before the panel is there.
    await until(() => !!window.__game.scene.getScene('Overworld')['dialogueContainer'], null, 8000);
    if (!(await showing()).includes(beats[0])) return { pass: false, detail: `the first crossing did not tell world 1's release: ${JSON.stringify(await showing())}` };
    if (!(await clickText(['Onward'])).clicked || !(await waitOverworldActive(2))) return { pass: false, detail: "'Onward' did not lead to world 2" };
    if (JSON.stringify(await told()) !== '[1]') return { pass: false, detail: `told once, storyBeatsSeen=${JSON.stringify(await told())}` };

    if (!(await crossFrom1())) return { pass: false, detail: 'the second crossing took no press' };
    if (!(await waitOverworldActive(2)) || (await readOverworldDialogueActive())) {
      return { pass: false, detail: `the second crossing told something again: ${JSON.stringify(await showing())}` };
    }

    // Beaten, then the Lab and a reload: the door leads straight into world 3.
    await page.evaluate(() => {
      window.__game.registry.set('rivalDefeated', { 1: true, 2: true });
      window.__game.registry.remove('mapState');
    });
    await jumpToScene('Overworld', { world: 3, regenerate: true });
    if (!(await waitOverworldActive(3))) return { pass: false, detail: 'world 3 never became active' };
    if (!(await showing()).includes(beats[1])) return { pass: false, detail: `world 3 did not open with the release still owed: ${JSON.stringify(await showing())}` };
    if (!(await clickText(['Onward'])).clicked) return { pass: false, detail: 'the owed release could not be closed' };
    const entry = await resolveOverworldDialogue(15);
    const lore = await page.evaluate(() => window.__game.registry.get('worldLoreSeen'));
    if (!entry.cleared || !lore.includes(3) || !(await told()).includes(2)) {
      return { pass: false, detail: `after the owed release: cleared=${entry.cleared} worldLoreSeen=${JSON.stringify(lore)} storyBeatsSeen=${JSON.stringify(await told())}` };
    }

    await page.evaluate(() => {
      window.__game.registry.set('rivalDefeated', { 1: true, 2: true, 3: true });
      window.__game.registry.set('storyScreensEnabled', false);
    });
    await jumpToScene('Overworld', { world: 4, regenerate: true });
    if (!(await waitOverworldActive(4))) return { pass: false, detail: 'world 4 never became active' };
    if ((await readOverworldDialogueActive()) || !(await told()).includes(3)) {
      return { pass: false, detail: `Story Screens off: open=${JSON.stringify(await showing())} storyBeatsSeen=${JSON.stringify(await told())}` };
    }
    return { pass: true, detail: 'told over the first crossing, not over the second; owed to world 3 and told there before its lore; marked with Story Screens off' };
  }

  // The second press of a double click, put on the button that has just come
  // up in the place of the first: the rival's fight does not start with half
  // the taunt unread, the lore's second page stays up, and closing a panel in
  // the Lab does not take the door. A press of its own then works. Both
  // presses are given in one go inside the page, since on a slow renderer two
  // real clicks can lie further apart than the grace.
  async function testSecondPress() {
    const twice = async (scene, first, second) => {
      await game.pressable(page);
      return page.evaluate(
        ({ scene, first, second }) => {
          const s = window.__game.scene.getScene(scene);
          const find = (label) => {
            const all = [...(s.dialogueContainer?.list ?? []), ...s.children.list];
            return all.find((o) => o.input?.enabled && typeof o.text === 'string' && (o.text.startsWith(label) || o._text.startsWith(label)));
          };
          for (const label of [first, second]) {
            const btn = find(label);
            if (!btn) return `no "${label}" to press`;
            btn.emit('pointerdown', s.input.activePointer);
          }
          return null;
        },
        { scene, first, second }
      );
    };
    const problems = [];
    await resetRegistryOnly();
    await page.evaluate(async () => {
      const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
      window.__game.registry.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
    });
    await jumpToScene('Overworld', { world: 1, regenerate: true });
    if (!(await waitOverworldActive(1))) return { pass: false, detail: 'Overworld never active' };

    let wrong = await twice('Overworld', 'Next ▶', 'Onward');
    if (wrong) problems.push(`lore: ${wrong}`);
    else if ((await page.evaluate(() => window.__game.registry.get('worldLoreSeen'))).length) problems.push('a double click closed the lore with its second page unread');
    else if (!(await clickText(['Onward'])).clicked || !(await dialogueClosed())) problems.push("the lore's 'Onward' did not take a press of its own");

    await standAtPassMouth();
    await pressAtPass();
    wrong = await twice('Overworld', 'Next ▶', 'Battle!');
    await settle();
    if (wrong) problems.push(`taunt: ${wrong}`);
    else if ((await getActiveScenes()).includes('Battle')) problems.push('a double click started the fight with half the taunt unread');
    // "Not yet" leads back to the shut pass, and the golem can be asked again.
    await game.pressable(page);
    if (!(await clickText(['Not yet'])).clicked || !(await dialogueClosed())) problems.push("the golem's 'Not yet' does not close the panel");
    else if (await page.evaluate(() => window.__game.registry.get('rivalDefeated')?.[1])) problems.push("the golem's 'Not yet' opened the pass");
    await pressAtPass();
    if (!wrong) wrong = await twice('Overworld', 'Next ▶', 'Battle!');
    await settle();
    if (wrong) problems.push(`taunt after 'Not yet': ${wrong}`);
    else if (!(await clickText(['Battle!'])).clicked || !(await waitScene('Battle'))) problems.push("'Battle!' did not take a press of its own");

    // The Lab comes up under the pointer that asked for it. It has to hold the
    // press off itself, so what the battle armed runs out first.
    await game.pressable(page);
    await page.evaluate(() => {
      const hub = window.__game.scene.getScene('Hub');
      window.__openedOnArrival = 'not pressed';
      hub.events.once('create', () => {
        const stats = hub.children.list.find((o) => o.input?.enabled && typeof o.text === 'string' && o.text.startsWith('Stats'));
        stats?.emit('pointerdown', hub.input.activePointer);
        if (stats) window.__openedOnArrival = !!hub['dialogueContainer'];
      });
    });
    await jumpToScene('Hub');
    if (!(await waitScene('Hub'))) return { pass: false, detail: 'the Lab never opened' };
    const opened = await page.evaluate(() => window.__openedOnArrival);
    if (opened !== false) problems.push(opened === true ? 'a double click into the Lab opened a station' : 'no station to press as the Lab opened');
    await game.pressable(page);
    if (!(await clickText(['Stats'])).clicked) problems.push('the Stats station took no press');
    const door = await page.evaluate(() => window.__game.scene.getScene('Hub')['doorLabel']());
    wrong = await twice('Hub', 'Close', door);
    await settle();
    if (wrong) problems.push(`Lab: ${wrong}`);
    else if (!(await getActiveScenes()).includes('Hub')) problems.push('a double click on Close left the Lab by the door');
    else if (!(await clickText([door])).clicked || !(await waitScene('Overworld'))) problems.push('the door did not take a press of its own');
    // Enter twice goes through one door: what comes up takes no second one.
    for (const [from, to] of [['Overworld', 'Hub'], ['Hub', 'Overworld']]) {
      await game.arrived(page);
      await settle(4);
      await page.evaluate(() => window.__game.scene.getScenes(true)[0].closeDialogue());
      await game.pressable(page);
      await page.evaluate((to) => {
        const s = window.__game.scene.getScene(to);
        s.events.once('create', () => s.input.keyboard.emit('keydown-ENTER'));
      }, to);
      await page.keyboard.press('Enter');
      if (!(await waitScene(to))) problems.push(`Enter did not lead from ${from} to ${to}`);
      await settle(4);
      if (await page.evaluate((to) => window.__game.scene.getScene(to)['leaving'] || !window.__game.scene.isActive(to), to)) problems.push(`a second Enter left ${to} at once`);
    }
    if (problems.length) return { pass: false, detail: problems.join(' | ') };
    return { pass: true, detail: 'the lore, the taunt, the door and Enter each ignore the second press of a double click and take the next one' };
  }

  // The map at the end of World 10, and the menu it opens. The world is
  // entered once so a bare registry seeds itself (OverworldScene.create's own
  // fallback, which would otherwise wipe a preset `rivalDefeated`), then every
  // rival is preset beaten and the world is entered again, so the scene under
  // test is created with the place behind the pass open -- the state a player
  // returns to after the finale. Opens the menu both ways (from the prompt, and from
  // a tap on the map itself), resets a rival in another world and checks
  // only that entry of `rivalDefeated` went, then resets The Adapted from its
  // own world and checks the world came back with it standing in the pass and the
  // place behind it shut.
  // The map also lies in the picture of a fight before the pass, with the same route on it,
  // well seen, and between the nodes that stand to the left and the right of it.
  async function testOverlookFight() {
    await resetRegistryOnly();
    const route = [1, 3, 2, 4, 5, 6, 8, 7, 9, 10];
    await page.evaluate((visited) => {
      window.__game.registry.set('rivalDefeated', Object.fromEntries(visited.map((world) => [world, true])));
      window.__game.registry.set('visitedWorlds', visited);
    }, route);
    await jumpToScene('Overworld', { world: 10, regenerate: true });
    if (!(await waitOverworldActive(10))) return { pass: false, detail: 'world 10: Overworld never active' };
    const entry = await resolveOverworldDialogue(15);
    if (!entry.cleared) return { pass: false, detail: `world 10: entry sequence never cleared (${entry.reason})` };
    await page.evaluate(async () => {
      const s = window.__game.scene.getScene('Overworld');
      const WorldsEnd = s['worldsEnd'].constructor;
      const { follow } = WorldsEnd.prototype;
      delete window.__fight;
      WorldsEnd.prototype.follow = function (view) {
        follow.call(this, view);
        if (this.map.scene.scene.key !== 'Battle') return;
        WorldsEnd.prototype.follow = follow;
        const { edges, texture } = this.map;
        const middle = edges[(edges.length - 1) / 2];
        const node = this.known.find((one) => one.world === 1).node;
        window.__fight = { route: texture.key.split('-').slice(-10).join(), seen: middle.alpha, up: (node.y - middle.y) / node.displayHeight };
      };
      s.playerTile = { x: s.goalTile.x, y: s.goalTile.y + 3 };
      s.camPos = { ...s.playerTile };
      s.registry.set('tutorialTipsSeen', [...s.registry.get('tutorialTipsSeen'), 'battle']);
      s.startBattle(s.wildPool()[0], 1);
    });
    if (!(await until(() => window.__fight, null, 20000))) return { pass: false, detail: 'the fight before the pass has no map in its picture' };
    const { route: walked, seen, up } = await page.evaluate(() => window.__fight);
    const said = `the map in the fight: route ${walked}, seen ${seen.toFixed(2)}, ${up.toFixed(2)} of a node over the node of World 1`;
    return { pass: walked === route.join() && seen > 0.6 && Math.abs(up) < 1, detail: said };
  }

  async function testOverlookReset() {
    await resetRegistryOnly();
    await jumpToScene('Overworld', { world: 10, regenerate: true });
    if (!(await waitOverworldActive(10))) return { pass: false, detail: 'world 10: Overworld never active' };
    const first = await resolveOverworldDialogue(15);
    if (!first.cleared) return { pass: false, detail: `world 10: entry sequence never cleared (${first.reason})` };
    await page.evaluate(() => {
      const all = {};
      for (let w = 1; w <= 10; w++) all[w] = true;
      window.__game.registry.set('rivalDefeated', all);
      window.__game.registry.set('visitedWorlds', [1, 3, 2, 4, 5, 6, 8, 7, 9, 10]);
    });
    await jumpToScene('Overworld', { world: 10, regenerate: true });
    if (!(await waitOverworldActive(10))) return { pass: false, detail: 'world 10: Overworld never active on re-entry' };
    const entry = await resolveOverworldDialogue(15);
    if (!entry.cleared) return { pass: false, detail: `world 10: re-entry sequence never cleared (${entry.reason})` };

    const at = await walkToMap();
    if (!at.prompt || !at.prompt.includes('study the map')) {
      return { pass: false, detail: `the prompt at the map read ${JSON.stringify(at.prompt)}` };
    }
    const fail = async (tag, detail) => {
      await page.screenshot({ path: `${SHOT_DIR}/fail-overlook-${tag}.png` });
      return { pass: false, detail };
    };
    const defeated = () => page.evaluate(() => ({ ...(window.__game.registry.get('rivalDefeated') || {}) }));
    const place = await placeFaults();
    if (place) return fail('place', place);

    // The second press of a double click on the finale's 'Farewell' falls on
    // the map it stood over, and leaves the player beside it.
    await pressAtPass();
    await settle();
    await game.pressable(page);
    const twice = await page.evaluate(() => {
      const s = window.__game.scene.getScene('Overworld');
      const farewell = s.dialogueContainer?.list.find((o) => o.input?.enabled && o.text === 'Farewell');
      if (!farewell) return 'the finale panel has no Farewell';
      farewell.emit('pointerdown', s.input.activePointer);
      if (s['dialogueActive']) return 'Farewell did not close the finale panel';
      s['mapZone'].emit('pointerdown', s.input.activePointer);
      return s['dialogueActive'] ? 'a double click on Farewell opened the map menu' : null;
    });
    if (twice) return fail('farewell', twice);
    await game.pressable(page);
    await settle();

    // Way in #1: the prompt.
    await pressAtPass();
    await settle();
    await game.pressable(page);
    // The second press of a double click on it changes nothing in the panel that opens.
    const study = await page.evaluate(async () => {
      const { inPressGrace } = await import('/src/ui/pressGrace.ts');
      const s = window.__game.scene.getScene('Overworld');
      const button = s.dialogueContainer?.list.find((o) => o.input?.enabled && o.text === 'On to Epoch 2');
      if (!button) return 'the finale panel did not offer "On to Epoch 2"';
      if (inPressGrace()) return 'the finale panel does not take a press yet';
      button.emit('pointerdown', s.input.activePointer);
      return inPressGrace() ? null : 'the map panel takes the second press of a double click';
    });
    if (study) return fail('finale', study);
    await settle();
    // The rivals are on a page of their own.
    if (await offers(['Reset this rival'])) return fail('first-page', 'the first page of the map offers to reset a rival');
    const rivals = await clickText(['Set a rival up again']);
    if (!rivals.clicked) return fail('rivals', `the map did not lead to its rivals. ${why(rivals)}`);
    await settle();
    const row = await clickText(['The Mean Fields']);
    if (!row.clicked) return fail('menu', `map menu did not list World 1. ${why(row)}`);
    await settle();
    const reset1 = await clickText(['Reset this rival']);
    if (!reset1.clicked) return fail('reset1', `map menu offered no reset for a beaten rival. ${why(reset1)}`);
    await settle();
    await until(() => !(window.__game.registry.get('rivalDefeated') || {})[1], null, 5000);
    const after1 = await defeated();
    if (after1[1] || !after1[2] || !after1[10]) return fail('reset1-state', `resetting World 1 left rivalDefeated=${JSON.stringify(after1)}`);
    await settle();
    const quiet = await page.evaluate(() => window.__game.scene.getScene('Overworld')['worldsEnd']['known'].filter((one) => !one.lit).map((one) => one.world).join());
    if (quiet !== '1') return fail('reset1-light', `the lights that are out round the map after World 1 was reset: ${JSON.stringify(quiet)}`);
    if (await offers(['Reset this rival'])) return fail('reset1-again', 'a rival that already stands was still offered a reset');
    // One step back to the map, where the next epoch is shut again, and one away from it.
    const back = [await clickText(['Step back'])];
    await settle();
    if (!(await offers(['See which rivals stand'])) || (await offers(['Begin Epoch']))) return fail('after-reset', 'the map with a rival set up again does not lead to the rivals that stand');
    back.push(await clickText(['Step back']));
    await dialogueClosed();
    if (!back.every((press) => press.clicked) || (await readOverworldDialogueActive())) return fail('stepback', 'the map did not close on Step back');

    // The Lab and back leads to the same tile beside the map.
    const before = await page.evaluate(() => ({ ...window.__game.scene.getScene('Overworld')['playerTile'] }));
    await page.evaluate(() => window.__game.scene.getScene('Overworld')['returnToHub']());
    if (!(await waitScene('Hub'))) return fail('lab', 'the Lab never opened from beside the map');
    await game.arrived(page);
    await settle(6);
    await page.evaluate(() => window.__game.scene.getScene('Hub').closeDialogue());
    await game.pressable(page);
    await page.keyboard.press('Enter');
    if (!(await waitOverworldActive(10))) return fail('lab-back', 'World 10 did not come back from the Lab');
    await game.arrived(page);
    await settle(6);
    const now = await page.evaluate(() => {
      const s = window.__game.scene.getScene('Overworld');
      return { ...s['playerTile'], open: s['walkable'][s['playerTile'].y][s['playerTile'].x], prompt: s['gatePrompt'].visible };
    });
    if (now.x !== before.x || now.y !== before.y || !now.open || !now.prompt) return fail('lab-tile', `left the map at ${JSON.stringify(before)} for the Lab and came back at ${JSON.stringify(now)}`);

    // Way in #2: the map itself, live only beside it.
    await game.pressable(page);
    const tap = await page.evaluate(() => {
      const s = window.__game.scene.getScene('Overworld');
      s['updateMapZone']();
      const zone = s['mapZone'];
      const live = !!zone && zone.input.enabled && zone.input.hitArea.points.length >= 3;
      const pts = live ? zone.input.hitArea.points : [];
      const mean = (k) => pts.reduce((sum, p) => sum + p[k], 0) / pts.length;
      return { live, x: zone ? zone.x + mean('x') : 0, y: zone ? zone.y + mean('y') : 0 };
    });
    if (tap.live) await page.mouse.click(tap.x, tap.y);
    tap.open = await until(() => window.__game.scene.getScene('Overworld')['dialogueActive'], null, 3000);
    if (!tap.live || !tap.open) return fail('tap', `tapping the map did not open the panel (${JSON.stringify(tap)})`);
    await settle();
    const again = await clickText(['Study the map']);
    if (!again.clicked) return fail('tap-study', `the panel of a tap on the map did not offer 'Study the map'. ${why(again)}`);
    await settle();
    const standing = await clickText(['See which rivals stand']);
    if (!standing.clicked) return fail('tap-rivals', `the map did not lead to the rivals that stand. ${why(standing)}`);
    await settle();

    // Resetting The Adapted from its own world re-enters the world with it
    // standing. Matched on a prefix, since the list column trims a long world
    // name to fit; its row is on a later page at the largest text-size preset.
    const MIRROR_ROW = 'The Devour';
    const mirror = await clickListed(MIRROR_ROW);
    if (!mirror.clicked) return fail('w10-row', `map menu did not list World 10. ${why(mirror)}`);
    await settle();
    await watchForBall();
    const reset10 = await clickText(['Reset this rival']);
    if (!reset10.clicked) return fail('reset10', `no reset offered for The Adapted. ${why(reset10)}`);
    await until(() => window.__game.scene.isActive('Overworld') && window.__game.scene.getScene('Overworld')['bossSprites'].length === 1, null, 15000);
    if (!(await waitOverworldActive(10))) return fail('reenter', 'world 10 did not come back after resetting The Adapted');
    const ball = await ballWatched();
    if (!ball.near || ball.balls) return fail('reset10-ball', `the ball of The Adapted came back before its world did: ${JSON.stringify(ball)}`);
    const reentry = await resolveOverworldDialogue(15);
    if (!reentry.cleared) return fail('reenter-dialogue', `world 10 re-entry got stuck (${reentry.reason})`);
    const end = await page.evaluate(() => {
      const s = window.__game.scene.getScene('Overworld');
      s['updateGatePrompt']();
      return {
        defeated: { ...(window.__game.registry.get('rivalDefeated') || {}) },
        boss: s['bossSprites'].length,
        prompt: s['gatePrompt'].visible ? s['gatePrompt'].text : null,
        zone: !!s['mapZone'],
        behind: s['walkable'].slice(0, s['goalTile'].y).flat().filter(Boolean).length,
        player: s['playerTile'],
        goal: s['goalTile'],
      };
    });
    if (end.defeated[10] || end.boss !== 1 || !end.prompt || !end.prompt.includes('challenge') || end.zone || end.behind) {
      return fail('w10-state', `after resetting The Adapted: ${JSON.stringify(end)}`);
    }
    return {
      pass: true,
      detail: `finale -> the map -> its rivals -> reset World 1 (rivalDefeated[1] cleared, others kept, its light out); the Lab and back to the same tile; a tap on the map does the same as the prompt; resetting The Adapted re-entered world 10 with it standing and the place behind it shut ("${end.prompt}")`,
    };
  }

  // What is read at the map stands over it and never on it, at every text size and text length,
  // and its one large button is the way on: the next epoch where it can be begun, and under it
  // what begins anew and what is kept. Two quick presses begin nothing.
  // A topic of several paragraphs is cut into pages between them or between sentences, and
  // what stands on a page is a piece of the text as it is written, with its empty lines.
  async function testTopicKeepsParagraphs() {
    await resetRegistryOnly();
    await jumpToScene('Hub', {});
    if (!(await waitScene('Hub', 12000))) return { pass: false, detail: 'the Lab never opened' };
    const walk = await page.evaluate(async () => {
      const { showTutorialTopics } = await import('/src/scenes/panels/hubStations.ts');
      const { visibleTutorialPages } = await import('/src/data/tutorial.ts');
      const { tr } = await import('/src/i18n/index.ts');
      const { registry, scene } = window.__game;
      const hub = scene.getScene('Hub');
      const flat = (list) => list.flatMap((o) => [o, ...(o.list ? flat(o.list) : [])]);
      const problems = [];
      let pages = 0;
      for (const superposition of [false, true])
        for (const size of [1, 1.5, 2]) {
          registry.set('superpositionMode', superposition);
          registry.set('fontScale', size);
          const topics = visibleTutorialPages(registry);
          for (const [i, { body, title }] of topics.entries()) {
            const whole = tr(body);
            if (!whole.includes('\n\n')) continue;
            hub.closeDialogue();
            hub.tutorialSelectedIndex = i;
            hub.tutorialPage = 0;
            showTutorialTopics(hub);
            // The lines that are drawn, since a Text gives its source back. An empty one leaves two spaces.
            const read = flat(hub.dialogueContainer.list).filter((o) => o.getWrappedText && !o.input).map((o) => o.getWrappedText().map((line) => line.trim()).join(' ')).sort((a, b) => b.length - a.length)[0];
            pages++;
            if (!whole.replaceAll('\n\n', '  ').startsWith(read)) problems.push(`${title}${superposition ? ' in Superposition Mode' : ''} at ${size} ends its first page with "${read.slice(-60)}" and is not its own text`);
          }
        }
      hub.closeDialogue();
      return { problems, pages };
    });
    return { pass: walk.pages > 0 && !walk.problems.length, detail: walk.problems.join('; ') || `${walk.pages} topics of several paragraphs keep their empty lines` };
  }

  async function testOverlookInView() {
    await resetRegistryOnly();
    await page.evaluate(() => {
      const r = window.__game.registry;
      r.set('rivalDefeated', Object.fromEntries([...Array(10)].map((_, i) => [i + 1, true])));
      r.set('visitedWorlds', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    });
    await jumpToScene('Overworld', { world: 10, regenerate: true });
    if (!(await waitOverworldActive(10))) return { pass: false, detail: 'world 10: Overworld never active' };
    const entry = await resolveOverworldDialogue(15);
    if (!entry.cleared) return { pass: false, detail: `world 10: entry sequence never cleared (${entry.reason})` };
    await walkToMap();
    const phone = await page.evaluate(() => navigator.maxTouchPoints > 0);
    // The share of the map that the panel hides, its large buttons and its words.
    const look = () =>
      page.evaluate(async () => {
        const { PLATE_PRIMARY } = await import('/src/ui/theme.ts');
        const s = window.__game.scene.getScene('Overworld');
        const { list } = s.dialogueContainer;
        const panel = list[0].getBounds();
        const [a, b, c, d] = s['worldsEnd'].corners();
        let [all, hidden] = [0, 0];
        for (let i = 0; i < 40; i++)
          for (let k = 0; k < 40; k++) {
            const [down, along] = [(i + 0.5) / 40, (k + 0.5) / 40];
            const y = a.y + down * (d.y - a.y);
            const from = a.x + down * (d.x - a.x);
            const x = from + along * (b.x + down * (c.x - b.x) - from);
            if (x < 0 || x > 854 || y < 0 || y > 480) continue;
            all++;
            if (panel.contains(x, y)) hidden++;
          }
        const over = list.filter((o) => o.text && (o.getBounds().bottom > panel.bottom || o.getBounds().top < panel.top)).map((o) => o.text.slice(0, 20));
        return { hidden: hidden / all, large: list.filter((o) => o.style?.backgroundColor === PLATE_PRIMARY).map((o) => o.text).join(), words: list.filter((o) => o.text && !o.input).map((o) => o.text).join(' '), over };
      });
    const STATES = [
      { name: 'all ten fallen', epoch: 1, large: ['On to Epoch 2', 'Begin Epoch 2'], says: ['every pass shut', 'You keep everything you have'] },
      { name: 'one standing', epoch: 1, standing: 4, large: ['Study the map', 'See which rivals stand'], says: ['9 of 10 rivals'] },
      { name: 'the next epoch open', epoch: 1, unlocked: 2, large: ['On to Epoch 2', 'Go to Epoch 2'], says: ['10 of 10 rivals', 'Epoch 2 is open', 'as you left it'] },
      { name: 'the next epoch open and one standing', epoch: 1, unlocked: 3, standing: 4, large: ['On to Epoch 2', 'Go to Epoch 2'], says: ['9 of 10 rivals', 'Epoch 2 is open'] },
      { name: 'Epoch 3 open', epoch: 2, unlocked: 3, large: ['On to Epoch 3', 'Go to Epoch 3'], says: ['Epoch 3 is open'] },
      { name: 'Epoch 2 cleared', epoch: 2, large: ['On to Epoch 3', 'Begin Epoch 3'], says: ['every pass shut', 'You keep everything you have'] },
      { name: 'Epoch 3 cleared', epoch: 3, large: ['Study the map', 'Step back'], says: ['The last epoch'] },
    ];
    const problems = [];
    let pages = 0;
    for (const size of phone ? [2] : [1, 1.5, 2])
      for (const length of ['brief', 'detailed'])
        for (const { name, epoch, standing, unlocked = epoch, large, says } of STATES) {
          const where = `${name}, ${length} at ${size}`;
          await page.evaluate(
            ({ size, length, epoch, standing, unlocked }) => {
              const r = window.__game.registry;
              const ten = Object.fromEntries([...Array(10)].map((_, i) => [i + 1, true]));
              if (standing) delete ten[standing];
              for (const [key, value] of Object.entries({ fontScale: size, storyLength: length, epoch, epochUnlocked: unlocked, clearedEpoch: 0, rivalDefeated: ten })) r.set(key, value);
              window.__game.scene.getScene('Overworld')['confirmGate']();
            },
            { size, length, epoch, standing, unlocked }
          );
          const see = async (what, button) => {
            await settle(2);
            const now = await look();
            pages++;
            if (now.hidden > 0) problems.push(`${where}, ${what}: the panel hides ${(100 * now.hidden).toFixed(0)}% of the map`);
            if (now.large !== button) problems.push(`${where}, ${what}: the large button reads "${now.large}" and not "${button}"`);
            if (now.over.length) problems.push(`${where}, ${what}: ${JSON.stringify(now.over)} outside the panel`);
            if (phone) problems.push(...(await phoneFaults(`${where}, ${what}`)));
            return now;
          };
          for (let i = 0; i < 5 && (await offers(['Next ▶'])); i++) {
            await see(`page ${i + 1}`, 'Next ▶');
            await clickText(['Next ▶']);
          }
          await see('the ending', large[0]);
          await game.pressable(page);
          // The second press of a double click falls on the large button of the page that comes up.
          const twice = await page.evaluate(
            ([first, second]) => {
              const s = window.__game.scene.getScene('Overworld');
              const press = (label) => s.dialogueContainer?.list.find((o) => o.input?.enabled && o.text === label)?.emit('pointerdown', s.input.activePointer);
              press(first);
              const panel = s.dialogueContainer;
              press(second);
              return { stays: !!panel && s.dialogueContainer === panel && panel.active, epoch: window.__game.registry.get('epoch') };
            },
            large
          );
          if (!twice.stays || twice.epoch !== epoch) {
            problems.push(`${where}: two quick presses on "${large[0]}" took "${large[1]}" too`);
            return { pass: false, detail: problems.join(' | ') };
          }
          const second = await see('the map', large[1]);
          for (const words of says) if (!second.words.includes(words)) problems.push(`${where}: the map does not say "${words}"`);
          await game.pressable(page);
          await page.evaluate(() => window.__game.scene.getScene('Overworld').closeDialogue());
          await game.pressable(page);
        }
    return { pass: !problems.length, detail: problems.slice(0, 6).join(' | ') || `${pages} panels at the map hide none of it, each with one large button, and no double press goes on` };
  }

  // The first page of the same panel (data/balance.ts's Epoch, data/epochs.ts).
  // With one rival still standing it offers no epoch; with all ten
  // fallen its large button begins the next one, which starts untouched in World
  // 1 -- no rival fallen, no other world reached -- while the epoch left
  // behind keeps its own progress. Bloch's panel then shows one tab per
  // unlocked epoch, and travelling to a world of the earlier one moves the
  // save back onto it as it was left, where the map no longer offers
  // an epoch already begun. Last, with all ten fallen in the later epoch,
  // the panel at the map reads the after-story in place of the ending, and its
  // chapter stays at the Story station when a rival is stood up again.
  async function testBeginEpoch() {
    await resetRegistryOnly();
    await jumpToScene('Overworld', { world: 10, regenerate: true });
    if (!(await waitOverworldActive(10))) return { pass: false, detail: 'world 10: Overworld never active' };
    const first = await resolveOverworldDialogue(15);
    if (!first.cleared) return { pass: false, detail: `world 10: entry sequence never cleared (${first.reason})` };
    const fail = async (tag, detail) => {
      await page.screenshot({ path: `${SHOT_DIR}/fail-epoch-${tag}.png` });
      return { pass: false, detail };
    };
    const epochState = () =>
      page.evaluate(() => {
        const r = window.__game.registry;
        const stash = r.get('epochProgress') || {};
        return {
          epoch: r.get('epoch'),
          unlocked: r.get('epochUnlocked'),
          defeated: Object.keys(r.get('rivalDefeated') || {}).length,
          visited: [...(r.get('visitedWorlds') || [])].sort((x, y) => x - y),
          stash: Object.fromEntries(
            Object.entries(stash).map(([e, p]) => [e, { defeated: Object.keys(p.rivalDefeated || {}).length, visited: (p.visitedWorlds || []).length }])
          ),
        };
      });
    // Enters World 10 at its map with the given rivals fallen in the given
    // epoch, and opens the first page of the map.
    const openEpochPage = async (epoch, standing, seed = true) => {
      if (seed) {
        await page.evaluate(
          ({ epoch, standing }) => {
            const all = {};
            for (let w = 1; w <= 10; w++) if (!standing.includes(w)) all[w] = true;
            window.__game.registry.set('rivalDefeated', all);
            window.__game.registry.set('epoch', epoch);
            window.__game.registry.set('visitedWorlds', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
          },
          { epoch, standing }
        );
        await jumpToScene('Overworld', { world: 10, regenerate: true });
        if (!(await waitOverworldActive(10))) return 'Overworld never active on re-entry';
        const entry = await resolveOverworldDialogue(15);
        if (!entry.cleared) return `re-entry sequence never cleared (${entry.reason})`;
      }
      await walkToMap();
      await pressAtPass();
      const study = await clickText(['On to Epoch', 'Study the map']);
      if (!study.clicked) return `the panel at the map did not lead to the map. ${why(study)}`;
      await settle();
      const title = ((await dumpOverworldDialogue()).containerTexts || [])[0];
      return title === `Epoch ${epoch} of 3` ? null : `the map of Epoch ${epoch} reads ${JSON.stringify(title)}`;
    };

    const held = await openEpochPage(1, [4]);
    if (held) return fail('held', held);
    if (await offers(['Begin Epoch'])) return fail('early', 'the next epoch was offered with a rival still standing');

    const open = await openEpochPage(1, []);
    if (open) return fail('open', open);
    const begin = await clickText(['Begin Epoch 2']);
    if (!begin.clicked) return fail('begin', `no 'Begin Epoch 2' with all ten fallen. ${why(begin)}`);
    if (!(await waitOverworldActive(1))) return fail('reenter', 'World 1 did not open after beginning Epoch 2');
    const reentry = await resolveOverworldDialogue(15);
    if (!reentry.cleared) return fail('reenter-dialogue', `World 1 entry got stuck (${reentry.reason})`);
    const begun = await epochState();
    if (
      begun.epoch !== 2 ||
      begun.unlocked !== 2 ||
      begun.defeated !== 0 ||
      JSON.stringify(begun.visited) !== '[1]' ||
      !begun.stash[1] ||
      begun.stash[1].defeated !== 10 ||
      begun.stash[1].visited !== 10
    ) {
      return fail('begun-state', `after beginning Epoch 2: ${JSON.stringify(begun)}`);
    }

    // Bloch, from World 2 of the new epoch: a tab per unlocked epoch, and a
    // world of Epoch 1 as a destination.
    await page.evaluate(() => window.__game.registry.set('qumatessence', 1000));
    await jumpToScene('Overworld', { world: 2, regenerate: true });
    if (!(await waitOverworldActive(2))) return fail('bloch-world', 'World 2 never active');
    const w2 = await resolveOverworldDialogue(15);
    if (!w2.cleared) return fail('bloch-entry', `World 2 entry got stuck (${w2.reason})`);
    await page.evaluate(() => {
      const s = window.__game.scene.getScene('Overworld');
      const mid = s['midTile'];
      s['playerTile'] = { x: mid.x, y: mid.y };
      s['maybeReachMiddle'](mid.x, mid.y);
    });
    await settle();
    for (let i = 0; i < 3 && (await offers(['Got it'])); i++) await clickText(['Got it']);
    // World 10 would be on the last page of the table.
    let listed = await offers(['The Devour']);
    for (let i = 0; i < 6 && !listed && (await clickText(['▶'], { wait: 300 })).clicked; i++) listed = await offers(['The Devour']);
    if (listed) return fail('bloch-fresh', 'Epoch 2 listed World 10 as reached before it was walked to');
    const tab = await clickText(['1']);
    if (tab.clicked !== '1') return fail('bloch-tab', `Bloch's panel offered no Epoch 1 tab. ${why(tab)}`);
    await settle();
    // The tabs take a row from the table, so World 10 can be two pages on.
    const MIRROR_ROW = 'The Devour';
    const mirror = await clickListed(MIRROR_ROW);
    if (!mirror.clicked) return fail('bloch-row', `Epoch 1's table did not list World 10. ${why(mirror)}`);
    await settle();
    const travel = await clickText(['Travel to']);
    if (!travel.clicked) return fail('bloch-travel', `no Travel button for World 10 of Epoch 1. ${why(travel)}`);
    if (!(await waitOverworldActive(10))) return fail('bloch-arrive', 'World 10 did not open after travelling to Epoch 1');
    const arrived = await resolveOverworldDialogue(15);
    if (!arrived.cleared) return fail('bloch-arrive-dialogue', `World 10 entry got stuck (${arrived.reason})`);
    const back = await epochState();
    if (back.epoch !== 1 || back.unlocked !== 2 || back.defeated !== 10 || back.visited.length !== 10 || !back.stash[2] || back.stash[2].defeated !== 0 || back.stash[2].visited !== 2) {
      return fail('back-state', `after travelling back to Epoch 1: ${JSON.stringify(back)}`);
    }
    const again = await openEpochPage(1, [], false);
    if (again) return fail('again', again);
    if (await offers(['Begin Epoch'])) return fail('rebegin', 'the map offered to begin an epoch that is already begun');

    // The map goes to that epoch too, with a rival standing in this one. Epoch 2 is found as it
    // was left, and it costs nothing, and World 1 stays unpaid at Bloch.
    const purse = () =>
      page.evaluate(() => {
        const r = window.__game.registry;
        const saved = JSON.parse(localStorage.getItem('qm-rpg-save-story-v1') ?? '{}');
        return { tokens: r.get('qumatessence'), paid: r.get('blochUnlockedWorlds'), saved: [saved.epoch, saved.qumatessence] };
      });
    await page.evaluate(() => {
      const r = window.__game.registry;
      const stash = r.get('epochProgress');
      r.set('epochProgress', { ...stash, 2: { ...stash[2], rivalDefeated: { 1: true } } });
      r.set('rivalDefeated', { ...r.get('rivalDefeated'), 4: false });
      r.set('blochUnlockedWorlds', [10]);
      window.__game.scene.getScene('Overworld').closeDialogue();
    });
    await dialogueClosed();
    const standing = await openEpochPage(1, [], false);
    if (standing) return fail('go-open', standing);
    if (!(await offers(['Set a rival up again']))) return fail('go-rivals', 'the map with the next epoch open does not lead to its rivals');
    const before = await purse();
    const go = await clickText(['Go to Epoch 2']);
    if (!go.clicked) return fail('go', `the map did not lead to the open Epoch 2. ${why(go)}`);
    if (!(await waitOverworldActive(1))) return fail('go-arrive', 'World 1 did not open after going to Epoch 2');
    const gone = { ...(await epochState()), ...(await purse()) };
    if (
      gone.epoch !== 2 ||
      gone.unlocked !== 2 ||
      gone.defeated !== 1 ||
      JSON.stringify(gone.visited) !== '[1,2]' ||
      gone.stash[1]?.visited !== 10 ||
      gone.stash[2] ||
      gone.tokens !== before.tokens ||
      JSON.stringify(gone.paid) !== '[10]' ||
      JSON.stringify(gone.saved) !== JSON.stringify([2, before.tokens])
    )
      return fail('go-state', `after going to Epoch 2 with ${before.tokens} qumatessence: ${JSON.stringify(gone)}`);
    const atFirst = await resolveOverworldDialogue(15);
    if (!atFirst.cleared) return fail('go-dialogue', `World 1 entry got stuck (${atFirst.reason})`);

    // All ten fallen again, in Epoch 2: the map reads the after-story.
    const cleared = await openEpochPage(2, []);
    if (cleared) return fail('cleared', cleared);
    const next = await clickText(['Step back']);
    await dialogueClosed();
    if (!next.clicked) return fail('stepback', 'map menu did not close on Step back');
    await pressAtPass();
    const read = await dumpOverworldDialogue();
    const title = (read.containerTexts || [])[0];
    if (title !== 'The Decoherence has stopped.') return fail('after-story', `the map at a cleared Epoch 2 read ${JSON.stringify(title)}`);
    const bye = await clickText(['Farewell']);
    await dialogueClosed();
    if (!bye.clicked || (await readOverworldDialogueActive())) return fail('farewell', 'the after-story panel did not close on Farewell');
    await pressAtPass();
    for (const label of ['On to Epoch 3', 'Set a rival up again', 'The Mean Fields', 'Reset this rival', 'Step back']) {
      const press = await clickText([label]);
      if (!press.clicked) return fail('reset', `no '${label}' at the map of Epoch 2. ${why(press)}`);
      await settle();
    }
    // Read from the save, as after a reload.
    const chapter = await page.evaluate(async () => {
      const { loadSave } = await import('/src/data/save.ts');
      const { storyLogIndex } = await import('/src/data/storyLog.ts');
      const save = loadSave(false);
      const rows = storyLogIndex({ get: (key) => save[key] });
      return { standing: !save.rivalDefeated[1], unlocked: save.epochUnlocked, after: [2, 3].map((epoch) => rows.find((row) => row.entry.listLabel === `After Epoch ${epoch}`).reached) };
    });
    if (!chapter.standing || chapter.unlocked !== 2 || chapter.after.join() !== 'true,false') return fail('chapter', `the chapters after a rival is stood up again: ${JSON.stringify(chapter)}`);
    await clickText(['Step back']);
    await dialogueClosed();
    await pressAtPass();
    const still = ((await dumpOverworldDialogue()).containerTexts || [])[0];
    if (still !== title) return fail('after-story-kept', `with a rival stood up again the map at Epoch 2 read ${JSON.stringify(still)}`);
    // An epoch that only the mode opens was not cleared.
    const opened = await page.evaluate(async () => {
      const { wasEpochCleared } = await import('/src/data/epochs.ts');
      const mode = { superpositionMode: true, epoch: 2, epochUnlocked: 2, rivalDefeated: { 10: true } };
      return wasEpochCleared({ get: (key) => mode[key] }, 2);
    });
    if (opened) return fail('after-story-mode', 'Superposition Mode counts an epoch as cleared with nine rivals standing');
    return {
      pass: true,
      detail: `no epoch offered with World 4's rival standing; Begin Epoch 2 -> World 1, epoch=2, no rival fallen, visited=[1], Epoch 1 kept (10 fallen); Bloch's Epoch 1 tab -> World 10 -> epoch=1 as left, Epoch 2 kept; the map offers no re-begin and goes to Epoch 2 as it was left, for nothing, with a rival standing; cleared Epoch 2 reads "${title}" and keeps it, at the map and as a chapter, with a rival stood up again`,
    };
  }

  // At least one rival fight actually fought to a real WON outcome (every
  // other rival-gate test either loses honestly or pre-sets rivalDefeated
  // rather than winning it) -- boosts the player's own defense stat well
  // past MAX_STAT (data/balance.ts's resolveHitDamage/lifetimeFactor divides
  // incoming damage by at most 10x, never down to zero, however high
  // Correlation goes) and gives it a massive HP buffer on top, so the outcome is
  // deterministic from that buffer alone rather than hoping variance/crit
  // rolls happen to favor a level-1 player against a full rival.
  async function testRivalGateActualWin(world) {
    await resetRegistryOnly();
    await jumpToScene('Overworld', { world, regenerate: true });
    if (!(await waitOverworldActive(world))) return { pass: false, detail: `world ${world}: Overworld never active` };
    const entry = await resolveOverworldDialogue(15);
    if (!entry.cleared) {
      return { pass: false, detail: `world ${world}: entry sequence never cleared (${entry.reason})` };
    }
    await page.evaluate(() => {
      window.__game.registry.set('playerHp', 999999);
      window.__game.registry.set('playerStats', { quantumness: 30, velocity: 30, correlation: 99999 });
    });

    const at = await standAtPassMouth();
    if (at.dialogueActive) return { pass: false, detail: `world ${world}: arriving at the pass mouth opened a panel` };
    if (!at.prompt) return { pass: false, detail: `world ${world}: no prompt at the pass mouth` };
    await pressAtPass();

    const clicks = [];
    let reachedBattle = false;
    for (let i = 0; i < 8; i++) {
      if ((await getActiveScenes()).includes('Battle')) {
        reachedBattle = true;
        break;
      }
      const r = await clickText(['Next ▶', 'Battle!', 'Step closer', 'Got it']);
      if (!r.clicked) return { pass: false, detail: `world ${world}: stuck before Battle. clicks=${JSON.stringify(clicks)}` };
      clicks.push(r.clicked);
      await settle();
    }
    if (!reachedBattle) return { pass: false, detail: `world ${world}: never reached Battle. clicks=${JSON.stringify(clicks)}` };

    const result = await resolveBattleLoop(`actualwin-w${world}`);
    if (result.outcome !== 'WON') {
      await page.screenshot({ path: `${SHOT_DIR}/fail-rivalgate-actualwin-w${world}.png` });
      return { pass: false, detail: `world ${world}: boosted player still did not WIN (got ${result.outcome} after ${result.rounds} rounds) -- possible real battle-balance/logic issue, not just harness randomness` };
    }
    await dismissBattleSummary();
    const scenesAfter = await getActiveScenes();
    if (!scenesAfter.includes('Overworld') || scenesAfter.includes('Battle')) {
      await page.screenshot({ path: `${SHOT_DIR}/fail-rivalgate-actualwin-w${world}-after.png` });
      return { pass: false, detail: `world ${world}: did not return cleanly to Overworld after an actual WON rival battle. scenes=${JSON.stringify(scenesAfter)}` };
    }
    const rivalDefeated = await page.evaluate((w) => !!(window.__game.registry.get('rivalDefeated') || {})[w], world);
    if (!rivalDefeated) {
      return { pass: false, detail: `world ${world}: battle resolved WON but registry rivalDefeated[${world}] was not set` };
    }
    return { pass: true, detail: `world ${world}: actually WON in ${result.rounds} rounds, rivalDefeated correctly recorded, clean return to Overworld` };
  }

  // =====================================================================
  // Test 4d: World 10's Adapted actually transmuting, once per move class
  // =====================================================================
  // The Adapted is the only opponent that rebuilds its own sprite and
  // nameplate mid-fight: every player Attack/Analytic/Ultimate move that
  // resolves against a living one triggers BattleScene.transmuteAdapted.
  // That swap runs from inside a tween's onComplete -- inside Phaser's own
  // game step -- so anything it throws kills the requestAnimationFrame loop
  // outright and the canvas freezes on its last frame, rather than merely
  // stalling a turn. `game.loop.frame` is what tells those two apart, and a
  // frozen loop is what this test is really watching for; runTest's own
  // pageerror capture covers the throw itself.
  //
  // Test 4's World 10 loss path never reaches a single transmute -- the
  // fresh-save player dies to that rival before any of its own hits resolve
  // -- so this drives the fight directly and keeps both sides alive, which
  // is the only way a player hit lands on a *living* Adapted repeatedly.
  // Ultimates are worth their own case because that branch defers
  // checkEndOrContinue (and so the transmute) to the summon animation's
  // completion instead of running it inline.
  const ADAPTED_WILD = { name: 'The Adapted', type: 'metal', color: 0x9b7bd4, variant: 'shard', moves: ['tunnelStrike'] };
  const SWAPS_PER_MOVE = 3;

  // Budget in real milliseconds for an in-game turn to finish. Generous
  // because a turn's length here is set by the renderer, not by the game's own
  // constants: an Ultimate's summon sequence is seconds of game time and the
  // clock advances at most `deltaSmoothingMax` per frame at 2-6fps (see
  // dismissBattleSummary). It is a runaway guard, not an assertion about
  // pacing.
  const TURN_FREE_BUDGET_MS = 90000;
  async function waitTurnFree(ms) {
    for (let i = 0; i < Math.ceil(ms / 100); i++) {
      const st = await page.evaluate(() => {
        const s = window.__game.scene.getScene('Battle');
        // The talk before a last fight has a test of its own. And nobody has the turn while a motif lies over the fight.
        s?.['endMeeting']?.();
        return s && window.__game.scene.isActive('Battle') ? { lock: s['turnLock'] || !s.input.enabled } : null;
      });
      if (!st) return 'scene-gone';
      if (!st.lock) return 'free';
      await sleep(100);
    }
    return 'stuck';
  }

  async function testAdaptedTransmute(moveId) {
    await resetRegistryOnly();
    await jumpToScene('Battle', { wild: ADAPTED_WILD, world: 10, attackMultiplier: 1, isRival: true });

    if (!(await waitScene('Battle'))) return { pass: false, detail: `${moveId}: Battle scene never became active` };

    const names = [];
    for (let swap = 1; swap <= SWAPS_PER_MOVE; swap++) {
      const free = await waitTurnFree(TURN_FREE_BUDGET_MS);
      if (free !== 'free') return { pass: false, detail: `${moveId}: swap ${swap}: turn never freed up (${free}) -- forms so far ${JSON.stringify(names)}` };

      // Top both sides right up so neither can win before the next transmute.
      // A dead Adapted ends the fight through endBattle (an Ultimate's power
      // alone exceeds that rival's own max HP, so its *max* has to be raised
      // too, not just its current HP -- otherwise the Ultimate branch is never
      // exercised, it just one-shots the boss). A dead player ends the fight
      // before their own hit ever resolves, which is precisely why the
      // rival-gate loss path never reaches this code: a World 10 player's own
      // max HP is far below what that rival hits for.
      //
      // The previous form is stashed on `window` for an identity comparison
      // below: transmuteAdapted picks its new compound at random with no
      // exclusion of the current one, so it can legally reshape into what it
      // already is and produce an identical name. It always installs a *fresh*
      // object though, so object identity detects the swap where a name
      // comparison would intermittently miss it.
      await page.evaluate(() => {
        const s = window.__game.scene.getScene('Battle');
        s['playerMaxHp'] = 99999;
        s['playerHp'] = 99999;
        s['opponentMaxHp'] = 99999;
        s['opponentHp'] = 99999;
        s['updateBars']();
        window.__afPrev = s['adaptedForm'];
        // The golem of the next form is painted from the cast on, before the hit has landed.
        window.__afPaint = null;
        s['paintFormAhead'] = function (form) {
          window.__afPaint ??= { color: form.color, landed: s['opponentHp'] < 99999 };
          delete s['paintFormAhead'];
          s['paintFormAhead'](form);
        };
      });

      await page.evaluate((m) => window.__game.scene.getScene('Battle')['playerAttack'](m), moveId);

      // Poll rather than sleep a fixed beat: the transmute follows the move's
      // own animation, and an Ultimate's summon sequence is seconds of game
      // time -- which, at the 2-6fps this headless renderer manages against a
      // clock Phaser advances by at most `deltaSmoothingMax` per frame, is the
      // better part of a real minute (see dismissBattleSummary). The budget is
      // sized for that worst case; a healthy swap still breaks out as soon as
      // it lands.
      //
      // A stopped render loop -- what a throw inside the swap produces, since
      // it runs in a tween callback inside Phaser's own game step -- shows up
      // as a frame counter that never moves. It takes STALL_POLLS_FROZEN
      // consecutive unchanged reads to call that, not one: a single frame
      // lasts longer than one poll whenever the renderer is this slow, so
      // comparing adjacent polls would report a merely slow canvas as a dead
      // one.
      const SWAP_POLLS = 200;
      const STALL_POLLS_FROZEN = 12;
      let swapped = null;
      let prevFrame = -1;
      let stalledPolls = 0;
      for (let i = 0; i < SWAP_POLLS; i++) {
        await sleep(300);
        const st = await page.evaluate(() => {
          const g = window.__game;
          const s = g.scene.getScene('Battle');
          return {
            frame: g.loop.frame,
            active: g.scene.isActive('Battle'),
            changed: s ? s['adaptedForm'] !== window.__afPrev : false,
            // Its name stays "The Adapted" through every form, so the type is
            // what tells one swap's result from the next.
            name: s && s['adaptedForm'] ? s['adaptedForm'].type : null,
            plate: !!(s && s['opponentPlate']),
            paint: window.__afPaint,
            color: s?.['adaptedForm']?.color,
          };
        });
        stalledPolls = i > 0 && st.frame === prevFrame ? stalledPolls + 1 : 0;
        if (stalledPolls >= STALL_POLLS_FROZEN) {
          await page.screenshot({ path: `${SHOT_DIR}/fail-adapted-${moveId}-frozen.png` });
          return {
            pass: false,
            detail: `${moveId}: swap ${swap}: render loop stopped advancing (frame stuck at ${st.frame} across ${stalledPolls} polls) -- the canvas is frozen, not merely stalled. form=${st.name}`,
          };
        }
        prevFrame = st.frame;
        if (!st.active) return { pass: false, detail: `${moveId}: swap ${swap}: battle ended before the transmute could be observed` };
        if (st.changed) { swapped = st; break; }
      }
      if (!swapped) return { pass: false, detail: `${moveId}: swap ${swap}: transmute never fired -- forms so far ${JSON.stringify(names)}` };
      if (!swapped.plate) return { pass: false, detail: `${moveId}: swap ${swap}: opponent nameplate missing after the rebuild` };
      if (swapped.paint?.landed !== false || swapped.paint.color !== swapped.color) return { pass: false, detail: `${moveId}: swap ${swap}: the golem of the next form is not painted while the attack flies, ${JSON.stringify(swapped.paint)}` };
      names.push(swapped.name);
    }

    const settled = await waitTurnFree(TURN_FREE_BUDGET_MS);
    if (settled !== 'free') return { pass: false, detail: `${moveId}: turn never freed up after the last transmute (${settled})` };

    return { pass: true, detail: `${moveId}: ${names.length} transmutes, loop kept running, forms ${JSON.stringify(names)}` };
  }

  // =====================================================================
  // Test 4e: World 10's finale, all three stages in one fight
  // =====================================================================
  // The Adapted falls into The Model of You, which falls into The Quantum
  // Adapted, which falling is the win (BattleScene.advanceFinaleStage /
  // standFinaleForm / rollQuantumForm). Driven the way testAdaptedTransmute
  // drives its fight, with an unkillable, hard-hitting player so every stage
  // ends on the boss's bar. What is asserted at each stage is the rule that
  // stage is built on, read off the scene: the Model's bar is the player's
  // own, its pool is the player's unlocked basic moves the bare form hosts
  // and nothing the impurity, the guardians' quiz moves or Kondo add; the
  // cloud's bar is the rival's, its pool is every basic move, its type
  // changes across rounds and what it throws is what a semiconductor cannot
  // host; and the player's bar is full again on each new stage. The save
  // is set up so every excluded kind is actually present to be excluded.
  async function testFinaleStages() {
    await resetRegistryOnly();
    await page.evaluate(() => {
      const r = window.__game.registry;
      // Momentum level with the rival's (one slot each per round, so the boss
      // gets to throw every round), Energy high enough to end a bar in a few
      // casts, Lifetime that cannot be dented.
      r.set('playerStats', { quantumness: 30, velocity: 5, correlation: 99999 });
      // Silicon (semiconductor: electron + phonon) with a magnetic impurity
      // doped in, a leveled move, Landau's and Skłodowska-Curie's quiz moves
      // and an active Kondo cloud -- one of each thing the Model must not copy.
      r.set('unlockedMoves', ['thermalFluctuation', 'tunnelStrike', 'magneticField', 'skyfallBeam', 'ultimateMeteor', 'spinScreening']);
      r.set('andersonDopant', 'Iron');
      r.set('moveLevels', { tunnelStrike: 3 });
      r.set('kondoActiveMove', 'spinScreening');
    });
    await jumpToScene('Battle', { wild: ADAPTED_WILD, world: 10, attackMultiplier: 1, isRival: true });
    if (!(await waitScene('Battle'))) return { pass: false, detail: 'Battle scene never became active' };

    const read = () =>
      page.evaluate(() => {
        const s = window.__game.scene.getScene('Battle');
        if (!s || !window.__game.scene.isActive('Battle')) return null;
        return {
          turnLock: s['turnLock'],
          stage: s['finaleStage'],
          pool: s['finalePool'],
          playerHp: s['playerHp'],
          playerMaxHp: s['playerMaxHp'],
          opponentHp: s['opponentHp'],
          opponentMaxHp: s['opponentMaxHp'],
          name: s['opponentView']().name,
          type: s['opponentView']().type,
          lastMove: s['lastOpponentMoveId'],
          battleOver: s['battleOver'],
          moveIds: s['currentMoveIds'],
        };
      });
    // Casts Phonon Beam whenever the lock is free, presses SPACE whenever
    // the fight is between stages, and returns as soon as `until` holds.
    const driveUntil = async (label, until) => {
      const deadline = Date.now() + BATTLE_DEADLINE_MS;
      let casts = 0;
      while (Date.now() < deadline && casts < 80) {
        const st = await read();
        if (!st) return { st: null, why: `${label}: scene gone` };
        if (until(st)) return { st };
        if (st.battleOver) return { st: null, why: `${label}: fight ended first (stage ${st.stage}, playerHp ${st.playerHp})` };
        if (st.turnLock && st.opponentHp <= 0) {
          await page.keyboard.press('Space');
        } else if (!st.turnLock) {
          await page.evaluate(() => window.__game.scene.getScene('Battle')['playerAttack']('thermalFluctuation'));
          casts += 1;
        }
        await sleep(300);
      }
      return { st: null, why: `${label}: timed out after ${casts} casts` };
    };

    // Stage 1 -> 2.
    let r = await driveUntil('to stage 2', (st) => st.stage === 2 && !st.turnLock);
    if (!r.st) return { pass: false, detail: r.why };
    let st = r.st;
    const expectedPool = ['thermalFluctuation', 'tunnelStrike'];
    const pool = [...st.pool].sort();
    if (st.name !== 'The Model of You') return { pass: false, detail: `stage 2 is named '${st.name}'` };
    if (st.type !== 'semiconductor') return { pass: false, detail: `stage 2 wears type '${st.type}', not the player's bare semiconductor` };
    if (JSON.stringify(pool) !== JSON.stringify(expectedPool)) return { pass: false, detail: `stage 2 pool ${JSON.stringify(pool)}, expected ${JSON.stringify(expectedPool)}` };
    if (st.opponentMaxHp !== st.playerMaxHp || st.opponentHp !== st.opponentMaxHp) return { pass: false, detail: `stage 2 bar ${st.opponentHp}/${st.opponentMaxHp}, player max ${st.playerMaxHp}` };
    if (st.playerHp !== st.playerMaxHp) return { pass: false, detail: `player not refilled on stage 2: ${st.playerHp}/${st.playerMaxHp}` };

    // Stage 2 -> 3.
    r = await driveUntil('to stage 3', (st) => st.stage === 3 && !st.turnLock);
    if (!r.st) return { pass: false, detail: r.why };
    st = r.st;
    if (st.name !== 'The Quantum Adapted') return { pass: false, detail: `stage 3 is named '${st.name}'` };
    if (st.pool.length < 12) return { pass: false, detail: `stage 3 pool has ${st.pool.length} moves, expected every basic move` };
    if (st.opponentMaxHp <= st.playerMaxHp || st.opponentHp !== st.opponentMaxHp) return { pass: false, detail: `stage 3 bar ${st.opponentHp}/${st.opponentMaxHp}` };
    if (st.playerHp !== st.playerMaxHp) return { pass: false, detail: `player not refilled on stage 3: ${st.playerHp}/${st.playerMaxHp}` };

    // Several rounds of stage 3 with its bar topped up so it cannot fall: its
    // type is re-sampled each round, and every move it throws is one a
    // semiconductor cannot host (neither of the two it can, Phonon Beam and
    // Electron Pulse). A round here is one player cast, the boss's own slot,
    // and the roll where the lock frees again.
    await page.evaluate(() => {
      const s = window.__game.scene.getScene('Battle');
      s['opponentMaxHp'] = 99999;
      s['opponentHp'] = 99999;
      s['updateBars']();
    });
    const types = new Set([st.type]);
    const thrown = [];
    for (let round = 0; round < 5; round++) {
      await page.evaluate(() => window.__game.scene.getScene('Battle')['playerAttack']('thermalFluctuation'));
      await sleep(300);
      const rr = await driveUntil(`stage 3 round ${round}`, (s2) => !s2.turnLock);
      if (!rr.st) return { pass: false, detail: rr.why };
      types.add(rr.st.type);
      if (rr.st.lastMove) thrown.push(rr.st.lastMove);
    }
    const hostable = new Set(['thermalFluctuation', 'tunnelStrike']);
    const bad = thrown.filter((id) => hostable.has(id));
    if (bad.length) return { pass: false, detail: `stage 3 threw hostable move(s) ${JSON.stringify(bad)} (all thrown: ${JSON.stringify(thrown)})` };
    if (thrown.length < 5) return { pass: false, detail: `stage 3 threw ${thrown.length} move(s) in five rounds: ${JSON.stringify(thrown)}` };
    if (types.size < 2) return { pass: false, detail: `stage 3 kept one type across six samples: ${[...types].join(', ')}` };

    // Stage 3 -> the win.
    await page.evaluate(() => {
      const s = window.__game.scene.getScene('Battle');
      s['opponentMaxHp'] = 5;
      s['opponentHp'] = 5;
      s['updateBars']();
    });
    r = await driveUntil('to the win', (s2) => s2.battleOver);
    if (!r.st) return { pass: false, detail: r.why };
    const defeated = await page.evaluate(() => (window.__game.registry.get('rivalDefeated') || {})[10] === true);
    if (!defeated) return { pass: false, detail: 'finale won but rivalDefeated[10] not set' };
    if (!(await dismissBattleSummary())) return { pass: false, detail: 'summary did not dismiss after the finale win' };
    return { pass: true, detail: `three stages: pool ${JSON.stringify(pool)}, stage-3 types ${[...types].join('/')}, threw ${JSON.stringify(thrown)}` };
  }

  // =====================================================================
  // Test 5: fresh-save and corrupt-save boot
  // =====================================================================
  async function bootAndReachTitle() {
    await page.reload();
    await waitScene('Title', 60000);
    return getActiveScenes();
  }

  async function testBootScenario(label, setupFn) {
    await setupFn();
    const scenes = await bootAndReachTitle();
    if (!scenes.includes('Title')) {
      await page.screenshot({ path: `${SHOT_DIR}/fail-boot-${label}.png` });
      return { pass: false, detail: `${label}: Title scene not active after boot. scenes=${JSON.stringify(scenes)}` };
    }
    // Proceed into Hub (Continue or New Game, whichever the save state offers)
    await page.keyboard.press('Space');
    const reachedHub = await waitScene('Hub');
    if (!reachedHub) {
      await page.screenshot({ path: `${SHOT_DIR}/fail-boot-${label}-hub.png` });
      return { pass: false, detail: `${label}: never reached Hub after Title -> Space` };
    }
    return { pass: true, detail: `${label}: booted to Title then Hub cleanly` };
  }

  // The first visit asks for the language before the title says a word, by
  // finger and by keys. The pick is there after a reload and in the Lab, is
  // not asked again, is not named on the title, leaves the save in English, and
  // English comes back from the Settings. What is read is what is drawn (`_text`).
  async function testLanguage() {
    const drawn = (scene, english) =>
      page.evaluate(
        ({ scene, english }) => {
          const seen = [];
          const walk = (list) => {
            for (const o of list) {
              if (o._text !== undefined && (o.text === english || o._text === english)) seen.push(o._text);
              if (o.list) walk(o.list);
            }
          };
          walk(window.__game.scene.getScene(scene).children.list);
          return seen[0] ?? null;
        },
        { scene, english }
      );
    const pick = (label) => clickText([label], { wait: 4000 });
    const finnish = (scene, english) =>
      until(
        ({ scene, english }) => {
          const has = (list) => list.some((o) => (o.text === english && o._text !== english) || (o.list && has(o.list)));
          return window.__game.scene.isActive(scene) && has(window.__game.scene.getScene(scene).children.list);
        },
        { scene, english },
        8000
      );
    const visit = async (query) => {
      await page.goto(`${GAME_URL}${query}`);
      return waitScene('Title', 60000);
    };
    const named = async () => (await drawn('Title', 'English')) ?? (await drawn('Title', 'Suomi'));
    for (const keys of [true, false]) {
      await page.evaluate(() => localStorage.clear());
      if (!(await visit('&lang=ask'))) return { pass: false, detail: 'no title' };
      await settle(6);
      if (!(await named())) return { pass: false, detail: 'a first visit is not asked for its language' };
      const early = await drawn('Title', 'New Game');
      if (early) return { pass: false, detail: `"${early}" stands on the screen that asks for the language` };
      if (keys) {
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
      } else {
        const r = await pick('Suomi');
        if (!r.clicked) return { pass: false, detail: `"Suomi" on the first screen: ${why(r)}` };
      }
      if (!(await finnish('Title', 'New Game'))) return { pass: false, detail: `the title is not in Finnish after Suomi was picked ${keys ? 'with the keys' : 'by hand'}` };
    }
    await visit('');
    if (!(await finnish('Title', 'New Game'))) return { pass: false, detail: 'the choice is gone after a reload' };
    if (await named()) return { pass: false, detail: 'the title names a language' };
    await page.keyboard.press('Space');
    if (!(await waitScene('Hub')) || !(await finnish('Hub', 'The Lab'))) return { pass: false, detail: 'the Lab is not in the language of the title' };
    if (/Pii|kumatessenssi/.test(await page.evaluate(() => JSON.stringify(localStorage)))) return { pass: false, detail: 'a translated name got into the save' };
    const back = await page.evaluate(async () => {
      const { chooseLanguage, language } = await import('/src/i18n/index.ts');
      await chooseLanguage('en');
      window.__game.scene.getScene('Hub').scene.restart({ settings: true });
      return language();
    });
    await settle(6);
    const lab = await drawn('Hub', 'The Lab');
    if (back !== 'en' || lab !== 'The Lab') return { pass: false, detail: `back in English the Lab is called "${lab}"` };

    // The file of the language is held back while the player goes on: closing the Settings
    // leaves the Lab in Finnish once it is there, and English pressed last stays.
    for (const [next, then] of [['Close', 'fi'], ['English', 'en']]) {
      await page.evaluate(() => localStorage.setItem('wqm-language', 'en'));
      let arrive;
      const held = new Promise((resolve) => (arrive = resolve));
      const hold = async (request) => {
        if (/i18n\/fi\//.test(request.url())) await held;
        await request.continue().catch(() => {});
      };
      await page.setRequestInterception(true);
      page.on('request', hold);
      try {
        await visit('');
        await page.keyboard.press('Space');
        if (!(await waitScene('Hub'))) return { pass: false, detail: 'the Lab never opened again' };
        await settle(4);
        await page.evaluate(async () => {
          const s = window.__game.scene.getScene('Hub');
          s.closeDialogue();
          s.settingsCategory = 'presentation';
          (await import('/src/scenes/panels/hubStations.ts')).showSettingsPanel(s);
        });
        for (const label of ['Suomi', next]) {
          const r = await pick(label);
          if (!r.clicked) return { pass: false, detail: `"${label}" in the Settings: ${why(r)}` };
        }
        arrive();
        await page.evaluate(() => import('/src/i18n/fi/index.ts').then(() => {}));
        await settle(8);
      } finally {
        arrive();
        page.off('request', hold);
        await page.setRequestInterception(false);
      }
      const now = await page.evaluate(async () => ({
        id: (await import('/src/i18n/index.ts')).language(),
        kept: localStorage.getItem('wqm-language'),
        panel: !!window.__game.scene.getScene('Hub').dialogueContainer,
      }));
      const room = await drawn('Hub', 'The Lab');
      if (now.id !== then || now.kept !== then || (room === 'The Lab') !== (then === 'en') || now.panel !== (next === 'English')) return { pass: false, detail: `Suomi and then ${next} before its file is there: the Lab is called "${room}", ${JSON.stringify(now)}` };
    }
    await page.evaluate(() => localStorage.setItem('wqm-language', 'en'));
    return { pass: true, detail: 'asked once, by keys and by hand; Suomi after a reload and in the Lab; the save in English; English again; the last press counts while a file is on its way' };
  }

  // Writes a current-shape save carrying real progress, mangles it the way an
  // update would, and checks the progress is still there after a boot --
  // reading it back off the registry, which is what every scene actually uses.
  async function testSavedProgressSurvives(label, mangle) {
    const PROGRESS = {
      qumatessence: 4242,
      visitedWorlds: [1, 2, 3],
      rivalDefeated: { 1: true, 2: true },
      metGuardians: ['noether', 'bloch'],
    };
    await page.evaluate(
      ({ key, progress, mangleSrc }) => {
        localStorage.clear();
        const base = {
          ...progress,
          unlockedMoves: [],
          playerHp: 100,
          discoveredMaterials: [],
          superpositionMode: false,
          schemaVersion: 1,
        };
        localStorage.setItem(key, JSON.stringify(eval(mangleSrc)(base)));
      },
      { key: 'qm-rpg-save-story-v1', progress: PROGRESS, mangleSrc: `(${mangle.toString()})` }
    );

    const boot = await testBootScenario(label, async () => {});
    if (!boot.pass) return boot;

    const got = await page.evaluate(() => ({
      qumatessence: window.__game.registry.get('qumatessence'),
      visitedWorlds: window.__game.registry.get('visitedWorlds'),
      rivalDefeated: window.__game.registry.get('rivalDefeated'),
      metGuardians: window.__game.registry.get('metGuardians'),
      worldSize: window.__game.registry.get('worldSize'),
      difficultyTier: window.__game.registry.get('difficultyTier'),
    }));
    if (got.qumatessence !== PROGRESS.qumatessence) {
      return { pass: false, detail: `${label}: qumatessence came back as ${got.qumatessence}, expected ${PROGRESS.qumatessence}` };
    }
    if (JSON.stringify(got.visitedWorlds) !== JSON.stringify(PROGRESS.visitedWorlds)) {
      return { pass: false, detail: `${label}: visitedWorlds came back as ${JSON.stringify(got.visitedWorlds)}` };
    }
    if (!got.rivalDefeated?.['1'] || !got.rivalDefeated?.['2']) {
      return { pass: false, detail: `${label}: rivalDefeated came back as ${JSON.stringify(got.rivalDefeated)}` };
    }
    if (JSON.stringify(got.metGuardians) !== JSON.stringify(PROGRESS.metGuardians)) {
      return { pass: false, detail: `${label}: metGuardians came back as ${JSON.stringify(got.metGuardians)}` };
    }
    // A field the save never carried has to arrive as its default, not as
    // undefined -- an undefined setting is what actually breaks a later build.
    if (!got.worldSize || !got.difficultyTier) {
      return { pass: false, detail: `${label}: settings defaults missing (worldSize=${got.worldSize}, difficultyTier=${got.difficultyTier})` };
    }
    return { pass: true, detail: `${label}: progress intact (${got.qumatessence} qumatessence, worlds ${JSON.stringify(got.visitedWorlds)}), defaults filled in` };
  }

  // =====================================================================
  // Test 6: the player's own hands
  // =====================================================================
  // Every other test reaches a mechanism through the scene's own methods. These
  // go through what the player has: the arrow keys, Enter, Space, a button on
  // the canvas. Without them a build in which no key does anything passes.

  // World 1 with its entry dialogue behind it and the Lab's tip already seen,
  // so nothing opens by itself on either side.
  async function standInWorld(world) {
    await resetRegistryOnly();
    await jumpToScene('Overworld', { world, regenerate: true });
    if (!(await waitOverworldActive(world))) return `world ${world} never active`;
    const entry = await resolveOverworldDialogue(15);
    if (!entry.cleared) return `world ${world}: entry sequence never cleared (${entry.reason})`;
    await page.evaluate(() => {
      const r = window.__game.registry;
      r.set('tutorialTipsSeen', [...(r.get('tutorialTipsSeen') || []), 'lab']);
      const s = window.__game.scene.getScene('Overworld');
      window.__arrived = [];
      const arriveAt = s['arriveAt'];
      s['arriveAt'] = function (x, y) {
        window.__arrived.push(`${x},${y}`);
        return arriveAt.call(this, x, y);
      };
    });
    return null;
  }
  const playerTile = () => page.evaluate(() => ({ ...window.__game.scene.getScene('Overworld')['playerTile'] }));
  // Holds one arrow key until a step has begun, trying the others where a wall
  // stands; returns the key that walks, still held.
  async function holdWalkingKey() {
    const from = await playerTile();
    for (const key of ['ArrowUp', 'ArrowLeft', 'ArrowRight']) {
      await page.keyboard.down(key);
      const moved = await until(
        (f) => {
          const t = window.__game.scene.getScene('Overworld')['playerTile'];
          return t.x !== f.x || t.y !== f.y;
        },
        from,
        2500
      );
      if (moved) return key;
      await page.keyboard.up(key);
    }
    return null;
  }

  // Puts the player at rest on a tile whose neighbour in the direction (dx, dy)
  // can be walked onto, with nothing on either, away from the rows that open
  // something by themselves; `at` names the tile instead. Returns the
  // neighbour, or null.
  const standBeside = (dx, dy, at = null) =>
    page.evaluate(
      ({ dx, dy, at }) => {
        const s = window.__game.scene.getScene('Overworld');
        const quiet = (x, y) =>
          s['walkable'][y]?.[x] && !s['encounterTiles'][y][x] && !s['tokenTiles'][y][x] && y > s['goalTile'].y + 3 && Math.abs(y - s['midTile'].y) > 2 && Math.abs(y - s['startTile'].y) > 2;
        let from = at;
        for (let y = s['walkable'].length - 1; y >= 0 && !from; y--)
          for (let x = 0; x < s['walkable'][y].length && !from; x++) if (quiet(x, y) && quiet(x + dx, y + dy)) from = { x, y };
        if (!from || !s['walkable'][from.y]?.[from.x] || !s['walkable'][from.y + dy]?.[from.x + dx]) return null;
        s['playerTile'] = { ...from };
        s['camPos'] = { ...from };
        window.__arrived = [];
        return { x: from.x + dx, y: from.y + dy };
      },
      { dx, dy, at }
    );
  const ARROWS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  // One step by one press of an arrow key, and where it arrived.
  async function step(key) {
    await page.keyboard.down(key);
    await until(() => window.__game.scene.getScene('Overworld')['moving'] || window.__arrived.length > 0, null, 3000);
    await page.keyboard.up(key);
    await until(() => window.__arrived.length > 0 && !window.__game.scene.getScene('Overworld')['moving'], null, 10000);
    await settle();
    return page.evaluate(() => window.__arrived[0] ?? null);
  }

  async function testArrowKeysWalk() {
    const bad = await standInWorld(1);
    if (bad) return { pass: false, detail: bad };
    for (const [key, [dx, dy]] of Object.entries(ARROWS)) {
      const to = await standBeside(dx, dy);
      if (!to) return { pass: false, detail: `no quiet pair of tiles for ${key} on this map` };
      const got = await step(key);
      if (got !== `${to.x},${to.y}`) return { pass: false, detail: `${key} should have walked to ${to.x},${to.y}, and ${got ? `arrived at ${got}` : 'nothing moved'}` };
      const off = await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        return Math.abs(s['camPos'].x - s['playerTile'].x) + Math.abs(s['camPos'].y - s['playerTile'].y);
      });
      if (off > 0.01) return { pass: false, detail: `${key}: the camera came to rest ${off} tiles away from the player` };
    }
    return { pass: true, detail: 'each of the four walked one tile its own way and came to rest on it' };
  }

  // What is far away has one place and one height, and the camera alone moves it. So on a
  // walk forward its foot goes down the frame, toward the player, and never up: a landmark
  // or a hill that rises out of the ground looks as if the land were lifted. Two
  // things do go up in a true picture and are left out: the country seen by an eye that
  // goes down a slope, and what stands higher than the eye, over the horizon. The
  // country past the rows is drawn by the graphics card, so its skyline is read from the
  // picture and held against the heights the game goes by.
  async function testFarThings() {
    const problems = [];
    const seen = [];
    for (const world of [1, 5, 8]) {
      const bad = await standInWorld(world);
      if (bad) return { pass: false, detail: bad };
      const got = await page.evaluate(async () => {
        const { eyeInView, riseAt } = await import('/src/scenes/overworld/terrain/relief.ts');
        const { COUNTRY_TILES, projectTile } = await import('/src/scenes/overworld/projection.ts');
        const { HORIZON_Y } = await import('/src/art/perspective.ts');
        const { dropOf } = await import('/src/scenes/overworld/terrain/landRows.ts');
        const s = window.__game.scene.getScene('Overworld');
        const [from, to] = [s['entranceRow'](), s['goalTile'].y + 1];
        const lane = s['midTile'].x;
        const spots = [-40, -24, -12, 12, 24, 40].flatMap((x) => [0.2, 0.5, 0.8].map((share) => ({ name: `the ground ${x} tiles aside`, x: lane + x, y: Math.round(from + share * (to - from)) - 20 })));
        const last = new Map();
        const up = [];
        let steps = 0;
        let eye = NaN;
        const foot = (thing, name, y, level) => {
          const before = last.get(thing);
          last.set(thing, y);
          if (before === undefined || !level || before < HORIZON_Y) return;
          steps++;
          if (y < before - 0.02) up.push(`${name} by ${(before - y).toFixed(2)} px`);
        };
        for (let y = from; y > to; y -= 0.25) {
          s['camPos'] = { x: lane, y };
          s['drawWorld']();
          const level = eyeInView() >= eye - 1e-4;
          eye = eyeInView();
          for (const o of s.children.list) {
            if (!o.texture?.key.startsWith('landmark-')) continue;
            if (o.visible) foot(o, o.texture.key, o.y, level);
            else last.delete(o);
          }
          for (const spot of spots) {
            const ahead = y - spot.y;
            if (ahead < 6 || ahead > 100) continue;
            const at = projectTile(spot.x - lane, ahead);
            foot(spot, spot.name, at.y - riseAt(spot.x - lane, ahead, at.scale), level);
          }
        }
        // The skyline of the far country alone, at the entrance, without the sky and the
        // mist that are drawn in the same layer.
        s['camPos'] = { x: lane, y: from };
        const cam = s.cameras.main;
        const far = s['farGfx'];
        far.tri = () => {};
        cam.ignore(s.children.list.filter((o) => o !== far));
        cam.setBackgroundColor('#ff00ff');
        const image = await new Promise((res) => {
          const f0 = window.__game.loop.frame;
          const tick = () => (window.__game.loop.frame >= f0 + 3 ? window.__game.renderer.snapshot(res) : requestAnimationFrame(tick));
          tick();
        });
        const canvas = document.createElement('canvas');
        [canvas.width, canvas.height] = [854, 480];
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, 0, 0, 854, 480);
        const px = ctx.getImageData(0, 0, 854, 480).data;
        let [off, columns] = [0, 0];
        for (let x = 20; x < 840; x += 20) {
          let drawn = 0;
          while (drawn < 479 && px[(drawn * 854 + x) * 4] > 250 && px[(drawn * 854 + x) * 4 + 1] < 5 && px[(drawn * 854 + x) * 4 + 2] > 250) drawn++;
          // The land beside the road lies a little lower than the road.
          const crest = [0, dropOf(s['biome'].wallTheme)].map((drop) => {
            let best = { y: 480, ahead: 0 };
            for (let ahead = 24; ahead < COUNTRY_TILES; ahead += 0.5) {
              const { scale, y } = projectTile(0, ahead);
              const top = y - riseAt((x - 427) / (90 * scale), ahead, scale, drop);
              if (top < best.y) best = { y: top, ahead };
            }
            return best;
          });
          if (crest[0].ahead < 32) continue;
          columns++;
          off += Math.max(0, crest[0].y - drawn, drawn - crest[1].y);
        }
        return { steps, up: up.length, first: up.slice(0, 3), off: columns ? off / columns : 480, columns };
      });
      seen.push(`world ${world}: ${got.steps} steps of far things, skyline ${got.off.toFixed(1)} px off on average in ${got.columns} columns`);
      if (got.steps < 500) problems.push(`world ${world}: only ${got.steps} steps were seen`);
      if (got.up) problems.push(`world ${world}: ${got.up} of ${got.steps} steps went up the frame, first ${got.first.join(', ')}`);
      if (got.off > 2 || got.columns < 10) problems.push(`world ${world}: the skyline is ${got.off.toFixed(1)} px off its heights on average in ${got.columns} columns`);
    }
    return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: seen.join(', ') };
  }

  // The far country is built a little on every frame, and every land writes with the same
  // ink. So one that is drawn while a stretch of another is half built, as the arena of a
  // fight, must neither take the first columns of that stretch nor bring them into its own. The clock runs by hand,
  // so that each drawing builds one step, and the other land comes after every one of them.
  async function testHalfBuiltCountry() {
    const bad = await standInWorld(2);
    if (bad) return { pass: false, detail: bad };
    const got = await page.evaluate(() => {
      const s = window.__game.scene.getScene('Overworld');
      const drawn = new Set();
      const { addLand } = s['farGfx'];
      s['farGfx'].addLand = function (piece, from, to) {
        drawn.add(piece);
        addLand.call(this, piece, from, to);
      };
      const freshLand = () => (s['terrainPlanCache'] = undefined);
      const broken = [];
      let checked = 0;
      let ticks = 0;
      performance.now = () => ticks++;
      try {
        for (let steps = 1; steps <= 16; steps++) {
          drawn.clear();
          freshLand();
          for (let i = 0; i < steps; i++) s['drawWorld']();
          const [plan, relief] = [s['terrainPlanCache'], s['reliefCache']];
          freshLand();
          s['drawWorld']();
          [s['terrainPlanCache'], s['reliefCache']] = [plan, relief];
          for (let i = 0; i < 300; i++) s['drawWorld']();
          for (const { row, starts, solid } of drawn) {
            checked++;
            if (starts[0] !== 0 || starts.some((at, i) => i && at < starts[i - 1]) || starts[starts.length - 1] !== solid) broken.push(`row ${row} after ${steps} steps`);
          }
        }
      } finally {
        delete performance.now;
        delete s['farGfx'].addLand;
      }
      return { checked, broken };
    });
    if (got.checked < 300) return { pass: false, detail: `only ${got.checked} stretches of the far country were drawn` };
    if (got.broken.length) return { pass: false, detail: `${got.broken.length} stretches of the far country are not whole, first ${got.broken.slice(0, 3).join(', ')}` };
    return { pass: true, detail: `${got.checked} stretches are whole after another land was drawn in the middle of one` };
  }

  // The land of a world is worked out once for as long as its grid is the same one, and not
  // again at each return from the Lab. World 1 and the finished World 10 have a shore of their
  // own, and World 3 has none.
  async function testLandIsKept() {
    const problems = [];
    for (const world of [1, 10, 3]) {
      const bad = await standInWorld(world);
      if (bad) return { pass: false, detail: bad };
      if (world === 10) {
        await page.evaluate(() => window.__game.registry.set('rivalDefeated', { 10: true }));
        await jumpToScene('Overworld', { world, regenerate: true });
        if (!(await waitOverworldActive(world))) return { pass: false, detail: 'the open World 10 never came' };
      }
      const built = await until(() => !!window.__game.scene.getScene('Overworld')['terrainPlanCache']);
      if (!built) return { pass: false, detail: `world ${world}: its land was never built` };
      await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        window.__land = [s['terrainPlanCache'], s['reliefCache']];
        s['saveMapState']();
      });
      await jumpToScene('Hub');
      if (!(await waitScene('Hub'))) return { pass: false, detail: 'the Lab never opened' };
      await jumpToScene('Overworld', { world });
      if (!(await waitOverworldActive(world))) return { pass: false, detail: `world ${world}: no way back from the Lab` };
      await settle(3);
      const { coast, kept } = await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        return { coast: !!s['coast'], kept: s['terrainPlanCache'] === window.__land[0] && s['reliefCache'] === window.__land[1] };
      });
      if (coast !== (world !== 3)) problems.push(`world ${world} ${coast ? 'has a shore' : 'has no shore'}`);
      if (!kept) problems.push(`world ${world}: its land is built again after a visit to the Lab`);
    }
    return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'worlds 1, 3 and the open World 10 keep their land' };
  }

  // What stands on the land keeps its shape while one walks to it: nothing on it is there,
  // gone or another shape from one frame to the next (lib/land-sweep.mjs).
  async function testLandWithoutPops() {
    const problems = [];
    const seen = [];
    // The rock of World 7 stands in a different order at each place, so it is looked at from more.
    for (const [world, stops] of [[3, 5], [2, 5], [7, 15]]) {
      const bad = await standInWorld(world);
      if (bad) return { pass: false, detail: bad };
      if (!(await page.evaluate(() => !!window.__game.renderer.gl))) return { pass: true, detail: 'no WebGL here, and the land is drawn on every frame' };
      await page.evaluate(landSweep);
      const { worst, control } = await page.evaluate((stops) => {
        const W = window.__way;
        // The land changes its size where a row comes to 13 and to 4.8 tiles, a whole tile and a
        // fifth of one on the way. Both are walked at places where the way is straight, since at
        // a bend everything begins to move in another direction.
        const straight = W.way.flatMap((p, i) => {
          const [back, on, far] = [W.way[i - 1], W.way[i + 1], W.way[i + 2]];
          return back && far && [back, on, far].every((q) => q.x === p.x) && far.y === p.y - 2 ? [i] : [];
        });
        const places = Array.from({ length: stops }, (_, i) => straight[Math.floor((i / stops) * straight.length)]);
        const steps = [...new Set(places)].flatMap((at) => [at - 0.04, at + 0.16].flatMap((from) => W.sweep(from, 8, 0.01)));
        return { worst: steps.reduce((a, b) => (b.pop > a.pop ? b : a)), control: W.control(straight[0]) };
      }, stops);
      seen.push(`world ${world} ${worst.pop}`);
      if (control < 20) problems.push(`world ${world}: a stone that is there at once makes only ${control}`);
      if (worst.pop > 40) problems.push(`world ${world}: ${worst.pop} pixels change at once at ${worst.x},${worst.y}, ${worst.t.toFixed(2)} tiles on the way`);
      await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        s.time.paused = false;
        s.tweens.resumeAll();
        window.__game.loop.wake();
      });
    }
    return { pass: problems.length === 0, detail: problems.join('; ') || `the most that changes at once: ${seen.join(', ')} pixels` };
  }

  // The ripples on the water of the coast come in from afar, also in World 10 when it mirrors
  // World 6, and no tile that has nothing to show is worked out for them.
  async function testRipples() {
    const problems = [];
    const seen = [];
    for (const world of [10, 6]) {
      await resetRegistryOnly();
      await page.evaluate(async () => window.__game.registry.set('playerForm', (await import('/src/data/materials.ts')).findMaterialByName('Iron')));
      await jumpToScene('Overworld', { world, regenerate: true });
      if (!(await waitOverworldActive(world))) return { pass: false, detail: `world ${world} never active` };
      const entry = await resolveOverworldDialogue(15);
      if (!entry.cleared) return { pass: false, detail: `world ${world}: entry sequence never cleared (${entry.reason})` };
      if (!(await page.evaluate(() => !!window.__game.renderer.gl))) return { pass: true, detail: 'no WebGL here, and the land is drawn on every frame' };
      await page.evaluate(landSweep);
      const got = await page.evaluate(async () => {
        const { TERRAIN_MATERIALS } = await import('/src/scenes/overworld/terrain/materials/index.ts');
        const { isSeaTint } = await import('/src/world/generators/world6.ts');
        const { coast } = TERRAIN_MATERIALS;
        const { flat, flatOn } = coast;
        const W = window.__way;
        const got = { far: 0, sea: 0, outlines: 0, walls: 0, lost: 0, idle: 0, other: 0 };
        // Every tile is let through, and what it draws is held against what its rule says.
        const named = (tile) => !flatOn || flatOn(tile.gx, tile.gy, tile.featureCore, tile.regionTint);
        coast.flatOn = undefined;
        coast.flat = (g, tile) => {
          if (isSeaTint(tile.regionTint)) {
            got.sea++;
            got.far = Math.max(got.far, tile.ahead);
            if (tile.fill.length) got.outlines++;
            if (!named(tile)) got.lost++;
            return flat(g, tile);
          }
          let drawn = false;
          const { lineBetween } = g;
          g.lineBetween = function (...line) {
            drawn = true;
            return lineBetween.apply(this, line);
          };
          flat(g, tile);
          delete g.lineBetween;
          if (drawn) got.walls++;
          if (drawn && !named(tile)) got.lost++;
          // A tile on the edge of the road has no straight sides to draw a wall along.
          if (!drawn && !tile.outline && tile.detail > 0) got[named(tile) ? 'idle' : 'other']++;
        };
        try {
          for (let at = 0; at < W.way.length - 1; at++) W.draw(at);
        } finally {
          Object.assign(coast, { flat, flatOn });
        }
        return got;
      });
      seen.push(`world ${world} from ${got.far.toFixed(1)} tiles, ${got.sea} times water, ${got.walls} walls, ${got.other} rocks left out`);
      if (got.far < 3.5) problems.push(`world ${world}: the ripples begin ${got.far.toFixed(1)} tiles ahead`);
      if (got.outlines) problems.push(`world ${world}: ${got.outlines} tiles of water have an outline that nothing reads`);
      if (world === 6 && !got.walls) problems.push('world 6: no wall between two rocks was seen');
      if (got.lost) problems.push(`world ${world}: ${got.lost} tiles with something to show are left out`);
      if (got.idle) problems.push(`world ${world}: ${got.idle} tiles of rock are worked out and show nothing`);
      await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        s.time.paused = false;
        s.tweens.resumeAll();
        window.__game.loop.wake();
      });
    }
    return { pass: problems.length === 0, detail: problems.join('; ') || seen.join(', ') };
  }

  // The arena of a fight is worked out a little in every frame while the panel before it is
  // read (battle/arenaLand.ts's readyArena). What is ready has to be what the fight would
  // have made itself, and has to be taken for that one place only. A fight that begins
  // before it is ready makes the rest, and the world behind the panel keeps its own map
  // and heights all the while.
  async function testArenaAhead() {
    const bad = await standInWorld(2);
    if (bad) return { pass: false, detail: bad };
    const got = await page.evaluate(async () => {
      const g = window.__game;
      const { readyArena } = await import('/src/scenes/battle/arenaLand.ts');
      const { LandWriter } = await import('/src/scenes/overworld/terrain/landMesh.ts');
      const { gridW, gridH } = await import('/src/scenes/overworld/projection.ts');
      const { reliefInView } = await import('/src/scenes/overworld/terrain/relief.ts');
      // A frame that throws has no end.
      const frame = () => new Promise((ok) => (g.events.once('poststep', ok), setTimeout(ok, 2000)));
      const { take } = LandWriter.prototype;
      let taken = 0;
      LandWriter.prototype.take = function (...a) {
        taken++;
        return take.apply(this, a);
      };
      const road = async () => {
        for (const key of ['Battle', 'Overworld']) if (g.scene.isActive(key)) g.scene.stop(key);
        g.registry.set('encounterDensity', 0);
        g.scene.start('Overworld', { world: 2 });
        const s = g.scene.getScene('Overworld');
        for (let i = 0; i < 600 && !(g.scene.isActive('Overworld') && s['reliefCache']); i++) await frame();
        if (s['dialogueActive']) s.closeDialogue();
        await frame();
        return s;
      };
      // The picture of the ground of a fight at a place, and how many rows it had to build.
      const wild = { name: 'Iron', type: 'metal', color: 0x7a8a99, variant: 'shard', moves: ['tunnelStrike'] };
      const fight = async (place) => {
        const before = taken;
        g.scene.stop('Overworld');
        g.scene.start('Battle', { wild, world: 2, place, attackMultiplier: 1 });
        const s = g.scene.getScene('Battle');
        for (let i = 0; i < 600 && !(g.scene.isActive('Battle') && s['backdropImage']?.active); i++) await frame();
        const built = taken - before;
        const image = await new Promise((ok) => s['backdropImage'].texture.snapshot(ok));
        const c = document.createElement('canvas');
        [c.width, c.height] = [image.width, image.height];
        const ctx = c.getContext('2d');
        ctx.drawImage(image, 0, 0);
        const { data } = ctx.getImageData(0, 0, c.width, c.height);
        let hash = 0;
        for (let i = 0; i < data.length; i++) hash = (Math.imul(hash, 31) + data[i]) | 0;
        return { hash, built };
      };
      const problems = [];
      try {
        let s = await road();
        const a = s['battlePlace']();
        const rows = a.source.walkable.map((row, y) => ({ y, x: row.indexOf(true) })).filter((t) => t.x >= 0);
        const b = { ...a, at: rows.filter((t) => t.y < a.at.y - 12)[0] };
        const plain = await fight(a);
        const other = await fight(b);
        if (plain.hash === other.hash) problems.push('two places give one picture, so nothing is compared');
        // Begins it, and gives back whether it is still at work.
        const ready = (place, reading = () => true) => {
          const before = s.events.listeners('update');
          readyArena(s, 2, place, s['playerMaterial'].color, s['look'], reading);
          const mine = s.events.listeners('update').find((f) => !before.includes(f));
          return () => s.events.listeners('update').includes(mine);
        };

        // Made ready to the end, with the world going on behind the panel.
        s = await road();
        const atEnd = s.events.listenerCount('shutdown');
        let working = ready(a);
        let slices = 0;
        for (; slices < 900 && working(); slices++) {
          await frame();
          const [w, h] = [gridW(), gridH()];
          if (w !== s['walkable'][0].length || h !== s['walkable'].length) problems.push(`the map behind the panel is ${w} by ${h}`);
          if (reliefInView() !== s['reliefCache']) problems.push('the world behind the panel has other heights');
          if (problems.length) break;
        }
        if (working()) problems.push('the arena never became ready');
        if (s.events.listenerCount('shutdown') !== atEnd) problems.push('the grounds made ready stay until the world is left');
        if (problems.length) return { problems };
        const made = await fight(a);
        if (made.hash !== plain.hash) problems.push('the arena made ready looks different');
        if (made.built > plain.built / 4) problems.push(`the fight built ${made.built} of ${plain.built} rows again`);

        // Ready for one place, and the fight is at another.
        s = await road();
        working = ready(a);
        for (let i = 0; i < 900 && working(); i++) await frame();
        if ((await fight(b)).hash !== other.hash) problems.push('the fight stands on the ground of another place');

        // The fight begins before it is ready.
        for (const frames of [1, 6, 15]) {
          s = await road();
          ready(a);
          for (let i = 0; i < frames; i++) await frame();
          if ((await fight(a)).hash !== plain.hash) problems.push(`a fight after ${frames} frames looks different`);
        }

        // The panel is closed without a fight.
        s = await road();
        let reading = true;
        working = ready(a, () => reading);
        await frame();
        reading = false;
        await frame();
        await frame();
        if (working()) problems.push('the preparation goes on after the panel is closed');
        return { problems, slices, plain: plain.built, made: made.built };
      } finally {
        LandWriter.prototype.take = take;
      }
    });
    if (got.problems.length) return { pass: false, detail: got.problems.join(' | ') };
    return { pass: true, detail: `the same picture from an arena made ready in ${got.slices} frames, half ready and for another place, with ${got.made} pieces of land left to build out of ${got.plain}` };
  }

  // The land of a fight has the scale that the size of the world gives it
  // (battle/arenaZoom.ts), the largest on Nano, and both fighters stand on level road in it.
  async function testArenaScale() {
    const bad = await standInWorld(2);
    if (bad) return { pass: false, detail: bad };
    const got = await page.evaluate(async () => {
      const g = window.__game;
      const { ARENA_SCALE, X0, Y0, clearingAt } = await import('/src/scenes/battle/arenaLand.ts');
      const { projectStanding } = await import('/src/scenes/overworld/projection.ts');
      const { riseAt, setRelief, stoopFor } = await import('/src/scenes/overworld/terrain/relief.ts');
      const { DRAW_DISTANCE_TILES } = await import('/src/scenes/overworld/projection.ts');
      const { groundFog } = await import('/src/scenes/overworld/terrain/color.ts');
      const { OPPONENT_POS, PLAYER_POS, SHADOW_DROP } = await import('/src/scenes/battle/hud.ts');
      const frame = () => new Promise((ok) => (g.events.once('poststep', ok), setTimeout(ok, 2000)));
      const s = g.scene.getScene('Overworld');
      const y = Math.round((s['startTile'].y + s['goalTile'].y) / 2);
      const lanes = s['walkable'][y].flatMap((open, x) => (open ? [x] : []));
      s['playerTile'] = { x: lanes[lanes.length >> 1], y };
      const wild = { name: 'Iron', type: 'metal', color: 0x7a8a99, variant: 'shard', moves: ['tunnelStrike'] };
      const problems = [];
      const zooms = [];
      const places = ['macro', 'meso', 'nano'].map((size) => (g.registry.set('worldSize', size), s['battlePlace']()));
      g.registry.set('worldSize', 'meso');
      for (const place of places) {
        for (const key of ['Battle', 'Overworld']) if (g.scene.isActive(key)) g.scene.stop(key);
        g.scene.start('Battle', { wild, world: 2, place, attackMultiplier: 1 });
        const b = g.scene.getScene('Battle');
        for (let i = 0; i < 600 && !(g.scene.isActive('Battle') && b['backdropImage']?.active && b['arenaGround']?.place === place); i++) await frame();
        const { camX, camY, zoom, relief, source } = b['arenaGround'];
        if (!relief) return { problems: ['the land is level, so nothing is measured'] };
        // Where a tile lies in the arena, and how wide it is there.
        const seen = (x, y) => {
          setRelief(relief, camX, camY, stoopFor(zoom));
          const [lane, ahead] = [x - camX, camY - y];
          const p = projectStanding(lane, ahead);
          const at = { x: X0 + ARENA_SCALE * p.x, y: Y0 + ARENA_SCALE * (p.y - riseAt(lane, ahead, p.scale)), wide: p.scale, air: groundFog(ahead / DRAW_DISTANCE_TILES) };
          setRelief(null, 0, 0);
          return at;
        };
        const own = seen(place.at.x, place.at.y);
        const off = Math.hypot(own.x - PLAYER_POS.x, own.y - PLAYER_POS.y - SHADOW_DROP);
        if (off > 4) problems.push(`at ${zoom} the feet of the player are ${off.toFixed(1)} px from its tile`);
        const { opponent } = clearingAt(zoom);
        const [x, y] = [camX + opponent.lane, camY - opponent.ahead];
        const there = seen(x, y);
        const above = Math.hypot(there.x - OPPONENT_POS.x, there.y - OPPONENT_POS.y - SHADOW_DROP);
        if (above > 4) problems.push(`at ${zoom} the feet of the opponent are ${above.toFixed(1)} px from the ground`);
        if (!source.walkable[Math.round(y)]?.[Math.round(x)]) problems.push(`at ${zoom} the opponent stands beside the road`);
        zooms.push({ zoom, wide: own.wide, air: there.air });
      }
      return { problems, zooms };
    });
    if (got.problems.length) return { pass: false, detail: got.problems.join(' | ') };
    const sizes = got.zooms.map((z) => `${z.zoom} (a tile ${z.wide.toFixed(2)})`).join(', ');
    const [macro, meso, nano] = got.zooms;
    if (!(macro.zoom > 1 && macro.wide < meso.wide && meso.wide < nano.wide)) return { pass: false, detail: `the land does not grow from Macro over Meso to Nano, ${sizes}` };
    const airs = got.zooms.map((z) => z.air);
    if (Math.max(...airs) - Math.min(...airs) > 0.01) return { pass: false, detail: `the air over the ground of the opponent is not that of its place on the screen, ${airs.map((a) => a.toFixed(3)).join(', ')}` };
    return { pass: true, detail: `from Macro to Nano ${sizes}` };
  }

  // A fight breaks in over the screen that was answered (src/ui/motifs/). Until the motif covers the whole
  // frame the panel stays as it is, and neither the camera nor anybody on the screen moves. It covers the frame in the last
  // frame of the road and in the first ones of the fight: a sheet of another colour laid under it changes no
  // pixel. It closes around the picture of the opponent and opens where the opponent stands, with everybody in place. Where
  // little motion is asked for there is none, and the panel is there until the fade has closed. `who` is a wild, a golem,
  // a mirage on the road, or one in the last Lab.
  const breakIn = (who, still = false, press = null) =>
    page.evaluate(async (who, still, press) => {
      const g = window.__game;
      const s = g.scene.getScene('Overworld');
      const b = g.scene.getScene('Battle');
      const problems = [];
      if (s['dialogueActive']) s.closeDialogue();
      const { renderer } = g;
      const { gl } = renderer;
      const [W, H] = [g.canvas.width, g.canvas.height];
      g.loop.sleep();
      const clock = performance.now.bind(performance);
      const from = clock();
      let passed = 0;
      performance.now = () => from + passed;
      // The tweens of Phaser read this one.
      const date = Date.now.bind(Date);
      const begun = date();
      Date.now = () => begun + passed;
      const step = () => {
        passed += 1000 / 60;
        const t = from + passed;
        Object.assign(g.loop, { time: t, now: t, delta: 1000 / 60, rawDelta: 1000 / 60 });
        g.loop.frame++;
        g.step(t, 1000 / 60);
      };
      const look = () => {
        const pixels = new Uint8Array(4 * W * H);
        renderer.preRender();
        g.scene.render(renderer);
        renderer.flush();
        gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        renderer.postRender();
        return pixels;
      };
      const open = (scene) => {
        // Nothing of what a motif covers is drawn. Here all of it is, to see what it lets through.
        const { cameras } = scene;
        const only = Object.getOwnPropertyDescriptor(cameras, 'getVisibleChildren');
        delete cameras.getVisibleChildren;
        const plain = look();
        const sheet = scene.add.rectangle(427, 240, 4000, 4000, 0xff00ff).setScrollFactor(0).setDepth(99999);
        const other = look();
        sheet.destroy();
        if (only) Object.defineProperty(cameras, 'getVisibleChildren', only);
        let n = 0;
        for (let i = 0; i < plain.length; i += 4) if (Math.abs(plain[i] - other[i]) + Math.abs(plain[i + 1] - other[i + 1]) + Math.abs(plain[i + 2] - other[i + 2]) > 6) n++;
        return n / (W * H);
      };
      const motifOf = (scene) => scene.children.list.find((o) => o.texture?.key.startsWith('motif-'));
      const pictureIn = (list) => {
        for (const o of list) {
          const found = o.name === 'foe-picture' ? o : o.list && pictureIn(o.list);
          if (found) return found;
        }
        return null;
      };
      const placeOf = (o) => {
        const { tx, ty } = o.getWorldTransformMatrix();
        return { x: tx, y: ty };
      };
      const beside = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
      // The crystals bob where they are.
      const BOB = 12;
      try {
        for (let i = 0; i < 20; i++) step();
        const wild = { name: 'Herbertsmithite', type: 'quantumSpinLiquid', color: 0x35b99a, variant: 'rhombohedral', moves: ['spinonSwap'] };
        const { x, y } = s['playerTile'];
        let go;
        if (who === 'wild') {
          const meet = () => {
            s['addCrystalSprite'](x, y, wild);
            s['encounterTiles'][y][x] = wild;
            s['maybeTriggerEncounter'](x, y);
            for (let i = 0; i < 40; i++) step();
          };
          meet();
          if (!s['met']?.container.visible) problems.push('the wild is gone behind the panel');
          // It stands beside the crystal, on the side where the fight has it.
          else if (s['met'].container.x - s['player'].x < 30) problems.push('the wild hides behind the crystal');
          s.closeDialogue();
          for (let i = 0; i < 40; i++) step();
          if (s['met']) problems.push('the wild stays after it was let pass');
          meet();
          go = () => s['startBattle'](wild, 1);
        } else if (who === 'golem') {
          s['showRivalEncounter']();
          go = () => s['startBattle'](s['getWorldRival'](), 1, true);
        } else if (who === 'last') {
          const { ADAPTED_MEETING } = await import('/src/data/story.ts');
          s['showRivalEncounter']();
          go = () => s['startBattle'](s['getWorldRival'](), 1, true, false, undefined, ADAPTED_MEETING);
        } else if (who === 'core') {
          go = () => s['enterCore']();
        } else if (who === 'mirage') {
          const { showChallenge } = await import('/src/ultraquantum/index.ts');
          go = () => s['startBattle'](s['guardianMaterial'](), 1, false, true);
          showChallenge(s, 3, undefined, go);
        } else {
          s['lab'].meet(3, s['fightInLab']);
          go = () => s['fightInLab'](3);
        }
        for (let i = 0; i < 90; i++) step();
        const panel = s['dialogueContainer'];
        const picture = panel && pictureIn(panel.list);
        // The Core has no panel, and its motif comes over the land.
        const long = who === 'last' || who === 'core';
        if (!picture && who !== 'core') return { problems: ['no panel with a picture of the opponent is there'] };
        const held = () => [s.cameras.main.zoom, s.cameras.main.scrollX, s['camPos'].x, s['camPos'].y, s['pose'] ? 1 : 0, ...(panel ? [panel.x, panel.y, panel.alpha, panel.visible ? 1 : 0] : []), s['player'].x, s['player'].scaleX];
        const rest = held();
        const pictured = picture && placeOf(picture);
        const wide = picture?.scaleX;
        go();
        let last = null;
        let name = null;
        let frames = 0;
        // The screen that is left is one picture from the first frame of the motif on. It is the frame that was drawn, it
        // stays the same, and nothing is worked out behind it.
        const apart = (a, b) => {
          let n = 0;
          for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 12) n++;
          return (100 * n) / (W * H);
        };
        let shown = null;
        let worked = 0;
        const draw = s['drawWorld'];
        s['drawWorld'] = function (...args) {
          if (shown) worked++;
          return draw.apply(this, args);
        };
        const lookAtPicture = (cover) => {
          const frame = s.children.list.find((o) => o.texture?.key === 'frame-picture');
          if (!frame) return 'the screen that is left is no picture';
          const { cameras } = s;
          const only = Object.getOwnPropertyDescriptor(cameras, 'getVisibleChildren');
          if (!only) return 'the screen that is left is drawn behind its picture';
          cover.setVisible(false);
          const now = look();
          let found = null;
          if (!shown) {
            shown = now;
            delete cameras.getVisibleChildren;
            frame.setVisible(false);
            const off = apart(now, look());
            frame.setVisible(true);
            Object.defineProperty(cameras, 'getVisibleChildren', only);
            if (off > 0.2) found = `the picture of the screen differs from it in ${off.toFixed(1)} % of the frame`;
          } else if (apart(now, shown) > 0) found = 'the screen that is left moves behind the motif';
          cover.setVisible(true);
          return found;
        };
        for (; frames < 400 && !g.scene.isActive('Battle'); frames++) {
          step();
          if (g.scene.isActive('Battle')) break;
          const cover = motifOf(s);
          name ??= cover?.pipeline.name;
          const wrong = cover && (!shown || frames % 6 === 0) && lookAtPicture(cover);
          if (wrong) return { problems: [wrong] };
          last = (!still || long) && cover?.pipeline.run === 1 ? open(s) : null;
          if (last) return { problems: [`only ${(100 * (1 - last)).toFixed(1)} % of the frame is covered by the closed motif`] };
          // The scene is taken down behind the closed cover.
          if (last === 0 || !s.scene.isActive() || !s.leaving || (still && !long && !panel.active)) continue;
          if (panel && (!panel.active || s['dialogueContainer'] !== panel)) problems.push('the panel goes before it is covered');
          else if (held().some((v, i) => Math.abs(v - rest[i]) > 0.01)) problems.push('the camera, the panel or the crystal moves before the frame is covered');
          else if (picture && (beside(placeOf(picture), pictured) > BOB || Math.abs(picture.scaleX - wide) > 0.05 * Math.abs(wide))) problems.push('the picture of the opponent moves or grows before it is covered');
          if (problems.length) return { problems };
        }
        if (!g.scene.isActive('Battle')) return { problems: ['the fight never begins'] };
        delete s['drawWorld'];
        if (worked) problems.push(`the world is worked out ${worked} times behind its picture`);
        if (g.textures.exists('frame-picture') || Object.hasOwn(s.cameras, 'getVisibleChildren')) problems.push('the picture of the screen stays after it');
        if (still && !long) {
          if (name || motifOf(b)) problems.push('there is a motif although little motion is asked for');
          return { problems };
        }
        const first = open(b);
        if (last !== 0) problems.push(`${last === null ? 'nothing' : `${(100 * (1 - last)).toFixed(1)} % of the frame`} is covered in the last frame of the road`);
        if (first !== 0) problems.push(`${(100 * (1 - first)).toFixed(1)} % of the frame is covered in the first frame of the fight`);
        const cover = motifOf(b);
        if (!cover) return { problems: [...problems, 'no motif opens over the fight'], name };
        const [begins, ends] = cover.pipeline.foe;
        if (pictured && beside(begins, pictured) > BOB) problems.push(`it closes around ${begins.x.toFixed(0)}, ${begins.y.toFixed(0)} and the picture is at ${pictured.x.toFixed(0)}, ${pictured.y.toFixed(0)}`);
        if (beside(ends, b['opponentPos']) > 1) problems.push(`it opens around ${ends.x}, ${ends.y} and the opponent stands at ${b['opponentPos'].x}, ${b['opponentPos'].y}`);
        const [foe, own] = [b['opponentCrystal'], b['playerCrystal']].map((o) => ({ o, at: { x: o.x, y: o.y } }));
        let after = 0;
        while (after < 300 && motifOf(b)) {
          if (long) {
            // The talk of the last fight waits behind it, and a press goes past it.
            const { run, calm } = cover.pipeline;
            if (calm !== still) problems.push(still ? 'the motif moves although little motion is asked for' : 'the motif is the still picture');
            if (run === 0 && after > 2 && b['opponentCrystal'].alpha > 0) problems.push('the opponent forms behind the closed motif');
            if (problems.length) return { problems, name };
            if (after === 12 && press) window.dispatchEvent(press === 'key' ? new KeyboardEvent('keydown', { key: 'a', code: 'KeyA' }) : new PointerEvent('pointerdown'));
          }
          step();
          after++;
          if (long && !(cover.pipeline.run === 0)) continue;
          if ([foe, own].some(({ o, at }) => beside(o, at) > BOB) || Math.abs(b.cameras.main.zoom - 1) > 0.001) {
            problems.push('the fight is not in place when it opens');
            break;
          }
        }
        if (motifOf(b) && !problems.length) problems.push('the motif stays over the fight');
        const ms = Math.round((frames + after) * (1000 / 60));
        const most = long ? (press ? 1500 : still ? 2300 : 3300) : who === 'golem' ? 1900 : 1020;
        if (long && !b['endMeeting']) problems.push('the talk before the last fight is gone');
        if (ms > most) problems.push(`it takes ${ms} ms from the press to the open fight`);
        if (!motifOf(b) && (!b.input.enabled || !b.input.keyboard.enabled)) problems.push('the fight takes no input after it');
        return { problems, name, ms };
      } finally {
        performance.now = clock;
        Date.now = date;
        g.loop.wake();
      }
    }, who, still, press);

  // After a fight the camera comes up again (battle/rise.ts), and leaves nothing behind.
  const riseAfter = (still = false) =>
    page.evaluate(async (still) => {
      const g = window.__game;
      const { changeScene } = await import('/src/ui/sceneChange.ts');
      const frame = () => new Promise((ok) => (g.events.once('poststep', ok), setTimeout(ok, 2000)));
      const s = g.scene.getScene('Overworld');
      const b = g.scene.getScene('Battle');
      const problems = [];
      const covered = (scene) => scene.children.list.some((o) => o.depth >= 100000);
      for (let i = 0; i < 300 && covered(b); i++) await frame();
      changeScene(b, 'Overworld', { world: b['world'], afterBattle: true, won: true });
      for (let i = 0; i < 900 && !(g.scene.isActive('Overworld') && !g.scene.isActive('Battle')); i++) await frame();
      if (s['dialogueActive']) s.closeDialogue();
      const up = [];
      for (let i = 0; i < 300 && (s['pose'] || covered(s)); i++) {
        if (s['pose']) up.push(s['pose'].share);
        await frame();
      }
      if (still ? up.length : up.length < 4 || up.some((share, i) => i && share > up[i - 1])) problems.push(`the way up is ${up.map((x) => x.toFixed(2)).join(' ')}`);
      const { x, y } = s['camPos'];
      if (s['pose'] || s.cameras.main.zoom !== 1 || x !== s['playerTile'].x || y !== s['playerTile'].y) problems.push('the camera does not come back over the player');
      if (!s['labHint'].visible || !s['player'].visible || s['player'].scaleX !== 1) problems.push('the road is not as it was');
      return { problems, up: up.length };
    }, still);

  // The title of either game on a page of its own, with everything told that would stand before a fight.
  async function titleForMotifs(quantum) {
    await page.goto(quantum ? `${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum` : GAME_URL);
    if (!(await waitScene('Title', 60000))) return false;
    await page.evaluate(async (quantum) => {
      const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
      const r = window.__game.registry;
      if (quantum) {
        const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
        const { ALL_TIPS } = await import('/src/ultraquantum/tips.ts');
        const { CHAMBER } = await import('/src/ultraquantum/story.ts');
        for (const [key, value] of Object.entries(finishedOriginal())) r.set(key, value);
        r.set('rivalDefeated', {});
        r.set('ultraquantum', { ...r.get('ultraquantum'), walking: true, opened: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], passed: [], fallen: [], told: ['gift', 'lab', CHAMBER.id], tips: ALL_TIPS });
      }
      r.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
      r.set('worldLoreSeen', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    }, quantum);
    return true;
  }

  async function testMotif(quantum) {
    const desk = page;
    await wirePage();
    try {
      if (!(await titleForMotifs(quantum))) return { pass: false, detail: 'the title never opened' };
      const problems = [];
      const seen = [];
      let up = 0;
      const road = { world: 5, regenerate: true };
      const fights = quantum ? [['wild'], ['golem'], ['mirage'], ['lab']] : [['wild'], ['golem'], ['wild', true]];
      for (const [who, still] of fights) {
        await page.emulateMediaFeatures(still ? [{ name: 'prefers-reduced-motion', value: 'reduce' }] : []);
        await jumpToScene('Overworld', who === 'lab' ? { lab: true } : road);
        if (!(await waitScene('Overworld'))) return { pass: false, detail: 'the world never opened' };
        await settle(6);
        const got = await breakIn(who, still);
        const back = got.problems.length || who !== 'wild' ? { problems: [], up: 0 } : await riseAfter(still);
        up ||= back.up;
        problems.push(...[...got.problems, ...back.problems].map((problem) => `${still ? 'with little motion, ' : ''}a ${who}: ${problem}`));
        if (got.name) seen.push(`${who} ${got.ms} ms`);
        if (!still && got.name && got.name !== `motif-${quantum ? 'ultra-' : ''}${who === 'golem' ? 'golem' : 'usual'}`) problems.push(`a ${who} has the motif ${got.name}`);
      }
      // The lattices come by chance, none twice in a row, and the draw leaves the dice of the game alone.
      const draws = await page.evaluate(async () => {
        const { drawnAfter } = await import('/src/ui/motifs/motif.ts');
        const { LATTICES } = await import('/src/ui/motifs/tiling.ts');
        const dice = Math.random;
        let taken = 0;
        Math.random = () => (taken++, dice());
        try {
          const met = new Set();
          let [last, twice] = [null, 0];
          for (let i = 0; i < 600; i++) {
            const next = drawnAfter(last);
            if (next === last) twice++;
            met.add((last = next));
          }
          return { taken, twice, never: LATTICES.filter((lattice) => !met.has(lattice)) };
        } finally {
          Math.random = dice;
        }
      });
      if (draws.taken) problems.push('the draw of a lattice shifts the dice of the game');
      if (draws.twice) problems.push(`a lattice comes twice in a row, ${draws.twice} times in 600`);
      if (draws.never.length) problems.push(`never drawn: ${draws.never.join(', ')}`);
      // The original game has nothing of the other road.
      const held = await page.evaluate(() => [...performance.getEntriesByType('resource').map((e) => e.name).filter((n) => /ultraquantum\/motifs/.test(n)), ...[...window.__game.renderer.pipelines.pipelines.keys()].filter((k) => k.startsWith('motif-ultra'))]);
      if (!quantum && held.length) problems.push(`the original game holds ${held.join(', ')}`);
      if (problems.length) return { pass: false, detail: problems.join(' | ') };
      return { pass: true, detail: `from the press to the open fight ${seen.join(', ')}, over the panel at rest and over the whole frame at the change, and the camera comes up again in ${up} frames` };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // The picture of a motif is painted a little in every frame of the panel, and the fight is asked for in any of them. Whoever
  // needs the picture goes on with the same work: it is painted once, it stays under the motif until the fight is open, and then it
  // is let go. Each press is made in another frame after the panel opened, at one piece of the work in a frame.
  const PRESSES = 40;
  const pressEarly = (who, first) =>
    page.evaluate(
      async (who, first, presses) => {
        const g = window.__game;
        const s = g.scene.getScene('Overworld');
        const b = g.scene.getScene('Battle');
        const { textures } = g;
        const found = new Map();
        const clock = performance.now;
        const date = Date.now;
        const begun = Date.now();
        let now = performance.now();
        g.loop.sleep();
        const from = now;
        // Each look at the clock takes half of what the work may have in a frame.
        performance.now = () => (now += 1.6);
        Date.now = () => begun + now - from;
        const step = () => {
          const t = (now += 1000 / 60);
          Object.assign(g.loop, { time: t, now: t, delta: 1000 / 60, rawDelta: 1000 / 60 });
          g.loop.frame++;
          g.step(t, 1000 / 60);
        };
        const isPicture = (key) => key.startsWith('motif-');
        // Every canvas that the motifs begin to paint on. In the last Lab the motif of the Core is made ready too, on one of another size.
        const create = document.createElement;
        let begunOn = [];
        document.createElement = (kind, ...rest) => {
          const made = create.call(document, kind, ...rest);
          if (kind === 'canvas' && new Error().stack.includes('/motifs')) begunOn.push(made);
          return made;
        };
        const ready = () => textures.getTextureKeys().some(isPicture);
        const motifOf = (scene) => scene.children.list.find((o) => o.texture && isPicture(o.texture.key));
        const until = (done) => {
          for (let i = 0; i < 400; i++) {
            if (done()) return true;
            step();
          }
          return false;
        };
        let early = 0;
        let stands = false;
        const all = () => ({ early, problems: [...found].map(([what, at]) => `${who}: ${what}, pressed in frame ${at.join(' ')}`) });
        try {
          for (let press = 1; press <= presses; press++) {
            const say = (what) => found.set(what, [...(found.get(what) ?? []), first + press]);
            try {
              if (!until(() => g.scene.isActive('Overworld') && !g.scene.isActive('Battle'))) {
                say('the road does not come back');
                return all();
              }
              if (s['dialogueActive']) s.closeDialogue();
              for (let i = 0; i < 3; i++) step();
              begunOn = [];
              let go;
              if (who === 'wild') {
                const wild = { name: 'Herbertsmithite', type: 'quantumSpinLiquid', color: 0x35b99a, variant: 'rhombohedral', moves: ['spinonSwap'] };
                const { x, y } = s['playerTile'];
                s['addCrystalSprite'](x, y, wild);
                s['encounterTiles'][y][x] = wild;
                s['maybeTriggerEncounter'](x, y);
                go = () => s['startBattle'](wild, 1);
              } else if (who === 'golem') {
                s['showRivalEncounter']();
                go = () => s['startBattle'](s['getWorldRival'](), 1, true);
              } else {
                s['lab'].meet(3, s['fightInLab']);
                go = () => s['fightInLab'](3);
              }
              for (let i = 0; i < first + press; i++) step();
              if (!ready()) early++;
              go();
              if (!until(() => g.scene.isActive('Battle'))) say('the fight never begins');
              if (!motifOf(b)) say('no motif opens over the fight');
              const sizes = begunOn.map(({ width, height }) => `${width} x ${height}`);
              const most = Math.max(0, ...sizes.map((size) => sizes.filter((other) => other === size).length));
              if (most !== 1) say(`its picture is painted ${most} times`);
              if (!until(() => !motifOf(b))) say('the motif stays over the fight');
              if (ready()) say('its picture is kept after the fight has opened');
            } catch (e) {
              // The game asks for no further frame after this.
              stands = true;
              say(`the game stands still (${e.message})`);
              return all();
            }
            b.scene.start('Overworld', who === 'mirage' ? { lab: true } : { world: 5 });
            step();
          }
          return all();
        } finally {
          document.createElement = create;
          performance.now = clock;
          Date.now = date;
          if (!stands) g.loop.wake();
        }
      },
      who,
      first,
      PRESSES
    );
  async function testEarlyPress(quantum) {
    const desk = page;
    await wirePage();
    try {
      if (!(await titleForMotifs(quantum))) return { pass: false, detail: 'the title never opened' };
      const problems = [];
      const seen = [];
      // The mirages of the last Lab begin half a second after their panel has opened.
      for (const [who, first] of quantum ? [['mirage', 30]] : [['wild', 0], ['golem', 0]]) {
        await jumpToScene('Overworld', who === 'mirage' ? { lab: true } : { world: 5, regenerate: true });
        if (!(await waitScene('Overworld'))) return { pass: false, detail: 'the world never opened' };
        await settle(6);
        const got = await pressEarly(who, first);
        problems.push(...got.problems);
        if (problems.length) break;
        if (!got.early) problems.push(`${who}: no press comes before its picture is ready`);
        seen.push(`${who} ${got.early} of ${PRESSES} before its picture was ready`);
      }
      // A motif whose program is not made yet when the card loses everything is left out, and the fight begins without it.
      if (!quantum && !problems.length) {
        await jumpToScene('Overworld', { world: 5 });
        if (!(await waitScene('Overworld'))) return { pass: false, detail: 'the world never opened again' };
        await settle(6);
        const there = await createWithoutContext('Battle', () => {
          const g = window.__game;
          g.renderer.pipelines.remove('motif-usual');
          window.__lostExt.loseContext();
          const s = g.scene.getScene('Overworld');
          s.startBattle(s.wildPool()[0], 1);
        });
        if (!there) problems.push('a fight asked for without the context never begins, where its motif has no program yet');
      }
      if (problems.length) return { pass: false, detail: problems.join(' | ') };
      return { pass: true, detail: `${seen.join(', ')}, each painted once and let go after the fight opened` };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // The motif of a last fight: over the whole frame at the change, the fight waits behind it, a key and a
  // finger go past it, and with little motion it is one still picture.
  async function testLastMotif(quantum) {
    const desk = page;
    await wirePage();
    try {
      if (!(await titleForMotifs(quantum))) return { pass: false, detail: 'the title never opened' };
      const who = quantum ? 'core' : 'last';
      const problems = [];
      const seen = [];
      for (const [how, still, press] of [['whole'], ['after a key', false, 'key'], ['after a touch', false, 'touch'], ['with little motion', true]]) {
        await page.emulateMediaFeatures(still ? [{ name: 'prefers-reduced-motion', value: 'reduce' }] : []);
        await jumpToScene('Overworld', quantum ? { lab: true } : { world: 10, regenerate: true });
        if (!(await waitScene('Overworld'))) return { pass: false, detail: 'the world never opened' };
        await settle(6);
        const got = await breakIn(who, still, press);
        problems.push(...got.problems.map((problem) => `${how}: ${problem}`));
        if (got.name) seen.push(`${how} ${got.ms} ms`);
        if (got.name && got.name !== `motif-${quantum ? 'ultra-' : ''}last`) problems.push(`${how}: it is the motif ${got.name}`);
      }
      if (problems.length) return { pass: false, detail: problems.join(' | ') };
      return { pass: true, detail: `from the press to the open arena ${seen.join(', ')}, over the whole frame at the change` };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // What stands on a tile is met by walking onto it: a wild crystal, a
  // qumatessence cloud, the guardian's row and the mouth of the pass, each put
  // one step ahead and reached with the arrow key. Every other test calls the
  // methods an arrival calls, so only this one sees them come unhooked. The
  // prompts are read as the game draws them, and answered with Space.
  async function testStepMeets() {
    const bad = await standInWorld(2);
    if (bad) return { pass: false, detail: bad };
    await page.evaluate(async () => {
      const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
      window.__game.registry.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
    });
    const state = () =>
      page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        const r = window.__game.registry;
        const shown = (t) => (t.visible ? t.text : null);
        return {
          open: s['dialogueActive'],
          discovered: (r.get('discoveredMaterials') || []).length,
          tokens: r.get('qumatessence'),
          met: r.get('metGuardians'),
          gate: shown(s['gatePrompt']),
          guardian: shown(s['guardianPrompt']),
        };
      });
    // Walks onto the tile `to` from whichever side of it is open ground.
    const walkOnto = async (to) => {
      for (const [key, [dx, dy]] of Object.entries(ARROWS)) {
        if (!(await standBeside(dx, dy, { x: to.x - dx, y: to.y - dy }))) continue;
        const got = await step(key);
        if (got === `${to.x},${to.y}`) return null;
        const held = await page.evaluate(() => {
          const s = window.__game.scene.getScene('Overworld');
          const texts = (o) => [o, ...(o.list ?? []).flatMap(texts)];
          return { scenes: window.__game.scene.getScenes(true).map((q) => q.scene.key), open: s['dialogueActive'], moving: s['moving'], at: s['playerTile'], focus: document.hasFocus(), says: s['dialogueActive'] ? s.children.list.flatMap(texts).filter((o) => o.text && o.visible).map((o) => o.text.slice(0, 40)).slice(-6) : [] };
        });
        return `${key} toward ${to.x},${to.y} arrived at ${got}: ${JSON.stringify(held)}`;
      }
      return `no open ground beside ${to.x},${to.y}`;
    };

    let to = await standBeside(0, -1);
    await page.evaluate(async ({ x, y }) => {
      const { WORLD_CRYSTALS } = await import('/src/data/materials.ts');
      window.__game.scene.getScene('Overworld')['encounterTiles'][y][x] = WORLD_CRYSTALS[2][0];
    }, to);
    await step('ArrowUp');
    let now = await state();
    if (!now.open || now.discovered !== 1) return { pass: false, detail: `a step onto a wild crystal met nothing: ${JSON.stringify(now)}` };
    const passed = await clickText(['Let me pass']);
    if (!passed.clicked || !(await dialogueClosed())) return { pass: false, detail: `the encounter could not be declined: ${why(passed)}` };

    to = await standBeside(0, -1);
    const before = (await state()).tokens;
    await page.evaluate(({ x, y }) => (window.__game.scene.getScene('Overworld')['tokenTiles'][y][x] = 25), to);
    await step('ArrowUp');
    now = await state();
    if (now.tokens !== before + 25) return { pass: false, detail: `a step onto a cloud of 25 took qumatessence from ${before} to ${now.tokens}` };
    // In every epoch of both roads a cloud is worth as many times more as a won fight.
    const clouds = await page.evaluate(async () => {
      const { battleStakeForWorld } = await import('/src/data/balance.ts');
      const { quantumStake } = await import('/src/ultraquantum/rules.ts');
      const { newProgress, switchEdition } = await import('/src/data/edition.ts');
      const s = window.__game.scene.getScene('Overworld');
      const r = window.__game.registry;
      const had = [r.get('epoch'), r.get('ultraquantum'), s.quantum];
      const off = [];
      const take = (what, times) => {
        const { x, y } = s.playerTile;
        const held = s.qumatessence;
        s.tokenTiles[y][x] = 5;
        s.addTokenSprite(x, y, 5);
        const said = s.tokenSprites[s.tokenSprites.length - 1].makeLabel().text;
        s.maybeCollectToken(x, y);
        if (s.qumatessence - held !== 5 * times || said !== `+${5 * times}`) off.push(`${what}: ${said}, ${s.qumatessence - held} for ${5 * times}`);
      };
      for (const epoch of [1, 2, 3]) {
        r.set('epoch', epoch);
        take(`epoch ${epoch}`, battleStakeForWorld(2, epoch) / battleStakeForWorld(2));
      }
      await switchEdition(true);
      s.quantum = true;
      for (const epoch of [1, 2, 3]) {
        r.set('ultraquantum', { ...newProgress(), epoch });
        take(`quantum epoch ${epoch}`, quantumStake(2, epoch) / battleStakeForWorld(2));
      }
      r.set('epoch', had[0]);
      r.set('ultraquantum', had[1]);
      s.quantum = had[2];
      await switchEdition(false);
      return off;
    });
    if (clouds.length) return { pass: false, detail: `a cloud does not grow with the epoch: ${clouds.join(', ')}` };

    // Nobody gets past a guardian unmet: their row is open only on the clearing,
    // and its two outermost tiles open the talk like the guardian's own.
    const mid = await page.evaluate(() => ({ ...window.__game.scene.getScene('Overworld')['midTile'] }));
    const open = await page.evaluate((y) => window.__game.scene.getScene('Overworld')['walkable'][y].flatMap((free, x) => (free ? [x] : [])), mid.y);
    for (const x of [open[0], open[open.length - 1], mid.x]) {
      // Off the row first: closing a panel looks once more for an introduction owed there.
      await standBeside(0, -1);
      await page.evaluate(() => window.__game.registry.set('metGuardians', []));
      const toGuardian = await walkOnto({ x, y: mid.y });
      if (toGuardian) return { pass: false, detail: `the guardian: ${toGuardian}` };
      now = await state();
      if (!now.open || now.met.length !== 1) return { pass: false, detail: `a step onto the guardian's row at ${x - mid.x} tiles from them introduced nobody: ${JSON.stringify(now)}` };
      const bye = await clickText(['Farewell', 'Close']);
      if (!bye.clicked || !(await dialogueClosed())) return { pass: false, detail: `the guardian's panel did not close: ${why(bye)}` };
    }
    await settle();
    now = await state();
    if (!/to talk with/.test(now.guardian ?? '')) return { pass: false, detail: `no prompt to talk with a guardian already met: ${JSON.stringify(now)}` };
    if (!/to talk with \S+$/.test(now.guardian.trim())) return { pass: false, detail: `the prompt names more than the person: ${now.guardian}` };
    await game.pressable(page);
    await page.keyboard.press('Space');
    if (!(await until(() => window.__game.scene.getScene('Overworld')['dialogueActive'], null, 5000))) return { pass: false, detail: 'Space beside a met guardian opened nothing' };
    await clickText(['Farewell', 'Close']);
    await dialogueClosed();

    const goal = await page.evaluate(() => ({ ...window.__game.scene.getScene('Overworld')['goalTile'] }));
    const toPass = await walkOnto({ x: goal.x, y: goal.y + 1 });
    if (toPass) return { pass: false, detail: `the pass: ${toPass}` };
    now = await state();
    const reached = await page.evaluate(() => window.__game.scene.getScene('Overworld')['reachedGoal']);
    if (!reached || !/to challenge/.test(now.gate ?? '')) return { pass: false, detail: `at the mouth of the pass: reachedGoal ${reached}, ${JSON.stringify(now)}` };
    return { pass: true, detail: `a wild, a cloud, a guardian and the pass were each met by one step; prompts "${now.gate}"` };
  }

  // Enter in the middle of a step: the step arrives first, so what stands on
  // its tile is not passed over, and then the Lab opens. The key stays down
  // all along, repeating as a held key does, and must not bring the player
  // back out. Let go and pressed again, it does, to the same tile.
  async function testEnterToTheLab() {
    const bad = await standInWorld(1);
    if (bad) return { pass: false, detail: bad };
    const key = await holdWalkingKey();
    if (!key) return { pass: false, detail: 'no arrow key moved the player' };
    await game.pressable(page);
    // The key is still held, so a step is under way whenever Enter comes.
    const before = await page.evaluate(() => ({ moving: window.__game.scene.getScene('Overworld')['moving'] }));
    await page.keyboard.down('Enter');
    await page.keyboard.up(key);
    let reached = false;
    for (let i = 0; i < 12; i++) {
      await settle(2);
      await page.keyboard.down('Enter');
      const inLab = (await getActiveScenes()).includes('Hub');
      if (reached && !inLab) {
        await page.keyboard.up('Enter');
        return { pass: false, detail: 'a held Enter went to the Lab and straight out again' };
      }
      reached = reached || inLab;
    }
    await page.keyboard.up('Enter');
    if (!reached) return { pass: false, detail: 'Enter did not open the Lab' };
    const left = await page.evaluate(() => ({ tile: { ...window.__game.scene.getScene('Overworld')['playerTile'] }, arrived: window.__arrived }));
    if (!left.arrived.includes(`${left.tile.x},${left.tile.y}`)) {
      return { pass: false, detail: `left for the Lab from ${JSON.stringify(left.tile)} before the step onto it had arrived` };
    }
    await game.pressable(page);
    await page.keyboard.press('Enter');
    if (!(await waitOverworldActive(1))) {
      const lab = await page.evaluate(() => {
        const s = window.__game.scene.getScene('Hub');
        return { panel: !!s.dialogueContainer, resume: s['resumeWorld']?.(), scenes: window.__game.scene.getScenes(true).map((x) => x.scene.key) };
      });
      return { pass: false, detail: `a second Enter did not lead back out of the Lab (${JSON.stringify(lab)})` };
    }
    const back = await playerTile();
    if (back.x !== left.tile.x || back.y !== left.tile.y) return { pass: false, detail: `came back to ${JSON.stringify(back)}, not ${JSON.stringify(left.tile)}` };
    return { pass: true, detail: `pressed ${before.moving ? 'mid-step' : 'at rest'}: the step arrived, one press one door, back on the same tile` };
  }

  // What the light of the keys (src/ui/keyLight.ts) stands on: the label of the plate, 'the
  // wheel' or 'a round plate' in a fight of the edition, and nothing where no light is. A
  // light that is fainter than its panel says so.
  const keyLit = async () => {
    const at = await page.evaluate(() => {
      const scene = window.__game.scene.getScenes(true)[0];
      const ring = scene.children.list.find((o) => o.depth === 103 && o.visible);
      const wheel = scene['uq']?.['chip']?.hub;
      return ring && { x: ring.x, y: ring.y, faint: ring.alpha < 0.9, round: ring.width === ring.height, wheel: !!wheel && Math.hypot(wheel.x - ring.x, wheel.y - ring.y) < 2 };
    });
    if (!at) return null;
    if (at.round) return at.wheel ? 'the wheel' : 'a round plate';
    // A panel stands in front of what the room behind it has at the same place.
    const on = (await game.buttons(page)).findLast((b) => b.text && Math.abs(b.x - at.x) < 3 && Math.abs(b.y - at.y) < 3);
    return on ? `${at.faint ? 'faint ' : ''}${on.text}` : 'nothing';
  };
  const tapKey = async (...keys) => {
    for (const key of keys) {
      await game.pressable(page);
      await page.keyboard.press(key);
      await settle(3);
    }
    return keyLit();
  };
  // Presses `key` until the light stands on the plate whose label begins with `label`.
  const lightUp = async (label, key = 'ArrowDown', most = 14) => {
    let lit = null;
    for (let i = 0; i < most; i++) {
      lit = await tapKey(key);
      if (lit?.replace(/^faint /, '').startsWith(label)) return true;
    }
    return false;
  };
  // The question of a wild crystal met on the road, answered on the keys alone. The arrow and
  // the Space that the player still holds as the panel comes up take nothing, Enter leaves it
  // open, and the arrow held as it closes walks nowhere.
  async function testKeysQuestion() {
    const bad = await standInWorld(1);
    if (bad) return { pass: false, detail: bad };
    const problems = [];
    const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);
    await page.evaluate(async () => {
      const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
      window.__game.registry.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
    });
    const panel = () =>
      page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        return { here: window.__game.scene.isActive('Overworld') && !s['leaving'], open: !!s.dialogueContainer && s.dialogueActive };
      });
    const meet = async () => {
      const to = await standBeside(0, -1);
      await page.evaluate(async ({ x, y }) => {
        const { WORLD_CRYSTALS } = await import('/src/data/materials.ts');
        window.__game.scene.getScene('Overworld')['encounterTiles'][y][x] = WORLD_CRYSTALS[1][0];
      }, to);
      await page.keyboard.down('ArrowUp');
      await page.keyboard.down('Space');
      await until(() => window.__game.scene.getScene('Overworld').dialogueActive, null, 10000);
      await settle(3);
      await game.pressable(page);
      // The keys repeat while they are held.
      for (const key of ['ArrowUp', 'Space', 'ArrowUp', 'Space']) await page.keyboard.down(key);
      await settle(3);
    };
    await meet();
    expect('the keys held from the walk', (await keyLit()) === null && (await panel()).open, { lit: await keyLit(), ...(await panel()) });
    await page.keyboard.up('ArrowUp');
    await page.keyboard.up('Space');
    await tapKey('Space');
    await tapKey('Enter');
    expect('Space and Enter with nothing lit', (await panel()).open && (await panel()).here, await panel());
    const answers = (await game.buttons(page)).map((b) => b.text);
    const first = await tapKey('ArrowDown');
    const second = await tapKey('ArrowDown');
    expect('the first two arrows', answers.includes(first) && answers.includes(second) && first !== second && !/Let me pass/.test(first + second), { first, second, answers });
    expect('the way past', (await tapKey('ArrowDown')) === 'Let me pass', await keyLit());
    expect('the last row', (await tapKey('ArrowDown')) === 'Let me pass' && (await tapKey('ArrowUp')) === second, await keyLit());
    await page.keyboard.down('ArrowDown');
    await settle(2);
    const stood = await playerTile();
    await game.pressable(page);
    await page.keyboard.press('Enter');
    await until(() => !window.__game.scene.getScene('Overworld').dialogueActive, null, 4000);
    await page.keyboard.down('ArrowDown');
    await sleep(600);
    const after = await playerTile();
    expect('the pass', !(await panel()).open && (await panel()).here, await panel());
    expect('the arrow held as the panel closes', after.x === stood.x && after.y === stood.y, { stood, after });
    await page.keyboard.up('ArrowDown');
    await settle(2);
    expect('the next press of it', !!(await step('ArrowDown')), await playerTile());

    await meet();
    await page.keyboard.up('ArrowUp');
    await page.keyboard.up('Space');
    await tapKey('ArrowDown', 'Space');
    // A wrong one leaves the right one lit, and one key goes on.
    for (let i = 0; i < 3 && (await panel()).here; i++) await tapKey('Space');
    expect('the answer', await waitScene('Battle', 8000), await getActiveScenes());
    return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'passed with Enter, answered with Space, and nothing taken by a held key' };
  }

  // An attack chosen and thrown on the keys, in the original game and in the edition. The
  // light keeps its row from one turn to the next.
  async function testKeysAttack() {
    const problems = [];
    const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);
    const foe = { name: 'Test Foe', type: 'metal', color: 0x7a8a99, variant: 'shard', moves: ['tunnelStrike'] };
    const fight = async (extra) => {
      await jumpToScene('Battle', { wild: foe, world: 1, attackMultiplier: 1, isRival: false, ...extra });
      if (!(await waitScene('Battle')) || (await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return false;
      await page.evaluate(() => {
        const s = window.__game.scene.getScene('Battle');
        window.__thrown = [];
        const swing = s['playerAttack'];
        s['playerAttack'] = function (id, ...rest) {
          window.__thrown.push(id);
          s['opponentHp'] = s['opponentMaxHp'] = s['playerHp'] = s['playerMaxHp'] = 99999;
          return swing.call(this, id, ...rest);
        };
      });
      await settle(4);
      return true;
    };
    const thrown = () => page.evaluate(() => window.__thrown);
    await resetRegistryOnly();
    await page.evaluate(() => {
      const r = window.__game.registry;
      r.set('unlockedMoves', ['thermalFluctuation', 'tunnelStrike', 'skyfallBeam']);
      r.set('playerStats', { quantumness: 5, velocity: 30, correlation: 99999 });
      r.set('tutorialTipsEnabled', false);
    });
    if (!(await fight())) return { pass: false, detail: 'the fight never offered a turn' };
    await tapKey('Space');
    await tapKey('Enter');
    expect('Space and Enter with nothing lit', (await thrown()).length === 0, await thrown());
    const rows = (await game.buttons(page)).filter((b) => /Pwr/.test(b.text) || b.text.length > 2).map((b) => b.text);
    const first = await tapKey('ArrowDown');
    const second = await tapKey('ArrowDown');
    expect('the two rows', first && second && first !== second && rows.includes(first) && rows.includes(second), { first, second, rows });
    expect('round and round', (await tapKey('ArrowDown')) === first && (await tapKey('ArrowUp')) === second, await keyLit());
    await tapKey('Space');
    expect('the attack', (await thrown()).length === 1, await thrown());
    if ((await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return { pass: false, detail: 'the turn never came back' };
    // The menu comes back out of a fade, and the light with it.
    await until(() => window.__game.scene.getScene('Battle')['moveMenu'].alpha === 1, null, 4000);
    expect('the row on the next turn', (await keyLit()) === second, await keyLit());
    const turned = await tapKey('ArrowRight');
    expect('the other kind of attack', turned && ![first, second, 'nothing'].includes(turned), turned);
    await tapKey('Enter');
    const asked = (await game.buttons(page)).map((b) => b.text);
    const answer = await tapKey('ArrowDown');
    expect('the question of the attack', asked.length === 2 && asked.includes(answer), { asked, answer });
    await tapKey('Space');
    for (let i = 0; i < 3 && (await thrown()).length < 2; i++) await tapKey('Space');
    expect('the attack after its question', await until(() => window.__game.scene.getScene('Battle')['turnLock'] || window.__thrown.length > 1, null, 4000), await thrown());
    // The scene is the same object in the tests after this one.
    await page.evaluate(() => delete window.__game.scene.getScene('Battle')['playerAttack']);

    const desk = page;
    await wirePage();
    try {
      await page.goto(GAME_URL);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await page.evaluate(async () => {
        const { switchEdition } = await import('/src/data/edition.ts');
        const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
        await switchEdition(true);
        const r = window.__game.registry;
        for (const [key, value] of Object.entries(finishedOriginal())) r.set(key, value);
        r.set('tutorialTipsEnabled', false);
        r.set('ultraquantum', { ...r.get('ultraquantum'), told: ['gift'], walking: true, opened: [1], upgraded: ['tunnelStrike', 'thermalFluctuation'], meter: 60 });
      });
      if (!(await fight({ ultraquantum: true }))) return { pass: false, detail: 'the fight of the edition never offered a turn' };
      const top = await tapKey('ArrowDown');
      expect('the first attack in the edition', top && !/round|wheel|nothing/.test(top), top);
      expect('the wheel above it', (await tapKey('ArrowUp')) === 'the wheel', await keyLit());
      await tapKey('Space');
      expect('the state begun on the wheel', await until(() => window.__game.scene.getScene('Battle')['uq'].inState, null, 4000), 0);
      await waitTurnFree(TURN_FREE_BUDGET_MS);
      await settle(6);
      const uq = await tapKey('ArrowDown');
      expect('an ultraquantum attack', /^UQ /.test(uq), uq);
      await page.evaluate(() => (window.__game.scene.getScene('Battle')['uq'].canPay = () => false));
      await settle(3);
      expect('one that the meter does not hold', (await keyLit()) === `faint ${uq}`, await keyLit());
      await page.evaluate(() => delete window.__game.scene.getScene('Battle')['uq'].canPay);
      await settle(3);
      await tapKey('Enter');
      expect('the ultraquantum attack', (await thrown()).length === 1, await thrown());
      await page.screenshot({ path: `${SHOT_DIR}/keys-attack-edition.png` });
    } finally {
      await page.evaluate(() => localStorage.clear()).catch(() => {});
      await page.close().catch(() => {});
      page = desk;
    }
    return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'chosen, thrown and found again on the next turn, in both games, with the wheel' };
  }

  // A point of a stat bought at Noether's on the keys alone, twice in a row, and out again. With
  // the panel open Enter stays in the world, and after it Enter goes to the Lab.
  async function testKeysGuardian() {
    const bad = await standInWorld(1);
    if (bad) return { pass: false, detail: bad };
    const problems = [];
    const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);
    await page.evaluate(async () => {
      const r = window.__game.registry;
      const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
      r.set('qumatessence', 5000);
      r.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
      const s = window.__game.scene.getScene('Overworld');
      s.constructor['WORLD_GUARDIANS'][1].open(s);
    });
    await settle(4);
    const read = () =>
      page.evaluate(() => {
        const r = window.__game.registry;
        const s = window.__game.scene.getScene('Overworld');
        return { money: r.get('qumatessence'), stats: Object.values(r.get('playerStats')).reduce((a, b) => a + b, 0), open: s.dialogueActive, here: window.__game.scene.isActive('Overworld') && !s['leaving'] };
      });
    const before = await read();
    await tapKey('Enter');
    await tapKey('Space');
    const still = await read();
    expect('Enter and Space with nothing lit', still.here && still.open && still.money === before.money && (await keyLit()) === null, still);
    expect('the heading of the stats', await lightUp('▶ STATS'), await keyLit());
    const opened = await tapKey('Space');
    expect('the light after the list is drawn again', opened && opened !== 'nothing', opened);
    expect('the button beside the list', await lightUp('Raise ', 'ArrowRight', 2), await keyLit());
    const first = await tapKey('Space');
    await tapKey('Space');
    const after = await read();
    expect('two points bought', first?.startsWith('Raise ') && after.stats === before.stats + 2 && after.money < before.money, { first, before, after });
    await page.screenshot({ path: `${SHOT_DIR}/keys-guardian.png` });
    await tapKey('ArrowRight');
    expect('Farewell right of the button', (await keyLit()) === 'Farewell', await keyLit());
    await tapKey('ArrowLeft');
    expect('and back to the button', (await keyLit())?.startsWith('Raise '), await keyLit());
    await tapKey('ArrowRight');
    await tapKey('Enter');
    const out = await read();
    expect('out of the panel, and still in the world', !out.open && out.here, out);
    await game.pressable(page);
    await page.keyboard.press('Enter');
    expect('Enter with no panel open', await waitScene('Hub', 8000), await getActiveScenes());
    return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: `two points for ${before.money - after.money}, and to the Lab from the road alone` };
  }

  // What the arrows never light of all that a pointer can press, in the open panel of a scene
  // or, with none open, in the room of the Lab. From each plate every way, led there again by
  // the keys that found it. The keys are given to the scene itself, a few hundred to a panel.
  const unreached = (name) =>
    page.evaluate((name) => {
      const s = window.__game.scene.getScene(name);
      const press = (key) => {
        s.input.keyboard.emit(`keydown-${key}`);
        const ring = s.children.list.find((o) => o.depth === 103);
        return ring ? `${Math.round(ring.x)},${Math.round(ring.y)}` : 'no light';
      };
      s.input.emit('pointerdown', {});
      const first = press('DOWN');
      const paths = new Map([[first, []]]);
      let here = first;
      for (const [from, path] of paths)
        for (const key of ['DOWN', 'UP', 'LEFT', 'RIGHT']) {
          if (here !== from) {
            s.input.emit('pointerdown', {});
            here = press('DOWN');
            for (const k of path) here = press(k);
          }
          here = press(key);
          if (!paths.has(here)) paths.set(here, [...path, key]);
        }
      s.input.emit('pointerdown', {});
      const walk = (list) => list.flatMap((o) => (!o.visible || o.alpha < 0.5 ? [] : o.input?.enabled ? [o] : o.list ? walk(o.list) : []));
      const places = [...paths.keys()].map((p) => p.split(',').map(Number));
      const panel = s.dialogueContainer;
      const all = walk((panel ?? s.children).list).filter((o) => (o.type === 'Text' || o.type === 'Container' || (!panel && o.type === 'Rectangle')) && !String(o.text).startsWith('▼'));
      const at = (o) => [o.getBounds().centerX, o.getBounds().centerY];
      return { all: all.length, missed: all.filter((o) => !places.some(([x, y]) => Math.hypot(at(o)[0] - x, at(o)[1] - y) < 5)).map((o) => `${o.text ?? o.type} ${at(o)}`) };
    }, name);

  // Every guardian's panel in both games: whatever a pointer can press there, the arrows
  // reach, apart from the open heading of a list and the pins of a map.
  async function testKeysReach() {
    const problems = [];
    const desk = page;
    await wirePage();
    try {
      await page.goto(GAME_URL);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      let plates = 0;
      for (const extended of [false, true]) {
        await page.evaluate(async (extended) => {
          const { switchEdition } = await import('/src/data/edition.ts');
          const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
          await switchEdition(extended);
          const r = window.__game.registry;
          for (const [key, value] of Object.entries(finishedOriginal())) r.set(key, value);
          r.set('tutorialTipsEnabled', false);
          r.set('qumatessence', 500000);
          if (extended) r.set('ultraquantum', { ...r.get('ultraquantum'), told: ['gift'], walking: true, opened: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] });
        }, extended);
        await jumpToScene('Overworld', { world: 1, regenerate: true });
        if (!(await waitOverworldActive(1))) return { pass: false, detail: 'World 1 never opened' };
        await settle(4);
        const ids = await page.evaluate(async () => (await import('/src/scenes/OverworldScene.ts')).OverworldScene.guardianRoster().map((g) => g.id));
        for (const id of ids) {
          await page.evaluate(async (id) => {
            const { OverworldScene } = await import('/src/scenes/OverworldScene.ts');
            const s = window.__game.scene.getScene('Overworld');
            s.closeDialogue();
            OverworldScene.guardianRoster().find((g) => g.id === id).open(s);
          }, id);
          await settle(3);
          const missed = await unreached('Overworld');
          plates += missed.all;
          if (!missed.all || missed.missed.length) problems.push(`${id}${extended ? ' in the edition' : ''}: ${missed.all ? `never lit ${JSON.stringify(missed.missed)}` : 'no plate'}`);
        }
      }
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: `${plates} plates in twenty panels, all within reach of the arrows` };
    } finally {
      await page.evaluate(() => localStorage.clear()).catch(() => {});
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // The Lab on the keys alone: the door, every station with its panel and every guardian are
  // within reach, the light comes back to the station after its panel, and a setting is picked.
  async function testKeysLab() {
    const problems = [];
    const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);
    await resetRegistryOnly();
    await page.evaluate(async () => {
      const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
      const { PASSIVES } = await import('/src/data/passives.ts');
      const r = window.__game.registry;
      for (const [key, value] of Object.entries(finishedOriginal())) if (key !== 'ultraquantum') r.set(key, value);
      r.set('tutorialTipsEnabled', false);
      r.set('tutorialTipsSeen', ['lab']);
      r.set('passivesUnlocked', Object.values(PASSIVES).map((p) => p.id));
    });
    await jumpToScene('Hub', {});
    if (!(await waitScene('Hub'))) return { pass: false, detail: 'the Lab never opened' };
    await settle(6);
    const read = () =>
      page.evaluate(() => {
        const s = window.__game.scene.getScene('Hub');
        const ring = s.children.list.find((o) => o.depth === 103);
        const on = ring && [...s['stationButtons'], ...s['guardianPlates']].find((o) => Math.hypot(o.getBounds().centerX - ring.x, o.getBounds().centerY - ring.y) < 3);
        return { here: window.__game.scene.isActive('Hub'), open: !!s.dialogueContainer, on: on?.getData('roomName') ?? null, tier: window.__game.registry.get('difficultyTier') };
      });
    await game.pressable(page);
    await tapKey('Space');
    expect('Space with nothing lit', (await read()).here && !(await read()).open && !(await read()).on, await read());
    const room = await unreached('Hub');
    expect('the room', room.all >= 19 && !room.missed.length, room);
    const labels = await page.evaluate(() => window.__game.scene.getScene('Hub')['stationButtons'].slice(1).map((b) => b.getData('roomName')));
    expect('the stations', labels.length === 8, labels);
    // Each is lit by the arrows from the door, as a player would, and opened by Space.
    const goTo = async (name) => {
      await page.evaluate((name) => {
        const s = window.__game.scene.getScene('Hub');
        s.input.emit('pointerdown', {});
        const at = (o) => `${Math.round(o.getBounds().centerX)},${Math.round(o.getBounds().centerY)}`;
        const wanted = [...s['stationButtons'], ...s['guardianPlates']].find((o) => o.getData('roomName') === name);
        const press = (key) => {
          s.input.keyboard.emit(`keydown-${key}`);
          const ring = s.children.list.find((o) => o.depth === 103);
          return Math.hypot(ring.x - wanted.getBounds().centerX, ring.y - wanted.getBounds().centerY) < 3;
        };
        const ways = [['DOWN']];
        for (const way of ways) {
          s.input.emit('pointerdown', {});
          let there = false;
          for (const key of way) there = press(key);
          if (there || way.length > 6) return at(wanted);
          for (const key of ['DOWN', 'LEFT', 'RIGHT', 'UP']) ways.push([...way, key]);
        }
      }, name);
      return (await read()).on === name;
    };
    for (const name of labels) {
      if (!(await goTo(name))) {
        problems.push(`${name} is never lit`);
        continue;
      }
      await tapKey('Space');
      const open = await read();
      expect(`${name} opened by Space`, open.open && open.here, open);
      if (!open.open) continue;
      const inside = await unreached('Hub');
      expect(`the panel of ${name}`, inside.all && !inside.missed.length, inside);
      if (/Qumatex/.test(name)) {
        await lightUp('1T/1H');
        const filter = await tapKey('ArrowUp');
        const next = await tapKey('Space');
        expect('the filter pressed, and the light still on it', /^Type All/.test(filter) && /^Type /.test(next) && next !== filter, { filter, next });
        const row = await tapKey('ArrowDown');
        expect('from the filter to the list', row && row !== next, { next, row });
      }
      const out = (await lightUp(/Title Screen/.test(name) ? 'Stay' : 'Close', 'ArrowDown', 24)) || (await lightUp('Close', 'ArrowRight', 3));
      expect(`the way out of ${name}`, out, await keyLit());
      await tapKey('Enter');
      const back = await read();
      expect(`back from ${name}`, back.here && !back.open, back);
      if (back.open) await page.evaluate(() => window.__game.scene.getScene('Hub').closeDialogue());
    }
    await goTo('station Settings');
    await tapKey('Enter');
    await lightUp('B.Sc.');
    expect('a value of the settings', await lightUp('Ph.D.', 'ArrowRight', 3), await keyLit());
    await page.screenshot({ path: `${SHOT_DIR}/keys-settings.png` });
    const before = (await read()).tier;
    await tapKey('Space');
    const picked = await read();
    expect('the value picked, and the light still on it', picked.tier !== before && (await keyLit()) === 'Ph.D.', { before, picked, lit: await keyLit() });
    await lightUp('Close');
    await tapKey('Enter');
    expect('the light back on the station', (await read()).on === 'station Settings', await read());
    await goTo('guardian noether');
    await page.screenshot({ path: `${SHOT_DIR}/keys-lab.png` });
    await tapKey('Enter');
    expect('a guardian opened', (await read()).open, await read());
    await page.evaluate(() => window.__game.scene.getScene('Hub').closeDialogue());
    await settle(3);
    expect('the light back on the guardian', (await read()).on === 'guardian noether', await read());
    await goTo('station door');
    await tapKey('Space');
    expect('out by the door', await waitScene('Overworld', 8000), await getActiveScenes());
    return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: `${room.all} places in the room and the panels of ${labels.length} stations within reach, a setting picked, and out by the door` };
  }

  // A finger never sees the light, and on a tablet with a keyboard the first touch puts it out.
  async function testNoLightUnderAFinger() {
    return onPhone(async () => {
      const bad = await standInWorld(1);
      if (bad) return { pass: false, detail: bad };
      const problems = [];
      const open = async () => {
        await page.evaluate(async () => {
          const r = window.__game.registry;
          const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
          r.set('qumatessence', 5000);
          r.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
          const s = window.__game.scene.getScene('Overworld');
          s.closeDialogue();
          s.constructor['WORLD_GUARDIANS'][1].open(s);
        });
        await settle(4);
      };
      // Whether a light was there in any frame from now on.
      const watch = () =>
        page.evaluate(() => {
          const s = window.__game.scene.getScene('Overworld');
          window.__everLit = false;
          s.events.on('postupdate', () => (window.__everLit ||= s.children.list.some((o) => o.depth === 103)));
        });
      const tap = async (label) => {
        const b = (await game.buttons(page)).find((b) => b.text.startsWith(label));
        if (!b) return problems.push(`no "${label}"`);
        const at = await page.evaluate(({ x, y }) => {
          const c = window.__game.canvas.getBoundingClientRect();
          const size = window.__game.scale.gameSize;
          return { x: c.left + (x * c.width) / size.width, y: c.top + (y * c.height) / size.height };
        }, b);
        await game.pressable(page);
        await page.touchscreen.tap(at.x, at.y);
        await settle(3);
      };
      await open();
      await watch();
      await tap('▶ STATS');
      await tap('Raise ');
      if (await page.evaluate(() => window.__everLit)) problems.push('a light under a finger');
      const lit = await tapKey('ArrowDown');
      if (!lit || lit === 'nothing') problems.push('the keys light nothing on a tablet with a keyboard');
      await tap('Raise ');
      if (await keyLit()) problems.push(`a touch leaves the light on "${await keyLit()}"`);
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'none under a finger, and the keys of a tablet have one until the next touch' };
    });
  }

  // World 10 is laid out for the crystal the player is. Another form asks for a new map
  // only if its physics gives another shape, and a form tried in the Lab and changed back
  // leaves the map and the tile as they were. With no map in progress Enter still leads
  // out by the door.
  async function testWorld10Waits() {
    const bad = await standInWorld(10);
    if (bad) return { pass: false, detail: bad };
    const problems = [];
    const left = await page.evaluate(() => {
      const s = window.__game.scene.getScene('Overworld');
      const { x, y } = s['startTile'];
      const tile = [1, 2, 3, 4].map((n) => ({ x, y: y - n })).filter((t) => s['walkable'][t.y][t.x]).pop();
      s['playerTile'] = { ...tile };
      s['returnToHub']();
      return tile;
    });
    if (!(await waitScene('Hub'))) return { pass: false, detail: 'the Lab never opened' };
    const become = (name) =>
      page.evaluate(async (name) => {
        const { findMaterialByName, PLAYER_MATERIAL } = await import('/src/data/materials.ts');
        const hub = window.__game.scene.getScene('Hub');
        hub.applyPlayerForm(findMaterialByName(name) ?? PLAYER_MATERIAL);
        return hub['doorLabel']();
      }, name);
    const back = 'Back to The Devouring Mirror';
    const doors = [];
    for (const [name, door] of [['Iron', 'Enter The Devouring Mirror'], ['Magnesium Oxide', back], ['Silicon', back]]) {
      const label = await page.evaluate(async (label) => (await import('/src/i18n/index.ts')).sourceOf(label) ?? label, await become(name));
      doors.push(label);
      if (label !== door) problems.push(`as ${name} the door says "${label}"`);
    }
    await game.arrived(page);
    await game.pressable(page);
    await settle(2);
    await page.keyboard.press('Enter');
    if (!(await waitOverworldActive(10))) return { pass: false, detail: 'Enter did not lead back to World 10' };
    const tile = await playerTile();
    if (tile.x !== left.x || tile.y !== left.y) problems.push(`left World 10 on ${JSON.stringify(left)} and came back on ${JSON.stringify(tile)}`);

    // The line of the room after the last golem, and the door with nothing in progress.
    await page.evaluate(() => {
      window.__game.registry.remove('mapState');
      window.__game.registry.set('rivalDefeated', Object.fromEntries([...Array(10)].map((_, i) => [i + 1, true])));
    });
    await jumpToScene('Hub');
    if (!(await waitScene('Hub'))) return { pass: false, detail: 'the Lab never opened again' };
    const said = await page.evaluate(async () => {
      const { sourceOf } = await import('/src/i18n/index.ts');
      return window.__game.scene.getScene('Hub').children.list.filter((o) => typeof o.text === 'string').map((o) => sourceOf(o.text) ?? o.text);
    });
    if (!said.some((t) => t.startsWith('The Decoherence is stabilized'))) problems.push('after the ending the Lab still says that the Decoherence spreads');
    await game.pressable(page);
    await settle(2);
    await page.keyboard.press('Enter');
    if (!(await waitScene('Overworld'))) problems.push('Enter did nothing with no map in progress');
    return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: `the door said ${doors.join(', ')}, and the player came back on the same tile` };
  }

  // A battle fought by pressing the menu's own buttons: a basic move, then an
  // analytic one, whose question has to be answered before it lands.
  async function testBattleButtons() {
    await resetRegistryOnly();
    await page.evaluate(() => {
      const r = window.__game.registry;
      r.set('unlockedMoves', ['thermalFluctuation', 'tunnelStrike', 'skyfallBeam']);
      r.set('playerStats', { quantumness: 5, velocity: 30, correlation: 99999 });
      r.set('visitedWorlds', [1]);
    });
    await jumpToScene('Battle', { wild: { name: 'Test Foe', type: 'metal', color: 0x7a8a99, variant: 'shard', moves: ['tunnelStrike'] }, world: 1, attackMultiplier: 1, isRival: false });
    if (!(await waitScene('Battle'))) return { pass: false, detail: 'Battle scene never became active' };
    const done = [];
    for (const id of ['tunnelStrike', 'skyfallBeam']) {
      if ((await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return { pass: false, detail: `${id}: the turn never freed up` };
      const label = await page.evaluate((m) => {
        const s = window.__game.scene.getScene('Battle');
        s['opponentMaxHp'] = 99999;
        s['opponentHp'] = 99999;
        return s['moveButtonContent'](m).text;
      }, id);
      let press = await clickText([label], { wait: 1000 });
      // Analytic moves can sit on a later page of the menu.
      for (let i = 0; !press.clicked && !press.blocked && i < 4; i++) {
        await page.keyboard.press('ArrowRight');
        press = await clickText([label], { wait: 800 });
      }
      if (!press.clicked) return { pass: false, detail: `the menu's "${label}" could not be pressed: ${why(press)}` };
      if (id === 'skyfallBeam') {
        await settle();
        const asked = await page.evaluate(() => {
          const s = window.__game.scene.getScene('Battle');
          return { hidden: !s['moveMenu'].visible, hp: s['opponentHp'] };
        });
        if (!asked.hidden || asked.hp !== 99999) return { pass: false, detail: `an analytic move landed without its question (${JSON.stringify(asked)})` };
        // The answers are the only buttons left; the question takes none for
        // a moment after it opens (ui/pressGrace.ts).
        await sleep(400);
        const answers = await game.buttons(page);
        if (answers.length !== 2) return { pass: false, detail: `a question with ${answers.length} answers: ${JSON.stringify(answers.map((a) => a.text))}` };
        const answer = await clickText([answers[0].text]);
        if (!answer.clicked) return { pass: false, detail: `no answer could be pressed: ${why(answer)}` };
        // A wrong one leaves the right one lit, and that takes a press of its own.
        await game.pressable(page);
        const lit = await game.buttons(page);
        if (lit.length === 1) await clickText([lit[0].text]);
      }
      const hit = await until(() => window.__game.scene.getScene('Battle')['opponentHp'] < 99999, null, 60000);
      if (!hit) return { pass: false, detail: `"${label}" was pressed and dealt nothing` };
      done.push(label);
    }
    return { pass: true, detail: `pressed ${done.map((d) => `"${d}"`).join(', then ')}, the second through its question` };
  }

  // A Space held since before the fight ended leaves the summary standing, the
  // one screen that states the fight's physics; a fresh press closes it.
  async function testHeldSpaceKeepsSummary() {
    await resetRegistryOnly();
    await jumpToScene('Battle', { wild: { name: 'Test Foe', type: 'metal', color: 0x7a8a99, variant: 'shard', moves: ['tunnelStrike'] }, world: 1, attackMultiplier: 1, isRival: false });
    if (!(await waitScene('Battle')) || (await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return { pass: false, detail: 'the battle never offered a turn' };
    await page.keyboard.down('Space');
    await page.evaluate(() => {
      const s = window.__game.scene.getScene('Battle');
      s['playerMaxHp'] = s['playerHp'] = 99999;
      s['opponentHp'] = 1;
      s['playerAttack'](s['currentMoveIds'][0]);
    });
    if (!(await until(() => window.__game.scene.getScene('Battle')['battleOver'], null, 60000))) return { pass: false, detail: 'the battle did not end' };
    const over = await page.evaluate(() => window.__game.scene.getScene('Battle').time.now);
    // Held for twice the grace the summary gives itself, in game time.
    for (;;) {
      await page.keyboard.down('Space');
      if (!(await settle(1))) {
        await page.keyboard.up('Space');
        return { pass: false, detail: 'the game loop stopped under the summary' };
      }
      if (!(await getActiveScenes()).includes('Battle')) {
        await page.keyboard.up('Space');
        return { pass: false, detail: 'the held key closed the summary' };
      }
      if ((await page.evaluate(() => window.__game.scene.getScene('Battle').time.now)) - over > 800) break;
    }
    await page.keyboard.up('Space');
    if (!(await dismissBattleSummary())) return { pass: false, detail: 'a fresh press did not close the summary' };
    return { pass: true, detail: 'held through the summary, closed by a fresh press' };
  }

  // Space presses the bright button of a panel that is only read, once per press and not before
  // the grace is over, and it never chooses, answers or buys.
  async function testSpaceForOnlyButton() {
    const problems = [];
    const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);
    const panel = () =>
      page.evaluate(() => {
        const s = window.__game.scene.getScenes(true).find((s) => s.dialogueContainer);
        const walk = (list) => list.flatMap((o) => [o, ...(o.list ? walk(o.list) : [])]);
        return s ? walk(s.dialogueContainer.list).filter((o) => o.input?.enabled).map((o) => o.text) : null;
      });
    const press = async () => {
      await game.pressable(page);
      await page.keyboard.press('Space');
      await settle(3);
      return panel();
    };
    await resetRegistryOnly();
    await jumpToScene('Hub', {});
    if (!(await waitScene('Hub')) || !(await until(() => !!window.__game.scene.getScene('Hub').dialogueContainer))) return { pass: false, detail: 'the welcome never opened' };
    // Too early: the scene has just come up.
    await page.evaluate(async () => (await import('/src/ui/pressGrace.ts')).armPressGrace(3000));
    await page.keyboard.press('Space');
    await settle(3);
    expect('a press inside the grace', (await panel())?.join() === 'Got it', await panel());
    expect('the welcome', (await press()) === null, await panel());

    await jumpToScene('Overworld', { world: 1, regenerate: true });
    if (!(await waitOverworldActive(1))) return { pass: false, detail: 'World 1 never opened' };
    expect('the lore', (await panel())?.join() === 'Next ▶', await panel());
    // The key goes down once and stays down.
    await game.pressable(page);
    for (let i = 0; i < 6; i++) {
      await page.keyboard.down('Space');
      await sleep(120);
    }
    await page.keyboard.up('Space');
    expect('a held key turns one page', (await panel())?.join() === 'Onward', await panel());
    for (let i = 0; i < 5 && (await panel()); i++) await press();
    expect('the panels on coming in', (await panel()) === null, await panel());
    expect('still in World 1', (await getActiveScenes()).includes('Overworld'), await getActiveScenes());

    // Where something is chosen, answered or bought the key does nothing.
    const holds = async (what, open) => {
      const before = await page.evaluate(open);
      await settle(2);
      const had = await panel();
      const after = await press();
      const [money, scenes] = [await page.evaluate(() => window.__game.registry.get('qumatessence')), await getActiveScenes()];
      expect(what, had?.length > 1 && after?.join() === had.join() && money === before && scenes.includes('Overworld'), { had, after, before, money, scenes });
    };
    await holds('the last page of a taunt', () => {
      const s = window.__game.scene.getScene('Overworld');
      s.closeDialogue();
      s['renderRivalTauntPage'](s['getWorldRival'](), 'So.', 'Battle!', () => s['startBattle'](s['getWorldRival'](), 1, true));
      return window.__game.registry.get('qumatessence');
    });
    await holds('a question', async () => {
      const s = window.__game.scene.getScene('Overworld');
      s.closeDialogue();
      const { findMaterialByName } = await import('/src/data/materials.ts');
      window.__game.registry.set('tutorialTipsSeen', Object.keys((await import('/src/data/tutorial.ts')).TUTORIAL_TIPS));
      s['showEncounter'](findMaterialByName('Nickel Oxide'));
      return window.__game.registry.get('qumatessence');
    });
    await holds('a purchase', () => {
      const s = window.__game.scene.getScene('Overworld');
      s.closeDialogue();
      window.__game.registry.set('qumatessence', 5000);
      s.constructor['WORLD_GUARDIANS'][1].open(s);
      return 5000;
    });
    return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'the pages that are only read, one for each press, and no choice, answer or purchase' };
  }

  // Space in a steady rhythm goes through the pages at the entry of a world and stays in it: the
  // tile it is entered on is also the way out, and that is offered only to whoever turns to it.
  // Whoever came back over a pass crosses it again with Space at once.
  async function testSteadySpace() {
    const problems = [];
    const at = () =>
      page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        const on = window.__game.scene.isActive('Overworld');
        return { scene: on ? s.world : window.__game.scene.getScenes(true).map((q) => q.scene.key).join(), panel: on && s['dialogueActive'], offer: on && s['gatePrompt'].visible ? s['gatePrompt'].text : null };
      });
    const enter = async (world) => {
      await resetRegistryOnly();
      if (world > 1) await page.evaluate(() => window.__game.registry.set('rivalDefeated', { 1: true }));
      await jumpToScene('Overworld', { world, regenerate: true });
      return waitOverworldActive(world);
    };
    const mash = async () => {
      let [pages, quiet] = [0, 0];
      for (let i = 0; i < 40 && quiet < 5; i++) {
        const { scene, panel } = await at();
        if (typeof scene !== 'number') break;
        if (panel) [pages, quiet] = [pages + 1, 0];
        else quiet++;
        await page.keyboard.press('Space');
        await sleep(620);
      }
      return pages;
    };
    for (const world of [1, 2]) {
      if (!(await enter(world))) return { pass: false, detail: `World ${world} never opened` };
      const pages = await mash();
      const now = await at();
      if (now.scene !== world || now.panel || !pages) problems.push(`a steady Space at the entry of World ${world} ends in ${JSON.stringify(now)} after ${pages} presses on pages`);
      else if (now.offer) problems.push(`on arrival World ${world} offers "${now.offer}"`);
    }
    if (problems.length) return { pass: false, detail: problems.join(' | ') };

    // Away from the way back and onto it again.
    const walk = async (key, there) => {
      await page.keyboard.down(key);
      await until((there) => (window.__game.scene.getScene('Overworld')['gateAtPlayer']() === 'backward') === there, there, 5000);
      await page.keyboard.up(key);
      await until(() => !window.__game.scene.getScene('Overworld')['moving'], null, 5000);
      await settle(2);
    };
    await walk('ArrowUp', false);
    await walk('ArrowDown', true);
    const { offer } = await at();
    if (!/^Press Space to go back/.test(offer ?? '')) problems.push(`on the way back the offer reads ${offer}`);
    await game.pressable(page);
    await page.keyboard.press('Space');
    if (!(await waitOverworldActive(1))) return { pass: false, detail: [...problems, 'Space does not take the way back'].join(' | ') };
    await resolveOverworldDialogue(15);
    await game.pressable(page);
    await page.keyboard.press('Space');
    if (!(await waitOverworldActive(2))) problems.push(`back at the pass of World 1 Space does not cross it: ${JSON.stringify(await at())}`);

    // From a won fight at a pass Space stops there, until it has rested.
    if (!(await enter(1))) return { pass: false, detail: 'World 1 never opened for the pass' };
    await resolveOverworldDialogue(15);
    await page.evaluate(() => window.__game.registry.set('rivalDefeated', { 1: true }));
    await jumpToScene('Overworld', { world: 1, regenerate: true, enterFrom: 'goal', afterBattle: true, won: true });
    if (!(await waitOverworldActive(1))) return { pass: false, detail: 'World 1 never came back from the fight' };
    await mash();
    const stays = await at();
    if (stays.scene !== 1 || !/^Click here to cross/.test(stays.offer ?? '')) problems.push(`after a won fight a steady Space ends in ${JSON.stringify(stays)}`);
    else {
      const rested = await until(() => /^Press Space to cross/.test(window.__game.scene.getScene('Overworld')['gatePrompt'].text), null, 6000);
      await page.keyboard.press('Space');
      // The story of the freed world comes on the way over.
      await until(() => window.__game.scene.getScene('Overworld')['dialogueActive'], null, 5000);
      await resolveOverworldDialogue(5);
      if (!rested || !(await waitOverworldActive(2))) problems.push(`after a won fight and a pause Space does not cross: ${JSON.stringify(await at())}`);
    }
    return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'a steady Space stays in Worlds 1 and 2, at the pass of a won fight too, and takes the way back of whoever turns to it' };
  }

  // The first thing that a world offers is not the way back. That comes when the player turns
  // toward it, in World 1 at the south end of the shore, two steps behind the first tile, and
  // goes with the next step forward. The way to the Lab stands in the corner all the time. With the keys,
  // and with the arrows on the screen of a phone and a tablet, on both roads.
  async function testTurnsBack(touch = false) {
    const problems = [];
    const at = () =>
      page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        return { offer: s['gatePrompt'].visible ? s['gatePrompt'].text.replace(/\s+/g, ' ') : null, lab: s['labHint'].visible && s['labHint'].alpha > 0, y: s['playerTile'].y - s['startTile'].y };
      });
    // One press long enough for a step, where there is ground for it.
    const press = async (way) => {
      if (!touch) await page.keyboard.down(way === 'down' ? 'ArrowDown' : 'ArrowUp');
      const finger = touch && (await page.evaluate((way) => {
        const flat = (list) => list.flatMap((o) => [o, ...(o.list ? flat(o.list) : [])]);
        const s = window.__game.scene.getScene('Overworld');
        const [first, ...rest] = flat(s.children.list).filter((o) => o.type === 'Rectangle' && o.input && o.width === 62).map((o) => o.getBounds());
        const box = rest.reduce((a, b) => ((way === 'down' ? b.centerY > a.centerY : b.centerY < a.centerY) ? b : a), first);
        const canvas = window.__game.canvas.getBoundingClientRect();
        return { x: canvas.left + (box.centerX * canvas.width) / 854, y: canvas.top + (box.centerY * canvas.height) / 480 };
      }, way));
      if (touch) await page.touchscreen.touchStart(finger.x, finger.y);
      await until((dy) => window.__game.scene.getScene('Overworld')['facesBack'] === dy > 0, way === 'down' ? 1 : -1, 5000);
      await until(() => window.__game.scene.getScene('Overworld')['moving'], null, 400);
      if (touch) await page.touchscreen.touchEnd();
      else await page.keyboard.up(way === 'down' ? 'ArrowDown' : 'ArrowUp');
      await until(() => !window.__game.scene.getScene('Overworld')['moving'], null, 5000);
      await settle(3);
    };
    const takes = touch ? 'Tap here' : 'Press Space';
    for (const [world, back] of [[1, 'the Lab'], [2, 'The Mean Fields']]) {
      await resetRegistryOnly();
      if (world > 1) await page.evaluate(() => window.__game.registry.set('rivalDefeated', { 1: true }));
      await jumpToScene('Overworld', { world, regenerate: true });
      if (!(await waitOverworldActive(world))) return { pass: false, detail: `World ${world} never opened` };
      await resolveOverworldDialogue(15);
      await settle(3);
      const first = await at();
      if (first.offer || !first.lab || first.y !== 0) problems.push(`on arrival World ${world} shows ${JSON.stringify(first)}`);
      await press('down');
      if (world === 1) {
        const near = await at();
        if (near.offer) problems.push(`one step behind the first tile World 1 shows ${JSON.stringify(near)}`);
        await press('down');
      }
      const turned = await at();
      if (turned.offer !== `${takes} to go back to ${back}` || turned.y < 0) problems.push(`whoever turns around in World ${world} reads ${JSON.stringify(turned)}`);
      await press('up');
      const on = await at();
      if (on.offer || !on.lab) problems.push(`after a step forward World ${world} shows ${JSON.stringify(on)}`);
      await press('down');
      if (!(await at()).offer) problems.push(`the way back of World ${world} does not come a second time`);
      await game.pressable(page);
      const box = await page.evaluate(() => {
        const { centerX: x, centerY: y } = window.__game.scene.getScene('Overworld')['gatePrompt'].getBounds();
        const canvas = window.__game.canvas.getBoundingClientRect();
        return { x: canvas.left + (x * canvas.width) / 854, y: canvas.top + (y * canvas.height) / 480 };
      });
      if (touch) await page.touchscreen.tap(box.x, box.y);
      else if (world === 1) await page.keyboard.press('Space');
      else await page.mouse.click(box.x, box.y);
      if (!(world === 1 ? await waitScene('Hub') : await waitOverworldActive(1))) return { pass: false, detail: [...problems, `the way back of World ${world} is not taken`].join(' | ') };
      if (world === 1) continue;
      // At the far end of the world before, the way on is offered at once.
      await resolveOverworldDialogue(15);
      await settle(3);
      const far = await at();
      if (far.offer !== `${takes} to cross into The Periodic Desert`) problems.push(`back at the far end of World 1 stands ${JSON.stringify(far)}`);
    }
    return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'nothing leads back on arrival, turning around does, and the way on is there at the far end' };
  }

  // =====================================================================
  // Test 7: every panel the Lab opens, at one text size
  // =====================================================================
  // All nine stations and all ten guardians, opened by a press on the room
  // itself: each has to open, stay inside the canvas, and close by the button
  // a player would use. The save is a rich one, since a panel is at its
  // longest late in the game.
  async function openRichLab(fontScale) {
    await resetRegistryOnly();
    await page.evaluate(async (fontScale) => {
      const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
      const { MOVES, WORLD_CRYSTALS, compatibleMoves } = await import('/src/data/materials.ts');
      const { PASSIVES } = await import('/src/data/passives.ts');
      const r = window.__game.registry;
      const worlds = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
      r.set('fontScale', fontScale);
      r.set('qumatessence', 123456);
      r.set('visitedWorlds', worlds);
      r.set('worldLoreSeen', worlds);
      r.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
      r.set('rivalDefeated', Object.fromEntries(worlds.map((w) => [w, true])));
      r.set('unlockedMoves', Object.keys(MOVES));
      r.set('passivesUnlocked', Object.keys(PASSIVES));
      const met = new Map(Object.values(WORLD_CRYSTALS).flat().map((m) => [m.name, { name: m.name, type: m.type }]));
      r.set('discoveredMaterials', [...met.values()]);
      // The form that hosts the most, since the moves and the classes on offer
      // are the ones the player's form can carry.
      const hosts = Object.values(WORLD_CRYSTALS).flat();
      r.set('playerForm', hosts.reduce((a, b) => (compatibleMoves(b).length > compatibleMoves(a).length ? b : a)));
      r.set('defeatedMaterials', [...met.values()]);
      r.set('metGuardians', Object.values(window.__game.scene.getScene('Overworld').constructor['WORLD_GUARDIANS']).map((g) => g.id));
    }, fontScale);
    // Phaser keeps one instance of a scene, and with it the page and the row
    // each panel was left on by the test before.
    await page.evaluate(() => {
      const hub = window.__game.scene.getScene('Hub');
      hub.shopTab = 'moves';
      for (const k of Object.keys(hub)) {
        if (/Page$|SelectedIndex$/.test(k)) hub[k] = 0;
        else if (/Preview$|SelectedId$/.test(k)) hub[k] = null;
      }
    });
    await jumpToScene('Hub');
    if (!(await waitScene('Hub'))) return false;
    return settle();
  }
  async function testLabPanels(fontScale) {
    if (!(await openRichLab(fontScale))) return { pass: false, detail: 'the Lab never opened' };

    // What can be pressed in the room: the stations' labels and the plates
    // behind the guardians. The door leaves the room, and Title Screen's own
    // panel is opened but not confirmed.
    const spots = await page.evaluate(() => {
      const s = window.__game.scene.getScene('Hub');
      const door = s['doorLabel']();
      const out = [];
      for (const o of s.children.list) {
        if (!o.input || !o.input.enabled || !o.visible) continue;
        const b = o.getBounds();
        if (typeof o.text === 'string') {
          if (o.text !== door && o._text !== door) out.push({ name: o.text, x: b.centerX, y: b.centerY });
        } else if (o.type === 'Rectangle') out.push({ name: `guardian at ${Math.round(b.centerX)},${Math.round(b.centerY)}`, x: b.centerX, y: b.centerY });
      }
      return out;
    });
    const problems = [];
    const opened = [];
    for (const spot of spots) {
      await game.pressable(page);
      await page.mouse.click(spot.x, spot.y);
      if (!(await until(() => !!window.__game.scene.getScene('Hub').dialogueContainer, null, 4000))) {
        problems.push(`${spot.name}: a press opened nothing`);
        continue;
      }
      await settle(2);
      const over = await game.panelOverflow(page);
      if (over.length) {
        problems.push(`${spot.name}: ${over.join(', ')}`);
        await page.screenshot({ path: `${SHOT_DIR}/fail-lab-panel-${fontScale}-${spot.name.replace(/\W+/g, '-')}.png` });
      }
      const shut = await clickText(['Close', 'Farewell', 'Got it', 'Cancel', 'Stay', 'Back'], { wait: 1500 });
      const closed = shut.clicked && (await until(() => !window.__game.scene.getScene('Hub').dialogueContainer, null, 3000));
      if (!closed) {
        problems.push(`${spot.name}: did not close (${shut.clicked ? `"${shut.clicked}" pressed` : why(shut)})`);
        await page.evaluate(() => window.__game.scene.getScene('Hub').closeDialogue());
      }
      opened.push(spot.name);
      await settle(1);
    }
    if (spots.length < 18) problems.push(`only ${spots.length} things to press in the room, expected eight stations and ten guardians`);
    if (problems.length) return { pass: false, detail: problems.join(' | ') };
    return { pass: true, detail: `${opened.length} panels opened, fit and closed at text size ${fontScale}` };
  }

  // Every row of every list in those panels, and every page of every list: the
  // detail pane beside a row is laid out for that row's own text, so one long
  // chapter overflows while the panel's first page fits. A row or a page turn
  // redraws the panel at once, so the whole walk is done inside the page.
  // Only the left column and the page turns are pressed: a row there selects,
  // and what spends or changes something sits in the pane on the right.
  // With each list on one page (`young`) a panel is as tall as its tallest row, and not as the
  // screen. Its way out stands still there too while one goes through the rows.
  async function testEveryRow(fontScale, young = false) {
    if (!(await openRichLab(fontScale))) return { pass: false, detail: 'the Lab never opened' };
    if (young) {
      await page.evaluate(async () => {
        const { WORLD_CRYSTALS } = await import('/src/data/materials.ts');
        const r = window.__game.registry;
        const met = WORLD_CRYSTALS[1].slice(0, 4).map((m) => ({ name: m.name, type: m.type }));
        r.set('defeatedMaterials', met);
        r.set('discoveredMaterials', met);
        r.set('unlockedMoves', ['phononBeam', 'tunnelStrike', 'skyfallBeam', 'spinScreening']);
        r.set('moveLevels', { tunnelStrike: 2 });
        r.set('passivesUnlocked', r.get('passivesUnlocked').slice(0, 2));
      });
    }
    await game.installDrawnBounds(page);
    const r = await page.evaluate(async ({ W, H }) => {
      const hub = window.__game.scene.getScene('Hub');
      const { LAB_STATIONS } = await import('/src/scenes/panels/hubStations.ts');
      const { SETTINGS_CATEGORIES } = await import('/src/data/settings.ts');
      const { inPressGrace } = await import('/src/ui/pressGrace.ts');
      // A list takes no press in the moment after the panel before it has closed.
      const press = async (o) => {
        while (inPressGrace()) await new Promise((done) => setTimeout(done, 20));
        o.emit('pointerdown', { id: 0 });
      };
      const guardians = Object.values(window.__game.scene.getScene('Overworld').constructor['WORLD_GUARDIANS']);
      const panels = [
        ['Qumatex', () => hub['showMaterialdex']()],
        ...LAB_STATIONS.filter((st) => st.label !== 'Settings').map((st) => [st.label, () => st.onClick(hub)]),
        ...guardians.map((g) => [g.id, () => g.open(hub)]),
      ];
      // Its options set something wherever they stand, so of the Settings only
      // the categories are walked.
      const settings = LAB_STATIONS.find((st) => st.label === 'Settings');
      const LEAVES = /^(Close|Farewell|Cancel)/;
      const TURNS = /^(◀|▶|◀ Prev|Next ▶)$/;
      const all = (list, out = []) => {
        for (const o of list) {
          if (!o.visible || o.alpha === 0) continue;
          if (o.list) all(o.list, out);
          else if (typeof o.getBounds === 'function' && o.type !== 'Graphics' && (o.text === undefined || String(o.text).trim())) out.push(o);
        }
        return out;
      };
      const drawn = () => (hub.dialogueContainer ? all(hub.dialogueContainer.list) : []);
      const rows = () => drawn().filter((o) => o.input && o.input.enabled && o.text !== undefined && !LEAVES.test(o.text) && !TURNS.test(o.text) && o.getBounds().centerX < W * 0.36);
      const problems = [];
      let seen = 0;
      const measure = (where) => {
        seen++;
        for (const o of drawn()) {
          const b = window.__drawnBounds(o);
          if (b.left < -0.5 || b.top < -0.5 || b.right > W + 0.5 || b.bottom > H + 0.5) {
            problems.push(`${where}: ${o.text ? `"${String(o.text).slice(0, 30)}"` : o.type} reaches ${[b.left, b.top, b.right, b.bottom].map(Math.round)}`);
            return;
          }
        }
        for (const fault of window.__wayOutFaults()) problems.push(`${where}: ${fault}`);
        const frame = drawn().find((o) => o.constructor.name === 'PanelFrame');
        return frame ? Math.round(frame.y + frame.height / 2) : 0;
      };
      const counts = {};
      for (const [name, open] of panels) {
        open();
        const from = seen;
        const pages = new Set();
        const arrows = new Set();
        for (let turn = 0; turn < 60; turn++) {
          const labels = rows().map((o) => o.text);
          const key = labels.join('|');
          if (pages.has(key)) break;
          pages.add(key);
          // Where the panel ends, by the rows it shows: a heading opens another list.
          const ends = {};
          const note = (end) => (ends[rows().map((o) => o.text.replace(/^[▶▼▾] /, '')).join('|')] ??= new Set()).add(end);
          note(measure(`${name}, page ${turn + 1}`));
          // Read again after every press, which may have changed the list.
          const done = new Set();
          for (;;) {
            const row = rows().find((o) => !done.has(o.text));
            if (!row) break;
            const label = row.text;
            done.add(label);
            await press(row);
            if (!hub.dialogueContainer) {
              problems.push(`${name}: the row "${label}" closed the panel`);
              open();
            }
            note(measure(`${name}, "${label}"`));
          }
          for (const at of Object.values(ends)) if (at.size > 1) problems.push(`${name}, page ${turn + 1}: its lower edge moves between ${[...at]}`);
          const next = drawn().find((o) => o.input && o.input.enabled && /^(▶|Next ▶)$/.test(o.text ?? ''));
          if (!next) break;
          if (next.getBounds().centerX < W * 0.36) arrows.add(Math.round(next.y));
          await press(next);
        }
        // Under two headings a list has another height, by the number of its rows.
        if (arrows.size > (name === 'noether' ? 2 : 1)) problems.push(`${name}: its arrows stand at ${[...arrows]}, not in one place`);
        counts[name] = seen - from;
        hub.closeDialogue();
      }
      for (const { id } of SETTINGS_CATEGORIES) {
        hub.settingsCategory = id;
        settings.onClick(hub);
        measure(`Settings, ${id}`);
        hub.closeDialogue();
      }
      return { problems, seen, counts };
    }, { W: CANVAS_W, H: CANVAS_H });
    if (r.problems.length) return { pass: false, detail: `${r.problems.length} of ${r.seen}: ${r.problems.slice(0, 8).join(' | ')}` };
    if (young) return { pass: true, detail: `${r.seen} rows of short lists, with the way out in one place, at text size ${fontScale}: ${JSON.stringify(r.counts)}` };
    // Well under what each list holds today, far over what one page shows.
    const FLOORS = { Qumatex: 65, Story: 40, Tutorial: 16, dresselhaus: 55, anderson: 55, majorana: 10, feynman: 10, bloch: 9, noether: 8, landau: 8, sklodowskaCurie: 8, kondo: 4, franklin: 5 };
    const short = Object.entries(FLOORS).filter(([name, least]) => !(r.counts[name] >= least));
    if (short.length) return { pass: false, detail: `lists that were not walked to the end: ${short.map(([name, least]) => `${name} ${r.counts[name]} of ${least}`).join(', ')}` };
    return { pass: true, detail: `${r.seen} rows and pages fit at text size ${fontScale}: ${JSON.stringify(r.counts)}` };
  }

  // What one has stays in sight where it is spent. Anderson's panel in the full texts leaves the
  // least room for it, with an impurity already doped in.
  async function testBalanceStays() {
    const seen = [];
    for (const scale of [1.5, 2]) {
      if (!(await openRichLab(scale))) return { pass: false, detail: 'the Lab never opened' };
      const hidden = await page.evaluate(async () => {
        const r = window.__game.registry;
        r.set('storyLength', 'detailed');
        r.set('andersonDopant', 'Nickel Oxide');
        const hub = window.__game.scene.getScene('Hub');
        const out = [];
        for (const g of Object.values(window.__game.scene.getScene('Overworld').constructor['WORLD_GUARDIANS'])) {
          g.open(hub);
          for (let n = 0; n < 3; n++) await new Promise((done) => window.__game.events.once('postrender', done));
          if (!hub.tokenText.visible) out.push(g.id);
          hub.closeDialogue();
        }
        return out;
      });
      if (hidden.length) return { pass: false, detail: `the counter is hidden at text size ${scale} over ${hidden.join(', ')}` };
      seen.push(scale);
    }
    return { pass: true, detail: `the counter stands clear over ten guardians at text sizes ${seen.join(' and ')}` };
  }

  // A purchase, from the press to the save: Raise a stat at Noether's.
  async function testPurchase() {
    const bad = await standInWorld(1);
    if (bad) return { pass: false, detail: bad };
    await page.evaluate(() => {
      const r = window.__game.registry;
      r.set('qumatessence', 5000);
      r.set('tutorialTipsSeen', [...r.get('tutorialTipsSeen'), 'noether', 'guardian']);
      const s = window.__game.scene.getScene('Overworld');
      s.constructor['WORLD_GUARDIANS'][1].open(s);
    });
    const read = () =>
      page.evaluate(() => {
        const r = window.__game.registry;
        const stored = JSON.parse(localStorage.getItem('qm-rpg-save-story-v1') || '{}');
        const sum = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);
        return { tokens: r.get('qumatessence'), stats: sum(r.get('playerStats')), savedTokens: stored.qumatessence, savedStats: sum(stored.playerStats) };
      });
    const before = await read();
    if (!(await offers(['Raise ']))) {
      // The moves and the stats are two folding sections of one panel.
      await clickText(['▶ STATS'], { wait: 2000 });
    }
    const buy = await clickText(['Raise '], { wait: 3000 });
    if (!buy.clicked) return { pass: false, detail: `no stat to raise at Noether's: ${why(buy)}` };
    await settle();
    const after = await read();
    // Without the price the press is answered on the balance, and nothing is bought.
    const poor = await page.evaluate(() => window.__game.registry.get('qumatessence'));
    await page.evaluate(() => {
      const s = window.__game.scene.getScene('Overworld');
      window.__game.registry.set('qumatessence', 0);
      s.closeDialogue();
      s.constructor['WORLD_GUARDIANS'][1].open(s);
    });
    const tooDear = await clickText(['Raise '], { wait: 3000 });
    const answered = await page.evaluate(() => {
      const s = window.__game.scene.getScene('Overworld');
      return s.tweens.isTweening(s.tokenText);
    });
    const kept = await read();
    if (!tooDear.clicked || !answered || kept.stats !== after.stats) return { pass: false, detail: `a press without the price: ${JSON.stringify({ pressed: tooDear.clicked, answered, stats: kept.stats })}` };
    await page.evaluate((n) => window.__game.registry.set('qumatessence', n), poor);
    if (after.stats !== before.stats + 1 || !(after.tokens < before.tokens)) return { pass: false, detail: `"${buy.clicked}": ${JSON.stringify(before)} -> ${JSON.stringify(after)}` };
    if (after.savedTokens !== after.tokens || after.savedStats !== after.stats) return { pass: false, detail: `bought but not saved: ${JSON.stringify(after)}` };
    return { pass: true, detail: `"${buy.clicked}" cost ${before.tokens - after.tokens}, and the save holds it` };
  }

  // What an attack is worth stands over its price, and what a level gives over what it takes, in
  // the numbers that the menu of a fight shows.
  async function testWorthBeforePrice() {
    if (!(await openRichLab(1))) return { pass: false, detail: 'the Lab never opened' };
    const wrong = await page.evaluate(async () => {
      const { MOVES, getPlayerMaterial, quasiparticleLabel } = await import('/src/data/materials.ts');
      const { MOVE_LEVEL_MULTIPLIERS } = await import('/src/data/balance.ts');
      const { percentage } = await import('/src/i18n/index.ts');
      const hub = window.__game.scene.getScene('Hub');
      const r = window.__game.registry;
      const guardians = Object.values(window.__game.scene.getScene('Overworld').constructor['WORLD_GUARDIANS']);
      const walk = (list) => list.flatMap((o) => [...(typeof o.text === 'string' ? [o.text] : []), ...(o.list ? walk(o.list) : [])]);
      const texts = (id) => {
        hub.closeDialogue();
        guardians.find((g) => g.id === id).open(hub);
        return walk(hub.dialogueContainer.list);
      };
      const out = [];
      const wants = (who, all, line) => all.some((t) => t.startsWith(line)) || out.push(`${who} does not say "${line}" but ${all.slice(-4).join(' / ')}`);
      const power = (id, level = 0) => Math.round(MOVES[id].power * MOVE_LEVEL_MULTIPLIERS[level]);
      r.set('playerForm', null);
      r.set('moveLevels', {});
      const silicon = getPlayerMaterial(r).name;
      r.set('unlockedMoves', ['phononBeam']);
      wants(`Noether to ${silicon}`, texts('noether'), `${quasiparticleLabel('electron')} carrier. Power ${power('tunnelStrike')}.`);
      for (const [id, move] of [['landau', 'skyfallBeam'], ['sklodowskaCurie', 'ultimateMeteor']]) wants(id, texts(id), `Power ${power(move)}.`);
      r.set('unlockedMoves', ['tunnelStrike']);
      wants('Feynman', texts('feynman'), `Power ${power('tunnelStrike')} now, ${power('tunnelStrike', 1)} at "Double".`);
      r.set('moveLevels', { tunnelStrike: 1 });
      wants('Feynman at Double', texts('feynman'), `Power ${power('tunnelStrike', 1)} now, ${power('tunnelStrike', 2)} at "Triple".`);
      r.set('unlockedMoves', ['spinScreening']);
      wants('Feynman on a cloud', texts('feynman'), `Effect ${percentage(0.5)} now, ${percentage(0.62)} at "Double".`);
      hub.closeDialogue();
      return out;
    });
    return wrong.length ? { pass: false, detail: wrong.join(' | ') } : { pass: true, detail: 'the power of an attack and of the next level, in the numbers of a fight' };
  }

  // Feynman's panel comes up again with a line on how the streak went. It is fullest there, at a
  // middle tier and at the largest text, so real streaks are missed and answered in both languages.
  async function testAfterStreak() {
    const problems = [];
    try {
      for (const lang of ['en', 'fi']) {
        await page.evaluate(async (lang) => (await import('/src/i18n/index.ts')).chooseLanguage(lang), lang);
        if (!(await openRichLab(2))) return { pass: false, detail: 'the Lab never opened' };
        for (const move of ['ultimateMeteor', 'anomalousCloud']) {
          for (const [tier, right] of [[0, true], [1, false], [1, true], [2, false]]) {
            const said = await page.evaluate(
              async ({ move, tier, right }) => {
                const { inPressGrace } = await import('/src/ui/pressGrace.ts');
                const { ANALYTIC_QUESTIONS } = await import('/src/data/quiz.ts');
                const { stripMath } = await import('/src/ui/mathtext.ts');
                const { MOVE_LEVEL_STREAKS } = await import('/src/data/balance.ts');
                const { showFeynmanPanel } = await import('/src/scenes/panels/feynman.ts');
                const hub = window.__game.scene.getScene('Hub');
                const r = window.__game.registry;
                hub.closeDialogue();
                r.set('storyLength', 'detailed');
                r.set('unlockedMoves', [move]);
                r.set('moveLevels', { [move]: tier });
                r.set('carriedMoveLevels', { [move]: tier });
                showFeynmanPanel(hub);
                const plates = () => hub.dialogueContainer.list.filter((o) => o.input?.enabled && typeof o.text === 'string');
                const press = async (plate) => {
                  while (inPressGrace()) await new Promise((done) => setTimeout(done, 20));
                  plate.emit('pointerdown', { id: 0 });
                };
                await press(plates().find((o) => o.text.startsWith('Level to')));
                for (let n = 0; n < (right ? MOVE_LEVEL_STREAKS[tier + 1] : 1); n++) {
                  // The wrong option of one question can be the right one of another, and then the
                  // prompt tells them apart.
                  const bare = (text) => stripMath(text ?? '').replace(/\s+/g, '');
                  const texts = hub.dialogueContainer.list.map((o) => bare(o.text));
                  const alike = ANALYTIC_QUESTIONS.filter((q) => texts.includes(bare(q.correct)) && texts.includes(bare(q.incorrect)));
                  const asked = alike.find((q) => texts.includes(bare(q.prompt))) ?? alike[0];
                  if (!asked) return `no question among ${texts.join(' / ')}`;
                  await press(plates().find((o) => bare(o.text) === bare(right ? asked.correct : asked.incorrect)));
                }
                // The right answer stands lit until it is pressed.
                if (!right) await press(plates()[0]);
                return hub.dialogueContainer.list.some((o) => typeof o.text === 'string' && /^(Not right at|All \d right)/.test(o.text)) ? '' : 'no line on how it went';
              },
              { move, tier, right }
            );
            const where = `${move} ${right ? 'raised from' : 'missed at'} tier ${tier} in ${lang}`;
            if (said) problems.push(`${where}: ${said}`);
            await settle(2);
            problems.push(...(await game.panelOverflow(page)).map((o) => `${where}: ${o}`), ...(await phoneFaultsIf(where)));
          }
        }
      }
    } finally {
      await page.evaluate(async () => (await import('/src/i18n/index.ts')).chooseLanguage('en'));
    }
    return problems.length ? { pass: false, detail: `${problems.length}: ${problems.slice(0, 6).join(' | ')}` } : { pass: true, detail: 'the panel stays on the screen after a streak, missed or answered, in English and Finnish' };
  }

  // The tips that name a key: a phone reads of its arrows and no key, a computer of its keys, and
  // one with the arrows on screen, such as a laptop with a touchscreen, of both. In the popup and
  // at the Tutorial station.
  async function testTipsOnEveryDevice() {
    const problems = [];
    const LAPTOP = { width: 1280, height: 720, hasTouch: true, isMobile: false };
    for (const [device, shape, keys, arrows] of [['a computer', { width: 1280, height: 720 }, true, false], ['a laptop with a touchscreen', LAPTOP, true, true], ['a phone', PHONE, false, true]]) {
      // English comes last below, since the pages of one browser share the language.
      const run = await onPhone(async () => {
        // A screen that is touched is a phone's to the emulation, and a laptop has a mouse too.
        if (shape === LAPTOP) {
          await page.evaluate(() => {
            const asks = window.matchMedia.bind(window);
            window.matchMedia = (query) => (/pointer|hover/.test(query) ? { matches: false, addEventListener() {}, removeEventListener() {} } : asks(query));
          });
        }
        const read = await page.evaluate(async () => {
          const { tipBodyFor, visibleTutorialPages } = await import('/src/data/tutorial.ts');
          const r = window.__game.registry;
          r.set('superpositionMode', true);
          const station = visibleTutorialPages(r);
          r.set('superpositionMode', false);
          return ['controls', 'goal'].flatMap((id) => [
            ...['brief', 'detailed'].map((length) => [id, length, tipBodyFor(id, length, r)]),
            [id, 'at the station', station.find((p) => p.id === id).body],
          ]);
        });
        for (const [id, where, body] of read) {
          if (/\b(Enter|Space|arrow keys)\b/i.test(body) !== keys) problems.push(`${device}, ${id} ${where}: ${keys ? 'no key' : 'a key'} in "${body.slice(0, 80)}"`);
          if (id === 'controls' && /bottom left corner/.test(body) !== arrows) problems.push(`${device}, ${id} ${where}: ${arrows ? 'nothing' : 'a word'} of the arrows on screen`);
        }
        await jumpToScene('Overworld', { world: 1, regenerate: true });
        if (!(await waitScene('Overworld'))) return { pass: false, detail: `World 1 never opened on ${device}` };
        await settle(4);
        for (const lang of ['fi', 'en']) for (const scale of [1, 2]) for (const length of ['brief', 'detailed']) {
          await page.evaluate(async ({ lang, scale, length }) => {
            await (await import('/src/i18n/index.ts')).chooseLanguage(lang);
            const s = window.__game.scene.getScene('Overworld');
            const r = window.__game.registry;
            s.closeDialogue();
            for (const [key, value] of Object.entries({ fontScale: scale, storyLength: length, tutorialTipsSeen: [], tutorialTipsEnabled: true })) r.set(key, value);
            s['showTutorialTip']('controls');
          }, { lang, scale, length });
          await settle(2);
          problems.push(...(await game.panelOverflow(page)).map((o) => `${device}, ${lang} ${length} at ${scale}: ${o}`));
        }
        return { pass: true };
      }, shape);
      if (!run.pass) return run;
    }
    return problems.length ? { pass: false, detail: `${problems.length}: ${problems.slice(0, 6).join(' | ')}` } : { pass: true, detail: 'keys on a computer, arrows on a phone, both on a laptop with a touchscreen' };
  }

  // The welcome of the Lab in both modes, both lengths, both languages and the smallest and
  // largest text: it says what the Lab is, and a long one goes on over pages and is not set smaller.
  async function testWelcome() {
    await resetRegistryOnly();
    await jumpToScene('Hub', {});
    if (!(await waitScene('Hub'))) return { pass: false, detail: 'the Lab never opened' };
    await settle(4);
    const problems = [];
    // The smallest text of a phone is the middle one, since a smaller one is not for its screen.
    const smallest = (await page.evaluate(() => navigator.maxTouchPoints > 0)) ? 1.5 : 1;
    for (const lang of ['fi', 'en']) for (const superposition of [false, true]) for (const length of ['detailed', 'brief']) for (const scale of [smallest, 2]) {
      const where = `${superposition ? 'Superposition' : 'Story'} Mode, ${lang} ${length} at ${scale}`;
      // The Lab is built again for another language as soon as no panel is open, so the welcome waits
      // for it. From the closing of a panel to the opening of the next one no frame may go by.
      await page.evaluate(async (lang) => {
        await (await import('/src/i18n/index.ts')).chooseLanguage(lang);
        window.__game.scene.getScene('Hub').closeDialogue();
      }, lang);
      await settle(4);
      if (!(await waitScene('Hub'))) return { pass: false, detail: `${where}: the Lab never came back in this language` };
      await page.evaluate(async ({ superposition, length, scale }) => {
        const { tipBodyFor, TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
        const { showTipPopup } = await import('/src/scenes/panels/tipPopup.ts');
        const s = window.__game.scene.getScene('Hub');
        s.closeDialogue();
        for (const [key, value] of Object.entries({ fontScale: scale, storyLength: length, tutorialTipsSeen: [], tutorialTipsEnabled: true })) window.__game.registry.set(key, value);
        // The save stays in its own slot.
        window.__game.registry.set('superpositionMode', superposition);
        const body = tipBodyFor('lab', length, window.__game.registry);
        window.__game.registry.set('superpositionMode', false);
        if (superposition) showTipPopup(s, TUTORIAL_TIPS.lab.title, body.split('\n\n'));
        else s['maybeShowLabTip']();
      }, { superposition, length, scale });
      let read = '';
      for (let n = 1; ; n++) {
        await settle(2);
        problems.push(...(await game.panelOverflow(page)).map((o) => `${where}, page ${n}: ${o}`), ...(await phoneFaultsIf(`${where}, page ${n}`)));
        const now = await page.evaluate(async () => {
          const { tr } = await import('/src/i18n/index.ts');
          const texts = window.__game.scene.getScene('Hub').dialogueContainer.list.filter((o) => typeof o.text === 'string');
          const [title, button, body] = [texts[0], texts.find((o) => o.input), texts.find((o) => !o.input && o !== texts[0])];
          return { text: tr(body.text), px: parseFloat(body.style.fontSize), title: parseFloat(title.style.fontSize), last: button.text };
        });
        read += `${now.text} `;
        if (now.px < (now.title * 12) / 16 - 1) problems.push(`${where}, page ${n}: the text is set down to ${now.px} px`);
        await page.evaluate(async () => {
          const { inPressGrace } = await import('/src/ui/pressGrace.ts');
          while (inPressGrace()) await new Promise((done) => setTimeout(done, 20));
          window.__game.scene.getScene('Hub').dialogueContainer.list.find((o) => o.input).emit('pointerdown', { id: 0 });
        });
        if (!(await page.evaluate(() => !!window.__game.scene.getScene('Hub').dialogueContainer))) break;
        if (n > 5) return { pass: false, detail: `${where}: the welcome never ends` };
      }
      read = read.replace(/\s+/g, ' ');
      for (const words of lang === 'en' ? ['mind palace', 'cool and quiet, and it feels like home'] : ['muistipalatsi', 'viileä ja hiljainen, ja se tuntuu kodilta']) if (!read.includes(words)) problems.push(`${where}: no '${words}' in "${read}"`);
    }
    return problems.length ? { pass: false, detail: `${problems.length}: ${problems.slice(0, 6).join(' | ')}` } : { pass: true, detail: 'it says what the Lab is in both modes, on pages that fit, in English and Finnish' };
  }

  // Every chapter of the Story station, with everything reached, at each text size in English
  // and Finnish. All are set in one size. One that does not fit under its picture goes on over
  // further pages with the same picture, cut between sentences and between paragraphs where
  // that takes no more pages, and one that fits has no arrows.
  const REACH_ALL = `(async () => {
    await (await import('/src/data/edition.ts')).switchEdition(true);
    const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
    const r = window.__game.registry;
    for (const [key, value] of Object.entries(finishedOriginal())) r.set(key, value);
    r.set('ultraquantum', { ...r.get('ultraquantum'), opened: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], finished: true });
    r.set('tutorialTipsEnabled', false);
  })()`;
  async function testStoryPages() {
    try {
      await page.evaluate(REACH_ALL);
      await jumpToScene('Hub', {});
      if (!(await waitScene('Hub'))) return { pass: false, detail: 'the Lab never opened' };
      await game.pressable(page);
      await settle(6);
      const problems = [];
      const counts = [];
      const touch = await page.evaluate(() => navigator.maxTouchPoints > 0);
      for (const lang of ['en', 'fi']) for (const scale of [1, 1.5, 2]) {
        const where = `${lang} at ${scale}`;
        // The Lab is drawn anew in another language, and takes no press for a moment after that.
        await page.evaluate(async (lang) => {
          window.__game.scene.getScene('Hub').closeDialogue();
          await (await import('/src/i18n/index.ts')).chooseLanguage(lang);
        }, lang);
        await page.waitForFunction((lang) => window.__game.scene.isActive('Hub') && window.__game.scene.getScene('Hub').drawnIn === lang, { timeout: 10000 }, lang);
        await game.pressable(page);
        const walk = await page.evaluate(
          async ({ lang, scale, W, H }) => {
            const { tr } = await import('/src/i18n/index.ts');
            window.__game.registry.set('fontScale', scale);
            const { storyLogIndex } = await import('/src/data/storyLog.ts');
            const { showStoryLog } = await import('/src/scenes/panels/hubStations.ts');
            const hub = window.__game.scene.getScene('Hub');
            // Everything is open in Ultraposition Mode, and the save stays in its own slot.
            const { setUltraposition } = await import('/src/data/edition.ts');
            window.__game.registry.set('superpositionMode', true);
            setUltraposition(true);
            const rows = storyLogIndex(window.__game.registry);
            const flat = (list) => list.flatMap((o) => [o, ...(o.list ? flat(o.list) : [])]);
            const right = () => flat(hub.dialogueContainer.list).filter((o) => typeof o.text === 'string' && o.getBounds().centerX > W * 0.4);
            const arrow = (sign) => right().find((o) => o.text === sign && o.input?.enabled);
            // A text ends over the row of Close, which the arrows share.
            const foot = () => right().find((o) => o.text === 'Close').getBounds().top - 10;
            const plain = (text) => text.replace(/\s+/g, ' ').trim();
            const press = (o) => o.emit('pointerdown', { id: 0 });
            // What was pressed or closed holds the next press off for a moment (ui/pressGrace.ts),
            // which is over at once where it is set by a clock that is behind.
            performance.now = () => Performance.prototype.now.call(performance) - (/armPressGrace/.test(new Error().stack) ? 1000 : 0);
            const problems = [];
            const long = [];
            let chapters = 0;
            for (const [i, row] of rows.entries()) {
              if (row.empty) continue;
              hub.closeDialogue();
              hub.storySelectedIndex = i;
              showStoryLog(hub);
              for (const [v, chapter] of (row.versions ?? [row.entry]).entries()) {
                const name = `${row.entry.number}${row.versions ? `/${v + 1}` : ''}`;
                const tab = right().filter((o) => o.input?.enabled && o.getBounds().left > W / 2 + 360)[v];
                if (row.versions?.length > 1 && !tab) {
                  problems.push(`${name}: has no tab, of ${right().map((o) => o.text.slice(0, 20))}`);
                  continue;
                }
                if (tab) press(tab);
                if (!(row.versions ? chapter : row).reached) problems.push(`${name}: is not reached`);
                const whole = tr(chapter.body);
                const read = [];
                const places = new Set();
                let at;
                for (let n = 0; n < 9; n++) {
                  const body = right().find((o) => !o.input && o.style.wordWrapWidth > 400 && o.style.fontStyle !== 'bold' && !/^\d\/\d$/.test(o.text));
                  const plate = flat(hub.dialogueContainer.list).find((o) => o.type === 'Container' && o.list.some((r) => r.type === 'Rectangle' && r.width === 452 || r.type === 'Image') && Math.abs(o.getBounds().centerX - body.getBounds().centerX) < 4);
                  at = { y: body.y, height: body.height, line: body.getWrappedText().length, px: parseInt(body.style.fontSize, 10), spacing: body.lineSpacing, on: arrow('▶'), back: arrow('◀') };
                  read.push(body._text);
                  places.add(`${Math.round(body.y)}, ${plate ? Math.round(plate.getBounds().top) : 'no picture'}, ${at.on ? Math.round(at.on.getBounds().top) : 'no arrows'}`);
                  if (body.getBounds().bottom > foot() + 0.5) problems.push(`${name}, page ${n + 1}: the text ends at ${Math.round(body.getBounds().bottom)} and its room at ${Math.round(foot())}`);
                  if (!!at.on !== !!at.back || (at.on && (at.back.alpha < 1) !== (n === 0))) problems.push(`${name}, page ${n + 1}: the arrow back`);
                  if (at.px !== (scale === 1 ? 12 : 15)) problems.push(`${name}, page ${n + 1}: set in ${at.px} px`);
                  if (!at.on || at.on.alpha < 1) break;
                  press(at.on);
                }
                if (places.size > 1 || /no picture/.test([...places])) problems.push(`${name}: the text, the picture and the arrows stand at ${[...places].join(' and ')}`);
                if (plain(read.join(' ')) !== plain(whole)) problems.push(`${name}: reads "${plain(read.join(' ')).slice(0, 60)}"`);
                chapters += 1;
                if (read.length === 1) {
                  if (at.on) problems.push(`${name}: arrows under one page`);
                  continue;
                }
                long.push(name);
                const probe = hub.add.text(0, 0, '', { fontSize: `${at.px}px`, align: 'center', wordWrap: { width: 452 }, lineSpacing: at.spacing });
                const size = (text) => [probe.setText(text).height, probe.getWrappedText().length];
                if (size(whole)[0] <= foot() - at.y) problems.push(`${name}: fits on one page and has ${read.length}`);
                if (read.some((text) => size(text)[1] < 2)) problems.push(`${name}: a page of one line`);
                if (read.some((text) => !/[.!?]["”)]*$/.test(text))) problems.push(`${name}: cut inside a sentence`);
                const between = (cut) => whole.includes(`${read[cut]}\n`);
                const parts = whole.split('\n\n');
                const room = foot() - at.y;
                const clean = read.length === 2 && parts.some((_, n) => n && [parts.slice(0, n), parts.slice(n)].every((half) => size(half.join('\n\n'))[0] <= room && size(half.join('\n\n'))[1] > 1));
                if (clean && !between(0)) problems.push(`${name}: cut inside a paragraph`);
                probe.destroy();
              }
            }
            // A question of one line over an answer that fills a page is never left alone on its own.
            const { pagesOfParagraphs } = await import('/src/ui/text.ts');
            const probe = hub.add.text(0, 0, '', { fontSize: '15px', align: 'center', wordWrap: { width: 452 }, lineSpacing: 5 });
            const answer = Array.from({ length: 6 }, () => 'A spin turns, and its neighbor feels it and turns.').join(' ');
            const room = probe.setText(answer).height;
            const cut = pagesOfParagraphs(probe, `And the Lab?\n\n${answer}`, room, room);
            if (cut.length !== 2 || cut[0] === 'And the Lab?') problems.push(`a made-up chapter has a page of one line, "${cut[0].slice(0, 30)}" of ${cut.length}`);
            probe.destroy();
            // The next chapter begins on its first page, and a long one is left open.
            const first = rows.findIndex(({ entry, versions }) => long.includes(versions ? `${entry.number}/${versions.length}` : entry.number));
            hub.closeDialogue();
            if (first >= 0) {
              hub.storySelectedIndex = first;
              hub.storyPage = 0;
              showStoryLog(hub);
              press(arrow('▶'));
              const list = flat(hub.dialogueContainer.list).filter((o) => o.input?.enabled && typeof o.text === 'string' && /^\d+\.\d/.test(o.text));
              const other = list.find((o) => long.includes(o.text.split(' ')[0]) && o.text.split(' ')[0] !== rows[first].entry.number);
              if (other) {
                press(other);
                if (arrow('◀').alpha === 1) problems.push(`${other.text}: opened on the second page`);
              }
              hub.closeDialogue();
              hub.storySelectedIndex = first;
              showStoryLog(hub);
            }
            setUltraposition(false);
            window.__game.registry.set('superpositionMode', false);
            delete performance.now;
            return { problems, long, chapters, open: first >= 0 };
          },
          { lang, scale, W: CANVAS_W, H: CANVAS_H }
        );
        problems.push(...walk.problems.map((p) => `${where}: ${p}`));
        counts.push(`${where} ${walk.long.length}`);
        if (walk.chapters < 80) problems.push(`${where}: only ${walk.chapters} chapters`);
        if (!walk.open) continue;
        await settle(2);
        problems.push(...(await game.panelOverflow(page)).map((o) => `${where}: ${o}`));
        // The smallest text of a phone is the middle one, since a smaller one is not for its screen.
        if (scale > 1) problems.push(...(await phoneFaultsIf(where)));
        if (touch || scale !== 1.5) continue;
        const reach = await unreached('Hub');
        if (!reach.all || reach.missed.length) problems.push(`${where}: no arrow key leads to ${reach.missed.join(', ')}`);
        const pageShown = () => page.evaluate(() => {
          const flat = (list) => list.flatMap((o) => [o, ...(o.list ? flat(o.list) : [])]);
          return flat(window.__game.scene.getScene('Hub').dialogueContainer?.list ?? []).filter((o) => /^\d\/\d$/.test(o.text)).map((o) => o.text).join();
        });
        await tapKey('ArrowDown');
        if (!(await lightUp('▶', 'ArrowRight', 4))) problems.push(`${where}: the arrow on is never lit`);
        const lit = await tapKey('Space');
        const second = await pageShown();
        if (lit !== '◀') problems.push(`${where}: on the last page the light goes to ${lit}`);
        await tapKey('Space');
        const back = await pageShown();
        if (!/2\/\d/.test(second) || !/1\/\d/.test(back)) problems.push(`${where}: Space turned to ${second} and back to ${back}`);
      }
      return problems.length ? { pass: false, detail: `${problems.length}: ${problems.slice(0, 8).join(' | ')}` } : { pass: true, detail: `one size for all, and chapters on more than one page: ${counts.join(', ')}` };
    } finally {
      await page.evaluate(async () => {
        window.__game.registry.set('superpositionMode', false);
        (await import('/src/data/edition.ts')).setUltraposition(false);
        await (await import('/src/i18n/index.ts')).chooseLanguage('en');
        await (await import('/src/data/edition.ts')).switchEdition(false);
      });
    }
  }

  // Anderson dopes a crystal in for free where it opens a channel or is paid for, which is
  // what his tip says.
  async function testFreeImpurity() {
    await resetRegistryOnly();
    await jumpToScene('Hub', {});
    await waitScene('Hub');
    await settle(4);
    const rows = (host, paid = []) =>
      page.evaluate(
        async ([host, paid]) => {
          const { showAndersonPanel } = await import('/src/scenes/panels/anderson.ts');
          const s = window.__game.scene.getScene('Hub');
          s.closeDialogue();
          window.__game.registry.set('andersonUnlockedHosts', paid);
          s.andersonSelection = host;
          showAndersonPanel(s);
          const walk = (list) => list.flatMap((o) => [...(typeof o.text === 'string' ? [o.text] : []), ...(o.list ? walk(o.list) : [])]);
          const texts = walk(s.dialogueContainer.list);
          s.closeDialogue();
          return texts.some((text) => text.startsWith(`Dope in ${host} (free)`));
        },
        [host, paid]
      );
    const got = [await rows('Graphene'), await rows('Gallium Nitride'), await rows('Gallium Nitride', ['Gallium Nitride'])];
    if (got.join() !== 'true,false,true') return { pass: false, detail: `a free row for one that opens a channel, one that opens none, and the same one paid for: ${got}` };
    const tip = await page.evaluate(async () => (await import('/src/data/tutorial.ts')).TUTORIAL_TIPS.hostDoping.body);
    if (!/offered when the impurity opens a channel that you lack, or when you have already paid for it/.test(tip)) return { pass: false, detail: 'the tip does not say when an impurity is free' };
    return { pass: true, detail: 'free where it opens a channel and once it is paid for, as the tip says' };
  }

  // =====================================================================
  // Test 8: the save, field by field
  // =====================================================================
  // Every field of defaultSave has to be written by persistFromRegistry (the
  // two lists are kept by hand, and a field missing from the second is lost at
  // the next reload), come back through loadSave, and, when its stored value
  // is damaged, fall back alone without taking the rest of the run with it.
  async function testSaveFields() {
    await resetRegistryOnly();
    const r = await page.evaluate(async () => {
      const save = await import('/src/data/save.ts');
      const settings = await import('/src/data/settings.ts');
      const materials = await import('/src/data/materials.ts');
      const KEY = 'qm-rpg-save-story-v1';
      const reg = window.__game.registry;
      const problems = [];
      const base = save.defaultSave(false);
      const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
      const store = (o) => localStorage.setItem(KEY, JSON.stringify(o));

      // 1. Written: a mark set in the registry under each name reaches the slot.
      for (const [k, v] of Object.entries(base)) reg.set(k, v);
      const marks = {};
      for (const [k, v] of Object.entries(base)) {
        if (k === 'superpositionMode') continue;
        marks[k] =
          typeof v === 'number' ? v + 1 : typeof v === 'boolean' ? !v : typeof v === 'string' ? `mark-${k}` : Array.isArray(v) ? [`mark-${k}`] : { mark: k };
        reg.set(k, marks[k]);
      }
      save.persistFromRegistry(reg);
      const written = JSON.parse(localStorage.getItem(KEY) || '{}');
      for (const k of Object.keys(marks)) {
        if (!(k in written)) problems.push(`${k} is in defaultSave but persistFromRegistry never writes it`);
        else if (!same(written[k], marks[k])) problems.push(`${k} was written as ${JSON.stringify(written[k]).slice(0, 60)}, not as the registry had it`);
      }

      // 2. Read back: a save with progress loads as it was stored.
      // Every field holds something its default is not, so one that loadSave
      // drops shows; a field added to the save needs a value here.
      const other = (presets, value) => presets.find((p) => p.value !== value).value;
      const [crystal, second] = materials.WORLD_CRYSTALS[2];
      const move = Object.keys(materials.MOVES)[0];
      const values = {
        qumatessence: 4242,
        unlockedMoves: Object.keys(materials.MOVES).slice(0, 5),
        playerHp: base.playerHp + 7,
        rivalDefeated: { 1: true, 2: true },
        epoch: 2,
        epochUnlocked: 3,
        clearedEpoch: 2,
        epochProgress: { 1: { rivalDefeated: { 1: true }, visitedWorlds: [1, 2] } },
        discoveredMaterials: [{ name: crystal.name, type: crystal.type }],
        defeatedMaterials: [{ name: second.name, type: second.type }],
        playerStats: Object.fromEntries(Object.entries(base.playerStats).map(([k, v]) => [k, v + 3])),
        visitedWorlds: [1, 2, 3],
        playerForm: materials.WORLD_CRYSTALS[10][0],
        metGuardians: ['noether'],
        tutorialTipsSeen: ['encounter'],
        worldLoreSeen: [1, 2],
        storyBeatsSeen: [1],
        encounterDensity: other(settings.DENSITY_PRESETS, base.encounterDensity),
        fontScale: other(settings.FONT_SCALE_PRESETS, base.fontScale),
        musicStyle: other(settings.MUSIC_STYLE_PRESETS, base.musicStyle),
        musicVolume: other(settings.MUSIC_VOLUME_PRESETS, base.musicVolume),
        sfxVolume: other(settings.SFX_VOLUME_PRESETS, base.sfxVolume),
        difficultyTier: other(settings.DIFFICULTY_TIER_PRESETS, base.difficultyTier),
        worldSize: other(settings.WORLD_SIZE_PRESETS, base.worldSize),
        touchControls: other(settings.TOUCH_CONTROLS_PRESETS, base.touchControls),
        tutorialTipsEnabled: !base.tutorialTipsEnabled,
        storyScreensEnabled: !base.storyScreensEnabled,
        storyLength: other(settings.STORY_LENGTH_PRESETS, base.storyLength),
        kondoActiveMove: 'spinScreening',
        passivesUnlocked: ['a'],
        activePassivesByOwner: { Silicon: ['a'] },
        passiveSlotsByOwner: { Silicon: 2 },
        moveClassTuning: { [move]: 'phonon' },
        ultimateClassesUnlocked: { [move]: ['phonon'] },
        rival9Type: 'metal',
        andersonDopant: crystal.name,
        blochUnlockedWorlds: [2],
        dresselhausUnlockedCrystals: [crystal.name],
        andersonUnlockedHosts: [crystal.name],
        majoranaUnlockedResults: ['a'],
        moveLevels: { [move]: 2 },
        carriedMoveLevels: { [move]: 1 },
        ultraquantum: {
          meter: 12, coherence: 3, epoch: 2, unlocked: 3, epochs: { 1: { rivalDefeated: { 5: true }, visitedWorlds: [5], passed: [5] } }, opened: [1], upgraded: [move], normal: [move], levels: { [move]: 2 }, carried: { [move]: 0 }, essence: { phonon: 3 },
          crystals: [crystal.name], forms: [crystal.name], impurities: [crystal.name], form: crystal.name, impurity: crystal.name,
          walking: true, away: { rivalDefeated: { 4: true }, visitedWorlds: [4] }, passed: [1], told: ['gift'], tips: ['meter'], fallen: [2],
          met: true, finished: true, winner: { crystal: crystal.name, dopant: crystal.name }, land: { x: 4, y: 7, inside: true }, permanent: true, portals: 'on', recipes: ['a'],
        },
      };
      for (const [k, v] of Object.entries(base)) {
        if (k !== 'superpositionMode' && (!(k in values) || same(values[k], v))) problems.push(`${k} has no value of its own in this test`);
      }
      const run = { ...base, ...values };
      const schemaVersion = written.schemaVersion;
      store({ ...run, schemaVersion });
      const back = save.loadSave(false);
      for (const k of Object.keys(run)) if (!same(back[k], run[k])) problems.push(`${k} came back as ${JSON.stringify(back[k]).slice(0, 60)}`);

      // 3. One damaged field at a time.
      let damaged = 0;
      for (const [k, v] of Object.entries(base)) {
        if (k === 'superpositionMode') continue;
        for (const junk of [null, 'junk', 7, [], {}, true]) {
          const kind = (x) => (Array.isArray(x) ? 'array' : x === null ? 'null' : typeof x);
          if (kind(junk) === kind(v) || (v === null && kind(junk) === kind(values[k]))) continue;
          damaged++;
          store({ ...run, schemaVersion, [k]: junk });
          let got;
          try {
            got = save.loadSave(false);
          } catch (e) {
            problems.push(`${k}=${JSON.stringify(junk)}: loadSave threw ${e.message}`);
            continue;
          }
          // A default of null says nothing about what the field may hold.
          if (v !== null && kind(got[k]) !== kind(v)) problems.push(`${k}=${JSON.stringify(junk)} was taken as it stood`);
          if (k !== 'qumatessence' && got.qumatessence !== 4242) problems.push(`${k}=${JSON.stringify(junk)} lost the rest of the run`);
        }
      }

      // 4. A slot the browser refuses to write lasts until the page goes.
      localStorage.clear();
      const setItem = Storage.prototype.setItem;
      Storage.prototype.setItem = () => {
        throw new Error('quota');
      };
      try {
        for (const [k, v] of Object.entries(base)) reg.set(k, v);
        reg.set('qumatessence', 777);
        save.persistFromRegistry(reg);
        const kept = save.loadSave(false).qumatessence;
        if (kept !== 777) problems.push(`with storage refused, the session's progress came back as ${kept}`);
      } finally {
        Storage.prototype.setItem = setItem;
        save.clearSave(false);
        reg.reset();
      }
      return { problems, fields: Object.keys(base).length, damaged };
    });
    if (r.problems.length) return { pass: false, detail: r.problems.join(' | ') };
    return { pass: true, detail: `${r.fields} fields written and read back, ${r.damaged} damaged values each fell back alone, refused storage kept the session` };
  }

  // With a storage that is almost full the run is what stays, both when the copy of the
  // original run takes the last room (`first`), when the run grows after it (`later`), and
  // when the room is held by the copy of the other slot (`other`). A copy of the other slot
  // is left alone as long as the slot's own is enough.
  async function testFullStorage() {
    const r = await page.evaluate(async ([slot, otherSlot]) => {
      const save = await import('/src/data/save.ts');
      const { newProgress } = await import('/src/data/edition.ts');
      const reg = window.__game.registry;
      const [copy, otherCopy] = [slot, otherSlot].map((s) => `${s}-before-ultraquantum`);
      const store = (values, into = slot) => {
        for (const [k, v] of Object.entries(values)) reg.set(k, v);
        save.persistFromRegistry(reg);
        const { qumatessence, ultraquantum } = JSON.parse(localStorage.getItem(into));
        const [own, other] = [copy, otherCopy].map((k) => localStorage.getItem(k) !== null);
        return { stored: qumatessence, met: !!ultraquantum, copy: own, otherCopy: other };
      };
      // Another page of the same address leaves room for this many characters.
      const fill = (room) => {
        let pad = '';
        for (let step = 2 ** 23; step >= 1; step /= 2) {
          try {
            localStorage.setItem('another-page', pad + 'x'.repeat(step));
            pad += 'x'.repeat(step);
          } catch {}
        }
        localStorage.setItem('another-page', pad.slice(0, pad.length - room));
      };
      const got = {};
      try {
        for (const [when, more, later] of [['first', 100, {}], ['later', 1500, { told: Array(200).fill('page') }]]) {
          reg.reset();
          localStorage.clear();
          localStorage.setItem(otherCopy, '{}');
          store({ ...save.defaultSave(false), qumatessence: 100 });
          fill(localStorage.getItem(slot).length + copy.length + more);
          const met = store({ ultraquantum: newProgress(), qumatessence: 200 });
          got[when] = [met, store({ ultraquantum: { ...newProgress(), ...later }, qumatessence: 300 })];
        }
        reg.reset();
        localStorage.clear();
        store({ ...save.defaultSave(false), qumatessence: 100 });
        store({ ultraquantum: newProgress() });
        reg.reset();
        const before = store({ ...save.defaultSave(true), superpositionMode: true, qumatessence: 5 }, otherSlot);
        fill(20);
        got.other = [before, store({ qumatessence: 777, tutorialTipsSeen: Array(20).fill('page') }, otherSlot)];
        // More than the storage of the browser holds: nothing is gained by taking a copy away.
        reg.reset();
        localStorage.clear();
        localStorage.setItem(otherCopy, '{}');
        store({ ...save.defaultSave(false), qumatessence: 100 });
        store({ ultraquantum: newProgress() });
        got.never = store({ qumatessence: 400, tutorialTipsSeen: ['x'.repeat(2 ** 23)] });
      } finally {
        localStorage.clear();
        save.clearSave(false);
        save.clearSave(true);
        reg.reset();
      }
      return got;
    }, [STORY_SLOT, 'qm-rpg-save-superposition-v1']);
    const kept = (s, qumatessence, copy) => s.stored === qumatessence && s.met && s.copy === copy && s.otherCopy;
    if (!kept(r.first[0], 200, false) || !kept(r.first[1], 300, false)) return { pass: false, detail: `the copy of the original run took the room of the run: ${JSON.stringify(r.first)}` };
    if (!kept(r.later[0], 200, true) || !kept(r.later[1], 300, false)) return { pass: false, detail: `the run that grew was not saved beside the copy: ${JSON.stringify(r.later)}` };
    const [before, grown] = r.other;
    if (!before.copy || before.stored !== 5 || grown.stored !== 777 || grown.copy) return { pass: false, detail: `the copy of the other slot kept the room of the run: ${JSON.stringify(r.other)}` };
    if (!kept(r.never, 100, true)) return { pass: false, detail: `the copies went though the run did not fit without them: ${JSON.stringify(r.never)}` };
    return { pass: true, detail: 'the run is written each time, and the copies of the originals give their room back, the own one first' };
  }

  // What a player of Superposition Mode sets aside stays set aside: the
  // impurity removed at Anderson's and the last of Franklin's passives, over a
  // reload and the way into a world and back.
  async function testSuperpositionEmptied() {
    const boot = await testBootScenario('superposition', () =>
      page.evaluate(async () => {
        const save = await import('/src/data/save.ts');
        const r = window.__game.registry;
        localStorage.clear();
        for (const [k, v] of Object.entries(save.defaultSave(true))) r.set(k, v);
        r.set('superpositionMode', true);
        r.set('andersonDopant', null);
        r.set('activePassivesByOwner', { franklin: [] });
        save.persistFromRegistry(r);
      })
    );
    if (!boot.pass) return boot;
    const read = () =>
      page.evaluate(() => {
        const r = window.__game.registry;
        return { mode: r.get('superpositionMode'), dopant: r.get('andersonDopant'), active: r.get('activePassivesByOwner')?.franklin };
      });
    const kept = (s) => s.mode === true && s.dopant === null && Array.isArray(s.active) && s.active.length === 0;
    const inLab = await read();
    if (!kept(inLab)) return { pass: false, detail: `after a reload the Lab found ${JSON.stringify(inLab)}` };
    await jumpToScene('Overworld', { world: 1, regenerate: true });
    if (!(await waitOverworldActive(1))) return { pass: false, detail: 'Overworld never active' };
    const inWorld = await read();
    if (!kept(inWorld)) return { pass: false, detail: `entering a world made it ${JSON.stringify(inWorld)}` };
    return { pass: true, detail: 'no impurity and no passive, after a reload and in a world' };
  }

  // What a save of Superposition Mode was before it began where a finished Story Mode stands,
  // and what the player had chosen in it.
  async function testOldSuperposition() {
    const problems = await page.evaluate(async () => {
      // As the original game reads it. With the edition on, the two roads change places.
      await (await import('/src/data/edition.ts')).switchEdition(false);
      const save = await import('/src/data/save.ts');
      const { newProgress } = await import('/src/data/edition.ts');
      const slot = 'qm-rpg-save-superposition-v1';
      const all = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
      const problems = [];
      const fell = (worlds) => Object.fromEntries(worlds.map((w) => [w, true]));
      const load = (fields) => {
        localStorage.setItem(slot, JSON.stringify({ ...save.defaultSave(false), superpositionMode: true, storyScreensEnabled: false, visitedWorlds: all, schemaVersion: 5, ...fields }));
        return save.loadSave(true);
      };
      // How many rivals have fallen in each of the three epochs.
      const gates = (s) => [1, 2, 3].map((epoch) => Object.keys((epoch === s.epoch ? s : s.epochProgress[epoch])?.rivalDefeated ?? {}).length).join();
      const expect = (what, got, want) => JSON.stringify(got) === JSON.stringify(want) || problems.push(`${what}: ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);

      let s = load({ qumatessence: 4242, rivalDefeated: fell([1, 2]), playerForm: { name: 'Niobium', type: 'superconductor', color: 1, variant: 'cubic', moves: [] }, andersonDopant: null, carriedMoveLevels: { tunnelStrike: 1 } });
      expect('an old save that never left Epoch 1', [s.epoch, s.epochUnlocked, gates(s), s.worldLoreSeen.length, s.storyBeatsSeen.length], [3, 3, '10,10,10', 10, 10]);
      expect('what the old save owned', [s.qumatessence, s.playerForm.name, s.andersonDopant, s.carriedMoveLevels.tunnelStrike], [4242, 'Niobium', null, 1]);
      s = load({ epoch: 2, epochUnlocked: 2, rivalDefeated: fell([1]), epochProgress: { 1: { rivalDefeated: fell([4]), visitedWorlds: all } } });
      expect('the epoch that was chosen', [s.epoch, s.epochUnlocked, gates(s), Object.keys(s.epochProgress)], [2, 3, '10,10,10', ['1', '3']]);
      s = load({ clearedEpoch: 1, rivalDefeated: fell([1, 2, 3, 5, 6, 7, 8, 9, 10]) });
      expect('a golem that was stood up again', [s.epoch, gates(s), !!s.rivalDefeated[4]], [1, '9,10,10', false]);
      s = load({ storyScreensEnabled: true, worldLoreSeen: [1, 2] });
      expect('the texts ahead of somebody who reads them', [s.worldLoreSeen, gates(s)], [[1, 2], '10,10,10']);
      // On the ultraquantum road, as the edition writes it and as it wrote it before.
      const quantum = { ...newProgress(), walking: true };
      const road = { rivalDefeated: fell([1, 2, 3]), visitedWorlds: [1, 2, 3, 4] };
      s = load({ rivalDefeated: fell([7]), ultraquantum: { ...quantum, away: road, aside: { lists: {}, tables: {}, singles: {} } } });
      expect('the ultraquantum road of an old save', [gates(s), s.ultraquantum.away, s.ultraquantum.epoch], ['10,10,10', road, 1]);
      s = load({ ...road, ultraquantum: { ...quantum, away: { rivalDefeated: fell([7]), visitedWorlds: all } } });
      expect('the road in the fields of an older save', [Object.keys(s.rivalDefeated).length, Object.keys(s.ultraquantum.away.rivalDefeated).length, s.epoch], [3, 10, 3]);
      // Once: what is written after that stays as it is.
      s = load({ rivalDefeated: fell([1]), epoch: 1, schemaVersion: undefined, ...JSON.parse(JSON.stringify({ epochProgress: 'damaged' })) });
      expect('an old save with a damaged field', gates(s), '10,10,10');
      const registry = { table: { ...s, rivalDefeated: fell([1, 2]) }, get: (key) => registry.table[key] };
      save.persistFromRegistry(registry);
      expect('the same save read again', Object.keys(save.loadSave(true).rivalDefeated).length, 2);
      localStorage.setItem('qm-rpg-save-story-v1', JSON.stringify({ ...save.defaultSave(false), rivalDefeated: fell([1]), schemaVersion: 5 }));
      s = save.loadSave(false);
      expect('an old Story save', [s.epoch, Object.keys(s.rivalDefeated).length], [1, 1]);
      save.clearSave(true);
      save.clearSave(false);
      return problems;
    });
    return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'an old run stands at the finished state, with what was owned and chosen in it' };
  }

  // A new save of Superposition Mode, begun with the buttons of the title. It stands where a
  // finished Story Mode does, in both games: the road is open from World 1 to the map, a golem
  // that the map stands up again stays up, and in the edition the portal is open.
  async function testSuperpositionStart(ultraquantum) {
    const desk = page;
    await wirePage();
    const problems = [];
    try {
      const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);
      const title = async () => {
        if (!(await waitScene('Title', 60000))) throw new Error('the title never opened');
        await settle(4);
      };
      const press = async (...labels) => {
        const r = await clickText(labels);
        if (!r.clicked) throw new Error(`no ${labels.join(' or ')}. ${why(r)}`);
        await settle(4);
      };
      const read = () =>
        page.evaluate(async () => {
          const { epochProgressOf, wasEpochCleared } = await import('/src/data/epochs.ts');
          const r = window.__game.registry;
          const walk = (list) => list.flatMap((o) => [...(typeof o.text === 'string' && o.visible ? [o.text.replace(/\s+/g, ' ')] : []), ...(o.list ? walk(o.list) : [])]);
          const s = window.__game.scene.getScene('Hub');
          const uq = r.get('ultraquantum');
          return {
            epoch: r.get('epoch'),
            fallen: [1, 2, 3].map((epoch) => Object.keys(epochProgressOf(r, epoch).rivalDefeated).length).join(),
            visited: [1, 2, 3].map((epoch) => epochProgressOf(r, epoch).visitedWorlds.length).join(),
            cleared: [1, 2, 3].every((epoch) => wasEpochCleared(r, epoch)),
            lab: window.__game.scene.isActive('Hub') ? walk(s.children.list).join(' / ') : null,
            second: uq && { walking: uq.walking, epoch: uq.epoch, fallen: Object.keys(uq.away.rivalDefeated).length, passed: uq.passed.length },
          };
        });
      const world = async (n) => {
        await jumpToScene('Overworld', { world: n, regenerate: true });
        if (!(await waitOverworldActive(n))) throw new Error(`World ${n} never opened`);
        await resolveOverworldDialogue(15);
      };

      await page.goto(ultraquantum ? `${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum` : GAME_URL);
      await title();
      for (const mode of ultraquantum ? ['Ultraposition Mode', 'Superposition Mode'] : ['Superposition Mode']) {
        await page.evaluate(() => localStorage.clear());
        await page.reload();
        await title();
        await press(mode);
        await press('New Game');
        if (!(await waitScene('Hub'))) throw new Error('the Lab never opened');
        await settle(4);
        const now = await read();
        expect(`a new save of ${mode}`, now.epoch === 3 && now.fallen === '10,10,10' && now.visited === '10,10,10' && now.cleared, now);
        expect(`the welcome of ${mode}`, /All ten golems have fallen/.test(now.lab) && !/is spreading/.test(now.lab), now.lab);
        if (ultraquantum) expect(`the second road of ${mode}`, !now.second || (!now.second.walking && now.second.epoch === 1 && !now.second.fallen && !now.second.passed), now.second);
      }
      await press('Got it');
      const line = (await read()).lab;
      expect('the line of the Lab', (ultraquantum ? /a mountain has risen from the sea/ : /The Decoherence is stabilized, and/).test(line) && /Enter The Mean Fields/.test(line), line);

      if (ultraquantum) {
        await readRisen();
        await world(10);
        const { prompt } = await walkToMap();
        const seen = await page.evaluate(() => {
          const s = window.__game.scene.getScene('Overworld');
          return { ...risenSeen(s), road: s['walkable'][2].some(Boolean) };
        });
        expect('the mountain with its path', !!prompt?.includes('study the map') && seen.kind === 'mountain' && seen.road, { prompt, ...seen });
        await pressAtPass();
        await settle(4);
        await press('Study the map', 'On to Epoch');
        const trip = await clickText(['Go to the Ultraworlds']);
        expect('the way through the portal', trip.clicked, trip.available);
        if (trip.clicked) {
          const there = await until(() => window.__game.scene.isActive('Overworld') && window.__game.scene.getScene('Overworld').world === 1 && window.__game.scene.getScene('Overworld').quantum, null, 20000);
          const gate = await page.evaluate(() => [window.__game.registry.get('ultraquantum').epoch, !!window.__game.registry.get('rivalDefeated')[1]]);
          expect('the second road at its own beginning', there && gate.join() === '1,false', gate);
          // The run is stored on that road, and the first one waits as it was.
          await page.reload();
          await title();
          await press('Continue');
          await waitScene('Hub');
          const now = await read();
          expect('the first road while the second is walked', now.second.walking && now.second.fallen === 10 && now.epoch === 3, now);
        }
        return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'both modes begin at the finished road, and the portal leads to the first Ultraworld' };
      }

      // From the door of the Lab through every pass to the map, by the key.
      await press('Enter The Mean Fields');
      await waitOverworldActive(1);
      await resolveOverworldDialogue(15);
      const tips = [];
      for (let n = 1; n < 10; n++) {
        const at = await standAtPassMouth();
        tips.push(...(await page.evaluate(() => window.__game.registry.get('tutorialTipsSeen'))));
        const open = !!at.prompt?.includes('cross into');
        expect(`the pass of World ${n}`, open, at.prompt);
        if (open) await pressAtPass().catch(() => {});
        if (!open || !(await waitOverworldActive(n + 1))) {
          expect(`the way out of World ${n}`, !open, 'nobody came through');
          await world(n + 1);
        }
        await resolveOverworldDialogue(15);
      }
      expect('the tip on a golem where none stands', !tips.includes('goal'), 'told');
      const { prompt } = await walkToMap();
      expect('the map at the end', !!prompt?.includes('study the map'), prompt);
      await pressAtPass();
      await settle(4);
      const story = ((await dumpOverworldDialogue()).containerTexts || []).join(' / ');
      await press('Study the map', 'On to Epoch');
      const text = ((await dumpOverworldDialogue()).containerTexts || []).join(' / ').replace(/\s+/g, ' ');
      expect('what the map says', /The last epoch, and every rival of it has fallen/.test(text) && !/stabilized/.test(story), { story, text });

      // A golem of another world is stood up again, and stays so.
      await press('Set a rival up again');
      await press('The Storm Flats');
      await press('Reset this rival');
      const stands = async (when) => {
        const now = await page.evaluate(() => [window.__game.registry.get('epoch'), !!window.__game.registry.get('rivalDefeated')[4], Object.keys(window.__game.registry.get('rivalDefeated')).length]);
        expect(`a golem stood up again, ${when}`, now.join() === '3,false,9', now);
      };
      await stands('at the map');
      await jumpToScene('Hub', {});
      await waitScene('Hub');
      await world(4);
      await stands('on the way to it');
      const shut = (await standAtPassMouth()).prompt;
      expect('the pass of the golem that stands again', !!shut?.includes('to challenge'), shut);
      await page.reload();
      await title();
      await press('Continue');
      await waitScene('Hub');
      await stands('after a reload');

      // So does an epoch that was chosen.
      await page.evaluate(async () => {
        const { switchEpoch } = await import('/src/data/epochs.ts');
        const { persistFromRegistry } = await import('/src/data/save.ts');
        switchEpoch(window.__game.registry, 1);
        persistFromRegistry(window.__game.registry);
      });
      await page.reload();
      await title();
      await press('Continue');
      await waitScene('Hub');
      const first = await read();
      expect('an epoch that was chosen, after a reload', first.epoch === 1 && first.fallen === '10,10,9', first);
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'the finished road, open from World 1 to the map, and what the player changes on it stays' };
    } catch (e) {
      if (isCrashError(e)) throw e;
      return { pass: false, detail: [...problems, e.message].join(' | ') };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // What an older save may hold and this version cannot run: a dopant that has
  // left the roster, more passives than its slots carry, no record of the
  // releases already told, and the mark of the last epoch alone.
  async function testStaleFields() {
    const problems = await page.evaluate(async () => {
      const save = await import('/src/data/save.ts');
      const load = (fields) => {
        localStorage.setItem('qm-rpg-save-story-v1', JSON.stringify({ ...save.defaultSave(false), qumatessence: 4242, ...fields }));
        return save.loadSave(false);
      };
      const problems = [];
      const expect = (what, got, want) => {
        if (JSON.stringify(got) !== JSON.stringify(want)) problems.push(`${what}: ${JSON.stringify(got)}, expected ${JSON.stringify(want)}`);
      };
      expect('a dopant off the roster', load({ schemaVersion: 3, andersonDopant: 'Graphene (strong field)' }).andersonDopant, null);
      expect('a form off the roster', load({ playerForm: { name: 'Graphene (strong field)', type: 'metal', color: 0x9aa6b8, variant: 'layer', moves: ['tunnelStrike'] } }).playerForm, null);
      const slots = (n, ids) => load({ schemaVersion: 3, passiveSlotsByOwner: { franklin: n }, activePassivesByOwner: { franklin: ids } }).activePassivesByOwner.franklin;
      expect('Full Reflection on two slots', slots(2, ['fullReflection']), []);
      expect('Full Reflection and one more on three slots', slots(3, ['fullReflection', 'fractionalGuard']), ['fractionalGuard']);
      expect('a loadout that fits', slots(3, ['fullReflection']), ['fullReflection']);
      localStorage.setItem(
        'qm-rpg-save-superposition-v1',
        JSON.stringify({ ...save.defaultSave(true), schemaVersion: 1, activePassivesByOwner: undefined, passiveSlotsByOwner: undefined, activePassiveByOwner: { franklin: 'fullReflection' } })
      );
      expect('Full Reflection from the single slot of an old Superposition save', save.loadSave(true).activePassivesByOwner.franklin, ['fullReflection']);
      const old = { schemaVersion: 3, storyBeatsSeen: undefined };
      expect('releases behind an old save', load({ ...old, rivalDefeated: { 1: true, 2: true }, worldLoreSeen: [1, 2, 3] }).storyBeatsSeen, [1, 2]);
      expect('a release still owed to an old save', load({ ...old, rivalDefeated: { 1: true, 2: true }, worldLoreSeen: [1, 2] }).storyBeatsSeen, [1]);
      expect('a world folded past with its rival standing', load({ ...old, rivalDefeated: { 1: true }, worldLoreSeen: [1, 2, 5] }).storyBeatsSeen, [1]);
      expect('a rival beaten in an earlier epoch', load({ ...old, epoch: 2, epochUnlocked: 2, rivalDefeated: {}, epochProgress: { 1: { rivalDefeated: { 1: true }, visitedWorlds: [1, 2] } }, worldLoreSeen: [1, 2] }).storyBeatsSeen, [1]);
      expect('a density that is not offered', load({ encounterDensity: 0.12 }).encounterDensity, save.defaultSave(false).encounterDensity);
      const cleared = (lastEpochCleared) => load({ schemaVersion: 4, clearedEpoch: undefined, lastEpochCleared }).clearedEpoch;
      expect('the last epoch cleared in an old save', [cleared(true), cleared(false)], [3, 0]);
      expect('the rest of the run', save.loadSave(false).qumatessence, 4242);
      localStorage.clear();
      return problems;
    });
    if (problems.length) return { pass: false, detail: problems.join(' | ') };
    return { pass: true, detail: 'each falls back alone, and only a release still owed is told' };
  }

  // Every Modern score. A score is arranged, and its bars counted, the first
  // time it is asked for, so nothing sees a broken one until something plays
  // it; the arranger reports it on the console, and a console error fails a
  // test. Then the largest one is played for real: its samples are made in the
  // workers, every note has one, and what comes out of the speakers is not
  // silence.
  async function testModernScores() {
    const problems = await page.evaluate(async () => {
      const { music } = await import('/src/audio/music.ts');
      const { modernScore } = await import('/src/audio/modernScores.ts');
      const { sampleBank } = await import('/src/audio/sampleBank.ts');
      const { zonesOf } = await import('/src/audio/arranger.ts');
      const problems = [];
      for (let world = 1; world <= 10; world++) {
        for (const key of [`overworld:${world}`, `battle:${world}`]) if (!modernScore(key)?.tracks.length) problems.push(`${key} has no Modern score`);
      }
      const before = { style: music['style'], wanted: music['wanted'] };
      const { ctx, master: dest } = music.getSfxBus();
      const analyser = ctx.createAnalyser();
      dest.connect(analyser);
      const wave = new Float32Array(analyser.fftSize);
      music.setStyle('modern');
      const old = music['active'];
      music.play('battle:10');
      if (music['current'] !== 'battle:10') problems.push('battle:10 was asked for and is not the current track');
      const until = performance.now() + 40000;
      while (music['active'] === old && performance.now() < until) await new Promise((r) => setTimeout(r, 100));
      if (music['active'] === old) problems.push('the samples of battle:10 were not ready after 40 s');
      else if (!sampleBank.has(zonesOf(modernScore('battle:10')))) problems.push('battle:10 started without all of its samples');
      else if (ctx.state === 'running') {
        let peak = 0;
        const heardBy = performance.now() + 10000;
        while (peak < 0.02 && performance.now() < heardBy) {
          await new Promise((r) => setTimeout(r, 50));
          analyser.getFloatTimeDomainData(wave);
          for (const v of wave) peak = Math.max(peak, Math.abs(v));
        }
        if (peak < 0.02) problems.push(`battle:10 plays and is silent (peak ${peak.toFixed(4)})`);
      }
      // One Modern score gives way to the next: the old one is still heard under
      // the battle's opening and is gone later, and after the battle the world's
      // piece goes on from a section and not from its first bar.
      const now = () => music['active'];
      const comes = async (key) => {
        const by = performance.now() + 40000;
        while (now()?.key !== key && performance.now() < by) await new Promise((r) => setTimeout(r, 20));
        return now()?.key === key;
      };
      if (ctx.state === 'running') {
        music.play('overworld:3');
        if (!(await comes('overworld:3'))) problems.push('overworld:3 never began');
        else {
          const world = now();
          const score = modernScore('overworld:3');
          const beat = world.beat;
          world.beat = () => score.sections[2] + 1;
          music.play('battle:3');
          if (!(await comes('battle:3'))) problems.push('battle:3 never began');
          else {
            const from = ctx.currentTime;
            const levels = [];
            while (ctx.currentTime < from + 1.4) {
              levels.push([ctx.currentTime - from, world.fall.gain.value]);
              await new Promise((r) => setTimeout(r, 20));
            }
            const half = levels.filter(([t]) => t < 0.4).pop();
            if (!(half[1] > 0.5)) problems.push(`the world's music is cut off as a battle begins (${half[1].toFixed(2)} of it left after ${half[0].toFixed(2)} s)`);
            const last = levels.pop();
            if (last[1] > 0.01) problems.push(`the world's music goes on under a battle (${last[1].toFixed(2)} of it left after ${last[0].toFixed(2)} s)`);
            world.beat = beat;
            // What comes after the battle is mixed ahead while it is fought, so it
            // begins in the frame it is asked for.
            const held = () => music['openings'].some((o) => o.key === 'overworld:3' && o.stream.ready);
            const ahead = performance.now() + 20000;
            while (!held() && performance.now() < ahead) await new Promise((r) => setTimeout(r, 50));
            music.play('overworld:3');
            if (now()?.key !== 'overworld:3') problems.push('the music after a battle is not ready in the frame it is asked for');
            if (!(await comes('overworld:3'))) problems.push('overworld:3 never came back');
            else if (Math.abs(now().beat() - score.sections[2]) > 2) problems.push(`after a battle the world's music goes on from beat ${now().beat().toFixed(1)}, not from ${score.sections[2]}`);
          }
        }
      }
      dest.disconnect(analyser);
      music.setStyle(before.style);
      if (before.wanted) music.play(before.wanted);
      return problems;
    });
    if (problems.length) return { pass: false, detail: problems.join(' | ') };
    return { pass: true, detail: '20 scores arranged, the last battle played, a world left for a battle and taken up again' };
  }

  // The Modern music is mixed in workers, and a worker can stop, for want of memory on a
  // small phone. The music then comes back by itself, from new workers the first time
  // and from the main thread the second. A piece that is not mixed ahead begins with
  // seconds in hand, so that a long frame right after is not heard. Muted, the engine
  // keeps nothing that was mixed.
  async function testModernRecovery() {
    const problems = await page.evaluate(async () => {
      const { music } = await import('/src/audio/music.ts');
      const { sampleBank } = await import('/src/audio/sampleBank.ts');
      const { modernScore } = await import('/src/audio/modernScores.ts');
      const problems = [];
      const before = { style: music['style'], wanted: music['wanted'] };
      const { ctx, master } = music.getSfxBus();
      const analyser = ctx.createAnalyser();
      master.connect(analyser);
      const wave = new Float32Array(analyser.fftSize);
      const until = async (so, ms) => {
        const by = performance.now() + ms;
        while (!so() && performance.now() < by) await new Promise((r) => setTimeout(r, 30));
        return so();
      };
      const sounds = () => {
        analyser.getFloatTimeDomainData(wave);
        return wave.some((v) => Math.abs(v) > 0.02);
      };
      // The seconds of music that each piece is handed as it begins.
      const inHand = {};
      const begin = music['begin'];
      const start = AudioBufferSourceNode.prototype.start;
      music['begin'] = function (...args) {
        let seconds = 0;
        AudioBufferSourceNode.prototype.start = function (...when) {
          seconds += this.buffer.duration / 3;
          return start.apply(this, when);
        };
        try {
          return begin.apply(this, args);
        } finally {
          AudioBufferSourceNode.prototype.start = start;
          inHand[args[1]] = seconds;
        }
      };
      const key = 'overworld:2';
      const plays = () => music['active']?.key === key;
      try {
        music.setStyle('classic');
        music.setStyle('modern');
        music.play(key);
        if (!(await until(plays, 40000))) problems.push(`${key} never began`);
        else {
          if (inHand[key] < 3) problems.push(`${key} begins with ${inHand[key].toFixed(1)} s in hand`);
          for (const [by, mend] of [['new workers', () => !!sampleBank['mixer']], ['the main thread', () => !!sampleBank['here']]]) {
            const lost = music['active'];
            const waits = sampleBank.open(modernScore(key), ctx.sampleRate, 0);
            sampleBank['mixer'].postMessage({ do: 'read', id: 0, frames: -1 });
            waits.ask(24000);
            let waited = false;
            void waits.settled().then(() => (waited = true));
            if (!(await until(() => plays() && music['active'] !== lost, 40000))) {
              problems.push('the music does not come back after a worker failed');
              break;
            }
            if (!waited) problems.push('somebody still waits for a worker that failed');
            if (!mend()) problems.push(`the work of the worker that failed is not done by ${by}`);
            // What is heard has to be the track that came back and not the end of the one before.
            const gone = ctx.currentTime + 2.5;
            if (ctx.state === 'running' && !(await until(() => ctx.currentTime > gone && sounds(), 10000))) problems.push(`the music comes back silent from ${by}`);
          }
          await until(() => music['openings'].length > 0, 40000);
          if (!music['openings'].length) problems.push('nothing is mixed ahead after a worker failed');
          music.setStyle('mute');
          if (music['openings'].length || sampleBank['streams'].size > 1) problems.push('what was mixed ahead is kept while the music is off');
          const samples = ['made', 'pending'].reduce((n, key) => n + sampleBank[key].size, sampleBank['urgent'].length + sampleBank['ahead'].length);
          if (samples || sampleBank['makers'] || sampleBank['mixer']) problems.push(`${samples} samples and the workers that made them are kept while the music is off`);
          music.setStyle('modern');
          if (!(await until(plays, 40000))) problems.push('the music does not come back after it was off');
        }
      } finally {
        delete music['begin'];
        master.disconnect(analyser);
        // The tests that follow have the workers again.
        music.setStyle('mute');
        sampleBank['here'] = null;
        sampleBank['failures'] = -1;
        sampleBank['fail']('the end of a test');
        music.setStyle(before.style);
        if (before.wanted) music.play(before.wanted);
      }
      return problems;
    });
    if (problems.length) return { pass: false, detail: problems.join(' | ') };
    return { pass: true, detail: 'two workers stopped and the music came back twice, and nothing is kept while it is off' };
  }

  // The ways on which one comes back to a Modern score. A score that still sounds, because what
  // was asked for after it was never ready, goes on and does not begin again. In the last Lab
  // the battle of its wilds is mixed ahead, and during a battle there, of any world, the
  // score of the Lab is, so that both begin in the frame they are asked for.
  async function testModernComesBack() {
    const problems = await page.evaluate(async () => {
      const { music } = await import('/src/audio/music.ts');
      const { LAB_SCORE, addLastScores } = await import('/src/ultraquantum/scores.ts');
      const problems = [];
      const before = { style: music['style'], wanted: music['wanted'] };
      const until = async (so, ms) => {
        const by = performance.now() + ms;
        while (!so() && performance.now() < by) await new Promise((r) => setTimeout(r, 30));
        return so();
      };
      const sounding = () => music['active'];
      // One call to the page may take 45 seconds in all, so the first wait in vain ends it.
      const begins = (key) => until(() => sounding()?.key === key, 20000);
      const held = (key) => until(() => music['openings'].some((o) => o.key === key && o.stream.ready), 20000);
      addLastScores();
      try {
        music.setStyle('mute');
        music.setStyle('modern');
        music.play('overworld:2');
        if (!(await begins('overworld:2'))) return ['overworld:2 never began'];
        const first = sounding();
        music.play('overworld:5');
        music.play('overworld:2');
        await until(() => sounding() !== first, 5000);
        if (sounding() !== first) problems.push('a score that never stopped begins again');
        if (music['current'] !== 'overworld:2') problems.push(`the engine plays ${music['current']}`);

        music.play(LAB_SCORE);
        if (!(await begins(LAB_SCORE))) return [...problems, 'the score of the last Lab never began'];
        if (!(await held('battle:10'))) return [...problems, 'the battle of the wilds of the last Lab is not mixed ahead'];
        for (const battle of ['battle:10', 'battle:4']) {
          music.play(battle);
          if (!(await begins(battle))) return [...problems, `${battle} never began`];
          if (!(await held(LAB_SCORE))) return [...problems, `the score of the last Lab is not mixed ahead in ${battle}`];
          music.play(LAB_SCORE);
          if (sounding()?.key !== LAB_SCORE) problems.push(`the score of the last Lab is not there in the frame after ${battle}`);
          await begins(LAB_SCORE);
        }
      } finally {
        music.setStyle('mute');
        music.setStyle(before.style);
        if (before.wanted) music.play(before.wanted);
      }
      return problems;
    });
    if (problems.length) return { pass: false, detail: problems.join(' | ') };
    return { pass: true, detail: 'a score that never stopped goes on, and the last Lab has its music ready on both ways' };
  }

  // What the Modern music may take from the picture. A concert hall stops the main thread
  // while it is built, so no piece may build one in the frame it begins in. Samples that no
  // piece is waiting for are made by one worker, and a piece that is waiting overtakes them.
  async function testModernIsLight() {
    const problems = await page.evaluate(async () => {
      const { music } = await import('/src/audio/music.ts');
      const { sampleBank } = await import('/src/audio/sampleBank.ts');
      const { modernScore } = await import('/src/audio/modernScores.ts');
      const { zonesOf } = await import('/src/audio/arranger.ts');
      const problems = [];
      const before = { style: music['style'], wanted: music['wanted'] };
      const until = async (so, ms) => {
        const by = performance.now() + ms;
        while (!so() && performance.now() < by) await new Promise((r) => setTimeout(r, 30));
        return so();
      };
      const { createConvolver } = BaseAudioContext.prototype;
      const begin = music['begin'];
      let beginning = null;
      music['begin'] = function (...args) {
        beginning = args[1];
        try {
          return begin.apply(this, args);
        } finally {
          beginning = null;
        }
      };
      BaseAudioContext.prototype.createConvolver = function () {
        if (beginning) problems.push(`a hall is built in the frame ${beginning} begins in`);
        return createConvolver.call(this);
      };
      try {
        music.setStyle('mute');
        // What another test played rings out first, so that both halls are free.
        if (music['impulses'].size && !(await until(() => music['freeHalls'].length > 1, 20000))) problems.push('the halls of an ended piece are never free again');
        music.setStyle('modern');
        for (const key of ['overworld:3', 'battle:3', 'overworld:3']) {
          music.play(key);
          if (!(await until(() => music['active']?.key === key, 40000))) problems.push(`${key} never began`);
          if (!(await until(() => music['freeHalls'].length > 0, 15000))) problems.push(`no hall is free again after ${key} began`);
        }
        music.setStyle('mute');
        const zones = zonesOf(modernScore('battle:3'));
        await sampleBank.load(zones.slice(0, 1));
        const crew = sampleBank['makers'].length;
        sampleBank.keepOnly([]);
        const ahead = sampleBank.load(zones, true).then(() => 'ahead');
        if (crew > 1 && sampleBank['idle'].length !== crew - 1) problems.push(`${crew - sampleBank['idle'].length} workers make what no piece is waiting for`);
        const first = await Promise.race([ahead, sampleBank.load([zones[zones.length - 1]]).then(() => 'urgent')]);
        if (first !== 'urgent') problems.push('a sample that a piece is waiting for comes after all the others');
        await ahead;
      } finally {
        delete music['begin'];
        BaseAudioContext.prototype.createConvolver = createConvolver;
        music.setStyle('mute');
        music.setStyle(before.style);
        if (before.wanted) music.play(before.wanted);
      }
      return problems;
    });
    if (problems.length) return { pass: false, detail: problems.join(' | ') };
    return { pass: true, detail: 'three pieces began without building a hall, and one worker makes what is only prepared' };
  }

  // The Modern music as the game mixes it, without its drums, whose strokes begin as
  // abruptly as a fault does. What is left is smooth, so a sample that stands far from
  // the curve through its neighbours and far above what is around it is a click: a note
  // that begins before its attack, or two chunks that do not meet. The second number is
  // the load on the audio thread, which is the thread a phone runs short of: the
  // sources that a second of the busiest battle starts.
  async function testModernClicks() {
    const problems = await page.evaluate(async () => {
      const { music } = await import('/src/audio/music.ts');
      const { modernScore } = await import('/src/audio/modernScores.ts');
      const { INSTRUMENTS } = await import('/src/audio/instruments.ts');
      const problems = [];
      const clicks = (c, rate) => {
        const off = new Float32Array(c.length);
        for (let i = 3; i < c.length - 3; i++) off[i] = Math.abs(c[i] - (15 * (c[i - 1] + c[i + 1]) - 6 * (c[i - 2] + c[i + 2]) + c[i - 3] + c[i + 3]) / 20);
        const width = 64;
        const at = [];
        for (let i = width + 8; i < c.length - width - 8; i++) {
          if (off[i] < 0.01) continue;
          let around = 0;
          for (let k = 5; k < width; k++) around = Math.max(around, off[i - k], off[i + k]);
          if (off[i] > 6 * around) at.push(i / rate);
        }
        return at;
      };
      const SECONDS = 20;
      const own = AudioBufferSourceNode.prototype.start;
      // A computer plays at either of the two rates, and a note falls between other frames in each.
      for (const [key, rate] of [['battle:1', 44100], ['battle:1', 48000], ['overworld:9', 48000], ['battle:10', 44100]]) {
        const score = modernScore(key);
        const { tracks } = score;
        let started = 0;
        AudioBufferSourceNode.prototype.start = function (...args) {
          started++;
          return own.apply(this, args);
        };
        try {
          score.tracks = tracks.filter(({ inst }) => INSTRUMENTS[inst].loop);
          const buffer = await music.renderScore(key, 'modern', SECONDS, rate);
          // A click planted in it has to be found, or the search proves nothing.
          const heard = buffer.getChannelData(0);
          const planted = heard.slice();
          const quiet = Math.round(9.7 * buffer.sampleRate);
          planted[quiet] += 0.3;
          if (!clicks(planted, buffer.sampleRate).length) problems.push(`a click planted in ${key} is not found`);
          const found = [0, 1].flatMap((side) => clicks(buffer.getChannelData(side), buffer.sampleRate));
          if (found.length) problems.push(`${key} clicks ${found.length} times in ${SECONDS} s, first at ${found[0].toFixed(3)} s`);
        } finally {
          score.tracks = tracks;
          AudioBufferSourceNode.prototype.start = own;
        }
        if (started / SECONDS > 10) problems.push(`${key} starts ${Math.round(started / SECONDS)} sources a second`);
      }
      return problems;
    });
    if (problems.length) return { pass: false, detail: problems.join(' | ') };
    return { pass: true, detail: 'three scores rendered without a click, at both rates, and few sources' };
  }

  // The attacks by their level at the hit: a basic one, an Analytic one over it, an
  // Ultimate over that, and the ultraquantum form of each over its ordinary one. The
  // level is taken above 200 Hz, which is all that a phone gives. The build-up of an
  // Ultimate falls silent before the hit.
  async function testAttackSounds() {
    const problems = await page.evaluate(async () => {
      const { music } = await import('/src/audio/music.ts');
      const sfx = await import('/src/audio/sfx.ts');
      const bank = await import('/src/audio/cueBank.ts');
      const bus = music.getSfxBus;
      const problems = [];
      const RATE = 44100;
      // The cue plays half a second in, when the compressor of the mix has settled.
      const AT = 0.5;
      const hear = async (seconds, play) => {
        const ctx = new OfflineAudioContext(1, RATE * (AT + seconds), RATE);
        const master = music.buildMasterBus(ctx);
        ctx.suspend(AT).then(() => {
          music.getSfxBus = () => ({ ctx, dest: master, master, noiseBuffer: music.getNoiseBuffer(ctx), driveCurve: music.getDriveCurve() });
          play();
          music.getSfxBus = bus;
          ctx.resume();
        });
        const wave = (await ctx.startRendering()).getChannelData(0);
        // Two steps of a high-pass at 200 Hz.
        const keep = Math.exp((-2 * Math.PI * 200) / RATE);
        const high = Float32Array.from(wave);
        for (let pass = 0; pass < 2; pass++) for (let i = 0, low = 0; i < high.length; i++) high[i] -= low = keep * low + (1 - keep) * high[i];
        const level = (from, to) => {
          let sum = 0;
          for (let i = Math.round((AT + from) * RATE); i < (AT + to) * RATE; i++) sum += high[i] ** 2;
          return 10 * Math.log10(sum / ((to - from) * RATE) + 1e-12);
        };
        return { peak: wave.reduce((most, v) => Math.max(most, Math.abs(v)), 0), level };
      };
      const tiers = { basic: ['bolt'], analytic: ['beam', 'eruption'], ultimate: ['meteor', 'nova', 'cataclysm'] };
      const edition = ['maelstrom', 'weave'];
      try {
        const all = [...Object.values(tiers).flat(), ...edition];
        for (const shape of all) bank.prepareQuantum(shape, false);
        await Promise.all(all.map((shape) => bank.landingReady(shape)));
        const at = {};
        for (const shape of all) {
          const [plain, quantum] = [await hear(1, () => bank.playLanding(shape)), await hear(1, () => bank.playLanding(shape, 1, true))];
          at[shape] = plain.level(0, 0.5);
          for (const [form, { peak }] of [['', plain], ['ultraquantum ', quantum]]) if (!(peak > 0.1 && peak < 0.99)) problems.push(`the ${form}${shape} peaks at ${peak.toFixed(2)}`);
          const more = quantum.level(0, 0.5) - at[shape];
          // The noise a cue is made from is drawn anew in each page, and moves this by a few tenths.
          if (!(more > 0.25)) problems.push(`the ultraquantum ${shape} is ${more.toFixed(1)} dB over the ordinary one`);
        }
        const [basic, analytic, ultimate] = Object.values(tiers).map((shapes) => shapes.map((shape) => at[shape]));
        const over = (a, b) => Math.min(...a) - Math.max(...b);
        if (!(over(analytic, basic) > 2)) problems.push(`an Analytic attack lands ${over(analytic, basic).toFixed(1)} dB over a basic one`);
        if (!(over(ultimate, analytic) > 3)) problems.push(`an Ultimate lands ${over(ultimate, analytic).toFixed(1)} dB over an Analytic attack`);
        for (const shape of ['meteor', 'nova']) {
          const { level } = await hear(2.2, () => sfx.playAttackSfx(shape, 2000));
          if (!(level(1.6, 1.8) > -45)) problems.push(`the ${shape} does not build up`);
          if (!(level(1.9, 2) < -70)) problems.push(`the ${shape} is not silent before it lands`);
        }
      } finally {
        music.getSfxBus = bus;
      }
      return problems;
    });
    return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'eight landings and their ultraquantum forms, each tier over the one below' };
  }

  // What an Ultimate does to the ground (art/wreck.ts): it is made while the attack is
  // on its way, lies under the crystals, and is gone in the end. A cast that comes
  // apart leaves the ground whole.
  async function testWreck() {
    const wild = await page.evaluate(async () => (await import('/src/data/materials.ts')).findMaterialByName('Nickel Oxide'));
    const cast = async (move, whiff) => {
      await jumpToScene('Battle', { wild, world: 3, attackMultiplier: 1 });
      if (!(await waitScene('Battle')) || (await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return ['the fight never began'];
      return page.evaluate(
        async ({ move, whiff }) => {
          const s = window.__game.scene.getScene('Battle');
          const problems = [];
          s.playerMaxHp = s.playerHp = s.opponentMaxHp = s.opponentHp = 99999;
          s.turnLock = true;
          const wreck = () => s.children.list.filter((o) => /^fx-(cracks|rock|billow|crater)/.test(o.texture?.key ?? ''));
          const seen = { ahead: 0, made: 0, over: 0, lit: 0 };
          let ended = false;
          const frame = () => new Promise((done) => s.events.once('postupdate', done));
          const apply = s.applyDamage;
          let struck = false;
          s.applyDamage = function (...args) {
            struck = true;
            seen.ahead = wreck().length;
            return apply.apply(this, args);
          };
          s.resolveHit(true, move, () => (ended = true), whiff ? 0 : 1, false);
          const until = performance.now() + 100000;
          while (!ended && performance.now() < until) {
            await frame();
            if (!struck) continue;
            const now = wreck();
            seen.made = Math.max(seen.made, now.length);
            const under = s.children.list.indexOf(s.opponentCrystal);
            for (const o of now) {
              if (!/cracks/.test(o.texture.key)) continue;
              if (o.type === 'Image' && o.alpha > 0.3) seen.lit++;
              if (o.depth > 0 || s.children.list.indexOf(o) > under) seen.over++;
            }
          }
          delete s.applyDamage;
          if (!ended) return [`${move} never ended`];
          if (whiff) return seen.made || seen.ahead ? [`${move} breaks the ground when it fails`] : [];
          if (!seen.lit) problems.push(`${move} leaves no crack in the ground`);
          if (!seen.ahead) problems.push(`the ground of ${move} is not made ahead of the hit`);
          if (seen.made > seen.ahead) problems.push(`${move} makes ${seen.made - seen.ahead} pieces of the ground after the hit`);
          if (seen.over) problems.push(`the cracks of ${move} lie over the crystal`);
          const crystal = s.opponentCrystal;
          if (Math.abs(crystal.x - s.opponentPos.x) > 0.5 || Math.abs(crystal.angle) > 0.5) problems.push(`${move} leaves the crystal at ${crystal.x.toFixed(1)}, turned by ${crystal.angle.toFixed(1)}`);
          const gone = performance.now() + 20000;
          while (wreck().length && performance.now() < gone) await frame();
          if (wreck().length) problems.push(`${wreck().length} pieces of the ground of ${move} stay for good`);
          return problems;
        },
        { move, whiff }
      );
    };
    const problems = [...(await cast('ultimateMeteor', false)), ...(await cast('ultimateNova', false)), ...(await cast('ultimateMeteor', true))];
    return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'broken by a meteor and a nova, whole after a cast that failed' };
  }

  // Casts a move at the opponent of the open fight and follows its broken ground: how far
  // out a crack is still seen, until every piece is gone. The cracks have to close toward
  // the middle, and nothing of them may be seen when the pieces are taken away. An
  // ultraquantum attack keeps the turn until then.
  const watchHealing = (move, quantum) =>
    page.evaluate(
      async ({ move, quantum }) => {
        const s = window.__game.scene.getScene('Battle');
        s.playerMaxHp = s.playerHp = s.opponentMaxHp = s.opponentHp = 99999;
        const wreck = () => s.children.list.filter((o) => /^fx-(cracks|rock|crater)/.test(o.texture?.key ?? ''));
        const crackReach = (o) => {
          if (!o.visible || o.alpha < 0.1) return 0;
          if (!o.alphas) return o.displayWidth / 2;
          let out = 0;
          for (let i = 0; i < o.alphas.length; i++) if (o.alphas[i] > 0.1) out = Math.max(out, Math.hypot(o.vertices[2 * i], o.vertices[2 * i + 1]));
          return out * o.scaleX;
        };
        const reach = () => Math.max(0, ...wreck().filter((o) => /cracks/.test(o.texture.key)).map(crackReach));
        const stones = () => wreck().filter((o) => /rock/.test(o.texture.key) && o.visible && o.alpha > 0.1).length;
        const name = `${quantum ? 'the ultraquantum' : 'the ordinary'} ${move}`;
        const problems = [];
        const frame = () => new Promise((done) => s.events.once('postupdate', done));
        let ended = false;
        const end = () => {
          ended = true;
          if (quantum && reach()) problems.push(`${name} hands the turn on over broken ground`);
        };
        s.turnLock = true;
        if (quantum) s.uq.playAttack(move, { from: s.playerCrystal, to: s.opponentCrystal, color: 0x66ccff, level: 0, onImpact: () => {}, onComplete: end });
        else s.resolveHit(true, move, end, 1, false);
        let [widest, last, left] = [0, 0, 0];
        const until = performance.now() + 100000;
        while ((!ended || wreck().length) && performance.now() < until) {
          await frame();
          if (!wreck().length) continue;
          const now = reach();
          widest = Math.max(widest, now);
          if (now) last = now;
          left = now + stones();
        }
        if (!ended || wreck().length) problems.push(`${name} never ended`);
        if (!widest) problems.push(`${name} leaves no crack in the ground`);
        if (last > 0.4 * widest) problems.push(`the cracks of ${name} are cut off at ${last.toFixed(0)} of ${widest.toFixed(0)} px and do not close`);
        if (left) problems.push(`the ground of ${name} is not whole when its pieces are taken away`);
        return problems;
      },
      { move, quantum }
    );
  const healed = (problems) => (problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'the cracks close toward the middle and the ground is whole' });

  async function testHealing() {
    const wild = await page.evaluate(async () => (await import('/src/data/materials.ts')).findMaterialByName('Nickel Oxide'));
    await jumpToScene('Battle', { wild, world: 3, attackMultiplier: 1 });
    if (!(await waitScene('Battle')) || (await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return { pass: false, detail: 'the fight never began' };
    return healed(await watchHealing('ultimateMeteor', false));
  }

  async function testQuantumHealing() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      await begin('show');
      if (!(await waitScene('Battle'))) return { pass: false, detail: 'the show never opened' };
      await until(() => window.__game.scene.getScene('Battle').children.list.some((o) => o.input && o.text === 'Back to the title'), null, 60000);
      await settle(4);
      return healed([...(await watchHealing('ultimateCataclysm', true)), ...(await watchHealing('ultimateMeteor', true))]);
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // The short sounds of the interface: each one is heard, none is louder than the
  // mix can hold, the moments they belong to play them, and each volume setting
  // reaches its own sounds and leaves the others alone. The sounds are rendered
  // offline, since a headless browser may not let its own audio clock run.
  async function testSounds() {
    if (!(await openRichLab(1))) return { pass: false, detail: 'the Lab never opened' };
    const problems = await page.evaluate(async () => {
      const { music } = await import('/src/audio/music.ts');
      const sfx = await import('/src/audio/sfx.ts');
      const { inPressGrace } = await import('/src/ui/pressGrace.ts');
      const problems = [];
      const bus = music.getSfxBus;
      const duck = music.duck;
      const calm = async () => {
        while (inPressGrace()) await new Promise((done) => setTimeout(done, 20));
      };
      try {
        music.duck = () => {};
        const cues = {
          press: () => sfx.playPressSfx(),
          'the main button': () => sfx.playPressSfx(true),
          'a right answer': () => sfx.playAnswerSfx(true),
          'a wrong answer': () => sfx.playAnswerSfx(false),
          pickup: () => sfx.playPickupSfx(),
          encounter: () => sfx.playEncounterSfx(),
          victory: () => sfx.playVictorySfx(),
          defeat: () => sfx.playDefeatSfx(),
        };
        for (const [name, play] of Object.entries(cues)) {
          const ctx = new OfflineAudioContext(1, 44100 * 2.5, 44100);
          const master = music.buildMasterBus(ctx);
          music.getSfxBus = () => ({ ctx, dest: master, master, noiseBuffer: music.getNoiseBuffer(ctx), driveCurve: music.getDriveCurve() });
          play();
          let peak = 0;
          for (const v of (await ctx.startRendering()).getChannelData(0)) peak = Math.max(peak, Math.abs(v));
          if (!(peak > 0.03)) problems.push(`${name} is not heard (peak ${peak.toFixed(3)})`);
          if (peak > 0.95) problems.push(`${name} is too loud (peak ${peak.toFixed(3)})`);
        }

        // From here every sound asked for is counted.
        let asked = 0;
        music.getSfxBus = function () {
          asked += 1;
          return bus.call(music);
        };
        const hub = window.__game.scene.getScene('Hub');
        const button = hub.children.list.find((o) => o.input?.enabled && o.text === 'Stats');
        await calm();
        asked = 0;
        button.emit('pointerdown', hub.input.activePointer);
        if (!asked) problems.push('a button pressed in the Lab makes no sound');
        await calm();
        asked = 0;
        button.emit('pointerdown', hub.input.activePointer);
        if (asked) problems.push('a button behind an open panel makes a sound');
        hub.closeDialogue();
      } finally {
        music.getSfxBus = bus;
        music.duck = duck;
      }

      music.getSfxBus();
      const set = music.setVolumes;
      const heard = {};
      const real = [music.musicBus.gain, music.sfxBus.gain].map((gain, i) => {
        const own = gain.setTargetAtTime.bind(gain);
        gain.setTargetAtTime = (v, ...rest) => ((heard[i ? 'effects' : 'music'] = v), own(v, ...rest));
        return () => delete gain.setTargetAtTime;
      });
      set.call(music, 0.4, 0);
      real.forEach((undo) => undo());
      if (heard.music !== 0.4 || heard.effects !== 0) problems.push(`volumes 0.4 and 0 arrived as ${heard.music} and ${heard.effects}`);
      const { ctx, dest, master } = music.getSfxBus();
      if (dest === master || dest !== music.sfxBus) problems.push('the effects do not go through their own volume');
      set.call(music, 1, 1);
      return problems;
    });
    if (problems.length) return { pass: false, detail: problems.join(' | ') };

    // The moments of a fight, and a cloud walked onto.
    const wild = await page.evaluate(async () => (await import('/src/data/materials.ts')).findMaterialByName('Nickel Oxide'));
    const silent = [];
    const count = (code) =>
      page.evaluate(async (code) => {
        const { music } = await import('/src/audio/music.ts');
        const bus = music.getSfxBus;
        let asked = 0;
        music.getSfxBus = function () {
          asked += 1;
          return bus.call(music);
        };
        try {
          new Function('g', code)(window.__game);
        } finally {
          music.getSfxBus = bus;
        }
        return asked;
      }, code);
    await jumpToScene('Overworld', { world: 1, regenerate: true });
    if (!(await waitScene('Overworld'))) return { pass: false, detail: 'World 1 never opened' };
    if (!(await count("const s = g.scene.getScene('Overworld'); s.tokenTiles[2][2] = 5; s.maybeCollectToken(2, 2);"))) silent.push('a cloud of qumatessence');
    for (const won of [true, false]) {
      await jumpToScene('Battle', { world: 1, attackMultiplier: 1, isRival: false, wild });
      if (!(await waitScene('Battle'))) return { pass: false, detail: 'the battle never opened' };
      if (!(await count(`g.scene.getScene('Battle').endBattle(${won});`))) silent.push(won ? 'a victory' : 'a defeat');
    }
    if (silent.length) return { pass: false, detail: `no sound for ${silent.join(', ')}` };
    return { pass: true, detail: 'eight cues heard, played at a press, a pickup, a victory and a defeat; two volumes, each on its own sounds' };
  }

  // An active passive's halo lies under the player's crystal in a world, from
  // entering it and as soon as Franklin's panel changes which ones are active.
  async function testHalosInAWorld() {
    await resetRegistryOnly();
    const own = { passiveSlotsByOwner: { franklin: 3 }, passivesUnlocked: ['fractionalGuard', 'edgeCurrent'] };
    const wear = (ids) => page.evaluate(({ own, ids }) => {
      const r = window.__game.registry;
      for (const [k, v] of Object.entries({ ...own, activePassivesByOwner: { franklin: ids } })) r.set(k, v);
    }, { own, ids });
    // How many paintings of halos lie on the ground, and whether they are
    // under the crystal.
    const drawn = () => page.evaluate(() => {
      const s = window.__game.scene.getScene('Overworld');
      const ground = s.playerGround;
      return { n: ground.list.filter((o) => o.type === 'Image').length, under: s.player.getIndex(ground) < s.player.getIndex(s.playerCrystalGfx) };
    });
    await wear(['edgeCurrent']);
    await jumpToScene('Overworld', { world: 9, regenerate: true });
    if (!(await waitScene('Overworld'))) return { pass: false, detail: 'World 9 never opened' };
    const entered = await drawn();
    if (!entered.n) return { pass: false, detail: 'an active passive shows no halo in a world' };
    if (!entered.under) return { pass: false, detail: 'the halo lies over the crystal' };
    // The world's own opening text would come up over the panel.
    const entry = await resolveOverworldDialogue(15);
    if (!entry.cleared) return { pass: false, detail: `world 9: entry sequence never cleared (${entry.reason})` };
    const steps = await page.evaluate(async () => {
      const g = window.__game;
      const s = g.scene.getScene('Overworld');
      const { showFranklinPanel } = await import('/src/scenes/panels/franklin.ts');
      const { inPressGrace } = await import('/src/ui/pressGrace.ts');
      const all = (o) => [o, ...(o.list ?? []).flatMap(all)];
      const press = async (label) => {
        while (inPressGrace()) await new Promise((done) => setTimeout(done, 20));
        const button = s.children.list.flatMap(all).find((o) => typeof o.text === 'string' && o.text.replace(/\s+/g, ' ') === label && o.input?.enabled);
        if (!button) return `no button "${label}"`;
        button.emit('pointerdown', s.input.activePointer);
        return s.playerGround.list.filter((o) => o.type === 'Image').length;
      };
      s.franklinPreview = 'edgeCurrent';
      showFranklinPanel(s);
      const off = await press('Set Amorphous Halo aside');
      const on = await press('Make Amorphous Halo active');
      s.closeDialogue();
      return { off, on };
    });
    await wear([]);
    if (steps.off !== 0) return { pass: false, detail: `after setting the passive aside: ${steps.off}` };
    if (!(steps.on > 0)) return { pass: false, detail: `after making the passive active: ${steps.on}` };
    return { pass: true, detail: 'a halo on entering, none once set aside, back once active' };
  }

  // A name over something in a world is one that can be read: whatever name is
  // shown is drawn at eleven pixels or more, one at hand is shown, and one far
  // down the road is not.
  async function testNamesCanBeRead() {
    await jumpToScene('Overworld', { world: 1, regenerate: true });
    if (!(await waitScene('Overworld'))) return { pass: false, detail: 'World 1 never opened' };
    const problems = await page.evaluate(async () => {
      const { findMaterialByName } = await import('/src/data/materials.ts');
      const s = window.__game.scene.getScene('Overworld');
      const problems = [];
      for (const size of [1, 1.5, 2]) {
        s.registry.set('fontScale', size);
        for (const [away, shown] of [[2, true], [4, true], [9, false], [14, false]]) {
          const before = s.crystalSprites.length;
          s.addCrystalSprite(Math.round(s.camPos.x), 0, findMaterialByName('Nickel Oxide'));
          const [sprite] = s.crystalSprites.splice(before, 1);
          sprite.x = s.camPos.x;
          sprite.y = s.camPos.y - away;
          s.updateWorldSprites([sprite]);
          const { label } = sprite;
          if (!label) {
            if (shown) problems.push(`text ${size}: a name ${away} tiles away is never made`);
            sprite.container.destroy();
            continue;
          }
          if (!shown) problems.push(`text ${size}: a name ${away} tiles away is made, and nobody can read it there`);
          const drawn = parseFloat(label.style.fontSize) * label.scaleX;
          const seen = label.visible && label.alpha > 0.5;
          if (seen !== shown) problems.push(`text ${size}: a name ${away} tiles away is ${seen ? 'shown' : 'not shown'}`);
          if (seen && drawn < 10.9) problems.push(`text ${size}: a name ${away} tiles away is ${drawn.toFixed(1)} px`);
          label.destroy();
          sprite.container.destroy();
        }
      }
      return problems;
    });
    if (problems.length) return { pass: false, detail: problems.slice(0, 6).join(' | ') };
    return { pass: true, detail: 'names at 2 and 4 tiles are read at every text size, none stands at 9 or 14' };
  }

  // A world has crystals to meet on every map: at least the number its density
  // promises, one in a row at most, on the smallest maps too, and Normal more
  // of them than Low.
  async function testEnoughWilds() {
    const problems = [];
    const seen = [];
    for (const world of [1, 5, 8, 10]) {
      await page.evaluate(() => window.__game.registry.set('worldSize', 'nano'));
      await jumpToScene('Overworld', { world, regenerate: true });
      if (!(await waitScene('Overworld'))) return { pass: false, detail: `World ${world} never opened` };
      const r = await page.evaluate(async () => {
        const { DENSITY_PRESETS } = await import('/src/data/settings.ts');
        const s = window.__game.scene.getScene('Overworld');
        const out = [];
        for (const { label, value } of DENSITY_PRESETS.slice(0, 2)) {
          s.registry.set('encounterDensity', value);
          const counts = [];
          let crowded = 0;
          for (let i = 0; i < 25; i++) {
            s.generateMap();
            const rows = s.encounterTiles.map((row) => row.filter(Boolean).length);
            counts.push(rows.reduce((a, b) => a + b, 0));
            if (Math.max(...rows) > 1) crowded++;
          }
          out.push({ label, least: Math.min(...counts), mean: counts.reduce((a, b) => a + b, 0) / counts.length, crowded });
        }
        return out;
      });
      const [low, normal] = r;
      if (low.least < 1) problems.push(`World ${world} at Low has a map without a crystal`);
      if (normal.least < 4) problems.push(`World ${world} at Normal has a map with ${normal.least} crystals`);
      if (!(normal.mean > low.mean)) problems.push(`World ${world} has ${normal.mean} at Normal and ${low.mean} at Low`);
      for (const { label, crowded } of r) if (crowded) problems.push(`World ${world} at ${label} has two crystals in a row on ${crowded} maps`);
      seen.push(normal.mean.toFixed(1));
    }
    await page.evaluate(() => {
      window.__game.registry.remove('encounterDensity');
      window.__game.registry.remove('worldSize');
    });
    if (problems.length) return { pass: false, detail: problems.join(' | ') };
    return { pass: true, detail: `at least four on every small map at Normal, ${seen.join(', ')} on average` };
  }

  // A phone turned from side to side: the canvas has to end at the size that
  // fits the window, each time.
  async function testScreenTurns() {
    const phone = await browser.newPage();
    const off = [];
    try {
      phone.on('pageerror', (e) => consoleErrors.push({ t: Date.now(), text: `phone page: ${e.message}` }));
      const turn = (w, h) =>
        phone.setViewport({ width: w, height: h, deviceScaleFactor: 2, hasTouch: true, isMobile: true, isLandscape: w > h });
      await turn(844, 390);
      await phone.goto(GAME_URL);
      await game.until(phone, () => window.__game && window.__game.scene.isActive('Title'), null, 60000);
      for (let i = 0; i < 6; i++) {
        const [w, h] = i % 2 ? [844, 390] : [390, 844];
        await turn(w, h);
        const want = CANVAS_W * Math.min(w / CANVAS_W, h / CANVAS_H);
        const fits = await game.until(phone, (want) => Math.abs(document.querySelector('canvas').getBoundingClientRect().width - want) <= 3, want, 4000);
        if (!fits) off.push(`turn ${i + 1} to ${w}x${h}`);
      }
    } finally {
      await phone.close();
      await page.bringToFront();
    }
    if (off.length) return { pass: false, detail: `the canvas kept the wrong size after ${off.join(', ')}` };
    return { pass: true, detail: 'the canvas fits after each of 6 turns' };
  }

  // A window made larger: the crystals and the map on screen are painted again
  // for the finer display, and nothing is left at the old scale.
  async function testSharpAfterResize() {
    if (!(await openRichLab(1))) return { pass: false, detail: 'the Lab never opened' };
    // Texels per canvas pixel of the least finely painted crystal body.
    const least = () =>
      page.evaluate(() => {
        let low = Infinity;
        const walk = (list) => {
          for (const o of list) {
            if (o.texture && /^(crystal|guardian)-/.test(o.texture.key)) low = Math.min(low, o.frame.source.width / Math.max(1, o.displayWidth));
            if (o.list) walk(o.list);
          }
        };
        walk(window.__game.scene.getScene('Hub').children.list);
        return low;
      });
    const before = await least();
    try {
      await page.setViewport({ width: CANVAS_W * 2, height: CANVAS_H * 2 });
      const grew = await until(async () => (await import('/src/art/displayScale.ts')).displayScale() > 1.9, null, 6000);
      if (!grew) return { pass: false, detail: 'the game did not take the larger window' };
      await settle(4);
      const after = await least();
      if (!(after > before * 1.4)) return { pass: false, detail: `a picture kept ${after.toFixed(2)} texels per pixel in a window twice as large, ${before.toFixed(2)} before` };
      return { pass: true, detail: `${before.toFixed(2)} texels per pixel, ${after.toFixed(2)} after the window doubled` };
    } finally {
      await page.setViewport({ width: CANVAS_W, height: CANVAS_H });
      // The game follows a window a moment later, and paints its pictures again
      // as it does. The next test starts after that.
      await until(async () => (await import('/src/art/displayScale.ts')).displayScale() < 1.1, null, 6000);
      await settle(4);
    }
  }

  // A golem is put together from many frames of one sheet, which a finer
  // display paints larger, so the same golem has to stand there after the
  // window has grown, and when it is made in a large window to begin with.
  async function testGolemAtFineScale() {
    if (!(await openRichLab(1))) return { pass: false, detail: 'the Lab never opened' };
    const show = async () => {
      await jumpToScene('Overworld', { world: 3, regenerate: true });
      if (!(await waitScene('Overworld'))) throw new Error('World 3 never opened');
      await settle(4);
      await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        s.closeDialogue();
        s['showRivalEncounter']();
      });
      await settle(8);
    };
    // The panel's middle, small enough that a sharper line is no difference.
    const look = async () => {
      const png = await page.screenshot({ encoding: 'base64' });
      return page.evaluate(async (png) => {
        const img = new Image();
        img.src = `data:image/png;base64,${png}`;
        await img.decode();
        const c = document.createElement('canvas');
        [c.width, c.height] = [60, 40];
        const ctx = c.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, img.width * 0.2, img.height * 0.05, img.width * 0.6, img.height * 0.7, 0, 0, 60, 40);
        const { data } = ctx.getImageData(0, 0, 60, 40);
        return Array.from({ length: 2400 }, (_, i) => (data[4 * i] + data[4 * i + 1] + data[4 * i + 2]) / 3);
      }, png);
    };
    const apart = (a, b) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length;
    try {
      await show();
      const before = await look();
      await settle(20);
      const idle = apart(before, await look());
      await page.setViewport({ width: CANVAS_W * 2, height: CANVAS_H * 2 });
      if (!(await until(async () => (await import('/src/art/displayScale.ts')).displayScale() > 1.9, null, 6000))) return { pass: false, detail: 'the game did not take the larger window' };
      await settle(6);
      const grown = apart(before, await look());
      await show();
      const fresh = apart(before, await look());
      const detail = `mean difference ${idle.toFixed(1)} as it stands, ${grown.toFixed(1)} after the window grew, ${fresh.toFixed(1)} made anew`;
      return { pass: grown < 8 && fresh < 8, detail: grown < 8 && fresh < 8 ? detail : `the golem is another picture at a fine scale: ${detail}` };
    } finally {
      await page.setViewport({ width: CANVAS_W, height: CANVAS_H });
      await settle(4);
    }
  }

  // The game on a phone held sideways, with the text size a phone starts at.
  // On every screen: what can be pressed is as tall as a finger needs, no line
  // is too small to read, nothing leaves the canvas. The numbers are canvas
  // pixels, which this phone shows at 0.81 of a CSS pixel.
  const PHONE = { width: 844, height: 390, deviceScaleFactor: 2, hasTouch: true, isMobile: true, isLandscape: true };
  const LEAST_TARGET = 41;
  const LEAST_TEXT = 14;
  const TABLET = { ...PHONE, width: 1024, height: 768 };
  const DESK = { width: 1280, height: 720 };
  // Runs `fn` with `page` standing for a phone, or for the handheld of another
  // shape, which every helper then drives.
  async function onPhone(fn, shape = PHONE) {
    const desk = page;
    await wirePage();
    const phone = page;
    try {
      await phone.setViewport(shape);
      await phone.goto(GAME_URL);
      if (!(await until(() => window.__game && window.__game.scene.isActive('Title'), null, 60000))) return { pass: false, detail: 'the game never opened on the phone' };
      return await fn();
    } finally {
      page = desk;
      await phone.close().catch(() => {});
      await desk.bringToFront().catch(() => {});
    }
  }
  // What is wrong for a finger or an eye in the open panel, or in the whole
  // scene when none is open. The pins of the map are left out: each repeats a
  // row of the list beside it.
  const phoneFaults = (where) =>
    page.evaluate(
      ({ where, target, text, H }) => {
        const out = [];
        const say = (o, what) => out.push(`${where}: "${String(o.text ?? o.type).slice(0, 26)}" ${what}`);
        const walk = (list) => {
          for (const o of list) {
            if (!o.visible || o.alpha === 0) continue;
            if (o.input && o.input.enabled && o.input.hitArea && o.type !== 'Arc') {
              const h = (o.input.hitArea.height ?? 2 * o.input.hitArea.radius) * o.getWorldTransformMatrix().scaleY;
              if (h < target) say(o, `is ${h.toFixed(0)} tall`);
            }
            if (typeof o.text === 'string' && o.text.trim() && o.style) {
              // A label scaled down stands far off in the world, not in a menu.
              const px = parseFloat(o.style.fontSize);
              if (o.getWorldTransformMatrix().scaleY > 0.95) {
                if (px < text) say(o, `is set at ${px.toFixed(1)} px`);
                const b = o.getBounds();
                if (b.top < -0.5 || b.bottom > H + 0.5) say(o, `reaches ${b.top.toFixed(0)} to ${b.bottom.toFixed(0)}`);
              }
            }
            if (o.list) walk(o.list);
          }
        };
        for (const s of window.__game.scene.getScenes(true)) walk(s.dialogueContainer ? s.dialogueContainer.list : s.children.list);
        // A plate of an open panel stands clear of the prose around it.
        const flat = (list) => list.filter((o) => o.visible && o.alpha > 0).flatMap((o) => (o.list ? flat(o.list) : [o]));
        for (const s of window.__game.scene.getScenes(true)) {
          const texts = flat(s.dialogueContainer?.list ?? []).filter((o) => typeof o.text === 'string' && o.text.trim());
          for (const plate of texts.filter((o) => o.input?.enabled)) {
            const p = plate.getBounds();
            for (const prose of texts.filter((o) => !o.input && o.text.length > 40)) {
              const meets = (b) => Math.min(p.right, b.right) - Math.max(p.left, b.left) > 3 && Math.min(p.bottom, b.bottom) - Math.max(p.top, b.top) > 3;
              if (window.__boxesOf(prose).some(meets)) say(plate, `lies over "${prose.text.slice(0, 26)}"`);
            }
          }
        }
        return [...out, ...window.__wayOutFaults().map((fault) => `${where}: ${fault}`)];
      },
      { where, target: LEAST_TARGET, text: LEAST_TEXT, H: CANVAS_H }
    );

  async function testPhoneLab() {
    return onPhone(async () => {
      // The title with nothing saved, and with a run to continue.
      const title = async (where, saved) => {
        await page.evaluate(async (saved) => {
          const { defaultSave, persistFromRegistry } = await import('/src/data/save.ts');
          const r = window.__game.registry;
          localStorage.clear();
          for (const [k, v] of Object.entries(defaultSave(false))) r.set(k, v);
          if (saved) persistFromRegistry(r);
          window.__game.scene.getScene('Title').scene.restart();
        }, saved);
        await settle(6);
        return phoneFaults(where);
      };
      const problems = [...(await title('Title', false)), ...(await title('Title with a save', true))];
      await page.evaluate(() => {
        const t = window.__game.scene.getScene('Title');
        t.root.destroy();
        t.root = undefined;
        t.askLanguage(() => {});
      });
      await settle(6);
      problems.push(...(await phoneFaults('the language menu')));
      if (!(await openRichLab(2))) return { pass: false, detail: 'the Lab never opened' };
      problems.push(...(await phoneFaults('Lab')));
      const names = await page.evaluate(async () => {
        const { LAB_STATIONS } = await import('/src/scenes/panels/hubStations.ts');
        const { SETTINGS_CATEGORIES } = await import('/src/data/settings.ts');
        const hub = window.__game.scene.getScene('Hub');
        const guardians = Object.values(window.__game.scene.getScene('Overworld').constructor['WORLD_GUARDIANS']);
        const settings = LAB_STATIONS.find((st) => st.label === 'Settings');
        window.__qmPanels = {
          Qumatex: () => hub['showMaterialdex'](),
          ...Object.fromEntries(LAB_STATIONS.filter((st) => st !== settings).map((st) => [st.label, () => st.onClick(hub)])),
          ...Object.fromEntries(SETTINGS_CATEGORIES.map(({ id }) => [`Settings ${id}`, () => ((hub.settingsCategory = id), settings.onClick(hub))])),
          ...Object.fromEntries(guardians.map((g) => [g.id, () => g.open(hub)])),
        };
        return Object.keys(window.__qmPanels);
      });
      for (const name of names) {
        await page.evaluate((name) => (window.__game.scene.getScene('Hub').closeDialogue(), window.__qmPanels[name]()), name);
        await settle(1);
        problems.push(...(await phoneFaults(name)), ...(await game.panelOverflow(page)).map((o) => `${name}: ${o}`));
      }
      if (names.length < 20) problems.push(`only ${names.length} panels, expected twenty`);
      // The topics and the worlds with the longest texts, page by page.
      for (const [panel, field, rows] of [
        ['Tutorial', 'tutorialSelectedIndex', [...Array(18).keys()]],
        ['bloch', 'blochPreview', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]],
      ]) {
        for (const length of ['brief', 'detailed']) {
          for (const row of rows) {
            await page.evaluate(({ panel, field, row, length }) => {
              const hub = window.__game.scene.getScene('Hub');
              hub.closeDialogue();
              window.__game.registry.set('storyLength', length);
              hub[field] = row;
              window.__qmPanels[panel]();
            }, { panel, field, row, length });
            for (let turn = 1; turn < 9; turn++) {
              await settle(1);
              const where = `${panel} ${row}, ${length}, page ${turn}`;
              problems.push(...(await phoneFaults(where)), ...(await game.panelOverflow(page)).map((o) => `${where}: ${o}`));
              const more = await page.evaluate((W) => {
                const walk = (list) => list.flatMap((o) => (o.list ? walk(o.list) : [o]));
                const on = walk(window.__game.scene.getScene('Hub').dialogueContainer.list).find((o) => o.text === '▶' && o.alpha === 1 && o.getBounds().centerX > W * 0.4);
                on?.emit('pointerdown', { id: 0 });
                return !!on;
              }, CANVAS_W);
              if (!more) break;
            }
          }
        }
      }
      // A finger on the mark of a world on Bloch's map takes that world and not its neighbour.
      for (const row of [1, 6]) {
        const taken = await page.evaluate((row) => {
          const hub = window.__game.scene.getScene('Hub');
          hub.closeDialogue();
          window.__game.registry.set('storyLength', 'detailed');
          hub.blochPreview = row;
          window.__qmPanels.bloch();
          const walk = (list) => list.flatMap((o) => (o.list ? walk(o.list) : [o]));
          const marks = walk(hub.dialogueContainer.list).filter((o) => o.input?.hitArea?.radius === 12);
          return marks.map((mark) => {
            const { centerX: x, centerY: y } = mark.getBounds();
            const near = Math.min(...marks.filter((m) => m !== mark).map((m) => Math.hypot(m.getBounds().centerX - x, m.getBounds().centerY - y)));
            return Math.round(near);
          });
        }, row);
        if (taken.length !== 10 || Math.min(...taken) < 13) problems.push(`Bloch's map from World ${row}: the marks stand ${taken.join(', ')} from their neighbours`);
      }
      // Two states a panel does not open in: Bloch once there are epochs to
      // choose from, and the crystal whose name makes the longest button.
      for (const [name, state] of Object.entries({
        'bloch with three epochs': { panel: 'bloch', registry: { epochUnlocked: 3 }, hub: { blochEpoch: 2 }, shows: '3' },
        'dresselhaus on a long name': { panel: 'dresselhaus', hub: { dresselhausPreview: 'Potassium Dihydrogen Phosphate' }, shows: 'Become Potassium Dihydrogen Phosphate' },
        'anderson on a long name': { panel: 'anderson', hub: { andersonHostPreview: 'Potassium Dihydrogen Phosphate' }, shows: 'Dope in Potassium Dihydrogen Phosphate' },
      })) {
        const shown = await page.evaluate(({ panel, registry, hub: fields, shows }) => {
          const hub = window.__game.scene.getScene('Hub');
          hub.closeDialogue();
          for (const [k, v] of Object.entries(registry ?? {})) window.__game.registry.set(k, v);
          Object.assign(hub, fields);
          window.__qmPanels[panel]();
          const texts = [];
          const walk = (list) => list.forEach((o) => (o.list ? walk(o.list) : o.text !== undefined && o.input && texts.push(o.text)));
          walk(hub.dialogueContainer.list);
          return texts.includes(shows) ? null : texts;
        }, state);
        if (shown) problems.push(`${name}: no "${state.shows}" among ${shown.join(', ')}`);
        await settle(1);
        problems.push(...(await phoneFaults(name)), ...(await game.panelOverflow(page)).map((o) => `${name}: ${o}`));
      }
      if (problems.length) return { pass: false, detail: `${problems.length}: ${problems.slice(0, 8).join(' | ')}` };
      return { pass: true, detail: `the title, the Lab and ${names.length} panels hold for a finger` };
    });
  }

  // The Settings panel's plates as they stand: the middle of each on the page,
  // the row it belongs to and whether it is the chosen one.
  const settingsPlates = () =>
    page.evaluate(async () => {
      const { PLATE_CHOSEN } = await import('/src/ui/theme.ts');
      const c = window.__game.canvas.getBoundingClientRect();
      const k = c.width / window.__game.scale.gameSize.width;
      const texts = window.__game.scene.getScene('Hub').dialogueContainer.list.filter((o) => typeof o.text === 'string');
      const names = texts.filter((o) => !o.input && o.style.color === '#ffffff');
      return texts
        .filter((o) => o.input?.enabled)
        .map((o) => {
          const b = o.getBounds();
          const row = names.filter((n) => n.y <= o.y + 1).pop();
          return { text: o.text, row: row?.text ?? null, chosen: o.style.backgroundColor === PLATE_CHOSEN, x: c.left + b.centerX * k, y: c.top + b.centerY * k };
        });
    });

  // Every value of every setting, pressed by a finger: its plate is the lit
  // one afterwards, the save holds it, and what it governs has followed.
  async function testEverySetting(shape) {
    return onPhone(async () => {
      if (!(await openRichLab(2))) return { pass: false, detail: 'the Lab never opened' };
      // What each row writes, and the values its plates stand for.
      const rows = await page.evaluate(async () => {
        const d = await import('/src/data/settings.ts');
        const of = (key, presets) => ({ key, values: presets.map((p) => p.value), labels: presets.map((p) => p.label) });
        window.__qmMusic = (await import('/src/audio/music.ts')).music;
        window.__qmMusic.getSfxBus();
        const hub = window.__game.scene.getScene('Hub');
        hub.closeDialogue();
        (await import('/src/scenes/panels/hubStations.ts')).showSettingsPanel(hub);
        return {
          Difficulty: of('difficultyTier', d.DIFFICULTY_TIER_PRESETS),
          'Enemy Density': of('encounterDensity', d.DENSITY_PRESETS),
          'World Size': of('worldSize', d.WORLD_SIZE_PRESETS),
          'Story Screens': of('storyScreensEnabled', d.ON_OFF_PRESETS),
          'Text Length': of('storyLength', d.STORY_LENGTH_PRESETS),
          'Tutorial Tips': of('tutorialTipsEnabled', d.ON_OFF_PRESETS),
          'Text Size': of('fontScale', d.FONT_SCALE_PRESETS),
          'Touch Controls': of('touchControls', d.TOUCH_CONTROLS_PRESETS),
          'Music Style': of('musicStyle', d.MUSIC_STYLE_PRESETS),
          'Music Volume': of('musicVolume', d.MUSIC_VOLUME_PRESETS),
          'Effects Volume': of('sfxVolume', d.SFX_VOLUME_PRESETS),
          tabs: d.SETTINGS_CATEGORIES.map((c) => c.label),
        };
      });
      const problems = [];
      const seen = new Set();
      let pressed = 0;
      const press = async (find) => {
        await settle(2);
        await game.pressable(page);
        const at = (await settingsPlates()).find(find);
        if (!at) return null;
        await page.touchscreen.tap(at.x, at.y);
        await settle(2);
        pressed += 1;
        return at;
      };
      for (const tab of rows.tabs) {
        if (!(await press((p) => p.text === tab && p.row === null))) problems.push(`no "${tab}" to press`);
        const here = [...new Set((await settingsPlates()).filter((p) => p.row && p.text !== 'Close').map((p) => p.row))];
        for (const row of here) {
          seen.add(row);
          // The language draws the room anew and full screen asks the browser:
          // each has its own test.
          if (row === 'Language' || row === 'Full Screen') continue;
          const what = rows[row];
          if (!what) {
            problems.push(`"${row}" is a setting this test does not know`);
            continue;
          }
          // The one that is on already comes last, so every press is a change.
          const order = [...what.labels.keys()];
          const now = await page.evaluate((key) => window.__game.registry.get(key), what.key);
          order.sort((a, b) => (what.values[a] === now) - (what.values[b] === now));
          for (const i of order) {
            const [label, value] = [what.labels[i], what.values[i]];
            if (!(await press((p) => p.row === row && p.text === label))) {
              problems.push(`${row} has no "${label}"`);
              continue;
            }
            const lit = (await settingsPlates()).filter((p) => p.row === row && p.chosen).map((p) => p.text);
            if (lit.join() !== label) problems.push(`${row}: "${label}" was pressed and "${lit.join()}" is lit`);
            const got = await page.evaluate(async (key) => {
              const saved = (await import('/src/data/save.ts')).loadSave(!!window.__game.registry.get('superpositionMode'));
              const m = window.__qmMusic;
              const follows = { musicStyle: m['style'], musicVolume: m['musicVolume'], sfxVolume: m['sfxVolume'] };
              return [window.__game.registry.get(key), saved[key], key in follows ? follows[key] : null];
            }, what.key);
            if (got[0] !== value || got[1] !== value) problems.push(`${row}: "${label}" left ${got[0]} in the game and ${got[1]} in the save`);
            else if (got[2] !== null && got[2] !== value) problems.push(`${row}: "${label}" reached the sound as ${got[2]}`);
          }
        }
      }
      for (const row of [...Object.keys(rows).filter((r) => r !== 'tabs'), 'Language', 'Full Screen']) if (!seen.has(row)) problems.push(`"${row}" was in none of the groups`);

      await press((p) => p.text === 'Presentation' && p.row === null);
      for (const [label, id] of [['Suomi', 'fi'], ['English', 'en']]) {
        await press((p) => p.text === label);
        const arrived = await until(async (id) => {
          const hub = window.__game.scene.getScene('Hub');
          return (await import('/src/i18n/index.ts')).language() === id && window.__game.scene.isActive('Hub') && !!hub.dialogueContainer?.active;
        }, id, 15000);
        if (!arrived) problems.push(`"${label}" did not change the language`);
        await settle(6);
      }
      if (problems.length) return { pass: false, detail: `${problems.length}: ${problems.slice(0, 8).join(' | ')}` };
      return { pass: true, detail: `${seen.size} settings, ${pressed} presses of a finger, each one kept` };
    }, shape);
  }

  // Full screen on a phone and on a tablet: by the button beside the picture
  // and by the row in Settings, both with a real touch, since a browser grants
  // it to nothing else. The button hides no other one on any shape of screen,
  // and where the browser refuses, the player is told what to do instead.
  async function testFullScreen() {
    const problems = [];
    const state = () => page.evaluate(() => [!!document.fullscreenElement, window.__game.scale.isFullscreen, !!document.getElementById('fullscreen-help')].map(Number).join(''));
    const becomes = (want) => until((want) => [!!document.fullscreenElement, window.__game.scale.isFullscreen, !!document.getElementById('fullscreen-help')].map(Number).join('') === want, want, 4000);
    const tapOn = async (selector) => {
      const at = await page.$eval(selector, (el) => {
        const b = el.getBoundingClientRect();
        return { x: b.left + b.width / 2, y: b.top + b.height / 2, inside: b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight, size: b.height };
      });
      if (!at.inside || at.size < 40) problems.push(`${selector} is out of the screen or too small`);
      await page.touchscreen.tap(at.x, at.y);
    };
    const shapes = { 'a phone': PHONE, 'a phone of 16 by 9': { ...PHONE, width: 640, height: 360 }, 'a tablet': TABLET, 'a wide tablet': { ...TABLET, width: 1280, height: 800 } };
    const failed = await (async () => {
      for (const [name, shape] of Object.entries(shapes)) {
        const got = await onPhone(async () => {
          if (!(await until(() => !!document.getElementById('fullscreen'), null, 5000))) return { pass: false, detail: `${name} has no button for full screen` };
          // Puppeteer lends the page a gesture with everything it runs there, so
          // the browser's own refusal is made here: full screen is granted to
          // the end of a touch and not to its beginning.
          await page.evaluate(() => {
            const own = Element.prototype.requestFullscreen;
            Element.prototype.requestFullscreen = function (...args) {
              return /^(touchend|pointerup|click)$/.test(window.event?.type) ? own.apply(this, args) : Promise.reject(new TypeError('no gesture'));
            };
          });
          for (const want of ['110', '000']) {
            await tapOn('#fullscreen');
            if (!(await becomes(want))) problems.push(`${name}: the button left ${await state()}, expected ${want}`);
          }
          if (!(await openRichLab(2))) return { pass: false, detail: 'the Lab never opened' };
          // Where the picture fills the screen the button lies over its corner.
          const hidden = await page.evaluate(async () => {
            const { LAB_STATIONS } = await import('/src/scenes/panels/hubStations.ts');
            const { SETTINGS_CATEGORIES } = await import('/src/data/settings.ts');
            const hub = window.__game.scene.getScene('Hub');
            const guardians = Object.values(window.__game.scene.getScene('Overworld').constructor['WORLD_GUARDIANS']);
            const settings = LAB_STATIONS.find((st) => st.label === 'Settings');
            const panels = {
              Lab: () => {},
              Qumatex: () => hub['showMaterialdex'](),
              ...Object.fromEntries(LAB_STATIONS.filter((st) => st !== settings).map((st) => [st.label, () => st.onClick(hub)])),
              ...Object.fromEntries(SETTINGS_CATEGORIES.map(({ id }) => [`Settings ${id}`, () => ((hub.settingsCategory = id), settings.onClick(hub))])),
              ...Object.fromEntries(guardians.map((g) => [g.id, () => g.open(hub)])),
            };
            const f = document.getElementById('fullscreen').getBoundingClientRect();
            const c = window.__game.canvas.getBoundingClientRect();
            const k = c.width / window.__game.scale.gameSize.width;
            const out = [];
            const under = (b) => c.left + b.right * k > f.left && c.left + b.left * k < f.right && c.top + b.top * k < f.bottom && c.top + b.bottom * k > f.top;
            for (const [panel, open] of Object.entries(panels)) {
              hub.closeDialogue();
              open();
              // A shop also shows the balance, and where the button does not hide it.
              if (guardians.some((g) => g.id === panel)) {
                hub.panelChrome.place();
                if (!hub.tokenText.visible) out.push(`the lost balance of ${panel}`);
                else if (under(hub.tokenText.getBounds())) out.push(`the balance of ${panel}`);
              }
              const walk = (list) => {
                for (const o of list) {
                  if (!o.visible) continue;
                  if (o.list) walk(o.list);
                  else if (o.input?.enabled && typeof o.text === 'string' && under(o.getBounds())) out.push(`"${o.text}" of ${panel}`);
                }
              };
              walk(hub.dialogueContainer ? hub.dialogueContainer.list : hub.children.list);
            }
            hub.closeDialogue();
            return out;
          });
          if (hidden.length) problems.push(`${name}: the button lies over ${hidden.slice(0, 4).join(', ')}`);

          await page.evaluate(() => {
            const hub = window.__game.scene.getScene('Hub');
            hub.settingsCategory = 'presentation';
            return import('/src/scenes/panels/hubStations.ts').then((m) => m.showSettingsPanel(hub));
          });
          const pick = async (label) => {
            await settle(3);
            await game.pressable(page);
            const at = (await settingsPlates()).find((p) => p.row === 'Full Screen' && p.text === label);
            if (!at) return void problems.push(`${name}: Settings has no Full Screen "${label}"`);
            await page.touchscreen.tap(at.x, at.y);
          };
          for (const [label, want] of [['On', '110'], ['Off', '000']]) {
            await pick(label);
            if (!(await becomes(want))) problems.push(`${name}: "${label}" in Settings left ${await state()}, expected ${want}`);
            await settle(3);
            const lit = (await settingsPlates()).filter((p) => p.row === 'Full Screen' && p.chosen).map((p) => p.text).join();
            if (lit !== label) problems.push(`${name}: "${lit}" is lit after "${label}"`);
          }
          // An app around a WebView that never answers.
          await page.evaluate(() => {
            const own = Element.prototype.requestFullscreen;
            Element.prototype.requestFullscreen = () => new Promise(() => {});
            window.__qmAnswers = () => (Element.prototype.requestFullscreen = own);
          });
          await tapOn('#fullscreen');
          if (!(await becomes('001'))) problems.push(`${name}: nothing is said where the browser does not answer`);
          else await tapOn('#fullscreen-help button');
          await page.evaluate(() => window.__qmAnswers());
          // An iPhone.
          await page.evaluate(() => Object.defineProperty(document, 'fullscreenEnabled', { value: false }));
          await tapOn('#fullscreen');
          if (!(await becomes('001'))) problems.push(`${name}: nothing is said where the browser has no full screen`);
          else {
            await tapOn('#fullscreen-help button');
            if (!(await becomes('000'))) problems.push(`${name}: the note about full screen does not close`);
          }
          return { pass: true, detail: '' };
        }, shape);
        if (!got.pass) return got;
      }
      return null;
    })();
    if (failed) return failed;
    if (problems.length) return { pass: false, detail: `${problems.length}: ${problems.slice(0, 6).join(' | ')}` };
    return { pass: true, detail: 'by the button and by Settings, on four shapes of screen' };
  }

  // What the page lays over the canvas keeps its own presses: the full screen
  // button, the note it can bring and the sheet of an upright phone, with a
  // question open under them. The sheet is there also where the game was opened
  // from its icon and the button is not.
  async function testPressOnThePage() {
    const problems = [];
    const heard = () => page.evaluate(() => window.__heard);
    const tapOn = async (selector) => {
      const at = await page.$eval(selector, (el) => {
        const b = el.getBoundingClientRect();
        return [b.left + b.width / 2, b.top + b.height / 2];
      });
      await page.touchscreen.tap(...at);
      await settle(3);
    };
    const ask = async () => {
      await resetRegistryOnly();
      await jumpToScene('Overworld', { world: 1, regenerate: true });
      if (!(await waitScene('Overworld'))) return false;
      await game.pressable(page);
      await page.evaluate(async () => {
        const { WORLD_QUESTIONS } = await import('/src/data/quiz.ts');
        const { getWildPool } = await import('/src/data/materials.ts');
        const s = window.__game.scene.getScene('Overworld');
        s.closeDialogue();
        const question = WORLD_QUESTIONS[1].find((q) => !/\$/.test(q.prompt + q.correct + q.incorrect));
        s.renderEncounterPage(getWildPool(1)[0], question, [{ text: question.incorrect, correct: false }, { text: question.correct, correct: true }], 0);
        window.__asked = s.dialogueContainer;
        // Counted where Phaser takes a press in: a plate that acts on one keeps
        // it from the scene's own listeners.
        const manager = window.__game.input;
        for (const down of ['onTouchStart', 'onMouseDown']) {
          delete manager[down];
          const own = manager[down];
          manager[down] = function (...args) {
            window.__heard++;
            return own.apply(this, args);
          };
        }
        window.__heard = 0;
      });
      await settle(3);
      return game.pressable(page);
    };
    const stays = () => page.evaluate(() => window.__game.scene.isActive('Overworld') && window.__game.scene.getScene('Overworld').dialogueContainer === window.__asked);
    const upright = async (name, shape) => {
      await page.setViewport({ ...shape, width: shape.height, height: shape.width, isLandscape: false });
      await settle(6);
      if (!(await until(() => getComputedStyle(document.getElementById('turn')).display !== 'none', null, 4000))) problems.push(`${name}: nothing asks for the turn`);
      await tapOn('#turn-text');
      if (await heard()) problems.push(`${name}: a press on the sheet that asks for the turn reaches the game`);
      await page.setViewport(shape);
      await settle(6);
      await page.evaluate(() => (window.__heard = 0));
    };
    const shapes = { 'a phone': PHONE, 'a phone of 16 by 9': { ...PHONE, width: 640, height: 360 } };
    for (const [name, shape] of Object.entries(shapes)) {
      const got = await onPhone(async () => {
        await page.evaluate(() => (Element.prototype.requestFullscreen = () => Promise.reject(new TypeError('refused'))));
        if (!(await ask())) return { pass: false, detail: 'the question never opened' };
        for (const [selector, what] of [['#fullscreen', 'the full screen button'], ['#fullscreen-help p', 'the full screen note'], ['#fullscreen-help button', 'Close of the full screen note']]) {
          await tapOn(selector);
          if (await heard()) problems.push(`${name}: a press on ${what} reaches the game`);
          await page.evaluate(() => (window.__heard = 0));
          if (selector === '#fullscreen') await page.waitForSelector('#fullscreen-help', { timeout: 5000 });
        }
        if (await page.$('#fullscreen-help')) problems.push(`${name}: the note does not close`);
        // Longer than the game waits for a browser that never answers.
        await sleep(1700);
        if (await page.$('#fullscreen-help')) problems.push(`${name}: the note comes back`);
        await upright(name, shape);

        // The canvas hears its own presses, and the button leaves the right
        // answer on the screen.
        if (!(await ask())) return { pass: false, detail: 'the question never opened again' };
        const wrong = await page.evaluate(() => {
          const b = window.__asked.list.find((o) => typeof o.text === 'string' && o.input?.enabled).getBounds();
          const c = window.__game.canvas.getBoundingClientRect();
          const k = c.width / window.__game.scale.gameSize.width;
          return [c.left + b.centerX * k, c.top + b.centerY * k];
        });
        await page.touchscreen.tap(...wrong);
        await settle(3);
        if ((await heard()) !== 1 || !(await stays())) problems.push(`${name}: a wrong answer was heard ${await heard()} times`);
        await game.pressable(page);
        await tapOn('#fullscreen');
        if (!(await stays())) problems.push(`${name}: the full screen button closes the right answer`);
        return { pass: true, detail: '' };
      }, shape);
      if (!got.pass) return got;
    }
    const installed = await onPhone(async () => {
      await page.evaluateOnNewDocument(() => Object.defineProperty(navigator, 'standalone', { value: true }));
      await page.reload();
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the game never opened from its icon' };
      if (await page.$('#fullscreen')) problems.push('the game opened from its icon still has the button');
      if (!(await ask())) return { pass: false, detail: 'the question never opened from the icon' };
      await upright('opened from its icon', PHONE);
      return { pass: true, detail: '' };
    });
    if (!installed.pass) return installed;
    if (problems.length) return { pass: false, detail: `${problems.length}: ${problems.slice(0, 6).join(' | ')}` };
    return { pass: true, detail: 'the button, the note and the sheet keep their presses, on two shapes and from the icon' };
  }

  // Panels that rebuild under the pressing finger: the second press of a
  // double tap changes nothing, and the row acted on stays the marked one.
  async function testPanelsUnderTheFinger() {
    return onPhone(async () => {
      if (!(await openRichLab(1.5))) return { pass: false, detail: 'the Lab never opened' };
      const got = await page.evaluate(async () => {
        const { armPressGrace, inPressGrace } = await import('/src/ui/pressGrace.ts');
        const { PLATE_CHOSEN } = await import('/src/ui/theme.ts');
        const { MOVES, findMaterialByName } = await import('/src/data/materials.ts');
        const r = window.__game.registry;
        const hub = window.__game.scene.getScene('Hub');
        const guardians = Object.values(window.__game.scene.getScene('Overworld').constructor['WORLD_GUARDIANS']);
        const open = (id) => (hub.closeDialogue(), guardians.find((g) => g.id === id).open(hub));
        const texts = () => {
          const out = [];
          const walk = (list) => list.forEach((o) => (o.list ? walk(o.list) : typeof o.text === 'string' && out.push(o)));
          walk([...(hub.dialogueContainer?.list ?? []), ...hub.children.list.filter((o) => typeof o.text === 'string')]);
          return out;
        };
        const press = (label) => {
          const btn = texts().find((o) => o.input?.enabled && o.text.startsWith(label));
          if (!btn) throw new Error(`no "${label}" to press`);
          btn.emit('pointerdown', hub.input.activePointer);
        };
        const calm = async () => {
          while (inPressGrace()) await new Promise((done) => setTimeout(done, 20));
        };
        // A list row is trimmed to its column, so it is matched by its start.
        const marked = (name) => texts().some((o) => o.input && o.style.backgroundColor === PLATE_CHOSEN && name.startsWith(o.text.replace(/[.…]+$/, '')));
        const problems = [];

        hub.closeDialogue();
        await calm();
        press('Qumatex');
        press('Close');
        if (!hub.dialogueContainer) problems.push('a double tap on Qumatex closed it again');

        hub.closeDialogue();
        hub.settingsCategory = 'presentation';
        await calm();
        press('Settings');
        await calm();
        press('Large');
        press('Normal');
        if (r.get('fontScale') !== 2) problems.push(`a double tap on Large set the text size to ${r.get('fontScale')}`);
        r.set('fontScale', 1.5);

        const host = 'Barium Titanate';
        const move = findMaterialByName(host).moves[0];
        r.set('andersonDopant', null);
        r.set('andersonUnlockedHosts', []);
        r.set('defeatedMaterials', ['Aluminum', host, 'Graphene', 'Iron'].map((name) => findMaterialByName(name)));
        r.set('unlockedMoves', r.get('unlockedMoves').filter((id) => id !== move));
        open('anderson');
        hub.andersonHostPreview = host;
        hub.dialogueContainer.destroy(true);
        guardians.find((g) => g.id === 'anderson').open(hub);
        await calm();
        press(`Dope in ${host}`);
        await calm();
        press(MOVES[move].name);
        press('Remove');
        if (r.get('andersonDopant') !== host) problems.push('a double tap on a move took the impurity out again');
        if (!marked(host)) problems.push(`${host} was doped in and is not the marked row`);

        const graphene = findMaterialByName('Graphene');
        r.set('playerForm', graphene);
        hub.playerMaterial = graphene;
        r.set('unlockedMoves', ['thermalFluctuation']);
        open('noether');
        await calm();
        const learn = texts().find((o) => o.input?.enabled && o.text.startsWith('Learn ')).text.slice(6);
        press('Learn ');
        if (r.get('unlockedMoves').length !== 2) problems.push(`${learn} was not learned`);
        if (!marked(learn)) problems.push(`${learn} was learned and is not the marked row`);
        hub.closeDialogue();
        armPressGrace(0);
        return problems;
      });
      if (got.length) return { pass: false, detail: got.join(' | ') };
      return { pass: true, detail: 'Qumatex, Settings, Anderson and Noether keep their state and their row' };
    });
  }

  // What two quick taps, or two fingers, do on a phone at the largest text, by real touch
  // events that go through the game's own hit test. What opened inside the first tap is known
  // to that test once it is drawn, and a slow renderer can take longer over it than the
  // grace lasts, so the clock stands still between the two.
  async function testTapsAndFingers() {
    return onPhone(async () => {
      const problems = [];
      const helpers = () =>
        page.evaluate(() => {
          const canvas = window.__game.canvas;
          const flat = (list) => list.flatMap((o) => (o.list ? flat(o.list) : [o]));
          const touch = (type, id, x, y) => {
            const c = canvas.getBoundingClientRect();
            const k = c.width / window.__game.scale.gameSize.width;
            const at = { clientX: c.left + x * k, clientY: c.top + y * k, pageX: c.left + x * k, pageY: c.top + y * k };
            const one = new Touch({ identifier: id, target: canvas, ...at });
            canvas.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [one], changedTouches: [one] }));
          };
          const tap = (x, y) => {
            touch('touchstart', 7, x, y);
            touch('touchend', 7, x, y);
          };
          const drawn = (n = 2) => new Promise((done) => window.__game.events.once('postrender', () => (n > 1 ? drawn(n - 1).then(done) : done())));
          // Returns what `look` saw between the two taps and after them.
          const twice = async (x, y, look) => {
            const at = performance.now();
            performance.now = () => at;
            try {
              tap(x, y);
              await drawn();
              const between = look();
              tap(x, y);
              return [between, look()];
            } finally {
              delete performance.now;
            }
          };
          window.__qmTouch = { flat, touch, tap, drawn, twice };
        });

      // The title: a second tap on the erase line leaves its question open, also where the line
      // and Cancel overlap, and a tap beside a button of the question is that button's.
      const question = async (fn, arg) => {
        await page.evaluate(async () => {
          const { defaultSave, persistFromRegistry } = await import('/src/data/save.ts');
          const r = window.__game.registry;
          localStorage.clear();
          for (const [k, v] of Object.entries({ ...defaultSave(false), fontScale: 2 })) r.set(k, v);
          persistFromRegistry(r);
          window.__game.scene.getScene('Title').scene.restart();
        });
        await settle(6);
        await game.pressable(page);
        return page.evaluate(fn, arg);
      };
      await helpers();
      const again = await question(() => {
        const { flat } = window.__qmTouch;
        const t = window.__game.scene.getScene('Title');
        const on = (list, label) => flat(list).find((o) => o.input?.enabled && o.text?.startsWith(label));
        const line = on(t.children.list, 'New Game').getBounds();
        t['confirmNewGame']();
        const both = Phaser.Geom.Rectangle.Intersection(line, on(t['popup'].list, 'Cancel').getBounds());
        t['popup'].destroy();
        t['popup'] = null;
        return { x: both.centerX, y: both.centerY, room: Math.min(both.width, both.height) };
      });
      if (again.room < 4) problems.push('the erase line and Cancel no longer overlap, so nothing is tested there');
      const open = await question(({ x, y }) => {
        const t = window.__game.scene.getScene('Title');
        return window.__qmTouch.twice(x, y, () => !!t['popup']);
      }, again);
      if (!open[0]) problems.push('a tap on the erase line asks nothing');
      else if (!open[1]) problems.push('a double tap on the erase line closes its question again');
      for (const side of ['above', 'below', 'right of']) {
        await question(() => window.__game.scene.getScene('Title')['confirmNewGame']());
        await settle(3);
        await game.pressable(page);
        const stays = await page.evaluate((side) => {
          const t = window.__game.scene.getScene('Title');
          const b = window.__qmTouch.flat(t['popup'].list).find((o) => o.text === 'Cancel').getBounds();
          const [x, y] = { above: [b.centerX, b.top - 5], below: [b.centerX, b.bottom + 5], 'right of': [b.right + 5, b.centerY] }[side];
          window.__qmTouch.tap(x, y);
          return !!t['popup'];
        }, side);
        if (stays) problems.push(`a touch 5 px ${side} Cancel on the title does nothing`);
      }

      // The Lab: whatever opens a panel is tapped twice, at every place where something to
      // press of that panel comes up under it. The panel stays as it opened.
      if (!(await openRichLab(2))) return { pass: false, detail: 'the Lab never opened' };
      await helpers();
      const lab = await page.evaluate(async () => {
        const { inPressGrace } = await import('/src/ui/pressGrace.ts');
        const { PLATE_CHOSEN } = await import('/src/ui/theme.ts');
        const { flat, tap, drawn, twice } = window.__qmTouch;
        const hub = window.__game.scene.getScene('Hub');
        const calm = async () => {
          while (inPressGrace()) await new Promise((done) => setTimeout(done, 20));
        };
        const pressable = (list) => flat(list).filter((o) => o.visible && o.input?.enabled && o.input.hitArea);
        const panel = () => hub.dialogueContainer && flat(hub.dialogueContainer.list);
        const state = () => panel()?.filter((o) => typeof o.text === 'string' && (o.style.backgroundColor === PLATE_CHOSEN || /^\d+\/\d+$/.test(o.text))).map((o) => o.text).join(', ');
        const close = async () => {
          if (hub.dialogueContainer) hub.closeDialogue();
          await drawn();
          await calm();
        };
        const out = [];
        let pairs = 0;
        const door = hub['doorLabel']();
        const spots = pressable(hub.children.list).filter((o) => o.text !== door && o._text !== door).map((o) => o.getBounds());
        for (const spot of spots) {
          await close();
          tap(spot.centerX, spot.centerY);
          if (!panel()) {
            out.push(`nothing opens at ${Math.round(spot.centerX)},${Math.round(spot.centerY)}`);
            continue;
          }
          const under = pressable(hub.dialogueContainer.list).map((o) => [o.text, Phaser.Geom.Rectangle.Intersection(spot, o.getBounds())]).filter(([, b]) => b.width > 3 && b.height > 3);
          for (const [label, { centerX: x, centerY: y }] of under) {
            await close();
            const [[was, before], [now, after]] = await twice(x, y, () => [hub.dialogueContainer, state()]);
            pairs += 1;
            if (!was || now !== was || after !== before) out.push(`a double tap at ${Math.round(x)},${Math.round(y)} also presses "${label}"`);
          }
        }
        // A list is walked through as fast as one likes: a page of Qumatex turned takes
        // the next press at once.
        await close();
        hub['showMaterialdex']();
        const pages = [];
        for (let i = 0; i < 2; i++) {
          panel().find((o) => o.input && o.text === '▶' && o.alpha === 1).emit('pointerdown', hub.input.activePointer);
          pages.push(panel().find((o) => /^\d+\/\d+$/.test(o.text)).text.split('/')[0]);
        }
        if (pages.join() !== '2,3') out.push(`two quick presses on the arrow of Qumatex lead to page ${pages.join(' and ')}`);
        hub.closeDialogue();
        return { out, pairs };
      });
      problems.push(...lab.out);
      if (lab.pairs < 8) problems.push(`only ${lab.pairs} double taps in the Lab`);

      // A guardian in a world: the second tap on the offer to talk buys nothing of the panel.
      await jumpToScene('Overworld', { world: 10, regenerate: true });
      if (!(await waitOverworldActive(10))) return { pass: false, detail: 'World 10 never opened' };
      await resolveOverworldDialogue(15);
      await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        s['playerTile'] = { x: s['midTile'].x, y: s['midTile'].y + 1 };
        s['camPos'] = { ...s['playerTile'] };
      });
      if (!(await until(() => window.__game.scene.getScene('Overworld')['guardianPrompt'].visible))) return { pass: false, detail: 'the guardian of World 10 offers no talk' };
      await settle(3);
      await game.pressable(page);
      const offer = await page.evaluate(async () => {
        const { flat, twice } = window.__qmTouch;
        const s = window.__game.scene.getScene('Overworld');
        const r = window.__game.registry;
        const plate = s['guardianPrompt'].getBounds();
        // Something has to be for sale. The fight below needs the attacks again.
        const attacks = r.get('unlockedMoves');
        r.set('unlockedMoves', []);
        s['talkToGuardian']();
        const spend = flat(s['dialogueContainer'].list).find((o) => o.input?.enabled && o.text?.startsWith('Unlock '));
        const both = spend && Phaser.Geom.Rectangle.Intersection(plate, spend.getBounds());
        if (!both || both.width < 4 || both.height < 4) return 'the offer of World 10 and the button that unlocks no longer overlap, so nothing is tested there';
        s.closeDialogue();
        const { inPressGrace } = await import('/src/ui/pressGrace.ts');
        while (inPressGrace() || !s['guardianPrompt'].visible) await new Promise((done) => setTimeout(done, 20));
        const [[was, before], [now, after]] = await twice(both.centerX, both.centerY, () => [s['dialogueContainer'], r.get('qumatessence')]);
        r.set('unlockedMoves', attacks);
        if (!was) return 'a tap on the offer of World 10 opens nothing';
        return now === was && after === before ? null : `a double tap on the offer of World 10 spends ${before - after}`;
      });
      if (offer) problems.push(offer);

      // The walking arrows under two fingers and under one that slides.
      await jumpToScene('Overworld', { world: 2, regenerate: true });
      if (!(await waitOverworldActive(2))) return { pass: false, detail: 'World 2 never opened' };
      await resolveOverworldDialogue(15);
      await until(() => window.__game.scene.getScene('Overworld')['touchPad']?.held && window.__game.scene.getScene('Overworld')['touchPad'].held().dx === 0);
      await settle(3);
      problems.push(
        ...(await page.evaluate(() => {
          const { flat, touch } = window.__qmTouch;
          const s = window.__game.scene.getScene('Overworld');
          const plates = flat(s.children.list).filter((o) => o.type === 'Rectangle' && o.input && o.width === 62).map((o) => ({ o, x: o.getBounds().centerX, y: o.getBounds().centerY }));
          if (plates.length !== 4) return [`${plates.length} walking arrows`];
          const by = (pick) => plates.reduce((a, b) => (pick(b) < pick(a) ? b : a));
          const at = { up: by((p) => p.y), down: by((p) => -p.y), left: by((p) => p.x), right: by((p) => -p.x), off: { x: 430, y: 200 } };
          const out = [];
          const does = (what, type, id, where, want, lit) => {
            touch(type, id, at[where].x, at[where].y);
            const { dx, dy } = s['touchPad'].held();
            const now = { '0,-1': 'up', '0,1': 'down', '-1,0': 'left', '1,0': 'right', '0,0': 'none' }[`${dx},${dy}`];
            const shines = plates.filter((p) => p.o.fillAlpha > 0.6).length;
            if (now !== want || shines !== lit) out.push(`the walking arrows: ${what} leads to ${now} with ${shines} lit, not ${want} with ${lit}`);
          };
          does('a finger on Up', 'touchstart', 1, 'up', 'up', 1);
          does('a second one on Right', 'touchstart', 2, 'right', 'right', 2);
          does('the second one lifted', 'touchend', 2, 'right', 'up', 1);
          does('the first slid to Left', 'touchmove', 1, 'left', 'left', 1);
          does('the first slid off', 'touchmove', 1, 'off', 'none', 0);
          does('the first slid back to Down', 'touchmove', 1, 'down', 'down', 1);
          does('a second one on Down too', 'touchstart', 2, 'down', 'down', 1);
          does('the first lifted from Down', 'touchend', 1, 'down', 'down', 1);
          does('the second lifted beside the arrows', 'touchend', 2, 'off', 'none', 0);
          return out;
        }))
      );

      // An attack under the lock neither lights up nor sounds, and does both without it.
      const wild = await page.evaluate(async () => (await import('/src/data/materials.ts')).findMaterialByName('Nickel Oxide'));
      await jumpToScene('Battle', { world: 1, attackMultiplier: 1, isRival: false, wild });
      if (!(await waitScene('Battle'))) return { pass: false, detail: 'the battle never opened' };
      await until(() => {
        const s = window.__game.scene.getScene('Battle');
        return !s['turnLock'] && s['moveMenu']?.visible && s['moveMenu'].alpha === 1;
      });
      await game.pressable(page);
      const answers = await page.evaluate(() => {
        const { flat, touch } = window.__qmTouch;
        const s = window.__game.scene.getScene('Battle');
        const row = flat(s['moveMenu'].list).find((o) => o.input?.enabled && o.width > 150);
        const { centerX: x, centerY: y } = row.getBounds();
        let sounds = 0;
        const start = OscillatorNode.prototype.start;
        OscillatorNode.prototype.start = function (...args) {
          sounds += 1;
          return start.apply(this, args);
        };
        // Only the press of the plate itself: what the attack does is not run.
        const cast = row.listeners('pointerdown').pop();
        row.off('pointerdown', cast);
        const seen = {};
        for (const locked of [true, false]) {
          s['turnLock'] = locked;
          sounds = 0;
          let drawn = 0;
          row.updateText = function () {
            drawn += 1;
            return Phaser.GameObjects.Text.prototype.updateText.call(this);
          };
          touch('touchstart', 7, x, y);
          seen[locked ? 'locked' : 'free'] = { sounds, drawn };
          touch('touchend', 7, x, y);
          delete row.updateText;
        }
        OscillatorNode.prototype.start = start;
        return seen;
      });
      if (answers.locked.sounds || answers.locked.drawn) problems.push(`an attack under the lock answers a press with ${answers.locked.sounds} sounds and ${answers.locked.drawn} drawings`);
      if (!answers.free.sounds || !answers.free.drawn) problems.push(`a free attack answers a press with ${answers.free.sounds} sounds and ${answers.free.drawn} drawings`);

      if (problems.length) return { pass: false, detail: `${problems.length}: ${problems.slice(0, 14).join(' | ')}` };
      return { pass: true, detail: `the title, ${lab.pairs} double taps in the Lab, one at a guardian in a world, the walking arrows and the locked menu hold` };
    });
  }

  // A list costs what it shows: a picked row is drawn anew with the one that was picked
  // before, each once, and a name too long for its row is cut before it is drawn.
  async function testRowsDrawnOnce() {
    if (!(await openRichLab(2))) return { pass: false, detail: 'the Lab never opened' };
    const problems = await page.evaluate(async () => {
      const { LAB_STATIONS } = await import('/src/scenes/panels/hubStations.ts');
      const { PLATE_CHOSEN, PLATE_IDLE } = await import('/src/ui/theme.ts');
      const { inPressGrace } = await import('/src/ui/pressGrace.ts');
      const hub = window.__game.scene.getScene('Hub');
      const guardians = Object.values(window.__game.scene.getScene('Overworld').constructor['WORLD_GUARDIANS']);
      const flat = (list) => list.flatMap((o) => (o.list ? flat(o.list) : [o]));
      const proto = Phaser.GameObjects.Text.prototype;
      const draw = proto.updateText;
      const drawn = new Map();
      proto.updateText = function () {
        drawn.set(this, (drawn.get(this) ?? 0) + 1);
        return draw.call(this);
      };
      const out = [];
      try {
        const rows = () => flat(hub.dialogueContainer.list).filter((o) => o.input && o.height > 20 && [PLATE_CHOSEN, PLATE_IDLE].includes(o.style?.backgroundColor));
        let cut = 0;
        const panels = { ...Object.fromEntries(LAB_STATIONS.map((st) => [st.label, () => st.onClick(hub)])), ...Object.fromEntries(guardians.map((g) => [g.id, () => g.open(hub)])) };
        for (const [name, open] of Object.entries(panels)) {
          hub.closeDialogue();
          drawn.clear();
          open();
          cut += rows().filter((o) => o._text.includes('…')).length;
          const most = [...drawn].reduce((a, b) => (b[1] > a[1] ? b : a));
          // A row is made, fitted with its plate and its fixed size, and that is all.
          if (rows().includes(most[0]) && most[1] > 6) out.push(`${name} draws "${most[0].text}" ${most[1]} times as it opens`);
        }
        if (!cut) out.push('no list has a name to cut');
        panels.Qumatex = () => hub['showMaterialdex']();
        for (const name of ['Moves', 'Story', 'Qumatex']) {
          hub.closeDialogue();
          panels[name]();
          const here = rows();
          const next = here.find((o) => o.style.backgroundColor === PLATE_IDLE);
          while (inPressGrace()) await new Promise((done) => setTimeout(done, 20));
          drawn.clear();
          next.emit('pointerdown', hub.input.activePointer);
          if (!next.active) {
            out.push(`${name}: a pick makes the whole list anew`);
            continue;
          }
          const count = here.map((o) => drawn.get(o) ?? 0);
          const lit = here.filter((o) => o.style.backgroundColor === PLATE_CHOSEN);
          if (lit.length !== 1 || lit[0] !== next) out.push(`${name}: "${next.text}" was pressed and ${lit.map((o) => `"${o.text}"`).join(', ')} stands chosen`);
          // The pressed plate also darkens and lights up again by its own.
          if (count.reduce((a, b) => a + b, 0) > 3) out.push(`${name}: a pick draws its ${here.length} rows ${count.join(', ')} times`);
        }
      } finally {
        proto.updateText = draw;
        hub.closeDialogue();
      }
      return out;
    });
    if (problems.length) return { pass: false, detail: problems.slice(0, 8).join(' | ') };
    return { pass: true, detail: 'a pick draws two rows, and a long name is cut before it is drawn' };
  }

  // The last boss is fought with the arena pulled back under a second camera,
  // so the arena's own coordinates are not the menu's: a touch on open ground
  // must not press the button that stands where the arena's camera puts it.
  async function touchesInTheLastStage() {
    const rival = await page.evaluate(async () => (await import('/src/data/materials.ts')).getRival(10));
    await jumpToScene('Battle', { world: 10, attackMultiplier: 1, isRival: true, wild: rival });
    if (!(await waitScene('Battle'))) return ['the last battle never opened'];
    await settle(30);
    await page.evaluate(() => {
      const s = window.__game.scene.getScene('Battle');
      s['turnLock'] = true;
      s['standFinaleForm'](3);
    });
    const live = () => {
      const s = window.__game.scene.getScene('Battle');
      return !s['turnLock'] && Math.abs(s.cameras.main.zoom - s['arenaZoom']) < 1e-3;
    };
    if (!(await until(live, null, 20000))) return ['the last stage never went live'];
    await settle(4);
    const spots = await page.evaluate(() => {
      const s = window.__game.scene.getScene('Battle');
      const c = window.__game.canvas.getBoundingClientRect();
      const { width: W, height: H } = window.__game.scale.gameSize;
      const k = c.width / W;
      const boxes = [];
      const walk = (list) => {
        for (const o of list) {
          if (o.list) walk(o.list);
          else if (o.visible && o.input?.enabled && o.input.hitArea instanceof Phaser.Geom.Rectangle) {
            const m = o.getWorldTransformMatrix();
            const a = o.input.hitArea;
            const x = m.tx - o.displayOriginX + a.x;
            const y = m.ty - o.displayOriginY + a.y;
            boxes.push({ l: x, r: x + a.width, t: y, b: y + a.height, text: o.text });
          }
        }
      };
      walk(s.children.list);
      const away = (b, x, y) => Math.hypot(Math.max(b.l - x, 0, x - b.r), Math.max(b.t - y, 0, y - b.b));
      const z = s.cameras.main.zoom;
      // The moves, which are what a press casts; the page arrows are narrower.
      const rows = boxes.filter((b) => b.r - b.l > 150);
      let open = null;
      for (let y = 10; y < H - 10 && !open; y += 5)
        for (let x = 10; x < W - 10 && !open; x += 5) {
          // A finger reaches about 10 past a row this tall.
          if (boxes.some((b) => away(b, x, y) < 16)) continue;
          const [ax, ay] = [W / 2 + (x - W / 2) / z, H / 2 + (y - H / 2) / z];
          if (rows.some((b) => away(b, ax, ay) === 0)) open = { x: c.left + x * k, y: c.top + y * k };
        }
      const row = rows[0];
      return { open, beside: row && { x: c.left + row.l * k - 5, y: c.top + ((row.t + row.b) / 2) * k, text: row.text }, zoom: z };
    });
    if (!spots.open || !spots.beside) return [`the last stage gave no place to touch: ${JSON.stringify(spots)}`];
    const taken = () => page.evaluate(() => window.__game.scene.getScene('Battle')['turnLock']);
    await page.touchscreen.tap(spots.open.x, spots.open.y);
    await settle(3);
    const out = [];
    if (await taken()) out.push('last stage: a touch on open ground cast a move');
    else {
      await page.touchscreen.tap(spots.beside.x, spots.beside.y);
      await settle(3);
      if (!(await taken())) out.push(`last stage: a touch 5 px beside "${spots.beside.text}" did not press it`);
    }
    return out;
  }

  const editionAddress = (more = '') => `${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum${more}`;
  // The title of the edition, opened with nothing saved or with a run to continue.
  const openEditionTitle = async (saved, more) => {
    await page.evaluate(async (saved) => {
      const { defaultSave } = await import('/src/data/save.ts');
      localStorage.clear();
      if (saved) localStorage.setItem('qm-rpg-save-story-v1', JSON.stringify(defaultSave(false)));
    }, saved);
    await page.goto(editionAddress(more));
    if (!(await waitScene('Title', 60000))) throw new Error('the title never opened');
    await settle(4);
  };

  // Everything on the title of the edition stands on its middle: the line under the name, the
  // main button, and the middle one of the three modes under it. The other two are as far
  // away to the left as to the right, all three are equally wide, and each caption stands
  // under its own.
  async function testTitleAxis() {
    const problems = [];
    let rows = 0;
    const read = () =>
      page.evaluate(() => {
        const box = (o) => ((b) => ({ text: o.text || o.name, x: b.centerX, y: b.top, left: b.left, right: b.right, wide: b.width, area: !o.input || o.input.hitArea.width === o.width }))(o.getBounds());
        const list = window.__game.scene.getScene('Title').root.list;
        const words = list.filter((o) => o.type === 'Text');
        const plates = words.filter((o) => o.input && o.style.backgroundColor).map(box);
        return {
          line: list.filter((o) => o.type === 'Image' && o.name).map(box),
          main: plates[0],
          modes: plates.slice(1),
          loose: words.filter((o) => !o.style.backgroundColor).map(box),
        };
      });
    const look = async (where) => {
      const { line, main, modes, loose } = await read();
      const middle = CANVAS_W / 2;
      const say = (what, got) => problems.push(`${where}: ${what} ${JSON.stringify(got)}`);
      const off = (a, b) => Math.abs(a - b) > 1;
      if (line.length !== 1 || modes.length !== 3) return say('not one line and three modes', { line, modes });
      const [left, centre, right] = modes;
      const captions = loose.filter((o) => o.y > left.y).slice(0, 3);
      for (const o of [line[0], main, centre, ...loose.filter((o) => !captions.includes(o))]) if (off(o.x, middle)) say('beside the middle', o);
      if (off(middle - left.x, right.x - middle)) say('the modes are not as far to both sides', modes);
      if (off(left.wide, centre.wide) || off(right.wide, centre.wide)) say('the modes are not equally wide', modes);
      if (left.left < 4 || right.right > CANVAS_W - 4 || left.right > centre.left - 8) say('the row does not fit', modes);
      captions.forEach((o, i) => off(o.x, modes[i].x) && say('a caption beside its mode', o));
      for (const o of [main, ...modes]) if (!o.area) say('the touch area is not the button', o);
      rows++;
    };
    const everyOne = async (shape) => {
      for (const language of ['en', 'fi']) {
        for (const saved of [false, true]) {
          await openEditionTitle(saved, `&lang=${language}`);
          for (const scale of [1, 1.5, 2]) {
            await page.evaluate((scale) => {
              const title = window.__game.scene.getScene('Title');
              window.__game.registry.set('fontScale', scale);
              title['redrawContent'](window.__game.registry);
            }, scale);
            await settle(2);
            await look(`${shape}, ${language}, ${saved ? 'a save' : 'no save'}, text ${scale}`);
          }
        }
      }
      return null;
    };
    const desk = page;
    await wirePage();
    try {
      await page.goto(GAME_URL);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await everyOne('a computer');
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
    await onPhone(() => everyOne('a phone'));
    if (rows + problems.length < 24) problems.push(`only ${rows} of 24 looks`);
    return problems.length ? { pass: false, detail: problems.slice(0, 6).join(' | ') } : { pass: true, detail: `${rows} looks, two languages, three sizes, with and without a save, on a computer and on a phone` };
  }

  // The crystals of the title hang over the country, whole inside the picture, and none is
  // under the full screen button. A body reaches at most 1.25 of its size from its middle.
  async function testTitleCrystals() {
    const problems = [];
    const told = [];
    for (const [where, shape] of Object.entries({ 'a phone': PHONE, 'a phone of 16 by 9': { ...PHONE, width: 640, height: 360 }, 'a small phone': { ...PHONE, width: 568, height: 320 }, 'a tablet': TABLET })) {
      const failed = await onPhone(async () => {
        await openEditionTitle(true, '');
        // Each crystal knows how far it goes up and down once it has begun to.
        const afloat = await until(() => {
          const title = window.__game.scene.getScene('Title');
          return title.root.list.filter((o) => o.type === 'Container').every((o) => title.tweens.getTweensOf(o).some((t) => t.data.some((d) => d.key === 'y' && d.start)));
        }, null, 15000);
        if (!afloat) return `${where}: the crystals never floated`;
        const got = await page.evaluate(async () => {
          const { qumatuomiOutline, QUMATUOMI_NATIVE_W: w, QUMATUOMI_NATIVE_H: h } = await import('/src/art/qumatuomiMap.ts');
          const ctx = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d');
          ctx.fill(qumatuomiOutline(1));
          const land = Math.floor(ctx.getImageData(0, 0, w, h).data.findIndex((v, i) => i % 4 === 3 && v > 127) / 4 / w);
          const title = window.__game.scene.getScene('Title');
          const canvas = window.__game.canvas.getBoundingClientRect();
          const k = canvas.width / 854;
          const button = document.getElementById('fullscreen')?.getBoundingClientRect();
          const bodies = title.root.list.filter((o) => o.type === 'Container').map((o, i) => {
            const reach = 1.25 * (i < 9 ? 15 : 32);
            const bob = title.tweens.getTweensOf(o).flatMap((t) => t.data.filter((d) => d.key === 'y').flatMap((d) => [d.start, d.end]));
            const up = title.root.y;
            return { left: o.x - reach, right: o.x + reach, top: up + Math.min(o.y, ...bob) - reach, bottom: up + Math.max(o.y, ...bob) + reach };
          });
          return {
            // As TitleScene sets the map: 640 wide with its middle at 310.
            country: 310 + ((land - h / 2) * 640) / w,
            bodies,
            button: button && { left: (button.left - canvas.left) / k, right: (button.right - canvas.left) / k, top: (button.top - canvas.top) / k, bottom: (button.bottom - canvas.top) / k },
          };
        });
        const { bodies, button, country } = got;
        if (bodies.length !== 14 || !button || !(country > 100)) return `${where}: nothing to measure ${JSON.stringify({ n: bodies.length, button, country })}`;
        const low = Math.max(...bodies.map((b) => b.bottom));
        if (low > country) problems.push(`${where}: a crystal reaches down to ${low.toFixed()}, over the country at ${country.toFixed()}`);
        if (bodies.some((b) => b.top < 0 || b.left < 0 || b.right > CANVAS_W)) problems.push(`${where}: a crystal is not whole in the picture`);
        const under = bodies.filter((b) => b.right > button.left && b.left < button.right && b.bottom > button.top && b.top < button.bottom);
        if (under.length) problems.push(`${where}: ${under.length} crystals under the full screen button`);
        told.push(`${where} down to ${low.toFixed()} of ${country.toFixed()}`);
        return null;
      }, shape);
      if (failed) problems.push(typeof failed === 'string' ? failed : failed.detail);
    }
    return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: told.join(', ') };
  }

  // The name of the game is the same picture in both versions, in both languages.
  async function testTitleName() {
    const desk = page;
    await wirePage();
    try {
      for (const language of ['en', 'fi']) {
        await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}lang=${language}`);
        if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
        await settle(4);
        const name = async (edition) => {
          await page.evaluate((edition) => window.__game.scene.getScene('Title').play(edition), edition);
          await settle(4);
          return page.evaluate(() => {
            const title = window.__game.scene.getScene('Title');
            const [text] = title.root.list.filter((o) => o.type === 'Text' && /Logo/.test(o.style.fontFamily));
            return { said: text?.text, drawn: text?.canvas.toDataURL(), x: text?.x, edition: title.backdropExtended };
          });
        };
        const [there, here] = [await name(true), await name(false)];
        if (!there.edition || here.edition || !here.said || here.drawn.length < 2000) return { pass: false, detail: `the two titles never stood there: ${here.said}` };
        if (there.said !== here.said || there.x !== here.x || there.drawn !== here.drawn) return { pass: false, detail: `in ${language} the name differs in the edition` };
      }
      return { pass: true, detail: 'the same picture of the name in both versions, in English and in Finnish' };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // Changes the version on the title screen, as a player does.
  const otherVersion = async () => {
    await page.keyboard.down('Control');
    await page.keyboard.down('Alt');
    await page.keyboard.press('KeyU');
    await page.keyboard.up('Alt');
    await page.keyboard.up('Control');
  };

  // The Ultraquantum edition (src/data/edition.ts) is in the game and hidden.
  // Without the switch nothing of it is on the title or loaded. The switch is the keys
  // Ctrl+Alt+U alone: neither title has a button for it, and both versions write to the
  // same slot.
  async function testEditionHidden() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(GAME_URL);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      const look = () =>
        page.evaluate(async () => {
          const { edition } = await import('/src/data/edition.ts');
          const { persistFromRegistry } = await import('/src/data/save.ts');
          localStorage.clear();
          persistFromRegistry(window.__game.registry);
          const texts = [];
          // The line of the edition is a picture, named by what it says.
          const walk = (list) => list.forEach((o) => (typeof o.text === 'string' ? texts.push(o.text) : o.name && texts.push(o.name), o.list && walk(o.list)));
          walk(window.__game.scene.getScene('Title').children.list);
          return {
            on: !!edition(),
            sign: texts.filter((t) => /ultraquantum|trial|new attacks|begin after|^original$/i.test(t)),
            loaded: performance.getEntriesByType('resource').filter((e) => e.name.includes('/ultraquantum/')).length,
            slots: Object.keys(localStorage).filter((k) => k.startsWith('qm-rpg-save')).join(),
          };
        });
      const turn = async () => {
        await otherVersion();
        await sleep(1200);
        await settle(4);
        return look();
      };
      const problems = [];
      const off = await look();
      if (off.on || off.sign.length || off.loaded || off.slots !== STORY_SLOT) problems.push(`without the switch: ${JSON.stringify(off)}`);
      const on = await turn();
      const signs = 'Ultraquantum edition';
      if (!on.on || on.sign.join() !== signs || !on.loaded || on.slots !== STORY_SLOT) problems.push(`with the switch: ${JSON.stringify(on)}`);
      const back = await turn();
      if (back.on || back.sign.length || back.slots !== STORY_SLOT) problems.push(`switched off again: ${JSON.stringify(back)}`);
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      await waitScene('Title', 60000);
      await settle(4);
      const word = await look();
      if (!word.on || word.sign.join() !== signs) problems.push(`with the word in the address: ${JSON.stringify(word)}`);

      // The mode with the only save is the one that stands there, its own Continue with it.
      const inEdition = `${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`;
      const mode = async (address, slots, act) => {
        await page.evaluate(async (slots) => {
          const { defaultSave } = await import('/src/data/save.ts');
          localStorage.clear();
          for (const slot of slots) localStorage.setItem(slot, JSON.stringify(defaultSave(!slot.includes('story'))));
        }, slots);
        await page.goto(address);
        await waitScene('Title', 60000);
        await settle(4);
        await act?.();
        return page.evaluate(async () => {
          const { isUltraposition } = await import('/src/data/edition.ts');
          const texts = window.__game.scene.getScene('Title')['root'].list.map((o) => o.text);
          return `${isUltraposition() ? 'Ultraposition' : window.__game.registry.get('superpositionMode') ? 'Superposition' : 'Story'}, ${texts.includes('Continue') ? 'Continue' : 'New Game'}`;
        });
      };
      const change = async () => {
        await otherVersion();
        await sleep(1200);
        await settle(4);
      };
      const pick = async () => {
        await clickText(['Superposition Mode']);
        await settle(4);
        await change();
      };
      for (const [what, address, slots, act, want] of [
        ['only Ultraposition Mode saved', inEdition, [ULTRAPOSITION_SLOT], undefined, 'Ultraposition, Continue'],
        ['a Story save beside it', inEdition, [ULTRAPOSITION_SLOT, STORY_SLOT], undefined, 'Story, Continue'],
        ['the original game with that save', GAME_URL, [ULTRAPOSITION_SLOT], undefined, 'Story, New Game'],
        ['the switch turned with only that save', GAME_URL, [ULTRAPOSITION_SLOT], change, 'Ultraposition, Continue'],
        ['the switch turned after a mode was picked', GAME_URL, [ULTRAPOSITION_SLOT], pick, 'Superposition, New Game'],
      ]) {
        const got = await mode(address, slots, act);
        if (got !== want) problems.push(`${what}: ${got}`);
      }
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'hidden without the switch, one slot for both versions, and the mode with the only save on the title' };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // One run for both versions. In the original game nothing of the edition is left in
  // it, what was won there is there in the edition too, and the edition gives back
  // what waited.
  async function testOneRun() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      const problems = [];
      const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);
      await page.evaluate(async () => {
        const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
        const { changeRoad } = await import('/src/ultraquantum/road.ts');
        const { persistFromRegistry } = await import('/src/data/save.ts');
        const { findMaterialByName } = await import('/src/data/materials.ts');
        const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
        localStorage.clear();
        const r = window.__game.registry;
        for (const [key, value] of Object.entries(finishedOriginal())) r.set(key, key === 'ultraquantum' ? null : value);
        r.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
        persistFromRegistry(r);
        r.set('ultraquantum', finishedOriginal().ultraquantum);
        changeRoad(r);
        const hybrid = findMaterialByName('Fibonacci Twisted MoTe₂');
        r.set('playerForm', hybrid);
        r.set('defeatedMaterials', [...r.get('defeatedMaterials'), { name: hybrid.name, type: hybrid.type }]);
        r.set('unlockedMoves', [...r.get('unlockedMoves'), 'maelstrom', 'ultimateCataclysm', 'fibonacciWeave']);
        r.set('moveClassTuning', { skyfallBeam: 'fibonacci', maelstrom: 'magnon', groundEruption: 'electron' });
        r.set('ultimateClassesUnlocked', { ultimateNova: ['phonon', 'fibonacci'], ultimateCataclysm: ['phonon'] });
        r.set('passivesUnlocked', [...r.get('passivesUnlocked'), 'elasticScattering']);
        r.set('activePassivesByOwner', { franklin: ['elasticScattering'] });
        r.set('rivalDefeated', { 1: true });
        r.set('visitedWorlds', [1, 2]);
        r.set('ultraquantum', { ...r.get('ultraquantum'), meter: 70, coherence: 40, upgraded: ['tunnelStrike'] });
        persistFromRegistry(r);
      });
      const read = () =>
        page.evaluate(async (slot) => {
          const { edition } = await import('/src/data/edition.ts');
          const r = window.__game.registry;
          const all = r.getAll();
          const alien = (o) => (JSON.stringify(o).match(/fibonacci|maelstrom|cataclysm|elasticScattering/gi) ?? []).length;
          const { ultraquantum, ...run } = all;
          const { ultraquantum: kept, ...stored } = JSON.parse(localStorage.getItem(slot));
          return {
            on: !!edition(), form: all.playerForm?.name ?? null, alien: alien(run), stored: alien(stored), storedRoad: Object.keys(stored.rivalDefeated).length,
            road: Object.keys(all.rivalDefeated).length, visited: all.visitedWorlds.length, walking: ultraquantum?.walking, coherence: ultraquantum?.coherence, aside: 'aside' in (ultraquantum ?? {}),
            money: all.qumatessence, tuning: all.moveClassTuning, active: all.activePassivesByOwner, novas: all.ultimateClassesUnlocked.ultimateNova, slots: Object.keys(localStorage).filter((k) => k.startsWith(slot)).sort().join(),
          };
        }, STORY_SLOT);
      const change = async () => {
        await otherVersion();
        await sleep(700);
        await settle(4);
        return read();
      };
      const before = await read();
      expect('what the save holds', before.on && before.stored === 0 && before.storedRoad === 10 && before.road === 1 && before.slots === `${STORY_SLOT},${STORY_SLOT}-before-ultraquantum`, before);

      const original = await change();
      expect('the original game', !original.on && original.alien === 0 && original.road === 10 && original.visited === 10 && original.form === 'Twisted Bilayer MoTe₂', original);
      // A fight there has nothing of the state, and what it leaves goes along.
      await page.evaluate(async () => {
        const { WORLD_CRYSTALS } = await import('/src/data/materials.ts');
        const { persistFromRegistry } = await import('/src/data/save.ts');
        const r = window.__game.registry;
        r.set('qumatessence', r.get('qumatessence') + 500);
        r.set('moveClassTuning', { ...r.get('moveClassTuning'), skyfallBeam: 'phonon' });
        persistFromRegistry(r);
        window.__game.scene.getScene('Title').scene.start('Battle', { world: 2, wild: WORLD_CRYSTALS[2][0] });
      });
      if (!(await waitScene('Battle')) || (await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return { pass: false, detail: 'a fight of the original game never offered a turn' };
      expect('a fight of the original game', await page.evaluate(() => window.__game.scene.getScene('Battle')['uq'] === null), 'it has the ultraquantum state');
      const lab = await page.evaluate(() => (window.__game.scene.getScene('Battle').scene.start('Hub'), true)) && (await waitScene('Hub'));
      await settle(4);
      const roads = await page.evaluate(() => {
        const walk = (list) => list.flatMap((o) => [...(typeof o.text === 'string' ? [o.text] : []), ...(o.list ? walk(o.list) : [])]);
        return walk(window.__game.scene.getScene('Hub').children.list).filter((t) => /UQ|First Road|Other Lab/.test(t));
      });
      expect('the Lab of the original game', lab && roads.length === 0, roads);
      await page.evaluate(() => window.__game.scene.getScene('Hub').scene.start('Title'));
      await waitScene('Title');
      await settle(4);

      const again = await change();
      expect(
        'the edition again',
        again.on && again.form === 'Fibonacci Twisted MoTe₂' && again.road === 1 && again.visited === 2 && again.walking && again.coherence === 40 && !again.aside && again.money === before.money + 500 &&
          again.tuning.skyfallBeam === 'phonon' && again.tuning.maelstrom === 'magnon' && again.active.franklin.includes('elasticScattering') && again.novas.length === 2 && again.novas.includes('fibonacci'),
        again
      );
      // Another crystal chosen in the original game is the one that the player is.
      await change();
      await page.evaluate(async () => {
        const { findMaterialByName } = await import('/src/data/materials.ts');
        const { persistFromRegistry } = await import('/src/data/save.ts');
        window.__game.registry.set('playerForm', findMaterialByName('Niobium'));
        persistFromRegistry(window.__game.registry);
      });
      const chosen = await change();
      expect('the crystal chosen last', chosen.form === 'Niobium' && chosen.road === 1, chosen);
      await page.goto(GAME_URL);
      await waitScene('Title', 60000);
      await settle(4);
      const plain = await read();
      // Somebody who begins to play while the edition is still being fetched plays the
      // original game, and the edition's part of the run is as it was.
      const asWas = await page.evaluate(async (slot) => {
        const { edition } = await import('/src/data/edition.ts');
        const { persistFromRegistry } = await import('/src/data/save.ts');
        const before = localStorage.getItem(slot);
        const title = window.__game.scene.getScene('Title');
        const turned = title.play(true);
        title.scene.start('Hub');
        await turned;
        persistFromRegistry(window.__game.registry);
        return { on: !!edition(), fetched: performance.getEntriesByType('resource').some((e) => e.name.includes('/ultraquantum/')), same: localStorage.getItem(slot) === before };
      }, STORY_SLOT);
      expect('the switch turned by somebody who has begun to play', !asWas.on && asWas.fetched && asWas.same, asWas);
      // The switch turned twice at once, a save whose laid aside part is damaged, and what
      // was bought in Superposition Mode.
      const odd = await page.evaluate(async (slot) => {
        const { edition, switchEdition } = await import('/src/data/edition.ts');
        const { loadSave } = await import('/src/data/save.ts');
        const { applySuperpositionUnlocks } = await import('/src/scenes/OverworldScene.ts');
        const game = window.__game;
        game.scene.getScene('Hub').scene.start('Title');
        await new Promise((r) => setTimeout(r, 1500));
        const title = game.scene.getScene('Title');
        await Promise.all([title.play(true), title.play(false)]);
        const twice = !!edition();
        await switchEdition(true);
        const whole = localStorage.getItem(slot);
        const roads = [null, 'x', []].map((aside) => {
          const save = JSON.parse(whole);
          localStorage.setItem(slot, JSON.stringify({ ...save, ultraquantum: { ...save.ultraquantum, aside } }));
          return Object.keys(loadSave(false).rivalDefeated).length;
        });
        localStorage.setItem(slot, whole);
        const values = { superpositionMode: true, unlockedMoves: ['maelstrom'], passivesUnlocked: ['elasticScattering'], discoveredMaterials: [{ name: 'Fibonacci Twisted MoTe₂', type: 'fibonacciPhase' }], moveLevels: { maelstrom: 2 } };
        const own = { get: (key) => values[key], set: (key, value) => (values[key] = value) };
        applySuperpositionUnlocks(own);
        applySuperpositionUnlocks(own);
        localStorage.removeItem('qm-rpg-save-superposition-v1');
        await switchEdition(false);
        const { unlockedMoves, passivesUnlocked, discoveredMaterials, moveLevels } = values;
        const once = (list, what) => list.filter((o) => (o.name ?? o) === what).length === 1;
        return { twice, roads: roads.join(), bought: once(unlockedMoves, 'maelstrom') && once(passivesUnlocked, 'elasticScattering') && once(discoveredMaterials, 'Fibonacci Twisted MoTe₂') && once(unlockedMoves, 'tunnelStrike') && moveLevels.maelstrom === 2 };
      }, STORY_SLOT);
      // A Fibonacci hybrid whose parent was never met, and a save with a crystal that the
      // roster does not have, as the form, among the met and the beaten ones, and beaten in the
      // Ultraworlds.
      const third = await page.evaluate(async (slot) => {
        const { switchEdition } = await import('/src/data/edition.ts');
        const { findMaterialByName } = await import('/src/data/materials.ts');
        const { loadSave, persistFromRegistry } = await import('/src/data/save.ts');
        const { SHELVES } = await import('/src/ultraquantum/upgrades.ts');
        const r = window.__game.registry;
        await switchEdition(true);
        const hybrid = findMaterialByName('Fibonacci Super-Moiré');
        const parent = 'Twisted Bilayer Graphene';
        const whole = localStorage.getItem(slot);
        const had = { playerForm: r.get('playerForm'), discoveredMaterials: r.get('discoveredMaterials'), ultraquantum: r.get('ultraquantum') };
        // As a run that the edition has taken up.
        r.set('ultraquantum', { ...had.ultraquantum, aside: undefined });
        r.set('playerForm', hybrid);
        // The original game reads this field as it lies in the save.
        const standIn = () => (persistFromRegistry(r), JSON.parse(localStorage.getItem(slot)).playerForm?.name ?? null);
        const met = standIn();
        r.set('discoveredMaterials', had.discoveredMaterials.filter((m) => m.name !== parent));
        const never = standIn();
        const again = loadSave(false).playerForm?.name;
        const gone = 'Super-Moiré Graphene Multilayer';
        const crystal = { name: gone, type: 'fractionalChern', color: 0xf0b45a, variant: 'layerTriangle', moves: ['fluxTwist', 'thermalFluctuation'] };
        const { playerForm, ...rest } = JSON.parse(whole);
        const listed = [{ name: gone, type: crystal.type }];
        const progress = { ...rest.ultraquantum, form: gone, forms: [gone], crystals: ['Graphene', gone], recipes: ['part7', 'part8', 'part9', 'part10'] };
        const aside = { lists: { discoveredMaterials: listed, defeatedMaterials: listed, dresselhausUnlockedCrystals: [gone] }, tables: {}, singles: { playerForm: { value: crystal, standIn: null } } };
        localStorage.setItem(slot, JSON.stringify({ ...rest, playerForm: null, ultraquantum: { ...progress, aside } }));
        const read = () => {
          const { playerForm, discoveredMaterials, defeatedMaterials, ultraquantum } = loadSave(false);
          return { form: playerForm, listed: [...discoveredMaterials, ...defeatedMaterials].some((m) => m.name === gone), crystals: ultraquantum.crystals.join(), progress: ultraquantum };
        };
        const { progress: loaded, ...old } = read();
        const values = { ultraquantum: loaded };
        const offers = SHELVES.majorana.offers({ get: (key) => values[key], set: (key, value) => (values[key] = value) });
        old.offered = !!offers.find((o) => o.id === hybrid.name).price;
        old.unknown = offers.some((o) => o.id === gone);
        await switchEdition(false);
        old.original = read().form;
        for (const [key, value] of Object.entries(had)) r.set(key, value);
        localStorage.setItem(slot, whole);
        return { again, met, never, parent, old };
      }, STORY_SLOT);
      expect('the stand-in of the third hybrid', third.met === third.parent && third.never === null && third.again === 'Fibonacci Super-Moiré', third);
      const { old } = third;
      expect('a save with a crystal off the roster', old.form === null && old.original === null && !old.listed && !old.unknown, old);
      expect('the third hybrid of a save with a parent off the roster', old.crystals === 'Graphene,Twisted Bilayer Graphene' && old.offered, old);
      expect('the switch turned twice at once', !odd.twice, odd);
      expect('a damaged part of the edition', odd.roads === '1,1,1', odd);
      expect('what was bought in Superposition Mode', odd.bought, odd);
      expect('the page without the word', !plain.on && plain.alien === 0 && plain.road === 10 && plain.money === before.money + 500, plain);
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'one run, nothing of the edition in the original game, and all of it back in the edition' };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // The land of the last Lab: the ten stand in it and the ring is closed until all
  // have fallen, a step beside one opens its challenge, a fight comes back to its tile,
  // the player's own Lab leads back into it, the road outside keeps its map, and the ring
  // leads straight into the last fight.
  async function testLastLand() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      await page.evaluate(async () => {
        localStorage.clear();
        const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
        const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
        const r = window.__game.registry;
        for (const [key, value] of Object.entries(finishedOriginal())) r.set(key, value);
        r.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
        const ten = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
        r.set('ultraquantum', { ...r.get('ultraquantum'), epoch: 3, walking: true, opened: ten, passed: ten, fallen: ten.slice(0, 8), told: ['gift', 'lab', ...ten.slice(0, 8).map((world) => `origin${world}`)] });
        r.set('rivalDefeated', { 3: true });
        r.set('visitedWorlds', [3]);
      });
      const problems = [];
      const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);
      const read = () =>
        page.evaluate(async () => {
          const { loadSave } = await import('/src/data/save.ts');
          const r = window.__game.registry;
          const s = window.__game.scene.getScene('Overworld');
          const { ultraquantum, rivalDefeated, visitedWorlds } = loadSave(false);
          return {
            lab: !!s.lab, world: s.world, tile: s.playerTile, start: s.startTile, panel: !!s.dialogueActive, open: s.lab?.open, map: r.get('mapState')?.world, inMap: !!r.get('mapState')?.lab,
            gates: Object.keys(rivalDefeated).join(), visited: visitedWorlds.join(), land: ultraquantum.land, fallen: ultraquantum.fallen.length,
          };
        });
      const stand = (x, y) =>
        page.evaluate(
          (x, y) => {
            const s = window.__game.scene.getScene('Overworld');
            s.playerTile = { x, y };
            s.camPos = { x, y };
            s.arriveAt(x, y);
          },
          x,
          y
        );
      const canGo = (x, y) =>
        page.evaluate(
          (x, y) => {
            const s = window.__game.scene.getScene('Overworld');
            const was = s.playerTile;
            s.playerTile = { x, y: y + 1 };
            const ok = s.canStep(0, -1);
            s.playerTile = was;
            return ok;
          },
          x,
          y
        );
      const openLab = () => page.evaluate(async () => (await import('/src/ultraquantum/index.ts')).openLastLab(window.__game.scene.getScenes(true)[0]));

      // From a tile of the road into the last Lab.
      await jumpToScene('Overworld', { world: 3, regenerate: true });
      await settle(3);
      const road = await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        s.closeDialogue();
        s.returnToHub();
        return s.playerTile;
      });
      if (!(await waitScene('Hub'))) return { pass: false, detail: 'the Lab never opened' };
      await openLab();
      if (!(await waitScene('Overworld'))) return { pass: false, detail: 'the last Lab never opened' };
      await settle(6);
      let now = await read();
      expect('the entrance', now.lab && now.tile.x === now.start.x && now.tile.y === now.start.y && !now.panel && now.gates === '3' && now.visited === '3', now);
      const { gate, guardians } = await page.evaluate(() => window.__game.scene.getScene('Overworld').lab.map);
      const foreign = await page.evaluate(async () => {
        const { MATERIAL_QUESTIONS, ML_LECTURE_QUESTIONS, WORLD_QUESTIONS } = await import('/src/data/quiz.ts');
        const { getWildPool } = await import('/src/data/materials.ts');
        const { lab } = window.__game.scene.getScene('Overworld');
        const asks = (world) => (world === 10 ? ML_LECTURE_QUESTIONS : WORLD_QUESTIONS[world]);
        return lab.pool().filter(({ name }) => {
          const asked = lab.questionFor(name);
          const homes = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((world) => getWildPool(world).some((m) => m.name === name));
          return !MATERIAL_QUESTIONS[name]?.includes(asked) && !homes.some((world) => asks(world).includes(asked));
        }).map(({ name }) => name);
      });
      expect('the crystals that are asked about a world they do not live in', foreign.length === 0, foreign);
      expect('the Core is closed', !(await canGo(gate.x, gate.y)) && !now.open, now);

      // One that stands speaks to who comes near, and the fight comes back to the tile.
      const beside = { x: guardians[9].x, y: guardians[9].y + 1 };
      await stand(beside.x, beside.y);
      expect('its tile is taken', !(await canGo(guardians[9].x, guardians[9].y)), guardians[9]);
      for (const world of [9, 10]) {
        await stand(guardians[world].x, guardians[world].y + 1);
        const fight = await clickText(['Fight!']);
        if (!fight.clicked) return { pass: false, detail: `the challenge of world ${world}: ${why(fight)}` };
        if (!(await waitScene('Battle')) || (await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return { pass: false, detail: 'the fight in the last Lab never offered a turn' };
        // The first one is lost once.
        for (const won of world === 9 ? [false] : [true]) await page.evaluate((won) => window.__game.scene.getScene('Battle').endBattle(won), won);
        if (!(await dismissBattleSummary())) return { pass: false, detail: 'the summary of the fight never led back' };
        await settle(6);
        now = await read();
        expect(`after the fight with the one of world ${world}`, now.lab && now.tile.x === guardians[world].x && now.tile.y === guardians[world].y + 1 && now.fallen === (world === 9 ? 8 : 9) && now.gates === '3', now);
        await page.evaluate(() => window.__game.scene.getScene('Overworld').closeDialogue());
      }
      // The piece that the last one told was not read to its end, so it is owed.
      const chapter = 'Skłodowska-Curie, asking gently';
      const shows = (text) =>
        page.evaluate((text) => {
          const walk = (list) => list.some((o) => o.text === text || (o.list && walk(o.list)));
          return walk(window.__game.scene.getScene('Overworld').children.list);
        }, text);
      const byTheLab = async () => {
        await page.evaluate(() => {
          const s = window.__game.scene.getScene('Overworld');
          s.closeDialogue();
          s.returnToHub();
        });
        await waitScene('Hub');
        await openLab();
        await waitScene('Overworld');
        await settle(6);
      };
      await byTheLab();
      expect('the chapter that was left for the Lab', await shows(chapter), await dumpOverworldDialogue());
      const read10 = await clickText(['Onward']);
      if (!read10.clicked) return { pass: false, detail: `the chapter that is owed: ${why(read10)}` };
      await byTheLab();
      expect('the chapter that was read', !(await shows(chapter)), await dumpOverworldDialogue());
      const stands = await page.evaluate(() => [1, 9, 10].map((world) => window.__game.scene.getScene('Overworld').lab.isCalm(world)));
      expect('who is calm', stands.join() === 'true,false,true', stands);
      // One that has fallen lets the player pass, and talks when it is asked.
      await stand(guardians[1].x, guardians[1].y + 1);
      expect('a calm one waits to be asked', !(await read()).panel, await read());
      await page.evaluate(() => window.__game.scene.getScene('Overworld').talkToGuardian());
      const onward = await clickText(['Onward']);
      expect('its piece again', onward.clicked, onward);
      await settle(4);

      // Over a wild crystal and back, with the numbers of World 10.
      const wild = await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        s.startBattle(s.wildPool().find((m) => m.name === 'Graphene') ?? s.wildPool()[0], 1);
        return s.playerTile;
      });
      if (!(await waitScene('Battle')) || (await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return { pass: false, detail: 'a wild fight in the last Lab never offered a turn' };
      const foe = await page.evaluate(() => {
        const s = window.__game.scene.getScene('Battle');
        return { world: s['world'], light: s['look']?.tag, epoch: s['uq']['epoch'], country: !!s['place']?.country };
      });
      expect('a wild fight', foe.world === 10 && /lab/.test(foe.light) && foe.epoch === 3 && foe.country, foe);
      await page.evaluate(() => window.__game.scene.getScene('Battle').endBattle(true));
      if (!(await dismissBattleSummary())) return { pass: false, detail: 'the summary of the wild fight never led back' };
      await settle(4);
      now = await read();
      expect('after the wild fight', now.lab && now.tile.x === wild.x && now.tile.y === wild.y, now);

      // After the ending a calm one can stand up again, and the player stays beside it,
      // though the map kept from the last fight has another tile.
      const calm = now.fallen;
      await stand(guardians[1].x, guardians[1].y + 1);
      await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        s.closeDialogue();
        s.lab.finished = true;
        s.talkToGuardian();
      });
      await page.evaluate((tile) => {
        const r = window.__game.registry;
        // A refill of the land would keep the map anew.
        window.__game.scene.getScene('Overworld').refillHidden = () => {};
        r.set('mapState', { ...r.get('mapState'), playerTile: tile });
      }, { x: guardians[10].x, y: guardians[10].y + 1 });
      const rise = await clickText(['Let it stand up again']);
      expect('one that can stand up again', rise.clicked, rise);
      await sleep(1200);
      await settle(6);
      now = await read();
      expect('beside the one that stands again', now.lab && now.fallen === calm - 1 && now.tile.x === guardians[1].x && now.tile.y === guardians[1].y + 1, { ...now, calm });
      await page.evaluate(() => {
        const r = window.__game.registry;
        r.set('ultraquantum', { ...r.get('ultraquantum'), fallen: [...r.get('ultraquantum').fallen, 1] });
        delete window.__game.scene.getScene('Overworld').refillHidden;
        window.__game.scene.getScene('Overworld').closeDialogue();
      });

      // The own Lab and back, and the same after a reload.
      await stand(beside.x, beside.y + 1);
      await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        s.closeDialogue();
        s.returnToHub();
      });
      if (!(await waitScene('Hub'))) return { pass: false, detail: 'the own Lab never opened' };
      await settle(4);
      now = await read();
      expect('the road waits', now.map === 3 && !now.inMap && now.land?.inside, now);
      await page.evaluate(() => {
        const r = window.__game.registry;
        r.remove('mapState');
        r.set('ultraquantum', { ...r.get('ultraquantum'), told: r.get('ultraquantum').told.filter((id) => id !== 'origin10') });
      });
      const back = await clickText(['Back to the Ultralab']);
      if (!back.clicked) return { pass: false, detail: why(back) };
      if (!(await waitScene('Overworld'))) return { pass: false, detail: 'the door never led back into the last Lab' };
      await settle(4);
      now = await read();
      expect('the chapter that a reload cut short', await shows(chapter), await dumpOverworldDialogue());
      expect('back where the player was', now.lab && now.tile.x === beside.x && now.tile.y === beside.y + 1, { ...now, beside });

      // Out by its own door, to World 10.
      await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        s.closeDialogue();
        s.playerTile = { ...s.startTile };
        s.camPos = { ...s.startTile };
        s.facesBack = true;
        s.confirmGate();
      });
      if (!(await until(() => window.__game.scene.isActive('Overworld') && !window.__game.scene.getScene('Overworld').lab, null, 15000))) return { pass: false, detail: 'the entrance never led out' };
      await settle(4);
      now = await read();
      expect('outside', now.world === 10 && !now.land.inside && now.visited === '3,10', now);

      // With all of the ten the Core is open, and it leads back.
      await page.evaluate(() => {
        const r = window.__game.registry;
        r.set('ultraquantum', { ...r.get('ultraquantum'), fallen: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], told: [...r.get('ultraquantum').told, 'origin9', 'origin10'] });
      });
      await openLab();
      await waitScene('Overworld');
      await settle(4);
      expect('the Core is open', await canGo(gate.x, gate.y), await read());
      // A step onto the ring leads straight into the last fight, and the fight back before it.
      await stand(gate.x, gate.y + 1);
      const offer = await page.evaluate(() => window.__game.scene.getScene('Overworld').gateAtPlayer());
      expect('the ring is offered', offer === 'forward', offer);
      await stand(gate.x, gate.y);
      // One chapter stands at the ring, the one of the Core.
      const on = await clickText(['Onward']);
      if (!on.clicked) return { pass: false, detail: `the chapter at the ring: ${why(on)}` };
      if (!(await waitScene('Battle')) || (await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return { pass: false, detail: 'the ring never led into the last fight' };
      await page.evaluate(() => window.__game.scene.getScene('Battle').endBattle(false));
      if (!(await dismissBattleSummary())) return { pass: false, detail: 'the last fight never led back' };
      await settle(4);
      now = await read();
      expect('before the ring after a lost fight', now.lab && now.tile.x === gate.x && now.tile.y === gate.y + 1 && now.land.y === gate.y + 1 && now.fallen === 10, now);
      // Whoever turns around at the panel stands before the ring in the same lane, and the
      // picture is there too. Whoever left from its row comes back to the row before it.
      const lane = gate.x - 2;
      await page.evaluate(() => {
        const r = window.__game.registry;
        r.set('ultraquantum', { ...r.get('ultraquantum'), met: true, finished: true });
      });
      await stand(lane, gate.y);
      const turned = await clickText(['Step back']);
      if (!turned.clicked) return { pass: false, detail: `the panel at the ring: ${why(turned)}` };
      await settle(4);
      const cam = await page.evaluate(() => ({ ...window.__game.scene.getScene('Overworld').camPos }));
      now = await read();
      expect('turned around at the ring', now.tile.x === lane && now.tile.y === gate.y + 1 && cam.x === lane && cam.y === gate.y + 1 && !now.panel, { tile: now.tile, cam });
      await page.evaluate((land) => {
        const r = window.__game.registry;
        r.set('ultraquantum', { ...r.get('ultraquantum'), land });
        r.remove('mapState');
      }, { x: lane, y: gate.y, inside: true });
      await openLab();
      await waitScene('Overworld');
      await settle(4);
      now = await read();
      expect('back from the row of the ring', now.lab && now.tile.x === lane && now.tile.y === gate.y + 1, now.tile);
      // A save whose tile is no floor of the house, inside the map or past it, as one of a
      // room of another plan, begins on the path outside.
      for (const [x, y] of [[17, 10], [6, 61]]) {
        await page.evaluate((x, y) => {
          const r = window.__game.registry;
          r.set('ultraquantum', { ...r.get('ultraquantum'), land: { x, y, inside: true } });
          r.remove('mapState');
        }, x, y);
        await openLab();
        await waitScene('Overworld');
        await settle(4);
        now = await read();
        expect(`the tile ${x},${y}, which is no floor`, now.lab && now.tile.x === now.start.x && now.tile.y === now.start.y, now);
      }
      return { pass: problems.length === 0, detail: problems.join(' | ') || `ten in a house, the ring closed and open, the last fight behind it, back to every tile, and the road at ${road.x},${road.y} kept` };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // The last Lab, the three stages of the last fight, and the ending up to the
  // morning in World 1. A small hit is healed at the end of the round, a mistake
  // darkens the whole road, and nothing is asked of the meter in the third stage.
  async function testLastFight() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      await page.evaluate(async () => {
        const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
        const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
        const { openLastLab } = await import('/src/ultraquantum/lab.ts');
        const r = window.__game.registry;
        for (const [key, value] of Object.entries(finishedOriginal())) r.set(key, value);
        r.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
        r.set('playerStats', { quantumness: 78, velocity: 78, correlation: 78 });
        const ten = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
        r.set('ultraquantum', {
          ...r.get('ultraquantum'), epoch: 3, coherence: 60, meter: 300, opened: ten, passed: ten, fallen: ten, walking: true, upgraded: ['tunnelStrike', 'higgsOscillation'],
          told: ['lab', 'chamber', 'stage2', 'stage3', ...ten.map((world) => `origin${world}`)],
        });
        openLastLab(window.__game.scene.getScene('Title'));
      });
      if (!(await waitScene('Overworld'))) return { pass: false, detail: 'the last Lab never opened' };
      await settle(4);
      const problems = [];
      const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);
      const begin = async () => {
        // Through the ring at the end of the middle corridor.
        await page.evaluate(() => {
          const s = window.__game.scene.getScene('Overworld');
          s.playerTile = { ...s.goalTile };
          s.arriveAt(s.playerTile.x, s.playerTile.y);
        });
        return (await waitScene('Battle')) && (await waitTurnFree(TURN_FREE_BUDGET_MS)) === 'free' ? null : 'the last fight never offered a turn';
      };
      // The first one is lost with an empty meter, and it costs nothing.
      let stuck = await begin();
      if (stuck) return { pass: false, detail: stuck };
      const filled = await page.evaluate(() => {
        const s = window.__game.scene.getScene('Battle');
        const { meter } = s.registry.get('ultraquantum');
        s['uq'].level = 0;
        s['endBattle'](false);
        return meter;
      });
      if (!(await dismissBattleSummary()) || !(await waitScene('Overworld'))) return { pass: false, detail: 'a lost last fight does not lead back to the ring' };
      await settle(4);
      const meterLeft = await page.evaluate(() => window.__game.registry.get('ultraquantum').meter);
      expect('the meter after a lost fight', filled > 0 && meterLeft === filled, { filled, meterLeft });
      stuck = await begin();
      if (stuck) return { pass: false, detail: stuck };
      const read = () =>
        page.evaluate(() => {
          const s = window.__game.scene.getScene('Battle');
          const { last } = s['uq'];
          return { stage: last.stage, foe: s['opponentHp'], whole: s['opponentMaxHp'], level: s['uq'].level, size: s['uq'].size, state: s['uq'].inState, found: last.found, lit: last.lit.length, slots: s['roundSlots'], zoom: s['arenaZoom'] };
        });
      // What she throws, asked for eight swings: all of it ultraquantum and none decohered,
      // and before each Ultimate a swing in which she gathers it.
      const throws = async (stage) => {
        const thrown = await page.evaluate(async () => {
          const { ANALYTIC_MOVE_IDS, GOLEM_MOVE_IDS, ULTIMATE_MOVE_IDS } = await import('/src/data/materials.ts');
          const s = window.__game.scene.getScene('Battle');
          const { last } = s['uq'];
          last.plan.begin();
          last.striking = -1;
          const list = Array.from({ length: 12 }, () => last.action(s['opponentView']()));
          last.plan.begin();
          last.striking = -1;
          last.gathered = null;
          return list.map(({ moveId, waits, carrying, ultraquantum, name }) => ({
            kind: waits ? 'gathers' : ULTIMATE_MOVE_IDS.includes(moveId) ? 'ultimate' : ANALYTIC_MOVE_IDS.includes(moveId) ? 'analytic' : 'ordinary',
            what: `${carrying} ${name}`,
            bad: !ultraquantum || GOLEM_MOVE_IDS.includes(moveId) || /Decohered/.test(name),
          }));
        });
        const kinds = thrown.map((t) => t.kind).join(' ');
        const three = 'ordinary analytic gathers ordinary analytic ultimate';
        const four = 'ordinary analytic gathers ultimate';
        const right = stage === 2 ? `${three} ${three}` : `${four} ${four} ${four}`;
        const kept = thrown.every((t, i) => t.kind !== 'ultimate' || thrown.slice(0, i).findLast((o) => o.kind === 'gathers')?.what === t.what);
        expect(`what she throws in stage ${stage}`, kinds === right && kept && !thrown.some((t) => t.bad), thrown);
      };
      await throws(1);
      // Her Analytic attacks are neither doubled nor halved, and none is said to be.
      await page.evaluate(async () => {
        const { ANALYTIC_MOVE_IDS } = await import('/src/data/materials.ts');
        const s = window.__game.scene.getScene('Battle');
        const { action } = s['uq'].last;
        const { setLogText } = s;
        window.__analytic = [];
        s['uq'].last.action = function (...of) {
          const made = action.apply(this, of);
          window.__throwing = !made.waits && ANALYTIC_MOVE_IDS.includes(made.moveId);
          return made;
        };
        s.setLogText = function (text, ...more) {
          if (window.__throwing) window.__analytic.push(text);
          window.__throwing = false;
          return setLogText.call(this, text, ...more);
        };
      });
      // An attack with the life of the opponent before it, and the opponent's own
      // swings as weak as they can be.
      const attack = (foe, stat = 78) =>
        page.evaluate(
          ([foe, stat]) => {
            const s = window.__game.scene.getScene('Battle');
            if (foe) s['opponentHp'] = foe;
            s['playerHp'] = s['playerMaxHp'];
            s['enemyStats'] = { quantumness: 1, velocity: 78, correlation: stat > 100 ? 1 : 78 };
            s['playerStats'] = { ...s['playerStats'], quantumness: stat };
            const quantum = s['uq'].last.stage === 3;
            const open = [['higgsOscillation', 'higgs'], ['magneticField', 'magnon'], ['tunnelStrike', 'electron']].find(([, carried]) => !s['opponentHosts'](carried))?.[0];
            s['playerAttack'](quantum ? open : 'tunnelStrike', 1, quantum);
          },
          [foe, stat]
        );

      await attack(0, 1);
      await sleep(300);
      await waitTurnFree(TURN_FREE_BUDGET_MS);
      let now = await read();
      expect('a small hit is healed', now.stage === 1 && now.foe === now.whole, now);

      await attack(1);
      await until(() => window.__game.scene.getScene('Battle')['uq'].last.stage === 2, null, 60000);
      await waitTurnFree(TURN_FREE_BUDGET_MS);
      now = await read();
      await throws(2);
      expect('the second stage', now.stage === 2 && now.lit === 3 && now.foe === now.whole && now.zoom < 1, now);
      await attack(0, 1);
      const three = await read();
      expect('three strikes for a swing', three.slots.filter((mine) => !mine).length % 3 === 0 && three.slots.includes(false), three);
      await sleep(300);
      await waitTurnFree(TURN_FREE_BUDGET_MS);
      await attack(1);
      await until(() => window.__game.scene.getScene('Battle')['uq'].last.stage === 3, null, 90000);
      await waitTurnFree(TURN_FREE_BUDGET_MS);
      now = await read();
      const stale = await staleMenu();
      expect('the move menu in the third stage', !stale, stale);
      const said = await page.evaluate(() => window.__analytic);
      expect('what is said of her Analytic attacks', said.length > 0 && !said.some((text) => /(half|double) damage|puolet vahingosta|kaksinkertai/.test(text)), said);
      expect('the third stage', now.stage === 3 && now.state && now.level === now.size && now.foe === now.whole, now);

      const answer = async (right) => {
        await attack(0, 4000);
        if (!(await offersSoon(' asks'))) return 'no question came after a strong attack';
        const order = await page.evaluate(async (right) => {
          const { ORDERING_QUESTIONS } = await import('/src/ultraquantum/orderingQuestions.ts');
          const { stripMath } = await import('/src/ui/mathtext.ts');
          const walk = (list) => list.flatMap((o) => [...(o.input && typeof o.text === 'string' ? [o.text] : []), ...(o.list ? walk(o.list) : [])]);
          const s = window.__game.scene.getScene('Battle');
          const shown = walk(s.children.list);
          const asked = ORDERING_QUESTIONS.filter((q) => q.world === s['uq'].last.found + 1).map((q) => q.order.map(stripMath)).find((o) => o.every((t) => shown.includes(t)));
          return asked && (right ? asked : [asked[1], asked[0], asked[2]]);
        }, right);
        if (!order) return 'the question is not one of the world that is next on the road';
        for (const text of order) {
          const press = await clickText([text]);
          if (!press.clicked) return why(press);
        }
        await settle(2);
        const on = await clickText(['Go on']);
        return on.clicked ? null : why(on);
      };
      const offersSoon = (text) =>
        until((text) => {
          const walk = (list) => list.some((o) => (typeof o.text === 'string' && o.text.endsWith(text)) || (o.list && walk(o.list)));
          return walk(window.__game.scene.getScene('Battle').children.list);
        }, text, 60000);

      await throws(3);
      await page.evaluate(() => {
        const { last } = window.__game.scene.getScene('Battle')['uq'];
        const { action } = last;
        window.__swings = 0;
        last.action = (...of) => (window.__swings++, action.apply(last, of));
      });
      stuck = await answer(true);
      if (stuck) return { pass: false, detail: [...problems, stuck].join(' | ') };
      now = await read();
      expect('a right answer takes a tenth', now.found === 1 && Math.abs(now.foe / now.whole - 0.9) < 1e-6 && now.level === now.size, now);
      await waitTurnFree(TURN_FREE_BUDGET_MS);
      const swings = await page.evaluate(() => window.__swings);
      expect('the swing after a right answer', swings === 0, { swings, slots: now.slots });
      stuck = await answer(false);
      if (stuck) return { pass: false, detail: [...problems, stuck].join(' | ') };
      now = await read();
      expect('a mistake darkens the road', now.found === 0 && now.foe === now.whole, now);
      await waitTurnFree(TURN_FREE_BUDGET_MS);
      await page.evaluate(() => (window.__game.scene.getScene('Battle')['uq'].last.found = 9));
      stuck = await answer(true);
      if (stuck) return { pass: false, detail: [...problems, stuck].join(' | ') };

      if (!(await waitScene('LastEnding', 30000))) return { pass: false, detail: [...problems, 'the tenth answer did not lead to the ending'].join(' | ') };
      const kept = await page.evaluate(() => window.__game.registry.get('ultraquantum'));
      const won = await page.evaluate(() => {
        const r = window.__game.registry;
        const mine = r.get('playerForm');
        // Another crystal is worn from here on, and the ending still shows the one that won.
        r.set('playerForm', null);
        return mine;
      });
      expect('what the won fight keeps', kept.met && !kept.finished && !!won && kept.winner?.crystal === won.name, { met: kept.met, finished: kept.finished, winner: kept.winner, won: won?.name });
      // Every order is right, so this one is taken.
      for (const text of ['Onward', 'all of us', 'you', 'me', 'Onward', 'Open the page', 'Write', 'Go']) {
        const there = await until((text) => {
          const walk = (list) => list.some((o) => (o.input && o.text === text) || (o.list && walk(o.list)));
          return walk(window.__game.scene.getScene('LastEnding').children.list);
        }, text, 60000);
        await settle(2);
        if (text === 'all of us') {
          const drawn = await page.evaluate(() => {
            const keys = (o) => (o.list ? o.list.flatMap(keys) : [o.texture?.key ?? o.type]);
            const s = window.__game.scene.getScene('LastEnding');
            return { you: keys(s.you), she: keys(s.she) };
          });
          const body = (keys) => keys.some((key) => !key.startsWith('fx-'));
          expect('one crystal and one light at the last question', body(drawn.you) && drawn.she.length > 1 && !body(drawn.she), drawn);
        }
        if (text === 'Open the page') {
          const stands = await page.evaluate((name) => window.__game.scene.getScene('LastEnding').children.list.filter((o) => o.name === name).map((o) => Math.round(o.x)), won.name);
          expect('who stands in the middle of the last picture', stands.length === 1 && stands[0] === 427, stands);
        }
        const press = there && (await clickText([text]));
        if (!press?.clicked) return { pass: false, detail: [...problems, `the ending stops before "${text}"`].join(' | ') };
      }
      if (!(await waitScene('Overworld', 30000))) return { pass: false, detail: [...problems, 'the ending did not lead to the first field'].join(' | ') };
      const after = await page.evaluate(() => ({ ...window.__game.registry.get('ultraquantum'), world: window.__game.scene.getScene('Overworld').world }));
      expect('after the ending', after.finished && after.world === 1 && after.passed.length === 10, { finished: after.finished, world: after.world, passed: after.passed });
      expect('the meter after a won fight', after.meter === filled, { filled, after: after.meter });
      expect('the other epochs after the ending', [1, 2].every((epoch) => after.epochs[epoch]?.passed.length === 10 && after.epochs[epoch].rivalDefeated[10]), after.epochs);
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'the last Lab, three stages, the last question and the morning after them hold' };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // The three lit nodes of the second stage are nodes of a net that turns. In two minutes of
  // it, on a clock of its own, none of them stands still, none rests in front of the heart,
  // below it, on the player's crystal or under a plate, no two lie on each other, and a light
  // that has gathered for an Ultimate stays where it is as the next round begins.
  async function testLitNodes(shape) {
    const ROUND_MS = 20000;
    // In so many seconds a lit node goes at least so far, in pixels of the canvas.
    const [WHILE_MS, LEAST_WAY] = [5000, 5];
    const [LEAST_TO_HEART, LEAST_APART] = [70, 24];
    // A light that runs from one node to another does so quickly and seldom.
    const [LONGEST_RUN_MS, MOST_RUNS] = [2600, 18];
    const desk = page;
    await wirePage();
    try {
      await page.setViewport(shape);
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      await page.evaluate(async () => {
        const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
        const { startLastFight } = await import('/src/ultraquantum/lab.ts');
        const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
        const r = window.__game.registry;
        for (const [key, value] of Object.entries({ ...finishedOriginal(), tutorialTipsSeen: Object.keys(TUTORIAL_TIPS), storyScreensEnabled: false })) r.set(key, value);
        r.set('ultraquantum', { ...r.get('ultraquantum'), walking: true, tips: ['meter', 'state', 'stage1', 'stage2'] });
        startLastFight(window.__game.scene.getScene('Title'));
      });
      if (!(await waitScene('Battle')) || (await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return { pass: false, detail: 'the last fight never offered a turn' };
      await page.evaluate(() => window.__game.scene.getScene('Battle')['uq'].last.stand(2));
      if (!(await until(() => {
        const s = window.__game.scene.getScene('Battle');
        const { thought } = s['uq'].last;
        return thought?.pose.open === 1 && s['moveMenu']?.visible && s.cameras.main.zoom < 0.75 && thought.lights.every((l) => l.way.length === 1);
      }, null, 30000))) return { pass: false, detail: 'the net never opened with its three lights' };
      const seen = await page.evaluate(({ ROUND_MS }) => {
        const g = window.__game;
        const s = g.scene.getScene('Battle');
        const { last } = s['uq'];
        const { thought } = last;
        g.loop.sleep();
        let now = s.time.now;
        const cam = s.cameras.main;
        const matrix = s.add.image(0, 0, '__DEFAULT').getWorldTransformMatrix().constructor;
        const place = (o) => {
          const p = o.getWorldTransformMatrix(new matrix());
          return { x: (p.tx - cam.midPoint.x) * cam.zoom + cam.width / 2, y: (p.ty - cam.midPoint.y) * cam.zoom + cam.height / 2 };
        };
        const box = (o) => ({ x: o.x, y: o.y, right: o.right, bottom: o.bottom });
        const frames = [];
        let kept = true;
        for (let round = 0; round < 6; round++) {
          if (round) {
            const gathers = round % 2 === 1;
            thought.strike(2, gathers);
            const before = thought.lights[2].way.at(-1);
            last['light']();
            if (gathers && thought.lights[2].way.at(-1) !== before) kept = false;
          }
          for (let t = 0; t < ROUND_MS; t += 100) {
            now += 100;
            g.step(now, 100);
            if (t % 200) continue;
            frames.push({
              t: now,
              round,
              heart: place(thought.heart[2]),
              you: place(s['playerCrystal']),
              plates: [s['moveMenu'], s['logFrame'], s['turnPreviewRow']].map((o) => box(o.getBounds())).concat(box(s['playerPlate'].box), box(s['opponentPlate'].box)),
              lights: thought.lights.map((l) => {
                const node = l.way.at(-1);
                return { rests: l.way.length === 1 && node.lit === 1, shown: l.glow.alpha, ...place(l.way.length === 1 ? node.crystal : l.glow) };
              }),
            });
          }
        }
        return { frames, kept };
      }, { ROUND_MS });
      const { frames, kept } = seen;
      const problems = new Map();
      const expect = (what, ok, got) => ok || problems.has(what) || problems.set(what, JSON.stringify(got));
      const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
      const runs = [];
      let least = Infinity;
      for (const i of [0, 1, 2]) {
        let run = 0;
        frames.forEach(({ t, round, heart, you, plates, lights }, k) => {
          const at = lights[i];
          const { x, y } = at;
          const where = { light: i, t: Math.round(t - frames[0].t), x: Math.round(x), y: Math.round(y) };
          if (!at.rests) {
            const begins = k > 0 && frames[k - 1].round === round && frames[k - 1].lights[i].rests;
            if (begins) runs.push(where);
            run = k > 0 && !frames[k - 1].lights[i].rests ? run + t - frames[k - 1].t : 0;
            expect('a light is long on its way', run <= LONGEST_RUN_MS, where);
            return;
          }
          expect('a light goes out', at.shown > 0.9, { ...where, shown: at.shown });
          expect('a lit node in front of the heart or below it', far(at, heart) >= LEAST_TO_HEART && !(y > heart.y && Math.abs(x - heart.x) < LEAST_TO_HEART), where);
          expect('a lit node on the crystal of the player', Math.abs(x - you.x) > 40 || Math.abs(y - you.y) > 50, where);
          expect('a lit node under a plate', x > 14 && x < 840 && y > 14 && !plates.some((p) => x > p.x - 14 && x < p.right + 14 && y > p.y - 14 && y < p.bottom + 14), where);
          for (const other of lights.slice(0, i)) expect('two lit nodes on each other', !other.rests || far(at, other) >= LEAST_APART, where);
          const later = frames.slice(k).filter((f) => f.t <= t + WHILE_MS);
          if (later.length < WHILE_MS / 200) return;
          const way = Math.max(...later.map((f) => far(at, f.lights[i])));
          least = Math.min(least, way);
          expect('a lit node stands still', way >= LEAST_WAY, { ...where, way });
        });
      }
      expect('the lights run on too often', runs.length / 2 <= MOST_RUNS, runs.length);
      expect('the gathered light leaves its node', kept, kept);
      if (!frames.length) return { pass: false, detail: 'nothing was seen' };
      return problems.size ? { pass: false, detail: [...problems].map(([what, got]) => `${what}: ${got}`).join(' | ') } : { pass: true, detail: `${(runs.length / 2).toFixed(1)} times a minute a light runs on, and no lit node goes less than ${least.toFixed(0)} px in ${WHILE_MS / 1000} s` };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // The ten worlds in her wings and her body end above this row of the canvas.
  const LEAST_LOW = 270;
  // The third stage is a picture before it is explained: her wings are open and she has stood
  // there alone for some seconds when its text comes, and the text lies under her.
  async function testLookFirst() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      await page.evaluate(async () => {
        const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
        const { startLastFight } = await import('/src/ultraquantum/lab.ts');
        const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
        const r = window.__game.registry;
        for (const [key, value] of Object.entries({ ...finishedOriginal(), tutorialTipsSeen: Object.keys(TUTORIAL_TIPS), tutorialTipsEnabled: true, storyScreensEnabled: false })) r.set(key, value);
        r.set('ultraquantum', { ...r.get('ultraquantum'), walking: true, told: ['stage2', 'stage3'], tips: ['meter', 'state', 'stage1', 'stage2'] });
        startLastFight(window.__game.scene.getScene('Title'));
      });
      if (!(await waitScene('Battle'))) return { pass: false, detail: 'the last fight never opened' };
      const problems = [];
      const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);
      for (const stage of [1, 2]) {
        if ((await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return { pass: false, detail: `no turn in stage ${stage}` };
        await page.evaluate((stage) => {
          const s = window.__game.scene.getScene('Battle');
          const { last } = s['uq'];
          if (stage === 2) {
            const seen = { menu: 0, free: 0 };
            window.__seen = seen;
            const has = (list) => list.find((o) => o.list?.some((t) => t.text === 'Ten Worlds in a Row'));
            const look = () => {
              const she = last.body;
              if (she && seen.open === undefined && she.pose.fold === 0) seen.open = s.time.now;
              if (she && s['moveMenu']?.visible) seen.menu++;
              if (she && seen.open !== undefined && !s['turnLock']) seen.free++;
              const note = has(s.children.list);
              if (!note) return;
              s.events.off('postupdate', look);
              Object.assign(seen, { note: s.time.now, top: note.list[0].getBounds().top, wheel: s['uq'].chip.parts.some((part) => part.visible) });
            };
            s.events.on('postupdate', look);
          }
          s['opponentHp'] = 1;
          s['playerHp'] = s['playerMaxHp'];
          s['enemyStats'] = { quantumness: 1, velocity: 78, correlation: 1 };
          s['playerAttack']('tunnelStrike', 1, false);
        }, stage);
        if (!(await until((stage) => window.__game.scene.getScene('Battle')['uq'].last.stage === stage + 1, stage, 90000))) return { pass: false, detail: `stage ${stage} never fell` };
      }
      if (!(await until(() => window.__seen.note !== undefined, null, 60000))) return { pass: false, detail: `the text never came: ${JSON.stringify(await page.evaluate(() => window.__seen))}` };
      const seen = await page.evaluate(() => window.__seen);
      const alone = seen.note - seen.open;
      expect('how long she stands alone', alone >= 3000 && alone <= 4500, { alone, ...seen });
      expect('no menu and no turn meanwhile', !seen.menu && !seen.free, seen);
      expect('the text lies under her', seen.top >= LEAST_LOW && seen.wheel, seen);
      const read = await clickText(['Got it']);
      if (!read.clicked) problems.push(why(read));
      expect('the turn after it', (await waitTurnFree(5000)) === 'free' && (await page.evaluate(() => window.__game.scene.getScene('Battle')['moveMenu'].visible)), seen);
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: `she stands alone for ${(alone / 1000).toFixed(1)} s, and the text begins at ${seen.top.toFixed(0)}` };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // The places that the tests of the edition start from, begun at the title. No screen
  // of the game leads to them (src/ultraquantum/trial.ts and start.ts).
  const begin = (where) =>
    page.evaluate(async (where) => {
      const { startTrialFight, startTrialLab } = await import('/src/ultraquantum/trial.ts');
      const { startRun } = await import('/src/ultraquantum/start.ts');
      const title = window.__game.scene.getScene('Title');
      const load = () => title['loadIntoRegistry'](false);
      if (where === 'run') startRun(title, load);
      else if (where === 'lab') startTrialLab(title, load);
      else startTrialFight(title, load, where === 'show');
    }, where);

  // The small signs that tell of something new or stronger: each is there when it is
  // true and only then.
  const textsOf = (key) =>
    page.evaluate((key) => {
      const walk = (list) => list.flatMap((o) => (o.visible === false ? [] : o.list ? walk(o.list) : o.text ? [o._text ?? o.text] : []));
      return walk(window.__game.scene.getScene(key).children.list);
    }, key);
  // A save of the edition with a fight in front of it, and what the signs need of it.
  async function editionFight({ epoch = 1, level = 3, wild = 'Graphene', registry = {}, progress = {} } = {}) {
    await page.evaluate(
      async ({ epoch, level, wild, registry, progress }) => {
        const { defaultSave } = await import('/src/data/save.ts');
        const { newProgress } = await import('/src/data/edition.ts');
        const { findMaterialByName } = await import('/src/data/materials.ts');
        const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
        const { registry: r, scene } = window.__game;
        const all = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
        const moves = ['thermalFluctuation', 'higgsOscillation'];
        const save = { ...defaultSave(false), tutorialTipsSeen: Object.keys(TUTORIAL_TIPS), tutorialTipsEnabled: false, storyScreensEnabled: false, worldLoreSeen: all, storyBeatsSeen: all, visitedWorlds: all };
        for (const [key, value] of Object.entries({ ...save, playerForm: findMaterialByName('Niobium'), unlockedMoves: moves, moveLevels: Object.fromEntries(moves.map((id) => [id, level])), ...registry })) r.set(key, value);
        r.set('ultraquantum', { ...newProgress(), walking: true, opened: all, epoch, unlocked: epoch, upgraded: moves, meter: 300, coherence: 40, ...progress });
        scene.getScenes(true).forEach((s) => scene.stop(s.scene.key));
        scene.start('Battle', { wild: findMaterialByName(wild), world: 1, ultraquantum: true });
      },
      { epoch, level, wild, registry, progress }
    );
    return (await waitScene('Battle')) && (await waitTurnFree(TURN_FREE_BUDGET_MS)) === 'free';
  }

  // After the first win over a crystal the summary says that it stands in the Qumatex, with the
  // count that the station shows, and never again. A lost fight, a golem and a crystal that
  // nobody has met say nothing.
  async function testNewInQumatex() {
    await resetRegistryOnly();
    const finish = async (won, data = {}, name = 'Iron') => {
      await page.evaluate(async (name) => (window.__wild = (await import('/src/data/materials.ts')).findMaterialByName(name)), name);
      await page.evaluate((data) => {
        const { scene } = window.__game;
        scene.getScenes(true).forEach((s) => scene.stop(s.scene.key));
        scene.start('Battle', { wild: window.__wild, world: 1, attackMultiplier: 1, isRival: false, ...data });
      }, data);
      if (!(await waitScene('Battle')) || (await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return null;
      await page.evaluate((won) => window.__game.scene.getScene('Battle')['endBattle'](won), won);
      await settle(3);
      return page.evaluate(async () => {
        const { say } = await import('/src/i18n/index.ts');
        const walk = (list) => list.flatMap((o) => (o.list ? walk(o.list) : o.text ? [o] : []));
        const s = window.__game.scene.getScene('Battle');
        const start = say('Now in your Qumatex, {n} of {of}', { n: '#', of: '#' }).split('#')[0];
        const sign = walk(s.children.list).filter((o) => (o._text ?? o.text).startsWith(start)).pop();
        const past = walk(s.children.list).filter((o) => o.visible && o.parentContainer && (o.getBounds().bottom > 480 || o.getBounds().top < 0)).map((o) => o.text);
        return { sign: sign ? sign.text : '', past };
      });
    };
    await page.evaluate(() => {
      const r = window.__game.registry;
      r.set('tutorialTipsEnabled', false);
      r.set('discoveredMaterials', [{ name: 'Iron', type: 'metal' }, { name: 'Cobalt', type: 'metal' }, { name: 'Graphene', type: 'metal' }]);
      r.set('defeatedMaterials', []);
    });
    const problems = [];
    const expect = async (what, want, ...how) => {
      const got = await finish(...how);
      if (!got) return problems.push(`${what}: the fight never offered a turn`);
      const numbers = (got.sign.match(/\d+/g) ?? []).join(' of ');
      if (numbers !== want || got.past.length) problems.push(`${what}: ${JSON.stringify(got)}, not ${want || 'nothing'}`);
    };
    const count = await page.evaluate(async () => {
      const { allCrystals } = await import('/src/data/materials.ts');
      return `3 of ${allCrystals().length}`;
    });
    await expect('a lost fight', '', false);
    await expect('a golem', '', true, { isRival: true });
    await expect('a crystal that nobody has met', '', true, {}, 'Nickel Oxide');
    await expect('the first win', count, true);
    await expect('the second win', '', true);
    await jumpToScene('Hub', {});
    if (!(await waitScene('Hub'))) return { pass: false, detail: 'the Lab never opened' };
    await page.evaluate(() => window.__game.scene.getScene('Hub')['showMaterialdex']());
    await settle(2);
    const station = (await textsOf('Hub')).map((t) => (t.match(/\d+/g) ?? []).join(' of '));
    if (!station.includes(count)) problems.push(`the station does not show ${count}`);
    return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: `${count} after the first win and in the Lab, and nothing else` };
  }

  // On the first page of World 1 the surveyor is somebody who went before the player, at both
  // lengths of the story, and this stands before what she wrote.
  async function testSurveyorIsIntroduced() {
    const problems = [];
    for (const length of ['brief', 'detailed']) {
      await resetRegistryOnly();
      await page.evaluate((length) => {
        const r = window.__game.registry;
        r.set('storyLength', length);
        r.set('tutorialTipsEnabled', false);
        r.set('worldLoreSeen', []);
      }, length);
      await jumpToScene('Overworld', { world: 1, regenerate: true });
      if (!(await waitScene('Overworld'))) return { pass: false, detail: 'World 1 never opened' };
      await settle(10);
      const page1 = (await textsOf('Overworld')).find((t) => /surveyor/.test(t)) ?? '';
      const first = page1.search(/surveyor/);
      const who = page1.search(/went ahead of you|before you/);
      const wrote = page1.search(/"/);
      if (first < 0 || who < 0 || (wrote >= 0 && (wrote < first || wrote < who))) problems.push(`${length}: nobody says who she is in "${page1.slice(0, 400)}"`);
    }
    return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'she went before the player, at both lengths' };
  }

  // A number from the player's crystal says how much larger the life is as the state begins,
  // in every quantum epoch and with life missing, and the life does become that much larger.
  async function testLifeInTheState() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      const problems = [];
      for (const [epoch, part] of [[1, 1], [2, 0.5], [3, 1]]) {
        if (!(await editionFight({ epoch }))) return { pass: false, detail: 'the fight never offered a turn' };
        const before = await page.evaluate((part) => {
          const s = window.__game.scene.getScene('Battle');
          const max = s['playerMaxHp'];
          s['playerHp'] = part * max;
          s['uq'].enter();
          return max;
        }, part);
        const risen = () => {
          const s = window.__game.scene.getScene('Battle');
          const number = s.children.list.find((o) => /^\d+x life$/.test(o.text ?? '') && o.alpha > 0.5);
          return number ? { text: number.text, max: s['playerMaxHp'], hp: s['playerHp'] } : null;
        };
        let seen = null;
        for (let i = 0; i < 100 && !seen; i++) {
          seen = await page.evaluate(risen);
          if (!seen) await sleep(60);
        }
        if (!seen) problems.push(`quantum epoch ${epoch}: no number`);
        else if (seen.text !== `${4 * epoch}x life` || Math.abs(seen.max / before - 4 * epoch) > 1e-6 || Math.abs(seen.hp / seen.max - part) > 1e-6) problems.push(`quantum epoch ${epoch}: ${JSON.stringify({ before, part, seen })}`);
      }
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: '4, 8 and 12 times, and the same part is left' };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // The Power in the menu is what an attack does, in both forms: a point of Power does the same
  // damage in each, and the number at `!!` is how many times more it does. The Lab says the same
  // Power as the menu.
  async function testPowerIsDamage() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      const problems = [];
      const told = [];
      for (const epoch of [1, 3]) {
        if (!(await editionFight({ epoch }))) return { pass: false, detail: 'the fight never offered a turn' };
        const each = [];
        for (const quantum of [false, true])
          for (const id of ['thermalFluctuation', 'higgsOscillation']) {
            const value = await page.evaluate(
              ({ id, quantum }) => {
                const s = window.__game.scene.getScene('Battle');
                window.__random ??= Math.random;
                if (s['uq'].inState !== quantum) s['uq'].toggle();
                s['uq'].level = 300;
                s['playerMaxHp'] = s['playerHp'] = s['opponentMaxHp'] = s['opponentHp'] = 1e7;
                s['enemyStats'] = { quantumness: 1, velocity: 1, correlation: 1 };
                s['playerStats'] = { quantumness: 100, velocity: 1, correlation: 100 };
                // No critical hit and nearly no spread. What is left of it keeps the
                // names of new textures apart.
                Math.random = () => 0.49 + 0.02 * window.__random();
                const { value } = s['moveButtonContent'](quantum ? `uq_${id}` : id);
                s['playerAttack'](id, 1, quantum);
                return value;
              },
              { id, quantum }
            );
            const landed = await until(() => window.__game.scene.getScene('Battle')['opponentHp'] < 1e7, null, 30000);
            const damage = await page.evaluate(() => {
              Math.random = window.__random;
              return 1e7 - window.__game.scene.getScene('Battle')['opponentHp'];
            });
            if (!landed || (await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return { pass: false, detail: `${quantum ? 'the ultraquantum ' : ''}${id} ${landed ? 'never gave the turn back' : 'never landed'} in quantum epoch ${epoch}, after ${each.length} others` };
            const [, times = 1, power] = value.match(/^(?:!!(\d+)x\s+)?Pwr (\d+)/) ?? [];
            each.push({ id, quantum, value: value.replace('\n', ' '), damage, per: damage / (times * power), power: Number(power), times: Number(times) });
          }
        const pers = each.map((e) => e.per);
        // The Power is shown in whole numbers, and damage too.
        if (!pers.every((p) => Math.abs(p / pers[0] - 1) < 0.03)) problems.push(`quantum epoch ${epoch}: a point of Power is not the same damage, ${JSON.stringify(each)}`);
        if (each.map((e) => e.times).join() !== '1,2,1,4') problems.push(`quantum epoch ${epoch}: the advantage reads ${each.map((e) => e.value).join(' and ')}`);
        const lab = await page.evaluate(async () => {
          const { formFact } = await import('/src/ultraquantum/progress.ts');
          return ['thermalFluctuation', 'higgsOscillation'].map((id) => formFact(window.__game.registry, id));
        });
        if (each.slice(2).some((e, i) => !new RegExp(`\\b${e.power}\\b`).test(String(lab[i])))) problems.push(`quantum epoch ${epoch}: the Lab says ${lab.join(' and ')}`);
        told.push(each.map((e) => `${e.value} did ${e.damage}`).join(', '));
      }
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: told.join(' | ') };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // An ultraquantum crystal has one quiet ring, an ultraquantum impurity a small one, and an
  // ordinary crystal none: in the Lab, in the Stats, on the road, in an offer and in a fight, where it
  // gives way to the whirl of the state. With the aura that stays there is none.
  async function testCrystalRing() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      const problems = [];
      const rings = (key) =>
        page.evaluate((key) => {
          const walk = (list) => list.flatMap((o) => (o.visible === false ? [] : o.list ? walk(o.list) : [o]));
          return walk(window.__game.scene.getScene(key).children.list).filter((o) => o.texture?.key.startsWith('crystal-ring')).length / 2;
        }, key);
      const expect = async (what, key, want) => {
        const got = await rings(key);
        if (got !== want) problems.push(`${what}: ${got} rings, not ${want}`);
      };
      const own = { forms: ['Niobium'], form: 'Niobium', crystals: ['Niobium'] };
      const cases = [
        ['an ordinary crystal', {}, {}, 0, 0],
        ['an ultraquantum crystal', {}, own, 1, 1],
        ['one with an ultraquantum impurity', { andersonDopant: 'Iron' }, { ...own, impurities: ['Iron'], impurity: 'Iron' }, 2, 1],
        ['one with the aura', {}, { ...own, finished: true, permanent: true }, 0, 0],
      ];
      for (const [what, registry, progress, want, inStats] of cases) {
        if (!(await editionFight({ registry, progress }))) return { pass: false, detail: 'the fight never offered a turn' };
        await expect(`${what} in a fight`, 'Battle', want);
        if (want) {
          await page.evaluate(() => window.__game.scene.getScene('Battle')['uq'].toggle());
          await settle(3);
          await expect(`${what} in the state`, 'Battle', 0);
          await page.evaluate(() => window.__game.scene.getScene('Battle')['uq'].toggle());
          await settle(3);
          await expect(`${what} after the state`, 'Battle', want);
        }
        await jumpToScene('Battle', { wild: { name: 'Foe', type: 'metal', color: 0x7a8a99, variant: 'shard', moves: ['tunnelStrike'] }, world: 1, attackMultiplier: 1, isRival: false });
        if (!(await waitScene('Battle'))) return { pass: false, detail: 'the usual fight never opened' };
        await settle(3);
        await expect(`${what} in a fight of the usual road`, 'Battle', want);
        await jumpToScene('Overworld', { world: 3, regenerate: true });
        if (!(await waitScene('Overworld'))) return { pass: false, detail: 'the road never opened' };
        await expect(`${what} on the road`, 'Overworld', want);
        await jumpToScene('Hub', {});
        if (!(await waitScene('Hub'))) return { pass: false, detail: 'the Lab never opened' };
        await expect(`${what} in the Lab`, 'Hub', want);
        await page.evaluate(async () => (await import('/src/scenes/panels/hubStations.ts')).showStatsPanel(window.__game.scene.getScene('Hub')));
        await settle(2);
        await expect(`${what} in the Stats`, 'Hub', want + inStats);
      }
      await editionFight({ progress: { crystals: ['Niobium', 'Iron'] } });
      for (const guardian of ['dresselhaus', 'majorana', 'anderson']) {
        await jumpToScene('Hub', {});
        if (!(await waitScene('Hub'))) return { pass: false, detail: 'the Lab never opened' };
        await page.evaluate(async (guardian) => (await import('/src/ultraquantum/upgradePanel.ts')).showUpgrades(window.__game.scene.getScene('Hub'), guardian), guardian);
        await settle(3);
        await expect(`the offer of ${guardian}`, 'Hub', 1);
      }
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'one ring around the crystal and one around the impurity, wherever they are shown' };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // The rules of the ultraquantum state, played from the title: a right answer
  // fills a third and keeps the turn, a wrong one costs the swing, the state
  // makes the life four times larger and an attack takes its price.
  async function testTrialFight() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      // Earlier tests leave saves behind, and what is there at the end has to
      // be the trial's own.
      await page.evaluate(() => localStorage.clear());
      await begin('fight');
      if (!(await waitScene('Battle')) || (await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return { pass: false, detail: 'the trial fight never offered a turn' };
      const set = (level) =>
        page.evaluate((level) => {
          const s = window.__game.scene.getScene('Battle');
          s['uq'].level = level;
          s['uq'].askedThisRound = false;
          s['playerHp'] = s['playerMaxHp'];
          s['opponentMaxHp'] = s['opponentHp'] = 99999;
          s['enemyStats'] = { ...s['enemyStats'], quantumness: 1 };
          s['playerStats'] = { quantumness: 1, velocity: 90, correlation: 100 };
          s['beginRound']();
        }, level);
      const read = () =>
        page.evaluate(() => {
          const s = window.__game.scene.getScene('Battle');
          return { level: s['uq'].level, state: s['uq'].inState, max: s['playerMaxHp'], hp: s['playerHp'], foe: s['opponentHp'], slot: s['roundSlot'], locked: s['turnLock'] };
        });
      const answer = async (right) => {
        const ask = await clickText(['wheel-question']);
        if (!ask.clicked) return why(ask);
        await settle(2);
        const order = await page.evaluate(async (right) => {
          const { ORDERING_QUESTIONS } = await import('/src/ultraquantum/orderingQuestions.ts');
          const { stripMath } = await import('/src/ui/mathtext.ts');
          const walk = (list) => list.flatMap((o) => [...(o.input && typeof o.text === 'string' ? [o.text] : []), ...(o.list ? walk(o.list) : [])]);
          const shown = walk(window.__game.scene.getScene('Battle').children.list);
          const asked = ORDERING_QUESTIONS.map((q) => q.order.map(stripMath)).find((o) => o.every((t) => shown.includes(t)));
          return right ? asked : [asked[1], asked[0], asked[2]];
        }, right);
        for (const text of order) {
          const press = await clickText([text]);
          if (!press.clicked) return why(press);
        }
        return null;
      };
      const problems = [];
      const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);

      await set(20);
      let stuck = await answer(true);
      if (stuck) return { pass: false, detail: stuck };
      if (!(await clickText(['Go on'])).clicked) return { pass: false, detail: 'the explanation of a right order cannot be closed' };
      await waitTurnFree(TURN_FREE_BUDGET_MS);
      let now = await read();
      expect('a right answer', Math.abs(now.level - 20 - 100 / 3) < 0.01 && now.slot === 0 && !now.locked, now);
      expect('a second question in the round', (await clickText(['wheel-question'])).clicked && !(await read()).locked, await read());

      await set(50);
      stuck = await answer(false);
      if (stuck) return { pass: false, detail: stuck };
      const on = await clickText(['Go on']);
      if (!on.clicked) return { pass: false, detail: why(on) };
      await until(() => !window.__game.scene.getScene('Battle')['turnLock'], null, 60000);
      now = await read();
      expect('a wrong answer', now.level === 50 && now.slot > 0 && now.foe === 99999, now);

      await set(100);
      const normal = await read();
      await page.evaluate(() => (window.__game.scene.getScene('Battle')['playerHp'] = 15));
      if (!(await clickText(['wheel-state'])).clicked) return { pass: false, detail: 'the state could not be begun' };
      now = await read();
      expect('the state', now.state && now.max === 4 * normal.max && now.hp === 60 && now.slot === 0 && now.level === 100, now);
      // The plate ends the state again, for nothing and with the turn kept.
      if (!(await clickText(['wheel-state'])).clicked) return { pass: false, detail: 'the state could not be ended' };
      now = await read();
      expect('the state ended by hand', !now.state && now.max === normal.max && now.hp === 15 && now.slot === 0 && now.level === 100 && !now.locked, now);
      // Past the grace of the press before.
      await sleep(300);
      const twice = await page.evaluate(() => {
        const battle = window.__game.scene.getScene('Battle');
        const wheel = battle.children.list.find((o) => o.text === 'wheel-state');
        wheel.emit('pointerdown');
        wheel.emit('pointerdown');
        return battle.playerMaxHp;
      });
      if (twice !== 4 * normal.max) return { pass: false, detail: `a double click on the wheel leaves a life of ${twice}` };
      await settle(3);
      const thrown = await clickText(['UQ Higgs']);
      if (!thrown.clicked) return { pass: false, detail: `no ultraquantum attack is on offer in the state, ${why(thrown)}` };
      await until(() => window.__game.scene.getScene('Battle')['opponentHp'] < 99999, null, 60000);
      const hit = 99999 - (await read()).foe;
      // Power 10, times 6 and the usual 2, over a Lifetime of the trial enemy.
      const lifetime = await page.evaluate(async () => (await import('/src/data/balance.ts')).lifetimeFactor(window.__game.scene.getScene('Battle')['enemyStats'].correlation));
      expect('the hit', hit >= Math.floor((120 * 0.85) / lifetime) - 1 && hit <= Math.ceil((120 * 1.15 * 1.5) / lifetime) + 1, { hit, lifetime });
      expect('its price', (await read()).level <= 80, await read());

      // An empty meter ends the state, on the same share of the normal bar.
      await waitTurnFree(TURN_FREE_BUDGET_MS);
      now = await page.evaluate(() => {
        const s = window.__game.scene.getScene('Battle');
        s['playerHp'] = 60;
        s['uq'].level = 5;
        s['uq'].betweenSlots(true);
        return { state: s['uq'].inState, hp: s['playerHp'], max: s['playerMaxHp'], level: s['uq'].level };
      });
      expect('the end of the state', !now.state && now.hp === 15 && now.max === normal.max && now.level === 0, now);

      // A round with a swing in the state is paid, also when it was left since.
      now = await page.evaluate(() => {
        const uq = window.__game.scene.getScene('Battle')['uq'];
        uq.level = 50;
        uq.enter();
        uq.betweenSlots(false);
        const said = [];
        uq.tell = (text) => said.push(text);
        uq.toggle();
        delete uq.tell;
        uq.betweenSlots(true);
        const paid = uq.level;
        uq.betweenSlots(true);
        return { paid, after: uq.level, state: uq.inState, said };
      });
      expect('the price of a round that was left', !now.state && now.paid === 40 && now.after === 40, now);
      expect('what is said on leaving such a round', /takes 10 from the meter/.test(now.said[0]), now);

      // The fight ends at the title, and what the meter holds is kept. Its last round
      // had a swing in the state, and costs nothing.
      await page.evaluate(() => {
        const s = window.__game.scene.getScene('Battle');
        s['uq'].enter();
        s['uq'].betweenSlots(false);
        s['uq'].level = 42;
        s['endBattle'](true);
      });
      await sleep(500);
      if (!(await dismissBattleSummary())) return { pass: false, detail: 'the summary of the trial never closed' };
      if (!(await waitScene('Title'))) return { pass: false, detail: 'the trial did not end at the title' };
      const slots = await page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter((k) => k.startsWith('qm-rpg-save')).map((k) => [k, JSON.parse(localStorage.getItem(k)).ultraquantum?.meter ?? null])));
      expect('what the trial saved', slots[`${STORY_SLOT}-ultraquantum-trial`] === 42 && !(STORY_SLOT in slots), slots);
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: `meter, questions, state and a hit of ${hit} hold` };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // An ultraquantum world lies in its own light, on the road and in a fight that
  // starts there, and the original road keeps the original one with the switch on.
  // At its end lies the map, alone in the first quantum epoch, with the Ultralab far away
  // from the second one on and with the road to it in the third. The morning comes after the
  // ending, and a card that cannot build the program of the light shows the ordinary world.
  // The light of World 10 runs into the ball behind its pass, and out of it on the
  // ultraquantum road: the motes round the ball, the lights on the last links and the
  // signals in the ground. Each is drawn at two moments 8 ms apart and followed.
  async function testFlowOfLastWorld() {
    const problems = [];
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      for (const walking of [false, true]) {
        await page.evaluate(async (walking) => {
          const { defaultSave } = await import('/src/data/save.ts');
          const { newProgress } = await import('/src/data/edition.ts');
          const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
          const all = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
          const save = { ...defaultSave(false), tutorialTipsSeen: Object.keys(TUTORIAL_TIPS), worldLoreSeen: all, storyBeatsSeen: all, storyScreensEnabled: false, visitedWorlds: all, rivalDefeated: {} };
          const progress = { ...newProgress(), tips: (await import('/src/ultraquantum/tips.ts')).ALL_TIPS, walking };
          for (const [key, value] of Object.entries({ ...save, ultraquantum: progress })) window.__game.registry.set(key, value);
        }, walking);
        await jumpToScene('Overworld', { world: 10, regenerate: true });
        if (!(await waitScene('Overworld'))) return { pass: false, detail: 'World 10 never opened' };
        await settle(4);
        const flow = await page.evaluate(async () => {
          const { drawEventHorizon, drawGroundNetwork, eventHorizonAt } = await import('/src/scenes/overworld/terrain/materials/consuming.ts');
          const s = window.__game.scene.getScene('Overworld');
          const base = s['terrainView']();
          const at = { ...base, camX: s['goalTile'].x, camY: base.plan.passRow + 4 };
          const hole = eventHorizonAt(at);
          if (!hole) return null;
          const ovalOf = (pts, color) => {
            const [xs, ys] = [pts.map((p) => p.x), pts.map((p) => p.y)];
            const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
            return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, color };
          };
          // Every small oval of one drawing, with the colour it has.
          const drawn = (now) => {
            const [ground, ball] = [[], []];
            const pen = (into) => {
              let color = 0;
              return new Proxy({}, { get: (_, name) => (name === 'fillStyle' ? (c) => (color = c) : name === 'fillPoints' ? (pts) => into.push(ovalOf(pts, color)) : name === 'scene' ? { sys: { game: { renderer: null } } } : () => {}) });
            };
            const view = { ...at, now, gfx: pen(ground), standing: pen(ball) };
            drawGroundNetwork(view);
            drawEventHorizon(view);
            return { ground, ball };
          };
          const far = (p) => Math.hypot(p.x - hole.x, p.y - hole.y);
          const sums = { ball: [0, 0], ground: [0, 0] };
          for (let k = 0; k < 40; k++) {
            const [a, b] = [drawn(5000 + 97 * k), drawn(5008 + 97 * k)];
            for (const part of ['ball', 'ground'])
              for (const p of a[part]) {
                // The same light a moment later is the nearest of its kind; a node of the ground stands still.
                const near = b[part].filter((q) => Math.abs(q.w - p.w) < 0.6 && Math.hypot(q.x - p.x, q.y - p.y) < 6).sort((q, r) => Math.hypot(q.x - p.x, q.y - p.y) - Math.hypot(r.x - p.x, r.y - p.y))[0];
                const step = near ? far(near) - far(p) : 0;
                if (Math.abs(step) > 0.02) sums[part][step > 0 ? 0 : 1]++;
              }
          }
          return sums;
        });
        if (!flow) return { pass: false, detail: 'there is no ball behind the pass of World 10' };
        for (const [part, [out, into]] of Object.entries(flow))
          if (out + into < 50 || (walking ? out : into) < 0.8 * (out + into)) problems.push(`the light of the ${part} ${walking ? 'on the ultraquantum road' : 'on the original road'}: ${out} steps out of the ball, ${into} into it`);
      }
      return problems.length ? { pass: false, detail: problems.join('; ') } : { pass: true, detail: 'into the ball on the original road, and out of it on the ultraquantum one' };
    } finally {
      await page.evaluate(async () => {
        await (await import('/src/data/edition.ts')).switchEdition(false);
        window.__game.registry.set('ultraquantum', null);
        localStorage.clear();
      });
    }
  }

  async function testWorldLook() {
    const desk = page;
    const problems = [];
    const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);
    const open = async () => {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return false;
      await settle(4);
      return true;
    };
    // Enters a world, and reads what lights it and the mean colour of its land.
    const enter = async (world, progress, fight = false) => {
      await page.evaluate(
        async ({ world, progress }) => {
          const { defaultSave } = await import('/src/data/save.ts');
          const { newProgress } = await import('/src/data/edition.ts');
          const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
          const all = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
          const { registry } = window.__game;
          const { fallen, ...rest } = progress;
          const save = { ...defaultSave(false), tutorialTipsSeen: Object.keys(TUTORIAL_TIPS), worldLoreSeen: all, storyBeatsSeen: all, storyScreensEnabled: false, visitedWorlds: all, rivalDefeated: fallen ? { [world]: true } : {} };
          for (const [key, value] of Object.entries({ ...save, ultraquantum: { ...newProgress(), tips: (await import('/src/ultraquantum/tips.ts')).ALL_TIPS, ...rest } })) registry.set(key, value);
        },
        { world, progress }
      );
      await jumpToScene('Overworld', { world, regenerate: true });
      if (!(await waitScene('Overworld'))) return { scene: 'the world never opened' };
      await settle(4);
      if (fight) {
        await page.evaluate(async (world) => {
          const { getWildPool } = await import('/src/data/materials.ts');
          window.__game.scene.getScene('Overworld')['startBattle'](getWildPool(world)[0], 1);
        }, world);
        if (!(await waitScene('Battle'))) return { scene: 'the fight never opened' };
        await settle(4);
      }
      return page.evaluate(async (fight) => {
        const game = window.__game;
        const s = game.scene.getScene(fight ? 'Battle' : 'Overworld');
        const { width, height } = game.canvas;
        const shot = await new Promise((done) => game.renderer.snapshotArea(0, Math.round(height * 0.62), Math.round(width * 0.12), Math.round(height * 0.3), done));
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 1;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(shot, 0, 0, 1, 1);
        const [red, green, blue] = ctx.getImageData(0, 0, 1, 1).data;
        return { look: s['look']?.tag ?? null, land: [red, green, blue], painted: !!s['worldGfx']?.['paint'], webgl: game.renderer.type === 2 };
      }, fight);
    };
    const violet = ({ land: [red, green, blue] = [] }) => blue > green + 25 && blue > red + 10;
    await wirePage();
    try {
      if (!(await open())) return { pass: false, detail: 'the title never opened' };
      const original = await enter(1, { walking: false });
      expect('the original road', original.look === null && !original.painted && !violet(original), original);
      const first = await enter(1, { walking: true });
      expect('the first ultraquantum world', first.look === 'own1-' && violet(first), first);
      const fight = await enter(1, { walking: true }, true);
      expect('a fight on that road', fight.look === 'own1-', fight);
      const shut = await enter(10, { walking: true, epoch: 3, unlocked: 3 });
      const nothing = await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        return { place: !!s['worldsEnd'], house: !!s['risen'] };
      });
      expect('the last pass while it is shut', shut.look === 'own10-' && !nothing.place && nothing.house, { ...shut, ...nothing });
      // What stands behind the map in each quantum epoch, and how large it is from there.
      const seen = [];
      for (const epoch of [1, 2, 3]) {
        await enter(10, { walking: true, fallen: true, epoch, unlocked: epoch, passed: [10] });
        const { prompt } = await walkToMap();
        const faults = await placeFaults();
        expect(`the place in quantum epoch ${epoch}`, !faults, faults);
        await readRisen();
        seen.push(
          await page.evaluate((prompt) => {
            const s = window.__game.scene.getScene('Overworld');
            return { map: !!prompt?.includes('study the map'), place: !!s['worldsEnd'], road: s['walkable'][2].some(Boolean), ...risenSeen(s) };
          }, prompt)
        );
      }
      const [one, two, three] = seen;
      expect('the map at the end of every quantum epoch', seen.every((s) => s.map && s.place), seen);
      expect('the first quantum epoch has a light under the water', one.light && !one.wide && !one.path && !one.road, one);
      expect('the second has the Ultralab half risen, and some of the path', two.kind === 'lab' && two.wide > 200 && two.path > 0 && !two.road, two);
      expect('the third has the whole of it and the path to it', three.tall > 1.15 * two.tall && three.path > two.path && three.road, seen);
      const morning = await enter(1, { walking: true, finished: true });
      expect('the morning', morning.look === 'morning1-' && !violet(morning), morning);
      if (first.webgl) {
        await page.close();
        await wirePage();
        await page.evaluateOnNewDocument(() => {
          for (const { prototype } of [WebGLRenderingContext, WebGL2RenderingContext]) {
            const { shaderSource } = prototype;
            prototype.shaderSource = function (shader, source) {
              shaderSource.call(this, shader, source.includes('uqKey') ? 'no program' : source);
            };
          }
        });
        if (!(await open())) return { pass: false, detail: 'the title never opened on a card without the program' };
        const plain = await enter(1, { walking: true });
        expect('a card without the program', plain.look === null && !violet(plain), plain);
      }
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'its own light on the ultraquantum road only, the map and the Ultralab that rises behind it, and the morning after' };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // The texts of the move menu that is up and those of one drawn now, where they differ.
  const staleMenu = () =>
    page.evaluate(() => {
      const s = window.__game.scene.getScene('Battle');
      const texts = () => s['moveMenu'].list.map((o) => o.text).filter(Boolean).join(' / ');
      const shown = texts();
      s['drawMoveMenu'](s['currentMoveIds']);
      const now = texts();
      return shown === now ? null : { shown, now };
    });

  // The talk before a last fight (src/scenes/battle/meeting.ts), line by line: the bars and
  // the menu are away, the turn is held and the score of the fight has not begun. After
  // the last answer all of them are there, with the camera at rest.
  async function hearTalk(lines, leave = lines) {
    const problems = [];
    const read = () =>
      page.evaluate(async () => {
        const { music } = await import('/src/audio/music.ts');
        const s = window.__game.scene.getScene('Battle');
        const cam = s.cameras.main;
        return {
          lock: s['turnLock'], menu: s['moveMenu'].visible, log: s['logText'].visible, score: music['wanted'], cameras: s.cameras.cameras.length,
          rest: cam.zoom === 1 && cam.scrollX === 0 && cam.scrollY === 0, boss: s['opponentCrystal'].alpha, you: s['playerCrystal'].alpha, talks: !!s['endMeeting'],
        };
      });
    for (let i = 0; i < leave; i++) {
      const there = await until(
        () => {
          const panel = window.__game.scene.getScene('Battle').children.list.find((o) => o.depth === 100 && o.list?.some((t) => t.text?.startsWith('"')));
          if (!panel || panel === window.__heard) return false;
          window.__heard = panel;
          return true;
        },
        null,
        20000
      );
      if (!there) return [`line ${i + 1} never came`];
      await settle(40);
      const at = await read();
      if (!at.lock || at.menu || at.log || /^battle/.test(at.score)) problems.push(`the fight shows in line ${i + 1}: ${JSON.stringify(at)}`);
      const answers = await page.evaluate(() => window.__heard.list.filter((o) => o.input).map((o) => o.text));
      if (answers.length !== (i === lines - 1 ? 1 : 2)) problems.push(`the buttons of line ${i + 1}: ${answers.join(', ')}`);
      problems.push(...(await phoneFaultsIf(`line ${i + 1}`)));
      // Where the keys are, Space gives the last answer, and it chooses nothing where the
      // talk can also be skipped.
      const keys = await page.evaluate(() => !navigator.maxTouchPoints);
      if (keys && (i === 0 || i === lines - 1)) {
        await game.pressable(page);
        await page.keyboard.press('Space');
        await settle(3);
        const closed = await page.evaluate(() => !window.__heard.active);
        if (closed !== (answers.length === 1)) problems.push(`Space ${closed ? 'chooses' : 'does nothing'} on line ${i + 1}, with ${answers.join(', ')}`);
        if (closed) continue;
      }
      const press = await clickText([i === leave - 1 && leave < lines ? answers[1] : answers[0]]);
      if (!press.clicked) return [...problems, why(press)];
    }
    if (!(await until(() => !window.__game.scene.getScene('Battle')['turnLock'], null, 20000))) return [...problems, 'the talk never gave the turn'];
    const after = await read();
    if (after.talks || !after.menu || !after.log || !/^battle/.test(after.score) || after.cameras !== 1 || !after.rest || after.boss !== 1 || after.you !== 1) problems.push(`the fight after the talk: ${JSON.stringify(after)}`);
    const y = await page.evaluate(() => window.__game.scene.getScene('Battle')['playerCrystal'].y);
    if (!(await until((y) => Math.abs(window.__game.scene.getScene('Battle')['playerCrystal'].y - y) > 1, y, 8000))) problems.push('the own crystal hangs still after the talk');
    return problems;
  }
  // The sizes for a finger and an eye, on a phone alone.
  const phoneFaultsIf = async (where) => ((await page.evaluate(() => navigator.maxTouchPoints > 0)) ? phoneFaults(where) : []);

  // The Adapted: the talk comes from the pass, in full once and with one line after
  // that, and "Skip" ends it.
  async function testAdaptedTalk() {
    if (!(await openRichLab(1))) return { pass: false, detail: 'the Lab never opened' };
    const meet = async () => {
      await jumpToScene('Overworld', { world: 10, regenerate: true });
      if (!(await waitScene('Overworld'))) return 'World 10 never opened';
      await settle(4);
      await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        s.closeDialogue();
        s['showRivalEncounter']();
      });
      await settle(4);
      const press = await clickText(['Step closer']);
      return press.clicked ? ((await waitScene('Battle')) ? null : 'the fight never opened') : why(press);
    };
    const problems = [];
    await page.evaluate(() => window.__game.registry.set('adaptedMet', false));
    for (const [what, lines, leave] of [['the first time', 4, 4], ['the second time', 1, 1], ['left early', 4, 2]]) {
      if (what === 'left early') await page.evaluate(() => window.__game.registry.set('adaptedMet', false));
      const stuck = await meet();
      if (stuck) return { pass: false, detail: `${what}: ${stuck}` };
      problems.push(...(await hearTalk(lines, leave)).map((p) => `${what}: ${p}`));
      if (problems.length) break;
    }
    if (problems.length) return { pass: false, detail: problems.join(' | ') };
    // Another run hears it in full: one of another mode, and one that begins anew.
    for (const [what, presses] of [['another mode', ['Superposition Mode']], ['a run that begins anew', ['New Game (erase save)', 'Erase']]]) {
      await jumpToScene('Title');
      if (!(await waitScene('Title'))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      const kept = await page.evaluate(() => {
        const { registry } = window.__game;
        window.__game.scene.getScene('Title')['loadIntoRegistry'](false);
        registry.set('adaptedMet', true);
        window.__game.scene.getScene('Title')['loadIntoRegistry'](false);
        window.__game.scene.getScene('Title').scene.restart();
        return registry.get('adaptedMet') === true;
      });
      if (!kept) return { pass: false, detail: 'the same run forgets that it met it' };
      await settle(6);
      for (const label of presses) {
        const press = await clickText([label]);
        if (!press.clicked) return { pass: false, detail: `${what}: ${why(press)}` };
        await settle(20);
      }
      if (await page.evaluate(() => window.__game.registry.get('adaptedMet'))) return { pass: false, detail: `${what} is greeted as one that it has met` };
    }
    return { pass: true, detail: 'it speaks in the arena, in full once in a run, and the fight grows out of it' };
  }

  // The Quantum Intelligence, on the way from the ring, and none with Story Screens off.
  async function testLastTalk() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      const enter = (stories, fresh, unread) =>
        page.evaluate(async ({ stories, fresh, unread }) => {
          const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
          const { startLastFight } = await import('/src/ultraquantum/lab.ts');
          const { ALL_TIPS } = await import('/src/ultraquantum/tips.ts');
          const { newProgress } = await import('/src/data/edition.ts');
          const { registry, scene } = window.__game;
          // The first time begins from nothing, whatever an earlier test has saved.
          if (fresh) {
            localStorage.clear();
            for (const [key, value] of Object.entries(finishedOriginal())) registry.set(key, value);
            registry.set('ultraquantum', { ...newProgress(), tips: ALL_TIPS.filter((id) => id !== unread), walking: true });
          }
          registry.set('storyScreensEnabled', stories);
          scene.getScenes(true).filter((s) => s.scene.key !== 'Title').forEach((s) => scene.stop(s.scene.key));
          startLastFight(scene.getScene('Title'));
        }, { stories, fresh, unread });
      const toTitle = async () => {
        await page.evaluate(() => {
          const { scene } = window.__game;
          scene.stop('Battle');
          if (!scene.isActive('Title')) scene.start('Title');
        });
        await waitScene('Title');
        await settle(4);
      };
      const problems = [];
      // The talk in the notebook: whether its chapters are open, and what they say.
      const kept = () =>
        page.evaluate(async () => {
          const { storyLogIndex } = await import('/src/data/storyLog.ts');
          const { LAST_MEETING, TALK_PAGES } = await import('/src/ultraquantum/story.ts');
          const rows = storyLogIndex(window.__game.registry);
          const at = rows.findIndex((r) => r.entry.title === TALK_PAGES[0].title);
          const pages = rows.slice(at, at + TALK_PAGES.length).filter((r) => !r.empty);
          const text = pages.map((r) => r.entry.body).join('\n\n');
          const spoken = LAST_MEETING.lines.flatMap(({ says, reply }) => [says, reply]).slice(0, -1);
          const places = spoken.map((words) => text.indexOf(`"${words}"`));
          return { open: pages.map((r) => r.reached).join(), whole: places.every((p, i) => p >= 0 && (!i || p > places[i - 1])), painted: pages.every((r) => r.entry.plate) };
        });
      const keeps = async (what, open) => {
        const now = await kept();
        if (now.open !== `${open},${open},${open}` || !now.whole || !now.painted) problems.push(`the talk in the notebook ${what}: ${JSON.stringify(now)}`);
      };
      for (const [what, lines] of [['the first time', 6], ['the second time', 1], ['without stories', 0]]) {
        await toTitle();
        if (what === 'the first time') {
          await page.evaluate(async () => {
            const { newProgress } = await import('/src/data/edition.ts');
            window.__game.registry.set('ultraquantum', { ...newProgress(), met: true, finished: true });
          });
          await keeps('of a finished game', true);
          await page.evaluate(async () => window.__game.registry.set('ultraquantum', (await import('/src/data/edition.ts')).newProgress()));
          await keeps('before it was heard', false);
        }
        // Whoever has the Story Screens off finds it there from the first fight on.
        if (!lines) await page.evaluate(() => window.__game.registry.set('ultraquantum', { ...window.__game.registry.get('ultraquantum'), told: [] }));
        await enter(lines > 0, what === 'the first time');
        if (!(await waitScene('Battle'))) return { pass: false, detail: `${what}: the fight never opened` };
        if (lines) problems.push(...(await hearTalk(lines)).map((p) => `${what}: ${p}`));
        else if (await page.evaluate(() => !!window.__game.scene.getScene('Battle')['endMeeting'])) problems.push('she speaks with Story Screens off');
        await keeps(`after ${what}`, true);
        if (problems.length) break;
      }
      // The note of the first stage, for a player who has not read it: it opens after the
      // talk, and the turn is held until it is closed.
      const note = () => page.evaluate(() => {
        const s = window.__game.scene.getScene('Battle');
        return { talks: !!s['endMeeting'], note: s['uq'].explaining, lock: s['turnLock'] };
      });
      const expect = (what, right, got) => JSON.stringify(got) === JSON.stringify(right) || problems.push(`${what}: ${JSON.stringify(got)}`);
      await toTitle();
      await enter(true, true, 'stage1');
      if (!(await waitScene('Battle'))) return { pass: false, detail: 'with the note: the fight never opened' };
      await settle(4);
      expect('the note during the talk', { talks: true, note: false, lock: true }, await note());
      const skip = await clickText(['Skip'], { wait: 20000 });
      if (!skip.clicked) return { pass: false, detail: [...problems, why(skip)].join(' | ') };
      // The two cameras of the talk are one again in the moment that it gives the turn.
      if (!(await until(() => { const s = window.__game.scene.getScene('Battle'); return !s['endMeeting'] && s.cameras.cameras.length === 1; }, null, 20000))) return { pass: false, detail: 'with the note: the talk never ended' };
      await settle(20);
      await keeps('after it was skipped', true);
      expect('the turn while the note after the talk is open', { talks: false, note: true, lock: true }, await note());
      const read = await clickText(['Got it']);
      if (!read.clicked) problems.push(why(read));
      await settle(4);
      expect('the turn after the note', { talks: false, note: false, lock: false }, await note());
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'she speaks in the arena, in full once, not at all without stories, the notebook keeps the talk, and the first note waits for her' };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // A move has one form at a time, chosen on one switch, at the guardian who upgrades it
  // and in the Moves of the Lab. Ultraposition Mode begins with a random crystal and
  // random moves, all ultraquantum. What is changed in one place is seen in the other and
  // in the menu of a fight, and is the same after the game is loaded again.
  async function testOneForm() {
    const desk = page;
    await wirePage();
    try {
      const url = `${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`;
      const problems = [];
      const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);
      // The order of the keys is not the player's.
      const sorted = (o) => JSON.stringify(o, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v));
      const same = (a, b) => sorted(a) === sorted(b);
      const enter = async (labels) => {
        await page.goto(url);
        if (!(await waitScene('Title', 60000))) return 'the title never opened';
        await settle(4);
        for (const label of labels) {
          const press = await clickText([label]);
          if (!press.clicked) return why(press);
          await sleep(500);
        }
        if (!(await waitScene('Hub'))) return 'the Lab never opened';
        await settle(4);
        return null;
      };
      const state = () =>
        page.evaluate(async () => {
          const { ANALYTIC_MOVE_IDS, ULTIMATE_MOVE_IDS, canHost, getPlayerMaterial } = await import('/src/data/materials.ts');
          const { registry } = window.__game;
          const u = registry.get('ultraquantum');
          const crystal = getPlayerMaterial(registry);
          const tuning = registry.get('moveClassTuning');
          return {
            crystal: crystal.name, form: u.form, dopant: registry.get('andersonDopant'), impurity: u.impurity, normal: u.normal, tuning, cloud: registry.get('kondoActiveMove'),
            hosted: [...ANALYTIC_MOVE_IDS, ...ULTIMATE_MOVE_IDS].every((id) => tuning[id] && canHost(crystal.type, tuning[id])),
          };
        });
      // Opens a guardian on the page of the UQ offers, or the Moves of the Lab, on one move,
      // and presses what is asked for.
      const at = async (place, move, presses = []) => {
        await page.evaluate(
          async ({ place, move }) => {
            const { OverworldScene } = await import('/src/scenes/OverworldScene.ts');
            const { showMovesPanel } = await import('/src/scenes/panels/hubStations.ts');
            const { registry, scene } = window.__game;
            const hub = scene.getScene('Hub');
            registry.set('tutorialTipsEnabled', false);
            if (hub.dialogueContainer) hub.closeDialogue();
            if (place === 'lab') {
              hub.movesPage = -1;
              hub.movesSelectedId = move;
              return showMovesPanel(hub);
            }
            const field = { noether: 'noetherMovePreview', landau: 'landauMovePreview', kondo: 'kondoMovePreview', sklodowskaCurie: 'curieMovePreview' }[place];
            hub[field] = move;
            if (place === 'sklodowskaCurie') hub.curieClassPreview = registry.get('moveClassTuning')[move];
            OverworldScene.guardianRoster().find((g) => g.id === place).open(hub);
          },
          { place, move }
        );
        for (const label of place === 'lab' ? presses : ['UQ offers', ...presses]) {
          await settle(4);
          await sleep(300);
          const press = await clickText([label]);
          if (!press.clicked) problems.push(`${move} at ${place}: ${why(press)}`);
        }
        await settle(4);
        // What the pane says: the name of the move, the form on the chosen plate, whether
        // the ultraquantum animation is there, and the line with its worth.
        return page.evaluate(async (move) => {
          const { PLATE_CHOSEN } = await import('/src/ui/theme.ts');
          const { moveDisplayName } = await import('/src/data/materials.ts');
          const { quantumName } = await import('/src/ultraquantum/progress.ts');
          const { registry, scene } = window.__game;
          const walk = (list) => list.flatMap((o) => (o.list ? walk(o.list) : typeof o.text === 'string' ? [o] : []));
          const texts = walk(scene.getScene('Hub').dialogueContainer.list);
          return {
            form: texts.filter((o) => o.input && ['Normal', 'Ultraquantum'].includes(o.text) && o.style.backgroundColor === PLATE_CHOSEN).map((o) => o.text).join(),
            title: texts.some((o) => o.text === quantumName(registry, move)) ? 'UQ' : texts.some((o) => o.text === moveDisplayName(registry, move)) ? 'normal' : 'none',
            stage: !!scene.getScene('UltraquantumStage')?.sys.isActive(),
            takes: texts.some((o) => /Takes \d+ from the meter/.test(o.text)),
          };
        }, move);
      };
      // The rows of the Moves of the Lab, over all of its pages, and how the fight calls
      // the same moves.
      const rows = () =>
        page.evaluate(async () => {
          const { showMovesPanel } = await import('/src/scenes/panels/hubStations.ts');
          const hub = window.__game.scene.getScene('Hub');
          const seen = [];
          for (let n = 0; n < 9; n++) {
            if (hub.dialogueContainer) hub.closeDialogue();
            hub.movesPage = n;
            showMovesPanel(hub);
            if (hub.movesPage !== n) break;
            seen.push(...hub.dialogueContainer.list.filter((o) => o.input && o.text && !/^(Close|◀|▶)$/.test(o.text)).map((o) => o.text.replace(/…$/, '')));
          }
          hub.closeDialogue();
          return seen;
        });
      const agree = async (what, listed, { quantum, normal }) => {
        const names = await page.evaluate(
          async ({ quantum, normal }) => {
            const { quantumName, bareName } = await import('/src/ultraquantum/progress.ts');
            const { MOVES } = await import('/src/data/materials.ts');
            const r = window.__game.registry;
            return [...quantum.map((id) => quantumName(r, id, 0)), ...normal.map((id) => (MOVES[id].class === 'screening' ? MOVES[id].name : bareName(r, id)))];
          },
          { quantum, normal }
        );
        expect(`the Lab and the fight, ${what}`, listed.length === names.length && names.every((name) => listed.some((row) => name.startsWith(row))), { listed, names });
      };
      // The moves of the menu in a fight, by the form they have there.
      const menu = async () => {
        await page.evaluate(async () => {
          const { getWildPool } = await import('/src/data/materials.ts');
          const { registry, scene } = window.__game;
          registry.set('tutorialTipsEnabled', false);
          scene.getScenes(true).forEach((s) => scene.stop(s.scene.key));
          scene.start('Battle', { wild: getWildPool(1)[0], world: 1 });
        });
        if (!(await waitScene('Battle')) || (await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return null;
        return page.evaluate(() => {
          const s = window.__game.scene.getScene('Battle');
          const ids = s['moveSections'](s['currentMoveIds']).flatMap((section) => section.ids);
          return { all: s['currentMoveIds'], quantum: ids.filter((id) => id.startsWith('uq_')).map((id) => id.slice(3)), normal: ids.filter((id) => !id.startsWith('uq_')) };
        });
      };
      await page.goto(url);
      await page.evaluate(() => localStorage.clear());
      let stuck = await enter(['Ultraposition Mode', 'New Game']);
      if (stuck) return { pass: false, detail: stuck };
      const first = await state();
      expect('a new game', first.form === first.crystal && first.impurity === first.dopant && first.dopant && !first.normal.length && first.hosted && first.cloud, first);
      let listed = await rows();
      let moves = await menu();
      if (!moves) return { pass: false, detail: 'the fight never offered a turn' };
      expect('every move is ultraquantum', !moves.normal.length && moves.quantum.length === moves.all.length, moves);
      await agree('all ultraquantum', listed, moves);

      stuck = await enter(['Continue']);
      if (stuck) return { pass: false, detail: stuck };
      // Each move is changed in one of the two places and read in the other.
      const shows = (what, { form, title, stage, takes }, quantum, thrown = true) =>
        expect(what, form === (quantum ? 'Ultraquantum' : 'Normal') && title === (quantum ? 'UQ' : 'normal') && stage === (quantum && thrown) && takes === false, { form, title, stage, takes });
      const { cloud } = first;
      shows('Noether changes an attack', await at('noether', 'thermalFluctuation', ['Normal']), false);
      shows('the Lab follows Noether', await at('lab', 'thermalFluctuation'), false);
      shows('the Lab changes an Ultimate', await at('lab', 'ultimateMeteor', ['Normal']), false);
      shows('Skłodowska-Curie follows the Lab', await at('sklodowskaCurie', 'ultimateMeteor'), false);
      shows('the Lab changes it back', await at('lab', 'ultimateMeteor', ['Ultraquantum']), true);
      shows('Skłodowska-Curie changes it again', await at('sklodowskaCurie', 'ultimateMeteor', ['Normal']), false);
      shows('Kondo changes a cloud', await at('kondo', cloud, ['Normal']), false, false);
      shows('the Lab changes the cloud back', await at('lab', cloud, ['Ultraquantum']), true, false);
      shows('Kondo follows the Lab', await at('kondo', cloud), true, false);
      const changed = await state();
      expect('the choice', changed.normal.join() === 'thermalFluctuation,ultimateMeteor', changed.normal);
      stuck = await enter(['Continue']);
      if (stuck) return { pass: false, detail: stuck };
      const again = await state();
      expect('after the load', same(again, changed) && same(again.tuning, first.tuning), { first, changed, again });
      // Outside Ultraposition Mode the meter is not always full, and the pane says what a
      // form takes. An impurity brings forms that nobody has bought, and they are changed
      // in the Lab.
      await page.evaluate(async () => {
        const { findMaterialByName } = await import('/src/data/materials.ts');
        const r = window.__game.registry;
        window.__kept = Object.fromEntries(['ultraquantum', 'playerForm', 'andersonDopant'].map((key) => [key, r.get(key)]));
        r.set('playerForm', findMaterialByName('Niobium'));
        r.set('andersonDopant', 'Iron');
        r.set('ultraquantum', { ...r.get('ultraquantum'), permanent: false, impurity: 'Iron', upgraded: ['tunnelStrike'], normal: [] });
      });
      const doped = await at('lab', 'magneticField');
      expect('the form of an impurity in the Lab', doped.form === 'Ultraquantum' && doped.takes && doped.stage, doped);
      const off = await at('lab', 'magneticField', ['Normal']);
      expect('the normal form of an impurity', off.form === 'Normal' && !off.takes && !off.stage, off);
      const none = await at('lab', 'higgsOscillation');
      expect('no switch without the form', none.form === '' && none.title === 'normal', none);
      await page.evaluate(() => {
        window.__game.scene.getScene('Hub').closeDialogue();
        for (const [key, value] of Object.entries(window.__kept)) window.__game.registry.set(key, value);
      });
      listed = await rows();
      moves = await menu();
      if (!moves) return { pass: false, detail: 'the second fight never offered a turn' };
      await agree('after the load', listed, moves);
      expect('one form in the fight', moves.normal.sort().join() === 'thermalFluctuation,ultimateMeteor' && !moves.quantum.some((id) => moves.normal.includes(id)) && moves.normal.length + moves.quantum.length === moves.all.length, moves);
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: `${first.crystal} began with ${moves.all.length} moves in one form each, and the choice was there after the load` };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // The fights of the ultraquantum road: a mirage that loses its life part
  // by part, with a question for each, on the road and in the last Lab, the boss
  // of World 10 with its whirl on every body, a golem that stands at no gate, and
  // the permanent state in a fight of the original road.
  async function testRoadFights() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      await page.evaluate(async () => {
        localStorage.clear();
        const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
        const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
        const { registry } = window.__game;
        for (const [key, value] of Object.entries(finishedOriginal())) registry.set(key, value);
        registry.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
        // The page has read the save of whatever test ran before, and the panels between the
        // stages of the last golem are story screens.
        registry.set('storyScreensEnabled', true);
      });
      const problems = [];
      const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);
      const fight = async (world, data, progress = {}) => {
        await page.evaluate(
          async ({ world, data, progress }) => {
            const { newProgress } = await import('/src/data/edition.ts');
            const { ALL_TIPS } = await import('/src/ultraquantum/tips.ts');
            const { getWildPool, getRival } = await import('/src/data/materials.ts');
            const { registry } = window.__game;
            registry.set('ultraquantum', { ...newProgress(), tips: ALL_TIPS, walking: true, meter: 50, ...progress });
            registry.set('rivalDefeated', {});
            registry.set('defeatedMaterials', []);
            registry.set('playerHp', undefined);
            const manager = window.__game.scene;
            manager.getScenes(true).forEach((s) => manager.stop(s.scene.key));
            manager.start('Battle', { wild: data.isRival ? getRival(world, 'semiconductor') : getWildPool(world)[0], world, ...data });
          },
          { world, data, progress }
        );
        return (await waitScene('Battle')) && (await waitTurnFree(TURN_FREE_BUDGET_MS)) === 'free';
      };
      const read = () =>
        page.evaluate(() => {
          const s = window.__game.scene.getScene('Battle');
          const uq = s['uq'];
          return {
            foe: s['opponentHp'], life: s['opponentMaxHp'], hp: s['playerHp'], max: s['playerMaxHp'], crystal: s['wild'].name, type: s['wild'].type, over: s.battleOver, stage: s['finaleStage'],
            state: uq?.inState, level: uq?.level, whirl: !!uq?.enemyWhirl?.parts[0].scene, on: uq?.enemyWhirl?.parts[0].parentContainer === s['opponentCrystal'],
            passed: window.__game.registry.get('ultraquantum').passed, fallen: window.__game.registry.get('ultraquantum').fallen, gate: window.__game.registry.get('rivalDefeated'),
          };
        });
      // A blow far over what is left, from a player that nothing can hurt.
      const strike = () =>
        page.evaluate(() => {
          const s = window.__game.scene.getScene('Battle');
          s['enemyStats'] = { ...s['enemyStats'], quantumness: 1 };
          s['playerStats'] = { ...s['playerStats'], quantumness: 100, correlation: 100 };
          s['playerHp'] = s['playerMaxHp'];
          s['attackMultiplier'] = 9999;
          s['playerAttack']('higgsOscillation');
        });
      // The question is an ordering one of the guardian's own world, and its panel is
      // closed after the order has been read.
      const answer = async (right) => {
        const find = async (right) => {
          const { ORDERING_QUESTIONS } = await import('/src/ultraquantum/orderingQuestions.ts');
          const { stripMath } = await import('/src/ui/mathtext.ts');
          const walk = (list) => list.flatMap((o) => [...(o.input && typeof o.text === 'string' ? [o.text] : []), ...(o.list ? walk(o.list) : [])]);
          const s = window.__game.scene.getScene('Battle');
          const shown = walk(s.children.list);
          const asked = ORDERING_QUESTIONS.filter((q) => q.world === s['uq'].foe.world).map((q) => q.order.map(stripMath)).find((o) => o.every((t) => shown.includes(t)));
          return asked && (right ? asked : [asked[1], asked[0], asked[2]]);
        };
        let order = null;
        for (let i = 0; i < 120 && !order; i++) {
          order = await page.evaluate(find, right);
          if (!order) await sleep(250);
        }
        if (!order) return false;
        for (const text of order) if (!(await clickText([text])).clicked) return false;
        await settle(2);
        return (await clickText(['Go on'])).clicked;
      };
      // One part of a guardian: the blow, the question, and what stands after it.
      const part = async (right) => {
        await strike();
        if (!(await answer(right))) return null;
        await settle(6);
        const now = await read();
        return now;
      };

      // On the road: three parts, a right answer takes one and a wrong one gives it
      // back, and Dresselhaus is another crystal in each.
      if (!(await fight(3, { ultraquantum: true, guardian: 'road' }))) return { pass: false, detail: 'the fight with a mirage never offered a turn' };
      const first = await read();
      const each = first.life / 3;
      let now = await part(true);
      if (!now) return { pass: false, detail: 'a part of a mirage that is empty brings no ordering question of its world' };
      expect('a right answer', now.foe === 2 * each && now.type !== first.type && !now.whirl, now);
      // Without its parts the fight below has no turns to wait for.
      if (problems.length) return { pass: false, detail: problems.join(' | ') };
      await waitTurnFree(TURN_FREE_BUDGET_MS);
      now = await part(false);
      expect('a wrong answer on the road', now?.foe === 2 * each, now);
      for (let i = 0; i < 2; i++) {
        await waitTurnFree(TURN_FREE_BUDGET_MS);
        now = await part(true);
      }
      await until(() => window.__game.scene.getScene('Battle').battleOver, null, 60000);
      now = await read();
      expect('the end of a guardian of the road', now.over && now.passed.join() === '3' && !now.fallen.length && !Object.keys(now.gate).length, now);

      // How often the opponent acts until the next turn of the player, when each side
      // has one swing in a round and the player goes first.
      const swingsAfter = async (right) => {
        await waitTurnFree(TURN_FREE_BUDGET_MS);
        await page.evaluate(() => {
          const s = window.__game.scene.getScene('Battle');
          s['playerStats'] = { ...s['playerStats'], velocity: 50 };
          s['enemyStats'] = { ...s['enemyStats'], velocity: 50 };
          [s['roundSlots'], s['roundSlot']] = [[], 0];
          const { foe } = s['uq'];
          window.__swings = 0;
          delete foe.action;
          const { action } = foe;
          foe.action = () => (window.__swings++, action.call(foe));
        });
        const now = await part(right);
        await waitTurnFree(TURN_FREE_BUDGET_MS);
        return now && { ...now, swings: await page.evaluate(() => window.__swings) };
      };

      // In the last Lab: five parts, in the state. A right answer costs the mirage its next
      // swing and no more, and a mistake gives back two parts, or one when no other is gone.
      if (!(await fight(1, { ultraquantum: true, guardian: 'lab' }))) return { pass: false, detail: 'the fight in the last Lab never offered a turn' };
      const whole = await read();
      now = await swingsAfter(false);
      expect('a wrong answer at the first part in the last Lab', now?.foe === whole.life && now.swings === 1, now);
      for (const left of [4, 3]) {
        now = await swingsAfter(true);
        expect('a right answer in the last Lab', now?.foe === (left / 5) * whole.life && now.whirl, now);
        expect('the swing after a right answer', now?.swings === 0, now);
      }
      now = await swingsAfter(false);
      expect('a wrong answer in the last Lab', now?.foe === (4 / 5) * whole.life && now.swings === 1, now);

      // The cloud that Kondo's mirage raises in the middle of a round is not counted down in
      // that round, also when its own swings come after the answer.
      if (!(await fight(8, { ultraquantum: true, guardian: 'road' }))) return { pass: false, detail: "the fight with Kondo's mirage never offered a turn" };
      await page.evaluate(() => {
        // One swing for each, and the player first.
        const s = window.__game.scene.getScene('Battle');
        s['playerStats'].velocity = s['enemyStats'].velocity;
        [s['roundSlots'], s['playerLastSlot'], s['enemyLastSlot']] = [[true, false], 0, 1];
      });
      now = await part(true);
      await waitTurnFree(TURN_FREE_BUDGET_MS);
      const cloud = await page.evaluate(async () => ({ left: window.__game.scene.getScene('Battle')['opponentStatus']?.turnsLeft, whole: (await import('/src/data/balance.ts')).STATUS_DURATION }));
      expect('the cloud raised in the middle of a round', now && cloud.left === cloud.whole, cloud);
      // It meets as many attacks of the player as it has rounds, whoever swings first.
      for (const first of ['mirage', 'player']) {
        await page.evaluate((first) => {
          const s = window.__game.scene.getScene('Battle');
          for (const [side, faster] of [['enemyStats', first === 'mirage'], ['playerStats', first === 'player']]) s[side] = { ...s[side], velocity: faster ? 60 : 50 };
          s['enemyStats'].quantumness = 1;
          s['attackMultiplier'] = 0;
          s['uq'].foe.host.raiseCloud('spin', false);
          window.__met = [];
          const hit = Object.getPrototypeOf(s).resolveHit;
          s['resolveHit'] = function (isPlayer, ...rest) {
            window.__met.push([isPlayer, !!this['opponentStatus']]);
            return hit.call(this, isPlayer, ...rest);
          };
        }, first);
        for (let round = 0; round < 5; round++) {
          await page.evaluate(() => {
            const s = window.__game.scene.getScene('Battle');
            s['playerHp'] = s['playerMaxHp'];
            s['playerAttack']('higgsOscillation');
          });
          if (!(await waitTurnFree(TURN_FREE_BUDGET_MS))) break;
        }
        const met = await page.evaluate(() => (delete window.__game.scene.getScene('Battle')['resolveHit'], window.__met));
        const mine = met.filter(([isPlayer]) => isPlayer).map(([, cloud]) => cloud);
        expect(`the attacks that the cloud meets with the ${first} first`, met[0]?.[0] === (first === 'player') && mine.length === 5 && mine.filter(Boolean).length === cloud.whole && mine.lastIndexOf(true) === cloud.whole - 1, met);
      }

      // What is mended is said in whole points, also after the state has left a fraction.
      const mended = await page.evaluate(() => {
        const s = window.__game.scene.getScene('Battle');
        s['playerHp'] = s['playerMaxHp'] - 1.75;
        const said = s['restore'](true);
        return { said, full: s['playerHp'] === s['playerMaxHp'] };
      });
      expect('the points that are mended', mended.full && /\d/.test(mended.said) && !/\d\.\d/.test(mended.said), mended);

      // The golem behind a portal takes as much as it pays.
      const stakes = [];
      for (const won of [true, false]) {
        if (!(await fight(1, { ultraquantum: true, isRival: true, portal: 'Twisted Bilayer MoTe₂' }))) return { pass: false, detail: 'the golem behind a portal never offered a turn' };
        stakes.push(await page.evaluate((won) => { const s = window.__game.scene.getScene('Battle'); return s['uq'].finish(won, s['wild']).stake; }, won));
      }
      expect('the stake behind a portal', stakes[0] > 0 && stakes[0] === stakes[1], stakes);

      // The boss of World 10 answers a Fibonacci hybrid too, and the aura of such a hybrid
      // brings what it says on a meter that cannot pay the round.
      if (!(await fight(10, { ultraquantum: true, isRival: true }))) return { pass: false, detail: 'the golem of World 10 never offered a turn' };
      const answered = await page.evaluate(async () => {
        const { EDITION_CRYSTALS } = await import('/src/data/materials.ts');
        const s = window.__game.scene.getScene('Battle');
        await new Promise((done) => s['transmuteAdapted']('fibonacci', done));
        const as = s['adaptedAs'];
        const uq = s['uq'];
        window.__game.registry.set('playerForm', EDITION_CRYSTALS.find((m) => m.type === 'fibonacciPhase'));
        uq.level = uq.size;
        uq['enter']();
        uq.level = 0.02 * uq.size;
        uq.betweenSlots(true);
        const share = uq.level / uq.size;
        window.__game.registry.set('playerForm', null);
        return { as, hosts: s['opponentHosts']('fibonacci'), share, state: uq.inState };
      });
      expect('the boss after a Fibonacci attack', answered.hosts, answered);
      expect('the aura on a meter that is nearly empty', answered.state && Math.abs(answered.share - 1 / 3) < 0.01, answered);

      // The boss of World 10 keeps its whirl on every body, and the last body opens
      // the gate.
      if (!(await fight(10, { ultraquantum: true, isRival: true }))) return { pass: false, detail: 'the last golem never offered a turn' };
      for (const [stage, button] of [[2, 'Show it'], [3, 'Ask it']]) {
        await page.evaluate(() => (window.__game.scene.getScene('Battle')['uq'].askedThisRound = true));
        await strike();
        const on = await clickText([button], { wait: 60000 });
        if (!on.clicked) {
          const stood = await page.evaluate(() => {
            const s = window.__game.scene.getScene('Battle');
            return { foe: s['opponentHp'], of: s['opponentMaxHp'], hp: s['playerHp'], stage: s['finaleStage'], slot: s['roundSlot'], slots: s['roundSlots'], locked: s['turnLock'], log: s['logText']?.text };
          });
          return { pass: false, detail: `no "${button}" after the blow, ${JSON.stringify(stood)}, ${why(on)}` };
        }
        await until((stage) => window.__game.scene.getScene('Battle')['finaleStage'] === stage, stage, 30000);
        await waitTurnFree(TURN_FREE_BUDGET_MS);
        now = await read();
        expect(`stage ${stage} of the last golem`, now.whirl && now.on && now.foe > 100, now);
        const mayAsk = await page.evaluate(() => window.__game.scene.getScene('Battle')['uq'].mayAsk());
        expect(`the question of stage ${stage}`, mayAsk, mayAsk);
      }
      await strike();
      await until(() => window.__game.scene.getScene('Battle').battleOver, null, 60000);
      expect('the gate of World 10', (await read()).gate[10] === true, await read());

      // A golem that stands at no gate has one body, and opens nothing.
      if (!(await fight(10, { ultraquantum: true, isRival: true }))) return { pass: false, detail: 'a golem never offered a turn' };
      now = await page.evaluate(() => {
        const s = window.__game.scene.getScene('Battle');
        s['uq'].atGate = false;
        s['endBattle'](true);
        return window.__game.registry.get('rivalDefeated');
      });
      expect('a golem at no gate', !Object.keys(now).length, now);

      // The permanent state on the original road: begun and full, and it stays so.
      // The enemy, the stake and the list of the beaten are the original ones.
      if (!(await fight(2, {}, { walking: false, permanent: true, meter: 12, upgraded: ['tunnelStrike', 'higgsOscillation'] }))) return { pass: false, detail: 'a fight in the permanent state never offered a turn' };
      now = await read();
      const strong = await page.evaluate(() => { const s = window.__game.scene.getScene('Battle'); return s['uq'].attacks(s['currentMoveIds']).length; });
      const stale = await staleMenu();
      expect('the move menu in the permanent state', strong && !stale, { strong, stale });
      expect('the permanent state', now.state && now.level === 100 && now.max === 4 * 25 && !now.whirl && now.life < 25 * 3 * 1.2, now);
      const purse = await page.evaluate(() => {
        const s = window.__game.scene.getScene('Battle');
        s['uq'].pay('higgsOscillation');
        s['uq'].betweenSlots(true);
        const { level, inState } = s['uq'];
        const before = window.__game.registry.get('qumatessence');
        s['endBattle'](true);
        const { registry } = window.__game;
        return { level, inState, won: registry.get('qumatessence') - before, beaten: registry.get('defeatedMaterials').length, meter: registry.get('ultraquantum').meter, crystals: registry.get('ultraquantum').crystals.length };
      });
      const stake = await page.evaluate(async () => (await import('/src/data/balance.ts')).battleStakeForWorld(2, 3));
      expect('what it costs and pays', purse.level === 100 && purse.inState && purse.won === stake && purse.beaten === 1 && purse.meter === 12 && !purse.crystals, { ...purse, stake });
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'parts, questions, three stages and the permanent state hold' };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // A finger on the middle of a button; false where there is none.
  const tap = async (text) => {
    await game.pressable(page);
    await settle(2);
    const there = await game.buttons(page);
    // The name in full first: the start of one option can be the whole of another.
    const target = there.find((b) => b.text === text) ?? there.find((b) => b.text.startsWith(text));
    if (!target) return false;
    const c = await page.evaluate(() => {
      const r = window.__game.canvas.getBoundingClientRect();
      return { x: r.left, y: r.top, k: r.width / window.__game.scale.gameSize.width };
    });
    await page.touchscreen.tap(c.x + target.x * c.k, c.y + target.y * c.k);
    return true;
  };

  // The ultraquantum road: it opens after the last epoch, both roads keep their
  // own progress, the mirage holds the row it stands on until it is beaten,
  // the golem opens the pass, and after the third quantum epoch the last Lab opens.
  // The large button of the Lab leads back to where the player stood, on both roads and also
  // after the third epoch. The line under the title of the Lab speaks of the mountain in the third
  // epoch alone, where it stands, and else of Bloch.
  async function testDoorOfTheLab() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      await page.evaluate(() => localStorage.clear());
      await begin('run');
      if (!(await waitScene('Hub'))) return { pass: false, detail: 'the Lab never opened' };
      const problems = [];
      const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);
      // The Lab of a run, with its door and the line under its title.
      const lab = async (fields = {}, back = null) => {
        await page.evaluate(
          async ({ fields, back }) => {
            const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
            const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
            const r = window.__game.registry;
            for (const [key, value] of Object.entries({ ...finishedOriginal(), tutorialTipsSeen: Object.keys(TUTORIAL_TIPS), ...fields })) r.set(key, value);
            r.set('ultraquantum', { ...r.get('ultraquantum'), told: [] });
            r.remove('mapState');
            r.remove('clearedEpoch');
            if (back) (await import('/src/data/epochs.ts')).switchEpoch(r, back);
          },
          { fields, back }
        );
        await jumpToScene('Hub', {});
        await waitScene('Hub');
        await settle(4);
        return door();
      };
      const door = () =>
        page.evaluate(() => {
          const walk = (list) => list.flatMap((o) => [...(typeof o.text === 'string' && o.visible ? [o.text.replace(/\s+/g, ' ')] : []), ...(o.list ? walk(o.list) : [])]);
          const texts = walk(window.__game.scene.getScene('Hub').children.list);
          return { button: texts.find((t) => /^(Enter|Back to) The /.test(t)), line: texts.find((t) => /^(Behind the map of the worlds|Bloch has found)/.test(t)) };
        });
      const where = () =>
        page.evaluate(() => {
          const s = window.__game.scene.getScene('Overworld');
          return { world: s.world, quantum: !!s.quantum, walking: window.__game.registry.get('ultraquantum').walking, tile: { ...s.playerTile } };
        });
      const toTheLab = async () => {
        await page.evaluate(() => {
          const s = window.__game.scene.getScene('Overworld');
          s.closeDialogue();
          s.returnToHub();
        });
        await waitScene('Hub');
        await settle(4);
        return door();
      };

      // After the third epoch too the door leads back to where the player stood. The key of the
      // door and the button do the same, and each is tried once.
      let now = await lab();
      expect('the door after the third epoch', now.button === 'Enter The Devouring Mirror' && /mountain/.test(now.line), now);
      for (const [what, ...state] of [['back in the first epoch', {}, 1], ['in Superposition Mode', { superpositionMode: true, epoch: 1, epochUnlocked: 1, epochProgress: {} }]]) {
        now = await lab(...state);
        expect(`the line of the Lab ${what}`, /^Enter The/.test(now.button) && /^Bloch has found/.test(now.line), now);
      }
      await lab({ superpositionMode: false });
      for (const key of [true, false]) {
        if (!key) await lab();
        if (key) {
          await sleep(500);
          await page.keyboard.press('Enter');
        } else {
          const pressed = await clickText(['Enter The Devouring Mirror']);
          if (!pressed.clicked) return { pass: false, detail: [...problems, why(pressed)].join(' | ') };
        }
        if (!(await waitScene('Overworld'))) return { pass: false, detail: `the door never led out by its ${key ? 'key' : 'button'}` };
        const out = await where();
        expect(`behind the door by its ${key ? 'key' : 'button'}`, out.world === 10 && !out.quantum && !out.walking, out);
      }
      if (problems.length) return { pass: false, detail: problems.join(' | ') };
      await resolveOverworldDialogue(15);
      await page.evaluate(() => window.__game.scene.getScene('Overworld').showFinalePanel());
      now = await toTheLab();
      expect('the door once the ending is read', now.button === 'Back to The Devouring Mirror', now);

      // On the second road it is the same.
      await page.evaluate(async () => (await import('/src/ultraquantum/lab.ts')).enterUltraworlds(window.__game.scene.getScene('Hub')));
      if (!(await waitOverworldActive(1))) return { pass: false, detail: 'the second road never opened' };
      await resolveOverworldDialogue(15);
      const stood = await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        s.playerTile = { x: s.startTile.x, y: s.startTile.y - 3 };
        return { ...s.playerTile };
      });
      now = await toTheLab();
      expect('the door on the second road', now.button === 'Back to The Broken Fields' && !now.line, now);
      await clickText(['Back to The Broken Fields']);
      await waitOverworldActive(1);
      let out = await where();
      expect('behind the door on the second road', out.quantum && out.walking && out.tile.x === stood.x && out.tile.y === stood.y, { stood, ...out });

      // Bloch leads to the first road again, and the door follows.
      await toTheLab();
      await page.evaluate(async () => {
        const { showBlochHub } = await import('/src/scenes/panels/bloch.ts');
        showBlochHub(window.__game.scene.getScene('Hub'));
      });
      await settle(3);
      for (const label of ['Worlds', 'Travel to The Mean Fields']) {
        const trip = await clickText([label]);
        if (!trip.clicked) return { pass: false, detail: [...problems, why(trip)].join(' | ') };
        await settle(3);
      }
      if (!(await waitOverworldActive(1))) return { pass: false, detail: 'Bloch never led to World 1' };
      await resolveOverworldDialogue(15);
      out = await where();
      expect('with Bloch on the first road', !out.quantum && !out.walking, out);
      now = await toTheLab();
      expect('the door after that trip', now.button === 'Back to The Mean Fields', now);
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'the door leads back to where the player stood, on both roads' };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // Opens a version of the game on a page of its own, and gives what its tests ask for: World
  // 10 after its golem has fallen, in an epoch of the original road, and the page over its map.
  async function onOriginalRoad(ultraquantum, run) {
    const desk = page;
    await wirePage();
    try {
      await page.goto(ultraquantum ? `${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum` : GAME_URL);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      const problems = [];
      const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);
      const enter = async (epoch, { world = 10, fields = {}, progress = {} } = {}) => {
        await page.evaluate(
          async ({ epoch, world, fields, progress, ultraquantum }) => {
            const { defaultSave } = await import('/src/data/save.ts');
            const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
            const all = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
            const { registry } = window.__game;
            const save = { ...defaultSave(false), epoch, epochUnlocked: 3, tutorialTipsSeen: Object.keys(TUTORIAL_TIPS), worldLoreSeen: all, storyBeatsSeen: all, visitedWorlds: all, rivalDefeated: { [world]: true }, ...fields };
            for (const [key, value] of Object.entries(save)) registry.set(key, value);
            registry.remove('mapState');
            if (!ultraquantum) return registry.remove('ultraquantum');
            const { newProgress } = await import('/src/data/edition.ts');
            registry.set('ultraquantum', { ...newProgress(), tips: (await import('/src/ultraquantum/tips.ts')).ALL_TIPS, ...progress });
          },
          { epoch, world, fields, progress, ultraquantum }
        );
        await jumpToScene('Overworld', { world, regenerate: true });
        if (!(await waitOverworldActive(world))) throw new Error(`World ${world} never opened`);
        await resolveOverworldDialogue(15);
        await readRisen();
      };
      // All that the panel over the map reads, and which of its buttons is the large one.
      const openMap = async () => {
        const { prompt } = await walkToMap();
        const seen = await page.evaluate(() => {
          const s = window.__game.scene.getScene('Overworld');
          return { ...risenSeen(s), road: s['walkable'][2].some(Boolean) };
        });
        await page.evaluate(async () => (await import('/src/scenes/panels/overlook.ts')).showOverlookPanel(window.__game.scene.getScene('Overworld')));
        await settle(3);
        await game.pressable(page);
        const read = await page.evaluate(async () => {
          const { PLATE_PRIMARY } = await import('/src/ui/theme.ts');
          const all = (o) => (o.list ? o.list.flatMap(all) : o.text ? [o] : []);
          const texts = all(window.__game.scene.getScene('Overworld').dialogueContainer);
          return { text: texts.map((o) => o.text.replace(/\s+/g, ' ')).join(' / '), large: texts.filter((o) => o.style?.backgroundColor === PLATE_PRIMARY).map((o) => o.text).join() };
        });
        return { ...seen, map: !!prompt?.includes('study the map'), ...read };
      };
      return (await run({ expect, enter, openMap })) ?? (problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'as it should' });
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // World 10 with its golem in the pass, and the same land after it has fallen. The picture is
  // taken on the walk, without what stands on the road and without the map and its lights, at a
  // moment that is the same one in both. `behind` is how many rows of it are left to the pass.
  const landAtPass = (ultraquantum, roads) => () =>
    onOriginalRoad(ultraquantum, async ({ expect, enter }) => {
      const look = (behind) =>
        page.evaluate(async (behind) => {
          const s = window.__game.scene.getScene('Overworld');
          const { renderer, loop } = window.__game;
          const wait = () => new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
          s.scene.pause();
          const [x, y] = [s.end().x, behind === null ? s.startTile.y : s.goalTile.y + behind];
          Object.assign(s.camPos, { x, y });
          s.time.now = 60000;
          // The far country comes little by little.
          for (let i = 0; i < 150; i++) s['drawWorld']();
          const things = s.children.list.filter((o) => o.depth > 0 && o.visible);
          for (const o of things) o.setVisible(false);
          // The means of patches of the band where the far country and the sea lie.
          const take = async () => {
            const from = loop.frame;
            while (loop.frame < from + 2) await wait();
            const [w, h] = [renderer.width, renderer.height];
            const shot = await new Promise((done) => renderer.snapshotArea(0, Math.round(h * 0.16), w, Math.round(h * 0.3), done));
            const canvas = document.createElement('canvas');
            [canvas.width, canvas.height] = [107, 36];
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            ctx.drawImage(shot, 0, 0, 107, 36);
            return [...ctx.getImageData(0, 0, 107, 36).data];
          };
          const picture = await take();
          // How many of them change without a layer.
          const shareOf = async (layer) => {
            if (!layer?.visible) return 0;
            layer.setVisible(false);
            const without = await take();
            layer.setVisible(true);
            let n = 0;
            for (let i = 0; i < without.length; i += 4) if (Math.abs(without[i] - picture[i]) + Math.abs(without[i + 1] - picture[i + 1]) + Math.abs(without[i + 2] - picture[i + 2]) > 12) n++;
            return n;
          };
          const wet = await shareOf(s.sea?.water);
          const far = await shareOf(s['farGfx']);
          const { risen } = s;
          const body = risen && (risen.picture ?? risen.light);
          const { list } = s.children;
          const seen = { picture, wet, far, pathUnderBall: !risen || list.indexOf(risen.path) < list.indexOf(s['standingGfx']), state: s['endState'], map: !!s['worldsEnd'], beyond: s['walkable'][s.goalTile.y - 9]?.some(Boolean), risen: body ? (body.visible ? body.alpha : 0) : null };
          for (const o of things) o.setVisible(true);
          s.scene.resume();
          return seen;
        }, behind);
      const PLACES = [null, 32, 18];
      for (const [name, epoch, progress] of roads) {
        const fields = { rivalDefeated: { 9: true }, encounterDensity: 0, playerHp: 0 };
        await enter(epoch, { fields, progress });
        const standing = [];
        for (const at of PLACES) standing.push(await look(at));
        // The same land, as the fight leaves it.
        await page.evaluate(() => {
          window.__game.scene.getScene('Overworld')['saveMapState']();
          window.__game.registry.set('rivalDefeated', { 9: true, 10: true });
        });
        await jumpToScene('Overworld', { world: 10 });
        if (!(await waitOverworldActive(10))) throw new Error('World 10 never opened again');
        await settle(4);
        const fallen = [];
        for (const at of PLACES) fallen.push(await look(at));
        const brief = (list) => list.map(({ picture, ...of }) => of);
        expect(`${name}: the golem holds the way`, standing.every((s) => s.state === 'shut' && !s.map && !s.beyond) && fallen.every((s) => s.state !== 'shut' && s.map && s.beyond), [brief(standing), brief(fallen)]);
        expect(`${name}: the sea is there from the first step`, standing.every((s, i) => s.wet > [12, 60, 150][i]), brief(standing));
        expect(`${name}: the land goes on behind its rows`, standing[0].far > 300 && standing[1].far > 300, brief(standing));
        const jumps = PLACES.map((_, k) => {
          const [a, b] = [standing[k].picture, fallen[k].picture];
          let most = 0;
          for (let i = 0; i < a.length; i += 4) most = Math.max(most, (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3);
          return Math.round(most * 10) / 10;
        });
        // The ball behind the golem lights the network of the last rows in the colour of the
        // player, and that light goes with it (dev_notes/WORLDS.md). It is up to 6.3 of 255 in
        // one patch here, and another land behind the pass is 40 or more.
        expect(`${name}: the land and the sky stay when the golem falls`, Math.max(...jumps) < 12, jumps);
        expect(`${name}: the path through the sea lies behind the ball`, standing.every((s) => s.pathUnderBall), brief(standing));
        if (ultraquantum) expect(`${name}: what rises from the sea comes out of the mist on the way`, standing[0].risen === 0 && standing[1].risen > 0 && standing[2].risen > standing[1].risen + 0.2 && standing[2].risen < 1, brief(standing));
      }
    });
  const testSeaBehindGolem = landAtPass(false, [['epoch 1', 1], ['epoch 3', 3]]);
  const testSeaOfBothRoads = landAtPass(true, [['the original road', 3], ['quantum epoch 1', 1, { walking: true, epoch: 1, unlocked: 1 }], ['quantum epoch 3', 1, { walking: true, epoch: 3, unlocked: 3 }]]);

  // The mountain behind the map on the original road, and the way through its portal.
  const testPortal = () =>
    onOriginalRoad(true, async ({ expect, enter, openMap }) => {
      const seen = [];
      for (const epoch of [1, 2, 3]) {
        await enter(epoch);
        seen.push(await openMap());
      }
      const [one, two, three] = seen;
      expect('the sea and the map in every epoch', seen.every((s) => s.sea && s.map && s.kind === 'mountain'), seen);
      expect('the first epoch has rocks in the sea', one.wide > 0 && one.path > 0 && !one.road, one);
      expect('the second has the mountain half risen', two.wide > one.wide && two.tall > 2 * one.tall && !two.road, two);
      expect('the third has all of it and the path', three.wide > two.wide && three.tall > 1.2 * two.tall && three.road, three);
      expect('the portal is not spoken of before', ![one, two].some((s) => /portal|Ultraworld/.test(s.text)), [one.text, two.text]);
      expect('the map of the third epoch shows the way', /portal/.test(three.text) && three.large === 'Go to the Ultraworlds', three);
      const arrived = async (how) => {
        const there = await until(() => window.__game.scene.isActive('Overworld') && window.__game.scene.getScene('Overworld').world === 1 && window.__game.scene.getScene('Overworld').quantum, null, 20000);
        await settle(4);
        const now = await page.evaluate(() => {
          const s = window.__game.scene.getScene('Overworld');
          return { world: s.world, walking: window.__game.registry.get('ultraquantum').walking, tile: { ...s.playerTile }, wakes: { ...s.startTile }, sea: !!s.sea };
        });
        expect(`${how} on the shore of the first Ultraworld`, there && now.walking && now.sea && now.tile.x === now.wakes.x && now.tile.y === now.wakes.y, now);
        return there;
      };
      await clickText(['Go to the Ultraworlds']);
      if (!(await arrived('by the map'))) return;
      await resolveOverworldDialogue(15);
      expect('the gift is told there', await page.evaluate(() => window.__game.registry.get('ultraquantum').told.includes('gift')), 'not told');

      // On foot, with a key held, past the end of the grid.
      await enter(3);
      await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        s.playerTile = { x: s.end().x, y: 5 };
        s.camPos = { ...s.playerTile };
      });
      await settle(4);
      await game.pressable(page);
      await watchForBall();
      await page.keyboard.down('ArrowUp');
      const gone = await until(() => window.__game.scene.getScene('Overworld')['camPos'].y < 0, null, 8000);
      await page.keyboard.up('ArrowUp');
      expect('the last of the path is walked', gone, 'never past the grid');
      await arrived('on foot');
      const ball = await ballWatched();
      expect('the ball of the golem stays away on the path', ball.near > 10 && ball.balls === 0, ball);
    });

  // Without the edition the country has its sea at both ends, and nothing stands in it.
  const testOpenSea = () =>
    onOriginalRoad(false, async ({ expect, enter, openMap }) => {
      for (const epoch of [1, 2, 3]) {
        await enter(epoch);
        const seen = await openMap();
        expect(`behind the map in epoch ${epoch}`, seen.sea && seen.map && seen.kind === null && !seen.road, seen);
        expect(`the map of epoch ${epoch}`, !/portal|mountain|ultra/i.test(seen.text), seen.text);
      }
      const fetched = await page.evaluate(() => performance.getEntriesByType('resource').filter((e) => e.name.includes('/ultraquantum/')).length);
      expect('files of the edition', fetched === 0, fetched);
    });

  // The shore at the beginning of World 1, in a run that was saved before by the game itself and
  // begins again from that save: a stored run holds no map, so the land is a new one.
  const testShore = () =>
    onOriginalRoad(false, async ({ expect, enter }) => {
      await enter(1, { world: 1 });
      const at = () =>
        page.evaluate(() => {
          const s = window.__game.scene.getScene('Overworld');
          return { tile: { ...s.playerTile }, wakes: { ...s.startTile }, sea: !!s.sea?.water.visible, gate: s['gateAtPlayer'](), prompt: s['gatePrompt'].visible ? s['gatePrompt'].text : null, rows: s['walkable'].length - s.startTile.y };
        });
      const stand = (rows, facesBack) =>
        page.evaluate(
          ({ rows, facesBack }) => {
            const s = window.__game.scene.getScene('Overworld');
            s.playerTile = { x: s.startTile.x, y: s.startTile.y + rows };
            s.camPos = { ...s.playerTile };
            s['facesBack'] = facesBack;
          },
          { rows, facesBack }
        );
      // The water of the left bay as it is on the picture.
      const water = () =>
        page.evaluate(async () => {
          const { renderer } = window.__game;
          const s = window.__game.scene.getScene('Overworld');
          s.camPos = { ...s.startTile };
          return new Promise((done) => renderer.snapshotPixel(Math.round(0.1 * renderer.width), Math.round(0.56 * renderer.height), (c) => done([c.r, c.g, c.b])));
        });
      const isWater = ([r, , b]) => b > 60 && b > 1.5 * r;
      const first = await at();
      const day = await water();
      expect('the bay has water in it', isWater(day), day);
      expect('one wakes up on the shore', first.sea && first.tile.y === first.wakes.y && first.rows > 4 && !first.prompt, first);
      await stand(0, true);
      await settle(3);
      expect('the way back is not where one wakes up', !(await at()).prompt, await at());
      await stand(2, true);
      await settle(3);
      expect('the way back is at the south end', (await at()).gate === 'backward' && !!(await at()).prompt, await at());
      await stand(2, false);
      await settle(3);
      expect('nobody is asked who looks at the way on', !(await at()).prompt, await at());

      // No wild and no cloud stands on the shore or in the narrow way out of it, and none comes
      // there later, in each size of the world.
      for (const worldSize of ['nano', 'meso', 'macro']) {
        await enter(1, { world: 1, fields: { worldSize } });
        const taken = await page.evaluate(() => {
          const s = window.__game.scene.getScene('Overworld');
          const open = s['walkable'];
          const wide = (y) => {
            let [a, b] = [s.startTile.x, s.startTile.x];
            while (open[y][a - 1]) a--;
            while (open[y][b + 1]) b++;
            return b - a + 1;
          };
          // The first tile of the road lies eight rows before the one where one wakes up.
          let from = s.startTile.y - 8;
          while (wide(from - 1) <= 3) from--;
          const there = [];
          for (let y = from; y < open.length; y++) for (let x = 0; x < open[y].length; x++) if (s['encounterTiles'][y][x] || s['tokenTiles'][y][x]) there.push(`${x},${y}`);
          s.playerTile = { ...s.goalTile };
          const later = s['respawnTiles']();
          return { from, rows: open.length, there, later: later.filter(({ y }) => y >= from).length, all: later.length };
        });
        expect(`the shore stays free at ${worldSize}`, !taken.there.length && !taken.later && taken.all > 50, taken);
      }
      await enter(1, { world: 1 });

      const stored = await page.evaluate(async () => {
        const { persistFromRegistry } = await import('/src/data/save.ts');
        persistFromRegistry(window.__game.registry);
        return Object.entries(localStorage).filter(([k]) => k.startsWith('qm-rpg-save')).map(([, v]) => ({ map: /mapState|walkable/.test(v), visited: JSON.parse(v).visitedWorlds.length }));
      });
      expect('the save holds the run and no map', stored.length > 0 && stored.every((v) => !v.map && v.visited === 10), stored);
      await page.reload();
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened again' };
      await settle(4);
      await page.evaluate(async (slot) => {
        const { loadSave } = await import('/src/data/save.ts');
        for (const [key, value] of Object.entries(loadSave(false))) window.__game.registry.set(key, value);
      }, STORY_SLOT);
      await jumpToScene('Hub', {});
      await waitScene('Hub');
      const resumes = await page.evaluate(() => window.__game.scene.getScene('Hub')['canResumeWorld'](1));
      await jumpToScene('Overworld', { world: 1, regenerate: !resumes });
      if (!(await waitOverworldActive(1))) return { pass: false, detail: 'World 1 never opened from the save' };
      const again = await at();
      expect('a stored run opens on the shore', !resumes && again.sea && again.tile.y === again.wakes.y && again.rows > 4, again);
    });

  // The land meets the sea at both ends of the country, seen from every second row, in the
  // middle of the road and at its edges (lib/coast-sweep.mjs). World 1 is looked at in each
  // size, since its width gives the lattice of the heights, and the sea behind World 10 in
  // each epoch.
  const testCoastWhole = (quantum) =>
    onOriginalRoad(quantum, async ({ expect, enter }) => {
      if (!(await page.evaluate(() => !!window.__game.renderer.gl))) return;
      const places = [...['nano', 'meso', 'macro'].map((worldSize) => [1, 1, worldSize]), [10, 1, 'nano'], [10, 2, 'meso'], [10, 3, 'meso'], [10, 3, 'macro']];
      for (const [world, epoch, worldSize] of places) {
        await page.evaluate(() => window.__game.loop.wake());
        await enter(epoch, { world, fields: { worldSize, encounterDensity: 0 } });
        if (quantum) {
          await page.evaluate(
            async ({ world, epoch }) => {
              const r = window.__game.registry;
              const all = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
              r.set('ultraquantum', { ...r.get('ultraquantum'), walking: true, opened: all, passed: all, epoch, unlocked: 3, portals: 'off', told: ['gift', 'lab', ...all.map((w) => `origin${w}`)] });
              r.set('storyScreensEnabled', false);
              r.remove('mapState');
            },
            { world, epoch }
          );
          await jumpToScene('Overworld', { world, regenerate: true });
          if (!(await waitOverworldActive(world))) throw new Error(`World ${world} never opened`);
          await resolveOverworldDialogue(15);
        }
        const got = await page.evaluate(coastSweep, { step: 2 });
        const where = `world ${world}, epoch ${epoch}, ${worldSize}`;
        expect(`${where}: the sea is looked at`, got.withSea >= 10, got);
        expect(`${where}: the sky shows between the sea and the land`, got.open.open <= 20, got.open);
        expect(`${where}: the sea shows through the land`, got.through.through <= 20, got.through);
      }
    });

  async function testQuantumRoad() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      await page.evaluate(() => localStorage.clear());
      await begin('run');
      if (!(await waitScene('Hub'))) return { pass: false, detail: 'the Lab never opened' };
      await settle(4);
      const problems = [];
      const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);
      const state = () =>
        page.evaluate(async () => {
          const { loadSave } = await import('/src/data/save.ts');
          const { allRivalsFallen } = await import('/src/data/epochs.ts');
          const r = window.__game.registry;
          const { rivalDefeated, visitedWorlds, ultraquantum } = loadSave(false);
          return { gates: Object.keys(rivalDefeated).length, visited: visitedWorlds.length, original: allRivalsFallen(r, 3), map: r.get('mapState')?.world, ...ultraquantum, away: Object.keys(ultraquantum.away.rivalDefeated).length };
        });
      const road = (fn, ...args) =>
        page.evaluate(async (fn, args) => (await import('/src/data/edition.ts')).edition()[fn](window.__game.registry, ...args), fn, args);
      let now = await state();
      expect('the first road', now.gates === 10 && !now.walking, now);
      await road('changeRoad');
      now = await state();
      expect('the ultraquantum road begins new', now.walking && now.gates === 0 && now.visited === 0 && now.away === 10, now);
      expect('the first road is still finished', now.original, now);

      // Each fight is won the way BattleScene ends one.
      const enter = async (world) => {
        await jumpToScene('Overworld', { world, regenerate: true });
        await settle(3);
        await page.evaluate(() => {
          const s = window.__game.scene.getScene('Overworld');
          s.closeDialogue();
          s.playerTile = { x: s.midTile.x, y: s.midTile.y };
          s.camPos = { ...s.playerTile };
        });
      };
      const win = async (data) => {
        await jumpToScene('Battle', data);
        await settle(6);
        await page.evaluate(() => window.__game.scene.getScene('Battle').endBattle(true));
      };
      const transformed = () =>
        page.evaluate(async () => {
          const { guardianForm, guardianOf } = await import('/src/ultraquantum/aiGuardian.ts');
          const form = guardianForm(window.__game.scene.getScene('Overworld'), guardianOf(1).avatar, 1);
          form?.destroy(true);
          return !!form;
        });
      const onward = () => page.evaluate(() => window.__game.scene.getScene('Overworld').canStep(0, -1));
      await enter(1);
      expect('the mirage holds the road', !(await onward()), await onward());
      // It holds the way of one who comes from the south. Who came back over the pass
      // stands behind it, and is free to go north again.
      const behind = await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        const { x, y } = s.midTile;
        const rows = s.walkable.map((_, row) => row).filter((row) => row > s.goalTile.y + 1 && row < y && s.walkable[row][x] && s.walkable[row - 1][x]);
        const before = { ...s.playerTile };
        const free = rows.filter((row) => {
          s.playerTile = { x, y: row };
          return s.canStep(0, -1);
        });
        s.playerTile = before;
        return { rows: rows.length, free: free.length };
      });
      expect('who stands behind the mirage goes north', behind.rows > 0 && behind.free === behind.rows, behind);
      // It asks on a step onto its row, "Not yet" lets go of the player, and it asks
      // again when they come back.
      const walk = async (dx, dy) => {
        await page.evaluate((dx, dy) => window.__game.scene.getScene('Overworld').tryMove(dx, dy), dx, dy);
        await page.waitForFunction(() => !window.__game.scene.getScene('Overworld').moving, { timeout: 10000 });
        await settle(4);
        return page.evaluate(() => {
          const s = window.__game.scene.getScene('Overworld');
          return { asked: s.dialogueActive, row: s.playerTile.y - s.midTile.y };
        });
      };
      const notYet = async () => {
        const pressed = await tap('Not yet');
        await settle(6);
        return pressed && !(await page.evaluate(() => window.__game.scene.getScene('Overworld').dialogueActive));
      };
      await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        s.closeDialogue();
        // No wild and no token on the tiles of this walk.
        s.maybeTriggerEncounter = s.maybeCollectToken = () => {};
      });
      await settle(4);
      if (await page.evaluate(() => window.__game.scene.getScene('Overworld').dialogueActive)) await notYet();
      const away = await walk(0, 1);
      expect('the player walks away from the guardian', !away.asked && away.row === 1, away);
      const came = await walk(0, -1);
      expect('the guardian asks on its row', came.asked && came.row === 0, came);
      expect('Not yet lets go of the player', await notYet(), 'the panel stands again');
      const left = await walk(0, 1);
      expect('the player leaves after Not yet', !left.asked && left.row === 1, left);
      const back = await walk(0, -1);
      expect('it asks again', back.asked && back.row === 0, back);
      await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        delete s.maybeTriggerEncounter;
        delete s.maybeCollectToken;
        s.closeDialogue();
      });
      expect('the real guardian is as before', !(await transformed()), 'it has its ultraquantum form');
      const wild = await page.evaluate(async () => (await import('/src/data/materials.ts')).getWildPool(1)[0]);
      await win({ world: 1, wild, ultraquantum: true, guardian: 'road' });
      await enter(1);
      now = await state();
      expect('it is beaten', (await onward()) && now.passed.join() === '1' && now.opened.join() === '1' && now.gates === 0, now);
      expect('the real guardian has its ultraquantum form', await transformed(), 'it has not');
      const rival = await page.evaluate(async () => (await import('/src/data/materials.ts')).getRival(1));
      await win({ world: 1, wild: rival, ultraquantum: true, isRival: true });
      now = await state();
      expect('the golem opens the pass', now.gates === 1 && now.passed.join() === '1', now);

      // The three quantum epochs.
      for (const epoch of [1, 2, 3]) {
        await page.evaluate(() => window.__game.registry.set('rivalDefeated', Object.fromEntries([...Array(10)].map((_, i) => [i + 1, true]))));
        const [lab, next] = [await road('lastLabIsOpen'), await road('beginNextQuantumEpoch')];
        now = await state();
        const right = epoch < 3 ? next && !lab && now.epoch === epoch + 1 && now.gates === 0 && now.passed.length === 0 : !next && lab && now.epoch === 3;
        expect(`the end of quantum epoch ${epoch}`, right && now.opened.join() === '1', { lab, next, ...now });
      }
      // At its end the map leads to the next epoch, and on its second page it stands a golem of
      // this quantum epoch up again, and of no other road. It leads on all the same.
      const walked = (epoch, more = {}) =>
        page.evaluate(
          async ({ epoch, more }) => {
            const r = window.__game.registry;
            (await import('/src/ultraquantum/road.ts')).chooseQuantumEpoch(r, epoch);
            r.set('ultraquantum', { ...r.get('ultraquantum'), passed: [1, 10], ...more });
          },
          { epoch, more }
        );
      await walked(1);
      await enter(10);
      await resolveOverworldDialogue(15);
      const large = () =>
        page.evaluate(async () => {
          const { PLATE_PRIMARY } = await import('/src/ui/theme.ts');
          return (window.__game.scene.getScene('Overworld').dialogueContainer?.list ?? []).filter((o) => o.style?.backgroundColor === PLATE_PRIMARY).map((o) => o.text).join();
        });
      const openMap = async () => {
        const at = await walkToMap();
        await pressAtPass();
        await game.pressable(page);
        return at;
      };
      // The button that begins the next quantum epoch comes up under the press that opens the
      // map, and the second press of a double click begins nothing.
      const at = await walkToMap();
      await game.pressable(page);
      const twice = await page.evaluate(async () => {
        const { inPressGrace } = await import('/src/ui/pressGrace.ts');
        const s = window.__game.scene.getScene('Overworld');
        if (inPressGrace()) return 'the prompt at the map does not take a press yet';
        s.confirmGate();
        const menu = s.dialogueContainer;
        const all = (list) => list.flatMap((o) => [o, ...all(o.list ?? [])]);
        const next = all(menu?.list ?? []).find((o) => o.input?.enabled && o.text === 'Go to quantum epoch 2');
        if (!next) return 'the map did not offer the next quantum epoch';
        next.emit('pointerdown', s.input.activePointer);
        return s.dialogueContainer === menu && menu.active ? null : 'the second press of a double click on the map began the next quantum epoch';
      });
      expect('a double click on the map', !twice, twice);
      await game.pressable(page);
      expect('the map opens on the quantum epoch', at.prompt?.includes('study the map') && (await large()) === 'Go to quantum epoch 2', { at, large: await large() });
      const steps = [];
      for (const label of ['Set a rival up again', 'The Broken Fields', 'Reset this rival', 'Step back']) {
        steps.push((await clickText([label])).clicked);
        await settle();
      }
      now = await state();
      expect('a golem of the quantum epoch stands again', steps.every(Boolean) && now.gates === 9 && now.away === 10 && now.original && (await road('lastLabIsOpen')), { steps, ...now });
      const on = (await clickText(['Go to quantum epoch 2'])).clicked;
      await until(() => window.__game.registry.get('ultraquantum').epoch === 2, null, 8000);
      for (let i = 0; i < 4 && (await state()).epoch !== 2; i++) await clickText(['Onward', 'Next ▶']);
      now = await state();
      expect('the way on from the map', on && now.epoch === 2 && !now.epochs[1].rivalDefeated[1] && now.epochs[1].rivalDefeated[2], { on, ...now });

      // In the third the road out of the place is walked to the Ultralab, whose door leads back
      // onto it, and to the pass once the golem stands there again.
      await until(() => window.__game.scene.isActive('Overworld') && window.__game.scene.getScene('Overworld').world === 1, null, 15000);
      await walked(3, { told: ['gift', 'lab'] });
      const where = () =>
        page.evaluate(() => {
          const s = window.__game.scene.getScene('Overworld');
          return { lab: !!s.lab, tile: s.playerTile, goal: s.goalTile, open: !!s.worldsEnd, asked: s.dialogueActive };
        });
      const stands = (lab) =>
        until((lab) => {
          const s = window.__game.scene.getScene('Overworld');
          return window.__game.scene.isActive('Overworld') && !!s.lab === lab && !s.leaving && !!s.gatePrompt?.active;
        }, lab, 15000);
      const outOfLab = async () => {
        await page.evaluate(() => {
          const s = window.__game.scene.getScene('Overworld');
          s.closeDialogue();
          s.playerTile = { ...s.startTile };
          s.facesBack = true;
          s.confirmGate();
        });
        await stands(false);
        await settle(4);
        return where();
      };
      await enter(10);
      await settle(4);
      await openMap();
      await settle();
      const last = await page.evaluate(() => {
        const texts = (o) => (o.list ? o.list.flatMap(texts) : o.text ? [o.text.replace(/\s+/g, ' ')] : []);
        return texts(window.__game.scene.getScene('Overworld').dialogueContainer);
      });
      expect('the map of the third quantum epoch', last.some((t) => t.includes('goes on over the sea')) && !last.some((t) => /(Begin|Go to) quantum/.test(t)), last);
      expect('the map shows the way to the Ultralab', (await large()) === 'Go to the Ultralab' && (await offers(['Set a rival up again'])) && !(await offers(['Reset this rival'])), await large());
      const led = (await clickText(['Go to the Ultralab'])).clicked && (await stands(true));
      await settle(4);
      expect('the map leads into the Ultralab', led, await where());
      if (!led) return { pass: false, detail: problems.join(' | ') };
      const from = await outOfLab();
      expect('back on the road after the map', !from.lab && from.open && from.tile.y === 3, from);
      await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        s.playerTile = { x: s.end().x, y: 5 };
        s.camPos = { ...s.playerTile };
      });
      await settle(4);
      await game.pressable(page);
      await page.keyboard.down('ArrowUp');
      const inside = await stands(true);
      await page.keyboard.up('ArrowUp');
      expect('the road leads into the Ultralab', inside, await where());
      await settle(4);
      let out = await outOfLab();
      expect('back on the road from the Ultralab', !out.lab && out.open && out.tile.y === 3 && !out.asked, out);
      await page.evaluate(async () => {
        const r = window.__game.registry;
        const { 10: _, ...rest } = r.get('rivalDefeated');
        r.set('rivalDefeated', rest);
        (await import('/src/data/edition.ts')).edition().openLastLab(window.__game.scene.getScene('Overworld'));
      });
      await stands(true);
      await settle(4);
      out = await outOfLab();
      expect('back to the pass while its golem stands', !out.lab && !out.open && out.tile.y === out.goal.y + 1, out);

      await road('changeRoad');
      now = await state();
      expect('the first road comes back whole', !now.walking && now.gates === 10 && now.visited === 10, now);
      return { pass: problems.length === 0, detail: problems.join(' | ') || 'both roads keep their progress, the guardian holds the way, and the third epoch opens the last Lab' };
    } finally {
      await page.close();
      page = desk;
    }
  }

  // What the guardians sell in the edition, bought in the trial Lab on a phone
  // at the largest text: every panel fits and has plates for a finger, a purchase
  // takes its price and is in the save, a level is lost with one wrong order, and
  // the crystal, the impurity, the clouds and the passives do in a fight what
  // their panel says.
  async function testUpgrades() {
    const desk = page;
    await wirePage();
    await page.setViewport(PHONE);
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      await page.evaluate(() => localStorage.clear());
      await begin('lab');
      if (!(await waitScene('Hub'))) return { pass: false, detail: 'the trial Lab never opened' };
      await settle(4);
      await page.evaluate(() => window.__game.registry.set('fontScale', 2));
      const problems = [];
      const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);
      const press = async (text) => {
        const there = await tap(text);
        await settle(2);
        if (!there) problems.push(`no button "${text}"`);
        return there;
      };
      const listed = (text) =>
        page.evaluate((text) => {
          const walk = (list) => list.some((o) => (o.input && typeof o.text === 'string' && o.text.startsWith(text)) || (o.list && walk(o.list)));
          return walk(window.__game.scene.getScene('Hub').dialogueContainer.list);
        }, text);
      const saved = () =>
        page.evaluate(async () => {
          const { loadSave } = await import('/src/data/save.ts');
          const { qumatessence, andersonDopant, playerForm, unlockedMoves, ultraquantum } = loadSave(false);
          return { qumatessence, andersonDopant, playerForm: playerForm.name, unlockedMoves, ...ultraquantum };
        });
      const open = async (id) => {
        await page.evaluate(async (id) => {
          const { OverworldScene } = await import('/src/scenes/OverworldScene.ts');
          const s = window.__game.scene.getScene('Hub');
          if (s.dialogueContainer) s.closeDialogue();
          OverworldScene.guardianRoster().find((g) => g.id === id).open(s);
        }, id);
        await settle(2);
        return press('UQ offers');
      };

      for (const id of ['noether', 'dresselhaus', 'landau', 'majorana', 'anderson', 'feynman', 'kondo', 'franklin', 'sklodowskaCurie']) {
        if (!(await open(id))) return { pass: false, detail: `${id} has no ultraquantum tab, ${problems.join(' | ')}` };
        problems.push(...(await phoneFaults(id)), ...(await game.panelOverflow(page)).map((o) => `${id}: ${o}`));
      }

      let before = await saved();
      await open('noether');
      await press('Electron Pulse');
      await press('Upgrade Electron Pulse');
      let now = await saved();
      expect('an upgrade and its price', now.upgraded.join() === 'tunnelStrike' && before.qumatessence - now.qumatessence === 1000 && before.essence.electron - now.essence.electron === 1, now.upgraded);
      expect('an upgrade is sold once', !(await tap('Upgrade Electron Pulse')), 'sold again');

      const order = async (right) => {
        const list = await page.evaluate(async (right) => {
          const { ORDERING_QUESTIONS } = await import('/src/ultraquantum/orderingQuestions.ts');
          const { stripMath } = await import('/src/ui/mathtext.ts');
          const walk = (list) => list.flatMap((o) => [...(o.input && typeof o.text === 'string' ? [o.text] : []), ...(o.list ? walk(o.list) : [])]);
          const shown = walk(window.__game.scene.getScene('Hub').children.list);
          const asked = ORDERING_QUESTIONS.map((q) => q.order.map(stripMath)).find((o) => o.every((t) => shown.includes(t)));
          return right ? asked : [asked[1], asked[0], asked[2]];
        }, right);
        for (const text of [...list, 'Go on']) await press(text);
      };
      await open('feynman');
      await press('Level to "Double"');
      await order(true);
      now = await saved();
      expect('a level that landed', now.levels.tunnelStrike === 1, now.levels);
      before = now;
      await press('Level to "Triple"');
      await order(true);
      await order(false);
      problems.push(...(await phoneFaults('Feynman after a miss')), ...(await game.panelOverflow(page)).map((o) => `Feynman after a miss: ${o}`));
      now = await saved();
      expect('a level that was lost', now.levels.tunnelStrike === 1 && before.qumatessence - now.qumatessence === 1000, { levels: now.levels, paid: before.qumatessence - now.qumatessence });

      const costs = () =>
        page.evaluate(async () => {
          const p = await import('/src/ultraquantum/progress.ts');
          const r = window.__game.registry;
          return { own: p.meterCost(r, 'tunnelStrike'), magnon: p.throwsQuantum(r, 'magneticField'), electron: p.throwsQuantum(r, 'tunnelStrike'), other: p.meterCost(r, 'magneticField') };
        });
      const normal = await costs();
      await open('dresselhaus');
      await press('Become Graphene');
      const graphene = await costs();
      now = await saved();
      expect('an ultraquantum crystal', now.playerForm === 'Graphene' && now.form === 'Graphene' && normal.own === 20 && graphene.own === 10 && graphene.other === 20, { normal, graphene, form: now.form });
      await open('anderson');
      // The rows stand in the order of the names in the language of the player, so this one can
      // be on a further page of the list. A row keeps its English name as its text, but a name
      // too long for the list is cut there, and in another language it is found by how it begins.
      const cut = await page.evaluate(async () => (await import('/src/i18n/index.ts')).tr('Nickel Oxide').slice(0, 6));
      let row = null;
      for (let n = 0; n < 9 && !row; n++) {
        for (const name of ['Nickel Oxide', cut]) if (!row && (await listed(name))) row = name;
        if (!row) await press('▶');
      }
      await press(row ?? 'Nickel Oxide');
      await press('Dope in Ni');
      const doped = await costs();
      now = await saved();
      expect('an ultraquantum impurity', now.andersonDopant === 'Nickel Oxide' && now.impurity === 'Nickel Oxide' && !normal.magnon && doped.magnon && doped.electron && doped.other === 20, { normal, doped });
      // Without an essence of the Anyon the panel says where one is, and still fits.
      const essence = (await saved()).essence;
      const hold = (essence) =>
        page.evaluate((essence) => {
          const r = window.__game.registry;
          r.set('ultraquantum', { ...r.get('ultraquantum'), essence });
        }, essence);
      await hold({ ...essence, chargedAnyon: 0 });
      // The list cuts long names, so a row is found by how it begins.
      for (const [id, row] of [['kondo', 'Charge Scr'], ['franklin', 'Elastic Sc']]) {
        await open(id);
        await press(row);
        problems.push(...(await phoneFaults(`${id} without the Anyon`)), ...(await game.panelOverflow(page)).map((o) => `${id} without the Anyon: ${o}`));
        const told = await page.evaluate(async () => {
          const { tr } = await import('/src/i18n/index.ts');
          const hint = tr('It lives in World 10 of the Ultraworlds and behind the ultraportals.');
          const flat = (t) => t.replace(/\s+/g, ' ');
          const all = (list) => list.flatMap((o) => (o.list ? all(o.list) : [o]));
          return all(window.__game.scene.getScene('Hub').dialogueContainer.list).some((o) => typeof o.text === 'string' && flat(o.text).includes(hint));
        });
        expect(`${id} says where the Anyon is`, told, told);
        await page.screenshot({ path: `${process.env.SHOT_DIR ?? '.check-artifacts'}/anyon-${id}.png` }).catch(() => {});
      }
      const fibonacci = await page.evaluate(async () => (await import('/src/ultraquantum/upgrades.ts')).statusOf(window.__game.registry, { price: { qumatessence: 1, essence: 99, of: ['fibonacci'] } }));
      expect('the Fibonacci essence says where it is', /golem/i.test(fibonacci), fibonacci);
      await hold(essence);
      // A cloud and a passive take a combination of essences, one of each kind.
      const takes = async (guardian, row, button, id, kinds, cost) => {
        const had = await saved();
        await open(guardian);
        if (row) await press(row);
        await press(button);
        const has = await saved();
        const paid = Object.keys(had.essence).filter((k) => had.essence[k] !== has.essence[k]);
        const right = has.upgraded.includes(id) && paid.sort().join() === kinds && paid.every((k) => had.essence[k] - has.essence[k] === 1);
        expect(`the essences of ${id}`, right && had.qumatessence - has.qumatessence === cost, { paid, upgraded: has.upgraded });
      };
      await takes('kondo', 'Spin Screening', 'Upgrade Spin Screening', 'spinScreening', 'magnon,spinon,triplon', 3500);
      await takes('franklin', null, 'Learn Elastic Scattering', 'elasticScattering', 'chargedAnyon,chiral,helical', 20000);
      // With one kind missing the button takes nothing.
      await page.evaluate(() => {
        const r = window.__game.registry;
        const p = r.get('ultraquantum');
        r.set('ultraquantum', { ...p, essence: { ...p.essence, higgs: 0 } });
      });
      before = await saved();
      await open('kondo');
      await press('Symmetry Cloud');
      const line = await page.evaluate(() => {
        const all = (o) => [o.text, ...(o.list ?? []).flatMap(all)];
        return all(window.__game.scene.getScene('Hub').dialogueContainer).filter((t) => typeof t === 'string').join(' ');
      });
      expect('the line names what is missing', line.replace(/\s+/g, ' ').includes('You still need Higgs.'), line.slice(-200));
      await tap('Upgrade Symmetry Cloud');
      await settle(2);
      now = await saved();
      expect('one essence of three is missing', !now.upgraded.includes('symmetryCloud') && now.qumatessence === before.qumatessence, now.upgraded);

      // A damaged save comes back whole, and the switch takes the new attacks away.
      now = await page.evaluate(async () => {
        const { progressFrom, newProgress, switchEdition } = await import('/src/data/edition.ts');
        const { MOVES, ANALYTIC_MOVE_IDS, ULTIMATE_MOVE_IDS } = await import('/src/data/materials.ts');
        const broken = progressFrom({ meter: 'x', coherence: 900, epoch: 7, opened: [1, 1, 40, 'a'], upgraded: [3, 'tunnelStrike'], levels: { tunnelStrike: 9 }, essence: { electron: -2, magnon: 3 }, crystals: 'Iron', form: 5 });
        const there = 'maelstrom' in MOVES && 'ultimateCataclysm' in MOVES;
        await switchEdition(false);
        const gone = !('maelstrom' in MOVES) && !('ultimateCataclysm' in MOVES) && ANALYTIC_MOVE_IDS.length === 2 && ULTIMATE_MOVE_IDS.length === 2;
        await switchEdition(true);
        const again = ANALYTIC_MOVE_IDS.length === 3 && ULTIMATE_MOVE_IDS.length === 3;
        return { same: JSON.stringify(broken) === JSON.stringify({ ...newProgress(), coherence: 100, opened: [1], upgraded: ['tunnelStrike'], essence: { magnon: 3 } }), there, gone, again };
      });
      expect('a damaged save and the switch', now.same && now.there && now.gone && now.again, now);

      // An ultraquantum hit on a cloud and on a passive, each in both forms, with
      // every roll in its middle.
      await jumpToScene('Battle', { wild: { name: 'Test Foe', type: 'metal', color: 0x7a8a99, variant: 'shard', moves: ['tunnelStrike'] }, world: 1, attackMultiplier: 1, isRival: false, ultraquantum: true });
      if (!(await waitScene('Battle')) || (await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return { pass: false, detail: 'the fight never offered a turn' };
      const hits = await page.evaluate(async () => {
        const s = window.__game.scene.getScene('Battle');
        const r = window.__game.registry;
        const random = Math.random;
        const hit = async (status, passives, upgraded) => {
          r.set('ultraquantum', { ...r.get('ultraquantum'), upgraded });
          s['playerStatus'] = status;
          s['playerActivePassives'] = new Set(passives);
          s['playerHp'] = s['playerMaxHp'] = 9999;
          // The damage is rolled at once; the animation after it has its own dice.
          Math.random = () => 0.5;
          const landed = new Promise((done) => s['resolveHit'](false, 'tunnelStrike', done, 1, true, undefined, true));
          Math.random = random;
          await Promise.race([landed, new Promise((r) => setTimeout(r, 8000))]);
          return 9999 - s['playerHp'];
        };
        const cloud = (ultraquantum) => ({ kind: 'charge', turnsLeft: 3, ultraquantum });
        return {
          bare: await hit(null, [], []),
          cloud: await hit(cloud(false), [], []),
          quantumCloud: await hit(cloud(true), [], []),
          passive: await hit(null, ['fractionalGuard'], []),
          quantumPassive: await hit(null, ['fractionalGuard'], ['fractionalGuard']),
        };
      });
      expect('normal protection against an ultraquantum hit', hits.cloud === hits.bare && hits.passive === hits.bare, hits);
      expect('ultraquantum protection', hits.quantumCloud < hits.bare * 0.6 && hits.quantumPassive < hits.bare * 0.9, hits);

      // A win pays the stake of the edition, and leaves the crystal and an essence.
      now = await page.evaluate(async () => {
        const s = window.__game.scene.getScene('Battle');
        const r = window.__game.registry;
        const random = Math.random;
        const essence = () => Object.values(r.get('ultraquantum').essence).reduce((a, b) => a + b, 0);
        const was = { q: r.get('qumatessence'), e: essence() };
        r.set('ultraquantum', { ...r.get('ultraquantum'), crystals: [] });
        // Only the two throws of the essence, which come first.
        let throws = 0;
        Math.random = () => (++throws <= 2 ? 0.01 : random());
        s['endBattle'](true);
        Math.random = random;
        return { paid: r.get('qumatessence') - was.q, essence: essence() - was.e, crystals: r.get('ultraquantum').crystals };
      });
      expect('what a win leaves', now.paid === 500 && now.essence === 1 && now.crystals.join() === 'Test Foe', now);
      return problems.length ? { pass: false, detail: problems.slice(0, 8).join(' | ') } : { pass: true, detail: 'nine guardians sell, and what they sell holds in a fight' };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // The ultraquantum animations, played from the hidden show on a phone at the
  // largest text: the camera comes close and goes far back without a look past
  // the painting, the bars and the plates stay on a camera at rest, and nothing
  // is left behind. The tweens run four times faster than for a player.
  // What a golem throws is whole and ultraquantum on the ultraquantum road, and decohered on
  // the original one.
  async function testGolemThrows() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await page.evaluate(async () => {
        const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
        const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
        const { ALL_TIPS } = await import('/src/ultraquantum/tips.ts');
        const { registry } = window.__game;
        for (const [key, value] of Object.entries(finishedOriginal())) registry.set(key, value);
        registry.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
        registry.set('ultraquantum', { ...registry.get('ultraquantum'), tips: ALL_TIPS, walking: true });
      });
      const problems = [];
      for (const world of [3, 8, 9]) {
        for (const quantum of [true, false]) {
          await page.evaluate(async ({ world, quantum }) => {
            const { getRival } = await import('/src/data/materials.ts');
            const g = window.__game;
            g.registry.set('ultraquantum', { ...g.registry.get('ultraquantum'), walking: quantum });
            g.scene.getScenes(true).forEach((s) => g.scene.stop(s.scene.key));
            g.scene.start('Battle', { wild: getRival(world, 'quantumSpinHall'), world, attackMultiplier: 1, isRival: true, ...(quantum && { ultraquantum: true, light: 'own' }) });
          }, { world, quantum });
          if (!(await waitScene('Battle')) || (await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return { pass: false, detail: `the golem of World ${world} never offered a turn` };
          const thrown = await page.evaluate(async () => {
            const { MOVES } = await import('/src/data/materials.ts');
            const s = window.__game.scene.getScene('Battle');
            return Array.from({ length: 40 }, () => s['opponentAction']()).map((a) => `${a.ultraquantum ? 'UQ ' : ''}${a.name ?? MOVES[a.moveId].name}`);
          });
          const broken = thrown.some((name) => /Decohered/.test(name));
          if (broken === quantum || thrown.some((name) => name.startsWith('UQ ') !== quantum)) problems.push(`what the golem of World ${world} throws on the ${quantum ? 'ultraquantum' : 'original'} road: ${[...new Set(thrown)].join(', ')}`);
        }
      }
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'whole in the state and decohered without it, Worlds 3, 8 and 9' };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // The far camera of an ultraquantum attack sees the land itself to the right of the painted
  // arena, and the mist over it. The land is painted while the player chooses, out of view.
  async function testLandBeside() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await page.evaluate(async () => {
        const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
        const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
        const { ALL_TIPS } = await import('/src/ultraquantum/tips.ts');
        const { registry } = window.__game;
        for (const [key, value] of Object.entries(finishedOriginal())) registry.set(key, value);
        registry.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
        registry.set('ultraquantum', { ...registry.get('ultraquantum'), tips: ALL_TIPS, walking: true });
      });
      const problems = [];
      for (const [world, light] of [[6, 'own'], [10, 'own'], [2, undefined]]) {
        await page.evaluate(async ({ world, light }) => {
          const { getWildPool } = await import('/src/data/materials.ts');
          const g = window.__game;
          g.scene.getScenes(true).forEach((s) => g.scene.stop(s.scene.key));
          g.scene.start('Battle', { wild: getWildPool(world)[0], world, attackMultiplier: 1, ultraquantum: true, light });
          const s = g.scene.getScene('Battle');
          const rec = (window.__beside = { seen: 0 });
          rec.look = () => (rec.seen += s.children.list.some((o) => o.visible && (o.texture?.key === 'arena-sky-beside' || (o.texture?.key === 'battle-backdrop-beside' && !rec.attack))) ? 1 : 0);
          s.events.on('postupdate', rec.look);
        }, { world, light });
        if (!(await until(() => window.__game.textures.exists('battle-backdrop-beside'), null, 60000))) return { pass: false, detail: `World ${world}: the land beside the arena never came` };
        await waitTurnFree(TURN_FREE_BUDGET_MS);
        const got = await page.evaluate(async () => {
          const { frame } = await import('/src/scenes/overworld/projection.ts');
          const s = window.__game.scene.getScene('Battle');
          const rec = window.__beside;
          const mist = () => s.children.list.find((o) => o.texture?.key === 'attack-mist');
          const out = { early: mist().visible, frame: [frame.x0, frame.x1] };
          rec.attack = true;
          let far = 1;
          await new Promise((done) => {
            const look = () => {
              const { zoom } = s.cameras.main;
              if (zoom >= far) return;
              far = zoom;
              const land = s.children.list.filter((o) => o.visible && o.texture?.key.startsWith('battle-backdrop') && !o.flipY);
              const right = land.filter((o) => o.getBounds().right > 1050);
              out.right = right.map((o) => [o.texture.key, Math.round(o.getBounds().left), Math.round(o.getBounds().right)]);
              const order = [land[0], mist(), s['opponentCrystal']].map((o) => s.children.getIndex(o));
              Object.assign(out, { far, mist: mist().visible && mist().alpha, order: order[0] < order[1] && order[1] < order[2] });
            };
            s.events.on('postupdate', look);
            s['uq'].level = s['uq'].size;
            s['uq']['enter']();
            s['uq'].level = s['uq'].size;
            const { mergeCameras } = s;
            s['mergeCameras'] = function () {
              mergeCameras.call(s);
              delete s['mergeCameras'];
              s.events.off('postupdate', look);
              done();
            };
            s['turnLock'] = false;
            s['playerAttack'](s['currentMoveIds'][0], 1, true);
          });
          return out;
        });
        await until(() => !window.__game.scene.getScene('Battle').children.list.some((o) => o.visible && o.texture?.key === 'attack-mist'), null, 10000);
        const after = await page.evaluate(() => ({ seen: window.__beside.seen, mist: window.__game.scene.getScene('Battle').children.list.some((o) => o.visible && o.texture?.key === 'attack-mist') }));
        const at = `World ${world}${light ? '' : ' without its light'}`;
        if (after.seen) problems.push(`${at}: the land is seen while it is painted (${after.seen} frames)`);
        if (got.frame.join() !== '0,854') problems.push(`${at}: the edges of the painted land stay moved (${got.frame})`);
        if (got.right?.length !== 1 || got.right[0][0] !== 'battle-backdrop-beside' || got.right[0][1] > 1044 || got.right[0][2] < 1330) problems.push(`${at}: right of the arena lies ${JSON.stringify(got.right)}`);
        if (got.early || after.mist) problems.push(`${at}: the mist stays without an attack`);
        if (!(got.mist > 0.4)) problems.push(`${at}: the mist is ${got.mist} at the far view (${got.far})`);
        if (!got.order) problems.push(`${at}: the mist does not lie between the land and the crystals`);
      }
      return problems.length ? { pass: false, detail: problems.slice(0, 5).join(' | ') } : { pass: true, detail: 'the land and the mist in Worlds 6, 10 and 2' };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  async function testAttackShow() {
    const desk = page;
    await wirePage();
    await page.setViewport(PHONE);
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      await page.evaluate(() => window.__game.registry.set('fontScale', 2));
      await begin('show');
      if (!(await waitScene('Battle'))) return { pass: false, detail: 'the show never opened' };
      await until(() => window.__game.scene.getScene('Battle').children.list.some((o) => o.input && o.text === 'Back to the title'), null, 60000);
      await settle(4);
      const problems = await page.evaluate(
        async ({ target, text }) => {
          const { FIELD_H, FIELD_W } = await import('/src/scenes/battle/hud.ts');
          return window.__game.scene
            .getScene('Battle')
            .children.list.filter((o) => o.input && o.depth === 30 && o.visible && typeof o.text === 'string')
            .flatMap((o) => {
              const b = o.getBounds();
              return [
                ...(b.left < 0 || b.right > FIELD_W || b.top < 0 || b.bottom > FIELD_H ? [`"${o.text}" leaves the field`] : []),
                ...(o.input.hitArea.height < target ? [`"${o.text}" is ${o.input.hitArea.height} tall`] : []),
                ...(parseFloat(o.style.fontSize) < text ? [`"${o.text}" is set at ${o.style.fontSize}`] : []),
              ];
            });
        },
        { target: LEAST_TARGET, text: LEAST_TEXT }
      );
      // Presses until the plate of this level and the one of this attack are shown.
      const showAttack = async (level, name) => {
        const shown = (text) => page.evaluate((text) => window.__game.scene.getScene('Battle').children.list.some((o) => o.input && o.visible && o.text?.startsWith(text)), text);
        for (let i = 0; i < 4 && !(await shown(level)); i++) for (const other of ['Once', 'Double', 'Triple', 'Infinite']) if (await shown(other)) { await tap(other); break; }
        for (let i = 0; i < 20 && !(await shown(name)); i++) await tap('More attacks');
        return (await shown(level)) && (await shown(name)) ? '' : `the list does not offer "${name}" at "${level}"`;
      };
      // Its layers would be counted as something that an attack leaves behind.
      if (!(await until(() => window.__game.textures.exists('battle-backdrop-beside'), null, 60000))) return { pass: false, detail: 'the land beside the arena never came' };
      const plays = [];
      for (const from of ['You attack', 'The enemy attacks']) {
        for (const [level, name] of [['Once', 'UQ Higgs'], ['Infinite', 'UQ Inf. Magnon Cataclysm']]) {
          const missing = await showAttack(level, name);
          if (missing) return { pass: false, detail: missing };
          await page.evaluate(() => {
            const s = window.__game.scene.getScene('Battle');
            const rec = (window.__show = { near: 1, far: 1, out: 0, hud: 0, hits: 0, before: s.children.list.length });
            s.tweens.timeScale = 4;
            const punch = s['impactPunch'];
            s['impactPunch'] = (c) => {
              rec.hits += c === s[s.__byPlayer ? 'opponentCrystal' : 'playerCrystal'] ? 1 : 100;
              punch.call(s, c);
            };
            rec.look = () => {
              const [arena, hud] = s.cameras.cameras;
              const { zoom, scrollX, scrollY, width, height } = arena;
              rec.near = Math.max(rec.near, zoom);
              rec.far = Math.min(rec.far, zoom);
              if (hud && (hud.zoom !== 1 || hud.scrollX || hud.scrollY)) rec.hud += 1;
              const land = s.children.list.filter((o) => o.visible && o.texture?.key.startsWith('battle-backdrop')).map((o) => o.getBounds());
              const edge = (side, best) => best(...land.map((b) => b[side]));
              const [w, h] = [width / 2 / zoom, height / 2 / zoom];
              const [x, y] = [scrollX + width / 2, scrollY + height / 2];
              if (x - w < edge('left', Math.min) - 1 || x + w > edge('right', Math.max) + 1 || y - h < edge('top', Math.min) - 1 || y + h > edge('bottom', Math.max) + 1) rec.out += 1;
            };
            s.events.on('postupdate', rec.look);
          });
          await page.evaluate((mine) => (window.__game.scene.getScene('Battle').__byPlayer = mine), from === 'You attack');
          if (!(await tap(name)) || !(await until(() => window.__game.scene.getScene('Battle').cameras.cameras.length === 2, null, 10000)))
            return { pass: false, detail: `a touch on "${name}" does not play it` };
          // The game may change its resolution at any moment, right before a frame
          // is drawn, and the painted arena is then a new texture.
          await page.evaluate(async () => {
            const { setBakeOutputScale } = await import('/src/art/bake.ts');
            const { displayScale } = await import('/src/art/displayScale.ts');
            const g = window.__game;
            const old = g.textures.get('battle-backdrop');
            g.events.once('prerender', () => {
              setBakeOutputScale(displayScale() > 1 ? 1 : 2);
              window.__show.anew = g.textures.get('battle-backdrop') !== old;
              g.events.once('postrender', () => g.events.once('prerender', () => setBakeOutputScale(displayScale())));
            });
          });
          if (!(await until(() => window.__game.scene.getScene('Battle').cameras.cameras.length === 1, null, 30000)))
            return { pass: false, detail: `${name} (${from}): the attack stops when the arena is painted anew in the middle of it` };
          await settle(2);
          const r = await page.evaluate(() => {
            const s = window.__game.scene.getScene('Battle');
            const rec = window.__show;
            s.events.off('postupdate', rec.look);
            delete s['impactPunch'];
            const cam = s.cameras.main;
            return { ...rec, look: undefined, after: s.children.list.length, cameras: s.cameras.cameras.length, rest: cam.zoom === 1 && cam.scrollX === 0 && cam.scrollY === 0 };
          });
          plays.push(`${r.near.toFixed(2)} to ${r.far.toFixed(2)}`);
          const at = `${name} (${from})`;
          if (r.near < 1.1 || r.far > 0.6) problems.push(`${at}: the camera went from ${r.near} to ${r.far}`);
          if (!r.anew) problems.push(`${at}: the arena was not painted anew`);
          if (r.out) problems.push(`${at}: ${r.out} frames look past the painting`);
          if (r.hud) problems.push(`${at}: the bars moved in ${r.hud} frames`);
          if (r.hits !== 1) problems.push(`${at}: ${r.hits} strikes`);
          if (r.cameras !== 1 || !r.rest) problems.push(`${at}: the camera is not back at rest`);
          // The opening may still take something of its own away.
          if (r.after > r.before) problems.push(`${at}: ${r.after - r.before} objects are left`);
        }
        if (from === 'You attack' && !(await tap(from))) problems.push('the side cannot be changed');
      }
      if (!(await tap('Back to the title')) || !(await waitScene('Title'))) problems.push('the show does not end at the title');
      return problems.length ? { pass: false, detail: problems.slice(0, 6).join(' | ') } : { pass: true, detail: `zoom ${plays.join(', ')}, nothing left behind` };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // Every attack that a crystal or a golem can make has its own ultraquantum
  // animation, and the show lists all of a player's on pages that fit a phone at the
  // largest text. Each one is played once by the player and at once Infinite by the
  // enemy, twelve times faster than for a player: it strikes once and hands the turn
  // back once, none of its lines finds the strip of its pen full, and nothing is left
  // when its light on the land has gone out.
  async function testEveryAnimation() {
    const desk = page;
    await wirePage();
    await page.setViewport(PHONE);
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      await page.evaluate(() => window.__game.registry.set('fontScale', 2));
      await begin('show');
      if (!(await waitScene('Battle'))) return { pass: false, detail: 'the show never opened' };
      await until(() => window.__game.scene.getScene('Battle').children.list.some((o) => o.input && o.text === 'Back to the title'), null, 60000);
      await settle(4);
      // The land beside the arena is painted while no attack plays, and its layers would count
      // as left behind.
      if (!(await until(() => window.__game.textures.exists('battle-backdrop-beside'), null, 60000))) return { pass: false, detail: 'the land beside the arena never came' };
      const problems = [];
      const listed = new Set();
      let first = null;
      for (let i = 0; i < 20; i++) {
        const { names, faults } = await page.evaluate(
          async ({ target, text }) => {
            const { FIELD_H } = await import('/src/scenes/battle/hud.ts');
            const plates = window.__game.scene.getScene('Battle').children.list.filter((o) => o.input && o.depth === 30 && o.visible && typeof o.text === 'string');
            return {
              names: plates.map((o) => o.text).filter((t) => t.startsWith('UQ ')),
              faults: plates
                .filter((o) => o.getBounds().bottom > FIELD_H || o.input.hitArea.height < target || parseFloat(o.style.fontSize) < text)
                .map((o) => `"${o.text}" does not fit a phone (${o.getBounds().bottom.toFixed(0)}, ${o.input.hitArea.height}, ${o.style.fontSize})`),
            };
          },
          { target: LEAST_TARGET, text: LEAST_TEXT }
        );
        problems.push(...faults);
        if (names.length && names.join() === first) break;
        first ??= names.join();
        for (const name of names) listed.add(name);
        if (!(await tap('More attacks'))) break;
      }
      const played = await page.evaluate(async () => {
        const { ANALYTIC_MOVE_IDS, GOLEM_MOVE_IDS, MOVES, ORDINARY_MOVE_IDS, ULTIMATE_MOVE_IDS } = await import('/src/data/materials.ts');
        const { Pen } = await import('/src/ultraquantum/pen.ts');
        const s = window.__game.scene.getScene('Battle');
        const uq = s['uq'];
        const own = [...ORDINARY_MOVE_IDS, 'fibonacciWeave', ...new Set([...ANALYTIC_MOVE_IDS, 'maelstrom', ...ULTIMATE_MOVE_IDS, 'ultimateCataclysm'])];
        const out = [];
        const line = Pen.prototype.line;
        let full = 0;
        Pen.prototype.line = function (steps, at) {
          if (this.used + 4 * steps + 6 > this.corners.length / 2) full += 1;
          return line.call(this, steps, at);
        };
        const wait = (test, ms) =>
          new Promise((resolve) => {
            const end = performance.now() + ms;
            const look = () => (test() ? resolve(true) : performance.now() > end ? resolve(false) : setTimeout(look, 30));
            look();
          });
        const plays = [];
        for (const id of [...own, ...GOLEM_MOVE_IDS]) {
          if (!uq.hasAnimation(id)) out.push(`${id} has no animation of its own`);
          else plays.push([id, 0, true], [id, 3, false]);
        }
        s.tweens.timeScale = 12;
        const [me, other] = [s['playerCrystal'], s['opponentCrystal']];
        for (const [id, level, mine] of plays) {
          const at = `${id} at level ${level}`;
          const [objects, tweens] = [s.children.list.length, s.tweens.getTweens().length];
          const rec = { hits: 0, ends: 0 };
          full = 0;
          uq.playAttack(id, { from: mine ? me : other, to: mine ? other : me, color: 0x66ccff, level, onImpact: () => (rec.hits += 1), onComplete: () => (rec.ends += 1) });
          if (!(await wait(() => rec.ends > 0, 20000))) {
            out.push(`${at} never hands the turn back`);
            break;
          }
          await wait(() => s.children.list.length <= objects && s.tweens.getTweens().length <= tweens, 4000);
          if (rec.hits !== 1 || rec.ends !== 1) out.push(`${at} strikes ${rec.hits} times and ends ${rec.ends} times`);
          if (full) out.push(`${at} has ${full} lines with no room in the pen`);
          if (s.children.list.length > objects) out.push(`${at} leaves ${s.children.list.length - objects} objects behind`);
          if (s.cameras.cameras.length !== 1 || s.cameras.main.zoom !== 1) out.push(`${at} leaves the camera away from its place`);
        }
        Pen.prototype.line = line;
        s.tweens.timeScale = 1;
        return { out, plays: plays.length, own: own.length };
      });
      problems.push(...played.out);
      // Lance, Eruption and the others carry the name of a quasiparticle, so what is
      // counted is the names.
      if (listed.size !== played.own) problems.push(`the show lists ${listed.size} of ${played.own} attacks`);
      return problems.length ? { pass: false, detail: `${problems.length}: ${problems.slice(0, 6).join(' | ')}` } : { pass: true, detail: `${played.plays} plays of ${played.own} attacks and the golems' own` };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // The pages of the edition, Bloch's portals and Ultraposition Mode. The notebook has
  // one empty page behind the last written one and nothing of the edition without the
  // switch. A portal leads to a land with a golem in it, and to beat it gives the part
  // of the recipe once and the essence each time, and moves no gate on either road.
  // Ultraposition Mode has everything open and a save of its own.
  async function testNotebookAndPortals() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      await page.evaluate(() => localStorage.clear());
      const problems = [];
      const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);
      await begin('run');
      if (!(await waitScene('Hub'))) return { pass: false, detail: 'the Lab never opened' };

      const pages = () =>
        page.evaluate(async () => {
          const { storyLogIndex } = await import('/src/data/storyLog.ts');
          const rows = storyLogIndex(window.__game.registry);
          return { rows: rows.length, empty: rows.flatMap((r, i) => (r.empty ? [i] : [])), last: rows.map((r) => r.reached && !r.empty).lastIndexOf(true), numbers: rows.filter((r) => !r.empty).map((r) => r.entry.number), page: rows[rows.map((r) => r.reached && !r.empty).lastIndexOf(true)].entry.plate };
        });
      const before = await pages();
      await page.evaluate(async () => {
        const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
        const r = window.__game.registry;
        r.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
        r.set('ultraquantum', { ...r.get('ultraquantum'), portals: 'on', opened: [2], told: ['gift', 'golem1-1'] });
        r.set('majoranaUnlockedResults', ['Twisted Bilayer MoTe₂']);
        // With the golem of the original road still in its pass.
        r.set('rivalDefeated', {});
      });
      const after = await pages();
      for (const [when, p] of Object.entries({ before, after })) expect(`the empty page ${when} the first chapters`, p.empty.length === 1 && p.empty[0] === p.last + 1, p);
      expect('the page of the golem', after.page === 'uq-golem-1', after);
      // Each chapter is the next one of its part, or the first one of the next part.
      const next = (a, b) => {
        const [part, n] = a.split('.').map(Number);
        return b === `${part}.${n + 1}` || b === `${part + 1}.1`;
      };
      expect('the numbers of the chapters', after.numbers[0] === '0.1' && after.numbers.at(-1).startsWith('23.') && after.numbers.every((n, i, all) => !i || next(all[i - 1], n)), after.numbers);
      const off = await page.evaluate(async () => {
        const { switchEdition } = await import('/src/data/edition.ts');
        const { storyLogIndex } = await import('/src/data/storyLog.ts');
        await switchEdition(false);
        const rows = storyLogIndex(window.__game.registry);
        await switchEdition(true);
        return { rows: rows.length, more: rows.filter((r) => r.empty || r.versions).length };
      });
      expect('the notebook without the switch', off.more === 0 && off.rows < after.rows, off);

      const progress = () =>
        page.evaluate(() => {
          const r = window.__game.registry;
          const { recipes, essence, passed, fallen, away, walking } = r.get('ultraquantum');
          return { recipes, essence: Object.values(essence).reduce((a, b) => a + b, 0), gates: JSON.stringify([r.get('rivalDefeated'), passed, fallen, away, walking]) };
        });
      const world = (inside) =>
        until(
          (inside) => {
            const s = window.__game.scene.getScene('Overworld');
            return window.__game.scene.isActive('Overworld') && !s['leaving'] && !!s['terrainPlanCache'] && !!s['place'] === inside;
          },
          inside,
          30000
        );
      // Into the portal of World 1, to the golem, and the fight ended as asked.
      const visit = async (won) => {
        const there = await page.evaluate(() => {
          const s = window.__game.scene.getScene('Overworld');
          s.closeDialogue();
          if (!s['portal']) return false;
          s['playerTile'] = { ...s['portal'] };
          s['arriveAt'](s['portal'].x, s['portal'].y);
          return true;
        });
        if (!there) return 'no portal stands in World 1';
        if (!(await world(true))) return 'the portal does not lead into its land';
        await page.evaluate(() => {
          const s = window.__game.scene.getScene('Overworld');
          const { x, y } = s['place'].golem;
          const [dx, dy] = [[0, 1], [1, 0], [-1, 0], [0, -1]].find(([dx, dy]) => s['walkable'][y + dy]?.[x + dx]);
          s['playerTile'] = { x: x + dx, y: y + dy };
          s['confirmAction']();
        });
        if (!(await waitScene('Battle'))) return 'the golem cannot be challenged';
        if ((await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return 'the fight with the golem never offered a turn';
        await page.evaluate((won) => window.__game.scene.getScene('Battle')['endBattle'](won), won);
        await sleep(500);
        if (!(await dismissBattleSummary())) return 'the summary of the golem never closed';
        return (await world(won)) ? null : `after a fight that was ${won ? 'won' : 'lost'} the player is not where it should be`;
      };
      await jumpToScene('Overworld', { world: 1, regenerate: true });
      if (!(await world(false))) return { pass: false, detail: 'World 1 never opened' };
      const start = await progress();
      for (const [n, won] of [true, true, false].entries()) {
        const had = await progress();
        const stuck = await visit(won);
        if (stuck) return { pass: false, detail: stuck };
        const now = await progress();
        expect(`the parts after visit ${n + 1}`, now.recipes.join() === 'part1', now);
        expect(`the essence of visit ${n + 1}`, won ? now.essence > had.essence : now.essence === had.essence, { had, now });
        expect(`the gates after visit ${n + 1}`, now.gates === start.gates, { start, now });
        if (!won) continue;
        // The way back is the same portal.
        await page.evaluate(() => {
          const s = window.__game.scene.getScene('Overworld');
          s.closeDialogue();
          s['arriveAt'](s['portal'].x, s['portal'].y);
        });
        if (!(await world(false))) return { pass: false, detail: 'the portal does not lead back' };
      }

      // The golem of World 9 is the same one after a look behind the portal.
      await jumpToScene('Overworld', { world: 9, regenerate: true });
      if (!(await world(false))) return { pass: false, detail: 'World 9 never opened' };
      const golem = () => page.evaluate(() => window.__game.registry.get('rival9Type'));
      const through = (inside) =>
        page.evaluate(() => {
          const s = window.__game.scene.getScene('Overworld');
          s.closeDialogue();
          s['arriveAt'](s['portal'].x, s['portal'].y);
        }).then(() => world(inside));
      const stood = await golem();
      if (!(await through(true))) return { pass: false, detail: 'the portal of World 9 does not lead into its land' };
      const behind = await golem();
      if (!(await through(false))) return { pass: false, detail: 'the portal of World 9 does not lead back' };
      expect('the golem of World 9 after the portal', !!stood && behind === stood && (await golem()) === stood, { stood, behind, now: await golem() });

      // Ultraposition Mode, begun from the title.
      await jumpToScene('Title', {});
      if (!(await waitScene('Title'))) return { pass: false, detail: 'the title never opened again' };
      await settle(4);
      for (const label of ['Ultraposition Mode', 'New Game']) {
        const press = await clickText([label]);
        if (!press.clicked) return { pass: false, detail: why(press) };
        await sleep(500);
      }
      if (!(await waitScene('Hub'))) return { pass: false, detail: 'Ultraposition Mode never opened the Lab' };
      const open = await page.evaluate(() => {
        const u = window.__game.registry.get('ultraquantum');
        return { coherence: u?.coherence, opened: u?.opened.length, recipes: u?.recipes.length, permanent: u?.permanent, weave: u?.upgraded.includes('fibonacciWeave'), slots: Object.keys(localStorage).filter((k) => k.startsWith('qm-rpg-save')).sort() };
      });
      expect('Ultraposition Mode', open.coherence === 100 && open.opened === 10 && open.recipes === 10 && open.permanent && open.weave && open.slots.some((k) => k.endsWith('-ultraposition')) && open.slots.includes(STORY_SLOT), open);
      // The Core is open from the start here, so no text of the Ultralab asks for all ten.
      const core = await page.evaluate(async () => {
        const { setUltraposition } = await import('/src/data/edition.ts');
        const { meetTip, tipPages } = await import('/src/ultraquantum/tips.ts');
        const values = { tutorialTipsEnabled: true, storyLength: 'brief' };
        const registry = {
          get: (key) => values[key] ?? window.__game.registry.get(key),
          set: (key, value) => (values[key] = value),
        };
        const texts = () => {
          const out = [];
          for (const length of ['brief', 'detailed']) {
            values.storyLength = length;
            values.ultraquantum = { ...registry.get('ultraquantum'), tips: [] };
            out.push(meetTip(registry, 'lastLab').body);
          }
          return [...out, tipPages(registry).find(({ title }) => title === 'The Ultralab').body];
        };
        const open = texts();
        setUltraposition(false);
        const closed = texts();
        setUltraposition(true);
        return { open, closed };
      });
      expect('the tip of the Ultralab', core.open.every((text) => /already open/.test(text) && !/When all ten/.test(text)) && core.closed.every((text) => /When all ten/.test(text)), core);
      // Majorana lists the Fibonacci hybrids last and makes one.
      await page.evaluate(async () => {
        const { OverworldScene } = await import('/src/scenes/OverworldScene.ts');
        const hub = window.__game.scene.getScene('Hub');
        hub.closeDialogue();
        hub.majoranaPreview = 'Fibonacci Super-Moiré';
        hub.majoranaPage = 99;
        OverworldScene.guardianRoster().find((g) => g.id === 'majorana').open(hub);
      });
      await settle(4);
      const lastRow = await clickText(['Fibonacci Super-Moiré']);
      expect('the end of the list of Majorana', lastRow.clicked, why(lastRow));
      const fused = await clickText(['Fuse']);
      const hybrid = await page.evaluate(() => [window.__game.registry.get('playerForm')?.name, window.__game.registry.get('ultraquantum').form]);
      expect('a Fibonacci hybrid of Majorana in Ultraposition Mode', fused.clicked && hybrid.every((name) => /^Fibonacci/.test(name)), hybrid);
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: `${after.rows} pages, the part once, the essence each time, no gate moved, and all open in Ultraposition Mode` };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // The Ultraquantum Aura is there from the start of Ultraposition Mode, around the crystal
  // in the Lab, among the abilities and on the road, and the panel at the ring of the last
  // Lab switches it, with the mouse and with the keyboard.
  async function testAura() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await page.evaluate(() => localStorage.clear());
      await settle(4);
      for (const label of ['Ultraposition Mode', 'New Game']) {
        const press = await clickText([label]);
        if (!press.clicked) return { pass: false, detail: why(press) };
        await sleep(500);
      }
      if (!(await waitScene('Hub'))) return { pass: false, detail: 'Ultraposition Mode never opened the Lab' };
      const problems = [];
      const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);
      // The pictures of the whirl's film around the player's crystal in a scene, or around
      // the golem of the road.
      const around = (key, who = 'player') =>
        page.evaluate((key, who) => {
          const walk = (list) => list.flatMap((o) => (o.list ? walk(o.list) : [o]));
          const s = window.__game.scene.getScene(key);
          const body = who === 'golem' ? s.bossSprites[0]?.container : s.playerCrystalGfx;
          return walk(body ? [body] : []).filter((o) => o.getData?.('turn')).length;
        }, key, who);
      const appears = async (key, who) => {
        for (let i = 0; i < 40; i++) {
          if ((await around(key, who)) > 0) return true;
          await sleep(200);
        }
        return false;
      };
      const kept = () => page.evaluate(() => window.__game.registry.get('ultraquantum').permanent);
      const road = async (world) => {
        await page.evaluate((world) => {
          const g = window.__game;
          g.scene.getScenes(true).forEach((s) => g.scene.stop(s.scene.key));
          g.scene.start('Overworld', { world });
        }, world);
        return waitScene('Overworld');
      };
      expect('the aura in the Lab', (await kept()) === true && (await appears('Hub')), await around('Hub'));
      const list = async () => {
        await page.evaluate(async () => {
          const { showAbilitiesPanel } = await import('/src/scenes/panels/hubStations.ts');
          const hub = window.__game.scene.getScene('Hub');
          hub.closeDialogue();
          showAbilitiesPanel(hub);
        });
        await settle(2);
        return page.evaluate(() => {
          const walk = (list) => list.flatMap((o) => (o.list ? walk(o.list) : [o]));
          return walk(window.__game.scene.getScene('Hub').dialogueContainer?.list ?? []).map((o) => o.text).filter(Boolean);
        });
      };
      const listed = await list();
      expect('the aura among the abilities', listed.includes('Ultraquantum Aura') && listed.some((t) => t.includes('at the gate')), listed);
      if (!(await road(1))) return { pass: false, detail: 'the road never opened' };
      expect('the aura on the road', await appears('Overworld'), 0);
      const offersIn = async (label) => {
        for (let i = 0; i < 20; i++) {
          if (await offers([label])) return true;
          await sleep(150);
        }
        return false;
      };
      const ring = async () => {
        await page.evaluate(async () => (await import('/src/ultraquantum/index.ts')).openLastLab(window.__game.scene.getScenes(true)[0]));
        if (!(await until(() => window.__game.scene.isActive('Overworld') && !!window.__game.scene.getScene('Overworld').lab, null, 15000))) return 'the last Lab never opened';
        await settle(4);
        await page.evaluate(() => {
          const s = window.__game.scene.getScene('Overworld');
          s.closeDialogue();
          s.playerTile = { ...s.goalTile };
          s.camPos = { ...s.goalTile };
          s.arriveAt(s.playerTile.x, s.playerTile.y);
        });
        return (await offersIn('Aura off')) ? null : 'no panel at the ring';
      };
      const stuck = await ring();
      if (stuck) return { pass: false, detail: stuck };
      expect('the aura at the ring', await appears('Overworld'), 0);
      const off = await clickText(['Aura off']);
      await settle(3);
      expect('the aura switched off', off.clicked && (await kept()) === false && (await around('Overworld')) === 0, { off, left: await around('Overworld') });
      // With the keyboard, and a step back.
      const key = async (name) => {
        await game.pressable(page);
        await page.keyboard.press(name);
        await settle(3);
      };
      await key('ArrowLeft');
      expect('the aura switched on with a key', (await kept()) === true && (await appears('Overworld')), await kept());
      await key('ArrowRight');
      expect('the aura switched off with a key', (await kept()) === false, await kept());
      await key('ArrowDown');
      expect('the step back', await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        return window.__game.scene.isActive('Overworld') && !s.dialogueActive && s.playerTile.y > s.goalTile.y;
      }), 0);
      if (!(await road(1))) return { pass: false, detail: 'the road never opened again' };
      await settle(30);
      expect('no aura on the road once it is off', (await around('Overworld')) === 0, await around('Overworld'));
      // The golem has the state whatever the player wears, and the one of the original road never.
      expect('the golem in the state', await appears('Overworld', 'golem'), 0);
      // The colour of the light that holds its grains, which is in the name of its pictures
      // (art/golem/atlas.ts's nameOf), and nothing for one that is held by the dark field.
      const heldBy = () =>
        page.evaluate(() => {
          const walk = (list) => list.flatMap((o) => (o.list ? walk(o.list) : [o]));
          const golem = window.__game.scene.getScene('Overworld').bossSprites[0].container;
          return walk([golem]).map((o) => o.texture?.key).find((key) => key?.startsWith('golem-')).split('-')[4];
        });
      expect('the golem held by light', (await heldBy()) !== '', await heldBy());
      // So have the wild crystals, each with both halves of the whirl, and all that are in
      // sight show it. `of` gives the sprites, [how many, how many with it, in sight, seen in it].
      const crowd = (of) =>
        page.evaluate((of) => {
          const s = window.__game.scene.getScene('Overworld');
          const sprites = of === 'wild' ? s.crystalSprites : s.guardianSprites.filter((g) => g.label);
          const state = (c) => c.container.list.filter((o) => o.getData('state'));
          const seen = sprites.filter((c) => c.container.visible);
          return [sprites.length, sprites.filter((c) => state(c).length === 2).length, seen.length, seen.filter((c) => state(c).length === 2 && state(c).every((o) => o.visible && o.alpha > 0.9 && o.texture.key.startsWith('whirl-'))).length];
        }, of);
      const allIn = async (of) => {
        for (let i = 0; i < 40; i++) {
          const [all, has, near, seen] = await crowd(of);
          if (all > 0 && has === all && near > 0 && seen === near) return true;
          await sleep(200);
        }
        return false;
      };
      // The player goes before one of them and back after: on a random map they may all stand
      // out of sight of the start, and from the ring of the Ultralab no mirage is in sight.
      const goBefore = (of) =>
        page.evaluate((of) => {
          const s = window.__game.scene.getScene('Overworld');
          const from = { ...s.playerTile };
          const { x, y } = of === 'wild' ? s.crystalSprites[0] : s.lab.map.guardians[3];
          s.playerTile = { x, y: y + 5 };
          s.camPos = { ...s.playerTile };
          return from;
        }, of);
      const goBack = (from) =>
        page.evaluate((from) => {
          const s = window.__game.scene.getScene('Overworld');
          s.playerTile = { ...from };
          s.camPos = { ...from };
        }, from);
      const start = await goBefore('wild');
      expect('the wild crystals in the state', await allIn('wild'), await crowd('wild'));
      await goBack(start);
      const walking = (on) => page.evaluate((on) => window.__game.registry.set('ultraquantum', { ...window.__game.registry.get('ultraquantum'), walking: on }), on);
      await walking(false);
      if (!(await road(1))) return { pass: false, detail: 'the original road never opened' };
      expect('the golem of the original road', await until(() => window.__game.scene.getScene('Overworld').bossSprites.length === 1, null, 15000), 0);
      await settle(60);
      expect('no state around the golem of the original road', (await around('Overworld', 'golem')) === 0, 0);
      expect('the golem of the original road held by the dark', (await heldBy()) === '', await heldBy());
      const plain = await crowd('wild');
      expect('no state around the wild crystals of the original road', plain[0] > 0 && plain[1] === 0, plain);
      await walking(true);
      // A laptop with a touchscreen has the arrows up and the keys as well.
      await page.evaluate(() => window.__game.registry.set('touchControls', 'on'));
      const again = await ring();
      if (again) return { pass: false, detail: again };
      expect('the keys at the ring with the arrows up', await page.evaluate(() => window.__game.scene.getScene('Overworld').dialogueContainer.list.some((o) => o.text?.startsWith('Left and Right switch it'))), 'not said');
      const ringTile = await goBefore('mirage');
      expect('the mirages of the Ultralab in the state', await allIn('mirage'), await crowd('mirage'));
      await goBack(ringTile);
      const on = await clickText(['Aura on']);
      expect('the aura switched on again', on.clicked && (await kept()) === true && (await appears('Overworld')), on);
      // The way into the fight stands on the same panel. The mode has told every chapter.
      const enter = await clickText(['Take your place']);
      expect('the way into the last fight', enter.clicked && (await waitScene('Battle')), enter);
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'in the Lab, among the abilities, on the road, and switched at the ring' };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // The film of the state is a flame, read off its own pixels: no cell cuts it, it is widest
  // low and closes toward its tip, and the light on the ground beside it runs in to it.
  async function testFlame() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      const seen = await page.evaluate(async () => {
        const { paintWhirl } = await import('/src/ultraquantum/whirl.ts');
        const { textures } = window.__game;
        const color = 0x3fb6d8;
        while (!paintWhirl(textures, color));
        const sheets = [];
        while (textures.exists(`whirl-${color.toString(16)}-${sheets.length}`)) sheets.push(textures.get(`whirl-${color.toString(16)}-${sheets.length}`));
        const columns = sheets[0].getFrameNames().length;
        const { width: w, height: h } = sheets[0].get(0);
        const pixels = sheets.map((t) => t.getSourceImage().getContext('2d').getImageData(0, 0, w * columns, h).data);
        const count = (sheets.length * columns) / 2;
        const alpha = (cell, x, y) => pixels[Math.floor(cell / columns)][4 * (y * w * columns + (cell % columns) * w + x) + 3];
        let edge = 0;
        const wide = [0.72, 0.4, 0.14].map(() => 0);
        for (let cell = 0; cell < 2 * count; cell++) {
          for (let y = 0; y < h; y++) edge = Math.max(edge, alpha(cell, 0, y), alpha(cell, w - 1, y));
          for (let x = 0; x < w; x++) edge = Math.max(edge, alpha(cell, x, 0), alpha(cell, x, h - 1));
        }
        for (let cell = 0; cell < count; cell++)
          [0.72, 0.4, 0.14].forEach((at, i) => {
            for (let x = 0; x < w; x++) if (alpha(cell, x, Math.round(at * h)) > 40) wide[i] += 1 / count;
          });
        // How far the light beside the foot moves from one cell to the next, on both sides,
        // counted toward the middle: the shift at which the two rows are most alike.
        const row = Math.round(0.85 * h);
        const [from, to] = [Math.round(0.03 * w), Math.round(0.21 * w)];
        const line = (cell, side) => Array.from({ length: to - from }, (_, i) => alpha(cell, side ? w - 1 - from - i : from + i, row));
        const alike = (a, b, shift) => {
          let [sum, n] = [0, 0];
          for (let i = 0; i < a.length; i++) if (b[i + shift] !== undefined) [sum, n] = [sum + (a[i] - b[i + shift]) ** 2, n + 1];
          return sum / n;
        };
        const total = new Map();
        for (let shift = -8; shift <= 8; shift++)
          for (const side of [0, 1]) for (let f = 0; f < count; f++) total.set(shift, (total.get(shift) ?? 0) + alike(line(f, side), line((f + 1) % count, side), shift));
        const inwards = [...total].sort((a, b) => a[1] - b[1])[0][0];
        return { edge, wide: wide.map(Math.round), inwards };
      });
      const problems = [];
      if (seen.edge > 6) problems.push(`a cell cuts the flame, alpha ${seen.edge} at its edge`);
      if (!(seen.wide[0] > 1.15 * seen.wide[1] && seen.wide[1] > 1.6 * seen.wide[2] && seen.wide[2] > 0)) problems.push(`it does not close toward its tip: ${seen.wide.join(', ')} pixels wide from low to high`);
      if (!(seen.inwards > 0)) problems.push(`the light on the ground does not run in: ${seen.inwards} pixels a cell`);
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: `${seen.wide.join(', ')} pixels wide from low to high, and the light on the ground runs in by ${seen.inwards} a cell` };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // A Fibonacci crystal is three different thin sheets one above the other, and every
  // other fusion two bodies, in the picture and in the silhouette. A form stored with two
  // bodies gets its third from the roster.
  async function testThreeBodies() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      const problems = await page.evaluate(async () => {
        const { HYBRID_RESULT_NAMES, findMaterialByName } = await import('/src/data/materials.ts');
        const { fusedBodies, fusedShape, makeCrystal, drawCrystalSilhouette } = await import('/src/art/crystals.ts');
        const { makeModelOfYou } = await import('/src/art/modelOfYou.ts');
        const { defaultSave, loadSave } = await import('/src/data/save.ts');
        const scene = window.__game.scene.getScene('Title');
        const problems = [];
        const outlines = new Set();
        const names = [...HYBRID_RESULT_NAMES];
        const three = names.filter((name) => /^Fibonacci/.test(name));
        if (three.length !== 3) problems.push(`${three.length} Fibonacci crystals`);
        for (const name of names) {
          const { color, variant, hybridParents: hybrid } = findMaterialByName(name);
          const want = three.includes(name) ? 3 : 2;
          const crystal = makeCrystal(scene, 40, color, variant, { seed: name, hybrid });
          const drawn = crystal.list.filter((o) => /^crystal-(?!fusion|sparkle)/.test(o.texture.key));
          let filled = 0;
          const shapes = [];
          drawCrystalSilhouette({ fillStyle: () => {}, fillPoints: (points) => (filled++, shapes.push(points.map((p) => [Math.round(p.x), Math.round(p.y)]))) }, 40, variant, { seed: name, hybrid });
          if (drawn.length !== want || filled !== want) problems.push(`${name} has ${drawn.length} bodies and ${filled} in its silhouette, not ${want}`);
          crystal.destroy();
          if (want === 2) continue;
          outlines.add(JSON.stringify(shapes));
          const sheets = fusedBodies(100, hybrid).map((body) => ({ corners: fusedShape(body).sheet, points: fusedShape(body).outline.map((p) => ({ x: p.x + body.x, y: p.y + body.y })) }));
          if (new Set(sheets.map((s) => s.corners)).size !== 3 || sheets.some((s) => !s.corners)) problems.push(`${name} has sheets of ${sheets.map((s) => s.corners).join(', ')} corners`);
          const across = (points, k) => Math.max(...points.map((p) => p[k])) - Math.min(...points.map((p) => p[k]));
          const thick = Math.max(...sheets.map(({ points }) => across(points, 'y') / across(points, 'x')));
          if (!(thick < 0.45)) problems.push(`${name} has a body ${thick.toFixed(2)} times as high as wide`);
          // One above the other, each a step over the last, and most of each is seen.
          const { Polygon } = Phaser.Geom;
          const areas = sheets.map(({ points }) => new Polygon(points));
          const seen = areas.map((area, i) => {
            let [whole, open] = [0, 0];
            for (let x = -120; x <= 120; x += 2) {
              for (let y = -120; y <= 120; y += 2) {
                if (!area.contains(x, y)) continue;
                whole++;
                if (!areas.slice(i + 1).some((above) => above.contains(x, y))) open++;
              }
            }
            return open / whole;
          });
          if (!(Math.min(...seen) > 0.75)) problems.push(`${name} shows only ${seen.map((v) => Math.round(100 * v)).join(', ')} percent of its sheets`);
          const lows = sheets.map(({ points }) => Math.max(...points.map((p) => p.y)));
          if (!(lows[0] - lows[1] > 30 && lows[1] - lows[2] > 30)) problems.push(`${name} has the feet of its sheets at ${lows.map(Math.round).join(', ')}`);
          // The Model of You fills the whole shape: a link of its network ends near every corner.
          const ends = [];
          const { graphics } = scene.add;
          scene.add.graphics = (...args) => {
            const g = graphics.apply(scene.add, args);
            const { lineBetween } = g;
            g.lineBetween = (ax, ay, bx, by) => (ends.push([ax, ay], [bx, by]), lineBetween.call(g, ax, ay, bx, by));
            return g;
          };
          const model = makeModelOfYou(scene, 100, findMaterialByName(name), { x: 0, y: 0 });
          delete scene.add.graphics;
          model.destroy();
          const corners = [];
          drawCrystalSilhouette({ fillStyle: () => {}, fillPoints: (points) => corners.push(...points) }, 155, variant, { seed: name, hybrid });
          const bare = Math.max(...corners.map((p) => Math.min(...ends.map(([x, y]) => Math.hypot(x - p.x, y + 155 * 0.62 - p.y)))));
          if (!(bare < 30)) problems.push(`the network of the Model of ${name} ends ${Math.round(bare)} pixels before a corner`);
          // A run of an earlier version holds this form with two bodies.
          const { third, ...two } = hybrid;
          localStorage.setItem('qm-rpg-save-story-v1', JSON.stringify({ ...defaultSave(false), playerForm: { ...findMaterialByName(name), hybridParents: two } }));
          const loaded = loadSave(false).playerForm;
          if (loaded?.name !== name || JSON.stringify(loaded.hybridParents.third) !== JSON.stringify(third) || !third) problems.push(`an older save of ${name} has no third body`);
        }
        if (outlines.size !== three.length) problems.push(`the Fibonacci crystals share a silhouette, ${outlines.size} for ${three.length}`);
        localStorage.clear();
        return problems;
      });
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'three different sheets above each other for each Fibonacci crystal, each with its own silhouette, two bodies for each other hybrid, a Model that is filled to its corners, and an older save gets the third' };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // An attack is seen without the menu, and an ultraquantum one without any bar until
  // it hits. In the last stage of the finale, whose arena rests further back, the dark
  // corners go out with the camera, and the camera comes back to where the fight rests.
  async function testClearView() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await page.evaluate(() => localStorage.clear());
      await settle(4);
      for (const label of ['Ultraposition Mode', 'New Game']) {
        const press = await clickText([label]);
        if (!press.clicked) return { pass: false, detail: why(press) };
        await sleep(500);
      }
      if (!(await waitScene('Hub'))) return { pass: false, detail: 'Ultraposition Mode never opened the Lab' };
      await page.evaluate(async () => {
        const { WORLD_RIVALS } = await import('/src/data/materials.ts');
        const g = window.__game;
        g.scene.stop('Hub');
        g.scene.start('Battle', { world: 10, wild: WORLD_RIVALS[10], isRival: true, attackMultiplier: 1, ultraquantum: true });
      });
      if (!(await waitScene('Battle')) || (await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return { pass: false, detail: 'the fight never offered a turn' };
      // Under the lock, as the fight itself does it, which the stage releases once it stands.
      await page.evaluate(() => {
        const s = window.__game.scene.getScene('Battle');
        s['turnLock'] = true;
        s['standFinaleForm'](3);
      });
      if ((await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return { pass: false, detail: 'the last stage never offered a turn' };
      const settled = await until(() => {
        const s = window.__game.scene.getScene('Battle');
        return Math.abs(s.cameras.main.zoom - s['arenaZoom']) < 1e-4;
      }, null, 15000);
      if (!settled) return { pass: false, detail: 'the arena never came to rest in the last stage' };
      const problems = [];
      const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);
      const rest = await page.evaluate(() => {
        const s = window.__game.scene.getScene('Battle');
        s['opponentHp'] = s['opponentMaxHp'] = 1e9;
        s['playerHp'] = s['playerMaxHp'] = 1e9;
        const seen = (window.__seen = { zoom: 9, menu: 1, hud: 1, hit: null, bare: 0 });
        const log = s['logText'].text;
        const watch = () => {
          const cam = s.cameras.main;
          const [w, h] = [cam.width / 2 / cam.zoom, cam.height / 2 / cam.zoom];
          const [cx, cy] = [cam.scrollX + cam.width / 2, cam.scrollY + cam.height / 2];
          const shade = s['quantumReach'].list[0];
          seen.bare = Math.max(seen.bare, shade.x - (cx - w), cx + w - (shade.x + shade.displayWidth), shade.y - (cy - h), cy + h - (shade.y + shade.displayHeight));
          seen.zoom = Math.min(seen.zoom, cam.zoom);
          seen.menu = Math.min(seen.menu, s['moveMenu']?.alpha ?? 1);
          seen.hud = Math.min(seen.hud, s['hudCam']?.alpha ?? 1);
          if (seen.hit === null && s['logText'].text !== log) seen.hit = 0;
          // The bars once the hit has been told.
          else if (seen.hit !== null) seen.hit = Math.max(seen.hit, s['hudCam']?.alpha ?? 1);
        };
        s.events.on('postupdate', watch);
        window.__unwatch = () => s.events.off('postupdate', watch);
        const zoom = s.cameras.main.zoom;
        s['playerAttack']('tunnelStrike', 1, true);
        return zoom;
      });
      if ((await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return { pass: false, detail: 'the round never came to its end' };
      await until(() => window.__game.scene.getScene('Battle')['moveMenu'].alpha === 1, null, 5000);
      const { seen, after } = await page.evaluate(() => {
        window.__unwatch();
        const s = window.__game.scene.getScene('Battle');
        return { seen: window.__seen, after: { zoom: s.cameras.main.zoom, menu: s['moveMenu'].alpha, hud: s['hudCam'].alpha } };
      });
      expect('the camera goes back for the attack', seen.zoom < 0.6, seen);
      expect('the dark corners go out with the camera', seen.bare <= 1, seen);
      expect('the menu makes room for the attack', seen.menu === 0 && seen.hud === 0, seen);
      expect('the bars are there for the hit', seen.hit === 1, seen);
      expect('the camera comes back to where the fight rests', Math.abs(after.zoom - rest) < 1e-3 && rest < 1, { rest, after });
      expect('the menu is there for the next pick', after.menu === 1 && after.hud === 1, after);
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: `out to zoom ${seen.zoom.toFixed(2)} and back to ${after.zoom}, menu and bars away and there again` };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // The score goes down under an ultraquantum attack that is thrown. An attack shown in a panel
  // plays over and over, and the score stays as it is under it.
  async function testScoreUnderShow() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      await begin('show');
      if (!(await waitScene('Battle'))) return { pass: false, detail: 'the show never opened' };
      await until(() => window.__game.scene.getScene('Battle').children.list.some((o) => o.input && o.text === 'Back to the title'), null, 60000);
      await settle(4);
      const dips = await page.evaluate(async () => {
        const { music } = await import('/src/audio/music.ts');
        const { playOnSmallStage } = await import('/src/ultraquantum/smallStage.ts');
        const { FIBONACCI_WEAVE } = await import('/src/ultraquantum/fibonacci.ts');
        const s = window.__game.scene.getScene('Battle');
        const { duck } = music;
        let count = 0;
        music.duck = () => void count++;
        const soon = async (ok) => {
          const end = performance.now() + 60000;
          while (!ok() && performance.now() < end) await new Promise((done) => setTimeout(done, 30));
          return ok();
        };
        const dips = [];
        try {
          for (const move of ['higgsOscillation', 'maelstrom', 'ultimateCataclysm', FIBONACCI_WEAVE, 'ultimateNova']) {
            count = 0;
            const frame = s.add.zone(0, 0, 1, 1);
            playOnSmallStage({ host: s, clip: { x: 500, y: 60, width: 300, height: 160 }, moveId: move, color: 0x66ccff, level: 0 }, frame);
            let stage;
            await soon(() => (stage = s.scene.manager.getScene('UltraquantumStage'))?.play);
            // Once to its end, and the beginning of the second time.
            let begun = 0;
            const { play } = Object.getPrototypeOf(stage);
            stage.play = function () {
              begun++;
              return play.call(this);
            };
            stage.tweens.timeScale = stage.time.timeScale = 8;
            const looped = await soon(() => begun >= 2);
            const shown = count;
            frame.destroy();
            delete stage.play;
            count = 0;
            let ended = false;
            s.turnLock = true;
            s.tweens.timeScale = 8;
            s.uq.playAttack(move, { from: s.playerCrystal, to: s.opponentCrystal, color: 0x66ccff, level: 0, onImpact: () => {}, onComplete: () => (ended = true) });
            const over = await soon(() => ended);
            dips.push({ move, looped, over, shown, thrown: count });
          }
        } finally {
          music.duck = duck;
        }
        return dips;
      });
      const problems = dips.flatMap(({ move, looped, over, shown, thrown }) => [
        ...(looped && over ? [] : [`${move} never came to its end (${looped}, ${over})`]),
        ...(shown ? [`the score goes down ${shown} times under ${move} in a panel`] : []),
        ...(thrown >= (/^ultimate/.test(move) ? 2 : 1) ? [] : [`the score goes down ${thrown} times under ${move} in a fight`]),
      ]);
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: `${dips.length} attacks, in a fight ${dips.map((d) => d.thrown).join(', ')} dips and in a panel none` };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // The first field of the ending takes the place of the night before it, and nothing goes on
  // moving what is gone.
  async function testMorningAlone() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      await page.evaluate(async () => {
        const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
        const { Ending } = await import('/src/ultraquantum/ending.ts');
        const { addLastScores } = await import('/src/ultraquantum/scores.ts');
        const title = window.__game.scene.getScene('Title');
        for (const [key, value] of Object.entries(finishedOriginal())) title.registry.set(key, value);
        addLastScores();
        title.scene.add('LastEnding', Ending);
        title.scene.start('LastEnding');
      });
      if (!(await waitScene('LastEnding'))) return { pass: false, detail: 'the ending never opened' };
      await settle(6);
      const got = await page.evaluate(async () => {
        const s = window.__game.scene.getScene('LastEnding');
        const gone = () => {
          const { you, she } = s;
          return [you, she].map((o) => o.active).join();
        };
        const before = s.tweens.getTweens().length;
        const there = gone();
        s.morning();
        for (let i = 0; i < 4; i++) await new Promise((done) => s.events.once('postupdate', done));
        const on = s.tweens.getTweens().filter((t) => !t.isDestroyed?.());
        const isObject = (o) => !!o && typeof o.destroy === 'function' && 'active' in o;
        return {
          before,
          there,
          after: gone(),
          all: on.length,
          dead: on.filter((t) => t.targets.some((o) => isObject(o) && !o.active)).length,
          counters: on.filter((t) => t.isNumberTween && t.data.some((d) => d.repeat === -1)).length,
        };
      });
      if (got.there !== 'true,true' || got.after !== 'false,false') return { pass: false, detail: `the night did not go: ${JSON.stringify(got)}` };
      const problems = [];
      if (got.dead) problems.push(`${got.dead} of ${got.all} tweens move something that is gone`);
      if (got.counters) problems.push(`${got.counters} endless counters run on with nothing to hold them`);
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: `${got.before} tweens in the night, ${got.all} in the morning, all of them on what is there` };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // Every guardian has the buttons of its pages inside its panel, over the picture. The
  // ultraquantum page plays the ultraquantum animation of the attack that was chosen on
  // the ordinary one, on its stage alone, and both end with the panel.
  async function testGuardianPages() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await page.evaluate(() => localStorage.clear());
      await settle(4);
      for (const label of ['Ultraposition Mode', 'New Game']) {
        const press = await clickText([label]);
        if (!press.clicked) return { pass: false, detail: why(press) };
        await sleep(500);
      }
      if (!(await waitScene('Hub'))) return { pass: false, detail: 'Ultraposition Mode never opened the Lab' };
      const problems = [];
      const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);
      const open = (id, chosen = {}) =>
        page.evaluate(
          async (id, chosen) => {
            const { OverworldScene } = await import('/src/scenes/OverworldScene.ts');
            const r = window.__game.registry;
            const all = OverworldScene.guardianRoster();
            r.set('ultraquantum', { ...r.get('ultraquantum'), tips: [...all.map((g) => g.id), 'offers', 'roads'] });
            const hub = window.__game.scene.getScene('Hub');
            hub.closeDialogue();
            Object.assign(hub, chosen);
            all.find((g) => g.id === id).open(hub);
            return all.map((g) => g.id);
          },
          id,
          chosen
        );
      // The buttons from left to right, the frame of the panel, and all it says.
      const look = () =>
        page.evaluate(() => {
          const names = ['Usual offers', 'UQ offers', 'Worlds', 'Ultraworlds', 'Ultraportals', 'Ultralab'];
          const walk = (list) => list.flatMap((o) => (o.list ? walk(o.list) : [o]));
          const texts = walk(window.__game.scene.getScene('Hub').dialogueContainer?.list ?? []).filter((o) => o.text);
          // The list of Bloch's own offers has a row of that name too, further down.
          const top = texts.filter((o) => names.includes(o.text) && o.input).map((o) => ({ name: o.text, ...o.getBounds() }));
          const row = Math.min(...top.map((b) => b.y));
          const buttons = top.filter((b) => b.y < row + 8).sort((a, b) => a.x - b.x);
          const stage = window.__game.scene.getScene('UltraquantumStage');
          const cam = window.__game.scene.getScene('Hub').cameras.main;
          return {
            buttons: buttons.map((b) => b.name),
            inside: buttons.every((b) => b.x > 60 && b.x + b.width < 794 && b.y > 20),
            text: texts.map((o) => o.text).join(' / '),
            playing: !!stage?.sys.isActive() && stage.children.length > 0,
            left: stage?.sys.isActive() ? stage.children.length : 0,
            still: cam.zoom === 1 && cam.scrollX === 0,
          };
        });
      const ids = await open('noether');
      for (const id of ids) {
        await open(id);
        await settle(2);
        const { buttons, inside } = await look();
        const wanted = id === 'bloch' ? 'Worlds,Ultraworlds,Ultraportals,Ultralab' : 'Usual offers,UQ offers';
        expect(`the buttons of ${id}`, buttons.join() === wanted && inside, { buttons, inside });
      }
      for (const [id, field, move, name] of [
        ['noether', 'noetherMovePreview', 'thermalFluctuation', 'Phonon Beam'],
        ['landau', 'landauMovePreview', 'groundEruption', 'Eruption'],
        ['sklodowskaCurie', 'curieMovePreview', 'ultimateNova', 'Nova'],
      ]) {
        await open(id, { [field]: move });
        await settle(2);
        const press = await clickText(['UQ offers']);
        if (!press.clicked) return { pass: false, detail: why(press) };
        const plays = await until(() => {
          const s = window.__game.scene.getScene('UltraquantumStage');
          return !!s?.sys.isActive() && s.children.length > 0;
        }, null, 8000);
        const there = await look();
        expect(`the ultraquantum animation of ${id}`, plays && there.still, there);
        expect(`the attack of ${id} on the other page`, new RegExp(`UQ [^/]*${name}`).test(there.text), there.text);
        await clickText(['Usual offers']);
        await settle(3);
        const back = await look();
        expect(`the ordinary page of ${id}`, !back.playing && back.left === 0 && (await page.evaluate((f) => window.__game.scene.getScene('Hub')[f], field)) === move, back);
      }
      // The first way back from the new offers leads through the text about them, and the
      // attack stays chosen.
      await open('noether', { noetherMovePreview: 'thermalFluctuation' });
      await settle(2);
      await clickText(['UQ offers']);
      await settle(3);
      await page.evaluate(() => {
        const r = window.__game.registry;
        r.set('tutorialTipsEnabled', true);
        r.set('ultraquantum', { ...r.get('ultraquantum'), tips: r.get('ultraquantum').tips.filter((id) => id !== 'noether') });
      });
      await clickText(['Usual offers']);
      await sleep(500);
      const gotIt = await clickText(['Got it']);
      await settle(3);
      const stays = await page.evaluate(() => window.__game.scene.getScene('Hub').noetherMovePreview);
      expect('the chosen attack after the text about the new offers', gotIt.clicked && stays === 'thermalFluctuation', { gotIt, stays });
      // Feynman says what a level gives, with the factor of the quantum epoch in it.
      // The run begins with a crystal at random, so this one is given a metal, which carries it.
      const whole = await page.evaluate(async () => {
        const { findMaterialByName } = await import('/src/data/materials.ts');
        const r = window.__game.registry;
        const [ultraquantum, playerForm] = [r.get('ultraquantum'), r.get('playerForm')];
        r.set('playerForm', findMaterialByName('Niobium'));
        return { ultraquantum, playerForm };
      });
      for (const [epoch, says] of [[1, 'Power 21 now, 32 at "Double"'], [3, 'Power 63 now, 95 at "Double"']]) {
        await page.evaluate((epoch) => {
          const r = window.__game.registry;
          r.set('ultraquantum', { ...r.get('ultraquantum'), epoch, levels: {}, carried: {} });
        }, epoch);
        await open('feynman', { feynmanPreview: 'tunnelStrike' });
        await settle(2);
        await clickText(['UQ offers']);
        await settle(2);
        const { text } = await look();
        expect(`what a level gives in quantum epoch ${epoch}`, text.includes(says), text);
      }
      await page.evaluate((whole) => Object.entries(whole).forEach(([key, value]) => window.__game.registry.set(key, value)), whole);
      // Three attacks under three headings fit at the largest text, on the page that
      // holds the quasiparticle that is carried.
      await page.evaluate(() => window.__game.registry.set('fontScale', 2));
      for (const [id, field, moves, kind] of [
        ['landau', 'landauMovePreview', 'ANALYTIC_MOVE_IDS', 'landauClassPreview'],
        ['sklodowskaCurie', 'curieMovePreview', 'ULTIMATE_MOVE_IDS', 'curieClassPreview'],
      ]) {
        const all = await page.evaluate(async (moves) => (await import('/src/data/materials.ts'))[moves], moves);
        expect(`the attacks of ${id}`, all.length === 3, all);
        for (const move of all) {
          await open(id, { [field]: move, [kind]: 'phonon' });
          await settle(2);
          const cut = await game.panelOverflow(page);
          expect(`${id} on ${move}`, cut.length === 0, cut);
          const rows = await page.evaluate(() => window.__game.scene.getScene('Hub').dialogueContainer.list.filter((o) => o.input && o.text).map((o) => o.text));
          expect(`${id} opens ${move} on the page of the quasiparticle`, rows.some((t) => /^Phonon/.test(t)), rows);
        }
      }
      await page.evaluate(() => window.__game.registry.set('fontScale', 1.5));

      // What is chosen on the ordinary pages is chosen on these as well: the level of an
      // attack, its quasiparticle, the active cloud and passives, and no impurity at all.
      const chosen = () =>
        page.evaluate(() => {
          const r = window.__game.registry;
          return { level: r.get('ultraquantum').carried.tunnelStrike, kind: r.get('moveClassTuning')?.skyfallBeam, cloud: r.get('kondoActiveMove'), passives: r.get('activePassivesByOwner')?.franklin ?? [], impurity: r.get('andersonDopant') };
        });
      const on = async (id, presses) => {
        await page.evaluate(() => window.__game.registry.set('playerForm', { ...window.__game.registry.get('playerForm'), type: 'metal' }));
        await open(id);
        await settle(2);
        for (const text of ['UQ offers', ...presses]) {
          // A heading that is open already is left so.
          if (text.startsWith('▶ ') && (await offers([text.replace('▶', '▼')]))) continue;
          const press = await clickText([text]);
          if (!press.clicked) problems.push(`${id}, ${why(press)}`);
          await sleep(450);
        }
        return chosen();
      };
      // The mode draws a loadout at random, and what is chosen below must not be in it.
      await page.evaluate(() => {
        const r = window.__game.registry;
        r.set('kondoActiveMove', 'spinScreening');
        r.set('activePassivesByOwner', { ...r.get('activePassivesByOwner'), franklin: [] });
        r.set('andersonDopant', null);
        r.set('moveClassTuning', { ...r.get('moveClassTuning'), skyfallBeam: 'phonon' });
      });
      const double = await on('feynman', ['UQ Electron Pulse', 'Double']);
      expect('the level of an ultraquantum attack', double.level === 1 && /UQ Double Electron Pulse/.test((await look()).text), double);
      const base = await on('feynman', ['Base']);
      expect('an ultraquantum attack without a level', base.level === 0, base);
      const tuned = await on('landau', ['▶ LANCE', 'Electron', 'Carry Electron']);
      expect('the quasiparticle of an ultraquantum attack', tuned.kind === 'electron', tuned);
      const cloud = await on('kondo', ['UQ Charge Screening', 'Make Charge Screening active']);
      expect('the active cloud', cloud.cloud === 'chargeScreening', cloud);
      const full = await on('franklin', ['Full Reflection', 'Make Full Reflection active']);
      const none = await on('franklin', ['Full Reflection', 'Set Full Reflection aside']);
      expect('the active passives', full.passives.join() === 'fullReflection' && none.passives.length === 0, { full, none });
      // The row has the plain name of the crystal, and the button the formula as well.
      const iron = await page.evaluate(async () => {
        const { getWildPool, materialDisplayName } = await import('/src/data/materials.ts');
        return materialDisplayName(getWildPool(1).find((m) => m.name === 'Iron'));
      });
      const doped = await on('anderson', ['Iron', `Dope in ${iron}`]);
      const pure = await on('anderson', ['Iron', 'Remove']);
      expect('an impurity and none', doped.impurity === 'Iron' && pure.impurity === null, { doped, pure });

      await open('noether');
      await settle(2);
      await clickText(['UQ offers']);
      await settle(4);
      await page.evaluate(() => window.__game.scene.getScene('Hub').closeDialogue());
      await settle(3);
      const closed = await look();
      expect('the stage after Farewell', !closed.playing && closed.left === 0, closed);
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: `${ids.length} guardians, three of them show the ultraquantum animation of the same attack, and all choices are there on both pages` };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // Finnish words are longer than the English ones, so the fullest panels of the edition
  // are measured on a phone in Finnish, and the texts that a program puts together
  // are read there.
  async function testFinnishPanels() {
    const desk = page;
    await wirePage();
    await page.setViewport(PHONE);
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum&lang=fi`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      const problems = [];
      const attacks = await page.evaluate(async () => {
        localStorage.clear();
        const { chooseLanguage } = await import('/src/i18n/index.ts');
        const { newProgress } = await import('/src/data/edition.ts');
        const { MOVES, ORDINARY_MOVE_IDS, allCrystals } = await import('/src/data/materials.ts');
        const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
        const { ALL_TIPS } = await import('/src/ultraquantum/tips.ts');
        await chooseLanguage('fi');
        const r = window.__game.registry;
        for (const [key, value] of Object.entries(finishedOriginal())) r.set(key, value);
        const essence = Object.fromEntries(Object.values(MOVES).map((m) => [m.class, 132]));
        r.set('ultraquantum', { ...newProgress(), tips: ALL_TIPS, told: ['gift'], opened: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], essence, crystals: allCrystals().map((m) => m.name), upgraded: ['spinScreening', 'restoringCloud', 'groundEruption phonon', 'ultimateMeteor phonon'] });
        r.set('qumatessence', 987654);
        r.set('storyLength', 'detailed');
        return ORDINARY_MOVE_IDS.filter((id) => r.get('unlockedMoves').includes(id));
      });
      await jumpToScene('Hub', {});
      if (!(await waitScene('Hub'))) return { pass: false, detail: 'the Lab never opened' };
      // Opens a guardian on a row, on the ordinary page or the ultraquantum one, and gives
      // the words of its buttons and rows as they are drawn.
      const open = async (id, chosen, quantum) => {
        const drawn = await page.evaluate(
          async ({ id, chosen, quantum }) => {
            const { OverworldScene } = await import('/src/scenes/OverworldScene.ts');
            const { inPressGrace } = await import('/src/ui/pressGrace.ts');
            const hub = window.__game.scene.getScene('Hub');
            hub.closeDialogue();
            Object.assign(hub, chosen);
            if (id === 'lab') (await import('/src/scenes/panels/hubStations.ts')).showMovesPanel(hub);
            else if (chosen.andersonSelection) (await import('/src/scenes/panels/anderson.ts')).showAndersonPanel(hub);
            else OverworldScene.guardianRoster().find((g) => g.id === id).open(hub);
            const walk = (list) => list.flatMap((o) => (o.list ? walk(o.list) : [o]));
            const pressed = () => walk(hub.dialogueContainer.list).filter((o) => o.input && typeof o.text === 'string');
            while (quantum && inPressGrace()) await new Promise((done) => setTimeout(done, 20));
            if (quantum) pressed().find((o) => o.text === 'UQ offers').emit('pointerdown', { id: 0 });
            return pressed().map((o) => ({ key: o.text, words: o._text, lines: o.getWrappedText().length }));
          },
          { id, chosen, quantum }
        );
        await settle(1);
        const where = `${id} on ${Object.values(chosen)[0] ?? 'its first row'}${quantum ? ', ultraquantum' : ''}`;
        // The longest lines of a guardian go below the size of the others (panels/guardianHeader.ts).
        problems.push(...(await phoneFaults(where)).filter((fault) => !/ is set at /.test(fault)), ...(await game.panelOverflow(page)).map((o) => `${where}: ${o}`));
        return drawn;
      };
      for (const scale of [1.5, 2]) {
        await page.evaluate((scale) => window.__game.registry.set('fontScale', scale), scale);
        for (const id of attacks) {
          const drawn = await open('noether', { noetherMovePreview: id }, true);
          if (!drawn.some(({ words }) => /^Paranna /.test(words))) problems.push(`noether on ${id}: no upgrade among ${drawn.map((d) => d.words).join(', ')}`);
        }
        await open('sklodowskaCurie', {}, false);
        // The switch of a move, at the guardians and in the Lab, and the longest texts beside it.
        for (const [id, chosen, quantum] of [
          ['kondo', { kondoMovePreview: 'restoringCloud' }, true],
          ['kondo', { kondoMovePreview: 'spinScreening' }, true],
          ['landau', { landauMovePreview: 'groundEruption', landauClassPreview: 'phonon' }, true],
          ['sklodowskaCurie', { curieMovePreview: 'ultimateMeteor', curieClassPreview: 'phonon' }, true],
          ['lab', { movesSelectedId: 'spinScreening' }, false],
          ['lab', { movesSelectedId: 'ultimateMeteor' }, false],
        ]) {
          const drawn = await open(id, chosen, quantum);
          if (!drawn.some(({ key }) => key === 'Ultraquantum')) problems.push(`no switch at ${id} for ${Object.values(chosen)[0]}`);
        }
        for (const [id, field] of [['dresselhaus', 'dresselhausPreview'], ['anderson', 'andersonHostPreview']]) {
          const drawn = await open(id, { [field]: 'Tantalum Disulfide (1H)' }, true);
          const rows = drawn.map((d) => d.words).filter((words) => /^Tanta.*1H/.test(words));
          if (!rows.length || rows.some((words) => /\)\)/.test(words))) problems.push(`the row of 1H-TaS₂ at ${id}: ${rows.join(', ') || 'none'}`);
        }
      }
      // Feynman's page with the row of levels in it.
      await page.evaluate(() => {
        const r = window.__game.registry;
        const own = r.get('ultraquantum');
        r.set('ultraquantum', { ...own, levels: { tunnelStrike: 1 }, upgraded: [...own.upgraded, 'tunnelStrike'] });
      });
      await open('feynman', { feynmanPreview: 'tunnelStrike' }, true);
      // Anderson's second step with more rows than one page holds.
      await page.evaluate(() => {
        const r = window.__game.registry;
        r.set('unlockedMoves', ['thermalFluctuation']);
        r.set('andersonDopant', 'Potassium Dihydrogen Phosphate');
      });
      const turns = (await open('anderson', { andersonSelection: 'Yttrium Iron Garnet' }, false)).filter(({ key }) => /^◀ Prev$|^Next ▶$/.test(key));
      if (turns.length !== 2 || turns.some(({ lines }) => lines !== 1)) problems.push(`the page buttons of Anderson: ${JSON.stringify(turns)}`);
      const texts = await page.evaluate(async () => {
        const { tr } = await import('/src/i18n/index.ts');
        const { storyLogIndex } = await import('/src/data/storyLog.ts');
        const { shelfOf } = await import('/src/ultraquantum/upgrades.ts');
        const { QumatessenceIcon } = await import('/src/art/tokens.ts');
        const { addQumatessenceIcon } = await import('/src/ui/qumatessence.ts');
        const r = window.__game.registry;
        r.set('unlockedMoves', ['spinScreening']);
        const cloud = shelfOf(r, 'kondo').offers(r).find((o) => o.id === 'spinScreening').about;
        // A sign before a price on one line and before one on two lines.
        const hub = window.__game.scene.getScene('Hub');
        hub.closeDialogue();
        const { draw } = QumatessenceIcon.prototype;
        const sizes = {};
        QumatessenceIcon.prototype.draw = function (...args) {
          sizes[args[4].x > 400 ? 'two' : 'one'] = Math.round(args[4].size * 10) / 10;
          return draw.apply(this, args);
        };
        const style = { fontSize: '15px', wordWrap: { width: 200 } };
        const labels = [hub.add.text(20, 200, '3500', style), hub.add.text(420, 200, '3500 and one of each essence that it asks for', style)].map((t) => addQumatessenceIcon(t).setDepth(500));
        await new Promise((done) => hub.events.once('postupdate', () => hub.events.once('postupdate', () => hub.events.once('postupdate', done))));
        QumatessenceIcon.prototype.draw = draw;
        const lines = labels.map((t) => t.getWrappedText().length);
        labels.forEach((t) => t.destroy());
        return { english: storyLogIndex(r).map(({ entry }) => entry.listLabel ?? tr(entry.title)).filter((label) => tr(label) !== label), cloud, sizes, lines };
      });
      if (texts.english.length) problems.push(`rows of the Story that stay in English: ${texts.english.join(', ')}`);
      if (/kantajana/i.test(texts.cloud) || !/kestää myös ultrakvantti-iskuja/.test(texts.cloud)) problems.push(`what Kondo says of a cloud: ${texts.cloud}`);
      if (texts.lines[1] < 2 || !texts.sizes.one || texts.sizes.one !== texts.sizes.two) problems.push(`the sign before a price on two lines: ${JSON.stringify(texts)}`);
      if (problems.length) return { pass: false, detail: `${problems.length}: ${problems.slice(0, 8).join(' | ')}` };
      return { pass: true, detail: `${attacks.length} attacks of Noether and the other full panels stay on the screen, and every row is in Finnish` };
    } finally {
      // The pages of one browser share what is stored, the language with it.
      await page.evaluate(() => localStorage.clear()).catch(() => {});
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // What only the edition sells is earned in Superposition Mode as in Story Mode and is
  // there from the start in Ultraposition Mode, Feynman levels exactly what the crystal
  // throws in its ultraquantum form, and the Stats station knows the fourth attribute.
  async function testShopsInEveryMode() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      const problems = [];
      const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);
      await page.evaluate(async () => {
        localStorage.clear();
        const { newProgress } = await import('/src/data/edition.ts');
        const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
        window.__game.scene.getScene('Title').loadIntoRegistry(true);
        const r = window.__game.registry;
        r.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
        r.set('ultraquantum', { ...newProgress(), tips: (await import('/src/ultraquantum/tips.ts')).ALL_TIPS, told: ['gift'], opened: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] });
        r.set('qumatessence', 100000);
      });
      await jumpToScene('Hub', {});
      await settle(4);
      await page.evaluate(async () => {
        const { OverworldScene } = await import('/src/scenes/OverworldScene.ts');
        OverworldScene.guardianRoster().find((g) => g.id === 'sklodowskaCurie').open(window.__game.scene.getScene('Hub'));
      });
      await settle(2);
      for (const label of ['▶ CATACLYSM', 'Unlock Phonon']) {
        const press = await clickText([label]);
        if (!press.clicked) problems.push(`Superposition Mode: ${why(press)}`);
      }
      const bought = await page.evaluate(() => [window.__game.registry.get('unlockedMoves').includes('ultimateCataclysm'), window.__game.registry.get('qumatessence')]);
      expect('Cataclysm in Superposition Mode', bought.join() === 'true,60000', bought);
      const { levels, sold, thrown, stats } = await page.evaluate(async () => {
        const { shelfOf } = await import('/src/ultraquantum/upgrades.ts');
        const { throwsQuantum, isCloud } = await import('/src/ultraquantum/progress.ts');
        const { findMaterialByName } = await import('/src/data/materials.ts');
        const { showStatsPanel } = await import('/src/scenes/panels/hubStations.ts');
        const { setUltraposition } = await import('/src/data/edition.ts');
        const { openEverything } = await import('/src/ultraquantum/ultraposition.ts');
        const r = window.__game.registry;
        const hub = window.__game.scene.getScene('Hub');
        const had = r.get('ultraquantum');
        const [sold, thrown] = [[], []];
        r.set('playerForm', findMaterialByName('Niobium'));
        r.set('andersonDopant', 'Iron');
        // An ordinary impurity with a bought upgrade, and an ultraquantum one without any.
        for (const change of [{ upgraded: ['magnonPulse', 'tunnelStrike'] }, { impurities: ['Iron'], impurity: 'Iron' }]) {
          r.set('ultraquantum', { ...had, ...change });
          sold.push(shelfOf(r, 'feynman').offers(r).map((o) => o.id).sort().join());
          thrown.push(r.get('unlockedMoves').filter((id) => !isCloud(id) && throwsQuantum(r, id)).sort().join());
        }
        hub.closeDialogue();
        showStatsPanel(hub);
        const walk = (list) => list.flatMap((o) => [...(typeof o.text === 'string' ? [o.text] : []), ...(o.list ? walk(o.list) : [])]);
        const stats = walk(hub.dialogueContainer.list);
        r.set('unlockedMoves', [...new Set([...r.get('unlockedMoves'), 'maelstrom'])]);
        setUltraposition(true);
        openEverything(r);
        setUltraposition(false);
        const table = r.get('moveLevels');
        return { levels: ['maelstrom', 'ultimateCataclysm', 'fibonacciWeave'].map((id) => table[id]), sold, thrown, stats };
      });
      expect('what Feynman levels', sold.join(' / ') === thrown.join(' / ') && thrown.every(Boolean), { sold, thrown });
      expect('the levels of the new attacks in Ultraposition Mode', levels.join() === '3,3,3', levels);
      expect('Coherence at the Stats station', stats.includes('Coherence'), stats);
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'sold in Superposition Mode, given in Ultraposition Mode, and levelled where it is thrown' };
    } finally {
      // Its page opened everything, and the save of that is not for the tests after it.
      await page.evaluate(() => localStorage.clear()).catch(() => {});
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // Feynman is paid before he asks, so nothing but an answer leads away from his
  // questions: the key to the Lab does nothing there, and the label of a touchscreen that
  // leads to the Lab is off. In the list before it both work.
  async function testPaidQuestion() {
    return onPhone(async () => {
      const problems = [];
      await page.evaluate(async () => {
        localStorage.clear();
        const { switchEdition } = await import('/src/data/edition.ts');
        const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
        await switchEdition(true);
        const r = window.__game.registry;
        for (const [key, value] of Object.entries(finishedOriginal())) r.set(key, value);
        r.set('moveLevels', {});
        r.set('qumatessence', 500000);
        r.set('ultraquantum', { ...r.get('ultraquantum'), told: ['gift'], opened: [7], upgraded: ['tunnelStrike', 'magnonPulse', 'thermalFluctuation'] });
      });
      const read = () =>
        page.evaluate(() => {
          const s = window.__game.scene.getScene('Overworld');
          const hint = s.panelChrome.tapTarget;
          return { here: window.__game.scene.isActive('Overworld') && !s.leaving, hint: !!hint?.visible, purse: window.__game.registry.get('qumatessence') };
        });
      for (const tab of ['original', 'UQ']) {
        await jumpToScene('Overworld', { world: 7, regenerate: true });
        await settle(4);
        await page.evaluate(async () => {
          const { OverworldScene } = await import('/src/scenes/OverworldScene.ts');
          const s = window.__game.scene.getScene('Overworld');
          if (s.dialogueActive) s.closeDialogue();
          OverworldScene.guardianRoster().find((g) => g.id === 'feynman').open(s);
        });
        await settle(3);
        if (tab === 'UQ' && !(await tap('UQ offers'))) problems.push('no button of the edition');
        await settle(3);
        const level = (await game.buttons(page)).find((b) => b.text.startsWith('Level to'));
        if (!level || !(await tap(level.text))) {
          problems.push(`${tab}: no level on offer`);
          continue;
        }
        await settle(4);
        const paid = await read();
        if (paid.purse === 500000) problems.push(`${tab}: nothing was paid`);
        if (paid.hint) problems.push(`${tab}: the label to the Lab stands over the question`);
        await game.pressable(page);
        await page.keyboard.press('Enter');
        await settle(6);
        if (!(await read()).here) problems.push(`${tab}: the key to the Lab leaves a paid question`);
        await page.evaluate(() => window.__game.registry.set('qumatessence', 500000));
      }
      // Away from a question the key works as ever.
      await jumpToScene('Overworld', { world: 7, regenerate: true });
      await settle(4);
      await page.evaluate(() => window.__game.scene.getScene('Overworld').closeDialogue());
      await game.pressable(page);
      await page.keyboard.press('Enter');
      if (!(await waitScene('Hub'))) problems.push('the key to the Lab does nothing any more');
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'both kinds of question stay until they are answered' };
    });
  }

  // Whatever the order of collecting, choosing, changing the version and loading: the
  // edition gives back all that was collected and the choice made last, and the original
  // game all of it but what belongs to the edition.
  // The first chapter of the road is told in whichever world it is entered, and the end
  // of a quantum epoch only the first time.
  // After the chapter of what a guardian learned its panel opens on the ultraquantum
  // offers, with nothing to press in between, and so does a guardian in the Lab whose
  // offers nobody has been through. Their text comes as the player leaves, and from then on
  // the usual offers come first again. Bloch shows his map then.
  async function testOpensOnTheNew() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      const problems = [];
      const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);
      const start = (scene, data, progress) =>
        page.evaluate(
          async ({ scene, data, progress }) => {
            const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
            const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
            const r = window.__game.registry;
            for (const [key, value] of Object.entries(finishedOriginal())) r.set(key, value);
            r.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
            r.set('tutorialTipsEnabled', true);
            r.set('ultraquantum', { ...r.get('ultraquantum'), walking: true, tips: ['roads', 'road', 'essence', 'guardian'], essence: {}, ...progress });
            r.remove('mapState');
            const manager = window.__game.scene;
            manager.getScenes(true).forEach((s) => manager.stop(s.scene.key));
            manager.start(scene, data);
          },
          { scene, data, progress }
        );
      const panel = () =>
        page.evaluate(() => {
          const walk = (list) => list.flatMap((o) => [...(typeof o.text === 'string' && o.visible ? [o.text] : []), ...(o.list ? walk(o.list) : [])]);
          const s = window.__game.scene.getScenes(true)[0];
          const open = s.dialogueContainer;
          return open?.active ? { offers: !!open.getData('ultraquantumOffers'), says: walk(open.list) } : null;
        });
      const press = async (label) => {
        await game.pressable(page);
        const pressed = await clickText([label]);
        if (!pressed.clicked) problems.push(why(pressed));
        await settle(3);
        return pressed.clicked;
      };
      // The guardian in the middle of its world, or its figure in the Lab.
      const meet = async (world) => {
        await game.pressable(page);
        await page.evaluate((world) => {
          const s = window.__game.scene.getScenes(true)[0];
          if (!world) {
            s.playerTile = { ...s.midTile };
            return s['talkToGuardian']();
          }
          const { x, y } = s.constructor.guardianSlot(world);
          s.children.list.filter((o) => o.type === 'Rectangle' && o.input).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0].emit('pointerdown', { id: 0 });
        }, world);
        await settle(3);
        return panel();
      };
      for (const [world, chapter, tip] of [[1, 'What Noether learned', 'UQ Attacks and Coherence'], [2, 'What Bloch learned', 'The Ultraportals']]) {
        const before = Array.from({ length: world }, (_, i) => i + 1);
        await start('Overworld', { world, regenerate: true }, { told: ['gift', ...before.slice(0, -1).map((w) => `learned${w}`)], opened: before, passed: before });
        if (!(await waitScene('Overworld'))) return { pass: false, detail: `World ${world} never opened` };
        await settle(4);
        let now = await meet();
        if (!now?.says.includes(chapter)) return { pass: false, detail: `the chapter of World ${world}: ${JSON.stringify(now)}` };
        let pages = 0;
        while (pages < 4 && !now?.offers && (await offers(['Next ▶', 'Onward']))) {
          await press((await offers(['Next ▶'])) ? 'Next ▶' : 'Onward');
          pages++;
          now = await panel();
        }
        expect(`what follows the chapter of World ${world}`, now?.offers, now);
        if (!(await press('Farewell'))) continue;
        now = await panel();
        expect(`the text of the offers of World ${world} as one leaves them`, now?.says.includes(tip), now);
        await press('Got it');
        expect(`nothing else in World ${world}`, !(await panel()), await panel());
        now = await meet();
        expect(`the next visit in World ${world}`, now && !now.offers && !now.says.includes(tip), now);
      }
      await start('Hub', {}, { told: ['gift', 'learned3', 'learned4'], opened: [1, 2, 3, 4] });
      if (!(await waitScene('Hub'))) return { pass: false, detail: 'the Lab never opened' };
      await settle(4);
      let now = await meet(4);
      expect('Landau in the Lab', now?.offers, now);
      await press('Usual offers');
      await press('Got it');
      now = await panel();
      expect('the usual offers of Landau', now && !now.offers, now);
      await press('Farewell');
      now = await meet(4);
      expect('Landau the second time', now && !now.offers, now);
      await press('Farewell');
      // Nothing ultraquantum was beaten yet, so Dresselhaus has nothing to take on that page.
      now = await meet(3);
      expect('Dresselhaus with nothing new', now && !now.offers, now);
      await press('Farewell');
      now = await meet(2);
      expect('Bloch in the Lab', now && !now.offers, now);
      const kept = await page.evaluate(async () => (await import('/src/ultraquantum/tips.ts')).tipPages(window.__game.registry).map((p) => p.title));
      expect('the page on the two buttons', kept.includes('Ultraquantum Offers'), kept);
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'the new offers stand first until they are seen, on the road and in the Lab' };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  async function testToldOnce() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      const enter = async (world, told, passed) => {
        await page.evaluate(async ([told, passed]) => {
          const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
          const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
          const r = window.__game.registry;
          for (const [key, value] of Object.entries(finishedOriginal())) r.set(key, value);
          r.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
          r.set('storyScreens', true);
          r.set('rivalDefeated', Object.fromEntries(passed.map((world) => [world, true])));
          r.set('ultraquantum', { ...r.get('ultraquantum'), walking: true, opened: passed, passed, told });
        }, [told, passed]);
        await jumpToScene('Overworld', { world, regenerate: true });
        await settle(4);
      };
      const shows = (text) => page.evaluate((text) => {
        const walk = (list) => list.some((o) => o.text === text || (o.list && walk(o.list)));
        return walk(window.__game.scene.getScene('Overworld').children.list);
      }, text);
      const problems = [];
      await enter(5, [], []);
      if (!(await shows('The Gift'))) problems.push('the first chapter is not told in World 5');
      // What a guardian learned is owed until it is read, however the player comes to
      // the row again.
      await enter(1, ['gift'], [1]);
      const step = async (dy) => {
        await page.evaluate((dy) => {
          const s = window.__game.scene.getScene('Overworld');
          // No wild and no token on the tiles of this walk.
          s.maybeTriggerEncounter = s.maybeCollectToken = () => {};
          if (dy < 0) s.playerTile = { x: s.midTile.x, y: s.midTile.y + 1 };
          s.tryMove(0, dy);
        }, dy);
        await page.waitForFunction(() => !window.__game.scene.getScene('Overworld').moving, { timeout: 10000 });
        await settle(4);
        return page.evaluate(() => window.__game.scene.getScene('Overworld').dialogueActive);
      };
      if (!(await step(-1)) || !(await shows('What Noether learned'))) problems.push('what Noether learned is not told on her row');
      else {
        await resolveOverworldDialogue(15);
        if (await step(1)) problems.push('a panel opens beside the row of Noether');
        if (await step(-1)) problems.push('the row of Noether opens after her chapter was read');
      }
      await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        delete s.maybeTriggerEncounter;
        delete s.maybeCollectToken;
      });
      await enter(10, ['gift', 'end1'], [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      await page.evaluate(() => window.__game.scene.getScene('Overworld')['endQuantumEpoch']());
      await settle(2);
      if (await shows('The first time through')) problems.push('the end of an epoch is told twice');
      else if (!(await until(() => window.__game.scene.getScene('Overworld').world === 1 && window.__game.registry.get('ultraquantum').epoch === 2, null, 15000))) problems.push('the next epoch does not begin');
      // The ending says who was calling, so nothing asks it afterwards, though a player of
      // Ultraposition Mode can come there without the road.
      await enter(10, ['lab', 'answer', 'field'], []);
      const at = (epoch, world) =>
        page.evaluate(
          async ([epoch, world]) => {
            const { chooseQuantumEpoch, openWholeRoad } = await import('/src/ultraquantum/road.ts');
            const r = window.__game.registry;
            if (epoch === 3) {
              r.set('ultraquantum', { ...r.get('ultraquantum'), epoch: 3, unlocked: 3, met: true });
              openWholeRoad(r);
            } else chooseQuantumEpoch(r, epoch);
            r.set('ultraquantum', { ...r.get('ultraquantum'), tips: (await import('/src/ultraquantum/tips.ts')).ALL_TIPS });
            return world;
          },
          [epoch, world]
        ).then(async () => {
          await jumpToScene('Overworld', { world, regenerate: true });
          await settle(4);
        });
      await at(3, 1);
      if (await shows('The Gift')) problems.push('the first chapter is told after the ending');
      await at(1, 10);
      await page.evaluate(() => window.__game.scene.getScene('Overworld')['endQuantumEpoch']());
      await settle(2);
      if (await shows('The first time through')) problems.push('the end of an epoch is told after the ending');
      else if (!(await until(() => window.__game.scene.getScene('Overworld').world === 1 && window.__game.registry.get('ultraquantum').epoch === 2, null, 15000))) problems.push('no epoch follows the first one after the ending');
      return { pass: !problems.length, detail: problems.join(' | ') || 'each is told once, in whichever world the road begins, and none after the ending' };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // A mirage is read from the painted figure of the real one, also while the figures
  // of the last Lab are painted ahead, and the title keeps nothing of the version before.
  async function testReadFigure() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      await settle(4);
      const got = await page.evaluate(async () => {
        const { paintFiguresAhead } = await import('/src/art/guardians/figure.ts');
        const { makeAiGuardian, nodesOf } = await import('/src/ultraquantum/aiGuardian.ts');
        const title = window.__game.scene.getScene('Title');
        const count = () => title.children.list.length;
        const before = count();
        for (const extended of [false, true, false, true]) await title['play'](extended);
        const after = count();
        const worlds = [3, 6];
        await new Promise((done) => {
          const waiting = [...worlds];
          paintFiguresAhead(title, () => {
            const world = waiting.shift();
            if (!world) return void done();
            return (scene) => makeAiGuardian(scene, world, 1);
          });
        });
        // The canvas of a figure goes from -40 to 40 and from -45 to 35.
        const cut = Array.from({ length: 10 }, (_, i) => i + 1).filter((world) => nodesOf(title, world).some(({ x, y }) => Math.abs(x) > 37 || Math.abs(y + 5) > 37));
        return { before, after, cut, nodes: worlds.map((world) => nodesOf(title, world).length) };
      });
      const problems = [];
      if (got.after !== got.before) problems.push(`the title grew from ${got.before} to ${got.after} objects`);
      if (got.cut.length) problems.push(`a node at the edge of the picture in the mirage of World ${got.cut.join(', ')}`);
      if (got.nodes.some((n) => n < 15)) problems.push(`a mirage of ${got.nodes.join(' and ')} nodes`);
      return { pass: !problems.length, detail: problems.join(' | ') || `${got.nodes.join(' and ')} nodes, and the title as large as before` };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // A label is drawn once when it is made, with the picture that Phaser's own constructor
  // gives it (ui/textOnce.ts), and an offer on the road is drawn once as it opens.
  async function testLabelsDrawnOnce() {
    if (!(await openRichLab(1))) return { pass: false, detail: 'the Lab never opened' };
    const lab = await page.evaluate(async () => {
      const { renderer } = window.__game;
      if (!renderer.gl) return { problems: ['no WebGL to count on'] };
      const hub = window.__game.scene.getScene('Hub');
      const { LAB_STATIONS } = await import('/src/scenes/panels/hubStations.ts');
      if (!window.__sent) {
        window.__sent = { n: 0 };
        const send = renderer.canvasToTexture;
        renderer.canvasToTexture = function (canvas, ...rest) {
          // The empty canvas of a new Text goes up at one by one.
          if (canvas.width * canvas.height > 1) window.__sent.n++;
          return send.call(this, canvas, ...rest);
        };
      }
      const problems = [];
      const probe = hub.add.text(0, 0, 'x');
      const Text = probe.constructor;
      probe.destroy();
      const pixels = ({ canvas }) => {
        const sheet = Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height }).getContext('2d', { willReadFrequently: true });
        sheet.drawImage(canvas, 0, 0);
        return sheet.getImageData(0, 0, canvas.width, canvas.height).data;
      };
      const styles = {
        plain: {},
        padded: { padding: { x: 12, y: 6 }, backgroundColor: '#35307a' },
        spaced: { padding: 4, lineSpacing: 7, letterSpacing: 2, wordWrap: { width: 120 }, align: 'center' },
      };
      let alike = 0;
      for (const [name, style] of Object.entries(styles)) {
        for (const words of ['Farewell', '\u00c4\u00e4net\u00f6n \u00c5bo ja pitk\u00e4 rivi', '']) {
          const from = window.__sent.n;
          const mine = hub.add.text(0, 0, words, { fontSize: '17px', ...style });
          const times = window.__sent.n - from;
          const own = new Text(hub, 0, 0, words, { fontSize: '17px', ...style });
          const [a, b] = [pixels(mine), pixels(own)];
          if (times > 1) problems.push(`a ${name} label "${words}" is drawn ${times} times`);
          if (mine.width !== own.width || mine.height !== own.height || a.length !== b.length || a.some((v, i) => v !== b[i])) problems.push(`a ${name} label "${words}" has another picture`);
          else alike++;
          mine.destroy();
          own.destroy();
        }
      }
      // Every label of the panels that have the most.
      let made = 0;
      const text = hub.add.text;
      hub.add.text = function (...given) {
        const from = window.__sent.n;
        const label = text.apply(this, given);
        made++;
        if (window.__sent.n - from > 1) problems.push(`"${String(given[2]).slice(0, 20)}" is drawn ${window.__sent.n - from} times as it is made`);
        return label;
      };
      for (const station of LAB_STATIONS) {
        station.onClick(hub);
        hub.closeDialogue();
      }
      delete hub.add.text;
      // The wheel of the edition, whose words and colours are mostly what they were.
      const { MeterChip } = await import('/src/ultraquantum/meter.ts');
      const wheel = new MeterChip(hub, () => {}, () => {});
      const view = { shown: true, free: true, mayAsk: true, level: 120, size: 300, inState: false, held: false, explained: false };
      const draws = (change) => {
        const from = window.__sent.n;
        wheel.show(Object.assign(view, change));
        return window.__sent.n - from;
      };
      draws({});
      const turns = [draws({ free: false }), draws({ level: 150 }), draws({ inState: true })];
      wheel.destroy();
      if (turns.join() !== '0,1,0') problems.push(`the wheel draws its words ${turns.join(', ')} times as the turn, the number and the state change`);
      return { problems, made, alike };
    });
    if (lab.problems.length) return { pass: false, detail: lab.problems.slice(0, 5).join(' | ') };
    if (lab.made < 100) return { pass: false, detail: `only ${lab.made} labels in the panels` };
    await jumpToScene('Overworld', { world: 2, regenerate: true });
    if (!(await waitOverworldActive(2))) return { pass: false, detail: 'World 2 never opened' };
    await settle(4);
    const offers = await page.evaluate(() => {
      const s = window.__game.scene.getScene('Overworld');
      const times = ['Press Space to talk with Bloch', 'Press Space to challenge\nceriumzirkonaattipyrokloorigolem', 'Press Space to cross into The Curved Spaces'].map((offer) => {
        const from = window.__sent.n;
        s['showPrompt'](s['guardianPrompt'], offer);
        return window.__sent.n - from;
      });
      // What is set later is drawn again.
      const from = window.__sent.n;
      s['guardianPrompt'].setText('Another offer');
      return { times, later: window.__sent.n - from };
    });
    if (offers.times.some((n) => n !== 1) || offers.later !== 1) return { pass: false, detail: `the offers on the road are drawn ${offers.times.join(', ')} times, and a later change ${offers.later}` };
    return { pass: true, detail: `${lab.made} labels of the panels and three offers are drawn once, ${lab.alike} compared with Phaser's own` };
  }

  // What an open panel does beyond what is seen of it. Nothing is measured while nothing stands
  // over the panel, and a text or a question whose size has to be found is not drawn at each
  // size that is tried, since each drawing goes up to the graphics card.
  async function testWorkOfPanels() {
    if (!(await openRichLab(2))) return { pass: false, detail: 'the Lab never opened' };
    const r = await page.evaluate(async () => {
      const game = window.__game;
      const { renderer, registry } = game;
      if (!renderer.gl) return { problems: ['no WebGL to count on'] };
      const { showOrderingQuestion } = await import('/src/ultraquantum/orderingPanel.ts');
      const { ORDERING_QUESTIONS } = await import('/src/ultraquantum/orderingQuestions.ts');
      const hub = game.scene.getScene('Hub');
      const guardians = Object.values(game.scene.getScene('Overworld').constructor['WORLD_GUARDIANS']);
      const frames = (n) => new Promise((done) => game.events.once('postrender', () => (n > 1 ? frames(n - 1).then(done) : done())));
      const flat = (list) => list.flatMap((o) => (o.list ? flat(o.list) : [o]));
      const problems = [];

      const chrome = hub['panelChrome'];
      const collect = chrome['collect'];
      let looks = 0;
      chrome['collect'] = function (...args) {
        looks++;
        return collect.apply(this, args);
      };
      const during = async (n) => {
        looks = 0;
        await frames(n);
        return looks;
      };
      hub.closeDialogue();
      hub['showMaterialdex']();
      if (await during(4)) problems.push('the Qumatex is measured in each frame for a counter that it does not show');
      if (hub.tokenText.visible) problems.push('the counter stands over the Qumatex');
      hub.closeDialogue();
      guardians.find((g) => g.id === 'noether').open(hub);
      if (!(await during(4)) || !hub.tokenText.visible) problems.push('the counter is not placed over Noether');
      // One panel gives way to another with nothing in between.
      const old = hub.dialogueContainer;
      hub.dialogueContainer = hub.add.container(0, 0).setDepth(100);
      old.destroy(true);
      await frames(2);
      if (hub.tokenText.visible) problems.push('the counter of one panel stays over the next one');
      delete chrome['collect'];

      const sent = new Map();
      const send = renderer.canvasToTexture;
      renderer.canvasToTexture = function (canvas, ...rest) {
        // The empty canvas of a new Text goes up at one by one.
        if (canvas.width * canvas.height > 1) sent.set(canvas, (sent.get(canvas) ?? 0) + 1);
        return send.call(this, canvas, ...rest);
      };
      const total = () => [...sent.values()].reduce((a, b) => a + b, 0);
      let smaller = 0;
      let most = 0;
      try {
        registry.set('storyLength', 'detailed');
        for (const g of guardians) {
          hub.closeDialogue();
          sent.clear();
          g.open(hub);
          const quote = flat(hub.dialogueContainer.list).find((o) => o.style?.fontStyle === 'italic' && o.text.length > 100);
          if (!quote) problems.push(`${g.id} says nothing`);
          else if (sent.get(quote.canvas) > 2) problems.push(`the line of ${g.id} is drawn ${sent.get(quote.canvas)} times`);
          if (quote && parseFloat(quote.style.fontSize) < 21) smaller++;
        }
        if (smaller < 5) problems.push(`only ${smaller} guardians have a line that has to be set smaller`);
        hub.closeDialogue();
        const panel = () => hub.children.list.findLast((o) => o.type === 'Container' && o.depth === 100);
        for (const q of ORDERING_QUESTIONS) {
          sent.clear();
          showOrderingQuestion(hub, q, () => {});
          const check = (when) => {
            const made = flat(panel().list).filter((o) => typeof o.text === 'string').length;
            most = Math.max(most, total() - made);
            // A plate is drawn again with its number and its colour, and a question alone is
            // drawn before it is known whether it fits.
            if (total() > (when === 'asked' ? 2 : 1) * made + 20) problems.push(`"${q.prompt.slice(0, 24)}" ${when} sends ${total()} pictures for ${made} texts`);
          };
          check('asked');
          await new Promise((done) => setTimeout(done, 260));
          const plates = panel().list.filter((o) => o.input);
          plates.slice(0, 2).forEach((o) => o.emit('pointerdown'));
          sent.clear();
          plates[2].emit('pointerdown');
          check('answered');
          panel().destroy(true);
        }
      } finally {
        delete renderer.canvasToTexture;
        if (renderer.canvasToTexture !== send) renderer.canvasToTexture = send;
      }
      return { problems, smaller, most, questions: ORDERING_QUESTIONS.length };
    });
    if (r.problems.length) return { pass: false, detail: `${r.problems.length}: ${r.problems.slice(0, 5).join(' | ')}` };
    return { pass: true, detail: `${r.smaller} lines are set smaller and drawn once more, and ${r.questions} ordering questions are not drawn at each size that is tried (at most ${r.most} pictures more than texts)` };
  }

  // A guardian asks the questions of a paid level: what can be pressed lights up under the
  // pointer, and a touch beside it takes it, as on every other panel.
  async function testPlatesOfAPaidQuestion(shape) {
    return onPhone(async () => {
      const problems = [];
      await page.evaluate(async () => {
        localStorage.clear();
        const { switchEdition } = await import('/src/data/edition.ts');
        const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
        await switchEdition(true);
        const r = window.__game.registry;
        for (const [key, value] of Object.entries(finishedOriginal())) r.set(key, value);
        r.set('moveLevels', {});
        r.set('qumatessence', 500000);
        r.set('ultraquantum', { ...r.get('ultraquantum'), told: ['gift'], opened: [7], upgraded: ['tunnelStrike', 'magnonPulse', 'thermalFluctuation'] });
      });
      await jumpToScene('Hub');
      if (!(await waitScene('Hub'))) return { pass: false, detail: 'the Lab never opened' };
      await settle(4);
      await page.evaluate(async () => {
        const { showUpgrades } = await import('/src/ultraquantum/upgradePanel.ts');
        const hub = window.__game.scene.getScene('Hub');
        hub.closeDialogue();
        showUpgrades(hub, 'feynman');
      });
      await game.pressable(page);
      const level = (await game.buttons(page)).find((b) => b.text.startsWith('Level to'));
      if (!level || !(await clickText([level.text])).clicked) return { pass: false, detail: 'no level on offer' };
      await settle(4);
      // The plates of the question, where a finger lands just beside each, and whether the plate
      // gets another look as the pointer comes over it.
      const plates = () =>
        page.evaluate(() => {
          const { scene, scale, canvas } = window.__game;
          const panel = scene.getScene('Hub').children.list.findLast((o) => o.type === 'Container' && o.depth === 100);
          const at = canvas.getBoundingClientRect();
          const title = panel.list.find((o) => typeof o._text === 'string')?.text;
          return panel.list
            .filter((o) => o.input?.enabled)
            .map((o) => {
              const plate = o.list ? o.list[0] : o;
              const b = plate.getBounds();
              const look = () => plate.canvas.toDataURL();
              const before = look();
              o.emit('pointerover');
              const lit = look() !== before;
              o.emit('pointerout');
              return { title, lit, number: o.list?.[2].text, x: at.left + ((b.left - 6) * at.width) / scale.gameSize.width, y: at.top + (b.centerY * at.height) / scale.gameSize.height };
            });
        });
      for (let i = 0; i < 3; i++) {
        const here = await plates();
        if (here.length !== 3) return { pass: false, detail: `${here.length} things to order` };
        if (!here[i].lit) problems.push(`the thing ${i + 1} has no light under the pointer`);
        await game.pressable(page);
        await page.touchscreen.tap(here[i].x, here[i].y);
        await settle(3);
        const now = await plates();
        if (i < 2 && now[i]?.number !== `${i + 1}`) return { pass: false, detail: [...problems, `a touch beside the thing ${i + 1} does not take it`].join(' | ') };
      }
      const [goOn, more] = await plates();
      if (more || !/^(Right!|The right order)$/.test(goOn?.title)) return { pass: false, detail: [...problems, 'three things taken do not answer'].join(' | ') };
      if (!goOn.lit) problems.push('Go on has no light under the pointer');
      await game.pressable(page);
      await page.touchscreen.tap(goOn.x, goOn.y);
      await settle(4);
      if ((await plates())[0]?.title === goOn.title) problems.push('a touch beside Go on does nothing');
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'three things and Go on light up, and take a touch beside them' };
    }, shape);
  }

  // The crystal in the row of the current form sparkles for as long as the page stands, and
  // turning to the other page takes that with it.
  async function testPagesOfStats() {
    return onPhone(async () => {
      await page.evaluate(async () => {
        localStorage.clear();
        const { switchEdition } = await import('/src/data/edition.ts');
        const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
        await switchEdition(true);
        for (const [key, value] of Object.entries(finishedOriginal())) window.__game.registry.set(key, value);
      });
      await jumpToScene('Hub');
      if (!(await waitScene('Hub'))) return { pass: false, detail: 'the Lab never opened' };
      await settle(4);
      const turn = async (to) => {
        await page.evaluate(async (to) => {
          const { showStatsPanel } = await import('/src/scenes/panels/hubStations.ts');
          const hub = window.__game.scene.getScene('Hub');
          if (to === 'open') return showStatsPanel(hub);
          const walk = (list) => list.flatMap((o) => [o, ...(o.list ? walk(o.list) : [])]);
          walk(hub.dialogueContainer.list).find((o) => o.text === to && o.input?.enabled).emit('pointerdown', hub.input.activePointer);
        }, to);
        await settle(2);
        await game.pressable(page);
        return page.evaluate(() => {
          const hub = window.__game.scene.getScene('Hub');
          return { tweens: hub.tweens.getTweens().length, counter: hub.tokenText.visible };
        });
      };
      await page.evaluate(() => window.__game.scene.getScene('Hub').closeDialogue());
      const before = await turn('open');
      let now = before;
      for (let i = 0; i < 6; i++) {
        await turn('Essences');
        now = await turn('Attributes');
      }
      if (now.tweens > before.tweens) return { pass: false, detail: `after six turns of the page ${now.tweens} tweens run, and ${before.tweens} at the start` };
      if (!before.counter || !now.counter) return { pass: false, detail: 'the counter is not over the Stats' };
      return { pass: true, detail: `${now.tweens} tweens before and after six turns of the page` };
    });
  }

  // A walked world fills up again, one thing for each that went: on any of the tiles that
  // suit it, each as likely as the others, with the way through left open, and without
  // measuring the whole map for it.
  async function testRefill() {
    const problems = [];
    const seen = [];
    for (const world of [1, 6]) {
      await page.evaluate(() => window.__game.registry.set('worldSize', 'nano'));
      await jumpToScene('Overworld', { world, regenerate: true });
      if (!(await waitOverworldActive(world))) return { pass: false, detail: `World ${world} never opened` };
      await settle(2);
      const r = await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        const [H, W] = [s.walkable.length, s.walkable[0].length];
        s.playerTile = { ...s.startTile };
        const key = (x, y) => `${x},${y}`;
        const passable = () => {
          const queue = [[s.startTile.x, s.startTile.y]];
          const seen = new Set([key(...queue[0])]);
          for (const [x, y] of queue) {
            for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
              if (!s.walkable[ny]?.[nx] || s.encounterTiles[ny][nx] || seen.has(key(nx, ny))) continue;
              seen.add(key(nx, ny));
              queue.push([nx, ny]);
            }
          }
          return seen.has(key(s.goalTile.x, s.goalTile.y));
        };
        // One of its sprites goes, and the tile under it is empty.
        const take = (sprites, tiles) => {
          const [one] = sprites.splice(Math.floor(Math.random() * sprites.length), 1);
          if (!one) return;
          tiles[one.y][one.x] = tiles === s.encounterTiles ? null : 0;
          one.container.destroy();
          one.label?.destroy();
        };
        let measured = 0;
        const width = s.walkableRunWidth;
        s.walkableRunWidth = function (...at) {
          measured++;
          return width.apply(this, at);
        };
        const out = { closed: 0, crowded: 0, missing: 0, over: 0, most: 0, tiles: 0 };
        const rounds = 60;
        for (let i = 0; i < rounds; i++) {
          take(s.crystalSprites, s.encounterTiles);
          take(s.tokenSprites, s.tokenTiles);
          measured = 0;
          s.refillHidden();
          out.most += measured / rounds;
          if (!passable()) out.closed++;
          if (s.encounterTiles.some((row) => row.filter(Boolean).length > 1)) out.crowded++;
          // A row takes one crystal, and a small world can have one more of them than it has rows out of
          // sight. So one may stay away as long as no tile suits it.
          const left = s.respawnTiles();
          const room = left.some((t) => !s.encounterTiles[t.y].some(Boolean) && s.walkableRunWidth(t.x, t.y) >= 2 && s.leavesWayOpen(t));
          if ((s.crystalSprites.length < s.wildTarget && room) || (s.tokenSprites.length < s.tokenTarget && left.length)) out.missing++;
          if (s.crystalSprites.length > s.wildTarget || s.tokenSprites.length > s.tokenTarget) out.over++;
        }
        delete s.walkableRunWidth;
        // Where one wild falls, over many draws from the same ground, and no sprite for it. A
        // full world leaves few rows for one more, so only six others stand there.
        while (s.crystalSprites.length > 6) take(s.crystalSprites, s.encounterTiles);
        // The road cut down to two tiles, with a crystal on one of them in one row: a second one
        // beside it in the next row would close the way.
        const free = new Set(s.respawnTiles().map((t) => key(t.x, t.y)));
        const pinch = s.respawnTiles().find(({ x, y }) => !s.encounterTiles[y].some(Boolean) && [key(x + 1, y), key(x, y + 1), key(x + 1, y + 1)].every((k) => free.has(k)));
        if (pinch) {
          for (const y of [pinch.y, pinch.y + 1]) {
            s.walkable[y] = s.walkable[y].map((open, x) => open && (x === pinch.x || x === pinch.x + 1));
            s.routeGround[y] = s.routeGround[y].map((open, x) => open && s.walkable[y][x]);
          }
          s.encounterTiles[pinch.y + 1][pinch.x] = s.wildPool()[0];
          out.pinched = s.respawnTiles().some((t) => t.x === pinch.x + 1 && t.y === pinch.y) && !s.leavesWayOpen({ x: pinch.x + 1, y: pinch.y });
        }
        const ground = s.respawnTiles();
        out.tiles = ground.length;
        const fits = ground.filter((t) => !s.encounterTiles[t.y].some(Boolean) && s.walkableRunWidth(t.x, t.y) >= 2 && s.leavesWayOpen(t));
        const draws = new Map(fits.map((t) => [key(t.x, t.y), 0]));
        out.outside = 0;
        s.addCrystalSprite = (x, y) => {
          s.encounterTiles[y][x] = null;
          if (draws.has(key(x, y))) draws.set(key(x, y), draws.get(key(x, y)) + 1);
          else out.outside++;
        };
        const each = 20;
        for (let i = 0; i < each * fits.length; i++) s.respawnWild(s.surveyRespawnGround());
        delete s.addCrystalSprite;
        out.fits = fits.length;
        const chi = [...draws.values()].reduce((sum, n) => sum + (n - each) ** 2 / each, 0);
        out.off = (chi - fits.length + 1) / Math.sqrt(2 * (fits.length - 1));
        return out;
      });
      const at = `World ${world}`;
      if (!r.pinched) problems.push(`${at}: no place to try where a crystal would close the way`);
      if (r.closed) problems.push(`${at}: the way was closed ${r.closed} times`);
      if (r.crowded) problems.push(`${at}: two crystals in a row ${r.crowded} times`);
      if (r.missing) problems.push(`${at}: something stayed away ${r.missing} times`);
      if (r.over) problems.push(`${at}: more stood there than at the start ${r.over} times`);
      if (r.outside) problems.push(`${at}: ${r.outside} crystals on ground that does not suit them`);
      if (!(r.fits > 20 && r.off < 6)) problems.push(`${at}: the crystals do not fall evenly over its ${r.fits} tiles (${r.off.toFixed(1)} sigma)`);
      if (r.most > r.tiles / 4) problems.push(`${at}: a refill measures ${r.most.toFixed(0)} of the ${r.tiles} tiles`);
      seen.push(`${r.most.toFixed(1)} of ${r.tiles} tiles measured, ${r.off.toFixed(1)} sigma`);
    }
    await page.evaluate(() => ['worldSize', 'mapState'].forEach((name) => window.__game.registry.remove(name)));
    if (problems.length) return { pass: false, detail: problems.join(' | ') };
    return { pass: true, detail: seen.join(' and ') };
  }

  // The line of the Lab says that a Decoherence spreads until the ending is told, and never after it.
  async function testLineOfTheLab() {
    const all = Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((w) => [w, true]));
    const runs = [
      ['a new run', { epoch: 1, epochUnlocked: 1, rivalDefeated: {} }, /is spreading/],
      ['nine golems fallen', { epoch: 1, epochUnlocked: 1, rivalDefeated: { ...all, 10: undefined } }, /is spreading/],
      ['the ending told', { epoch: 1, epochUnlocked: 1, rivalDefeated: all }, /is stabilized/],
      ['the second epoch begun', { epoch: 2, epochUnlocked: 2, rivalDefeated: {} }, /is stabilized/],
      ['the third epoch begun', { epoch: 3, epochUnlocked: 3, rivalDefeated: {} }, /is stabilized/],
      ['back in the first epoch', { epoch: 1, epochUnlocked: 3, rivalDefeated: {} }, /is stabilized/],
    ];
    const problems = [];
    for (const [what, run, wanted] of runs) {
      await page.evaluate(async (run) => {
        await (await import('/src/data/edition.ts')).switchEdition(false);
        const r = window.__game.registry;
        for (const [key, value] of Object.entries({ superpositionMode: false, epochProgress: {}, tutorialTipsEnabled: false, ...run })) r.set(key, value);
      }, run);
      await jumpToScene('Hub', {});
      if (!(await waitScene('Hub'))) return { pass: false, detail: `${what}: the Lab never opened` };
      const line = await page.evaluate(() => window.__game.scene.getScene('Hub').children.list.map((o) => o.text ?? '').filter((t) => /Decoherence/.test(t)));
      if (line.length !== 1 || !wanted.test(line[0])) problems.push(`${what}: the Lab says ${JSON.stringify(line)}`);
    }
    return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'it spreads until the last golem falls, and is stabilized from then on in every epoch' };
  }

  // The large painted pictures that no scene shows any more are let go as scenes change,
  // and what the last scene used stays (art/keptPictures.ts).
  async function testKeptPictures() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(GAME_URL);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      const found = await page.evaluate(async () => {
        const { dropOldPictures, keepPicture } = await import('/src/art/keptPictures.ts');
        const { addCanvasTexture } = await import('/src/art/paintedTexture.ts');
        const { textures } = window.__game;
        const take = (key) => {
          keepPicture(key, key);
          if (!textures.exists(key)) addCanvasTexture(textures, key, Object.assign(document.createElement('canvas'), { width: 1000, height: 1000 }));
        };
        // Twenty scenes, each with a picture of its own and one that all of them use.
        const lost = [];
        for (let i = 0; i < 20; i++) {
          take('kept-all');
          take(`kept-${i}`);
          dropOldPictures(textures);
          if (!textures.exists('kept-all') || !textures.exists(`kept-${i}`)) lost.push(i);
        }
        const left = Array.from({ length: 20 }, (_, i) => i).filter((i) => textures.exists(`kept-${i}`));
        // One scene that takes more than there is room for keeps all of it.
        const big = Array.from({ length: 14 }, (_, i) => `kept-big-${i}`);
        big.forEach(take);
        dropOldPictures(textures);
        const gone = big.filter((key) => !textures.exists(key)).length;
        // The change of scene itself asks for it.
        const { changeScene } = await import('/src/ui/sceneChange.ts');
        changeScene(window.__game.scene.getScene('Title'), 'Hub');
        await new Promise((done) => window.__game.scene.getScene('Hub').events.once('create', done));
        const after = Array.from({ length: 20 }, (_, i) => i).filter((i) => textures.exists(`kept-${i}`)).length;
        // The plate of a chapter goes before pictures that were used longer ago.
        // The calls by hand also take what the Lab on the screen shows, so no frame is drawn after them.
        window.__game.loop.stop();
        const { makePlate } = await import('/src/ultraquantum/plates.ts');
        const plates = () => Object.keys(textures.list).filter((key) => key.startsWith('story-plate-uq-passing')).length;
        for (let i = 0; i < 7; i++) take(`kept-lab-${i}`);
        makePlate(window.__game.scene.getScene('Hub'), 'uq-passing').destroy();
        const read = plates();
        dropOldPictures(textures);
        take('kept-more-0');
        take('kept-more-1');
        dropOldPictures(textures);
        dropOldPictures(textures);
        const plate = { read, still: plates(), lab: Array.from({ length: 7 }, (_, i) => i).filter((i) => textures.exists(`kept-lab-${i}`)).length };
        return { lost, left, gone, after, plate };
      });
      const { lost, left, gone, after, plate } = found;
      const fine = !lost.length && !gone && left.length >= 5 && left.length <= 10 && left.at(-1) === 19 && left.every((i, n) => !n || i === left[n - 1] + 1) && after < left.length && plate.read === 1 && plate.still === 0 && plate.lab >= 5;
      return { pass: fine, detail: fine ? 'the last few stay, the oldest go, and the plate of a chapter before them' : JSON.stringify(found) };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  async function testAnyOrder() {
    const desk = page;
    await wirePage();
    try {
      await page.goto(`${GAME_URL}${GAME_URL.includes('?') ? '&' : '?'}ultraquantum`);
      if (!(await waitScene('Title', 60000))) return { pass: false, detail: 'the title never opened' };
      const { problems, checks } = await page.evaluate(async (seed) => {
        const { edition, switchEdition } = await import('/src/data/edition.ts');
        const { persistFromRegistry } = await import('/src/data/save.ts');
        const { EDITION_CRYSTALS, PLAYER_MOVE_IDS, allCrystals } = await import('/src/data/materials.ts');
        const { FRANKLIN_PASSIVE_IDS } = await import('/src/data/passives.ts');
        const { changeRoad } = await import('/src/ultraquantum/road.ts');
        const title = window.__game.scene.getScene('Title');
        const r = window.__game.registry;
        let state = seed;
        const rand = () => (state = (state * 48271) % 2147483647) / 2147483647;
        const pick = (list) => list[Math.floor(rand() * list.length)];
        await switchEdition(true);
        const own = { unlockedMoves: ['maelstrom', 'ultimateCataclysm', 'fibonacciWeave'], passivesUnlocked: ['elasticScattering'], discoveredMaterials: EDITION_CRYSTALS.map((m) => m.name) };
        const both = { unlockedMoves: PLAYER_MOVE_IDS, passivesUnlocked: FRANKLIN_PASSIVE_IDS, discoveredMaterials: allCrystals().map((m) => m.name) };
        const crystals = new Map([...allCrystals(), ...EDITION_CRYSTALS].map((m) => [m.name, m]));
        const alien = new Set(Object.values(own).flat());
        const nameOf = (item) => item.name ?? item;
        const problems = [];
        let checks = 0;
        for (let run = 0; run < 250 && problems.length < 3; run++) {
          localStorage.clear();
          await switchEdition(rand() < 0.5);
          title.loadIntoRegistry(false);
          const has = Object.fromEntries(Object.keys(own).map((field) => [field, new Set(r.get(field).map(nameOf))]));
          let form = r.get('playerForm')?.name ?? null;
          const trail = [];
          for (let step = 0; step < 12; step++) {
            const extended = !!edition();
            const what = pick(['collect', 'collect', 'collect', 'form', 'switch', 'load', 'road']);
            trail.push(`${extended ? 'UQ' : 'original'} ${what}`);
            if (what === 'collect' || what === 'form') {
              const field = what === 'form' ? 'discoveredMaterials' : pick(Object.keys(own));
              const name = pick(extended && rand() < 0.5 ? own[field] : both[field]);
              const crystal = crystals.get(name);
              if (what === 'form') r.set('playerForm', crystal), (form = name);
              if (!has[field].has(name)) r.set(field, [...r.get(field), field === 'discoveredMaterials' ? { name, type: crystal.type } : name]);
              has[field].add(name);
              persistFromRegistry(r);
            } else if (what === 'road') extended && changeRoad(r);
            else {
              if (what === 'switch') await switchEdition(!extended);
              title.loadIntoRegistry(false);
            }
            const seen = (name) => !!edition() || !alien.has(name);
            for (const field of Object.keys(own)) {
              checks++;
              const [want, got] = [[...has[field]].filter(seen), r.get(field).map(nameOf)].map((list) => list.sort().join());
              if (want !== got) problems.push(`${field} is ${got} and not ${want} after ${trail.join(', ')}`);
            }
            const now = r.get('playerForm')?.name ?? null;
            if (seen(form) ? now !== form : alien.has(now)) problems.push(`the crystal is ${now} and not ${form} after ${trail.join(', ')}`);
          }
        }
        return { problems: problems.map((p) => p.slice(0, 500)), checks };
      }, SEED + 1);
      return problems.length ? { pass: false, detail: problems.slice(0, 3).join(' | ') } : { pass: true, detail: `${checks} comparisons over 250 random orders` };
    } finally {
      await page.close().catch(() => {});
      page = desk;
    }
  }

  // The tabs of Bloch: the table of each road with its epochs, the way to the last Lab
  // once it is open, and no button for any of it in the Lab's console. Each quantum epoch
  // is found again as it was left. The last Lab lies behind World 10 like a next world,
  // and its way back leads there.
  async function testBlochRoads() {
    return onPhone(async () => {
      const problems = [];
      const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);
      const words = (key) =>
        page.evaluate((key) => {
          const walk = (list) => list.flatMap((o) => [...(o.visible && (o.text || o.name) ? [o.text || o.name] : []), ...(o.list ? walk(o.list) : [])]);
          return walk(window.__game.scene.getScene(key).children.list);
        }, key);
      // The title says which version it is, in both directions of the switch.
      await page.evaluate(async () => {
        localStorage.clear();
        await window.__game.scene.getScene('Title').play(true);
      });
      await settle(6);
      expect('the title of the edition', (await words('Title')).includes('Ultraquantum edition') && (await page.evaluate(() => window.__game.scene.getScene('Title').backdropExtended)), await words('Title'));
      problems.push(...(await phoneFaults('the title of the edition')));
      await page.evaluate(() => window.__game.scene.getScene('Title').play(false));
      await settle(6);
      expect('the title of the original game', !(await words('Title')).includes('Ultraquantum edition') && !(await page.evaluate(() => window.__game.scene.getScene('Title').backdropExtended)), await words('Title'));
      await page.evaluate(() => window.__game.scene.getScene('Title').play(true));

      await page.evaluate(async () => {
        const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
        const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
        const r = window.__game.registry;
        for (const [key, value] of Object.entries(finishedOriginal())) r.set(key, value);
        r.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
        r.set('ultraquantum', { ...r.get('ultraquantum'), told: ['gift'], opened: [1, 2], unlocked: 2, epoch: 2, passed: [1], away: { rivalDefeated: { 1: true }, visitedWorlds: [1, 2] } });
      });
      const read = () =>
        page.evaluate(async () => {
          const { loadSave } = await import('/src/data/save.ts');
          const { ultraquantum: u, rivalDefeated, visitedWorlds, epoch } = loadSave(false);
          const s = window.__game.scene.getScene('Overworld');
          return { walking: u.walking, quantum: u.epoch, passed: u.passed.join(), kept: Object.keys(u.epochs).join(), epoch, gates: Object.keys(rivalDefeated).length, visited: visitedWorlds.length, world: s.world, lab: !!s.lab, light: s.quantum };
        });
      const bloch = async () => {
        await jumpToScene('Hub', {});
        await settle(4);
        await page.evaluate(async () => {
          const { OverworldScene } = await import('/src/scenes/OverworldScene.ts');
          OverworldScene.guardianRoster().find((g) => g.id === 'bloch').open(window.__game.scene.getScene('Hub'));
        });
        await settle(4);
      };
      const press = async (label) => {
        const done = await tap(label);
        await settle(4);
        expect(label.replace('\n', ' '), done, 'not on offer');
        return done;
      };
      // World 1 has a name on each road, and the button carries the one of the road shown.
      const WORLD_1 = ['Travel to The Mean Fields', 'Travel to The Broken Fields'];
      const travelTo = async () => ((await words('Hub')).includes(WORLD_1[1]) ? WORLD_1[1] : WORLD_1[0]);
      const go = async (label) => {
        label ??= await travelTo();
        if (!(await press(label)) || !(await waitScene('Overworld'))) return { failed: label };
        await settle(4);
        return read();
      };
      // The land stands, with its prompts, and nothing leads out of it yet.
      const stands = (lab) =>
        until((lab) => {
          const s = window.__game.scene.getScene('Overworld');
          return window.__game.scene.isActive('Overworld') && !!s.lab === lab && !s.leaving && !!s.gatePrompt?.active;
        }, lab, 15000);
      const maps = () => page.evaluate(() => window.__game.textures.getTextureKeys().filter((k) => k.startsWith('qumatuomi-ultraquantum')).length);

      await jumpToScene('Hub', {});
      await settle(4);
      const console_ = await words('Hub');
      expect('no road in the console of the Lab', !console_.some((t) => /road|UQ|other lab|last lab/i.test(t) && !/^Bloch has/.test(t)), console_);

      await bloch();
      const first = await words('Hub');
      expect('the tabs', first.includes('Worlds') && first.includes('Ultraworlds') && !first.includes('Ultralab'), first);
      problems.push(...(await phoneFaults('the first road')));
      await press('Ultraworlds');
      const table = await words('Hub');
      expect('the epochs that have begun', table.includes('1') && table.includes('2') && !table.includes('3'), table);
      expect('the map of the ultraquantum road', (await maps()) > 0, await maps());
      problems.push(...(await phoneFaults('the ultraquantum road')));

      expect('the name of World 1 on the ultraquantum road', (await travelTo()) === WORLD_1[1], await words('Hub'));
      let now = await go();
      expect('onto the ultraquantum road', now.walking && now.quantum === 2 && now.passed === '1' && now.gates === 1 && now.world === 1 && now.light, now);
      await bloch();
      await press('1');
      now = await go();
      expect('back to quantum epoch 1', now.walking && now.quantum === 1 && now.gates === 10 && now.passed.split(',').length === 10 && now.kept === '2', now);
      await bloch();
      await press('2');
      now = await go();
      expect('quantum epoch 2 as it was left', now.quantum === 2 && now.passed === '1' && now.gates === 1 && now.kept === '1', now);
      await bloch();
      await press('Worlds');
      now = await go();
      expect('back to the first road', !now.walking && now.gates === 10 && now.visited === 10 && now.epoch === 3 && !now.light, now);

      // The last Lab, once the third golem of World 10 has fallen.
      await page.evaluate(() => {
        const r = window.__game.registry;
        const ten = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
        const whole = { rivalDefeated: Object.fromEntries(ten.map((w) => [w, true])), visitedWorlds: ten };
        r.set('ultraquantum', { ...r.get('ultraquantum'), unlocked: 3, epoch: 3, passed: ten, told: ['gift', 'lab'], epochs: {}, away: whole });
      });
      // A look at the other road before it says nothing of the next visit.
      await bloch();
      await press('Ultraworlds');
      await press('Worlds');
      await press('Ultralab');
      problems.push(...(await phoneFaults('the way to the last Lab')));
      await go('Travel to the Ultralab');
      await stands(true);
      now = await read();
      expect('into the last Lab', now.lab && now.walking && now.quantum === 3, now);
      await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        s.closeDialogue();
        s.playerTile = { ...s.startTile };
        s.facesBack = true;
        s.confirmGate();
      });
      const outside = await stands(false);
      now = await read();
      expect('back from the last Lab to World 10', outside && now.world === 10 && now.walking && now.light, now);
      await settle(4);
      await walkToMap();
      await pressAtPass();
      await settle(4);
      problems.push(...(await phoneFaults('the map at the end of the ultraquantum road')));
      await press('Step back');
      await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        s.closeDialogue();
        s.playerTile = { x: s.end().x, y: 2 };
        s.tryMove(0, -1);
      });
      const inside = await stands(true);
      expect('along the road into the last Lab', inside, await read());
      await bloch();
      expect('the table on coming back from the last Lab', (await travelTo()) === WORLD_1[1], await words('Hub'));
      // A run in the middle of the first epoch goes there and back while the edition is hidden.
      await page.evaluate(async () => {
        const { defaultSave } = await import('/src/data/save.ts');
        const { tutorialTipsSeen, ...fresh } = defaultSave(false);
        for (const [key, value] of Object.entries({ ...fresh, visitedWorlds: [1, 2, 3], rivalDefeated: { 1: true, 2: true }, metGuardians: ['noether', 'bloch'], blochUnlockedWorlds: [] })) window.__game.registry.set(key, value);
      });
      for (const [tab, there] of [['Ultraworlds', true], ['Worlds', false]]) {
        await bloch();
        await press(tab);
        now = await go();
        expect(`a run before the last epoch, ${tab.slice(0, 5)}`, now.walking === there && !!now.light === there && now.world === 1 && (there || (now.gates === 2 && now.visited === 3)), now);
      }

      // Superposition Mode has the road from the start, whatever epoch its save has stored.
      await page.evaluate(async () => {
        const { defaultSave } = await import('/src/data/save.ts');
        const { tutorialTipsSeen, ...fresh } = defaultSave(true);
        for (const [key, value] of Object.entries({ ...fresh, superpositionMode: true, epoch: 1, epochUnlocked: 1 })) window.__game.registry.set(key, value);
      });
      // All epochs of the original road are open with it, and each trip arrives in its own.
      const epochs = [];
      for (const epoch of [3, 2, 1]) {
        await bloch();
        await press(String(epoch));
        if ((await press('Travel to The Mean Fields')) && (await stands(false))) epochs.push(await page.evaluate(() => window.__game.registry.get('epoch')));
      }
      expect('the epochs of Superposition Mode', epochs.join() === '3,2,1', epochs);
      await bloch();
      await press('Ultraworlds');
      await press('Travel to The Broken Fields');
      const light = await until(() => window.__game.scene.isActive('Overworld') && window.__game.scene.getScene('Overworld').quantum, null, 15000);
      expect('the road in Superposition Mode', light, 'not walked');
      const earned = await page.evaluate(async () => {
        const { roadIsEarned } = await import('/src/ultraquantum/road.ts');
        const with_ = (table) => roadIsEarned({ get: (key) => table[key] });
        return [with_({}), with_({ superpositionMode: true }), with_({ epochProgress: {}, epoch: 3, rivalDefeated: Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((w) => [w, true])) })];
      });
      expect('when the road is earned', earned.join() === 'false,true,true', earned);

      // A rival that is stood up again at the map takes nothing back that was earned.
      const kept = await page.evaluate(async () => {
        const { roadIsEarned } = await import('/src/ultraquantum/road.ts');
        const { keepClearedEpoch } = await import('/src/data/epochs.ts');
        const table = { epochProgress: {}, epoch: 3, epochUnlocked: 3, rivalDefeated: Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((w) => [w, true])) };
        const registry = { get: (key) => table[key], set: (key, value) => (table[key] = value) };
        keepClearedEpoch(registry);
        table.rivalDefeated = { ...table.rivalDefeated };
        delete table.rivalDefeated[4];
        return roadIsEarned(registry);
      });
      expect('the road after a rival is stood up again', kept, kept);

      // What a guardian says as the player walks on from them, once and not before.
      const passing = await page.evaluate(async () => {
        const { layRoadNotes } = await import('/src/ultraquantum/roadNotes.ts');
        const { passingLine, noteTold, passingTold } = await import('/src/ultraquantum/story.ts');
        const { world, line } = passingLine(1);
        const scene = window.__game.scene.getScene('Overworld');
        const r = scene.game.registry;
        const before = r.get('ultraquantum');
        r.set('ultraquantum', { ...before, epoch: 1, told: [noteTold(world, 1)] });
        const words = () => scene.children.list.filter((o) => o.type === 'Container').flatMap((o) => o.list).filter((o) => o.text?.includes(line)).length;
        const notes = layRoadNotes(scene, world, scene['goalText']);
        const seen = [];
        for (const past of [-4, 0, 3]) {
          notes.step(40, past);
          seen.push(words());
        }
        layRoadNotes(scene, world, scene['goalText']).step(40, 4);
        seen.push(words(), r.get('ultraquantum').told.includes(passingTold(1)));
        r.set('ultraquantum', before);
        return seen;
      });
      expect('the line of a guardian in passing', passing.join() === '0,0,1,1,true', passing);

      // Ultraposition Mode chooses its epochs freely, so one that was passed over is as
      // untouched as before.
      const passedOver = await page.evaluate(async () => {
        const { setUltraposition, newProgress } = await import('/src/data/edition.ts');
        const { chooseQuantumEpoch, quantumRoadOf } = await import('/src/ultraquantum/road.ts');
        const table = { ultraquantum: newProgress(), superpositionMode: true, rivalDefeated: {}, visitedWorlds: [] };
        const registry = { get: (key) => table[key], set: (key, value) => (table[key] = value), remove: (key) => delete table[key] };
        const kept = localStorage.getItem('qm-rpg-save-superposition-v1-ultraquantum-ultraposition');
        setUltraposition(true);
        chooseQuantumEpoch(registry, 3);
        const road = quantumRoadOf(registry, 2);
        setUltraposition(false);
        const ordinary = quantumRoadOf(registry, 2);
        if (kept === null) localStorage.removeItem('qm-rpg-save-superposition-v1-ultraquantum-ultraposition');
        return [Object.keys(road.rivalDefeated).length, Object.keys(ordinary.rivalDefeated).length];
      });
      expect('an epoch passed over in Ultraposition Mode', passedOver.join() === '0,10', passedOver);
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'both roads and every epoch behind the tabs of Bloch, and the last Lab behind World 10' };
    });
  }

  // A finger that stays on the arrow walks into a portal and out of it once: the walk ends
  // where the scene does, and the way out does not lead in again before the finger is
  // lifted. The portal of a world comes and goes with Bloch's word for it.
  async function testHeldIntoPortal() {
    return onPhone(async () => {
      const problems = [];
      const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);
      await page.evaluate(async () => {
        localStorage.clear();
        const { switchEdition } = await import('/src/data/edition.ts');
        const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
        const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
        await switchEdition(true);
        const r = window.__game.registry;
        for (const [key, value] of Object.entries(finishedOriginal())) r.set(key, value);
        r.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
        r.set('majoranaUnlockedResults', ['Twisted Bilayer MoTe₂']);
        r.set('ultraquantum', { ...r.get('ultraquantum'), told: ['gift'], opened: [2] });
      });
      await jumpToScene('Overworld', { world: 1, regenerate: true });
      await settle(4);
      const standing = (want) =>
        until((want) => {
          const s = window.__game.scene.getScene('Overworld');
          return window.__game.scene.isActive('Overworld') && !s.leaving && !s.dialogueActive && !!s.terrainPlanCache && !!s.portal === want;
        }, want, 15000);
      const word = (portals) =>
        page.evaluate((portals) => {
          const r = window.__game.registry;
          r.set('ultraquantum', { ...r.get('ultraquantum'), portals });
          window.__game.scene.getScene('Overworld').closeDialogue();
        }, portals);
      await word('on');
      expect('the portal comes when Bloch opens it', await standing(true), 'none stands');
      await word('off');
      expect('the portal goes when Bloch closes it', await standing(false), 'it still stands');
      await word('on');
      if (!(await standing(true))) return { pass: false, detail: 'no portal to walk into', ...(problems.length && { detail: problems.join(' | ') }) };
      await settle(4);
      // A portal that only waits puts the player beside it, and not into a cloud where another
      // side is free.
      const beside = await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        const r = window.__game.registry;
        const known = r.get('majoranaUnlockedResults');
        const { x, y } = s.portal;
        const sides = [[0, 1], [-1, 0], [1, 0], [0, -1]].map(([dx, dy]) => [x + dx, y + dy]);
        const before = sides.map(([x, y]) => [s.walkable[y][x], s.encounterTiles[y][x], s.tokenTiles[y][x]]);
        const lay = (tiles) => sides.forEach(([x, y], i) => ([s.walkable[y][x], s.encounterTiles[y][x], s.tokenTiles[y][x]] = tiles[i]));
        const stands = { ...s.playerTile };
        r.set('majoranaUnlockedResults', []);
        const out = [[5, 0, 0, 0], [5, 5, 0, 5], [5, 5, 5, 5]].map((clouds) => {
          lay(clouds.map((n) => [true, null, n]));
          s.stepIntoPortal(s.portal);
          s.closeDialogue();
          return sides.findIndex(([x, y]) => x === s.playerTile.x && y === s.playerTile.y);
        });
        lay(before);
        r.set('majoranaUnlockedResults', known);
        s.playerTile = stands;
        s.camPos = { ...stands };
        return out;
      });
      expect('the side on which one comes out, with clouds beside the portal', beside.join() === '1,2,0', beside);
      // The arrow stays down through every change of scene, as under a finger.
      await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        window.__arrow = { dx: 0, dy: -1 };
        window.__arrived = 0;
        Object.defineProperty(s, 'touchPad', { configurable: true, get: () => ({ held: () => window.__arrow, setVisible() {}, destroy() {} }), set() {} });
        const arrive = s.arriveAt;
        s.arriveAt = function (x, y) {
          if (++window.__arrived > 60) throw new Error('the walk never ends');
          arrive.call(this, x, y);
        };
        const { x, y } = s.portal;
        s.walkable[y + 1][x] = true;
        s.encounterTiles[y + 1][x] = null;
        s.tokenTiles[y + 1][x] = 0;
        s.playerTile = { x, y: y + 1 };
        s.camPos = { x, y: y + 1 };
      });
      const inside = await until(() => window.__game.scene.isActive('Overworld') && !!window.__game.scene.getScene('Overworld').place, null, 12000);
      const steps = await page.evaluate(() => window.__arrived);
      expect('into the portal with the arrow held', inside && steps < 60, { inside, steps });
      if (inside) {
        await page.evaluate(() => (window.__game.scene.getScene('Overworld').portalRests = 0));
        await page.evaluate(() => {
          const s = window.__game.scene.getScene('Overworld');
          window.__lands = 0;
          const make = s.generatePlace;
          s.generatePlace = function (into) {
            window.__lands++;
            make.call(this, into);
          };
          // The world is laid out as slowly as on a slow device.
          const { create } = s;
          s.create = function (data) {
            delete s.create;
            create.call(this, data);
            for (const from = performance.now(); performance.now() < from + 900; );
          };
          s.closeDialogue();
          s.arriveAt(s.portal.x, s.portal.y);
        });
        await until(() => window.__game.scene.isActive('Overworld') && !window.__game.scene.getScene('Overworld').place, null, 12000);
        await sleep(2000);
        const out = await page.evaluate(() => {
          const s = window.__game.scene.getScene('Overworld');
          return { place: !!s.place, lands: window.__lands };
        });
        expect('out of the portal with the arrow held', !out.place && out.lands === 0, out);
      }
      await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        window.__arrow = { dx: 0, dy: 0 };
        for (const own of ['touchPad', 'arriveAt', 'generatePlace']) delete s[own];
      });
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: `one land for one press, after ${steps} steps, and the portal follows the word of Bloch` };
    });
  }

  // Every ordering question stays inside the field and is large enough for a
  // finger, at the largest text, in both states of its panel.
  // Every page of the Tutorial station, in both versions of the game, has the picture of what
  // it explains on the stage over its text. The picture is measured by what is painted of it,
  // drawn alone: it is there, and it stays on its stage, which lies between the title and the
  // text. After a walk through all rows nothing of the pictures is left behind.
  async function testTutorialPictures(fontScale, languageId = 'en') {
    const walked = {};
    const problems = [];
    for (const edition of [false, true]) {
      await page.evaluate(
        async ({ edition, fontScale, languageId }) => {
          await (await import('/src/i18n/index.ts')).chooseLanguage(languageId);
          await (await import('/src/data/edition.ts')).switchEdition(edition);
          const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
          const r = window.__game.registry;
          for (const [key, value] of Object.entries(finishedOriginal())) r.set(key, value);
          r.set('ultraquantum', { ...r.get('ultraquantum'), opened: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], finished: true });
          r.set('fontScale', fontScale);
          r.remove('mapState');
          const manager = window.__game.scene;
          manager.getScenes(true).forEach((s) => manager.stop(s.scene.key));
          manager.start('Hub', {});
        },
        { edition, fontScale, languageId }
      );
      if (!(await until(() => window.__game.scene.isActive('Hub'), null, 12000))) return { pass: false, detail: 'the Lab never opened' };
      await sleep(400);
      const walk = await page.evaluate(
        async ({ edition, W, H }) => {
          const { showTutorialTopics } = await import('/src/scenes/panels/hubStations.ts');
          const { visibleTutorialPages } = await import('/src/data/tutorial.ts');
          const tips = (await import('/src/data/edition.ts')).edition()?.tipPages(window.__game.registry) ?? [];
          const topics = [...visibleTutorialPages(window.__game.registry), ...tips].slice(edition ? -tips.length : 0);
          const first = edition ? visibleTutorialPages(window.__game.registry).length : 0;
          const hub = window.__game.scene.getScene('Hub');
          const frame = () => new Promise((done) => hub.events.once('postupdate', done));
          const listening = () => hub.events.listenerCount('update');
          const problems = [];
          const flat = (list) => list.flatMap((o) => [o, ...(o.list ? flat(o.list) : [])]);
          const select = (i) => {
            hub.closeDialogue();
            hub.tutorialSelectedIndex = i;
            hub.tutorialPage = 0;
            showTutorialTopics(hub);
          };
          // What the Lab itself paints ahead when it opens is over once the number holds.
          let quiet = listening();
          for (let still = 0; still < 30; still++) {
            await frame();
            if (listening() !== quiet) [quiet, still] = [listening(), 0];
          }
          // The part of the canvas that `only` paints, with nothing else drawn.
          const painted = async (only) => {
            const hidden = [];
            for (let o = only; o; o = o.parentContainer) {
              for (const other of (o.parentContainer ?? hub.children).list) {
                if (other === o || !other.visible) continue;
                other.visible = false;
                hidden.push(other);
              }
            }
            const canvas = document.createElement('canvas');
            canvas.width = W;
            canvas.height = H;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            // Phaser's own snapshot misreads a drawing buffer larger than the canvas.
            await new Promise((done) => window.__game.events.once('postrender', () => done(ctx.drawImage(window.__game.canvas, 0, 0, W, H))));
            hidden.forEach((other) => (other.visible = true));
            const { data } = ctx.getImageData(0, 0, W, H);
            const box = { left: W, top: H, right: 0, bottom: 0, dots: 0 };
            for (let i = 0; i < W * H; i++) {
              if (Math.max(Math.abs(data[4 * i] - data[0]), Math.abs(data[4 * i + 1] - data[1]), Math.abs(data[4 * i + 2] - data[2])) < 40) continue;
              const [x, y] = [i % W, Math.floor(i / W)];
              box.dots++;
              box.left = Math.min(box.left, x);
              box.right = Math.max(box.right, x + 1);
              box.top = Math.min(box.top, y);
              box.bottom = Math.max(box.bottom, y + 1);
            }
            return box;
          };
          const { displayScale } = await import('/src/art/displayScale.ts');
          const scale = displayScale();
          const stages = new Set();
          for (let i = 0; i < topics.length; i++) {
            const { id, title } = topics[i];
            select(first + i);
            const parts = flat(hub.dialogueContainer.list);
            const picture = parts.find((o) => o.name === id);
            if (!picture) {
              problems.push(`"${title}" has no picture`);
              continue;
            }
            const around = picture.parentContainer.list;
            const stage = around[around.indexOf(picture) - 1].getBounds();
            stages.add(`${Math.round(stage.top)} to ${Math.round(stage.bottom)}`);
            for (const text of around.filter((o) => typeof o.text === 'string' && o.text)) {
              const b = text.getBounds();
              if (Math.min(b.bottom, stage.bottom) - Math.max(b.top, stage.top) > 0) problems.push(`"${title}": "${text.text.slice(0, 20)}" lies over the picture`);
            }
            if (flat(picture.list).some((o) => o.input?.enabled)) problems.push(`"${title}": something in the picture can be pressed`);
            // What is large is painted over some frames, and then it fades in.
            for (let n = 0; n < 400 && listening() > quiet; n++) await frame();
            if (listening() > quiet) problems.push(`"${title}": still painting`);
            const until = performance.now() + 320;
            while (performance.now() < until) await frame();
            const box = await painted(picture);
            if (box.dots < 150) problems.push(`"${title}": its picture is empty, ${box.dots} pixels`);
            else if (box.left < stage.left || box.right > stage.right || box.top < stage.top || box.bottom > stage.bottom)
              problems.push(`"${title}": painted from ${box.left}, ${box.top} to ${box.right}, ${box.bottom}, and its stage is ${[stage.left, stage.top, stage.right, stage.bottom].map(Math.round)}`);
          }
          if (stages.size > 1) problems.push(`the pictures stand at ${[...stages]}, not in one place`);
          // Once more as fast as it goes, by the rows of the list, and closed on the last one.
          hub.closeDialogue();
          const before = new Set(Object.keys(window.__game.textures.list));
          for (let i = 0; i < topics.length; i++) {
            select(first + i);
            const rows = flat(hub.dialogueContainer.list).filter((o) => o.input?.enabled && typeof o.text === 'string' && o.getBounds().centerX < W * 0.36);
            // A row takes no press right after its panel opened (ui/pressGrace.ts), so its clock is put on.
            performance.now = () => Performance.prototype.now.call(performance) + 1000;
            rows[(i + 1) % rows.length].emit('pointerdown', { id: 0 });
            delete performance.now;
          }
          hub.closeDialogue();
          for (let n = 0; n < 400 && listening() > quiet; n++) await frame();
          const left = {
            listeners: listening() - quiet,
            tweens: hub.tweens.getTweens().filter((t) => t.targets?.some((o) => o instanceof Phaser.GameObjects.GameObject && !o.scene)).length,
            objects: hub.children.list.filter((o) => topics.some(({ id }) => o.name === id)).length,
            // A slow machine lowers its resolution on the way, and what is painted for it is
            // painted again then. The bodies of the crystals are let go and painted anew by
            // a rule of their own (art/crystals.ts).
            textures: displayScale() === scale ? Object.keys(window.__game.textures.list).filter((key) => !before.has(key) && !key.startsWith('crystal-')) : [],
          };
          if (left.listeners > 0 || left.tweens || left.objects || left.textures.length) problems.push(`left behind: ${JSON.stringify(left)}`);
          return { problems, topics: topics.length };
        },
        { edition, W: CANVAS_W, H: CANVAS_H }
      );
      problems.push(...walk.problems);
      walked[edition ? 'edition' : 'original'] = walk.topics;
    }
    await page.evaluate(async () => (await import('/src/i18n/index.ts')).chooseLanguage('en'));
    if (walked.original < 18 || walked.edition < 25) problems.push(`too few pages: ${JSON.stringify(walked)}`);
    return problems.length ? { pass: false, detail: `${problems.length}: ${problems.slice(0, 8).join(' | ')}` } : { pass: true, detail: `${walked.original} and ${walked.edition} pages, each with its picture on the stage` };
  }

  // Every feature of the edition is explained once, when it first matters, and is kept at
  // the Tutorial station after that. With Tutorial Tips off it only joins the station, and
  // the original game has none of it. Every text fits, on a phone at the largest size too.
  async function testEditionTips() {
    return onPhone(async () => {
      const problems = [];
      const expect = (what, ok, got) => ok || problems.push(`${what}: ${JSON.stringify(got)}`);
      const begin = (scene, data, { progress = {}, on = true, version = true } = {}) =>
        page.evaluate(
          async ({ scene, data, progress, on, version }) => {
            const { switchEdition } = await import('/src/data/edition.ts');
            const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
            const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
            const r = window.__game.registry;
            await switchEdition(version);
            for (const [key, value] of Object.entries(finishedOriginal())) r.set(key, value);
            r.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
            r.set('tutorialTipsEnabled', on);
            r.set('ultraquantum', { ...r.get('ultraquantum'), tips: [], ...progress });
            r.remove('mapState');
            const manager = window.__game.scene;
            manager.getScenes(true).forEach((s) => manager.stop(s.scene.key));
            if (data.world && scene === 'Battle') data.wild = (await import('/src/data/materials.ts')).getWildPool(data.world)[0];
            manager.start(scene, data);
          },
          { scene, data, progress, on, version }
        );
      const met = () => page.evaluate(() => window.__game.registry.get('ultraquantum').tips);
      const titles = () =>
        page.evaluate(() => {
          const walk = (list) => list.flatMap((o) => [...(typeof o.text === 'string' ? [o.text] : []), ...(o.list ? walk(o.list) : [])]);
          return window.__game.scene.getScenes(true).flatMap((s) => walk(s.children.list.filter((o) => o.list && o.depth === 100)));
        });
      const told = async (title) => {
        for (let i = 0; i < 40; i++) {
          if ((await titles()).includes(title)) return true;
          await sleep(100);
        }
        return false;
      };

      // In a fight: the meter before the first turn, with the turn kept, and the state
      // before the first entry.
      await begin('Battle', { world: 4, ultraquantum: true, attackMultiplier: 1, isRival: false }, { progress: { walking: true, meter: 60 } });
      expect('the meter is explained', (await waitScene('Battle')) && (await told('The UQ Meter')), await titles());
      const during = await page.evaluate(() => {
        const s = window.__game.scene.getScene('Battle');
        const wheel = s['uq'].chip;
        const frame = s.children.list.find((o) => o.list && o.depth === 100).list[0].getBounds();
        return { kept: s['turnLock'], left: frame.left, wheel: !!wheel };
      });
      expect('the turn is kept, and the wheel stays in sight', during.kept && during.wheel && during.left > 110, during);
      await clickText(['Got it']);
      expect('the turn after the tip', (await waitTurnFree(5000)) === 'free', await titles());
      const enter = () => page.evaluate(() => window.__game.scene.getScene('Battle')['uq']['enter']());
      await enter();
      expect('the state is explained before it begins', (await told('The Ultraquantum State')) && !(await page.evaluate(() => window.__game.scene.getScene('Battle')['uq'].inState)), await titles());
      await clickText(['Got it']);
      expect('the state begins after its tip', await until(() => window.__game.scene.getScene('Battle')['uq'].inState, null, 5000), await titles());
      expect('what was met in the fight', (await met()).join() === 'meter,state', await met());

      // A guardian's offers, the first time only, and what the station then lists.
      const offers = () =>
        page.evaluate(async () => {
          const s = window.__game.scene.getScene('Hub');
          s.closeDialogue();
          (await import('/src/ultraquantum/upgradePanel.ts')).showUpgrades(s, 'majorana');
        });
      await begin('Hub', {}, { progress: { opened: [1, 5], told: ['gift'] } });
      await waitScene('Hub');
      await settle(4);
      // They come first, and their text as the player leaves them.
      const leaves = async () => {
        await offers();
        await settle(4);
        const first = await titles();
        await game.pressable(page);
        await clickText(['Farewell']);
        return first;
      };
      const first = await leaves();
      expect('the offers of Majorana stand before their text', first.includes('Farewell') && !first.includes('UQ Hybrids and Fibonacci Anyons'), first);
      expect('the offers of Majorana are explained', await told('UQ Hybrids and Fibonacci Anyons'), await titles());
      await clickText(['Got it']);
      await settle(4);
      const rows = await page.evaluate(async () => {
        const { shelfOf } = await import('/src/ultraquantum/upgrades.ts');
        return shelfOf(window.__game.registry, 'majorana').offers(window.__game.registry).map((o) => o.label);
      });
      expect('Majorana lists the three Fibonacci hybrids from the start', rows.filter((name) => /Fibonacci/.test(name)).length === 3, rows);
      await leaves();
      await settle(4);
      expect('nothing is explained twice', !(await titles()).includes('UQ Hybrids and Fibonacci Anyons'), await titles());
      const pages = () => page.evaluate(async () => (await import('/src/ultraquantum/tips.ts')).tipPages(window.__game.registry).map((p) => p.title));
      expect('the pages of the station', (await pages()).join() === 'Two Roads,UQ Hybrids and Fibonacci Anyons,Ultraposition Mode', await pages());

      // Coming into the Lab with a road that was never walked, on, off, and in the
      // original game.
      await begin('Hub', {});
      expect('the two roads are explained in the Lab', await told('Two Roads'), await titles());
      await begin('Hub', {}, { on: false });
      await waitScene('Hub');
      await settle(12);
      expect('Tutorial Tips off', !(await titles()).length && (await met()).join() === 'roads', { shown: await titles(), met: await met() });
      await begin('Hub', {}, { version: false });
      await waitScene('Hub');
      await settle(12);
      expect('the original game', !(await titles()).length && !(await met()).length, { shown: await titles(), met: await met() });

      await begin('Hub', {}, { progress: { tips: ['roads'] } });
      await waitScene('Hub');
      await settle(4);
      // The Stats with an essence of every quasiparticle, at the text sizes of a phone.
      for (const size of [1.5, 2]) {
        await page.evaluate(async (size) => {
          const { QUASIPARTICLE_NAMES } = await import('/src/data/materials.ts');
          const { showStatsPanel } = await import('/src/scenes/panels/hubStations.ts');
          const r = window.__game.registry;
          const s = window.__game.scene.getScene('Hub');
          r.set('fontScale', size);
          r.set('ultraquantum', { ...r.get('ultraquantum'), opened: [1], essence: Object.fromEntries(Object.keys(QUASIPARTICLE_NAMES).map((k) => [k, 12])) });
          s.closeDialogue();
          showStatsPanel(s, true);
        }, size);
        await settle(2);
        const shown = await titles();
        expect('the Stats have a page of essences', shown.includes('Qumatessence') && shown.filter((t) => / essence$/.test(t)).length === 16 && shown.includes('Magnon essence'), shown);
        problems.push(...(await phoneFaults(`Stats at ${size}`)), ...(await game.panelOverflow(page)).map((o) => `Stats at ${size}: ${o}`));
      }
      await page.evaluate(() => window.__game.scene.getScene('Hub').closeDialogue());

      // The tip of Noether gives the numbers of the first epoch as the menu shows them, with
      // the usual double damage in the second one.
      const hits = await page.evaluate(async () => {
        const { attackFactor } = await import('/src/ultraquantum/rules.ts');
        const { TIPS } = await import('/src/ultraquantum/tips.ts');
        const WORDS = { 2: 'twice', 3: 'three times', 4: 'four times' };
        const plain = attackFactor(1, false);
        const wanted = [`${WORDS[plain]} harder`, `${WORDS[(2 * attackFactor(1, true)) / plain]} as hard again`];
        return { wanted, lacking: wanted.filter((words) => !TIPS.noether.body.includes(words)) };
      });
      expect('the numbers in the tip of Noether', !hits.lacking.length, hits);

      // Every text at every length, in both kinds of panel.
      const unfit = await page.evaluate(
        async ({ H, target, text, LEAST_LOW }) => {
          const { ALL_TIPS, meetTip } = await import('/src/ultraquantum/tips.ts');
          const { showTipPopup } = await import('/src/scenes/panels/tipPopup.ts');
          const { showNote } = await import('/src/ultraquantum/orderingPanel.ts');
          const r = window.__game.registry;
          const s = window.__game.scene.getScene('Hub');
          r.set('fontScale', 2);
          const out = [];
          for (const length of ['brief', 'detailed']) {
            r.set('storyLength', length);
            r.set('ultraquantum', { ...r.get('ultraquantum'), tips: [] });
            for (const id of ALL_TIPS) {
              if (id === 'ultraposition') continue;
              const { title, body } = meetTip(r, id);
              const inFight = /^(meter|state|stage\d)$/.test(id);
              const low = id === 'stage3';
              if (inFight) showNote(s, title, body, () => {}, low);
              else showTipPopup(s, title, [body]);
              const panel = inFight ? s.children.list.filter((o) => o.list && o.depth === 100).pop() : s.dialogueContainer;
              const b = panel.list[0].getBounds();
              if (b.top < (low ? LEAST_LOW : 0) || b.bottom > H) out.push(`${id}, ${length}: from ${b.top.toFixed(0)} to ${b.bottom.toFixed(0)}`);
              for (const o of panel.list) {
                if (o.input && o.input.hitArea.height < target) out.push(`${id}, ${length}: a plate ${o.input.hitArea.height} tall`);
                if (o.style && o.text && parseFloat(o.style.fontSize) < text) out.push(`${id}, ${length}: set at ${o.style.fontSize}`);
              }
              if (inFight) panel.destroy(true);
              else s.closeDialogue();
            }
          }
          return out;
        },
        { H: CANVAS_H, target: LEAST_TARGET, text: LEAST_TEXT, LEAST_LOW }
      );
      problems.push(...unfit);
      return problems.length ? { pass: false, detail: problems.slice(0, 8).join(' | ') } : { pass: true, detail: 'each feature once, kept at the station, none in the original game, and every text fits' };
    });
  }

  // The labels that stand on a world and on a fight: the column at the top left has one
  // edge and one face, the cloud of the counter ends before its word, the name of a rival is
  // either away or whole where the player can stand, its offer to be challenged is one plain
  // sentence where it fits on a line and keeps the name on a line of its own where it does
  // not, and the number of a hit is as large in the far view as at rest.
  async function testLabelsRead() {
    await resetRegistryOnly();
    await page.evaluate(async () => {
      const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
      window.__game.registry.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
      window.__game.registry.set('storyScreensEnabled', false);
      window.__game.registry.set('epochUnlocked', 2);
      window.__game.registry.set('fontScale', 1.5);
    });
    await jumpToScene('Overworld', { world: 10, regenerate: true });
    if (!(await waitScene('Overworld'))) return { pass: false, detail: 'World 10 never opened' };
    await settle(4);
    const problems = await page.evaluate(async () => {
      const out = [];
      const s = window.__game.scene.getScene('Overworld');
      if (s['dialogueActive']) s.closeDialogue();
      const texts = s.children.list.filter((o) => o.type === 'Text');
      const counter = s['tokenText'];
      const column = { world: texts.find((o) => /^World 10/.test(o.text)), epoch: texts.find((o) => /^Epoch/.test(o.text)), counter };
      for (const [name, label] of Object.entries(column)) {
        if (!label) out.push(`no ${name} label`);
        else if (label.style.fontFamily !== counter.style.fontFamily) out.push(`the ${name} label has the face ${label.style.fontFamily}`);
      }
      if (column.world && column.epoch && column.world.x + column.world.padding.left !== column.epoch.x + column.epoch.padding.left) out.push('the epoch line begins at another edge than the name of the world');
      // The cloud is told from the plate out to about 0.43 of its picture, and has to end a
      // pixel before the word, or the two read as touching.
      const { QumatessenceIcon } = await import('/src/art/tokens.ts');
      const draw = QumatessenceIcon.prototype.draw;
      let end = null;
      QumatessenceIcon.prototype.draw = function (mode, renderer, camera, matrix, at) {
        if (Math.abs(at.y - counter.getBounds().centerY) < 3) end = at.x + 0.43 * at.size;
        return draw.call(this, mode, renderer, camera, matrix, at);
      };
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r))));
      QumatessenceIcon.prototype.draw = draw;
      const word = counter.x + counter.padding.left;
      if (end === null || end > word - 1) out.push(`the cloud ends at ${end}, and the word begins at ${word}`);
      return out;
    });
    const stand = async (rows) => {
      await page.evaluate((rows) => {
        const s = window.__game.scene.getScene('Overworld');
        if (s['dialogueActive']) s.closeDialogue();
        const { x, y } = s['goalTile'];
        s['playerTile'] = { x, y: y + rows };
        Object.assign(s['camPos'], { x, y: y + rows });
      }, rows);
      await until(() => window.__game.scene.getScene('Overworld')['bossSprites'].length === 1, null, 20000);
      // One that is brought this near comes out of the air, which is not what is asked here.
      await page.evaluate(() => (window.__game.scene.getScene('Overworld')['bossSight'] = 99));
      await settle(4);
      return page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        const { label } = s['bossSprites'][0];
        return { alpha: label.visible ? label.alpha : 0, offer: s['gatePrompt'].visible ? s['gatePrompt'].getWrappedText().map((line) => line.trim()) : null };
      });
    };
    for (const rows of [6, 5, 4]) {
      const { alpha } = await stand(rows);
      if (alpha !== (rows > 5 ? 0 : 1)) problems.push(`the name of the rival ${rows} rows away stands at ${alpha.toFixed(2)}`);
    }
    const { sentence, name } = await page.evaluate(async () => {
      const { say, tr } = await import('/src/i18n/index.ts');
      return { sentence: say('{press} to challenge {rival}', { press: 'Press Space', rival: 'The Adapted' }), name: tr('The Adapted') };
    });
    // It fits on a line at Compact and on none at Large. At Normal that depends on the language.
    for (const size of [1, 1.5, 2]) {
      await page.evaluate((size) => {
        window.__game.registry.set('fontScale', size);
        // An offer is laid out once, and again only when it changes.
        window.__game.scene.getScene('Overworld')['gatePrompt'].setData('offer', null);
      }, size);
      const { offer } = await stand(1);
      const whole = offer?.join(' ') === sentence && (offer.length === 1 ? size < 2 : size > 1 && offer.at(-1) === name);
      if (!whole) problems.push(`at text size ${size} the offer reads ${JSON.stringify(offer)}`);
    }

    await jumpToScene('Battle', { wild: { name: 'Test Foe', type: 'metal', color: 0x7a8a99, variant: 'shard', moves: ['tunnelStrike'] }, world: 1, attackMultiplier: 1, isRival: false });
    if (!(await waitScene('Battle')) || (await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return { pass: false, detail: 'the battle never offered a turn' };
    const sizes = [];
    for (const zoom of [1, 0.55]) {
      sizes.push(
        await page.evaluate(async (zoom) => {
          const s = window.__game.scene.getScene('Battle');
          s.cameras.main.setZoom(zoom);
          s['popNumber'](false, '508', 'strong');
          const number = s.children.list.filter((o) => o.text === '508').pop();
          let last = 0;
          while (number.active) {
            if (number.alpha === 1) last = number.displayHeight * zoom;
            await new Promise((r) => requestAnimationFrame(r));
          }
          s.cameras.main.setZoom(1);
          return last;
        }, zoom)
      );
    }
    if (!sizes[0] || Math.abs(sizes[0] - sizes[1]) > 1) problems.push(`the number of a hit is ${sizes.map((h) => h.toFixed(0)).join(' and then ')} pixels tall`);
    return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'one column, a cloud before its word, a whole name and a number that keeps its size' };
  }

  // A page on the ultraquantum road can still be open when the line at the far edge comes up over
  // the pass. At every text size every page stands clear of that line, of the offer at the
  // pass and of the edge of the canvas.
  async function testPagesUnderTheLine(shape) {
    return onPhone(async () => {
      const problems = [];
      await page.evaluate(async () => {
        localStorage.clear();
        const { switchEdition } = await import('/src/data/edition.ts');
        const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
        const { changeRoad } = await import('/src/ultraquantum/road.ts');
        const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
        await switchEdition(true);
        const r = window.__game.registry;
        for (const [key, value] of Object.entries(finishedOriginal())) r.set(key, value);
        r.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
        r.set('storyScreens', 'off');
        r.set('ultraquantum', { ...r.get('ultraquantum'), told: ['gift'] });
        changeRoad(r);
      });
      let measured = 0;
      for (const size of [1, 1.5, 2]) {
        await page.evaluate((size) => window.__game.registry.set('fontScale', size), size);
        await jumpToScene('Overworld', { world: 1, regenerate: true });
        if (!(await waitOverworldActive(1))) return { pass: false, detail: 'World 1 never opened' };
        await resolveOverworldDialogue(15);
        await standAtPassMouth();
        const got = await page.evaluate(async (size) => {
          const { layRoadNotes, goalLine } = await import('/src/ultraquantum/roadNotes.ts');
          const { golemNote, noteTold, passingLine } = await import('/src/ultraquantum/story.ts');
          const s = window.__game.scene.getScene('Overworld');
          const r = window.__game.registry;
          if (!s.quantum) return { problems: ['the road is not the ultraquantum one'], count: 0 };
          const [line, offer] = [s['goalText'], s['gatePrompt']];
          const problems = line.visible && offer.visible ? [] : [`at text size ${size} no line or no offer at the pass`];
          const before = r.get('ultraquantum');
          let count = 0;
          const look = (what, world, epoch, told, step, later) => {
            r.set('ultraquantum', { ...before, epoch, told });
            const old = new Set(s.children.list);
            const notes = layRoadNotes(s, world, line);
            for (let i = 0; i <= (later ? 3 : 0); i++) notes.step(...step);
            const card = s.children.list.find((o) => !old.has(o) && o.list?.some((c) => c.texture?.key === 'uq-road-page'));
            if (!card) return problems.push(`${what} does not open`);
            for (const tween of s.tweens.getTweensOf(card)) tween.seek(1000);
            const b = card.getBounds();
            count++;
            for (const [name, plate] of [['the line at the far edge', line], ['the offer', offer]]) {
              const p = plate.getBounds();
              if (Math.min(b.right, p.right) > Math.max(b.left, p.left) && Math.min(b.bottom, p.bottom) > Math.max(b.top, p.top)) problems.push(`at text size ${size} ${what} (${b.top.toFixed()} to ${b.bottom.toFixed()}) crosses ${name} (${p.top.toFixed()} to ${p.bottom.toFixed()})`);
            }
            card.destroy();
          };
          for (let world = 1; world <= 10; world++) {
            line.setText(goalLine(r, world, false));
            for (const epoch of [1, 2, 3]) {
              const read = [noteTold(world, epoch)];
              look(`the page at gate ${world} in epoch ${epoch}`, world, epoch, [], [40, -20], epoch === 3 && world < 10);
              if (golemNote(world, epoch)) look(`the page beside golem ${world}`, world, epoch, read, [3, -20]);
              if (passingLine(epoch).world === world) look(`the line of a guardian in epoch ${epoch}`, world, epoch, read, [40, 3]);
            }
          }
          r.set('ultraquantum', before);
          return { problems, count };
        }, size);
        measured += got.count;
        problems.push(...got.problems);
      }
      return problems.length ? { pass: false, detail: `${problems.length}: ${problems.slice(0, 6).join(' | ')}` } : { pass: true, detail: `${measured} pages clear of the line at the far edge and of the offer at the pass` };
    }, shape);
  }

  // In the third epoch the page at the gate is empty at first. One who leaves the world before
  // its line has come finds the page again, and every other page is told as it opens, since
  // one that is beside a golem is often still open as the fight begins. A page leaves nothing
  // behind among the textures.
  async function testPageCutShort() {
    return onPhone(async () => {
      await page.evaluate(async () => {
        localStorage.clear();
        const { switchEdition } = await import('/src/data/edition.ts');
        const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
        const { changeRoad } = await import('/src/ultraquantum/road.ts');
        const { TUTORIAL_TIPS } = await import('/src/data/tutorial.ts');
        await switchEdition(true);
        const r = window.__game.registry;
        for (const [key, value] of Object.entries(finishedOriginal())) r.set(key, value);
        r.set('tutorialTipsSeen', Object.keys(TUTORIAL_TIPS));
        r.set('storyScreens', 'off');
        r.set('ultraquantum', { ...r.get('ultraquantum'), told: ['gift'] });
        changeRoad(r);
      });
      await jumpToScene('Overworld', { world: 1, regenerate: true });
      if (!(await waitOverworldActive(1))) return { pass: false, detail: 'World 1 never opened' };
      await resolveOverworldDialogue(15);
      const problems = await page.evaluate(async () => {
        const { layRoadNotes } = await import('/src/ultraquantum/roadNotes.ts');
        const { SURVEYOR_NOTES, golemNote, noteTold } = await import('/src/ultraquantum/story.ts');
        const s = window.__game.scene.getScene('Overworld');
        const r = window.__game.registry;
        const problems = [];
        const set = (epoch, told) => r.set('ultraquantum', { ...r.get('ultraquantum'), epoch, told });
        const told = (id) => r.get('ultraquantum').told.includes(id);
        // One visit of a world of `steps` steps, and the words on the page at its end.
        const visit = (world, steps, toGolem) => {
          const old = new Set(s.children.list);
          const notes = layRoadNotes(s, world, s['goalText']);
          for (let i = 0; i < steps; i++) notes.step(toGolem, -20);
          const card = s.children.list.find((o) => !old.has(o) && o.list?.some((c) => c.texture?.key === 'uq-road-page'));
          const words = card ? card.list.find((c) => typeof c.text === 'string').text : null;
          s.tweens.killTweensOf([card, ...(card?.list ?? [])]);
          card?.destroy();
          return words;
        };
        const gate = noteTold(2, 3);
        set(3, []);
        if (visit(2, 2, 40) !== '') problems.push('no empty page at the gate');
        if (told(gate)) problems.push('the page at the gate is told before its line stands on it');
        const again = visit(2, 4, 40);
        if (again !== SURVEYOR_NOTES[2]) problems.push(`a page that was left empty reads ${JSON.stringify(again)} on the way back`);
        if (!told(gate)) problems.push('the page at the gate is not told with its line on it');
        if (visit(2, 4, 40) !== null) problems.push('the page at the gate comes twice');
        const beside = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].find((world) => golemNote(world, 1));
        set(1, [noteTold(beside, 1)]);
        if (!visit(beside, 1, 3) || !told(`beside${beside}`)) problems.push('the page beside a golem is not told as it opens');
        const textures = () => [Object.keys(window.__game.textures.list).length, window.__game.renderer.glTextureWrappers?.length ?? 0];
        const before = textures();
        for (const epoch of [1, 2, 3]) {
          set(epoch, []);
          visit(2, 1, 40);
        }
        const after = textures();
        if (after.join() !== before.join()) problems.push(`three pages leave ${after[0] - before[0]} canvases and ${after[1] - before[1]} textures behind`);
        return problems;
      });
      return problems.length ? { pass: false, detail: problems.join(' | ') } : { pass: true, detail: 'an empty page comes back until its line was there, and no page leaves a texture' };
    });
  }

  async function testOrderingQuestions(shape) {
    return onPhone(async () => {
      await jumpToScene('Battle', { wild: { name: 'Test Foe', type: 'metal', color: 0x7a8a99, variant: 'shard', moves: ['tunnelStrike'] }, world: 1, attackMultiplier: 1, isRival: false });
      if (!(await waitScene('Battle')) || (await waitTurnFree(TURN_FREE_BUDGET_MS)) !== 'free') return { pass: false, detail: 'the battle never offered a turn' };
      const problems = await page.evaluate(
        async ({ target, text }) => {
          const { showOrderingQuestion } = await import('/src/ultraquantum/orderingPanel.ts');
          const { ORDERING_QUESTIONS } = await import('/src/ultraquantum/orderingQuestions.ts');
          const { FIELD_H } = await import('/src/scenes/battle/hud.ts');
          const s = window.__game.scene.getScene('Battle');
          window.__game.registry.set('fontScale', 2);
          const out = [];
          const panels = () => s.children.list.filter((o) => o.type === 'Container' && o.depth === 100);
          for (const p of panels()) p.destroy(true);
          for (const q of ORDERING_QUESTIONS) {
            const name = q.prompt.slice(0, 30);
            showOrderingQuestion(s, q, () => {});
            // Before the answer, and after it with the explanation.
            for (const answered of [false, true]) {
            if (answered) {
              await new Promise((r) => setTimeout(r, 420));
              panels()[0].list.filter((o) => o.input).forEach((o) => o.emit('pointerdown'));
            }
            const panel = panels()[0];
            const frame = panel.list[0].getBounds();
            if (frame.top < 0 || frame.bottom > FIELD_H) out.push(`${name} stands from ${frame.top.toFixed(0)} to ${frame.bottom.toFixed(0)}`);
            for (const o of panel.list.slice(1)) {
              if (o.input && o.input.hitArea.height < target) out.push(`${name} has a plate ${o.input.hitArea.height} tall`);
              if (o.style && parseFloat(o.style.fontSize) < text) out.push(`${name} is set at ${o.style.fontSize}`);
            }
            if (answered) panel.destroy(true);
            }
          }
          return out;
        },
        { target: LEAST_TARGET, text: LEAST_TEXT }
      );
      // Space chooses no answer, and closes the right order once it is there to be read.
      const space = async () => {
        await game.pressable(page);
        await page.keyboard.press('Space');
        await settle(3);
        return page.evaluate(() => window.__ordered);
      };
      await page.evaluate(async () => {
        const { nextQuestion, showOrderingQuestion } = await import('/src/ultraquantum/orderingPanel.ts');
        window.__ordered = 0;
        showOrderingQuestion(window.__game.scene.getScene('Battle'), nextQuestion(), () => window.__ordered++);
      });
      if ((await space()) !== 0) problems.push('Space answers an ordering question');
      await page.evaluate(() => {
        const panel = window.__game.scene.getScene('Battle').children.list.find((o) => o.type === 'Container' && o.depth === 100);
        panel.list.filter((o) => o.input).forEach((o) => o.emit('pointerdown'));
      });
      if ((await space()) !== 1) problems.push('Space does not close the right order');
      // The same on the keys alone: three things lit and taken, and Enter on the right order.
      await page.evaluate(async () => {
        const { nextQuestion, showOrderingQuestion } = await import('/src/ultraquantum/orderingPanel.ts');
        showOrderingQuestion(window.__game.scene.getScene('Battle'), nextQuestion(), () => window.__ordered++);
      });
      await settle(3);
      await tapKey('ArrowDown', 'Enter', 'ArrowDown', 'Enter', 'ArrowDown');
      if (await page.evaluate(() => window.__ordered !== 1)) problems.push('two of three things already answer an ordering question');
      await tapKey('Enter');
      await tapKey('Enter');
      if (await page.evaluate(() => window.__ordered !== 2)) problems.push('an ordering question cannot be answered on the keys');
      return problems.length ? { pass: false, detail: `${problems.length}: ${problems.slice(0, 6).join(' | ')}` } : { pass: true, detail: 'every ordering question fits, and Space closes the right order' };
    }, shape);
  }

  async function testPhonePlay() {
    return onPhone(async () => {
      const problems = [];
      const look = async (where, panel = true) => {
        await settle(2);
        problems.push(...(await phoneFaults(where)), ...(panel ? (await game.panelOverflow(page)).map((o) => `${where}: ${o}`) : []));
      };
      if (!(await openRichLab(2))) return { pass: false, detail: 'the Lab never opened' };

      // A press beside a button takes it, one on open ground takes nothing.
      const tap = async (dy) => {
        const at = await page.evaluate((dy) => {
          const s = window.__game.scene.getScene('Hub');
          s.closeDialogue();
          return import('/src/scenes/panels/hubStations.ts').then(({ LAB_STATIONS }) => {
            LAB_STATIONS.find((st) => st.label === 'Title Screen').onClick(s);
            const b = s.dialogueContainer.list.find((o) => o.text === 'Stay in the Lab').getBounds();
            const c = window.__game.canvas.getBoundingClientRect();
            const k = c.width / window.__game.scale.gameSize.width;
            return { x: c.left + b.centerX * k, y: c.top + b.bottom * k + dy };
          });
        }, dy);
        await settle(2);
        await game.pressable(page);
        await page.touchscreen.tap(at.x, at.y);
        await settle(2);
        return page.evaluate(() => !window.__game.scene.getScene('Hub').dialogueContainer);
      };
      if (!(await tap(-10))) problems.push('a touch on "Stay in the Lab" did not press it');
      if (!(await tap(5))) problems.push('a touch 5 px below "Stay in the Lab" did not press it');
      if (await tap(40)) problems.push('a touch 40 px below "Stay in the Lab" pressed it');

      await jumpToScene('Overworld', { world: 1, regenerate: true });
      if (!(await waitScene('Overworld'))) return { pass: false, detail: 'World 1 never opened' };
      await settle(4);
      await look('World 1', false);
      // At the smaller sizes the type is what the player asked for, and what is pressed still
      // has the height of a finger: the way to the Lab, the offers, the arrows. World 1
      // says the way to the Lab only once at its start.
      for (const size of [1, 1.5]) {
        await page.evaluate((size) => window.__game.registry.set('fontScale', size), size);
        await jumpToScene('Overworld', { world: 2, regenerate: true });
        if (!(await waitOverworldActive(2))) return { pass: false, detail: 'World 2 never opened' };
        await settle(4);
        const offers = await page.evaluate(() => {
          const s = window.__game.scene.getScene('Overworld');
          s['facesBack'] = true;
          s['updateGatePrompt']();
          const one = s['gatePrompt'].visible;
          s['showPrompt'](s['guardianPrompt'], 'Tap here to talk with Bloch');
          return [one, s['guardianPrompt'].visible];
        });
        if (!offers.every(Boolean)) problems.push(`World 2 at text size ${size}: an offer is not there (${offers})`);
        problems.push(...(await phoneFaults(`World 2 at text size ${size}`)).filter((fault) => !/is set at/.test(fault)));
      }
      await page.evaluate(() => window.__game.registry.set('fontScale', 2));
      await jumpToScene('Overworld', { world: 1, regenerate: true });
      if (!(await waitOverworldActive(1))) return { pass: false, detail: 'World 1 never opened at Large' };
      await settle(4);
      // One word longer than the room beside the crystal, as a golem has in Finnish.
      const over = await page.evaluate(() => {
        const s = window.__game.scene.getScene('Overworld');
        s['showPrompt'](s['gatePrompt'], 'Tap here to challenge ceriumzirkonaattipyrokloorigolem');
        const crystal = s['player'].getBounds();
        return s['gatePrompt'].getBounds().left < crystal.centerX + 10 ? s['gatePrompt'].text : null;
      });
      if (over) problems.push(`the offer "${over}" lies over the crystal`);
      const open = (code) =>
        page.evaluate(async (code) => {
          const s = window.__game.scene.getScene('Overworld');
          s.closeDialogue();
          const m = await import('/src/data/materials.ts');
          const t = await import('/src/data/tutorial.ts');
          if (code === 'a wild crystal') s['showEncounter'](m.findMaterialByName('Nickel Oxide'));
          else if (code === 'the rival') s['showRivalEncounter']();
          else if (code === 'a story beat') s['showStoryBeat'](1, () => {});
          else {
            window.__game.registry.set('tutorialTipsSeen', []);
            s['showTutorialTip'](Object.keys(t.TUTORIAL_TIPS)[0]);
          }
        }, code);
      for (const panel of ['a wild crystal', 'a tip', 'the rival', 'a story beat']) {
        await open(panel);
        await look(panel);
      }

      const wild = await page.evaluate(async () => (await import('/src/data/materials.ts')).findMaterialByName('Nickel Oxide'));
      await jumpToScene('Battle', { world: 1, attackMultiplier: 1, isRival: false, wild });
      if (!(await waitScene('Battle'))) return { pass: false, detail: 'the battle never opened' };
      await settle(30);
      await look('the battle', false);
      await page.evaluate(async () => {
        const { MOVES } = await import('/src/data/materials.ts');
        window.__game.scene.getScene('Battle')['showAnalyticQuestion'](MOVES.skyfallBeam, () => {});
      });
      await look('a question', false);
      problems.push(...(await touchesInTheLastStage()));
      if (problems.length) return { pass: false, detail: `${problems.length}: ${problems.slice(0, 8).join(' | ')}` };
      return { pass: true, detail: 'a world, its panels and a battle hold for a finger' };
    });
  }

  // =====================================================================
  // The plan
  // =====================================================================
  const plan = [];
  const add = (name, fn) => plan.push({ name, fn });
  // The real Story-mode slot, which is the key loadSave() actually reads --
  // a scenario written to any other key tests nothing but a fresh boot.
  const STORY_SLOT = 'qm-rpg-save-story-v1';
  const ULTRAPOSITION_SLOT = 'qm-rpg-save-superposition-v1-ultraquantum-ultraposition';

  for (let world = 1; world <= 10; world++) add(`world-entry w${world}`, () => testWorldEntry(world, 1));
  for (const world of [1, 5, 10]) add(`world-entry(goal) w${world}`, () => testWorldEntryFromGoal(world, 1));
  for (const world of [2, 6, 9]) add(`world-reentry w${world}`, () => testWorldReentry(world));

  add('input: arrow keys walk', testArrowKeysWalk);
  add('input: a step meets what stands there', testStepMeets);
  add('overworld: the sign of an open pass stands on the road', testBoardOnTheRoad);
  add('overworld: the road past the pass', testRoadPastThePass);
  add('overworld: far things on a forward walk', testFarThings);
  add('overworld: a fight while the far country is built', testHalfBuiltCountry);
  add('land: nothing on it changes at once', testLandWithoutPops);
  add('land: it is kept while one is away', testLandIsKept);
  add('land: the ripples of the coast', testRipples);
  add('battle: the arena made ready while the panel is read', testArenaAhead);
  add('battle: the land at its real scale', testArenaScale);
  add('battle: from the panel into the fight and back', () => testMotif(false));
  add('battle: a press before the motif is painted', () => testEarlyPress(false));
  add('battle: into the last fight', () => testLastMotif(false));
  add('input: Enter to the Lab and back', testEnterToTheLab);
  add('input: World 10 waits for the same crystal', testWorld10Waits);
  add('input: battle by its buttons', testBattleButtons);
  add('keys: a wild question', testKeysQuestion);
  add('keys: an attack in both games', testKeysAttack);
  add('keys: a guardian sells, and Enter leaves from the road alone', testKeysGuardian);
  add('keys: every plate of the guardians', testKeysReach);
  add('keys: the whole Lab', testKeysLab);
  add('phone: no light under a finger', testNoLightUnderAFinger);
  add('battle: a new crystal in the Qumatex', testNewInQumatex);
  add('phone: a new crystal in the Qumatex', () => onPhone(testNewInQumatex));
  add('story: who the surveyor is', testSurveyorIsIntroduced);
  add('battle: the talk before The Adapted', testAdaptedTalk);
  add('battle: an Ultimate breaks the ground', testWreck);
  add('battle: the broken ground heals', testHealing);
  add('phone: the talk before The Adapted', () => onPhone(testAdaptedTalk));
  add('input: a held Space keeps the summary', testHeldSpaceKeepsSummary);
  add('input: the second press of a double click', testSecondPress);
  add('input: Space presses the only button of a panel', testSpaceForOnlyButton);
  add('input: a steady Space stays in the world', testSteadySpace);
  add('input: the way back comes to whoever turns around', testTurnsBack);
  add('phone: the way back comes to whoever turns around', () => onPhone(() => testTurnsBack(true)));
  add('tablet: the way back comes to whoever turns around', () => onPhone(() => testTurnsBack(true), TABLET));
  add('purchase: from the press to the save', testPurchase);
  add('purchase: what it is worth stands before the price', testWorthBeforePrice);
  add('purchase: the panel after a streak', testAfterStreak);
  add('lab: the welcome says what the Lab is', testWelcome);
  add('phone: the welcome of the Lab', () => onPhone(testWelcome));
  add('lab: a long chapter goes on over a second page', testStoryPages);
  add('phone: a long chapter goes on over a second page', () => onPhone(testStoryPages));
  add('phone: the panel after a streak', () => onPhone(testAfterStreak));
  add('tips: the keys and the arrows of each device', testTipsOnEveryDevice);
  add('anderson: when an impurity is free', testFreeImpurity);
  for (const scale of [1, 1.5, 2]) add(`lab panels at text size ${scale}`, () => testLabPanels(scale));
  for (const scale of [1, 1.5, 2]) add(`every row at text size ${scale}`, () => testEveryRow(scale));
  for (const scale of [1, 1.5, 2]) add(`every row of a young save at text size ${scale}`, () => testEveryRow(scale, true));

  for (const i of Object.keys(ROUND_TRIPS)) add(`battle round-trip: ${i}`, () => testBattleRoundTrip(i));
  add('layout: move names at the largest text', testMoveRowsAtLarge);
  add('layout: the counter over a guardian', testBalanceStays);
  add('layout: the labels on a world and a fight', testLabelsRead);
  add('quiz: every question in turn', testQuestionsInTurn);
  add('quiz: a wrong answer shows the right one', testWrongAnswerTeaches);
  add('phone: the title, the Lab and its panels', testPhoneLab);
  add('phone: the menu of a fight is measured without drawing', testMenuMeasures);
  add('phone: a world, a battle and a finger', testPhonePlay);
  add('phone: panels that rebuild under the finger', testPanelsUnderTheFinger);
  add('phone: two quick taps and two fingers', testTapsAndFingers);
  add('lab: what is said of the Decoherence', testLineOfTheLab);
  add('lab: a list draws its rows once', testRowsDrawnOnce);
  add('phone: every setting under a finger', () => testEverySetting(PHONE));
  add('tablet: every setting under a finger', () => testEverySetting(TABLET));
  add('phone and tablet: full screen', testFullScreen);
  add('phone: a press on the page stays there', testPressOnThePage);
  add('large pictures are let go', testKeptPictures);
  add('text: a label is drawn once', testLabelsDrawnOnce);
  add('lab: the work of an open panel', testWorkOfPanels);
  add('overworld: the shore at the beginning', testShore);
  add('overworld: the open sea of the original game', testOpenSea);
  add('overworld: the sea behind the golem', testSeaBehindGolem);
  add('overworld: the land meets the sea', () => testCoastWhole(false));
  add('edition: the land meets the sea', () => testCoastWhole(true));
  add('edition: hidden without the switch', testEditionHidden);
  add('edition: the title stands on one axis', testTitleAxis);
  add('edition: the crystals of the title hang free', testTitleCrystals);
  add('edition: the name is the one of the original game', testTitleName);
  add('edition: a chapter is told once', testToldOnce);
  add('edition: a guardian opens on what is new', testOpensOnTheNew);
  add('edition: a mirage is read from its figure', testReadFigure);
  add('edition: one run for both versions', testOneRun);
  add('edition: any order of the two versions', testAnyOrder);
  add('edition: the shops in every mode', testShopsInEveryMode);
  add('edition: a paid question on a phone', testPaidQuestion);
  add('edition: the plates of a paid question on a phone', () => testPlatesOfAPaidQuestion(PHONE));
  add('edition: the plates of a paid question on a tablet', () => testPlatesOfAPaidQuestion(TABLET));
  add('edition: the pages of the Stats leave nothing behind', testPagesOfStats);
  add('edition: the trial fight', testTrialFight);
  add('edition: the life of the state is told', testLifeInTheState);
  add('edition: the Power in the menu is the damage', testPowerIsDamage);
  add('edition: the ring of an ultraquantum crystal', testCrystalRing);
  add('edition: the ultraquantum road', testQuantumRoad);
  add('edition: the door of the Lab leads back', testDoorOfTheLab);
  add('edition: the mountain with the portal', testPortal);
  add('edition: the sea behind the golem', testSeaOfBothRoads);
  add('edition: the mirages and the golems', testRoadFights);
  add('edition: from the panel into the fight and back', () => testMotif(true));
  add('edition: a press before the motif is painted', () => testEarlyPress(true));
  add('edition: into the last fight', () => testLastMotif(true));
  add('edition: what a golem throws', testGolemThrows);
  add('edition: the land of the last Lab', testLastLand);
  add('edition: the last fight and the ending', testLastFight);
  add('edition: the lit nodes of the second stage', () => testLitNodes({ width: CANVAS_W, height: CANVAS_H }));
  add('edition: the lit nodes of the second stage on a phone', () => testLitNodes(PHONE));
  add('edition: the morning of the ending is alone', testMorningAlone);
  add('edition: the score under an attack in a panel', testScoreUnderShow);
  add('edition: the talk before the last fight', testLastTalk);
  add('edition: the last picture before its text', testLookFirst);
  add('edition: one form of a move at a time', testOneForm);
  add('edition: what the guardians sell', testUpgrades);
  add('edition: the two pages of every guardian', testGuardianPages);
  add('edition: the full panels in Finnish on a phone', testFinnishPanels);
  add('edition: the aura that stays', testAura);
  add('edition: the aura is a flame', testFlame);
  add('edition: a Fibonacci crystal has three bodies', testThreeBodies);
  add('edition: an attack has the whole screen', testClearView);
  add('edition: the new attacks and their camera', testAttackShow);
  add('edition: the land beside the arena', testLandBeside);
  add('edition: every attack has its animation', testEveryAnimation);
  add('edition: the broken ground heals', testQuantumHealing);
  add('edition: the light of the worlds', testWorldLook);
  add('edition: the light of World 10 comes out of the ball', testFlowOfLastWorld);
  add('edition: the notebook, the portals and Ultraposition Mode', testNotebookAndPortals);
  add('edition: the tabs of Bloch on a phone', testBlochRoads);
  add('edition: the arrow held into a portal', testHeldIntoPortal);
  add('edition: each feature is explained once', testEditionTips);
  // It walks the shared page, so what it switched on there goes off for the next test.
  const tutorialPictures = async (...how) => {
    try {
      return await testTutorialPictures(...how);
    } finally {
      await page.evaluate(async () => {
        await (await import('/src/i18n/index.ts')).chooseLanguage('en');
        await (await import('/src/data/edition.ts')).switchEdition(false);
        window.__game.registry.set('ultraquantum', null);
        localStorage.clear();
      });
    }
  };
  for (const scale of [1, 2]) add(`edition: the tutorial pictures at text size ${scale}`, () => tutorialPictures(scale));
  add('edition: the tutorial pictures on a phone', () => onPhone(() => tutorialPictures(2, 'fi')));
  add('edition: ordering questions under a finger', () => testOrderingQuestions(PHONE));
  add('edition: a page of the road that was cut short', testPageCutShort);
  add('edition: the pages of the road at the pass', () => testPagesUnderTheLine(DESK));
  add('edition: the pages of the road at the pass on a phone', () => testPagesUnderTheLine(PHONE));
  add('screen: pictures after the window grows', testSharpAfterResize);
  add('screen: a golem at a fine scale', testGolemAtFineScale);
  add('webgl context loss/restore', () => testContextLossRecovery());
  add('webgl context lost as a fight begins', testContextLostUnderCover);
  add('webgl context lost behind a door', testContextLostBehindDoor);
  add('canvas renderer parity', testCanvasRenderer);
  add('canvas renderer: the tints of the last fight', testCanvasTints);

  for (let world = 1; world <= 10; world++) add(`guardian panel w${world}`, () => testGuardianPanel(world));

  for (const world of [1, 10]) add(`rival gate (loss) w${world}`, () => testRivalGate(world));
  add('rival gate (win path) w5 -> story beat -> world 6', () => testRivalGateWinPath(5));
  add('rival gate (win path) w10 -> finale panel -> Farewell', () => testRivalGateWinPath(10));
  add('rival gate (actual win) w3', () => testRivalGateActualWin(3));
  add('story: a release is told once', testReleaseToldOnce);
  add('cover: what a scene does while it is left', testLeavingScene);
  add('guardian row: back from the Lab and from a fight', testReturnToGuardianRow);
  add('overlook map: a fight beside it', () => testOverlookFight());
  add('overlook map: reset rivals', () => testOverlookReset());
  add('overlook map: begin the next epoch', () => testBeginEpoch());
  add('tutorial: a topic keeps its paragraphs', testTopicKeepsParagraphs);
  add('overlook map: the map stays in view', testOverlookInView);
  add('phone: the map stays in view', () => onPhone(testOverlookInView));

  for (const moveId of ['tunnelStrike', 'skyfallBeam', 'ultimateMeteor']) add(`adapted transmute via ${moveId}`, () => testAdaptedTransmute(moveId));
  add('finale: Adapted -> Model of You -> Quantum Adapted -> win', () => testFinaleStages());

  add('save: every field', testSaveFields);
  add('save: an almost full storage', testFullStorage);
  add('save: an emptied Superposition loadout', testSuperpositionEmptied);
  add('save: an old run of Superposition Mode', testOldSuperposition);
  add('save: Superposition Mode begins at the finished road', () => testSuperpositionStart(false));
  add('edition: Superposition Mode begins at the finished road', () => testSuperpositionStart(true));
  add('save: what an older save holds', testStaleFields);
  add('music: every Modern score', testModernScores);
  add('music: a worker that stops', testModernRecovery);
  add('music: one comes back to a score', testModernComesBack);
  add('music: no click in the Modern music', testModernClicks);
  add('music: it leaves the picture its time', testModernIsLight);
  add('sound: the interface and its volumes', testSounds);
  add('sound: the attacks and their levels', testAttackSounds);
  add('screen: names in a world can be read', testNamesCanBeRead);
  add('overworld: enough wild crystals on every map', testEnoughWilds);
  add('overworld: a walked world fills up again', testRefill);
  add('screen: abilities show in a world', testHalosInAWorld);
  add('screen: turning a phone', testScreenTurns);
  if (!LANG) add('language: asked on the first visit, kept, and given back', testLanguage);
  add('boot: fresh save', () =>
    testBootScenario('fresh', async () => {
      await page.evaluate(() => localStorage.clear());
    })
  );
  add('boot: corrupt JSON save', () =>
    testBootScenario('corrupt-json', async () => {
      await page.evaluate((k) => localStorage.setItem(k, '{ this is not valid JSON'), STORY_SLOT);
    })
  );
  add('boot: minimal save', () =>
    testBootScenario('minimal', async () => {
      await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ qumatessence: 5 })), STORY_SLOT);
    })
  );
  // Forward compatibility, which is the promise the save format actually
  // makes: a save written today still loads after the game is updated. The
  // two ways an update can break one are simulated from this side --
  // a field the save has never heard of (a setting added later, which must
  // fall back to its default rather than being read as undefined), and a
  // save stamped by a *newer* build than the one reading it (a player who
  // ran a later version, then an older one). Progress must survive both.
  add('boot: save missing a later-added field', () =>
    testSavedProgressSurvives('missing-field', (save) => {
      delete save.worldSize;
      delete save.difficultyTier;
      return save;
    })
  );
  add('boot: save from a newer build', () =>
    testSavedProgressSurvives('newer-build', (save) => ({
      ...save,
      schemaVersion: 999,
      somethingAddedLater: { nested: true },
    }))
  );

  const chosen = plan.filter((t) => !ONLY || ONLY.test(t.name));
  if (list) return { names: chosen.map((t) => t.name) };
  const mine = names ? plan.filter((t) => names.includes(t.name)) : chosen;

  browser = await launch();
  try {
    await wirePage();
    await page.goto(GAME_URL);
    if (!(await waitScene('Title', 60000))) throw new Error('the title screen never came up');
    for (const t of mine) await runTest(t.name, t.fn);
  } finally {
    await browser.close().catch(() => {});
  }
  return { results, browserRelaunches, untranslated: [...untranslated] };
}

// Deals the tests out: the slowest first, each to the shard with the least to
// do so far, by the times of the last full run where there is one. Done once,
// here in the parent, so every test is in exactly one share.
function deal(names, n) {
  let last = [];
  try {
    last = JSON.parse(fs.readFileSync(SUMMARY, 'utf8')).results;
  } catch {
    // No full run yet, or a summary that cannot be read: the guesses do.
  }
  const cost = new Map(last.map((r) => [r.name, r.ms]));
  // A test that a stopped run never reached is stored with no time at all.
  const weigh = (name) => cost.get(name) || (/finale|transmute/.test(name) ? 20000 : 4000);
  const shares = Array.from({ length: n }, () => ({ load: 0, names: [] }));
  for (const name of [...names].sort((a, b) => weigh(b) - weigh(a) || a.localeCompare(b))) {
    const least = shares.reduce((a, b) => (b.load < a.load ? b : a));
    least.load += weigh(name);
    least.names.push(name);
  }
  return shares.map((s) => s.names).filter((s) => s.length);
}

// Of the texts drawn without an entry of their own, the ones that have English
// in them: a label trimmed to its column or put together from translated pieces
// has no entry and needs none.
function inEnglish(texts) {
  const keys = [...englishTexts().keys()];
  const pairs = Object.assign({}, ...KINDS.map((kind) => readPack(LANG, kind)));
  const known = new Set(keys);
  const words = keys.filter((k) => k.length > 3 && pairs[k] !== k);
  const letter = (c) => c !== undefined && /\p{L}/u.test(c);
  return texts.filter((text) => {
    if (known.has(text)) return true;
    return words.some((k) => {
      const at = text.indexOf(k);
      return at !== -1 && !letter(text[at - 1]) && !letter(text[at + k.length]);
    });
  });
}

// One child process per shard, each with its own browser, all against the one
// server this process holds.
function runShard(names, i, n, url) {
  const out = path.join(SHOT_DIR, `component-tests-shard-${process.pid}-${i}.json`);
  return new Promise((resolve) => {
    const child = fork(fileURLToPath(import.meta.url), process.argv.slice(2), {
      env: { ...process.env, GAME_DIR, QM_URL: url, QM_SHARD: `${i}/${n}`, QM_SHARD_TESTS: JSON.stringify(names), QM_SHARD_OUT: out, QM_SEED: String(SEED) },
    });
    child.on('exit', (code) => {
      let done = { results: [], browserRelaunches: 0 };
      try {
        done = JSON.parse(fs.readFileSync(out, 'utf8'));
      } catch {
        // It died before it reported; its tests are missed one by one below.
      }
      fs.rmSync(out, { force: true });
      // What was dealt and not reported was not tested, which must not read as
      // not having failed.
      const missing = names.filter((name) => done.results.filter((r) => r.name === name).length !== 1);
      for (const name of missing) done.results.push({ name, pass: false, detail: `not run: shard ${i}/${n} ended with code ${code}`, ms: 0 });
      resolve(done);
    });
  });
}

async function main() {
  if (SHARD) {
    // A shard whose parent is gone reports to nobody.
    process.on('disconnect', () => process.exit(1));
    fs.writeFileSync(process.env.QM_SHARD_OUT, JSON.stringify(await runSuite(process.env.QM_URL, { names: JSON.parse(process.env.QM_SHARD_TESTS) })));
    return true;
  }
  const { names } = await runSuite('', { list: true });
  if (LIST) {
    console.log(names.join('\n'));
    return true;
  }
  if (!names.length) {
    console.log(`component-check: no test matches ${ONLY}`);
    return false;
  }
  const wallStart = Date.now();
  const server = await startGameServer({ log: console.log });
  // Asked once here, and the answer handed to the shards. On the GPU a browser
  // takes about one core; in software about four, and two at a time is then
  // already as fast as it gets.
  const probe = await launchChrome(puppeteer);
  await probe.browser.close();
  process.env.QM_GPU = probe.gpu ? '1' : '0';
  const shares = deal(names, SHARDS ?? (probe.gpu ? 4 : 2));
  const n = shares.length;
  console.log(`component-check: seed ${SEED}, ${n} browser(s) on ${probe.drawnBy}${ONLY ? `, only ${ONLY}` : ''}`);
  const parts = await Promise.all(shares.map((share, i) => runShard(share, i + 1, n, server.url)));
  await server.close();

  const results = parts.flatMap((p) => p.results);
  const relaunches = parts.reduce((sum, p) => sum + p.browserRelaunches, 0);
  const failures = results.filter((r) => !r.pass);
  const untranslated = LANG ? inEnglish([...new Set(parts.flatMap((p) => p.untranslated ?? []))].sort()) : [];
  const wallMs = Date.now() - wallStart;
  console.log(
    `=== ${results.length - failures.length}/${results.length} passed, ${failures.length} failed. Wall time: ${(wallMs / 1000).toFixed(1)}s` +
      (relaunches ? ` (recovered from ${relaunches} headless-Chrome renderer crash(es) -- environment, not a finding)` : '')
  );
  for (const f of failures) {
    console.log(`  - ${f.name}: ${f.detail}`);
    const pattern = f.name.replace(/[^\w ]+/g, '.*').replace(/'/g, '.');
    console.log(`    again: npm run component-check -- --shards 1 --seed ${SEED}${LANG ? ` --lang ${LANG}` : ''} --only '${pattern}'`);
  }
  if (untranslated.length) {
    console.log(`${untranslated.length} texts were drawn without a translation:`);
    for (const text of untranslated) console.log(`  ${JSON.stringify(text.slice(0, 160))}`);
  }
  if (!ONLY && !LANG) {
    const half = `${SUMMARY}.${process.pid}`;
    fs.writeFileSync(
      half,
      JSON.stringify({ passCount: results.length - failures.length, failCount: failures.length, wallMs, seed: SEED, shards: n, browserRelaunches: relaunches, results }, null, 2)
    );
    fs.renameSync(half, SUMMARY);
  }
  return results.length > 0 && failures.length === 0 && !untranslated.length;
}

main()
  .then((ok) => process.exit(ok ? 0 : 1))
  .catch((e) => {
    console.error('FATAL:', e);
    process.exit(2);
  });
