import { BLASTS, layBlast, type Blast } from './blasts';
import { music } from './music';
import { layBlow, layLaunch, playImpactSfx, type AttackShape } from './sfx';

// The cues of the attacks that are too large to be made in the frame that needs
// them. Each is rendered once, off the main thread, while the attack is on its way,
// and in the frame of the hit one buffer is started.
//
// The ultraquantum form of an attack sounds like its ordinary one with one layer
// added, the same for all of them: the cue itself again on both sides a little out of
// tune, an octave below, and an octave above as a shimmer that echoes away.

type Lay = (ctx: BaseAudioContext, dest: AudioNode, noise: AudioBuffer) => void;

const bank = new Map<string, AudioBuffer | Promise<AudioBuffer | null>>();

function render(key: string, seconds: number, lay: Lay): Promise<AudioBuffer | null> {
  const there = bank.get(key);
  if (there) return Promise.resolve(there);
  const { ctx: live, noiseBuffer } = music.getSfxBus();
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * live.sampleRate), live.sampleRate);
  lay(ctx, ctx.destination, noiseBuffer);
  const coming = ctx.startRendering().then(
    (buffer) => {
      bank.set(key, buffer);
      return buffer;
    },
    // It can be asked for again, and the hit has its plain thump meanwhile.
    () => {
      bank.delete(key);
      return null;
    }
  );
  bank.set(key, coming);
  return coming;
}

const isBlast = (shape: AttackShape): shape is Blast => shape in BLASTS;
const landingKey = (shape: AttackShape) => (isBlast(shape) ? shape : 'blow');

const landing = (shape: AttackShape) =>
  isBlast(shape) ? render(shape, BLASTS[shape].seconds, (ctx, dest, noise) => layBlast(ctx, dest, noise, shape)) : render('blow', 0.4, (ctx, dest, noise) => layBlow(ctx, dest, noise, 0, 1));

const OCTAVE = 2;
const APART_CENTS = 13;
function quantumLayer(cue: AudioBuffer): Lay {
  return (ctx, dest) => {
    const end = ctx.createWaveShaper();
    end.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(1.3 * (i / 512 - 1)) / Math.tanh(1.3));
    end.connect(dest);
    const copy = (rate: number, gain: number, pan: number, late = 0, cut?: [BiquadFilterType, number]) => {
      const [src, level, side] = [ctx.createBufferSource(), ctx.createGain(), ctx.createStereoPanner()];
      src.buffer = cue;
      src.playbackRate.value = rate;
      level.gain.value = gain;
      side.pan.value = pan;
      let from: AudioNode = src;
      if (cut) {
        const filter = ctx.createBiquadFilter();
        [filter.type, filter.frequency.value] = cut;
        from = src.connect(filter);
      }
      from.connect(level).connect(side).connect(end);
      src.start(late);
      return level;
    };
    copy(1, 0.72, 0);
    copy(2 ** (-APART_CENTS / 1200), 0.45, -0.9, 0.011);
    copy(2 ** (APART_CENTS / 1200), 0.45, 0.9, 0.017);
    copy(1 / OCTAVE, 0.3, 0, 0, ['lowpass', 1400]);
    const above = copy(OCTAVE, 0.3, 0, 0.02, ['highpass', 1100]);
    // The echoes go from one side to the other.
    [0.12, 0.24, 0.36, 0.48, 0.6].forEach((late, i) => {
      const [echo, level, side] = [ctx.createDelay(1), ctx.createGain(), ctx.createStereoPanner()];
      echo.delayTime.value = late;
      level.gain.value = 1.5 * 0.66 ** i;
      side.pan.value = i % 2 ? 0.8 : -0.8;
      above.connect(echo).connect(level).connect(side).connect(end);
    });
  };
}
const quantum = async (key: string, cue: Promise<AudioBuffer | null>) => {
  const base = await cue;
  return base && render(`quantum ${key}`, 2 * base.duration + 0.2, quantumLayer(base));
};

// Makes the landing of an attack ready, and for an ultraquantum one its launch too.
// Not in the frame of the cast, which has the attack itself to build.
export function prepareLanding(shape: AttackShape) {
  if (isBlast(shape) && !bank.has(shape)) setTimeout(() => void landing(shape), 60);
}
// Resolves once both landings of an attack are there, for a check that listens to them.
export const landingReady = (shape: AttackShape) => quantum(landingKey(shape), landing(shape));
export function prepareQuantum(shape: AttackShape, launch = true) {
  setTimeout(() => void landingReady(shape), launch ? 160 : 60);
  if (launch) setTimeout(() => void quantum(`launch ${shape}`, render(`launch ${shape}`, 0.5, (ctx, dest, noise) => layLaunch(ctx, dest, noise, 0, shape))), 60);
}

// A blast that still rings gives way to the next one of the same cascade.
let ringing: { level: GainNode; until: number } | null = null;

function start(key: string, gain: number, long: boolean): boolean {
  const buffer = bank.get(key);
  if (!(buffer instanceof AudioBuffer)) return false;
  const { ctx, dest } = music.getSfxBus();
  const [src, level] = [ctx.createBufferSource(), ctx.createGain()];
  src.buffer = buffer;
  level.gain.value = gain;
  src.connect(level).connect(dest);
  src.start(ctx.currentTime);
  if (!long) return true;
  if (ringing && ringing.until > ctx.currentTime) ringing.level.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
  ringing = { level, until: ctx.currentTime + buffer.duration };
  return true;
}

// The landing of an attack, as loud as `power` says (1 is a usual hit). An Ultimate
// takes no heed of it: it always lands with all it has.
const GAIN: Partial<Record<AttackShape, number>> = { beam: 0.8, eruption: 0.8, maelstrom: 0.95, weave: 0.85 };
export function playLanding(shape: AttackShape, power = 1, inQuantum = false) {
  const p = Math.min(1.3, Math.max(0.75, power));
  const plain = GAIN[shape];
  const gain = plain ? plain * p ** 0.6 : 1;
  const key = landingKey(shape);
  if (inQuantum && start(`quantum ${key}`, key === 'blow' ? p : plain ? gain : 1.2, isBlast(shape))) return;
  if (!isBlast(shape) || !start(shape, gain, true)) playImpactSfx(power);
}

export function playQuantumLaunch(shape: AttackShape) {
  start(`quantum launch ${shape}`, 1, false);
}
