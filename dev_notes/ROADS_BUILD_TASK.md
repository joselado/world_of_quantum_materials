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

All ten worlds are built this way.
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
| 10, built | The figure of the world it borrows, folded into an exact mirror image. | The mind that learned to be the player. |

**Whether the worlds look different is measured.** `lib/outline.mjs` describes the outline alone, without
any color, by how broad the ground is, how many runs a row and a column have, how its islands are shaped and
how symmetric it is. A map is then given to the world of the nearest other map, and `npm run mapshape:measure` prints
the result. Every map of Worlds 1 to 9 goes to its own world, but for two of a hundred of World 2, which are taken for World 5.
World 10 is left out, since it borrows the figures of the others. Its own mark is the symmetry.

## The rules, world by world

`npm run mapgen:check` holds them for the worlds in its table `ROAD_WORLDS`. Lengths are in tiles at Meso and
scale with the world.

| World | An island counts from (rows by tiles) | Roads to the guardian, on to the pass, at least | Longest road over the shortest, at most | One key held, at most, of the way | Steps for each row, at most | Back south, in rows, at most |
|---|---|---|---|---|---|---|
| 1 | 3 by 2.5 | 2, 1 | 2.4 | 0.63 | 1.65 | 8 |
| 2 | 3 by 3 | 2, 2 | 4.2 | 0.73 | 1.65 | 8 |
| 3 | 4 by 3 | 3, 3 | 3 | 0.63 | 1.75 | 18 |
| 4 | 3 by 3 | 2, 2 | 2.6 | 0.67 | 1.7 | 5 |
| 5 | 3 by 2.5 | 2, 2 | 3.4 | 0.73 | 1.5 | 4 |
| 6 | 5 by 1.8 | 2, 2 | 3 | 0.73 | 1.5 | 4 |
| 7 | 2.4 by 2.4 | 3, 3 | 4.5 | 0.71 | 2.4 | 20 |
| 8 | 3 by 2.5 | 2, 2 | 3 | 0.71 | 1.65 | 5 |
| 9 | 3 by 2.5 | 2, 2 | 3.6 | 0.73 | 1.65 | 4 |
| 10 | 3 by 2.4 | 2, 2 | 4.5 | 0.83 | 2.4 | 20 |

On the average map the shortest walk has 1.1 to 1.6 steps for each row, the most in the canyon.

**A road that ends in nothing.** This is ground behind a mouth of at most nine tiles, with neither the start nor the pass in it,
that is deeper than three tiles and not wider than it is deep. `closeDeadEnds` closes it down to a bay of two
tiles after a shape is laid, and a map with one is a failure. Without it the canyon has about 2 of them on a map, 10 tiles
deep on average, and the ledges of World 3 have 4 of 11 tiles.

**The guardian in the middle.** Its row lies between 0.43 and 0.57 of the way in all ten worlds at all sizes. To the side it
follows the figure, a tenth of the width on average in most worlds.

What holds for every world is the old set. The clearing of the guardian is the only way across, no other single
tile is, no ground is one tile wide, and both ends lie in a pass that joins the next world.

## Larger maps

The grid of every world is 1.5 times as wide and 1.2 times as long at each of the three world
sizes, meaning 28 by 42 tiles at Nano, 41 by 60 at Meso and 122 by 180 at Macro. The factor stands in
one place, `ROOM` in `data/settings.ts`, and `ROOMY_WORLDS` says which worlds have it. Roads and islands keep their size
in tiles, so a larger map has more of them. The walk below is in seconds without fights, at 0.22 s for each step, on the
shortest way and on roads taken at random. The wilds are for Normal.

| | 27 by 50 tiles | 1.5 by 1.2, as it is |
|---|---|---|
| World 1, Meso | 11 to 13 s, 5.4 wilds | 16 to 20 s, 9.3 wilds |
| World 2, Meso | 10 s, 5.4 wilds | 14 to 18 s, 10.3 wilds |
| World 3, Meso | 13 to 14 s, 5.3 wilds | 15 to 21 s, 9.8 wilds |
| World 4, Meso | 10 to 11 s, 5.4 wilds | 16 to 19 s, 7.5 wilds |
| World 5, Meso | 12 to 14 s, 5.5 wilds | 14 to 21 s, 10.4 wilds |
| World 6, Meso | 11 to 12 s, 5.4 wilds | 14 to 17 s, 10.2 wilds |
| World 7, Meso | 12 to 16 s, 5.3 wilds | 19 to 25 s, 9.0 wilds |
| World 8, Meso | 12 to 13 s, 5.4 wilds | 15 to 20 s, 9.7 wilds |
| World 9, Meso | 11 to 12 s, 5.4 wilds | 15 to 19 s, 11.0 wilds |
| World 10, Meso | 11 to 12 s, 5.3 wilds | 16 to 19 s, 9.5 wilds |
| All ten, Nano | 7 to 10 s, 4.3 to 4.4 wilds | 9 to 17 s, 5.8 to 8.5 wilds |
| All ten, Macro | 30 to 50 s, 15.4 to 16.4 wilds | 42 to 79 s, 23.3 to 32.5 wilds |

With 1.5 by 1.5 the walk at Meso would be 19 to 21 s in World 1, 20 to 26 s in World 3 and 21 to 33 s in World 7, with 12 to 14
wilds.

The width is what a figure needs, since roads lie side by side. The length adds walking and little
else.

## Wild crystals and qumatessence

