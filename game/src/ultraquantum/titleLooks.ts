import { blend } from '../art/colors';
import type { PlateInk } from '../art/qumatuomiMap';
import { DISPLAY_FONT_FAMILY } from '../ui/gameFont';
import wideUrl from './fonts/title-wide.woff2';
import warmUrl from './fonts/title-warm.woff2';

// Four candidates for the colours of the title picture, for the owner to choose from.
// `?ultraquantum&title=1` to `4` shows one, and without `title` the picture is the present
// one. The choice stays in titlePicture.ts and this file and its query go.

export type Ink = [at: number, color: string];

// One curtain of the aurora. Its foot runs through `foot`, points in parts of the canvas,
// and the colours of a ray go from there up.
export interface Curtain {
  foot: [x: number, y: number][];
  // How tall it is, in heights of the canvas.
  tall: number;
  light: number;
  seed: number;
  // How bright the white line along its foot is, for one that has it.
  core?: number;
  // Folds of half the depth.
  calm?: boolean;
  // The colours along a ray from its foot to its top, at a place across the canvas.
  ray: (x: number) => [at: number, color: number, light: number][];
}

export interface Border {
  // How wide the stroke is on which it is drawn, half of it outside the letters.
  width: number;
  // One colour, or several along the line.
  ink: string | Ink[];
  alpha?: number;
  blur?: number;
}

export interface TitleLook {
  ramp: [number, number][];
  curtains: Curtain[];
  // The light that an aurora spreads over the sky around it.
  bloom: number;
  // The light behind the country, and its strength.
  heart: [color: string, strength: number];
  slab: PlateInk;
  // What lies over the upper half, and the light along the line between the halves,
  // from the widest to the line itself.
  dusk: string;
  seam: string[];
  shade: [color: number, alpha: number];
  // The colours of the name; white and blue, as in the original game, if they are not given.
  name?: { ink: Ink[]; edge: string };
  // The dark edge of the small words on the map.
  wordsEdge?: string;
  // Where the rows of crystals begin on the canvas, at the height of today if it is not given.
  crystalsTop?: number;
  line: {
    font: 'display' | 'wide' | 'warm';
    px: number;
    spacing: number;
    capitals: boolean;
    ink: Ink[];
    // The colours run along the line and not down the letters.
    along: boolean;
    edge: string;
    glow: string;
    // How much higher it stands than the line of today.
    up: number;
    // The borders around the letters and the ground behind them, the widest first. They
    // take the place of `edge` and `glow`.
    borders?: Border[];
  };
}

const seamOf = (r: number, g: number, b: number, core = '#ffffff'): string[] => [`rgba(${r},${g},${b},0.12)`, `rgba(${r},${g},${b},0.2)`, `rgba(${r},${g},${b},0.38)`, core];

// Green where the oxygen is dense, and over it violet and a little red.
const northern = (): ReturnType<Curtain['ray']> => [
  [0, 0x10d080, 0], [0.04, 0x4cffa0, 0.9], [0.1, 0x28f58c, 1], [0.24, 0x12d890, 0.74], [0.42, 0x12a8c8, 0.44], [0.62, 0x6a50f0, 0.36], [0.82, 0xb040e0, 0.2], [1, 0xc03080, 0],
];

// The flames of the five large crystals (whirl.ts), one after the other over the sky, each
// with the white core that the ribbons of the state have.
const FLAMES: [number, number][] = [
  [0, 0xff6a1a], [0.17, 0xff8420], [0.25, 0xa038a8], [0.34, 0x12c8f0], [0.42, 0x4a68ff], [0.5, 0x8c4cff], [0.58, 0x28b4b0], [0.66, 0x86f02c], [0.75, 0x8a50c0], [0.83, 0xff44bc], [1, 0xff44bc],
];
function flameAt(x: number, flames = FLAMES): number {
  const i = Math.max(1, flames.findIndex(([at]) => at >= Math.min(1, Math.max(0, x))));
  const [[a, from], [b, to]] = [flames[i - 1], flames[i]];
  const t = (Math.min(1, Math.max(0, x)) - a) / (b - a);
  return blend(from, to, t * t * (3 - 2 * t));
}
const flame = (x: number): ReturnType<Curtain['ray']> => {
  const color = flameAt(x);
  // Each flame is a light of its own, with a darker sky between it and the next one.
  const near = 0.55 + 0.45 * Math.cos((Math.PI * (Math.min(0.9, Math.max(0.1, x)) - 0.17)) / 0.166) ** 2;
  return ([[0, color, 0], [0.03, blend(color, 0xffffff, 0.5), 0.9], [0.08, blend(color, 0xffffff, 0.2), 0.95], [0.18, color, 0.85], [0.45, color, 0.48], [0.75, blend(color, 0x6a3cff, 0.5), 0.2], [1, 0x6a3cff, 0]] as [number, number, number][]).map(([at, c, a]) => [at, c, a * near]);
};

