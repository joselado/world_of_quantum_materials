import { arp, arrange, bass, given, harmony, melody, pedal, shifted, transpose, type ModernScore } from '../audio/arranger';
import type { InstrumentId } from '../audio/instruments';
import { CHORUS, EVERY_4, EVERY_8, FIRST_VERSE, THEME, THEME_CHORDS, addModernScores, breathe, drum, kit, players } from '../audio/modernScores';
import { addClassicScores, type PercTrack, type Score, type ToneTrack } from '../audio/music';

// The music of the last part, for the players and in the notation of
// audio/modernScores.ts. It is made of the tunes that the player has heard since
// the first morning. The last Lab has THEME as if from far away. The three stages
// of the last fight climb from a minor to C major: the verse of the first battle
// alone, then everybody around its CHORUS, and in the third THEME and CHORUS as
// one anthem. The ending is THEME again, slow, on a piano.
const { bassGuitar, bell, brass, cello, choir, chug, flute, glass, growl, guitar, harp, horn, men, organ, pad, piano, solo, spiccato, strings, synth } = players;
const boom = drum('boom', 0.36, { hall: 0.35 });

// The first battle is in d minor. Here it is in a, which is the other side of C.
const inA = (part: string, more = 0) => shifted(part, 7 + more);
const VERSE_CHORDS = 'Am G Am C Am F G E';
const CHORUS_CHORDS = 'F G Am C F G Am,G Am,E';

const lastLab = () => arrange({
  bpm: 63,
  voices: {
    bell: bell(0.24, { hall: 0.7 }), glass: glass(0.13), choir: choir(0.2, { attack: 0.8, release: 1.4 }), cello: cello(0.34), pad: pad(0.17), harp: harp(0.2, { pan: 0.3 }), piano: piano(0.26, { hall: 0.5, release: 0.9 }),
    low: strings(0.14, { attack: 1, release: 1.4 }),
  },
  sections: [
    { chords: 'Cadd9 Fmaj7/C Cadd9 Gsus4/C', play: { glass: pedal('x-|--|--|--', 84), pad: harmony(3, 52, 62), low: pedal('x-|--|--|--', 36), harp: arp('0.2.4.5.', 60) } },
    { chords: THEME_CHORDS, play: { bell: THEME, pad: harmony(3, 52, 62), low: pedal('x-|--|--|--|--|--|--|--', 36), glass: pedal('x-|--|--|--|--|--|--|--', 84) } },
    {
      chords: 'Am7 Em7 Fmaj7 C/E Dm7 Am7 Fmaj7 Gsus4,G',
      play: {
        cello: 'E4h A4q G4q | B4h. G4q | A4q. G4e E4h | G4h. rq | F4h A4q D5q | C5h. A4q | A4q G4q E4q C4q | D4h. rq',
        harp: arp('0.2.4.5.4.2.1.2.', 57), pad: harmony(3, 52, 62), choir: harmony(3, 60, 70),
      },
    },
    { chords: THEME_CHORDS, play: { piano: THEME, choir: harmony(3, 60, 70), low: harmony(3, 48, 58), harp: arp('0.2.4.5.', 60) } },
  ],
});

const last1 = () => arrange({
  bpm: 132,
  introSections: 1,
  voices: {
    ...kit(0.8),
    taiko: drum('taiko', 0.32, { hall: 0.35 }), boom, run: spiccato(0.5, { pan: 0.25 }), cello: solo(0.42), choir: choir(0.42), horn: horn(0.42, { pan: -0.2 }), high: strings(0.36), pad: strings(0.17), bass: growl(0.5), men: men(0.3), glass: glass(0.12),
  },
  sections: [
    { chords: 'Am G/A F/A E/A', play: { glass: pedal('x-|--|--|--', 88), men: harmony(3, 45, 55), run: arp('0.1.2.1.0.1.2.1.', 57), boom: 'X.......', swell: breathe(132) } },
    { chords: VERSE_CHORDS, play: { cello: inA(FIRST_VERSE, -12), run: arp('0010201000102010', 57), pad: harmony(3, 52, 62), bass: bass('r---------------'), taiko: 'X.......x.x.....', boom: EVERY_4 } },
    {
      chords: VERSE_CHORDS,
      play: {
        high: inA(FIRST_VERSE), horn: 'A3h E4h | D4h B3h | C4h A3h | G4h E4h | A3h C4h | F4h C4h | D4h G4h | E4h G#4h', run: arp('0010201000102010', 57), men: harmony(3, 45, 55), bass: bass('r.r.r.r.r.r.r.r.'),
        kick: 'X.......x.x.....', snare: '........X.......', taiko: 'X..x..x.x.x.....', crash: EVERY_8, boom: EVERY_4, swell: breathe(132),
      },
    },
    {
      chords: 'F G Em Am Dm F E E',
      play: {
        choir: 'A5h G5q F5q | B5h. G5q | G5q. F#5e E5h | C6h B5q A5q | A5q. G5e F5h | A5h C6h | B5h G#5h | E5h. rq', run: arp('0123212301232123', 57), pad: harmony(4, 48, 60), bass: bass('r-------r-------'),
        taiko: 'X.......x.x.....', boom: EVERY_4, tom: '.|.|.|.|.|.|.|3.3.2.2.1.1.0000', swell: breathe(132),
      },
    },
  ],
});