The number of rolls for a wild grows with the ground, 1.1 to 1.7 for each row (`ROOMY_WORLDS`), and the least
number of wilds and the pickups grow in the same way. So a map has 1.7 to 2 times as many of each, and
1.4 times in World 4, whose floods take much of the ground. The density stays within a quarter of what it is on the smaller
grid, and near the way within two fifths, and `npm run mapgen:check` holds both. On Normal, on the base grid and now:

| | Wilds on a map | To a hundred tiles | Near ten steps of the way | Pickups |
|---|---|---|---|---|
| World 1, Nano | 4.4, 7.5 | 1.67, 1.65 | 0.45, 0.47 | 4.9, 7.4 |
| World 2, Nano | 4.4, 8.5 | 1.66, 1.47 | 0.59, 0.42 | 4.7, 8.7 |
| World 3, Nano | 4.4, 7.6 | 1.59, 1.61 | 0.50, 0.51 | 4.8, 8.0 |
| World 4, Nano | 4.4, 5.8 | 1.58, 1.50 | 0.63, 0.38 | 4.6, 6.0 |
| World 5, Nano | 4.3, 8.4 | 1.60, 1.48 | 0.47, 0.43 | 4.9, 8.8 |
| World 6, Nano | 4.4, 8.4 | 1.63, 1.57 | 0.54, 0.42 | 4.6, 8.6 |
| World 7, Nano | 4.3, 6.6 | 1.95, 1.66 | 0.53, 0.42 | 4.7, 7.5 |
| World 8, Nano | 4.4, 7.6 | 1.71, 1.65 | 0.48, 0.44 | 4.9, 8.1 |
| World 9, Nano | 4.3, 8.5 | 1.58, 1.70 | 0.50, 0.49 | 4.5, 9.0 |
| World 10, Nano | 4.4, 7.6 | 1.67, 1.55 | 0.55, 0.46 | 4.9, 8.1 |
| World 1, Meso | 5.4, 9.3 | 1.03, 0.99 | 0.32, 0.29 | 6.7, 10.9 |
| World 2, Meso | 5.4, 10.3 | 1.04, 0.95 | 0.39, 0.29 | 6.7, 12.6 |
| World 3, Meso | 5.3, 9.8 | 1.19, 1.29 | 0.38, 0.42 | 6.5, 11.6 |
| World 4, Meso | 5.4, 7.5 | 0.86, 0.96 | 0.33, 0.27 | 6.6, 8.5 |
| World 5, Meso | 5.5, 10.4 | 1.00, 0.88 | 0.28, 0.27 | 6.5, 13.2 |
| World 6, Meso | 5.4, 10.2 | 0.98, 1.06 | 0.35, 0.30 | 6.6, 12.5 |
| World 7, Meso | 5.3, 9.0 | 1.11, 1.25 | 0.34, 0.33 | 6.6, 10.5 |
| World 8, Meso | 5.4, 9.7 | 1.05, 1.11 | 0.30, 0.30 | 6.6, 11.8 |
| World 9, Meso | 5.4, 11.0 | 0.98, 1.05 | 0.31, 0.29 | 6.7, 13.0 |
| World 10, Meso | 5.3, 9.5 | 1.01, 0.99 | 0.34, 0.33 | 6.4, 11.4 |
| World 1, Macro | 15.4, 28.2 | 0.33, 0.33 | 0.12, 0.12 | 19.5, 34.6 |
| World 2, Macro | 15.8, 31.8 | 0.35, 0.34 | 0.13, 0.13 | 19.3, 35.1 |
| World 3, Macro | 16.1, 30.8 | 0.51, 0.54 | 0.17, 0.19 | 19.3, 34.7 |
| World 4, Macro | 16.3, 23.3 | 0.27, 0.32 | 0.11, 0.10 | 18.6, 23.4 |
| World 5, Macro | 16.1, 32.2 | 0.33, 0.31 | 0.13, 0.10 | 19.1, 39.0 |
| World 6, Macro | 16.3, 32.1 | 0.34, 0.38 | 0.14, 0.13 | 18.9, 39.5 |
| World 7, Macro | 16.4, 27.5 | 0.37, 0.43 | 0.16, 0.17 | 18.4, 32.2 |
| World 8, Macro | 15.7, 29.6 | 0.36, 0.41 | 0.12, 0.12 | 20.6, 35.1 |
| World 9, Macro | 16.2, 32.5 | 0.34, 0.33 | 0.13, 0.12 | 19.9, 39.6 |
| World 10, Macro | 16.1, 30.9 | 0.35, 0.37 | 0.14, 0.14 | 20.1, 35.6 |

**What it does to the economy.** `npm run balance-sim` counts the fights that a build needs and never the wilds
on the way, so it gives the same table for both grids. With a copy of it that fights the wilds near the way and
takes half of the pickups, a player of the M.Sc. tier has 6598 qumatessence at the end of World 10, against 5345 on the
base grid (23% more). The margins against the rivals change by one round at
most, no rival becomes trivial, and World 10 is won as often as before. No price and no strength is changed.

## What can go wrong

- **A map that never comes out.** After forty rolls, and after two hundred in World 10, the plain corridor stands in,
  and the check fails on a single one. At least half of the rolls come out in every world and size, and one in nine in the
  hardest case of World 10.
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

1. **The size of the maps.** 1.5 times as wide and 1.2 times as long (built, 14 to 25 s of walking at Meso and 8 to 11
   wilds), or 1.5 times both ways (19 to 33 s and 12 to 14 wilds).
2. **World 10.** The borrowed world folded into an exact mirror image (built, since it gets a look of its own), or
   the borrowed world as it is.
3. **World 4.** Two great floods with a road along each shore (built), or
   a branching trunk on the larger grid.
