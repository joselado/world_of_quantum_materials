// The notation the Modern scores are written in (modernScores.ts), and the
// arranger that turns it into tracks of notes.
//
// A score is a list of sections. A section names its chords, one a bar, and
// what each voice plays over them: a melody written out note by note, or a
// figure (a bass line, an arpeggio, a held harmony, a drum pattern) that the
// arranger fits to the chords. A voice a section does not mention is silent
// there. What is written by hand is therefore the tune and the harmony, and
// everything under them follows the harmony by construction.
import { INSTRUMENTS, zoneOf } from './instruments';
import type { InstrumentId } from './instruments';
import type { ZoneRequest } from './sampleBank';

export interface VoiceNote {
  midi: number | number[] | null; // null = rest; several = a chord
  beats: number;
  vel?: number; // loudness of this note against the voice's own; 1 if absent
}

// How a voice is played and where it stands in the mix.
export interface VoiceConfig {
  inst: InstrumentId;
  gain: number;
  pan?: number; // -1 left to 1 right
  hall?: number; // how much of it is sent to the hall reverb
  echo?: number; // how much of it is sent to the tempo echo
  attack?: number; // seconds
  release?: number; // seconds the note goes on ringing after its end
  gate?: number; // the part of each note that is held, 1 if absent
  vibrato?: number; // cents
  cutoff?: number; // Hz; darkens the whole voice
  drive?: number; // distortion; in World 10 it marks what the Mirror has devoured
}

export interface VoiceTrack extends VoiceConfig {
  kind: 'voice';
  name: string;
  notes: VoiceNote[];
}

export interface ModernScore {
  bpm: number;
  introBeats: number; // played once, before the part that loops
  loopBeats: number; // the length of every track, the intro included
  sections: number[]; // the beat each section begins on
  tracks: VoiceTrack[];
}

export interface Chord {
  root: number; // pitch class
  bass: number; // pitch class
  tones: number[]; // pitch classes, from the root up
}

export interface SectionContext {
  bars: Chord[][]; // the chords of each bar, which share it equally
  meter: number; // beats a bar
  voice: VoiceConfig;
  // What the harmony of this voice last played, so that the next chord can
  // move from it by the smallest steps.
  memory: { voicing?: number[] };
}

export type Figure = (section: SectionContext) => VoiceNote[];
export type Part = string | Figure;

export interface Section {
  chords: string;
  play: Record<string, Part>;
}

// --- Notes and chords -----------------------------------------------------

const PITCH_CLASS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

function pitchClass(name: string): number {
  const base = PITCH_CLASS[name[0]];
  return (base + (name[1] === '#' ? 1 : name[1] === 'b' ? 11 : 0)) % 12;
}

const QUALITIES: Record<string, number[]> = {
  '': [0, 4, 7], m: [0, 3, 7], '5': [0, 7], dim: [0, 3, 6], aug: [0, 4, 8],
  '7': [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], '6': [0, 4, 7, 9], m6: [0, 3, 7, 9],
  sus2: [0, 2, 7], sus4: [0, 5, 7], '7sus4': [0, 5, 7, 10], add9: [0, 2, 4, 7], madd9: [0, 2, 3, 7], m7b5: [0, 3, 6, 10],
};

