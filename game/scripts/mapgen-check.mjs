// Generates every world's map many times over and independently re-verifies
// DESIGN.md/CODEMAP.md's two mapgen invariants (A: outside the passes and the
// guardian's own tile, no single tile cuts `start` from `goal`, so a wild can
// always be walked around; B: `mid` is a true articulation point between
// `start` and `goal`) rather than trusting mapgen.ts's own internal
// retry/verify pass -- a bug inside forceChokepoint, verifyChokepoint or
// unavoidableTiles itself wouldn't be caught by that pass re-checking its own
// work. It also holds what a shape says about its tiles to the finished grid:
// the sea and the domain tints lie on impassable ground only and cover it,
// domains that face each other across a seam differ in invariant, as do the two
// sides of the road at both passes of World 3, and World 9 has a vacancy.
// Every world is checked at every world size the Settings station offers,
// since the size factor multiplies every length the generators are written in.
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
      "export { worldScale, passZoneRows, PASS_HALF_WIDTH } from './src/world/generators/shared';",
      "export { invariantOfTint, isDomainTint } from './src/world/generators/world3';",
      "export { isSeaTint } from './src/world/generators/world6';",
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
const { generateWorldMap, worldScale, gridDimsFor, passZoneRows, invariantOfTint, isDomainTint, isSeaTint, WORLD_SIZE_PRESETS, PASS_HALF_WIDTH } =
  await import(`file://${outFile}`);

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

// The share of walkable tiles that belong to no walkable two-by-two block,
// which is what single-file ground looks like whichever way it runs. Reported
// as a rate rather than failed on: a spur or the tip of a branch may be one
// tile wide, and only a tile the route cannot avoid (cutTiles below) lets a
// wild block the way.
function narrowTileFraction(walkable, gridW, gridH) {
  let total = 0;
  let narrow = 0;
  const w = (x, y) => walkable[y]?.[x];
  for (let y = 0; y < gridH; y++) {
    for (let x = 0; x < gridW; x++) {
      if (!walkable[y][x]) continue;
      total++;
      const inBlock = [-1, 1].some((dx) => [-1, 1].some((dy) => w(x + dx, y) && w(x, y + dy) && w(x + dx, y + dy)));
      if (!inBlock) narrow++;
    }
  }
  return total === 0 ? 0 : narrow / total;
}

function neighbours(x, y, gridW, gridH) {
  return [
    [x + 1, y],
    [x - 1, y],
    [x, y + 1],
    [x, y - 1],
  ].filter(([nx, ny]) => nx >= 0 && nx < gridW && ny >= 0 && ny < gridH);
}

// Every tile, `from` and `to` aside, whose loss alone cuts the two apart: the
// articulation points between them, by depth-first search and low links. The
// generator finds the same tiles by walking one route (shared.ts's
// unavoidableTiles), so a mistake in either shows here.
function cutTiles(walkable, gridW, gridH, from, to) {
  const at = (x, y) => y * gridW + x;
  const order = new Int32Array(gridW * gridH).fill(-1);
  const low = new Int32Array(gridW * gridH);
  const parent = new Int32Array(gridW * gridH).fill(-1);
  const open = (i) => {
    const x = i % gridW;
    const y = (i - x) / gridW;
    const out = [];
    if (walkable[y][x + 1]) out.push(i + 1);
    if (walkable[y][x - 1]) out.push(i - 1);
    if (walkable[y + 1]?.[x]) out.push(i + gridW);
    if (walkable[y - 1]?.[x]) out.push(i - gridW);
    return out;
  };
  const root = at(from.x, from.y);
  let count = 0;
  order[root] = low[root] = count++;
  const stack = [{ i: root, next: open(root) }];
  while (stack.length) {
    const { i, next } = stack[stack.length - 1];
    if (next.length) {
      const n = next.pop();
      if (order[n] >= 0) {
        if (n !== parent[i]) low[i] = Math.min(low[i], order[n]);
        continue;
      }
      parent[n] = i;
      order[n] = low[n] = count++;
      stack.push({ i: n, next: open(n) });
      continue;
    }
    stack.pop();
    if (parent[i] >= 0) low[parent[i]] = Math.min(low[parent[i]], low[i]);
  }
  const cuts = [];
  for (let i = at(to.x, to.y); parent[i] >= 0 && parent[i] !== root; i = parent[i]) {
    if (low[i] >= order[parent[i]]) cuts.push({ x: parent[i] % gridW, y: Math.floor(parent[i] / gridW) });
  }
  return cuts;
}

