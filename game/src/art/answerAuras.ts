import Phaser from 'phaser';
import { ensureFxTextures, FX_TEX, makeNoise, smoothstep } from './fxTextures';
import { addCanvasTexture } from './paintedTexture';

// What the answer to the question before a fight leaves around the player's
// crystal for the whole of it: the crystal burns. After a right answer the
// fire is gold and burns upward, after a wrong one it is purple, the colour of
// the Decoherence, and burns downward. Colour and direction say the same thing
// twice, so either is enough.
//
// The fire hangs inside the crystal's own container, so its idle bob and its
// hits carry it, and all of it lies behind the crystal. Its body is painted and
// not only added light, so that the gold shows on a bright meadow and the
// purple on a dark cave. It is thin: the ground is seen through it, and the
// crystal stays what one looks at.

// The colours of the fire from its thin edge in to where it is hottest, as
// heat, red, green, blue and alpha.
type Ramp = [number, number, number, number, number][];
interface Fire {
  key: string;
  // Where it burns to on screen: up or down.
  up: boolean;
  light: number;
  spark: number;
  ramp: Ramp;
}
const GOLD: Fire = {
  key: 'answer-gold',
  up: true,
  light: 0xffb52e,
  spark: 0xffe08a,
  ramp: [[0, 214, 96, 8, 0], [0.25, 236, 130, 16, 0.3], [0.55, 255, 178, 36, 0.55], [1, 255, 224, 120, 0.72]],
};
const PURPLE: Fire = {
  key: 'answer-purple',
  up: false,
  light: 0x8f3dff,
  spark: 0xd9a8ff,
  ramp: [[0, 60, 14, 128, 0], [0.25, 88, 26, 178, 0.32], [0.55, 134, 54, 232, 0.55], [1, 196, 136, 255, 0.72]],
};

// The fire is a film of FRAMES drawings that closes on itself. A cell of it is
// W by H pixels of the arena, with the crystal's middle FOOT above its lower
// edge. A flame has no sharp line in it, so a texel per pixel is enough.
const [W, H, FOOT] = [180, 136, 54];
const FRAMES = 32;
const COLUMNS = 8;
const LOOP_MS = 1250;

export function addAnswerAura(scene: Phaser.Scene, crystal: Phaser.GameObjects.Container, right: boolean) {
  ensureFxTextures(scene);
  const fire = right ? GOLD : PURPLE;
  if (!scene.textures.exists(fire.key)) {
    const film = films.get(fire) ?? startFilm(fire);
    while (!film.done()) film.step();
    film.finish(scene.textures);
    films.delete(fire);
  }
  const down = fire.up ? 1 : -1;
  const layer = scene.add.container(0, 0).setAlpha(0);

  const glow = scene.add.image(0, -12 * down, FX_TEX.glow).setDisplaySize(210, 230).setTint(fire.light).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.26);
  layer.add(glow);
  scene.tweens.add({ targets: glow, alpha: 0.4, duration: 760, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

  // Twice the same film, mirrored and half a turn apart: a wide faint fire and
  // the one in front of it.
  for (const near of [false, true]) {
    const flame = Object.assign(scene.add.image(0, 0, fire.key, 0), { phase: 0 });
    flame.setOrigin(0.5, fire.up ? 1 - FOOT / H : FOOT / H).setFlip(near, !fire.up);
    flame.setScale(near ? 1 : 1.08, near ? 1 : 1.1).setAlpha(near ? 1 : 0.4);
    layer.add(flame);
    const from = near ? 0 : FRAMES / 2;
    scene.tweens.add({
      targets: flame,
      phase: FRAMES,
      duration: near ? LOOP_MS : LOOP_MS * 1.3,
      repeat: -1,
      onUpdate: () => flame.setFrame((Math.floor(flame.phase) + from) % FRAMES),
    });
  }

  for (let i = 0; i < 10; i++) addSpark(scene, layer, fire, i * 170);

  crystal.addAt(layer, 0);
  scene.tweens.add({ targets: layer, alpha: 1, duration: 500, ease: 'Sine.easeOut' });
}

// A spark the fire throws off: it leaves the body, runs the way the fire burns
// and goes out, each at its own pace.
function addSpark(scene: Phaser.Scene, layer: Phaser.GameObjects.Container, fire: Fire, delay: number) {
  const between = Phaser.Math.FloatBetween;
  const down = fire.up ? 1 : -1;
  const size = between(6, 12);
  const x = between(-58, 58);
  const spark = scene.add.image(x, between(4, 30) * down, FX_TEX.spark).setDisplaySize(size, size * 1.5).setTint(fire.spark).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
  layer.add(spark);
  const duration = between(1000, 1700);
  scene.tweens.add({ targets: spark, x: x * 0.75 + between(-10, 10), y: between(-92, -70) * down, duration, delay, repeat: -1, ease: 'Sine.easeIn' });
  scene.tweens.add({ targets: spark, alpha: { from: 0, to: 1 }, duration: duration / 2, delay, yoyo: true, repeat: -1, ease: 'Sine.easeOut' });
}

// --- The film ----------------------------------------------------------------

// Paints both fires while the question is read, one drawing of a film in every
// frame, since a whole film is too much for the frame a fight starts in. What
// is left when `reading` ends waits for the next question.
export function paintAnswerFiresAhead(scene: Phaser.Scene, reading: () => boolean) {
  const paint = () => {
    const fire = [GOLD, PURPLE].find((f) => !scene.textures.exists(f.key) && !films.get(f)?.done());
    if (!fire || !reading()) scene.events.off(Phaser.Scenes.Events.UPDATE, paint);
    else if (films.has(fire)) films.get(fire)!.step();
    else films.set(fire, startFilm(fire));
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, paint);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.UPDATE, paint));
}

