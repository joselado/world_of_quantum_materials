// The languages of the game.
//
// English is the source. Every text is written in English where it is used,
// and that English sentence is the key under which a language keeps its own
// (src/i18n/<id>/*.json, one flat file of pairs per kind of text). So there is
// no table of ids to keep, and a sentence that is rewritten in English no
// longer matches its old translation: it is drawn in English until it is
// translated again, and never as a statement that is not made any more.
//
// Where the lookup happens (ui/translatedText.ts): at the one place every
// label passes, a Text being given its string. A whole sentence, a name or a
// paragraph therefore needs no call where it is written. What needs one is a
// sentence put together from pieces, since the drawn string is then in no
// file: `say` fills a sentence with its names and numbers, `sayCount` picks
// between one and many first, and `tr` gives the text itself where a caller
// cuts it, joins it or measures it before it is drawn.
//
// The state of the game stays in English: a material's `name` is also its
// identity in a save, so a name is translated where it is shown and nowhere
// else.
//
// The choice belongs to the device and not to a save, because the title screen
// needs it before a save is chosen and a new game should not undo it. The first
// visit asks for it (TitleScene.askLanguage), and later it is a setting.

export type LanguageId = 'en' | 'fi';

export interface Language {
  id: LanguageId;
  // In the language itself: whoever looks for it reads it, whatever language
  // the game is in at that moment.
  name: string;
}

export const LANGUAGES: Language[] = [
  { id: 'en', name: 'English' },
  { id: 'fi', name: 'Suomi' },
];

// A text, or for a sentence that counts something its form for each plural
// category of the language (Intl.PluralRules: two in Finnish, up to six
// elsewhere).
type Entry = string | Partial<Record<Intl.LDMLPluralRule, string>>;
type Pack = Record<string, Entry>;

// One fetched file per language, asked for only when it is chosen. The single
// file build has all of them inside it (scripts/bundle.mjs).
const PACKS: Record<Exclude<LanguageId, 'en'>, () => Promise<{ default: Pack }>> = {
  fi: () => import('./fi'),
};

const STORAGE_KEY = 'wqm-language';

let current: LanguageId = 'en';
// The one asked for last, whose file may still be on its way.
let wanted: LanguageId = 'en';
let chosen = false;
let pack: Map<string, Entry> | null = null;
let plurals = new Intl.PluralRules('en');

export function language(): LanguageId {
  return current;
}

// Whether anybody has said which language the game should be in, on this
// device or in the address. Until then the first screen asks.
export function languageChosen(): boolean {
  return chosen;
}

// The language the device itself is set to, if the game has it: the one the
// first question starts on.
export function deviceLanguage(): LanguageId {
  for (const tag of navigator.languages ?? []) {
    const known = LANGUAGES.find((l) => l.id === tag.toLowerCase().split('-')[0]);
    if (known) return known.id;
  }
  return 'en';
}

function storedLanguage(): LanguageId | null {
  const asked = new URLSearchParams(window.location.search).get('lang');
  let id = asked;
  if (!id) {
    try {
      id = window.localStorage.getItem(STORAGE_KEY);
    } catch {
      id = null;
    }
  }
  return LANGUAGES.find((l) => l.id === id)?.id ?? null;
}

// Awaited before the game is made (main.ts), so that no text is drawn in
// English first. `?lang=fi` in the address picks a language for one visit, and
// `?lang=ask` asks for it again. In development a browser driven by a script is
// not asked, since every check starts with an empty one.
export async function loadStoredLanguage(): Promise<void> {
  const stored = storedLanguage();
  chosen = stored !== null || (import.meta.env.DEV && navigator.webdriver && !/[?&]lang=ask\b/.test(window.location.search));
  await useLanguage(stored ?? 'en');
}

// Changes the language and keeps the choice. What is on screen was drawn in
// the old one, so the caller draws its scene anew. False when the language
// could not be fetched, or another one was asked for meanwhile, and then this
// call has changed nothing.
export async function chooseLanguage(id: LanguageId): Promise<boolean> {
  if (!(await useLanguage(id))) return false;
  chosen = true;
  try {
    window.localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // Without storage the choice lasts for this visit.
  }
  return true;
}

async function useLanguage(id: LanguageId): Promise<boolean> {
  wanted = id;
  let next: Map<string, Entry> | null = null;
  if (id !== 'en') {
    try {
      next = new Map(Object.entries((await PACKS[id]()).default));
    } catch {
      return false;
    }
  }
  if (id !== wanted) return false;
  pack = next;
  current = id;
  plurals = new Intl.PluralRules(id);
  sources.clear();
  misses.clear();
  document.documentElement.lang = id;
  translatePage();
  return true;
}

