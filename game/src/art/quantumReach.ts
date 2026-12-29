import Phaser from 'phaser';
import { blend } from './colors';
import { AURA_DARK } from './golem/aura';
import { makeDarkCloud } from './darkCloud';
import { ensureFxTextures, FX_TEX } from './fxTextures';
import { addPaintedTexture } from './paintedTexture';
import { fillOval } from './shapes';
import { drawStarNetwork, starPoints, type StarSky } from './stars';

// The rest of The Quantum Adapted (art/quantumAdapted.ts): an environment has
// no outline, so the cloud over the pass is only its heart, and the fight goes
// on inside it. What it reaches through is the world itself, which stays as it
// is: the stars overhead burn at their full light and are tied to the heart,
// and the network that runs in the ground of the Devouring Mirror (scenes/
// overworld/terrain/materials/consuming.ts) is switched on in the arena's own
// floor, lying on it in its perspective. Light runs along the links from
// around the player into the heart, which is what an environment that measures
// does.
//
// It lies under both fighters and keeps clear of the player, so their crystal
// stays the brightest thing where it stands. The network is one drawing that
// never changes (art/graphicsCache.ts keeps its triangles), so what a frame
// adds is a few puffs of smoke and the lights.

// The floor's lattice, in depths (1 at the foot of the field) and in pixels
// at depth 1.
const ROW_STEP = 0.36;
const COL_STEP = 168;
const NEAREST = 0.74;
const FARTHEST = 4.6;
const LEFT_OUT = 0.24;
// How far from the player's feet the network keeps, and how near the lights
// set out.
const CLEARING = 84;
const SOURCE = 260;
// The dark each link lies in, which makes it read on a pale floor.
const BED = 0x2a1650;
const LIGHTS = 16;
const LIGHT_SPEED = 0.24;
const SHADE = 'quantum-shade';
// Room around the view for the shake of a hit.
const VIEW_ROOM = 18;

interface Pt {
  x: number;
  y: number;
}
interface Node extends Pt {
  i: number;
  j: number;
  // Its size on screen, which is one over its depth.
  k: number;
  far: number;
  next?: Node;
}

export interface ReachPlace {
  // The painted arena, which is at least what the camera sees.
  x0: number;
  x1: number;
  top: number;
  bottom: number;
  horizonY: number;
  // The floor's own perspective: y = horizonY + floorK / depth.
  floorK: number;
  stars: Omit<StarSky, 'g'>;
  heart: Pt;
  // The half axes of the heart's own network, which thins out toward them.
  heartRx: number;
  heartRy: number;
  // Where the player's crystal touches the floor.
  player: Pt;
  // How far the floor's network goes on to each side for a camera that sees more
  // than the painted arena (ultraquantum/camera.ts).
  beyond?: number;
}

