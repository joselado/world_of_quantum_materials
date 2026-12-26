// The Modern soundtrack's instruments, computed from nothing: every sample
// the Modern scores play is synthesized here, at runtime, from a few lines of
// arithmetic. No audio file is shipped or fetched.
//
// This module is pure -- no Web Audio, no DOM -- so it runs in the worker
// that keeps the synthesis off the main thread (instrumentWorker.ts), and on
// the main thread where a browser refuses the worker.
//
// Three families, one method each:
//  - Sustained sections (strings, choir, brass, pad, organ, flute, ...) use
//    "PADsynth": each harmonic is spread into a narrow band of a spectrum,
//    every bin gets a random phase, and one inverse FFT gives the wave. The
//    spread is what many players a little out of tune with each other sound
//    like, and since the wave is periodic in the buffer it loops with no seam.
//  - Struck and plucked strings (harp, basses, guitars) use Karplus-Strong, a
//    delay line that feeds back through a gentle lowpass, and the guitars then
//    go through a distortion and a speaker cabinet.
//  - Everything that decays and is not a string (piano, bells, mallets, drums,
//    metal) is a sum of decaying partials, noise, or both.
//
// Sampling a note and playing it back costs the audio thread two nodes a
// note, where a live oscillator stack of the same richness would cost dozens.

export type InstrumentId =
  | 'strings' | 'cello' | 'solo' | 'choir' | 'choirLow' | 'brass' | 'horn' | 'flute' | 'pad' | 'organ' | 'glass' | 'synth'
  | 'piano' | 'harp' | 'pizz' | 'bell' | 'mallet' | 'bass' | 'growl' | 'guitar' | 'chug'
  | 'kick' | 'snare' | 'hat' | 'openHat' | 'ride' | 'crash' | 'tom' | 'taiko' | 'boom' | 'clap' | 'shaker' | 'anvil' | 'swell' | 'timpani' | 'wind';

export interface Zone {
  sampleRate: number;
  channels: Float32Array<ArrayBuffer>[]; // one, or a left and a right
}

interface InstrumentSpec {
  // The pitches it is sampled at: from `lo` to `hi` in steps of `step`
  // semitones, each stretched at most half a step either way. An unpitched
  // instrument is sampled once, at 60.
  lo: number;
  hi: number;
  step: number;
  loop: boolean; // sustained for as long as the note is held
  render: (midi: number) => Zone;
}

const SR = 32000;
const TAU = Math.PI * 2;

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

// A small seeded generator (mulberry32): the same samples on every machine,
// so a mix measured once is the mix every player hears.
function random(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- Shared tools -------------------------------------------------------

// The turns of the transform below, kept by size.
const turns = new Map<number, { cos: Float64Array; sin: Float64Array }>();
function turnsOf(n: number) {
  let made = turns.get(n);
  if (!made) {
    made = { cos: new Float64Array(n / 2), sin: new Float64Array(n / 2) };
    for (let i = 0; i < n / 2; i++) {
      made.cos[i] = Math.cos((TAU * i) / n);
      made.sin[i] = Math.sin((TAU * i) / n);
    }
    turns.set(n, made);
  }
  return made;
}

// In-place radix-2 inverse FFT (unnormalised; every caller normalises after).
function inverseFft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const r = re[i];
      re[i] = re[j];
      re[j] = r;
      const m = im[i];
      im[i] = im[j];
      im[j] = m;
    }
  }
  const { cos, sin } = turnsOf(n);
  for (let len = 2; len <= n; len <<= 1) {
    const half = len >> 1;
    const stride = n / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0, w = 0; k < half; k++, w += stride) {
        const a = i + k;
        const b = a + half;
        const xr = re[b] * cos[w] - im[b] * sin[w];
        const xi = re[b] * sin[w] + im[b] * cos[w];
        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;
      }
    }
  }
}

function scaleToRms(channels: Float32Array[], target: number, from = 0, to = channels[0].length) {
  let sum = 0;
  for (const c of channels) for (let i = from; i < to; i++) sum += c[i] * c[i];
  const rms = Math.sqrt(sum / ((to - from) * channels.length)) || 1;
  for (const c of channels) for (let i = 0; i < c.length; i++) c[i] *= target / rms;
}

