import Phaser from 'phaser';
import { displayScale } from '../art/displayScale';
import { addPaintedTexture } from '../art/paintedTexture';
import { MENU_BORDER, MENU_GLINT } from './theme';

// The frame around every panel, and the light on every chosen button.
//
// A frame is a wave on a closed loop: the edge of the rectangle is the loop,
// and a whole number of half waves fits around it, so the pattern closes on
// itself. What is drawn is where the wave is large, as light in the edge, and
// its tail, which falls off exponentially outside. The pattern swings between
// two phases a quarter wave apart, and that swing is exactly a fade between
// two painted pictures, which is what makes it cheap: nothing here is
// redrawn after it is painted once.
//
// A light is painted into canvas textures when it is first shown and drawn as
// plain quads. A large frame is cut into strips along its edge plus one
// stretched quad for the fill, so the texture holds the edge and not the empty
// middle of the panel. Textures are shared by everything of the same size and
// colour, and kept for a while after the last user is gone, since most panels
// rebuild themselves in place on every row picked.
//
// Under the Canvas renderer the light stands still in its first phase: there
// every quad is filled on the CPU, and a frame that costs nothing to hold is
// worth more than one that moves.

export interface WaveStyle {
  color: number;
  radius: number;
  // Top and bottom of the fill, or none for a light laid over something that
  // draws its own plate (ui/plates.ts).
  fill?: [string, string];
  // Panels carry a wider light and a longer wave than buttons do.
  big?: boolean;
  // The colour the polished rim takes where light lies on it, white where not
  // said.
  glint?: number;
  // Painted without its wave: a plain rim with its tail.
  calm?: boolean;
}

// The depth inside the frame of the strips that carry the fill, which has to
// hold the rounded corner, and of the ones at its sides.
const STRIP_IN = 20;
const SIDE_IN = 9;
// The largest frame kept in one piece, whichever way it is longer.
const WHOLE_UP_TO = 64;
const WAVELENGTH_BIG = 88;
const WAVELENGTH_SMALL = 44;
// One full swing from the first phase to the second and back.
const SWING_MS = 3600;
const KEEP_UNUSED = 16;

const css = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
export function mixCss(c: number, to: number, f: number): string {
  const ch = (s: number) => Math.round(((c >> s) & 255) + (((to >> s) & 255) - ((c >> s) & 255)) * f);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

function roundedPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const q = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + q, y);
  ctx.arcTo(x + w, y, x + w, y + h, q);
  ctx.arcTo(x + w, y + h, x, y + h, q);
  ctx.arcTo(x, y + h, x, y, q);
  ctx.arcTo(x, y, x + w, y, q);
  ctx.closePath();
}

// The point at arc length `s` along the frame's edge, from the top left.
function edgePoint(s: number, w: number, h: number, r: number): [number, number] {
  const a = w - 2 * r;
  const b = h - 2 * r;
  const c = (Math.PI * r) / 2;
  const arc = (cx: number, cy: number, from: number, u: number): [number, number] => [
    cx + r * Math.cos(from + u / r),
    cy + r * Math.sin(from + u / r),
  ];
  if (s < a) return [r + s, 0];
  s -= a;
  if (s < c) return arc(w - r, r, -Math.PI / 2, s);
  s -= c;
  if (s < b) return [w, r + s];
  s -= b;
  if (s < c) return arc(w - r, h - r, 0, s);
  s -= c;
  if (s < a) return [w - r - s, h];
  s -= a;
  if (s < c) return arc(r, h - r, Math.PI / 2, s);
  s -= c;
  if (s < b) return [0, h - r - s];
  s -= b;
  return arc(r, r, Math.PI, s);
}

