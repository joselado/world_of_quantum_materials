import Phaser from 'phaser';

export function shade(colorInt: number, amount: number): number {
  const c = Phaser.Display.Color.IntegerToColor(colorInt);
  if (amount >= 0) c.brighten(amount);
  else c.darken(-amount);
  return c.color;
}

// shade()'s darken branch taking a positive amount, for call sites that must
// never write a unary-minus literal -- materials.ts's WORLD_RIVALS colors are
// walked as literal AST nodes by scripts/content-lint.mjs and
// scripts/gen-docs.mjs (parsed with the TypeScript compiler API rather than
// executed, since materials.ts pulls in Phaser at module scope), and neither
// script's literal-reducer handles a PrefixUnaryExpression (`-46`) or a
// PropertyAccessExpression -- only string/numeric/boolean literals, arrays,
// object literals, and calls/`new` built from those. `darken(color, 46)`
// reduces to a plain call over two numeric literals, which both scripts can
// read; `shade(color, -46)` would throw.
export function darken(colorInt: number, amount: number): number {
  return shade(colorInt, -amount);
}

// Linearly interpolates between two colors (t=0 -> a, t=1 -> b) -- used to
// pull a saturated base color partway toward a target tone without fully
// replacing it. OverworldScene tints a tile's ordinary fill color toward a
// per-tile `regionColor` override (its mapgen-driven branch/domain colors)
// this way, so the tinted tile still reads as that biome's own ground/path
// rather than a flat swatch of the override color; materials.ts's
// WORLD_RIVALS pulls a few rivals' colors toward a lore-grounded neutral
// tone (e.g. "tarnished silver") the same way, since a plain hue rotation
// can't desaturate a `TYPE_LOOK` base the way some of those descriptions
// need.
//
// Pure integer shift/mask arithmetic rather than Phaser's Color helpers,
// because this is a hot path: the terrain paint pass calls it several times
// per tile, hundreds of tiles a frame, and `IntegerToColor` allocates an
// intermediate object plus a `Color` instance whose constructor also builds
// an `rgba(...)` string no caller here ever reads. The channel arithmetic is
// the same as before, `Math.round` per channel included, so the result is
// bit-identical; art/perspective.ts's `fogColor` is written the same way for
// the same reason, but truncates rather than rounds, which is its own
// long-standing behaviour and equally load-bearing for the palette.
export function blend(a: number, b: number, t: number): number {
  const ar = (a >> 16) & 255;
  const ag = (a >> 8) & 255;
  const ab = a & 255;
  const r = Math.round(ar + (((b >> 16) & 255) - ar) * t);
  const g = Math.round(ag + (((b >> 8) & 255) - ag) * t);
  const bl = Math.round(ab + ((b & 255) - ab) * t);
  return (r << 16) | (g << 8) | bl;
}

// A surface under coloured light: `base` with `k` of the light's hue on it and
// its own luminance kept (Rec.709 weights, as scripts/greyscale-check.mjs reads
// a frame). A surface returns light in proportion to how pale it is, so black
// stays black. What changes is only how warm or cold the surface is, and a
// value break measured before the light is there after it, clamping aside.
export function litBy(base: number, light: number, k: number): number {
  const lum = (c: number) => 0.2126 * ((c >> 16) & 255) + 0.7152 * ((c >> 8) & 255) + 0.0722 * (c & 255);
  const from = lum(light);
  const share = (k * lum(base)) / from;
  const ch = (shift: number) => Math.max(0, Math.min(255, Math.round(((base >> shift) & 255) + (((light >> shift) & 255) - from) * share)));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

// The colour `k` of the way from `a` *away from* `b`: blend's line carried on
// past `a`, clamped per channel so it stays a colour. A gradient that has to
// continue beyond its last stop with the same slope (the arena sky above the
// field, BattleScene.drawRealisticBackdrop) is drawn toward this.
export function beyond(a: number, b: number, k: number): number {
  const ch = (shift: number) => {
    const from = (a >> shift) & 255;
    const toward = (b >> shift) & 255;
    return Math.max(0, Math.min(255, Math.round(from + (from - toward) * k)));
  };
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

// Rotates a color's hue by a few degrees while keeping its saturation/value --
// used to give same-`TYPE_LOOK` compounds (e.g. every 'insulatingMagnet'-type crystal
// starts from one shared base color) a visibly different tint instead of only
// the brightness step `shade()` gives siblings like Iron vs. Cobalt.
export function hueShift(colorInt: number, degrees: number): number {
  const c = Phaser.Display.Color.IntegerToColor(colorInt);
  const hsv = Phaser.Display.Color.RGBToHSV(c.red, c.green, c.blue);
  const h = (((hsv.h + degrees / 360) % 1) + 1) % 1;
  return Phaser.Display.Color.HSVToRGB(h, hsv.s, hsv.v).color;
}

// FNV-1a string hash -> a deterministic seed for a name (a material's own
// name, so the same compound always renders the same way across scenes/
// reloads instead of re-rolling its look every render).
export function hashSeed(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// Mulberry32 -- a small, fast, deterministic PRNG seeded from `hashSeed()`,
// used to derive a compound's own hue/rotation/stretch jitter (art/crystals.ts)
// so every material reads as visually distinct rather than a shared silhouette
// in a different shade.
export function seededRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
