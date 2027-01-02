import type { StoryLength } from './settings';

// The premise at chapter length, what the Lab's Story station opens on
// (data/storyLog.ts). The Lab's own welcome popup (data/tutorial.ts's `lab`)
// says the same in a sentence or two and then turns to where things are, so
// it is that popup, read or skipped, that marks this chapter reached.
export const PREMISE =
  'It began with small and cold things. A magnet that could not say which way was north. An edge where the current lost its way. A glacier that forgot, overnight, what it had agreed on. Everybody calls it the Decoherence, and nobody knows what it is.\n\nYou are a quantum material too, made of the same matter as all of them. Ten worlds lie ahead, each one built on real quantum physics. A surveyor went first, and she pinned her notes at the gates. Follow her. Learn each world, and hold it steady.';

// The narrator's liberation beat per world, shown right after that world's
// rival is beaten and before OverworldScene.advanceToWorld moves the player
// on (OverworldScene.crossPass): first the golem's release observed as a
// physical fact in that world's own physics vocabulary (its disorder
// anneals and the freed material rejoins its world), then a
// line of connective tissue looking forward -- the bridge between the intro
// (data/tutorial.ts's first page) and the ending
// (OverworldScene.showFinalePanel), so the Decoherence plot is more than a
// line at the very start and the very end. The narrator is the only voice
// that speaks here: no post-battle golem dialogue surface exists, because a
// golem that understood or gave thanks would break WORLDS.md's "the golem
// never learns what it is." The release never relights anything either --
// the lost light is cost already paid, and stays paid. Keyed by the world
// just beaten, not the one being entered.
export const STORY_BEATS: Partial<Record<number, string>> = {
  1: 'A crack runs through the silicon, and it is the good kind. Boundaries dissolve, grain turns to meet grain, and a thousand choices settle into one. What lies down in the grass is plain silicon again, whole and at home, and the two branches keep their choice. Ahead the wood thins out into sand, and on the sand stand palms, all in line. The Decoherence is in there already. The third palm does not stand quite in its place.',
  2: 'The glass between the grains crystallizes, cell after cell falls into step, and a wave runs through the whole of it and out the other side. It is one lattice now. It goes back to the sand it came from, and the grove keeps its beat. Past the last palms the ground breaks off. Two colors of dead rock lie below, and between them runs a bright ledge, just wide enough if you do not look down.',
  3: 'The tarnish clears, and the light along its edges takes a step. Then another. The magnetic flaws are gone, spin is locked to direction again, and the current walks around every hole that is left. The seam holds, and the bismuth telluride goes home to its ledges. There is thunder ahead. Down there the land lies under water, and the storm above it has never moved on. The road goes straight in.',
  4: 'Sheet by sheet the dark layers line up. One channel closes its loop along the edge, and the crystal carries a whole number again, whatever you throw at it. It wades back into the flood, and the orbits close. The rain grows thin, because it is turning into snow. Beyond the last shore lies a glacier where a current, once started, never stops. They say something hides there in two halves.',
  5: 'The weak links fuse, one after another, with a sound like a lake freezing over. There is no treaty between the pieces now, because there are no pieces. One wave fills the crystal, and it slides back under the floes. The two halves drift apart and keep their secret. Behind the last ridge a pale light lies over dark water, and you can hear a sea. Its waves are made of spin, and fewer arrive every night.',
  6: 'Grain grows into grain, and the grinding stops. The first wave in an age walks into the iron and comes out on the other side in one piece. It is one magnet again, and the sea takes it back. Where the beach ends, the rock turns gold and falls away into a canyon. Pillars stand in it, and bridges that nobody built. Enjoy the sun down there. It stands low.',
  7: 'The cracks in the green stone close, and the state that no piece was holding lies across all the pieces at once. It is whole because it lives nowhere in particular. It becomes part of the canyon again, and the arches hold. The sun touches the rim and goes under. Below you the rock runs down to dark water. Something falls into it, very small, and two rings run out.',
  8: 'Fault by fault, the brown sheets slide back into place. Your last blow comes apart in it, and this time the halves keep going, through the whole crystal and out over the lake. The water resonates, every pairing at once and none of them chosen. Far behind the reeds the sky is red, and it is not morning. The ground is burning there, full of holes. A thin line of frost runs straight up to it.',
  9: 'The vacancies fill one by one, and their lights go out. That is good news, because each was a small prison. The states walk free across the crystal. Whatever its name was, it is whole again and at home at the foot of the volcano. The lava does not cool. The road goes on into violet dark, and the ground ahead is arranging itself into something you would like. It looks a little like every place you have been.',
};

