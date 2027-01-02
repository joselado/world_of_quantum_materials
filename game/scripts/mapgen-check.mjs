// Generates every world's map many times over and independently re-verifies
// DESIGN.md/CODEMAP.md's two mapgen invariants (A: outside the passes and the
// guardian's own tile, no single tile cuts `start` from `goal`, so a wild can
// always be walked around; B: `mid` is a true articulation point between
// `start` and `goal`) rather than trusting mapgen.ts's own internal
// retry/verify pass -- a bug inside openGlade, verifyChokepoint or
// unavoidableTiles itself wouldn't be caught by that pass re-checking its own
// work. It also holds what a shape says about its tiles to the finished grid:
// the sea and the domain tints lie on impassable ground only and cover it,
// domains that face each other across a seam differ in invariant, as do the two
// sides of the road at both passes of World 3. Every world has to show the motif
// it is named for (motifFault). It holds the ground to what the scene places by
// it: the guardian's row opens on the three tiles of the gap and nowhere else,
// the rows of a throat are three tiles wide, and a feature's disc lies on
// impassable ground. And wilds placed by the rule of world/wilds.ts leave the
// ground in one piece, however many they are. A world with several roads
// keeps the rules of dev_notes/ROADS_BUILD_TASK.md, by the numbers of its own figure: how many
// roads there are, how deep a pocket is, how far one key held carries, and as many wilds to
// the ground and near the way of a player as ROAD_WORLDS says. The plain corridor that stands in
// for a world whose shape never comes out is checked as a world of its own.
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
// The map of the ten worlds itself is measured too (checkCountry).
//
// The maps are independent, so each size of each world (of each player type, in
// World 10) is one job, and the jobs are shared out to worker threads (half the
// processors, at most eight), the big maps first.

import esbuild from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tempDir } from './lib/harness.mjs';
import { deadEndsOf, islandsOf, readWilds, roadsFault, shareFault } from './lib/roads.mjs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const gameDir = path.resolve(__dirname, '..');

