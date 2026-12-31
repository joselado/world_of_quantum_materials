import Phaser from 'phaser';
import { killTweensDeep } from '../art/crystals';
import { blend } from '../art/colors';
import { run } from '../art/guardians/figure';
import { ensureFxTextures, FX_TEX } from '../art/fxTextures';
import { addCanvasTexture } from '../art/paintedTexture';
import { keepPicture } from '../art/keptPictures';
import { SHAFT, ensureShaft } from './shaft';

// The aura of the ultraquantum state: a whirl that rises. Three ribbons of light
// in the crystal's own colour, each with a white core, wind up around it and open
// above it, surges of light run up along them, and rings climb between them. The
// ribbons are wound against the way they turn, and this is what makes them climb
// to the eye. They pass behind the crystal and in front of it, so the whirl hangs
// in the crystal's container in two halves, one below everything there and one on
// top.
//
// It is painted once per colour as a film. The ribbons are a third of a turn
// apart, so the film closes after a third of a turn. They are painted and not
// only added light, so that they show on a bright meadow too.

// A cell of the film in pixels of the arena, with the crystal's middle at its
// CX, CY.
const [W, H, CX, CY] = [264, 300, 132, 220];
const FRAMES = 18;
const COLUMNS = 6;
const RIBBONS = 3;
const RINGS = 3;
const STEPS = 120;
const LOOP_MS = 430;
// How far it reaches over its foot, and the turns of a ribbon on the way.
const TALL = 224;
const TURNS = 1.35;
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
const films = new Map<number, { canvases: HTMLCanvasElement[]; done: number }>();
const keyOf = (color: number, sheet: number) => `whirl-${color.toString(16)}-${sheet}`;

