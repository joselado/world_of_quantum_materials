import Phaser from 'phaser';
import { killTweensDeep } from '../crystals';
import { edition } from '../../data/edition';
import { displayScale, repaintWhenSharper } from '../displayScale';
import { addPaintedTexture } from '../paintedTexture';
import { keepPicture } from '../keptPictures';
import { css, type Ctx, type Pt } from './light';

// What the ten avatar builders share: the painted layers of a figure as
// textures, and the slow life of something that floats. The painting itself,
// and everything that moves for a physical reason, is each guardian's own.

// The part of a figure's own space a layer covers, in units of the builder's
// scale. The reach the portrait column is sized by (scenes/panels/
// guardianHeader.ts) lies inside it.
const BOX = { x: -40, y: -45, size: 80 };
// The box of a small thing that is carried about, centred on the point it is
// painted around: a quarter of BOX across, so that its texels are the ones a
// whole layer has, and a sixteenth of the pixels to blend on every frame.
const SPOT = BOX.size / 4;
// The dark edge under a body's lines, in units, and how dark.
const EDGE = 0.6;
const EDGE_ALPHA = 0.8;

// Paints with one unit as one unit, on a canvas of `px` pixels a side.
function onUnits(ctx: Ctx, px: number, box: typeof BOX, paint: (ctx: Ctx) => void) {
  ctx.save();
  ctx.scale(px / box.size, px / box.size);
  ctx.translate(-box.x, -box.y);
  paint(ctx);
  ctx.restore();
}

export interface LayerOptions {
  // A body: it dissolves from `fade[0]` down to `fade[1]`, if it does, and its
  // lines get the thin dark edge that keeps them readable on a pale ground.
  body?: { fade?: [number, number]; edge: number };
  additive?: boolean;
  // Only soft lights, which look the same painted at half the size.
  soft?: boolean;
  // A small thing painted around this point, within SPOT / 2 of it. Multiples
  // of 5 units fall on whole texels at every size.
  spot?: Pt;
}

// One painted layer, as an image whose own (0, 0) is the figure's. Painted
// once for a size and kept: the Lab, the panel and the road each show a
// guardian at their own scale, and a texture close to that size is both the
// sharpest and the cheapest.
export function paintedLayer(scene: Phaser.Scene, name: string, scale: number, paint: (ctx: Ctx) => void, { body, additive, soft, spot }: LayerOptions = {}): Phaser.GameObjects.Image {
  const box = spot ? { x: spot.x - SPOT / 2, y: spot.y - SPOT / 2, size: SPOT } : BOX;
  const image = scene.add.image(0, 0, '__DEFAULT');
  const show = () => {
    const wanted = BOX.size * scale * Math.max(1, displayScale());
    const px = (Math.min(512, Math.max(64, 2 ** Math.ceil(Math.log2(wanted * 0.9)))) / (soft ? 2 : 1) * box.size) / BOX.size;
    const key = `guardian-${name}-${px}`;
    keepPicture(key, key);
    const make = () =>
      addPaintedTexture(
        scene.textures,
        key,
        px,
        px,
        (ctx) => {
          if (!body) return onUnits(ctx, px, box, paint);
          const figure = document.createElement('canvas');
          figure.width = figure.height = px;
          const on = figure.getContext('2d')!;
          onUnits(on, px, box, paint);
          // The edge follows the lines and not the soft light around them, which
          // it would turn into a dark one: the faint parts of the figure are
          // taken out of what it is made from.
          const lines = document.createElement('canvas');
          lines.width = lines.height = px;
          const strong = lines.getContext('2d')!;
          strong.drawImage(figure, 0, 0);
          strong.globalCompositeOperation = 'destination-in';
          for (let i = 0; i < 3; i++) strong.drawImage(figure, 0, 0);
          const r = Math.max(0.7, (EDGE * px) / box.size);
          for (let i = 0; i < 12; i++) ctx.drawImage(lines, r * Math.cos((i * Math.PI) / 6), r * Math.sin((i * Math.PI) / 6));
          ctx.globalCompositeOperation = 'source-in';
          ctx.fillStyle = css(body.edge, EDGE_ALPHA);
          ctx.fillRect(0, 0, px, px);
          ctx.globalCompositeOperation = 'source-over';
          ctx.drawImage(figure, 0, 0);
          const fade = body.fade;
          if (fade) onUnits(ctx, px, box, (c) => {
            const g = c.createLinearGradient(0, fade[0], 0, fade[1]);
            for (const [t, a] of [[0, 0], [0.45, 0.35], [0.8, 0.86], [1, 1]]) g.addColorStop(t, `rgba(0,0,0,${a})`);
            c.globalCompositeOperation = 'destination-out';
            c.fillStyle = g;
            c.fillRect(box.x, fade[0], box.size, box.size);
          });
        },
        { mips: true }
      );
    if (!scene.textures.exists(key)) {
      // A figure built only for its layers: they are painted in their turn.
      if (asked) return void asked.push(() => scene.textures.exists(key) || make());
      make();
    }
    image.setTexture(key).setOrigin(-box.x / box.size, -box.y / box.size).setScale((box.size * scale) / px);
  };
  show();
  repaintWhenSharper(image, show);
  if (additive) image.setBlendMode(Phaser.BlendModes.ADD);
  return image;
}

