import Phaser from 'phaser';
import { tintSteps } from '../art/canvasRenderer';
import { blend } from '../art/colors';
import { crystalShape } from '../art/crystalHabits';
import { paintCrystal } from '../art/crystalPaint';
import { halves } from '../art/crystals';
import { ensureFxTextures, FX_TEX } from '../art/fxTextures';
import { addCanvasTexture } from '../art/paintedTexture';
import { WORLD_CRYSTALS, allCrystals } from '../data/materials';
import type { Material, MaterialType } from '../data/types';
import { BOSS_OPPONENT_POS, PLAYER_POS } from '../scenes/battle/hud';
import { WORLD_COLOR } from './worldColor';
import { DUSK, type Mind } from './mind';

// The quantum intelligence in the second stage of the last fight: a mind and not yet
// a body. It has the bright heart of The Quantum Adapted (art/quantumAdapted.ts), but
// where that one is a wild cloud, this one is in order: three shells of nodes, one
// inside the other, each linked to the next, and every node is a crystal of the game,
// one that lives in a world or one that is made of two. Waves of light run through the
// shells into the heart and out again. It fills most of the picture, behind the
// player, and is thin where the player's crystal stands.
//
// Some crystals float around it, those that the golem of the first stage was made of.
// As its life goes the crystals of the net grow, and at the end of the stage they all
// fly together into the figure of the third (`gather`).
//
// The net turns, so its lines are drawn anew in each frame. The crystals are pictures
// that are only moved.

type Point = { x: number; y: number };
const { ADD } = Phaser.BlendModes;

// Everything is measured from the heart, in pixels of the screen.
const HALF = { x: 372, y: 182 };
// Around the player's crystal and its plate it is thin.
const CLEAR = { y: -44, near: 84, far: 170 };
const SHELLS = [
  { count: 8, reach: 0.34, color: 0xff9fd8 },
  { count: 22, reach: 0.67, color: 0xa77bff },
  { count: 44, reach: 1, color: 0x5fb4ff },
];
const TILT = 0.34;
const TURN_MS = 30000;
// The three nodes in front that light up and strike, above the menu of a phone.
const SPOTS: Point[] = [{ x: -176, y: -70 }, { x: 196, y: -34 }, { x: -22, y: 86 }];
const SPOT_REACH = 120;
const SPOT = 130;
// A wave goes to the heart and out again in this time, and faster while it decides.
const WAVE_MS = 3400;
const HURRY = 3.2;
const ARCS = 8;
const EDGE = 0x1c1060;

const SHEET = 'thought-crystals';
// The side of a cell of the sheet, and the size of the crystal in it.
const CELL = 108;
const PAINTED = 66;
// How many float around it, and the size of a crystal of the net, as a part of its
// picture, with its whole life and with none.
const FLOATING = 7;
const YOUNG = 0.21;
const OLD = 0.3;
const STRIKING = 0.46;
// Its crystals are as clear as glass, in the colours of the net, so that the player's is the
// only solid one in the picture.
const GLASS = 0x8f7dff;
const FAR = 0x5a50b8;

// What its nodes are, in turn: a crystal of each world, and after every two of them one
// that is made of two.
const COMPOUNDS: Material[] = (() => {
  const worlds = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((world) => (WORLD_CRYSTALS[world] ?? []).filter((m) => !m.hybridParents));
  const pure = Array.from({ length: 36 }, (_, i) => worlds[i % 9][Math.floor(i / 9) % worlds[i % 9].length]);
  const made = allCrystals().filter((m) => m.hybridParents);
  return Array.from({ length: 54 }, (_, i) => (i % 3 === 2 ? made[Math.floor(i / 3) % made.length] : pure[i - Math.floor(i / 3)]));
})();
const KINDS = COMPOUNDS.length;

interface Node {
  shell: number;
  // On the unit sphere, times the reach of its shell.
  x: number;
  y: number;
  z: number;
  // Where it is seen now, how near from 0 to 1, and how much light a wave gives it.
  at: Point;
  near: number;
  light: number;
  late: number;
  // How much of it is seen, less near the player.
  seen: number;
  glow: Phaser.GameObjects.Image;
  crystal: Phaser.GameObjects.Image;
  lean: number;
}
interface Floating {
  image: Phaser.GameObjects.Image;
  angle: number;
  reach: number;
  lift: number;
  spin: number;
}
// What is left of it as the next stage begins, in the arena.
export interface Remains {
  crystals: { frame: number; x: number; y: number; scale: number; rotation: number; alpha: number }[];
  nodes: Point[];
  heart: Point;
}

