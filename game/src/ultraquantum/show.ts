import type Phaser from 'phaser';
import { say } from '../i18n';
import { effectStyle } from '../art/attackEffects';
import { MOVES, TUNABLE_MOVE_CLASSES, quasiparticleLabel } from '../data/materials';
import type { MoveClass } from '../data/types';
import { RIGHT_RAIL } from '../scenes/battle/hud';
import { inPressGrace } from '../ui/pressGrace';
import { changeScene } from '../ui/sceneChange';
import { ON_BUTTON, ON_PRIMARY, PLATE_BUTTON, PLATE_PRIMARY } from '../ui/theme';
import { forFinger, notePx } from '../ui/touch';
import type { Cast } from './attacks';
import type { BattleHost } from './battle';

// The attack show: the arena of the trial fight with a list of the new
// ultraquantum animations in the place of the move menu. A press plays one, as
// often as one likes, and nobody loses a turn or a point of life. It is there to
// judge the animations with, before the attacks can be bought.

const WIDTH = 236;
const TOP = 128;
const GAP = 5;
const DEPTH = 30;
const LOCKED_ALPHA = 0.45;
const LEVELS = ['UQ {move}', 'UQ Double {move}', 'UQ Triple {move}', 'UQ Inf. {move}'];

let next = false;
// The next trial that begins is the show.
export const announceShow = (on: boolean) => (next = on);
export const isShow = () => next;

type Play = (moveId: string, cast: Cast) => boolean;

export function openShow(host: BattleHost, play: Play) {
  const { scene } = host;
  const carriers = TUNABLE_MOVE_CLASSES;
  let carried: MoveClass = 'magnon';
  let byPlayer = true;
  let playing = false;
  host.hold(true);
  host.hideMenu();

  const plates: Phaser.GameObjects.Text[] = [];
  const plate = (color: string, onPress: () => void) => {
    const text = scene.add
      .text(RIGHT_RAIL - WIDTH, 0, ' ', {
        fontSize: `${notePx(scene, 13, 1.15)}px`,
        color: color === PLATE_PRIMARY ? ON_PRIMARY : ON_BUTTON,
        backgroundColor: color,
        align: 'center',
        padding: { x: 6, y: 7 },
      })
      .setDepth(DEPTH)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => !playing && !inPressGrace() && onPress());
    plates.push(text);
    return text;
  };

  const start = (moveId: string, moveClass: MoveClass, level: Cast['level'], name: string) => {
    const [me, other] = byPlayer ? [host.player, host.opponent] : [host.opponent, host.player];
    playing = true;
    draw();
    host.log(name);
    play(moveId, {
      from: me.crystal,
      to: other.crystal,
      color: effectStyle(moveClass).color,
      level,
      onImpact: () => host.strike(!byPlayer),
      onComplete: () => {
        playing = false;
        draw();
      },
    });
  };
  const cataclysm = (level: number) => say(LEVELS[level], { move: say('{quasiparticle} Cataclysm', { quasiparticle: quasiparticleLabel(carried) }) });
  const higgs = say('UQ {move}', { move: MOVES.higgsOscillation.name });

  const from = plate(PLATE_BUTTON, () => {
    byPlayer = !byPlayer;
    draw();
  });
  const basic = plate(PLATE_PRIMARY, () => start('higgsOscillation', 'higgs', 0, higgs));
  const carrier = plate(PLATE_BUTTON, () => {
    carried = carriers[(carriers.indexOf(carried) + 1) % carriers.length];
    draw();
  });
  const cataclysms = ([0, 1, 3] as const).map((level) => ({ level, text: plate(PLATE_PRIMARY, () => start('ultimateCataclysm', carried, level, cataclysm(level))) }));
  const back = plate(PLATE_BUTTON, () => changeScene(scene, 'Title', {}, 'facets'));

  function draw() {
    from.setText(byPlayer ? say('You attack') : say('The enemy attacks'));
    basic.setText(higgs);
    carrier.setText(say('Cataclysm carries {quasiparticle}', { quasiparticle: quasiparticleLabel(carried) }));
    for (const { level, text } of cataclysms) text.setText(cataclysm(level));
    back.setText(say('Back to the title'));
    let y = TOP;
    for (const text of plates) {
      text.setFixedSize(0, 0).setScale(1);
      const size = parseInt(String(text.style.fontSize), 10);
      for (let px = size; text.width > WIDTH && px > 8; px--) text.setFontSize(px);
      forFinger(text);
      text.setFixedSize(WIDTH, text.height).setY(y).setAlpha(playing ? LOCKED_ALPHA : 1);
      y += text.height + GAP;
    }
  }
  draw();
}
