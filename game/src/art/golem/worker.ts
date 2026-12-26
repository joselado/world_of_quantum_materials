import type { GolemLook } from './looks';
import { sculptGolem } from './sculpt';

// Sculpts away from the frame loop: a golem at a display's full resolution is
// some half a second of arithmetic, and no frame has that to spare.
export interface SculptJob {
  id: number;
  look: GolemLook;
  texels: number;
}

self.onmessage = ({ data }: MessageEvent<SculptJob>) => {
  const parts = sculptGolem(data.look, data.texels);
  self.postMessage({ id: data.id, parts }, { transfer: parts.flatMap((p) => [p.base.buffer, p.glow.buffer]) });
};
