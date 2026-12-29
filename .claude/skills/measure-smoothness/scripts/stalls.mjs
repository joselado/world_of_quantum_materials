// The single long frames of a played session: entering the Lab and a world,
// meeting a wild, starting a fight, every kind of attack, coming back. A
// stall is one long frame that walk-gaps.mjs cannot see, since it walks and
// does nothing else.
//
//   THROTTLE=4 node stalls.mjs travel      every world entered, first and second time
//   THROTTLE=4 node stalls.mjs fight       encounter, battle, the way back, twice
//   THROTTLE=4 node stalls.mjs attacks     every basic, Analytic and Ultimate attack, twice
//   THROTTLE=4 node stalls.mjs edition     the doors of the Ultraquantum edition, `lastlab` those of its end
//   THROTTLE=4 node stalls.mjs forms       every attack in its ultraquantum form
//   WORLDS=1,5                             only these; MOVES=tunnelStrike likewise
//   PROFILE=label                          also a CPU profile of that action, by function
//
// Each line is an action, the longest frames after it (JavaScript of one
// step) and the longest gap the browser showed.
import { openGame, startScene, sleep } from './common.mjs';

const THROTTLE = Number(process.env.THROTTLE || 1);
const [width, height] = (process.env.VIEW || '1920x1080').split('x').map(Number);
const { browser, page, cdp, errors, renderer } = await openGame({ width, height, query: process.env.QUERY || '', throttle: THROTTLE });
console.log(`renderer ${renderer.type} on ${renderer.gpu}, drawing buffer ${renderer.buffer}, CPU x${THROTTLE}`);
await page.evaluate(() => {
  const loop = window.__game.loop;
  const step = loop.callback;
  window.__work = [];
  window.__gaps = [];
  loop.callback = (...args) => {
    const t0 = performance.now();
    step(...args);
    window.__work.push(performance.now() - t0);
  };
  let last = performance.now();
  const tick = (now) => { window.__gaps.push(now - last); last = now; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});

function report(profile) {
  const self = new Map();
  const total = new Map();
  const byId = new Map(profile.nodes.map((n) => [n.id, n]));
  const parent = new Map();
  for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id);
  const name = (n) => `${n.callFrame.functionName || '(anonymous)'} ${n.callFrame.url.split('/').slice(-2).join('/').replace(/\?.*/, '')}:${n.callFrame.lineNumber + 1}`;
  profile.samples.forEach((id, i) => {
    const dt = (profile.timeDeltas[i] || 0) / 1000;
    const n = byId.get(id);
    if (/^\((idle|program|root)\)/.test(n.callFrame.functionName)) return;
    self.set(name(n), (self.get(name(n)) || 0) + dt);
    const seen = new Set();
    for (let k = id; k !== undefined; k = parent.get(k)) {
      const key = name(byId.get(k));
      if (!seen.has(key)) { seen.add(key); total.set(key, (total.get(key) || 0) + dt); }
    }
  });
  const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `      ${v.toFixed(0).padStart(6)} ms  ${k}`).join('\n');
  console.log('    self\n' + top(self, 22) + '\n    inclusive\n' + top(total, 95));
}

