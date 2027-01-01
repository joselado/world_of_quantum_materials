import { isUltraposition } from '../data/edition';
import { storyLength, tutorialTipsEnabled } from '../data/settings';
import type { ListedPage } from '../data/tutorial';
import type { GuardianPanelHost } from '../scenes/OverworldScene';
import { showTipPopup } from '../scenes/panels/tipPopup';
import { changeProgress, progressOf } from './progress';
import { roadIsEarned } from './road';
import { GIFT, wasTold } from './story';

// The tutorial tips of the edition. Each one explains a feature once, at the moment it
// first matters, and stands at the Tutorial station of the Lab from then on, like the
// ones of the original game (data/tutorial.ts). The ones that were met are kept in
// `UltraquantumProgress.tips`, so the original game knows nothing of them. The order
// here is the order in which a run meets them, and the one of the station.

interface Registry {
  get: (key: string) => unknown;
  set: (key: string, value: unknown) => unknown;
}

interface Tip {
  title: string;
  // The row at the station.
  listLabel: string;
  body: string;
  // What the popup says when Text Length is on Brief.
  brief: string;
}

export const TIPS = {
  roads: {
    title: 'Two Roads',
    listLabel: 'Two roads',
    body: 'There is a second road through the ten worlds, where everything is in its ultraquantum state. In the third epoch a mountain stands in the sea behind the map of the worlds, and the portal in it leads to the shore of the first Ultraworld. In the panel of Bloch you choose a road at any time, with two buttons above the map, Worlds for the first road and Ultraworlds for the second. Looking at a table changes nothing. When you travel to a world you walk on that road, and the other one waits as you left it. Your qumatessence, your moves and your stats go with you on both.',
    brief: 'There is a second road through the ten worlds. In the third epoch the portal behind the map of the worlds leads there. The buttons Worlds and Ultraworlds in the panel of Bloch choose the road at any time, and the other one waits as you left it.',
  },
  road: {
    title: 'The Ultraquantum Worlds',
    listLabel: 'Ultraworlds',
    body: 'Every wild crystal here is in the ultraquantum state from the start of a fight. In the first quantum epoch this means four times its usual life, and one in three of its attacks is an ultraquantum one, with UQ in front of its name. A mirage holds the middle of each world, and the road goes on when it is beaten. The golem in the last pass throws only ultraquantum attacks. Bloch leads back to the first road at any time.',
    brief: 'The crystals here have a life several times larger than usual, and some of their attacks are ultraquantum ones, marked UQ. A mirage holds the middle of each world and a golem the end. Bloch leads back at any time.',
  },
  meter: {
    title: 'The UQ Meter',
    listLabel: 'UQ meter',
    body: 'The wheel beside your crystal is your meter. Press the small ? on it and you get three things to put in the right order. A right answer fills a third of the meter, and the swing is still yours. A mistake costs this swing. There is one question in each round. As soon as the meter holds something, press the wheel itself, and your ultraquantum state begins. What is left in the meter stays with you for the next fight.',
    brief: 'The wheel beside your crystal is your meter. Its ? asks you to order three things. Right fills a third and keeps your swing, wrong costs the swing. Press the wheel itself to begin the ultraquantum state.',
  },
  state: {
    title: 'The Ultraquantum State',
    listLabel: 'UQ state',
    body: 'In this state your life is several times larger, four times in the first quantum epoch, and your moves get a first page, ULTRAQUANTUM, with every attack that has its ultraquantum form. Noether can give you the first ones. Each one shows its power, like a normal attack, and under it what it takes from the meter. These attacks also pass through normal clouds and passives. Each round takes a tenth of the full meter, and the state ends when the meter is empty. Press the wheel again to end it earlier and keep the rest. Each move has one form at a time, and the switch under it in the Moves of the Lab changes the form. A move in its normal form works here too and takes nothing.',
    brief: 'Your life is several times larger now. The ultraquantum attacks that Noether gives you have a page of their own here, and each one takes from the meter. Each round takes a tenth of it. Press the wheel again to leave and keep the rest.',
  },
  guardian: {
    title: 'The Mirages',
    listLabel: 'Mirages',
    body: 'A mirage of its guardian holds the road in the middle of each world. Its life has three parts. When one is gone it asks an ordering question about its world, and only a right answer lets go of that part and takes its next swing away. It fights with the ability that the real guardian can teach. The line under its bar tells you its next attack, and !! means that your crystal cannot host it and takes double damage, or four times as much from an attack marked UQ. The fight is worth double the qumatessence, won or lost, like the one with a golem. When it is beaten the road opens, and the real guardian has something new for you.',
    brief: 'The line under the life bar of a mirage tells you its next attack, and !! means much more damage for your crystal. The fight is worth double the qumatessence, won or lost. Beat it, and the real guardian has something new for you.',
  },
  essence: {
    title: 'Quasiparticle Essence',
    listLabel: 'Essence',
    body: 'You have your first quasiparticle essence. A beaten crystal of these worlds leaves one of a quasiparticle that it carries, one time in four, and one time in two when you win in the ultraquantum state. A golem and a mirage always leave one. The guardians need it for their ultraquantum upgrades, each one of its own kind. Your Stats in the Lab have a page called Essences that shows how many you hold.',
    brief: 'Beaten crystals sometimes leave a quasiparticle essence, more often when you win in the ultraquantum state. The guardians need it for ultraquantum upgrades. The page Essences of your Stats in the Lab shows what you hold.',
  },
  offers: {
    title: 'Ultraquantum Offers',
    listLabel: 'UQ offers',
    body: 'When the mirage of a guardian is beaten, the panel of the real one opens on its ultraquantum offers the first time. After that two buttons at its top, Usual offers and UQ offers, change between the two pages. The ultraquantum ones cost qumatessence, and many of them also a quasiparticle essence. You find them in the Lab too.',
    // It is read only at the station, which shows the whole text.
    brief: '',
  },
  noether: {
    title: 'UQ Attacks and Coherence',
    listLabel: 'UQ attacks',
    body: 'Noether gives your ordinary attacks their ultraquantum form, for qumatessence and one essence of the quasiparticle that the attack carries. In the first quantum epoch it hits three times harder than the attack without a level, and four times as hard again when the target cannot host the quasiparticle, with the usual double damage already counted. It begins without a level, and Feynman raises it. Each throw takes 20 from the meter. She also raises Coherence, your fourth stat. More of it makes the meter larger, from 100 up to 1000, and then each right answer fills more. A move that has both forms gets a switch under its picture, Normal and Ultraquantum. You find it at Noether and in the Moves of the Lab, and it chooses the form that you throw in the ultraquantum state.',
    brief: 'Noether gives ordinary attacks their ultraquantum form, for qumatessence and an essence of their quasiparticle. Each throw takes 20 from the meter. She also raises Coherence, which makes the meter larger. The switch under an attack, at Noether and in the Moves of the Lab, chooses its form.',
  },
  bloch: {
    title: 'The Ultraportals',
    listLabel: 'Ultraportals',
    body: 'Bloch can open an ultraportal in each world of the first road. You pay once, and after that you open and close them for free. Look for a place off the way where the air shines in rings. A small land lies behind it, with a golem made of a hybrid that you already have, so you need one of Majorana first. Each world keeps one part of a recipe there, ten in all, and the golem leaves essence every time. The recipes are for Majorana, who makes the three Fibonacci hybrids with them.',
    brief: 'Pay once, and each world of the first road has an ultraportal, off the way, where the air shines in rings. The golem behind it leaves essence every time and a part of a recipe once. Majorana needs the recipes for the Fibonacci hybrids.',
  },
  dresselhaus: {
    title: 'Ultraquantum Crystals',
    listLabel: 'UQ crystals',
    body: 'Dresselhaus can turn you into any ultraquantum crystal that you have beaten in the Ultraworlds, but not into a hybrid. In this form your own ultraquantum attacks take only half as much from the meter, 10 in place of 20 for an ordinary one. Your own attacks are those whose quasiparticle the crystal itself can host. What comes from an impurity takes the whole price. You pay for each crystal once.',
    brief: 'Become an ultraquantum crystal that you have beaten, and your own ultraquantum attacks take half as much from the meter. You pay for each crystal once.',
  },
  landau: {
    title: 'UQ Analytic Attacks and Maelstrom',
    listLabel: 'UQ Analytic',
    body: 'Landau gives your Analytic attacks their ultraquantum form, one for each quasiparticle that they can carry. They ask one question, as before, and take 120 from the meter, or 60 in an ultraquantum crystal, so most crystals need more Coherence for them. The price is taken from the meter also when the answer is wrong. He also has a third Analytic attack among his usual offers, Maelstrom. It is 50% stronger than the other two, and it works outside the ultraquantum state and on the first road too.',
    brief: 'Analytic attacks get an ultraquantum form for each quasiparticle, and take 120 from the meter, or 60 in an ultraquantum crystal. Landau also has a new one among his usual offers, Maelstrom, 50% stronger than the others.',
  },
  majorana: {
    title: 'UQ Hybrids and Fibonacci Anyons',
    listLabel: 'UQ hybrids',
    body: 'Majorana joins two ultraquantum crystals that you have beaten into an ultraquantum hybrid. Its own attacks take half as much from the meter, and its Hybrid Aura also holds against ultraquantum hits. He can also make three Fibonacci hybrids. Each one needs a recipe, whose parts are behind the ultraportals of Bloch, and its parent crystal, beaten in the Ultraworlds. A Fibonacci hybrid brings an attack of its own, Fibonacci Weave, and its aura fills a third of the meter in every round. Theory predicts such a phase, and nobody has measured it in a material yet.',
    brief: 'Join two beaten ultraquantum crystals into a hybrid that takes half as much from the meter. With the recipes from the ultraportals Majorana also makes Fibonacci hybrids, whose aura fills a third of the meter in every round.',
  },
  anderson: {
    title: 'Ultraquantum Impurities',
    listLabel: 'UQ impurities',
    body: 'Anderson can dope an ultraquantum crystal that you have beaten into yours, but no hybrid. Its own attacks come with it, already in their ultraquantum form, for as long as it is inside you. This gives you quasiparticles that your crystal cannot host by itself. They take the whole price from the meter, also when you are an ultraquantum crystal. With a usual impurity only its normal attacks can be thrown.',
    brief: 'Dope in an ultraquantum crystal that you have beaten, and its attacks come with it in their ultraquantum form. They take the whole price from the meter.',
  },
  feynman: {
    title: 'Levels of UQ Attacks',
    listLabel: 'UQ levels',
    body: 'The ultraquantum form of an attack has levels of its own, Double, Triple and Infinite, and begins without any. Feynman raises them with ordering questions, one for the first level, two in a row for the second and three in a row for the third. The price is paid before the first question, and a mistake loses it. He lists the ultraquantum attacks that your crystal can throw now.',
    brief: 'An ultraquantum attack earns its levels anew, with one, two and three ordering questions right in a row. The price is paid first, and a mistake loses it.',
  },
  kondo: {
    title: 'Ultraquantum Clouds',
    listLabel: 'UQ clouds',
    body: 'An ultraquantum hit passes through a normal cloud. Kondo gives the clouds that you know their ultraquantum form, and it holds against both kinds of hits, with the same effect as before. You raise it from the ULTRAQUANTUM page of your moves, in the state, and it takes 20 from the meter, or 10 in an ultraquantum crystal. Each cloud needs three different essences, of the quasiparticles behind its physics.',
    brief: 'Ultraquantum hits pass through normal clouds. The ultraquantum form of a cloud holds against them too. You raise it in the state, for 20 from the meter, or 10 in an ultraquantum crystal.',
  },
  franklin: {
    title: 'UQ Passives and Elastic Scattering',
    listLabel: 'UQ passives',
    body: 'An ultraquantum hit passes through normal passives too. Franklin gives the ones that you have learned their ultraquantum form, and it holds against every hit, also outside the state, for as long as the passive is active. She has a new one as well, Elastic Scattering. With it a round in the ultraquantum state takes nothing from the meter, and only your attacks do. It is always active and needs no slot.',
    brief: 'The ultraquantum form of a passive holds against ultraquantum hits too, in the state and outside it. With Elastic Scattering a round in the state takes nothing from the meter. It needs no slot.',
  },
  sklodowskaCurie: {
    title: 'UQ Ultimates and Cataclysm',
    listLabel: 'UQ Ultimates',
    body: 'Skłodowska-Curie gives your Ultimates their ultraquantum form, one for each quasiparticle that you have for them. They ask three questions, as before, and take 400 from the meter, or 200 in an ultraquantum crystal, so the meter has to be large. The price is taken from the meter also when an answer is wrong. She also has a third Ultimate among her usual offers, Cataclysm. It is 50% stronger than the other two, and it works outside the state and on the first road too.',
    brief: 'Ultimates get an ultraquantum form for each quasiparticle, and take 400 from the meter, or 200 in an ultraquantum crystal, also when an answer is wrong. Skłodowska-Curie also has a new one among her usual offers, Cataclysm.',
  },
  portalLand: {
    title: 'Behind an Ultraportal',
    listLabel: 'Behind an ultraportal',
    body: 'This is a small closed land, a new one each time. A golem stands somewhere in it, and you see it only when you are near. The rings of light on the ground show the way, since they lie closer together where the golem is. Its fight is an ultraquantum one, with the meter. The ultraportal behind you leads out at any time.',
    brief: 'A golem stands somewhere in this land. The rings of light on the ground lie closer together near it. The ultraportal behind you leads out at any time.',
  },
  epochs: {
    title: 'The Quantum Epochs',
    listLabel: 'Quantum epochs',
    body: 'A new quantum epoch begins, with the same ten worlds, and each mirage and each golem stands there again. The ultraquantum state is stronger now for both sides. Your life and that of the wild crystals is eight times larger in the second epoch and twelve times in the third, and the attacks grow with it. A win pays more too. Everything that you have learned stays with you, and Bloch leads back to a quantum epoch that you have already begun.',
    brief: 'The same ten worlds again, and the ultraquantum state is stronger now for both sides. A win pays more too. What you have learned stays with you, and Bloch leads back to the quantum epochs before.',
  },
  lastLab: {
    title: 'The Ultralab',
    listLabel: 'Ultralab',
    body: 'One of the ten mirages waits at the end of each corridor, and you can meet them in any order. Here they are in the ultraquantum state, and their life has five parts. Each one that falls grows calm, tells you what it remembers and lights a lamp on the great ring at the end of the middle corridor. When all ten are lit the Ultraquantum Core is open. The door of your own Lab leads back to the place where you stood.',
    brief: 'One mirage waits at the end of each corridor. Meet them in any order that you like. Their life has five parts here. When all ten are calm the Ultraquantum Core at the end of the middle corridor is open.',
  },
  stage1: {
    title: 'It Learns From Each Hit',
    listLabel: 'Last fight, 1',
    body: 'After each hit this golem becomes something that can host the quasiparticle that you have just used. So change it with every attack, and look for the !! in your moves. What a round does to it is healed at the end when it was only a little. Nothing is lost here if you fall.',
    brief: 'After each hit it can host the quasiparticle that you have just used, so change it every time. Weak hits are healed at the end of the round. Nothing is lost here if you fall.',
  },
  stage2: {
    title: 'Three Lights',
    listLabel: 'Last fight, 2',
    body: 'Three nodes of the network light up before each round, and they strike one after the other. What it can host in this round comes from these three. So look for the !! in your moves before you choose, since it stands at other attacks each time. Weak hits are healed here too.',
    brief: 'Three nodes light up before each round, and what it can host comes from them. Look for the !! in your moves before you choose.',
  },
  stage3: {
    title: 'Ten Worlds in a Row',
    listLabel: 'Last fight, 3',
    body: 'The ten guardians hold the ultraquantum state for you, so your attacks take nothing from the meter now. A strong attack opens an ordering question, about World 1 first and about World 10 at the end. Each right answer lights one world in her wings, takes a tenth of her life and her next swing, and gives back some of yours. After a mistake all the worlds go dark and the road begins again. The questions of a world come back, so each time you know more of them.',
    brief: 'Your state does not end now. A strong attack opens an ordering question, one for each world along the road. Ten right answers in a row light all of them, and a mistake begins the road again.',
  },
  after: {
    title: 'After the Last Fight',
    listLabel: 'After the end',
    body: 'Every road is open now, in all quantum epochs. You have the Ultraquantum Aura now, with which the ultraquantum state does not end, on the first road too. You switch it on and off at the gate, at the end of the middle corridor of the Ultralab, and there you can meet her once more. Each of the ten in the Ultralab can be asked to stand up again. Bloch has a button that leads there.',
    brief: 'Every road is open. At the gate, at the end of the middle corridor of the Ultralab, you switch the Ultraquantum Aura on and off, and there you can meet her once more. Bloch has a button that leads there.',
  },
  ultraposition: {
    title: 'Ultraposition Mode',
    listLabel: 'Ultraposition',
    body: 'This is the third mode of the title screen, with a save of its own. Everything is open in it from the start, both roads with all their epochs, the last fight and every upgrade. Your four stats are at their maximum. You wear the Ultraquantum Aura, so the ultraquantum state does not end, and you can switch it off at the gate, at the end of the middle corridor of the Ultralab.',
    brief: '',
  },
} satisfies Record<string, Tip>;

