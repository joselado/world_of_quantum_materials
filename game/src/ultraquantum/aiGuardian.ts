import Phaser from 'phaser';
import { killTweensDeep } from '../art/crystals';
import { breathe, carry, floating, paintedLayer, paintedNow } from '../art/guardians/figure';
import { bloom, css, glowLine, orb, ring, segment, type Pt } from '../art/guardians/light';
import type { UltraquantumProgress } from '../data/edition';
import { tr } from '../i18n';
import { OverworldScene } from '../scenes/OverworldScene';
import { addHalo } from './whirl';

// The two forms a guardian has in the edition.
//
// Its mirage is a network in the shape of the guardian: nodes stand where the
// real figure is brightest, links join the near ones, and signals run along them.
// The nodes are read from the figure itself, so the ten are known at once and
// follow their originals.
//
// Its ultraquantum form is the real figure in a quiet halo, the rising whirl that a
// crystal has in the state. It has it once its mirage has been beaten.
const BLUE = 0x5a8cff;
const VIOLET = 0xa66bff;
const PALE = 0xe9e4ff;
const DEEP = 0x120a38;

// The figure is read on a canvas of READ pixels a side, over 80 units.
const READ = 160;
const UNIT = 80 / READ;
const LEFT = -40;
const TOP = -45;
const MOST_NODES = 64;
const NODE_GAP = 5.2;
// The room that a node and its light need to the edge of the canvas they are painted on.
const NODE_ROOM = 4;
const LINK_REACH = 12.5;
const LINKS_PER_NODE = 3;
// How many groups of nodes light up in turn, and how many signals run.
const GROUPS = 3;
const SIGNALS = 5;
const WALK = 14;

interface Network {
  nodes: Pt[];
  links: [number, number][];
}
const networks = new Map<number, Network>();
// The light of a figure that was read ahead (aiGuardianAhead) and has no network yet.
const read = new Map<number, number[]>();

// What each of them is called. Written out one by one, since a language may inflect the name.
const MIRAGES = [
  "Noether's mirage",
  "Bloch's mirage",
  "Dresselhaus's mirage",
  "Landau's mirage",
  "Majorana's mirage",
  "Anderson's mirage",
  "Feynman's mirage",
  "Kondo's mirage",
  "Franklin's mirage",
  "Skłodowska-Curie's mirage",
];
export const mirageName = (world: number) => tr(MIRAGES[world - 1]);

export const guardianOf = (world: number) => OverworldScene.guardianRoster().find((g) => g.world === world)!;

// The light of a figure at rest, as one number for each pixel.
function readFigure(scene: Phaser.Scene, world: number): number[] {
  const figure = paintedNow(() => guardianOf(world).avatar(scene, READ / 80));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = READ;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const draw = (o: Phaser.GameObjects.GameObject, alpha: number) => {
    if (o instanceof Phaser.GameObjects.Container) return o.list.forEach((c) => draw(c, alpha * o.alpha));
    if (!(o instanceof Phaser.GameObjects.Image)) return;
    const m = o.getWorldTransformMatrix();
    ctx.setTransform(m.a, m.b, m.c, m.d, m.tx - LEFT / UNIT, m.ty - TOP / UNIT);
    ctx.globalAlpha = alpha * o.alpha;
    ctx.drawImage(o.frame.source.image as HTMLCanvasElement, -o.displayOriginX, -o.displayOriginY);
  };
  draw(figure, 1);
  killTweensDeep(scene, figure);
  figure.destroy(true);
  const { data } = ctx.getImageData(0, 0, READ, READ);
  return Array.from({ length: READ * READ }, (_, i) => ((data[4 * i] + data[4 * i + 1] + data[4 * i + 2]) * data[4 * i + 3]) / (765 * 255));
}

// What has to be painted before the mirage of a guardian can be built without a pause,
// in this order (paintFiguresAhead): the figure that it is read from, the reading, which
// has a frame of its own, and its own layers.
export const aiGuardianAhead = (world: number, scale: number): ((scene: Phaser.Scene) => Phaser.GameObjects.Container)[] => [
  (scene) => guardianOf(world).avatar(scene, READ / 80),
  (scene) => {
    if (!networks.has(world)) read.set(world, readFigure(scene, world));
    return scene.add.container(0, 0);
  },
  (scene) => makeAiGuardian(scene, world, scale),
];

