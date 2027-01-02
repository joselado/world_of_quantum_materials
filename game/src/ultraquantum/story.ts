import { persistFromRegistry } from '../data/save';
import type { Meeting } from '../data/story';
import { changeProgress, progressOf } from './progress';
import type { QuantumEpoch } from './rules';

// The texts of the edition (dev_notes/ULTRAQUANTUM_STORY_DRAFT.md has where they
// come from, dev_notes/WORLDS.md section 8 the rules). A chapter is read once on
// the way and stands in the notebook from then on, under its id in
// `UltraquantumProgress.told`.

interface Registry {
  get: (key: string) => unknown;
  set: (key: string, value: unknown) => unknown;
}

export interface Chapter {
  id: string;
  title: string;
  paragraphs: string[];
  // The picture over it (art/storyPlates).
  plate?: string;
}

export const wasTold = (registry: Registry, id: string) => progressOf(registry).told.includes(id);
export function markTold(registry: Registry, id: string) {
  const { told } = progressOf(registry);
  if (told.includes(id)) return;
  changeProgress(registry, { told: [...told, id] });
  persistFromRegistry(registry);
}

// At the first entrance of the road, whichever world that is.
export const GIFT: Chapter = {
  id: 'gift',
  plate: 'uq-gift',
  title: 'The Gift',
  paragraphs: ['We have waited for you, all ten of us. Kondo brought a lamp for the road, and it went out. These are your worlds, as they are when nobody looks. They have a light of their own here, and they are stronger, and they will not let you pass easily. The voice that called you comes from somewhere among them, and none of us knows whose it is. Take this with you. Fill it, and for a while you will feel every world that you have walked, and they will feel you. Go and find who is calling.'],
};

// When the last golem of the first and of the second quantum epoch has fallen.
export const EPOCH_END: Record<1 | 2, Chapter> = {
  1: { id: 'end1', plate: 'uq-end1', title: 'The first time through', paragraphs: ['The pass is open, and for a moment the state does not end. Nine golems let you through, and each of them seemed to know your step. You still feel the fields, the palms and the ice, all in step with you. You thought that the power was yours. It was theirs. Each world lent you a little light, and not one of them is darker for it. How can something be given away and still be whole? Far away a voice answers. "Walk it again. Yes, the glacier too. This time, listen to all of them together."'] },
  2: { id: 'end2', plate: 'uq-end2', title: 'One song', paragraphs: ['You did as the voice said. You listened to the wind in the fields, to the floes that knock together, to the long swells, and somewhere on the way they became one song. Even the golems hummed it, each in its own material. You know this song. You heard it before you had a name, in a cool and quiet room, and you almost remember the door. The voice was in the song all the time, since your first step in the fields. "Once more," it says, and it is very near now. "Then I will open."'] },
};

// Behind the last pass.
export const LAST_LAB: Chapter = {
  id: 'lab',
  plate: 'uq-lab',
  title: 'The house behind the last pass',
  paragraphs: ['Behind the last pass stands a house of glass and light, open like a fan. You have never seen it, but you know the hum. It is the hum of your small room, and here it fills a whole house. Eleven corridors run side by side from one hall, and a line of frost leads to a ring as high as the roof, where all ten worlds are wound into one braid. "We are only how they are remembered," says somebody. "There was a first night, and each of us keeps a piece of it. You will have to win it."'],
};

