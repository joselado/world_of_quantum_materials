// The web guide: the sections of the book (pages.mjs) as one page to read on a
// phone, a tablet or a computer. No sentence of the game or its rules is written
// here, only the words of the page itself, such as the names of its buttons.
//
// The page stands in the folder /guide/ beside the game and asks for nothing
// outside of it. What it is about follows README.md as the book does: without its
// section on the Ultraquantum edition the page has no word and no picture of it
// (`check` below).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fileName, glow } from './art.mjs';
import { escape } from './markdown.mjs';
import { buildGuide, CHAPTERS, PLAY, REPO } from './pages.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FONTS = path.join(HERE, '..', '..', 'src', 'ui', 'fonts');
export const PICTURES = path.join(HERE, 'pictures');
export const PDF = 'guide.pdf';
const MAX_MB = 15;

// The landscape at the head of a chapter that has none of its own in the book.
const BANNERS = { 'Play it': 'art/land-7.jpg', moves: 'art/away-6.jpg', hybrids: 'art/away-10.jpg', crystals: 'art/land-9.jpg' };
const HERO = { tall: 'art/cover.jpg', wide: 'art/pass-9.jpg' };
const ICON = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path fill="#3fb8d8" d="M16 2l14 14-14 14L2 16z"/><path fill="#8fe6f5" d="M16 2l14 14H16z"/><path fill="#64d2ea" d="M16 2L2 16h14z"/></svg>')}`;

const plain = (html) => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&');
const slug = (html) =>
  plain(html)
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
const number = (color) => (typeof color === 'string' ? parseInt(color.slice(1), 16) : color);

const WEB = {
  tone: (color) => glow(number(color)),
  accent: (color) => glow(number(color)),
  img: (src, cls = '', alt = '') => `<img src="${src}"${cls && ` class="${cls}"`} alt="${escape(alt)}">`,
  sign: (cls, title = '') => `<img src="art/sign-${cls}-glow.png" class="sign" alt="${title}">`,
  named: (c) => `<a href="#crystal-${fileName(c.name)}">${c.name}</a>`,
  // Every table can be scrolled in itself. One that is wider than a phone becomes
  // a list of cards there, where each cell carries the name of its column.
  table: (html, t, cls) => {
    const wordy = t && t.head.reduce((sum, _, i) => sum + Math.max(...t.rows.map((row) => plain(row[i]).length)), 0) > 44;
    if (wordy) html = html.replace(/<tr>((?:<td>.*?<\/td>)+)<\/tr>/g, (_, cells) => { let i = 0; return `<tr>${cells.replace(/<td>(\d*)/g, (__, n) => `<td${n && !i ? ' class="count"' : ''} data-label="${escape(plain(t.head[i++]))}">${n}`)}</tr>`; });
    return `<div class="table ${cls}${wordy ? ' wordy' : ''}" role="region" tabindex="0" aria-label="A table${t ? ` of ${escape(plain(t.head.filter(Boolean).join(', ')))}` : ''}">${html}</div>`;
  },
  sealed: (seal, behind) => {
    const from = 'The pages behind this one tell';
    if (!seal.includes(from)) throw new Error(`the seal no longer says "${from}", which web.mjs rewords for the page`);
    return [seal.replace(from, 'This part tells'), `<details class="behind"><summary><span>Break the seal and read on</span></summary>${behind.join('\n')}</details>`];
  },
};

