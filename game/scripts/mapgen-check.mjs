// Generates every world's map many times over and independently re-verifies
// DESIGN.md/CODEMAP.md's two mapgen invariants (A: every walkable tile is
// part of an actual >=2-tile-wide block, not single-file; B: `mid` is a
// true articulation point between `start` and `goal`) rather than trusting
// mapgen.ts's own internal retry/verify pass -- a bug inside forceChokepoint
// or verifyChokepoint itself wouldn't be caught by that pass re-checking
// its own work. Every world is checked at every world size the Settings
// station offers, since the size factor multiplies every length the
// generators are written in.
//
// Bundles the generator side with esbuild (already a transitive dependency
// via vite) since those modules are plain TS with no Phaser import, unlike
// most of src/ -- see generators/shared.ts's own module comment. The bundle
// entry is written here rather than being a file in src/: what this script
// needs is mapgen plus the size presets and the scale helper, which is a
// combination only this script wants. Run via `npm run mapgen:check` (or
// directly with `node scripts/mapgen-check.mjs`).
//
// The maps are independent, so each size of each world (of each
// player type, in World 10) is one job, and the jobs are shared out to worker threads (half the processors, at most eight),
// the big maps first.

import esbuild from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tempDir } from './lib/harness.mjs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const gameDir = path.resolve(__dirname, '..');

const outFile = isMainThread ? path.join(tempDir('mapgen-check-'), 'mapgen.mjs') : workerData.outFile;
const built = isMainThread && await esbuild.build({
  stdin: {
    contents: [
      "export { generateWorldMap } from './src/world/mapgen';",
      "export { worldScale, PASS_HALF_WIDTH } from './src/world/generators/shared';",
      "export { WORLD_SIZE_PRESETS, gridDimsFor } from './src/data/settings';",
    ].join('\n'),
    resolveDir: gameDir,
    loader: 'ts',
  },
  bundle: true,
  format: 'esm',
  platform: 'node',
  target: 'es2020',
  write: false,
});

if (isMainThread) fs.writeFileSync(outFile, built.outputFiles[0].text);
const { generateWorldMap, worldScale, gridDimsFor, WORLD_SIZE_PRESETS, PASS_HALF_WIDTH } = await import(`file://${outFile}`);

// Every size the Lab's Settings station offers (data/settings.ts's
// WORLD_SIZE_PRESETS), not just the default one: the invariants are what make
// a world walkable at all, and a world-size factor multiplies every length a
// generator is written in, so each size is its own geometry to prove.
const SIZES = WORLD_SIZE_PRESETS.map((preset) => {
  const dims = gridDimsFor(preset.factor);
  return {
    label: preset.label,
    scale: worldScale(preset.factor),
    gridW: dims.w,
    gridH: dims.h,
    start: { x: Math.floor(dims.w / 2), y: dims.h - Math.max(2, Math.round(5 * preset.factor)) },
  };
});
const ITERATIONS_PER_WORLD = 400;
const WORLD10_TYPES = [
  'metal',
  'semiconductor',
  'insulator',
  'metallicMagnet',
  'insulatingMagnet',
  'multiferroic',
  'ferroelectric',
  'quantumSpinLiquid',
  'kondoHeavyFermion',
  'superconductor',
  'chernSuperconductor',
  'quantumSpinHall',
  'chernInsulator',
  'fractionalChern',
  'adaptive',
  undefined,
];

function key(x, y) {
  return `${x},${y}`;
}

function reachable(walkable, gridW, gridH, from, to, blocked) {
  const seen = new Set([key(from.x, from.y)]);
  const stack = [from];
  while (stack.length) {
    const cur = stack.pop();
    if (cur.x === to.x && cur.y === to.y) return true;
    for (const [nx, ny] of [
      [cur.x + 1, cur.y],
      [cur.x - 1, cur.y],
      [cur.x, cur.y + 1],
      [cur.x, cur.y - 1],
    ]) {
      if (nx < 0 || nx >= gridW || ny < 0 || ny >= gridH) continue;
      const k = key(nx, ny);
      if (seen.has(k) || blocked?.has(k)) continue;
      if (!walkable[ny]?.[nx]) continue;
      seen.add(k);
      stack.push({ x: nx, y: ny });
    }
  }
  return false;
}

