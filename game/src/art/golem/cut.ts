import type { RimLight } from '../crystals';
import { BODY, FAN_PIECES, FILL, GOLEM_SOLE, SPLINTERS, type Grain, type Piece } from './body';
import type { GolemLook } from './looks';
import { shapeOf, type Pt, type Shape, type Vec3 } from './solids';

// Cuts a golem out of its material: every grain of the body (body.ts) becomes
// one crystal of that material's habit, turned its own way, and is painted as
// the game paints a crystal (art/crystals.ts): flat faces lit from the upper
// left, thin edges between them, one dark outline around it and the world's
// light inside the outline. A canvas is all it needs.

export interface CutGrain {
  shape: Shape;
  color: number;
  grain: Grain;
  // Whether it lies on the sheet below it in the same stack, and whether
  // nothing lies on it.
  stacked: boolean;
  top: boolean;
}
export interface CutPiece {
  name: string;
  grains: CutGrain[];
  // Its box in units, outlines included.
  x: number;
  y: number;
  w: number;
  h: number;
}

// In units: a 2 px stroke at the size a golem has in battle.
const OUTLINE = 0.03;
const EDGE = 0.018;
const SHEET_OUTLINE = 0.02;
// How far the camera looks down on every grain, as on every crystal.
const PITCH = 0.36;

export function rng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The pieces of the body, back to front, and the splinters around it.
export function cutGolem(look: GolemLook): { pieces: CutPiece[]; splinters: CutPiece[] } {
  const rand = rng(look.seed);
  const around = () => rand() - 0.5;
  const cutGrain = (grain: Grain): CutGrain[] => {
    if (rand() < look.missing && grain.w < 0.13) return [];
    const habit = (grain.free && look.free) || look.habit;
    const k = FILL[habit];
    // No two neighbouring grains share their axes, which is what makes the
    // body a polycrystal.
    const turn = {
      lean: (grain.lean ?? 0) + around() * look.disorder,
      spin: around() * look.disorder * 2 + (grain.x < 0 ? Math.PI : 0),
      nod: PITCH + around() * look.disorder * 0.5,
    };
    const color = mixed(look.color, look.accent, rand() < look.accentShare ? look.accentMix * (0.6 + 0.4 * rand()) : 0, around() * look.contrast);
    const cut = (x: number, y: number, half: Vec3, rest = { color, stacked: false, top: true }): CutGrain => ({
      shape: shapeOf(habit, x, y, half, turn, grain.sole ? GOLEM_SOLE : Infinity),
      grain,
      ...rest,
    });
    if (habit !== 'layer') return [cut(grain.x, grain.y, [grain.w * k, grain.h * k, grain.w * k])];
    // A layered material grows as a stack of sheets, each one slipped a
    // little against the one below.
    const sheets = Math.max(2, Math.round((2 * grain.h) / look.sheet));
    const pitch = (2 * grain.h) / sheets;
    return Array.from({ length: sheets }, (_, i) => {
      const up = grain.h - (i + 0.5) * pitch;
      const w = grain.w * (1 + around() * 0.14) * (grain.free ? 1.15 : 1);
      return cut(grain.x + around() * look.slip - up * Math.sin(turn.lean), grain.y + up * Math.cos(turn.lean), [w, pitch * 0.42, w], {
        color: i % 2 ? mixed(color, look.accent, look.alternate, 0) : color,
        stacked: i > 0,
        top: i === sheets - 1,
      });
    });
  };
  // A piece whose grains are all missing is no piece.
  const boxed = (name: string, piece: Piece): CutPiece[] => {
    const grains = piece.flatMap(cutGrain);
    if (!grains.length) return [];
    const xs = grains.flatMap((g) => g.shape.outline.map((p) => p.x));
    const ys = grains.flatMap((g) => g.shape.outline.map((p) => p.y));
    const [x, y] = [Math.min(...xs) - OUTLINE, Math.min(...ys) - OUTLINE];
    return [{ name, grains, x, y, w: Math.max(...xs) + OUTLINE - x, h: Math.max(...ys) + OUTLINE - y }];
  };
  return {
    pieces: Object.entries({ ...(look.fan ? FAN_PIECES : {}), ...BODY }).flatMap(([name, piece]) => boxed(name, piece)),
    splinters: SPLINTERS.flatMap(([x, y], i) => boxed(`splinter${i}`, [{ x, y, w: 0.05, h: 0.055, lean: around() * 1.4, free: true }])),
  };
}

export const channels = (c: number) => [(c >> 16) & 255, (c >> 8) & 255, c & 255];
function mixed(a: number, b: number, t: number, tone: number): number {
  const to = channels(b);
  const [r, g, bl] = channels(a).map((v, i) => Math.max(0, Math.min(255, Math.round((v + (to[i] - v) * t) * (1 + tone)))));
  return (r << 16) | (g << 8) | bl;
}
// art/colors.ts's shade() as a canvas colour.
function tone(color: number, amount: number, alpha = 1): string {
  const [r, g, b] = channels(color).map((v) => Math.max(0, Math.min(255, Math.round(v + 2.55 * amount))));
  return `rgba(${r},${g},${b},${alpha})`;
}
// The steps of shade() between the faces of a crystal, for a face turned any
// way: the numbers that art/crystals.ts gives its octahedron by hand.
const lit = (n: Vec3) => Math.min(40, 1 - 23 * n[0] - 54 * n[1] + 9 * n[2]);

