// The Modern soundtrack: twenty pieces for a sampled orchestra, a choir and a
// rock band (instruments.ts), written in arranger.ts's notation.
//
// It walks the same road as the Classic scores in music.ts. Worlds 1 to 6 sit
// on C while the mode drains out of it, World 7 turns a tritone to F# and
// takes away everything that moved under the tune, World 8 is World 1's tune
// coming back wrong, World 9 grinds a semitone against itself, and World 10
// is the Mirror. dev_notes/WORLDS.md's light rule binds this file as it binds
// that one, and each piece says below how it keeps it.
//
// Two tunes hold it together:
//  - THEME is the tune of World 1, the first the player hears. World 8
//    breaks it, and in World 10 the Mirror learns it: it answers a bar late,
//    then half a bar late, then together with it.
//  - CHORUS is the refrain of the first battle. It is heard once more, in the
//    last one, with the choir and the organ over it.
//
// The battles build toward the end. The first is an adventure, the middle
// ones each have a manner of their own, the eighth is the first one's theme
// as a funeral march, and the tenth is the climax.
import { arp, arrange, bass, given, harmony, melody, pedal, shifted, transpose } from './arranger';
import type { Figure, ModernScore, VoiceConfig, VoiceNote } from './arranger';
import type { InstrumentId } from './instruments';

// --- The players ----------------------------------------------------------

type Player = (gain: number, more?: Partial<VoiceConfig>) => VoiceConfig;
const player = (inst: InstrumentId, base: Partial<VoiceConfig>): Player => (gain, more) => ({ inst, gain, ...base, ...more });

const flute = player('flute', { hall: 0.4, echo: 0.14, attack: 0.05, release: 0.18, vibrato: 13 });
const solo = player('solo', { hall: 0.4, echo: 0.12, attack: 0.07, release: 0.2, vibrato: 17 });
const strings = player('strings', { hall: 0.4, attack: 0.12, release: 0.35 });
const pad = player('pad', { hall: 0.4, attack: 0.7, release: 1.2 });
// Short bows: the same section, let go of at once.
const spiccato = player('strings', { hall: 0.25, attack: 0.008, release: 0.09, gate: 0.45 });
const cello = player('cello', { hall: 0.35, attack: 0.14, release: 0.4 });
const choir = player('choir', { hall: 0.55, attack: 0.16, release: 0.5 });
const men = player('choirLow', { hall: 0.55, attack: 0.25, release: 0.7 });
const brass = player('brass', { hall: 0.35, attack: 0.03, release: 0.14 });
const horn = player('horn', { hall: 0.45, attack: 0.08, release: 0.3 });
const organ = player('organ', { hall: 0.45, attack: 0.03, release: 0.25 });
const glass = player('glass', { hall: 0.6, echo: 0.2, attack: 0.8, release: 1.5 });
const synth = player('synth', { hall: 0.18, echo: 0.2, attack: 0.012, release: 0.12, vibrato: 9 });
const piano = player('piano', { hall: 0.3, release: 0.35 });
const harp = player('harp', { hall: 0.35, echo: 0.12, release: 0.9 });
const pizz = player('pizz', { hall: 0.3, release: 0.3 });
const bell = player('bell', { hall: 0.5, echo: 0.25, release: 1.6 });
const mallet = player('mallet', { hall: 0.28, echo: 0.1, release: 0.6 });
const bassGuitar = player('bass', { release: 0.12 });
const growl = player('growl', { release: 0.06 });
const guitar = player('guitar', { hall: 0.1, release: 0.12 });
const chug = player('chug', { hall: 0.06, release: 0.06 });
export const drum = (inst: InstrumentId, gain: number, more: Partial<VoiceConfig> = {}): VoiceConfig => ({ inst, gain, hall: 0.12, release: 3, ...more });

// For the pieces that are written elsewhere (ultraquantum/scores.ts).
export const players = {
  flute, solo, strings, pad, spiccato, cello, choir, men, brass, horn, organ, glass, synth, piano, harp, bell, bassGuitar, growl, guitar, chug,
};

// The kit of a battle, `level` against the standard one.
export const kit = (level = 1): Record<string, VoiceConfig> => ({
  kick: drum('kick', 0.38 * level, { hall: 0.02 }),
  snare: drum('snare', 0.35 * level, { hall: 0.2 }),
  hat: drum('hat', 0.52 * level, { hall: 0.03, pan: 0.25 }),
  open: drum('openHat', 0.3 * level, { hall: 0.05, pan: 0.25 }),
  crash: drum('crash', 0.36 * level, { hall: 0.25, pan: -0.2 }),
  tom: drum('tom', 0.25 * level, { hall: 0.25, pan: -0.15 }),
  swell: drum('swell', 0.2 * level, { hall: 0.2 }),
});

// --- Shapes that come back ------------------------------------------------

// Struck once, at the start of every eight bars or of every four.
export const EVERY_8 = 'X|.|.|.|.|.|.|.';
export const EVERY_4 = 'X|.|.|.';

// The breath before the next section: a cymbal swell two seconds long that
// peaks on the section's last moment.
export const breathe = (bpm: number): Figure => (section) => {
  const total = section.bars.length * section.meter;
  const length = Math.min(total, (2 * bpm) / 60);
  return [{ midi: null, beats: total - length }, { midi: 60, beats: length }];
};

// Turns a part `beats` later in time, its end coming round to its start.
function later(notes: VoiceNote[], beats: number): VoiceNote[] {
  const body = notes.map((note) => ({ ...note }));
  const head: VoiceNote[] = [];
  let left = beats;
  while (left > 1e-9) {
    const last = body[body.length - 1];
    if (last.beats <= left + 1e-9) {
      left -= last.beats;
      head.unshift(body.pop()!);
    } else {
      last.beats -= left;
      head.unshift({ ...last, beats: left });
      left = 0;
    }
  }
  return [...head, ...body];
}

// Moves a tune by `semitones` and then every note that falls outside `mode`
// to the nearest one inside it, below (-1) or above (1).
function bend(notes: VoiceNote[], semitones: number, mode: number[], toward: 1 | -1): VoiceNote[] {
  return transpose(notes, semitones).map((note) => {
    if (typeof note.midi !== 'number') return note;
    let midi = note.midi;
    while (!mode.includes(midi % 12)) midi += toward;
    return { ...note, midi };
  });
}

const F_SHARP_PHRYGIAN = [6, 7, 9, 11, 1, 2, 4]; // F# G A B C# D E
const F_SHARP_LYDIAN = [6, 8, 10, 0, 1, 3, 5]; // F# G# A# B# C# D# E#

// The tune of World 1. Its first bar is the first bar of the Classic one.
export const THEME = `
  E5e G5e A5q. G5e E5q | D5h B4q G4q | C5e E5e G5q. E5e D5q | C5h. rq |
  E5e G5e A5q. B5e C6q | A5h G5q F5q | F5q. E5e D5q A5q | G5h. rq`;
export const THEME_CHORDS = 'C G/B Am7 Fmaj7 C/E F Dm7 Gsus4,G';

// The refrain of the first battle, in D minor, and its chords.
export const CHORUS = `
  D6q. C6e Bb5q F5q | E5q. F5e G5q C6q | A5h. F5e G5e | A5q. C6e A5q F5q |
  D6q. C6e Bb5q D6q | C6q. Bb5e G5q E5q | F5q D5q E5q C5q | D5h C#5h`;
const CHORUS_CHORDS = 'Bb C Dm F Bb C Dm,C Dm,A';

// The verse of the first battle, which the eighth one buries.
export const FIRST_VERSE = `
  D5e F5e G5q. F5e D5q | C5e D5e E5q. D5e C5q | D5q. F5e Bb5q A5q | G5h. E5q |
  D5e F5e G5q. A5e F5q | A5q. C6e A5q F5q | Bb5q. A5e G5q D5q | E5h C#5h`;

// What the Mirror has devoured and plays back in World 10: World 2's two
// cells, World 3's running wind, World 4's orbit.
const CELLS = 'E5q G5q F#5q E5q | C5q E5q G5e E5e C5q';
const WIND = 'C5e D5e E5e G5e A5e G5e E5e D5e';
const ORBIT = '01232101';

// ==========================================================================
// The overworlds
// ==========================================================================

