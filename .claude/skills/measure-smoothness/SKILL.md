---
name: measure-smoothness
description: Find out why world_of_quantum_materials does not feel smooth, and prove that a performance change helped without changing the picture. Use when the owner reports lag, stutter or a low frame rate, before and after any change made for speed (terrain paint, vector drawing, audio scheduling, the display scale), and whenever a new per-frame effect is added. Carries the instruments (what the music takes from the picture, frame gaps while walking on the real GPU with the CPU slowed, and a frozen-frame pixel comparison of the vector layers against Phaser's own drawing) and the traps that gave wrong answers before. Not for panel layout (verify-ui) and not for whether a look is right (visual-proof).
---

# Measuring smoothness

The owner's rule, given on 2026-11-12: a game that feels smooth matters more
than fine graphics, so a small loss of detail is acceptable when it buys frame
rate, and a redesign of how the terrain is drawn can be considered. So far no
detail had to be given up: every gain came from drawing the same triangles
with less work.

Pair this with `run-game` (the dev server, the Node 18 workaround).
`dev_notes/DEVELOPMENT.md` describes the standing checks (`perf-check`,
`frame-cost`, "Checking the vector layers"); `dev_notes/STYLE.md`'s cost rule
says what a draw call costs. This skill is the procedure around them.

## Before measuring

- Measure on the real GPU. Headless Chrome uses a software WebGL by default,
  and on that the game picks its Canvas renderer and stays at display scale 1,
  which is a different game from the one a player runs. The scripts here pass
  the Vulkan flags that reach this machine's GPU and print the renderer on
  their first line. Read that line. "swiftshader" or "canvas" means the
  numbers are not about the player's game.
- Do not edit anything under `game/src` while a headless run is going. A page
  opened after the edit loads the new code, so one run would measure two games.
  With `QM_URL` on an `npm run dev` server the page is also reloaded under the
  run.
- Look for browsers that an ended run left behind, since they go on drawing the game on the
  same card: `ps -eo pid,ppid,lstart,args | grep puppeteer/chrome | grep -v type=`. One whose
  parent is `systemd` is a leftover. With seven of them World 1 showed 13
  frames a second at 1920x1080, and about 42 without them. `game/scripts/box.sh` closes what a run leaves, so start every run with it, and stop
  only leftovers of your own runs.
- Do not measure while something else is heavy on the machine (a trailer
  capture, `component-check`, a build). Start with `uptime`: other sessions work on this
  computer too, and above a load of about 4 only the times of single calls are worth
  reading. `game/scripts/box.sh --alone` keeps our own browsers away meanwhile.
- The owner plays on this same computer. When lag is reported, ask for the hour and the
  music, and read the load of that hour first (`LC_ALL=C sar -q -f /var/log/sysstat/sa<DD>`,
  14 threads). A load of 20 to 40 is a cause of its own, beside what the game does.
- Numbers taken with the CPU slowed drift from run to run with the machine's
  temperature. Compare a change as pairs taken minutes apart, alternating
  on, off, on, off. Do not compare against a number from an hour ago.

## The instruments

All are in this skill's `scripts/` folder. They serve the game themselves;
`QM_URL` names a server that is already up.

```
cd .claude/skills/measure-smoothness/scripts
node walk-gaps.mjs ow1 ow2 ow10 ow10goal bt6r          # this machine's speed
THROTTLE=6 node walk-gaps.mjs ow1 ow10 ow10             # a CPU six times slower
THROTTLE=6 QUERY=scale=1 node walk-gaps.mjs ow1         # is the display scale the cost?
THROTTLE=6 QUERY=vectors=phaser node walk-gaps.mjs ow1  # Phaser's own drawing, as a reference
OBJECTS=1 node walk-gaps.mjs ow10goal                   # which object costs the frame
node frozen-ab.mjs title hub ow1 ow2mid ow10goal ow1panel bt1 bt6r
node arc-proof.mjs /tmp/arcs.png                        # the arc rule against Phaser's count
node ground-sweep.mjs ow1 ow3 ow3mid ow3goal ow4goal    # ground that nothing covers, and pops
node pop-sweep.mjs ow3 uq3                              # what changes at once on the land while one walks
THROTTLE=6 node work-per-frame.mjs title hub ow2mid      # ms of JavaScript a frame
THROTTLE=6 FIRST=1 node work-per-frame.mjs              # first entry to the Lab, first panels
THROTTLE=4 node walk-costs.mjs ow1 ow7                  # CPU and GPU time of every frame of a walk
THROTTLE=4 WORLDS=2,5 node stalls.mjs travel fight      # the long frames: doors, panels, the start of a fight
THROTTLE=4 WORLDS=5 PROFILE="enter world 5" node stalls.mjs travel   # what one of them is made of
CPUS=12,13 LOAD=4 node music-gaps.mjs                     # what the music takes, off, Classic and Modern
PIXELS=22 node slow-card.mjs ow1                        # what the display scale does on a slow card
```

`walk-gaps.mjs` holds the up arrow in an overworld (`ow<N>`) and stands still
elsewhere, and prints the gaps between shown frames: median, p95, p99, max and
how many were over 20, 34 and 50 ms. `ow<N>goal` stands a few tiles before the
end of the world, where the rival and the horizon are in view. Naming a world
twice walks a second, different map of it, which often reaches further.
`OBJECTS=1` times every object's own render call and lists the costliest.

`walk-costs.mjs` says whether the processor or the graphics card is the limit: it
times every frame of a walk on both. To compare two versions, run it in turns
with `GAME_DIR` on a second checkout, never at the same time, since both would
share one card. The card changes its clock by a factor of three with its load, so
only frames measured in the same minute compare, and the median of a hidden
layer against a shown one means nothing below 0.3 ms.

`stalls.mjs` times the single long frames that a frame rate hides: the title to
the Lab, the entrance of a world, a wild met, the start and the end of a fight
(`travel`, `fight`), and every move (`attacks`, or `MOVES=id,id`). It prints the
longest gap and the longest frames with their number after the act. Where the gap
is short beside a long frame #0, the gap fell outside the window: read the frame.
`PROFILE=` with a part of a label adds a CPU profile of that act by function. Run
it alone, old and new in turns with `GAME_DIR`; another run at the same time
changes its numbers by a factor of two.

`slow-card.mjs` tests the governor of the display scale on a card or a processor
made slow on purpose (`CARD`, `PIXELS`, `CPU`) and prints the drawn size and the
frame rate every two seconds.

`music-gaps.mjs` is the only one that plays the music, and the others say nothing about
it. It makes the same walk with the music off, Classic and Modern, and prints each second
from the moment a place is entered, since the Modern music makes and mixes its samples
then. It also lists the calls of the music engine that held the main thread. Run it after
any change under `game/src/audio`, and whenever the owner speaks of lag.

`frozen-ab.mjs` draws one frozen frame per scene with the vector layers on,
then with the cache off and every `FastGraphics` swapped for a plain Graphics,
and compares the two frames pixel by pixel. It exits 1 when a scene differs by
more than `ALLOW` pixels (2 by default) or when its control fails. The control
moves one object by one pixel and requires the comparison to see it.

`arc-proof.mjs` is the check for the one intended art change, the arc rule
(`art/arcs.ts`): it builds every guardian avatar, a sheet of circles and a set
of thick strokes twice in one frozen frame, with the rule and with Phaser's
hundred points, and counts the differing pixels of each pair. It keeps one
case that fails on purpose, a small circle enlarged six times.

`ground-sweep.mjs` is not about speed. It is here because it shares
`common.mjs`, and it is the check for any change to how the terrain is
painted, a faster paint included: it moves the camera forward in small steps
on a frozen clock, draws only the ground (the rows and the far country) over two background
colours, and reports every pixel the ground does not cover and every frame that pops.
`SAVE=dir` and `CMP=dir` compare two builds frame by frame. It exits 1 on
uncovered ground and carries its own control. `dev_notes/DEVELOPMENT.md`'s
"Checking the ground for holes" says how to read it and which scenes to run.

`pop-sweep.mjs` is not about speed either. It walks the real way in small steps and
reports every frame on which something on the land changes that did not move: another
shape at a distance, a stone that is there at once. Run it after any change to a
terrain material, on both roads (`ow<N>`, `uq<N>`). `dev_notes/DEVELOPMENT.md`'s
"Checking for pops" says how to read it.

Three other tools exist. `npm run perf-check` counts draw calls per world
against a budget and looks for leaked tweens; it measures work, not time, so
it is stable, and it must pass after any terrain change. `npm run frame-cost`
times every scene standing still (`QM_FRAME_THROTTLE=4` slows the CPU,
`QM_FRAME_MODES=canvas` measures the Canvas renderer; its `gpu` mode needs
`QM_FRAME_GPU_ARGS="--use-angle=vulkan --enable-features=Vulkan --enable-gpu --ignore-gpu-blocklist"`
on this machine, where the default GL backend gives no WebGL context). For where the time goes
inside a frame, take a CDP `Profiler` sample over the slow window and sum the
inclusive time by function.

## Which kind of slow it is

- The display scale, a GPU limit. `QUERY=scale=1` makes it go away. The
  governor in `art/displayScale.ts` is meant to catch this by itself.
- Frame work on the CPU. It shows with `THROTTLE=4` or `6`, and `scale=1`
  changes nothing. Two places carry it: the overworld while walking, whose
  terrain is rebuilt on every frame the camera moves, and wherever animated
  guardian avatars stand, which is the Lab (about 43 fps at x6 with all ten
  met, on 2026-11-12) and the middle of a world. Battles hold 60 fps at x6.
  World 10 is the heaviest world to walk, at 45 to 53 fps at x6.
- No GPU at all. A browser with no usable GPU (a blocklisted driver, a
  remote desktop, hardware acceleration switched off) gives the game a
  software WebGL, and the game then takes its Canvas renderer. None of the
  WebGL work applies there: the vector cache and the fast layer stand down,
  and every path is walked and filled on the CPU each frame. Measured with
  `QM_FRAME_MODES=canvas npm run frame-cost` on 2026-11-12: the overworld
  standing still is 53 fps at this CPU's speed and 14 fps at x4, where the
  Lab holds 60. Ask which renderer the owner's machine uses
  (`chrome://gpu`, or the first line `walk-gaps.mjs` prints on it) before
  concluding that a WebGL gain reaches them.
- A single stall. Building a guardian's panel (about half a second at x6,
  mostly text), a change of display scale (it re-rasterizes every `Text`), a
  scene start. These are one long gap, not a low frame rate.