const RIM = { above: [0.6, -0.8], below: [0.6, 0.8] };

// Paints one piece with its box's corner at the context's origin, `texels` to
// the unit.
export function paintPiece(ctx: CanvasRenderingContext2D, piece: CutPiece, look: GolemLook, texels: number) {
  ctx.save();
  ctx.scale(texels, texels);
  ctx.translate(-piece.x, -piece.y);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  piece.grains.forEach((g, i) => {
    // The shadow it lays on the grains behind it, and on nothing else.
    if (i && !g.stacked) {
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      ctx.translate(0.01, 0.025);
      trace(ctx, g.shape.outline);
      ctx.strokeStyle = 'rgba(10,8,24,0.17)';
      soft(ctx, 0.13);
      ctx.restore();
    }
    paintGrain(ctx, g, look);
  });
  ctx.restore();
}

// The light on the boundaries of one piece's grains, on nothing, to be added
// over the piece: each grain throws it on the ones behind it and hides what
// falls behind itself.
export function paintEdgeLight(ctx: CanvasRenderingContext2D, piece: CutPiece, color: number, texels: number) {
  ctx.save();
  ctx.scale(texels, texels);
  ctx.translate(-piece.x, -piece.y);
  ctx.lineJoin = 'round';
  piece.grains.forEach((g) => {
    ctx.globalCompositeOperation = 'source-over';
    trace(ctx, g.shape.outline);
    ctx.strokeStyle = tone(color, 0, 0.12);
    soft(ctx, 0.17);
    ctx.strokeStyle = tone(color, 0, 0.9);
    ctx.lineWidth = 0.045;
    ctx.stroke();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    ctx.fill();
  });
  // Only what falls on the body itself.
  ctx.globalCompositeOperation = 'destination-in';
  ctx.beginPath();
  for (const { shape } of piece.grains) {
    shape.outline.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
  }
  ctx.fill();
  ctx.restore();
}

// The same for a body that a network runs through: every edge of every crystal
// is a link of it and every corner a node. `strength` dims it over a body that
// has a colour of its own to show.
export function paintNetworkLight(ctx: CanvasRenderingContext2D, piece: CutPiece, color: number, texels: number, strength: number) {
  ctx.save();
  ctx.scale(texels, texels);
  ctx.translate(-piece.x, -piece.y);
  ctx.lineJoin = 'round';
  for (const { shape, grain } of piece.grains) {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'destination-out';
    trace(ctx, shape.outline);
    ctx.fillStyle = '#000';
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = strength;
    for (const { points } of shape.faces) {
      trace(ctx, points);
      ctx.strokeStyle = tone(color, 0, 0.045);
      soft(ctx, 0.07);
      ctx.strokeStyle = tone(color, 10, 0.8);
      ctx.lineWidth = 0.016;
      ctx.stroke();
    }
    if (grain.w < 0.12) continue;
    ctx.fillStyle = tone(color, 45);
    for (const { x, y } of shape.faces.flatMap((f) => f.points)) {
      ctx.beginPath();
      ctx.arc(x, y, 0.02, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// The path stroked wider and wider, which falls off around it like a blur and
// costs a small part of one.
function soft(ctx: CanvasRenderingContext2D, width: number) {
  for (let k = 1; k <= 5; k++) {
    ctx.lineWidth = (width * k) / 5;
    ctx.stroke();
  }
}

export function trace(ctx: CanvasRenderingContext2D, points: Pt[]) {
  ctx.beginPath();
  for (const p of points) ctx.lineTo(p.x, p.y);
  ctx.closePath();
}

function paintGrain(ctx: CanvasRenderingContext2D, { shape, color, grain, stacked, top }: CutGrain, look: GolemLook) {
  ctx.strokeStyle = tone(color, -44);
  ctx.lineWidth = EDGE;
  for (const { points, n } of shape.faces) {
    ctx.fillStyle = tone(color, lit(n));
    trace(ctx, points);
    ctx.fill();
    ctx.stroke();
  }
  ctx.save();
  trace(ctx, shape.outline);
  ctx.clip();
  rim(ctx, shape.outline, look.rim);
  if (grain.gloss && top) {
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    const mid = shape.outline.reduce((s, p) => s + p.x / shape.outline.length, 0);
    const head = Math.min(...shape.outline.map((p) => p.y));
    const deep = Math.max(...shape.outline.map((p) => p.y)) - head;
    ctx.ellipse(mid - grain.w * 0.26, head + deep * 0.3, grain.w * 0.22, grain.w * 0.1, -0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = tone(color, -58);
  ctx.lineWidth = stacked || !top ? SHEET_OUTLINE : OUTLINE;
  trace(ctx, shape.outline);
  ctx.stroke();
}

// art/crystals.ts's drawRim: the edges that face the world's light, just
// inside the outline.
function rim(ctx: CanvasRenderingContext2D, outline: Pt[], { color, from }: RimLight) {
  const [r, g, b] = channels(color);
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length];
    const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const facing = ((q.y - p.y) * RIM[from][0] - (q.x - p.x) * RIM[from][1]) / len;
    if (facing <= 0.05) return;
    for (const [width, alpha] of [[0.13, 0.2], [0.07, 0.6]]) {
      ctx.strokeStyle = `rgba(${r},${g},${b},${alpha * facing})`;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
    }
  });
}