// World 1, C Ionian, morning. A piano, then the tune on a flute, then a violin
// with a light band under it, then everybody. The Lab and the title screen
// play it too, so it is the sound of home.
const overworld1 = () => arrange({
  bpm: 96,
  introSections: 1,
  voices: {
    flute: flute(0.42),
    violin: solo(0.32, { pan: 0.1 }),
    high: strings(0.3),
    horn: horn(0.26, { pan: -0.25 }),
    pad: strings(0.15, { attack: 0.5, release: 0.9 }),
    warm: pad(0.15),
    piano: piano(0.3, { pan: -0.1 }),
    harp: harp(0.24, { pan: 0.35 }),
    bass: bassGuitar(0.34),
    kick: drum('kick', 0.19), clap: drum('snare', 0.088, { hall: 0.3 }), shaker: drum('shaker', 0.31, { pan: 0.3 }),
    crash: drum('crash', 0.13, { hall: 0.4 }), swell: drum('swell', 0.083),
  },
  sections: [
    { chords: 'Cadd9 Fmaj7 Cadd9 Gsus4', play: { piano: arp('02425424', 48), warm: harmony(3, 52, 62), swell: breathe(96) } },
    { chords: THEME_CHORDS, play: { flute: THEME, piano: arp('02425424', 48), warm: harmony(3, 52, 62), bass: bass('r---5---') } },
    {
      chords: 'F G Em7 Am Dm7 G C Gsus4,G',
      play: {
        violin: `A5q. C6e B5e A5e G5q | B5q. D6e C6e B5e G5q | G5h E5e G5e B5q | C6h B5e A5e E5q |
          F5e A5e D6q. C6e A5q | B5h G5e A5e B5q | C6h. G5q | E5h D5h`,
        horn: 'rw | rw | rw | rw | A3h D4h | D4h G4h | G4h E4h | C4h B3h',
        harp: arp('0123456543210123', 55), pad: harmony(4, 48, 60), bass: bass('r--r5---|r--r5-8-'),
        kick: 'x.......x.x.....', shaker: 'xoxoxoxoxoxoxoxo', swell: breathe(96),
      },
    },
    {
      chords: THEME_CHORDS,
      play: {
        high: THEME, flute: shifted(THEME, 12), horn: 'G4h E4h | D4h G4h | E4h C4h | A3h C4h | G4h E4h | F4h C4h | A3h D4h | C4h B3h',
        piano: arp('0246424602464246', 48), harp: arp('0123456543210123', 55), pad: harmony(4, 48, 60),
        bass: bass('r--r5---|r--r5-8-'), kick: 'x.......x.x.....', clap: '....x.......x...', shaker: 'xoxoxoxoxoxoxoxo', crash: EVERY_8,
      },
    },
    {
      chords: 'Fmaj7 G/F Em7 Gsus4',
      play: {
        flute: 'A5h. E5q | D5h G5h | B4q. D5e G5h | rw', piano: arp('02425424', 48), warm: harmony(3, 52, 62), bass: bass('r-------'), swell: breathe(96),
      },
    },
  ],
});

// World 2, C Lydian, midday. Two mallet voices, one in each ear, play two
// short cells that alternate bar by bar: the two atoms of the lattice. The
// raised fourth in the first cell is the game's first F#.
const overworld2 = () => arrange({
  bpm: 100,
  introSections: 1,
  voices: {
    left: mallet(0.34, { pan: -0.55 }), right: mallet(0.26, { pan: 0.55 }),
    flute: flute(0.4), violin: solo(0.3), high: strings(0.24), pad: strings(0.13, { attack: 0.4, release: 0.8 }), warm: pad(0.13),
    pizz: pizz(0.26, { pan: 0.2 }), bass: bassGuitar(0.36),
    taiko: drum('taiko', 0.11, { hall: 0.3 }), clap: drum('clap', 0.18, { hall: 0.3 }), shaker: drum('shaker', 0.31, { pan: 0.3 }), swell: drum('swell', 0.075),
  },
  sections: [
    { chords: 'C D/C C D/C', play: { left: `${CELLS} | ${CELLS}`, right: arp('.2.4.2.4', 72), warm: harmony(3, 52, 62), swell: breathe(100) } },
    {
      chords: 'C D/C C D/C Em7 D Cmaj7 D',
      play: {
        flute: 'E5q. G5e F#5q E5q | D5q. F#5e A5h | E5q. G5e F#5q B5q | A5h. rq | G5q. A5e B5q E6q | D6q. A5e F#5q A5q | G5q. F#5e E5q B4q | D5h. rq',
        left: `${CELLS} | ${CELLS} | ${CELLS} | ${CELLS}`, right: arp('.2.4.2.4', 72), warm: harmony(3, 52, 62),
        bass: bass('r..r..8.r.......'), pizz: harmony(3, 60, 68, '....x.......x.x.'), taiko: 'x.....x...x.....', shaker: 'x.xox.xox.xox.xo',
      },
    },
    {
      chords: 'Em7 D Cmaj7 Bm7 Em7 D C D',
      play: {
        violin: `G5h F#5q E5q | F#5h. D5q | E5q. F#5e G5q B5q | A5h F#5h | G5q. A5e B5q D6q | A5h. F#5q | G5q F#5q E5q D5q | F#5h. rq`,
        pad: harmony(4, 48, 60), right: arp('0246424602464246', 60), bass: bass('r--r5---|r--r5-8-'), taiko: 'x.....x...x.....', shaker: 'x.xox.xox.xox.xo', swell: breathe(100),
      },
    },
    {
      chords: 'C D/C C D/C Em7 D Cmaj7 D',
      play: {
        high: 'E5q. G5e F#5q E5q | D5q. F#5e A5h | E5q. G5e F#5q B5q | A5h. rq | G5q. A5e B5q E6q | D6q. A5e F#5q A5q | G5q. F#5e E5q B4q | D5h. rq',
        flute: 'rw | A5q F#5q D6h | rw | F#6q. E6e D6h | B5h E6h | F#6h D6h | E6h. B5q | A5h. rq',
        left: `${CELLS} | ${CELLS} | ${CELLS} | ${CELLS}`, right: arp('.2.4.2.4', 72), pad: harmony(4, 48, 60),
        bass: bass('r..r..8.r..r5.8.'), taiko: 'x.....x...x...x.', clap: '....x.......x...', shaker: 'x.xox.xox.xox.xo',
      },
    },
  ],
});

// World 3, C Mixolydian, wind. A harp runs in unbroken eighths and never
// rests; the bass holds one note a bar, and through most of the piece that
// note is C. A fiddle rides on the wind.
const overworld3 = () => arrange({
  bpm: 104,
  introSections: 1,
  voices: {
    wind: drum('wind', 0.065, { attack: 2, release: 2, hall: 0.3 }),
    run: harp(0.32, { pan: 0.3 }), violin: solo(0.34), flute: flute(0.34, { pan: 0.15 }), horn: horn(0.3, { pan: -0.2 }), high: strings(0.24),
    pad: strings(0.14, { attack: 0.5, release: 0.9 }), bass: cello(0.26, { attack: 0.2 }),
    taiko: drum('taiko', 0.12, { hall: 0.3 }), shaker: drum('shaker', 0.29, { pan: 0.3 }), crash: drum('crash', 0.11, { hall: 0.4 }), swell: drum('swell', 0.083),
  },
  sections: [
    { chords: 'C Bb/C C F/C', play: { wind: pedal('x-|--|--|--', 60), run: `${WIND} | ${WIND} | ${WIND} | ${WIND}`, bass: pedal('x---', 36), swell: breathe(104) } },
    {
      chords: 'C Bb/C C F/C C Bb/C F/C C',
      play: {
        violin: `G5q. A5e Bb5e A5e G5e E5e | F5q. D5e Bb4q D5q | E5e F5e G5e A5e Bb5q G5q | A5h. rq |
          G5q. A5e Bb5e C6e Bb5e G5e | F5q. G5e F5e D5e Bb4q | C5e F5e A5q. G5e F5q | E5h. rq`,
        run: arp('01234321', 60), pad: harmony(3, 52, 64), bass: pedal('x---', 36), taiko: 'X..xx.x.x..xx.x.', shaker: 'xoxoxoxoxoxoxoxo',
      },
    },
    {
      chords: 'Gm7 Bb F C Gm7 Bb C C',
      play: {
        horn: 'D4h F4h | Bb4q. A4e F4q D4q | A4h. F4q | G4q. E4e C4h | Bb4q. C5e D5q Bb4q | D5q. C5e Bb4q F4q | G4q. A4e Bb4q G4q | C5h. rq',
        flute: 'rw | rw | C6h. A5q | G5h E5h | rw | F5h Bb5h | C6h Bb5h | G5h. rq',
        run: arp('01234321', 60), pad: harmony(4, 48, 60), bass: bass('r---', 34), taiko: 'X..xx.x.x..xx.x.', shaker: 'xoxoxoxoxoxoxoxo', swell: breathe(104),
      },
    },
    {
      chords: 'C Bb/C C F/C C Bb/C F/C C',
      play: {
        high: `G5q. A5e Bb5e A5e G5e E5e | F5q. D5e Bb4q D5q | E5e F5e G5e A5e Bb5q G5q | A5h. rq |
          G5q. A5e Bb5e C6e Bb5e G5e | F5q. G5e F5e D5e Bb4q | C5e F5e A5q. G5e F5q | E5h. rq`,
        violin: 'E6h D6q C6q | D6h Bb5h | C6h. E6q | F6h C6h | E6h D6q C6q | D6h F6h | C6h. A5q | G5h. rq',
        run: arp('0123456543210123', 55), pad: harmony(4, 48, 60), bass: pedal('x---', 36), taiko: 'X..xx.x.x..xx.xx', shaker: 'xoxoxoxoxoxoxoxo', crash: EVERY_8,
      },
    },
  ],
});

