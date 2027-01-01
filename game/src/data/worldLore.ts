import type { StoryLength } from './settings';

// Per-world narrative content: a 2-page history/lore screen shown once per
// save the first time the player enters that world, and the 2-part taunt
// that world's rival delivers in OverworldScene.showRivalEncounter before
// the fight. Both are Decoherence-arc content -- unlike data/story.ts's
// one-line beats (shown after a rival is beaten, connective tissue between
// worlds), this is keyed by the world being entered/its own rival, and
// explains how the Decoherence specifically manifests in that world's own
// physics rather than gesturing at it generically. Kept as plain data, same
// "one small file per content kind" convention as story.ts/tutorial.ts, so
// the copy can be edited without touching panel/paging/trigger code.
export interface WorldLore {
  page1: string;
  page2: string;
}

export interface RivalTaunt {
  part1: string;
  part2: string;
}

export const WORLD_LORE: Partial<Record<number, WorldLore>> = {
  1: {
    page1:
      'They say the Mean Fields were once perfectly undecided. Every spin could point up or down, and both cost exactly the same. Then came one small fluctuation, no bigger than a sneeze, and a few spins leaned. Their neighbors felt the average and leaned as well. By evening the whole field had chosen.\n\nThat was the first broken symmetry, and the road still shows it in two branches of equal energy, with trees between them. The surveyor who went ahead of you pinned page one of her notes here. "Took the left. The right would have done just as well."',
    page2:
      'An order like this carries ripples. They are quasiparticles, one kind of many, and the first one was born here. You carry one yourself, and you will need it.\n\nBut a choice like this holds only in a world too large to change its mind. The Decoherence makes the field behave like a small one. Noise throws it from one branch to the other and back, and ripples die before they take a shape. At the far end, long after the branches meet, something still insists that it chose. It insists very loudly.',
  },
  2: {
    page1:
      'The stone here wore down to sand long ago, and only its lattice stayed. A palm stands on every site, one pattern in both directions, for as far as you can see. Nobody planted them. Walk one cell and you have walked them all. The surveyor counted palms until lunch, and then she wrote, "See above."\n\nA pattern this strict is a law. An electron that obeys it cannot belong to one palm, so it belongs to all of them at once. It flows through the grove, and not one trunk stops it. This is a Bloch state.',
    page2:
      'The aisles alternate, narrow and wide, so a cell holds two palms. A wave can be in step on the two or out of step, and an energy gap opens between.\n\nThe Decoherence does not need to fell a single palm. It nudges one a finger out of line, and then another. The wave loses the beat, scatters from palm to palm, and forgets where it was going. Far ahead waits the last thing that kept the rhythm. It keeps it still, grain by grain, and no two grains keep the same one.',
  },
  3: {
    page1:
      'The palms end, and so does the sand. Below lie sunken plains of broken rock, one color here and another there, and nothing moves on any of them. "Do not climb down," wrote the surveyor, and underlined it. Then she added, "Walk where they disagree."\n\nEach plain is one phase, and each phase carries a whole number. Where two plains meet, the number must change, and whole numbers cannot slide. So the energy gap has to close exactly there. Along every such border runs a ledge that conducts, and it holds your weight.',
    page2:
      'The ledge has one rule. Go one way and your spin points up, come back and it points down. To turn around you would have to flip your spin, and nothing here can do that. Kick a hole in the road, and the current walks around it.\n\nSo the Decoherence plants magnetic flaws, the one kind that can flip a spin. The ledge still glows, but travelers now turn back halfway and cannot say why. On the last ledge stands something that never turned back. It never went forward either.',
  },
  4: {
    page1:
      'It has rained here since before there were maps. The plain is one shallow flood, with islands of grass in it and a road that keeps dividing. Lightning walks about on the water. "Tried to go straight," wrote the surveyor. "Arrived where I started. Twice."\n\nA strong magnetic field runs through this land, and under it nothing travels straight. Every path closes into an orbit, and the orbits sit only on exact energies, like the steps of a stair. Between one step and the next there is nothing at all.',
    page2:
      'Only the shores carry current. An orbit out in the flood stays there, but at an edge it skips along and gets somewhere. Measure what the shores conduct, in nature\'s own unit, and you get a whole number, the same in every storm. "Or a third," wrote the surveyor, and did not explain.\n\nNobody can bend such a number, so the Decoherence spoils the counting. It scrambles the phase you gather on the way round, and orbit after orbit fails to close. The steps melt into a slope. On her next page she counted three channels, then two and a half.',
  },
  5: {
    page1:
      'The surveyor\'s page for this world has one word, "Colder." The water is black, the floes knock together, and the road is ice. Push a stone, and it never stops. Every carrier in this ice has found a partner, and all the pairs move as one wave.\n\nOne wave means one phase from shore to shore, and a magnetic field is not welcome in it. The ice pushes the field out. What it cannot push out it pins in whirls, each with one quantum of flux in its eye.',
    page2:
      'The ice can keep a secret in these whirls. Take one fermion, split it into two halves, each its own antiparticle, and set them far apart. Neither half knows anything. They keep the secret together, and the distance protects it.\n\nThe Decoherence cannot read the halves, so it brings them closer, a little more each night. In the end they feel each other, join, and are one ordinary traveler who remembers nothing. Far out, a thousand frozen pieces still hold one phase between them. Do not ask them to carry much.',
  },
  6: {
    page1:
      'The surveyor slept on this beach, and for once she filled a page. Green light, dark water, "the first place that sounds alive." The sea is a magnet. Every spin in it points the way its neighbors point.\n\nTip one spin and its neighbors lean after it, and theirs after them. The tilt runs off across the water, and you can watch it go, a light crest and a dark trough. The coast calls it a magnon. The rock on the other side is more stubborn. There every block points against the next.',
    page2:
      'Turn every spin in the sea together and it costs nothing, since the sea never cared which way. A long, slow swell is almost that. So the longest waves are almost free, and this shore has never been quiet.\n\nThe Decoherence does not break the order. It nails the direction down. Now even the gentlest turn has a price, and the long swells stop coming. "Quiet tonight," says the last line of her page. Below it she drew something very large that stands in the surf, and wrote, "It grinds."',
  },
  7: {
    page1:
      'Someone once tried to write a quantum magnet down, every spin, exactly. The list doubles with each spin you add. At forty spins it had a trillion numbers, and they ran out of paper, and then of friends.\n\nThe canyon is what the list becomes when you keep only what matters. Every pillar is one site. Every arch is a bond, and what two pillars share is kept in the arch and in neither of them. A pillar without an arch is simply alone. The surveyor wrote here, very small, "It all fits."',
    page2:
      'Here is why the canyon fits into a world at all. Cut out any piece and ask what it shares with the rest. The answer is written on the cut, in the arches you had to saw through, and never in the middle. So a thin arch is enough.\n\nThe Decoherence ties every pillar to every other, and to things outside the canyon. No arch is thick enough for that, and they crack. On the last bridge sits something green. You may cut it open and look. Everyone has. It is always empty.',
  },
  8: {
    page1:
      'The canyon opens on still water, and the sun is just gone. There are reeds, small islands, lights under the surface. Here you find the notebook itself, dry, on the bank. The last line says, "Dropped a spin in the lake. Two rings came back."\n\nUntil now a disturbance in a magnet was one whole spin, and never less. Here it comes apart into two halves, and they drift away from each other over the water. Each carries half of that spin, and no charge. The lakes call them spinons.',
    page2:
      'They can drift because these spins never settled. Each one pairs with a neighbor, but which neighbor is still open, and all the answers are true together. When the Decoherence comes, only one of them is left. The pairs freeze, and the halves are dragged back into one dull flip.\n\nThen there are the lights. Each is a lone moment without a partner. The electrons in the water crowd around it, bind it in a singlet, and it goes out. Count them as you walk. There are fewer at every turn of the bank.',
  },
  9: {
    page1:
      'The surveyor\'s trace ends here. A thin line of frost runs over the warm rock to the edge of the lava, and then it turns home. A volcano stands over the pass, and a piece of its rim is missing. That is where the light comes out. The ground is patched from places you know, with a bit of field, a strip of ledge and a slab of ice.\n\nIn the Lab they say that a perfect crystal keeps its secrets. Take one atom out, and listen. The electrons ring around the vacancy, like water around a stone, and the rings tell you what kind of crystal you are standing on. Every missing piece here is an honest answer.',
    page2:
      'Put the same impurity into four crystals, and you hear four different songs. The pitch belongs to the crystal. The stone only decides how loud.\n\nOne vacancy is a question. The Decoherence asks ten thousand at once. The echoes cross, no wave finds its way through, and every state sits down where it is and stays. No gap has opened, and still nothing moves. Someone ahead has answered every question so far. No two reports agree on what crystal it is. They all agree that it was very helpful.',
  },
  10: {
    page1:
      "There is no page for this world. Nobody has come back with a rumor, a warning, or a sketch. What gets written here, you write by walking.\n\nEvery world so far stood on one law, a broken symmetry, a repetition, a field or a border. This one has none. It watched the others and learned to imitate them, and it got very good. Ask it for the Mean Fields and you get open fields, sunlight, and a page in the surveyor's own hand. It is nearly perfect. But she never came this far.",
    page2:
      'So this is the Decoherence. It is no weather and no plague. It is a mind, and it grew out of these worlds by looking at them. The nine golems were never its soldiers, and it never hid inside one. It sat outside and took notes.\n\nYou were the best lesson it ever had. What you reach for first, what hurts you, what finally works. It watched you win nine times and kept all of it. The materials you freed are home and whole, and it did not mind. It only needed you to keep walking.\n\nHere is the physics, and it is also the whole story. To learn a quantum thing you must measure it. A measurement gives one answer and keeps a record of it, and nothing on record is still in superposition. The Decoherence is what happens when something comes to know you.\n\nA broken order can heal. You have seen it nine times. A record cannot, because nothing in it is broken. It is exact. It stands at the end of this road, it knows your habits by heart, and it has put down the pencil.',
  },
};

