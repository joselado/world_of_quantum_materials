import { AFTER_STORY, FINALE_TITLE } from '../data/story';
import { numbered, type StoryLogRow, type StoryVersion } from '../data/storyLog';
import { isUltraposition } from '../data/edition';
import { composed, say, tr, withoutArticle } from '../i18n';
import { FIBONACCI_HYBRIDS } from './fibonacci';
import { progressOf } from './progress';
import { RECIPES } from './recipes';
import { ANSWER, CHAMBER, EPOCH_END, FIRST_FIELD, GIFT, LAST_LAB, LAST_MEETING, LEARNED, MEETING_TOLD, ORIGIN, SECOND_STAGE, SURVEYOR_NOTES, TALK_PAGES, THIRD_STAGE, golemLine, golemNote, golemTold, noteTold, passingLine, passingTold, type Chapter } from './story';
import type { QuantumEpoch } from './rules';
import { ultraworldName } from './worldNames';

// The pages that the edition adds to the notebook, the Story station of the Lab.
// They follow the pages of the original story and are filled from what was read on
// the way (`UltraquantumProgress.told`). What is told in another way in each epoch
// is one page: its versions follow each other on it, or stand behind tabs where
// they are too long for that.

interface Registry {
  get: (key: string) => unknown;
}

const EPOCHS: QuantumEpoch[] = [1, 2, 3];
const WORLDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const HIDDEN = '???';
const UNLOCK = { kind: 'lore', world: 0 } as const;
// On two lines, since a tab is narrow.
const epochTab = (epoch: number) => say('Epoch\n{n}', { n: epoch });