function scaleToPeak(channels: Float32Array[], target: number) {
  let peak = 1e-9;
  for (const c of channels) for (let i = 0; i < c.length; i++) peak = Math.max(peak, Math.abs(c[i]));
  for (const c of channels) for (let i = 0; i < c.length; i++) c[i] *= target / peak;
}

// Takes the last `seconds` of a one-shot down to zero, so it never ends on a
// click however short its buffer is.
function fadeEnd(c: Float32Array, seconds: number, sr: number) {
  const n = Math.min(c.length, Math.round(seconds * sr));
  for (let i = 0; i < n; i++) c[c.length - 1 - i] *= i / n;
}

type FilterKind = 'low' | 'high' | 'band' | 'peak';

// A second-order filter run over a buffer in place (the usual audio-EQ
// cookbook coefficients).
function filter(c: Float32Array, sr: number, kind: FilterKind, freq: number, q = 0.707, gainDb = 0) {
  const w = (TAU * Math.min(freq, sr * 0.49)) / sr;
  const cw = Math.cos(w);
  const alpha = Math.sin(w) / (2 * q);
  const A = Math.pow(10, gainDb / 40);
  let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number;
  if (kind === 'low') {
    b1 = 1 - cw; b0 = b2 = b1 / 2; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha;
  } else if (kind === 'high') {
    b1 = -(1 + cw); b0 = b2 = -b1 / 2; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha;
  } else if (kind === 'band') {
    b0 = alpha; b1 = 0; b2 = -alpha; a0 = 1 + alpha; a1 = -2 * cw; a2 = 1 - alpha;
  } else {
    b0 = 1 + alpha * A; b1 = -2 * cw; b2 = 1 - alpha * A; a0 = 1 + alpha / A; a1 = -2 * cw; a2 = 1 - alpha / A;
  }
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < c.length; i++) {
    const x = c[i];
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    c[i] = y;
  }
}

function noise(length: number, seed: number): Float32Array<ArrayBuffer> {
  const rnd = random(seed);
  const c = new Float32Array(length);
  for (let i = 0; i < length; i++) c[i] = rnd() * 2 - 1;
  return c;
}

// Adds `amp` times a sine at `freq` that decays with time constant `tau`
// seconds. A two-term recurrence, since a Math.sin a sample is what would
// make the piano slow.
function addPartial(c: Float32Array, sr: number, freq: number, amp: number, tau: number, phase = 0) {
  if (freq >= sr * 0.48) return;
  const w = (TAU * freq) / sr;
  const r = Math.exp(-1 / (tau * sr));
  const k = 2 * r * Math.cos(w);
  const r2 = r * r;
  let y1 = (amp * Math.sin(phase - w)) / r;
  let y2 = (amp * Math.sin(phase - 2 * w)) / r2;
  const n = Math.min(c.length, Math.ceil(tau * 9 * sr));
  for (let i = 0; i < n; i++) {
    const y = k * y1 - r2 * y2;
    c[i] += y;
    y2 = y1;
    y1 = y;
  }
}

const bump = (f: number, centre: number, width: number, height: number) => height * Math.exp(-(((f - centre) / width) ** 2));

// --- Sustained sections (PADsynth) --------------------------------------

interface SectionSpec {
  size?: number; // power of two; the length of the loop, 2^16 being two seconds
  cents: number; // how far the players spread around the pitch
  spreadScale?: number; // how the spread grows with the harmonic (1 = stays the same in cents)
  amp: (n: number, f: number) => number; // of harmonic n, at frequency f
  partials?: number[]; // multiples of the pitch, in place of the harmonics 1, 2, 3, ...
  breath?: (f: number) => number; // a noise floor, by frequency
  mono?: boolean;
}

