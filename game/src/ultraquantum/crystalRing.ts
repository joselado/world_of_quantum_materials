import type Phaser from 'phaser';
import { hex } from '../art/labRoom';
import { GUEST } from '../art/crystals';
import { keepPicture } from '../art/keptPictures';
import { addPaintedTexture } from '../art/paintedTexture';
import { getPlayerDopantLook, getPlayerMaterial } from '../data/materials';
import { wearsAura } from './aura';
import { hasQuantumImpurity, isQuantumCrystal } from './progress';
import { flameOf } from './whirl';

// The sign of a crystal in ultraquantum form: one thin ring of light around its middle, in the
// colour of its flame with a white core, which passes behind it and in front of it. It
// stays where it is and only breathes, and it goes while the whirl of the ultraquantum state is
// there. An impurity in ultraquantum form has a small one of its own.
//
// It is painted once per colour, and a ring on the screen is two images of that picture.
// It is painted and not only added light, so that it shows on snow too.

// The picture, with the two halves one over the other, and the ring in it.
const [W, H, RX, RY] = [512, 128, 226, 50];
const KEY = 'crystal-ring';
// How wide the ring is for a crystal of size 1, and how far it leans, so that it is not
// taken for a circle on the ground.
const WIDE = 1.12;
const LEAN = -0.16;
const BREATH = { from: 0.55, to: 0.95 };
const BREATH_MS = 2600;

type Registry = Pick<Phaser.Data.DataManager, 'get'>;

export interface CrystalRing {
  setVisible(on: boolean): void;
}

function pictureOf(textures: Phaser.Textures.TextureManager, color: number): string {
  const key = `${KEY}-${color.toString(16)}`;
  keepPicture(key, key);
  if (textures.exists(key)) return key;
  const texture = addPaintedTexture(textures, key, W, H, (ctx) => {
    const stroke = (width: number, style: string) => {
      ctx.lineWidth = width;
      ctx.strokeStyle = style;
      ctx.beginPath();
      ctx.ellipse(W / 2, H / 2, RX, RY, 0, 0, 2 * Math.PI);
      ctx.stroke();
    };
    ctx.globalAlpha = 0.16;
    for (const width of [26, 19, 13]) stroke(width, hex(color));
    ctx.globalAlpha = 1;
    stroke(8, hex(color));
    stroke(3.2, '#ffffff');
  }, { mips: true });
  texture.add('back', 0, 0, 0, W, H / 2);
  texture.add('front', 0, 0, H / 2, W, H / 2);
  return key;
}

// Puts the ring around a crystal of this size, or around the guest in it.
export function addCrystalRing(scene: Phaser.Scene, crystal: Phaser.GameObjects.Container, color: number, size: number, guest?: Phaser.GameObjects.Image): CrystalRing {
  const key = pictureOf(scene.textures, flameOf(color));
  const { x, y } = guest ?? { x: 0, y: 0 };
  const halves = (['back', 'front'] as const).map((frame, i) =>
    scene.add.image(x, y, key, frame).setOrigin(0.5, 1 - i).setScale((WIDE * size) / RX).setRotation(LEAN).setAlpha(BREATH.from)
  );
  crystal.addAt(halves[0], guest ? crystal.getIndex(guest) : 0);
  crystal.add(halves[1]);
  scene.tweens.add({ targets: halves, alpha: BREATH.to, duration: BREATH_MS, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  return { setVisible: (on) => halves.forEach((half) => half.setVisible(on)) };
}

// The one around the guest that is doped into a crystal of this size.
export function addGuestRing(scene: Phaser.Scene, crystal: Phaser.GameObjects.Container, color: number, size: number): CrystalRing | null {
  const guest = crystal.getByName(GUEST) as Phaser.GameObjects.Image | null;
  return guest && addCrystalRing(scene, crystal, color, GUEST_ROOM * size, guest);
}
// A guest is this large in its host (art/crystals.ts), with a little room around it.
const GUEST_ROOM = 0.4;

// What the player's own crystal shows, wherever it stands.
export function addFormRings(scene: Phaser.Scene, crystal: Phaser.GameObjects.Container, registry: Registry, size: number): CrystalRing[] {
  if (wearsAura(registry)) return [];
  const guest = hasQuantumImpurity(registry) ? getPlayerDopantLook(registry) : undefined;
  return [
    isQuantumCrystal(registry) ? addCrystalRing(scene, crystal, getPlayerMaterial(registry).color, size) : null,
    guest ? addGuestRing(scene, crystal, guest.color, size) : null,
  ].filter((ring) => ring !== null);
}
