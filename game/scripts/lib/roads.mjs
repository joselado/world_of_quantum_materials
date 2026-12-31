// What the player's walk through a map is like, read from the finished grid: how much
// of it is done by holding one key, and between how many roads one can choose.
// mapshape-measure.mjs prints these readings and mapgen-check.mjs holds the worlds
// that are built on roads to them.

// The least an island has to measure, in tiles at Meso, for the two ways past it to
// be two roads. One that is smaller is stepped around.
export const ISLAND_ROWS = 6.5;
export const ISLAND_COLS = 2.5;

const runsOf = (row) => {
  const runs = [];
  for (let x = 0; x <= row.length; x++) {
    if (row[x] && !row[x - 1]) runs.push([x, x]);
    if (row[x]) runs[runs.length - 1][1] = x;
  }
  return runs;
};

// The holes in the ground, blocked ground that no blocked ground joins to the edge of
// the grid (corners join), each as its tiles and its extent.
export function islandsOf(walkable) {
  const [h, w] = [walkable.length, walkable[0].length];
  const seen = walkable.map((row) => [...row]);
  const islands = [];
  for (let y0 = 0; y0 < h; y0++) {
    for (let x0 = 0; x0 < w; x0++) {
      if (seen[y0][x0]) continue;
      const tiles = [[x0, y0]];
      seen[y0][x0] = true;
      let edge = false;
      for (let k = 0; k < tiles.length; k++) {
        const [x, y] = tiles[k];
        if (x === 0 || y === 0 || x === w - 1 || y === h - 1) edge = true;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (seen[y + dy]?.[x + dx] !== false) continue;
            seen[y + dy][x + dx] = true;
            tiles.push([x + dx, y + dy]);
          }
        }
      }
      if (edge) continue;
      const across = new Map();
      for (const [x, y] of tiles) across.set(y, [Math.min(x, across.get(y)?.[0] ?? x), Math.max(x, across.get(y)?.[1] ?? x)]);
      islands.push({ tiles, rows: across.size, cols: Math.max(...[...across.values()].map(([a, b]) => b - a + 1)) });
    }
  }
  return islands;
}

// Every road from one landmark north to another: the ways that differ in the side on
// which they pass an island that is large enough, each as the tiles one may walk on it.
// They go north and to the sides, never back.
export function roadsBetween(walkable, from, to, f, most = 200) {
  const ground = walkable.map((row) => [...row]);
  for (const { tiles, rows, cols } of islandsOf(walkable)) if (rows < ISLAND_ROWS * f || cols < ISLAND_COLS * f) for (const [x, y] of tiles) ground[y][x] = true;
  const levels = [];
  for (let y = from.y; y >= to.y; y--) levels.push(runsOf(ground[y]).map(([a, b]) => ({ y, a, b })));
  const holds = (run, x) => run.a <= x && x <= run.b;
  // The runs that lead on to the end, from the end back.
  let last = new Map(levels[levels.length - 1].filter((run) => holds(run, to.x)).map((run) => [run, true]));
  const onward = new Map([...last.keys()].map((run) => [run, []]));
  for (let k = levels.length - 2; k >= 0; k--) {
    const here = new Map();
    for (const run of levels[k]) {
      const next = [...last.keys()].filter((other) => other.a <= run.b && run.a <= other.b);
      if (next.length) here.set(run, true) && onward.set(run, next);
    }
    last = here;
  }
  const roads = [];
  const walk = (run, way) => {
    if (roads.length >= most) return;
    const all = [...way, run];
    if (run.y === to.y) roads.push(all);
    else for (const next of onward.get(run)) walk(next, all);
  };
  for (const run of last.keys()) if (holds(run, from.x)) walk(run, []);
  return roads.map((runs) => ({ runs, steps: stepsAlong(walkable, runs, from, to) }));
}

// The walk of a player who takes this road, as tiles: the shortest there is on it, with
// the up key held for as long as it leads on.
export function walkAlong(walkable, road, from, to) {
  const open = onlyOn(walkable, road.runs);
  const left = distances(open, to);
  const tiles = [[from.x, from.y]];
  for (let [x, y] = tiles[0]; x !== to.x || y !== to.y; [x, y] = tiles[tiles.length - 1]) {
    tiles.push([[x, y - 1], [x - 1, y], [x + 1, y], [x, y + 1]].find(([nx, ny]) => open[ny]?.[nx] && left[ny][nx] === left[y][x] - 1));
  }
  return tiles;
}

