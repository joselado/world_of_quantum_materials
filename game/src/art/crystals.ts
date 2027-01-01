import Phaser from 'phaser';
import { blend, hashSeed, hueShift, seededRandom } from './colors';
import { crystalShape, NO_STRETCH, type Pt, type SheetCut, type Stretch } from './crystalHabits';
import { paintCrystal } from './crystalPaint';
import { displayScale, repaintWhenSharper } from './displayScale';
import { addPaintedTexture } from './paintedTexture';
import type { CrystalVariant, HybridParents } from '../data/types';

// A compound's own per-instance look, derived once from a hash of its name
// (not re-rolled per render) -- a hue tint plus a rotation/stretch on the
// shape itself, so materials sharing one MaterialType's variant/base color
// (e.g. every 'insulatingMagnet'-type cube) still read as visually distinct
// individuals rather than the same silhouette in a different brightness.
// Painted into the body, never set on the outer Container, so it survives
// whatever a caller does to the returned container afterward (world-sprite
// depth scaling, ...).
interface CompoundJitter {
  color: number;
  rotationRad: number;
  stretch: Stretch;
  sparkleCount: number;
}

function jitterFor(seed: string, baseColor: number): CompoundJitter {
  const rng = seededRandom(hashSeed(seed));
  return {
    color: hueShift(baseColor, (rng() - 0.5) * 70),
    rotationRad: Phaser.Math.DegToRad((rng() - 0.5) * 36),
    stretch: { x: 0.76 + rng() * 0.52, y: 0.76 + rng() * 0.52 },
    sparkleCount: rng() > 0.6 ? 3 : 2,
  };
}

// Kills every tween targeting `obj` or any descendant of it, so a Container
// about to be destroyed (a panel rebuild, a battle-time crystal swap) leaves
// nothing ticking behind it. Needed because Phaser's own
// GameObject.destroy() does not touch tweens, and makeCrystal below hands
// out `repeat: -1` sparkle/glow tweens -- one per sparkle, plus the hybrid
// halo's -- that would otherwise keep animating a dead object forever, one
// more leaked set per rebuild. Every guardian panel's own
// `dialogueContainer?.destroy(true)` rebuild goes through this first
// (scenes/panels/), as does BattleScene's opponent-crystal swap. Typed
// against just the `tweens` manager so both a real Phaser.Scene and a
// GuardianPanelHost satisfy it.
export function killTweensDeep(scene: Pick<Phaser.Scene, 'tweens'>, obj: Phaser.GameObjects.GameObject) {
  scene.tweens.killTweensOf(obj);
  if (obj instanceof Phaser.GameObjects.Container) {
    obj.each((child: Phaser.GameObjects.GameObject) => killTweensDeep(scene, child));
  }
}

// The same deep walk, pausing rather than killing. `setVisible(false)` hides
// a sprite but does nothing to the tweens animating it, so a culled crystal's
// sparkles keep being evaluated every frame for something nobody can see --
// and a Macro map at high density carries a couple of hundred of those at
// once. `pause()` holds elapsed time rather than resetting it, so a sparkle
// resumes on its own phase instead of jumping when the sprite comes back
// into view. Call it only when visibility actually flips: walking the tree
// every frame would cost more than the tweens do.
export function setTweensPausedDeep(
  scene: Pick<Phaser.Scene, 'tweens'>,
  obj: Phaser.GameObjects.GameObject,
  paused: boolean
) {
  for (const tween of scene.tweens.getTweensOf(obj)) {
    if (paused) tween.pause();
    else tween.resume();
  }
  if (obj instanceof Phaser.GameObjects.Container) {
    obj.each((child: Phaser.GameObjects.GameObject) => setTweensPausedDeep(scene, child, paused));
  }
}

// The light of the place a crystal stands in: its colour, and whether a sky
// gives it or the ground.
export interface RimLight {
  color: number;
  from: 'above' | 'below';
}

// --- The painted body ------------------------------------------------------

// A crystal's body is painted once (art/crystalPaint.ts) on a texture of its
// own and shown as an image, so on a frame it costs one quad. The texture is
// known by everything that went into it, so the same compound met twice is
// painted once, and the last ones that nothing shows any more are kept.
const KEPT = 48;
const bodies = new Map<string, { users: number; used: number }>();
let clock = 0;

