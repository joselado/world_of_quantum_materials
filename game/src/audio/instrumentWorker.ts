// The worker side of sampleBank.ts: synthesizes the zones it is asked for,
// one at a time in the order asked, and hands each back without copying it.
import { INSTRUMENTS } from './instruments';
import type { InstrumentId } from './instruments';

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<{ inst: InstrumentId; zone: number }>) => void) | null;
  postMessage: (message: unknown, transfer: Transferable[]) => void;
};

scope.onmessage = ({ data: { inst, zone } }) => {
  const made = INSTRUMENTS[inst].render(zone);
  scope.postMessage({ inst, zone, made }, made.channels.map((c) => c.buffer));
};
