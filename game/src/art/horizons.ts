import Phaser from 'phaser';
import { blend } from './colors';
import { CANVAS_W } from './perspective';

// What moves on a skyline, over the painted sky and far land
// (art/skyPainting.ts).
//
// `DISTANT_SKIES[w]` is the motif of world w seen from its neighbour: standing
// in world N near its pass, sky.ts's drawDepthHaze draws world N+1's.
// `OVERHEAD_SKIES[w]` is the motif of the world stood in.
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

// The Broken Coast's aurora, the one light of the game's darkest night before
// the last sun of World 7.
//
// It stutters. The aurora is genuinely beautiful and the mood genuinely
// relaxes here, so without a tell the false calm is just a pretty world;
// a curtain that drops out for a beat and comes back is the cheapest one
// available, and real aurorae do it.
const AURORA_BANDS = [
  { x: 110, w: 190, phase: 0 },
  { x: 330, w: 240, phase: 1.9 },
  { x: 580, w: 210, phase: 3.4 },
];

function auroraOverhead({ g, horizonY, now }: HorizonSky) {
  const stutter = Math.sin(now / 2300) > 0.93 ? 0.25 : 1;
  AURORA_BANDS.forEach((band, i) => {
    const lift = 14 + Math.sin(now / 2700 + i) * 6;
    const base = horizonY - MAX_CREST - lift;
    // Painted as many thin overlapping slices rather than a few thick ones: a
    // curtain is brightest at its lower edge and dies out upward with no edge
    // anywhere, and any slice tall enough to see is a bar of green glass.
    // Each slice also sways and narrows as it climbs, which is what gives the
    // sheet its fold.
    // The curtain hangs from just clear of the rock's crests up to the top of
    // the frame -- an aurora that stops short of the frame edge reads as a
    // painted band, and the sky above a high horizon line is a narrow strip.
    const SLICES = 30;
    const height = 60;
    for (let step = 0; step < SLICES; step++) {
      const t = step / SLICES;
      const y = base - t * height;
      const sway = Math.sin(now / 3100 + band.phase + t * 2.2) * 30 * t;
      // Each slice is painted as three nested widths rather than one rect.
      // A curtain has no vertical edge either -- a single rect gives the band
      // hard sides, which is what makes it read as a pane of green glass
      // rather than as light. Slices abut exactly rather than overlapping:
      // two translucent rects sharing a scanline blend twice there and stripe
      // the curtain, the same trap sky.ts's fillVerticalFade documents.
      const alpha = 0.032 * (1 - t) * (1 - t) * stutter;
      [1, 0.72, 0.4].forEach((w) => {
        g.fillStyle(0x3fd97a, alpha);
        g.fillRect(band.x + sway + (band.w * (1 - w)) / 2, y, band.w * w, height / SLICES);
      });
    }
  });
}

// Motifs read from the world the player is **standing in**, as opposed to the
// distant selves, which are read from its neighbour and belong to the world
// depicted. The two answer different questions and are deliberately not one
// table. The Storm Flats is not here: its storm is not a sky motif but an
// event that lands, so it is drawn with the terrain it strikes
// (scenes/overworld/terrain/materials/charged.ts).
export const OVERHEAD_SKIES: Partial<Record<number, (view: HorizonSky) => void>> = {
  6: auroraOverhead,
};

// The motif of a world seen from the one before it, for the worlds that have one.
export const DISTANT_SKIES: Partial<Record<number, (view: HorizonSky) => void>> = {
  4: stormSky,
};
