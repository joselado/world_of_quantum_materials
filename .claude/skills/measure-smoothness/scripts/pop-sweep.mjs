// Looks for what changes from one frame to the next while the player walks: a stone
// that gets another shape at a distance, a tree that is there all at once, a shade that
// jumps. What only comes nearer moves a little on every frame and as much on the next
// one, so whatever changes much more than on the frames beside it is a pop.
//
// The camera walks the real way from the entrance to the pass. How a pop is told from a walk
// is in game/scripts/lib/land-sweep.mjs.
//
//   node pop-sweep.mjs ow1 ow3 uq3 ...    the original road, and the ultraquantum one
//   STEP=0.01 TILES=1.2                   tiles a frame, and the length of a stretch
//   FROM=0,0.45,0.85                      where along the way the stretches begin
//   SHEET=dir                             the worst frames of each scene, before | after | difference
//   VERBOSE=1                             the worst frames in words
//   LIMIT=n                               exit 1 where a frame pops by more than n
//   QUERY=relief=off                      the level land, which is drawn on every frame
//   GAME_DIR=.../game                     another checkout
//
// A scene's number is the changed area of its worst frame: levels of 255 over the
// smooth change, summed over the squares and given in pixels of full change.
//
// The control is a stone of 12 by 8 pixels that is there from one frame on, and the sweep
// has to see it. Exit 2 where it does not.
import fs from 'node:fs';
import path from 'node:path';
import { enterWay, openGame } from './common.mjs';

const scenes = process.argv.slice(2);
if (!scenes.length || scenes.some((id) => !/^(ow|uq)\d+$/.test(id))) {
  console.error('usage: node pop-sweep.mjs ow<N> uq<N> ...');
  process.exit(2);
}
const STEP = Number(process.env.STEP || 0.01);
const TILES = Number(process.env.TILES || 1.2);
const FROM = (process.env.FROM || '0.02,0.45,0.85').split(',').map(Number);
const LIMIT = Number(process.env.LIMIT || 0);
const { SHEET, VERBOSE } = process.env;
if (SHEET) fs.mkdirSync(SHEET, { recursive: true });

const { browser, page, errors, renderer } = await openGame({ width: 854, height: 480, query: `scale=1&${process.env.QUERY || ''}` });
console.log(`renderer ${renderer.type} on ${renderer.gpu}`);

let failed = 0;
let blind = false;
for (const id of scenes) {
  const length = await enterWay(page, id);
  const stretches = FROM.map((share) => Math.max(0, Math.min(length - 1 - TILES, Math.round(share * length))));
  const pops = [];
  for (const from of stretches) {
    pops.push(...(await page.evaluate(({ from, n, step }) => window.__way.sweep(from, n, step), { from, n: Math.round(TILES / STEP), step: STEP })));
  }
  const control = await page.evaluate((from) => window.__way.control(from), stretches[0]);
  if (control < 5) blind = true;
  const order = [...pops].sort((a, b) => b.pop - a.pop);
  const many = pops.filter((p) => p.pop > 40).length;
  const total = pops.reduce((sum, p) => sum + p.pop, 0);
  console.log(`${id.padEnd(5)} worst ${String(order[0].pop).padStart(5)}  95% ${String(order[Math.floor(pops.length * 0.05)].pop).padStart(4)}  a tile ${String(Math.round(total / (TILES * stretches.length))).padStart(6)}  frames over 40: ${many} of ${pops.length}  (control ${control})`);
  if (LIMIT && order[0].pop > LIMIT) failed++;
  if (VERBOSE) for (const p of order.slice(0, 8)) console.log(`      at ${p.t.toFixed(2)} pop ${p.pop}, most at ${p.x},${p.y} by ${p.worst} levels`);
  if (SHEET) {
    const seen = [];
    for (const p of order) {
      if (seen.length === 4) break;
      if (seen.some((o) => Math.abs(((o.t - p.t) % 1)) < 0.03 && Math.abs(o.y - p.y) < 40)) continue;
      seen.push(p);
      const png = await page.evaluate(({ t, x, y, STEP }) => window.__way.picture([window.__way.draw(t - STEP), window.__way.draw(t)], x, y), { ...p, STEP });
      fs.writeFileSync(path.join(SHEET, `${id}-${seen.length}.png`), Buffer.from(png, 'base64'));
    }
  }
}
if (errors.length) console.log('page errors:', errors.slice(0, 4));
await browser.close();
process.exit(blind ? 2 : failed ? 1 : 0);