function parseChord(symbol: string): Chord {
  const match = /^([A-G][#b]?)([^/]*)(?:\/([A-G][#b]?))?$/.exec(symbol);
  const quality = match && QUALITIES[match[2]];
  if (!match || !quality) {
    console.error(`music: "${symbol}" is not a chord`);
    return { root: 0, bass: 0, tones: [0, 7] };
  }
  const root = pitchClass(match[1]);
  return { root, bass: match[3] ? pitchClass(match[3]) : root, tones: quality.map((i) => (root + i) % 12) };
}

const LENGTH: Record<string, number> = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25, t: 1 / 3 };

// "E5q. G5e | A5h+q re": a pitch or `r` for a rest, then its length (whole,
// half, quarter, eighth, sixteenth, triplet eighth; a dot adds half, a plus
// adds another length), and `!` for an accent. The bar lines are checked.
export function melody(text: string, meter = 4): VoiceNote[] {
  const notes: VoiceNote[] = [];
  text.split('|').forEach((bar, index) => {
    let sum = 0;
    for (const token of bar.trim().split(/\s+/).filter(Boolean)) {
      const match = /^(?:([A-G][#b]?)(\d)|r)((?:[whqest]\.?)(?:\+[whqest]\.?)*)(!?)$/.exec(token);
      if (!match) {
        console.error(`music: "${token}" is not a note`);
        continue;
      }
      const beats = match[3].split('+').reduce((total, l) => total + LENGTH[l[0]] * (l[1] ? 1.5 : 1), 0);
      const midi = match[1] ? pitchClass(match[1]) + 12 * (Number(match[2]) + 1) : null;
      notes.push({ midi, beats, vel: match[4] ? 1.2 : undefined });
      sum += beats;
    }
    if (Math.abs(sum - meter) > 1e-6) console.error(`music: bar ${index + 1} of "${text.trim().slice(0, 40)}..." holds ${sum} beats of ${meter}`);
  });
  return notes;
}

// --- Figures --------------------------------------------------------------

// Bars of a figure are separated by `|` and repeat until the section is full.
// Every character is one step, and the steps of a bar share it equally:
// '-' holds the note before it and '.' is silence.
function onGrid(
  { bars, meter }: SectionContext,
  grid: string,
  sound: (mark: string, chord: Chord) => { midi: number | number[]; vel?: number },
  follows = false // a held note is struck again where the chord changes under it
): VoiceNote[] {
  const patterns = grid.split('|').map((p) => p.replace(/\s/g, ''));
  const notes: VoiceNote[] = [];
  bars.forEach((chords, bar) => {
    const pattern = patterns[bar % patterns.length];
    const step = meter / pattern.length;
    const chordAt = (i: number) => chords[Math.floor((i / pattern.length) * chords.length)];
    let struck = 'x';
    [...pattern].forEach((mark, i) => {
      const last = notes[notes.length - 1];
      if (mark === '-' && follows && i > 0 && last?.midi != null && chordAt(i) !== chordAt(i - 1)) notes.push({ ...sound(struck, chordAt(i)), beats: step });
      else if (mark === '-' && last) last.beats += step;
      else if (mark === '.' || mark === '-') {
        if (last && last.midi === null) last.beats += step;
        else notes.push({ midi: null, beats: step });
      } else {
        struck = mark;
        notes.push({ ...sound(mark, chordAt(i)), beats: step });
      }
    });
  });
  return notes;
}

const upFrom = (floor: number, pc: number) => floor + ((((pc - floor) % 12) + 12) % 12);

// A bass line: r the bass of the chord (its root, unless it is written over
// another note), 3 third, 5 fifth, 7 the chord's last tone, 8
// the octave of r, and R an accented r. `floor` is the lowest note it may play.
export function bass(grid: string, floor = 28): Figure {
  return (section) =>
    onGrid(section, grid, (mark, chord) => {
      const low = upFrom(floor, chord.bass);
      const third = chord.tones.length > 2 ? chord.tones[chord.tones.length === 3 ? 1 : chord.tones.length - 3] : chord.root;
      if (mark === '8') return { midi: low + 12 };
      if (mark === '5') return { midi: upFrom(low, (chord.root + 7) % 12) };
      if (mark === '3') return { midi: upFrom(low, third) };
      if (mark === '7') return { midi: upFrom(low, chord.tones[chord.tones.length - 1]) };
      return { midi: low, vel: mark === 'R' ? 1.2 : undefined };
    }, true);
}

// An arpeggio: 0 is the chord tone nearest above `floor`, and each number
// after it the next one up, through as many octaves as the numbers reach.
export function arp(grid: string, floor: number): Figure {
  return (section) =>
    onGrid(section, grid, (mark, chord) => {
      const tones = [...new Set(chord.tones)].map((pc) => upFrom(floor, pc)).sort((a, b) => a - b);
      const k = parseInt(mark, 36);
      return { midi: tones[k % tones.length] + 12 * Math.floor(k / tones.length) };
    });
}

// Every way of stacking the chord closely with its lowest note between
// `low` and `high`.
function voicings(chord: Chord, count: number, low: number, high: number): number[][] {
  const tones = [...new Set(chord.tones)];
  const all: number[][] = [];
  for (let base = low; base <= high; base++) {
    if (!tones.includes(base % 12)) continue;
    const stack = [base];
    while (stack.length < count) {
      const above = stack[stack.length - 1] + 1;
      stack.push(Math.min(...tones.map((pc) => upFrom(above, pc))));
    }
    all.push(stack);
  }
  return all;
}

function lead(section: SectionContext, chord: Chord, count: number, low: number, high: number): number[] {
  const options = voicings(chord, count, low, high);
  const before = section.memory.voicing;
  const middle = (low + high) / 2;
  const cost = (v: number[]) =>
    before && before.length === v.length ? v.reduce((sum, midi, i) => sum + Math.abs(midi - before[i]), 0) : Math.abs(v[0] - middle);
  const best = options.reduce((a, b) => (cost(b) < cost(a) ? b : a), options[0]);
  section.memory.voicing = best;
  return best;
}

// A held harmony of `count` notes, its lowest between `low` and `high`, each
// chord reached from the last by the smallest steps. `grid` strikes it in a
// rhythm instead: x a chord, X an accented one.
export function harmony(count: number, low: number, high: number, grid?: string): Figure {
  return (section) => {
    if (grid) {
      let held: { chord: Chord; voicing: number[] } | null = null;
      return onGrid(section, grid, (mark, chord) => {
        if (held?.chord !== chord) held = { chord, voicing: lead(section, chord, count, low, high) };
        return { midi: held.voicing, vel: mark === 'X' ? 1.25 : undefined };
      }, true);
    }
    const notes: VoiceNote[] = [];
    for (const chords of section.bars) {
      for (const chord of chords) {
        const midi = lead(section, chord, count, low, high);
        const last = notes[notes.length - 1];
        if (last && Array.isArray(last.midi) && last.midi.join() === midi.join()) last.beats += section.meter / chords.length;
        else notes.push({ midi, beats: section.meter / chords.length });
      }
    }
    return notes;
  };
}

// One pitch struck or held on a grid whatever the harmony does over it: a
// pedal, a pulse, a drone.
export function pedal(grid: string, midi: number | number[]): Figure {
  return (section) => onGrid(section, grid, (mark) => ({ midi, vel: mark === 'X' ? 1.25 : mark === 'o' ? 0.5 : undefined }));
}

// Notes that are already made, for a part computed from another one.
export const given = (notes: VoiceNote[]): Figure => () => notes.map((note) => ({ ...note }));

// The same part, `semitones` higher.
export function shifted(part: Part, semitones: number): Figure {
  return (section) => transpose(typeof part === 'string' ? melody(part, section.meter) : part(section), semitones);
}

export function transpose(notes: VoiceNote[], semitones: number): VoiceNote[] {
  return notes.map((note) => ({
    ...note,
    midi: note.midi === null ? null : Array.isArray(note.midi) ? note.midi.map((m) => m + semitones) : note.midi + semitones,
  }));
}

// A drum pattern: x a hit, X an accent, o a ghost note; or a step of a tune
// for a drum with pitches, written as a digit of semitones below its own.
const drums = (grid: string): Figure => (section) =>
  onGrid(section, grid, (mark) => {
    const down = /\d/.test(mark) ? Number(mark) : 0;
    return { midi: 60 - down, vel: mark === 'X' ? 1.25 : mark === 'o' ? 0.4 : undefined };
  });

// --- The arranger ---------------------------------------------------------

const beatsOf = (notes: VoiceNote[]) => notes.reduce((sum, note) => sum + note.beats, 0);
const isDrum = (inst: InstrumentId) => INSTRUMENTS[inst].lo === INSTRUMENTS[inst].hi;

export function arrange(cfg: {
  bpm: number;
  meter?: number;
  introSections?: number; // how many of the first sections are played only once
  voices: Record<string, VoiceConfig>;
  sections: Section[];
}): ModernScore {
  const meter = cfg.meter ?? 4;
  const tracks = new Map<string, VoiceTrack>();
  const memories = new Map<string, SectionContext['memory']>();
  for (const [name, voice] of Object.entries(cfg.voices)) {
    tracks.set(name, { kind: 'voice', name, ...voice, notes: [] });
    memories.set(name, {});
  }
  let loopBeats = 0;
  let introBeats = 0;
  const sections: number[] = [];
  cfg.sections.forEach((section, index) => {
    const bars = section.chords.trim().split(/\s+/).map((bar) => bar.split(',').map(parseChord));
    const beats = bars.length * meter;
    for (const name of Object.keys(section.play)) if (!tracks.has(name)) console.error(`music: a section plays "${name}", which the score has no voice for`);
    for (const [name, track] of tracks) {
      const part = section.play[name];
      if (part === undefined) {
        track.notes.push({ midi: null, beats });
        continue;
      }
      const context: SectionContext = { bars, meter, voice: track, memory: memories.get(name)! };
      const figure = typeof part !== 'string' ? part : isDrum(track.inst) ? drums(part) : () => melody(part, meter);
      const notes = figure(context);
      if (Math.abs(beatsOf(notes) - beats) > 1e-6) {
        console.error(`music: "${name}" plays ${beatsOf(notes)} beats of section ${index + 1}, which has ${beats}`);
      }
      track.notes.push(...notes);
    }
    sections.push(loopBeats);
    loopBeats += beats;
    if (index < (cfg.introSections ?? 0)) introBeats += beats;
  });
  return { bpm: cfg.bpm, introBeats, loopBeats, sections, tracks: [...tracks.values()].filter((t) => t.notes.some((note) => note.midi !== null)) };
}

// Every sample a score plays from.
export function zonesOf(score: ModernScore): ZoneRequest[] {
  const seen = new Map<string, ZoneRequest>();
  for (const { inst, notes } of score.tracks) {
    for (const { midi } of notes) {
      if (midi === null) continue;
      for (const m of Array.isArray(midi) ? midi : [midi]) {
        const zone = zoneOf(inst, m);
        seen.set(`${inst}:${zone}`, { inst, zone });
      }
    }
  }
  return [...seen.values()];
}
