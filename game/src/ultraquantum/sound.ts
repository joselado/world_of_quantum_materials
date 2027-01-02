import { landsAfterMs, isUltimateShape } from '../art/attackEffects';
import { playLanding, playQuantumLaunch, prepareQuantum } from '../audio/cueBank';
import { music } from '../audio/music';
import { BREATH_MS, playAttackSfx, type AttackShape } from '../audio/sfx';
import type { Stage } from './attacks';

// The score goes down under a cast. A demonstration comes again and again for as long as its
// panel is open, and can end at any moment, so there the score stays as it is.
export function dipScore(stage: Stage, ms: number, depth?: number) {
  if (!stage.shown) music.duck(ms, depth);
}

// The ultraquantum form of an attack is heard as its ordinary one with a layer added
// (audio/cueBank.ts), and the songs below lie under it. The launch comes as long before
// the strike as in the ordinary attack, and an Ultimate builds up all of the way to it.
// `beats` go into the timeline of the attack, and `land` is for each strike.
export function quantumCue(stage: Stage, shape: AttackShape, strike: number): { beats: [number, () => void][]; land: (power?: number) => void } {
  const long = isUltimateShape(shape);
  // These two bring the sound of their coming with them.
  const own = long || shape === 'maelstrom' || shape === 'weave';
  prepareQuantum(shape, !own);
  if (shape === 'meteor' || shape === 'nova') playAttackSfx(shape, strike);
  return {
    beats: long
      ? [[strike - BREATH_MS, () => dipScore(stage, 2600, 0.06)]]
      : own
      ? []
      : [[Math.max(0, strike - landsAfterMs(shape)), () => playQuantumLaunch(shape)]],
    land: (power = 1) => playLanding(shape, power, true),
  };
}

// The state taking hold: an open chord that climbs and widens, over a rush of
// air that turns with the whirl.
export function playStateSfx() {
  const { ctx, dest, noiseBuffer } = music.getSfxBus();
  const at = ctx.currentTime;
  [146.8, 220, 293.7, 440, 587.3, 880].forEach((note, i) => {
    const osc = ctx.createOscillator();
    osc.type = i < 2 ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(note * 0.5, at + i * 0.05);
    osc.frequency.exponentialRampToValueAtTime(note, at + 0.45 + i * 0.05);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at + i * 0.05);
    g.gain.exponentialRampToValueAtTime(0.13, at + 0.4 + i * 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 1.7);
    osc.connect(g).connect(dest);
    osc.start(at + i * 0.05);
    osc.stop(at + 1.75);
  });
  const air = ctx.createBufferSource();
  air.buffer = noiseBuffer;
  air.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 2.2;
  band.frequency.setValueAtTime(300, at);
  for (let i = 1; i <= 6; i++) band.frequency.linearRampToValueAtTime(i % 2 ? 1500 + 200 * i : 600 + 200 * i, at + i * 0.18);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(0.16, at + 0.4);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 1.3);
  air.connect(band).connect(g).connect(dest);
  air.start(at);
  air.stop(at + 1.35);
}

// The state ends by the player's own hand: the chord sinks back.
export function playLeaveSfx() {
  [587.3, 440, 293.7].forEach((note, i) => voice('sine', note, note / 2, i * 60, 620, 0.09, 0.05));
  rush(2400, 260, 520, 0.1, 0.05);
}

// The sounds of the ultraquantum attacks. One voice is a note that swells and
// dies, and everything below is made of them and of filtered air.
function voice(type: OscillatorType, from: number, to: number, at: number, ms: number, peak: number, swell = 0.3) {
  const { ctx, dest } = music.getSfxBus();
  const [t, end] = [ctx.currentTime + at / 1000, ctx.currentTime + (at + ms) / 1000];
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, end);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + (ms / 1000) * swell);
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  osc.connect(g).connect(dest);
  osc.start(t);
  osc.stop(end + 0.05);
}

function rush(from: number, to: number, ms: number, peak: number, swell: number) {
  const { ctx, dest, noiseBuffer } = music.getSfxBus();
  const [t, end] = [ctx.currentTime, ctx.currentTime + ms / 1000];
  const air = ctx.createBufferSource();
  air.buffer = noiseBuffer;
  air.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 0.9;
  band.frequency.setValueAtTime(from, t);
  band.frequency.exponentialRampToValueAtTime(to, end);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + (ms / 1000) * swell);
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  air.connect(band).connect(g).connect(dest);
  air.start(t);
  air.stop(end + 0.05);
}

