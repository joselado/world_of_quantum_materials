import Phaser from 'phaser';
import { ensureFxTextures } from './fxTextures';

// Object creation for the battle-effect shapes (art/attackShapes.ts,
// art/attackAnalytics.ts, art/attackUltimates.ts), routed through one place
// so a *preview* of an effect can be torn down mid-flight.
//
// A real cast in BattleScene is fire-and-forget: every phase destroys its own
// objects in its own tween's onComplete, and nothing outside ever needs to
// interrupt it. A guardian panel's looping preview
// (art/moveEffectPreview.ts) is the opposite case -- the player can close the
// panel at any frame, including halfway through a 5-second Ultimate
// sequence, and whatever is on screen has to go with it rather than keep
// drawing over the room for another several seconds; and the player can
// pick a different move or quasiparticle at any frame, at which point the
// demonstration in flight is over and the new one starts from its first
// frame in its place.
//
// `depthOffset` is what tells the two apart: it is 0 for every BattleScene
// call site and a large positive number for a preview (the offset that lifts
// the effect above a dialogue panel's own container), so a nonzero offset
// means "detached preview" and is the single condition for tracking anything
// here. A real cast allocates and tracks nothing extra. Each preview chain
// has a distinct offset (moveEffectPreview.ts hands them out), so the offset
// is also the chain's identity here: what a chain has on screen is tracked
// as its own batch, and one chain can be swept without touching another
// that is still playing beside it.
//
// What a shape can create: an additive Graphics (the ordinary silhouettes,
// runes and cracks), a tinted image or tile sprite of one of
// art/fxTextures.ts's painted textures (a beam's shaft, a meteor's ball, a
// shockwave), and a particle emitter of one (sparks, embers, smoke, dust,
// debris). All of them come through here, so every one of them is masked to
// its preview stage and swept up by cancelPreviewFx alike.
interface PreviewBatch {
  objects: Phaser.GameObjects.GameObject[];
  tweens: Phaser.Tweens.Tween[];
  timers: Phaser.Time.TimerEvent[];
}

const previewBatches = new Map<number, PreviewBatch>();

function isPreview(depthOffset: number): boolean {
  return depthOffset > 0;
}

function batchFor(depthOffset: number): PreviewBatch {
  let batch = previewBatches.get(depthOffset);
  if (!batch) {
    batch = { objects: [], tweens: [], timers: [] };
    previewBatches.set(depthOffset, batch);
  }
  return batch;
}

// Where a preview is allowed to draw.
//
// A battle effect is composed against the whole arena -- a beam falls from
// above the top of the field, an eruption throws debris well past its own
// impact point -- so played at panel scale it covers the panel and the room
// behind it rather than the pane it belongs to. Each preview declares the
// rectangle it plays inside (STYLE.md's "Move preview stages") and every
// object it creates is masked to that rectangle, so an effect is a
// demonstration running on its own little stage instead of something loose
// on the screen.
//
// Keyed by `depthOffset` because that number is already each preview chain's
// own identity here: art/moveEffectPreview.ts hands every simultaneously
// running chain a distinct one (Landau's and Skłodowska-Curie's panels each
// run two at once, one per column, and each is confined to its own column),
// and it is the one value already threaded down to every shape-drawing call
// site. A real cast passes 0, finds no entry, and is masked by nothing.
//
// The mask source is a `make.graphics` -- built but never added to the
// display list, since a geometry mask uses a shape rather than a rendering --
// and is tracked apart from `previewObjects` so cancelling can never destroy
// one twice.
const previewClips = new Map<number, { scene: Phaser.Scene; mask: Phaser.Display.Masks.GeometryMask; source: Phaser.GameObjects.Graphics }>();

export interface PreviewClipRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

// Declares (or moves) the rectangle the chain drawing at `depthOffset` plays
// inside. A chain already registered for this scene keeps its existing mask
// and just has its source redrawn: a panel re-renders its whole pane on any
// state change, which can happen with a play still in flight, and every
// object already on screen holds a reference to that mask object --
// swapping in a new one would leave them pointing at a destroyed mask. The
// mask *is* rebuilt when the scene changes, since the same guardian panel
// opens from both the Overworld and the Lab and a mask whose source belongs
// to a stopped scene draws nothing.
export function setPreviewClip(scene: Phaser.Scene, depthOffset: number, rect: PreviewClipRect) {
  const existing = previewClips.get(depthOffset);
  if (existing && existing.scene === scene) {
    existing.source.clear();
    existing.source.fillStyle(0xffffff);
    existing.source.fillRect(rect.x, rect.y, rect.width, rect.height);
    return;
  }
  clearPreviewClip(depthOffset);
  const source = scene.make.graphics({}, false);
  source.fillStyle(0xffffff);
  source.fillRect(rect.x, rect.y, rect.width, rect.height);
  previewClips.set(depthOffset, { scene, mask: source.createGeometryMask(), source });
}