// What a picture shows, for a reader who cannot see it. A picture the docs embed
// has its text there.
function describe({ docs, data, ultra }) {
  const said = new Map();
  for (const blocks of docs.files.values()) for (const b of blocks) if (b.kind === 'pictures') for (const { src, alt } of b.items) if (alt) said.set(src.replace(/\.png$/, ''), alt);
  const world = (w) => data.worlds[w].name;
  const guardian = (by) => data.guardians.find(by).name;
  const crystals = Object.fromEntries([...Object.keys(data.crystals), ...(ultra ? ultra.hybrids.map((c) => c.name) : [])].map((name) => [fileName(name), name]));
  const rules = [
    [/^shots\/(.+)$/, (name) => said.get(name)],
    [/^art\/crystal-(.+)$/, (name) => crystals[name]],
    [/^art\/guardian-(\w+?)(?:-small)?$/, (id) => guardian((g) => g.id === id)],
    [/^art\/golem-(\d)$/, (w) => `The golem of ${world(w)}`],
    [/^art\/(?:land|away|world)-(\d+)$/, (w) => `The land of ${world(w)}`],
    [/^art\/pass-(\d+)$/, (w) => `The pass at the end of ${world(w)}`],
    [/^art\/plate-(\d+)-history$/, (w) => `A painting on a rock wall about ${world(w)}`],
    [/^art\/plate-/, () => 'A painting on a rock wall'],
    [/^art\/cover$/, () => 'A golem of many crystals stands on the road, and a small blue crystal faces it'],
    [/^art\/map$/, () => 'The map of the ten worlds'],
    [/^art\/lab$/, () => 'The Lab, with its stations numbered as in the list below'],
    [/^art\/battle$/, () => 'A fight, with its parts numbered as in the list below'],
    [/^art\/golem-10$/, () => 'A golem of dark crystals'],
    [/^art\/golem-model$/, () => 'A crystal drawn in lines of light'],
    [/^art\/golem-quantum$/, () => 'A crystal in a cloud of light'],
    [/^art\/uq-title-picture$/, () => 'The map of the ten worlds under a violet sky, half of it in ultraquantum light'],
    [/^art\/uq-map$/, () => 'The map of the ten Ultraworlds'],
    [/^art\/uq-state-(.+)$/, (name) => `${crystals[name]} in the ultraquantum state`],
    [/^art\/uq-(?:land|small)-(\d+)$/, (w) => `${world(w)} in its ultraquantum light`],
    [/^art\/uq-pass-/, () => 'The last pass of the second road'],
    [/^art\/uq-ai-(\d+)$/, (w) => `The mirage of ${guardian((g) => g.world === Number(w))}`],
    [/^art\/uq-guardian-(\d+)$/, (w) => `${guardian((g) => g.world === Number(w))} in ultraquantum light`],
    [/^art\/uq-attack-/, () => 'An ultraquantum attack as it strikes'],
    [/^art\/uq-house$/, () => 'A tall building of light at the end of the road'],
    [/^art\/uq-stage-(\d)$/, (n) => `Stage ${n} of the last fight`],
    [/^art\/sign-/, () => 'The sign of its quasiparticle'],
  ];
  return (src) => {
    const name = src.replace(/\.\w+$/, '');
    for (const [test, say] of rules) {
      const m = test.exec(name);
      const text = m && say(m[1]);
      if (text) return text;
    }
    throw new Error(`the web guide has no words for the picture ${src}`);
  };
}