// The same colours along one curtain. Between two of them the light goes over other pure
// colours and never over a grey, and high up every one goes over into violet, so that the
// orange does not darken into brown there.
const RUN: [number, number][] = [
  [0, 0xff6414], [0.17, 0xff7c14], [0.235, 0xff3c84], [0.285, 0xa85cff], [0.34, 0x12c8f0], [0.42, 0x4a78ff], [0.5, 0x9a56ff],
  [0.56, 0x4a8cff], [0.605, 0x1cdcb4], [0.66, 0x6cf52a], [0.71, 0x1cdcb4], [0.75, 0x5a7cff], [0.79, 0xb852ff], [0.83, 0xff48be], [1, 0xff3ca8],
];
const run = (x: number): ReturnType<Curtain['ray']> => {
  const color = flameAt(x, RUN);
  // Over the orange it is a magenta and over the lime a blue green, which do not turn grey
  // on the way.
  const violet = blend(blend(0xe0289c, 0x8a3cf0, Math.min(1, Math.max(0, (x - 0.16) / 0.12))), 0x00c8c8, Math.max(0, 1 - Math.abs(x - 0.66) / 0.1));
  return [
    [0, color, 0], [0.04, blend(color, 0xffffff, 0.3), 0.9], [0.1, blend(color, 0xffffff, 0.08), 1], [0.24, color, 0.76], [0.42, blend(color, violet, 0.35), 0.48],
    [0.62, blend(color, violet, 0.75), 0.36], [0.82, violet, 0.2], [1, violet, 0],
  ];
};

// The low curtain is weak, and a weak orange would be brown, so it begins in rose.
const runLow = (x: number) => run(Math.max(0.235, x));

// An aurora of ice and violet, for a sky that stays cold.
const icy = (): ReturnType<Curtain['ray']> => [
  [0, 0x2080ff, 0], [0.04, 0x7cdcff, 0.85], [0.1, 0x3cb4ff, 0.95], [0.3, 0x1c74f0, 0.62], [0.6, 0x3a48e0, 0.34], [1, 0x5030c0, 0],
];

// The colours that the aurora has today.
const violet = (foot: number) => (): ReturnType<Curtain['ray']> => [
  [0, foot, 0], [0.04, blend(foot, 0xffffff, 0.35), 0.95], [0.1, foot, 1], [0.35, blend(foot, 0x7a4cff, 0.5), 0.62], [0.7, 0x6a40f0, 0.28], [1, 0x6a40f0, 0],
];

