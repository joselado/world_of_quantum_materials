import type Phaser from 'phaser';
import { say } from '../i18n';
import { attackEffectTotalDurationMs, effectStyle, followAnchor, playAttackEffect } from '../art/attackEffects';
import { ANALYTIC_MOVE_IDS, MOVES, ORDINARY_MOVE_IDS, TUNABLE_MOVE_CLASSES, ULTIMATE_MOVE_IDS, quasiparticleLabel } from '../data/materials';
import { isTrial } from '../data/edition';
import type { MoveClass } from '../data/types';
import { FIELD_H, FIELD_W, RIGHT_RAIL } from '../scenes/battle/hud';
import { inPressGrace } from '../ui/pressGrace';
import { changeScene } from '../ui/sceneChange';
import { ON_BUTTON, ON_PRIMARY, PLATE_BUTTON, PLATE_PRIMARY } from '../ui/theme';
import { forFinger, notePx } from '../ui/touch';
import type { Cast } from './attacks';
import type { BattleHost } from './battle';
import { FIBONACCI_WEAVE } from './fibonacci';

// The attack show: the arena of the trial fight with a list of the ultraquantum
// animations in the place of the move menu, the ordinary attacks first, then the
// Analytic ones and the Ultimates, and at the end the normal forms of Maelstrom and
// Cataclysm. A press plays one, as often as one likes and at any of Feynman's levels,
// and nobody loses a turn or a point of life.

const WIDTH = 236;
const TOP = 128;
const GAP = 5;
const DEPTH = 30;
const LOCKED_ALPHA = 0.45;
const LEVELS = ['UQ {move}', 'UQ Double {move}', 'UQ Triple {move}', 'UQ Inf. {move}'];
const NORMAL_LEVELS = ['{move}', 'Double {move}', 'Triple {move}', 'Infinite {move}'];
const LEVEL_NAMES = ['Once', 'Double', 'Triple', 'Infinite'];
// The attacks that any quasiparticle can carry, by their move id.
const CARRIED: Record<string, string> = {
  skyfallBeam: '{quasiparticle} Lance',
  groundEruption: '{quasiparticle} Eruption',
  maelstrom: '{quasiparticle} Maelstrom',
  ultimateMeteor: '{quasiparticle} Meteor',
  ultimateNova: '{quasiparticle} Nova',
  ultimateCataclysm: '{quasiparticle} Cataclysm',
};
// Three to a page, which is what a phone has room for.
const TO_A_PAGE = 3;
// The camera of a normal Ultimate, and the arena around it (BattleScene's
// pullBack and ultimateStage).
const PULLED_BACK = 0.72;
const ARENA_STAGE = { far: { x: -140, y: -50 }, floor: { x0: -190, x1: FIELD_W + 190, y1: FIELD_H + 110 } };

let next = false;
// The next trial that begins is the show. No other fight is, whatever came before.
export const announceShow = (on: boolean) => (next = on);
export const isShow = () => next && isTrial();

interface Entry {
  name: () => string;
  run: () => void;
  // Any quasiparticle can carry it, so the plate that chooses one is shown.
  carried: boolean;
}
type Play = (moveId: string, cast: Cast) => boolean;

