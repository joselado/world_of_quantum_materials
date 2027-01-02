# How to play

This page has all that you need on the road, from opening the game to its last
setting. The [first page](../README.md) tells what the game is about. The pages
on [moves](quasiparticles.md), [crystals](crystals.md), [hybrids](hybrids.md)
and [guardians](guardians.md) have the full lists.

## Play it

**In your browser**, with nothing to install.

**https://joselado.github.io/world_of_quantum_materials/?ultraquantum**

This address opens the Ultraquantum edition. [Without its last
word](https://joselado.github.io/world_of_quantum_materials/) it opens the
original game, on the same run.

Watch the trailer of the edition,
[ultraquantum-trailer.mp4](https://joselado.github.io/world_of_quantum_materials/ultraquantum-trailer.mp4),
or its thirty-second cut,
[ultraquantum-trailer-30s.mp4](https://joselado.github.io/world_of_quantum_materials/ultraquantum-trailer-30s.mp4).

The game runs in any current browser on Windows, macOS or Linux, with no account
and nothing to install. A computer that allows no installation runs it as well
as any other. You only have to be online to open it. Without a graphics card the
game draws with the browser's own canvas, and it notices this by itself. If it
ever guesses wrong, add `?renderer=canvas` or `?renderer=webgl` to the address.
With a graphics card the picture is drawn sharp, at the full resolution of the
screen. If that ever feels slow, add `?scale=1` to the address for the lightest
picture.

**As an app.** On a phone, open the link and choose "Add to Home Screen" (or
"Install") in the menu of the browser. The game then has its own icon and opens
without the browser around it. On an iPhone this is the way to have the whole
screen. Chrome and Edge on a computer offer the same in the address bar. The
installed game may start with a save of its own.

**Offline, as a single file.** Download
[`world_of_quantum_materials.html`](https://joselado.github.io/world_of_quantum_materials/world_of_quantum_materials.html)
(right-click the link, "Save Link As...") and open it with a double click. Every
picture and every note is drawn and played by code, so the whole game is in that
one file. Once it is on a computer, it does not need the network again.

**From the source**, to read or change the game. Install
[Node.js](https://nodejs.org) 18+, then run this from the repo root.

```
npm run play
```

This installs what it needs the first time and opens the game. The command is
the same on Windows, macOS and Linux.

Your progress is saved in the browser that you play in. With
`world_of_quantum_materials.html` it is the browser that you open the file with.
So it stays on that computer or phone, and clearing the browsing data clears it.
There are no accounts, and nothing is sent anywhere.

## How it plays

You are a crystal, and everything in the game is something in you or around you.
This table says which word means what, and you can come back to it at any time.

| In the game | In you, as a quantum material | What it does |
|---|---|---|
| Crystal type | The kind of matter that you are. Silicon is a semiconductor | Decides which quasiparticles you can host, and so which attacks you can use |
| Attack | A quasiparticle that your lattice can host, sent at the opponent. Phonon Beam is an attack, and it throws a phonon | Deals damage, and double damage to a crystal that cannot host the quasiparticle |
| Cloud | Electrons that gather around you | Deals no damage. It halves some of the attacks that come in, heals you or helps your luck, for a few rounds |
| Move | Every attack and every cloud is a move | You choose one each time that it is your turn in a battle. Such a turn is called a swing |
| Level | A higher correction to the quasiparticle of a move | Makes that move stronger. The levels are Double, Triple and Infinite |
| Passive | The way in which your lattice scatters what comes in | Works by itself in every battle, for as long as it is active, and takes no swing. The Lab lists your passives under Abilities |
| Slot | Room in you for a passive | Franklin sells up to three, and each of her passives takes one or all three |
| Energy | How high your excitations lie above the ground state | A stat. It multiplies the damage that you deal |
| Momentum | How fast an excitation moves through you | A stat. It decides who swings first, and how often in a round |
| Lifetime | How long an excitation lives in you before it scatters | A stat. It divides the damage that you take |
| HP | Your life, how much you can still take | At zero the battle is lost. It is full again after every battle |
| Impurity | One foreign crystal doped into your lattice | Lets you use moves of its type. What you can host stays the same |
| Hybrid | Two crystals joined into one new state | A crystal that you can become, with a passive of its own |
| Qumatessence | Light that you gather on the road and in battles | The currency. Guardians take it for what they teach |
| Rival | A golem, a giant of many crystals | An opponent. It holds the pass at the end of each world, and you have to beat it to go on |

**Explore.** It is good to have you on the road. You walk through each world,
and the view stays close behind you, in three dimensions or nearly so. The
ground has the shape of its own physics, so it is worth reading. In the
mean-field world a wood splits an open field into two halves of different
colors. There is no way across until the trees end. In the tight-binding world
you cross open sand between rows of palms. In the topological world you follow
the borders between colored domains. On the ice of the superconductivity world
you wind between vortex pits. In the entanglement world you cross a canyon on
ridges that are joined by bridges of rock. To hold one direction is not enough
to reach the far end.

Qumatessence, the currency of the game, lies along the way in small wisps of
light. They are often off the road and worth the detour. When you have gathered
what a world holds, new ones appear while you walk in it, always out of your
view.

The ten worlds are one road through one landscape. The road climbs low rises and
dips into hollows, and it stands a step above the land beside it. Hills close in
on it at both ends of a world. With every world the land looks harder to live
in. First comes summer forest, then a desert of palms in straight rows, and then
sunken plains of broken rock. After them come a flood under a storm, black water
between ice floes, and broken rock beside an open sea. A canyon follows, then
lakes at dusk, and then a sea of lava under a volcano. At the end the terrain
reshapes itself around you. The next world already stands on the horizon, pale
in the mist, and you walk toward it until you are in it.

<table>
<tr>
<td><img src="../screenshots/overworld.png" width="300" alt="World 1, the Mean Fields"></td>
<td><img src="../screenshots/biome-landau.png" width="300" alt="World 4, the Storm Flats"></td>
</tr>
<tr>
<td><img src="../screenshots/biome-network.png" width="300" alt="World 7, the Entangled Canyon"></td>
<td><img src="../screenshots/biome-cracked.png" width="300" alt="World 9, the Defective Volcano"></td>
</tr>
</table>

**Get ambushed.** The wild crystals are real compounds, and they live on the
road. Touch one, and it speaks before it fights. It asks you one short question
on the physics of its world, and then the battle begins. A right answer
multiplies the damage of your attacks by 1.5 in this battle, and a wrong one by
0.6. You can also choose "Let me pass" and walk on, which costs nothing and
gives nothing. After a wrong answer the right one stays lit until you have read
it, so every question leaves you with something.

Every compound looks like itself. It is drawn in the crystal habit of its real
lattice. A cubic compound is a blocky cube, and a monolayer is a thin sheet
floating over its own shadow. Each one has its own tilt, proportions and tint.
You will not mistake a wild Chromium for the Nickel Oxide beside it, and after a
while you will greet them by name.

<table>
<tr>
<td><img src="../screenshots/encounter.png" width="300" alt="A wild Nickel Oxide asks a physics question mid-encounter"></td>
<td><img src="../screenshots/encounter-topological.png" width="300" alt="A wild Bi2Te3 asks a topological physics question"></td>
</tr>
<tr>
<td><img src="../screenshots/encounter-supercon.png" width="300" alt="A wild Aluminum asks a superconductivity question"></td>
<td><img src="../screenshots/encounter-tensornet.png" width="300" alt="A wild Herbertsmithite asks a physics question"></td>
</tr>
</table>

**Battle.** A battle takes place where you met, with the same trees, water or
rock around you. It goes in rounds, and your turn in a round is called a swing.
The side with more Momentum swings first, and if it is fast enough it swings
more than once in a round. For each swing you choose one move, and a move is an
attack or a cloud.

An attack sends a quasiparticle at the opponent and deals damage. You can only
use the attacks that your own physics supports, or the physics of an impurity
that you carry. A plain band insulator never gets a magnon attack, because it
has no magnetic order to carry a magnon. When the crystal that is hit cannot
host the quasiparticle, the attack lands at **double damage**. This is the only
rule between crystal types in a battle, and it holds for you as well.
[Quasiparticles & moves](quasiparticles.md) has the full list of moves, and
which types of crystal can use each one.

<table>
<tr>
<td><img src="../screenshots/battle.png" width="300" alt="Battle against a wild crystal in the Mean Fields, the move menu open"></td>
<td><img src="../screenshots/battle-boss.png" width="300" alt="Battle against a rival, a gigantic golem"></td>
</tr>
<tr>
<td><img src="../screenshots/battle-mismatch.png" width="300" alt="A magnon pulse lands with no natural defense against it"></td>
<td><img src="../screenshots/battle-victory.png" width="300" alt="Victory screen with the physics blurb"></td>
</tr>
</table>

**Grow.** One guardian waits partway through each world, ten of them in all. You
give them qumatessence, and each one teaches you another way to change, such as
new moves, higher stats, passives or becoming another crystal. Each of them
greets you the first time that you reach their row. After that you can walk back
to them at any time and press Space to talk again. Every guardian that you have
met also stands in the Lab, one click away. [Guardians](guardians.md) tells what
each one does.

<table>
<tr>
<td><img src="../screenshots/mentor-noether.png" width="300" alt="Noether's shop"></td>
<td><img src="../screenshots/mentor-bloch.png" width="300" alt="Bloch's teleport hub"></td>
</tr>
<tr>
<td><img src="../screenshots/mentor-dresselhaus.png" width="300" alt="Dresselhaus's transmutation panel"></td>
<td><img src="../screenshots/mentor-majorana.png" width="300" alt="Majorana's hybrid-material panel"></td>
</tr>
<tr>
<td><img src="../screenshots/mentor-landau.png" width="300" alt="Landau's two Analytic moves, attacks that ask a question"></td>
<td><img src="../screenshots/battle-analytic-move.png" width="300" alt="One of Landau's Analytic moves asking a physics question mid-battle"></td>
</tr>
<tr>
<td><img src="../screenshots/mentor-curie.png" width="300" alt="Skłodowska-Curie's capstone Ultimate-move shop"></td>
<td><img src="../screenshots/mentor-feynman.png" width="300" alt="Feynman's move-leveling panel"></td>
</tr>
<tr>
<td><img src="../screenshots/mentor-anderson.png" width="300" alt="Anderson's impurity-doping panel"></td>
</tr>
</table>

**Face the rival.** Every world narrows into a pass at its far end, and your
rival stands in it. You will see it long before you are there. The rival is a
golem, a giant of many crystals, held together by a dark aura. It fills the gap
so completely that nothing of the next world shows past it. The road runs on
behind it, and the golem is what keeps you off that road. Through World 9 its
name is always a real compound in *polycrystalline* form. That is a solid of
many small crystals, which is exactly what its body is. From World 3 on a golem
throws the attack of its world in a decohered form, such as Decohered Magnon
Wave. It works exactly like Magnon Wave, with the same quasiparticle and the
same power, and only golems throw it. The last world breaks the pattern, since
what waits in its pass is the source of the Decoherence itself.

Step to the mouth of the pass and press Space to challenge a rival. It has
something to say first, and it is worth hearing. Then you can still choose "Not
yet", and the pass stays shut. Beat it, and the pass clears. The colors of the
next world show through the gap, a board names it, and pressing Space again
takes you across.

**Walk back anytime.** The near end of every world, right where you first walked
in, is a pass too, and nobody guards it. It leads back to the world before. Turn
around there with the down arrow, and the offer to go back appears. Press Space,
or click or tap the offer. You come out at the far end of the earlier world, and
you can walk through it again whenever you like. World 1 has no world before it.
On the shore where you wake up only the sea is behind you, and there the offer
takes you to the Lab.

**Return to the Lab.** The Lab is a room that you carry with you. No road leads
there, and you can be there from every world. You can think of it as your mind
palace. Whatever you find and learn on the way gets its place in it. It is a
small room, cool and quiet, and it feels like home. In the game it is where all
the menus are, and each menu is a station on the console at the foot of the
room. Every guardian that you have met floats in the room, and a click on one
opens their panel. The game saves as you play, so there is no save button.

- **The door** leads back out to the world that you were walking last. It is the
  wide button with a road on it, in the colors of that world. After you have
  closed the game or gone back to the title screen, it leads to the start of the
  farthest world that is open to you, and in Superposition Mode to World 1.
- **Qumatex** is an index of every crystal in the game, with a note on the real
  physics behind each one. You can sort it by type. What you have not found yet
  shows as "???". After your first win over a crystal the end of the battle says
  how many of them you have met.
- **Moves** lists the attacks and the clouds that you carry. It plays each one
  on a stage of its own and tells you what its quasiparticle is.
- **Stats** shows your Energy, Momentum and Lifetime, what each one does, and
  the crystal that you are at the moment.
- **Abilities** lists the passives of your crystal. It joins the other stations
  once you have one.
- **Tutorial** keeps every tip that you have met, to read again.
- **Story** keeps every chapter of the story so far, each with its own painting.
- **Settings** holds difficulty, text, music and the rest.
- **Title Screen** takes you back to the title screen.

<table>
<tr>
<td><img src="../screenshots/hub.png" width="300" alt="The Lab, with its console of stations"></td>
<td><img src="../screenshots/hub-materialdex.png" width="300" alt="Qumatex"></td>
</tr>
</table>

## Battle basics

What you see in a fight is the following.

- **Turns** shows who swings next, in order, and so how many swings you have
  left before the other side acts.
- **Opponent** has its name over its HP. A golem has its bar across the top of
  the screen.
- **You** have your own name and HP, with a label for the cloud that is active.
  Each active passive is a halo on the ground around you.
- **Moves** lists your attacks with their power, and your clouds on a page of
  their own. Twice the power gives twice the damage. The mark `!!2x` says that
  this opponent cannot host the quasiparticle, so the hit lands at double
  damage. The line under the menu calls this "no natural defense".
- **Message line** says what just happened, in words.

The order of the swings comes from Momentum. The faster side swings first. The
more its Momentum is ahead, the more often it swings in a round, up to 5 times,
and the slower side always gets its own swing. You choose a move for each of
your swings. This holds for the moves that ask a question too, so they ask again
at every swing that you spend on them.

Energy multiplies the damage of every hit that you land, and Lifetime divides
the damage that you take. The two are exact mirrors of each other, and one point
is worth the same in both. Momentum is worth about as much, but it pays in whole
extra swings. It stops paying once you are five times faster than your opponent.

Every stat runs from 1 to a cap of 100, and Noether raises it one point at a
time. A fifth of all hits are critical hits and deal half as much damage again,
whoever throws them. Your full HP depends only on the world that you stand in,
from 23 in World 1 to 43 in World 10, whatever crystal you are. It is full again
after each battle, so a battle never costs you HP for the next one. What you
risk is qumatessence. A lost battle takes what a win would have given, never
more than you have, and a golem counts double. You keep everything else, and you
can try again.

When a battle ends, a panel says how it went, what you won or lost, and one
piece of real physics about the compound that you have just met.

The move menu shows one kind of move at a time. First come the ordinary attacks,
then the attacks that ask a question, and then your clouds. The Left and Right
keys or the arrows on the screen page between the kinds. Up and Down move a
light over the moves, and Space or Enter uses the one that is lit.

For the full mechanics, with every move, the hybrids and what each guardian
teaches, see these pages.

- [Quasiparticles & moves](quasiparticles.md)
- [Crystals](crystals.md)
- [Hybrid materials](hybrids.md)
- [Guardians](guardians.md)
- [The Ultraquantum edition](ultraquantum.md), with its meter, its state, its
  new offers and all its prices
- [The story](storyline.md), which spoils the whole plot, including the
  ending

All of it also stands in **[the player's guide](../guide.pdf)**, an illustrated
book to print or to keep. You can [read the guide
online](https://joselado.github.io/world_of_quantum_materials/guide/) too, on a
phone, a tablet or a computer. Both have the controls and the rules, a chapter
for each world with its wild crystals and its golem, and a profile of every
guardian. They also have the full lists of moves, crystals and hybrids, and the
ending in a sealed part at the back.

## The Ultraquantum edition

When you have walked the whole road, there is a second one. The **Ultraquantum
edition** is an extension of the game, with the same ten worlds in an
ultraquantum version. They lie in a deep night at first and get brighter from
world to world, and each one has a name of its own there. The crystals in them
are much stronger than the ones that you know.

- **The ultraquantum state.** Beside your crystal stands a meter, and you fill
  it by putting three things in the right order. Then the state begins, your
  life (your HP) is several times larger, and your attacks get an ultraquantum
  form.
- **Mirages.** The mirage of a guardian holds the middle of every world and
  fights with the ability that the real guardian teaches. Beat it, and the real
  one has something new for you.
- **New offers of all ten guardians**, among them stronger clouds and passives,
  crystals and hybrids in ultraquantum form, and two new attacks, Maelstrom and
  Cataclysm.
- **Ultraportals** in the worlds that you already know, with a small land behind
  each one and the recipes for three hybrids that theory only predicts so far.
- **Ultraposition Mode**, a third mode where all of this is open from the start.

<table>
<tr>
<td><img src="../screenshots/uq-title.png" width="300" alt="The title screen of the Ultraquantum edition"></td>
<td><img src="../screenshots/uq-world.png" width="300" alt="The road through one of the Ultraworlds"></td>
</tr>
<tr>
<td><img src="../screenshots/uq-battle.png" width="300" alt="A fight in the ultraquantum state, with the meter beside your crystal"></td>
<td><img src="../screenshots/uq-ordering.png" width="300" alt="An ordering question, with three things to put in the right order"></td>
</tr>
</table>

**How to get there.** Press Ctrl+Alt+U on the title screen, and the same keys
bring you back. On a phone or a tablet add `?ultraquantum` to the address of the
game. Then open Bloch's panel in the Lab, press Ultraworlds, and travel to World 1.
In Story Mode he is in the Lab once you have met him in World 2.

Both versions share one run, so your crystal, your moves, your stats and your
qumatessence come with you, and nothing of the original road is lost. It is best
begun when the original story is over, since the crystals there expect somebody
strong. By then you are. [The Ultraquantum edition](ultraquantum.md) has its own
page with everything else.

## Controls

The keyboard walks, and in a question, in a battle, with a guardian and in the
Lab it also chooses. The arrows move a light there, and Space or Enter takes
what is lit. The mouse chooses everywhere. On a phone or a tablet the
touchscreen does both.

**With the mouse.** Everything on screen that offers something is clickable.
That means the Lab's stations and the guardians standing in the room, every
panel button, the prompt that appears at a pass, the answers to the question of
a wild crystal, your moves in battle, the arrows that page a long list or a
question too long for one screen, and the line in the bottom right corner of a
world that takes you back to the Lab.

**With the keyboard.**

| Key | Action |
|---|---|
| Arrow keys, on the road | Walk (Up/Down forward and back, Left/Right sideways) |
| Arrow keys, in a question, with a guardian or in the Lab | Move the light to the next answer, row, page, button or guardian that way. The first press lights the first one, in the Lab the door |
| Up / Down, in battle | Move the light over your moves |
| Left / Right, in battle | Page between kinds of move |
| Space / Enter, with something lit | Take it, as a click would |
| Space | Take whatever is offered where you stand, so talk with a guardian you have met, challenge a rival, cross a pass or carry on after a battle. On a page with a single button that leads on, such as "Got it", "Next", "Onward" or "Go on", press it. After a wrong answer, go on, and Enter does that too. On the title screen, begin |
| Enter, on the road | Return to the Lab. With a panel open it stays in the world |
| Enter, in the Lab with nothing lit | Go out by the door, back to the world you are in the middle of |
| F | Fill the screen with the game, or leave it again |

Nothing is lit when a question or a guardian's panel opens, so a key that is
still held from the walk takes nothing. In a battle the light stays on your move
from one turn to the next. A fainter light means that a press gives nothing at
the moment, as with an offer that you cannot pay for. Moving the mouse puts the
light out. After a panel closes, let go of an arrow and press it again to walk
on. In the Lab the light comes back to the button or the guardian that you
opened.

**On a touchscreen.** Four arrows stand in the bottom left corner of every
world. Hold one and you walk, exactly as with the same key on a keyboard, and
slide from one arrow to another to turn. Tap the line in the bottom right corner
to return to the Lab, and tap anywhere to leave the summary after a battle.
Everything else is a tap, and a touch just beside a button counts too. The
arrows appear by themselves on a phone or a tablet, and the Settings station
turns them on or off. The small button in the top right corner fills the whole
screen with the game, and brings the browser back when you press it again. The
game is played with the phone on its side, and it asks you to turn the phone
otherwise.

**In the Ultraquantum edition** a wheel stands beside your crystal in an
ultraquantum fight. Click or tap the small question mark on it for an ordering
question, and press the three things one after the other in the right order.
Press the last one again to take it back. Press the wheel itself to begin the
ultraquantum state, and again to end it. With the keyboard, Up and Down take the
light from your moves on to the wheel and its question mark. On the title screen
Ctrl+Alt+U changes between the two versions.

Everything else is in the Lab, each in a station of its own. There you find your
moves and stats, the tutorial, the story so far and the settings.

## Settings

In the Lab, click the **Settings** station. The settings come in four groups,
Gameplay, Story, Presentation and Sound, and you switch between them at the top
of the panel. Each setting is a row, with all its values beside its name. Click
a value to pick it. The one on the lit violet plate is the one that you have
now.

**Gameplay.**

- **Difficulty.** B.Sc., M.Sc., or Ph.D. It sets how strong, how fast and how
  durable every opponent is. You can change it in the middle of the road as
  often as you like, and it applies from your next battle.
- **Enemy Density.** Low, Normal, High, or Very High. It sets how many wild
  crystals a world holds at once, and so also how many come back after you have
  fought them. It takes effect on the next map. The door of the Lab leads back to
  the map that you left, and that one stays as it is.
- **World Size.** Nano, Meso, or Macro. Every world keeps its own shape and
  changes how big it is. Macro roads are three times as wide and three times as
  long, and Nano ones are a short walk through the same place. Crystals and
  qumatessence are spread at the same rate either way, so a bigger world holds
  more of both. A battle zooms into the place where you stand, and the smaller
  the world, the larger the land around you. It takes effect on the next map, as
  for the Enemy Density.

**Story.**

- **Story Screens.** On or Off. They are the opening story of a world, what a
  rival says before its fight, and the story between two worlds. Off, none of
  them stops you on the way, and nothing is lost. All of it still fills into the
  Story station of the Lab, where you can read it at any time.
- **Text Length.** Brief or Detailed. It sets how long the texts are that you
  meet on the way. These are the story screens, the tutorial popups, the panels
  of the guardians, the physics note after a battle, and what a quasiparticle is
  at the Moves station. Brief, the default, has about a third of the words, and
  Detailed is the full text. A text of one sentence reads the same either way.
  The Story, Tutorial and Qumatex stations of the Lab always hold the full text.
- **Tutorial Tips.** On or Off. They are the popups that explain a feature the
  first time it comes up. Off, they still fill into the Tutorial station of the
  Lab at the same moments, so you can read any of them later. This is useful on
  a second walk, or whenever you would rather not be stopped.

**Presentation.**

- **Text Size.** Compact, Normal, or Large. It applies at once to every menu and
  dialogue in the game. On a phone or a tablet it starts at Large, where the
  screen is smallest, and on anything else at Normal. Once you pick a size
  yourself, the game keeps it.
- **Language.** English or Suomi (Finnish), for every text in the game. It
  applies at once. The game asks for it the first time that you open it, and you
  can change it here later. The language belongs to the browser and not to a
  save, so you can change it in the middle of a run. This page and the documents
  that it links to are in English.
- **Full Screen.** On or Off. On, the game fills the whole screen and not only a
  tab of the browser. Press **F** anywhere in the game to switch it, and Esc
  leaves it again. It applies at once. It is the one setting that the game does
  not remember, because a browser only gives a page the whole screen when you
  ask for it yourself. On a phone or a tablet the button in the top right corner
  of the screen does the same. An iPhone gives no page the whole screen, so
  there the button and this row tell you how to put the game on the home screen,
  where it opens without the browser. Where another browser refuses, they tell
  you to try a different one.
- **Touch Controls.** Auto, On, or Off, for the walking arrows in the corner of
  the world. Auto shows them when you play on a touchscreen and leaves them off
  otherwise. The keyboard works whichever way it is set. It takes effect the
  next time that you enter a world.

**Sound.**

- **Music Style.** Classic, Modern, or Mute. The first two are two soundtracks
  for the same road. Classic is the original chiptune style. Modern has its own
  music for every world and every battle, played by an orchestra, a choir and a
  rock band. Mute is no music at all. It applies at once, and the game remembers
  it.
- **Music Volume.** Low, Medium, or Full. It sets how loud that music plays.
- **Effects Volume.** Off, Low, Medium, or Full. It sets how loud the game
  itself is, meaning attacks, right and wrong answers, pickups, victories and
  the buttons. It leaves the music alone, and Mute leaves these sounds alone, so
  you can keep either one without the other.

![Settings panel](../screenshots/settings.png)

## Tutorial

Short tips appear one at a time, right when a feature first comes up. You get
one on entering the Lab, at your first steps, your first wild crystal, your
first battle and your first guardian. In the Lab, click **Tutorial** to read any
of them again. There is also a topic for what each guardian teaches, for the
Settings station, and for Story Mode vs. Superposition Mode. In Story Mode the
list fills in as you go, and in Superposition Mode every topic is there from the
start. If you would rather not be stopped, the Settings station turns the popups
off, and the list still fills in.

![A tutorial tip introducing the guardians](../screenshots/tutorial-tip.png)

## Story Mode vs. Superposition Mode

Before you begin, the title screen asks you to pick a mode.

- **Story Mode** is the road from its beginning. You start in World 1, defeat
  the rival of each world to open the next one, and meet the guardians one after
  the other. If this is your first time here, it is the one to take.
- **Superposition Mode** has everything open at once, which may feel natural to
  you. It begins where Story Mode ends. All ten golems have fallen, so every
  pass is open and you can walk through all the worlds one after the other. At
  the far end of World 10 you can stand any golem up again and fight it, and it
  stays there until you have beaten it. The wild crystals are as strong as they
  ever get. You have met every guardian, and all that they teach is unlocked.
  Every stat starts at its cap of 100, and every move is unlocked and at its
  highest level. Your HP follows the world that you stand in. Bloch offers every
  world immediately, and Dresselhaus, Majorana and Anderson offer every crystal
  in the game. Several starting picks are random, so a new run here rarely
  begins twice in the same way. The story has been told here, so all of it is
  open to read in the Story station of the Lab. The story screens start switched
  off, and the Settings station switches them back on, to hear what a golem says
  before its fight.

![Title screen's Story Mode / Superposition Mode picker](../screenshots/title.png)
![Bloch's teleport hub with every world unlocked in Superposition Mode](../screenshots/superposition-bloch.png)

Pick Superposition Mode when you would rather look around than walk the road.
You can visit a later world, try what a guardian teaches, or find out how a
hybrid plays. The two modes keep separate saves, so your story run is still
there when you come back to it.
