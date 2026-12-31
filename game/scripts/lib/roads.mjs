// What the player's walk through a map is like, read from the finished grid: how much
// of it is done by holding one key, and between how many roads one can choose.
// mapshape-measure.mjs prints these readings and mapgen-check.mjs holds the worlds
// with several roads to them.

// The least an island has to measure, in tiles at Meso, for the two ways past it to
// be two roads. One that is smaller is stepped around. The canyon and the domains have
// smaller ones that part the way (ROAD_WORLDS).
const ISLAND = { rows: 6.5, cols: 2.5 };
const tooSmall = ({ rows, cols }, least, f) => rows < least.rows * f || cols < least.cols * f;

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

// The runs of ground on which one can go north from one landmark to another without ever
// going back, row by row: the ones to begin on, and from each the ones that lead on.
function onwardRuns(walkable, from, to, f, least) {
  const ground = walkable.map((row) => [...row]);
  for (const island of islandsOf(walkable)) if (tooSmall(island, least, f)) for (const [x, y] of island.tiles) ground[y][x] = true;
  const levels = [];
  for (let y = from.y; y >= to.y; y--) levels.push(runsOf(ground[y]).map(([a, b]) => ({ y, a, b })));
  const holds = (run, x) => run.a <= x && x <= run.b;
  let last = levels[levels.length - 1].filter((run) => holds(run, to.x));
  const next = new Map(last.map((run) => [run, []]));
  for (let k = levels.length - 2; k >= 0; k--) {
    const here = levels[k].filter((run) => {
      const on = last.filter((other) => other.a <= run.b && run.a <= other.b);
      if (on.length) next.set(run, on);
      return on.length;
    });
    last = here;
  }
  return { first: last.filter((run) => holds(run, from.x)), next };
}

// Every road from one landmark north to another: the ways that differ in the side on
// which they pass an island that is large enough, each as the runs one may walk on. They go
// north and to the sides, never back. No more than `most` are counted, since the ways
// through a net are many.
export function roadsBetween(walkable, from, to, f, least = ISLAND, most = 40) {
  const { first, next } = onwardRuns(walkable, from, to, f, least);
  const roads = [];
  const walk = (run, way) => {
    if (roads.length >= most) return;
    const all = [...way, run];
    if (run.y === to.y) roads.push(all);
    else for (const on of next.get(run)) walk(on, all);
  };
  for (const run of first) walk(run, []);
  return roads.map((runs) => ({ runs, steps: stepsAlong(walkable, runs, from, to) })).filter(({ steps }) => steps < Infinity);
}

