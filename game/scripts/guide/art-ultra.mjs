// What the guide shows of the Ultraquantum edition: its data and its art, taken
// from a page of the running game that is loaded with `?ultraquantum`, apart from
// the page of the original game (art.mjs), whose tables the edition adds to.
//
// The pictures go into the same folder with names that begin with `uq-`, and the
// facts into ultra.json.

import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { launchChrome, startGameServer } from '../lib/harness.mjs';
import { openStudio, PORTRAIT, PORTRAIT_SIZE } from '../lib/game-art.mjs';
import { fileName, hex, ink, mix } from './art.mjs';

const TEN = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
// The violet that a plate of the edition is lit with.
const DUSK = ['#3b2f8f', '#0d0a30'];
// Crystals in the ultraquantum state, for the opening page.
const IN_THE_STATE = ['Bi₂Te₃', 'Niobium', 'Nickel Oxide'];
// The attacks that are shown in the moment they strike: who throws it at whom in the
// arena of which world, the quasiparticle it carries where it carries any, and how many
// milliseconds after it was thrown.
export const ATTACKS = [
  { id: 'higgsOscillation', world: 3, foe: 'Graphene', at: 1500 },
  { id: 'maelstrom', carries: 'phonon', world: 4, foe: 'Bismuthene', at: 2700 },
  { id: 'ultimateNova', carries: 'electron', world: 2, foe: 'Aluminum', at: 2700 },
  { id: 'fibonacciWeave', form: 'Fibonacci Twisted MoTe₂', world: 1, foe: 'Iron', at: 3600 },
];

async function readTables(page) {
  return page.evaluate(async (states) => {
    const M = window.__studio.materials;
    const load = (p) => import(p);
    const [dex, icons, fib, lore] = await Promise.all([load('/src/data/materialdex.ts'), load('/src/art/moveIcons.ts'), load('/src/ultraquantum/fibonacci.ts'), load('/src/data/moveLore.ts')]);
    const hosted = (type) => [...M.ORDINARY_MOVE_IDS, fib.FIBONACCI_WEAVE].filter((id) => M.canHost(type, M.MOVES[id].class)).map((id) => M.MOVES[id].class);
    const crystal = (name) => {
      const m = M.findMaterialByName(name);
      return { name, title: M.materialDisplayName(m), typeName: M.materialTypeLabel(m.type), color: m.color, brief: dex.materialBlurbFor(m, 'brief'), signs: hosted(m.type) };
    };
    return {
      superMoire: crystal(fib.SUPER_MOIRE),
      hybrids: fib.FIBONACCI_HYBRIDS.map((h) => ({ ...crystal(h.name), parent: h.parent })),
      moves: Object.fromEntries(['maelstrom', 'ultimateCataclysm', fib.FIBONACCI_WEAVE].map((id) => [id, { name: M.MOVES[id].name, power: M.MOVES[id].power }])),
      weave: { cls: M.MOVES[fib.FIBONACCI_WEAVE].class, color: icons.moveIconColor(M.MOVES[fib.FIBONACCI_WEAVE].class), text: lore.moveClassLoreFor(M.MOVES[fib.FIBONACCI_WEAVE].class, 'brief') },
      states: states.map((name) => ({ name, color: M.findMaterialByName(name).color })),
    };
  }, IN_THE_STATE);
}

// The figures of the edition, beside the ones that game-art.mjs draws.
async function addFigures(page) {
  await page.evaluate(async () => {
    const S = window.__studio;
    const load = (p) => import(p);
    const [whirl, ai, map, look] = await Promise.all([load('/src/ultraquantum/whirl.ts'), load('/src/ultraquantum/aiGuardian.ts'), load('/src/art/qumatuomiMap.ts'), load('/src/ultraquantum/mapLook.ts')]);
    const roster = S.mods.overworld.OverworldScene.guardianRoster();
    S.draw.state = (scene, what) => {
      const crystal = S.draw.crystal(scene, what);
      whirl.addWhirl(scene, crystal, S.materials.findMaterialByName(what.name).color, what.px, false);
      return crystal;
    };
    S.draw.ai = (scene, { world, px }) => ai.makeAiGuardian(scene, world, px);
    S.draw.halo = (scene, { world, px }) => {
      S.g.registry.set('ultraquantum', { opened: [world] });
      return ai.guardianForm(scene, roster.find((g) => g.world === world).avatar, px);
    };
    S.draw.ultramap = (scene, { width, height }) => {
      const { container } = map.buildQumatuomiMap(scene, { width, height, unmarked: true, discoveredWorlds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], look: look.quantumMap() });
      return container;
    };
  });
}