// Everything that stands still: shadow, tail, fill, rim. In frame pixels, the
// frame's own top-left corner at 0,0.
function paintBase(ctx: CanvasRenderingContext2D, w: number, h: number, style: WaveStyle) {
  const { radius: r, color } = style;
  if (style.fill) {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    roundedPath(ctx, 1, 5, w, h, r + 2);
    ctx.fill();
  }
  const reach = style.big ? 7 : 5;
  ctx.lineWidth = 1.7;
  ctx.strokeStyle = css(color);
  for (let k = reach; k >= 1; k--) {
    ctx.globalAlpha = 0.42 * Math.exp(-k / 2.1);
    roundedPath(ctx, -k * 1.5, -k * 1.5, w + 3 * k, h + 3 * k, r + 1.5 * k);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (style.fill) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, style.fill[0]);
    g.addColorStop(1, style.fill[1]);
    ctx.fillStyle = g;
    roundedPath(ctx, 0, 0, w, h, r);
    ctx.fill();
  }
  // The rim is polished: light lies across it in bands, and between them it is
  // never darker than the frame's own colour.
  const sheen = ctx.createLinearGradient(0, 0, w, h);
  SHEEN.forEach(([at, lit]) => sheen.addColorStop(at, mixCss(color, style.glint ?? 0xffffff, lit + (style.calm ? 0.2 : 0))));
  const rim = style.big ? 2 : 1.5;
  ctx.globalAlpha = 0.95;
  ctx.lineWidth = rim;
  ctx.strokeStyle = sheen;
  roundedPath(ctx, rim / 2, rim / 2, w - rim, h - rim, r);
  ctx.stroke();
  ctx.globalAlpha = 1;
}

// Where the light lies on the rim, corner to corner, and how much of the glint
// is there.
const SHEEN: [number, number][] = [[0, 0.7], [0.16, 0], [0.46, 0], [0.62, 0.8], [0.78, 0], [1, 0.5]];

// How wide and how strong the strokes are that make the light, soft to sharp.
const passesOf = (style: WaveStyle) => (style.big ? [[13, 0.07], [8, 0.14], [4.4, 0.3], [2.2, 1]] : [[8, 0.09], [4.6, 0.24], [1.8, 1]]);

// How far a layer is painted outside the frame's edge, and how deep the strips
// go that hold it inside. Every quad covers what its layer paints and no more:
// a transparent pixel costs a slow machine as much to fill as a bright one.
function extent(layer: 0 | 1 | 2, w: number, h: number, style: WaveStyle): { out: number; top: number; side: number } {
  if (layer === 0) return { out: style.big ? 12 : 9, top: STRIP_IN, side: SIDE_IN };
  const half = passesOf(style)[0][0] / 2;
  const r = Math.min(style.radius, w / 2, h / 2);
  // The light is deepest in the middle of the corner.
  const deep = Math.ceil(r - r * Math.SQRT1_2 + half * Math.SQRT1_2) + 1;
  return { out: Math.ceil(half) + 1, top: deep, side: deep };
}

// The region of a layer that one texture cell shows, in frame pixels.
interface Region {
  x: number;
  y: number;
  cw: number;
  ch: number;
}

// The strokes that the light of one phase is made of, four numbers for the ends of each
// and one for how bright it is: the density of the wave, squared once more so that the
// bright places are short and the nodes between them stay dark.
function strokesOf(w: number, h: number, style: WaveStyle, phase: 0 | 1): Float64Array {
  const r = Math.min(style.radius, w / 2, h / 2);
  const length = 2 * (w + h - 4 * r) + 2 * Math.PI * r;
  const wave = style.big ? WAVELENGTH_BIG : WAVELENGTH_SMALL;
  const n = 2 * Math.max(2, Math.round(length / wave / 2));
  const spot = length / n;
  const steps = Math.max(12, Math.round(spot / 3));
  const at = (s: number) => edgePoint(((s % length) + length) % length, w, h, r);
  const strokes: number[] = [];
  for (let k = 0; k < n; k++) {
    const centre = (k + phase / 2) * spot;
    for (let i = 0; i < steps; i++) {
      const u = -0.5 + i / steps;
      const d = Math.cos(Math.PI * (u + 0.5 / steps)) ** 4;
      if (d >= 0.03) strokes.push(...at(centre + u * spot), ...at(centre + (u + 1.08 / steps) * spot), d);
    }
  }
  return new Float64Array(strokes);
}