// Texels per drawn pixel, for a crystal that comes closer than its own size.
const SPARE = 1.25;
// The room around a body for its outline, in pixels.
const MARGIN = 3;
// Stroke widths follow the size, within limits: a crystal of 14 px keeps a
// line one can see and a large one does not get a cartoon's.
const strokes = (size: number) => ({
  outline: Phaser.Math.Clamp(size * 0.045, 1.1, 2),
  edge: Phaser.Math.Clamp(size * 0.026, 0.6, 1.2),
});

interface Body {
  size: number;
  color: number;
  variant: CrystalVariant;
  stretch?: Stretch;
  rotation?: number;
  cut?: SheetCut;
  rim?: RimLight;
  // Whether it catches a reflection, and whether a sheet lays its shadow on
  // the ground.
  gloss?: boolean;
  shadow?: boolean;
}

function addBody(scene: Phaser.Scene, container: Phaser.GameObjects.Container, look: Body): { image: Phaser.GameObjects.Image; outline: Pt[] } {
  const { size, color, variant, stretch = NO_STRETCH, rotation = 0, cut, rim, gloss = false } = look;
  const shape = crystalShape(variant, size, stretch, rotation, cut);
  const shadow = !!look.shadow && !!shape.sheet;
  const xs = shape.outline.map((p) => p.x);
  const ys = shape.outline.map((p) => p.y);
  const [left, top] = [Math.min(...xs) - MARGIN, Math.min(...ys) - MARGIN];
  const [w, h] = [Math.max(...xs) + MARGIN - left, Math.max(...ys) + MARGIN + (shadow ? size * 0.5 : 0) - top];
  const name = ['crystal', variant, color.toString(16), size.toFixed(1), stretch.x.toFixed(3), stretch.y.toFixed(3), rotation.toFixed(3), rim ? `${rim.color.toString(16)}${rim.from}` : '', gloss ? 1 : 0, shadow ? 1 : 0, cut ? JSON.stringify(cut) : ''].join('-');
  const image = scene.add.image(left + w / 2, top + h / 2, '__DEFAULT');
  let shown: { users: number; used: number } | undefined;
  // The body at the display's present scale, painted if it is not there yet.
  const show = () => {
    const res = displayScale() * SPARE;
    const [tw, th] = [Math.ceil(w * res), Math.ceil(h * res)];
    const key = `${name}-${res.toFixed(2)}`;
    if (!scene.textures.exists(key)) {
      const paint = (ctx: CanvasRenderingContext2D) => {
        ctx.scale(res, res);
        ctx.translate(-left, -top);
        if (shadow) paintHoverShadow(ctx, size, stretch);
        const width = strokes(size);
        paintCrystal(ctx, shape, color, { ...width, gloss, rim: rim && { ...rim, width: Phaser.Math.Clamp(size * RIM_WIDTH, RIM_WIDTH_PX[0], RIM_WIDTH_PX[1]) } });
      };
      addPaintedTexture(scene.textures, key, tw, th, paint, { mips: true }).add('body', 0, 0, 0, tw, th);
      bodies.set(key, { users: 0, used: 0 });
    }
    if (shown) shown.users--;
    shown = bodies.get(key)!;
    shown.users++;
    shown.used = ++clock;
    image.setTexture(key, 'body').setDisplaySize(tw / res, th / res);
  };
  show();
  repaintWhenSharper(image, show);
  image.once(Phaser.GameObjects.Events.DESTROY, () => shown!.users--);
  letGo(scene.textures);
  container.add(image);
  return { image, outline: shape.outline };
}

function letGo(textures: Phaser.Textures.TextureManager) {
  if (bodies.size <= KEPT) return;
  const idle = [...bodies].filter(([, e]) => e.users === 0).sort((a, b) => b[1].used - a[1].used);
  for (const [key] of idle.slice(KEPT)) {
    bodies.delete(key);
    textures.remove(key);
  }
}

