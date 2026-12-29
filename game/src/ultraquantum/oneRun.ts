import type { Material } from '../data/types';
import { EDITION_CRYSTALS } from '../data/materials';
import { newProgress, type UltraquantumProgress } from '../data/edition';
import type { SaveData } from '../data/save';
import { FIBONACCI_HYBRIDS, FIBONACCI_WEAVE } from './fibonacci';
import { CATACLYSM, MAELSTROM } from './moves';
import { ELASTIC_SCATTERING } from './progress';

// One run for both versions of the game.
//
// The fields of a save always hold a run of the original game, whichever version has
// written it: its road, its crystals, its attacks. What only the edition knows is laid
// aside in `ultraquantum.aside` on every write (layAside) and taken up again on every
// read while the edition is on (takeUp). So the player changes between the two on the
// title screen with the same run, and in the original game there is nothing of the
// edition.
//
// What the player collects is added together again. Of what there is only one, such as
// the crystal that the player is, the choice made last counts: a stand-in waits in the
// field, and once the player has put something else there, that stays.

// What a table holds of the edition: whole rows, and what was taken out of a list.
type Table = Record<string, unknown>;
interface Single {
  value: unknown;
  standIn: unknown;
}
export interface Aside {
  lists: Record<string, unknown[]>;
  tables: Record<string, Table>;
  singles: Record<string, Single>;
}

const own = (): Set<string> =>
  new Set([MAELSTROM, CATACLYSM, FIBONACCI_WEAVE, ELASTIC_SCATTERING, 'fibonacci', 'fibonacciPhase', ...EDITION_CRYSTALS.map((m) => m.name), ...FIBONACCI_HYBRIDS.map((h) => h.name)]);

const isTable = (value: unknown): value is Table => !!value && typeof value === 'object' && !Array.isArray(value);
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

const SINGLES = ['playerForm', 'kondoActiveMove', 'andersonDopant', 'rival9Type'] as const;
// The roads are changed as a whole.
const ROADS = ['rivalDefeated', 'visitedWorlds'];

// The crystal that stands in for a hybrid of the edition: the parent, where it is a
// crystal of the original game that the player has met, and otherwise the crystal that
// every run begins with.
function standInFor(data: SaveData, field: (typeof SINGLES)[number], find: (name: string) => Material | undefined): unknown {
  if (field !== 'playerForm') return null;
  const parent = FIBONACCI_HYBRIDS.find((h) => h.name === data.playerForm?.name)?.parent;
  return (parent && !own().has(parent) && data.discoveredMaterials.some((m) => m.name === parent) && find(parent)) || null;
}

export function layAside(data: SaveData, find: (name: string) => Material | undefined): SaveData {
  // Nothing was taken up, so this is a run as the original game reads it.
  if (data.ultraquantum?.aside !== undefined) return data;
  const names = own();
  const belongs = (item: unknown): boolean =>
    typeof item === 'string'
      ? names.has(item) || item.split(' ').some((word) => names.has(word))
      : isTable(item) && (belongs(item.name) || belongs(item.type));
  const out = { ...data } as unknown as Table;
  const aside: Aside = { lists: {}, tables: {}, singles: {} };
  for (const field of SINGLES) {
    if (!belongs(data[field])) continue;
    const standIn = standInFor(data, field, find);
    aside.singles[field] = { value: data[field], standIn };
    out[field] = standIn;
  }
  for (const [field, value] of Object.entries(data)) {
    if (field === 'ultraquantum' || field === 'epochProgress' || ROADS.includes(field) || (SINGLES as readonly string[]).includes(field)) continue;
    if (Array.isArray(value)) {
      const extra = value.filter(belongs);
      if (!extra.length) continue;
      aside.lists[field] = extra;
      out[field] = value.filter((item) => !belongs(item));
    } else if (isTable(value)) {
      const [kept, extra]: [Table, Table] = [{}, {}];
      for (const [key, entry] of Object.entries(value)) {
        if (belongs(key) || belongs(entry)) extra[key] = entry;
        else if (Array.isArray(entry) && entry.some(belongs)) {
          extra[key] = entry.filter(belongs);
          kept[key] = entry.filter((item) => !belongs(item));
        } else kept[key] = entry;
      }
      if (!Object.keys(extra).length) continue;
      aside.tables[field] = extra;
      out[field] = kept;
    }
  }
  // What is bought before anything else of the edition has begun is kept as well.
  const kept = [aside.lists, aside.tables, aside.singles].some((part) => Object.keys(part).length > 0);
  const progress = data.ultraquantum ?? (kept ? newProgress() : null);
  if (!progress) return out as unknown as SaveData;
  // The road that is walked waits, and the one of the original game stands in the save.
  const { away } = progress;
  if (progress.walking) Object.assign(out, away);
  const standing = { rivalDefeated: data.rivalDefeated, visitedWorlds: data.visitedWorlds };
  out.ultraquantum = { ...progress, away: progress.walking ? standing : away, aside } satisfies UltraquantumProgress;
  return out as unknown as SaveData;
}

// `stored` is what a save holds, not yet read over for damage (data/save.ts).
export function takeUp(stored: Table): Table {
  const progress = stored.ultraquantum;
  // Where something was laid aside, damaged or not, the road in the fields is that of
  // the original game.
  if (!isTable(progress) || !('aside' in progress)) return stored;
  const { aside, ...rest } = progress;
  const { lists, tables, singles } = isTable(aside) ? aside : {};
  const out = { ...stored };
  for (const [field, extra] of Object.entries(isTable(lists) ? lists : {})) {
    const there = out[field];
    if (!Array.isArray(there) || !Array.isArray(extra)) continue;
    out[field] = [...there, ...extra.filter((item) => !there.some((other) => same(item, other)))];
  }
  for (const [field, extra] of Object.entries(isTable(tables) ? tables : {})) {
    const there = out[field];
    if (!isTable(there) || !isTable(extra)) continue;
    const joined: Table = { ...extra, ...there };
    // In front, so that what was chosen last keeps its place where room is short.
    for (const [key, entry] of Object.entries(extra)) if (Array.isArray(entry) && Array.isArray(there[key])) joined[key] = [...new Set([...entry, ...(there[key] as unknown[])])];
    out[field] = joined;
  }
  for (const [field, single] of Object.entries(isTable(singles) ? singles : {})) {
    if (isTable(single) && same(out[field], single.standIn)) out[field] = single.value;
  }
  out.ultraquantum = rest;
  if (rest.walking === true && isTable(rest.away)) {
    const { rivalDefeated, visitedWorlds } = out;
    Object.assign(out, rest.away);
    out.ultraquantum = { ...rest, away: { rivalDefeated, visitedWorlds } };
  }
  return out;
}
