import Phaser from 'phaser';
import { CANVAS_W } from '../art/perspective';
import { addPaintedTexture } from '../art/paintedTexture';
import { isUltraposition, onQuantumRoad } from '../data/edition';
import { OverworldScene } from '../scenes/OverworldScene';
import { composed, tr } from '../i18n';
import { notePx } from '../ui/touch';
import { progressOf } from './progress';
import { lastLabIsOpen, roadIsEarned } from './road';
import { GIFT, SURVEYOR_NOTES, golemNote, markTold, noteTold, passingLine, passingTold, wasTold } from './story';
import type { GuardianPanelHost } from '../scenes/OverworldScene';

// The small hints on the ultraquantum road: the page of the surveyor at the gate of
// each world and beside three of the golems, a line that a guardian says in passing,
// and the short lines of the original road that say something else here.

type Registry = Phaser.Data.DataManager;

// --- The pages of the surveyor ------------------------------------------------

const PAPER = 'uq-road-page';
const PAPER_W = 340;
const PAPER_H = 120;
// Right of the middle, where the golem stands, and beside a golem also under the line
// at the far edge of the world.
const PAGE_X = CANVAS_W - PAPER_W / 2 - 14;
const GATE_Y = 128;
const GOLEM_Y = 196;
// So many steps the page at the gate stays empty in the third epoch, and so long
// and so many steps a page is there to be read.
const EMPTY_STEPS = 3;
const READ_MS = 6500;
const READ_STEPS = 5;
const GOLEM_NEAR = 5;
const INK = '#2b2f7c';

function ensurePaper(textures: Phaser.Textures.TextureManager) {
  if (textures.exists(PAPER)) return;
  addPaintedTexture(textures, PAPER, PAPER_W, PAPER_H, (ctx) => {
    const edge = (i: number) => 1.2 * Math.sin(i * 2.1) + 0.8 * Math.sin(i * 5.3);
    ctx.beginPath();
    for (let i = 0; i <= 34; i++) ctx.lineTo(8 + (i * (PAPER_W - 16)) / 34, 8 + edge(i));
    for (let i = 0; i <= 10; i++) ctx.lineTo(PAPER_W - 8 + edge(i + 40), 8 + (i * (PAPER_H - 16)) / 10);
    for (let i = 34; i >= 0; i--) ctx.lineTo(8 + (i * (PAPER_W - 16)) / 34, PAPER_H - 8 + edge(i + 60));
    for (let i = 10; i >= 0; i--) ctx.lineTo(8 + edge(i + 90), 8 + (i * (PAPER_H - 16)) / 10);
    ctx.closePath();
    ctx.shadowColor = 'rgba(170,160,255,0.9)';
    ctx.shadowBlur = 8;
    const light = ctx.createLinearGradient(0, 0, PAPER_W, PAPER_H);
    light.addColorStop(0, '#fbf9ff');
    light.addColorStop(1, '#dfe0fa');
    ctx.fillStyle = light;
    ctx.fill();
  });
}

interface Page {
  y: number;
  words: string;
  under: string;
  // What stands on the page only after some steps, and the line under it then.
  later?: { words: string; under: string };
}

function gatePage(registry: Registry, world: number): Page {
  const y = GATE_Y;
  if (world === 10) return { y, words: '', under: 'An empty page. The pencil is still warm.' };
  const words = SURVEYOR_NOTES[world];
  const { epoch } = progressOf(registry);
  if (epoch === 1) return { y, words, under: 'A page at the gate. The ink is dry.' };
  if (epoch === 2) return { y, words, under: 'A page at the gate. The ink is still wet.' };
  return { y, words: '', under: 'A page at the gate. It is empty.', later: { words, under: 'Now a line stands on it.' } };
}

export interface RoadNotes {
  // Called when the player has arrived on a tile, with how many rows are left to
  // the golem.
  step: (toGolem: number) => void;
}