function section(midi: number, spec: SectionSpec): Zone {
  const size = spec.size ?? 65536;
  const f0 = hz(midi);
  const half = size / 2;
  const band = new Float64Array(half);
  const binHz = SR / size;
  const count = spec.partials?.length ?? Math.floor((SR * 0.47) / f0);
  for (let i = 0; i < count; i++) {
    const n = spec.partials ? spec.partials[i] : i + 1;
    const f = f0 * n;
    if (f > SR * 0.47) continue;
    const amp = spec.amp(spec.partials ? i + 1 : n, f);
    if (amp < 1e-5) continue;
    const width = Math.max((Math.pow(2, spec.cents / 1200) - 1) * f0 * Math.pow(n, spec.spreadScale ?? 1), binHz * 0.6);
    const from = Math.max(1, Math.floor((f - width * 3) / binHz));
    const to = Math.min(half - 1, Math.ceil((f + width * 3) / binHz));
    // Equal energy whatever the width: the bins add in power, not amplitude.
    const norm = amp / Math.sqrt(width / binHz);
    for (let k = from; k <= to; k++) band[k] += norm * Math.exp(-(((k * binHz - f) / width) ** 2));
  }
  if (spec.breath) for (let k = 1; k < half; k++) band[k] += spec.breath(k * binHz);
  // One complex transform carries both channels: the left as its real part
  // and the right as its imaginary part, each with phases of its own, which
  // is what makes the section wide.
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  const rnd = random(midi * 7919 + Math.round(spec.cents * 31));
  for (let k = 1; k < half; k++) {
    if (band[k] === 0) continue;
    const l = rnd() * TAU;
    const r = rnd() * TAU;
    const lr = band[k] * Math.cos(l), li = band[k] * Math.sin(l);
    const rr = band[k] * Math.cos(r), ri = band[k] * Math.sin(r);
    re[k] = lr - ri;
    im[k] = li + rr;
    re[size - k] = lr + ri;
    im[size - k] = rr - li;
  }
  inverseFft(re, im);
  const channels = [Float32Array.from(re)];
  if (!spec.mono) channels.push(Float32Array.from(im));
  scaleToRms(channels, 0.2);
  return { sampleRate: SR, channels };
}

// What the wooden body of a bowed string instrument passes on.
const stringBody = (f: number) =>
  0.45 + bump(f, 290, 110, 0.7) + bump(f, 520, 170, 0.6) + bump(f, 1150, 380, 0.65) + bump(f, 2700, 900, 0.8);
// Two open vowels, as sums of the resonances that make them.
const vowelAh = (f: number) =>
  0.02 + bump(f, 760, 180, 1) + bump(f, 1180, 190, 0.75) + bump(f, 2850, 320, 0.28) + bump(f, 3700, 420, 0.16) + bump(f, 300, 220, 0.4);
const vowelOh = (f: number) =>
  0.012 + bump(f, 430, 150, 1) + bump(f, 800, 170, 0.65) + bump(f, 2650, 300, 0.12) + bump(f, 220, 150, 0.55);
const rollOff = (f: number, corner: number, order: number) => 1 / (1 + Math.pow(f / corner, order));

// --- Strings that are plucked or struck (Karplus-Strong) ------------------

interface PluckSpec {
  seconds: number;
  sr?: number;
  loss: number; // seconds for the fundamental to fall by 60 dB
  damp: number; // 0-0.5, how much of the highs each turn of the string loses
  bright: number; // Hz, the corner of the pluck itself
  pick?: number; // 0-0.5, where along the string it is plucked
  seed: number;
}

function pluck(f0: number, spec: PluckSpec): Float32Array<ArrayBuffer> {
  const sr = spec.sr ?? SR;
  const total = Math.round(spec.seconds * sr);
  const period = sr / f0;
  // The averaging lowpass delays by `damp` samples and the allpass by a
  // fraction between 0.1 and 1.1; the delay line holds the rest.
  const line = Math.floor(period - spec.damp - 0.1);
  const frac = period - spec.damp - line;
  const c = (1 - frac) / (1 + frac);
  const burst = noise(line, spec.seed);
  filter(burst, sr, 'low', spec.bright);
  if (spec.pick) {
    const at = Math.max(1, Math.round(line * spec.pick));
    const copy = burst.slice();
    for (let i = 0; i < line; i++) burst[i] = copy[i] - copy[(i + line - at) % line];
  }
  let mean = 0;
  for (const v of burst) mean += v / line;
  for (let i = 0; i < line; i++) burst[i] -= mean;
  const g = Math.pow(0.001, 1 / (f0 * spec.loss));
  const buf = burst;
  const out = new Float32Array(total);
  let at = 0, prev = 0, apX = 0, apY = 0;
  for (let i = 0; i < total; i++) {
    const x = buf[at];
    out[i] = x;
    const low = (1 - spec.damp) * x + spec.damp * prev;
    prev = x;
    const y = c * low + apX - c * apY;
    apX = low;
    apY = y;
    buf[at] = y * g;
    if (++at === line) at = 0;
  }
  return out;
}

