// Driving the running game from Puppeteer: the few things every scripted look
// at a scene needs, in one place. Each takes the page first.
//
// Waits here are on frames and on the game's own state, never on a number of
// milliseconds: a timer in the game counts frames, so under software WebGL it
// runs several times slower than the wall clock (DEVELOPMENT.md's "Full-playthrough
// and component checks").

export const CANVAS_W = 854;
export const CANVAS_H = 480;
export const SCENES = ['Title', 'Hub', 'Overworld', 'Battle', 'LastEnding'];

const LONGEST_WAIT_MS = 20000;

// Resolves once `fn(arg)` is truthy in the page, false if `timeout` real ms
// pass first. Any error but the timeout itself is thrown on, so a dead
// renderer is still seen as one.
export async function until(page, fn, arg = null, timeout = 20000) {
  // In pieces shorter than the time one call to the browser may take
  // (`protocolTimeout`). A single longer wait ends as a protocol error, which
  // reads like a dead browser when only the game did not get there.
  const end = Date.now() + timeout;
  for (;;) {
    try {
      await page.waitForFunction(fn, { timeout: Math.max(1, Math.min(LONGEST_WAIT_MS, end - Date.now())), polling: 40 }, arg);
      return true;
    } catch (e) {
      if (e?.name !== 'TimeoutError') throw e;
      if (Date.now() >= end) return false;
    }
  }
}

// Lets `n` whole frames of the game go by.
export async function frames(page, n = 3) {
  const from = await page.evaluate(() => window.__game.loop.frame);
  return until(page, (target) => window.__game.loop.frame >= target, from + n, 30000);
}

export const activeScenes = (page) => page.evaluate(() => window.__game.scene.getScenes(true).map((s) => s.scene.key));

// SceneManager.start from outside a scene stops nothing, so whatever runs is
// stopped first; otherwise the old scene stays up underneath the new one.
export const jumpToScene = (page, key, data = {}) =>
  page.evaluate(
    ({ keys, key, data }) => {
      const g = window.__game;
      for (const k of keys) if (g.scene.isActive(k) || g.scene.isSleeping(k)) g.scene.stop(k);
      g.scene.start(key, data);
    },
    { keys: SCENES, key, data }
  );

// Every button a player could press now: interactive, enabled, and visible
// with every container it sits in. `x`/`y` is its centre on the canvas.
export const buttons = (page) =>
  page.evaluate(() => {
    const out = [];
    const walk = (list) => {
      for (const o of list) {
        if (!o.visible || o.alpha === 0) continue;
        if (o.input && o.input.enabled && typeof o.text === 'string' && o.text.trim()) {
          const b = o.getBounds();
          out.push({ text: o.text, shown: o._text ?? o.text, x: b.centerX, y: b.centerY });
        }
        if (o.list) walk(o.list);
      }
    };
    for (const s of window.__game.scene.getScenes(true)) walk(s.children.list);
    return out;
  });

// Waits out the press grace (src/ui/pressGrace.ts), in which the buttons that
// have just taken the place of others take no press: a script presses sooner
// after a rebuild than any reader does.
export const pressable = (page) =>
  until(page, async () => !(await import('/src/ui/pressGrace.ts').catch(() => null))?.inPressGrace(), null, 5000);

// Waits out a change of scene that is under way (src/ui/sceneChange.ts), in
// which the scene being left is still the active one and takes no press.
export const arrived = (page) =>
  until(
    page,
    async () => {
      const m = await import('/src/ui/sceneChange.ts').catch(() => null);
      return !m?.isLeaving || !window.__game.scene.getScenes(true).some((s) => m.isLeaving(s));
    },
    null,
    10000
  );

const find = (list, wanted) => {
  for (const w of wanted) {
    const hit = list.find((b) => b.text === w || b.shown === w) ?? list.find((b) => b.text.startsWith(w) || b.shown.startsWith(w));
    if (hit) return hit;
  }
  return null;
};

// Whether any of these buttons is on offer once the screen has settled.
export async function offers(page, wanted) {
  await frames(page, 2);
  return !!find(await buttons(page), wanted);
}