// Wilds as OverworldScene stands them on a fresh map: one roll per row at most, on the
// run that the map offers, and the preset's least number whatever the rolls came to.
export function scatterWilds({ walkable, rows, tokens, start, goal, mid }, { value, atLeast }, keepsWayOpen) {
  const wilds = new Map();
  const landmarks = [start, goal, mid];
  const place = ({ y, left, right }) => {
    const x = left + Math.floor(Math.random() * (right - left + 1));
    if (y === start.y || tokens[y][x] || wilds.has(y) || landmarks.some((p) => p.x === x && p.y === y)) return;
    if (keepsWayOpen(walkable, (a, b) => wilds.get(b) === a, { x, y })) wilds.set(y, x);
  };
  for (const row of rows) if (Math.random() < value) place(row);
  const order = rows.map((row) => ({ row, at: Math.random() })).sort((a, b) => a.at - b.at);
  for (const { row } of order) if (wilds.size < atLeast) place(row);
  return [...wilds].map(([y, x]) => [x, y]);
}

// How close a wild is to the walk of a player who comes near it: a step or two aside.
// It fights whoever steps on its tile, and nobody else.
export const NEAR_TILES = 2;
export const nearWalk = (wilds, walk) => wilds.filter(([x, y]) => walk.some(([a, b]) => Math.abs(a - x) + Math.abs(b - y) <= NEAR_TILES)).length;

// The shortest walk from one landmark to the other that keeps to the runs of a road.
function stepsAlong(walkable, runs, from, to) {
  return stepsBetween(onlyOn(walkable, runs), from, to);
}

function onlyOn(walkable, runs) {
  const open = walkable.map((row) => row.map(() => false));
  for (const { y, a, b } of runs) for (let x = a; x <= b; x++) open[y][x] = walkable[y][x];
  return open;
}

export const stepsBetween = (open, from, to) => distances(open, to)[from.y][from.x];

// The steps from every tile to one of them.
function distances(open, to) {
  const steps = open.map((row) => row.map(() => Infinity));
  const queue = [[to.x, to.y]];
  steps[to.y][to.x] = 0;
  for (let k = 0; k < queue.length; k++) {
    const [x, y] = queue[k];
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (!open[ny]?.[nx] || steps[ny][nx] < Infinity) continue;
      steps[ny][nx] = steps[y][x] + 1;
      queue.push([nx, ny]);
    }
  }
  return steps;
}

// The easiest walk from the start to the goal: of all that go north and to the sides
// only, the one that lets go of the up key the fewest times, and of those the one with
// the fewest steps aside. `turns` and `aside` are null where every walk has to go back
// somewhere. `straight` is the longest that one can hold the up key anywhere.
export function easiestWalk(walkable, start, goal) {
  const w = walkable[0].length;
  const cheaper = (a, b) => a.turns < b.turns || (a.turns === b.turns && a.aside < b.aside);
  let at = Array(w).fill(null);
  at[start.x] = { turns: 0, aside: 0 };
  for (let y = start.y; y >= goal.y; y--) {
    const came = at.map((best, x) => (walkable[y][x] ? best : null));
    at = came.slice();
    for (const [a, b] of runsOf(walkable[y])) {
      for (let x = a; x <= b; x++) {
        for (let from = a; from <= b; from++) {
          if (from === x || !came[from]) continue;
          const now = { turns: came[from].turns + 1, aside: came[from].aside + Math.abs(from - x) };
          if (!at[x] || cheaper(now, at[x])) at[x] = now;
        }
      }
    }
  }
  let straight = 0;
  for (let x = 0; x < w; x++) for (let y = start.y, run = 0; y >= goal.y; y--) straight = Math.max(straight, (run = walkable[y][x] ? run + 1 : 0));
  return { turns: at[goal.x]?.turns ?? null, aside: at[goal.x]?.aside ?? null, straight };
}

// How many rows a player has to go back at most, who came to some tile going north and
// to the sides only and wants to go on from there: how deep the deepest pocket is.
export function deepestPocket(walkable, start, goal) {
  const [h, w] = [walkable.length, walkable[0].length];
  // Per tile the fewest rows of going back on the way to the goal, by a search from the
  // goal in which a step to the north costs, walked backward, one row.
  const back = Array.from({ length: h }, () => Array(w).fill(Infinity));
  back[goal.y][goal.x] = 0;
  const buckets = [[[goal.x, goal.y]]];
  for (let cost = 0; cost < buckets.length; cost++) {
    const queue = buckets[cost] ?? [];
    for (let k = 0; k < queue.length; k++) {
      const [x, y] = queue[k];
      if (back[y][x] !== cost) continue;
      for (const [dx, dy, more] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 1]]) {
        const [nx, ny] = [x + dx, y + dy];
        if (!walkable[ny]?.[nx] || back[ny][nx] <= cost + more) continue;
        back[ny][nx] = cost + more;
        (buckets[cost + more] ??= []).push([nx, ny]);
      }
    }
  }
  let deepest = 0;
  const seen = walkable.map((row) => row.map(() => false));
  const stack = [[start.x, start.y]];
  seen[start.y][start.x] = true;
  while (stack.length) {
    const [x, y] = stack.pop();
    deepest = Math.max(deepest, back[y][x]);
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y - 1]]) {
      if (!walkable[ny]?.[nx] || seen[ny][nx] || ny < goal.y) continue;
      seen[ny][nx] = true;
      stack.push([nx, ny]);
    }
  }
  return deepest;
}

