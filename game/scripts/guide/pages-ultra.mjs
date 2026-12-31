// The part of the guide about the Ultraquantum edition, and its end in the
// sealed part at the back. The text is docs/ultraquantum.md and the second half
// of docs/storyline.md, the art is art-ultra.mjs's, and `kit` holds the parts
// that pages.mjs builds the original chapters with.

import { escape } from './markdown.mjs';
import { ATTACKS } from './art-ultra.mjs';
import { fileName } from './art.mjs';

const DOC = 'ultraquantum.md';
const STAGES = ['A golem that learns', 'A network of crystals', 'The Whole World'];
// Each part of the story under the picture that the notebook of the game has for it.
const PAINTING = {
  'The gift': 'uq-gift', 'The first time through': 'uq-end1', 'One song': 'uq-end2', 'The Lab behind the last pass': 'uq-lab', 'The Core opens': 'uq-chamber',
  'The last fight': 'uq-stage3', 'The answer': 'uq-answer', 'The first field again': 'uq-field',
};

// The screenshots are placed by hand here, each where its column has room for it.
const plain = (list) => list.filter((b) => b.kind !== 'pictures');

export function ultraPages({ docs, data, ultra, places, page, flow, blocks, shot, img, table, crystal, sign, chapter }) {
  const section = (title, options) => plain(docs.section(DOC, title, options));
  const texts = (list) => list.filter((b) => b.kind === 'text');
  const tables = (list, cls) => list.filter((b) => b.kind === 'table').map((t) => table(t, cls));
  // The short section of another doc about the edition, without its last sentence, which
  // sends the reader to the page of the edition. This part is that page.
  const elsewhere = (file) => blocks(texts(docs.section(file, 'In the Ultraquantum edition')).slice(0, 1)).replace(/\s+See <a.*(?=<\/p>)/s, '');
  // A sentence that speaks of the page of the web it stands on.
  const reworded = (html, from, to) => {
    if (!html.includes(from)) throw new Error(`the docs no longer say "${from}", which pages-ultra.mjs rewords for the book`);
    return html.replace(from, to);
  };
  // Tables across the page, with the lines between them as wide as they are.
  const across = (list) => list.map((b) => (b.kind === 'table' ? table(b, 'wide') : b.kind === 'text' ? `<p class="wide">${b.html}</p>` : blocks([b]))).join('');
  const rows = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));
  const strip = (id) => img(`art/plate-${id}.jpg`, 'painting');

  // A list with one guardian to an item, each beside its picture.
  const cards = (items, picture) => {
    const card = (html) => {
      const g = data.guardians.find(({ shortName }) => html.startsWith(`<b>${shortName}</b>`) || html.startsWith(`<b>${shortName}’s mirage</b>`));
      if (!g) throw new Error(`${DOC} has an item about no guardian: ${html.slice(0, 60)}`);
      return `<div class="who">${img(`art/${picture}-${g.world}.jpg`)}<div><small>World ${g.world}</small><p>${html}</p></div></div>`;
    };
    return rows(items.map(card), 2).map((pair) => `<div class="wide whos">${pair.join('')}</div>`).join('');
  };
  const isCards = (b) => b.kind === 'list' && b.items.length === 10;

  const signed = (classes) => classes.map((cls) => sign(cls)).join('');
  const out = [];

  // --- The opening page -----------------------------------------------------
  const [first, second] = texts(section('The Ultraquantum edition', { deep: false }));
  out.push(
    page(
      'ultra',
      `<div class="dawn">${img('art/uq-title-picture.jpg')}</div><div class="opener"><small>${chapter('ultra').tab}</small><h1>The Ultraquantum edition</h1></div><div class="states">${ultra.states.map(({ name }) => `<figure>${img(`art/uq-state-${fileName(name)}.jpg`)}<figcaption>${name}</figcaption></figure>`).join('')}</div><div class="lowtext two">${reworded(blocks([first, second]), 'This page says', 'This part says')}</div>`,
      { cls: 'full dark ultra ultraopen', side: 'left', toc: 'The Ultraquantum edition', level: 1, id: 'ultra' }
    )
  );

  // --- The ways in and the two roads ------------------------------------------
  const news = docs.section('playing.md', 'The Ultraquantum edition');
  out.push(
    flow(
      'ultra',
      `<h1 class="wide">A second road</h1>${blocks([texts(news)[0], news.find((b) => b.kind === 'list')])}${shot('uq-title.png', 'The title screen of the edition')}<h2>How to open it</h2>${blocks(section('How to open it'))}<h2>Two versions and one run</h2>${blocks(section('Two versions and one run'))}${shot('uq-world.png', 'World 1 in its ultraquantum light')}`,
      { cls: 'ultra', toc: 'How to open it', head: 'A second road', fill: ['art/uq-land-2.jpg'] }
    )
  );

  // --- The road -----------------------------------------------------------------
  const road = section('The road through an Ultraworld');
  const light = road.find((b) => b.kind === 'text' && b.text.startsWith('The light changes'));
  // The names of the Ultraworlds stand under their pictures here, so their table is not printed too.
  const names = road.find((b) => b.kind === 'table' && b.raw.length === 10);
  if (!names) throw new Error(`${DOC} has no table of the ten Ultraworlds`);
  const ultraName = Object.fromEntries(names.raw.map(([w, , name]) => [w, name]));
  const place = Object.fromEntries(places.map.map((p) => [p.world, p]));
  out.push(
    page(
      'ultra',
      `<div class="opener high"><small>The second road</small><h1>The ten Ultraworlds</h1></div><div class="map">${img('art/uq-map.png')}${Object.values(place).map((p) => `<b class="dot" style="left:${(p.x * 100).toFixed(2)}%;top:${(p.y * 100).toFixed(2)}%">${p.world}</b>`).join('')}</div><p class="underline">${light.html}</p><ol class="lights">${Object.entries(ultraName).map(([w, name]) => `<li>${img(`art/uq-small-${w}.jpg`)}<div><b class="dot">${w}</b><span>${name}</span></div></li>`).join('')}</ol>`,
      { cls: 'full dark ultra ultranight', toc: 'The ten Ultraworlds' }
    ),
    flow(
      'ultra',
      `<h1 class="wide">The road through an Ultraworld</h1>${blocks(road.filter((b) => b !== light && b.kind !== 'table').slice(0, 2))}${shot('uq-golem.png', 'A golem in the pass of World 6')}${blocks(road.filter((b) => b !== light && b.kind !== 'table').slice(2, 3))}${tables(road.filter((b) => b !== names), 'wide').join('')}${blocks(road.filter((b) => b !== light && b.kind !== 'table').slice(3))}${reworded(elsewhere('crystals.md'), 'the worlds above', 'the original worlds').replace('<p>', '<h2>The wild crystals</h2><p>')}`,
      { cls: 'ultra', toc: 'The road through an Ultraworld', head: 'The road through an Ultraworld', fill: ['art/uq-land-8.jpg'] }
    ),
    flow('ultra', `<h1 class="wide">What a win pays</h1>${blocks(section('What a win pays'))}`, { cls: 'ultra', toc: 'What a win pays', head: 'What a win pays', fill: ['art/uq-land-5.jpg'] })
  );

  // --- The meter and the state -----------------------------------------------------
  const meter = section('The meter');
  const state = section('The ultraquantum state');
  const at = state.findIndex((b) => b.kind === 'text' && b.text.startsWith('**Clouds and passives.**'));
  out.push(
    flow(
      'ultra',
      `<h1 class="wide">The meter</h1>${blocks(meter.filter((b) => b.kind !== 'table'))}${shot('uq-ordering.png', 'Three things to put in the right order')}${tables(meter).join('')}<h1 class="wide">The ultraquantum state</h1>${blocks(state.slice(0, at))}${blocks(state.slice(at)).replace(/<b>(Clouds and passives)\.<\/b>\s*/, '').replace('<p>', '<h2>Clouds and passives</h2><p>')}${shot('uq-battle.png', 'In the state, with the meter on the left and the UQ attacks on the right')}`,
      { cls: 'ultra', toc: 'The meter and the state', id: 'ultra-meter', head: 'The meter and the state', fill: ['art/uq-land-3.jpg'] }
    )
  );

  // --- The mirages ---------------------------------------------------------------
  const minds = section('The mirages');
  const list = minds.findIndex(isCards);
  out.push(
    flow('ultra', `<h1 class="wide">The mirages</h1>${blocks(minds.slice(0, list))}${shot('uq-ai-guardian.png', "Feynman's mirage holds the middle of World 7")}${cards(minds[list].items, 'uq-ai')}<div class="wide">${across(minds.slice(list + 1, list + 3))}</div>${across(minds.slice(list + 3))}`, { cls: 'ultra', toc: 'The mirages', head: 'The mirages', fill: ['art/uq-land-7.jpg'] })
  );

  // --- The offers, the attacks and the prices --------------------------------------------
  const offers = section('What each guardian offers');
  const shelf = offers.findIndex(isCards);
  const after = blocks(offers.slice(shelf + 1)).replace(/<b>Maelstrom and Cataclysm<\/b>/, 'Maelstrom and Cataclysm');
  const { weave, moves } = ultra;
  const shown = ATTACKS.map(({ id }) => `<figure>${img(`art/uq-attack-${id}.jpg`)}<figcaption>${{ higgsOscillation: 'UQ Higgs Oscillation', maelstrom: 'UQ Maelstrom', ultimateNova: 'UQ Nova', fibonacciWeave: 'UQ Fibonacci Weave' }[id]}</figcaption></figure>`).join('');
  const prices = section('Prices');
  out.push(
    flow('ultra', `<h1 class="wide">What each guardian offers</h1>${blocks(offers.slice(0, shelf))}${shot('uq-offers.png', 'The ultraquantum page of Noether')}${cards(offers[shelf].items, 'uq-guardian')}`, { cls: 'ultra', toc: 'What each guardian offers', id: 'ultra-offers', head: 'What each guardian offers', fill: ['art/uq-land-3.jpg'] }),
    flow(
      'ultra',
      `<h1 class="wide">The ultraquantum attacks</h1><div class="wide gallery">${shown}</div>${reworded(elsewhere('quasiparticles.md'), 'on this page can get an ultraquantum form there', 'that you know can get an ultraquantum form')}${after.replace('<p>', '<h2>Maelstrom and Cataclysm</h2><p>')}${shot('uq-attack.png', 'Cataclysm a moment before it strikes')}`,
      { cls: 'ultra', toc: 'The ultraquantum attacks', head: 'The ultraquantum attacks', fill: ['art/uq-land-6.jpg'] }
    ),
    flow('ultra', `<h1 class="wide">Prices</h1>${across(prices)}`, { cls: 'ultra prices-page', toc: 'Prices', id: 'ultra-prices', head: 'Prices', fill: ['art/uq-land-3.jpg'] })
  );

  // --- The ultraportals and what lies behind them ------------------------------------------
  const three = section('The three Fibonacci hybrids');
  const made = three.find((b) => b.kind === 'table' && b.raw.length === 3);
  const parts = three.filter((b) => b.kind === 'list').at(-1);
  const both = three.filter((b) => b.kind === 'list')[0];
  const words = texts(three);
  const recipe = ([name, parent, worlds]) => {
    const h = ultra.hybrids.find((x) => x.name === name);
    if (!h || h.parent !== parent) throw new Error(`${DOC} has a Fibonacci hybrid the game does not have: ${name}`);
    return `<div class="wide recipe ultrarecipe"><div class="sum"><figure>${img(crystal(parent))}<figcaption>${parent}</figcaption></figure><b>▶</b>${img(crystal(name), 'result')}</div><div><h4>${name}</h4><p class="type">${h.typeName} <span class="signs">${signed(h.signs)}</span></p><p class="taunt">The recipe lies behind the portals of ${worlds}</p><p class="fact">${escape(h.brief)}</p></div></div>`;
  };
  const moire = ultra.superMoire;
  const partCards = [[1, 3], [4, 6], [7, 10]].map(([from, to]) => `<div class="part">${strip(`uq-recipe-${from}`)}${blocks([{ kind: 'list', items: parts.items.slice(from - 1, to), raw: parts.raw.slice(from - 1, to) }])}</div>`);
  out.push(
    flow(
      'ultra',
      `<h1 class="wide">The ultraportals</h1>${blocks(section('The ultraportals'))}${shot('uq-portal.png', 'An ultraportal off the way in World 3')}<h1 class="wide" id="ultra-fibonacci">The three Fibonacci hybrids</h1>${reworded(elsewhere('hybrids.md'), 'crystals there with', 'crystals with')}${blocks(words.slice(0, 2))}${made.raw.map(recipe).join('')}<div class="wide move weave">${sign(weave.cls)}<div class="what"><h4>${moves.fibonacciWeave.name}</h4><p>${escape(weave.text)}</p></div><div class="power"><small>Power</small><b>${moves.fibonacciWeave.power}</b></div></div><div class="card moire">${img(crystal(moire.name))}<div><h4>${moire.name}</h4><p class="type">${moire.typeName}</p><p class="signs">${signed(moire.signs)}</p><p class="fact">${escape(moire.brief)}</p></div></div>${blocks([words[2], both, words[3]])}${partCards.join('')}<h1 class="wide">Ultraposition Mode</h1>${blocks(section('Ultraposition Mode').filter((b) => !b.text?.startsWith('**Everything below')))}`,
      { cls: 'ultra', toc: 'The ultraportals and the Fibonacci hybrids', id: 'ultra-portals', head: 'The ultraportals', fill: ['art/uq-land-3.jpg'] }
    )
  );
  return out;
}

