import Phaser from 'phaser';
import { blend } from './colors';
import { drawGlow } from './attackShapes';
import { fillDot } from './shapes';
import { makeDarkCloud } from './darkCloud';
import { FX_TEX, ensureFxTextures } from './fxTextures';
import { SPARK_SLICE_MS } from '../scenes/overworld/terrain/materials/consuming';

// The Quantum Adapted -- World 10's third and last finale stage (DESIGN.md
// §6): not a copy of the player but the environment that measured
// them. A smoke that does not rise, lit from inside, with sparks running
// through it and the record -- the network in the player's colour -- still
// burning in it like a filament. It has no edge: it thins out over a good part
// of the arena and goes over into the world's own stars and ground, which the
// rest of it reaches through (art/quantumReach.ts). Its colour is whichever real compound the environment is answering as this
// round (BattleScene.rollQuantumForm), taken through `retint` without
// rebuilding: new smoke comes in the new colour and the old smoke fades on
// its own lifespan, so a form change crossfades rather than cuts.
//
// Blend follows what a thing is (STYLE.md): the smoke is NORMAL at a mid
// value so it reads against the dark arena and survives the greyscale
// squint; the sparks, the core and the network are ADD, kept dim so the
// player's own crystal keeps the highest contrast on screen. A cloud
// hovers, so no contact shadow -- a faint lit pool on the floor under it
// instead, the way the golem's scorch reads the ground under a lit thing.
//
// The particle budget is capped by count, not rate: the cloud's own number of
// puffs and the *_ALIVE constants bound what is ever drawn per frame however
// the emitters are fed.
// Everything that drifts is tweened together as a group; nothing on the
// returned root is tweened (the caller owns that transform, and squashes it
// on a hit). Anchored like the golem: the root's origin is a ground
// reference and the cloud's centre hangs CLOUD_LIFT above it.
//
// Every child sits directly in the returned container, and the two
// emitters come last: under Phaser 3.90's WebGL renderer a particle emitter
// inside a container draws only when nothing follows it in that container's
// list (a Graphics after it, even one wrapped in a sub-container, loses the
// emitter's whole batch), so the cloud has no inner rig the way the golem
// does. What is an emitter is therefore drawn over the network: the gas and
// the sparks, which are light. The dark body of the smoke has to stand behind
// it, so it is made of plain images (art/darkCloud.ts).

// How far over its ground point the heart hangs, and the half axes of the
// network in it, all in units of the size.
export const CLOUD_LIFT = 0.55;
export const HEART_RX = 1.8;
export const HEART_RY = 1;
const GAS_ALIVE = 9;
const SPARKS_ALIVE = 10;
// The texture sizes the scales below are relative to (art/fxTextures.ts).
const SMOKE_PX = 128;
const SPARK_PX = 32;
// The body layer's dark and the gas layer's light, blended toward from the
// compound's colour: the arena floor here is pale, so the cloud needs mass
// darker than the floor to read as smoke at all, and light above it to read
// as lit from inside.
const SMOKE_DARK = 0x1a0e2a;
const bodyTint = (c: number) => blend(c, SMOKE_DARK, 0.86);
const gasTint = (c: number) => blend(c, 0xffffff, 0.2);