// The lit edge the world gives a crystal, as a share of its size and its
// limits in pixels.
const RIM_WIDTH = 0.035;
const RIM_WIDTH_PX = [0.8, 2];

// A sheet floats: its shadow lies apart from it.
function paintHoverShadow(ctx: CanvasRenderingContext2D, size: number, stretch: Stretch) {
  ctx.save();
  ctx.translate(0, size * 0.6 * stretch.y);
  ctx.scale(1, (0.24 * stretch.y) / stretch.x);
  const r = size * 0.66 * stretch.x;
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, 'rgba(0,0,0,0.3)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.18)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(-r, -r, 2 * r, 2 * r);
  ctx.restore();
}

// The habit's silhouette alone, filled flat in white, for use as a geometry
// mask: the Devouring Mirror's reflection is a network clipped to the
// player's own shape (scenes/OverworldScene.ts's mirror ghost). Drawn with
// the same jitter `makeCrystal` applies, so the silhouette is the avatar's
// exactly, and a hybrid's is its bodies standing where `drawHybridCrystal`
// stands them. Returns the rotation the caller applies to
// the Graphics itself, the way `makeCrystal` rotates its own.
export function drawCrystalSilhouette(
  g: Phaser.GameObjects.Graphics,
  size: number,
  variant: CrystalVariant,
  opts?: Pick<CrystalOptions, 'seed' | 'hybrid'>
): number {
  g.fillStyle(0xffffff, 1);
  if (opts?.hybrid) {
    for (const body of fusedBodies(size, opts.hybrid)) {
      g.fillPoints(placed(body), true);
    }
    return 0;
  }
  const jitter = opts?.seed ? jitterFor(opts.seed, 0xffffff) : null;
  g.fillPoints(crystalShape(variant, size, jitter?.stretch).outline, true);
  return jitter?.rotationRad ?? 0;
}

// Builds a crystal (a Container so it can be positioned/tweened as one unit)
// of a material's `variant`: its painted body, and a few sparkles on its
// corners.
export function makeCrystal(
  scene: Phaser.Scene,
  size: number,
  color: number,
  variant: CrystalVariant,
  opts?: CrystalOptions
): Phaser.GameObjects.Container {
  const container = scene.add.container(0, 0);

  if (opts?.hybrid) {
    drawHybridCrystal(scene, container, size, opts.hybrid, opts.rim);
    if (opts.dopant) addDopant(scene, container, size, hybridDopantAnchor(size, opts.hybrid, opts.dopant), opts.dopant);
    return container;
  }

  // Per-compound identity (see `jitterFor`) -- omitted entirely for
  // decorative, non-Material crystals (UI hotspot icons, boss.ts's own
  // satellite shards, background outcrops) so their hand-tuned look is
  // unaffected.
  const jitter = opts?.seed ? jitterFor(opts.seed, color) : null;
  const drawColor = jitter?.color ?? color;
  const stretch = jitter?.stretch ?? NO_STRETCH;
  const rot = jitter?.rotationRad ?? 0;

  const { outline } = addBody(scene, container, { size, color: drawColor, variant, stretch, rotation: rot, rim: opts?.rim, gloss: !opts?.plain, shadow: true });
  if (!opts?.plain) addSparkles(scene, container, size, corners(outline, jitter?.sparkleCount ?? 2));
  if (opts?.dopant) addDopant(scene, container, size, dopantAnchor(size, variant, stretch, rot, opts.dopant), opts.dopant);

  return container;
}

// The corners of a body a sparkle sits on: light flashes off a corner, not
// beside it. The upper ones, the one nearest the light first, since the lower
// ones stand over the crystal's own shadow.
function corners(outline: Pt[], count: number, color?: number): Sparkle[] {
  const facing = (p: Pt) => p.y + 0.35 * p.x;
  return [...outline].sort((p, q) => facing(p) - facing(q)).slice(0, count).map((at) => ({ at, color }));
}