// The two texts that stand in the page and not on the canvas (index.html): the
// name of the tab, and what a phone held upright reads. In the single file the
// script runs before the body has been read.
function translatePage() {
  document.title = tr('World of Quantum Materials');
  const turn = document.getElementById('turn-text');
  if (turn) {
    turn.dataset.en ??= turn.textContent ?? '';
    turn.textContent = tr(turn.dataset.en);
  } else if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', translatePage, { once: true });
  }
}

// Development only. The English a translated string came from, so that the
// check scripts find a button by its English label in any language
// (ui/translatedText.ts), and every text that was asked for and has no
// translation, which is what `npm run component-check -- --lang fi` reports.
const sources = new Map<string, string>();
const misses = new Set<string>();

function remember(shown: string, source: string) {
  if (!import.meta.env.DEV || shown === source) return;
  if (sources.size > 4000) sources.clear();
  sources.set(shown, source);
}

// A text a caller has put together itself out of translated pieces, with the
// English it stands for: nothing is looked up for it.
export function composed(shown: string, source: string): string {
  remember(shown, source);
  return shown;
}

export function sourceOf(shown: string): string | undefined {
  return sources.get(shown);
}

export function untranslated(): string[] {
  return [...misses];
}

function miss(source: string) {
  if (import.meta.env.DEV && /\p{L}{2}/u.test(source) && !sources.has(source)) misses.add(source);
}

function lookUp(source: string): string | undefined {
  const entry = pack?.get(source);
  return typeof entry === 'string' ? entry : entry?.other;
}

// A text in the language of the game, or as it is where there is no
// translation. Several paragraphs are looked up one by one, which is how they
// are kept, so a caller may cut a text between them before or after.
export function tr(source: string): string {
  if (!pack || source === '') return source;
  const whole = lookUp(source);
  if (whole !== undefined) {
    remember(whole, source);
    return whole;
  }
  if (source.includes('\n\n')) {
    const shown = source.split('\n\n').map(tr).join('\n\n');
    remember(shown, source);
    return shown;
  }
  miss(source);
  return source;
}

export type Vars = Record<string, string | number>;

function fill(template: string, vars: Vars, translate: boolean): string {
  return template.replace(/\{(\w+)\}/g, (slot, key: string) => {
    const value = vars[key];
    if (value === undefined) return slot;
    return typeof value === 'number' || !translate ? String(value) : tr(value);
  });
}

// A sentence with its names and numbers: `say('Learn {move}', { move })`. The
// sentence is the key, with its slots in it, and every string put into a slot
// is itself looked up. A language may move the slots; it cannot decline what
// comes into them, so its sentence is written for a name in its basic form.
export function say(template: string, vars: Vars = {}): string {
  if (!pack) return fill(template, vars, false);
  const shown = fill(tr(template), vars, true);
  if (import.meta.env.DEV) remember(shown, fill(template, englishOf(vars), false));
  return shown;
}

// A sentence that counts: `one` where the count is one, `other` for the rest.
// `other` is the key, and a language gives it one form for each of its plural
// categories. The count itself is the slot `{n}`.
export function sayCount(n: number, one: string, other: string, vars: Vars = {}): string {
  const all = { ...vars, n };
  const english = n === 1 ? one : other;
  if (!pack) return fill(english, all, false);
  const entry = pack.get(other);
  if (entry === undefined) {
    miss(other);
    return fill(english, all, true);
  }
  const shown = fill(typeof entry === 'string' ? entry : entry[plurals.select(n)] ?? entry.other ?? english, all, true);
  if (import.meta.env.DEV) remember(shown, fill(english, englishOf(all), false));
  return shown;
}

function englishOf(vars: Vars): Vars {
  return Object.fromEntries(Object.entries(vars).map(([key, value]) => [key, typeof value === 'string' ? sources.get(value) ?? value : value]));
}

// A name without the article it begins with, for a list too narrow for it.
// Only English has one to drop.
export function withoutArticle(name: string): string {
  const shown = tr(name);
  return shown === name ? name.replace(/^The /, '') : shown;
}

// A share as a percentage, "87.5%" in English and "87,5 %" in Finnish.
export function percentage(fraction: number): string {
  return new Intl.NumberFormat(current, { style: 'percent', maximumFractionDigits: 1 }).format(fraction);
}

// The order of an alphabetical list, by the names as they are read.
export function byShownName(a: string, b: string): number {
  return tr(a).localeCompare(tr(b), current);
}

// A heading in capitals, which are not the same rule in every language.
export function capitals(text: string): string {
  const shown = tr(text).toLocaleUpperCase(current);
  remember(shown, text.toUpperCase());
  return shown;
}
