// The web guide in a real browser, at the widths of two phones, a tablet and a
// computer: nothing wider than the screen, no error and no lost request, every
// picture there, the contents open and close with the keyboard, every character
// in a face of the guide, and what one presses large enough for a finger.

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { launchChrome } from '../lib/harness.mjs';

const WIDTHS = [[360, 740, 'phone-360'], [390, 844, 'phone-390'], [768, 1024, 'tablet-768'], [1280, 800, 'computer-1280']];
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.woff2': 'font/woff2', '.pdf': 'application/pdf' };

export async function look(out, { shots } = {}) {
  const wrong = [];
  let sent = 0;
  const server = http.createServer((req, res) => {
    const name = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/guide\//, '').replace(/^$/, 'index.html');
    const file = path.join(out, name);
    if (!req.url.startsWith('/guide/') || !fs.existsSync(file) || !fs.statSync(file).isFile()) return res.writeHead(404).end();
    const body = fs.readFileSync(file);
    sent += body.length;
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(body);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/guide/`;
  const { browser } = await launchChrome(puppeteer);
  try {
    for (const [width, height, name] of WIDTHS) {
      const page = await browser.newPage();
      page.on('pageerror', (e) => wrong.push(`${name}: ${e.message}`));
      page.on('console', (m) => ['error', 'warning'].includes(m.type()) && wrong.push(`${name}: the console says ${m.text()}`));
      page.on('requestfailed', (r) => wrong.push(`${name}: a request failed, ${r.url()}`));
      page.on('request', (r) => !r.url().startsWith(url) && !r.url().startsWith('data:') && wrong.push(`${name}: a request to another place, ${r.url()}`));
      await page.setViewport({ width, height, isMobile: width < 1000, hasTouch: width < 1000, deviceScaleFactor: 1 });
      sent = 0;
      await page.goto(url, { waitUntil: 'networkidle0' });
      console.log(`  ${name}: ${(sent / 1e6).toFixed(2)} MB until the first screen stands`);
      if (shots) {
        fs.mkdirSync(shots, { recursive: true });
        await page.screenshot({ path: path.join(shots, `${name}-first.png`) });
      }

      // The contents by keyboard, where they are not beside the text.
      if (width < 1100) {
        const state = () => page.evaluate(() => ({ open: document.documentElement.classList.contains('menu'), on: document.activeElement.className }));
        await page.focus('.bar .open');
        await page.keyboard.press('Enter');
        await new Promise((r) => setTimeout(r, 400));
        if (shots) await page.screenshot({ path: path.join(shots, `${name}-contents.png`) });
        if (!(await state()).open) wrong.push(`${name}: Enter does not open the contents`);
        await page.keyboard.press('Escape');
        const after = await state();
        if (after.open || after.on !== 'open') wrong.push(`${name}: Escape does not close the contents and return`);
        await page.click('.bar .open');
        await page.evaluate(() => document.querySelector('.contents a[href="#moves"]').click());
        await new Promise((r) => setTimeout(r, 400));
        const at = await page.evaluate(() => ({ open: document.documentElement.classList.contains('menu'), top: document.getElementById('moves').getBoundingClientRect().top, here: document.querySelector('.here').textContent }));
        if (at.open || Math.abs(at.top) > 120 || !at.here) wrong.push(`${name}: a chapter of the contents is not reached (${JSON.stringify(at)})`);
      }

      const found = await page.evaluate(async () => {
        const out = [];
        for (const d of document.querySelectorAll('details')) d.open = true;
        for (const i of document.images) i.loading = 'eager';
        await Promise.all([...document.images].map((i) => i.decode().catch(() => out.push(`a picture does not load, ${i.getAttribute('src')}`))));
        const wide = document.documentElement.clientWidth;
        if (document.documentElement.scrollWidth > wide) out.push(`the page is ${document.documentElement.scrollWidth} pixels wide on a screen of ${wide}`);
        for (const el of document.querySelectorAll('main *, .bar *')) {
          if (el.closest('svg') || el.closest('.wordy thead')?.offsetWidth <= 1 || el.closest('.table')?.scrollWidth > el.closest('.table')?.clientWidth) continue;
          const r = el.getBoundingClientRect();
          if (r.width && (r.right > wide + 1 || r.left < -1)) out.push(`this leaves the screen: <${el.tagName.toLowerCase()} class="${el.className}"> "${el.textContent.trim().slice(0, 40)}"`);
          if (r.width && el.children.length === 0 && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline' && el.className !== 'here') out.push(`a text is cut: "${el.textContent.trim().slice(0, 40)}"`);
        }
        for (const el of document.querySelectorAll('.card, .plate, .entry, .move, .recipe, .who, .profile, .golems > div, .roster a, .keys > div'))
          if (el.scrollHeight > el.clientHeight + 4) out.push(`a text leaves its plate: "${el.textContent.trim().slice(0, 40)}"`);
        for (const el of document.querySelectorAll('button, .play, .pdf, .contents a, .types a, .route a, summary')) {
          const r = el.getBoundingClientRect();
          if (r.width && r.height < 39.5) out.push(`too small for a finger, ${Math.round(r.height)} pixels: "${el.textContent.trim().slice(0, 40)}"`);
        }
        return { out: [...new Set(out)], height: document.documentElement.scrollHeight };
      });
      wrong.push(...found.out.map((w) => `${name}: ${w}`));
      console.log(`  ${name}: ${found.height} pixels long`);

      if (width === 390) {
        const cdp = await page.createCDPSession();
        await cdp.send('DOM.enable');
        await cdp.send('CSS.enable');
        const { root } = await cdp.send('DOM.getDocument', { depth: 1 });
        const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: 'body *' });
        const foreign = new Map();
        for (const nodeId of nodeIds) for (const f of (await cdp.send('CSS.getPlatformFontsForNode', { nodeId })).fonts) if (!f.isCustomFont && !foreign.has(f.familyName)) foreign.set(f.familyName, nodeId);
        for (const [face, nodeId] of foreign) wrong.push(`text drawn in ${face}, which is not a face of the guide: ${(await cdp.send('DOM.getOuterHTML', { nodeId })).outerHTML.replace(/<[^>]+>/g, '').slice(0, 80)}`);
      }
      if (shots) {
        // The whole page in pieces a person can look at.
        const piece = width < 700 ? 6000 : 5000;
        for (let y = 0, n = 1; y < found.height; y += piece, n++)
          await page.screenshot({ path: path.join(shots, `${name}-${String(n).padStart(2, '0')}.png`), clip: { x: 0, y, width, height: Math.min(piece, found.height - y) }, captureBeyondViewport: true });
      }
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
  return wrong;
}