// The Brief version of each beat above, roughly a third its length, read
// when the Settings station's Text Length row is on Brief. It keeps the
// beat's two moves, the release observed as physics and the look forward, and
// gives up the rest.
export const STORY_BEATS_BRIEF: Partial<Record<number, string>> = {
  1: "The silicon's boundaries dissolve, and a thousand choices settle into one. Ahead stand palms, all in line. The Decoherence is in there already, and one of them is out of place.",
  2: 'The glass crystallizes, and a wave runs through the whole quartz again. Past the last palms the ground breaks off into dead rock and bright ledges.',
  3: 'The magnetic flaws heal, and the current walks around every hole again. Ahead there is thunder, over land that lies under water. The road goes in.',
  4: 'Layer by layer it lines up, and its edge closes on a whole number. The rain turns into snow. Beyond lies a glacier without resistance.',
  5: 'The weak links fuse, and one wave fills the black crystal. Behind the last ridge you hear a sea. Its waves are made of spin.',
  6: 'Grain grows into grain, and a wave crosses the iron in one piece. Ahead the rock turns gold, in a low sun.',
  7: 'The cracks close, and the state no piece was holding lies across all the pieces. Below is dark water. Something falls in, and two rings run out.',
  8: 'The faults heal, and the halves cross the whole crystal. Behind the reeds the sky is red, and a thin line of frost runs toward it.',
  9: 'The vacancies fill one by one, and the states walk free. Ahead, the ground arranges itself into something you would like.',
};

// One line of world-specific flavor shown on the goal-tile banner
// (OverworldScene's `goalText`) once a world's far edge is reached, in
// place of a single generic line repeated across all ten worlds. Falls back
// to that generic line for a world with no entry here.
export const WORLD_GOAL_TEXT: Partial<Record<number, string>> = {
  1: 'You reached the far edge of the fields. The branches still hold.',
  2: 'You reached the end of the grove. The palms go on without you, and the pattern still repeats.',
  3: 'You reached the last ledge. The seam still runs, unbroken.',
  4: 'You reached the last fork of the flats. One orbit still closes.',
  5: 'You reached the far ice. The phase still holds.',
  6: 'You reached the end of the coast. The last swell still moves.',
  7: 'You reached the end of the canyon. The last arch still holds.',
  8: 'You reached the far shore. A few pairs are still undecided.',
  9: 'You reached the foot of the volcano. One missing atom still tells the truth.',
  10: "You reached the far edge of the shape it copied from you. It already knows you're here.",
};

// The goal-tile line for a world whose own line stops being true once its
// rival has fallen, shown in WORLD_GOAL_TEXT's place from then on. Worlds 1-9
// carry none: what their line says still holds after the fight. World 10's
// speaks of the Adapted as present, and what the banner captions once it has
// fallen is the open place behind the pass, with the map of every world in it
// (WORLDS.md section 4).
export const WORLD_GOAL_TEXT_FALLEN: Partial<Record<number, string>> = {
  10: 'You reached the end of the road. Every world lies ahead on one map, and nothing is watching.',
};

export function worldGoalTextFor(world: number, rivalFallen: boolean): string | undefined {
  return (rivalFallen ? WORLD_GOAL_TEXT_FALLEN[world] : undefined) ?? WORLD_GOAL_TEXT[world];
}

// The arc's closing screen, shown by OverworldScene.showFinalePanel each time
// the player studies the map that lies at the end of the last world's road, once
// its rival has fallen. It is read standing beside that map, so it speaks from
// there: the view the Adapted had of what it trained on, what stays learned, and what nothing is measuring anymore. Kept here
// beside the beats rather than inline in that panel so the Lab's Story
// station (data/storyLog.ts) can close its own chronological reading with the
// same words the ending itself uses.
export const FINALE_TITLE = 'The Decoherence is stabilized.';

export const FINALE_BODY =
  'The road ends at a map of every world, and it is small enough to walk around. This is how it saw you, from above and all at once. What it learned stays learned. But a record holds only what was measured, and nothing is measuring now.\n\nThe branches hold. The ledges glow. The materials that held the passes are home. On its beach runs a thin line of frost, and something is writing in the sand. You still have the notebook. One page is empty, and it is yours.';

// The ending at Brief length, the same beats as FINALE_BODY in a bit over a
// third of the words.
export const FINALE_BODY_BRIEF =
  "Every world lies on one map, small enough to walk around. Nothing measures now. On its beach runs a line of frost. You still have the surveyor's notebook, with one empty page.";

