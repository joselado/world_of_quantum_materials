// What the great attacks sound like where they land: the two Analytic ones and the
// Ultimates, and the edition's own three. Each is a stack of layers, a sharp crack, a
// body of driven noise, a drop into the deep, a rumble with stone falling in it and
// the room answering. All go through a curve that saturates, because the
// loudspeaker of a phone gives nothing under 200 Hz: what is felt there on a computer
// is heard on a phone as its overtones, from 200 to 1500 Hz.
//
// A blast is too many nodes to start in the frame of a hit, so audio/cueBank.ts
// renders each into a buffer while the attack is still on its way.

export type Blast = 'beam' | 'eruption' | 'maelstrom' | 'weave' | 'meteor' | 'nova' | 'cataclysm';

interface Voice {
  // Milliseconds after the hit, how long, and until it is at its loudest.
  at?: number;
  ms: number;
  attack?: number;
  from: number;
  to: number;
  peak: number;
  pan?: number;
  // Through the hard curve, for grit and overtones.
  hard?: boolean;
}

function toolsFor(ctx: BaseAudioContext, dest: AudioNode, noise: AudioBuffer, loud: number, wet: number, seed: number) {
  const curve = (amount: number) => Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(amount * (i / 512 - 1)) / Math.tanh(amount));
  const through = (amount: number, gain: number, to: AudioNode) => {
    const [push, shaper] = [ctx.createGain(), ctx.createWaveShaper()];
    push.gain.value = gain;
    shaper.curve = curve(amount);
    push.connect(shaper).connect(to);
    return push;
  };
  // Everything ends in one soft curve, so no stack of layers can clip.
  const level = ctx.createGain();
  level.gain.value = loud;
  level.connect(dest);
  const out = through(1.4, 1, level);
  // Behind the hard curve the deep is thinned and the middle lifted, or a drop would
  // bury everything that a small loudspeaker can give.
  const [thin, lift] = [ctx.createBiquadFilter(), ctx.createBiquadFilter()];
  [thin.type, thin.frequency.value, thin.gain.value] = ['lowshelf', 190, -9];
  [lift.type, lift.frequency.value, lift.Q.value, lift.gain.value] = ['peaking', 620, 0.5, 5];
  thin.connect(lift).connect(out);
  const hard = through(4, 1, thin);
  if (wet) {
    // The room: two walls, further off to the right than to the left, and what goes
    // on between them. Delays, since a convolver with a room's answer is transformed
    // on the main thread, which costs a phone several frames.
    const [send, dark] = [ctx.createGain(), ctx.createBiquadFilter()];
    send.gain.value = 0.34 * wet;
    [dark.type, dark.frequency.value] = ['lowpass', 2400];
    hard.connect(dark).connect(send);
    const wall = (ms: number, gain: number, pan: number, again: number) => {
      const [delay, back, level, side] = [ctx.createDelay(1), ctx.createGain(), ctx.createGain(), ctx.createStereoPanner()];
      [delay.delayTime.value, back.gain.value, level.gain.value, side.pan.value] = [ms / 1000, again, gain, pan];
      send.connect(delay).connect(level).connect(side).connect(out);
      delay.connect(back).connect(delay);
    };
    for (const [ms, gain, pan] of [[87, 0.45, -0.8], [104, 0.45, 0.8], [206, 0.3, -0.8], [231, 0.3, 0.8]]) wall(ms, gain, pan, 0);
    for (const [ms, pan] of [[29.7, -0.7], [37.1, 0.7], [41.1, -0.3], [43.7, 0.4], [53.1, 0]]) wall(ms, 0.24, pan, 10 ** ((-3 * ms) / 1700));
  }
  const envelope = ({ at = 0, ms, attack = 2, peak, pan = 0, hard: driven }: Voice) => {
    const [t, end] = [at / 1000, (at + ms) / 1000];
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack / 1000);
    g.gain.exponentialRampToValueAtTime(0.0008 * peak, end);
    const side = ctx.createStereoPanner();
    side.pan.value = pan;
    g.connect(side).connect(driven ? hard : out);
    return { t, end, g };
  };
  let s = seed;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const air = (voice: Voice & { type?: BiquadFilterType; q?: number }) => {
    const { type = 'lowpass', q = 0.7, from, to } = voice;
    const { t, end, g } = envelope(voice);
    const [src, filter] = [ctx.createBufferSource(), ctx.createBiquadFilter()];
    src.buffer = noise;
    src.loop = true;
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t);
    filter.frequency.exponentialRampToValueAtTime(to, end);
    src.connect(filter).connect(g);
    src.start(t, rand());
    src.stop(end);
    return g;
  };
  const tone = (voice: Voice & { type?: OscillatorType }) => {
    const { type = 'sine', from, to, ms } = voice;
    const { t, end, g } = envelope(voice);
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    // It drops at once and then stays low.
    osc.frequency.exponentialRampToValueAtTime(to, t + (0.45 * ms) / 1000);
    osc.connect(g);
    osc.start(t);
    osc.stop(end);
    return g;
  };
  return {
    air,
    tone,
    rand,
    // Stone that comes down again: dull blocks and small sharp splinters, thinning out.
    stones(n: number, from: number, to: number, peak: number) {
      for (let i = 0; i < n; i++) {
        const u = rand();
        const at = from + (to - from) * ((i + u) / n) ** 1.35;
        const pan = 1.7 * (rand() - 0.5);
        const soft = peak * (1 - (0.6 * i) / n);
        const pitch = 500 * 6 ** rand();
        air({ at, ms: 45 + 60 * rand(), type: 'bandpass', q: 2.2, from: pitch, to: 0.6 * pitch, peak: soft, pan });
        if (i % 4 === 0) tone({ at, ms: 170, type: 'triangle', from: 190 + 90 * rand(), to: 62, peak: 0.55 * soft, pan, hard: true });
      }
    },
  };
}

