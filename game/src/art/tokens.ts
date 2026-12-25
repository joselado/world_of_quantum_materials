import Phaser from 'phaser';
import { TIER_COLORS } from '../data/tokens';

// Qumatessence, drawn as what it is: a small quantum cloud and not a gem, so
// a pickup is never mistaken for a crystal, and the counter's icon is the
// thing the player picks up.
//
// The cloud breathes between a bright core and a ring around it. A particle
// in a round trap, put in two states of the trap at once, has a density that
// swings between its middle and its rim, and that swing is exactly a fade
// between two pictures. So the cloud is a few painted textures and a fade,
// and nothing is redrawn while it moves.
//
// The textures are white with their shape in the alpha channel, and the tint
// is the colour, the way art/fxTextures.ts's are.
const TEX = { core: 'qum-core', ring: 'qum-ring', hot: 'qum-hot', dark: 'qum-dark' } as const;
const TEX_SIZE = 128;
// The cloud's radius, in the unit the densities below are written in, ends at
// the texture's edge.
const TEX_UNIT = 22;
const BEAT_MS = 1200;
// How long the counter's icon takes to pass through every colour of the
// ladder.
const CYCLE_MS = 12000;
// The ring never quite leaves, so the pickup keeps its size at every moment.
const RING_LOW = 0.16;
const CORE_LOW = 0.1;

function ensureTextures(scene: Phaser.Scene) {
  if (scene.textures.exists(TEX.core)) return;
  const paint = (key: string, color: [number, number, number], alpha: (x: number, y: number) => number) => {
    const tex = scene.textures.createCanvas(key, TEX_SIZE, TEX_SIZE)!;
    const ctx = tex.getContext();
    const data = ctx.createImageData(TEX_SIZE, TEX_SIZE);
    const mid = (TEX_SIZE - 1) / 2;
    for (let j = 0; j < TEX_SIZE; j++) {
      for (let i = 0; i < TEX_SIZE; i++) {
        const o = 4 * (j * TEX_SIZE + i);
        const edge = Phaser.Math.Clamp((mid - Math.hypot(i - mid, j - mid)) / 26, 0, 1);
        const a = Phaser.Math.Clamp(alpha((i - mid) / TEX_UNIT, (j - mid) / TEX_UNIT), 0, 1);
        [data.data[o], data.data[o + 1], data.data[o + 2]] = color;
        data.data[o + 3] = Math.round(255 * a * edge);
      }
    }
    ctx.putImageData(data, 0, 0);
    tex.refresh();
  };
  // The two extremes of the swing, brightened (the power under 1) so that the
  // faint outer part shows at the size of an icon.
  const swing = (s: number, norm: number) => (x: number, y: number) => {
    const r = x * x + y * y;
    return Math.pow(((1 + s * 0.62 * (1 - r)) ** 2 * Math.exp(-r)) / norm, 0.55);
  };
  paint(TEX.core, [255, 255, 255], swing(1, 2.3));
  paint(TEX.ring, [255, 255, 255], swing(-1, 0.5));
  paint(TEX.hot, [255, 255, 255], (x, y) => Math.exp(-3 * (x * x + y * y)));
  // Under a pickup only: the shade that lets a light thing read on pale ground.
  paint(TEX.dark, [13, 18, 51], (x, y) => 0.85 * Math.min(1, 2.2 * Math.exp(-0.75 * (x * x + y * y))));
}

let placed = 0;