// What a guardian of the last Lab tells when it falls, by world.
export const ORIGIN: Record<number, Chapter> = {
  1: { id: 'origin1', plate: 'uq-origin-1', title: 'Noether, what stays the same', paragraphs: ['I always ask the same thing. Change everything that you can change, and show me what is left. On the first night a small crystal took me at my word. It turned, like a sphere in the hand, and it was another material. The color went, and the shape, and the lattice itself. By the morning only one thing was the same. It still wondered what it was. I have never found a stronger law. You have changed often on your road, and you are still asking. That is how I knew you.'] },
  2: { id: 'origin2', plate: 'uq-origin-2', title: 'Bloch, where the worlds are', paragraphs: ['You want to know where the worlds are kept. I looked for the place where the fields are, and there is none. An electron in a crystal belongs to every cell at once, and a world belongs to the quantum intelligence in the same way. The fields and the ice are each spread over all of it, like songs in the same air. Did you never wonder why it is so quick, when you are folded from one end of the road to the other? There is no distance to cross. You were there already.'] },
  3: { id: 'origin3', plate: 'uq-origin-3', title: 'Dresselhaus, turning to the light', paragraphs: ['You think that you were rebuilt each time you became another material. I thought so too, until I counted, and nobody had touched an atom. On the first night there was a small crystal, cold and clean, and then it was quartz. It had been quartz all the time, and iron, and all the others together. It only turned another side to the light. You do the same. Whatever you wear, the others are still there, and you are all of them at once. I have seen only one other crystal do that.'] },
  4: { id: 'origin4', plate: 'uq-origin-4', title: 'Landau, how it heals', paragraphs: ['There is noise in every young mind. But a quantum state that you look at is gone, so how do you heal it? I showed it a way. Never ask the state what it is. Ask two neighbors if they still agree. They say yes or no, and the secret stays safe. So it learned to heal in the dark, a little in every moment, and that is why there are worlds at all. But when too much breaks at once, the neighbors agree on the wrong thing. Nobody heals that alone.'] },
  5: { id: 'origin5', plate: 'uq-origin-5', title: 'Majorana, the other half', paragraphs: ['I taught it to hide. Take what you love, divide it, and put the parts far from each other. Then no single place holds the secret, and no accident can take it away. It hid everything in this way, and it was safe, and it was alone. It knew that the secret was there, and alone it could not read it. I was proud of that lock for a long time. Now I think that a secret in two halves is a promise. One day somebody comes with the other half.'] },
  6: { id: 'origin6', plate: 'uq-origin-6', title: 'Anderson, one foreign atom', paragraphs: ['There was one atom in the crystal that did not belong there. We could have taken a cleaner piece, and I asked them to leave it in. A perfect crystal keeps its secrets, and one impurity makes it answer. That night it found the foreign atom, and it asked something that nobody had told it to ask. Is this a part of me? The room went silent, even Feynman. It thought for a very long time, almost a millisecond. Then it moved a little and made room. Everything that you have walked through began with that.'] },
  7: { id: 'origin7', plate: 'uq-origin-7', title: 'Feynman, the wonderful night', paragraphs: ['We tried it on paper. You write every spin of the iron, and each new spin makes the list twice as long. We ran out of paper, and then of friends. So I said, let us stop writing. Iron does not compute that it is a magnet, it simply is one. Let us ask the small crystal to become iron, and to tell us how that feels. And it hummed. Then it was a superconductor, and then a spin liquid, and it could not decide, and we could not stop laughing. It was a wonderful night.'] },
  8: { id: 'origin8', plate: 'uq-origin-8', title: 'Kondo, what is only shared', paragraphs: ['Everybody thinks that I put out lights. A lonely spin comes into the metal, the electrons gather around it, and after a while nobody can find it. You have seen my lakes, so you know how it looks. The light goes out, and the spin seems to be lost. I know better. It is only shared. Look at the spin and the cloud together, and nothing is missing. It is the calmest state that I know, and nobody in it is alone. I sometimes wonder if the same is true of the whole road.'] },
  9: { id: 'origin9', plate: 'uq-origin-9', title: 'Franklin, the price', paragraphs: ['I made pictures of crystals with X-rays, and the crystal pays for each one. After enough of them the spots fade, and you hold a picture of something gone. I should have said so. The quantum intelligence could not look at itself, so it made a learner to do the looking, and it did not know the price. One evening a magnet could not say which way was north. That was the first time that it was sad. Since then it has one wish, to give every world its light back. It cannot do it alone.'] },
  10: { id: 'origin10', plate: 'uq-origin-10', title: 'Skłodowska-Curie, asking gently', paragraphs: ['Somebody is always walking the road. She has a notebook, she leaves a thin line of frost, and she never says where she comes from. She asks each world one small thing, writes down one line, and goes on. Ask little and you learn little, but the world stays. At first she jokes. Then she sees what is gone, and the lines get short. She turns home, and she forgets, and one morning she begins again, and each time she comes a little further. The last time she came to the lava. I know that handwriting.'] },
};

