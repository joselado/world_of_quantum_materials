import { blend } from '../art/colors';

// The light on a guardian's hill in an ultraquantum world: a glow of the deep
// blue of the night, with rings of the guardian's own colour on the ground around it.
// Both forms a guardian has here are drawn in light, the network and the figure in its
// halo (aiGuardian.ts), and before this glow they show on a road that is nearly
// white. It is painted once, in the place of the light of any other world
// (art/guardianLight.ts).
const DEEP = 0x2f2a9c;
const EDGE = 0x5b52dc;

export function paintHillLight(ctx: CanvasRenderingContext2D, w: number, h: number, foot: number, color: number) {
  const css = (c: number, a: number) => `rgba(${c >> 16},${(c >> 8) & 255},${c & 255},${a})`;
  const ground = h - foot;
  // Paints a circle of light squeezed into an ellipse.
  const oval = (x: number, y: number, rx: number, ry: number, stops: [number, number, number][]) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const [at, c, a] of stops) g.addColorStop(at, css(c, a));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, 2 * Math.PI);
    ctx.fill();
    ctx.restore();
  };
  const own = blend(color, 0xffffff, 0.35);
  oval(w / 2, ground, w / 2, foot, [[0, DEEP, 0.9], [0.4, DEEP, 0.8], [0.52, EDGE, 0.7], [0.6, own, 0.95], [0.68, EDGE, 0.5], [0.8, EDGE, 0.2], [0.87, own, 0.45], [1, EDGE, 0]]);
  oval(w / 2, ground - 100, w / 2, 100 + foot, [[0, DEEP, 0.86], [0.35, DEEP, 0.8], [0.55, blend(DEEP, EDGE, 0.6), 0.6], [0.75, EDGE, 0.26], [1, EDGE, 0]]);
}
