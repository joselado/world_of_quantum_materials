// Captures the promotional video, segment by segment, from the running game.
//
// What the video shows and why, and the rules its text obeys, are in
// dev_notes/PROMO_VIDEO_BUILD_TASK.md; the cut and its wording are the CUT and
// SHORT_CUT tables below. Each segment is driven into its state the way
// shots.mjs drives a screenshot -- seeding the registry and calling scene
// methods rather than clicking through the interface -- and then recorded frame
// by frame, with the sounds the game makes on those frames.
//
// Usage (from game/):  npm run promo                         every segment
//                      npm run promo -- worlds finale        named segments only
//                      npm run promo -- --list               segment names
//                      npm run promo -- --cards --audio      lettering and scores
//                      npm run promo -- --assemble           all four cuts
//                      npm run promo -- --assemble --cut=NAME   one of them (CUTS below)
//                      npm run promo -- --music=classic ...  the Classic scores under it
//
// The scenes of the Ultraquantum edition are in promo-ultra.mjs. They are filmed on
// a page of their own, loaded with `?ultraquantum`.
//
// Output goes to the repo's top-level promo/ (gitignored):
//   promo/segments/<name>.mp4, .wav   a segment, 1920x1080, and its sounds
//   promo/sheets/<name>.png           every half second, eight across
//   promo/cards/                      the lettering, frame by frame
//   promo/audio/                      the scores and the one-shots
//
// The frozen clock. Drawing and saving a frame takes longer than the
// frame lasts, so the game's own loop is put to sleep after boot and advanced by
// hand, one sixtieth of a second of game time per frame, with a screenshot
// after each. Phaser's tweens read Date.now() rather than the loop's time, so
// the page's Date.now() is replaced by a virtual clock that advances with the
// steps; Math.random() is replaced by a seeded generator, reseeded at the top
// of every segment, so a segment recaptured alone comes out the same map, the
// same wild crystals and the same rolls. Every tween, bob and effect then runs
// at exactly 60 frames per second of game time no matter how slow the
// machine, and a segment is the same length on every run.
//
// Lengths. A segment counts its time in thirtieths of a second, and each of them is
// SUB pictures in the clip.
//
// The raster. The canvas is 854x480; a deviceScaleFactor alone yields a
// blurred upscale. The game is loaded with `?scale=N`, which pins its own
// display scale (src/art/displayScale.ts): the drawing buffer, every fill,
// every Text and every bake are rasterized at N times the canvas's size, the
// same path a player's GPU takes at the size of their window.

import puppeteer from 'puppeteer-core';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { launchChrome, sleep, startGameServer } from './lib/harness.mjs';
import { ULTRA_ATTACKS, ULTRA_ATTACK_FROM, ULTRA_ATTACK_FRAMES, ULTRA_GOLEM_FRAMES, ULTRA_PORTRAIT_FRAMES, ULTRA_SEGMENTS, ULTRA_TWIN_FRAMES, ULTRA_WORLD_FRAMES } from './promo-ultra.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GAME_DIR = process.env.GAME_DIR || path.resolve(__dirname, '..');
const REPO_DIR = path.resolve(GAME_DIR, '..');
// PROMO_OUT_DIR sends a capture somewhere else, for comparing a run against
// the frames already under promo/ without replacing them.
const OUT_DIR = process.env.PROMO_OUT_DIR || path.join(REPO_DIR, 'promo');
// The server this run is pointed at (lib/harness.mjs).
const gameServer = await startGameServer({ gameDir: GAME_DIR, log: console.log });
const URL = gameServer.url;
const GAME_URL = `${URL}${URL.includes('?') ? '&' : '?'}renderer=webgl`;
const CANVAS_W = 854;
const CANVAS_H = 480;
const SUB = 2;
const BEATEN = 30; // the unit a segment counts in, per second
const FPS = BEATEN * SUB;
// The static ffmpeg imageio_ffmpeg ships; this machine has none on the path.
const FFMPEG =
  process.env.FFMPEG ||
  path.join(os.homedir(), 'apps/anaconda3/lib/python3.14/site-packages/imageio_ffmpeg/binaries/ffmpeg-linux-x86_64-v7.0.2');

const log = (msg) => console.log(`[${new Date().toTimeString().slice(0, 8)}] ${msg}`);

function ffmpeg(args) {
  execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
}

const ffmpegSoon = (args) => promisify(execFile)(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args]);

// ---------------------------------------------------------------------------
// In the page, before any of the game's code runs: the seeded Math.random and
// the virtual Date.now.
// ---------------------------------------------------------------------------

function installPageHooks() {
  // mulberry32: small, fast, and good enough for map generation and dice.
  let state = 0x9e3779b9;
  const rand = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  Math.random = rand;
  const realNow = Date.now.bind(Date);
  let frozenAt = null;
  let virtualMs = 0;
  Date.now = () => (frozenAt === null ? realNow() : frozenAt + virtualMs);
  window.__promoClock = {
    reseed(n) {
      state = n >>> 0;
    },

    freeze() {
      if (frozenAt === null) frozenAt = realNow();
    },
    advance(ms) {
      virtualMs += ms;
      return frozenAt + virtualMs;
    },
  };
}

// ---------------------------------------------------------------------------
// In the page, after boot: the helpers every segment drives the game through.
// ---------------------------------------------------------------------------

