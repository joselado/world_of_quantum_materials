import Phaser from 'phaser';
import type { Biome } from './biomes';
import { blend, shade } from './colors';
import { ON_PRIMARY, REFERENCE_BLUE_GREY, STORY_LAVENDER, TUTORIAL_CYAN } from '../ui/theme';

// One small hand-drawn icon per Lab station (scenes/panels/hubStations.ts's
// seven reference/settings stations, plus HubScene's own Qumatex and the
// way out into the world) -- the
// motif STYLE.md's "Lab panels" section describes, planted inside that
// station's own button on the Lab's console (HubScene.addStation) rather
// than inside the panel the button opens.
// Built from the same Phaser.GameObjects.Graphics primitive vocabulary as
// every other piece of art in this game (no external image assets, per
// STYLE.md). Every builder takes a fixed pixel `size` and returns a
// `Container` centered on its own (0,0) local origin -- callers position it,
// and never run it through ui/text.ts's fontPx()/fontScale(), since a
// decorative glyph's own size is art, not text (see ui/text.ts's own
// comment, and Qumatex's `crystalBlockH` in HubScene.ts for the established
// precedent).

export function makeQumatexMotif(scene: Phaser.Scene, size: number): Phaser.GameObjects.Container {
  const container = scene.add.container(0, 0);
  const color = 0x9a6ad9; // matches Qumatex's own panel stroke

  // A small 2x2 grid of tiny faceted gems -- reads as "an indexed catalog of
  // crystals" at a glance, distinct from the panel's own detail pane, which
  // renders one full-size makeCrystal for whichever single compound is
  // currently selected.
  const g = scene.add.graphics();
  const cellR = size * 0.22;
  const cells = [
    { dx: -0.3, dy: -0.3, shadeStep: 25 },
    { dx: 0.3, dy: -0.3, shadeStep: -5 },
    { dx: -0.3, dy: 0.3, shadeStep: -25 },
    { dx: 0.3, dy: 0.3, shadeStep: 10 },
  ];
  cells.forEach(({ dx, dy, shadeStep }) => {
    const cx = dx * size;
    const cy = dy * size;
    const pts = [
      { x: cx, y: cy - cellR },
      { x: cx + cellR * 0.8, y: cy },
      { x: cx, y: cy + cellR },
      { x: cx - cellR * 0.8, y: cy },
    ];
    g.fillStyle(shade(color, shadeStep), 1);
    g.fillPoints(pts, true);
    g.lineStyle(1, shade(color, shadeStep - 35), 0.9);
    g.strokePoints(pts, true);
  });
  container.add(g);

  return container;
}

// What the sign on the way out takes from the land it leads to: its ground, its road,
// and its hills seen from afar.
export type LandColors = Pick<Biome, 'ground' | 'path' | 'hillColor'>;

// The way out into the world: a road that is wide at the foot, winds once and goes over
// a low hill, with a second hill behind it. A flat picture on a button, with no frame
// around it and no sky, so that it says where the button leads and is no opening in the
// wall of a room that has none.
export function makeRoadMotif(scene: Phaser.Scene, size: number, land: LandColors): Phaser.GameObjects.Container {
  const container = scene.add.container(0, 0);
  paintRoadMotif(scene, container, size, land);
  return container;
}

const ROAD_STEPS = 16;
// The least brightness of the road, of 255. In World 9 the road is as dark as the ground
// beside it, and at this size the road is what is read.
const ROAD_LIGHT = 190;