// An electric guitar's low chord -- root, fifth and octave -- through a hard
// distortion and a speaker. Computed at twice the rate, since distortion
// makes harmonics far above the ones it is given, and played twice, once for
// each ear, the way a record doubles its rhythm guitars.
function powerChord(midi: number, muted: boolean): Zone {
  const sr = SR * 2;
  const seconds = muted ? 0.45 : 3.2;
  const take = (seed: number): Float32Array<ArrayBuffer> => {
    const mix = new Float32Array(Math.round(seconds * sr));
    [0, 7, 12].forEach((interval, i) => {
      const s = pluck(hz(midi + interval) * (1 + (i - 1) * 0.0007), {
        seconds, sr, loss: muted ? 0.5 : 7, damp: muted ? 0.46 : 0.22, bright: muted ? 2600 : 5200, pick: 0.13, seed: seed + i * 17,
      });
      for (let j = 0; j < mix.length; j++) mix[j] += s[j] * (i === 2 ? 0.6 : 1);
    });
    filter(mix, sr, 'high', 110);
    filter(mix, sr, 'peak', 800, 0.8, 6);
    scaleToPeak([mix], 1);
    const drive = muted ? 9 : 14;
    for (let j = 0; j < mix.length; j++) {
      const v = mix[j] * drive;
      mix[j] = Math.tanh(v + 0.25) - Math.tanh(0.25);
    }
    filter(mix, sr, 'high', 75);
    filter(mix, sr, 'peak', 420, 0.9, -5);
    filter(mix, sr, 'peak', 2300, 0.9, 4);
    filter(mix, sr, 'low', 4300, 0.8);
    filter(mix, sr, 'low', 5200, 0.7);
    const out = new Float32Array(mix.length >> 1);
    for (let j = 0; j < out.length; j++) out[j] = mix[j * 2];
    if (muted) for (let j = 0; j < out.length; j++) out[j] *= Math.exp(-j / (SR * 0.13));
    fadeEnd(out, muted ? 0.08 : 0.5, SR);
    return out;
  };
  const channels = [take(midi * 13 + 1), take(midi * 13 + 777)];
  scaleToRms(channels, 0.2, 0, Math.round(SR * (muted ? 0.15 : 1)));
  return { sampleRate: SR, channels };
}

function plucked(midi: number, spec: Omit<PluckSpec, 'seed'>, body: (c: Float32Array) => void, loudOver = 0.5): Zone {
  const c = pluck(hz(midi), { ...spec, seed: midi * 101 + 7 });
  body(c);
  fadeEnd(c, 0.25, SR);
  scaleToRms([c], 0.2, 0, Math.round(SR * loudOver));
  return { sampleRate: SR, channels: [c] };
}

// --- Struck things --------------------------------------------------------

function piano(midi: number): Zone {
  const f0 = hz(midi);
  const seconds = midi < 60 ? 4 : 3;
  const stiffness = 0.00012 * Math.pow(2, (midi - 48) / 9);
  const rnd = random(midi * 53);
  const channels = [0, 1].map((side) => {
    const c = new Float32Array(Math.round(seconds * SR));
    for (let n = 1; n < 40; n++) {
      const f = f0 * n * Math.sqrt(1 + stiffness * n * n);
      if (f > 9000) break;
      // Struck an eighth of the way along, so every eighth harmonic is weak.
      const amp = (Math.abs(Math.sin((Math.PI * n) / 8)) + 0.08) * Math.pow(n, -0.75) * rollOff(f, 2600, 2.2);
      const tau = (3.2 * Math.pow(220 / f0, 0.45)) / (1 + n * 0.22);
      const beat = 1 + (rnd() - 0.5) * 0.0011;
      const pan = 1 + (side ? -1 : 1) * (rnd() - 0.5) * 0.5;
      // Two decays, the quick one of the strings moving together and the slow
      // one of the strings against each other: this is what makes a held
      // piano note sing after its attack.
      addPartial(c, SR, f, amp * 0.72 * pan, tau * 0.3, rnd() * TAU);
      addPartial(c, SR, f * beat, amp * 0.28 * pan, tau * 1.5, rnd() * TAU);
    }
    const hammer = noise(Math.round(0.05 * SR), midi * 3 + side);
    filter(hammer, SR, 'band', 900 + f0, 0.6);
    for (let i = 0; i < hammer.length; i++) c[i] += hammer[i] * 0.5 * Math.exp(-i / (0.008 * SR));
    for (let i = 0; i < 40; i++) c[i] *= i / 40;
    fadeEnd(c, 0.6, SR);
    return c;
  });
  scaleToRms(channels, 0.2, 0, Math.round(SR * 0.7));
  return { sampleRate: SR, channels };
}

