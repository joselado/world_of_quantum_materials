// The Modern orchestra, mixed ahead of time. A score is played here, in plain
// arithmetic, into three stereo stems: what is heard directly, what goes to the
// hall and what goes to the echo. music.ts plays the stems and keeps the hall, the
// echo and the master bus, so the audio thread carries a few buffers however many
// players a score has. Played note by note, each with a source and an envelope of
// its own, a battle holds more than a hundred live nodes, a fifth of a core on a
// laptop and more than the audio thread of a phone has.
//
// Like instruments.ts this module is pure, no Web Audio and no DOM. It runs in a
// worker (instrumentWorker.ts), and on the main thread where a browser refuses it.
// The nodes it stands for are the Web Audio ones, and it computes what they do: a
// sample read with linear interpolation, a linear attack and an exponential release,
// the biquad lowpass, the wave shaper and the equal-power panner of the
// specification.
import type { ModernScore, VoiceTrack } from './arranger';
import { INSTRUMENTS, zoneOf } from './instruments';
import type { InstrumentId, Zone } from './instruments';

const TAU = Math.PI * 2;
// The vibrato moves once in so many frames, as often as an audio parameter does.
const VIBRATO_STEP = 128;
const VIBRATO_HZ = 5.3;

export const STEMS = ['dry', 'hall', 'echo'] as const;
// A left and a right for each stem, in that order.
export type Stems = Float32Array<ArrayBuffer>[];