// The same sign for another land, in the container it has. False when it shows that land
// already.
export function paintRoadMotif(scene: Phaser.Scene, container: Phaser.GameObjects.Container, size: number, land: LandColors): boolean {
  const colors = [land.ground, land.path, land.hillColor].join();
  if (container.getData('colors') === colors) return false;
  container.setData('colors', colors);
  container.removeAll(true);
  const g = scene.add.graphics();
  container.add(g);
  const ink = Phaser.Display.Color.HexStringToColor(ON_PRIMARY).color;
  const hill = (x: number, half: number, foot: number, tall: number, round: number) =>
    Array.from({ length: 25 }, (_, i) => {
      const u = i / 12 - 1;
      return { x: size * (x + half * u), y: size * (foot - tall * Math.max(0, Math.cos((u * Math.PI) / 2)) ** round) };
    });
  const stand = (outline: { x: number; y: number }[], color: number) => {
    g.fillStyle(color, 1);
    g.fillPoints(outline, true);
    g.lineStyle(size * 0.064, ink, 1);
    g.strokePoints(outline, true, true);
  };
  stand(hill(0.2, 0.34, 0.24, 0.6, 0.95), land.hillColor);
  stand(hill(0, 0.55, 0.44, 0.54, 0.62), land.ground);

  const [left, right] = [-0.5, 0.5].map((side) =>
    Array.from({ length: ROAD_STEPS + 1 }, (_, i) => {
      const far = i / ROAD_STEPS;
      const near = (1 - far) ** 1.2;
      const middle = 0.2 * Math.sin(2 * Math.PI * far) * (1 - 0.4 * far) - 0.05;
      return { x: size * (middle + side * (0.09 + 0.47 * near)), y: size * (-0.12 + 0.56 * near) };
    })
  );
  let road = land.path;
  while (brightness(road) < ROAD_LIGHT) road = blend(road, 0xffffff, 0.12);
  g.fillStyle(road, 1);
  for (let i = 1; i <= ROAD_STEPS; i++) g.fillPoints([left[i - 1], right[i - 1], right[i], left[i]], true);
  g.lineStyle(size * 0.05, ink, 1);
  g.strokePoints(left);
  g.strokePoints(right);
  return true;
}

const brightness = (c: number) => 0.3 * (c >> 16) + 0.59 * ((c >> 8) & 255) + 0.11 * (c & 255);

export function makeMovesMotif(scene: Phaser.Scene, size: number): Phaser.GameObjects.Container {
  const container = scene.add.container(0, 0);
  const color = 0xff9a4a; // Phonon Beam's own attack-effect orange, the one class every move class shares

  const glow = scene.add.circle(0, 0, size * 0.5, color, 0.14);
  glow.setBlendMode(Phaser.BlendModes.ADD);
  container.add(glow);

  // A jagged energy bolt standing for the bolt-class attacks (Phonon Beam/
  // Electron Pulse/Spinon Swap), in their shared attack-effect orange -- a
  // static icon reading as "an attack," not a copy of the battle animation.
  const g = scene.add.graphics();
  const pts = [
    { x: -size * 0.05, y: -size * 0.55 },
    { x: size * 0.18, y: -size * 0.08 },
    { x: -size * 0.02, y: -size * 0.02 },
    { x: size * 0.1, y: size * 0.55 },
    { x: -size * 0.22, y: size * 0.02 },
    { x: size * 0.02, y: -size * 0.06 },
  ];
  g.fillStyle(shade(color, 35), 1);
  g.fillPoints(pts, true);
  g.lineStyle(1.5, shade(color, -35), 1);
  g.strokePoints(pts, true);
  container.add(g);

  return container;
}

export function makeStatsMotif(scene: Phaser.Scene, size: number): Phaser.GameObjects.Container {
  const container = scene.add.container(0, 0);
  const color = REFERENCE_BLUE_GREY;

  // A small ascending bar chart -- three bars, tallest last -- read as "your
  // stats climbing," rather than a literal dial (a dial's needle position
  // would have nothing to point at here).
  const g = scene.add.graphics();
  const bars = [
    { x: -size * 0.32, h: size * 0.36, shadeStep: -10 },
    { x: 0, h: size * 0.58, shadeStep: 15 },
    { x: size * 0.32, h: size * 0.82, shadeStep: 35 },
  ];
  const barW = size * 0.22;
  const baseY = size * 0.46;
  bars.forEach(({ x, h, shadeStep }) => {
    g.fillStyle(shade(color, shadeStep), 1);
    g.fillRoundedRect(x - barW / 2, baseY - h, barW, h, 2);
    g.lineStyle(1, shade(color, shadeStep - 30), 0.8);
    g.strokeRoundedRect(x - barW / 2, baseY - h, barW, h, 2);
  });
  g.lineStyle(1, shade(color, -20), 0.6);
  g.lineBetween(-size * 0.46, baseY, size * 0.46, baseY);
  container.add(g);

  return container;
}