export type TipId = keyof typeof TIPS;
export const ALL_TIPS = Object.keys(TIPS) as TipId[];

// In Ultraposition Mode the Core is open from the start.
const LAB_WITH_OPEN_CORE: Tip = {
  ...TIPS.lastLab,
  body: 'One of the ten mirages waits at the end of each corridor, and you can meet them in any order. Here they are in the ultraquantum state, and their life has five parts. Each one that falls grows calm, tells you what it remembers and lights a lamp on the great ring at the end of the middle corridor. The Ultraquantum Core is already open. The door of your own Lab leads back to the place where you stood.',
  brief: 'One mirage waits at the end of each corridor. Meet them in any order that you like. Their life has five parts here. The Ultraquantum Core at the end of the middle corridor is already open.',
};
// Where everything is unlocked from the start, Bloch leads to both roads at once.
const ROADS_BOTH_OPEN: Tip = {
  ...TIPS.roads,
  body: 'Bloch has found a second road through the ten worlds, where everything is in its ultraquantum state. In the panel of Bloch you choose a road at any time, with two buttons above the map, Worlds for the first road and Ultraworlds for the second. Looking at a table changes nothing. When you travel to a world you walk on that road, and the other one waits as you left it. Your qumatessence, your moves and your stats go with you on both.',
  brief: 'Bloch has found a second road through the ten worlds. The buttons Worlds and Ultraworlds in his panel choose the road at any time, and the other one waits as you left it.',
};
function tipOf(registry: Registry, id: TipId): Tip {
  if (id === 'lastLab' && isUltraposition()) return LAB_WITH_OPEN_CORE;
  if (id === 'roads' && (isUltraposition() || registry.get('superpositionMode'))) return ROADS_BOTH_OPEN;
  return TIPS[id];
}