async function installPromoHelpers(page) {
  await page.evaluate(async (FPS) => {
    const g = window.__game;
    g.loop.sleep();
    window.__promoClock.freeze();

    const walk = (list, fn) => {
      for (const o of list) {
        fn(o);
        if (o.list) walk(o.list, fn);
      }
    };

    const DT = 1000 / FPS;
    const { isArena } = await import('/src/art/attackFx.ts');
    const P = {
      frame: 0,
      actions: {},
      // One frame: the segment's per-frame action (walking, say), then one
      // step of the game at exactly one frame of the clip.
      tick(action, look = {}) {
        if (action) P.actions[action[0]](...action.slice(1));
        P.soundAt = look.recorded ?? null;
        const now = window.__promoClock.advance(DT);
        const loop = g.loop;
        loop.now = now;
        loop.time = now;
        loop.rawDelta = DT;
        loop.delta = DT;
        loop.frame += 1;
        P.look = look;
        g.step(now, DT);
        P.frame += 1;
      },
      // What the camera shows this frame. A clean shot is the game without its
      // interface: the arena of a battle, the land and the figures of a world.
      // The camera moves in on a point without ever leaving the canvas.
      frameLook({ clean, camera }) {
        for (const scene of g.scene.getScenes(true)) {
          const main = scene.cameras.main;
          const key = scene.scene.key;
          const isInterface = {
            Battle: (o) => !isArena(o),
            Overworld: (o) => o.type === 'Text' || (o.depth >= 50 && o !== scene.player),
            // The console, the room's title and its line, and the counter.
            Hub: (o) => scene.stationObjects.includes(o) || (o.type === 'Text' && (Math.abs(o.x - 427) < 4 || o.y < 24)) || (o.y > 0 && o.y < 24),
          }[key];
          if (clean && isInterface) {
            for (const o of scene.children.list) if (isInterface(o)) main.ignore(o);
            if (scene.hudCam) scene.hudCam.setVisible(false);
          }
          if (!camera) continue;
          const z = camera.zoom;
          const reach = (size) => (size / 2) * (1 - 1 / z);
          const hold = (v, r) => Math.max(-r, Math.min(r, v));
          main.setZoom(z);
          main.setScroll(hold(camera.x - 427, reach(854)), hold(camera.y - 240, reach(480)));
        }
      },
      scene(key) {
        return g.scene.getScene(key);
      },
      // Stops every running scene and starts the one wanted, the way a
      // player's own scene change would, minus the transition.
      start(key, data) {
        for (const k of ['Title', 'Hub', 'Overworld', 'Battle']) {
          if (g.scene.isActive(k) || g.scene.isPaused(k) || g.scene.isSleeping(k)) g.scene.stop(k);
        }
        g.scene.start(key, data);
      },
      // Every Text object of a scene whose string passes `test`, in display
      // order, containers walked.
      texts(sceneKey, test) {
        const out = [];
        walk(g.scene.getScene(sceneKey).children.list, (o) => {
          if (o.type === 'Text' && test(o.text)) out.push(o);
        });
        return out;
      },
      click(sceneKey, text) {
        const hit = P.texts(sceneKey, (t) => t === text).find((o) => o.input) ?? P.texts(sceneKey, (t) => t === text)[0];
        if (!hit) throw new Error(`click: no text "${text}" in ${sceneKey}`);
        hit.emit('pointerdown', g.input.activePointer, 0, 0, { stopPropagation() {} });
        return true;
      },
    };
    // The clickable objects inside a scene's open dialogue, in display
    // order, and a press on the n-th of them.
    P.clickables = (sceneKey) => {
      const out = [];
      const root = g.scene.getScene(sceneKey).dialogueContainer;
      if (root) walk(root.list, (o) => o.input && o.input.enabled && out.push(o));
      return out;
    };
    P.clickNth = (sceneKey, n) => {
      const hit = P.clickables(sceneKey)[n];
      if (!hit) throw new Error(`clickNth: no clickable ${n} in ${sceneKey}'s dialogue`);
      hit.emit('pointerdown', g.input.activePointer, 0, 0, { stopPropagation() {} });
    };
    // Every two-answer question in the game (a wild's, Landau's, each of
    // Skłodowska-Curie's) shuffles its options through Phaser's
    // Utils.Array.Shuffle, as { text, correct } pairs. The shuffle is watched,
    // so the script knows which of the two buttons now on screen is the right
    // one. Phaser is reached through the module the game itself loaded.
    const phaserUrl = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/deps\/phaser\.js/.test(n));
    const Phaser = (await import(phaserUrl)).default;
    const shuffle = Phaser.Utils.Array.Shuffle;
    P.lastOptions = null;
    Phaser.Utils.Array.Shuffle = (arr) => {
      const out = shuffle(arr);
      if (out.length === 2 && out.every((o) => o && typeof o.correct === 'boolean')) P.lastOptions = out.map((o) => ({ ...o }));
      return out;
    };
    // The visible clickable objects of a scene, in display order.
    P.visibleClickables = (sceneKey) => {
      const out = [];
      const visit = (list) => {
        for (const o of list) {
          if (o.visible === false) continue;
          if (o.input && o.input.enabled) out.push(o);
          if (o.list) visit(o.list);
        }
      };
      visit(g.scene.getScene(sceneKey).children.list);
      return out;
    };
    const press = (o) => o.emit('pointerdown', g.input.activePointer, 0, 0, { stopPropagation() {} });
    // Presses the right answer of the question panel just opened: its two
    // options are the panel's first two clickables, the panel being the last
    // thing added (the encounter's dialogue, or the battle's question panel).
    P.answerRight = (sceneKey) => {
      const opts = P.lastOptions;
      if (!opts) throw new Error('answerRight: no question has been shuffled');
      const idx = opts.findIndex((o) => o.correct);
      const s = g.scene.getScene(sceneKey);
      const clickables = s.dialogueContainer ? P.clickables(sceneKey) : P.visibleClickables(sceneKey).slice(-2);
      // Cleared before the press: answering one of Skłodowska-Curie's
      // questions opens the next one, and shuffles it, inside the press.
      P.lastOptions = null;
      press(clickables[idx]);
      return opts[idx].text;
    };
    // Presses the visible clickable Text whose string contains `part` (a
    // battle menu's move, a panel's "Travel to" button) and says so. When it is
    // on another page of a list, the page is turned and nothing else, since a
    // press right after a press is not taken (Recorder.press comes back).
    P.pressText = (sceneKey, part) => {
      const seen = P.visibleClickables(sceneKey).filter((o) => o.type === 'Text');
      const hit = seen.find((o) => o.text.includes(part));
      const next = seen.find((o) => o.text === '▶');
      if (!hit && !next) throw new Error(`pressText: nothing reading "${part}" in ${sceneKey} (clickable: ${seen.map((o) => JSON.stringify(o.text)).join(', ')})`);
      press(hit ?? next);
      return !!hit;
    };
    // A wild encounter opened on `name`. Its question is drawn from a pool,
    // so the panel is redrawn, all inside one frame, until the prompt passes
    // `promptPattern`: the trailer shows a question about the compound
    // standing there, not one of the world's general ones.
    P.openEncounter = async (name, promptPattern) => {
      const mats = await import('/src/data/materials.ts');
      const quiz = await import('/src/data/quiz.ts');
      const material = mats.findMaterialByName(name);
      if (!material) throw new Error(`openEncounter: no material ${name}`);
      const s = g.scene.getScene('Overworld');
      const all = [...Object.values(quiz.WORLD_QUESTIONS).flat(), ...Object.values(quiz.MATERIAL_QUESTIONS).flat()];
      for (let tries = 0; tries < 50; tries++) {
        s.showEncounter(material);
        const right = P.lastOptions?.find((o) => o.correct)?.text;
        const prompt = all.find((q) => q.correct === right)?.prompt ?? '';
        if (!promptPattern || new RegExp(promptPattern).test(prompt)) return prompt;
        s.closeDialogue();
      }
      throw new Error(`openEncounter: no question matching ${promptPattern} in 50 draws`);
    };

    // Walking: the up key held down, the way a player walks, so a step that
    // arrives carries straight on into the next without a stop. Before each
    // step the tile ahead is checked, and a wild crystal or the edge of the
    // path is stepped around rather than walked into, so a walking shot never
    // turns into an encounter it did not ask for.
    P.actions.walk = () => {
      const s = g.scene.getScene('Overworld');
      if (!s || !g.scene.isActive('Overworld')) return;
      const keys = s.cursors;
      for (const k of ['up', 'down', 'left', 'right']) keys[k].isDown = false;
      if (s.dialogueActive) return;
      const from = s.stepTarget ?? s.playerTile;
      const free = (x, y) =>
        s.walkable[y]?.[x] && !s.encounterTiles[y]?.[x] && !(y === s.goalTile.y && !s.isRivalDefeated());
      if (free(from.x, from.y - 1)) keys.up.isDown = true;
      else {
        // Toward the side with more open path ahead of it.
        const open = (dx) => {
          let n = 0;
          for (let x = from.x + dx; free(x, from.y) && n < 12; x += dx) n += free(x, from.y - 1) ? 3 : 1;
          return n;
        };
        const l = open(-1);
        const r = open(1);
        if (l || r) keys[l > r ? 'left' : 'right'].isDown = true;
      }
    };
    // Puts the player on row `y`, on the pass's column, or on `column`, or the
    // walkable tile nearest to it, the camera with them.
    P.standOn = (y, column) => {
      const s = g.scene.getScene('Overworld');
      const row = s.walkable[y];
      const middle = column ?? s.goalTile.x;
      let x = middle;
      for (let d = 0; d < row.length && !row[x]; d++) x = middle + (d % 2 ? -1 : 1) * Math.ceil(d / 2);
      s.playerTile = { x, y };
      s.camPos.x = x;
      s.camPos.y = y;
    };
    // Whether the way straight up to a place is free over its last `rows` rows.
    P.freeWay = (place, rows) => {
      const s = g.scene.getScene('Overworld');
      const { x, y } = s[place];
      for (let i = 1; i <= rows; i++) if (!s.walkable[y + i]?.[x] || s.encounterTiles[y + i]?.[x]) return false;
      return true;
    };
    P.actions.stand = () => {
      const s = g.scene.getScene('Overworld');
      if (s?.cursors) for (const k of ['up', 'down', 'left', 'right']) s.cursors[k].isDown = false;
    };

    // The game's own sound effects, on the recorded clock. Every effect asks
    // music.getSfxBus() for a context and starts at its currentTime, so while a
    // segment records, the bus is an offline context whose currentTime is the
    // time of the frame being recorded; closing the segment renders it. An
    // effect played on a frame that is not recorded goes to a context nobody
    // renders.
    const { music } = await import('/src/audio/music.ts');
    const offline = (seconds) => {
      const ctx = new OfflineAudioContext(2, Math.ceil(seconds * 44100), 44100);
      Object.defineProperty(ctx, 'currentTime', { get: () => P.soundAt ?? 0 });
      return { ctx, dest: music.buildMasterBus(ctx), noiseBuffer: music.getNoiseBuffer(ctx), driveCurve: music.getDriveCurve() };
    };
    const unheard = offline(1);
    let bus = unheard;
    let heard = 0;
    music.getSfxBus = () => {
      if (P.soundAt === null) return unheard;
      heard += 1;
      return bus;
    };
    P.openSound = () => {
      bus = offline(30);
      heard = 0;
    };
    P.closeSound = async (seconds) => {
      P.wav(await bus.ctx.startRendering(), seconds);
      return heard;
    };
    // 16-bit PCM WAV of the first `seconds` of a buffer, left on the page.
    P.wav = (buf, seconds) => {
      const n = Math.min(buf.length, Math.ceil(seconds * buf.sampleRate));
      const ch = [buf.getChannelData(0), buf.getChannelData(buf.numberOfChannels > 1 ? 1 : 0)];
      const out = new DataView(new ArrayBuffer(44 + n * 4));
      const str = (o, t) => [...t].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
      str(0, 'RIFF');
      out.setUint32(4, 36 + n * 4, true);
      str(8, 'WAVEfmt ');
      out.setUint32(16, 16, true);
      out.setUint16(20, 1, true);
      out.setUint16(22, 2, true);
      out.setUint32(24, buf.sampleRate, true);
      out.setUint32(28, buf.sampleRate * 4, true);
      out.setUint16(32, 4, true);
      out.setUint16(34, 16, true);
      str(36, 'data');
      out.setUint32(40, n * 4, true);
      for (let i = 0; i < n; i++) for (let c = 0; c < 2; c++) out.setInt16(44 + i * 4 + c * 2, Math.max(-1, Math.min(1, ch[c][i])) * 32767, true);
      window.__promoWav = new Uint8Array(out.buffer);
    };
    // Set between the update and the drawing, so that what this very step has
    // added is seen as the rest is.
    P.look = {};
    g.events.on('prerender', () => P.frameLook(P.look));
    window.__promo = P;
  }, FPS);
}

// ---------------------------------------------------------------------------
// The recorder, node side.
// ---------------------------------------------------------------------------

class Recorder {
  constructor(page) {
    this.page = page;
    this.look = {};
  }

  // Thirtieths of a second recorded so far.
  get count() {
    return this.shown / SUB;
  }

  open(name) {
    this.name = name;
    this.shown = 0;
    this.renderMs = 0;
    this.shotMs = 0;
    this.dir = path.join(OUT_DIR, 'segments', name);
    fs.rmSync(this.dir, { recursive: true, force: true });
    fs.mkdirSync(this.dir, { recursive: true });
    return this.page.evaluate(() => window.__promo.openSound());
  }

  async begin(name) {
    this.look = {};
    await this.reseed(name);
    await this.open(name);
  }

  // The random draws from here on follow from `name` alone.
  async reseed(name) {
    await this.page.evaluate((n) => window.__promoClock.reseed(n), hash(name));
  }

  // Runs a function in the page with `__promo` as its first argument.
  async run(fn, arg) {
    return this.page.evaluate(`(${fn.toString()})(window.__promo, ${JSON.stringify(arg ?? null)})`);
  }

  // Presses what reads `part`, turning a list's pages until it shows. The game
  // takes no press for a moment after a page or a panel has opened, and counts
  // that moment in real time (ui/pressGrace.ts), so it is waited out here.
  async press(sceneKey, part) {
    for (let page = 0; page < 8; page++) {
      await sleep(450);
      if (await this.run((P, [k, t]) => P.pressText(k, t), [sceneKey, part])) return;
      await this.skip(10);
    }
    throw new Error(`press: "${part}" is on no page in ${sceneKey}`);
  }

  // Presses the right answer of the question on screen.
  async answer(sceneKey) {
    await sleep(450);
    log(`  answered: ${await this.run((P, k) => P.answerRight(k), sceneKey)}`);
  }

  async start(key, data, settle = 3) {
    await this.page.evaluate((k, d) => window.__promo.start(k, d), key, data ?? {});
    await this.skip(settle);
  }

  // How the camera sees what follows: `clean` hides everything that is
  // interface, `push` is [zoom at the start, zoom at the end, x, y], a slow move
  // in on a point of the canvas over the next recorded shot.
  shoot(look = {}) {
    this.look = look;
  }

  tick(action, u = 0, recorded = null) {
    const { clean = false, push = null } = this.look;
    const ease = u * u * (3 - 2 * u);
    const camera = push && { zoom: push[0] + (push[1] - push[0]) * ease, x: push[2] ?? CANVAS_W / 2, y: push[3] ?? CANVAS_H / 2 };
    return this.page.evaluate((a, l) => window.__promo.tick(a, l), action ?? null, { clean, camera, recorded });
  }

  // Frames that advance the game without being recorded.
  async skip(n, action) {
    for (let i = 0; i < n * SUB; i++) await this.tick(action);
  }

