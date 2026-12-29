// Proves that component-check and mapgen-check can fail. Each entry below is a
// fault a real change could introduce; it is put into a temporary copy of the
// game, the tests meant to see it are run on that copy, and they have to go red.
// An entry without `seenBy` is one for mapgen-check, on a tenth of its maps.
//
// A test that cannot fail reads exactly like a test that passes, so run this
// after changing component-check or the helpers it drives the game with, and
// add an entry here together with any new test. It is not part of the gate:
// it says nothing about the game itself.
//
// `because` is what the failure has to say: a copy that does not even start
// fails every test, and that is not the fault being seen.
//
// An entry whose `find` no longer matches the source exactly once is reported
// as stale, and fails too: a fault that is not planted proves nothing.
//
// Usage (from game/): npm run check-the-checks
//   -- --only save      faults whose name matches

import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { GAME_DIR, tempDir } from './lib/harness.mjs';

const FAULTS = [
  {
    name: 'the hidden edition is on from the start',
    because: /without the switch/,
    file: 'src/data/edition.ts',
    find: 'if (!shown && !(PUBLISHED && chosenBefore())) return;',
    put: 'shown = true;',
    seenBy: '^edition: hidden',
  },
  {
    name: 'changing the road forgets the other one',
    because: /first road|new/,
    file: 'src/ultraquantum/road.ts',
    find: 'walking: !progress.walking, away: left }',
    put: 'walking: !progress.walking }',
    seenBy: '^edition: the ultraquantum road',
  },
  {
    name: 'nobody has to beat an AI guardian',
    because: /holds the road/,
    file: 'src/scenes/OverworldScene.ts',
    find: 'if (this.guardianHolds() && ny < this.midTile.y && ny < this.playerTile.y) return false;',
    put: '',
    seenBy: '^edition: the ultraquantum road',
  },
  {
    name: 'an AI guardian does not take Not yet for an answer',
    because: /lets go of the player/,
    file: 'src/scenes/OverworldScene.ts',
    find: 'if (this.guardianHolds() ? this.challenged : onlyIfUnmet && met.includes(guardian.id)) return;',
    put: 'if (!this.guardianHolds() && onlyIfUnmet && met.includes(guardian.id)) return;',
    seenBy: '^edition: the ultraquantum road',
  },
  {
    name: 'a guardian never gets its ultraquantum form',
    because: /ultraquantum form/,
    file: 'src/ultraquantum/aiGuardian.ts',
    find: '!progress?.opened.includes(guardian.world)',
    put: '!progress?.fallen.includes(guardian.world)',
    seenBy: '^edition: the ultraquantum road',
  },
  {
    name: 'the edition leaves its own things in the original game',
    because: /what the save holds/,
    file: 'src/data/save.ts',
    find: '...(edition()?.layAside(data, findMaterialByName) ?? data)',
    put: '...data',
    seenBy: '^edition: one run',
  },
  {
    name: 'the edition comes on under somebody who plays the original game',
    because: /has begun to play/,
    file: 'src/scenes/TitleScene.ts',
    find: 'if (extended) void switchEdition(false);',
    put: '',
    seenBy: '^edition: one run',
  },
  {
    name: 'Superposition Mode takes back what the edition sold',
    because: /bought in Superposition Mode/,
    file: 'src/scenes/OverworldScene.ts',
    find: "[...new Set([...PLAYER_MOVE_IDS, ...owned('unlockedMoves')])]",
    put: '[...PLAYER_MOVE_IDS]',
    seenBy: '^edition: one run',
  },
  {
    name: 'one that stands up again throws the player back to the last fight',
    because: /beside the one that stands again/,
    file: 'src/ultraquantum/labLand.ts',
    find: '{ lab: true, regenerate: true }',
    put: '{ lab: true }',
    seenBy: '^edition: the land',
  },
  {
    name: 'a lost last fight takes the meter',
    because: /the meter after a lost fight/,
    file: 'src/ultraquantum/battle.ts',
    find: 'this.held || this.last ? progress.meter',
    put: 'this.held ? progress.meter',
    seenBy: '^edition: the last fight',
  },
  {
    name: 'the crystal chosen in the original game is lost in the edition',
    because: /the crystal chosen last/,
    file: 'src/ultraquantum/oneRun.ts',
    find: 'if (isTable(single) && same(out[field], single.standIn))',
    put: 'if (isTable(single))',
    seenBy: '^edition: one run',
  },
  {
    name: 'a wrong order costs no swing',
    because: /a wrong answer/,
    file: 'src/ultraquantum/battle.ts',
    find: 'this.host.loseTurn();',
    put: 'this.host.hold(false);',
    seenBy: '^edition: the trial',
  },
  {
    name: 'a round in the state is free when the state is left before its end',
    because: /the price of a round/,
    file: 'src/ultraquantum/battle.ts',
    find: 'if (this.inState) this.roundInState = true;',
    put: 'this.roundInState = this.inState;',
    seenBy: '^edition: the trial',
  },
  {
    name: 'the golem behind a portal opens the pass of the world',
    because: /the gates after visit/,
    file: 'src/ultraquantum/battle.ts',
    find: 'const { kept: gained, said } = portalReward(',
    put: "this.registry.set('rivalDefeated', { [this.world]: true });\n      const { kept: gained, said } = portalReward(",
    seenBy: '^edition: the notebook',
  },
  {
    name: 'the golem behind a portal stands at the entrance',
    because: /steps from the entrance|seen from the entrance/,
    file: 'src/ultraquantum/portalLand.ts',
    find: 'far[c.y][c.x] >= GOLEM_STEPS && Math.hypot(c.x - start.x, c.y - start.y) >= GOLEM_OFF',
    put: 'far[c.y][c.x] > 0',
  },
  {
    name: 'an ultraquantum attack is free',
    because: /its price/,
    file: 'src/ultraquantum/battle.ts',
    find: 'this.level -= meterCost(this.registry, moveId);',
    put: 'void moveId;',
    seenBy: '^edition: the trial',
  },
  {
    name: 'a hit reaches past the end of a part of an AI guardian',
    because: /a right answer/,
    file: 'src/ultraquantum/guardianFight.ts',
    find: 'return (this.slots - 1 - this.slot) * this.each;',
    put: 'return 0;',
    seenBy: '^edition: the AI',
  },
  {
    name: 'a golem that stands at no gate opens the way',
    because: /a golem at no gate/,
    file: 'src/ultraquantum/battle.ts',
    find: 'if (this.atGate) registry.set(',
    put: 'registry.set(',
    seenBy: '^edition: the AI',
  },
  {
    name: 'a level of an ultraquantum attack lands with a wrong order',
    because: /a level that was lost/,
    file: 'src/ultraquantum/upgradePanel.ts',
    find: 'if (right) finish(scene, offer);',
    put: 'finish(scene, offer);',
    seenBy: '^edition: what the guardians',
  },
  {
    name: 'a normal cloud holds against an ultraquantum hit',
    because: /normal protection/,
    file: 'src/scenes/BattleScene.ts',
    find: 'const cloudHolds = !quantum || !!this.getStatus(defenderIsPlayer)?.ultraquantum;',
    put: 'const cloudHolds = true;',
    seenBy: '^edition: what the guardians',
  },
  {
    name: 'a cloud goes with one of its essences missing',
    because: /one essence of three is missing/,
    file: 'src/ultraquantum/upgrades.ts',
    find: 'of.every((kind)',
    put: 'of.slice(0, 1).every((kind)',
    seenBy: '^edition: what the guardians',
  },
  {
    name: 'an ultraquantum upgrade takes no essence',
    because: /an upgrade and its price/,
    file: 'src/ultraquantum/upgrades.ts',
    find: '(held[kind] ?? 0) - essence',
    put: '(held[kind] ?? 0)',
    seenBy: '^edition: what the guardians',
  },
  {
    name: 'the camera of an ultraquantum attack goes past the painted arena',
    because: /look past the painting/,
    file: 'src/ultraquantum/camera.ts',
    find: 'export const FAR_ZOOM = 0.55;',
    put: 'export const FAR_ZOOM = 0.35;',
    seenBy: '^edition: the new attacks',
  },
  {
    name: 'the ultraquantum arena keeps a texture that is gone',
    because: /the attack stops when the arena is painted anew/,
    file: 'src/ultraquantum/wideArena.ts',
    find: 'backdrop.on(REBAKED, () => this.follow());',
    put: 'void REBAKED;',
    seenBy: '^edition: the new attacks',
  },
  {
    name: 'an ultraquantum attack of one quasiparticle has no animation',
    because: /visonLoop has no animation of its own/,
    file: 'src/ultraquantum/forms/index.ts',
    find: '  visonLoop: vison,',
    put: '  noVison: vison,',
    seenBy: '^edition: every attack',
  },
  {
    name: 'an ultraquantum attack leaves its light behind',
    because: /objects are left/,
    file: 'src/ultraquantum/fronts.ts',
    find: 'this.rope.destroy();',
    put: 'this.clear();',
    seenBy: '^edition: the new attacks',
  },
  {
    name: 'the ultraquantum road lies in the light of the original one',
    because: /the first ultraquantum world/,
    file: 'src/scenes/OverworldScene.ts',
    find: "this.light = this.lab ? 'lab' : this.into || this.place ? 'own' : this.quantum ? this.roadLight() : null;",
    put: 'this.light = null;',
    seenBy: '^edition: the light',
  },
  {
    name: 'the magnet of the last Lab is open too early',
    because: /the magnet is closed/,
    file: 'src/ultraquantum/labLand.ts',
    find: 'return y < gate.y || (y === gate.y && !this.open) ||',
    put: 'return y < gate.y ||',
    seenBy: '^edition: the land',
  },
  {
    name: 'one of the ten stands where nobody comes',
    because: /the land of the last Lab: the guardian of world 10/,
    file: 'src/ultraquantum/labMap.ts',
    find: 'guardians[Number(world)] = { x: mx',
    put: 'guardians[Number(world)] = { x: (Number(world) === 10 ? 9 : 0) + mx',
  },
  {
    name: 'the last opponent keeps a small hit',
    because: /a small hit is healed/,
    file: 'src/ultraquantum/lastFight.ts',
    find: 'last.setLife(this.roundStart);',
    put: 'void small;',
    seenBy: '^edition: the last fight',
  },
  {
    name: 'a node that strikes lies behind the menu',
    because: /the nodes that strike can be seen/,
    file: 'src/ultraquantum/thought.ts',
    find: '{ x: -22, y: 86 }',
    put: '{ x: 60, y: 86 }',
    seenBy: '^edition: the last fight',
  },
  {
    name: 'a mistake leaves the road lit',
    because: /a mistake darkens the road/,
    file: 'src/ultraquantum/lastFight.ts',
    find: 'this.found = 0;\n          giant.darken();',
    put: 'giant.darken();',
    seenBy: '^edition: the last fight',
  },
  {
    name: 'an ordering question does not shrink to the field',
    because: /stands from|is set at/,
    file: 'src/ultraquantum/orderingPanel.ts',
    find: 'made.height > FIELD_H - 2 * MARGIN && scale > 0.75',
    put: 'made.height < 0',
    seenBy: '^edition: ordering',
  },
  {
    name: 'the chosen language is not kept',
    because: /gone after a reload/,
    file: 'src/i18n/index.ts',
    find: 'window.localStorage.setItem(STORAGE_KEY, id);',
    put: 'void STORAGE_KEY;',
    seenBy: '^language:',
  },
  {
    name: 'the halo of an ability is not redrawn when it changes',
    because: /after setting the passive aside: \d/,
    file: 'src/scenes/panels/franklin.ts',
    find: '  scene.refreshPlayerCrystal();\n}',
    put: '}',
    seenBy: '^screen: abilities',
  },
  {
    name: 'a button makes no sound',
    because: /pressed in the Lab makes no sound/,
    file: 'src/ui/plates.ts',
    find: 'playPressSfx(text.style.backgroundColor === PLATE_PRIMARY);',
    put: 'void playPressSfx;',
    seenBy: '^sound:',
  },
  {
    name: 'the effects volume turns down the music',
    because: /arrived as/,
    file: 'src/audio/music.ts',
    find: 'this.musicBus!.gain.setTargetAtTime(musicVolume,',
    put: 'this.musicBus!.gain.setTargetAtTime(sfxVolume,',
    seenBy: '^sound:',
  },
  {
    name: 'names shrink with distance',
    because: /tiles away is \d/,
    file: 'src/scenes/OverworldScene.ts',
    find: 'const scale = Math.max(p.scale, Math.min(1, labelMinPx / c.labelPx));',
    put: 'const scale = Math.max(p.scale, Math.min(0, labelMinPx / c.labelPx));',
    seenBy: '^screen: names',
  },
  {
    name: 'the arrow keys do nothing',
    because: /nothing moved/,
    file: 'src/scenes/OverworldScene.ts',
    find: 'private heldDirection(): { dx: number; dy: number } | null {',
    put: 'private heldDirection(): { dx: number; dy: number } | null {\n    if (Date.now() > 0) return null;',
    seenBy: '^input: arrow keys',
  },
  {
    name: 'Space does nothing in a world',
    because: /did not offer 'Onward'/,
    file: 'src/scenes/OverworldScene.ts',
    find: 'if (!inPressGrace()) this.confirmAction();',
    put: '',
    seenBy: '^rival gate .win path. w5',
  },
  {
    name: 'a held key counts as many presses',
    because: /a held Enter went|the held key closed/,
    file: 'src/ui/keys.ts',
    find: 'if (event.repeat || ',
    put: 'if (',
    seenBy: '^input: (Enter|a held Space)',
  },
  {
    name: 'the Lab is entered before the step arrives',
    because: /before the step onto it had arrived/,
    file: 'src/scenes/OverworldScene.ts',
    find: '      this.hubOnArrival = true;\n      return;',
    put: '      this.hubOnArrival = false;',
    seenBy: '^input: Enter',
  },
  {
    name: 'an analytic move skips its question',
    because: /landed without its question/,
    file: 'src/scenes/BattleScene.ts',
    find: 'if (ANALYTIC_MOVE_IDS.includes(moveId)) {\n          this.turnLock = true;',
    put: 'if (moveId === "none") {\n          this.turnLock = true;',
    seenBy: '^input: battle',
  },
  {
    name: 'something invisible lies over the buttons',
    because: /a press opened nothing|does not reach it/,
    file: 'src/scenes/HubScene.ts',
    find: '    else this.maybeShowLabTip();\n  }',
    put: '    else this.maybeShowLabTip();\n    this.add.rectangle(427, 240, 854, 480, 0, 0.001).setDepth(9999).setInteractive();\n  }',
    seenBy: '^lab panels at text size 1$',
  },
  {
    name: 'a panel is laid out past the edge',
    because: /bottom \d+ > 480/,
    file: 'src/scenes/panels/hubStations.ts',
    find: '  y += hint.height + 16;',
    put: '  y += hint.height + 400;',
    seenBy: '^lab panels at text size 2$',
  },
  {
    name: 'one long blurb pushes its panel past the edge',
    because: /Rectangle reaches/,
    file: 'src/scenes/HubScene.ts',
    find: 'while (rightY + blurbText.height + reservedBelow > CANVAS_H - 10 && blurbBase > 9) {',
    put: 'while (rightY + blurbText.height + reservedBelow > CANVAS_H - 10 && blurbBase > 11) {',
    seenBy: '^every row at text size 2$',
  },
  {
    name: 'nothing is ever saved',
    because: /bought but not saved|was written as|never writes it/,
    file: 'src/data/save.ts',
    find: 'export function persistFromRegistry(registry: RegistryLike) {',
    put: 'export function persistFromRegistry(registry: RegistryLike) {\n  if (Date.now() > 0) return;',
    seenBy: '^(purchase|save)',
  },
  {
    name: 'one field is left out of the save',
    because: /never writes it/,
    file: 'src/data/save.ts',
    find: "    moveLevels: (registry.get('moveLevels') as Partial<Record<string, 0 | 1 | 2 | 3>>) ?? {},\n    carriedMoveLevels",
    put: '    carriedMoveLevels',
    seenBy: '^save',
  },
  {
    name: 'a damaged field is taken as it stands',
    because: /was taken as it stood/,
    file: 'src/data/save.ts',
    find: 'return fallback === undefined || fallback === null || kind(fallback) === kind(value);',
    put: 'return true || kind(fallback) === kind(value);',
    seenBy: '^save',
  },
  {
    name: 'a scene that was left stays deaf to the keyboard',
    because: /takes no keys/,
    file: 'src/ui/sceneChange.ts',
    find: 'if (scene.input.keyboard) scene.input.keyboard.enabled = true;',
    put: '',
    seenBy: '^cover:',
  },
  {
    name: 'a panel of the Lab closes on the press that opened it',
    because: /closed it again/,
    file: 'src/scenes/panels/listDetail.ts',
    find: '      if (!inPressGrace()) onClick();\n    },\n    columns.leftColW',
    put: '      onClick();\n    },\n    columns.leftColW',
    seenBy: '^phone: panels',
  },
  {
    name: 'a text size takes the second press',
    because: /set the text size to/,
    file: 'src/scenes/panels/hubStations.ts',
    find: '    if (inPressGrace()) return;\n    registry.set(key, value);',
    put: '    registry.set(key, value);',
    seenBy: '^phone: panels',
  },
  {
    name: 'Remove takes the second press',
    because: /took the impurity out again/,
    file: 'src/scenes/panels/anderson.ts',
    find: 'if (!inPressGrace()) removeImpurity(scene);',
    put: 'removeImpurity(scene);',
    seenBy: '^phone: panels',
  },
  {
    name: 'a list comes back on its first page',
    because: /is not the marked row/,
    file: 'src/scenes/panels/listDetail.ts',
    find: 'page === PAGE_OF_SELECTED ?',
    put: 'page === -2 ?',
    seenBy: '^phone: panels',
  },
  {
    name: 'the land takes the second press of a double click',
    because: /a double click on Farewell opened the map menu/,
    file: 'src/scenes/OverworldScene.ts',
    find: 'this.moving || inPressGrace() || !this.endsAtCliff()',
    put: 'this.moving || !this.endsAtCliff()',
    seenBy: '^overlook map: reset',
  },
  {
    name: "a met guardian's panel opens on the way back from the Lab",
    because: /opened unasked on the way back/,
    file: 'src/scenes/OverworldScene.ts',
    find: 'this.maybeAutoOpenMiddleDialogue(!this.afterBattle);',
    put: 'this.maybeAutoOpenMiddleDialogue();',
    seenBy: '^guardian row',
  },
  {
    name: 'a guardian is met under the cover',
    because: /met under the cover/,
    file: 'src/scenes/OverworldScene.ts',
    find: 'if (this.moving || this.leaving) return;',
    put: 'if (this.moving) return;',
    seenBy: '^cover:',
  },
  {
    name: 'a second scene is left running underneath',
    because: /scenes left running/,
    file: 'src/scenes/HubScene.ts',
    find: "changeScene(this, 'Overworld', { world, regenerate: this.takeWorld10Reshape(world) });",
    put: "this.scene.launch('Overworld', { world, regenerate: this.takeWorld10Reshape(world) });",
    seenBy: '^input: Enter',
  },
  {
    name: 'a won fight pays nothing',
    because: /qumatessence went from 100 to 100/,
    file: 'src/scenes/BattleScene.ts',
    find: "this.game.registry.set('qumatessence', newTokens);",
    put: 'void newTokens;',
    seenBy: '^battle round-trip: wild, won',
  },
  {
    name: 'a lost fight teaches nothing',
    because: /says nothing about what it taught/,
    file: 'src/scenes/BattleScene.ts',
    find: 'if (blurb && !won) line(DEFEAT_LESSON',
    put: 'if (blurb && won) line(DEFEAT_LESSON',
    seenBy: '^battle round-trip: rival, low HP',
  },
  {
    name: 'an error while the game boots',
    because: /console errors.*planted/,
    file: 'src/main.ts',
    find: 'installCanvasRenderer();\n',
    put: "installCanvasRenderer();\nsetTimeout(() => {\n  throw new Error('planted');\n}, 0);\n",
    seenBy: '^save',
  },
  {
    name: 'the player cannot walk back',
    because: /ArrowDown should have walked/,
    file: 'src/scenes/OverworldScene.ts',
    find: 'if (this.cursors.down.isDown || touch.dy > 0) return { dx: 0, dy: 1 };',
    put: '',
    seenBy: '^input: arrow keys',
  },
  {
    name: 'a wild crystal is walked through',
    because: /a wild crystal met nothing/,
    file: 'src/scenes/OverworldScene.ts',
    find: '    this.maybeTriggerEncounter(x, y);\n    this.maybeCollectToken',
    put: '    this.maybeCollectToken',
    seenBy: '^input: a step meets',
  },
  {
    name: 'the guardian is walked past',
    because: /introduced nobody/,
    file: 'src/scenes/OverworldScene.ts',
    find: '    this.maybeReachMiddle(x, y);\n    this.maybeReachGoal(x, y);',
    put: '    this.maybeReachGoal(x, y);',
    seenBy: '^input: a step meets',
  },
  {
    name: 'the guardian is met on their own tile only',
    because: /tiles from them introduced nobody/,
    file: 'src/scenes/OverworldScene.ts',
    find: '  private maybeReachMiddle(_x: number, y: number) {\n    if (y !== this.midTile.y) {',
    put: '  private maybeReachMiddle(_x: number, y: number) {\n    if (y !== this.midTile.y || _x !== this.midTile.x) {',
    seenBy: '^input: a step meets',
  },
  {
    name: 'the pass shows no prompt',
    because: /at the mouth of the pass|prompt/,
    file: 'src/scenes/OverworldScene.ts',
    find: '    this.updateGatePrompt();\n    this.updateGuardianPrompt();',
    put: '    this.updateGuardianPrompt();',
    seenBy: '^(input: a step meets|rival gate .loss. w1)',
  },
  {
    name: 'a world tells its story on every visit',
    because: /opened something again/,
    file: 'src/scenes/OverworldScene.ts',
    find: '      markWorldLoreSeen(this.game.registry, this.world);\n      persistFromRegistry(this.game.registry);\n      this.closeDialogue();',
    put: '      this.closeDialogue();',
    seenBy: '^world-reentry w2',
  },
  {
    name: 'a release is told at every crossing',
    because: /told something again/,
    file: 'src/scenes/OverworldScene.ts',
    find: 'if (!line || hasSeenStoryBeat(this.game.registry, completedWorld)) {',
    put: 'if (!line) {',
    seenBy: '^story: a release',
  },
  {
    name: 'a release still owed is lost',
    because: /did not open with the release still owed/,
    file: 'src/scenes/OverworldScene.ts',
    find: 'if (this.isRivalDefeated(this.world - 1)) this.showStoryBeat',
    put: 'if (this.world < 0) this.showStoryBeat',
    seenBy: '^story: a release',
  },
  {
    name: 'the second press of a double click counts',
    because: /half the taunt unread.*left the Lab by the door/,
    file: 'src/ui/pressGrace.ts',
    find: 'return performance.now() < until;',
    put: 'return until < 0;',
    seenBy: '^input: the second press',
  },
  {
    name: 'the Lab takes a press as it opens',
    because: /into the Lab opened a station/,
    file: 'src/scenes/HubScene.ts',
    find: 'armPressGrace(SCENE_GRACE_MS);',
    put: 'void SCENE_GRACE_MS;',
    seenBy: '^input: the second press',
  },
  {
    name: 'a release is told in a world already left',
    because: /already being left/,
    file: 'src/scenes/OverworldScene.ts',
    find: 'if (this.leaving) return;\n        this.dialogueActive = false;',
    put: 'this.dialogueActive = false;',
    seenBy: '^cover:',
  },
  {
    name: 'a long word runs into the power beside it',
    because: /runs into its power/,
    file: 'src/scenes/BattleScene.ts',
    find: 'rows.tooWide || ',
    put: '',
    seenBy: '^layout: move names',
  },
  {
    name: 'a removed impurity comes back',
    because: /after a reload the Lab found/,
    file: 'src/data/save.ts',
    find: 'ofTheSameShape(parsed, shape)',
    put: 'ofTheSameShape(parsed, defaults)',
    seenBy: '^save: an emptied',
  },
  {
    name: 'an emptied loadout is filled again',
    because: /after a reload the Lab found/,
    file: 'src/scenes/OverworldScene.ts',
    find: 'if (activeByOwner[owner] === undefined) {',
    put: 'if (!activeByOwner[owner]?.length) {',
    seenBy: '^save: an emptied',
  },
  {
    name: 'an older save keeps what it cannot run',
    because: /Full Reflection on two slots/,
    file: 'src/data/save.ts',
    find: 'data.activePassivesByOwner = withinSlots(data.activePassivesByOwner, data.passiveSlotsByOwner, superposition);',
    put: 'void withinSlots;',
    seenBy: '^save: what an older',
  },
  {
    name: 'a field of the save is not read back',
    because: /moveLevels came back/,
    file: 'src/data/save.ts',
    find: '    data.epoch = clampEpoch(data.epoch);',
    put: '    data.moveLevels = {};\n    data.epoch = clampEpoch(data.epoch);',
    seenBy: '^save',
  },
  {
    name: 'the game freezes at the end of a battle',
    because: /loop (has )?stopped|scenes left|did not end/,
    file: 'src/scenes/BattleScene.ts',
    find: '    let left = false;\n',
    put: "    let left = false;\n    this.time.delayedCall(1, () => {\n      throw new Error('planted');\n    });\n",
    seenBy: '^input: a held Space',
  },
  {
    name: 'a voice of the music is shorter than its loop',
    because: /music: \\"overworld:10\\" tone track sums to/,
    file: 'src/audio/music.ts',
    find: ': [{ midi, beats: loopBeats }];',
    put: ': [{ midi, beats: loopBeats - 0.5 }];',
    seenBy: '^music',
  },
  {
    name: 'the Modern music loses beats as it holds its notes',
    because: /music: \\"\w+\\" plays [\d.]+ beats of section/,
    file: 'src/audio/arranger.ts',
    find: "else if (mark === '-' && last) last.beats += step;",
    put: "else if (mark === '-' && last) last.beats += step / 2;",
    seenBy: '^music',
  },
  {
    name: 'the samples of the Modern music never arrive',
    because: /samples of battle:10 were not ready/,
    file: 'src/audio/sampleBank.ts',
    find: '    this.pending.get(key)?.done();',
    put: "    if (inst !== 'organ') this.pending.get(key)?.done();",
    seenBy: '^music',
  },
  {
    name: 'a Modern score is cut off by the next',
    because: /music is cut off as a battle begins/,
    file: 'src/audio/music.ts',
    find: 'const MODERN_TO_BATTLE: Fade = { out: 1,',
    put: 'const MODERN_TO_BATTLE: Fade = { out: 0.15,',
    seenBy: '^music',
  },
  {
    name: 'the music of a world begins again after every battle',
    because: /goes on from beat/,
    file: 'src/audio/music.ts',
    find: 'return left?.key === which ? left.beat : 0;',
    put: 'return 0;',
    seenBy: '^music',
  },
  {
    name: 'full screen is asked for as the finger lands',
    because: /"On" in Settings left/,
    file: 'src/scenes/panels/hubStations.ts',
    find: '              onRelease: true,\n',
    put: '',
    seenBy: '^phone and tablet',
  },
  {
    name: 'nothing is said where the browser has no full screen',
    because: /nothing is said/,
    file: 'src/ui/fullscreen.ts',
    find: 'if (isHandheldDevice() && !isFullscreen()) showHelp();',
    put: '',
    seenBy: '^phone and tablet',
  },
  {
    name: 'a browser that never answers for full screen goes unnoticed',
    because: /does not answer/,
    file: 'src/ui/fullscreen.ts',
    find: '    if (!entered) refused();',
    put: '',
    seenBy: '^phone and tablet',
  },
  {
    name: 'a setting forgets to reach the sound',
    because: /reached the sound as/,
    file: 'src/scenes/panels/hubStations.ts',
    find: "onPick: choose('musicStyle', p.value, () => music.setStyle(p.value)),",
    put: "onPick: choose('musicStyle', p.value),",
    seenBy: '^phone: every setting',
  },
  {
    name: 'the canvas is not measured again after a turn of the screen',
    because: /kept the wrong size after/,
    file: 'src/main.ts',
    find: '      game.scale.getParentBounds();\n      game.scale.refresh();',
    put: '',
    seenBy: '^screen: turning',
  },
  {
    name: 'the plates of the menus are too small for a finger',
    because: /is \d+ tall/,
    file: 'src/ui/touch.ts',
    find: 'export const TAP = 42;',
    put: 'export const TAP = 24;',
    seenBy: '^phone: the title',
  },
  {
    name: 'a touch beside a button is lost',
    because: /5 px below .* did not press it/,
    file: 'src/ui/touch.ts',
    find: 'return nearest ? [nearest] : hit;',
    put: 'return hit;',
    seenBy: '^phone: a world',
  },
  {
    name: 'a touch is read through the camera of the arena',
    because: /last stage: a touch/,
    file: 'src/ui/touch.ts',
    find: 'const at = camera.getWorldPoint(pointer.x, pointer.y, point);',
    put: 'const at = { x: pointer.worldX, y: pointer.worldY };',
    seenBy: '^phone: a world',
  },
  {
    name: 'the epoch tabs are too small for a finger',
    because: /bloch with three epochs: .* tall/,
    file: 'src/scenes/panels/bloch.ts',
    find: 'container.add(forFinger(tab));',
    put: 'container.add(tab);',
    seenBy: '^phone: the title',
  },
  {
    name: 'a button that gave up a line is too small for a finger',
    because: /on a long name: .* tall/,
    file: 'src/scenes/panels/listDetail.ts',
    find: 'forFinger(confirmBtn.setFontSize(`${px}px`));',
    put: 'confirmBtn.setFontSize(`${px}px`);',
    seenBy: '^phone: the title',
  },
  {
    name: 'a golem falls apart on a fine display',
    because: /another picture at a fine scale/,
    file: 'src/art/golem/atlas.ts',
    find: 'frame.width = frame.cutWidth = w / finer;',
    put: 'frame.width = w / finer;',
    seenBy: '^screen: a golem',
  },
  {
    name: 'a crystal stays blurred in a larger window',
    because: /a picture kept/,
    file: 'src/art/displayScale.ts',
    find: '    picture.repaint();\n',
    put: '',
    seenBy: '^screen: pictures',
  },
  {
    name: 'map: the row of the guardian opens beside its gap',
    because: /guardian's row|not a real chokepoint/,
    file: 'src/world/generators/shared.ts',
    find: '    const tip = mid.x + side * (open + 1);',
    put: '    const tip = mid.x + side * (open + 1) + Number(side > 0);',
  },
  {
    name: 'map: the throat of the pass is held for one row only',
    because: /throat/,
    file: 'src/world/generators/shared.ts',
    find: 'const THROAT_ROWS = 2;',
    put: 'const THROAT_ROWS = 1;',
  },
  {
    name: 'map: the road back does not meet the start',
    because: /road back/,
    file: 'src/world/generators/shared.ts',
    find: '  let off = 0;\n  for (let y = start.y + 1',
    put: '  let off = 2;\n  for (let y = start.y + 1',
  },
  {
    name: 'map: a wild may close the way',
    because: /wild/,
    file: 'src/world/wilds.ts',
    find: '  if (sides.length < 2) return true;',
    put: '  if (sides.length < 9) return true;',
  },
  {
    name: 'map: a cove of the sea has no water',
    because: /sea|tint/,
    file: 'src/world/generators/world6.ts',
    find: 'if (sea[at(x, y)] || x > edge)',
    put: 'if (x > edge)',
  },
  {
    name: 'map: the coast has no tide pool',
    because: /pool/,
    file: 'src/world/generators/world6.ts',
    find: '    punch: leaveTidePools,\n',
    put: '',
  },
  {
    name: 'map: the field has no hedgerow',
    because: /two states/,
    file: 'src/world/generators/world1.ts',
    find: '    punch: plantHedgerow,\n',
    put: '',
  },
  {
    name: 'map: the trunk grows no limb',
    because: /limb|branch/,
    file: 'src/world/generators/world4.ts',
    find: '  if (depth <= 0 ||',
    put: '  if (depth <= 9 ||',
  },
  {
    name: 'map: the plain corridor is one tile wide',
    because: /world corridor/,
    file: 'src/world/generators/fallback.ts',
    find: 'width: () => scale.tiles(CORRIDOR_WIDTH)',
    put: 'width: () => 1',
  },
];