function struck(midi: number, seconds: number, partials: [ratio: number, amp: number, tau: number][], click: number): Zone {
  const f0 = hz(midi);
  const c = new Float32Array(Math.round(seconds * SR));
  for (const [ratio, amp, tau] of partials) addPartial(c, SR, f0 * ratio, amp, tau);
  const tick = noise(Math.round(0.02 * SR), midi);
  filter(tick, SR, 'band', 2500, 0.7);
  for (let i = 0; i < tick.length; i++) c[i] += tick[i] * click * Math.exp(-i / (0.003 * SR));
  fadeEnd(c, 0.1, SR);
  scaleToRms([c], 0.2, 0, Math.round(SR * 0.4));
  return { sampleRate: SR, channels: [c] };
}

// The bass synthesizer: a saw and a sub an octave below it, its filter
// closing as the note goes on, driven.
function growl(midi: number): Zone {
  const f0 = hz(midi);
  const n = Math.round(2.4 * SR);
  const c = new Float32Array(n);
  let p1 = 0, p2 = 0.3, sub = 0, l1 = 0, l2 = 0;
  const saw = (p: number, dt: number) => {
    let v = 2 * p - 1;
    if (p < dt) { const t = p / dt; v -= t + t - t * t - 1; } else if (p > 1 - dt) { const t = (p - 1) / dt; v -= t * t + t + t + 1; }
    return v;
  };
  const dt = f0 / SR;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    p1 += dt * 1.0025; if (p1 >= 1) p1 -= 1;
    p2 += dt * 0.9975; if (p2 >= 1) p2 -= 1;
    sub += (TAU * f0) / SR;
    const x = 0.5 * (saw(p1, dt) + saw(p2, dt)) + 0.7 * Math.sin(sub);
    const cut = 260 + 2600 * Math.exp(-t / 0.16);
    const k = 1 - Math.exp((-TAU * cut) / SR);
    l1 += k * (x - l1);
    l2 += k * (l1 - l2);
    c[i] = Math.tanh(l2 * 2.2) * Math.min(1, i / 60) * Math.exp(-t / 2.6);
  }
  fadeEnd(c, 0.3, SR);
  scaleToRms([c], 0.2, 0, Math.round(SR * 0.5));
  return { sampleRate: SR, channels: [c] };
}

// --- Drums and metal ------------------------------------------------------

const DRUM_SR = 44100;

function drum(seconds: number, sides: 1 | 2, paint: (c: Float32Array, side: number) => void, peak = 0.9): Zone {
  const channels = Array.from({ length: sides }, (_, side) => {
    const c = new Float32Array(Math.round(seconds * DRUM_SR));
    paint(c, side);
    fadeEnd(c, Math.min(0.25, seconds * 0.3), DRUM_SR);
    return c;
  });
  scaleToPeak(channels, peak);
  return { sampleRate: DRUM_SR, channels };
}

// A drum head: a sine whose pitch falls from `from` to `to`.
function head(c: Float32Array, from: number, to: number, fall: number, decay: number, amp: number) {
  let phase = 0;
  for (let i = 0; i < c.length; i++) {
    const t = i / DRUM_SR;
    phase += (TAU * (to + (from - to) * Math.exp(-t / fall))) / DRUM_SR;
    c[i] += amp * Math.sin(phase) * Math.exp(-t / decay);
  }
}

function burst(c: Float32Array, seed: number, amp: number, decay: number, shape: (n: Float32Array) => void, delay = 0) {
  const n = noise(c.length, seed);
  shape(n);
  const start = Math.round(delay * DRUM_SR);
  for (let i = start; i < c.length; i++) c[i] += amp * n[i - start] * Math.exp(-(i - start) / (decay * DRUM_SR));
}

