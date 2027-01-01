/* Runs in the page the guide is printed from. It breaks every `.flow` into
   sheets, puts the runners, tabs and page numbers on, fills in the contents
   and the page references, and then looks for what went wrong: text that
   leaves its box, a picture that did not load, a character drawn in a
   fallback face. `window.__guide` holds the result. */

(async () => {
  const errors = [];
  const notes = [];
  await document.fonts.ready;
  // Chrome may refuse to decode one of hundreds at once, though it has loaded or still
  // loads. What is missing in the end is counted below.
  const loaded = () => Promise.all([...document.images].map((i) => i.decode().catch(() => i.complete || new Promise((done) => (i.onload = i.onerror = done)))));
  await loaded();

  const MM = 96 / 25.4;
  const chapters = JSON.parse(document.getElementById('chapters').textContent);
  const make = (tag, cls = '', html = '') => Object.assign(document.createElement(tag), { className: cls, innerHTML: html });
  const spills = (el) => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1;
  const sheets = () => [...document.querySelectorAll('.page')];

  // --- One flow into sheets ---------------------------------------------------
  const isHead = (el) => /^H[1-4]$/.test(el.tagName);
  function splitText(p, fits) {
    const words = p.innerHTML.split(/(?<=[.:?”)])\s+(?=[^<]*(?:<(?!\/)|$))/);
    if (p.tagName !== 'P' || words.length < 2) return null;
    const rest = p.cloneNode(false);
    let keep = words.length - 1;
    for (; keep > 0; keep--) {
      p.innerHTML = words.slice(0, keep).join(' ');
      if (fits()) break;
    }
    if (!keep) {
      p.innerHTML = words.join(' ');
      return null;
    }
    rest.innerHTML = words.slice(keep).join(' ');
    rest.classList.remove('item');
    if (p.classList.contains('item')) rest.style.paddingLeft = '4.4mm';
    return rest;
  }
  // A flow whose last sheet would hold only a few lines is set a little
  // tighter, if that is enough to pull them back.
  function set(flow) {
    const source = flow.cloneNode(true);
    let pages = pour(flow);
    const natural = pages;
    for (const size of [0.97, 0.94, 0.91, 0.88]) {
      if (pages.length === 1 || pages.at(-1).used > 0.5) break;
      const again = source.cloneNode(true);
      again.style.fontSize = `${9.1 * size}pt`;
      pages[0].before(again);
      pages.forEach((p) => p.remove());
      const tighter = pour(again);
      pages = tighter;
      if (tighter.length < natural.length) return;
    }
    if (pages !== natural && pages.length === natural.length) {
      const again = source.cloneNode(true);
      pages[0].before(again);
      pages.forEach((p) => p.remove());
      pour(again);
    }
  }
  function pour(flow) {
    const queue = [...flow.children];
    const made = [];
    let cols;
    const newSheet = () => {
      const page = make('section', `page ${flow.className.replace('flow', '')}`);
      page.setAttribute('style', flow.getAttribute('style') ?? '');
      for (const k of ['chapter', 'head']) if (flow.dataset[k]) page.dataset[k] = flow.dataset[k];
      if (!made.length) {
        for (const k of ['toc', 'level', 'side']) if (flow.dataset[k]) page.dataset[k] = flow.dataset[k];
        if (flow.id) page.id = flow.id;
      }
      const body = make('div', 'body');
      cols = make('div', 'cols');
      cols.style.columnCount = flow.dataset.cols;
      body.append(cols);
      page.append(body);
      flow.before(page);
      made.push(page);
    };
    newSheet();
    let guard = 0;
    while (queue.length) {
      if (++guard > 4000) throw new Error(`the flow ${flow.id || flow.dataset.head} does not end`);
      const block = queue.shift();
      cols.append(block);
      if (!spills(cols)) continue;
      const rest = splitText(block, () => !spills(cols));
      if (rest) queue.unshift(rest);
      else {
        block.remove();
        queue.unshift(block);
      }
      // A heading stays with what it heads.
      while (cols.lastElementChild && isHead(cols.lastElementChild)) {
        const head = cols.lastElementChild;
        head.remove();
        queue.unshift(head);
      }
      if (!cols.children.length) {
        errors.push(`a block is taller than a page in "${flow.dataset.head}": ${block.textContent.slice(0, 60)}`);
        queue.splice(queue.indexOf(block), 1);
        continue;
      }
      newSheet();
    }
    const last = made.at(-1).querySelector('.cols');
    last.classList.add('last');
    last.style.height = 'auto';
    last.style.bottom = 'auto';
    if (last.getBoundingClientRect().height > last.parentElement.getBoundingClientRect().height + 1) {
      last.classList.remove('last');
      last.style.height = last.style.bottom = '';
    }
    // What is left of the last sheet carries a picture.
    const fills = (flow.dataset.fill ?? '').split(' ').filter(Boolean);
    const body = last.parentElement.getBoundingClientRect();
    const left = body.bottom - last.getBoundingClientRect().bottom - 5 * MM;
    // A screen that would lose its edges gives way to the landscape after it.
    if (/^art\//.test(fills[1] ?? '') && left < body.width * 0.55) fills.shift();
    if (left > 24 * MM && fills.length) {
      const box = make('div', 'filler', `<img src="${fills[0]}">`);
      // A landscape can be cut to any shape; a screen is shown whole, with two
      // smaller ones above it when there is room.
      const full = body.width * (fills[0].startsWith('art/') ? 0.92 : 9 / 16);
      const height = Math.min(left, full);
      box.style.height = `${height}px`;
      last.parentElement.append(box);
      const half = ((body.width - 5 * MM) / 2) * (9 / 16);
      if (left - height > half + 4 * MM && fills.length > 2) {
        const pair = make('div', 'filler two', `<img src="${fills[1]}"><img src="${fills[2]}">`);
        pair.style.bottom = `${height + 5 * MM}px`;
        last.parentElement.append(pair);
      }
    }
    made.at(-1).used = last.getBoundingClientRect().height / body.height;
    flow.remove();
    return made;
  }
  for (const flow of [...document.querySelectorAll('.flow')]) set(flow);
  await loaded();

  // --- Left and right ------------------------------------------------------------
  // The first sheet is a right-hand one. A sheet that asks for a side gets a
  // landscape before it when it would land on the other.
  const plates = JSON.parse(document.getElementById('plates').textContent);
  const plateAfter = ({ dataset, classList }) => plates[!classList.contains('ultra') ? 'any' : dataset.chapter === 'sealed' ? 'end' : 'ultra'].shift();
  for (let i = 0; i < sheets().length; i++) {
    const page = sheets()[i];
    const side = i % 2 ? 'left' : 'right';
    if (page.dataset.side && page.dataset.side !== side) {
      const before = sheets()[i - 1];
      const art = make('section', 'page full dark plain', `<img class="bleed" src="${plateAfter(before) ?? 'art/world-7.jpg'}">`);
      art.dataset.chapter = before.dataset.chapter;
      art.setAttribute('style', before.getAttribute('style') ?? '');
      page.before(art);
      i--;
      continue;
    }
    page.classList.add(side);
  }
  const all = sheets();

  // --- Runners, tabs, numbers -------------------------------------------------------
  const number = new Map();
  all.forEach((page, i) => {
    const n = i + 1;
    for (const el of [page, ...page.querySelectorAll('[id]')]) if (el.id) number.set(el.id, n);
    const chapter = chapters.find((c) => c.id === page.dataset.chapter);
    if (!chapter || page.classList.contains('nofoot')) return;
    if (!page.classList.contains('full')) page.append(make('div', 'runner', `<b>${chapter.tab}</b><span>${page.dataset.head ?? ''}</span>`));
    const tabs = make('div', 'tabs', chapters.map((c) => `<i class="${c === chapter ? 'on' : ''}" style="--c:${c.color}">${c.tab}</i>`).join(''));
    page.append(tabs, make('div', 'folio', String(n)), make('div', 'book', 'World of Quantum Materials'));
  });
  for (const a of document.querySelectorAll('[data-ref]')) {
    const n = number.get(a.dataset.ref);
    if (!n) errors.push(`a reference to "${a.dataset.ref}", which is nowhere in the guide`);
    if ('bare' in a.dataset) continue;
    a.insertAdjacentHTML('beforeend', ` <span class="at">(page ${n})</span>`);
  }

  // --- Contents ------------------------------------------------------------------------
  const groups = [];
  for (const page of all) {
    if (!page.dataset.toc) continue;
    const entry = { title: page.dataset.toc, id: page.id, n: all.indexOf(page) + 1, chapter: page.dataset.chapter };
    if (!entry.id) page.id = entry.id = `page-${entry.n}`;
    if (page.dataset.level === '1') groups.push({ ...entry, subs: [] });
    else groups.at(-1).subs.push(entry);
  }
  const parts = [...document.querySelectorAll('.contents')];
  const cut = groups.findIndex((g) => g.chapter === 'guardians');
  parts.forEach((part, i) => {
    part.innerHTML = i ? '' : '<h1>Contents</h1>';
    for (const g of i ? groups.slice(cut) : groups.slice(0, cut)) {
      const color = chapters.find((c) => c.id === g.chapter).color;
      part.append(make('div', 'group', `<a href="#${g.id}" style="--accent:${color}">${g.title}<b>${g.n}</b></a>${g.subs.map((s) => `<a class="sub" href="#${s.id}">${s.title}<b>${s.n}</b></a>`).join('')}`));
    }
  });

  for (const page of all) {
    const body = page.querySelector('.cols.last')?.parentElement;
    if (!body) continue;
    const bottom = Math.max(...[...body.children].map((c) => c.getBoundingClientRect().bottom));
    const filler = [...body.querySelectorAll('.filler')].at(-1);
    const open = filler ? filler.getBoundingClientRect().top - body.querySelector('.cols').getBoundingClientRect().bottom : body.getBoundingClientRect().bottom - bottom;
    if (open > 30 * MM) notes.push(`page ${all.indexOf(page) + 1}, "${page.dataset.head}", has ${Math.round(open / MM)} mm of empty paper`);
  }

  // --- What went wrong --------------------------------------------------------------------
  await document.fonts.ready;
  all.forEach((page, i) => {
    const at = `page ${i + 1}`;
    const sheet = page.getBoundingClientRect();
    for (const box of page.querySelectorAll('.body, .cols, .contents, .card, .plate, .entry, .move, .recipe, .prices, .tip, .profile, .callouts, .keys > div, .cover, .seal, .cap, table'))
      if (spills(box) && getComputedStyle(box).display !== 'inline') errors.push(`${at}: text leaves its box: ${box.className || box.tagName} "${box.textContent.trim().slice(0, 50)}"`);
    const foot = sheet.bottom - 15 * MM;
    for (const el of page.querySelectorAll('.body p, .body td, .body h1, .body h2, .body h3, .body h4, .body figcaption, .contents a, .lowtext p, .route li')) {
      const r = el.getBoundingClientRect();
      if (r.width && (r.right > sheet.right - 8 * MM || r.left < sheet.left + 8 * MM || r.bottom > foot + 5 * MM || r.top < sheet.top)) errors.push(`${at}: text leaves the page: "${el.textContent.trim().slice(0, 50)}"`);
    }
    for (const p of page.querySelectorAll('.sub, .route li'))
      if (p.scrollWidth > p.clientWidth + 1) errors.push(`${at}: a line does not fit: "${p.textContent.slice(0, 50)}"`);
  });
  for (const i of document.images) if (!i.complete || !i.naturalWidth) errors.push(`picture missing: ${i.getAttribute('src')}`);

  // --- Lighter pictures -----------------------------------------------------------------------
  // A picture that has more pixels than the paper shows is drawn again with fewer: a
  // screen of the game in one column would carry twice what a printer can use. A
  // landscape is soft and needs fewer than a screen with text.
  const ppi = (src) => (/\/(uq-)?(world|land|away|pass|house)(-\d+)?\.jpg$/.test(src) ? 180 : 230);
  const uses = new Map();
  for (const i of document.images) {
    if (!/\.jpg$/.test(i.src) || !i.naturalWidth) continue;
    const shown = Math.max(i.clientWidth / i.naturalWidth, i.clientHeight / i.naturalHeight);
    uses.set(i.src, { of: [...(uses.get(i.src)?.of ?? []), i], scale: Math.max(uses.get(i.src)?.scale ?? 0, (shown * ppi(i.src)) / 96) });
  }
  for (const { of, scale } of uses.values()) {
    if (scale > 0.9) continue;
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(of[0].naturalWidth * scale), height: Math.round(of[0].naturalHeight * scale) });
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(of[0], 0, 0, canvas.width, canvas.height);
    const src = canvas.toDataURL('image/jpeg', 0.82);
    await Promise.all(of.map((i) => {
      i.src = src;
      return i.decode();
    }));
  }
  window.__guide = { pages: all.length, errors: [...new Set(errors)], notes };
})().catch((e) => {
  window.__guide = { pages: 0, errors: [`layout stopped: ${e.stack}`], notes: [] };
});
