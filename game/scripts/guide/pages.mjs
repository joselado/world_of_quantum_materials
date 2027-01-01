// The guide's pages as HTML. A `.page` is one sheet, composed by hand; a
// `.flow` is a run of blocks that layout.js breaks into as many sheets as it
// needs. Every sentence comes from the docs (markdown.mjs), every fact from the
// game's tables (facts.mjs) and every picture from the game (art.mjs); what is
// written here is the names of the chapters and the order of things.
//
// The same sections make the web guide (web.mjs), which styles them anew. What it
// has to build in another way it passes as `medium`.

import fs from 'node:fs';
import path from 'node:path';
import { Docs, escape } from './markdown.mjs';
import { fileName, hex, ink, mix } from './art.mjs';
import { ultraPages, ultraSealed } from './pages-ultra.mjs';

export const REPO = 'https://github.com/joselado/world_of_quantum_materials';
export const PLAY = 'https://joselado.github.io/world_of_quantum_materials/';

export const CHAPTERS = [
  { id: 'start', tab: 'Start', color: '#0f8fc4' },
  { id: 'lab', tab: 'The Lab', color: '#2f62d8' },
  { id: 'battle', tab: 'Battle', color: '#d0483e' },
  { id: 'worlds', tab: 'Worlds', color: '#2e8b57' },
  { id: 'guardians', tab: 'Guardians', color: '#b7791f' },
  { id: 'moves', tab: 'Moves', color: '#c2417c' },
  { id: 'crystals', tab: 'Crystals', color: '#7446c9' },
  { id: 'hybrids', tab: 'Hybrids', color: '#0d8f86' },
  { id: 'ultra', tab: 'Ultraquantum', color: '#9a2be0' },
  { id: 'sealed', tab: 'Sealed', color: '#3a3550' },
];

// The docs the guide is made of, and where a link from one to another lands.
export const FILES = ['README.md', 'docs/playing.md', 'docs/storyline.md', 'docs/quasiparticles.md', 'docs/crystals.md', 'docs/hybrids.md', 'docs/guardians.md', 'docs/ultraquantum.md'];
const LANDING = {
  'playing.md': 'start',
  'quasiparticles.md': 'moves', 'crystals.md': 'crystals', 'hybrids.md': 'hybrids', 'guardians.md': 'guardians', 'storyline.md': 'sealed',
  'hybrids.md#hybrid-aura': 'hybrid-aura', 'storyline.md#the-ultraquantum-story': 'sealed-ultra',
  'ultraquantum.md': 'ultra', 'ultraquantum.md#what-each-guardian-offers': 'ultra-offers', 'ultraquantum.md#prices': 'ultra-prices', 'ultraquantum.md#the-three-fibonacci-hybrids': 'ultra-fibonacci',
};
// Sections that only make sense on the web page they stand on.
const NOT_PRINTED = [
  'README.md#World of Quantum Materials', 'README.md#World of Quantum Materials, Ultraquantum edition', 'README.md#Play it', 'README.md#The premise', 'README.md#How it plays', 'README.md#The Ultraquantum edition', 'README.md#Read more', 'README.md#About', 'playing.md#How to play', 'storyline.md#The story', 'storyline.md#The premise', 'storyline.md#Where to look things up',
  'quasiparticles.md#Quasiparticles & moves', 'crystals.md#Crystals', 'hybrids.md#Hybrid materials', 'guardians.md#Guardians',
  'guardians.md#In the Ultraquantum edition', 'ultraquantum.md#Where to look things up',
];

// The guide has its part about the Ultraquantum edition when the README has one.
export const hasEdition = (repo) => /^## The Ultraquantum edition$/m.test(fs.readFileSync(path.join(repo, 'README.md'), 'utf8'));
export const chaptersOf = (edition) => CHAPTERS.filter(({ id }) => edition || id !== 'ultra');

export const PAPER = {
  // A colour of the game made readable on the ground of the guide.
  tone: ink,
  accent: (color) => color,
  img: (src, cls = '', alt = '') => `<img src="${src}" class="${cls}" alt="${escape(alt)}">`,
  sign: (cls, title = '', light = false) => `<img class="sign" src="art/sign-${cls}${light ? '-light' : ''}.png" alt="${title}">`,
  table: (html) => html,
  // The name of a crystal on a card of its world.
  named: (c) => c.name,
  // A page with a seal on it, and what lies behind the seal.
  sealed: (seal, behind) => [seal, ...behind],
};