// A colour that is seen as light, for a crystal that is nearly black.
export function lightOf(color: number): number {
  const brightest = Math.max((color >> 16) & 255, (color >> 8) & 255, color & 255);
  return brightest < 150 ? blend(color, 0xc9d4ff, 1 - brightest / 200) : color;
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
    films.set(color, (film = { canvases, done: 0 }));
  }
  // One that was left halfway may have lost its first sheets since (art/keptPictures.ts).
  if (film.done > FRAMES && !textures.exists(keyOf(color, 0))) film.done = FRAMES;
  if (color !== CROWD) paintingAt = performance.now();
  if (film.done < FRAMES) {
    drawCell(film.canvases, film.done, lightOf(color));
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

const css = (c: number, a: number) => `rgba(${c >> 16},${(c >> 8) & 255},${c & 255},${a.toFixed(3)})`;

// One moment of the turn, the half behind the crystal in the first FRAMES cells
// and the half in front of it in the last.
function drawCell(canvases: HTMLCanvasElement[], frame: number, color: number) {
  const pale = blend(color, 0xffffff, 0.55);
  // Width, colour and light of the strokes a ribbon is made of. The ones of the
  // halo are thin lines, as the guardian inside it is drawn with.
  const strokes: [number, number, number][] =
    color === HALO
      ? [
          [20, color, 0.12],
          [10, color, 0.28],
          [4.5, color, 1],
        ]
      : [
          [42, color, 0.13],
          [28, color, 0.36],
          [15, pale, 0.62],
          [6, 0xffffff, 0.95],
        ];
  const now = frame / FRAMES;
  // How wide the whirl is at the height `s`, from its foot to its top.
  const wide = (s: number) => 52 + 26 * Math.sin(Math.PI * Math.min(1, 1.6 * s)) * (1 - s) + 62 * s * s;
  const point = (ribbon: number, s: number) => {
    const angle = 2 * Math.PI * (TURNS * s - (now + ribbon) / RIBBONS);
    const radius = wide(s);
    return { x: CX + radius * Math.cos(angle), y: CY + 52 - TALL * s + 0.25 * radius * Math.sin(angle), near: Math.sin(angle) };
  };
  for (const front of [false, true]) {
    const cell = frame + (front ? FRAMES : 0);
    const ctx = canvases[Math.floor(cell / COLUMNS)].getContext('2d', { willReadFrequently: true })!;
    ctx.save();
    ctx.translate((cell % COLUMNS) * W, 0);
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.clip();
    for (const [width, tint, alpha] of strokes) {
      // Thin at both ends, and brighter in the surges that run up along it. The
      // light changes with the height, so one gradient holds for a whole ribbon.
      const ends = (s: number) => Math.min(1, s / 0.12) * Math.min(1, 1.5 * (1 - s));
      const shade = ctx.createLinearGradient(0, CY + 52, 0, CY + 52 - TALL);
      for (let i = 0; i <= 24; i++) {
        const s = i / 24;
        shade.addColorStop(s, css(tint, alpha * (front ? 1 : 0.7) * ends(s) * (0.72 + 0.28 * Math.cos(2 * Math.PI * (2 * s - now)))));
      }
      ctx.fillStyle = shade;
      for (let ribbon = 0; ribbon < RIBBONS; ribbon++) {
        // Each stretch of it on this side of the crystal is one closed shape, so
        // that no seam shows across it.
        let [left, right]: [number, number][][] = [[], []];
        const close = () => {
          if (left.length > 1) {
            ctx.beginPath();
            [...left, ...right.reverse()].forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
            ctx.fill();
          }
          [left, right] = [[], []];
        };
        const add = (s: number) => {
          const [at, a, b] = [point(ribbon, s), point(ribbon, s - 0.002), point(ribbon, s + 0.002)];
          const long = Math.hypot(b.x - a.x, b.y - a.y) || 1;
          const half = (width / 2) * (0.3 + 0.7 * ends(s)) * (0.85 + 0.25 * at.near);
          const [nx, ny] = [(-(b.y - a.y) / long) * half, ((b.x - a.x) / long) * half];
          left.push([at.x + nx, at.y + ny]);
          right.push([at.x - nx, at.y - ny]);
        };
        let before = point(ribbon, 0).near;
        for (let i = 0; i <= STEPS; i++) {
          const { near } = point(ribbon, i / STEPS);
          // Both sides end at the very point where the ribbon passes to the other.
          if (near > 0 !== before > 0) {
            add((i - near / (near - before)) / STEPS);
            if (near > 0 !== front) close();
          }
          if (near > 0 === front) add(i / STEPS);
          before = near;
        }
        close();
      }
    }
    // The rings that climb, one after the other.
    for (let k = 0; k < RINGS; k++) {
      const s = (k + now) / RINGS;
      const seen = Math.sin(Math.PI * s) * (front ? 1 : 0.6);
      for (const [width, tint, alpha] of [[12, color, 0.22], [3, 0xffffff, 0.6]]) {
        ctx.strokeStyle = css(tint, alpha * seen);
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.ellipse(CX, CY + 52 - 0.9 * TALL * s, 0.86 * wide(s), 0.25 * 0.86 * wide(s), 0, front ? 0 : Math.PI, front ? Math.PI : 2 * Math.PI);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}

export interface Whirl {
  // The half behind the crystal and the half in front of it.
  parts: Phaser.GameObjects.Container[];
}

// Raises the whirl around a crystal of this size. `burst` is for the moment the
// state begins in front of the player's eyes; without it the whirl is simply
// there. Without `lit` it has no glow and no shaft of light in it.
export function addWhirl(scene: Phaser.Scene, crystal: Phaser.GameObjects.Container, color: number, size: number, burst: boolean, room = Infinity, lit = true): Whirl {
  ensureFxTextures(scene);
  ensureShaft(scene.textures);
  while (!paintWhirl(scene.textures, color));
  const light = lightOf(color);
  const scale = size / PAINTED_FOR;
  const [back, front] = [0, 1].map(() => scene.add.container(0, 0));

  if (lit) {
    const glow = scene.add.image(0, -6, FX_TEX.glow).setDisplaySize(230, 210).setTint(light).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.3);
    scene.tweens.add({ targets: glow, alpha: 0.5, duration: 620, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    back.add(glow);
  }
  const ring = scene.add.image(0, 48, FX_TEX.ring).setDisplaySize(190, 52).setTint(light).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.7);
  scene.tweens.add({ targets: ring, displayWidth: 226, displayHeight: 62, alpha: 0.3, duration: 620, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  back.add(ring);
  if (lit) {
    // The light that streams up through the whirl, no higher than the room over the crystal.
    const high = Math.min(420, 60 + room / scale);
    const stream = scene.add.image(0, 60, SHAFT).setOrigin(0.5, 1).setDisplaySize(210, high).setTint(light).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.55);
    scene.tweens.add({ targets: stream, alpha: 0.95, displayWidth: 250, duration: 430, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    back.add(stream);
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

  crystal.addAt(back, 0);
  crystal.add(front);
  for (const half of [back, front]) {
    half.setScale(scale);
    if (burst) scene.tweens.add({ targets: half, scaleX: { from: 1.7 * scale, to: scale }, scaleY: { from: 0.1 * scale, to: scale }, alpha: { from: 0, to: 1 }, duration: 620, ease: 'Back.easeOut' });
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
const HALO_TOP = 44;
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
  const tint = lightOf(color);
  const halves = [0, 1].map(() => scene.add.image(0, 0, '__DEFAULT').setScale(size / PAINTED_FOR).setTint(tint).setVisible(false).setData('state', true));
  body.addAt(halves[0], 0);
  body.add(halves[1]);
  const one = { body, halves, phase: Math.random() * FRAMES };
  crowd.add(one);
  body.once('destroy', () => crowd.delete(one));
}

// The beginning of the state: a shaft of light out of the ground and three
// rings that run out from the foot of the crystal.
function raise(scene: Phaser.Scene, back: Phaser.GameObjects.Container, front: Phaser.GameObjects.Container, light: number) {
  const shaft = scene.add.image(0, 56, SHAFT).setOrigin(0.5, 1).setDisplaySize(420, 1100).setTint(light).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
  back.add(shaft);
  scene.tweens.add({ targets: shaft, alpha: { from: 0, to: 1 }, duration: 240, hold: 320, yoyo: true, ease: 'Sine.easeOut', onComplete: () => shaft.destroy() });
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
