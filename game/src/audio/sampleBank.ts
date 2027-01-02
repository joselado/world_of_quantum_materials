// The Modern orchestra behind the scenes, and how it plays without the game feeling
// it. A few workers synthesize the samples (instruments.ts), one more holds them and
// mixes the scores from them (mixer.ts), and what comes back here is sound that is
// ready to be played. A zone is made the first time a score needs it and kept, since
// the scores share their orchestra.
import type { ModernScore } from './arranger';
import { INSTRUMENTS } from './instruments';
import type { InstrumentId, Zone } from './instruments';
import type { Answer, Order } from './instrumentWorker';
import InstrumentWorker from './instrumentWorker?worker&inline';
import { Mixer, STEMS } from './mixer';
import type { Stems } from './mixer';

export interface ZoneRequest {
  inst: InstrumentId;
  zone: number;
}

// A chunk of a score, a stereo buffer for each of STEMS.
export type Chunk = AudioBuffer[];

const keyOf = (inst: InstrumentId, zone: number) => `${inst}:${zone}`;

// One score being mixed, from the beat it was opened at and round its loop. It is
// asked for in chunks and pours them out in the order asked. What has come before
// there is somebody to pour it to is kept, so a score can be opened ahead. A chunk is
// made into buffers as it comes, and not in the frame a score begins in.
export class StemStream {
  asked = 0; // frames
  // Nothing more will come, because what was mixing it is gone.
  lost = false;
  private come = 0; // frames
  private there: Chunk[] = [];
  private sink: ((chunk: Chunk) => void) | null = null;
  private waiting: (() => void)[] = [];

  constructor(
    private order: (order: Order) => void,
    private id: number,
    readonly rate: number
  ) {}

  // Whether all that was asked for is there. A score that begins with less in hand
  // falls silent when the main thread stalls right after.
  get ready(): boolean {
    return !this.lost && this.come >= this.asked;
  }

  // Resolves when it is ready or lost.
  async settled(): Promise<void> {
    if (!this.ready && !this.lost) await new Promise<void>((resolve) => this.waiting.push(resolve));
  }

  lose() {
    this.lost = true;
    for (const go of this.waiting.splice(0)) go();
  }

  ask(frames: number) {
    this.asked += frames;
    this.order({ do: 'read', id: this.id, frames });
  }

  receive(stems: Stems) {
    const chunk = STEMS.map((_, i) => {
      const buffer = new AudioBuffer({ length: stems[0].length, numberOfChannels: 2, sampleRate: this.rate });
      buffer.copyToChannel(stems[2 * i], 0);
      buffer.copyToChannel(stems[2 * i + 1], 1);
      return buffer;
    });
    if (this.sink) this.sink(chunk);
    else this.there.push(chunk);
    this.come += stems[0].length;
    if (this.ready) for (const go of this.waiting.splice(0)) go();
  }

  pour(sink: (chunk: Chunk) => void) {
    this.sink = sink;
    for (const chunk of this.there.splice(0)) sink(chunk);
  }

  close() {
    this.order({ do: 'close', id: this.id });
  }
}

// How many workers make samples at once. They share the processor with the picture, so a
// small one gets fewer: the music begins a moment later there, and the frames keep their time.
const crewSize = () => Math.max(1, Math.min(3, Math.floor((navigator.hardwareConcurrency || 2) / 2) - 1));

// A worker that fails is hired again, and after so many failures the main thread does
// the work.
const FAILURES = 2;

class SampleBank {
  // Told when every sample and every stream is gone. What is playing has to be asked
  // for again.
  onLost = () => {};
  private failures = 0;
  private made = new Set<string>();
  private pending = new Map<string, { promise: Promise<void>; done: () => void; request: ZoneRequest }>();
  private makers: Worker[] | null = null;
  private mixer: Worker | null = null;
  // The makers with nothing to do, and the zones nobody makes yet: those a piece is waiting
  // for, and those of a piece that may come next. A maker holds one zone at a time, so what
  // becomes urgent overtakes the rest.
  private idle: Worker[] = [];
  private urgent: ZoneRequest[] = [];
  private ahead: ZoneRequest[] = [];
  private streams = new Map<number, StemStream>();
  private streamId = 0;
  // Set where the workers fail or the browser refuses them. The zones are then made
  // here, one to a task, so the page still draws between them, and so are the chunks.
  private here: Mixer | null = null;
  private makingHere = false;

  has(requests: ZoneRequest[]): boolean {
    return requests.every(({ inst, zone }) => this.made.has(keyOf(inst, zone)));
  }

  // Resolves when every zone asked for can be played. With `ahead` no piece is waiting for
  // them yet, and one worker makes them, after everything that is urgent.
  async load(requests: ZoneRequest[], ahead = false): Promise<void> {
    let failures;
    do {
      failures = this.failures;
      await Promise.all(requests.map((request) => this.make(request, ahead)));
    } while (failures !== this.failures);
  }

  // Lets go of every sample but these, so that a long session holds the
  // orchestra of the world it is in and not of all the worlds it has been in.
  // A note already sounding keeps its own hold on its sample.
  keepOnly(requests: ZoneRequest[]) {
    const wanted = new Set(requests.map(({ inst, zone }) => keyOf(inst, zone)));
    const keys = [...this.made].filter((key) => !wanted.has(key));
    for (const key of keys) this.made.delete(key);
    if (keys.length) this.order({ do: 'drop', keys });
  }