export function clearPreviewClip(depthOffset: number) {
  const existing = previewClips.get(depthOffset);
  if (!existing) return;
  existing.mask.destroy();
  existing.source.destroy();
  previewClips.delete(depthOffset);
}

// Everything an effect draws with has a depth, a blend mode and can take a
// mask -- which is all this module needs of it.
type FxObject = Phaser.GameObjects.GameObject &
  Phaser.GameObjects.Components.Depth &
  Phaser.GameObjects.Components.BlendMode &
  Phaser.GameObjects.Components.Mask;

// Places any effect object at its depth and blend, and -- for a preview --
// tracks it for cancelPreviewFx and clips it to its stage.
// Everything a battle effect creates is part of the arena -- the world a
// pulled-back camera looks at (BattleScene's pullBack) as opposed to the HUD
// laid over it -- and is tagged as such here so the scene can tell the two
// apart without a list. A preview's objects carry the tag too; nothing reads
// it outside a battle.
const ARENA_TAG = 'arena';
export function markArena<T extends Phaser.GameObjects.GameObject>(obj: T): T {
  obj.setData(ARENA_TAG, true);
  return obj;
}
export function isArena(obj: Phaser.GameObjects.GameObject): boolean {
  return obj.data?.get(ARENA_TAG) === true;
}

export function fxPlace<T extends FxObject>(obj: T, depth: number, depthOffset: number, blend: Phaser.BlendModes): T {
  markArena(obj);
  obj.setDepth(depth + depthOffset);
  obj.setBlendMode(blend);
  if (isPreview(depthOffset)) {
    batchFor(depthOffset).objects.push(obj);
    const clip = previewClips.get(depthOffset);
    if (clip) obj.setMask(clip.mask);
  }
  return obj;
}

// What lies on the ground in a fight goes right over the painted arena and under
// the crystals and their shadows, each piece over the one before it. A preview has
// no arena: there it is drawn with the rest of the effect, at `depth`.
export function fxGround(scene: Phaser.Scene, depthOffset: number, depth = 58): <T extends Phaser.GameObjects.GameObject>(obj: T) => T {
  const backdrop = isPreview(depthOffset) ? undefined : scene.children.list.find((o) => o instanceof Phaser.GameObjects.Image && o.visible && o.texture.key === 'battle-backdrop');
  let below: Phaser.GameObjects.GameObject | undefined = backdrop;
  return (obj) => {
    const placed = obj as unknown as Phaser.GameObjects.Image;
    fxPlace(placed, backdrop ? 0 : depth, depthOffset, placed.blendMode as Phaser.BlendModes);
    if (below) {
      scene.children.moveTo(placed, scene.children.getIndex(below.scene ? below : backdrop!) + 1);
      below = placed;
    }
    return obj;
  };
}

// The additive-blended Graphics object a shape draws itself into.
export function fxGraphics(scene: Phaser.Scene, depth: number, depthOffset: number): Phaser.GameObjects.Graphics {
  const g = fxPlace(scene.add.graphics(), depth, depthOffset, Phaser.BlendModes.ADD);
  // A canvas drawing takes no tint, so there the shapes keep to flat fills.
  if (scene.sys.renderer.type === Phaser.WEBGL) lamps.set(g, new Lamps(scene, g, depth, depthOffset));
  return g;
}

// The soft light a silhouette carries: images of art/fxTextures.ts's
// textures, lent to its Graphics for one frame at a time. A shape redraws
// itself from nothing every frame, and `lightAt` fits into that: clear() puts
// all its lights out and the next calls light the same images again at their
// new places, so a flight costs a few quads and creates nothing after its
// first frame. They go with the Graphics when it is destroyed.
class Lamps {
  private readonly lit: Phaser.GameObjects.Image[] = [];
  private readonly shade: Phaser.GameObjects.Image[] = [];
  private used = { lit: 0, shade: 0 };
  private inked?: Phaser.GameObjects.Graphics;

  constructor(
    private readonly scene: Phaser.Scene,
    g: Phaser.GameObjects.Graphics,
    private readonly depth: number,
    private readonly depthOffset: number
  ) {
    ensureFxTextures(scene);
    const clear = g.clear;
    g.clear = () => {
      this.out();
      return clear.call(g);
    };
    g.once(Phaser.GameObjects.Events.DESTROY, () => [this.inked, ...this.lit, ...this.shade].forEach((part) => part?.destroy()));
  }