const last2 = () => arrange({
  bpm: 140,
  introSections: 1,
  voices: {
    ...kit(0.95),
    taiko: drum('taiko', 0.35, { hall: 0.3 }), boom, run: spiccato(0.54, { pan: 0.25 }), brass: brass(0.5), high: strings(0.42), choir: choir(0.5), men: men(0.36), organ: organ(0.22), horn: horn(0.4, { pan: -0.2 }), chug: chug(0.3), guitar: guitar(0.24), bass: growl(0.6),
    timpani: { inst: 'timpani', gain: 0.36, hall: 0.3, release: 1 },
  },
  sections: [
    { chords: 'Am F G E', play: { men: harmony(3, 45, 55), brass: harmony(3, 52, 62, 'X.....x.X.......'), run: arp('0010201000102010', 57), timpani: bass('r.......|r.......|r...r...|r.r.rrrr', 40), taiko: 'X...X...X...X...', boom: 'X.......', swell: breathe(140) } },
    {
      chords: VERSE_CHORDS,
      play: {
        brass: inA(FIRST_VERSE, -12), high: harmony(3, 60, 70), run: arp('0010201000102010', 57), chug: bass('r.rrr.rrr.rrr.rr', 38), bass: bass('r.r.r.r.r.r.r.r.'), men: harmony(3, 45, 55),
        kick: 'X..x..x.X.x.....', snare: '....X.......X...', hat: 'x.o.x.o.x.o.x.o.', taiko: 'X..x..x.x..x..x.', crash: EVERY_8, boom: EVERY_4,
      },
    },
    {
      chords: CHORUS_CHORDS,
      play: {
        high: inA(CHORUS), choir: inA(CHORUS, -12), horn: 'A4h C5h | B4h G4h | A4h E4h | G4h E4h | A4h F4h | B4h D5h | C5h B4h | A4h G#4h', run: arp('0123212301232123', 57), organ: harmony(4, 52, 62), guitar: bass('r-------', 38), bass: bass('r..r..r.r..r..8.'),
        kick: 'X..x..x...x.x...', snare: '....X.......X..o', open: '..x...x...x...x.', taiko: 'X.......x.......', timpani: bass('r.......|r.....r.', 40), crash: EVERY_4, boom: EVERY_4, swell: breathe(140),
      },
    },
    {
      chords: 'F G Em Am Dm F E E',
      play: {
        choir: 'A5h G5q F5q | B5h. G5q | G5q. F#5e E5h | C6h B5q A5q | A5q. G5e F5h | A5h C6h | B5h G#5h | E5h. rq', brass: harmony(3, 52, 62, 'X.....x.X.......'), men: harmony(3, 45, 55), run: arp('0123012301230123', 57), bass: bass('r.......r.......'),
        kick: 'X.....x.X.......', taiko: 'X..x..x.x..x..x.', boom: 'X.......', tom: '.|.|.|.|.|.|.|3.3.2.2.1.1.0000', crash: EVERY_4, swell: breathe(140),
      },
    },
  ],
});

