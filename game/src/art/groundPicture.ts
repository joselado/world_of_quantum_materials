import Phaser from 'phaser';
import { CANVAS_H } from '../config/screen';

// A painted picture that lies on the ground, seen in the perspective of the land. It is cut
// into strips across the view, each as wide as the ground is there, so that the far side of
// it is narrower than the near one. Under WebGL the strips go into the batch of the pipeline
// it is drawn with, together with the pictures round it, and under Canvas they are drawn
// one by one, in thin slices.

const { getTintAppendFloatAlpha } = Phaser.Renderer.WebGL.Utils;

// Each strip in so many pieces. The card stretches a picture straight over a triangle, and
// over the whole width of a strip its two triangles would not fit together.
const COLUMNS = 6;
// How high a slice of a strip is under Canvas, on the screen.
const SLICE_PX = 2;

export interface Strip {
  // Where the upper edge of the strip lies on the screen, and from where to where it runs.
  y: number;
  left: number;
  right: number;
  alpha: number;
}

type Pipeline = Phaser.Renderer.WebGL.Pipelines.MultiPipeline & {
  setGameObject(object: Phaser.GameObjects.GameObject): number;
};

export class GroundPicture extends Phaser.GameObjects.Image {
  // One more than there are strips, from the far edge to the near one. The picture is
  // divided evenly among them.
  readonly edges: Strip[];

  constructor(scene: Phaser.Scene, texture: string, strips: number) {
    super(scene, 0, 0, texture);
    this.edges = Array.from({ length: strips + 1 }, () => ({ y: 0, left: 0, right: 0, alpha: 0 }));
    scene.add.existing(this);
  }

  renderWebGL(renderer: Phaser.Renderer.WebGL.WebGLRenderer, src: this, camera: Phaser.Cameras.Scene2D.Camera, parentMatrix: Phaser.GameObjects.Components.TransformMatrix) {
    camera.addToRenderList(src);
    const { pipelines } = renderer;
    const pipeline = pipelines.set(this.pipeline, src) as unknown as Pipeline;
    const m = Phaser.GameObjects.GetCalcMatrix(src, camera, parentMatrix).calc;
    pipelines.preBatch(src);
    const unit = pipeline.setGameObject(src);
    const { edges } = this;
    const n = edges.length - 1;
    const clear = camera.alpha * this.alpha;
    const texture = this.frame.glTexture;
    for (let i = 0; i < n; i++) {
      const a = edges[i];
      const b = edges[i + 1];
      if ((a.alpha <= 0 && b.alpha <= 0) || a.y > CANVAS_H) continue;
      const far = getTintAppendFloatAlpha(0xffffff, clear * a.alpha);
      const near = getTintAppendFloatAlpha(0xffffff, clear * b.alpha);
      // The corners of the first piece on the screen, and the step to the next one.
      const wideA = (a.right - a.left) / COLUMNS;
      const wideB = (b.right - b.left) / COLUMNS;
      let ax = m.getX(a.left, a.y);
      let ay = m.getY(a.left, a.y);
      let bx = m.getX(b.left, b.y);
      let by = m.getY(b.left, b.y);
      for (let j = 0; j < COLUMNS; j++) {
        const cx = ax + m.a * wideA;
        const cy = ay + m.b * wideA;
        const dx = bx + m.a * wideB;
        const dy = by + m.b * wideB;
        pipeline.batchQuad(src, ax, ay, bx, by, dx, dy, cx, cy, j / COLUMNS, i / n, (j + 1) / COLUMNS, (i + 1) / n, far, far, near, near, 0, texture, unit);
        ax = cx;
        ay = cy;
        bx = dx;
        by = dy;
      }
    }
    pipelines.postBatch(src);
  }

  renderCanvas(renderer: Phaser.Renderer.Canvas.CanvasRenderer, src: this, camera: Phaser.Cameras.Scene2D.Camera, parentMatrix: Phaser.GameObjects.Components.TransformMatrix) {
    camera.addToRenderList(src);
    const ctx = renderer.currentContext;
    const m = Phaser.GameObjects.GetCalcMatrix(src, camera, parentMatrix).calc;
    const image = this.frame.source.image as HTMLCanvasElement;
    const { edges } = this;
    const n = edges.length - 1;
    ctx.save();
    ctx.setTransform(m.a, m.b, m.c, m.d, m.e, m.f);
    for (let i = 0; i < n; i++) {
      const [a, b] = [edges[i], edges[i + 1]];
      const alpha = camera.alpha * this.alpha * ((a.alpha + b.alpha) / 2);
      if (alpha <= 0 || b.y <= a.y) continue;
      ctx.globalAlpha = alpha;
      // Thin slices, so that the sides of the picture have no steps.
      const slices = Math.ceil((b.y - a.y) / SLICE_PX);
      const [high, tall] = [image.height / n / slices, (b.y - a.y) / slices];
      for (let k = 0; k < slices && a.y + k * tall < CANVAS_H; k++) {
        const t = (k + 0.5) / slices;
        const [left, right] = [a.left + t * (b.left - a.left), a.right + t * (b.right - a.right)];
        ctx.drawImage(image, 0, (i * slices + k) * high, image.width, high, left, a.y + k * tall, right - left, tall + 0.3);
      }
    }
    ctx.restore();
  }
}
