import Phaser from 'phaser';
import { addPainting } from '../scenes/overworld/farLand';

// The door of light behind the last pass of World 10. The road runs into it. It is
// two paintings: an arch of white light with the rings of its interference around it,
// and the glow that goes from it over the road, which slowly breathes.
const W = 760;
const H = 720;
const GROUND = 500;
// The half of the arch's width, and the height at which it begins to close.
const HALF = 78;
const SHOULDER = 190;
const RINGS = 5;
const RING_GAP = 30;
const BREATH_MS = 5200;

type Ctx = CanvasRenderingContext2D;

// The outline of the arch, `by` further out on every side.
function arch(ctx: Ctx, by: number) {
  const r = HALF + by;
  ctx.beginPath();
  ctx.moveTo(-r, 0);
  ctx.lineTo(-r, -SHOULDER);
  ctx.arc(0, -SHOULDER, r, Math.PI, 2 * Math.PI);
  ctx.lineTo(r, 0);
}

function oval(ctx: Ctx, rx: number, ry: number, stops: [number, string][]) {
  ctx.save();
  ctx.scale(rx, ry);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  for (const [at, color] of stops) g.addColorStop(at, color);
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

// The road from the door toward the player, and the air around its foot.
function paintGlow(ctx: Ctx) {
  ctx.translate(W / 2, GROUND);
  oval(ctx, W * 0.42, H - GROUND, [[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,0.9)'], [0.65, 'rgba(255,255,255,0.4)'], [1, 'rgba(255,255,255,0)']]);
  ctx.translate(0, -SHOULDER * 0.8);
  oval(ctx, W * 0.42, GROUND * 0.68, [[0, 'rgba(255,255,255,0.9)'], [0.4, 'rgba(255,255,255,0.5)'], [1, 'rgba(255,255,255,0)']]);
}

function paintArch(ctx: Ctx) {
  ctx.translate(W / 2, GROUND);
  // A deeper light behind, so that the white of the door shows on the white land.
  ctx.save();
  ctx.translate(0, -SHOULDER * 0.9);
  oval(ctx, W * 0.49, GROUND * 0.62, [[0, 'rgba(112,96,232,0.75)'], [0.45, 'rgba(132,120,240,0.6)'], [0.75, 'rgba(170,160,250,0.25)'], [1, 'rgba(200,195,255,0)']]);
  ctx.restore();
  for (let i = RINGS; i > 0; i--) {
    arch(ctx, i * RING_GAP);
    const fade = 1 - i / (RINGS + 1);
    for (const [width, alpha] of [[16, 0.12], [9, 0.22], [3.5, 0.5]]) {
      ctx.lineWidth = width;
      ctx.strokeStyle = `rgba(${i % 2 ? '255,255,255' : '214,232,255'},${alpha * (0.35 + 0.65 * fade)})`;
      ctx.stroke();
    }
  }
  // The rings end softly on the ground.
  ctx.globalCompositeOperation = 'destination-out';
  const fade = ctx.createLinearGradient(0, -SHOULDER * 0.95, 0, 0);
  fade.addColorStop(0, 'rgba(0,0,0,0)');
  fade.addColorStop(1, 'rgba(0,0,0,1)');
  ctx.fillStyle = fade;
  ctx.fillRect(-W / 2, -SHOULDER, W, SHOULDER + H - GROUND);
  ctx.globalCompositeOperation = 'source-over';
  for (const [by, alpha] of [[34, 0.08], [26, 0.12], [18, 0.18], [11, 0.28], [5, 0.5], [0, 1]]) {
    arch(ctx, by);
    ctx.fillStyle = `rgba(255,255,255,${alpha})`;
    ctx.fill();
  }
  // The white of the door goes over into the road.
  oval(ctx, HALF * 2.1, 70, [[0, 'rgba(255,255,255,1)'], [0.45, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']]);
}

export function makeLightDoor(scene: Phaser.Scene): Phaser.GameObjects.Container {
  const place = (image: Phaser.GameObjects.Image) => image.setOrigin(0.5, GROUND / H).setPosition(0, 0);
  const door = place(addPainting(scene, 'light-door', W, H, paintArch));
  const glow = place(addPainting(scene, 'light-door-glow', W, H, paintGlow));
  scene.tweens.add({ targets: glow, alpha: { from: 0.7, to: 1 }, duration: BREATH_MS, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  return scene.add.container(0, 0, [door, glow]);
}
