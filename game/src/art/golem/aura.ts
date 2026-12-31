import { FAN_LINKS, GOLEM_SOLE, LINKS } from './body';
import { blend } from '../colors';
import { trace, type CutPiece } from './cut';
import type { Pt } from './solids';

// What holds a golem together. Its grains have lost the order that tied them
// to one another, and what broke that order is still there: a dark field
// around the body, with strands of violet light running from piece to piece
// through the gaps. It is the same field whatever the material, and it is the
// Decoherence's, not the golem's.

export const AURA_DARK = 0x150824;
export const AURA_LIGHT = 0xa35cff;

// The box all of it is painted in, in units from the golem's centre.
export const AURA_BOX = { x: -1.6, y: -1.6, w: 3.2, h: 2.75 };

// A golem of the Ultraquantum edition is held by light instead. Its grains keep step with one
// another, and the light of that coherence runs between them where the others have the dark.
// It is the light of the flame that stands around such a golem (ultraquantum/whirl.ts), in its
// colour and with its white core.

const rgba = (c: number, a: number) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;

function framed(ctx: CanvasRenderingContext2D, texels: number, paint: () => void) {
  ctx.save();
  ctx.scale(texels, texels);
  ctx.translate(-AURA_BOX.x, -AURA_BOX.y);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  paint();
  ctx.restore();
}

// The blurred shadow of what `draw` paints, without the thing itself, which
// falls far outside the canvas. Painted on a canvas of its own first, so that
// it is blurred once and not once for every grain.
function blurred(ctx: CanvasRenderingContext2D, texels: number, color: string, blur: number, draw: (on: CanvasRenderingContext2D) => void) {
  const sheet = document.createElement('canvas');
  sheet.width = Math.ceil(AURA_BOX.w * texels);
  sheet.height = Math.ceil(AURA_BOX.h * texels);
  const on = sheet.getContext('2d', { willReadFrequently: true })!;
  framed(on, texels, () => draw(on));
  const away = sheet.width * 3;
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = blur * texels;
  ctx.shadowOffsetX = away;
  ctx.drawImage(sheet, -away, 0);
  ctx.restore();
}