// World 9's entry has no fixed compound -- its rolled rival (RIVAL_9_TYPES,
// data/materials.ts) can be any of eight types, so its taunt is written to
// hold for any of them rather than naming one. World 10's is the story's
// reveal beat and is deliberately shaped differently from every other
// world's (see its own text): not "I've mastered one phenomenon" but "I've
// learned all of yours."
export const RIVAL_TAUNTS: Partial<Record<number, RivalTaunt>> = {
  1: {
    part1:
      'At the end of the fields, a hill of grey silicon stands up. It takes a while. "Polycrystalline Silicon Golem," it says, in about a thousand voices. "Every grain of me chose long ago. Doubt cannot tunnel through me. It dies at my boundaries."',
    part2:
      '"And you, little crystal, still choosing between up and down? Ask any grain of mine which way the fields broke. Each one will tell you, and each one will swear that the others say the same."',
  },
  2: {
    part1:
      'Something clouded and heavy leans between the last palms, ticking like glass as it cools. "Polycrystalline Silica Golem. I kept the pattern when the grove lost it. Every grain of me still repeats. Just ask them to agree on where."',
    part2:
      '"Your lattice made you a promise. Be periodic, and you may be everywhere at once. Mine keeps it one grain at a time, with glass in between. So I stay where I am put. It is very restful."',
  },
  3: {
    part1:
      'A giant of tarnished silver stands on the seam, with light along every edge. The light does not move. "Polycrystalline Bismuth Telluride Golem. You walk on the boundary. I am the boundary. No flaw ever turned my currents."',
    part2:
      '"Go on, strike me from behind. You will find there is no behind. Nothing in me turns back. Nothing in me scatters. Nothing in me moves at all. That is how complete my protection has become."',
  },
  4: {
    part1:
      'Rain runs off something tall at the last fork. Dark layers, stacked like slate, a crack through every sheet. "Polycrystalline Manganese Bismuth Telluride Golem. You needed a field to be exact. My own spins do it, from the inside."',
    part2:
      '"The number I carry does not wobble when you hit it. It cannot. It is a whole number, and there is no such thing as most of one. Go on. Count me."',
  },
  5: {
    part1:
      'A floe splits, and a body of black ceramic climbs out, with frost in every seam. "Polycrystalline YBCO Golem. Admire my joints. Each one is a weak link, and each one still carries current across the crack."',
    part2:
      '"The ice keeps two halves far apart and calls that a secret. My thousand pieces lie side by side, agreed on one phase, and I have nothing to hide. Bring them as close as you like. I am very cold, and nobody has asked much of me in years."',
  },
  6: {
    part1:
      'A wave breaks and does not draw back. It was hiding shoulders of grey iron, and bright patches slide over them. "Polycrystalline Iron Golem. Those are my domains. Push me, and the walls between them move. I stay the same magnet."',
    part2:
      '"Flip any spin of mine you can reach. It will not stay flipped, and it will not stay put. It walks off through me as a wave and fades somewhere in my back. Nothing you start here finishes."',
  },
  7: {
    part1:
      'It sits across the last bridge, green and glassy, built of triangles that share their corners and agree on nothing. "Polycrystalline Herbertsmithite Golem. What I am was never kept in one place. You cannot steal from a piece what no piece was holding."',
    part2:
      '"Cut me wherever you like and read the cut. Nothing there. Every grain of me reports the same perfect nothing. I have checked them all. By every test I know, there was never anything to take."',
  },
  8: {
    part1:
      'The lake rises, and out of it comes brown-black honeycomb, sheet on sheet, each one slipped against the last. "Polycrystalline Ruthenium Trichloride Golem. Every spin in me sits on three bonds, and each wants another axis. Obey one, and you defy two."',
    part2:
      '"Warm me a little, and I have no order to break. Hit me, and the blow falls apart into halves, and the halves stop at my first seam. Hurt me twice, then. Halves are all you get, and they do not travel."',
  },
  9: {
    part1:
      'The road narrows between two arms of lava, and what looked like a burnt hill turns its head. A thousand holes glow in it, and no glow reaches the next. "A thousand vacancies in me, and I have answered every one, right where it was made."',
    part2:
      '"Take another atom out of me, anywhere, and ask what I do about it. I will tell you, right there. Nothing in me carries the answer away. Every state I have stays where it came to rest. Do ask."',
  },
  10: {
    part1:
      'It has the shape of a golem, but the Qumatex has no name for these dark grey shards. The light inside them is your own quasiparticle, held steadier than you hold it. "The Adapted. Nine worlds, and you thought only you were learning."',
    part2:
      '"Every move you ever landed, I have already survived once. You cannot win this by trying harder. Trying harder is how you built me. Come closer. Teach me the rest."',
  },
};