export const hasMetTip = (registry: Registry, id: TipId) => progressOf(registry).tips.includes(id);

// Whether meetTip would give its text now.
export const isTipDue = (registry: Registry, id: TipId) => !hasMetTip(registry, id) && tutorialTipsEnabled(registry);

// Marks a tip as met, and gives its text where it has to be shown: not when it was met
// before, and not with Tutorial Tips off, where it only joins the station.
export function meetTip(registry: Registry, id: TipId): { title: string; body: string } | null {
  if (hasMetTip(registry, id)) return null;
  changeProgress(registry, { tips: [...progressOf(registry).tips, id] });
  if (!tutorialTipsEnabled(registry)) return null;
  const { title, body, brief } = tipOf(registry, id);
  return { title, body: storyLength(registry) === 'brief' ? brief : body };
}

// Shows it before `then`, which runs in any case.
export function tellTip(scene: GuardianPanelHost, id: TipId | null, then: () => void = () => {}) {
  const tip = id && meetTip(scene.game.registry, id);
  if (!tip) return then();
  showTipPopup(scene, tip.title, [tip.body], then);
}

// What a player is told on coming into the Lab: that there is another road, for as long
// as they have not walked it.
export function labTip(registry: Registry): TipId | null {
  return roadIsEarned(registry) && !isUltraposition() && !progressOf(registry).walking && !wasTold(registry, GIFT.id) ? 'roads' : null;
}

