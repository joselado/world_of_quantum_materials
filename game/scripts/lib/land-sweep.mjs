// Runs in the page. Walks the camera of the Overworld on its way from the entrance to the
// pass in steps far below a tile, on a clock that stands still and with the loop stepped by
// hand, and looks for what changes from one frame to the next: a stone that gets another
// shape at a distance, a tree that is there all at once. What only comes nearer moves a
// little on every frame and as much on the next one, so whatever changes much more than on
// the frames beside it is a pop.
//
// The picture is cut into squares of 8 pixels, as they are at a display scale of 1. The change of a square on one frame is held
// against its change on the two frames before and the two after, and what is over that is
// the pop, in pixels of full change.
//
// Leaves `window.__way` and gives back the length of the way in tiles. The loop stays asleep.
export function landSweep() {
  const g = window.__game;
  const s = g.scene.getScene('Overworld');
  s.tweens.pauseAll();
  s.time.paused = true;
  g.loop.sleep();
  // The shortest way from the entrance to the pass, straight on where it can.
  const { walkable: ok, playerTile: a, goalTile: b } = s;
  const [CW, CH] = [g.canvas.width, g.canvas.height];
  // The display scale: a square is as large in the world on every one, and so is a pop.
  const scale = Math.max(1, Math.round(CW / 854));
  const B = 8 * scale;
  const [bw, bh] = [Math.ceil(CW / B), Math.ceil(CH / B)];
  const W = ok[0].length;
  const from = new Map([[a.y * W + a.x, -1]]);
  const queue = [[a.x, a.y]];
  while (queue.length) {
    const [x, y] = queue.shift();
    if (x === b.x && y === b.y) break;
    for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) {
      const [nx, ny] = [x + dx, y + dy];
      if (!ok[ny]?.[nx] || from.has(ny * W + nx)) continue;
      from.set(ny * W + nx, y * W + x);
      queue.push([nx, ny]);
    }
  }
  const way = [];
  for (let k = b.y * W + b.x; k >= 0; k = from.get(k) ?? -1) way.unshift({ x: k % W, y: Math.floor(k / W) });
  // Only the land and what lies on it. The player's crystal stands still on the screen, and
  // a name goes from one whole pixel to the next.
  const named = (o) => o.type === 'Text' || (o.list ?? []).some(named);
  const hide = () => s.cameras.main.ignore(s.children.list.filter((o) => o === s.player || named(o)));
  window.__way = {
    way,
    draw(t) {
      const i = Math.min(way.length - 2, Math.floor(t));
      const f = t - i;
      s.camPos.x = way[i].x + (way[i + 1].x - way[i].x) * f;
      s.camPos.y = way[i].y + (way[i + 1].y - way[i].y) * f;
      // As in a real step, the player's tile is the one being stepped onto.
      s.playerTile = { ...way[f > 0 ? i + 1 : i] };
      s.stepTarget = null;
      s.moving = false;
      // A name can be made on the way.
      hide();
      g.loop.step(5000000);
      const { gl, canvas } = { gl: g.renderer.gl, canvas: g.canvas };
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      const px = new Uint8Array(canvas.width * canvas.height * 4);
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return px;
    },
    // The change of each square between two frames, in levels a pixel.
    change(p, q) {
      const out = new Float32Array(bw * bh);
      for (let y = 0; y < CH; y++) {
        const row = Math.floor((CH - 1 - y) / B) * bw;
        for (let x = 0, k = y * CW * 4; x < CW; x++, k += 4) out[row + Math.floor(x / B)] += Math.abs(p[k] - q[k]) + Math.abs(p[k + 1] - q[k + 1]) + Math.abs(p[k + 2] - q[k + 2]);
      }
      for (let i = 0; i < out.length; i++) out[i] /= 3 * B * B;
      return out;
    },
    // What every square of change `i` has over its neighbours in time.
    judge(all, i) {
      let [sum, worst, at] = [0, 0, 0];
      const now = all[i];
      const near = [i - 2, i - 1, i + 1, i + 2].map((k) => all[k]).filter(Boolean);
      for (let b = 0; b < now.length; b++) {
        let usual = 0;
        for (const o of near) usual = Math.max(usual, o[b]);
        const over = now[b] - 1.5 * usual - 1.5;
        if (over <= 0) continue;
        sum += over;
        if (over > worst) [worst, at] = [over, b];
      }
      return { pop: Math.round((sum * 64) / 255), worst: Math.round(worst), x: (at % bw) * B + 4, y: Math.floor(at / bw) * B + 4 };
    },
    // A strip of crops for the eye, 3 times as large: before, after and the difference.
    picture(frames, cx, cy) {
      const [w, h, k] = [200, 110, 3];
      const x0 = Math.max(0, Math.min(CW - w, cx - w / 2));
      const y0 = Math.max(0, Math.min(CH - h, cy - h / 2));
      const c = document.createElement('canvas');
      [c.width, c.height] = [(w * k + 6) * (frames.length + 1), h * k];
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      const show = (at, color) => {
        const one = document.createElement('canvas');
        [one.width, one.height] = [w, h];
        const image = new ImageData(w, h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const p = ((CH - 1 - y - y0) * CW + x + x0) * 4;
          const o = (y * w + x) * 4;
          for (let j = 0; j < 3; j++) image.data[o + j] = color(p + j);
          image.data[o + 3] = 255;
        }
        one.getContext('2d').putImageData(image, 0, 0);
        ctx.drawImage(one, at * (w * k + 6), 0, w * k, h * k);
      };
      frames.forEach((px, i) => show(i, (p) => px[p]));
      const [a, b] = [frames[frames.length - 2], frames[frames.length - 1]];
      show(frames.length, (p) => Math.min(255, 3 * Math.abs(a[p] - b[p])));
      return c.toDataURL('image/png').split(',')[1];
    },
    // Walks from the place `from` in `n` steps, and judges the ones with two others on both
    // sides of them. Held against one side alone, the first and the last ones give a large leaf
    // near the camera for a pop, whose edge has only gone on by a pixel.
    sweep(from, n, step) {
      const all = [];
      // The first frame of a place builds its land.
      this.draw(from);
      let before = this.draw(from);
      for (let i = 1; i <= n; i++) {
        const now = this.draw(from + i * step);
        all.push(this.change(before, now));
        before = now;
      }
      return all.map((_, i) => ({ t: from + (i + 1) * step, ...this.judge(all, i) })).slice(2, -2);
    },
    // The same for a stone of 12 by 8 pixels that is there from one frame on, which the
    // sweep has to see.
    control(from) {
      const f = [0, 0.01, 0.02, 0.03, 0.04, 0.05].map((d) => this.draw(from + d));
      const [at, up, wide, high] = [420, 300, 12, 8].map((v) => v * scale);
      for (const px of f.slice(3)) for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) {
        const k = ((CH - up - y) * CW + at + x) * 4;
        for (let j = 0; j < 3; j++) px[k + j] = px[k + j] > 127 ? 0 : 255;
      }
      return this.judge(f.slice(1).map((px, i) => this.change(f[i], px)), 2).pop;
    },
  };
  return way.length;
}
