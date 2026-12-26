// Where the Modern soundtrack's samples live once they have been synthesized
// (instruments.ts), and how they get there without the game feeling it: a few
// workers compute them, so no frame waits for one. A zone is made the first
// time a score needs it and kept, since the scores share their orchestra.
import { INSTRUMENTS, zoneOf } from './instruments';
import type { InstrumentId, Zone } from './instruments';
import InstrumentWorker from './instrumentWorker?worker&inline';

export interface Sample {
  buffer: AudioBuffer;
  loop: boolean;
  zone: number; // the pitch it was made at
}

export interface ZoneRequest {
  inst: InstrumentId;
  zone: number;
}

const keyOf = (inst: InstrumentId, zone: number) => `${inst}:${zone}`;

class SampleBank {
  private samples = new Map<string, Sample>();
  private pending = new Map<string, { promise: Promise<void>; done: () => void; request: ZoneRequest }>();
  private workers: Worker[] | null = null;
  private next = 0;
  // Set where the browser refuses the workers. The zones are then made here,
  // one to a task, so the page still draws between them.
  private onThisThread = false;
  private queue: ZoneRequest[] = [];

  // The sample a note plays, or undefined while it is still being made.
  get(inst: InstrumentId, midi: number): Sample | undefined {
    return this.samples.get(keyOf(inst, zoneOf(inst, midi)));
  }

  has(requests: ZoneRequest[]): boolean {
    return requests.every(({ inst, zone }) => this.samples.has(keyOf(inst, zone)));
  }

  // Resolves when every zone asked for can be played.
  async load(requests: ZoneRequest[]): Promise<void> {
    await Promise.all(requests.map((request) => this.make(request)));
  }

  // Lets go of every sample but these, so that a long session holds the
  // orchestra of the world it is in and not of all the worlds it has been in.
  // A note already sounding keeps its own hold on its sample.
  keepOnly(requests: ZoneRequest[]) {
    const wanted = new Set(requests.map(({ inst, zone }) => keyOf(inst, zone)));
    for (const key of this.samples.keys()) if (!wanted.has(key)) this.samples.delete(key);
  }

  private make(request: ZoneRequest): Promise<void> {
    const key = keyOf(request.inst, request.zone);
    if (this.samples.has(key)) return Promise.resolve();
    const known = this.pending.get(key);
    if (known) return known.promise;
    let done = () => {};
    const promise = new Promise<void>((resolve) => (done = resolve));
    this.pending.set(key, { promise, done, request });
    this.send(request);
    return promise;
  }

  private send(request: ZoneRequest) {
    if (!this.workers && !this.onThisThread) this.hire();
    if (this.onThisThread) {
      this.queue.push(request);
      if (this.queue.length === 1) window.setTimeout(this.makeHere, 0);
      return;
    }
    this.workers![this.next++ % this.workers!.length].postMessage(request);
  }

  private hire() {
    try {
      const count = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
      this.workers = Array.from({ length: count }, () => {
        const worker = new InstrumentWorker();
        worker.onmessage = ({ data }: MessageEvent<ZoneRequest & { made: Zone }>) => this.keep(data.inst, data.zone, data.made);
        worker.onerror = () => this.fallBack();
        return worker;
      });
    } catch (e) {
      this.fallBack();
    }
  }

  private fallBack() {
    if (this.onThisThread) return;
    this.onThisThread = true;
    this.workers?.forEach((worker) => worker.terminate());
    this.workers = null;
    this.queue = [...this.pending.values()].map(({ request }) => request);
    window.setTimeout(this.makeHere, 0);
  }

  private makeHere = () => {
    const request = this.queue[0];
    if (!request) return;
    this.keep(request.inst, request.zone, INSTRUMENTS[request.inst].render(request.zone));
    this.queue.shift();
    if (this.queue.length) window.setTimeout(this.makeHere, 0);
  };

  private keep(inst: InstrumentId, zone: number, made: Zone) {
    const key = keyOf(inst, zone);
    if (!this.samples.has(key)) {
      const buffer = new AudioBuffer({ length: made.channels[0].length, numberOfChannels: made.channels.length, sampleRate: made.sampleRate });
      made.channels.forEach((channel, i) => buffer.copyToChannel(channel, i));
      this.samples.set(key, { buffer, loop: INSTRUMENTS[inst].loop, zone });
    }
    this.pending.get(key)?.done();
    this.pending.delete(key);
  }
}

export const sampleBank = new SampleBank();