  // Frames that are recorded. `action` is a per-frame helper name and
  // arguments, run before each step; `from` and `of` place these frames in a
  // longer camera move.
  async record(n, action, from = 0, of = n) {
    for (let i = 0; i < n * SUB; i++) {
      const t0 = Date.now();
      await this.tick(action, of > 1 ? Math.min(1, (from + i / SUB) / (of - 1)) : 0, this.shown / FPS);
      const t1 = Date.now();
      this.shown += 1;
      const file = path.join(this.dir, `f${String(this.shown).padStart(4, '0')}.jpg`);
      await this.page.screenshot({ path: file, type: 'jpeg', quality: 95, clip: { x: 0, y: 0, width: CANVAS_W, height: CANVAS_H }, optimizeForSpeed: true });
      this.renderMs += t1 - t0;
      this.shotMs += Date.now() - t1;
    }
  }

  // Records until `test` (run in the page with __promo) holds, at least
  // `min` and at most `max` frames, then `after` frames more.
  async recordUntil(test, { min = 0, max = 600, after = 0, action, of = max } = {}) {
    let n = 0;
    while (n < max) {
      await this.record(1, action, n, of);
      n += 1;
      if (n >= min && (await this.run(test))) break;
    }
    if (n >= max) log(`  (${this.name}: condition not met within ${max} frames)`);
    await this.record(after, action, n, of);
    return n;
  }

  // Closes the current segment and opens the next one on the same running
  // game, for a shot that carries straight on from the last.
  async split(name) {
    await this.finish();
    await this.open(name);
  }

  // The clip, the sounds the game made while it was recorded, and the contact
  // sheet.
  async finish() {
    const n = this.shown;
    log(
      `  ${this.name}: ${n} frames (${(n / FPS).toFixed(2)} s), ` +
        `render ${(this.renderMs / Math.max(1, n)).toFixed(0)} ms/frame, screenshot ${(this.shotMs / Math.max(1, n)).toFixed(0)} ms/frame`
    );
    if (n === 0) return;
    const segments = path.join(OUT_DIR, 'segments');
    const heard = await this.page.evaluate((s) => window.__promo.closeSound(s), n / FPS + 2);
    await saveWav(this.page, path.join(segments, `${this.name}.wav`));
    if (heard) log(`    ${heard} sounds`);
    const frames = path.join(this.dir, 'f%04d.jpg');
    ffmpeg([
      '-framerate', String(FPS), '-i', frames,
      '-vf', 'crop=1920:1080',
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '12', '-pix_fmt', 'yuv420p',
      path.join(segments, `${this.name}.mp4`),
    ]);
    const sheets = path.join(OUT_DIR, 'sheets');
    fs.mkdirSync(sheets, { recursive: true });
    const rows = Math.max(1, Math.ceil(Math.ceil(n / 30) / 8));
    ffmpeg([
      '-framerate', String(FPS), '-i', frames,
      '-vf', `select='not(mod(n\\,30))',scale=320:-1,tile=8x${rows}`,
      '-frames:v', '1', '-update', '1',
      path.join(sheets, `${this.name}.png`),
    ]);
    // The clip holds everything from here on, and the frames are large.
    fs.rmSync(this.dir, { recursive: true, force: true });
  }
}

const hash = (text) => [...text].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);

// Carries the sound the page has just rendered (window.__promoWav) out to a file.
async function saveWav(page, file) {
  const size = await page.evaluate(() => window.__promoWav.length);
  const chunks = [];
  const CHUNK = 1 << 20;
  for (let o = 0; o < size; o += CHUNK) {
    const b64 = await page.evaluate(
      (o, len) => {
        const part = window.__promoWav.subarray(o, o + len);
        let bin = '';
        for (let i = 0; i < part.length; i += 0x8000) bin += String.fromCharCode(...part.subarray(i, i + 0x8000));
        return btoa(bin);
      },
      o,
      CHUNK
    );
    chunks.push(Buffer.from(b64, 'base64'));
  }
  fs.writeFileSync(file, Buffer.concat(chunks));
}

// ---------------------------------------------------------------------------
// The save every segment starts from: settings that keep panels readable and
// popups away, and an otherwise fresh Story Mode run. A segment layers what
// its shot needs on top.
// ---------------------------------------------------------------------------