export function makeQuantumAdapted(
  scene: Phaser.Scene,
  size: number,
  tint: number,
  playerColor: number,
  opts: { footDrop?: number } = {}
): Phaser.GameObjects.Container {
  ensureFxTextures(scene);
  const container = scene.add.container(0, 0);
  const footY = opts.footDrop ?? 0;
  const cy = footY - size * CLOUD_LIFT;
  const cloudR = size * 1.0;

  // The lit pool on the floor, under everything. Retinted with the cloud.
  const pool = scene.add.image(0, footY, FX_TEX.glow).setDisplaySize(size * 3.4, size * 0.5).setBlendMode(Phaser.BlendModes.ADD).setTint(tint);
  container.add(pool);

  scene.tweens.add({ targets: pool, alpha: { from: 0.55, to: 1 }, duration: 1900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

  // The smoke's dark body, which gives the cloud its mass against the pale
  // floor, behind everything that burns in it.
  const body = makeDarkCloud(scene, { rx: cloudR * 1.2, ry: cloudR * 0.45, puff: size * 1.35, count: 26, tint: bodyTint(tint) });
  container.add(body.parts.setPosition(0, cy));
  const k = (size * 1.25) / SMOKE_PX;

  // The core: a small bright heart the smoke is lit from, breathing.
  const core = scene.add.graphics();
  core.setPosition(0, cy);
  core.setBlendMode(Phaser.BlendModes.ADD);
  const drawCore = (c: number) => {
    core.clear();
    drawGlow(core, blend(c, 0xffffff, 0.55), 0, 0, size * 0.16, 0.22);
  };
  drawCore(tint);
  container.add(core);
  scene.tweens.add({ targets: core, alpha: { from: 0.6, to: 1 }, scale: { from: 0.92, to: 1.08 }, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

  // The record inside the bath: the network in the player's colour, dense at
  // the heart and thinner and fainter outward, so that it has no edge. One
  // drawing that stands, and over it the links that spark, on the clock that
  // the ground and the reflection spark on.
  const { nodes, links } = cloudNetwork(size * HEART_RX, size * HEART_RY);
  const lit = blend(playerColor, 0xffffff, 0.45);
  const net = scene.add.graphics().setPosition(0, cy).setBlendMode(Phaser.BlendModes.ADD);
  for (const [a, b] of links) {
    const f = Math.min(a.fade, b.fade);
    net.lineStyle(0.7 + 1.1 * f, lit, 0.12 + 0.6 * f);
    net.lineBetween(a.x, a.y, b.x, b.y);
  }
  for (const n of nodes) {
    const r = 1.6 + (1.4 + 1.8 * n.h) * n.fade;
    net.fillStyle(lit, 0.06 + 0.2 * n.fade);
    fillDot(net, n.x, n.y, r * 2.4);
    net.fillStyle(lit, 0.35 + 0.65 * n.fade);
    fillDot(net, n.x, n.y, r);
  }
  container.add(net);
  const sparking = scene.add.graphics().setPosition(0, cy).setBlendMode(Phaser.BlendModes.ADD);
  container.add(sparking);
  const draw = () => {
    if (!sparking.active) return;
    sparking.clear();
    const slice = Math.floor(scene.time.now / SPARK_SLICE_MS);
    links.forEach(([a, b], i) => {
      if (hash01(i * 0.731 + slice * 0.618, i * 0.137) > 0.05) return;
      sparking.lineStyle(1.8, 0xffffff, 0.35 + 0.6 * Math.min(a.fade, b.fade));
      sparking.lineBetween(a.x, a.y, b.x, b.y);
    });
  };
  draw();
  const clock = scene.time.addEvent({ delay: SPARK_SLICE_MS, loop: true, callback: draw });

  // The lit gas over it all, thin enough for the network to show through.
  const gas = scene.add.particles(0, cy, FX_TEX.smoke, {
    x: { min: -cloudR * 1.2, max: cloudR * 1.2 },
    y: { min: -cloudR * 0.42, max: cloudR * 0.42 },
    lifespan: { min: 1600, max: 2800 },
    speed: { min: 4, max: 16 },
    angle: { min: 0, max: 360 },
    rotate: { min: 0, max: 360 },
    scale: { start: 0.4 * k, end: 0.8 * k },
    alpha: { start: 0.3, end: 0 },
    tint: gasTint(tint),
    frequency: 240,
    // Already there when the form takes the field.
    advance: 2000,
    maxAliveParticles: GAS_ALIVE,
  });
  gas.setBlendMode(Phaser.BlendModes.ADD);
  container.add(gas);

  // Sparks: short, bright, sparse, born anywhere in the cloud.
  const sk = (size * 0.22) / SPARK_PX;
  const sparks = scene.add.particles(0, cy, FX_TEX.spark, {
    x: { min: -cloudR * 1.4, max: cloudR * 1.4 },
    y: { min: -cloudR * 0.5, max: cloudR * 0.5 },
    lifespan: { min: 260, max: 560 },
    speed: { min: 20, max: 70 },
    angle: { min: 0, max: 360 },
    scale: { start: sk, end: 0 },
    alpha: { start: 1, end: 0 },
    tint: [0xffffff, blend(playerColor, 0xffffff, 0.5)],
    frequency: 170,
    maxAliveParticles: SPARKS_ALIVE,
  });
  sparks.setBlendMode(Phaser.BlendModes.ADD);
  container.add(sparks);

  // The drift: the whole cloud wanders about its ground point, as one group.
  const drifting = [body.parts, gas, core, net, sparking, sparks];
  scene.tweens.add({ targets: drifting, x: { from: -size * 0.03, to: size * 0.03 }, duration: 2700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  scene.tweens.add({ targets: drifting, y: { from: cy - size * 0.03, to: cy + size * 0.03 }, duration: 3400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

  // A form change: the smoke to come, the core and the pool take the new
  // colour; the smoke already in the air keeps the old one and fades.
  container.setData('retint', (c: number) => {
    body.retint(bodyTint(c));

    gas.particleTint = gasTint(c);
    drawCore(c);
    pool.setTint(c);
  });

  container.once(Phaser.GameObjects.Events.DESTROY, () => clock.remove(false));
  return container;
}

interface CloudNode {
  x: number;
  y: number;
  h: number;
  // 1 at the heart, going to 0 at an uneven edge.
  fade: number;
}

const hash01 = (x: number, y: number) => Math.abs((Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1);

// The cloud's own points and links: a scattered triangular lattice on a disc,
// stretched outward so that it is closest at the heart, and laid in the
// ellipse of half axes rx and ry.
const RINGS = 8;
function cloudNetwork(rx: number, ry: number) {
  const grid = new Map<string, CloudNode>();
  for (let i = -RINGS - 1; i <= RINGS + 1; i++) {
    for (let j = -RINGS - 1; j <= RINGS + 1; j++) {
      const odd = Math.abs(i % 2);
      const u = (j + odd * 0.5 + (hash01(i * 7 + 1, j * 11 + 2) - 0.5) * 0.7) / RINGS;
      const v = ((i + (hash01(i * 13 + 5, j * 17 + 4) - 0.5) * 0.7) * 0.87) / RINGS;
      const out = Math.hypot(u, v);
      const h = hash01(i * 3 + 9, j * 5 + 1);
      // Points are lost toward the edge one by one, not along a line.
      if (out > 1.05 || out > 0.6 + 0.6 * h) continue;
      const stretch = Math.pow(out, 0.4);
      grid.set(`${i},${j}`, { x: u * stretch * rx, y: v * stretch * ry, h, fade: Math.max(0, 1 - out) ** 0.8 });
    }
  }
  const links: [CloudNode, CloudNode][] = [];
  for (const [key, a] of grid) {
    const [i, j] = key.split(',').map(Number);
    const odd = Math.abs(i % 2);
    for (const [di, dj] of [[0, 1], [1, odd - 1], [1, odd]]) {
      const b = grid.get(`${i + di},${j + dj}`);
      if (b && hash01(i * 19 + di * 5 + dj * 3, j * 23 + 7) > 0.14) links.push([a, b]);
    }
  }
  return { nodes: [...grid.values()], links };
}

// Recolours a cloud built above for the compound it is answering as now.
export function retintQuantumAdapted(container: Phaser.GameObjects.Container, tint: number) {
  const fn = container.getData('retint') as ((c: number) => void) | undefined;
  fn?.(tint);
}

// The turn row's icon for the environment (scenes/battle/hud.ts's
// drawTurnPreview): a soft lit dot in the round's compound colour with a
// spark of the player's colour at its heart -- the cloud reduced to what
// reads at this size. Static, like makeBossIcon.
export function makeQuantumIcon(scene: Phaser.Scene, size: number, tint: number, playerColor: number): Phaser.GameObjects.Container {
  const container = scene.add.container(0, 0);
  const g = scene.add.graphics();
  g.setBlendMode(Phaser.BlendModes.ADD);
  drawGlow(g, blend(tint, 0xffffff, 0.35), 0, 0, size * 0.16, 0.85);
  g.fillStyle(blend(playerColor, 0xffffff, 0.5), 1);
  g.fillCircle(0, 0, size * 0.07);
  container.add(g);
  return container;
}