export function makeAbilitiesMotif(scene: Phaser.Scene, size: number): Phaser.GameObjects.Container {
  const container = scene.add.container(0, 0);
  const color = 0x8fa0ff; // the muted blue-violet of what is always on

  const g = scene.add.graphics();
  const w = size * 0.5;
  const h = size * 0.62;
  const shieldPts = [
    { x: -w, y: -h * 0.75 },
    { x: 0, y: -h },
    { x: w, y: -h * 0.75 },
    { x: w, y: h * 0.1 },
    { x: 0, y: h },
    { x: -w, y: h * 0.1 },
  ];
  g.fillStyle(shade(color, -15), 1);
  g.fillPoints(shieldPts, true);
  g.fillStyle(shade(color, 20), 0.9);
  g.fillPoints(
    shieldPts.map((p) => ({ x: p.x * 0.62, y: p.y * 0.62 })),
    true
  );
  g.lineStyle(1.5, shade(color, -45), 1);
  g.strokePoints(shieldPts, true);
  container.add(g);

  const emblem = scene.add.circle(0, -h * 0.05, size * 0.1, 0xffffff, 0.85);
  container.add(emblem);

  return container;
}

export function makeTutorialMotif(scene: Phaser.Scene, size: number): Phaser.GameObjects.Container {
  const container = scene.add.container(0, 0);
  const color = TUTORIAL_CYAN; // the tutorial panels' own cyan

  // A small open book -- two pages splayed from a center spine.
  const g = scene.add.graphics();
  const spineX = 0;
  const pageW = size * 0.42;
  const pageH = size * 0.58;
  g.fillStyle(shade(color, -25), 1);
  g.fillPoints(
    [
      { x: spineX, y: -pageH * 0.5 },
      { x: spineX - pageW, y: -pageH * 0.36 },
      { x: spineX - pageW, y: pageH * 0.5 },
      { x: spineX, y: pageH * 0.36 },
    ],
    true
  );
  g.fillStyle(shade(color, 20), 1);
  g.fillPoints(
    [
      { x: spineX, y: -pageH * 0.5 },
      { x: spineX + pageW, y: -pageH * 0.36 },
      { x: spineX + pageW, y: pageH * 0.5 },
      { x: spineX, y: pageH * 0.36 },
    ],
    true
  );
  g.lineStyle(1, shade(color, -45), 0.9);
  for (const dy of [-0.16, 0, 0.16]) {
    g.lineBetween(spineX - pageW * 0.7, dy * pageH, spineX - pageW * 0.15, dy * pageH + pageH * 0.05);
    g.lineBetween(spineX + pageW * 0.15, dy * pageH + pageH * 0.05, spineX + pageW * 0.7, dy * pageH);
  }
  g.lineStyle(1.5, shade(color, -55), 1);
  g.lineBetween(spineX, -pageH * 0.5, spineX, pageH * 0.5);
  container.add(g);

  return container;
}