// `body` is the guide from its first chapter to its last, `front` and `back` are
// what the binding of the book adds, and `words` is what stands on its cover.
export function buildGuide({ repo, data, ultra, places, medium = PAPER }) {
  const { img, sign, tone } = medium;
  const edition = hasEdition(repo);
  const play = edition ? `${PLAY}?ultraquantum` : PLAY;
  const link = (file, anchor) => {
    if (file === 'guardians.md' && anchor) {
      const g = data.guardians.find((x) => anchor === x.name.toLowerCase().replace(/['’]/g, '').replace(/\s+/g, '-'));
      if (g) return `guardian-${g.id}`;
    }
    return LANDING[`${file}#${anchor}`] ?? LANDING[file];
  };
  const docs = new Docs(repo, FILES.filter((file) => edition || !file.endsWith('ultraquantum.md')), link);
  const playing = (title, o) => docs.section('playing.md', title, o);

  const crystal = (name) => `art/crystal-${fileName(name)}.jpg`;
  const known = (name) => {
    if (!data.crystals[name]) throw new Error(`the docs name a crystal the game does not have: ${name}`);
    return data.crystals[name];
  };
  const typeColor = (type) => tone(data.types.find((t) => t.id === type).color);
  const ordinary = Object.values(data.moves).filter((m) => m.ordinary).sort((a, b) => a.power - b.power || a.name.localeCompare(b.name));
  const signs = (ids, light) => ids.map((id) => sign(data.moves[id].cls, data.moves[id].name, light)).join('');

  const shot = (src, caption, cls = '') => `<figure class="shot ${cls}">${img(`shots/${src.replace(/\.png$/, '.jpg')}`, '', caption)}${caption ? `<figcaption>${escape(caption)}</figcaption>` : ''}</figure>`;
  const table = (t, cls = '') => medium.table(`<table class="${cls}"><thead><tr>${t.head.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${t.rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`, t, cls);
  const list = (items, cls = '') => `<ul class="${cls}">${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;
  // A list that names a price in every line is a price list.
  const isPrices = (b) => b.kind === 'list' && b.raw.some((i) => / costs .*qumatessence|is (always )?free/s.test(i)) && b.raw.every((i) => i.length < 200);
  const prices = (items) =>
    `<div class="prices"><h4>Prices</h4><ul>${items
      .map((i) => {
        const [, what, price, rest] = /^(.*?) (?:costs|is) (\d+\s+qumatessence(?: each)?|(?:always )?free)(.*)$/s.exec(i) ?? [];
        return price ? `<li><span>${what}${rest}</span><b>${price.replace(/\s+qumatessence/, '<em></em>')}</b></li>` : `<li><span>${i}</span></li>`;
      })
      .join('')}</ul></div>`;
  const blocks = (list_, { pictures = true, top = 2 } = {}) =>
    list_
      .map((b) => {
        if (b.kind === 'heading') return `<h${Math.min(4, b.level - 2 + top)}>${b.html}</h${Math.min(4, b.level - 2 + top)}>`;
        if (b.kind === 'text') return /^<i>[^<]*<\/i>$/.test(b.html) ? `<p class="closing">${b.html}</p>` : `<p>${b.html}</p>`;
        if (isPrices(b)) return prices(b.items);
        if (b.kind === 'list' && b.ordered) return b.items.map((i, n) => `<p class="item numbered"><b class="dot">${n + 1}</b>${i}</p>`).join('');
        if (b.kind === 'list') return b.items.map((i) => `<p class="item">${i}</p>`).join('');
        if (b.kind === 'table') return table(b);
        if (b.kind === 'code') return `<pre>${escape(b.text)}</pre>`;
        if (b.kind === 'quote') return `<div class="tip">${blocks(b.blocks, { pictures })}</div>`;
        if (b.kind === 'pictures') return pictures ? b.items.map((p) => shot(p.src, p.alt)).join('') : '';
        throw new Error(`no way to print a ${b.kind}`);
      })
      .join('\n');
  // What stands before the first bold name of "How it plays", the table of words, and
  // the paragraphs that open on one.
  const how = playing('How it plays');
  const wordTable = (list_) => list_.map((b) => (b.kind === 'table' ? table(b, 'wide words') : blocks([b]).replace('<p>', '<p class="wide">'))).join('');
  const part = (name) => {
    const at = how.findIndex((b) => b.kind === 'text' && b.html.startsWith(`<b>${name}.</b>`));
    if (at < 0) throw new Error(`playing.md's "How it plays" has no paragraph "${name}"`);
    let end = at + 1;
    while (end < how.length && !(how[end].kind === 'text' && /^<b>[^<]+\.<\/b>/.test(how[end].html))) end++;
    const own = how.slice(at, end);
    return `<h2>${name}</h2>${blocks([{ ...own[0], html: own[0].html.replace(/^<b>[^<]+<\/b>\s*/, '') }, ...own.slice(1)], { pictures: false })}`;
  };

  const chapter = (id) => CHAPTERS.find((c) => c.id === id);
  const page = (ch, body, { cls = '', side = '', toc = '', id = '', level = 2, style = '', head = '' } = {}) =>
    `<section class="page ${cls}" data-chapter="${ch}" ${side && `data-side="${side}"`} ${toc && `data-toc="${escape(toc)}" data-level="${level}"`} ${id && `id="${id}"`} ${head && `data-head="${escape(head)}"`} style="--accent:${medium.accent(chapter(ch)?.color ?? '#0f8fc4')};${style}">${body}</section>`;
  const flow = (ch, body, { cls = '', side = '', toc = '', id = '', level = 2, style = '', head = '', cols = 2, fill = [] } = {}) =>
    `<section class="flow ${cls}" data-chapter="${ch}" data-cols="${cols}" ${side && `data-side="${side}"`} ${toc && `data-toc="${escape(toc)}" data-level="${level}"`} ${id && `id="${id}"`} ${head && `data-head="${escape(head)}"`} data-fill="${fill.join(' ')}" style="--accent:${medium.accent(chapter(ch).color)};${style}">${body}</section>`;
  const opener = (ch, { title, words = '', picture, id = ch }) => page(ch, `${img(picture, 'bleed')}<div class="opener"><small>${chapter(ch).tab}</small><h1>${title}</h1>${words}</div>`, { cls: 'full dark', toc: title, level: 1, id });

  // The name as the title screen paints it, one word under another.
  const shine = [[0, '#fff'], [0.3, '#fff'], [0.49, '#bdf1ff'], [0.5, '#5fc6e8'], [0.8, '#a9ecff'], [1, '#e8fbff']];
  const word = (text, size, top, i) =>
    `<linearGradient id="shine${i}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${top}" y2="${top + size * 0.72}">${shine.map(([at, c]) => `<stop offset="${at}" stop-color="${c}"/>`).join('')}</linearGradient><text x="300" y="${top + size * 0.72}" font-size="${size}" fill="url(#shine${i})">${text}</text>`;
  const logo = `<svg class="logo" viewBox="-36 0 672 262" role="img" aria-label="World of Quantum Materials">${word('WORLD OF', 62, 8, 1)}${word('QUANTUM', 116, 66, 2)}${word('MATERIALS', 116, 164, 3)}</svg>`;

  // --- Cover and contents ---------------------------------------------------
  const counts = [[10, 'worlds'], [10, 'guardians']];
  const front = [
    page('', `${img('art/cover.jpg', 'bleed')}<div class="cover">${logo}<p class="official">The player’s guide</p>${edition ? '<p class="with">With the Ultraquantum edition</p>' : ''}<div class="blurbs">${counts.map(([n, what]) => `<b>${n}</b> ${what}`).join('')}</div></div>`, { cls: 'full dark nofoot' }),
    page('', `<div class="below" style="height:112mm">${img('art/land-7.jpg')}</div><div class="contents" data-part="0"></div>`, { cls: 'dark nofoot contentspage' }),
    page('', `<div class="below veiled" style="height:150mm">${img('art/away-9.jpg')}</div><div class="contents" data-part="1"></div>`, { cls: 'dark nofoot contentspage' }),
  ];
  const out = [];

  // --- Start ------------------------------------------------------------------
  out.push(
    page('start', `${img('art/land-2.jpg', 'bleed')}<div class="opener"><small>${chapter('start').tab}</small><h1>You are a quantum material</h1></div><div class="lowtext two">${blocks(docs.section('storyline.md', 'The premise'))}</div>${img('art/plate-premise.jpg', 'strip')}`, { cls: 'full dark', toc: 'The premise', level: 1, id: 'start' })
  );
  const controls = playing('Controls');
  const keys = controls.find((b) => b.kind === 'table');
  const caps = (text) => {
    const [key, ...where] = text.split(/, /);
    const names = key === 'Arrow keys' ? ['▲', '◀', '▼', '▶'] : key.split(' / ').map((k) => ({ Left: '◀', Right: '▶', Up: '▲', Down: '▼' })[k] ?? k);
    return `<span class="caps ${key === 'Arrow keys' ? 'cross' : ''}">${names.map((k) => `<kbd>${k}</kbd>`).join('')}</span>${where.length ? `<small>${where.join(', ')}</small>` : ''}`;
  };
  const keyTable = `<div class="wide keys">${keys.rows.map(([key, does]) => `<div><div class="cap">${caps(key)}</div><p>${does}</p></div>`).join('')}</div>`;
  out.push(
    flow('start', `<h1 class="wide">Play it</h1>${blocks(playing('Play it'))}`, { toc: 'Play it', head: 'Getting started', fill: [edition ? 'shots/uq-title.jpg' : 'shots/title.jpg', 'shots/hub.jpg', 'shots/overworld.jpg'] }),
    flow('start', `<h1 class="wide">Controls</h1>${keyTable}${blocks(controls.filter((b) => b.kind !== 'table' && b.html !== '<b>With the keyboard.</b>'))}`, { toc: 'Controls', head: 'Controls', fill: ['art/land-3.jpg'] }),
    flow(
      'start',
      `<h1 class="wide">How it plays</h1>${wordTable(how.slice(0, how.findIndex((b) => b.kind === 'text' && b.html.startsWith('<b>'))))}${part('Explore')}${shot('overworld.png', 'The road, with qumatessence and a wild crystal on it')}${part('Get ambushed')}${shot('encounter.png', 'A wild crystal asks before it fights')}${shot('encounter-supercon.png', 'Every world asks about its own physics')}${part('Grow')}${shot('mentor-dresselhaus.png', 'A guardian and what they offer')}${part('Face the rival')}${shot('battle-boss.png', 'A golem holds the pass')}${part('Walk back anytime')}`,
      { toc: 'How it plays', head: 'How it plays', fill: ['art/land-6.jpg'] }
    ),
    flow('start', `<h1 class="wide">Two ways to play</h1>${blocks(playing('Story Mode vs. Superposition Mode'), { pictures: false })}${shot('superposition-bloch.png', 'In Superposition Mode every world is open at once')}<h2>Tutorial</h2>${blocks(playing('Tutorial'))}`, { toc: 'The two modes', head: 'The two modes', fill: ['art/land-8.jpg'] })
  );

  // A picture with numbered places on it, and the list of playing.md that says what
  // each is. `where` finds the place of a name.
  const callouts = (picture, items, where) => {
    const rows = items.raw.map((raw, i) => {
      const name = /^\*\*([^*]+)\*\*/.exec(raw)?.[1];
      const at = where(name);
      if (!at) throw new Error(`nothing in the picture ${picture} is called "${name}"`);
      return { n: i + 1, at, html: items.items[i] };
    });
    const dots = rows.map(({ n, at }) => `<b class="dot" style="left:${(at.x * 100).toFixed(2)}%;top:${(at.y * 100).toFixed(2)}%">${n}</b>`).join('');
    return `<div class="wide callouts"><div class="screen">${img(picture)}${dots}</div><ol>${rows.map(({ n, html }) => `<li><b class="dot">${n}</b><p>${html}</p></li>`).join('')}</ol></div>`;
  };
  const corner = (b) => b && { x: b.x, y: b.y };
  const middleLeft = (b) => b && { x: b.x, y: b.y + b.h / 2 };

  // --- The Lab ------------------------------------------------------------------
  const labText = how.slice(how.findIndex((b) => b.kind === 'text' && b.html.startsWith('<b>Return to the Lab.')));
  const labDoor = Object.keys(places.lab).find((t) => t.startsWith('Enter '));
  out.push(
    flow(
      'lab',
      `<h1 class="wide">The Lab</h1><p class="lead wide">${labText[0].html.replace(/^<b>[^<]+<\/b>\s*/, '')}</p>${callouts('art/lab.jpg', labText.find((b) => b.kind === 'list'), (name) => middleLeft(places.lab[name === 'The door' ? labDoor : name]))}`,
      { toc: 'The Lab', level: 1, id: 'lab', head: 'The Lab', fill: ['shots/hub-materialdex.jpg', 'art/land-1.jpg'] }
    ),
    flow('lab', `<h1 class="wide">Settings</h1>${blocks(playing('Settings'))}`, { toc: 'Settings', head: 'Settings', fill: ['art/land-8.jpg'] })
  );

  // --- Battle -------------------------------------------------------------------
  const basics = playing('Battle basics');
  const screen = basics.find((b) => b.kind === 'list');
  const textAt = (t) => places.battle[`text:${t}`];
  const spots = { Turns: corner(places.battle.turns), Opponent: middleLeft(textAt('Uranium Ditelluride')), You: middleLeft(textAt('Silicon')), Moves: corner(places.battle.menu), 'Message line': corner(places.battle.log) };
  const cut = basics.findIndex((b) => b.kind === 'text' && b.text.startsWith('For the full mechanics'));
  const statBox = `<div class="prices"><h4>One more point at Noether’s</h4><ul>${data.statCosts.map((s) => `<li><span>${s.name}, the first point</span><b>${s.first}<em></em></b></li>`).join('')}</ul></div>`;
  out.push(
    flow(
      'battle',
      `<h1 class="wide">How a battle works</h1>${part('Battle').replace(/^<h2>[^<]*<\/h2>/, '')}${callouts('art/battle.jpg', screen, (name) => spots[name])}${blocks(basics.slice(0, cut).filter((b) => b !== screen && !b.text?.startsWith('What you see')))}${statBox}${shot('battle-mismatch.png', 'No natural defense, so the magnon lands at double damage')}${shot('battle-victory.png', 'The end of a battle, with the reward and the physics')}${shot('battle-boss.png', 'A golem has its bar across the top')}${shot('battle-analytic-move.png', 'Some moves ask a question before they land')}`,
      { toc: 'How a battle works', level: 1, id: 'battle', head: 'How a battle works', fill: ['art/pass-5.jpg'] }
    )
  );
  const hosts = docs.section('quasiparticles.md', 'Which crystal types can host which quasiparticles');
  const matrix = medium.table(`<table class="matrix wide"><thead><tr><th></th>${ordinary.map((m) => `<th>${sign(m.cls)}<span>${m.carrier}</span></th>`).join('')}</tr></thead><tbody>${[...data.types]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((t) => `<tr><th><i class="chip" style="--c:${typeColor(t.id)}"></i>${t.name}</th>${ordinary.map((m) => `<td class="${m.hosts.includes(t.id) ? 'yes' : 'no'}">${m.hosts.includes(t.id) ? '◆' : '2x'}</td>`).join('')}</tr>`)
    .join('')}</tbody></table>`, null, 'matrix wide');
  out.push(
    flow('battle', `<h1 class="wide">Who can host what</h1>${blocks([hosts[0]]).replace('<p>', '<p class="lead wide">')}<p class="wide key"><b class="yes">◆</b> the type hosts the quasiparticle, and the hit is an ordinary one <b class="no">2x</b> it cannot, and the hit lands at double damage</p>${matrix}${blocks(hosts.slice(1).filter((b) => b.kind !== 'table')).replace('<p>', '<h2>A gentle first world</h2><p>')}`, { toc: 'Who can host what', id: 'matrix', head: 'Who can host what', fill: ['art/land-1.jpg'] })
  );

  // --- The worlds ---------------------------------------------------------------
  const topics = docs.section('README.md', 'The ten worlds');
  const topicOf = (w) => topics.find((b) => b.kind === 'table').rows[w - 1].at(-1);
  const road = docs.section('storyline.md', 'The road').filter((b) => b.kind !== 'pictures');
  const map = `<div class="map">${img('art/map.png')}${places.map.map((p) => `<b class="dot" style="left:${(p.x * 100).toFixed(2)}%;top:${(p.y * 100).toFixed(2)}%">${p.world}</b>`).join('')}</div>`;
  out.push(
    page('worlds', `<div class="opener high"><small>${chapter('worlds').tab}</small><h1>The ten worlds</h1></div>${map}<ol class="route">${Object.entries(data.worlds).map(([w, x]) => `<li><a href="#world-${w}" data-ref="world-${w}" data-bare><b class="dot" style="--accent:${tone(mix(x.colors.path, x.colors.skyTop, 0.35))}">${w}</b><span><b>${x.name}</b><small>${topicOf(w)}</small></span></a></li>`).join('')}</ol>`, { cls: 'full dark night', toc: 'The ten worlds', level: 1, id: 'worlds' }),
    flow('worlds', `<h1 class="wide">The road</h1>${blocks(road)}${blocks(topics.filter((b) => b.kind === 'text').slice(0, 1)).replace('<p>', '<h2>Every world</h2><p>')}`, { toc: 'The road', head: 'The road', fill: ['art/land-4.jpg'] })
  );
  for (let w = 1; w <= 10; w++) {
    const x = data.worlds[w];
    const color = tone(mix(x.colors.path, x.colors.skyTop, 0.35));
    const paper = hex(mix(0xffffff, x.colors.path, 0.16));
    const style = `--accent:${color};--paper:${paper};`;
    docs.section('crystals.md', `World ${w}, ${topicOf(w).replace(/<[^>]+>/g, '').replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}`);
    const story = w < 10 ? docs.section('storyline.md', `${w}. ${x.name}`) : [];
    const [topic, ...told] = story.filter((b) => b.kind === 'text');
    const lore = w < 10 ? blocks(told) : `${blocks([x.lore.page1, x.lore.page2].join('\n\n').split('\n\n').map((t) => ({ kind: 'text', html: escape(t).replace(/"([^"]*)"/g, '“$1”').replace(/'/g, '’') })))}${blocks(topics.filter((b) => b.kind === 'text' && b.text.startsWith('The wild crystals of the last world')))}<p class="closing"><a class="ref" href="#sealed" data-ref="sealed">The rest of this world is in the sealed part</a></p>`;
    out.push(
      page('worlds', `<div class="hero">${img(`art/world-${w}.jpg`)}<div class="number">${w}</div><div class="name"><small>World ${w}</small><h1>${x.name}</h1><p>${w < 10 ? topic.html.replace(/<\/?i>/g, '') : topicOf(w)}</p></div></div><div class="body stack story"><div class="two">${lore}</div><div class="picture">${img(`art/plate-${w}-history.jpg`)}</div></div>`, { cls: 'world', side: 'left', toc: `${w}. ${x.name}`, id: `world-${w}`, style, head: x.name })
    );

    const list_ = x.crystals.map(known).sort((a, b) => a.typeName.localeCompare(b.typeName) || a.name.localeCompare(b.name));
    const size = list_.length <= 4 ? 'big' : list_.length <= 8 ? 'medium' : 'small';
    const card = (c) => `<div class="card" style="--c:${typeColor(c.type)}">${img(crystal(c.name))}<div><h4>${medium.named(c)}</h4><p class="type">${c.typeName}</p><p class="signs">${signs(c.moves)}</p>${size === 'small' ? '' : `<p class="fact">${escape(c.brief)}</p>`}</div></div>`;
    const guardian = data.guardians.find((g) => g.world === w);
    const golem = x.rival;
    const golemText = golem
      ? `<h3>${golem.name}</h3><p class="type">${golem.typeName}</p><p class="taunt">${escape(x.taunt.part1).replace(/"([^"]*)"/g, '“$1”').replace(/'/g, '’')}</p><p><b>It throws</b> ${golem.moves.join(' and ')}.</p><p><b>It hosts</b> ${signs(golem.hosts, true)} Everything else lands at double damage.</p>`
      : w === 9
        ? `<h3>The golem of the scars</h3>${blocks(rivals(docs).filter((b) => b.text?.startsWith('World 9’s') || b.text?.startsWith("World 9's")))}`
        : `<h3>The source of the Decoherence</h3>${blocks(topics.filter((b) => b.kind === 'text' && b.text.startsWith('The wild crystals of the last world'))).replace(/^<p>.*?(At its far end)/s, '<p>$1').replace(/ See <a.*$/s, '</p>')}`;
    out.push(
      page(
        'worlds',
        `<div class="body stack"><h2>Wild crystals</h2><div class="cards ${size}${list_.length > 12 ? ' five' : ''}">${list_.map(card).join('')}</div>${w === 9 ? `<p class="note">${docs.section('crystals.md', 'Crystals', { deep: false }).filter((b) => b.kind === 'text')[0].html.replace(/^.*?World 9 is the exception\./s, 'Not only these.')}</p>` : ''}<div class="picture">${img(w === 10 ? 'art/land-10.jpg' : `art/pass-${w}.jpg`)}</div><div class="pair"><div class="plate guard" style="--c:${tone(parseInt(guardian.color.slice(1), 16))}">${img(`art/guardian-${guardian.id}-small.jpg`)}<div><small>Guardian</small><h3>${guardian.name}</h3><p>${escape(guardian.blurb)}</p><p><a class="ref" href="#guardian-${guardian.id}" data-ref="guardian-${guardian.id}">Profile</a></p></div></div><div class="plate golem">${img(w === 10 ? 'art/world-10.jpg' : `art/golem-${w}.jpg`)}<div><small>${w === 10 ? 'At the end' : 'Golem'}</small>${golemText}</div></div></div></div>`,
        { cls: 'world', side: 'right', style, head: x.name }
      )
    );
  }
  function rivals(d) {
    return d.section('crystals.md', 'World rivals');
  }

  // --- The guardians --------------------------------------------------------------
  const circle = docs.section('guardians.md', 'Guardians', { deep: false });
  out.push(
    flow(
      'guardians',
      `<h1 class="wide">The guardians</h1><div class="wide roster">${data.guardians.map((g) => `<a href="#guardian-${g.id}" data-ref="guardian-${g.id}" data-bare style="--c:${tone(parseInt(g.color.slice(1), 16))}">${img(`art/guardian-${g.id}-small.jpg`)}<b>${g.shortName}</b><small>World ${g.world}</small></a>`).join('')}</div>${blocks(circle.filter((b) => b.kind === 'text'))}${table(circle.find((b) => b.kind === 'table'), 'wide')}`,
      { toc: 'The guardians', level: 1, id: 'guardians', head: 'The guardians', fill: ['shots/docs-guardians-lab.jpg', 'art/land-5.jpg'] }
    )
  );
  for (const g of data.guardians) {
    const own = docs.section('guardians.md', g.name).filter((b) => !(b.kind === 'heading' && b.text.endsWith('passives')));
    const c = tone(parseInt(g.color.slice(1), 16));
    const panel = own.filter((b) => b.kind === 'pictures').at(-1).items[0];
    const passives = own.find((b) => b.kind === 'table');
    const shop = g.id === 'noether' ? statBox : '';
    out.push(
      flow(
        'guardians',
        `<div class="wide profile" style="--c:${c}">${img(`art/guardian-${g.id}.jpg`)}<div><small>World ${g.world}, ${data.worlds[g.world].name}</small><h1>${g.name}</h1><p class="teach">${escape(g.blurb)}</p><blockquote>“${escape(g.quote.replace(/^"|"$/g, '')).replace(/'/g, '’')}”</blockquote></div></div>${blocks(own.filter((b) => b.kind !== 'pictures' && b.kind !== 'table'))}${shop}${passives ? table(passives, 'wide') : ''}${shot(panel.src, panel.alt)}`,
        { cls: 'guardian', toc: g.name, id: `guardian-${g.id}`, head: g.name, style: `--accent:${c};`, fill: [`art/away-${g.world}.jpg`] }
      )
    );
  }

  // --- Moves ------------------------------------------------------------------------
  const movesIntro = docs.section('quasiparticles.md', 'Quasiparticles & moves', { deep: false });
  docs.section('quasiparticles.md', 'Ordinary moves');
  const strongest = Math.max(...ordinary.map((m) => m.power));
  const moveRow = (m) =>
    `<div class="wide move" style="--c:${tone(m.color)}">${sign(m.cls)}<div class="what"><h4>${m.name}</h4><p>${escape(m.text)}</p></div><div class="power"><small>Power</small><b>${m.power}</b><i style="width:${(m.power / strongest) * 100}%"></i></div><div class="cost">${data.free.includes(m.id) ? 'yours from<br>the start' : `${m.cost}<em></em>`}</div></div>`;
  out.push(
    flow('moves', `<h1 class="wide">Quasiparticles and moves</h1>${blocks(movesIntro.filter((b) => b.kind === 'text')).replace('<p>', '<p class="lead wide">')}<h2 class="wide">Ordinary moves</h2>${ordinary.map(moveRow).join('')}<h1 class="wide">Moves beyond the list</h1>${["Landau's Analytic moves", "Skłodowska-Curie's Ultimate moves", "Kondo's clouds", 'Watching your own moves'].map((t) => `<h2>${t.replace("'", '’')}</h2>${blocks(docs.section('quasiparticles.md', t).filter((b) => !b.text?.startsWith('See ')), { pictures: false })}`).join('')}${shot('docs-quasiparticles-moves.png', 'The Moves station in the Lab')}`, { toc: 'Quasiparticles and moves', level: 1, id: 'moves', head: 'Quasiparticles and moves', fill: ['shots/battle-analytic-move.jpg'] })
  );

  // --- The Qumatex ----------------------------------------------------------------------
  const plain = Object.values(data.crystals).filter((c) => !c.hybrid);
  const entry = (c) => `<div class="entry" id="crystal-${fileName(c.name)}" style="--c:${typeColor(c.type)}">${img(crystal(c.name))}<div><h4>${c.title}</h4><p class="where">${c.worlds.length ? `World ${c.worlds.join(', ')}` : 'The crystal that you begin as'}</p><p class="signs">${signs(c.moves)}</p></div><p class="fact">${escape(c.brief)}</p></div>`;
  const byType = [...data.types].sort((a, b) => a.name.localeCompare(b.name)).map((t) => [t, plain.filter((c) => c.type === t.id).sort((a, b) => a.name.localeCompare(b.name))]).filter(([, l]) => l.length);
  const crystalsIntro = docs.section('crystals.md', 'Crystals', { deep: false }).filter((b) => b.kind === 'text');
  out.push(
    flow('crystals', `<h1 class="wide">The Qumatex</h1>${blocks(crystalsIntro).replace('<p>', '<p class="lead wide">')}${byType.map(([t, l]) => `<h3 class="typebar" style="--c:${typeColor(t.id)}">${t.name}</h3>${l.map(entry).join('')}`).join('')}`, { cols: 3, toc: 'The Qumatex', level: 1, id: 'crystals', head: 'Every crystal, by type', fill: ['shots/hub-materialdex.jpg', 'art/land-9.jpg'] }),
    flow('crystals', `<h1 class="wide">The golems</h1><div class="wide golems">${Object.entries(data.worlds).filter(([, x]) => x.rival).map(([w, x]) => `<div>${img(`art/golem-${w}.jpg`)}<small>World ${w}</small><h4>${x.rival.name}</h4><p>${x.rival.typeName}</p><p class="signs">${signs(x.rival.hosts)}</p></div>`).join('')}</div>${blocks(rivals(docs).filter((b) => b.kind === 'text' && !b.text.startsWith('See ')))}`, { toc: 'The golems', head: 'The golems', fill: ['art/land-6.jpg'] })
  );

  // --- Hybrids ------------------------------------------------------------------------------
  const recipes = docs.section('hybrids.md', 'Fusion recipes (Majorana)');
  const recipe = ([a, b, result]) => {
    const [A, B, C] = [known(a), known(b), known(result)];
    return `<div class="wide recipe" id="crystal-${fileName(C.name)}" style="--c:${typeColor(C.type)}"><div class="sum"><figure>${img(crystal(A.name))}<figcaption>${A.name}</figcaption></figure><b>+</b><figure>${img(crystal(B.name))}<figcaption>${B.name}</figcaption></figure><b>=</b>${img(crystal(C.name), 'result')}</div><div><h4>${C.title}</h4><p class="type">${C.typeName} <span class="signs">${signs(C.moves)}</span></p><p class="taunt">${escape(data.fusion[C.name] ?? '')}</p><p class="fact">${escape(C.brief)}</p></div></div>`;
  };
  const raw = recipes.find((b) => b.kind === 'table').raw;
  if (raw.length !== data.recipes.length) throw new Error(`docs/hybrids.md lists ${raw.length} recipes and the game has ${data.recipes.length}: run npm run docs`);
  out.push(
    flow('hybrids', `<h1 class="wide">Hybrid materials</h1>${blocks(docs.section('hybrids.md', 'Hybrid materials', { deep: false }).filter((b) => b.kind === 'text'))}<h2 id="hybrid-aura">Hybrid Aura</h2>${blocks(docs.section('hybrids.md', 'Hybrid Aura'))}<h2>The recipes</h2>${blocks(recipes.filter((b) => b.kind === 'text' && !b.text.startsWith('See ')))}${raw.map(recipe).join('')}`, { toc: 'Hybrid materials', level: 1, id: 'hybrids', head: 'Fusion recipes', fill: ['shots/docs-hybrids-majorana.jpg'] })
  );

  // --- The Ultraquantum edition, and its end behind the one of the original game --------------
  const kit = { docs, data, ultra, places, page, flow, blocks, shot, img, table, crystal, sign, chapter, sealed: medium.sealed };
  if (edition) out.push(...ultraPages(kit));

  // --- The sealed part ------------------------------------------------------------------------
  const last = docs.section('storyline.md', '10. The Devouring Mirror').filter((b) => b.kind !== 'pictures');
  const storyBlocks = last.filter((b) => b.kind !== 'quote');
  const forms = [['golem-10', 'The Adapted'], ['golem-model', 'The Model of You'], ['golem-quantum', 'The Quantum Adapted']];
  out.push(
    ...medium.sealed(page('sealed', `${img('art/pass-10.jpg', 'bleed mirror')}<div class="shade"></div><div class="seal"><b>Sealed</b><h1>Stop here</h1><p>The pages behind this one tell what waits at the end of the road, and how the story ends. You can only find it out once, and it is better to do it on the road.</p><p>Come back when you have beaten the last world. These pages will wait for you.</p></div>`, { cls: 'full dark nofoot', side: 'right', toc: 'The sealed part, how it ends', level: 1, id: 'sealed' }), [flow(
      'sealed',
      `<h1 class="wide">The Devouring Mirror</h1>${blocks(storyBlocks)}<div class="wide forms">${forms.map(([f, name]) => `<figure>${img(`art/${f}.jpg`)}<figcaption>${name}</figcaption></figure>`).join('')}</div><h2>How the last fight works</h2>${blocks(docs.spoilers('crystals.md'))}<h2>Bloch and the epochs</h2>${blocks(docs.spoilers('guardians.md').map((b) => (b.kind === 'list' ? { kind: 'text', html: b.items[0] } : b)))}<h1 class="wide">The ending</h1>${blocks(docs.section('storyline.md', 'The ending'))}<h1 class="wide">After the ending</h1>${blocks(docs.section('storyline.md', 'After the ending'))}`,
      { cls: 'dark night', head: 'Sealed, how it ends', side: '', fill: ['art/world-10.jpg'] }
    )]),
    ...(edition ? ultraSealed(kit) : []),
  );
  const back = [
    page('', `${img('art/world-1.jpg', 'bleed')}<div class="back">${logo}<p>${blocksText(docs)}</p><p class="url"><a href="${play}">${play.replace('https://', '')}</a></p><p class="url small"><a href="${REPO}">${REPO.replace('https://', '')}</a></p></div>`, { cls: 'full dark nofoot', side: 'left' })];
  function blocksText(d) {
    const first = d.files.get('README.md').find((b) => b.kind === 'text');
    return first.html.replace(/:(?=\s|$)/, '.').split(/(?<=[.:])\s/)[0];
  }

  const left = docs.unused(NOT_PRINTED);
  if (left.length) throw new Error(`the guide prints no page for: ${left.join(', ')}`);
  return { docs, front, body: out, back, words: { edition, logo, counts, first: blocksText(docs) } };
}
