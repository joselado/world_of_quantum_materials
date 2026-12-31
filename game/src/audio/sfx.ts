// Procedural one-shot sound effects (Web Audio API, no external assets),
// mirroring music.ts's synthesis style. Shares its AudioContext/noise
// buffer/drive curve via music.getSfxBus() rather than opening a second
// context, so these effects land on the same output graph -- downstream of
// music.duck(), and on a bus of their own beside the score's, so muting the
// music from Settings leaves these audible and they have a volume of their own.

import { music } from './music';

// Same silhouettes art/attackEffects.ts uses per move class -- one distinct
// travelling silhouette per ordinary quasiparticle class (see
// art/attackStyles.ts's EFFECT_STYLE for which class carries which), plus
// 'buffring' for Kondo's screening self-buffs (a single caster-centred
// wavefront, kept separate from plasmon's double-fronted 'ring'),
// beam/eruption for Landau's Analytic moves (a flashier, per-move rather
// than per-class pair: `skyfallBeam` gets 'beam', `groundEruption` gets
// 'eruption'), and meteor/nova for Skłodowska-Curie's Ultimate pair
// (`ultimateMeteor`/`ultimateNova`) -- the flashiest tier, a multi-second
// "summon" sequence well above every single-beat shape's ~700-900ms.
// 'burst' has no ordinary class mapped to it; it stays in the union as a
// still-playable silhouette (playBurst) available to future overrides.
export type AttackShape =
  | 'bolt'
  | 'lattice'
  | 'wave'
  | 'ring'
  | 'buffring'
  | 'flip'
  | 'combwave'
  | 'hop'
  | 'sever'
  | 'vortex'
  | 'rail'
  | 'helix'
  | 'swell'
  | 'mass'
  | 'braid'
  | 'split'
  | 'burst'
  | 'beam'
  | 'eruption'
  | 'meteor'
  | 'nova'
  | RegisteredShape;
export type RegisteredShape = 'maelstrom' | 'weave' | 'cataclysm';

// Which of the three base one-shot cues a single-beat shape launches with --
// each shape maps to whichever family its motion reads closest to: the
// zap for the focused/discrete travellers, the noise-sweep whoosh for the
// wave/ring family, the rumble for the massive/many-body cluster family.
// beam/eruption/meteor/nova have bespoke cues of their own below.
const RING_FAMILY = new Set<AttackShape>(['ring', 'buffring', 'wave', 'combwave', 'helix', 'swell']);
const BURST_FAMILY = new Set<AttackShape>(['burst', 'mass', 'braid', 'split', 'vortex']);

// A fast upward-sweeping, high-passed sawtooth "zap" -- the bolt family's
// launch cue (the focused/discrete travellers: bolt, lattice, hop, sever,
// rail, flip).
function playBoltSfx(ctx: AudioContext, dest: GainNode, t: number) {
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(220, t);
  osc.frequency.exponentialRampToValueAtTime(1500, t + 0.14);

  const filter = ctx.createBiquadFilter();
  filter.type = 'highpass';
  filter.frequency.value = 350;

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(0.32, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.2);

  osc.connect(filter);
  filter.connect(g);
  g.connect(dest);
  osc.start(t);
  osc.stop(t + 0.22);
}

// A bandpassed noise sweep plus a low sine "whomp" underneath -- the ring
// family's launch cue (the wave/wavefront shapes: ring, buffring, wave,
// combwave, helix, swell).
function playRingSfx(ctx: AudioContext, dest: GainNode, noiseBuffer: AudioBuffer, t: number) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.setValueAtTime(500, t);
  bandpass.frequency.exponentialRampToValueAtTime(2400, t + 0.3);
  bandpass.Q.value = 1.1;
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.001, t);
  noiseGain.gain.exponentialRampToValueAtTime(0.26, t + 0.05);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
  src.connect(bandpass);
  bandpass.connect(noiseGain);
  noiseGain.connect(dest);
  src.start(t);
  src.stop(t + 0.36);

  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(180, t);
  osc.frequency.exponentialRampToValueAtTime(65, t + 0.3);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.001, t);
  og.gain.exponentialRampToValueAtTime(0.28, t + 0.03);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
  osc.connect(og);
  og.connect(dest);
  osc.start(t);
  osc.stop(t + 0.34);
}

