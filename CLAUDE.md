# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working in this repository.

## What this repository is

`world_of_quantum_materials` is a Phaser 3 + TypeScript browser RPG
that teaches the material from Aalto's *Advanced Quantum
Materials* course. It now lives with its own
git history, pushed to `github.com/joselado/world_of_quantum_materials`.

## Where to start

Markdown docs in this repo split into two folders by audience: `docs/` is
player-facing reference material (linked from `README.md`), and `dev_notes/`
is internal design/development documentation for whoever (human or Claude) is
working on the code. Read these before touching `game/src/` — they're kept
current and are much cheaper to read than re-deriving the same context from
the code:

- `dev_notes/DESIGN.md` — the living design doc: world map, type system,
  battle rules, guardians/story, tech stack, roadmap, open questions. Source
  of truth for game content/mechanics; edit it in place as the game evolves
  rather than starting a new doc.
- `dev_notes/WORLDS.md` — **binding**: the premise (the Decoherence arc), the
  identity of the ten worlds, and the rules that hold them together — the naming
  law, the light rule, the two escalation spines, the per-world terrain and
  palette, and how the premise is voiced in `worldLore.ts`/`story.ts`. Any change
  to a world's name, terrain, palette, lore, rival taunt or story beat is judged
  against this file first; if a proposed change conflicts with it, raise the
  conflict rather than quietly diverging. `DESIGN.md` §2 stays the source of
  truth for map shapes and progression gates.
- `dev_notes/STYLE.md` — visual conventions (sizes, colors, shapes,
  panel/motion rules).
