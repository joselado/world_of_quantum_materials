import Phaser from 'phaser';
import { BIOMES } from '../../art/biomes';
import type { Biome, WallTheme } from '../../art/biomes';
import { tintMask } from '../../art/canvasRenderer';
import { CANVAS_H, CANVAS_W } from '../../config/screen';
import { addFastGraphics } from '../../art/fastGraphics';
import { addPaintedTexture } from '../../art/paintedTexture';
import { paintSky } from '../../art/skyPainting';
import { LANDMARK_PX, landmarkBox, landmarksOf, paintLandmark, type Landmark } from '../../art/landmarks';
import { hashSeed, seededRandom } from '../../art/colors';
import { LANE_PX } from '../../art/perspective';
import type { Coast } from '../../world/shore';
import { drawPlain, farAirPipeline, mixFarAir } from '../../art/airPipeline';
import type { WorldLook } from '../../ultraquantum';
import { DRAW_DISTANCE_TILES, FARTHEST_TILES, SKYLINE_Y, TILE_SCALE, frame, gridH, gridW, projectTile } from './projection';
import { eyeInView, heightInView, reliefInView } from './terrain/relief';
import type { Relief } from './terrain/relief';

// The parts of the overworld that are pictures and not geometry: the sky, the
// landmarks beyond the last row of ground and the mist at their feet, and the
// shade at the frame's corners. The air itself is clear: nothing floats in it that
// could be taken for dust or for a pickup. Each is painted once into a texture when the world is entered, so it
// can be as soft and as detailed as a painting and costs one image a frame.

// A painting as an image, with its texture freed together with it. WebGL
// draws at the size the game is shown at, which can change while a scene runs,
// so there a painting always has two texture pixels per game pixel. The Canvas
// renderer stays at one.
//
// `onGpu` paints on the graphics card, which makes the upload of a whole frame
// several times cheaper (art/paintedTexture.ts). Its pixels go with a lost
// graphics context, so it is then painted again when the context comes back.
export function addPainting(scene: Phaser.Scene, key: string, w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void, { onGpu = false } = {}) {
  const k = scene.renderer.type === Phaser.WEBGL ? 2 : 1;
  const make = () => {
    if (scene.textures.exists(key)) scene.textures.remove(key);
    addPaintedTexture(
      scene.textures,
      key,
      w * k,
      h * k,
      (ctx) => {
        ctx.scale(k, k);
        paint(ctx);
      },
      { onGpu }
    );
  };
  make();
  const image = scene.add.image(0, 0, key).setOrigin(0, 0).setScale(1 / k);
  const { renderer } = scene;
  const again = () => {
    make();
    image.setTexture(key);
  };
  if (onGpu && renderer.type === Phaser.WEBGL) renderer.on(Phaser.Renderer.Events.RESTORE_WEBGL, again);
  image.once(Phaser.GameObjects.Events.DESTROY, () => {
    renderer.off(Phaser.Renderer.Events.RESTORE_WEBGL, again);
    if (scene.textures.exists(key)) scene.textures.remove(key);
  });
  return image;
}

const TILE_PX = TILE_SCALE * LANE_PX;
const SKY_H = SKYLINE_Y + 12;

// The name of every part of the sky, which is as far as ever while the camera goes down into a
// fight (battle/dive.ts's holdBack).
export const SKY = 'sky';

export function addSky(scene: Phaser.Scene, world: number, biome: Biome, look: WorldLook | null) {
  const paint = look?.paintSky ?? paintSky;
  return drawPlain(addPainting(scene, 'overworld-sky', CANVAS_W, SKY_H, (ctx) => paint(ctx, { world, biome, x0: 0, x1: CANVAS_W, top: 0, horizonY: SKYLINE_Y }), { onGpu: true })).setName(SKY);
}