// The scenes of the edition, in the hands of the script: the loop sleeps, and `run`
// goes on by hand, with a real frame after each step for what the game loads and paints
// in between.
export function ultraScenes(page) {
  const run = (ms) =>
    page.evaluate(async (ms) => {
      for (let t = 0; t < ms; t += 1000 / 30) {
        window.__studio.step(1000 / 30);
        await new Promise((r) => requestAnimationFrame(r));
      }
    }, ms);
  const until = async (what, fn, arg = null, ms = 40000) => {
    for (let t = 0; t < ms; t += 100) {
      if (await page.evaluate(fn, arg)) return;
      await run(100);
    }
    throw new Error(`guide: ${what} never came`);
  };
  // The save of a run that has finished the original game, with `progress` in the edition.
  const begin = (seed, progress = {}, fields = {}) =>
    page.evaluate(
      async ({ seed, progress, fields }) => {
        const [{ finishedOriginal }, { noteTold }] = await Promise.all([import('/src/ultraquantum/start.ts'), import('/src/ultraquantum/story.ts')]);
        window.__studioClock.seed(seed);
        const { registry } = window.__game;
        registry.remove('mapState');
        const ten = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
        for (const [key, value] of Object.entries({ ...finishedOriginal(), storyScreensEnabled: false, playerHp: 0, ...fields })) registry.set(key, value);
        const told = ['gift', 'lab', 'chamber', 'before', 'stage2', 'stage3', ...ten.map((w) => `origin${w}`), ...ten.flatMap((w) => [1, 2, 3].map((e) => noteTold(w, e)))];
        registry.set('ultraquantum', { ...registry.get('ultraquantum'), walking: true, opened: ten, told, ...progress });
      },
      { seed, progress, fields }
    );
  const start = async (key, data) => {
    await page.evaluate(
      ({ key, data }) => {
        window.__studio.stopAll();
        window.__game.scene.stop('Studio');
        window.__game.scene.start(key, data);
      },
      { key, data }
    );
    await until(key, (key) => window.__game.scene.isActive(key), key);
    await run(500);
  };
  // The nearest ground to a place of the land, and the land alone in the picture.
  const stand = async (place, [dx, dy], ms = 900) => {
    await page.evaluate(
      ({ place, dx, dy }) => {
        const s = window.__game.scene.getScene('Overworld');
        if (s['dialogueActive']) s['closeDialogue']();
        const at = typeof place === 'string' ? s[place] : place;
        const y = at.y + dy;
        const x = s['walkable'][y].flatMap((ground, x) => (ground ? [x] : [])).sort((a, b) => Math.abs(a - at.x - dx) - Math.abs(b - at.x - dx))[0];
        s['playerTile'] = { x, y };
        Object.assign(s['camPos'], { x, y });
      },
      { place, dx, dy }
    );
    await run(ms);
  };
  // The land or the arena without its interface.
  const clean = (key) =>
    page.evaluate(async (key) => {
      const { isArena } = await import('/src/art/attackFx.ts');
      const s = window.__game.scene.getScene(key);
      const main = s.cameras.main;
      const hide = key === 'Battle' ? (o) => !isArena(o) : (o) => o.type === 'Text' || (o.depth >= 50 && o !== s.player);
      for (const o of s.children.list) if (hide(o)) main.ignore(o);
      for (const cam of s.cameras.cameras) if (cam !== main) cam.setVisible(false);
      window.__studio.step(0);
    }, key);
  const myTurn = () =>
    until('the turn', () => {
      const s = window.__game.scene.getScene('Battle');
      return s.scene.isActive() && !s['turnLock'] && s['moveMenu']?.visible;
    });
  const fight = async (world, name) => {
    await page.evaluate(
      ({ world, name }) => {
        const wild = window.__studio.materials.findMaterialByName(name);
        window.__studio.stopAll();
        window.__game.scene.start('Battle', { wild, world, attackMultiplier: 1, isRival: false, ultraquantum: true, light: 'own' });
      },
      { world, name }
    );
    await run(600);
    await myTurn();
  };
  const enterState = async () => {
    await page.evaluate(() => window.__game.scene.getScene('Battle')['uq'].toggle());
    await run(2600);
  };
  return { run, until, begin, start, stand, clean, myTurn, fight, enterState };
}