// What is wrong with the tints of a map cut into domains (World 3, or World 10
// on its shape), or null: a walkable tile is the lit seam and carries none,
// every other tile carries its own domain's, and two domains that face each
// other across a seam differ in invariant and so in tint.
function domainFault(map, gridW, gridH) {
  const { walkable, regionColor, domains } = map;
  const tintOf = new Map();
  const nearest = domains.map((row) => row.map(() => null));
  const queue = [];
  for (let y = 0; y < gridH; y++) {
    for (let x = 0; x < gridW; x++) {
      const tint = regionColor[y][x];
      if (walkable[y][x]) {
        if (tint !== null) return `the walkable tile at ${key(x, y)} has the tint of a domain`;
        continue;
      }
      if (!isDomainTint(tint)) return `the blocked tile at ${key(x, y)} has no domain tint`;
      const domain = domains[y][x];
      if (tintOf.has(domain) && tintOf.get(domain) !== tint) return `domain ${domain} has two tints`;
      tintOf.set(domain, tint);
      nearest[y][x] = domain;
      queue.push([x, y]);
    }
  }
  // The seam between two domains runs where the ground nearest to one meets
  // the ground nearest to the other.
  for (let k = 0; k < queue.length; k++) {
    const [x, y] = queue[k];
    for (const [nx, ny] of neighbours(x, y, gridW, gridH)) {
      if (nearest[ny][nx] === null) {
        nearest[ny][nx] = nearest[y][x];
        queue.push([nx, ny]);
      }
    }
  }
  for (const [x, y] of queue) {
    for (const [nx, ny] of neighbours(x, y, gridW, gridH)) {
      const a = nearest[y][x];
      const b = nearest[ny][nx];
      if (a === b) continue;
      const invariant = invariantOfTint(tintOf.get(a));
      if (invariant === invariantOfTint(tintOf.get(b))) return `domains ${a} and ${b} meet at ${key(x, y)} and both have invariant ${invariant}`;
    }
  }
  return null;
}

// The first row of a pass whose road has the same invariant on its two sides,
// or null. Read from the tints alone, since the labels in `domains` come from
// the same step of the generator that is tested here.
function throatFault({ walkable, regionColor, start, goal }, passRows) {
  for (const y of passRows) {
    const row = walkable[y];
    const throat = Math.abs(y - start.y) < Math.abs(y - goal.y) ? start : goal;
    if (!row[throat.x]) {
      if (y >= goal.y && y <= start.y) return `the road is blocked at ${key(throat.x, y)}`;
      continue;
    }
    let left = throat.x;
    let right = throat.x;
    while (row[left]) left--;
    while (row[right]) right++;
    if (left < 0 || right >= row.length) continue;
    const [a, b] = [left, right].map((x) => invariantOfTint(regionColor[y][x]));
    if (a === b) return `the road of the pass has invariant ${a} on both sides at row ${y}`;
  }
  return null;
}

// What is wrong with the sea of a coast (World 6, or World 10 on its shape),
// or null: a tile one can walk on is beach, and right of the last one of a
// row there is only water.
function seaFault({ walkable, regionColor }) {
  for (let y = 0; y < walkable.length; y++) {
    const shore = walkable[y].lastIndexOf(true);
    for (let x = 0; x < walkable[y].length; x++) {
      const sea = isSeaTint(regionColor[y][x]);
      if (walkable[y][x] && sea) return `the walkable tile at ${key(x, y)} has the colour of the sea`;
      if (shore >= 0 && x > shore && !sea) return `the tile at ${key(x, y)}, seaward of the beach, is not sea`;
    }
  }
  return null;
}

// Whether the plain has a hole in it: blocked ground that no blocked ground
// joins to the edge of the grid, corners counted as joining.
function hasVacancy(walkable, gridW, gridH) {
  const outside = walkable.map((row) => row.map(() => false));
  const stack = [];
  const flood = (x, y) => {
    if (x < 0 || x >= gridW || y < 0 || y >= gridH || walkable[y][x] || outside[y][x]) return;
    outside[y][x] = true;
    stack.push([x, y]);
  };
  for (let x = 0; x < gridW; x++) for (const y of [0, gridH - 1]) flood(x, y);
  for (let y = 0; y < gridH; y++) for (const x of [0, gridW - 1]) flood(x, y);
  while (stack.length) {
    const [x, y] = stack.pop();
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) flood(x + dx, y + dy);
  }
  return walkable.some((row, y) => row.some((open, x) => !open && !outside[y][x]));
}