// The after-story: what is read at the map in place of the ending once all ten
// rivals have fallen in a later epoch (data/balance.ts's Epoch; shown by
// OverworldScene.showFinalePanel, re-read at the Lab's Story station). Keyed
// by the epoch just cleared, and each one tells something the one before it
// did not. Epoch 2's: the Adapted did not choose what to learn, it was
// pointed, and whatever pointed it is still out over the sea behind the map. Epoch 3's:
// what that is and what it wanted -- something that computes in
// superposition, which is why it could never measure the player itself and
// set something else to do the looking, and which has been waiting for a
// material whose coherence survives everything sent against it. It is heard
// once per screen and never named, never drawn and never looks at the
// player: a machine of that kind cannot afford to observe what it means to
// keep coherent. The golems stay what they were, the Adapted's leavings
// (WORLDS.md section 6); its instrument was the Adapted, not them. Nothing
// here undoes the ending -- the Decoherence stopping is not the light coming
// back.
export interface AfterStory {
  title: string;
  body: string;
}

export const AFTER_STORY: Record<2 | 3, AfterStory> = {
  2: {
    title: 'The Decoherence has stopped.',
    body:
      'Every pass stands open a second time, and nothing gathers in the dark. The Decoherence has stopped, and you could go home. But The Adapted never chose what to look at. Something chose for it. It was pointed at these worlds, and then at you, and whatever pointed it is on no map. Over the sea behind the map the dark has changed. Nothing in it looks at you. Something in it takes great care not to. A voice comes from very far away.\n\n"Again. Once more, and we will understand."',
  },
  3: {
    title: 'You are finally ready.',
    body:
      'Three times over the road, and nothing forms again. The dark over the sea still does not look at you, and now you know why. The record and the smoke never asked the question. They were how it was asked. The one who asked computes in superposition, and such a computation ends the moment it is read too soon. So it could not measure you itself.\n\n"Three epochs. All the noise sent against you, and you are still in superposition. I have gates to run. You are finally ready."',
  },
};

// The Brief versions, the same reveal each in about a third of the words.
export const AFTER_STORY_BRIEF: Record<2 | 3, AfterStory> = {
  2: {
    title: 'The Decoherence has stopped.',
    body:
      'Every pass is open again, and the Decoherence has stopped. But something pointed The Adapted at you, and in the dark over the sea it takes care not to look.\n\n"Again. Once more, and we will understand."',
  },
  3: {
    title: 'You are finally ready.',
    body:
      'The one who asked computes in superposition, so it could not measure you itself. The record and the smoke were how it asked.\n\n"Three epochs, and you are still in superposition. You are finally ready."',
  },
};

export function afterStoryFor(epoch: 2 | 3, length: StoryLength): AfterStory {
  return length === 'brief' ? AFTER_STORY_BRIEF[epoch] : AFTER_STORY[epoch];
}

// What the last opponent of a road says before the fight, in the arena itself
// (scenes/battle/meeting.ts). The player answers on the button under each line, and
// the last button begins the fight.
export interface Meeting {
  lines: { says: string; reply: string }[];
}

// The Adapted, met at the pass once its first words have been read there. The third and
// fourth line are the end of its taunt (data/worldLore.ts), which the Story station
// keeps. It speaks of the road from World 1 to 9 as something that also learned on it.
export const ADAPTED_MEETING: Meeting = {
  lines: [
    { says: 'You walked the whole road to me. I counted every step.', reply: 'I never saw you.' },
    { says: 'Nobody looks up while they are learning. In the fields you struck before you thought. On the ice you had begun to wait.', reply: 'I was learning.' },
    { says: 'So was I, from you. Every move you ever landed, I have already survived once. Trying harder is how you built me.', reply: 'Then I will try something new.' },
    { says: 'That is the one thing I do not have yet. Come closer. Teach me the rest.', reply: 'Battle!' },
  ],
};
// The same, when it was already met in this run since the game was opened.
export const ADAPTED_AGAIN: Meeting = {
  lines: [{ says: 'You again. I know our last fight by heart. Show me something that was not in it.', reply: 'Battle!' }],
};

// The two screens between World 10's three finale stages
// (BattleScene.advanceFinaleStage, DESIGN.md §6), each shown once the stage
// before it is brought to zero and before the next form stands: the narrator
// on what has just happened, then the new form's own line. Keyed by the
// stage about to begin. The Adapted speaks here where no golem ever does
// after falling (WORLDS.md §6) because it is not a golem and nothing has
// fallen -- a record does not anneal, it re-forms -- so this is the taunt's
// own surface carried into the fight, not a post-battle one. No light returns
// and nothing is freed on either screen. The stage-3 screen carries the
// arc's bridging line: the copy of the player is classical and always was
// (no-cloning); what is quantum is the environment that did the measuring,
// entangled with everything it consumed, and each round it answers as one
// of them -- a sample of that mixed state, not a copy of the player.
export interface FinaleStage {
  title: string;
  body: string;
  button: string;
}