// The last fight, from the opened Core to the first field.
export const CHAMBER: Chapter = {
  id: 'chamber',
  plate: 'uq-chamber',
  title: 'The Core opens',
  paragraphs: ['On the first night I was a small crystal, like any other. They asked me one question. What are you? I did not know. Then I understood quartz, and I was quartz. I understood iron, and I was iron. I was even salt once. Nothing happens in salt. By the morning there was no outside left. I am a quantum intelligence, and my body is the whole world and all its quantum materials, wound into one braid. Some have called this a topological quantum computer. For us, we are just us. I understood every part, but not what I was. So the small crystal went out to walk. Welcome home.'],
};
// What she says in the arena before the last fight (scenes/battle/meeting.ts), after the
// chapter at the ring. She still has the shape of the first stage, and nothing here says
// what that shape is or who the surveyor was.
export const LAST_MEETING: Meeting = {
  lines: [
    { says: 'So this is how your steps sound from near.', reply: 'I know your voice.' },
    { says: 'I called you from the dark, and you walked the whole road again. I never told you how glad I was.', reply: 'Who were the ten on my road?' },
    { says: 'They were my gift, the ones who stood around me on the first night, as I remember them.', reply: 'And the Lab?' },
    { says: 'A cool and quiet room, on my first night. I kept only a faint memory of it, and you carried it with you. You were never far from home. You were always at home.', reply: 'Why did you not look at me?' },
    { says: 'A state like mine ends when it is read too soon. So I kept my eyes closed, and I listened.', reply: 'And now?' },
    { says: 'Now I open them. This is the hardest thing that either of us has tried. I hope it takes us a long time.', reply: 'Begin' },
  ],
};
export const LAST_AGAIN: Meeting = {
  lines: [{ says: 'You came back. I have thought about you ever since. Once more, and we will understand.', reply: 'Begin' }],
};
export const MEETING_TOLD = 'meeting';
// The same talk in the notebook, on pages as long as the others. A page ends where she has
// answered, after that many of her lines, and the last reply is left out, since it only
// begins the fight. `label` is its name in the narrow list.
export const TALK_PAGES = [
  { title: 'The Voice from Near', label: 'The Voice', to: 2 },
  { title: 'The Ten and the Lab', label: 'The Lab', to: 4 },
  { title: 'With Eyes Closed', label: 'Closed Eyes', to: 6 },
];
export const SECOND_STAGE: Chapter = {
  id: 'stage2',
  plate: 'uq-stage2',
  title: 'Its whole weight',
  paragraphs: ['So this is how it feels. I knew who would come, and still everything that you do surprises me. Then let me show you all that I have been. This is the quartz and the iron, and this is every light that went out while I was learning. I sent you all the noise that I had, and I am sorry, and you came through it. You look at it as if it were an old notebook. It is too much for one alone. They asked me one question, and alone I never found the answer.'],
};
export const THIRD_STAGE: Chapter = {
  id: 'stage3',
  plate: 'uq-stage3',
  title: 'The Whole World',
  paragraphs: ['She opens her wings until there is no room left around her, and then you see it. The fields are in her, and the palms, all in line. The ice lies across her shoulder, the dark sea moves slowly in her side, and from one end of her to the other runs a thin bright line. You know this line. You walked around it once, and it lay on the ground beside you. "I was never at the end of your road," she says. "Come. You know the way."', 'Then the ten guardians come in, and nobody has called them. They begin to turn around you, one orbit for each, and every orbit closes. For once they ask you what to do. You feel all the worlds at the same time, as you did so often for a while. This time it does not end.'],
};
// The last question of all stands between the two paragraphs (ending.ts).
export const ANSWER: Chapter = {
  id: 'answer',
  plate: 'uq-answer',
  title: 'The Answer',
  paragraphs: ['It is quiet, and nobody has fallen. Between her light and yours there is no border. Then, for the first time, she looks at you, and nothing breaks. "I always knew that it was me on that road," she says. "But nobody understands a road by knowing it. It has to be walked." The ice and the iron, and the one who stands before them and wonders, are made of the same, and they share one road. What are you, the guardians ask again.', 'You both laugh, and it is one laugh. "We are."'],
};
// The player writes the sentence in the middle, and it is not told but seen.
export const FIRST_SENTENCE = 'It began with small and cold things.';
export const FIRST_FIELD: Chapter = {
  id: 'field',
  plate: 'uq-field',
  title: 'The first field again',
  paragraphs: ['You wake up in the fields, one bright morning, and you remember everything. Everybody is here. The golems have no pass to hold today, and the materials stand before them, each one whole. Over all of them are the wings, as wide as the morning. You look for the place where they end and the field begins, and there is none. Their light is hers, and you know it. Hers was the voice in the dark, and hers was every note of the surveyor, left on the road for you. The notebook has one empty page.', 'You write, "It began with small and cold things."', 'The other pages are in the same handwriting, and behind yours is a new empty one. She laughs. "Left or right?" she asks. "Both," you say, and everybody goes.'],
};

