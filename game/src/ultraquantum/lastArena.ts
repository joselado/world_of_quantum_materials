import Phaser from 'phaser';
import { addPaintedTexture } from '../art/paintedTexture';
import { seededRandom } from '../art/colors';
import { FIELD_H, FIELD_W } from '../scenes/battle/hud';

// Where the last fight takes place: no land and no walls, a floor as still as
// water under a sky of light, and one white light in it with its rings of
// interference, in the blue, violet and white of the edition. It is painted once,
// large enough for a camera that has gone far back.

export const LAST_ARENA = { x: -560, y: -360, w: FIELD_W + 1120, h: FIELD_H + 560 };
const HORIZON = 124;
const LIGHT = { x: 470, y: 26 };
const KEY = 'last-arena';
// Everything in it is soft, so it is painted smaller than it is shown.
const TEXELS = 0.75;

// The ending goes on in the same place, so the won fight leaves the painting for it.
let left = false;
export const leaveLastArena = () => (left = true);

export function addLastArena(scene: Phaser.Scene): Phaser.GameObjects.Image {
  left = false;
  const { x, y, w, h } = LAST_ARENA;
  if (!scene.textures.exists(KEY)) {
    addPaintedTexture(scene.textures, KEY, Math.round(w * TEXELS), Math.round(h * TEXELS), (ctx) => {
      ctx.scale(TEXELS, TEXELS);
      ctx.translate(-x, -y);
      paint(ctx);
    });
  }
  const image = scene.add.image(x, y, KEY).setOrigin(0, 0).setScale(1 / TEXELS);
  image.once('destroy', () => !left && scene.textures.exists(KEY) && scene.textures.remove(KEY));
  return image;
}

function paint(ctx: CanvasRenderingContext2D) {
  const { x, y, w, h } = LAST_ARENA;
  const vertical = (from: number, to: number, stops: [number, string][]) => {
    const g = ctx.createLinearGradient(0, from, 0, to);
    for (const [at, color] of stops) g.addColorStop(at, color);
    return g;
  };
  ctx.fillStyle = vertical(y, HORIZON, [[0, '#1a1554'], [0.35, '#2b2683'], [0.62, '#4a45b4'], [0.85, '#8280dc'], [1, '#c6c2f6']]);
  ctx.fillRect(x, y, w, HORIZON - y);
  ctx.fillStyle = vertical(HORIZON, y + h, [[0, '#b9b2f2'], [0.08, '#8781d8'], [0.35, '#4d47ac'], [1, '#231d66']]);
  ctx.fillRect(x, HORIZON, w, y + h - HORIZON);

  const glow = (cx: number, cy: number, rx: number, ry: number, rgb: string, a: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    for (const [t, k] of [[0, 1], [0.25, 0.62], [0.5, 0.28], [0.75, 0.08], [1, 0]]) g.addColorStop(t, `rgba(${rgb},${a * k})`);
    ctx.fillStyle = g;
    ctx.fillRect(-rx, -rx, 2 * rx, 2 * rx);
    ctx.restore();
  };
  // Veils of light over the horizon, each a row of upright strokes on a curve.
  const rand = seededRandom(88);
  for (let veil = 0; veil < 3; veil++) {
    const base = HORIZON - 60 - 80 * veil;
    const rgb = ['150,190,255', '196,160,255', '225,215,255'][veil];
    const [p, q] = [rand() * 6, rand() * 6];
    for (let i = 0; i < w; i += 7) {
      const u = i / w;
      const top = base - 150 - 90 * Math.sin(5 * u + p) - 40 * Math.sin(13 * u + q);
      const a = 0.055 * (0.55 + 0.45 * Math.sin(17 * u + p) * Math.sin(7 * u + q));
      ctx.fillStyle = vertical(top, base + 50, [[0, `rgba(${rgb},0)`], [0.7, `rgba(${rgb},${a})`], [1, `rgba(${rgb},0)`]]);
      ctx.fillRect(x + i - 14, top, 28, base + 50 - top);
    }
  }
  // The light and its rings, as of one slit: narrower and weaker outward.
  glow(LIGHT.x, LIGHT.y, 760, 520, '214,205,255', 0.55);
  glow(LIGHT.x, LIGHT.y, 210, 210, '255,255,255', 0.85);
  for (let ring = 1; ring < 13; ring++) {
    const r = 120 + 62 * ring;
    const a = 0.2 / (1 + 0.35 * ring);
    for (const [width, k] of [[26, 0.25], [14, 0.4], [5, 0.8]]) {
      ctx.strokeStyle = `rgba(235,230,255,${a * k})`;
      ctx.lineWidth = width;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, HORIZON - y);
      ctx.clip();
      ctx.beginPath();
      ctx.arc(LIGHT.x, LIGHT.y, r, 0, 2 * Math.PI);
      ctx.stroke();
      ctx.restore();
    }
  }
  // The same light in the floor, and its rings lying flat.
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, HORIZON, w, y + h - HORIZON);
  ctx.clip();
  glow(LIGHT.x, HORIZON, 640, 210, '240,236,255', 0.6);
  for (let ring = 1; ring < 12; ring++) {
    const r = 90 * ring + 3 * ring * ring;
    for (const [width, k] of [[10, 0.3], [3, 0.8]]) {
      ctx.strokeStyle = `rgba(230,224,255,${(0.26 / (1 + 0.22 * ring)) * k})`;
      ctx.lineWidth = width * (0.6 + 0.12 * ring);
      ctx.beginPath();
      ctx.ellipse(LIGHT.x, HORIZON, r * 1.5, r * 0.36, 0, 0, 2 * Math.PI);
      ctx.stroke();
    }
  }
  ctx.restore();
  // The line where both meet, brightest under the light.
  const line = ctx.createLinearGradient(x, 0, x + w, 0);
  for (const [t, a] of [[0, 0.1], [0.35, 0.4], [0.55, 0.95], [0.75, 0.4], [1, 0.1]]) line.addColorStop(t, `rgba(255,255,255,${a})`);
  ctx.fillStyle = line;
  ctx.fillRect(x, HORIZON - 1, w, 2);
}