// All of the above for one map, with its two halves, before and after the guardian.
export function readRoads({ walkable, start, mid, goal }, f) {
  const halves = [[start, mid], [mid, goal]].map(([from, to]) => {
    const roads = roadsBetween(walkable, from, to, f);
    const steps = roads.map((road) => road.steps);
    const [least, longest] = [Math.min(...steps), Math.max(...steps)];
    return { roads: roads.length, least, longest };
  });
  return { ...easiestWalk(walkable, start, goal), pocket: deepestPocket(walkable, start, goal), steps: stepsBetween(walkable, start, goal), halves };
}

// What a map on roads has to keep (dev_notes/ROADS_BUILD_TASK.md), as the first rule it
// breaks, or null. Lengths are rows and tiles of the map.
export function roadsFault(map, f) {
  const read = readRoads(map, f);
  const rows = map.start.y - map.goal.y;
  for (const [i, { roads, least, longest }] of read.halves.entries()) {
    const where = i ? 'on from the guardian' : 'to the guardian';
    if (roads < 2) return `${roads} road leads ${where}`;
    if (f <= 1 && longest > MOST_APART * least) return `the roads ${where} take ${least} and ${longest} steps`;
  }
  if (read.pocket > Math.ceil(2 * f)) return `a pocket is ${read.pocket} rows deep`;
  if (read.turns === null) return 'every walk has to go back somewhere';
  if (read.straight > MOST_STRAIGHT * rows) return `one walks ${read.straight} rows of ${rows} with one key held`;
  if (read.steps > MOST_STEPS * rows) return `the shortest walk is ${read.steps} steps for ${rows} rows`;
  return null;
}
// The longest road of a half to its shortest one, the part of the rows that one key held
// can cover, and the steps to the rows.
const MOST_APART = 1.75;
const MOST_STRAIGHT = 0.62;
const MOST_STEPS = 1.55;

// How the offers of a wild are shared between the two sides of each large island, or
// null: the part that one side gets lies within SHARE_OFF of its part of the ground, where
// the island is long enough to tell.
const SHARE_OFF = 0.23;
export function shareFault({ walkable, rows, start }, f) {
  for (const island of islandsOf(walkable)) {
    if (island.rows < ISLAND_ROWS * f || island.cols < ISLAND_COLS * f) continue;
    const ends = new Map();
    for (const [x, y] of island.tiles) ends.set(y, [Math.min(x, ends.get(y)?.[0] ?? x), Math.max(x, ends.get(y)?.[1] ?? x)]);
    let [offers, given, ground] = [0, 0, 0];
    for (const { y, left } of rows) {
      if (!ends.has(y)) continue;
      const open = walkable[y].reduce((n, on) => n + +on, 0);
      offers++;
      given += left < ends.get(y)[0];
      ground += walkable[y].slice(0, ends.get(y)[0]).filter(Boolean).length / open;
    }
    if (offers >= 8 && Math.abs(given - ground) / offers > SHARE_OFF) return `the road left of the island at row ${start.y - Math.min(...ends.keys())} is offered ${given} wilds of ${offers} on ${((100 * ground) / offers).toFixed(0)}% of the ground`;
  }
  return null;
}

// How many wilds a map stands up to a hundred walkable tiles, and how many a player
// comes near who takes roads at random, on average over some scatters of them.
export function readWilds(map, f, density, keepsWayOpen, scatters = 4) {
  const { walkable, start, mid, goal } = map;
  const walk = [[start, mid], [mid, goal]].flatMap(([from, to]) => {
    const roads = roadsBetween(walkable, from, to, f);
    return roads.length ? walkAlong(walkable, roads[Math.floor(Math.random() * roads.length)], from, to) : [];
  });
  const tiles = walkable.reduce((n, row, y) => n + (y <= start.y ? row.filter(Boolean).length : 0), 0);
  let [wilds, near] = [0, 0];
  for (let i = 0; i < scatters; i++) {
    const all = scatterWilds(map, density, keepsWayOpen);
    wilds += all.length / scatters;
    near += nearWalk(all, walk) / scatters;
  }
  return { wilds, tiles, near };
}