async function seedBase(rec, extra = {}) {
  await rec.page.evaluate(async (extra) => {
    const g = window.__game;
    const mats = await import('/src/data/materials.ts');
    const tut = await import('/src/data/tutorial.ts');
    const settings = await import('/src/data/settings.ts');
    const r = g.registry;
    r.set('superpositionMode', false);
    r.set('storyScreensEnabled', true);
    r.set('storyLength', 'brief');
    r.set('fontScale', settings.FONT_SCALE_PRESETS[1].value);
    r.set('tutorialTipsSeen', Object.keys(tut.TUTORIAL_TIPS));
    r.set('tutorialTipsEnabled', false);
    r.set('worldLoreSeen', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    r.set('musicStyle', 'mute');
    r.set('epoch', 1);
    r.set('epochUnlocked', 1);
    r.set('playerForm', null);
    r.set('playerStats', { ...mats.DEFAULT_STATS });
    // Zero reads as "full" when a battle opens (BattleScene's savedHp), so
    // no segment inherits the bruises of the one before it.
    r.set('playerHp', 0);
    r.set('rivalDefeated', {});
    r.set('visitedWorlds', [1]);
    r.set('metGuardians', []);
    r.set('defeatedMaterials', []);
    r.set('discoveredMaterials', []);
    const resolveMaterial = (v) => {
      if (typeof v !== 'string') return v;
      const m = mats.findMaterialByName(v);
      if (!m) throw new Error(`seed: no material named "${v}"`);
      return m;
    };
    for (const [k, v] of Object.entries(extra)) {
      if (k === 'playerForm') r.set(k, v === null ? null : resolveMaterial(v));
      else if (k === 'defeatedMaterials' || k === 'discoveredMaterials')
        r.set(k, v.map((n) => { const m = resolveMaterial(n); return { name: m.name, type: m.type }; }));
      else r.set(k, v);
    }
  }, extra);
}

// ---------------------------------------------------------------------------
// The segments. Each is one shot or a run of shots recorded into one clip; the
// timing table in the build task decides how long each runs.
// ---------------------------------------------------------------------------

const ALL_GUARDIANS = ['noether', 'bloch', 'dresselhaus', 'landau', 'majorana', 'anderson', 'feynman', 'kondo', 'franklin', 'sklodowskaCurie'];

// Steps, unrecorded, until the battle just asked for has opened and the cover
// between the two scenes has lifted. The player is then set `speedRatio` times
// as fast as the opponent: over one, the player's pick is the first thing that
// happens; two or more, and there are two picks a round. Set here and not in
// the seed, since a wild's own stats carry a specimen roll.
async function intoBattle(rec, speedRatio = 1.5) {
  for (let i = 0; i < 90 && !(await rec.run(() => window.__game.scene.isActive('Battle'))); i++) await rec.skip(1);
  await rec.skip(2);
  await rec.run((P, ratio) => {
    const b = P.scene('Battle');
    b.playerStats = { ...b.playerStats, velocity: b.enemyStats.velocity * ratio };
    b.drawTurnPreview();
  }, speedRatio);
  await rec.skip(22);
}

// A battle against a wild of a world, started from that world the way an
// encounter starts one.
async function startWildBattle(rec, world, foeName, speedRatio) {
  await rec.start('Overworld', { world });
  await rec.run(async (P, { world, foeName }) => {
    const mats = await import('/src/data/materials.ts');
    const foe = foeName ? mats.findMaterialByName(foeName) : mats.getWildPool(world)[0];
    if (!foe) throw new Error(`no material named ${foeName}`);
    P.actions.stand();
    P.scene('Overworld').startBattle(foe, 1);
  }, { world, foeName });
  await intoBattle(rec, speedRatio);
}

// Puts the player `rowsBack` rows short of the world's pass, or of the hill of its
// guardian (`midTile`).
async function standBeforeGoal(rec, rowsBack, place = 'goalTile') {
  await rec.run((P, [place, rowsBack]) => P.standOn(P.scene('Overworld')[place].y + rowsBack, P.scene('Overworld')[place].x), [place, rowsBack]);
}

// A shot of the land without its interface: the player walking world `world`,
// the camera moving slowly in. `rowsBack` starts it that many rows short of the
// pass, where the golem stands.
async function landscape(rec, world, frames, { push = [1, 1.1], rowsBack, place = 'goalTile', form = null, beaten = world - 1, settle = 20, stand = false, epoch = 1 } = {}) {
  await seedBase(rec, {
    playerForm: form,
    metGuardians: ALL_GUARDIANS,
    visitedWorlds: Array.from({ length: world }, (_, i) => i + 1),
    rivalDefeated: Object.fromEntries(Array.from({ length: beaten }, (_, i) => [i + 1, true])),
    epoch,
  });
  // The way to a hill is walked straight, so its land is drawn anew until nothing lies on it.
  for (let i = 0; i < 40; i++) {
    if (i) {
      await rec.reseed(`${rec.name} ${i}`);
      await rec.run(() => window.__game.registry.remove('mapState'));
    }
    await rec.start('Overworld', { world, regenerate: i > 0 });
    if (place !== 'midTile' || (await rec.run((P, rows) => P.freeWay('midTile', rows), rowsBack))) break;
    if (i === 39) throw new Error(`${rec.name}: no land with a free way`);
  }
  if (rowsBack !== undefined) await standBeforeGoal(rec, rowsBack, place);
  rec.shoot({ clean: true, push });
  const act = [stand ? 'stand' : 'walk'];
  // Whoever stands near fades in first.
  if (rowsBack !== undefined) await rec.skip(24, ['stand']);
  await rec.skip(rowsBack === undefined ? settle : 5, act);
  await rec.record(frames, act);
  rec.shoot();
}

const attack = (rec, id) => rec.run((P, id) => P.scene('Battle').playerAttack(id), id);
const unlocked = (P) => !P.scene('Battle').turnLock;

// The quasiparticles of the montage: the move, a crystal that hosts it, and the
// world and the opponent it is thrown at.
const ATTACKS = [
  ['thermalFluctuation', null, 1, 'Sodium Chloride'],
  ['magneticField', 'Yttrium Iron Garnet', 6, 'Iron'],
  ['plasmonPulse', 'Silver', 2, 'Diamond'],
  ['entanglementSwap', 'Herbertsmithite', 8, 'YbRh₂Si₂'],
  ['chiralCurrent', 'MnBi₂Te₄', 4, 'Gallium Arsenide'],
  ['higgsOscillation', 'Niobium', 5, 'Lead'],
  ['helicalCurrent', 'Bi₂Te₃', 3, 'Bismuthene'],
  ['visonLoop', 'α-Ruthenium Trichloride', 7, 'Strontium Copper Borate'],
  ['heavyFermionPulse', 'Cerium Cobalt Indide', 9, 'Manganese'],
  ['decoherenceWave', 'Uranium Ditelluride', 10, 'Twisted CrI₃'],
];
const ATTACK_FRAMES = 60;

// The forms the player wears in turn, on the same step of the same road.
const FORMS = ['Graphene', 'Bi₂Te₃', 'Yttrium Iron Garnet', 'Gallium Arsenide', 'Niobium', 'Herbertsmithite', 'Barium Titanate', 'Uranium Ditelluride'];
const FORM_FRAMES = 26;

const GOLEM_WORLDS = [2, 5, 7, 9];
const GOLEM_FRAMES = 50;
const PORTRAIT_FRAMES = 40;

const SEGMENTS = {
  // The cold open: the first morning, the magma of the Defective Volcano, a golem in
  // the storm.
  async dawn(rec) {
    await landscape(rec, 1, 180, { push: [1, 1.18] });
  },
  async scars(rec) {
    await landscape(rec, 9, 100, { push: [1, 1.14, 427, 290] });
  },
  async looming(rec) {
    await landscape(rec, 4, 100, { push: [1, 1.3, 427, 300], rowsBack: 6, stand: true });
  },

  // The title without its buttons: the map, the crystals and the name.
  async logo(rec) {
    await seedBase(rec);
    await rec.run(() => localStorage.clear());
    await rec.start('Title');
    await rec.run(() => {
      const root = window.__game.scene.getScene('Title').children.list;
      const buttons = [];
      const visit = (o) => {
        if (o.type === 'Text' && !/WQM Logo/.test(o.style.fontFamily)) buttons.push(o);
        for (const c of o.list ?? []) visit(c);
      };
      root.forEach(visit);
      for (const o of buttons) o.setVisible(false);
    });
    rec.shoot({ push: [1, 1.07, 427, 150] });
    await rec.record(300);
  },

  // The player's own crystal, close.
  async hero(rec) {
    await seedBase(rec, { metGuardians: ALL_GUARDIANS });
    await rec.start('Overworld', { world: 1 });
    await rec.skip(20, ['walk']);
    rec.shoot({ clean: true, push: [2.1, 1.35, 427, 372] });
    await rec.record(100, ['walk']);
  },

  // Ten worlds in order, a forward walk in each. World 10's is taken near its
  // far end, where its horizon is in frame, and stands a little longer.
  async worlds(rec) {
    for (let world = 1; world <= 10; world++) await landscape(rec, world, world === 10 ? 75 : 45, { push: world % 2 ? [1, 1.1] : [1.1, 1], rowsBack: world === 10 ? 7 : undefined });
  },

  // The road up to a guardian, who stands in the light of their hill.
  async hill(rec) {
    await landscape(rec, 5, 120, { push: [1, 1.08, 427, 290], place: 'midTile', rowsBack: 14 });
  },

  // Silicon walking the Mean Fields, a wild Nickel Oxide and its question, the
  // right answer; then, as its own segment, the fight's opening exchange.
  async ambush(rec) {
    await seedBase(rec, { qumatessence: 140, metGuardians: ALL_GUARDIANS });
    await rec.start('Overworld', { world: 1 });
    // The walk is without the counter and the prompt, where the line stands. The question keeps its panel.
    await rec.run((P) => P.scene('Overworld').children.list.forEach((o) => o.type === 'Text' && o.depth >= 50 && o.setVisible(false)));
    await rec.skip(10, ['walk']);
    await rec.record(90, ['walk']);
    rec.shoot({ push: [1, 1.3, 427, 170] });
    log(`  question: ${await rec.run(async (P) => {
      P.actions.stand();
      return P.openEncounter('Nickel Oxide', '\\bNiO\\b');
    })}`);
    await rec.record(100, ['stand']);
    await rec.answer('Overworld');
    rec.shoot({ push: [1.3, 1.3, 427, 170] });
    await rec.recordUntil(() => window.__game.scene.isActive('Battle'), { max: 60 });
    // The camera of the new scene, which took the zoom over with its first frame.
    rec.shoot({ push: [1, 1] });
    await rec.split('battle-open');
    await rec.record(28);
    await attack(rec, 'thermalFluctuation');
    await rec.record(150);
  },

  // Ten quasiparticles, each thrown by a crystal that hosts it, without the
  // interface: ATTACK_FRAMES frames apiece, from the throw.
  async attacks(rec) {
    for (const [i, [id, form, world, foe]] of ATTACKS.entries()) {
      await seedBase(rec, { playerForm: form, metGuardians: ALL_GUARDIANS, unlockedMoves: ['thermalFluctuation', id], playerStats: { quantumness: 1, velocity: 3, correlation: 3 } });
      rec.shoot();
      await startWildBattle(rec, world, foe);
      rec.shoot({ clean: true, push: i % 2 ? [1.12, 1.02, 520, 210] : [1.02, 1.14, 520, 210] });
      await rec.skip(2);
      const hosted = await rec.run(async (P, id) => {
        const mats = await import('/src/data/materials.ts');
        return mats.canHost(P.scene('Battle').playerMaterial.type, mats.MOVES[id].class);
      }, id);
      if (!hosted) throw new Error(`${form} does not host ${id}`);
      await attack(rec, id);
      await rec.record(ATTACK_FRAMES);
    }
  },

  // The quasiparticle rule: Yttrium Iron Garnet, an insulating magnet, throws a
  // magnon into Bi₂Te₃, which has no magnetic order to host one, so the hit
  // lands double and ends the fight on the summary with its physics note. The
  // menu's 2x tag is held long enough to read first.
  async battle2x(rec) {
    // Weak enough that the opponent stands after the hit, and the line has its time.
    await seedBase(rec, { playerForm: 'Yttrium Iron Garnet', unlockedMoves: ['thermalFluctuation', 'magneticField'], visitedWorlds: [1, 2, 3], playerStats: { quantumness: 1, velocity: 2, correlation: 3 } });
    await startWildBattle(rec, 3, 'Bi₂Te₃');
    await rec.record(30);
    await attack(rec, 'magneticField');
    await rec.record(130);
  },

  // The player's crystal changing under the same walk: the same map, the same
  // steps, another form every FORM_FRAMES frames. Half of the forms cross one
  // world and half another, since the guardian of the middle would stop a
  // longer walk.
  async forms(rec) {
    const half = FORMS.length / 2;
    for (const [i, form] of FORMS.entries()) {
      const world = i < half ? 2 : 7;
      const step = (i % half) * FORM_FRAMES;
      await rec.reseed('forms');
      await seedBase(rec, { playerForm: form, metGuardians: ALL_GUARDIANS, visitedWorlds: [1, 2, 3, 4, 5, 6, 7] });
      await rec.start('Overworld', { world });
      rec.shoot({ clean: true });
      await rec.skip(16 + step, ['walk']);
      rec.shoot({ clean: true, push: [1.45, 1.75, 427, 300] });
      await rec.record(FORM_FRAMES, ['walk'], step, half * FORM_FRAMES);
    }
  },

  // A hybrid of two crystals among the hybrids of the Devouring Mirror, throwing a
  // Helical Lock, the quantum spin Hall edge mode.
  async hybrid(rec) {
    await seedBase(rec, {
      playerForm: 'HgTe/CdTe Quantum Well',
      metGuardians: ALL_GUARDIANS,
      visitedWorlds: Array.from({ length: 10 }, (_, i) => i + 1),
      unlockedMoves: ['thermalFluctuation', 'helicalCurrent'],
      playerStats: { quantumness: 4, velocity: 3, correlation: 4 },
    });
    await startWildBattle(rec, 10, 'Twisted Bilayer Graphene');
    rec.shoot({ clean: true, push: [1.25, 1, 330, 300] });
    await rec.record(45, null, 0, 100);
    await attack(rec, 'helicalCurrent');
    await rec.record(105, null, 45, 100);
  },

  // Each guardian alone in the dark, large, in the light of its own colour, on
  // one side of the frame and then on the other.
  async portraits(rec) {
    await seedBase(rec, { metGuardians: ALL_GUARDIANS });
    await rec.start('Hub');
    for (let i = 0; i < ALL_GUARDIANS.length; i++) {
      const name = await rec.run(async (P, { i, x }) => {
        const { OverworldScene } = await import('/src/scenes/OverworldScene.ts');
        const { FX_TEX } = await import('/src/art/fxTextures.ts');
        const who = OverworldScene.guardianRoster()[i];
        const s = P.scene('Hub');
        P.portrait?.destroy(true);
        const color = parseInt(who.labelColor.slice(1), 16);
        const dark = s.add.rectangle(427, 240, 854, 480, 0x05060f);
        const glow = s.add.image(x, 240, FX_TEX.glow).setDisplaySize(640, 640).setTint(color).setAlpha(0.3);
        const figure = who.avatar(s, 4.6);
        figure.setPosition(x, 244);
        P.portrait = s.add.container(0, 0, [dark, glow, figure]).setDepth(5000);
        return who.shortName;
      }, { i, x: i % 2 ? 610 : 244 });
      log(`  ${name}`);
      rec.shoot({ push: [1, 1.05] });
      await rec.skip(12);
      await rec.record(PORTRAIT_FRAMES);
    }
    await rec.run((P) => P.portrait.destroy(true));
  },

  // The meteor out of the sky, with the arena camera pulling back. Its three questions
  // are answered off camera.
  async meteor(rec) {
    await seedBase(rec, { metGuardians: ALL_GUARDIANS, visitedWorlds: [1, 2, 3, 4], unlockedMoves: ['thermalFluctuation', 'ultimateMeteor'], playerStats: { quantumness: 4, velocity: 3, correlation: 4 } });
    await startWildBattle(rec, 4, 'Gallium Arsenide');
    await rec.press('Battle', 'Meteor');
    for (let i = 0; i < 3; i++) {
      await rec.skip(16);
      await rec.answer('Battle');
    }
    rec.shoot({ clean: true });
    await rec.recordUntil((P) => P.scene('Battle').logFrame?.visible === false, { max: 300, after: 20 });
  },

  // Four golems in their passes, GOLEM_FRAMES frames apiece.
  async golems(rec) {
    for (const [i, world] of GOLEM_WORLDS.entries()) await landscape(rec, world, GOLEM_FRAMES, { push: i % 2 ? [1.75, 1.45, 427, 160] : [1.45, 1.75, 427, 160], rowsBack: 3, stand: true });
  },

  // World 3's golem under the boss banner, Yttrium Iron Garnet's magnon landing double
  // on the Bi₂Te₃ golem as it did on the wild.
  async 'boss-fight'(rec) {
    await seedBase(rec, { playerForm: 'Yttrium Iron Garnet', metGuardians: ALL_GUARDIANS, visitedWorlds: [1, 2, 3], rivalDefeated: { 1: true, 2: true }, unlockedMoves: ['thermalFluctuation', 'magneticField'], playerStats: { quantumness: 3, velocity: 3, correlation: 3 }, qumatessence: 600 });
    await rec.start('Overworld', { world: 3 });
    await standBeforeGoal(rec, 2);
    await rec.skip(4);
    await rec.run((P) => P.scene('Overworld').startBattle(P.scene('Overworld').getWorldRival(), 1, true));
    await intoBattle(rec);
    await attack(rec, 'magneticField');
    await rec.recordUntil(unlocked, { min: 20, max: 160, after: 3 });
    await rec.run((P) => {
      P.scene('Battle').opponentHp = Math.min(P.scene('Battle').opponentHp, 12);
    });
    await attack(rec, 'magneticField');
    await rec.record(110);
  },

  // The Devouring Mirror: the corridor and its horizon, the Adapted standing in
  // the pass; then the fight, the Adapted reshaping into a compound that hosts
  // each hit; then its later stages, ending on an Ultimate falling on the
  // player.
  async finale(rec) {
    const seed = (epoch) => ({
      playerForm: 'Yttrium Iron Garnet',
      metGuardians: ALL_GUARDIANS,
      visitedWorlds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      rivalDefeated: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [i + 1, true])),
      unlockedMoves: ['thermalFluctuation', 'magneticField'],
      playerStats: { quantumness: 6, velocity: 6, correlation: 6 },
      epoch,
      epochUnlocked: epoch,
      qumatessence: 1800,
    });
    const startFinaleBattle = async () => {
      await rec.run((P) => P.scene('Overworld').startBattle(P.scene('Overworld').getWorldRival(), 1, true));
      await intoBattle(rec);
    };
    const panelUp = (label) => eval(`(P) => !!P.visibleClickables('Battle').find((o) => o.type === 'Text' && o.text === ${JSON.stringify(label)})`);
    const untilSkip = async (test, max = 300) => {
      for (let i = 0; i < max && !(await rec.run(test)); i++) await rec.skip(1);
    };
    // The opponent's bar emptied by the next hit, which moves the finale on to
    // its next stage and raises that stage's panel.
    const lastHit = async () => {
      await rec.run((P) => {
        const b = P.scene('Battle');
        b.opponentHp = 1;
        b.updateBars();
      });
      await attack(rec, 'magneticField');
    };

    await seedBase(rec, seed(1));
    await rec.start('Overworld', { world: 10 });
    await standBeforeGoal(rec, 14);
    rec.shoot({ clean: true, push: [1, 1.15, 427, 180] });
    await rec.skip(26, ['stand']);
    await rec.record(150, ['walk']);
    await rec.split('finale-stand');
    await standBeforeGoal(rec, 4);
    rec.shoot({ clean: true, push: [1.25, 1.7, 427, 160] });
    await rec.skip(4);
    await rec.record(110, ['stand']);

    // Epoch 1: the Adapted reshaping on each hit, then the second stage.
    await rec.split('finale-fight');
    rec.shoot();
    await startFinaleBattle();
    await attack(rec, 'magneticField');
    await rec.recordUntil(unlocked, { min: 20, max: 200, after: 4 });
    await attack(rec, 'magneticField');
    await rec.record(Math.max(0, 270 - rec.count));
    for (let i = 0; i < 200 && !(await rec.run(unlocked)); i++) await rec.skip(1);
    await rec.split('finale-model');
    await lastHit();
    await rec.recordUntil(panelUp('Face it'), { max: 260, after: 15 });
    log(`  the second stage's panel at ${rec.count}`);
    await rec.press('Battle', 'Face it');
    await rec.record(110);

    // Epoch 3, where the last stage casts an Ultimate every turn: the first two
    // stages are passed off camera, and the recording picks up on the third
    // stage's panel.
    await rec.split('finale-quantum');
    await seedBase(rec, seed(3));
    await rec.start('Overworld', { world: 10 });
    await standBeforeGoal(rec, 2);
    await startFinaleBattle();
    await lastHit();
    await untilSkip(panelUp('Face it'));
    await rec.press('Battle', 'Face it');
    await untilSkip(unlocked);
    await lastHit();
    await untilSkip(panelUp('Battle!'));
    await rec.record(12);
    await rec.press('Battle', 'Battle!');
    await rec.recordUntil(unlocked, { max: 200, after: 4 });
    await attack(rec, 'magneticField');
    log(`  the last exchange from ${rec.count}`);
    await rec.record(260);
  },
};