export function makeStoryMotif(scene: Phaser.Scene, size: number): Phaser.GameObjects.Container {
  const container = scene.add.container(0, 0);
  const color = STORY_LAVENDER; // the story panels' own lavender

  const glow = scene.add.circle(0, 0, size * 0.48, color, 0.12);
  glow.setBlendMode(Phaser.BlendModes.ADD);
  container.add(glow);

  // The route, not a book: a road stepping through its waypoints, the same
  // shape World 10's mirrored sky traces across the map. The near waypoints
  // are lit and the far ones are not, so the glyph reads both as the arc
  // filling in as it is read and as the road's own light dying the further
  // along it goes (WORLDS.md's light rule). An abstract diagram rather than
  // scenery, since the Lab has no outside.
  const g = scene.add.graphics();
  const nodes = [
    { x: -0.4, y: 0.36 },
    { x: -0.14, y: -0.04 },
    { x: 0.14, y: 0.18 },
    { x: 0.4, y: -0.36 },
  ].map((p) => ({ x: p.x * size, y: p.y * size }));
  g.lineStyle(1.5, shade(color, -25), 0.9);
  for (let i = 1; i < nodes.length; i++) g.lineBetween(nodes[i - 1].x, nodes[i - 1].y, nodes[i].x, nodes[i].y);
  nodes.forEach((node, i) => {
    const walked = i < 2;
    g.fillStyle(walked ? shade(color, 35) : shade(color, -50), 1);
    g.fillCircle(node.x, node.y, size * (walked ? 0.11 : 0.085));
    g.lineStyle(1, shade(color, -60), 0.9);
    g.strokeCircle(node.x, node.y, size * (walked ? 0.11 : 0.085));
  });
  container.add(g);

  return container;
}

export function makeSettingsMotif(scene: Phaser.Scene, size: number): Phaser.GameObjects.Container {
  const container = scene.add.container(0, 0);
  const color = REFERENCE_BLUE_GREY;

  // A small gear -- a ring of teeth plus a hub -- with a second, smaller
  // gear meshed at its lower-right so it still reads as "settings/tuning"
  // rather than a plain cog-shaped badge.
  const g = scene.add.graphics();
  const drawGear = (cx: number, cy: number, r: number, teeth: number, col: number) => {
    g.fillStyle(shade(col, -15), 1);
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      const tx = cx + Math.cos(a) * r * 1.28;
      const ty = cy + Math.sin(a) * r * 1.28;
      g.fillCircle(tx, ty, r * 0.24);
    }
    g.fillStyle(shade(col, 10), 1);
    g.fillCircle(cx, cy, r);
    g.lineStyle(1.5, shade(col, -50), 1);
    g.strokeCircle(cx, cy, r);
    g.fillStyle(shade(col, -50), 1);
    g.fillCircle(cx, cy, r * 0.32);
  };
  drawGear(-size * 0.14, -size * 0.1, size * 0.32, 8, color);
  drawGear(size * 0.24, size * 0.24, size * 0.18, 6, shade(color, 20));
  container.add(g);

  return container;
}

export function makeTitleScreenMotif(scene: Phaser.Scene, size: number): Phaser.GameObjects.Container {
  const container = scene.add.container(0, 0);
  const color = STORY_LAVENDER;

  // The title card itself -- a lit plaque carrying the showcase crystal over
  // two menu lines. Deliberately not another road: that one already means
  // "out into a world," and this station is the one way out of the game
  // rather than into any part of it.
  const g = scene.add.graphics();
  const w = size * 0.88;
  const h = size * 0.68;
  const r = size * 0.1;
  g.fillStyle(shade(color, -72), 1);
  g.fillRoundedRect(-w / 2, -h / 2, w, h, r);
  g.lineStyle(1.5, color, 0.9);
  g.strokeRoundedRect(-w / 2, -h / 2, w, h, r);

  const gemR = size * 0.16;
  const gemY = -h * 0.14;
  g.fillStyle(shade(color, 30), 1);
  g.fillPoints(
    [
      { x: 0, y: gemY - gemR },
      { x: gemR * 0.72, y: gemY },
      { x: 0, y: gemY + gemR },
      { x: -gemR * 0.72, y: gemY },
    ],
    true
  );

  // Two menu lines under it, the second dimmer, so the plaque reads as a
  // screen with choices on it rather than a framed picture.
  const barH = size * 0.055;
  g.fillStyle(color, 0.8);
  g.fillRect(-w * 0.26, h * 0.12, w * 0.52, barH);
  g.fillStyle(color, 0.45);
  g.fillRect(-w * 0.17, h * 0.28, w * 0.34, barH);
  container.add(g);

  return container;
}
