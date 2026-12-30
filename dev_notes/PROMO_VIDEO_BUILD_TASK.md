# The promotional video

The trailer of the game, cut the way a video game trailer is cut: a hook, the
name, the mechanics in the order a player meets them, the worlds and their
golems escalating, the last boss as the climax, and a closing plate saying where
to play. Everything on screen is captured from the running game, nothing is
mocked up, the music is the game's own, and so are the sounds of the blows.

This file holds what the video shows and why, and the rules its text obeys. The
cut itself, piece by piece and with the wording of every line, is the `CUT` and
`SHORT_CUT` tables of `game/scripts/promo.mjs`; how to capture, assemble and
publish it is `DEVELOPMENT.md`'s "Capturing the promotional video". A number (a
hold, a frame count) is only in the script, where it was checked on a contact
sheet.

There are two cuts from the same segments: the trailer, close to three minutes,
and a thirty-second one. Both are 1920x1080 at 30 frames per second, H.264 and
AAC, hosted rather than committed.

---

## How it is made to look like a trailer

- **Cut on the beat.** Every piece lasts a whole number of beats of the score
  under it, so every cut lands on one. A montage gives each shot two beats, or
  three where a quasiparticle has to cross the field and land.
- **Clean shots.** The landscapes, the montage of the quasiparticles, the forms,
  the golems and the meteor are filmed without the interface, with the camera
  moving slowly in or out on a point. The shots that teach how the game is played
  (the question, the first exchange, the double damage, the guardians' panels,
  the boss banner) keep the whole interface, as a player sees it.
- **Lettering of its own.** The lines are set in the game's display face, letter
  by letter, over a standing wave in the light blue of the menu frames. No line
  covers a crystal, a health bar, the log or the move menu: over a battle it stands
  in the open part of the field, between the row of turns and the player.
- **Sound.** Every blow, whoosh and chime is the sound the game made on that
  frame. The trailer adds two of its own: a low hit under the name and at the
  start of the battles, and a rise into it.
- **Loud and quiet.** The open is mixed under the battles, the music drops away in
  the last second before the name and before the first battle, and the last boss
  ends on four beats of silence. A limiter catches the hardest hits, and nothing
  evens the loudness out: a trailer at one level from end to end has no blows.

---

## What it shows, in order

1. **The cold open.** The first morning, then the Decoherence named on black, the
   magma of the Defect Scars, and a golem standing in the storm. Then the name.
2. **Who you are, and where.** The player's crystal from close by, then ten worlds
   in order, two beats each, with their names. World 10 is filmed near its far end,
   where its horizon is in frame.
3. **The ambush.** Silicon walking the Mean Fields, a wild Nickel Oxide and its
   question, answered right, and the cut into the boosted battle, where the battle
   score starts. Nickel Oxide is the right first opponent because it is World 1's
   own compound and its question is the course's first topic.
4. **The quasiparticles.** Ten of them in ten worlds, each thrown by a crystal that
   hosts it. The script checks the hosting against the game's own table
   (`canHost`) and stops if a pair is wrong.
5. **The rule.** Yttrium Iron Garnet, an insulating magnet, throws a magnon into
   Bi₂Te₃, which has no magnetic order to host one, so the hit lands double.
6. **Any crystal, and hybrids.** The player's form changing on the beat, four on
   a walk through one world and four through another; Majorana's panel fusing the HgTe/CdTe Quantum Well; the hybrid throwing a
   Helical Lock, the quantum spin Hall edge mode.
7. **The guardians.** The Lab, then the ten one by one, large, each in the light of
   its own colour; then four of them at work: Bloch's fold of the road, Landau's
   question and lance, Kondo's cloud, Skłodowska-Curie's three questions and the
   meteor.
8. **The golems.** Four in their passes, then the one of the Winding Borders: its
   taunt, and the fight under the boss banner.
9. **The last boss.** The Devouring Mirror's corridor and its horizon, the Adapted
   reshaping on each hit, and its later stages under their own titles, ending on an
   Ultimate falling on the player. No line explains any of it.
10. **The close.** The name again, and where to play.

The story is hinted and never explained. `docs/storyline.md` marks the line: its
premise section is what the game tells a player in the first minute, and
everything from "The road" on is a spoiler. No line of the video states what the
Decoherence is, what the golems were, or what the Adapted is.

---

## The rules of the text

No dashes of any kind, no exclamation marks, no citations, no world numbers, no
type ids, physics in plain words, nothing from the spoiler side of
`docs/storyline.md`. The light rule of `WORLDS.md` is how the worlds were built and
is never said: the picture carries it. `promo.mjs` refuses a line with a dash or an
exclamation mark, a line that does not fit, and the name of a world or a guardian
that the game does not have.

---

## The music

The scores are procedural (`game/src/audio/music.ts`) and are rendered offline by
the same code that plays them, in the Classic arrangement, the sound the game
identifies itself by.

| Where | Score | Why |
|---|---|---|
| The open to the ambush | World 1 overworld, 96 bpm | The morning the road starts in |
| The battle and the quasiparticles | World 1 battle, 160 bpm | Starts hard, on the cut into battle |
| Forms, hybrids, guardians | World 6 overworld, 116 bpm | The false calm, in World 1's own key |
| Guardians at work, golems | World 4 battle, 172 bpm | The heaviest hits of the game are under it |
| The last boss | World 10 overworld, 158 bpm | Its lead is answered a bar later by an exact copy of itself |
| The close | World 1 overworld | What the title screen plays |

---

## Decisions of the owner

- The final raster is the canvas at full HD; no larger render is wanted.
- The finale shows all three stages with their titles and no line that explains
  them, each stage's panel held long enough for its title and too short for its
  text. The open place with the map at the end of World 10 is left out.
- The line over the ten worlds reads "Ten worlds to uncover the Decoherence."
- The files are served from the GitHub Pages site beside the game, since the video
  has to be watchable wherever the game can be played, and YouTube is blocked or
  filtered in places github.io is not. They are kept out of git history: they are
  the assets of the GitHub release tagged `trailer`, and the Pages workflow
  (`.github/workflows/pages.yml`) copies them into `game/dist` at deploy time.