// World 4, C Aeolian, the storm. The first minor world. The piano circles
// through each chord and back, the orbits of the Landau levels, and every
// four bars the storm answers from above.
const overworld4 = () => arrange({
  bpm: 132,
  introSections: 1,
  voices: {
    orbit: piano(0.26, { pan: 0.2 }), low: spiccato(0.3, { pan: -0.3 }), horn: horn(0.42), high: strings(0.3), men: men(0.2), pad: strings(0.14, { attack: 0.4, release: 0.8 }),
    cello: cello(0.28), taiko: drum('taiko', 0.2, { hall: 0.35 }), boom: drum('boom', 0.25, { hall: 0.4 }), crash: drum('crash', 0.18, { hall: 0.5 }), swell: drum('swell', 0.14, { hall: 0.4 }),
    timpani: { inst: 'timpani', gain: 0.24, hall: 0.4, release: 1.5 },
  },
  sections: [
    { chords: 'Cm Ab Cm Bb', play: { orbit: arp(ORBIT, 60), low: bass('r.rr..r.', 48), boom: EVERY_4, swell: breathe(132) } },
    {
      chords: 'Cm Ab Eb Bb Fm Cm Ab Bb',
      play: {
        horn: 'G4q. C5e Eb5q D5q | C5h Ab4q C5q | Bb4q. Eb5e G5q F5q | D5h. rq | Ab4q. C5e F5q Eb5q | Eb5h. D5e C5e | C5q. Eb5e Ab5q G5q | F5h. rq',
        orbit: arp(ORBIT, 60), low: bass('r.rr8.r.', 48), cello: bass('r---', 34), pad: harmony(3, 52, 62),
        taiko: 'X..x..x.x...x...', boom: EVERY_4, crash: EVERY_4,
      },
    },
    {
      chords: 'Ab Bb Gm Cm Ab Bb Cm Gm',
      play: {
        high: 'C6h Ab5q Eb5q | D6q. C6e Bb5q F5q | Bb5q. C6e D6q Bb5q | C6h. G5q | Eb6q. D6e C6q Ab5q | F5q. Bb5e D6q F6q | Eb6q. D6e C6q G5q | D6h Bb5h',
        horn: 'Eb4h Ab4h | F4h Bb4h | D4h G4h | Eb4h. C4q | Ab4h C5h | Bb4h F4h | G4h Eb4h | G4h D4h',
        men: harmony(3, 48, 58), orbit: arp(ORBIT, 60), low: bass('rrrr8rrr', 48), cello: bass('r---', 34),
        taiko: 'X..x..x.x..xx.x.', timpani: bass('r.......|r.....rr', 36), boom: EVERY_4, crash: EVERY_4, swell: breathe(132),
      },
    },
    { chords: 'Cm Ab Cm Bb', play: { orbit: arp(ORBIT, 60), men: harmony(3, 48, 58), low: bass('r.rr..r.', 48), boom: EVERY_4, crash: EVERY_4, swell: breathe(132) } },
  ],
});

// World 5, C Phrygian, ice. Bare fifths from a far choir, a bell that speaks
// and then leaves a whole bar empty, and a harmony that keeps falling onto the
// flat second. The tune never comes to rest on C.
const overworld5 = () => arrange({
  bpm: 84,
  voices: {
    wind: drum('wind', 0.098, { attack: 3, release: 3, hall: 0.4 }),
    bell: bell(0.34), glass: glass(0.13, { pan: 0.3 }), men: men(0.26, { attack: 0.9, release: 1.6 }), voice: choir(0.2, { attack: 0.4, release: 1.2 }),
    cello: cello(0.24, { attack: 0.8, release: 1.5 }), boom: drum('boom', 0.15, { hall: 0.5 }), sparkle: bell(0.1, { pan: -0.4, hall: 0.8 }),
  },
  sections: [
    {
      chords: 'C5 Db C5 Db Ab Db C5 Db',
      play: {
        wind: pedal('x-|--|--|--|--|--|--|--', 60), bell: 'G5h. rq | F5h Ab5h | rw | G5h. rq | Eb5h. rq | F5h Db5h | rw | F5h. rq',
        men: harmony(2, 48, 56), cello: pedal('x-|--', 36), boom: EVERY_4,
      },
    },
    {
      chords: 'C5 Db C5 Db Ab Db C5 Db',
      play: {
        wind: pedal('x-|--|--|--|--|--|--|--', 60), voice: 'Eb5h. F5q | F5h Ab5h | G5w | rw | C6h Eb6h | Db6h. Ab5q | G5w | rw',
        sparkle: arp('..5.7...4.....6.|................', 72), glass: harmony(2, 67, 76), men: harmony(2, 48, 56), cello: bass('r-|--', 34), boom: EVERY_4,
      },
    },
  ],
});

// World 6, C Ionian, the false calm. World 1's key, a tune made of World 1's,
// a 3+3+2 lilt and the lightest band in the game. Over all of it one glass F#
// holds, stutters, and holds again. It is the glow of the waves, and it is the note the
// rest of the game moves to.
const overworld6 = () => arrange({
  bpm: 116,
  introSections: 1,
  voices: {
    glow: glass(0.13, { attack: 1.5, release: 0.4, pan: -0.2 }),
    strum: harp(0.3, { pan: -0.3 }), mallet: mallet(0.22, { pan: 0.35 }), flute: flute(0.42), high: strings(0.28), warm: pad(0.16), pad: strings(0.12, { attack: 0.4, release: 0.8 }),
    bass: bassGuitar(0.36), kick: drum('kick', 0.2), clap: drum('clap', 0.18, { hall: 0.3 }), shaker: drum('shaker', 0.36, { pan: 0.3 }), swell: drum('swell', 0.09),
  },
  sections: [
    { chords: 'C G/B Am F', play: { glow: pedal('x-------|-------.|x-------|-------.', 90), strum: arp('0..2..4.', 55), warm: harmony(3, 52, 62), shaker: 'x.ox.ox.', swell: breathe(116) } },
    {
      chords: 'C G/B Am F Am F C/E G',
      play: {
        glow: pedal('x-------|--------|--------|-------.', 90),
        flute: 'E5q. D5q. C5q | D5q. B4q. G4q | C5q. E5q. A5q | F5q. E5q. C5q | E5q. A5q. C6q | A5q. G5q. F5q | G5q. E5q. C5q | D5h. rq',
        strum: arp('0.12.34.', 55), warm: harmony(3, 52, 62), bass: bass('r--r--5-'), kick: 'x..x..x.', shaker: 'xoxxoxxo',
      },
    },
    {
      chords: 'F G Em7 Am Dm7 G C C',
      play: {
        glow: pedal('x-------|--------|--------|-------.', 90),
        high: 'A5q. C6q. A5q | B5q. D6q. B5q | G5q. B5q. G5q | A5h. E5q | F5q. A5q. D6q | B5q. A5q. G5q | E5h. G5q | C6h. rq',
        mallet: arp('02420242', 72), strum: arp('0.12.34.', 55), pad: harmony(4, 48, 60), bass: bass('r--r--5-|r--r--8-'),
        kick: 'x..x..x.', clap: '....x...', shaker: 'xoxxoxxo', swell: breathe(116),
      },
    },
    {
      chords: 'C G/B Am F Am F C/E G',
      play: {
        glow: pedal('x-------|--------|--------|-------.', 90),
        high: 'E5q. D5q. C5q | D5q. B4q. G4q | C5q. E5q. A5q | F5q. E5q. C5q | E5q. A5q. C6q | A5q. G5q. F5q | G5q. E5q. C5q | D5h. rq',
        flute: 'G5h. E5q | D5h. B5q | A5h. C6q | C6h. A5q | C6h. E6q | F6h. C6q | G5h. C6q | B5h. rq',
        mallet: arp('02420242', 72), strum: arp('0.12.34.', 55), pad: harmony(4, 48, 60), bass: bass('r--r--5-|r--r--8-'), kick: 'x..x..x.', clap: '....x...', shaker: 'xoxxoxxo',
      },
    },
  ],
});

// World 7, whole-tone on F#, the last sun. Everything that moved under the
// tune is gone: no harmony, no bass line, no beat. One F# is held from end to
// end so that the floor can be felt, a violin sings in the six pitches that
// have no home among them, a second one answers half a bar later a third
// higher, and the canyon gives both of them back.
const WORLD7_SONG = `
  F#4q A#4q D5q. C5e | G#4q C5q E5q. D5e | A#4q D5q F#5q. E5e | D5h. rq | F#5q E5q D5q. C5e | A#4q D5q C5q. A#4e | G#4q C5q E5q. D5e | C5h. rq |
  D5q F#5q A#5q. G#5e | F#5q E5q G#5q. F#5e | A#5q G#5q C6q. A#5e | F#5h. rq | E5q G#5q F#5q. D5e | C5q E5q D5q. A#4e | G#4q A#4q C5q. D5e | F#4h. rq`;
const overworld7 = () => {
  const song = melody(WORLD7_SONG);
  return arrange({
    bpm: 76,
    voices: {
      floor: cello(0.3, { attack: 2.5, release: 2 }),
      violin: solo(0.42, { hall: 0.7, echo: 0.4, attack: 0.12, release: 0.5, pan: -0.2 }),
      answer: solo(0.27, { hall: 0.8, echo: 0.45, attack: 0.14, release: 0.6, pan: 0.45, cutoff: 3000 }),
    },
    sections: [
      {
        chords: 'F#5 F#5 F#5 F#5 F#5 F#5 F#5 F#5 F#5 F#5 F#5 F#5 F#5 F#5 F#5 F#5',
        play: { floor: pedal(`x-${'|--'.repeat(15)}`, 42), violin: given(song), answer: given(later(transpose(song, 4), 2)) },
      },
    ],
  });
};

// World 8, F# Phrygian, the loss. A piano tries to remember THEME. It has
// moved a tritone and every note that does not fit has sunk to the one below,
// each phrase drops more of its end than the one before, and after seven bars
// of harmony the eighth is empty in every voice.
function eroded(drops: number[]): VoiceNote[] {
  const bars = THEME.split('|');
  return drops.flatMap((drop, i) => {
    const phrase = bend(melody(`${bars[i * 2]} | ${bars[i * 2 + 1]}`), -6, F_SHARP_PHRYGIAN, -1);
    const sounding = phrase.filter((note) => note.midi !== null);
    const gone = new Set(sounding.slice(sounding.length - drop));
    return phrase.map((note) => (drop && gone.has(note) ? { midi: null, beats: note.beats } : note));
  });
}
const firstSeven = (notes: VoiceNote[]): VoiceNote[] => {
  const out: VoiceNote[] = [];
  let left = 28;
  for (const note of notes) {
    if (left <= 0) break;
    out.push({ ...note, beats: Math.min(note.beats, left) });
    left -= note.beats;
  }
  return out;
};
const overworld8 = () => {
  const chords = 'F#m A F#m G D Bm G';
  return arrange({
    bpm: 58,
    voices: {
      piano: piano(0.5, { hall: 0.55, cutoff: 2400, release: 1.2 }), left: piano(0.22, { hall: 0.5, cutoff: 1600, release: 1.5 }),
      low: cello(0.22, { attack: 0.7, release: 1.4 }), pad: strings(0.1, { attack: 1.2, release: 1.8, cutoff: 1800 }), voice: choir(0.13, { attack: 0.8, release: 1.6 }),
      boom: drum('boom', 0.098, { hall: 0.5 }),
    },
    sections: [
      { chords, play: { piano: given(firstSeven(eroded([0, 1, 2, 2]))), left: arp('0.2.4.2.', 42), low: bass('r---', 30) } },
      { chords: 'F#m', play: {} },
      { chords, play: { piano: given(firstSeven(eroded([1, 3, 4, 3]))), low: bass('r---', 30), pad: harmony(3, 54, 64), voice: 'A4w | C#5w | C#5h. A4q | B4w | A4w | F#4h B4h | G4w', boom: EVERY_4 } },
      { chords: 'F#m', play: {} },
    ],
  });
};