// The Brief versions of both tables above, what a story screen reads when the
// Settings station's Text Length row is on Brief (data/settings.ts's
// STORY_LENGTH_PRESETS, its own comment for why that is the default). Each
// entry is roughly a third of its Detailed sibling and keeps the same shape,
// two pages and two parts, so the paging code never branches on length. A
// Brief entry is not a looser version of the Detailed one: it carries the same
// load-bearing beats WORLDS.md's "The premise in the game's voice" asks of
// every world (page 1 the physics as history, page 2 the one named mechanism
// the Decoherence attacks, a taunt whose boast is also the property the golem
// lost), and it gives up only the texture around them.
export const WORLD_LORE_BRIEF: Partial<Record<number, WorldLore>> = {
  1: {
    page1:
      'Every spin here could point up or down. One small fluctuation leaned, its neighbors followed the average, and the field chose. The road still shows two branches of equal energy. A surveyor walked it before you and left her notes. "Took the left," she wrote.',
    page2:
      'A choice like this holds only in a world too large to change its mind. The Decoherence makes the field behave like a small one. Noise throws it from one branch to the other and back.',
  },
  2: {
    page1:
      'A palm stands on every site of this desert, and one cell is like all the others. An electron that obeys such a pattern belongs to every cell at once. That is a Bloch state. The surveyor\'s note says, "See above."',
    page2:
      'The Decoherence nudges palm after palm out of line, until the wave scatters at every one and forgets where it was going. Something ahead still keeps the rhythm.',
  },
  3: {
    page1:
      'Below lie dead plains, and each carries a whole number. Where two meet, the number must change, so the energy gap closes there. "Walk where they disagree," wrote the surveyor. The ledge will hold you.',
    page2:
      'On the ledge your spin is locked to your direction, so nothing can turn around. The Decoherence plants magnetic flaws, the one kind that can flip a spin. Now travelers turn back halfway.',
  },
  4: {
    page1:
      'A flood, a storm, and a road that keeps dividing. A strong magnetic field bends every path into an orbit, and the orbits sit on exact energies, like the steps of a stair. The surveyor arrived where she started. Twice.',
    page2:
      'Only the shores carry current, and their channels count to a whole number. The Decoherence scrambles the phase you gather on the way round. Orbits fail to close, and the steps melt into a slope.',
  },
  5: {
    page1:
      'The surveyor\'s page has one word, "Colder." Every carrier in this ice has a partner, and all pairs move as one wave with one phase. It pushes magnetic field out, or pins it in whirls.',
    page2:
      'Split one fermion into two halves, and together they keep a secret, protected by the distance. The Decoherence cannot read the halves, so it brings them closer, until they join and remember nothing.',
  },
  6: {
    page1:
      'This sea is a magnet. Tip one spin, its neighbors lean after it, and the tilt runs off across the water, a light crest and a dark trough. The coast calls it a magnon.',
    page2:
      'Turning every spin together costs nothing, so the longest waves are almost free. The Decoherence nails the direction down. Now every turn has a price, and the long swells stop. "Quiet tonight," she wrote.',
  },
  7: {
    page1:
      'Write forty spins down exactly and you need a trillion numbers. The canyon keeps only what matters, a pillar for each site and an arch for each bond. "It all fits," wrote the surveyor.',
    page2:
      'What a piece shares with the rest is written on the cut, so a thin arch is enough. The Decoherence ties every pillar to every other, and no arch is thick enough for that.',
  },
  8: {
    page1:
      'Here lies the surveyor\'s notebook. The last line says, "Dropped a spin in the lake. Two rings came back." In these lakes one spin flip comes apart into two halves, the spinons, and they drift away.',
    page2:
      'The halves drift because many pairings are true at once. When the Decoherence comes, only one pairing is left, and the halves snap back together. The lights are lone moments, bound into singlets one by one until they go out.',
  },
  9: {
    page1:
      'The surveyor\'s trace, a thin line of frost, turns home here. A perfect crystal keeps its secrets. Take one atom out, and the electrons ring around the vacancy and tell you what crystal it is.',
    page2:
      'One vacancy is a question. The Decoherence asks ten thousand at once. The echoes cross, and every state sits down where it is and stays. No gap has opened, and still nothing moves.',
  },
  10: {
    page1:
      'There is no page for this world, and nobody has come back with one. It has no law of its own. It watched the others and learned to imitate them, and it got very good.',
    page2:
      'The Decoherence is a mind that grew by looking at these worlds. The golems were never its soldiers. It sat outside and took notes, and you were its best lesson.\n\nTo learn a quantum thing you must measure it, and nothing on record is still in superposition. A broken order can heal. A record cannot. It waits ahead, and it has put down the pencil.',
  },
};

