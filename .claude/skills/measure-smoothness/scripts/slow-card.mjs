// What the governor of the display scale (art/displayScale.ts) does on a
// machine whose graphics card, or whose processor, is too slow. This machine's
// card is fast, so its slowness is made here: `CARD` draws a costly shader over
// the frame, whose price goes with the pixels as a phone's does and which
// changes no pixel, and `CPU` holds the processor for so many ms a frame. A card
// raises its clock with its load, so a middling slowness does not hold still with
// `CARD`: `PIXELS` waits for so many ms a frame at full HD and for less in
// proportion to a smaller picture, which does.
//
//   PIXELS=24 node slow-card.mjs ow1   ms at full HD
//   CARD=60 node slow-card.mjs ow1     steps of the shader's loop
//   CPU=22 node slow-card.mjs ow1      ms of the processor
//   SECS=20                            how long it is watched
//
// Prints the drawn size and the frame rate for every two seconds.
import { openGame, startScene, sleep } from './common.mjs';

const CARD = Number(process.env.CARD || 0);
const CPU = Number(process.env.CPU || 0);
const PIXELS = Number(process.env.PIXELS || 0);
const SECS = Number(process.env.SECS || 20);
const [width, height] = (process.env.VIEW || '1920x1080').split('x').map(Number);
const { browser, page, errors, renderer } = await openGame({ width, height, query: process.env.QUERY || '' });
console.log(`renderer ${renderer.type} on ${renderer.gpu}, drawing buffer ${renderer.buffer}; card x${CARD}, processor +${CPU} ms, pixels +${PIXELS} ms`);
for (const id of process.argv.slice(2)) {
  await startScene(page, id);
  await page.evaluate((CARD, CPU, PIXELS) => {
    const g = window.__game;
    const r = g.renderer;
    const gl = r.gl;
    window.__ticks = [];
    if (window.__loaded) return;
    window.__loaded = true;
    const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    const p = gl.createProgram();
    gl.attachShader(p, make(gl.VERTEX_SHADER, 'attribute vec2 a; varying vec2 v; void main() { v = a; gl_Position = vec4(a, 0.0, 1.0); }'));
    gl.attachShader(p, make(gl.FRAGMENT_SHADER, `precision highp float; varying vec2 v; void main() { float s = 0.0; for (int i = 0; i < ${Math.max(1, CARD)}; i++) s += sin(v.x * float(i) + s) * cos(v.y + s); gl_FragColor = vec4(s * 1e-9); }`));
    gl.linkProgram(p);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    r.pipelines.rebind();
    g.events.on('postrender', () => {
      const t0 = performance.now();
      window.__ticks.push([t0, g.canvas.width, g.canvas.height]);
      if (CARD) {
        r.pipelines.clear();
        gl.useProgram(p);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ZERO, gl.ONE);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        r.pipelines.rebind();
      }
      const wait = CPU + (PIXELS * g.canvas.width * g.canvas.height) / (1920 * 1080);
      while (performance.now() - t0 < wait);
    });
  }, CARD, CPU, PIXELS);
  await sleep(SECS * 1000);
  const ticks = await page.evaluate(() => window.__ticks);
  const t0 = ticks[0][0];
  const rows = [];
  for (let s = 0; s < SECS; s += 2) {
    const part = ticks.filter(([t]) => t - t0 >= s * 1000 && t - t0 < (s + 2) * 1000);
    if (part.length > 1) rows.push(`${s}s ${part[part.length - 1][1]}x${part[part.length - 1][2]} ${((part.length - 1) * 1000 / (part[part.length - 1][0] - part[0][0])).toFixed(0)}fps`);
  }
  console.log(`${id}: ${rows.join(' | ')}`);
}
if (errors.length) console.log('page errors:', errors.slice(0, 4));
await browser.close();
process.exit(0);