// A pickup, in the one colour that says what it is worth (data/tokens.ts).
export function makeToken(scene: Phaser.Scene, size: number, color: number): Phaser.GameObjects.Container {
  ensureTextures(scene);
  const across = size * 2.9;
  const layer = (key: string, tint?: number) => {
    const image = scene.add.image(0, 0, key).setDisplaySize(across, across);
    return tint === undefined ? image : image.setTint(tint);
  };
  const dark = layer(TEX.dark).setAlpha(0.8);
  const ring = layer(TEX.ring, color).setAlpha(RING_LOW);
  const core = layer(TEX.core, color);
  const hot = layer(TEX.hot);
  // Neighbours are at different moments of the swing.
  const delay = (placed++ % 7) * 340;
  const swing = { duration: BEAT_MS, delay, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' };
  scene.tweens.add({ targets: [core, hot], alpha: { from: 1, to: CORE_LOW }, ...swing });
  scene.tweens.add({ targets: ring, alpha: { from: RING_LOW, to: 1 }, ...swing });
  return scene.add.container(0, 0, [dark, ring, core, hot]);
}

// The same breathing light behind something else, `across` pixels wide: the
// halos of the title screen's crystals.
export function makeHalo(scene: Phaser.Scene, across: number, color: number, delay = 0): Phaser.GameObjects.Container {
  ensureTextures(scene);
  const layer = (key: string) => scene.add.image(0, 0, key).setDisplaySize(across, across).setTint(color);
  // Standing at its first moment until its own delay is over.
  const ring = layer(TEX.ring).setAlpha(0.05);
  const core = layer(TEX.core).setAlpha(0.42);
  const swing = { duration: 2 * BEAT_MS, delay, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' };
  scene.tweens.add({ targets: core, alpha: { from: 0.42, to: 0.03 }, ...swing });
  scene.tweens.add({ targets: ring, alpha: { from: 0.05, to: 0.34 }, ...swing });
  return scene.add.container(0, 0, [ring, core]);
}

// The colour of the ladder at `ms`, passing from each tier's to the next. In
// whole tiers under the Canvas renderer, which keeps a copy of a texture for
// every tint it is asked for.
function ladderColor(ms: number, whole: boolean): number {
  const at = ((ms / CYCLE_MS) * TIER_COLORS.length) % TIER_COLORS.length;
  const from = TIER_COLORS[Math.floor(at)];
  if (whole) return from;
  const to = TIER_COLORS[(Math.floor(at) + 1) % TIER_COLORS.length];
  const f = at % 1;
  const channel = (s: number) => Math.round(((from >> s) & 255) * (1 - f) + ((to >> s) & 255) * f) << s;
  return channel(16) | channel(8) | channel(0);
}

type DrawStep = (renderer: unknown, src: unknown, camera: unknown, parentMatrix?: unknown) => void;

// The icon that stands for qumatessence in the interface: the same cloud,
// passing through all ten colours, since a balance is made of every tier.
// Drawn by the label it stands beside (ui/qumatessence.ts), as part of the
// label's own render step.
export class QumatessenceIcon {
  private readonly images: { core: Phaser.GameObjects.Image; ring: Phaser.GameObjects.Image; hot: Phaser.GameObjects.Image };

  constructor(private readonly scene: Phaser.Scene) {
    ensureTextures(scene);
    const image = (key: string) => new Phaser.GameObjects.Image(scene, 0, 0, key);
    this.images = { ring: image(TEX.ring), core: image(TEX.core), hot: image(TEX.hot) };
  }

  draw(
    mode: 'renderWebGL' | 'renderCanvas',
    renderer: unknown,
    camera: unknown,
    parentMatrix: unknown,
    at: { x: number; y: number; size: number; alpha: number; scrollFactorX: number; scrollFactorY: number }
  ) {
    const now = this.scene.time.now;
    const swing = 0.5 + 0.5 * Math.cos((Math.PI * now) / BEAT_MS);
    const color = ladderColor(now, mode === 'renderCanvas');
    const { core, ring, hot } = this.images;
    core.setTint(color);
    ring.setTint(color);
    const strength: [Phaser.GameObjects.Image, number][] = [
      [ring, RING_LOW + (1 - RING_LOW) * (1 - swing)],
      [core, CORE_LOW + (1 - CORE_LOW) * swing],
      [hot, swing],
    ];
    for (const [image, alpha] of strength) {
      image.setPosition(at.x, at.y).setScale(at.size / TEX_SIZE);
      image.alpha = at.alpha * alpha;
      image.scrollFactorX = at.scrollFactorX;
      image.scrollFactorY = at.scrollFactorY;
      if (image.alpha > 0.01) (image as unknown as Record<string, DrawStep>)[mode](renderer, image, camera, parentMatrix);
    }
  }

  destroy() {
    Object.values(this.images).forEach((image) => image.destroy());
  }
}