type Tools = ReturnType<typeof toolsFor>;

// The seconds each lasts, how loud it is, how much of it the room gives back, and its layers.
export const BLASTS: Record<Blast, { seconds: number; loud: number; wet: number; layers: (tools: Tools) => void }> = {
  // A column of light that hits the floor: bright and quick.
  beam: {
    seconds: 1.1,
    loud: 0.44,
    wet: 0.05,
    layers: ({ air, tone }) => {
      air({ type: 'highpass', from: 2200, to: 3800, ms: 50, peak: 0.55 });
      air({ from: 5200, to: 460, ms: 340, peak: 0.62, hard: true });
      tone({ from: 190, to: 52, ms: 340, peak: 0.36, hard: true });
      tone({ type: 'triangle', from: 660, to: 296, ms: 300, peak: 0.42 });
      air({ type: 'bandpass', q: 3, from: 3400, to: 1500, ms: 620, attack: 30, peak: 0.12 });
    },
  },
  // The ground bursts: dark, with shards after it.
  eruption: {
    seconds: 1.4,
    loud: 0.46,
    wet: 0.05,
    layers: ({ air, tone, stones }) => {
      air({ type: 'highpass', from: 1300, to: 1300, ms: 45, peak: 0.42 });
      air({ from: 1900, to: 240, ms: 460, peak: 0.72, hard: true });
      tone({ from: 150, to: 44, ms: 480, peak: 0.42, hard: true });
      stones(12, 90, 900, 0.3);
    },
  },
  // Everything runs together with one dull blow, and goes on turning around it.
  maelstrom: {
    seconds: 2.4,
    loud: 0.46,
    wet: 0.09,
    layers: ({ air, tone }) => {
      air({ type: 'highpass', from: 1500, to: 1500, ms: 45, peak: 0.5 });
      air({ from: 2300, to: 220, ms: 560, peak: 0.85, hard: true });
      tone({ from: 132, to: 42, ms: 700, peak: 0.42, hard: true });
      // Gusts that pass from side to side, each later than the one before.
      let at = 60;
      for (let i = 0; i < 12; i++) {
        const gap = 72 * 1.155 ** i;
        air({ at, ms: 1.7 * gap, attack: 0.6 * gap, type: 'bandpass', q: 1.3, from: 1150 * 0.9 ** i, to: 640 * 0.9 ** i, peak: 0.7 * 0.87 ** i, pan: i % 2 ? 0.8 : -0.8, hard: true });
        at += gap;
      }
    },
  },
  // Three cuts, at 1, 2 and 3 steps like the Fibonacci numbers, each a note higher by
  // the ratio of two of them, and the last goes through.
  weave: {
    seconds: 1.5,
    loud: 0.46,
    wet: 0.06,
    layers: ({ air, tone, stones }) => {
      [0, 55, 165].forEach((at, i) => {
        const last = i === 2;
        const note = 233 * [1, 3 / 2, 8 / 5][i];
        air({ at, type: 'highpass', from: 2600, to: 1500, ms: 60, peak: last ? 0.5 : 0.36, pan: [-0.6, 0.6, 0][i] });
        air({ at, type: 'bandpass', q: 1.1, from: 4200, to: 500, ms: last ? 330 : 120, peak: last ? 0.55 : 0.4, pan: [-0.5, 0.5, 0][i], hard: true });
        [1, 2.41, 3.9].forEach((k, j) => tone({ at, type: 'triangle', from: note * k * 1.03, to: note * k, ms: (last ? 620 : 260) / (j + 1), peak: 0.2 / (j + 1), pan: [-0.5, 0.5, 0][i] }));
      });
      tone({ at: 0, from: 170, to: 60, ms: 180, peak: 0.28, hard: true });
      tone({ at: 165, from: 150, to: 46, ms: 420, peak: 0.38, hard: true });
      stones(6, 320, 900, 0.18);
    },
  },
  // Stone against stone: one hard crack, a long heavy boom, and rock coming down.
  meteor: {
    seconds: 4.2,
    loud: 0.36,
    wet: 0.16,
    layers: ({ air, tone, stones }) => {
      air({ type: 'highpass', from: 900, to: 2600, ms: 70, attack: 0.6, peak: 1.1 });
      air({ type: 'bandpass', q: 0.8, from: 1500, to: 700, ms: 130, attack: 0.6, peak: 1.2, hard: true });
      air({ from: 3600, to: 210, ms: 900, peak: 1, hard: true });
      tone({ from: 172, to: 38, ms: 900, peak: 0.6, hard: true });
      tone({ from: 96, to: 33, ms: 1300, attack: 6, peak: 0.5 });
      tone({ type: 'sawtooth', from: 118, to: 52, ms: 1300, attack: 30, peak: 0.42, hard: true });
      air({ type: 'bandpass', q: 0.6, from: 460, to: 170, ms: 3900, attack: 60, peak: 0.55, hard: true });
      stones(30, 330, 2700, 0.42);
    },
  },
  // Light that was held and lets go: a whip of white air, a tone that falls through
  // the floor, and a second front behind the first.
  nova: {
    seconds: 4,
    loud: 0.28,
    wet: 0.2,
    layers: ({ air, tone, stones }) => {
      air({ type: 'highpass', from: 3000, to: 1400, ms: 150, attack: 0.6, peak: 1.2 });
      air({ from: 9000, to: 260, ms: 800, peak: 0.95, hard: true });
      tone({ type: 'sawtooth', from: 940, to: 58, ms: 700, peak: 0.6, hard: true });
      tone({ from: 150, to: 36, ms: 700, peak: 0.6, hard: true });
      air({ at: 150, from: 2600, to: 170, ms: 1100, attack: 26, peak: 0.9, hard: true });
      tone({ at: 150, from: 110, to: 32, ms: 1300, attack: 10, peak: 0.55 });
      // The glow that stays: air above, and partials that belong to no chord.
      air({ type: 'highpass', from: 5200, to: 2400, ms: 2600, attack: 90, peak: 0.24 });
      [523, 871, 1307, 1974].forEach((note, i) => tone({ at: 40, from: note * 1.06, to: note, ms: 2900 - 350 * i, attack: 60, peak: 0.075, pan: i % 2 ? 0.6 : -0.6 }));
      air({ type: 'bandpass', q: 0.6, from: 380, to: 150, ms: 3200, attack: 200, peak: 0.42, hard: true });
      stones(12, 600, 2300, 0.2);
    },
  },
  // The sky comes down: three cracks of lightning, the deepest boom, and thunder that
  // rolls away over the land.
  cataclysm: {
    seconds: 5.2,
    loud: 0.4,
    wet: 0.24,
    layers: ({ air, tone, stones, rand }) => {
      [0, 42, 96].forEach((at, i) => {
        air({ at, type: 'highpass', from: 1000 + 500 * i, to: 2800, ms: 80, attack: 0.6, peak: 1.15, pan: [0, -0.7, 0.7][i] });
        air({ at, type: 'bandpass', q: 0.8, from: 2100, to: 600, ms: 110, attack: 0.6, peak: 1, pan: [0, -0.4, 0.4][i], hard: true });
      });
      air({ at: 20, from: 4200, to: 180, ms: 1200, peak: 1.05, hard: true });
      tone({ from: 150, to: 34, ms: 1100, peak: 0.65, hard: true });
      tone({ from: 84, to: 29, ms: 2000, attack: 8, peak: 0.6 });
      tone({ type: 'sawtooth', from: 98, to: 41, ms: 1900, attack: 40, peak: 0.45, hard: true });
      [360, 690, 1130, 1720, 2480].forEach((at, i) => air({ at, from: 950 - 110 * i, to: 130, ms: 1150 + 240 * i, attack: 70 + 40 * i, peak: 0.85 * 0.8 ** i, pan: 1.4 * (rand() - 0.5), hard: true }));
      stones(26, 420, 3200, 0.34);
    },
  },
};

export function layBlast(ctx: BaseAudioContext, dest: AudioNode, noise: AudioBuffer, blast: Blast) {
  const { loud, wet, layers } = BLASTS[blast];
  layers(toolsFor(ctx, dest, noise, loud, wet, 4711));
}