// Everybody plays. It has THEME twice, the second time with a tune around it, and
// the CHORUS between them.
const last3 = () => {
  const high = given(transpose(melody(THEME), 12));
  return arrange({
    bpm: 132,
    introSections: 1,
    voices: {
      ...kit(1),
      taiko: drum('taiko', 0.34, { hall: 0.3 }), boom, run: spiccato(0.52, { pan: 0.25 }), harp: harp(0.24, { pan: 0.35 }), brass: brass(0.54), high: strings(0.46), choir: choir(0.6), men: men(0.4), organ: organ(0.32), horn: horn(0.44, { pan: -0.2 }), lead: synth(0.22), bell: bell(0.26),
      flute: flute(0.3), chug: chug(0.28), guitar: guitar(0.26), bass: growl(0.6), pad: strings(0.2), timpani: { inst: 'timpani', gain: 0.38, hall: 0.3, release: 1 },
    },
    sections: [
      { chords: 'C F/C Am G', play: { choir: 'E5h G5h | A5h C6h | C6q. B5e A5q E5q | D5h G5h', organ: harmony(4, 52, 62), harp: arp('0123456543210123', 55), timpani: bass('r.......|r.......|r...r...|r.r.rrrr', 40), boom: 'X.......', swell: breathe(132) } },
      {
        chords: THEME_CHORDS,
        play: {
          brass: shifted(THEME, -12), choir: THEME, organ: harmony(4, 52, 62), run: arp('0246424602464246', 60), men: harmony(3, 48, 57), bass: bass('r--r5---|r--r5-8-'), guitar: bass('r-------', 38),
          kick: 'X.....x.X.x.....', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.', taiko: 'X.......x.......', timpani: bass('r.......|r.....r.', 40), crash: EVERY_4, boom: EVERY_4, bell: bass('r---|....', 72),
        },
      },
      {
        chords: 'F G Am C F G Am,G C',
        play: {
          high: inA(CHORUS), lead: inA(CHORUS), choir: harmony(3, 62, 72), horn: 'A4h C5h | B4h G4h | A4h E4h | G4h E4h | A4h F4h | B4h D5h | C5h B4h | C5h G4h', organ: harmony(4, 52, 62), run: arp('0123212301232123', 57), chug: bass('r.rrr.rrr.rrr.rr', 38), guitar: bass('r-------', 38), bass: bass('r.r.r.r.r.r.r.8.'), men: harmony(3, 48, 57),
          kick: 'X..xX.x.X..xX.x.', snare: '....X.......X..o', open: '..x...x...x...x.', taiko: 'X.......x.......', timpani: bass('r.......|r.....r.', 40), crash: EVERY_4, boom: EVERY_4, swell: breathe(132),
        },
      },
      {
        chords: THEME_CHORDS,
        play: {
          high, flute: high, choir: THEME, brass: 'C5h E5h | B4h G4h | A4h C5h | A4h F4h | G4h C5h | F4h A4h | D5h A4h | G4h B4h', horn: 'G4h E4h | D4h G4h | E4h C4h | A3h C4h | G4h E4h | F4h C4h | A3h D4h | C4h B3h', organ: harmony(4, 52, 62), harp: arp('0123456543210123', 55), run: arp('0246424602464246', 60),
          men: harmony(3, 48, 57), bass: bass('r--r5---|r--r5-8-'), guitar: bass('r-------', 38), bell: bass('r---', 72),
          kick: 'X..x..x.X.x...x.', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.', taiko: 'X..x..x.x..x..x.', timpani: bass('r.......|r.....r.', 40), crash: EVERY_4, boom: EVERY_4, tom: '.|.|.|.|.|.|.|3.3.2.2.1.1.0000',
        },
      },
      { chords: 'F G Em Am Dm F G G', play: { choir: 'A5h G5q F5q | B5h. G5q | G5q. A5e B5h | C6h B5q A5q | A5q. G5e F5h | A5h C6h | D6h B5h | G5h. rq', pad: harmony(4, 48, 60), harp: arp('0123456543210123', 55), horn: 'F4h A4h | G4h D4h | E4h G4h | E4h C4h | F4h D4h | C4h F4h | G4h D4h | G4h. rq', bass: bass('r-------'), taiko: 'X.......x.x.....', boom: EVERY_4, crash: EVERY_8, swell: breathe(132) } },
    ],
  });
};

const ending = () => arrange({
  bpm: 60,
  introSections: 1,
  voices: {
    piano: piano(0.36, { hall: 0.5, release: 0.9 }), hand: piano(0.22, { hall: 0.5, release: 0.9, pan: -0.15 }), flute: flute(0.32), violin: solo(0.26), high: strings(0.2, { attack: 0.4, release: 0.9 }), choir: choir(0.18, { attack: 0.7, release: 1.3 }), pad: pad(0.16), harp: harp(0.2, { pan: 0.3 }), bass: bassGuitar(0.2, { attack: 0.05 }),
  },
  sections: [
    { chords: 'Cadd9 Fmaj7 Cadd9 Gsus4', play: { pad: harmony(3, 52, 62), hand: arp('0.2.4.2.', 48) } },
    { chords: THEME_CHORDS, play: { piano: THEME, hand: arp('0.2.4.2.', 48), pad: harmony(3, 52, 62) } },
    { chords: THEME_CHORDS, play: { flute: THEME, piano: arp('02425424', 60), hand: arp('0.2.4.2.', 48), pad: harmony(3, 52, 62), high: harmony(3, 60, 70), bass: bass('r-------') } },
    {
      chords: 'F G Em7 Am Dm7 G C Gsus4,G',
      play: {
        violin: 'A5q. C6e B5e A5e G5q | B5q. D6e C6e B5e G5q | G5h E5e G5e B5q | C6h B5e A5e E5q | F5e A5e D6q. C6e A5q | B5h G5e A5e B5q | C6h. G5q | E5h D5h',
        harp: arp('0123456543210123', 55), choir: harmony(3, 60, 70), pad: harmony(3, 52, 62), bass: bass('r-------'),
      },
    },
    { chords: 'Fmaj7 G/F Em7 Am Dm7 Gsus4 Cadd9 Cadd9', play: { piano: 'A5h. E5q | D5h G5h | B4q. D5e G5h | E5h. rq | F5q. E5e D5q A4q | G4h C5h | E5h+h | rw', hand: arp('0.2.4.2.', 48), choir: harmony(3, 60, 70), pad: harmony(3, 52, 62) } },
  ],
});

