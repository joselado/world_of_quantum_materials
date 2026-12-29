import { playHiggs, type Cast, type Stage } from './attacks';
import { playCataclysm } from './cataclysm';
import { FIBONACCI_WEAVE } from './fibonacci';
import { FORM_ANIMATIONS } from './forms';
import { playMaelstrom } from './maelstrom';
import { playFibonacci } from './weave';

// The attacks that have their own ultraquantum animation. An attack that is not
// here keeps the normal one, with a flare of its own where it lands.
export const ANIMATIONS: Record<string, (stage: Stage, cast: Cast) => void> = {
  ...FORM_ANIMATIONS,
  higgsOscillation: playHiggs,
  decoheredHiggs: playHiggs,
  ultimateCataclysm: playCataclysm,
  maelstrom: playMaelstrom,
  [FIBONACCI_WEAVE]: playFibonacci,
};
