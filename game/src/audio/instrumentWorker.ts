// The worker side of sampleBank.ts. A few of them synthesize the zones they are
// asked for, one at a time in the order asked, and hand each back without copying
// it. One more is given every zone and mixes the scores from them (mixer.ts). They
// are the same script, so that it is in the bundle once.
import type { ModernScore } from './arranger';
import { INSTRUMENTS } from './instruments';
import type { InstrumentId, Zone } from './instruments';
import { Mixer } from './mixer';
import type { Stems } from './mixer';

export type Order =
  | { do: 'make'; inst: InstrumentId; zone: number }
  | { do: 'keep'; key: string; made: Zone }
  | { do: 'drop'; keys: string[] }
  | { do: 'open'; id: number; score: ModernScore; rate: number; fromBeat: number }
  | { do: 'read'; id: number; frames: number }
  | { do: 'close'; id: number };

export type Answer = { inst: InstrumentId; zone: number; made: Zone } | { id: number; stems: Stems };

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<Order>) => void) | null;
  postMessage: (message: Answer, transfer: Transferable[]) => void;
};

const mixer = new Mixer();

scope.onmessage = ({ data: order }) => {
  if (order.do === 'make') {
    const { inst, zone } = order;
    const made = INSTRUMENTS[inst].render(zone);
    scope.postMessage({ inst, zone, made }, made.channels.map((c) => c.buffer));
  } else if (order.do === 'keep') mixer.keep(order.key, order.made);
  else if (order.do === 'drop') mixer.drop(order.keys);
  else if (order.do === 'open') mixer.open(order.id, order.score, order.rate, order.fromBeat);
  else if (order.do === 'close') mixer.close(order.id);
  else {
    const stems = mixer.read(order.id, order.frames);
    scope.postMessage({ id: order.id, stems }, stems.map((c) => c.buffer));
  }
};