type Foot = Curtain['foot'];
// One great curtain that comes over the sky from the left and goes down on the right beside
// the country, and two weaker ones behind it.
const SWEEP: Foot = [[-0.1, 0.62], [0.06, 0.53], [0.2, 0.39], [0.36, 0.35], [0.5, 0.385], [0.64, 0.33], [0.78, 0.35], [0.9, 0.5], [1.1, 0.68]];
const BEHIND: Foot = [[-0.1, 0.26], [0.1, 0.3], [0.3, 0.2], [0.5, 0.17], [0.7, 0.2], [0.9, 0.16], [1.1, 0.24]];
const LOW: Foot = [[-0.1, 0.84], [0.05, 0.77], [0.16, 0.64], [0.28, 0.5], [0.5, 0.44], [0.76, 0.5], [0.88, 0.68], [1.1, 0.84]];
// Two that wind around each other, as the ribbons of the state do.
const WOUND: Foot = [[-0.1, 0.3], [0, 0.42], [0.14, 0.47], [0.3, 0.33], [0.46, 0.2], [0.62, 0.27], [0.78, 0.4], [0.92, 0.46], [1.1, 0.26]];
const COUNTER: Foot = [[-0.1, 0.62], [0, 0.5], [0.14, 0.27], [0.3, 0.2], [0.46, 0.34], [0.62, 0.385], [0.78, 0.24], [0.92, 0.25], [1.1, 0.6]];
// One that rises from the lower left to the upper right, and one that answers it.
const RISING: Foot = [[-0.1, 0.76], [0.04, 0.68], [0.16, 0.5], [0.3, 0.385], [0.48, 0.35], [0.66, 0.27], [0.84, 0.2], [1.1, 0.12]];
const FALLING: Foot = [[-0.1, 0.14], [0.15, 0.2], [0.4, 0.17], [0.62, 0.3], [0.8, 0.4], [0.92, 0.56], [1.1, 0.72]];
// As wide and as low as the ones of today.
const BROAD: Foot = [[-0.1, 0.36], [0.1, 0.36], [0.25, 0.37], [0.42, 0.4], [0.58, 0.36], [0.75, 0.37], [0.9, 0.4], [1.1, 0.42]];
const WIDE_LOW: Foot = [[-0.1, 0.64], [0.1, 0.62], [0.3, 0.5], [0.5, 0.46], [0.7, 0.5], [0.9, 0.6], [1.1, 0.57]];

// One slow sweep through the colours of the aurora, light for letters on a dark edge and
// deep for what has to stand beside white.
const LIGHT: Ink[] = [[0, '#ffa04a'], [0.25, '#ff86bc'], [0.5, '#c39cff'], [0.75, '#5fdcff'], [1, '#b4fb62']];
const DEEP: Ink[] = [[0, '#f0660a'], [0.25, '#e62a86'], [0.5, '#7c3cf2'], [0.75, '#0a86e0'], [1, '#129a4a']];
// What keeps the line between the halves, the stars and the marks of the map from running
// through the letters.
const GROUND: Border = { width: 12, ink: '#0a0524', alpha: 0.8, blur: 22 };
// The three ways to set the line, each with a white that parts it from the map.
const LINES: Record<'a' | 'b' | 'c', Pick<TitleLook['line'], 'ink' | 'borders'>> = {
  // Letters in the colours, a dark edge, and a white rim around it.
  a: { ink: LIGHT, borders: [GROUND, { width: 10.5, ink: '#ffffff' }, { width: 7, ink: '#0c0628' }] },
  // White letters, and the colours in the border and as a glow.
  b: { ink: [[0, '#ffffff']], borders: [GROUND, { width: 8, ink: DEEP, alpha: 0.9, blur: 10 }, { width: 9.5, ink: '#0c0628' }, { width: 6.5, ink: DEEP }] },
  // Letters in the colours with the white rim on them, and the dark edge outside.
  c: { ink: DEEP, borders: [GROUND, { width: 9, ink: '#0c0628' }, { width: 4.5, ink: '#ffffff' }] },
};

function chosen(lines: boolean, crystalsTop?: number, set?: 'a' | 'b' | 'c'): TitleLook {
  return {
    crystalsTop,
    ramp: [[0, 0x06031a], [0.35, 0x0e0830], [0.62, 0x170d44], [0.85, 0x1e1152], [1, 0x28175e]],
    curtains: [
      { foot: BEHIND, tall: 0.26, light: 0.34, seed: 2.6, ray: run, ...(lines ? { core: 0.6 } : {}) },
      { foot: SWEEP, tall: 0.5, light: 1.1, seed: 4.4, ray: run, ...(lines ? { core: 1 } : {}) },
      { foot: LOW, tall: 0.3, light: 0.34, seed: 0.7, ray: runLow },
    ],
    bloom: 0.5,
    heart: ['214,190,255', 0.06],
    slab: { glow: '#cdb4ff', side: ['#6a58c8', '#2a1f78'], edge: 'rgba(240,232,255,0.95)' },
    dusk: 'rgba(16,8,66,0.16)',
    seam: seamOf(214, 190, 255),
    shade: [0x0c0628, 0.6],
    wordsEdge: '#0a0524',
    ...(set ? {} : { name: { ink: [[0, '#ffffff'], [0.3, '#ffffff'], [0.49, '#eee2ff'], [0.5, '#a98bf5'], [0.8, '#d9c6ff'], [1, '#f6f0ff']], edge: '#0a0524' } }),
    line: {
      font: 'display', px: 30, spacing: 0.5, capitals: false, along: true, edge: '#0c0628', glow: '#8a5cff', up: 8,
      ink: [[0, '#ffa850'], [0.12, '#ff8cb4'], [0.2, '#d8a0ff'], [0.3, '#62e6ff'], [0.5, '#cba6ff'], [0.62, '#6cf0e0'], [0.74, '#beff62'], [0.83, '#6cf0e0'], [0.9, '#c4a8ff'], [1, '#ff84d6']],
      ...(set ? { px: 32, spacing: 2, up: 4, ...LINES[set] } : {}),
    },
  };
}