export function openShow(host: BattleHost, play: Play, animated: (moveId: string) => boolean) {
  const { scene } = host;
  const carriers = TUNABLE_MOVE_CLASSES;
  let carried: MoveClass = 'magnon';
  let level: Cast['level'] = 0;
  let byPlayer = true;
  let playing = false;
  host.hold(true);
  host.hideMenu();

  const plates: Phaser.GameObjects.Text[] = [];
  const textPx = notePx(scene, 13, 1.15);
  const plate = (color: string, onPress: () => void) => {
    const text = scene.add
      .text(RIGHT_RAIL - WIDTH, 0, ' ', {
        fontSize: `${textPx}px`,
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

  // The normal form of an attack, with the pulled-back camera of an Ultimate
  // where it is one.
  const playNormal = (shape: 'maelstrom' | 'cataclysm') => {
    const [me, other] = sides();
    const [from, to] = [followAnchor(() => me.crystal), followAnchor(() => other.crystal)];
    const land = () => host.strike(!byPlayer);
    if (shape === 'maelstrom') {
      playAttackEffect(scene, carried, from, to, land, 1, shape, undefined, false, 0, level);
      scene.time.delayedCall(attackEffectTotalDurationMs(shape, level), done);
      return;
    }
    host.hudApart(true);
    scene.cameras.main.zoomTo(PULLED_BACK, 1200, 'Sine.easeInOut', true);
    const strike = () => {
      scene.cameras.main.zoomTo(1, 900, 'Sine.easeInOut', true);
      land();
    };
    const end = () => {
      host.hudApart(false);
      done();
    };
    playAttackEffect(scene, carried, from, to, strike, 1, shape, end, false, 0, level, ARENA_STAGE);
  };
  const sides = () => (byPlayer ? [host.player, host.opponent] : [host.opponent, host.player]);
  const done = () => {
    playing = false;
    draw();
  };
  const begin = (name: string, run: () => void) => {
    playing = true;
    draw();
    host.log(name);
    run();
  };
  const start = (moveId: string, moveClass: MoveClass) => {
    const [me, other] = sides();
    play(moveId, {
      from: me.crystal,
      to: other.crystal,
      color: effectStyle(moveClass).color,
      level,
      onImpact: () => host.strike(!byPlayer),
      onComplete: done,
    });
  };
  const carriedName = (moveId: string) => say(CARRIED[moveId], { quasiparticle: quasiparticleLabel(carried) });
  const basic = (moveId: string): Entry => ({
    name: () => say(LEVELS[level], { move: MOVES[moveId].name }),
    run: () => start(moveId, MOVES[moveId].class),
    carried: false,
  });
  const uq = (moveId: string): Entry => ({ name: () => say(LEVELS[level], { move: carriedName(moveId) }), run: () => start(moveId, carried), carried: true });
  const normal = (shape: 'maelstrom' | 'cataclysm', moveId: string): Entry => ({
    name: () => say(NORMAL_LEVELS[level], { move: carriedName(moveId) }),
    run: () => playNormal(shape),
    carried: true,
  });
  // The attacks of a kind, with the one that the edition adds to it.
  const kind = (ids: readonly string[], added: string) => [...new Set([...ids, added])].map(uq);
  const pages = [
    [...ORDINARY_MOVE_IDS, FIBONACCI_WEAVE].filter((id) => animated(id)).map(basic),
    kind(ANALYTIC_MOVE_IDS, 'maelstrom'),
    kind(ULTIMATE_MOVE_IDS, 'ultimateCataclysm'),
    [normal('maelstrom', 'maelstrom'), normal('cataclysm', 'ultimateCataclysm')],
  ].flatMap((entries) => Array.from({ length: Math.ceil(entries.length / TO_A_PAGE) }, (_, i) => entries.slice(i * TO_A_PAGE, (i + 1) * TO_A_PAGE)));
  let page = 0;

  const from = plate(PLATE_BUTTON, () => {
    byPlayer = !byPlayer;
    draw();
  });
  const strength = plate(PLATE_BUTTON, () => {
    level = ((level + 1) % LEVELS.length) as Cast['level'];
    draw();
  });
  const carrier = plate(PLATE_BUTTON, () => {
    carried = carriers[(carriers.indexOf(carried) + 1) % carriers.length];
    draw();
  });
  const attacks = Array.from({ length: TO_A_PAGE }, (_, i) => plate(PLATE_PRIMARY, () => begin(pages[page][i].name(), pages[page][i].run)));
  const more = plate(PLATE_BUTTON, () => {
    page = (page + 1) % pages.length;
    draw();
  });
  const back = plate(PLATE_BUTTON, () => changeScene(scene, 'Title', {}, 'facets'));

  function draw() {
    const [shown, anyCarrier] = [pages[page], pages[page][0].carried];
    from.setText(byPlayer ? say('You attack') : say('The enemy attacks'));
    strength.setText(say(LEVEL_NAMES[level]));
    carrier.setText(quasiparticleLabel(carried)).setVisible(anyCarrier);
    attacks.forEach((text, i) => text.setText(shown[i]?.name() ?? ' ').setVisible(!!shown[i]));
    more.setText(say('More attacks'));
    back.setText(say('Back to the title'));
    let y = TOP;
    const row = (...texts: Phaser.GameObjects.Text[]) => {
      const width = (WIDTH - GAP * (texts.length - 1)) / texts.length;
      texts.forEach((text, i) => {
        text.setFixedSize(0, 0).setScale(1).setFontSize(textPx);
        for (let px = Math.floor(textPx); text.width > width && px > 8; px--) text.setFontSize(px);
        forFinger(text);
        text.setFixedSize(width, text.height).setPosition(RIGHT_RAIL - WIDTH + i * (width + GAP), y).setAlpha(playing ? LOCKED_ALPHA : 1);
      });
      y += Math.max(...texts.map((text) => text.height)) + GAP;
    };
    row(from);
    if (anyCarrier) row(strength, carrier);
    else row(strength);
    for (const text of attacks.filter((text) => text.visible)) row(text);
    row(more);
    row(back);
  }
  draw();
}