// The next world's sky, over the lower part of this one's. The walk brings it in
// (addHorizon's `follow`).
export function addNextSky(scene: Phaser.Scene, world: number, look: WorldLook | null): Phaser.GameObjects.Image | null {
  const biome = BIOMES[world + 1];
  if (!biome) return null;
  const paint = look?.paintSky ?? paintSky;
  const { x0: from, x1: to } = frame;
  const beside = to > CANVAS_W;
  return addPainting(scene, beside ? 'overworld-next-sky-beside' : 'overworld-next-sky', to - from, SKY_H, (ctx) => {
    ctx.translate(-from, 0);
    paint(ctx, { world: world + 1, biome, x0: 0, x1: CANVAS_W, top: 0, horizonY: SKYLINE_Y, sunless: true, ...(beside ? { beside: { from, to } } : {}) });
    // It lies along the horizon and is gone overhead, which is still this
    // world's sky.
    ctx.globalCompositeOperation = 'destination-in';
    const low = ctx.createLinearGradient(0, 0, 0, SKYLINE_Y);
    for (const [y, a] of [[0, 0], [0.25, 0.06], [0.5, 0.32], [0.75, 0.76], [1, 1]]) low.addColorStop(y, `rgba(0,0,0,${a})`);
    ctx.fillStyle = low;
    ctx.fillRect(from, 0, to - from, SKY_H);
  }, { onGpu: true }).setPosition(from, 0).setName(SKY);
}

const ease = (from: number, to: number, t: number) => {
  const x = Math.min(1, Math.max(0, (t - from) / (to - from)));
  return x * x * (3 - 2 * x);
};

// Where the camera is in a world, for what stands far away in it and in the
// next one.
export interface HorizonView {
  // The camera's lane from the middle of the grid, in tiles.
  lane: number;
  // Rows walked from the entrance, and rows left to the pass.
  walked: number;
  left: number;
  // How far along the route that is, 0 at the entrance and 1 at the pass.
  ahead: number;
  // The colour of the air on the skyline.
  air: number;
  now: number;
}

export interface Horizon {
  // Where the mist on the skyline is drawn when it lies over the landmarks, as under
  // Canvas, where they have no air of their own and it covers their feet.
  mist: Phaser.GameObjects.Graphics | null;
  follow(view: HorizonView): void;
}

// A thing far away: its place on the map and its painting. Under WebGL the air
// between it and the eye is mixed into its colours (art/airPipeline.ts), so it goes
// into the distance as solid as it is, and what stands nearer hides it; under Canvas it
// is thinned out instead.
interface Far {
  // Rows from the entrance of this world, on through the pass into the next.
  row: (view: HorizonView) => number;
  lane: number;
  wide: number;
  size: number;
  image: Phaser.GameObjects.Image;
  // How much of the air it lets show, 1 for all of it.
  veiled: number;
  // How high its foot lies, and in which land that is.
  foot: number;
  on: Relief | null;
}

// A landmark is gone by the row where the ground is drawn tile by tile. It has left
// the frame by its side before (art/landmarks.ts), save in the widest worlds.
const NEAREST = DRAW_DISTANCE_TILES;
// Over so many rows a landmark comes out of the air, from the farthest one on.
const COMES_OVER = 35;

// How high the foot of a landmark lies, in tiles: at the lowest ground under it, so that
// the land before it covers all of its lower edge.
const FOOT_UNDER = 0.25;
function footOf(f: Far, lane: number, ahead: number): number {
  const on = reliefInView();
  if (!on) return 0;
  if (f.on === on) return f.foot;
  f.on = on;
  f.foot = Math.min(...[-0.5, -0.3, -0.1, 0.1, 0.3, 0.5].map((share) => heightInView(lane + share * f.wide, ahead))) - FOOT_UNDER;
  return f.foot;
}

// How much of the air lies over the top of something at a depth. The air is thickest on
// the ground, so over its foot there is as much as over the land there (art/airPipeline.ts).
const airAt = (depth: number) => 0.92 - 0.74 * Math.exp(-(depth - DRAW_DISTANCE_TILES) / 58);

const landmarkKey = (world: number, look: WorldLook | null) => `landmark-${BIOMES[world]?.wallTheme}-${look?.tag ?? ''}`;