interface Sparkle {
  at: Pt;
  color?: number;
}
const SPARKLE = 'crystal-sparkle';
const SPARKLE_PX = 64;
// A flash with four thin rays.
function paintSparkle(ctx: CanvasRenderingContext2D) {
  const r = SPARKLE_PX / 2;
  ctx.translate(r, r);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.6);
  glow.addColorStop(0, 'rgba(255,255,255,0.75)');
  glow.addColorStop(0.35, 'rgba(255,255,255,0.2)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(-r, -r, 2 * r, 2 * r);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.lineTo(Math.cos(a) * r * 0.96, Math.sin(a) * r * 0.96);
    ctx.quadraticCurveTo(0, 0, Math.cos(a + Math.PI / 2) * r * 0.96, Math.sin(a + Math.PI / 2) * r * 0.96);
  }
  ctx.fill();
}

// Each flashes in its own time and is dark in between.
function addSparkles(scene: Phaser.Scene, container: Phaser.GameObjects.Container, size: number, sparkles: Sparkle[]) {
  if (!scene.textures.exists(SPARKLE)) addPaintedTexture(scene.textures, SPARKLE, SPARKLE_PX, SPARKLE_PX, paintSparkle, { mips: true });
  sparkles.forEach(({ at, color }, i) => {
    const d = size * (i ? 0.4 : 0.54);
    const star = scene.add.image(at.x * 0.96, at.y * 0.96, SPARKLE).setDisplaySize(d, d).setAlpha(0);
    if (color !== undefined) star.setTint(color);
    container.add(star);
    scene.tweens.add({ targets: star, alpha: 1, duration: 420, yoyo: true, repeat: -1, delay: 300 + i * 1150, repeatDelay: 1700 + i * 450, ease: 'Sine.easeInOut' });
  });
}

// Anderson's doping mechanic (World 6, the Lab): the look of the guest
// crystal substituted into the player's own -- its color and habit, carried
// so the doped render can show *which* compound sits in the host lattice.
export interface DopantLook {
  color: number;
  variant: CrystalVariant;
}

export interface CrystalOptions {
  // Deterministic per-compound identity, normally the material's own name --
  // drives `jitterFor`'s hue/rotation/stretch variation. Ignored when
  // `hybrid` is set.
  seed?: string;
  hybrid?: HybridParents;
  // A doped-in guest (Anderson's mechanic): rendered by `addDopant` as one
  // small crystal seated in the host's base. Honoured on both the ordinary
  // and the hybrid render -- a fused player can be doped at the same time.
  dopant?: DopantLook;
  // The light of the place the crystal stands in (crystalPaint.ts).
  // Left out where a crystal is shown rather than met: the Lab, a panel, an
  // icon.
  rim?: RimLight;
  // Draw the bare faceted shape with no reflection on it and no sparkles --
  // for a crystal that is one component of a larger
  // composition (art/boss.ts's golem torso) rather than a whole material
  // presented on its own, where a dozen white stars would bury the
  // composition's own structure and read as decoration instead of mass.
  plain?: boolean;
}

// One body of a fusion: where it stands, and what crystalShape needs to draw it.
interface FusedBody {
  size: number;
  color: number;
  variant: CrystalVariant;
  x: number;
  y: number;
  rotation: number;
  cut?: SheetCut;
}

// The bodies of a fusion, unstretched. The two parents of a hybrid lean against
// each other. 'spire' collapses to a plain shard, since it shares the space with
// another body.
//
// With a third, the three are sheets drawn apart one above the other, from the lowest up:
// the first parent, the phase of the two, and the second parent. Each is turned in its
// own plane against the one below, and its near edge covers a little of that one's far
// edge, so the three are one stack and are still counted at the size of an icon.
const APART = 0.42;
const TWIST = [0, 12, 24];
export function fusedBodies(size: number, { colorA, variantA, colorB, variantB, third, sheetA }: HybridParents): FusedBody[] {
  if (third) {
    const sheets = [{ color: colorA, variant: variantA, ...sheetA }, third, { color: colorB, variant: variantB }] as ({ color: number; variant: CrystalVariant } & Partial<SheetCut>)[];
    return sheets.map(({ color, variant, layers = 1, on, domains }, i) => ({
      size: size * 0.92,
      color,
      variant,
      x: size * [-0.04, 0.04, -0.04][i],
      y: size * (APART * (1 - i) - 0.05),
      rotation: 0,
      cut: { twist: Phaser.Math.DegToRad(TWIST[i]), flat: 0.26, thickness: 0.06 + 0.014 * (layers + (on === undefined ? 0 : 1)), layers, on, domains },
    }));
  }
  const body = (color: number, variant: CrystalVariant, x: number, y: number, degrees: number) => ({
    size: size * 0.86,
    color,
    variant: variant === 'spire' ? ('shard' as const) : variant,
    x: size * x,
    y: size * y,
    rotation: Phaser.Math.DegToRad(degrees),
  });
  return [body(colorA, variantA, -0.22, 0.05, -13), body(colorB, variantB, 0.22, 0.02, 13)];
}
export const fusedShape = ({ variant, size, rotation, cut }: FusedBody) => crystalShape(variant, size, NO_STRETCH, rotation, cut);
const placed = (body: FusedBody) => fusedShape(body).outline.map((p) => ({ x: p.x + body.x, y: p.y + body.y }));