// The films begun and not yet shown.
interface Film {
  done: () => boolean;
  step: () => void;
  finish: (textures: Phaser.Textures.TextureManager) => void;
}
const films = new Map<Fire, Film>();

function startFilm(fire: Fire): Film {
  const img = new ImageData(W * COLUMNS, (H * FRAMES) / COLUMNS);
  const out = new Uint32Array(img.data.buffer);
  const colors = rampTable(fire.ramp);
  const heat = (sharedHeat ??= makeHeat());
  let f = 0;
  return {
    done: () => f === FRAMES,
    step: () => {
      const start = Math.floor(f / COLUMNS) * H * W * COLUMNS + (f % COLUMNS) * W;
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const h = heat(x + 0.5 - W / 2, H - y - 0.5, f / FRAMES);
          if (h > 0) out[start + y * W * COLUMNS + x] = colors[Math.min(255, Math.round(h * 255))];
        }
      }
      f++;
    },
    finish: (textures) => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      canvas.getContext('2d', { willReadFrequently: true })!.putImageData(img, 0, 0);
      const texture = addCanvasTexture(textures, fire.key, canvas);
      for (let i = 0; i < FRAMES; i++) texture.add(i, 0, (i % COLUMNS) * W, Math.floor(i / COLUMNS) * H, W, H);
    },
  };
}

// The heat of the fire at `x` from its axis and `y` above its foot, at the time
// `t` of the loop. The fire goes around the body like a bowl and is highest in
// the middle, low enough to end about where the nameplate and the message box
// begin. A turbulence that rises through it eats into it, the more the higher:
// that is what cuts a fire into tongues and sets its tips free. The turbulence
// repeats after a whole number of its periods, so the film has no seam.
const PERIOD = 4;
const HALF = 74;
let sharedHeat: ReturnType<typeof makeHeat> | undefined;
function makeHeat(): (x: number, y: number, t: number) => number {
  const noise = tabulated(makeNoise(41, CELLS, PERIOD));
  return (x0, y, t) => {
    // It draws together as it goes, and its flanks waver.
    const high = y / H;
    const rise = t * PERIOD;
    const x = x0 * (1 + 0.3 * high * high) + (noise(3, y / 30 - rise) - 0.5) * 10;
    const side = Math.abs(x) / HALF;
    if (side >= 1) return 0;
    // Where the fire begins and where it ends on this vertical.
    const s2 = side * side;
    const foot = 60 * (1 - Math.sqrt(1 - s2)) + 7 * noise(x / 13 + 8, -2 * rise);
    const up = (y - foot) / (H * (1 - 0.3 * s2) - foot);
    if (up <= 0 || up >= 1) return 0;
    const sway = (noise(x / 44 + 9, y / 46 - rise) - 0.5) * 30 * up;
    const [u, v] = [(x + sway) / 14 + 8, y / 42];
    const n = 0.62 * noise(u, v - rise) + 0.26 * noise(u * 2, v * 2 - 2 * rise) + 0.12 * noise(u * 4, v * 4 - 3 * rise);
    const heat = 0.72 - 0.62 * up - 0.6 * s2 * s2 + (n - 0.56) * (2.2 + 1.7 * up);
    if (heat <= 0) return 0;
    return Math.min(1, heat) * smoothstep(0, 0.14, up) * smoothstep(1, 0.86, up) * smoothstep(1, 0.86, side);
  };
}

// The noise read off a table of itself, FINE entries to a cell: a film asks for
// it some millions of times.
const CELLS = 16;
const FINE = 32;
function tabulated(noise: (x: number, y: number) => number): (x: number, y: number) => number {
  const [w, h] = [CELLS * FINE, PERIOD * FINE];
  const table = Float32Array.from({ length: w * h }, (_, i) => noise((i % w) / FINE, Math.floor(i / w) / FINE));
  return (x, y) => table[(Math.floor(y * FINE) & (h - 1)) * w + (Math.floor(x * FINE) & (w - 1))];
}

// The ramp as 256 packed colours, for a little-endian canvas.
function rampTable(ramp: Ramp): Uint32Array {
  return Uint32Array.from({ length: 256 }, (_, i) => {
    const h = i / 255;
    const k = Math.max(1, ramp.findIndex(([at]) => at >= h));
    const [a, b] = [ramp[k - 1], ramp[k]];
    const f = (h - a[0]) / (b[0] - a[0]);
    const [r, g, bl, al] = [1, 2, 3, 4].map((c) => a[c] + (b[c] - a[c]) * f);
    return ((Math.round(al * 255) << 24) | (Math.round(bl) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0;
  });
}
