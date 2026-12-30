// The names of the ten Ultraworlds. They go from broken to whole, as the light goes from
// night to snow (look.ts), and each one says its physics with something that is seen
// there, like the names of the original worlds (WORLDS.md, "The naming law").
export const ULTRAWORLD_NAMES: Partial<Record<number, string>> = {
  1: 'The Broken Fields',
  2: 'The Endless Desert',
  3: 'The Relentless Borders',
  4: 'The Silent Flats',
  5: 'The Flowing Glacier',
  6: 'The Ordered Coast',
  7: 'The Connected Canyon',
  8: 'The Coherent Lakes',
  9: 'The Resonant Volcano',
  10: 'The Inner Reflection',
};
export const ultraworldName = (world: number): string => ULTRAWORLD_NAMES[world] ?? `World ${world}`;