export const TITLE_LOOKS: TitleLook[] = [
  // 1. A clear dark night with the aurora as it is on the sky of Finland.
  {
    ramp: [[0, 0x02040f], [0.35, 0x050b20], [0.62, 0x07142e], [0.85, 0x081a34], [1, 0x0a2138]],
    curtains: [
      { foot: BEHIND, tall: 0.26, light: 0.34, seed: 2.6, ray: northern },
      { foot: SWEEP, tall: 0.5, light: 1.1, seed: 4.4, ray: northern },
      { foot: LOW, tall: 0.3, light: 0.3, seed: 0.7, ray: northern },
    ],
    bloom: 0.5,
    heart: ['120,255,214', 0.06],
    slab: { glow: '#5affc4', side: ['#3f8fa0', '#0f3350'], edge: 'rgba(214,255,240,0.95)' },
    dusk: 'rgba(8,14,60,0.16)',
    seam: seamOf(150, 255, 214),
    shade: [0x030a1c, 0.6],
    name: { ink: [[0, '#ffffff'], [0.3, '#ffffff'], [0.49, '#c9ffe9'], [0.5, '#45d6a4'], [0.8, '#a4f8d8'], [1, '#eafff7']], edge: '#030918' },
    line: { font: 'display', px: 21, spacing: 7, capitals: true, ink: [[0, '#ffffff'], [1, '#b9ffe4']], along: false, edge: '#04122a', glow: '#2fe0a8', up: 8 },
  },
  // 2. The light of the ultraquantum state, in the colours of the crystals under it.
  {
    ramp: [[0, 0x06031a], [0.35, 0x0e0830], [0.62, 0x170d44], [0.85, 0x1e1152], [1, 0x28175e]],
    curtains: [
      { foot: COUNTER, tall: 0.34, light: 0.75, seed: 2.6, core: 0.7, calm: true, ray: flame },
      { foot: WOUND, tall: 0.46, light: 1.25, seed: 5.3, core: 1, calm: true, ray: flame },
    ],
    bloom: 0.45,
    heart: ['214,190,255', 0.08],
    slab: { glow: '#cdb4ff', side: ['#6a58c8', '#2a1f78'], edge: 'rgba(240,232,255,0.95)' },
    dusk: 'rgba(16,8,66,0.16)',
    seam: seamOf(214, 190, 255),
    shade: [0x0c0628, 0.6],
    name: { ink: [[0, '#ffffff'], [0.3, '#ffffff'], [0.49, '#eee2ff'], [0.5, '#a98bf5'], [0.8, '#d9c6ff'], [1, '#f6f0ff']], edge: '#0a0524' },
    line: {
      font: 'wide', px: 25, spacing: 0.5, capitals: false, along: true, edge: '#0c0628', glow: '#8a5cff', up: 12,
      ink: [[0, '#ffc08a'], [0.14, '#ffc4e0'], [0.3, '#7cf0ff'], [0.52, '#dcc4ff'], [0.64, '#a4f4f0'], [0.78, '#d0ff80'], [0.9, '#ffe0c0'], [1, '#ffa4e0']],
    },
  },
  // 3. One warm light in a cold night, in the name, in the line under it and between the
  // two halves of the country.
  {
    ramp: [[0, 0x020817], [0.35, 0x06142f], [0.62, 0x0a2147], [0.85, 0x0e2c58], [1, 0x143a68]],
    curtains: [
      { foot: FALLING, tall: 0.34, light: 0.5, seed: 1.9, ray: icy },
      { foot: RISING, tall: 0.5, light: 1, seed: 3.1, ray: icy },
    ],
    bloom: 0.5,
    heart: ['255,176,96', 0.11],
    slab: { glow: '#8cc8ff', side: ['#4a78c0', '#173468'], edge: 'rgba(226,242,255,0.95)' },
    dusk: 'rgba(8,22,76,0.18)',
    seam: seamOf(255, 190, 104, '#fff3d6'),
    shade: [0x040e24, 0.6],
    name: { ink: [[0, '#fffaf0'], [0.3, '#fff3dc'], [0.49, '#ffdc9c'], [0.5, '#f5a94a'], [0.8, '#ffd48a'], [1, '#fff0d0']], edge: '#0a1024' },
    line: { font: 'warm', px: 23, spacing: 1, capitals: false, ink: [[0, '#fff6e2'], [1, '#ffcf86']], along: false, edge: '#0a1228', glow: '#ff9a3c', up: 8 },
  },
  // 4. The violet and blue of today, with a darker sky and the aurora as its light.
  {
    ramp: [[0, 0x05071f], [0.35, 0x0b0f38], [0.62, 0x131650], [0.85, 0x1d1b5e], [1, 0x28236c]],
    curtains: [
      { foot: BROAD, tall: 0.44, light: 1, seed: 4.4, ray: violet(0x9a5cff) },
      { foot: WIDE_LOW, tall: 0.3, light: 0.6, seed: 2.6, ray: violet(0x3f8cff) },
      { foot: LOW, tall: 0.14, light: 0.4, seed: 0.7, ray: violet(0x30d0c8) },
    ],
    bloom: 0.5,
    heart: ['206,222,255', 0.09],
    slab: { glow: '#d8ccff', side: ['#7a6cd8', '#352a8c'], edge: 'rgba(236,238,255,0.95)' },
    dusk: 'rgba(22,16,92,0.2)',
    seam: seamOf(180, 200, 255),
    shade: [0x0a0a34, 0.6],
    name: { ink: [[0, '#ffffff'], [0.3, '#ffffff'], [0.49, '#bdf1ff'], [0.5, '#5fc6e8'], [0.8, '#a9ecff'], [1, '#e8fbff']], edge: '#0a0d26' },
    line: { font: 'display', px: 30, spacing: 0.5, capitals: false, ink: [[0, '#ffffff'], [0.45, '#f0dcff'], [1, '#c88cff']], along: false, edge: '#150a3c', glow: '#a050ff', up: 8 },
  },
  // 5. The choice of 2027-01-02, the aurora of 1 in the colours of 2, with the sky and the
  // name of 2 and the letters of 4 in the colours of 2. 6 has the white lines as well,
  // and 7 is 5 with the crystals at the height of today.
  chosen(false, 34),
  chosen(true, 34),
  chosen(false),
  // 8 to 10. The name white and blue, and the line set in three ways.
  chosen(false, 34, 'a'),
  chosen(false, 34, 'b'),
  chosen(false, 34, 'c'),
];

const asked = TITLE_LOOKS[Number(new URLSearchParams(window.location.search).get('title')) - 1];
export const titleLook = (): TitleLook | undefined => asked;

// Michroma and Cinzel at weight 700, both under the SIL Open Font License.
export const LINE_FONTS = {
  display: DISPLAY_FONT_FAMILY,
  wide: `"WQM Title Wide", ${DISPLAY_FONT_FAMILY}`,
  warm: `"WQM Title Warm", ${DISPLAY_FONT_FAMILY}`,
};
export async function loadTitleFaces(): Promise<void> {
  const font = asked?.line.font ?? 'display';
  if (font === 'display') return;
  const face = new FontFace(font === 'wide' ? 'WQM Title Wide' : 'WQM Title Warm', `url(${font === 'wide' ? wideUrl : warmUrl}) format('woff2')`);
  document.fonts.add(await face.load());
}
