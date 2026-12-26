// Everything the guide takes from the running game: the facts of its data
// tables (data.json) and its art as pictures. All of it is written into one
// folder, which pages.mjs then lays out, so nothing here is kept by hand.

import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { launchChrome, startGameServer } from '../lib/harness.mjs';
import { NIGHT, openStudio, PORTRAIT, PORTRAIT_SIZE } from '../lib/game-art.mjs';

// A game colour deep enough to be read, and to carry white, on paper.
export function ink(color) {
  let c = color;
  for (let i = 0; i < 24 && luminance(c) > 0.4; i++) c = mix(c, 0x10142e, 0.08);
  return hex(c);
}
const luminance = (c) => (0.299 * (c >> 16) + 0.587 * ((c >> 8) & 255) + 0.114 * (c & 255)) / 255;
export const mix = (a, b, t) => [16, 8, 0].reduce((out, s) => out | (Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t) << s), 0);
export const hex = (c) => `#${c.toString(16).padStart(6, '0')}`;
export const fileName = (name) =>
  name
    .normalize('NFKD')
    .replace(/[^\w]+/g, '-')
    .toLowerCase();

// Where a world's opening picture is taken from: how many rows the player
// has walked, or how many are left to the pass, and the dice of the map.
const VIEW = {
  1: { row: 9, seed: 11 }, 2: { row: 9, seed: 21 }, 3: { row: 10, seed: 5 }, 4: { row: 12, seed: 14 }, 5: { pit: true, seed: 2 },
  6: { row: 10, seed: 6 }, 7: { row: 12, seed: 7 }, 8: { row: 9, seed: 18 }, 9: { row: 12, seed: 9 }, 10: { row: 10, seed: 10 },
};

const COVER_WORLD = 9;

// The tables, as plain data.
async function readTables(page) {
  return page.evaluate(async () => {
    const { materials: M, mods } = window.__studio;
    const load = (p) => import(p);
    const [balance, dex, lore, moveLore, quotes, biomes, passives, icons, tutorial, story] = await Promise.all([
      load('/src/data/balance.ts'), load('/src/data/materialdex.ts'), load('/src/data/worldLore.ts'), load('/src/data/moveLore.ts'),
      load('/src/data/guardianQuotes.ts'), load('/src/art/biomes.ts'), load('/src/data/passives.ts'), load('/src/art/moveIcons.ts'),
      load('/src/data/tutorial.ts'), load('/src/data/story.ts'),
    ]);
    const registry = { get: () => undefined };
    const types = Object.keys(M.TYPE_LOOK);
    const hosted = (type) => M.ORDINARY_MOVE_IDS.filter((id) => M.canHost(type, M.MOVES[id].class));
    const worldsOf = (name) => Object.entries(M.WORLD_CRYSTALS).filter(([, list]) => list.some((m) => m.name === name)).map(([w]) => Number(w));
    const crystals = {};
    for (const m of [...M.allCrystals(), M.PLAYER_MATERIAL]) {
      crystals[m.name] = {
        name: m.name,
        title: M.materialDisplayName(m),
        type: m.type,
        typeName: M.materialTypeLabel(m.type),
        worlds: worldsOf(m.name),
        moves: hosted(m.type),
        text: dex.materialBlurb(m),
        brief: dex.materialBlurbFor(m, 'brief'),
        hybrid: M.isHybridMaterial(m.name),
        color: m.color,
      };
    }
    const worlds = {};
    for (let w = 1; w <= 10; w++) {
      const b = biomes.getBiome(w);
      const rival = w < 9 ? M.getRival(w) : null;
      worlds[w] = {
        name: M.worldName(w),
        colors: { skyTop: b.skyTop, skyBottom: b.skyBottom, ground: b.ground, path: b.path, light: b.light, hill: b.hillColor },
        crystals: M.WORLD_CRYSTALS[w].map((m) => m.name),
        lore: lore.worldLoreFor(w, 'brief'),
        rival: rival && {
          name: rival.name,
          typeName: M.materialTypeLabel(rival.type),
          type: rival.type,
          moves: rival.moves.map((id) => M.MOVES[id].name),
          hosts: hosted(rival.type),
          text: dex.materialBlurbFor(rival, 'brief'),
        },
        taunt: w < 9 ? lore.rivalTauntFor(w, 'brief') : null,
        stake: balance.battleStakeForWorld(w),
      };
    }
    const moves = Object.fromEntries(
      M.PLAYER_MOVE_IDS.map((id) => {
        const m = M.MOVES[id];
        return [id, { id, name: m.name, cls: m.class, power: m.power, carrier: M.quasiparticleLabel(m.class), text: moveLore.moveClassLoreFor(m.class, 'brief'), color: icons.moveIconColor(m.class), cost: balance.shopCost(m), ordinary: M.ORDINARY_MOVE_IDS.includes(id), hosts: types.filter((t) => m.class !== 'screening' && M.canHost(t, m.class)) }];
      })
    );
    return {
      crystals,
      worlds,
      moves,
      free: M.ORDINARY_MOVE_IDS.filter((id) => !M.SHOP_MOVE_IDS.includes(id)),
      types: types.map((t) => ({ id: t, name: M.materialTypeLabel(t), color: M.TYPE_LOOK[t].color })),
      recipes: Object.values(crystals).filter((c) => c.hybrid).map((c) => c.name),
      fusion: dex.HYBRID_FUSION_LORE,
      guardians: mods.overworld.OverworldScene.guardianRoster().map((g) => ({ id: g.id, name: g.name, shortName: g.shortName, world: g.world, blurb: g.blurb, color: g.labelColor, quote: quotes.guardianQuoteFor(g.id, false, 'detailed'), short: quotes.guardianQuoteFor(g.id, false, 'brief') })),
      tips: tutorial.TUTORIAL_TIPS,
      finale: { stages: story.FINALE_STAGES, lines: story },
      statCosts: ['quantumness', 'velocity', 'correlation'].map((s) => ({ name: balance.STAT_LABELS[s], first: balance.statUpgradeCost(balance.BASE_STAT, s), tenth: balance.statUpgradeCost(10, s) })),
    };
  });
}

