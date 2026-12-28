import { music } from '../audio/music';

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

// They meet: a deep swell under an open chord, higher with each wave.
export function playMeetingSfx(wave: number) {
  const step = [1, 9 / 8, 5 / 4, 3 / 2][wave];
  voice('sine', 82, 34, 0, 800, 0.45, 0.01);
  [146.8, 220, 293.7, 440, 587.3].forEach((note, i) => voice(i < 2 ? 'triangle' : 'sine', note * step, note * step, i * 22, 1300, 0.09, 0.03));
  rush(2600, 160, 1000, 0.24, 0.02);
}

// The light has shrunk to one point and falls.
export function playFallSfx(ms: number) {
  voice('sine', 2400, 180, 0, ms, 0.14, 0.7);
  rush(5200, 500, ms, 0.2, 0.8);
}

// The last wave: the deepest swell, and over it a chord that opens upward note
// after note, over five octaves, and stays while the sky does.
export function playGlorySfx(ms: number) {
  voice('sine', 98, 27, 0, 2400, 0.6, 0.004);
  voice('triangle', 73.4, 73.4, 60, ms, 0.12, 0.05);
  [110, 146.8, 220, 293.7, 370, 440, 587.3, 740, 880, 1174.7].forEach((note, i) => {
    const at = 90 + i * 150;
    voice(i < 3 ? 'triangle' : 'sine', note, note, at, ms - at, 0.065, 0.12);
    // A second voice a little beside it, so that the chord moves.
    voice('sine', note * 1.004, note * 1.004, at + 40, ms - at - 40, 0.035, 0.3);
  });
  rush(3600, 120, 2600, 0.32, 0.01);
}