// ---------------------------------------------------------------------------
// The cuts. A `cue` entry starts a score, `from` beats into it, whose tempo then sets
// the time: every piece after it lasts a number of its beats, so every cut lands on one. A
// piece is a captured segment, from `from` seconds of its own clip on, or
// `slices` of one, [start, beats] each; or a card on black, or black. `text`
// lines lie over a piece from `at` to `until` seconds (to its end if left
// out). `sound` is a one-shot at the piece's start. `flash` cuts in out of
// white; `fadeIn` and `fadeOut` are from and to black. `hush` is what is left of
// the music in a piece's last second.
//
// Every line of lettering obeys the rules in dev_notes/PROMO_VIDEO_BUILD_TASK.md:
// no dashes, no exclamation marks, no citations, no world numbers, nothing from
// the spoiler side of docs/storyline.md.
// ---------------------------------------------------------------------------

const WORLD_NAMES = ['The Mean Fields', 'The Periodic Desert', 'The Winding Borders', 'The Storm Flats', 'The Vortex Glacier', 'The Restless Coast', 'The Entangled Canyon', 'The Screened Lakes', 'The Defective Volcano', 'The Devouring Mirror'];
const ULTRAWORLD_NAMES = ['The Broken Fields', 'The Endless Desert', 'The Relentless Borders', 'The Silent Flats', 'The Flowing Glacier', 'The Ordered Coast', 'The Connected Canyon', 'The Coherent Lakes', 'The Resonant Volcano', 'The Inner Reflection'];
const every = (frames, beats, n, offset = 0) => Array.from({ length: n }, (_, i) => [(i * frames + offset) / BEATEN, beats]);

// A run of short shots out of one segment, each with a line of its own.
const labelled = (beats, bpm, lines) => lines.map((line, i) => ({ ...line, at: (i * beats * 60) / bpm, until: ((i + 1) * beats * 60) / bpm }));

const GUARDIAN_LINES = [
  ['Noether', '#ffe066', 'keeper of symmetry'],
  ['Bloch', '#8fe8ff', 'the wave in the lattice'],
  ['Dresselhaus', '#6ee8ba', 'the shape of carbon'],
  ['Landau', '#8fa0ff', 'the ladder of levels'],
  ['Majorana', '#9fffb0', 'its own mirror'],
  ['Anderson', '#e8b27a', 'the wave that stands still'],
  ['Feynman', '#ffa64a', 'every path at once'],
  ['Kondo', '#ff8f6a', 'the cloud around a spin'],
  ['Franklin', '#c9a8e0', 'rings of scattered light'],
  ['Skłodowska-Curie', '#d9e86a', 'the light of the atom'],
];
const ATTACK_LINES = [
  ['Phonons', '#ffb27a'],
  ['Magnons', '#ff8a8a'],
  ['Plasmons', '#7de6ff'],
  ['Spinons', '#8af0e2'],
  ['Chiral edges', '#ffe07a'],
  ['Higgs modes', '#cfeeff'],
  ['Helical edges', '#c79bff'],
  ['Visons', '#7de8c4'],
  ['Heavy fermions', '#ffc36a'],
  ['Majorana modes', '#f4f4ff'],
];

const CLOSE = { kind: 'end', text: 'Play it in your browser.', sub: 'joselado.github.io/world_of_quantum_materials', small: "Built on Aalto University's Advanced Quantum Materials course.", at: 1 };

const CUT = [
  { cue: 'overworld:1', bpm: 96, fadeIn: 1.2, level: 0.5 },
  { seg: 'dawn', beats: 5, fadeIn: 1 },
  { card: 'A Decoherence is spreading', beats: 3 },
  { seg: 'scars', beats: 3 },
  { card: 'through the quantum material worlds.', beats: 3 },
  { seg: 'looming', beats: 4, sound: 'rise', hush: 0.12 },
  { seg: 'logo', beats: 5, sound: 'boom', flash: 0.35 },
  { seg: 'hero', beats: 4, hush: 0.15, text: [{ kind: 'line', text: 'You are a quantum material.', at: 0.1 }] },

  // The first battle's score: its verse under the worlds, its chorus under the quasiparticles.
  { cue: 'battle:1', bpm: 160 },
  {
    seg: 'worlds',
    slices: [...every(45, 3, 9, 3), [9 * 1.5 + 0.1, 5]],
    sound: 'boom',
    flash: 0.25,
    text: [{ kind: 'line', side: 'top', text: 'Ten worlds to uncover the Decoherence.', at: 0.1, until: 5.6 }, ...labelled(3, 160, WORLD_NAMES.map((text) => ({ kind: 'place', text }))).map((l, i) => (i === 9 ? { ...l, until: 12 } : l))],
  },
  { seg: 'ambush', from: 0.3, beats: 16, text: [{ kind: 'line', side: 'top', text: 'Every wild crystal is a real material.', at: 0.1, until: 2.65 }] },
  { seg: 'battle-open', from: 0.2, beats: 8, sound: 'boom', flash: 0.2 },
  { seg: 'forms', slices: every(FORM_FRAMES, 2, 8), text: [{ kind: 'line', side: 'top', text: 'Become the crystals you defeat.', at: 0.1 }] },
  { seg: 'hybrid', from: 0.8, beats: 8, text: [{ kind: 'line', text: 'Fuse two into a new one.', at: 0.1 }] },
  { seg: 'attacks', slices: every(ATTACK_FRAMES, 3, 10), sound: 'boom', flash: 0.2, text: labelled(3, 160, ATTACK_LINES.map(([text, color]) => ({ kind: 'big', text, color }))) },
  { seg: 'battle2x', from: 0.2, beats: 10, text: [{ kind: 'line', side: 'mid', text: 'What a crystal cannot host hits it double.', at: 0.1 }] },
  { seg: 'hill', beats: 8, text: [{ kind: 'line', side: 'top', text: 'Ten guardians teach you on the way.', at: 0.1 }] },
  { seg: 'portraits', slices: every(PORTRAIT_FRAMES, 2, 10, 2), text: labelled(2, 160, GUARDIAN_LINES.map(([text, color], i) => ({ kind: 'guardian', text, color, side: i % 2 ? 'left' : 'right' }))) },
  { seg: 'meteor', from: 1, beats: 10, hush: 0.1 },

  // The last battle's score, from its organ on. The Adapted stands there when its verse begins.
  { cue: 'battle:10', bpm: 150 },
  { seg: 'golems', slices: every(GOLEM_FRAMES, 3, 4), sound: 'boom', text: [{ kind: 'line', side: 'top', text: 'A golem holds every pass.', at: 0.3, until: 4.5 }] },
  { seg: 'boss-fight', beats: 8 },
  { seg: 'finale', beats: 12, text: [{ kind: 'line', text: 'Something has watched you walk every world.', at: 0.2 }] },
  { seg: 'finale-stand', beats: 6, sound: 'boom' },
  { seg: 'finale-fight', beats: 8 },
  { seg: 'finale-model', from: 0.9, beats: 8 },
  { seg: 'finale-quantum', beats: 16 },
  { black: true, beats: 2, hush: 0 },

  // Its chorus.
  { cue: 'battle:10', bpm: 150, from: 128 },
  { seg: 'logo', beats: 18, sound: 'boom', flash: 0.35, fadeOut: 1.2, text: [CLOSE] },
];

