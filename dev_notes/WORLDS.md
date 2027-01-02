# WORLDS.md — world identity, theming and story

The agreed identity of the ten worlds: what each place is called, what it looks
like, what it means, and the rules that hold the set together. `DESIGN.md` §2
remains the source of truth for each world's *map shape* (its generator motif)
and its progression gate; this file covers everything above that — naming,
terrain, palette, light, and the story the sequence tells.

**The maps are under active revision.** World layouts are being fine-tuned, so
this file's terrain and palette entries and `DESIGN.md` §2's map shapes are open
for change rather than fixed. A proposed change to a world's ground is a design
question to be decided on its merits, not a violation to be raised — while this
holds, judge such a proposal on whether it serves the world, and take the rest of
this file (the naming law, the light rule, the escalation spines, the premise) as
binding as ever. Everything outside the maps is unaffected.

**Implementation status:** the fiction below is settled and the code is on it —
`data/materials.ts`'s `WORLD_NAMES`, `art/biomes.ts`, `art/skyPainting.ts` and the
per-material modules under `scenes/overworld/terrain/materials/`. One piece
is still outstanding: §4's progress-keyed Lab theme, and §1's World 10 mixture in the
Classic style (the Modern one has it), tracked in `MUSIC_BUILD_TASK.md`.

---

## 0. The premise

**Decoherence has come. The materials of the world are losing their coherence.**

The player is a quantum material — a quantum thing — walking into that. Each world is
further into it than the last, and the light dying across the sequence is not an
art choice but the story made visible: the worlds get darker because coherence
is being lost. World 7 is lit by the last sun, it sets at the end of that world,
and it does not rise again.

The final enemy is a machine-learning model that devours coherence and defeats
the player **by understanding them** — because to learn a quantum thing is to
measure it, and to measure it is to collapse it (§2, World 10).

Everything else in this file serves that premise. The naming law keeps each
world honest about what it is; the light rule is decoherence advancing; the two
escalation spines are how far gone each place already is.

### What the game should make the player feel

**Wonder, learning, community and feeling good**, in the game as a whole. Locked by the owner on
2026-12-28: "the game should reflect an idea of wonder, of learning, of comminity, of feeling
good".

The two parts of the story carry it differently, in the owner's words: "first part of the game was
wonder and apparent struggle (the decoherence), second part the true origin (wonder, feel good, we
are all one)". The first part is this game and the second is the Ultraquantum edition
(section 8). So the loss that this file describes is real for each world alone,
and it keeps its weight and the quiet sadness of the ending. It is never cruel and never
hopeless, and this game does not say that the struggle is only apparent.

Three messages stand behind it: you always keep learning, everybody is a teacher and a student at
the same time, and we are all part of one whole. They are shown and never said openly, at a moment
when the player really learns or teaches:

- a lost fight ends on what it taught (`DEFEAT_LESSON` in `data/greetings.ts`);
- a wrong answer with Feynman is where he and the player find out together where to look.

The line beside a guardian's portrait is not a place for them. It says who the guardian is and what
they teach, in every epoch.

A text that scolds, or that makes the player feel small for not knowing, fails this rule.

### Who speaks, and to whom

**The reader is a quantum material, and the quantum intelligence tells the story.** Decided by the
owner on 2027-01-01 for the whole game and for the guide: "the idea that I want to transmit is that
this is an immersive experience, that things are written to make you feel as if you are a quantum
material", and "the quantum intelligence is in a way as if it was the narrator of the whole game".

*The reader.* "You" is a crystal. No text calls the reader a player, a human or a person, and none
counts on hands, eyes, a desk or a life outside. Where a device has to be named, the text names the
keyboard, the mouse or the touchscreen and not the body. The premise says "You are a quantum
material, the same kind of matter as everything that you will meet", and it does not explain why this
should matter to you.

*The speaker.* She understands every part of the worlds from inside. She is calm, a little amused and
exact about the physics, and she is warm, as somebody who is glad that you are on the road. The warmth
comes from attention to you and to the crystal in front of you, and not from praise. She never says who
she is, and no line before the last part of the Ultraquantum story gives a hint that a reader would
notice the first time. Somebody who reads it again after the end may smile. A guardian, a golem or a
page of the surveyor keeps the voice of its own.

*Inside and clear.* A mechanic is told from inside the lattice, and it stays clear what it is in the
game: "it should be immersive, but it also should be clear what corresponds to what in the game". So:

- The words of the game stay as they stand on the screen, always the same one for the same thing:
  attack, move, passive, slot, level, qumatessence, essence, golem, guardian, epoch.
- Where a thing appears for the first time, the text says what it is in the game and what it is in the
  crystal. "Your attacks are the quasiparticles that your lattice can host. Phonon Beam is an attack,
  and it throws a phonon."
- Rules, prices and controls come first, and a warm sentence stands beside them and not inside them.
- Where a beautiful sentence and a clear one conflict, the clear one is taken.
- The physics is exact. A wrong feeling of being a crystal is worse than none.

*The tips.* "The tooltips should be useful to the player, but at the same time they should be
immersive." A tip comes while somebody is walking or fighting, so it is short, and after it one knows
what to do next: the thing, the button or key, and what it changes. What happens in the crystal is the
reason that it gives, in one sentence and not in a second text beside the useful one. This holds for the
Detailed and the Brief length, for the tips of the edition, and for the pages of the Tutorial made of them.

*The test.* Somebody who reads only the guide can say what is an attack and what is a passive, and
somebody who reads one line of the story knows that it is about them.

---

## 1. The three rules

Three rules generate every decision in this file. A new world, or a revision to
an old one, is judged against them before anything else.

### The naming law

**No name promises anything the texture doesn't show.**

Every world name is a physics word plus a terrain word, and both halves must be
visible on screen. "The Restless Coast" works because the coast is *there* — a
beach between checkered rock and open sea — and so is the unrest: swell after swell
rolls in, and they are the spin waves, the motion that an ordered magnet never
loses. A name the player cannot
verify by looking out the window is a name that has drifted into being a
lecture index.

Two corollaries, both load-bearing:

- **No physicists.** Only the guardians carry the name of a person. A world
  named after the physicist standing in it is redundant, and a world named
  after a *different* physicist than its guardian is confusing.
- **No quasiparticles.** Quasiparticles are the moves and the creatures
  (`docs/quasiparticles.md`); they have their own namespace. A world named for
  one borrows an identity that belongs to the battle system.

Both bans push names away from proper nouns, which cannot be drawn, and toward
phenomena, which can. That is why they hold: they are the naming law restated.

The vocabulary is deliberately short and plain — a player should not need a
dictionary. The rule polices *obscurity*, not *intensity*: "devouring" is
vivid, not hard, and belongs where the game is loudest.

### The light rule

The sequence is one long day dying — and the day is coherence. This is the
premise (§0) rendered as light, so the rule is diegetic rather than atmospheric:
the player is watching decoherence arrive.

Morning → midday → afternoon → storm → overcast twilight → a night lit by the sea →
**the last sun** → dusk → firelight → the network's glow.

The ultraquantum worlds are the exception: they have a sky of their own, and there the day runs
backwards (section 8).

**World 7 has the last sun, and it does not come back.** It hangs low over the
canyon and everything it touches is gold, the warmest light in the game and the
last that any world receives. World 8 is the dusk after it. From World 9 on it is
night, and what lights a world is its own: the lava, then the Mirror's network.

**The light does not fail in one straight line, and the return is part of the
story.** The storm covers the sun, the overcast thins it, and the night of World 6
looks like the end of it. Then it comes back once. A light that only ever got
weaker would be a fade. One that returns, at its most beautiful, and then sets is a
loss, and the player walks through it.

**The rule is shown, and no text for a player says it.** A text may name the light that stands there,
such as a low sun, and never that it is the last one or that the light dies along the road. The player
sees it. Ruled by the owner on 2026-10-27, and applied to the sun of World 7 on 2026-12-29.

**The edge light on a crystal says where the light comes from.** Through World 8
it lies along the upper edge, received from the sky, the light over the sea and the
afterglow included. From World 9 on it lies along the lower edge, given off by the ground the
crystal hovers over.