// A number from 0 to 1 that depends only on `i`: what keeps two strokes of the
// orchestra from being identical, the same way on every pass.
function wobble(i: number): number {
  const x = Math.sin(i * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

// A soft clip, as a table that is read between its points.
const DRIVE_POINTS = 256;
const DRIVE = Float32Array.from({ length: DRIVE_POINTS }, (_, i) => Math.tanh(3 * ((i / (DRIVE_POINTS - 1)) * 2 - 1)) / Math.tanh(3));
function driven(x: number): number {
  const at = ((DRIVE_POINTS - 1) / 2) * (x + 1);
  if (at <= 0) return DRIVE[0];
  if (at >= DRIVE_POINTS - 1) return DRIVE[DRIVE_POINTS - 1];
  const k = Math.floor(at);
  return DRIVE[k] + (at - k) * (DRIVE[k + 1] - DRIVE[k]);
}

// One note that is sounding. Times are in frames of the stream and need not be whole.
interface Note {
  channels: Float32Array[];
  loop: boolean;
  step: number; // samples read a frame, before the vibrato
  at: number; // where in the sample it is
  first: number; // the first whole frame it sounds in
  end: number; // the frame it is gone in
  begin: number;
  attack: number;
  volume: number;
  off: number; // where the release starts
  fall: number; // the release, a factor a frame
}

// A voice of the score, with what it carries from one chunk to the next.
class Player {
  private index = 0;
  private beats = 0;
  private loopStart: number;
  private firstPass = true;
  private sounding: Note[] = [];
  private lowpass: { b0: number; b1: number; a1: number; a2: number; state: Float64Array } | null = null;
  // The level of each side of the voice in the left and in the right.
  private pan: [ll: number, lr: number, rl: number, rr: number] = [1, 0, 0, 1];
  private sides: 1 | 2 = 2;
  private left = new Float32Array(0);
  private right = new Float32Array(0);

  constructor(
    private track: VoiceTrack,
    private score: ModernScore,
    private rate: number,
    fromBeat: number,
    private sampleOf: (inst: InstrumentId, zone: number) => Zone | undefined
  ) {
    this.loopStart = -fromBeat * this.beat;
    if (track.cutoff) {
      const w = (TAU * track.cutoff) / rate;
      const alpha = Math.sin(w) / (2 * 10 ** (0.5 / 20));
      const a0 = 1 + alpha;
      const b1 = (1 - Math.cos(w)) / a0;
      this.lowpass = { b0: b1 / 2, b1, a1: (-2 * Math.cos(w)) / a0, a2: (1 - alpha) / a0, state: new Float64Array(8) };
    }
  }

  // Frames a beat.
  private get beat(): number {
    return (60 / this.score.bpm) * this.rate;
  }

  // Takes up the notes that begin before the frame `to`.
  private take(to: number) {
    const { track, score, rate } = this;
    const { introBeats, loopBeats } = score;
    for (;;) {
      if (this.index === track.notes.length) {
        this.index = 0;
        this.beats = 0;
        this.firstPass = false;
        this.loopStart += (loopBeats - introBeats) * this.beat;
      }
      const index = this.index;
      const note = track.notes[index];
      const t = this.loopStart + this.beats * this.beat;
      // The intro is played once, and a score entered at a beat leaves out what comes before it.
      const heard = this.firstPass ? t >= -0.5 : this.beats >= introBeats - 1e-6;
      if (heard && t >= to) return;
      this.index++;
      this.beats += note.beats;
      if (!heard || note.midi === null) continue;
      const held = note.beats * this.beat * (track.gate ?? 1);
      const pitches = Array.isArray(note.midi) ? note.midi : [note.midi];
      pitches.forEach((midi, k) => {
        const zone = zoneOf(track.inst, midi);
        const sample = this.sampleOf(track.inst, zone);
        if (!sample) return;
        const { loop } = INSTRUMENTS[track.inst];
        const chance = wobble(index * 7 + k * 3 + track.name.length);
        const begin = Math.max(t, 0) + chance * (track.vibrato ? 0.012 : 0.004) * rate;
        const first = Math.ceil(begin);
        const step = (2 ** ((midi - zone) / 12) * sample.sampleRate) / rate;
        const release = (track.release ?? 0.1) * rate;
        this.sounding.push({
          channels: sample.channels,
          loop,
          step,
          at: (loop ? chance * sample.channels[0].length : 0) + (first - begin) * step,
          first,
          begin,
          attack: Math.min((track.attack ?? 0.002) * rate, held * 0.8),
          volume: (track.gain * (note.vel ?? 1) * (0.94 + 0.12 * chance)) / Math.sqrt(pitches.length),
          off: begin + held,
          fall: Math.exp(-4 / release),
          end: begin + held + release * 1.5,
        });
      });
    }
  }

  // A note is a few stretches one after the other, each with a gain that rises evenly,
  // stays or falls by a factor, and with one pitch.
  private play(note: Note, from: number, frames: number) {
    const { channels, loop, first, end, begin, attack, volume, off, fall } = note;
    const [a, b] = channels;
    const { left, right } = this;
    const { vibrato } = this.track;
    const length = a.length;
    const last = Math.min(frames, Math.ceil(end) - from);
    let { at, step } = note;
    let i = Math.max(0, first - from);
    while (i < last) {
      const frame = from + i;
      let to = last;
      if (vibrato) {
        const quantum = frame - (frame % VIBRATO_STEP);
        step = note.step * 2 ** ((vibrato * Math.sin((TAU * VIBRATO_HZ * quantum) / this.rate)) / 1200);
        to = Math.min(to, quantum + VIBRATO_STEP - from);
      }
      let [gain, rise, factor] = [volume, 0, 1];
      if (frame >= off) [gain, factor] = [volume * fall ** (frame - off), fall];
      else if (frame < begin + attack) {
        rise = volume / attack;
        gain = rise * (frame - begin);
        to = Math.min(to, Math.ceil(begin + attack) - from);
      } else to = Math.min(to, Math.ceil(off) - from);
      for (; i < to; i++) {
        const k = at | 0;
        const next = k + 1 < length ? k + 1 : loop ? 0 : k;
        const part = at - k;
        left[i] += gain * (a[k] + part * (a[next] - a[k]));
        if (b) right[i] += gain * (b[k] + part * (b[next] - b[k]));
        gain = gain * factor + rise;
        at += step;
        if (at >= length) {
          if (!loop) {
            note.end = 0;
            return;
          }
          at -= length;
        }
      }
    }
    note.at = at;
  }

  // Adds the next `frames` of the voice, which begin at the frame `from`, to `stems`.
  add(stems: Stems, from: number, frames: number) {
    this.take(from + frames);
    const { track, sounding } = this;
    if (!sounding.length && !this.lowpass) return;
    if (this.left.length !== frames) [this.left, this.right] = [new Float32Array(frames), new Float32Array(frames)];
    const { left, right } = this;
    left.fill(0);
    right.fill(0);
    if (sounding.length) this.settle(sounding[0].channels.length === 2 ? 2 : 1);
    for (const note of sounding) this.play(note, from, frames);
    this.sounding = sounding.filter((note) => note.end > from + frames);

    const { sides, lowpass } = this;
    const push = 1 + (track.drive ?? 0) * 2;
    const back = 0.62 / (1 + (track.drive ?? 0) * 1.1);
    for (const [side, c] of [left, right].slice(0, sides).entries()) {
      if (lowpass) {
        const { b0, b1, a1, a2, state } = lowpass;
        const o = side * 4;
        let [x1, x2, y1, y2] = [state[o], state[o + 1], state[o + 2], state[o + 3]];
        for (let i = 0; i < frames; i++) {
          const x = c[i];
          const y = b0 * x + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
          x2 = x1;
          x1 = x;
          y2 = y1;
          y1 = y;
          c[i] = y;
        }
        state.set([x1, x2, y1, y2], o);
      }
      if (track.drive) for (let i = 0; i < frames; i++) c[i] = back * driven(push * c[i]);
    }
    const [ll, lr, rl, rr] = this.pan;
    for (const [stem, level] of [1, track.hall ?? 0, track.echo ?? 0].entries()) {
      if (!level) continue;
      const [l, r] = [stems[2 * stem], stems[2 * stem + 1]];
      for (let i = 0; i < frames; i++) {
        l[i] += level * (ll * left[i] + rl * right[i]);
        r[i] += level * (lr * left[i] + rr * right[i]);
      }
    }
  }

  // Where the voice stands, once it is known whether it is one channel or two.
  private settle(sides: 1 | 2) {
    this.sides = sides;
    const pan = this.track.pan ?? 0;
    const [near, far] = ((x: number) => [Math.cos((x * Math.PI) / 2), Math.sin((x * Math.PI) / 2)])(sides === 1 ? (pan + 1) / 2 : pan <= 0 ? pan + 1 : pan);
    if (sides === 1) this.pan = pan ? [near, far, 0, 0] : [1, 1, 0, 0];
    else this.pan = !pan ? [1, 0, 0, 1] : pan < 0 ? [1, 0, near, far] : [near, far, 0, 1];
  }
}

// Every sample there is, and the scores that are being played from them. A score is
// a stream that is read in chunks from the beat it was opened at, and goes round for
// as long as it is read.
export class Mixer {
  private samples = new Map<string, Zone>();
  private streams = new Map<number, { players: Player[]; at: number }>();

  keep(key: string, zone: Zone) {
    this.samples.set(key, zone);
  }

  drop(keys: string[]) {
    for (const key of keys) this.samples.delete(key);
  }

  open(id: number, score: ModernScore, rate: number, fromBeat: number) {
    const sampleOf = (inst: InstrumentId, zone: number) => this.samples.get(`${inst}:${zone}`);
    this.streams.set(id, { at: 0, players: score.tracks.map((track) => new Player(track, score, rate, fromBeat, sampleOf)) });
  }

  read(id: number, frames: number): Stems {
    const stems = Array.from({ length: 2 * STEMS.length }, () => new Float32Array(frames));
    const stream = this.streams.get(id);
    if (stream) {
      for (const player of stream.players) player.add(stems, stream.at, frames);
      stream.at += frames;
    }
    return stems;
  }

  close(id: number) {
    this.streams.delete(id);
  }
}