// Invariant A proxy: every walkable tile belongs to some straight run of
// >= 2 consecutive walkable tiles, horizontally or vertically -- a
// best-effort geometric check (see world/generators/shared.ts's own note:
// there's no false-positive-free generic test for "visually >= 2 wide" at
// branch tips/turns without knowing local path direction), reported as a
// rate rather than a hard pass/fail.
function narrowTileFraction(walkable, gridW, gridH) {
  let total = 0;
  let narrow = 0;
  for (let y = 0; y < gridH; y++) {
    for (let x = 0; x < gridW; x++) {
      if (!walkable[y][x]) continue;
      total++;
      const w = (xx, yy) => walkable[yy]?.[xx];
      const hasPair =
        (w(x - 1, y) && w(x, y)) ||
        (w(x, y) && w(x + 1, y)) ||
        (w(x, y - 1) && w(x, y)) ||
        (w(x, y) && w(x, y + 1));
      if (!hasPair) narrow++;
    }
  }
  return total === 0 ? 0 : narrow / total;
}

// The first walkable tile north of `goalY` or south of `startY`, as "x,y",
// or null when the ground keeps to the band between the two passes.
function outOfBandTile(walkable, gridW, gridH, goalY, start) {
  for (let y = 0; y < gridH; y++) {
    if (y >= goalY && y <= start.y) continue;
    for (let x = 0; x < gridW; x++) {
      if (!walkable[y][x]) continue;
      // Behind the start row the entry throat itself may run on to the
      // grid's edge (world6.ts's way back); anything wider than the throat
      // is ground the world is offering where nothing should stand.
      if (y > start.y && Math.abs(x - start.x) <= PASS_HALF_WIDTH) continue;
      return key(x, y);
    }
  }
  return null;
}

let failures = 0;
let totalNarrowFrac = 0;
let totalMaps = 0;

function checkWorld(size, world, playerType) {
  const { gridW: GRID_W, gridH: GRID_H, start: START } = size;
  for (let i = 0; i < ITERATIONS_PER_WORLD; i++) {
    const map = generateWorldMap(GRID_W, GRID_H, START, world, size.scale, playerType);
    totalMaps++;

    const ok = reachable(map.walkable, GRID_W, GRID_H, map.start, map.goal);
    if (!ok) {
      failures++;
      console.error(`FAIL ${size.label} world ${world} (${playerType ?? 'n/a'}) iter ${i}: start cannot reach goal`);
      continue;
    }

    // Not a spec'd invariant, just a quality-of-life sanity check: the
    // guardian shouldn't be standing right on top of (or immediately
    // beside) the goal tile the boss/door occupies. Manhattan distance
    // alone would pass e.g. mid=(x,1)/goal=(x+2,1) -- same row, so
    // forceChokepoint's row-wall makes goal itself sit inside the
    // chokepoint gap -- so also fail outright on a shared row/column with
    // start or goal.
    const midToGoal = Math.abs(map.mid.x - map.goal.x) + Math.abs(map.mid.y - map.goal.y);
    if (midToGoal < 2 || map.mid.y === map.goal.y || map.mid.y === map.start.y) {
      failures++;
      console.error(`FAIL ${size.label} world ${world} (${playerType ?? 'n/a'}) iter ${i}: mid too close to goal/start (dist ${midToGoal}, mid.y=${map.mid.y}, goal.y=${map.goal.y}, start.y=${map.start.y})`);
    }

    const blocked = new Set([key(map.mid.x, map.mid.y)]);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      blocked.add(key(map.mid.x + dx, map.mid.y + dy));
    }
    const stillReachable = reachable(map.walkable, GRID_W, GRID_H, map.start, map.goal, blocked);
    if (stillReachable) {
      failures++;
      console.error(`FAIL ${size.label} world ${world} (${playerType ?? 'n/a'}) iter ${i}: goal still reachable with mid removed -- not a real chokepoint`);
    }

    // Nothing walkable outside the goal..start band: north of the goal row
    // is the view past the exit pass (plan.ts and OverworldScene read that
    // row as the world's far edge), south of the start row is behind the
    // entry pass, and wilds, tokens and respawns would land on either. The
    // one exception is the entry throat's own width behind the start,
    // which a world may carry to the grid's edge as the way back: those
    // rows are pass rows (passZoneRows), so nothing spawns on them.
    const outside = outOfBandTile(map.walkable, GRID_W, GRID_H, map.goal.y, map.start);
    if (outside) {
      failures++;
      console.error(`FAIL ${size.label} world ${world} (${playerType ?? 'n/a'}) iter ${i}: walkable tile at ${outside} outside rows ${map.goal.y}..${map.start.y}`);
    }

    // World 6's tint is the sea: a tile one can walk on is beach.
    if (world === 6) {
      const y = map.walkable.findIndex((row, gy) => row.some((open, gx) => open && map.regionColor[gy][gx] !== null));
      if (y >= 0) {
        failures++;
        console.error(`FAIL ${size.label} world 6 iter ${i}: a walkable tile of row ${y} has the colour of the sea`);
      }
    }

    totalNarrowFrac += narrowTileFraction(map.walkable, GRID_W, GRID_H);
  }
}

