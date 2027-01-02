# Quantum Materials RPG — Design Document

Living document, the single current source of truth for the game. Edit this directly
as the game evolves instead of writing a new plan elsewhere. Companion to `STYLE.md`
(how things look) and `CODEMAP.md` (where things live in the code -- function names,
patterns, exact file locations to check before making changes).

## 1. Core loop

Overworld exploration (walk around, talk to NPCs, find wild encounters) → turn-based
battle → earn qumatessence + attribute growth → return to overworld to progress, pay
guardians for new abilities, or advance to the next world.

**The game is about the crystals, not a trainer who catches them.** There is no
separate human protagonist commanding a roster of creatures Pokemon-style — the
player-controlled overworld avatar *is* a crystal, one entry out of the same
material roster the wild encounters are drawn from (currently Silicon, the
semiconductor/tutorial-baseline type). Guardians (§5) remain NPC characters the player
talks to, but the thing you walk around the world and fight battles as is a
material, matching the crystal already used for the player's side of every
battle.

## 2. World map — 10 worlds + hub

One world per course topic, in the order of the sessions.
Each world's name, terrain, palette, light and story are `WORLDS.md`'s; this table
owns the topic mapping, the wild pools and the progression gates.

**The maps are under active revision.** The map shapes below are being fine-tuned
and are open for change rather than fixed; `WORLDS.md`'s header carries the same
note for the terrain and palette side. The topic mapping, the wild pools and the
progression gates are not part of that revision and still hold.

**The gate out of a world is the same in all ten.** Each map has one goal tile at
its far end; standing on it raises a prompt, and taking that prompt
(`OverworldScene.confirmGate`) fights that world's rival crystal the first time
and crosses the pass to the next world every time after, which is the flow §4
describes from the battle side. World 10's rival is three fights in one scene
(§6), and World 10 ends in the finale panel instead of a crossing. Every world also carries a backward door on its own start tile, out
to the world before it, or to the Lab from World 1. No world has a puzzle or a
movement gate of its own.

**The ten worlds are one country in the sea**, as on the map, with a shore at each end of the road. Asked by the
owner on 2027-01-01, "the idea is to give a feeling that everything is connected". One wakes up in World 1 in a
round place on a cape (`world/shore.ts`), with a bay of the sea to the left and to the right, since the camera looks
north and a sea right behind the player would never be seen. The road leads north in view, and the place ends about six rows away. The way
back to the Lab is offered at the south end of this place, two rows behind the spot where one wakes up, and only to a
player who has turned around. The other shore is the one behind World 10, in sight from its first step and behind its golem. Both are there in both
games and on both roads. No save holds a map, so every run finds the shore when World 1 is opened.

**A beaten rival can be stood back up, from the end of the road.** Once The Adapted has
fallen, World 10's road leads through the pass into an open place with the map of all worlds lying in
the middle of it (WORLDS.md §4), and that map is something the player can use. Beside it the prompt
offers to study it, and a click or tap on the map does the same. What is read there stands over the map,
which stays in view: first the ending (§5), and then, behind its large button, the map's own page
(`scenes/panels/overlook.ts`), whose large button is the way forward, the next epoch. Ruled by the
owner on 2027-01-01: the map stays in view, the next epoch gets the large button, and setting a rival up
again is on a second page. No wild crystal and no pickup is
in this place. That second page, behind "Set a rival up again", is a menu of the ten worlds. Picking a world whose rival has fallen offers "Reset this
rival", which clears that world's `rivalDefeated` entry. A cleared epoch stays cleared, since
the save keeps the highest one in `clearedEpoch`, and with it its after-story chapter and, after the third, the ultraquantum road. The world is then
exactly as it was before the fight: its rival stands in the pass again, the pass is shut, and
the fight is there to be taken once more, paying the rival stake again on a win (§4). The
passes follow that one flag: the Story station masks that world's
pass and release chapters until the rival falls again (unless it stands beaten in another epoch,
since a chapter once read is not lost by beginning the next), and the Lab door's first-trip destination
(`HubScene.highestUnlockedWorld`) falls back to the earliest world whose rival stands. What the
player has already reached stays reached: worlds beyond a reset pass remain visited, so Bloch
still folds the player to them, and they can be walked back into through their own backward
doors. Resetting The Adapted itself shuts the open place, with the map and its pages in it, since it
is there only while The Adapted is beaten; the player is put back at the pass mouth
facing it.

**The whole road can be walked again: epochs.** The first page of the map says which pass over the
worlds this is, "Epoch N of 3" (`data/balance.ts`'s `Epoch` for the numbers, `data/epochs.ts` for the
state). An epoch is one full pass over the ten worlds, the way a training epoch is one full
pass over a training set. Epoch 1 is the game as first played. Once all ten rivals of the
latest epoch have fallen the large button of the ending reads "On to Epoch N+1". It leads to this page,
which says what begins anew and what is kept, and whose large button is "Begin Epoch N+1". So no epoch
begins on one press, nor on a quick double one. The new epoch starts where the
game itself did: the player is put in World 1 with no rival fallen and no other world reached,
so the worlds are walked in order again, each pass opened by beating its rival. It asks for
all ten rather than The Adapted alone because Bloch folds the player to any world reached in
the epoch: World 10 can be reached, and its rival beaten, with other passes still held. While a rival of the
latest epoch stands, here or by being set up again, the large button is "See which rivals stand" and leads to the second page.
Where the next epoch has begun before, the ending reads "On to Epoch N+1" too and the large button of the page is "Go to Epoch
N+1", also with a rival standing here. It finds that epoch as it was left, in its World 1, and is free, as beginning
it is, so it pays for no destination at Bloch and his prices hold. With Epoch 3 cleared the large button is "Step back". A
later epoch makes every opponent stronger and longer lived, raises every stake, and changes
what the rivals throw (§3, §4, §6); a cleared one is answered at the map by the after-story
(§5). After the third comes the Ultraquantum edition, with three quantum epochs of its own (§11).