// World 9, F# Phrygian dominant, fire. F# and G grind against each other over
// a bare pulse, one drum on the first beat, and never settle into a groove.
// The violin has a scorched scale and metal falls around it.
const overworld9 = () => arrange({
  bpm: 140,
  voices: {
    pulse: drum('taiko', 0.28, { hall: 0.3 }), boom: drum('boom', 0.24, { hall: 0.4 }), anvil: drum('anvil', 0.17, { hall: 0.5, pan: 0.4 }), swell: drum('swell', 0.12, { hall: 0.4 }),
    low: growl(0.53, { release: 0.4 }), grind: men(0.39, { attack: 0.5, release: 0.8 }), scrape: spiccato(0.4, { pan: -0.35 }),
    violin: solo(0.4, { drive: 1.6, hall: 0.4 }), stumble: mallet(0.2, { pan: 0.3, drive: 2 }), brass: brass(0.3, { attack: 0.25, release: 0.5 }),
  },
  sections: [
    {
      chords: 'F# G F# G Bm G F# G',
      play: {
        pulse: 'X...', low: pedal('x---', 30), grind: harmony(3, 48, 56), boom: EVERY_4, anvil: '................|..........x.....|................|...x........x...',
        violin: 'F#5q. G5e A#5q G5q | B5q. A#5e G5h | A#5e re C#6q. B5e A#5q | G5h. rq | D6q. C#6e B5q F#5q | G5q. B5e D6h | C#6q. A#5e F#5q A#5q | G5h. rq',
      },
    },
    {
      chords: 'F# G F# G Bm G F# G',
      play: {
        pulse: 'X...', low: pedal('x---', 30), grind: harmony(3, 48, 56), scrape: harmony(2, 54, 62, 'x.x..x....x.x...|x.x..x.........x'), boom: EVERY_4,
        stumble: arp('0.12.34..5.2.1..|3..4.1..0....2..', 66), anvil: '......x.........|..........x.....|...x............|...x........x...', swell: breathe(140),
      },
    },
    {
      chords: 'F# G F# G Bm G F# G',
      play: {
        pulse: 'X...', low: pedal('x---', 30), grind: harmony(3, 48, 56), scrape: harmony(2, 54, 62, 'x.x..x....x.x...|x.x..x.........x'), boom: EVERY_4,
        violin: 'F#5q. G5e A#5q G5q | B5q. A#5e G5h | A#5e re C#6q. B5e A#5q | G5h. rq | D6q. C#6e B5q F#5q | G5q. B5e D6h | C#6q. A#5e F#5q A#5q | G5h. rq',
        brass: 'F#3h. C#4q | D4h G3h | F#3h. C#4q | D4h B3h | B3h F#4h | G4h D4h | C#4h A#3h | B3h G3h', anvil: '................|..........x.....|................|...x........x...', swell: breathe(140),
      },
    },
  ],
});

// World 10, F# Lydian, the Mirror. The tune the player set out with, in a
// clear voice, and a second, distorted voice that is learning it: a bar
// behind, a bar behind, half a bar behind, and at last together with it.
// Under them the Mirror murmurs the worlds it has devoured, two or three at
// once in its own key and all through the same distortion. The closer the
// copy comes the less of that is left, until only the copy, a choir on the
// tritone and the great drum remain. C, the home of Worlds 1 to 6, is in here
// as the raised fourth.
// The men hold F# throughout. C comes in under it where the harmony has one,
// so the tritone opens in the fourth bar, closes, and opens again for the
// sixth and the seventh.
const TRITONE: VoiceNote[] = [
  { midi: [42, 54], beats: 12 }, { midi: [48, 54], beats: 4 }, { midi: [42, 54], beats: 4 }, { midi: [48, 54], beats: 8 }, { midi: [49, 54], beats: 4 },
];
const overworld10 = () => {
  const subject = bend(melody(THEME), -6, F_SHARP_LYDIAN, 1);
  const cells = given(bend(melody(`${CELLS} | ${CELLS} | ${CELLS} | ${CELLS}`), -6, F_SHARP_LYDIAN, 1));
  const wind = given(bend(melody(Array(8).fill(WIND).join('|')), -6, F_SHARP_LYDIAN, 1));
  const chords = 'F# C#/F# D#m/F# Cdim/F# F# Cdim/F# G#/F# C#sus4/F#';
  return arrange({
    bpm: 158,
    voices: {
      floor: organ(0.38, { attack: 1.2, release: 1.5 }), tritone: men(0.4, { attack: 1.5, release: 1.5 }), choir: choir(0.46, { attack: 0.5, release: 0.9 }),
      self: piano(0.46, { hall: 0.45, release: 0.8 }), selfHigh: flute(0.24, { hall: 0.5 }),
      copy: synth(0.24, { drive: 3, hall: 0.4, pan: 0.35 }), copyLow: brass(0.22, { drive: 2, hall: 0.4, attack: 0.05 }),
      cells: mallet(0.22, { drive: 3, pan: -0.55 }), wind: harp(0.16, { drive: 3, pan: 0.55 }), orbit: synth(0.09, { drive: 2.5, pan: -0.3, vibrato: 0, cutoff: 1800 }),
      strings: spiccato(0.31, { drive: 2, pan: 0.1 }), glass: glass(0.1, { drive: 1.5 }),
      heart: drum('taiko', 0.25, { hall: 0.4 }), boom: drum('boom', 0.35, { hall: 0.4 }), crash: drum('crash', 0.21, { hall: 0.5 }), swell: drum('swell', 0.18, { hall: 0.4 }),
    },
    sections: [
      {
        chords,
        play: {
          floor: pedal('x-|--|--|--|--|--|--|--', 30), self: given(subject), copy: given(later(transpose(subject, 0), 4)),
          cells, wind, orbit: arp('0123210123210123', 54), glass: pedal('x-|--|--|--|--|--|--|--', 84), heart: 'X.x.....', boom: EVERY_8,
        },
      },
      {
        chords,
        play: {
          floor: pedal('x-|--|--|--|--|--|--|--', 30), tritone: given(TRITONE), self: given(subject), selfHigh: given(transpose(subject, 12)),
          copy: given(later(subject, 4)), copyLow: given(later(transpose(subject, -12), 4)),
          wind, strings: harmony(2, 54, 62, 'x.xx.xx.x.xx.xx.'), heart: 'X.x.X.xx', boom: EVERY_4, crash: EVERY_8, swell: breathe(158),
        },
      },
      {
        chords,
        play: {
          floor: pedal('x-|--|--|--|--|--|--|--', 30), tritone: given(TRITONE), choir: harmony(3, 58, 68), self: given(subject),
          copy: given(later(subject, 2)), copyLow: given(later(transpose(subject, -12), 2)),
          orbit: arp('0123210123210123', 54), heart: 'X.x.X.xx', boom: EVERY_4, crash: EVERY_8, swell: breathe(158),
        },
      },
      {
        chords,
        play: {
          floor: pedal('x-|--|--|--|--|--|--|--', 30), tritone: given(TRITONE), choir: given(transpose(TRITONE, 24)),
          self: given(subject), copy: given(subject), copyLow: given(transpose(subject, -12)), heart: 'X.......', boom: EVERY_4, crash: EVERY_8,
        },
      },
    ],
  });
};

// ==========================================================================
// The battles
// ==========================================================================