  private out() {
    this.used = { lit: 0, shade: 0 };
    if (this.inked?.scene) this.inked.clear();
    for (const image of this.lit) image.visible = false;
    for (const image of this.shade) image.visible = false;
  }

  // Made when a shape first asks for it: most never do, and an empty drawing
  // in another blend mode still breaks the batch around it on every frame.
  get ink(): Phaser.GameObjects.Graphics {
    return (this.inked ??= fxPlace(this.scene.add.graphics(), this.depth - 0.4, this.depthOffset, Phaser.BlendModes.NORMAL));
  }

  // A shade is laid under the drawing in its plain color; a light is added
  // over it.
  take(kind: 'lit' | 'shade', key: string): Phaser.GameObjects.Image {
    const pool = this[kind];
    const at = this.used[kind]++;
    let image = pool[at];
    if (!image) {
      image =
        kind === 'lit'
          ? fxImage(this.scene, this.depth, this.depthOffset, key)
          : fxImage(this.scene, this.depth - 0.5, this.depthOffset, key, undefined, Phaser.BlendModes.NORMAL);
      pool.push(image);
    }
    return image.setTexture(key).setVisible(true);
  }
}
const lamps = new WeakMap<Phaser.GameObjects.Graphics, Lamps>();

// Where a shape puts the parts that keep their own color whatever lies behind
// them: a drawing under `g`, blended normally and cleared with it. `g` itself
// where it carries no lights.
export function inkUnder(g: Phaser.GameObjects.Graphics): Phaser.GameObjects.Graphics {
  return lamps.get(g)?.ink ?? g;
}

// Lights one texture on `g` for this frame, centred on a point at a size in
// pixels. False where `g` carries no lights, for the caller to draw a flat
// stand-in.
export function lightAt(
  g: Phaser.GameObjects.Graphics,
  key: string,
  color: number,
  x: number,
  y: number,
  w: number,
  h: number,
  alpha: number,
  angle = 0,
  kind: 'lit' | 'shade' = 'lit'
): boolean {
  const own = lamps.get(g);
  if (!own) return false;
  if (alpha <= 0.004 || w <= 0 || h <= 0) return true;
  own.take(kind, key).setPosition(x, y).setDisplaySize(w, h).setTint(color).setAlpha(Math.min(1, alpha)).setRotation(angle);
  return true;
}

// An image of one of art/fxTextures.ts's textures, off-screen until its
// effect positions it. Additive by default (light); a puff of
// smoke asks for NORMAL, a ground shadow for MULTIPLY.
// Every image and tile sprite is born far off-screen (FX_OFFSCREEN): an
// effect positions and sizes its objects from inside its counter tween, and
// a tween added this frame takes its first update on the next one, so an
// object born at the origin at its texture's full size would show there for
// one frame -- at zoom 1 the field's corner, but well inside a pulled-back
// camera's view (BattleScene's pullBack).
const FX_OFFSCREEN = -10000;

export function fxImage(
  scene: Phaser.Scene,
  depth: number,
  depthOffset: number,
  key: string,
  frame?: string,
  blend: Phaser.BlendModes = Phaser.BlendModes.ADD
): Phaser.GameObjects.Image {
  return fxPlace(scene.add.image(FX_OFFSCREEN, FX_OFFSCREEN, key, frame), depth, depthOffset, blend);
}

// A tile sprite of one of those textures, for something that scrolls (the
// turbulence running along a beam).
export function fxTileSprite(
  scene: Phaser.Scene,
  depth: number,
  depthOffset: number,
  key: string,
  width: number,
  height: number,
  blend: Phaser.BlendModes = Phaser.BlendModes.ADD
): Phaser.GameObjects.TileSprite {
  return fxPlace(scene.add.tileSprite(FX_OFFSCREEN, FX_OFFSCREEN, width, height, key), depth, depthOffset, blend);
}

// A particle emitter of one of those textures. Emitters here sit at the
// origin and never move: particles are emitted at explicit world points
// (emitParticleAt / explode / FxSpout), so a plume trailing a falling mass
// stays where it was left in the air rather than being dragged along with
// the emitter -- an emitter's particles live in its own local space.
export function fxEmitter(
  scene: Phaser.Scene,
  depth: number,
  depthOffset: number,
  key: string,
  config: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig,
  blend: Phaser.BlendModes = Phaser.BlendModes.ADD
): Phaser.GameObjects.Particles.ParticleEmitter {
  return fxPlace(scene.add.particles(0, 0, key, config), depth, depthOffset, blend);
}

