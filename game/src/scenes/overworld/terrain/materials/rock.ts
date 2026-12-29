import type { AccentDraw } from '../types';

// 'rock': bare ground with nothing laid over its fill, so the "you cannot walk
// here" read comes entirely from the color break and the step at the boundary,
// which every material gets alike. No world carries it, only the floor of the last Lab
// (src/ultraquantum/labCountry.ts), whose instruments are pictures.
export const drawRockAccent: AccentDraw | null = null;