// Only the strokes that reach the cell are drawn, since each of a panel's four strips
// holds about a quarter of them.
function paintPhase(ctx: CanvasRenderingContext2D, strokes: Float64Array, style: WaveStyle, cell: Region) {
  ctx.lineCap = 'butt';
  for (const [width, strength] of passesOf(style)) {
    ctx.lineWidth = width;
    // The stroke's own half width, and the pixel painted around the cell.
    const reach = width / 2 + 2;
    const left = cell.x - reach;
    const right = cell.x + cell.cw + reach;
    const top = cell.y - reach;
    const bottom = cell.y + cell.ch + reach;
    ctx.strokeStyle = width < 3 ? mixCss(style.color, 0xffffff, 0.62) : css(style.color);
    for (let i = 0; i < strokes.length; i += 5) {
      const [x0, y0, x1, y1] = [strokes[i], strokes[i + 1], strokes[i + 2], strokes[i + 3]];
      if (Math.max(x0, x1) < left || Math.min(x0, x1) > right || Math.max(y0, y1) < top || Math.min(y0, y1) > bottom) continue;
      ctx.globalAlpha = strength * strokes[i + 4];
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
}

// One quad of a light: which layer it belongs to, and where it goes in frame
// pixels.
interface Piece {
  layer: 0 | 1 | 2;
  key: string;
  frame: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Painted {
  key: string;
  textures: string[];
  pieces: Piece[];
  users: number;
}

const painted = new Map<string, Painted>();
let serial = 0;

// Counts the graphics contexts the game has had. What was painted under a lost
// one is not trusted to have kept its pixels, so every light on screen asks
// for itself again (shape) and the old textures go as they are let go of.
let context = 0;
let watching = false;
function watchContext(renderer: Phaser.Renderer.Canvas.CanvasRenderer | Phaser.Renderer.WebGL.WebGLRenderer) {
  if (watching) return;
  watching = true;
  renderer.on(Phaser.Renderer.Events.RESTORE_WEBGL, () => (context += 1));
}

function acquire(textures: Phaser.Textures.TextureManager, w: number, h: number, style: WaveStyle): Painted {
  const res = Math.max(1, Math.ceil(displayScale() - 1e-6));
  const key = [w, h, style.color, style.radius, style.fill?.join() ?? '', style.glint ?? '', style.big ? 1 : 0, style.calm ? 1 : 0, res, context].join('|');
  watchContext(textures.game.renderer);
  let entry = painted.get(key);
  if (!entry) entry = paint(textures, key, w, h, style, res);
  // Last used, last in the map: the order it is trimmed in.
  painted.delete(key);
  painted.set(key, entry);
  entry.users += 1;
  return entry;
}

function release(textures: Phaser.Textures.TextureManager, entry: Painted) {
  entry.users -= 1;
  let unused = 0;
  for (const e of painted.values()) if (e.users <= 0) unused += 1;
  for (const e of [...painted.values()]) {
    if (unused <= KEEP_UNUSED) return;
    if (e.users > 0) continue;
    painted.delete(e.key);
    e.textures.forEach((t) => textures.remove(t));
    unused -= 1;
  }
}

function paint(textures: Phaser.Textures.TextureManager, key: string, w: number, h: number, style: WaveStyle, res: number): Painted {
  const layers: (0 | 1 | 2)[] = style.calm ? [0] : [0, 1, 2];
  const entry: Painted = { key, textures: [], pieces: [], users: 0 };
  const strokes = layers.map((layer) => (layer === 0 ? null : strokesOf(w, h, style, (layer - 1) as 0 | 1)));
  const draw = (ctx: CanvasRenderingContext2D, layer: 0 | 1 | 2, cell: Region) => {
    const of = strokes[layer];
    if (of) paintPhase(ctx, of, style, cell);
    else paintBase(ctx, w, h, style);
  };

  // Cells of one texture: each shows the region (x, y, cw, ch) of one layer,
  // with a pixel of its surroundings painted around it so that a quad's edge
  // blends with what lies there and not with the next cell.
  const sheet = (cells: ({ layer: 0 | 1 | 2; name: string } & Region)[], across: boolean) => {
    const id = `wave-${serial++}`;
    const cellW = (c: { cw: number }) => c.cw + 2;
    const cellH = (c: { ch: number }) => c.ch + 2;
    const width = across ? cells.reduce((s, c) => s + cellW(c), 0) : Math.max(...cells.map(cellW));
    const height = across ? Math.max(...cells.map(cellH)) : cells.reduce((s, c) => s + cellH(c), 0);
    const at: [number, number][] = [];
    let px = 0;
    let py = 0;
    for (const c of cells) {
      at.push([px, py]);
      if (across) px += cellW(c);
      else py += cellH(c);
    }
    const paintCell = (ctx: CanvasRenderingContext2D, c: (typeof cells)[number], i: number) => {
      ctx.save();
      ctx.scale(res, res);
      ctx.beginPath();
      ctx.rect(at[i][0], at[i][1], c.cw + 2, c.ch + 2);
      ctx.clip();
      ctx.translate(at[i][0] + 1 - c.x, at[i][1] + 1 - c.y);
      draw(ctx, c.layer, c);
      ctx.restore();
    };
    const paintCells = (ctx: CanvasRenderingContext2D) => cells.forEach((c, i) => paintCell(ctx, c, i));
    const tex = addPaintedTexture(textures, id, Math.ceil(width * res), Math.ceil(height * res), paintCells, { onGpu: true });
    cells.forEach((c, i) => {
      tex.add(c.name, 0, (at[i][0] + 1) * res, (at[i][1] + 1) * res, c.cw * res, c.ch * res);
      entry.pieces.push({ layer: c.layer, key: id, frame: c.name, x: c.x, y: c.y, w: c.cw, h: c.ch });
    });
    entry.textures.push(id);
    return { id, tex };
  };

  const reach = layers.map((layer) => extent(layer, w, h, style));
  // Too small to be cut, or small enough that its empty middle costs less to
  // fill than its strips cost to place (a guardian's ring in the Lab).
  if (h <= 2 * STRIP_IN + 8 || w <= 2 * SIDE_IN + 8 || Math.max(w, h) <= WHOLE_UP_TO) {
    sheet(
      layers.map((layer, i) => {
        const { out } = reach[i];
        return { layer, name: `l${layer}`, x: -out, y: -out, cw: w + 2 * out, ch: h + 2 * out };
      }),
      false
    );
  } else {
    sheet(
      layers.flatMap((layer, i) => {
        const { out, top } = reach[i];
        return [
          { layer, name: `t${layer}`, x: -out, y: -out, cw: w + 2 * out, ch: out + top },
          { layer, name: `b${layer}`, x: -out, y: h - top, cw: w + 2 * out, ch: out + top },
        ];
      }),
      false
    );
    const { id, tex } = sheet(
      layers.flatMap((layer, i) => {
        const { out, top, side } = reach[i];
        return [
          { layer, name: `l${layer}`, x: -out, y: top, cw: out + side, ch: h - 2 * top },
          { layer, name: `r${layer}`, x: w - side, y: top, cw: out + side, ch: h - 2 * top },
        ];
      }),
      true
    );
    if (style.fill) {
      // The fill only changes from top to bottom, so the innermost sliver of
      // the left strip, stretched, is the middle of the panel.
      tex.add('m0', 0, (1 + reach[0].out + SIDE_IN - 3) * res, res, 2 * res, (h - 2 * STRIP_IN) * res);
      entry.pieces.push({ layer: 0, key: id, frame: 'm0', x: SIDE_IN, y: STRIP_IN, w: w - 2 * SIDE_IN, h: h - 2 * STRIP_IN });
    }
  }
  return entry;
}

type Renderable = { renderWebGL: RenderStep; renderCanvas: RenderStep };
type RenderStep = (renderer: unknown, src: unknown, camera: unknown, parentMatrix?: unknown) => void;

// What a light is drawn over: any object whose place, scale and fade it takes.
export interface LightHost {
  scene: Phaser.Scene;
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  alpha: number;
  // What a Text in a faded container is drawn with: Phaser hands it the
  // container's alpha by the corner.
  alphaTopLeft?: number;
  scrollFactorX: number;
  scrollFactorY: number;
  displayOriginX: number;
  displayOriginY: number;
}

// One light, drawn by its host as part of the host's own render step, so it
// keeps the host's place in the display list and in any container.
export class WaveLight {
  private entry?: Painted;
  private images: Phaser.GameObjects.Image[] = [];
  private textures?: Phaser.Textures.TextureManager;
  private asked = '';

  constructor(private readonly host: LightHost) {}

  // Cheap when nothing changed: the light is only repainted for a new size,
  // colour or display scale.
  shape(w: number, h: number, style: WaveStyle) {
    w = Math.max(4, Math.round(w));
    h = Math.max(4, Math.round(h));
    const asked = `${w},${h},${style.color},${style.radius},${style.calm ? 1 : 0},${Math.ceil(displayScale() - 1e-6)},${context}`;
    if (asked === this.asked) return;
    const old = this.entry;
    this.asked = asked;
    this.textures = this.host.scene.sys.textures;
    this.entry = acquire(this.textures, w, h, style);
    if (old) release(this.textures, old);
    this.images.forEach((image) => image.destroy());
    this.images = this.entry.pieces.map((p) => {
      const image = new Phaser.GameObjects.Image(this.host.scene, 0, 0, p.key, p.frame);
      return image.setOrigin(0, 0);
    });
  }

  draw(mode: 'renderWebGL' | 'renderCanvas', renderer: unknown, camera: unknown, parentMatrix: unknown) {
    if (!this.entry) return;
    const { host } = this;
    const swing = mode === 'renderCanvas' ? 1 : 0.5 + 0.5 * Math.cos((2 * Math.PI * host.scene.time.now) / SWING_MS);
    const strength = [1, swing, 1 - swing];
    const left = Math.round(host.x - host.displayOriginX * host.scaleX);
    const top = Math.round(host.y - host.displayOriginY * host.scaleY);
    this.entry.pieces.forEach((p, i) => {
      if (strength[p.layer] < 0.01) return;
      const image = this.images[i];
      image.x = left + p.x * host.scaleX;
      image.y = top + p.y * host.scaleY;
      image.scaleX = (p.w * host.scaleX) / image.frame.width;
      image.scaleY = (p.h * host.scaleY) / image.frame.height;
      image.alpha = (host.alphaTopLeft ?? host.alpha) * strength[p.layer];
      image.scrollFactorX = host.scrollFactorX;
      image.scrollFactorY = host.scrollFactorY;
      (image as unknown as Renderable)[mode](renderer, image, camera, parentMatrix);
    });
  }

  destroy() {
    this.images.forEach((image) => image.destroy());
    this.images = [];
    if (this.entry && this.textures) release(this.textures, this.entry);
    this.entry = undefined;
    this.asked = '';
  }
}

// A panel's background: a Rectangle in everything that places, sizes or
// measures it, drawn as a wave frame. The stroke colour is the light's.
const PANEL_FILL: [string, string] = ['#151c42', '#0a0e24'];
export const PANEL_RADIUS = 16;
// The least air between a panel's frame and a title that opens it.
export const PANEL_TITLE_PAD = 10;

export class PanelFrame extends Phaser.GameObjects.Rectangle {
  private readonly light: WaveLight;
  private style: WaveStyle;

  constructor(scene: Phaser.Scene, x: number, y: number, width: number, height: number, color: number, style: Partial<WaveStyle> = {}) {
    super(scene, x, y, width, height, 0x0f1433, 1);
    this.light = new WaveLight(this);
    const small = height < 64;
    this.style = { color, radius: small ? 10 : PANEL_RADIUS, fill: PANEL_FILL, big: !small, glint: color === MENU_BORDER ? MENU_GLINT : undefined, ...style };
  }

  setLight(color: number): this {
    this.style = { ...this.style, color };
    return this;
  }

  drawFrame(mode: 'renderWebGL' | 'renderCanvas', renderer: unknown, camera: Phaser.Cameras.Scene2D.Camera, parentMatrix: unknown) {
    camera.addToRenderList(this);
    this.light.shape(this.width, this.height, this.style);
    this.light.draw(mode, renderer, camera, parentMatrix);
  }

  preDestroy() {
    this.light.destroy();
    (Phaser.GameObjects.Rectangle.prototype as unknown as { preDestroy?: () => void }).preDestroy?.call(this);
  }
}
for (const mode of ['renderWebGL', 'renderCanvas'] as const) {
  (PanelFrame.prototype as unknown as Record<string, RenderStep>)[mode] = (renderer, src, camera, parentMatrix) =>
    (src as PanelFrame).drawFrame(mode, renderer, camera as Phaser.Cameras.Scene2D.Camera, parentMatrix);
}

// The background of a panel, centred on (x, y) as a Rectangle is, in the
// colour of whoever is speaking. On the scene's display list; a panel moves it
// to the bottom of its own container.
export function addPanelFrame(
  scene: Phaser.Scene,
  x: number,
  y: number,
  width: number,
  height: number,
  color: number,
  style?: Partial<WaveStyle>
): PanelFrame {
  return scene.add.existing(new PanelFrame(scene, x, y, width, height, color, style));
}