// A scatter of short bandpassed noise clicks at randomized pitches/offsets
// -- the burst family's launch cue (the massive/many-body cluster shapes:
// burst, mass, braid, split, vortex).
function playBurstSfx(ctx: AudioContext, dest: GainNode, noiseBuffer: AudioBuffer, t: number) {
  const hits = 6;
  for (let i = 0; i < hits; i++) {
    const st = t + (i / hits) * 0.22 + Math.random() * 0.03;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900 + Math.random() * 1400;
    bp.Q.value = 3;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, st);
    g.gain.exponentialRampToValueAtTime(0.2, st + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, st + 0.09);
    src.connect(bp);
    bp.connect(g);
    g.connect(dest);
    src.start(st);
    src.stop(st + 0.1);
  }
}

// A descending high whistle (something falling from a height) plus a
// high-passed noise trail -- the beam move (`skyfallBeam`).
function playBeamSfx(ctx: AudioContext, dest: GainNode, noiseBuffer: AudioBuffer, t: number) {
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(2200, t);
  osc.frequency.exponentialRampToValueAtTime(300, t + 0.32);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(0.24, t + 0.05);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
  osc.connect(g);
  g.connect(dest);
  osc.start(t);
  osc.stop(t + 0.36);

  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 1200;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.001, t);
  ng.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
  src.connect(hp);
  hp.connect(ng);
  ng.connect(dest);
  src.start(t);
  src.stop(t + 0.32);
}

// A rising, low-passed rumble (the ground itself building up) followed by a
// scatter of noise cracks (shards bursting up out of it) -- the eruption move
// (`groundEruption`).
function playEruptionSfx(ctx: AudioContext, dest: GainNode, noiseBuffer: AudioBuffer, t: number) {
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(50, t);
  osc.frequency.exponentialRampToValueAtTime(180, t + 0.28);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 500;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(0.32, t + 0.1);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
  osc.connect(filter);
  filter.connect(g);
  g.connect(dest);
  osc.start(t);
  osc.stop(t + 0.36);

  const hits = 5;
  for (let i = 0; i < hits; i++) {
    const st = t + 0.18 + (i / hits) * 0.16 + Math.random() * 0.02;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 700 + Math.random() * 1200;
    bp.Q.value = 2.5;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, st);
    ng.gain.exponentialRampToValueAtTime(0.22, st + 0.01);
    ng.gain.exponentialRampToValueAtTime(0.001, st + 0.1);
    src.connect(bp);
    bp.connect(ng);
    ng.connect(dest);
    src.start(st);
    src.stop(st + 0.11);
  }
}

// A layered rising tone (two detuned sawtooths sweeping up together) plus a
// sub-bass rumble underneath -- the launch cue for `ultimateMeteor`'s
// multi-second summon-circle buildup (art/attackEffects.ts's playMeteor).
// Deliberately bigger and slower-building than playBeamSfx: this plays once,
// up front, the instant the whole sequence starts (same convention every
// other shape's launch sfx follows), so it has to carry the "something huge
// is charging" feeling on its own well before the visual payoff lands.
function playMeteorSfx(ctx: AudioContext, dest: GainNode, noiseBuffer: AudioBuffer, t: number) {
  [0, 6].forEach((detune) => {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.detune.value = detune;
    osc.frequency.setValueAtTime(70, t);
    osc.frequency.exponentialRampToValueAtTime(680, t + 1.3);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.2, t + 0.7);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
    osc.connect(g);
    g.connect(dest);
    osc.start(t);
    osc.stop(t + 1.42);
  });

  const sub = ctx.createOscillator();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(36, t);
  sub.frequency.linearRampToValueAtTime(58, t + 1.5);
  const subGain = ctx.createGain();
  subGain.gain.setValueAtTime(0.001, t);
  subGain.gain.exponentialRampToValueAtTime(0.42, t + 0.35);
  subGain.gain.exponentialRampToValueAtTime(0.06, t + 1.5);
  sub.connect(subGain);
  subGain.connect(dest);
  sub.start(t);
  sub.stop(t + 1.55);

  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true; // the buffer is one second long, this layer 1.4
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(180, t);
  lp.frequency.exponentialRampToValueAtTime(2600, t + 1.1);
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.001, t);
  ng.gain.exponentialRampToValueAtTime(0.16, t + 0.8);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 1.35);
  src.connect(lp);
  lp.connect(ng);
  ng.connect(dest);
  src.start(t);
  src.stop(t + 1.4);
}

