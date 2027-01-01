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
      "You pick one of two modes at the title screen before starting, each keeping its own separate save. Story Mode walks the road. Start at World 1, defeat each world's rival to open the next one, and meet guardians as you actually reach them. Superposition Mode is for players who want to wander freely, with everything open from the first minute. It begins where Story Mode ends, with all ten golems fallen and every pass open, and at the far end of World 10 you can stand any of them up again for a fight. Every guardian, transmutation, hybrid, and move is unlocked and every stat maxed out from the moment the save exists, and opponents draw from a flat, tier-scaled challenge instead of climbing world by world. Because the two saves are separate, you can keep a story run going and still go exploring whenever you feel like it.",
  },
  settings: {
    title: 'Settings',
    unlock: { kind: 'always' },
    body:
      "The Lab's Settings station sorts its knobs into four groups you switch between at the top of the panel. Under Gameplay, Difficulty scales every stat your opponents get, from an easier B.Sc. tier through the tuned M.Sc. default to a much tougher Ph.D. tier, and it applies starting with your very next battle, so it is meant to be adjusted mid playthrough rather than picked once. Enemy Density controls how many wild encounters the next map you generate will have, and World Size makes that map Nano, Meso or Macro, the same world laid out three times as wide and three times as far at the top end. Under Story, Story Screens and Tutorial Tips decide whether the world lore, the rival taunts and popups like this one stop you as you play, and Text Length picks how much those screens, the popups, the guardians' own panels, the blurb after a battle and the Moves station say, Brief in about a third of the words or Detailed in full, while the Story, Tutorial and Qumatex stations show the full text either way. Turn Story Screens or Tutorial Tips off and nothing is lost, since everything it would have shown still fills in at the Lab's Story and Tutorial stations, waiting for you there. Under Presentation, Text Size applies to every menu and dialogue from the moment you pick it, Language changes the language of the whole game, Full Screen fills the whole screen with the game where your browser offers it, and Touch Controls puts arrows for walking on screen, on by default when you are playing on a touchscreen. Under Sound, Music Style picks the soundtrack, Classic or Modern, or mutes it, and Music Volume and Effects Volume set how loud the music and the sounds of the game are, each on its own.",
  },
  controls: {
    title: 'Walking the Path',
    unlock: { kind: 'tip' },
    body:
      "Use the arrow keys to move. Up/Down step forward and back, Left/Right step sideways. The road stands a step above the land beside it, and you cannot leave it. Watch where it goes, since it winds and divides, and holding one direction will not take you across. Press Enter on the road, or click the Lab line in the bottom right corner, to return to the Lab, where Qumatex, your moves and stats, the story so far, the tutorial and the settings all live as stations (abilities join them once you have one), and every guardian you have met stands in the room to be clicked. The Settings station is also where the music is set to Classic, Modern or Mute, and how loud everything plays. In a question, in a fight, with a guardian and in the Lab, the arrows move a light over what you can choose, and Space or Enter takes it.",
  },
  encounter: {
    title: 'Wild Encounters',
    unlock: { kind: 'tip' },
    body:
      'Walking into a wild quantum material opens a dialogue. It asks a short physics question. Answer correctly for a power boost this battle, wrong for a penalty, or choose "Let me pass" to skip the fight with no consequence either way.',
  },
  battle: {
    title: 'Battles',
    unlock: { kind: 'tip' },
    body:
      'Battles are turn-based. Whichever side has higher Momentum swings first each round, and swings more than once if it is fast enough. Pick a move from the panel on the right for each swing you get, and watch the Turns row to see how many are left. Every attack is a real quasiparticle, and a defender with no natural way to host it takes double damage.',
  },
  qumatessence: {
    title: 'Qumatessence',
    unlock: { kind: 'tip' },
    body:
      'You earn qumatessence by winning battles and by finding the small clouds of it that usually hang at the end of a side path. The guardians take it for new moves and sharper stats. A lost fight takes as much as a win would have given, never more than you hold. A golem at the pass counts double.',
  },
  guardian: {
    title: 'Guardians',
    unlock: { kind: 'tip' },
    body:
      "Each world's guardian waits about halfway along the road. Noether teaches moves and raises your stats, Bloch teleports you between worlds you've visited, and Dresselhaus lets you transmute into any material you've defeated. Once met, a guardian stands in the Lab. Press them there to reopen their panel any time.",
  },
  goal: {
    title: 'Reaching the Goal',
    unlock: { kind: 'tip' },
    body:
      "Every world narrows into a pass at its far end, and a gigantic golem stands in it, your rival in this world, holding the way. You can shop with that world's guardian first, but nothing happens just by walking up. Step to the mouth of the pass and press Space, or click the prompt that appears, to challenge it. The fight is worth double the qumatessence, won or lost. Win, and the pass clears. The next world shows through the gap, a board names it, and taking the prompt there again carries you across.",
  },
  teleport: {
    title: 'Teleportation',
    unlock: { kind: 'guardian', ids: ['bloch'] },
    body:
      "Bloch (World 2) instantly folds you to any world you've already visited, as pure travel with no new power gained. You reach him halfway along the road, and once you've met him you can press his avatar in the Lab to reopen his panel any time. Each destination costs qumatessence to unlock the first time you travel there, and every later trip to that same world is free.",
  },
  transmutation: {
    title: 'Transmutation',
    unlock: { kind: 'guardian', ids: ['dresselhaus'] },
    body:
      "Dresselhaus (World 3) lets you rebuild yourself into any other quantum material you've already defeated, taking on its structure and its quasiparticle physics for as long as you wear it. Your moves stay the ones you've learned. The new form decides which of them it can carry, and switching back brings the rest back. Your HP still comes from the world you're in, not from which form you're wearing. Each crystal costs qumatessence to unlock the first time you become it, and switching back and forth after that is free. Silicon, the form you start in, is always on her list and never costs anything.",
  },
  analyticMoves: {
    title: 'Analytic Moves',
    unlock: { kind: 'guardian', ids: ['landau'] },
    body:
      'Landau (World 4) teaches two quiz-gated Analytic moves, each carrying whichever quasiparticle your current form can host. Learning one costs qumatessence once, and retuning it to another quasiparticle that your form can host is free any time you revisit him. In battle, an Analytic move asks a single physics question before it lands. Answer right and the hit lands twice as hard, wrong and it lands at half strength.',
  },
  hybridFusion: {
    title: 'Hybrid Fusion',
    unlock: { kind: 'guardian', ids: ['majorana'] },
    body:
      "Majorana (World 5) fuses two quantum materials you've already defeated into a genuinely new hybrid material, and you become it the moment you fuse. Not every pairing fuses into something real, so browse by result to see which hybrids your current roster of defeated crystals can actually reach. Each hybrid result costs qumatessence to unlock the first time you fuse into it, and every later fusion into that same result is free. Every hybrid also carries Hybrid Aura, a passive built into the form itself. Your hits land 30% harder and every hit you take is softened by 30% for as long as you wear it. It takes no slot, is never set aside, and is listed at the Lab's Abilities station.",
  },
  hostDoping: {
    title: 'Doping In an Impurity',
    listLabel: 'Doping In',
    unlock: { kind: 'guardian', ids: ['anderson'] },
    body:
      "Anderson (World 6) lets you dope in a quantum material you've defeated as an impurity, without becoming it. Browsing impurities costs nothing. Committing to one opens a second step, where you learn one specific move from that impurity's own moveset, or dope it in without a new move. The first move from each impurity costs qumatessence and every later one from that same impurity is free. Doping in without a new move is free. It is offered when the impurity opens a channel that you lack, or when you have already paid for it, and it opens that impurity's channels to the moves you already know. Only one impurity is doped in at a time. Swapping to a different one doesn't erase a move you've already learned, it just changes which moves besides your own form's are currently usable.",
  },
  moveLeveling: {
    title: "Feynman's Move Leveling",
    listLabel: 'Move Leveling',
    unlock: { kind: 'guardian', ids: ['feynman'] },
    body:
      "Feynman (World 7) can level up any move you've learned that your current crystal can use (its own form's moves, plus any your Anderson impurity opens), whichever guardian taught it, through three levels (Double, Triple, and Infinite), each hitting harder than the last. Picking a move only shows it. Starting an attempt spends qumatessence immediately, win or lose, then opens a streak of physics questions. Answer every one right in a row and the move levels up for good. Miss a single one and the attempt is lost, though the move stays exactly as strong as before. Each level asks for a longer correct streak than the one before it.",
  },
  statusEffects: {
    title: "Kondo's Clouds",
    unlock: { kind: 'guardian', ids: ['kondo'] },
    body:
      "Kondo (World 8) teaches five clouds that you raise around yourself, each usable from any form since they aren't tied to a quasiparticle at all. Casting one costs a swing like any move, and the cloud works from that moment and for three more rounds, until your last swing in the third. Three of them screen one thing only. Spin Screening halves incoming attacks carried by a quasiparticle with spin, Charge Screening halves the ones that mobile charge can screen, plasmons and electric dipoles among them, and Symmetry Cloud halves the modes of a broken symmetry, phonons and magnons among them. Anything the cloud does not screen still hits you in full. Restoring Cloud screens nothing but heals you when cast and in each of its rounds, and Anomalous Cloud pushes your chance rolls (critical hits, damage rolls, Franklin's Full Reflection) toward their best outcome. Only one can be active in battle at a time (switch which by revisiting Kondo), and a pill under your HP bar shows the cloud and how many rounds it has left.",
  },
  passives: {
    title: 'Passive Abilities',
    unlock: { kind: 'guardian', ids: ['franklin'] },
    body:
      "Franklin (World 9) teaches passive abilities instead of moves. Once bought, a passive isn't chosen from the move menu, it's simply active for a whole battle, working automatically in the background. Buy as many as you like, but a passive only runs while it has room. Franklin sells your crystal up to three passive slots, one at a time and each dearer than the last, and every passive takes one or all three of them, shown as diamonds beside its name. Switch which ones are active by revisiting Franklin, or check your current loadout any time from the Lab's Abilities station. A hybrid crystal also carries one passive of its own, Hybrid Aura, built into the form itself. It takes no slot, is never set aside, and is listed at the Abilities station like any other.",
  },
  ultimateMoves: {
    title: 'Ultimate Moves',
    unlock: { kind: 'guardian', ids: ['sklodowskaCurie'] },
    body:
      "Skłodowska-Curie (World 10) teaches two quiz-gated Ultimate moves, far stronger than anything else in the game and priced per quasiparticle. For each move, picking a quasiparticle your form can host costs a large sum of qumatessence the first time, and also puts the move in your battle menu. Retuning to a quasiparticle you've already paid for is free. In battle an Ultimate move asks three physics questions in a row. All correct gives its full force, but miss one and that swing does nothing.",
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
    'Arrow keys walk, Up/Down forward and back, Left/Right sideways. Only the road can be walked, and it stands a step above the land beside it. Press Enter, or click the Lab line, to return to the Lab. With a question, an attack or a guardian and in the Lab, the arrows move a light and Space takes what is lit.',
  encounter: 'A wild material\'s quiz boosts you if right, weakens you if wrong. "Let me pass" skips the fight.',
  battle:
    'Higher Momentum swings first, sometimes more than once. Pick a move per swing. A defender that cannot host its quasiparticle takes double damage.',
  qumatessence: 'Wins and small clouds along the way give qumatessence, for moves and stats. A lost fight takes as much as a win gives.',
  guardian: "Each world's guardian offers something of their own for qumatessence. Once met, they wait in the Lab.",
  goal: "A rival holds the pass at each world's far end. At the mouth of the pass, press Space or click the prompt to challenge it, for double the qumatessence, won or lost. Once it falls, do the same to cross.",
};