const sphere = (count: number, shell: number): [number, number, number][] =>
  Array.from({ length: count }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / count;
    const a = i * 2.39996 + shell;
    const r = Math.sqrt(1 - y * y);
    return [r * Math.cos(a), y, r * Math.sin(a)];
  });

// The sheet is painted a few crystals at a time while the first stage is fought. True
// once it is there.
const COLUMNS = 9;
let sheet: { canvas: HTMLCanvasElement; done: number } | null = null;
export function paintThought(textures: Phaser.Textures.TextureManager, ms = 4): boolean {
  if (textures.exists(SHEET)) return true;
  if (!sheet) {
    sheet = { canvas: document.createElement('canvas'), done: 0 };
    [sheet.canvas.width, sheet.canvas.height] = [COLUMNS * CELL, Math.ceil(KINDS / COLUMNS) * CELL];
  }
  const { canvas } = sheet;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const cell = (i: number) => ({ x: (i % COLUMNS) * CELL, y: Math.floor(i / COLUMNS) * CELL });
  const until = performance.now() + ms;
  while (sheet.done < KINDS && performance.now() < until) {
    const { variant, color, hybridParents } = COMPOUNDS[sheet.done];
    const { x, y } = cell(sheet.done++);
    const finish = { outline: 0.8, edge: 2.2, rim: { color: 0xffffff, from: 'above' as const, width: 3 } };
    const glass = (own: number) => blend(own, GLASS, 0.42);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x + 1, y + 1, CELL - 2, CELL - 2);
    ctx.clip();
    ctx.translate(x + CELL / 2, y + CELL / 2);
    // One that is made of two is its two parents, one in front of the other.
    if (hybridParents) {
      for (const half of halves(0.72 * PAINTED, hybridParents)) {
        ctx.save();
        ctx.translate(half.x, half.y);
        paintCrystal(ctx, crystalShape(half.variant, half.size, undefined, half.rotation), glass(half.color), finish);
        ctx.restore();
      }
    } else paintCrystal(ctx, crystalShape(variant, PAINTED, { x: 0.9, y: 1.08 }), glass(color), finish);
    ctx.restore();
  }
  if (sheet.done < KINDS) return false;
  const texture = addCanvasTexture(textures, SHEET, canvas);
  for (let i = 0; i < KINDS; i++) texture.add(i, 0, cell(i).x, cell(i).y, CELL, CELL);
  sheet = null;
  return true;
}
export function dropThought(textures: Phaser.Textures.TextureManager) {
  if (textures.exists(SHEET)) textures.remove(SHEET);
}

export class Thought {
  readonly root: Phaser.GameObjects.Container;
  readonly extent: { headRise: number; footDrop: number };
  private readonly figure: Phaser.GameObjects.Container;
  private readonly nodes: Node[] = [];
  private readonly links: [Node, Node][] = [];
  private readonly floating: Floating[] = [];
  private readonly spots: { glow: Phaser.GameObjects.Image; crystal: Phaser.GameObjects.Image; color: number; size: { now: number } }[];
  private readonly heart: Phaser.GameObjects.Image[];
  // How far it has opened, how much it hurries, and where its wave is.
  // The size of the crystals in the net.
  private readonly pose = { open: 1, size: YOUNG };
  private readonly mood = { hurry: 0 };
  private wave = 0;