// A ball of light that breathes, each breath higher than the last.
export function playBreathSfx(ms: number) {
  [220, 277.2, 329.6, 440].forEach((note, i) => voice('sine', note * 0.75, note, (i * ms) / 5, ms * 0.42, 0.12, 0.6));
  rush(240, 2400, ms, 0.1, 0.9);
}

// The light of the sky and of the land on their way to each other: one line
// climbs while the other one comes down, to the same chord.
export function playRiseSfx(ms: number) {
  [73.4, 110, 146.8, 220].forEach((note, i) => voice('triangle', note * 0.5, note, i * 160, ms - i * 160, 0.09, 0.92));
  [880, 1174.7, 1760].forEach((note, i) => voice('sine', note * 1.6, note, i * 220, ms - i * 220, 0.035, 0.9));
  rush(180, 3200, ms, 0.14, 0.93);
}

// They meet: an open chord over the blow itself, higher with each wave.
export function playMeetingSfx(wave: number) {
  const step = [1, 9 / 8, 5 / 4, 3 / 2][wave];
  [146.8, 220, 293.7, 440, 587.3].forEach((note, i) => voice(i < 2 ? 'triangle' : 'sine', note * step, note * step, i * 22, 1300, 0.09, 0.03));
  rush(2600, 160, 1000, 0.14, 0.02);
}

// A whirl closes: air that turns faster and faster, and two notes that run into
// one.
export function playClosingSfx(ms: number) {
  voice('sine', 196, 392, 0, ms, 0.13, 0.85);
  voice('sine', 587.3, 392, 0, ms, 0.08, 0.85);
  voice('triangle', 98, 196, 0, ms, 0.1, 0.8);
  const { ctx, dest, noiseBuffer } = music.getSfxBus();
  const [t, end] = [ctx.currentTime, ctx.currentTime + ms / 1000];
  const air = ctx.createBufferSource();
  air.buffer = noiseBuffer;
  air.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.Q.value = 1.8;
  band.frequency.setValueAtTime(420, t);
  // Each turn is shorter than the one before.
  let [at, up] = [0, true];
  for (let turn = 0.3; at < 0.97; turn *= 0.74, up = !up) {
    at = Math.min(1, at + Math.max(0.05, turn));
    band.frequency.linearRampToValueAtTime((up ? 1500 : 600) * (1 + at), t + (at * ms) / 1000);
  }
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.2, t + (0.85 * ms) / 1000);
  g.gain.exponentialRampToValueAtTime(0.0001, end);
  air.connect(band).connect(g).connect(dest);
  air.start(t);
  air.stop(end + 0.05);
}

// The whole land turns: a low chord that swells, under air that rises with the
// speed.
export function playWhirlSfx(ms: number) {
  [65.4, 98, 130.8, 196, 293.7].forEach((note, i) => voice(i < 3 ? 'triangle' : 'sine', note * 0.75, note, i * 180, ms - i * 180, i < 3 ? 0.09 : 0.045, 0.93));
  rush(140, 1800, ms, 0.13, 0.95);
}

// The light of the sky comes down and that of the land rises, for `ms`, to one
// chord.
export function playDescentSfx(ms: number) {
  [110, 164.8, 220].forEach((note, i) => voice('triangle', note * 0.5, note, i * 140, ms - i * 140, 0.07, 0.94));
  [659.3, 880].forEach((note, i) => voice('sine', note * 1.5, note, i * 200, ms - i * 200, 0.03, 0.92));
  rush(200, 2600, ms, 0.1, 0.94);
}

// The light has shrunk to one point and falls.
export function playFallSfx(ms: number) {
  voice('sine', 2400, 180, 0, ms, 0.14, 0.7);
  rush(5200, 500, ms, 0.2, 0.8);
}