// Presses the first of `wanted` (whole label, else its beginning, in English or as
// it is shown) with the
// mouse, waiting up to `wait` ms for one to appear. The press has to reach the
// button: one that lies under something else, or off the canvas, comes back as
// `clicked: null` with `blocked` naming it, as it would be dead to a player.
export async function clickText(page, wanted, { wait = 8000 } = {}) {
  const deadline = Date.now() + wait;
  let list = [];
  for (;;) {
    list = await buttons(page);
    if (find(list, wanted)) break;
    if (Date.now() >= deadline) return { clicked: null, available: list.map((b) => b.text) };
    await frames(page, 1);
  }
  // Phaser takes a new object into its input list on the next frame, and a
  // panel may still be laying itself out on the one it appeared in.
  let blocked = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    await frames(page, 2);
    await pressable(page);
    list = await buttons(page);
    const target = find(list, wanted);
    if (!target) break;
    await page.evaluate(({ text, x, y }) => {
      window.__qmHit = null;
      const arm = (l) => {
        for (const o of l) {
          if (o.input && o.text === text) {
            const b = o.getBounds();
            // Heard on the button's own emit, which Phaser calls only for the
            // object its hit test found, and before any handler that may
            // destroy the button.
            if (Math.abs(b.centerX - x) < 1 && Math.abs(b.centerY - y) < 1) {
              o.emit = function (event, ...args) {
                if (event === 'pointerdown') window.__qmHit = text;
                return Object.getPrototypeOf(o).emit.call(o, event, ...args);
              };
            }
          }
          if (o.list) arm(o.list);
        }
      };
      for (const s of window.__game.scene.getScenes(true)) arm(s.children.list);
    }, target);
    // From the canvas to the window: a phone shows the canvas smaller, between two margins.
    const at = await page.evaluate(({ x, y }) => {
      const { canvas, scale } = window.__game;
      const box = canvas.getBoundingClientRect();
      return { x: box.left + (x * box.width) / scale.gameSize.width, y: box.top + (y * box.height) / scale.gameSize.height };
    }, target);
    await page.mouse.click(at.x, at.y);
    if (await page.evaluate(() => window.__qmHit)) return { clicked: target.text };
    blocked = target.text;
  }
  return { clicked: null, blocked, available: list.map((b) => b.text) };
}

// Puts `__drawnBounds(object)` into the page: the box an object really fills on
// the canvas. For most it is getBounds(). A layer of a guardian's portrait is a
// square picture, turning, whose corners are empty, so it is measured on what
// is painted in it.
export const installDrawnBounds = (page) =>
  page.evaluate(() => {
    if (window.__drawnBounds) return;
    const N = 48;
    const painted = new Map();
    const points = (o) => {
      const key = o.texture.key;
      if (!painted.has(key)) {
        const c = document.createElement('canvas');
        c.width = c.height = N;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(o.frame.source.image, 0, 0, N, N);
        const { data } = ctx.getImageData(0, 0, N, N);
        const list = [];
        for (let i = 0; i < N * N; i++) if (data[4 * i + 3] > 50) list.push([((i % N) + 0.5) / N, (Math.floor(i / N) + 0.5) / N]);
        painted.set(key, list);
      }
      return painted.get(key);
    };
    window.__drawnBounds = (o) => {
      if (!o.texture || !String(o.texture.key).startsWith('guardian-')) return o.getBounds();
      const m = o.getWorldTransformMatrix();
      const b = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
      for (const [u, v] of points(o)) {
        const x = u * o.width - o.displayOriginX;
        const y = v * o.height - o.displayOriginY;
        const [px, py] = [m.a * x + m.c * y + m.tx, m.b * x + m.d * y + m.ty];
        b.left = Math.min(b.left, px);
        b.right = Math.max(b.right, px);
        b.top = Math.min(b.top, py);
        b.bottom = Math.max(b.bottom, py);
      }
      return b;
    };
  });

// The open panel's drawn extent in canvas pixels, null when none is open.
// Text measured by what it holds, so an empty label counts for nothing.
export const panelBounds = async (page) => {
  await installDrawnBounds(page);
  return page.evaluate(() => {
    const s = window.__game.scene.getScenes(true).find((sc) => sc.dialogueContainer && sc.dialogueContainer.active);
    if (!s) return null;
    const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
    const culprit = {};
    const walk = (list) => {
      for (const o of list) {
        if (!o.visible || o.alpha === 0) continue;
        if (o.list) {
          walk(o.list);
          continue;
        }
        if (typeof o.getBounds !== 'function' || o.type === 'Graphics' || (o.text !== undefined && !String(o.text).trim())) continue;
        const b = window.__drawnBounds(o);
        for (const [side, v, less] of [['left', b.left, 1], ['top', b.top, 1], ['right', b.right, 0], ['bottom', b.bottom, 0]]) {
          if (less ? v < box[side] : v > box[side]) {
            box[side] = v;
            culprit[side] = o.text ? String(o.text).slice(0, 40) : o.type;
          }
        }
      }
    };
    walk(s.dialogueContainer.list);
    return { ...box, culprit };
  });
};

// The sides of the open panel that leave the canvas, as readable text; empty
// when it fits.
export async function panelOverflow(page) {
  const b = await panelBounds(page);
  if (!b) return ['no panel is open'];
  const out = [];
  if (b.left < -0.5) out.push(`left ${b.left.toFixed(0)} ("${b.culprit.left}")`);
  if (b.top < -0.5) out.push(`top ${b.top.toFixed(0)} ("${b.culprit.top}")`);
  if (b.right > CANVAS_W + 0.5) out.push(`right ${b.right.toFixed(0)} > ${CANVAS_W} ("${b.culprit.right}")`);
  if (b.bottom > CANVAS_H + 0.5) out.push(`bottom ${b.bottom.toFixed(0)} > ${CANVAS_H} ("${b.culprit.bottom}")`);
  return out;
}
