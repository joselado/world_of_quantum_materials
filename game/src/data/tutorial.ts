import { fingerWalks, isHandheldDevice, type StoryLength } from './settings';

// Tutorial content (DESIGN.md's onboarding pass). Every topic in the game
// lives in `TUTORIAL_TIPS` below, and the record's own declaration order is
// the canonical order the game reveals them in -- a fresh save meets them
// top to bottom, so the Lab's Tutorial station can list them in this order
// unchanged and a new topic just gets declared at the point of the
// playthrough that reveals it.
//
// Each entry's `unlock` says what reveals it, which is also what the
// Tutorial station gates on in Story Mode:
//   - `{ kind: 'tip' }`   a contextual popup that fires once per save the
//                         first time its own feature becomes relevant
//                         (OverworldScene's `showTutorialTip`, HubScene's
//                         `maybeShowLabTip`), rather than one long paged
//                         popup dumped on the player up front.
//   - `{ kind: 'guardian' }` a mechanic that belongs to one guardian's own
//                         repeatable panel, with no single "first time this
//                         becomes relevant" moment worth interrupting play
//                         for -- revealed by meeting that guardian
//                         (registry `metGuardians`), read in their panel
//                         rather than as a popup.
//   - `{ kind: 'always' }` something true of the save from the moment it
//                         exists (the mode picked at the Title screen, the
//                         Lab's Settings station).
//
// `visibleTutorialPages` applies that gate; Superposition Mode shows every
// topic, matching how it treats guardians and passives as unlocked from the
// start. Kept as plain data so the copy can be edited without touching the
// panel/paging/trigger code.
export interface TutorialPage {
  title: string;
  // Short label for the Tutorial station's left-hand list column, which is
  // only 200px wide (scenes/panels/listDetail.ts's `listDetailColumns`) and
  // trims an overlong row to an ellipsis rather than wrapping it
  // (`fitListLabel`) -- a handful of titles below read fine at full length
  // in the wide detail pane but would collapse to a near-identical trimmed
  // prefix as a list row, so those carry their own shorter `listLabel`
  // instead. Falls back to `title` when omitted.
  listLabel?: string;
  body: string;
  unlock: TutorialUnlock;
}

// A page with its id, which also names its picture at the Tutorial station
// (art/tutorialPictures.ts).
export interface ListedPage extends TutorialPage {
  id: string;
}

export type TutorialUnlock =
  | { kind: 'tip' }
  // `ids` are `OverworldScene.WORLD_GUARDIANS` ids; meeting any one of them
  // is enough, since a topic can cover two guardians' takes on the same
  // mechanic and either one can be reached first.
  | { kind: 'guardian'; ids: string[] }
  | { kind: 'always' };

export type TutorialTipId =
  | 'lab'
  | 'modes'
  | 'settings'
  | 'controls'
  | 'encounter'
  | 'battle'
  | 'qumatessence'
  | 'guardian'
  | 'goal'
  | 'teleport'
  | 'transmutation'
  | 'analyticMoves'
  | 'hybridFusion'
  | 'hostDoping'
  | 'moveLeveling'
  | 'statusEffects'
  | 'passives'
  | 'ultimateMoves';