// The end of the second road, behind a seal of its own.
export function ultraSealed({ docs, page, flow, blocks, shot, img, sealed }) {
  const open = { spoilers: true };
  const story = docs.section('storyline.md', 'The Ultraquantum story');
  const told = story
    .filter((b) => b.kind !== 'quote')
    .map((b) => {
      if (b.kind !== 'heading') return blocks([b]);
      if (!PAINTING[b.text]) throw new Error(`the guide has no painting for "${b.text}" of docs/storyline.md`);
      return `${img(`art/plate-${PAINTING[b.text]}.jpg`, 'painting')}<h2>${b.html}</h2>`;
    })
    .join('');
  return sealed(
    page('sealed', `${img('art/uq-pass-10.jpg', 'bleed mirror')}<div class="shade violet"></div><div class="seal"><b>Sealed</b><h1>Stop here again</h1><p>The pages behind this one tell the story of the Ultraquantum edition, who is calling, and how the second road ends.</p><p>Come back when you have walked it.</p></div>`, { cls: 'full dark nofoot', side: 'right', toc: 'The end of the second road', id: 'sealed-ultra' }),
    [flow(
      'sealed',
      `<h1 class="wide">The Ultraquantum story</h1>${told}<h1 class="wide">Behind the last pass</h1>${blocks(plain(docs.section(DOC, 'Behind the last pass', open)))}${shot('uq-ultralab.png', 'The hall of the Ultralab, with the great ring at the end')}<h1 class="wide">How the last fight works</h1><div class="wide forms">${STAGES.map((name, i) => `<figure>${img(`art/uq-stage-${i + 1}.jpg`)}<figcaption>${name}</figcaption></figure>`).join('')}</div>${blocks(plain(docs.section(DOC, 'The last fight', open)))}${shot('uq-last.png', 'The third stage, with three worlds lit in her wings')}<h2>The Ultraquantum Aura</h2>${blocks(docs.section(DOC, 'The Ultraquantum Aura', open))}`,
      { cls: 'dark night ultra', style: '--accent:#8d5cf2;', head: 'Sealed, the second road', fill: ['art/uq-house.jpg'] }
    )]
  );
}