// The pages of one world of the road. Each is seen once in a quantum epoch, and stands
// in the notebook from then on.
export function layRoadNotes(scene: Phaser.Scene, world: number): RoadNotes {
  const { registry } = scene.game;
  let open: { steps: number; since: number; page: Page; card: Phaser.GameObjects.Container; words: Phaser.GameObjects.Text; under: Phaser.GameObjects.Text } | null = null;

  const show = (page: Page) => {
    ensurePaper(scene.textures);
    const words = scene.add
      .text(0, 0, page.words, { fontSize: `${notePx(scene, 15, 1.35)}px`, fontStyle: 'italic', color: INK, align: 'center', wordWrap: { width: PAPER_W - 60 } })
      .setOrigin(0.5);
    const under = scene.add
      .text(0, 0, page.under, { fontSize: `${notePx(scene, 11, 1.3)}px`, color: '#e8e6ff', backgroundColor: 'rgba(10,8,34,0.6)', padding: { x: 8, y: 3 }, align: 'center' })
      .setOrigin(0.5, 0);
    const tall = Math.max(66, scene.make.text({ style: { ...words.style.toJSON(), wordWrap: { width: PAPER_W - 60 } }, text: tr(page.later?.words ?? page.words), add: false }).height + 40);
    const sheet = scene.add.image(0, 0, PAPER).setDisplaySize(PAPER_W, tall);
    under.setY(tall / 2 + 2);
    const card = scene.add.container(PAGE_X, page.y - 10, [sheet, words, under]).setDepth(45).setAngle(-1.6).setAlpha(0);
    scene.tweens.add({ targets: card, alpha: 1, y: page.y, duration: 500, ease: 'Sine.easeOut' });
    open = { steps: 0, since: scene.time.now, page, card, words, under };
  };

  const leave = () => {
    const { card } = open!;
    open = null;
    scene.tweens.add({ targets: card, alpha: 0, y: '-=8', duration: 700, ease: 'Sine.easeIn', onComplete: () => card.destroy() });
  };

  const once = (id: string, page: () => Page) => {
    if (wasTold(registry, id)) return;
    markTold(registry, id);
    show(page());
  };

  return {
    step: (toGolem) => {
      if (open) {
        open.steps += 1;
        const { later } = open.page;
        if (later && open.steps === EMPTY_STEPS) {
          open.words.setText(later.words).setAlpha(0);
          open.under.setText(later.under);
          scene.tweens.add({ targets: open.words, alpha: 1, duration: 1600, ease: 'Sine.easeInOut' });
          open.steps = 0;
          open.since = scene.time.now;
          open.page = { ...open.page, later: undefined };
        } else if (!later && open.steps >= READ_STEPS && scene.time.now - open.since > READ_MS) leave();
        return;
      }
      const { epoch } = progressOf(registry);
      once(noteTold(world, epoch), () => gatePage(registry, world));
      const beside = golemNote(world, epoch);
      if (!open && beside && toGolem <= GOLEM_NEAR) once(`beside${world}`, () => ({ y: GOLEM_Y, words: beside, under: 'A page beside the golem, in the same hand.' }));
    },
  };
}

// --- What is said in passing --------------------------------------------------

// The line that takes the place of a guardian's own in their panel on the
// ultraquantum road, or null.
export function passingQuote(scene: GuardianPanelHost, avatar: (scene: Phaser.Scene, scale?: number) => Phaser.GameObjects.Container): string | null {
  const { registry } = scene.game;
  if (!onQuantumRoad(registry) || !(scene instanceof OverworldScene)) return null;
  const { epoch } = progressOf(registry);
  const { world, line } = passingLine(epoch);
  if (OverworldScene.guardianRoster().find((g) => g.avatar === avatar)?.world !== world) return null;
  markTold(registry, passingTold(epoch));
  return composed(`"${tr(line)}"`, `"${line}"`);
}

// --- Lines of the original road that say something else here ----------------------

// What the Lab says under its name.
export function labLine(registry: Registry): string | null {
  if (isUltraposition() || progressOf(registry).finished) return 'All the worlds are in the light, and every road is open.';
  if (!onQuantumRoad(registry)) return roadIsEarned(registry) && !wasTold(registry, GIFT.id) ? 'Bloch has found another road through the same worlds. Ask him.' : null;
  return lastLabIsOpen(registry) ? 'Somebody waits behind the last pass. You know the way.' : 'Your worlds, as they are when nobody looks. Somebody is calling from among them.';
}

// What is said at the far edge of a world.
export function goalLine(world: number, open: boolean): string {
  if (open) return world === 10 ? 'The last pass is open. A door stands behind it.' : 'The pass is open, and the light goes on.';
  return world === 10 ? 'Something stands in the last pass, and it knows you well.' : 'A golem stands in the pass, in the same way as you.';
}