const outFile = isMainThread ? path.join(tempDir('mapgen-check-'), 'mapgen.mjs') : workerData.outFile;
const built = isMainThread && await esbuild.build({
  stdin: {
    contents: [
      "export { generateFallbackWorld, generateWorldMap, isRoomy } from './src/world/mapgen';",
      "export { NATIVE_H, NATIVE_W, REACH, WORLD_POSITIONS, worldsAt } from './src/art/qumatuomiPaint';",
      "export { FINLAND_COAST, FINLAND_ISLANDS } from './src/art/finland';",
      "export { keepsWayOpen } from './src/world/wilds';",
      "export { worldScale, gladeHalf, passZoneRows, PASS_HALF_WIDTH } from './src/world/generators/shared';",
      "export { invariantOfTint, isDomainTint } from './src/world/generators/world3';",
      "export { isSeaTint } from './src/world/generators/world6';",
      "export { mirroredWorld } from './src/world/generators/world10';",
      "export { GOLEM_SIGHT, GOLEM_STEPS, generatePortalLand, stepsFrom } from './src/ultraquantum/portalLand';",
      "export { freeTiles, isBeside, labMap, LAB_WILDS, placeWilds } from './src/ultraquantum/labMap';",
      "export { END_ROWS, atMap, around, edgeOf, endOf, inPool, linkBetween, NODE_OUTSIDE, nodeAngles, openEnd, SIDES, withEnd } from './src/world/worldsEnd';",
      "export { SHORE_END, SHORE_ROWS, SHORE_WORLD, northCoast, southCoast, withShore } from './src/world/shore';",
      "export { CoastLine, GREEN, cut } from './src/scenes/overworld/terrain/coast';",
      "export { DEFAULT_ENCOUNTER_DENSITY, DENSITY_PRESETS, WORLD_SIZE_PRESETS, gridDimsFor } from './src/data/settings';",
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
const { NATIVE_H, NATIVE_W, REACH, WORLD_POSITIONS, worldsAt, FINLAND_COAST, FINLAND_ISLANDS, generateFallbackWorld, generateWorldMap, isRoomy, keepsWayOpen, worldScale, gridDimsFor, gladeHalf, passZoneRows, invariantOfTint, isDomainTint, isSeaTint, mirroredWorld, DEFAULT_ENCOUNTER_DENSITY, DENSITY_PRESETS, WORLD_SIZE_PRESETS, PASS_HALF_WIDTH, GOLEM_SIGHT, GOLEM_STEPS, generatePortalLand, stepsFrom, freeTiles, isBeside, labMap, LAB_WILDS, placeWilds, END_ROWS, atMap, around, edgeOf, endOf, inPool, NODE_OUTSIDE, nodeAngles, linkBetween, SIDES, openEnd, withEnd, SHORE_END, SHORE_ROWS, SHORE_WORLD, northCoast, southCoast, withShore, CoastLine, GREEN, cut } =
  await import(`file://${outFile}`);

// Every size the Lab's Settings station offers (data/settings.ts's
// WORLD_SIZE_PRESETS), not just the default one: the invariants are what make
// a world walkable at all, and a world-size factor multiplies every length a
// generator is written in, so each size is its own geometry to prove.
const SIZES = WORLD_SIZE_PRESETS.flatMap((preset) => [false, true].map((roomy) => {
  const dims = gridDimsFor(preset.factor, roomy);
  return {
    roomy,
    label: preset.label,
    scale: worldScale(preset.factor),
    gridW: dims.w,
    gridH: dims.h,
    start: { x: Math.floor(dims.w / 2), y: dims.h - Math.max(2, Math.round(5 * preset.factor)) },
  };
}));
// Fewer (QM_MAPS) are enough to see a planted fault (check-the-checks.mjs).
const ITERATIONS_PER_WORLD = Number(process.env.QM_MAPS) || 400;
// QM_WORLDS=5,8 looks at these worlds alone, while one is being built.
const ONLY_WORLDS = process.env.QM_WORLDS?.split(',').map(Number);
// The worlds with several roads, each with the rules of its own figure (lib/roads.mjs's
// roadsFault) and the wilds it stands up on Normal, by world size: how many to a hundred
// walkable tiles, and how many a player comes near on ten steps of the way to the goal. The
// owner asked for the density to stay as it is in the worlds of the base grid, and these are the
// readings of the same worlds on it (mapshape-measure.mjs).
const ROAD_WORLDS = {
  1: { rule: { island: { rows: 3, cols: 2.5 }, roads: [2, 1], apart: 2.4, straight: 0.63, steps: 1.65, pocket: 8 }, wilds: { Nano: [1.67, 0.49], Meso: [1.03, 0.32], Macro: [0.35, 0.13] } },
  2: { rule: { island: { rows: 3, cols: 3 }, roads: [2, 2], apart: 4.2, straight: 0.73, steps: 1.65, pocket: 8 }, wilds: { Nano: [1.64, 0.601], Meso: [1.06, 0.412], Macro: [0.36, 0.147] } },
  3: { rule: { island: { rows: 4, cols: 3 }, roads: [3, 3], apart: 3, straight: 0.63, steps: 1.75, pocket: 18 }, wilds: { Nano: [1.6, 0.5], Meso: [1.22, 0.39], Macro: [0.51, 0.18] } },
  4: { rule: { island: { rows: 3, cols: 3 }, roads: [2, 2], apart: 2.6, straight: 0.67, steps: 1.7, pocket: 5 }, wilds: { Nano: [1.59, 0.643], Meso: [0.88, 0.338], Macro: [0.27, 0.114] } },
  5: { rule: { island: { rows: 3, cols: 2.5 }, roads: [2, 2], apart: 3.4, straight: 0.73, steps: 1.5, pocket: 4 }, wilds: { Nano: [1.62, 0.47], Meso: [0.97, 0.298], Macro: [0.33, 0.118] } },
  6: { rule: { island: { rows: 5, cols: 1.8 }, roads: [2, 2], apart: 3, straight: 0.73, steps: 1.5, pocket: 4 }, wilds: { Nano: [1.65, 0.564], Meso: [0.96, 0.339], Macro: [0.34, 0.131] } },
  7: { rule: { island: { rows: 2.4, cols: 2.4 }, roads: [3, 3], apart: 4.5, straight: 0.71, steps: 2.4, pocket: 20 }, wilds: { Nano: [2.0, 0.53], Meso: [1.1, 0.345], Macro: [0.37, 0.155] } },
  8: { rule: { island: { rows: 3, cols: 2.5 }, roads: [2, 2], apart: 3, straight: 0.71, steps: 1.65, pocket: 5 }, wilds: { Nano: [1.68, 0.475], Meso: [1.06, 0.312], Macro: [0.37, 0.124] } },
  9: { rule: { island: { rows: 3, cols: 2.5 }, roads: [2, 2], apart: 3.6, straight: 0.73, steps: 1.65, pocket: 4 }, wilds: { Nano: [1.6, 0.515], Meso: [0.97, 0.324], Macro: [0.34, 0.123] } },
  // The image of another world, with the wilds of that one.
  10: { rule: { island: { rows: 3, cols: 2.4 }, roads: [2, 2], apart: 4.5, straight: 0.83, steps: 2.4, pocket: 20 } },
};
// The first type for each world that World 10 can mirror.
function worldsMirrored() {
  return WORLD10_TYPES.filter((type, i) => WORLD10_TYPES.findIndex((other) => mirroredWorld(other) === mirroredWorld(type)) === i);
}
// How far the next of a pit may lie off the directions of its lattice, in degrees, since both
// stand on whole tiles.
const LATTICE_OFF = 17;
// Where the guardian stands along the way from the entrance to the pass: about in the middle.
const GUARDIAN_AT = [0.43, 0.57];
// How far the mean over all maps of a world may lie from them, to the ground and near the way.
// The mean is known only as well as the maps are many, and one that lies past this by less than
// DENSITY_SURE of its own standard errors may be chance, so it is not a fault.
const DENSITY_OFF = [0.25, 0.4];
const DENSITY_SURE = 2.5;
// The standard error of sum(part) / sum(whole) over the maps.
function errorOf(maps, part, whole) {
  const sum = (k) => maps.reduce((total, m) => total + m[k], 0);
  const ratio = sum(part) / sum(whole);
  const spread = maps.reduce((total, m) => total + (m[part] - ratio * m[whole]) ** 2, 0) / Math.max(1, maps.length - 1);
  return Math.sqrt(spread * maps.length) / sum(whole);
}
// The plain corridor of generateFallbackWorld, as one more world.
const FALLBACK = 'corridor';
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

// The first walkable tile that belongs to no walkable two-by-two block, as
// "x,y", or null. That is what single-file ground looks like whichever way it
// runs, and DESIGN.md §2 allows no ground narrower than two tiles.
function narrowTile(walkable, gridW, gridH) {
  const w = (x, y) => walkable[y]?.[x];
  for (let y = 0; y < gridH; y++) {
    for (let x = 0; x < gridW; x++) {
      if (!walkable[y][x]) continue;
      const inBlock = [-1, 1].some((dx) => [-1, 1].some((dy) => w(x + dx, y) && w(x, y + dy) && w(x + dx, y + dy)));
      if (!inBlock) return key(x, y);
    }
  }
  return null;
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
  for (const [throat, step] of [[goal, 1], [start, -1], [start, 1]]) {
    // The road winds, so it is followed from the throat row by row.
    let at = throat.x;
    for (let y = throat.y; passRows.has(y); y += step) {
      const row = walkable[y];
      const open = row.flatMap((on, x) => (on ? [x] : []));
      if (!open.length) return `the road ends before row ${y}`;
      at = open.reduce((best, x) => (Math.abs(x - at) < Math.abs(best - at) ? x : best));
      let left = at;
      let right = at;
      while (row[left]) left--;
      while (row[right]) right++;
      if (left < 0 || right >= row.length) continue;
      const [a, b] = [left, right].map((x) => invariantOfTint(regionColor[y][x]));
      if (a === b) return `the road of the pass has invariant ${a} on both sides at row ${y}`;
    }
  }
  return null;
}

// What is wrong with the sea of a coast (World 6), or null: a tile one can walk on is beach, and what is not is water wherever it
// joins the right-hand edge without crossing the beach.
function seaFault({ walkable, regionColor, start, goal }, gridW, gridH) {
  for (let y = 0; y < gridH; y++) {
    const shore = walkable[y].lastIndexOf(true);
    for (let x = 0; x < gridW; x++) {
      const sea = isSeaTint(regionColor[y][x]);
      if (walkable[y][x] && sea) return `the walkable tile at ${key(x, y)} has the colour of the sea`;
      if (shore >= 0 && x > shore && !sea) return `the tile at ${key(x, y)}, seaward of the beach, is not sea`;
    }
  }
  const seen = new Set();
  const stack = [];
  for (let y = goal.y; y <= start.y; y++) if (!walkable[y][gridW - 1]) stack.push([gridW - 1, y]);
  while (stack.length) {
    const [x, y] = stack.pop();
    if (seen.has(key(x, y))) continue;
    seen.add(key(x, y));
    if (!isSeaTint(regionColor[y][x])) return `the tile at ${key(x, y)}, open to the sea, is not sea`;
    for (const [nx, ny] of neighbours(x, y, gridW, gridH)) if (ny >= goal.y && ny <= start.y && !walkable[ny][nx]) stack.push([nx, ny]);
  }
  return null;
}

// The same for the image of a coast (World 10): a hole in the beach is water, and what lies outside
// of it is water on both sides or rock on both sides.
function mirroredSeaFault({ walkable, regionColor }) {
  const holes = new Set(islandsOf(walkable).flatMap(({ tiles }) => tiles.map(([x, y]) => key(x, y))));
  const sea = isSeaTint(regionColor[0][0]);
  for (const [y, row] of walkable.entries()) {
    for (const [x, open] of row.entries()) {
      if (isSeaTint(regionColor[y][x]) !== (!open && (sea || holes.has(key(x, y))))) return `the tile at ${key(x, y)} is ${open ? 'ground' : 'blocked'} and has the wrong colour for the image of a coast`;
    }
  }
  return null;
}

// What of the ground does not agree with what OverworldScene places by it, or
// null. The guardian is met on any tile of its row, so the row opens on the
// clearing alone. The boss, the board and the prompt of a pass are placed by a
// throat three tiles wide, on the goal's row and the one before it and on the
// start's row. A feature is drawn whole across its disc.
function landmarkFault({ walkable, start, goal, mid, featureCores }, scale) {
  const opensOn = (y, x, half = PASS_HALF_WIDTH) => walkable[y].every((open, i) => open === Math.abs(i - x) <= half);
  const gap = walkable[mid.y].flatMap((open, x) => (open ? [x] : []));
  if (!opensOn(mid.y, mid.x, gladeHalf(scale))) return `the guardian's row ${mid.y} is open on ${gap.join(' ')}, not on its clearing about ${mid.x}`;
  for (const [y, x] of [[goal.y, goal.x], [goal.y + 1, goal.x], [start.y, start.x]]) {
    if (!opensOn(y, x)) return `the throat of the pass at row ${y} is not the three tiles at ${x}`;
  }
  for (const { x, y, radius } of featureCores) {
    const reach = Math.floor(radius);
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        if (dx * dx + dy * dy <= radius * radius && walkable[y + dy]?.[x + dx] !== false) return `the feature at ${key(x, y)} reaches onto ${key(x + dx, y + dy)}`;
      }
    }
  }
  return null;
}

// The tiles of the holes in the ground: blocked ground that no blocked ground
// joins to the edge of the grid, corners counted as joining.
function holesIn(walkable, gridW, gridH) {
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
  return walkable.flatMap((row, y) => row.flatMap((open, x) => (open || outside[y][x] ? [] : [[x, y]])));
}

// What a world lacks of the motif it is named for, or null. Everything else here
// would pass a bare field as well.
// The least that the smaller of World 1's two states has of the larger one, in each half.
const LEAST_SHARE = 0.6;
function motifFault(world, map, { gridW, gridH, scale }, passRows, playerType) {
  const { walkable, regionColor, featureCores, start, goal, mid } = map;
  const f = scale.factor;
  const band = Array.from({ length: start.y - goal.y + 1 }, (_, k) => goal.y + k);
  const span = (y) => walkable[y].lastIndexOf(true) - walkable[y].indexOf(true) + 1;

  if (world === 1) {
    // Two states, one tint each. On the way to the guardian a wood stands between them on every
    // row they lie on. Past the guardian there is a hedge with a gap in it, where the ground has
    // no tint. In either half there is about as much ground of the one as of the other, since
    // the two states are degenerate.
    let gaps = 0;
    for (const [half, from, to] of [['to the guardian', mid.y, start.y], ['past the guardian', goal.y, mid.y]]) {
      const states = new Map();
      for (const y of band.filter((row) => row >= from && row <= to)) {
        for (const tint of regionColor[y]) if (tint !== null) states.set(tint, (states.get(tint) ?? 0) + 1);
        const untinted = regionColor[y].some(Boolean) && walkable[y].some((open, x) => open && regionColor[y][x] === null);
        if (untinted && from === mid.y) return `the wood has a gap at row ${y}`;
        gaps += untinted;
      }
      if (states.size !== 2) return `the field does not break into two states on the way ${half}`;
      const [less, more] = [...states.values()].sort((a, b) => a - b);
      if (less < LEAST_SHARE * more) return `on the way ${half} one of the two states has ${less} tiles and the other ${more}`;
    }
    if (!gaps) return 'the hedge past the guardian has no gap';
    for (const y of band) {
      for (let x = 0; x < gridW; x++) {
        const tint = regionColor[y][x];
        if (tint === null) continue;
        for (const [nx, ny] of neighbours(x, y, gridW, gridH)) {
          if (regionColor[ny][nx] !== null && regionColor[ny][nx] !== tint) return `the two states touch at ${key(x, y)}`;
        }
      }
    }
  }
  if (world === 10) {
    // The ground is its own mirror image, with the entrance, the guardian and the pass on the
    // line in the middle, and it does not look back at the player.
    if (mid.x !== start.x || goal.x !== start.x) return `the guardian and the pass stand ${mid.x - start.x} and ${goal.x - start.x} tiles off the middle`;
    for (const y of band) {
      const x = walkable[y].findIndex((open, i) => open !== (walkable[y][2 * start.x - i] ?? false));
      if (x >= 0) return `the ground at ${key(x, y)} has no mirror image`;
    }
    const holes = islandsOf(walkable);
    if (holes.length < 3) return `there are ${holes.length} things to walk around`;
    // Two hollows side by side, apart or grown together, with one on the middle line below them are a
    // face, whatever else is around. Two pits or two thickets with one below them are a lattice, and the
    // canyon is a net of windows, where only a lone pair is two eyes.
    if (![2, 5].includes(mirroredWorld(playerType))) {
      const net = mirroredWorld(playerType) === 7;
      const seen = holes.map(({ tiles }) => {
        const rows = tiles.map(([, y]) => y);
        const [top, foot] = [Math.min(...rows), Math.max(...rows)];
        const lanes = {};
        for (const [x] of tiles) lanes[x] = (lanes[x] ?? 0) + 1;
        const across = lanes[start.x] ?? 0;
        return { at: tiles[0], side: Math.sign(tiles[0][0] - start.x), across, apart: (2 * (start.x - Math.max(...tiles.map(([x]) => x)))) / Object.keys(lanes).length, top, foot, waist: across / Math.max(...Object.values(lanes)), middle: (top + foot) / 2, tall: foot - top + 1, large: tiles.length >= 8 * f * f, front: top > mid.y };
      });
      for (const eye of seen.filter(({ large, across, side, waist, apart }) => large && (across ? !net && waist <= 0.6 : side < 0 && apart <= 4))) {
        if (!eye.across && seen.some((other) => other !== eye && other.large && !other.across && other.side < 0 && Math.abs(other.middle - eye.middle) < (net ? Infinity : 2 * f))) continue;
        const under = (hole) => hole.front === eye.front && hole.top - eye.foot <= eye.tall && hole.middle - eye.middle > Math.max(2 * f, eye.tall / 4);
        const mouth = seen.find((hole) => hole.across && under(hole));
        if (mouth) return `there is a face about ${key(...mouth.at)}`;
        if (eye.across && seen.some((hole) => hole.side < 0 && !hole.across && under(hole))) return `there is a skull about ${key(...eye.at)}`;
      }
    }
  }
  if (world === 2) {
    // The unit cell: two palms to eight tiles across, one row to three along.
    const rows = new Set(featureCores.map((core) => core.y % 3));
    const columns = [...new Set(featureCores.map((core) => core.x % 8))];
    if (rows.size !== 1) return `the palms stand on ${rows.size} row phases`;
    if (columns.length !== 2 || ![3, 5].includes(Math.abs(columns[0] - columns[1]))) return `the palms stand on the phases ${columns.join(' ')} of the cell`;
    // A site with open ground on every side of it is one the lattice left out.
    for (const y of band) {
      for (let x = 2; rows.has(y % 3) && x < gridW - 2; x++) {
        if (!columns.includes(x % 8) || (Math.abs(x - start.x) <= 3 && Math.abs(y - start.y) <= 3)) continue;
        if (Math.hypot(x - mid.x, y - mid.y) <= gladeHalf(scale) + 1.4) continue;
        const around = [-2, -1, 0, 1, 2];
        if (around.every((dy) => around.every((dx) => walkable[y + dy]?.[x + dx]))) return `the lattice has no palm at ${key(x, y)}`;
      }
    }
  }
  if (world === 2) {
    // The thickets are all one rhombus, or two of them grown together, and stand whole cells of the
    // lattice apart.
    const thickets = islandsOf(walkable).filter(({ tiles }) => tiles.length > 1);
    const size = Math.min(...thickets.map(({ tiles }) => tiles.length));
    const alone = thickets.filter(({ tiles }) => tiles.length < 1.5 * size);
    const odd = alone.find(({ tiles }) => tiles.length !== size);
    if (odd) return `the thickets are of ${size} and of ${odd.tiles.length} tiles`;
    const sites = alone.map(({ tiles }) => [0, 1].map((k) => Math.min(...tiles.map((t) => t[k]))));
    const off = sites.find(([x, y]) => (x - sites[0][0]) % 8 || (y - sites[0][1]) % 3);
    if (off) return `a thicket at ${key(...off)} stands off the lattice of the others`;
  }
  if (world === 3 && !map.domains) return 'no domains';
  if (world === 4) {
    // A flood on each side of the guardian, in two pieces where a dam runs across it, and one
    // of them greater than the other.
    const wet = [0, 0];
    for (const { tiles } of islandsOf(walkable)) wet[tiles[0][1] < mid.y ? 1 : 0] += tiles.length;
    if (!wet[0] || !wet[1]) return `no flood on one side of the guardian: ${wet.join(' and ')} tiles`;
    if (Math.max(...wet) < 1.2 * Math.min(...wet)) return `the two floods are of one size: ${wet.join(' and ')} tiles`;
  }
  if (world === 5) {
    // One lattice of vortices, all of one size: none nearer to its next than the rest are, and
    // the directions from one to the next sixty degrees apart.
    if (featureCores.length < 2) return `${featureCores.length} vortices`;
    if (new Set(featureCores.map((core) => core.radius)).size > 1) return 'the vortices differ in size';
    const pairs = featureCores.flatMap((a, i) => featureCores.slice(i + 1).map((b) => ({ d: Math.hypot(a.x - b.x, a.y - b.y), turn: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI })));
    const spacing = Math.min(...pairs.map(({ d }) => d));
    if (spacing < 2 * featureCores[0].radius + 2) return `two vortices stand ${spacing.toFixed(1)} tiles apart`;
    const near = pairs.filter(({ d }) => d < 1.35 * spacing);
    // Their mean direction, up to sixty degrees.
    const [s6, c6] = [Math.sin, Math.cos].map((part) => near.reduce((sum, { turn }) => sum + part((turn * Math.PI) / 30), 0));
    const along = (Math.atan2(s6, c6) * 30) / Math.PI;
    const off = near.map(({ turn }) => Math.abs(((((turn - along) % 60) + 90) % 60) - 30));
    if (Math.max(...off) > LATTICE_OFF) return `the vortices stand on no triangular lattice, one of them ${Math.max(...off).toFixed(0)} degrees off`;
  }
  if (world === 6) {
    if (!regionColor.some((row) => row.some(isSeaTint))) return 'no sea';
    const pools = holesIn(walkable, gridW, gridH);
    if (!pools.length) return 'no lagoon';
    const longest = Math.max(...islandsOf(walkable).map(({ rows: tall }) => tall));
    if (longest < 7 * f) return `the longest lagoon is ${longest} rows long`;
    const dry = pools.find(([x, y]) => !isSeaTint(regionColor[y][x]));
    if (dry) return `the hole in the beach at ${key(...dry)} is not sea`;
    const wet = band.find((y) => isSeaTint(regionColor[y][walkable[y].indexOf(true) - 1] ?? null));
    if (wet !== undefined) return `there is sea landward of the beach on row ${wet}`;
    // The rock is the straight side, but for the slant of the whole coast. On the smallest map
    // a bay of the sea can be a tile or two.
    const rows = band.filter((y) => y > goal.y + 9 * f && y < start.y - 6 * f && Math.abs(y - mid.y) > 6 * f);
    const mean = (all) => all.reduce((sum, v) => sum + v, 0) / all.length;
    const winding = (edge) => {
      const [y0, x0] = [mean(rows), mean(rows.map(edge))];
      const slant = mean(rows.map((y) => (y - y0) * (edge(y) - x0))) / mean(rows.map((y) => (y - y0) ** 2));
      return Math.sqrt(mean(rows.map((y) => (edge(y) - x0 - slant * (y - y0)) ** 2)));
    };
    const [rock, water] = [winding((y) => walkable[y].indexOf(true)), winding((y) => walkable[y].lastIndexOf(true))];
    if (f >= 1 && rock > Math.max(1, 1.6 * water)) return `the rock winds more than the water, by ${rock.toFixed(1)} tiles against ${water.toFixed(1)}`;
  }
  if (world === 7) {
    // A network and not one road: rows of it cross several lanes.
    const lanes = (y) => walkable[y].filter((open, x) => open && !walkable[y][x - 1]).length;
    const several = band.filter((y) => lanes(y) > 1).length;
    if (several < band.length / 8) return `only ${several} rows of ${band.length} cross more than one lane`;
  }
  if (world === 8) {
    const lakes = holesIn(walkable, gridW, gridH).length && featureCores.map((core) => core.radius);
    if (!lakes) return 'no lake in the shelf';
    if (lakes.length > 3 && Math.max(...lakes) < 1.4 * Math.min(...lakes)) return `the ${lakes.length} lakes are all of one size`;
    const quarter = (start.y - goal.y) / 4;
    const mean = (rows) => rows.reduce((sum, y) => sum + span(y), 0) / rows.length;
    const open = band.filter((y) => !passRows.has(y) && y !== mid.y);
    const [deep, entrance] = [mean(open.filter((y) => y <= goal.y + quarter)), mean(open.filter((y) => y >= start.y - quarter))];
    if (!(deep < entrance)) return `the shelf does not narrow: ${entrance.toFixed(1)} tiles at the entrance and ${deep.toFixed(1)} at the goal`;
  }
  if (world === 9) {
    if (!holesIn(walkable, gridW, gridH).length) return 'no vacancy in the plain';
    // The way each long stream leans, by its moments.
    const lean = islandsOf(walkable).flatMap(({ tiles }) => {
      const [x0, y0] = [0, 1].map((k) => tiles.reduce((sum, t) => sum + t[k], 0) / tiles.length);
      const [xx, yy, xy] = [[0, 0], [1, 1], [0, 1]].map(([a, b]) => tiles.reduce((sum, t) => sum + (t[a] - [x0, y0][a]) * (t[b] - [x0, y0][b]), 0));
      return tiles.length >= 12 * f && Math.hypot(xx - yy, 2 * xy) > 0.6 * (xx + yy) ? [Math.sign(xy)] : [];
    });
    if (new Set(lean).size > 1) return `the streams of lava do not all lean one way: ${lean.join(' ')}`;
    // And so does the ground on both sides of the guardian.
    const slanted = [[goal.y + 3, mid.y - 2], [mid.y + 2, start.y - 3]].reduce((sum, [top, bottom]) => {
      const tiles = [];
      for (let y = top; y <= bottom; y++) walkable[y].forEach((open, x) => open && tiles.push([x, y]));
      const [x0, y0] = [0, 1].map((k) => tiles.reduce((all, t) => all + t[k], 0) / tiles.length);
      const [xx, yy, xy] = [[0, 0], [1, 1], [0, 1]].map(([a, b]) => tiles.reduce((all, t) => all + (t[a] - [x0, y0][a]) * (t[b] - [x0, y0][b]), 0));
      return sum + xy / Math.sqrt(xx * yy);
    }, 0);
    if (f >= 1 && lean.length && slanted * lean[0] < -0.2) return 'the plain leans against its streams';
  }
  return null;
}

// Whether wilds could shut the player in or out, or null. One is offered to
// every row a wild may be rolled on, the densest a map can get, and some are
// taken away and put back elsewhere, as play does; each stands only where
// keepsWayOpen allows it. Then what the start can reach has to be everything it
// could reach before but the wilds themselves.
function wildsFault({ walkable, rows, tokens, start, goal, mid }, gridW, gridH) {
  const wilds = new Set();
  const landmarks = new Set([start, goal, mid].map(({ x, y }) => key(x, y)));
  const offer = ({ y, left, right }) => {
    const x = left + Math.floor(Math.random() * (right - left + 1));
    if (tokens[y][x] || landmarks.has(key(x, y)) || wilds.has(key(x, y))) return;
    if (keepsWayOpen(walkable, (a, b) => wilds.has(key(a, b)), { x, y })) wilds.add(key(x, y));
  };
  rows.forEach(offer);
  // A place that a wild has left can lie shut in by the others, in the corner of a bay.
  const leftBehind = [...wilds].filter(() => Math.random() < 0.3);
  for (const wild of leftBehind) wilds.delete(wild);
  rows.forEach((row) => Math.random() < 0.5 && offer(row));

  const from = (blocked) => {
    const seen = new Set([key(start.x, start.y)]);
    const stack = [[start.x, start.y]];
    while (stack.length) {
      for (const [x, y] of neighbours(...stack.pop(), gridW, gridH)) {
        if (!walkable[y][x] || seen.has(key(x, y)) || blocked.has(key(x, y))) continue;
        seen.add(key(x, y));
        stack.push([x, y]);
      }
    }
    return seen;
  };
  const left = from(wilds);
  if (!left.has(key(goal.x, goal.y))) return `wilds at ${[...wilds].join(' ')} shut the way to the goal`;
  const lost = [...from(new Set())].find((tile) => !left.has(tile) && !wilds.has(tile) && !leftBehind.includes(tile));
  return lost ? `wilds at ${[...wilds].join(' ')} shut off the ground at ${lost}` : null;
}

// The first walkable tile north of `goalY` or south of `startY`, as "x,y",
// or null when the ground keeps to the band between the two passes.
function outOfBandTile(walkable, gridW, gridH, goalY, start) {
  for (let y = 0; y < gridH; y++) {
    if (y >= goalY && y <= start.y) continue;
    for (let x = 0; x < gridW; x++) {
      if (!walkable[y][x]) continue;
      // Behind the start row the entry throat itself runs on to the grid's
      // edge, which roadBackFault holds to the throat's width.
      if (y > start.y) continue;
      return key(x, y);
    }
  }
  return null;
}

// Every world a player walks into is joined to the one before it: the road
// runs on behind the start, as wide as the throat, to the grid's near edge
// (WORLDS.md, "The worlds are joined"). It may wind, by a tile from one row to
// the next and never off the start's own column, and there is no other ground
// on those rows. World 1 is entered from the Lab, which is no place, and has
// nothing behind it.
function roadBackFault(walkable, gridH, world, start) {
  if (gridH - 1 <= start.y) return 'no row lies behind the start';
  let before = start.x - PASS_HALF_WIDTH;
  for (let y = start.y + 1; y < gridH; y++) {
    const left = walkable[y].indexOf(true);
    if (world === 1) {
      if (left >= 0) return `World 1 has ground behind its start at ${key(left, y)}`;
      continue;
    }
    const width = walkable[y].filter(Boolean).length;
    if (width !== 2 * PASS_HALF_WIDTH + 1 || walkable[y].lastIndexOf(true) - left + 1 !== width) return `the road back is not one road as wide as the throat on row ${y}`;
    if (!walkable[y][start.x] || Math.abs(left - before) > 1) return `the road back leaves its way on row ${y}`;
    before = left;
  }
  return null;
}

let failures = 0;
let totalLands = 0;
let totalEnds = 0;
let totalShores = 0;
// How far a tile that is walked on lies from the water at least.
const DRY = 0.9;
let totalMaps = 0;

// The largest maps take the most time by far, so there are fewer of them. In World 10 a third is
// laid for each world that is mirrored, all with the first type that mirrors it, and one map with
// each of the others.
function mapsOf({ label }, world, playerType) {
  const maps = ITERATIONS_PER_WORLD / (label === 'Macro' ? 4 : 1);
  if (world !== 10) return Math.ceil(maps);
  return worldsMirrored().includes(playerType) ? Math.ceil(maps / 3) : 1;
}

function checkWorld(size, world, playerType) {
  const { gridW: GRID_W, gridH: GRID_H, start: START } = size;
  const stood = { wilds: 0, tiles: 0, near: 0, steps: 0 };
  const each = [];
  for (let i = 0; i < mapsOf(size, world, playerType); i++) {
    // The corridor stands in for a world past the first, so it has a road back.
    const map = world === FALLBACK ? generateFallbackWorld(GRID_W, GRID_H, START, 2, size.scale) : generateWorldMap(GRID_W, GRID_H, START, world, size.scale, playerType);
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

    // The corridor stands in for a whole world, so most of its road is wide. The
    // rows of the clearing and of the two passes have widths of their own.
    if (world === FALLBACK) {
      const widths = map.walkable.map((row) => row.filter(Boolean).length).filter((n) => n > 0).sort((a, b) => a - b);
      const middle = widths[widths.length >> 1];
      if (middle < size.scale.tiles(4)) fail(`half of the corridor is ${middle} tiles wide or less`);
    }

    // Not a spec'd invariant, just a quality-of-life sanity check: the
    // guardian shouldn't be standing right on top of (or immediately
    // beside) the goal tile the boss/door occupies. Manhattan distance
    // alone would pass e.g. mid=(x,1)/goal=(x+2,1) -- same row, so
    // openGlade's headlands make goal itself sit inside the
    // clearing -- so also fail outright on a shared row/column with
    // start or goal.
    const midToGoal = Math.abs(map.mid.x - map.goal.x) + Math.abs(map.mid.y - map.goal.y);
    if (midToGoal < 2 || map.mid.y === map.goal.y || map.mid.y === map.start.y) {
      fail(`mid too close to goal/start (dist ${midToGoal}, mid.y=${map.mid.y}, goal.y=${map.goal.y}, start.y=${map.start.y})`);
    }

    // The guardian's clearing on its row is the only way across.
    const half = gladeHalf(size.scale);
    const blocked = new Set();
    for (let x = map.mid.x - half; x <= map.mid.x + half; x++) blocked.add(key(x, map.mid.y));
    const stillReachable = reachable(map.walkable, GRID_W, GRID_H, map.start, map.goal, blocked);
    if (stillReachable) {
      fail('goal still reachable with the clearing of the guardian closed -- not a real chokepoint');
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

    const landmark = landmarkFault(map, size.scale);
    if (landmark) fail(landmark);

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
    if (map.domains) {
      const fault = domainFault(map, GRID_W, GRID_H) ?? throatFault(map, passRows);
      if (fault) fail(fault);
    }
    const coast = map.regionColor.some((row) => row.some(isSeaTint));
    if (coast) {
      const fault = world === 10 ? mirroredSeaFault(map) : seaFault(map, GRID_W, GRID_H);
      if (fault) fail(fault);
    }
    const motif = motifFault(world, map, size, passRows, playerType);
    if (motif) fail(motif);
    const along = (map.start.y - map.mid.y) / (map.start.y - map.goal.y);
    if (along < GUARDIAN_AT[0] || along > GUARDIAN_AT[1]) fail(`the guardian stands at ${along.toFixed(2)} of the way`);
    const [dead] = deadEndsOf(map, size.scale.factor);
    if (dead) fail(`a road ends after ${dead.depth} tiles, ${dead.mouth} wide, about ${key(dead.tiles[0] % GRID_W, Math.floor(dead.tiles[0] / GRID_W))}`);
    if (ROAD_WORLDS[world]) {
      const f = size.scale.factor;
      const { rule } = ROAD_WORLDS[world];
      const fault = roadsFault(map, f, rule) ?? shareFault(map, f);
      if (fault) fail(fault);
      const read = readWilds(map, f, DENSITY_PRESETS.find((p) => p.value === DEFAULT_ENCOUNTER_DENSITY), keepsWayOpen, rule.island);
      for (const k of Object.keys(stood)) stood[k] += read[k];
      each.push(read);
    }
    const wilds = wildsFault(map, GRID_W, GRID_H);
    if (wilds) fail(wilds);

    const narrow = narrowTile(map.walkable, GRID_W, GRID_H);
    if (narrow) fail(`the ground is a single tile wide at ${narrow}`);
  }
  const asked = ROAD_WORLDS[world === 10 ? mirroredWorld(playerType) : world]?.wilds[size.label];
  if (!asked || (world === 10 && !worldsMirrored().includes(playerType))) return;
  if (process.env.QM_READ) console.error(`read ${size.label} world ${world} (${playerType ?? 'n/a'})`, [(100 * stood.wilds) / stood.tiles, (10 * stood.near) / stood.steps].map((v, i) => `${v.toFixed(3)} (${(100 * (v / asked[i] - 1)).toFixed(0)}% ± ${((100 * [100 * errorOf(each, 'wilds', 'tiles'), 10 * errorOf(each, 'near', 'steps')][i]) / asked[i]).toFixed(0)}%)`).join(' '));
  const read = [(100 * stood.wilds) / stood.tiles, (10 * stood.near) / stood.steps];
  ['wilds to a hundred tiles', 'wilds near the way in ten steps'].forEach((what, i) => {
    const error = [100 * errorOf(each, 'wilds', 'tiles'), 10 * errorOf(each, 'near', 'steps')][i];
    if (Math.abs(read[i] - asked[i]) <= DENSITY_OFF[i] * asked[i] + DENSITY_SURE * error) return;
    failures++;
    console.error(`FAIL ${size.label} world ${world}: ${read[i].toFixed(2)} ${what}, and it was ${asked[i]}`);
  });
}

if (!isMainThread) {
  // generateWorldMap answers with a plain corridor when a world's own shape
  // never comes out valid. That map passes every check here, and the world is
  // gone, so the message it prints counts as a failure. The messages travel
  // with the counts: what a worker prints itself is lost if it ends too soon.
  let messages = [];
  console.error = (...args) => {
    if (String(args[0]).startsWith('mapgen:')) failures++;
    messages.push(args.join(' '));
  };
  parentPort.on('message', ({ s, world, type }) => {
    failures = totalMaps = 0;
    messages = [];
    checkWorld(SIZES[s], world, type);
    parentPort.postMessage({ failures, totalMaps, messages });
  });
} else {
  const jobs = SIZES.flatMap((size, s) =>
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, FALLBACK]
      .filter((world) => !ONLY_WORLDS || ONLY_WORLDS.includes(world))
      .flatMap((world) => (world === 10 ? WORLD10_TYPES : [undefined]).map((type) => ({ s, world, type, area: size.gridW * size.gridH })))
      .filter(({ world, type }) => world === FALLBACK || isRoomy(world, type) === size.roomy)
  );
  jobs.sort((a, b) => b.area - a.area);
  const expected = jobs.reduce((sum, { s, world, type }) => sum + mapsOf(SIZES[s], world, type), 0);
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
          for (const message of part.messages) console.error(message);
          failures += part.failures;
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
  checkPortalLands();
  checkLastLab();
  checkWorldsEnd();
  checkShore();
  checkCountry();
  report();
}

// The land behind a portal of the Ultraquantum edition: closed all around, the golem
// out of sight of the entrance and never next to it, and everything that lies in it
// reached on foot with the golem standing in its place.
function checkPortalLands() {
  for (let world = 1; world <= 10; world++) {
    for (let i = 0; i < ITERATIONS_PER_WORLD; i++) {
      const land = generatePortalLand(world);
      const { walkable, start, golem } = land;
      const fault = (what) => {
        failures++;
        console.error(`FAIL the land behind the portal of world ${world}: ${what}`);
      };
      const [h, w] = [walkable.length, walkable[0].length];
      if (walkable.some((row, y) => row.some((open, x) => open && (x === 0 || y === 0 || x === w - 1 || y === h - 1)))) fault('it is open at its edge');
      const steps = stepsFrom(walkable, start, golem);
      const reach = ({ x, y }) => steps[y][x] >= 0;
      const beside = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => steps[golem.y + dy]?.[golem.x + dx] ?? -1).filter((n) => n >= 0);
      if (!beside.length) fault('the golem cannot be reached');
      else if (Math.min(...beside) < GOLEM_STEPS - 1) fault(`the golem is ${Math.min(...beside)} steps from the entrance`);
      if (Math.hypot(golem.x - start.x, golem.y - start.y) <= GOLEM_SIGHT) fault('the golem is seen from the entrance');
      const tokens = land.tokens.flatMap((row, y) => row.flatMap((token, x) => (token ? [{ x, y }] : [])));
      for (const [what, tiles] of Object.entries({ portal: [land.portal], crystal: land.wilds, pickup: tokens, ring: land.rings })) if (!tiles.every(reach)) fault(`a ${what} cannot be reached`);
    }
    totalLands += ITERATIONS_PER_WORLD;
  }
}

// The land of the last Lab, whose map is always the same: closed all around, the same on
// both sides of its axis, and a fork, whose eleven corridors run side by side from one hall,
// with the ring at the end of the middle one. With all of the ten standing and the crystals
// wherever they fall, each of the ten and the ring are reached on foot.
function checkLastLab() {
  const map = labMap();
  const { walkable, start, gate, guardians } = map;
  const fault = (what) => {
    failures++;
    console.error(`FAIL the land of the last Lab: ${what}`);
  };
  const [h, w] = [walkable.length, walkable[0].length];
  if (walkable.some((row, y) => row.some((open, x) => open && (x === 0 || y === 0 || x === w - 1 || y === h - 1)))) fault('it is open at its edge');
  const ten = Object.entries(guardians);
  if (ten.length !== 10) fault(`${ten.length} guardians stand in it`);
  for (const [world, g] of ten) if (!walkable[g.y][g.x]) fault(`the guardian of world ${world} does not stand on the floor`);
  const axis = start.x;
  if (gate.x !== axis) fault('the ring does not stand on the axis');
  for (let y = gate.y; y <= start.y; y++) if (!walkable[y][axis]) fault(`the middle corridor is not straight at row ${y}`);
  if (walkable.some((row) => row.some((open, x) => open !== !!row[2 * axis - x]))) fault('its two sides are not alike');
  // From left to right: Worlds 1 to 5, the ring, and Worlds 6 to 10.
  const order = [...ten].sort(([, a], [, b]) => a.x - b.x);
  if (order.map(([world]) => world).join() !== '1,2,3,4,5,6,7,8,9,10' || order[4][1].x >= axis || order[5][1].x <= axis) fault('the ten do not stand in the order of their worlds');
  for (const half of [order.slice(0, 5), order.slice(5)]) {
    const steps = half.slice(1).map(([, g], i) => g.x - half[i][1].x);
    if (steps.some((n) => n !== steps[0])) fault('the corridors are not at equal distances');
  }
  // A corridor goes straight south from the one who stands in it, closed on both sides, until
  // it opens to the hall.
  const mouth = ([, { x, y }]) => {
    const wide = (row) => walkable[row]?.[x] && walkable[row][x - 2] !== true && walkable[row][x + 2] !== true;
    let row = y;
    while (wide(row)) row++;
    return walkable[row]?.[x] ? row : -1;
  };
  const mouths = ten.map(mouth);
  if (new Set(mouths).size !== 1 || new Set(ten.map(([, g]) => g.y)).size !== 1 || mouths[0] - ten[0][1].y < 6) fault('the corridors are not parallel and of one length');
  else for (let x = order[0][1].x; x <= order[9][1].x; x++) if (!walkable[mouths[0]][x]) fault(`the hall is not open at lane ${x}`);
  for (let i = 0; i < ITERATIONS_PER_WORLD; i++) {
    const spots = freeTiles(map).map((spot) => ({ spot, at: Math.random() })).sort((a, b) => a.at - b.at).map(({ spot }) => spot);
    const wilds = placeWilds(map, spots);
    if (wilds.length !== LAB_WILDS) fault(`${wilds.length} crystals found a place`);
    const free = walkable.map((row) => [...row]);
    for (const { x, y } of [...Object.values(guardians), ...wilds]) free[y][x] = false;
    const steps = stepsFrom(free, start, { x: -1, y: -1 });
    if (steps[gate.y][gate.x] < 0) fault('the ring cannot be reached');
    const met = new Set(steps.flatMap((row, y) => row.flatMap((n, x) => (n < 0 ? [] : ten.filter(([, g]) => isBeside(g, { x, y })).map(([world]) => world)))));
    for (const [world] of ten) if (!met.has(world)) fault(`the guardian of world ${world} cannot be reached`);
  }
}

// The open place at the end of World 10 (world/worldsEnd.ts), at every size: shut it leaves
// the generated world as it is with no way past the pass. Open it is reached through the pass,
// all of it, with two ways round the map, each two tiles wide at least, and the land ends
// behind it on every side, in the sea. With the road it leads on to the second row, three tiles wide, and the first one stays shut.
function checkWorldsEnd() {
  for (const { label, scale, gridW, gridH, start, roomy } of SIZES) {
    for (const type of worldsMirrored().filter((type) => isRoomy(10, type) === roomy)) {
      const made = generateWorldMap(gridW, gridH, start, 10, scale, type);
      const { walkable, goal } = withEnd(made);
      const fault = (what) => {
        failures++;
        console.error(`FAIL the end of World 10 (${label}, ${type}): ${what}`);
      };
      const text = (rows) => rows.map((row) => row.map(Number).join('')).join('\n');
      const end = endOf(gridW, goal);
      if (walkable.length !== gridH + END_ROWS || text(walkable.slice(END_ROWS)) !== text(made.walkable)) fault('the world itself is another one');
      if (openEnd(walkable, goal, 'shut') !== walkable || walkable.slice(0, goal.y).flat().some(Boolean)) fault('there is a way past the pass while it is shut');
      for (const state of ['open', 'road']) {
        const land = openEnd(walkable, goal, state);
        if (openEnd(land, goal, state) !== land || text(openEnd(land, goal, 'shut')) !== text(walkable)) fault(`${state}: it does not open and shut as one`);
        if (text(land.slice(goal.y)) !== text(walkable.slice(goal.y))) fault(`${state}: the world itself is another one`);
        const place = land.map((row, y) => row.map((open) => open && y <= goal.y));
        const steps = stepsFrom(place, goal, { x: -1, y: -1 });
        const tiles = place.flatMap((row, y) => row.flatMap((open, x) => (open ? [{ x, y }] : [])));
        if (tiles.some(({ x, y }) => steps[y][x] < 0)) fault(`${state}: a part of it cannot be reached`);
        if (tiles.some(({ x }) => x === 0 || x === gridW - 1)) fault(`${state}: it runs into the side of the world`);
        if (tiles.some(({ x, y }) => inPool(end, x, y))) fault(`${state}: the map is walked on`);
        // The nodes round the place stand beside all ground, each with room of its own.
        const taken = (x, y) => !!land[y]?.[x] || inPool(end, x, y);
        const angles = nodeAngles(end, taken);
        for (const side of SIDES) side.slice(1).forEach((world, i) => {
          if (linkBetween(end, angles[side[i]], angles[world], taken).some(([x, y]) => taken(Math.round(x), Math.round(y)))) fault(`${state}: the link from World ${side[i]} to World ${world} lies on the ground that is walked on`);
        });
        const nodes = Object.entries(angles).map(([world, angle]) => ({ world, at: around(end, angle, NODE_OUTSIDE) }));
        for (const { world, at: [x, y] } of nodes) {
          if (land[Math.round(y)]?.[Math.round(x)]) fault(`${state}: the node of World ${world} stands on the ground that is walked on`);
          if (nodes.some((other) => other.world !== world && Math.hypot(other.at[0] - x, other.at[1] - y) < 2)) fault(`${state}: the node of World ${world} touches another one`);
        }
        const beside = tiles.filter(({ x, y }) => atMap(end, x, y));
        for (const side of [-1, 1]) if (!beside.some(({ x }) => Math.sign(x - end.x) === side) || !beside.some(({ y }) => Math.sign(y - end.y) === side)) fault(`${state}: the map is not reached from every side`);
        const narrow = narrowTile(place.slice(0, goal.y), gridW, goal.y);
        if (narrow) fault(`${state}: the ground is one tile wide at ${narrow}`);
        const north = { x: end.x, y: end.y - end.half.y };
        const cuts = cutTiles(place, gridW, place.length, { x: goal.x, y: goal.y - 1 }, north);
        if ([...cuts].length) fault(`${state}: there is one way round the map only`);
        const past = tiles.filter(({ y }) => y <= edgeOf(end));
        if (state === 'open' && past.length) fault('open: the land does not end behind it');
        // The place lies on dry land. Right behind it is the open sea, and the path alone goes there.
        const coast = new CoastLine(northCoast(end), land);
        const hole = holeAtCoast(coast, gridW);
        if (hole) fault(`${state}: the ground has a hole at ${hole}`);
        const shore = Math.max(...Array.from({ length: coast.to - coast.from }, (_, i) => coast.from + i).filter((y) => coast.at(end.x, y) < 0));
        if (tiles.some(({ x, y }) => y > shore + 2 && coast.at(x, y) < DRY)) fault(`${state}: a part of it lies in the sea`);
        if (!Number.isFinite(shore) || end.y - end.half.y - shore > 7) fault(`${state}: the sea is not right behind it`);
        if (tiles.some(({ x, y }) => y <= shore + 2 && Math.abs(x - end.x) > 1)) fault(`${state}: more than the path goes out into the sea`);
        if (state === 'road' && (past.some(({ y }) => y < 1) || [1, 2, 3].some((y) => tiles.filter((t) => t.y === y).length !== 3))) fault('road: it does not lead to the end of the land');
      }
      totalEnds++;
    }
  }
}

// The land and the water are cut from the same pieces (landRows.ts's shore), and nothing is left
// between them. Gives the first piece where something is.
function holeAtCoast(coast, gridW) {
  const area = (part) => Math.abs(part.reduce((sum, { x, y }, i) => sum + x * part[(i + 1) % part.length].y - y * part[(i + 1) % part.length].x, 0)) / 2;
  for (let y = coast.from; y < coast.to; y += 0.5) {
    for (let x = -5; x < gridW + 5; x += 0.5) {
      const piece = [[0, 0], [0.5, 0], [0.5, 0.5], [0, 0.5]].map(([dx, dy]) => ({ x: x + dx, y: y + dy, z: coast.at(x + dx, y + dy) }));
      if (area(cut(piece, 0, 1)) + area(cut(piece, 0, -1)) < 0.249) return `${x},${y}`;
    }
  }
  return null;
}

// The round place on the shore where World 1 begins (world/shore.ts), at every size: the rest of
// the world is as it was made, one wakes up in the middle of the place, and from there the whole
// of it and the world are reached. It is wide all over, and the coast leaves every tile of it
// dry, with the sea to the left, to the right and behind, and land only north of that.
function checkShore() {
  for (const { label, scale, gridW, gridH, start, roomy } of SIZES) {
    if (roomy !== isRoomy(SHORE_WORLD)) continue;
    for (let i = 0; i < Math.ceil(ITERATIONS_PER_WORLD / 10); i++) {
      const made = generateWorldMap(gridW, gridH, start, SHORE_WORLD, scale);
      const before = made.walkable.map((row) => [...row]);
      const map = withShore(made);
      const fault = (what) => {
        failures++;
        console.error(`FAIL the shore of World 1 (${label}): ${what}`);
      };
      const { walkable, start: wakes, goal } = map;
      const text = (rows) => rows.map((row) => row.map(Number).join('')).join('\n');
      if (text(walkable.slice(0, start.y + 1)) !== text(before.slice(0, start.y + 1)) || goal !== made.goal || walkable.length !== gridH + SHORE_ROWS) fault('the world itself is another one');
      const steps = stepsFrom(walkable, wakes, { x: -1, y: -1 });
      if (steps[goal.y][goal.x] < 0) fault('the way out of it is shut');
      const tiles = walkable.flatMap((row, y) => row.flatMap((open, x) => (open && y > start.y ? [{ x, y }] : [])));
      if (tiles.some(({ x, y }) => steps[y][x] < 0)) fault('a part of it cannot be reached');
      if (tiles.length < 60) fault(`it has ${tiles.length} tiles only`);
      const narrow = narrowTile(walkable.map((row, y) => (y < start.y ? row.map(() => false) : row)), gridW, walkable.length);
      if (narrow) fault(`the ground is one tile wide at ${narrow}`);
      const last = Math.max(...tiles.map(({ y }) => y));
      if (last !== wakes.y + SHORE_END || tiles.filter(({ y }) => y === last).length < 3) fault('it does not end in the row of the way back');
      const coast = new CoastLine(southCoast(wakes), walkable);
      const wet = walkable.flatMap((row, y) => row.flatMap((open, x) => (open && coast.at(x, y) < DRY ? [`${x},${y}`] : [])));
      if (wet.length) fault(`${wet.length} tiles lie in the sea, the first at ${wet[0]}`);
      const seas = { left: [-10, 0], right: [10, 0], behind: [0, 7] };
      for (const [side, [dx, dy]] of Object.entries(seas)) if (coast.at(wakes.x + dx, wakes.y + dy) > 0) fault(`there is no sea ${side}`);
      if (Array.from({ length: gridW + 40 }, (_, x) => coast.at(x - 20, coast.from - 1)).some((land) => land < 5)) fault('the sea goes on into the world');
      for (let y = start.y; y <= last; y += 0.5) for (let x = -6; x <= 6; x += 0.5) if (coast.at(wakes.x + x, y) > GREEN) fault(`the cape is not all of sand at ${wakes.x + x},${y}`);
      const hole = holeAtCoast(coast, gridW);
      if (hole) fault(`the ground has a hole at ${hole}`);
      totalShores++;
    }
  }
}

// The map of the ten worlds (art/qumatuomiPaint.ts). Each of them has about a tenth of the
// land, and they lie across the country one after the other from the left to the right: a
// world touches the one before it and the one after it and no other, so every way through
// the country passes through all ten.
function checkCountry() {
  const SHARE = [0.09, 0.11];
  const fault = (what) => {
    failures++;
    console.error(`FAIL the map of the ten worlds: ${what}`);
  };
  const rings = [FINLAND_COAST, ...FINLAND_ISLANDS].map((ring) => Array.from({ length: ring.length / 2 }, (_, i) => [ring[2 * i], ring[2 * i + 1]]));
  const inside = (ring, x, y) => ring.reduce((is, [xi, yi], i) => {
    const [xj, yj] = ring.at(i - 1);
    return yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi ? !is : is;
  }, false);
  const land = [];
  for (let y = 0; y < NATIVE_H; y++) for (let x = 0; x < NATIVE_W; x++) if (rings.some((ring) => inside(ring, x + 0.5, y + 0.5))) land.push([x, y]);
  const most = (x, y) => worldsAt(x, y)[0].world;
  const shares = () => {
    const tiles = Array(11).fill(0);
    for (const [x, y] of land) tiles[most(x + 0.5, y + 0.5)]++;
    return tiles.map((n) => n / land.length);
  };
  const worlds = Array.from({ length: 10 }, (_, i) => i + 1);
  const now = shares();
  const touching = new Set();
  const owner = new Map(land.map(([x, y]) => [y * NATIVE_W + x, most(x + 0.5, y + 0.5)]));
  for (const [at, world] of owner) for (const other of [owner.get(at + 1), owner.get(at + NATIVE_W)]) if (other && Math.abs(other - world) > 1) touching.add(`${Math.min(world, other)} and ${Math.max(world, other)}`);
  if (touching.size) fault(`worlds ${[...touching].join(', ')} touch each other`);
  for (const world of worlds) {
    const { x, y } = WORLD_POSITIONS[world];
    if (most(x, y) !== world) fault(`world ${world} does not stand on its own ground`);
    if (world > 1 && x <= WORLD_POSITIONS[world - 1].x) fault(`world ${world} is not to the right of the one before it`);
  }
  if (worlds.every((world) => now[world] > SHARE[0] && now[world] < SHARE[1])) return;
  for (let i = 0; i < 120; i++) {
    const off = shares();
    for (const world of worlds) REACH[world] += (i < 60 ? 22 : 6) * (0.1 - off[world]);
  }
  const mean = worlds.reduce((sum, world) => sum + REACH[world], 0) / 10;
  fault(`the worlds have ${worlds.map((world) => `${(100 * now[world]).toFixed(1)}%`).join(' ')} of the land, and a tenth each with REACH = { ${worlds.map((world) => `${world}: ${(REACH[world] - mean).toFixed(1)}`).join(', ')} }`);
}

function report() {

console.log(
  `Checked ${totalMaps} generated maps across all 10 worlds (World 10 across ${WORLD10_TYPES.length} player types) and the plain corridor at ${WORLD_SIZE_PRESETS.length} world sizes.`
);
if (failures > 0) {
  console.error(`${failures} invariant failure(s).`);
  process.exit(1);
}
console.log(`Checked ${totalLands} lands behind the portals of the ten worlds, the land of the last Lab, the open place at the end of ${totalEnds} Worlds 10 and the shore of ${totalShores} Worlds 1.`);
console.log('The ten worlds have a tenth of the country each, one after the other.');
console.log('All maps passed: reachability, no single-tile crossing (invariant A), chokepoint (invariant B), in-band, the road back, landmarks, no single-file ground, tints, invariants of neighbouring domains, the motif of each world, a way past the wilds, the roads and the density of the wilds on them.');
}