// A shimmering, slowly widening cluster of tones (a chord blooming outward
// rather than meteor's single sweeping line) plus the same sub-bass rumble --
// the launch cue for `ultimateNova`'s outward-building summon sequence.
// Voiced as a spreading interval (root/fifth/octave staggered in) rather than
// meteor's unison-detuned pair, so the two moves' cues are distinguishable by
// ear alone.
function playNovaSfx(ctx: AudioContext, dest: GainNode, noiseBuffer: AudioBuffer, t: number) {
  const partials = [220, 330, 440];
  partials.forEach((freq, i) => {
    const start = t + i * 0.18;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, start);
    osc.frequency.exponentialRampToValueAtTime(freq * 2.1, start + 1.1);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, start);
    g.gain.exponentialRampToValueAtTime(0.16, start + 0.5);
    g.gain.exponentialRampToValueAtTime(0.001, start + 1.3);
    osc.connect(g);
    g.connect(dest);
    osc.start(start);
    osc.stop(start + 1.35);
  });

  const sub = ctx.createOscillator();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(40, t);
  sub.frequency.linearRampToValueAtTime(64, t + 1.5);
  const subGain = ctx.createGain();
  subGain.gain.setValueAtTime(0.001, t);
  subGain.gain.exponentialRampToValueAtTime(0.4, t + 0.4);
  subGain.gain.exponentialRampToValueAtTime(0.06, t + 1.5);
  sub.connect(subGain);
  subGain.connect(dest);
  sub.start(t);
  sub.stop(t + 1.55);

  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true; // the buffer is one second long, this layer 1.45
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.setValueAtTime(600, t);
  bp.frequency.exponentialRampToValueAtTime(3400, t + 1.2);
  bp.Q.value = 0.8;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.001, t);
  ng.gain.exponentialRampToValueAtTime(0.15, t + 0.9);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
  src.connect(bp);
  bp.connect(ng);
  ng.connect(dest);
  src.start(t);
  src.stop(t + 1.45);
}

export function playAttackSfx(shape: AttackShape) {
  const { ctx, dest, noiseBuffer } = music.getSfxBus();
  const t = ctx.currentTime;
  if (RING_FAMILY.has(shape)) playRingSfx(ctx, dest, noiseBuffer, t);
  else if (BURST_FAMILY.has(shape)) playBurstSfx(ctx, dest, noiseBuffer, t);
  else if (shape === 'beam') playBeamSfx(ctx, dest, noiseBuffer, t);
  else if (shape === 'eruption') playEruptionSfx(ctx, dest, noiseBuffer, t);
  else if (shape === 'meteor') playMeteorSfx(ctx, dest, noiseBuffer, t);
  else if (shape === 'nova') playNovaSfx(ctx, dest, noiseBuffer, t);
  else playBoltSfx(ctx, dest, t);
}

// A short descending noise/tone cue, clearly reading as "failed" rather than
// "landed" -- plays instead of the normal impact thud (playImpactSfx) when an
// Ultimate move whiffs (all 3 questions weren't answered correctly), since
// playImpactSfx's power param floors at 0.6 and would otherwise still play a
// minimum-strength hit even for a 0-damage whiff.
export function playFizzleSfx() {
  const { ctx, dest, noiseBuffer } = music.getSfxBus();
  const t = ctx.currentTime;

  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(320, t);
  osc.frequency.exponentialRampToValueAtTime(70, t + 0.35);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(0.24, t + 0.03);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
  osc.connect(g);
  g.connect(dest);
  osc.start(t);
  osc.stop(t + 0.42);

  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(1800, t);
  lp.frequency.exponentialRampToValueAtTime(200, t + 0.35);
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.001, t);
  ng.gain.exponentialRampToValueAtTime(0.14, t + 0.02);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
  src.connect(lp);
  lp.connect(ng);
  ng.connect(dest);
  src.start(t);
  src.stop(t + 0.34);
}