export const TUTORIAL_TIPS: Record<TutorialTipId, TutorialPage> = {
  lab: {
    title: 'Welcome to the World of Quantum Materials',
    listLabel: 'Welcome',
    unlock: { kind: 'tip' },
    body:
      'It began with small and cold things. Now a Decoherence is spreading through the quantum material worlds. You are a quantum material yourself, walking these worlds to master every phase of matter and stabilize it.\n\nThis room is the Lab. No road leads here, and you can be here from every world, because you carry it with you. You can think of it as your mind palace. Whatever you find and learn on the way gets its place in it. It is a small room, cool and quiet, and it feels like home.\n\nQumatex catalogs every quantum material you discover, and the door leads out to the worlds. Your progress autosaves as you play, no button needed.',
  },
  modes: {
    title: 'Story Mode vs. Superposition Mode',
    listLabel: 'Game Modes',
    unlock: { kind: 'always' },
    body:
      "You pick one of two modes at the title screen before starting, each keeping its own separate save. Story Mode walks the road. Start at World 1, defeat each world's rival to open the next one, and meet guardians as you actually reach them. Superposition Mode is for wandering freely, with everything open from the first minute. It begins where Story Mode ends, with all ten golems fallen and every pass open, and at the far end of World 10 you can stand any of them up again for a fight. Every guardian, transmutation, hybrid, and move is unlocked and every stat maxed out from the moment the save exists, and opponents draw from a flat, tier-scaled challenge instead of climbing world by world. Because the two saves are separate, you can keep a story run going and still go exploring whenever you feel like it.",
  },
  settings: {
    title: 'Settings',
    unlock: { kind: 'always' },
    body:
      'The Settings station of the Lab has four groups, and the buttons at its top change between them. Under Gameplay, Difficulty sets how strong your opponents are, B.Sc., M.Sc. or Ph.D., from your next battle on. It can be changed at any time. Enemy Density sets how many wild crystals the next map has, and World Size how large it is, Nano, Meso or Macro. Under Story, Story Screens and Tutorial Tips decide if the story and tips like this one stop you on the way. What you skip is not lost, and waits for you at the Story and Tutorial stations. Text Length is Brief or Detailed, and Brief takes about a third of the words. Under Presentation you find Text Size, Language, Full Screen where your browser offers it, and Touch Controls, the arrows on the screen for walking. Under Sound, Music Style is Classic, Modern or Mute, and the music and the effects have a volume each.',
  },
  controls: {
    title: 'Walking the Path',
    unlock: { kind: 'tip' },
    body:
      'Walk with the arrow keys. Up and Down go forward and back, Left and Right go sideways. Only the road carries you, and it winds and divides, so look where it goes. Press Enter, or click the Lab line in the bottom right corner, to be in the Lab, where your moves, your stats and the settings are. In a question, in a battle, with a guardian and in the Lab the arrows move a light, and Space or Enter takes what is lit.',
  },
  encounter: {
    title: 'Wild Encounters',
    unlock: { kind: 'tip' },
    body:
      'Walk up to a wild crystal and it asks you a short question. A right answer makes your attacks stronger in this battle, and a wrong one weaker. "Let me pass" ends the meeting without a fight, and nothing is lost.',
  },
  battle: {
    title: 'Battles',
    unlock: { kind: 'tip' },
    body:
      'Pick a move from the panel on the right for each of your swings. The Turns row shows how many are left. The side with more Momentum swings first, and if it is fast enough it swings again. An attack throws a quasiparticle that your lattice can host. A crystal that cannot host it takes double damage, and !! marks these attacks.',
  },
  qumatessence: {
    title: 'Qumatessence',
    unlock: { kind: 'tip' },
    body:
      'You earn qumatessence when you win a battle, and small wisps of it lie along the way, often at the end of a side path. The guardians take it for new moves and stronger stats. A lost battle takes as much as a win gives, and never more than you have. A golem in a pass counts double.',
  },
  guardian: {
    title: 'Guardians',
    unlock: { kind: 'tip' },
    body:
      'A guardian waits about halfway along each world. Noether teaches moves and raises your stats, Bloch folds you to any world that you have visited, and Dresselhaus turns you into a crystal that you have beaten. Once met, they also stand in the Lab, where you press them to open their panel.',
  },
  goal: {
    title: 'Reaching the Goal',
    unlock: { kind: 'tip' },
    body:
      'Every world narrows into a pass at its far end, and a golem stands in it, your rival in this world, a crystal of many grains. The guardian of this world can teach you something first. Step to the mouth of the pass and press Space, or click the prompt, to challenge it. The fight is worth double the qumatessence, won or lost. When the golem falls, the pass is open, the next world shows through it, and a board gives its name. Do the same there again and you cross.',
  },
  teleport: {
    title: 'Teleportation',
    unlock: { kind: 'guardian', ids: ['bloch'] },
    body:
      'Bloch (World 2) folds you to any world that you have visited. In a lattice every cell is like the next one, and he makes good use of it. The first trip to a world costs qumatessence, and every later one there is free. You meet him halfway along the road, and after that he also stands in the Lab. Press him there and his panel opens.',
  },
  transmutation: {
    title: 'Transmutation',
    unlock: { kind: 'guardian', ids: ['dresselhaus'] },
    body:
      'Dresselhaus (World 3) rebuilds you as any crystal that you have beaten. You take on its structure and its quasiparticles, for as long as you are it. Your moves stay the ones that you have learned. The crystal decides which of them it can carry, and when you change back, the rest come back too. Your HP depends on the world where you are and not on which crystal you are. Each crystal costs qumatessence the first time, and after that you change as often as you like for free. Silicon, where you begin, is always on her list and costs nothing.',
  },
  analyticMoves: {
    title: 'Analytic Moves',
    unlock: { kind: 'guardian', ids: ['landau'] },
    body:
      'Landau (World 4) teaches two Analytic moves, attacks that ask one question before they land. A right answer makes the hit twice as hard, and a wrong one leaves it at half strength. Learning one costs qumatessence once. You choose the quasiparticle that carries it, one that your crystal can host, and he changes it for free whenever you come back.',
  },
  hybridFusion: {
    title: 'Hybrid Fusion',
    unlock: { kind: 'guardian', ids: ['majorana'] },
    body:
      'Majorana (World 5) fuses two crystals that you have beaten into a hybrid, and you become it at that moment. Two phases in contact can host what neither of them has alone. Not every pair makes something real, so his list shows the hybrids that your crystals can reach now. Each hybrid costs qumatessence the first time, and after that it is free. Every hybrid also has Hybrid Aura, a passive that is part of the crystal. Your hits land 30% harder and the hits on you are 30% softer, for as long as you are it. It takes no slot and is always active, and you find it at the Abilities station of the Lab.',
  },
  hostDoping: {
    title: 'Doping In an Impurity',
    listLabel: 'Doping In',
    unlock: { kind: 'guardian', ids: ['anderson'] },
    body:
      'Anderson (World 6) dopes a crystal that you have beaten into yours as an impurity. You stay the crystal that you are, and the channels of the impurity open for your moves. A few foreign atoms can do that much. Looking at his list costs nothing. When you choose an impurity, you learn one move from it, or you dope it in without a new move. The first move from each impurity costs qumatessence, and every later one from it is free. Doping in without a new move is free. It is offered when the impurity opens a channel that you lack, or when you have already paid for it. You carry one impurity at a time. With another one you keep every move that you have learned, and only the ones that you can use now change.',
  },
  moveLeveling: {
    title: "Feynman's Move Leveling",
    listLabel: 'Move Leveling',
    unlock: { kind: 'guardian', ids: ['feynman'] },
    body:
      'Feynman (World 7) raises the level of a move that you have learned and that your crystal can use now, by itself or through an impurity. There are three levels, Double, Triple and Infinite, and each one hits harder than the last. Picking a move only shows it. An attempt costs qumatessence when it begins, won or lost, and then the questions come, two in a row for the first level, four for the second and eight for the third. Answer all of them right and the move keeps its new level for good. One mistake ends the attempt, and the move stays as strong as it was.',
  },
  statusEffects: {
    title: "Kondo's Clouds",
    unlock: { kind: 'guardian', ids: ['kondo'] },
    body:
      'Kondo (World 8) teaches five clouds that you raise around yourself, as the electrons of a metal do around a magnetic atom. They need no quasiparticle, so every crystal can use them. Raising one costs a swing, and it works from that moment until your last swing three rounds later. Spin Screening halves the attacks whose quasiparticle has spin. Charge Screening halves the ones that mobile charge can screen, plasmons and electric dipoles among them. Symmetry Cloud halves the modes of a broken symmetry, phonons and magnons among them. What a cloud does not screen hits you in full. Restoring Cloud heals you when you raise it and in each of its rounds. Anomalous Cloud pushes your chances toward the best outcome, in critical hits, in damage and in the Full Reflection of Franklin. One cloud is active at a time, and you change it with Kondo. Under your HP bar you see it and the rounds that it has left.',
  },
  passives: {
    title: 'Passive Abilities',
    unlock: { kind: 'guardian', ids: ['franklin'] },
    body:
      'Franklin (World 9) teaches passives. You do not pick a passive in a battle, it works by itself from the first round to the last. Your lattice holds you together in the same way, without being asked. Learn as many as you like, but only the ones that have room are active. Franklin sells your crystal up to three slots, one at a time and each dearer than the last. A passive takes one of them or all three, shown as diamonds beside its name. You change the active ones with Franklin, and at the Abilities station of the Lab you see which ones are active. A hybrid also has Hybrid Aura, a passive that is part of the crystal. It takes no slot and is always active.',
  },
  ultimateMoves: {
    title: 'Ultimate Moves',
    unlock: { kind: 'guardian', ids: ['sklodowskaCurie'] },
    body:
      'Skłodowska-Curie (World 10) teaches two Ultimate moves, attacks that ask three questions in a row. They are far stronger than all your other moves. You pay for each quasiparticle that carries one, chosen among those that your crystal can host. The first time costs a large sum of qumatessence and puts the move among your moves in battle, and coming back to one that you have paid for is free. Three right answers give the full force. After one mistake the swing does nothing.',
  },
};