// A world or the Lab or a fight in the studio page, one frame of it as JPEG.
async function openScenes(studio) {
  const { page } = studio;
  await page.evaluate(async () => {
    const S = window.__studio;
    const { g, materials: M } = S;
    const tut = await import('/src/data/tutorial.ts');
    const { isArena } = await import('/src/art/attackFx.ts');
    const mats = (names) => names.map((n) => { const m = M.findMaterialByName(n); return { name: m.name, type: m.type }; });
    const defeated = mats(['Nickel Oxide', 'Iron', 'Graphene', 'Bi₂Te₃', 'Aluminum', 'HgTe', 'CdTe']);
    const save = {
      superpositionMode: false, playerForm: null, playerStats: { ...M.DEFAULT_STATS }, qumatessence: 1250,
      defeatedMaterials: defeated, discoveredMaterials: defeated, visitedWorlds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      metGuardians: S.mods.overworld.OverworldScene.guardianRoster().map((r) => r.id),
      tutorialTipsSeen: Object.keys(tut.TUTORIAL_TIPS), worldLoreSeen: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      unlockedMoves: ['thermalFluctuation', 'tunnelStrike', 'magneticField'], andersonDopant: 'Iron', andersonUnlockedHosts: ['Iron'],
      passivesUnlocked: ['fractionalGuard'], passiveSlotsByOwner: { franklin: 1 }, activePassivesByOwner: { franklin: [] },
      kondoActiveMove: null, moveLevels: {}, moveClassTuning: {}, ultimateClassesUnlocked: {},
    };
    S.start = (key, data, { seed = 1, dopant = true } = {}) => {
      window.__studioClock.seed(seed);
      for (const [k, v] of Object.entries(save)) g.registry.set(k, v);
      if (!dopant) g.registry.set('andersonDopant', null);
      for (const k of ['Title', 'Hub', 'Overworld', 'Battle', 'Studio']) if (g.scene.isActive(k) || g.scene.isPaused(k) || g.scene.isSleeping(k)) g.scene.stop(k);
      g.scene.start(key, data);
      S.run(300);
      return g.scene.getScene(key);
    };
    // The land and the figures alone.
    S.clean = (scene) => {
      const main = scene.cameras.main;
      const interfaceOf = scene.scene.key === 'Battle' ? (o) => !isArena(o) : (o) => o.type === 'Text' || (o.depth >= 50 && o !== scene.player);
      for (const o of scene.children.list) if (interfaceOf(o)) main.ignore(o);
      for (const cam of scene.cameras.cameras) if (cam !== main) cam.setVisible(false);
      S.step(0);
    };
    S.bounds = (o) => {
      const b = o.getBounds();
      return { x: b.x / 854, y: b.y / 480, w: b.width / 854, h: b.height / 480 };
    };
  });
  const shot = (clip, quality = 78) => page.screenshot({ type: 'jpeg', quality, clip });
  return { page, shot };
}

