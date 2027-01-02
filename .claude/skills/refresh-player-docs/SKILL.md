---
name: refresh-player-docs
description: Bring everything a player reads back in line with the game after a batch of updates -- regenerate the docs/ tables from game data, retake every screenshot from the running game, audit the hand-written prose for claims the code has outgrown, and rebuild guide.pdf. Use periodically after content/mechanics/art changes have landed, or whenever a world, guardian, stat, panel or terrain has been renamed or reworked. Not for a single in-flight change (docs-sync-check covers that).
---

# Refresh the player-facing docs

Four artifacts describe this game to players: the generated tables in
`docs/*.md`, the screenshots in `screenshots/`, the hand-written prose in
`README.md` and `docs/`, and `guide.pdf`. Three of the four are derived and can
be rebuilt; the fourth is prose and has to be read. This skill does all four in
the order that makes each one correct before the next consumes it. A fifth,
the trailer, lives outside the repository and has its own section at the end.

Run this after a batch of updates has landed, not during one. For a single
change in flight, `docs-sync-check` is the right tool.

## The order matters

```
cd game
npm run docs     # tables  <- game data
npm run shots    # images  <- running game        (a few minutes)
# ...prose audit (below)...
npm run guide    # PDF, the pictures of the web guide <- README + docs/ + running game
```

`guide.pdf` is an assembly of the other three, so it goes last. Rebuilding it
first just typesets stale material.

## 1. Generated tables

`npm run docs` rewrites everything inside `<!-- GENERATED -->` blocks from
`materials.ts`/`passives.ts`. Never hand-edit inside those blocks.

If it reports "updated" but `git diff docs/` is empty, the tables were already
current — the script rewrites unconditionally.

## 2. Screenshots

`npm run shots` regenerates every image `README.md` and `docs/` embed, driving
the game headlessly. Groups: `title`, `hub`, `worlds`, `guardians`, `battle`,
`encounters`, `ultraquantum` (the edition); `npm run shots -- worlds guardians`
runs a subset.

**Look at what it produced.** A shot that "worked" can still be useless, and
the script only catches the crude failure (a PNG under 5 kB is an empty frame
and fails the run). Real failures found this way have included a guardian panel
captured mid-animation with an effect plume across its own text, and a world
framed at its entrance so the shot was mostly the back-exit sign. Both were
fixed by changing *when* the capture happens, not by accepting the image.

Check at minimum: one world, one guardian panel, and any screen the recent
changes touched. Look at the cropped shots too (the guardian avatars, the
move menu, the map): the script only fails a crop under 1 kB, and a crop of a
dimmed, empty backdrop is about 4 kB. Building contact sheets of four shots
each makes the whole set readable in about a dozen images.

`title.png` is 3416x1920 on purpose (the picture at the head of the README);
the `title` group takes it at that size itself, from a page loaded with
`?scale=4`. If it comes out 854x480, that path broke.

A shot that is empty or dim is usually the script, not the game: a step of the
script left a panel open or closed it by destroying its container, and the
dark layer under panels stayed up (see `verify-ui`). Before deciding that a
picture shows a regression, compare it with the committed one:
`git show HEAD:screenshots/<name>.png > /tmp/old.png`.

**A bad screenshot can be evidence of a real defect, not a bad capture.** A row
of pale slabs on World 8's horizon turned out to be World 9's distant self
breaking `WORLDS.md`'s own swallow rule after World 8's palette changed. If an
image looks wrong, establish which of the two it is before fixing the capture.

## 3. Prose audit — the part that isn't automatic

Nothing regenerates the hand-written sentences, and they drift silently. Sweep
for claims the code has outgrown. What to grep for depends on what changed, but
these catch most of it:

- **Renamed worlds, guardians, stats, moves.** Grep the old name across
  `README.md` and `docs/`. Expect legitimate survivors: a physicist's name in a
  quiz question is course content, not a stale reference to a guardian.
- **The voice.** The reader is a quantum material and never a player or a
  human, and nobody says who is speaking. The rules stay as clear as before
  (`dev_notes/WORLDS.md`, "Who speaks, and to whom").
