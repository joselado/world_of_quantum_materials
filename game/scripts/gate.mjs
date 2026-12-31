// The check to run before a push, in one command: everything quick first and
// at once, then the game itself in a browser.
//
//   types          tsc, which the dev server never runs and the deploy does
//   content-lint   the data tables, and the rules for text a player reads
//   docs           docs/ tables against the game data (gen-docs.mjs --check)
//   languages      the translations: slots, formulas, dashes, characters
//   quiz topics    questions written since the last reading of the flagged ones
//   web guide      the page made from README.md and docs/: its links, pictures, edition
//   maps           mapgen-check, only when what generates a map has changed
//   boot           boot-check, the built single file opened from disk
//   component      component-check, every mechanism in a real browser
//
// A failure among the others ends the run before component-check, which would
// be spent on code that is about to change. `-- --all` runs everything
// regardless, the maps included.
//
// Usage (from game/): npm run gate
//   npm run gate -- --shards 2     component-check in two browsers instead of four, for a
//                                  computer with little free memory (about 2 GB for each)

import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const gameDir = path.resolve(here, '..');
const tsc = path.join(path.dirname(createRequire(import.meta.url).resolve('typescript/package.json')), 'bin', 'tsc');
const ALL = process.argv.includes('--all');
const shards = process.argv.indexOf('--shards');
const SHARDS = shards < 0 ? [] : process.argv.slice(shards, shards + 2);
const started = Date.now();

const git = (...args) => execFileSync('git', args, { cwd: gameDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').filter(Boolean);

// Whether a map could come out differently from the one on the remote: any
// generator, or the settings that hold the world sizes. True when git cannot
// say.
function mapsChanged() {
  try {
    const touched = [...git('diff', '--name-only', '@{upstream}'), ...git('ls-files', '--others', '--exclude-standard', '--full-name')];
    return touched.some((f) => /^game\/(src\/world\/|src\/data\/settings\.ts|scripts\/mapgen-check\.mjs)/.test(f));
  } catch {
    return true;
  }
}

// Runs one step; `live` passes its output through as it comes, otherwise it is
// shown only if the step fails.
// Its time is limited, so a check that hangs is a failure and not a wait. The
// variables that point a check at something else than this checkout, or at a
// part of it, are taken away: QM_URL in particular names another server.
const KEPT = ['QM_GPU', 'QM_GPU_ARGS'];
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'GAME_DIR' && (!k.startsWith('QM_') || KEPT.includes(k))));
const LIMIT_MS = 20 * 60000;
const running = new Set();
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    for (const child of running) child.kill('SIGTERM');
    process.exit(1);
  });
}
function step(name, args, live = false) {
  const t0 = Date.now();
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, { cwd: gameDir, env, stdio: live ? 'inherit' : ['ignore', 'pipe', 'pipe'] });
    running.add(child);
    let out = '';
    const timer = setTimeout(() => {
      out += `\nnot finished after ${LIMIT_MS / 60000} minutes`;
      child.kill('SIGKILL');
    }, LIMIT_MS);
    child.stdout?.on('data', (d) => (out += d));
    child.stderr?.on('data', (d) => (out += d));
    child.on('exit', (code) => {
      clearTimeout(timer);
      running.delete(child);
      const ok = code === 0;
      const last = out.trim().split('\n').pop() ?? '';
      console.log(`${ok ? 'ok    ' : 'FAILED'} ${name} [${((Date.now() - t0) / 1000).toFixed(1)}s]${ok && last ? ` ${last.slice(0, 160)}` : ''}`);
      if (!ok && out.trim()) console.log(out.trim().replace(/^/gm, '    '));
      resolve({ name, ok });
    });
  });
}
const script = (name, ...args) => [path.join(here, `${name}.mjs`), ...args];

function finish(results) {
  const failed = results.filter((r) => !r.ok).map((r) => r.name);
  console.log(`gate: ${failed.length ? `FAILED (${failed.join(', ')})` : 'passed'} in ${((Date.now() - started) / 1000).toFixed(0)}s`);
  process.exit(failed.length ? 1 : 0);
}

const quick = [
  step('types', [tsc, '--noEmit', '-p', '.']),
  step('content-lint', script('content-lint')),
  step('docs', script('gen-docs', '--check')),
  step('languages', script('i18n', '--check')),
  step('quiz topics', script('quiz-topic-check')),
  step('web guide', script('guide-web', '--check')),
  step('boot', script('boot-check')),
];
if (ALL || mapsChanged()) quick.push(step('maps', script('mapgen-check')));
else console.log('--     maps: not run, nothing that generates a map differs from the remote');
const results = await Promise.all(quick);
if (!ALL && results.some((r) => !r.ok)) {
  console.log('component-check was not run.');
  finish(results);
}
results.push(await step('component', script('component-check', ...SHARDS), true));
finish(results);