// Has the layers of the figures painted before they are needed, one of them in
// a frame. `next` hands over the figures one after another, built at the size
// they will be shown at, and undefined after the last.
let asked: (() => void)[] | null = null;

// A figure whose layers are painted at once also while others only ask for theirs, for
// one that is read right away.
export function paintedNow<T>(build: () => T): T {
  const waiting = asked;
  asked = null;
  try {
    return build();
  } finally {
    asked = waiting;
  }
}

export function paintFiguresAhead(scene: Phaser.Scene, next: () => ((scene: Phaser.Scene) => Phaser.GameObjects.Container) | undefined) {
  const layers: (() => void)[] = [];
  const paint = () => {
    const layer = layers.shift();
    if (layer) return layer();
    const build = next();
    if (!build) return void scene.events.off(Phaser.Scenes.Events.UPDATE, paint);
    asked = layers;
    const figure = build(scene);
    asked = null;
    killTweensDeep(scene, figure);
    figure.destroy(true);
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, paint);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.events.off(Phaser.Scenes.Events.UPDATE, paint));
}

// A layer that has to turn about a point of the figure: the image inside a
// container that stands there.
export function pivot(scene: Phaser.Scene, scale: number, x: number, y: number, image: Phaser.GameObjects.Image): Phaser.GameObjects.Container {
  const hub = scene.add.container(x * scale, y * scale);
  image.setPosition(-x * scale, -y * scale);
  hub.add(image);
  return hub;
}

export const turn = (scene: Phaser.Scene, target: Phaser.GameObjects.GameObject, duration: number, sense = 1) =>
  scene.tweens.add({ targets: target, angle: 360 * sense, duration, repeat: -1, ease: 'Linear' });

export const breathe = (scene: Phaser.Scene, target: Phaser.GameObjects.GameObject, props: Record<string, { from: number; to: number }>, duration: number, delay = 0) =>
  scene.tweens.add({ targets: target, ...props, duration, delay, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

// Something that runs from 0 to `end` again and again and is drawn from where
// it stands. The value is kept on the object it moves and the tween targets
// that object, so whatever parks or kills the tweens of an avatar out of sight
// (crystals.ts's setTweensPausedDeep, killTweensDeep) finds this one too.
export function run(scene: Phaser.Scene, owner: Phaser.GameObjects.GameObject, end: number, duration: number, show: (at: number) => void) {
  const clock = Object.assign(owner, { way: 0 });
  show(0);
  const tween = scene.tweens.add({ targets: clock, way: end, duration, repeat: -1, ease: 'Linear', onUpdate: () => clock.active && show(clock.way) });
  owner.once('destroy', () => tween.remove());
}

// Images carried along a path of the figure for ever, evenly spaced on it: `at`
// gives the place, and if wanted the light, at 0..1 of the way.
export function carry(scene: Phaser.Scene, images: Phaser.GameObjects.Image[], scale: number, duration: number, at: (u: number) => Pt & { alpha?: number }) {
  run(scene, images[0], 1, duration, (way) =>
    images.forEach((image, i) => {
      if (!image.active) return;
      const p = at((way + i / images.length) % 1);
      image.setPosition(p.x * scale, p.y * scale);
      if (p.alpha !== undefined) image.setAlpha(p.alpha);
    })
  );
}

// A guardian as it stands in this run: in its ultraquantum form once it has one.
export type AvatarBuilder = (scene: Phaser.Scene, scale?: number) => Phaser.GameObjects.Container;
export const guardianFigure = (scene: Phaser.Scene, avatar: AvatarBuilder, scale?: number) => edition()?.guardianForm(scene, avatar, scale) ?? avatar(scene, scale);

// The two containers every avatar is made of: the outer one the caller moves,
// and inside it one that sways a little, so that neither fights the other.
export function floating(scene: Phaser.Scene, sway = 1.6, duration = 2800) {
  const outer = scene.add.container(0, 0);
  const inner = scene.add.container(0, 0);
  outer.add(inner);
  breathe(scene, inner, { angle: { from: -sway, to: sway } }, duration);
  return { outer, inner };
}