// The lowest part of a landmark goes over into the land it stands on, so a range has no
// edge at its foot.
const FOOT_THINS = 0.3;
function thinFoot(ctx: CanvasRenderingContext2D, foot: number, h: number) {
  const thin = ctx.createLinearGradient(0, foot - h * FOOT_THINS, 0, foot);
  for (const t of [0, 0.25, 0.5, 0.75, 1]) thin.addColorStop(t, `rgba(0,0,0,${t * t * (3 - 2 * t)})`);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = thin;
  ctx.fillRect(0, foot - h * FOOT_THINS, ctx.canvas.width, h * FOOT_THINS);
  ctx.restore();
}

function landmarkTexture(scene: Phaser.Scene, world: number, look: WorldLook | null, theme: WallTheme, box: { w: number; h: number }, variant: number): string {
  const key = `${landmarkKey(world, look)}${variant}`;
  if (scene.textures.exists(key)) return key;
  const [w, h] = [Math.ceil(box.w * LANDMARK_PX), Math.ceil(box.h * LANDMARK_PX)];
  // Its foot lies on the lower edge of the picture, where its shader looks for it.
  const room = 2 ** Math.ceil(Math.log2(h));
  addPaintedTexture(
    scene.textures,
    key,
    w,
    room,
    (ctx) => {
      ctx.save();
      ctx.translate(0, room - h);
      paintLandmark(ctx, theme, variant, look !== null);
      ctx.restore();
      look?.dressPicture(ctx, w, room);
      thinFoot(ctx, room, h);
    },
    { mips: true }
  ).add('box', 0, 0, room - h, w, h);
  return key;
}

// Paints one of the landmarks that will be seen from a map of so many rows and is not
// painted yet; true once there is none left (ultraquantum/ending.ts).
export function paintLandmarkAhead(scene: Phaser.Scene, world: number, look: WorldLook | null, rows: number): boolean {
  for (const w of [world - 1, world, world + 1]) {
    const theme = BIOMES[w]?.wallTheme;
    const box = theme && landmarkBox(theme);
    if (!box) continue;
    const missing = landmarksOf(w, theme, gridW(), rows).find(({ variant, beyond }) => (beyond || w >= world) && !scene.textures.exists(`${landmarkKey(w, look)}${variant}`));
    if (!missing) continue;
    landmarkTexture(scene, w, look, theme, box, missing.variant);
    return false;
  }
  return true;
}

// A landmark stands no nearer to the water than this, in tiles.
const SHORE = 6;
// What gives light of its own is seen farther through the air.
const LIT_THROUGH = 0.74;

function addLandmarks(scene: Phaser.Scene, world: number, look: WorldLook | null, row: (rows: number) => Far['row'], which = (_: Landmark) => true, shore: { coast: Coast; entrance: number } | null = null): Far[] {
  const theme = BIOMES[world]?.wallTheme;
  const box = theme && landmarkBox(theme);
  if (!box) return [];
  const air = farAirPipeline(scene);
  // Nothing stands in the sea, or near to it.
  const onLand = ({ lane, rows, size }: Landmark) => !shore || [-0.5, 0, 0.5].every((share) => shore.coast.land(lane + share * box.w * size + (gridW() - 1) / 2, shore.entrance - rows) > SHORE);
  return landmarksOf(world, theme, gridW(), gridH()).filter(which).filter(onLand).map((at) => {
    const key = landmarkTexture(scene, world, look, theme, box, at.variant);
    const image = scene.add.image(0, 0, key, 'box').setOrigin(0.5, 1).setVisible(false);
    if (air) image.setPipeline(air);
    return { row: row(at.rows), lane: at.lane, wide: box.w * at.size, foot: 0, on: null, size: at.size / LANDMARK_PX, image, veiled: at.beyond ? LIT_THROUGH : 1 };
  });
}

