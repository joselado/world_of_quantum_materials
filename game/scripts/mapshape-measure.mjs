// Measures how much ground each world actually gives the player to stand on,
// which is what `MAPSHAPE_BUILD_TASK.md` is written against: a world should
// read as a place the player is standing in rather than a path they are being
// led down, and that turns out to be two measurable things rather than one.
//
//  - **mean row width** -- how much walkable floor an occupied row holds. The
//    Storm Flats' wideness is this number.
//  - **runs/row** -- how many disjoint walkable stretches a row holds, which
//    is what genuine route choice looks like once counted. The Entangled Canyon's
//    wideness is this number instead, at barely more floor than a corridor.
//
// A redone world is in band at a mean row width of at least 40% of the grid's
// own width, *or* runs/row >= 1.4; worlds 4 and 7 hit one each and both read
// as wide. The width half is a fraction rather than a tile count because a
// world is as wide as it is next to the grid it stands on: the same shape
// measures 8 tiles at Nano and 33 at Macro and is the same world at both.
// `fill` is kept in view as the ceiling rather than a target: WORLDS.md puts
// each world's identity in its impassable surround, so ground taken past World
// 4's ~48% starts eating the only place the world is allowed to look like
// itself.
//
// A second table reads the walk itself (lib/roads.mjs), since runs/row counts the
// two sides of a small pool like the two sides of a wood:
//
//  - **turns** and **aside** -- how often the easiest walk from the start to the
//    goal lets go of the up key, and how many steps it takes to the sides.
//  - **straight** -- the most rows that one can walk with the up key held.
//  - **steps** -- the shortest walk.
//  - **roads** -- how many roads lead to the guardian and how many on from there,
//    counted by the side on which they pass each large island, and in how many of
//    the maps there are two or more in both halves.
//  - **apart** -- how much longer the longest road of a half is than its shortest.
//  - **pocket** -- how many rows one has to go back at most.
//
// A third one reads the wild crystals, for every encounter setting: how many a map
// stands up, how many that is to a hundred walkable tiles, and how many a player comes
// near (nearWalk) in all and on ten steps, who picks a side at random wherever the way parts.
// The second and the last are what the owner asked to keep as they are when a map gets
// larger or has more roads.
//
// A last one reads the outlines alone (lib/outline.mjs): in how many of its maps the
// nearest of all other maps is one of the same world, how much further the nearest one of
// another world is, and which world it is taken for otherwise. World 10 has the figure of
// the world it borrows and is left out.
//
// Deliberately no pass/fail and no exit code -- this is a reading, taken
// before and after a world's shape is changed, not an invariant.
// mapgen-check.mjs is the one that fails a build. Same esbuild-a-bundle
// approach it uses, and for the same reason: the generator side is plain TS
// with no Phaser import. Run via `npm run mapshape:measure`.

import esbuild from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { likeness, outlineOf } from './lib/outline.mjs';
import { nearWalk, readRoads, someRoad, scatterWilds, walkAlong } from './lib/roads.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Another checkout can be read as well, to compare the two.
const gameDir = process.env.GAME_DIR || path.resolve(__dirname, '..');

