import Phaser from 'phaser';
import { blend } from './colors';
import { AURA_DARK, AURA_LIGHT } from './golem/aura';
import { ensureFxTextures, FX_TEX } from './fxTextures';

// The dark field of the golems (art/golem/aura.ts) with no body of shards to
// hold: a cloud of smoke with a violet edge, which stands around World 10's
// second form (art/modelOfYou.ts) and is all the body the third one has
// (art/quantumAdapted.ts). Plain images rather than an emitter, so that
// things can be drawn over it inside one container (see quantumAdapted.ts on
// emitters), each coming up, turning and going at its own place.

const SMOKE_PX = 128;

export interface DarkCloud {
  parts: Phaser.GameObjects.Container;
  /** The colour of the smoke to come; what is in the air keeps its own. */
  retint: (c: number) => void;
}

export function makeDarkCloud(
  scene: Phaser.Scene,
  o: { rx: number; ry: number; puff: number; count: number; tint?: number; inner?: number }
): DarkCloud {
  ensureFxTextures(scene);
  const parts = scene.add.container(0, 0);
  let tint = o.tint ?? AURA_DARK;
  const k = o.puff / SMOKE_PX;
  // Spread evenly over the ellipse by the golden angle, or over the ring of
  // it outside `inner`. The first of them are the violet edge, behind the
  // rest and a little further out.
  const edge = Math.round(o.count / 3);
  const inner = (o.inner ?? 0) ** 2;
  const puffs = Array.from({ length: edge + o.count }, (_, n) => {
    const violet = n < edge;
    const [i, of] = violet ? [n, edge] : [n - edge, o.count];
    const out = violet ? 1.12 : Math.sqrt(inner + (1 - inner) * ((i + 0.5) / of));
    const turn = violet ? (i / of) * Math.PI * 2 : i * 2.4;
    const img = scene.add.image(Math.cos(turn) * out * o.rx, Math.sin(turn) * out * o.ry, FX_TEX.smoke).setAlpha(0);
    parts.add(img);
    return { img, violet, spin: n * 67, lasts: 2600 + (n % 5) * 340, phase: (n * 0.618) % 1, life: -1 };
  });
  const step = () => {
    for (const p of puffs) {
      const age = scene.time.now / p.lasts + p.phase;
      const t = age % 1;
      if (Math.floor(age) !== p.life) {
        p.life = Math.floor(age);
        p.img.setTint(p.violet ? blend(tint, AURA_LIGHT, 0.6) : tint);
      }
      p.img.setAlpha(Math.sin(Math.PI * t) * (p.violet ? 0.75 : 1));
      p.img.setScale(k * (0.65 + 0.5 * t)).setAngle(p.spin + (p.spin % 2 ? 50 : -50) * t);
    }
  };
  step();
  scene.events.on(Phaser.Scenes.Events.UPDATE, step);
  parts.once(Phaser.GameObjects.Events.DESTROY, () => scene.events.off(Phaser.Scenes.Events.UPDATE, step));
  return { parts, retint: (c) => (tint = c) };
}
