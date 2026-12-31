import Phaser from 'phaser';
import { killTweensDeep } from '../art/crystals';
import { blend } from '../art/colors';
import { run } from '../art/guardians/figure';
import { ensureFxTextures, FX_TEX } from '../art/fxTextures';
import { addCanvasTexture } from '../art/paintedTexture';
import { keepPicture } from '../art/keptPictures';
import { FLAME, ensureFlame } from './shaft';

// The aura of the ultraquantum state: a flame that covers the crystal and is fed from the
// ground around it. Streams of light run in over the ground, turn as they come and rise as
// three ribbons in the crystal's own colour, each with a white core, which wind up around it
// and close in a tip above it. Surges of light run along them, and rings close in and climb
// between them. The ribbons are wound against the way they turn, and this is what makes them
// run inwards and climb to the eye. They pass behind the crystal and in front of it, so the
// flame hangs in the crystal's container in two halves, one below everything there and one on
// top.
//
// It is painted once per colour as a film. The ribbons are a third of a turn
// apart, so the film closes after a third of a turn. They are painted and not
// only added light, so that they show on a bright meadow too.

// A cell of the film in pixels of the arena, with the crystal's middle at its
// CX, CY.
const [W, H, CX, CY] = [300, 264, 150, 172];
const FRAMES = 18;
const COLUMNS = 6;
const RIBBONS = 3;
const RINGS = 3;
const STEPS = 56;
const LOOP_MS = 430;
// The ground it stands on, how far it reaches over it, and the turns of a ribbon on the way.
const FOOT = CY + 52;
const TALL = 214;
const TURNS = 1.1;
const GROUND_TURNS = 0.62;
// Its radius where it is widest and at the foot, how far out the streams on the ground begin,
// and how much of the path they are. They end a little inside the flame (LANDS), under the
// ribbons that rise there.
const BELLY = 78;
const FOOT_WIDE = 0.84 * BELLY;
const REACH = 148;
const INFLOW = 0.45;
// The halo of a guardian gathers from less far, so that it stays inside the box of the figure.
const HALO_INFLOW = 0.17;
const LANDS = 0.06;
const STREAMS = 9;
// How much broader and stronger the light is that lies on the ground.
const SOFT = 1.5;
const GROUND_LIGHT = 1.4;
const POOL = 0.9 * REACH;
// How flat a circle on the ground is seen.
const FLAT = 0.25;
// How far the tip leans to a side, and how much shorter the lowest of the tongues is.
const LEAN = 11;
const UNEVEN = 0.24;
// The colour of the film that the halo of a guardian is shown with (addHalo).
const HALO = 0xffffff;
// The one of the film that the enemies on a map share (addCrowdWhirl): white, with the
// broad ribbons of a fight.
const CROWD = 0xfffffe;
// The size of the crystal that the film is painted around.
const PAINTED_FOR = 55;

// A sheet holds one row of the film, so that each goes to the graphics card in a
// frame of its own: first the sheets of the half behind, then those of the front.
const SHEETS = (2 * FRAMES) / COLUMNS;
interface Film {
  canvases: HTMLCanvasElement[];
  // The body of the flame (paintBody), which every drawing bends; the halo has none.
  body?: HTMLCanvasElement;
  done: number;
}
const films = new Map<number, Film>();
const keyOf = (color: number, sheet: number) => `whirl-${color.toString(16)}-${sheet}`;

// A colour that is seen as light, for a crystal that is nearly black.
export function lightOf(color: number): number {
  const brightest = Math.max((color >> 16) & 255, (color >> 8) & 255, color & 255);
  return brightest < 150 ? blend(color, 0xc9d4ff, 1 - brightest / 200) : color;
}

