// The game's own art as single pictures: a crystal, a golem, a guardian, the
// sign of a move, the logo, the map, a landscape without its interface. Every
// picture is drawn by the game's own code in a page of the running game, so it
// is the look the game has now.
//
// A figure is drawn in an empty scene, once on black and once on white. What
// differs between the two is what shows through, which gives the picture its
// transparency, additive light included. The page runs on a clock and a dice
// of its own, so that both drawings are the same instant and two runs give
// the same pictures.
//
// Used by scripts/shots.mjs (the guardians' portraits) and by scripts/guide/.

import { CANVAS_H, CANVAS_W } from './game-page.mjs';

const STEP_MS = 1000 / 30;

function ownClockAndDice() {
  let state = 7;
  Math.random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const real = Date.now.bind(Date);
  let frozen = null;
  Date.now = () => frozen ?? real();
  window.__studioClock = {
    seed: (n) => (state = n >>> 0),
    freeze: () => (frozen ??= real()),
    advance: (ms) => (frozen += ms),
  };
}

// A page of the game at `scale` drawn pixels to a game pixel, its loop asleep
// and an empty scene open in it.
export async function openStudio(browser, gameUrl, { scale = 3 } = {}) {
  const page = await browser.newPage();
  await page.setViewport({ width: CANVAS_W, height: CANVAS_H, deviceScaleFactor: scale });
  await page.evaluateOnNewDocument(ownClockAndDice);
  await page.goto(`${gameUrl}${gameUrl.includes('?') ? '&' : '?'}scale=${scale}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__game && window.__game.scene.isActive('Title'), { timeout: 60000 });
  await page.evaluate(async (stepMs) => {
    await document.fonts.ready;
    const g = window.__game;
    const load = (path) => import(path);
    const [materials, crystals, boss, moveIcons, map, plates, gameFont, overworld, model, quantum, biomes, title] = await Promise.all([
      load('/src/data/materials.ts'), load('/src/art/crystals.ts'), load('/src/art/boss.ts'), load('/src/art/moveIcons.ts'),
      load('/src/art/qumatuomiMap.ts'), load('/src/art/storyPlates/index.ts'), load('/src/ui/gameFont.ts'), load('/src/scenes/OverworldScene.ts'),
      load('/src/art/modelOfYou.ts'), load('/src/art/quantumAdapted.ts'), load('/src/art/biomes.ts'), load('/src/data/worldLore.ts'),
    ]);
    g.loop.sleep();
    window.__studioClock.freeze();
    const step = (ms) => {
      const now = window.__studioClock.advance(ms);
      Object.assign(g.loop, { now, time: now, rawDelta: ms, delta: ms, frame: g.loop.frame + 1 });
      g.step(now, ms);
    };
    const run = (ms) => {
      for (let t = 0; t < ms; t += stepMs) step(stepMs);
    };
    const stopAll = () => {
      for (const s of g.scene.getScenes(false)) if (s.scene.key !== 'Studio' && !s.scene.isActive('Studio') && s.sys.settings.status < 7) g.scene.stop(s.scene.key);
    };
    g.scene.add('Studio', {}, false);
    const material = (name) => {
      const m = materials.findFormByName(name) ?? materials.findMaterialByName(name) ?? materials.allCrystals().find((c) => c.name === name);
      if (!m) throw new Error(`no crystal named ${name}`);
      return m;
    };
    // Each draws its figure around an origin, which stands at `at` in the
    // empty scene; `px` game pixels are its size as the game's own code
    // counts it.
    const draw = {
      crystal: (scene, { name, px }) => {
        const m = material(name);
        return crystals.makeCrystal(scene, px, m.color, m.variant, { seed: m.name, hybrid: m.hybridParents });
      },
      golem: (scene, { world, px, name, learned }) => {
        const m = name ? material(name) : materials.getRival(world, 'metal');
        return boss.makeBossCrystal(scene, px, m.color, m.variant, { learned });
      },
      model: (scene, { name, px }, at) => model.makeModelOfYou(scene, px, material(name), at, { footDrop: 60 }),
      quantum: (scene, { name, px }) => quantum.makeQuantumAdapted(scene, px, material(name).color, materials.PLAYER_MATERIAL.color),
      guardian: (scene, { id, px }) => overworld.OverworldScene.guardianRoster().find((r) => r.id === id).avatar(scene, px),
      sign: (scene, { cls, px }) => moveIcons.makeMoveIcon(scene, cls, px),
      map: (scene, { width, height, unmarked }) => map.buildQumatuomiMap(scene, { width, height, unmarked, discoveredWorlds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] }).container,
      plate: (scene, { id }) => plates.makeStoryPlate(scene, id).setPosition(-plates.STORY_PLATE_W / 2, -plates.STORY_PLATE_H / 2),
    };
    window.__studio = { g, step, run, stopAll, draw, materials, plates, biomes, mods: { overworld, gameFont } };
  }, STEP_MS);

  // Figures as PNGs with transparency (Buffers), each cut to `w` by `h` game
  // pixels around `x`, `y` measured from the figure's own origin. As many
  // stand side by side on one drawing as the canvas has room for.
  const figures = async (kind, whats, { w, h, x = 0, y = 0, wait = 740, seed = 7 }) => {
    const [columns, rows] = [Math.floor(CANVAS_W / w), Math.floor(CANVAS_H / h)];
    const out = [];
    for (let from = 0; from < whats.length; from += columns * rows) {
      const some = whats.slice(from, from + columns * rows);
      await page.evaluate(
        ({ kind, some, columns, w, h, x, y, wait, seed }) => {
          const S = window.__studio;
          window.__studioClock.seed(seed);
          S.stopAll();
          S.g.scene.stop('Studio');
          S.g.scene.start('Studio');
          S.step(0);
          const scene = S.g.scene.getScene('Studio');
          some.forEach((what, i) => {
            const at = { x: ((i % columns) + 0.5) * w - x, y: (Math.floor(i / columns) + 0.5) * h - y };
            scene.add.container(at.x, at.y).add(S.draw[kind](scene, what, at));
          });
          S.run(wait);
          S.studioScene = scene;
        },
        { kind, some, columns, w, h, x, y, wait, seed }
      );
      const on = async (ground) => {
        await page.evaluate((c) => {
          window.__studio.studioScene.cameras.main.setBackgroundColor(c);
          window.__studio.step(0);
        }, ground);
        return page.screenshot({ encoding: 'base64' });
      };
      const black = await on('#000000');
      const white = await on('#ffffff');
      const tiles = await page.evaluate(
        async ({ black, white, count, columns, w, h, scale }) => {
          const pixels = async (data) => {
            const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
            const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d', { willReadFrequently: true });
            ctx.drawImage(bitmap, 0, 0);
            return ctx;
          };
          const [dark, light] = [await pixels(black), await pixels(white)];
          const tiles = [];
          for (let i = 0; i < count; i++) {
            const at = [(i % columns) * w * scale, Math.floor(i / columns) * h * scale, w * scale, h * scale];
            const [image, l] = [dark.getImageData(...at), light.getImageData(...at).data];
            const d = image.data;
            for (let p = 0; p < d.length; p += 4) {
              const alpha = Math.max(0, Math.min(255, 255 - Math.min(l[p] - d[p], l[p + 1] - d[p + 1], l[p + 2] - d[p + 2])));
              for (let c = 0; c < 3; c++) d[p + c] = alpha ? Math.min(255, (d[p + c] * 255) / alpha) : 0;
              d[p + 3] = alpha;
            }
            const canvas = new OffscreenCanvas(w * scale, h * scale);
            canvas.getContext('2d').putImageData(image, 0, 0);
            const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer());
            let text = '';
            for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
            tiles.push(btoa(text));
          }
          return tiles;
        },
        { black, white, count: some.length, columns, w, h, scale }
      );
      out.push(...tiles.map((t) => Buffer.from(t, 'base64')));
    }
    return out;
  };
  const figure = async (kind, what, box) => (await figures(kind, [what], box))[0];

  // `layers` (PNG buffers, each centred and as high as the picture, painted
  // over in one colour where it has a `tint`) over a ground, as a JPEG or a
  // PNG. `ground` is the colour at the heart of the plate and the one at its
  // rim.
  const plate = async (layers, { width, height, ground, type = 'image/jpeg', quality = 0.88 }) => {
    const data = await page.evaluate(
      async ({ layers, width, height, ground, type, quality }) => {
        const canvas = new OffscreenCanvas(width, height);
        const ctx = canvas.getContext('2d');
        if (ground) {
          const glow = ctx.createRadialGradient(width / 2, height * 0.46, 0, width / 2, height * 0.46, Math.hypot(width, height) * 0.56);
          glow.addColorStop(0, ground[0]);
          glow.addColorStop(1, ground[1]);
          ctx.fillStyle = glow;
          ctx.fillRect(0, 0, width, height);
        }
        ctx.imageSmoothingQuality = 'high';
        for (const { png, tint } of layers) {
          const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
          const k = height / bitmap.height;
          ctx.drawImage(bitmap, (width - bitmap.width * k) / 2, 0, bitmap.width * k, height);
          if (tint) {
            ctx.globalCompositeOperation = 'source-in';
            ctx.fillStyle = tint;
            ctx.fillRect(0, 0, width, height);
            ctx.globalCompositeOperation = 'source-over';
          }
        }
        const bytes = new Uint8Array(await (await canvas.convertToBlob({ type, quality })).arrayBuffer());
        let out = '';
        for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        return btoa(out);
      },
      { layers: layers.map((l) => ({ ...l, png: l.png.toString('base64') })), width, height, ground, type, quality }
    );
    return Buffer.from(data, 'base64');
  };

  return { page, scale, figure, figures, plate, close: () => page.close() };
}

// A guardian's portrait: how large the figure is drawn, and a cut that holds
// the widest of them.
export const PORTRAIT_SIZE = 3.4;
export const PORTRAIT = { w: 330, h: 300, y: -8, wait: 1500 };
// The ground every portrait and golem stands on: the panels' own navy, a
// little lit behind the figure.
export const NIGHT = ['#1d2a5e', '#070a1e'];