const hash01 = (x: number, y: number) => Math.abs((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1);

export function makeQuantumReach(
  scene: Phaser.Scene,
  body: Phaser.GameObjects.Container,
  tint: number,
  playerColor: number,
  at: ReachPlace
): Phaser.GameObjects.Container {
  ensureFxTextures(scene);
  const { ADD } = Phaser.BlendModes;
  const reach = scene.add.container(0, 0);
  const { heart, player } = at;
  const [w, h] = [at.x1 - at.x0, at.bottom - at.top];

  // The corners of the view go dark, as they do around anything that closes in.
  if (!scene.textures.exists(SHADE)) addPaintedTexture(scene.textures, SHADE, Math.round(w / 4), Math.round(h / 4), paintShade);
  const shade = scene.add.image(at.x0, at.top, SHADE).setOrigin(0).setDisplaySize(w, h);
  reach.add(shade);
  // Smoke of the round's colour along the edges, slowly turning over.
  const smokeTint = (c: number) => blend(c, AURA_DARK, 0.7);
  const smoke = makeDarkCloud(scene, { rx: w * 0.47, ry: h * 0.45, puff: h * 0.5, count: 10, inner: 0.95, tint: smokeTint(tint) });
  reach.add(smoke.parts.setPosition((at.x0 + at.x1) / 2, (at.top + at.bottom) / 2));

  const color = blend(playerColor, 0xffffff, 0.35);
  const { nodes, links } = floorNetwork(at);
  const bed = scene.add.graphics();
  const net = scene.add.graphics().setBlendMode(ADD);
  drawStarNetwork({ ...at.stars, g: net, drown: 0, weight: 1.4 });
  // What lies outside the painted arena is drawn apart, and only while it is seen.
  const outer = at.beyond ? [scene.add.graphics(), scene.add.graphics().setBlendMode(ADD)] : null;
  const isOut = (n: Node) => Math.abs(n.j) > columns(at, n.i);
  const layersFor = (away: boolean) => (away && outer ? outer : [bed, net]);
  const tie = (a: Pt, b: Pt, wide: number, strength: number, [bed, net]: Phaser.GameObjects.Graphics[] = layersFor(false)) => {
    bed.lineStyle(wide * 3.2, BED, 0.42 * strength);
    bed.lineBetween(a.x, a.y, b.x, b.y);
    net.lineStyle(wide, color, 0.75 * strength);
    net.lineBetween(a.x, a.y, b.x, b.y);
  };
  for (const [a, b] of links) tie(a, b, 0.6 + 1.3 * Math.min(a.k, b.k), clearOf(at, a, b), layersFor(isOut(a) || isOut(b)));
  for (const n of nodes) {
    const [bed, net] = layersFor(isOut(n));
    const r = (3 + 4 * hash01(n.i + 3, n.j + 9)) * n.k;
    bed.fillStyle(BED, 0.5);
    fillOval(bed, n.x, n.y, r * 6, r * 3);
    net.fillStyle(color, 0.3);
    fillOval(net, n.x, n.y, r * 4, r * 2);
    net.fillStyle(color, 0.9);
    fillOval(net, n.x, n.y, r * 1.8, r * 0.9);
  }
  // The heart goes over into the stars around it and into the floor under it.
  const out = (p: Pt) => Math.hypot((p.x - heart.x) / at.heartRx, (p.y - heart.y) / at.heartRy);
  const edge = (p: Pt): Pt => {
    const f = 0.72 / out(p);
    return { x: heart.x + (p.x - heart.x) * f, y: heart.y + (p.y - heart.y) * f };
  };
  for (const p of starPoints(at.stars)) if (out(p) > 0.85 && out(p) < 1.25) tie(p, edge(p), 1, 0.7);
  for (const n of nodes) if (!n.next && out(n) < 1.5) tie(n, edge(n), 0.9, 0.7);
  reach.add([bed, net]);
  outer?.forEach((g) => reach.add(g.setVisible(false)));
  scene.tweens.add({ targets: outer ? [net, outer[1]] : net, alpha: { from: 0.72, to: 1 }, duration: 2300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

  // What it takes from the player: lights that set out around them and run
  // from link to link into the heart.
  const sources = nodes.filter((n) => n.next && floorDistance(n, player) < SOURCE);
  const lights = (sources.length ? sources : nodes).length
    ? Array.from({ length: LIGHTS }, (_, i) => {
        const img = scene.add.image(0, 0, FX_TEX.spark).setBlendMode(ADD).setTint(blend(playerColor, 0xffffff, 0.6)).setDisplaySize(20, 20).setVisible(false);
        reach.add(img);
        return { img, from: undefined as Node | undefined, gone: 0, wait: i * 260, turn: i };
      })
    : [];

  // The dark corners and the smoke are those of the view, so they go out with it
  // where the camera sees past the painted arena.
  let fitted = '';
  const fit = () => {
    const cam = scene.cameras.main;
    const [cx, cy] = [cam.scrollX + cam.width / 2, cam.scrollY + cam.height / 2];
    const [hw, hh] = [cam.width / 2 / cam.zoom + VIEW_ROOM, cam.height / 2 / cam.zoom + VIEW_ROOM];
    const x0 = Math.min(at.x0, cx - hw);
    const x1 = Math.max(at.x1, cx + hw);
    const top = Math.min(at.top, cy - hh);
    const bottom = Math.max(at.bottom, cy + hh);
    const now = `${x0} ${x1} ${top} ${bottom}`;
    if (now === fitted) return;
    fitted = now;
    shade.setPosition(x0, top).setDisplaySize(x1 - x0, bottom - top);
    smoke.parts.setPosition((x0 + x1) / 2, (top + bottom) / 2).setScale((x1 - x0) / w, (bottom - top) / h);
    outer?.forEach((g) => g.setVisible(x0 < at.x0 || x1 > at.x1));
  };

  const step = (_: number, dt: number) => {
    // It stands and falls with the heart.
    reach.setAlpha(body.alpha).setVisible(body.visible);
    fit();
    for (const l of lights) {
      if (!l.from) {
        l.wait -= dt;
        if (l.wait > 0) continue;
        const from = sources.length ? sources : nodes;
        l.from = from[(l.turn * 7) % from.length];
        l.turn += LIGHTS;
        l.gone = 0;
        l.img.setVisible(true);
      }
      l.gone += dt * LIGHT_SPEED;
      let to: Pt = l.from.next ?? heart;
      let length = Math.hypot(to.x - l.from.x, to.y - l.from.y);
      while (l.gone > length && l.from.next) {
        l.gone -= length;
        l.from = l.from.next;
        to = l.from.next ?? heart;
        length = Math.hypot(to.x - l.from.x, to.y - l.from.y);
      }
      const t = Math.min(1, l.gone / length);
      l.img.setPosition(l.from.x + (to.x - l.from.x) * t, l.from.y + (to.y - l.from.y) * t);
      if (t < 1) continue;
      l.from = undefined;
      l.wait = 300;
      l.img.setVisible(false);
    }
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, step);
  reach.once(Phaser.GameObjects.Events.DESTROY, () => scene.events.off(Phaser.Scenes.Events.UPDATE, step));
  body.once(Phaser.GameObjects.Events.DESTROY, () => reach.destroy());
  reach.setData('retint', (c: number) => smoke.retint(smokeTint(c)));
  return reach;
}

// The network in the floor: the scattered triangular lattice of the sky
// (art/stars.ts) laid on the ground, each point knowing the link that leads
// toward the heart.
function floorNetwork(at: ReachPlace) {
  const { heart, player } = at;
  const middle = (at.x0 + at.x1) / 2;
  const grid = new Map<string, Node>();
  const rows = Math.floor((FARTHEST - NEAREST) / ROW_STEP);
  for (let i = 0; i <= rows; i++) {
    const cols = columns(at, i, at.beyond);
    for (let j = -cols; j <= cols; j++) {
      const depth = NEAREST + (i + (hash01(i * 13 + 5, j * 17 + 4) - 0.5) * 0.6) * ROW_STEP;
      const k = 1 / depth;
      const x = middle + (j + mod2(i) * 0.5 + (hash01(i * 7 + 1, j * 11 + 2) - 0.5) * 0.6) * COL_STEP * k;
      const y = at.horizonY + at.floorK * k;
      if (floorDistance({ x, y }, player) < CLEARING) continue;
      grid.set(`${i},${j}`, { i, j, x, y, k, far: Math.hypot(x - heart.x, y - heart.y) });
    }
  }
  const nodes = [...grid.values()];
  const links: [Node, Node][] = [];
  for (const a of nodes) {
    for (const [di, dj] of [[0, 1], [1, mod2(a.i) - 1], [1, mod2(a.i)]]) {
      const b = grid.get(`${a.i + di},${a.j + dj}`);
      if (!b || hash01(a.i * 19 + di * 5 + dj * 3, a.j * 23 + 7) < LEFT_OUT || !clearOf(at, a, b)) continue;
      links.push([a, b]);
      const [out, inner] = a.far > b.far ? [a, b] : [b, a];
      if (!out.next || inner.far < out.next.far) out.next = inner;
    }
  }
  return { nodes, links };
}

// How many points a row of the lattice has to each side of the middle.
const columns = (at: ReachPlace, row: number, beyond = 0) => Math.ceil(((at.x1 - at.x0) / 2 + beyond) * ((NEAREST + row * ROW_STEP) / COL_STEP)) + 1;

const mod2 = (n: number) => ((n % 2) + 2) % 2;
// Distances around the player are taken on the floor, which is seen at a slant.
const floorDistance = (p: Pt, q: Pt) => Math.hypot(p.x - q.x, (p.y - q.y) * 2.2);

// 0 for a link that would run under the player, 1 for any other.
function clearOf(at: ReachPlace, a: Pt, b: Pt): number {
  for (let t = 0; t <= 1; t += 0.25) {
    if (floorDistance({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }, at.player) < CLEARING) return 0;
  }
  return 1;
}

function paintShade(ctx: CanvasRenderingContext2D) {
  const { width, height } = ctx.canvas;
  ctx.scale(1, height / width);
  const g = ctx.createRadialGradient(width / 2, width / 2, width * 0.3, width / 2, width / 2, width * 0.68);
  const dark = `${AURA_DARK >> 16},${(AURA_DARK >> 8) & 255},${AURA_DARK & 255}`;
  g.addColorStop(0, `rgba(${dark},0)`);
  g.addColorStop(1, `rgba(${dark},0.8)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, width);
}
