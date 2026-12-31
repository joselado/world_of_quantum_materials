# Several roads through each world, and a figure of its own for each

Asked by the owner on 2026-12-31, in three steps:

- "currently it seems that there's one road and you get to the end just by pushing forward, and it
  would be nice that there are a bit more twists and turns and that there are even several ways of
  reaching the goal. The idea is not that it's kind of a labyrinth or a maze, but more like one can
  take different roads, and regardless of which one you take, that you go to the end."
- "it would be nice that there's some sort of variability on how the geometry of the world is. So
  they have in common that there are several paths, but in a way each one should look like its own."
- "maybe one actually needs to make all the maps, I don't know, 50% bigger or something like that,
  so that there's more room for variability", and "that there are more enemies and more essence",
  with "enemy density should be similar as before in the new maps".
- "The guardian should be in the middle always. I think that the first world is breaking that rule. Or, I mean,
  approximately in the middle."
- "I think that sometimes there are like dead ends, or meaning that you reach the end and you don't know which
  way to continue", and "it can be nice that we have a bit less dead ends".

Worlds 1, 3 and 7 are built this way. The other seven have a sketch and wait for the owner.
`DESIGN.md` §2 has the shapes as they are in the game.

## The figure of each world

No code draws an outline for two worlds. A generator lays its own figure first, and the roads are
what is left to walk in it. Shared are only the pass at both ends, the clearing of the guardian and the
readings in `generators/roads.ts`.

| World | Figure | What it says of the session |
|---|---|---|
| 1, built | One great parting before the guardian, where a wood opens in the middle of a wide field and the field is a blue one and a red one until the wood ends. After the guardian a long hedge slants through a wide field, with a gap or two. | Two degenerate symmetry-broken states of the same energy and one choice, then two domains with a wall between them. |
| 2, built | Lanes along the directions of a rhombic lattice, with sharp turns, thickets on some of its sites, and palms exactly on theirs. | Translation symmetry, and the directions of a crystal. |
| 3, built | A net of winding borders between domains, with loops round them. | An edge state lies only where the invariant changes, and a closed border leads all round its domain. |
| 4, built | Two floods, one great and one smaller, one in each half, with one road along each of their shores. | The bulk of a quantum Hall state is closed, and the current runs at its edges. |
| 5, built | Equal round pits on a triangular lattice in one open sheet. | The Abrikosov lattice, one flux quantum in each vortex. |
| 6, built | A slanted coast, open sea on one side, the beach parted into strands by long lagoons. | Waves over an ordered ground, long in one direction. |
| 7, built | A network of square meshes, four or five lanes of rock islands with bridges between them. | A tensor network. The islands are tensors, the bridges are bonds. |
| 8, built | One great round lake in each half and others of all sizes, in a shelf with a bitten shore that closes toward the end. | Each lake is the screening cloud of one moment, and the size of a cloud follows from the Kondo temperature of its moment. |
| 9, built | Broken streams of lava, slanted, in a wide plain with a jagged shore. | Lines of defects that one crosses through their gaps. |
| 10 | The figure of the world it borrows, folded into an exact mirror image. | The mind that learned to be the player. |

The physics of the sketches is a proposal, and it is read against the session again when a world is built.

**Whether the worlds look different is measured.** `lib/outline.mjs` describes the outline alone, without
any color, by how broad the ground is, how many runs a row and a column have, how its islands are shaped and
how symmetric it is. A map is then given to the world of the nearest other map. With the seven sketches every map
goes to its own world (24 maps of each of Worlds 1 to 9), and the nearest map of another
world lies 1.5 times farther at least. The figures in the game before this work reach 94%, since Worlds 4, 8 and 9 are
mistaken for others. The same is done by eye on a sheet of black and white outlines, shuffled and without names.
The pair closest to each other is World 5 with World 8, equal pits on a lattice against
lakes of all sizes.

## The rules, world by world

`npm run mapgen:check` holds them for the worlds in its table `ROAD_WORLDS`. Lengths are in tiles at Meso and
scale with the world.

| | World 1 | World 3 | World 7 |
|---|---|---|---|
| An island counts from (rows by tiles) | 3 by 2.5 | 4 by 3 | 2.4 by 2.4 |
| Different roads to the guardian, on to the pass, at least | 2, 1 | 3, 3 | 3, 3 |
| Longest road over the shortest, at most | 2.4 | 3 | 4.5 |
| One key held, at most, of the way | 0.63 | 0.63 | 0.71 |
| Steps for each row on the shortest walk, at most | 1.65 | 1.75 | 2.4 |
| Farthest one walks north and has to come back south, in rows | 8 | 18 | 20 |

On the average map the shortest walk has 1.3 steps for each row in Worlds 1 and 3 and 1.6 in World 7, against 1.2 to
1.3 on the smaller maps without a figure of this kind.

**A road that ends in nothing.** This is ground behind a mouth of at most nine tiles, with neither the start nor the pass in it,
that is deeper than three tiles and not wider than it is deep. `closeDeadEnds` closes it down to a bay of two
tiles after a shape is laid, and a map with one is a failure. Before, the canyon had 2.2 of them on a map, 10 tiles
deep on average, and the ledges of World 3 had 4.0 of 11 tiles, up to 28.

**The guardian in the middle.** Its row lies between 0.43 and 0.57 of the way in all ten worlds at all sizes. To the side it
follows the figure, a tenth of the width on average in most worlds.

What holds for every world is the old set. The clearing of the guardian is the only way across, no other single
tile is, no ground is one tile wide, and both ends lie in a pass that joins the next world.

## Larger maps