// The mist that lies in the far country: soft banks, each one at its own place on the
// map, so the player walks toward it as toward a hill, and it drifts a little by itself.
// It comes out of the air at one end of MIST_ROWS and is gone at the other, where it
// begins again.
const MIST_KEY = 'horizon-mist';
const MIST_FROM = 29;
const MIST_ROWS = 64;
const MIST_THINS = 14;
const MIST_BANKS = [
  { row: 2, lane: 18, wide: 44, high: 2.4, drift: 1.1, alpha: 0.42 },
  { row: 9, lane: -60, wide: 48, high: 3, drift: 0.9, alpha: 0.46 },
  { row: 17, lane: 62, wide: 46, high: 3.4, drift: 0.8, alpha: 0.5 },
  { row: 25, lane: -18, wide: 54, high: 3.4, drift: 0.8, alpha: 0.46 },
  { row: 33, lane: 34, wide: 58, high: 4, drift: 0.7, alpha: 0.5 },
  { row: 41, lane: -74, wide: 58, high: 4.4, drift: 0.7, alpha: 0.5 },
  { row: 49, lane: 84, wide: 62, high: 5, drift: 0.55, alpha: 0.5 },
  { row: 57, lane: -36, wide: 66, high: 5, drift: 0.55, alpha: 0.5 },
];
const wrap = (v: number, span: number) => ((v % span) + span) % span;