// Runs `fn` in the page from inside the game's own step, waits, and prints
// the frames that followed.
async function act(label, fn, arg, wait = 900) {
  const prof = process.env.PROFILE && label.includes(process.env.PROFILE);
  if (prof) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
  await page.evaluate((src, arg) => {
    window.__work = [];
    window.__gaps = [];
    const g = window.__game;
    g.events.once('step', () => (0, eval)(`(${src})`)(g, arg));
  }, fn.toString(), arg ?? null);
  await sleep(wait * Math.max(1, THROTTLE / 2));
  const { w, gaps } = await page.evaluate(() => ({ w: window.__work, gaps: window.__gaps }));
  if (prof) report((await cdp.send('Profiler.stop')).profile);
  const long = w.map((ms, i) => [i, ms]).sort((a, b) => b[1] - a[1]).slice(0, 4).filter(([, ms]) => ms > 8);
  console.log(`${label.padEnd(34)} longest gap ${Math.max(...gaps).toFixed(0).padStart(4)} ms, over 34 ms: ${gaps.filter((x) => x > 34).length}; frames ${long.map(([i, ms]) => `#${i} ${ms.toFixed(0)}`).join(', ')}`);
}

const enter = (g, world) => { g.scene.getScenes(true).forEach((s) => g.scene.stop(s.scene.key)); window.__seed(); g.scene.start('Overworld', { world, regenerate: true }); };
const parts = process.argv.slice(2);
const worlds = (all) => (process.env.WORLDS ? process.env.WORLDS.split(',').map(Number) : all);

if (parts.includes('travel')) {
  // The title reads the save, so there has to be one: that of a player who has
  // met every guardian. They look at the title for three seconds.
  await startScene(page, 'title');
  await page.evaluate(async () => {
    const { persistFromRegistry } = await import('/src/data/save.ts');
    window.__seed();
    persistFromRegistry(window.__game.registry);
    window.__game.scene.getScene('Title').scene.start('Title');
  });
  await sleep(3000);
  await act('Title to the Lab', (g) => { window.__seed(); g.scene.getScene('Title').scene.start('Hub', {}); });
  for (const w of worlds([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 1, 5, 10])) await act(`enter world ${w}`, enter, w);
}
if (parts.includes('fight')) {
  for (const w of worlds([1, 5, 9])) for (const round of [1, 2]) {
    await startScene(page, `ow${w}`);
    await act(`world ${w}, a wild is met (${round})`, async (g) => {
      const s = g.scene.getScene('Overworld');
      s.dialogueActive = false;
      const m = window.__wild || s.crystalSprites[0]?.material || { name: 'Iron', type: 'metal', color: 0x7a8a99, variant: 'shard', moves: ['tunnelStrike'] };
      window.__met = m;
      s.showEncounter(m);
    });
    await act(`world ${w}, the fight starts (${round})`, (g) => g.scene.getScene('Overworld').startBattle(window.__met, 1.5), null, 1500);
    await act(`world ${w}, the fight is won (${round})`, (g) => g.scene.getScene('Battle').endBattle(true), null, 1500);
    await act(`world ${w}, back on the road (${round})`, (g, w) => g.scene.getScene('Battle').scene.start('Overworld', { world: w }), w, 1200);
  }
}
if (parts.includes('attacks')) {
  await startScene(page, 'bt5');
  const ids = await page.evaluate(async () => {
    // One move of each class, and every move with a picture or an effect of its own.
    const { MOVES, ANALYTIC_MOVE_IDS, ULTIMATE_MOVE_IDS, KONDO_MOVE_IDS } = await import('/src/data/materials.ts');
    const own = [...ANALYTIC_MOVE_IDS, ...ULTIMATE_MOVE_IDS, ...KONDO_MOVE_IDS];
    const seen = new Set();
    return Object.values(MOVES).filter((m) => { const k = own.includes(m.id) ? m.id : m.class; return !seen.has(k) && seen.add(k); }).map((m) => m.id);
  });
  const some = process.env.MOVES?.split(',') ?? ids;
  for (const round of [1, 2]) for (const id of some)
    await act(`${id} (${round})`, (g, id) => {
      const s = g.scene.getScene('Battle');
      s.opponentHp = s.opponentMaxHp = 1e6; s.playerHp = s.playerMaxHp = 1e6;
      s.resolveHit(true, id, () => {}, 1, false);
    }, id, Number(process.env.WAIT || 1100));
}
// The Ultraquantum edition: its doors, and the start of its fight.
if (parts.includes('edition') || parts.includes('lastlab')) {
  await page.evaluate(async () => {
    await (await import('/src/data/edition.ts')).switchEdition(true);
    const { finishedOriginal } = await import('/src/ultraquantum/start.ts');
    const seed = window.__seed;
    window.__run = (walking, more = {}) => {
      const r = window.__game.registry;
      const run = finishedOriginal();
      for (const [key, value] of Object.entries(run)) r.set(key, value);
      const all = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
      r.set('ultraquantum', { ...run.ultraquantum, walking, epoch: 3, unlocked: 3, coherence: 60, meter: 300, opened: all, passed: all, portals: 'on', told: ['gift', 'lab', 'portals', 'chamber', ...all.map((w) => `origin${w}`)], ...more });
      r.set('storyScreens', false);
      r.set('playerForm', { ...run.playerForm });
      r.remove('mapState');
      seed();
    };
    window.__stopAll = () => window.__game.scene.getScenes(true).forEach((s) => window.__game.scene.stop(s.scene.key));
    window.__lab = await import('/src/ultraquantum/lab.ts');
  });
  await sleep(1500);
  await act('edition: to its title', (g) => { window.__stopAll(); g.scene.start('Title'); }, null, 1500);
  await act('edition: to the Lab', (g) => { window.__stopAll(); window.__run(true); g.scene.start('Hub', {}); });
  if (parts.includes('edition')) for (const w of worlds([1, 2, 5, 8, 10])) await act(`edition: enter world ${w}`, (g, world) => { window.__stopAll(); window.__run(true); g.scene.start('Overworld', { world, regenerate: true }); }, w);
  if (parts.includes('edition')) for (const w of worlds([1, 2, 5, 8, 10])) {
    await act(`edition: world ${w} with a portal`, (g, world) => { window.__stopAll(); window.__run(false); g.registry.set('majoranaUnlockedResults', ['Twisted Bilayer MoTe₂']); g.scene.start('Overworld', { world, regenerate: true }); }, w);
    await act(`edition: into the portal of ${w}`, (g) => { const s = g.scene.getScene('Overworld'); if (s.dialogueActive) s.closeDialogue(); s.stepIntoPortal(s.portal); });
  }
  await act('edition: the land of the last Lab', (g) => window.__lab.openLastLab(g.scene.getScenes(true)[0]), null, 1500);
  await act('edition: the chamber', (g) => window.__lab.openChamber(g.scene.getScenes(true)[0]), null, 1500);
  await act('edition: the last fight', (g) => window.__lab.startLastFight(g.scene.getScenes(true)[0]), null, 2500);
}
// Every attack in its ultraquantum form, by the player and then by the enemy.
if (parts.includes('forms')) {
  await page.evaluate(async () => {
    await (await import('/src/data/edition.ts')).switchEdition(true);
    const { announceShow } = await import('/src/ultraquantum/show.ts');
    const { startTrialFight } = await import('/src/ultraquantum/trial.ts');
    window.__show = () => { announceShow(true); startTrialFight(window.__game.scene.getScene('Title')); };
  });
  await startScene(page, 'title');
  await act('the trial fight', () => window.__show(), null, 3500);
  const ids = await page.evaluate(async () => {
    const { ANALYTIC_MOVE_IDS, GOLEM_MOVE_IDS, ORDINARY_MOVE_IDS, ULTIMATE_MOVE_IDS } = await import('/src/data/materials.ts');
    return [...new Set([...ORDINARY_MOVE_IDS, 'fibonacciWeave', ...ANALYTIC_MOVE_IDS, 'maelstrom', ...ULTIMATE_MOVE_IDS, 'ultimateCataclysm', ...GOLEM_MOVE_IDS])];
  });
  const some = process.env.MOVES?.split(',') ?? ids;
  for (const id of some) await act(`UQ ${id}`, (g, id) => {
    const s = g.scene.getScene('Battle');
    s.uq.playAttack(id, { from: s.playerCrystal, to: s.opponentCrystal, color: 0x66ccff, level: 0, onImpact: () => s.uq.host.strike(false), onComplete: () => {} });
  }, id, Number(process.env.WAIT || 1500));
}
if (errors.length) console.log('page errors:', errors.slice(0, 4));
await browser.close();
process.exit(0);