  // `scale` is the size of a pixel of the screen in the arena.
  constructor(private readonly scene: Phaser.Scene, x: number, y: number, private readonly scale: number) {
    const { add } = scene;
    ensureFxTextures(scene);
    while (!paintThought(scene.textures, 50));
    this.extent = { headRise: 0.5 * HALF.y * scale, footDrop: 0.5 * HALF.y * scale };
    this.root = add.container(x, y);
    this.figure = add.container(0, 0).setScale(scale);
    this.root.add(this.figure);
    const glow = (w: number, h: number, tint: number, alpha: number) => add.image(0, 0, FX_TEX.glow).setDisplaySize(w, h).setTint(tint).setAlpha(alpha).setBlendMode(ADD);
    this.figure.add(add.image(0, 0, DUSK).setScale(4));

    const net = add.graphics();
    const lines = add.graphics();
    const lights = add.container(0, 0);
    const front = add.container(0, 0);
    this.heart = [glow(520, 340, 0x5a2fd0, 0.45), glow(130, 114, 0xff9fd8, 0.6), glow(54, 54, 0xffffff, 1)];
    this.figure.add([this.heart[0], net, lines, lights, this.heart[1], this.heart[2], front]);

    SHELLS.forEach(({ count, reach, color }, shell) => {
      for (const [nx, ny, nz] of sphere(count, shell)) {
        // The crystals of the first stage come first, and those that are made of two are
        // in every shell.
        const crystal = add.image(0, 0, SHEET, (FLOATING + this.nodes.length) % KINDS);
        const halo = glow(1, 1, color, 1);
        front.add(crystal);
        lights.add(halo);
        this.nodes.push({ shell, x: nx * reach, y: ny * reach, z: nz * reach, at: { x: 0, y: 0 }, near: 0, light: 0, seen: 1, late: 0.12 * (Math.random() - 0.5), glow: halo, crystal, lean: 0.5 * Math.sin(7 * this.nodes.length) });
      }
    });
    const far = (a: Node, b: Node) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    const link = (a: Node, others: Node[], count: number) => {
      for (const b of [...others].sort((p, q) => far(a, p) - far(a, q)).slice(0, count)) if (!this.links.some(([p, q]) => (p === b && q === a) || (p === a && q === b))) this.links.push([a, b]);
    };
    for (const a of this.nodes) {
      link(a, this.nodes.filter((b) => b !== a && b.shell === a.shell), a.shell ? 4 : 3);
      if (a.shell) link(a, this.nodes.filter((b) => b.shell === a.shell - 1), 2);
    }

    for (let i = 0; i < FLOATING; i++) {
      const image = add.image(0, 0, SHEET, i).setScale(0.22 + 0.05 * (i % 3)).setAlpha(0.8);
      this.floating.push({ image, angle: (2 * Math.PI * (i + 0.3 * (i % 2))) / FLOATING, reach: 0.82 + 0.12 * (i % 3), lift: 10 * Math.sin(3 * i), spin: (i % 2 ? 1 : -1) * (0.3 + 0.2 * (i % 3)) });
      front.add(image);
    }

    this.spots = SPOTS.map(({ x: sx, y: sy }, i) => ({ glow: glow(SPOT, SPOT, 0xc3a4ff, 1).setPosition(sx, sy), crystal: add.image(sx, sy, SHEET, i).setScale(STRIKING), color: 0xc3a4ff, size: { now: 1 } }));
    this.figure.add([...this.spots.map((s) => s.glow), ...this.spots.map((s) => s.crystal)]);

    // Now and then one node looks far across to another one.
    const arcs = Array.from({ length: ARCS }, (_, i) => ({ from: this.nodes[0], to: this.nodes[1], begun: -9999, ms: 1, wait: 300 * i }));

    const you = { x: (PLAYER_POS.x - x) / scale, y: (PLAYER_POS.y - y) / scale + CLEAR.y };
    const seenAt = (p: Point) => Phaser.Math.Clamp((Math.hypot(p.x - you.x, p.y - you.y) - CLEAR.near) / (CLEAR.far - CLEAR.near), 0, 1);
    const steps = tintSteps(scene);
    const start = scene.time.now;
    const tick = (_: number, delta: number) => {
      const now = scene.time.now - start;
      const { open } = this.pose;
      const { hurry } = this.mood;
      this.wave = (this.wave + (delta * (1 + HURRY * hurry)) / WAVE_MS) % 1;
      // In to the heart in the first half, out of it in the second.
      const crest = 1.2 * Math.abs(1 - 2 * this.wave);
      const turn = (2 * Math.PI * now) / TURN_MS;
      for (const n of this.nodes) {
        // The shells turn a little against each other.
        const a = turn + 0.22 * Math.sin(now / 2600 + 2 * n.shell);
        const [px, pz] = [n.x * Math.cos(a) - n.z * Math.sin(a), n.x * Math.sin(a) + n.z * Math.cos(a)];
        const [py, qz] = [n.y * Math.cos(TILT) - pz * Math.sin(TILT), n.y * Math.sin(TILT) + pz * Math.cos(TILT)];
        n.near = 0.5 + 0.5 * qz;
        const wide = open * (0.9 + 0.2 * n.near);
        n.at.x = px * HALF.x * wide;
        n.at.y = py * HALF.y * wide;
        const off = (SHELLS[n.shell].reach + n.late - crest) / 0.13;
        n.light = Math.exp(-off * off);
        n.seen = seenAt(n.at);
        const size = 60 * (0.6 + 0.6 * n.near) * (1 + 0.6 * n.light);
        n.glow.setPosition(n.at.x, n.at.y).setDisplaySize(size, size).setAlpha((0.3 + 0.7 * open) * n.seen * Math.min(0.9, 0.4 + 0.3 * n.near + 0.5 * n.light));
        n.crystal
          .setPosition(n.at.x, n.at.y)
          .setScale(this.pose.size * (0.6 + 0.55 * n.near) * (1 + 0.25 * n.light) * Math.min(1, 2 * open))
          .setAlpha(0.82 * n.seen)
          .setTint(blend(FAR, 0xffffff, Math.min(1, 0.25 + 0.85 * n.near + 0.5 * n.light)) & steps)
          .setRotation(n.lean + 0.12 * Math.sin(now / 1500 + 9 * n.lean));
      }

      net.clear();
      lines.clear();
      const line = (a: Point, b: Point, color: number, width: number, alpha: number) => lines.lineStyle(width, color, alpha).lineBetween(a.x, a.y, b.x, b.y);
      for (const [a, b] of this.links) {
        const near = (a.near + b.near) / 2;
        const light = Math.max(a.light, b.light);
        line(a.at, b.at, blend(SHELLS[a.shell].color, 0xffffff, 0.55 * light), 1.4 + 1.5 * near + 1.8 * light, (0.3 + 0.55 * near + 0.3 * light) * (a.shell === b.shell ? 1 : 0.7) * (0.15 + 0.85 * Math.min(a.seen, b.seen)));
      }
      // The heart is linked to the first shell, and the three in front to what comes by.
      for (const n of this.nodes) if (!n.shell) line({ x: 0, y: 0 }, n.at, 0xff9fd8, 1.6 + 1.4 * n.light, n.seen * (0.4 + 0.45 * n.light));
      for (const [i, spot] of this.spots.entries()) {
        // They come out of the heart as the net opens.
        const at = { x: SPOTS[i].x * open, y: SPOTS[i].y * open };
        spot.glow.setPosition(at.x, at.y);
        spot.crystal.setPosition(at.x, at.y + 2 * Math.sin(now / 1300 + 2 * i));
        for (const n of this.nodes) {
          const d = Math.hypot(n.at.x - at.x, n.at.y - at.y);
          if (d > SPOT_REACH) continue;
          net.lineStyle(4, EDGE, 0.5 * open * n.seen * (1 - d / SPOT_REACH)).lineBetween(at.x, at.y, n.at.x, n.at.y);
          line(at, n.at, blend(spot.color, 0xffffff, 0.35), 1.8, open * n.seen * Math.min(0.9, 1.4 * (1 - d / SPOT_REACH)));
        }
        line({ x: 0, y: 0 }, at, blend(spot.color, 0xffffff, 0.35), 2.4, 0.7 * open);
      }
      for (const arc of arcs) {
        if (now > arc.begun + arc.ms + arc.wait) Object.assign(arc, { from: Phaser.Utils.Array.GetRandom(this.nodes), to: Phaser.Utils.Array.GetRandom(this.nodes), begun: now, ms: 700 + 500 * Math.random(), wait: 200 + 700 * Math.random() });
        const t = (now - arc.begun) / arc.ms;
        if (t < 0 || t > 1) continue;
        const [p, q] = [arc.from.at, arc.to.at];
        const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 - 90 };
        lines.lineStyle(1.6, 0xffffff, 0.75 * Math.sin(Math.PI * t) * Math.min(arc.from.seen, arc.to.seen, seenAt(mid), seenAt({ x: (p.x + mid.x) / 2, y: (p.y + mid.y) / 2 }), seenAt({ x: (q.x + mid.x) / 2, y: (q.y + mid.y) / 2 }))).beginPath().moveTo(p.x, p.y);
        for (let k = 1; k <= 12; k++) {
          const u = k / 12;
          lines.lineTo((1 - u) ** 2 * p.x + 2 * u * (1 - u) * mid.x + u * u * q.x, (1 - u) ** 2 * p.y + 2 * u * (1 - u) * mid.y + u * u * q.y);
        }
        lines.strokePath();
      }

      const beat = 1 + 0.35 * Math.exp(-((crest / 0.2) ** 2)) + 0.25 * hurry;
      this.heart[1].setDisplaySize(130 * beat, 114 * beat);
      this.heart[2].setDisplaySize(54 * beat, 54 * beat);

      const golem = { x: (BOSS_OPPONENT_POS.x - x) / scale, y: (BOSS_OPPONENT_POS.y - y) / scale };
      this.floating.forEach(({ image, angle, reach, lift, spin }, i) => {
        const a = angle + now / 9000;
        const own = { x: reach * HALF.x * Math.cos(a), y: 0.94 * HALF.y * Math.sin(a) + lift };
        // At first they stand where the golem stood.
        const from = { x: golem.x + 34 * Math.sin(5 * i), y: golem.y + 50 * Math.cos(3 * i) };
        const at = { x: from.x + (own.x - from.x) * open, y: from.y + (own.y - from.y) * open + 3 * Math.sin(now / 1100 + i) };
        image.setPosition(at.x, at.y).setAlpha(seenAt(at)).setRotation(0.4 * Math.sin(i) + spin * Math.sin(now / 1900 + i));
      });
    };
    scene.events.on('update', tick);
    this.root.once('destroy', () => scene.events.off('update', tick));
  }

  // The crystals of the golem go apart, and the net opens between them.
  rise(ms: number) {
    const { tweens } = this.scene;
    this.pose.open = 0;
    tweens.add({ targets: this.pose, open: 1, duration: 1.2 * ms, ease: 'Cubic.easeInOut' });
    const front = this.spots.flatMap((s) => [s.glow, s.crystal]);
    front.forEach((part) => part.setAlpha(0));
    tweens.add({ targets: front, alpha: 1, duration: 0.4 * ms, delay: 0.8 * ms });
    this.root.setAlpha(0);
    tweens.add({ targets: this.root, alpha: 1, duration: 0.3 * ms, ease: 'Sine.easeOut' });
  }

  // The three nodes in front become crystals that carry what this round is about.
  call(carried: { world: number; type: MaterialType }[]) {
    carried.forEach(({ world, type }, i) => {
      const { glow, crystal } = this.spots[i];
      const fit = COMPOUNDS.map((_, k) => k).filter((k) => COMPOUNDS[k].type === type);
      this.spots[i].color = WORLD_COLOR[world];
      glow.setTint(WORLD_COLOR[world]);
      if (fit.length) crystal.setFrame(Phaser.Utils.Array.GetRandom(fit));
      this.flash(i, 1.5, 420);
    });
    this.think(0.6, 1400);
  }

  private flash(i: number, by: number, ms: number) {
    const { glow, crystal, size } = this.spots[i];
    this.scene.tweens.killTweensOf(size);
    const set = () => {
      glow.setDisplaySize(SPOT * size.now, SPOT * size.now);
      crystal.setScale(STRIKING * (0.5 + 0.5 * size.now));
    };
    this.scene.tweens.add({ targets: size, now: { from: by, to: 1 }, duration: ms, ease: 'Sine.easeOut', onUpdate: set });
  }

  // Its waves run faster for a while.
  private think(hurry: number, ms: number) {
    this.scene.tweens.killTweensOf(this.mood);
    this.mood.hurry = hurry;
    this.scene.tweens.add({ targets: this.mood, hurry: 0, duration: ms, ease: 'Sine.easeIn' });
  }

  strike(i: number) {
    if (!this.spots[i]) return;
    this.think(1, 1100);
    this.flash(i, 2.2, 600);
  }
  placeOf(i: number): Point | undefined {
    return SPOTS[i] && { x: this.root.x + SPOTS[i].x * this.scale, y: this.root.y + SPOTS[i].y * this.scale };
  }

  // The part of its life that is gone, from 0 to 1: its crystals grow with it.
  grow(gone: number) {
    this.scene.tweens.killTweensOf(this.pose);
    this.pose.open = 1;
    this.scene.tweens.add({ targets: this.pose, size: YOUNG + (OLD - YOUNG) * Phaser.Math.Clamp(gone, 0, 1), duration: 700, ease: 'Back.easeOut' });
  }

  remains(): Remains {
    const seen = (p: Point) => ({ x: this.root.x + p.x * this.scale, y: this.root.y + p.y * this.scale });
    const images = [...this.nodes.map((n) => n.crystal), ...this.floating.map((f) => f.image), ...this.spots.map((s) => s.crystal)];
    return {
      crystals: images.map((image) => ({ frame: Number(image.frame.name), ...seen(image), scale: image.scale * this.scale, rotation: image.rotation, alpha: image.alpha })),
      nodes: this.nodes.filter((n) => n.shell === 2).map((n) => seen(n.at)),
      heart: { x: this.root.x, y: this.root.y },
    };
  }
}