function networkOf(scene: Phaser.Scene, world: number): Network {
  const known = networks.get(world);
  if (known) return known;
  const light = read.get(world) ?? readFigure(scene, world);
  read.delete(world);
  const at = (i: number): Pt => ({ x: LEFT + (i % READ) * UNIT, y: TOP + Math.floor(i / READ) * UNIT });
  const lightAt = (p: Pt) => light[Math.round((p.y - TOP) / UNIT) * READ + Math.round((p.x - LEFT) / UNIT)] ?? 0;
  const apart = (p: Pt, q: Pt) => Math.hypot(p.x - q.x, p.y - q.y);
  const nodes: Pt[] = [];
  const bright = light.map((v, i) => ({ v, i })).filter(({ v }) => v > 0.22).sort((a, b) => b.v - a.v);
  for (const { i } of bright) {
    if (nodes.length === MOST_NODES) break;
    const p = at(i);
    if (Math.min(p.x - LEFT, LEFT + 80 - p.x, p.y - TOP, TOP + 80 - p.y) < NODE_ROOM) continue;
    if (nodes.every((q) => (p.x - q.x) ** 2 + (p.y - q.y) ** 2 >= NODE_GAP ** 2)) nodes.push(p);
  }
  // A link along a bright part of the figure counts as shorter, so that the
  // network follows its lines.
  const links = new Map<string, [number, number]>();
  nodes.forEach((p, a) =>
    nodes
      .map((q, b) => ({ b, d: apart(p, q) * (1.5 - Math.min(0.5, lightAt({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }))) }))
      .filter(({ b, d }) => b !== a && d < LINK_REACH * 1.5)
      .sort((x, y) => x.d - y.d)
      .slice(0, LINKS_PER_NODE)
      .forEach(({ b }) => links.set([a, b].sort((x, y) => x - y).join(), [Math.min(a, b), Math.max(a, b)]))
  );
  const network = { nodes, links: [...links.values()] };
  networks.set(world, network);
  return network;
}

// A way through the network that never turns straight back where it can go on.
function walk({ nodes, links }: Network, start: number): Pt[] {
  const way = [start];
  for (let i = 0; i < WALK; i++) {
    const here = way[way.length - 1];
    const next = links.filter((l) => l.includes(here)).map(([a, b]) => (a === here ? b : a));
    const fresh = next.filter((n) => !way.includes(n));
    const from = fresh.length ? fresh : next;
    if (!from.length) break;
    way.push(from[(i * 7 + start) % from.length]);
  }
  return way.map((n) => nodes[n]);
}

function addSignal(scene: Phaser.Scene, into: Phaser.GameObjects.Container, name: string, way: Pt[], scale: number, duration: number) {
  if (way.length < 2) return;
  const signal = paintedLayer(scene, name, scale, (ctx) => orb(ctx, 0, 0, 1.7, PALE), { additive: true, spot: { x: 0, y: 0 } });
  into.add(signal);
  carry(scene, [signal], scale, duration, (u) => {
    const s = u * (way.length - 1);
    const i = Math.min(way.length - 2, Math.floor(s));
    const f = s - i;
    return { x: way[i].x + f * (way[i + 1].x - way[i].x), y: way[i].y + f * (way[i + 1].y - way[i].y), alpha: Math.min(1, 8 * u, 8 * (1 - u)) };
  });
}

export const ownColour = (world: number) => Phaser.Display.Color.HexStringToColor(guardianOf(world).labelColor).color;