// What is told on coming into a land, one at a time.
export function entryTip(registry: Registry, land: 'road' | 'portal' | 'lab'): TipId | null {
  const { finished, epoch, essence } = progressOf(registry);
  const due: [TipId, boolean][] =
    land === 'portal'
      ? [['portalLand', true]]
      : land === 'lab'
        ? [['lastLab', !finished]]
        : [
            ['after', finished],
            ['road', !finished],
            ['epochs', !finished && epoch > 1],
            ['essence', Object.values(essence).some((n) => n! > 0)],
          ];
  return due.find(([id, is]) => is && !hasMetTip(registry, id))?.[0] ?? null;
}

// The pages of the Tutorial station: the ones that were met. The mode is explained in
// every run, like the other two, and the two roads to whoever has walked the second one.
export function tipPages(registry: Registry): ListedPage[] {
  const walked = progressOf(registry).walking || wasTold(registry, GIFT.id);
  const reached = (id: TipId) => id === 'ultraposition' || (id === 'roads' && walked) || isUltraposition() || hasMetTip(registry, id);
  return ALL_TIPS.filter(reached).map((id) => {
    const { title, listLabel, body } = tipOf(registry, id);
    return { id: `uq-${id}`, title, listLabel, body, unlock: { kind: 'tip' } };
  });
}
