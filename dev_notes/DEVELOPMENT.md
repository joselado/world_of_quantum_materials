# Development Notes

This file is for whoever is working *on* the game (Claude Code included) --
build/run instructions and where things live. If you're looking for what the
game actually is from a player's perspective, see `README.md` instead; for
mechanics/content decisions see `DESIGN.md`, for visual conventions see
`STYLE.md`, for exact function names and file locations see `CODEMAP.md`
(all three live alongside this file in `dev_notes/`).

## Repo layout

- `dev_notes/` -- this folder: `DESIGN.md` (the living design document --
  world map, type system, battle rules, guardians/story, tech stack, build
  status, scope of this version), `WORLDS.md` (binding: the Decoherence premise, the identity
  of the ten worlds, and the naming/light/escalation rules that hold them
  together), `STYLE.md` (visual/style decisions), `CODEMAP.md` (where
  things live in the code), `LANGUAGES.md` (translations: how they work, the rules and the
  glossary), and `DEVELOPMENT.md` (this file), plus one-off
  `*_BUILD_TASK.md` task briefs. Edit these
  directly as the game evolves rather than starting new docs.
- `game/` -- **active development happens here.** A Vite + TypeScript +
  Phaser 3 project (see "Running the game" below).
- `docs/` -- player-facing docs `README.md` links out to: `playing.md` with everything
  about playing (starting it, the rules, controls, settings, modes), four reference
  pages (quasiparticles/moves, crystals, hybrid materials, guardians),
  `ultraquantum.md` with everything of the Ultraquantum edition, and
  `storyline.md`, a hand-written spoiler walkthrough of the plot on both roads. The
  reference pages' tables are generated from `game/src/data/materials.ts`/`passives.ts`
  and from the edition's own data -- see "Regenerating docs/
  tables" below.
- `bin/play.mjs` -- the cross-platform launcher behind `npm run play` (see
  "Running the game" below); the root `package.json` exists only to give it
  that command name, it has no dependencies of its own.
- `screenshots/` -- the images embedded in `README.md` and `docs/*.md`.
  Regenerate rather than hand-edit if the UI they show changes materially.
- `.github/workflows/pages.yml` -- builds and publishes the game to GitHub
  Pages on every push to master (see "Running the game" below), which is what
  makes the play-in-your-browser link in `README.md` always current.

## Running the game

Needs Node.js 18+ (npm) installed. From the repo root:

```
npm run play
```

`bin/play.mjs` installs `game/`'s dependencies if `game/node_modules` is
missing or older than `game/package-lock.json`, then starts the dev server
with Vite's `--open` flag so it opens your default browser automatically --
the same command on Windows/macOS/Linux. `--open` is passed by the wrapper
rather than baked into `game/`'s `dev` script, so headless/automated runs of
`npm run dev` (the `run-game`/`verify-ui` skills, CI) don't trigger a
browser-launch attempt. To run `npm` commands directly instead of through the
wrapper (no auto-open):

```
cd game
npm install
npm run dev
```

The Ultraquantum edition is hidden in the game. Ctrl+Alt+U on the title screen
turns it on and off, and `?ultraquantum` in the address opens the game with it.
The title has no button for it. The checks start the trial fight,
the attack show, the trial Lab and a run after Epoch 3 themselves
(`begin()` in `component-check.mjs`), and no screen of the game leads there.

Either way this starts a local dev server (Vite prints the URL, typically
`http://localhost:5173`) with hot-reload -- edits to any file under
`game/src/` apply instantly in the browser.

To produce a static build:

```
npm run build    # outputs to game/dist/
npm run bundle   # adds game/dist/world_of_quantum_materials.html, the standalone single-file copy
npm run preview  # serve that build locally to sanity-check it
```

`game/vite.config.ts` sets `base: './'`, so one build runs from wherever it is
put -- a Pages sub-path, a local folder, any static host. Vite's default
absolute base is correct for none of those but the last.

`scripts/bundle.mjs` builds a second time to produce
`world_of_quantum_materials.html`, and it is a different build rather than a
repackaging of the first: a browser refuses to load a *module* script over
`file://`, so the standalone copy is built as a single classic IIFE chunk and
inlined into the HTML, leaving a page that
fetches nothing at all. That is only possible because the game loads no asset
files either -- every sprite and note is generated at runtime -- so one script
really is the whole game. It writes into `dist/` alongside the ordinary build,
so both ship from one artifact.

`game/public/` holds the few files that stand beside the site's page and that the
game itself never loads: the preview picture, the icons and `manifest.webmanifest`,
which lets a phone or a computer install the game as an app. `index.html` links them in a
block marked `site only`, which `bundle.mjs` takes out of the standalone copy, and
`boot-check` fails if that copy asks for any file. The preview's address in
`index.html` is absolute, since what reads it does not run the page. (If you ever edit that inlining step: the code
must be passed to `String.replace` through a *function*, since a replacement
string expands `$&`/`` $` ``/`$'` and minified JS is full of `$` -- a plain
string silently corrupts the bundle into something that throws at parse time.)

Both are published by `.github/workflows/pages.yml` on every push to master:
the site at `https://joselado.github.io/world_of_quantum_materials/` and the
downloadable `world_of_quantum_materials.html` beside it. The player's guide as a web
page is made there too, at `guide/` ("The guide as a web page" below). The same deploy copies
in `trailer.mp4`, the promotional video, and `trailer-30s.mp4`, its
thirty-second cut, and `ultraquantum-trailer.mp4` and `ultraquantum-trailer-30s.mp4` of
the edition, from the assets of the GitHub release tagged `trailer`, so
the videos are served from the game's own address without
the repository ever storing it (see "Capturing the promotional video"). The workflow runs the
same `npm run build` (so `tsc -b` failing fails the deploy rather than
publishing a broken game), after `content-lint` and `docs:check`.
The repo's Settings -> Pages -> Source must be set to "GitHub Actions" for the
deploy job to have anywhere to publish; that is a one-time manual step.

Type-check without building:

```
npx tsc --noEmit -p .
```

## Regenerating `docs/` tables