  // Lets go of all of it, the samples, the streams and the workers, for when no Modern score
  // plays any more. What was handed out already sounds to its end. The next score that is
  // asked for hires anew.
  release() {
    this.dismiss();
    this.urgent = [];
    this.ahead = [];
    if (this.here) this.here = new Mixer();
    const waiting = [...this.pending.values()];
    this.pending.clear();
    for (const { done } of waiting) done();
  }

  private dismiss() {
    this.makers?.forEach((worker) => worker.terminate());
    this.mixer?.terminate();
    this.makers = this.mixer = null;
    this.idle = [];
    this.made.clear();
    this.streams.clear();
  }

  // The stems of a score whose samples are there.
  open(score: ModernScore, rate: number, fromBeat: number): StemStream {
    const id = ++this.streamId;
    const stream = new StemStream(this.order, id, rate);
    this.streams.set(id, stream);
    this.order({ do: 'open', id, score, rate, fromBeat });
    return stream;
  }

  // Hands an order to the one that mixes, unless it is about a stream that is gone.
  private order = (order: Order, transfer: Transferable[] = []) => {
    if ('id' in order && !this.streams.has(order.id)) return;
    if (order.do === 'close') this.streams.delete(order.id);
    const { here } = this;
    if (!here) this.mixer!.postMessage(order, transfer);
    else if (order.do === 'keep') here.keep(order.key, order.made);
    else if (order.do === 'drop') here.drop(order.keys);
    else if (order.do === 'open') here.open(order.id, order.score, order.rate, order.fromBeat);
    else if (order.do === 'close') here.close(order.id);
    else if (order.do === 'read') window.setTimeout(() => this.streams.get(order.id)?.receive(here.read(order.id, order.frames)), 0);
  };

  private make(request: ZoneRequest, ahead: boolean): Promise<void> {
    const key = keyOf(request.inst, request.zone);
    if (this.made.has(key)) return Promise.resolve();
    const known = this.pending.get(key);
    if (known) {
      const at = ahead ? -1 : this.ahead.indexOf(known.request);
      if (at >= 0) {
        this.urgent.push(...this.ahead.splice(at, 1));
        this.hand();
      }
      return known.promise;
    }
    let done = () => {};
    const promise = new Promise<void>((resolve) => (done = resolve));
    this.pending.set(key, { promise, done, request });
    (ahead ? this.ahead : this.urgent).push(request);
    if (this.here || this.makers) this.hand();
    else this.hire();
    return promise;
  }

  // Gives out what there is to make.
  private hand() {
    if (this.here) {
      if (!this.makingHere && this.urgent.length + this.ahead.length) {
        this.makingHere = true;
        window.setTimeout(this.makeHere, 0);
      }
      return;
    }
    const crew = this.makers;
    if (!crew) return;
    while (this.idle.length) {
      const request = this.urgent.shift() ?? (this.idle.length === crew.length ? this.ahead.shift() : undefined);
      if (!request) return;
      const order: Order = { do: 'make', ...request };
      this.idle.pop()!.postMessage(order);
    }
  }

  // Everything that was asked for and is not there is to be made again.
  private askAgain() {
    this.ahead = [];
    this.urgent = [...this.pending.values()].map(({ request }) => request);
  }

  // Hires the workers and gives them what is waiting to be made.
  private hire() {
    const crew: Worker[] = [];
    // What a worker that was let go of still had to say is not listened to.
    const hired = () => this.makers === crew;
    try {
      const count = crewSize();
      while (crew.length <= count) {
        const worker = new InstrumentWorker();
        crew.push(worker);
        worker.onmessage = ({ data }: MessageEvent<Answer>) => {
          if (!hired()) return;
          if ('made' in data) {
            this.idle.push(worker);
            this.keep(data.inst, data.zone, data.made);
            this.hand();
          } else this.streams.get(data.id)?.receive(data.stems);
        };
        worker.onerror = (event) => {
          event.preventDefault();
          if (hired()) this.fail(event.message);
        };
      }
    } catch (e) {
      crew.forEach((worker) => worker.terminate());
      this.fail(String(e));
      return;
    }
    this.mixer = crew.pop()!;
    this.makers = crew;
    this.idle = [...crew];
    this.askAgain();
    this.hand();
  }

  // A worker stopped, for want of memory or because the browser refuses it. The
  // samples and the streams went with it, so all begins again with new workers, or
  // here. What is waiting for a zone goes on waiting and gets it from them.
  private fail(why: string) {
    console.warn(`music: a worker failed (${why})`);
    const streams = [...this.streams.values()];
    this.dismiss();
    if (++this.failures < FAILURES) {
      if (this.pending.size) this.hire();
    } else {
      this.here = new Mixer();
      this.askAgain();
      this.hand();
    }
    for (const stream of streams) stream.lose();
    this.onLost();
  }

  private makeHere = () => {
    this.makingHere = false;
    const request = this.urgent.shift() ?? this.ahead.shift();
    if (!request) return;
    this.keep(request.inst, request.zone, INSTRUMENTS[request.inst].render(request.zone));
    this.hand();
  };

  private keep(inst: InstrumentId, zone: number, made: Zone) {
    const key = keyOf(inst, zone);
    if (!this.made.has(key)) {
      this.made.add(key);
      this.order({ do: 'keep', key, made }, made.channels.map((c) => c.buffer));
    }
    this.pending.get(key)?.done();
    this.pending.delete(key);
  }
}

export const sampleBank = new SampleBank();