const built = await esbuild.build({
  stdin: {
    contents: [
      "export { generateWorldMap, isRoomy } from './src/world/mapgen';",
      "export { worldScale, reachableGround } from './src/world/generators/shared';",
      "export { DENSITY_PRESETS, WORLD_SIZE_PRESETS, gridDimsFor } from './src/data/settings';",
      "export { keepsWayOpen } from './src/world/wilds';",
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

const outFile = path.join(os.tmpdir(), `mapshape-measure-${process.pid}-${Date.now()}.mjs`);
fs.writeFileSync(outFile, built.outputFiles[0].text);
const { generateWorldMap, isRoomy = () => false, worldScale, reachableGround, gridDimsFor, keepsWayOpen, DENSITY_PRESETS, WORLD_SIZE_PRESETS } = await import(`file://${outFile}`);
fs.unlinkSync(outFile);

const SAMPLES = Number(process.env.QM_MAPS) || 60;
const WORLDS = (process.env.QM_WORLDS ?? '1,2,3,4,5,6,7,8,9,10').split(',').map(Number);
// Which size to read at. Meso by default, since the band in the build task is
// quoted at Meso; pass a preset label to read another.
const wanted = (process.argv[2] ?? 'Meso').toLowerCase();
const preset = WORLD_SIZE_PRESETS.find((p) => p.label.toLowerCase() === wanted) ?? WORLD_SIZE_PRESETS[1];
const scale = worldScale(preset.factor);
// The tile OverworldScene actually drops the player on, not the grid's own
// corner: a world's shape is only what it is from where it is entered, and
// World 2's own history is that reading it from the wrong row said something
// entirely different about it.
function gridOf(world) {
  const { w: gridW, h: gridH } = gridDimsFor(preset.factor, isRoomy(world));
  return { gridW, gridH, start: { x: Math.floor(gridW / 2), y: gridH - scale.tiles(5) } };
}
const newMap = (world) => {
  const { gridW, gridH, start } = gridOf(world);
  return generateWorldMap(gridW, gridH, start, world, scale, undefined);
};
// The least island that parts the way, where a world has one of its own (mapgen-check.mjs's
// ROAD_WORLDS).
const ISLANDS = { 3: { rows: 4, cols: 3 }, 7: { rows: 2.4, cols: 2.4 } };

function measure(world) {
  const { gridW, gridH } = gridOf(world);
  let fill = 0;
  let spanTotal = 0;
  let runsTotal = 0;
  let rowsTotal = 0;
  let offRoute = 0;
  const widths = [];

  for (let s = 0; s < SAMPLES; s++) {
    const map = newMap(world);
    const ground = reachableGround(map.walkable, gridW, gridH, map.start);
    let walkable = 0;
    let reached = 0;

    for (let y = 0; y < gridH; y++) {
      let count = 0;
      let runs = 0;
      let min = Infinity;
      let max = -1;
      let prev = false;
      for (let x = 0; x < gridW; x++) {
        const open = map.walkable[y][x];
        if (ground[y][x]) reached++;
        if (open) {
          count++;
          if (x < min) min = x;
          if (x > max) max = x;
          if (!prev) runs++;
        }
        prev = open;
      }
      walkable += count;
      if (count === 0) continue;
      widths.push(count);
      spanTotal += max - min + 1;
      runsTotal += runs;
      rowsTotal++;
    }

    fill += walkable / (gridW * gridH);
    // Ground the chokepoint's row wall severed from the route -- scenery the
    // player can see and never walk to, which every placer already skips.
    offRoute += walkable ? 1 - reached / walkable : 0;
  }

  widths.sort((a, b) => a - b);
  return {
    fill: (100 * fill) / SAMPLES,
    mean: widths.reduce((a, b) => a + b, 0) / widths.length,
    median: widths[Math.floor(widths.length / 2)],
    span: spanTotal / rowsTotal,
    runs: runsTotal / rowsTotal,
    offRoute: (100 * offRoute) / SAMPLES,
  };
}

const WIDE_FRACTION = 0.4;
const MULTIPLE_ROUTES = 1.4;

console.log(`${preset.label}, ${SAMPLES} maps per world\n`);
console.log('world   grid      fill%   mean   of grid   span   runs/row   off-route%   in band');
for (const world of WORLDS) {
  const r = measure(world);
  const fraction = r.mean / gridOf(world).gridW;
  console.log(
    String(world).padEnd(8) +
      `${gridOf(world).gridW}x${gridOf(world).gridH}`.padEnd(10) +
      r.fill.toFixed(1).padStart(5) +
      r.mean.toFixed(1).padStart(7) +
      `${(100 * fraction).toFixed(0)}%`.padStart(10) +
      r.span.toFixed(1).padStart(7) +
      r.runs.toFixed(2).padStart(11) +
      r.offRoute.toFixed(1).padStart(13) +
      (fraction >= WIDE_FRACTION || r.runs >= MULTIPLE_ROUTES ? '   yes' : '   no')
  );
}

const mean = (values) => values.reduce((a, b) => a + b, 0) / values.length;
const quantile = (values, q) => [...values].sort((a, b) => a - b)[Math.min(values.length - 1, Math.floor(q * values.length))];
console.log('\nworld   turns   aside   straight   steps   roads before   after   fork in both   apart   pocket (mean, 95%)');
for (const world of WORLDS) {
  const read = Array.from({ length: SAMPLES }, () => readRoads(newMap(world), preset.factor, ISLANDS[world]));
  const onward = read.filter((r) => r.turns !== null);
  const forked = read.filter((r) => r.halves.every((half) => half.roads > 1));
  const apart = read.flatMap((r) => r.halves).filter((half) => half.roads > 1).map((half) => half.longest / half.least - 1);
  const pockets = read.map((r) => r.pocket);
  console.log(
    String(world).padEnd(7) +
      mean(onward.map((r) => r.turns)).toFixed(1).padStart(6) +
      mean(onward.map((r) => r.aside)).toFixed(1).padStart(8) +
      mean(read.map((r) => r.straight)).toFixed(1).padStart(11) +
      mean(read.map((r) => r.steps)).toFixed(1).padStart(8) +
      mean(read.map((r) => r.halves[0].roads)).toFixed(2).padStart(15) +
      mean(read.map((r) => r.halves[1].roads)).toFixed(2).padStart(8) +
      `${((100 * forked.length) / SAMPLES).toFixed(0)}%`.padStart(15) +
      (apart.length ? `${(100 * mean(apart)).toFixed(0)}%` : '-').padStart(8) +
      `${mean(pockets).toFixed(1)}, ${quantile(pockets, 0.95)}`.padStart(21)
  );
}

console.log(`\nworld   ${DENSITY_PRESETS.map(({ label }) => `${label}: wilds, /100 tiles, near, in 10 steps`.padEnd(46)).join('')}`);
for (const world of WORLDS) {
  const read = DENSITY_PRESETS.map(() => ({ wilds: 0, tiles: 0, near: 0, steps: 0 }));
  for (let s = 0; s < SAMPLES; s++) {
    const map = newMap(world);
    const taken = [[map.start, map.mid], [map.mid, map.goal]].map(([from, to]) => ({ from, to, road: someRoad(map.walkable, from, to, preset.factor, ISLANDS[world]) }));
    if (taken.some(({ road }) => !road)) {
      s--;
      continue;
    }
    const walk = taken.flatMap(({ from, to, road }) => walkAlong(map.walkable, road, from, to));
    const tiles = map.walkable.reduce((n, row, y) => n + (y <= map.start.y ? row.filter(Boolean).length : 0), 0);
    DENSITY_PRESETS.forEach((density, d) => {
      const wilds = scatterWilds(map, density, keepsWayOpen);
      read[d].wilds += wilds.length;
      read[d].tiles += tiles;
      read[d].near += nearWalk(wilds, walk);
      read[d].steps += walk.length;
    });
  }
  const text = read.map((r) => `${(r.wilds / SAMPLES).toFixed(1).padStart(12)}${((100 * r.wilds) / r.tiles).toFixed(2).padStart(9)}${(r.near / SAMPLES).toFixed(2).padStart(8)}${((10 * r.near) / r.steps).toFixed(2).padStart(8)}`.padEnd(46));
  console.log(String(world).padEnd(7) + text.join(''));
}

console.log('\nworld   told by its outline   margin (median, least)   taken for');
const outlines = Object.fromEntries(WORLDS.filter((world) => world < 10).map((world) => [world, Array.from({ length: Math.min(SAMPLES, 40) }, () => outlineOf(newMap(world)))]));
if (Object.keys(outlines).length > 1) {
  for (const [world, answers] of Object.entries(likeness(outlines))) {
    const margins = answers.map(({ margin }) => margin);
    const taken = [...new Set(answers.filter(({ own }) => !own).map((answer) => answer.taken))];
    console.log(world.padEnd(8) + `${((100 * answers.filter(({ own }) => own).length) / answers.length).toFixed(0)}%`.padStart(12) + `${quantile(margins, 0.5).toFixed(2)}, ${Math.min(...margins).toFixed(2)}`.padStart(27) + `   ${taken.join(' ') || '-'}`);
  }
}