// The half-minute cut, from the same segments.
const SHORT_CUT = [
  { cue: 'overworld:1', bpm: 96, fadeIn: 0.3, level: 0.5 },
  { card: 'A Decoherence is spreading.', beats: 3 },
  { seg: 'looming', beats: 3, sound: 'rise', hush: 0.12 },
  { seg: 'hero', beats: 4, hush: 0.15, text: [{ kind: 'line', text: 'You are a quantum material.', at: 0.1 }] },
  { cue: 'battle:1', bpm: 160, from: 80 },
  { seg: 'worlds', slices: every(45, 2, 10, 3), sound: 'boom', flash: 0.25, text: [{ kind: 'line', side: 'top', text: 'Ten worlds to uncover the Decoherence.', at: 0.1 }] },
  { seg: 'attacks', slices: every(ATTACK_FRAMES, 3, 5), text: labelled(3, 160, ATTACK_LINES.slice(0, 5).map(([text, color]) => ({ kind: 'big', text, color }))) },
  { seg: 'golems', slices: every(GOLEM_FRAMES, 2, 4) },
  { seg: 'boss-fight', beats: 5, hush: 0.1 },
  { cue: 'battle:10', bpm: 150, from: 128 },
  { seg: 'logo', beats: 16, sound: 'boom', flash: 0.35, fadeOut: 0.8, text: [{ ...CLOSE, at: 0.6 }] },
];

// The trailer of the Ultraquantum edition (promo-ultra.mjs has its scenes). Its music is
// that of the last fight, which climbs from a minor to an anthem in C major.
const ultraNames = ULTRAWORLD_NAMES.map((text) => ({ kind: 'place', text }));
const ultraAttacks = (n, beats) => ULTRA_ATTACK_FROM.slice(0, n).map((from, i) => [(i * ULTRA_ATTACK_FRAMES) / BEATEN + from, beats]);
const ultraAttackLines = ULTRA_ATTACKS.map(([, , , , text, color]) => ({ kind: 'big', text, color }));
// No button of the original game leads to the edition, so its address is the one that opens it.
const ULTRA_CLOSE = { ...CLOSE, sub: 'joselado.github.io/world_of_quantum_materials/?ultraquantum' };
const ULTRA_CUT = [
  { cue: 'overworld:last', bpm: 63, fadeIn: 0.8, level: 0.6 },
  { seg: 'uq-twin', beats: 3, fadeIn: 0.8, text: [{ kind: 'line', side: 'top', text: 'You know this road.', at: 0.5 }] },
  { seg: 'uq-twin', from: ULTRA_TWIN_FRAMES / BEATEN, beats: 3, flash: 0.7, text: [{ kind: 'line', side: 'top', text: 'Now look again.', at: 0.6 }] },
  { card: 'The ten worlds have another state.', beats: 3, sound: 'rise', hush: 0.12 },
  { seg: 'uq-logo', beats: 5, sound: 'boom', flash: 0.35, hush: 0.15 },

  { cue: 'battle:last1', bpm: 132 },
  { seg: 'uq-worlds', slices: [...every(ULTRA_WORLD_FRAMES, 2, 9, 3), [9 * 1.5 + 0.1, 5]], sound: 'boom', text: labelled(2, 132, ultraNames).map((l, i) => (i === 9 ? { ...l, until: 10.45 } : l)) },
  { seg: 'uq-state', beats: 9, text: [{ kind: 'line', side: 'top', text: 'Your crystal becomes ultraquantum.', at: 0.1 }] },
  { seg: 'uq-attacks', slices: ultraAttacks(8, 3), sound: 'boom', flash: 0.2, text: labelled(3, 132, ultraAttackLines) },
  { seg: 'uq-order', beats: 8, text: [{ kind: 'line', text: 'Put the physics in order.', at: 0.1, until: 2.4 }] },
  { seg: 'uq-hill', from: 0.3, beats: 8, text: [{ kind: 'line', side: 'top', text: 'Ten mirages learned from the guardians.', at: 0.1 }] },
  { seg: 'uq-portraits', slices: every(ULTRA_PORTRAIT_FRAMES, 2, 10, 1), text: labelled(2, 132, GUARDIAN_LINES.map(([text, color], i) => ({ kind: 'guardian', text: `${text}'s mirage`, color, side: i % 2 ? 'left' : 'right' }))) },
  { seg: 'uq-portal', beats: 6, text: [{ kind: 'line', side: 'top', text: 'Ultraportals open for a hybrid.', at: 0.1 }] },
  { seg: 'uq-weave', from: 0.9, beats: 8, hush: 0.1 },

  { cue: 'battle:last3', bpm: 132 },
  { seg: 'uq-golems', slices: every(ULTRA_GOLEM_FRAMES, 3, 4), sound: 'boom', text: [{ kind: 'line', side: 'top', text: 'The golems are back, and stronger.', at: 0.3, until: 5.1 }] },
  { seg: 'uq-maelstrom', from: 1.1, beats: 6, sound: 'boom', flash: 0.2 },
  { seg: 'uq-cataclysm', from: 2.7, beats: 8 },
  { seg: 'uq-house', beats: 4 },
  { seg: 'uq-hall', beats: 6, text: [{ kind: 'line', side: 'top', text: 'And this time something answers.', at: 0.1 }] },
  { seg: 'uq-last1', from: 2.1, beats: 3 },
  { seg: 'uq-last2', from: 0.7, beats: 3 },
  { seg: 'uq-last3', from: 1.3, beats: 8, hush: 0.1 },
  { cue: 'battle:last3', bpm: 132, from: 48 },
  { seg: 'uq-logo', beats: 18, sound: 'boom', flash: 0.35, fadeOut: 1.2, text: [ULTRA_CLOSE] },
];

const ULTRA_SHORT_CUT = [
  { cue: 'overworld:last', bpm: 63, fadeIn: 0.3, level: 0.6 },
  { seg: 'uq-twin', from: 0.96, beats: 2, text: [{ kind: 'line', side: 'top', text: 'You know this road.', at: 0.1 }] },
  { seg: 'uq-twin', from: ULTRA_TWIN_FRAMES / BEATEN, beats: 3, flash: 0.6, sound: 'rise', hush: 0.12, text: [{ kind: 'line', side: 'top', text: 'Now look again.', at: 0.4 }] },
  { cue: 'battle:last3', bpm: 132, from: 16 },
  { seg: 'uq-worlds', slices: every(ULTRA_WORLD_FRAMES, 2, 10, 3), sound: 'boom', flash: 0.25, text: [{ kind: 'line', side: 'top', text: 'The ten worlds have another state.', at: 0.1, until: 4.5 }] },
  { seg: 'uq-attacks', slices: ultraAttacks(4, 3), text: labelled(3, 132, ultraAttackLines.slice(0, 4)) },
  { seg: 'uq-golems', slices: every(ULTRA_GOLEM_FRAMES, 2, 4) },
  { seg: 'uq-cataclysm', from: 2.7, beats: 8, hush: 0.1 },
  { cue: 'battle:last3', bpm: 132, from: 48 },
  { seg: 'uq-logo', beats: 14, sound: 'boom', flash: 0.35, fadeOut: 0.8, text: [{ ...ULTRA_CLOSE, at: 0.6 }] },
];

// The cuts by the name of their file.
const CUTS = { preview: CUT, short: SHORT_CUT, ultra: ULTRA_CUT, 'ultra-short': ULTRA_SHORT_CUT };