export function notebookPages(original: StoryLogRow[], registry: Registry): StoryLogRow[] {
  const { told } = progressOf(registry);
  const has = (id: string) => isUltraposition() || told.includes(id);

  const page = (title: string, body: string, plate: string | undefined, reached: boolean, listLabel = title): StoryLogRow => ({ entry: { title, number: '', listLabel, body, plate: plate ?? '', unlock: UNLOCK }, reached });
  const chapter = (c: Chapter, listLabel?: string) => page(c.title, c.paragraphs.join('\n\n'), c.plate, has(c.id), listLabel);
  // A page with a tab for each version. Without one that was reached it is as
  // closed as any other.
  const tabbed = (title: string, listLabel: string, versions: StoryVersion[]): StoryLogRow => ({ ...page(title, versions[0].body, versions[0].plate, versions.some((v) => v.reached), listLabel), versions });
  // A page on which the three versions follow each other.
  const inTurn = (title: string, listLabel: string, plate: string, version: (epoch: QuantumEpoch) => string | null) => {
    const lines = EPOCHS.map((epoch) => [epoch, version(epoch)] as const);
    return page(title, lines.map(([n, line]) => say('Quantum epoch {n}. {line}', { n, line: line ?? HIDDEN })).join('\n\n'), plate, lines.some(([, line]) => line !== null), listLabel);
  };

  const golem = (world: number) =>
    inTurn(say('{world}, {chapter}', { world: ultraworldName(world), chapter: 'The Golem' }), withoutArticle('The Golem'), `uq-golem-${world}`, (epoch) => {
      if (!has(golemTold(world, epoch))) return null;
      const line = `"${tr(golemLine(world, epoch))}"`;
      const beside = golemNote(world, epoch);
      return beside ? say('{line} Beside it, by hand, {note}', { line, note: `"${tr(beside)}"` }) : line;
    });

  const noteOf = (world: number, epoch: QuantumEpoch) => {
    if (!has(noteTold(world, epoch))) return HIDDEN;
    return world === 10 ? 'An empty page. The pencil is still warm.' : SURVEYOR_NOTES[world];
  };
  const INK: Record<QuantumEpoch, string> = {
    1: 'A page at each gate. The ink is dry.',
    2: 'The same pages. The ink is still wet.',
    3: 'Each page is empty at first. Then you walk on, and the line stands on it.',
  };
  const notes = tabbed('The Notes at the Gates', withoutArticle('The Notes at the Gates'), EPOCHS.map((epoch) => {
    const lines = WORLDS.map((world) => `${world}. ${tr(noteOf(world, epoch))}`).join('\n');
    return { tab: epochTab(epoch), body: composed(`${tr(INK[epoch])}\n\n${lines}`, INK[epoch]), plate: 'uq-notes', list: true, reached: WORLDS.some((world) => has(noteTold(world, epoch))) };
  }));

  const recipe = (hybrid: { name: string; worlds: readonly number[] }) => {
    const parts = RECIPES.filter((part) => hybrid.worlds.includes(part.world));
    return tabbed(say('The Recipe of {crystal}', { crystal: hybrid.name }), withoutArticle('The Recipe').concat(` ${FIBONACCI_HYBRIDS.findIndex((h) => h.name === hybrid.name) + 1}`), parts.map((part, i) => ({
      tab: say('Part {n}', { n: i + 1 }),
      body: composed(`${tr(part.title)}\n\n${part.paragraphs.map(tr).join('\n\n')}`, part.title),
      plate: `uq-recipe-${hybrid.worlds[0]}`,
      reached: isUltraposition() || progressOf(registry).recipes.includes(part.id),
    })));
  };

  // What she says before the last fight, and before each of her lines but the first what the
  // player has asked. Whoever has won the fight has heard it, also in an older save.
  const talk = TALK_PAGES.map(({ title, label, to }, i) => {
    const from = i ? TALK_PAGES[i - 1].to : 0;
    const lines = LAST_MEETING.lines.slice(from, to).flatMap(({ says }, j) => {
      const reply = LAST_MEETING.lines[from + j - 1]?.reply;
      const line = `"${tr(reply ?? '')}"`;
      return [...(reply ? [reply.endsWith('?') ? say('You ask, {line}', { line }) : say('You say, {line}', { line })] : []), `"${tr(says)}"`];
    });
    return page(title, lines.join('\n\n'), CHAMBER.plate, has(MEETING_TOLD) || progressOf(registry).met, withoutArticle(label));
  });

  const part = (n: number, rows: StoryLogRow[]) => numbered(n, rows.map(({ entry }) => entry)).map((entry, i) => ({ ...rows[i], entry }));
  // The ten Ultraworlds are the parts 11 to 20, after the ten worlds. Behind them stand
  // what is told along the whole road, the Ultralab, and the last fight with its ending.
  const added = [
    ...WORLDS.flatMap((world) =>
      part(10 + world, [
        ...(world === 1 ? [chapter(GIFT, withoutArticle('The Gift'))] : []),
        chapter(LEARNED[world], say('{guardian} learned', { guardian: LEARNED[world].title.split(' ')[1] })),
        golem(world),
      ])
    ),
    ...part(21, [
      inTurn('Said in Passing', tr('Said in Passing'), 'uq-passing', (epoch) => (has(passingTold(epoch)) ? `"${tr(passingLine(epoch).line)}"` : null)),
      notes,
      ...FIBONACCI_HYBRIDS.map(recipe),
      tabbed('The Whole Road', withoutArticle('The Whole Road'), ([1, 2] as const).map((epoch) => ({ tab: epochTab(epoch), title: EPOCH_END[epoch].title, body: EPOCH_END[epoch].paragraphs.join('\n\n'), plate: EPOCH_END[epoch].plate, reached: has(EPOCH_END[epoch].id) }))),
    ]),
    ...part(22, [
      chapter(LAST_LAB, withoutArticle('The Ultralab')),
      ...WORLDS.map((world) => chapter(ORIGIN[world], say('{guardian} remembers', { guardian: ORIGIN[world].title.split(',')[0] }))),
      chapter(CHAMBER, withoutArticle('The Ultraquantum Core')),
    ]),
    ...part(23, [
      ...talk,
      chapter(SECOND_STAGE, tr('Its Weight')),
      // One screen of the last fight, and two pages here, so that every page is
      // about as long as the others.
      ...[
        { ...THIRD_STAGE, paragraphs: THIRD_STAGE.paragraphs.slice(0, 1) },
        { ...THIRD_STAGE, title: 'Ten Orbits', paragraphs: THIRD_STAGE.paragraphs.slice(1), plate: 'uq-orbits' },
      ].map((c) => chapter(c, c.title === THIRD_STAGE.title ? withoutArticle('The Whole World') : tr('Ten Orbits'))),
      chapter(ANSWER, withoutArticle('The Answer')),
      chapter({ ...FIRST_FIELD, paragraphs: FIRST_FIELD.paragraphs.slice(0, 1) }, withoutArticle('The First Field')),
      chapter({ ...FIRST_FIELD, title: 'The Empty Page', paragraphs: FIRST_FIELD.paragraphs.slice(1) }, withoutArticle('The Empty Page')),
    ]),
  ];

  // One empty page always stands behind the last one that is written.
  const pages = [...endingInOne(original), ...added];
  const last = pages.reduce((at, row, i) => (row.reached ? i : at), -1);
  pages.splice(last + 1, 0, { ...page('', '', undefined, true), empty: true });
  return pages;
}

// The ending and the two after-stories are what the original story tells
// differently in each epoch.
function endingInOne(original: StoryLogRow[]): StoryLogRow[] {
  const at = original.findIndex(({ entry }) => entry.title === FINALE_TITLE);
  const versions: StoryVersion[] = original.slice(at, at + 1 + Object.keys(AFTER_STORY).length).map(({ entry, reached }, i) => ({ tab: epochTab(i + 1), title: entry.title, body: entry.body, plate: entry.plate, reached }));
  return [...original.slice(0, at), { ...original[at], reached: versions.some((v) => v.reached), versions }, ...original.slice(at + versions.length)];
}