// The Brief body of every topic that plays as a popup (`unlock: { kind: 'tip' }`),
// what the popup shows when the Settings station's Text Length row is on Brief
// (data/settings.ts's STORY_LENGTH_PRESETS). Roughly a third of the full body,
// keeping what the player needs in that moment and dropping the rest, which
// the Lab's Tutorial station still holds: that station always shows the full
// body, the same way the Story station always shows the Detailed story. A
// topic read only at the station has no popup and so no Brief body.
export const TUTORIAL_TIP_BRIEF: Partial<Record<TutorialTipId, string>> = {
  lab: 'It began with small and cold things. Now a Decoherence is spreading through the quantum worlds. Stabilize them, starting through the door. Your progress autosaves.\n\nThis room is the Lab. You can think of it as your mind palace. It is a small room, cool and quiet, and it feels like home.',
  controls:
    'The arrow keys walk, and only the road carries you. Enter takes you to the Lab. In a question or a battle the arrows move a light, and Space takes what is lit.',
  encounter: 'A right answer makes your attacks stronger, a wrong one weaker. "Let me pass" skips the fight.',
  battle:
    'Pick a move for each swing. The side with more Momentum begins. A crystal that cannot host the attack, marked !!, takes double damage.',
  qumatessence: 'Wins and the wisps along the way give qumatessence, for moves and stats. A lost battle takes as much as a win gives.',
  guardian: 'Every guardian has something of their own for qumatessence. Once met, they also wait in the Lab.',
  goal: 'A golem holds the far pass. At the mouth of the pass, press Space or click the prompt to challenge it, for double the qumatessence, won or lost. Once it falls, do the same to cross.',
};