- The music on the main thread. A node that is expensive to build (a convolver that is
  handed its impulse) stops the picture in the frame a piece begins, at both ends of a
  fight. `music-gaps.mjs` names the call.
- The workers of the music. They make samples for some seconds after a new world is
  entered and share the processor with the picture.
- The audio thread. Scheduled notes that are not yet sounding still cost it.
  Measure it per thread (`/proc/<pid>/task/*/stat`), not from the frame rate.

Ask the owner where the lag was felt (walking, a battle, opening a panel)
before optimizing: the three have different causes.

## Reading the numbers

- Look at what was measured once, with a screenshot. The title screen loads the
  empty save over whatever a script has seeded, so a Lab measured after it had
  no guardian in it and read 0.3 ms a frame (`common.mjs` seeds again at every
  scene now).
- `scene.start` called from outside the game loop builds the scene on the spot,
  not in a frame, so a build has to be timed around the call.

- A gap is what a player sees. A "busy stretch" in a CPU profile is not: at a
  slowdown every frame runs into the next, and the profile shows 300 ms of
  work where the screen shows steady 33 ms frames. This was read as a stall
  once.
- Gaps come in steps of the display's refresh: 17, 33, 50 ms at 60 Hz.
- An unmet guardian opens its panel when the player reaches the middle of a
  world. The scripts mark every guardian as met; a script of your own must do
  the same or it measures a panel being built.