// In a fight the figure is made of as many parts as its life has. Each is a layer
// of its own, from the foot up to the head, and `showPart` lets one go dark and
// light up again. Elsewhere it is one.
export function makeAiGuardian(scene: Phaser.Scene, world: number, scale = 1, parts = 1): Phaser.GameObjects.Container {
  const network = networkOf(scene, world);
  const { nodes, links } = network;
  const own = ownColour(world);
  const { outer, inner } = floating(scene, 1.2, 3400);
  const low = nodes.map((_, i) => i).sort((a, b) => nodes[b].y - nodes[a].y);
  const partOf = nodes.map((_, i) => Math.floor((low.indexOf(i) * parts) / nodes.length));
  const name = parts === 1 ? `ai-${world}` : `ai-${world}-of-${parts}`;
  // The groups of nodes light up one after another, as a signal goes through.
  const groups = parts === 1 ? GROUPS : parts;
  const groupOf = (i: number) => (parts === 1 ? i % GROUPS : partOf[i]);
  const quiet = Array.from({ length: parts }, (_, part) =>
    paintedLayer(
      scene,
      `${name}-${part}`,
      scale,
      (ctx) => {
        if (part === 0) bloom(ctx, 0, -4, 34, VIOLET, 0.3);
        // A link belongs to the lower one of its nodes.
        for (const [a, b] of links) if (Math.min(partOf[a], partOf[b]) === part) glowLine(ctx, segment(ctx, nodes[a], nodes[b]), 0.8, (a + b) % 2 ? BLUE : VIOLET, PALE, 0.72);
        nodes.forEach((p, i) => {
          if (partOf[i] !== part) return;
          const r = i % 5 === 0 ? 2.3 : 1.5;
          ctx.fillStyle = css(DEEP, 0.9);
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * 1.1, 0, 2 * Math.PI);
          ctx.fill();
          glowLine(ctx, ring(ctx, p.x, p.y, r), 0.6, own, own, 1);
          orb(ctx, p.x, p.y, r * 0.55, own);
        });
      },
      { body: { edge: DEEP } }
    )
  );
  inner.add(quiet);
  const lit = Array.from({ length: groups }, (_, g) => {
    const layer = paintedLayer(scene, `${name}-lit-${g}`, scale, (ctx) => nodes.forEach((p, i) => groupOf(i) === g && orb(ctx, p.x, p.y, i % 5 === 0 ? 2.1 : 1.4, own)), { additive: true, soft: true });
    breathe(scene, layer, { alpha: { from: 0, to: 1 } }, 1100, (g * 2200) / groups);
    return layer;
  });
  inner.add(lit);
  for (let i = 0; i < SIGNALS; i++) addSignal(scene, inner, 'ai-signal', walk(network, Math.floor((i * nodes.length) / SIGNALS)), scale, 6500 + 700 * i);
  if (parts > 1) {
    outer.setData('parts', quiet.map((layer, i) => ({ quiet: layer, lit: lit[i] })));
    // The layers of a fight are as large as the figure there, so they are not kept.
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.textures.getTextureKeys().filter((key) => key.startsWith(`guardian-${name}-`)).forEach((key) => scene.textures.remove(key)));
  }
  return outer;
}

const DARK = 0.2;
export function showPart(scene: Phaser.Scene, figure: Phaser.GameObjects.Container, part: number, on: boolean) {
  const { quiet, lit } = (figure.getData('parts') as { quiet: Phaser.GameObjects.Image; lit: Phaser.GameObjects.Image }[])[part];
  scene.tweens.add({ targets: quiet, alpha: on ? 1 : DARK, duration: 420, ease: 'Sine.easeInOut' });
  lit.setVisible(on);
}

// The places of the nodes, in the units of the figure.
export const nodesOf = (scene: Phaser.Scene, world: number): Pt[] => networkOf(scene, world).nodes;

// The ultraquantum form of the guardian this figure belongs to, or null while its
// mirage stands.
export function guardianForm(scene: Phaser.Scene, avatar: (scene: Phaser.Scene, scale?: number) => Phaser.GameObjects.Container, scale = 1): Phaser.GameObjects.Container | null {
  const guardian = OverworldScene.guardianRoster().find((g) => g.avatar === avatar);
  const progress = scene.game.registry.get('ultraquantum') as UltraquantumProgress | undefined;
  if (!guardian || !progress?.opened.includes(guardian.world)) return null;
  const outer = scene.add.container(0, 0, [avatar(scene, scale)]);
  addHalo(scene, outer, ownColour(guardian.world), scale);
  return outer;
}