// From the mind to the body: the crystals fly to the feathers that they become, and the
// net between them takes the form of her wings and opens with them.
export function gather(scene: Phaser.Scene, arena: <T extends Phaser.GameObjects.GameObject>(obj: T) => T, from: Remains, into: Mind, ms: number) {
  while (!paintThought(scene.textures, 50));
  const over = arena(scene.add.container(0, 0));
  scene.children.moveAbove(over as Phaser.GameObjects.GameObject, into.root);
  const lines = scene.add.graphics().setBlendMode(ADD);
  over.add(lines);
  const eased = (t: number) => Phaser.Math.Easing.Cubic.InOut(Phaser.Math.Clamp(t, 0, 1));
  const between = (a: Point, b: Point, t: number, lift: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t - lift * Math.sin(Math.PI * t) });
  const flights = from.crystals.map((c, i) => ({ c, perch: i, wait: 0.3 * ((i * 0.618) % 1), image: scene.add.image(c.x, c.y, SHEET, c.frame).setScale(c.scale).setRotation(c.rotation) }));
  const lights = from.nodes.map((p, i) => ({ p, perch: from.crystals.length + i, wait: 0.25 * ((i * 0.618) % 1), image: scene.add.image(p.x, p.y, FX_TEX.glow).setDisplaySize(26, 26).setBlendMode(ADD) }));
  over.add([...flights, ...lights].map((f) => f.image));
  scene.tweens.addCounter({
    from: 0,
    to: 1.3,
    duration: ms,
    onUpdate: (tween) => {
      const now = tween.getValue() ?? 0;
      const gone = Phaser.Math.Clamp((now - 0.85) / 0.4, 0, 1);
      for (const { c, perch, wait, image } of flights) {
        const to = into.perch(perch);
        const t = eased(now - wait);
        const p = between(c, to, t, 60);
        image.setPosition(p.x, p.y).setScale(c.scale + (to.size / PAINTED - c.scale) * t).setRotation(c.rotation + (to.rotation - c.rotation) * t).setAlpha((c.alpha + (1 - c.alpha) * t) * (1 - gone));
      }
      const middle = between(from.heart, into.middle(), eased(now), 0);
      lines.clear();
      for (const { p, perch, wait, image } of lights) {
        const to = into.perch(perch);
        const at = between(p, to, eased(now - wait), 30);
        image.setPosition(at.x, at.y).setAlpha(1 - gone);
      }
      // The net holds together on the way.
      lights.forEach(({ image }, i) => {
        for (const k of [10, 20]) {
          const other = lights[i + k]?.image;
          if (!other) continue;
          lines.lineStyle(1.5, 0xb79cff, 0.45 * (1 - gone)).lineBetween(image.x, image.y, other.x, other.y);
        }
        if (i % 4 === 0) lines.lineStyle(1.8, 0xf0dcff, 0.5 * (1 - gone)).lineBetween(middle.x, middle.y, image.x, image.y);
      });
    },
    onComplete: () => over.destroy(true),
  });
}
