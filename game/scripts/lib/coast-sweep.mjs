// Runs in the page. Walks the camera of the Overworld over every row from which the sea at an
// end of the country is seen (src/scenes/overworld/sea.ts), in the middle of the open ground
// and at both of its edges, with the loop stepped by hand and the clock standing still.
//
// Every place is drawn three times, with only the land and the sheet of the sea on the
// camera: on black, on white, and with a white sheet on black. What the second changes is open
// (`open`): a place under the end of the land where the sky or nothing at all would be seen.
// What the third changes is the sheet. The water is level, so each point of it on the picture
// has one place in the country, and where that place is land the sheet shines through it
// (`through`).
//
// Gives back the worst place of both, in pixels of a picture of 854 by 480. The loop stays asleep.
export async function coastSweep({ step = 1, rows = Infinity } = {}) {
  const g = window.__game;
  const s = g.scene.getScene('Overworld');
  const load = (path) => import(path);
  const [proj, relief, land, sky, persp] = await Promise.all(['projection.ts', 'terrain/relief.ts', 'terrain/landRows.ts', 'sky.ts', '../../art/perspective.ts'].map((f) => load(new URL(f, `${location.origin}/src/scenes/overworld/`).pathname)));
  const { gl } = g.renderer;
  const [W, H] = [g.canvas.width, g.canvas.height];
  const size = W / persp.CANVAS_W;
  s.tweens.pauseAll();
  s.time.paused = true;
  g.loop.sleep();
  const { sea, farGfx, worldGfx } = s;
  const keep = new Set([sea.water, farGfx, worldGfx, s.frontGfx]);
  // The plain ground that lies behind the land would hide a crack in it.
  const filled = [farGfx, worldGfx].map((o) => [o, Object.hasOwn(o, 'fillRect') ? o.fillRect : null]);
  for (const [o] of filled) o.fillRect = () => o;
  const { tones, glints } = sea;
  sea.glints = [];
  const cam = s.cameras.main;
  const view = s.terrainView();
  const { coast } = view.plan;
  const drop = land.dropOf(view.biome.wallTheme);
  const TILE_PX = proj.TILE_SCALE * persp.LANE_PX;

  const shot = (ground, sheet) => {
    cam.setBackgroundColor(ground);
    sea.tones = { water: sheet, light: sheet, sky: sheet };
    for (const o of s.children.list) if (!keep.has(o)) cam.ignore(o);
    g.loop.step(5000000);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const px = new Uint8Array(W * H * 4);
    gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return px;
  };
  // With a clock that stands still a stretch is built in one go (terrain/farGround.ts).
  performance.now = () => 0;
  const ok = s.walkable;
  // The land of the last world meets the sea a long way ahead too, and is looked at there in
  // longer steps.
  const near = coast.north ? coast.to + 10 : ok.length - 1;
  const from = coast.north ? Math.min(ok.length - 1, near + 32) : near;
  const look = (x, y) => {
    s.camPos.x = x;
    s.camPos.y = y;
    s.playerTile = { x: Math.round(x), y: Math.round(y) };
    s.stepTarget = null;
    s.moving = false;
    // The far country of a new place comes one stretch in a frame, so the three pictures count only
    // where the first of them is the same again after the last. One that lies behind a hill is not
    // seen to come, and most of it is there after the first places.
    let [plain, white, sheet] = [shot('#000000', 0)];
    for (let i = 0, same = 0; i < 90 && same < (y >= near ? 4 : 1); i++) {
      [white, sheet] = [shot('#ffffff', 0), shot('#000000', 0xffffff)];
      const was = plain;
      plain = shot('#000000', 0);
      same = plain.every((v, k) => v === was[k]) ? same + 1 : 0;
    }
    const eye = relief.eyeInView();
    const end = proj.projectStanding(0, proj.COUNTRY_TILES);
    // Behind the map the sea goes to the horizon. Elsewhere the mist lies over the skyline.
    const top = coast.north ? persp.HORIZON_Y + 1 : Math.max(proj.SKYLINE_Y + sky.MIST_UNDER_LINE, end.y + (eye + drop) * TILE_PX * end.scale + 1);
    const found = { x, y, open: 0, through: 0, sheet: 0, at: null, where: null };
    // The land at a point of the picture, where it lies on the level of the water.
    const landAt = (px, py) => {
      const scale = (py - persp.HORIZON_Y) / (persp.CANVAS_H - persp.HORIZON_Y + (eye + drop) * TILE_PX);
      if (scale <= 0) return null;
      const ahead = (persp.FOCAL / scale - persp.FOCAL) / proj.TILE_SCALE - proj.CAMERA_BACK_TILES;
      return { x: x + (px - persp.CANVAS_W / 2) / (TILE_PX * scale), y: y - ahead };
    };
    // Well inside of the land: that is so for the points round it as well.
    const isLand = (px, py) =>
      [[0, 0], [0, -1.5], [0, 1.5], [-1.5, 0], [1.5, 0]].every(([dx, dy]) => {
        const on = landAt(px + dx, py + dy);
        return on !== null && coast.at(on.x, on.y) > 0.03;
      });
    for (let k = 0, q = 0; q < H; q++) {
      const py = (H - 0.5 - q) / size;
      if (py < top) break;
      for (let p = 0; p < W; p++, k += 4) {
        const px = (p + 0.5) / size;
        // Where two edges meet, half of a pixel can be open.
        if (white[k] - plain[k] > 140) {
          found.open++;
          found.at ??= [Math.round(px), Math.round(py)];
        }
        if (sheet[k] - plain[k] < 90) continue;
        found.sheet++;
        if (!isLand(px, py)) continue;
        found.through++;
        const on = landAt(px, py);
        found.where ??= [Math.round(px), Math.round(py), on.x.toFixed(2), on.y.toFixed(2), coast.at(on.x, on.y).toFixed(2)];
      }
    }
    for (const what of ['open', 'through', 'sheet']) found[what] = Math.round(found[what] / size ** 2);
    return found;
  };

  const to = coast.north ? 0 : Math.max(0, coast.from - 3);
  const places = [];
  for (let y = from; y >= to && places.length < 3 * rows; y -= y > near ? 8 * step : step) {
    const row = ok[Math.round(y)];
    const open = row?.flatMap((o, x) => (o ? [x] : [])) ?? [];
    if (!open.length) continue;
    // Around the middle of the place, since World 1 has other roads beside it.
    const mid = coast.north ? s.end().x : s.startTile.x;
    const middle = open.reduce((a, b) => (Math.abs(b - mid) < Math.abs(a - mid) ? b : a));
    let [a, b] = [middle, middle];
    while (row[a - 1]) a--;
    while (row[b + 1]) b++;
    for (const x of new Set([middle, a, b])) places.push([x, y]);
  }
  const seen = places.map(([x, y]) => look(x, y));
  const worst = (what) => seen.reduce((a, b) => (b[what] > a[what] ? b : a));
  window.__coast = { look, shot, places };

  delete performance.now;
  sea.tones = tones;
  sea.glints = glints;
  return { places: places.length, withSea: seen.filter((f) => f.sheet > 50).length, open: worst('open'), through: worst('through'), faults: seen.filter((f) => f.open > 20 || f.through > 20).map(({ x, y, open, through, at, where }) => ({ x, y, open, through, at, where })) };
}