// Ends an emitter's part in an effect without cutting off what it has
// already thrown: emission stops now and the emitter is destroyed once its
// longest-lived particle can have died. A preview's cancel destroys the
// emitter itself at once (it is tracked like every other object), and the
// timer then finds an already-destroyed object, which destroy() ignores.
export function fxRetire(scene: Phaser.Scene, depthOffset: number, emitter: Phaser.GameObjects.Particles.ParticleEmitter, afterMs: number) {
  emitter.stop();
  fxDelayedCall(scene, depthOffset, afterMs, () => emitter.destroy());
}

// A steady stream of particles from a moving point: call emit() every frame
// with the scene clock and it integrates the rate over the time elapsed, so
// the stream is the same density at any frame rate and a point that moves
// between frames leaves no gaps in what it trails.
export class FxSpout {
  private acc = 0;
  private last = -1;
  constructor(private readonly emitter: Phaser.GameObjects.Particles.ParticleEmitter) {}

  emit(now: number, x: number, y: number, perSecond: number) {
    const n = this.take(now, perSecond);
    if (n > 0) this.emitter.emitParticleAt(x, y, n);
  }

  // The same stream with each particle at a point of its own (a swarm
  // falling in from all around a core, dust rising off a whole floor).
  emitEach(now: number, perSecond: number, at: () => { x: number; y: number }) {
    const n = this.take(now, perSecond);
    for (let i = 0; i < n; i++) {
      const p = at();
      this.emitter.emitParticleAt(p.x, p.y, 1);
    }
  }

  // How many particles the elapsed time has earned at this rate.
  private take(now: number, perSecond: number): number {
    if (this.last < 0) this.last = now;
    const dt = Math.min(100, now - this.last);
    this.last = now;
    this.acc += (dt / 1000) * perSecond;
    const n = Math.floor(this.acc);
    if (n > 0) this.acc -= n;
    return n;
  }
}

// The counter tween every shape animates itself from. Cancelling stops these
// before their own onComplete runs, which is what keeps a multi-phase
// sequence (a meteor's summon -> charge -> impact -> aftermath) from
// spawning its next phase after the panel is gone.
export function fxCounter(scene: Phaser.Scene, depthOffset: number, config: Phaser.Types.Tweens.NumberTweenBuilderConfig): Phaser.Tweens.Tween {
  const tween = scene.tweens.addCounter(config);
  if (isPreview(depthOffset)) batchFor(depthOffset).tweens.push(tween);
  return tween;
}

// The stagger between a leveled move's repeats (art/attackEffects.ts), and
// an emitter's deferred teardown (fxRetire).
export function fxDelayedCall(scene: Phaser.Scene, depthOffset: number, delay: number, callback: () => void): Phaser.Time.TimerEvent {
  const timer = scene.time.delayedCall(delay, callback);
  if (isPreview(depthOffset)) batchFor(depthOffset).timers.push(timer);
  return timer;
}

// Drops what has already finished from a preview chain's batch: every loop of a
// demonstration adds its own objects, tweens and timers, and a panel can stay
// open on one move for as long as the player likes. Whatever is still in
// flight (smoke that outlasts the cycle it came from) stays tracked.
export function prunePreviewFx(depthOffset: number) {
  const batch = previewBatches.get(depthOffset);
  if (!batch) return;
  // A destroyed GameObject has lost its scene.
  batch.objects = batch.objects.filter((obj) => obj.scene);
  batch.tweens = batch.tweens.filter((tween) => !tween.isDestroyed());
  batch.timers = batch.timers.filter((timer) => !timer.hasDispatched);
}

// Wipes what one preview chain (by `depthOffset`) has in flight, or -- with
// no offset -- every chain's at once. Tweens stop first: a Phaser tween's
// stop() fires onStop, never onComplete, so no phase chained off an
// onComplete gets a chance to draw anything new after this returns. The
// one-chain form keeps that chain's clip registered: it is the restart path
// (moveEffectPreview.ts retargeting a chain to a different move), and the
// chain's next play lands on the same stage. The all-chains form is the
// teardown path and drops every clip with the objects.
export function cancelPreviewFx(depthOffset?: number) {
  if (depthOffset === undefined) {
    for (const offset of [...previewBatches.keys()]) cancelBatch(offset);
    for (const offset of [...previewClips.keys()]) clearPreviewClip(offset);
    return;
  }
  cancelBatch(depthOffset);
}

function cancelBatch(depthOffset: number) {
  const batch = previewBatches.get(depthOffset);
  if (!batch) return;
  for (const tween of batch.tweens) tween.stop();
  for (const timer of batch.timers) timer.remove(false);
  for (const obj of batch.objects) obj.destroy();
  previewBatches.delete(depthOffset);
}
