import { CANVAS_H, CANVAS_W } from '../art/perspective';
import type { GuardianPanelHost } from '../scenes/OverworldScene';
import { renderGuardianHeader } from '../scenes/panels/guardianHeader';
import { FOE_PICTURE } from '../ui/motifs/ahead';
import { makePrimary } from '../ui/plates';
import { armPressGrace, inPressGrace } from '../ui/pressGrace';
import { MENU_BORDER, STORY_LAVENDER_HEX } from '../ui/theme';
import { fontPx } from '../ui/text';
import { addPanelFrame } from '../ui/waveFrame';
import { say, tr } from '../i18n';
import { makeAiGuardian, mirageName } from './aiGuardian';
import { givenBack } from './guardianPlan';
import { difficultyOf } from './progress';
import { ROAD_SLOTS } from './rules';
import { tellTip } from './tips';

// The mirage in the middle of an ultraquantum world, which holds the road
// until it is beaten. Each line hints at the ability that it fights with
// (guardianFight.ts).
const LINES: Record<number, string> = {
  1: 'You look for what stays the same. So do I. I will change everything that I can, and you show me what is left.',
  2: 'I have all the worlds with me, and I bring a little of each one. Which one will it be this time?',
  3: 'One crystal can be many things. Count how many I am before you are through.',
  4: 'I climb in exact steps, and some of them are very high. Can you count with me?',
  5: 'Half of me is here, and half of me is there. You will have to meet both.',
  6: 'There is one atom in me that does not belong here. It is the best part of me.',
  7: 'Each time that you get through, I draw one more path. Shall we see how many there are?',
  8: 'Come closer. I keep a cloud around me, and inside it I am very calm.',
  9: 'What you throw at me will scatter. Watch the pattern. It tells you who I am.',
  10: 'I work slowly, and then I shine. Be ready when it comes.',
};

const PANEL_W = 600;
const TOP = 20;

export function showChallenge(scene: GuardianPanelHost, world: number, slots = ROAD_SLOTS, begin: () => void) {
  // In the last Lab the ten are explained on coming in.
  tellTip(scene, slots === ROAD_SLOTS ? 'guardian' : null, () => layChallenge(scene, world, slots, begin));
}

function layChallenge(scene: GuardianPanelHost, world: number, slots: number, begin: () => void) {
  scene.dialogueActive = true;
  const container = scene.add.container(0, 0).setDepth(100);
  scene.dialogueContainer = container;
  let y = renderGuardianHeader(scene, container, { y: TOP, panelWidth: PANEL_W, avatar: (on, scale) => makeAiGuardian(on, world, scale).setName(FOE_PICTURE), quote: `"${tr(LINES[world])}"`, trades: false });
  const line = (text: string, px: number, color: string, bold = false) => {
    const made = scene.add
      .text(CANVAS_W / 2, y, text, { fontSize: fontPx(scene, px), color, fontStyle: bold ? 'bold' : '', align: 'center', wordWrap: { width: PANEL_W - 80 } })
      .setOrigin(0.5, 0);
    container.add(made);
    y += made.height + 10;
  };
  line(mirageName(world), 15, '#ffffff', true);
  const back = givenBack(slots === ROAD_SLOTS ? 'road' : 'lab', difficultyOf(scene.game.registry));
  line(
    back > 1
      ? say('Its life has {n} parts. When one is gone it asks a question. A right answer takes its next swing away, and a wrong one gives {back} parts back.', { n: slots, back })
      : back < 1
        ? say('Its life has {n} parts. When one is gone it asks a question. A right answer takes its next swing away, and a wrong one gives a little of that part back.', { n: slots })
        : say('Its life has {n} parts. When one is gone it asks a question. A right answer takes its next swing away, and a wrong one gives that part back.', { n: slots }),
    11,
    STORY_LAVENDER_HEX
  );
  y += 4;
  const button = (x: number, label: string, onPress: () => void) => scene.addDialogueButtonAt(container, x, y, label, () => !inPressGrace() && onPress(), 230);
  const fight = button(CANVAS_W / 2 - 124, 'Fight!', begin);
  makePrimary(fight);
  button(CANVAS_W / 2 + 124, 'Not yet', () => scene.closeDialogue());
  y += fight.height + 14;
  container.addAt(addPanelFrame(scene, CANVAS_W / 2, (TOP + Math.min(y, CANVAS_H)) / 2, PANEL_W, y - TOP, MENU_BORDER), 0);
  armPressGrace();
}