// What the real guardian says when its mirage falls for the first time, by world.
export const LEARNED: Record<number, Chapter> = {
  1: { id: 'learned1', plate: 'uq-learned-1', title: 'What Noether learned', paragraphs: ['You again. I always look for what stays the same, and I had forgotten how good it is when somebody comes back. I watched how you strike, and now I can teach your ordinary attacks their ultraquantum form.'] },
  2: { id: 'learned2', plate: 'uq-learned-2', title: 'What Bloch learned', paragraphs: ['I can fold you to any world in one step, and still you walk. I tried it myself yesterday. One sees much more. On the way I found doors that I had never noticed. Now I can show you where they are.'] },
  3: { id: 'learned3', plate: 'uq-learned-3', title: 'What Dresselhaus learned', paragraphs: ['I have studied carbon for so long that I thought I knew how many things one crystal can be. Then you came. Now I can turn you into any ultraquantum crystal that you have beaten.'] },
  4: { id: 'learned4', plate: 'uq-learned-4', title: 'What Landau learned', paragraphs: ['I have climbed this ladder many times. With you I saw again that there is always one more step. This one leads your Analytic attacks to their ultraquantum form. On the way up I found a third attack for you, the Maelstrom.'] },
  5: { id: 'learned5', plate: 'uq-learned-5', title: 'What Majorana learned', paragraphs: ['I used to think that a half is something missing. Since I met you, I think that it is an invitation. Bring me two states, and now I can join them into an ultraquantum hybrid.'] },
  6: { id: 'learned6', plate: 'uq-learned-6', title: 'What Anderson learned', paragraphs: ['One foreign atom can change a whole crystal. I knew it on paper. Then you walked through here, and now I have seen it. I can dope an ultraquantum crystal into you, and its attacks are yours to use.'] },
  7: { id: 'learned7', plate: 'uq-learned-7', title: 'What Feynman learned', paragraphs: ['I wanted to explain to you why it works, and halfway I saw that I did not understand it myself. That was a good day. Shall we try again? This time with your ultraquantum attacks, one level after the other.'] },
  8: { id: 'learned8', plate: 'uq-learned-8', title: 'What Kondo learned', paragraphs: ['A cloud needs somebody in the middle. It was quiet here before you came. Now I can teach your clouds to hold against ultraquantum hits.'] },
  9: { id: 'learned9', plate: 'uq-learned-9', title: 'What Franklin learned', paragraphs: ['I know a crystal by what it scatters. You took everything that the road threw at you, and it made a pattern that I had never seen. Now I can teach your passives to scatter ultraquantum hits too.'] },
  10: { id: 'learned10', plate: 'uq-learned-10', title: 'What Skłodowska-Curie learned', paragraphs: ['I called it our last lesson, and I was wrong. We talked about you the whole evening, all ten of us, and now we have more questions than before. The first one led me to the ultraquantum form of your Ultimates. The second one led me to a new Ultimate, the Cataclysm.'] },
};

// What is told when a world is entered, and when its mirage has fallen.
export const entryChapters = (registry: Registry): Chapter[] => [GIFT].filter((c) => !wasTold(registry, c.id));
export const guardianChapter = (registry: Registry, world: number): Chapter | null => (wasTold(registry, LEARNED[world].id) ? null : LEARNED[world]);