// Where the land ends at the sea they lie over the land, and none over the water. `ends` is the
// last row of it from the entrance.
function addMist(scene: Phaser.Scene, ends: number) {
  if (!scene.textures.exists(MIST_KEY)) {
    addPaintedTexture(scene.textures, MIST_KEY, 256, 64, (ctx) => {
      const rand = seededRandom(hashSeed(MIST_KEY));
      ctx.scale(1, 0.25);
      for (let i = 0; i < 46; i++) {
        const t = rand();
        const r = (26 + 40 * rand()) * (1 - 0.6 * Math.abs(2 * t - 1));
        const x = 40 + 176 * t;
        const y = 132 + (rand() - 0.5) * 130 * (1 - Math.abs(2 * t - 1));
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(255,255,255,0.2)');
        g.addColorStop(0.5, 'rgba(255,255,255,0.09)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
      }
    });
  }
  // How far a bank goes to one side before it comes back in on the other.
  const span = 230;
  const air = farAirPipeline(scene);
  const banks = MIST_BANKS.map((b) => ({ ...b, image: scene.add.image(0, 0, MIST_KEY).setOrigin(0.5, 0.6) }));
  if (air) for (const b of banks) b.image.setPipeline(air);
  return (view: HorizonView) => {
    for (const b of banks) {
      const lane = wrap(b.lane + (b.drift * view.now) / 1000 - view.lane + span / 2, span) - span / 2;
      const rows = wrap(b.row - view.walked, MIST_ROWS);
      const depth = MIST_FROM + rows;
      const { x, y, scale } = projectTile(lane, depth);
      const tile = TILE_PX * scale;
      const thin = Math.max(0, Math.min(1, (span / 2 - Math.abs(lane)) / 12, rows / MIST_THINS, (MIST_ROWS - rows) / MIST_THINS, (ends - view.walked - depth) / MIST_THINS));
      b.image.setPosition(x, y + eyeInView() * tile).setDisplaySize(b.wide * tile, b.high * tile * 1.6);
      if (air) mixFarAir(b.image, view.air, 0.99, depth);
      else b.image.setTint(view.air);
      b.image.setAlpha(b.alpha * thin);
    }
  };
}

// What stands in the country past the last row of ground: this world's own landmarks and
// those of the next one, each at its own place on the map and on the height of the land
// there, seen through the camera that sees the ground. Nothing here follows the share of the route: the next
// world grows because the player comes closer to it.
export function addHorizon(scene: Phaser.Scene, world: number, nextSky: Phaser.GameObjects.Image | null, look: WorldLook | null, sea?: Coast, entrance = 0): Horizon {
  const coast = sea?.north ? sea : null;
  // Those of the worlds left behind give their memory back.
  for (const key of scene.textures.getTextureKeys()) {
    if (key.startsWith('landmark-') && ![world - 1, world, world + 1].some((w) => key.slice(0, -1) === landmarkKey(w, look))) scene.textures.remove(key);
  }
  // What stands past the end of a world is the farthest there is, and it is seen from the next one.
  const lands = [
    ...addLandmarks(scene, world - 1, look, (rows) => (view) => rows - gridH() - view.walked, ({ beyond }) => !!beyond),
    ...addLandmarks(scene, world, look, (rows) => (view) => rows - view.walked, ({ beyond }) => !!beyond),
    ...addLandmarks(scene, world + 1, look, (rows) => (view) => view.left + rows),
    ...addLandmarks(scene, world, look, (rows) => (view) => rows - view.walked, ({ beyond }) => !beyond, coast && { coast, entrance }),
  ];
  const banks = addMist(scene, coast ? entrance - coast.to : Infinity);
  const mixed = farAirPipeline(scene) !== null;
  const mist = mixed ? null : (look?.layer(scene) ?? addFastGraphics(scene));
  const mask = tintMask(scene);
  return {
    mist,
    follow(at) {
      const view = { ...at, air: at.air & mask };
      nextSky?.setAlpha(0.92 * ease(0.35, 1, view.ahead)).setVisible(view.ahead > 0.35);
      for (const f of lands) {
        const depth = f.row(view);
        const lane = f.lane - view.lane;
        const { x, y, scale } = projectTile(lane, depth);
        const tile = TILE_PX * scale;
        const half = 0.5 * f.wide * tile;
        const seen = depth > NEAREST && depth < FARTHEST_TILES && x + half > frame.x0 && x - half < frame.x1;
        f.image.setVisible(seen);
        if (!seen) continue;
        const edge = Math.min(1, (depth - NEAREST) / 5, (FARTHEST_TILES - depth) / COMES_OVER);
        const air = airAt(depth) * f.veiled;
        f.image.setPosition(x, y - (footOf(f, lane, depth) - eyeInView()) * tile).setScale(tile * f.size).setAlpha(mixed ? edge : edge * (1 - 0.8 * air));
        if (mixed) mixFarAir(f.image, view.air, air, depth);
      }
      banks(view);
    },
  };
}

// The corners of the frame a little darker than its middle. A small picture
// for each tone, painted once and kept, since a world and its arena share it. It is
// laid down in strips that leave the clear middle out: a layer over the whole frame
// is one of the dearest things for the graphics card of a phone, so the clear middle
// reaches past the top and the bottom of the frame.
const SHADE_FROM = 0.8 * (CANVAS_W / 8);
const SHADE_STRIPS = 6;
export function addFrameShade(scene: Phaser.Scene, tone: number, strength = 1) {
  const key = `frame-shade-${tone.toString(16)}-${strength}`;
  if (!scene.textures.exists(key)) {
    const w = Math.ceil(CANVAS_W / 4);
    const h = Math.ceil(CANVAS_H / 4);
    const [r, g, b] = [(tone >> 17) & 127, (tone >> 9) & 127, (tone >> 1) & 127].map((v) => Math.round(v * 0.35));
    addPaintedTexture(scene.textures, key, w, h, (ctx) => {
      const shade = ctx.createRadialGradient(w / 2, h * 0.52, SHADE_FROM, w / 2, h * 0.52, w * 0.62);
      shade.addColorStop(0, `rgba(${r},${g},${b},0)`);
      shade.addColorStop(0.3, `rgba(${r},${g},${b},${0.08 * strength})`);
      shade.addColorStop(1, `rgba(${r},${g},${b},${0.42 * strength})`);
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, w, h);
    });
  }
  const texture = scene.textures.get(key);
  const [w, h] = [Math.ceil(CANVAS_W / 4), Math.ceil(CANVAS_H / 4)];
  const strips: Phaser.GameObjects.Image[] = [];
  for (let i = 0; i < SHADE_STRIPS; i++) {
    const [y, end] = [Math.round((i * h) / SHADE_STRIPS), Math.round(((i + 1) * h) / SHADE_STRIPS)];
    const off = Math.max(Math.abs(y - h * 0.52), Math.abs(end - h * 0.52));
    const half = Math.floor(Math.sqrt(Math.max(0, SHADE_FROM ** 2 - off ** 2)));
    for (const [x, to] of [[0, Math.floor(w / 2) - half], [Math.floor(w / 2) + half, w]]) {
      const name = `${x},${y}`;
      if (!texture.has(name)) texture.add(name, 0, x, y, to - x, end - y);
      strips.push(scene.add.image(4 * x, 4 * y, key, name).setOrigin(0, 0).setScale(4));
    }
  }
  return scene.add.container(0, 0, strips).setDepth(45);
}
