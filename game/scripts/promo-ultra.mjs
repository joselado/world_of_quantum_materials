// The scenes of the Ultraquantum edition for its trailer. promo.mjs films them, on a page
// that is loaded with `?ultraquantum`, and its ULTRA_CUT says in which order they stand.
//
// Every scene begins from the save of a run that has finished the original game
// (src/ultraquantum/start.ts) with the progress in the edition that the shot is about. The
// lengths are in thirtieths of a second, as in promo.mjs.

const TEN = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const ALL_BEATEN = Object.fromEntries(TEN.map((w) => [w, true]));

// The attacks of the montage: the move, a crystal that hosts it, the arena and the opponent,
// and the line that names it. The first worlds of this road are the dark ones, where the
// light of an attack is seen best.
export const ULTRA_ATTACKS = [
  ['thermalFluctuation', 'Niobium', 1, 'Graphene', 'Phonons', '#ffb27a'],
  ['magneticField', 'Yttrium Iron Garnet', 2, 'Iron', 'Magnons', '#ff8a8a'],
  ['plasmonPulse', 'Silver', 3, 'Lead', 'Plasmons', '#7de6ff'],
  ['entanglementSwap', 'Herbertsmithite', 4, 'YbRh₂Si₂', 'Spinons', '#8af0e2'],
  ['chiralCurrent', 'MnBi₂Te₄', 5, 'Gallium Arsenide', 'Chiral edges', '#ffe07a'],
  ['helicalCurrent', 'Bi₂Te₃', 6, 'Bismuthene', 'Helical edges', '#c79bff'],
  ['higgsOscillation', 'Niobium', 2, 'Manganese', 'Higgs modes', '#cfeeff'],
  ['decoherenceWave', 'Uranium Ditelluride', 4, 'Strontium Copper Borate', 'Majorana modes', '#f4f4ff'],
];
export const ULTRA_ATTACK_FRAMES = 110;
// From which second of each the trailer takes it, so that the blow lands in the shot.
export const ULTRA_ATTACK_FROM = [0.6, 0.6, 0.7, 0.5, 0.8, 0.8, 1.4, 0.9];
// How long the original light stays on the road that both games share.
export const ULTRA_TWIN_FRAMES = 86;
export const ULTRA_WORLD_FRAMES = 45;
export const ULTRA_PORTRAIT_FRAMES = 34;
export const ULTRA_GOLEM_FRAMES = 60;
const GOLEM_WORLDS = [2, 4, 7, 9];

async function begin(rec, progress = {}, fields = {}) {
  await rec.page.evaluate(
    async ({ progress, fields, ten }) => {
      const load = (p) => import(p);
      const [{ finishedOriginal }, { noteTold }, { findFormByName, findMaterialByName }] = await Promise.all([load('/src/ultraquantum/start.ts'), load('/src/ultraquantum/story.ts'), load('/src/data/materials.ts')]);
      const { registry } = window.__game;
      registry.remove('mapState');
      const all = { ...finishedOriginal(), storyScreensEnabled: false, tutorialTipsEnabled: false, musicStyle: 'mute', playerHp: 0, rivalDefeated: {}, ...fields };
      if (typeof all.playerForm === 'string') all.playerForm = findFormByName(all.playerForm) ?? findMaterialByName(all.playerForm);
      for (const [key, value] of Object.entries(all)) registry.set(key, value);
      const told = ['gift', 'lab', 'chamber', 'stage2', 'stage3', ...ten.map((w) => `origin${w}`), ...ten.flatMap((w) => [1, 2, 3].map((e) => noteTold(w, e)))];
      registry.set('ultraquantum', { ...registry.get('ultraquantum'), walking: true, opened: ten, told, ...progress });
    },
    { progress, fields, ten: TEN }
  );
}

async function until(rec, what, test, arg) {
  for (let i = 0; i < 500; i++) {
    if (await rec.run(test, arg)) return;
    await rec.skip(2);
  }
  throw new Error(`${rec.name}: ${what} never came`);
}

const myTurn = (rec) =>
  until(rec, 'the turn', (P) => {
    const s = P.scene('Battle');
    return s.scene.isActive() && !s.turnLock && s.moveMenu?.visible;
  });