// A punchy pitch-dropping thump plus a short high-passed noise crack, on
// arrival -- scaled by the hit's relative power so a big move lands heavier
// than a weak one. `power` is the move's damage relative to a "typical" hit
// (1 = average).
export function playImpactSfx(power = 1) {
  const { ctx, dest, noiseBuffer } = music.getSfxBus();
  const t = ctx.currentTime;
  const p = Math.min(1.6, Math.max(0.6, power));

  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(150 * p, t);
  osc.frequency.exponentialRampToValueAtTime(40, t + 0.16);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.001, t);
  og.gain.exponentialRampToValueAtTime(0.5 * p, t + 0.008);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
  osc.connect(og);
  og.connect(dest);
  osc.start(t);
  osc.stop(t + 0.22);

  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 900;
  const ng = ctx.createGain();
  ng.gain.setValueAtTime(0.001, t);
  ng.gain.exponentialRampToValueAtTime(0.3 * p, t + 0.005);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
  src.connect(hp);
  hp.connect(ng);
  ng.connect(dest);
  src.start(t);
  src.stop(t + 0.12);
}

// A warm layered bell (three detuned sines decaying at slightly different
// rates) for a guardian's shop/panel opening, played by what opens the panel
// (OverworldScene.openGuardian, the Lab's guardian avatars) and not by the
// panel itself, which rebuilds on every click -- a small "divine" flourish
// shared by every guardian's panel regardless of avatar style, from a
// floating, god-like robed figure (Noether, Bloch, Franklin, ...) to
// Feynman's own diagram-construct avatar (art/feynman.ts).
export function playGuardianChime() {
  const { ctx, dest } = music.getSfxBus();
  const t = ctx.currentTime;
  const partials = [660, 990, 1320];
  partials.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const g = ctx.createGain();
    const start = t + i * 0.07;
    g.gain.setValueAtTime(0.001, start);
    g.gain.exponentialRampToValueAtTime(0.22 / (i + 1), start + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, start + 1.1);
    osc.connect(g);
    g.connect(dest);
    osc.start(start);
    osc.stop(start + 1.15);
  });
}

// One enveloped oscillator, the grain the short cues below are made of: up in
// `attack` seconds, down to nothing at `length`, gliding from `from` Hz to `to`.
interface Tone {
  at: number;
  from: number;
  to?: number;
  length: number;
  gain: number;
  type?: OscillatorType;
  attack?: number;
}

function playTone(ctx: AudioContext, dest: AudioNode, { at, from, to = from, length, gain, type = 'sine', attack = 0.006 }: Tone) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + length);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(gain, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(g);
  g.connect(dest);
  osc.start(at);
  osc.stop(at + length + 0.02);
}

// A button going down, which every plate in the game plays by itself
// (ui/plates.ts). It is heard thousands of times in a run, so it is short and
// quiet; the bright button a panel is there for answers a fifth higher.
export function playPressSfx(primary = false) {
  const { ctx, dest } = music.getSfxBus();
  const at = ctx.currentTime;
  playTone(ctx, dest, { at, from: 740, to: 560, length: 0.08, gain: 0.26, type: 'triangle', attack: 0.003 });
  if (primary) playTone(ctx, dest, { at: at + 0.03, from: 1110, length: 0.18, gain: 0.17 });
}

// A question answered: two clear notes a fifth apart going up, or two dull ones
// a semitone apart going down. It goes with the fire the answer lights on the
// player's crystal (art/answerAuras.ts), up in gold or down in purple. `delay`
// is in seconds, for a cue that waits for its screen to be uncovered.
export function playAnswerSfx(correct: boolean, delay = 0) {
  const { ctx, dest } = music.getSfxBus();
  const at = ctx.currentTime + delay;
  if (correct) {
    [659.3, 987.8].forEach((from, i) => {
      playTone(ctx, dest, { at: at + i * 0.09, from, length: 0.42, gain: 0.17, type: 'triangle' });
      playTone(ctx, dest, { at: at + i * 0.09, from: from * 2, length: 0.3, gain: 0.05 });
    });
    return;
  }
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 900;
  lowpass.connect(dest);
  [233.1, 220].forEach((from, i) => {
    playTone(ctx, lowpass, { at: at + i * 0.13, from, to: from * 0.94, length: 0.34, gain: 0.26, type: 'triangle', attack: 0.012 });
  });
}