// The last wave: over the blow a chord that opens upward note
// after note, over five octaves, and stays while the sky does.
export function playGlorySfx(ms: number) {
  voice('triangle', 73.4, 73.4, 60, ms, 0.12, 0.05);
  [110, 146.8, 220, 293.7, 370, 440, 587.3, 740, 880, 1174.7].forEach((note, i) => {
    const at = 90 + i * 150;
    voice(i < 3 ? 'triangle' : 'sine', note, note, at, ms - at, 0.065, 0.12);
    // A second voice a little beside it, so that the chord moves.
    voice('sine', note * 1.004, note * 1.004, at + 40, ms - at - 40, 0.035, 0.3);
  });
  rush(3600, 120, 2600, 0.16, 0.01);
}

// The light of a mirage goes over to the player: a slow chord that climbs,
// one note for each few of the nodes that arrive.
export function playGiftSfx() {
  [293.7, 370, 440, 587.3, 740, 880, 1174.7].forEach((note, i) => voice('sine', note * 0.98, note, 250 + i * 210, 1500, 0.1, 0.35));
  voice('triangle', 146.8, 220, 0, 2600, 0.1, 0.5);
}

// Three voices that pass each other, each a step higher than the one before by the
// ratio of two neighboring Fibonacci numbers, 3/2, 5/3 and 8/5.
export function playWeaveSfx(ms: number) {
  [220, 330, 366.7, 352].forEach((note, i) => voice('sine', note, note * [1.6, 5 / 3, 1.5, 2][i], (i * ms) / 9, ms * 0.8, 0.1, 0.7));
  [1100, 1650, 1760].forEach((note, i) => voice('sine', note, note, (0.2 + 0.23 * i) * ms, 0.35 * ms, 0.035, 0.08));
  rush(500, 2800, ms, 0.07, 0.85);
}

// The songs of the attacks that are made of parts (forms/). One gathers and one
// strikes, and both have the same notes, so an attack is known by its tune.
export interface Song {
  // The lowest note, and the others over it.
  root: number;
  chord: number[];
  type?: OscillatorType;
  // How a note comes: it glides from this share of itself.
  glide?: number;
  // Notes of their own in the gathering, one for each beat of what is seen, as
  // shares of the way to the strike.
  beats?: number[];
  // The air under it, from and to.
  air?: [number, number];
}

export function playGatherSong({ root, chord, type = 'sine', glide = 0.5, beats, air = [240, 2200] }: Song, ms: number) {
  if (beats) beats.forEach((at, i) => voice(type, root * chord[i % chord.length] * 2, root * chord[i % chord.length] * 2, at * ms, 260, 0.11, 0.04));
  chord.forEach((step, i) => voice(i ? 'sine' : 'triangle', root * step * glide, root * step, (i * ms) / (2.2 * chord.length), ms - (i * ms) / (2.2 * chord.length), beats ? 0.05 : 0.09, 0.9));
  rush(air[0], air[1], ms, 0.1, 0.93);
}

export function playStrikeSong({ root, chord, type = 'sine', air = [240, 2200] }: Song, wave: number, last: boolean, ms: number) {
  const step = [1, 9 / 8, 5 / 4, 3 / 2][wave];
  // The notes climb one after the other, and the last strike goes on an octave
  // higher.
  const notes = last ? [...chord, ...chord.map((c) => 2 * c)] : chord;
  const long = last ? Math.min(2600, 0.75 * ms) : 520;
  notes.forEach((c, i) => {
    const at = i * (last ? 70 : 34);
    voice(i ? type : 'triangle', root * c * step, root * c * step, at, long, 0.36 / (notes.length + 1), 0.05);
  });
  rush(air[1] * 1.3, 170, last ? 1300 : 650, 0.12, 0.02);
}

// A giant of the last fight stands up: a low swell that opens into a wide chord.
export function playGiantSfx(wide: boolean) {
  const root = wide ? 55 : 73.4;
  [1, 1.5, 2, 3, 4, 5].forEach((k, i) => voice(i < 2 ? 'triangle' : 'sine', root * k * 0.98, root * k, i * 130, wide ? 3400 : 2600, 0.12, 0.45));
  rush(120, wide ? 1500 : 900, 2200, 0.1, 0.6);
}

// A world lights up on the third giant. The ten make a scale that climbs with the
// road.
const STEPS = [0, 2, 4, 7, 9, 12, 14, 16, 19, 24];
export function playLitSfx(world: number) {
  const note = 293.7 * 2 ** (STEPS[world - 1] / 12);
  [1, 1.5, 2].forEach((k, i) => voice('sine', note * k, note * k, i * 90, 1500, 0.1, 0.04));
}