// The first walkable tile north of `goalY` or south of `startY`, as "x,y",
// or null when the ground keeps to the band between the two passes.
function outOfBandTile(walkable, gridW, gridH, goalY, start) {
  for (let y = 0; y < gridH; y++) {
    if (y >= goalY && y <= start.y) continue;
    for (let x = 0; x < gridW; x++) {
      if (!walkable[y][x]) continue;
      // Behind the start row the entry throat itself runs on to the grid's
      // edge (roadBackFault); anything wider than the throat
      // is ground the world is offering where nothing should stand.
      if (y > start.y && Math.abs(x - start.x) <= PASS_HALF_WIDTH) continue;
      return key(x, y);
    }
  }
  return null;
}

// Every world a player walks into is joined to the one before it: the road
// runs on behind the start, as wide as the throat, to the grid's near edge
// (WORLDS.md, "The worlds are joined"). World 1 is entered from the Lab, which
// is no place, and has nothing behind it.
function roadBackFault(walkable, gridH, world, start) {
  if (gridH - 1 <= start.y) return 'no row lies behind the start';
  for (let y = start.y + 1; y < gridH; y++) {
    for (let x = start.x - PASS_HALF_WIDTH; x <= start.x + PASS_HALF_WIDTH; x++) {
      if (walkable[y][x] !== world > 1) return world > 1 ? `the road back is broken at ${key(x, y)}` : `World 1 has ground behind its start at ${key(x, y)}`;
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
    const fail = (what) => {
      failures++;
      console.error(`FAIL ${size.label} world ${world} (${playerType ?? 'n/a'}) iter ${i}: ${what}`);
    };

    const ok = reachable(map.walkable, GRID_W, GRID_H, map.start, map.goal);
    if (!ok) {
      fail('start cannot reach goal');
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
      fail(`mid too close to goal/start (dist ${midToGoal}, mid.y=${map.mid.y}, goal.y=${map.goal.y}, start.y=${map.start.y})`);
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
      fail('goal still reachable with mid removed -- not a real chokepoint');
    }

    // Nothing walkable outside the goal..start band: north of the goal row
    // is the view past the exit pass (plan.ts and OverworldScene read that
    // row as the world's far edge), south of the start row is behind the
    // entry pass, and wilds, tokens and respawns would land on either. The
    // one exception is the entry throat's own width behind the start, the
    // road to the world before: those rows are pass rows (passZoneRows), so
    // nothing spawns on them.
    const outside = outOfBandTile(map.walkable, GRID_W, GRID_H, map.goal.y, map.start);
    const road = roadBackFault(map.walkable, GRID_H, world, map.start);
    if (road) fail(road);
    if (outside) fail(`walkable tile at ${outside} outside rows ${map.goal.y}..${map.start.y}`);

    // Nothing spawns on a pass row or on the guardian's own tile; anywhere
    // else a tile the route cannot avoid is one a wild can block it on.
    const passRows = passZoneRows(map.start, map.goal, map.mid, size.scale, GRID_H);
    const cuts = cutTiles(map.walkable, GRID_W, GRID_H, map.start, map.goal).filter(
      (t) => !passRows.has(t.y) && !(t.x === map.mid.x && t.y === map.mid.y)
    );
    if (cuts.length) fail(`every route has to cross ${cuts.map((t) => key(t.x, t.y)).join(' ')}, with the guardian at ${key(map.mid.x, map.mid.y)}`);
    const slim = map.rows.find((r) => r.left === r.right);
    if (slim) fail(`row ${slim.y} offers a run one tile wide to a wild`);

    // World 10 borrows the shapes of the others, so what is asked of a map
    // here goes by what it carries, and by the world only where the world
    // always carries it.
    if (world === 3 && !map.domains) fail('no domains');
    if (map.domains) {
      const fault = domainFault(map, GRID_W, GRID_H) ?? throatFault(map, passRows);
      if (fault) fail(fault);
    }
    const coast = map.regionColor.some((row) => row.some(isSeaTint));
    if (world === 6 && !coast) fail('no sea');
    if (coast) {
      const fault = seaFault(map);
      if (fault) fail(fault);
    }
    if (world === 9 && !hasVacancy(map.walkable, GRID_W, GRID_H)) fail('no vacancy in the plain');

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
console.log(`Average share of single-file ground (tiles in no walkable 2x2 block, lower is better): ${((totalNarrowFrac / totalMaps) * 100).toFixed(2)}%`);
if (failures > 0) {
  console.error(`${failures} invariant failure(s).`);
  process.exit(1);
}
console.log('All maps passed: reachability, no single-tile crossing (invariant A), chokepoint (invariant B), in-band, the road back, tints, invariants of neighbouring domains, vacancies.');
}