// World 1, D minor: the adventure begins. Strings in sixteenths, brass and
// guitars, and the CHORUS that the last battle brings back.
const battle1 = () => arrange({
  bpm: 160,
  introSections: 1,
  voices: {
    ...kit(),
    run: spiccato(0.51, { pan: 0.3 }), brass: brass(0.49), high: strings(0.43), lead: synth(0.27), horn: horn(0.38, { pan: -0.2 }), choir: choir(0.26), pad: strings(0.16),
    chug: chug(0.33), guitar: guitar(0.26), bass: growl(0.6), timpani: { inst: 'timpani', gain: 0.4, hall: 0.3, release: 1 },
  },
  sections: [
    {
      chords: 'Dm Dm Bb A',
      play: {
        run: arp('0100201001002010', 62), brass: harmony(3, 58, 66, 'X.....x.........|X.....x.........|X.....x.........|X...X...X.X.X.X.'), timpani: bass('r...|r...|r...|r.rr', 38),
        tom: '................|................|............x.x.|3.3.3.1.1.1.0000', crash: EVERY_4, swell: breathe(160),
      },
    },
    {
      chords: 'Dm C Bb C Dm F Gm A',
      play: {
        brass: FIRST_VERSE, lead: FIRST_VERSE, run: arp('0100201001002010', 62), chug: bass('r.rrr.rrr.rrr.rr', 38), bass: bass('r.r.r.r.r.r.r.8.'),
        kick: 'X.....x.x.x.....', snare: '....X.......X...|....X.......X...|....X.......X...|....X.......X.xx', hat: 'x.o.x.o.x.o.x.o.', crash: EVERY_8,
      },
    },
    {
      chords: 'Bb C Am7 Dm Gm7 C F A',
      play: {
        high: `D5q F5q A5q. G5e | G5q. F5e E5q C5q | E5q. D5e C5q E5q | D5h. A4q | Bb4q D5q G5q. F5e | E5q. F5e G5q C6q | A5h. G5e F5e | E5q. F5e E5q C#5q`,
        horn: 'F4h D4h | E4h G4h | G4h E4h | F4h D4h | D4h G4h | G4h E4h | F4h A4h | A4h E4h',
        run: arp('0123212301232123', 62), pad: harmony(4, 50, 60), bass: bass('r..r..r.r..r..8.'), guitar: bass('r-------', 38),
        kick: 'X..x..x...x.x...', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.', crash: EVERY_8, tom: '.|.|.|.|.|.|.|........2222.1.0', swell: breathe(160),
      },
    },
    {
      chords: CHORUS_CHORDS,
      play: {
        high: CHORUS, lead: CHORUS, brass: shifted(CHORUS, -12), choir: harmony(3, 60, 70), run: arp('0123212301232123', 62),
        chug: bass('r.rrr.rrr.rrr.rr', 38), guitar: bass('r-------', 38), bass: bass('r.r.r.r.r.r.r.8.'),
        kick: 'X.x...x.X.x...x.', snare: '....X.......X..o', open: '..x...x...x...x.', hat: 'x...x...x...x...', crash: EVERY_4,
      },
    },
    {
      chords: 'Gm Dm Bb A',
      play: {
        horn: 'D5q. C5e Bb4q G4q | A4h. F4q | D4q. F4e Bb4q D5q | C#5h E5h', run: arp('0100201001002010', 62), pad: harmony(4, 50, 60), bass: bass('r...............'),
        kick: 'X...x...x...x...', tom: '....x..x....x...|....x..x....x...|....x..x....x...|3.3.2.2.1.1.0000', timpani: bass('r...|r...|r...|r.rr', 38), crash: EVERY_4, swell: breathe(160),
      },
    },
  ],
});

// World 2, A minor: a groove cut in stone. Slap bass, mallets and brass
// answering each other off the beat.
const battle2 = () => arrange({
  bpm: 150,
  introSections: 1,
  voices: {
    ...kit(0.95),
    mallet: mallet(0.42, { pan: -0.3 }), pizz: pizz(0.36, { pan: 0.35 }), stab: brass(0.38), lead: synth(0.32), flute: flute(0.47), high: strings(0.4), pad: strings(0.15), bass: growl(0.67), chug: chug(0.22),
    clap: drum('clap', 0.28, { hall: 0.2 }), shaker: drum('shaker', 0.34, { pan: -0.3 }),
  },
  sections: [
    { chords: 'Am7 G Am7 G', play: { bass: bass('R..r..8.7.5.r...'), mallet: arp('0.2.3..2.3.5.3..', 60), clap: '....x.......x...', shaker: 'xoxxxoxxxoxxxoxx', crash: EVERY_4, swell: breathe(150) } },
    {
      chords: 'Am7 G Am7 G Fmaj7 G Am7 E7',
      play: {
        lead: 'A5q. G5e E5q C5e D5e | B4q. D5e G5q. D5e | C5e D5e E5q. G5e A5q | B5q. A5e G5q D5q | A5q. C6e B5e A5e G5q | B5q. A5e G5q B5q | C6q. B5e A5q E5q | G#5h. B5q',
        mallet: arp('0.2.3..2.3.5.3..', 60), stab: harmony(3, 57, 66, '......X.........|......X...x.....'), bass: bass('R..r..8.7.5.r.8.'),
        kick: 'X..x..x...x.....', snare: '....X..o.o..X...', hat: 'x.xxx.xxx.xxx.xx', crash: EVERY_8,
      },
    },
    {
      chords: 'Dm Bb F C Dm Bb E7sus4 E7',
      play: {
        flute: 'F5q. E5e D5q A5q | Bb5q. A5e F5q D5q | C5q. F5e A5q C6q | G5h E5q C5q | F5q. G5e A5q D6q | D6q. C6e Bb5q F5q | E5q. A5e B5q D6q | B5h G#5h',
        pizz: arp('0.2.4.2.3.5.4.2.', 60), pad: harmony(4, 50, 60), bass: bass('r..r..r.r..r..5.'), kick: 'X..x..x...x.....', snare: '....X.......X...', shaker: 'xoxxxoxxxoxxxoxx',
        crash: EVERY_8, tom: '.|.|.|.|.|.|.|........2.2.1.00', swell: breathe(150),
      },
    },
    {
      chords: 'Fmaj7 G Em7 Am Fmaj7 G Am,G Am',
      play: {
        high: 'A5q. G5e A5q C6q | B5h G5q D5q | E5q. G5e B5q D6q | C6h. A5q | A5q. C6e E6q C6q | D6q. B5e G5q B5q | C6q A5q B5q G5q | A5h. rq',
        lead: 'A5q. G5e A5q C6q | B5h G5q D5q | E5q. G5e B5q D6q | C6h. A5q | A5q. C6e E6q C6q | D6q. B5e G5q B5q | C6q A5q B5q G5q | A5h. rq',
        stab: harmony(3, 57, 66, 'X..x..x.........'), mallet: arp('0.2.3..2.3.5.3..', 60), chug: bass('r..r..r.r..r..r.', 38), bass: bass('R..r..8.r..r..8.'), pad: harmony(4, 50, 60),
        kick: 'X..x..x.X.x.....', snare: '....X..o.o..X..o', hat: 'x.xxx.xxx.xxx.xx', clap: '....x.......x...', crash: EVERY_4,
      },
    },
  ],
});

// World 3, C# minor: a chase in the wind. A fiddle over a dance beat, the
// arpeggio running as fast as the piece allows.
const battle3 = () => arrange({
  bpm: 148,
  introSections: 1,
  voices: {
    ...kit(0.95),
    arpeggio: synth(0.23, { pan: 0.3, gate: 0.6, vibrato: 0 }), violin: solo(0.53), lead: synth(0.24), high: strings(0.38), flute: flute(0.39), pad: strings(0.21, { attack: 0.05 }), bass: growl(0.63), guitar: guitar(0.21),
    harp: harp(0.26, { pan: -0.3 }),
  },
  sections: [
    { chords: 'C#m B A B', play: { arpeggio: arp('0123456765432123', 61), harp: arp('0.2.4.2.', 49), kick: '....|....|x...x...x...x...|x...x...x.x.xxxx', crash: EVERY_4, swell: breathe(148) } },
    {
      chords: 'C#m B A B C#m E F#m G#',
      play: {
        violin: `C#5s D#5s E5e G#5q. F#5e E5q | D#5q. E5e F#5q B5q | A5q. G#5e E5q C#5q | D#5h F#5h | E5q. F#5e G#5q C#6q | B5q. A5e G#5q E5q | A5q. B5e C#6q A5q | G#5h C6h`,
        arpeggio: arp('0123456765432123', 61), harp: arp('0.2.4.2.', 49), bass: bass('..r...r...r...r.'), pad: harmony(4, 49, 59),
        kick: 'X...X...X...X...', snare: '....x.......x...', open: '..x...x...x...x.', hat: 'xoxoxoxoxoxoxoxo', crash: EVERY_8,
      },
    },
    {
      chords: 'F#m D A E F#m D E G#',
      play: {
        flute: 'C#6q. B5e A5q F#5q | F#5q. A5e D6q C#6q | C#6h. A5q | B5q. A5e G#5q E5q | A5q. B5e C#6q F#6q | F#6q. E6e D6q A5q | E6q. D#6e B5q G#5q | G#5q A#5q C6q D#6q',
        arpeggio: arp('0123456765432123', 61), pad: harmony(4, 49, 59, 'x..x..x.x..x..x.'), bass: bass('r..r..r.r..r..8.'),
        kick: 'X..x..x.X..x..x.', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.', crash: EVERY_8, tom: '.|.|.|.|.|.|.|2.2.2.2.1.1.0000', swell: breathe(148),
      },
    },
    {
      chords: 'A B G#m C#m A B C#m,G#m C#m',
      play: {
        violin: 'E6q. D#6e C#6q A5q | F#6q. E6e D#6q B5q | D#6q. C#6e B5q G#5q | C#6h. G#5q | E6q. D#6e C#6q E6q | F#6q. G#6e F#6q D#6q | E6h D#6q B5q | C#6h. rq',
        high: 'E5q. D#5e C#5q A4q | F#5q. E5e D#5q B4q | D#5q. C#5e B4q G#4q | C#5h. G#4q | E5q. D#5e C#5q E5q | F#5q. G#5e F#5q D#5q | E5h D#5q B4q | C#5h. rq',
        lead: 'E5q. D#5e C#5q A4q | F#5q. E5e D#5q B4q | D#5q. C#5e B4q G#4q | C#5h. G#4q | E5q. D#5e C#5q E5q | F#5q. G#5e F#5q D#5q | E5h D#5q B4q | C#5h. rq',
        arpeggio: arp('0123456765432123', 61), pad: harmony(4, 49, 59), guitar: bass('r-------', 37), bass: bass('..r...r...r...r.'),
        kick: 'X...X...X...X...', snare: '....X.......X..o', open: '..x...x...x...x.', hat: 'xoxoxoxoxoxoxoxo', crash: EVERY_4,
      },
    },
  ],
});