// The colour of the flame of a crystal: its own hue as light, never paler than PURE, so that
// the flame shows on snow and before a bright sky too. A grey one leans to the blue of steel.
const BRIGHT = 214;
const PURE = 0.46;
const STEEL = [0.42, 0.2, 0];
export function flameOf(color: number): number {
  const channels = [(color >> 16) & 255, (color >> 8) & 255, color & 255];
  const brightest = Math.max(...channels, 1);
  // How much of each channel is missing.
  const own = channels.map((c) => 1 - c / brightest);
  const grey = Math.max(0, 1 - Math.max(...own) / 0.16);
  const hue = own.map((c, i) => c + grey * STEEL[i]);
  const more = Math.max(1, PURE / Math.max(...hue));
  return hue.reduce((all, c) => (all << 8) | Math.round(Math.max(BRIGHT, brightest) * (1 - Math.min(1, c * more))), 0);
}

// When a film other than the shared one of a map was last painted at. That one waits for
// the others, so that no frame paints two (crowdOf).
let paintingAt = -Infinity;
const PAINT_REST_MS = 80;
// Paints that one for a scene that has more to paint, before the rest; true once it is there.
export function paintCrowd(textures: Phaser.Textures.TextureManager): boolean {
  paintingAt = performance.now();
  return paintWhirl(textures, CROWD);
}

// Paints the next drawing of the film of `color`; true once it is a texture.
export function paintWhirl(textures: Phaser.Textures.TextureManager, color: number): boolean {
  keepPicture(`whirl-${color}`, ...Array.from({ length: SHEETS }, (_, sheet) => keyOf(color, sheet)));
  let film = films.get(color);
  if (!film) {
    if (textures.exists(keyOf(color, SHEETS - 1))) return true;
    const canvases = Array.from({ length: SHEETS }, () => Object.assign(document.createElement('canvas'), { width: W * COLUMNS, height: H }));
    films.set(color, (film = { canvases, body: color === HALO ? undefined : paintBody(filmColor(color)), done: 0 }));
  }
  // One that was left halfway may have lost its first sheets since (art/keptPictures.ts).
  if (film.done > FRAMES && !textures.exists(keyOf(color, 0))) film.done = FRAMES;
  if (color !== CROWD) paintingAt = performance.now();
  if (film.done < FRAMES) {
    drawCell(film, film.done, filmColor(color));
  } else {
    const sheet = film.done - FRAMES;
    const texture = addCanvasTexture(textures, keyOf(color, sheet), film.canvases[sheet]);
    for (let i = 0; i < COLUMNS; i++) texture.add(i, 0, i * W, 0, W, H);
  }
  film.done += 1;
  if (film.done < FRAMES + SHEETS) return false;
  films.delete(color);
  return true;
}

// Paints it one drawing a frame while the panel before a fight is read (`reading`), since
// the whole film is too much for the frame in which the fight begins. What is left then is
// painted there.
export function paintWhirlAhead(scene: Phaser.Scene, color: number, reading: () => boolean) {
  const paint = () => {
    if (!reading() || paintWhirl(scene.textures, color)) scene.events.off('update', paint);
  };
  scene.events.on('update', paint);
  scene.events.once('shutdown', () => scene.events.off('update', paint));
}

export function dropWhirl(textures: Phaser.Textures.TextureManager, color: number) {
  films.delete(color);
  for (let sheet = 0; sheet < SHEETS; sheet++) if (textures.exists(keyOf(color, sheet))) textures.remove(keyOf(color, sheet));
}

const filmColor = (color: number) => (color === HALO || color === CROWD ? color : flameOf(color));
const css = (c: number, a: number) => `rgba(${c >> 16},${(c >> 8) & 255},${c & 255},${a.toFixed(3)})`;

// --- The shape of the flame ----------------------------------------------------
//
// One path carries all the light. It runs in over the ground (`s` from -INFLOW to 0) and
// rises along the flame (0 to 1).