// The page with its pictures under the names the game's art has (.jpg, .png);
// `finish` puts in what is served.
export function compose({ repo, data, ultra, places }) {
  const { docs, body, words } = buildGuide({ repo, data, ultra, places, medium: WEB });
  const altOf = describe({ docs, data, ultra: words.edition ? ultra : null });
  const toc = [];
  const ids = new Set();
  let here = '';
  const unique = (id) => {
    let free = id;
    for (let n = 2; ids.has(free); n++) free = `${id}-${n}`;
    ids.add(free);
    return free;
  };

  // A run of screens side by side, where there is room.
  const inRows = (html) => html.replace(/(?:<figure class="shot ">(?:(?!<\/figure>).)*<\/figure>\s*){2,}/gs, '<div class="shots">$&</div>');
  // A flow of the book begins with its title. Here it stands on a landscape, and
  // the screen that filled the last sheet of the book comes after it.
  const headed = (html) =>
    html.replace(/^(<section class="flow[^>]*data-fill="([^"]*)"[^>]*>)<h1 class="wide">(.*?)<\/h1>/s, (_, open, fill, title) => {
      const id = / id="([^"]+)"/.exec(open)?.[1];
      const first = open.includes('data-level="1"');
      const chapter = CHAPTERS.find((c) => c.id === /data-chapter="(\w+)"/.exec(open)[1]);
      const fills = fill.split(' ').filter(Boolean);
      const banner = BANNERS[id ?? title] ?? fills.find((f) => f.startsWith('art/'));
      const screen = first || !id ? fills.find((f) => f.startsWith('shots/')) : null;
      const label = first && chapter.tab !== title ? `<small>${chapter.tab}</small>` : '';
      return `${open}${banner ? `<img src="${banner}" class="bleed" alt="">` : ''}<div class="opener">${label}<h1>${title}</h1></div>${screen && id !== 'lab' ? `<figure class="shot">${WEB.img(screen)}</figure>` : ''}`;
    });

  let html = body.map((part) => part.split(/(?=<section )/).map((s) => inRows(headed(s))).join('')).join('\n');

  // The crystals get a row of buttons that jump to a type.
  html = html.replace(/<h3 class="typebar"/, () => {
    const types = [...html.matchAll(/<h3 class="typebar" style="([^"]*)">([^<]+)</g)];
    return `<nav class="types wide" aria-label="Types of crystals">${types.map(([, style, name]) => `<a href="#type-${slug(name)}" style="${style}">${name}</a>`).join('')}</nav><h3 class="typebar"`;
  });
  html = html.replace(/<h3 class="typebar" style="([^"]*)">([^<]+)</g, (_, style, name) => `<h3 class="typebar" id="type-${slug(name)}" style="${style}">${name}<`);

  // Every chapter and every heading in it has an address of its own, and the
  // headings stand one level below the title of the page.
  html = html.replace(/<section class="([^"]*)"([^>]*)>|<(h[1-4])((?: [^>]*)?)>(.*?)<\/\3>|(?: id="([^"]+)")/gs, (all, cls, attrs, tag, own, inner, id) => {
    if (id) return ids.add(id) && all;
    if (tag) {
      const down = `h${Number(tag[1]) + 1}`;
      const named = / id="([^"]+)"/.exec(own)?.[1];
      if (named) ids.add(named);
      const address = !named && here && /^h[23]$/.test(tag) && !own && plain(inner) ? ` id="${unique(`${here}-${slug(inner)}`)}"` : '';
      return `<${down}${own}${address}>${inner}</${down}>`;
    }
    const get = (name) => new RegExp(`${name}="([^"]*)"`).exec(attrs)?.[1] ?? '';
    const title = get('data-toc');
    const chapter = get('data-chapter');
    if (title) {
      here = unique(/ id="/.test(attrs) ? get(' id') : slug(title));
      toc.push({ title, id: here, chapter, top: get('data-level') === '1', color: /--accent:([^;"]+)/.exec(attrs)[1] });
    }
    return `<section class="${cls.trim()}${get('data-level') === '1' ? ' first' : ''}"${title ? ` id="${here}"` : ''} style="${get('style')}">`;
  });
  html = html.replace(/ data-(?:ref="[^"]*"|bare)/g, '').replace(/<a href="https/g, '<a rel="noopener" href="https');

  const groups = [];
  for (const t of toc) t.top ? groups.push({ ...t, subs: [] }) : groups.at(-1).subs.push(t);
  const contents = groups
    .map((g) => `<li style="--accent:${g.color}"><a class="top" href="#${g.id}">${g.title}</a>${g.subs.length ? `<ol>${g.subs.map((s) => `<li><a href="#${s.id}">${s.title}</a></li>`).join('')}</ol>` : ''}</li>`)
    .join('');

  const title = 'World of Quantum Materials, the player’s guide';
  const says = escape(plain(words.first));
  // The guide of the edition leads straight into the edition.
  const home = words.edition ? '../?ultraquantum' : '../';
  const css = ['web.css', ...(words.edition ? ['web-ultra.css'] : [])];
  const list = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
  const cross = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const play = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="filled" d="M8 5l11 7-11 7z"/></svg>';
  const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src 'self' data:; font-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'">
<title>${title}</title>
<meta name="description" content="${says}">
<meta name="theme-color" content="#0b0f2a">
<meta property="og:type" content="article">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${says}">
<meta property="og:url" content="${PLAY}guide/">
<meta property="og:image" content="${PLAY}preview.jpg">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${ICON}">
${['heavy', 'body-regular', 'logo'].map((f) => `<link rel="preload" href="fonts/${f}.woff2" as="font" type="font/woff2" crossorigin>`).join('\n')}
${css.map((f) => `<link rel="stylesheet" href="${f}">`).join('\n')}
<noscript><style>.contents{position:static;visibility:visible;transform:none;width:auto}.bar button,.contents .close{display:none}</style></noscript>
<script src="web.js" defer></script>
</head>
<body>
<a class="skip" href="#${toc[0].id}">Skip to the first chapter</a>
<div class="bar"><button type="button" class="open" aria-expanded="false" aria-controls="contents">${list}<span>Contents</span></button><span class="here" aria-hidden="true"></span><a class="play" href="${home}">${play}<span>Play</span></a></div>
<nav class="contents" id="contents" aria-label="Contents">
<div class="head"><b>Contents</b><button type="button" class="close" aria-label="Close the contents">${cross}</button></div>
<a class="play" href="${home}">${play}<span>Play the game</span></a>
<ol>${contents}</ol>
<a class="pdf" href="${PDF}">The guide as a PDF</a>
</nav>
<main>
<header class="hero">
<picture><source media="(min-width: 700px) and (orientation: landscape)" srcset="${HERO.wide}"><img src="${HERO.tall}" alt=""></picture>
<div class="cover"><h1>${words.logo}<span class="official">The player’s guide</span></h1>${words.edition ? '<p class="with">With the Ultraquantum edition</p>' : ''}
<p class="buttons"><a class="play" href="${home}">${play}<span>Play the game</span></a><a class="pdf" href="${PDF}">The guide as a PDF<small>SIZE_OF_PDF</small></a></p>
<p class="blurbs">${words.counts.map(([n, what]) => `<span><b>${n}</b> ${what}</span>`).join(' ')}</p></div>
</header>
${html}
<footer><p>${words.first}</p><p class="buttons"><a class="play" href="${home}">${play}<span>Play the game</span></a><a class="pdf" href="${PDF}">The guide as a PDF</a></p><p class="url"><a rel="noopener" href="${REPO}">${REPO.replace('https://', '')}</a></p></footer>
</main>
</body>
</html>
`;
  const full = page.replace(/<img src="([^"]+)"([^>]*?) alt=""/g, (_, src, more) => `<img src="${src}"${more} alt="${escape(altOf(src))}"`);
  return { html: full, css, edition: words.edition, pictures: [...new Set([...full.matchAll(/(?:src|srcset)="((?:art|shots)\/[^"]+)"/g)].map((m) => m[1]))].sort() };
}

export const served = (picture) => picture.replace(/\.\w+$/, '.webp');

// Width and height of a WebP picture, from its first bytes.
export function sizeOf(file) {
  const b = fs.readFileSync(file);
  const kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1];
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (kind === 'VP8L') return [(b.readUInt32LE(21) & 0x3fff) + 1, ((b.readUInt32LE(21) >> 14) & 0x3fff) + 1];
  throw new Error(`${file} is no WebP picture`);
}

// The whole folder that is served, written into `out`.
export function writeSite({ repo, out, data, ultra, places }) {
  const { html, css, edition, pictures } = compose({ repo, data, ultra, places });
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });
  const missing = pictures.filter((p) => !fs.existsSync(path.join(PICTURES, served(p))));
  if (missing.length) throw new Error(`no picture in scripts/guide/pictures/ for ${missing.join(', ')}: run npm run guide, which draws them`);
  for (const p of pictures) {
    fs.mkdirSync(path.dirname(path.join(out, p)), { recursive: true });
    fs.copyFileSync(path.join(PICTURES, served(p)), path.join(out, served(p)));
  }
  const pdf = path.join(repo, 'guide.pdf');
  fs.copyFileSync(pdf, path.join(out, PDF));
  let first = true;
  const page = html
    .replace(/srcset="((?:art|shots)\/[^"]+)"/g, (_, p) => `srcset="${served(p)}"`)
    .replace(/<img src="((?:art|shots)\/[^"]+)"/g, (_, p) => {
      const [w, h] = sizeOf(path.join(PICTURES, served(p)));
      const when = first ? 'fetchpriority="high"' : 'loading="lazy" decoding="async"';
      first = false;
      return `<img src="${served(p)}" width="${w}" height="${h}" ${when}`;
    })
    .replace('SIZE_OF_PDF', `${Math.round(fs.statSync(pdf).size / 1e6)} MB`);
  fs.writeFileSync(path.join(out, 'index.html'), page);
  for (const f of [...css, 'web.js']) fs.copyFileSync(path.join(HERE, f), path.join(out, f));
  for (const f of ['body-regular', 'body-italic', 'heavy']) fs.copyFileSync(path.join(HERE, 'fonts', `${f}.woff2`), path.join(out, 'fonts', `${f}.woff2`));
  for (const f of ['display', 'logo', 'game-regular', 'game-bold', 'symbols-regular']) fs.copyFileSync(path.join(FONTS, `${f}.woff2`), path.join(out, 'fonts', `${f}.woff2`));
  return { edition, pictures: pictures.length };
}

// What is wrong with a built folder, as far as it shows without a browser.
export function check(out, { edition, pdf = true }) {
  const wrong = [];
  const files = fs.readdirSync(out, { recursive: true }).map((f) => String(f).split(path.sep).join('/')).filter((f) => fs.statSync(path.join(out, f)).isFile());
  const read = (f) => fs.readFileSync(path.join(out, f), 'utf8');
  const html = read('index.html');
  const have = new Set(files);

  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  for (const id of new Set(ids.filter((id, i) => ids.indexOf(id) !== i))) wrong.push(`two places have the address #${id}`);
  const wanted = new Set(['index.html', ...[...html.matchAll(/(?:href|src|srcset)="([^"]*)"/g)].map((m) => m[1])]);
  for (const f of files.filter((f) => f.endsWith('.css'))) for (const [, url] of read(f).matchAll(/url\(([^)]+)\)/g)) wanted.add(url);
  for (const to of wanted) {
    if (to.startsWith('#')) {
      if (!ids.includes(to.slice(1))) wrong.push(`a link leads to ${to}, which is nowhere in the page`);
    } else if (!/^(https?|data):/.test(to) && !/^\.\.\/(\?ultraquantum)?$/.test(to) && !have.has(to)) wrong.push(`${to} is not in the folder`);
  }
  for (const f of files) if (!wanted.has(f)) wrong.push(`${f} is in the folder and nothing asks for it`);

  for (const [tag] of html.matchAll(/<img [^>]*>/g)) {
    const src = / src="([^"]*)"/.exec(tag)[1];
    if (!/ alt="[^"]+"/.test(tag)) wrong.push(`the picture ${src} has no alt text`);
    if (!/ width="\d+" height="\d+"/.test(tag)) wrong.push(`the picture ${src} has no size`);
  }
  // Only what one clicks may lead out of the folder.
  for (const [tag, name] of html.matchAll(/<(\w+)[^>]*(?:src|srcset|href)="(?:https?:)?\/\/[^>]*>/g)) if (name !== 'a') wrong.push(`the page asks another place for something: ${tag.slice(0, 120)}`);
  for (const f of files.filter((f) => /\.(css|js)$/.test(f))) if (/https?:\/\//.test(read(f))) wrong.push(`${f} names an address outside of the folder`);

  // The page's own words keep the rules of every text for the player (STYLE.md).
  const text = [html.slice(html.indexOf('<body>')).replace(/<(pre|code|svg)\b.*?<\/\1>|<[^>]+>/gs, '\n'), ...[...html.matchAll(/ (?:alt|aria-label|data-label)="([^"]*)"/g)].map((m) => m[1])].join('\n').replace(/&\w+;|https?:\/\/\S+/g, ' ');
  for (const m of text.matchAll(/[:;—–]|--/g)) wrong.push(`a colon, a semicolon or a dash in "${text.slice(Math.max(0, m.index - 40), m.index + 20).trim()}"`);

  if (!edition) {
    const EDITION = /ultra(?!violet)|\buq\b|fibonacci|mirage/i;
    for (const f of files) {
      if (EDITION.test(f) || /(^|\/)(plate-)?uq-/.test(f)) wrong.push(`README.md has no edition, and ${f} is of it`);
      if (/\.(html|css|js)$/.test(f)) for (const line of read(f).split('\n')) for (const m of line.matchAll(new RegExp(EDITION, 'gi'))) wrong.push(`README.md has no edition, and ${f} speaks of it: "${line.slice(Math.max(0, m.index - 40), m.index + 40)}"`);
    }
    if (pdf && /ultraquantum/i.test(fs.readFileSync(path.join(out, PDF), 'latin1'))) wrong.push('README.md has no edition, and guide.pdf is the one with it');
  }
  const mb = files.filter((f) => f !== PDF).reduce((sum, f) => sum + fs.statSync(path.join(out, f)).size, 0) / 1e6;
  if (mb > MAX_MB) wrong.push(`the page and its pictures are ${mb.toFixed(1)} MB, more than ${MAX_MB}`);
  return { wrong: [...new Set(wrong)], mb };
}