// World 4, E minor: inside the storm, the fastest beat so far. Broken drums
// at twice the speed of the harmony, and the orbit going round on top.
const battle4 = () => arrange({
  bpm: 172,
  introSections: 1,
  voices: {
    ...kit(),
    orbit: piano(0.3, { pan: 0.25 }), lead: synth(0.35), brass: brass(0.46), high: strings(0.43), choir: choir(0.26), pad: strings(0.15), chug: chug(0.34), guitar: guitar(0.26), bass: growl(0.63),
    boom: drum('boom', 0.25, { hall: 0.3 }), ride: drum('ride', 0.2, { pan: 0.3 }),
  },
  sections: [
    { chords: 'Em C Em D', play: { orbit: arp(ORBIT.repeat(2), 64), boom: EVERY_4, brass: harmony(3, 59, 67, 'X...............|................|X...............|X.....X.....X...'), hat: 'xoxoxoxoxoxoxoxo', kick: '.|.|X...X...X...X...|X.X.X.X.XXXXXXXX', crash: EVERY_4, swell: breathe(172) } },
    {
      chords: 'Em D C D Em G Am B',
      play: {
        lead: 'B4e E5e G5q. F#5e E5q | D5e F#5e A5q. G5e F#5q | G5q. E5e C5q E5q | F#5h. D5q | E5e G5e B5q. A5e G5q | D6q. B5e G5q B5q | C6q. B5e A5q E5q | D#5h F#5h',
        orbit: arp(ORBIT.repeat(2), 64), chug: bass('r..r..r.r..r..r.', 38), bass: bass('r..r..r.r..r..8.'), pad: harmony(4, 50, 60),
        kick: 'X.........X.....|X..x......X.....', snare: '....X..o.o..X...', ride: 'x.x.x.x.x.x.x.x.', crash: EVERY_8,
      },
    },
    {
      chords: 'Am F C G Am F B B7',
      play: {
        brass: 'E4q. A4e C5q B4q | A4h F4h | G4q. E4e C4q G4q | B4q. A4e G4q D4q | C5q. B4e A4q E4q | A4q. C5e F5q E5q | D#5h. B4q | F#4q A4q B4q D#5q',
        high: 'E5q. A5e C6q B5q | A5h F5h | G5q. E5e C5q G5q | B5q. A5e G5q D5q | C6q. B5e A5q E5q | A5q. C6e F6q E6q | D#6h. B5q | F#5q A5q B5q D#6q',
        orbit: arp(ORBIT.repeat(2), 64), guitar: bass('r-------', 38), bass: bass('r...r...r...r...'), kick: 'X.......X.......', snare: '........X.......', hat: 'x...x...x...x...',
        crash: EVERY_4, tom: '.|.|.|.|.|.|.|2222....1111.000', swell: breathe(172),
      },
    },
    {
      chords: 'C D Bm Em C D Em Em',
      play: {
        high: 'G5q. A5e B5q E6q | D6q. C6e A5q F#5q | D6q. B5e F#5q B5q | E6h. B5q | G6q. F#6e E6q C6q | F#6q. E6e D6q A5q | B5q. D6e E6q G6q | E6h. rq',
        lead: 'G5q. A5e B5q E6q | D6q. C6e A5q F#5q | D6q. B5e F#5q B5q | E6h. B5q | G6q. F#6e E6q C6q | F#6q. E6e D6q A5q | B5q. D6e E6q G6q | E6h. rq',
        choir: harmony(3, 59, 69), orbit: arp(ORBIT.repeat(2), 64), chug: bass('r.rrr.rrr.rrr.rr', 38), guitar: bass('r-------', 38), bass: bass('r.r.r.r.r.r.r.8.'),
        kick: 'X.x.......X..x..', snare: '....X..o.o..X..o', ride: 'x.x.x.x.x.x.x.x.', crash: EVERY_4,
      },
    },
  ],
});

// World 5, F minor: something large under the ice. Half the speed of the
// others and twice the weight, great drums and a choir, glass running above.
const battle5 = () => arrange({
  bpm: 110,
  introSections: 1,
  voices: {
    ...kit(0.95),
    taiko: drum('taiko', 0.3, { hall: 0.3 }), boom: drum('boom', 0.35, { hall: 0.3 }), shards: bell(0.24, { pan: 0.35, echo: 0.15 }), voice: choir(0.6), men: men(0.38), violin: solo(0.43), high: strings(0.43),
    pad: strings(0.18), low: spiccato(0.54, { pan: -0.3 }), brass: brass(0.41), bass: growl(0.7), guitar: guitar(0.24),
  },
  sections: [
    { chords: 'Fm Db Fm C', play: { shards: arp('0.2.4.3.5.4.2.1.', 72), men: harmony(3, 48, 56), boom: 'X.......', taiko: '.|......x.|.|x.x.x.xx', swell: breathe(110) } },
    {
      chords: 'Fm Eb Db Eb Fm Ab Bbm C',
      play: {
        voice: 'C5h F5q. G5e | Ab5q. G5e Eb5h | F5h Db5q Ab4q | Bb4h. rq | C5h F5q. Ab5e | C6h Ab5q Eb5q | Db6q. C6e Bb5q F5q | E5h G5h',
        shards: arp('0.2.4.3.5.4.2.1.', 72), low: bass('r.rrr.r.r.rrr.r.', 48), bass: bass('R-----r-----8---', 29), men: harmony(3, 48, 56),
        taiko: 'X..x..x...x.....', snare: '........X.......', kick: 'X.........x.....', hat: 'x.o.x.o.x.o.x.oo', boom: EVERY_4, crash: EVERY_8,
      },
    },
    {
      chords: 'Bbm Gb Db Ab Bbm Gb C C',
      play: {
        violin: 'F5h Db6h | Bb5h. Gb5q | Ab5q. F5e Db5h | Eb5h C5h | F5q. Gb5e F5q Db5q | Bb5h Db6h | C6h. Bb5q | G5h E5h',
        shards: arp('0123432101234321', 72), pad: harmony(4, 48, 58), bass: bass('r---------------', 29), taiko: 'X.......x.x.....', boom: 'X.......', swell: breathe(110),
      },
    },
    {
      chords: 'Db Eb Cm Fm Db Eb Fm Fm',
      play: {
        high: 'F5h Ab5q Db6q | Eb6q. Db6e Bb5q G5q | C6h Eb6q G5q | Ab5h. C6q | F6h Eb6q Db6q | Eb6q. F6e G6q Eb6q | F6h C6h | Ab5h. rq',
        voice: 'F5h Ab5h | G5h Bb5h | G5h Eb5h | F5h Ab5h | Ab5h Db6h | Bb5h Eb6h | C6h Ab5h | F5h. rq',
        brass: harmony(3, 53, 63, 'X.....x.X.......'), shards: arp('0123432101234321', 72), low: bass('r.rrr.r.r.rrr.rr', 48), bass: bass('R-----r-----8---', 29), guitar: bass('r-------', 36), men: harmony(3, 48, 56),
        taiko: 'X..x..x.x.x.x.xx', snare: '........X.......', kick: 'X.....x...x.....', hat: 'x.o.x.o.x.o.x.oo', boom: EVERY_4, crash: EVERY_4,
      },
    },
  ],
});

// World 6, G minor: a gallop along the coast, bright brass and a tune to
// shout. The calm world has the most cheerful fight.
const battle6 = () => arrange({
  bpm: 164,
  introSections: 1,
  voices: {
    ...kit(),
    gallop: spiccato(0.58, { pan: 0.25 }), brass: brass(0.54), lead: synth(0.24), high: strings(0.43), flute: flute(0.39), horn: horn(0.38, { pan: -0.25 }), pad: strings(0.16), chug: chug(0.3), guitar: guitar(0.24), bass: growl(0.63),
    timpani: { inst: 'timpani', gain: 0.32, hall: 0.3, release: 1 },
  },
  sections: [
    { chords: 'Gm F Eb D', play: { gallop: harmony(3, 55, 65, 'x.xxx.xxx.xxx.xx'), timpani: bass('r.rrr...', 38), brass: 'D5q. G5e D5h | C5q. F5e C5h | Bb4q. Eb5e Bb4h | A4q D5q F#5q A5q', snare: '.|.|.|x.xxx.xxx.xxxxxx', crash: EVERY_4, swell: breathe(164) } },
    {
      chords: 'Gm F Eb F Gm Bb Cm D',
      play: {
        brass: 'D5q. G5e Bb5q A5q | A5q. G5e F5q C5q | G5q. F5e Eb5q Bb4q | C5h F5h | D5q. G5e Bb5q D6q | D6q. C6e Bb5q F5q | Eb6q. D6e C6q G5q | F#5h A5h',
        gallop: harmony(3, 55, 65, 'x.xxx.xxx.xxx.xx'), bass: bass('r.rrr.rrr.rrr.88'), chug: bass('r.rrr.rrr.rrr.rr', 38), timpani: bass('r.......|r.....r.', 38),
        kick: 'X.x...x.X.x...x.', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.', crash: EVERY_8,
      },
    },
    {
      chords: 'Cm Ab Eb Bb Cm Ab D D',
      play: {
        high: 'G5q. C6e Eb6q D6q | C6h Ab5q Eb5q | G5q. Bb5e Eb6q G5q | F5h. D5q | Eb5q. G5e C6q Bb5q | Ab5q. C6e Eb6q C6q | D6h. A5q | F#5q A5q C6q D6q',
        horn: 'Eb4h G4h | Ab4h C5h | Bb4h G4h | D4h F4h | G4h Eb4h | C4h Eb4h | F#4h A4h | D4h F#4h',
        pad: harmony(4, 50, 60), gallop: arp('0123212301232123', 60), bass: bass('r..r..r.r..r..5.'), kick: 'X..x..x...x.x...', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.', crash: EVERY_8,
        tom: '.|.|.|.|.|.|.|2.222.11.1.0.000', swell: breathe(164),
      },
    },
    {
      chords: 'Eb F Dm Gm Eb F Gm Gm',
      play: {
        brass: 'Bb5q. C6e D6q G5q | C6q. A5e F5q A5q | D6q. C6e A5q F5q | Bb5h. G5q | Eb6q. D6e C6q Bb5q | C6q. D6e F6q C6q | D6q. C6e Bb5q A5q | G5h. rq',
        high: 'Bb5q. C6e D6q G5q | C6q. A5e F5q A5q | D6q. C6e A5q F5q | Bb5h. G5q | Eb6q. D6e C6q Bb5q | C6q. D6e F6q C6q | D6q. C6e Bb5q A5q | G5h. rq',
        flute: 'rw | F6h C6h | rw | D6h. Bb5q | G6h Eb6h | A5h C6h | Bb5h D6h | G6h. rq', gallop: harmony(3, 55, 65, 'x.xxx.xxx.xxx.xx'), guitar: bass('r-------', 38), chug: bass('r.rrr.rrr.rrr.rr', 38),
        bass: bass('r.rrr.rrr.rrr.88'), kick: 'X.xxX.xxX.xxX.xx', snare: '....X.......X..o', open: '..x...x...x...x.', crash: EVERY_4, timpani: bass('r.......|r.....r.', 38),
      },
    },
  ],
});

