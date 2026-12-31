# Several roads through each world

Asked by the owner on 2026-12-31: "currently it seems that there's one road and you get to the
end just by pushing forward, and it would be nice that there are a bit more twists and turns and
that there are even several ways of reaching the goal. The idea is not that it's kind of a
labyrinth or a maze, but more like one can take different roads, and regardless of which one you
take, that you go to the end." And on the same day: "enemy density should be similar as before in
the new maps".

Worlds 1 and 3 are built (`game/src/world/generators/roads.ts`, `world1.ts`, `world3.ts`). The
other eight are planned here. `DESIGN.md` §2 has the shapes as they are in the game.

## What a player walks without roads

`npm run mapshape:measure` reads it from the finished grid. These are 400 maps of each world at
Meso, where the way from the entrance to the pass is 44 rows and one step takes 220 ms.

| World | Turns | Steps to the side | Rows with one key held | Steps | Roads to the guardian, to the pass | Two roads in both halves | Runs in a row |
|---|---|---|---|---|---|---|---|
| 1 (before) | 2.0 | 7.6 | 35 | 51 | 2.0, 1.0 | 0% | 1.30 |
| 2 | 0.5 | 0.5 | 45 | 45 | 1.0, 1.0 | 0% | 1.38 |
| 3 (before) | 3.9 | 14.7 | 22 | 59 | 1.2, 1.2 | 2% | 1.55 |
| 4 | 0.8 | 1.1 | 45 | 45 | 1.0, 1.0 | 0% | 1.30 |
| 5 | 2.3 | 9.0 | 33 | 53 | 1.7, 1.8 | 48% | 1.28 |
| 6 | 1.8 | 4.3 | 40 | 48 | 1.0, 1.0 | 0% | 1.29 |
| 7 | 2.0 | 10.6 | 35 | 54 | 1.5, 1.4 | 13% | 1.88 |
| 8 | 2.7 | 9.4 | 30 | 53 | 1.8, 1.7 | 47% | 1.46 |
| 9 | 2.3 | 7.6 | 33 | 51 | 1.3, 1.3 | 7% | 1.34 |
| 10 | 1.9 | 6.7 | 36 | 51 | 1.3, 1.2 | 14% | 1.42 |

So the owner is right. In Worlds 2 and 4 the up key alone goes from the entrance to the pass, and
in most of the others it does three quarters of the way. A turn is a place where the way on asks
for steps to the side, counted on the walk with the fewest of them.

The runs in a row mislead. The canyon has 1.88 of them and a fork in both halves only in 13% of
its maps, because a run counts limbs, pockets and ground behind a rock like a road. Two roads are
different here only when an island of at least 6.5 rows by 2.5 tiles stands between them, since
one steps around a smaller one.

## The rules, as numbers

`scripts/lib/roads.mjs` reads them and `npm run mapgen:check` holds them for the worlds of its
table `ROAD_WORLDS`. Lengths are at Meso and scale with the world.

1. At least two roads lead to the guardian and at least two lead on to the pass, in every map.
2. The longest road of a half is at most 1.75 times the shortest. On the average map it is 1.04
   times in World 1 and 1.4 times in World 3, where the middle one of three roads is shorter. A
   Macro map has several partings one after another, and there each parting is held by its shape.
3. No key is held for more than 0.62 of the way.
4. No walk is longer than 1.55 steps for each row, and the mean walk of a world is at most a third
   longer than without the roads.
5. No pocket is deeper than two rows, so no road ends in the middle and none asks for a way back.
6. The guardian's clearing is the only way across, no single tile elsewhere is, and no ground is
   one tile wide (the rules every map keeps).
7. **The wilds stay as dense as they were.** Over all the maps of a size, the wilds to a hundred
   tiles of ground and the wilds within two tiles of the way each stay within 20% of the reference,
   which is the reading of the world without roads. The count of wilds is not touched: one roll
   for each row (0.17 on Normal), four at least from Normal on, one at least on Low.