const here = path.dirname(fileURLToPath(import.meta.url));
const i = process.argv.indexOf('--only');
const only = i === -1 ? null : new RegExp(process.argv[i + 1], 'i');
const AT_ONCE = 4;

const root = tempDir('qm-faults-');

function plant(fault, n) {
  const text = fs.readFileSync(path.join(GAME_DIR, fault.file), 'utf8');
  const hits = text.split(fault.find).length - 1;
  if (hits !== 1) return null;
  const dir = path.join(root, String(n));
  fs.mkdirSync(dir);
  for (const entry of fs.readdirSync(GAME_DIR)) {
    if (['node_modules', 'dist', '.check-artifacts'].includes(entry)) continue;
    fs.cpSync(path.join(GAME_DIR, entry), path.join(dir, entry), { recursive: true });
  }
  fs.symlinkSync(path.join(GAME_DIR, 'node_modules'), path.join(dir, 'node_modules'));
  fs.writeFileSync(path.join(dir, fault.file), text.replace(fault.find, () => fault.put));
  return dir;
}

function run(dir, pattern) {
  return new Promise((resolve) => {
    const args = pattern ? [path.join(here, 'component-check.mjs'), '--shards', '1', '--seed', '1', '--only', pattern] : [path.join(dir, 'scripts/mapgen-check.mjs')];
    const child = spawn(process.execPath, args, {
      env: { ...process.env, GAME_DIR: dir, QM_URL: '', QM_MAPS: '40' },
    });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('exit', (code) => resolve({ code, out }));
  });
}