// Both bodies of the topics that name a key, for a phone or a tablet with the
// walking arrows on screen (data/settings.ts's `fingerWalks`). The ones above name
// the keys and the mouse, and stand on every computer. One with the arrows up, such
// as a laptop with a touchscreen, adds the paragraph `beside` to them.
export const TUTORIAL_TIP_FINGER: Partial<Record<TutorialTipId, { body: string; brief: string; beside?: string }>> = {
  controls: {
    body:
      'Four arrows sit in the bottom left corner of the world. Hold one and you walk, forward, back or sideways, and slide onto another one to turn. Only the road carries you, and it winds and divides, so look where it goes. Tap the Lab line in the bottom right corner to be in the Lab, where your moves, your stats and the settings are.',
    brief:
      'The arrows in the bottom left corner walk, and only the road carries you. Tap the Lab line in the bottom right corner to be in the Lab.',
    beside: 'The arrows in the bottom left corner walk too, by touch or with the mouse.',
  },
  goal: {
    body:
      'Every world narrows into a pass at its far end, and a golem stands in it, your rival in this world, a crystal of many grains. The guardian of this world can teach you something first. Step to the mouth of the pass and tap the prompt to challenge it. The fight is worth double the qumatessence, won or lost. When the golem falls, the pass is open, the next world shows through it, and a board gives its name. Tap the prompt there again and you cross.',
    brief:
      'A golem holds the far pass. At the mouth of the pass, tap the prompt to challenge it, for double the qumatessence, won or lost. Once it falls, do the same to cross.',
  },
};