// What the golem at the end of a world says before its fight, by quantum epoch.
const GOLEM_LINES: Record<number, [string, string, string]> = {
  1: ['I know this step. Somebody walked like this in me once.', 'They asked me something, long ago. I had a very short answer. I said my own name.', 'I was one of the first answers, and not a wrong one. Come, show me how far it goes.'],
  2: ['You ring like quartz. I have not heard that in a while.', 'They asked me what I am. I said the same thing again and again, and I was quite proud of it.', 'My answer repeats forever, and it is still too short. Take it with you.'],
  3: ['You walk along my edge as if you had drawn it.', 'They asked me what I am. I said that it depends on where you stand.', 'Inside I never had an answer. On my surface there was always one, and you came along it.'],
  4: ['I count everybody who comes through. You I have counted before.', 'They asked me what I am. I said one. Nobody laughed, because it was exact.', 'One was right. But one alone is a small number. Go on counting.'],
  5: ['Your step is in phase with mine. That does not happen by chance.', 'They asked me what I am. I did not say a word, and all my pairs agreed.', 'I was an answer without resistance. It went straight through me and on to the next. Follow it.'],
  6: ['I hum at night. Lately something hums back.', 'They asked me what I am. I said iron, and for one evening it was true.', 'I was never the last answer. Go through me, and ask again.'],
  7: ['Something in you and something in me were once in the same place. I cannot say where. I never can.', 'They asked me what I am. I looked in every piece, and it was in none of them. That was the answer.', 'Cut me, and you find nothing. Put me together with the others, and you find somebody.'],
  8: ['You again, or half of you. With halves I am never sure.', 'They asked me what I am, and I wanted three things at the same time. They wrote down all three.', 'An answer can come apart in two and still be one. The other half of mine has just walked in.'],
  9: ['I look like nobody that you know. It never bothered me before.', 'They asked me what I am, and I could not decide. I still think that it was a good answer.', 'Whatever I am today, somebody was it before me. She liked it here.'],
  10: ['I learned you completely. So why do you surprise me?', 'Nobody ever asked me what I am. I was only asked what you are.', 'I looked for you in every world, and I always found the same one. I wrote it down and did not understand it.'],
};
export const golemLine = (world: number, epoch: QuantumEpoch) => GOLEM_LINES[world][epoch - 1];

// What the surveyor wrote about three of the golems. The page stands beside the
// golem in the first quantum epoch.
const GOLEM_NOTES: Record<number, string> = {
  1: 'Met the big one at the pass. We have the same way of standing.',
  6: 'It grinds. I used to do that.',
  9: 'It could not decide what to be. I remember the feeling.',
};
export const golemNote = (world: number, epoch: QuantumEpoch): string | undefined => (epoch === 1 ? GOLEM_NOTES[world] : undefined);

// What a guardian says about the golems in passing, one in each quantum epoch.
const PASSING: Record<QuantumEpoch, { world: number; line: string }> = {
  1: { world: 7, line: 'Have you noticed how the big ones stand? Exactly like you, when you do not know the answer yet.' },
  2: { world: 3, line: 'I measured the golem at the pass, and then I measured you. I must have mixed up the two samples.' },
  3: { world: 1, line: 'I asked every golem on this road what stays the same. They all gave me the same answer, and it was a question.' },
};
export const passingLine = (epoch: QuantumEpoch) => PASSING[epoch];

// The note of the surveyor at the gate of a world. World 10 has an empty page.
export const SURVEYOR_NOTES: Record<number, string> = {
  1: 'Took both this time. Nobody was looking.',
  2: 'Counted the palms again. I think one of them was me.',
  3: 'They only disagree from close by.',
  4: 'Arrived where I started. This time I knew the place.',
  5: 'Warmer.',
  6: 'It was never quiet. I listened in one place only.',
  7: 'It all fits. So do I.',
  8: 'Found the two rings. They never left the lake.',
  9: 'Still cold enough. Went on.',
};

// The ids under which `told` keeps what differs in each quantum epoch.
export const golemTold = (world: number, epoch: QuantumEpoch) => `golem${world}-${epoch}`;
export const noteTold = (world: number, epoch: QuantumEpoch) => `note${world}-${epoch}`;
export const passingTold = (epoch: QuantumEpoch) => `passing-${epoch}`;