8. Each road is offered its share of the wilds: over many scatters the share of a road is within
   0.26 of its share of the ground. `deriveRows` spreads its draws evenly for this.

The planted faults are `map: one of two roads is shut`, `map: a strip of ground runs straight past
the roads`, `map: all wilds are offered to one road` and `map: the roads are narrow and crowded with
wilds`.

Two things are looked at in the running game, since no number holds them. The choice has to be seen
from the road before one is in it, meaning that the island and the first rows of each road are in
the picture six rows before the parting. And the way on has to be in sight in every turn.

## What the two worlds give

| | Turns | Steps to the side | One key held | Steps | Roads in each half |
|---|---|---|---|---|---|
| World 1, Nano | 2.0 to 4.2 | 5.6 to 9.6 | 24 to 14 of 30 rows | 35 to 39 | 2 |
| World 1, Meso | 2.0 to 5.1 | 7.6 to 14.2 | 35 to 18 of 44 | 51 to 58 | 2 |
| World 1, Macro | 2.5 to 4.0 | 24 to 29 | 93 to 63 of 134 | 158 to 163 | 2, twice |
| World 3, Nano | 2.4 to 3.7 | 7.2 to 8.5 | 21 to 15 of 30 | 37 to 39 | 2 |
| World 3, Meso | 3.9 to 5.6 | 14.7 to 16.7 | 22 to 17 of 44 | 59 to 60 | 2 and 3 |
| World 3, Macro | 6.3 to 6.3 | 56 to 41 | 50 to 59 of 134 | 189 to 174 | 2 and 3, twice each |

One turn asks for about three steps to the side at Meso, less than a second with the key or the finger
held. The longest walk to the side is from one edge of the parting to the outer road.

The wilds on Normal, without roads and with them:

| | Wilds on a map | To a hundred tiles | Near the way |
|---|---|---|---|
| World 1, Nano | 4.4, 4.4 | 1.67, 1.84 (+10%) | 2.00, 2.08 (+4%) |
| World 1, Meso | 5.3, 5.3 | 1.03, 1.08 (+5%) | 1.78, 1.80 (+1%) |
| World 1, Macro | 16.1, 16.1 | 0.34, 0.34 (0%) | 2.27, 2.35 (+4%) |
| World 3, Nano | 4.4, 4.3 | 1.58, 1.76 (+11%) | 2.03, 2.09 (+3%) |
| World 3, Meso | 5.5, 5.4 | 1.25, 1.31 (+5%) | 2.52, 2.41 (-4%) |
| World 3, Macro | 16.2, 16.2 | 0.51, 0.46 (-10%) | 3.40, 3.20 (-6%) |

On Low, High and Very High both readings stay within 16% as well. What does fall, by 14% to 27% on
Normal, is the number of wilds that stand anywhere on the ground of the road one takes, since some of the
same wilds stand on the other road. To bring it back one would need more wilds on a map. At Meso the
poorest road of a half has 0.8 to 1.1 wilds near it on average and the richest 1.1 to 1.4. A map
has five or six wilds in all, so by chance one road of a half has none in 16% of the scatters, and a
walk through the whole world comes near none in 5% to 11% of them (5% to 12% without the roads).

## The shape of each world

Every road is right, and what differs between two of them is what one sees and what stands beside
them. No new mechanic is needed. The sheet of plans was made by laying `layRoads` with one set of
lengths for each world, so the sketches are of the real generator's kind, but they are not tuned.