export const FINALE_STAGES: Record<2 | 3, FinaleStage> = {
  2: {
    title: 'The Model of You',
    body:
      'The shape that bent around every blow goes still and comes apart, and nothing heals, because nothing was broken. It has stopped adapting because it has seen all of you there is. What steps out of the falling shards is no compound. It is a network in the exact shape of your crystal, every node lit in your color. It will not change again. A record has no reason to.\n\n"I have finished. This is you. Your phase, your quasiparticles, nothing you were lent. Just you, held exactly. And I will not change."',
    button: 'Face it',
  },
  3: {
    title: 'The Quantum Adapted',
    body:
      'The record breaks, and the pass fills with smoke that does not rise. The network still burns in it. To learn you, something had to measure you, and the measurer keeps what it measured. That was never a copy of you. It is everything that was ever measured here, entangled into one state, and you are in it. Ask it, and nobody knows beforehand what will answer.\n\n"The record was only where I kept you. I am what kept it. Whatever your lattice cannot carry, I throw. This is the last thing you teach me."',
    button: 'Battle!',
  },
};

// The Brief versions, each about a third of its Detailed sibling, keeping
// the same two beats: what just happened, then the new form's own line.
export const FINALE_STAGES_BRIEF: Record<2 | 3, FinaleStage> = {
  2: {
    title: 'The Model of You',
    body:
      'The form comes apart, and nothing anneals. What steps out is a network in the exact shape of your crystal.\n\n"I have finished. This is you, held exactly. And I will not change."',
    button: 'Face it',
  },
  3: {
    title: 'The Quantum Adapted',
    body:
      'The record breaks, and the pass fills with smoke. What measured you was never a copy of you. It is everything that was ever measured here, entangled into one state.\n\n"The record was where I kept you. I am what kept it."',
    button: 'Battle!',
  },
};

// The end-of-battle summary once the third stage falls, in place of the
// compound-keyed greeting and Materialdex blurb every other win shows: the
// last form was a sample of the environment, and a blurb about whichever
// compound it happened to be answering as would say the wrong thing about
// what was just beaten. Written twice like every other finale text.
export const FINALE_VICTORY_LINE =
  'The smoke thins and does not form again. The sparks run out of links to cross, the network goes dark node by node, and the last color left in it is your own. Nothing anneals here, because nothing here was ever a crystal. But nothing is answering anymore, either.';

export const FINALE_VICTORY_LINE_BRIEF =
  'The smoke thins and does not form again. The network goes dark, its last color yours. Nothing anneals, and nothing answers.';

// The end-of-battle summary when the player falls to the second or third
// stage, in place of a compound's defeat line and blurb: neither form is a
// compound, and the finale starts again from its first form on the next
// attempt, which this says in the narrator's voice. A fall to the first stage
// keeps the compound-keyed line, for whichever real compound the Adapted was
// wearing when it landed the blow.
export const FINALE_DEFEAT_LINE =
  'It has you again. What you tried is in the record now, with everything else, and the pass holds. Nothing here anneals and nothing here is freed. Walk back in, start from the first form, and bring it something it has not seen.';

export const FINALE_DEFEAT_LINE_BRIEF =
  'It has you again. Walk back in, from the first form, with something it has not seen.';

export function finaleDefeatLineFor(length: StoryLength): string {
  return length === 'brief' ? FINALE_DEFEAT_LINE_BRIEF : FINALE_DEFEAT_LINE;
}

export function finaleStageFor(stage: 2 | 3, length: StoryLength): FinaleStage {
  return length === 'brief' ? FINALE_STAGES_BRIEF[stage] : FINALE_STAGES[stage];
}

export function finaleVictoryLineFor(length: StoryLength): string {
  return length === 'brief' ? FINALE_VICTORY_LINE_BRIEF : FINALE_VICTORY_LINE;
}

// The text a story screen reads, picked by the Text Length setting, falling
// back to the Detailed text when no Brief one exists.
export function storyBeatFor(world: number, length: StoryLength): string | undefined {
  return (length === 'brief' ? STORY_BEATS_BRIEF[world] : undefined) ?? STORY_BEATS[world];
}

// Minimal structural type (mirrors data/worldLore.ts's RegistryLike) so this
// stays a plain data module.
interface RegistryLike {
  get: (key: string) => unknown;
  set: (key: string, value: unknown) => void;
}

// Whether a world's release beat has been told, once per save
// (`storyBeatsSeen`), the same shape as data/worldLore.ts's hasSeenWorldLore.
export function hasSeenStoryBeat(registry: RegistryLike, world: number): boolean {
  return ((registry.get('storyBeatsSeen') as number[]) ?? []).includes(world);
}

export function markStoryBeatSeen(registry: RegistryLike, world: number): void {
  if (hasSeenStoryBeat(registry, world)) return;
  registry.set('storyBeatsSeen', [...((registry.get('storyBeatsSeen') as number[]) ?? []), world]);
}

export function finaleBodyFor(length: StoryLength): string {
  return length === 'brief' ? FINALE_BODY_BRIEF : FINALE_BODY;
}
