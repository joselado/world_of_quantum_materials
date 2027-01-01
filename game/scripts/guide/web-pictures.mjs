// The pictures of the web guide, from the art and the screenshots of the book:
// smaller, as WebP, in scripts/guide/pictures/. The page of the browser that
// prints the book draws them. A picture that comes out the same leaves its file
// as it is.

import fs from 'node:fs';
import path from 'node:path';
import { compose, PICTURES, served } from './web.mjs';
import { GAME_DIR } from '../lib/harness.mjs';

// The widest a picture is served, and how finely.
const KINDS = [
  [/^art\/pass-9\./, 1760, 0.74],
  [/^art\/(uq-)?(land|away|pass|world|house|title-picture)/, 1280, 0.68],
  [/^art\/(cover|plate-)/, 1100, 0.72],
  [/^art\/crystal-/, 360, 0.78],
  [/^art\/(guardian|golem)-/, 720, 0.76],
  [/^art\/(uq-)?map\./, 1240, 0.78],
  [/^(shots|art\/(lab|battle))/, 1280, 0.76],
  [/./, 960, 0.76],
];

export async function writePictures(browser, { from, data, ultra, places, log }) {
  const { pictures, edition } = compose({ repo: path.resolve(GAME_DIR, '..'), data, ultra, places });
  fs.mkdirSync(PICTURES, { recursive: true });
  const page = await browser.newPage();
  let bytes = 0;
  let changed = 0;
  for (const picture of pictures) {
    const [, width, quality] = KINDS.find(([test]) => test.test(picture));
    const source = `data:image/${picture.endsWith('.png') ? 'png' : 'jpeg'};base64,${fs.readFileSync(path.join(from, picture)).toString('base64')}`;
    const made = await page.evaluate(
      async ({ source, width, quality }) => {
        const img = Object.assign(new Image(), { src: source });
        await img.decode();
        const scale = Math.min(1, width / img.naturalWidth);
        const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(img.naturalWidth * scale), height: Math.round(img.naturalHeight * scale) });
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/webp', quality).split(',')[1];
      },
      { source, width, quality }
    );
    const file = path.join(PICTURES, served(picture));
    const now = Buffer.from(made, 'base64');
    bytes += now.length;
    if (fs.existsSync(file) && fs.readFileSync(file).equals(now)) continue;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, now);
    changed++;
  }
  await page.close();
  fs.writeFileSync(path.join(PICTURES, 'places.json'), `${JSON.stringify(places, null, 1)}\n`);
  // What no page asks for goes. A README without the edition leaves the edition's
  // pictures to the branch that has it, and the edition keeps the title screen of the
  // original, since `guide:web -- --check` builds that version as well.
  const wanted = new Set(['places.json', served('shots/title.jpg'), ...pictures.map(served)]);
  for (const f of fs.readdirSync(PICTURES, { recursive: true }).map(String)) {
    const file = path.join(PICTURES, f);
    if (fs.statSync(file).isFile() && !wanted.has(f.split(path.sep).join('/')) && edition) fs.rmSync(file);
  }
  log(`pictures of the web guide: ${pictures.length}, ${(bytes / 1e6).toFixed(1)} MB, ${changed} changed`);
}