// The welcome of Superposition Mode, whose run begins where the story is over
// (data/epochs.ts's finishedStory). The one of TUTORIAL_TIPS sends the player out to
// what has been done here.
const SUPERPOSITION_WELCOME = {
  body:
    'It began with small and cold things, and a Decoherence spread through the quantum material worlds. Here that story has been told. The Decoherence is stabilized, all ten golems have fallen, and every pass is open. You are a quantum material yourself, free to walk these worlds as you like.\n\nThis room is the Lab. No road leads here, and you can be here from every world, because you carry it with you. You can think of it as your mind palace. Whatever you find and learn on the way gets its place in it. It is a small room, cool and quiet, and it feels like home.\n\nQumatex catalogs every quantum material, the door leads out to the worlds, and Bloch, here in this room, folds you to any of them. You begin in the third epoch, where the wild crystals are at their strongest, and Bloch leads back to the two gentler ones. Your progress autosaves.',
  brief:
    'It began with small and cold things, and now the Decoherence is stabilized. All ten golems have fallen, and every pass is open. You begin in the third and strongest epoch, and Bloch folds you to any world of any epoch. Your progress autosaves.\n\nThis room is the Lab. You can think of it as your mind palace. It is a small room, cool and quiet, and it feels like home.',
};

// The body a popup shows, picked by the Text Length setting and by what walks,
// falling back to the full body for a topic with no Brief one.
export function tipBodyFor(id: TutorialTipId, length: StoryLength, registry: RegistryLike): string {
  if (id === 'lab' && registry.get('superpositionMode')) return length === 'brief' ? SUPERPOSITION_WELCOME.brief : SUPERPOSITION_WELCOME.body;
  const finger = fingerWalks(registry) ? TUTORIAL_TIP_FINGER[id] : undefined;
  if (finger && isHandheldDevice()) return length === 'brief' ? finger.brief : finger.body;
  const own = (length === 'brief' && TUTORIAL_TIP_BRIEF[id]) || TUTORIAL_TIPS[id].body;
  return finger?.beside ? `${own}\n\n${finger.beside}` : own;
}

// Minimal structural type (mirrors data/save.ts's RegistryLike) so this
// stays a plain data module.
interface RegistryLike {
  get: (key: string) => unknown;
  set: (key: string, value: unknown) => void;
}

// Which topics the Lab's Tutorial station lists, in TUTORIAL_TIPS'
// declaration order (the order the game reveals them in). Story Mode shows
// only what the save has actually reached -- a topic the player hasn't been
// shown yet is absent from the list rather than listed locked, so the list
// filling in is itself part of the progression. Superposition Mode shows
// every topic, the same way it treats every guardian and passive as
// unlocked from the moment the save exists.
//
// Reading a topic here never marks it discovered: nothing on this path
// writes `tutorialTipsSeen`, so opening a page can't unlock its neighbours
// and can't suppress a contextual popup the player hasn't met yet.
export function visibleTutorialPages(registry: RegistryLike): ListedPage[] {
  const entries = (Object.entries(TUTORIAL_TIPS) as [TutorialTipId, TutorialPage][]).map(
    ([id, page]): [TutorialTipId, TutorialPage] => [id, { ...page, body: tipBodyFor(id, 'detailed', registry) }]
  );
  if (registry.get('superpositionMode')) return entries.map(([id, page]) => ({ id, ...page }));
  const met = (registry.get('metGuardians') as string[]) ?? [];
  return entries
    .filter(([id, page]) => {
      const unlock = page.unlock;
      switch (unlock.kind) {
        case 'always':
          return true;
        case 'tip':
          return hasSeenTip(registry, id);
        case 'guardian':
          return unlock.ids.some((guardianId) => met.includes(guardianId));
      }
    })
    .map(([id, page]) => ({ id, ...page }));
}

export function hasSeenTip(registry: RegistryLike, id: TutorialTipId): boolean {
  const seen = (registry.get('tutorialTipsSeen') as string[]) ?? [];
  return seen.includes(id);
}

// Idempotent -- safe to call even if the tip's already marked seen.
export function markTipSeen(registry: RegistryLike, id: TutorialTipId): void {
  const seen = (registry.get('tutorialTipsSeen') as string[]) ?? [];
  if (seen.includes(id)) return;
  registry.set('tutorialTipsSeen', [...seen, id]);
}