export async function throwAttack(scenes, page, { id, carries, form, world, foe }, seed) {
  await scenes.begin(
    seed,
    { coherence: 100, meter: 1000, upgraded: [carries ? `${id} ${carries}` : id] },
    {
      ...(form ? { playerForm: await page.evaluate((name) => window.__studio.materials.findMaterialByName(name), form) } : {}),
      moveClassTuning: carries ? { [id]: carries } : {},
      unlockedMoves: ['thermalFluctuation', id],
      moveLevels: {},
      ultimateClassesUnlocked: { [id]: [carries] },
    }
  );
  await scenes.fight(world, foe);
  await scenes.enterState();
  await page.evaluate((id) => window.__game.scene.getScene('Battle')['playerAttack'](id, 1, true), id);
}

export async function exportUltraArt(dir, { log = console.log } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const put = (name, data) => fs.writeFileSync(path.join(dir, name), data);
  const server = await startGameServer({ log });
  const { browser } = await launchChrome(puppeteer);
  try {
    const studio = await openStudio(browser, `${server.url}?ultraquantum&renderer=webgl`, { scale: 3 });
    const { page } = studio;
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await addFigures(page);
    const data = await readTables(page);
    const plate = async (name, png, w, h, ground, quality = 0.84) => put(`${name}.jpg`, await studio.plate([{ png }], { width: w, height: h, ground, quality }));
    const cutout = async (name, png, w, h) => put(`${name}.png`, await studio.plate([{ png }], { width: w, height: h, type: 'image/png' }));
    const tone = (c, k) => hex(mix(0x16104a, c, k));

    // Crystals in the state, the four crystals that only the edition has, and the ten guardians
    // in both of their forms.
    const box = { w: 264, h: 300, y: -70, wait: 1300 };
    for (const [i, png] of (await studio.figures('state', data.states.map(({ name }) => ({ name, px: 55 })), box)).entries())
      await plate(`uq-state-${fileName(data.states[i].name)}`, png, 528, 600, [tone(data.states[i].color, 0.4), DUSK[1]]);
    const own = [data.superMoire, ...data.hybrids];
    for (const [i, png] of (await studio.figures('crystal', own.map(({ name }) => ({ name, px: 92 })), { w: 206, h: 206 })).entries())
      await plate(`crystal-${fileName(own[i].name)}`, png, 460, 340, [tone(own[i].color, 0.42), tone(own[i].color, 0.08)]);
    for (const world of TEN) {
      await plate(`uq-ai-${world}`, await studio.figure('ai', { world, px: PORTRAIT_SIZE }, PORTRAIT), 396, 360, DUSK);
      await plate(`uq-guardian-${world}`, await studio.figure('halo', { world, px: PORTRAIT_SIZE }, PORTRAIT), 330, 300, DUSK);
    }
    const weave = (await studio.figure('sign', { cls: data.weave.cls, px: 40 }, { w: 46, h: 46 }));
    put(`sign-${data.weave.cls}.png`, await studio.plate([{ png: weave, tint: ink(data.weave.color) }], { width: 96, height: 96, type: 'image/png' }));
    await cutout('uq-map', await studio.figure('ultramap', { width: 800, height: 420 }, { w: 840, h: 440 }), 1240, 650);
    log('  the figures of the edition');

    const plates = ['uq-gift', 'uq-end1', 'uq-end2', 'uq-lab', 'uq-chamber', 'uq-stage2', 'uq-stage3', 'uq-answer', 'uq-field', 'uq-recipe-1', 'uq-recipe-4', 'uq-recipe-7'];
    for (const [i, png] of (await studio.figures('plate', plates.map((id) => ({ id })), { w: 440, h: 104 })).entries()) await plate(`plate-${plates[i]}`, png, 1000, 236, ['#0b0f2a', '#0b0f2a'], 0.8);

    const scenes = ultraScenes(page);
    const { begin, start, stand, clean, run, until, myTurn } = scenes;
    const picture = async (name, w, h, quality = 0.76) => plate(name, await page.screenshot({ type: 'png' }), w, h, undefined, quality);
    const none = { rivalDefeated: {} };

    // The picture of the title screen, without its name and its buttons.
    await start('Title');
    await run(1500);
    await page.evaluate(() => {
      const s = window.__game.scene.getScene('Title');
      const picture = new Set([...s['backdrop'], s['starsG']]);
      for (const o of s.children.list) if (!picture.has(o)) o.setVisible(false);
      window.__studio.step(0);
    });
    await picture('uq-title-picture', 1700, 956, 0.8);

    // The ten worlds in their light, each in a small picture, and a few whole.
    for (const world of TEN) {
      await begin(300 + world, {}, none);
      await start('Overworld', { world, regenerate: true });
      const { rows } = await page.evaluate(() => ({ rows: window.__game.scene.getScene('Overworld')['playerTile'].y }));
      await stand({ x: await page.evaluate(() => window.__game.scene.getScene('Overworld')['playerTile'].x), y: rows }, [0, -6]);
      await clean('Overworld');
      await picture(`uq-small-${world}`, 640, 360, 0.8);
      if ([2, 3, 5, 6, 7, 8].includes(world)) await picture(`uq-land-${world}`, 1500, 844);
      if (world === 10) {
        await stand('goalTile', [0, 4]);
        await clean('Overworld');
        await picture('uq-pass-10', 1500, 844);
      }
    }
    log('  the ten Ultraworlds');

    for (const [i, attack] of ATTACKS.entries()) {
      await throwAttack(scenes, page, attack, 500 + i);
      await run(attack.at);
      await clean('Battle');
      await picture(`uq-attack-${attack.id}`, 960, 540, 0.8);
    }
    log('  the attacks');

    // The Ultralab from outside, and the three stages of the last fight.
    const atTheEnd = { epoch: 3, unlocked: 3, passed: TEN };
    await begin(601, { ...atTheEnd, fallen: [] });
    await page.evaluate(async () => (await import('/src/ultraquantum/lab.ts')).openLastLab(window.__game.scene.getScenes(true)[0]));
    await until('the Ultralab', () => window.__game.scene.isActive('Overworld') && !!window.__game.scene.getScene('Overworld')['lab']);
    await run(4000);
    await clean('Overworld');
    await picture('uq-house', 1500, 844);

    await begin(701, { ...atTheEnd, coherence: 60, meter: 640, fallen: TEN, upgraded: ['tunnelStrike'] }, { playerStats: { quantumness: 78, velocity: 78, correlation: 78 } });
    await page.evaluate(async () => (await import('/src/ultraquantum/lab.ts')).startLastFight(window.__game.scene.getScenes(true)[0]));
    await until('the last fight', () => window.__game.scene.isActive('Battle'));
    for (const stage of [1, 2, 3]) {
      await myTurn();
      await run(800);
      await clean('Battle');
      await picture(`uq-stage-${stage}`, 960, 540, 0.8);
      if (stage === 3) break;
      await page.evaluate(() => {
        const s = window.__game.scene.getScene('Battle');
        s['opponentHp'] = 1;
        s['playerHp'] = s['playerMaxHp'];
        s['playerAttack']('tunnelStrike', 1, false);
      });
      await until(`stage ${stage + 1}`, (stage) => window.__game.scene.getScene('Battle')['uq'].last.stage === stage, stage + 1);
    }
    log('  the end of the road');
    put('ultra.json', JSON.stringify(data, null, 1));
    if (errors.length) throw new Error(`the game reported: ${errors.join('; ')}`);
  } finally {
    await browser.close();
    await server.close();
  }
}