const queue = FAULTS.filter((f) => !only || only.test(f.name));
if (!queue.length) {
  console.log(`check-the-checks: no fault matches ${only}`);
  process.exit(1);
}
let missed = 0;
let n = 0;
async function worker() {
  for (let fault = queue.shift(); fault; fault = queue.shift()) {
    const dir = plant(fault, n++);
    if (!dir) {
      missed++;
      console.log(`STALE   ${fault.name} -- its text is not in ${fault.file} exactly once`);
      continue;
    }
    const { code, out } = await run(dir, fault.seenBy);
    const reasons = [...out.matchAll(/^(?: {2}- |FAIL )(.*)$/gm)].map((m) => m[1]);
    const reason = reasons.find((r) => fault.because.test(r));
    if (code === 1 && reason) console.log(`seen    ${fault.name}\n          ${reason.slice(0, 200)}`);
    else {
      missed++;
      console.log(`MISSED  ${fault.name} -- ${code === 0 ? `${fault.seenBy ?? 'mapgen-check'} passed` : `it ended with code ${code} for another reason: ${(reasons[0] ?? out).slice(-300)}`}`);
    }
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
await Promise.all(Array.from({ length: AT_ONCE }, worker));
console.log(missed ? `check-the-checks: ${missed} fault(s) not proven seen.` : 'check-the-checks: every planted fault was seen.');
process.exit(missed ? 1 : 0);
