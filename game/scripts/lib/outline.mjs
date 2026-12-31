// What a map looks like in black and white, as a few numbers: with no colour, no scenery and
// no name, only where the ground is. mapshape-measure.mjs uses them to say whether each world
// has a figure of its own (likeness), so that no two worlds can be taken for one another from
// their outline alone.

import { easiestWalk, islandsOf } from './roads.mjs';

const mean = (values) => values.reduce((a, b) => a + b, 0) / (values.length || 1);

// How many pieces the way is cut into for its width along it.
const PARTS = 6;

export function outlineOf({ walkable, start, goal }) {
  const w = walkable[0].length;
  const rows = [];
  for (let y = start.y; y >= goal.y; y--) rows.push(walkable[y]);
  const count = (row) => row.filter(Boolean).length / w;
  const width = Array.from({ length: PARTS }, (_, i) => mean(rows.slice(Math.floor((i * rows.length) / PARTS), Math.floor(((i + 1) * rows.length) / PARTS)).map(count)));
  const runs = mean(rows.map((row) => row.filter((open, x) => open && !row[x - 1]).length));

  // Left and right: how much of the ground has ground at its mirror image.
  const ground = rows.flatMap((row) => row.map((open, x) => [open, row[w - 1 - x]])).filter(([open]) => open);
  const mirrored = mean(ground.map(([, other]) => +other));

  // The edges: how long the shore runs on straight before it turns, and which way it leans.
  const straight = [];
  for (const line of [rows, rows[0].map((_, x) => rows.map((row) => row[x]))]) {
    for (let i = 1; i < line.length; i++) {
      let run = 0;
      for (let k = 0; k <= line[i].length; k++) {
        const edge = k < line[i].length && !!line[i][k] !== !!line[i - 1][k];
        if (edge) run++;
        else if (run) run = (straight.push(run), 0);
      }
    }
  }
  const total = straight.reduce((a, b) => a + b, 0);

  // The islands, each by its size, how round it is and the way it points.
  const islands = islandsOf(walkable).filter(({ tiles, rows: tall }) => tiles.length >= 4 && tall >= 2);
  const read = islands.map(({ tiles }) => {
    const [x0, y0] = [mean(tiles.map(([x]) => x)), mean(tiles.map(([, y]) => y))];
    const [xx, yy, xy] = [(x, y) => x * x, (x, y) => y * y, (x, y) => x * y].map((f) => mean(tiles.map(([x, y]) => f(x - x0, y - y0))));
    const spread = Math.hypot(xx - yy, 2 * xy);
    const sum = xx + yy + 1 / 6;
    const long = Math.sqrt((sum + spread) / Math.max(1 / 12, sum - spread));
    // The part of the ellipse with the same moments that the island fills: 1 for a round one.
    const full = tiles.length / (4 * Math.PI * Math.sqrt(Math.max(0.01, (sum + spread) * (sum - spread)) / 4));
    return { area: tiles.length, long, full, upright: spread ? ((yy - xx) / spread) * (long - 1) : 0, lean: spread ? ((2 * xy) / spread) * (long - 1) : 0 };
  });
  const areas = read.map(({ area }) => area);
  const size = mean(areas);
  const uneven = Math.sqrt(mean(areas.map((area) => (area - size) ** 2))) / (size || 1);
  const walk = easiestWalk(walkable, start, goal);
  return {
    width,
    fill: mean(width),
    runs,
    mirrored,
    straight: straight.reduce((sum, run) => sum + run * run, 0) / (total || 1),
    shore: total / rows.flat().filter(Boolean).length,
    islands: Math.log(1 + islands.length),
    size: Math.log(1 + size),
    largest: Math.log(1 + Math.max(0, ...areas)),
    uneven,
    long: mean(read.map(({ long }) => long)),
    full: mean(read.map(({ full }) => full)),
    upright: mean(read.map(({ upright }) => upright)),
    lean: Math.abs(mean(read.map(({ lean }) => lean))),
    held: walk.straight / (start.y - goal.y),
  };
}

// Takes some maps of every world, as { world: [outline, ...] }, and answers for each map
// whether the nearest of all other maps is one of its own world, and how much further the
// nearest one of another world is. Every number counts by its spread over all the maps.
export function likeness(outlines) {
  const flat = Object.entries(outlines).flatMap(([world, maps]) => maps.map((outline) => ({ world, v: Object.values(outline).flat() })));
  const spread = flat[0].v.map((_, i) => {
    const values = flat.map(({ v }) => v[i]);
    const middle = mean(values);
    return Math.sqrt(mean(values.map((value) => (value - middle) ** 2))) || 1;
  });
  // The widths along the way are one trait in pieces.
  const weight = spread.map((_, i) => (i < PARTS ? 1 / PARTS : 1));
  const far = (a, b) => Math.sqrt(a.v.reduce((sum, value, i) => sum + weight[i] * ((value - b.v[i]) / spread[i]) ** 2, 0));
  const answers = {};
  for (const map of flat) {
    const others = flat.filter((other) => other !== map).map((other) => ({ world: other.world, off: far(map, other) }));
    const nearest = (list) => list.reduce((best, other) => (other.off < best.off ? other : best));
    const own = nearest(others.filter((other) => other.world === map.world));
    const other = nearest(others.filter((o) => o.world !== map.world));
    (answers[map.world] ??= []).push({ own: own.off < other.off, taken: other.world, margin: other.off / own.off });
  }
  return answers;
}