The grid of a world with such a figure is 1.5 times as wide and 1.2 times as long at each of the three world
sizes, meaning 28 by 42 tiles at Nano, 41 by 60 at Meso and 122 by 180 at Macro. The factor stands in
one place, `ROOM` in `data/settings.ts`, and `ROOMY_WORLDS` says which worlds have it. Roads and islands keep their size
in tiles, so a larger map has more of them. The walk below is in seconds without fights, at 0.22 s for each step, on the
shortest way and on roads taken at random. The wilds are for Normal.

| | Now, 27 by 50 | 1.5 by 1.2 | 1.5 by 1.5 |
|---|---|---|---|
| World 1, Meso | 11 to 13 s, 5.4 wilds | 16 to 17 s, 9.2 wilds | 19 to 21 s, 12.4 wilds |
| World 3, Meso | 13 to 14 s, 5.3 wilds | 15 to 21 s, 10.3 wilds | 20 to 26 s, 14.1 wilds |
| World 7, Meso | 12 to 16 s, 5.4 wilds | 17 to 25 s, 9.3 wilds | 21 to 33 s, 12.2 wilds |
| The three, Nano | 8 to 10 s, 4.4 wilds | 10 to 18 s, 7.7 wilds | 13 to 22 s, 9.8 wilds |
| The three, Macro | 34 to 49 s, 16 wilds | 47 to 77 s, 30 wilds | 59 to 99 s, 40 wilds |

The width is what a figure needs, since roads lie side by side. The length adds walking and little
else.

## Wild crystals and qumatessence

The number of rolls for a wild grows with the ground, 1.4 for each row in World 1, 1.5 in World 3 and 1.35 in World 7, and the least
number of wilds and the pickups grow in the same way. So a map has 1.7 to 2 times as many of each. The density stays within a quarter of
what it is on the smaller grid, and `npm run mapgen:check` holds it. On Normal, before and after:

| | Wilds on a map | To a hundred tiles | Near ten steps of the way | Pickups |
|---|---|---|---|---|
| World 1, Nano | 4.4, 7.4 | 1.69, 1.78 | 0.49, 0.49 | 4.7, 7.6 |
| World 1, Meso | 5.4, 9.2 | 1.03, 1.06 | 0.32, 0.32 | 6.4, 11.0 |
| World 1, Macro | 16.5, 28.8 | 0.35, 0.36 | 0.13, 0.12 | 19.4, 33.6 |
| World 3, Nano | 4.4, 8.4 | 1.61, 1.57 | 0.50, 0.49 | 4.8, 8.7 |
| World 3, Meso | 5.3, 10.3 | 1.22, 1.15 | 0.39, 0.37 | 6.5, 12.4 |
| World 3, Macro | 16.2, 32.5 | 0.51, 0.47 | 0.18, 0.18 | 20.1, 37.8 |
| World 7, Nano | 4.4, 7.4 | 2.02, 1.74 | 0.53, 0.45 | 4.7, 7.5 |
| World 7, Meso | 5.4, 9.3 | 1.12, 1.20 | 0.34, 0.34 | 6.5, 10.7 |
| World 7, Macro | 16.3, 28.1 | 0.37, 0.40 | 0.16, 0.15 | 19.2, 32.7 |

**What it does to the economy.** `npm run balance-sim` counts the fights that a build needs and never the wilds
on the way, so it gives the same table for both grids. With a copy of it that fights the wilds near the way and
takes half of the pickups, a player of the M.Sc. tier has 5345 qumatessence at the end of World 10 now, 5684
with three larger worlds (6% more) and 6598 with all ten (23% more). The margins against the rivals change by one round at
most, no rival becomes trivial, and World 10 is won as often as before. No price and no strength is changed.

## The order of the build

1. Worlds 5, 8 and 9, whose features exist already and get another arrangement.
2. Worlds 2 and 6. Each has a motif that the check holds, the lattice of palms and the sea on one side only.
3. World 4, whose ground is a new figure.
4. World 10, once every figure it can borrow is there.
5. The texts and pictures that name the old shapes, in `README.md` (it speaks of a hedgerow in World 1), the guide,
   the pictures of the worlds, and the trailers when the owner wants new ones.

A world joins `ROOMY_WORLDS` and `ROAD_WORLDS` when it is built, with its reference read from the figure it
has now, and its row in `DESIGN.md`, its section in `WORLDS.md` and its pictures go in the same change.

## What can go wrong

- **A map that never comes out.** After ten rolls the plain corridor stands in, and the check fails on a single one.
  The strict limits of a figure therefore go in its own `finish`, a little inside those of the check.
- **The arena.** A fight is drawn on the real spot, and a ledge leaves less ground around the two crystals than a
  field does. World 3 is the narrowest.
- **The cost of a frame.** The boundary between ground and surround is longer with more islands in the picture. The
  draw distance does not grow with the grid. The skill `measure-smoothness` times it in pairs, old and new.
- **Tests that walk by script.** They search the way on the grid. A test that only holds the up key for more
  than a few rows does not arrive.
- **Code that knows the size.** `gridW()` and `gridH()` are the size of the map one stands in, and `gridDimsFor` needs to
  know whether the world is a roomy one.

## Open choices for the owner

1. **The size of the maps.** 1.5 times as wide and 1.2 times as long (recommended, 15 to 25 s of walking at Meso and 9 to 10
   wilds), or 1.5 times both ways (19 to 33 s and 12 to 14 wilds).
2. **World 10.** The borrowed world folded into an exact mirror image (recommended, since it gets a look of its own), or
   the borrowed world as it is.
3. **World 4.** Two great floods with a road along each shore (recommended, though the walk is the longest of all, 1.6 steps
   for each row), or the branching trunk that it has now, made larger.