// Six square waves at ratios with nothing in common, the usual recipe for a
// cymbal's shimmer.
function shimmer(c: Float32Array, base: number, amp: number, decay: number, highpass: number) {
  const n = new Float32Array(c.length);
  for (const ratio of [2, 3.04, 4.16, 5.43, 6.79, 8.21]) {
    let p = 0;
    for (let i = 0; i < n.length; i++) {
      p += (base * ratio) / DRUM_SR;
      n[i] += p % 1 < 0.5 ? 0.17 : -0.17;
    }
  }
  filter(n, DRUM_SR, 'high', highpass);
  filter(n, DRUM_SR, 'high', highpass);
  for (let i = 0; i < c.length; i++) c[i] += amp * n[i] * Math.exp(-i / (decay * DRUM_SR));
}

const softClip = (c: Float32Array, drive: number) => {
  for (let i = 0; i < c.length; i++) c[i] = Math.tanh(c[i] * drive);
};

const once = (render: () => Zone): InstrumentSpec => ({ lo: 60, hi: 60, step: 1, loop: false, render });

// --- The orchestra --------------------------------------------------------

export const INSTRUMENTS: Record<InstrumentId, InstrumentSpec> = {
  strings: {
    lo: 36, hi: 92, step: 4, loop: true,
    render: (m) => section(m, { cents: 17, amp: (n, f) => Math.pow(n, -0.95) * stringBody(f) * rollOff(f, 5200, 4) }),
  },
  cello: {
    lo: 28, hi: 64, step: 4, loop: true,
    render: (m) => section(m, { size: 131072, cents: 9, amp: (n, f) => Math.pow(n, -0.85) * stringBody(f * 1.5) * rollOff(f, 3000, 3) }),
  },
  solo: {
    lo: 52, hi: 92, step: 4, loop: true,
    render: (m) => section(m, {
      cents: 3.2, amp: (n, f) => Math.pow(n, -0.8) * stringBody(f) * rollOff(f, 6000, 4),
      breath: (f) => 0.0012 * rollOff(f, 5000, 2), mono: true,
    }),
  },
  choir: {
    lo: 48, hi: 84, step: 4, loop: true,
    render: (m) => section(m, { size: 131072, cents: 15, amp: (n, f) => Math.pow(n, -0.35) * vowelAh(f), breath: (f) => 0.0009 * rollOff(f, 6000, 2) }),
  },
  choirLow: {
    lo: 36, hi: 72, step: 4, loop: true,
    render: (m) => section(m, { size: 131072, cents: 15, amp: (n, f) => Math.pow(n, -0.35) * vowelOh(f), breath: (f) => 0.0006 * rollOff(f, 4000, 2) }),
  },
  brass: {
    lo: 40, hi: 88, step: 4, loop: true,
    render: (m) => section(m, { cents: 6, amp: (n, f) => Math.pow(n, -0.35) * rollOff(f, 2300, 2.6) * (0.5 + bump(f, 1200, 700, 0.8)) }),
  },
  horn: {
    lo: 36, hi: 80, step: 4, loop: true,
    render: (m) => section(m, { cents: 7, amp: (n, f) => Math.pow(n, -0.6) * rollOff(f, 950, 2.6) * (0.6 + bump(f, 420, 220, 0.7)) }),
  },
  flute: {
    lo: 60, hi: 96, step: 4, loop: true,
    render: (m) => section(m, {
      cents: 2.4, amp: (n) => [0, 1, 0.42, 0.2, 0.07, 0.035, 0.015][n] ?? 0,
      breath: (f) => 0.0022 * bump(f, hz(m) * 1.6, hz(m) * 1.4, 1), mono: true,
    }),
  },
  pad: {
    lo: 40, hi: 84, step: 5, loop: true,
    render: (m) => section(m, { size: 131072, cents: 24, amp: (n, f) => Math.pow(n, -1.25) * rollOff(f, 2200, 2) }),
  },
  organ: {
    lo: 24, hi: 84, step: 5, loop: true,
    render: (m) => section(m, {
      cents: 3, partials: [0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 16],
      amp: (i, f) => [0, 0.55, 1, 0.28, 0.85, 0.5, 0.62, 0.24, 0.36, 0.42, 0.16, 0.18, 0.14][i] * rollOff(f, 6500, 3),
    }),
  },
  glass: {
    lo: 60, hi: 96, step: 6, loop: true,
    render: (m) => section(m, { size: 131072, cents: 7, partials: [1, 2, 3.01, 4.2, 5.4], amp: (i) => [0, 1, 0.22, 0.12, 0.05, 0.03][i] }),
  },
  synth: {
    lo: 48, hi: 92, step: 4, loop: true,
    render: (m) => section(m, { cents: 11, spreadScale: 0.8, amp: (n, f) => Math.pow(n, -0.9) * rollOff(f, 6500, 3) }),
  },

  piano: { lo: 30, hi: 96, step: 3, loop: false, render: piano },
  harp: {
    lo: 36, hi: 96, step: 4, loop: false,
    render: (m) => plucked(m, { seconds: 2.4, loss: 2.6, damp: 0.42, bright: 2600, pick: 0.35 }, (c) => filter(c, SR, 'peak', 420, 0.8, 4)),
  },
  pizz: {
    lo: 36, hi: 88, step: 4, loop: false,
    render: (m) => plucked(m, { seconds: 0.7, loss: 0.55, damp: 0.5, bright: 1700, pick: 0.2 }, (c) => {
      filter(c, SR, 'peak', 320, 0.8, 6);
      filter(c, SR, 'low', 3800);
    }, 0.2),
  },
  bell: {
    lo: 60, hi: 108, step: 6, loop: false,
    render: (m) => struck(m, 2.8, [[1, 1, 0.9], [2.0, 0.28, 0.6], [2.76, 0.2, 0.42], [5.4, 0.22, 0.2], [8.93, 0.08, 0.09]], 0.12),
  },
  mallet: {
    lo: 48, hi: 96, step: 6, loop: false,
    render: (m) => struck(m, 1.1, [[1, 1, 0.26], [3.93, 0.32, 0.08], [9.2, 0.1, 0.03]], 0.4),
  },
  bass: {
    lo: 24, hi: 55, step: 4, loop: false,
    render: (m) => plucked(m, { seconds: 2.6, loss: 3.4, damp: 0.5, bright: 1500, pick: 0.22 }, (c) => {
      const x = c.slice();
      filter(x, SR, 'low', 160);
      for (let i = 0; i < c.length; i++) c[i] += x[i] * 0.9;
      filter(c, SR, 'low', 2600);
    }),
  },
  growl: { lo: 24, hi: 55, step: 4, loop: false, render: growl },
  guitar: { lo: 36, hi: 55, step: 3, loop: false, render: (m) => powerChord(m, false) },
  chug: { lo: 36, hi: 55, step: 3, loop: false, render: (m) => powerChord(m, true) },
  timpani: {
    lo: 36, hi: 57, step: 4, loop: false,
    render: (m) => struck(m, 2, [[1, 1, 0.6], [1.5, 0.55, 0.4], [1.98, 0.35, 0.3], [2.44, 0.2, 0.2], [0.5, 0.25, 0.25]], 1.2),
  },

  kick: once(() => drum(0.4, 1, (c) => {
    head(c, 190, 49, 0.028, 0.13, 1);
    burst(c, 1, 0.5, 0.005, (n) => filter(n, DRUM_SR, 'band', 3200, 0.6));
    softClip(c, 1.7);
  })),
  snare: once(() => drum(0.42, 2, (c, side) => {
    head(c, 260, 186, 0.02, 0.07, 0.7);
    head(c, 400, 331, 0.02, 0.045, 0.35);
    burst(c, 21 + side, 1, 0.085, (n) => {
      filter(n, DRUM_SR, 'high', 900);
      filter(n, DRUM_SR, 'peak', 4200, 0.7, 5);
      filter(n, DRUM_SR, 'low', 11000);
    });
    softClip(c, 1.6);
  })),
  hat: once(() => drum(0.09, 1, (c) => {
    shimmer(c, 205, 1, 0.018, 7000);
    burst(c, 31, 0.5, 0.014, (n) => filter(n, DRUM_SR, 'high', 8000));
  }, 0.6)),
  openHat: once(() => drum(0.45, 1, (c) => {
    shimmer(c, 205, 1, 0.13, 6500);
    burst(c, 32, 0.5, 0.12, (n) => filter(n, DRUM_SR, 'high', 7500));
  }, 0.6)),
  ride: once(() => drum(1.3, 2, (c, side) => {
    shimmer(c, 287 + side * 3, 0.8, 0.45, 5200);
    addPartial(c, DRUM_SR, 3170, 0.25, 0.18);
    addPartial(c, DRUM_SR, 4730, 0.2, 0.12);
    burst(c, 33 + side, 0.4, 0.02, (n) => filter(n, DRUM_SR, 'high', 6000));
  }, 0.6)),
  crash: once(() => drum(2.6, 2, (c, side) => {
    burst(c, 41 + side, 1, 0.7, (n) => {
      filter(n, DRUM_SR, 'high', 2600);
      filter(n, DRUM_SR, 'low', 13000);
    });
    shimmer(c, 173 + side * 5, 0.8, 0.6, 3600);
    burst(c, 51 + side, 0.8, 0.05, (n) => filter(n, DRUM_SR, 'high', 1500));
  })),
  // The crash run backwards: a breath drawn before a downbeat. It lasts two
  // seconds and peaks at its end.
  swell: once(() => drum(2, 2, (c, side) => {
    burst(c, 61 + side, 1, 10, (n) => {
      filter(n, DRUM_SR, 'high', 1800);
      filter(n, DRUM_SR, 'low', 11000);
    });
    for (let i = 0; i < c.length; i++) c[i] *= Math.pow(i / c.length, 3);
  })),
  tom: once(() => drum(0.6, 1, (c) => {
    head(c, 210, 108, 0.05, 0.2, 1);
    burst(c, 71, 0.4, 0.02, (n) => filter(n, DRUM_SR, 'band', 1400, 0.6));
    softClip(c, 1.5);
  })),
  taiko: once(() => drum(1.3, 2, (c, side) => {
    head(c, 128, 66, 0.045, 0.32, 1);
    head(c, 200, 118 + side * 3, 0.03, 0.17, 0.5);
    burst(c, 81 + side, 0.7, 0.028, (n) => filter(n, DRUM_SR, 'low', 1500));
    burst(c, 83 + side, 0.22, 0.008, (n) => filter(n, DRUM_SR, 'band', 3500, 0.7));
    softClip(c, 1.6);
  })),
  boom: once(() => drum(3, 2, (c, side) => {
    head(c, 92, 33, 0.16, 0.95, 1);
    burst(c, 91 + side, 1.6, 0.55, (n) => {
      filter(n, DRUM_SR, 'low', 170);
      filter(n, DRUM_SR, 'low', 170);
    });
    softClip(c, 1.4);
  })),
  clap: once(() => drum(0.35, 2, (c, side) => {
    for (const [i, delay] of [0, 0.011, 0.023].entries()) {
      burst(c, 101 + i + side * 7, 0.7, i === 2 ? 0.07 : 0.007, (n) => filter(n, DRUM_SR, 'band', 1500, 0.8), delay);
    }
  })),
  shaker: once(() => drum(0.12, 1, (c) => {
    burst(c, 111, 1, 0.03, (n) => {
      filter(n, DRUM_SR, 'high', 5000);
      filter(n, DRUM_SR, 'peak', 7500, 1, 6);
    });
    for (let i = 0; i < 700; i++) c[i] *= i / 700;
  }, 0.5)),
  anvil: once(() => drum(1.2, 2, (c, side) => {
    for (const [f, a, tau] of [[523, 0.5, 0.3], [1187, 1, 0.22], [1911, 0.8, 0.16], [2740, 0.7, 0.12], [3989, 0.6, 0.08], [5420, 0.4, 0.05]]) {
      addPartial(c, DRUM_SR, f * (1 + side * 0.002), a, tau, side);
    }
    burst(c, 121 + side, 0.8, 0.01, (n) => filter(n, DRUM_SR, 'high', 2500));
  }, 0.7)),
  // Moving air, for the held places of the cold worlds. It loops.
  wind: {
    lo: 60, hi: 60, step: 1, loop: true,
    render: () => section(60, { size: 131072, cents: 1, amp: () => 0, breath: (f) => bump(f, 420, 190, 1) + bump(f, 900, 200, 0.35) + 0.02 * rollOff(f, 2500, 3) }),
  },
};

// The sampled pitch nearest to `midi`, which is the one a note plays from.
export function zoneOf(inst: InstrumentId, midi: number): number {
  const { lo, hi, step } = INSTRUMENTS[inst];
  const last = lo + Math.floor((hi - lo) / step) * step;
  return Math.min(last, Math.max(lo, lo + Math.round((midi - lo) / step) * step));
}
