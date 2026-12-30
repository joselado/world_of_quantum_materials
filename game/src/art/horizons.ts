import Phaser from 'phaser';
import { blend } from './colors';
import { CANVAS_W } from './perspective';

// What moves on a skyline, over the painted sky
// (art/skyPainting.ts).
//
// `DISTANT_SKIES[w]` is the motif of world w seen from its neighbour: standing
// in world N near its pass, sky.ts's drawSkyLife draws world N+1's.
//
// Nothing here carries atmosphere: a motif is blended at render toward the
// live haze target it is handed.

// Everything a sky motif draws with. `target` is the live fog color, so a
// motif tinted toward it stays inside the atmosphere around it.
export interface HorizonSky {
  g: Phaser.GameObjects.Graphics;
  horizonY: number;
  target: number;
  now: number;
}

// How far above the horizon line far land may reach, which the motifs below hang
// clear of.
const MAX_CREST = 38;

// Deterministic value noise, so an arc has the same shape in every session.
function hash(i: number): number {
  const s = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// World 4, the Storm Flats: a few forked arc-flashes over its flat line, each
// alive for a fraction of its own cycle so they crack rather than glow.
const STORM_ARCS = [
  { x: 120, period: 2600, phase: 0 },
  { x: 470, period: 3400, phase: 900 },
  { x: 700, period: 4100, phase: 2100 },
];

function stormSky({ g, horizonY, target, now }: HorizonSky) {
  // A standing glow over the flat line, present between flashes, so that a
  // frame caught between two arcs still shows the storm ahead.
  for (let i = 0; i < 5; i++) {
    g.fillStyle(blend(0xb9c4ff, target, 0.45), 0.05);
    g.fillRect(0, horizonY - 6 - i * 5, CANVAS_W, 5);
  }

  STORM_ARCS.forEach((arc, i) => {
    const t = ((now + arc.phase) % arc.period) / arc.period;
    // Alive for the first tenth of the cycle, and fading across it, so the
    // flash has a hard onset and a decaying tail.
    if (t > 0.1) return;
    const flash = 1 - t / 0.1;
    g.lineStyle(1, blend(0xd8dcff, target, 0.35), 0.5 * flash);
    let x = arc.x;
    let y = horizonY - MAX_CREST - 26;
    g.beginPath();
    g.moveTo(x, y);
    for (let seg = 0; seg < 6; seg++) {
      x += (hash(i * 17 + seg) - 0.5) * 26;
      y += (horizonY - 6 - y) / (6 - seg);
      g.lineTo(x, y);
    }
    g.strokePath();
  });
}

// The motif of a world seen from the one before it, for the worlds that have one.
export const DISTANT_SKIES: Partial<Record<number, (view: HorizonSky) => void>> = {
  4: stormSky,
};