// --- The Classic style ---------------------------------------------------------

// The same pieces for the oscillators of audio/music.ts. A voice that is missing
// here is left out, since each of them costs the audio thread as much as a sample.
const WAVES: Partial<Record<InstrumentId, Pick<ToneTrack, 'wave' | 'gain'> & Partial<ToneTrack>>> = {
  flute: { wave: 'sine', gain: 0.3, wet: 0.3 },
  solo: { wave: 'triangle', gain: 0.3, wet: 0.3 },
  cello: { wave: 'triangle', gain: 0.34, attack: 0.1, release: 0.3 },
  brass: { wave: 'sawtooth', gain: 0.22, unison: true },
  strings: { wave: 'sawtooth', gain: 0.13, wet: 0.2 },
  harp: { wave: 'triangle', gain: 0.26, wet: 0.35 },
  choirLow: { wave: 'triangle', gain: 0.34, attack: 0.2, release: 0.4 },
  horn: { wave: 'triangle', gain: 0.24, attack: 0.08 },
  choir: { wave: 'triangle', gain: 0.28, attack: 0.12, release: 0.3, wet: 0.3 },
  pad: { wave: 'sine', gain: 0.2, attack: 0.6, release: 1.2 },
  piano: { wave: 'triangle', gain: 0.32, wet: 0.35 },
  bell: { wave: 'sine', gain: 0.4, release: 0.8, wet: 0.4 },
  bass: { wave: 'triangle', gain: 0.4 },
  growl: { wave: 'sawtooth', gain: 0.26 },
};
const DRUMS: Partial<Record<InstrumentId, [PercTrack['kind'], number]>> = { kick: ['kick', 1.5], snare: ['snare', 0.9], hat: ['hat', 0.2], crash: ['crash', 0.8] };

function classic(score: ModernScore): Score {
  const tracks = score.tracks.flatMap((track): Score['tracks'] => {
    const beaten = DRUMS[track.inst];
    if (beaten) return [{ kind: beaten[0], gain: track.gain * beaten[1], notes: track.notes.map(({ midi, beats }) => ({ hit: midi !== null, beats })) }];
    const played = WAVES[track.inst];
    if (!played) return [];
    // One tone at a time, so a chord is as many tracks as it has notes.
    const deep = Math.max(...track.notes.map(({ midi }) => (Array.isArray(midi) ? midi.length : 1)));
    return Array.from({ length: deep }, (_, i) => ({
      kind: 'tone' as const,
      ...played,
      gain: (track.gain * played.gain) / Math.sqrt(deep),
      notes: track.notes.map(({ midi, beats }) => ({ midi: Array.isArray(midi) ? (midi[i] ?? null) : i ? null : midi, beats })),
    }));
  });
  return { bpm: score.bpm, loopBeats: score.loopBeats, tracks };
}

export const LAB_SCORE = 'overworld:last';
export const ENDING_SCORE = 'overworld:ending';

// Added when the last Lab is first opened, each with the ones that may come after
// it.
export function addLastScores() {
  const written = { [LAB_SCORE]: lastLab, 'battle:last1': last1, 'battle:last2': last2, 'battle:last3': last3, [ENDING_SCORE]: ending };
  addModernScores(written, {
    // The wilds of the Lab are those of World 10, with its battle.
    [LAB_SCORE]: ['battle:last1', 'battle:10'],
    'battle:last1': ['battle:last2', LAB_SCORE],
    'battle:last2': ['battle:last3', LAB_SCORE],
    'battle:last3': [ENDING_SCORE, LAB_SCORE],
    [ENDING_SCORE]: [LAB_SCORE],
  });
  addClassicScores(Object.fromEntries(Object.entries(written).map(([key, score]) => [key, classic(score())])));
}
