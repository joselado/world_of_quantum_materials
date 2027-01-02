// The facts of the guide: the names, prices, powers and compatibilities of the
// game's own data tables, read without a browser, so that the web guide built in
// the deploy job says what the game of that commit says.
//
// The tables are the game's modules themselves, built by esbuild into one file.
// Phaser and the browser around them are a stand-in that answers everything with
// itself, since nothing here draws. Phaser's colours alone are the real ones, which
// the tables mix theirs with.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { GAME_DIR, tempDir } from '../lib/harness.mjs';

const MODULES = {
  M: 'data/materials', balance: 'data/balance', dex: 'data/materialdex', lore: 'data/worldLore', moveLore: 'data/moveLore', quotes: 'data/guardianQuotes',
  biomes: 'art/biomes', icons: 'art/moveIcons', overworld: 'scenes/OverworldScene', edition: 'data/edition', fib: 'ultraquantum/fibonacci',
};
// Crystals that the opening page of the edition shows in the ultraquantum state.
const IN_THE_STATE = ['Bi₂Te₃', 'Niobium', 'Nickel Oxide'];

const STAND_IN = `const __blank = function () {};
const __any = new Proxy(__blank, { get: (_, key) => (key === Symbol.toPrimitive ? () => 0 : key === 'prototype' ? __blank.prototype : __any), construct: () => ({}), apply: () => __any });`;
const standIn = {
  name: 'stand-in',
  setup(b) {
    b.onResolve({ filter: /^phaser$|\?worker/ }, ({ path: name }) => ({ path: name, namespace: 'stand-in' }));
    b.onLoad({ filter: /.*/, namespace: 'stand-in' }, ({ path: name }) => ({
      contents: name === 'phaser' ? "import Color from 'phaser/src/display/color/index.js';\nconst part = (own) => new Proxy(__any, { get: (_, key) => own[key] ?? __any[key] });\nexport default part({ Display: part({ Color }) });" : 'export default __any;',
      resolveDir: GAME_DIR,
    }));
  },
};

// { data, ultra }: what the original chapters tell, and what the part about the
// Ultraquantum edition tells. The edition adds to the tables of the original game,
// so each is read from a copy of the modules of its own.
export async function readFacts({ edition = true } = {}) {
  const { outputFiles } = await build({
    stdin: { contents: Object.entries(MODULES).map(([name, file]) => `export * as ${name} from './src/${file}';`).join('\n'), resolveDir: GAME_DIR, loader: 'ts' },
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    logLevel: 'error',
    // Node 18 has no `crypto` of its own in a module.
    banner: { js: `${STAND_IN}\nimport { webcrypto as crypto } from 'node:crypto';\nconst window = __any, document = __any, navigator = __any, localStorage = __any;` },
    define: { 'import.meta.env.DEV': 'false' },
    loader: { '.woff2': 'empty' },
    plugins: [standIn],
  });
  const dir = tempDir('qm-facts-');
  const load = async (name) => {
    const file = path.join(dir, `${name}.mjs`);
    fs.writeFileSync(file, outputFiles[0].contents);
    return import(pathToFileURL(file).href);
  };
  const data = original(await load('original'));
  onlyData(data, 'data');
  if (!edition) return { data, ultra: null };
  const game = await load('edition');
  await game.edition.switchEdition(true);
  const ultra = ultraquantum(game);
  onlyData(ultra, 'ultra');
  return { data, ultra };
}

// A fact that the stand-in has answered would be a wrong one.
function onlyData(value, name) {
  if (typeof value === 'function' || value === undefined || Number.isNaN(value)) throw new Error(`facts.mjs cannot read ${name} without the real Phaser or a browser`);
  if (value && typeof value === 'object') for (const key of Object.keys(value)) onlyData(value[key], `${name}.${key}`);
}

function original({ M, balance, dex, lore, moveLore, quotes, biomes, icons, overworld }) {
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
      colors: { skyTop: b.skyTop, path: b.path, light: b.light },
      crystals: M.WORLD_CRYSTALS[w].map((m) => m.name),
      lore: lore.worldLoreFor(w, 'brief'),
      rival: rival && {
        name: rival.name,
        typeName: M.materialTypeLabel(rival.type),
        moves: rival.moves.map((id) => M.MOVES[id].name),
        hosts: hosted(rival.type),
      },
      taunt: w < 9 ? lore.rivalTauntFor(w, 'brief') : null,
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
    guardians: overworld.OverworldScene.guardianRoster().map((g) => ({ id: g.id, name: g.name, shortName: g.shortName, world: g.world, blurb: g.blurb, color: g.labelColor, quote: quotes.guardianQuoteFor(g.id, 'detailed') })),
    statCosts: ['quantumness', 'velocity', 'correlation'].map((s) => ({ name: balance.STAT_LABELS[s], first: balance.statUpgradeCost(balance.BASE_STAT, s) })),
  };
}

function ultraquantum({ M, dex, icons, fib, moveLore }) {
  const hosted = (type) => [...M.ORDINARY_MOVE_IDS, fib.FIBONACCI_WEAVE].filter((id) => M.canHost(type, M.MOVES[id].class)).map((id) => M.MOVES[id].class);
  const crystal = (name) => {
    const m = M.findMaterialByName(name);
    return { name, title: M.materialDisplayName(m), typeName: M.materialTypeLabel(m.type), color: m.color, brief: dex.materialBlurbFor(m, 'brief'), signs: hosted(m.type) };
  };
  const weave = M.MOVES[fib.FIBONACCI_WEAVE];
  return {
    hybrids: fib.FIBONACCI_HYBRIDS.map((h) => ({ ...crystal(h.name), parent: h.parent })),
    moves: Object.fromEntries(['maelstrom', 'ultimateCataclysm', fib.FIBONACCI_WEAVE].map((id) => [id, { name: M.MOVES[id].name, power: M.MOVES[id].power }])),
    weave: { cls: weave.class, color: icons.moveIconColor(weave.class), text: moveLore.moveClassLoreFor(weave.class, 'brief') },
    states: IN_THE_STATE.map((name) => ({ name, color: M.findMaterialByName(name).color })),
  };
}
