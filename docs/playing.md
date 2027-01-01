# How to play

This page has everything about playing the game, from starting it to the last
setting. The [first page](../README.md) tells what the game is about, and the
pages on [moves](quasiparticles.md), [crystals](crystals.md),
[hybrids](hybrids.md) and [guardians](guardians.md) have the full lists.

## Play it

**In your browser**, with nothing to install.

**https://joselado.github.io/world_of_quantum_materials/?ultraquantum**

This address opens the Ultraquantum edition. [Without its last
word](https://joselado.github.io/world_of_quantum_materials/) it opens the original game, on the same run.

Watch the trailer of the edition,
[ultraquantum-trailer.mp4](https://joselado.github.io/world_of_quantum_materials/ultraquantum-trailer.mp4),
or its thirty-second cut,
[ultraquantum-trailer-30s.mp4](https://joselado.github.io/world_of_quantum_materials/ultraquantum-trailer-30s.mp4).

Runs in any current browser on Windows, macOS or Linux, with no account, no
download and nothing to install, so a locked-down university machine plays it
as happily as your own laptop. You only need to be online to open it. No
graphics card? The game notices and draws with the browser's own canvas
instead, and if it ever guesses wrong, add `?renderer=canvas` or
`?renderer=webgl` to the address. With a graphics card the picture is drawn
sharp at your screen's own resolution. If that ever feels slow, add `?scale=1`
to the address for the lightest picture.

**As an app.** On a phone, open the link and choose "Add to Home Screen" (or
"Install") in the browser's menu. The game then has its own icon and opens
without the browser around it, which is the way to have the whole screen on an
iPhone. A computer's Chrome or Edge offers the same in the address bar. The
installed game may start with a save of its own.

**Offline, as a single file.** Download
[`world_of_quantum_materials.html`](https://joselado.github.io/world_of_quantum_materials/world_of_quantum_materials.html)
(right-click the link, "Save Link As...") and open it by double-clicking it.
Every sprite and every note is drawn and played by code, so the whole game
lives in that one file, and once it is on your machine it never touches the
network again.

**From the source**, if you want to read or change the game. Install
[Node.js](https://nodejs.org) 18+, then run this from the repo root.

```
npm run play
```

That installs what it needs on first run and opens the game. Same command on
Windows, macOS and Linux.

Your progress is saved in the browser you play in (or, for
`world_of_quantum_materials.html`, in the browser you open it with), so it
stays on that machine, and clearing your browsing data clears it. There are no
accounts and nothing is sent anywhere.

## How it plays

**Explore.** You walk through each world, and the view stays close behind you, in
three dimensions or nearly so. The ground has the shape of its own physics, so it is
worth reading. In the mean-field world a wood splits an open field into two halves
of different colors. There is no way across until the trees end. In the
tight-binding world you cross open sand between rows of palms. In the topological
world you follow the borders between colored domains. On the ice of the
superconductivity world you wind between vortex pits. In the entanglement world you
cross a canyon on ridges that are joined by bridges of rock. To hold one direction
is not enough to reach the far end. Pickups of qumatessence, the currency of the
game, lie along the way, often off the road and worth the detour. A world that you
have picked clean fills again as you walk in it, always where you are not looking.

The ten worlds are one road through one landscape. The road climbs low rises and
dips into hollows, and it stands a step above the land beside it. Hills close in
on it at both ends of a world. With every world the land looks harder to survive.
First comes summer forest, then a desert of palms in straight rows, and then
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

**Get ambushed.** Touch a wild crystal, and it speaks before it fights. It asks you
one short physics question from the course. A right answer gives you a power boost
for the battle, and a wrong one weakens you. You can also say "Let me pass" and walk
on, which costs nothing and gives nothing. After a wrong answer the right one stays
lit until you have read it, so every question leaves you with something. Every
compound also looks like itself. It is drawn in the crystal habit of its real
lattice. A cubic compound is a blocky cube, and a monolayer is a thin sheet floating
over its own shadow. Each one has its own tilt, proportions and tint. You will not
mistake a wild Chromium for the Nickel Oxide beside it.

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

**Battle.** A fight takes place where you met, with the same trees, water or rock
around you. Both sides take turns, and the Momentum of each crystal sets the
order. The faster side goes first, and if it is fast enough it swings more than
once in a round. Every swing is a choice of its own, so a fast crystal picks a
fresh move for each one. Every attack is a real quasiparticle, and a material can
only learn the attacks that its own physics supports. A plain band insulator never
gets a magnon move, because it has no magnetic order to carry one. When the
physics of a defender cannot host the quasiparticle of a move, the hit lands at
**double damage**. This is the only rule between types in a battle, and it holds
for you as well. [Quasiparticles & moves](quasiparticles.md) has the full list of
moves, and which types of crystal can use each one.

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

**Grow.** A guardian waits partway through each world, ten of them in all. You
spend your qumatessence with them, and each one teaches another way to bend the
usual rules. Each of them greets you the first time that you reach their row.
After that you can walk back to them at any time and press Space to talk again.
Every guardian that you have met also stands in the Lab, one click away.
[Guardians](guardians.md) tells what each one does.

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
<td><img src="../screenshots/mentor-landau.png" width="300" alt="Landau's quiz-gated Analytic move shop"></td>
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

**Face the rival.** Every world narrows into a pass at its far end. You will see
what stands in it long before you are there. It is a gigantic golem of many
crystals, held together by a dark aura. It fills the gap so completely that nothing
of the next world shows past it. The road runs on behind it, and the golem is what
keeps you off that road. Through World 9 its name is always a real compound in
*polycrystalline* form. That is a solid of many small crystals, which is exactly
what its body is. Each one has something to say before the fight, and it is worth
hearing. The last world breaks the pattern, since what waits in its pass is the
source of the Decoherence itself. Step to the mouth of the pass and press Space to
challenge a rival. When it has spoken you can still say "Not yet", and the pass
stays shut. Beat it, and the pass clears. The colors of the next world show through
the gap, a board names it, and pressing Space again takes you across.

**Walk back anytime.** The near end of every world, right where you first walked
in, is a pass too, and nobody guards it. It leads back to the world before. In
World 1 it is a door back to the Lab, at the south end of the shore where you wake
up. Turn around there with the down arrow, and the offer to go back appears. Press
Space, or click or tap the offer. You come out at the far end of the earlier world,
and you can walk through it again whenever you like.

**Return to the Lab.** World 0, the Lab, is your home, one quiet room with a console
of stations at its foot. Every guardian that you have met floats in the room. A
click on one opens their panel, and you do not have to travel for it. The game saves
as you play, and there is no save button.

- **The door** leads back out to the world that you were walking last. It is the
  wide button with a road on it, in the colors of that world.
- **Qumatex** is an index of every crystal in the game, with a note on the real
  physics behind each one. You can sort it by type. What you have not found yet
  shows as "???". After your first win over a crystal the end of the fight says
  how many of them you have met.
- **Moves** plays any move that you carry on a stage of its own, and tells you what
  its quasiparticle actually is.
- **Stats** shows your Energy, Momentum and Lifetime, what each one does, and the
  crystal that you are at the moment.
- **Abilities** lists the passive abilities that your crystal runs. It joins the
  console once you have one.
- **Tutorial** keeps every tip that you have met, to read again.
- **Story** keeps every chapter of the story so far, each with its own painting.
- **Settings** holds difficulty, text, music and the rest.
- **Title Screen** takes you back to the title screen.

<table>
<tr>
<td><img src="../screenshots/hub.png" width="300" alt="World 0, the Lab"></td>
<td><img src="../screenshots/hub-materialdex.png" width="300" alt="Qumatex"></td>
</tr>
</table>

## Battle basics

What you see in a fight is the following.

- **Turns** shows who swings next, in order, and so how many swings you have
  left before the other side acts.
- **Opponent** has its name over its HP. A golem carries its bar across the top
  of the screen.
- **You** have your own name and HP, with a label for the cloud at work. Each
  active passive is a halo on the ground around you.
- **Moves** lists your attacks and their power. The mark `!!2x` says that this
  opponent cannot host the quasiparticle, so the hit lands at double damage.
- **Message line** says what just happened, in words.

Turn order runs on Momentum. The faster side swings first, and swings again (up
to 5 times a round) the more its Momentum outpaces the other side's, while the
slower side always still gets its own hit. Each of your swings is a separate
choice from the move menu. That applies to the quiz-gated moves too, so every
swing you spend on one asks its question again. Energy multiplies the damage
every blow you land deals, and Lifetime divides down the damage you take. The
two are exact mirrors of each other, worth the same per point. Momentum is
worth about as much, but it pays differently, in whole extra swings rather than
smoothly, and it stops paying once you are five times faster than whatever you
are fighting.

Every stat runs from 1 to a cap of 100, raised one point at a time at Noether's
shop. A fifth of all hits land as a critical hit for half again the damage,
whoever throws them. HP is fully healed after each battle, so what you risk
from one fight to the next is qumatessence, not HP. A lost fight takes what a
win would have given, and a golem counts double. When a battle ends, a panel
says how it went, what you won or lost, and one piece of real physics about the
compound you just fought.

The move menu shows one kind of move at a time (ordinary attacks, the
quiz-gated ones, and the clouds you cast on yourself), with the Left/Right
keys or the on-screen arrows to page between kinds. Up and Down move a light
over the moves, and Space or Enter throws the one that is lit.

For the full mechanics, meaning every move and which crystals can use it,
hybrid materials, and what each guardian teaches, see these pages.

- [Quasiparticles & moves](quasiparticles.md)
- [Crystals](crystals.md)
- [Hybrid materials](hybrids.md)
- [Guardians](guardians.md)
- [The Ultraquantum edition](ultraquantum.md), with its meter, its state, its
  new offers and all its prices
- [The story](storyline.md), which spoils the whole plot, including the
  ending

All of it is also collected in **[the player's guide](../guide.pdf)**, an
illustrated book you can print. You can also
[read the guide online](https://joselado.github.io/world_of_quantum_materials/guide/),
on a phone, a tablet or a computer. Both have the controls and the rules, a chapter
for each world with its wild crystals and its golem, a profile of every
guardian, the full lists of moves, crystals and hybrids, and the ending in a
sealed part at the back.

## The Ultraquantum edition

When you have walked the whole road, there is a second one. The **Ultraquantum
edition** is an extension of the game, with the same ten worlds in an
ultraquantum version. They lie in a deep night at first and get brighter from
world to world, and each one has a name of its own there. The crystals in them are
much stronger than the ones you know.

- **The ultraquantum state.** Beside your crystal stands a meter, and you fill
  it by putting three things in the right order. Then the state begins, your
  life is several times larger, and your attacks get an ultraquantum form.
- **Mirages.** The mirage of a guardian holds the middle of every world and fights
  with the ability that the real guardian teaches. Beat it, and the real one has
  something new for you.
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

Both versions share one run, so your crystal, your moves, your stats and your
qumatessence come with you, and nothing of the original road is lost. It is best
begun when the original story is over, since the crystals there expect a strong
player. [The Ultraquantum edition](ultraquantum.md) has its own page with
everything else.

## Controls

The keyboard walks, and in a question, in a battle, with a guardian and in the
Lab it also chooses. The arrows move a light there, and Space or Enter takes what
is lit. The mouse chooses everywhere. On a phone or a tablet, a finger does both.

**With the mouse.** Everything on screen that offers something is clickable.
That means the Lab's stations and the guardians standing in the room, every
panel button, the prompt that appears at a pass, the answers to a wild
crystal's question, your moves in battle, the arrows that page a long list or a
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
| Enter, on the road | Return to the Lab (World 0). With a panel open it stays in the world |
| Enter, in the Lab with nothing lit | Go out by the door, back to the world you are in the middle of |
| F | Fill the screen with the game, or leave it again |

Nothing is lit when a question or a guardian's panel opens, so a key you still
hold from the walk takes nothing. In a battle the light stays on your move from
one turn to the next. A fainter light means that a press gives nothing at the
moment, as with an offer you cannot pay for. Moving the mouse puts the light
out. After a panel closes, let go of an arrow and press it again to walk on. In
the Lab the light comes back to the button or the guardian that you opened.

**On a touchscreen.** Four arrows sit in the bottom left corner of every world.
Hold one and you walk, exactly as if you were holding the matching key, and
slide your thumb onto another one to turn. Tap the line in the bottom right
corner to return to the Lab, and tap anywhere to leave the summary after a
battle. Everything else is a tap, and a touch just beside a button counts too.
The arrows appear on their own when you open the game on a phone or a tablet,
and the Settings station can turn them on or off by hand. The small button in the
top right corner of the screen fills the whole screen with the game, and brings
the browser back when you press it again. A phone is held sideways to play, and
the game asks you to turn it otherwise.

**In the Ultraquantum edition** a wheel stands beside your crystal in an
ultraquantum fight. Click or tap the small question mark on it for an ordering
question, and press the three things one after the other in the right order.
Press the last one again to take it back. Press the wheel itself to begin the
ultraquantum state, and again to end it. With the keyboard, Up and Down take the
light from your moves on to the wheel and its question mark. On the title screen Ctrl+Alt+U changes
between the two versions.

The Lab is where everything else lives, meaning your moves and stats, tutorial
replays, the story so far, and settings, each its own station in the room (see
"Return to the Lab" above).

## Settings

In the Lab, click the **Settings** station. The settings come in four groups,
Gameplay, Story, Presentation and Sound, and you switch between them at the top
of the panel. Within a group each setting is a row, with every value it can
take laid out beside its name. Click a value to pick it, and the one on the lit
violet plate is the one you are playing with.

**Gameplay.**

- **Difficulty.** B.Sc., M.Sc., or Ph.D., how strong, how fast and how durable
  every opponent is. Meant to be changed mid playthrough rather than picked
  once, and it applies to your very next battle.
- **Enemy Density.** Low, Normal, High, or Very High, if wild crystals feel too
  sparse (or too frequent) along the path. Sets how many crystals a world holds
  at once, so it also governs how many drift back in after you have fought
  them. Takes effect the next time you enter or re-enter a world.
- **World Size.** Nano, Meso, or Macro. Every world keeps its own shape and
  changes how big it is. Macro roads run three times as wide and three times as
  far, and Nano ones are a brisk run through the same place. Crystals and
  qumatessence are spread through it at the same rate either way, so a bigger
  world holds proportionally more of both. A battle zooms into the place where
  you stand, and the smaller the world, the larger the land around you. Takes
  effect the next time you enter a world.

**Story.**

- **Story Screens.** On or Off, whether a world's opening lore, a rival's taunt
  and the beat between worlds stop you as you play. Turning them off loses
  nothing, since everything they would have shown fills into the Lab's Story
  station just the same, waiting there whenever you want to read it.
- **Text Length.** Brief or Detailed, how much the text you meet while playing
  says. This covers those story screens, the tutorial popups, the guardians'
  own panels (what a guardian says when you walk up, and the physics under a
  stat at Noether's or under a destination at Bloch's), the physics note after
  every battle, and what a quasiparticle is at the Lab's Moves station. Brief,
  the default, says each one in about a third of the words, and Detailed is the
  full text. Anything already a sentence long reads the same either way. The
  Lab's Story, Tutorial and Qumatex stations always hold the full text,
  whichever you pick.
- **Tutorial Tips.** On or Off, the popups explaining a feature the first time
  it comes up. Off, they still fill into the Lab's Tutorial station on exactly
  the same schedule, so you can read any of them at your own pace. Handy on a
  second playthrough, or any time you would rather not be stopped.

**Presentation.**

- **Text Size.** Compact, Normal, or Large. Applies immediately to every menu
  and dialogue in the game. On a phone or a tablet it starts at Large, where
  the screen is smallest, and on anything else at Normal. Once you pick a size
  yourself, that is the one the game keeps.
- **Language.** English or Suomi (Finnish), for every text in the game. Applies
  immediately. The game asks for it the first time you open it, and this is
  where you change it later. The language belongs to your browser and not to a
  save, so you can change it in the middle of a run. This page and the
  documents it links to are in English.
- **Full Screen.** On or Off, whether the game fills the whole screen instead
  of sitting inside a browser tab. Press **F** anywhere in the game to switch
  it, and Esc leaves it again. Applies immediately. It is the one setting the
  game does not remember between sessions, because a browser only gives a page
  the whole screen when you ask for it yourself. On a phone or a tablet the
  button in the top right corner of the screen does the same. An iPhone gives
  no page the whole screen, so there the button and this row tell you how to
  put the game on your home screen, where it opens without the browser. Where
  another browser refuses, they tell you to try a different one.
- **Touch Controls.** Auto, On, or Off, the walking arrows in the corner of the
  world. Auto puts them there when you are playing on a touchscreen and leaves
  them off otherwise. The keyboard keeps working whichever way it is set. Takes
  effect the next time you enter a world.

**Sound.**

- **Music Style.** Classic or Modern, two soundtracks for the same road.
  Classic is the original chiptune style. Modern has its own music for every
  world and every battle, played by an orchestra, a choir and a rock band. Or
  Mute for no music at all. Applies immediately, and is remembered between
  sessions.
- **Music Volume.** Low, Medium, or Full, how loud that music plays.
- **Effects Volume.** Off, Low, Medium, or Full, how loud the game itself is.
  That means attacks, right and wrong answers, pickups, victories and the
  buttons. It leaves the music alone, and Mute leaves these sounds alone, so
  you can keep either one without the other.

![Settings panel](../screenshots/settings.png)

## Tutorial

Short tips appear one at a time, right as each feature first comes up. You get
one on entering the Lab, at your first steps, your first encounter, your first
battle and your first guardian. In the Lab, click **Tutorial** to reread any of
them, alongside a topic for every guardian's ability, the Settings station, and
Story Mode vs. Superposition Mode. In Story Mode the list fills in as you play,
and in Superposition Mode every topic is listed from the start. If you would
rather not be stopped by the popups at all, the Settings station turns them
off, and the list still fills in as you reach each one.

![A tutorial tip introducing the guardians](../screenshots/tutorial-tip.png)

## Story Mode vs. Superposition Mode

Before you begin, the title screen asks you to pick a mode.

- **Story Mode** is the road from its beginning. You start at World 1, defeat the
  rival of each world to open the next one, and meet the guardians one after the
  other.
- **Superposition Mode** has everything open at once, which may feel natural to you.
  There is no story to work through first. You have met every guardian, and all that
  they teach is unlocked from the moment you start. Every stat starts at its cap of
  100, and every move is unlocked and leveled to its ceiling. Your HP follows the
  world that you stand in. Bloch offers every world immediately, and Dresselhaus,
  Majorana and Anderson offer every crystal in the game. Several starting picks are
  random, so a new run here rarely begins twice in the same way. The story screens
  start switched off, since there is no road to walk through. The whole story still
  stands in the Story station of the Lab, and the Settings station switches the
  screens back on.

![Title screen's Story Mode / Superposition Mode picker](../screenshots/title.png)
![Bloch's teleport hub with every world unlocked in Superposition Mode](../screenshots/superposition-bloch.png)

Pick Superposition Mode when you would rather look around than walk the road. You
can visit a later world, try what a guardian teaches, or find out how a hybrid
plays. The two modes keep separate saves, so a story run waits for you while you
explore.
