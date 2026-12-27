// The time of every frame of a walk on the processor and on the graphics card,
// and what the slowest tenth of the frames had in common.
//   THROTTLE=4 node walk-costs.mjs ow1 ow7
// GAME_DIR names the game/ folder of another checkout, to compare it in turns.
import { openGame, startScene, sleep } from './common.mjs';

const { browser, page } = await openGame({ width: 1920, height: 1080, throttle: +(process.env.THROTTLE || 1), query: `scale=${process.env.SC || 2}` });
for (const id of process.argv.slice(2)) {
  await startScene(page, id);
  await sleep(+(process.env.WAIT || 2500));
  await page.keyboard.down('ArrowUp');
  await sleep(200);
  const line = await page.evaluate(async () => {
    const { loop, renderer } = window.__game;
    const ext = renderer.gl.getExtension('EXT_disjoint_timer_query');
    if (!ext) return 'no timer on this graphics card';
    const frames = [];
    let now;
    const { preRender, postRender } = renderer;
    renderer.preRender = function () {
      now.query = ext.createQueryEXT();
      ext.beginQueryEXT(ext.TIME_ELAPSED_EXT, now.query);
      return preRender.call(this);
    };
    renderer.postRender = function () {
      const out = postRender.call(this);
      ext.endQueryEXT(ext.TIME_ELAPSED_EXT);
      return out;
    };
    const { callback } = loop;
    loop.callback = (...args) => {
      now = { start: performance.now() };
      callback(...args);
      now.cpu = performance.now() - now.start;
      frames.push(now);
    };
    await new Promise((done) => setTimeout(done, 4000));
    loop.callback = callback;
    renderer.preRender = preRender;
    renderer.postRender = postRender;
    await new Promise((done) => setTimeout(done, 300));
    const shown = frames.filter((f) => f.query);
    shown.forEach((f, i) => {
      f.gpu = ext.getQueryObjectEXT(f.query, ext.QUERY_RESULT_EXT) / 1e6;
      f.gap = i + 1 < shown.length ? shown[i + 1].start - f.start : 0;
    });
    shown.pop();
    const at = (key, share) => shown.map((f) => f[key]).sort((a, b) => a - b)[Math.floor(shown.length * share)].toFixed(1);
    const slow = [...shown].sort((a, b) => b.gap - a.gap).slice(0, Math.ceil(shown.length / 10));
    const mean = (key) => (slow.reduce((sum, f) => sum + f[key], 0) / slow.length).toFixed(1);
    return `${shown.length} frames | ${['cpu', 'gpu', 'gap'].map((key) => `${key} ${at(key, 0.5)}, p95 ${at(key, 0.95)}`).join(' | ')} | slowest tenth: gap ${mean('gap')} cpu ${mean('cpu')} gpu ${mean('gpu')}`;
  });
  console.log((process.env.TAG || '').padEnd(4), id.padEnd(6), line);
  await page.keyboard.up('ArrowUp');
}
await browser.close();
process.exit(0);