function clipSeconds(file) {
  // No ffprobe on this machine: the duration is read off ffmpeg's banner.
  let out = '';
  try {
    execFileSync(FFMPEG, ['-hide_banner', '-i', file], { stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    out = String(e.stderr);
  }
  const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(out);
  if (!m) throw new Error(`no duration for ${file}`);
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

// The cut on the clock: each piece's first and last frame. A piece's end is
// rounded to a frame from the time since its cue began, so rounding never
// adds up and every cut stays within half a frame of its beat.
function timeline(cut) {
  const pieces = [];
  const cues = [];
  let bpm = 0;
  let beats = 0;
  let base = 0;
  let frame = 0;
  for (const piece of cut) {
    if (piece.cue) {
      base = frame;
      beats = 0;
      bpm = piece.bpm;
      cues.push({ ...piece, start: frame / FPS });
      continue;
    }
    const parts = piece.slices ?? [[piece.from ?? 0, piece.beats]];
    const cuts = parts.map(([from, n]) => {
      const start = frame;
      beats += n;
      frame = base + Math.round((beats * 60 * FPS) / bpm);
      return { from, frames: frame - start };
    });
    const frames = cuts.reduce((sum, c) => sum + c.frames, 0);
    pieces.push({ ...piece, cuts, frames, start: (frame - frames) / FPS });
  }
  return { pieces, cues, total: frame / FPS };
}

// How long a line's entrance runs before it stands still, seconds. A card
// drifts for as long as it is up, and is drawn whole.
const ENTRANCE = { line: 1, big: 0.6, place: 0.6, guardian: 0.7, end: 1.6 };

const letteringDir = (spec) => path.join(OUT_DIR, 'cards', `${spec.kind}-${hash(JSON.stringify(spec)).toString(36)}`);
const letteringOf = ({ at, until, ...spec }) => spec;

// Every line of the cuts, drawn frame by frame. A line whose frames are there
// already is left alone: its folder is named after all it says, how long it
// stands, and the page that draws it.
async function renderLettering(browser) {
  const style = fs.readFileSync(path.join(__dirname, 'promo-cards.html'), 'utf8');
  const stamp = path.join(OUT_DIR, 'cards', 'style');
  if (!fs.existsSync(stamp) || fs.readFileSync(stamp, 'utf8') !== style) fs.rmSync(path.join(OUT_DIR, 'cards'), { recursive: true, force: true });
  fs.mkdirSync(path.join(OUT_DIR, 'cards'), { recursive: true });
  fs.writeFileSync(stamp, style);
  const wanted = [];
  for (const cut of Object.values(CUTS))
    for (const piece of timeline(cut).pieces) {
      if (piece.card) wanted.push({ kind: 'card', text: piece.card, frames: piece.frames });
      for (const line of piece.text ?? []) wanted.push(letteringOf(line));
    }
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080 });
  await page.goto(`file://${path.join(__dirname, 'promo-cards.html')}`);
  await page.evaluate(() => Promise.all([document.fonts.load('60px "WQM Display"'), document.fonts.load('60px "WQM Mono"')]));
  let drawn = 0;
  for (const spec of wanted) {
    const dir = letteringDir(spec);
    if (fs.existsSync(path.join(dir, 'done'))) continue;
    if (/[—–!:;]|--/.test(`${spec.text}${spec.sub ?? ''}${spec.small ?? ''}`)) throw new Error(`lettering breaks the text rules: ${spec.text}`);
    fs.mkdirSync(dir, { recursive: true });
    const set = await page.evaluate((s) => window.show(s), spec);
    if (set.overflow) throw new Error(`lettering does not fit: ${spec.text}`);
    const n = spec.frames ?? Math.round(ENTRANCE[spec.kind] * FPS);
    for (let i = 0; i < n; i++) {
      await page.evaluate((t) => window.at(t), i / FPS);
      await page.screenshot({ path: path.join(dir, `f${String(i + 1).padStart(3, '0')}.png`), omitBackground: true, optimizeForSpeed: true });
    }
    fs.writeFileSync(path.join(dir, 'done'), JSON.stringify(spec));
    drawn += 1;
  }
  await page.close();
  log(`  ${wanted.length} lines, ${drawn} drawn`);
}

// The names the cut writes, checked against the game's own.
async function checkNames(page) {
  const wrong = await page.evaluate(
    async (worlds, ultraworlds, guardians) => {
      const { worldName } = await import('/src/data/materials.ts');
      const { ultraworldName } = await import('/src/ultraquantum/worldNames.ts');
      const { OverworldScene } = await import('/src/scenes/OverworldScene.ts');
      const roster = OverworldScene.guardianRoster().map((g) => g.shortName);
      return [...worlds.filter((n, i) => n !== worldName(i + 1)), ...ultraworlds.filter((n, i) => n !== ultraworldName(i + 1)), ...guardians.filter((n, i) => n !== roster[i])];
    },
    WORLD_NAMES,
    ULTRAWORLD_NAMES,
    GUARDIAN_LINES.map(([name]) => name)
  );
  if (wrong.length) throw new Error(`names the game does not have: ${wrong.join(', ')}`);
}

// Each piece is encoded on its own, its lettering burned in, to identical
// stream parameters, and the pieces are joined with the concat demuxer. The
// sound is the score, the game's own effects as each segment made them, and the
// one-shots, mixed so that the open is quiet and the battles are not, under a
// limiter that only catches the hardest hits.
async function assemble(cutName, style) {
  const cut = CUTS[cutName];
  const name = style === 'modern' ? cutName : `${cutName}-${style}`;
  const dir = path.join(OUT_DIR, `pieces-${cutName}`);
  fs.mkdirSync(dir, { recursive: true });
  const segments = path.join(OUT_DIR, 'segments');
  // Each input has a decoder of its own, and every thread of one holds full pictures. A piece
  // with a line for each world has a dozen inputs, so they get one or two threads each.
  const enc = ['-threads', '3', '-r', String(FPS), '-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-pix_fmt', 'yuv420p', '-an'];
  const { pieces, cues, total } = timeline(cut);
  const list = [];
  const sounds = [];
  const jobs = [];
  for (const piece of pieces) {
    let args;
    const dur = piece.frames / FPS;
    if (piece.black) args = ['-f', 'lavfi', '-i', `color=c=black:s=1920x1080:r=${FPS}`, '-frames:v', String(piece.frames), ...enc];
    else {
      args = [];
      let graph;
      if (piece.card) {
        args.push('-threads', '1', '-framerate', String(FPS), '-i', path.join(letteringDir({ kind: 'card', text: piece.card, frames: piece.frames }), 'f%03d.png'));
        graph = `[0:v]format=yuv420p,fade=t=out:st=${(dur - 0.25).toFixed(3)}:d=0.25`;
      } else {
        const src = path.join(segments, `${piece.seg}.mp4`);
        if (!fs.existsSync(src)) throw new Error(`segment ${piece.seg} has not been captured`);
        const has = Math.round(clipSeconds(src) * FPS);
        let at = piece.start;
        graph = piece.cuts
          .map(({ from, frames }, k) => {
            const first = Math.round(from * FPS);
            if (first + frames > has) throw new Error(`${piece.seg} holds ${has} frames, and the cut asks for ${first + frames}`);
            sounds.push({ file: path.join(segments, `${piece.seg}.wav`), from: first / FPS, len: frames / FPS, at, ring: k === piece.cuts.length - 1 });
            at += frames / FPS;
            // An input of its own for each slice, opened where the slice starts
            // and closed where it ends: whatever is decoded beyond what the
            // graph is asking for is held in memory.
            args.push('-threads', '2', '-ss', Math.max(0, (first - 0.1) / FPS).toFixed(4), '-t', ((frames + 2) / FPS).toFixed(4), '-i', src);
            return `[${k}:v]trim=end_frame=${frames},setpts=PTS-STARTPTS[s${k}];`;
          })
          .join('');
        graph += `${piece.cuts.map((_, k) => `[s${k}]`).join('')}concat=n=${piece.cuts.length}:v=1:a=0`;
      }
      if (piece.flash) graph += `,fade=t=in:st=0:d=${piece.flash}:c=white`;
      graph += '[base];';
      let last = 'base';
      (piece.text ?? []).forEach((line, k) => {
        const until = Math.min(line.until ?? dur, dur);
        const leaves = until < dur - 0.02 || !['line', 'end'].includes(line.kind) ? 0.2 : 0;
        args.push('-threads', '1', '-framerate', String(FPS), '-i', path.join(letteringDir(letteringOf(line)), 'f%03d.png'));
        const fade = leaves && line.kind === 'line' ? `,fade=t=out:st=${(until - line.at - leaves).toFixed(3)}:d=${leaves}:alpha=1` : '';
        graph += `[${k + (piece.cuts?.length ?? 1)}:v]format=rgba,tpad=stop_mode=clone:stop_duration=${Math.ceil(until - line.at)}${fade},setpts=PTS+${line.at.toFixed(4)}/TB[c${k}];`;
        graph += `[${last}][c${k}]overlay=eof_action=pass:enable='between(t,${line.at.toFixed(4)},${(until - 0.5 / FPS).toFixed(4)})'[v${k}];`;
        last = `v${k}`;
      });
      const fades = [piece.fadeIn && `fade=t=in:st=0:d=${piece.fadeIn}`, piece.fadeOut && `fade=t=out:st=${(dur - piece.fadeOut).toFixed(3)}:d=${piece.fadeOut}`].filter(Boolean);
      graph += `[${last}]${fades.length ? fades.join(',') : 'null'}[out]`;
      args.push('-filter_complex', graph, '-map', '[out]', '-frames:v', String(piece.frames), ...enc);
    }
    // A piece is named after what it is made of, so that a second assembly
    // encodes only what has changed.
    const made = args.filter((a) => a.endsWith('.mp4')).map((f) => fs.statSync(f).mtimeMs);
    for (const frames of args.filter((a) => a.endsWith('f%03d.png'))) {
      const dir = path.dirname(frames);
      const last = fs.readdirSync(dir).filter((f) => f.endsWith('.png')).sort().at(-1);
      made.push(hash(fs.readFileSync(path.join(dir, last), 'latin1')));
    }
    const out = path.join(dir, `${piece.seg ?? (piece.card ? 'card' : 'black')}-${hash(JSON.stringify([args, made])).toString(36)}.mp4`);
    if (!fs.existsSync(out)) jobs.push([...args, `${out}.part.mp4`]);
    // The rise is as long as it is, and ends where its piece does.
    if (piece.sound === 'rise') sounds.push({ file: path.join(OUT_DIR, 'audio', 'rise.wav'), from: Math.max(0, RISE - dur), len: Math.min(RISE, dur), at: piece.start + Math.max(0, dur - RISE), ring: false, gain: 2.2 });
    else if (piece.sound) sounds.push({ file: path.join(OUT_DIR, 'audio', `${piece.sound}.wav`), from: 0, len: 4, at: piece.start, gain: 1 });
    list.push(`file '${out}'`);
  }
  for (const old of fs.readdirSync(dir)) if (/\.mp4$/.test(old) && !list.some((l) => l.includes(`/${old}'`))) fs.rmSync(path.join(dir, old));
  // Four pieces at a time.
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (jobs.length) {
        const job = jobs.shift();
        await ffmpegSoon(job);
        fs.renameSync(job.at(-1), job.at(-1).replace('.part.mp4', ''));
      }
    })
  );
  fs.writeFileSync(path.join(dir, 'list.txt'), list.join('\n') + '\n');
  const video = path.join(dir, 'video.mp4');
  ffmpeg(['-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'), '-c', 'copy', video]);

  // Each score runs on for a moment under the start of the next and fades out
  // there; the last fades out with the picture, and one that ends in silence just
  // ends. The battle scores are mixed
  // about 3 dB hotter in the game than the others, and are brought level.
  const inputs = [];
  const graph = [];
  // Every input is as long as the cut: where one ends before the next has begun, amix
  // loses its clock and ends the whole mix there.
  const place = (file, chain, at) => {
    graph.push(`[${inputs.length}:a]${chain},adelay=${Math.round(at * 1000)}|${Math.round(at * 1000)},apad=whole_dur=${total.toFixed(3)}[a${inputs.length}]`);
    inputs.push(file);
  };
  cues.forEach((c, i) => {
    const end = cues[i + 1]?.start ?? total;
    const silent = pieces.some((p) => p.hush === 0 && Math.abs(p.start + p.frames / FPS - end) < 0.01);
    const tail = i + 1 < cues.length && !silent ? 0.8 : 0;
    const len = end - c.start + tail;
    const fadeOut = tail || (silent ? 0.05 : 1.5);
    const from = ((c.from ?? 0) * 60) / c.bpm;
    place(scoreFile(c.cue, style), `atrim=${from.toFixed(4)}:${(from + len).toFixed(4)},asetpts=PTS-STARTPTS,volume=${c.level ?? (/battle/.test(c.cue) ? 0.62 : 0.55)},afade=t=in:st=0:d=${c.fadeIn ?? 0.02},afade=t=out:st=${(len - fadeOut).toFixed(3)}:d=${fadeOut}`, c.start);
  });
  // Under a hushed piece the music holds its breath, and is back at once on
  // the piece that follows.
  const hush = pieces
    .filter((p) => p.hush !== undefined)
    .map((p) => {
      const end = p.start + p.frames / FPS;
      return `(1-${1 - p.hush}*clip((t-${(end - Math.min(p.frames / FPS, 1.2)).toFixed(3)})/0.35,0,1)*clip((${end.toFixed(3)}-t)/0.02,0,1))`;
    });
  graph.push(`${inputs.map((_, i) => `[a${i}]`).join('')}amix=inputs=${inputs.length}:normalize=0:duration=longest,volume='${hush.join('*') || 1}':eval=frame[music]`);
  const scores = inputs.length;
  for (const s of sounds) {
    // A sound rings on past the cut that ends its shot, and fades.
    const ring = s.ring === false ? 0.25 : 0.6;
    place(s.file, `atrim=${s.from.toFixed(3)}:${(s.from + s.len + ring).toFixed(3)},asetpts=PTS-STARTPTS,volume=${s.gain ?? 1.3},afade=t=out:st=${s.len.toFixed(3)}:d=${ring}`, s.at);
  }
  const audio = path.join(dir, 'audio.wav');
  const effects = inputs.slice(scores).map((_, i) => `[a${scores + i}]`);
  // The limiter works at four times the rate, since a peak can lie between two samples.
  graph.push(`[music]${effects.join('')}amix=inputs=${effects.length + 1}:normalize=0:duration=longest,atrim=0:${total.toFixed(3)},aresample=176400,alimiter=limit=0.64:attack=4:release=80:level=false,aresample=44100[mix]`);
  ffmpeg([...inputs.flatMap((f) => ['-i', f]), '-filter_complex', graph.join(';'), '-map', '[mix]', audio]);

  const final = path.join(OUT_DIR, `${name}.mp4`);
  ffmpeg(['-i', video, '-i', audio, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', final]);
  const lasts = clipSeconds(final);
  if (Math.abs(lasts - total) > 0.1) throw new Error(`${name}.mp4 lasts ${lasts} s and the cut ${total.toFixed(2)} s`);
  const sheets = path.join(OUT_DIR, 'sheets');
  fs.mkdirSync(sheets, { recursive: true });
  ffmpeg(['-i', final, '-vf', `fps=2,scale=320:-1,tile=8x${Math.ceil((total * 2) / 8)}`, '-frames:v', '1', '-update', '1', path.join(sheets, `cut-${name}.png`)]);
  log(`  ${path.relative(REPO_DIR, final)}: ${lasts.toFixed(2)} s`);
  for (const p of pieces) log(`    ${p.start.toFixed(2).padStart(6)} s  ${p.seg ?? p.card ?? 'black'}`);
}

// ---------------------------------------------------------------------------
// The sound. The scores are procedural (src/audio/music.ts), so each is
// rendered offline through music.renderScore, the same mix the game plays. The
// one-shots are a trailer's own and belong to no moment of the game: the low
// hit under the name, and the noise that rises into it.
// ---------------------------------------------------------------------------

// How long the rise lasts, seconds.
const RISE = 2.5;

const scoreFile = (score, style) => path.join(OUT_DIR, 'audio', `${style}-${score.replace(':', '-')}.wav`);

async function renderAudio(page, style) {
  fs.mkdirSync(path.join(OUT_DIR, 'audio'), { recursive: true });
  const slots = {};
  for (const cut of Object.values(CUTS)) {
    const { cues, total } = timeline(cut);
    cues.forEach((c, i) => {
      const slot = (slots[c.cue] ??= { bpm: c.bpm, seconds: 0 });
      slot.seconds = Math.max(slot.seconds, ((c.from ?? 0) * 60) / c.bpm + (cues[i + 1]?.start ?? total) - c.start + 2);
    });
  }
  for (const [score, { bpm, seconds }] of Object.entries(slots)) {
    const played = await page.evaluate(
      async (score, style, seconds) => {
        const load = (p) => import(p);
        const [{ music }, { addLastScores }] = await Promise.all([load('/src/audio/music.ts'), load('/src/ultraquantum/scores.ts')]);
        addLastScores();
        const [{ modernScore }, { SCORES }] = await Promise.all([load('/src/audio/modernScores.ts'), load('/src/audio/music.ts')]);
        window.__promo.wav(await music.renderScore(score, style, seconds), seconds);
        return (style === 'modern' ? modernScore(score) : SCORES?.[score])?.bpm;
      },
      score,
      style,
      seconds
    );
    if (played && played !== bpm) throw new Error(`${score} runs at ${played} beats a minute, and the cut counts ${bpm}`);
    await saveWav(page, scoreFile(score, style));
    log(`  ${score}, ${seconds.toFixed(1)} s`);
  }
  for (const name of ['boom', 'rise']) {
    await page.evaluate(async (name, RISE) => {
      const ctx = new OfflineAudioContext(2, 44100 * 5, 44100);
      const noise = ctx.createBuffer(1, 44100 * 5, 44100);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const voice = (source, shape, filter) => {
        const g = ctx.createGain();
        shape(g.gain);
        if (filter) source.connect(filter).connect(g);
        else source.connect(g);
        g.connect(ctx.destination);
        source.start(0);
      };
      const hiss = () => {
        const s = ctx.createBufferSource();
        s.buffer = noise;
        return s;
      };
      if (name === 'boom') {
        const low = ctx.createOscillator();
        low.frequency.setValueAtTime(98, 0);
        low.frequency.exponentialRampToValueAtTime(33, 0.7);
        voice(low, (g) => (g.setValueAtTime(0.0001, 0), g.exponentialRampToValueAtTime(0.85, 0.012), g.exponentialRampToValueAtTime(0.0001, 3)));
        const dull = ctx.createBiquadFilter();
        dull.type = 'lowpass';
        dull.frequency.setValueAtTime(2600, 0);
        dull.frequency.exponentialRampToValueAtTime(90, 1.4);
        voice(hiss(), (g) => (g.setValueAtTime(0.35, 0), g.exponentialRampToValueAtTime(0.0001, 1.8)), dull);
      } else {
        const band = ctx.createBiquadFilter();
        band.type = 'bandpass';
        band.Q.value = 1.4;
        band.frequency.setValueAtTime(180, 0);
        band.frequency.exponentialRampToValueAtTime(5200, RISE - 0.05);
        voice(hiss(), (g) => (g.setValueAtTime(0.0001, 0), g.exponentialRampToValueAtTime(0.4, 2.42), g.linearRampToValueAtTime(0, 2.5)), band);
      }
      window.__promo.wav(await ctx.startRendering(), 5);
    }, name, RISE);
    await saveWav(page, path.join(OUT_DIR, 'audio', `${name}.wav`));
  }
}

// ---------------------------------------------------------------------------

async function main() {
  const argv = process.argv.slice(2);
  if (argv.includes('--list')) {
    console.log([...Object.keys(SEGMENTS), ...Object.keys(ULTRA_SEGMENTS)].join('\n'));
    return;
  }
  const scaleArg = argv.find((a) => a.startsWith('--scale='));
  const scale = scaleArg ? Number(scaleArg.split('=')[1]) : 2.25;
  const style = argv.includes('--music=classic') ? 'classic' : 'modern';
  const wanted = argv.filter((a) => !a.startsWith('--'));
  for (const w of wanted) if (!SEGMENTS[w] && !ULTRA_SEGMENTS[w]) throw new Error(`unknown segment "${w}" (try --list)`);
  if (argv.includes('--assemble')) {
    log('=== assemble ===');
    const one = argv.find((a) => a.startsWith('--cut='))?.split('=')[1];
    if (one && !CUTS[one]) throw new Error(`unknown cut "${one}" (${Object.keys(CUTS).join(', ')})`);
    for (const name of one ? [one] : Object.keys(CUTS)) await assemble(name, style);
    await gameServer.close();
    return;
  }
  const names = wanted.length ? wanted : [...Object.keys(SEGMENTS), ...Object.keys(ULTRA_SEGMENTS)];
  log(`Scale ${scale}x, segments: ${names.join(', ')}`);

  fs.mkdirSync(OUT_DIR, { recursive: true });
  const { browser, drawnBy } = await launchChrome(puppeteer, {
    args: [`--window-size=${CANVAS_W},${CANVAS_H}`, '--autoplay-policy=no-user-gesture-required'],
    protocolTimeout: 600000,
  });
  log(`Drawn by ${drawnBy}`);
  try {
    // The game, at rest and in the hands of the script. The Ultraquantum edition is a page
    // of its own.
    const open = async (query = '') => {
      const page = await browser.newPage();
      page.on('pageerror', (e) => log(`  page error: ${e.message}`));
      await page.setViewport({ width: CANVAS_W, height: CANVAS_H, deviceScaleFactor: scale });
      await page.evaluateOnNewDocument(installPageHooks);
      await page.goto(`${GAME_URL}&scale=${scale}${query}`, { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => window.__game && window.__game.scene.getScenes(true).length, { timeout: 60000 });
      await sleep(1500);
      await installPromoHelpers(page);
      return page;
    };
    const making = argv.includes('--audio') || argv.includes('--cards');
    if (making) {
      const page = await open();
      if (argv.includes('--cards')) {
        log('=== cards ===');
        await checkNames(page);
        await renderLettering(browser);
      }
      if (argv.includes('--audio')) {
        log('=== audio ===');
        await renderAudio(page, style);
      }
      await page.close();
      if (!wanted.length) return;
    }
    for (const [segments, query] of [[SEGMENTS, ''], [ULTRA_SEGMENTS, '&ultraquantum']]) {
      const some = names.filter((name) => segments[name]);
      if (!some.length) continue;
      const page = await open(query);
      await page.bringToFront();
      const rec = new Recorder(page);
      for (const name of some) {
        log(`=== ${name} ===`);
        // Seeded off the segment's name, so a segment draws the same map,
        // wilds and questions however the list around it changes.
        await rec.begin(name);
        await segments[name](rec);
        await rec.finish();
      }
      await page.close();
    }
  } finally {
    await browser.close();
    await gameServer.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
