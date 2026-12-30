// The player's docs as blocks the guide can place. Only the markdown the docs
// use is read: headings, paragraphs, lists, tables, quotes, code, pictures and
// the HTML picture grids of the README.
//
// Text between `<!-- SPOILER START -->` and `<!-- SPOILER END -->` gives away
// the ending: a page reads it only when it asks for it, and the guide prints
// it in its sealed part.

import fs from 'node:fs';
import path from 'node:path';

export const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// GitHub's own anchor of a heading.
const slug = (text) =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-');

// `link(file, anchor)` names the place of the guide a link between the docs
// lands on, or nothing when its text alone stays.
export function inline(text, { file, link }) {
  const kept = [];
  const keep = (html) => `\u0000${kept.push(html) - 1}\u0000`;
  const style = (s) =>
    escape(s)
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, '$1<i>$2</i>')
      .replace(/"([^"]*)"/g, '“$1”')
      .replace(/'/g, '’')
      .replace(/(\d) (?=\d{3}\b)/g, '$1\u00a0');
  let out = style(
    text
      .replace(/`([^`]+)`/g, (_, code) => keep(`<code>${escape(code)}</code>`))
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, href) => {
        const html = style(label);
        if (/^https?:/.test(href)) return keep(`<a href="${href}">${html}</a>`);
        const [target, anchor = ''] = href.split('#');
        const to = link(target ? path.basename(target) : file, anchor);
        return to ? keep(`<a class="ref" href="#${to}" data-ref="${to}">${html}</a>`) : html;
      })
  );
  // What was kept can hold something kept before it.
  while (out.includes('\u0000')) out = out.replace(/\u0000(\d+)\u0000/g, (_, i) => kept[Number(i)]);
  return out;
}

function pictures(html) {
  return [...html.matchAll(/<img\s+[^>]*>/g)].map(([tag]) => ({
    src: path.basename(/src="([^"]+)"/.exec(tag)[1]),
    alt: /alt="([^"]*)"/.exec(tag)?.[1] ?? '',
  }));
}

function parse(source, options) {
  const blocks = [];
  const say = (text) => inline(text.replace(/\s*\n\s*/g, ' ').trim(), options);
  const lines = source.split('\n');
  let spoiler = false;
  const add = (block) => blocks.push({ ...block, spoiler });
  for (let i = 0; i < lines.length; ) {
    const line = lines[i];
    const until = (test) => {
      const from = i;
      while (i < lines.length && !test(lines[i])) i++;
      return lines.slice(from, i);
    };
    let m;
    if (!line.trim()) i++;
    else if ((m = /^<!-- SPOILER (START|END) -->/.exec(line))) {
      spoiler = m[1] === 'START';
      i++;
    } else if (/^<!--/.test(line)) i++;
    else if (/^---+$/.test(line.trim())) i++;
    else if ((m = /^(#{1,6})\s+(.*)$/.exec(line))) {
      add({ kind: 'heading', level: m[1].length, text: m[2], html: say(m[2]), id: slug(m[2]) });
      i++;
    } else if (/^```/.test(line)) {
      i++;
      add({ kind: 'code', text: until((l) => /^```/.test(l)).join('\n') });
      i++;
    } else if (/^>/.test(line)) {
      add({ kind: 'quote', blocks: parse(until((l) => !/^>/.test(l)).map((l) => l.replace(/^>\s?/, '')).join('\n'), options) });
    } else if (/^\|/.test(line)) {
      const rows = until((l) => !/^\|/.test(l)).map((l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
      add({ kind: 'table', head: rows[0].map(say), rows: rows.slice(2).map((r) => r.map(say)), raw: rows.slice(2) });
    } else if (/^[-*] |^\d+\. /.test(line)) {
      const items = [];
      while (i < lines.length && (/^[-*] |^\d+\. /.test(lines[i]) || (/^\s+\S/.test(lines[i]) && items.length))) {
        if (/^\s/.test(lines[i])) items[items.length - 1] += `\n${lines[i]}`;
        else items.push(lines[i].replace(/^([-*]|\d+\.) /, ''));
        i++;
      }
      add({ kind: 'list', items: items.map(say), raw: items, ordered: /^\d/.test(line) });
    } else if (/^<table/.test(line)) add({ kind: 'pictures', items: pictures(until((l) => /^<\/table/.test(l)).join('\n')) });
    else if (/^<img/.test(line)) add({ kind: 'pictures', items: pictures(until((l) => !l.trim()).join('\n')) });
    else if (/^<\/?\w/.test(line)) i++;
    else if (/^!\[/.test(line)) {
      add({ kind: 'pictures', items: [...line.matchAll(/!\[([^\]]*)\]\(([^)]+)\)/g)].map(([, alt, src]) => ({ src: path.basename(src), alt })) });
      i++;
    } else {
      const text = until((l) => !l.trim() || /^(#{1,6} |```|>|\||[-*] |<|!\[)/.test(l));
      add({ kind: 'text', html: say(text.join('\n')), text: text.join(' ') });
    }
  }
  return blocks;
}

// The docs, and a record of which of their sections the guide has printed, so
// that a section somebody adds to a doc cannot be left out unnoticed.
export class Docs {
  constructor(repo, files, link) {
    this.used = new Set();
    this.files = new Map(files.map((file) => [path.basename(file), parse(fs.readFileSync(path.join(repo, file), 'utf8'), { file: path.basename(file), link })]));
  }

  // The blocks under a heading, down to the next one of its own level or
  // above. `deep: false` stops at the first heading below it.
  section(file, title, { deep = true, spoilers = false } = {}) {
    const blocks = this.files.get(file);
    const at = blocks.findIndex((b) => b.kind === 'heading' && b.text === title);
    if (at < 0) throw new Error(`${file} has no section "${title}", which the guide prints`);
    const { level } = blocks[at];
    const out = [];
    this.used.add(`${file}#${title}`);
    for (const b of blocks.slice(at + 1)) {
      if (b.kind === 'heading' && (b.level <= level || !deep)) break;
      if (b.kind === 'heading') this.used.add(`${file}#${b.text}`);
      if (!b.spoiler || spoilers) out.push(b);
    }
    return out;
  }

  spoilers(file) {
    return this.files.get(file).filter((b) => b.spoiler);
  }

  // Sections no page has asked for.
  unused(skip) {
    const out = [];
    for (const [file, blocks] of this.files) for (const b of blocks) if (b.kind === 'heading' && !this.used.has(`${file}#${b.text}`) && !skip.includes(`${file}#${b.text}`)) out.push(`${file}#${b.text}`);
    return out;
  }
}
