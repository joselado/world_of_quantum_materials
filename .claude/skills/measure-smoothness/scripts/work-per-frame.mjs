// The milliseconds of JavaScript each scene takes per frame, and the longest
// frame of a first opening. For when every scene already holds the display's
// refresh and the gaps of walk-gaps.mjs rank nothing.
//
//   THROTTLE=6 node work-per-frame.mjs title hub ow2mid     about 4 s a scene
//   THROTTLE=6 FIRST=1 node work-per-frame.mjs              the first entry to
//                     the Lab with all ten guardians met, then the first
//                     opening of each guardian's panel (about a minute);
//                     FIRST=lab stops after the Lab
//
//   QUERY, VIEW  as in walk-gaps.mjs
import { openGame, startScene, sleep } from './common.mjs';

const THROTTLE = Number(process.env.THROTTLE || 1);
const [width, height] = (process.env.VIEW || '1920x1080').split('x').map(Number);
const { browser, page, errors, renderer } = await openGame({ width, height, query: process.env.QUERY || '', throttle: THROTTLE });
console.log(`renderer ${renderer.type} on ${renderer.gpu}, drawing buffer ${renderer.buffer}, CPU x${THROTTLE}`);
await page.evaluate(() => {
  const loop = window.__game.loop;
  const step = loop.callback;
  window.__work = [];
  loop.callback = (...args) => {
    const t0 = performance.now();
    step(...args);
    window.__work.push(performance.now() - t0);
  };
});
const reset = () => page.evaluate(() => void (window.__work = []));
const read = () => page.evaluate(() => window.__work.slice());

if (process.env.FIRST) {
  await startScene(page, 'title');
  await reset();
  // Started from outside the loop a scene is built at once, not in a frame.
  const entry = await page.evaluate(() => {
    const g = window.__game;
    g.scene.stop('Title');
    window.__seed();
    const t0 = performance.now();
    g.scene.start('Hub', {});
    return performance.now() - t0;
  });
  await sleep(700 * THROTTLE);
  const w = await read();
  console.log(`first entry to the Lab: ${entry.toFixed(0)} ms to build, then the longest frame ${Math.max(...w).toFixed(0)} ms`);
  if (process.env.FIRST === 'lab') {
    await browser.close();
    process.exit(0);
  }
  const all = [];
  for (let world = 1; world <= 10; world++) {
    await startScene(page, `ow${world}`);
    await sleep(150 * THROTTLE);
    await reset();
    const built = await page.evaluate((world) => {
      const s = window.__game.scene.getScene('Overworld');
      if (s.dialogueActive) s.closeDialogue();
      const t0 = performance.now();
      s.constructor['WORLD_GUARDIANS'][world].open(s);
      return performance.now() - t0;
    }, world);
    await sleep(100 * THROTTLE);
    const f = await read();
    all.push(built + f[0] + (f[1] || 0));
    console.log(`panel of world ${world}, first opening: ${built.toFixed(0)} ms to build, then frames ${f.slice(0, 3).map((x) => x.toFixed(0)).join(', ')} ms`);
  }
  console.log(`ten panels together: ${all.reduce((a, b) => a + b, 0).toFixed(0)} ms`);
} else {
  for (const id of process.argv.slice(2)) {
    await startScene(page, id);
    await sleep(500 * THROTTLE);
    await reset();
    await sleep(4000);
    const w = (await read()).sort((a, b) => a - b);
    console.log(`${id.padEnd(9)} ${(w.reduce((a, b) => a + b, 0) / w.length).toFixed(2)} ms a frame, median ${w[w.length >> 1].toFixed(2)}, p95 ${w[Math.floor(w.length * 0.95)].toFixed(2)}, ${w.length} frames in 4 s`);
  }
}
if (errors.length) console.log('page errors:', errors.slice(0, 4));
await browser.close();
process.exit(0);