export async function exportArt(dir, { log = console.log } = {}) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const put = (name, data) => fs.writeFileSync(path.join(dir, name), data);
  const server = await startGameServer({ log });
  const { browser, drawnBy } = await launchChrome(puppeteer);
  log(`Drawn by: ${drawnBy}`);
  try {
    const studio = await openStudio(browser, `${server.url}?renderer=webgl`, { scale: 3 });
    const errors = [];
    studio.page.on('pageerror', (e) => errors.push(e.message));
    const data = await readTables(studio.page);
    const plate = async (name, layers, w, h, ground = NIGHT, quality = 0.86) => put(`${name}.jpg`, await studio.plate(layers, { width: w, height: h, ground, quality }));
    const cutout = async (name, png, w, h) => put(`${name}.png`, await studio.plate([{ png }], { width: w, height: h, type: 'image/png' }));

    // Crystals, each on a plate lit in its own colour.
    const tone = (c, k) => hex(mix(0x0a0e26, c, k));
    for (const hybrid of [false, true]) {
      const some = Object.values(data.crystals).filter((c) => c.hybrid === hybrid);
      const pngs = await studio.figures('crystal', some.map((c) => ({ name: c.name, px: 92 })), hybrid ? { w: 206, h: 206 } : { w: 184, h: 184, y: -5 });
      for (const [i, c] of some.entries()) await plate(`crystal-${fileName(c.name)}`, [{ png: pngs[i] }], 460, 340, [tone(c.color, 0.42), tone(c.color, 0.08)]);
    }
    log(`  ${Object.keys(data.crystals).length} crystals`);

    // Guardians and golems.
    for (const g of data.guardians) {
      const png = await studio.figure('guardian', { id: g.id, px: PORTRAIT_SIZE }, PORTRAIT);
      const c = parseInt(g.color.slice(1), 16);
      await plate(`guardian-${g.id}`, [{ png }], 990, 900, [tone(c, 0.24), '#070a1e']);
      await plate(`guardian-${g.id}-small`, [{ png }], 330, 300, [tone(c, 0.24), '#070a1e']);
    }
    const GOLEM = { w: 300, h: 262, y: -8, wait: 1500 };
    for (let w = 1; w <= 9; w++) {
      const png = await studio.figure('golem', { world: w, px: 100 }, GOLEM);
      await plate(`golem-${w}`, [{ png }], 900, 786, [tone(data.worlds[w].colors.light, 0.3), '#070a1e']);
    }
    await plate('golem-10', [{ png: await studio.figure('golem', { name: 'Silicon', px: 100, learned: data.crystals.Silicon.color }, { ...GOLEM, w: 320 }) }], 900, 786);
    await plate('golem-model', [{ png: await studio.figure('model', { name: 'Silicon', px: 62 }, { w: 300, h: 262, y: 0 }) }], 900, 786);
    await plate('golem-quantum', [{ png: await studio.figure('quantum', { name: 'Bi₂Te₃', px: 66 }, { w: 300, h: 262, wait: 2600 }) }], 900, 786);
    log('  guardians and golems');

    // The signs of the quasiparticles, dark enough for paper, and light for a
    // dark plate.
    const classColor = Object.fromEntries(Object.values(data.moves).map((m) => [m.cls, m.color]));
    const classes = Object.keys(classColor);
    const signs = await studio.figures('sign', classes.map((cls) => ({ cls, px: 40 })), { w: 46, h: 46 });
    for (const [i, cls] of classes.entries()) for (const [name, tint] of [[`sign-${cls}`, ink(classColor[cls])], [`sign-${cls}-light`, '#ffd65c']]) put(`${name}.png`, await studio.plate([{ png: signs[i], tint }], { width: 96, height: 96, type: 'image/png' }));
    await cutout('map', await studio.figure('map', { width: 800, height: 420, unmarked: true }, { w: 840, h: 440 }), 1500, 786);
    data.map = await studio.page.evaluate(async () => {
      const { container, markers, width, height } = window.__studio.plates && (await import('/src/art/qumatuomiMap.ts')).buildQumatuomiMap(window.__studio.studioScene, { width: 800, height: 420, discoveredWorlds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] });
      const places = markers.map(({ world, marker }) => ({ world, x: (marker.x + 420) / 840, y: (marker.y + 220) / 440 }));
      container.destroy(true);
      return { places, width, height };
    });
    const plates = (await studio.page.evaluate(() => window.__studio.plates.storyPlateIds())).filter((id) => !/^[1-9]-/.test(id) || /-history$/.test(id));
    data.plates = plates;
    const paintings = await studio.figures('plate', plates.map((id) => ({ id })), { w: 440, h: 104 });
    for (const [i, id] of plates.entries()) await plate(`plate-${id}`, [{ png: paintings[i] }], 1100, 260, ['#0b0f2a', '#0b0f2a']);
    log(`  signs, map and ${plates.length} paintings`);

    // The land of every world, and its golem in the pass.
    const { page, shot } = await openScenes(studio);
    const look = (w, { row = 0, pit = false, seed }, player = true) =>
      page.evaluate(
        ({ w, row, pit, seed, player }) => {
          const S = window.__studio;
          const s = S.start('Overworld', { world: w }, { seed, dopant: false });
          const stand = (x, y) => {
            const free = s['walkable'][y];
            let at = x;
            for (let d = 0; d < free.length && !free[at]; d++) at = x + (d % 2 ? -1 : 1) * Math.ceil(d / 2);
            s['playerTile'] = { x: at, y };
            Object.assign(s['camPos'], { x: at, y });
          };
          S.stand = stand;
          const core = pit && [...s['featureCores']].sort((a, b) => b.y - a.y)[0];
          if (core) stand(core.x, core.y + core.radius + 4);
          else stand(s['playerTile'].x, s['playerTile'].y - row);
          S.run(400);
          S.clean(s);
          if (!player) s.cameras.main.ignore(s['player']);
          S.step(0);
          S.scene = s;
        },
        { w, row, pit, seed, player }
      );
    const land = async (name) => plate(name, [{ png: await page.screenshot({ type: 'png' }) }], 1760, 990, NIGHT, 0.78);
    for (let w = 1; w <= 10; w++) {
      // Two more views of each world: one on the road, and the land alone.
      await look(w, { row: 6, seed: 40 + w });
      await land(`away-${w}`);
      await look(w, { row: 13, seed: 70 + w }, false);
      await land(`land-${w}`);
      await look(w, VIEW[w]);
      put(`world-${w}.jpg`, await shot({ x: 107, y: 0, width: 640, height: 480 }, 82));
      await page.evaluate(() => {
        const S = window.__studio;
        const goal = S.scene['goalTile'];
        S.stand(goal.x, goal.y + 4);
        S.run(400);
        S.clean(S.scene);
      });
      await land(`pass-${w}`);
      // The cover is one of them from closer by, cut tall.
      if (w === COVER_WORLD) {
        await page.evaluate(() => {
          const S = window.__studio;
          const goal = S.scene['goalTile'];
          S.stand(goal.x, goal.y + 3);
          S.run(400);
          S.clean(S.scene);
        });
        put('cover.jpg', await shot({ x: 260, y: 0, width: 334, height: 472 }, 90));
      }
    }
    log('  ten landscapes');

    // The Lab and a fight whole, with the places a caption points at.
    data.lab = await page.evaluate(() => {
      const S = window.__studio;
      const s = S.start('Hub', {}, { seed: 3 });
      S.run(1200);
      const at = {};
      (function walk(list) {
        for (const o of list) {
          if (typeof o.text === 'string' && o.text && o.visible) at[o.text] ??= S.bounds(o);
          if (o.list) walk(o.list);
        }
      })(s.children.list);
      return at;
    });
    put('lab.jpg', await shot(undefined, 88));
    data.battle = await page.evaluate(() => {
      const S = window.__studio;
      const M = S.materials;
      const world = S.start('Overworld', { world: 5 }, { seed: 2 });
      world['startBattle'](M.findMaterialByName('Uranium Ditelluride'), 1, false);
      S.run(4500);
      const b = S.g.scene.getScene('Battle');
      const at = {};
      const add = (name, o) => o && (at[name] = S.bounds(o));
      add('menu', b['moveMenu']);
      add('log', b['logText']);
      add('turns', b['turnPreviewRow']);
      add('player', b['playerCrystal']);
      add('opponent', b['opponentCrystal']);
      (function walk(list) {
        for (const o of list) {
          if (typeof o.text === 'string' && o.text && o.visible) at[`text:${o.text}`] ??= S.bounds(o);
          if (o.list) walk(o.list);
        }
      })(b.children.list);
      return at;
    });
    put('battle.jpg', await shot(undefined, 88));
    put('data.json', JSON.stringify(data, null, 1));
    if (errors.length) throw new Error(`the game reported: ${errors.join('; ')}`);
  } finally {
    await browser.close();
    await server.close();
  }
}