| World | The two halves | What it says of the session |
|---|---|---|
| 1, built | A strip of wood between a blue field and a red field, twice. | Two degenerate symmetry-broken states of the same energy. |
| 2 | A piece of the grove stands in the middle, palms on their sites, and an open lane runs on each side of it. The lanes keep some palms of the lattice. | A mirror takes one lane to the other, and the lattice stays the same. |
| 3, built | Ledges round one island of another phase, and round two. | The invariant changes across the border of an island, which is closed, so the edge state runs all round it. |
| 4 | The trunk opens round a flooded pan, once in each half, and the pairs of limbs grow outward from its two shores. | Two ways round an enclosed magnetic flux differ by the Aharonov-Bohm phase. |
| 5 | One vortex in the middle of each half, with two ways round it. The guardian stands to one side and the pass to the other, so the way swings. | The supercurrent runs round the core, and each vortex carries one flux quantum. |
| 6 | The beach parts round a lagoon, then round a rock. One road is on the side of the sea and one on the side of the cliff. | The ferromagnet and the antiferromagnet are two self-consistent solutions of one Hamiltonian. |
| 7 | Three lanes of rock islands with bridges between them, without the ends that go nowhere. | A tensor network can be contracted in several orders, and the number is the same. |
| 8 | Three roads round two lakes before the guardian, two round one lake after it, and the shelf still closes toward the pass. | An excitation of the spin liquid parts into spinons, which come together again. |
| 9 | One large vacancy with lava, then two, and the patches of other worlds lie on different roads. | A vacancy scatters what passes it on either side. |
| 10 | Follows the world it borrows. | |

World 2 changes most, since the lattice there stands in the middle of the lane now, and
`WORLDS.md` §2 says that one walks through it. The palms that stay in the lanes keep this true.
World 6 needs its sea on the right-hand side only, so the lagoon is a feature with the tint of the
sea and the flood from the right-hand edge has to accept it. World 8 has a rule that its shelf
narrows, which the partings have to keep.

## The order of the build

1. Worlds 5 and 9. They have large islands in half of their maps already, so the work is to hold one in each half.
2. Worlds 2, 6 and 8. Each has a motif that the check holds, and it has to be kept with the roads.
3. Worlds 4 and 7. Their ground is a figure of its own. World 4 has the most ground of all worlds (48% of the grid), so it needs broad roads for its density.
4. World 10, which takes everything from the others. Its reference is read for each shape that it borrows.
5. The texts and pictures that name the old shapes: `README.md` (it speaks of a hedgerow in World 1), the guide, the pictures of the worlds, the trailers when the owner wants new ones.

Each world joins `ROAD_WORLDS` with its reference when it is built, and its row in `DESIGN.md`, its
section in `WORLDS.md` and its pictures go in the same change. The sketches of Worlds 2, 5 and 6 still
let one key be held for 0.7 to 0.8 of the way, so their roads have to swing more than drawn.

## What can go wrong

- **The far road.** The horizon and the ground past the map's end are drawn from the same grid,
  and the goal row is repeated. Whatever stands there has to be a throat, which `layRoads` keeps.
- **The arena.** A fight is drawn on the real spot, and a narrow road leaves less ground around
  the two crystals than an open field does. World 3 is the worst case and has been like this always.
- **The cost of a frame.** The boundary between ground and surround is longer with an island in the
  picture. `npm run perf-check` counts what is drawn, and the skill `measure-smoothness` times it.
- **A map that never comes out.** An island that comes out small or joined to the shore is rolled
  again. After ten rolls the plain corridor stands in, and the check fails on a single one.
- **Tests that walk by script.** They search the way on the grid, so they find it, but a test that
  only holds the up key for more than a few rows does not arrive.
- **Saved games.** A save holds the map one is standing in, so an old shape stays until the next
  entrance.
- **The wilds.** Narrow roads with the same number of wilds are crowded. The lengths of a world are
  chosen so that its ground stays as large as it was.

## Open choices for the owner

1. **World 3.** Three roads on one side of the guardian, the middle one shorter and winding between two
   islands (recommended, since it makes the choice real), or two everywhere and all of the same length.
2. **World 2.** A piece of the grove in the middle with an open lane on each side (recommended, since this
   gives two roads), or the lattice all over one lane as it is, with a lane that winds.
3. **How much the roads turn.** As built, five or six turns in a world and about a seventh more steps in World 1 (recommended), or half of
   that, which is quicker and nearer to pushing forward.