// A cloud of qumatessence taken in: three glassy notes running up, each half
// as long as the ear needs to count them.
export function playPickupSfx() {
  const { ctx, dest } = music.getSfxBus();
  const at = ctx.currentTime;
  [784, 1174.7, 1568].forEach((from, i) => {
    playTone(ctx, dest, { at: at + i * 0.05, from, length: 0.3, gain: 0.2 });
  });
}

// A battle breaking in, under the front of facets that sweeps the screen
// (ui/sceneChange.ts): a rush of air that rises with the sweep, and a hard
// open fifth where the front arrives.
export function playEncounterSfx() {
  const { ctx, dest, noiseBuffer } = music.getSfxBus();
  const at = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.Q.value = 1.4;
  bandpass.frequency.setValueAtTime(300, at);
  bandpass.frequency.exponentialRampToValueAtTime(4200, at + 0.28);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(0.34, at + 0.24);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
  src.connect(bandpass);
  bandpass.connect(g);
  g.connect(dest);
  src.start(at);
  src.stop(at + 0.52);
  for (const from of [146.8, 220, 440]) {
    playTone(ctx, dest, { at: at + 0.24, from, length: 0.5, gain: 0.11, type: 'sawtooth', attack: 0.01 });
  }
}

// Before a last fight (scenes/battle/meeting.ts): two low beats like a heart, and over
// them an open fifth that climbs as the opponent comes nearer (`near` from 0 to 1).
export function playNearerSfx(near: number) {
  const { ctx, dest } = music.getSfxBus();
  const at = ctx.currentTime + 0.02;
  for (const [after, gain] of [[0, 0.5], [0.32, 0.34]]) playTone(ctx, dest, { at: at + after, from: 74, to: 40, length: 0.42, gain, attack: 0.012 });
  const root = 110 * 2 ** ((Math.round(near * 3) * 2) / 12);
  for (const note of [root, root * 1.5]) playTone(ctx, dest, { at: at + 0.1, from: note, length: 2.1, gain: 0.05 + 0.05 * near, type: 'triangle', attack: 0.7 });
}

// How a fight ended, over a score that steps back for it. Won: a major chord
// built from below, its last note held. Lost: a falling line of three soft low
// notes, each beside a slightly detuned copy that beats against it, as a phase
// that slips away.
const RESULT_MS = 1700;
export function playVictorySfx() {
  music.duck(RESULT_MS, 0.12);
  const { ctx, dest } = music.getSfxBus();
  const at = ctx.currentTime + 0.05;
  [392, 493.9, 587.3, 784].forEach((from, i, all) => {
    const last = i === all.length - 1;
    const t = at + i * 0.12;
    playTone(ctx, dest, { at: t, from, length: last ? 1.2 : 0.5, gain: 0.18, type: 'triangle' });
    playTone(ctx, dest, { at: t, from: from * 2, length: last ? 0.9 : 0.3, gain: 0.05 });
  });
  for (const from of [196, 293.7]) playTone(ctx, dest, { at: at + 0.36, from, length: 1.2, gain: 0.12, type: 'triangle', attack: 0.03 });
}

export function playDefeatSfx() {
  music.duck(RESULT_MS, 0.12);
  const { ctx, dest } = music.getSfxBus();
  const at = ctx.currentTime + 0.05;
  [293.7, 233.1, 196].forEach((from, i, all) => {
    const length = i === all.length - 1 ? 1.1 : 0.55;
    for (const pitch of [from, from * 1.012]) {
      playTone(ctx, dest, { at: at + i * 0.26, from: pitch, to: pitch * 0.985, length, gain: 0.15, type: 'triangle', attack: 0.03 });
    }
  });
}