- `dev_notes/CODEMAP.md` — where things live in the code: function names,
  file locations, and established patterns (e.g. "one avatar builder file per
  guardian," "new persisted state touches `defaultSave`+`persistFromRegistry`
  together") to follow before adding something new.
- `dev_notes/DEVELOPMENT.md` — build/run instructions, folder contents, where
  active development happens (`game/`). Also covers three verification
  scripts under `game/scripts/`: `npm run content-lint` (instant, static
  data-table consistency), and `npm run component-check`/`npm run
  playthrough-check` (headless-Chrome, verify the game is actually playable
  end-to-end rather than just type-checking) — see "Editing workflow" below
  for when to run each.
- `README.md` — a global overview of the idea and essence of the game, and nothing else (asked by the owner on
  2026-12-31: "the readme should be to give a global overview of the idea and essence of the game, not details of
  settings"). No settings, no key tables, no rules of a battle. Those are in `docs/playing.md`, "How to play", and
  the README links to it.
- `docs/quasiparticles.md`, `docs/crystals.md`, `docs/hybrids.md`,
  `docs/guardians.md` — player-facing reference docs `README.md` links to:
  the full move list, per-world crystal roster, hybrid recipes, and what
  each guardian teaches. Each one's tables (marked with `<!-- GENERATED -->`
  comments) are generated from the actual game data
  (`game/src/data/materials.ts`/`passives.ts`) by `game/scripts/gen-docs.mjs`
  — run `npm run docs` from `game/` rather than hand-editing a table, so the
  docs can't drift from the code that defines the content.

Some of those files may sound contradictory with CLAUDE.md. If so, ask me for clarification.

## Course-content cross-reference

`lecture_notes/` at the repo root is a **local-only symlink** (gitignored, not
pushed to GitHub) into the course's public notes repo,
`~/Documents/programs/Advanced_Quantum_Materials_2027/lecture_notes/` — machine-specific
and not portable to another clone/machine. It exists
so Materialdex entries, quiz questions, and post-battle explanations can be adapted
from the course's own session notes rather than written fresh; see `dev_notes/DESIGN.md` §8
and `game/src/data/quiz.ts` for how session numbers map to game worlds.

**Use the short notes, `lecture_notes/src/sessions/sessionNN.tex`.** They are what the
course actually delivers, so they define what a session covers and therefore what the game
may ask about. A longer companion version, `tex_extended/`, carries material beyond the
session itself (session 1's extended text derives Fermi-surface nesting, for instance, where
the short session 1 never mentions it) — reading it for background is fine, but it does not
widen a session's scope and is never the authority for what a world may ask. It is **not**
reachable through this symlink: it stayed behind in the private Aalto Dropbox-synced course
folder (`~/adv_quantum_materials_2027/lecture_notes/tex_extended/`) when the short notes moved
out into their own repo. If the symlink is missing (e.g. on a fresh clone or a different
machine), recreate it locally, or skip that cross-referencing step if the notes repo isn't
present.

## Syncing with GitHub

This repo *is* the GitHub-connected checkout — `origin` already points at
`github.com/joselado/world_of_quantum_materials`, branch `master`. There is no
separate mirror step or rsync process anymore (an earlier setup mirrored a
`video_game/` sub-directory from the course repo into a separate standalone
checkout; that's gone now that this repo *is* the standalone checkout). Commit and
`git push origin master` here directly like any normal repo.

## Editing workflow

- **Before every `git push`**, run `npm run gate` from `game/` (about two
  minutes, longer on a loaded machine). It runs `npm run content-lint` (seconds)
  and `npm run component-check` (about a minute and a half) together with the
  other quick checks. Always run it whole, regardless of what specifically
  changed — it's cheap enough that "did this change plausibly need it" isn't
  worth reasoning about. **Never run `npm run playthrough-check` (20 min–1hr+)
  unless the user explicitly asks for it in that session** — it's too slow and
  disruptive to run as a matter of course before every push; treat "run the full
  playthrough" as an explicit, separate request every time; presuming it from
  context, or defaulting to "if in doubt, run it" is not welcome, and it's not
  a substitute for asking.
- For content/mechanics changes: check `dev_notes/DESIGN.md` first for the current
  rules before changing battle/progression logic, so a change doesn't contradict a
  documented decision elsewhere.
- For code changes: check `dev_notes/CODEMAP.md` first so new code follows existing
  patterns (avatar builders, persisted-state plumbing, etc.) instead of introducing
  a parallel convention.
- Keep `dev_notes/DESIGN.md`/`dev_notes/STYLE.md`/`dev_notes/CODEMAP.md`/
  `dev_notes/DEVELOPMENT.md`/`README.md`/`docs/*.md`
  in sync with the code as you go — whenever a change touches something one of
  them describes, update that doc in the same change, not as a follow-up. **Write
  every edit to them as current state, not as a change log.** A reader with no
  history should be able to read any of these files cold and get a correct,
  uncluttered picture of how the game works *right now*. Concretely: don't write
  "X used to be Y," "no longer," "replaced the old Z," "instead of the earlier W"
  — just state how it works. This applies on *every* edit, not as an occasional
  cleanup pass; check your own diff for this framing before finishing a task that
  touches these files. The one thing worth keeping from "why it changed" is
  genuine *rationale* that's still load-bearing for future decisions (e.g.
  "same-type pairs are still forbidden in general because fusing two of the same
  phase isn't a new state") — cut the narration of the change itself, keep the
  reasoning behind the current rule.
- `content-lint` is especially worth running right after any content addition
  (a new crystal, hybrid recipe, guardian, move) — it catches typo'd move
  ids, a world missing from one table but not its sibling, or a hybrid
  recipe whose result was never added to World 10's pool, the kind of mistake
  `tsc --noEmit` can't see since the data is all validly-typed, just wrong.
  `component-check` is especially worth running right after any change
  touching battle flow, world progression (the reach-goal → beat-rival →
  continue gate), scene transitions, or an in-game dialogue/panel — it
  catches stuck-panel/broken-transition regressions `tsc --noEmit` can't see.
  Both are also always run before a push regardless (see above); see
  `dev_notes/DEVELOPMENT.md`'s "Content lint" and "Full-playthrough and
  component checks" sections for what each one covers and the gotchas
  already learned building them (headless-Chrome crash-recovery, a script
  mistaking its own no-op click for a stuck game panel).
- For `docs/*.md` specifically: never hand-edit inside a `<!-- GENERATED -->`
  block — change the underlying data in `game/src/data/materials.ts`/`passives.ts`
  and run `npm run docs` from `game/` instead, so the table stays derived from a
  single source of truth. The prose around those blocks is still hand-maintained
  like any other doc.
- The same "current state, not a change log" rule applies to comments inside
  `game/src/` itself, not just the doc files above. When a change swaps out a
  mechanic, write the surrounding comment to describe the mechanic as it now
  works — don't leave "used to be X," "no longer Y," "replaced the old Z,"
  "instead of the earlier W" narration in the code. The mechanics are still
  evolving, so a comment that explains last week's design instead of this
  week's becomes actively misleading, not just clutter. As with the docs, keep
  genuine load-bearing rationale (the *why* behind a current rule) — cut only
  the narration of the change itself.


## The game on a computer, a phone and a tablet

The game works on a computer, on a phone and on a tablet. Locked by the owner on 2026-12-28:
"lock that game should work in computer, phone and tablet". It covers the whole game, menus
included, as locked for the phone on 2026-12-26: "manus should also work well in a smartphobe
(the whole game should, lock it)". Any new or changed screen, panel, button or prompt is laid out
for all three: plates go through `game/src/ui/touch.ts` (`forFinger`, `fingerHeight`, `notePx`),
nothing needs a key or a hover, and `npm run component-check -- --only phone` measures it.
`dev_notes/STYLE.md`'s "On a phone and a tablet" has the numbers.

## No colon and no semicolon in what the player reads
No text for the player has a colon or a semicolon. Locked by the owner on 2026-12-27: "do not
use : or ; in the text for the player (lock this)". It holds for every text on the screen, in
every language, labels and quiz options included, and for `README.md`, `docs/*.md` and the
guide. The sentence is rewritten, with a full stop, a comma or "and"; the character is not
just swapped. Dashes are banned there too, so they are no way out. `npm run content-lint` holds
the English and `npm run i18n -- --check` the translations. `dev_notes/STYLE.md`
("Player-facing writing") says what is not punctuation and stays, such as a web address.

## The game runs smoothly
A smooth game comes first, on a computer and on a smartphone. Locked by the owner on
2026-12-27: "in terms of cost, the game should run smoothly both here and in smartphones" and
"smooth gaming experience is a key point, lock it". Every change that draws something on each
frame is measured before and after with the project skill `measure-smoothness`, at full speed
and with the CPU slowed the way a phone is (`THROTTLE=4`), on the same machine at the same
time. A change that makes a frame dearer than before is not finished: the cost is brought down
first, and where a look and the frame rate conflict, the frame rate stays and the detail goes.

## The worlds are joined
Consecutive worlds have to look connected. Locked by the owner on 2026-12-26: "make sure worlds
look connected, some of those images seem they are disconnected (lock this)". At both ends of a
world the road runs on out of the picture, toward the next world and toward the one before. The
rule and its two exceptions are in `dev_notes/WORLDS.md` ("The worlds are joined"), and
`npm run mapgen:check` holds the road back.

## Every guardian is met
Nobody walks through a world without talking with its guardian. Locked by the owner on
2026-12-27: "it should be unavoidable interacting with them as you go through the world (lock
it)". The guardian stands near the middle of the map, on a hill in one round clearing that is the
only way across, and the first step onto its row opens the talk. `npm run mapgen:check` holds the
clearing and component-check's `input: a step meets` holds the meeting. The rule is in
`dev_notes/WORLDS.md` ("The guardian stands on a hill, and nobody goes past").

## The worlds look natural
What stands in a world looks like nature made it, on the ground and on the horizon: no temples,
columns, walls or ruins. Asked by the owner on 2026-12-27: "features in overworld should look
natural (in world 2 something looked like a temple)". World 2's lattice is a grove of
desert palms, each exactly on its site.

## The surveyor is not a crystal
The surveyor is not an actual crystal. Locked by the owner on 2026-12-31: "lock that the surveyor is not an
actual crystal. You think at the beginning of the story that it is, but then the story shows that it's not.
It was the quantum intelligence just guiding you." No picture, plate or scene shows her as a crystal or as a
walking figure. What one sees of her is her pages, her notebook and the line of frost. The early texts may
let the player think that somebody went ahead, and the last scene tells who it was. The crystal in the
middle of that scene is the one that defeated the quantum intelligence. The rule is in
`dev_notes/WORLDS.md` (sections 6 and 8).

## Wonder, learning, community, feeling good
The game as a whole reflects an idea of wonder, of learning, of community and of feeling good.
Locked by the owner on 2026-12-28: "the game should reflect an idea of wonder, of learning, of
comminity, of feeling good" and "lock this idea for the game as a whole". Every new or changed
text, screen and mechanic is measured against these four words. The messages behind them (you
always keep learning, everybody is a teacher and a student at the same time, we are all part of a
whole) are shown and never said openly. The rule is in `dev_notes/WORLDS.md` ("What the game
should make the player feel").

## You are a quantum material
The game is an immersive experience. Decided by the owner on 2027-01-01: "the idea that I want to transmit is
that this is an immersive experience, that things are written to make you feel as if you are a quantum
material". It holds for every text of the game, for the guide and for `docs/*.md`, in every language.
- **The reader is a quantum material.** "you shouldn't assume that who is reading is a human". No text takes
  the reader for a player at a desk, and none tells them to "take it personally".
- **The quantum intelligence is the narrator**, "not explicitly of course". She knows every world from inside,
  she is calm and warm, and she is glad that you are on the road. Nothing before the end says or hints who
  is speaking.
- **Clear wins over beautiful.** "it should be immersive, but it also should be clear what corresponds to what
  in the game". An attack is called an attack and a passive a passive, with the word that stands on the
  screen, and each thing is named as what it is in the game where it first appears.
- **The tips follow it too.** "the tooltips should be useful to the player, but at the same time they should
  be immersive". A tip first says what one can do now, and how, and it says it to a crystal.
- **No number that will change** stands on the cover of the guide, such as how many crystals there are.

The rule with its examples is in `dev_notes/WORLDS.md` ("Who speaks, and to whom").

## The Lab is a room that you carry with you
At the beginning the Lab is the mind palace of the player, and at the end of the Ultraquantum story it turns out
to be the faint memory that the quantum intelligence has of the room of her first night. Decided by the owner
on 2027-01-01, with both texts approved word by word. The first one has to sound like a plain description of
a room, and nothing before the end explains it. The texts and the rule are in `dev_notes/WORLDS.md` ("The Lab").

## Enemies in short
### Ordinary wild encounters
Worlds 1-8 each draw their wild encounters primarily from a curated, dedicated set of types
(their course topic's own materials). A specific compound can also spawn in another world's
pool, beyond its primary topic, when its physics genuinely fits that other world's topic too —
not a blanket "any type" rule (that's World 9's own exception, below), but a per-compound call:
e.g. Iron/Cobalt (itinerant ferromagnets, primarily World 6/magnons) also spawn in World 1
(mean-field SSB) since itinerant ferromagnetism is a mean-field-broken-symmetry example in its
own right; Barium Titanate (primarily World 9, ferroelectric having no course topic of its own)
also spawns in World 1 since a switchable polarization is spontaneous symmetry breaking too,
just with a different order parameter than a magnet's. World 9 can spawn any type (it inherits
every non-hybrid material from worlds 1-8). World 10
spawns only hybrid-recipe results — every material reachable by fusing two crystals (Majorana,
§5) also spawns there as an ordinary wild, and nowhere else. Worlds 1-9 never spawn a
hybrid-recipe result as an ordinary wild.

### Boss (end of world)
Worlds 1-8 each have a rival with a fixed type. World 9's rival has a type rolled at random
every time the player reaches it. World 10's rival is "The Adapted," an adaptive AI boss
with no fixed type — a model of the player's own crystal.

## Quiz questions in short
A wild encounter in world N (N = 1..9) may only ask about the topics
`lecture_notes/src/sessions/sessionNN.tex` — the **short** notes, per the cross-reference
section above — actually teaches. The session is the scope: world 1 asks about second
quantization, mean-field theory and spontaneous symmetry breaking and nothing else; world 6
asks about classical magnetism and magnons; and so on down the list. A topic belongs to
exactly one world, the world of the session that teaches it, so a question whose physics is
taught in session 6 goes in world 6's pool even when the compound being fought also spawns
in world 1.

The cross-spawn rule above does not relax this. A compound that spawns in two worlds is
asked about differently in each: Iron in world 1 is asked its mean-field, symmetry-breaking
side; Iron in world 6 is asked its Stoner, itinerant-magnetism and magnon side. Which of a
compound's properties a world may ask about is decided by that world's session, never by
the compound.

The scope is the session's *topic*, not its literal text. A world may ask about a real
compound no session names at all — GaAs, UTe₂, HfO₂ and others have no session of their own
and their questions are written from the compound's own physics — as long as the physics
being asked about is the physics that world's session teaches.

If a question is worth keeping but its physics sits in another session, move it to that
session's world rather than rewriting the session boundary around it. `npm run quiz-topic-check`
from `game/` scores every question against all ten sessions and flags the ones whose own
session does not rank first; run it after adding questions. Ask me when a topic looks like
it genuinely spans two sessions.

The ordering questions of the Ultraquantum edition's meter
(`game/src/ultraquantum/orderingQuestions.ts`) are the one exception to the session of a world. They
come from the whole course in every ultraquantum world, decided by the owner on 2026-12-27.

Every question also has to pass an ambiguity check, when it is written and again whenever it
is edited. A question fails when some defensible but unstated convention makes the wrong
option right, or makes the right option not uniquely right. The recurring ones to check
against: an axis or basis choice (which axis an Ising model's spins lie along), a sign
convention (the sign of `t` in a hopping Hamiltonian, electron vs hole), an unstated baseline
for "larger" or "increases", an option that is right only in one regime, dimension, filling,
spin or lattice, and a symbol that names two different things (λ as a Schmidt amplitude vs as
a density-matrix eigenvalue). Fix it by writing the convention into the prompt (spell the
Hamiltonian out), or better, by replacing the wrong option with one that is wrong under every
convention. A prompt must also stand alone: questions are drawn one at a time at random, so
"that same classification" or "inverting that decomposition" has nothing to point at.

## Development hierarchy
What is written in CLAUDE.md overrides anything said anywhere else. If I give an instruction
that seems contradictory to it, ask me how to proceed — that's the only case where you may
act against something in CLAUDE.md.


## General
README.md and the files it refers to for details (moves, Guardians, etc..) should be focused on the player,
meaning that they are about how the game is played, not about internal technical organization of the code.

## Dealing with contradictions
Sometimes during editing you may find contradictory instructions from different files. When
it is not clear which rule should be followed, please just ask me.


## Physics comes first
When adding the features or modifying them, physical correctness comes first. If there are unclear cases,
ask me directly. 