// One of these roads, by a player who picks a side at random wherever the way parts. A
// small island that is taken for ground can stand in the only way between two runs, and
// then another road is picked.
export function someRoad(walkable, from, to, f, least = ISLAND) {
  const { first, next } = onwardRuns(walkable, from, to, f, least);
  const pick = (runs) => runs[Math.floor(Math.random() * runs.length)];
  for (let tries = 0; first.length && tries < 20; tries++) {
    const runs = [];
    for (let run = pick(first); run; run = pick(next.get(run))) runs.push(run);
    if (stepsAlong(walkable, runs, from, to) < Infinity) return { runs };
  }
  return null;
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

// Wilds as OverworldScene stands them on a fresh map: one roll for every run that the map
// offers, one wild in a row at most, and the preset's least number, by the room of the
// map, whatever the rolls came to.
export function scatterWilds({ walkable, rows, room = 1, tokens, start, goal, mid }, { value, atLeast: base }, keepsWayOpen) {
  const atLeast = Math.round(base * room);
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
export function readRoads({ walkable, start, mid, goal }, f, least) {
  const halves = [[start, mid], [mid, goal]].map(([from, to]) => {
    const roads = roadsBetween(walkable, from, to, f, least);
    const steps = roads.map((road) => road.steps);
    return { roads: roads.length, least: Math.min(...steps), longest: Math.max(...steps) };
  });
  return { ...easiestWalk(walkable, start, goal), pocket: deepestPocket(walkable, start, goal), steps: stepsBetween(walkable, start, goal), halves };
}

// What a map with several roads has to keep, as the first rule it breaks, or null. Every
// world has numbers of its own (mapgen-check.mjs's ROAD_WORLDS): the least island that
// parts the way, the roads to the guardian and on from there, how much longer the longest road of a
// half may be than its shortest, the part of the rows that one key held can cover, the
// steps to the rows, and how deep a pocket may be, in rows at Meso.
export function roadsFault(map, f, rule) {
  const read = readRoads(map, f, rule.island);
  const rows = map.start.y - map.goal.y;
  for (const [i, { roads, least, longest }] of read.halves.entries()) {
    const where = i ? 'on from the guardian' : 'to the guardian';
    if (roads < rule.roads[i]) return `${roads} road${roads === 1 ? ' leads' : 's lead'} ${where}`;
    if (longest > rule.apart * least) return `the roads ${where} take ${least} and ${longest} steps`;
  }
  if (read.pocket > Math.ceil(rule.pocket * f)) return `a pocket is ${read.pocket} rows deep`;
  if (read.turns === null) return 'every walk has to go back somewhere';
  if (read.straight > rule.straight * rows) return `one walks ${read.straight} rows of ${rows} with one key held`;
  if (read.steps > rule.steps * rows) return `the shortest walk is ${read.steps} steps for ${rows} rows`;
  return null;
}

// How the offers of a wild are shared between the two sides of each large island, or
// null: the part that one side gets lies within SHARE_OFF of its part of the ground, give or
// take one offer, where the island is long enough to tell.
const SHARE_OFF = 0.26;
export function shareFault({ walkable, rows, start }, f) {
  for (const island of islandsOf(walkable)) {
    if (tooSmall(island, ISLAND, f)) continue;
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
    if (offers >= 8 && Math.abs(given - ground) > SHARE_OFF * offers + 1) return `the road left of the island at row ${start.y - Math.min(...ends.keys())} is offered ${given} wilds of ${offers} on ${((100 * ground) / offers).toFixed(0)}% of the ground`;
  }
  return null;
}

// How many wilds a map stands up on how many walkable tiles, and how many a player comes
// near on how many steps, who takes roads at random, on average over some scatters.
export function readWilds(map, f, density, keepsWayOpen, least, scatters = 4) {
  const { walkable, start, mid, goal } = map;
  const walk = [[start, mid], [mid, goal]].flatMap(([from, to]) => {
    const road = someRoad(walkable, from, to, f, least);
    return road ? walkAlong(walkable, road, from, to) : [];
  });
  const tiles = walkable.reduce((n, row, y) => n + (y <= start.y ? row.filter(Boolean).length : 0), 0);
  let [wilds, near] = [0, 0];
  for (let i = 0; i < scatters; i++) {
    const all = scatterWilds(map, density, keepsWayOpen);
    wilds += all.length / scatters;
    near += nearWalk(all, walk) / scatters;
  }
  return { wilds, tiles, near, steps: walk.length };
}

// The dead ends of a ground: what lies behind a mouth of open tiles in one row or one column,
// has no other way out and leads neither to the entrance nor to the pass, where it goes on for
// more than three tiles and about as far as its mouth is wide. A shorter or a wider one is a
// bay that one sees the end of from outside, and what lies behind a whole length of road is
// no dead end, since that road leads on. Each with its tiles, its depth and its mouth,
// and none inside another.
const DEAD_TILES = 4;
const MOUTH_MOST = 9;
export function deadEndsOf({ walkable, start, goal }, f = 1) {
  const w = walkable[0].length;
  const open = (i) => i >= goal.y * w && i < (start.y + 1) * w && walkable[(i / w) | 0][i % w];
  const [s, g] = [start.y * w + start.x, goal.y * w + goal.x];
  // Which piece of blocked ground a tile is of, all that touches the outside as piece 1. A
  // mouth cuts the ground in two only if both its ends are on one piece.
  const h = walkable.length;
  const piece = new Int32Array(w * h);
  const shore = (x, y) => (x < 0 || x >= w || y < goal.y || y > start.y ? 1 : piece[y * w + x]);
  let pieces = 1;
  const flood = (x0, y0, id) => {
    const queue = [[x0, y0]];
    piece[y0 * w + x0] = id;
    for (const [x, y] of queue) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const [nx, ny] = [x + dx, y + dy];
          if (nx < 0 || nx >= w || ny < goal.y || ny > start.y || walkable[ny][nx] || piece[ny * w + nx]) continue;
          piece[ny * w + nx] = id;
          queue.push([nx, ny]);
        }
      }
    }
  };
  for (let y = goal.y; y <= start.y; y++) for (let x = 0; x < w; x++) if ((!x || x === w - 1 || y === goal.y || y === start.y) && !walkable[y][x] && !piece[y * w + x]) flood(x, y, 1);
  for (let y = goal.y; y <= start.y; y++) for (let x = 0; x < w; x++) if (!walkable[y][x] && !piece[y * w + x]) flood(x, y, ++pieces);
  // The next tile of a shortest way from every tile to the entrance and to the pass, which
  // answers at once for most mouths that something leads on behind them.
  const ways = [s, g].map((to) => {
    const next = new Int32Array(w * h).fill(-1);
    next[to] = to;
    const queue = [to];
    for (const i of queue) {
      for (const n of [i + 1, i - 1, i + w, i - w]) {
        if (!open(n) || next[n] >= 0 || Math.abs((n % w) - (i % w)) > 1) continue;
        next[n] = i;
        queue.push(n);
      }
    }
    return next;
  });
  const mark = new Int32Array(w * h);
  let run = 0;
  const leadsOn = (from) =>
    ways.some((next) => {
      let i = from;
      while (next[i] >= 0 && next[i] !== i && mark[i] !== run) i = next[i];
      return next[i] === i;
    });
  const found = [];
  const look = (mouth, aside) => {
    const along = aside === 1 ? w : 1;
    const [before, after] = [mouth[0] - along, mouth[mouth.length - 1] + along].map((i) => (along === 1 ? shore((mouth[0] % w) + i - mouth[0], Math.floor(mouth[0] / w)) : shore(mouth[0] % w, Math.floor(i / w))));
    if (before !== after || mouth.length > MOUTH_MOST * f || mouth.includes(s) || mouth.includes(g)) return;
    for (const dir of [aside, -aside]) {
      run++;
      for (const i of mouth) mark[i] = run;
      for (const from of mouth) {
        if (!open(from + dir) || mark[from + dir] === run) continue;
        if (leadsOn(from + dir)) break;
        // One piece beyond the mouth, from all the tiles it has beside it.
        const beyond = [from + dir];
        mark[beyond[0]] = run;
        let out = false;
        for (let k = 0; k < beyond.length; k++) {
          if ((out = beyond[k] === s || beyond[k] === g)) break;
          for (const n of [beyond[k] + 1, beyond[k] - 1, beyond[k] + w, beyond[k] - w]) {
            if (mark[n] === run || !open(n) || Math.abs((n % w) - (beyond[k] % w)) > 1) continue;
            mark[n] = run;
            beyond.push(n);
          }
        }
        if (out) break;
        const depth = new Map(mouth.map((i) => [i, 0]));
        const queue = [...mouth];
        const inside = new Set(beyond);
        for (let k = 0; k < queue.length; k++) for (const n of [queue[k] + 1, queue[k] - 1, queue[k] + w, queue[k] - w]) if (inside.has(n) && !depth.has(n)) depth.set(n, depth.get(queue[k]) + 1), queue.push(n);
        const deep = Math.max(...depth.values());
        if (deep >= DEAD_TILES && deep >= 0.8 * mouth.length) found.push({ tiles: beyond, depth: deep, mouth: mouth.length });
      }
    }
  };
  for (let y = goal.y; y <= start.y; y++) for (let x = 0, a = -1; x <= w; x++) if (walkable[y][x] ? a < 0 && ((a = x), false) : a >= 0) look(Array.from({ length: x - a }, (_, k) => y * w + a + k), w), (a = -1);
  for (let x = 0; x < w; x++) for (let y = goal.y, a = -1; y <= start.y + 1; y++) if (y <= start.y && walkable[y][x] ? a < 0 && ((a = y), false) : a >= 0) look(Array.from({ length: y - a }, (_, k) => (a + k) * w + x), 1), (a = -1);
  const taken = new Set();
  return found.sort((a, b) => b.tiles.length - a.tiles.length).filter(({ tiles }) => !tiles.some((i) => taken.has(i)) && tiles.forEach((i) => taken.add(i)) === undefined);
}
