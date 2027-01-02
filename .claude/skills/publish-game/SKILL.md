---
name: publish-game
description: Publish world_of_quantum_materials on both of its branches, `ultraquantum` (the edition) and `master` (the original game, which GitHub Pages serves). Use when the owner asks to push, publish, release or put a finished round online, or to bring master in line with ultraquantum. Carries the merge that keeps the original texts on master, both guides, the order of the gates, the one question before the push, and the look at the live page. Not for retaking pictures or auditing prose (refresh-player-docs) and not for a push to a working branch.
---

# Publishing both versions of the game

One game lives on two branches. `ultraquantum` holds everything. `master` holds the
same code, but its `README.md`, `docs/` and `guide.pdf` are about the original game and
say nothing of the edition. The exception is `docs/ultraquantum.md` with
`docs/ultraquantum-guide.pdf`, the page to send to somebody who is given the way in, and
nothing links to it. A push to `master` is what the public gets a few minutes later.

## Before anything: the owner's yes

- A push needs the owner's word for this round. "Push once it is green" said for an
  earlier round does not cover the next one. Ask one question at the end, when the gates
  are green, and say in it what goes online and what was not tried.
- Never run `playthrough-check`, upload a trailer or force a push, unless the owner asks
  for exactly that.

## 1. Finish `ultraquantum`

Join the working branches in a worktree that is cut from `ultraquantum`, not in the
main checkout, and commit there. Then do `refresh-player-docs` for what the round changed
(pictures first, the guide last). `npm run guide` takes more than ten minutes, so run it
in the background. The `README.md` of this branch is the one of the edition in every
section and its links end in `?ultraquantum`.

## 2. Bring `master` along

In a second worktree on a branch cut from `master`:

```
git merge --no-ff --no-commit <the finished branch>
```

- `README.md`: keep the one of `master`. Change it only where the original game changed.
- `guide.pdf`: keep the one of `master` for now. It is built again below.
- `docs/playing.md` and the other docs: take what is new about the original game, and
  leave out the sections about the edition and the addresses with `?ultraquantum`.
- `docs/ultraquantum-guide.pdf`: copy the `guide.pdf` of the finished branch over it.
- Everything else, `game/` and `dev_notes/` included, is the same on both branches.

Then build the guide of the original game. Copy `game/.check-artifacts/guide` over from
the finished worktree, so that the art is not drawn twice, and run
`npm run guide -- --layout` (about two minutes). This also writes
`game/scripts/guide/pictures/shots/title.webp`, which has to go back to the finished
branch, since that file is the same on both.

```
node .claude/skills/publish-game/scripts/check.mjs split <branch for master> <finished branch>
```

It has to say `clean`. It finds a file that differs and may not, a text or a guide on
`master` that speaks of the edition, and a copy of the other guide that is out of date.

## 3. The gates

Run them on exactly the commits that will be pushed, with both worktrees clean, one after
the other in the background, and with nothing else of ours beside them:

```
scripts/box.sh --alone npm run -s gate -- --shards 2     # in the worktree for master, then in the other
scripts/box.sh npm run -s perf-check                     # once
```

A gate that ends with exit 143 has run out of the memory of its box, and it says nothing about the game.

Each gate takes about a quarter of an hour. Any commit after that, a picture included,
means the gate of that branch again.

A red test is a finding until its cause is known. Run it again alone with the seed it
prints. Do not loosen a limit to get past it, and do not call it chance before the same
fault has been shown to come and go on the published version too. Look at `uptime`, since
another program that fills the computer makes timed tests fail.

## 4. The push

After the owner's yes, both branches in one push and never with force:

```
git fetch origin
git merge-base --is-ancestor origin/master <branch for master>             # each has to succeed
git merge-base --is-ancestor origin/ultraquantum <finished branch>
git push origin <finished branch>:ultraquantum <branch for master>:master
```

Move the local `ultraquantum` and `master` along with a fast-forward. If one of them is
checked out with changes that are not yours, leave it and say so.

## 5. Is it online

```
gh run list --limit 1                            # then: gh run watch <id> --exit-status
node .claude/skills/publish-game/scripts/check.mjs live <folder>
```

Look at the three pictures it leaves. They are the public page in both versions and the
web guide. Browsers keep the old page for some minutes.

Tell the owner what is new for a player, and what nobody has tried, a real phone for
instance. Old worktrees are removed only with the owner's yes.
