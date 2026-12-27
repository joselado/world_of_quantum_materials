# ULTRAQUANTUM_BUILD_TASK.md — the Ultraquantum edition, the plan so far

**Status: planning, begun 2026-12-27. Nothing of it is in the game yet.** The owner decides every point; what is marked as an assumption or a proposal is not decided. The present game stays as `DESIGN.md` and `WORLDS.md` describe it until this is built.

## The edition
- It opens after completing Epoch 3, and it has three quantum epochs of its own. Only after the third the true final boss appears.
- It is an after-game through quantum versions of the ten worlds, on roads of the same length as now.
- The last boss is a quantum AI, the creator of The Adapted and The Quantum Adapted. It waits in a room that looks like the Lab, as a deja vu.
- The path of a world is ultraquantum crystals, the AI guardian in the middle, more crystals, and an ultraquantum golem at the end.
- The road stays closed until the AI guardian is beaten. Then the real guardian offers the upgrades.
- At the end come the ten ultraquantum guardians in the machine's Lab, one by one in any order, and then the machine.

## The state in battle
- You press the meter in your turn and get three ordering questions, each with three options to click in order.
- If all are correct, the meter fills, you keep the turn and you activate the state. One mistake loses the turn.
- In the state a whirling aura turns around the crystal, and only attacks with an ultraquantum form can be used.
- The ordering questions come from the whole course in every world.
- Every enemy is always in the state, except the AI guardian in the middle of a world.
- An ultraquantum attack passes through normal clouds and passives, only for that hit. Their ultraquantum forms hold against it.

## Essence
- An upgrade costs qumatessence and the essence of its quasiparticle, one kind for each quasiparticle.
- Defeated ultraquantum enemies drop essence with a certain rate, which is higher if you win in the state.

## What each guardian offers, always at a cost
- Noether gives basic attacks their ultraquantum form.
- Bloch reveals portals in the normal worlds to closed ultraquantum locations, where the thing for Majorana drops. After the first payment they switch on and off for free. He also teleports between visited ultraquantum worlds.
- Dresselhaus lets you become a defeated ultraquantum crystal, which repairs part of the hits in the state (my proposal).
- Landau gives Analytic attacks their ultraquantum form.
- Majorana makes ultraquantum hybrids, each from two halves found in two different portals (my proposal).
- Anderson dopes in a defeated ultraquantum crystal, whose attacks you can then use in the state.
- Feynman lets you earn the levels of an ultraquantum attack again, with streaks of ordering questions, for example 1, 2 and 3.
- Kondo gives the clouds their ultraquantum form, and Franklin the passives.
- Skłodowska-Curie gives the Ultimates their ultraquantum form, the strongest upgrade and the last.

## The look
- It has to look beautiful, inspiring and exotic. The worlds are full of light, never gloomy, and there are no fractures.
- All ten worlds share one theme. The land, the trees and the road take the colours blue, violet and white, and the crystals and guardians keep their own colours.
- The sky is new. One white light stands in it with soft interference rings around it, and veils like an aurora hang over the horizon.
- World 1 is a deep blue and violet night full of light, and World 10 is almost white, like snow. The middle worlds go from one to the other, so the day runs backwards.
- The blue and the violet drift slowly over the land, once around in about a minute, like light through moving clouds. The sky and the road stand still.
- The road stays calm, with no pattern on it. In World 1 its two branches are blue and violet, for the two broken-symmetry states.

## What I assume, correct me
- The state lasts three rounds, and activating costs no swing. A lost turn means one swing.
- Ultraquantum attacks do double damage, which is never repaired. Wild crystals repair half of a normal hit, golems three quarters.
- Essence drops 1 time in 4, or 1 in 2 in the state. Golems always drop one. The first upgrades are cheap.
- The meter appears with Noether, in the middle of World 1.
- The whirl has the colour of your crystal, with a white core.
- The question before a wild fight stays, and keeps to the session of its world.

## Order of the work
1. Test pictures of Worlds 1 and 10 in a separate copy, and a first measurement of the frame. Made on 2026-12-28.
   - The trial is a patch on commit d7cf3fe, `~/.claude/plans/803c4219-9cd4-4f97-9ef7-22c9457ae5b9-drafts/look/trial.patch`, with the pictures beside it. The graphics card maps the colours by their brightness, and the sky is painted once. To see it, apply the patch in a separate clone and open the game with `?quantum=1`, or take pictures with `scripts/uq.mjs`. Only Worlds 1 and 10 have their own colours in it.
   - With the processor slowed four times, a walk holds 60 frames per second. In the one pair of runs on a quiet computer the look costs 0.2 to 0.4 ms more per frame on the graphics card and 0.2 to 0.3 ms on the processor. The drift of the colours came after this measurement. This has to be measured again on a quiet computer and brought down, and no real phone has been measured.
2. Write the rules into `DESIGN.md`, `WORLDS.md` and `STYLE.md`, and one sentence about the ordering questions into `CLAUDE.md`.
3. Build the battle with one enemy: meter, ordering questions, whirl, two upgraded attacks. You play it and judge if it is fun.
4. Write about 60 ordering questions. Each names the quantity that orders it, and a second reader checks the physics.
5. Add essence, the upgrades and the new save data, and tune all numbers with `npm run balance-sim`.
6. Build World 1 completely, with its AI guardian and golem. You judge it before the other nine.
7. Build Worlds 2 to 10, the portals, then the machine's Lab with the ten guardians, the last boss and the ending.
8. At each step, measure the smoothness, check the phone layout and run `npm run gate`. Finnish and the player documents come at the end.

## Still open
- The circular story, why the player knows the room, and the ending.
- What changes from one quantum epoch to the next, so that it is not only larger numbers, and whether the ten guardians are fought in each epoch or only after the third.
- The order of the worlds. Forward is the present direction, backward is still possible.
- How the last fight goes. My proposal is a machine that repairs all damage below a threshold per round, and falls only when three right orders measure it.
- What the ultraquantum form of each cloud and passive does exactly.
