// What every browser-driven script in this directory shares: the Chrome
// binary, and a server for the game.
//
// The server is always this checkout's own, on a free port, unless QM_URL
// names one. A server that merely answers on a known port may belong to
// another worktree, and a check run against it passes or fails for code
// nobody is looking at. It runs inside the script's own process, so it goes
// away with the script however the script ends, and it neither watches files
// nor pushes reloads, so editing game/src during a run does not reload the
// page under the check.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const GAME_DIR = process.env.GAME_DIR || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// A temporary folder that goes away with the script, also when the script is
// interrupted or terminated.
export function tempDir(prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143]]) process.on(signal, () => process.exit(code));
  return dir;
}

// The newest Chrome for Testing in Puppeteer's cache, or CHROME_BIN.
export function detectChromeBin() {
  if (process.env.CHROME_BIN) return process.env.CHROME_BIN;
  const cache = path.join(os.homedir(), '.cache', 'puppeteer', 'chrome');
  const builds = fs.existsSync(cache) ? fs.readdirSync(cache) : [];
  const version = (name) => name.replace(/^\D*/, '').split('.').map(Number);
  builds.sort((a, b) => {
    const [x, y] = [version(a), version(b)];
    for (let i = 0; i < 4; i++) if ((x[i] || 0) !== (y[i] || 0)) return (y[i] || 0) - (x[i] || 0);
    return 0;
  });
  for (const build of builds) {
    for (const dir of ['chrome-linux64', 'chrome-linux']) {
      const bin = path.join(cache, build, dir, 'chrome');
      if (fs.existsSync(bin)) return bin;
    }
  }
  throw new Error(`No Chrome found under ${cache} -- set CHROME_BIN explicitly.`);
}

// { url, close } for the game. `url` ends in a slash.
export async function startGameServer({ gameDir = GAME_DIR, log = () => {} } = {}) {
  if (process.env.QM_URL) {
    const url = process.env.QM_URL;
    log(`Using the server named by QM_URL: ${url}`);
    return { url, close: async () => {} };
  }
  const require = createRequire(path.join(gameDir, 'package.json'));
  const vitePkg = path.dirname(require.resolve('vite/package.json'));
  const { createServer } = await import(pathToFileURL(path.join(vitePkg, 'dist', 'node', 'index.js')).href);
  // A copy or a worktree whose node_modules is a link keeps Vite's cache to itself. In the
  // shared folder it would be written anew by each of them, under a server that is just
  // starting for another one, whose page then never loads.
  const linked = fs.lstatSync(path.join(gameDir, 'node_modules'), { throwIfNoEntry: false })?.isSymbolicLink();
  const server = await createServer({
    root: gameDir,
    ...(linked ? { cacheDir: path.join(gameDir, 'dist', '.vite') } : {}),
    configFile: path.join(gameDir, 'vite.config.ts'),
    logLevel: 'error',
    clearScreen: false,
    server: { host: '127.0.0.1', port: 5200, strictPort: false, hmr: false, watch: null },
  });
  await server.listen();
  // An open server does not keep a finished script alive.
  server.httpServer.unref();
  const url = `http://127.0.0.1:${server.httpServer.address().port}/`;
  log(`Serving ${gameDir} on ${url}`);
  return { url, close: () => server.close() };
}

// Headless Chrome draws WebGL in software unless it is told to reach the GPU
// through Vulkan. On this game that is 5 to 30 frames a second for four cores
// against 60 for one, so a check that waits on frames wants the GPU.
// QM_GPU_ARGS replaces the flags on a machine that needs others.
const GPU_ARGS = (process.env.QM_GPU_ARGS || '--use-angle=vulkan --enable-features=Vulkan --enable-gpu --ignore-gpu-blocklist').split(/\s+/).filter(Boolean);

// Launches Chrome on the GPU where one answers, else on its software WebGL.
// QM_GPU=0 asks for software outright, and QM_GPU=1 skips the question (set by
// a parent process that has already asked). Returns the browser and the name
// of what draws.
export async function launchChrome(puppeteer, options = {}) {
  const base = { executablePath: detectChromeBin(), headless: true, ...options, args: ['--no-sandbox', '--disable-setuid-sandbox', ...(options.args ?? [])] };
  if (process.env.QM_GPU !== '0') {
    const browser = await puppeteer.launch({ ...base, args: [...base.args, ...GPU_ARGS] });
    if (process.env.QM_GPU === '1') return { browser, gpu: true, drawnBy: 'GPU' };
    const drawnBy = await rendererName(browser).catch(() => null);
    if (drawnBy && !/swiftshader|llvmpipe|software/i.test(drawnBy)) return { browser, gpu: true, drawnBy };
    await browser.close().catch(() => {});
  }
  return { browser: await puppeteer.launch(base), gpu: false, drawnBy: 'software WebGL' };
}

async function rendererName(browser) {
  const page = await browser.newPage();
  try {
    return await page.evaluate(() => {
      const gl = document.createElement('canvas').getContext('webgl');
      const info = gl && gl.getExtension('WEBGL_debug_renderer_info');
      return gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : null;
    });
  } finally {
    await page.close();
  }
}