// How wide the flame is at the height `s`. It is widest low around the crystal and closes in
// a point.
const wide = (s: number) => BELLY * (1 - 0.16 * (1 - Math.min(1, s / 0.16)) ** 2) * Math.pow(Math.cos((Math.PI / 2) * Math.min(1, s)), 1.35);
// How far out over the ground the path is before it rises.
const inflow = (s: number) => FOOT_WIDE + ((REACH - FOOT_WIDE) * -s) / INFLOW;
// The flame leans to one side and the other, and the lean runs up along it with the film.
const lean = (s: number, now: number) => LEAN * s * s * Math.sin(2 * Math.PI * (1.1 * s - now));
// The light that surges along the path.
const surge = (s: number, now: number) => Math.cos(2 * Math.PI * (2 * s - now));
// The ribbons are wound against the way they turn, and so they run in and climb. On the
// ground they are nearly straight, so that one sees them run to the middle.
const angleAt = (turn: number, s: number) => 2 * Math.PI * ((s < 0 ? GROUND_TURNS : TURNS) * s - turn);

type Stroke = [width: number, color: number, alpha: number];
// A point of the edge of a ribbon as its middle and the step from there to one side, for a
// stroke of width 1.
type Edge = [x: number, y: number, dx: number, dy: number];

// The stretches of a ribbon on this side of the crystal, each one closed shape, so that no
// seam shows across it. `at` gives a point of its middle line, `half` its width there and
// `near` how far in front it is.
function stretches(front: boolean, from: number, to: number, steps: number, at: (s: number) => [number, number], half: (s: number) => number, near: (s: number) => number): Edge[][] {
  const all: Edge[][] = [];
  let run: Edge[] = [];
  const close = () => {
    if (run.length > 1) all.push(run);
    run = [];
  };
  const add = (s: number) => {
    const [[x, y], [ax, ay], [bx, by]] = [at(s), at(s - 0.002), at(s + 0.002)];
    const k = (0.5 * half(s)) / (Math.hypot(bx - ax, by - ay) || 1);
    run.push([x, y, (ay - by) * k, (bx - ax) * k]);
  };
  const step = (to - from) / steps;
  let before = near(from);
  for (let i = 0; i <= steps; i++) {
    const s = from + i * step;
    const here = near(s);
    // Both sides end at the very point where the ribbon passes to the other.
    if (here > 0 !== before > 0) {
      add(s - (step * here) / (here - before));
      if (here > 0 !== front) close();
    }
    if (here > 0 === front) add(s);
    before = here;
  }
  close();
  return all;
}

function fillRuns(ctx: CanvasRenderingContext2D, runs: Edge[][], width: number) {
  ctx.beginPath();
  for (const run of runs) {
    run.forEach(([x, y, dx, dy], i) => (i ? ctx.lineTo(x + dx * width, y + dy * width) : ctx.moveTo(x + dx * width, y + dy * width)));
    for (let i = run.length - 1; i >= 0; i--) ctx.lineTo(run[i][0] - run[i][2] * width, run[i][1] - run[i][3] * width);
  }
  ctx.fill();
}

// The strokes a ribbon is made of. The ones of the halo are thin lines, as the guardian
// inside it is drawn with. The soft light around the others is the body's, since a broad
// stroke for it would cost more than all of these.
const strokesOf = (color: number): Stroke[] =>
  color === HALO
    ? [
        [20, color, 0.12],
        [10, color, 0.28],
        [4.5, color, 1],
      ]
    : [
        [30, color, 0.4],
        [14, blend(color, 0xffffff, 0.55), 0.62],
        [5.5, 0xffffff, 0.95],
      ];

// One moment of the turn, the half behind the crystal in the first FRAMES cells
// and the half in front of it in the last.
function drawCell({ canvases, body }: Film, frame: number, color: number) {
  const now = frame / FRAMES;
  const strokes = strokesOf(color);
  for (const front of [false, true]) {
    const cell = frame + (front ? FRAMES : 0);
    const ctx = canvases[Math.floor(cell / COLUMNS)].getContext('2d', { willReadFrequently: true })!;
    ctx.save();
    ctx.translate((cell % COLUMNS) * W, 0);
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.clip();
    if (!front && body) drawBody(ctx, now, body);
    drawInflow(ctx, now, front, strokes, color === HALO ? HALO_INFLOW : INFLOW);
    drawRibbons(ctx, now, front, strokes);
    drawRings(ctx, now, front, color, color === HALO ? HALO_INFLOW : INFLOW);
    ctx.restore();
    // The browser fills what was drawn only when the pixels are asked for. Asked here, half of the
    // cells at a time, that work is spread over the drawings and does not wait for the sheets.
    if (front === (frame % 2 === 1)) ctx.getImageData(0, 0, 1, 1);
  }
}

