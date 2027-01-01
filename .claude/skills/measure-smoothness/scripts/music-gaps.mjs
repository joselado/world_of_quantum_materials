// What the music takes from the picture: the same walk and the same fights with the music
// off, Classic and Modern, second by second from the moment each place is entered.
//
//   node music-gaps.mjs                                 mute, classic, modern
//   CPUS=12,13 LOAD=4 node music-gaps.mjs modern mute   two cores of this machine, with four
//                                                       busy programs on them
//   WALK=ow1:10,bt1:5,ow5:10   the places and the seconds in each (ow<N> walks, bt<N> fights)
//   THROTTLE=4 QUERY=scale=1 VIEW=1920x1080   as in walk-gaps.mjs
//
// A line says for each second the frames shown, the longest gap in ms, and the share of one
// core that the workers (which make and mix the Modern music) and the audio threads take.
// The first two or three seconds are the scene being built, in every style. What belongs to
// the music is what the silent line does not have. Below the lines stand the calls of the
// music engine that held the main thread for more than 4 ms.
//
// THROTTLE slows the main thread alone. The workers and the audio threads keep their speed, so
// CPUS with LOAD is the nearer picture of a small laptop that has other things to do.
import fs from 'node:fs';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

if (process.env.CPUS && !process.env.QM_PINNED) {
  const { status } = spawnSync('taskset', ['-c', process.env.CPUS, process.execPath, fileURLToPath(import.meta.url), ...process.argv.slice(2)], {
    stdio: 'inherit',
    env: { ...process.env, QM_PINNED: '1' },
  });
  process.exit(status ?? 1);
}
process.env.QM_GPU_ARGS ||= '--use-angle=vulkan --enable-features=Vulkan --enable-gpu --ignore-gpu-blocklist --mute-audio';
const { openGame, sleep } = await import('./common.mjs');

const styles = process.argv.length > 2 ? process.argv.slice(2) : ['mute', 'classic', 'modern'];
const walk = (process.env.WALK || 'ow1:8,bt1:4,ow1:4').split(',').map((s) => s.split(':'));
const [width, height] = (process.env.VIEW || '1920x1080').split('x').map(Number);
const load = () => fs.readFileSync('/proc/loadavg', 'utf8').split(' ')[0];
if (Number(load()) > 4) console.log(`WARNING: this computer is busy (load ${load()}), so the frames below say little.`);

const busy = Array.from({ length: Number(process.env.LOAD || 0) }, () => spawn('sh', ['-c', 'while :; do :; done']));
process.on('exit', () => busy.forEach((b) => b.kill('SIGKILL')));
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => process.exit(1));

// The time each thread of the browser has had, in hundredths of a second.
function threads(root) {
  const children = {};
  for (const line of execFileSync('ps', ['-eo', 'pid=,ppid=']).toString().trim().split('\n')) {
    const [pid, parent] = line.trim().split(/\s+/).map(Number);
    (children[parent] ??= []).push(pid);
  }
  const all = [root];
  for (const pid of all) all.push(...(children[pid] ?? []));
  const sum = { workers: 0, audio: 0 };
  for (const pid of all) {
    let ids = [];
    try { ids = fs.readdirSync(`/proc/${pid}/task`); } catch { continue; }
    for (const id of ids) {
      try {
        const stat = fs.readFileSync(`/proc/${pid}/task/${id}/stat`, 'utf8');
        const name = stat.slice(stat.indexOf('(') + 1, stat.lastIndexOf(')'));
        const f = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
        const time = Number(f[11]) + Number(f[12]);
        if (/Worker/.test(name)) sum.workers += time;
        if (/Audio|Reverb/.test(name)) sum.audio += time;
      } catch { /* the thread is gone */ }
    }
  }
  return sum;
}

for (const style of styles) {
  const { browser, page, errors, renderer } = await openGame({ width, height, query: process.env.QUERY || '', throttle: Number(process.env.THROTTLE || 1) });
  console.log(`${style}: ${renderer.type}, drawing buffer ${renderer.buffer}, load of this computer ${load()}`);
  await page.evaluate(async (style) => {
    const { music } = await import('/src/audio/music.ts');
    window.__held = [];
    for (const name of ['play', 'begin', 'setStyle', 'prepare']) {
      const call = music[name];
      music[name] = function (...args) {
        const t = performance.now();
        try { return call.apply(this, args); } finally {
          const ms = performance.now() - t;
          if (ms > 4) window.__held.push(`${name} ${ms.toFixed(0)} ms`);
        }
      };
    }
    window.__shown = [];
    let last = performance.now();
    const tick = (now) => { window.__shown.push([now, now - last]); last = now; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    window.__game.registry.set('musicStyle', style);
    music.setStyle(style);
  }, style);
  for (const [id, seconds] of walk) {
    const fight = id.startsWith('bt');
    const from = await page.evaluate(([fight, world]) => {
      const g = window.__game;
      window.__seed();
      for (const k of ['Title', 'Hub', 'Overworld', 'Battle']) if (g.scene.isActive(k) || g.scene.isSleeping(k)) g.scene.stop(k);
      if (fight) g.scene.start('Battle', { world, isRival: false, wild: { name: 'Iron', type: 'metal', color: 0x7a8a99, variant: 'shard', moves: ['tunnelStrike'] }, attackMultiplier: 1 });
      else g.scene.start('Overworld', { world, regenerate: true });
      return performance.now();
    }, [fight, Number(id.replace(/\D/g, ''))]);
    if (!fight) await page.keyboard.down('ArrowUp');
    const shares = [];
    let before = threads(browser.process().pid);
    const start = Date.now();
    for (let i = 1; i <= Number(seconds); i++) {
      await sleep(Math.max(0, start + i * 1000 - Date.now()));
      const now = threads(browser.process().pid);
      shares.push(`${now.workers - before.workers}/${now.audio - before.audio}`);
      before = now;
    }
    if (!fight) await page.keyboard.up('ArrowUp');
    const shown = await page.evaluate((from) => window.__shown.filter(([at]) => at > from), from);
    const each = shares.map((_, i) => shown.filter(([at]) => at >= from + i * 1000 && at < from + (i + 1) * 1000).map(([, gap]) => gap));
    console.log(`  ${id.padEnd(5)} frames ${each.map((g) => String(g.length).padStart(3)).join('')} | longest ${each.map((g) => String(Math.round(Math.max(0, ...g))).padStart(5)).join('')} | workers/audio % ${shares.join(' ')}`);
  }
  const held = await page.evaluate(() => window.__held);
  console.log(`  held the main thread: ${held.join(', ') || 'nothing above 4 ms'}`);
  if (errors.length) console.log('  errors', errors.slice(0, 3));
  await browser.close();
}
process.exit(0);