// World 7, B minor: the last fight with the sun on it. The piano runs, the
// strings sing, and it is as beautiful as it is fast.
const battle7 = () => arrange({
  bpm: 158,
  introSections: 1,
  voices: {
    ...kit(),
    run: piano(0.34, { pan: 0.2 }), answer: harp(0.29, { pan: -0.45, echo: 0.3 }), violin: solo(0.5), high: strings(0.45), horn: horn(0.43, { pan: -0.2 }), choir: choir(0.27), pad: strings(0.18), chug: chug(0.25), guitar: guitar(0.22), bass: growl(0.58),
  },
  sections: [
    { chords: 'Bm G Em F#', play: { run: arp('0123456543210123', 59), violin: 'F#5h. B5q | D6h B5h | G5q. F#5e E5h | C#5h A#4h', pad: harmony(4, 50, 60), swell: breathe(158), tom: '.|.|.|3.3.2.2.1.1.0000' } },
    {
      chords: 'Bm A G A Bm D Em F#',
      play: {
        violin: 'F#5h B5q. C#6e | C#6q. B5e A5q E5q | D5q. G5e B5q A5q | E5h. C#5q | F#5h B5q. C#6e | D6q. C#6e A5q F#5q | G5q. A5e B5q E6q | C#6h A#5h',
        run: arp('0123456543210123', 59), answer: arp('4.2.3.1.', 71), pad: harmony(4, 50, 60), bass: bass('r..r..r.r..r..8.'), chug: bass('r..r..r.r..r..r.', 38),
        kick: 'X..x..x...x.....', snare: '....X.......X...', hat: 'x.o.x.o.x.o.x.o.', crash: EVERY_8,
      },
    },
    {
      chords: 'Em C G D Em C F# F#',
      play: {
        horn: 'B4q. G4e E4q B3q | C4q. E4e G4q C5q | B4h D5h | A4h. F#4q | G4q. B4e E5q D5q | E5q. D5e C5q G4q | A#4h C#5h | F#4h. rq',
        high: 'E5h G5h | G5h E5h | D5h G5h | F#5h A5h | B5h G5h | C6h E6h | C#6h A#5h | F#5q A#5q C#6q E6q',
        run: arp('0123456543210123', 59), bass: bass('r...r...r...r...'), kick: 'X.......X.......', snare: '........X.......', hat: 'x...x...x...x...', crash: EVERY_8,
        tom: '.|.|.|.|.|.|.|3.3.2.2.1.1.0000', swell: breathe(158),
      },
    },
    {
      chords: 'G A F#m Bm G A Bm Bm',
      play: {
        high: 'B5q. C#6e D6q G6q | E6h C#6q A5q | C#6q. B5e A5q F#5q | D6h. B5q | G6q. F#6e E6q D6q | C#6q. D6e E6q A6q | F#6h D6q C#6q | B5h. rq',
        violin: 'B4q. C#5e D5q G5q | E5h C#5q A4q | C#5q. B4e A4q F#4q | D5h. B4q | G5q. F#5e E5q D5q | C#5q. D5e E5q A5q | F#5h D5q C#5q | B4h. rq',
        choir: harmony(3, 59, 69), run: arp('0123456543210123', 59), guitar: bass('r-------', 38), chug: bass('r.rrr.rrr.rrr.rr', 38), bass: bass('r.r.r.r.r.r.r.8.'),
        kick: 'X.x...x.X.x...x.', snare: '....X.......X..o', open: '..x...x...x...x.', hat: 'x...x...x...x...', crash: EVERY_4,
      },
    },
  ],
});

// World 8, C minor: the first battle's verse, a step lower and at a funeral's
// pace. The sun has set, and the tune that opened the adventure is carried
// under a choir and an organ by drums that do not hurry.
const battle8 = () => {
  const verse = shifted(FIRST_VERSE, -2);
  return arrange({
    bpm: 108,
    introSections: 1,
    voices: {
      ...kit(0.95),
      taiko: drum('taiko', 0.33, { hall: 0.35 }), boom: drum('boom', 0.35, { hall: 0.35 }), toll: bell(0.36, { hall: 0.7 }), cello: solo(0.5, { cutoff: 3200 }), voice: choir(0.57), men: men(0.38), organ: organ(0.24), high: strings(0.43),
      low: spiccato(0.58, { pan: -0.25 }), horn: horn(0.49), pad: strings(0.16), bass: growl(0.67), guitar: guitar(0.22),
    },
    sections: [
      { chords: 'Cm Ab Fm G', play: { toll: bass('r---', 72), men: harmony(3, 48, 56), low: bass('r.r.r.r.', 48), boom: 'X.......', taiko: '.|.|......x.|x.x.x.xx', swell: breathe(108) } },
      {
        chords: 'Cm Bb Ab Bb Cm Eb Fm G',
        play: {
          cello: shifted(verse, -12), low: arp('0010201000102010', 60), men: harmony(3, 48, 56), bass: bass('R-----r-----r---', 29), toll: bass('r---|....', 72),
          taiko: 'X.....x.x.......', snare: '........X.....oo', kick: 'X.........x.....', boom: EVERY_4, crash: EVERY_8,
        },
      },
      {
        chords: 'Fm Db Ab Eb Fm Db G G',
        play: {
          voice: 'C6h Ab5q. G5e | F5h Db5h | Eb5q. Ab5e C6h | Bb5h. G5q | Ab5q. G5e F5q C5q | Db5q. F5e Ab5q Db6q | B5h D6h | G5h. rq',
          horn: 'Ab4h C5h | Ab4h F4h | C4h Eb4h | G4h Bb3h | C4h F4h | F4h Ab4h | G4h B4h | D4h. rq',
          organ: harmony(4, 48, 58), bass: bass('r---------------', 29), taiko: 'X.......x.x.....', boom: 'X.......', swell: breathe(108),
        },
      },
      {
        chords: 'Cm Bb Ab Bb Cm Eb Fm G',
        play: {
          high: verse, voice: harmony(3, 60, 70), cello: shifted(verse, -12), organ: harmony(4, 48, 58), low: arp('0010201000102010', 60), bass: bass('R-----r-----r---', 29), guitar: bass('r-------', 36), men: harmony(3, 48, 56),
          taiko: 'X..x..x.x.x...xx', snare: '........X.....oo', kick: 'X.....x...x.....', hat: 'x.o.x.o.x.o.x.o.', boom: EVERY_4, crash: EVERY_4,
        },
      },
    ],
  });
};

// World 9, D minor against E flat, in seven: everything here is broken, the
// bar included. Guitars, metal struck on metal, and a choir that holds still
// while it burns.
const battle9 = () => arrange({
  bpm: 176,
  meter: 3.5,
  introSections: 1,
  voices: {
    ...kit(),
    chug: chug(0.43), guitar: guitar(0.3), bass: growl(0.7), scrape: spiccato(0.51, { pan: 0.3 }), brass: brass(0.54), lead: synth(0.35, { drive: 2 }), choir: choir(0.51), men: men(0.34), anvil: drum('anvil', 0.26, { hall: 0.3, pan: 0.35 }), boom: drum('boom', 0.28, { hall: 0.3 }),
  },
  sections: [
    { chords: 'Dm Eb Dm Eb', play: { chug: bass('R.r.R.r.R.rrR.', 38), bass: bass('R.r.R.r.R.rrR.', 26), anvil: 'x...x...x.....', kick: '.|.|X...X...X..x..|X.X.X.X.XXXXXX', crash: 'X|.|X|.', swell: breathe(176) } },
    {
      chords: 'Dm Eb Dm Eb A Bb A Bb',
      play: {
        lead: 'D5q F5q A5q. | G5q Eb5q Bb4q. | D5q F5q A5e Bb5q | G5h. re | C#6q A5q E5q. | D6q Bb5q F5q. | E6q C#6q A5q. | Bb5h. re',
        brass: 'D4q F4q A4q. | G4q Eb4q Bb3q. | D4q F4q A4e Bb4q | G4h. re | C#5q A4q E4q. | D5q Bb4q F4q. | E5q C#5q A4q. | Bb4h. re',
        chug: bass('R.r.R.r.R.rrR.', 38), bass: bass('R.r.R.r.R.rrR.', 26), scrape: harmony(2, 57, 66, 'x.x.x.x.x.x.x.'), kick: 'X..xX...X..xx.', snare: '..X...X.....X.', hat: 'x.x.x.x.x.x.x.', anvil: '.|........x.....|.|x.......x.....', crash: EVERY_8,
      },
    },
    {
      chords: 'Gm Ab Dm Eb Gm Ab A A',
      play: {
        choir: 'Bb5q D6q G5q. | C6q Ab5q Eb5q. | F5q A5q D6q. | Eb6q. Bb5h | Bb5q D6q G5q. | Eb6q C6q Ab5q. | C#6q. E6h | A5h. re',
        scrape: arp('01232123012321', 62), guitar: bass('r-------------', 38), bass: bass('r...r...r...r.', 26), men: harmony(3, 48, 57), kick: 'X.......X.....', snare: '....X.......X.', anvil: 'x...x...x.....',
        crash: EVERY_4, tom: '.|.|.|.|.|.|.|3.3.2.2.1.1000', swell: breathe(176),
      },
    },
    {
      chords: 'Dm Eb Dm Eb Bb A Dm Dm',
      play: {
        choir: 'A5h+q. | G5h+q. | F5h+q. | Bb5h+q. | D6q Bb5q F5q. | E5q. C#5h | D5q F5q A5q. | D6h. re',
        brass: harmony(3, 53, 63, 'X...X...X..x..'), lead: 'D6q A5q F5q. | Bb5q G5q Eb5q. | A5q F5q D5q. | G5q Bb5q Eb6q. | rh+q. | C#6q. E6h | rh+q. | D6h. re',
        chug: bass('R.rrR.rrR.rrrr', 38), guitar: bass('r-------------', 38), bass: bass('R.r.R.r.R.rrR.', 26), men: harmony(3, 48, 57), boom: EVERY_4,
        kick: 'X.xxX.xxX.xxxx', snare: '....X.......X.', open: 'x...x...x...x.', anvil: '.|........x.....|.|x.......x.....', crash: 'X|.',
      },
    },
  ],
});

