# Style Notes

Living record of current visual/style decisions for the game (`game/src/art/`,
`game/src/world/`, `game/src/scenes/OverworldScene.ts`, `game/src/scenes/BattleScene.ts`).
Companion to `DESIGN.md` (mechanics/content) and `CODEMAP.md` (where things live in the
code); this file covers "how things currently look" -- sizes, colors, shapes. Edit in place
as choices change; when a new decision replaces an old one, remove the old entry rather
than appending a changelog, so this always reflects current reality.

## Player-facing writing

**No em dashes, and no `--` dash punctuation, in anything a player reads.** That is
`README.md`, `docs/*.md`, the guide as a book and as a web page, and every string a player sees on screen:
materialdex blurbs, quiz prompts and explanations, guardian dialogue, world lore, story
beats, tutorial pages, settings labels, battle log lines. Use a comma,
parentheses, bold/italic, or a sentence split instead, whichever reads best in that line.
Rewrite the sentence rather than swapping the character: a blind replacement leaves comma
splices behind.

**No colon and no semicolon in anything a player reads.** Locked by the owner on 2026-12-27:
"do not use : or ; in the text for the player (lock this)". The scope is the one of the
dashes, in every language, down to a label, a quiz option and a line of the battle log. A
sentence that had a colon becomes two sentences, or one with "and", "so", "since" or a comma
("No, its phase has a center of inversion"). A label and its value stand side by side or are
joined by a comma ("World 3, The Winding Borders", "Type All"). A list is led in by a sentence
that ends with a full stop. What is not punctuation stays: a web address, Markdown and code,
and in Finnish the colon inside a word that joins an ending to a formula or an abbreviation
("NiO:n", "HP:stä"), which is spelling.

**A label is words, not code.** No arrow made of a dash and a sign, and no equation for a rule of the
game ("Electron Pulse to Double, question 1 of 2", "right doubles it, wrong halves it").
`content-lint` holds the arrow.

The line is drawn by audience, not by file. A string literal in `game/src/` is player-facing
and in scope; the comment above it is not. Code comments, `dev_notes/**` (this file
included) and `game/scripts/**` keep the repo's existing `--` style, and most `--` in the
repo lives there.

**Wonder, learning, community, feeling good.** Locked by the owner on 2026-12-28 for the game as a
whole. No line scolds the player or makes them small for a wrong answer or a lost fight, and the
messages behind the story are shown and never said openly. `WORLDS.md` section 0 has the rule.

**The reader is a quantum material, and the narrator is somebody who is glad that they are on the
road.** Decided by the owner on 2027-01-01 for the whole game and the guide. A text never calls the
reader a player or a human and never says who is speaking. It is told from inside the crystal, and it
keeps the words of the game for attacks, passives, levels and prices, so that it is always clear what
corresponds to what. Where the two conflict, clear wins. `WORLDS.md`, "Who speaks, and to whom", has
the rule with its examples.

**No paper citations in anything a player reads.** No author names as attribution, no
`et al.`, no journal, volume or year, no arXiv number, in Materialdex blurbs, quiz prompts
and options, guardian dialogue, world lore, story beats, tutorial pages, `README.md`,
`docs/*.md` or the built `guide.pdf`. A blurb states the physics on its own authority; the
player is here to learn what a compound does, and a reference they cannot follow mid-battle
only crowds the sentence. Drop the bibliographic part and keep the physics claim, rewriting
the sentence so it still reads: "the largest quantum spin Hall gap anyone has measured, close
to 0.8 eV" says everything the citation after it did.

What is *not* a citation, and stays: eponymous physics vocabulary (the Bernevig-Hughes-Zhang
model, Kane-Mele, Haldane, Stoner, Kramers' theorem, Yu-Shiba-Rusinov states), the guardians'
own names, and a bare era when the timing is the point ("a 2023-2024 result", "the first
experimental confirmation") as long as no paper is being pointed at.

The same audience line applies as for dashes: code comments, `dev_notes/**` (`DESIGN.md`'s
roster tables included) and `game/scripts/**` keep their citations, and should, since that is
where a compound's provenance is recorded for whoever has to check the physics later. Removing
a citation from a player string is not a reason to remove it from the comment above it.

**Say "quantum material" where it fits, and "crystal" where it doesn't.** The player is a
quantum material, and that is the phrase to reach for first, in the game as well as in the
docs: it is the term the audience arrives with and the one the course is named for. "Crystal"
stays available and is the right word wherever the full phrase runs long or lands twice in a
sentence, and it remains the game's own everyday noun for the things you meet and fight.

`README.md`'s opening paragraph carries the punchline in its first lines rather than building
to it: you are a quantum material, fighting real compounds with the quasiparticles your own
lattice can host. A visitor deciding in three seconds should meet that, not a description of
the course it teaches.

**Story text is plain English, cut to one length.** World lore, rival taunts, story beats, the
finale and the after-story are written in short sentences of common words, with the physics
terms kept as the course uses them, and each is cut to the length of one Story station chapter.
`WORLDS.md` section 6 holds both rules and the word counts.

**Every text has to live in another language.** It is written in English, and other languages keep
their own under that sentence (`LANGUAGES.md`). So a label leaves room: Finnish needs up to a third
more width for a short one, and a panel is laid out from what its texts measure and not from a
number that fits the English. A name put into a sentence stands where it needs no ending.

## The cost rule

**Speed beats spectacle. Every visual must stay affordable to simulate, and an
effect that is not affordable does not ship.** This outranks how good an effect
looks: a frame the game renders quickly is worth more than one that impresses,
and there is no visual in this game important enough to be paid for in frame
time.

**Lag during gameplay is not acceptable.** This is a requirement, not a
preference, and it is not tradeable against any visual. The game must hold a
steady frame while the player is *playing* — walking the overworld, taking a
turn in battle, opening a panel. A hitch is as disqualifying as a low average:
one long frame when a scene loads, a world regenerates, or an effect first fires
is a defect, not a cost of doing business, because it lands exactly where the
player is acting.

Judge it where it is felt. A static frame that renders quickly proves nothing —
measure while walking, mid-battle, and across a scene transition, since that is
where the work actually happens. Per-step and per-frame code paths are the ones
to watch: anything that runs on every player step is on the critical path for
lag even though it is not, strictly, rendering.

What this means in practice:

- **Measure, don't estimate.** An effect's cost is a number obtained by timing
  frames with and without it on the same seed, not a judgement that it "should
  be cheap". Claims about performance without a measurement are not claims.
- **Draw distance is not optional.** Anything drawn per tile rides the existing
  falloff (`AccentTile`'s `depth`, `haze` and `detail`) or is kept by the graphics
  card (next rule). An object that is seen from far away leaves its finer parts out
  there.
- **Nothing on the land changes while one looks at it.** A stone, a tree or a pillar has one
  shape, fixed by its tile, and the distance only makes it smaller. So the outline, the
  colours and the number of large parts are the same far off and near by, all sizes are
  shares of the object's own size, line widths as well, and no shape asks how many pixels it
  has. Only what is too small to be told apart is left out far off, and it comes in slowly
  over several tiles: a stone or a blade of grass grows out of the ground (`growsIn`), light
  and pattern on a surface come out of it (`getsSolid`, `terrain/standing.ts`). A part that is
  there from one frame to the next is seen by everybody who walks, and it is the first
  thing that makes a world look artificial. `npm run component-check -- --only land` holds it.
- **Prefer the cheap suggestion to the real simulation.** Suggest a reflection
  with a few soft shapes rather than mirroring a scene; suggest depth with
  shading rather than geometry, unless the geometry can be built once and kept.
- **Per-frame work is the budget; build-once work is nearly free.** An effect
  computed once when a scene or panel is built costs almost nothing; the same
  effect recomputed every frame is what ends up being cut.
- **The land is built once and kept by the graphics card.** Under WebGL each row of
  the overworld's ground, with its banks, its edges, its shadows and everything that
  stands on it at a distance, is turned into triangles once and stays in the card's
  memory. The camera, the heights, the air and the wind are worked out by the card, so
  a frame of walking costs the processor little more than what is near or moves. Rows
  ahead are built in small slices before they are needed. A new thing in the land goes
  into the kept land unless it really changes on every frame. The Canvas renderer has no
  such memory: there the land is level, drawn on each frame, and thinner far off.
- **Know what a Phaser draw call costs before reaching for it.** Phaser
  tessellates a Graphics object's whole command list when it renders it. Under
  WebGL the game keeps the result for as long as the object does not change
  (`art/graphicsCache.ts`), so these prices are paid once for a sprite and on
  every frame for anything redrawn every frame, and in both cases they decide
  how many vertices are carried each frame afterwards. Four of Phaser's
  convenience calls carry a price their signature does not show:
  - **A filled path runs through a general polygon triangulator**, so a shape
    whose triangles are already known should say so. `art/shapes.ts`'s
    `fillPolygon` fills a four-point convex shape (every projected tile) as two
    triangles, and a shape that is only ever moved, scaled or projected after
    it is built (a traced tile outline, a tree crown) as the triangulation it
    carries from `triangulate`; `fillConvex` fans a convex one and `fillStar`
    one whose corners are all seen from its middle; and
    `drawSilhouette`-style ribbons are drawn as a strip of quads. These hold
    under WebGL. Under Canvas a translucent shape stays a path, since splitting
    it into triangles there leaves a hairline along every shared edge; an
    opaque one may take its triangles, which `art/canvasRenderer.ts` seals by
    growing each half a pixel (`fillPolygon`'s `opaque`, the ground's tiles).
  - **A path that touches itself is far worse than one that does not** -- the
    triangulator drops to a recovery path quadratic in the point count. An
    outline whose two sides can meet (a crest line clamped against its own
    floor) is the case to watch.
  - **Phaser gives every arc a hundred points, whatever its radius or its
    sweep.** `fillCircle`, `strokeCircle`, each corner of its
    `fillRoundedRect`/`strokeRoundedRect`, a `circle` shape and every `arc`
    call are that hundred. A two-pixel dot then costs what a screen-filling
    disc does, and a figure made of a few hundred of them is a quarter of a
    million vertices. Under WebGL the game
    replaces the count everywhere with one rule (`art/arcs.ts`): the fewest
    segments that keep the polygon within `0.05` px of the true circle,
    between eight and Phaser's hundred for a full turn and the same share of
    that for a partial arc. So a circle of radius 5 is 23 segments, one of
    radius 20 is 45, and a short dash is two or three. Nothing has to be
    asked for: a Graphics' `arc` and the calls built on it, the per-frame
    layer's `arc`, a circle shape that has not set its own `setIterations`,
    and `strokeArc` all read it. With it the Lab carries fifteen thousand
    vertices a frame where Phaser's count carries fifty-four thousand.
  - **The rule is measured at the shape's own size.** A twentieth of a pixel
    is still a third of a drawn pixel on a shape enlarged twice on a 3x
    display. Across the Lab, the ten guardian panels, the worlds and the
    battles at rest, the largest enlargement of any Graphics or circle shape
    is 1.8 (one pulsing marker on Bloch's map) and everything else stays
    under 1.2. A circle drawn small and scaled up six times shows its
    corners: draw art at the size it is shown at.
  - **A stroke wider than 2 keeps Phaser's hundred points.** Phaser lays a
    triangle over every join of a thick stroke, and where the stroke is
    translucent, by its own alpha or its object's, each one shows as a faint
    spoke. A hundred blur into an even tone and twenty stand out, so the rule
    leaves an arc alone while the line is that wide. A thick ring that is
    redrawn every frame is worth drawing as two filled ovals instead.
  - **Per-frame circles still go through `fillDot` and `fillOval`.** They are
    drawn as a fan with no triangulator behind them, at `ellipseSteps`'
    bucketed count, and they hold under the Canvas renderer as well, where an
    `arc` stays an arc. `fillEllipse` takes 32 segments at any size, so a
    filled ellipse is `fillOval`, and `strokeEllipse` takes `ellipseSteps` as
    its `smoothness`. A live rounded rect goes through `art/shapes.ts`'s
    `fillRoundedRect`/`strokeRoundedRect`, a quarter of that count a corner.
- **Art that is drawn again every frame goes through a `FastGraphics`.** What
  moves or is near in the overworld's terrain is cleared and repainted on every
  frame, and a plain Graphics would tessellate all of it a second time at render. `art/fastGraphics.ts`'s
  `addFastGraphics` gives a Graphics whose calls write their triangles
  directly, and whose frame is one copy. World 10's reflection in the event
  horizon, a net of links and nodes that sways on every frame, is drawn the
  same way. A new per-frame layer of any size uses it.
- **A large stack drawn once is still filled on every frame.** Keeping an
  object's triangles does not make its pixels free: every stacked translucent
  layer is blended again each frame, and on a machine without a GPU it is
  filled again in software, where the Canvas renderer also re-walks every
  path. Art that is painted once and then left alone is
  baked (`art/bake.ts`'s `bakeLayers`): flattened into one texture by the same
  renderer, supersampled to stand in for the canvas's antialiasing, and shown
  as a single image in the layers' own place. The battle backdrop, the Lab
  room, the Lab's station motifs and the title screen's sky and map are baked.
  A bake is only the same picture under two conditions, both of which a
  candidate has to meet: every layer blends normally, and nothing fades the
  result afterwards (a translucent parent container fades each fill
  separately, a flattened image as one). A translucent layer is not a fade
  afterwards: baked over the opaque art beneath it in the same texture, each
  of its fills lands on what it lands on live, which is how the title's
  map is baked together with its sky. A
  camera zooming out on a bake resamples it, which softens its finest lines
  slightly -- the battle's Ultimate pull-back to 0.72 costs about 8% of the
  fine detail and holds steady through the zoom, which was judged worth the
  cost the live layers would put back during every Ultimate. Anything that
  moves, animates or is repainted stays live above or below the bake.
- **A machine without a GPU is a player too.** It draws the game on the CPU,
  with the Canvas renderer (CODEMAP's "Two renderers"), where every pixel of
  every stacked translucent layer is paid for in software. The worst of the
  game there is its overworld, at most of one core; `npm run frame-cost`'s
  `canvas` mode is the measurement, and a new effect should be judged in it as
  well as on a GPU.
- **Walking is one motion, not a stop on every tile.** A hitch does not have
  to come from a slow frame. The overworld walk is integrated a frame at a
  time (CODEMAP's "Walking"), so a held key carries the camera across every
  tile boundary at full speed; a tween per tile would stall it for about four
  near-still frames on each (its ease-out, Phaser's zero-delta first tween
  frame, the next tile's ease-in), and at 220 ms a tile that is a stutter the
  player feels as the screen freezing. Judge a movement change by the
  per-frame camera displacement while a key is held, not by frame time alone.
- **When an effect cannot be made affordable, cut it and say so.** Shipping a
  cost quietly is the failure mode this rule exists to prevent.

## The contact rule

**Anything with feet stands on the ground, and nothing lifts it off.** A gem
hovers, a qumatessence cloud drifts, a guardian may be adrift on purpose -- but
a figure the player reads as *standing* (a rival's golem above all) has to meet
the floor and stay met. Two things break it, and both are easy to do by
accident:

- **Never tween the root `y` of a sprite that carries its own contact shadow.**
  The shadow lives inside that container, so lifting the root lifts the shadow
  with it and the whole assembly slides over the ground -- the exact signature
  of hovering. The golem is excluded from the overworld's wander/bob
  (`WorldSprite.still`), from `BattleScene.bobCrystal`, and from any idle tween
  on the taunt page for this reason. Idle life comes from *inside* instead:
  `makeBossCrystal`'s pieces drift above feet that are never tweened, so the
  body is alive without the contact point ever moving.
- **The darkest pixel must be the contact point.** A contact shadow drawn
  *under* an additive glow gets washed into a bright disc, and a bright disc
  beneath a figure reads as the pad it is hovering over. Ground glow first,
  dark shadow on top of it, art on top of that.

Where a scene has its own floor line, the feet meet *that* line rather than
approximately near it: in battle the arena floor at a combatant's spot is
`GROUND_DROP` below its anchor (the same line every ground-anchored attack
effect lands on), so the golem is built with `footDrop: SHADOW_DROP` and its
feet, its own shadow, the arena's painted shadow and any impact rune all
coincide. One shadow, one line. Two ellipses at slightly different heights
under one figure reads as floating even when neither is wrong on its own.

## Typeface, plates and frames (`ui/gameFont.ts`, `ui/plates.ts`, `ui/waveFrame.ts`)

- Two faces, both shipped with the game, so a label has the same glyphs, width and line height
  on every machine. **Sentences** are set in JetBrains Mono NL (regular, italic, bold), the
  default: a style that names no family gets it. It is a monospace on purpose (panels align
  columns with spaces) and the cut without ligatures, so `->` and `!=` stay the characters that
  were typed. **Headings and buttons** are set in Exo 2 at weight 600
  (`DISPLAY_FONT_FAMILY`): every bold label, every button and list row, the names in battle.
  `gameFont.ts` gives it to a label by what the label is, so no style asks for it. It is
  proportional, so it is never used where a column is padded with spaces, and a quiz answer
  stays in the sentence face, since an answer is read as a sentence. The game's own name on
  the title screen is the same face at weight 800 and nothing else uses that cut.
- The few characters the sentence face lacks (`⁻`, `∝`, `★`, the sparkle glyphs, the subscript
  and superscript letters) ship in a small file cut from DejaVu Sans Mono and drawn at the same
  advance. A character Exo 2 lacks (a subscript, a Greek letter, an arrow) comes from the
  sentence face behind it.
- Italic is a voice (a guardian's line, a greeting, lore). The one other face on screen is the
  formula stack of `ui/mathtext.ts`, inside `$...$` only.
- **A frame is a wave on a closed loop** (`addPanelFrame`). The edge of a panel is the loop, a
  whole number of half waves fits around it, and what is drawn is where the wave is large: light
  standing in the edge, with a tail that falls off outside it. The pattern swings slowly between
  two phases a quarter wave apart. Every panel, the battle's chips and the move menu carry it,
  over a dark fill lit from above.
- **The border of every menu is light blue** (`theme.ts`'s `MENU_BORDER`, `0x8fd3fa`), with a warm
  glint (`MENU_GLINT`, the polished bronze of InstituteQ's logo) where the light lies on its two
  lit corners and once along the diagonal (`waveFrame.ts`'s `SHEEN`). Both are light, so the edge
  stands out against the dark fill and over all ten worlds. Whose panel it is, its title and
  picture say in their own colour. Colour in a frame is kept for what is a signal and not a menu:
  a rival's red (its gate, its banner), the erase confirmation, the nameplates and the turn row's
  rings.
- **Calm and excited.** A control at rest is calm: a rounded plate lit from above with a thin
  rim. Only what is chosen, or what a panel is there for, is excited and carries the wave. So
  the light always answers "where am I" or "what do I press", and a panel has at most one
  primary button (`makePrimary`).
- A label that needs a background takes it from its own `backgroundColor` and `padding`, and
  `ui/plates.ts` paints the plate by that colour. The colours are named in `ui/theme.ts`:
  `PLATE_BUTTON` for a button at rest, `PLATE_PRIMARY` (cyan, dark text) for the main action,
  `PLATE_CHOSEN` (violet) for the chosen row or tab, `PLATE_IDLE` for a row not chosen. Any other
  colour is a readout and comes out flat, with `PLATE_RADIUS` corners; `HUD_PLATE` is the one a
  readout over the world uses. A plate brightens under the pointer and darkens while it is
  pressed, except behind an open panel, where it does nothing and so does not answer. A press that
  counts also makes a short, quiet sound, a fuller one for the primary button.
- Muted text is `REFERENCE_BLUE_GREY_HEX`, which is lighter than the stroke of the same name so
  that small text stays readable on a dark plate.

### The light of the keys (`ui/keyLight.ts`)

What the arrows have lit wears a second edge of light, white (`KEY_LIGHT`), `2` px outside its plate and with the
same wave as a frame, and the plate is as bright as under the pointer. White is the one colour that no plate has, so
it reads on the blue, violet and cyan plates alike, and the gold line stays the sign of the right answer. It lies
outside the plate, so it covers no text and moves nothing, at any text size. Around a plate that gives nothing at the
moment, such as an attack the meter cannot pay, it is at `0.45`. A finger never sees it.

## Changing the screen (`ui/sceneChange.ts`)

- A walk through a door (the title, the Lab, the next world) is a short fade through the dark of
  the title's sky, `140` ms to close and `240` ms to open. Nothing pressed while a scene is being
  left reaches it.
- **A fight breaks in over the screen that was answered** (`ui/motifs/`). The panel stays as it is, and neither
  the camera nor a fighter moves, until a motif covers the whole frame. What has to change its place does so under it, and
  it opens over the fight with everybody in place. A usual fight is open about `1` s after the press, one with a golem
  within `1.9` s. The motif is one plane lattice over the whole
  frame, never two with a wall between them. Which one comes is chance, and none comes twice in a row: it says nothing about
  the opponent. Its colours are those of the world, so they say where one is. None is
  white, none is nearly black, none flickers, and each of them can be read in grey.
  - *The lattices* (`ui/motifs/tiling.ts`): square, centred square, Lieb, oblique, rhombic, triangular, honeycomb, kagome
    and the dimer net of squares and triangles. Each has to be recognised in the half second that it is closed, so a net that
    looks like another one of the list stays out of it.
  - *Normal worlds.* The lattice, each tile cut like a stone, grows over the frame from the lower left in `360` ms and goes
    the same way in `440` ms. An opening of a honeycomb or a kagome net is a dark floor between raised bonds. A site is light, and the
    second kind of site is dark in a ring of light. The colours are the hills, the sky and the edge light of the world
    (`art/biomes.ts`).
  - *Ultraworlds.* Two sheets of the lattice, turned against each other by `0.105` rad when closed, so that the period of the moiré
    is nine and a half lattice constants. It is nowhere painted and follows from the two. One sheet comes out of the aura of each fighter
    where it is seen on the screen, and goes back into it where it stands in the fight, `340` and `440` ms with `180` ms closed
    between them. Three strong arms of light turn in the sense of the whirl around each fighter, in the
    colour of its flame. The sheets have the colour that one knows the world by (`ultraquantum/worldColor.ts`) over its land.
  - *The golem of a normal world.* As its crystals come together, large facets of one lattice fly in from around the frame in its dark
    violet aura and fit together without a mark, around its picture in the panel. They are cut along the rows of the lattice, so
    each crack is straight and there are three directions of them. Each has a bevel, light on the side that faces the light and dark on
    the other, which shows most while the facet flies. A second layer of the same lattice lies deeper in the dark. They close in
    `660` ms, its light comes up between them for `380` ms, and they break open from where it stands in `660` ms.
  - *The golem of an Ultraworld.* Its aura leads a stack of sheets without end, each twice as wide as the one behind it, and the far
    ones are faint. They close in `620` ms from its picture outward. For `400` ms the twist goes to zero until all sheets lie in each
    other, and they go past the eye in `620` ms.
  - *Before The Adapted* all nine lattices grow one out of the other, each in the colours of one of the first nine worlds in their
    order, and the last one breaks outward into the dark arena. Each way between two of them is one that a lattice can take. The squares
    of the dimer net turn until they stand straight, which gives the square lattice. A site comes into the middle of each cell and goes again, and
    one comes onto the middle of each bond. The cell then leans over and is strained to a rhombus and to 60 degrees, where the short diagonal
    becomes a bond. One site in three is taken out of the triangular lattice, and each of the others opens into a triangle until
    the triangles meet. Every change begins at the golem and runs outward, and then the whole frame stands still for a moment as a true lattice.
  - *Before the Core* one lattice shines in all its sites, over the land as it is. They go out one by one, those far from the Core
    first, and its bonds with them, until only the light of the Core is left.
  - Both take about three seconds, and the talk of the fight begins when they open. A key or a touch lets the rest go by nine times as
    fast. Nowhere does an area flash more than three times in a second. Where little motion is asked for they are one still picture that fades in and out in two seconds.
- **A wild that one has walked onto stands beside the player's crystal** (`BESIDE`), not behind it. It goes
  there in `260` ms while its panel opens, always to the right, where the fight has it, also over the land
  beside the road, since it hovers. Let pass, it fades in `200` ms.
- **After a fight the camera comes up again.** The road opens with the camera near the ground, and it
  rises to its place in `520` ms (`RISE_MS`) while the fade lifts. The player's crystal stays where it is, the
  interface is there, and one can walk on at once. Under a panel there is no rise.
- Where the graphics card draws nothing (the Canvas renderer), a fight breaks in
  as a front of rhombic facets, the tiling of a crystal plane, sweeping from the lower left, `260` ms to close and `380` ms to open.
  The end of a show on the title leaves the same way.
- Where the browser is asked for little motion (`prefers-reduced-motion`), the camera does not
  move, and a fight begins and ends with the fade, a last fight with the still picture of its motif. The panel stays until it has closed.

## Title screen (`scenes/TitleScene.ts`)

What follows is the title of the original game. The Ultraquantum edition has a picture of its own, described in
"The title of the edition".

- The screen loads the save (DESIGN.md §7) and hands off to the Hub. It is not a world of its
  own, so no biome or perspective machinery is involved. Everything that depends on the mode or
  the save (showcase, name, buttons, mode picker, hint) is built in one container, laid out
  top-down in local coordinates, and then centred as a whole between what the star network
  claims at the top (`TITLE_STARS.topReserve`) and the bottom of the canvas.
- **The sky** runs from near-black blue to violet (`TITLE_SKY`, `TITLE_SKY_MID`,
  `TITLE_SKY_LOW`) with small still stars and a cyan glow behind the network. Sky, glow, map and
  the shade under the buttons are painted once and baked into one texture (the cost rule).
- **The finished star network** (`art/stars.ts`'s `drawStarNetwork` with `world: 10`) stands
  across the whole width at the top, a little under the light of the crystals (`drown: 0.35`), and
  twinkles live. Deliberately the *finished* network: to a new player it reads as a
  constellation; to anyone who has walked Worlds 7-10 it is the Devouring Mirror's model,
  already lurking over the title. That showing it here is not the reveal it would be inside a
  world is what the title screen's position buys: it sits outside the four-world progression the
  star arc runs across (`WORLDS.md` section 1), so "the stages only ever add" is untouched.
- **The Qumatuomi map** (`TITLE_MAP_W` wide) lies behind the lower half as one cut plate of land
  with a lit edge, a bevel and a visible thickness (`drawQumatuomiPlate`), a land the name and the buttons
  float over. A veil in the sky's own blue keeps the words the brightest thing there. A spark
  stands on each of the ten worlds and glows up and down in turn. It always shows all ten: like
  the showcase it is a "world full of places" branding image, not a reflection of the player's
  own save, and it carries no names and no road.
- **The name** reads "WORLD OF QUANTUM MATERIALS", or the same in the language of the game
  ("KVANTTIMATERIAALIEN MAAILMA"), at a fixed `48px`, since it is a drawn thing and not reading
  text. A name wider than the canvas less a margin is set smaller, never on two lines. It is white
  at the top, with the horizon of the light through the middle of
  the letters, and a dark outline that holds it off the map.
- Above the name stands a "character-select roster" (`drawShowcaseCrystals`, `FAR_SHOWCASE`/
  `NEAR_SHOWCASE`) of fourteen compounds, not tied to the player's save: a back row of nine smaller
  crystals and a front row of five bigger ones, all of one size within a row. They are real compounds
  drawn as they are met in the game, chosen to be as different as possible: every crystal habit is
  there, and two of one habit, or two that stand close, never share a colour. No fusion is among
  them. Each bobs on its own
  duration and delay and stands in a breathing halo of its own colour (`art/tokens.ts`'s
  `makeHalo`).
- **The start button** is the screen's one primary plate. It reads "Continue" if a save exists
  for the selected mode (`data/save.ts`'s `hasSave(superposition)`) and "New Game" otherwise, and
  follows the mode picker live. SPACE and a click both read that mode's slot once more and start
  the Hub.
- The **mode picker** (`addModeSelector`) sits between the button and the hint: "Story Mode" and
  "Superposition Mode", both backed by the same `superpositionMode` boolean. The selected one is
  a chosen plate, the other an ordinary button plate. Each has its own one-line caption directly beneath it,
  whose wrap width follows from how far apart the two buttons actually came out, so the captions
  never meet at any text size, and whose own size is capped at the 1.5x preset. The choice is
  made here, before a run, and not mid-run.
- **The language** is asked for on the very first visit (`askLanguage`), before the title says a
  word: a panel over the sky and the map with one plate per language, each under its own name
  ("English", "Suomi"), in columns of six and with no other text, since nobody knows yet what the
  player reads. The language of the device is the chosen plate. A finger, the mouse, or the arrow
  keys with Space or Enter pick one, and then the name and the buttons come up. The title screen
  itself names no language (the owner, 2026-12-27); Settings, Presentation changes it later.

## The Hub (`scenes/HubScene.ts`, world 0)

- A single static room, not a walkable map: a low-temperature laboratory seen straight on
  (`art/labRoom.ts`), a ceiling with three lamps, two ribbed side walls, a plated back wall and a
  tiled floor in one-point perspective. In its middle stands a large magnet, a ring of bolted
  segments, and the player's own crystal (`makeCrystal`) floats in its bore over a round sample
  stage: the only crystal in the room, so it reads as *the player's* space. It nearly fills the
  bore (`LAB_CRYSTAL_SIZE`), which is dark behind it, and nothing in the room is as bright or as
  saturated: the machines are cool steel, with no gold or copper. On its
  left an open dilution refrigerator hangs from the ceiling, five round steel plates under one
  another, smaller towards the cold end, with the pulse tube down to the third, coiled lines below
  it and a sample holder at the bottom. On its right stands a scanning tunneling microscope: in a
  frame, hung from two springs, a piezo tube with a sharp tip over a flat sample, with no atoms
  drawn on it. Beside each stands a rack with a screen, and what the two show holds for any
  crystal the player can be: a mode that rings down on the left, the height of the tip along a
  line over the lattice on the right.
- The room is two canvas paintings, its structure and its light, so all of the detail costs two
  images a frame. It keeps clear of what stands in front of it: the side walls are quiet behind
  the guardian gallery (see "The Lab's guardian gallery" below), and the room's name and its line
  end above the magnet (`LAB_CLEAR_BOTTOM`), the line stepping down in size where a large text
  preset would carry it over.
- **Up to nine stations on one console, no crystal icons.** All stations stand in one framed
  panel in front of the room (`CONSOLE_W` wide), which rests on the canvas's lower margin and grows
  upward with its content. Every station is a plate with its own small motif inside its left
  edge (`HubScene.addStation`), not a crystal a player clicks. The door onward has a row of its
  own at the top and is the room's one primary button; Qumatex and the reference stations follow
  in rows of `CONSOLE_COLUMNS` (4) equal cells. Qumatex and the door always exist. The line under the
  room's title says that the Decoherence spreads, and once the last rival of the epoch has fallen,
  that it is stabilized and the worlds are open to walk again. The door's
  label names its destination (`data/materials.ts`'s
  `worldName()`, the same names Bloch's rows and each world's own entry banner use) rather than
  its number: "Back to `<name>`" for the world the player left, with its map and place, however
  far their progress has otherwise come, and "Enter `<name>`" only when there is nothing to resume,
  for `HubScene.highestUnlockedWorld()` (walking `rivalDefeated` from world 1 until it finds one
  not yet beaten) -- `HubScene.canResumeWorld()` is
  the single predicate both the label and the door's own click/Enter-key navigation read,
  checking that the world is in the persisted `visitedWorlds` *and* that the registry's own
  `mapState` (`OverworldScene`'s in-progress map/position snapshot, written by
  `saveMapState()`/`returnToHub()` -- see "Overworld path" below) still belongs to that exact
  world -- and in World 10 to the shape the player's form gives now (`OverworldScene.ts`'s
  `mapFitsForm`) -- since `mapState` is registry-only and doesn't survive a page reload the way
  `visitedWorlds` does; sharing one predicate is what keeps the label and the actual
  resume-or-regenerate outcome from ever disagreeing. "Back to `<name>`" always resumes the
  player's exact saved position in that world; "Enter `<name>`" always generates a fresh map.
  Superposition Mode resumes a map in progress in the same way, and only without one does its door
  read "Enter `<World 1's name>`" and lead into a fresh World 1. Pressing Enter while standing in the Lab goes out by the door, to the same place under
  the same label, with a world in progress or without one: a player who came in with Enter
  leaves with it. It does nothing while a Lab panel is open, matching every station's own
  one-panel-at-a-time guard. In both directions the key is read only after the press grace of a
  new scene (CODEMAP.md's "The press grace"), so a double press goes through one door and not two.
  From there the player can
  walk to World 2 to reach Bloch, or click Bloch's own avatar in the Lab once he's been met
  once -- either way, in Superposition Mode his teleport hub
  offers every built world immediately, with no separate warp/world-select panel, though
  every world also has its own walkable doors back to the Hub/previous world and
  onward to the next one. After Qumatex come the seven reference/settings stations
  (`scenes/panels/hubStations.ts`'s
  `LAB_STATIONS` -- Moves, Stats, Abilities, Tutorial, Story, Settings, Title Screen), filtered down to
  whichever the player has actually unlocked: Abilities only appears once the player has
  learned a first passive (`passivesUnlocked` non-empty) -- Superposition Mode treats it as
  unlocked from the start, since it already grants every passive regardless. The others are never
  gated. The cells are filled with no gap for a station that is not visible yet, so the last row
  may be short. Every station (Qumatex, the door, and all seven `LAB_STATIONS` entries) carries its own small
  `art/labMotifs.ts` icon inside its plate, before the label (`HubScene.addStation`,
  `STATION_MOTIF_SIZE = 22`, fixed-px, never scaled by the Text Size setting) -- much smaller
  than the same builder would draw inside a full panel, since here it sits inline with a
  compact button; Qumatex's own icon (`makeQumatexMotif`, a small 2x2 grid of tiny faceted
  gems reading as "an indexed catalog") is distinct from the panel's own detail pane, which
  renders one full-size real crystal for whichever compound is currently selected. The door's
  (`makeRoadMotif`) is a road that is wide at the foot, winds once and goes over a low hill, with
  a second hill behind it: out into the world, on the road. It is three flat shapes in the ink of the
  label beside it (`ON_PRIMARY`), with no frame around them and no sky, and it stands still like
  every other station's. It is no arch, ring or lit opening, since those are the ultraportals'. It
  wears the colours of wherever the player is currently going, that world's `ground`, `path` and
  `hillColor` (`art/biomes.ts`), and on the ultraquantum road the same three in the light of that
  world (`ultraquantum/look.ts`'s `landColors`). The road is lifted toward white until it is the
  brightest thing in the sign (`ROAD_LIGHT`), because in World 9 it is no lighter than
  the ground beside it, and at this size and in greyscale the road is what is read.
  `HubScene.refreshDoorPreview` paints it again as Bloch's travel panel moves its selection, so
  changing your mind re-colours the sign in the same gesture. The labels take the text-size
  preset, and step down together in whole pixels until the console stays below
  `CONSOLE_TOP_MIN`, the height the guardian clusters leave free. Every
  station is a no-op while another panel is already open (one panel at a time).
- **Every one of the Lab's seven non-door panels reads as one coherent design**: the panel frame
  (`addPanelFrame`, "A frame is a wave on a closed loop") and a bold gold (`#ffe066`) heading. Panel content is always laid out top-down
  first (a running `y`, each element's own measured height advancing it) and centered within
  the panel's own width, margined in from both edges (`scenes/panels/hubStations.ts`'s
  `labPanelColumns`), with the background rectangle sized and inserted behind everything
  (`container.addAt(..., 0)`) only once the real final height is known, the same pattern this
  file's own "Paginated candidate lists" section documents for row-based panels. A panel's own
  themed motif (Moves' jagged orange energy bolt, Stats' small ascending bar chart, Abilities'
  shield with a white emblem, Tutorial's small open book,
  Settings' meshed pair of gears -- all in `art/labMotifs.ts`) is never drawn inside the panel
  itself; it stands on that station's own button out in the room (previous bullet),
  so panel content gets the panel's full width rather than sharing it with a left-side icon
  column.
- **Qumatex** (`HubScene.renderMaterialdexPanel`) is a two-column index over every real
  compound in the game (`data/materials.ts`'s `allCrystals()`, alphabetical by name), not just
  ones the player has found -- an undiscovered entry still gets a slot, masked to a "???" name
  in both columns, a generic "You have not met this crystal yet" blurb, and a flat dim-grey (`0x33394a`)
  silhouette in place of the compound's own rendered look, rather than the index only ever
  growing as the player finds things. Panel (`720` wide). Its title
  line carries a small purple prism icon of its own (`makeCrystal(this, 16, 0x9a6ad9, 'prism')`)
  since its two-column list/detail layout has no room for a full left-side motif column and its
  right-column crystal render (below) already reads as a themed motif in its own right. The
  **left column** (`scenes/panels/listDetail.ts`'s `renderListColumn`, see "List+detail panels"
  below) lists every (filtered) entry's own name as its own clickable row -- as many as fit on
  one screen at the current text-size preset, a selected row on the chosen plate, with
  one row of `◀`, `N/M` and `▶` appearing only once the full list outgrows one
  page. A row whose own label would run past the column's width is trimmed to an ellipsis
  (`fitListLabel`, measured against the text's actual rendered width at the current font-scale
  preset; where two rows would then read the same, both are cut in the middle and keep their last
  word, so "Tantalum Disulfide" still says which of its two phases it is) rather than wrapped, since wrapping would make row heights uneven and break the
  page-fit math. The **right column** stays this panel's own render (list+detail's shared
  scaffolding covers the left column only, since a detail pane's content genuinely differs
  panel to panel): whichever row is currently selected, shown as the compound's own crystal
  render (`makeCrystal` at the shared `DETAIL_CRYSTAL_SIZE`, `44`), name, and physics blurb
  (`materialdex.ts`'s `materialBlurb`) -- a long blurb runs on beside "Close", its last lines
  ending before the button (`aroundWayOut`), and its font shrinks in whole-px steps (floor `9`) only where the
  panel has no height left for it. A **type filter** button (`Type
  <MaterialType | All> ▸`) cycles through every `MaterialType` plus "All," narrowing which rows
  appear in the left column and resetting the list to its first page and first matching row. A
  single "Close" button stands in the bottom right corner ("List+detail panels" below).
  Every element is laid out top-down with its
  own measured height advancing a running `y` (same pattern as `hubStations.ts`'s
  `showStatsPanel`), the panel's own background rectangle sized and inserted behind everything
  only once the taller of the two columns' real height is known.
- **List+detail panels** (`scenes/panels/listDetail.ts`) are the shared two-column scaffolding
  Qumatex above, seven guardian panels' own browse steps, and the Lab's own Tutorial station build
  on, rather than each hand-rolling its own copy of the same left-column pagination math: three
  browse by *crystal* (Dresselhaus's single transmute step, Anderson's host-pick step, Majorana's
  browse-by-hybrid-result step -- see their own entries below), five browse by *move*
  (Noether's Moves section, Kondo's, Feynman's move-leveling list, and Landau's and
  Skłodowska-Curie's own two-move lists -- also below), Noether's Stats section
  browses by *stat* (also below, its pane opening on the stat's own name, effect line and
  physics since a stat has no art of its own), Bloch's own
  destination table browses by *world number* ("Bloch in the overworld" below) -- its detail pane
  opens with the Qumatuomi map (`art/qumatuomiMap.ts`) fixed at the top, rendered once showing all
  10 worlds regardless of which row is selected, with the previewed destination's own physics
  blurb/cost/status/confirm content stacked beneath it, in place of the crystal-render-plus-name
  block a crystal-browsing panel's own detail pane opens with -- the map menu at the end of World 10
  browses by *world* the same way, map included ("The map menu" below) -- and Tutorial browses by *topic*
  ("Full tutorial recap" below), whose detail pane has no commit button, as the Story station's: just
  the selected topic's own title, its picture and its body, since browsing a topic is the whole
  interaction.
  **The way out of the panel** (`renderWayOut`) has no row of its own under both columns. A
  guardian's "Farewell" and the "Close" of a station of the Lab stand in the **bottom right
  corner** of the panel, the right edge `18`px from the frame, which is the right edge of the
  detail pane, and `14`px over its lower edge. So every menu is left at the same place, and the
  left column is all list. Panels without columns follow the same rule (`toCorner`): Stats,
  Settings, and "Stay in the Lab" of the Title Screen station. "Step back" on the map page of the cliff only
  turns that page back, and stands in the left column beneath the rows, where it takes the place of one.
  **It stands still while one goes through a list.** A list of several pages has the whole
  height of the screen, whatever row is chosen. A list on one page has the height of its tallest
  row in the language and at the text size of the player (`standStill`), so a young save has a
  panel as small as its rows allow.
  **The bottom row of a pane with Farewell in the corner** is shared: the confirm button stands in
  the middle of the room left of Farewell, `BESIDE_WAY_OUT` (`20`) or more apart, so a finger takes
  the one it means, and it alone has the green of a main button. Where there is nothing to
  confirm, the status line has that room. Where the list is the longer column, status line and
  button go down to the corner together. The page turns of a long Tutorial topic share the row
  the same way. Under a pane that is only prose, a move or a chapter, the button has the row
  alone. No text gives way for this. A label that is wider than
  the room has two lines, and where the pane would then leave the screen the picture on top of it
  is lower by as much (`drawPane`, and in Bloch's panel the map).
  **A guardian with
  only two things to sell is read this way too** (Landau's and Skłodowska-Curie's own panels,
  below): two rows and one full-width pane cost far less height than two half-width panes side
  by side, and neither half was ever wide enough for a full animation stage with an inline
  quasiparticle picker under it. Every pane opens with an art block of `DETAIL_STAGE_H` (`104`),
  with a crystal of `DETAIL_CRYSTAL_SIZE` (`44`). Those two panels run their stage at the taller
  `TUNED_MOVE_STAGE_H` (`144`) instead, since their pane holds nothing else but a few short
  lines. A panel without columns has Farewell in the same corner (`toCorner`): the empty states of
  Anderson, Majorana and Feynman, where it has a row under the one line of text, and Anderson's
  pending two-step pick, a flat centered move list, where "Never mind" stands in the middle of
  that row (`renderCancelFarewellFooter`).
  `LIST_DETAIL_PANEL_W`
  (`720`) is the panel width every list+detail panel uses -- wide enough for the two columns
  plus a real crystal render (or, for a move-browsing panel, its animation preview, or for
  Bloch's own panel, the map) side by
  side, unlike the narrower `600`px width a plain single-column panel (Feynman's own
  question-streak sub-panel) uses.
  `listDetailColumns(panelLeft)` returns the one fixed set of column margins/widths
  every list+detail panel shares (left column `200`px wide, a divider, then the right column
  filling the rest). `renderListColumn` draws the left column exactly the way Qumatex's own
  left column above works (sample-row-measurement fit-per-page, `fitListLabel` ellipsis-trim,
  chosen-plate highlight of the selected row, Prev/Next/Page-N/M once the list outgrows one page,
  at one height on every page, so a short last page does not move the arrows from under the finger) --
  a caller passes its own item list, `idFor`/`labelFor`, which id is currently selected, and an
  `onSelect` callback; nothing about *committing* to a selection lives in this shared piece. The
  right/detail column is always a per-call-site render (`insertColumnDivider` just draws the
  line between the two once both columns' real heights are known) since its content differs
  panel to panel -- Qumatex's own pane (crystal + name + physics blurb, above), a
  crystal-browsing guardian's (crystal + name + cost/status text + a commit button, via the
  shared `renderDetailCrystalHeader` crystal-plus-name block those three panels each build
  their own status text and confirm button on top of), an attack move-browsing
  guardian's (the move's own real battle-effect animation, looping centered in the
  pane, in place of a crystal render + name + cost/status text + a commit button, via the shared
  `renderMoveDetailHeader` block -- "Attack effects" below has the animation's own details), a
  self-buff cast where Feynman's pane or the Lab's Moves station shows one of Kondo's moves (the
  same centered loop, but *over a rendered player crystal* -- a self-buff has to be seen buffing
  something -- via the shared `renderSelfBuffMoveDetailHeader` block), and what stays on the
  crystal rather than any cast in Kondo's own panel (`renderCloudDetailHeader`, the cloud's
  persistent aura, "Kondo in the overworld" below) and in Franklin's panel and the Lab's
  Abilities station (`renderPassiveDetailHeader`, a passive's ground halo). **A move preview
  plays inside its own stage and nowhere else.** The art block those two blocks reserve is drawn
  as a recessed pane (`drawPreviewStage`: a panel frame with the darker
  `STAGE_FILL`, inset `8`px from the column so two stages side by side
  keep a visible gap), and the effect is clipped to exactly that rectangle. It has to be: the
  preview is the *real* battle effect, composed against a whole arena, so a beam falls in from
  above the top of the field and an eruption throws debris well past where it lands. Unclipped
  at panel scale it covers the guardian's own portrait, their opening line, and the room behind
  the panel. The frame is what makes the clip read as a screen the demonstration is playing on
  rather than art cut off at nothing, and the same rectangle feeds both, so the border the
  player sees and the boundary the effect obeys can never disagree. A guardian's
  list+detail step is a **preview-then-confirm** flow, distinct from the plain shop-row style
  used elsewhere (Anderson's own second step, picking a *move* rather than a crystal, still the
  right choice when there's no crystal/move art worth previewing), and from
  Landau's/Skłodowska-Curie's own bespoke two-column panels ("Landau in the overworld"/
  "Skłodowska-Curie in the overworld" below), which show both of a guardian's fixed two moves at
  once rather than browsing a candidate list at all: clicking a
  left-column row only changes which candidate is previewed in the right
  column, at no cost and no effect, so a player can browse freely before deciding; the actual
  action (transmute/dope-in/fuse/learn/travel, cost check and deduction included) only fires
  from the right column's own explicit button ("Become `<name>`," "Dope in `<name>`," "Fuse,"
  "Learn `<name>`," "Make `<name>` active," "Travel to `<name>`"). A button names the action and
  its object only -- the cost/status line directly above it carries the price and the unlock
  state, so the button never restates them. The button reads at the full dialogue-button size
  (`13 * fontScale`, the size of Farewell beside it), on two lines where its label is long, and is
  set smaller only where one word is wider than the room. Where the way out stands in the left
  column, the button has the whole width and shrinks in whole-pixel steps until its label fits on
  one line (and, in the map menu, until it clears `maxBottom`). It is never below
  `CONFIRM_FLOOR_SCALE` (`1.3`).
  Each such panel keeps its own
  transient "which row is currently previewed" field (`GuardianPanelHost`'s
  `dresselhausPreview`/`andersonHostPreview`/`majoranaPreview`/`noetherMovePreview`/
  `kondoMovePreview`/`blochPreview`), separate from the
  persisted
  "which row is committed to" field the two-step guardian (Anderson) already has
  (`andersonSelection`) -- a preview is free to change or abandon, a commit is the one action
  that actually spends anything. Majorana/Kondo/Bloch have no such
  committed-choice field: each is a single browse step, so its own preview field alone (holding
  the previewed *hybrid result's*/*move's*/*world number's* name) drives its whole detail
  pane -- Kondo's actual
  commit (which of its three moves is usable in battle) lives in registry/save
  `kondoActiveMove` instead, written only by the detail pane's own "Make active" button.
  `blochPreview` is `number | null` (a world number), not a string, since Bloch's own rows/markers
  identify a destination by world number rather than by a crystal/move name. Landau's and
  Skłodowska-Curie's pair (`landauMovePreview`/`curieMovePreview` with
  `landauClassPreview`/`curieClassPreview` and `landauClassPage`/`curieClassPage`) browses the
  quasiparticle list under whichever of their two fixed moves is open: two moves is few enough
  that the moves themselves never paginate, while the classes under one of them do at the larger
  text-size presets, opening on the page that holds the chosen one (`PAGE_OF_SELECTED`); see their
  own entries below for their layout and its own
  "Retune"/per-class-unlock buttons.
- **Tutorial** (`scenes/panels/hubStations.ts`'s `showTutorialTopics`,
  `LIST_DETAIL_PANEL_W` wide) is a list+detail panel ("List+detail panels" below) over
  `data/tutorial.ts`'s `visibleTutorialPages` -- the same two-column shape a guardian's own
  browsed panel uses, with a picture over each topic's text. The left column names each topic
  the save has reached (its own short `listLabel` where a topic has one, its full `title`
  otherwise), paginated once the set outgrows one page; the right column shows the selected
  topic's full title, its picture and its body. The body stands at `12 * min(fontScale, 1.5)`px and never shrinks:
  a topic longer than the pane goes on over further pages, broken between paragraphs or sentences
  (`ui/text.ts`'s `pagesOfParagraphs` and `pagesOfSentences`), with the same two arrows and page number as a list
  (`listDetail.ts`'s `addPageTurns`) at the foot of the pane. Every
  listed topic is visible up front rather than reachable only by paging through the rest, and
  the list grows as the playthrough does -- Story Mode lists only discovered topics, in the
  order the game reveals them, so the panel is three rows tall on a fresh save and fills out
  to all eighteen; Superposition Mode lists all eighteen from the start.
  Selecting a row is a scoped update (see "A preview click is a scoped update" further below),
  not a panel rebuild -- only the detail pane and panel chrome re-render, the list rows stay on
  screen.

## Overworld path

- The grid is 27 columns wide and 50 tall at the default Meso world size, and that
  size times its own factor at Nano/Macro (`data/settings.ts`'s `WORLD_SIZE_PRESETS`,
  DESIGN.md §2). The dimensions the renderer draws to are read through
  `scenes/overworld/projection.ts`'s `gridW()`/`gridH()`, which `OverworldScene` sets
  from the grid it is about to draw. Each of the 10 worlds has its own map *shape*
  (`world/mapgen.ts` dispatching to
  `world/generators/world1.ts` .. `world10.ts`, see CODEMAP.md), with one motif that is its physics and outlines that wind like natural
  ones in every world. In the Periodic Desert only the palms are periodic. Every shape still
  obeys the same two rules regardless: no walkable segment is ever narrower than 2 tiles (so
  a wild-encounter tile spawned on the path can never fully block it), and the world's
  guardian tile (`mid`) is a forced, verified articulation point -- every route from the
  start tile to the goal is provably routed through it (`world/generators/shared.ts`'s
  `forceChokepoint`/`verifyChokepoint`), not just placed near the geometric middle of one of
  several possible routes.
- Two per-tile overlays a generator can paint on top of its own shape, both consumed
  generically by `OverworldScene`'s terrain rendering: `regionColor` tints a tile toward a fixed hex
  color (world 1's two broken-symmetry branches, world 3's domains, both blended into
  the tile's ordinary fill via `art/colors.ts`'s `blend`, under the air that lies over the whole
  ground, so a tint drowns with distance as everything else does).
  World 1's two branches grow out of the one field, since an order parameter grows from zero: the
  tint comes on over the first five rows of a branch and goes over its last five. Beside the wood every row is one
  flat colour from side to side, so depth alone carries the change, and a row wide enough on
  screen is painted in four steps of it so that the start has no line across the road. At a gap of the
  hedge between the two domains both tints go out over three tiles, in four steps to a tile both ways. World 3's
  tints name a phase and keep their full strength everywhere. The second overlay is `biomeOverride`,
  which swaps which
  world's whole `art/biomes.ts` entry a tile renders with instead of the current world's own
  (world 9's patches, each independently borrowing one of worlds 1-8's look). An off-path
  `regionColor` tile renders in that tint *and* carries its biome's terrain accent, and world
  3 needs both at once: the tint says which bulk phase the tile belongs to, and the accent
  ('deadFloor', see below) is what says the tile cannot be walked on. Its rubble takes its own
  colour from the tint rather than fighting it, and reads the domain's topological invariant
  back out of it (`world3.ts`'s `invariantOfTint`) to decide how many slabs stand proud there.
- **The walkable floor is one flat colour.** Nothing keyed to a tile's own `gx`/`gy` is drawn
  on the route the player walks, in any world: a floor carrying its own pattern competes with
  the walkable/impassable boundary for exactly the attention that boundary needs, and "where
  can I walk" is the question the ground has to answer first. Depth-driven variation is not
  within-row variation and stays -- the depth fog is uniform across a row, and the change of
  colour in the border country runs along the road, so both read as distance rather than as
  texture. A world's own character is carried
  by its palette and by the impassable surround beside the route (`terrain/materials/`), not by
  what the floor is painted with. The per-world floor motifs stay written behind
  `terrain/decoration.ts`'s default-off `GROUND_MOTIFS_ENABLED`. The one thing that may vary
  within a row on the floor is a *gameplay signal* rather than texture -- the light on the guardian's
  hill immediately below.
- The guardian's hill has a painted light on its top, a soft shaft and a pool on the ground
  (`art/guardianLight.ts`, "Guardians in the overworld" below), so the one way across reads as a
  place the player is led to and not as an arbitrary narrow spot.
- **Off-path ground reads as unambiguously "you cannot walk here", in every world.** Two things
  say it. The first is a step: the walkable ground stands above everything else, and the side of
  it is in view wherever it faces the camera (the **bank**, "Smoothed ground" below). The second is
  what lies beyond, which is a real substance and not a colour: a wood, scree, flood water, the
  sea, the depth of a canyon, lava. The grid the player walks on knows of no elevation; heights belong
  to the picture alone ("Smoothed ground" below).
- **Things stand on the ground.** A tree, a palm, a boulder, an ice serac, a clump of reeds is an object on
  its tile, the same as a guardian or a door. Each one stands on a fixed point of its own tile's
  ground and is sized by that point's distance, so it moves on screen exactly as the ground under
  it does and leaves the frame by the bottom edge with it. All of the ground is painted first,
  then the shadows of everything that stands, then the objects from the farthest to the nearest,
  so none is cut by the ground beside it and nearer ones cover farther ones. Beside the road an object's foot
  is held on its own tile's ground, so the road's edge stays clear. A tall object that stands
  nearer the camera than the player's crystal passes in front of it, at 40% strength while it
  crosses the crystal and solid otherwise, with the strength coming on over a few frames: the
  depth reads right and the crystal is never hidden. An object is lit from the side its world's
  light comes from and throws its shadow away from it.
- **A liquid is one surface.** What varies on it is drawn as the contour lines of one smooth
  landscape that runs across the whole world and falls to nothing at the shore, so no line of it
  follows the tile grid. A liquid made of tiles is a floor.
- `terrain/paint.ts`'s `drawOffPathTile` paints the tile in its biome's own `ground` color (tinted
  toward a `regionColor` domain where the tile belongs to one) and lays on what the biome's
  `wallTheme` calls for (`art/biomes.ts`, resolved per-tile via `biomeOverride` above; see the
  Biomes table below). A tile's accents fade over the last stretch before the end of the draw
  distance:
  - **'forest'** (the Mean Fields, world 1): dense summer canopy, drawn as a wood rather than
    a hazard -- no glow, no motion. Its tree sprites are the game's one shared terrain sprite
    (`art/trees.ts`). A tree has its trunk and its three-lobe crown at every distance, and nearer by the
    light on the crown and the shadow under it come in. The wood stays at full
    density throughout, on the kept land. Most trees are the wood's plain green and some a lighter or a bluer one,
    each crown is lit on the sun's side, and bushes in flower fill some of the gaps.
  - **'palms'** (the Periodic Desert, world 2): date palms (`art/palms.ts`), each with a ringed trunk that
    bends a little, a crown of eight fronds that arch out and hang and two young ones over them, and a
    short star of shade toward the camera. The fronds are the same at every distance, combs of a
    few broad leaflets. The narrow leaflets, the shade and the rings come in over them nearer by, since
    a grove is some hundreds of palms in view. The sun stands ahead and to the right, so the right of
    everything is lit. Two strict lattices, and the regularity is the point in both: a palm's height, lean and
    crown vary, its place never does. The grove carries one on every second
    tile across, in the same rows as those in the sand, three tiles apart; the palms in the sand are the generator's own periodic array (`world/generators/world2.ts`),
    which arrive tagged as feature cores. Those stand in the pale sand of the road itself,
    with no step around them (`TerrainTile.planted`).
  - **'deadFloor'** (the Winding Borders, world 3): the sunken bulk one storey down, drawn as
    fields of dead boulders -- each with a lit top, a front and a side turned away, and a hard
    cast shadow thrown the same way by a fixed afternoon sun, tinted by the domain they lie in. **The shadow is what
    does the work**: it is the hard light/dark boundary that reads as relief, and without it
    the bulk measures a local contrast of 0.03 against 0.8-2.1 for every other world's
    surround, which is a surface-less expanse and reads as walkable floor. Three rules hold:
    blunt shapes only and no glint (points and sparkle belong to the crystals, and the player
    and every wild encounter is one); nothing animates, since wind races over this world while
    its ground stays perfectly still; and every phase keeps its rubble, including the trivial
    one. Every tile has one stone, a few of them large and most of them small, half sunk in the
    ground, each with shoulders, a crest and a brow of its own and with no sharp corner in its
    outline. It is the same stone at every distance. What broke off it, up to two small pieces at its
    foot, grows out of the ground nearer by. A domain's topological invariant is countable in it -- one slab
    standing proud of the bed per unit, from none to three -- so the label survives the colour
    being drained. The slabs of a tile stand side by side and are taller than they are wide,
    where the rubble lies flat, so that a count of two and one of three are told apart. They are
    there up to about twelve tiles away, near enough to be counted.
  - **'charged'** (the Storm Flats, world 4): a plain under storm water, darker than the road.
    The higher parts of it stand out of the flood as islands of heath, in two or three tones
    whose outlines are contour lines, with grass bent by the wind, a low slate crag here and there
    and trees the lightning has killed (`terrain/materials/heath.ts`, `pools.ts`). Rain draws
    rings on the water near the player. The strike is a separate pass drawn
    *after* the atmosphere (`terrain/materials/charged.ts`'s `drawStormStrikes`), because a
    bolt crosses the air as well as the ground and one painted under the haze is one the haze
    puts out. Three rules bind it. A strike **only ever lands on an impassable tile** -- that
    is the world's entire message, and the column is searched along the chosen row rather than
    picked outright, so the constraint costs no cadence where the corridor is wide. Past the pass
    the row searched is the far edge row, which is what the ground there repeats, so the storm
    keeps its cadence up to the goal. The tile is chosen once per strike and stays struck until the
    flash is over, however far the player walks meanwhile. It is
    **occasional** -- two slots on incommensurate cycles, each alive for a twentieth of its
    own, which is about one flash every three seconds with the frame dark between them. And
    its light is **local to the tile it hits** (nested ground pools, a sheathed bolt), never a
    wash over the frame: a strike is momentarily the brightest thing on screen and gameplay
    owns the extremes, so the route and the player's crystal keep their values through one.
  - **'ice'** (the Vortex Glacier, world 5): dark melt water round the sheet, with pale floes
    drifting on it near the player and seracs of blue-white ice standing in it, plus the
    vortex pits punched through the sheet. A pit is an Abrikosov vortex drawn whole rather
    than tile by tile (`drawVortices`, called from `drawTerrain` with the row of its near rim,
    over the disc the generator punched and kept blocked): a bowl that
    darkens evenly from its faint edge to its centre, one faint closed streamline, four pale
    streamlines spiralling from the rim into the core -- widest and brightest at the core,
    decaying outward over the penetration depth -- and the core itself, dark where the
    condensate is gone with the trapped flux glowing in it on a slow pulse. The arms turn
    together once every twelve seconds at a constant rate, a persistent current, in the same
    sense in every pit. Every point is generated on the ground plane in tiles around the
    core and projected with the tile projection, so the swirl foreshortens with the pit and
    stands still in the world, and the streamlines are the only lines in the bowl. The field is expelled everywhere else in
    this world, so the pits are the only place it can be, and the glow is that field made
    visible where the physics puts it.
  - **'coast'** (the Restless Coast, world 6): one material drawing two surrounds, told apart by
    the tile's region tint (`world/generators/world6.ts` tints every tile seaward of the beach
    and none of the rock). The rock is a boulder per tile -- the tile's own outline pulled in
    toward its centre by a different amount at every corner, lifted by its own height with
    dark front faces dropped to the ground and one facet catching the light -- in two greys
    by sublattice, so the field is a checkerboard made of stone; where the checkerboard slips
    by one rock a wide crack with a lit lip runs along the tile edge, the domain wall. The sea
    is one body of water with one wave travelling through it toward the beach
    (`terrain/materials/sea.ts`): a steep front and a long back, light blue at the crest and dark
    blue in the trough, which are the two signs of the transverse spin. Foam stands where a crest breaks,
    more of it the nearer the shore, and a wash runs up the wet sand with every swell and back.
    There is no other colour in it. A lagoon is the same water with ripples and no swell.
  - **'canyon'** (the Entangled Canyon, world 7): the depth under the road, with all of its rock
    under the road's own surface (`terrain/materials/canyon.ts`). The walkable islands stand on columns of banded
    sandstone, the bridges between them are rock, and free pillars stand round the road, some
    joined to a neighbour by a natural arch and some alone. The sun is low, so every face is
    either gold or in deep red shade, the strata run level through all of the rock, and the
    depth goes over into warm haze. Beside the road the rock stays under the road's own level,
    and farther out the pillars rise over it, so the player walks between tops and hides nothing
    of the way. The outline of the rock is the same at every
    distance. The strata come out of the plain rock nearer by.
  - **'lakes'** (the Screened Lakes, world 8): still water that mirrors the evening sky, violet
    with streaks of rose. Small islets with a few spruces stand in it, each over its own dark
    reflection (`terrain/materials/lakes.ts`), and clumps of dark reeds rise from the water with
    a low mist on it that thickens with distance. A lone bright point burning in the water
    is a local moment, ringed by small cool counter-lights that draw inward and brighten as the
    screening cloud closes -- wide and faint with the moment still burning near the world's
    entrance, shut tight with the point out deeper in, driven off the tile's own grid row. The
    generator marks the middle of each pool the shelf parts around as a feature core, so a moment
    is always burning inside a split. An occasional pool wavers with the player's own crystal
    colour, in a few soft shapes that never settle into a likeness.
  - **'lava'** (the Defective Volcano, world 9): everything beside the road is molten. The melt is
    dark red with brighter currents winding through it, and plates of cooled crust drift on it
    near the player, all of it one surface without a tile in it (`terrain/materials/pools.ts`).
    Crags of basalt stand in it with a glow round the foot, and nothing floats in it but its own crust. The value stays under that of the walkable clay
    whatever glows, and takes less of the air than the ground does, since it shines.
  - **'consuming'** (the Devouring Mirror, world 10): the network, laid on near-black ground --
    glowing nodes joined by weighted links (three grades of weight), activation sweeping away
    from the player toward the pass, links discharging in white for one time slice at a time,
    density rising along the corridor and the last dozen rows tinted the player's own color.
    Drawn as one connected object by its own pass rather than tile by tile (a link between two
    tiles belongs to neither), thinned with depth and sharing fill/line styles across a row to
    stay inside the world's draw budget. Behind the pass, over the atmosphere, the event horizon:
    a black disc, photon ring, beamed accretion disc, infalling motes and the network's last
    links streaming up into it, all taking the player's color as they close -- and inside it a
    network in the player's own silhouette, inverted (`OverworldScene`'s mirror ghost). It fades
    in with the boss and is capped so its top edge clears the world-name plate. The battle
    arena has the same network and no event horizon -- that belongs to the walk up to the pass.
    **In the Ultraquantum edition the light runs the other way**, out of the ball and over the world:
    the fronts in the ground come from the pass and run on past the player, the lights leave the ball
    along the last links, and the motes unwind from it (`flowOf`, the same motion with its time reversed).
  A ground-tile fill itself (walkable or off-path, accented or `regionColor`-tinted) is a
  single flat color per tile, not a per-tile diagonal-facet/gradient shading -- floors read
  better flat; don't add such shading without asking first.
- Each biome's `ground` and `path` colors hold a wide break between them, so the walkable read
  survives where the bank is turned away from the camera or too far off to be seen: telling at a
  glance where the player may walk is a gameplay requirement, not a matter of taste. Hue alone is
  enough where it is unambiguous (world 1's wheat through green wood); the dark biomes lean on
  value instead (world 8's grass held far lighter than its water, world 9's scorched clay lighter
  than the lava).
- **Smoothed ground.** Every world's ground plane is drawn this way. The rule above is about a
  tile's *interior*, and this treatment leaves it intact -- every fill is still one flat color.
  What it decides is the *shape* of the fills and what is laid over the scene as a whole:
  - The walkable/impassable boundary is traced on the tile lattice and redrawn as a curve
    (`art/contours.ts`, "Overworld terrain rendering" in CODEMAP.md), so a region edge that
    turns reads as an organic shoreline rather than a stair-step of axis-aligned quads. The
    curve carries no bias to either side: it starts on the grid lines themselves and bends
    only where the boundary turns, so along a straight run the drawn edge lands exactly on the
    tile edge movement collides against, and a diagonal staircase smooths into a diagonal
    rather than a scallop. No corner travels more than `sqrt(2)/4` of a tile from the lattice,
    which leaves the curve at least that far clear of every tile centre -- the margin an
    entity standing on a tile gets, since entities stand at tile centres (see "Standing on a
    tile" below).
  - There is no per-tile seam stroke, so a run of same-kind tiles reads as one continuous
    region rather than a grid.
  - A **bank** runs along the walkable side of the boundary (`terrain/bank.ts`): the side of the
    step down, lit at the lip and dark at the foot, drawn only where it faces the camera. Its
    height is the world's own, from 0.16 tiles in the Mean Fields to 0.6 in the Winding Borders,
    its colour is the material the road is cut from, and its light comes from one side with a
    little variation from step to step so that a wall is not a strip. In a hole narrower than
    its depth the near lip hides the foot of the far side. The canyon's walls are its own rock
    and it has no other bank. Along the lip runs a thin **rim light** in a pale tint of the
    biome's path color, which also keeps the walkable region's own shape readable further into
    the distance than its fill alone manages.
  - **The land has heights** (`terrain/relief.ts`). One height per tile corner, worked out once
    per map, moves the ground and everything on it up or down the screen, and the camera goes up
    and down with the player, so the crystal stays where it is in the frame. Each world has its
    own landform: how far the whole country swells, how high its hills are and how sharp, how deep
    its hollows, whether its slopes are stepped, and in a world of liquid how far off the other
    shore lies. The hills are low beside the road and rise away from it, and close in at the
    two passes. No hill reaches over the line from the camera to a piece of road in sight,
    liquid is level, and the land takes light from its slope while the walkable ground does not.
  - **Depth haze** belongs to the ground itself: every piece of land carries the air of its own
    distance, and so does whatever lies or stands on it, so the fog has no step from tile to
    tile. On the level land of the Canvas renderer it is one ramp down the screen
    (`sky.ts`'s `addGroundAir`), since on a plane a row of the screen is one distance. A wash that is
    painted is painted as *abutting gradient bands*, never as overlapping ones: two
    translucent rects sharing a scanline blend twice there and draw a bright line at every
    seam.
  - **The ground plane always reaches the skyline** (`dev_notes/WORLDS.md` §4 is the spec).
    Terrain is repeated in depth past the grid's far edge the same way it is repeated sideways
    past the left and right edges, so a world never visibly terminates. Row by row, with all that
    stands on them, it is drawn 24 tiles far (`KEPT_TILES`). Past that the same land goes on as
    one surface of larger pieces, with its hills, its road and its colours, out to where the air has
    all of it, and mist and landmarks stand on it ("The horizon" below). On the level land of the
    Canvas renderer that far country is plain ground going into the air, and the mist on the skyline lies over
    the feet of the landmarks.
  - **What stands on the land comes out of the air.** Trees, rubble and grass are not there on the
    farthest row and are whole three rows nearer (`SEEN_TILES`). So do lava, water channels and
    every other mark on the ground, so none of them ends in a line. The hill they stand on is
    seen long before them. No object and no hill ever grows up out of flat ground.
  - **The ground reaches both frame edges at every depth.** How wide the ground has to be
    painted depends on how far away it is: the projection shrinks a tile-width toward the
    vanishing point, so a lane window that fills the frame up close covers a narrowing wedge in
    the distance. Painting the width the frame actually needs, per row, is what keeps the far
    corners of the screen off the bare backdrop -- a distant wedge of terrain on flat fill
    reads as a world that stops, however far back the stopping point is.
  - **The repeated road is intentional.** Repeating the far edge row repeats the walkable path
    with it, so a road runs on past the world's own end -- the one detail that says the ten
    worlds are one road rather than ten rooms. It runs on in both gate states: while the rival
    stands it runs on under the golem holding it, so the way to the next world is visible before
    it is walkable (the throat row refuses the step until the rival falls). It is scenery, not
    passage: movement still collides against the real grid, and the player leaves through the
    goal tile.
    From far away it goes into the land on its two sides (`terrain/landMesh.ts`'s `ROAD_FROM`: all there up to
    ten tiles from the pass, gone from 22 on), because from the middle of a world the strip stands on the horizon
    like a sheet. It goes down the height of its bank and takes the colour there, both together. With the colour
    alone it still stands before the land that is farther away and paler, as a dark sheet. In the ultraquantum worlds and toward the canyon it is always there.
  - **The land becomes the next world's before the pass does** (`terrain/border.ts`). Over the
    last seven rows the ground, the road and what stands beside it go over to the next world's,
    half and half at the pass, and the next world's first rows start from that half. The colour runs through
    each row with no step between them, and which of the two worlds a tree or a palm belongs to
    is a fixed throw per tile. The sea is one sheet of water and is not broken up.
  - **The air ahead becomes the next world's air.** Over the last part of the route the
    haze target lerps toward the next world's own haze color, reaching four-fifths of the way
    at the goal row itself. The fog is applied in proportion to depth, so this recolors the
    distance and leaves the ground underfoot alone. It follows the route and not the gate: the
    guard closes the road and not the view. World 10 has no next world and keeps its own air the
    whole way.
  - The guardian chokepoint's glow falls off radially from the guardian's own tile and carries
    no outline, so the gate reads as a pool of light rather than a hard rectangle laid over a
    floor whose every other edge curves.
  - Where the camera stands close enough to the grid's left/right edge that the visible lane
    window reaches past it, **margin columns** (`terrain/paint.ts`'s `drawMargin`) continue
    each row's edge tile off-grid -- same biome, same `regionColor` tint, same terrain accent,
    but always as impassable ground -- so the world runs to the frame edge instead of stopping
    on a stair-stepped strip of bare backdrop. The grid-edge boundary of a walkable edge tile
    is already part of the traced contour (the trace treats out-of-grid as impassable), so the
    floor side keeps its usual curve, bank and rim against those columns. **Margin rows**
    (`drawRowBeyond`) are the same idea in depth, with one deliberate difference: they repeat
    the far edge row's terrain *kind* as well as its color, so the path repeats with it, and
    the trace is fed the far edge row's walkability for every row beyond it so no boundary
    curve, bank or rim is drawn across a road that continues.
  A `regionColor` domain's own boundary is not part of the traced contour -- only the
  walkable/impassable line is -- so where two domains meet inside impassable ground the color
  break there still follows the tile lattice. World 3 draws its **lit border** on that break
  (`terrain/borders.ts`): a line in the path's own colour at that depth, haze included, 0.09
  tiles wide inside a faint glow of 0.32 tiles, over the row's ground and under its rocks. It
  must read as the same light as the ledge and never as a road, whose narrowest run is three
  tiles. The edge of a World 9 `biomeOverride` patch is traced and smoothed by the same rule
  as the walkable boundary, and each side takes a third of the other's colour over the last 0.17
  of a tile before it, so a patch lies in the scorched ground as a piece grown into it. It wears
  no bank and no lit lip, since those say where the player can walk and a patch does not change
  that.
- **Standing on a tile.** Everything in the world -- the player's own avatar, wild crystals,
  the boss golem, guardians, doors, pickups -- is placed by its *ground contact* (the point its
  shadow is drawn at, `foot` in `OverworldScene`'s `WorldSprite`), and that contact lands on the
  projected centre of the tile it occupies, never on a tile edge. Together with the unbiased
  boundary curve above, that is what keeps a crystal walked flush against terrain reading as
  standing *next to* it rather than in it, at every distance. Art that deliberately hovers with
  no contact of its own -- a qumatessence cloud, a guardian adrift -- uses a zero offset, which
  hangs it over the tile centre instead. The player's avatar is drawn at one fixed on-screen
  spot, so the camera sits a fixed distance behind the player's tile
  (`CAMERA_BACK_TILES`) and that spot is derived from the projection rather than picked by eye;
  the ground the player has already walked over is what fills the bottom of the frame.
- Decoration (flowers / crystal glints) is placed in the off-path terrain only, not on
  walkable tiles -- those are reserved for wild encounters and qumatessence pickups.
- Qumatessence tokens are scattered across a handful of walkable tiles per map
  (`world/generators/shared.ts`'s `scatterTokens`), on ground that is a detour when the
  shape has enough of it, meaning that the way from start to goal by that tile is clearly
  longer than the shortest one. So a pickup is a reason to leave the straight way.
- Nothing ever materializes in frame. Wild crystals and qumatessence both come back as a
  world is walked (DESIGN.md §2's "Respawning"), and every one of them is placed beyond the
  far edge of the drawn world, ahead of the player, so the only way to meet one is to watch
  it come out of the fog -- the same "seen coming rather than sprung from nowhere" read the
  guardian and boss landmarks are placed for.
- Corner HUD: one column of plates at the top left, `8` px in: the world name (white on
  translucent black), the epoch line once a second epoch is unlocked, and under them the
  qumatessence counter in gold `#ffe066`, its icon, the word and the number ("Qumatessence 120").
  All three are in the display face and begin at the same distance from the edge, and the cloud of the icon ends
  before the word also at the widest moment of its breath (`ICON_ROOM`, `ICON_MAX` in `ui/qumatessence.ts`).
  The word is there so that a new player knows what the number counts. The Lab has the same
  counter at the same corner. A long name or a large text-size setting wraps the name onto a
  second line and the rest of the column moves down with it. The bottom-right corner carries one small always-on hint, "Press Enter to go to the
  Lab" (muted blue-grey `#8fa0c9` on translucent black, matching the Settings station's hint-line
  color) -- the one persistent on-screen key reminder on this screen, since the world<->Lab
  shuttle is used far more often than the other keys; movement/M/H aren't repeated here and
  stay covered only by the Lab's Tutorial station, so a fixed line for every key wouldn't stack
  up against this corner's overflow risk. While a panel is open none of this is on screen,
  except the counter over a guardian's panel ("Behind an open panel" below).
- **The frame** has one still touch over the world and under the HUD: its corners are a little
  darker than its middle, in a dark tone of the sky (`scenes/overworld/farLand.ts`). The middle is clear from the
  top to the bottom of the frame, since the area that is painted over is what the shade costs.
- **The air is clear.** Nothing floats in front of a world or an arena, no dust, rain, snow or
  sparks: small points over the picture read as dust on the screen or as pickups. What moves
  belongs to the sky, the land or a crystal.
- Map regenerates fresh (new `Math.random` layout, retried internally up to 10 times against
  the two invariants above before falling back to a plain wide corridor) on first load and on
  an explicit world change that's genuinely new ground -- Bloch's teleport, a backward pass, a
  debug warp, the Hub door/Lab Enter-key into a world never yet visited, or (World 10 only)
  transmuting/fusing into a new form -- while standing there, or in the Lab with a World 10 map
  in progress, in which case the trip back out lays out the new shape if the form gives
  another one -- since World 10's shape is keyed off the player's own current type. A round trip
  through a battle, or leaving to the Hub and
  coming back (Enter from the world, the Hub door, or the Lab's own Enter key), instead
  restores the exact same layout and player position (`OverworldScene.saveMapState`/
  `restoreMap`) -- every path back to the Hub goes through `OverworldScene.returnToHub()`,
  which snapshots the current map/position into the registry's `mapState` first, so the next
  entry into that same world (`HubScene.canResumeWorld()`, above) resumes exactly where the
  player left off rather than regenerating; the
  pre-battle encounter dialogue itself never leaves the overworld scene, so passing on it
  needs no round trip at all.

## Biomes (`art/biomes.ts`)

Per-world skin: the two sky colours, off-path ground color, on-path trail color, which floor motif
the world would carry and how much of the route would show it (behind `GROUND_MOTIFS_ENABLED`, off
by default -- see "Overworld path" above), fog blend target, the colour of the light that falls on
its ground (`light`, read by the guide's pictures) and the colour and side of the light it throws on a
crystal's edge (`rim`, "Crystal sprites" below), whether clouds render and how fast they drift, the
dim tone of its land from afar (`hillColor`), and (see "Overworld path" above) what the
off-path terrain actually *is* -- `wallTheme`. The painted sky of each world is
`art/skyPainting.ts`'s and its landmarks are `art/landmarks.ts`'s ("The horizon" below).

### The three rules every world is judged against first

`WORLDS.md` is the authority on what each world is; these are the visual rules that generate
those decisions, and a new world or a revision to an old one is checked against them before
anything else.

**The naming law.** No name promises anything the texture doesn't show. Every world name is a
physics word plus a terrain word and both halves must be visible on screen. Two corollaries:
**no physicists** (only the guardians carry the name of a person) and
**no quasiparticles** (those are the moves and the creatures, with their own namespace). Both
push names away from proper nouns, which cannot be drawn, and toward phenomena, which can. The
vocabulary stays short and plain: the rule polices obscurity, not intensity.

**The light rule.** The sequence is one long day dying, and the day is coherence -- morning,
midday, afternoon, storm, overcast twilight, a night lit by the sea, **the last sun**, dusk,
firelight, the network's glow. World 7's sun hangs low and is the last one: World 8 is the dusk
after it, and **from World 9 on every light is emitted by the world itself**, never received from
above, starlight excepted. World 6 is the first night. This costs nothing but palette
discipline and it is the premise made visible, so it is not negotiable for atmosphere's sake.
No text for a player says the rule (WORLDS.md, "The light rule").

**The two escalation spines.** Both must be legible in a screenshot cropped to the player's
feet. What the impassable terrain *is*, from "you just wouldn't walk there" to "it would kill
you": forest, stone, scree, a flood the storm strikes, melt water and vortices, broken rock and
open sea, the depth of a canyon, water that takes you, lava, terrain that consumes. What the
walkable ground *is*, from ground built for walking (a field path, a lane of sand) through ground
that merely happens to be traversable (ice, a shingle beach) to what is left standing (rock
bridges over a canyon, a shelf the water closes in on, scorched clay between lava, a surface that
dissolves behind you). A world where neither spine holds will read as placeholder art.

**The unwalkable looks clearly unwalkable, in every world**: a step down at the edge of the road
and a real substance beyond it ("Overworld path" above). It is checked in a screenshot with the
player's crystal removed, by asking where one could walk.

Three constraints every entry has to satisfy, all consequences of treatments every world uses
rather than free style choices:

- `ground` and `path` must hold a wide break (see "Overworld path" above), so that the read does
  not hang on the bank alone.
- `fogTarget` is the air of the middle distance, and it ends on the skyline in the foot of the
  world's own sky (`skyPainting.ts`'s `skyFoot`). It belongs to the same light as the sky: pale
  over the day worlds, dark in the storm and the night, warm in the canyon. Near a world's goal
  end it is carried toward the *next* world's `fogTarget` (see "Overworld path" above).
- `skyTop` and `skyBottom` are the ends the painted sky is mixed from and the tone of the clouds
  and of the frame's corners, so they have to be the colours the finished sky has.

| World | Biome | Sky/ceiling | Off-path ground | Path | Decoration | Clouds | Wall theme |
|---|---|---|---|---|---|---|---|
| 1 | The Mean Fields | pale morning blue (`0x8fd0ff`→`0xe8f6ff`) | dark canopy `0x16341c` | pale wheat `0xd9d295` | flowers | yes | **forest** |
| 2 | The Periodic Desert | hard midday blue (`0x5aa6e0`→`0xd6e6f0`) | ochre sand `0x9c6a3e` | pale sand `0xdcc9a8` | mosaic (every tile) | no | **palms** |
| 3 | The Winding Borders | bright afternoon (`0x4f9fd8`→`0xcfe6f2`) | dim slate `0x394349` under dead teal/ochre domain tints | lit ledge `0xdfe6e2` | edge flow (every tile) | yes, drifting | **deadFloor** |
| 4 | The Storm Flats | storm (`0x151a3a`→`0x3a4270`) | flood water `0x22305c` under heath islands | bare wet ground `0x8488a4` | orbit rings | no | **charged** |
| 5 | The Vortex Glacier | overcast twilight (`0x3c4a56`→`0x6e808c`) | melt water `0x26485a` | swept ice `0xa8c8d4` | flow lines (every tile) | no | **ice** |
| 6 | The Restless Coast | deep blue night (`0x050a14`→`0x0d1622`) | cool dark rock `0x262c33`, sea tiles tinted toward `0x0e3263`, glowing crests | shingle `0x7c8791` | ripples | no | **coast** |
| 7 | The Entangled Canyon | the last sun (`0x4f6f94`→`0xf4cf94`) | red rock in shade `0x4b3029`, open to the depth | pale sandstone `0xf0d9a6` | lanes and rungs (every tile) | no | **canyon** |
| 8 | The Screened Lakes | dusk, violet to rose (`0x232b56`→`0xe39a94`) | water `0x2b3260` | dry grass `0x84906a` | mist motes | no | **lakes** |
| 9 | The Defective Volcano | scorched red-black (`0x1a0808`→`0x3a1414`) | lava `0xa8300f` | scorched clay `0x6e4c40` | cracks | no | **lava** |
| 10 | The Devouring Mirror | silver-violet (`0x2a1a3a`→`0x6a4a8a`) | near-black `0x0a0612` under the network | dissolving silver `0xd8c8ee` | dissolve (every tile) | no | **consuming** |

Every world owns a hue, because unassigned colours are where collisions breed. Pure violet belongs
to the Devouring Mirror by right, as the finale, which is why the Storm Flats are indigo
rather than storm-violet, the Restless Coast's night is a pure blue, and the
Screened Lakes' violet never stands without its rose. The coast's sea is blue in two values, light
crests and dark troughs, clearer than World 4's indigo. The Entangled Canyon and the Defective Volcano
are both warm, and value keeps them apart: sunlit pale rock under a bright sky against fire in the
dark.

The Mean Fields are the one world whose value break runs the way a field runs rather than the
way a track does: pale wheat underfoot and dark canopy around it, so the walkable route is the
*bright* thing on screen. World 9 stays entirely inside its warm red family -- the walkable
route is scorched clay, dull and brown beside lava that is dark red and saturated. World 3's
domain tints (`world/generators/world3.ts`'s `DOMAIN_PALETTE`) are two families of
dead teal and dead ochre, three tints to each spin Chern number from 0 to 3. Two domains
that share a seam always differ in invariant, so they never share a tint -- the walkable seam
only exists where two disagree -- and of its invariant's three tints a domain takes the one
furthest from its neighbours'. All are held well darker than the pale lit ledge: the
domain-vs-domain hue contrast is the world's physics made visible, and the value gap to the
path is what keeps a bulk from ever reading as walkable ground.

## The horizon

`dev_notes/WORLDS.md` §4 is the spec; this is the visual rule it comes out as.

**Everything on the horizon has a place on the ground.** The next world is seen from afar
because it is there, and the walk brings it nearer. Nothing on the skyline grows, moves or
fades as a function of the route, except the air and the sky, which have no place.

**One camera sees all of it.** A thing has one place and one height, and the projection alone moves
it on the screen (`dev_notes/WORLDS.md` §4, "Nothing comes up out of the ground"). Walking toward it,
its foot goes down the frame and outward. Do not lower what is far, do not ease a height in with the distance,
and do not hold anything at a fixed row of the screen. The component test `overworld: far things on a
forward walk` measures this.

**A foot is as far in the air as its ground.** The top of a mountain may stand clear, and down to its foot it goes
over into the air that lies on the land there, or it would hang over nothing.

**Land ends and sky begins on the skyline**, `SKYLINE_Y` in `scenes/overworld/projection.ts`,
a quarter of the way down: the row in which level ground is `FARTHEST_TILES` (150) away. The
projection's own horizon, where its rows converge, lies nine pixels higher (`HORIZON_Y`). The camera looks
*down* onto the ground, which owns the rest of the frame, and the sky is the strip above. A hill in the
distance may stand over the skyline.

The sky is behind everything. The land, the landmarks and the banks of mist stand in front of it, each
before what is farther away than itself, so a near hill hides the foot of a mountain.

- **The sky** runs from the world's own zenith to a foot colour on the skyline, with what lights
  it: a sun with its glow, clouds lit from the sun's side, a storm deck, an overcast, a pale
  light over the sea, an afterglow. The aurora belongs to the ultraquantum worlds. Worlds 1 to 3 have a high sun, the Vortex Glacier a pale disc behind the overcast, the
  Entangled Canyon the last one, low and gold. No other world has a sun.
  It is a painting, made once into a texture when the world is entered (`art/skyPainting.ts`),
  so it can be soft and detailed and costs one image a frame.
- **The landmarks** (`art/landmarks.ts`, placed by `farLand.ts`'s `addHorizon`) are the world's
  surround at the size of a mountain: wooded hills, dunes with palms at their foot, broken shelves of rock, bare rises
  with dead trees, ice peaks, basalt prisms with the light of the sea on their tops, buttes, low
  hills with spruce on their backs, burning ridges and volcanoes, the network grown up into the
  air. Each is a painting of one object standing on its foot, and there are four variants of
  each. The great volcano of World 9 is a fifth one of its own, placed once past the end of the world
  (`GREAT`), and it is the only landmark that the next world shows too. They stand beside the road at places counted from their world's entrance, in this
  world and past its pass in the next, and are drawn where the camera's projection puts them,
  with their foot on the land at that place. The lowest part of the painting goes over into the
  land, so no foot is a line. The colour of the air is mixed into each, more of it the farther off
  it is, and it comes out of the air over the farthest 35 rows.
- **The mist** is eight soft banks that lie at places on the land, so the walk brings them nearer, and they
  drift a little by themselves. Each thins out before the walk reaches it and begins again far away, out
  of the air.

**Sky, mist and ground are one atmosphere**, and the skyline is a location inside it rather
than a boundary between two pictures. The foot of the sky, the mist that stands on the skyline, the
end of the ground's fog and the air over the landmarks are one colour (`sky.ts`'s
`skylineAir`), and all of them move with it together near a pass. Every falloff is smoothstepped,
since the eye finds the place where a gradient *stops changing* as readily as it finds an edge.

The clouds of the Winding Borders (`art/clouds.ts`) are objects of their own that race over a still
land: heaps of ellipses on one low base, opaque, with a shaded underside and a lit top. There are
five shapes and no two in one sky share one, and a smaller cloud reads as a farther one, so it
goes slower.
In the ultraquantum world the same clouds stand in a night sky, so a pale blue light falls on them
in place of the white of the day (`look.ts`'s `cloudLight`). In the last morning they are white.

**The next world's sky comes with the last third of the route**, over the lower part of the sky
only and without its sun, and the air goes over at the same time. It follows the route and holds no
matter whether the pass is open.

**The adjacency rule: adjacent distant selves must differ in shape-language or sky-activity,
never in hue alone.** The air already guarantees that hue shifts; this catches the case where hue
is *all* that shifts, and it is checked in the middle third of each world, where both stand in one
frame. Two pairs are requirements rather than suggestions. **Winding Borders to Storm Flats** are
both low, so the difference is the sky: a dark deck with arc-flashes against
stepped plateaus under racing cloud. **Vortex Glacier to Restless Coast** are both cold and dark, so
the shape separates them: sharp random ice peaks against regular blocks over dead-flat sea.

Three rules govern a landmark:

- **It is the surround, never a hill.** A generic ridge in ten colours is the theming *not*
  made visible at distance.
- **It goes into the air with distance.** Near by it has colour and two faces, far off it is one
  value a little darker than the sky. One that keeps its contrast at the skyline is a cut-out.
- **It never outshines what stands on the road.** It is judged with the rival in the
  pass, whose outline has to be the strongest thing in the upper half of the frame.

An animated extra may stand on the skyline where a painting cannot say it (`art/horizons.ts`): the
next world's (`DISTANT_SKIES`, near the pass: the Storm Flats' arc-flashes). The Storm Flats' own
storm is not in that table, because it is an event that lands, drawn with the terrain it strikes.

## Qumatuomi map (`art/qumatuomiMap.ts`, `art/qumatuomiPaint.ts`, `art/finland.ts`)

The world map is Finland, lying on its side: north is the left edge and south the right.
`art/finland.ts` holds its real coast, islands and large lakes (Natural Earth 1:10m, public
domain) pushed through one affine lat/lon-to-native mapping, whose two scales give roughly equal
ground distance per px at Finland's latitudes. So the arm in the northwest, the bays of the
Gulf of Bothnia, the eastern bulge, the jagged south coast, the archipelago and the lakes are where they are.

- **Every world has about a tenth of the land, and from left to right one passes through all ten**,
  two rulings of the owner (2027-01-01, "each world should hold approx 10%" and "moving from left to
  right implies passing through all"). The worlds lie along one road (`WORLD_POSITIONS`) from the far
  north to the south coast, one gentle bend after another, and always going on. A step across the
  country counts a quarter of one along it in telling whose ground a point is (`ACROSS`), so a world is
  a band from one side of the country to the other and touches only the one before it and the one after
  it. How far each one reaches beyond its place (`REACH`) makes the shares equal. `npm run mapgen:check`
  holds both rules, and says which numbers of `REACH` make the shares equal when a place is moved. World 10
  stands at a real south-coast place's coordinates through the same mapping. It is never labeled
  or surfaced to the player, the position alone is the reference.
- **Every area is the ground of its own world from high above** (`qumatuomiPaint.ts`'s `LAND`),
  made of its road and of what lies beside the road (`WORLDS.md` section 2): fields and forest;
  pale sand with its grove in line; lit ledges between dead domains; dark water with heath
  islands; ice with melt leads and a triangular lattice of vortices; checkered rock, shingle and
  sea; banded rock stepping down into the canyon; evening lakes between grass and spruce; crust
  on lava and scorched clay; the pale floor and the network. A large lake has the water of the
  world it lies in, which in the Defective Volcano is lava. One low relief, lit from the upper left,
  runs under all of it.
- **Two areas go over into each other** over about `BORDER` native px. The distances to the
  worlds are bent by noise at three sizes (`worldsAt`), so no border is straight, and the
  colours are mixed by share, so none is a line.
- **Where the player has not been lies mist**, which ends as softly as the ground does. The coast
  and the lakes show through it, the ground and the name do not.
- **Landmarks** (`drawLandmark`) stand up from the ground, as in an old atlas: crowns, palms, a
  boulder, a strike, a serac, a rock, an arch, spruces, a volcano, a node. They are scattered once
  for good, well inside their own world and clear of lakes and markers.
- **Markers and road.** A panel has one round marker per world in that world's `path` colour,
  with a white ring and a dark one around it so that it stands out on every ground, and a
  dotted road between consecutive worlds the player has met. The title's map has neither.

The painting is made once per size and set of worlds met and kept as a texture. The module wires
no interactivity of its own. Two panels put this build on screen as something to click, each
attaching its own `setInteractive`/`pointerdown` handling to the returned markers and reading back
the module's actual rendered `width`/`height` (uniform scale-to-fit can make either one smaller
than the caller's requested budget) for its own layout math: Bloch's ("Bloch in the overworld"
below) and the map menu opened at the end of World 10 ("The map menu" below).

### The open place at the end of World 10

Once The Adapted falls, the pass of World 10 leads into one round clearing with the same land lying in
it: every world at once, seen from above. It is walked around, and it is the floor of the world and a dark
pool in it, so nothing here stands higher than the player.

- **The clearing** reaches 10 tiles to each side (less at Nano size) and 8 forward and back, in a soft
  square. The pool in the middle reaches 6 and 4. The way round it is two tiles wide at the least. The
  floor is the world's own pale floor and stays flat.
- **The map** is the painted country as a cut plate (`paintQumatuomiSlab`), the same painting as the panel
  build: a blue glow in the dark, a side, the ten kinds of ground, the lit coast. It is one picture laid on
  the ground in the perspective of the camera (`art/groundPicture.ts`), about eleven tiles wide. No fog
  lies on it, since it glows by itself.
- **No markers and no labels on it.** Those belong to the panel build. What the player can do with it is
  offered beside it, by the prompt and by a click or a tap on the map itself.
- **The route of the player** is a thin warm white line on it, from world to world in the order they were walked,
  painted into the picture (`paintRoute`).
- **No line goes to the map**, a ruling of the owner, and so none crosses the ground one walks on.
- **Ten nodes stand round the clearing**, one for each world, just outside its edge at fixed angles
  (`ANGLE`). The two roads stay free: where the pass lies to the side, a node that would stand on its road moves along
  the clearing beside it (`nodeAngles`). A node is a soft sphere
  in the colour of its guardian's label with a wide glow, 0.78 of a tile across, and two small flat nodes
  of the network behind it.
- **Links join the nodes with each other outside the clearing**, down each side from the far road to the near one, with a
  small flat node halfway, further out so that it is seen from inside. A link is 0.08 of a tile wide, goes from
  the colour of one node to that of the other, and lies in a soft violet shade for the bright land. What
  the clearing hides of it is not drawn.
- **One light runs on each link**, a small white core in a glow, to the next node and back in 5.2 s with a
  rest at both ends. The next link begins when it arrives, so a signal passes along the nodes, and each is brighter
  for half a second. There are never more than eight lights moving, and nothing floats in the air.
- **The world of a golem that stands is quiet**: its colour is pulled 65% to a blue grey, at a third of
  the strength, and no light runs on its links.
- **It comes out of the air between 26 and 13 tiles ahead** of the player, and between 44 and 24 in the picture of
  a fight, which is seen from further back.
- **Behind it is the sea** ("The two shores" below), also while the golem stands. About seven rows past the map the land
  goes down to the water, and past it there is no repeated road, no surround and no country. Before the golem has
  fallen the pool is empty and no light stands round the place.

**On the ultraquantum road** the place is the same, on the bright ground of that road.

- **The pool is a deep night**, violet blue over its whole width, since the glowing country would be lost on a pale
  ground. The country has the look of the ultraquantum map.
- **The road out of it**, on both roads in the third epoch, is three tiles wide, the ordinary floor with nothing on
  it, and goes over into the path through the sea.
- **Nothing covers the view.** The line of the far edge is shown before the pass and goes with the first step into it.

### The two shores, and what rises from the sea

- **One calm dark sea** at the south of World 1 and at the north of World 10 (`scenes/overworld/sea.ts`). It has no
  swells. What moves are a few flat lights, each in its own place of the water, which come and go over about eight
  seconds. Its tones are in `DAY`, `OWN` and `MORNING`, and toward the skyline it goes into the air.
- **Under a sun or a moon that shines on it the water has a soft lighter column**, `300` wide and of strength `0.34`,
  and the lights there are brighter. The night sea of ultraquantum World 1 goes into a blue of its own in the distance
  (`SeaTones.sky`), since the air there is no light to see water by.
- **The coast** is a beach, a white line of foam and the shallows, in the colours of the world's own ground. Nothing
  stands nearer to the water than `3.4` tiles, and hills go down to it over `9`, so the line of the water lies on one
  level all the way round. The cape on which one wakes up is of sand from side to side.
- **The land before the sea** goes on to the coast as in every world, with the hills beside the road, and nothing of it
  forms on the skyline. The edge of its road is the traced line from the farthest row on, so the place with the map is
  round from far away as well (`terrain/farGround.ts`). At the entrance of World 10 the sea is a thin line between the land and the mist. Where the end of the land is
  more than 84 tiles away, as at the entrance in Macro, the sea is all in the air, and it opens until 68 tiles (`sea.ts`'s `OPENS`),
  so the last hills come before one sees the water behind them. The air on the skyline has
  the colour of the foot of the sky, and goes into the dark over the sea between 0.45 of the route and the
  pass (`sky.ts`'s `skylineAir`). On the ultraquantum road it has one colour all the way.
- **What stands in the sea comes out of the mist on the walk** (`risen.ts`'s `CLEAR`). Before 0.3 of the route there is nothing of it,
  its first outline is faint and pale, and it is clear just before the pass. The path comes after it. No mist is
  drawn for that, since a pale bank before the dark sea shows its edges. The picture of it itself is thin and in the colour of the air.
- **The mountain** (`ultraquantum/mountain.ts`) has two tops that lean to the outside with a hollow between them, and
  low ridges to both sides. Its left top stands right of the plate with the name of the world. It is a net of facets
  over spurs in five tones of violet, each with the light of its own slope. **The portal** is `8.6` tiles wide and
  `10` high, rings of cold blue light in a dark grotto. In the third epoch the rings go out a little and come back in
  seven seconds, and nothing else of it moves.
- **Everything stands 30 rows behind the map, in each epoch at one height of the water.** In the second epoch half of it is
  under water. Each has its reflection, flattened to `0.75`, and a thin line of foam at its foot.
- **The path** is as wide as the road. On the original road it is a back of rock with slow bends, the floor of World 10
  on top, one dark step beside it and a line of foam, and in the second epoch six single stones that do not touch on
  the picture. To the Ultralab it is of straight pale plates with a thin light along each side.
- **The last of the path is walked without a key**, in 1.9 seconds, until the portal or the door fills the picture, and
  the ordinary fade closes over the end of it. With reduced motion there is only the fade.

### The band over the map (the end of World 10)

What is read at the map in the ground (`scenes/panels/mapBand.ts`), the ending and the map's own page.

- **The map stays in view, all of it.** The panel stands in the sky over the map, `CANVAS_W - 40` wide and `8`
  from the top, and ends `5` over the far side of the map (`OverworldScene.mapTop`, `205` down for a player on the
  near side). That leaves `170` for what is in it, at every text size and on every screen. No scrim lies on the
  world. `npm run component-check`'s two tests "the map stays in view" measure the share of the map that is
  hidden, which is zero.
- **A chapter stands in two columns**: the painting at `0.8` of its size over the buttons at the left, the gold title
  and the text at the right. The map's own page has no painting, so its text runs over the whole width and the
  buttons stand in one row under it. The band is low and its words reach down to its edge, so "Farewell" stands in
  that row and not in the corner.
- The title is `24` at "Normal" and "Large", the text `17`, or down to `15` where that holds it on one page. A text
  that is longer, as the Detailed chapters are, goes on over further pages at its full size. The large button
  then reads "Next ▶" and the last page has the button that leads on. The panel has one height on all of them.
- **One large button, and it is the way forward**: the next epoch, to begin or to go to, the next quantum
  epoch, or what stands behind the map, the Ultralab or the Ultraworlds. Setting a rival up again is a quiet button beside it, and the way out is the last one.
- It arms the press grace as it opens, since each page comes up under the press that opened it.

### The map menu (the end of World 10)

The second page of the map (`scenes/panels/overlook.ts`): a list+detail panel in Bloch's
layout. A gold title and one
muted line stand where a guardian's avatar and quote would; the left column lists
the ten worlds, with a world whose rival still stands dimmed; the right column is the
panel map with a pulsing gold ring on the selected world's marker, then that world's
rival by name (pale when fallen, the boss label's red when standing), one status
sentence, and a single "Reset this rival" button, present only for a fallen rival.
The escape button reads "Step back" and leads to the first page.
At the map of ultraquantum World 10 the same panel is titled "The worlds of this quantum epoch" and has the
ultraquantum look of the country.
Out in the worlds the same words sit under the world label in the top-left corner once
a second epoch is unlocked: one line, in the gold of the qumatessence counter under
it, two sizes under the label (12 against 16), on the label's own translucent backing.
Bloch's travel panel gains a row at the head of its table at the same moment: a muted
"Epoch" and one numbered tab per unlocked epoch, at the rows' own size and padding, the
shown epoch in the selected row's gold on purple and the others in a row's pale on
dark. The tabs take their height from the table, which pages; the map beside them
does not move. In the Ultraquantum edition the buttons "Worlds", "Ultraworlds",
"Ultraportals" and "Ultralab", the last two once they are open, stand side by side over the map, at the foot of the header beside the portrait, the shown
one on the chosen plate. The quote is fitted into the room above them.

At a cleared later epoch the finale panel shows the
after-story in the ending's own layout: gold title, pale body with its paragraphs kept
apart and the voice's line in quotation marks as the last of them, the same two
buttons.

### The star network (Worlds 7-10's sky)

One network assembling itself across the last four worlds (`art/stars.ts`,
`dev_notes/WORLDS.md` §1's "The stars"): scattered points in World 7, the first
strange links in World 8, drifting cloud occluding part of the pattern in World
9, every point joined in World 10.

- **Even over the whole sky.** The points are the sites of a triangular lattice
  (`COLS` across the frame, `ROWS` down to the skyline), each scattered off its place
  by up to `SCATTER` of a step, so the density is the same everywhere and no row
  shows. The lattice repeats beyond every edge of the frame, so a wider or taller sky
  carries on with the same network and has no seam.
- **Fixed, never rolled.** A point and a link follow from their place in the lattice,
  so the sky a player looks up at in World 10 is the one they saw in World 7, finished.
- **The stages only add.** A link drawn in World 8 is still there in World 10;
  World 9 hides part of the pattern by covering it, never by unbuilding it.
- **It comes out at dusk.** In World 7 the points appear on the way to the pass, as
  the last sun goes down; from World 8 on they stand over the whole world.
- **Drawn under the mist on the skyline**, so how far a star fades is the
  atmosphere's answer and the field can use the whole sky.
- **In the arena too** (`BattleScene.drawBackground`), at the stage of
  the world the fight is in and frozen with the rest of the once-painted
  backdrop, so a fight in World 10 is fought under the finished network.
- **The finished network carries visibly more light** — brighter nodes, haloed,
  with links of unequal weight — because the reveal has to land at a glance.
- **The title screen carries the finished form** (see "Title screen"
  above): the same pattern, present before the player has met any of
  it, readable as an ordinary constellation until Worlds 7-10 teach them
  otherwise.

## The Lab's two signals (`HubScene`, `art/labMotifs.ts`)

`dev_notes/WORLDS.md` §4's "The Lab" is the spec. The Lab is not a location — it
is reachable from every world and returns the player exactly where they left —
so it is a functional hub, not a diorama, and it carries **two signals for the
eye and no more**. The third one in `WORLDS.md` is for the ear and is not built yet:

- **The sign on its door is the road of the world it leads to.** Out in the worlds a
  pass can only ever show the one fixed neighbour; the Lab's way out leads wherever
  the player is currently going, and its sign takes that world's own ground, road and
  far hills, and changes live as the travel panel's selection moves.
- **Its accent lighting is the player's current crystal.** Everything in the
  room that reads as *light* — the lamps, the bore of the magnet and the stage
  under the player's own crystal, the instrument screens, the cold end of the
  refrigerator and the gap under the microscope's tip — takes that crystal's colour and changes with it. Structure
  (walls, magnet, machines, racks, floor) keeps its own colours, so this
  reads as lighting rather than as a repaint.

Everything else the room says by **absence**: no window, no sky, nothing implying an outside. Every
world has a horizon; the Lab has none, and that only reads as deliberate if nothing in the room
accidentally supplies an exterior. This is *interior-without-outside*, and not a void: there is a
floor and there are walls. The door's road is therefore a flat sign on its button, without a sky and
without a frame that would make a window of it, and the station motifs are deliberately not tunnels
with a visible far end.

## Qumatessence pickups (`art/tokens.ts`, `data/tokens.ts`)

- Placed by `world/generators/shared.ts`'s `scatterTokens`, which prefers ground that is a
  detour and falls back to any other tile on the route for a world
  whose shape has too little of it -- the same rule "Overworld path" above states. Both cases
  draw only from ground connected to the entry point (`reachableGround`), so a pickup is
  never left on a branch the guardian's chokepoint cut off from the route.
- Drawn as what it is, a small quantum cloud (`makeToken()`): a bright core and a ring around it
  that take turns, the way the density of a particle in a round trap swings between its middle
  and its rim when it is put in two states of the trap at once. The swing is a fade between two
  painted pictures, so nothing is redrawn while it moves. It has no edges and no facets, so a
  pickup is never mistaken for a crystal.
- The same cloud is the icon of qumatessence where a number stands for it: the counter, and the price
  that opens the line above a guardian's confirm button (`ui/qumatessence.ts`), always just before
  the first word, however the line wraps. A quantity inside
  a sentence is written in words. In the icon the light passes through all ten colours of
  the ladder one after another, since a balance is made of every tier. A pickup keeps the one
  colour that says what it is worth.
- Size: `TOKEN_SIZE = 26` in `OverworldScene.ts` (bigger than the `CRYSTAL_SIZE = 22` wild
  encounters, since a pickup should stand out).
- Color-coded by value tier, ten tiers ascending a cool-blue-to-violet hue sweep through
  green/yellow/orange/magenta (`data/tokens.ts`) -- violet at the top echoes World 10's own
  violet biome palette and Skłodowska-Curie's lavender rather than running the ramp into a
  literal hot red/white -- saturation/lightness stepping alongside hue so adjacent tiers
  (the only ones a world's window can ever put side by side) stay visually distinct at the
  small on-screen sprite size, not just hue-distinct on paper:
  - `1` sky blue `0x84d1eb`
  - `2` teal `0x54dea5`
  - `3` green `0x3cdd3c`
  - `5` lime `0x8ce633`
  - `8` yellow `0xf2e236`
  - `12` orange `0xf68f28`
  - `18` red-orange `0xf44434`
  - `25` rose `0xef3976`
  - `35` magenta `0xea2ec5`
  - `50` violet `0xdb8bee`
- Each tier's value is unique across the whole ladder, so its color is a fixed value-to-color
  lookup regardless of world. Which tiers actually spawn is world-dependent (a sliding
  three-tier window, two at the ladder's ends -- see DESIGN.md's overworld map generation
  section), weighted toward the window's lower tier; the `+<value>` label is what tells the
  player the exact payout.
- Each pickup shows a `+<value>` label underneath, same treatment as wild-encounter name
  labels.
- **A name in a world is shown when it can be read.** Whatever stands in a world carries its name
  (or its value) only near the player: it fades in between about six and four tiles away
  (`LABEL_FROM_SCALE`, `LABEL_FULL_SCALE` in `OverworldScene.ts`). Its size follows the distance but
  is never below `11` drawn pixels, or `NOTE_PX` on a handheld. Farther off, shape and colour say what it is.
  A rival's name comes in within one step, from six tiles to five (`RIVAL_LABEL_FROM_SCALE`,
  `RIVAL_LABEL_FULL_SCALE`), on a denser plate (`RIVAL_PLATE`), since it is red and stands before the sky or
  the black globe of World 10.

## Crystal sprites (player + wild encounters)

- Shared `makeCrystal()` builder (`art/crystals.ts`): one faceted silhouette per material,
  colored per its main type (`TYPE_LOOK` in `data/materials.ts`), with sparkles on its
  corners. **`size` means the same thing to every habit**: each solid is drawn in
  whatever proportions it actually has, so `art/crystalHabits.ts` evens the largest dimension
  out with one factor per habit -- deliberately small, since past about a
  tenth it would be redrawing a shape rather than scaling it. Two specimens shown side by
  side should differ in *shape*, never in importance. **The silhouette is the compound's real crystal habit, read off its
  lattice, never picked for variety** -- `crystalShape` is the single
  place a `CrystalVariant` becomes a shape (its facets and its outline), so an ordinary crystal,
  a fusion's bodies, a guest and a silhouette can't disagree about what a variant looks like.
  **Every habit is a single body, without exception** -- extra pieces in a crystal are
  reserved words: two co-equal full-size bodies joined by a bright seam mean a Majorana
  fusion, three thin sheets one above the other a Fibonacci crystal, and a single small guest seated at the host's base means a doped crystal (the
  **Hybrid materials** and **Doped crystals** bullets below), so the player can read a
  composite state straight off the silhouette.
- **What a facet looks like** (`art/crystalPaint.ts`, shared by the crystals and the grains of a
  golem). The light comes from the upper left. A facet is flat, so it goes over slowly from one
  side to the other and has no spot on it: a reflection is a pair of straight bands, cut to the
  brightest facet, with a breath of it on the next one. A facet turned away from the light glows
  a little at its far end, where light that went through the body comes out. Shadow is a deeper
  and slightly violet tone of the crystal's own colour, never black. An edge between two facets is
  a bevel, a light line with a dark one beside it; the outline is one thin line in a dark tint of
  the crystal's own colour, 4.5% of its size and between 1.1 and 2 px. The base colour is held
  between two luminances, so that a white crystal still has lighter facets and a black one still
  has any, and a dark crystal's lit facets stay dark enough for it to be a dark crystal.
- **Sparkles sit on the crystal's corners**, two or three of the upper ones: a thin four-pointed
  flash each, in its own time and dark in between. Never beside the body, and never on the lower
  corners, which stand over the shadow.
- **The world lights one edge of a crystal** (`makeCrystal`'s `opts.rim`), in the overworld and in
  battle, in the colour of the world where it stands and
  from the side its light comes from (`Biome.rim`). Through World 8 that is the sky and the upper
  right edge: pale blue on the Mean Fields, light blue on the Restless Coast, gold in the
  Entangled Canyon, rose over the Screened Lakes. From World 9 on it is the ground and the lower
  right edge: orange on the Defective Volcano (WORLDS.md's light rule).
  It is light on the body and never a second outline: it lies inside the dark
  outline, only on the sides that face the light, 3.5% of the crystal's size wide with a
  soft fall-off, and the rest of every facet keeps the type's own colour. It comes from the side
  opposite the light of the facets, so it lands on the ones that light leaves dark. A panel, the Lab and
  the title show a crystal without it, since there it stands in no world. A guest crystal and
  the golem have none.
- Ten habits:
  - **Solids.** `cubic` (a blocky isometric cube) for the cubic systems --
    rock salt, bcc/fcc metals, zinc blende, the cubic hydride. `octahedral`
    (two square pyramids meeting at a girdle) for the tetrahedrally
    bonded diamond family whose habit is the {111} octahedron. `rhombohedral`
    (a leaning block with no right angle in it) for the R-3m/R3c
    trigonal compounds. `tetragonal` (a square prism under a
    bipyramidal cap -- the KDP habit) for the four-fold families: ThCr₂Si₂ heavy fermions,
    PbO-type iron chalcogenides, tetragonal perovskite ferroelectrics, layered cuprates.
    `prism` (a hexagonal column) for hexagonal/wurtzite/hcp/trigonal-layered
    compounds. `shard` (a plain faceted gem) is both a habit in its own
    right and the fallback: it is what a compound gets when its structure is low-symmetry
    enough to have no characteristic habit (HfO₂'s ferroelectric orthorhombic phase).
  - **`spire`** (quantumSpinLiquid, kondoHeavyFermion)
    is the one entry that states a *growth* habit rather than a lattice symmetry -- a body
    grown tall and brought to a point -- which is why it sits over those two types
    regardless of their members' individual lattices. One prismatic body rises into a
    pointed termination. It is **one body**, like every other
    habit here -- extra pieces are reserved words (a fusion's co-equal bodies, a dopant's
    small guest), so a habit spending several pieces on itself takes a word the visual
    language has already given to something more important. What distinguishes it from `prism` is the
    termination: `prism` is a flat-topped column, `spire` comes to a point.
  - **Monolayers.** `layer` is one thin flattened hexagonal sheet with a
    soft *detached* shadow underneath it (not touching the sheet) so it reads as floating
    rather than resting on the ground -- for honeycomb/hexagonal monolayers (Graphene, hBN,
    the 2H TMDs, CrI₃). `layerTriangle` and `layerSquare` are the same
    plate grammar -- detached shadow, thin sides, lit top face with faint lattice points on it,
    which repeat the cell the sheet is cut to and claim no more than that -- cut to a triangular
    (Monolayer NiI₂) or four-sided (1T′ WTe₂, the HgTe/CdTe quantum well) in-plane cell.
    All three are one plate: a twisted or moiré-stacked compound is a hybrid, and draws as
    its two parents fused rather than as a habit of its own (DESIGN.md §3).
- Both `TYPE_LOOK` and `data/materials.ts`'s `crystal()` `variantOverride` param set the
  habit, and neither is a shortcut for the other: `TYPE_LOOK` states the structure the type's
  members typically share (`cubic` for metal/insulator, `octahedral` for semiconductor,
  `tetragonal` for ferroelectric, `layer` for quantumSpinHall/multiferroic/fractionalChern,
  `rhombohedral` for chernInsulator's R-3m tetradymites, `shard` for superconductor, whose
  members share no lattice at all), and `variantOverride` states an individual compound's
  own where it differs
  (wurtzite GaN among the zinc-blende semiconductors, rhombohedral Bi₂Te₃ and BiFeO₃,
  tetragonal YBCO and Fe(Te,Se), cubic Al/Pb/Nb/LaH₁₀, monolayer CrI₃ among the bulk magnets).
  A main type groups compounds by their physics rather than their symmetry, so the two part
  company often.
- Sizes: player `PLAYER_CRYSTAL_SIZE = 34` (largest, always on-screen), wild encounters
  `CRYSTAL_SIZE = 22`. Out on the map both carry a flat contact shadow one `size` below the
  container origin -- the same convention the boss golem's own pooled shadow follows, and what
  "Standing on a tile" above places on the tile centre.
- **Per-compound identity.** `TYPE_LOOK` fixes one habit + base color per `MaterialType`
  (and `variantOverride` the habit per compound), but individual compounds of the same type each
  get their own visual variation rather than rendering as that same silhouette in only a
  different brightness. Two mechanisms stack, and both move hue rather than brightness.
  **Stored on the `Material`:** `crystal()`'s `hueStep` rotates `TYPE_LOOK`'s base color around
  the hue wheel at fixed saturation and value, alternating sides and widening by 12° each pair
  (0, +12°, −12°, +24°, −24°, …, ±48° at step 7 — `hueStepDegrees`, `data/materials.ts`). It
  rotates rather than brightens because a family can run to seven or eight members and an
  additive brightness ladder clamps every channel to 255 long before that, leaving the far end
  of a long family as white crystals with no type color left; alternating sides is what keeps
  the widest step inside its own hue's neighborhood instead of sliding into an unrelated one.
  **Applied at render:** every call site that has an actual `Material` passes `makeCrystal()`'s
  `opts.seed` (the material's own name);
  `art/crystals.ts`'s `jitterFor` hashes that name into a small deterministic PRNG
  (`hashSeed`/`seededRandom`, `art/colors.ts`) and derives a hue shift (`hueShift`, ±35°), a
  shape rotation (±18°), a non-uniform x/y stretch (0.76-1.28), both applied to the shape before it is painted so that the light stays where it is
  and the look survives whatever a caller does to the
  returned *container* afterward -- world-sprite depth scaling, etc. -- and a count of sparkles. All of it is painted into the body and
  stable across reloads since it's re-derived from the same name every time, not re-rolled per
  render. Purely decorative, non-`Material` crystals (background outcrops, the title
  screen's `TYPE_LOOK`-only showcase) omit `seed` and keep their exact
  hand-tuned look.
- **Hybrid materials** (Majorana's fuse mechanic, DESIGN.md §5) render as an actual mixture of
  both parents, not one flat blended color -- **the composite whose pieces are co-equal**,
  two full-size offset bodies joined by a bright seam, as against a doped crystal's single
  small guest at the base (the **Doped crystals** bullet below) -- which is what makes a
  fused state readable at a glance against a roster of single-body habits. `data/materials.ts`'s `combineMaterials` carries
  each parent's own `color`/`variant` forward as the new `Material`'s `hybridParents`, and
  each `HYBRID_RECIPES` result carries the same field before any player fuses it, so a wild
  hybrid met in World 10 and a player-made one render identically;
  `makeCrystal()`'s `opts.hybrid` routes to `drawHybridCrystal` instead of the
  ordinary single-shape path: both parents' own habits (`fusedBodies`, each a
  `crystalShape` at hybrid scale with 'spire' collapsed to a plain shard so it doesn't crowd
  a shape already sharing space with a second parent's own) render off-center at a slight opposing tilt, the
  second layered on top at less than full opacity so the overlap region genuinely blends both
  parent colors via normal alpha compositing -- **not** `Phaser.BlendModes.ADD` on the shapes
  themselves, since that washes out to solid white against anything but a black
  background (the overworld sky never is). A soft additive-blended glow (their averaged color)
  and a jagged white-gold seam down the middle *do* use `ADD`, since those are meant to read as
  light/energy rather than solid material. That glow is also the whole visual of the Hybrid
  Aura passive every hybrid carries (DESIGN.md §4): a hybrid draws no extra ring or ground halo
  for it in battle, unlike Franklin's passives, since the aura is what the crystal already is.
  Finished with sparkles tinted in both parents' own
  colors instead of the plain-white default. A hybrid `playerForm` restored from a
  save that predates `hybridParents` gets the field back from the roster entry of the same
  name on load (`data/save.ts`), so a hybrid is never drawn as a single shape.
- **Fibonacci crystals** (`ultraquantum/fibonacci.ts`) are three different thin sheets, one a step above the
  other. The three compounds are two-dimensional materials, so no body of theirs is a block, and three
  layers in a stack are not taken for a hybrid, whose two bodies stand side by side. The near edge of a
  sheet covers a little of the far edge of the one below, and the dark outlines keep them apart, so one
  counts three in the turn icon too, and the stack is no higher than an ordinary crystal. The lowest sheet
  is the parent in its own outline and colour, which is the fractional Chern insulator. Twisted Bilayer Graphene is a superconductor, so the super-moiré
  has the amber and the triangle of its fractional region there (`lowest` in `ultraquantum/fibonacci.ts`). The upper one, in
  the blue of a superconductor, is the other region. Between them is the phase that is predicted where the
  two work together, in a violet deeper than the light one of the anyon, because the flame of the aura has
  the light one. No outline comes twice in one crystal, and each has the lattice that goes with it, a
  honeycomb on the hexagon, a square net on the four-sided one, a triangular net on the triangle, so the
  three are told apart in greyscale and in the silhouette too. The outlines of the two upper sheets are
  signs. They claim nothing about a structure, and no text names a material for them. The parent's sheet
  shows what the compound is made of: two layers at the edge of MoTe₂, five on one pale layer of hBN for the
  pentalayer, and on the triangle of the super-moiré its domains, light and dark in turn. These marks are
  `sheetA` in `hybridParents`, and the violet body is `third`. Each sheet is seen flatter than a monolayer
  alone (`flat` 0.26 against 0.34) and is turned in its own plane by 12 degrees more than the one below
  (`SheetCut` in `art/crystalHabits.ts`), and `fusedBodies` is the one place that sets the three, for every
  place that draws a crystal. A thin gold light shines out where two sheets meet, painted behind them, so
  that it does not wash out the sheets. There is no seam and no sheet shadow. The whole takes one image more
  than a hybrid and no tween more, with one flash on each sheet. The golem of a Fibonacci hybrid has the
  violet as its own colour and the blue running through it, and no third colour.
- **Doped crystals** (Anderson's doping mechanic, World 6's Lab) render as the host drawn
  exactly as it always is -- same habit, jitter, reflection and sparkles -- with the doped-in
  compound as **one small guest crystal seated into the host's base**: `art/crystals.ts`'s
  `addDopant`, reached via `makeCrystal()`'s `opts.dopant` (`DopantLook`: the guest's own
  `color` + `variant`). The guest is ~0.3x the host's `size`, drawn in front of the host and
  tilted so it reads as lodged in the lattice rather than standing beside it -- a solid guest
  leans a little, a plate guest tilts steeply enough to read as a wafer wedged diagonally
  into the host's face, and draws a touch larger since an edge-on sheet carries far less
  visual mass than a solid at the same size -- and it carries its identity and nothing else: its own color and habit ('spire' collapses to a
  plain shard, as in a hybrid's bodies), but no seed jitter, no reflection or sparkles of its
  own, no glow, no seam, and no motion. A dopant is a single substituted atom -- the host is
  still overwhelmingly itself -- and that asymmetry of size and placement is what separates
  "doped" (one full-size body, one small subordinate guest) from "fused" (co-equal bodies
  joined by a bright seam) at a glance. Seating: on a solid host a solid guest tucks into the
  front of the base, and the anchor follows the host's own jitter stretch/rotation so the
  guest stays glued to the body it is substituted into; a plate guest on a solid or hybrid
  host seats further inboard, toward the host's centreline, because edge-on it is nearly
  flat -- at the solid-guest seat most of its footprint would sit off the host's face with
  sky showing between the two -- so pulled inboard the host body backs the plate's whole
  footprint and only its outer tip clears the silhouette. On a floating plate host (the
  `layer*` habits) any guest seats into the plate's front rim instead, since below the sheet
  it would sit on top of the hover shadow and read as a separate object standing underneath.
  A plate *guest* likewise drops its detached hover shadow -- a substituted atom sits in the
  lattice, it doesn't float in front of it. The guest renders on both an ordinary host and a
  hybrid one (a fused player can be doped at the same time; on a hybrid the seat is fixed at
  the fused body's base, or the front rim when both parents are plates, and on three sheets
  the front rim of the lowest one, so that all three stay in view), so the doped look
  follows the player everywhere they are drawn: overworld, battle, the Lab, panels.

## Behind an open panel (`scenes/panels/scrim.ts`)

- A panel is modal and the screen says so: one full-canvas dark layer (`0x04040a` at `0.6`)
  sits directly under it, at depth `99` against the panels' `100`, and everything else is
  dimmed by it. One layer, never two: a panel that replaces another hands the same dimming on,
  and the story beat between worlds, which opens over the pass crossing's own fade, takes none.
  It appears and goes with the panel, without a fade of its own, because one panel closing is
  as often another opening in the same frame. The title screen's erase-save confirm takes the
  same layer at depth `199`, under its own `200`. The one panel that takes none is the finale
  at the end of World 10: its words are about the map it is read at, so that stays lit behind it
  (`keepWorldLit`); the map menu behind it covers the canvas and takes the layer again.
- The HUD is off while a panel is up. In the overworld that is the world's name, the epoch
  line under it and the Lab hint in the bottom-right corner (the pass and guardian prompts and
  the far-edge line already stand down for a panel); in the Lab it is the room's name and the
  line under it. These are placed for the open screen, and a panel opens across them. With
  the touch controls up the Lab hint is the exception: it reads "Tap here for the Lab" and leaves for
  the Lab from inside a panel too, which Enter does not. There
  it stays in its corner above the panel, on the same opaque plate the counter rides on,
  for as long as nothing the panel lays out comes within `4` px of it, and is hidden under a
  panel that does. What
  belongs to the place itself stays and is dimmed with it: the world, its sprites and their
  name labels, the Lab's stations and its guardian gallery.
- The qumatessence counter goes with the rest of the HUD over a panel that is only read: a
  wild crystal's question, lore, a tip, a rival's taunt, the finale, every Lab station. It
  stays over a panel where qumatessence is spent, which is every guardian's panel and no
  other. Such a panel shows no balance of its own, so the counter stays readable, drawn above
  the panel, and it changes as the player spends.
  It stands inside the panel's own top-right corner, `10` px in and without a plate, as long as
  that spot is clear of everything the panel has laid out (it may lie over the panel's bare
  background, never within `4` px of its text, its buttons or its art). A long opening line at a
  large text size takes that spot, and then the counter goes to a corner of the canvas on an
  opaque plate (`RIDER_PLATE`), so a panel's border or a dimmed label under it does not read
  through the digits: the top-right corner first, `64` px further in on a phone or a tablet with
  the full screen button, then the bottom-right, then the
  bottom-left, at its own `8` px margin from the canvas floor, or flush against the floor under a
  panel tall enough to need those pixels. The top left, its home, is where a guardian's portrait
  stands. On a panel it is the icon and the number alone, since the prices beside it say what it
  counts and room is short. It is never shrunk. Where no corner is clear it stands at the
  panel's right edge again, at the first height that is free, which is under a long opening line.
  A panel without such a place would take the counter off rather than wear it over its own text.
- A battle's three read-me panels (the Analytic and Ultimate questions, the screen between
  two finale stages, the closing summary) take the same layer over the arena. The battle HUD
  stays under it, dimmed.

## Wild encounter dialogue (`OverworldScene.showEncounter`)

- Appears as an overlay panel inside the overworld itself (a panel frame, `600`
  wide with its height sized to the content laid out inside it)
  rather than switching to a separate scene --
  asking a question or offering a fight shouldn't feel like leaving the map. Movement is
  frozen (`dialogueActive`) while it's open.
- One screen at the default text size, no click-through: the wild crystal bobs at the top (`makeCrystal()`, size
  30), directly below it an italic greeting line keyed to the material's main type
  (`data/greetings.ts`'s `encounterGreeting`, in muted blue-grey `#cfd8ff`), and directly
  below that -- already visible, no "Continue" step -- either the physics question (gold
  `#ffe066`, if the current world has a `data/quiz.ts` pool -- one question drawn at random
  from that world's own pool via `getWorldQuestion`, so the same
  encounter doesn't always ask the same thing) with two shuffled answer buttons plus "Let me
  pass," or a plain "Fight!" / "Let me pass" choice if it doesn't. Buttons use
  the same `PLATE_BUTTON` plate `BattleScene`'s move buttons
  use, for visual continuity between the map and the battle screen. Question, answer and
  greeting text all wrap to the panel's own content width and the panel sizes itself to
  what they come to, so a long question reads as a wrapped block rather than pushing the
  buttons off the bottom.
- Any formula inside the question or an answer is typeset rather than spelled out --
  subscripts drop, superscripts rise, a square root gets a radical sign with a bar over its
  radicand, variables lean and function names stay upright (`ui/mathtext.ts`, CODEMAP.md's
  "Formulas in question text"). Only what sits between a pair of `$` is set in the
  typesetter's own monospace stack, which covers the symbols the game's face lacks; the words
  around it keep the game's default face, size and line height, so the prose of a
  formula-bearing question is indistinguishable from the prose of one without. An answer
  button carrying a formula stands on an empty label of its own size with the same
  `PLATE_BUTTON` background, painted like every other plate, so it sits beside a plain answer
  button as an equal.
- At the largest text-size presets a long question and two long answers together outgrow the
  canvas, so the panel splits in two before it ever shrinks the text, and never spills off
  screen. `renderEncounterPage` measures three layouts and takes the first whose every page
  fits: everything on one page (what almost every encounter gets, and the only layout at the
  default text size); question on page 1, question repeated above the answers on page 2; or,
  for a question too long to share a page with the answers at all, question on page 1 and the
  answers alone on page 2. Shrinking is the last resort behind all three: when even the bare
  split's prompt page overflows the canvas, the greeting and question shrink stepwise (floor
  0.7 of the preset size) until the page fits. The pages are joined by the same `◀ Prev` / `Page N/M` /
  `Next ▶` row at +/-170 from centre that every paginated list uses
  (`renderPagedButtons`), with the unavailable arrow dimmed to `0.35`. The question and the
  shuffled answer order are drawn once when the encounter opens, so paging back and forth
  re-shows the same question with the answers in the same places.
- The answers and "Fight!" take no press for the first 250 ms (`ui/pressGrace.ts`), since the
  "Got it" of the tip shown before the panel can lie where an answer does and a double-click on
  it would answer a question nobody has read. The same guard stands on every button that comes up
  in the place of another and spends, decides or leaves: "Onward" and "Battle!" on the last page of
  the lore and of a taunt, the move menu of a battle just entered, the prompts of a world just
  returned to, the Lab's stations under a closing panel, "[ Erase ]" and the title screen's main
  button (CODEMAP.md's "The press grace"). The button does not look any different meanwhile: a
  quarter second, or 400 ms as a scene opens, is over before it has been read.
- Choosing to fight (via a correct/wrong answer or the no-question "Fight!" button) starts
  `BattleScene`; "Let me pass" just closes the panel with no scene change and no
  win/loss consequence.

## Guardians in the overworld (`OverworldScene.spawnGuardianSprite`)

- **The place is a hill with light on it.** The clearing (`gladeHalf`, seven tiles across, five at
  Nano) lies on a rise `HILL_HEIGHT` (1.7 tiles) high, steep toward the player over six rows and
  long on its far side, so the road beyond stays in view; it is left level where the sea,
  a whirl or the canyon's edge needs it (`terrain/relief.ts`). On its top falls a soft shaft of light in
  the guardian's own colour (`art/guardianLight.ts`) and its
  pool on the ground, one painting with the ordinary blend: an additive one costs the graphics card
  of a laptop two milliseconds more on each frame. The guardian floats about half a tile over the ground.
- Every guardian (Noether included) stands floating at their world's *middle* tile
  (`WORLD_GUARDIANS`' `tile: 'middle'`, `mid.x`/`mid.y` from `world/mapgen.ts` -- a forced,
  verified chokepoint every route is routed through, not just a point near the geometric
  middle of one of several possible routes; see "Overworld path" above), not the goal -- the goal tile
  belongs to that world's boss avatar (see below). One shared `spawnGuardianSprite`
  builds all of them from the `WORLD_GUARDIANS` table (avatar builder, `GUARDIAN_SCALE` 2, name label in the guardian's own `labelColor`) rather than a bespoke function per
  guardian. Reuses the crystal/token `WorldSprite` projection/wander/bob machinery
  (`updateWorldSprites`) rather than a bespoke sprite path, so a guardian scrolls,
  fades with distance, and idly wanders exactly like every other world sprite --
  the player sees and walks up to them instead of them only materializing once
  their dialogue fires. Depth `20`/`22` (container/label), matching wild-encounter
  crystals. Permanent -- unlike encounter/token sprites a guardian is never removed,
  since reaching their row still opens their panel on top of (not instead of) them
  standing there.
- **Approach, read, press**, the same way a pass offers itself ("Gates as passes" below).
  Standing on a met guardian's tile or any of the eight around it raises the same HUD plate
  the pass prompt uses, in the same place and in the same words ("Press Space to talk with
  Noether", since "Noether's Currents" is the name of her store and Noether the person in it,
  "Tap here" with the walking arrows up), and Space or a click on the plate opens that
  guardian's own panel. Neither plate ever covers the player's own crystal: it lies centred
  under the crystal where it fits there, and to the right of it where the text size, a long name
  or a finger-sized plate makes it too tall (`OverworldScene.showPrompt`). A single word longer
  than the room beside the crystal takes the whole offer down in size, never below `NOTE_PX`. An offer
  to challenge somebody that needs more than one line breaks before the name, so that the name of the enemy
  begins a line of its own (`ui/enemyLine.ts`). Its
  own object
  (`OverworldScene.guardianPrompt`), so each offer owns
  its text, its hit area and its visibility; a pass offer wins if both are ever live at once.
  Only *after* the guardian has been met: the first meeting is the walk onto their row, which
  is the introduction, and this is the deliberate way back to someone already introduced.

## Guardian panel headers (`scenes/panels/guardianHeader.ts`)

- **Every guardian panel opens with that guardian's own avatar, large, and their
  opening line beside it.** One `renderGuardianHeader` call rather than the same
  block copied into eleven panels (the ten bespoke ones in `scenes/panels/` plus
  `OverworldScene.showGuardianLore`), so the roster reads as one cast rather than
  eleven layouts and a new guardian's panel inherits the shape for free. The
  panel that opens when the player walks up to a guardian mid-corridor and the
  one that opens when they click that guardian's avatar in the Lab are the same
  function (`GuardianDef.open`), so both get this by construction.
- **A guardian is a faceless presence made of light, and of its own physics.**
  The ten are drawn as lines and points of light over a thin dark edge, with no
  face, no hands and no clothes: what they share with a body is a bright oval
  where a head would be and a body under it, which narrows below two shoulders or, for Noether,
  widens like a gown. Every one of the ten has both, and they are told apart at a glance. The rest is
  the guardian's own physics, drawn so that a colleague can name it, and no two
  outlines may be alike, since the ten stand small and side by side in the Lab. An
  outline is judged alone, at that size: no closed oval round a figure, which reads as an egg.
  What moves in a figure moves for a physical reason (a current, a phase, a
  decay). `art/guardians/light.ts` holds the brush and `art/guardians/figure.ts`
  the painted layers and the slow float; the design is each builder's own.
- **Portrait beside the line, not stacked above it.** Standing the avatar in its own column with the quote taking the room next
  to it buys the portrait roughly twice the size while costing the panel *less*
  height than stacking did, because the tall portrait and the tall quote now
  overlap instead of adding. These are the densest panels in the game (a list, a
  detail pane, a row of buttons under this block), and the tightest of them clears the
  canvas floor by as little as three pixels at the Large text preset (Landau's, with a form
  whose quasiparticle list paginates, measured in Superposition Mode).
- **Sized off the widest of the roster, not per guardian**, so the ten stand at
  one size and a new one drops in without a layout pass: `PORTRAIT_SCALE = 2`
  against the measured reach of the biggest of them (Skłodowska-Curie, `44` up /
  `77` top-to-bottom / `39` either side per unit of scale, measured from a live
  headless render the same way `battle/hud.ts`'s crystal offsets are -- every
  builder draws pure light with a glow around it, so a nominal size would
  understate all ten).
- **Hung from the top of the band by that measured rise, not centred on its
  middle.** Every one of these avatars reaches further above its own origin than
  below it, so centring the origin would either push the tallest past the panel's
  top edge or force a deeper band than the art needs.
- The band is the portrait's own painted span, and the line is fitted to it: drawn
  at the ordinary text size (`11`px through the text-size preset) and shrunk in
  whole-pixel steps until it sits beside the portrait, never below
  `INTRO_FLOOR_SCALE` (`1.15`), so a short line, or a Brief one, reads at full
  size while a long Detailed one gives up pixels rather than pushing the whole
  panel down. Only a line that overruns the band even at the floor deepens it,
  and the shorter of the two centres against it. A `6`px idle float, deliberately smaller than a stacked layout's
  since the portrait it moves is twice the size: the same travel would read as
  drifting rather than breathing.
- The quote is **left-aligned**, not centred: a centred block beside a portrait
  leaves a ragged left edge running down the middle of the panel, where the eye
  expects the line to start where the figure stops. Its size is derived in the
  header, not passed in by each panel: the fit above is what keeps the densest
  panels (Landau's, Kondo's, Franklin's, Skłodowska-Curie's, whose detail panes
  reach furthest down the canvas) inside the canvas at the Large preset, so no
  panel carries a cap of its own.

## Noether's shop (`OverworldScene.showNoetherShop`)

- Same panel treatment as a wild encounter, but fronted by Noether's own avatar (`art/noether.ts`'s `makeNoetherAvatar`)
  instead of a crystal. Her gown is an energy landscape that every turn about its axis takes into
  itself, a peak with a round valley about it. No direction in it is special, so nothing pushes a
  charge along the valley or holds it back, and the three charges go round for ever at one speed
  and stay three in number, which is the current that the symmetry conserves. The circle about her
  head is the same valley seen from straight above, with the same charges in the same places, so
  the two turn in step. The peak is dark inside, so the lines also read over world 1's pale daytime
  terrain. Silhouette: a peak that widens downward into a round brim, the only figure of the ten
  that is widest at its foot. A short layered-bell chime (`audio/sfx.ts`'s `playGuardianChime`,
  shared by every guardian panel) plays once as the shop opens, and stays silent when the open
  panel rebuilds itself (a tab, a page, a purchase). Content is laid out top-down
  from a running `y` starting at `top = 20`, opening with the shared guardian header
  (`scenes/panels/guardianHeader.ts`'s `renderGuardianHeader`, "Guardian panel headers" below)
  -- the same call every one of the other nine guardian panels makes, including the fallback
  `showGuardianLore` a future guardian without a bespoke panel lands on, so no panel needs its
  own avatar/quote-positioning tuning pass -- each guardian still gets its own avatar builder
  in its own file
  (`art/bloch.ts`, `art/franklin.ts`, ...) even though the surrounding panel shape is shared.
  Opens by itself on first stepping onto the guardian's row, and again when the Overworld scene is
  created with the player standing on that row (back from a battle fought there, or from the Lab;
  `OverworldScene.maybeAutoOpenMiddleDialogue`). Anywhere else a return opens nothing, and the way
  back to the panel is Space, or a tap on the prompt, beside the guardian. Panel height is sized to
  the content laid out above it (the same running-`y`-then-size-the-background idiom the
  wild-encounter panel uses), so whichever footer that tab carries always has room.
- Below the intro line, the panel is one list+detail layout ("List+detail panels" above) at
  `LIST_DETAIL_PANEL_W` (`720`), and its left column is **two levels deep**: the two things
  Noether deals in stand as headings (**MOVES**, **STATS**), and pressing one opens that
  heading's own entries indented beneath it while the other stays closed
  (`OverworldScene.shopTab`, reset to `'moves'` on every scene create). The open heading is
  on the chosen plate and marked `v`, the closed one idle and marked `>`, the same
  click-to-rebuild-the-panel pattern as buying itself. A heading with its entries under it says
  once what a row of tabs above a list said twice, and reading down the column is the whole
  navigation.
  - **The headings are chrome, not list rows** (`listDetail.ts`'s `renderTreeHeading`, shared
    with Landau's and Skłodowska-Curie's own panels). They are drawn by the panel itself and only
    the open heading's entries go through `renderListColumn`'s pagination. A heading paginated as
    an item would land on page 2 at the largest text-size preset, where a page holds three or four
    rows, and the way to the other category would be a page flip away with nothing on screen
    saying so. An open list is told how much room all the headings below it still
    need (`reserveBelow`; the Ultraquantum edition puts a third one there). A heading longer
    than the column is ellipsis-trimmed to it the same way
    a row's own label is.
  - **Moves**: the entries name every *ordinary attack* (`data/materials.ts`'s
    `ORDINARY_MOVE_IDS`) the player's *current crystal form* can physically carry
    (`compatibleMoves`), the ones still for sale (`SHOP_MOVE_IDS`) ahead of the ones already
    learned, no cost suffix -- that lives in the detail pane instead.
    Both groups read as one list rather than two, the same shape Kondo's and Landau's own move
    lists take, and a move bought here crosses from the first group to the second on the rebuild
    that follows the purchase; the free starting Phonon Beam is never for sale, so it starts
    life in the learned half. **The list is exactly what Noether herself deals in.** Landau's
    Analytic pair, Skłodowska-Curie's Ultimate pair and Kondo's screenings each carry machinery
    belonging to their own guardian -- a quiz gate, a tunable quasiparticle, a cloud raised on
    the caster rather than a strike thrown at a defender -- and each is browsed and demonstrated
    in that guardian's own panel. Clicking a row
    only *previews* it (`scene.noetherMovePreview`); the right column shows that move's own
    real battle-effect animation looping on its stage (`renderMoveDetailHeader`, "List+detail
    panels" above and "Attack effects" below -- the move's own static class, no shape override,
    since an ordinary move's battle look never changes), its name, and then either a
    `Costs <cost> qumatessence.` line with a `Learn <name>` confirm button (dimmed if
    unaffordable) that's the one action actually checking/spending the cost and adding the move
    to `unlockedMoves`, or, for a move already carried, `You already carry <name>.` -- browsing
    costs nothing regardless of how many moves are looked at. **The demonstration always runs at
    level 0**, the move's uncorrected form: Noether deals in the move itself, and the
    higher-order corrections that make it cascade are Feynman's, shown on his own stage at
    whatever tier the player has landed. Under the name stands what the attack is worth, the gold
    `<quasiparticle> carrier. Power N.` of the Lab's Moves station (`listDetail.ts`'s `moveFact`
    and `renderFactLine`), so it is read before the price. Landau's and Skłodowska-Curie's panes
    have `Power N.` alone (`powerFact`) in the same place, since their rows and prices name the carrier.
  - **Stats**: the entries name the three stats (Energy/Momentum/Lifetime, `data/balance.ts`'s
    `STAT_LABELS`), no value or cost suffix, and clicking a row only *previews* it
    (`scene.noetherStatPreview`). A stat has no art to open its detail pane
    with, so the pane leads with the stat's own name (bold, capped at the shared
    `DETAIL_NAME_CAP`), then a one-line effect gloss in gold ("Higher deals more damage.",
    "Higher goes first each round.", "Higher takes less damage."), then **what the stat
    actually is in physics** (`data/statLore.ts`'s `statLoreFor`: the `STAT_LORE_BRIEF`
    paragraph while the Settings station's Text Length row is on Brief, the full `STAT_LORE`
    one on Detailed, either capped tighter than anything else in the pane since it is the
    longest text in the panel), then a
    `Now at <value>. Raising it to <value+1> costs <cost> qumatessence.` status line and a
    `Raise <stat>` confirm button (dimmed if unaffordable) that is the one action
    checking/spending the cost. The three names are not decoration: energy, momentum and
    lifetime are the three numbers that define a quasiparticle, so the stat sheet a player
    raises here is the crystal's own excitation spectrum, and the pane says so. A stat already
    at `MAX_STAT` (all three of them in Superposition Mode, which pins them there) still
    selects and reads; its pane says `Already at <MAX_STAT>, as high as I can raise it.` and
    offers no button, the same nothing-to-commit convention Feynman's fully-leveled moves use.
- Every guardian panel but the rival gate's own ends in a single "Farewell" button -- Noether's
  own panel never offers a way onward; leaving a world is something the player walks to the
  pass and presses at (see "Gates as passes" below), since the pass is where that world's boss
  actually stands. That button stands in the bottom right corner of the panel for every one of
  them ("List+detail panels" above).

## Bloch in the overworld (`OverworldScene.showBlochHub`)

- World 2 only, standing at the middle tile like every other guardian -- same
  landmark/wander/re-open pattern as Noether (see above), just with `art/bloch.ts`'s
  `makeBlochAvatar` and a cyan
  (`0x8fe8ff`) name label. His body is a crystal, columns of ions at one spacing with the bonds
  between them, tapering downward. Over the shoulders and the head goes the state itself,
  psi_k(r) = e^(ik.r) u_k(r), with both of its factors in sight: an envelope that repeats
  exactly with the ions beneath it, and inside it the wave, whose crests travel. The
  wavelength is deliberately not a multiple of the lattice constant, so the phase really does
  advance by e^(ik.a) from one cell to the next.
  Silhouette: a wide wavy arch over a tapered lattice.
- His panel (`showBlochHub`) is `LIST_DETAIL_PANEL_W` (`720`) wide,
  and is a table+map layout -- the most content-dense guardian panel in the game (avatar/intro, a
  10-row destination table, the Qumatuomi map, a physics blurb, and a status/confirm block beside
  Farewell, all in one). The **left column** is a list+detail table
  (`scenes/panels/listDetail.ts`'s `renderListColumn`, "List+detail panels" above) listing every
  built world (`BUILT_WORLDS`, all 10, not filtered to only visited ones) -- a world not yet
  visited (Story Mode only; see the Superposition Mode note below) shows `???` in place of its
  real name, dimmed the same blue-grey (`#6a7396`) Qumatex's own undiscovered rows use. The
  **right side** is not a plain per-selection detail pane the way Dresselhaus'/Majorana's own
  right columns are: the Qumatuomi map (`art/qumatuomiMap.ts`, "Qumatuomi map" above) sits fixed
  at the top, rendered once showing all 10 worlds at once and never swapped, given a height budget
  (`146`px requested) well past the silhouette's own `110`px native height, so it draws scaled up
  and its painted regions and texture marks are large enough to read as terrain -- the map's
  *width* budget is generous (the right column's own width) so height, not width, is always the
  binding side of its uniform scale-to-fit. At the largest text the blurb and the button beside
  Farewell need more of the column, so the map is lower there, by what the longest blurb of the
  ten and the button with the longest name take, and it has one height for all ten worlds. On a
  computer a Detailed blurb gives up pixels before the map does, down to `9`, and on a handheld
  the text keeps its size.
  Each of the map's 10
  markers gets its own `setInteractive` circle hit area (larger than the marker's own few-px
  radius and centred on it) and `pointerdown` handler, so clicking a marker previews that world exactly like
  clicking its table row does. Beneath the (unmoving) map sits the actual detail content for
  whichever world is currently previewed -- a physics blurb (`data/worldFlavor.ts`'s
  `worldFlavorFor`: `WORLD_FLAVOR_BRIEF` while the Settings station's Text Length row is on
  Brief, the full `WORLD_FLAVOR` on Detailed, in the same epic-plus-physics voice every
  guardian's own intro quote uses, shrinking in whole-px steps down to floor `9` if a long entry
  would otherwise overflow; on a handheld the blurb is the Brief one at both lengths and keeps
  `NOTE_PX`, and the map gives way instead, at one height for all ten worlds, taken from the longest
  of their blurbs, which leaves it large enough for a finger to tell two marks apart), then a
  status line, then (unless the
  previewed world is either the one the player is already standing in or one not yet discovered,
  see below) a confirm button reading
  `Travel to <name>` (dimmed if unaffordable while the destination is not yet in registry/save
  `blochUnlockedWorlds`; the status line above it carries the 15-qumatessence price, and one
  already in that list travels for free, and on the tab of an epoch other than the present one the
  line names that epoch too) -- the same crystal-render-then-name-then-status-then-button shape
  every other list+detail detail pane uses, just with the fixed map standing in for the crystal
  render. Clicking either input (a table row or a map marker) only *previews*
  that world (`blochPreview`, "List+detail panels" above) -- highlighting the row on the chosen plate
  and drawing a pulsing gold ring around the matching marker, updating the blurb/status/button
  beneath the map in the same click, so the two inputs can never
  disagree about the current selection -- at no cost; the confirm button is the one action that
  actually checks/spends the cost, adds the world to `blochUnlockedWorlds`, and teleports
  (`advanceToWorld`, no battle). Previewing the world currently stood in (`scene.world`; never
  triggers on `HubScene`, whose `world` is always `0`) still shows that world's own blurb, with a
  status line naming it directly ("You are standing in World N, `<name>`.") instead of a
  button; previewing an undiscovered `???` world shows a short fixed line in place of its blurb
  ("Mist covers this land. You have not walked it yet.") and, in place of its status, Bloch
  saying why there's no button ("You have never walked this land. I cannot fold you where you
  have not been."). Superposition Mode's own
  `BUILT_WORLDS`-as-discovered special case (the persisted `visitedWorlds` list only gets
  pre-seeded with every built world on world entry, not on opening the Lab, so a fresh
  Superposition save still needs every world to read as discovered immediately) means no row ever
  shows `???` there, and every destination reads as already unlocked, so a fresh Superposition
  save can still teleport anywhere with zero qumatessence -- a price would close what the mode
  opens, and the passes lead only one world further at a time.

## Dresselhaus in the overworld (`OverworldScene.showDresselhausPanel`)

- World 3 only, standing at the middle tile like every other guardian, and her panel
  auto-opens on reaching that row (`maybeAutoOpenMiddleDialogue`), same as every
  other guardian. Teal-green (`#6ee8ba` label / `0x4ad9a0` avatar accents) name
  label; her avatar (`art/dresselhaus.ts`'s `makeDresselhausAvatar`) is three ways of
  joining the same carbon atoms, which is her own gift of becoming another crystal: the head
  is a fullerene, the body one sheet of the honeycomb rolled into a tube, wide at the
  shoulder, and at its foot the roll comes open into the flat sheet, loose rings drifting off
  it.
  Silhouette: a ball over a waisted tube of hexagons.
- Her panel is a list+detail layout (`scenes/panels/listDetail.ts`, "List+detail panels"
  above), not the tab-content/footer shop shape -- every defeated wild material
  (`defeatedMaterials`, or in Superposition Mode every crystal in the game --
  `data/materials.ts`'s `allCrystals()`), in both modes filtered through `isHybridMaterial`
  so no hybrid-recipe result is ever offered, and joined by the starting Silicon, which heads
  the Story list and has its alphabetical place in the Superposition one, gets a left-column row
  naming it only, no cost
  suffix. Clicking a row only *previews* it (`scene.dresselhausPreview`) -- the right column shows that candidate's
  own crystal render, name, and a status line ("This is you now" for whichever
  crystal the player is already wearing, "Your first crystal, always free to become" for
  Silicon, "Already unlocked, free to become" for one already
  paid for, or "Costs 25 qumatessence to unlock (one-time, free after)" otherwise), plus a
  "Become `<name>`" confirm button (hidden for the current form) that's the one action
  actually checking/spending the cost, adding the crystal to `registry`/save
  `dresselhausUnlockedCrystals` if it wasn't already there, and transmuting
  (`transmuteInto`) -- browsing candidates in the left column costs nothing regardless of how
  many are looked at. Transmuting swaps color/variant/moveset only -- HP is never intrinsic to
  a crystal form, it's `wildHpForWorld` for whichever world the player will actually resume
  into -- and immediately redraws the overworld avatar (`redrawPlayerCrystal`). The panel opens
  on the first form in the list the player is not
  wearing. The list is never empty: before anything is defeated it holds Silicon alone, and the
  status line there reads "This is you now. Crystals that you defeat join this list." The left
  column paginates once
  the list is longer than one page -- the common case in Superposition Mode, which also
  treats every crystal as already unlocked.

## Landau in the overworld (`OverworldScene.showLandauPanel`)

- World 4 only, standing at the middle tile like every other guardian. Blue-violet
  (`#8fa0ff` label / `0x6a7fff` avatar accents) name label; his avatar
  (`art/landau.ts`'s `makeLandauAvatar`) is the Landau-quantized
  spectrum, seen as the orbits it stands for: each level is a flat ring, all of them one
  spacing apart in height (the ladder puts every gap at the same `ħω_c`), and the ring of
  level n is as wide as its cyclotron orbit, which grows as `sqrt(2n + 1)`. That is what gives
  him his shoulders. The lower levels are filled and the upper ones empty, the field goes
  straight up through him and on both sides, and one electron runs round its level and then
  jumps to the next, never a slide, since there is no energy between two levels. Silhouette: a
  stack of flat rings between upright arrows.
- **List+detail layout** (`scenes/panels/landau.ts`, "List+detail panels" above, at the shared
  `LIST_DETAIL_PANEL_W`): his two quiz-gated Analytic moves (`data/materials.ts`'s
  `ANALYTIC_MOVE_IDS`, a hardcoded pair, `skyfallBeam`/`groundEruption`) are two rows in the left
  column, and whichever is selected (`scene.landauMovePreview`) fills one full-width detail pane.
  Those two headings name the move by its bare shape word alone, "Lance" and "Eruption"
  (`data/materials.ts`'s `moveShapeName`), with no quasiparticle in front: the quasiparticle is
  what the entries nested under the open heading are for, so putting one in the heading too
  would state it twice and read as fixed while the player is mid-change. The detail pane beside
  them still carries the full resolved name (`moveDisplayName`, quasiparticle and Feynman tier
  prefix included), and so does everywhere the move is actually swung.
  It also means every guardian who sells a move is read the same way. **The quasiparticle choice
  is the second level of that column**, not a strip of pills in the pane: the open move's
  hostable classes (`tunableMoveShop.ts`'s `hostableClasses`) are its entries, indented under it,
  exactly the shape Noether's panel uses. Picking one only *previews* it
  (`scene.landauClassPreview`); the pane's own button is what spends anything, which is the
  preview-then-confirm rule every other list+detail panel already follows. The pane
  (`renderAnalyticColumn`) opens with that move's own real battle-effect
  animation looping on its stage (`renderMoveDetailHeader`, "List+detail panels" above and
  "Attack effects" below),
  overriding the plain per-class silhouette via `ANALYTIC_SHAPES` (each Analytic move
  is `'beam'`/`'eruption'`) the same way `BattleScene` itself does, coloured by the quasiparticle
  row currently picked in the column beside it (`scene.landauClassPreview`, falling back to the
  move's current tuning, `getTunedMoveClass`, until a row is picked -- a not-yet-tuned move falls
  back to its own default `'phonon'`, same fallback the real fight uses), so picking a row
  changes the beam or the eruption at once, before anything is bought, and escalated to the
  player's real Feynman level for that move (`getMoveLevel`) the same way every
  `renderMoveDetailHeader` caller can. The pane's own name text is `moveDisplayName` with that
  previewed class passed as `carrying`, not the bare `tunedMoveDisplayName` -- it folds in
  Feynman's own Double/Triple/Infinite level prefix, so once a pick is committed the preview
  title and the real battle-menu name read identically. Below that: the gold power line, then a status line -- for a
  still-unbought move, "Costs `<cost>` qumatessence to learn, carried by `<quasiparticle>`."
  (`ANALYTIC_MOVE_COST`); for an already-bought one, "Already tuned to `<quasiparticle>`." on the
  tuned row, otherwise "Tuned to `<quasiparticle>`. Retuning is free." (or, if the player has
  since transmuted into a form that can no longer host the saved assignment, "It
  carries Phonon for now, since your crystal cannot host `<quasiparticle>`." -- the fallback reads the
  bare quasiparticle noun, `quasiparticleLabel`, not the move's own shape word; there is no
  untuned state, a move never tuned carries phonon and says so), naming the previewed
  quasiparticle and what it costs -- and the one button that spends anything: `Learn <quasiparticle> <shape>` on a
  still-unbought move, naming the previewed class it will be bought tuned to (`buyLandauMove`, checking/spending `ANALYTIC_MOVE_COST`, adding the move to `unlockedMoves`, and
  recording the class, all three at once, with no separate "buy" step before picking a class), or
  `Tune to <quasiparticle>` on an already-bought one, free among any hostable class with no
  per-class cost (`retuneLandauMove`). A move already tuned to the previewed class offers no
  button at all, the same nothing-to-commit convention every other pane uses. Committing
  re-renders the whole panel, this panel's own established full-rebuild-per-click convention.
  Skłodowska-Curie's own panel below does *not*
  reuse `buyLandauMove`/`retuneLandauMove`, her per-class-unlock pricing is different enough
  that her own commit logic is bespoke, though both panels share the same `hostableClasses`
  filter and the same two-level column.
- **The move's displayed name always leads with its current quasiparticle**
  (`data/materials.ts`'s `tunedMoveDisplayName`, folded into `moveDisplayName` above) everywhere
  a move name shows up in battle too -- the move-menu button, the analytic-question panel's
  title, the battle log's "X used `<name>`!" line -- built from the quasiparticle's own bare
  label (`quasiparticleLabel`, e.g. `Magnon` for `'magnon'`) plus each move's fixed shape word
  ("Lance"/"Eruption") rather than a second hand-authored word list, so `skyfallBeam` tuned to
  `'magnon'` reads as "Magnon Lance," `groundEruption` tuned to `'chargedAnyon'` as "Anyon
  Eruption," and so on. An untuned move defaults to `'phonon'`, reading as "Phonon
  Lance"/"Phonon Eruption." In the pane the name follows the row being previewed; everywhere
  else it updates as soon as a pick is committed, reading directly off the class that was
  chosen.

## Quasiparticle picker (`scenes/panels/tunableMoveShop.ts`)

- **The choice of quasiparticle is the second level of the left column**, on both panels that
  sell a tunable move (Landau's above, Skłodowska-Curie's below): each of that guardian's two
  moves is a heading, and the open one's hostable classes are its entries, indented under it
  (`listDetail.ts`'s `renderTreeHeading`, the same two-level column Noether's own panel uses).
  Reading down one column beats a strip of small pills docked under the pane: it is the shape the
  rest of the game already uses, the rows are ordinary full-size list rows rather than a denser
  control of their own, and picking one is a *preview*, not a purchase.
  `hostableClasses(scene)` is `TUNABLE_MOVE_CLASSES` filtered through `canHost` against the
  player's *current* form, shared by both callers so "which quasiparticle should this carry" stays
  grounded in what the crystal can actually host right now rather than a free pick from every
  class in the game. Entries read as the class's own bare name (`quasiparticleLabel`, e.g.
  "Magnon" for `'magnon'`) plus " (current)" on one of them: on Landau's panel the class a bought move
  is tuned to (none before it is bought), on Skłodowska-Curie's the one it fights with in the form worn now (Phonon, when
  that form cannot host the tuned class); the
  cost lives in the pane's status line, not on the row, like every other list+detail panel.
- **Picking never spends.** The row only sets that panel's own preview field
  (`landauClassPreview`/`curieClassPreview`); the pane's button commits. Skłodowska-Curie's
  unlock is the largest single price in the game, and one stray click should never be able to
  spend it.
- **How many classes fit.** The most any current form hosts is five (`chernSuperconductor`), and
  five show whole under the two headings on a computer at every text size. On a phone at the
  largest text, and on the ultraquantum offers with their three headings, the list pages
  through `renderListColumn`'s own Prev/Next controls, with all headings still
  on screen, so nothing becomes unreachable.

## Majorana in the overworld (`OverworldScene.showMajoranaPanel`)

- World 5 only, standing at the middle tile like every other guardian. Green (`0x4fd97a`)
  name label; his avatar (`art/majorana.ts`'s `makeMajoranaAvatar`) is a
  figure cut in two from the head down, its halves the mirror of one another, breathing apart
  and together without ever closing (one fermion carried as two separated Majorana halves).
  Under them hangs a Kitaev chain: neighbouring sites are bound in pairs, and at each end one
  is left without a partner. Those two are the bright ones, and since together they are a
  single state, they pulse as one. Silhouette: the roster's only bisected outline.
- His panel is a single list+detail step (`scenes/panels/listDetail.ts`, "List+detail panels"
  above), browsed by *hybrid result* rather than by ingredient: the left column lists every
  named `data/materials.ts` `HYBRID_RECIPES` result reachable from the player's defeated wild
  materials (or, in Superposition Mode, every crystal in the game) via
  `combinableHybridResults` -- a same-name recipe (e.g. Graphene + Graphene) is reachable from a
  single crystal of that name, a distinct-parent recipe needs both. Clicking a row only
  previews it (`scene.majoranaPreview`, holding the previewed *result's* name); browsing costs
  nothing regardless of how many hybrids are looked at. The right column shows, top to bottom:
  the two original component crystals rendered small and side by side (`makeCrystal`, size
  `14`) with a single caption line naming both (`<A> + <B>`, or `<A> ×2` for a self-paired
  recipe, which keeps the caption short for this panel's longest self-paired name); the
  resulting hybrid's own full-size crystal render and name below them
  (`renderDetailCrystalHeader`, the same crystal-plus-name block Dresselhaus's/Anderson's own
  detail panes use); an epic-narrative-plus-physics description of the fusion
  (`materialdex.ts`'s `HYBRID_FUSION_LORE`, one entry per `HYBRID_RECIPES` result, shrinking in
  whole-px steps floor `9` the same way Qumatex's own blurb does if a long entry risks pushing
  the footer off the canvas); and finally a cost/status line and confirm button. Each result is
  its own one-time unlock: a result not yet in `registry`/save `majoranaUnlockedResults` shows
  "Costs 400 qumatessence to unlock (one-time, free after)." with a "Fuse" confirm button, dimmed
  if unaffordable; an already-unlocked result shows "Already unlocked, free to fuse." with the
  same "Fuse" button, undimmed; and the hybrid the player already is shows "This is you now." with no button, the same as Dresselhaus's pane. Confirming is the
  one action that actually checks/spends the cost, adds the result's name to the list, and
  transmutes the player into the recipe's own named result (`data/materials.ts`'s
  `combineMaterials` -- name/type/moves all fixed on the recipe, not computed at combine time)
  the same way Dresselhaus's transmutation does -- no memory of earlier fusions to instantly
  re-become one, every visit starts the browse fresh. The left column paginates once the
  reachable-result list is longer than one page. Empty state (no reachable result at all,
  rendered as plain centered text with no columns): "No two crystals that you have beaten
  make a hybrid yet. Aluminum and Indium Arsenide would, and so would two sheets of Graphene."
  Superposition Mode treats every result as
  already unlocked.

## Anderson in the overworld (`OverworldScene.showAndersonPanel`)

- World 6 only, standing at the middle tile like every other guardian. Rust/amber
  (`0xc9884a`) name label; his avatar (`art/anderson.ts`'s
  `makeAndersonAvatar`) has no outline at all: the figure is a scatter of splinters, no two alike, that
  only the eye puts together into a head and a pair of shoulders. The light on each is the
  amplitude of a localized state there, random from one to the next and, taken together,
  falling off exponentially from the heart. The broken lines around it are its contours, and
  sparks leave the heart and turn back: a wave in there does not spread. Nothing connects the
  splinters (deliberately unlike Feynman's propagators beside him in the Lab). Silhouette: the
  roster's only fragmented outline.
- The panel is a two-step flow, but only the first step (picking which host to dope in) is a
  list+detail layout (`scenes/panels/listDetail.ts`, "List+detail panels" above) -- the second
  step (which specific move to learn) stays a plain paginated
  button list (`renderPagedButtons`, below), since a move has no crystal art of its own to
  preview. Every defeated wild material (or, in Superposition Mode, every crystal in the
  game) that isn't a hybrid (`isHybridMaterial`) gets a left-column row under "Dope in which
  material?"; clicking one only previews it (`scene.andersonHostPreview`) -- the right column
  shows that candidate's own crystal render, name, a status line ("Already unlocked, free
  to learn its moves" or "Costs 35 qumatessence to learn its moves (one-time, host-wide)"), and a
  "Dope in `<name>`" confirm button that records it as the chosen host
  (`scene.andersonSelection`) and advances to the second step -- still free, just like
  browsing was; the ANDERSON_DOPE_COST charge itself only ever happens on the second step.
  That second step asks "Learn which move from `<host>`?" over the host's moves the player has
  not learned; each of these rows is priced by
  whether the *host* is unlocked, not the move: while `<host>` isn't yet in `registry`/save
  `andersonUnlockedHosts`, every one of them reads `<move name> (Pwr N), 35
  qumatessence`, dimmed if unaffordable; picking one while affordable deducts the cost,
  adds the host's name to the list, and learns that move in the same click. Once a host is
  unlocked, its rows drop the cost suffix -- `<move name> (Pwr N)` -- and learning any of its
  moves (now or later) is free. Under them comes one row that teaches nothing and is always
  free, "Dope in `<host>` (free), opens `<learned moves>`", never dimmed, naming the moves the
  player already knows that the impurity makes usable; with no move left to learn it is the only
  row and the question reads "Dope in `<host>`?". A "Never mind" (to back out to the first step)
  shares one row
  with the panel's own Farewell button at this second step, in the middle of the panel with
  Farewell in its corner. Picking a move appends it to the ordinary `unlockedMoves` list
  (`learnImpurityMove`) -- no form change, no HP change, unlike Dresselhaus/Majorana. Empty
  states (rendered as plain centered text with no columns): "You haven't defeated any
  original materials yet, so there is nothing to dope in" (no host candidates) or "You already
  carry every move `<host>` has to offer" (host picked, every one of its moves already learned,
  and no channel for it to open). Superposition Mode treats every host as already unlocked.

## Feynman in the overworld (`OverworldScene.showFeynmanPanel`)

- World 7 only, standing at the middle tile like every other guardian. Amber (`#ffa64a`) name label -- the same amber the world's earlier guardian
  used, free to reuse once nothing else in the roster claims it. His avatar
  (`art/feynman.ts`'s `makeFeynmanAvatar`) is a diagram: vertices joined by straight
  propagators, each with the arrow that says which way it runs, wavy lines exchanged between
  them, and round the head a closed loop, the mark of a correction of the next order. From one
  side to the other a particle goes by every path at once, faint where neighbouring paths
  cancel and bright along the one where they agree. Silhouette: the roster's only angular line
  figure, crossed by a bundle of paths.
- A list+detail panel (`LIST_DETAIL_PANEL_W`, "List+detail panels" above). The left column
  lists every unlocked move the player's present form can host (`getUnlockedMoves` filtered
  through `compatibleMoves`), plus every unlocked one of Kondo's screenings whatever form is
  worn -- a self-buff is on no type's compatibility list at all, so no form can fail to host
  one, and its tier is real (it deepens the cloud's screened fraction). This is deliberately
  not `getBattleMoves`: Kondo's single-active rule is a battle-loadout question, and all three
  of his are equally real to level. Each row shows the move's tuned name without its level
  prefix -- the prefix is the same
  word on every row once a save is well leveled, and it alone fills the column at the largest
  text-size preset. Selecting a row previews that move in the right pane at the tier it is
  currently *carried* at, over a status line reading `Power <now> now, <then> at "<next tier>". It takes
  <N> questions in a row, and <cost> qumatessence is paid whether it lands or not.` and a confirm
  button. The numbers are the ones of the battle menu. For a cloud the line opens with `Effect`
  and the share it takes off, restores or pulls (`cloudDescription.ts`'s `cloudStrength`). Between the
  preview and that status line sits the tier picker: a "Swing it at" caption over one small
  button per tier the move has already unlocked (Base / Double / Triple / Infinite), laid
  across the pane's full width as a plain fixed row rather than a paged list, since there are
  never more than four. The carried tier is the dimmed no-op, the same "already the active
  choice" treatment every confirm button uses. The whole block renders only once a move is
  past tier 0 -- with nothing unlocked there is no choice to offer -- so the pane keeps its
  shortest form until the player's first tier lands, and its tallest case (largest text-size
  preset, two tiers unlocked, confirm button still present) still clears the bottom of the
  canvas. A move already at tier 3 still previews -- its cascade at full level is the reward
  for having leveled it -- with a status line saying so and no confirm button, the picker
  above it still live; an unaffordable one dims the confirm, not the row. When a streak ends the
  pane says how, in amber above the status line (`Not right at question 3 of 8. Good, now we both know
  where to look. Still at "Triple".`, or `All 8 right. The move is now at "Infinite".`), until the next
  click in the panel. The status line under it is then the short one, `Power <then> takes <N> questions and
  <cost> qumatessence.` (`Effect` for a cloud), since the player has just read the whole of it. A phone at
  the largest text has room for three lines there, two of the outcome and one of the status, and the
  Finnish texts keep to that too. The ultraquantum page shows the outcome in the place of what the level takes.
  Owning no moves at
  all leaves the panel a single line and a Farewell button.
- The pane opens the way that move's own guardian's pane opens. A travelling attack gets
  `renderMoveDetailHeader` with the same current class/shape override Landau's and
  Skłodowska-Curie's panels resolve (`getTunedMoveClass` plus `ANALYTIC_SHAPES`/
  `ULTIMATE_SHAPES`), so a move titled "Magnon Lance" is not previewed as a Phonon bolt. One of
  Kondo's screenings is cast on the player's own crystal rather than thrown at a defender, so
  it gets `renderSelfBuffMoveDetailHeader` instead -- the player's crystal standing on its
  ground shadow with the ring looping around it, the same opener Kondo's own panel uses.
- Confirming deducts `feynmanLevelCost` immediately (the qumatessence is
  spent the instant the attempt starts, not on a successful outcome) and opens the
  question streak in its own sub-panel, one
  question at a time (`data/quiz.ts`'s `getQuestion`), two shuffled answer
  buttons per question, the same shape `OverworldScene.showEncounter`'s pre-battle quiz
  and BattleScene's own Analytic/Ultimate question panels use. Answering the whole
  streak correctly writes the new tier and carries it (a tier just paid and answered for is
  the one the player walks away swinging) before returning to the main panel; missing any
  single question shows its right answer and then also returns to the main panel, level unchanged -- the qumatessence
  already spent is never refunded either way, so this sub-panel offers no "cancel": once
  started, the payment is already made.

## Kondo in the overworld (`OverworldScene.showKondoPanel`)

- World 8 only, standing at the middle tile like every other guardian. Rust-orange
  (`0xe86a44`) name label -- distinct from Anderson's own rust/amber
  (`0xc9884a`) above; his avatar (`art/kondo.ts`'s `makeKondoAvatar`) is the Kondo effect
  drawn whole: the slender figure in the middle is the moment, still, one spin up from head to
  foot, and around it turns the cloud of conduction electrons that screens it. Their spins
  point down, against his, so that from outside the two together carry no moment. The cloud is
  densest close to him and thins outward, the same enclosing shape as the aura his self-buff
  moves wrap around a crystal in battle (`art/screeningAuras.ts`). Silhouette: the roster's
  only round, enclosing outline.
- List+detail layout (`scenes/panels/listDetail.ts`, "List+detail panels" above), the same shape
  Noether's Moves tab and Feynman's own move-leveling list use: the left column names all
  five of `data/materials.ts`'s `KONDO_MOVE_IDS` (Spin Screening, Charge Screening, Symmetry
  Cloud, Restoring Cloud, Anomalous Cloud) by their own names, without the level prefix, paged
  like every list+detail column. Clicking a row only *previews* it (`scene.kondoMovePreview`),
  free regardless of how many moves are looked at. What tells Kondo's five moves apart is not
  the cast -- the one screening ring for all five -- but the cloud a cast leaves standing, so
  the right column shows that cloud, not the cast: the player's own current crystal, rendered
  by `renderCloudDetailHeader` (`scenes/panels/listDetail.ts`) at the shared
  `DETAIL_CRYSTAL_SIZE` (`44`) with the player material's own `seed`/`hybridParents`, standing
  on a ground-shadow ellipse at the stage's vertical middle and wrapped in the move's
  persistent battle aura (`art/screeningAuras.ts`'s `addScreeningAura`, the same call the
  battle makes, see "Battle status effects" below), sized in battle's own proportion to its
  crystal (`PLAYER_HEAD_RISE + 5` around a `PLAYER_CRYSTAL_SIZE` body) and capped to stay
  inside the stage. No cast plays -- the same "show what stays" choice Franklin's pane makes
  with a passive's halo. Below that:
  the move's own one-line `description` (`data/materials.ts`'s `Move.description`, only Kondo's
  five moves carry one) with its strength stated at the tier the cloud is carried at ("takes 75%
  off the damage of..." at Infinite, "halves the damage of..." at its base), then a cost/status line and a confirm button -- "Learn `<name>`"
  for a still-unbought move (dimmed if unaffordable, priced at `KONDO_CLOUD_COST`),
  "Make `<name>` active" for an already-bought but inactive move, or a dimmed "`<name>` (active)"
  tag (no-op click) for whichever one is currently active (registry/save `kondoActiveMove`) --
  the confirm button is the one action that actually checks/spends the cost. Buying the first
  Kondo move activates it immediately (still shows the dimmed "(active)" tag right away, no
  separate click needed); buying another afterward doesn't, and switching which one is
  active always requires reopening this panel and clicking "Make active," not a per-turn choice
  in the battle move menu. None of the five self-buff moves is gated by a crystal's own physics
  at all, so all five always stand in this list whatever form the player is wearing -- no
  wrong-form state to render here, unlike Noether's shop.

## Franklin in the overworld (`OverworldScene.showFranklinPanel`)

- World 9 only, standing at the middle tile like every other guardian. Lavender
  (`#c9a8e0` label / `0xa878c9` avatar accents) name label; her avatar
  (`art/franklin.ts`'s `makeFranklinAvatar`) is how a diffraction pattern comes about. Each of her
  shoulders is a defect that scatters the wave that falls on it. A round wave spreads from each,
  and light stands where two crests meet, so the points of light run down her body as the crests
  run outward (three painted moments of one period, shown one into the next). About her head stand
  the rings that a powder leaves, soft because of the disorder and brighter in arcs where more
  grains lie the same way. Silhouette: a head in two rings over broad shoulders and a body that
  narrows to a point. The rings are held close to the head, so that she and Kondo, whose disc is
  the whole figure, differ in outline and not by colour alone.
- List+detail layout (`scenes/panels/franklin.ts`, `LIST_DETAIL_PANEL_W`, the same shape
  and column geometry as Kondo's panel above): the left column lists the five passives (`data/passives.ts`'s
  `FRANKLIN_PASSIVE_IDS` -- Diffraction Shadow, Satellite Reflection, Amorphous Halo, Last
  Scattering, Full Reflection), each row carrying one filled slot diamond per slot that
  passive takes at its right edge (see **Slot icons** below), then, under the rows,
  one row that is not a passive: the crystal's slot ladder as three diamonds
  (used filled, owned-free open, unbought locked) beside "Buy slot N (`<cost>`)", the next
  rung of the ladder (200/800/3200), dimmed when unaffordable and a dimmed "All slots owned"
  tag once the ladder is climbed. Where the full label and the diamonds don't fit the 200px
  column side by side (the label is capped at `1.3`, so from the Normal preset up) the label
  drops to "Buy (`<cost>`)"/"All owned". Sharing the button's row is what keeps the ladder
  from costing the list a row at the Large preset, where all five passives still fit one
  page. It is kept out of the list on purpose -- room listed among the abilities reads as a
  sixth ability. A row click previews; only that button and the pane's confirm button
  commit.
- **Slot icons** (`art/slotIcons.ts`'s `makeSlotPips`, shared by Franklin's panel and the
  Lab's Abilities station): one small diamond per slot, half-diagonal `4` px times the text
  scale (capped at `1.5`), in Franklin's own lavender `0xc9a8e0`. Filled for a slot an
  ability takes or an active one is using, a `1.5` px lavender outline for an owned slot
  nothing uses, a faint `1` px blue-grey outline (`0.5` alpha) for one not bought yet. A list
  row's diamonds sit at its right edge and are taken out of the label's own fit
  (`renderListColumn`'s `badgeFor`), so a long name ellipsizes rather than running under
  them.
- The **detail pane** opens with the player's own current crystal (`makeCrystal`, the same
  call convention `BattleScene` uses, at size `40`) standing on a plain `0x000000`-at-`0.3`
  ground-shadow ellipse inside the shared recessed preview stage
  (`listDetail.ts`'s `renderPassiveDetailHeader`), wearing the previewed passive's own
  ground halo around that shadow (`art/passiveHalos.ts`, see "Battle status effects" below
  for what each of the five looks like): an active passive shows the whole active loadout,
  every active halo stacked around the one shadow at full alpha (what the crystal wears in
  battle and in a world); an inactive one shows its own halo alone at `0.45`. Under the stage:
  the passive's name, its one- or two-clause physics description, a status line and one
  confirm button (`renderStatusAndConfirm`), the status line always naming the passive's
  slot size: "Costs `<cost>` qumatessence to learn. Takes N slots." / "Learn `<name>`" for a
  still-unbought passive; "`<name>` is active, taking N of your M slots." / "Set `<name>`
  aside" for an active one; for a bought inactive one, "Learned, but not currently active.
  Takes N slots, F free." / "Make `<name>` active", or "... Making it active sets `<A>` and
  `<B>` aside." when the free slots are not enough, or "Learned, but not active. It takes N
  slots and your crystal owns M." with the button dimmed and inert when the crystal owns
  fewer slots than the passive needs. Buying a passive that fits the free slots activates it in
  the same click, same reasoning as Kondo's first move; buying with every slot full doesn't,
  and switching is always its own explicit click. No "wrong form" empty state -- like
  Kondo's own self-buff moves, a passive is never gated by a crystal's own physics at all,
  so every row is always purchasable. Buying, activating or setting aside reopens the panel
  from scratch (the crystal's halos follow whatever is now really active); a preview click
  is a scoped update of the pane alone.

## Skłodowska-Curie in the overworld (`OverworldScene.showSklodowskaCuriePanel`)

- World 10 only, standing at the middle tile like every other guardian -- the last one the
  player reaches. Olive (`0xc9d84a`) name label, carried over from the
  Curie identity's own palette; her avatar (`art/sklodowskaCurie.ts`'s
  `makeSklodowskaCurieAvatar`) is a radioactive source and the
  law of its decay. The head is a grain of radium that throws rays in every direction, and out
  of it come the three that a magnetic field tells apart: the heavy alpha, bent a little one
  way, the light beta, bent strongly the other, and the gamma, which goes straight. The body
  is the number of atoms left as time runs down the figure: wide at the shoulders and down to
  half its width after every half-life, each marked by a bar. Silhouette: a star over a
  funnel that thins out for ever.
- **List+detail layout** (`scenes/panels/sklodowskaCurie.ts`, the same shape Landau's
  own panel above uses): her two Ultimate moves
  (`data/materials.ts`'s `ULTIMATE_MOVE_IDS` -- `ultimateMeteor`/`ultimateNova`) are two rows in
  the left column, headed by their bare shape word alone, "Meteor" and "Nova"
  (`moveShapeName`, same reasoning as Landau's own two headings above), and whichever is
  selected (`scene.curieMovePreview`) fills one full-width detail pane carrying the full
  resolved name. Her own intro quote is the longest in the game (it names all ten
  guardians), so at the larger presets it is the line the header's fit ("Guardian panel
  headers" above) shrinks furthest, since the animation-stage pane below it is the tallest
  any guardian has; see this panel's own worst-case-content note below for how tight that
  budget is. Her quasiparticle
  choice is the second level of the left column, the same as Landau's above, and
  preview-then-confirm matters more here than anywhere else in the game: an unlock costs
  `ULTIMATE_CLASS_UNLOCK_COST`, by far the largest single price a player ever pays, and it
  should never be one stray click away. The pane
  (`renderUltimateColumn`) opens with that move's own real
  battle-effect animation looping on its stage (`renderMoveDetailHeader`), overriding
  the plain per-class shape via `ULTIMATE_SHAPES` to the longer, multi-phase `playMeteor`/
  `playNova` sequences (below), coloured and captioned for the quasiparticle row currently
  picked in the column beside it (`scene.curieClassPreview`, falling back to the current tuning
  until a row is picked), and escalated to the player's real Feynman level for that move
  (`getMoveLevel`) -- a leveled Ultimate's preview genuinely runs its own full multi-phase
  cascade once per repeat, same as a real leveled cast (see "Attack effects" below). The pane's
  name text is `moveDisplayName` with the previewed class as `carrying` (level prefix folded
  in), not the bare `tunedMoveDisplayName`. Below that: the gold power line, then a status line -- "Not yet unlocked.
  `<quasiparticle>` costs `<cost>` qumatessence." if the move isn't in `unlockedMoves` yet,
  "Already carrying `<quasiparticle>`." on the tuned row, "It carries Phonon for now,
  since your crystal cannot host `<quasiparticle>`." on the Phonon row when the tuned class is one the
  current form cannot host, "`<quasiparticle>` is already yours.
  Carrying it again is free." on a paid-for one, or "`<quasiparticle>` costs `<cost>`
  qumatessence to unlock." -- naming what the *previewed* class
  costs: free if that class is already paid for on this move (registry/save
  `ultimateClassesUnlocked[moveId]`), else `ULTIMATE_CLASS_UNLOCK_COST` qumatessence. Her pricing
  is per class per move rather than Landau's single flat move purchase, so the status line reads
  off the previewed class rather than one cost for the whole move. Below it, the one button that
  spends: `Unlock <quasiparticle>` for a class not yet paid for on this move (dimmed if the
  player can't afford that class right now), or `Carry <quasiparticle>` for one already paid
  for, which is free. `pickUltimateClass` is what both run, and on a move's very first-ever class
  pick it also adds the move id to `unlockedMoves`. A move already carrying the previewed class
  offers no button, and neither does a Phonon not yet paid for that the move has reverted to,
  since it fights with it for free. " (current)" marks the class the move fights with in this
  form, so Phonon in that state, and marks nothing on a move not unlocked yet. The Farewell
  button in the corner is always present regardless of
  affordability, so a too-poor player is never left with nothing clickable and `dialogueActive`
  stuck true. In Superposition Mode every hostable class reads and behaves as already unlocked, same
  blanket-grant treatment every other guardian's gated content gets.
- Using an Ultimate move in battle opens `BattleScene.showUltimateQuestions` instead of
  `showAnalyticQuestion` -- up to three sequential question panels, same visual family as
  the Analytic question panel below, tagged `★★★` in the move menu instead of `★`, with
  its own "all three right or no hit" legend line. Landing a 3-for-3 hit plays a
  multi-phase "summon" animation dramatically longer than any other move's effect (see
  "Attack effects" below) rather than the shared windup/travel/impact beat every other
  move uses.
- **Worst-case layout budget.** This panel (and Landau's own above) carries more content than
  any other guardian panel -- a full-height animation stage plus an inline quasiparticle picker,
  below her own especially long intro quote -- so the vertical fit is verified against the actual
  worst case rather than assumed: a crystal that hosts five classes, so the left column's own
  entry list is at its longest, at the largest (`2x`) text-size preset. Measured there in English
  on a computer over every row, the panel's bottom lands at 453 of the canvas's 480, and at 469
  on the ultraquantum offers, whose button can have two lines. Landau's panel measures the same.
  Re-measure before adding anything to either column. Where the pane alone would pass 460, its
  stage is lower by as much (`drawPane`).

## Paginated candidate lists (`OverworldScene.renderPagedButtons`)

- Shared by every plain single-column candidate list that can outgrow one screen -- Anderson's
  second step (picking which move to learn from an already-chosen host) is its only caller.
  Superposition Mode is what makes this routine rather than a rare edge
  case: its candidate pool is every crystal/move in the game, commonly far more entries than the
  equivalent Story Mode list. Dresselhaus's transmute list, Majorana's browse-by-hybrid-result
  list, Anderson's own first (host-pick) step, Feynman's own move-leveling list,
  Noether's/Landau's/Skłodowska-Curie's own move lists, and Bloch's own destination table
  instead use the two-column list+detail layout ("List+detail panels" above) for the same reason -- its
  own left column paginates the same candidate-pool-can-outgrow-one-screen way, just via
  `renderListColumn` rather than this function.
- One button per row, same treatment as every other dialogue button, followed -- only
  once the list is longer than one page -- by a single shared row holding `◀ Prev`
  (left), a small blue-grey `Page N/M` label (centered, vertically centered against the
  buttons' own height), and `Next ▶` (right), rather than a button row with the page
  label on a separate line beneath it. Each button has room for `TURN_LABEL_W` (`160`), so that the arrow and its
  word stay on one line in every language, and the two arrows each dim to 35% alpha and go
  inert at the start/end of the list.
- The actual row count per page isn't a fixed number: each candidate's own label is
  measured for real at the current Settings-panel text-size preset (`ui/text.ts`'s
  `fontScale`) -- not assumed to be a single line -- and a page fills only as many rows as
  actually fit above the panel's own trailing Farewell button, since a long,
  multi-word label (a crystal name, or a guardian-shop label with a cost suffix) can
  word-wrap to two lines at a large preset while a short one stays on one. A fixed
  per-page cap risks overflowing a guardian's own panel at the *default* text-size preset
  (1.5x, not 1x) once Superposition Mode makes a long candidate list the common case rather
  than a rare one; sharing one row
  for Prev/Next/the page label (above) reclaims the vertical room a two-row layout spent
  on chrome rather than content, margin that matters most for a guardian whose avatar/
  intro text already leaves little slack at the largest preset. Packing itself runs
  twice: once assuming the whole list fits on a single page (no Prev/Next row needed at
  all), and only if that doesn't hold does a second pass reserve room for that row too --
  a short candidate list that genuinely fits together on one page shouldn't be split in
  two just because a reservation assumed controls it turns out not to need -- verified
  with no overflow at every font-scale preset via the headless-Chromium harness (see
  DEVELOPMENT.md's "Verifying UI changes" section).
- Anderson's second step (this function's own plain paginated list) also renders a "Never
  mind" cancel row to back out to the first (host-pick) step -- this shares one row with the
  panel's own Farewell button, which has its corner, rather than stacking as two separate rows, since this
  step already carries more chrome (avatar, intro, a second-step label, the candidate list
  itself) than any single-step panel does.

## Boss avatars (`OverworldScene.spawnBossSprite`, `art/boss.ts`)

- Every built world's rival, while still undefeated, stands in the throat of
  that world's forward pass and bars it, as a purely visual landmark. **It is
  sized to the aperture, not to the screen**: `BOSS_CRYSTAL_SIZE` is derived so
  that the golem's widest span (`BOSS_SILHOUETTE_HALF_WIDTH`) covers the
  throat's full walkable width, leaving no gap showing from the approach tile
  and staying fully visible from the tile in front. Projection scale cancels
  out of that ratio, so it holds at every distance. Scale is read against the
  opening -- a figure filling a narrow notch reads larger than a giant in an
  open field, and the narrowing carries the menace. Since
  the silhouette reaches `BOSS_SILHOUETTE_TOP`/`BOSS_SILHOUETTE_BOTTOM`
  (`1.6`/`1.16`, exported from `art/boss.ts`) multiples of that above and below
  its own center, the rendered golem stands over 2.5x that tall, dwarfing both a
  wild crystal (`22`) and the player's own on-map size (`34`) -- and
  rendered by `makeBossCrystal` rather than the shared `makeCrystal` every
  wild/rival crystal otherwise uses: a golem silhouette that literalizes each
  rival's own name (rivals 1-8 and World 9's per-type lookup, `WORLD_RIVALS`/
  `RIVAL_9_NAMES` in `data/materials.ts`, each name a real compound's
  *polycrystalline* form -- many grains in one body). Its build,
  bottom to top:
  - **One body of whole crystals.** `art/golem/body.ts` holds the giant every rival shares, and
    every part of it is a crystal as the rest of the game draws one: one crystal for a head, two
    big ones for the chest, arms hanging past the knees to fists larger than the head, short legs
    planted wide, free crystals standing out of the shoulders and the back. **It has no eyes, no
    face and no fingers.** `art/golem/solids.ts` has the habits of `art/crystals.ts` as solids, so
    that a grain can be turned any way and still show the right faces, and `art/golem/cut.ts`
    paints each one with what paints the crystals (`art/crystalPaint.ts`), the world's `rim` light
    included, with the reflection bands on the largest ones. No two neighbouring grains share their axes, which is what makes
    the body a polycrystal.
  - **The grains do not touch, and a dark field holds them together** (`art/golem/aura.ts`; a golem of the
    Ultraquantum edition is held by light instead, "The whirl" and what follows it below).
    A golem's own order is broken, so nothing of its own keeps its grains in place; what does is
    the Decoherence that broke it. The field is a near-black violet mass around the body with
    tongues going up from it, strands of violet light from piece to piece through the gaps, and
    violet light on the edges of the grains. It is the same for every material, since it is not
    the material's. It is dark and painted NORMAL, behind the body, with only a thin violet edge
    of light: a bright halo around a whole figure is the visual language of a benevolent
    guardian, and an additive one washes out over a daylight biome. It fades out above the
    ground, so that the contact shadow stays the darkest thing under the feet.
  - **What the material is shows in the crystals** (`art/golem/looks.ts`). The colour is the
    `Material`'s own; the substance adds the habit and how one grain differs from the next:
    silicon in octahedra, bright and dull; clouded quartz in flat columns, pointed where they
    grew free; bismuth telluride in rhombohedra, with a pale light of its own on every edge that
    never moves; manganese bismuth telluride in stacks of thick sheets, alternating in tone, one
    magnetization and the other; YBCO in black tetragonal blocks; iron in cubes of two tones,
    its domains; Herbertsmithite in green columns closed by a roof of triangles; ruthenium
    trichloride in brown stacks of loose sheets; World 9's roll in its compound's own habit
    (`RIVAL_9_VARIANTS`), put together roughly and with some of the small grains missing; The
    Adapted in dark grey shards. A form The Adapted takes has the compound's habit and its
    colour, with the same dark in it. A rival is recognized by its colour
    (`art/golem/atlas.ts`'s `lookOf`), which no other crystal has.
  - **The Adapted carries what it has learned.** The network of World 10 runs through its body in
    the player's own colour (`learned`): every edge of its crystals is a link and every corner a
    node, and in the gaps straight links by way of a few nodes stand where the other golems have
    strands (`paintNetworkLight`, `paintAuraNetwork`). Over a compound's form it is half as
    strong, so that the compound still shows. A fan of eight shards stands at its back, which no
    other golem has, so its outline alone says which fight this is.
  - **Ground staging**: a dark contact shadow under each foot inside a wide faint one. The
    darkest point on screen has to be the point the golem touches.
  - **Motion**: every piece drifts about its own place on its own clock, a little more the
    higher it is, and the feet never move. The dark swells slowly (2600ms) and wisps of it come
    loose and go up; two drawings of the strands take turns (900ms), so they never hold still;
    the light on the grains rises and falls for the whole body at once (1500ms), and on The
    Adapted it never goes low, since the network has to stay readable. Splinters hang
    in the field and four motes of light rise. All of it lives inside the returned container and
    never on it -- all three call sites already own the outer transform.
  - **Cost**: some fifty images on one texture, and a handful of draw calls a frame
    (`makeBossCrystal` lists what blends normally and what adds in as few runs as it can). The
    painting takes about a tenth of a second at a display scale of 2 and happens when a scene is
    built. The one golem that appears in the middle of a fight, a form of The Adapted, is asked
    for at the cast of the attack that sets it off and painted a few milliseconds a frame (`paintBossAhead`).
    The last few atlases are kept, so the map, the gate panel and the battle show the same
    picture. Nothing about the look may move into the frame loop.
  Name label in
  a bold, warning-toned pink-red (`#ff8f8f`), distinct from any guardian's own
  label color, and offset by `BOSS_SILHOUETTE_TOP` multiples of the size rather
  than a bare one, so it clears the head and the dark above it. Reuses the
  `WorldSprite` projection machinery, so it scrolls and fades with
  distance like everything else standing on the map -- it doesn't add its own
  click handler, the fight is still only reached by pressing at the pass mouth.
  It sets `WorldSprite.still` to opt out of that machinery's wander and bob:
  the golem stands on its own two feet, and its life comes from the pieces drifting
  inside it ("The contact rule" above). `makeBossCrystal`'s color and variant
  come from the boss `Material`'s own `color`/`variant`, and the color says which
  substance the body is made of, so
  World 9's boss -- the one rival with no fixed type, DESIGN.md §2 -- looks
  different depending on which `MaterialType` got rolled for that playthrough,
  same as every other world's boss reads off its own fixed type. Once that
  world's rival is beaten this avatar stops spawning, and the pass simply
  clearing is the whole of what "the way is open" looks like.

## Gates as passes (`OverworldScene.spawnGateSprites`, `art/passBoard.ts`)

`dev_notes/WORLDS.md` §4's "Gates as passes" is the spec. One grammar throughout:
**a palette seen through an opening is where you are going.** A gate is not an
object standing on a tile -- it is the corridor narrowing into a pass, which is
permanent geography and stays once the rival is beaten. Both ends of every
world are shaped, since world N's start is world N-1's exit.

- **Two objects, two duties.** The **board** is scenery: world-space,
  depth-scaled, its name painted *into* the sprite (a `Text` inside the
  container, not a `WorldSprite.label`) so it resolves into a caption only on
  approach and is unreadably small from far off. That is what keeps it a
  signpost rather than an interface element, and what stops it competing with
  the horizon reveal -- the horizon resolves first, the name later. The
  **prompt** is interface: HUD, centred low on screen, obeying every text-size
  preset, and it is what carries the choice.
- **Scenery never spawns in.** A board is present from the moment its pass is,
  at whatever size distance gives it. What arrives at the threshold is
  *interactivity*, not the object.
- **A board is planted, not alive.** Its two posts stand on the ground of the road, each in a small
  shadow, since the sea, a canyon or lava can lie right beside it. The one of the forward pass stands
  on the edge of the throat (`PASS_BOARD_LANE`), so the middle of the way stays free and the plate of the prompt
  does not cover its posts. `WorldSprite.still` suppresses the
  wander/bob a loose hovering crystal carries; a signboard nailed to two posts
  that drifts around its tile reads as a prop. (The rival's golem is planted
  too, for a different reason -- "The contact rule" above.)
- **Approach, read, press.** Both gate states share one interaction. A prompt
  appears a tile out and the keypress commits -- challenging the guard while
  the gate is shut, crossing once it is open. **Arrival alone never transitions
  or starts a fight**: a pass is the most interesting object in a world and
  players walk into it to look. Clicking the prompt does what the key does,
  and the prompt is interactive exactly while it is on screen, so the
  affordance and the hit area are the same object.
- **The way forward is the first thing that one sees.** On arrival in a world no
  plate offers to go back. The way back has its board and its road, and its plate
  comes when the player turns around: the last press up or down was the one toward
  the exit, on the arrow keys or on the arrows of a touchscreen, also in World 1,
  where there is no ground behind the first tile. A step forward takes it away.
- **Shut** -- the rival fills the throat and the throat row cannot be walked
  onto. The repeated road runs on under the guard: the way to the next world is visible before
  it is walkable, and the body standing on it is what says it is not. Nothing else marks the
  state: a body in the way is a plainer statement than any weather over the gap. The next
  world's land and sky stand on the horizon behind it, and the ground at its feet is already
  half the next world's ("The horizon" and "Overworld path" above).
- **Open** -- the pass clears, the light of the next world stands where the road
  runs out, one soft glow in the colour of that world's low sky. It has no edge and is never darker than
  the air behind it, since a shape with sides there reads as a tower. It comes up only over the last
  twelve rows, and a board names the destination.
- **The backward exit is a pass with a board and no guard**, carrying no state
  -- the way back is open from the moment the player arrives, having walked in
  through it. **World 1's carries nothing at all**: it leads to the Lab, which
  is not a place, so there is no world there for a board to name, and it is the
  one boundary that never narrows into a pass. Only a crystal, a guardian and a
  cloud of qumatessence hover over the ground in this game, so a structure
  floating at the world's edge would read as a misplaced creature rather than as a way
  out. The prompt the approach raises is what says the Lab is back there, and
  the asymmetry is the ontology made visible -- by an absence, which is the
  honest shape for a way out of the world. **World 10 gets no forward board** --
  the grammar means "another world lies beyond", and the finale's meaning is
  that there is not one.
- A board wears the same lavender (`STORY_LAVENDER`/`#d9a5ff`) the story beat
  and the world-entry lore screen wear: the colour of connective tissue between
  worlds.

## On-screen walking arrows (`scenes/overworld/touchControls.ts`)

- Interface, not scenery, in the same sense the Lab hint and the pass prompt are: fixed at the
  bottom-left corner of the screen, drawn over the world at depth `60` (under the dialogue
  panels' `100`), and untouched by the camera the world is projected through. Present only when
  the Settings station's Touch Controls row resolves to on, and hidden outright for as long as a
  dialogue panel is open.
- Four square plates in a cross, `62` on a side with a `4` gap, each a black wash (alpha `0.45`,
  `0.72` while held) the world still reads through, stroked in the reference blue-grey
  (`0x8fa0c9`) and carrying a single blue-grey triangle pointing the way that plate walks. The
  wash matches what the Lab hint and the pass prompt already put over the world; the brightening
  under a finger is what makes a held arrow visibly held.
- `62` is a finger, not a guess: the canvas is letterboxed to roughly `0.8` on a phone held in
  landscape, which puts the plate at about 50 real pixels. Anything much smaller stops being
  reliably hittable, so the plate size is a floor rather than a taste.
- The corner belongs to the arrows, and the opposite one to the free thumb: the Lab hint there
  grows its own padding to finger size and says "Tap here for the Lab", and while the arrows are
  up the pass and guardian prompts stand on top of it, to the right of the player's crystal.
- The plate under the thumb is the one that is held: a thumb that slides from one arrow onto
  another turns the walk, and one that slides off all four stops it. With two fingers on the
  arrows both plates are lit, the one pressed last says the way, and the other takes over when
  that finger lifts.

## On a phone and a tablet

- **The game works on a computer, on a phone and on a tablet.** Locked by the owner on
  2026-12-28: "lock that game should work in computer, phone and tablet".
- **The whole game works well on a smartphone, menus included.** Locked by the owner on
  2026-12-26: "manus should also work well in a smartphobe (the whole game should, lock it)".
  The reference is a phone held sideways, `844x390` CSS pixels, where the canvas is shown at
  about `0.8` of its size and the text starts at Large. It holds for every new screen, panel
  and prompt, and `npm run component-check`'s `phone:` tests are its measure.
- **What is pressed is as tall as a finger needs.** On a handheld (`isHandheldDevice()`) a
  button, a row, a tab or a value plate is at least `TAP` (`42`) canvas pixels tall, about 34 on the
  phone's own scale (`ui/touch.ts`'s `fingerHeight`/`forFinger`). A list then shows fewer rows a
  page, and a page of battle moves holds two instead of three. In a world this holds for the way to the
  Lab and for every offer, also at the small text sizes.
- **A touch beside a button takes it.** On any touchscreen a touch that meets nothing takes the
  nearest target within a finger's reach (`installFingerReach`), never one behind the open
  panel.
- **No line is set below `NOTE_PX` (`15`) in a panel there**, whatever cap its panel gives it
  (`notePx`), and never above the size the player's own preset asks for.
- **Nothing asks for a key or a hover.** A hint that names a key names the tap instead, and what
  a hover shows is also written where a tap leads.
- **The game is played sideways.** An upright phone shows only "Turn your phone sideways to
  play." (`index.html`'s `#turn`), and full screen locks the landscape where the browser allows
  it. A tablet is played either way up.
- **Full screen is a button on the screen** (`index.html`'s `#fullscreen`,
  `ui/fullscreen.ts`), on a phone or a tablet with the browser around the game. It is a button of
  the page, `44x44` CSS pixels, four light blue corners (`#9fe0ff`) on a dark plate, in the top right
  corner: in the black strip beside the picture on a phone, in the one above it on a tablet, and over
  the picture's own corner on a screen of its shape. So no scene and no panel puts a
  button into the last `60` canvas pixels of that corner, and the balance over a guardian's panel
  keeps out of the last `64` (`fullscreenCorner`). A press on the button, on its note or on the
  sheet of an upright phone stays there and never reaches the game under it (`keepPresses`). On
  an upright phone the button stands under the text that asks for the turn, since there it turns
  the game by itself where the browser can.

## The between-worlds story beat (`OverworldScene.showStoryBeat`)

- One paragraph of `data/story.ts`'s `STORY_BEATS` on a single panel, under the picture of that
  world's release ("Story plates" below), shown once per save after a world's rival falls: over
  the fade of the pass as it is first crossed, or, for a player who left by the Lab instead, over
  the next world on its first entry, ahead of that world's lore. A world with no beat of its own,
  a beat already told, and every world with the Settings station's Story Screens row off
  ("Settings station" below), falls straight through. `560` wide, height sized to the content (20px padding,
  the `440x104` plate, a 12px gap, the beat wrapped to 500px, an 18px gap, the "Onward" button,
  20px padding) and centered on the canvas with the top clamped to a 16px margin, rather than a
  fixed box the text is trusted to fit. Its title is
  lavender (`0xd9a5ff`), the color shared with the world-entry lore screen and with the boards and
  door out in the worlds for "connective tissue between worlds." Body and button font are capped at `Math.min(fontScale(this), 1.5)`,
  the same cap the lore screen's prose uses, which gives a `20`px body at "Normal" and "Large";
  the longest beat then fills the canvas from `y = 28` to `452`. The body also runs through the
  shrink-only `fitProseToBudget`, so a beat written longer gives up font size before the panel
  leaves the canvas.

## The world-entry lore screen (`OverworldScene.showWorldLore`/`renderWorldLorePage`)

- The first time a save enters a world, before the player can otherwise interact with
  it (right after `recordVisit` in `create()`, ahead of the goal/middle auto-dialogues
  and the `'controls'` tutorial tip if more than one is due on the same entry -- it's
  the more establishing content), a two-page history panel plays from
  `data/worldLore.ts`'s `WORLD_LORE`, gated by `hasSeenWorldLore`/`markWorldLoreSeen`
  against its own `worldLoreSeen` save field. With the Settings station's Story Screens row
  off ("Settings station" below), that entry point marks `worldLoreSeen` and hands straight
  to whatever it was gating, so the Lab's Story station unmasks this world's chapters on the
  same schedule and keeps the text. Same panel frame
  as every other overworld dialogue, near-full-canvas width (`CANVAS_W - 40`). Heading is the world's name (`WORLD_NAMES`); each screen is laid out
  top-down (title, then the chapter's picture, then body, then a button) with
  the panel's background sized to the real content height afterward, the same idiom
  `renderTutorialTipPopup` uses. The title and body font sizes are capped at
  `Math.min(fontScale(this), 1.5)` rather than scaling all the way to the Settings
  panel's 2x "Large" preset -- the same fixed-budget problem `BattleScene.drawMoveMenu`'s
  own `chromeScale`/`headerScale` caps solve.
- **One screen per chapter, each under its picture.** `data/worldLore.ts`'s
  `worldLoreScreens` turns the two authored pages into the screens that play: the history under
  the `<world>-history` plate, then the Decoherence's attack under `<world>-decoherence`. World
  10's second page is two chapters and plays as two screens, split at the middle of its
  paragraphs, the reveal under `10-decoherence` and the record under `10-record`. They are the
  same chapters, texts and pictures the Lab's Story station lists ("Story plates" below). Every
  screen but the last reads "Next ▶"; the last reads "Onward," which marks the world seen,
  persists, and closes the dialogue.
- A screen is still never trusted to fit. `renderWorldLorePage` takes a paragraph list and the
  plate's id, measures its own continue button first so the fit budget uses the button's real
  height, and hands the paragraphs to `ui/text.ts`'s `fitProseToBudget` against `CANVAS_H`
  minus the title, the plate, the button and a 16px bottom margin; whatever is left over
  continues on a further screen under the same picture, so a break only ever falls on a
  paragraph boundary. A single paragraph taller than its room has no break left to take, and
  falls back to that helper's floor-`9`px shrink. With the current `WORLD_LORE` copy every
  chapter plays as a single screen at every preset and either Text Length, with a `17`px body
  at "Normal" and "Large" and the longest panel ending at `y = 391` of `480`.

## The rival gate (`OverworldScene.showRivalEncounter`/`renderRivalTauntPage`)

- Triggered by the confirm keypress at a shut pass's mouth (`confirmGate`), not
  automatically on reaching the goal and not from any guardian's own panel -- so the player
  can walk past the goal to shop with Noether or any other guardian before ever facing the
  fight they're being gated on. Same 600-wide panel treatment as a wild encounter (centered
  crystal, italic line beneath), but stroked in red (`0xff6666`) instead of blue-grey or
  gold. The taunt is two pages, chained the same destroy-and-rebuild way the world-entry
  lore screen above is: `data/worldLore.ts`'s `RIVAL_TAUNTS` supplies `part1` (rendered with
  a "Next ▶" button) and `part2` (rendered with "Battle!" and "Not yet" side by side, the
  second of which closes the panel and leaves the pass shut); a world with no `RIVAL_TAUNTS` entry
  falls back to a single generic line instead. With Story Screens off the confirm goes
  straight into the fight, as the press on the prompt that names the golem asked for, and the story log unmasks that world's chapter on the win
  itself. The boss crystal is redrawn on both pages
  (`art/boss.ts`'s `makeBossCrystal`, at whatever height the page has left over once the
  button and taunt are placed, clamped between `MIN_BOSS_SIZE` and `OverworldScene.ts`'s own
  aperture-derived `BOSS_CRYSTAL_SIZE`), the same golem silhouette the rival renders as standing at the goal tile
  (`spawnBossSprite`) and as the battle opponent (`scenes/BattleScene.ts`'s own
  `BOSS_CRYSTAL_SIZE`) -- not the plain faceted `makeCrystal` an ordinary wild encounter uses,
  so the rival never reverts to looking like an ordinary crystal just because this dialogue is
  open. Both the headroom above the crystal and the gap down to the taunt text come off
  `art/boss.ts`'s exported `BOSS_SILHOUETTE_TOP`/`BOSS_SILHOUETTE_BOTTOM` rather than a bare
  `BOSS_CRYSTAL_SIZE`, since the golem is taller than it is wide and asymmetric about its own
  center -- so the dark over its head clears the panel's top border and the contact shadow under its feet
  clears the first line of text. It stands still on the page, as it does everywhere else
  ("The contact rule"). The taunt text's own font size is capped the same way
  the world-entry lore screen's is, for the same reason (worlds 9/10's longer taunts would
  otherwise overflow the canvas at the Settings panel's 2x preset). Losing doesn't set anything
  back except the token stake (see Stakes in DESIGN.md §4): the pass is still shut, its guard
  still standing in it, and the prompt still offers the challenge to retry.
- **World 10 goes on in the arena** (`scenes/battle/meeting.ts`, and the last fight of the edition too). Its page has
  "Step closer" and "Not yet". The fade opens on the dark arena, where the opponent forms in 1.9 s out of its own
  light, with nothing of the HUD and no score. A panel `720` wide at the foot of the screen has the name, one line of at most three rows, the reply
  as the primary button, and "Skip" at the right except in the last line. The camera goes from `1.1` to `1.62` and the
  light behind the opponent grows, line by line. After the last reply a ring opens, the score begins and the camera falls back in
  0.95 s, with the bars coming in on the way. No text of the panel is below 14 px on a phone.
- The gate carries no story plate, alone among the story screens. Its picture is the golem
  itself, standing on the page as it stands in the pass and in the fight, and the pass plate
  paints that same golem: both on one screen would be the same body twice.

## Battle backdrop (`BattleScene.drawBackground`, `scenes/battle/arenaLand.ts`)

- **A fight takes place where it started.** The arena is the real place on the map, drawn by the
  overworld's own renderer: the same ground with its heights and banks, the same trees, rocks and
  water, the same landmarks on the horizon at the distance they have from there, and near a
  pass the next world's land. It is not a set that resembles the world. The scene is handed the map
  and the tile the player stood on (`ArenaPlace`); a fight that did not start on a map gets a place
  in the middle of one of the world's own (`somePlace`).
- **The land has its real scale.** The map one walks on is a small model of the land. In a fight the land about
  the player is larger, by the factor of the world size in `ARENA_ZOOM` (`battle/arenaZoom.ts`): 2.6 on
  Nano, 2 on Meso and 1.5 on Macro. The smaller the world, the more land each of its tiles stands for.
  That table is the only place where the factors are. Trees, rocks, water and the steps
  of the ground grow with it, and all are drawn at that size, so they stay sharp. The horizon and
  the landmarks do not grow, and the crystals, the golems and the interface keep their sizes. The Lab's own land
  has the scale of the road, and so has the level land of the Canvas renderer.
- **The air has the scale of the land.** A tile that is twice as long has twice the air over it,
  counted from the eye (`airWay`), so each line of the screen has the air it has on the road. The land
  behind the two fighters stays soft, and both read against it. `npm run greyscale-check` holds this in
  all ten worlds.
- **Nothing stands before a fighter.** A tree or a palm that would cover one of the two, a plate or a golem is left out
  (`bare`). The ground under the two is level and goes over into the hills around within three tiles.
- **The camera stands a little nearer** than on the road. The overworld's frame lies on the arena
  `ARENA_SCALE = 1.46` times larger, with its skyline at `ARENA_HORIZON_Y = 100`, which covers all
  that the pulled-back camera sees.
- **A clearing holds the two crystals.** Where the land is larger, the road is first made narrower by the same
  factor, so that what lies beside it is in view (`narrow`). Then it is widened from in front of the frame past the
  player's ground to the opponent's, with an outline that winds and is the same each time at one
  place. A small pit that reaches into it is closed whole, and so is the tip of a bay it cuts off. So both crystals stand on walkable ground
  wherever the fight is, and a crystal's shadow lies on the floor it hovers over. Beside a pass the
  opponent stands in the pass, with the next world behind it.
- **One fight, one state.** In the Mean Fields the clearing takes away the wood between the two
  branches, so its whole floor carries one of them: the branch the player stands in, or the nearest
  one (`oneState`). The two colours never meet, since they are the two states one symmetry breaks
  into, and the colour grows out of the field along the road as it does on the map.
- **The floor is a little darker than the road** (`FLOOR_PULL = 0.24` toward the land beside it).
  A road much paler than its land is the loudest thing in the picture, louder than the crystals and
  their plates.
- Layers, back to front: the world's painted sky, with its sun between the turn row and the
  opponent's plate and, in the late worlds, the star network; the next world's sky as far as it has come;
  the far country with the landmarks and the mist; past the two shores the sea with what stands in it; the land
  and what stands on it. All of it is drawn once per battle and baked into one texture (`art/bake.ts`), so a frame
  pays for one image. Live above it are two wide, faint banks of haze drifting along the horizon
  (21 s and 26 s), the frame shade and the
  soft shadow under each crystal, dark under the point it hovers over and gone at its edge.
- **Freezing.** Every animated material and the star network are handed one fixed clock
  (`FROZEN_NOW`) rather than whatever millisecond the battle happened to start on.
- **What keeps it legible.** The gate is `npm run greyscale-check`, which squints at the arena
  at an 8x downscale, where fine grain averages away and only large-scale value breaks compete
  with the crystals. So detail is fine and close in value to what it sits on, and contrast is
  paid out through the air, which costs it at exactly the distances the crystals are not at.
- **Painted past the field's edges.** The arena is painted `OVERSCAN_X`/`OVERSCAN_Y` (190/110)
  past the field on every side, so the camera pulled back for an Ultimate (`ARENA_ZOOM_OUT`,
  "Attack effects" below), or held pulled back for the finale's third stage
  (`QUANTUM_ARENA_ZOOM`, "Boss opponent in battle" below), looks at sky and land rather than at the
  canvas edge. The map goes on to the right by as much as the clearing needs.

## Boss opponent in battle (`scenes/BattleScene.ts`)

- A rival fight's opponent renders with `art/boss.ts`'s `makeBossCrystal` at
  `BOSS_CRYSTAL_SIZE = 64` -- bigger than an ordinary wild encounter's plain
  `makeCrystal` at `WILD_CRYSTAL_SIZE = 50` -- positioned at `BOSS_OPPONENT_POS`
  (`{ x: 644, y: 184 }`, shifted left and down from the wild encounter's
  `OPPONENT_POS` of `{ x: 674, y: 162 }`) so the golem's silhouette (which reaches
  well past the bare `BOSS_CRYSTAL_SIZE` footprint -- `BOSS_SILHOUETTE_TOP`/
  `BOSS_SILHOUETTE_BOTTOM` multiples of it above and below that anchor) sits
  comfortably inside the field.
- **A rival's anchor is a ground reference, not a body centre** ("The contact
  rule" above). The arena floor at a combatant's spot is `GROUND_DROP` below its
  anchor -- the line the painted floor shadow and every ground-anchored attack
  effect already land on -- so the golem is built with `footDrop: SHADOW_DROP`
  and its art rides `BOSS_GROUND_LIFT` higher inside its own container to put
  its feet exactly there. `BOSS_OPPONENT_POS` is chosen so that the golem still
  lands where the composition wants it, one shadow under one pair of feet. It is
  also the one combatant that never gets `bobCrystal`'s idle lift: a gem hovers,
  a golem stands.
- Every layout bound that has to clear the golem is **derived from measured
  offsets rather than hand-tuned literals** (`scenes/battle/hud.ts`'s
  `BOSS_HEAD_RISE = 113`/`BOSS_FOOT_DROP = 57`, and `WILD_HEAD_RISE = 45`/
  `PLAYER_HEAD_RISE = 57` for the other two crystals): how far each crystal's
  actually-painted art reaches above and below its own anchor point, measured
  from a live headless-Chromium render by hiding every other object in the
  scene, putting a flat mid-grey behind it (so a dark contact shadow counts as
  painted as much as a bright rim does) and scanning several seconds of frames
  for any pixel that differs from it, so the full idle extent is included. The
  golem's pair is that of its crystals and its shadow; the dark field goes some
  12 px further up, behind the banner. At its current anchor the crystals reach
  71-241 vertically and 567-721 horizontally (the fan of The Adapted 555-733), below the boss banner on the top rail ("Battle
  HUD frame and nameplates" below), and the move menu's own ceiling (`MENU_MIN_TOP`, below) is
  `BOSS_OPPONENT_POS.y + BOSS_FOOT_DROP + 7`, so moving the boss can never
  silently leave the menu overlapping it.
- **The finale's two later forms** stand at the same anchor with the same
  `footDrop`, each in its own builder file, and each has its own measured pair
  in `hud.ts` that `BattleScene.opponentExtent` hands to the aura:
  `art/modelOfYou.ts`'s `makeModelOfYou` (`MODEL_HEAD_RISE = 97`/`MODEL_FOOT_DROP
  = 60`) is the Devouring Mirror's reflection righted -- the network drawn by
  `consuming.ts`'s `drawNetDisc`, clipped by a geometry mask to the player's own
  habit from `drawCrystalSilhouette`, over that crystal itself with its light gone
  out (its facets under a dark fill; a fusion has the fill alone; the network of three bodies follows
  their outlines, `fusedGround`, because they reach past its disc) and a dark contact
  shadow, still and unbobbed (a record does not move). The dark field that held the
  golem's shards stands around it (`art/darkCloud.ts`'s `makeDarkCloud`), above the
  ground, so that the contact shadow stays the darkest thing under it. The mask
  source is never on the display list, so it is placed in world space from the
  anchor the caller passes and reclaimed on the container's DESTROY.
  `art/quantumAdapted.ts`'s `makeQuantumAdapted` is built at three times the
  golem's size (`BattleScene`'s `QUANTUM_SIZE_SCALE`) and the arena is held pulled back to
  `QUANTUM_ARENA_ZOOM = 0.7` for the whole stage -- just above
  `ARENA_ZOOM_FLOOR`, the zoom at which the painted overscan still covers the
  viewport -- with the player's own crystal small beneath it, the David-and-Goliath
  frame the last stage wants. It is a network and not a body: dense and bright at its heart
  (`HEART_RX`/`HEART_RY`, which is what `SMOKE_HEAD_RISE = 180`/`SMOKE_FOOT_DROP = 56`
  measure), thinner outward, with no edge anywhere. A dark cloud in the round's compound
  (`makeDarkCloud`) stands behind the heart, with thin lit gas and sparse sparks (ADD) in front.
- **The last form blends into the world and the world stays.** `art/quantumReach.ts`'s
  `makeQuantumReach` carries the network on into the arena: World 10's own stars at full
  light, a network lying on the floor in the floor's perspective with a dark bed under each
  link, ties from the heart to both, and lights that run from around the player into the heart.
  It lies directly above the baked backdrop, so the haze, the floor shadows and both crystals
  are over it. Nothing veils the arena: only the corners are darker and a few puffs of smoke
  stand at the edges, and the sky, the horizon and the floor of the Devouring Mirror are seen
  through all of it.
  The HUD camera is split off as for an Ultimate and kept; the player's nameplate is
  laid out through `BattleScene.hudPoint` (the arena point's place on the HUD
  at the rest zoom, since the main camera zooms about the field's centre), the
  boss banner stays on the top rail at any zoom, and
  an Ultimate cast in that stage pulls back no further than the floor. It
  hovers, so it has no contact shadow. Cloud, gas, sparks and reach are retinted together per
  round through `retintQuantumAdapted`. Counts are capped (the cloud's `count`, `GAS_ALIVE`,
  `SPARKS_ALIVE`), and the additive layers stay dim so the player's own crystal
  keeps the highest contrast on screen. **Emitters go last in the container:**
  under Phaser 3.90's WebGL renderer a particle emitter inside a container draws
  only when nothing follows it in that container's list, so what stands behind the
  network, the dark smoke, is made of plain images instead of an emitter.
- Same look the boss already has standing at its world's goal tile in the
  overworld (`OverworldScene.spawnBossSprite`), carried into the fight itself
  rather than switching to the plain crystal look every wild battle uses.
  Attack effects follow the boss crystal itself rather than any fixed coordinate
  (`playAttackEffect`'s `from`/`to` are live anchors, "Attack effects" below), so
  bolts/rings/bursts travel to and from wherever it actually is, at whichever of
  the two positions that fight placed it.

## Battle HUD frame and nameplates (`scenes/battle/hud.ts`)

- The battle screen splits into **two classes of element, and that split is what
  makes it read as one composition**: a combatant's own readouts travel with the
  combatant, and everything else is seated on a shared margin frame. The frame is
  one set of rails (`LEFT_RAIL = 16`, `RIGHT_RAIL = 838`, `TOP_RAIL = 10`,
  `BOTTOM_RAIL = 464`) that the turn-order widget, the move menu, the combat
  log and a rival's boss banner all sit on, rather than each corner carrying its
  own margin.
- **Nameplates.** The player and every wild get the same floating name-over-bar
  plate (`drawNameplate`), never a screen-corner HP row: a bottom-anchored stack of
  the optional quiz-result note, the name, the HP bar and the status pill, whose bottom edge sits `8`px above that crystal's own painted
  head (its `*_HEAD_RISE` above), clamped so a tall stack rides down onto the top
  rail instead of running off the field. The name and bar sit on a framed
  chip (`addPanelFrame`, corner radius `12`) sized to the name it actually holds (floored at the bar's own
  width, capped by the rails), so a short name gets a small plate rather than
  every plate stretching into a banner. The name shrinks in whole-px steps
  (floor `9`) when the head above it leaves too little room or one of its words is wider than the
  plate, so no word is cut in the middle. HP bars are
  `140x10` with a dark stroked track behind a `134x6` fill, so a bar at full
  health still reads as a gauge.
- **A bar moves the way it was hit** (`makeGauge`). The fill runs to its new value in `200` ms,
  and the part that was lost stays pale for `320` ms before it runs out after it, so the size of a
  hit is seen on the bar and not only its result. A gain slides up whole. The number itself
  rises from the struck crystal (`BattleScene.popNumber`), larger for a critical, a mismatch, a right
  Analytic answer or an Ultimate, green for recovered health. It keeps its size on the screen wherever the
  camera of the arena goes, and stands twice as long over the light of an ultraquantum strike. On such a strong hit the scene's tweens also stand still for
  `HIT_HOLD_MS` (60 ms), just long enough to be felt.
- **A rival carries a boss banner instead** (`drawBossBar`), the one combatant
  readout seated on the frame: a boss's bar is the stake of the whole fight
  rather than a label on a body, and a bar the width of the screen is what makes
  it read that way. One chip on the top rail, running from `14`px past the turn
  row's last ring to `RIGHT_RAIL`, framed
  in the rival's red (`BOSS_RED`, `#ff8f8f`, the same red its name has over the
  golem at the goal and in the map menu). Inside it, the name in that red, bold,
  left-aligned, at `15`px times the text-size preset (capped at `1.5`, as the
  plates are) and shrunk in whole-px steps to stay on one line; the longest
  rival names shrink at the larger presets. The name keeps its own case, since
  a formula in it (Bi₂Te₃) is notation. Under the name, a `22`px dark stroked
  track across the chip's full inner width, with a `16`px red fill
  (`0xe53935`) inset `3`px on every side, a lighter band (`0xff6b6b` at `0.6`)
  over the fill's top third so the bar reads as a lit gauge, and thin dark marks
  at each quarter so a hit on a bar this long still shows how much it took.
  Under the chip, the status pill sits at the left edge. The banner is top-anchored, so a pill
  appearing mid-fight moves nothing and no room is reserved for one. Every
  rival form gets it, the finale's three stages included, so the tallest of
  them never needs room above its head for a plate.
- Both builders hand back the same `Nameplate`: its `setHp` owns the fill's
  width, and because the name and the chip are fitted to each other and the
  bar sits under the name's measured height, it is a one-shot layout: a side
  that reshapes mid-battle (World 10's Adapted) rebuilds it whole via the
  `destroy()` it hands back rather than patching the old one in place.
- **Gold means "the player."** The player's plate is framed in gold
  (`GOLD_ACCENT`), a wild's dim blue-grey (`REFERENCE_BLUE_GREY`) and a rival's
  banner its red --
  the same code the turn-order rings and the move menu's own gold chrome
  already use, carried across every piece of chrome so a glance at any of it
  says whose it is.
- Room for the Kondo status pill is reserved in the stack only for a side that
  can actually cast one (the player, when the battle's move list carries a Kondo
  move; no wild ever does). Reserved rather than measured live because the plate
  is bottom-anchored -- an unreserved pill appearing mid-fight would shove the
  name and bar upward on the turn it lands.
- **Ground shadows and ground-anchored effects share one offset.** Each
  crystal's shadow ellipse is drawn `SHADOW_DROP` below its own anchor, which
  *is* `art/attackShapes.ts`'s `GROUND_DROP` (imported, not a copy), so the
  floor a meteor's rune or an impact shockwave lands on and the floor the
  crystal visibly stands on are the same line by construction, at whichever
  position a fight placed either crystal.

## Battle status effects (`scenes/BattleScene.ts`)

- **The answer to the question before a fight sets the crystal on fire for the whole of it**
  (`art/answerAuras.ts`, `addAnswerAura`). After a right answer the fire is gold and burns
  upward, after a wrong one it is purple, the Decoherence's own colour, and burns downward. Colour
  and direction say the same thing twice. The fire is thin: translucent tongues with gaps between
  them, through which one sees the ground, a faint light around it, and a few sparks that go the
  way the fire goes. It is painted and not only added light, so that the gold shows on a bright
  meadow. It lies behind the crystal, which stays what one looks at, and ends about where the
  nameplate above and the message box below begin; since the middle of it goes behind them, it
  has tongues at the sides as well. It hangs in the crystal's container and moves with its idle
  bob.
- Kondo's five self-buff clouds (DESIGN.md §4) present as two pieces for as long
  as a cloud is active. The bookkeeping is a plain text pill (`playerStatusLabel`/
  `opponentStatusLabel`) sitting as the next row down that side's own floating nameplate,
  or at the left under a rival's boss banner (see "Battle HUD frame and nameplates"
  above), reading `"<Cloud> (<turns left>)"`
  (e.g. `"Spin Screening (3)"`) in Kondo's own rust-orange
  (`#ff8f6a`, matching his guardian label and the `'screening'` attack-effect
  color below) over the
  readout plate (`HUD_PLATE`). Empty (no active buff) by default on both sides -- the pill only ever
  reads as chrome that appears when relevant, not a permanent fixture of the HP-bar area.
  The cloud itself is a persistent aura (`art/screeningAuras.ts`, driven by
  `BattleScene.syncScreeningAura` off `setStatus`) wrapped around the carrying crystal for
  the buff's whole duration, on either side -- mounted inside the crystal's own container
  behind its body so idle bob and hit squash carry it for free, fading in under the cast's
  ring pulse and fading out on expiry or on replacement by another cloud. All five
  auras stay in the same rust-orange family (the pill's label is what names the cloud)
  and are told apart by silhouette, each drawing its cloud's physics:
  **Spin Screening** extends `art/kondo.ts`'s avatar-cloud vocabulary -- two
  counter-rotating shells of open conduction-electron arcs, each trailing a mote -- plus a
  still ring of small downward spin arrows: the orbital motion circulates while the
  cloud's spins stay pinned antialigned against the moment they screen (the Kondo
  singlet). **Charge Screening** is a static Thomas-Fermi profile that only breathes --
  piled-up glow densest at the center, ringed by faint closed Friedel rings decaying
  outward; nothing circulates. **Symmetry Cloud** is the restored order-parameter
  manifold: one ring crossed by evenly spaced radial ticks in slow uniform rotation --
  every orientation visited, none preferred. **Restoring Cloud** is the conduction sea
  settling back into a Fermi liquid around the singlet: one still, sharp circle (the Fermi
  surface, crisp again) with three staggered ripples that leave it and converge onto the
  crystal, fading out just short of its body -- a scattered wave run backward, the sea
  calming rather than being stirred. **Anomalous Cloud** is a quantum critical point, where
  fluctuations have no characteristic size: short arcs on four geometrically spaced shells
  (each 1.2x the last), every arc's length and line weight in proportion to its shell so the
  pattern looks the same at every scale, each flickering in and out on its own clock and
  coming back at a fresh orientation -- patches of order forming and dissolving at every
  scale at once. Each aura's bright structure stays at or
  under its crystal's own measured painted extent (sized off hud.ts's
  `*_HEAD_RISE`/`BOSS_FOOT_DROP` offsets; a rival's is centered on its body's
  measured midpoint and spans head to feet, since its anchor is a ground reference), so a
  nameplate stack above never sits inside it, and additive alphas are kept low so every silhouette survives the
  greyscale squint test.
- **No plate names the passives**, a ruling of the owner. They are on for the whole fight, so the field is kept
  free of a text that never changes. The Lab's Abilities station lists them.
- Each active passive gets a **ground halo**, light on the floor round the shadow the
  player's crystal stands on (`art/passiveHalos.ts`'s `addPassiveHalos(scene, container, x, y, ids,
  rx, ry, { alpha, still, shadow })`), never for the opponent, since no wild or rival ever has an
  active passive. It lies on the ground and is not wrapped around the crystal, and it is calmer
  than the fire of a right answer (`art/answerAuras.ts`), which is a temporary bonus, since a
  passive is an always-on trait. The halos are painted with soft gradients, foreshortened with the
  ground, over one violet shade that keeps them visible on the palest floor and on the darkest.
  What stands still is one painting and what breathes, on a slow 2.8s pulse, is a second one over
  it. Each of the five shows its own physics: **Diffraction Shadow** (`fractionalGuard`) is three
  rings made of spots, the pattern of a powder with few grains, a few of them glimmering;
  **Satellite Reflection** (`anyonEcho`) is a thin main ring with a brighter arc at equal distances
  on either side, the pair of satellites a modulated crystal shows beside its main peak;
  **Amorphous Halo** (`edgeCurrent`) is a broad diffuse ring with a fainter one beyond and no
  sharp line, the diffraction pattern of a solid without long-range order; **Last Scattering**
  (`lastScattering`) is a bright ring followed by thinner ones that fade by the same factor from
  each to the next (Beer-Lambert attenuation, which never reaches zero), with a glint at the front
  for the light that always gets through; **Full Reflection** (`fullReflection`) is a polished
  floor with a bright rim, on which a beam comes down at a grazing angle and leaves at the same
  one, with a glint where it meets the mirror. All five stay within Franklin's own
  lavender/purple family and never gold, so they can't be confused with the gold
  fire if both happen to be on screen at once (a passive can be active during a boosted turn).
  In a world the player's crystal wears the same halos on the ground under it
  (`OverworldScene.drawPlayerGround`), around an ellipse wider than its shadow (`PLAYER_HALO`).
  There they stand still, in one image with the shadow, so they cost a walking frame nothing.
  The same builder previews each halo in Franklin's own panel (see "Franklin in the overworld"
  above) at reduced alpha unless the passive shown is really active. A Full Reflection that
  fires in battle adds one more beat of its own, `BattleScene.reflectFlash`: a pale-lavender
  additive ring bursting outward from the reflecting crystal and fading over 300ms, played at
  the defender while the impact squash and camera shake land on the attacker instead.
- The "A wild X appeared!" opener and the win/lose closing line are flavor text from
  `data/greetings.ts` (`victoryLine`/`defeatLine`), keyed to the wild material's type the
  same way the overworld encounter greeting is. A rival fight swaps the opener for "X blocks
  the way onward!" (no "wild") and closes a win with `golemVictoryLine`, on what the golem was and that the
  pass is open. The defeat lines are the same.
- The combat log stands on the same framed plate as the menu, as tall as its text, so a line reads
  over a bright floor as well as over a dark one.
- Every combat-log update goes through `BattleScene.setLogText`, which keeps the text
  inside the band the frame leaves free at the bottom-left (`LOG_MIN_TOP` down to
  `BOTTOM_RAIL`) -- the strip below the player's own ground shadow, which the player's
  cluster leaves free now that its readouts float above its head instead of below it. A
  line too tall for that band shrinks in whole-px steps (floor `10`, the same
  shrink-to-fit every other fixed-budget text block in the game uses) rather than climbing
  up into the player's crystal and nameplate, so a one-line per-turn message renders at
  the full text-size preset and only a genuinely long wrapped one trades size for lines.
- **The end-of-battle summary is a panel of its own** (`BattleScene.showSummary`, up to `720`
  wide, centred over the scrim): how the fight ended in bold gold, or rose after a loss; what it
  paid, in the display face beside the qumatessence icon; after the first win over a crystal one line in
  the lavender of the story with the prism of the Qumatex before it, "Now in your Qumatex, 15 of 71", with the count of the
  Qumatex station; the physics blurb of what was fought
  (`data/materialdex.ts`'s `materialBlurbFor`, the Brief one while the Settings station's Text
  Length row is on Brief); after a loss, in gold under it, what the loss was good for
  (`DEFEAT_LESSON`); and the way out, small and blue-grey. Where they do not fit under
  one another at the text size, all of them are set smaller together.
- Per-turn log text appends "No natural defense against this!" when the quasiparticle
  mismatch multiplier fires (`BattleScene.resolveHit`, the sole type-interaction rule in
  battle -- see DESIGN.md §3/§4), then "A critical hit!" for a crit, then the
  attacker's own Kondo cloud clauses (a Restoring Cloud's "<name> recovers N HP." and a
  cloud's expiry line), then Satellite Reflection's echo ("It strikes again for 15!") and Last
  Scattering's hold ("One point of life holds!") -- in that
  fixed order, each one short. These clauses do not name the passive, and neither does the line of a hit
  that Full Reflection sends back ("It goes straight back for 15!"). Two lines of the
  Ultraquantum edition do name one, since they announce something new and the name is what the player looks up:
  a mirage that changes its passive, and the first time in a fight that the Fibonacci Aura fills the meter. An Analytic move's strength comes first of all: "Right answer,
  double damage!" or "Wrong answer, half damage." for the player, and "It lands at double damage!" or
  "It lands scattered, at half damage." for a rival, which is asked nothing. An Analytic move of The Quantum
  Intelligence has neither strength and no such clause. A clause about the player reads "You"/"Your"
  ("You recover 6 HP.", "Your restoring cloud fades."), never the crystal's name, which is as
  long as a clause on its own for some hybrids. A cast's own line carries the cloud's raise clause and, for a
  Restoring Cloud, its heal. A line that wraps past the band shrinks to fit (above).
- The finale adds a clause to the line already on screen a beat after the hit: "The Adapted
  reshapes into <compound>!", and at the end of a round of the last stage "Now it answers as
  <compound>.", or "The Quantum Adapted answers as <compound> now." where the round ended on
  the player's own line. The line is sized with room for that clause from the start
  (`BattleScene.followUpRoom`) and never grows when it arrives (`addToLog`), so it does not
  change size while it is read; only the few longest compound names still shrink it a little.
- The hit that empties a bar keeps the field and its own log line for `KO_HOLD_MS` (900ms)
  before the summary, or the finale's next stage, covers them. An Ultimate's aftermath has
  already given its line that time, so it gets no extra hold.
- A lost fight's summary shows the stake as "-N qumatessence...", and "No qumatessence to
  lose." when the purse was empty.

## Turn-order preview (`BattleScene.drawTurnPreview`)

- A small widget docked on the frame's top-left rails (`TURN_PREVIEW_X`, `TURN_PREVIEW_Y`),
  clear of both nameplates (and of a rival's boss banner, which starts past its last ring) and
  the log text further down: a row of five crystal icons (`makeCrystal` at
  `TURN_PREVIEW_ICON_SIZE`, `TURN_PREVIEW_ICON_SPACING` apart), each standing whole inside its own dark
  round plate, with a small "Turns" label under the row. One icon per predicted hit: the player's
  own current crystal or the opponent's, each using
  that side's real `color`/`variant`/`seed`/`hybridParents`. The row does not move with
  the text size; the label grows downward, and `turnPreviewBottom` tells whatever has to stay
  clear below it. The ring around each plate marks whose hit it is, independent of crystal color -- gold for the
  player's hits, blue-grey for the opponent's, so the
  row still reads at a glance in a same-material matchup (routine from world 9 onward) where
  the crystal colors themselves are identical. In a rival fight the opponent's icons instead
  carry `art/boss.ts`'s `makeBossIcon` -- the same humanoid golem outline the on-field
  opponent has (see "Boss opponent in battle" below), cut down to what survives at this size: the
  whole figure with the strands of light in it, painted once more on its own atlas near an
  icon's size (so its widest span matches an ordinary icon's) and brightened a little against
  the dark plate, the darker the material the more, with no shadow, dark field or idle tweens. The outline against a faceted gem is the whole distinction at that size, so the
  row shows the same two fighters the arena does. The finale's later forms carry their own
  icons the same way (`hud.ts`'s `OpponentIcon`, picked by `BattleScene.opponentIconKind`):
  The Model of You's is the player's own habit shaded near-black under a few lit nodes and
  links (`art/modelOfYou.ts`'s `makeModelIcon`, built from the player's form so its habit
  is theirs and unmistakably not the player's own icon beside it), The Quantum Adapted's a
  soft additive dot in the round's compound colour with a spark of the player's colour at
  its heart (`art/quantumAdapted.ts`'s `makeQuantumIcon`). Both static, like the golem's.
- The row shows the next five slots in order (DESIGN.md §4's velocity multi-hit rule). Its
  leading icons are the current round's own remaining slots, read straight off `roundSlots`,
  so a player partway through a multi-slot round can see how many picks are left before the
  opponent swings -- the thing that makes such a round playable rather than a surprise.
  Whatever room is left over tiles the next round's shape (the faster side's icon repeated
  `fasterHits` times, then the slower side's once). Neither side's stats move during a battle
  and no move changes a round's shape, so the tail is a real prediction; the widget needs no
  disclaimer text.
- Built whole (label included) by `scenes/battle/hud.ts`'s `drawTurnPreview` -- once in
  `create()` and again on every slot (`BattleScene.runNextSlot`), so the leftmost icon is
  always whoever acts next. A row that would come out the same is left standing; any other is
  destroyed for the new one.

## Battle move menu (`BattleScene.drawMoveMenu`)

The ultraquantum state puts one more page in front of the ones below ("The Ultraquantum edition").

- A docked panel on the frame's bottom-right rails (`width = MENU_WIDTH = 320`, `x = MENU_X =
  RIGHT_RAIL - MENU_WIDTH`), in the same frame as every other panel.
  The section header itself is the panel's title (bold gold, below) -- there is no separate
  "MOVES" line above it, since the header already names what the panel holds and a fourth
  chrome line would come straight out of the row budget. Its bottom edge is fixed
  (`MENU_BOTTOM`) and
  its top edge (`menuTop`) is derived fresh on every draw from however tall the current
  page's content actually is, so the panel visibly grows *upward* from that fixed bottom
  rather than down from a fixed top -- it reads as bottom-right-docked at every page/section
  instead of just starting high and getting taller. `MENU_MIN_TOP` floors how far up that
  growth is ever allowed to reach, comfortably below the opponent's crystal in every case
  (including a rival fight's bigger, taller boss golem, whose painted bounds reach a
  measured ~225px including its contact shadow and ground glow) so the panel and the opponent's
  cluster can never collide regardless of how tall a page's content gets at the largest
  text-size preset.
- **Grouped into up to four move-kind sections (`ATTACKS`/`ANALYTIC`/`ULTIMATE`/`CLOUDS`),
  shown one
  page at a time** (DESIGN.md §4): a bold gold (`#ffe066`) header line reading the
  section's label sits above that page's own rows as the panel's own title, with a `(i/N)` page count appended once
  there's more than one page. `CLOUDS` carries its own legend line under the header the same
  way `ANALYTIC`/`ULTIMATE` do ("on yourself, no damage, 3 rounds"), and each of its buttons
  shows the move's own name plus "3 rounds" instead of the `Pwr <n>`/`!!2x` chrome an
  ordinary attack button shows, since a self-buff never deals damage or mismatches. A section
  that has no usable move in it never becomes a page at
  all (a player with no analytic/ultimate moves bought, or no Kondo move active, never sees an
  empty
  one). Every page holds at most `MOVE_MENU_MAX_ROWS` (3) moves, two on a handheld -- a section with more than
  that (`BattleScene.moveMenuPages`) splits into several same-label pages instead of
  cramming more rows onto one page, so every page's row budget (and so its font size) stays
  close to identical regardless of how many moves a section has in total. `ATTACKS` for a
  `chernSuperconductor`-type form (`electron`/`phonon`/`higgs`/`chiral`/`majorana`, the broadest
  single main type's own `MOVE_COMPATIBILITY` list) that's learned every one of its 5 attack
  classes is the section that needs this today, splitting into two pages (3 + 2) rather than
  one page carrying all of them at illegibly small text. Each move is a `PLATE_BUTTON` plate across the
  panel's inner width (`MOVE_ROW_W`), stacked under the header: the sign of its quasiparticle
  (`art/moveIcons.ts`) and its name on the left, its power on the right, so the powers of a page
  stand in one column and can be compared at a glance. The text is `ON_BUTTON`, except a `CLOUDS`-section
  button (Kondo's
  currently-active self-buff move), which reads in `STATUS_PILL_COLOR` (`#ff8f6a`, Kondo's own
  rust-orange) instead, tying the button back to the status pill the buff itself renders as
  once cast. A form with zero currently-usable moves (shouldn't normally happen, since
  Phonon Beam is universal) shows "No usable moves" instead of an empty panel. Landau's two
  Analytic moves (`skyfallBeam`/`groundEruption`) get a gold `★` tag appended to their own
  label, with a "right doubles it, wrong halves it" legend living as its own dim sub-line directly under the
  `ANALYTIC` header; Skłodowska-Curie's two Ultimate
  moves (`ultimateMeteor`/`ultimateNova`) get a `★★★` tag the same way, with an "all three
  right or no hit" legend under the `ULTIMATE` header. The line at the panel's foot (`!! no natural
  defense`) explains the mismatch tag, whose factor stands in the row, and shows only on a page where a move carries it,
  so the other pages leave its height to their rows.
- **Pager**: when more than one page exists, a bold gold `◀` and `▶` (`Text`, hand cursor,
  same `#ffe066` as the title, `MENU_ARROW_PX = 20` at `headerScale`) flank the
  header at the panel's left/right inner edges (`x = MENU_X + 18` / `MENU_X + MENU_WIDTH - 18`).
  Each one's hit area is its glyph's frame grown by `MENU_ARROW_HIT_PAD = 10` on every side
  (about 38x46 at the Normal preset), so the target is thumb-sized while the glyph stays a
  glyph and the header row stays as tall as the glyph alone -- clicking either, or pressing the
  Left/Right keys anywhere in the scene, advances/retreats `movePageIndex` and redraws.
  Hidden entirely (no arrows, no `(i/N)`) once there's only one page, so a player who never
  bought an analytic move or a Kondo self-buff sees a plain `ATTACKS` header with nothing to
  switch to.
- Header text is deliberately capped at a lower text-size ceiling than the panel's own
  title/legend (`headerScale = Math.min(fontScale, 1.15)`, 15px label
  at that scale), and the pager arrows render a size above that (`MENU_ARROW_PX * headerScale`)
  -- letting either scale all the way to the Lab's Settings station's uncapped 'Large' preset
  the way the title does would eat directly into the row budget below, and the header row's
  own height is taken from whichever of the label/arrows is actually taller so the arrows
  never bleed into the first move row. The panel's own title/legend are capped the same way
  (`chromeScale = Math.min(fontScale, 1.35)`) so neither eats into the row budget at the
  largest preset either. A section's own legend line under the header takes the size of the
  legend at the panel's foot (10px at `chromeScale`, so 10/14/14px): the two are the same kind
  of note, and only pages of one or two moves carry the upper one.
- While the turn is locked, from a pick until the next slot is the player's, the move buttons
  and the pager arrows stand at `MENU_LOCKED_ALPHA` (0.45) on a panel that keeps its own
  weight, so the menu shows at a glance whether a press will be taken.
- **An attack is seen without the menu.** Asked by the owner on 2026-12-29. The menu fades in `CLEAR_VIEW_MS` (180 ms) at the cast and
  comes back when the player is to pick again, so it does not come and go between the swings of a round. In an attack
  whose camera moves, an Ultimate or an ultraquantum one, all of the HUD fades with it, and the bars and the log come back with the
  hit. In an ordinary or Analytic attack the bars, the log and the turn row stay.
- Rows are sized to their content, and the panel to its rows: each move button is exactly as
  tall as its own label (one line, or two for a genuinely long one) plus its `padY`, stacked
  `MOVE_ROW_GAP` (4px) apart, and the panel's height is that stack plus the chrome -- so the
  panel holds its moves and nothing else, with no slack under a short page and no dead band
  around a one-line button. The text-size setting asks for `MOVE_BUTTON_PX` (13) times
  `fontScale` (13/20/26px at Compact/Normal/Large); the fixed vertical band the panel is allowed
  to grow into (`MENU_MIN_TOP` down to `MENU_BOTTOM`, minus the chrome above) is the hard cap
  it can never grow past, and `btnPx` shrinks in whole-pixel steps, uniformly across the page,
  until the rows as measured fit it. Because every page holds at most `MOVE_MENU_MAX_ROWS`
  moves, that cap binds only on a page of long labels at the largest preset (three two-line
  labels at Large come down to 17px); every other page renders at the setting's own size.
- The name wraps inside the space between the sign and the value, and the value (`Pwr <n>`, with
  `!!2x` before it on a mismatch) never wraps. An ultraquantum one has a second line, the price.
  `btnPx` is checked against every label on the current page with a never drawn `Text` in the buttons' own style (`moveButtonStyle`, shared
  with the real buttons so a measured height is a rendered one) and shrunk in whole-pixel steps,
  uniformly across the page, until none of them wraps past 2 lines -- a 3rd line is a row the
  stack has no room for.
  Verified against a live browser render (headless-Chromium harness, DEVELOPMENT.md) at every
  text-size preset with a form carrying every attack class at once (the worst case any
  `MOVE_COMPATIBILITY` entry can reach) and with Skłodowska-Curie's Ultimate moves tuned to
  their longest quasiparticle name (`heavyFermion`, "Heavy Fermion") while mismatched against
  the opponent -- no page overflows the field, and no label reaches a 3rd line, at any preset.

### Quasiparticle signs (`art/moveIcons.ts`)

- Each of the sixteen classes has one sign: its attack silhouette (`art/attackStyles.ts`) reduced
  to a few strokes, in the class's own colour. The sign on a button and the shape that crosses the
  field are then the same thing. It stands before a move's name in the battle menu and in every
  list column of moves in a guardian's or a Lab panel (`listDetail.ts`'s `signFor`). A sign is painted once into
  a texture and drawn as an image.
- A list with signs is set smaller, all its rows alike, until the longest name fits beside its
  sign, down to about two thirds of the preset's size. Only below that is a name cut.

## Analytic question panel (`BattleScene.showAnalyticQuestion`)

The ordering panel of "The Ultraquantum edition" has this frame and this width.

- A dialogue-style overlay that lives in `BattleScene` rather than `OverworldScene` --
  opened by clicking an analytic move's button, before that move resolves. Same
  panel frame as every overworld panel (`QUESTION_PANEL_W`, 720 wide,
  the width of a guardian's list+detail panel; height grown to fit and centred in the field). Move name in
  bold gold above the question prompt (white, center-aligned, matching the wild-encounter
  quiz's tone), then two shuffled answer buttons in the same `PLATE_BUTTON`
  treatment every other button uses. No "let me pass" -- picking an analytic move already
  commits to using it; both answers lead to the hit resolving, just at a different
  multiplier.
- **A wrong answer shows the right one** (`panels/rightAnswer.ts`), here and in every question with two
  answers: before a wild fight, in an Ultimate and in Feynman's streak. The right plate gets a line of
  gold light, all else that could be pressed goes dim, and one press anywhere, Space or Enter goes on. A right answer
  goes on at once, so only a mistake takes a moment. Asked for by the owner on 2026-12-29, so that every
  question teaches something, as the ordering questions do.
- Locks the move menu (`BattleScene.turnLock`) for the panel's duration so no other move can
  be queued underneath it, released the instant the panel closes -- the panel itself has
  no other exit -- and hides the menu (`setVisible(false)`, shown again as the panel
  closes, before the answer's own consequences run) so the question has the whole field. The
  arena behind it is dimmed by the same layer every panel stands on ("Behind an open panel"
  above), for as long as the question is up. The
  text draws at the player's own text-size preset, the title wrapping like the prompt, and only
  a question that still will not fit between `QUESTION_PANEL_MARGIN` and the field's bottom
  edge shrinks in steps (floor 0.75 of the base size).
- Skłodowska-Curie's Ultimate moves reuse this same panel shape via
  `BattleScene.showUltimateQuestions`, titled with a `question <i>/3` counter -- up to three of
  these appear in sequence, stopping at the first wrong answer since a miss already decides
  the outcome (a whiff).

## The Lab's Moves/Stats/Abilities stations (`scenes/panels/hubStations.ts`'s `showMovesPanel`/`showStatsPanel`/`showAbilitiesPanel`)

- All three use the same panel frame as everywhere else. Each is its own station button on the Lab floor (see
  "The Hub" above), not a row in a shared menu -- clicking one is a no-op while another panel
  is already open.
- Every station's frame, and Qumatex's, stands `LAB_TITLE_PAD` (`8`px) above its title (Title
  Screen's, a small dialog with room to spare, `14`px). The
  frame reaches up for that space rather than the title moving down, so it takes nothing from
  the text and rows under it at the Large text size.
- **"Moves" is a list+detail browse** (`LIST_DETAIL_PANEL_W`, the shared scaffolding of
  "List+detail panels" above), not a text list: the left column names every move usable right
  now (`getBattleMoves` -- learned moves intersected with what the current crystal form's
  physics can host, §3), ordinary attacks first by power, then the Analytic pair, the active
  screening cloud, and the Ultimates last. A row leaves out the move's level prefix, the same as
  Feynman's list, and the pane's heading carries it. The pane beside it runs that move's own battle
  effect on a demonstration stage, at the tier the move is carried at, and reads out what it
  carries (`<quasiparticle> carrier. Power N.`) over a paragraph on what that quasiparticle is
  in physics. In the Ultraquantum edition a move is shown in the form it is thrown in ("The switch between the two
  forms of a move"). A screening cloud is demonstrated on the player's own crystal rather than thrown
  across the stage, and states its own effect line, at its carried tier, in place of the carrier line. The panel's
  one button is "Close" in the corner.
- **"Stats" is a table** (`showStatsPanel`, `600` wide): one row each for Energy, Momentum and
  Lifetime with its value in gold and what it does in blue-grey, a row with the crystal and the
  name of the current form, hairline rules between them, the balance in the corner, and a line
  on where to raise them (Noether), or that all are at their maximum. In the Ultraquantum
  edition Coherence is a fourth row once Noether raises it, and two page buttons under the title
  lead to `Attributes`, the table, and to `Essences` (`src/ultraquantum/essences.ts`): qumatessence
  in gold over the whole width, then the essences in two columns, each with the sign of its
  quasiparticle and its number in gold, all rows in one size that fits the longest. "Close" ends it in the bottom right corner.
- **"Abilities" is a list+detail browse** (`showAbilitiesPanel`, `LIST_DETAIL_PANEL_W`, the
  same scaffolding as the Moves station above): the left column lists the
  passives the crystal runs right now -- first, only while the current form is a hybrid, its
  built-in Hybrid Aura (`data/passives.ts`'s `BUILT_IN_PASSIVES`, no slot diamonds since it
  takes no slot), then each owner's active passives (`PASSIVE_OWNERS`, currently just
  Franklin) in equip order, each row carrying one filled slot diamond per slot it takes
  (**Slot icons** under "Franklin in the overworld" above). Under the rows,
  one meter row per owner, "`<owner>` slots" beside that owner's whole ladder (used filled,
  owned-free open, unbought locked). With nothing active the list reads "None active."
  ("No abilities yet." before a first one is learned) and the line under the title sends the
  player to Franklin. The detail
  pane opens with the selected ability's look on the shared stage
  (`renderPassiveDetailHeader`, the opener Franklin's own pane uses): the player's crystal on
  its shadow wearing that passive's ground halo at full alpha, or, for Hybrid Aura, the hybrid
  crystal alone, whose own additive glow is that aura's whole visual. Under it: a gold
  "Takes N slots" line with its diamonds (or "Part of your crystal, takes no slot."), the
  description, and a dim line naming where it is switched ("Switch which ones are active by
  revisiting Franklin." / "Carried for as long as you are
  this crystal."). A row click is a
  scoped update (`abilitiesSelectedId`/`abilitiesPage` on `HubScene`, panel state only, reset
  by `closeDialogue()`); a page flip rebuilds.
## The Lab's guardian gallery (`HubScene.spawnGuardianAvatars`/`guardianSlot`)

- **Every guardian the player has met stands in the Lab as their own avatar, and clicking one
  opens that guardian's panel directly.** The avatar is the same `art/<guardian>.ts` builder
  their overworld sprite and their panel's own header portrait use, floating free in the room
  with no ring or plate around it (`GUARDIAN_AVATAR_SCALE` `0.72`, a `3`px float) -- small enough to sit in an `88x72` slot, still distinct enough that ten of them read as ten
  different figures. Registry `metGuardians` decides who is present; Superposition Mode stands
  all ten regardless.
- **Ten fixed slots, five per cluster, in the two upper corners.** Each cluster is stacked one
  avatar over a pair over a pair (`GUARDIAN_ROW_TOP` `96`, `GUARDIAN_ROW_PITCH` `78`, cluster
  centers `96` in from either wall), each pair read left-to-right. `GUARDIAN_LEFT_CLUSTER`
  and `GUARDIAN_RIGHT_CLUSTER` state which world stands in which slot: worlds 1-5 down the
  left cluster, and 10 over 8-9 over 6-7 down the right. The two run the worlds anticlockwise
  around the room -- 1 at the top of the left corner, down the left side, across the bottom and
  back up the right to Skłodowska-Curie, who leads the circle of guardians, crowning her own
  corner. The right cluster is the left one mirrored and walked in reverse, so the corners read
  as one loop rather than two stacks. A slot belongs to its world, so a guardian
  never moves between visits as the roster grows -- an unmet guardian simply leaves their slot
  empty, and the corners fill in as the player works through the worlds. The corners are the
  only part of the wall wide enough: the room's quote sits between them (wrapped `420` to stay
  clear), the instrument panels and the player's own floating crystal hold the middle, and the
  console stands below.
- **A surname under each avatar, the full name and blurb on hover.** The label is that
  guardian's `shortName` ("Noether," "Skłodowska-Curie") in a light blue-grey (`GUARDIAN_LABEL_COLOR`), stepped down in
  whole pixels from `9`px-at-the-current-text-scale to a `9`px floor until it fits its own slot
  (measured on the rendered size, not the base one, so the Large preset can't push a long name
  into its neighbour). Hovering a slot washes it faintly blue, turns the label that guardian's
  own `labelColor`, lifts the avatar to `1.12` scale, and floats a `200`-wide readout under it
  with the guardian's full name and their one-line `blurb` -- clamped horizontally to the canvas,
  its two lines' font scale capped at `1.3` (a full name is one long unbreakable word that word
  wrap can't split), so a player can see what each figure offers
  before spending a click on finding out.
- **The click target is a rectangle covering the whole slot**, not the avatar container (a
  Phaser Container has no hit area of its own). It is invisible at rest rather than fully
  transparent, since a game object at alpha 0 stops rendering and an unrendered object is
  skipped by hit-testing too. Clicking is a no-op while another panel is open, the same
  one-panel-at-a-time guard every station uses.
- Opening a guardian this way renders that guardian's own bespoke panel (shop/teleport hub/
  transmutation) right
  there in the Lab -- the same panel the player would see by walking up to them mid-world (see
  "Guardians, economy, and story arc" in DESIGN.md §5). The player's world/scene/position never
  changes just from opening a guardian's panel this way; Bloch's own panel is the one guardian
  panel with an explicit travel action (its destination rows), which still moves the player like
  any other deliberate warp.

## Settings station (`scenes/panels/hubStations.ts`'s `showSettingsPanel`)

- Same frame as the Lab's other reference stations, sized
  `(CANVAS_W - 60)` wide with height grown to fit. A table: one row per setting, the setting's
  name and a muted blue-grey line saying when a change to it lands ("On the next map.",
  "Immediately."), after what it changes where the name alone does not say it ("How strong the
  enemies are. On your next battle.", "How large a world is. On the next world."), in a `300`-wide left column,
  and every value that setting can take as its own small plate along the row. The current
  value is a chosen plate, the others idle ones --
  the same pair a list+detail panel's rows use. Clicking a value picks it
  and rebuilds the panel in place, the same click-to-rebuild pattern Noether's shop tabs use,
  so a setting's whole range is readable at a glance rather than cycled through one step at a
  time. A hairline rule (`0x4a4a70`, alpha `0.85`) separates each row from the next, and
  "Close" stands in the bottom right corner.
- The table shows one category at a time (`data/settings.ts`'s `SETTINGS_CATEGORIES` --
  Gameplay, Story, Presentation, Sound), picked from a strip of category plates between the title and
  the first row, with the same hairline rule under the strip that separates the rows. A
  category plate is bold and the strip is centered, where the value plates are left-aligned in
  their own column, so the two never read as one longer row of values. The open category is
  `HubScene.settingsCategory`, panel state rather than a preference: not persisted, and reset
  to the first category whenever the Lab is entered.
- Thirteen rows, all but two backed by their own preset list in `data/settings.ts`. Gameplay:
  Difficulty (`DIFFICULTY_TIER_PRESETS`, B.Sc./M.Sc./Ph.D.), Enemy Density (`DENSITY_PRESETS`,
  Low/Normal/High/Very High), World Size (`WORLD_SIZE_PRESETS`, Nano/Meso/Macro). Story: Story
  Screens and Tutorial Tips (`ON_OFF_PRESETS`), Text Length (`STORY_LENGTH_PRESETS`,
  Brief/Detailed). Presentation: Text Size (`FONT_SCALE_PRESETS`,
  Compact/Normal/Large), Language (`i18n/index.ts`'s `LANGUAGES`, each under its own name; kept
  for the device and not in the save), Full Screen (`ON_OFF_PRESETS` over the browser's own state,
  `ui/fullscreen.ts`), Touch Controls (`TOUCH_CONTROLS_PRESETS`, Auto/On/Off). Sound: Music Style
  (`MUSIC_STYLE_PRESETS`, Classic/Modern/Mute), Music Volume (`MUSIC_VOLUME_PRESETS`,
  Low/Medium/Full), Effects Volume (`SFX_VOLUME_PRESETS`, Off/Low/Medium/Full; picking one plays
  a sound at that volume). Full Screen has no save
  field either: a browser grants fullscreen only inside a user gesture, so the row reads the live
  state and redraws on the browser's own `ENTER_FULLSCREEN`/`LEAVE_FULLSCREEN` events, and it
  is dropped where a desktop browser has no such API or a handheld runs the game from its icon.
  On a handheld whose browser has none (an iPhone), On opens the note that says how else to fill the screen.
- The category strip, the name column and its "when" line are capped at the 1.5x text preset
  (the same cap tutorial popups use); the value plates themselves, the part that is clicked,
  keep the player's full chosen size. At Large the whole roster on one screenful does not fit
  the canvas, which is what the categories buy. Re-measure before adding a row anywhere rather
  than reasoning from the row count alone.
- Turning the music off lives here as the `MUSIC_STYLE_PRESETS` "Mute" value rather than as
  a key: it is a preference a player sets once, so it belongs with the other preferences and
  persists with them. It silences the score only. The score and the sound effects each have a bus
  of their own (`MusicEngine.setVolumes`), so either one is turned down or off without the other.

## Contextual tutorial tips (`scenes/panels/tipPopup.ts`'s `showTipPopup`, `OverworldScene.showTutorialTip`, `HubScene.maybeShowLabTip`)

- Same panel frame as everywhere else (`520` wide, height
  grown to fit) -- title (bold white) above body text (muted blue-grey `#cfd8ff`, center-aligned, matching the
  wild-encounter greeting's tone), a single "Got it" button beneath. No page counter and no
  way back -- each popup is one tip, not a sequence, so paging chrome would be pure noise.
  Title, body and button are all capped at `Math.min(fontScale(scene), 1.5)`, the same cap the
  world-entry lore screen and the between-worlds story beat put on their own prose, and the
  body is then fitted to the canvas with `ui/text.ts`'s `fitProseToBudget` against a budget
  measured from the popup's own title and button plus a 16px bottom margin. A tip of
  one paragraph only ever shrinks. One with a paragraph break, which is the welcome of the Lab and "Walking the Path" on a
  computer with the arrows up (below), goes on on a further screen where the first one fills the
  canvas. The button of the first then reads "Next ▶", and `onClose` fires only once the last
  screen is dismissed. Space presses "Got it" and "Next ▶" too, as it does
  the one bright button of the lore, the release beat, a page of a taunt, the right order after an ordering
  question and the last line of the talk before a last fight (`ui/onlyButton.ts`).
  The body is `data/tutorial.ts`'s `tipBodyFor(id, length, registry)`: the Brief body from
  `TUTORIAL_TIP_BRIEF` while the Settings station's Text Length row is on Brief, the full body
  on Detailed. The Tutorial station's own pane always shows the full body.
  A topic that names a key or a click ("Walking the Path", "Reaching the Goal") has a second pair of
  bodies in `TUTORIAL_TIP_FINGER`, which the popup and the station both take on a phone or a tablet with
  the walking arrows up (`data/settings.ts`'s `isHandheldDevice` and `fingerWalks`). A computer has the keys,
  so it always reads of them. With the arrows up as well, as on a laptop with a touchscreen, "Walking the
  Path" gets one paragraph more, the entry's `beside`, which says that the arrows on screen walk too.
  The Lab's version (`HubScene.maybeShowLabTip`) is the same popup.
- Fires automatically the first time its own feature becomes relevant (`tutorialTipsSeen`,
  data/tutorial.ts's `TutorialTipId`) -- walking into the Lab, taking your first steps in a
  world, bumping into your first wild crystal, and so on -- never more than one on screen at a
  time, and never several shown in a row. Seven of `TUTORIAL_TIPS`' entries have a contextual
  trigger like this (the ones with an obvious "first time this becomes relevant" moment,
  `unlock: { kind: 'tip' }`); the rest -- a guardian's own repeatable ability, the Lab's
  Settings station, the Story/Superposition Mode choice already made at the Title screen --
  carry no trigger of their own and are only ever read through the Tutorial station itself
  ("Full tutorial recap" below).
- With the Settings station's Tutorial Tips row off ("Settings station" below), a trigger still
  marks its tip seen and runs whatever it was gating; only the popup is skipped. The station's
  own list therefore fills in on exactly the schedule it otherwise would, and holds every tip
  the player was not stopped by.

## Full tutorial recap (`scenes/panels/hubStations.ts`'s `showTutorialTopics`)

- A list+detail panel ("List+detail panels" above), not a linear pager: `LIST_DETAIL_PANEL_W`
  wide, with a "Pick a topic to read
  it" hint above the two columns, left out on a handheld for the room it takes. The left column
  lists each topic `data/tutorial.ts`'s
  `visibleTutorialPages` returns as its own row (`renderListColumn`, paginated once the set
  outgrows one page -- routine at the eighteen topics a finished Story save or any
  Superposition save lists), so the player sees what's covered before opening anything and can
  jump straight to one topic instead of stepping through the rest to reach it. A row shows its own short `listLabel` where `TutorialPage` carries one (a handful of
  topics whose full `title` would collapse to a near-identical trimmed prefix at the left
  column's `200`px width -- `fitListLabel` ellipsis-trims, doesn't wrap), its full `title`
  otherwise.
- The right column shows the selected topic's full title, its picture and its body (paged, never
  shrunk -- see "Tutorial" under "The Hub" above), and no commit button --
  reading the body is the whole interaction. `Close` stands in the bottom right corner, with the arrows
  of a topic of several pages beside it ("List+detail panels" above);
  there's no separate "back to the topic list" step, since the list column is always on screen
  beside the detail pane rather than a full-panel view swapped out for another.
- **Every topic has a picture of the thing that it explains, as the player sees it in the game**
  (`art/tutorialPictures.ts`, and `src/ultraquantum/tipPictures.ts` for the edition's topics): the
  guardian for what a guardian offers, the wheel for the UQ meter, the player's own crystal beside a
  wild one for an encounter, the golem of World 1 for the goal, the arrows of the touch pad for walking.
  One thing, or two or three side by side, with nothing around it to explain, and no text but the words
  that stand on a button or an attack in the game. It is drawn by the game's own builders, never by a
  look-alike, so it follows whatever happens to the thing. It shows only what the topic already says.
- The picture stands on the recessed stage of a preview (`drawPreviewStage`), between the title and the
  text, with nothing over the frame. It takes `TUTORIAL_PICTURE_H` (`104`) of the column at every
  text size, and the title is one line, set smaller where it is too long (`addOneLineTitle`, shared with
  the Story station), so every topic is laid out the same. A picture heads its topic: on the further
  pages of a long one the whole column is text, since the longest sentences need it.
- A picture is still or hardly moves, with the slow motion that its thing has in the game. Nothing in it
  can be pressed. A golem, a whirl or the great ring is painted a little in each frame and fades in.
- Selecting a row is a scoped update (`renderListColumn`'s own `setSelectedId` plus a
  `detailBlock`/`chromeBlock` re-render, "A preview click is a scoped update" below) -- the list
  stays on screen, only the detail pane and panel chrome change. A page flip still tears the
  panel down and rebuilds it, since that changes which rows the list itself shows.
- The list is what the save has reached, in the order the game reveals it (`TUTORIAL_TIPS`'
  declaration order): in Story Mode a topic appears once its own contextual tip has fired or
  its guardian has been met, absent rather than shown locked until then, so the panel opens
  three rows tall on a fresh save and grows through the playthrough; Superposition Mode lists
  all eighteen from the start, like everything else that mode unlocks up front. Reading a
  topic here never counts as discovering it.
- Doesn't trigger automatically -- see "Contextual tutorial tips" above for what
  a new save actually sees; this is opt-in only, always opening on the topic list.

## Story station (`scenes/panels/hubStations.ts`'s `showStoryLog`)

- The Decoherence arc, re-readable in the order a playthrough delivers it. Same list+detail
  panel shape as the full tutorial recap above (`LIST_DETAIL_PANEL_W` wide, two columns under
  the title without a hint, the selected chapter in the right column, `Close` in
  the bottom right corner). The right column is laid out top-down: the chapter's full title, its picture
  ("Story plates" below), then its text.
- **The right column gives every chapter exactly the same room.** The chapter title is always
  one line: a title too long for the column ("The Devouring Mirror, The Quantum Adapted") is set
  smaller until it fits, floor `10`px, and the line keeps its full-size height either way. The
  panel's own title and the chapter title are capped at the `1.5`x preset
  (`Math.min(fontScale, 1.5)`), the cap the story screens in play use for their prose: what
  those lines would take at the `2`x "Large" preset comes straight out of the chapter's text,
  which would leave it smaller at "Large" than at "Normal". The list rows keep the player's full
  size.
- **The list is the whole arc at every point in a playthrough, with Qumatex's checklist masking
  over it.** `data/storyLog.ts`'s `storyLogIndex` returns all of `STORY_LOG` in declaration
  order -- the premise, then each world's four chapters (its entry history, the Decoherence's
  attack on it, its pass: the goal line and the rival's two-part boast, and its release: the beat
  that follows the win; World 10 has six: its history, its reveal in two chapters, its pass and
  the two later stages of its finale, and no release), then the ending and the two after-story
  chapters -- each paired with whether the save has reached it. A chapter not yet
  reached keeps its row and reads `'???'` in the dimmer `#6a7396`, exactly as an undiscovered
  crystal does in Qumatex and an unvisited world does in Bloch's table (`renderListColumn`'s own
  `labelFor`/`colorFor` hooks; there is no separate masking renderer). Its detail pane shows
  `'???'` over one short line and no picture, the same way Bloch's pane gives an unwalked world a
  single "mist covers this land" line in place of its blurb: a picture would say what is on the
  road ahead. So the station reads as a checklist of the arc: how much road is left is visible,
  what is on it is not. Superposition Mode reads everything unmasked, like everything else that
  mode unlocks up front.
- **Every version of a text is listed, one after the other.** A text that differs from epoch to
  epoch keeps all its versions here in the order of the epochs, and a later one never takes the
  place of an earlier one, so the player can always read them all (the owner, 2026-12-28). These
  are the ending, "After Epoch 2" and "After Epoch 3", which close the list as chapters of their
  own. Versions of one chapter stand under one another on its page, and where they do not fit in
  the window the page gets a tab for each epoch, "Epoch 1", "Epoch 2" and so on, the tabs of
  Bloch's table.
- **A row is `<part>.<n> <chapter>` with the leading article dropped** ("1.1 Mean Fields", "1.2
  Decoherence", "1.3 Pass", "1.4 Release"), and every row has its number (the owner, 2026-12-31), also one that reads
  `'???'`. The premise is 0.1, a world is its own part, and the ending goes on in World 10. In the Ultraquantum edition
  the ten Ultraworlds are 11 to 20, what is told along the whole road is 21, the Ultralab 22, and the last fight with the talk before it and its
  ending 23. The name is short since the left column is only `200`px wide and
  `fitListLabel` ellipsis-trims rather than wrapping; the detail pane's own title carries the full
  name ("The Mean Fields, The Pass") so a chapter still names its world where there is room for
  it. Forty-six chapters page at every text-size preset, the same pager every other list+detail
  panel uses.
- **Every chapter is set in one size.** The body is `15`px at "Normal" and "Large" and `12`px at
  "Compact" (`STORY_BODY_PX`), line spacing `3`, for every chapter, every tab and both languages,
  and it is never set smaller to make a chapter fit.
- **A chapter that does not fit under its picture goes on over a second page.** The page is turned
  by the two arrows with "1/2" between them, the ones of a list (`addPageTurns`), at the foot of
  the right column, in the row of `Close`, and on the same spot on both pages. The title and the picture stay where they
  are. A chapter that fits has no arrows, and most of them fit, since no line under the title says
  to pick a chapter and its room goes to the text. `pagesOfParagraphs` (`ui/text.ts`) makes the cut. It takes as
  few pages as possible, leaves no page with a single line, cuts between two paragraphs where that
  is possible and else between two sentences, and then makes the pages as even as it can. The notes
  at the gates are lines under each other and are cut between two lines. Another chapter or another
  tab opens on its first page. On the keys, the light goes over to the arrow back where the last
  page dims the arrow on.
- The chapters are written to one length: 85 to 96 words in at most two paragraphs (a release 71
  to 80 in one), which is about one page under the picture at `15`px. A pass chapter runs its goal
  line on into the taunt's first part, so that it too is two paragraphs.
- Reading a chapter never marks it reached: nothing on this path writes `tutorialTipsSeen` or
  `worldLoreSeen`, so opening the premise can't suppress the Lab's own welcome popup.

### Story plates (`art/storyPlates/`)

- **A chapter carries its picture wherever it is read**: at the Story station, and on the story
  screens in play. The world-entry lore plays each chapter under its plate, the beat after a
  rival falls carries the release's, the two screens between the finale's stages
  (`BattleScene.renderStagePanel`) carry `10-stage2` and `10-stage3`, and the panel at the map of World 10
  (`OverworldScene.showFinalePanel`) carries the ending's, or the after-story's for the epoch
  just cleared. On that last one the plate stands beside the text at `0.8` of its size ("The band over the
  map"). On the others it sits centered between the title and the text, and the
  panel is wide enough that the text under it keeps its size: the lore screen is
  `CANVAS_W - 40` wide with a `17`px body at "Normal", the stage screen is
  `FIELD_W - 60` wide and starts at `y = 20` with an `18`px body. The rival gate is the one
  story screen with no plate ("The rival gate" above).
- **Every chapter is headed by a picture: a painting on a slab of rock wall, the way the oldest
  stories were kept.** A plate is `440x104`, a fixed block whatever the text size ("art, not
  text"), centered in the right column between the chapter's title and its text. The slab is a
  rough-edged piece of stone, mottled, gritty and cracked (`slab.ts`), and the painting on it is
  a few earth pigments put on by hand (`brush.ts`): red ochre `0xa63f1d`, yellow ochre
  `0xd6a03c`, charcoal `0x241b16`, chalk `0xf1e7cc`, and one or two earths in the hue the
  chapter's own world owns (`WORLDS.md` section 3). Strokes wobble, washes are thin enough for
  the rock to show through (alpha about `0.3` to `0.45`), and the paint is worn where the wall
  has flaked: flakes of bare rock and four cracks are drawn over the painting. Nothing is ruled,
  shaded or drawn in perspective, and no plate carries text, letters or numerals; a count is
  tally strokes or rows of dots.
- **A plate reads left to right as time**: what was, the event, what came of it, at most three
  ideas with bare rock between them. It is the shape of the pane it sits in and of the text under
  it. A release plate's right third looks forward to the next world with one small sign of it.
- **A plate shows a place and a mechanism.** Only two bodies are ever painted: a golem standing
  in its pass, before it falls, with the mechanism it lost painted inside its body, and the
  crystal that walks these worlds, as a chalk lozenge with its two upper facets marked. A release
  plate shows the mechanism restored and no body, since the freed material never lingers as a
  figure in the pass (`WORLDS.md` section 6). The lakes' water never shows a likeness. The
  voice past the map is never painted: where it speaks, the rock stays bare, and a few faint
  chalk arcs arrive from beyond the slab's edge. The Adapted's copy of the player is the same
  lozenge in World 10's silver-violet.
- **The rock follows the light rule.** A plate's slab keeps a fraction of the first world's
  light (`slab.ts`'s `SLAB_LIGHT`, applied channel by channel to the rock's three colours): `1`
  for the Lab and Worlds 1 and 2, then `0.87`, `0.62`, `0.5`, `0.4` in the night of World 6,
  `0.46` under World 7's last sun, `0.35` for the dusk and the lava, and `0.4` for the network;
  the ending and the after-story take World 10's rock. So
  the wall is seen by the light of the world it tells, and paging down the list is the day dying.
  The floor is `0.35` and not lower because a slab darker than that stops reading as rock against
  the panel's own dark background. On the dark slabs chalk and the world's own earth carry the
  line work, since charcoal no longer shows. No plate shows light coming back once World 7's sun
  has set.
- **Physics first, here as everywhere.** Every arrow, count and symmetry in a plate is the
  physics its chapter teaches: a stalk of wheat is a spin, a golem's grains disagree in the one
  way its world's order was broken. A plate that reads well and is wrong is redrawn.
- A plate is deterministic: its rock and every wobble come from generators seeded by the
  plate's id, so a chapter shows the same picture every time it is opened.
- A plate is painted once and baked into a single texture (`art/bake.ts`), like the Lab's room
  and its station icons. With a picture open the Story panel runs at the frame time it has with
  none (39 against 38 ms on software WebGL, 16.7 ms on the Canvas renderer either way); left as
  live vectors a plate added about 13 ms a frame there.

## Attack effects (`art/attackEffects.ts` + `art/attackAnchors.ts`/`attackStyles.ts`/`attackShapes.ts`/`attackAnalytics.ts`/`attackUltimates.ts`/`attackFx.ts`/`fxTextures.ts`, `audio/sfx.ts`, `scenes/BattleScene.ts`)

- **Each side of an effect is anchored to its own crystal, live.** The attacker's half (the
  windup flash) and the target's half (the impact shockwave, the falling beam, the ground
  eruption, an Ultimate's whole summon sequence) each resolve one crystal's current position
  every frame they draw, with no shared coordinate and no dependence on where the other crystal
  is -- so either crystal can move and its own half of the effect follows it. The only
  information that crosses sides is *aim*, sampled once at launch: a travelling shape
  fixes its origin where it was fired from while still homing on the target's live position,
  and a ring places its origin once, a little way from the caster toward whatever it was aimed
  at. `BattleScene`'s `PLAYER_POS`/`OPPONENT_POS`/`BOSS_OPPONENT_POS` lay out the static field
  furniture (where each crystal is first placed, its HP-bar column, its ground shadow); effects
  follow the crystals themselves, which include their own idle bob.
- **Curves and falloff over hard geometry**, the same direction the battle backdrop and the
  overworld's contour-smoothed terrain take. Every ordinary shape is built from a small shared
  drawing vocabulary in `art/attackShapes.ts` rather than from bare strokes: `drawGlow` is a soft
  ball of light with a small white heart; `drawBloom` a larger body with a turning, mottled skin and
  a highlight; `drawSpark` a point of light; `drawLitLine` a stroke with a sheath, a body and a
  white core; `drawAnnulus` a wavefront whose edge falls off either side of the crest;
  `drawArcRing` builds a runic ring from
  counter-rotating arc fragments, ticks and orbiting motes rather than a closed polygon with
  spokes. What flies sheds embers along its path (`shedEmbers`), which
  stay in the air where they were left and go out. The windup ends in a small flare. The landing
  is a flash with rays, a shockwave, sparks that fall under gravity, and a pool of the move's
  light on the floor. Anything drawn on the floor is squashed to
  `GROUND_ASPECT` and planted `GROUND_DROP` below its anchor -- the same ground plane the
  crystals' own shadows sit on, so a summon circle or a ground shockwave lies on the floor
  under the crystal instead of wrapping around its middle.
- **The four spectacle moves draw with painted material, not flat fills.** Landau's Analytic
  pair and Skłodowska-Curie's Ultimate pair are light, energy, smoke and dust rather than
  silhouettes, and a flat fill has none of the soft edges, real falloff, grain and shading
  those need. `art/fxTextures.ts` paints its small textures once, at boot
  (`TitleScene.create`, so no battle pays for them on a first cast), with the 2D canvas's own
  gradients and a little value noise: a soft glow, a hot spark, a soft-edged ring, a lumpy
  smoke puff, a ball of energy (a solid core under a roiling, noise-mottled skin with a faint
  bright limb, painted at 192px so a leveled meteor's body keeps its skin at several times a
  plain one's size, its inner half left solid so a small glob of it reads as a ball of light
  rather than a bubble), a hollow shell (a faint interior brightening toward a crisp limb, the
  way a translucent sphere is brightest where the line of sight runs along it), a disc of
  dense plasma (ridged value noise contrast-stretched into bright filaments, the roiling skin
  a nova's sphere turns under its other layers), a shaft of
  light narrow at the top and flaring downward, a horizontal lens streak, a
  starburst flare, irregular rays and a tileable strip of vertical turbulence, and for the broken
  ground five patterns of cracks, a crater, a dense billow of smoke and splinters of rock. Every one is
  white with its shape in the alpha channel, so a tint is the color: the same glow tinted a
  move's class color and blended additively is that class's light, and the same puff tinted
  grey and blended normally is smoke; even the orb's roiling skin and the shell's limb are
  carried in alpha alone, so the orb tinted a class color is a ball of that class's energy and
  the shell tinted the same is a shockwave of it. The effects use them as tinted images (a beam's shaft,
  a shockwave, a crater's glow), tile sprites (the turbulence scrolling along a beam or up a
  geyser) and particle emitters (sparks, embers, fire, smoke, dust, globs of energy under
  gravity that spin, shrink and die the frame they fall back through the floor), all created through
  `art/attackFx.ts` so a preview's clip and cancel reach them like any Graphics. Blend follows
  what a thing is: light and energy are `ADD`, smoke and dust are `NORMAL`, and the meteor's shadow
  on the floor is `MULTIPLY`, so a bright ground plane still darkens under it. Particle sizes
  are chosen in pixels against the texture they scale (a 128px glow at scale 0.2 is a 26px
  tongue of fire, not a 96px balloon), smoke and dust sit at mid values rather than near-black
  so they read against the dark arena (Landau's pair in greys; the meteor's dust in the move's
  own color lifted to a pale, so its whole cast is one quasiparticle's color), and emission
  rates run through `FxSpout`, which
  integrates a per-second rate over the scene clock so a stream is the same density at any
  frame rate. Every emitter is left at the origin and fed explicit world points, since an
  emitter's particles live in its local space and a trail has to stay in the air where it was
  left rather than follow the falling mass that shed it. These textures are plain canvas
  textures, never `RenderTexture`/`DynamicTexture`, so a lost WebGL context re-uploads them
  like any loaded image (`DEVELOPMENT.md`'s context-loss test).
- **Every ordinary move renders its own distinct silhouette, one per move class** -- and each
  ordinary move is one `MoveClass`, so this is one animation per move, not just a color swap.
  Identity rides on shape along four orthogonal axes: topology/count; path geometry (the
  standard up-bow for most, *straight* is phonon's alone, *down-bow* heavyFermion's alone,
  *mirrored double-bow* majorana's alone, no path at all for the rings); timing signature
  (smooth, stutter, mid-flight snap, discrete steps, breathing, slow lumber); and rotation
  sense (continuous spin belongs to vison alone; flip and braid rotate only in discrete
  steps). Every shape owns at least one axis value exclusively, so the set stays mutually
  distinguishable with hue removed. The roster (`EFFECT_STYLE` in `art/attackStyles.ts`,
  drawn in `art/attackShapes.ts`):
  **bolt** (Electron Pulse) a fast focused shot, a glowing head trailing a comet tail;
  **lattice** (Phonon Beam) a straight dotted line of lattice sites snapping in, then one
  longitudinal compression pulse running down it, sites bunching and brightening at the
  pulse -- the weakest move in the game, landing the smallest impact;
  **wave** (Magnon Wave) a smooth transverse sine ribbon with a bright head envelope;
  **combwave** (Electromagnon Drive) that ribbon grown short dipole teeth alternating side
  with the wave phase, bristly against magnon's smooth curve;
  **helix** (Helical Lock) two continuous strands 180° out of phase with white node dots at
  their crossings, one crest pattern drifting forward and the other backward;
  **ring** (Plasmon Resonance) two chasing wavefronts expanding toward the target;
  **flip** (Ferron Switch) a double-headed polarization needle snapping 180° between up and
  down in discrete flips, landing locked reversed with two opposed arrowheads kicking out;
  **hop** (Triplon Surge) faint dimer pads fading in along the path and a bright triplet
  packet hopping pad-to-pad in discrete jumps with visible dwells, never a glide;
  **sever** (Spinon Swap) a singlet bond stretching, thinning at the middle and snapping --
  the far half flies on to the target, the near half recoils into the caster;
  **vortex** (Vison Loop) a small constant-radius rotor spinning fast as it translates, with
  a loop that flashes and inverts around the target on arrival;
  **rail** (Chiral Current) an edge line stroking itself in along the bow, then bright dashes
  streaming along it single-file, all one way, the rail fading behind the last dash;
  **swell** (Higgs Oscillation) a condensate orb breathing about a thin static reference
  circle, ending in one deep contraction released as the impact;
  **mass** (Heavy Fermion Drag) the slowest shape: a large body lumbering across on the one
  path that sags below the line, motes spiralling in, landing the ordinary set's biggest
  thud (both impact emphases live in `IMPACT_EMPHASIS`, `art/attackEffects.ts`);
  **braid** (Anyon Braid) two compact dots exchanging positions in discrete half-turn swaps,
  each crossing flashing and leaving a small fading arc of phase residue behind;
  **split** (Majorana Split) two dim half-glows on widely separated mirrored arcs
  reconverging exactly at the target, recombination being the impact flash.
  The tight pairs keep deliberate discriminators: combwave's teeth run at least the ribbon's
  amplitude; helix keeps its node dots and opposite crest drift against wave; braid is
  point-dots with residue against helix's continuous ribbons; lattice is strictly straight
  dots with no travelling head against rail's stroked bowed curve; hop draws no path against
  rail's glide on one; swell oscillates hard about its reference circle against mass's
  fixed-size, larger, slower, sagging body; sever is asymmetric where split is symmetric. A
  **burst** silhouette (a loose converge/scatter particle cluster) stays in the shape
  vocabulary and playable via override, with no ordinary class mapped to it.
  Each class also has its own color (e.g. orange for Phonon Beam, red for Magnon Wave). An
  ordinary shape is drawn in two parts. **The ink** (`attackFx.ts`'s `inkUnder`, and `lightAt` with
  `'shade'`) is the shape in its own colour, a little darkened and blended normally; **the light**
  is added over it. Light alone comes out white on white over a bright sky or a pale floor, and
  ink alone looks flat over a dark one, so each world shows the half it needs and the class's
  colour survives in all ten. A class whose own colour is close to black (Majorana) is lifted
  before it is used as light (`effectStyle`). Shapes that cross the whole field fly
  `FIELD_FLIGHT_EXTRA` larger than in a panel's small preview; the windup and the landing are
  sized to a crystal in both.
- The lights are pooled images on the painted textures of `art/fxTextures.ts`, kept with each effect's
  `Graphics` and put out when it is cleared, so a cast makes no new object per frame once its trail is out. The Canvas
  renderer, which would tint each of them on the CPU, draws the same shapes flat.
- Kondo's five self-buff moves (Spin Screening, Charge Screening, Symmetry Cloud, Restoring
  Cloud, Anomalous Cloud) share
  the `'screening'` class's one cast look, unlike Landau's/Skłodowska-Curie's moves below --
  a single expanding wavefront with a fainter white echo (its own `'buffring'` shape,
  reading as an effect enveloping the caster -- deliberately one front where Plasmon
  Resonance's attack ring is two, so the two stay apart even when both play centred in a
  detail pane) tinted Kondo's own rust-orange (`0xe86a44`), played with the caster's own anchor as both `from` and `to`
  (`BattleScene.resolveSelfBuff`) so it centers on them instead of traveling toward the
  opponent, and paired with a plain squash-bounce on the caster's own crystal
  (`flashHit`) rather than the camera shake/flash an ordinary hit's `impactPunch` adds, so
  casting a buff doesn't read as the caster taking damage. The ring is only the cast's
  beat: what it leaves behind is the persistent per-channel aura wrapped around the
  caster's crystal for the buff's duration (`art/screeningAuras.ts`, "Battle status
  effects" above), which is also what tells the three moves apart visually, so the shared
  cast ring needs no `ANALYTIC_SHAPES`-style per-move override for this class.
- Landau's two Analytic moves break the "one shape per class" rule on purpose, each with
  its own sequence rather than sharing whichever ordinary
  `EFFECT_STYLE` shape their currently-tuned quasiparticle carries (`art/attackStyles.ts`'s
  `ANALYTIC_SHAPES`, keyed by move id, not class), and each substantially more elaborate than
  the ordinary per-class silhouettes -- deliberately reading as clearly stronger than an
  ordinary hit, not just a bigger one (`art/attackAnalytics.ts`; both still run on the
  single-beat contract, one counter tween over their `TRAVEL_MS` with `onImpact` on its
  completion). **The beam move** (`skyfallBeam`, `playBeam`) drops a column of light from off
  the top of the screen straight down onto the target: a faint full-height haze and a pool of
  light spreading on the floor telegraph it while a starburst glare grows just inside the top
  edge of the frame (the source is seen, not only its shaft), then the head falls on an
  accelerating curve -- an outer shaft, turbulence scrolling down its length, a white core, a
  hot head with a lens streak across it, throwing sparks -- lands, and burns on the spot for
  the rest of the beat: a ring races out across the floor, embers spray up out of the point of
  contact, dust rolls away along the ground, the shaft flickers, and then it narrows and dies.
  **The eruption move** (`groundEruption`, `playEruption`) opens a fissure in the floor under
  the target: glowing cracks (seeded per cast, drawn as a wide faint stroke under a thin bright
  one) race out across the ground plane over a growing underlight, then the floor blows -- a
  flash, a geyser of light with turbulence streaming up it and fire boiling off its top, globs
  of the move's own energy thrown up under gravity that arc, dim and fall back, embers, a ring
  of dust racing out along the ground and a plume of smoke rising and thinning as the geyser collapses inside the
  beat rather than freezing at full height. Neither takes an attacker anchor at all -- a beam
  falling from the sky and a crack opening in the ground don't originate there. Each still
  renders its light -- and the energy the eruption throws up out of its fissure -- in
  whichever color its own currently-tuned quasiparticle class carries (`EFFECT_STYLE`), same
  as an ordinary move; the smoke and dust are the floor's and keep their own greys.
- **The camera pulls back for an Ultimate.** `BattleScene.pullBack` eases the arena camera out to
  `ARENA_ZOOM_OUT` (0.72) over `ULTIMATE_PULL_BACK_MS` at the cast and back in over
  `ULTIMATE_PULL_IN_MS` from the strike, both on a Sine rather than a cut, so the meteor is first
  seen far out past the field's corner and the nova gathers from a floor wider than the field. The
  HUD fades until the strike and does not move: from the cast until the blast is over a second camera renders the HUD alone at zoom 1 over the arena
  camera, the two splitting the display list by the arena tag (`art/attackFx.ts`'s `markArena` --
  the backdrop, the crystals, their shadows and every effect object carry it; everything else is
  HUD), re-split every frame so a log line or an HP bar redrawn mid-cast lands on the right camera,
  and merged back into one camera when the effect ends (`resolveHit`), so the blast never lies on
  the plates, and the check scripts that walk the display list see it whole between casts. What the pulled-back camera looks at past the field is the backdrop's
  overscan ("Battle backdrop" above), whose bake the zoom resamples: slightly softer in its finest
  lines than at zoom 1, and steady through the zoom. The frame shade carries no arena tag: it frames
  the screen rather than the field, so while the camera is pulled back the HUD camera draws it at
  screen size. A preview never pulls back -- the zoom is the battle's, not the effect's. The
  ultraquantum attacks have a camera of their own ("The Ultraquantum edition").
- Skłodowska-Curie's two Ultimate moves (`ultimateMeteor`/`ultimateNova`) get the same
  per-move-id shape-override treatment (`ULTIMATE_SHAPES`), but run their own multi-phase
  summon→charge→impact→aftermath sequence (`playMeteor`/`playNova`) rather than the shared
  windup/travel/impact beat every other shape (including Landau's beam/eruption) uses --
  about six seconds total (the meteor 6.2 s, the nova 5.75 s), dramatically longer than any
  other move's effect, with `onImpact` firing at the sequence's own strike beat and
  `onComplete` only once the full aftermath -- two seconds for the meteor, 1.8 s for the
  nova -- finishes (see `BattleScene`'s "Ultimate moves defer damage/turn-handoff" in
  `CODEMAP.md`).
  **The meteor** inscribes a glowing rune flat on the floor under the target (sparks lifting
  off it as it is drawn, dust stirring inside it), then comes in from deep space: a point of
  light with a lens flare appears far out at the stage's far point -- off the field's left
  edge near its top, inside what the pulled-back camera sees (below) and clear of the
  turn-order row -- and closes on the target
  over the whole charge, drawn in perspective (`meteorSize`/`meteorProgress`: its apparent
  size and its progress across the screen both go as one over one plus its depth,
  `METEOR_FAR_DEPTH` deep to start), so it hangs small and far for most of the phase and
  swells and sweeps in over the last stretch the way a thing falling out of the sky does. It
  is a ball of the move's own energy -- a hot core under a roiling skin (two orb layers
  turning against each other) in a halo of its light, lightning crackling off it, sparks
  orbiting it -- stretched along its own motion by how fast it is going and shedding a trail
  of light that hangs where it was left, while the rune flickers faster and the ball's shadow
  on the floor comes up out of nothing as it nears. It arrives exactly as the charge ends,
  so that `onImpact` (the damage, the crystal's flinch, the shake) fires on the frame of
  contact rather than before or after it: the swelling, accelerating close is what reads
  as a strike rather than a thing floating down. The meteor takes the same overridable floor
  the eruption does (`groundDrop`) and an `UltimateStage` saying where its far point is (a
  battle's arena corner, a preview stage's own corner), so it plays on a preview stage's
  floor line and crosses the stage diagonally. The slam's fast part is the impact phase's
  own: the ball flattens into the floor and is gone inside a contact flash, a shockwave ring
  races out across the floor, a burst of rays and a lens streak cross the point of contact,
  and globs of the ball's own energy are thrown up under gravity to arc and fall back. The
  ground breaks under it ("An Ultimate breaks the ground", below). Its fire is born on the
  frame of contact and lives on its own clock (`METEOR_BLAST_MS`, 1.5 s) across the impact
  phase and into the aftermath, drawn by both against that clock so the handover is
  invisible: a fireball leaps out of the contact point and burns down inside its smoke, small
  enough that the smoke, the slabs and the crystal read around it; a hemispherical front (the
  shell texture cropped to its upper half, standing on the floor line) races out under it at a
  blast wave's pace -- radius as the two-fifths power of time, Sedov-Taylor, so it leaps out
  and then slows -- and fades with the distance it has travelled, gone at `METEOR_BLAST_R`;
  and embers lift off the crater the whole while. Everything the cast puts on screen is the tuned
  quasiparticle's color -- the summoned mass *is* that quasiparticle, so a Magnon Meteor is
  a red ball under red light and an Electron Meteor a blue one -- pushed toward white where
  it is hottest and lifted to a pale for the dust, never a plain white or grey, so the whole
  cast reads as one quasiparticle. **The
  nova**'s rune stands upright around the target instead, over a growing starburst; its charge
  pulls sparks inward from all around the core, each aimed at it on emit and given exactly the
  speed that lands it there at the end of its life, brightening from the move's color to its
  hot shade as it arrives (streaks of light drawn in behind them, each on its own clock), while
  an accretion disc forms around the core at a tilt to the camera with arcs spinning in its
  plane, so it reads as matter accreting rather than as one ring contracting. The energy it
  gathers is the battlefield's own: the sparks are born all over the visible floor (the
  `UltimateStage`'s floor -- from the target's own floor line down to the bottom of the
  pulled-back arena and across its width, or along a preview stage's bottom), streaks of
  light climb from floor points to the core on their own clocks, and the floor is lit from
  beneath as it drains; over the last tenth of the charge what is still coming in is drawn
  into the core, so nothing is left mid-flight for the blast to cut, and in the last
  `NOVA_COLLAPSE_MS` (190 ms) the core falls in on itself, to a fifth of its size. The core, its halo and
  the accretion disc are built once by the charge and carried through the impact and the
  aftermath rather than rebuilt per phase, so the centre never blinks. The blast is a flash
  and then a dense sphere of the move's energy, born on the frame of the strike and living
  on its own clock (`NOVA_BLAST_MS`, 1.25 s), thin enough that the crystal inside it is seen, across the impact phase and into the aftermath,
  growing out of the centre at a blast wave's pace (radius as the two-fifths power of time,
  Sedov-Taylor): two orb layers turning against each other under a slowly turning plasma
  skin, with a hotter heart that dies faster than the rest, its limb a shell of its own
  color with a hotter, thinner one just inside for thickness, and the accretion disc blown
  out with it -- starting at the radius the charge left it and riding the front once the
  front has passed it -- as a ring in the same tilted plane so it reads as a volume rather
  than a flat ring, all fading with the distance travelled and gone at `NOVA_SHOCK_R` -- a
  front that fades by radius rather than on a clock, so a leveled repeat fades at the same
  relative distance -- with a lens streak clean across the field, rays, sparks flung out in
  every direction and glowing gas billowing outward that lingers as the remnant while the
  core, still burning at its heart through the blast, cools from its hot shade into the
  move's color and shrinks away over the aftermath. The nova follows the meteor's color rule: its core,
  flash, shockwave and streak are the tuned color pushed toward white, never plain white, so a
  Magnon Nova is red through and through and an Electron Nova blue. A whiff (any wrong answer in `showUltimateQuestions`) still plays the same
  summon/charge phases, with one tell -- the meteor stalls on its way in at
  `METEOR_BREAK_T` of the charge and its light goes out of it, the nova's core pulse goes
  slack across the last stretch -- and then takes the summoned mass apart in mid-air rather
  than striking with it, in one flat grey: the meteor's light dies, the ball dims and shrinks
  behind a puff of grey vapour and fragments of it drift outward, turning, and go out, still
  far out over the field; the nova's infall runs backwards as grey streaks and sparks
  streaming out. Nothing
  reaches the ground, a fizzle cue plays instead of the blast, and there is no
  shockwave, broken ground, crystal flash or camera shake. Each phase creates and destroys its own objects;
  what a phase leaves behind on purpose is its emitters' last particles (`fxRetire` stops
  emission and destroys the emitter once its longest-lived particle can have died), so a trail
  of smoke hangs in the air over the impact and embers are still rising when the aftermath ends.
- **An Ultimate breaks the ground** (`art/wreck.ts`). What the owner asked for is destruction with
  weight, so what is thrown is stone on ballistic paths that falls back and lies there, and what
  stands is dense smoke and not a glow. In order: the light goes out of the land over the last
  moment before the hit (a dark veil under the crystals); one short flash (50 ms) in the pale of the
  move's color; the field held for `ULTIMATE_HOLD_MS` (120 ms, twice an ordinary strong hit) with the
  land dark and the first cracks alight; and then the cracks run out, the slabs fly, and the camera is
  kicked by up to 24 px of the arena, a kick that dies away and never shows what lies past the
  painting (`kick`). The struck crystal is thrown back, turned and pressed down, and comes home over
  760 ms (`flashHit`). The cracks cool from white through the move's color to a dark split with an
  ember in it. There is one flash to a strike, and
  the strikes of a cascade before the last have less than half of its strength. With `prefers-reduced-motion`
  the flash and the kick are a quarter of theirs.
- **The ground heals with light** (the owner), the same way in the original worlds and in the
  ultraquantum ones (`Wreck.heal`). The light comes back into the cracks, they close from their far
  ends toward the middle, the dark first and the thin light after it, the slabs go back upright to
  where they broke out and sink into the ground, and one soft ring of light runs out over whole
  ground. It begins 560 ms after the hit, or 1150 ms where smoke and dust stand over it, and the ground is
  closed 1750 ms later. No crack is cut off or only fades. The Canvas renderer has no triangles to close a picture
  from its rim, and there the cracks are drawn in toward the middle. An ultraquantum attack keeps the
  turn until its ground is whole, and after an ordinary one the healing may go on into the next turn
  (`linger`). In a cascade the last strike heals, and the earlier ones give way to the next. On a panel's
  stage the next loop begins before it.
- **How each of them breaks it.** Each breaks the ground in its own way (`BREAKS`). **Meteor**: jagged rays from one point, a crater,
  stone thrown up, a column of fire that turns into smoke, and a wall of dust. **Nova**: the slabs
  come loose and hang in the air while it gathers, and are blown away to all sides, over two rings of
  cracks. **Cataclysm**: six long chasms with light in them across the land, and slabs that stand up
  high. **Maelstrom** has a crack that winds and stones that go around, and **Weave** three cuts that
  cross. These two are not Ultimates, so their flash and kick are small.
  All of it is made hidden while the attack gathers, and the frame of the hit only places it. Every
  piece has a path that is worked out from the time alone, without particle emitters, so the wreck
  stands still with the held field. What lies on the ground goes under the crystals (`fxGround`).
- The full beat, in order: a ~90ms windup at the attacker's own position -- sparks pulled
  *inward* to a brightening core, an inhale, so brightness peaks exactly on the frame the shot
  is released -- the travelling effect itself (`art/attackShapes.ts`'s `TRAVEL_MS`, 340-550ms
  for the ordinary shapes -- mass is the slowest at 550ms, bolt the quickest at 340ms -- and
  640ms/600ms for Landau's beam/eruption, which fit a telegraph, a strike and a die-away
  inside their one beat), then a fire-and-forget impact shockwave
  (~260ms) at the target: a soft flash, a wavefront, and ten tapering debris slivers seeded per
  impact so none of them reads as an evenly spoked asterisk. When the landing shape knows which
  way it came in (a travelling head hands over its own arrival heading, a beam comes down, an
  eruption comes up) the debris throws into the hemisphere away from it, ±70°; a ring, a
  self-buff, swell's release and split's symmetric recombination supply no direction and stay
  evenly radial. On top of that
  `BattleScene.impactPunch` layers the target crystal's scale-squash (`flashHit`), a small
  camera shake (`0.006`, kept subtle since the field's background is solid black right up to
  the canvas edge), and a brief pale lift of the whole field -- deliberately dim and short
  (`liftField(70, 0xe1e8ff, 0.25)`: 70ms from a quarter of full strength; the Adapted's reshape
  and a finale stage's entrance use the same helper at 0.4 over 180ms and 160ms, in teal and pale
  violet), since a full-brightness white flash washes the field out for
  long enough to swallow whichever silhouette just landed, and costs most on exactly the
  flashiest moves. `BattleScene`'s `TURN_GAP_MS` (300ms) runs from the
  landing, not from the cast (`resolveHit` resolves a move inside its animation's own
  `onImpact`), so it has only the 260ms impact shockwave left to cover plus a beat to read the
  log line -- the windup and travel ahead of the landing are outside it, and a slow shape no
  longer eats into the gap the way a cast-relative one would. Retune it against `IMPACT_MS`
  rather than against `TRAVEL_MS`. A leveled move (below) repeats the whole beat several times
  but wires only its last repeat's landing to `onImpact`, so the gap still starts from the final
  hit; the earlier repeats' decoration is what overlaps the next turn's own windup.
  An ordinary shape is drawn fresh each frame with a `Graphics` object cleared and redrawn
  every tween tick (same pattern as the overworld's per-frame ground mesh), then destroyed on
  arrival/decay; the four spectacle moves reposition their textured images and feed their
  emitters on the same tick.
- **A leveled move (Feynman's move-leveling, §5, World 7) escalates its own animation into
  several overlapping, growing repeats of the same single hit** -- purely presentational, since
  the real power bump (`MOVE_LEVEL_MULTIPLIERS`, a flat 1.5x/2x/3x) is already folded into the
  hit's own damage math upstream of the animation; repeating the animation never repeats the
  damage. Applies uniformly across every shape family, ordinary, Analytic and Ultimate alike --
  nothing is exempted. Trigger count scales with level: Double=2, Triple=3, Infinite=4 (a
  finite cap that reads as "a cascade, too many to track" rather than a literal unbounded loop).
  Each successive repeat renders visibly bigger than the last (`LEVEL_TRIGGER_SCALES`, `1,
  1.25, 1.5, 3.5` -- a real multiplier on every shape's own stroke widths/radii/lengths, not
  just impact-sfx volume, while particle counts and emission rates follow it only up to
  `QUANTITY_CAP` (1.6), so a 3.5x repeat is three and a half times the size and not three and
  a half times the particles) and starts a bit after the previous one begins rather than after it
  finishes, so the repeats visibly overlap instead of playing back-to-back with gaps. The
  stagger differs by shape family: an ordinary/Analytic shape (every single-beat silhouette)
  staggers at 40% of its own `TRAVEL_MS`, so a fast bolt cascades quickly and a slower mass or
  beam more deliberately; meteor/nova instead use a fixed 650ms real-world delay between repeat starts,
  since their own `TRAVEL_MS` describes a whole multi-second summon->charge->impact->aftermath
  sequence rather than a single silhouette's travel time -- a percentage of it would stagger
  repeats by seconds. A leveled Ultimate plays its full multi-phase sequence once per repeat
  (each one bigger than the last) rather than a cheaper single-bigger-impact substitute, so a
  level-3 Ultimate takes noticeably longer than an unleveled one (measured: roughly 7s for a
  4-repeat meteor, versus ~5.2s unleveled) -- accepted as a deliberate tradeoff for Skłodowska-
  Curie's own flashiest tier rather than something to shorten. Only the LAST repeat is wired to
  the real `onImpact`/`onComplete` a caller passed in (BattleScene's actual damage/log/win-lose-
  check/turn-release); every earlier repeat is fire-and-forget decoration, so the escalation
  never multiplies real damage or fires `checkEndOrContinue` more than once regardless of
  trigger count. Only the *player's* own leveled moves escalate -- an opponent's copy of the
  same move id never carries a level (Feynman's leveling is the player's own save state), so a
  wild/rival casting the same move always plays the plain, single-trigger animation.
- Each attack also plays a procedural one-shot sound on launch, keyed to its silhouette's
  own sound family (`audio/sfx.ts`'s `playAttackSfx`: the zap for the focused/discrete
  travellers, the noise-sweep whoosh for the wave/wavefront shapes, the rumble for the
  massive cluster shapes; beam/eruption/meteor/nova keep bespoke cues of their own) and an impact thump scaled by the
  quasiparticle-mismatch multiplier (`playImpactSfx`, 2x on a mismatched hit, 1x otherwise)
  on arrival. The Analytic attacks, the Maelstrom, the Weave and the Ultimates land with a **blast**
  of their own in its place (`audio/blasts.ts`): a sharp crack, a body of driven noise, a drop into
  the deep, a rumble with stone falling in it, and the room answering. The loudspeaker of a phone
  gives nothing under 200 Hz, so all of it goes through a curve that saturates, with the deep thinned
  and the middle lifted behind it, and at least half of the energy of a Meteor is over 200 Hz. The
  tiers are heard: at the hit a basic attack is at -20 to -18 LUFS, an Analytic one at -16 and an
  Ultimate at -9 to -7. The build-up of an Ultimate runs all of the way to its strike and breaks off
  `BREATH_MS` (150 ms) before it, the score falls to almost nothing there, and the blast comes out of
  that silence. Each has its character: the Meteor is stone on stone with rock coming down after it,
  the Nova a whip of white air, a falling tone and a second front, the Cataclysm three cracks of
  lightning and thunder that rolls away. In a cascade each blast gives way to the next.
  Every cast dips the currently-playing
  music track's volume for the beat's duration (`audio/music.ts`'s `MusicEngine.duck`) so the
  hit reads clearly over the score before the music comes back up.
- **Noether's/Feynman's/Kondo's/Landau's/Skłodowska-Curie's own detail panes loop this same
  real effect** (`art/moveEffectPreview.ts`, "List+detail panels" above and "Landau in the
  overworld"/"Skłodowska-Curie in the overworld" below) rather than a static icon, on a
  **preview stage**: the recessed, bordered block at the top of the pane, which the effect is
  clipped to (`art/attackFx.ts`'s `setPreviewClip`) so a demonstration reads as playing on its
  own little screen instead of spilling across the panel and the room behind it. A move whose
  real cast crosses the field (`attackEffects.ts`'s `travelsAcrossField`) demonstrates that
  whole beat there -- the caster's windup low on one side of the stage, the silhouette's
  flight, the impact high on the other, on the battle's own low-left-to-high-right diagonal
  flattened to the stage's proportions (`moveEffectPreview.ts`'s `FLIGHT_*` fractions). The
  moves that summon themselves where they land (Landau's beam/eruption, Skłodowska-Curie's
  meteor/nova) and Kondo's self-buffs, cast by a crystal on itself, have no crossing to show
  and play on the single point the pane hands in. A detail pane has no crystals of its own to
  follow, and a fixed point is a perfectly good anchor, it just never moves. Landau's two and
  the meteor are the exceptions that need a *ground* as well as a point: in a battle the
  beam's column stops at the defender's own centre and its pool of light spreads on the floor
  `GROUND_DROP` below, the eruption's crack opens in that same floor under the same body, and
  the meteor's rune lies on it and its slam lands on it. A stage has no body standing in it,
  so those play on the stage's own floor line (`moveEffectPreview.ts`'s `GROUND_LINE_Y`, a
  fraction of the stage height per shape) with that extra drop set to zero
  (`attackEffects.ts`'s `TARGET_ONLY_GROUND_DROP`): the beam lands on the line rather than
  ending flat in mid-air where a defender would have been, and the eruption's expanding floor
  rings spread along it with room to grow inside the stage. The two Ultimates also take an
  `UltimateStage` from the pane (its top-left corner for the meteor to come in from, its
  bottom as the floor the nova gathers from), where a battle hands in its own arena. `playAttackEffect`'s own Graphics normally draw at depth 58-61 (tuned for
  `BattleScene`'s background); a guardian panel's own dialogue container sits at depth `100`
  (`OverworldScene.ts`/`HubScene.ts`'s `showXPanel` convention), which would otherwise draw over
  (hide) the preview entirely, so `playAttackEffect`'s own `depthOffset` parameter (default `0`,
  every `BattleScene` call site unaffected) shifts the preview's Graphics comfortably above it.
  Each preview also carries the player's own real `MoveLevel` for that move (`getMoveLevel`) into
  `playAttackEffect`'s own `level` parameter, so a leveled move's preview escalates into the same
  multi-trigger, growing-size cascade a real leveled cast plays (the escalation rules above)
  instead of always showing the flat unleveled loop -- a still-unbought move (Noether's own rows)
  is simply never above level 0, since leveling requires already owning the move.
  A preview leaves the music alone, whatever shape it plays: the dip belongs to a real cast,
  and one fired every few seconds for as long as a panel is open would read as a fault in the
  score rather than emphasis on a hit.
  **The loop follows the selection.** Picking another move in the list beside the pane, another
  quasiparticle for it, or another carried level cuts the play in flight that instant and starts
  the new move from its first frame -- a beam half-fallen or a meteor half-summoned is gone at
  once, never left to finish before the chosen one begins, and two plays never draw on one stage
  at the same time. A rebuild that changes nothing on the stage (a purchase, a page turn, a
  picker row highlighted but not yet committed) leaves the loop running where it was
  (`moveEffectPreview.ts`'s `sameDemonstration`, which keys on the pane's own caption as well as
  the class/shape/level, so even two moves that look identical -- Kondo's five screening rings,
  where Feynman's pane or the Lab's Moves station casts them --
  restart when the player switches between them). `moveEffectPreview.ts` tracks any number of
  independent, simultaneously-looping preview *chains* at once, each identified by its own
  caller-supplied string key (default `'default'`, what every caller lands on, since every pane
  shows one move at a time). `stopMoveEffectPreview()` with no key stops every chain at once
  (every guardian panel's own Farewell/close path); passed a key, it stops only that one chain.

## The Ultraquantum edition

The edition is hidden behind a switch until the owner has played it. The mechanics
are `DESIGN.md` section 11, and the look of the worlds and their light are `WORLDS.md` section 8.

- **It is beautiful, inspiring and exotic**, full of light and never gloomy.
- **No fractures and no cracks anywhere**, neither in the sky nor in the land nor in an attack, with one
  exception that the owner decided on 2026-12-31. The strike of an Ultimate, of the Maelstrom or of the Weave breaks the
  ground of an ultraquantum world, and the ground heals with light at once ("The ground heals with light").
- **Smoothness comes first** ("The cost rule" above). Everything here that draws on each frame is measured
  before and after, also with the processor slowed like a phone.
- **A page on the road never lies across the line at the far edge.** The surveyor's notes and a guardian's words in passing hang
  right of the middle, under the place of that line and over the offer at the pass, at every text size, since a page
  can still be open there (`roadNotes.ts`).
- **It works on a computer, a phone and a tablet** ("On a phone and a tablet" above). Every plate goes
  through `ui/touch.ts`: at least `TAP` (`42`) canvas pixels tall on a handheld (`fingerHeight`,
  `forFinger`), and no line under `NOTE_PX` (`15`) there (`notePx`). Nothing needs a key or a hover.

### The meter

- **A wheel at the left of the player's crystal** (`meter.ts`), 82 wide, from the frame's `LEFT_RAIL` on.
  Its rim is the meter, in three thirds that fill from the top on around, since a right answer fills one.
- Its middle says `UQ` and the number of what the meter holds. A press there begins the state, and in the
  state ends it. What a round takes is said in the message box as the state begins.
- The small round plate with `?` at its upper left, on the same left edge, asks an ordering question. It turns grey when the meter is full
  or the question of the round is used, and a press then says why in the message box. It is not there while
  the ten guardians hold the state.
- The meter comes and goes with the move menu, so it is hidden while a question is read.
- As the state begins, a green number rises once from the player's crystal and says how much larger the life is now, `4x life`,
  `8x life` or `12x life` by the quantum epoch. The bar shows the part that is left and is as full as before. It has
  no parts, since parts are the sign of a mirage, whose every part holds a hit back. A fight that opens in the
  state has no such moment, and nothing rises.

### The offers of the guardians

- **Buttons `Usual offers` and `UQ offers` inside a guardian's panel**, at the foot of the header over the right
  column, up to 124 wide, the shown page on the chosen plate. The panel opens on the second page until the
  player has been through it once (`openOnOffers`). Nothing is pressed outside the frame of a
  guardian's panel.
- One list+detail panel for all of them ("List+detail panels"): the portrait with a line of the guardian, the
  rows, and in the pane the picture, the name, what it does in lavender, the price and the button.
- What is chosen on an ordinary page is chosen on the ultraquantum one too, with the same controls: Feynman's
  row "Swing it at", the quasiparticles under a heading for each attack of Landau and Skłodowska-Curie, the
  active cloud and the active passives, and "Remove" for an impurity.
- An attack is shown in its ultraquantum animation, looping inside the stage, seen by a camera that stands
  still (`ultraquantum/smallStage.ts`). Its sounds play, and the music stays as loud as it is. The stage is `TUNED_MOVE_STAGE_H` tall. It is
  lower where a row of levels or a long text stands under it and at the largest text size, and `DETAIL_STAGE_H` on a
  phone and a tablet, where the button for a finger is higher. The buttons change between the two animations of the same attack, since the row that is chosen stays chosen. A cloud and a passive around the player's crystal, a crystal as
  itself, and an impurity inside the player's crystal.

### The light of the worlds

- **Every world is one step brighter than the one before**, in the land, the road and the sky alike. In
  lightness (0 black, 100 white) the road goes from about 45 in World 1 to 99 in World 10, and the brightest
  of the land from 50 to 95 in World 9. In World 10 the land stays at 86, so that the road
  is whiter than it. The dark tones are violet and blue and never a warm grey. The white light stands
  clear of the great volcano in Worlds 8, 9 and 10 (`SkyTones.sunX`).
- The colours of an ultraquantum world are ramps of five colours, read by the brightness of what is drawn
  (`look.ts`). Crystals, guardians, golems and qumatessence keep their own colours.
- An ultraquantum world is recognized by its own land: the palms, the glacier, the canyon, the lava as
  rivers of rose and white light. One white light with soft rings stands in every sky, and an aurora hangs
  over the horizon. The road is the calmest surface and has no pattern. The two branches of World 1 are blue and violet.
- **The aurora is the theme of all ten worlds** and of the title. It is a curtain of fine rays with folds,
  its lower edge bright and its height changing along it (`paintAurora`). It is stronger and turns to teal and
  violet in the pale worlds 7 to 10, where a white one would not be seen.
- **Bloch's map on this road** is the same country in the light of these worlds, from the night of World 1 to
  the snow of World 10 (`mapLook.ts`). The waves on it are the interference of one wave from each world.
- Near a pass the colours of two worlds meet half way, so the worlds stay joined.
- A guardian stands before a glow of deep blue (`hillLight.ts`), so that the network and the halo show on a
  pale road. In the morning the hill has the light of the original worlds.
- Blue and violet move over the land once in about a minute. The sky and the road stand still. The sky, the
  light on the hill and the door are painted once.

### The two forms of a guardian

- **The mirage is a network.** Its nodes stand where the real figure is brightest, each with a white
  heart and a ring in the guardian's own colour. Its links are blue and violet, groups of nodes light up in
  turn, and signals run along the links. The real figure itself is not drawn. It must be known at once from
  its shape.
- **The ultraquantum form is the real figure in a halo**, thin ribbons of light in the guardian's colour
  that wind up around it and close over it, mostly behind. It is the flame of the state made quiet, about four times slower, and it gathers from
  close by only (`HALO_INFLOW`), without a body and without a pool on the ground.
  It has no nodes and no links, and it stays inside the box of the figure, so no panel needs more room.

### The bar of a mirage

It has one gauge for each slot, with the name of the crystal it stands as at the right. The line under it
tells the next attack, at `notePx` size, and wraps before the figure. With each slot a part of the network
goes dark, and it lights up again when the slot comes back.

### The pages of the notebook

The plates of the edition are light on a clear stone, in blue, violet and white. A page on a guardian shows
the figure with its halo, and a page on a mirage shows the network. Versions of one page are tabs at the
right edge of the panel, `60` wide, so "Epoch" and its number stand on two lines and all tabs of a column have
one size. An empty page, without a number, always stands behind the last one that is written. The golden spiral is
the sign of the Fibonacci anyon, on its button, on the ground and in its attack. The console of the Lab has
rows of four, and of five when there are more than eight stations, so it never has a third row over the names
of the guardians.

### The ultraquantum page of the move menu

- In the state the move menu gets a first page, `ULTRAQUANTUM`, before the pages of "Battle move menu"
  above. It holds the upgraded attacks.
- Each attack shows its Power at the right like a normal one, as in `Pwr 21`, or `!!4x Pwr 21` with the type advantage, and
  on a line under it what it takes from the meter, as in `takes 20`. The Power has the level and the factor of the quantum
  epoch in it and is the number of the Lab's Moves and of the guardians' panes. In both forms the number at `!!` multiplies the Power
  beside it, 2 for a normal attack and 4 for an ultraquantum one (`DESIGN.md` section 11), so the two forms of an attack
  can be compared in the menu.
- A row is as tall as the taller of its two sides, and a name of one line stands in the middle of it.
- A move stands in the menu once, in the form chosen on its switch. The ones in their normal form are on their own pages.

### The switch between the two forms of a move

- **Two plates side by side, `Normal` and `Ultraquantum`**, the chosen form on the chosen plate, under the name of the
  move on its stage. It is one builder (`addFormSwitch` in `ultraquantum/moveForms.ts`) with the look of the page buttons
  (`addPageButtons`), so it is the same in the Moves of the Lab and at a guardian. No other pair of buttons has these two
  words.
- One press changes the form, and the whole pane shows it: the animation, the name with UQ in front, the row in the
  list, and the gold line with the power and what it takes from the meter. At Kondo that line says whether the cloud
  holds against ultraquantum hits, and what the cloud does stands on his other page and in the Lab.
- A move without an ultraquantum form for the present crystal has no switch. In the Lab a blue-grey line stands in its place, with
  the guardian who can give it one, once that guardian sells it.
- The line under the title of the Moves says that a UQ move is a normal one outside the state, as soon as one is in the list.

### The tips

- The tips of the edition use the popup of the original ones (`showTipPopup`, "Contextual tutorial tips"
  above), in the overworld and in the Lab.
- During a fight they use the frame of the ordering panel (`showNote`), `560` wide instead of `720`, with the
  title in gold, the text, and one plate "Got it". No scrim lies behind it. The wheel of the meter stays in
  sight at its left, and it shines while the meter or the state is explained. The menu waits meanwhile.
- **The third stage of the last fight is a picture first.** No menu and no text stands on it until her wings
  are open and she has stood there alone for 3.5 seconds. Its text then lies along the lower edge, as wide as
  the field and at most `LOW_H` high, so that she and the ten worlds stay in sight over it. What does
  not fit is set smaller, on a handheld not below `NOTE_PX`.
- Every text fits on a phone at the largest text size, in English and in Finnish.

### The ordering panel

- It has the frame and the width of the other battle questions (`QUESTION_PANEL_W`, "Analytic question
  panel" above).
- Its three options are three plates, and each gets its number, 1, 2 or 3, as it is pressed. The last one
  pressed can be taken back.
- **1 is red, 2 is green and 3 is blue**, so that the three are easy to tell apart. The number stands in
  the coloured circle, so nothing depends on the colour alone.
- After the answer, right or wrong, the panel shows the three in the right order with a short explanation
  under them (`why` in `orderingQuestions.ts`), until the player presses `Go on`.
- The last question of the story uses three plates too. Whatever is pressed first, the three light up
  together, since every order is right (`WORLDS.md` section 8).

### The whirl

- **A flame of light that covers the crystal for as long as the state lasts** (the owner, 2026-12-31). It is widest low around
  the crystal and closes in a living tip above it, about three crystals over its middle. Its own light is made of three
  ribbons that turn around it, each with a white core, so it is a whirl and a flame at the same time.
- **It has the crystal's own colour as light** (`flameOf` in `whirl.ts`): the hue is kept, a dark crystal gives a bright one, and no colour
  is paler than `PURE`, since a pale one is not seen on snow or before a bright sky. A grey crystal leans to the blue of steel.
- **Behind the crystal stands the body of the flame**, four soft layers of its colour whose edges lick out at the sides. They are
  painted and not added, and they are what shows the flame over a pale road.
- **It gathers from the ground around it.** Nine streams of light run in over the ground, turn as they come and rise into the
  flame. They lie flat in the perspective of the ground (`FLAT`), with a soft pool of light under them, and crests of light run along them to the middle. On
  the ground they are wound less than in the flame, so that one sees them run in and not only turn.
- **Everything in it moves inwards and then up**: the streams come in, the ribbons climb, brighter surges run up along them, and
  rings close in over the ground and climb from there. A ribbon climbs to the eye only when it is wound against the way it turns.
- The tongues are not equally tall and the tip leans from side to side, both in step with the film, so its loop has no seam.
- The glow and the light inside it have the shape of the flame too (`FLAME` in `shaft.ts`). No straight column of light stands in it.
- The state begins with a tall flame of light and three rings that run out over the ground.
- It has one half behind the crystal and one half in front, so the crystal stands inside it. Only ribbons, streams and rings pass in front.
- It is painted once, as a film, and only played back, so a frame of the state draws images and no paths. A cell is 300 by 264 pixels, wide enough that no stream is cut, and a film takes 11.4 megabytes.
- Where the room over the crystal is low, `addWhirl` makes the flame lower on the same foot, as in the Lab, where it ends under the title of the room.

### Names of ultraquantum attacks

The name has UQ in front, and Infinite is shortened to Inf. there, as in "UQ Inf. Electromagnon
Cataclysm". The names of normal attacks do not change. The two new attacks have the quasiparticle in
front like the others, as in "Magnon Maelstrom" and "Magnon Cataclysm".

### Animations and the camera

- **The ultraquantum form of an attack has a more epic animation than the normal one**, and it can be
  longer. An ordinary attack hands the turn back after about four seconds, an Analytic one after five to six,
  an Ultimate after eight to nine, and only the light on the land glows on after that.
- **It shows the physics of its quasiparticle.** Spinons separate over the whole land, a vison leaves a loop
  that turns the sign of what passes, a chiral mode runs around the arena in one direction, anyons braid. It
  is drawn as lines of light with a white core, over fronts that cross the land, and the climax rises.
- **The light on the land lies under the crystals**, so they keep their own colours. A form lights the arena
  with two layers, and Higgs, Maelstrom and Cataclysm with four. With the processor slowed four times, a new
  form is measured beside the normal Infinite Meteor, and it is not dearer.
- **It sounds like the ordinary attack with one layer added** (the owner). The layer is the same in
  kind for all of them (`audio/cueBank.ts`): the cue itself once more on both sides, a little out of
  tune, an octave below, and an octave above as a shimmer whose echoes go from side to side. It
  is 2 to 5 dB over the ordinary form. The launch comes as long before the strike as in the ordinary attack, and the song
  of the form (`sound.ts`) lies under both.
- **The great ones break the ground too**, with the same cracks, slabs and kick as their ordinary form
  ("An Ultimate breaks the ground"), larger and without smoke and dust, since the air stays clear. It heals
  before the turn goes on.
- **The camera takes part in it.** It comes close while the light gathers (zoom `1.3` to `1.4`), goes far
  back at the strike (`FAR_ZOOM`, `0.55`, where a normal Ultimate stops at `0.72`) and returns before the
  turn goes on. When the enemy is hit, the far view stands a little to the right, so that the crystal is
  nearer to the middle. It returns to the zoom at which the fight rests, which is `0.7` in the last stage of the
  finale (`restAt` in `camera.ts`).
- **The arena goes on past its painting.** To the right, where the camera goes farthest, it is the land itself, in the
  same perspective: a mirror there gives the sea a vertex. To the left and above it is the mirror image of
  the painting, and so it is on the right in the land of the last Lab and where the land is level. The mirrored sky goes over into the plain colour of its top (`SKY_FADE`), so there is never a second sun.
  The camera never looks past it (`WIDE`), a shake included. These pieces show only during an attack. What a stage
  lays over the arena has to reach as far: the dark corners and the smoke of The Quantum Adapted go out with the view, and its
  network goes on over the mirrored land.
- **Mist rises over the land during an ultraquantum attack** (the owner). It lies thick on the horizon, at the sides and in front, and is
  open around the two crystals, so the light of the attack stands out and the far land sinks into the air. It has the colour
  of the air of the world on the horizon and is deeper in front. It is under the crystals and under all light, comes as the
  camera leaves its rest and goes as it returns. The air of a world and of a normal attack stays clear.
- **The attack has the whole screen.** Menu, bars, text, meter and turns fade at the cast. The bars and the text are back
  with the hit that they show, and the menu with the next pick ("Battle move menu" has the rule for all attacks). None of them moves or
  changes its size, also on a phone.
- **A strike sends waves over the land.** A crest is a circle on the ground seen in perspective, with a
  white core in the light of the quasiparticle. Several crests run as a train, one wavelength apart. The
  light along a crest is that of two waves meeting, the one of the hit and the one of the attacker: where
  their two ways differ by half a wavelength it is dark. A crest fades before it reaches the eye.
- **The sky and the land light up**, with veils like an aurora over the horizon. A pale light is held
  lower than a deep one, or the picture turns white. The air stays clear: no sparks and no dust.
- **UQ Higgs Oscillation** takes about 4.3 seconds. A ball of light breathes about a still white circle,
  its rest size, and flies. Where it strikes, a dome rings around its rest size and calms down, since the
  size of the order parameter is what oscillates.
- **UQ Cataclysm** is the climax of a fight. It takes 10.8 seconds, and 12.9 as an Infinite one.
  - Shafts of light rise from the land and come down from the sky, and rings close on both.
  - The sky opens as a rose of interference, the pattern of ten plane waves as in a quasicrystal, with its
    twin on the land. A sun grows in the middle of it.
  - Everything is still for a moment, dark and with one point of light. Then the point falls.
  - Each meeting sends a wave over the land and another over the sky, with a curtain of light as its front.
    A level of Feynman adds a meeting, larger than the one before.
  - At the last one a dome opens over the whole arena, the rose fills the sky, and rings climb a pillar of
    light into it.
- **In the last fight the camera moves back** from stage to stage, and the HUD keeps its place and size. The
  player's crystal and the opponent are both seen whole: her wings lie over the upper half of the picture, and
  the crystal stands free below the left one.
- **The being of the last fight** (`mind.ts`) is one figure in the form of a phoenix.
  - Her body is energy that rises from violet at the tail to gold at the head. The crystals in it are soft
    facets and no more. The crest and the beak are clearer.
  - Each fan of feathers and each plume of the tail is made of the real compounds of one world, painted as
    everywhere in the game. They are violet and dim while the world is closed, and in its colour when it is
    lit. World 1 is at the tip of the left wing and World 10 at the tip of the right one.
  - The ten worlds are seen in the wings. Each picture fades at its rim into the feathers, in their colour,
    and has no frame.
  - A network of nodes and links goes through all of her: from the tips of the feathers through the worlds to
    her shoulders and her heart, and down the tail. Light runs along it. Its lines have a thin violet edge, so
    that they can be read on crystals that shine.
  - Along the tail the crystals dissolve into strands of light, and each plume ends in a small burst of nodes.
  - She rises with her wings lowered and opens them, while the crystals of the second stage fly into her
    feathers.
  - A mistake closes all worlds from the last to the first, and the road begins again.
- **The mind of the second stage** (`thought.ts`) is a network that fills most of the picture behind the
  player, a relative of The Quantum Adapted that is in order.
  - Three shells of nodes lie around a bright heart, rose, violet and blue from the inside out, and turn slowly.
    The links lead and the crystals follow: they are small, clear as glass and in the colours of the net, with no
    dark outline, so that the player's crystal is the only solid one in the picture.
  - The links are painted and not added as light, so that the net keeps its colours where many of them meet.
  - It is thin around the player's crystal and its plate, and nothing of it reaches out to the player.
  - Waves of light run into the heart and out again, faster before it strikes.
  - Three of its nodes carry a light and strike. They are larger than the others, glow in the colour of the world of
    what they host, colour the links around them and the one to the heart, and have no sign on them. They move,
    tilt and take the waves with the net like every other node, and nothing in the net stands still.
  - As a round begins the three lights leave the heart and run along the links to their nodes. A lit node is never
    far back in the net, always clear of every plate and of the player's crystal, and never in front of the heart
    or below it. Before its node comes to such a place, a light runs on along the links to one that is coming to a
    free place, in about a second and some eight times a minute for the three together. So the net turns once in
    a minute: at a faster turn the lights would run on all the time.
  - A light that gathers for an Ultimate is half as large again, beats, and stays with its node over the end of the
    round until it strikes.
  - Its crystals grow as its life goes.
  - Its three attacks in a round play one after the other and never together, without the great animations.
- **The last Lab from outside** is a house seen straight from the front and exactly the same on both sides of its
  axis, of the same violet steel and glass as its hall. Its silhouette is two parts that rise to the outside, a sweep between them that hangs through like an open
  fan, five rows of light that follow it, and a low wing at each side. It carries no name, sign or logo.
  The light in the rows is physics: two waves leave the two sides of the ring in step, and it is bright
  where they add up and dark where they cancel (`wave` in `labHouse.ts`). The joints of the steel are the fronts that go out from the
  ring, and the same fronts run on over the violet floor before the house. The frost begins on the path outside, with
  low lights in the floor on both sides of it. The sky is that of the ultraquantum worlds, with its ringed white light on the axis behind the
  fan. Front, wings and sky are painted once and stand still, and they go within one step before the door.
- **The last Lab from inside** has the pale floor of the Lab in the hall and the corridors, a step above violet
  plates. Between two corridors stands one wall of violet steel, one tile wide and only 0.6 tiles high with a line of light on its edges,
  so no wall hides a guardian or the player. The instruments of the room stand small on the ends of the walls, level with the ten or behind them, so
  they hide none of the ten, and large on both sides of the ring and along the outer walls of the hall, the left side as the mirror of the right one. Only the outer walls go
  up to the ceiling, with two rows of lit windows and a post at each fifth tile. The ceiling has five rows of lamps.
  Both walls of a corridor and the floor of its mouth carry a line in the colour of its guardian, and a lamp stands on the end of
  its outer wall: an open ring and thin lines while that one waits, a lit lamp and broad lines once it is calm. So the fork is seen in ten colours from the door.
  On the pale floor thin violet joints draw the fork once more.
  Nothing in it is gold, and nothing floats in the air. The frost is a thin bright
  line on the axis with needles at sixty degrees, and it runs from the path outside into the ring.
- **The great ring** stands at the end of the middle corridor and is seen through the door from the first step on, small and full of light, and it
  grows as the walk brings it nearer. It carries ten lamps, one for each of the
  ten in its colour. Closed it has the blades of an iris with a small light in the middle, and open it is full of light.
- **The panel at the ring** stands at the top of the canvas and takes no scrim, so the crystal under it shows the aura as
  the switch is pressed. Left and Right switch, Space begins and Down leads back.
  A line on the panel says so on every computer, one with a touchscreen included.
- **The Ultraquantum Aura** is the whirl of the state around the player's own crystal, in the Lab and in the overworld. It grows with the crystal and has no burst. Its film is painted one drawing per frame, so the crystal is there
  first and the aura follows. At the Abilities station the crystal is small and low on its stage, so that the whole flame and its streams
  stand on it.
- **An ultraquantum crystal has one quiet ring of light** (`ultraquantum/crystalRing.ts`): a thin ellipse around its middle,
  behind it and in front of it, in the colour of its flame with a white core, so that it shows on snow and on the
  dark road alike. It leans a little and does not touch the ground, so it is not taken for the halo of a passive, and it
  only breathes, so it is not taken for the whirl. While the whirl is there, in the state or with the Ultraquantum Aura, the ring is not.
  An ultraquantum impurity has a small ring of its own. Both are in the Lab, on the road, in a fight and in the
  offers of Dresselhaus, Majorana and Anderson, and the one of the crystal at "Current form" in the Stats.
- **A golem of an Ultraworld or behind an ultraportal stands in the whirl of the state on the road too**, in the same proportion
  as in its fight (`GOLEM_WHIRL`). It has the whole film, without the glow and the light
  inside it, which cost more than the film and wash out the golem before a pale sky. It fades in over 0.9 s once its film is painted. The golem in the panel before the fight has none,
  since the whirl is taller than the panel.
- **The light of that flame is also what holds such a golem together** (the owner, 2026-12-31, `auraLightLayers` and `paintLightThreads` in
  `art/golem/aura.ts`). There is no dark field and no violet. A close field of the golem's own light lies around its grains with the same tongues, ribbons
  with a white core wind up through the body behind the grains, the way the ones of the flame do, and strands run across the
  gaps. The dark field is the picture of decoherence and this light is that of the coherence between the grains, so a golem of the original road keeps the dark one,
  also when the player wears the aura. The field and the strands are painted and not added, the grains keep their dark outlines and nothing of the light
  passes in front of them but the ribbons of the flame, so each one is seen as a crystal of its own before a pale sky and a
  dark one. The Adapted has its network over that light. The same light is on the panel before the fight, in the row of the turns and in the pictures of the tutorial.
- **The wild crystals of the edition stand in the whirl too, and so do the mirages of the Ultralab until they fall**
  (the owner, 2026-12-31), the mirages in the proportion of their fight and the crystals `1.2` times as wide, to be read from
  afar. They share one white film with the broad ribbons of a fight, tinted with the colour of the crystal, and it turns in 0.86 s, half as fast as in a fight. It has the film alone. The mirage in the middle of a road world has
  none, since it does not fight in the state (`DESIGN.md` section 11).
- **The ten of the last Lab** are networks. In the last stage the real guardians in their ultraquantum form make a ring around the wheel of
  the meter, which moves away from the edge to leave room for them. In the ending they orbit around both crystals. The answer uses the light of the arena, and the morning the wheat of World 1.

### The title of the edition

- **The sky** (`titlePicture.ts`) is a dark violet night with an aurora in the colours of the five large crystals,
  from orange on the left over pink, cyan, violet and lime to pink on the right, so that each colour stands over its
  crystal. One great curtain comes over the sky and goes down beside the country, and two weaker ones hang behind it.
  The colours go into each other over pure ones and never over a grey or a brown. All of it is painted once.
- **The country** is in two parts: above it is the one in the ultraquantum light, and
  below the same country in the original game. The interface is sudden, one thin line of white light, and rough on
  every scale like a noisy one, with teeth of 2 to 4 pixels and small grains of each world in the other. It
  bends along the middle of the country, so about half of every world is in each part. There are no rings or
  circles in the picture. The design is the owner's.
- **The name** is white and blue, as in the original game, letter for letter.
- **"Ultraquantum edition"** stands under it in white letters, with the colours of the aurora in their border, in one
  slow sweep from orange to green. Small letters that change their colour themselves are hard to read on the map.
  A thin dark edge and a soft dark ground hold the line off the map, all of it one picture (`paintTitleLine`). No
  spark of the map stands beside it (`besideTitleLine`), since it would flicker there.
- **The crystals** hang higher than in the original game, before the star network and over the country, so that the
  whole map is seen. On a phone and a tablet the back row stands a little closer together, free of the full screen
  button.
- **Everything stands on the middle axis.** The three modes are equally wide, so Superposition Mode is exactly under the
  main button and the row is the same to both sides. Each caption stands under its own mode.
- **The map is a little calmer behind the small words** (`paintWordsShade`): one soft shade, close to the colour of the
  night, lies around the words that have no plate. It has no visible edge, and the map keeps its colours elsewhere.
- Neither title screen has a button for the version. The picture and the line "Ultraquantum edition" say which
  one it is.

### Assumed until the owner says otherwise

- How far `flameOf` deepens a pale colour, and the blue of a grey crystal.
- "Double" and "Triple" stay unshortened after UQ.
- How long the two animations take, how close and how far the camera goes, and everything about their look.
- Maelstrom is a giant whirl of light that closes around the crystal from all sides, wide and flat on the
  ground, so that it does not look like the whirl of the state. Each level of Feynman adds one more ring,
  wider and faster than the one before.