// The ground a fusion covers at `size`, for the network that fills its silhouette
// (modelOfYou.ts): how far it reaches from the middle, and whether a point lies on a
// body or no further than `margin` from one.
export function fusedGround(size: number, hybrid: HybridParents, margin: number) {
  const outlines = fusedBodies(size, hybrid).map(placed);
  const areas = outlines.map((points) => new Phaser.Geom.Polygon(points));
  const sides = outlines.flatMap((points) => points.map((p, i) => [p, points[(i + 1) % points.length]]));
  return {
    reach: margin + Math.max(...outlines.flat().map((p) => Math.hypot(p.x, p.y))),
    holds: (x: number, y: number) =>
      areas.some((area) => area.contains(x, y)) ||
      sides.some(([p, q]) => {
        const [dx, dy] = [q.x - p.x, q.y - p.y];
        const along = Phaser.Math.Clamp(((x - p.x) * dx + (y - p.y) * dy) / (dx * dx + dy * dy), 0, 1);
        return Math.hypot(p.x + along * dx - x, p.y + along * dy - y) < margin;
      }),
  };
}

// Majorana's hybridization mechanic (DESIGN.md §5): render a fused material
// as a visible mixture of both parents, not one flat blended color. Both
// parents' own silhouettes render off-center and additive-blended so the
// region where they overlap actually brightens into a shared "fusion" glow,
// split by a jagged glowing seam (the fusion boundary made literal) and
// finished with sparkles tinted in both parents' own colors rather than
// plain white. This is the composite whose pieces are co-equal: every
// `CrystalVariant` habit is a single body, and a dopant guest (`addDopant`)
// stays small and subordinate at the host's base, so co-equal bodies joined by
// a seam always mean a fusion, and three sheets one above the other are a
// Fibonacci crystal. Reached via `makeCrystal`'s
// `opts.hybrid`, which every hybrid material carries (see `hybridParents` in
// data/types.ts).
function drawHybridCrystal(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  size: number,
  hybrid: HybridParents,
  rim?: RimLight
) {
  // The light of the fusion, around the bodies and along the seam. Only these
  // two are added to what is behind them: a body that is would wash out to
  // white against a bright sky.
  const glow = scene.add.image(0, 0, fusionTexture(scene, 'glow')).setDisplaySize(size * 2.7, size * 2.7);
  const parents = blend(hybrid.colorA, hybrid.colorB, 0.5);
  glow.setTint(hybrid.third ? blend(parents, hybrid.third.color, 1 / 3) : parents).setBlendMode(Phaser.BlendModes.ADD);
  container.add(glow);
  scene.tweens.add({ targets: glow, alpha: { from: 0.5, to: 1 }, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

  // Between sheets it shines out where they meet, from behind them.
  if (hybrid.third) container.add(scene.add.image(0, 0, fusionTexture(scene, 'gaps')).setDisplaySize(size * 2, size * 2).setBlendMode(Phaser.BlendModes.ADD));

  const bodies = fusedBodies(size, hybrid).map((half) => {
    const { image, outline } = addBody(scene, container, { ...half, rim, gloss: true, shadow: !hybrid.third });
    image.x += half.x;
    image.y += half.y;
    return { image, color: half.color, outline: outline.map((p) => ({ x: p.x + half.x, y: p.y + half.y })) };
  });

  if (!hybrid.third) {
    // The second body lies on the first and lets it through a little, so that
    // where they overlap both colours mix.
    bodies[1].image.setAlpha(0.84);
    // As long as the bodies are high, a little beyond at each end.
    const ys = bodies.flatMap((b) => b.outline.map((p) => p.y));
    const [head, foot] = [Math.min(...ys), Math.max(...ys)];
    const long = foot - head + size * 0.16;
    container.add(scene.add.image(0, (head + foot) / 2, fusionTexture(scene, 'seam')).setDisplaySize(size * 0.5 + long * 0.75, long * 1.1).setBlendMode(Phaser.BlendModes.ADD));
  }

  // Three flashes on either, so that a third body costs one picture and no tween.
  addSparkles(scene, container, size, bodies.flatMap((b, i) => corners(b.outline, !hybrid.third && i ? 2 : 1, blend(b.color, 0xffffff, 0.35))));
}

// The fusion's light, painted once for every fusion: a soft glow, and the seam
// where two bodies meet, jagged and bright, which reads as energy and not as a
// crack. Between the sheets of a stack it is a thin light lying in each gap.
const FUSION_PX = 256;
const SEAM: [number, number][] = [[0, -0.9], [-0.12, -0.3], [0.1, 0.05], [-0.08, 0.45], [0, 0.86]];
function fusionTexture(scene: Phaser.Scene, what: 'glow' | 'seam' | 'gaps'): string {
  const key = `crystal-fusion-${what}`;
  if (scene.textures.exists(key)) return key;
  addPaintedTexture(scene.textures, key, FUSION_PX, FUSION_PX, (ctx) => {
    ctx.scale(FUSION_PX / 2, FUSION_PX / 2);
    ctx.translate(1, 1);
    if (what === 'glow') {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      for (const [t, alpha] of [[0, 0.5], [0.4, 0.34], [0.7, 0.11], [0.88, 0.02], [1, 0]]) g.addColorStop(t, `rgba(255,255,255,${alpha})`);
      ctx.fillStyle = g;
      ctx.fillRect(-1, -1, 2, 2);
      return;
    }
    if (what === 'gaps') {
      for (const y of [0.21, -0.21]) {
        for (const [long, high, alpha] of [[0.98, 0.13, 0.5], [0.92, 0.03, 0.85]]) {
          ctx.save();
          ctx.translate(0, y);
          ctx.scale(long, high);
          const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
          for (const [t, share] of [[0, 1], [0.6, 0.55], [1, 0]]) g.addColorStop(t, `rgba(255,176,56,${alpha * share})`);
          ctx.fillStyle = g;
          ctx.fillRect(-1, -1, 2, 2);
          ctx.restore();
        }
      }
      return;
    }
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [x, y] of SEAM) ctx.lineTo(x, y);
    // From a wide warm haze in to a thin white line.
    for (const [width, alpha] of [[0.2, 0.08], [0.13, 0.12], [0.075, 0.25], [0.035, 0.9]]) {
      ctx.strokeStyle = `rgba(255,${width > 0.05 ? 226 : 246},${width > 0.05 ? 160 : 216},${alpha})`;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }, { mips: true });
  return key;
}

// Where the dopant guest sits, in container space. On a solid host it tucks
// into the front of the base; on a floating plate host (the `layer*` habits)
// the base would put it under the sheet, on top of the hover shadow -- a
// separate object standing below rather than an atom in the sheet -- so
// there it seats into the plate's front rim instead. The anchor follows the
// host's own jitter stretch and rotation so the guest stays glued to the
// body it is substituted into.
const PLATE_HABITS: ReadonlySet<CrystalVariant> = new Set(['layer', 'layerTriangle', 'layerSquare']);

// The blocky habits bottom out higher than the pointed ones (cubic's base is
// at ~0.65 size, rhombohedral's ~0.62, against shard's ~0.82), so they get a
// higher, more centred seat -- one anchor for all solids left the guest
// hanging off a cube's corner with barely any overlap.
const SHALLOW_SEAT: ReadonlySet<CrystalVariant> = new Set(['cubic', 'rhombohedral']);

// A plate guest on a solid (or hybrid) host seats further inboard than a
// solid guest: edge-on, a plate is nearly flat, so at the solid-guest seat
// most of its footprint would sit off the host's face with sky showing
// between the two -- a separate object hovering beside the crystal rather
// than an atom in it. Pulled toward the centreline, the host body backs the
// plate's whole footprint and only its outer tip clears the silhouette.
function isPlateGuest(dopant: DopantLook): boolean {
  return PLATE_HABITS.has(dopant.variant);
}

function dopantAnchor(
  size: number,
  variant: CrystalVariant,
  stretch: Stretch,
  rotationRad: number,
  dopant: DopantLook
) {
  const plateGuest = isPlateGuest(dopant);
  const seat = PLATE_HABITS.has(variant)
    ? { x: 0.24, y: 0.12 }
    : SHALLOW_SEAT.has(variant)
      ? plateGuest
        ? { x: 0.06, y: 0.42 }
        : { x: 0.16, y: 0.5 }
      : plateGuest
        ? { x: 0.08, y: 0.56 }
        : { x: 0.2, y: 0.68 };
  const x = seat.x * stretch.x * size;
  const y = seat.y * stretch.y * size;
  const cos = Math.cos(rotationRad);
  const sin = Math.sin(rotationRad);
  return { x: x * cos - y * sin, y: x * sin + y * cos };
}

// A hybrid host carries no jitter and its bodies sit at fixed offsets, so the
// seat is fixed too: at the fused body's base, or in the front rim when both
// parents are plates and there is no base to tuck into. Of three sheets it
// is the front rim of the lowest, so that both gaps stay open.
function hybridDopantAnchor(size: number, hybrid: HybridParents, dopant: DopantLook) {
  if (hybrid.third) return { x: 0.36 * size, y: 0.68 * size };
  const bothPlates = PLATE_HABITS.has(hybrid.variantA) && PLATE_HABITS.has(hybrid.variantB);
  const seat = bothPlates
    ? { x: 0.2, y: 0.2 }
    : isPlateGuest(dopant)
      ? { x: 0.06, y: 0.5 }
      : { x: 0.16, y: 0.62 };
  return { x: seat.x * size, y: seat.y * size };
}

// Anderson's doping mechanic made visible: one small guest crystal seated in
// the host's base. Deliberately none of the fusion grammar
// (`drawHybridCrystal`) -- no second full-size body, no additive glow, no
// seam, no sparkles or motion of its own. A dopant is a single substituted
// atom: the host is still overwhelmingly itself, and that asymmetry of size
// and placement is what keeps "doped" from ever reading as "fused". The
// guest keeps its own color and habit ('spire' collapses
// to a plain shard for the same reason it does in `fusedBodies`, and a
// plate guest drops its detached hover shadow -- a substituted atom sits in
// the lattice, it doesn't float in front of it). It draws in front of the
// host, tilted so it reads as lodged in the lattice rather than standing
// beside it -- a solid guest leans a little, a plate guest tilts steeply
// enough to read as a wafer wedged diagonally into the host's face (and
// draws a touch larger, since an edge-on sheet carries far less visual mass
// than a solid at the same size) -- and takes no seed jitter: its identity
// is the doped compound's color and habit, nothing more.
const DOPANT_SCALE = 0.3;
const PLATE_DOPANT_SCALE = 0.34;
// The name of the guest's picture in the container of its host.
export const GUEST = 'guest';

function addDopant(
  scene: Phaser.Scene,
  container: Phaser.GameObjects.Container,
  size: number,
  anchor: { x: number; y: number },
  dopant: DopantLook
) {
  const plateGuest = isPlateGuest(dopant);
  const { image } = addBody(scene, container, {
    size: size * (plateGuest ? PLATE_DOPANT_SCALE : DOPANT_SCALE),
    color: dopant.color,
    variant: dopant.variant === 'spire' ? 'shard' : dopant.variant,
    rotation: Phaser.Math.DegToRad(plateGuest ? -30 : -10),
  });
  image.setName(GUEST);
  image.x += anchor.x;
  image.y += anchor.y;
}