- When every scene holds 60 fps at x6, gaps rank nothing. Read
  `work-per-frame.mjs` instead, and profile the longest frame by name: a single stall is what is left to find.
- A slow stretch that is equally slow with `vectors=phaser` is not caused by
  the vector layers.

## Where the cost has been found

- Art cleared and drawn again every frame in a plain Graphics is tessellated
  twice a frame. Use `addFastGraphics(scene)` (`art/fastGraphics.ts`). The
  terrain and World 10's reflection are drawn this way. `OBJECTS=1` shows such
  an object as a Graphics with thousands of commands and milliseconds a frame.
- Phaser gives every arc a hundred points, whatever its radius or sweep.
  Noether's avatar, rings broken into 120 dashes a cell, was about 250 000
  vertices and 9 ms a frame at full CPU speed, and the Lab with ten avatars
  carried 54 000 vertices a frame. `art/arcs.ts` now sizes every arc under
  WebGL (a Graphics' `arc`, `fillCircle`, `strokeCircle`, circle shapes), and
  the Lab carries 15 000: at x6 its render cost went from 11.3 to 6.8 ms a
  frame, and the first two frames of a panel from about 60 to 28 ms, measured
  as alternating pairs. A stroke wider than 2 is left at Phaser's count, since
  few segments show spokes at the joins of a thick translucent stroke. In anything drawn per frame still use `fillDot` or
  `fillOval` from `art/shapes.ts`, which need no triangulator. Measure the Lab
  and each world's middle with every guardian met: a Lab with no guardians in
  it hides this kind of cost.
- Art drawn once needs nothing: `art/graphicsCache.ts` keeps its triangles,
  up to 262 144 vertices an object. What still costs is its vertex count and,
  for large translucent stacks, the fill (bake those, see `STYLE.md`).
- A panel's first opening was about half the painting of its frame
  (`ui/waveFrame.ts`), and most of that the texture upload: Phaser's
  `createCanvas` uploads an empty canvas and `refresh()` uploads it again, from
  the CPU. `art/paintedTexture.ts` uploads once, and the frames paint on a GPU
  canvas. At x6 a 780 by 440 frame went from 122 to 26 ms and the first opening
  of six guardians' panels from 110-285 to 45-130 ms (2026-12-25).
- Music scheduled a whole loop ahead (about 565 oscillators waiting) took half
  a core of the audio thread. `audio/music.ts` schedules a 2.5 s window.
- The Modern music as live notes took 11 to 14 percent of a laptop's core in a battle,
  and mixed ahead in a worker it takes 3 to 5 (2027-01-01). The CPU slowdown of the
  debugger acts on the main thread only, so it says nothing about the audio thread of a
  phone. Play every note eight times over, seven of them muted, and read
  `ctx.playbackStats` (`underrunEvents`, `underrunDuration`), which needs
  `--enable-experimental-web-platform-features`. The live notes then broke up in the
  fights and not on the road.
- A display-scale trial on every scene change. The governor keeps its verdict
  per scene for the session.

- The land of the overworld is kept by the graphics card
  (`terrain/landMesh.ts`), and a world whose land is drawn on the processor again
  shows at once: the canyon's rock drawn on every frame took 47 ms a frame at x4,
  and 10 ms as kept rows (2026-12-27).
- Large translucent pictures over the frame: the landmarks painted in one pass
  and tested against the depth of the land before them, and the frame shade without its clear middle, took
  about 2 ms off the card (`farLand.ts`).
- Phaser takes `MobilePipeline` as its default on a phone. Code that asks for
  `MULTI_PIPELINE` alone is off there. A mobile user agent in the headless
  browser shows it.

- The long frame at a door is painting, and most of it can be done earlier or
  cheaper (2026-12-28, x4, old and new in turns): entering a world 1.9 to 2.2 s
  before and 0.7 to 1.2 s after, the Lab 0.8 to 1.0 s and 0.35 to 0.45 s, the first
  fight 1.3 and 0.7 s. What did it: skies painted on a GPU canvas, a golem's icon
  put together on a canvas of its own and not on the one it is read from, the rival, the answer's fire and the
  Lab's guardians painted ahead (`dev_notes/CODEMAP.md`, "Painted ahead"). What is
  left at a world's door is the first rows of land, the relief and the landmarks.
- Data can be made ahead too, not only pictures (2026-12-30, x4, both versions at once): the land of an
  arena is worked out while the panel before the fight is read, and the start of a fight fell
  by about a third (`dev_notes/CODEMAP.md`, "The arena made ready"). What is left of that frame is text, frames
  and the first notes of the music.
- Every setter of a `Text` draws and uploads all of it. The log of a fight was painted three
  times in the frame an attack lands in, which was most of that frame. Set only what differs, or lay the label out inside `layThenDraw`
  (`ui/text.ts`). `add.text` itself draws once (`ui/textOnce.ts`). Count `renderer.canvasToTexture` to see the drawings,
  which does not change with the load of the computer.
- Two paintings ahead in the same frames add up. At the start of the last fight the light of the attacks and the figure of the
  third stage, painted side by side, give about 10 frames over 34 ms in the first seven seconds at x4, and 5 one after the other
  (2026-12-31). To see it, count the frames over 20 ms in the seconds after a door and not only the longest one.
- A painting pixel by pixel: `data.set([...])` makes an array for each pixel, and the cosine of a plane wave comes
  from tables of its column and its row. The rose of Cataclysm takes two thirds of the time so, with the same bytes. Measure the
  first painting on a fresh page, the one a player gets, since a repeated one runs on warm code and looks faster. `paintRows` of
  `art/paintedTexture.ts` writes the bytes that way and paints some rows in each frame.
- The third stage of the last fight is not slow by its script (9 ms a frame at x4). It lays about seven
  screens of translucent pictures over each other, so there the graphics card is the limit and the governor of the display
  scale is what helps.

## Tried, measured, and taken out again

These looked right and were not. Do not repeat them without a new reason.

- Canvas renderer, one multi-stop gradient for a stack of gradient bands and
  one path for a strip of translucent triangles: fills fell from 1993 to 673
  a frame in world 1 and gradients from 54 to 3, and the terrain got 10 to
  50% slower. On a software canvas the cost is not the number of fills.
- Canvas renderer, the terrain at half resolution: 23% faster for a blurred
  terrain. The cost is half pixels and half per-command work, so no single
  lever halves it.
- Canvas renderer, repainting the terrain every other frame: it lowers the
  rate at which the world moves, which is the thing a player feels.
- Deferring a Text's raster or its texture upload to its first render: the
  same work lands in the first frame, and a panel opens no faster.
- Copying a new object into the cache on its first frame: no measurable gain
  on a panel (8.3 against 8.9 ms for its first two frames), for a subtle
  alpha case.

What a panel costs to open, for reference (Bloch's, 2026-11-12): about 20 ms
at full speed and 125 ms at x6 once warm, about 350 ms at x6 the first time.
A panel is destroyed and rebuilt at every click inside it, so that is also
the cost of a click. Text is over half of the build. The remaining fix is to
keep a built panel and update it, which touches every panel.

What the software canvas costs, for reference: the terrain alone is 9 to 21
ms a frame at full CPU speed, spread over sky and mist fades (54 gradient
rects), trees, off-path tiles and the horizon silhouette. Whatever is left to
gain there changes the look (fewer trees and margins, a shorter draw
distance, a lower resolution) and is the owner's choice.

## A change that claims to keep the picture

Run `frozen-ab.mjs` over a title, the Lab, three overworld spots, an open
panel and both kinds of battle, at `SCALE=2` and `SCALE=3`. Zero differing
pixels is the expected result. One pixel on the edge of a moving object in an
occasional battle frame is the cache's rounding and is allowed; more is a
defect. A change that is meant to alter the art (fewer segments on a circle)
cannot be seen by that script, since both of its frames are drawn the new
way. Give the change a switch that is read at draw time (`__sizedArcs` is the
model), build the same art twice in one frozen frame from one random seed, a
whole number of pixels apart, compare the two crops, and look at them at 3x
(`arc-proof.mjs` is the model). Include the worst cases on purpose. The arc
rule fails on a small circle enlarged six times, so measure how far the game
enlarges anything before trusting it (1.8 at most on 2026-11-12). The first
version of the proof had no thick translucent stroke in it and missed the
spokes those show with few segments.

## Gates before reporting

`npm run gate`, `npm run perf-check`, `npm run build` and `npm run bundle`, all
from `game/`.
Then open `game/dist/world_of_quantum_materials.html` once and walk a world:
the production build has no `window.__game`, so it is driven with real keys
and clicks, and it is the build players get. Never `playthrough-check` unless
asked in that session.

## What to say in the report

Frame rates and gap counts as before and after pairs, with the slowdown
factor. What was not measured: another GPU, a phone, a headed browser. A CPU
slowed by Chrome is not a slow GPU, so say that the display scale's cost was
measured at this GPU's speed only.