// A world of the second road, the player `rowsBack` rows below one of its places.
async function land(rec, world, { place = 'goalTile', rowsBack, progress = {}, fields = {} } = {}) {
  // The way to a hill is walked straight, so its land is drawn anew until nothing lies on it.
  for (let i = 0; ; i++) {
    if (i === 40) throw new Error(`${rec.name}: no land with a free way`);
    if (i) await rec.reseed(`${rec.name} ${i}`);
    await begin(rec, progress, fields);
    await rec.start('Overworld', { world, regenerate: true });
    if (place !== 'midTile' || (await rec.run((P, rows) => P.freeWay('midTile', rows), rowsBack))) break;
  }
  if (rowsBack !== undefined)
    await rec.run((P, [place, rowsBack]) => {
      const s = P.scene('Overworld');
      if (s.dialogueActive) s.closeDialogue();
      P.standOn(s[place].y + rowsBack, s[place].x);
    }, [place, rowsBack]);
  // Whoever stands near fades in first.
  await rec.skip(24, ['stand']);
}

async function fight(rec, world, foe, progress, fields) {
  await begin(rec, { coherence: 100, meter: 1000, ...progress }, fields);
  await rec.run(async (P, { world, foe }) => {
    const { findMaterialByName } = await import('/src/data/materials.ts');
    P.start('Battle', { wild: findMaterialByName(foe), world, attackMultiplier: 1, isRival: false, ultraquantum: true, light: 'own' });
  }, { world, foe });
  await myTurn(rec);
}

const enterState = (rec) => rec.run((P) => P.scene('Battle').uq.toggle());
const throwIt = (rec, id) => rec.run((P, id) => P.scene('Battle').playerAttack(id, 1, true), id);

// A big attack in the state, from the throw on, without the interface.
async function bigAttack(rec, { id, carries, form, world, foe, frames, push }) {
  rec.shoot();
  await fight(rec, world, foe, { upgraded: [carries ? `${id} ${carries}` : id] }, {
    ...(form ? { playerForm: form } : {}),
    moveClassTuning: carries ? { [id]: carries } : {},
    unlockedMoves: ['thermalFluctuation', id],
    moveLevels: {},
    ultimateClassesUnlocked: { [id]: [carries] },
  });
  await enterState(rec);
  await rec.skip(80);
  rec.shoot({ clean: true, push });
  // The player is the one to begin.
  await rec.run((P) => {
    const s = P.scene('Battle');
    s.enemyStats = { ...s.enemyStats, velocity: 1 };
  });
  await throwIt(rec, id);
  await rec.record(frames);
}

const atTheEnd = { epoch: 3, unlocked: 3, passed: TEN };