if (!isMainThread) {
  // generateWorldMap answers with a plain corridor when a world's own shape
  // never comes out valid. That map passes every check here, and the world is
  // gone, so the message it prints counts as a failure.
  const print = console.error;
  console.error = (...args) => {
    if (String(args[0]).startsWith('mapgen:')) failures++;
    print(...args);
  };
  parentPort.on('message', ({ s, world, type }) => {
    failures = totalNarrowFrac = totalMaps = 0;
    checkWorld(SIZES[s], world, type);
    parentPort.postMessage({ failures, totalNarrowFrac, totalMaps });
  });
} else {
  const jobs = SIZES.flatMap((size, s) =>
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].flatMap((world) => (world === 10 ? WORLD10_TYPES : [undefined]).map((type) => ({ s, world, type, area: size.gridW * size.gridH })))
  );
  jobs.sort((a, b) => b.area - a.area);
  const expected = jobs.length * ITERATIONS_PER_WORLD;
  const threads = Math.min(8, Math.max(1, Math.floor(os.cpus().length / 2)));
  await Promise.all(
    Array.from({ length: threads }, () =>
      new Promise((resolve, reject) => {
        const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { outFile } });
        let finished = false;
        const next = () => {
          const job = jobs.shift();
          if (job) worker.postMessage(job);
          else {
            finished = true;
            worker.terminate().then(resolve);
          }
        };
        worker.on('message', (part) => {
          failures += part.failures;
          totalNarrowFrac += part.totalNarrowFrac;
          totalMaps += part.totalMaps;
          next();
        });
        worker.on('error', reject);
        worker.on('exit', () => finished || reject(new Error('a worker ended before its maps were checked')));
        next();
      })
    )
  );
  if (totalMaps !== expected) {
    console.error(`checked ${totalMaps} maps of ${expected}`);
    failures++;
  }
  report();
}

function report() {

console.log(
  `Checked ${totalMaps} generated maps across all 10 worlds (World 10 across ${WORLD10_TYPES.length} player types) at ${SIZES.length} world sizes.`
);
console.log(`Average narrow-tile fraction (invariant A proxy, lower is better): ${((totalNarrowFrac / totalMaps) * 100).toFixed(2)}%`);
if (failures > 0) {
  console.error(`${failures} invariant failure(s).`);
  process.exit(1);
}
console.log('All maps passed reachability + chokepoint (invariant B) + in-band verification.');
}