// World 10, F# minor against C: the end. An organ and a choir between two
// chords a tritone apart, with nothing in common but the dread. Then the
// strings begin. The choir has the first theme, the player's side answers in
// the brass, the Mirror takes the verse of the first battle and plays it back
// half a bar behind itself, and at the height of it the CHORUS of that battle
// returns with everybody on it. It does not resolve; the organ takes it back
// to the beginning.
const battle10 = () => {
  const up = (part: string) => shifted(part, 4); // D minor to F# minor
  const mirrored = later(transpose(melody(FIRST_VERSE), 4 - 12), 2);
  return arrange({
    bpm: 150,
    introSections: 2,
    voices: {
      ...kit(1.05),
      taiko: drum('taiko', 0.33, { hall: 0.3 }), boom: drum('boom', 0.39, { hall: 0.3 }), toll: bell(0.36, { hall: 0.7 }), organ: organ(0.38), pedal: organ(0.34, { attack: 0.1 }), choir: choir(0.63, { attack: 0.06 }), men: men(0.43, { attack: 0.08 }),
      run: spiccato(0.58, { pan: 0.25 }), high: strings(0.47), brass: brass(0.57), horn: horn(0.41, { pan: -0.2 }), lead: synth(0.3), self: piano(0.4), copy: brass(0.43, { drive: 3, pan: 0.35 }), chug: chug(0.36), guitar: guitar(0.29), bass: growl(0.67),
      timpani: { inst: 'timpani', gain: 0.34, hall: 0.3, release: 1 },
    },
    sections: [
      { chords: 'F#m C F#m C', play: { organ: harmony(4, 54, 64), pedal: bass('r---', 30), toll: bass('r---', 72), boom: 'X.......', swell: breathe(150) } },
      {
        chords: 'F#m C D C#',
        play: {
          organ: harmony(4, 54, 64), pedal: bass('r---', 30), choir: 'C#5h. A5q | G5h E5h | F#5q. E5e D5h | F5h G#5h', run: arp('0010201000102010', 66), timpani: bass('r.......|r.......|r...r...|r.r.rrrr', 42),
          boom: 'X.......', taiko: '.|.|X...X...X...X...|X.X.X.X.XXXXXXXX', swell: breathe(150),
        },
      },
      {
        chords: 'F#m F#m G F#m F#m C Bm C#',
        play: {
          choir: 'F#5q. F#5e G#5q A5q | C#6h A5h | B5q. A5e G5q D5q | F#5h. rq | A5q. A5e B5q C#6q | E6h C6q G5q | D6q. C#6e B5q F#5q | G#5h F5h',
          men: harmony(3, 48, 57, 'X.....x.X.......'), run: arp('0010201000102010', 66), pedal: bass('r---', 30), bass: bass('r.r.r.r.r.r.r.r.'), chug: bass('r..r..r.r..r..r.', 38),
          kick: 'X.....x.x.x.....', snare: '....X.......X...', hat: 'x.o.x.o.x.o.x.o.', taiko: 'X.......x.......', timpani: bass('r.......|r.....r.', 42), crash: EVERY_8, boom: EVERY_4,
        },
      },
      {
        chords: 'D E C#m F#m Bm E A C#',
        play: {
          brass: 'F#5q. A5e D6q C#6q | B5q. G#5e E5q B5q | C#6q. B5e G#5q E5q | A5h. F#5q | D6q. C#6e B5q F#5q | G#5q. B5e E6q D6q | C#6h. B5e A5e | G#5h F5h',
          high: harmony(3, 61, 71), horn: 'D4h F#4h | E4h G#4h | E4h C#4h | A4h F#4h | F#4h D4h | B4h G#4h | A4h E4h | F4h G#4h', run: arp('0123212301232123', 61), guitar: bass('r-------', 38), bass: bass('r..r..r.r..r..8.'),
          kick: 'X..x..x...x.x...', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.', crash: EVERY_4, tom: '.|.|.|.|.|.|.|3.3.2.2.1.1.0000', swell: breathe(150),
        },
      },
      {
        chords: 'F#m E/F# D/F# E/F# F#m A/F# Bm/F# C#/F#',
        play: {
          self: up(FIRST_VERSE), copy: given(mirrored), men: harmony(3, 48, 57), pedal: bass('r---', 30), run: arp('0.0.1.0.0.0.2.0.', 66),
          taiko: 'X..x..x.x..x..x.|X..x..x.x.x.x.xx', kick: 'X.......X.......', boom: EVERY_4, toll: bass('r---', 72), swell: breathe(150), timpani: bass('.|.|.|.|.|.|.|r.r.r.r.rrrrrrrr', 42),
        },
      },
      {
        chords: 'D E F#m A D E F#m,E F#m,C#',
        play: {
          high: up(CHORUS), lead: up(CHORUS), brass: shifted(CHORUS, -8), choir: harmony(3, 61, 71), men: harmony(3, 48, 57), organ: harmony(4, 54, 64), pedal: bass('r---', 30), run: arp('0123212301232123', 61),
          chug: bass('r.rrr.rrr.rrr.rr', 38), guitar: bass('r-------', 38), bass: bass('r.r.r.r.r.r.r.8.'), timpani: bass('r.......|r.....r.', 42),
          kick: 'X.xxX.x.X.xxX.x.', snare: '....X.......X..o', open: '..x...x...x...x.', hat: 'x...x...x...x...', taiko: 'X.......x.......', crash: EVERY_4, boom: EVERY_4,
        },
      },
      {
        chords: 'F#m C F#m C D C C#sus4 C#',
        play: {
          choir: 'F#5q. F#5e G#5q A5q | G5h E5h | C#6q. B5e A5q F#5q | E6h C6h | D6h A5h | C6h G5h | F#5h G#5h | F5h. rq', organ: harmony(4, 54, 64), pedal: bass('r---', 30), men: harmony(3, 48, 57, 'X.....x.X.......'),
          brass: harmony(3, 54, 64, 'X.....x.........'), run: arp('0010201000102010', 66), guitar: bass('r-------', 38), bass: bass('r.......r.......'),
          kick: 'X.....x.X.......', snare: '........X.......', taiko: 'X..x..x.x..x..x.', crash: EVERY_4, boom: 'X.......', tom: '.|.|.|.|.|.|.|3.3.2.2.1.1.0000', swell: breathe(150),
        },
      },
    ],
  });
};

// --------------------------------------------------------------------------

const WRITTEN: Record<string, () => ModernScore> = {
  'overworld:1': overworld1, 'overworld:2': overworld2, 'overworld:3': overworld3, 'overworld:4': overworld4, 'overworld:5': overworld5,
  'overworld:6': overworld6, 'overworld:7': overworld7, 'overworld:8': overworld8, 'overworld:9': overworld9, 'overworld:10': overworld10,
  'battle:1': battle1, 'battle:2': battle2, 'battle:3': battle3, 'battle:4': battle4, 'battle:5': battle5,
  'battle:6': battle6, 'battle:7': battle7, 'battle:8': battle8, 'battle:9': battle9, 'battle:10': battle10,
};

// Arranged the first time it is asked for, and kept. The notation is checked
// as it is read, so a score with a wrong bar says so on the console, in a
// message that begins with "music:", when it is first played.
const arranged = new Map<string, ModernScore>();

// More pieces, each with the keys of the ones that may come after it, whose
// samples are made while it plays (MusicEngine.prepare).
const after: Record<string, string[]> = {};
export function addModernScores(written: Record<string, () => ModernScore>, next: Record<string, string[]>) {
  Object.assign(WRITTEN, written);
  Object.assign(after, next);
}
export const scoresAfter = (key: string): string[] | undefined => after[key];

export function modernScore(key: string): ModernScore | undefined {
  const known = arranged.get(key);
  if (known) return known;
  const score = WRITTEN[key]?.();
  if (score) arranged.set(key, score);
  return score;
}
