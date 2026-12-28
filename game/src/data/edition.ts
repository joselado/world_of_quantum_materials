import type * as Edition from '../ultraquantum';

// The switch of the Ultraquantum edition (dev_notes/ULTRAQUANTUM_BUILD_TASK.md),
// which is built inside this game and hidden until it is published. Ctrl+Alt+U
// on the title screen turns it on and off, and so does the word `ultraquantum`
// in the address (`?ultraquantum`), for a phone or a tablet. It holds until the
// page is closed or loaded again.
//
// What belongs to the edition lives in src/ultraquantum/ and is fetched the
// first time the switch is turned, so the present game starts without it. The
// rest of the code asks `edition()`, which is null while the switch is off, and
// imports nothing of that folder but types (content-lint, check 21).

const WORD = 'ultraquantum';

let code: typeof Edition | null = null;
let on = false;
// A trial fight is running, which has a slot of its own.
let trial = false;

export function edition(): typeof Edition | null {
  return on ? code : null;
}

export async function switchEdition(to: boolean): Promise<void> {
  if (to) code ??= await import('../ultraquantum');
  on = to;
}

// Awaited before the game is made (main.ts), like the language. An edition that
// cannot be fetched leaves the present game.
export async function editionFromAddress(): Promise<void> {
  if (!new URLSearchParams(window.location.search).has(WORD)) return;
  await switchEdition(true).catch(() => {});
}

export function setTrial(running: boolean) {
  trial = running;
}

// What the name of a save slot ends with (data/save.ts), so that nothing done
// with the switch on reaches the save of a player.
export function saveSuffix(): string {
  return on ? (trial ? `-${WORD}-trial` : `-${WORD}`) : '';
}

// What a save keeps of the edition: what the meter holds, the attribute that
// sets its size, and the attacks that have their ultraquantum form.
export interface UltraquantumProgress {
  meter: number;
  coherence: number;
  upgraded: string[];
}

export function progressFrom(stored: unknown): UltraquantumProgress | null {
  const p = stored as UltraquantumProgress | null;
  if (!p || !Number.isFinite(p.meter) || !Number.isFinite(p.coherence) || !Array.isArray(p.upgraded)) return null;
  return { meter: Math.max(0, p.meter), coherence: p.coherence, upgraded: p.upgraded.filter((id) => typeof id === 'string') };
}