// The body of the flame behind the crystal, its own colour in four soft layers. It is what the
// flame is seen by before a pale sky. It is painted once, straight and as wide at every height,
// and each drawing bends it row by row: that costs much less than filling four layers.
const BODY_LAYERS = [[1.16, 0.11], [1.02, 0.13], [0.86, 0.15], [0.64, 0.16]];
const BODY_SHADE = [[0, 0], [0.08, 0.6], [0.2, 1], [0.6, 0.95], [0.88, 0.55], [1, 0]];
const [BODY_W, BODY_H] = [64, TALL / 2];
// How far out it goes, for a flame of half width 1, and how soft the edge of a layer is.
const BODY_OUT = 1.25;
const BODY_SOFT = 0.16;
function paintBody(color: number): HTMLCanvasElement {
  const canvas = Object.assign(document.createElement('canvas'), { width: BODY_W, height: BODY_H });
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const image = ctx.createImageData(BODY_W, BODY_H);
  for (let y = 0, at = 0; y < BODY_H; y++) {
    const s = 1 - (y + 0.5) / BODY_H;
    const next = BODY_SHADE.findIndex(([up]) => up >= s);
    const [[from, a], [to, b]] = [BODY_SHADE[next - 1], BODY_SHADE[next]];
    const along = a + ((b - a) * (s - from)) / (to - from);
    for (let x = 0; x < BODY_W; x++, at += 4) {
      const across = BODY_OUT * Math.abs((2 * x + 1) / BODY_W - 1);
      const clear = BODY_LAYERS.reduce((left, [share, alpha]) => left * (1 - alpha * along * Phaser.Math.Clamp((share - across) / BODY_SOFT + 0.5, 0, 1)), 1);
      image.data.set([color >> 16, (color >> 8) & 255, color & 255, Math.round(255 * (1 - clear))], at);
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function drawBody(ctx: CanvasRenderingContext2D, now: number, body: HTMLCanvasElement) {
  const tall = TALL / BODY_H;
  for (let y = 0; y < BODY_H; y++) {
    const s = 1 - (y + 0.5) / BODY_H;
    // Its tongues lick out at the sides, more the higher they are, and run up.
    const [left, right] = [-1, 1].map((side) => {
      const lick = Math.sin(2 * Math.PI * (1.6 * s - now) + 2 * side) + 0.4 * Math.sin(2 * Math.PI * (3.1 * s - 2 * now) + side);
      return CX + lean(s, now) + side * BODY_OUT * wide(s) * (1 + (0.04 + 0.2 * s) * lick);
    });
    ctx.drawImage(body, 0, y, BODY_W, 1, left, FOOT - TALL + y * tall, right - left, tall);
  }
}

// The streams that run in over the ground, flat on it, with crests that move to the middle.
function drawInflow(ctx: CanvasRenderingContext2D, now: number, front: boolean, strokes: Stroke[], from: number) {
  // Every one ends where a ribbon rises or between two, and those that become one are broad.
  const streams = Array.from({ length: STREAMS }, (_, i) => {
    const angle = (s: number) => angleAt((now + (i * RIBBONS) / STREAMS) / RIBBONS, s);
    const share = i % (STREAMS / RIBBONS) ? 0.5 : 1;
    return stretches(front, -from, LANDS, 12, (s) => [inflow(s) * Math.cos(angle(s)), inflow(s) * Math.sin(angle(s))], (s) => share * (0.3 + 0.7 * Math.min(1, (s + from) / from)), (s) => Math.sin(angle(s)));
  }).flat();
  ctx.save();
  ctx.translate(CX, FOOT);
  ctx.scale(1, FLAT);
  if (!front && from === INFLOW) {
    // What they gather lies around the foot as a soft pool.
    const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, POOL);
    for (const [r, light] of [[0, 0.1], [0.5, 0.3], [0.7, 0.24], [1, 0]]) pool.addColorStop(r, css(strokes[0][1], light));
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.arc(0, 0, POOL, 0, 2 * Math.PI);
    ctx.fill();
  }
  // One shape holds all the streams, since they are many and small.
  for (const [width, tint, alpha] of strokes) {
    const shade = ctx.createRadialGradient(0, 0, 0, 0, 0, REACH);
    for (let i = 0; i <= 14; i++) {
      const s = -from + (i / 14) * (from + LANDS);
      const come = Math.min(1, (s + from) / (0.6 * from));
      const go = Math.min(1, (LANDS - s) / LANDS);
      shade.addColorStop(inflow(s) / REACH, css(tint, Math.min(1, GROUND_LIGHT * alpha) * (front ? 1 : 0.8) * come * go * (0.6 + 0.4 * surge(s, now))));
    }
    ctx.fillStyle = shade;
    fillRuns(ctx, streams, width * SOFT);
  }
  ctx.restore();
}

function drawRibbons(ctx: CanvasRenderingContext2D, now: number, front: boolean, strokes: Stroke[]) {
  const ribbons = Array.from({ length: RIBBONS }, (_, ribbon) => {
    const turn = (now + ribbon) / RIBBONS;
    // The tongues are not equally tall, and each is the tallest once in a whole turn.
    const tall = TALL * (1 - UNEVEN * (0.5 + 0.5 * Math.cos(2 * Math.PI * turn)));
    const angle = (s: number) => angleAt(turn, s);
    return stretches(
      front,
      0,
      1,
      STEPS,
      (s) => {
        const [r, a] = [wide(s), angle(s)];
        return [CX + lean(s, now) + r * Math.cos(a), FOOT - tall * s + FLAT * r * Math.sin(a)];
      },
      (s) => (0.3 + 0.7 * Math.min(1, s / 0.13)) * (0.14 + 0.86 * Math.min(1, wide(s) / (0.7 * BELLY))) * (0.85 + 0.25 * Math.sin(angle(s))),
      (s) => Math.sin(angle(s))
    );
  }).flat();
  // Thin at both ends, and brighter in the surges that run up along it. The light changes
  // with the height, so one gradient holds for a whole ribbon.
  const ends = (s: number) => Math.min(1, s / 0.13) * Math.min(1, 2.4 * (1 - s));
  for (const [width, tint, alpha] of strokes) {
    const shade = ctx.createLinearGradient(0, FOOT, 0, FOOT - TALL);
    for (let i = 0; i <= 24; i++) shade.addColorStop(i / 24, css(tint, alpha * (front ? 1 : 0.7) * ends(i / 24) * (0.72 + 0.28 * surge(i / 24, now))));
    ctx.fillStyle = shade;
    for (const run of ribbons) fillRuns(ctx, [run], width);
  }
}

// The rings, one after the other: each closes in over the ground and climbs from there.
function drawRings(ctx: CanvasRenderingContext2D, now: number, front: boolean, color: number, from: number) {
  for (let k = 0; k < RINGS; k++) {
    const u = (k + now) / RINGS;
    const s = -from + (1 + from) * u;
    const radius = s < 0 ? inflow(s) : 0.94 * wide(s);
    const seen = Math.sin(Math.PI * u) * (front ? 1 : 0.6);
    for (const [width, tint, alpha] of [[11, color, 0.22], [3, 0xffffff, 0.55]]) {
      ctx.strokeStyle = css(tint, alpha * seen);
      ctx.lineWidth = width * (0.3 + (0.6 * radius) / BELLY) * (s < 0 ? 0.6 : 1);
      ctx.beginPath();
      ctx.ellipse(CX + lean(Math.max(0, s), now), FOOT - TALL * Math.max(0, s), radius, FLAT * radius, 0, front ? 0 : Math.PI, front ? Math.PI : 2 * Math.PI);
      ctx.stroke();
    }
  }
}

export interface Whirl {
  // The half behind the crystal and the half in front of it.
  parts: Phaser.GameObjects.Container[];
}

// Raises the whirl around a crystal of this size. `burst` is for the moment the
// state begins in front of the player's eyes; without it the whirl is simply
// there. Without `lit` it has no glow and no light inside it.
// `room` is what is free over the middle of the crystal.
export function addWhirl(scene: Phaser.Scene, crystal: Phaser.GameObjects.Container, color: number, size: number, burst: boolean, room = Infinity, lit = true): Whirl {
  ensureFxTextures(scene);
  ensureFlame(scene.textures, (up) => wide(up) / BELLY);
  while (!paintWhirl(scene.textures, color));
  const light = flameOf(color);
  const scale = size / PAINTED_FOR;
  const [back, front] = [0, 1].map(() => scene.add.container(0, 0));

  if (lit) {
    const glow = scene.add.image(0, 6, FX_TEX.glow).setDisplaySize(220, 190).setTint(light).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.3);
    scene.tweens.add({ targets: glow, alpha: 0.5, duration: 620, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    // The light in the flame, in its own shape.
    const stream = scene.add.image(0, 58, FLAME).setOrigin(0.5, 1).setDisplaySize(176, TALL + 14).setTint(light).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.35);
    scene.tweens.add({ targets: stream, alpha: 0.7, displayWidth: 200, duration: LOOP_MS, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    back.add([glow, stream]);
  }

  const halves = [back, front].map((half) => {
    const image = scene.add.image(0, 0, keyOf(color, 0), 0).setOrigin(CX / W, CY / H);
    half.add(image);
    return image;
  });
  const turn = { at: 0 };
  scene.tweens.add({
    targets: turn,
    at: FRAMES,
    duration: LOOP_MS,
    repeat: -1,
    onUpdate: () =>
      halves.forEach((image, i) => {
        const cell = (Math.floor(turn.at) % FRAMES) + i * FRAMES;
        image.setTexture(keyOf(color, Math.floor(cell / COLUMNS)), cell % COLUMNS);
      }),
  });
  // The tween of the film goes with the picture it turns (removeWhirl), also when
  // the crystal around it is taken away whole (lastFight.ts).
  halves[0].setData('turn', turn);
  halves[0].once('destroy', () => scene.tweens?.killTweensOf(turn));

  // Where the room is low the flame is lower and a little narrower, on the same foot.
  const fit = Math.min(1, (room / scale + FOOT - CY) / TALL);
  const [across, up] = [scale * Math.sqrt(fit), scale * fit];
  crystal.addAt(back, 0);
  crystal.add(front);
  for (const half of [back, front]) {
    half.setScale(across, up).setY((FOOT - CY) * (scale - up));
    if (burst) scene.tweens.add({ targets: half, scaleX: { from: 1.7 * across, to: across }, scaleY: { from: 0.1 * up, to: up }, alpha: { from: 0, to: 1 }, duration: 620, ease: 'Back.easeOut' });
  }
  if (burst) raise(scene, back, front, light);
  return { parts: [back, front] };
}

// The quiet form of the whirl, the halo of a guardian in its ultraquantum form.
// One white film serves all ten, tinted, since ten of them stand in the Lab. It
// stays inside the box of the figure (art/guardians/figure.ts), so it needs no
// room of its own in a panel.
const HALO_LOOP_MS = 1700;
const HALO_WIDE = 0.42;
const HALO_HIGH = 0.34;
const HALO_FOOT = 32;
// The empty top of a cell, which is cut off so that the halo ends where it is seen to.
const HALO_TOP = 8;
// Paints the next drawing of that film; true once it is there.
export const paintHalo = (textures: Phaser.Textures.TextureManager): boolean => paintWhirl(textures, HALO);
const haloFrame = (cell: number) => `halo-${cell % COLUMNS}`;
export function addHalo(scene: Phaser.Scene, figure: Phaser.GameObjects.Container, color: number, scale: number) {
  const tint = blend(lightOf(color), 0xffffff, 0.3);
  const halves = [0.85, 0.6].map((alpha) =>
    scene.add
      .image(0, (HALO_FOOT - 52 * HALO_HIGH) * scale, '__DEFAULT')
      .setScale(HALO_WIDE * scale, HALO_HIGH * scale)
      .setTint(tint)
      .setAlpha(alpha)
      .setVisible(false)
  );
  figure.addAt(halves[0], 0);
  figure.add(halves[1]);
  // The film is painted one drawing a frame where it is not there yet.
  const show = () => {
    if (!paintHalo(scene.textures)) return;
    scene.events.off('update', show);
    for (let sheet = 0; sheet < SHEETS; sheet++) {
      const texture = scene.textures.get(keyOf(HALO, sheet));
      if (!texture.has(haloFrame(0))) for (let i = 0; i < COLUMNS; i++) texture.add(haloFrame(i), 0, i * W, HALO_TOP, W, H - HALO_TOP);
    }
    halves.forEach((image) => image.setTexture(keyOf(HALO, 0), haloFrame(0)).setOrigin(CX / W, (CY - HALO_TOP) / (H - HALO_TOP)).setVisible(true));
    run(scene, halves[0], FRAMES, HALO_LOOP_MS, (at) =>
      halves.forEach((image, i) => {
        const cell = (Math.floor(at) % FRAMES) + i * FRAMES;
        image.setTexture(keyOf(HALO, Math.floor(cell / COLUMNS)), haloFrame(cell));
      })
    );
  };
  scene.events.on('update', show);
  figure.once('destroy', () => scene.events.off('update', show));
}

// The state around the many enemies that stand on a map, the wild crystals and the
// mirages of the last Lab. They share one white film, tinted, since a film for each
// colour would be eleven megabytes, and one clock turns those that are in sight.
const CROWD_LOOP_MS = 860;
const CROWD_COMES_MS = 900;
interface InCrowd {
  body: Phaser.GameObjects.Container;
  halves: Phaser.GameObjects.Image[];
  // Its own place in the film, so that neighbours do not turn as one.
  phase: number;
}
const crowds = new WeakMap<Phaser.Scene, Set<InCrowd>>();

function crowdOf(scene: Phaser.Scene): Set<InCrowd> {
  const known = crowds.get(scene);
  if (known) return known;
  const crowd = new Set<InCrowd>();
  crowds.set(scene, crowd);
  let since = -1;
  const turn = () => {
    // The film is painted one drawing a frame where it is not there yet.
    if (since < 0) {
      if (performance.now() - paintingAt < PAINT_REST_MS || !paintWhirl(scene.textures, CROWD)) return;
      since = scene.time.now;
    }
    const comes = Math.min(1, (scene.time.now - since) / CROWD_COMES_MS);
    const at = (scene.time.now / CROWD_LOOP_MS) * FRAMES;
    for (const { body, halves, phase } of crowd) {
      if (!body.visible) continue;
      halves.forEach((image, i) => {
        const cell = (Math.floor(at + phase) % FRAMES) + i * FRAMES;
        image.setTexture(keyOf(CROWD, Math.floor(cell / COLUMNS)), cell % COLUMNS).setOrigin(CX / W, CY / H).setAlpha(comes).setVisible(true);
      });
    }
  };
  scene.events.on('update', turn);
  scene.events.once('shutdown', () => {
    scene.events.off('update', turn);
    crowds.delete(scene);
  });
  return crowd;
}

export function addCrowdWhirl(scene: Phaser.Scene, body: Phaser.GameObjects.Container, color: number, size: number) {
  const crowd = crowdOf(scene);
  const tint = flameOf(color);
  const halves = [0, 1].map(() => scene.add.image(0, 0, '__DEFAULT').setScale(size / PAINTED_FOR).setTint(tint).setVisible(false).setData('state', true));
  body.addAt(halves[0], 0);
  body.add(halves[1]);
  const one = { body, halves, phase: Math.random() * FRAMES };
  crowd.add(one);
  body.once('destroy', () => crowd.delete(one));
}

// The beginning of the state: a tall flame of light out of the ground and three
// rings that run out from the foot of the crystal.
function raise(scene: Phaser.Scene, back: Phaser.GameObjects.Container, front: Phaser.GameObjects.Container, light: number) {
  const flame = scene.add.image(0, 56, FLAME).setOrigin(0.5, 1).setDisplaySize(460, 1000).setTint(light).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
  back.add(flame);
  scene.tweens.add({ targets: flame, alpha: { from: 0, to: 1 }, duration: 240, hold: 320, yoyo: true, ease: 'Sine.easeOut', onComplete: () => flame.destroy() });
  [0, 150, 300].forEach((delay, i) => {
    const wave = scene.add.image(0, 48, FX_TEX.ring).setDisplaySize(60, 18).setTint(i ? light : 0xffffff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
    front.add(wave);
    scene.tweens.add({ targets: wave, displayWidth: 680, displayHeight: 190, alpha: { from: 0.95, to: 0 }, delay, duration: 760, ease: 'Cubic.easeOut', onComplete: () => wave.destroy() });
  });
}

// Ends its tweens at once, for a body that is destroyed with the whirl in it.
export function stopWhirl(scene: Phaser.Scene, whirl: Whirl) {
  const turn = turnOf(whirl);
  if (turn) scene.tweens.killTweensOf(turn);
  for (const part of whirl.parts) killTweensDeep(scene, part);
}
const turnOf = (whirl: Whirl) => (whirl.parts[0].list.find((o) => o.getData('turn')) as Phaser.GameObjects.Image | undefined)?.getData('turn');

export function removeWhirl(scene: Phaser.Scene, whirl: Whirl) {
  const turn = turnOf(whirl);
  for (const part of whirl.parts) killTweensDeep(scene, part);
  scene.tweens.add({
    targets: whirl.parts,
    alpha: 0,
    scaleX: 1.3,
    duration: 420,
    ease: 'Sine.easeOut',
    onComplete: () => {
      if (turn) scene.tweens.killTweensOf(turn);
      whirl.parts.forEach((part) => part.destroy());
    },
  });
}

// What the ultraquantum form of an attack adds where it lands: a white flare
// and two rings that cross.
export function quantumImpact(scene: Phaser.Scene, at: { x: number; y: number }, color: number, arena: <T extends Phaser.GameObjects.GameObject>(o: T) => T) {
  const light = lightOf(color);
  const flare = arena(scene.add.image(at.x, at.y, FX_TEX.flare).setDisplaySize(90, 90).setBlendMode(Phaser.BlendModes.ADD).setDepth(61));
  scene.tweens.add({ targets: flare, displayWidth: 330, displayHeight: 330, angle: 40, alpha: { from: 1, to: 0 }, duration: 420, ease: 'Cubic.easeOut', onComplete: () => flare.destroy() });
  [0xffffff, light].forEach((tint, i) => {
    const ring = arena(scene.add.image(at.x, at.y, FX_TEX.ring).setDisplaySize(40, 40).setTint(tint).setBlendMode(Phaser.BlendModes.ADD).setDepth(61).setAlpha(0));
    scene.tweens.add({ targets: ring, displayWidth: 300 - 60 * i, displayHeight: 300 - 60 * i, alpha: { from: 0.95, to: 0 }, delay: 90 * i, duration: 560, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
  });
}