// The body with a margin around it and tongues going up from its upper edges.
function mass(ctx: CanvasRenderingContext2D, pieces: CutPiece[], grow: number, reach: number) {
  ctx.fillStyle = ctx.strokeStyle = '#000';
  ctx.lineWidth = grow * 2;
  for (const { grains } of pieces) {
    for (const { shape } of grains) {
      trace(ctx, shape.outline);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.lineWidth = 0.16 + grow;
  for (const [x0, y0, x1, y1] of LINKS) line(ctx, [{ x: x0, y: y0 }, { x: x1, y: y1 }]);
  if (!reach) return;
  for (const [x, y, h, wide, bend] of TONGUES) {
    const w = wide + grow * 0.5;
    ctx.beginPath();
    ctx.moveTo(x - w, y);
    ctx.quadraticCurveTo(x - w * 0.5, y - h * 0.5, x + bend, y - h * reach);
    ctx.quadraticCurveTo(x + w * 0.9, y - h * 0.4, x + w, y);
    ctx.fill();
  }
}
// Where each stands, how high it goes, half its width and how far its tip
// leans out. The outer ones are thin and lean the most, so that the field ends
// in flames at the sides too and not in a wall.
const TONGUES: [number, number, number, number, number][] = [
  [-0.98, -0.62, 0.62, 0.07, -0.2],
  [-0.76, -0.85, 0.66, 0.1, -0.08],
  [-0.36, -0.85, 0.66, 0.13, -0.05],
  [-0.04, -1.1, 0.42, 0.13, 0.04],
  [0.34, -0.85, 0.7, 0.13, 0.05],
  [0.74, -0.85, 0.6, 0.1, 0.1],
  [1.0, -0.6, 0.7, 0.07, 0.17],
  [-0.98, 0.12, 0.42, 0.06, -0.24],
  [1.0, 0.18, 0.5, 0.06, 0.2],
  [-0.96, 0.52, 0.34, 0.05, -0.2],
  [0.98, 0.54, 0.28, 0.05, 0.22],
];

function line(ctx: CanvasRenderingContext2D, points: Pt[]) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length - 1; i++) {
    const [p, q] = [points[i], points[i + 1]];
    ctx.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

// The dark of the field, which goes behind the body: thickest in the gaps,
// with a violet edge that shows it against a dark land as well. One layer over
// the other, since each is a step of its own for a golem painted ahead (atlas.ts).
export const AURA_DARK_LAYERS: ((ctx: CanvasRenderingContext2D, pieces: CutPiece[], texels: number) => void)[] = [
  (ctx, pieces, texels) => blurred(ctx, texels, rgba(AURA_LIGHT, 0.62), 0.17, (on) => mass(on, pieces, 0.09, 1)),
  (ctx, pieces, texels) => blurred(ctx, texels, rgba(AURA_DARK, 0.9), 0.08, (on) => mass(on, pieces, 0.07, 0.88)),
  (ctx, pieces, texels) => blurred(ctx, texels, rgba(AURA_DARK, 0.9), 0.05, (on) => mass(on, pieces, 0.02, 0)),
  // Gone at the ground, where the shadow alone has to be the darkest thing.
  (ctx, _pieces, texels) => framed(ctx, texels, () => {
    const fade = ctx.createLinearGradient(0, GOLEM_SOLE - 0.22, 0, GOLEM_SOLE + 0.02);
    fade.addColorStop(0, 'rgba(0,0,0,0)');
    fade.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = fade;
    ctx.fillRect(AURA_BOX.x, GOLEM_SOLE - 0.22, AURA_BOX.w, AURA_BOX.h);
  }),
];

// The same field as light, for a golem that is held by it: its colour with the same tongues,
// and brighter in the gaps.
export const auraLightLayers = (light: number): typeof AURA_DARK_LAYERS => [
  (ctx, pieces, texels) => blurred(ctx, texels, rgba(light, 0.55), 0.14, (on) => mass(on, pieces, 0.05, 1.05)),
  (ctx, pieces, texels) => blurred(ctx, texels, rgba(light, 0.8), 0.05, (on) => mass(on, pieces, 0.012, 0.6)),
  AURA_DARK_LAYERS[3],
];

// Ribbons of that light which wind up through the body, behind its grains and wound as the ones
// of the flame are, so they are seen wherever two grains leave room between them. `turn` is
// how far they have turned.
const THREADS = 3;
const THREAD_TALL = 1.95;
export function paintLightThreads(ctx: CanvasRenderingContext2D, texels: number, turn: number, light: number) {
  framed(ctx, texels, () => {
    const foot = GOLEM_SOLE - 0.16;
    for (let k = 0; k < THREADS; k++) {
      const points = Array.from({ length: 49 }, (_, i): Pt => {
        const s = i / 48;
        const angle = 2 * Math.PI * (1.25 * s - (turn + k) / THREADS);
        // As wide as the legs, wider at the shoulders and closing in the head.
        const r = (0.66 + 0.3 * Math.sin(Math.PI * Math.min(1, 1.1 * s))) * Math.sqrt(1 - s);
        return { x: r * Math.cos(angle), y: foot - THREAD_TALL * s + 0.2 * r * Math.sin(angle) };
      });
      for (const [width, color, alpha] of [[0.2, light, 0.2], [0.11, light, 0.45], [0.036, 0xffffff, 0.95]] as const) {
        const shade = ctx.createLinearGradient(0, foot, 0, foot - THREAD_TALL);
        for (const [s, seen] of [[0, 0], [0.12, 1], [0.8, 1], [1, 0]]) shade.addColorStop(s, rgba(color, alpha * seen));
        ctx.strokeStyle = shade;
        ctx.lineWidth = width;
        line(ctx, points);
      }
    }
  });
}

// The strands of light across one of its gaps (LINKS), in one of a few drawings
// that take turns.
export function paintAuraStrand(ctx: CanvasRenderingContext2D, texels: number, rand: () => number, link: number, light = AURA_LIGHT) {
  framed(ctx, texels, () => {
    const [x0, y0, x1, y1] = LINKS[link];
    const len = Math.hypot(x1 - x0, y1 - y0);
    const [nx, ny] = [-(y1 - y0) / len, (x1 - x0) / len];
    for (let k = 0; k < 4; k++) {
      const spread = (k - 1.5) * 0.085;
      const points = Array.from({ length: 7 }, (_, i): Pt => {
        const t = i / 6;
        // Apart in the middle, where the gap is, and together at the ends.
        const off = Math.sin(t * Math.PI) * spread + (rand() - 0.5) * 0.06;
        return { x: x0 + (x1 - x0) * t + nx * off, y: y0 + (y1 - y0) * t + ny * off };
      });
      for (const [width, color, alpha] of [[0.1, light, 0.2], [0.044, light, 0.6], [light === AURA_LIGHT ? 0.016 : 0.024, light === AURA_LIGHT ? 0xf2e4ff : 0xffffff, 1]] as const) {
        ctx.strokeStyle = rgba(color, alpha);
        ctx.lineWidth = width;
        line(ctx, points);
      }
    }
  });
}

// The same gaps where a network runs through the body: straight links by way
// of a few nodes, the figure the sky and the ground of World 10 are made of
// (art/stars.ts, scenes/overworld/terrain/materials/consuming.ts).
export function paintAuraNetwork(ctx: CanvasRenderingContext2D, texels: number, rand: () => number, color: number, fan: boolean) {
  const white = blend(color, 0xffffff, 0.6);
  framed(ctx, texels, () => {
    const nodes: Pt[] = [];
    const link = (a: Pt, b: Pt) => {
      for (const [width, c, alpha] of [[0.07, color, 0.12], [0.028, color, 0.4], [0.011, white, 0.8]] as const) {
        ctx.strokeStyle = rgba(c, alpha);
        ctx.lineWidth = width;
        line(ctx, [a, b]);
      }
    };
    for (const [x0, y0, x1, y1] of [...LINKS, ...(fan ? FAN_LINKS : [])]) {
      const [a, b] = [{ x: x0, y: y0 }, { x: x1, y: y1 }];
      const len = Math.hypot(x1 - x0, y1 - y0);
      const [nx, ny] = [-(y1 - y0) / len, (x1 - x0) / len];
      const mid = [-1, 1].map((s): Pt => {
        const t = 0.5 + (rand() - 0.5) * 0.24;
        const off = s * (0.05 + 0.07 * rand());
        return { x: x0 + (x1 - x0) * t + nx * off, y: y0 + (y1 - y0) * t + ny * off };
      });
      for (const m of mid) {
        link(a, m);
        link(m, b);
      }
      link(mid[0], mid[1]);
      nodes.push(...mid);
    }
    for (const [r, c, alpha] of [[0.055, color, 0.22], [0.024, white, 0.9]] as const) {
      ctx.fillStyle = rgba(c, alpha);
      for (const { x, y } of nodes) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  });
}