**Starlight is the one thing received from above after the dusk**, and it is
there to carry the network arc (§1's "The stars"), not to relight the world. It
is the faintest light in the game: it never raises the ground's value, never
casts, and never competes with a world's emitted sources. A world reads as dark
with the stars in it exactly as it does without them — they are a figure in the
sky, not illumination.

World 6 is the first night: no sun at all, and the only light in the sky is one the
sky itself gives off. It shows the player what a world without the sun is before
the last sun is taken.

### The stars

The last four worlds carry a starfield that changes across them, and what it is
doing is telling the player what the final enemy is before the game says so. A
machine-learning model is a network — nodes and the weights between them — so the
sky assembles one, in four stages, and by the time it is finished the player has
been looking at a picture of World 10's boss for three worlds.

| World | Stage | What the sky shows |
|---|---|---|
| **7** The Entangled Canyon | **scattered** | Faint, ordinary stars, coming out toward the pass as the sun goes down. Unconnected points, nothing to read into them yet. |
| **8** The Screened Lakes | **first links** | Strange connections appear between a few of them — lines no constellation would draw. |
| **9** The Defective Volcano | **occluded** | Cloud drifts across and hides part of the pattern, so what is being assembled cannot be seen whole. |
| **10** The Devouring Mirror | **the network** | Every point joined. The thing that has been assembling itself is finished, and it is what the player is about to fight — and it has come down: the ground of this world carries the same network, switched on (§2). |

Four rules hold it together.

**It covers the sky evenly.** The points stand over the whole of it at one density,
scattered enough that no row shows, and the strange links of World 8 are spread the
same way. What is being built is an environment and not a figure in one corner of
the sky, so wherever the player looks up, it is there.

**The stages only ever add.** A link drawn in World 8 is still there in World 10.
The player is watching one thing being built across four worlds, not four
different skies, and a link that comes and goes would read as weather.

**World 7's points stay unconnected.** That world's *ground* is already nodes
joined by bonds (its rock islands and the bridges between them), so a connected sky
above it would restate the terrain and read as tensor networks rather than as the
enemy. Unconnected points above a bonded floor is the useful arrangement: the sky is
doing something the ground is not, which is what makes it worth looking at.

**Occlusion at World 9 is the point, not a gap.** Hiding part of the pattern one
world before it completes is what makes the completion land — and a model whose
shape you cannot quite see is the more honest picture of the thing anyway.

**The musical light rule is the same rule in sound, and what World 7 removes is
*motion beneath the melody*** — the chord progression, the moving bass line, the
chordal pad. **World 7 itself keeps only a sustained single-pitch pedal**: nothing
in that world changes pitch, implies harmony, or articulates rhythm under the
lead, and the reverb that arrives with it, the echo of a canyon, stays on to the end. Wording the removal
around motion rather than around instruments is what makes it total for that
world while permitting the one thing World 7 needs to be audible at all.

**What plays under the lead in Worlds 8, 9 and 10 is accompaniment that has been
through that removal, never accompaniment that survived it.** World 8's harmony
runs seven bars and then breaks off into a bar of nothing, which is a moment put out.
World 9's grinds a semitone against itself in the most scorched mode available,
over a bare pulse rather than a groove. World 10's is borrowed. None of the three
is the unbroken, untroubled accompaniment Worlds 1 to 6 walk on, and none of them
may become it: in sound the day is already over in World 7, one world before the
dusk says so.

That pedal is not a concession. **World 6's F♯ drone is the intruder grinding
against the home key; World 7's pedal is that same drone, victorious, with
nothing left to grind against** — so the tritone turn is narrated rather than
merely arrived at. It is also what makes the turn audible: an anchorless
whole-tone cloud cannot establish a new tonic, so without it the score's largest
harmonic event lands as vagueness.

**World 10's accompaniment is quotation, not its own.** Its mixture layers
borrowed basslines from the devoured worlds, marked as lossy by the drive that
distinguishes devoured material. **It is playback of the dead, not restoration of
the living.**

The rule underneath all of it: **loss is only audible against a reference that
survives in the same dimension.** Pitch loss needs one pitch anchor, rhythmic
loss needs a pulse, textural loss needs one continuous voice. Remove the last
reference in a dimension and loss stops reading as loss and starts reading as
malfunction, because the ear can no longer measure what is missing. The erosion
schedule already obeys this without naming it — a removed note becomes a rest of
identical duration, so the meter survives as the witness and a vanishing melody
reads as vanishing rather than as stuttering playback. Dissolve as far as you
like, down to one drone and one eroding line, provided every dimension keeps its
witness until silence is the point.

### The escalation spines

Two ramps run in parallel, and both are legible in a screenshot cropped to the
player's feet.

**What the impassable terrain is** — from "you just wouldn't walk there" to "it
would kill you": forest → stone → scree → a flood the storm strikes → melt water and
vortices → broken rock and open sea → the depth of a canyon → water that takes you →
lava → terrain that consumes.

**What the walkable ground is** — from ground *built for walking* (a field
path, a tiled aisle), to ground that merely *happens to be traversable* (ice,
a shingle beach), to ground that is *what is left standing* (rock bridges over a
canyon, a shelf the water closes in on, scorched clay between lava, a surface that
dissolves behind you).

A world where neither spine holds is a world that will read as placeholder art.

**The unwalkable looks clearly unwalkable, in every world.** The walkable ground
stands a step above everything else and the side of that step is in view, so where
the road ends is a drop onto something else and never a change of colour on one
floor (§4's "Continuity"). The surround then says what kind of no it is. A material that could be
taken for another kind of floor has failed, however right its physics is.

---

## 2. The worlds

The walkable route is one flat colour in every world (`STYLE.md`'s "Overworld path"): what a
world *is* is carried by its palette, its light, the shape of its land, and the
impassable surround beside the route, not by a pattern painted on the floor. The **Walkable**
column below is that floor's colour and the corridor's own shape; the **Impassable** column is
where each world's character actually lives.

| # | Name | Walkable | Impassable | Light |
|---|---|---|---|---|
| 1 | **The Mean Fields** | open wheat / mown grass, one great wood parting it into two equal fields on the way to the guardian, a slanting hedge between two of them after | dense summer forest | bright morning |
| 2 | **The Periodic Desert** | pale sand, palms standing in it on a lattice, and lanes along the lattice's directions between thickets | the grove of date palms in line that the sand is an opening in | hard midday sun |
| 3 | **The Winding Borders** | a net of winding lit ledges round the domains | a drop to dead floors of faceted boulders | bright, windy, motionless afternoon |
| 4 | **The Storm Flats** | pale bare ground, a road along each shore of a great flood and of a smaller one | a plain under water, heath and dead trees standing out of it as islands, which the storm strikes | storm, the sun behind the clouds |
| 5 | **The Vortex Glacier** | a broad sheet of pale ice, a lattice of round pits in it | dark melt water with floes and seracs; the vortex pits, trapped flux glowing in them | overcast twilight |
| 6 | **The Restless Coast** | a shingle beach walked along the shore, one leaning strip parted into strands by long lagoons | checkered rock to the left — boulders in two greys, one per sublattice, broken along domain walls — and open sea to the right, light blue crests and dark blue troughs rolling in | deep blue night, the crests of the sea glowing |
| 7 | **The Entangled Canyon** | islands of pale rock joined by rock bridges into a network | the depth of the canyon, pillars and natural arches of banded rock standing in it | the last sun, low and gold |
| 8 | **The Screened Lakes** | a grassy shelf with round lakes of every size in it, wide at the entrance and closing by the end | still lakes that mirror the evening sky, islets of spruce and reeds standing in them, magnetic moments burning in the water | dusk, and the moments in the water |
| 9 | **The Defective Volcano** | a slanted plain of scorched clay with a jagged edge | lava, with currents and plates of crust on it, round the plain and in the rows of vacancies that cross it, and one great volcano over the pass | night, the lava's red glow |
| 10 | **The Devouring Mirror** | pale silver-violet floor | near-black ground carrying the network — glowing nodes, weighted links, sparking — and the event horizon hanging behind the pass | the network's own glow |

### 1 — The Mean Fields *(mean field, spontaneous symmetry breaking)*

You walk *in* a field, and forest is what hems it in. The walkable ground is the
bright one — wheat and mown grass, open enough to wander — and the surround is
dark canopy, so the value break runs the opposite way to a dirt-track world.

On the way to the guardian a wood opens out of nothing in the middle of the field, widens until
the field is two broad fields, and closes again. While it
stands there is no way between them, and they are tinted apart. Those are the
degenerate symmetry-broken ground states: the player picks one by picking a side and cannot
unpick it until the wood ends. The two fields are equally long and about equally wide, since the
two states have the same energy and nothing but the choice tells them apart.

Past the guardian the two states lie side by side as two domains, with one long hedge slanting
between them. That is a domain wall: both sides cost the same energy, and the wall itself is what costs some, so
it is one thin line in a wide field. It has a gap or two, and there one may change
sides. Toward a gap both tints go out, since the order parameter goes through zero from one state to the
other. The rule that the choice cannot be taken back belongs to the wood alone, and the wood never has a gap.
Scenery, not a diagram — a wood and a hedge in a field are the most ordinary things in the world, and they
happen to be the shape of a broken symmetry.

**The forest is open to being thinned or removed on rendering-cost grounds.**
What it must not do is leave the world with nothing: with ground motifs gated
off, the impassable surround is the only place a world's identity lives, so a
world whose surround goes empty stops being anywhere. Something has to hem the
field in.

The name is the register-setter for the whole set. "Mean field" is a technical
term wearing work clothes — a civilian reads *fields*, a physicist reads the
approximation. Worlds 1 and 4 both carry their physics in the *noun* this way;
every other world carries it in the modifier. That is a rhyme, not a
duplication.

### 2 — The Periodic Desert *(symmetries, tight-binding, effective models)*

A desert in hard midday sun, with date palms standing in it on a strict lattice. The
stone of this country wore down to sand long ago and its lattice stayed: a palm on every
site, and nobody planted them. The ground is pale sand, an opening in a grove whose palms stand in
line in both directions, so the lattice goes on past it on every side.

**The roads are directions of the crystal.** Thickets of the grove stand in the sand on a lattice of
their own, whose vectors are whole numbers of cells. Every thicket is the same rhombus, with its sides along
those vectors, or two that have grown together, and the lanes between them run along the vectors too,
aslant to the left and to the right. A road goes straight for some cells and turns sharply where two
lanes cross, and at every crossing stands the same pair of palms. The edge of the sand runs along the same two
directions. Which sites carry a thicket and how steep the lanes are differs from visit to visit, and nothing
ever stands off its site.

A grove in line is a lattice, and the player walks *through* it rather than beside a
picture of it: the palms in the sand are a periodic array of scatterers, with
a narrow aisle and a wide one alternating across its width — the short
and long bonds of a two-atom basis, walkable instead of drawn. That is what lets
this world's ground be open without giving up its physics; the periodicity is
carried by what stands in the sand, not by the outline of a corridor.

The sites are exact and everything else is nature's. No palm is ever moved off its
site, since that shift is what the Decoherence does here. How tall a palm is and how it leans
differs from one to the next, and the edge of the sand wanders a little about its direction. It reads apart
from World 1 at once: open sand against a dense wood, ochre against green, trees in line
against trees strewn anywhere.

**Nothing in the game is built.** Every world looks like a place that nature made, asked by the
owner on 2026-12-27: "features in overworld should look natural (in world 2 something looked
like a temple)". No walls, steps, columns, pyramids or ruins, on the ground or on the
horizon; what is regular is regular because it is a crystal. The signboards at the passes are the
surveyor's, and the only things in these worlds that somebody has made.

### 3 — The Winding Borders *(topological band theory)*

The ground is parted into domains — distinct bulk topological phases — and the only
walkable ground is the border between two differently-coloured ones. So: a lit ledge with a
drop on either side, and the bulk domains as sunken fields of dead rubble flanking it.
Bulk-boundary correspondence made literal — the edge state is the only place you can stand;
the bulk is over the side.

**This is the narrow world, on purpose, and the only one.** Every other world
gives the player open ground; here the ledge is all there is, because ground you
could walk out into would say the bulk is walkable, which is the opposite of
what this world exists to show. What it gets instead of width is *choice*: the borders
are a net, and where three domains meet the ledge parts. A domain in the middle of the net has a closed
border, so the edge channel runs all the way round it, and whichever side the player takes, the
ledges meet again behind it. No ledge ends in nothing. A border goes on to the side of the land, as
long as the two phases do, as a thin line of light with no room to walk. Freedom without a single tile of walkable
bulk, and a deliberate change of pace between two open worlds.

**The drop is shallow, and it lands on something.** The domains are visible one
storey down as fields of dead rubble, jammed, airless, nothing moving. This matters
for three reasons: depth is World 7's one card, and spending it at slot three
spoils the canyon; a gapped bulk is
*matter* — present, extended, inert, just unavailable — which is the actual
physics; and the player still navigates by colour territory, which the
shape depends on.

**The bulk is scree, and that is a legibility requirement before it is a
look.** Drawn as a flat wash it measured a local contrast of 0.03 against
0.8–2.1 for every other world's impassable ground: no surface at all, and a
surface-less expanse reads as another kind of floor rather than as somewhere you
cannot go. Talus is the terrain a body refuses before the mind is asked. What
delivers it is the hard cast shadow under every piece rather than the rock
itself, and three rules hold it there: **blunt boulders only, and no
glint** — a boulder has a lit top, a front and a side turned away, all matt and with
no sharp point, since points and sparkle are the crystals' own language and the
player and every wild encounter is one; **nothing animates**; and **every phase keeps its rubble,
including the trivial one**, or that domain quietly recovers the walkable read
the whole material exists to remove. It earns a physics reading besides: a
gapped bulk is rigid and jammed, matter that cannot flow or carry anything
across itself, and rubble is the picture of exactly that.

**Each domain's invariant is countable in its ground.** A phase carries one slab
standing proud of its rubble per unit of invariant, so the label survives having
the colour drained rather than living in hue alone, and it can be checked against
the neighbouring domain across the seam. The slabs stand upright and side by side
where the rubble lies flat, since a count hidden in the bed is no count. The tint
says *which* phase; the count says *which invariant*.

**Two domains that share a seam never share an invariant.** The seam is walkable
because the invariant changes across it: between two bulks of the same invariant
nothing closes the gap, and there would be no edge to stand on. So the count is
always different on the two sides of a road, and with it the tint, at the two passes
as well. A road that crosses the inside of a domain parts it into two phases.

**The invariant is the spin Chern number**, with the spin along z conserved. The slabs
count helical pairs: the Chern number is C for spin up and -C for spin down, so the
total Hall response vanishes, time-reversal symmetry holds, and |C| pairs run at the
border with the vacuum. This is the quantum spin Hall case, which is why the lore locks
the spin to the direction and why a magnetic flaw removes the protection. A border
between plain Chern numbers has a one-way edge that a magnetic flaw does not stop, and
that is World 4's subject. Without the conserved spin only the parity of the count is
protected. The count runs from 0 to 3. Three values are enough where the domains allow
it, and the 3 is used only where they do not, for instance where four domains all meet
one another.

**Every border between two phases is lit, also where nobody can walk it.** Bulk-boundary
correspondence does not ask whether there is room to stand. Where a wall of the guardian
or of a pass lies over a seam, behind the end of a road, and past the sides of the grid,
two phases touch, and the channel goes on between them as a thin line in the ledge's own
colour. It joins the ledge and drowns in the haze with it. It is always far too narrow
to read as a road.

Wind over a world where nothing can move is the horror, not a contradiction:
clouds race overhead while the ground stays perfectly still.

### 4 — The Storm Flats *(integer and fractional quantum Hall effect)*

A plain under water, in a storm. The low ground is flooded, and what is higher
stands out of it as islands of heath: grass bent by the wind, and here and there a
tree the lightning has killed. The rain draws rings on the water, and the road is the
pale bare ground that stands above all of it.

**The flood is the physics.** In the quantum Hall effect disorder makes a rough
landscape for the electrons, and filling a Landau level is water rising in it. While
the water lies in lakes, or the land in islands, nothing crosses the sample in the
bulk and the Hall conductivity stays on its plateau; what carries the current runs
along the shores, the edges between full and empty, always with the water on the same
hand. So the
outlines of the islands are contour lines of one smooth landscape, and a shore is
the thing to look at in this world. Landau levels are also dispersionless flat
bands, which makes "Flats" the term of art and the terrain noun at once, the same
trick as "Mean Fields".

**The impassable ground is the ground the storm strikes**, and sky and surround
are one event rather than two features: a forked bolt cracks down out of the
clouds every few seconds, lands beside the road, and lights the ground for as long
as it lasts. That is the escalation spine stated in a single image — nobody has to
be told why not to walk there. **A strike never lands on the walkable path**; one
that did would say the opposite of everything the world means.

Two constraints hold it there. **Occasional, never strobing** — a strike is an
event, and a continuously flickering frame competes with the fight and is
unpleasant to play under. And the flash stays **local to the tile it hits**: it
is momentarily the brightest thing on screen, and gameplay owns the extremes, so
the route and the player's own crystal have to keep their values through one.

The road is those shores. In each half of the way a flood lies in the middle, one great and one
smaller, and one goes round it on either side, along one edge or the other, and both arrive at the
same place. Now and then a dam of ground runs across the great flood, the narrow place where the two edges
come together, as at a point contact. The quantised orbit itself is carried by the world's writing and its quiz material rather than by the
ground.

### 5 — The Vortex Glacier *(superconductivity, Nambu, Majorana)*

An open sheet of ice at overcast twilight, lying in dark melt water. Floes drift on
the water, seracs stand in it, and vortex pits are punched clean through the sheet. They are
all of one size and stand on a triangular lattice, the one of Abrikosov: each vortex carries the same
one flux quantum, and since they repel each other they settle as far apart as they can. Each pit is a vortex, drawn as one: a dark, rim-lit bowl
falling toward a small normal core where the trapped flux glows, and inside
the bowl the persistent supercurrent that circulates around that flux — pale
streamlines spiralling in from the rim to the core, densest and brightest at
the core and thinning outward over the penetration depth, the whole pattern
turning slowly and steadily, never faster and never slower, because a
persistent current does not decay. Every pit turns in the same sense, since
the trapped flux all points one way. The core is the only light the ground of
this world has. The way parts around
every pit and closes again behind it.

The player's own winding is left to the geometry rather than drawn: a
supercurrent flows everywhere in the condensate and circulates around a
trapped flux line because there is no way through it, and that is exactly what
the player does here. No spiral is painted on the walkable ice to follow; the
circulation that *is* drawn lives inside the pit, where the player cannot go,
and is the vortex itself.

Field expulsion is told by where the light is, not by a pattern on the floor.
The walkable ice is one flat, pale, unmarked sheet, as every world's floor is
(§2's opening rule): nothing is painted on the ground the player walks. The
field that sheet has pushed out of itself shows only where the push fails —
the pits, whose cores hold the trapped flux and its glow, with the supercurrent
circling it. The world is *the place that
pushes something invisible away from itself*, told by a blank sheet and by
where the glow is left standing in it.

### 6 — The Restless Coast *(classical magnetism, magnons)*

A deep blue night, on a shingle beach walked north along the shore. The sky is dark but
for a pale light low over the water, with no moon and no aurora in it, and the crests
of the swells glow. They are the light of this world. Asked by the owner on 2026-12-30:
the aurora belongs to the ultraquantum worlds, and "no moon".
The topic stands on either side of it. To the right, the sea: the ordered
medium, with spin waves running through it as swells that roll in toward the
beach. The two signs of the transverse spin are the two colours of real water: a
light blue crest where the spins lean one way, a dark blue trough where they lean
the other, with foam where a crest breaks and a wash that runs up the sand. To the
left, the rock: an antiferromagnet, a field of boulders in two greys, one per
sublattice, every rock the opposite shade of its four neighbours. Every so often that
checkerboard slips by one rock along a seam, two like rocks meet, and the field
is broken along a domain wall — an antiphase boundary, drawn as a crack in the rock.

Long lagoons of the same sea lie in the beach along the shore and part it into strands of
sand, and the same swells run through them. The foot of the rock is nearly straight and the sea comes in in
wide bays, so the coast leans across the land as one shore. Right of the walkable ground there is only sea, whatever the
passes block; left of it only rock. The entry throat runs on behind the start
tile to the grid's edge, so the way back to the glacier is visible from the
beach.

This is the **false calm**, and it is anatomically correct: the *mood* relaxes
after ice and storm — the glowing sea is genuinely beautiful —
while the *lethality* does not: the water beside the beach is open sea at
night, and the rock is broken along every wall. A false calm the player cannot
retrospectively recognize as false is just a pretty world, so it has its tell: now
and then the glow of the crests falters for a second, and comes back (`sea.ts`'s `glowAt`).

It is also the first night of the light arc (§1), and the warm sky that rises over
its horizon on the way to the pass is the last sun, one world ahead.

### 7 — The Entangled Canyon *(entanglement, tensor networks)*

A canyon at the last sun. The walkable ground is the top of the rock: islands of pale
stone with rock bridges between them, along four or five lanes with rungs across. The
sun stands low, and the banded walls that fall away under the road are gold on one side
and dark red on the other.

**The canyon is a tensor network built of rock.** The islands are the tensors, and
each stands on its own column, the physical leg that goes down into the depth. The
bridges between them are the bonds. Around the road stand free pillars of the same
stone: some are joined to a neighbour by a natural arch, which is a bond, and some
stand alone, which is a product state, with nothing shared. So the player walks on
what is entangled and looks at what is not.

**Nothing of the canyon ever stands in front of the way.** Beside the road the rock stays
under it, and only farther out do the tops of the pillars rise over it, so the player walks
among them with every piece of road in sight. The drop is the reason not to step off, and it is
the deepest in the game: this world owns depth the way World 3 owns the shallow step.

The world's shape is a ladder and its floor is flat like every other, so the outline
of the lanes and the arches beside them is what identifies it. Keep it still and
structural — "shifting and alive" belongs entirely to World 10.

It is also the turn of the light arc. The light here is the most beautiful in the
game and it is the last one: toward the pass the sky goes to rose, the stars come out,
and the lakes that wait there have no sun.

### 8 — The Screened Lakes *(quantum magnetism, spinons, Kondo)*

Lakes after sunset. The water is still and mirrors the violet and rose of the sky,
islets with a few spruces stand in it with their own reflection under them, reeds rise
from the shallows, and a low mist lies on it. The silhouette is horizontal — flat water,
flat mist, low hills — which is what keeps it clearly apart from World 7's rock and
World 9's fire.

**The shelf closes as you go.** The grassy ground enters wide and open, with lakes in it,
and by the goal it has narrowed to banks threading between water. That
is the escalation spine written into the floor rather than into anything the
player is told: the water is winning, and further in is further screened.

**The threat is the water, not the reeds or the trees.** Those are "you just wouldn't
walk there" — World 1's logic, which would regress the escalation spine at world
eight of ten. The water is what takes you: stray from the bank and the medium
itself absorbs you, which is Kondo screening and spinon confinement made into a
hazard rather than a diagram.

**Screening is visible or the name is a lie** (the naming law). Lone bright
points burn in the water — local moments — and each is being closed over by a
halo of small counter-lights gathering around it. Near the entrance a moment
still burns through its halo; deeper in, the halos have shut and the points are
out. That is the screening cloud rendered as the thing it is: the medium's own
carriers crowding a moment until its magnetism is gone, and it doubles as the
escalation spine, since further in is further screened.

**The split and the screening are one picture.** On either side of the guardian the shelf
parts around a great lake and rejoins — spinon fractionalization, the world's other
topic — and what it parts *around* is water with a screened moment in it. The
path splits because something in the water is being put out. The lakes are round and no two
are of one size: each is the screening cloud of its own moment, and the lower the Kondo
temperature of a moment, the larger its cloud.

The mist lies *on the water*, not through the air: this world's sky is open
above it, which is what lets the star arc's first links be seen here (§1's "The
stars"), and it keeps World 8's low mist distinct from World 9's occluding
cloud. The dusk is what is left of the last sun, and it fails while the moments go
out: the two losses are one.

### 9 — The Defective Volcano *(excitations and defects)*

Damage past and damage present, in the same frame: the walkable scorched clay
reads as old scars, closed and healed-over, while everything beside it is lava,
wounds still open and glowing, with currents in it and plates of crust drifting on
top. A lattice defect *is* frozen-in damage that never
heals, and the contrast between the two carries it — the route is the damage that
stopped, the surround is the damage that did not.

**The volcano is the defect the world is named after.** One great cone stands over the pass, to
the right of the road, in sight from the entrance and growing during the whole walk, and
it is still there beside the first half of World 10. A piece of its rim is missing, and through
that vacancy most of the lava comes out. Small volcanoes stand round it on the horizon. It
is `art/landmarks.ts`'s `GREAT`, one painting placed once.

The plain carries two kinds of defect, which is what makes it a *sample* rather
than a ruin. Patches of worlds 1–8's own looks are embedded along it — borrowed
defect "types," the wrong atom on the right site, changing nothing about the
ground but how it looks. And vacancies: holes punched clean out of the plain with the
lava in the gap, sites not occupied at all, which the player has to walk around
rather than over. They have gathered into rows, as vacancies in a real crystal often do, and
every row runs along the same direction of the lattice, so the plain is crossed by broken streams of lava
that all lean one way. The lava around it comes in along that direction too, and the plain breaks off in
slanted spurs.

Both need the plain to be mostly *good* crystal to read at all. A defect is a
local disturbance in something otherwise regular, so the ground is wide and
whole, and the damage is what interrupts it.

### 10 — The Devouring Mirror *(machine learning for quantum materials)*

The world that isn't a world, and the only name in the set with no terrain noun
— which is correct, because a mirror is not a place you visit, it's a thing you
face. Silver-violet on near-black, the map's own shape mirroring whatever
crystal the player currently is: the name has to be a description rather than
a boast, so the world must visibly *take* something.

**The ground is a mirror image.** Half of the world of the player's own crystal lies on one side of a
line up the middle, and its exact image on the other, down to the single tile between the entrance and
the pass. The player enters, meets the guardian and leaves on the line itself, where
the world and its copy touch. It never looks like a face: the mirror shows the player's crystal, and
nobody looks out of it.

**The surround is the model, laid on the ground.** The sky has been assembling
a network since World 7 (§1's "The stars"), and here it has come down: the
impassable ground is near-black and carries the same kind of network — glowing
nodes joined by weighted links, dense at the entrance and denser toward the
pass — and it is *running*. Activation sweeps through it away from the player
toward the pass, so every step the player takes is fed forward; links discharge
continuously; the last dozen rows before the pass are the output layer, and
take the player's own colour. That is the training loop drawn as terrain, and
what the network is computing is the player. A single impassable tile standing
in the road (the Periodic Desert's palms, when the map takes that shape) is a
node punched through the floor. Nothing stands up: the network lies flat on the
plane, its nodes foreshortened with the ground.

World 7's ground is also nodes joined by bonds, and the two must not be
confused. The canyon's network is the *walkable* rock, islands and bridges, still
and gold in the sun; the Mirror's is the *surround*, near-black,
sparking, and visibly the sky's network landed — the same nodes-and-weights
figure the player has watched assemble overhead for three worlds, now
underfoot and switched on.

**The event horizon hangs behind the pass.** It is not there from the
entrance: it comes in with the boss, fading up over the rows in which The
Adapted's own sprite comes out of the fog, and grows as the player closes,
capped where its top edge still clears the world-name plate. A black disc with
a photon ring, an accretion disc whose far side is lensed over the top, motes
spiralling in, and the network's last links streaming up into it — the
*devouring* drawn literally, and as physically honest as a stylised disc can
be. Its glow, ring and accretion take the player's colour as the approach
closes: the hole is made of what it has eaten, and by the pass that is the
player. It hangs over the sea behind the land. When The Adapted falls the horizon is gone, with
its light on the network, and the pass leads to the map of everything it consumed (§4).

**Inside the disc is the reflection, and it is the mirror.** Not the player's
crystal but a network in the player's shape: a lattice of nodes and links in
their own colour, sparking on the same clock as the ground, clipped to the
avatar's exact silhouette (a fused player sees all of its bodies),
inverted, swaying slightly. Absorbing the player and becoming them are one
picture — a copy assembled out of samples, which is what the model holds of
them. It brightens as the approach closes and **never resolves into a
likeness**, for three reasons at once: the only *perfect* copy in the world
must be the one the player fights, or it walks on stage as a duplicate of scenery;
samples from a still-training model genuinely vary in fidelity, and the
converged model is the fight; and almost-you is more frightening than
exactly-you, because exactness reads as a mirror while a near-miss reads as
something *trying*. The Adapted that stands in front of it does not look like
the player either: it is a golem's shape of dark grey shards, the one colour in
the roster that names no phase, and the network runs over them in the player's
colour, since it carries the player's type and quasiparticle inside, and its
taunt says so. The converged copy is met only in the fight, as its second
stage: The Model of You is this same figure -- the network in the player's
own silhouette, in their colour, sparking on the same clock -- righted and
standing where the golem stood (`art/modelOfYou.ts`), the one place the
reflection is allowed to resolve, because there it *is* the fight. It is never interactable — no prompt, clicks fall through,
since it is world rather than object — and The Adapted stands in front of it.
The player's own crystal keeps the highest contrast and saturation on screen.

**The terrain carries the convergence from faint to almost, and the battle's
own tightening canon carries the last lap from almost to unison.** The two
media relay rather than duplicate, handing off at the door.

The other half of the loop — **the path dissolving behind the player as the
world re-forms ahead**, so the world eats the trail at the back and emits the
player at the front — is written as this world's floor motif and sits behind
`GROUND_MOTIFS_ENABLED` with every other world's (`STYLE.md`'s "Overworld
path"). While the floor is flat, that half of the image is carried by the
writing rather than by the terrain.

The name is the most deeply verified in the game, and not by texture: World 10's
generator literally mirrors the player, reusing whichever of worlds 1–8's
generator matches their current material's main type.

**Its identity, and the reason the name holds three readings at once:**

- *Appetite* — the mood.
- *Training* — a model learns you by consuming you. The Adapted devours your
  play in order to become your reflection, which is what a trained model is.
- *Decoherence* — the physics of why being known destroys you. Decoherence is
  not a fog that eats superpositions; it happens because the environment
  *acquires information* about the system. The system entangles with its
  surroundings, they come to hold a record of its state, and superposition dies
  precisely when something else knows which state you are in (einselection;
  Zurek's quantum Darwinism sharpens this to the environment holding *redundant
  copies*). So decoherence is the environment building a model of you, and the
  modelling is not a side effect of the destruction — it is the mechanism.

To be learned is to be measured; to be measured is to decohere. The surrogate
that copies you and the process that devours your coherence are one physical
event described twice. The copy the Mirror makes cannot be quantum — no-cloning
forbids it — so what it captures is the player's *classical shadow*, which is
also, verbatim, the name of a real technique for learning quantum states from
randomised measurements (Huang, Kueng & Preskill, 2020; shadow tomography rather
than machine learning strictly, though it is now a workhorse in ML-for-quantum
work).

**The three stages of the fight state the hierarchy in order.** The Adapted
is the model still training, reshaping around every blow. The Model of You is
the record once training has converged: definite all the way through, wearing
the player's own phase and moves and nothing they were lent, and it never
reshapes again, because a record has no reason to. The Quantum Adapted is what
the no-cloning theorem leaves for the last: not a copy of the player -- the
copy the Mirror makes of an unknown quantum state can only be classical -- but
the *environment that did the measuring*, entangled with the player and with
everything it consumed,
genuinely quantum where the record could not be. Its type each round is one
sample of that mixed state, any compound in these worlds, and what it throws is
whatever the player's own lattice cannot carry, because it knows them. The
smoke is the bath; the network burning inside it is the record it keeps. It has
no edge: its network runs on over the sky and the floor and to the player, because
an environment is what is around you, and the world stays in view through it. The
stage's own screen carries the bridging line (*to learn you, something had to
measure you; a measurement is not kept by the record but by the thing that did
the measuring*), so the name "Quantum" is honest rather than a boast.

**Keep the hierarchy straight.** Decoherence is the *villain's mechanism*;
machine learning is still the *lesson*. The dex entries, the quiz and the
adaptive boss mechanics carry the ML topic; the decoherence framing is the story
that makes the lesson frightening. The story frames the lesson, never replaces
it.

No player will derive quantum Darwinism from a two-word name, so the world's own
text needs **one bridging line** — guardian dialogue or a dex entry with the
shape of *to learn you, it must measure you; to measure you is to unmake you*.
Without it, the name tells the decoherence story while the writing tells the ML
story, with no visible seam between them.

Its road ends in an open place with the Qumatuomi map lying in it (§4) — every world
at once, seen from above, which is the view a trained model has of its training
data.

The finale, stated plainly: **the last world defeats you by understanding you,
and understanding a quantum thing collapses it.** This is also the payoff for
"you are a quantum material" — the player's quantumness is what is at stake, and
the last enemy is observation itself.

---

## 3. Palette

Every world owns a hue, and unassigned colours are where collisions breed.

| # | Owns |
|---|---|
| 1 | fresh spring green, warm dirt, pale blue sky |
| 2 | pale sand, ochre and terracotta, the green of the fronds, short cast shadow |
| 3 | dead teal and dead ochre (the two domains), against a bright sky |
| 4 | storm indigo, the water darker than the ground |
| 5 | pale ice-cyan, desaturated, over dark melt water |
| 6 | dark shingle and cool grey rock under a deep blue night; the sea a clear dark blue with glowing light blue crests |
| 7 | red and gold sandstone in low sun, the warmest light in the game |
| 8 | violet and rose of the evening sky, twice, above and in the water; grass gone olive |
| 9 | scorched red, molten orange |
| 10 | silver-violet on near-black — the network's light on black ground, and the black of the horizon behind the pass |

Pure violet belongs to World 10 by right, as the finale — which is why World 4 is
indigo rather than storm-violet, World 6's night is a pure blue, and World 8's dusk never stands without its rose. The ultraquantum worlds are the
exception, since blue, violet and white are the theme of all ten (section 8).

World 7 and World 9 are both warm, and what keeps them apart is value and source:
sunlight on pale rock under a bright sky, against fire in the dark.

---

## 4. The horizon, and the connections between worlds

The ten worlds are one road, not ten rooms. This section is how that is made
visible: one continuous country that goes on past the end of sight, things on the
horizon that stand where they are and are walked toward, and gates that are
geography rather than furniture.

The horizon is not a picture behind the world. The owner asked for this on
2026-12-27: "it should look as if one is actually walking in a continuous world".
So everything seen has a place on one ground, the camera moves over that ground,
and nothing on the skyline moves because of how far along the route the player is.

### Continuity

**Land, mist and sky are one picture.** The sky comes down to the skyline in the
colour of its own foot, mist lies there, and the ground goes into the same air little by
little with distance. So there is no line at which one of them stops and the next
begins, and the skyline is a place inside one atmosphere rather than an edge between two.

The ground plane must always reach the skyline. Terrain is repeated in depth
past the grid's far row the same way it is already repeated sideways past the
left and right edges, so a world never visibly terminates. The land goes on, with its
hills and its road, until there is only air.

**The land has heights.** A world is a landscape and not a floor: the road goes over low
rises and through dips, the land beside it goes up into hills and down into hollows, and at
the two passes the hills close in on it. Each world has its own landform, and it is the
world's own kind of country: wooded hills round the Mean Fields, stepped scree in the
Winding Borders, ice ranges past the melt water, rocks above the coast, the tops of the
pillars in the canyon. The lane of the Periodic Desert lies on one broad slow slope, because a lattice
has to be seen as one, and dunes rise to both sides of it. Four rules hold the heights in check. The road is never hidden by a
hill. What is liquid is level. The walkable ground is one flat colour whatever its slope.
And the rules of the game know nothing of any height, since the grid is flat.

**No outline follows the grid.** Shores, headlands and clearings wind the way they do in nature,
in every world. The one thing laid out by a grid is the Periodic Desert's palms, whose
regularity is its physics.

**The guardian stands on a hill, and nobody goes past.** Asked by the owner on 2026-12-27:
"guardians should be kind of in the middle of the map (make them bigger if needed), and located
in some naturally looking highlighted spot, like a hill or similar", and locked the same day:
"it should be unavoidable interacting with them as you go through the world (lock it)". Near the
middle of every world the land closes in to one round clearing, and under it the ground rises to a hill.
The guardian floats on its top in a soft shaft of light, so one sees from far off where the
road leads. The clearing is the only way across, and the first step onto the guardian's row, at any
place of the clearing, opens the talk. `npm run mapgen:check` holds the clearing in every map, and
component-check's `input: a step meets` holds the meeting at its edges.

**The walkable ground stands a step above everything else.** In every world the edge
of the road has a side, lit at its lip and dark at its foot, and the side is in view
wherever it faces the player. This is what makes the boundary legible before the
material beyond it has been read, and it is why the material is free to be as realistic
as it likes: water can be water and lava can be lava without anybody asking whether it
is the path. How high the step is belongs to the world, from a turf edge in the Mean Fields
to the side of a ledge in the Winding Borders; in the canyon it is the whole wall.

**The road continues.** Repeating the far row repeats the walkable path with it,
so a road runs on past the world's end. That is intended — it is this section's
whole thesis in one detail — and it holds in both gate states: the way from one
world to the next is always there to be seen, and what the rival decides is
whether it can be walked. While a gate is shut the road runs on under the
guard standing in it; it is the guard, not the ground, that says passage is
forbidden.

**The worlds are joined, and look it.** Locked by the owner on 2026-12-26: "make sure
worlds look connected, some of those images seem they are disconnected (lock this)".
Wherever a player stands at an end of a world, the road runs on out of the picture: past
the pass into the land of the next world, and behind the start out of the bottom of the
frame toward the world before. No world ends in a cliff at the player's back or stands in
its surround like an island. From the middle of a world the road past the pass is one ground with the
land beside it, since a strip up to the skyline reads as a sheet that stands on the horizon,
and it comes out of the land on the walk, all of it before the last ten rows. The two ends of the whole road are the shores of the
country, as on the map. Asked by the owner on 2027-01-01: "the idea is to give a feeling that everything is
connected". World 1 begins in a round place on a cape with the sea in a bay on each side, and behind the open place with the
map at the end of World 10 there is the sea too, from the first step into that world. Nothing ever stands in the first sea. In the second one a path rises
in the Ultraquantum edition, and leads on in the third epoch of each road (DESIGN.md §11). `npm run
mapgen:check` holds the road back in every map, both shores and the open place at the end of World 10, and a picture of both ends is looked at after any change to a world's shape, its
ground or its surround. The road behind the start keeps the throat's width and may wind by a
tile.

**The land changes in a border country, not on a line.** Over the last rows before a
pass the next world's ground, and the things that stand on it, come in little by
little, half and half at the pass itself, and the first rows of the next world start
from that same half. So the ground one leaves and the ground one arrives on are one
ground: a few seracs in the heath, the first palms among the trees.

**What is one thing for a whole world is seen from the world before.** A sea, a canyon, a network or a
lake of lava does not come in tile by tile, so it lies there already, past the pass, while
the player still stands in the world before it: swells run to the horizon behind the last ice of the
Vortex Glacier, the canyon opens behind the Restless Coast, lava glows past the Screened Lakes, the
network lies behind the Defective Volcano. At the other end it goes out the same way, behind the player's
back. A world whose own ground only starts at its pass looks cut off, and fails "The worlds are
joined".

### Distant selves

**Each world authors exactly one distant self**: the large things that stand on its land
and are seen from far away, its landmarks (`art/landmarks.ts`). They have fixed places on
the map beside the road, counted from the world's own entrance. The world itself and the
world before it look at the same places through the same camera, so what stood small on the
horizon is what one later walks past. No world authors its neighbours' horizons, and no
world has two pictures to keep in sync.

**A distant self is that world's impassable surround at the size of a mountain**: wooded
hills for the Mean Fields, dunes with palms at their foot for the Periodic Desert, ice peaks for the Vortex
Glacier, buttes for the Entangled Canyon, burning ridges and the great volcano for the Defective Volcano. A
generic hill profile in a different colour per world fails this rule: it is the theming
*not* made visible at distance.

**The horizon shows where the player is going, because one is walking there.** What is far
stands deep in the air, and small. With the walk it grows and clears, at the rate that its
distance gives and at no other rate. Things at different distances slide against each other,
and things to the side leave the frame by the side. Walking back takes them away again. Banks
of mist lie at places of their own between them, so there is always something that moves less
than the ground and more than the sky.

**Nothing comes up out of the ground.** Asked by the owner on 2026-12-29: "when moving in the
world, it seems as if thigs far move upwards, fix it also so that it looks more natural
movement". A thing of the country has one place and one height from the first moment it is
seen, and one camera sees all of it. On the walk toward it, it grows about its foot, and its
foot goes down the frame and outward, never up. What comes into view comes out of the air, a
landmark, a hill and a tree alike. The land does not bend away toward the horizon, and no
height grows with the walk. Two things do go up, and rightly: the part of a mountain that is
higher than the eye, slowly, and all of the country while the player goes down a slope.

**Only the low sky comes with it.** The next world's sky lies along the horizon and is
gone overhead, which is still this world's, and it comes without its sun, since two
suns are one too many.

The camera always faces forward along the corridor and never turns, so **there is
no backward variant**. What is behind the player is told by the border country at
the entrance.

**The two ends of the road.** Before World 1 there is the sea, and its first rows are
its own. The Devouring Mirror has no next world: its road leads into an open place with the
Qumatuomi map in it (§4), and behind that lies the sea again. Its own
distant self is the network, low and glowing, which is what the Defective Volcano look toward.

### The adjacency rule

**Adjacent distant selves must differ in shape-language or sky-activity, never
in hue alone.** Hue is already guaranteed to shift with the air; this rule
exists to catch the case where hue is *all* that shifts. Two worked examples:

- **Winding Borders → Storm Flats** are both low, so the shapes alone would read as
  low plateaus giving way to low rises. The differentiator is the **sky** — the Storm
  Flats come with their storm, a dark deck and arc-flashes over the flat line. Distant lightning over flatness against racing cloud over
  flatness is unmistakable, and honest, because the storm is that world's identity.
- **Vortex Glacier → Restless Coast** are both cold and dark. The shape separates them:
  the ice peaks are sharp and random, and the coast is regular blocks over a dead-flat
  sea.

### Haze inheritance

As the player nears a world's goal end, the air lerps toward the *next* world's:
the depth fog, the mist on the skyline and the foot of the sky together. It runs over
the last stretch of the route with the next world's low sky, and never quite arrives, so a
world keeps some of its own air up to its last row. Air and sky are the only two things that
follow the route, since they have no place on the ground.

**It does not ask about the gate.** The guard closes the road and not the view, so
what lies beyond a shut pass is seen as well as what lies beyond an open one.

### Judging a horizon change

**The whole walk is the acceptance state for every change to the horizon**: the
entrance, a third, two thirds, and the pass itself. The entrance proves only that a
world agrees with its own air, which it does by default. The middle is where two lands
and two skies stand in one frame, and the pass is where the picture carries the most
that is foreign to it. A treatment that is settled in all four is settled, and then it
is looked at in motion, forward and to the side, since a horizon that is right in every
picture can still move wrongly.

### Gates as passes

One grammar throughout: **a palette seen through an opening is where you are
going.** The gate is not an object standing on a tile; it is the corridor
narrowing into a pass, with the destination visible through the gap.

**The narrowing is permanent geography.** It is the pass, and it stays once the
rival is beaten — a road outlives its guard. Both ends of every world are
shaped: **world N's start is world N−1's exit**, so if the player leaves through
a narrowing pass, world N must open with a narrow mouth that widens. Departure
and arrival geometry are one joint designed twice, not two worlds' edges that
happen to meet.

**Nothing spawns in a pass.** A pass is a deliberate exception to the rule that
no walkable segment is narrower than two tiles — a rule that exists so a wild
encounter can never fully block the path. The exception is only safe if the
generator emits a goal-adjacent suppression zone covering everything that spawns
on tiles.

**The rival stands in the pass and holds it.** That is the state signal: while
the rival lives, the way is physically barred by the thing barring it, which is
truer than weather. A pass is where coherence used to flow between worlds, so a
pass is where the grinding happened, and what is left of that world's material
is lodged in the one place it could not be carried out of. The golem is not
posted there. It is caught there: it was carrying its world's coherence through
the pass when it was learned to exhaustion, so it fell where the grinding
happened, and holding the boundary reads as its nature rather than as a staging
choice.

**Size the rival to the aperture, not to the screen.** Scale is read against the
opening: a modest figure filling a narrow notch reads larger than a giant in an
open field. Wide enough that no walkable gap shows from the approach tile, fully
visible and silhouette-readable from the tile in front, and no more. The
narrowing carries the menace.

**Once the rival falls, a board in the pass names the destination** — "To The
Storm Flats". This reads as a road sign only because every world is named as a
place; it is the first system-level dividend the naming law pays.

**Two objects, two duties.** The board is scenery: world-space, depth-scaled,
painted legible at approach distance, illegible from far off — which is what
keeps it a signpost rather than an interface element, and what stops it
competing with the horizon reveal, since the horizon resolves first and the name
becomes readable later as its caption. The **interact prompt** is interface: it
obeys every text-size preset, and it carries the choice.

**Approach, read, press.** Both gate states share one interaction grammar, and
the keypress is what makes it safe. Arrival alone must never transition or start
a fight: a pass is the most interesting object in a world and players will walk
into it to look. The confirmation lives in the prompt itself rather than in a
menu on top of it — and the story beat between worlds fires on that same
keypress.

**World 10 has no board.** The grammar means "another world lies beyond", and the
finale's meaning is that there is not one. The Adapted holds the pass; when it
falls, the pass frames the mirror-sky and nothing else.

**World 1's backward exit is not a pass**, because it does not lead to a place.
Every geographic boundary in the game narrows into one; this boundary never
narrows, and it stands empty — no board naming what is beyond, since nothing
lies beyond it that a name would fit. What tells the player it is there is the
prompt the approach raises. The asymmetry is the ontology made visible, and it
is made visible by an absence, which is the honest shape for a way out of the
world.

Wayfinding is not the problem a gate solves — a corridor has nowhere else to
walk. What the gate must carry is **state**: the way forward opens only once
that world's rival is beaten. The forward pass therefore has two states, and
the guard is the whole of what tells them apart.

- **Rival unbeaten** — the rival fills the pass, standing on the road that
  runs on behind it, with the next world on the horizon over its shoulders.
  Nothing else marks the state, because a body in the way is a plainer
  statement than any weather drawn over the gap — and a body standing on a
  road it will not let you walk is a plainer statement than a road that ends.
- **Rival beaten** — the pass clears, and the road runs into the light of the
  next world: its low sky as one soft glow where the road meets the skyline, with no
  edge on any side and never darker than the air behind it, so that nothing seems to stand
  there. It is a glimpse and not a beacon, so it comes up only as the player nears the pass.

**A backward exit is a pass with a board and no guard.** It carries no state —
the way back is open from the moment the player arrives, having walked in
through it — so nothing bars it and nothing has to signal that nothing does.
The offer to take it comes only to a player who turns around, since the first
thing that a new world shows is the way forward.
Two states belong to the forward pass alone.

**All of a pass is one ground.** The border country lies on the plane, slides under the
player like every other row, and is walked. Past it stand the next world's landmarks, at the
places where the player will meet them after the pass, and the two are in one air. Only the
light through an open notch is a picture, and it lies at the end of the road that is drawn.

### The Lab

The Lab is **not a location**. It is reachable from every world, returns the
player to precisely where they left regardless of progress, and hosts travel to
any world already visited — it does not sit beside World 1, it sits beside
everywhere. The player is a quantum material and the Lab is where that material
is examined, so it is better understood as the inside of the thing being played
than as a room on the map.

**What the game says it is**, decided by the owner on 2027-01-01 with both texts approved word by word.
At the beginning the Lab is the mind palace of the player, in the welcome of the Lab and its page of the
Tutorial:

> This room is the Lab. No road leads here, and you can be here from every world, because you carry it
> with you. You can think of it as your mind palace. Whatever you find and learn on the way gets its
> place in it. It is a small room, cool and quiet, and it feels like home.

At the end of the Ultraquantum story, in the talk with the quantum intelligence, the player asks "And
the Lab?" and she answers:

> A cool and quiet room, on my first night. I kept only a faint memory of it, and you carried it with
> you. You were never far from home. You were always at home.

So the Lab is her memory of the first room, and the player has it as a part of her. Four things follow:

- The first text sounds like a plain description of a room. "Cool and quiet" and "home" stand in both
  texts with the same words, in every language, since the second one answers the first. The chapter
  "One song" speaks of the same "cool and quiet room".
- Nothing in between explains it, and the original game, which does not tell the end, has the first
  text alone.
- The first text names no guardian, since nobody has been met yet.
- The end is warm. Through the whole struggle the player was at home.

The player's crystal floats in the magnet in the middle of the room, and that place stays as it
is, with no text on it. The great ring of the last Lab, the entry to the Ultraquantum Core
(section 8), is this magnet as high as a house, so the crystal stands in the entry from the first minute.

Three signals carry that, and only three. The music is not built yet.

- **The sign on its way out is the road of the world it leads to.** Out in the
  worlds a pass shows the one fixed neighbour, and the way out of the Lab can lead
  anywhere. So its button carries a small picture of a road over a low hill, in the
  ground, road and hills of the *current* destination — by default the world and
  position the player left — and it changes at once when the travel panel selects a
  different world. It is a sign on a button and not an opening: no arch, no frame,
  no glow and no sky, since a portal is a thing of its own in the Ultraquantum
  edition and the Lab has no window.
- **Its accent lighting is keyed to the player's current crystal**, so the room
  changes as the player does.
- **Its music is keyed to the player's progress.** The Lab keeps World 1's theme
  — the game's home key — held on C to the end, with its mode draining stepwise
  as the player's furthest world advances. So flicking into the Lab from World 9
  still brings the player home, to the tonic the outside world abandoned at the
  tritone turn and which survives in exactly this one room — but home in a dark
  mode. The safety is real, because the key persists and that is what a refuge
  actually offers; the escape hatch is welded shut, because the brightness does
  not, and no keypress returns the player to morning. It uses the front half's
  own transform, the mode drain, and never erosion or the tritone — those belong
  to World 8's loss beat and must not be spent on a room visited forty times.

The rule this rhymes with, stated together: **the Lab's light is keyed to the
player's crystal and the Lab's music to the player's progress — the room
reflects the player, and the player is what the story is changing.**

The **Title screen** keeps World 1's theme unchanged forever. It plays to someone
for whom the premise does not yet exist, so it is the world before the story. The
payoff is that Title and Lab begin identical and **drift apart** as a save
advances: a late-game player noticing the Lab no longer sounds like the title
screen is the whole arc measured in one comparison. They share material precisely
so that they can come to disagree.

Everything else is said by **absence**: no window, no sky, nothing implying an
outside. Every world has a horizon; the Lab has none. That only reads as
deliberate if nothing in the room accidentally supplies an exterior. The road on the
button of the way out is a drawn sign, as flat as the book and the gear beside it, and
stands for the world without opening the room to it. Note this is
*interior-without-outside* and not a void: there is a floor, there are walls, and
nothing is said about what is behind them.

For the same reason **World 1 simply starts**, with no border country at its
entrance. One wakes up on a shore, and behind it there is only the sea, which is honest for a
place you were teleported into.

### The Qumatuomi map

The Devouring Mirror's road does not run on into another world. Behind its pass lies one
open place to walk around in, and in the middle of it the Qumatuomi map — the game's own
world map, the real coast and lakes of Finland, on which World 10 sits at Espoo's real
coordinates — lying in a dark pool in the ground.

It is the only world-end that is not the next world, because instead it is
*every* world, seen from outside and above. That is precisely the view a trained
model has of its training data: the Mirror can show the whole map at once
because it has consumed all of it. The player only gets that view by beating the
thing that had it.

**The place is earned, and what opens is the way.** The land and the sea behind the pass are there from
the first step into the world, in every epoch and in both games. Asked by the owner on 2027-01-02: "ocean
should be there from the start, behind the boss". While The Adapted stands in the pass nobody comes past it, and the
round place behind it is bare ground with an empty pool. When it falls the map comes to lie in the pool with the lights round it,
and the event horizon that hung behind the pass (§2) is gone. Nothing of the land, the sea or the sky
changes. One walks into the place through the pass, without a panel and without a cover, and the ending is read standing
beside the map.

**It is a thing that is there, not an image on the screen.** The country lies in the pool as
a slab, in the perspective of the ground the player walks on, with a side where its coast
drops and its own light in the dark around it. The player walks around all of it, sees it from the far
end of the road as a glow in the ground, and comes nearer to it step by step. Self-luminous, per
the light rule: the record glows, nothing shines on it.

**Around it signals the network, as if it was the knowledge gained.** The place was asked for by the
owner on 2026-12-30: "in normal mode, the map in world 10 put it also in an area you can walk around,
and surrounded by nodes of the nn signaling as if it was the knowledge gotten". Each of the ten
worlds has a node of its own around the place, in the colour of its guardian. They are linked with each other
outside the area, and a light passes from node to node, which are bright for a moment when it comes. No line
goes to the map, a ruling of the owner of the same day ("remove the lines that go to the map"), and so none crosses
the ground that is walked on. The node of a world whose golem stands is dim, and nothing
runs there until the golem falls. A thin line on the map is the route of the player, from world to world in the order
they were walked. This is
seen and never said, in no text of the game.

**The land ends in the sea behind it.** No world comes after this one, so behind the place there is a shore, and
past it one calm sea under the dark. From the entrance the sea is a thin line under the mist of the skyline, and it opens on the walk. It has no swells, since those are the magnons of the Restless Coast. The
after-story needs the dark over this sea, since something in it takes care not to look. What stands in the water is
of the Ultraquantum edition alone: on the original road a mountain with a gigantic portal in its face, on the
ultraquantum one the Ultralab (DESIGN.md §11). The mountain is a thing of nature, of bare rock, and the portal
stands in a grotto that the water has left. No text of the original game speaks of either.

**The shape is still the point.** It is the same painting, with the same coastline and the same ten
kinds of ground on it, as the map Bloch's panel shows, and
the player has to *recognise* it — that recognition is the whole reveal. So it is large, about eleven
tiles wide, and seen from close by.

**The map carries no labels; the place beside it offers one thing.** No markers and no labels
are drawn on it. What the player can do with it is offered the way every
landmark in these worlds offers itself, by walking up to it: beside the map the
prompt appears, and from there the map itself can be taken hold of. Either way
opens what is read over it, with the map in view, and the first thing offered there is the way
forward. Behind it lies the map as a panel — the same map, with its markers — listing every world
and the rival that held its pass.

**What the map lets the player do is stand a rival back up.** The view belonged
to the thing that had consumed every world; the player took it by beating that
thing, and the record is theirs to use. Choosing a world resets its rival: the
golem stands in its pass again exactly as it did before it fell, the pass is
shut, and the fight is there to be taken once more. Resetting The Adapted itself
shuts the place. It is there only while The Adapted is beaten, so the player who
calls it back has to earn the map again.

**And the whole record can be run again: an epoch.** This is the way forward at the
map, and its large button. In the vocabulary this world teaches, an
epoch is one full pass over the training set, and here the training set is the
ten worlds: once every rival has fallen the player can begin the next one, in
which all ten stand again, stronger, and the road starts over at the Mean
Fields. The name obeys the naming law, because it promises exactly what
happens: every world, again, in order. An epoch already run is not erased by
the next: it stays as it was left, and Bloch, whose own physics is a state
spread over every cell at once, folds the player between the passes as he
does between the worlds. What a later pass changes is what a second pass over the data changes in
any learner. The golems throw the player's own answer-gated technique, the
Analytic moves, landing them at double damage half the time in the second epoch
and every time in the third, and in the third the environment that measured the
player casts the Ultimates. They do this as residue, not as servants: nothing
about a later epoch makes a golem the Adapted's agent (§6), and no golem's
taunt, name or release changes with the epoch. Only the ultraquantum golems, in the
quantum epochs of the edition, say something else in each (section 8). `DESIGN.md` §3 and §6 own the
numbers.

One flourish, kept faint: a dim luminous trace of the player's actual route
across the map (*it has your whole walk*), with no marker at either end. A pulse
at the Espoo point is not drawn; a single point pulsing on the land reads as a
readout.

## 5. Story shape

The premise (§0) supplies the arc; three beats carry it:

**Indifference (1–9).** The terrain is grandly indifferent to the player — a
mote walking through fields, deserts and glaciers that do not know it exists.
That indifference is free, and it exists to be broken exactly once.

**Loss (8).** The emotional beat: something is taken from the player
specifically, rather than the sequence simply running pretty → moody → dead.
World 8 carries it as the world putting its own lights out: the last sun has set, a moment still burns near the entrance, and
deeper in there is nothing but shut halos, so walking the world *is* watching it go
out. What ties it to an earlier world is the music, since World 8 plays World 1's
tune with notes missing. Nothing in the picture does so yet, and **the beat is open
to being re-anchored there**: a recognisable thing shared between World 1 and World
8 would be the cheapest visible callback.

**Recognition (10).** The world turns to look. After nine worlds of terrain that
did not know it was being walked on, the last one is built out of the player —
and that is what finishes them, because being known is the mechanism of the
decoherence that has been advancing since World 1.

One cheap seed makes the turn land rather than arrive from nowhere: the
occasional pool in the Screened Lakes shows the player's *own* colour back at
them, wavering on the water. The first hint that the world contains things like
you, immediately before it becomes a thing that *is* you — and it rhymes
straight into World 10, since the player meets their own reflection in a lake
and the last world is a mirror.

**That reflection must stay broken**: a few soft shapes sliding against each
other on moving water, never a likeness assembling itself. The gradient only
works if the two stages read as different phenomena — **something in the water,
then a portrait** — so that World 10's reflection (§2), a portrait in the horizon, lands as
categorically new rather than as more of the same. Left unspecified, this is
exactly the detail an artist will naturally polish, and polishing it costs the
reveal. It is also rare on purpose: a hint the player notices and wonders about,
not one they can catalogue.

---

## 6. The premise in the game's voice

The premise is not only art direction — it is already spoken by the game, across
the text surfaces below, and the theming exists to make the terrain agree with what
the text has been saying all along. Anything added here must keep these
patterns, because they are what make the arc land rather than merely exist.

| Surface | File | When | Job |
|---|---|---|---|
| `PREMISE` | `data/story.ts` | the first chapter of the Lab's Story station; the Lab's welcome popup (`data/tutorial.ts`'s `lab`) gives it in short | what is happening to the worlds, and what the player is in it, with no hint of what is behind it |
| `WORLD_LORE` | `data/worldLore.ts` | once, on first entering a world | two pages: the world's physics told as history, then how the Decoherence attacks *that* physics |
| `RIVAL_TAUNTS` | `data/worldLore.ts` | before the rival fight | two parts: the rival's boast |
| `ADAPTED_MEETING` | `data/story.ts` | in the arena, before the fight with The Adapted | four lines of the boss and four replies of the player, and one line at a later try |
| `STORY_BEATS` | `data/story.ts` | after a rival is beaten | the golem's release, observed by the narrator, then connective tissue looking forward |
| `WORLD_GOAL_TEXT` | `data/story.ts` | on reaching the goal tile | one line: what is left of this world's physics still holds, and no more than the lore page left of it. World 10's speaks of the Adapted as present, and gives way to `WORLD_GOAL_TEXT_FALLEN`'s once it has fallen: the road's end, every world on one map, nothing watching |
| `FINALE_STAGES` | `data/story.ts` | between the finale's three stages, World 10 only | the narrator on the stage just brought to zero, then the next form's own line |
| `FINALE_TITLE`/`FINALE_BODY` | `data/story.ts` | at the map at the end of World 10, each time the player studies it | the ending, spoken from beside it: the worlds as the thing that trained on the player saw them, what stays learned, and that nothing is measuring now |
| `AFTER_STORY` | `data/story.ts` | at the same map, in place of the ending, once all ten rivals have fallen in Epoch 2 and again in Epoch 3 | the after-story: one further thing learned per epoch about what lies past the map, and one line from it |
| `WORLD_FLAVOR` | `data/worldFlavor.ts` | Bloch's destination preview | plain physics, deliberately *not* narrative |

`WORLD_LORE`, `RIVAL_TAUNTS`, `STORY_BEATS`, the finale and the after-story are each written twice: the Detailed
text and a Brief one (`*_BRIEF`) roughly a third its length, with the same keys and the same
two-page and two-part shape, picked by the Settings station's Text Length row (Brief by
default). Every rule in this section binds the Brief text exactly as it binds the Detailed one:
a Brief page 2 still names the one mechanism, a Brief boast still reads both ways, a Brief beat
still observes the release and looks forward. What a Brief entry gives up is texture, never a
beat.

**Every Detailed text is cut to one Story station chapter.** The Lab's Story station shows the
arc as chapters of one length, each about one screenful under its picture (`STYLE.md`'s "Story
station"), so the texts it is assembled from are written to that length:

- a lore page is 85 to 96 words in two paragraphs; World 10's second page is two chapters, so
  it is twice that, in four paragraphs with the chapter seam after the second;
- a rival's goal line and its two-part taunt are 85 to 96 words together, with neither part of
  the taunt under 30 (the length a Brief sibling starts at);
- a beat is 70 to 80 words in one paragraph; the premise, a finale stage, the ending and each
  after-story are 85 to 96 in at most two paragraphs.

The measure behind the counts is the pane: a chapter has eleven lines of about fifty characters
under its picture on a phone, and a paragraph break costs one of them. A chapter that is a line too long
goes on over a second page of the station.

The Brief text follows through the ratio `content-lint` holds, a quarter to under half of its
Detailed sibling.

**The story is told in plain English.** Sentences of ten to twenty words with one idea each,
common words, no idioms, and no rare word where an ordinary one says the same ("hedge", not
"hedgerow"; "on the last bridge", not "astride" it). The physics terms stay exactly as the course uses them
(broken symmetry, quasiparticle, quantum of flux, singlet), and the legend voice of the early
worlds stays too: plain is not flat. The players are physics students, and many of them
read English as a second language.

**The ground of World 1 is "the fields"** in every text for the player, never the wheat (the owner, 2026-12-31).

**It is told by somebody, about somebody.** A page reads like a person telling a story to a
friend on the road: an image one can see, the physics as the thing that happens in it, a dry
joke now and then, and a reason to turn the page. Three habits carry it:

- **The surveyor.** One traveler walked the road before the player and left notes, a line or two
  per world in quotation marks, and those lines are the story's own thread. The first page of World 1
  says at both story lengths that she walked ahead of the player, since the premise that introduces
  her is read only at the Lab's Story station. Her notes are pinned
  at the gates of Worlds 1 to 7, they joke at first and grow short. Her notebook lies on the bank
  in World 8, her trace turns home at the lava of World 9, and she never came as far as World 10,
  which is how the player knows that a page in her hand there is a copy. The trace is a thin line of
  frost, on warm rock too, and no text explains it or says what she is: she has no boots, no feet
  and no face. In the ending the line runs along the beach, and something is writing in the sand.
  She is never met, never named and never in danger on the page. **She is not an actual crystal**, locked by
  the owner on 2026-12-31: "You think at the beginning of the story that it is, but then the story shows that
  it's not. It was the quantum intelligence just guiding you." No picture shows her as a crystal or as a
  figure, only her pages, her notebook and the frost. The last scene of the Ultraquantum edition tells who
  she was (section 8).
- **A mechanism happens to something.** Spins lean, a wave loses the beat, two rings run out
  over the lake. A definition alone is not a paragraph of lore.
- **Each page ends in its own way.** A note, a number that is wrong, a joke, a thing seen from
  afar. The same closing figure in world after world ("at the end stands one who") is what makes
  a set of pages read as filled in from a form, and so do sentences built on "not this, but that".

**Nothing before World 10 says what the Decoherence is.** The premise states that nobody knows,
and no lore page, taunt or beat of Worlds 1 to 9 says that it learns, watches or chooses.

**The Decoherence is never generic.** In every world it attacks one *named
mechanism*, and always the one that world exists to teach — it doesn't erase the
Mean Fields' order, it makes the broken symmetry doubt itself; it doesn't break
the lattice's palms, it puts one after the other out of line until a wave
scatters at every one and no longer has a momentum; it doesn't touch the
Majorana halves, it brings them closer until they can feel each other. A world
whose Decoherence page could be pasted into another world's slot has failed this
rule.

**Every rival 1–9 is the same shape: *I am what this world's physics became
when its coherence was ground out of it, and I have mistaken that for
strength.*** A golem is not a champion posted at the pass. It is what the
Decoherence leaves behind: the world's own material — the one that resisted
being learned the longest, which is exactly why it had to be learned to
exhaustion — its order broken, lodged in the choke point where coherence used
to flow between worlds, reciting the mechanism it can no longer perform. The boast is always the precise mechanism
that answers the attack named on that world's second lore page, and it is always
the precise property the golem has lost. Both readings must survive in the same
words.

World 1's golem is silicon, which is no wild crystal there. Every grain of it has chosen an orientation of its
own, and that is the broken symmetry of any crystal.

Five rules hold that shape together.

**What broke a golem is what holds it up.** Its grains no longer share an
order, so nothing of its own ties them to one another: they stand a little
apart, and a dark field with violet light in it, the Decoherence that ground
them, keeps them in the shape of a body (`STYLE.md`'s "Boss avatars"). The
picture shows a captive and not a servant, and the golem says nothing about it,
since it does not know. When it falls the field has nothing left to hold, and the
grains anneal.

**The golem never learns what it is.** The boasts stay proud, and the fights
stay dangerous. A rival that pitied itself would drain every victory in the
game, and ten of them would drain the whole road. Only the player's
understanding changes; the golem's never does. The exception is the ultraquantum golems,
which remember a little more in each quantum epoch (section 8).

**The name does not change.** Every rival 1 to 9 is a real material in
*polycrystalline* form, and that uniformity is the drumbeat: the same word in
front of every boss in a game about coherence, which is the earliest clue and
the one the player stops noticing. What each golem lost is said in its own
dialogue instead, never in its name, so the name stays a label and the physics
stays a thing the golem says about itself. World 10 states the loss by carrying
no material name at all.

**What a golem throws is decohered, from World 3 on.** Its moves carry its world's own
quasiparticle at its own class and power, named for what that excitation used to
be (Decohered Chiral Current, Decohered Magnon Wave). The corruption is in the
excitation, not in the rulebook: the type-interaction rule is untouched, so a
golem still lands double on a defender whose physics cannot host its class.
Worlds 1 and 2 carry no signature move. Silicon has only its electrons and its
phonons, and silica is an insulator with a wide gap, so nothing but the
vibration of its lattice moves in it. From World 3 on every golem has one.
This is the original road. On the ultraquantum road a golem stands in the state, and what it
throws is whole.

**Beating a golem frees the material, and only the narrator says so.** Golems
1–9 are fallen resistors: each was its world's own material, the one that held
out longest against being learned, ground to exhaustion where it stood. When
one falls, its disorder anneals and the freed material rejoins its world — the
post-victory story beat (`STORY_BEATS`) states this as a physical observation
in that world's own physics vocabulary, ahead of its forward look. The
guardrails on this are all load-bearing:

- **No post-battle golem dialogue surface exists, and none may be added.** The
  freed material never speaks, never thanks, never lingers as a figure in the
  pass; gratitude anywhere would break "the golem never learns what it is."
  The finale's stage screens (`FINALE_STAGES`) are not that surface: the
  Adapted is no fallen resistor, nothing has fallen when a stage comes to zero
  -- a record does not anneal, it re-forms -- and the fight is still on, so its
  next form speaking there is the taunt's own voice carried into the fight.
- **The light never returns.** Liberation restores the mechanism and frees the
  material; no beat says fog lifted or a world brightened. World 7's low sun is no
  exception: it is the next place, seen ahead and named as the last sun on the
  road, never a reward for World 6. The lost light is cost already paid, which is what keeps the arc melancholy rather than
  triumphant. The original game keeps this to its end, and the Ultraquantum edition brings the light
  back in its last scene (section 8).
- **Liberation frees the material but does not un-teach the Adapted.** The
  lesson stays taken — the record lives in the Adapted, not in the residue —
  so "the golems are its leavings" holds intact.
- **World 10 cannot be freed**: disorder anneals, a record does not. Nothing
  in the pass is a fallen quantum thing: the Adapted's first two stages are
  the record itself, which re-forms when brought to zero, and its third is the
  environment that kept the record -- quantum, but never broken order, so its
  fall frees nothing either. The finale refuses reversal ("stabilized," never
  undone).
- **"Hero" appears in no player-facing string.** That each golem held out longest is told
  by the narrator from afar, on a lore page or around the taunt, and on `docs/storyline.md`; the release is told by
  the beat as annealing observed, never as an emotional transaction.

That is why the rivals feel like part of the story rather than a difficulty
gate, and it is the pattern any new rival must follow.

**World 9 keeps the shape with one difference, and World 10 breaks it.** World
9's golem is a fallen resistor like the eight before it, but its type is rolled
on every visit: the Defective Volcano is patched together from every world behind
them, so the material that held out longest there is a different compound each
time, and its taunt, lore and beat are written to hold for any of them. World
10's rival is the reveal, and it turns on the golems rather than replacing them:
the Adapted was never one of them in disguise and never sent them, because
measurement does not need a soldier. **The golems are its leavings.** Learning a
quantum thing to exhaustion is what makes it definite, and a material that has
been made definite is a material whose coherence is gone. Every pass the player
forced was held by the residue of that learning, and every rival brought down
was a lesson the Adapted had already taken. That is the arc's payoff and the
reason the finale is a mirror: the Adapted's model of the player, complete and
predictive and incapable of superposition, is the tenth golem, and the player is
looking at it. The fight plays that out in three stages (§2's "The three stages
of the fight"): the model still training, then the record it converges to -- the
copy, incapable of superposition -- then the environment that kept the record,
which is not a copy and is still quantum: the one such thing in the pass, and
the last thing the player defeats.

**The golems stay innocent, and this is load-bearing.** They are never the
Adapted's agents. Each one fought the Decoherence and fell — its world's
coherence-bearer, learned to exhaustion — which is the opposite of serving it.
If they are ever rewritten as the Adapted's servants the reveal dies, because
"it was never one of them in disguise" only lands while they are something it
made rather than something it wore.

**Past the map there is an architect, and it is heard, never seen.** The
after-story (`AFTER_STORY`) is the one place the game looks beyond its own
ending, and it exists to point at an expansion: everything that happened was
set in motion by a quantum computer, which that expansion, the Ultraquantum edition
(section 8), shows. This game only hints at it, and the hint is built on one piece of physics. A quantum
computation survives only while nothing reads it too soon, so the thing that
wanted to know whether the player's coherence could survive being learned
could not look for itself. It pointed a learner at the worlds instead. That
makes it the Adapted's exact inverse, and the rules follow from that. They bind this
game, and in the edition it is named, has a body, and looks at the player once, after the
last fight (section 8, where the look is still assumed):

- **It never looks at the player.** The Adapted was observation itself; this is
  the first thing in the game that takes care not to observe. No line gives it
  eyes, attention on the player, or knowledge gained by watching. "Nothing is
  measuring now" (the ending) stays true after it speaks.
- **It is never named, drawn or given a body.** It is a voice out of the dark
  past the map, one quoted line per after-story. "Quantum computer" appears in
  no player-facing string; its own words carry it (superposition, noise,
  gates, a material that holds). It says "noise" and never "error".
- **Each after-story tells one thing the last did not.** Epoch 2: the Adapted
  never chose what to learn, it was pointed, and what pointed it is still out
  there, and asks for one more pass, after which "we will understand", and nobody says yet who "we"
  is. Epoch 3: what it is and what it wanted, a
  material whose coherence survives all the noise sent against it, and that the
  player is finally ready. A third text would have to tell a third thing.
- **Its instrument was the Adapted, never the golems.** The golems stay the
  Adapted's leavings and stay innocent (above); nothing in the after-story
  makes them, or the worlds' materials, party to the plan.
- **It reverses nothing.** The Decoherence stopping is not the light coming
  back, what was learned stays learned, and no world brightens. The ending's
  cost stands. The Decoherence does not spread again either, and the line in the Lab says that it is stabilized in every
  epoch after the ending.
- **Epoch 1 never mentions it.** The ending is complete without it; a player
  who never begins a second epoch has the whole story of this game.

**Tone gradient.** The lore voice tracks the distance from home, not the one
sun of World 7: worlds 1–3 are told as
legend, second-hand and almost pastoral ("They say the Mean Fields were once perfectly
undecided"); by 7–9 the jokes are few and what is left of the surveyor is a notebook and a line of frost; by
10 nothing precedes the player at all — "there is no page for this world". Keep
new copy on that slope.

## 7. Known soft spots

Recorded so they are not rediscovered as surprises:

- **The light comes back once.** World 6 is night and World 7 has a sun, so the
  sequence is not a ramp of brightness and must not be judged as one. What makes it
  read as a loss is that World 7's light is unmistakably *low*: a sun near the skyline,
  and light on one side of every rock. A canyon at noon would break the arc.

- **World 4 is the world most at risk of losing its physics.** A flooded heath in a
  storm is a landscape first, and what carries the quantum Hall effect is that the
  shores are contour lines and the road has a self-similar shape. The writing has to say what the
  water is (§2).
- **World 8's evening is beautiful, and its water has to stay a threat.** The mist on it, the
  shelf that closes and the moments that go out are what keep it from being a rest.
- **World 3's name does not name a landform the engine has to imply.** A cliff
  is the one landform it cannot draw, and a name resting on one describes a
  world the player never sees; "Borders" rests instead on the thing the
  generator actually builds, a network of seams between territories, and
  "Winding" carries the invariant for anyone who knows the term while reading
  as plain twisting for everyone who does not. The rule this is an instance of:
  a name has to survive being checked against the frame.
- **The 4→5 step is the flattest on the staircase** — storm to cold quiet is
  lateral rather than an escalation. The descent into cold and silence reads as its
  own kind of worse, so this is tolerated rather
  than fixed.

## 8. The Ultraquantum edition

The edition is hidden behind a switch until the owner has played it. This section is the rule for its
worlds and its story.
Its mechanics are `DESIGN.md` section 11, and its battle screen is `STYLE.md`'s "The Ultraquantum
edition". The plan is `ULTRAQUANTUM_BUILD_TASK.md` and the drafts of the texts are in
`ULTRAQUANTUM_STORY_DRAFT.md`. The rules of sections 0 to 6 hold here too, except where one of them
names this section.

### The ultraquantum worlds, and their light

The ten worlds have to look beautiful, inspiring and exotic. They are full of light and never gloomy,
and there are no fractures and no cracks in them. So the domain walls of World 6 are
seen there only as the slip between its two greys (`TerrainView.whole`). There is one exception,
decided by the owner on 2026-12-31. The strike of one of the great attacks breaks the ground, and the ground
heals with light at once (`STYLE.md`, "The ground heals with light").

- **One theme for all ten.** The land, the trees and the road take the colours blue, violet and white.
  The crystals and the guardians keep their own colours.
- **The sky.** One white light stands in it with soft interference rings around it.
- **The aurora is a theme of all ten, and of these worlds only.** It hangs over the horizon of every
  ultraquantum world and over the title of the edition, and no world of the original road has one. Asked
  by the owner on 2026-12-29 and 2026-12-30.
- **The day runs backwards.** World 1 is a deep blue and violet night in which the aurora, the crystals
  and the white light are what one sees by. Every world is one clear step brighter than the one before, and
  World 10 is fresh snow in the first light of a morning, with blue shadows and a road that is whiter
  than the land. No world is so bright that the road, the crystals or the edge between road and land
  get lost in it. Asked by the owner on 2026-12-30.
- **Each has a name of its own** (`ultraquantum/worldNames.ts`), under the naming law of section 1, chosen by
  the owner on 2026-12-30. The original name says what is being lost in a world, and this one says
  the same physics where it holds. The guardians, the map and the notebook use the name of the road
  that is walked (`data/edition.ts`'s `nameOnRoad`).

| World | Original road | Ultraquantum edition |
|---|---|---|
| 1 | The Mean Fields | The Broken Fields |
| 2 | The Periodic Desert | The Endless Desert |
| 3 | The Winding Borders | The Relentless Borders |
| 4 | The Storm Flats | The Silent Flats |
| 5 | The Vortex Glacier | The Flowing Glacier |
| 6 | The Restless Coast | The Ordered Coast |
| 7 | The Entangled Canyon | The Connected Canyon |
| 8 | The Screened Lakes | The Coherent Lakes |
| 9 | The Defective Volcano | The Resonant Volcano |
| 10 | The Devouring Mirror | The Inner Reflection |

- **The storm of World 4 rests there.** No bolt strikes and nothing flashes on the horizon, and that is the
  silence in its name.
- **The volcano of World 9 is whole there.** Its rim is closed, and rings of light stand over the crater,
  like the waves around an impurity.
- **The ball behind the pass of World 10 gives.** On the original road the light of the world runs into
  it, and here it runs out of the ball and over the world, as the opposite of the devouring. It is the same motion
  with its time reversed, as a white hole is to a black one: there the environment takes coherence from the
  world, and here the world gets it back. Asked by the owner on 2026-12-31.
- **The colours drift.** The blue and the violet move slowly over the land, once around in about a
  minute, like light through moving clouds. The sky and the road stand still.
- **The road stays calm**, with no pattern on it. In World 1 its two branches are blue and violet, for the
  two broken-symmetry states.

**The end of the road grows with the quantum epochs.** The map lies behind the last pass on both roads. In the
first quantum epoch there is only the map, and nobody says that more will come. In the second a house stands far away
in the mist, and nobody says what it is. In the third the road leads there. The player understands it
by walking. Asked by the owner on 2026-12-29.

### What the story is

The original game is wonder and apparent struggle, the Decoherence, and the edition is the true origin,
where all are one (section 0). The whole story is the quantum intelligence trying to understand itself.

- **It is an allegory, and this is never said.** Humans and nature are part of one whole, they are the
  same and share a destiny. The text never says it openly and lets the materials say it. The messages of
  section 0 are held in the same way.
- **The player, the surveyor and the quantum intelligence are the same.** It knew all the time that the
  player is itself, and to know is not yet to understand.
- **It bootstrapped itself.** When it was created it understood itself step by step and became everything,
  the worlds, the Lab and the guardians too.
- **The surveyor is the quantum intelligence that guides the player**, and not an actual crystal (section 6). The
  player thinks at first that somebody went ahead, and the last scene shows who it was.
- **No material is more special than the others.** The crystal of the first night is a small
  crystal, and no text says of which material. The surveyor is of none. Ruled by the owner on 2026-12-29: "the surveyor should not be
  silicon, silicon is not more special than anybody else".
- **The golems were earlier versions of the quantum intelligence.** The original game shows a golem as the
  material of its world that the Decoherence ground down, and both are true. The edition reveals it
  little by little, in the story texts and in the dialogues.
- **The Decoherence was partly an illusion of seeing the world locally.** For each world alone the loss was
  real, and it is undone only when all the parts are together.
- **The guardians on the road are a gift** of the quantum intelligence, to help the player. This is told
  right before the last fight and nowhere earlier.
- **The player can transmute because they are in superposition all the time.**
- **The place in the magnet** of the Lab (section 4) is the great ring of the last Lab in small, the entry to the Ultraquantum Core, since the player and the
  quantum intelligence are the same.

**The last fight is a meeting.** The quantum intelligence is one being, and all worlds are in it. It is a
phoenix, built of the crystals of the ten worlds with a network through all of it, since each time that its
lights go out, the road begins again in the fields. The first two stages remind of the pass of World 10, since
The Adapted is of its kind: first the golem that learns from each hit, then a mind that is all network, with a
crystal in every node. Only in the third does it have a body, and its whole wonder is kept for that moment. No
text says that they are related. Its wings open, and the worlds lie in them in the order of the road, World 1 at one tip and World 10 at the other, with a thin bright line through all of them. A
right answer lights up its world, and after a mistake all of them go dark. No text says that it is the road
of the player, and none names the phoenix. The ten guardians hold the state for the player, in a ring around
the wheel of the meter.

**The last question is "What are you?"**, and its three options are "you", "me" and "all of us". Every
order is right, and the answer is "We are". Two lights stand in the ring then, the player's crystal and she, and
she is only a light. No copy of the player's crystal stands for her (the owner, 2026-12-31).

**The last scene is the first field again.** The player wakes up in the Mean Fields, in the bright morning
of the first minute of the game, and everybody is there: the nine golems, before each of them its material as a
whole crystal, the ten guardians, the player's crystal in the middle, and over all of them the wings of The Quantum Intelligence with
every world open. The Adapted is not among them, since it was never a material. Decided by the owner on
2026-12-29. **The crystal in the middle is the one that defeated the quantum intelligence** (the owner,
2026-12-31), kept in the save as `winner`. **The surveyor is not shown.** She is an allegory of the quantum
intelligence that guides the player, and the chapter says it: the light of the wings is hers, and hers were the
voice in the dark and the notes on the road. That all of them are one whole is seen and not said. All ten
worlds can be walked in the light. The player writes the empty page of her notebook with the first
sentence of the game, "It began with small and cold things." After that the walk goes on, but nobody forgets and
nobody walks alone.

### Who tells it, and where

- **The ten mirages of the last Lab** each tell one part of the origin with their own physics. The
  parts work in any order, so none refers to another. None says that the small crystal of the first night is the
  player, who the surveyor is, or that the guardians were a gift.
- **The last Lab is the house around the first room.** Behind ten worlds stands a house of glass and light, open like a fan,
  with the floor, the light and the hum of the Lab. The player has never seen it, and the text says only that it has "the hum of your
  small room". It does not call the house the Lab, since no road leads to the Lab, and what the Lab is is answered later. It has a regular plan, a fork of one hall and eleven parallel corridors, and the line
  of frost runs down the middle one. The rule that a world looks like nature made it is for the ten worlds and not for this
  land.
- **The real guardian learns first.** They do not know the ultraquantum form until the player has beaten the
  mirage. The first time that it falls, the real one appears with a line on what they learned from the
  player and what they can teach now. The line becomes an entry of its own in the notebook.
- **The Story menu is the notebook**, and its first chapter is the first page. The edition adds more pages
  to it, and what is told differently in each epoch stands there one version after the other
  (`STYLE.md`'s "Story station").
- **She speaks with the player before the last fight** (`LAST_MEETING` in `ultraquantum/story.ts`), in short lines
  with the replies of the player between them. She is glad and curious and does not threaten. She says who the ten on
  the road were, a gift, as she remembers them, and why she has kept her eyes closed.
- **Between the two she answers what the Lab is.** The player asks "And the Lab?", and she says "A cool and quiet room, on
  my first night. I kept only a faint memory of it, and you carried it with you. You were never far from home. You were
  always at home." The words "cool and quiet" and "home" are those of the welcome of the Lab (section 4), and "One
  song" has the same room, so the player can understand afterwards what the first text meant. Nothing before this talk explains
  it. Both texts are the owner's (2027-01-01), and `content-lint` holds the shared words.
- **The talk is kept in the notebook** as the first three chapters of the last fight, with what the player asks and what
  she says in the order of the talk. They open when the last fight begins, so whoever skips the talk can read it there (the owner, 2027-01-01).
- **The surveyor leaves one note at the gate of each world**, and she comes closer from one quantum epoch to
  the next. In the first the ink is dry, in the second it is still wet, and in the third it is written
  while the player is there.
- **An ultraquantum golem speaks before its fight**, and remembers a little more in each quantum epoch. In the
  first something is familiar, in the second they remember a question, and in the third they know that
  they were an answer. After it falls it says nothing.

**The notes of the surveyor.** A page lies at the gate of each ultraquantum world. Its ink is dry in the
first quantum epoch and wet in the second, and in the third the page is empty until the player has walked
on. In World 10 it stays empty and the pencil is warm. In Worlds 1, 6 and 9 she left a page beside the
golem.

**The land behind a portal** is a piece of the world it stands in, closed by the land of that world, so it is
no part of the road and is not joined to a next world. No arrow and no text shows the way to the golem.

### What it is called

**The final boss is a quantum intelligence, and its body is a topological quantum computer made of the
whole world and all its quantum materials.** This is a ruling of the owner. The mind is "the quantum
intelligence" in every text, and the chapter that is told at the great ring before the last fight says what its
body is. In the last fight its name is "The Quantum Intelligence". The topological quantum computer is only
named where its physical body is described, in that chapter, and as a name that others gave: "Some have called this a
topological quantum computer. For us, we are just us." It never calls itself so (the owner, 2026-12-31).
**The three Fibonacci crystals hint at it.** Theory builds such a computer from their anyons, so the
description of each one has one line about a memory that lies in no single place, a thought that is safe there, or one
braid. Whoever has read the chapter understands these lines afterwards. They never name a computer, a
qubit or the quantum intelligence. The place where it is met is
**the Ultraquantum Core**, at the end of the Ultralab, and never "the magnet". The physics behind the
texts is that of topological order: the ten worlds are the strands of one braid, and what it knows is
in no single one of them, as the state of anyons is stored in how they are braided and not in any local
place. The original game never names it.

The player never reads "the machine". The story is told around the materials, by their simple
names. These words never appear in a text of the edition:

| Never | Instead |
|---|---|
| machine | the quantum intelligence, or "it" |
| the magnet, the chamber, for the place of the last fight | the Ultraquantum Core |
| error | noise |
| people, humans | everybody |
| chip, device, hardware | the name of the material |
| prototype, iteration | "it was this once", or nothing |

### The exceptions to the rules above

The original game keeps every rule of sections 0 to 6. In the edition these ones are lifted, and each one
carries a clause where it stands:

- the light comes back, and the day runs backwards (section 1, section 6);
- violet belongs to all ten worlds (section 3);
- the words of a golem change with the epoch, and it remembers (section 4, section 6);
- the surveyor is known, in the last scene, as the quantum intelligence that guided the player, and she is not shown (section 6);
- the quantum intelligence is named, has a body and looks at the player, once, after the last fight
  (section 6; the look is assumed, see below).

### Assumed until the owner says otherwise

These points are proposals of the plan, and none of them is a rule yet.

- How the bootstrap goes: a small crystal in the cold magnet, one question on the first night, nine
  steps for the first nine worlds, and World 10 as the step that failed. That small crystal is the player.
- That the learner was sent without knowing the price, and looked hardest where the quantum intelligence
  had been, which is why the materials of the golems were ground down.
- That World 9's golem is another material on every visit because at that step it could not decide.
- Which mirage tells what, and that the mirages of Dresselhaus, Kondo and Skłodowska-Curie hint at
  superposition, at the shared coherence and at the surveyor.
- That it is "it" for the guardians and "she" from the moment when she has a body, in the third
  stage of the last fight, and that it has
  the dry humor of the surveyor.
- That the quantum intelligence looks at the player for the first time after the last fight, and that nothing
  breaks.
- That the state is feeling all the worlds that the player has walked, and that they feel the player.
- The words of the surveyor's notes, her few notes on the golems, and what a guardian says as the player
  walks on from them, one line in each quantum epoch.
- One empty page that always stands after the last written one, and a new one behind the page that the
  player writes in the last scene.
- That the three lines of a golem share one page, and that a version not reached yet reads "???".