// Both bodies of the topics that name a key, for a phone or a tablet with the
// walking arrows on screen (data/settings.ts's `fingerWalks`). The ones above name
// the keys and the mouse, and stand on every computer. One with the arrows up, such
// as a laptop with a touchscreen, adds the paragraph `beside` to them.
export const TUTORIAL_TIP_FINGER: Partial<Record<TutorialTipId, { body: string; brief: string; beside?: string }>> = {
  controls: {
    body:
      "Four arrows sit in the bottom left corner of the world. Hold one and you walk, forward, back or sideways, and slide your thumb onto another one to turn. The road stands a step above the land beside it, and you cannot leave it. Watch where it goes, since it winds and divides, and holding one direction will not take you across. Tap the Lab line in the bottom right corner to return to the Lab, where Qumatex, your moves and stats, the story so far, the tutorial and the settings all live as stations (abilities join them once you have one), and every guardian you have met stands in the room to be tapped. The Settings station is also where the music is set to Classic, Modern or Mute, and how loud everything plays.",
    brief:
      'The arrows in the bottom left corner walk. Only the road can be walked, and it stands a step above the land beside it. Tap the Lab line in the bottom right corner to return to the Lab.',
    beside: 'The arrows in the bottom left corner walk too, with a finger or with the mouse.',
  },
  goal: {
    body:
      "Every world narrows into a pass at its far end, and a gigantic golem stands in it, your rival in this world, holding the way. You can shop with that world's guardian first, but nothing happens just by walking up. Step to the mouth of the pass and tap the prompt that appears to challenge it. The fight is worth double the qumatessence, won or lost. Win, and the pass clears. The next world shows through the gap, a board names it, and tapping the prompt there again carries you across.",
    brief:
      "A rival holds the pass at each world's far end. At the mouth of the pass, tap the prompt to challenge it, for double the qumatessence, won or lost. Once it falls, do the same to cross.",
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
