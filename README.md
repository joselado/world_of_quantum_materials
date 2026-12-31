# World of Quantum Materials

**You are a quantum material.** A browser-based role-playing game that teaches
Aalto University's [*Advanced Quantum
Materials*](https://github.com/joselado/Advanced_Quantum_Materials_2027) course
from the inside. You start as Silicon, walk ten worlds (one per course topic),
and battle the real compounds that ambush you, using only the quasiparticles
your own lattice can host. Every attack is a genuine excitation (magnons,
phonons, spinons, Majorana modes), and it lands at **double damage** on a
material whose physics cannot host it, so winning means knowing which phase you
are facing. Meanwhile a "Decoherence" is stripping the worlds of their
protected properties, and you are the one walking each phase of matter back
into shape.

![Title screen](screenshots/title.png)

## Play it

**In your browser**, with nothing to install.

**https://joselado.github.io/world_of_quantum_materials/**

Watch the trailer,
[trailer.mp4](https://joselado.github.io/world_of_quantum_materials/trailer.mp4),
or its thirty-second cut,
[trailer-30s.mp4](https://joselado.github.io/world_of_quantum_materials/trailer-30s.mp4).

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

## The premise

**You are a quantum material yourself**, the same kind of matter the wild
encounters are drawn from, starting out as Silicon. A "Decoherence" is
spreading through these worlds, causing them to lose their protected
properties, and you are the one walking through each phase of matter to
stabilize it again. The Decoherence has a source, and it waits at the end of
the road.

## How it plays

**Explore.** You walk each world over the shoulder, in pseudo-3D, the camera
following close behind. Every world's layout echoes its own physics, not just
its scenery. There is an open field that a wood splits into two differently
colored halves, with no way back across until the trees end, in the mean-field world,
open sand you cross between rows of palms in the tight-binding world, a network
of colored domains you trace the boundary of in the topological world, an ice
sheet you cross by winding between vortex pits in the superconductivity
world, and a canyon you cross on ridges joined by bridges of rock in the
entanglement world. Reaching the far end means reading that shape, not just
holding one direction. Pickups of qumatessence (the in-game currency) are
tucked along the way, often off the road and worth the detour, and a world you
have picked clean quietly refills as you walk it, always out of sight.

The ten worlds are one road through one landscape. The road climbs low rises
and dips into hollows, hills close in on it at both ends of a world, and it
stands a step above the land beside it. That land looks less survivable with
every world. First comes summer forest, then a desert of palms in straight
rows, sunken plains of broken rock, a flood under a storm, black water between
ice floes, broken rock and open sea, a canyon, lakes at dusk, a sea of lava under a
volcano, and at the end terrain that reshapes itself around you. The next world already
stands on the horizon ahead, pale in the mist, and you walk toward it until you
are in it.

<table>
<tr>
<td><img src="screenshots/overworld.png" width="300" alt="World 1, the Mean Fields"></td>
<td><img src="screenshots/biome-landau.png" width="300" alt="World 4, the Storm Flats"></td>
</tr>
<tr>
<td><img src="screenshots/biome-network.png" width="300" alt="World 7, the Entangled Canyon"></td>
<td><img src="screenshots/biome-cracked.png" width="300" alt="World 9, the Defective Volcano"></td>
</tr>
</table>

**Get ambushed.** Bump into a wild crystal and it starts a conversation, not
just a fight. It asks a short physics question pulled straight from the course
material. Answer correctly and you go into battle with a power boost, answer
wrong and you are weakened, or just say "let me pass" and walk on with no
consequence either way. After a wrong answer the right one stays lit until you
have read it, so every question leaves you with something. Every compound has
its own look too, drawn in the crystal habit its real lattice grows in (a cubic
compound is a blocky cube, a monolayer a thin sheet floating over its own
shadow), with its own tilt, proportions and tint, so a wild Chromium reads as
its own crystal standing next to the Nickel Oxide beside it.

<table>
<tr>
<td><img src="screenshots/encounter.png" width="300" alt="A wild Nickel Oxide asks a physics question mid-encounter"></td>
<td><img src="screenshots/encounter-topological.png" width="300" alt="A wild Bi2Te3 asks a topological physics question"></td>
</tr>
<tr>
<td><img src="screenshots/encounter-supercon.png" width="300" alt="A wild Aluminum asks a superconductivity question"></td>
<td><img src="screenshots/encounter-tensornet.png" width="300" alt="A wild Herbertsmithite asks a physics question"></td>
</tr>
</table>

**Battle.** A fight takes place right where you met, with the same trees, water
or rock around you. It is turn-based, speed-ordered by your crystal's Momentum
stat, and the faster side does not just go first, it swings more than once a
round if it is fast enough. Every swing is its own pick, so a fast crystal
chooses a fresh move for each one. Every attack is a real quasiparticle, and
every material can only ever learn the attacks its actual physics supports. A
plain band insulator never gets a magnon move, since it has no magnetic order
to carry one. If a defender's own physics cannot host your move's quasiparticle
at all, it lands at **double damage**, the one type-interaction rule in battle.
See [Quasiparticles & moves](docs/quasiparticles.md) for the full move list and
which crystal types can use each one.

<table>
<tr>
<td><img src="screenshots/battle.png" width="300" alt="Battle against a wild crystal in the Mean Fields, the move menu open"></td>
<td><img src="screenshots/battle-boss.png" width="300" alt="Battle against a rival, a gigantic golem"></td>
</tr>
<tr>
<td><img src="screenshots/battle-mismatch.png" width="300" alt="A magnon pulse lands with no natural defense against it"></td>
<td><img src="screenshots/battle-victory.png" width="300" alt="Victory screen with the physics blurb"></td>
</tr>
</table>

**Grow.** Spend the qumatessence you win and pick up at the guardians waiting
partway through each world, ten in all, each teaching a different way of
bending the game's usual rules. Each one greets you the first time you reach
their row, and once you have met them you can walk back up to them any time and
press Space to talk again. Every guardian you have met also stands in the Lab,
one click away. See [Guardians](docs/guardians.md) for what each one does.

<table>
<tr>
<td><img src="screenshots/mentor-noether.png" width="300" alt="Noether's shop"></td>
<td><img src="screenshots/mentor-bloch.png" width="300" alt="Bloch's teleport hub"></td>
</tr>
<tr>
<td><img src="screenshots/mentor-dresselhaus.png" width="300" alt="Dresselhaus's transmutation panel"></td>
<td><img src="screenshots/mentor-majorana.png" width="300" alt="Majorana's hybrid-material panel"></td>
</tr>
<tr>
<td><img src="screenshots/mentor-landau.png" width="300" alt="Landau's quiz-gated Analytic move shop"></td>
<td><img src="screenshots/battle-analytic-move.png" width="300" alt="One of Landau's Analytic moves asking a physics question mid-battle"></td>
</tr>
<tr>
<td><img src="screenshots/mentor-curie.png" width="300" alt="Skłodowska-Curie's capstone Ultimate-move shop"></td>
<td><img src="screenshots/mentor-feynman.png" width="300" alt="Feynman's move-leveling panel"></td>
</tr>
<tr>
<td><img src="screenshots/mentor-anderson.png" width="300" alt="Anderson's impurity-doping panel"></td>
</tr>
</table>

**Face the rival.** Every world narrows into a pass at its far end, and you
will see what stands in it long before you get there. It is a gigantic golem of
many crystals, held together by a dark aura, standing on the road that runs on
behind it and filling the gap so completely that nothing of the next world
shows past it. The road is always there, and the golem is what keeps you off
it. Through World 9 its name is always a real compound in *polycrystalline*
form (a solid of many small crystals, which is just what the golem's body is),
and each one has something to say before you fight it. The last world breaks
the pattern, since what waits in its pass is the source of the Decoherence
itself. Step to the mouth of the pass and press Space to challenge a rival. You can
still say "Not yet" when it has spoken, and the pass stays shut.
Beat it and the pass clears. The next world's colors show through the gap, a
board names it, and pressing Space again crosses over.

**Walk back anytime.** The near end of every world, right where you first
walked in, is a pass too, with nobody guarding it, leading back to the world
before it (or, from World 1, a door back to the Lab). Walk up and press Space,
no menu required, and you will land back in that earlier world right at its own
far end, ready to walk forward through it again whenever you like. When you
have only just arrived, the way back takes a click or a tap, and Space joins in
after your first step.

**Return to the Lab.** World 0, the Lab, is your home base, one room with a
console of stations at its foot. Every guardian you have met floats in the room
itself, so you can click one to reopen their panel without leaving. The game
saves as you play, so there is no save button.

- **The door** leads back out to whichever world you were last walking.
- **Qumatex** is an index of every crystal in the game, sorted by type if you
  like, with a note on the real physics behind each one. What you have not
  found yet shows as "???".
- **Moves** lets you watch any move you carry play on its own stage, and read
  what the quasiparticle it throws actually is.
- **Stats** shows your Energy, Momentum and Lifetime, what each one does, and
  the form you are wearing.
- **Abilities** lists the passive abilities your crystal runs. It joins the
  console once you have one.
- **Tutorial** keeps every tip you have met, to read again.
- **Story** keeps every chapter of the story so far, each with its own
  painting.
- **Settings** holds difficulty, text, music and the rest.
- **Title Screen** takes you back to the title screen.

<table>
<tr>
<td><img src="screenshots/hub.png" width="300" alt="World 0, the Lab"></td>
<td><img src="screenshots/hub-materialdex.png" width="300" alt="Qumatex"></td>
</tr>
</table>

## The ten worlds

One world per course topic, each with its own terrain, its own wild crystals,
and a rival standing between you and the next.

| # | World | Course topic |
|---|---|---|
| 1 | The Mean Fields | Second quantization, mean-field, symmetry breaking |
| 2 | The Periodic Desert | Symmetries, tight-binding band structure |
| 3 | The Winding Borders | Topological band theory |
| 4 | The Storm Flats | Integer and fractional quantum Hall effect |
| 5 | The Vortex Glacier | Superconductivity, Nambu representation, Majoranas |
| 6 | The Restless Coast | Classical magnetism and magnons |
| 7 | The Entangled Canyon | Quantum entanglement and tensor networks |
| 8 | The Screened Lakes | Quantum magnetism, spinons, Kondo physics |
| 9 | The Defective Volcano | Excitations and defects |
| 10 | The Devouring Mirror | Machine learning for quantum materials |

The wild crystals of the last world are the hybrids, real compounds in their
own right, reached by fusing two parents at Majorana's station and found wild
nowhere else (see [Hybrids](docs/hybrids.md)). At its far end you face the
source of the Decoherence. It is not like the nine rivals before it, and what
it is, and what it wants from you, is for you to find out. See
[Crystals](docs/crystals.md) for every world's full wild-material list.

Each world has its own history, its own way the Decoherence comes for it, and
its own rival standing in the way, and the ten of them tell one story. [The
story](docs/storyline.md) is that story, world by world, from the premise to
the ending. **It spoils everything**, the final rival and the ending included,
so it is for a second playthrough or for a player who wants their bearings more
than the surprise.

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
keys or the on-screen arrows to page between kinds.

For the full mechanics, meaning every move and which crystals can use it,
hybrid materials, and what each guardian teaches, see these pages.

- [Quasiparticles & moves](docs/quasiparticles.md)
- [Crystals](docs/crystals.md)
- [Hybrid materials](docs/hybrids.md)
- [Guardians](docs/guardians.md)
- [The Ultraquantum edition](docs/ultraquantum.md), with its meter, its state, its
  new offers and all its prices
- [The story](docs/storyline.md), which spoils the whole plot, including the
  ending

All of it is also collected in **[the player's guide](guide.pdf)**, an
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
<td><img src="screenshots/uq-title.png" width="300" alt="The title screen of the Ultraquantum edition"></td>
<td><img src="screenshots/uq-world.png" width="300" alt="The road through one of the Ultraworlds"></td>
</tr>
<tr>
<td><img src="screenshots/uq-battle.png" width="300" alt="A fight in the ultraquantum state, with the meter beside your crystal"></td>
<td><img src="screenshots/uq-ordering.png" width="300" alt="An ordering question, with three things to put in the right order"></td>
</tr>
</table>

**How to get there.** Press Ctrl+Alt+U on the title screen, and the same keys
bring you back. On a phone or a tablet add `?ultraquantum` to the address of the
game. Then open Bloch's panel in the Lab, press Ultraworlds, and travel to World 1.

Both versions share one run, so your crystal, your moves, your stats and your
qumatessence come with you, and nothing of the original road is lost. It is best
begun when the original story is over, since the crystals there expect a strong
player. [The Ultraquantum edition](docs/ultraquantum.md) has its own page with
everything else.

## Controls

Play uses both the mouse and the keyboard. The mouse chooses, and the keyboard
walks. On a phone or a tablet, a finger does both.

**With the mouse.** Everything on screen that offers something is clickable.
That means the Lab's stations and the guardians standing in the room, every
panel button, the prompt that appears at a pass, the answers to a wild
crystal's question, your moves in battle, the arrows that page a long list or a
question too long for one screen, and the line in the bottom right corner of a
world that takes you back to the Lab.

**With the keyboard.**

| Key | Action |
|---|---|
| Arrow keys | Walk (Up/Down forward and back, Left/Right sideways) |
| Space | Take whatever is offered where you stand, so talk with a guardian you have met, challenge a rival, cross a pass or carry on after a battle. On a page with a single button that leads on, such as "Got it", "Next", "Onward" or "Go on", press it. After a wrong answer, go on. On the title screen, begin |
| Enter | Return to the Lab (World 0) |
| Enter, while in the Lab | Go out by the door, back to the world you are in the middle of |
| Left / Right, in battle | Page between kinds of move |
| F | Fill the screen with the game, or leave it again |

The keyboard walks, turns the pages that are only read, and accepts what is
offered where you stand. Choosing between things on screen is the pointer's
job, whether it is a move in battle, an answer to a wild crystal's question, a
station in the Lab or a button in a guardian's panel.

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
ultraquantum state, and again to end it. On the title screen Ctrl+Alt+U changes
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

![Settings panel](screenshots/settings.png)

## Tutorial

Short tips appear one at a time, right as each feature first comes up. You get
one on entering the Lab, at your first steps, your first encounter, your first
battle and your first guardian. In the Lab, click **Tutorial** to reread any of
them, alongside a topic for every guardian's ability, the Settings station, and
Story Mode vs. Superposition Mode. In Story Mode the list fills in as you play,
and in Superposition Mode every topic is listed from the start. If you would
rather not be stopped by the popups at all, the Settings station turns them
off, and the list still fills in as you reach each one.

![A tutorial tip introducing the guardians](screenshots/tutorial-tip.png)

## Story Mode vs. Superposition Mode

Before you start, the title screen asks you to pick a mode.

- **Story Mode** is the normal playthrough. You start at World 1, defeat each
  world's rival to open the next one, and meet each guardian in turn.
- **Superposition Mode** is for players who want the whole game open from the
  first minute, with no story to work through first. Every guardian is already
  met and everything they teach is unlocked from the moment you start. Every
  stat starts at its cap of 100, every move is unlocked and leveled to its
  ceiling, HP is set to whatever world you are standing in, Bloch's teleport
  hub offers every world immediately, and Dresselhaus, Majorana and Anderson
  offer every crystal in the game. Several starting picks are randomized, so a
  fresh Superposition save rarely looks the same twice. The story screens start
  switched off here, since there is no road to walk through. The whole arc
  still sits in the Lab's Story station, and the Settings station switches the
  screens back on if you want them.

![Title screen's Story Mode / Superposition Mode picker](screenshots/title.png)
![Bloch's teleport hub with every world unlocked in Superposition Mode](screenshots/superposition-bloch.png)

Pick Superposition Mode when you would rather browse than progress, to look at
a later world, try a guardian's ability, or see what a hybrid plays like,
without walking the road to it first. The two modes keep separate saves, so you
can keep a story run going and still go exploring whenever you feel like it.