- **Counts.** "six stations", "three rows", "ten worlds" — any number in prose
  is a hostage. Prefer rewording to count-free phrasing over updating the
  number.
- **Terrain and atmosphere descriptions.** A reworked world leaves its old
  description in every list that enumerates the ten.
- **Mechanics described in words.** Damage rules, gates, respawn behaviour,
  what a station offers.

Write fixes as **current state, never a change log**, per `CLAUDE.md` — no
"used to be", "no longer", "replaced the old".

Also check `dev_notes/` while you are here. It drifts the same way and is what
the next agent reads first.

## 4. The guide

`npm run guide` builds `guide.pdf`, the illustrated book `README.md` links to. It
takes its text from `README.md` and `docs/`, its tables from the game data and its
art and screenshots from the running game, lays it all out in HTML and prints it
with the headless Chrome (`dev_notes/DEVELOPMENT.md`, "Building the player's
guide"). Nothing else has to be installed.

It fails by itself on text that leaves its box or its page, on a missing picture, on
a dead page reference, on a fallback face and on a doc section that no page prints.
What it cannot judge is how a page looks, so look at all of them:

```
pdftoppm -r 50 -png ../guide.pdf <scratch>/p && montage <scratch>/p-*.png -tile 10x -geometry +4+4 <scratch>/guide.png
```

Look for a half-empty last page (the build notes the large ones), a heading or a
picture torn from its text, and a wild-crystal page that a new compound has filled up.
After a change to the text or the css alone, `npm run guide -- --layout` reuses the art.

The same command writes the pictures of the web guide into
`game/scripts/guide/pictures/`, which are committed, and looks at the page in a browser. The page
itself is made by the deploy. Look at it with `npm run guide:web -- --look <scratch>`, which
leaves the whole page as pictures at four widths.

A paragraph that gives away the ending goes between `<!-- SPOILER START -->` and
`<!-- SPOILER END -->` in the docs, which moves it to the sealed part.

## 5. Verify and commit

`content-lint` catches a rename that reached one data table but not its
sibling — exactly the failure a refresh can introduce. Run
`npm run gate` and `npm run perf-check` too if any game code changed
alongside the docs; docs-only changes do not need them.

Per `CLAUDE.md`, **never run `playthrough-check`** unless the user asks in that
session.

Commit the regenerated images, the pictures of the web guide and the PDF together with the prose fixes, so the
repo never holds a screenshot of a game that no longer exists.

## 6. The trailer, when the look of the game changed

The trailer and its thirty-second cut are not in the repository: they are the
assets `trailer.mp4` and `trailer-30s.mp4` of the GitHub release tagged
`trailer`, which the Pages deploy copies into the site.
`dev_notes/DEVELOPMENT.md`'s "Capturing the promotional video" is the
reference; this is the order that worked.

```
cd game
npm run promo                             # every segment, about half an hour on the GPU
npm run promo -- --cards --audio          # again after every change of a line in a cut
npm run promo -- --assemble               # the four cuts: preview, short, ultra, ultra-short
npm run promo -- --assemble --cut=preview # one of them
```

- Run the capture in the background and do not edit `game/src` while it runs.
- Before assembling, check that every `promo/segments/*.mp4` is newer than the
  start of the capture. A mix of old and new segments assembles silently.
- Read every contact sheet in `promo/sheets/`, not a sample, and the four sheets
  of the assembled cuts (`cut-<name>.png`). Compare anything odd with the published
  cut before calling it a regression.
- Keep the published files before anything else: `promo/trailer.mp4` and
  `promo/trailer-30s.mp4` are the local copies of the release assets (compare
  their sizes with `gh release view trailer --json assets`); copy them to
  `promo/backup-published/`.
- Uploading replaces a public file the owner approved by eye. Ask once, with
  the two local paths, before `gh release upload trailer ... --clobber`, and
  never delete the release: every Pages deploy fetches from it. The upload is
  followed by a re-run of the Pages deploy, which is part of the same
  approval.