`docs/quasiparticles.md`, `docs/crystals.md`, `docs/hybrids.md`, and
`docs/guardians.md` each hold hand-written prose plus one or more tables
inside `<!-- GENERATED:NAME START -->`/`END` marker comments. Those tables
are parsed straight out of `src/data/materials.ts` (`MOVES`, `WORLD_CRYSTALS`,
`WORLD_RIVALS`, `HYBRID_RECIPES`, `MOVE_COMPATIBILITY`) and
`src/data/passives.ts` (`PASSIVES`) by
`game/scripts/gen-docs.mjs`, using the TypeScript compiler API to read the
literal values rather than importing the modules (`materials.ts` pulls in
Phaser via `art/colors.ts`, which needs browser globals Node doesn't have).

The tables of `docs/ultraquantum.md` are the ones of the Ultraquantum edition, and no other page
has any. They come from `src/ultraquantum/`: the script builds `rules.ts`, which is without Phaser,
and calls its formulas, and it reads the literals of `progress.ts` (`ESSENCES_OF`),
`guardianPlan.ts` (`CRYSTALS`), `fibonacci.ts`, `recipes.ts` and the names in
`OverworldScene.ts`'s `WORLD_GUARDIANS`.

After changing any of these data:

```
cd game
npm run docs
```

`npm run docs:check` writes nothing and exits 1 when a table is behind the data.
The gate and the deploy both run it.

Never hand-edit the text between a `<!-- GENERATED -->` marker pair -- the
next run overwrites it. Anything outside those markers is ordinary prose,
maintained the same way as any other doc.

## Languages

`npm run i18n` compares the translations in `src/i18n/` with the English in the source: what each
language lacks, and what is wrong with a pair it has. `npm run component-check -- --lang fi` runs
the whole component suite in a language. `LANGUAGES.md` says how a text gets translated and how a
language is added.

## Balance simulator

`src/data/balance.ts` holds every pure battle/economy formula (stat growth,
shop/leveling costs, battle stakes, the core damage formula) with no Phaser
import, so it can be loaded straight into a plain Node script instead of only
running inside the browser build. `game/scripts/balance-sim.mjs` (`npm run
balance-sim` from `game/`) walks three reference player builds through worlds
1-10 and reports, per world, their qumatessence economy and expected
rounds-to-kill/rounds-to-die against that world's ordinary wilds and rival --
a difficulty-curve sanity check for whether move/guardian progression keeps
pace with `enemyStatsForWorld`'s per-world stat growth. It reads
`materials.ts`/`passives.ts` the same AST-parsing way `gen-docs.mjs` does (for
the same Phaser-import reason), but transpiles and actually imports
`balance.ts` (via `ts.transpileModule` and a temp file) rather than
re-deriving its formulas, so the simulator can never drift from the real
damage math. The M.Sc. and Ph.D. builds both use Dresselhaus's transmutation
together with Noether's form-gated shop -- transmuting into a crystal form
that hosts a class a world's opponents don't, then buying that class's move,
is treated as ordinary expected-tier play, not something only Ph.D.-level
optimization would bother with; B.Sc. stays in its starting Silicon form the
whole run. Each build maps to its own real in-game Settings difficulty tier
(`data/settings.ts`'s `DifficultyTier` -- B.Sc./M.Sc./Ph.D., `data/balance.ts`'s
`DIFFICULTY_MULTIPLIERS` applied to `enemyStatsForWorld`), so the simulator
verifies each tier against the effort level it's actually named after, not
just the raw unscaled curve. A rival fight carries no pre-battle quiz
bonus, and World 1's opponents throw only phonons at a player who is still
unbuilt, both as in the game. The World 10 rival is its three stages on
`finaleStageHp`, with the player's HP refilled between them and the form of the
first and the third changing as `BattleScene` changes it: the figures in the
tables are those of the worst stage, and a line under each build's table gives
the three stages and the chance that one attempt wins them all, from 2000
attempts played slot by slot. Each build's own "wins needed" per world is solved for by grinding ordinary
wilds until that build's purchase logic makes its rival fight beatable,
rather than a fixed input -- capped at that build's own per-world
grind-patience budget (sized in whole-corridor re-walks from the map
generator's own encounter density: lowest for B.Sc., highest for Ph.D.),
so how much grinding each archetype tolerates is itself part of the effort
model, not one shared constant. If a build is stuck
on a purchase it can't afford while genuinely losing the world it's on
(wild or rival), it farms qumatessence from the highest earlier world it can
still safely clear instead of just giving up, the same thing a real player
can do by walking back into an earlier world -- drawn from
that same per-world patience budget. Every modeling
assumption (each build's purchase ruleset, the transmutation search, the
Monte-Carlo sample count/seed, the ±15%-variance robustness check behind a
row's WIN/LOSE/INCONCLUSIVE verdict) is documented in that script's own
header comment -- read it before trusting a number out of its output.

After the ten worlds the script carries each build that cleared them through the
two post-game epochs (`data/balance.ts`'s `Epoch`) and prints a second report:
per epoch and world, how many ordinary wild wins the build had to farm before
that world's rival became beatable, where it farmed them, and its stats at that
point, then the total per epoch. This is what the epoch tables in `balance.ts`
are tuned against. That pass makes its own assumptions, stated above
`simulatePostGame`: no grind-patience cap (it measures how much leveling an
epoch asks for, not whether a build would stall), farming in the best-paying
world the build can stand in and reliably wins in (the new epoch's worlds up
to the one it has reached, or any world of an earlier epoch), stat points bought evenly, a
fight read with turn order (an opponent with more Momentum swings first),
Last Scattering and a Restoring Cloud bought by the M.Sc. and Ph.D. builds when
they reach Epoch 3's last stage, which no stat answers (the B.Sc. build does
not cast clouds, and the report names the stages
it is behind in at `MAX_STAT`), and
an Ultimate counted in casts rather than as an averaged multiplier, since past
Epoch 1 one landed cast is many times the bar it hits. A last line per build
reports what The Quantum Adapted's Ultimate does to it at Epoch 3 against its
bar, outside the expected-value table, which would average a one-shot away,
and the other way round: the stage's own bar against the largest single
Ultimate the build could open with, and how many swings it gets before the
stage's first slot.

## Content lint

`game/scripts/content-lint.mjs` (`npm run content-lint` from `game/`, ~2s --
pure Node, no browser, no dev server) reads the source with the TypeScript
compiler API and checks two families of thing none of the other checks on
this page can see, and holds the text a player reads to two rules.

**The hand-authored data tables' internal consistency** (checks 1-16, 18, 19): every
`MaterialType` has a `MOVE_COMPATIBILITY` row and can host `phonon` (the
universal fallback move), every crystal/rival's `moves` list resolves to a
real `MOVES` id and to a class its own type can host, no two moves share a
display name (this project has shipped
exactly that bug before), `WORLD_NAMES`/`WORLD_RIVALS`/`WORLD_GUARDIANS` all
cover the built worlds consistently (`WORLD_RIVALS` deliberately excluding
World 9, whose rival is rolled at random rather than fixed, and whose
per-type `RIVAL_9_NAMES`/`RIVAL_9_MOVES` tables are held to covering exactly
`RIVAL_9_TYPES` in its place), every
`HYBRID_RECIPES` result actually lives in `WORLD_CRYSTALS[10]` and vice versa
(DESIGN.md §5's "hosts exactly the hybrid-recipe results, and nothing else"),
every passive has a halo painter in `art/passiveHalos.ts` (check 12b -- a passive
the halo dispatch doesn't name is valid TypeScript and simply invisible in the game),
every built-in passive (`BUILT_IN_PASSIVES`, a hybrid's Hybrid Aura) is keyed by its own
id, collides with no `PASSIVES` id, and is actually read by `BattleScene` as a
`.has('<id>')` hook (check 12c -- one it never reads is listed on the pill and in the Lab
while doing nothing),
every phrase that `panels/cloudDescription.ts` swaps for a leveled cloud's number is in that
cloud's description, and every Kondo cloud has one, Charge Screening does not ask for a carried
charge while it screens neutral quasiparticles,
every world 1-9 has a non-empty quiz pool, every formula span in a quiz
prompt or answer is well-formed (`$...$` balanced, fences balanced inside a
span, no dangling `_`/`^`/`√` -- a malformed span renders as literal `$` in
front of a player mid-battle and is otherwise a perfectly valid string, so
nothing else catches it), draws every symbol it is written with (the check runs
the parser of `ui/mathtext.ts` on each span: `c_iK_i` assigns two subscripts to
the c and loses the K, `c_{i}K_i` keeps it), and leaves no `_` or `^` outside
the delimiters, where it is printed as it stands, and every `TUTORIAL_TIPS` topic is
reachable and declared in the order the game reveals it (a `{ kind: 'tip' }`
topic has a trigger site, a `{ kind: 'guardian' }` topic names a real guardian
and follows the ones unlocked in earlier worlds). Check 18 holds a compound
that spawns in several world pools to one look and one moveset across all of them, and check 19
holds every text the Settings station's Text Length row governs to one rule, table by table:
the story screens (`WORLD_LORE`, `RIVAL_TAUNTS`, `STORY_BEATS`, the finale's five texts), the
tutorial popups (`TUTORIAL_TIP_BRIEF`, and `TUTORIAL_TIP_FINGER` for a topic that names a key, whose
own texts name none), the guardian panels' prose (`STAT_LORE`,
`WORLD_FLAVOR`, `GUARDIAN_QUOTES`), the Qumatex blurbs (`MATERIAL_BLURBS`,
`TYPE_FALLBACK_BLURBS`) and the Moves station's quasiparticle paragraphs (`MOVE_CLASS_LORE`),
each against its `_BRIEF` sibling, and every wild crystal has a Qumatex blurb of its own. A text of `BRIEF_MIN_WORDS` words or more
(`data/settings.ts`) needs a Brief sibling and a shorter one must not carry one; each Brief is
between 0.25 and 0.45 of its Detailed words; and each table as a whole is at most 0.4, so a
long table cannot hide a short one that drifted. The same check keeps the single-version
effect descriptions (`Move.description`, a passive's `description`) under `BRIEF_MIN_WORDS`
words. Reads `materials.ts`/
`types.ts`/`passives.ts`/`quiz.ts`/`tutorial.ts`/`worldLore.ts`/`story.ts`/`statLore.ts`/
`worldFlavor.ts`/`guardianQuotes.ts`/`materialdex.ts`/`moveLore.ts`/`settings.ts`/`OverworldScene.ts` (for the
class-private `WORLD_GUARDIANS` table) the same AST-parsing way `gen-docs.mjs` does, for
the same reason (`materials.ts` pulls in Phaser at module scope).

**Orphan definite-assignment fields** (check 17), the one source-level rather
than data-level check: it walks every `src/` class property declared
`private x!: T` with no initializer and flags any whose name is never an
assignment target anywhere in `src/`. The `!` is a promise to the compiler
that something will assign the field, and the compiler stops checking once
it's there -- so a field nothing ever assigns reads as `undefined` at
runtime, `tsc --noEmit` says nothing, and the first method call on it throws.
A behavior check only sees it if its own route happens to reach that one
read, which for a field read on a single World 10 branch it may never do.
What counts as an assignment is deliberately generous and matched by name
across all of `src/` rather than within the declaring class: any assignment
operator writing to a property access or a string-literal bracket access,
`++`/`--`, a property target inside a destructuring assignment pattern, and a
`for (obj.x of ...)` binding. The scenes' public `!` fields really are
assigned from other files (panels under `scenes/panels/` write
`scene.playerMaterial`), so a same-named write anywhere suppressing a genuine
orphan elsewhere is the failure direction worth having -- a hit here always
means something, which is the only way a check like this stays enabled.

**What a player reads** (check 20): no em dash, no ` -- `, no colon, no
semicolon and no citation of a paper, in the string literals under `src/`, in
`README.md` and in `docs/*.md`. Ids, shaders and media queries are full of
colons, so in `src/` that one is looked for in the texts `scripts/i18n.mjs`
reads out of the source and in what is handed to `say`, `sayCount` and `tr`. In
the docs, web addresses, link targets and code are left out.
`npm run i18n -- --check` holds the translations to the same rule.
Developer messages (`console.*`, a thrown `Error`, `data/integrity.ts`) are left
out, and comments and `dev_notes/` keep their dashes.

**What the Lab is**: all four texts of its welcome call it a mind palace, "cool and
quiet" and a place that feels like home, and name no guardian there, "One song" has the same room, and the
talk before the last fight of the edition answers "And the Lab?" in the same words (`WORLDS.md` sections 4 and 8).

**The hidden edition** (check 21): nothing outside `src/ultraquantum/` and
`data/edition.ts` imports more than types from the Ultraquantum edition,
no generated table of `docs/` outside `docs/ultraquantum.md` lists anything of it, every ordering question has
three different options, and each world has at least six of them. component-check's
`edition:` tests hold the rest: the switch, one run for both versions, the trial fight,
the land of the last Lab with its ways in and out and its ring that leads into the last fight, what the guardians sell and what
it does in a fight, the new attacks with their camera, and the fit of every ordering question.

**The planted faults** (check 22): every fault of `check-the-checks.mjs` still finds its text,
once, in the file it is planted in. That script takes long and stops on a stale entry, so a line
of code that was written anew is matched here first.

Run this after any content addition -- pairs naturally with the
`add-content` skill's own checklist, and is cheap enough to run reflexively
before reaching for `component-check`/`playthrough-check`, which check
behavior rather than data.

## Quiz topic check

`game/scripts/quiz-topic-check.mjs` (`npm run quiz-topic-check` from `game/`,
~10s, pure Node) checks the one thing about a quiz question that reads
perfectly and typechecks perfectly and is still wrong: that it is being asked
in the right world. CLAUDE.md's "Quiz questions in short" binds a world-N pool
(N = 1..9) to the topics session N teaches, and drift across that boundary is
easy -- the same compound turns up in two worlds, and its physics does not.

It reduces each question (prompt plus both answers) to its distinctive words
and scores those against all ten short session files
(`lecture_notes/src/sessions/`) by tf-idf, so a word every session uses counts
for nothing and a word only one session uses dominates. The session that
scores highest is the one whose topic the question is really about; that not
being the question's own world is the flag, printed with the terms the world's
own session never uses and which sessions do.

Read it as triage rather than a verdict. Ranking second is routine where two
sessions share vocabulary, and a question about a compound no session names
(GaAs, UTe2, HfO2) scores low everywhere by construction, which the rule
allows as long as the physics fits the world. What is worth acting on is a
large margin plus a `not in session N` list naming actual physics.

The flagged questions that have been read and left where they are sit in
`scripts/quiz-topic-reviewed.json`, by prompt, so a plain run shows only a
question written or reworded since. It exits 1 when one of those ranks its own
session third or lower. Read the question, then move it, or keep it with
`npm run quiz-topic-check -- --reviewed`.

`QM_QUIZ_WORLD=6` checks one world; `QM_QUIZ_FLAGGED=1` prints the reviewed ones
too, and `QM_QUIZ_ALL=1` every question. `lecture_notes/` is a local-only symlink,
so on a checkout without it the script prints a skip line and exits 0. A symlink
that is there without the sessions behind it is a failure, since the notes have
then moved and nothing is being checked.

## Map generation: invariants and shape

Two scripts, one a gate and one a reading, both pure Node -- the generator
side (`src/world/mapgen.ts` and `generators/`) deliberately imports no Phaser,
so each bundles just that slice with esbuild and runs it headless.

**`npm run mapgen:check`** (`scripts/mapgen-check.mjs`, ~1.5 minutes, on up to eight
threads) is the gate.
It generates every world hundreds of times at every world size the Settings
station offers (a quarter as often at Macro, where a map takes the most time) and independently re-verifies DESIGN.md §2's two invariants:
that `start` can reach `goal` with no single tile outside the pass rows, other
than the guardian's own, cutting the two apart, and that `mid` is a genuine
articulation point between them (closing the clearing on its row must
disconnect the two). It re-derives both itself rather than trusting
`generateWorldMap`'s own retry and verify pass, since a bug inside
`openGlade`/`verifyChokepoint`/`unavoidableTiles` would not be caught by
that pass re-checking its own work. Single-file ground (a tile in no walkable
two-by-two block) is a failure, and so is a map in which wilds at the densest
scatter close the way. It holds the shape of the guardian's row and of the two throats,
the winding road back, each feature's own ground, the sea flooded from the
right-hand edge, and the motif each world is named for: the wood between two fields and the hedge with a gap in it, the pair of palms and the equal thickets on one lattice, the
two floods of different size, the pits of one size on their lattice, the long lagoons, the several lanes, the narrowing shelf with its lakes of several sizes, the
rows of vacancies that all lean one way, and in World 10 the exact mirror image, with nothing in it that looks like a face. The plain corridor is held to the same rules as an eleventh world. It fails the run on
a guardian standing on top of the goal or on a map that is
`generateWorldMap`'s plain fallback corridor (a world whose own shape never comes
out valid), or on any walkable tile outside the
rows between the goal and the start: north of the goal is the view past the
exit pass and south of the start is behind the entry pass, and a generator
that builds its shape over the whole grid (World 3's domain walls) has to
clip itself back to that band. What a shape says about its tiles is held to the
finished grid too, in its own world and in World 10 when it borrows the shape: no
walkable tile with the tint of the sea or of a domain, no blocked tile without
it on the seaward side or inside a domain, and no two domains with the same
invariant across a seam from each other, in contact, or on the two sides of the
road at a pass. It also fails on a row that offers a
wild a run one tile wide, and on a World 9 with no vacancy in its plain.

In every world and in the plain corridor it holds the guardian to the middle of the way (between 0.43 and 0.57 of
it) and fails on a road that ends in nothing more than three tiles behind its mouth.

It lays the shore of World 1 and the open place of World 10 to some of their maps (`world/shore.ts`), and holds both
places to be wide open ground on dry land, with the sea to the left and the right of the one and right behind the other.
Each piece of the ground at the shore is cut into land and water (`terrain/coast.ts`'s `cut`), and nothing may be left between the two.

In the worlds with several roads (`ROAD_WORLDS`) it also holds what `scripts/lib/roads.mjs`
reads from a map, by numbers of each world's own figure: how many roads each half has, how different their
lengths are, how deep a pocket is, how much of the way one held key covers, and each road offered its share of the
wilds. Over all the maps of a size, the wilds to a hundred tiles and the wilds near ten steps of the way stay
within a quarter of the reference for the ground, and a third for the way, written beside each world. Run it after any change to a generator or to
the shared passes.

**`npm run mapshape:measure`** (`scripts/mapshape-measure.mjs`, ~15s) is the
reading, and answers the question the gate cannot: how much ground does each
world actually give the player to stand on? It reports mean walkable row
width (as a fraction of the grid, so the number means the same thing at every
size), how many disjoint walkable runs a row holds, and what fraction of the
grid a world fills. Those are the two ways a world reads as wide -- floor
area or route choice -- and the band a world is judged against is in
`MAPSHAPE_BUILD_TASK.md`. A second table reads the walk itself (turns, steps to the side, the longest
stretch with one key held, how many different roads each half has and how different their lengths are),
and a third the wilds at the four encounter settings: on a map, to a hundred tiles, and near the way. A last
one (`scripts/lib/outline.mjs`) says in how many of its maps each world is told from all others by its outline
alone.
`QM_WORLDS=1,3` and `QM_MAPS=100` make it shorter, and both work for `mapgen:check` too. `QM_READ=1` lets `mapgen:check` print the density of the wilds that it reads in each world, against the one asked. Takes a size label (`npm run mapshape:measure
Macro`), defaulting to Meso. No pass/fail and no exit code: it is a
before/after reading taken around a change to a world's shape.

Both read from the tile `OverworldScene` actually starts the player on, which
is load-bearing: a world's shape is only what it is from where it is entered.

## Art-builder input sweep

**`npm run art-sweep`** (`scripts/art-sweep.mjs`, ~30s on a GPU, a few minutes in
software) calls every
procedural art builder over every input it can legitimately receive and
asserts nothing throws. Almost every call site hands a builder a fixed,
hand-checked entry, so a builder that chokes on one particular input stays
invisible until that input is used; World 10's Adapted is the exception and
the reason this exists, since `BattleScene.transmuteAdapted` picks a compound
at random out of the whole roster (`allCrystals()`) and feeds it straight to
`makeBossCrystal`. The sweeps, ~2940 inputs:

- `art/boss.ts`'s `makeBossCrystal` and `art/crystals.ts`'s `makeCrystal`
  over every material x every `CrystalVariant` -- the wild roster, every
  world's fixed rival, the player's starting form, and every Majorana fusion
  the roster admits (built by the game's own `combineMaterials`, so the
  two-parent hybrid render path is swept too), with and without the
  per-compound `seed`/`hybrid` options.
- The ten per-guardian avatar builders in `art/`.
- `art/attackEffects.ts`'s `playAttackEffect` (a real cast) and both preview
  entry points, `playFlightEffect`/`playTargetEffect` (a guardian panel's
  looping detail-pane preview, which is what a positive `depthOffset` means),
  over every `MoveClass` x every per-move-id shape override x move levels 0
  and 3. Both preview entry points are swept over every shape rather than
  only the ones a panel really routes to each, so the fallback inside
  `playFlightEffect` is covered too. The class list is the
  full union rather than each move's own authored class because a tunable
  move carries whichever class the player retuned it to, so any class can
  reach any move's override.

Every domain is derived from the data (`allCrystals()`/`WORLD_RIVALS`/
`MOVES`/`ANALYTIC_SHAPES`/`ULTIMATE_SHAPES` at runtime; the
`CrystalVariant`/`MoveClass` unions and the `art/` `make*Avatar` exports
parsed out of the source, since a type union is erased before runtime), so
new content is swept the day it lands rather than the day someone remembers
to extend a list here.

**Two failure channels, and the second is the point.** A per-input
`try`/`catch` attributes a synchronous throw to the exact input that caused
it. But a throw inside a tween or timer callback fires from within Phaser's
game step, long after the builder call returned -- it never reaches the frame
that called the builder, it just kills the `requestAnimationFrame` loop and
freezes the canvas. Those are caught by the page's own `pageerror`, attributed
to the phase they landed in. The run also counts every effect's own impact
callback and fails if one never fires: an effect that never lands is a battle
turn that never resolves.

It hosts the real modules in a real Phaser scene in a real browser -- a blank
scene added to the running dev build, with the builders pulled in through the
dev server's own module transform (`import('/src/art/boss.ts')`). Phaser
cannot be imported into plain Node here at all (it reads `navigator` at module
scope), and a stubbed scene object would be measuring the stub rather than
Phaser. `QM_ART_TIMESCALE` (default 20) speeds up the scene's clock and tween
manager so a 5.2-second Ultimate sequence still plays end to end, callbacks
and all, without costing 5.2 seconds; the impact-callback count is what proves
the compression played the sequences rather than dropping them.

`QM_ART_BREAK=sync` casts one effect with a move class that doesn't exist and
`QM_ART_BREAK=async` throws from inside an impact callback -- the sensitivity
controls for the two channels. Use them to confirm the sweep can still fail
before trusting a clean run; a check that has never been seen to fail is not
evidence. `QM_ART_BREAK=async` also demonstrates why the second channel is
needed at all: the single injected tween-callback throw stops the game loop,
and the 237 impact callbacks queued behind it never fire.

### `game/` project layout

```
game/
  src/
    main.ts            entry point, creates the Phaser.Game, scene list
    data/               Material/Move/type-chart/save-schema/tutorial-copy data
    art/                 procedural sprite/tile drawing (crystals, biomes, guardians)
    audio/                procedural sfx + per-scene music tracks
    scenes/
      TitleScene.ts       loads the save, Story Mode / Superposition Mode picker, "Continue"/"New Game"
      HubScene.ts          World 0, static room, up to 8 stations (Abilities appears once a passive is learned or the current form is a hybrid; the door leads back to the world you left, falling back to the furthest unlocked world, or a fresh World 1 in Superposition Mode, when there is nothing to resume)
      OverworldScene.ts    per-world walkable map, encounters, shop, rival gate; Enter warps to the Hub
      overworld/            the land, its air and its horizon: sky.ts, farLand.ts,
                              terrain/ (one module per off-path material under terrain/materials/)
      panels/               guardian panel UIs plus hubStations.ts's Lab stations
      BattleScene.ts        turn-based battle loop
    world/
      mapgen.ts             dispatches to generators/world<N>.ts by world number
      generators/            one map-shape generator per world, plus shared helpers
```

See `CODEMAP.md` for the full tree with every file annotated.

The game loads no image or audio files -- all visuals (crystals, tiles, guardian
avatars) are drawn procedurally with Phaser's Graphics API and all sound is
generated with the Web Audio API, so there's nothing to load/bundle besides
code. See `DESIGN.md` §8 for the art pipeline if real sprites are ever
wanted.

## Current status

Per `DESIGN.md`'s roadmap, the "full build-out" pass is done: all 10 worlds
have a walkable map, biome, wild-encounter pool, rival gate, and a guardian
standing mid-corridor, every one of them (Noether through Skłodowska-Curie) with a
real mechanic, with that world's boss standing
at the goal tile as a gigantic
visual landmark. Contextual tutorial tips guide new players, a Story Mode /
Superposition Mode title-screen picker lets you choose between them
(Superposition Mode auto-levels the player and pre-marks every world visited
so Bloch's teleport hub gives instant access to any world/guardian, for testing
without grinding), and the Lab's Settings station offers thirteen rows in the four categories
`SETTINGS_CATEGORIES` declares, switched between at the top of the panel.
Gameplay: a difficulty tier (B.Sc./M.Sc./Ph.D.) feeding `data/balance.ts`'s
`DIFFICULTY_MULTIPLIERS`, wild-encounter density, and a world size
(Nano/Meso/Macro) scaling the generated map. Story: Story Screens and Tutorial
Tips, either of which can be turned off without losing content, since the Lab's
Story and Tutorial stations still hold it, and Text Length, Brief (the default)
or Detailed story screens, tip popups and guardian-panel prose. Presentation: a Text Size preset
applied via `ui/text.ts`'s `fontPx`/`fontScale` helpers (defaulting to Large on
a phone or tablet, Normal elsewhere), the Language, a Full Screen row built only where
`fullscreenOffered()` is true, and Touch Controls for the on-screen walking
arrows. Sound: a Music Style (Classic/Modern/Mute) and a volume each for the music
and the effects.
`game/` is the only build.

## Verifying UI changes

`npm run component-check` opens every Lab and guardian panel at the three text
sizes and measures it, and drives the game's flows (see "Full-playthrough and component
checks" below). It does not know how a screen should look, so a change to
`OverworldScene`/`BattleScene`/`HubScene`/`TitleScene` is also looked at:

```
npm run look -- --scene Hub --run "s.showMaterialdex()" --text all
npm run look -- --scene Overworld --data '{"world":3}'
npm run look -- --scene Battle --data '{"world":6,"isRival":true}' --scale 2
```

`scripts/look.mjs` opens that scene on a fresh save, runs the line of code in it
(`s` is the scene, `r` the registry), writes a screenshot, and says whether the
open panel fits the canvas and whether anything threw. Its header lists the
options.

`main.ts` exposes the live `Phaser.Game` instance as `window.__game` in dev
builds (`import.meta.env.DEV`), which lets a headless script drive scenes
directly without clicking through the UI: `window.__game.scene.getScene('Overworld')`
returns the running scene instance, and its otherwise-private panel methods
(`showSettingsPanel`, `showEncounter(material)`, etc.) are still callable via
bracket notation (`ow['showSettingsPanel']()`) since TypeScript's `private`
is compile-time only. Combined with `page.evaluate` measuring
`GameObjects.getBounds()` on a panel's container, this is enough to check
every panel for text overflow/overlap at every font-scale preset
(`localStorage.setItem('qm-rpg-save-story-v1', JSON.stringify({ fontScale: 2 }))`
before reload -- `qm-rpg-save-superposition-v1` for the other mode's own
save slot, see DESIGN.md §7) without a display or manual playtesting.

**Gotcha:** `window.__game.scene.start(key)` called on the top-level
`SceneManager` does *not* stop whatever scene was already running, unlike
`this.scene.start()` called from inside a live scene (`ScenePlugin`, which
does stop-then-start). Since `main.ts`'s scene array is
`[Title, Hub, Overworld, Battle]` and later-indexed scenes always render on
top, jumping straight from e.g. Battle to Overworld this way leaves Battle
running invisibly underneath and the canvas silently freezes on its last
frame. When driving multiple scene switches from outside any scene, stop
every other gameplay scene explicitly before starting the next one
(`window.__game.scene.stop('Battle')` etc.), or route every switch through
a small in-page helper that does that for you.

**Gotcha:** when what's being measured is how far a piece of art actually
*paints* rather than where a container's bounds claim it does (`battle/hud.ts`'s
`*_HEAD_RISE`/`BOSS_FOOT_DROP` are all derived this way), hide every other
object in the scene, put a flat **mid-grey** behind it, and scan several
seconds of frames for any pixel that differs from that grey -- so the idle
motion is included in the reach and a dark contact shadow counts as painted
as much as a bright rim does. A black backdrop with a brightness threshold
misses every shadow the art drops, which is exactly the half of a standing
figure's extent a layout has to clear.

**Gotcha:** an open panel has a scrim under it (`scenes/panels/scrim.ts`), a
full-canvas `Rectangle` at the scene's top level named `panelScrim`
(`SCRIM_NAME`). A script that walks `scene.children.list` for full-canvas
shapes will meet it, and "no panel left anything behind" is a lookup:
`scene.children.list.filter((o) => o.name === 'panelScrim')` is empty
whenever no panel is open.

**Gotcha:** the default `fontScale` preset (`data/settings.ts`'s
`defaultFontScale()`) is never `1`: it is `1.5` on a desktop and `2`, the
largest preset, on a handheld. A bounds check run only at `fontScale: 1`
can miss an overflow that's actually present at the *default* a fresh
player sees. Bloch's teleport hub overflowed exactly this way once
Superposition Mode made a 9-destination list routine: it fit fine at `1`
and the bug wasn't caught until checked at `1.5`. Check a panel at every
one of `FONT_SCALE_PRESETS`, since each of the three is somebody's
default or one press away from it.

**Gotcha:** when driving a battle scene from outside a UI click (e.g. via
`page.evaluate` calling `emit('pointerdown')` on a button object), scope the
search to the specific overlay container (`scene['dialogueContainer']` for
an overworld panel, or the specific `Container` at the panel's own `depth`
for an in-battle popup like `showAnalyticQuestion`) rather than walking the
whole scene's `children.list`. Decorative wandering-crystal name labels and
orbiting avatar glyphs (Majorana's/Anderson's `×`/Greek-letter orbit marks)
are plain, non-interactive `Text` objects that can share a candidate's exact
label text -- filtering to `obj.input` (only set once `setInteractive()` is
called) is necessary but not sufficient once a scene has multiple panels/
containers layered at once.

## Full-playthrough and component checks

**`npm run gate`** (`scripts/gate.mjs`, under three minutes on a GPU) is the one
command to run before a push. It runs `tsc`, `content-lint`, `docs:check`,
`quiz-topic-check`, `i18n --check`, `guide:web -- --check` and `boot-check` at once, with `mapgen:check` beside them when
what generates a map differs from the remote, and then `component-check`. A
failure among the first ones ends the run there. `-- --all` runs everything
regardless. It always checks this checkout in full: `QM_URL`, `GAME_DIR` and the
`QM_*` variables that narrow a check are not passed on.

**`scripts/box.sh <command>`** runs whatever opens browsers with at most 5 GB, and at most two
such runs at a time on the whole computer, whichever worktree they come from. It closes every
browser the run leaves behind, also when the run is stopped. `--alone` takes both
places and 9 GB, for a measurement of time and for the gate, which needs 6 to 7 GB there with `-- --shards 2` and
takes about a quarter of an hour. A run that reaches the limit is ended with exit 143. The skill `publish-game` is the way from a finished round to both published
branches.

The scripts that need a browser share modules in `game/scripts/lib/`:

- `harness.mjs` finds the Chrome-for-Testing binary Puppeteer caches
  (`CHROME_BIN` names another), serves this checkout from inside the script on a
  free port from 5200 up, and launches the browser. Several runs, and a dev
  server on `:5173`, do not disturb each other. The served copy has no
  hot-reload, so editing `game/src` does not reload the page under a run, though
  a page opened after the edit loads the new code. `QM_URL` names a server that
  is already up.
- `game-page.mjs` drives a page of the dev build through `window.__game`: jump to
  a scene with the others stopped, press a button with a real mouse press, wait
  for frames or for a condition, measure a panel against the canvas.
- `game-art.mjs` draws the game's figures as pictures with transparency
  ("Building the player's guide" below).

**The browser draws on the machine's GPU when it can.** `launchChrome` tries the
GPU flags first and falls back to software WebGL (SwiftShader). The game runs at
60fps on the first and anywhere from 5 to 30 on the second, by the load of the
machine, and there it also takes several cores. `QM_GPU=0` forces software, `QM_GPU_ARGS` replaces the flags for another
machine. `perf-check` and `frame-cost` choose their own.

Output (screenshots, logs, JSON summaries) goes to `game/.check-artifacts/`
(gitignored).

**Every script loads the game with `?renderer=webgl`.** The game chooses its
renderer at boot (`src/main.ts`'s `chooseRenderer`): WebGL on a real GPU, but
the Canvas renderer when the only WebGL on offer is a software rasterizer
(SwiftShader, llvmpipe), because on a machine without a GPU the browser's 2D
canvas runs the game at three times the frame rate for a fraction of the CPU.
Headless Chrome's WebGL is such a software one unless the GPU is reached, so a
script that did not pin WebGL could silently be testing the Canvas path instead. The one place
the Canvas path is tested on purpose is `component-check`'s two `canvas renderer` tests.

**Every check runs at display scale 1.** On a real GPU the game draws its frame
with the display's own pixels (`src/art/displayScale.ts`); on a software WebGL
it stays at the canvas's 854x480 unless the URL says otherwise, and the checks
load the page at exactly that size anyway. So no check exercises a scale above
1 (`frame-cost` can be asked to, see "Measuring frame cost" below). `?scale=2` pins one and `?scale=auto` follows the viewport even in headless
Chrome, which is how a change to that module is looked at: a screenshot at
`?scale=2` with `deviceScaleFactor: 2`, one at `?scale=auto` on a 1920x1080
viewport, and a viewport resize and a `WEBGL_lose_context` loss driven through
a running battle, reading back `game.canvas.width`, each `Text`'s
`style.resolution` and the size of the `battle-backdrop` texture after each.

**`npm run component-check`** (`scripts/component-check.mjs`, about a minute and
a half on a GPU, several in software) --
jumps directly into scenes/states via `scene.start(...)` and scene-private
fields rather than playing through them, so each of its tests (`-- --list` names them) exercises one
mechanism directly: world-entry dialogue termination for every world (the lore →
goal/middle-tip → controls-tip chain), battle round-trips, all ten guardian
panels' open/close, rival-gate win and loss paths, the map menu at the end of World
10 (reached on foot, from the finale panel's button and from a tap on the map,
resetting another world's rival and then The Adapted itself, which has to bring
the world back with it standing in the pass), what is read at that map at every text size and length, on a
computer and on a phone, with the share of the map that it hides, its one large button and a double press on it, World 10's Adapted actually
transmuting (once per move class, with both sides topped up so the swap is
reached repeatedly -- the rival-gate loss path never gets there, since a
fresh-save player dies before landing a hit on a living Adapted), World 10's
finale played through all three stages in one fight (the Model's bar and
basic-moves pool checked against a save that carries every excluded kind -- a
dopant, a leveled move, quiz moves and a Kondo cloud -- then the Quantum
Adapted's type re-sampled across rounds and every move it throws one the
player's type cannot host, then the win: `rivalDefeated[10]` set and the summary
dismissed), and
a round trip of every save field through storage, fresh/corrupt/old-shape save boot
resilience, a Canvas-renderer parity check,
and three WebGL context loss/restore cycles, one forced on a live battle, one under the cover of a fight
that begins, and one behind the door of the Lab. The parity
check loads the game a second time with `?renderer=canvas`, stands up the same
battle on both renderers with a red-tinted glow laid over it, and compares
pixels: flat sky and open floor must agree to within 6 levels, and the glow
must come out red. It also draws World 7 and its arena under Canvas with the landmarks and without them:
the pictures must differ over the skyline and agree on it, where the mist covers the landmarks' feet, and
no landmark may come after the rows. Phaser's stock Canvas renderer fails both, drawing the sky
black (`art/canvasRenderer.ts` explains why) and every tint white. A second Canvas test counts the
tinted copies that the second and third stage of the last fight paint in 120 frames, since a frame that
paints all of them anew costs up to a third of a second and 140 megabytes. The context
loss/restore cycle guards a property
rather than a code path: a browser can take the WebGL context away at any
moment (backgrounding a tab on mobile, a GPU driver reset, a laptop switching
graphics chips) and hand it back a moment later, and unhandled that is a black
canvas the player can only escape by reloading. Phaser restores its own
resources across the cycle, including the plain canvas textures the spectacle
moves draw with (`art/fxTextures.ts`, painted once at boot), which it
re-uploads from their canvas like any loaded image. Its one documented
exception is GPU-bound dynamic textures (`RenderTexture`/`DynamicTexture`),
which come back empty for their owner to paint again on the renderer's
`RESTORE_WEBGL` event. The game's are the baked backdrops (`art/bake.ts`: the
battle arena, the Lab room and its station motifs, the title screen's sky and
map), and `bakeLayers` repaints
each one from its hidden source layers on that event. So the test asserts both
halves: that the cycle really does recover, and that every dynamic texture
comes back with the pixels it had before -- a 4x4 grid read out of each one
before the loss and after the restore must match. A dynamic texture nobody
repaints comes back transparent and fails it, with the remedy in the failure
message. It finds them by `instanceof Phaser.Textures.DynamicTexture`, never by
constructor name: Vite's pre-bundled Phaser renames the class
(`DynamicTexture2`), and a name check matches nothing. In the other two cycles the scene is created while
the context is away. The arena then has to be the picture that a sound context paints, the world has to
come up with its loop running, and the pipelines of the game have to be there before the first world,
since Phaser cannot make one on a lost context.

**The input tests use the input a player uses.** Most tests call a scene's own
method or emit on a button, which passes when nothing on the screen can be
pressed. The `input:` and `purchase:` tests go through real key and mouse events:
the arrow keys walk, a step onto a wild, a cloud, the guardian's row or the mouth
of the pass sets off what stands there, Enter goes to the Lab and back, a battle
is fought by its buttons, a held Space does not skip the summary, and a stat bought in Noether's panel is in
the save. `the panel after a streak` pays Feynman, misses and answers real streaks and measures the panel that
comes up again, in English and Finnish, on a computer and on a phone, and `tips: the keys and the arrows of
each device` reads the tips that name a key on a computer, on a laptop with a touchscreen and on a phone.
The `keys:` tests play without a pointer: a wild question is passed and answered, an attack is thrown in both games, a
stat is bought at Noether's and the panel left, and `every plate of the guardians` walks the arrows over the twenty
panels and names what they never reach. `keyLit()` says what the light stands on, and `phone: no light under a finger`
looks for one in every frame of a touch.
`clickText` waits out the press grace (`src/ui/pressGrace.ts`) before it presses and
reports a press that lands on something else. The test about that grace, `the second press of
a double click`, gives both presses inside the page, since on a slow renderer two mouse clicks can
lie further apart than the grace lasts. It also presses a station in the moment the Lab opens, and
gives a second Enter to the Lab and to the world as each comes up. The same press at the map behind
World 10 is in `overlook map: reset rivals` and, for the next quantum epoch, in `edition: the
ultraquantum road`. `World 10 waits for the same
crystal` changes the form in the Lab and back, reads the door, and returns to the same tile.

**The far country is measured on a walk.** `far things on a forward walk` moves the camera through
Worlds 1, 5 and 8 in quarter steps and follows the foot of every landmark and eighteen points of the land.
None may go up the frame, but for what is higher than the eye and while the player goes down a slope. It
also reads the skyline of the far country from the picture and holds it against `relief.ts`, because the
graphics card has the projection a second time. `a fight while the far country is built` draws another
land after each step of a stretch, with a clock that it moves by hand, and holds every stretch to be whole.

**The sea at both ends has eight tests.** `overworld: the shore at the beginning` wakes up on it, walks to its south end
and back, and loads a stored save. `overworld: the open sea of the original game` looks for water behind the map in
each epoch and for nothing in it. `edition: the mountain with the portal` reads what stands there in each epoch and
walks through the portal, and `edition: the light of the worlds` does the same for the Ultralab. These four read the scene's
own objects, and not pictures. `overworld: the land meets the sea` and `edition: the land meets the sea` look at the
picture (`scripts/lib/coast-sweep.mjs`): they walk the camera over the rows from which a sea is seen, in the middle of the road and at
its edges, in the three sizes of World 1 and of World 10, and draw each place on black, on
white and with a white sheet. No place between the sheet and the land may be open, and the sheet may
show only where the level of the water is over the sea of `CoastLine`. `overworld: the sea behind the golem` and
`edition: the sea behind the golem` take the far part of the picture at three places of the walk, with the golem in the pass and after
its fall, and hold the two against each other. They hide the water once to see how much of the picture it is, and read how
far what rises has come out of the mist.

**The menu test measures every move at the largest text.** `move names at the largest text` lays
each move out alone, with and without the `!!2x` tag, and requires its name to end before its
power begins.

**The save tests cover what a player leaves empty and what an older build wrote.** `an emptied
Superposition loadout` reloads the page with no impurity and no passive and enters a world, and
`what an older save holds` loads a dopant and a form off the roster, more passives than the slots carry, a
save without `storyBeatsSeen` and one with the mark `lastEpochCleared`. `a release is told once` crosses the same pass twice, then enters a
world with the release before it still owed.

**The panel tests measure the content.** `lab panels` opens and closes every
panel at each text size. `every row` selects every row on every page of every
list and measures the panel again, since the detail pane is laid out for the
selected row's own text. Its way out has to stand in the corner and the lower edge of the
panel in one place for all rows of a page. `every row of a young save` does the same where each
list fits on one page.

**The music test arranges every Modern score and plays the last one.** A voice
whose notes do not add up is reported on the console, and any console error
fails a test. `audio/music.ts` measures the Classic scores as the game loads, and
`audio/arranger.ts` measures a Modern one bar by bar when it is first asked for,
so `music: every Modern score` asks for all twenty. It then plays the largest,
waits for its samples to come from the workers, and listens that something
sounds. At last it leaves a world for a battle and comes back: the world's music
has to fade under the battle's opening, neither cut off nor still there later, and
to go on afterwards from a section and not from its first bar, in the frame it is asked for.

**The click test listens for faults in the Modern mix.** `music: no click in the Modern music`
renders three scores without their drums, whose strokes begin as abruptly as a fault does, at the two
rates a computer plays at, through the same placing of the chunks as the live music. It looks for a
sample that stands far from the curve through its neighbours. It plants a click of its own first and
has to find it. It also counts the sources a second of a battle starts, which is the load the audio
thread carries.

**The recovery test stops the workers of the music.** `music: a worker that stops` makes the mixing
worker fail twice. The track has to come back and sound, from new workers and then from the main
thread, and nothing may wait for what is lost. It also measures how many seconds a track has in hand
as it begins, and that nothing mixed is kept while the music is off.

**The sound test renders every cue offline.** `sound: the interface and its volumes`
fails when a cue is silent or clips, when a button, a pickup, a victory or a defeat asks for
no sound, and when one volume setting acts on the other's sounds. It says nothing about
how a cue sounds, which needs an ear. `sound: the attacks and their levels` measures the landings
over 200 Hz, where a phone still gives something: an Analytic attack has to be over a basic one, an
Ultimate over that, each ultraquantum form over its ordinary one, and the build-up of an Ultimate
silent before the hit. A cue is rendered half a second into its context, since the compressor of
the mix holds everything down at the very start of one. `battle: an Ultimate breaks the ground`
casts a Meteor, a Nova and a Meteor that fails, and looks that the broken ground is made before the
hit and never in its frame, lies under the crystal and is gone in the end. `battle: the broken ground heals`
and `edition: the broken ground heals` follow the cracks of an ordinary Meteor and of the ultraquantum
Cataclysm and Meteor frame by frame. The cracks have to close toward the middle, no crack or stone may be seen
when the pieces are taken away, and an ultraquantum attack keeps the turn until then.

**The settings tests press every value of every setting.** `phone: every setting under a
finger` and the same for a tablet touch each plate of the Settings panel, and look
that it is the lit one, that the save holds it and that the sound engine follows. A new row
has to be added to the test's own list, which fails on a row it does not know. `phone and tablet:
full screen` enters and leaves full screen by the button beside the picture and by the row,
on four shapes of screen, looks that the button covers no other one in any panel nor the
balance of a shop, and that a browser without full screen gets the note. `phone: a press on
the page stays there` presses the button, its note and the sheet of an upright phone with a
question open under them, and wants none of it to reach the game. Chrome's
emulation of a phone grants what a real browser may refuse, so a pass here does not replace a try on a real phone.

**The names test holds names to a readable size.** `screen: names in a world can be read`
puts a crystal at four distances and at every text size.

**The abilities test looks under the player's crystal.** `screen: abilities show in a world`
enters a world with a passive active, then sets it aside and makes it active again in
Franklin's panel, and wants its halo to follow.

**The turning test holds the canvas to the window.** `screen: turning a phone`
turns an emulated phone six times and asks each time that the canvas ends at the
size that fits.

**The phone tests hold the menus to a finger.** `phone: the title, the Lab and its panels` and
`phone: a world, a battle and a finger` open the game on an emulated phone, 844x390, and look at
every panel: each target at least 41 canvas pixels tall, no line below 14, nothing past the edge. The
second also touches a button beside its edge, which has to press it, and well away from it, which
must not. It repeats that in the last stage of World 10's fight, where the arena is drawn by a second
camera and a place on the screen is another one in the arena. The first test also opens the panels in
the states that are hardest on a finger: Bloch with three epochs, and a crystal with the longest name.

**The resize test holds the pictures to the window.** `screen: pictures after the window grows`
doubles the window with the Lab open and asks that every crystal and guardian is painted again at
the finer scale. `screen: a golem at a fine scale` compares the picture of a golem before and after,
and of one made in the large window.

**The suite is dealt out to a few browsers.** `--shards` says how many (4 on a
GPU, 2 in software), balanced by the times of the last full run. `--only
<pattern>` runs the tests whose name matches. `Math.random` is seeded at the
start of each test from the run's seed and the test's name, and a failure prints
the command that repeats it with the same draws. Every test also begins with an empty storage. The save
of the test before it would otherwise be loaded by a page that it opens, and which test that is changes with the dealing,
so a failure would not come back when the test runs alone.

**Every wait in this script is on an observable signal, never on a fixed number
of real milliseconds**, and anything added to it has to follow that rule. The
reason is that a timer in the game counts frames, not milliseconds: Phaser's
`TimeStep` smooths and caps the step it hands the scene clock, so on a slow
renderer each frame still counts as roughly a sixtieth of a second. A 400ms
in-game `delayedCall` -- `BattleScene`'s `VICTORY_DISMISS_GRACE_MS`, which is
what arms the end-of-battle summary's own dismissal -- is about 25 frames
everywhere, which is 0.4 seconds on a GPU, one second in software on an idle
machine and nearly three on a loaded one. (`scene.time.now` follows the wall
clock and does not show this.) So the suite
presses-and-rechecks (`dismissBattleSummary`), polls for the state it wants,
and bounds its loops by things the game actually did (casts committed, swaps
observed) with wall-clock deadlines used only as runaway guards. A fixed sleep
tuned on a fast machine turns into an intermittent failure on a slow one, and
reads exactly like a regression in the game. If a timing assertion here starts
failing, check `window.__game.loop.actualFps` before suspecting the game.

Every test also fails on any
uncaught page error inside its own window, which is what catches a throw in a
tween callback -- those run inside Phaser's game step, so they kill the
`requestAnimationFrame` loop and freeze the canvas instead of surfacing as a
stuck panel. **Run this first** whenever chasing a suspected
gameplay-blocking bug -- it catches most individual-mechanism regressions far
faster than a full playthrough, and its failure output (which world, which
button sequence, a screenshot) usually points straight at the broken
mechanism.

**`npm run playthrough-check`** (`scripts/playthrough-check.mjs`, ~20 minutes
to over an hour) -- an actual, real, single continuous playthrough: boots a
fresh save and drives it from World 1 through beating World 10's rival (the
real finale panel, `OverworldScene.showFinalePanel()`), BFS-pathfinding each
freshly generated map, fighting every encounter and rival with whatever moves
are currently unlocked and collecting the loose qumatessence each map
scatters, bouncing to the Lab between rival attempts to shop --
opening a met guardian from the room's own avatar gallery and buying inside
their panel, weighted toward purchase buttons rather than window-shopping, so
it actually invests qumatessence rather than wandering forever -- and
occasionally taking a Bloch side-trip to revisit an earlier world. Two things
the browse leaves alone: the Settings station (retuning difficulty, world size
or enemy density mid-run changes the terms the run is measuring) and the two
overworld HUD prompts, the Lab hint and the pass prompt, which are interactive
text on the scene rather than dialogue buttons and are driven instead through
the same code a keypress reaches. **Losing
individual battles is expected and fine** -- HP resets after every fight
regardless of outcome (`BattleScene.endBattle`, DESIGN.md §3's "Max HP"
section), so a loss only costs that fight's qumatessence stake, and a lost
rival is simply retried (capped at 15 attempts per world, each preceded by a
fresh Lab detour, before the run reports that world as a genuine blocker
rather than spinning forever). Reach for this only after `component-check`
passes clean -- it answers "does the whole chain complete," which
`component-check`'s isolated jumps structurally can't.

Both scripts print a running log and end with a JSON summary
(`success`/`failure` with a `reason` and the world it happened in, plus
stats). A `playthrough-check` failure's `reason` is written to be actionable
on its own (`no-bfs-path`, `rival-unwinnable-after-15-attempts-with-shopping`,
`hub-dialogue-stuck-repeating`, `movement-hang`, ...) -- but treat a single
failure as a lead to investigate with `component-check` or manual replay, not
as proof of a real bug on its own; see the next paragraph.

**Gotcha, and the most important lesson from building these:** under software
WebGL (SwiftShader) headless Chrome is far more prone to renderer crashes with
repeated Phaser scene create/destroy churn (many battles in a row) than on a
GPU. Both scripts treat a crashed tab/frame as recoverable rather than as a
failure, each in the way its own shape allows, and both cap the recovery at 8
relaunches before giving up:

- `playthrough-check.mjs` relaunches the browser and resumes from the
  persisted save (the same `data/save.ts` path a real player closing and
  reopening the game would exercise), since a playthrough is one long run
  with state to carry across.
- `component-check.mjs` relaunches and simply runs the interrupted test
  again (`relaunchBrowser`/`isCrashError`/`runTest`). Every test there opens
  with its own registry reset and scene jump, so a fresh page at the title
  screen is already a complete recovery, and a crash costs one retry rather
  than the rest of the suite. Its summary line reports how many relaunches a
  run needed.

This is an artifact of the sandboxed environment, not the game -- don't read
a relaunch log line as a finding. The game itself does not accumulate across
that churn: 400 battle/world/Lab cycles in one tab hold the JS heap flat and
leave tween, display-object and texture counts trendless, under this same
software renderer.

**Second lesson, kept here so it isn't relearned the hard way:** a script
that blindly prefers a fixed button-label priority list can get stuck
clicking a real, harmless no-op forever and misreport it as a stuck panel --
this happened for real with the Lab's Qumatex/Materialdex list, whose
"Next ▶" pagination button stays present (just visually dimmed) on the last
page, and a naive script that always prefers "Next ▶" over the "\[ Close \]"
button sitting right next to it will loop. Both scripts detect a click that
produces no state change and switch to an exit-shaped button (`Close`,
`Farewell`, ...) instead of re-clicking the same no-op -- a genuinely stuck
dialogue (`stuck-repeating` in the failure reason) means that *also* failed
to make progress, not just that one specific button was a dead end. Before
trusting any future "stuck dialogue" finding from either script, check the
diagnostic dump it logs (`dialogueContainer`'s actual button list at the
point it gave up) for exactly this shape -- a real close/exit button sitting
in the list that the click logic simply didn't prefer is a script bug, not a
game one.

**`npm run boot-check`** (`scripts/boot-check.mjs`, ~30s) opens the game a player
gets. Every other check drives the dev server's modules, while the site and the
downloadable file are a minified build. It bundles the single file into a
temporary folder, opens it from disk, and goes from the title into the Lab with a
real Space: no error, nothing fetched, a picture on the canvas and another one
after the key.

**`npm run check-the-checks`** (`scripts/check-the-checks.mjs`, ~10 minutes) asks
whether `component-check`, `mapgen:check`, `content-lint` and the check of the web guide can fail. It plants one fault at a time in a temporary
copy of the game (the arrow keys do nothing, a save field is not written, a panel
is laid out past the edge, a field that does not break in two) and runs the tests meant to see it, which have to go
red for the reason the entry names. Run it after changing either check or the modules in `lib/` (`-- --only map` for the maps alone, `-- --only lint` for the faults that `content-lint` sees, `-- --only i18n` for the check of the translations, `-- --only guide` for the web guide), and add a
fault together with any new test. It is not part of the gate, since it says
nothing about the game.

## Measuring the music arc

**`npm run music-arc-check`** (`scripts/music-arc-check.mjs`, ~3 minutes)
makes the soundtrack's per-world arc checkable without listening to it. The
ten worlds darken as the player advances (`dev_notes/WORLDS.md`'s light
rule) and the score carries that; "it sounds darker" is not something a
reviewer can verify, so this script turns it into numbers. It drives the real
game in headless Chrome, hangs an `AnalyserNode` off the live music bus
(`MusicEngine.getSfxBus()`'s `master`, where the music and the effects meet -- fanning off it is
non-destructive, so the game plays exactly as it normally would), plays all
20 scores, and prints a per-score row: RMS, spectral centroid, the share of
energy above 4 kHz and below 120 Hz, spectral flatness, a Plomp-Levelt
roughness proxy for sensory dissonance, and a detected-onset rate standing in
for note density x tempo. It measures the audio that actually comes out and
never imports the score tables, so it can't restate the intent it exists to
check. `QM_MUSIC_STYLE=modern` measures the Modern soundtrack instead,
`QM_MUSIC_CAPTURE_MS` sets the per-score window, `QM_MUSIC_KEYS=battle:3`
measures the scores it names, and `QM_MUSIC_JSON=path` dumps the raw table for
diffing two runs.

The capture runs in real time, 45 seconds a score, so the scores are dealt out
to seven browsers (`QM_MUSIC_WORKERS`). Each has an audio thread of its own, and
the numbers of a score are those of a run with one browser to about one percent.

It is also where `music.ts`'s own module-load `assertLoopBeats` assertion
gets caught: a track whose note lengths don't sum to its score's `loopBeats`
typechecks clean and can't be spotted by reading, but it logs a `music:`
console error that fails this run.

**The gotcha that makes the numbers trustworthy, and would silently corrupt
them otherwise:** it reloads the page between scores, giving each one a fresh
`AudioContext`. `play()` schedules a whole loop of oscillators up front and
`stop()` only ramps their shared gain to zero, so every node stays alive and
costing CPU until its own stop time -- up to a loop later. Measuring several
scores in one page therefore piles up hundreds of inaudible-but-still-running
oscillators until the audio thread starts glitching, and that added noise
reads as a steady climb in brightness and spectral flatness with position in
the run. That artifact looks exactly like the darkening arc the script exists
to measure, which is what makes it dangerous rather than merely noisy.

Two limits worth knowing before over-reading a small delta. The capture
window is a fixed wall-clock duration rather than an integer number of loops,
so once-per-loop events (the battle crash and fanfare sting) are weighted
slightly differently between scores of different loop lengths -- this shifts
absolute numbers a little and leaves the across-worlds shape intact. And the
analyser taps the master bus ahead of the output compressor, so the figures
are pre-compression; they are meaningful compared against each other, not as
absolute loudness.

## Building the player's guide

**`npm run guide`** (`scripts/guide.mjs`, some ten minutes) is the one command that rebuilds
the guide in both its forms, the book and the web page. It builds `guide.pdf` at the repo
root: an illustrated A4 book of some eighty pages, laid out in HTML with the game's own faces
and printed to PDF by the headless Chrome the other scripts use. The PDF is
committed, and `README.md` links to it.

The guide holds no facts of its own, so nothing in it can drift from the game:

- **Text** is the text of `docs/*.md`, and of `README.md` for the ten worlds and the first sentence, read section by section
  (`guide/markdown.mjs`). A section that no page prints stops the build, so a section
  added to a doc has to be given a place in the guide (or listed in `NOT_PRINTED`
  in `guide/pages.mjs`).
- **Lists, prices and compatibilities** are the data tables (`guide/facts.mjs`). The
  game's own modules are built with esbuild and imported in Node, with a stand-in for Phaser and
  the browser, so the facts need no Chrome and a second to read.
- **Art** is drawn by the running game: every crystal, golem and guardian, the signs
  of the moves, the map, a landscape and the golem in its pass for each world, the
  Lab and a fight with the places the numbered captions point at.
- **Screenshots** are `shots.mjs`'s own, taken again at two pixels to a game pixel.

**The Ultraquantum edition** is a part of its own behind the original chapters
(`guide/pages-ultra.mjs`), from `docs/ultraquantum.md` and the short sections of the
other docs. Its facts are read from a second copy of the modules with the edition switched
on, since the edition adds to the tables the original chapters are made of, and its art
comes from a page that is loaded with `?ultraquantum` (`guide/art-ultra.mjs`). There it draws the crystals in the state, the ten guardians in both
of their forms, the map and the ten worlds in their light, and four attacks. `ATTACKS`
says how long after the throw each picture is taken, so look at them again when an
animation changes. The end of the second road stands behind a second seal, with one
painting of the notebook over each part of its story (`PAINTING`). A new heading of
that story stops the build until it has one.

The guide has this part when `README.md` has its section "The Ultraquantum edition", and
is a guide to the original game when it has not. While `PUBLISHED` in
`game/src/data/edition.ts` is false, `master` is the original game: its `README.md`, the
other docs and its `guide.pdf` say nothing of the edition, the code is there without a
button, and `docs/ultraquantum.md` stands alone, with no link to it, as the page to send
to somebody who is given the way in. It links to `docs/ultraquantum-guide.pdf`, the guide
with the part about the edition, which is the `guide.pdf` of the branch `ultraquantum`.
That branch has all the texts. Its `README.md` is the one of the edition in every section:
the title, the premise, how it plays, the table with the Ultraworlds and every picture. Its
addresses, those in `docs/playing.md` and the one on the back of the guide end in `?ultraquantum`,
which opens the edition directly (ruling of the owner, 2027-01-01). A merge into `master` keeps
the `README.md` of `master`.

`guide/pages.mjs` says what stands on which page, `guide/guide.css` how it looks,
and `guide/layout.js` runs inside the page: it breaks a flow of text into sheets,
puts world openers on a left-hand page, writes the tabs, page numbers, contents and
page references, and then checks the result. The build fails when a text leaves its
box or its page, when a picture is missing, when a reference points at nothing, when
a character is drawn in a face that is not the guide's own, or when the file grows past
15 MB. It also notes a last page that stays half open.

For the size, the layout draws a picture again with fewer pixels where it has more than
the paper shows (230 to the inch for a screen, 180 for a landscape). The two maps are
the largest pictures left, since they are cut out and so are no JPEG.

The art and the page itself stay in `game/.check-artifacts/guide/`; open its
`index.html` in Chrome to look at the layout. `npm run guide -- --layout` lays the
guide out again from that art in two minutes, with the web guide after it, which is the way
to work on the text, the pages or the css. The full refresh, in order:

```
npm run docs && npm run shots && npm run guide
```

What gives away the ending stands between `<!-- SPOILER START -->` and
`<!-- SPOILER END -->` in the docs. The guide leaves it out of its chapters and
prints it in the sealed part at the back, with World 10's story and the ending. The end of
the ultraquantum road follows behind its own seal.

Exo 2 is set at three weights: the game's own `display.woff2`, and a reading weight, its
italic and a heavy cut that only the guide uses, in `scripts/guide/fonts/`. They are made as "The
game's typefaces" says, at `wght=420` and `wght=850`, with `U+2080-2089` added to the subset
for the formulas; the italic is the static `Exo2-Italic.otf` of the same family. Its
outlines are converted to TrueType ones (fontTools' `Cu2QuPen`), since Chrome embeds a
font with CFF outlines as Type 3, whose letters a PDF viewer sets on whole pixels, with
uneven gaps. What Exo 2
lacks falls to the game's monospace face.

### The guide as a web page

**`npm run guide:web`** (`scripts/guide-web.mjs`, two seconds, no browser) writes the same guide
as one page for a phone, a tablet and a computer into `game/dist/guide/`, with its pictures, its
faces and `guide.pdf`. The deploy job runs it, so it stands at
`https://joselado.github.io/world_of_quantum_materials/guide/`.

`guide/web.mjs` takes the sections of `guide/pages.mjs` as they are, so a text, a chapter or a
card added there is in both. `buildGuide` gets a `medium`, which holds what the two build in
different ways (a colour readable on paper or on the night, a table, the seal), and
`web.mjs` sets the headings one level down, gives every chapter and heading an address, puts a
landscape behind each title and writes the contents. `guide/web.css` is the look, and
`guide/web-ultra.css` the one of the part about the edition, served only with it. `guide/web.js`
opens and closes the contents and opens the seal for an address behind it. The addresses come
from the titles, so a chapter that is renamed gets a new one.

- **The pictures** are committed in `scripts/guide/pictures/`, since the deploy job has no GPU
  to draw them with. `npm run guide` makes them from the art and the screenshots of the book, as
  WebP and at most 1280 pixels wide (`KINDS` in `guide/web-pictures.mjs`), and a picture that
  comes out the same keeps its file. `places.json` beside them says where the numbers on the map,
  the Lab and the fight stand. A new crystal or a new chapter without its picture stops the
  build, and then `npm run guide` has to run.
- **The edition** follows `README.md` as the book does. Without its section the page, its css
  and its folder may not hold one word or picture of the edition, and the `guide.pdf` beside it
  must be the one without. On a branch that has the edition, `-- --check` also builds the page
  from the docs with the sections of the edition cut out, so the branch shows a leak before
  `master` does. `--repo DIR` builds from the documents of another folder.
- **The check** runs with every build and fails it on a link or an address that leads nowhere, a
  picture without its file, its size or its alt text, a file nothing asks for, a request to
  another place, a colon, semicolon or dash in what one reads, and more than 15 MB. The gate runs it as `-- --check`. The page also carries a
  Content-Security-Policy that lets it ask only its own folder.
- **`npm run guide:web -- --look [DIR]`** opens the page in Chrome at 360, 390, 768 and 1280
  pixels. It fails on anything wider than the screen, a text that is cut, a console message, a
  face that is not the guide's, contents that do not open and close with the keyboard, and a
  button too small for a finger. DIR takes the whole page as pictures, to look at. `npm run guide`
  ends with it.

**The art of the game as pictures.** `scripts/lib/game-art.mjs` draws figures in an
empty scene of the running game, on black and on white, and works
the transparency out of the difference, additive light included. Its page has a clock
and dice of its own, so two runs give the same picture. `shots.mjs` takes the
guardians' portraits and the pictures of the Ultraquantum edition with it, and `guide/art.mjs` and
`guide/art-ultra.mjs` everything else.

## Regenerating the doc screenshots

**`npm run shots`** (`scripts/shots.mjs`, about three minutes on a GPU) rewrites the PNGs in the
repo's top-level `screenshots/` that `README.md` and `docs/` embed — every one
of them; nothing in that directory is hand-captured. Run it after
any change that alters what the game looks like, the same way `npm run docs` is
run after a change to the content tables — a screenshot is the one part of the
docs that cannot be kept true by reading it.

Run a subset with `npm run shots -- worlds guardians`. The groups are `title`,
`site`, `hub`, `worlds`, `guardians`, `battle`, `encounters` and `ultraquantum`; no
argument runs all of them. `--scale N`, `--jpeg` and `--out DIR` take the same set finer, as JPEGs and
somewhere else, which is how the guide gets its own.

The `site` group writes to `game/public/` and not to `screenshots/`: `preview.jpg`,
the picture a shared link to the game shows, and the icons the game is installed
under. It is left out of a run with `--out`.

Every shot is taken at the game's own 854x480 canvas and driven through the
scene's own methods rather than by clicking, so it is reproducible. The two
larger images are `title.png` and `uq-title.png`, the pictures at the head of the README
of the original game and of the edition: they are 3416x1920, taken from a page loaded with `?scale=4` at `deviceScaleFactor` 4
(`TITLE_SCALE` in the script), which is the frame the game's display scale
draws on a 4K screen and not an enlargement. Every group
first seeds a mid-run Story Mode save straight into the registry
(`seedProgress` in the script): materials defeated and discovered, every
guardian met, tutorial tips consumed, a Kondo buff held, a Franklin passive
active, an Anderson dopant in. A fresh save shows most guardian panels in
their empty state ("You haven't defeated any materials yet..."), and the docs
describe the populated panels a playing player actually uses — Story Mode
rather than Superposition on purpose, since Superposition strips the
prices/unlock states the docs' captions talk about.

A shot of a question panel (the five `encounters` shots, and `battle`'s own
`battle-analytic-move`) draws its question at random from a pool, so the script
retries the draw until it lands one that actually carries a typeset formula
(`ui/mathtext.ts`) and keeps whatever the last try gave if none does. The
compound and the panel are what those shots illustrate and what the docs'
captions name, never the particular question, so this is the same
reproducibility the rest of the framing rules aim at rather than a claim about
which question a player will see.

The `ultraquantum` group takes the pictures of the Ultraquantum edition, `uq-*.png`, and the
other groups show the original game with nothing of the edition in it (`world10-map.png`, the
map in the ground behind the last pass, is one of `worlds`). It has a page of its own
(`openStudio` in `lib/game-art.mjs`) with `?ultraquantum`, whose loop is stepped by hand, and
`begin` in `ultraquantumShots` gives each picture a seed, an hour of the clock and the save it
starts from. So a second run gives the same picture, up to the outline of a far golem. The
save is the one of `src/ultraquantum/start.ts` with the progress that the picture is about, and
the last fight is really fought up to its third stage, with three right orders. A new picture
takes a seed that no other one has: Phaser names its textures with the same dice, and a seed
used twice gives two textures one name. `uq-ultralab.png` and `uq-last.png` give away the end of
the edition, so they stand only in the sealed parts of the docs and the guide.

Framing rules baked in: a world is shot from the **middle of its corridor**,
walked in with the game's own movement so the camera follows — from the
entrance a world is mostly its own back-exit sign. Two worlds are then
reframed on their defining feature, camera moved with the tile: the Vortex
Glacier from a few rows short of its first pit's near rim, on the pit's column
(the generator places that pit anywhere from a third of the way up the sheet,
often past the detail range of a seven-step walk), and the Devouring Mirror
from the last rows before its pass, where the event horizon is in view. A panel whose pane carries a
preview stage (Noether, Feynman, Kondo, Landau and Skłodowska-Curie's panels,
and the Lab's own Moves station) is shot **with its looping move preview
mid-play**: `freezeOnStagePlay` watches the stage region from inside the page
(a copy of it after each frame, at any scale) for one loop, to learn the encoded size of the empty
stage and of the height of a play, and then freezes the game loop
(`game.loop.sleep()`) at the next frame that comes close to that height, so the
caller can screenshot the frozen frame and wake the loop again. If no play is
caught the settled panel is shot instead (and the run says so).
Skłodowska-Curie's panel and the Moves station show a meteor, whose summoning rune is as
large as its strike by that measure, so there the number of live particles on the
stage decides the frame (`STAGE` in the script), set above the rune's own motes
so that the rock is caught in the air. The watch is bounded in
game time rather than wall time, since a heavy world's scene clock can run
slower than the wall clock. Only an effect that lives
for a good fraction of a second can be caught this way, since the region
readback lags the frame it measures, which is why the Moves-station shot
previews an Ultimate meteor rather than an ordinary strike. The shots
that depend on a battle reaching a particular moment — a mismatch hit landing
(driven as Magnon Wave into Barium Titanate, a ferroelectric with no magnetic
order to host it), a victory banner, an analytic question mid-flight — are
each driven straight from the scene. A guardian's portrait is no crop of a panel: it is
drawn alone on a plate (`lib/game-art.mjs`).

A PNG under 5 kB fails the run: that is an empty or black frame, a shot that
"worked" but captured nothing, which the docs would otherwise embed silently.

## The game's typefaces

The game ships its own monospace face for sentences, `game/src/ui/fonts/game-{regular,italic,bold}.woff2`,
loaded and made the default by `src/ui/gameFont.ts`. The files are subsets of JetBrains Mono
NL 2.304 (`JetBrainsMonoNL-{Regular,Italic,Bold}.ttf` from the release zip at
github.com/JetBrains/JetBrainsMono), SIL Open Font License 1.1, whose text is
`fonts/OFL.txt`; the font has no Reserved Font Name, so a subset may keep its name, and each
file still carries the copyright and licence in its name table.

A subset is made with fontTools (`pip install fonttools brotli`), keeping every layout
feature and name record and only the characters the game's text can contain:

```bash
pyftsubset JetBrainsMonoNL-Regular.ttf --flavor=woff2 --output-file=game-regular.woff2 \
  --layout-features='*' --name-IDs='*' --name-languages='*' --notdef-outline \
  --unicodes='U+0020-007E,U+00A0-017F,U+0370-03FF,U+1D62-1D65,U+1DBB,U+2010-2027,U+2030-203A,U+2070-209F,U+2113,U+2122,U+2124,U+2190-2199,U+2200-22FF,U+25A0-25FF,U+2605-2606,U+2726-2727,U+2736,U+274B,U+27E8-27E9,U+2C7C,U+FFFD'
```

and the same for `Italic` and `Bold`. The ranges are wider than the font: it has no
superscript minus (`⁻`), no `∝`, no `★` or sparkle glyphs, and none of the subscript and
superscript letters. Those come from a second face, `fonts/symbols-{regular,bold}.woff2`:
a subset of DejaVu Sans Mono 2.37 (`DejaVuSansMono.ttf` and `DejaVuSansMono-Bold.ttf`, under
the Bitstream Vera licence in `fonts/DEJAVU-LICENSE.txt`) holding exactly the characters the
game's text uses and the first face lacks,

```bash
pyftsubset DejaVuSansMono.ttf --flavor=woff2 --output-file=symbols-regular.woff2 \
  --layout-features='*' --name-IDs='*' --name-languages='*' --notdef-outline \
  --unicodes='U+1D62-1D65,U+1DBB,U+2071,U+207B,U+207D-207F,U+208A-208B,U+208D-208E,U+2090-2093,U+2095-209C,U+221D,U+2605,U+2726-2727,U+274B,U+2C7C'
```

and the same for `Bold`. A character the game starts using that neither face holds still
draws, from the machine's own fonts and so differently on each one: add it to the range of
whichever font has it and rebuild rather than leaving it. A character added to the symbols
face has to stand inside `ASCENT` and `DESCENT` at `SYMBOLS_SIZE_ADJUST`, since a `Text`'s
canvas is sized from those two numbers and a taller glyph is cut.

Headings and buttons use a third face, `fonts/display.woff2`, and the name on the title screen
its heavy cut, `fonts/logo.woff2`. Both come from the variable font of Exo 2 (SIL Open Font
License 1.1, `fonts/EXO2-OFL.txt`, from the Google Fonts repository). The weight is fixed first
and the subset taken after:

```bash
fonttools varLib.instancer Exo2.ttf wght=600 -o exo600.ttf
pyftsubset exo600.ttf --flavor=woff2 --output-file=display.woff2 \
  --layout-features='kern,mark,mkmk,ccmp,locl' --name-IDs='*' \
  --unicodes='U+0020-007E,U+00A0-017F,U+2010-2027,U+2030-203A,U+2212'
```

`fonts/glyphs.json` lists the characters that a sentence can be drawn with: those of all three cuts
of the first face, and those of the symbols face. `npm run i18n` holds every translation to it, so
it is written anew whenever a subset changes:

```bash
python3 -c "
import json; from fontTools.ttLib import TTFont
g = lambda f: set(TTFont(f'src/ui/fonts/{f}.woff2').getBestCmap())
have = (g('game-regular') & g('game-bold') & g('game-italic')) | (g('symbols-regular') & g('symbols-bold'))
open('src/ui/fonts/glyphs.json', 'w').write(json.dumps(''.join(map(chr, sorted(have))), ensure_ascii=False) + '\n')"
```

The logo is the same with `wght=800` and only capitals
(`--unicodes='U+0020,U+0041-005A,U+00C0-00D6,U+00D8-00DE,U+0100-017F'`), since the name of the game is
translated too. A character the display face lacks is drawn by the monospace one behind it.

`gameFont.ts` holds three numbers that belong to the face and have to be re-derived if the
face changes: `SIZE_ADJUST` (how much smaller than a style's nominal size it is drawn, since
it is larger on the body than Courier, whose proportions every font size in the game is
written for), and `ASCENT` and
`DESCENT` (how far its ASCII reaches above and below the baseline at that adjusted size, in
em, from the glyph bounds of the font). After changing any of them, or the files, run
`component-check` and look at the panels at all three text sizes: every panel stacks its
content by those metrics.

## Capturing the promotional video

**`npm run promo`** (`scripts/promo.mjs`) captures the two trailers described in
`PROMO_VIDEO_BUILD_TASK.md`, the one of the original game and the one of the
Ultraquantum edition, segment by segment, from the running game, and assembles
them. The segments of the edition are in `scripts/promo-ultra.mjs` and are filmed
on a page of their own, loaded with `?ultraquantum`. Everything it writes goes to the repo's top-level `promo/`, which
is gitignored; the video itself is hosted, never committed.

```
npm run promo                       # every segment, about twenty-five minutes on the GPU
npm run promo -- worlds finale      # named segments only (--list prints them)
npm run promo -- --cards --audio    # the lettering and the scores
npm run promo -- --assemble         # all four cuts
npm run promo -- --assemble --cut=ultra   # one of them
npm run promo -- --music=modern --audio   # the Modern scores, then --assemble with the same word
```

The cuts are `preview.mp4` and `short.mp4` of the original game, `ultra.mp4` and
`ultra-short.mp4` of the edition. With the Modern scores a file has `-modern`
at the end of its name.

Segments do not depend on each other, so they can be captured by two or three
processes at once, each given its own names.

Each segment is driven like a `shots.mjs` shot, registry seeded and scene
methods called, and gives a 1920x1080 clip and a sound track in
`promo/segments/` and a contact sheet in `promo/sheets/` (two frames a
second, eight across), which is how a segment is checked by eye. A segment that comes out
wrong is recaptured alone. Each cut also leaves a sheet of its own,
`promo/sheets/cut-<name>.png`, two frames a second.

What makes the frames trustworthy is worth knowing before editing the script.
The game's loop is put to sleep and stepped by hand, a sixtieth of a second
of game time per frame, so a segment runs at exactly 60 fps of game time
however slowly the browser draws it. A segment counts its lengths in thirtieths
of a second, and each of them is two pictures. Phaser's tweens read `Date.now()`
rather than the loop's clock, so the page's `Date.now()` is replaced by a
virtual clock that moves with the steps, and `Math.random()` is replaced by a
generator seeded from the segment's name, so a recaptured segment draws the
same map, wilds and questions. The raster is the game's own display scale
(`src/art/displayScale.ts`), pinned with `?scale=2.25`, at which the canvas is
full HD: every fill, `Text` and bake comes out at that size, by the same path a
player's GPU takes. A two-answer question is answered right by watching Phaser's
`Utils.Array.Shuffle`, through which every question panel shuffles its
`{ text, correct }` pairs. The one thing that runs on real time is the moment
after a panel opens in which the game takes no press (`ui/pressGrace.ts`), so
`rec.press` and `rec.answer` wait it out.

`rec.shoot({ clean, push })` sets how the camera sees what follows. `clean` leaves
the interface out: in a battle everything that is not part of the arena
(`art/attackFx.ts`'s `isArena`), in a world the labels and prompts. `push` moves
the camera slowly in or out on a point.

The sounds are the game's own. Every effect asks `music.getSfxBus()` for its
context and starts at that context's `currentTime`, so while a segment records
the bus is an offline context whose time is that of the frame being recorded, and
closing the segment renders it.

The four cuts are the tables `CUT`, `SHORT_CUT`, `ULTRA_CUT` and `ULTRA_SHORT_CUT`
of the script. A `cue` names a score, its tempo and the beat it starts from, and every piece after it lasts a
number of its beats; the timeline, the lettering and the seams of the music all
follow from that, so moving a shot is an edit of one line. A cue's `level` is
how loud its score is, and a piece's `hush` is what is left of the music in its
last second. The wording is in the
same tables; how a line looks and moves is `scripts/promo-cards.html`. The ffmpeg
used is the static one `imageio_ffmpeg` ships (override with `FFMPEG=`), which has
no `drawtext` and no `ffprobe`, which is why the lettering is drawn in the
browser.

The published trailer is a `preview.mp4`, and the published short cut is a
`short.mp4`. Those of the edition are an `ultra.mp4` and an `ultra-short.mp4`, and only
`docs/ultraquantum.md` links to them while the edition is not published. They live as the
assets `trailer.mp4`, `trailer-30s.mp4`, `ultraquantum-trailer.mp4` and
`ultraquantum-trailer-30s.mp4` of the
GitHub release tagged `trailer`, which the Pages deploy copies into the site;
they are never committed. A new cut replaces its asset in place and is then
redeployed (the Actions tab's "Run workflow" on the Pages deploy), from `game/`:

```
cp ../promo/preview.mp4 ../promo/trailer.mp4
cp ../promo/short.mp4 ../promo/trailer-30s.mp4
cp ../promo/ultra.mp4 ../promo/ultraquantum-trailer.mp4
cp ../promo/ultra-short.mp4 ../promo/ultraquantum-trailer-30s.mp4
gh release upload trailer ../promo/{trailer,trailer-30s,ultraquantum-trailer,ultraquantum-trailer-30s}.mp4 --clobber
```

## Checking graphics performance

**`npm run perf-check`** (`scripts/perf-check.mjs`, ~16 seconds) is the gate on
`STYLE.md`'s cost rule. It is fast enough to sit beside `content-lint` as a
pre-push check rather than inside `component-check`.

It asserts on **work, not time**. It launches headless Chrome with
`--disable-gpu`, which rasterizes in software, so frame deltas measured there
come back around 100ms whatever the game is doing — an absolute frame-time
gate would be flaky and meaningless. Draw-call counts, live object
counts and tween counts are the same on every machine and catch what actually
causes lag: an effect that draws per tile with no falloff, or a panel that
leaks an endless tween per rebuild. The page is loaded with `?vectors=phaser`,
so the overworld's terrain is painted into a plain Graphics whose calls can be
counted: the count is of what the paint pass asks for, which does not depend
on what carries it to the screen.

Three checks:

- **Draw budget** — Graphics draw calls and live objects for one overworld
  paint pass, per world, against a per-world ceiling in `BUDGETS`. A new motif
  drawn without a draw-distance falloff blows straight through it.
- **Tween leaks** — cycling panels must return the tween count to baseline.
  Phaser's `destroy()` does not touch tweens, which is why
  `art/crystals.ts`'s `killTweensDeep` exists; a leak here is a slow-building
  lag source no single-frame test would see.
- **Relative cost** — each world's paint pass timed against the median of all
  ten *in the same run*, so the ratio is immune to machine speed. A warning,
  not a failure: it answers "is this world unusually heavy for this game?"

Every count is exact and repeats run to run: each world's map is generated
from a fixed seed (`MAP_SEED` plus the world number) and its measured pass is
painted at a fixed moment on the scene clock (`MAP_PAINT_AT`), since the
animated accents branch on the time. Left to chance, a world's count swings
with whichever map it draws -- World 9's from about 7.3k to 9.1k ops -- so a
failure could be the luck of the map rather than a change in the code.

`BUDGETS` is set from those counts with headroom, and the headroom has to cover
the world's spread across maps rather than hug the one seeded map: a change to
map generation redraws the seeded map, which can move a world's count anywhere
in its spread without anything having got more expensive. The spreads are
written beside the entries that have one worth knowing. Raising an entry is a
deliberate act — if a world genuinely needs to draw more,
raise its ceiling and say why, rather than nudging numbers until the suite is
quiet. Lowering one is the other half of the same rule: when a pass gets
cheaper, the ceiling comes down with it, or the headroom quietly becomes room
for the next regression to hide in.

Op counts are comparable across builds only while the *kinds* of call stay the
same. A change that swaps one call for another shape of call — a filled path
for two triangles, a rect per scanline for a few gradient bands — moves the
number for a reason that has nothing to do with how hard the frame is to draw,
so re-baseline the budgets in the same change rather than reading the
difference as a win or a loss.

It does not tell you the game feels smooth on your machine, only that nothing
has started doing dramatically more work than it used to. Your own eyes remain
the final check.

## Measuring frame cost

**`npm run frame-cost`** (`scripts/frame-cost.mjs`, about 3 minutes a mode)
answers what `perf-check`'s counts cannot: how much of a core each scene takes
while the player sits in it, and how many frames a machine without a GPU
manages. It visits the title screen, the Lab, every world's overworld, every
world's battle and two rival fights, and for each reports fps, the
JavaScript milliseconds per frame inside the game step split into update
(scene logic, including the overworld's per-frame terrain rebuild) and render
(where a Graphics object's re-tessellation lands), the step's p95, and on
Linux the CPU the renderer and GPU processes burn per second of wall time.
`Math.random` is pinned, so every mode sees the same maps and arenas.

It runs each scene under the three renderers a player's browser can hand the
game, since a change can be free on one and ruinous on another:

- **`gpu`** -- WebGL on the machine's own GPU. Headless Chrome reaches it with
  `--use-angle=gl --enable-gpu --ignore-gpu-blocklist`, and then paces frames
  on vsync at 60fps like a desktop browser; the run prints the renderer string
  it got, so a machine with no usable GPU shows up as SwiftShader rather than
  passing silently.
- **`swiftshader`** -- WebGL rasterized on the CPU. Pixel fill is the whole
  cost, so stacked full-screen translucent layers are what show up here, and
  the canvas's own multisampling roughly doubles it. The game passes a
  software WebGL over for the Canvas renderer, so no player runs this path
  unless they ask for it; it is measured to keep that choice honest.
- **`canvas`** -- the Canvas renderer with `art/canvasRenderer.ts`'s
  gradients, tints and masks, which is what a machine without a usable GPU runs,
  whether its browser offers software WebGL or none at all. Loaded with
  `?renderer=canvas`; the other two modes load with `?renderer=webgl`.

`QM_FRAME_MODES` and `QM_FRAME_SCENES` narrow a run (`owN`, `btN`, `btNr`,
`title`, `hub`), `QM_FRAME_SECS` sets the measured window, `QM_FRAME_JSON`
dumps the rows for diffing two runs. It is an instrument, not a gate: its numbers move with the
machine and with whatever else it is running, so compare two runs made back
to back on one machine, never a run against a figure written down earlier.

It is also the one script that measures a display scale above 1
(`src/art/displayScale.ts`). `QM_FRAME_VIEWPORT=1920x1080` sets the window the
game is shown in and `QM_FRAME_SCALE` the `?scale=` it is loaded with; each
row prints the drawing buffer it was measured at. At the default window the
buffer is the canvas's own 854x480 in every mode. What drawing at a monitor's
resolution costs is two `gpu` runs at the same larger window, one with
`QM_FRAME_SCALE=1` and one without, where the game follows the window as it
does for a player: on an integrated GPU the two agree on fps and on both CPU
columns up to the 3x ceiling (a 3840x2160 window, a 2562x1440 buffer), which
is why the scale follows the display wherever the GPU is a real one. On a
machine where ANGLE over OpenGL gives no WebGL context (the page fails with
"Cannot create WebGL context"), `QM_FRAME_GPU_ARGS="--use-angle=vulkan
--enable-features=Vulkan --enable-gpu --ignore-gpu-blocklist"` reaches the GPU
through Vulkan.

`QM_FRAME_THROTTLE=4` slows the page's CPU by that factor (Chrome's own
throttling; the GPU is not slowed), which is how the game is looked at as a
machine several times slower than the one at hand would run it. The scenes
that are CPU-bound show there first: the overworld while walking is the one to
watch, since its terrain is rebuilt on every frame the camera moves. `frame-cost`
stands still in each scene; the walking measurement is
`.claude/skills/measure-smoothness/scripts/walk-gaps.mjs`, which holds the up
arrow through the measured window on the machine's real GPU and prints the
gaps between shown frames (`THROTTLE=6` for the slowed CPU, `OBJECTS=1` to
list what each object's own render call costs). Where every scene holds the
display's refresh the gaps rank nothing, and `work-per-frame.mjs` beside it prints
the milliseconds of JavaScript a frame takes instead (`FIRST=1` for the first
opening of the Lab and of each guardian's panel). The `measure-smoothness` skill
is the procedure around them.

## Checking the vector layers

Two modules change how vector art reaches the screen without changing the art:
`src/art/graphicsCache.ts` keeps the triangles of every Graphics and path shape
that does not change, and `src/art/fastGraphics.ts` is the per-frame layer the
overworld's terrain is drawn into. Both are meant to give the frame Phaser
itself would have drawn, and that is checked by drawing one frozen frame both
ways and comparing the two screenshots pixel by pixel.

- `?vectors=phaser` loads the game with both off: every Graphics and shape
  renders through Phaser's own renderer, and the terrain is a plain Graphics.
  It also leaves a Graphics' arcs at Phaser's hundred points (`art/arcs.ts`),
  so the draw counts `perf-check` budgets are those of the paint pass itself.
- In a dev build `window.__vectorCache(false)` turns the cache off in the
  running page, and `true` back on.

A frame is frozen by pausing the scene's tweens and clock
(`scene.tweens.pauseAll()`, `scene.time.paused = true`), putting the loop to
sleep (`game.loop.sleep()`) and stepping it by hand at one fixed time
(`game.loop.step(t)`), several times over: the cache takes an object's copy
on the second frame it sees it unchanged, eight objects a frame. Screenshot,
call `__vectorCache(false)`, step once more at the same time, screenshot
again. For the terrain layer the second frame is drawn by replacing
`scene.worldGfx` with `scene.add.graphics()` at the same place in the display
list before that step. Across the title, the Lab, overworld frames at the
start, the guardian and the rival of several worlds, an open guardian panel
and wild and rival battles, at display scales 1 to 3, the terrain layer's
frames are identical to a plain Graphics's, and the cache's are identical to
Phaser's except for a single pixel on the edge of a moving object in an
occasional frame (the title, a rival battle, World 10's far end at 3x). That
is the size of difference the cache's rounding
allows: a copy holds an object's vertices as 32-bit floats before the object's
transform is applied, where Phaser transforms the path first and rounds once,
so an edge that passes through a pixel's centre can fall on either side of it.
A difference larger than that is a defect.

A frozen frame says nothing about a fade, since the cache settles on the alpha
it is frozen at. A change to how `graphicsCache.ts` treats alpha is checked over
a moving one: step the same fade by hand twice from one random seed, with the
cache on and then off, and compare the alpha bytes of the vertices in every
frame. `game.step(t, dt)` advances the scene, and `Date.now` has to be stepped
with it, since the tweens read their time from there. A fade stays within one
level in 255 of Phaser's own drawing.

The one intended difference is the arc rule (`art/arcs.ts`), which gives
everything round fewer segments than Phaser's hundred. The comparison above
cannot see it, since both of its frames are drawn under the rule. It has a
switch that is read when an arc is drawn: in a dev build
`window.__sizedArcs(false)` makes the next `arc` calls Phaser's own. So the
check builds the same art twice in one frozen frame, once each way, from one
random seed and a fixed whole number of pixels apart, and compares the two
crops. `.claude/skills/measure-smoothness/scripts/arc-proof.mjs` is that
check: `node arc-proof.mjs out.png` prints the differing pixels of every pair
and saves the frame, the rule on the left and Phaser's count on the right. At
3x each of the ten guardian avatars differs in 0.6 to 3.0% of its drawn
pixels and reads the same by eye; a sheet of circles of radius 1 to 120,
filled and thinly stroked, differs along its edges only; strokes of width 3
to 5 on small circles are identical, since the rule leaves a thick stroke
alone; and a small circle enlarged six times shows corners, which is the
case the script keeps on purpose so that it is seen to be able to fail.

`.claude/skills/measure-smoothness/scripts/frozen-ab.mjs` is that comparison
as a script: it takes scene ids (`title hub ow1 ow2mid ow10goal ow1panel bt1
bt6r`), swaps every `FastGraphics` a scene holds for a plain Graphics, allows
two differing pixels a scene, and moves one object by a pixel as a control
that the comparison can see a change at all. After a change to either module,
or a Phaser upgrade, run it at `SCALE=2` and `SCALE=3`; a stale tessellation
shows as a difference at once.

## Checking the ground for holes

The overworld's ground is many separate fills (traced outlines beside plain
squares, margin columns and rows past the grid, rows that leave the frame
behind the camera), and a place where two of them fail to meet shows the
backdrop through the ground. Such a hole can be a pixel wide under the far
haze or last a fifth of a step at the bottom edge, so it is looked for by
measurement and not by eye.
`.claude/skills/measure-smoothness/scripts/ground-sweep.mjs` is that check. It
needs the dev server and the machine's GPU, like the other scripts of that
folder.

```
cd .claude/skills/measure-smoothness/scripts
node ground-sweep.mjs ow1 ow3 ow3mid ow3goal ow4goal     # a walk of three tiles from each spot
CAMX=0 STEP=0.1 TILES=16 node ground-sweep.mjs ow3 ow4   # along the grid's left edge
SAVE=/tmp/before STEP=0.05 TILES=2 node ground-sweep.mjs ow3 ow3goal   # before a change
CMP=/tmp/before STEP=0.05 TILES=2 node ground-sweep.mjs ow3 ow3goal    # after it
```

It moves the camera forward in small steps with the loop asleep, one pinned
clock and the same random rolls before every frame, and draws only the
ground: the rows, and the country past them. What is painted behind that country in the
same layer is left out, but in the canyon, where it is the depth behind the rock. Each frame is drawn over a magenta and over a green background. A pixel
that differs between the two is ground that nothing covers, whatever its
colour and however hazed. It looks from under the mist on the skyline, or from the end
of the far country where that is lower, down to the bottom of the picture. A pixel of which at most half is open is left out (`SEAM`):
where two edges meet there are such pixels for a frame, and ground in the colour of
the air lies behind them (`paint.ts`'s `drawBackdrop`). It also counts
pops, frames that change far more than the sweep's median, and exits 1 when
any frame has uncovered ground. In every scene it first scrolls the camera up
by 120 pixels and requires the test to see the bare strip this leaves over the
land, and exits 2 when it does not.

`SAVE` keeps every frame with its uncovered pixels and `CMP` compares against
them: how many pixels differ, how many of those were covered in the saved
frame, and by how many colour levels at most. A fix for a hole should change
the uncovered pixels and no others. An antialiased edge that now lies over
other ground changes single pixels by a few levels, which is the size to
expect. The map of a scene depends on the scenes started before it in the
same run, so both runs take the same scene list; naming a world twice gives a
second map of it. Which maps show a defect is a matter of their shape: a road
that touches the grid's side, or a pass throat with a straight side, is what
the border tucks of `terrain/paint.ts` exist for. Most of world 3's open
maps have one or the other and some of world 4's, where the maps tried of the
other worlds had neither in view. So run a start, a middle and a goal of worlds 3 and 4 at
least, a few maps of each, and the two grid edges (`CAMX=0` and the last
column, 26 at the base world size).

## Checking for pops

A stone that gets another shape at some distance, a tree that is there all at once: a pop is one frame in
which something changes that did not move. A still picture does not show it and a walk shows it to everybody.
`.claude/skills/measure-smoothness/scripts/pop-sweep.mjs` finds them. It needs the machine's GPU.

```
cd .claude/skills/measure-smoothness/scripts
node pop-sweep.mjs ow3 uq3                              # World 3 on the original road and on the ultraquantum one
SHEET=/tmp/pops VERBOSE=1 node pop-sweep.mjs ow1 ow7    # with pictures of the worst frames, before | after | difference
LIMIT=40 node pop-sweep.mjs ow2                         # exit 1 above it
```

It walks the camera along the real way in steps of a hundredth of a tile, over a little more than one tile at the entrance, in
the middle and near the pass, which meets every distance at which the land changes. The clock stands still and names and
the player's crystal are left out. The change of every square of 8 pixels is held against its change on the
two frames before and the two after, since what only comes nearer changes about as much on each of them. The first two and the
last two frames of a stretch are not judged, since they have neighbours on one side only. The number of a
scene is the area that changes too much on its worst frame, in pixels of full change. Its control is a stone of
12 by 8 pixels that is there from one frame on. Numbers under about 20 are thin lines and cannot be seen in
motion, and a bend of the way gives up to about 50, since there everything begins to move in another direction. `STEP=0.02 TILES=8 FROM=0.48`
walks past the guardian. In World 10 the network fires, which is meant to flash, so its numbers are of another kind.

The part that runs in the page is `scripts/lib/land-sweep.mjs`. `component-check`'s "land: nothing on it changes at
once" uses it in Worlds 3, 2 and 7, whose land has the most that comes in. It walks only where a row changes its size, 13
and 4.8 tiles ahead, at five straight places of each way, and at fifteen in World 7, where only a few places have pillars
that cover each other. On the maps measured the land gives at most 9 in World 2, 19 in World 3 and 25 in World 7. A second
stone without its way in gives 54 to 91 in World 3, and a stone that is another one in the next size 231 to 561 in World 3 or World 2, so
the limit is 40. A step longer than a hundredth of a tile hides the small ones.

## Checking arena legibility

**`npm run greyscale-check`** (`scripts/greyscale-check.mjs`, about a minute)
answers the question a backdrop change can quietly break: do the two crystals
and the two HP bars still read against whatever is drawn behind them, in all
ten worlds? It is the squint test made mechanical -- shrink the frame, drain
the colour, and see what a glance still finds -- and it exists because a
colour check waves through the one failure that matters here, an element
surviving on hue alone and vanishing in value, which is exactly what
fog-coloured late worlds produce. Run it after any change to the battle
backdrop, the crystal art, or the nameplates.

It drives the real game to a rival battle in each world through the real gate
route -- stand at the pass mouth, read the challenge prompt there, and go
through `confirmGate` and the rival's own taunt exactly as a player pressing
Space does -- so the opponent is the boss-sized silhouette standing against
the ridgeline, the harder case, in the material the game itself chose. The
prompt is what the script asserts on rather than a panel opening: arriving at
the mouth deliberately raises nothing but the one-time `goal` tutorial tip, so
a route that waits for a dialogue instead waits forever. Both sides get a large HP buffer before
anything is captured, because a fresh save's max HP in the late worlds is low
enough for the rival to end the fight first, and the bars are left at 60% so
they are measured part-drained rather than in the one frame where they are
guaranteed full. `Math.random` is stubbed with a seeded stream and every tween
is rewound to phase zero and paused before capture, so two runs render the
same ten arenas: a world both runs reach agrees to the last decimal on every
number below. The worlds are dealt out to four runs of the script at a time
(`QM_GREY_WORKERS`), and `QM_GREY_WORLDS` measures only the ones it names. It is not part of `npm run gate`: run it
after a change to an arena, a crystal's colour or a health bar.

Three frames are captured per arena: the full frame, the backdrop alone, and
the frame with only the crystals hidden. The second gives the value of the
backdrop behind and around every element with no other UI standing in for it;
the third recovers each crystal's exact painted footprint without the script
knowing anything about how that art is drawn. Each frame becomes a Rec.709
luminance map, box-downscaled 8x (854x480 -> 107x60 cells). For an element
covering cell set E, `salience(E)` is the mean over its cells of how much the
element changes the value there -- the full frame against the backdrop it
covers -- in greyscale units of 0-255. Measuring per cell against the exact
backdrop is what keeps a ridge edge or a shaded corner the element happens
to stand on from being credited to the element.

That number is given a reference by asking what the backdrop manages unaided:
the element's own cell shape is slid across every position of the
backdrop-only frame and scored for how far each patch stands off its own 7x7
neighbourhood. The far land, haze and what stands on the ground score
what they are worth; a smooth sky-to-ground gradient scores near zero, which
is right, since a gradient is not a thing competing to be found. An element
passes when it clears both arms:

```
salience >= 20                        absolute value separation
salience >= 1.6 x p95(backdrop)       louder than the backdrop's busiest
```

Both thresholds are bracketed by measurement from both sides rather than
picked by taste, and the script prints salience and the margin over the gate
for every element in every world, so the distance to the line is always
visible. Value zoning (the darkest darks and brightest brights belonging to
gameplay) is printed alongside as a diagnostic and is not gated.

**Every run grades the instrument as well as the arenas**, because a check
that passes everything proves nothing. Three perturbations are applied to each
arena in the same live battle and measured the same way: the backdrop flooded
with a flat grey at the crystals' own measured mean luminance (a *negative*
control -- a high-contrast object on a flat field is easier to find, not
harder, so this must still pass, and a check that fails it is reacting to the
frame having changed rather than to legibility); the backdrop given gameplay's
own value range and gameplay's own scale of local contrast, which is
over-decoration itself and must fail; and the whole gameplay layer faded, the crystals to
alpha 0.05 and the plates, which are several parts one over another, to 0.02,
which must also fail. A positive control that slips through is
reported as the instrument being blind there, and fails the run just as a
legibility failure does.

Options: `QM_GREY_WORLDS=1,5,9` measures a subset, `QM_GREY_JSON=path` dumps
the raw table for diffing two runs, `QM_GREY_SEED` re-pins the PRNG. Artifacts land in
`game/.check-artifacts/greyscale/`: the full-colour arena PNG per world, and
the reduced greyscale frame the metric actually saw -- worth
opening when a number surprises you, since it is literally the squint.

**The one structural assumption, and how it is kept honest:** the script
separates backdrop from gameplay by display-list position, taking every object
from the opponent crystal onward as the gameplay layer. That holds because
`BattleScene.create()` draws the whole backdrop before any combatant exists,
and it is an assumption a future edit to `create()` could silently break, so
two assertions run every time: hiding the crystals must change the frame only
inside the two boxes the script expects them in, and the backdrop-only frame
must genuinely differ from the full frame everywhere an element is drawn. A
tripped assertion is reported as a broken harness, distinctly from a
legibility failure.

What it does not check: colour, motion, and anything outside the four
elements it measures. An arena that passes has crystals and HP bars that carry
enough value contrast to be found in a squint; it says nothing about whether
the arena is handsome, whether its idle motion is restrained, or whether the
move menu and combat log read.

**One known limitation, from checking the numbers against an independent
read:** the score is an average over an element's whole footprint, so a dark
silhouette rescued by a bright rim outline scores much like one whose body
genuinely separates. Both do read, so this is not a false pass -- but a
squinting player sees the outlined one as an outline rather than as a mass,
and the numbers cannot tell those apart. The metric is a trustworthy ordering
instrument at the low end, where it matters; at the top it keeps climbing well
past the point where the eye has stopped noticing a difference, so a gap
between two already-loud elements means less than the same gap near the gate.