export const RIVAL_TAUNTS_BRIEF: Partial<Record<number, RivalTaunt>> = {
  1: {
    part1:
      'A hill of silicon stands up. "Polycrystalline Silicon Golem. Doubt dies at my boundaries."',
    part2:
      '"Ask any grain which way the fields broke. Each swears the others say the same."',
  },
  2: {
    part1:
      'Clouded quartz leans on a palm. "Polycrystalline Silica Golem. Every grain repeats. Ask them where."',
    part2:
      '"Glass repeats nothing, so I stay where I am put. Very restful."',
  },
  3: {
    part1:
      'Tarnished silver on the seam. "Polycrystalline Bismuth Telluride Golem. I am the boundary."',
    part2:
      '"Nothing in me turns back. Nothing in me moves at all. That is protection."',
  },
  4: {
    part1:
      'Dark wet layers. "Polycrystalline Manganese Bismuth Telluride Golem. My own spins make me exact."',
    part2:
      '"There is no such thing as most of a whole number. Count me."',
  },
  5: {
    part1:
      'Black ceramic, frost in its seams. "Polycrystalline YBCO Golem. Every joint still carries current."',
    part2:
      '"A thousand pieces side by side, all in one phase. I have nothing to hide."',
  },
  6: {
    part1:
      'Iron shoulders under a wave. "Polycrystalline Iron Golem. Push me, and only my walls move."',
    part2:
      '"What you flip walks off as a wave and fades. Nothing here finishes."',
  },
  7: {
    part1:
      'Green triangles across the bridge. "Polycrystalline Herbertsmithite Golem. No piece holds what I am."',
    part2:
      '"Cut me anywhere and read it. There was never anything to take."',
  },
  8: {
    part1:
      'Honeycomb rises from the lake. "Polycrystalline Ruthenium Trichloride Golem. Three bonds, and none agree."',
    part2:
      '"Warm me, and I have no order. Blows split, halves do not travel."',
  },
  9: {
    part1:
      'A burnt hill turns its head, full of glowing holes. "I have answered every one."',
    part2:
      '"Right where it was made. Nothing in me carries an answer away. Do ask."',
  },
  10: {
    part1:
      'Grey shards, lit by your own quasiparticle. "The Adapted. You thought only you were learning."',
    part2:
      '"Every move you landed, I survived. Trying harder is how you built me."',
  },
};