export const ULTRA_SEGMENTS = {
  // One place in both lights: the first morning of the original game, and the same steps on
  // the same land in the Ultraquantum edition.
  async 'uq-twin'(rec) {
    for (const [walking, from] of [[false, 0], [true, ULTRA_TWIN_FRAMES]]) {
      await rec.reseed('uq-twin');
      await begin(rec, { walking }, { epoch: 1, playerForm: null });
      await rec.start('Overworld', { world: 1, regenerate: true });
      rec.shoot({ clean: true });
      await rec.skip(3 + from, ['walk']);
      rec.shoot({ clean: true, push: [1, 1.06, 427, 290] });
      await rec.record(walking ? 90 : ULTRA_TWIN_FRAMES, ['walk'], from, ULTRA_TWIN_FRAMES + 90);
    }
  },

  // The title without its buttons and the shade behind its small words.
  async 'uq-logo'(rec) {
    await rec.start('Title');
    await rec.run(() => {
      const visit = (o) => {
        if ((o.type === 'Text' && !/WQM Logo/.test(o.style.fontFamily)) || o.texture?.key === 'uq-title-words') o.setVisible(false);
        for (const c of o.list ?? []) visit(c);
      };
      window.__game.scene.getScene('Title').children.list.forEach(visit);
    });
    rec.shoot({ push: [1, 1.07, 427, 150] });
    await rec.record(300);
  },

  async 'uq-worlds'(rec) {
    for (const world of TEN) {
      rec.shoot();
      await land(rec, world, world === 10 ? { rowsBack: 8 } : {});
      rec.shoot({ clean: true, push: world % 2 ? [1, 1.1] : [1.1, 1] });
      // Past the sign at the entrance.
      if (world < 10) await rec.skip(16, ['walk']);
      await rec.record(world === 10 ? 75 : ULTRA_WORLD_FRAMES, ['walk']);
    }
  },

  // The player's crystal enters the state, and the whirl of light rises around it.
  async 'uq-state'(rec) {
    await fight(rec, 1, 'Nickel Oxide', { upgraded: ['thermalFluctuation', 'higgsOscillation'] });
    rec.shoot({ clean: true, push: [1.15, 1.7, 230, 330] });
    await rec.record(14, null, 0, 130);
    await enterState(rec);
    await rec.record(116, null, 14, 130);
  },

  // An ordering question of the meter, its three things pressed in the right order.
  async 'uq-order'(rec) {
    await fight(rec, 4, 'Graphene', { meter: 150, upgraded: ['thermalFluctuation'] });
    await rec.run(async (P) => {
      const load = (p) => import(p);
      const [{ showOrderingQuestion }, { ORDERING_QUESTIONS }, { stripMath }] = await Promise.all([load('/src/ultraquantum/orderingPanel.ts'), load('/src/ultraquantum/orderingQuestions.ts'), load('/src/ui/mathtext.ts')]);
      const scene = P.scene('Battle');
      scene.uq.host.coverField(true);
      const question = ORDERING_QUESTIONS.find((q) => q.order[0] === '$E(k) = ħv|k|$');
      P.order = question.order.map(stripMath);
      showOrderingQuestion(scene, question, () => {});
    });
    await rec.run((P) => [P.scene('Battle').logFrame, P.scene('Battle').logText].forEach((o) => o.setVisible(false)));
    rec.shoot({ push: [1, 1.15, 427, 230] });
    await rec.record(50, null, 0, 150);
    for (let i = 0; i < 3; i++) {
      // The panel takes no press for a moment of real time after it opens.
      if (!i) await new Promise((r) => setTimeout(r, 450));
      await rec.run((P, i) => {
        const button = P.visibleClickables('Battle').find((o) => o.text === P.order[i]);
        if (!button) throw new Error(`no button ${P.order[i]}`);
        button.emit('pointerdown', window.__game.input.activePointer, 0, 0, { stopPropagation() {} });
      }, i);
      await rec.record(i < 2 ? 16 : 60, null, 50 + 16 * i, 150);
    }
  },

  async 'uq-attacks'(rec) {
    for (const [i, [id, form, world, foe]] of ULTRA_ATTACKS.entries()) {
      const hosted = await rec.run(async (P, [id, form]) => {
        const M = await import('/src/data/materials.ts');
        return M.canHost(M.findMaterialByName(form).type, M.MOVES[id].class);
      }, [id, form]);
      if (!hosted) throw new Error(`${form} does not host ${id}`);
      await bigAttack(rec, { id, form, world, foe, frames: ULTRA_ATTACK_FRAMES, push: i % 2 ? [1.1, 1] : [1, 1.1] });
    }
  },

  async 'uq-maelstrom'(rec) {
    await bigAttack(rec, { id: 'maelstrom', carries: 'phonon', world: 4, foe: 'Bismuthene', frames: 150 });
  },
  async 'uq-cataclysm'(rec) {
    await bigAttack(rec, { id: 'ultimateCataclysm', carries: 'electron', world: 1, foe: 'Nickel Oxide', frames: 210 });
  },
  // One of the three Fibonacci hybrids and the attack that only they throw.
  async 'uq-weave'(rec) {
    await bigAttack(rec, { id: 'fibonacciWeave', form: 'Fibonacci Twisted MoTe₂', world: 1, foe: 'Iron', frames: 170 });
  },

  // The road up to an AI guardian, and then the ten of them alone in the dark.
  async 'uq-hill'(rec) {
    await land(rec, 5, { place: 'midTile', rowsBack: 14 });
    rec.shoot({ clean: true, push: [1, 1.08, 427, 290] });
    await rec.record(120, ['walk']);
  },
  async 'uq-portraits'(rec) {
    await begin(rec);
    await rec.start('Hub');
    for (const world of TEN) {
      await rec.run(async (P, { world, x }) => {
        const load = (p) => import(p);
        const [{ makeAiGuardian, ownColour }, { FX_TEX }] = await Promise.all([load('/src/ultraquantum/aiGuardian.ts'), load('/src/art/fxTextures.ts')]);
        const s = P.scene('Hub');
        P.portrait?.destroy(true);
        const dark = s.add.rectangle(427, 240, 854, 480, 0x07051a);
        const glow = s.add.image(x, 240, FX_TEX.glow).setDisplaySize(640, 640).setTint(ownColour(world)).setAlpha(0.3);
        P.portrait = s.add.container(0, 0, [dark, glow, makeAiGuardian(s, world, 4.4).setPosition(x, 244)]).setDepth(5000);
      }, { world, x: world % 2 ? 244 : 610 });
      rec.shoot({ push: [1, 1.05] });
      await rec.skip(12);
      await rec.record(ULTRA_PORTRAIT_FRAMES);
    }
  },

  // An ultraportal on the road, and a hybrid before it, for which it opens.
  async 'uq-portal'(rec) {
    // It stands on a side branch of the road. The land is drawn anew until the branch can be
    // seen from the front, with ground under the player two rows before it.
    for (let i = 0; ; i++) {
      if (i > 20) throw new Error('uq-portal: no land with its portal in front');
      await rec.reseed(`uq-portal ${i}`);
      await begin(rec, { walking: false, portals: 'on' }, { rivalDefeated: ALL_BEATEN, playerForm: 'Fibonacci Twisted MoTe₂' });
      await rec.start('Overworld', { world: 4, regenerate: true });
      const near = await rec.run((P) => {
        const { portal, walkable } = P.scene('Overworld');
        return !!portal && [-1, 0, 1].every((dx) => walkable[portal.y + 2]?.[portal.x + dx]);
      });
      if (near) break;
    }
    await rec.run((P) => {
      const s = P.scene('Overworld');
      if (s.dialogueActive) s.closeDialogue();
      P.standOn(s.portal.y + 2, s.portal.x - 1);
    });
    await rec.skip(24, ['stand']);
    rec.shoot({ clean: true, push: [1.4, 1.9, 440, 330] });
    await rec.record(110, ['stand']);
  },

  async 'uq-golems'(rec) {
    for (const [i, world] of GOLEM_WORLDS.entries()) {
      rec.shoot();
      await land(rec, world, { rowsBack: 4, progress: { passed: TEN } });
      rec.shoot({ clean: true, push: i % 2 ? [1.75, 1.4, 427, 160] : [1.4, 1.75, 427, 160] });
      await rec.record(ULTRA_GOLEM_FRAMES, ['stand']);
    }
  },

  // What stands behind the last pass, from far and from inside.
  async 'uq-house'(rec) {
    await begin(rec, { ...atTheEnd, fallen: [] });
    await rec.run(async (P) => (await import('/src/ultraquantum/lab.ts')).openLastLab(window.__game.scene.getScenes(true)[0]));
    await until(rec, 'the Ultralab', (P) => window.__game.scene.isActive('Overworld') && !!P.scene('Overworld').lab);
    await rec.skip(100);
    rec.shoot({ clean: true, push: [1, 1.25, 427, 190] });
    await rec.record(130, ['walk']);
    await rec.split('uq-hall');
    await rec.run(async (P) => {
      const { DOOR_ROW, MIDDLE } = await import('/src/ultraquantum/labMap.ts');
      const s = P.scene('Overworld');
      if (s.dialogueActive) s.closeDialogue();
      s.playerTile = { x: MIDDLE, y: DOOR_ROW - 6 };
      Object.assign(s.camPos, s.playerTile);
    });
    rec.shoot({ clean: true, push: [1, 1.2, 427, 190] });
    await rec.skip(20, ['walk']);
    await rec.record(130, ['walk']);
  },

  // The last fight in its three stages, each of them for a moment.
  async 'uq-last1'(rec) {
    await begin(rec, { ...atTheEnd, coherence: 100, meter: 1000, fallen: TEN, upgraded: ['tunnelStrike', 'higgsOscillation', 'magneticField'] }, { playerStats: { quantumness: 78, velocity: 78, correlation: 78 } });
    await rec.run(async () => (await import('/src/ultraquantum/lab.ts')).startLastFight(window.__game.scene.getScenes(true)[0]));
    await until(rec, 'the last fight', () => window.__game.scene.isActive('Battle'));
    // The blow that ends a stage, with next to nothing left of its life.
    const lastBlow = () =>
      rec.run((P) => {
        const s = P.scene('Battle');
        s.opponentHp = 1;
        s.playerHp = s.playerMaxHp;
        s.playerAttack('tunnelStrike', 1, false);
      });
    const reached = (stage) => until(rec, `stage ${stage}`, (P, stage) => P.scene('Battle').uq.last.stage === stage, stage);
    const great = () =>
      rec.run((P) => {
        const s = P.scene('Battle');
        s.playerHp = s.playerMaxHp;
        s.playerAttack('higgsOscillation', 1, true);
      });
    const look = { clean: true, push: [1, 1.12, 500, 210] };
    await myTurn(rec);
    await rec.skip(24);
    rec.shoot(look);
    await rec.record(20, null, 0, 150);
    await great();
    await rec.record(130, null, 20, 150);
    rec.shoot();
    await myTurn(rec);
    await lastBlow();
    await reached(2);
    await myTurn(rec);
    await rec.skip(24);
    await rec.split('uq-last2');
    rec.shoot(look);
    await rec.record(20, null, 0, 90);
    await lastBlow();
    await rec.record(70, null, 20, 90);
    rec.shoot();
    await reached(3);
    await myTurn(rec);
    await rec.skip(24);
    await rec.split('uq-last3');
    rec.shoot(look);
    await rec.record(20, null, 0, 150);
    await great();
    await rec.record(130, null, 20, 150);
  },
};