Each epoch keeps its own progress, and none is lost by beginning the next. Which rivals have
fallen and which worlds have been reached are recorded per epoch (`rivalDefeated` and
`visitedWorlds` are the current epoch's; the others wait in `epochProgress`), so the epoch
left behind stays exactly as it was, its open place too. Bloch is the way between them (§5), and the map at the end of World 10 goes to the
next one: his table shows one unlocked epoch at a time, and travelling to a world of another epoch moves
the player onto that epoch. Everything else the player owns is theirs in every epoch: stats,
moves, forms, passives, qumatessence, and the destinations already paid for at Bloch. Once a
second epoch is unlocked, which in Superposition Mode is from the start (§7), every world's top-left
label carries the epoch on a second line
("Epoch 2 of 3"), since the same world can then be stood in at more than one.

| World | Course topic | In-game name (`WORLD_NAMES`) | Wild material archetypes |
|---|---|---|---|
| 0 (Hub) | — | "The Lab" — guardian's house, Qumatex | — |
| 1 | Second quantization, mean-field, SSB | **The Mean Fields** | Free fermion, itinerant/local-moment magnets, ferroelectrics, a charge density wave, a superconductor, trivial ionic band insulators |
| 2 | Symmetries, tight-binding, effective models | **The Periodic Desert** | Metals, semiconductors and band insulators |
| 3 | Topological band theory | **The Winding Borders** | Quantum spin Hall insulators, bulk and monolayer alike |
| 4 | Integer and fractional quantum Hall effect | **The Storm Flats** | Landau-level materials, an intrinsic zero-field Chern insulator |
| 5 | Superconductivity, Nambu, Majorana | **The Vortex Glacier** | s-wave SC, triplet SC |
| 6 | Classical magnetism, magnons | **The Restless Coast** | Ferro/antiferromagnets, magnon wave-riders, a multiferroic |
| 7 | Entanglement, tensor networks | **The Entangled Canyon** | Dimer, Haldane and kagome quantum magnets |
| 8 | Quantum magnetism, spinons, Kondo | **The Screened Lakes** | Spin liquids and two Kondo-lattice heavy-fermion compounds |
| 9 | Excitations and defects | **The Defective Volcano** | Defect-bound states, impurity resonances, a couple of ferroelectrics with no course topic of their own, plus every non-hybrid material from worlds 1-8 |
| 10 | ML for quantum materials | **The Devouring Mirror** | Every hybrid-recipe crystal, and only hybrid-recipe crystals, plus the final boss, fought in three stages (§6): the Adapted, which transmutes live in battle to mirror the player; the Model of You, the finished record of them; the Quantum Adapted, the environment that measured them |

Each world's overworld *map shape* (not just its biome skin) is its own physics motif too,
generated fresh every visit by `game/src/world/generators/world<N>.ts` (dispatched from
`game/src/world/mapgen.ts`'s `generateWorldMap`, see CODEMAP.md):

| World | Map shape |
|---|---|
| 1 | Open field in two halves that are not alike. On the way to the guardian there is one great parting: a wood opens out of nothing in the middle of the field, widens, and closes again, and while it stands the field is two broad fields of different colour with no way between them, the two degenerate symmetry-broken ground states. They have about the same ground, since the two states have the same energy. The player picks one by picking a side and cannot unpick it until the wood ends. Past the guardian the two states lie side by side as two domains in one wide field, and a long hedge slants between them, the domain wall. The hedge has a gap or two, where one may change sides, and the tint goes out toward a gap from both sides, since the order parameter goes through zero from one state to the other |
| 2 | Open sand in a grove, with the lattice standing in it: impassable palms on a strictly periodic array, carrying a two-atom basis across the map (a narrow aisle within each cell, a wide one through to the next), so the player walks through the periodic array of scatterers rather than along a path beside it. Thickets of the same grove stand on a superlattice whose two vectors are one cell across and two or three rows along, to the left and to the right. Each thicket is the same rhombus with its sides along the two vectors, or two of them grown together, so the lanes between them run aslant and cross at sharp turns, and at every crossing stands the same pair of palms. The outer edge of the sand follows the same directions. No palm and no thicket is ever off its site. What varies is which sites carry a thicket, which are open sand with the palms of the lattice, which belong to the grove outside, how steep the lanes are, and where in the crystal the player entered |
| 3 | A net of winding ledges between colored domains (a bent Voronoi partition, each domain a distinct bulk topological phase). The walkable ground always runs between two domains of different topological invariant, since an edge state exists only where the invariant changes. The entrance, the guardian and the pass lie each between a pair of domains, so one ledge leads through each of the three. The two domains beside the guardian reach the sides of the map, and between the landmarks the ledges are a net with several domains to go round, and every ledge of it leads on to another. A border goes on to the side of the map as long as the two phases do, and there, as wherever two phases touch with no room to walk, it is a thin lit line. Deliberately the narrow world of the ten -- the edge state is the only place you can stand, so what opens it up is the choice between the ledges, rather than any extra width of walkable bulk |
| 4 | Two floods, one on each side of the guardian, and a road along each of their shores, since nothing crosses the bulk of a quantum Hall state and the current runs along its edge. One flood is great and the other smaller, each lies to its own side of the way, and no two have the same outline. The land follows the shores, so the outline is a wide ring and a small one. Now and then a dam of ground runs across the great flood |
| 5 | One broad ice sheet with a lattice of vortex pits punched clean through it. The pits are round and all of one size, since each vortex carries one flux quantum and the material sets its size, and they stand on a triangular lattice (Abrikosov's), since the vortices repel each other. So the road parts and closes between them all the way, and the player winds around vortices because the geometry leaves no way through, not because a spiral was drawn to follow. What varies per visit is how the lattice is turned and where in it the player comes in, and the shores of the sheet. A site with no room for a whole pit stays empty. The pit centres come back as feature cores, each with the radius it was punched at, and the surround draws the whole vortex across the pit: a bowl darkening to a normal core where the trapped flux glows, and the persistent supercurrent spiralling around it, turning slowly in the same sense in every pit |
| 6 | A coast walked north along its beach, one leaning strip of shingle between checkered rock on the left and open sea on the right. The foot of the rock runs on nearly straight, and the sea comes in and goes out in wide bays. The guardian stands nearer to the rock, where the sea reaches in farthest. From both passes the beach opens at once along the rock and slowly along the water. Long lagoons of the same sea lie in the beach along the shore, two abreast, and part it into strands that come together at the ends of the lagoons. Which side is which is settled against the finished grid, so whatever the shared passes block on the sea side is water; and the entry throat runs on behind the start tile to the grid's edge as the visible way back |
| 7 | Four or five parallel lanes, each a chain of rock islands (a tensor network's sites), linked by rungs that are bridges of rock (bonds) over a canyon -- a real network, not one path with spurs. It is the full square net with about one bond in six left out, and none is left out whose loss would leave an island at the end of a road: with any one island taken away, the others still hang together. One bond of the guardian's own lane is left out in each half, so nobody walks straight through. The islands are irregular, the bridges straight, and the guardian stands on the one island that joins the two halves |
| 8 | A grassy shelf among lakes, with round lakes of every size in it. The shelf enters wide and closes as a trend, with both shores winding and bitten into round coves, to a much narrower one by the goal, which is the world's escalation written into its floor (a shelf that does not narrow is rolled again). One great lake lies in each half, and the shelf parts around it and rejoins past it (fractionalization); smaller lakes lie wherever there is room. A lake is the screening cloud of one local moment: round, since the screening is the same on every side, and of a size of its own, since the cloud is larger the lower the Kondo temperature of its moment. Every lake's centre is returned as a feature core, where the surround burns the moment |
| 9 | A slanted plain of scorched clay with a jagged edge, carrying two kinds of defect: substitutional patches, each rendered with one of worlds 1-8's own biome look (a borrowed defect "type") and changing nothing about the shape, and vacancies gathered into rows, broken streams of lava in the gap where the lattice is missing. All the streams of a map lean the same way, since vacancies line up along a direction of the crystal, and one crosses between them through the gaps. A long one lies in each half and shorter ones wherever there is room. Around the plain there is lava as well, which comes in along the same direction and leaves slanted spurs, and at each end the plain breaks off abruptly on one side of the pass and slowly on the other. A patch lies whole on the near side of the goal row, which the ground past the map's end repeats |
| 10 | The world of the player's own crystal, folded into a mirror. The shape comes from whichever of worlds 2-8 matches the main type of the player's *current* material (e.g. a superconductor-type player gets world 5's vortex-pitted ice sheet), and a crystal without a type gets World 2's. One half of that map is kept, and its exact mirror image stands on the other side of a line up the middle, on which the entrance, the guardian and the pass lie. The part before the guardian and the part behind can be of different sides of the borrowed map, but for a coast, whose image is a beach with the sea on both sides or with rock on both sides. A road of the borrowed map that ends at the line meets its own image there, so the roads part and come together in pairs. A map that looks like a face, meaning two holes side by side over a single one, is rolled again, as is one with fewer than three things to walk around |

**A world is ground with things standing in it, not a route drawn on a background.**
Most of them paint a wide field first and then punch that world's own impassable
features into it -- palms, vortex pits, lagoons, lakes, vacancies. The Storm
Flats' branches, the Entangled Canyon's network and the ledges of World 3 are the walkable
ground themselves. What that buys is a player who is somewhere rather
than on a path: the walkable ground runs about 40-55% of the grid's width in most worlds
and 32-38% in the canyon and between the domains, against a corridor's 20-25%, and the features are what the physics is carried by. World 3
is the deliberate exception and stays narrow, because a walkable bulk would contradict the
one thing bulk-boundary correspondence says; it gets its freedom from the ledges round its
domains instead. `MAPSHAPE_BUILD_TASK.md` holds the per-world
design and the band each is measured against (`npm run mapshape:measure`).

**Every world has a figure of its own, and several roads lead through it.** No two worlds share
an outline: World 1 is one great parting and a wall between two domains, World 2 lanes along the two slanted directions of a lattice with thickets on its sites, World 3 a net of winding borders, World 4 two rings round a great flood and a smaller one, World 5 round
pits of one size on a triangular lattice, World 6 a leaning beach along a straight rock, parted into strands by long lagoons, World 7 a network of square meshes, World 8 round lakes of
every size in a shelf that closes, World 9 a slanted plain with broken streams of lava that all lean as it does, World 10 one half of such a figure and its exact mirror image. What they have in common is that one can take different roads and that all of them
arrive. No walk ever has to go back south. **No road ends in nothing**, in any of the ten: what is behind a
mouth and leads nowhere is closed when it is deeper than three tiles, down to a bay of two
(`generators/roads.ts`'s `closeDeadEnds`). **The guardian stands in the middle of the way**, between 0.43 and
0.57 of it in every world, asked by the owner on 2026-12-31 ("the guardian should be in the middle always"). How many roads there are, how long they are and how far one held key carries is a
matter of each figure, and `npm run mapgen:check` holds the numbers world by world
(`ROAD_WORLDS`). `npm run mapshape:measure` says whether each world can be told by its outline alone.
`ROADS_BUILD_TASK.md` has the reasons for each figure, the numbers and the open choices.

**All ten worlds stand on a larger grid** than the base one, 1.5 times as wide and 1.2 times as long at every world
size (`data/settings.ts`'s `ROOM` and `ROOMY_WORLDS`). Roads and islands keep the size they have
elsewhere, and there are more of them, since the picture shows as much of a large world as of a
small one. World 10 has the grid of the world it borrows, and its rolls of the wilds.

**The wild crystals lie as dense on the larger grid as on the other.** A row of ground is offered one
roll of a wild on the base grid, and 1.4 on the larger one (1.6 in World 2, 1.5 in World 3, 1.1 in World 4, 1.65 in World 5, 1.6 in World 6, 1.35 in World 7, 1.5 in World 8, 1.7 in World 9), and the least number of
wilds and the number of pickups grow by the same factor and by the length. So there are more wilds and more
qumatessence in all, with about as many for the ground, within a quarter, and for ten steps of the way, within two fifths. Each road is offered its share of them
(`generators/shared.ts`'s `deriveRows`), so none is empty by design and none is crowded.

Punching features into ground has one rule that is not negotiable, and `placeIsland`
(`generators/shared.ts`) owns it: a **clearance** of at least invariant A's two tiles survives on every side of
every feature, checked against the grid as it stands, so one pass keeps a feature off the
field's edge, off its neighbours and off the grid boundary at once. Features go in after the
shared passes, by the shape's own `punch`, so their clearance is measured against the finished
ground. Two consequences worth
knowing before adding a feature to a world: a shape that cannot place the feature it is
*named* for is rolled again, so a Vortex Glacier can never be a map with no vortex in it, and two features cannot stand closer than their
own radii plus that clearance -- asking for a denser scatter than that does not produce
more features, it produces features that reject each other.

Every shape is then tapered at both ends by a shared pass (`generators/shared.ts`'s
`narrowGoalPass`/`openStartMouth`): the ground narrows to a three-tile throat at the goal
and opens out of the same throat at the start, so world N's entry is the same piece of
geography as world N-1's exit. The throat is three tiles wide for two rows. Beyond it each
shore opens over its own number of rows and along its own curve. Worlds 3 and 7 shape only the throat. The narrowing is permanent terrain, present whatever the
gate's state, and nothing spawns inside either pass -- neither wild encounters nor
qumatessence. The taper stops short of the guardian's row, since it runs after the
clearing is made and would otherwise overwrite the row that forces every route through the
guardian. World 1's backward exit stays a door rather than a pass: it leads to the Lab,
which is not a place, and that is the game's one non-geographic boundary. The rows behind
the start tile count as pass rows too (`passZoneRows`): every world after the first carries
its entry throat on through them to the grid's near edge, so the road to the world before
is there to be seen, nothing spawns on it, and the way back is offered anywhere along it, to a
player who has turned toward it. On arrival nothing offers to go back. It may wind by a tile.

Every shape still obeys the same two rules regardless of its own motif: no walkable segment
is ever narrower than 2 tiles (so a wild encounter spawned on the path can never fully block
it), which is tested as no single tile outside the passes, other than the guardian's own,
being one that every route has to cross (`generators/shared.ts`'s `unavoidableTiles`); and
that world's guardian tile is a forced, verified chokepoint -- every route from the
entry point to the goal is provably routed through it (`generators/shared.ts`'s
`openGlade`/`verifyChokepoint`), not just placed near the geometric middle of one of
several possible routes. The guardian's row is the crest of two headlands, thick at the root and
thin at their points, and between them lies a round clearing, the only way across: seven tiles wide in
every world, five at Nano. It lies in the middle of the way, and nothing else is placed or spawns beside the guardian. No wild stands where it would, together with the wilds already there, split
the open ground in two (`world/wilds.ts`'s `keepsWayOpen`), so wilds can never close a way,
neither at generation nor on a refill. World 10's shape is keyed off the player's own form, so transmuting
(Dresselhaus) or fusing (Majorana) into a new one re-rolls it: immediately and without leaving
the world when it happens while standing there. In the Lab, with a World 10 map still in
progress, the form at the moment of going out decides: a form that gives another shape lays out
a new map, and one that gives the same shape goes back to the old one, so a form tried and
changed back costs nothing.

**Respawning.** A world refills itself while the player walks it, so a map that has been
picked clean doesn't stay a dead corridor: on every step the player takes, wild crystals
drift back in and qumatessence condenses again on ground that has left view
(`OverworldScene`'s `refillHidden`, run from the step itself since which ground is hidden can
only change when the player moves). Everything comes back **outside the drawn world**
in either direction -- ahead of the player past the far edge of their field of vision, or
behind them past the camera, both margins derived from the projection rather than fixed row
counts. Nothing may ever appear within view: something that pops into existence in front of
the player is a spawner rather than a world. Refilling behind as well as ahead is what lets a
player walk a corridor back and forth and always find more; a rule that only reached ahead
would leave the stretch already walked permanently bare and stop refilling at all near the
north end of a map. A respawn obeys every rule the original scatter does: never in a pass,
never on the start/goal/guardian tile, never on ground cut off from the route, one wild per
row at most, never in a walkable run narrower than 2 tiles and never where the wilds together
would close a way, and drawn from the same
`getWildPool(world)` the generator drew from --
so World 10 keeps respawning hybrid-recipe results only, and World 9 the whole non-hybrid
roster.

**A map gives back without limit; at any one instant it holds only what it stood
up.** Both kinds carry exactly one ceiling, and it is a *concurrent* one: wilds refill toward
the population that map was generated with, which is what the Settings station's
encounter-density preset sets, and qumatessence toward its own initial scatter count.
Respawns replace what was taken rather than outpacing the setting, and a player walking the
same corridor long enough can always find more of both. The wild ceiling has a floor, four
wilds at Normal and above and one at Low: the density preset is a per-row chance, so a map can
roll few wilds or none, and since the ceiling is read off that scatter such a map would stay
poor for the whole visit. What the rolls left short of the floor is stood up outright.
Both ceilings live in the map snapshot (§7's `saveMapState`/`restoreMap`), so a round trip
through battle or the Lab resumes the same half-refilled world rather than a fresh one.

**Farming is intended, and the reason is thematic rather than economic.** The wild crystals
are tests, the golem holding a world's pass is the exam, and grinding encounters is studying
for it. On a harder run a player may genuinely need to farm to be ready for a rival, and the
game must let them: an unbounded corridor is the difference between "prepare and come back"
and "you should have prepared earlier." That is also why capping pickups would protect no
number even if it were wanted -- a battle's own stake (§5) pays 50 in World 1 against roughly
9 qumatessence scattered over that entire map, and 200 in World 10 against roughly 260, so a
whole map of World 1 pickups is worth a fifth of one fight. Income comes from fighting, and
fighting is the game.

World names follow the naming law of `WORLDS.md` §1, a physics word and a terrain word that are
both visible on the screen (check
`WORLD_NAMES` and `WORLD_RIVALS` together when naming a world -- a mismatched rival name is
easy to miss if only one table is updated). Every rival 1-8's own name (and, per-type, World
9's `RIVAL_9_NAMES`) instead follows "Polycrystalline `<real compound>` Golem" -- the world's
own topic anchors which compound, and "Golem" earns its place by literalizing that compound's
*polycrystalline* form as a humanoid mass of fused shards (`art/boss.ts`'s `makeBossCrystal`),
not as a generic monster suffix.

World 10 is session 10, machine learning for quantum materials. The boss is "a model of you",
which is an honest metaphor for an ML surrogate. Its wilds are hybrids, so half of its questions
are about the hybrid and half about the session (§4).

World 0 ("The Lab") is built as a static single-room hub (`game/src/scenes/HubScene.ts`),
not a walkable map -- up to nine stations, since none of its jobs need overworld movement
of their own. Two always exist (Qumatex, the door back to the
world the player left); seven are reference/settings stations (Moves, Stats, Abilities,
Tutorial, Story, Settings, Title Screen, built in `game/src/scenes/panels/hubStations.ts`'s
`LAB_STATIONS`) -- everything a player might want to check or adjust between worlds,
reachable only by physically returning to the Lab rather than from an in-world menu,
since none of that
content (player stats/moves/passives, game settings) is
tied to being mid-world. Abilities only actually appears in the room once
there's something to check there -- a first passive learned
(save/registry `passivesUnlocked`), or a current form that carries a built-in one (a
hybrid's Hybrid Aura, §4) -- rather than on a fresh save with nothing yet to show;
Superposition Mode (below) treats it as unlocked from the start, matching how its own
guardian/passive grants already work. Alongside the stations, every guardian the player has
met stands in the room as their own clickable avatar (§5) rather than being listed in a
menu, so reopening one is a single click. `TitleScene` boots the game, asks for the language on the very first visit, and loads the currently selected mode's own
localStorage save slot (see §7) before handing off to the Hub; pressing `Enter` in any Overworld
scene, with no panel open, returns to it, resuming that world's own map and player position exactly rather than
generating a fresh one. Pressing `Enter` in the Lab with nothing lit goes out by the door station, which leads
back to precisely the world and position the player left, regardless of how far their progress has
otherwise advanced, so opening and closing the Lab from any world never moves the player. The
door names the place rather than numbering it:
"Back to `<world name>`", resuming that world's map and position in place. Only when there is
nothing to resume -- a save that has never left the Lab, or a page reload, the map snapshot
being in-memory only -- does it fall back to a first trip out, reading "Enter `<world name>`"
for the player's furthest-reached world and generating a fresh map. Bloch's destination rows
are the way to *jump* somewhere other than where the player stands; the door is a way back.
The same holds on both roads of the Ultraquantum edition (§11).

Each world's "Gate to next world" fight is a distinct **rival crystal** -- worlds 1-8 and
10 have a fixed entry in `game/src/data/materials.ts`'s `WORLD_RIVALS`, world 9's is built
per-playthrough instead (see below); all ten worlds have a rival either way. Separate from
that world's ordinary wild encounters (`WORLD_CRYSTALS`) -- beating a rival is what the
world's forward pass actually opens onto. The rival fight is deliberately
*not* a precondition for reaching that world's guardian: the goal guardian is always reachable
once the goal is reached, so the player can shop/prep before ever facing the rival, rather
than being stuck needing bought moves to beat a rival they can't reach the guardian to
prepare for (`OverworldScene.confirmGate`). Every rival has a fixed main type
except World 9's -- a golem like every other rival, but the Defective Volcano is patched
together from every world before them, so the material that held out longest there can be
any of several hosts, and its type is rolled at random every time the player reaches World 9
(`data/materials.ts`'s `RIVAL_9_TYPES`/`rollRival9Type`, cleared and re-rolled by
`OverworldScene.create()` on every visit, a walk behind a portal and back being part of the same
one) and cached in the save (`rival9Type`,
`OverworldScene.resolveRival9Type`) for the rest of that visit, so the goal-tile boss
preview and the actual battle still agree on which type it turned out to be. Its name
still follows the same "real compound, polycrystalline form" convention every other
rival's does, looked up per rolled type (`data/materials.ts`'s `RIVAL_9_NAMES`) rather
than fixed, since which real compound the golem is depends on which type got rolled. Its
moveset is looked up the same way (`RIVAL_9_MOVES`): the rolled host's own signature
quasiparticle, decohered like that of the golems from World 3 on (`GOLEM_MOVE_IDS`, WORLDS.md §6), plus
Phonon Beam in the second slot since `phonon` is the one class every type hosts. A single
shared moveset could not do that — three of the eight rollable types host no band
electron at all, only `metal` and `metallicMagnet` host a plasmon, and `phonon` is the only
class all eight share.

**Every world uses this same reach-goal → beat-rival → continue gate** (§6 for what a
boss encounter is made of). What varies from world to world is the *map shape* above:
each world has its own generator (`generators/world<N>.ts`), so the journey to the
guardian and the goal reads as that world's own physics -- ledges round the islands of another phase, a
tensor-network ladder, an ice sheet with vortex pits -- and the world's own rival, carrying that
world's own excitation, is what waits at the pass.

## 3. Type system

**`game/src/data/TAXONOMY.txt` is the hand-edited design source for the type system**
— every main type and every quasiparticle class below, and which classes host which
quasiparticles, is meant to match that file exactly; `types.ts`'s `MaterialType`/
`MoveClass` unions and `materials.ts`'s `MOVE_COMPATIBILITY` are its implementation.
Edit that file first when changing the taxonomy itself, then reconcile the `.ts`
files (and this section) to match, rather than editing the three places
independently.

**Main types (14).** Ordinary, non-exotic band physics splits three ways by how far a
carrier gets: `metal` (a partially filled band — the only tier that carries a
plasmon), `semiconductor` (gapped, but narrow enough to dope/thermally excite across
— an ordinary band electron still gets through), and `insulator` (gapped too wide for
even that — only the lattice itself, a phonon, gets through, though a self-trapped
polaron is actually a *stronger* excitation there than in a bare metal or
semiconductor). Magnetically/electrically ordered baselines: `metallicMagnet` and
`insulatingMagnet` (both magnetically ordered and magnon-carrying, split by
conductivity exactly the way `metal` splits from `insulator` — a metallic magnet's
moments ride the same partially filled band that carries its current, so it hosts an
ordinary electron and a plasmon alongside its magnon, while an insulating magnet's
gapped local moments leave the magnon and the lattice as all it has; the split cuts
across how the order is derived rather than along it, so itinerant Stoner magnets land
on one side and Mott-Hubbard or superexchange magnets on the other),
`quantumSpinLiquid` (frustrated, never orders — hosts spinon, its Z2 topological-order
companion vison, and triplon, a dimer/valence-bond quantum paramagnet's own confined
mode, grouped in here as a deliberate simplification even though a triplon is
conceptually the *opposite* of spinon's fractionalization), `ferroelectric` (electric
polarization order with no magnetic order at all, hosting ferron — the polarization
order's own quantum, the non-magnetic analog of a magnon), and `multiferroic`
(magnetically ordered *and* magnetoelectrically coupled, hosting an ordinary magnon,
ferron, *and* electromagnon — all three distinct, not redundant). Strongly correlated
baselines: `kondoHeavyFermion` (a hybridized f-electron/conduction-electron compound,
the Kondo-lattice physics topic 8's own guardian is named for) and `superconductor`
(ordinary, non-topological Cooper pairing — hosts `higgs`, the condensate's own
amplitude mode, not Majorana). Topological baselines: `quantumSpinHall` (a protected,
spin-momentum-locked *helical* boundary state — covers a bulk 3D compound's own
surface Dirac cone (Bi₂Te₃), a bulk-derived monolayer's own quantum spin Hall state
(Monolayer WTe₂), *and* the engineered-heterostructure route into that same physics
(HgTe/CdTe Quantum Well, a quantum well whose *inverted* band ordering, not any bulk
crystal symmetry, opens the gap) under one type — the boundary physics the move roster
actually cares about is the same helical channel regardless of bulk dimensionality, so
there's no separate "3D bulk topological insulator" type; hosts no Majorana mode on
its own either way, no superconducting proximity in the picture), `chernInsulator`
(quantized Hall conductance from a nonzero *integer* Chern number and one *chiral*
edge channel, whether via real Landau levels in a field or a zero-field
anomalous-Hall state — both the same topological invariant, so field-driven and
zero-field integer Chern states share one type rather than two), `fractionalChern`
(unlike `chernInsulator`, a fractional Chern insulator's edge is itself a
fractionalized chiral mode whose quanta are `chargedAnyon`s with genuine braiding
statistics, not free chiral fermions), and `chernSuperconductor` (a
chiral/topological superconductor — genuine topological *pairing*, vortices/edges of
a chiral SC or a superconductor-proximitized topological surface, which is what
actually hosts a Majorana zero mode; kept distinct from plain `superconductor` since
an ordinary s-wave condensate's pairing alone does not host one, and from
`quantumSpinHall` since a helical boundary state alone, with no superconductivity in
the picture, doesn't either). World 10's finale boss ("The Adapted") has no main type of
its own at all — its type is decided live in battle instead (§5, `BattleScene`'s
`adaptedForm`/`transmuteAdapted`), not a 14th entry in this list. Topic 7's entangled/tensor-network states and topic
8's spin liquids are physically the same quasiparticle family (Spinon Swap), so World
7 and World 8 share the `quantumSpinLiquid` type while staying visually and
narratively distinct worlds (different biome, guardian, music, name) — the crystal
database below still tags each compound with the topic it illustrates even though the
type column reads the same for both. Topic 9's defect-bound states (Yu-Shiba-Rusinov
states, impurity resonances, vortex-bound Majorana states) are real disorder physics
hosted inside a superconductor, so most of World 9's crystals are `superconductor` or
`chernSuperconductor` type rather than a dedicated one — its one magnetic-impurity
precursor compound (Manganese) is `metallicMagnet`.

**Subtypes**, unlocked via guardians, cross with main types (e.g. superconductor +
magnetic subtype → spin-triplet superconductor, matching the example in the
source notes). Not all main+subtype pairs are physical/interesting, so which ones exist
is decided per compound when it is added (§10).

**Attributes map to stats** (implemented: `game/src/data/types.ts`'s `Stats`, `game/src/data/materials.ts`/`data/balance.ts`).
Each attribute has a player-facing name and an internal `Stats` field name, and the two are
independent — see CODEMAP.md's "Stats and battle resolution" for the pairing and what an internal
rename would touch. This doc uses the player-facing names, with the field in backticks:
- **Energy** (`quantumness`) → how hard the attacker's hits land (`energyFactor`): a concave
  (square-root) climb in the stat, from a 1x multiplier at `BASE_STAT` to `MAX_STAT_LEVER` (10x)
  right at `MAX_STAT`. The physics is that Energy is where a quasiparticle sits above the ground
  state, so a higher-Energy excitation carries a bigger quantum into the target and every blow
  deposits more
- **Momentum** (`velocity`) → turn order and hit count each round: whichever side has the higher
  effective
  Momentum swings first, and swings `clamp(floor(ratio), 1, MAX_MULTI_HIT)` times that round, where
  `ratio` is its Momentum divided by the slower side's (`BattleScene.currentHitOrder`); the slower
  side always still gets exactly one swing. Ties keep the player going first, one swing each.
  `MAX_MULTI_HIT` is 5
- **Lifetime** (`correlation`) → how much of an incoming hit the defender soaks
  (`lifetimeFactor`): the exact mirror of Energy, the same curve off the same `statLever` helper
  and the same `MAX_STAT_LEVER` (10x) ceiling, except damage is *divided* by it rather than
  multiplied. Energy and Lifetime are therefore worth the same per point, one on each side of the
  exchange. A maxed-out Lifetime crystal is very hard to hurt, not literally unhittable -- the
  divisor is finite and a hit that lands takes at least one point (`resolveHitDamage`), so real
  damage always gets through regardless of how defensive either side gets; only a whiffed
  Ultimate does nothing

Both curves are concave rather than straight so the full range stays meaningful while the benefit
is front-loaded: the first few points already buy something a player can feel, which is what keeps
an early, cheap stat purchase worth making at all. A critical hit ("A critical hit!") is not one of
the three levers -- it is a flat `BASE_CRIT_CHANCE` (20%) for every attacker, worth
`CRIT_DAMAGE_MULTIPLIER` (1.5x) when it lands, and the two things that move it are Franklin's
Satellite Reflection (§5), which doubles its holder's own rate (`ANYON_ECHO_CRIT_MULTIPLIER`), and
Kondo's Anomalous Cloud (§4's Self-buffs), which pulls it toward certainty while it is up.

The three levers are deliberately comparable per qumatessence over the range a real playthrough
can afford (a few points each, not tens), and they are comparable in different shapes. Momentum's
is a ratio against the opponent's own, so it pays in integer steps, pays double (it both grants
your extra swings and denies theirs), and stops paying entirely once it reaches `MAX_MULTI_HIT` --
Energy's and Lifetime's climb smoothly and never stop, and they stack multiplicatively with each
other, so a build that spreads across all three beats pouring everything into whichever one looks
strongest.

Every crystal starts at `1/1/1` (`BASE_STAT`/`DEFAULT_STATS`) and can be raised up to `100`
(`MAX_STAT`) per stat at Noether's shop -- a stat already at `MAX_STAT` shows as maxed and stops
selling. The player's own stats live in the save (`playerStats`) and only grow by spending
qumatessence with Noether (`scenes/panels/noether.ts`'s `renderShopStats`/`data/balance.ts`'s `statUpgradeCost`,
`(current - BASE_STAT + 1) * 50` per point, the same rate for all three stats, since all three
plateau the same way and none buys disproportionately more per point than the others); an opponent's
stats are computed fresh from the world number (and the active
difficulty tier, see below) at battle start (`enemyStatsForWorld(world, difficultyMultiplier)`,
`data/balance.ts`) rather than hand-tuned per species, so difficulty climbs with the world.
Growth follows a two-phase curve rather than one flat per-world rate: worlds 1-3 (the tutorial
stretch, before the player has had a real chance to shop/transmute/level up) grow slowly, `+0.1`
per world past world 1 on all three stats; worlds 4-10 assume a player
who has met the early guardians and can draw on their systems (Dresselhaus's transmutation,
Landau's Analytic moves, Feynman's leveling, ...), so growth steepens to `+0.5`
per world from there. All three stats grow at one shared rate, since none of the three is worth
less per point on the opponent's side than the others. An opponent's own stats stay
fractional through this curve (never rounded here, since they're never shown to the player as a
number, only felt through hit chance/damage/turn order) so its own sub-1 per-step rate actually
registers rather than vanishing under premature rounding. They stay fractional through
`BattleScene.create` too, including an ordinary wild's `rollEncounterFactor()` +/-15% roll, for
the same reason: at Worlds 1-3 the curve sits at 1.0-1.2, close enough to `BASE_STAT` that
rounding would collapse both that roll and the whole B.Sc./M.Sc. difficulty spread onto the same
integer. Only the HP that roll produces is rounded, an HP bar counting in whole points. A
rival's stats are used exactly as this curve returns them. The player's own `playerStats` are
whole numbers, since Noether's shop displays/sells them one point at a time, and none of this
enemy-stat math ever feeds them (Superposition Mode's grant pins all three straight to
`MAX_STAT`, see below).
The rates are set so the two sides stay on comparable footing across the whole run: a
played-through crystal reaches single-digit stats rather than tens, so an opponent tracking that
same range is what keeps a late world genuinely hard for a near-optimal build
(`npm run balance-sim`-verified). Because the player's own
Momentum only grows by spending qumatessence with Noether while the opponent's grows automatically
every world, a player who never buys Momentum falls further behind the opponent's effective
Momentum every world — raising both how often the opponent goes first and, per the multi-attack
rule above, how many times it swings each round.

**Difficulty tier** (the Lab's Settings station, `data/settings.ts`'s `DifficultyTier`/
`DIFFICULTY_TIER_PRESETS`, `data/balance.ts`'s `DIFFICULTY_MULTIPLIERS`): a player-facing
multiplier on `enemyStatsForWorld`'s whole curve above (Story Mode) or on `superpositionEnemyStats`'
flat baseline (Superposition Mode, see below), named B.Sc./M.Sc./Ph.D. after
`game/scripts/balance-sim.mjs`'s own three simulated playtest archetypes rather than a plain
Easy/Normal/Hard, since each tier's multiplier is tuned and `npm run balance-sim`-verified against
that archetype's own effort level. M.Sc. ("the intended default") is what every constant above is
written against, so it's the tier that leaves Story Mode's curve unscaled (`1`); B.Sc. eases it
(`0.6`) for a lower-effort playstyle and Ph.D. tightens it (`1.4`) for a playstyle that would
otherwise clear every world too comfortably. Unlike the density/text-size/music-style rows beside
it, meant to be revisited mid-playthrough rather than picked once -- `BattleScene`/`OverworldScene`
both read it live off the registry on every fight/re-level, so a change lands on the player's very
next battle, no restart needed.

**Epoch** (`data/balance.ts`'s `Epoch`, begun from the map at the end of World 10, §2): the
post-game's own axis, independent of the difficulty tier and stacked on it. Where the tier is a
setting, the epoch is progress: a new one is unlocked only by clearing all ten rivals of the
latest, one at a time, and the player can stand in any epoch they have unlocked. It does four
things, each one table in `data/balance.ts`:

| | Epoch 1 | Epoch 2 | Epoch 3 |
|---|---|---|---|
| Every opponent's Energy, Momentum and Lifetime (`epochStatMultiplier`) | x1 | x4 | x8 |
| Every opponent's max HP (`epochHpMultiplier`; The Quantum Adapted's x8 again in Epoch 3, §6) | x1 | x2 | x3 |
| Every battle stake and every cloud of qumatessence on the ground (`epochStakeMultiplier`) | x1 | x3 | x6 |
| A rival's Analytic moves land at double damage (`rivalAnalyticChance`, §6) | not thrown | 50% | always |

The stat multiplier is multiplied into the tier's and handed to the same curve
(`enemyStatsForWorld(world, tier x epoch)`), so wilds and rivals scale alike. It is a multiplier
rather than a flat bonus because the player's max HP is the world's own (23 in World 1 against
43 in World 10, see below): a flat bonus would flatten the per-world climb and leave World 1,
where the player's bar is shortest, as the deadliest world of the epoch. Scaling the whole
curve keeps the ladder, so a new epoch opens on worlds its player can already win in. The HP
multiplier exists because Lifetime alone cannot make an opponent last: its lever is a square
root with a ceiling, while a landed Ultimate is ten times an Analytic move's power, so without
longer bars every later-epoch fight would end on the first cast and Energy would buy nothing.
The player's own bar does not grow. The stake multiplier is what keeps the leveling a later
epoch asks for from being hundreds of fights (a stat's total price grows as its square), and it
grows more slowly than the stats do, so each epoch still asks for more fights than the last.

The values are `npm run balance-sim`-verified against the same three archetypes as the tiers,
each carried on from the state it finished World 10 in, and farming only where it can stand:
the new epoch's worlds up to the one it has reached, or an earlier epoch's.

- **Epoch 1.** The builds end with 3 to 7 in each stat. World 10's rival is three bars in a row
  (§6), and without farming for it one attempt at the three is won 44% of the time by the B.Sc.
  and the M.Sc. build and 75% of the time by the Ph.D. one.
- **Epoch 2.** The M.Sc. build passes World 9 at 13 and World 10 at 23, with 62 ordinary wins
  beyond the rivals themselves, 42 of them for World 10. The Ph.D. build passes them at 12 and 24,
  with 59 wins, 52 of them for World 10. At those stats one attempt at the World 10 rival is about
  even.
- **Epoch 3.** Both end at 42, with 90 and 78 wins, against opponents of 38 and 53 in each stat in
  the last world. Its last stage is lethal at any stats and is won with Last Scattering under a
  Restoring Cloud (§6), which takes about 30 rounds for that stage alone.
- **The B.Sc. build**, which by construction never uses a quiz-gated move or a cloud, needs stats
  near 45 and 280 wins for Epoch 2, and stats near 80 and 328 more wins for Worlds 1 to 9 of
  Epoch 3. It does not clear the World 10 of that epoch: on expected values it is still behind in the
  first stage at `MAX_STAT`, and without a cloud it has nothing against the Ultimates of the
  third.

The later epochs are built to be answered with Analytic moves, Ultimates and Feynman's tiers, not
with stat points alone.

**Superposition Mode's own stat/opponent handling** (`OverworldScene.applySuperpositionUnlocks`,
`data/balance.ts`'s `superpositionEnemyStats`): every player stat is pinned straight to `MAX_STAT`
(100/100/100) rather than re-leveled per world, since the mode's whole point is "every guardian,
transmutation, and hybrid material is available right away." With the player permanently maxed,
there's no "this world is harder than the last" progression left for the opponent's own side to
track either, so every fight in this mode draws its opponent stats from one flat, world-independent
baseline (`SUPERPOSITION_BASE_ENEMY_STAT`, 55) instead of `enemyStatsForWorld`'s per-world climb --
the same difficulty tier multiplier still applies on top, giving B.Sc./M.Sc./Ph.D. real separation
(a comfortable win, a genuine-but-winnable fight, and a tight one, respectively) rather than every
tier converging on the same "always trivially wins" result a maxed player would otherwise get
against a small, Story-Mode-curve-derived opponent. The epoch's stat multiplier is applied to
that baseline too, and the result stops at `MAX_STAT`: the player is pinned there with no stat
left to buy, so an opponent past it would out-swing them several times a round with nothing
to answer it. An ordinary wild's +/-15% specimen roll (below) stops at `MAX_STAT` too, so no
wild acts before a maxed player: at equal Momentum the player goes first. A later epoch in this
mode therefore meets the player at parity and is carried by its longer bars and what the rivals
throw, which is what the map's page says there in place of the stat multiplier.

**Max HP is never intrinsic to a crystal** -- no `Material` (wild, rival, or the player's
own current form) carries an HP number at all; it's purely a function of which world the
fight is happening in, resolved fresh by `BattleScene.create` (`data/balance.ts`). An
ordinary wild's base HP is `wildHpForWorld(world)` (a linear climb, `23` at World 1
to `43` at World 10 -- HP doesn't need the Energy/Momentum/Lifetime curve's two-phase shape,
but it does have to climb faster than that curve's own early rate, since the late worlds are
where the two sides' Energy/Lifetime levers diverge most and HP is what keeps a fight from
collapsing into a single round), scaled once per encounter by a shared `rollEncounterFactor` (+/-15%, the same range
`resolveHitDamage`'s own per-hit damage variance uses) applied to that wild's HP *and* its
whole stat block together -- one coherent "this specimen is somewhat tougher/weaker than
its world's average" trait, not four independent rolls. A rolled stat stops at `MAX_STAT`, the
HP is rolled freely. A rival's HP instead follows
`rivalHpForWorld(world)` (steeper, `30` at World 1 to `91` at World 10; World 10's finale draws
each stage's bar from `finaleStageHp`, §6, whose second stage carries the player's own
`wildHpForWorld(10)`), with no roll at all and plain
`enemyStatsForWorld(world)` stats -- a rival is a fixed, known, repeatable challenge, the
same boss every time it's fought, unlike an ordinary wild's sample-to-sample variance. The
player's own max HP uses `wildHpForWorld` too, for whichever world they're currently in, no
roll (their own body isn't a specimen with variance) -- so transmuting/fusing into a
different crystal form (§5) never changes it by itself, only the world does. Arriving in a
world sets the player's HP to that world's own number
(`OverworldScene.levelHpToWorld`, run on every entry), so the first fight of a world opens at
its full bar rather than the previous world's smaller one. A later epoch multiplies an
opponent's bar, wild and rival alike (`wildHpForWorld(world, epoch)`/`rivalHpForWorld(world,
epoch)`), and never the player's, nor the Model of You's copy of it (§6). In Epoch 3 The
Quantum Adapted's bar is multiplied again, by `QUANTUM_STAGE_HP_MULTIPLIER` (§6).

**Crystal database.** Each wild "crystal" is named after a real compound rather than
an invented species name, and inherits its main type (and therefore its look and its
type-chart matchups) from that compound's actual physics. Below is the candidate list,
grouped by main type/topic, cross-checked against what
`lecture_notes/src/sessions/sessionNN.tex` actually names for each topic;
entries marked *(textbook fill-in)* are standard examples supplied because the
corresponding session file names no concrete real compound for that topic.

Wired into `game/src/data/materials.ts` as `WORLD_CRYSTALS`, a **per-world database**
keyed by world number rather than one global list — each world's `OverworldScene`
pulls its own wild-encounter pool via `getWildPool(world)`, drawing every row from the
matching type/topic section of the table below (worlds 1-2 each run ~13-14; every other
world stays in the 2-11 range -- topic 2 has no dedicated main type of
its own, so it mixes metal/semiconductor/insulator compounds with "lattice" flavor
instead of world 1's tutorial picks; world 10's pool draws exclusively from §5's
hybrid-recipe results instead of one topic section, see the note just below
the table). A compound isn't pinned to a single world's pool when more than one topic
legitimately motivates it — Iron and Cobalt spawn in both World 1 (mean-field
itinerant-ferromagnet SSB examples, alongside NiO/Chromium) and World 6 (magnons),
the same "one compound, more than one home" shape World 9's any-type borrowing already
uses at a whole-world scale, just applied to two specific compounds instead. All ten worlds
have a built overworld map (roadmap §9). `PLAYER_MATERIAL` (the player's own crystal,
currently Silicon) is a fixed pick from this same table, not part of any world's wild
pool.

| Type (topic) | Crystal (compound) | Why it has that type |
|---|---|---|
| semiconductor (1) | Silicon (Si) | Conventional band semiconductor, narrow enough a gap to dope, no protected structure |
| semiconductor (1) | Gallium Nitride (GaN) | Doped semiconductor, plain single-particle band picture |
| insulator (1, 2) | Magnesium Oxide (MgO) | Simple ionic band insulator, gap (~7.8 eV) too wide to dope/excite across — textbook baseline contrast to topological insulators; the ionic lattice also self-traps a stronger polaron than a bare semiconductor would. In World 1 it is the closed-shell member of the rock-salt trio it forms with Nickel Oxide and Europium Oxide: the same lattice, gapped with the interaction term dropped, where NiO's partly filled d shell would be a metal without its U |
| insulator (1, 2) | Sodium Chloride (NaCl) | Rock-salt ionic insulator, gap ~8.5 eV, named by session 1 alongside MgO and boron nitride as a conventional insulator — its Na and Cl sites carry different onsite energies, the same alternating term the charge density wave's mean field builds for itself, put in by chemistry, so it has no order parameter and no transition; in World 2 it is the ionic limit of a two-orbital tight-binding model, its gap set mostly by the onsite energy difference rather than by hopping |
| insulator (1) | Lithium Fluoride (LiF) | Rock-salt ionic insulator with the widest gap of any alkali halide, ~14 eV — the lightest alkali and the most electronegative halogen; the same session-1 baseline as MgO and NaCl, insulating with the interaction term dropped; not from the course |
| metal (1→2 bridge) | Graphene (pristine, half-filled) | Gapless Dirac semimetal — the throughline example of session 2 (Bloch's theorem, tight-binding); precursor before symmetry-breaking (→ insulatingMagnet) or band-topology (→ topological) sets in; real graphene plasmonics is its own well-known field |
| metal (2) | Silver (Ag) | Half-filled 5s conduction band gives it the sharpest free-electron plasmon of any elemental metal — real plasmonics/nanophotonics runs on silver (and gold), not graphene; not from the course, added to give `metal`'s Plasmon Resonance a second, more flagship host |
| metal (2) | Mercury Telluride (HgTe) | Inverted bulk band structure — Γ6 lies below Γ8, whose two branches touch at zero gap, the same gapless character Graphene's own `metal` entry above already carries, not an ordinary gapped semiconductor; §5's hybrid-recipe parent for HgTe/CdTe Quantum Well below, whose topology comes from this inversion |
| semiconductor (2) | Indium Arsenide (InAs) | Ordinary band semiconductor whose real role is strong spin-orbit coupling — the actual second ingredient (alongside Aluminum) in a real Majorana-nanowire platform, §5's InAs/Al Majorana Wire hybrid recipe |
| semiconductor (2) | Monolayer Molybdenum Ditelluride, 2H phase (MoTe$_2$) | The untwisted, semiconducting monolayer phase — distinct from the already-topological 1T′ phase below — that becomes Twisted Bilayer MoTe₂ once fused with itself (§5) |
| semiconductor (2) | Phosphorene (black phosphorus monolayer) | The world's one monolayer whose low-energy model is neither a Dirac cone nor an isotropic parabola — a puckered four-atom cell giving a direct gap at Γ (~0.3 eV in bulk, ~2 eV in one layer) with strongly anisotropic masses, light along armchair and heavy along zigzag, so building its tight-binding model needs hoppings within and between the two puckered sublayers; the effective-mass-from-band-curvature and dispersion-archetype content session 2 teaches, on a compound that is not another honeycomb; not from the course |
| semiconductor (2) | Cadmium Telluride (CdTe) | Individually an ordinary wide-gap semiconductor — the barrier layer in the HgTe/CdTe quantum-well recipe above |
| semiconductor (4) | Gallium Arsenide (GaAs) | Ordinary direct-gap III-V semiconductor in its own right — the integer quantum Hall effect this world's `chernInsulator` members carry needs a clean 2D electron gas confined at a GaAs/AlGaAs heterostructure interface under strong field, not the bulk compound itself, so plain Gallium Arsenide doesn't carry that type here |
| insulator (2) | Diamond (C) | ~5.5 eV gap, textbook wide-gap covalent insulator — pristine, no defect (e.g. nitrogen-vacancy) dressing; the covalent counterpart to the ionic Magnesium Oxide and Sodium Chloride; not from the course |
| insulator (2, hybrid parent) | Monolayer Boron Nitride (hBN) | clean, atomically flat ~5.9 eV gap insulator — real graphene devices are built on or encapsulated in it, and its lattice nearly matches graphene's, so aligning the two gives a long moiré; §5 hybrid recipe parent (with Graphene) for Rhombohedral Pentalayer Graphene/hBN Moiré below |
| metal (2) | Tungsten (W) | Partially filled 5d bands, ordinary band conductor — highest melting point of any elemental metal; not from the course, the d-band Electron Pulse counterpart to Silver's/Graphene's free-electron Plasmon Resonance |
| insulatingMagnet (1) | Europium Oxide (EuO) | Half-filled Eu²⁺ 4f⁷ shell, well-isolated localized moments — the real material Weiss/mean-field theory's Brillouin-function prediction is classically tested against; a genuinely different mean-field derivation (localized-moment Weiss theory) from Iron/Cobalt's itinerant Stoner picture, and gapped where they are metallic: stoichiometric EuO is a ferromagnetic semiconductor, so its ordered moments carry a magnon and nothing else (heavily doped EuO does go metallic, the compound's own famous metal-insulator transition); not from the course |
| insulatingMagnet (1) | Manganese Fluoride (MnF$_2$) | Simple ionic (superexchange-mediated) local-moment antiferromagnet, nearly Heisenberg with a weak, mostly dipolar easy axis (Mn$^{2+}$ is 3d$^5$; the Ising-like member of the family is FeF$_2$) — a clean case for two-sublattice mean-field theory, a third distinct route to magnetic order alongside NiO's Mott-insulating Hubbard-$U$ picture and Chromium's itinerant spin-density-wave picture; not from the course |
| ferroelectric (1) | Potassium Dihydrogen Phosphate (KH$_2$PO$_4$) | Order-disorder-type ferroelectric (proton tunneling between two off-center sites in an O-H...O bond, a pseudospin mean-field/Ising model) rather than Barium Titanate's displacive-type transition — same inversion-symmetry-breaking SSB, a genuinely different microscopic mechanism, and an even more literal mean-field-theory teaching example than BaTiO₃'s own soft-phonon-mode picture; not from the course |
| metal (1) | Titanium Diselenide (TiSe$_2$) | 1T-TiSe₂'s own charge density wave (~200 K) is session1's own translational-symmetry-breaking CDW worked example, made real — a frozen (softened) lattice/charge modulation opens a small gap. A commensurate CDW breaks the lattice's *discrete* translational symmetry (TiSe₂ into a 2a×2a×2c superlattice), the continuous one having gone when the crystal formed; stays `metal` rather than a dedicated type since only the acoustic phonon is guaranteed gapless in every material, and a commensurate CDW's own low-energy fluctuation is exactly that lattice phonon branch, not a distinct quasiparticle; not from the course |
| quantumSpinHall (3, hybrid) | HgTe/CdTe Quantum Well | The original 2D topological insulator (Bernevig-Hughes-Zhang model, König et al., Science 2007) — only the *engineered heterostructure* is topological, not either bulk parent above; §5 hybrid recipe result, lives as a World 10 wild rather than a World 3 one |
| insulatingMagnet (1) | Nickel Oxide (NiO) | Mott-insulating antiferromagnet — canonical mean-field/Hubbard-$U$ SSB example |
| insulatingMagnet (1, rare/special) | Graphene at strong coupling | Session 1 notes a finite $U_c$ opens a Mott/antiferromagnetic gap at the Dirac point — same base crystal as the metal entry above, but pushed past its symmetry-breaking threshold |
| metallicMagnet (1) | Chromium (Cr) | Itinerant (metallic) antiferromagnet — the SDW mean-field/Stoner-criterion counterpart to NiO's Mott-insulating picture (Manganese Oxide, the same Mott-insulating family, is a World 6 wild); also §5's magnetic-dopant parent for Cr-doped (Bi,Sb)₂Te₃ below |
| chernInsulator (3, magnetically doped) | Bismuth Selenide (Bi$_2$Se$_3$), magnetically doped | The added magnetism breaks time-reversal symmetry, turning the helical surface state chiral — quantum anomalous Hall, same doping-breaks-TRS mechanism as Cr-doped (Bi,Sb)₂Te₃ below |
| quantumSpinHall (3) | Bismuth Telluride (Bi₂Te₃) | Undoped topological-insulator host, its bulk gap hiding a spin-momentum-locked helical surface state — §5's Chromium + Bi₂Te₃ hybrid recipe dopes magnetism in to make Cr-doped (Bi,Sb)₂Te₃ below |
| quantumSpinHall (3, rare) | Samarium Hexaboride (SmB$_6$) | Topological Kondo insulator — many-body topology, a protected helical surface state hosted inside a Kondo-insulating bulk; also bridges to the kondoHeavyFermion/quantumSpinLiquid family below |
| quantumSpinHall (3) | Monolayer Tungsten Ditelluride (1T′-WTe$_2$) | A genuine quantum spin Hall insulator in its own right, survives up to ~100 K — a single bulk-derived monolayer's own band topology rather than an engineered quantum well, but the same helical boundary physics as Bi₂Te₃/HgTe-CdTe above, so it shares this type rather than needing a separate 3D-only one |
| quantumSpinHall (3) | Bismuthene (Bi honeycomb on SiC) | The largest quantum spin Hall gap known, ~0.8 eV (Reis et al., Science 2017) — what session 3's opposite-mass-per-spin construction gives once the spin-orbit coupling comes from atoms as heavy as bismuth instead of carbon, which is the same session's own reason graphene's Kane-Mele gap is unobservable; the SiC substrate is a template, not a partner phase, so this is an ordinary wild rather than a §5 hybrid recipe result; not from the course |
| quantumSpinHall (3) | Jacutingaite (Pt$_2$HgSe$_3$), monolayer | The Kane-Mele model as a naturally occurring mineral — a honeycomb gapped by intrinsic spin-orbit coupling from heavy Pt and Hg (Marrazzo et al., PRL 2018); predicted with supporting measurements rather than measured as directly as 1T′-WTe₂'s own effect, which its Materialdex blurb states outright the way Twisted CrI₃'s does; not from the course |
| chernInsulator (3→10, hybrid) | Cr-doped (Bi,Sb)$_2$Te$_3$ | Quantum anomalous Hall effect — the Cr doping breaks time-reversal symmetry and turns Bi₂Te₃'s helical surface state into a single chiral edge channel, a zero-field integer Chern insulator; §5 hybrid recipe result, lives as a World 10 wild rather than a World 3 one |
| metal (1, 2, 4) | Graphene, in strong field | Dirac-electron Landau levels spacing as $\sqrt{B}$ rather than linearly in $B$, so its plateaus survive to ~100 K and, in the best samples, near room temperature, where a GaAs quantum well needs ~1 K — session 4 names it alongside GaAs as the quantum Hall state's other platform, so it spawns in World 4 as well as Worlds 1 and 2 (the same one-compound-more-than-one-home rule Iron uses); it stays `metal` there, since it is the field rather than the compound that produces the Chern-number-one Landau levels |
| fractionalChern (4, hybrid) | Twisted bilayer Molybdenum Ditelluride (MoTe$_2$) | Zero-field *fractional* quantum Hall from topological flat bands — genuinely fractionalizes into charged anyons, unlike GaAs/Graphene's ordinary integer Landau levels above, so it gets its own type rather than sharing `chernInsulator`; §5 hybrid recipe result (the 2H monolayer above fused with itself), lives as a World 10 wild rather than a World 4 one |
| fractionalChern (4, hybrid) | Rhombohedral Pentalayer Graphene/hBN Moiré | Zero-field fractional quantum anomalous Hall (2023–2024 experiments) — five rhombohedrally-stacked graphene layers aligned to a hBN substrate, the same charged-anyon edge physics as Twisted Bilayer MoTe₂ above by an aligned-heterostructure route instead of a twist angle; not from the course, §5 hybrid recipe result (Graphene + Monolayer Boron Nitride), lives as a World 10 wild rather than a World 4 one |
| chernInsulator (4, new type) | Manganese Bismuth Telluride (MnBi$_2$Te$_4$) | Real intrinsic magnetic topological insulator — the actual zero-field QAHE/Chern-insulator material, standalone (not a hybrid recipe result) |
| superconductor (5) | Aluminum (Al) | Conventional phonon-mediated BCS s-wave superconductor — also spawns in World 1, session1's own third worked mean-field example (alongside the charge density wave and magnetism above) being superconductivity's own broken gauge symmetry, the same deliberate cross-list Iron/Cobalt/Barium Titanate already use |
| superconductor (5) | Lead (Pb) | Same family, higher $T_c$ |
| superconductor (5) | YBCO / cuprates | Unconventional nodal d-wave high-$T_c$ superconductor, still ordinary (non-topological) pairing |
| superconductor (5) | Lanthanum Decahydride (LaH$_{10}$) | Record near-room-temperature $T_c$ (~250–260 K at ~170 GPa) — still ordinary phonon-mediated BCS pairing, just driven to extremes by hydrogen's own light, strongly-coupled phonons in the hydride's clathrate cage; not from the course, added as a modern high-pressure-superconductivity flagship |
| chernSuperconductor (5) | Uranium Ditelluride (UTe$_2$) | Leading spin-triplet/chiral superconductor candidate — critical fields far beyond the Pauli limit and contested reports of time-reversal-symmetry breaking and chiral in-gap surface states; standalone (not a hybrid recipe result), the same "real intrinsic compound anchors its own topic's world" treatment MnBi₂Te₄ gets above; genuinely still a *candidate*, not settled, unlike this world's other (engineered/hybrid) chernSuperconductor members |
| chernSuperconductor (5, engineered) | NbSe$_2$/CrBr$_3$ heterostructure | s-wave SC + spin-orbit + exchange field engineered into a topological superconductor — genuine topological pairing, so it (and its Majorana Split move) live here rather than plain `superconductor` |
| chernSuperconductor (5, engineered, hybrid) | Iron chains on lead (Fe/Pb) | Majorana-chain platform — topological superconductivity from a magnetic chain on an s-wave SC; §5 hybrid recipe result (world 6's Iron + this world's Lead), lives as a World 10 wild rather than a World 5 one |
| superconductor (5) | Niobium (Nb) | Highest-$T_c$ elemental BCS superconductor at ambient pressure, same conventional family as Aluminum/Lead |
| superconductor (5) | Tantalum Disulfide, 1H phase (TaS$_2$) | Metallic/superconducting TMD monolayer in its own right — distinct from the 1T phase below, and the other half of §5's 1T/1H-TaS₂ heterostructure hybrid recipe |
| chernSuperconductor (9) | Iron Telluride/Selenide (Fe(Te,Se)) | Hosts Yu-Shiba-Rusinov *and* vortex-bound Majorana defect states (Zhang et al., Science 2018) — the vortex Majorana observation is genuine topological superconductivity, so this is `chernSuperconductor` rather than plain `superconductor` |
| superconductor (9, textbook fill-in) | Niobium Diselenide (NbSe$_2$), STM-imaged impurities | Friedel oscillations / impurity-resonance textbook platform, ordinary (non-topological) disorder physics; also pairs with CrI₃/CrBr₃ in §5's topological-SC heterostructure recipes |
| metallicMagnet (6) | Iron (Fe) | Classic itinerant ferromagnet, magnon carrier |
| metallicMagnet (6) | Cobalt (Co) | Same family |
| insulatingMagnet (6) | Manganese Oxide (MnO) | Mott-insulating antiferromagnet — its magnetism comes from localized moments and Hubbard $U$ rather than Iron/Cobalt's itinerant band picture above, but still ordinary (non-topological) magnon-carrying order, and its Mott gap is what puts it on the insulating side of the magnet split |
| insulatingMagnet (6) | Chromium Triiodide (CrI$_3$) | Van der Waals ferromagnet with an observed topological magnon gap |
| insulatingMagnet (6) | Chromium Tribromide (CrBr$_3$) | Same van der Waals ferromagnet family as CrI₃ — pairs with Niobium Diselenide in Kezilebieke et al., Nature 588, 424 (2020)'s topological-superconductor heterostructure, §5 |
| insulatingMagnet (6) | Yttrium Iron Garnet (YIG, Y$_3$Fe$_5$O$_{12}$) | Ferrimagnetic (two antiparallel sublattices, unequal moment), with the lowest known magnon damping of any material — the real substrate nearly every magnon-transport/magnon-BEC experiment actually runs on; not from the course, added as `insulatingMagnet`'s magnonics flagship (its ~2.85 eV gap is a large part of why its magnons live so long, there being no conduction electrons for them to scatter off) |
| metallicMagnet (6) | Iron Germanium Telluride (Fe$_3$GeTe$_2$) | The itinerant member of World 6's two-dimensional magnets — the same delocalized band electrons carry its current and its moment, unlike the insulating chromium trihalides above, and its strong uniaxial anisotropy is what lets a single sheet order; ionic gating of three and four layers pushes $T_c$ to roughly room temperature (Deng et al., Nature 2018); also spawns in World 9 rather than taking Iron and Cobalt's World 1 cross-list, since World 1 is the tutorial world and a magnon carrier there lands at double force on a starting Silicon; not from the course |
| insulatingMagnet (6) | Iron Phosphorus Trisulfide (FePS$_3$) | The Ising member of the MPS₃ family (MnPS₃ Heisenberg-like, NiPS₃ XY-like) — session 6's anisotropic-exchange content made real, ordering antiferromagnetically near 118 K and staying ordered down to the monolayer, tracked there by a Raman mode that appears with the order (Lee et al., Nano Lett. 2016); not from the course |
| metallicMagnet (9) | Manganese (Mn) | Elemental Mn's own complex itinerant antiferromagnetism is beside the point — it's the textbook itinerant local-moment magnet for this topic |
| quantumSpinLiquid (7, textbook fill-in) | Strontium Copper Borate (SrCu$_2$(BO$_3$)$_2$) | Shastry–Sutherland lattice — exactly-solvable dimerized/entangled ground state, a standard tensor-network benchmark material and a textbook triplon host |
| quantumSpinLiquid (7, textbook fill-in) | Thallium Copper Chloride (TlCuCl$_3$) | Quantum spin-dimer compound — another textbook triplon example |
| quantumSpinLiquid (7) | Herbertsmithite | The one real compound session 7 itself names, motivating MPS/tensor-network methods (kagome local moments); a Z2-spin-liquid candidate, a genuine vison host |
| quantumSpinLiquid (7, textbook fill-in) | Yttrium Barium Nickel Oxide (Y$_2$BaNiO$_5$) | S=1 Haldane spin chain — its ground state is closely related to the AKLT state, the exactly-solvable valence-bond-solid wavefunction matrix product states were introduced to describe in the first place |
| quantumSpinLiquid (8) | α-Ruthenium Trichloride (RuCl$_3$) | Candidate Kitaev spin liquid — Z2 topological order, a genuine vison host |
| quantumSpinLiquid (8) | Ytterbium Magnesium Gallium Oxide (YbMgGaO$_4$) | Triangular-lattice spin-liquid candidate |
| quantumSpinLiquid (8) | Tantalum Disulfide, 1T phase (TaS$_2$) | Star-of-David CDW Mott insulator / quantum-spin-liquid candidate (Law & Lee 2017) — the other half of the 1T/1H heterostructure below |
| quantumSpinLiquid (8) | Cerium Zirconate Pyrochlore (Ce$_2$Zr$_2$O$_7$) | Quantum-spin-ice candidate — no magnetic order or freezing down to ~20 mK, a continuum read as evidence for a U(1) quantum spin liquid (emergent photon, gapped spinons); its gauge structure is U(1), not the type's nominal Z2 vison, grouped in here anyway the same way triplon already is, a deliberate simplification; not from the course |
| kondoHeavyFermion (8, new type) | Ytterbium Rhodium Silicide (YbRh$_2$Si$_2$) | The flagship heavy-fermion/Kondo-lattice quantum-critical-point material — gives Kondo's own world a genuine Kondo-lattice compound, distinct from the frustrated-magnet spin-liquid candidates above |
| kondoHeavyFermion (8) | Cerium Cobalt Indide (CeCoIn$_5$) | A second Kondo-lattice flagship — Ce 4f moments hybridize into ~100-electron-mass quasiparticles right next to an antiferromagnetic quantum critical point; its own T→0 ground state is actually a d-wave superconductor built from those heavy quasiparticles, but the Kondo-lattice physics is what defines the compound, so it stays `kondoHeavyFermion` rather than `superconductor`; not from the course |
| kondoHeavyFermion (8, engineered, hybrid) | 1T-TaS$_2$ on 1H-TaS$_2$ | Engineered 2D Kondo-lattice heterostructure — the 1T phase's localized Mott moments (quantumSpinLiquid, above) proximity-couple to the 1H phase's itinerant electrons (superconductor, world 5), the same local-moment/itinerant-electron pairing that defines Kondo-lattice physics in YbRh₂Si₂/CeCoIn₅ above; §5 hybrid recipe result, fusing the two standalone phase entries, lives as a World 10 wild rather than a World 8 one |
| multiferroic (6, new type) | Nickel Diiodide (NiI$_2$), monolayer | Type-II multiferroic from noncollinear/helimagnetic order down to the monolayer limit (Song et al., Nature 2022) — hosts genuine electromagnons, the type's flagship. Same session (classical magnetism/magnons) as the ordered magnets above, so it's a World 6 wild too rather than its own world |
| multiferroic (6, new type, hybrid) | Twisted CrI₃ | §5 hybrid recipe (CrI₃ + CrI₃) — noncollinear moiré spin textures theoretically predicted (not yet confirmed) to induce magnetoelectric coupling; untwisted CrI₃ itself is only insulatingMagnet |
| multiferroic (6, new type) | Bismuth Ferrite (BiFeO$_3$) | The flagship room-temperature single-phase multiferroic — large switchable polarization (from the Bi³⁺ lone pair) coexisting with G-type antiferromagnetic order carrying a spin cycloid, with electromagnons actually observed (not just predicted, unlike Twisted CrI₃ above); not from the course |
| ferroelectric (new type) | Barium Titanate (BaTiO$_3$) | The textbook ferroelectric — its Ti⁴⁺ ion sits off-center below ~120°C, giving the lattice a spontaneous switchable polarization; no course topic covers ferroelectricity specifically, so like every other type without a session of its own it lives in World 9, which can host any type — also spawns in World 1, since spontaneous symmetry breaking covers a polarization order parameter just as much as a magnetic one (CLAUDE.md's ordinary-wild-encounters note) |
| ferroelectric (new type) | Germanium Telluride (GeTe) | Robust room-temperature ferroelectric Rashba semiconductor — a stronger, more switchable ferroelectric than BaTiO₃'s own ~120°C transition, same type, also a World 9 wild |
| ferroelectric (new type) | Hafnium Oxide (HfO$_2$), ferroelectric phase | CMOS-compatible ferroelectric behind real FeRAM/FeFET devices — pristine, undoped epitaxial thin films switch too (Cheema et al., Nature 2020; strain rather than a dopant stabilizes the polar orthorhombic phase); bulk, unstrained HfO₂ is the ordinary centrosymmetric phase and not ferroelectric at all, so this specifically means the thin-film phase; not from the course, also a World 9 wild |
| ferroelectric (new type) | Tin Telluride (SnTe), monolayer | Ferroelectric order at the two-dimensional limit — a one-unit-cell film polarizes *in* the plane of the sheet rather than across it and stays polarized to ~270 K, above bulk SnTe's own transition, with domains imaged and switched by an STM tip's field (Chang et al., Science 2016); same "no session of its own" reason for living in World 9 as BaTiO₃/GeTe/HfO₂, and World 9 only rather than taking BaTiO₃'s World 1 cross-list as well, since a Ferron Switch carrier in the tutorial world lands at double force on a starting Silicon; not from the course |
| chernSuperconductor (10, hybrid) | InAs/Al Majorana Wire | Engineered from an ordinary s-wave superconductor (Aluminum) proximitizing a strong-spin-orbit semiconductor (InAs) — genuine topological pairing, so `chernSuperconductor` rather than plain `superconductor`; §5 hybrid recipe result |

`WORLD_RIVALS[10]`'s finale boss ("The Adapted," "a model of you") has no row above —
unlike every other entry in this table, it has no main type or real compound of its own at
all, since its type is decided live in battle instead (see the note just below the table).

Bismuth Selenide (magnetically doped), Samarium Hexaboride and Graphene at strong coupling
are documented candidates not yet wired into `WORLD_CRYSTALS` — every other row above is
live in the code. Weyl
semimetals (Tantalum Arsenide) were considered and dropped from the roster entirely
(`TAXONOMY.txt`'s own open-questions note): a Weyl semimetal's chiral Fermi arcs and
chiral anomaly are genuinely distinct 3D gapless physics, not a `chernInsulator`
variant, so folding TaAs into that type would have been a physics error rather than a
simplification — it's absent rather than miscategorized.

World 9's actual wild-encounter pool (`getWildPool`) is wider than its own table rows
above: on top of its own dedicated defect compounds, it also spawns every non-hybrid
material from worlds 1-8 (deduped by name), the same "a defect/impurity resonance can
form in any host crystal" reasoning `RIVAL_9_TYPES`/`rollRival9Type` already use for its
rival, literalized for ordinary encounters too. Hybrid-recipe results are excluded from
that borrowed set — a fused state isn't "a defect in an earlier crystal."

A compound that spawns in more than one world (Iron, Cobalt, Aluminum, Graphene, Barium
Titanate, Fe$_3$GeTe$_2$, Herbertsmithite) is the same enemy in each: one type, one look and
one moveset everywhere it appears, since the excitations it throws are its own physics
rather than its host world's (`content-lint` check 18). Which of its properties a world's
*quiz* asks about is a separate matter, decided by that world's session.

Session files for topics 9 and 10 name no concrete real compounds at all (they stay at
the level of "a metal," "a superconductor," generic ML methods), so those two rows lean
entirely on textbook fill-ins rather than course-sourced examples — worth flagging if
a stricter "must appear in the course material" rule is later adopted.

**A crystal's shape is its real crystal habit.** Every compound renders in the habit its
own lattice grows in — cubic for the rock-salt/bcc/fcc/zinc-blende compounds, octahedral
for the tetrahedrally bonded diamond family, rhombohedral for the R-3m/R3c trigonal ones,
tetragonal for the four-fold ThCr₂Si₂/PbO/perovskite/cuprate families, a hexagonal prism
for the hexagonal/wurtzite/hcp ones, a thin floating sheet cut to its in-plane cell
(hexagonal, triangular or four-sided) for the monolayers, and a plain faceted shard where a
structure is low-symmetry enough to have no characteristic habit. Every one of those is a
single body: a crystal drawn from two separate pieces is a fused hybrid (§5), one of three thin sheets
above each other is a Fibonacci crystal, and nothing else is, so the player reads "this is a fused state" off the shape alone, and a twisted or
moiré-stacked compound is therefore a hybrid rather than an ordinary crystal with a
stacked look. This holds for the super-moiré of the Ultraquantum edition too. It exists only as
the Fibonacci hybrid that Majorana makes from Twisted Bilayer Graphene (decided by the owner on 2027-01-01). A main type's `TYPE_LOOK` entry states the structure its members
typically share and `data/materials.ts`'s `crystal()` `variantOverride` param states an
individual compound's own where it differs (wurtzite GaN among the zinc-blende
semiconductors, rhombohedral Bi₂Te₃ and BiFeO₃, monolayer CrI₃ among the bulk magnets) —
a main type groups compounds by their physics, so it doesn't track their symmetry. The one
habit that is not a lattice claim is `'spire'` (quantumSpinLiquid, kondoHeavyFermion): a body grown tall and terminated in a point is a *growth* habit, and so
sits over any lattice. See `art/crystalHabits.ts`'s `crystalShape` and STYLE.md's "Crystal
sprites" for what each one is drawn as.

**Every compound has its own look, not just its type's.** Beyond the `variantOverride`
above, every crystal built with `data/materials.ts`'s `crystal()` gets a small,
deterministic per-compound hue/rotation/stretch/sparkle variation (`art/crystals.ts`'s
`jitterFor`, keyed off the compound's own name) layered on top of its `TYPE_LOOK`
silhouette/color, so e.g. Manganese Oxide and Nickel Oxide (both `insulatingMagnet`-type cubes)
read as individuals rather than one recolored shape reused twice. See STYLE.md's "Crystal
sprites" section for the mechanism.

**A player-created hybrid material (§5's Majorana mechanic) renders as an actual mixture
of both parents**, not one flat blended color — both parents' own shapes overlap
off-center, normal-alpha-blended (not additive; additive washes out against the
overworld's own non-black sky) so the overlap region genuinely mixes both colors, split by
a glowing seam. See `data/materials.ts`'s `combineMaterials`/`hybridParents` and
STYLE.md's "Crystal sprites" section.

World 10's wild pool (`WORLD_CRYSTALS[10]` in `data/materials.ts`) hosts exactly the
game's actual named hybrid-recipe results (§5's `HYBRID_RECIPES`) and nothing else —
worlds 1-9 never spawn a hybrid-recipe result as an ordinary wild, so the Mirror's
corridor plays back the player's own fusions/discoveries literally rather than as echo
flavor text. Standalone compounds whose own type has no dedicated world of its own
(MnBi₂Te₄ and Monolayer NiI₂, whose types tie to existing topics' sessions; GeTe, whose
ferroelectric type ties to none) instead live in the earlier world their topic anchors
to, or in World 9 (which can host any type) if it anchors to none — see the
crystal-database table above. Barium Titanate, also ferroelectric, spawns in both World 1
(its polarization order is spontaneous symmetry breaking, that world's own topic) and
World 9 rather than World 9 alone, per that same table's note. `WORLD_RIVALS[10]` ("The Adapted"), a
separate table from the wild pool, is the one entity in the game with no fixed main type at
all — a "no real compound, a model of you" finale boss whose type is decided live every
fight instead. It starts each battle mirroring the player's own current type
(`getPlayerMaterial`), then transmutes — type and look together, its name staying "The Adapted" — every time
the player's attack lands on it (a whiffed Ultimate, which never reaches it, leaves its form
alone), reactively taking on the type and look of a real, already-defined
compound (named only in the battle log: World 10 carries no material name, and a form it
models is a copy, never one of the golems worn as a disguise, `WORLDS.md` §6) that hosts
whichever quasiparticle class was just used against
it (`data/materials.ts`'s `typesHosting`, a reverse `MOVE_COMPATIBILITY` lookup, feeds
`allCrystals()` to pick a real compound of a genuinely matching type). The net effect
rewards varying attack classes rather than repeating one: having just adapted to host a
class, the *next* hit of that same class no longer gets the quasiparticle-mismatch bonus
against it. Implemented entirely in `BattleScene` (`adaptedForm`, `transmuteAdapted`,
`opponentView()`) as this one fight's own live state, not a change to the static
`WORLD_RIVALS[10]` entry itself (whose `type` field is only a placeholder for the pre-battle
overworld/dialogue preview) — its `moves` (attack moveset) stay fixed throughout, only its
defensive identity is dynamic; max HP was never tied to its identity in the first place (a
rival's own `rivalHpForWorld(world)`, unaffected by any transmutation — see §3's own note).
That reshaping fight is the first of the finale's three stages: once its bar is brought to
zero it comes apart and The Model of You stands, then The Quantum Adapted, each on a fresh
bar and each with a screen between (§6, `BattleScene.finaleStage`).

**Subtype combination flavor (real-compound tie-ins):** the same mechanic from §3
(main type + subtype → new material) has ready real-world flavor text once crystals are
named after compounds:
- superconductor + magnetic subtype → spin-triplet superconductor: Strontium Ruthenate
  (Sr$_2$RuO$_4$, historic triplet-SC candidate) or twisted graphene trilayers (observed
  spin-triplet SC under applied field, per session 5).
- superconductor + topological subtype → chernSuperconductor: same engineered platforms
  the chernSuperconductor row above already implements (a quantumSpinHall base +
  NbSe$_2$/CrBr$_3$ heterostructure, or the Fe-chains-on-Pb Majorana platform).

**Attacks are quasiparticles, not abstract labels.** Every move is named after the
excitation that actually carries it (`game/src/data/materials.ts`'s `MOVES`), and each
renders as its own distinct particle-effect silhouette in battle, one per move class and
therefore one animation per ordinary move (`game/src/art/attackStyles.ts`'s `EFFECT_STYLE`,
drawn by `game/src/art/attackShapes.ts`), picturing the excitation's own physics: Phonon
Beam is a compression pulse running down a straight lattice line, Magnon Wave a transverse
sine ribbon, Spinon Swap a singlet bond snapping into two spinons, Majorana Split two
mirrored half-glows recombining at the target, and so on -- `dev_notes/STYLE.md`'s "Attack
effects" section carries the full fifteen-shape roster and the shape grammar that keeps
them mutually distinguishable. There is deliberately no "impurity
scattering" move — disorder isn't a particle a crystal emits, so it has no place in the
move roster as an abstract attack.

**A crystal can only use moves its own physics supports** — `game/src/data/materials.ts`'s
`MOVE_COMPATIBILITY` table fixes, per main type, which quasiparticle classes it can host
(`game/src/data/TAXONOMY.txt` is this table's hand-edited design source, see above). The
three ordinary band types split three ways by how far a carrier gets: `metal` (e.g.
Graphene) gets Electron Pulse, Phonon Beam, *and* Plasmon Resonance (only a partially filled
band carries a plasmon); `semiconductor` (Silicon) gets Electron Pulse and Phonon Beam,
its gap narrow enough for an ordinary band electron but not a free electron gas;
`insulator` (Magnesium Oxide) gets Phonon Beam alone, its gap too wide for an ordinary
band electron to get through and its bands too empty for a plasmon. None of the
three gets Magnon Wave, since none has magnetic order to carry one. Every other class is
gated the same way to whichever types the actual physics motivates it for (Magnon Wave →
magnetically ordered types; Chiral Current → integer-Chern types; Helical Lock →
time-reversal-protected edge/surface types; Anyon Braid → fractional-Chern only; Majorana
Split → `chernSuperconductor` only, genuine topological pairing required; Higgs
Oscillation → any superconducting type; Vison Loop/Triplon Surge → quantum-spin-liquid
only; Spinon Swap → quantum-spin-liquid *and* Kondo-lattice, since a Kondo lattice
fractionalizes into spinons at its own Kondo-breakdown quantum critical point; Heavy
Fermion Drag → Kondo-lattice only; Ferron Switch →
ferroelectric/multiferroic; Electromagnon Drive → multiferroic only). This is enforced
everywhere the player's moveset shows up: the battle move menu (`getBattleMoves` = learned
moves ∩ compatible moves) and Noether's shop (same intersection, so she only ever offers
what the player's *current* crystal form can actually carry — see the transmutation
mechanic in §5).

**One deliberate exception: Kondo's five moves aren't attacks at all, so
`MOVE_COMPATIBILITY` doesn't apply to them.** Spin Screening, Charge Screening,
Symmetry Cloud, Restoring Cloud and Anomalous Cloud (`screening`, §5) are self-buffs —
casting one raises a cloud on the caster's own side instead of hitting the opponent, so there's
no defender to mismatch against and no compatibility list to check. Left off
every main type's `MOVE_COMPATIBILITY` list entirely rather than added to all of
them, they're purchasable and usable from any form regardless. Landau's two Analytic moves (`skyfallBeam`/
`groundEruption`, §5) and Skłodowska-Curie's two Ultimate moves (`ultimateMeteor`/
`ultimateNova`, §5) reach the same "usable from any form, never mismatches" result a
different way: their static `class` simply defaults to `phonon`, the same universal,
physics-motivated class Phonon Beam itself carries, rather than needing a class
of their own. An Analytic move's real risk/reward comes from the question
`BattleScene.showAnalyticQuestion` asks before the hit resolves: right answer
doubles the damage, wrong answer halves it. An Ultimate move instead asks three
questions in a row (`BattleScene.showUltimateQuestions`) and is all-or-nothing:
every answer correct lands the hit at full (already very high, see below) power,
any wrong answer whiffs it for zero. Separately, both Landau and Skłodowska-Curie
let the player tell them which quasiparticle each of their moves should carry
instead (§5's `getTunedMoveClass`, shared by both guardians' shops via the same
registry/save `moveClassTuning` map) — that choice feeds back into the
quasiparticle-mismatch rule below on top of the question's own multiplier, so a
tuned move mismatches a defender exactly like an ordinary attack of that class
would; an untuned one simply keeps the default `phonon` class's never-mismatches
behavior (still purchasable and usable from any form either way).

**Battle dynamics are deliberately simple: one type-interaction rule, not a chart.**
A per-attack, per-defender-main-type strong/weak effectiveness chart would stack a
second, untested multiplier on top of the quasiparticle-mismatch rule below for no real
gain in clarity, so there is no such chart. The single rule that governs type
interactions is §4's "quasiparticle mismatch": double damage when the defender's own
physics can't host the attacking move's quasiparticle class at all. See
`data/materials.ts`'s `canHost()`/`MOVE_COMPATIBILITY` and `BattleScene.resolveHit`.

**Move power scales with how unconventional the quasiparticle is.** An ordinary lattice
vibration or band electron is weak; a topological or non-Abelian excitation is strong — so
every move the player can buy from Noether outpowers the free starting Phonon Beam. Six
tiers, low to high (`data/materials.ts`'s `MOVES`): Phonon Beam (`phonon`, every crystal
has a lattice) < Electron Pulse (`electron`, an ordinary band electron) < Magnon Wave /
Plasmon Resonance / Ferron Switch (`magnon`/`plasmon`/`ferron`, tied — an ordinary collective
mode of a magnet, a metal, or a ferroelectric, none more exotic than the others; session
9's own RPA treatment names "the plasmon" as a quasiparticle in exactly those words) <
Electromagnon Drive / Triplon Surge (`electromagnon`/`triplon`,
tied — a magnon-phonon hybrid and a dimer magnet's own confined
triplet mode) < Spinon Swap / Vison Loop / Chiral Current / Helical Lock / Higgs
Oscillation / Heavy Fermion Drag (`spinon`/`vison`/`chiral`/`helical`/`higgs`/
`heavyFermion`, tied — fractionalized or topologically protected, but none of them
non-Abelian) < Anyon Braid / Majorana Split (`chargedAnyon`/`majorana`, tied for the most
exotic tier the ordinary Attacks roster covers: fractional braiding statistics and
non-Abelian zero modes).
Because Phonon Beam (`phonon`) is on every type's
`MOVE_COMPATIBILITY` list, it can never trigger the quasiparticle-mismatch double-damage
rule above — the one universal move is also the one that never gets the mismatch bonus, by
design. Landau's two Analytic moves (`skyfallBeam`/`groundEruption`) sit at power 10 on
purpose — level with the `spinon`/`vison`/`chiral`/`helical`/`higgs`/`heavyFermion` tier and
below only Anyon Braid/Majorana Split among the ordinary attack moves — since their real payoff is the answer-gated
2x/0.5x multiplier above, not raw power. Kondo's five moves (Spin Screening, Charge
Screening, Symmetry Cloud, Restoring Cloud, Anomalous Cloud, §5) carry the same low `power`
value, on par with Electron Pulse,
but it's never read as damage at all — they're self-buffs, not attacks, so `power` only
sets what a Feynman attempt on one costs (§5's `feynmanLevelCost`); a cloud's own price is
flat (§5's `KONDO_CLOUD_COST`). Skłodowska-Curie's two Ultimate moves (power 100, ten
times an Analytic move's power — above even Anyon Braid/Majorana Split, the ordinary
roster's own most exotic tier) are the exception to "power isn't the point": the
3-questions-all-correct gate is steep enough that raw power *is* the payoff once it's
cleared.

## 4. Battle system

This section is the battle of the original worlds. The Ultraquantum edition adds a state, a meter
and an attribute to it (§11).

Turn-based, speed-ordered by Momentum. The faster side doesn't just swing first each round —
it swings more often, scaling with how much faster it is: its hit count is its effective
Momentum divided by the slower side's, floored and capped at 5 (`clamp(floor(ratio), 1, MAX_MULTI_HIT)`).
The cap keeps an extreme Momentum gap from producing an unbounded hit sequence; the slower side
always still gets exactly one hit. All of the faster side's hits resolve first, consecutively,
before the slower side's single hit — and the round stops immediately if either side's HP hits
0 partway through, rather than firing the rest of the queued hits.

**Every swing is its own pick.** A round is a list of slots — one per hit, the faster side's
first — and on each of the player's own slots the move menu goes live and waits; between them its
buttons are dimmed, since a press does nothing. Swinging three
times in a round means picking three times, and the three picks are independent: three different
quasiparticles against three different weaknesses if that is what the fight calls for. The
opponent rolls its own move fresh on each of its slots for the same reason. This holds for every
move without exception, quiz-gated ones included, and the gate travels with the move rather than
with the round: each slot a Landau Analytic move is picked for asks its own question, and each
slot a Skłodowska-Curie Ultimate is picked for asks its own three. A player fast enough to swing
five times can spend all five on Ultimates and answer fifteen questions for it, or spend one and
take the ordinary attacks for the rest.

The "Turns" widget is what makes a multi-slot round readable: its leading icons are the current
round's own remaining slots, so how many picks are left before the opponent swings is on screen
throughout, with the tail tiling the next round's predicted shape.

**Self-buffs (Kondo's five moves, §5).** Kondo teaches five moves that are self-buffs, not
attacks — casting one raises a cloud on the *caster's own* side instead of hitting the
opponent, dealing no damage and never triggering the quasiparticle-mismatch rule below. Never
randomly rolled: the player picks which cloud by picking the move. A cast spends one slot like
any other pick, so raising a cloud on the first of several swings still leaves the rest of them
to attack with, and a side with a single slot spends its whole round on it.

**A cloud acts from the slot it is cast on until its caster's last slot `STATUS_DURATION` (3)
rounds later.** A side's cloud ticks down once per round, on that side's last slot, and never on
the round it was raised in; the third tick expires it. The caster's own slots in those rounds,
that final one included, all act under it (its crit and variance rolls, a Restoring Cloud's
heal), and it always meets exactly three of the opponent's rounds, whichever side is faster.
The faster side acts first in a round (above): a faster caster's cloud covers the opponent's
swing in the cast round and in the next two, then expires on the caster's own slot of the third
before the opponent swings; a slower caster has already taken the cast round's swing before its
cloud is up, and is covered for the next three, the cloud expiring after the opponent's third
swing.

Three of the clouds screen (below). The other two screen nothing coming in and act on the
caster instead:
- **Restoring Cloud** mends its caster `RESTORING_HEAL_FRACTION` (5%) of its max HP on the
  cast itself and again in each of its three rounds — four heals a cast — never past max. The
  physics is the Kondo effect carried through to its ground state: below the Kondo temperature
  the cloud binds the moment into a singlet, and the conduction sea the free moment was
  scattering settles back into a Fermi liquid around it (Nozières' local Fermi liquid).
- **Anomalous Cloud** pulls each of its caster's own chance rolls toward its best outcome
  (`data/balance.ts`'s `pullToward`): the crit chance toward 100%, the ±15% damage-variance
  roll toward +15%, and Franklin's Full Reflection (§5) on hits it takes toward 100%. Satellite
  Reflection's follow-up hit comes with every crit it pulls in. Only the caster's own rolls
  move: the opponent's crits against it are untouched, as is every term with no roll in it
  (mismatch, screening, Diffraction Shadow, Amorphous Halo, Last Scattering, Hybrid Aura, the
  quiz gates on Landau's and Skłodowska-Curie's moves) and every random draw that is not an
  effect of the caster's (the opponent's move pick, the Adapted's reshaping, World 9's rival
  type, which quiz question is drawn, a wild's stat roll). The physics is a Kondo lattice held
  at its quantum critical point, the Kondo breakdown YbRh₂Si₂ sits close to: the cloud is neither
  formed nor gone, fluctuations grow at every scale, and the metal turns anomalous
  (non-Fermi-liquid).

Restoring Cloud re-arms Franklin's Last Scattering (§5): the floor only holds a side above 1 HP,
and every heal lifts it back above, so a side holding both that acts before a one-swing
opponent cannot be knocked out for as long as it keeps the cloud up.

**A screening cloud screens one quantum number, and only damps a quasiparticle that carries it.** An
incoming hit is halved when the attacking move's *effective* class (`getTunedMoveClass`, so a
tuned Analytic/Ultimate move screens as whatever the player assigned it) carries the screened
quantum number, and lands in full otherwise — `data/materials.ts`'s `SCREENING_CHANNELS` is
the per-class table, and `BattleScene.screeningMultiplier` the single term it feeds:
- **Spin Screening** — halves `electron`, `magnon`, `spinon`, `triplon`, `electromagnon`,
  `chiral`, `helical`, `heavyFermion`. A charged anyon is deliberately absent: in a
  spin-polarized fractional state it carries fractional charge and fractional statistics, no
  spin.
- **Charge Screening** — halves `electron`, `chargedAnyon`, `chiral`, `helical`,
  `heavyFermion`, plus `plasmon`, `ferron` and `electromagnon`. The reading is "anything a
  Coulomb screening cloud couples to," not "nonzero net charge," which is what brings in the
  charge sector's own collective mode and the two dipole-active modes (free carriers screen
  polar order, which is why a ferroelectric metal is a rarity).
- **Symmetry Cloud** — halves the modes of a spontaneously broken symmetry's own order
  parameter, amplitude branch included: `phonon`, `magnon`, `ferron`, `electromagnon`,
  `higgs`. The Higgs is in because it is the order parameter's amplitude mode, the Goldstone's
  partner rather than a Goldstone itself. A plasmon is out because a normal metal breaks no
  symmetry.

`majorana` and `vison` are screened by nothing at all: neutral, spinless, and no order
parameter of their own. `phonon` being a Symmetry Cloud target means the universal move, and
every untuned Analytic/Ultimate move, is screened by that one cloud.

Every cloud deepens with Feynman's own move-leveling (§5, World 7) applied to that specific
Kondo move, the caster's own level only (`BattleScene.cloudLevel`, the same isPlayer-gated shape
`effectiveMovePower` uses for an ordinary attack's power):
- A screening cloud's screened fraction starts at half and follows `SCREEN_REDUCTION_BY_LEVEL`
  in `data/balance.ts`, a flat per-level table, 50% / 62% / 68% / 75%, rather than a base
  scaled by `MOVE_LEVEL_MULTIPLIERS` — a half scaled by the 3x top tier passes 1 outright, so a
  single cap would swallow the middle two tiers. The top tier stays short of full immunity by
  design.
- Restoring Cloud's heal is scaled by `MOVE_LEVEL_MULTIPLIERS` directly
  (`restoringHealFraction`): 5% / 7.5% / 10% / 15% of max HP a heal, 20% / 30% / 40% / 60%
  over a cast.
- Anomalous Cloud's pull is `MOVE_LEVEL_MULTIPLIERS` over the top tier's own 3
  (`anomalousPull`): 1/3, 1/2, 2/3, 1. A 20% crit chance becomes 47% / 60% / 73% / 100%, a
  Satellite-Reflection 40% becomes 60% / 70% / 80% / 100%, and Full Reflection's 30% becomes
  53% / 65% / 77% / 100%. At "Infinite" every one of the caster's hits crits at the top of the
  variance band, and with Full Reflection slotted every hit it takes goes back to its attacker
  for as long as the cloud is up — the top of the curve reaches certainty on purpose.

None of the five buff names doubles as a `MoveClass`, so a buff name never reads as if this
generic technique were tied to one specific move's quasiparticle.

Only one cloud can be active per side at a time — a fresh cast replaces whatever was already
there rather than stacking, so holding one cloud always means giving up the other four,
matching the deliberately simple "one type-interaction rule, not a chart" philosophy above.
Implemented generically per-side in `BattleScene.resolveSelfBuff`/`resolveHit` (the same
multiplier-term shape every other `resolveHit` factor already uses) rather than hardcoded to
"player only," even though only the player can currently learn the moves that apply them — no
`WORLD_CRYSTALS` entry knows them yet. Ticks down once per round per side regardless of how many
actions that side took this round, and expires with its own battle-log line appended the same
way a mismatch/crit clause stacks onto a hit's log line; a Restoring Cloud's heal adds its own
clause the same way. Clouds are battle-only and reset at the start of every fight — never
persisted to the save. A small pill under each side's HP bar in battle shows which cloud (if
any) is active and how many turns remain, and the cloud itself is visible for its whole
duration as an aura wrapped around the carrying crystal, one silhouette per cloud drawing its
physics (`art/screeningAuras.ts`, STYLE.md's "Battle status effects").

**Quasiparticle mismatch.** The sole type-interaction rule in battle (§3): a defender
whose own type can't physically host the attacking move's quasiparticle class at all
(`data/materials.ts`'s `MOVE_COMPATIBILITY`, checked via `canHost()`) takes that
hit at double force (`BattleScene.resolveHit`) — a plain band insulator has no magnetic
order to damp a magnon pulse with, so it lands unmitigated. Applies symmetrically
to both sides, same as every other `resolveHit` term. Surfaced in the battle log as "No
natural defense against this!". Kondo's screening term (above) sits alongside it as one more
symmetric `resolveHit` multiplier, so a mismatched hit against a screened defender resolves
both: doubled for the mismatch, then halved for the cloud.

**Hybrid Aura.** Every hybrid-recipe crystal (§5's `HYBRID_RECIPES` results, which are the
whole of World 10's wild pool) carries one built-in passive, Hybrid Aura
(`data/passives.ts`'s `BUILT_IN_PASSIVES`, read off the material itself by
`builtInPassiveIds` at the start of every battle rather than off any save key): its holder's
own hits land at ×1.3 (`HYBRID_AURA_ATTACK_MULT`, keyed off the attacker) and the hits it
takes are softened to ×0.7 (`HYBRID_AURA_DAMAGE_MULT`, keyed off the defender), both flat
`resolveHit` multipliers beside the mismatch, screening and Diffraction Shadow terms, so a
hybrid hitting a hybrid resolves both. Symmetric like every other term: a wild hybrid met in
World 10 carries it exactly as a fused player does, so World 10's wilds hit harder and hold
out longer than their stats alone say -- and fusing at Majorana's is a real power step, not
only a change of type. The Adapted never carries it (§6), whatever hybrid compound it
reshapes into: it is a model of a material, not a fused one. A reflected hit (Full
Reflection, §5) carries the number the hit resolved to, both aura terms included. Built into
the form rather than bought: it takes no Franklin slot, is never set aside, stands first in the Lab's
Abilities station (above Franklin's, with no slot diamonds), and lasts exactly as long as the player
wears a hybrid form. The additive glow every
hybrid already wears (STYLE.md's **Hybrid materials**) is the aura's whole visual; there is
no separate ground halo for it.

**World 1 opponents attack with phonon moves only, while the player is still unbuilt.**
Every opponent-side hit is rolled fresh from the opponent's own moveset
(`BattleScene.opponentAction`; World 10's third finale stage rolls
uniformly over the moves the player's type cannot host, §6). In World 1 that roll is filtered down to
the moves whose class is `phonon` — for the world's wild encounters and for its rival golem
alike — as long as *every* one of the player's three stats is still strictly below
`PHONON_ONLY_STAT_CEILING` (`data/balance.ts`, 5). `phonon` is the one class every type
hosts, so a phonon hit can never take the mismatch bonus above: a player who has not yet met
the mismatch rule cannot be double-damaged by a moveset they had no way to read. The
training-wheel comes off as soon as any stat reaches the ceiling — a few points bought from
Noether is enough — and worlds 2-10 always roll the whole authored moveset. The condition reads
`BattleScene.playerStats`, the snapshot `create()` takes from the registry, so it is settled
for the length of a fight; stats only ever change between battles anyway.

This is a battle-time filter, not a change to `WORLD_CRYSTALS[1]`: the same compounds
cross-spawn in later worlds (Iron and Cobalt in World 6, Barium Titanate in World 9) and keep
their full movesets there, and the Materialdex keeps listing every move a compound carries.
Every World 1 wild and the World 1 rival carry Phonon Beam, so the filtered pool is never
empty; the code falls back to the unfiltered moveset if one were ever authored without it.

**Move menu is grouped by kind and paged one kind at a time, not one flat list.**
`BattleScene.drawMoveMenu` splits the currently usable moves (`getBattleMoves`) into up to
four sections -- **Attacks** (every ordinary physics-gated move -- any move that isn't in
`ANALYTIC_MOVE_IDS` or `ULTIMATE_MOVE_IDS` and whose `class` isn't `'screening'`),
**Analytic** (Landau's two answer-gated moves, identified by move id rather than by any
shared class, tagged `★` with their own "right doubles it, wrong halves it" legend line under the header),
**Ultimate** (Skłodowska-Curie's two answer-gated moves, tagged `★★★` with their own
"all three right or no hit" legend line), and **Clouds** (Kondo's currently-active self-buff
move, at most one, since `getBattleMoves` only ever surfaces whichever one is
`kondoActiveMove`, §5, tagged with its own "on yourself, no damage, 3 rounds" legend line)
-- but renders only the page the player is currently on (`movePageIndex`), not all of them
stacked. A section only counts as a page at all if it has at least one usable move, so a
player with no Landau/Skłodowska-Curie moves bought or no Kondo move active never sees an
empty page, and the pager (◀/▶ buttons plus the Left/Right keys, `switchMovePage`) is hidden
entirely once there's only one page to switch between. A section with more moves than one
page can hold (`moveMenuPages`, capped at `MOVE_MENU_MAX_ROWS` -- 3 moves per page, 2 on a phone or tablet)
splits into several same-label pages instead -- `chernSuperconductor` (`electron`/`phonon`/
`higgs`/`chiral`/`majorana`, the broadest single main type's own `MOVE_COMPATIBILITY` list)
is the one form whose **Attacks** section needs this today, once every matching move is
unlocked, splitting its 5 moves into two pages (3 + 2). These groups work
differently enough from an ordinary attack (and from each other) that a flat stacked list
blurred the distinction -- and paging instead of stacking means a page's own font size
(`drawMoveMenu`'s `btnPx`) is budgeted only against that one page's moves, not the worst
case across every section at once; capping every page at the same 3-move limit is what keeps
that budget from binding at all except on a page of long labels at the largest text preset.
Each button also shows its power and, computed against the current opponent's type, a
`!!2x` tag when the quasiparticle-mismatch double-damage rule above applies, plus a one-line
bottom-of-panel legend spelling out that symbol; a button's label (move name plus any
`★`/`★★★`/`!!2x` tag) wraps onto a second line if it doesn't fit the panel's width on one,
with the whole page's font size shrunk uniformly, if needed, to keep every label on the
page within that same 2-line limit rather than a 3rd.

**Battle background per place.** A fight takes place where it started. The arena is the
real spot on the map, drawn from there by the overworld's own renderer
(`scenes/battle/arenaLand.ts`): its ground, its heights, what stands around it, a World 9
defect patch in the borrowed world's look, the landmarks on the horizon, and the next
world's land near a pass. The road is widened into a clearing that holds the two crystals,
so both always stand on walkable ground. A fight that did not start on a map gets a place in
the middle of one of the world's own. The map one walks on is a small model of the land,
and a fight shows the spot at its real scale: the near land is larger than on the road, most
on Nano and least on Macro (`scenes/battle/arenaZoom.ts`). A fight breaks in with a lattice that closes over
the panel that was answered and opens over the arena (STYLE.md, "Changing the screen"). The arena is still a backdrop: it is drawn once and
baked, and the air keeps the contrast with the crystals. STYLE.md's "Battle backdrop" section
has the visual rules.

**Wild encounter dialogue.** Bumping into a wild crystal opens an in-map dialogue
screen (`OverworldScene.showEncounter`, not a separate scene): a greeting line tied to
that material's main type (`game/src/data/greetings.ts` -- a magnet's greeting reads
differently from a superconductor's, since it's keyed by `MaterialType`, not generic) and
one physics question from `game/src/data/quiz.ts`'s `getWorldQuestion(world, materialName)`
together on that same screen -- one correct answer, one incorrect answer (order shuffled),
plus "let me pass." Formulas in a question or an answer are marked `$...$` in `quiz.ts` and
typeset when drawn, so a square root reads as a radical and `v_F` as a real subscript
(CODEMAP.md's "Formulas in question text"); at the largest text-size presets, a question and
its answers that together outgrow the canvas split across two arrow-joined pages rather than
shrinking or spilling (STYLE.md's "Wild encounter dialogue"). Worlds are the primary organizing unit for quiz content, not materials:
`WORLD_QUESTIONS[world]` is each world's own pool, scoped to that world's own topic and
difficulty (session NN.tex), and `getWorldQuestion` draws from it by default. A handful of
materials additionally carry their own supplementary pool in `MATERIAL_QUESTIONS`, and
`getWorldQuestion` coin-flips between the world's pool and that material's pool whenever the
material actually fought has one *and* is authored into this world's own `WORLD_CRYSTALS`
entry (`isNativeToWorld`). That second condition is what keeps World 9's inheritance from
dragging another session's topic in with a compound: World 9 draws every non-hybrid material
from worlds 1-8, and a pool written against World 7's session has no business being asked in
the defect world. A compound authored into World 9's own pool, Barium Titanate among them,
keeps its bonus layer there. This exists for
two distinct reasons: a couple of materials that spawn in two worlds (Barium Titanate,
Herbertsmithite) have authored content too topic-uniform to split cleanly between their two
worlds' own pools, so it lives as a shared bonus layer instead; and every named hybrid-recipe
result (`WORLD_CRYSTALS[10]`'s own wilds, spawning only in World 10) keeps its own pool so it
has a "material" side to draw against in World 10's own picker, described next. Quiz content
is sourced from the matching session's lecture notes, or, for materials whose topic has no
session of its own, written directly from the compound's real physics.

Every pool is asked in turn, the ones of the worlds and the materials as well as the Analytic and
the Ultimate ones: a question comes back only once all the others that may be asked have been, and
never twice in a row, for as long as the page stays open (`quiz.ts`'s `deal`). A streak draws each
question when it asks it, so one that ends early uses up only what was shown. So a round of five
Analytic swings asks five different questions, and a world with few questions does not repeat one early.

World 10 draws differently from worlds 1-9, since its wilds are hybrid-recipe results rather
than a course topic of their own: `getWorldQuestion(10, materialName)` coin-flips between the
fought hybrid's own `MATERIAL_QUESTIONS` pool and `ML_LECTURE_QUESTIONS`, a dedicated pool
sourced from session10.tex (the course's machine-learning finale -- neural network quantum
states, ML inside DFT, the Ising/Ising-gauge-theory "easy vs. hard" phase-classification
example, Hamiltonian learning), fitting since World 10's rival ("The Adapted") is itself an
adaptive AI.

Answering correctly multiplies the player's attack power for that battle (1.5×, shown in
battle as a gold fire burning upward around the player's crystal); answering wrong weakens it
(0.6×, shown as a purple fire burning downward); passing skips the battle entirely with no bonus or penalty and no scene change. A
world whose pool were empty would fall back to a plain "Fight!" / "Let me pass" choice on the
same greeting screen, though every world currently has a populated pool.

**Starting loadout and unlocking moves.** The player's crystal starts knowing only Phonon
Beam. Reaching world 1's middle tile for the first time introduces the guardian Noether (§5),
who sells every other move (`SHOP_MOVE_IDS`) for qumatessence, priced by move power
(`data/balance.ts`'s `shopCost`, re-exported by `data/materials.ts`, currently power × 5)
-- filtered down to whatever the player's *current* crystal form can physically carry (§3's `MOVE_COMPATIBILITY`), so a
semiconductor-type player (Silicon, by default) is only ever offered Electron Pulse until
they transmute into a form that supports more. Unlocked moves persist in the Phaser registry's `unlockedMoves` entry (a global
"moves learned," never erased by transmuting) and become available as battle buttons in
`BattleScene` once filtered through that same compatibility check
(`getBattleMoves` = learned ∩ compatible). The move list renders as a docked panel on
the right of the field (`BattleScene.drawMoveMenu`).
Noether's shop panel also carries a second tab for spending qumatessence on the player's own
Energy/Momentum/Lifetime stats (§3). The way out of a world is in no
panel, Noether's or any other guardian's: it is the prompt shown while the player stands at the
mouth of the pass, taken with Space or by a tap on the prompt itself
(`OverworldScene.confirmGate`). It challenges the world's rival crystal while the pass is shut
and crosses into World N+1 once that rival is beaten (§2), since the pass is where that world's
boss actually stands.

**Stakes.** An ordinary battle's qumatessence stake scales with the current world's
difficulty: winning earns it, losing costs it, floored at 0. It rises linearly from 50 in
World 1 to 200 in World 10, rounded to the nearest 10 (`BattleScene`'s
`battleStakeForWorld`), so the late game pays out meaningfully more than the early game
without inflating World 1. A rival fight always pays out double that same world's ordinary
stake, win or lose, since beating the world's gating rival is the harder, rarer fight. A
later epoch multiplies both (§3's table), so an ordinary win in World 10 pays 200, 600 and
1200 across the three.
Either way the player's crystal is fully healed afterward (`scenes/BattleScene.ts`) -- the
qumatessence stake, not HP attrition, is what's on the line from one battle to the next.
World 10's finale refills it between its three stages as well, and pays its rival stake once
for the whole chain (§6). The
battle's opening line and its win/lose closing line are both flavor text from
`game/src/data/greetings.ts`, likewise keyed by the wild material's type. After a loss one more
line stands under the physics of the opponent, "You know it a little better now."
(`DEFEAT_LESSON`), except in the finale's last two stages, which show no such physics.
In the last fight of the Ultraquantum edition the third stage says "You know her a little better now."
After a win a golem has a line of its own (`golemVictoryLine`).

**Post-battle screen and Qumatex.** Every battle's end screen also shows one
sentence tying the fight to the real physics of the material just fought
(`game/src/data/materialdex.ts`'s `materialBlurbFor`, at the length the Settings station's
Text Length row asks for (§5). Every wild crystal has an entry of its own, and the golems that
World 9 rolls take a generic one per `MaterialType`). The Qumatex station shows the same blurb in full
(`materialBlurb`). The first win over a wild crystal also says that it stands in the Qumatex, with the count of the station.
It is there since the meeting, and the win is the moment that tells. A crystal beaten on the one road is not told again on
the other, and Superposition Mode, where every crystal is listed from the start, has no such line. The first time a wild material is
encountered (not per-battle, and not for rival crystals, which are gate encounters rather
than collectible materials), it's
recorded into the Phaser registry's `discoveredMaterials` list
(`OverworldScene.recordDiscovery`); the Hub's Qumatex station (§2) indexes every real
compound in the game (`data/materials.ts`'s `allCrystals()`), not just discovered ones --
an entry not yet found shows as "???" with a masked crystal render rather than being
absent from the list entirely, so the index reads as a checklist of the whole game.
Filterable by type, laid out as a scannable left-column list of every (matching) compound's
name alongside a right-hand detail pane (name, blurb, and the compound's own rendered
crystal) for whichever one is selected (`HubScene.renderMaterialdexPanel`). A compound that also
carries a short chemical-formula/acronym form (`data/types.ts`'s `Material.shortName`, e.g.
"Manganese Oxide (MnO)", "Yttrium Iron Garnet (YIG)") shows it in parentheses right after the
full name (`data/materials.ts`'s `materialDisplayName`) -- optional, only set where a
genuinely shorter, recognizable form exists; a compound whose own `name` already is that
short form (e.g. "YBCO", "Bi₂Te₃") doesn't carry one.

## 5. Guardians, economy, and story arc

Every one of the ten worlds has its own guardian, waiting mid-corridor
(`OverworldScene`'s `WORLD_GUARDIANS` table, every entry's `tile: 'middle'`) rather than
at the goal -- the goal tile is occupied by that world's boss (see below), so a guardian
is someone the player meets partway through the journey, not a gate to it. Nobody
gets through a world without that meeting: their row is open only on the clearing, and the
first step onto it, at any of its tiles, is the introduction and opens their panel by itself; afterwards
their panel is opened deliberately, by standing with them (their tile or any of the eight
around it) and pressing Space, the same approach-read-press the passes use
(`OverworldScene.guardianAtPlayer`/`talkToGuardian`, STYLE.md's "Guardians in the
overworld"). Every
guardian stays reachable once met by standing in the Lab as their own clickable avatar
(`HubScene.spawnGuardianAvatars`, `data/save.ts`'s `metGuardians`)
-- clicking one opens that guardian's own panel (shop, teleport
hub, transmutation) directly in the Lab, the same panel `open` callback `WORLD_GUARDIANS`
uses when the player walks up to them mid-world, with no change to the player's own
world/scene/position (`HubScene` implements `GuardianPanelHost`, the interface every
guardian-panel file is written against -- see CODEMAP.md's "Guardian panels"). Opening a
guardian is never itself a way to travel; Bloch's panel is the one guardian panel with an
explicit travel action of its own (its destination rows), which still moves the player
like any other deliberate warp. Every guardian has a
real mechanic (Noether, Bloch, Dresselhaus, Landau, Majorana, Anderson, Feynman, Kondo,
Franklin, Skłodowska-Curie) -- a guardian without one yet would fall through to the
shared `OverworldScene.showGuardianLore` panel (avatar + quote only), but nothing
currently does. World 10's guardian (Skłodowska-Curie) is gated behind actually walking
to World 10 rather than any earlier "met" save state -- her id, `sklodowskaCurie`, is
deliberately distinct from any id used earlier in the game, so no pre-existing save
state can mark her met before the player has actually reached her.

- **Noether** → world 1 middle → sells every extra attack move and stat upgrade in the
  game (fitting, since Noether's theorem is literally "symmetry implies a conservation
  law" -- here, conserving enough qumatessence gets you a new move or a sharper stat)
- **Bloch** → world 2 middle → folds space between worlds: teleports the player to any
  world they've already visited (`scenes/panels/bloch.ts`'s `showBlochHub`) -- fitting, since a
  Bloch state is a superposition spread across every unit cell, not pinned to one.
  "Visited" is per epoch (§2): once a second epoch is unlocked the table is headed by a row
  of numbered epoch tabs, it lists the worlds reached in the epoch whose tab is lit, and
  travelling to a world of another epoch is what moves the player onto it. A destination is
  paid for once, whichever epoch it is first travelled to in.
  The destination list is the shared list+detail left column (`renderListColumn`,
  `scenes/panels/listDetail.ts`, STYLE.md's "List+detail panels"): it always lists all ten
  built worlds, masking rows the save hasn't discovered to `???`, and pages itself
  (`scene.blochPage`) whenever those ten rows don't fit one page at the current text-size
  preset. Superposition Mode (see §7) reads every built world as discovered
  (`isSuperpositionMode()`, the same short-circuit Dresselhaus/
  Majorana/Anderson use for their own candidate pools, not the persisted
  `visitedWorlds` list), so every row is a named, travelable destination immediately -- even
  from the Lab on a save that has never yet crossed a pass; walking through a world's own pass
  (below) is the other way to move between worlds, one step at a time
  rather than a jump to an arbitrary destination. Each individual destination is
  its own one-time `BLOCH_DESTINATION_COST` (15) qumatessence unlock (registry/save
  `blochUnlockedWorlds`, a list of world numbers already paid for) -- traveling to a
  world for the first time costs qumatessence and unlocks that destination in the same
  click, every later trip there is free, the same one-time-unlock-then-free-forever
  shape Franklin's passives and Skłodowska-Curie's Ultimate-class unlocks already
  use, just keyed per destination rather than per passive/class since teleporting isn't
  a purchasable move or passive of its own. Priced lowest of the four repeatable-action
  guardians (Bloch/Dresselhaus/Anderson/Majorana) since a single destination is pure
  convenience -- it grants no new battle power, only skips walking to one
  already-reachable world. Superposition Mode bypasses this per-destination cost
  entirely (`isSuperpositionMode()`, not the persisted list), since in that mode every
  world is open from the start, and a price on the way there would close what the mode opens
- **Dresselhaus** → world 3 middle → lets the player transmute into any *single* crystal
  they've already defeated, or back into the starting one (`scenes/panels/dresselhaus.ts`'s
  `showDresselhausPanel`/`transmuteInto`) -- fitting,
  since her real physics is that a material's properties come from how its atoms are
  *structured* (its nanostructure and phonon spectrum), not just which atoms they are, so
  understanding a defeated crystal's structure well enough is what lets the player rebuild
  themselves into it for a while. She still belongs at world 3 despite the topic there being
  topological band structure: her own early work characterizing bismuth's band structure is
  a real historical precursor to the Bi-Sb/Bi₂Se₃ family that became the first 3D topological
  insulators. Transmuting changes the player's look, type, and which moves are currently
  usable (§3), without erasing any move already learned or touching their stats or max HP
  (max HP is never tied to crystal form at all -- see §3's own note on it). Superposition
  Mode's blanket unlock grant (§7) also seeds the player's own starting `playerForm` --
  see Majorana below, since the two guardians share that one slot. **Excludes every hybrid-recipe
  result** (`data/materials.ts`'s `isHybridMaterial`, every one of which lives only as a
  World 10 wild, never an earlier one) -- becoming a fused state is specifically Majorana's
  mechanic below, not this one. In Superposition Mode the candidate list is every non-hybrid
  crystal in the game (`data/materials.ts`'s `allCrystals()`, filtered) rather than only ones
  actually defeated. `PLAYER_MATERIAL` (Silicon) is on the list always, in both modes and
  before any wild is beaten, and is always free: it spawns in no wild pool (§3), so there is no
  way to defeat one, and the form every player starts in has to stay reachable once it is left.
  It is added to this one list only, never to `defeatedMaterials`, `discoveredMaterials` or
  `dresselhausUnlockedCrystals`, so the Qumatex count and Majorana's and Anderson's pools do
  not see it. Each other crystal is its own one-time
  `DRESSELHAUS_TRANSMUTE_COST` (25) qumatessence unlock (registry/save
  `dresselhausUnlockedCrystals`, a list of crystal names already paid for) -- becoming a
  given crystal for the first time costs qumatessence and unlocks it in the same click,
  every later transmutation back into it is free, the same shape Bloch's per-destination
  gate above uses -- priced above Bloch's since committing to become one specific
  crystal (its own look, type, and moveset all at once) is a bigger capability swing per
  option than pure travel convenience. Superposition Mode bypasses this per-crystal cost
  entirely the same way Bloch's does
- **Landau** → world 4 middle → sells two quiz-gated moves (`skyfallBeam`,
  `groundEruption` -- `scenes/panels/landau.ts`'s `showLandauPanel`, `data/materials.ts`'s
  `ANALYTIC_MOVE_IDS`, a hardcoded pair of move ids rather than a shared class --
  neither move has a class of its own to be identified by, see below) -- fitting,
  since Landau's own physics (Landau quantization -- a perpendicular field collapsing a
  continuous band into flat, equally spaced levels) is world 4's topic itself. Using one asks a physics-equation question first (`data/quiz.ts`'s
  `ANALYTIC_QUESTIONS`, `BattleScene.showAnalyticQuestion`): answer right and the hit
  lands at 2x, answer wrong and it lands at 0.5x, and the hit's own log line says which. Each move costs `ANALYTIC_MOVE_COST`
  (100) qumatessence to learn (`data/balance.ts`), a flat price rather than Noether's
  power × 5: a right answer doubles the move's power 10, so what is sold is a power-20 hit
  that can carry any quasiparticle the player's form hosts, and it is priced as that hit at
  Noether's own rate. Off its raw power it would cost the same as the power-10 ordinary
  moves it out-hits at every quiz accuracy (a question has two options, so even a coin
  flip averages 1.25x). The price is also one World 4 wild win (`battleStakeForWorld`).
  Each question is tagged with the
  world number(s) whose course topic it belongs to, and `getQuestion(ANALYTIC_QUESTIONS, visitedWorlds)`
  draws only from questions tagged with a world the player has already visited (falling
  back to the full unfiltered pool if that intersection is ever empty) -- an early
  player is quizzed on early-world physics, not topics they haven't reached. Each move
  also gets its own dramatically flashier, per-move (not per-class) visual, deliberately
  reading as stronger than every other move class (`art/attackStyles.ts`'s
  `ANALYTIC_SHAPES`, drawn by `art/attackShapes.ts`'s `playBeam`/`playEruption`):
  `skyfallBeam` drops a multi-layer column of light from off the top of the screen --
  a white-hot core, two swirling side-rays, a trail of falling sparks, and a radiant
  sun expanding at the point of origin; `groundEruption` bursts a wide double
  shockwave ring and a bright geyser core up through nearly twice the shard count of
  the burst silhouette's particle cluster. Each move's static `class` simply defaults to `'phonon'` --
  the same universal, always-hostable class Phonon Beam itself carries -- so an
  untuned move is purchasable/usable from any form and never mismatches, without
  needing a class of its own. Their displayed name is always "`<quasiparticle>` Lance"/
  "`<quasiparticle>` Eruption" (`tunedMoveDisplayName`), defaulting to "Phonon Lance"/
  "Phonon Eruption" while untuned -- `skyfallBeam`'s own display name reads "Lance," not
  "Beam," so it never collides with the free starting Phonon Beam move once both default
  to `'phonon'`. Buying a move (or later revisiting Landau) is also where the quasiparticle
  is chosen: the panel's left column lists each move as a heading and the open one's
  hostable quasiparticles as its entries (offering
  `TUNABLE_MOVE_CLASSES` -- every ordinary Attacks-section class (i.e. every class
  except Kondo's `'screening'`) -- filtered down to only the ones the player's
  *current* form can actually host, `canHost(playerMaterial.type, cls)`: a class as
  narrow as `'electromagnon'` (only the `multiferroic` type hosts it) only ever
  shows up while the player is wearing a multiferroic form, rather than being a free
  "always mismatch nearly every opponent" pick regardless of form. `'phonon'` is on
  every `MOVE_COMPATIBILITY` list, so the filtered list is never empty) that assigns
  the move's registry/save `moveClassTuning[moveId]` entry (a map shared with
  Skłodowska-Curie's Ultimate moves below, since both guardians' shops read and write
  the same generic tuning helpers), labeled with the quasiparticle's own bare
  name (`quasiparticleLabel`, e.g. "Magnon" for `'magnon'`) rather than the
  class id itself or the matching ordinary move's own full name. This choice only feeds
  `getTunedMoveClass`, which `BattleScene`'s quasiparticle-mismatch check reads in
  place of `move.class` for these two ids (see §3/§4) -- still purchasable/usable
  from any form and still asks its question regardless of tuning. The displayed name
  always folds in the current quasiparticle (`tunedMoveDisplayName`, e.g. `skyfallBeam`
  tuned to `'magnon'` reads as "Magnon Lance" everywhere -- the move menu, the
  question panel, the battle log), built from the quasiparticle's own label plus each
  move's fixed shape word ("Lance"/"Eruption") rather than a second hand-authored word
  list. There is no untuned
  state: a move whose class was never picked carries `'phonon'`, in the fight and in the
  panel alike (`tunedClassOf`). For a bought move the pane reads "Already tuned to
  `<name>`." on the tuned class, and on any other class the form can host "Tuned to
  `<name>`. Retuning is free." with a `Tune to <name>` button (the list follows the
  current form, so retuning after a transmute only offers what the *new* form can
  host). The picker only filters at *pick*
  time, though, so a tuned assignment can still outlive a later transmute into a
  form that can't host it; `getTunedMoveClass` guards that case by falling back to
  `'phonon'` (the one class every form hosts) whenever the player's
  *current* form can't host the saved assignment, and `tunedMoveDisplayName`/the
  pane's status line follow the same fallback so the name and the mismatch math never
  disagree -- the status line reads "It carries Phonon for now, since your
  crystal cannot host `<name>`." in that state (the bare quasiparticle noun,
  `quasiparticleLabel`, not the move's own shape word).
- **Majorana** → world 5 middle → lets the player fuse two crystals they've already
  defeated into a new hybrid material and become it immediately
  (`scenes/panels/majorana.ts`'s `showMajoranaPanel`/`data/materials.ts`'s `combineMaterials`) -- but only a curated
  catalog of named parent pairs (`data/materials.ts`'s `HYBRID_RECIPES`/
  `hybridRecipeResult`), keyed by parent *name* rather than main type, not any two
  defeated crystals. The catalog is closed by name rather than governed by a generic
  "these two main types always produce that main type" rule, because such a rule would
  have to forbid same-type pairs on the reasoning that "fusing two superconductors isn't
  a new phase" -- but real platforms include exactly that (Twisted Bilayer Graphene from
  two graphene sheets) -- so a pair with no named recipe simply can't be fused, same-type
  or not. Every recipe mirrors a real (or credibly engineered) platform -- an InAs/Al
  Majorana nanowire; two Graphenes → Twisted Bilayer Graphene (magic-angle
  superconductivity); Chromium + Bi₂Te₃ → Cr-doped (Bi,Sb)₂Te₃, magnetic doping of an
  undoped topological-insulator host, where the Cr breaks time-reversal symmetry and turns
  Bi₂Te₃'s helical surface state into a single chiral edge channel -- a zero-field quantum
  anomalous Hall state; CrI₃ + NbSe₂ or NbSe₂ + CrBr₃ → topological-superconductor
  heterostructures (the latter is Kezilebieke et al., Nature 2020); Iron + Lead → the
  Fe/Pb Majorana chain, literalizing the mechanic's own worked example; CrI₃ + CrI₃ →
  Twisted CrI₃, a *theoretically proposed* (not yet confirmed) multiferroic from
  noncollinear moiré spin textures; two 2H-phase MoTe₂ monolayers → the existing
  Twisted Bilayer MoTe₂ entry (its own "zero-field fractional quantum Hall from
  topological flat bands" already
  *is* the fractional Chern-insulator result, so the recipe resolves to that entry rather
  than a duplicate); 1T-phase + 1H-phase Tantalum Disulfide → a Kondo-screened
  heterostructure; HgTe + CdTe → HgTe/CdTe Quantum Well, the original
  Bernevig-Hughes-Zhang quantum spin Hall platform (König et al., Science 2007) --
  neither parent is topological on its own, only the engineered quantum well is;
  Graphene + Monolayer Boron Nitride → Rhombohedral Pentalayer Graphene/hBN Moiré, the
  2023-2024 zero-field fractional quantum anomalous Hall result -- real graphene/hBN
  devices are aligned for exactly this reason, though the recipe (like every other one
  here) is narrative rather than literal 1:1 stoichiometry, since the real result is five
  graphene layers, not one.
  Recipe results are ordinary `WORLD_CRYSTALS` entries (all of them World
  10's pool, see §2/§7 below) rather than synthesized on the fly, so a hybrid
  encountered wild and one fused by hand are the exact same crystal, and every one of them
  carries the built-in Hybrid Aura passive (§4: its own hits ×1.3, hits it takes ×0.7, no
  slot, never set aside, listed at the Lab's Abilities station) for as long as it is worn;
  `combineMaterials` additionally attaches `hybridParents` so the fused form still renders
  as an actual visual mixture of both parents. Deliberately no memory of earlier fusions to instantly
  re-become -- every visit picks a fresh pair the same as any other combine; the player's
  *current* form (which may already be a hybrid) still persists on its own via `playerForm`
  regardless. In Superposition Mode the ingredient pool is every crystal in
  the game, unfiltered (unlike Dresselhaus above) -- a hybrid's own defeated-material entry,
  if any, simply won't match any `HYBRID_RECIPES` pairing as a further parent, so no extra
  filtering is needed here. Each individual hybrid *result* is its own one-time
  `MAJORANA_FUSE_COST` (400) qumatessence unlock (registry/save
  `majoranaUnlockedResults`, a list of result names already paid for) -- keyed by the
  fused result's own name rather than by parent pair, since no two different pairs in
  `HYBRID_RECIPES` currently produce the same result, so "have I paid to become this
  hybrid" is the same question regardless of which pair first reaches it. The cost only
  shows up (and is only charged) once a specific hybrid result is actually confirmed;
  browsing every reachable hybrid in the panel's table costs nothing, the same
  "browsing is free, only committing costs" shape Anderson's host pick uses below.
  Priced on another scale from the other three repeatable-action guardians
  (Bloch/Dresselhaus/Anderson), because a fused form is more than a change of type: it
  carries Hybrid Aura (§4), an always-on ×1.3 dealt / ×0.7 taken that takes no slot. One
  hybrid result is therefore priced as the passive it comes with rather than as an
  option -- level with what Franklin's Diffraction Shadow costs to run (its 200 plus the
  200 first slot, below), a single flat multiplier sold four worlds later. At World 5
  that is a little over three wild wins (`battleStakeForWorld`), so the first fusion is
  something to save up for rather than a purchase made in passing. Superposition Mode
  bypasses this per-result cost
  entirely the same way Bloch's/Dresselhaus's do. Majorana and Dresselhaus above also
  share one further Superposition-only behavior: the mode's blanket unlock grant (§7)
  seeds the player's own starting `playerForm` if the player hasn't transmuted/fused
  for real yet, coin-flipped between Dresselhaus's plain-crystal pool and Majorana's own
  hybrid-result pool, then a random pick within whichever pool wins -- so a fresh
  Superposition save starts as a random ordinary crystal or an already-fused hybrid
  rather than always the default starting form
- **Anderson** → world 6 middle → "dopes in" a crystal the player has defeated as an
  impurity, and teaches one specific move from that crystal's own moveset
  (`scenes/panels/anderson.ts`'s `showAndersonPanel`/`learnImpurityMove`/`dopeInSelected`) -- a
  two-step pick (host,
  then which of its moves to learn, or none). Picking a host only records which one the player
  is browsing; the persisted `andersonDopant` (save.ts) is written only at the
  second step, replacing whatever was doped in before -- only one impurity species
  at a time, and previewing a candidate's moveset and backing out leaves the previous impurity's
  channel untouched. The learned move is an
  ordinary append to `unlockedMoves`; whether it actually shows up in the battle menu is
  gated by `MOVE_COMPATIBILITY` (§3) checked against the *union* of the player's own
  current form and the currently doped-in impurity's type (`getBattleMoves`) -- an
  impurity's channel is real for as long as the impurity stays doped in, and disappears
  the moment a different crystal is doped in instead, the same way a real dopant atom's
  bound states vanish if you swap in a different dopant species. The impurity can also be
  taken out altogether: a Remove button sharing the "Currently doped with" line on the
  host-pick step (`removeImpurity`) sets `andersonDopant` back to null, the empty slot a
  fresh Story save starts with, so the player's own form is back to hosting only its own
  classes; learned moves stay in `unlockedMoves` and the host stays paid for, so doping it
  back in restores the channel for free. That is the second step's own "Dope in `<host>`
  (free)" row (`hostDoping`), which brings an impurity in without a new move. An impurity opens
  every class of its type, not only those of the moves it can teach, so the row is there for
  any host that opens a class the player lacks right now, paid for or not, and names the
  learned moves that become usable; a host already paid for keeps it in every form, also one
  that hosts all of its classes itself. A doped-in impurity is
  visible on the player's own crystal for as long as it is carried: one small guest crystal
  in the doped compound's own color and habit, seated in the base of the player's otherwise
  unchanged body (`art/crystals.ts`'s `opts.dopant`, STYLE.md's **Doped crystals**), drawn
  everywhere the player appears rather than only in Anderson's panel -- the overworld, a
  battle and its turn-preview row, the Lab. Anderson's own pane previews it before the
  commitment: it draws the player's crystal carrying whichever impurity is being browsed,
  under that impurity's name. Distinct from
  Dresselhaus (become the whole state) and Majorana (fuse two states together):
  Anderson borrows a single excitation channel without becoming anything, and the look says
  so -- a small guest in an unchanged host, never the two co-equal bodies of a fusion. Host
  pool excludes any `isHybridMaterial` (a Majorana fusion, or one of world 10's own
  named recipe-result wilds) -- doping in an impurity is meant to be one real compound's
  own excitation, not a channel a fusion already borrowed from two others. In
  Superposition Mode the host pool is every non-hybrid crystal in the game, same as
  Majorana's own ingredient pool -- and since Superposition Mode also auto-grants every
  move id to `unlockedMoves` on every world entry, no host has a move left to teach there, and
  the free dope row is the whole second step. Each individual host is its own one-time
  `ANDERSON_DOPE_COST` (35) qumatessence unlock (registry/save `andersonUnlockedHosts`,
  a list of host crystal names already paid for) -- keyed by host rather than by which
  move was learned, so once a host is unlocked, learning *any* of its moves (now or
  later) is free. The price is for learning: it shows up (and is only charged) at the second
  step, on a move the player does not know yet (`learnImpurityMove`), while doping the host in
  for the moves already known costs nothing and leaves the host unpaid. The first step
  (browsing which host to look at) stays a free preview. Priced between Dresselhaus's and
  Majorana's: a persistent extra
  move-class channel is a smaller swing than fusing into a whole new content category,
  but Anderson also sits later in the world 1-10 progression than either. Superposition
  Mode bypasses this per-host cost entirely the same way the other three do, and a new
  Superposition save is born with `andersonDopant` set to a random non-hybrid crystal
  (`data/save.ts`'s `defaultSave`) -- unlocking every host doesn't itself put anything in
  the single active-impurity slot, the same reasoning behind Kondo's/Franklin's own seeded
  picks below. It is rolled once per save rather than on every world entry the way
  Kondo's/Franklin's are, so an impurity the player removes stays removed
- **Feynman** → world 7 middle → a different mechanic shape entirely from every other
  guardian's: leveling up a move the player already owns (`data/materials.ts`'s
  `MOVE_LEVEL_NAMES`/`MOVE_LEVEL_MULTIPLIERS`/`MOVE_LEVEL_STREAKS`,
  `getMoveLevel`/`effectiveMovePower`/`feynmanLevelCost`/`moveDisplayName`,
  `scenes/panels/feynman.ts`'s `showFeynmanPanel`) -- fitting, since
  Feynman's own diagrammatic technique (expand a many-body calculation as a picture
  built from vertices and propagator lines instead of writing it out term by term) is a
  direct notational sibling to world 7's own course topic: session07.tex's "Tensor
  diagrams" section draws a tensor as a point with legs, joining two legs meaning
  summing over a shared index -- the same "represent a contraction as a picture" idea a
  Feynman diagram's own vertices-and-propagators notation uses. Any unlocked move the
  player's current crystal can carry (`unlockedMoves` filtered by `hostableMoveIds`: the
  form's own classes plus its Anderson dopant's; regardless of which guardian originally
  sold it -- Noether's ordinary attacks, Landau's Analytic pair, Kondo's self-buffs, which
  no form fails to host, an Anderson-doped move, even the starting Phonon Beam) can be
  leveled through three fixed
  tiers, one at a time in sequence (a move must already hold tier N-1 before N can be
  attempted): **Double** (1.5x, a 2-question streak), **Triple** (2x, a
  4-question streak), **Infinite** (3x, an 8-question streak) -- "Infinite" is
  hyperbole, not a literal unbounded-power claim; the real cap is the flat 3x.
  For an ordinary attack move that multiplier scales its `power` (`effectiveMovePower`,
  below); for Kondo's five self-buffs, whose own `power` is never read as damage in the
  first place (§5 Kondo bullet, §3/§4), it instead strengthens that cloud's own effect
  (`BattleScene.cloudLevel`): a screening cloud's screened fraction (capped well under
  100%), Restoring Cloud's heal, Anomalous Cloud's pull -- see §4's Self-buffs paragraph
  for the exact per-level figures -- so leveling a Kondo move is a real mechanical upgrade
  too, not a name-only one.
  Registry/save `moveLevels` (moveId → 0-3, `data/save.ts`) is permanent once a tier is
  reached, the same "first time costs, permanent afterward" shape every other
  guardian's one-time unlock already uses. **That is a ceiling, not a setting: a move is
  carried at whichever unlocked tier the player picks**, a second registry/save map
  (`carriedMoveLevels`, written from the tier row in Feynman's own pane and free to change
  as often as they like, since the tier was paid for when it was landed). `getMoveLevel`
  reads the carried tier and is what every other part of the game means by a move's level
  -- its power, its name prefix, its cascade, a Kondo cloud's strength --
  while `getUnlockedMoveLevel` reads the ceiling and is used only to decide what the next
  attempt targets. A move with no carried entry is carried at its ceiling, so a player who
  never touches the row sees the always-deepest behaviour, and a freshly landed tier is
  carried automatically. Cost to attempt a given tier is
  `move.power * 5 * level` (`feynmanLevelCost`) -- the same "priced off the move's own
  raw power" shape Noether's `shopCost` uses, scaled again by how deep a tier is being
  attempted. Unlike every other guardian's gate, the payment and the gate are
  decoupled: the qumatessence is spent the moment the attempt starts, before a single
  question is asked, and is never refunded regardless of outcome. Nothing but an answer leads
  away from such a question, so a stray key or a stray touch does not cost the price -- landing the whole
  streak (`data/quiz.ts`'s `getQuestion`, on the same visited-world-filtered
  Analytic pool Landau's own single question draws from) writes the new level; missing
  even one question anywhere in the streak (the same "stop at the first wrong answer,
  no partial credit" shape Skłodowska-Curie's Ultimate-move gate uses, generalized to a
  variable streak length instead of a fixed 3) leaves the move at its previous level
  with the payment still gone. The streak plays out in the overworld panel itself, as
  its own purchase-shaped flow (`scenes/panels/feynman.ts`'s own question UI, built the
  same way `OverworldScene.showEncounter`'s pre-battle quiz is), not mid-battle the way
  Landau's/Skłodowska-Curie's own quiz gates fire -- Feynman's leveling attempt is a
  standalone decision made at his panel, not something triggered by using a move in a
  fight. A leveled move's effective power (`effectiveMovePower`) -- or, for one of
  Kondo's five, its cloud's strength (`cloudLevel`) -- only
  applies to the *player's own* copy of that move id -- an opponent's own use of the
  same move id (an ordinary wild's Electron Pulse, say) is never affected, since move
  levels are the player's own save state, not a property of the move itself; the level prefix folds
  into a move's name wherever it is swung or shown in full (`moveDisplayName`, threaded through
  the battle move menu/log and the detail pane of every panel that shows a move the player
  carries), while the narrow list columns beside those panes leave it out, where the same word on
  every row would crowd out the names -- the same way
  Landau's/Skłodowska-Curie's tuned-quasiparticle name already does
  (`tunedMoveDisplayName`) -- `moveDisplayName` falls back to a move's own static name
  for Kondo's five `'screening'`-class self-buffs specifically, since they have no
  quasiparticle for `tunedMoveDisplayName` to read. Feynman has no single "active" slot
  the way Kondo/Franklin/Anderson/Dresselhaus-Majorana do (§7) -- every move he levels
  stands independently -- so Superposition Mode's blanket unlock grant treats
  "everything already unlocked" for him as every move's `moveLevels` *ceiling* set
  straight to 3 (max), unconditionally, every time the grant reapplies. It never writes
  `carriedMoveLevels`, so the player's own choice of which tier to carry survives the
  grant reapplying, and no seed-once check is needed to protect it the way one protects
  Kondo's/Franklin's/Dresselhaus-or-Majorana's own picks. A Superposition Mode playthrough never
  has to actually answer Feynman's own questions to reach max level -- his panel still
  works exactly as in Story Mode if visited, the detail pane of every move saying that it is
  already at "Infinite", with no level left to buy. The rows carry no level in either mode.
- **Kondo** → world 8 middle → sells five self-buff moves (`scenes/panels/kondo.ts`'s `showKondoPanel`,
  `data/materials.ts`'s `KONDO_MOVE_IDS`) -- Spin Screening, Charge Screening, Symmetry
  Cloud, Restoring Cloud, Anomalous Cloud -- each of which deterministically raises one
  cloud on the *caster's own* side instead of attacking the opponent, active from the cast
  slot until its caster's last slot three rounds later (§4), dealing no damage and never checking
  `MOVE_COMPATIBILITY` at all. Each of the first three screens exactly one quantum number and
  halves only the incoming attacks whose quasiparticle carries it (§4's Self-buffs paragraph
  for the three class lists, `SCREENING_CHANNELS` for the table itself); Restoring Cloud mends
  its caster instead, and Anomalous Cloud pulls its caster's chance rolls toward their best
  outcome. That is what makes the choice between them a read of the next fight rather than a
  ranking. The generalization is the guardian's own physics: the Kondo effect is a
  conduction-electron cloud screening a local moment until the moment is gone, Charge
  Screening is that same cloud doing Thomas-Fermi screening of a charge disturbance instead,
  Symmetry Cloud restores the continuous symmetry an ordered state gave up, so it damps that
  order parameter's own modes, Restoring Cloud is the screening carried through to the singlet
  and the local Fermi liquid it leaves behind, and Anomalous Cloud is a Kondo lattice held at
  its quantum critical point. Each of the five, like every other move in the game, can be
  leveled up at Feynman's panel (§5/§4 above) -- since Kondo's `power` is never read as
  damage, leveling one instead strengthens its cloud (`BattleScene.cloudLevel`), not a power
  number: a screening cloud from 50% unleveled up to 75% at Infinite tier, capped so even a
  maxed-out cloud leaves real damage coming through; Restoring Cloud from 5% of max HP a heal
  up to 15%; Anomalous Cloud from a third of the way to each roll's best outcome up to all of
  it. Each cloud costs `KONDO_CLOUD_COST` (150) qumatessence to learn (`data/balance.ts`),
  one flat price for all five: a cloud deals no damage, so there is no power to price it
  from, and which of the five is worth holding depends on the opponent rather than on the
  cloud. That is just under one World 8 wild win (`battleStakeForWorld`) and below
  Franklin's 200-225 one-slot passives (below), since a cloud takes a turn to raise and
  lasts three where a passive is on for the whole fight. The player can buy all five
  independently, but only one is ever usable in battle at a time -- registry/save
  `kondoActiveMove`, switched only by returning to Kondo's own panel (a bought-but-inactive
  move stays in `unlockedMoves`, it just fails `getBattleMoves`' own extra check), since
  Kondo's own technique resolves one cloud at a time, not every cloud at once -- the same
  reasoning DESIGN.md gives for excluding a generic "impurity scattering" damage move in §3
  applies here too: this isn't free-form disorder, it's one specific technique the player has
  to choose and commit to. The shop panel itself doubles as the switch -- a bought-and-inactive
  move gets a "Make `<name>`
  active" button, the active one shows a dimmed "`<name>` (active)" tag instead, and every row
  (bought or not) shows the move's own one-line description in its detail pane, the same
  list+detail shape Franklin's own panel uses. Buying the *first*
  Kondo move activates it automatically (still "picked by talking to Kondo," just in the same
  click as the purchase) so a fresh purchase is never invisible in battle with no explanation;
  buying another on top of an already-active one doesn't, and switching between
  already-bought moves is always its own explicit click either way. Superposition Mode's
  blanket unlock grant (`OverworldScene.applySuperpositionUnlocks`, §7 -- shared by every
  world entry and by the Lab itself) seeds `kondoActiveMove` to a random one of the five
  moves if it's still unset, for the same reason -- granting every move id doesn't help if
  none of Kondo's five actually pass `getBattleMoves`' extra check -- picked randomly
  rather than always the same one so a fresh Superposition save doesn't always start on the
  same move.
- **Franklin** → world 9 middle → teaches five passive abilities
  (`data/passives.ts`'s `FRANKLIN_PASSIVE_IDS`, `scenes/panels/franklin.ts`'s `showFranklinPanel`) --
  an always-on, whole-battle modifier rather than a move picked from the battle menu
  each turn. All five can be bought independently, but a passive only runs while it has
  room: the crystal starts with no passive slot, Franklin sells up to three
  (`PASSIVE_MAX_SLOTS`) one at a time, and every passive takes up a fixed number of them
  while active (`Passive.slots` -- one each for Diffraction Shadow, Satellite Reflection
  and Amorphous Halo, all three for Last Scattering and for Full Reflection). Which are
  active lives in registry/save `activePassivesByOwner`, oldest-equipped first, and the
  slots bought in `passiveSlotsByOwner`; both change only at Franklin's panel -- the
  "learn several, equip what fits" shape Kondo's five self-buff moves use with a single
  free slot (above) -- fitting, since Franklin's own physics (X-ray diffraction of a defect-riddled
  or porous crystal -- a real, if lesser-known, tie between Rosalind Franklin's
  characterization work and world 9's "excitations and defects" topic) is world 9's
  topic, and a passive with no per-turn choice and no duration/tick-down is itself a
  clean fit for "always on for this battle," unlike Kondo's 3-turn buffs:
  - **Diffraction Shadow** -- incoming damage is multiplied down (×0.85) for the whole
    battle, the way porous carbon attenuates and scatters an X-ray beam.
  - **Satellite Reflection** -- doubles its holder's own crit rate (20% → 40%,
    `ANYON_ECHO_CRIT_MULTIPLIER`; Kondo's Anomalous Cloud is the only other thing that moves
    that rate, §4), and
    each critical hit throws off a secondary diffraction peak: a bonus follow-up damage
    tick (~30% of that hit's damage) immediately after.
  - **Amorphous Halo** -- softens the quasiparticle-mismatch double-damage rule
    (2x → 1.5x, `canHost`/`BattleScene.resolveHit`) -- a diffuse, defect-broadened halo
    partially shrugging off a hit that would otherwise land unmitigated.
  - **Last Scattering** -- an attack that would take its holder to zero leaves it at 1 HP
    instead (`LAST_SCATTERING_MIN_HP`), provided the holder had more than 1 HP when the
    attack landed: Beer-Lambert attenuation never reaches zero, however thick the
    sample. "One attack" is one resolved hit together with its Satellite Reflection echo
    tick (`BattleScene.damageFloor`, decided once per hit before any of its damage lands),
    so the echo can never finish what the hit was held from finishing; each swing of a
    multi-hit round is its own attack, so a holder already at 1 HP is not protected
    again -- the passive buys exactly one more hit than the numbers allow, never
    immortality. The name is the game's own coinage rather than diffraction vocabulary;
    the physics it stands on is the attenuation law.
  - **Full Reflection** -- three incoming hits in ten (`FULL_REFLECTION_CHANCE`) bounce
    straight back onto the attacker for the full damage number it would have done, and
    the holder takes nothing: total external reflection, a grazing X-ray beam below the
    critical angle never entering the crystal at all. The reflected damage is the number
    the hit resolved to (the defender's own Lifetime lever, mismatch and crit included),
    not re-resolved against the attacker; a reflected hit throws off no Satellite
    Reflection echo, since it never landed on the defender, and lands on the attacker
    subject to the attacker's own Last Scattering floor. An attacker can KO itself this
    way -- the ordinary win/lose check runs after every hit regardless of whose swing it
    was, the finale's stage-falling path included. A whiffed Ultimate is never
    reflected (nothing reaches the defender). The roll
    is the holder's own, so the holder's Anomalous Cloud (§4) pulls it toward
    certainty -- every hit, at that cloud's top tier.

  **Pricing.** A one-slot passive costs about what a first slot does, a 200-225 band
  (`Passive.cost`), so learning a lesson and making room for it are purchases of the same
  size. A passive that takes all three slots costs ten times that much (Last Scattering
  2750, Full Reflection 2500), since each is a whole loadout by itself. Slots are bought one at a time from the
  same panel at `PASSIVE_SLOT_COSTS` -- 200, 800, 3200 -- each rung four times the one
  before, so the ladder reads as three different purchases rather than one price paid
  thrice: the first slot is about one world-9 battle stake (~180) and is what makes any
  passive active at all; the second is a real late-game saving; the third -- the only way
  to hold Last Scattering or Full Reflection -- costs more than three of
  Skłodowska-Curie's per-class Ultimate unlocks (1000 each), a finale-scale goal rather
  than a world-9 shopping trip. A passive's slot size is its weight in the loadout, sized
  by how much of a fight it decides: a flat multiplier is one; a guaranteed survival and
  three hits in ten bounced back whole are all three. Slots are the same
  pay-once-then-free-forever shape as Bloch's/Dresselhaus's/Anderson's/Majorana's
  per-option unlocks; filling them with an already-bought passive is free, as is setting
  one aside.

  **The panel** is a list+detail panel (`scenes/panels/listDetail.ts`, the same shape
  Kondo's uses): the five passives on the left, and on the right the player's own
  crystal wearing the previewed passive's ground halo (the same halo a battle and a
  world draw under it; an active passive shows the whole active loadout at full alpha, every active
  halo stacked, since that is what the crystal wears; an inactive one shows
  its own halo alone, dimmed), its description, a status line and one confirm button --
  "Learn", "Make active", or "Set aside", the status line always naming how many slots
  the passive takes. Slots read as icons (`art/slotIcons.ts`'s diamonds, in Franklin's
  lavender): every passive's row carries one filled diamond per slot it takes, and the
  crystal's whole ladder -- used slots filled, owned free ones open, unbought ones a faint
  outline -- stands beside the slot button. Slots are not passives and are not rows among
  them: the next rung of the ladder is its own button under the list
  -- "Buy slot N (`<cost>`)" (shortened to "Buy (`<cost>`)" where the
  diamonds leave too little room), then a dimmed "All slots owned" tag. The Lab's
  Abilities station shows the same icons: its list is the passives the crystal runs (a
  hybrid's built-in Hybrid Aura first, then the active Franklin ones), each Franklin row
  with its diamonds, Franklin's slot ladder under the list, and the selected one's halo,
  slots and description in the detail pane. Making a passive active
  uses the free slots; when they are not enough it sets the oldest-equipped passives
  aside until it fits, and the status line names them before the click; a passive that
  needs more slots than the crystal owns says so and its button is inert. Buying a
  passive that fits in the free slots activates it in the same click (so a purchase is
  never invisible in the next battle, the same reasoning as Kondo's first-purchase
  auto-activation); one that doesn't fit stays learned-but-idle until the player makes
  room.

  Superposition Mode's blanket unlock grant (§7) buys all three slots and seeds
  `activePassivesByOwner.franklin` to random picks drawn until no further one fits, if
  nothing's equipped yet, the same seed-only-if-unset shape as Kondo's own
  `kondoActiveMove` pick above.
- **Skłodowska-Curie** → world 10 middle → the guardian of the finale world, regarded
  as the leader of the guardians' circle, teaching the game's one capstone mechanic:
  two "Ultimate Move" moves, `ultimateMeteor`/`ultimateNova` (`data/materials.ts`'s
  `ULTIMATE_MOVE_IDS`, displayed as "`<quasiparticle>` Meteor"/"`<quasiparticle>` Nova"
  via the same `tunedMoveDisplayName` Landau's Analytic moves use), each at power 100 --
  ten times an Analytic move's power, and the highest of any move in the game (§3).
  Landing one requires answering three quiz questions in a row, all correct
  (`data/quiz.ts`'s `ULTIMATE_QUESTIONS`, drawn by `getQuestion` from a broad,
  any-topic pool rather than restricted to visited worlds the way Landau's Analytic
  pool is -- fitting a finale that asks the player to show mastery of everything, not
  one world's own topic); `BattleScene.showUltimateQuestions` stops at the first wrong
  answer, since the outcome (a whiff for zero damage) is already decided at that point,
  and the turn is still spent either way. Her pricing model is deliberately not the flat
  per-move purchase every other tunable-move shop uses: instead of buying the move
  outright, each quasiparticle class costs `ULTIMATE_CLASS_UNLOCK_COST` (1000)
  qumatessence to unlock *per move*, the first time it's picked for that move -- after
  which retuning back to an already-unlocked class is free forever, mirroring how
  ordinary retuning is already free once a move is owned, except the unlock is
  per-class here rather than per-move. A move whose tuned class the current form cannot host
  fights with phonon for free, so the pane says that it has reverted and does not sell phonon
  in that state. The first unlock of either move also adds it to
  `unlockedMoves` so it appears in the battle menu. Once tuned, an Ultimate move's
  battle-side quasiparticle-mismatch math reads exactly like Landau's Analytic moves
  (`getTunedMoveClass`, the same shared `moveClassTuning` map both guardians' shops
  write to) -- no battle-side special-casing beyond the 3-question gate above. A
  successful 3-for-3 hit plays a multi-phase "Final-Fantasy-style summon" animation
  (windup/summon-circle → charge → impact → aftermath, 4-6 seconds total,
  `art/attackUltimates.ts`'s `playMeteor`/`playNova`) -- dramatically longer and flashier
  than any other move's effect in the game (`playBeam`/`playEruption`, by comparison,
  run under a second), fitting a move that's meant to read as the game's actual finale
  attack.

**Boss avatars.** Every built world's rival/boss (`WORLD_RIVALS`/`getRival`) is named
for a real compound's *polycrystalline* form (e.g. World 1's Polycrystalline Silicon
Golem) rather than a generic RPG monster name, and, while still undefeated, stands
visibly at the goal tile as a gigantic landmark (`OverworldScene.spawnBossSprite`,
`art/boss.ts`'s `makeBossCrystal`) that literalizes that name -- a towering,
top-heavy humanoid silhouette (one crystal for a head, big shoulders, arms
hanging to oversized fists, planted legs, no face) put together from whole crystals
of the material's own habit, drawn as every other crystal of the game is. The
crystals do not touch: a dark field with strands of violet light in it holds them in
the shape of a body, since their own order is what the Decoherence broke
(`WORLDS.md` §6). World 10's has a fan of shards at its back and the network running
through it in the player's own colour. It reads at a glance as unmistakably more dangerous than an ordinary wild crystal
from a distance, long before the player reaches it. It's a pure visual
landmark: the fight itself is only reached by pressing at the pass
panel. The same `makeBossCrystal` look carries through every later view of that same
rival -- its own pre-fight taunt dialogue (`OverworldScene.showRivalEncounter`) renders
it too, rather than reverting to the plain `makeCrystal` an ordinary wild encounter's
greeting uses, and the fight itself carries it on: `BattleScene` renders a rival's
opponent crystal at `BOSS_CRYSTAL_SIZE` (bigger than an ordinary wild encounter's),
at its own spot left of and below the usual opponent one so the taller, wider
silhouette clears both the boss banner on the top rail above it and the move menu below, instead
of the plain `makeCrystal` every wild battle uses. A rival's spot is a *ground*
reference rather than a body centre: the golem is placed by its feet, so they meet
the arena floor exactly and its contact shadow, the arena's own floor shadow and any
ground-anchored attack effect all pool on one line under it. It is also the one
combatant that never hovers -- a gem floats, a golem stands (STYLE.md's "The contact
rule").

**Passes between worlds.** Every world's corridor narrows into a pass at each end
(`world/generators/shared.ts`'s `narrowGoalPass`/`openStartMouth`), and those passes
are how the player moves between worlds. The rival stands in the forward one and bars
it while it lives; once it falls the pass clears, a board names the destination, and
the next world's palette shows through the notch beyond. Both passes share one
interaction — walk to the mouth, read the prompt, press to commit
(`OverworldScene.confirmGate`) — so arriving at a pass never transitions or starts a
fight on its own. The backward pass carries no state, since the way back is open from
the moment the player walks in through it; landing in the earlier world that way puts
the player at *its* far end with that world's goal already marked reached, so arriving
reads as walking in from the far end rather than restarting the whole corridor. World
1's backward exit is not a pass and carries no board, because it leads to the Lab, which
is not a place. Both directions are ordinary walking, not a menu action, alongside
Bloch's teleport hub (§5) for jumping to an arbitrary already-visited world. Every
crossing regenerates the destination world's map fresh, the same "walking between
worlds always lays out a new corridor" rule §7 describes for every other transition.

**The Settings station** (`scenes/panels/hubStations.ts`'s `showSettingsPanel`) holds thirteen
settings in four categories the player switches between at the top of the panel: Gameplay
(difficulty tier -- §3, wild-encounter density, world size), Story (story screens, story length,
tutorial tips), Presentation (text size, language, full screen, touch controls) and Sound (music style, music
volume, effects volume). Every one of them
but full screen is its own preset list in `data/settings.ts` and its own save field; full
screen has neither, being read live from the browser (below).

**Wild-encounter density.** That station lets the player choose how often ordinary wild
crystals spawn per roll, one for each row of the base grid (§2) -- Low/Normal/High/Very High
(`data/settings.ts`'s `DENSITY_PRESETS`), persisted like every other save field. Every
preset has a least number of wilds a map stands up, one at Low and four from Normal on
(§2's floored ceiling), and as many more as its grid has more ground.
Takes effect the next time a world map is generated (a fresh world entry or an
explicit regenerate), not retroactively on the map the player is currently
standing on.

**Story screens and tutorial tips.** The same station's Story category turns off the screens
that stop play: the world-entry lore, a rival's taunt and the between-worlds beat on one row,
the contextual tutorial popups on the other (`data/settings.ts`'s `ON_OFF_PRESETS`,
`tutorialTipsEnabled`/`storyScreensEnabled`). Off suppresses the screen, never the content --
each trigger still fires where it always did, marks its own
`tutorialTipsSeen`/`worldLoreSeen`/`storyBeatsSeen` entry and hands straight back to whatever it was gating, so the Lab's Tutorial and Story
stations fill in on exactly the schedule they otherwise would and hold the skipped text for
whoever wants it. That is what the setting is for: a player replaying, or one who would rather
not be stopped, rather than a way to cut the story out of a save. Turning a row back on plays
the screens still ahead of the player rather than replaying the ones already passed. Story
screens are the one setting whose default depends on the mode (`defaultSave(superposition)`):
on in Story Mode, off in Superposition Mode, which begins with the story told (§7). The finale
screen is exempt from the switch, being the run's only acknowledgment that it is finished.

**Text length.** The same category's Text Length row picks how much the prose a player meets
while playing says: Brief (the default) or Detailed (`data/settings.ts`'s `STORY_LENGTH_PRESETS`,
save field `storyLength`, named for the story it was built for). Everything the row governs is
written twice, the Detailed text and a Brief one roughly a third its length, with the same keys
and the same shape, so a screen or a panel only chooses which table to read, and each reader
falls back to Detailed for a missing Brief entry:

- The screens that carry the arc: world-entry lore, a rival's taunt, the between-worlds beat
  and the finale (`WORLD_LORE_BRIEF`/`RIVAL_TAUNTS_BRIEF` in `data/worldLore.ts`,
  `STORY_BEATS_BRIEF`/`FINALE_BODY_BRIEF`/`FINALE_STAGES_BRIEF` and the finale's two
  end-of-battle lines in `data/story.ts`; `worldLoreFor`/`rivalTauntFor`/`storyBeatFor`/
  `finaleBodyFor`/`finaleStageFor`/`finaleVictoryLineFor`/`finaleDefeatLineFor`), with the same
  two-page and two-part shape. A Brief entry keeps every beat WORLDS.md's voice rules require
  and gives up only texture.
- The tutorial popups (`data/tutorial.ts`'s `TUTORIAL_TIP_BRIEF`, `tipBodyFor`). A topic read
  only at the Tutorial station has no Brief body.
- The guardians' panels, since a panel is opened again and again: every guardian's opening
  line, in both modes (`data/guardianQuotes.ts`'s `GUARDIAN_QUOTES`/`GUARDIAN_QUOTES_BRIEF`,
  `guardianQuoteFor`), the physics paragraph under a stat in Noether's shop
  (`data/statLore.ts`'s `STAT_LORE_BRIEF`, `statLoreFor`) and the blurb under a destination in
  Bloch's (`data/worldFlavor.ts`'s `WORLD_FLAVOR_BRIEF`, `worldFlavorFor`).
- The Qumatex blurb in the end-of-battle summary, since it follows every fight
  (`data/materialdex.ts`'s `MATERIAL_BLURBS_BRIEF` and the per-type
  `TYPE_FALLBACK_BLURBS_BRIEF`, `materialBlurbFor`). A Brief blurb keeps the compound's one
  physics claim with its numbers and its hedges ("predicted", "candidate"), and a golem's
  still names the order that boss lost.
- The quasiparticle paragraph in the Lab's Moves station (`data/moveLore.ts`'s
  `MOVE_CLASS_LORE_BRIEF`, `moveClassLoreFor`).

One rule decides which of those texts are written twice and how long the Brief one is, and
`content-lint` (check 19) holds every table to it on its own. A governed text of
`BRIEF_MIN_WORDS` words or more (30, `data/settings.ts`) has a Brief sibling; a shorter one is
already brief, has none, and reads the same at both lengths (a compound whose blurb is one
sentence). Each Brief is between 0.25 and 0.45 of its Detailed sibling's words: short enough
to be brief, long enough that it gave up texture rather than a claim. Each table as a whole
stays at or under 0.40, table by table, so the finale's five texts cannot drift behind the
lore's twenty pages. Brief is the default because these texts stop play or are met again and
again, and a player who wants the whole of it picks Detailed once.

Text with a single version, the same at both settings: the goal-tile line (one sentence), the
encounter greeting and the win/lose lines (`data/greetings.ts`, a sentence each), quiz prompts
and options (a shortened question is a different question), and the one-line effect
descriptions under a Kondo cloud or a passive, which the same lint check keeps under
`BRIEF_MIN_WORDS` words. The Lab's Story, Tutorial and Qumatex stations always show the full
text, since they are where the full text lives: what Brief leaves out of a story screen, a
popup or a blurb is read there.

**Text size.** The same Settings station offers Compact/Normal/Large
(`data/settings.ts`'s `FONT_SCALE_PRESETS`, 1x / 1.5x / 2x on every base px size
authored in the game, applied through `ui/text.ts`'s `fontPx()`/`fontScale()`).
Read live, so a change lands the next time any panel or label redraws. Its
default is the one that depends on the device rather than on a constant
(`defaultFontScale()`): a handheld -- a coarse pointer with no hover, i.e. a
phone or a tablet, `isHandheldDevice()` -- starts at Large, everything else at
Normal, on the grounds that the same canvas is read on a screen a fraction the
size. A touchscreen laptop is a desktop by that test, which is deliberate: it
hovers and it is read at arm's length. Only a save with no stored value takes
the device default; a stored preset is the player's own choice and is left
alone on either kind of device.

**World size.** The same Settings station offers Nano/Meso/Macro
(`data/settings.ts`'s `WORLD_SIZE_PRESETS`) -- one multiplicative factor (0.7 / 1 / 3)
applied to every length a world is built out of: the grid itself
(27x50 at Meso, and wider and longer for the worlds on the larger grid, §2), every corridor width, every branch, spur, spiral and lane
offset, and every stretch measured in rows. A tile is the same size on screen at
every setting and the draw distance is unchanged, so a bigger world is a longer walk
down a wider corridor rather than the same walk seen from further away. Like the
density above it, this is read at map-generation time, so it applies to the next
world entered. It also sets how much larger the land is in a fight than on the road
("Battle background per place"), which counts from the next fight on.

**On a phone and a tablet.** The game works on a computer, on a phone and on a tablet, menus
included (STYLE.md's "On a phone and a tablet" has the rule and its numbers). Every button is as tall as a finger
needs, a touch beside a button takes it, and an upright phone is asked to turn.

**Touch controls.** The same Settings station offers Auto/On/Off
(`data/settings.ts`'s `TOUCH_CONTROLS_PRESETS`) for the four on-screen walking
arrows the overworld draws in its bottom-left corner
(`scenes/overworld/touchControls.ts`). Walking was the one action with no click
target of its own, so those arrows are what make the game playable in a phone or
tablet browser; Auto, the default, resolves per device (`isTouchDevice()`), and
On/Off are the player's override in either direction. Read each time the road
comes up, so a change is there as soon as the player leaves the Lab. The keyboard path is untouched by any
of the three values: the arrows are an addition, never a replacement, and the
standing goal of keyboard-only play (`CODEMAP.md`'s "Input") still holds.

**Full screen.** The same Settings station offers On/Off for whether the game fills the whole
screen rather than sitting inside a browser tab. `F` does the same thing from anywhere in
the game (`ui/fullscreen.ts`, installed per scene by `installFullscreenKey`), and on a phone or a
tablet, which have no `F`, so does a button in the corner of the screen (STYLE.md's "On a phone
and a tablet"). Alone among the
rows it is deliberately not persisted: a browser grants fullscreen only from inside a user
gesture, so a saved value could not be honoured at boot and the row would claim a state the
game is not in. The browser holds the state instead, the row reads it live, and the
panel redraws on Phaser's `ENTER_FULLSCREEN`/`LEAVE_FULLSCREEN` events, so leaving
with `Esc` or pressing `F` while the panel is open moves the highlight too. Its two chips act on
the pointer's release (one that follows a press on that same chip), where every other chip acts
on the press: on a touchscreen the press is a
`touchstart`, which browsers do not count as a user gesture, so a press-bound chip would be
refused on exactly the phones and tablets that have no `F` key. An iPhone gives no page the
whole screen. There the button and the row's On say how to add the game to the home screen, from
where it opens with no browser around it. On Android some browsers are an app around the system's
WebView and may refuse or never answer, so there the note names other browsers instead. A
desktop browser without the API gets no row, and a handheld that runs the game from its icon gets
neither the row nor the button. This is
what makes the game fill a laptop screen without the player knowing the browser's own
fullscreen key.

Three kinds of number deliberately don't scale, and the reasons are worth keeping:

- **Counts, not lengths** -- how many domains the bulk of World 3 is parted into,
  how many vortices World 5 winds around, how many defect patches World 9 carries,
  how many legs World 7's network has. Holding the count and scaling the feature is
  what makes a bigger world the same picture rather than a busier one; for World 9
  it is also what keeps the defect *concentration* (patch area over corridor area)
  the same at every size.
- **Periodic motifs** -- World 2's unit cell and World 6's magnon wavelength are
  lengths of the material, not of the map, so a bigger crystal is more unit cells at
  the same lattice constant rather than stretched ones. World 2's lane
  consequently gets wider with the world while the lattice of palms keeps its own
  period, so a Macro grove is more palms across the same aisles.
- **The two narrow places** -- the guardian's clearing (`gladeHalf`, three tiles to each side, two at
  Nano) and the pass throat (`PASS_HALF_WIDTH`, three tiles wide) are the same at every larger
  size. The clearing is one place *relative to the world it interrupts*, and a pass is a
  doorway between two worlds rather than a feature of either. `verifyChokepoint` proves
  invariant B by closing the clearing's own tiles on the guardian's row.

**Plot hook:** a "Decoherence" is spreading through the quantum material worlds, causing wild
materials to lose their protected properties. The player masters each phase of
matter to stabilize it. World 10's boss is revealed as the source — an entity
that reshapes itself live in battle to counter whatever quasiparticle class the
player just attacked with, then stands as the finished record of the player, and
last as the environment that did the learning (§6's three stages).

**Story beats between worlds.** The plot isn't only the tutorial's first page and
the ending — beating each world's rival shows a short Decoherence-arc line
(`data/story.ts`'s `STORY_BEATS`, keyed by the world just beaten; the narrator
observing the beaten golem's release as that world's material made whole again,
then a look forward — WORLDS.md §6 holds the rules for that voice) before the
player walks into the next world (`OverworldScene.showStoryBeat`), previewing that
world's biome and nudging the plot forward one step at a time. It is read over the
fade of the first crossing. A player who beats the rival and leaves by the Lab
instead, reloading or folding on with Bloch from there, never crosses that pass, so the beat
still owed is read on the first entry to the next world, ahead of its lore. Each
beat is told once per save (`storyBeatsSeen`), like the entry lore below: crossing the open pass
again, beating a rival stood back up (§2) or walking the road in a later epoch tells nothing
twice, and the Lab's Story station keeps the text. World 10 has no entry, since the
Adapted is not freed, and a world with no beat is simply crossed, so a missing one
is never a dead end.

**World-entry lore and the rival's taunt.** `data/worldLore.ts` holds two more
pieces of per-world Decoherence-arc content, both explaining how the Decoherence
specifically manifests in that world's own physics rather than gesturing at it
generically. `WORLD_LORE`'s two-page history of the world plays once per save the
first time the player steps into it (`OverworldScene.showWorldLore`, gated by
`hasSeenWorldLore`/`markWorldLoreSeen` against its own `worldLoreSeen` save field —
kept separate from `visitedWorlds` because Superposition Mode's blanket unlock grant
(`applySuperpositionUnlocks`, §7) pre-seeds `visitedWorlds` with every built world --
from the Lab itself, before the player has ever crossed a pass -- which
would otherwise suppress every world's lore screen at once). It plays
before the goal/middle auto-dialogues and the `'controls'` tutorial tip if more
than one of those is due on the same entry, since it's the more establishing
content. `RIVAL_TAUNTS` gives each world's rival gate a two-part taunt
(`OverworldScene.showRivalEncounter`) — a narration-plus-dialogue opener, then a
second part that raises the stakes, chained as two pages before the "Battle!"
button. Beside it stands "Not yet", since a lost fight here costs double. It closes the panel and
leaves the pass shut, on both roads. Decided by the owner on 2026-12-29. World 9's taunt is written to hold for whichever of its eight
randomly-rolled rival types actually shows up rather than naming one; world 10's is
the story's climax reveal. A world with no matching entry shows no lore screen, and
its rival gate shows a single generic line, so it's never a dead end.

**Goal-tile banner.** Reaching a world's far edge shows a one-line banner
(`data/story.ts`'s `WORLD_GOAL_TEXT`, keyed by world) naming that world's own
physics; a world with no matching entry shows the generic "You reached the far
edge of this world!" instead, so it's never a dead end. The banner is a caption on
the place: it shows while the player stands at the far edge and no panel is open,
directly under the corner labels and no larger than the Normal text size, so that it
clears the name over the rival's head. Where it still reaches that name (the tallest
names, at the largest text) the name is hidden for as long, since the pass prompt says
it.
World 10's line speaks of the Adapted as present, so once it has fallen the banner
reads `WORLD_GOAL_TEXT_FALLEN`'s line instead (`worldGoalTextFor`): the road's end,
with every world lying ahead on one map and nothing watching.

**The ending.** At the map in the open place at the end of World 10 the prompt offers to
study it, and taking it opens the finale panel (`OverworldScene.showFinalePanel`,
`data/story.ts`'s `FINALE_TITLE`/`FINALE_BODY`) every time. The panel is read standing
beside the map, so its text speaks from there: the worlds on it are how the thing that
trained on the player saw them, nothing was undone (what it learned stays learned; that
the light stays gone is seen and not said), and nothing is measuring now. It stands over the map, which stays in view, and ends in two
buttons: the large one to the map's own page (§2), "On to Epoch N" once that epoch can be begun or is open and
"Study the map" otherwise, and "Farewell", which closes it and leaves the player at
the map. The narrator never steps outside the story to address the player as a
player.

**The after-story.** Once all ten rivals have fallen in Epoch 2, and again in Epoch 3
(§2), the same panel reads that epoch's after-story in place of the ending
(`data/story.ts`'s `AFTER_STORY`, keyed by the epoch just cleared, with the same two
buttons): the ending was read at this map an epoch ago, and what is new is what
answers from past the map. It stays when a rival is stood up again, since the epoch was
cleared once (`wasEpochCleared`). Each one tells something the one before did not. Epoch 2's:
the Decoherence seems to have stopped, but the Adapted never chose what to learn, it
was pointed, and whatever pointed it is out in the dark over the sea behind the map, taking care not
to look at the player; a voice asks for one more pass. Epoch 3's: what that is and what
it wanted. It computes in superposition, so it could never measure the player itself
and set something else to do the looking, and it has been waiting for a material whose
coherence survives everything sent against it; the voice says the player is finally
ready. It is a quantum computer, never named as one, never drawn, and it is the
expansion's to show (WORLDS.md §6 holds the rules for it). Both chapters are listed in
the Lab's Story station after the ending, each readable once its epoch is cleared. The edition
itself is §11.

## 6. Boss design

A world's boss is the rival golem holding its forward pass. The encounter is one shape
in all ten worlds: reach the goal, and the pass mouth answers a keypress
(`OverworldScene.confirmGate`) with the rival's two-page taunt
(`showRivalEncounter`, `data/worldLore.ts`'s `RIVAL_TAUNTS`), then the battle, then the
crossing into world N+1. The guardian sits on the near side of that fight, so a player
can shop and prepare before ever facing the rival (§2).

What makes one boss different from another is the physics it carries rather than a
mechanic of its own. A rival fights with the same battle system a wild crystal does
(§4), at rival stats, throwing its world's own excitation -- from World 3 on decohered, since a golem's
coherence was ground out of it (`GOLEM_MOVE_IDS`), so what it throws is named for what
it used to be. The golems of Worlds 1 and 2 throw the plain phonon of their lattice, and silicon
also its electron. A boss's type decides what the player's own quasiparticle lands double
against, which is the preparation the fight actually asks for.

Two of the ten answer to something other than a fixed row in `WORLD_RIVALS`:

- **World 9's rival** is a golem like the rest, but its type is rolled on every visit,
  and it throws the rolled host's own signature quasiparticle, decohered like that
  of the golems from World 3 on (§2, `RIVAL_9_TYPES`/`RIVAL_9_MOVES`).
- **World 10's "The Adapted"** begins with a talk. The pass shows the first part of its
  taunt with "Step closer" and "Not yet", and the rest is said in the arena where it is fought, line by line,
  with the replies of the player on the button (`ADAPTED_MEETING`, one line at a later try, `scenes/battle/meeting.ts`).
  It is three fights in one scene, on three bars, with a screen
  between them (`BattleScene.finaleStage`, `advanceFinaleStage`, `standFinaleForm`;
  the screens are `data/story.ts`'s `FINALE_STAGES`, WORLDS.md §6). A bar brought to zero on
  the first two stages is a stage falling, not the fight ending; only the third's is. The
  player's own HP refills to full at each transition -- the screen is the breath -- and a
  loss at any stage returns them to the pass as any rival loss does, the next attempt
  starting again from the first stage: nothing about a reached stage is persisted. The
  rival stake is paid once, for the whole chain, and `rivalDefeated[10]` is set only when
  the third stage falls. All three stand at `enemyStatsForWorld(10)`; their bars are
  `data/balance.ts`'s `finaleStageHp`.
  - **Stage 1, The Adapted**, opens wearing the player's own current type -- a model of
    them from the first turn, in the Adapted's own look -- so even the opening hit never
    lands the mismatch bonus (a doped-in impurity's channel excepted). Once per landed
    player attack it transmutes into a real compound of some type that genuinely hosts the
    quasiparticle just used (`BattleScene.transmuteAdapted`, `typesHosting`), never the one it
    is already wearing, so the fight
    closes off the mismatch bonus the rest of the game taught the player to hunt for. Its
    name, moveset (`WORLD_RIVALS[10].moves`) and bar (`rivalHpForWorld(10)`) never change
    underneath its changing form, and it never carries Hybrid Aura (§4), even reshaped as a
    hybrid-recipe compound: the aura belongs to a fused material, and the Adapted is a
    model of one (`BattleScene.create` reads the opponent's built-in passives off the rival
    entry it is named as, once, before any reshape).
  - **Stage 2, The Model of You**, is the finished record: it wears the player's bare form
    -- type, habit and colour, with nothing doped in -- for the whole stage and never reshapes
    (a record is definite), throws only the player's own *ordinary* moves (`unlockedMoves` ∩
    `ORDINARY_MOVE_IDS` ∩ what that bare form hosts, so no Feynman level, no passive -- a
    hybrid player's Hybrid Aura included, since what the Model wears is the player's type,
    not a fused material (§4) -- no Kondo cloud and no impurity's channel; an opponent's
    copy of a move is never leveled),
    and carries the player's own max HP (`wildHpForWorld(10)`) as it carries their type and
    moves -- the copy is exact, which makes this stage a mirror rather than a wall. Both
    sides host every class the other throws, so neither side lands the mismatch bonus --
    except a doped player, whose impurity's moves the Model cannot host and cannot throw
    back: what it learned is the crystal, not the impurity carried in.
  - **Stage 3, The Quantum Adapted**, is not a copy of the player but the environment
    that measured them (WORLDS.md §2). It answers as a fresh real compound every round --
    uniform over `allCrystals()` less the compound it is answering as now, so each round is a
    different one; the player's own is not excluded --
    rolled where the round ends and the menu goes live (`rollQuantumForm`, from
    `runNextSlot`), so the `!!2x` tags the player reads are the form they then fight; the
    cloud takes the compound's colour. It holds every ordinary move (`ORDINARY_MOVE_IDS`) and
    throws, uniformly, one whose class the player's bare type cannot host, so every hit it
    lands takes the mismatch bonus: the last stage is the one opponent that never rolls
    blind. It stands at three times the golem's size with the arena held pulled back for
    the whole stage, the player's own crystal small beneath it, and its network runs on
    over the sky and the floor of the arena, which stays in view (STYLE.md's boss section).
    Its bar is `rivalHpForWorld(10)`, and `QUANTUM_STAGE_HP_MULTIPLIER` (8) times that in
    Epoch 3 (below); its fall ends the chain with its own closing line
    (`FINALE_VICTORY_LINE`) in place of a compound's greeting and blurb.

**Later epochs.** From Epoch 2 (§2, §3) every rival fight changes in one way beyond the
numbers: the rival also holds Landau's two Analytic moves beside its own
(`BattleScene.opponentAction`), rolled uniformly with them. A rival has no question to answer,
so its Lance or Eruption lands at the right-answer strength (2x) with the epoch's chance,
half the time in Epoch 2 and always in Epoch 3, and at the wrong-answer strength (0.5x)
otherwise; the log line says which, except for a reflected
swing, whose own line gives only the damage sent back. It is tuned the way the player's is, to the quasiparticle
of one of the moves the rival would otherwise have thrown, rolled per cast, and named for it:
a golem's is its world's own excitation, from World 3 on decohered ("Decohered Helical Lance"), so the mismatch
rule reads exactly as it does for the golem's own move, and World 1's phonon-only rule (§4)
still holds. This covers golems 1-9, The Adapted and, in Epoch 2, The Quantum Adapted, whose
Analytic moves carry a class the player's type cannot host like everything else it throws. The Model of You
is the exception: it is the record of the player's ordinary moves and throws nothing else in any
epoch, on the player's own bar. Wild crystals never throw them. Neither id sits in any
material's `moves` list (`data/integrity.ts` forbids it); they are supplied at battle time.

In Epoch 3 The Quantum Adapted casts Skłodowska-Curie's Ultimates and nothing else: on every
one of its slots (`QUANTUM_ULTIMATE_CHANCE`), a Meteor or a Nova carried by a quasiparticle the
player cannot host, and an opponent's Ultimate never fizzles. Every one is lethal by
construction and meant to be: a mismatched power-100 move at that epoch's Energy takes several
times the player's 43-point bar at any Lifetime they can buy. The stage is built to be
answered by pairing one of Franklin's whole-loadout passives with one of Kondo's clouds, each
supplying what the other lacks:

- **Last Scattering under a Restoring Cloud.** The floor leaves one point after the hit, but
  only for a holder with more than one, so on its own it buys a single Ultimate. The cloud's
  heal (2 points at the base level, on the cast and in each of its rounds) lifts the holder off
  that point before the stage's next slot, so the floor holds again. Raised again on the round
  after it lapses, it covers every slot of the stage in either turn order, as long as the
  stage is held to one swing a round (§4's Momentum ratio).
- **Full Reflection under an Anomalous Cloud.** Three hits in ten go back on their own; the
  cloud pulls the roll toward certainty (53%, 65% and 77% at the base level and Feynman's
  first two tiers, every hit at Infinite), and a reflected Ultimate lands its whole number on
  the stage's own bar. Raised again on the round it would lapse, it covers every slot after
  its first cast, but every cloud clears when the stage stands, so a stage faster than the
  player throws its first Ultimate at them bare.

The stage cannot be ended on its first slot instead, before anything is thrown, because in
Epoch 3 its bar is eight times the rival-scale one (`QUANTUM_STAGE_HP_MULTIPLIER`, 2184
points). A rival fight carries no pre-battle quiz bonus, so the most a player who moves
first can open with is an Infinite Ultimate that crits at the top of its variance band, from a
hybrid form, with Satellite Reflection's echo: about 1800 at the end of the M.Sc. climb (`npm
run balance-sim`'s last line per build), short of the bar through stats near 50. Last
Scattering under a Restoring Cloud holds the stage indefinitely once the cloud is up, and so
does Full Reflection under an Infinite Anomalous Cloud, so the long bar costs either pairing
rounds rather than the win. A build far above that, which out-swings the stage several times
a round, can still empty it before its first slot: that range is the Ultraquantum edition's (below).

**What the top of the stat ladder is for.** Reaching `MAX_STAT` costs roughly a hundred
Epoch-1 playthroughs' worth of qumatessence in one stat (`statUpgradeCost` is linear per point,
so total cost grows quadratically while the Energy/Lifetime lever grows as a square root, §3)
-- deliberate, not an accident of the two formulas, and **not** to be "fixed" by flattening the
price ladder or lowering `MAX_STAT` toward the stats 3-7 an Epoch-1 run reaches. The epochs are
what climbs it: Epoch 2 is passed by a build with stats in the low teens up to World 9 and near
23 at World 10, and Epoch 3 by one near 40 (§3), each against opponents scaled to match rather
than `enemyStatsForWorld`'s Epoch-1 values, which evaporate against a farmed build. Three
constraints shaped them and bind anything built above them. The climb has to be worth making in
Story Mode on its own terms, since Superposition Mode grants `MAX_STAT` for free (§5): there
the epochs meet the player at parity and are carried by bars and moves instead (§3). An
opponent's Momentum sets a hard cliff in the build space, because Momentum is a ratio capped at
`MAX_MULTI_HIT`: Epoch 3's last world stands at 38
(53 at Ph.D.), where a player can still reach the Momentum that holds it to one swing a round,
and can buy a second swing of their own only at M.Sc. and below. And for a build that uses
the quiz-gated moves, the range from about 40 to `MAX_STAT` is left unclaimed on purpose (only
a build answering with stat points alone climbs into it, §3): it is the Ultraquantum edition's
(§11), for the fight the after-story points at (§5).

## 7. Technical architecture

- **Engine:** Phaser 3 via **Vite + TypeScript** (`game/`) — `npm install && npm
  run dev` gets hot-reload, ES modules split by concern (`data/`, `art/`,
  `scenes/`, `world/`), and type-checking on the material/move data model,
  which is exactly the kind of many-interacting-fields data that silently
  breaks without it. `game/` is the only build; there is no separate no-install
  single-file `demo/` prototype.
- **Canvas size:** `854x480`, a 16:9 "laptop window" aspect ratio -- also about the
  aspect ratio of a phone held sideways, so one layout serves the computer, the phone and
  the tablet. The single source of truth is `src/config/screen.ts`'s
  `CANVAS_W`/`CANVAS_H`,
  read directly by `main.ts`'s Phaser `GameConfig` and re-exported from
  `src/art/perspective.ts` for every scene/panel that already imports its
  canvas size from there. `main.ts`'s `scale` config (`Phaser.Scale.FIT` +
  `CENTER_BOTH`) letterboxes/centers that fixed-aspect canvas to fill
  whatever browser window it's actually running in, rather than rendering at
  a literal 854x480 pixel size. Those 854x480 are the units of the layout, not
  the resolution of the picture: on a real GPU the frame is drawn with as many
  pixels as the window shows it at (`src/art/displayScale.ts`, up to three
  times the canvas each way), so text and edges are as sharp as the display
  allows. A software renderer keeps the canvas's own size.
- **Overworld camera:** over-the-shoulder pseudo-3D (`src/art/perspective.ts`)
  — the player's crystal floats in place at the bottom of the screen while the
  world is redrawn every frame from a camera position carried a frame at a
  time toward the player's tile (one tile per 220 ms; a held key is one
  continuous glide across tile boundaries, not a stop on each), giving a
  continuous "walking down a path" feel similar to World of Final Fantasy's
  field view. The camera sits a fixed distance *behind* the player's own tile
  (`CAMERA_BACK_TILES`), which is what lets the fixed on-screen avatar stand on
  the tile the movement grid actually places it on rather than somewhere ahead
  of it. Movement/encounter logic runs on a plain 2D grid; only the tile
  rendering is projected (lane offset, depth) → screen point, with distance
  fog blending tiles toward a biome-specific haze color near the horizon. The
  picture gives the land heights (`scenes/overworld/terrain/relief.ts`) that no rule knows of. The
  ground always reaches the skyline and both frame edges, and on it stand landmarks at
  fixed places on the map (`art/landmarks.ts`) and mist, before a painted sky (`art/skyPainting.ts`), all in
  the same air, so a world goes on past the end of sight and the next one is walked toward
  (`dev_notes/WORLDS.md` §4 for the spec, `STYLE.md`'s "Overworld path" and
  "The horizon" for the visual rules).
- **Overworld map generation** (`src/world/mapgen.ts`, `src/world/generators/`): each of the 10
  worlds has its own generator (`generators/world1.ts` .. `world10.ts`, see §2's map-shape
  table and CODEMAP.md for the file layout), producing that world's own physics motif rather
  than one shape shared by all ten. All outlines wind like natural ones. `mapgen.ts`'s `generateWorldMap` dispatches to the right generator by
  world number (world 10 additionally by the player's current material type) and then runs the
  passes common to all ten: forcing the guardian's tile into a real chokepoint (closing its
  whole row except the clearing, so every route from the entry point to the goal is provably
  routed through it -- verified by flood fill with the clearing's row closed, not just placed near the
  geometric middle of one of several possible routes) and deriving encounter-row
  sampling/qumatessence placement from the part of the final walkable shape that is actually
  connected to the entry point, so a branch the chokepoint's row wall severed from the route is
  terrain the player walks past rather than ground holding a pickup they can see across the gap
  and never reach. Every generator's own walkable segments stay at least 2 tiles wide
  throughout, so a wild encounter spawned on the path can never fully block it: a map with a
  tile that every route has to cross, outside the passes and the guardian's own, does not pass.
  A shape that says something about its tiles (world 6's sea, world 3's domains) says it last,
  on the finished grid, and world 10 gets that step together with the shape it borrows. A
  generator whose output fails a check is retried with fresh randomness (up to 10 times) before
  falling back to a plain wide corridor, logged rather than thrown, which is held to the same
  rules and made straighter until it passes -- generation is randomized
  and runs on every world entry, so a bad roll shouldn't crash the scene. Five to eight
  qumatessence pickups are scattered across each map (preferring ground that is a detour,
  meaning that the way from start to goal by that tile is at least 8 steps longer than the shortest
  one at Meso), each drawn from a ten-tier value ladder
  (`src/data/tokens.ts`), 1 at the bottom up to 50 at the top in Epoch 1 and multiplied like a
  battle stake in the later ones, each tier with its own distinct
  color so a pickup's rough size reads before the player even reaches it. Which tiers a map can
  roll is a window of tiers centered on the current world -- World 1 only ever rolls the
  ladder's two lowest tiers, World 10 only its two highest, and worlds in between roll a
  three-tier window that slides up the ladder as the player advances (World 5 rolls tiers 4-6)
  -- weighted toward the window's lower tier so a high roll stays a treat rather than the norm.
  Both pickups and wild crystals then refill themselves as the world is walked (§2's
  "Respawning"), out of sight in both directions, without limit over time and capped only on
  how many a map carries at once. The walkable/impassable boundary is traced off the tile grid
  and redrawn as a smooth curve, so a path edge that turns reads as an organic shoreline rather
  than a stair-step. The road stands a step above what lies beside it: the side of that step,
  the rim light along the curve and each biome's own floor/off-path color break mark where the
  player may walk. Off-path tiles carry terrain you can plainly see is impassable (per-biome
  `wallTheme`, see `STYLE.md`): forest, palms, boulders, flood water, melt water, sea, a
  canyon, lakes or lava. A tile can additionally carry its own `regionColor` tint (world 3's
  domains): the tint colors that tile's ground and the biome's `wallTheme` material
  still draws its accent over it -- the tint supplies the color, the material the texture.
  World 1's two symmetry-broken branches are tinted the same way, on the walkable lanes
  themselves rather than on off-path ground. A tile can also carry a `biomeOverride` (world 9's
  patches, each independently borrowing one of worlds 1-8's whole biome look) that swaps which
  world's `art/biomes.ts` entry it renders with. The layout is regenerated (fresh `Math.random`
  calls) on first load and whenever the player switches worlds -- the Hub door, Bloch's
  teleport, a pass (§5), a debug warp, or (World 10 only) transmuting/fusing into a new form,
  either while already standing there or in the Lab with a World 10 map in progress, in which
  case the trip back out lays out the new shape if the form gives another one; World 10's shape
  is keyed off the player's own current type (`world10.ts`'s `mirrorsAlike` says which two types
  share one). A round trip through battle instead restores the exact layout and player
  position it started from (`OverworldScene.saveMapState`/`restoreMap`, via the Phaser
  registry). The pre-battle encounter dialogue itself never leaves the overworld scene.
  Per-world visuals (sky/ceiling, off-path vs. path color, decoration style) live in
  `src/art/biomes.ts`, keyed by world number, independent of the per-world shape generators.
- **Hosting:** static site (GitHub Pages / Netlify) — client-side only, no backend
  needed unless cross-device save sync or trading is added later. `npm run build`
  in `game/` produces the deployable static output.
- **Save system:** `localStorage` for v1, implemented (`game/src/data/save.ts`), as two
  entirely independent save slots -- `qm-rpg-save-story-v1` and
  `qm-rpg-save-superposition-v1` -- one per starting mode (§7's Story Mode/Superposition
  Mode picker), so progress made under one mode's looser rules can never be resumed under
  the other's. `loadSave(superposition)`/`hasSave(superposition)`/`clearSave(superposition)`
  all take which slot to act on; `persistFromRegistry(registry)` itself stays a single
  no-argument-beyond-registry call (its ~40 call sites across the codebase are unaware of
  the split) since it reads the registry's own current `superpositionMode` flag to decide
  which slot to write. `TitleScene` loads the selected mode's slot into the Phaser registry
  -- the runtime source of truth every scene reads/writes -- before the Hub or any world can
  run, and reloads the *other* slot wholesale (every field, not just the flag) whenever the
  player switches the mode picker, so no field from one mode's save is ever left sitting in
  the registry under the other mode's flag. `persistFromRegistry()` is then called after
  every registry mutation that should survive a reload (token pickup, move purchase, rival
  defeat, battle outcome), so the registry and localStorage stay in sync rather than only
  saving at fixed checkpoints and there is no manual save UI anywhere in the game. Starting
  from the title screen (Continue, New Game or SPACE) reads the slot once more, so a title
  screen left open while the game was played in another tab resumes what is stored at that
  moment and not what it read when it opened. Two tabs in play at the same time are not
  reconciled: each writes the whole slot. Only these two keys are read; a save in the single-slot
  format (`qm-rpg-save-v1`) is ignored.
- **Starting a new game.** Once a save exists for the currently selected mode, the title
  screen's main button reads "Continue" for that mode -- `TitleScene`'s "New Game (erase
  save)" link erases only the currently selected mode's own slot, never both, gated behind
  an inline yes/no confirm (`TitleScene.confirmNewGame`) since it's destructive and
  irreversible. The confirm is modal: while it is up, the main button, SPACE, the mode picker
  and the erase link all stand down, and the slot it erases is the one selected when it opened,
  so no click made around it can turn it onto the other mode's save. Confirming calls `data/save.ts`'s `clearSave(superposition)` for the selected
  mode, then reloads that same mode's now-empty slot back into the registry and rebuilds the
  screen in place (rather than a full `this.scene.restart()`, which would rerun the picker's
  own initial-mode tiebreak and could flip the screen to the *other* mode right after the
  player asked to erase this one). Switching modes without erasing anything reaches the same
  registry-reload path, keeping the displayed "Continue"/"New Game" label, the "erase save"
  line, and the picker's own highlight always in sync with whichever mode is currently
  selected. Which mode is preselected when the title screen loads: on a cold boot, whichever
  of Story and Superposition Mode has an existing save if only one of the two does, Story Mode as the
  tiebreak when both or neither do, since it's the primary progression and Superposition Mode is an explicit
  testing/exploration extra layered on top of it. While the edition is on, Ultraposition Mode (§11) is
  preselected when it alone has a save, also when the switch turns the edition on and no mode has been
  picked yet. Coming back to the title mid-session (the
  Lab's Title Screen station) instead keeps the mode already being played, read off the
  registry's live `superpositionMode` — a save in the other slot is not a reason to switch
  someone out of the mode they are in.
- **Data-driven content:** materials and moves live in `game/src/data/materials.ts`
  (including the per-world `WORLD_CRYSTALS` database), the sole source of truth —
  there is no separate `data/materials.json` draft to keep in sync — so balance/content
  can be tuned without touching engine/rendering code.
- **Onboarding is contextual, not one paged popup up front.** `game/src/data/tutorial.ts`'s
  `TUTORIAL_TIPS` (keyed by `TutorialTipId`) holds every tutorial topic in the game, and each
  entry's own `unlock` says what reveals it. Seven are `{ kind: 'tip' }`: short popups that
  each fire once per save, right as their own feature actually becomes relevant
  rather than all at once before the player has done anything: `lab` on first
  entering the Lab (`HubScene.maybeShowLabTip`); `controls` on first entering
  an Overworld world; `encounter` on the first wild-crystal bump; `battle` on
  first committing to a fight; `qumatessence` on first collecting a pickup;
  `guardian` on first meeting any guardian; `goal` on first reaching a world's
  goal row (all six of the latter via `OverworldScene.showTutorialTip`, gated
  by save/registry `tutorialTipsSeen`). Each trigger site passes whatever it
  was about to do next as the tip's close callback (open the encounter panel,
  launch the battle, ...), so the tip is a one-time detour in front of that
  action rather than a separate step callers have to branch on. With the
  Settings station's Tutorial Tips row off (§3) a trigger still marks its tip
  seen and runs that callback, skipping only the popup, so the Tutorial
  station's own list fills in exactly as it otherwise would. Nine are
  `{ kind: 'guardian' }` -- a guardian's own repeatable ability (Bloch's teleportation,
  Dresselhaus's transmutation, Landau's quiz-gated Analytic moves, Majorana's hybrid fusion,
  Anderson's host doping, Feynman's move leveling, Kondo's status effects, Franklin's passives,
  Skłodowska-Curie's quiz-gated Ultimate moves) has no single "first time this becomes relevant" moment worth
  interrupting play for, so it carries no popup and is revealed by meeting that guardian
  (registry `metGuardians`), read in their panel instead. The last two are
  `{ kind: 'always' }` -- the Lab's Settings station and the Story Mode/Superposition Mode
  choice already made at the Title screen are both true of a save from the moment it exists.
  Every topic is readable any time from the Lab's Tutorial station
  (`scenes/panels/hubStations.ts`'s `showTutorialTopics`) as a list+detail panel
  (`scenes/panels/listDetail.ts`, DESIGN.md's own "List+detail panels" convention in
  `dev_notes/STYLE.md`) -- a left-hand list of topic titles (paginated once the set
  outgrows one page), a right-hand pane showing whichever topic is selected, with a picture of the thing it
  explains as it looks in the game over its text (`art/tutorialPictures.ts`), updated in place as
  the player browses rather than opening a separate full panel per topic. That list is
  `visibleTutorialPages(registry)`: in Story Mode, whichever topics the save has unlocked by
  the rule above, so the list fills in as the playthrough does; in Superposition Mode, all of
  them, the same way that mode treats every guardian and passive as unlocked from the start.
  An undiscovered topic is absent from the list rather than shown locked, and reading a topic
  here never marks it discovered (nothing on that path writes `tutorialTipsSeen`).
  `TUTORIAL_TIPS`' own declaration order is the canonical order the game reveals topics in --
  `lab`, `modes`, `settings`, then the six remaining contextual tips in World 1's own order,
  then the nine guardian topics by world (Bloch's World 2 through Skłodowska-Curie's World 10) -- and
  is what the station lists them in, so a new topic gets declared at the point of the
  playthrough that reveals it. `npm run content-lint` checks that ordering, that every
  guardian a topic names exists, and that every `{ kind: 'tip' }` topic has a trigger site.
- **Story Mode vs. Superposition Mode.** The Title screen has the player pick
  one of two starting modes (`TitleScene.addModeSelector`) before Continue/New
  Game -- both back the same save/registry `superpositionMode` boolean (Story
  Mode is just its `false` state, not a separate field). **Story Mode** is the
  normal playthrough: start at World 1, defeat each world's rival to open the
  next one, meet each guardian in turn. **Superposition Mode** is a testing/
  exploration mode, not the intended first playthrough: every guardian is
  already met and fully unlocked from the moment the save exists, including
  from the Lab itself before the player has ever crossed a pass.

  **It begins where a finished Story Mode stands.** In the words of the owner it "should be like completing
  everything in story mode in the normal worlds, so sort of like starting at the point where all normal
  world was completed". A new save is in Epoch 3, with all ten rivals fallen and every world
  walked in each of the three epochs, and with the lore and the release of every world told
  (`data/epochs.ts`'s `finishedStory`). So every pass is open from World 1 to the map at the end of
  World 10, the map shows the after-story of Epoch 3, and in the Ultraquantum edition the mountain stands
  behind it with the portal open. The map stands any rival up again for a fight. This state is given once, when the
  save is born, unlike the grant below, so a rival that was stood up again stays up and an epoch
  chosen at Bloch stays chosen. A save from before this rule gets it once, when it is read, and keeps what
  the player chose: the epoch, if they had changed it, a rival stood up again in a cleared
  epoch, and the texts still ahead of them with the story screens on. The ultraquantum road
  begins at its own start and is untouched by it. Three things are as on a first walk, since they teach
  or introduce. The tutorial tips play, each guardian opens the talk on the first step onto their
  row, and the door of the Lab leads to World 1, from where one can walk through all the worlds. The
  welcome in the Lab has a text of its own, and the tip on the golem in the pass waits for a pass
  with a golem in it. The opponents are the ones of Epoch 3, and Bloch leads to the two
  gentler epochs for free.

  The blanket "everything unlocked" grant (`OverworldScene.applySuperpositionUnlocks`,
  registry-only, no scene/world dependency of its own) is shared by two call sites:
  `HubScene.create()` (so Kondo/Franklin/Noether/Landau/Feynman/Skłodowska-Curie/
  Bloch's own Lab panels -- every guardian standing in the Lab regardless of
  `metGuardians` in this mode -- are already unlocked on a completely fresh save) and
  `OverworldScene.applySuperpositionLeveling()` (re-applied on every world entry --
  Continue, Bloch teleport, and the Hub door's World-1 jump alike -- alongside that
  method's own world-specific `playerHp` re-leveling, which stays local to
  `OverworldScene` since only that scene knows which world to heal against). The grant
  pins every player stat straight to `MAX_STAT` (world-independent, so it lives in the
  shared grant rather than the per-world method) and unlocks every passive plus every move a
  player can hold (`data/materials.ts`'s `PLAYER_MOVE_IDS`, the whole roster minus the
  opponent-only `GOLEM_MOVE_IDS` decohered ones, so "everything unlocked" cannot hand the
  player a golem's own corrupted excitation),
  merges every built world into `visitedWorlds` (so Bloch's teleport hub,
  §5, offers every world immediately, in all three epochs (`data/epochs.ts`'s
  `getEpochUnlocked`), with no separate "Warp" UI, on top of the world
  doors §5 every world already has), and pre-fills the Hub's Qumatex (§4) with every
  real compound in the game so it reads as fully discovered. Dresselhaus/Majorana/
  Anderson's panels (§5) offer every crystal in the game as a candidate rather than only
  ones actually defeated (Dresselhaus's list still excludes hybrid-recipe results, same
  as normal play), and Bloch's/Dresselhaus's/Anderson's/Majorana's per-option unlock
  costs (§5) are bypassed outright rather than paid -- each panel checks
  `isSuperpositionMode()` directly instead of the persisted unlocked-option list, so
  toggling the mode back off doesn't leave any option permanently free on the save.
  For the guardians whose kit is "several unlocked, only one or two truly active" --
  Kondo, Franklin, and the one form Dresselhaus and Majorana share --
  the same grant also seeds the active slot(s) to random picks among the unlocked
  options, but only if still unset -- a deliberate pick made at that guardian's own
  panel always survives every later re-application of the grant: `kondoActiveMove` to a
  random one of Kondo's five self-buff moves, `activePassivesByOwner.franklin` to random
  picks among Franklin's five passives drawn until no further one fits the three slots
  (the grant also buys all three, `passiveSlotsByOwner`), and `playerForm` to a random pick from a pool coin-flipped between
  Dresselhaus's plain-crystal pool and Majorana's hybrid-result pool -- so a fresh
  Superposition save starts as a random ordinary crystal or an already-fused hybrid
  rather than always the same default starting form. A loadout the player has emptied is a pick
  like any other: only a save with no entry for Franklin is seeded, so setting every passive
  aside lasts. Anderson's impurity is not part of the grant: `andersonDopant` is rolled once, as
  the save is born (§5), and a removed one stays removed over every reload. Feynman has no such single-active
  slot (every move he levels stands independently), so his own version of the grant is
  unconditional rather than seed-once: every move id's `moveLevels` ceiling is set
  straight to 3 (max) on every application, leaving `carriedMoveLevels` -- the player's
  own pick of which unlocked tier to actually swing at -- untouched. With the player's own stats permanently maxed, opponents in this
  mode also stop scaling with the world -- `BattleScene`'s own `isSuperpositionMode`
  branch draws from `superpositionEnemyStats` (§3) instead of `enemyStatsForWorld`, one
  flat baseline shared by every world, still scaled by whichever difficulty tier is
  active.
  Toggled once at the title screen rather than mid-run, so it's a deliberate
  choice made before starting, not something stumbled into during play (the difficulty
  tier itself, unlike this toggle, can still be changed mid-playthrough from the Lab's
  Settings station -- §3). The Ultraquantum edition has a third mode, Ultraposition (§11).

### Soundtrack

All audio is procedural Web Audio with no external assets
(`game/src/audio/music.ts`) — one looping overworld score and one battle score
per world, in two styles the player picks from the Lab's Settings station.
"Classic" is chiptune-leaning, with arpeggios and a driving battle kit.
"Modern" is the soundtrack of a modern RPG: twenty pieces of its own, written
for strings, brass, choir, organ, piano, solo violin and flute, guitars, great
drums and a full kit, all of them synthesized in the game
(`game/src/audio/instruments.ts`, `modernScores.ts`).

**The two styles share the arc and the keys.** The keys, modes and tempi of
the table below hold for both. Its last column describes the Classic piece, and
the Modern one keeps that gesture with instruments of its own. It has a light
band under Worlds 1 to 6, nothing but the held F# under World 7, and an empty
eighth bar in World 8. What Modern adds:

- **Two tunes that come back.** The theme of World 1, whose first bar is the
  first bar of the Classic one, returns broken in World 8 and is what the Mirror
  learns in World 10. The refrain of the first battle returns in the last one,
  with the choir and the organ over it.
- **Pieces with a form.** An introduction played once, a verse, a second part, a
  refrain with everybody on it, and a turn back. The introduction is left out
  when the piece loops.
- **A battle arc of its own.** The Modern battles build toward the end: an
  adventure (1), a groove (2), a chase (3), a storm (4), something large under the
  ice (5), a gallop (6), the last fight with the sun on it (7), the first battle's
  verse as a funeral march (8), a bar of seven with the semitone D and E flat (9),
  and the climax (10), organ and choir between F# minor and C, a tritone apart.
- **World 10 as a mixture and a canon.** The player's tune is played clean, and
  a distorted copy follows it a bar behind, then half a bar, then together with it.
  Underneath, figures of Worlds 2, 3 and 4 sound at once in F#, through the same
  distortion, since distortion marks what the Mirror has devoured. The closer the
  copy comes, the less of them is left.

**The ten overworld scores are one arc rather than ten moods**, and its shape
is `dev_notes/WORLDS.md`'s light rule: the sequence darkens as coherence is
lost, so the music darkens with it.

Worlds 1–6 all sit on a **C tonic** while the mode drains out of it, which is
what makes the first half read as one light going out rather than six
unrelated keys. Worlds 7–10 move a **tritone to F#** and stay there, because
the sun that sets over World 7 is the last one and a tritone is the one interval with no
pull back home. F# is planted twice before it takes over — as World 2's raised
fourth and World 6's held drone — so the move sounds inevitable in
retrospect rather than arbitrary; C then returns as World 10's own raised
fourth, the dead sun seen in the mirror.

| # | Key / mode | bpm | What carries it |
|---|---|---|---|
| 1 | C Ionian | 96 | Pad alternates between the fifth above and the fifth below — two equally correct voicings of one chord, the two degenerate ground states |
| 2 | C Lydian | 100 | Two fixed motifs alternating bar by bar (the two-atom basis); the raised fourth is the game's first F# |
| 3 | C Mixolydian | 104 | Eight unbroken eighth-notes over a bass holding one note per bar — wind racing across ground that cannot move |
| 4 | C Aeolian | 132 | First minor world; a crash every fourth bar as the storm overhead — the first percussion in any overworld |
| 5 | C Phrygian | 84 | Flat second as the world's whole colour; held bare fifths, whole bars of silence, nothing arriving on the tonic |
| 6 | C Ionian | 116 | The false calm: World 1's own key and progression return, with a stuttering F#5 drone that grinds against the F chord |
| 7 | F# whole-tone | 76 | **The hard turn.** Bass and pad deleted, reverb send on for the first time, no chord progression at all — a two-voice canon in a collection with no tonic, over one held F# that lets the depth be heard |
| 8 | F# Phrygian | 58 | The loss beat: World 1's melody at the tritone, bent into the mode, each phrase losing another note until the last bar is silence |
| 9 | F# Phrygian dominant | 140 | Major third over a flat second; F# and G chords grinding a semitone apart, driven square lead over a bare kick |
| 10 | F# Lydian | 158 | The lead answered a bar later by an exact copy of itself — the world modelling the player — over a held F#–C tritone |

Three deliberate exceptions to a smooth ramp, all of them the story's:
**World 6 brightens** (the mood relaxes, the danger does not), **World 7
breaks rather than darkens** (the last sun stands there, and what ends with it is
marked by a break in the arrangement, not another step down), and **World 8 is
the only world that quotes another** — a quote earns its place there because
World 8 is where the arc's loss beat lands (`WORLDS.md` §5), and a melody
coming back wrong is the cheapest way to make a loss audible.

**The Classic battle scores stay outside the arc**: bright, fast and driving in every
world, because a fight is the player's own coherence pushing back against a
world losing its own. What they carry instead is articulation — a crash on
the downbeat of each eight-bar section boundary, a snare fill dragging the
music into the reprise, hats lifting at phrase ends, and the loop's last two
beats walking up into the tonic waiting at the loop point.

The rhythm section plays through every seam. Contrast comes from new material
over an engine that keeps running, never from taking voices away: a battle
theme repeats dozens of times in a session, so a gesture that calls attention
to itself wears badly, and synthesized voices have no performance nuance to
sell a dropout — subtraction reads as the music faltering rather than as a
band leaning in. The sparse worlds (5 and 8) are the deliberate
exception: their held-note vamp and stab-then-silence lead are that decline
made audible, and their silence is the world's own character rather than an
articulation applied on top of it.

How one score gives way to the next depends on the soundtrack. Classic scores replace each other
in 0.15 s. A Modern score recedes under the next one: a battle opens on its first stroke over the
last second of the world's music, and a world comes back in about a second and a half from under
the battle's. After a battle the world's Modern score goes on from the section it was nearest to,
since a walk meets a battle every half minute and would otherwise only ever hear the opening.

`npm run music-arc-check` measures the arc from the audio rather than the
configuration; see `dev_notes/DEVELOPMENT.md`.

## 8. Art & content pipeline

- Style target: painted natural landscapes under one light for each world, faceless guardians made
  of light, and crystals as the brightest bodies, with the player at the bottom left and the opponent
  at the top right in a battle. `STYLE.md` has the rules.
- Tools: none — the game ships and loads no image assets at all. Every crystal, tile,
  effect and guardian portrait is drawn procedurally with Phaser `Graphics` from the
  builders in `game/src/art/` (crystals, biomes, trees, attack effects, one avatar
  builder file per guardian; the skies and far lands of `skyPainting.ts` are canvas paintings
  made the same way) plus `game/src/scenes/overworld/terrain/materials/` for
  off-path terrain accents, and each world's map is generated at runtime by
  `game/src/world/mapgen.ts` rather than authored in a map editor.
- Materialdex entries and post-battle explanations can be adapted from
  `lecture_notes/src/sessions/sessionNN.tex` — the course's short session notes,
  symlinked into this repo's root, see CLAUDE.md — rather than written fresh.
- Wild-encounter quiz pools are bound by that mapping: a world-N pool (N = 1..9) may
  only ask about the topics session N teaches, and a topic belongs to exactly one
  world. So mean-field theory and its three worked examples are World 1's, a
  criterion for magnetism (Stoner) and superexchange are World 6's, and
  Fermi-surface nesting and the plasmon are World 9's, whichever compound is being
  fought. `npm run quiz-topic-check` from `game/` scores every question against all
  ten sessions and flags the ones whose own session does not rank first; the rule
  itself is CLAUDE.md's "Quiz questions in short." The ordering questions of the meter in the
  Ultraquantum edition come from the whole course in every world (§11).
- Every question is a two-option choice, the ordering questions of the edition apart
  (three options to put in order, §11, each naming the quantity that orders it), so it
  also has to be unambiguous: no unstated axis, sign, regime or symbol convention under
  which the wrong option becomes right, and no prompt leaning on a neighboring entry
  ("that same classification"), since questions are drawn one at a time at random. Where
  a convention is load-bearing, the prompt writes it out — e.g. the tight-binding
  questions state `H = −t Σ_n (c_n†c_{n+1} + h.c.)` rather than saying "with hopping t"
  and leaving the sign of the dispersion to the reader. The checklist is CLAUDE.md's
  "Quiz questions in short."

## 9. Current build status

Built and playable end to end: all 10 worlds have an overworld map, biome, wild-encounter
pool, rival, and guardian slot; the Hub, title screen, localStorage save, Qumatex, the
contextual tutorial tips, the Story Mode/Superposition Mode picker, and the three post-game
epochs with their after-story are all in place (§2, §4, §5, §7). `game/` is the only build; there is no separate no-install
single-file `demo/` prototype. All audio is procedural Web Audio with no external assets
(`game/src/audio/music.ts`), with both an overworld track and a battle track per world in
two selectable soundtracks, "Classic" and "Modern", toggled live from the Lab's Settings
station; the ten overworld scores of each form one darkening arc across the sequence (§7's "Soundtrack").

Hidden behind a switch: the Ultraquantum edition, the after-game (§11).

Not yet built:
- A mobile wrapper (Capacitor) and playtesting with students.

## 10. Scope of this version

- **The game is a supplementary tool** beside the course and is not part of its assessment. The
  Qumatex and the quizzes are held to the course's own physics all the same.
- **All ten worlds are in.** There is no shorter edition with a few flagship worlds.
- **The Ultraquantum edition is built inside this game**, hidden until it is published (§11).
- **No multiplayer and no trading.** The save lives in the browser and the site is static.
- **B.Sc. keeps its multiplier of 0.6**, with the odds against each rival that the comment in
  `data/balance.ts` states.
- **No debuffs on the opponent.** Kondo's five clouds (§4) are self-buffs, and no guardian teaches
  a move that inflicts anything on the defender. Such a move would be an attack, with its own
  `MOVE_COMPATIBILITY` entry and not the "left off every list" shape of a cloud.
- **No table of subtype combinations.** Which main and subtype pairs are sensible is decided per
  compound when it is added.
- **Arrows choose, Space takes.** Decided by the owner on 2027-01-01 for the questions, the attacks, the
  guardians and the whole Lab with its settings. A light moves over the rows with the arrows, and Space or Enter takes
  the lit one. Enter goes to the Lab only when no panel is open, and in the Lab it goes out by the door while nothing is
  lit. On the title screen Space begins, and the modes are chosen with the pointer. Playing on the keyboard alone is a standing goal (`CODEMAP.md`, "The light of the keys").

## 11. The Ultraquantum edition

The edition is an after-game, hidden behind a switch until the owner has played it. The whole of it is
built, from the road to the ending. Its story and the look of its worlds are `WORLDS.md` section 8, its battle
screen is `STYLE.md`'s "The Ultraquantum edition", and its plan, with the proposals, the open
points and the order of the work, is `ULTRAQUANTUM_BUILD_TASK.md`. The first drafts of its texts
are in `ULTRAQUANTUM_STORY_DRAFT.md`.

### When it opens, and its three quantum epochs

The edition opens after Epoch 3 is completed (§2). It has three quantum epochs of its own, and
each one is a pass through ultraquantum versions of the ten worlds, from World 1 to World 10. The
roads are as long as those of the original worlds.

**The road of a world** is ultraquantum crystals, the mirage in the middle, more crystals, and
an ultraquantum golem at the end. The road stays closed until the mirage is beaten, and then
the real guardian offers the upgrades. In World 10 the boss at the end is the ultraquantum version
of the original one, with its three stages (§6).

**The meter is a gift.** At the entrance of World 1 all the guardians together give it to the
player. The player has no ultraquantum attack until Noether's mirage is beaten and the first one is
bought. The crystals before her are not made weaker, so the first fights are hard on purpose, long
or won with Ultimates.

**Behind the pass of World 10 lies the same open place as on the original road** (§2), with the map of all
worlds in the middle of it. One walks into it once the golem of World 10 has fallen in that quantum epoch, and
what stands behind it tells how far the player has come. This is a wish of the owner. The quantum epoch that is
walked decides it, in every mode.

**What stands in the sea behind the map** rises with the epochs, on both roads, and in the third one walks across to it.
Asked by the owner on 2027-01-01. Nothing rises before the eyes of the player, since each epoch has its own still
height. It stands there also while the golem holds the pass. From the entrance of the world one sees only the mist over the sea, and it
comes out of it slowly on the walk, asked by the owner on 2027-01-02.

| Epoch | Original road, in the edition | Ultraquantum road |
|---|---|---|
| 1 | A few rocks out in the sea, which are the tops of the mountain | A light under the water |
| 2 | The mountain with its portal, half out of the water, and single stones of the path | The Ultralab, half out of the water, and single plates of the path |
| 3 | The whole mountain, and a path of rock that leads into the portal | The whole Ultralab, and a straight path that leads into its door |

The mountain has the outline of the Ultralab, a broad middle with a wide hollow between two tops, and it is all rock
as nature makes it. Without the edition there is only the open sea.

**The portal is the way onto the second road.** It is open in Epoch 3 once The Adapted has fallen, also while other
rivals of that epoch stand, as the way to the Ultralab is. The player steps onto the path, walks the rest of it
without a key, and comes out on the shore of ultraquantum World 1, the same place where one woke up, in the other
light. So the end of one road is the beginning of the other. The gift of the guardians is told there. The mountain has
no inside.

**The map leads on.** It opens on the page of the quantum epoch, whose large button is the way forward: "Begin
quantum epoch N", or "Go to quantum epoch N" where that one is open already, and in the third quantum epoch "Go to
the Ultralab". On the original road the page of Epoch 3 has "Go to the Ultraworlds" in the same place, which leads
where the portal does. The fall of the golem of World 10 is enough
for it. Ruled by the owner on 2027-01-01: the way forward is the first thing one sees, and after the last
ultraquantum golem the map leads to the Ultralab. **A golem of the ultraquantum road can be stood up again** on the second page with "Reset this rival", as on the map of the
original World 10, for the golems of that quantum epoch only. The two roads and the other epochs are not
touched, and a player who was in the Ultralab keeps the way to it. Ruled by the owner on 2026-12-29. With the
golem of World 10 standing again the pass and the place are shut.

**The last Lab opens at the end of the third quantum epoch, and only then**, with the ten ultraquantum mirages
in it. The player walks into it at the end of the road, without a panel, or takes the large button of the map before that road. Its way back leads onto that road,
or to the pass while the golem stands there again.
Bloch has a button for it once it is open, "Ultralab", the last one after "Worlds", "Ultraworlds" and "Ultraportals", and this is its name in every text for the player. Both are rulings of the owner. The guardians are fought one by one, in any order, and each one that falls tells a part of the origin story. When
all ten are beaten the Ultraquantum Core opens, behind the great ring at the end of the middle corridor.

**There are two roads, and Bloch leads from one to the other.** Once Epoch 3 is over, his panel has a button
for each road over the map, "Worlds" and "Ultraworlds" (names and place are rulings of the owner), with the same table of worlds, epochs and prices in both. A look at
the other table changes nothing, and the travel does. What has fallen and what was visited on one road waits
while the other is walked. The quantum epochs that have begun are chosen in Bloch like the original ones, and
each keeps its own progress too. **The first way onto the second road is the portal behind the map**, and Bloch leads there as well. The door of the Lab
always leads back to where the player stood, on either road. After Epoch 3, and until the second road was entered, a line under the
title of the Lab says that a mountain has risen from the sea. On the UQ road his map shows the country in the light of the ultraquantum
worlds. The switch, the epochs and the other map are rulings of the owner. While the edition is hidden, both
buttons stand in every run, also before the end of Epoch 3, so that the road can be tried from any save.

**The mirage holds the row it stands on.** A step onto it opens a small panel with one line of the
guardian and the buttons "Fight!" and "Not yet", and no step leads past it until it is beaten. After "Not yet"
the player walks freely, takes the challenge from anywhere on the row, and is asked again the next time they
come to the row. The chapter of what the real guardian learned is told after the won fight. A player who
leaves before reading it is told it the next time they come to the row. Once it has been read, the row opens
no panel by itself. A player who came back over the pass stands behind the guardian and walks
both ways there, so the way back north stays free. Who goes down to its row is held there like anybody else.

**The one who holds the middle of a world is the mirage of its guardian**, and it goes by that name, Noether's
mirage and so on for the ten (the owner, 2026-12-30). It is the guardian as the quantum intelligence remembers
them, an image and not the person. The name is also physics, since a quantum mirage is the image of a Kondo
state in the other focus of a quantum corral. The code calls the figure `aiGuardian`.

**A mirage looks like a network**, nodes and links in the shape of the guardian. Once it is beaten,
the real guardian has its own ultraquantum form everywhere in the game, the usual figure in a quiet
rising halo like the one of a crystal. Both are rulings of the owner.

**The worlds have a light of their own.** World 1 is a deep blue and violet night full of light, World 10 is
nearly white like snow, and the day runs backwards between them. The land, the maps and what stands on
them are those of the original worlds. After the ending the same road lies in the morning, where every world has its own colours
again, brighter. A fight stands in the light of the place where it started.

### The state and the meter

**The meter works like a magic bar, and an ordering question fills it.** The player presses it in
their turn and gets one question, with three options to put in order.

- A right answer fills one third of the full meter, and the player keeps the swing.
- A mistake loses the swing.
- After the answer, right or wrong, the panel shows the right order with a short explanation of why it is
  so, and it stays until the player closes it.
- There is at most one question per turn, and it can be answered in the state too.
- The ordering questions of the meter come from the whole course in every world. This is the exception to
  the session rule of §8. The two-option questions keep that rule, and so do the ordering questions of a mirage.

**The state can be activated with whatever the meter holds**, also when it is not full. It ends when
the meter is empty, or when the player presses the plate again in their turn. Both presses are free and
keep the turn. A round in which a swing passed in the state is paid in full, also when the player has left
the state before its end. The round that ends a fight costs nothing, and only the attacks thrown in it take
their own price (decided by the owner). What is left stays for the next fight and is saved with the game.

**A move has one form at a time**, normal or ultraquantum (the owner, 2026-12-31). One switch, `Normal` and
`Ultraquantum`, changes it at once and for free. It stands under the picture of the move in two places, the Moves
of the Lab and the guardian who sold the upgrade (the owner, 2027-01-01, "In both places, same switch"). The Lab
has it for every move that the crystal can throw, so a form that no guardian sells, such as the one that comes with an impurity or
Fibonacci Weave, is changed there. In
the state a move whose form is the ultraquantum one stands in the menu in this form alone, and one in its normal
form is thrown at its normal strength and takes nothing. Outside the state there is one branch only, so every move
is a normal one. A form that was just bought is the chosen one. A player who wants both in a fight keeps one of
two attacks normal, such as one of the Ultimates, which can carry the same quasiparticle.

**What the state consumes**, in points of the meter:

| | Any crystal | An ultraquantum crystal |
|---|---|---|
| A round in the state | 10% of the full meter | 10% of the full meter |
| Ordinary ultraquantum attack | 20 | 10 |
| Ultraquantum cloud | 20 | 10 |
| Ultraquantum Analytic attack | 120 | 60 |
| Ultraquantum Ultimate | 400 | 200 |
| Ultraquantum passive | 0 | 0 |

The price is taken with the throw, whatever the answers were.

The half price holds for the player's own attacks, the ones of the quasiparticles that the form
hosts. The attacks of an impurity from Anderson cost the full price.

**Coherence is the fourth attribute**, beside Energy, Momentum and Lifetime (§3). It sets the size
of the meter, from 100 at the start to 1000 at the maximum. A right answer always fills one third, so
it is worth more with more Coherence.

An ultraquantum Analytic attack asks one question and an Ultimate three, the same two-option
questions as their normal forms (§5). The ordering questions belong to the meter, to the mirages,
to Feynman's ultraquantum levels and to the last stage of the last fight.

### Life and damage in the state

One rule holds for both sides. In the state the life is larger, the bar and what is left of it, and
an ultraquantum attack does more damage. No hit is reduced, so a normal attack keeps its strength on
everyone, with the usual x2 of the type advantage (§4's "Quasiparticle mismatch").

| | First quantum epoch | Second | Third |
|---|---|---|---|
| Life in the state, for the player and the enemies | x4 | x8 | x12 |
| Ultraquantum attack without the advantage | x3 | x6 | x9 |
| Ultraquantum attack with it, before the usual x2 | x6 | x12 | x18 |
| The same with the usual x2, in total | x12 | x24 | x36 |
| Ultraquantum attacks of a wild crystal | 1 in 3 | 2 in 3 | always |

The type advantage is then worth 4 times for an ultraquantum attack, and 2 times for a normal one.
Every place that shows the strength of an attack shows it as Power, with the level and the factor without the
advantage in it, so two attacks of the same Power do the same damage to an enemy that hosts both, whatever their form. The
menu of the fight writes the advantage beside it, `!!4x` or `!!2x`.
It is the rule of §3: the crystal that is hit cannot host the quasiparticle of the attack, so a
phonon never has it. The damage grows with the life, so in the state a fight takes the same number of
hits in every epoch. Outside the state the player falls behind more each time.

**What passes through what.** An ultraquantum attack passes through normal clouds and passives, only
for that hit. Their ultraquantum forms keep the same effect and hold against it too. An ultraquantum
cloud is cast in the state. The ultraquantum passives always work, also outside the state, so they
can save the player in the first round.

### Difficulty

The fights are challenging and never impossible, at each difficulty tier (§3). The numbers of this
section are the ones to start from. They are tuned per tier with a simulation of reference players, and
stand together in `src/ultraquantum/rules.ts`. The aim is that a prepared player wins a fight of the road on
the first or second try.

Energy, Momentum and Lifetime of an enemy are equal, and they rise in a straight line from World 1 to
World 10:

| | World 1 | World 10 |
|---|---|---|
| First quantum epoch | 36 | 44 |
| Second | 40 | 52 |
| Third | 53 | 70 |

A player ends Epoch 3 with about 42 in each at M.Sc. The tier multiplies these numbers, with 0.46 at B.Sc.,
1 at M.Sc. and 1.2 at Ph.D. The step up to Ph.D. is half of the one of the original game, since this high
up who moves first decides a fight. `npm run balance-sim` plays the wild fights of three reference players
(`scripts/quantum-sim.mjs`). With these numbers the M.Sc. one wins 68% to 94% of them when it arrives in a
world, and the Ph.D. one 71% to 98%. The same script plays the mirages, the golems
and the last Lab. One try at a mirage is won at M.Sc. in 72% to 99% of the cases on the road and in
92% to 99% in the Lab, and at Ph.D. in 83% to 100% and 87% to 99%. It takes 4 to 10 rounds on the road and 10 to 15
in the Lab.
A golem falls in 2 to 5 attacks from the second quantum epoch on when the player buys the ultraquantum Ultimate
before Coherence, which the reference players do later. The third stage of the last fight asks for ten right
answers in a row, so a player who is right nine times in ten answers about 19 questions there, and now and then
more than 50.

### The trial fight

The checks start the edition from places of their own, and no screen of the game leads there
(`ultraquantum/trial.ts`, `start.ts`). The first is one fight in World 4, niobium against graphene.
Both sides have the same stats at M.Sc., both have one attack with the type advantage and one without,
and the player has two upgraded attacks. The first trial starts with a full meter, and the next ones with
what is left in it. The trial has a save of its own and ends at the title screen. The checks can also begin a
run after Epoch 3, with every attack at the third level of Feynman and the three small passives of Franklin
active, as the simulation counts.

The trial Lab is the Lab with the ultraquantum offers of the guardians, 500 000
qumatessence, 20 essence of each quasiparticle and every crystal beaten. What is bought there stays in the
save of the trial. The trial fight is then fought with it, against a crystal of any world.

Every attack has an ultraquantum animation of its own, the ordinary ones, Lance, Eruption, Maelstrom, Meteor,
Nova, Cataclysm and Fibonacci Weave. A golem's attack uses the one of its quasiparticle. Each level of
Feynman adds a strike, and the damage lands once, with the last. The attack show is the
arena of the trial with a list of them, three to a page, with one plate for the level (Once, Double, Triple, Infinite) and
one for the quasiparticle that is carried. The normal Maelstrom and Cataclysm are there too. A press plays
one, for either side, and nobody loses life or a turn.

### The enemies

Every enemy is always in the state, except the mirage in the middle of a world, whose life is
the normal one. Wild crystals mix normal and ultraquantum attacks with the odds of the table above.
The golems and the boss of World 10 always throw ultraquantum attacks. Nothing that a golem throws there is
decohered (the owner): it is the whole quasiparticle, "UQ Helical Lock" where the golem of the original road
throws "Decohered Helical Lock", with the same class and power (`withWholeMoves`).

Enemies use the full rule from the first round. A wild crystal needs about five normal hits to beat
the player, so an ultraquantum hit with the advantage beats a player outside the state from full
life. In the state the same hit takes more than half. A fight can then be lost before the first turn
of the player, if the enemy is faster.

### The fights with the mirages

The life of a mirage is divided into slots. When a slot is beaten, the mirage asks an
ordering question, three options to put in order (decided by the owner), on the panel of the meter. After the
answer the panel shows the right order and why it is so. A right answer costs the mirage its next swing, and the
same holds in the third stage of the last fight (the owner).

- **In the middle of a world** it has 3 slots. A wrong answer gives it that slot back, and at B.Sc. a third
  of it.
- **In the last Lab** an ultraquantum mirage has 5 slots. A wrong answer gives it
  2 of them back, that slot and the one before it (the owner). It is the same at every difficulty.

A guardian always asks from the session of its own world, which has six ordering questions that the meter leaves out in its fight, and its attacks are the ones of a material
of that session. It also uses the ability that the real guardian teaches afterwards.

A hit never reaches past the end of a slot, and an answer costs the player no turn. The guardian stands as a real crystal, another one in each quantum epoch, and the type
advantage follows from it. The line "Next" under its bar tells the attack that comes, with `!!` when the
player has no natural defense, so each fight can be answered. On the road the plain attacks of a mirage
are normal in the first quantum epoch, every second one is ultraquantum in the second, and all are in the
third. In the last Lab all of them are ultraquantum.

| Guardian | On the road |
|---|---|
| Noether | Every second attack is an ultraquantum one already in the first quantum epoch |
| Bloch | Each attack comes from another world |
| Dresselhaus | It becomes another crystal with each slot |
| Landau | An ultraquantum Analytic attack in every third round |
| Majorana | A hybrid with the attacks of both halves and the Hybrid Aura |
| Anderson | One attack of an impurity that its crystal could not host |
| Feynman | Its attacks gain a level with each slot |
| Kondo | A cloud at the start of each slot, which meets the player's attacks of three rounds whoever is faster |
| Franklin | A passive, another one in each slot. Full Reflection stays out of the last Lab, where one reflected hit would end the fight |
| Skłodowska-Curie | An Ultimate, announced one round ahead |

The end of a won fight is a gift: the network lets go, and its light goes to the player.

### The last Lab and the last fight

The last Lab, the house behind the last pass, opens at the end of the third quantum epoch. It is a land that is walked
through like a world: a house with a regular plan, the same on both sides of its axis. The land begins outside,
on a path that leads to the door in the middle of the front. Behind the door it is a fork: one hall runs across,
and from it eleven corridors run north side by side, all parallel. The middle one is wider and leads to the
great ring of the Ultraquantum Core, which is seen through the open door from the first step on. The other ten have one
length and equal distances, five on the left and five on the right. From inside the door all eleven mouths are seen at one look.
The plan and the house are the owner's wishes. Its map is always the same, 53 by 59 tiles, and a save on a tile that is no floor begins on the path outside.

- **The ten mirages** stand one at the end of each corridor, from left to right Worlds 1 to 5, the ring, and
  Worlds 6 to 10. They are met in
  any order, and one that stands never closes the way to another. The mouth and the walls of a corridor show whose it is and
  whether that one is calm, by lines and a lamp in its colour. A step beside one opens its challenge, once
  for each time the player comes near. When it falls it is calm and has its halo, a lamp in its colour is lit
  on the ring, and it tells its origin chapter, again whenever it is asked. One that was left before it was
  read, by a reload or for the own Lab, is told at the next entry.
- **The Ultraquantum Core** at the end of the middle corridor opens when all ten have fallen, so nobody gets there without having
  met everybody. In Ultraposition Mode it is open from the start. The ring leads straight into the last fight, with
  no room before it (the owner). The chapter of the Core is told at the ring, the first time only. That
  the ten guardians were her gift is a line of the talk in the arena. Whoever
  owns the Ultraquantum Aura gets a panel there first, with the switch of the aura, the way into the fight
  and a step back from the ring.
- **Seven wild crystals and six clouds** are scattered anew on each visit and never close a way. The place
  knows all the worlds, so a wild is of any of them and is asked about as in the world it comes from. Its
  numbers are those of World 10 in the third quantum epoch.
- **The land is no world.** It has no gate, no visit and no number, and the road that the player came from
  keeps its map. The tile the player is on is in the save (`UltraquantumProgress.land`). From the own Lab the
  door leads back to it, also after a reload, until the player leaves by the entrance or goes into a world.

The last fight has three stages, and both lives are full at the start of each. A lost fight costs nothing and
leads back to the tile before the ring.

**The two speak before the fight** (the owner), in the arena where it is fought. The arena is dark, the opponent forms
out of its light and says four lines, and the reply of the player is the button that goes on. With each line the camera
is nearer, and after the last one the fight breaks in with its score. A later try has one line, `Skip` goes straight to
the fight, and with Story Screens off there is no talk.

**She attacks with everything the player has**, all in ultraquantum form and nothing decohered (the owner): an ordinary
attack, an Analytic one, a swing in which she gathers light, and the Ultimate of that light. In the second stage the first
node has the ordinary attack, the second the Analytic one, and the third gathers and strikes in turn. The log names the
Ultimate one swing ahead. An attack carries a quasiparticle of what she is at that moment, and the gathered light keeps
its own. The strengths are `LAST_BLOW` in `rules.ts`.

The opponent is always in the state. What a round does to it is healed at the end of the round, unless it is
at least 8% of its life (`LAST_THRESHOLD`). The type advantage has its own rule in each stage.

1. **One golem.** After each hit it becomes something that hosts what has hit it, like The Adapted (§6), so
   the player changes the quasiparticle each time.
2. **A mind that is all network**, behind the player over most of the picture. Every node is a crystal of the
   game, hybrids included. Three nodes light up before each round, drawn anew, and strike weakly one after the
   other. It hosts what those three carry, and the player reads it off the marks of the attack menu before
   choosing. The life is one bar.
3. **The being that it becomes**, a phoenix over the whole picture. The ten guardians go around the wheel
   of the meter and hold the state, which costs nothing there. An attack that takes at least 7% opens an ordering question with three options.
   A right answer lights a world in her wings, removes one tenth of its life, costs it its next swing and gives
   back 20% of the player's (`LAST_MEND`). A mistake gives the full life back, so the stage is won by ten right answers in a
   row. The questions follow the road, the first about World 1 and asked by Noether, the last about World 10
   and asked by Skłodowska-Curie. She hosts what the world of the next question hosts.

The questions of a world come from a pool of 2 at B.Sc., 3 at M.Sc. and 6 at Ph.D. (`LAST_POOL`), and the same one
never comes twice in a row, so the road is learned while trying. The numbers are the `LAST_*` constants of
`rules.ts`. In the simulation one try is won by 85% to 100% at B.Sc., 70% at M.Sc. and 63% at Ph.D. A won
fight takes 20 to 40 rounds, with about 47 questions at B.Sc., 31 at M.Sc. and 15 at Ph.D.

After the fight comes one more ordering question, in which every order is right (`WORLDS.md`
section 8). The player writes the first sentence of the page and stands in World 1 with every road open, in all
three quantum epochs. The first chapter of the road and the ends of its epochs count as told then, since they ask
who is calling. In Ultraposition Mode a player can come to the ending without them. The
panel at the great ring then holds the switch of the Ultraquantum Aura, and through the ring the last opponent is met once
more. Each of the ten can be asked to stand up again.

### Essence and prices

Every upgrade costs qumatessence, and most of them also essence, as the table below says. There is one kind
of essence for each quasiparticle.
A beaten wild crystal leaves one essence 1 time in 4, or 1 in 2 if the fight is won in the state, and a
golem and a mirage always leave one. It is of one of the quasiparticles of its attacks.

A win pays 10, 20 and 40 times the stake of Epoch 1 in the three quantum epochs, and a cloud of qumatessence on
the ground is worth 10, 20 and 40 times its value of Epoch 1 (`quantumStakeFactor`). The rival at a
pass counts double, won or lost, as in §4, and so does a mirage (assumed, see below). Over the six epochs of the two
roads the factor is 1, 3, 6, 10, 20 and 40, so a higher epoch always pays more in the same world. The prices do not
grow with the epoch.

An essence is named by its quasiparticle first, "Magnon essence".

| Offer | Qumatessence | Essence |
|---|---|---|
| Ultraquantum form of an ordinary attack | 1000 | 1 |
| Ultraquantum form of Lance or Eruption, for each quasiparticle | 4000 | 2 |
| Ultraquantum form of Meteor or Nova, for each quasiparticle | 15 000 | 3 |
| Ultraquantum form of Maelstrom, Cataclysm | 6000, 22 500 | 2, 3 |
| Ultraquantum cloud | 3500 | 1 of each of three kinds |
| Ultraquantum passive | 4000 for each slot it takes | 1 of each of two or three kinds |
| Elastic Scattering | 20 000 | 1 of each of three kinds |
| Ultraquantum crystal, hybrid, impurity | 3000, 9000, 4000 | none |
| A level of an ultraquantum attack | half of the price of its ultraquantum form, times the level | none |
| A point of Coherence | as a point of the other attributes | none |

A cloud and a passive take a combination of different essences. They carry no quasiparticle, so each takes the ones behind its
physics (`ESSENCES_OF` in `src/ultraquantum/progress.ts`):

| Cloud or passive | Essences | Why |
|---|---|---|
| Spin Screening | Magnon, Spinon, Triplon | they carry spin and no charge |
| Charge Screening | Electron, Anyon, Plasmon | carriers of charge, and the collective mode of the charge |
| Symmetry Cloud | Phonon, Magnon, Higgs | modes of a broken symmetry, of the lattice, of the spins and of the amplitude |
| Restoring Cloud | Electron, Spinon, Heavy Fermion | the electrons and the spin of the moment bind, and become heavy |
| Anomalous Cloud | Magnon, Higgs, Heavy Fermion | at the critical point of a heavy fermion metal the spins fluctuate and the amplitude mode goes soft |
| Diffraction Shadow | Electron, Phonon | the electrons absorb the X-rays, and the vibrations scatter them away |
| Satellite Reflection | Magnon, Phonon | a spiral of spins and a wave in the lattice both give satellite peaks |
| Amorphous Halo | Phonon, Spinon | vibrations scatter diffusely, and spinons give a continuum without peaks |
| Last Scattering | Chiral, Helical, Majorana | states of an edge or an end, whose tail into the bulk never reaches zero |
| Full Reflection | Electron, Higgs, Plasmon | the plasma of the electrons reflects, and so does a superconductor below its gap |
| Elastic Scattering | Chiral, Helical, Anyon | quantum Hall and quantum spin Hall states carry a current without loss |

Two of the wild crystals of World 10, Twisted Bilayer MoTe2 and pentalayer graphene on hBN, the golem at
the end of World 10 and the golems of a fractional or Fibonacci hybrid behind a portal carry the Anyon, and so does the mirage of
World 10 in the second quantum epoch, which stands for twisted MoTe2. The golem behind a portal is the sure source. It leaves
one in every fight, a wild one of the two leaves one in 8 fights, or in 4 when the fight is won in the state. The
portals are for sale once Bloch's mirage in World 2 is beaten, and they answer to an ordinary hybrid, so nobody needs a Fibonacci
hybrid to get the essence that makes one. The Fibonacci essence is left only by the golem of a
Fibonacci hybrid behind a portal. When one of the two is the last essence that is missing, the panel says where it is.

**Maelstrom and Cataclysm** are a third Analytic attack and a third Ultimate. They exist in the normal
and in the ultraquantum form, like the other two of their kind, and are 50% more powerful.

| | Power | The others of its kind | Price | In qumatessence |
|---|---|---|---|---|
| Maelstrom | 15 | 10 | 10 wild fights of World 4 | 10 000 |
| Cataclysm | 150 | 100 | 20 wild fights of World 10 | 40 000 |

Maelstrom is bought once and carries any quasiparticle, and Cataclysm is bought for each quasiparticle, like
the others of their kind. The wild fights are counted in the first quantum epoch. In the ultraquantum form the two consume the
same as the others of their kind, and half of it in an ultraquantum crystal.

### What each guardian offers

Every offer has a cost, and it opens when the mirage of that world is beaten. From then on the panel of
the guardian has two buttons in its header, `Usual offers` and `UQ offers`, which change between the ordinary
offers and the ultraquantum ones. **What is new is the first thing that one sees.** After the chapter of what the
guardian learned the panel opens on the ultraquantum offers, with nothing in between, and it does so at each
visit, on the road and in the Lab, until the player has been through them once. What these offers are about is explained as the player leaves
them that first time. Bloch opens on his portals only right after his chapter, since his map is what a player
comes to him for. They are two shops, and their words are not those of the switch that changes the
form of a move. The chosen attack stays the same, and the picture changes between its two
animations. Bloch has `Ultraportals` in their place, after the buttons of his roads. The portals are called
ultraportals in every text for the player.

- **Noether** gives ordinary attacks their ultraquantum form, and sells Coherence.
- **Bloch** reveals portals in the normal worlds. A portal leads to a closed ultraquantum area,
  which the player has to explore, and somewhere in it stands an ultraquantum golem made of a hybrid that
  they already have. The reward is a part of a recipe
  for Majorana, once, and essence of the golem's type, every time. After the first payment the portals
  switch on and off for free. He also teleports between visited ultraquantum worlds.
- **Dresselhaus** lets the player become a defeated ultraquantum crystal, whose own ultraquantum attacks
  consume half of the meter.
- **Landau** gives Analytic attacks their ultraquantum form, for each quasiparticle that the crystal hosts, and
  offers Maelstrom. An attack can be tuned on both of his pages.
- **Majorana** makes ultraquantum hybrids. They have the half price of every ultraquantum crystal, and
  their Hybrid Aura (§4) holds against ultraquantum hits too. The three Fibonacci hybrids stand last in his
  list, from the start, with the parts of the recipe that are found and the worlds where the others lie.
- **Anderson** dopes in a defeated ultraquantum crystal. It teaches its own attacks and brings their ultraquantum
  form, for as long as it is doped in. With an ordinary impurity only its normal attacks can be thrown. Either page takes an impurity out again.
- **Feynman** lets the player earn the levels of an ultraquantum attack again, with streaks of ordering
  questions, 1, 2 and 3 in a row. The price is paid whether the level lands or not, and nothing but an
  answer leads away from a question that is paid for. The page says the power of the attack now and at the next
  level, with the factor of the quantum epoch in it and without the x2 of the advantage (`quantumPower`). Maelstrom and Cataclysm
  have his levels like the others: Double, Triple and Infinite. An ultraquantum cloud is as strong as the
  level of the cloud itself. The player picks the level at which an ultraquantum attack is thrown among the
  earned ones, from Base on, apart from the level of its normal form.
- **Kondo** gives the clouds their ultraquantum form, and either page makes one active.
- **Franklin** gives the passives theirs, and either page makes one active or sets it aside. She also has a new one, Elastic Scattering, with which a round
  in the state consumes nothing of the meter. It takes no slot.
- **Skłodowska-Curie** gives the Ultimates their ultraquantum form, the strongest upgrade and the last,
  and offers Cataclysm.

### After the last fight

The player can go back to the great ring of the last Lab at any time. The ending gives the **Ultraquantum Aura**, with
which the ultraquantum state is permanent: each fight begins in it and the meter stays full, in the original
worlds too. The panel at the ring is where it is switched on and off, as often as one likes (the owner), and the crystal in the hall shows it at once. While it is on, the whirl of the
state is around the player's crystal in the Lab and in the overworld, and the aura is the first
of the abilities at the Lab's Abilities station, where it takes no slot. In the original game it is
neither seen nor listed. From the same panel the last opponent can also be met again.

### Ultraposition Mode

The edition has a third mode beside Story and Superposition (§7), called Ultraposition. In it
everything of the edition is open from the start. Superposition Mode stays as §7 describes it, and
it is like having everything right before the edition. In the words of the owner, Superposition Mode has
"everything accessible from the original" and Ultraposition Mode "everything accessible from the expansion".

All four attributes are at their maximum and all upgrades are free. All ultraquantum worlds and every fight of
the last Lab are open, and so are the original worlds, each road in all three of its epochs. The Ultraquantum
Aura is worn from the start, and it can be switched off and on at the great ring before the last fight is
won. A new save begins with a random crystal, a random impurity, a random cloud and random abilities, and with a random
quasiparticle in each Analytic attack and Ultimate, all of them in their ultraquantum form (the owner). What the player
chooses after that stays, also after a load. Majorana's ordinary list ends with the three Fibonacci hybrids, as his ultraquantum one does. The mode has
its own save.

### Two versions, one run

Each version has a title screen of its own, and the player changes between them there at any time. Both play the same run: qumatessence, attributes, discoveries, guardians and the
road of the original worlds are the same in both. This is a ruling of the owner, "should be able to switch
from one to another", and "in original only original features apply".

- **In the original game there is only the original game**: no meter, no ultraquantum state, also not the
  permanent one, no attack, crystal, ability or essence of the edition, no second road and no portal.
- **What the edition has for itself waits meanwhile** in the same save, and is there again on the way back:
  the ultraquantum road with its epoch, the meter, Coherence, upgrades, essences and recipes.
- Where there is only one of a thing, the choice made last counts. A player who is a Fibonacci hybrid is its
  parent crystal in the original game, and the hybrid again in the edition, unless another crystal was
  chosen in between. The same holds for the active cloud, the impurity and what an attack carries.
- Ultraposition Mode and the trials have saves of their own.
- "New Game" begins the run anew for both versions.

In the edition itself the original road keeps what the edition adds there: portals, the upgrades and the
permanent state.

### While it is hidden

There are two title screens (decided by the owner): the one of the original game, which the edition leaves
as it is, and the one of the Ultraquantum edition with its own picture. Both are
clean, with no button for the versions or for trials: "the title screens should be clean, no original and
ultraquantum, one switches with the keyboard combination so far".

The keys Ctrl+Alt+U on a title screen lead to the other one, and the word `ultraquantum` in the web address
(`?ultraquantum`) opens the edition on a phone or a tablet. Without them neither the edition nor Ultraposition Mode appears
anywhere, also not after Epoch 3 is completed. One constant publishes it, `PUBLISHED` in `data/edition.ts`:
the version chosen last is then kept when the page is loaded again, and the ultraquantum road has to be earned.
How a player finds the edition then, above all on a phone, is open. Four things have to be held by a check until then:

- the Qumatex of the original game and the tables of its docs (`docs/quasiparticles.md`, `crystals.md`,
  `hybrids.md`, `guardians.md`) list no crystal and no attack of the edition. The docs explain the edition to the
  player in a page of its own, `docs/ultraquantum.md`, the only one with tables of it, in one section of
  `README.md` and of `docs/playing.md`, in a second part of `docs/storyline.md` and in a short section at the end of the other four;
- the Story menu shows no empty place for a page of the edition;
- the files of the edition are loaded only with the switch, so the present game starts as fast as
  without it;
- a run in the save holds nothing of the edition outside of its own field, so the original game reads it
  whichever version has written it. The run as it was before it first met the edition is kept once beside it.

### The tips

Each feature of the edition is explained once, when it first matters, in the same way as the tutorial tips of
the original game (§7's onboarding rule). The text is kept as a page at the Lab's Tutorial station after that.

| When | What is explained |
|---|---|
| Coming into the Lab with a second road that is earned and was never walked | the two roads |
| The first ultraquantum world, a later quantum epoch, the road after the ending | the world, the epoch, what is open now |
| The first turn of a fight with a meter | the meter |
| Pressing the wheel for the first time | the state, before it begins |
| Standing before the first mirage | how it fights |
| Coming into an ultraquantum world with the first essence in hand | essence |
| Leaving the ultraquantum offers of each guardian the first time | what this guardian does with them, one text for each of the ten |
| The first portal land, the land of the last Lab | the land |
| The first turn of each stage of the last fight, and in the third one when her wings have stood open for 3.5 seconds | what is different in it |

The page on the two buttons of a guardian has no moment either. It joins the station with the first ultraquantum
offers. The page on Ultraposition Mode has no moment of its own and always stands there. With Tutorial Tips
off a feature only joins the station.

The Stats of the Lab have two pages, Attributes and Essences. The second one shows the qumatessence and every
essence that the player holds.

### Assumed until the owner says otherwise

These points of the plan are readings or proposals, and none of them is a rule yet.

- **The tips.** Their texts, their moments and the rule that only one comes at a time. A player who comes from
  the original game reads them all, whatever tips they have read there.
- **The page of essences** has the most frequent first, and leaves out a quasiparticle without any.

- **The meter.** One question per turn means one per round for a crystal with several swings. A lost turn
  is one swing, and activating costs no swing. A mistake takes nothing from what the meter holds.
- **Leaving the state.** The life goes back to the same fraction of the normal bar, so entering and
  leaving does not heal. A cloud stays up for the rounds it has left.
- **Coherence** is sold by Noether like the other three, and the meter grows with it in a straight line.
- **Amorphous Halo** in its ultraquantum form makes the usual x2 of the advantage x1.5, so an
  ultraquantum attack with the advantage does x9 in total in the first quantum epoch.
- **The mirages.** Damage above what is left in a slot does not go into the next one. The last slot
  asks a question too, and a mistake costs no turn. The swing that a right answer takes is one swing and
  not all of a round, like the one that a mistake at the meter costs the player. It is not saved up, so two right
  answers before its next swing take one. The attack under its bar then comes one swing later. No question comes twice in one fight before all six
  have been asked, and the
  material changes from one quantum epoch to the next. A slot in the last Lab is the one of the
  road times the factor for life in the state. Skłodowska-Curie asks about session 10 and
  fights with a hybrid of World 10.
- **The third stage.** Every attack above the threshold counts the same, and a weaker one is repaired and
  asks nothing. No round and no attack consumes the meter. A mistake never sends the player back to the
  first two stages.
- **Stakes, essence and prices.** The double stake of a mirage. All numbers of "Essence and prices" but the price of the two new attacks, and
  which essences each cloud and each passive takes. A
  win in the first quantum epoch pays 1000 in World 4 and 2000 in World 10, and those two are counted with it.
- **The impurity** brings the ultraquantum form of its own attacks without a further price, and Elastic
  Scattering takes no slot.
- **What Feynman levels** is what the crystal throws in its ultraquantum form at that moment. An attack
  that an ultraquantum impurity brings is on his list, and one that only the impurity hosts in its normal
  form is not.
- **The new attacks in the other modes.** In Superposition Mode they are bought and levelled at the prices of
  Story Mode, since the edition is earned there. In Ultraposition Mode they are known at the third level.
- **Feynman's prices** for the two new attacks keep the present proportion, half of the purchase price
  times the level. This is 5000, 10 000 and 15 000 for Maelstrom, and 20 000, 40 000 and 60 000 for
  Cataclysm. His streaks are 1, 2 and 3 ordering questions.
- **The two new attacks** are bought first in the normal form, which works everywhere, and the
  ultraquantum form is its upgrade. They carry the quasiparticle that the player chooses.
- **Bloch's portals** cost 5000 qumatessence once, and are opened and closed for free after that. Each world
  of the original road has one, a little off the way.
- **The area behind a portal** is a closed piece of the land of its world with 27 x 24 tiles, made anew at
  each visit, with clearings, winding ways, some branches and few crystals. The golem is not in sight from
  the entrance. It shows only within 9 tiles, and rings of light on the ground stand closer together near
  it. The portal leads back at any time, and a saved game begins in the Lab.
- **The golem behind a portal.** A player has a hybrid when Majorana has unlocked it or when it is the
  present form. The golem is made of the present form when that is a hybrid, and of another one of them,
  at random, right after it, so no hybrid comes twice in a row and an essence can be looked for on purpose.
  Its essence is one of each quasiparticle that the hybrid hosts. The part of the recipe of
  that world comes once. The fight changes no gate on either road. Without a hybrid the portal stays closed
  and points to Majorana.
- **The Fibonacci hybrids** come from three recipes, twisted bilayer MoTe2 (Worlds 1 to 3), rhombohedral
  pentalayer graphene on hBN (4 to 6) and super-moiré graphene (7 to 10), made from Twisted Bilayer Graphene
  with a third turned sheet. The three parents are wild crystals of ultraquantum World 10. Majorana offers one when all parts of its recipe are found and the parent was beaten, for 20 000
  and three essences of each phase, and the attack Fibonacci Weave comes with it. Its aura fills one third
  of the meter every round by itself. Its attack has the advantage on every crystal that cannot host it. The
  phase is predicted and not measured, and every text for the player says so. All three
  parents are two-dimensional materials, so each is drawn as three different sheets one above the other, the two
  regions and the predicted phase between them (STYLE.md, "Fibonacci crystals").
- **The two versions.** The permanent state and the portals reach the original worlds only while the edition
  is played. Qumatessence, attributes and discoveries are shared, so what is won in one version can be spent
  in the other. The stand-in for a Fibonacci hybrid is its parent crystal, and the first crystal of the game
  where the parent was never met.
- **The land of the last Lab.** The ten are met in any order and none of them closes the way. It has seven wild
  crystals of all worlds, each asked about as in its own world, with the strength of World 10 in the third
  quantum epoch. The door of the player's own Lab leads back to the same tile until the player leaves by the
  entrance or goes into a world.
- **The last fight** gives back the meter that the player came with, won or lost.
- **The chapters of the road** are told once. The first one comes in whichever world the road is entered first,
  since Bloch leads to any of them in some modes.
- **Roads and epochs at Bloch.** World 1 of the other road is always reached and free, so nobody is ever shut
  out of a road. In Superposition Mode the UQ road is open from the start, in its first quantum epoch, and the
  meter and the upgrades are earned there as in Story Mode. The last Lab belongs to the third quantum epoch, and whoever travels there from elsewhere is
  taken into that epoch first. The travel to it is free.
- **After a portal** the same portal leads in again only when the player has let go of the arrow for a moment.