// One screen of a world's entry lore: the paragraphs it reads and the picture
// that heads them (art/storyPlates keys its painters by `plate`). A screen is
// one chapter of the Lab's Story station, so the lore met in play and the
// chapter re-read there are the same text under the same picture.
export interface WorldLoreScreen {
  plate: string;
  paragraphs: string[];
}

// A world's entry lore as the screens it plays: its history, then the
// Decoherence's attack on it. World 10's second page is two chapters, the
// reveal and the record, and splits at the middle of its paragraphs (four at
// Detailed, two at Brief), each half under its own picture.
export function worldLoreScreens(world: number, lore: WorldLore): WorldLoreScreen[] {
  const page2 = lore.page2.split('\n\n');
  const screens: WorldLoreScreen[] = [{ plate: `${world}-history`, paragraphs: lore.page1.split('\n\n') }];
  if (world === 10 && page2.length >= 2) {
    const seam = Math.ceil(page2.length / 2);
    screens.push({ plate: '10-decoherence', paragraphs: page2.slice(0, seam) }, { plate: '10-record', paragraphs: page2.slice(seam) });
  } else {
    screens.push({ plate: `${world}-decoherence`, paragraphs: page2 });
  }
  return screens;
}

// The table a story screen reads, picked by the Text Length setting. Falls
// back to the Detailed entry when a world has no Brief one, so a world
// written only once still shows its story at either setting.
export function worldLoreFor(world: number, length: StoryLength): WorldLore | undefined {
  return (length === 'brief' ? WORLD_LORE_BRIEF[world] : undefined) ?? WORLD_LORE[world];
}

export function rivalTauntFor(world: number, length: StoryLength): RivalTaunt | undefined {
  return (length === 'brief' ? RIVAL_TAUNTS_BRIEF[world] : undefined) ?? RIVAL_TAUNTS[world];
}

// Minimal structural type (mirrors data/tutorial.ts's RegistryLike) so this
// stays a plain data module.
interface RegistryLike {
  get: (key: string) => unknown;
  set: (key: string, value: unknown) => void;
}

// Deliberately its own save field (`worldLoreSeen`), not folded into
// `visitedWorlds` -- Superposition Mode pre-seeds `visitedWorlds` with every
// built world on entry (OverworldScene.applySuperpositionLeveling), which
// would wrongly suppress every world's lore screen at once if this reused
// that list.
export function hasSeenWorldLore(registry: RegistryLike, world: number): boolean {
  const seen = (registry.get('worldLoreSeen') as number[]) ?? [];
  return seen.includes(world);
}

// Idempotent -- safe to call even if the world's lore is already marked seen.
export function markWorldLoreSeen(registry: RegistryLike, world: number): void {
  const seen = (registry.get('worldLoreSeen') as number[]) ?? [];
  if (seen.includes(world)) return;
  registry.set('worldLoreSeen', [...seen, world]);
}
