# The promotional videos

Two trailers, one of the original game and one of the Ultraquantum edition, cut the
way a video game trailer is cut: a hook, the name, the mechanics in the order a
player meets them, the escalation to the last boss, and a closing plate saying where
to play. Everything on screen is captured from the running game, nothing is mocked
up, the music is the game's own, and so are the sounds of the blows.

This file holds what the videos show and why, and the rules their text obeys. The
cuts themselves, piece by piece and with the wording of every line, are the tables
`CUT`, `SHORT_CUT`, `ULTRA_CUT` and `ULTRA_SHORT_CUT` of `game/scripts/promo.mjs`; how
to capture, assemble and publish them is `DEVELOPMENT.md`'s "Capturing the
promotional video". A number (a hold, a frame count) is only in the script, where it
was checked on a contact sheet.

Each trailer lasts about a minute and a half and has a cut of about half a minute from
the same segments. All are 1920x1080 at 60 frames per second, H.264 and AAC, hosted
rather than committed.

---

## How they are made to look like trailers

- **Nothing stands still.** A panel is on screen only where it moves (the camera goes
  in on a question, the title of a boss's stage flashes by). A shot that teaches a rule
  shows the blow, and its line says the rule in one short sentence.
- **Cut on the beat.** Every piece lasts a whole number of beats of the score
  under it, so every cut lands on one. A montage gives each shot two beats, or
  three where a quasiparticle has to cross the field and land.
- **Clean shots.** The landscapes, the montage of the quasiparticles, the forms,
  the golems and the great attacks are filmed without the interface, with the camera
  moving slowly in or out on a point. The first exchange, the double damage and the
  boss banner keep the whole interface, as a player sees it.
- **Lettering of its own.** The lines are set in the game's display face, letter
  by letter, over a standing wave in the light blue of the menu frames, large enough
  to be read on a phone. No line covers a crystal, a health bar, the log or the move
  menu.
- **Sound.** Every blow, whoosh and chime is the sound the game made on that
  frame. The trailer adds two of its own: a low hit under the name and at the
  start of a part, and a rise into it.
- **Loud and quiet.** The open is mixed under the battles, and the music drops away
  in the last second before the name and before each new part. A limiter catches the
  hardest hits, and nothing evens the loudness out: a trailer at one level from end to
  end has no blows.

---

## What the original's shows, in order

1. **The cold open.** The first morning, then the Decoherence named on black, the
   magma of the Defective Volcano, and a golem standing in the storm. Then the name, and
   the player's own crystal from close by.
2. **The worlds.** The battle score begins, and the ten worlds go by in order with
   their names. World 10 is filmed near its far end, where its horizon is in frame.
3. **The ambush.** Silicon walking the Mean Fields, a wild Nickel Oxide and its
   question, answered right, and the first exchange. Nickel Oxide is the right first
   opponent because it is World 1's own compound and its question is the course's
   first topic.
4. **Any crystal, and hybrids.** The player's form changing on the beat, then the
   HgTe/CdTe Quantum Well throwing a Helical Lock, the quantum spin Hall edge mode.
5. **The quasiparticles.** Ten of them in ten worlds on the chorus of the score, each
   thrown by a crystal that hosts it. The script checks the hosting against the game's
   own table (`canHost`) and stops if a pair is wrong.
6. **The rule.** Yttrium Iron Garnet, an insulating magnet, throws a magnon into
   Bi₂Te₃, which has no magnetic order to host one, so the hit lands double.
7. **The guardians.** The road up to the hill of one, then the ten one by one, large,
   each in the light of its own colour, and the meteor that one of them teaches.
8. **The golems.** Four in their passes, and the fight with the one of the Winding
   Borders under the boss banner.
9. **The last boss.** The Devouring Mirror's corridor and its horizon, the Adapted
   reshaping on each hit, and its later stages under their own titles, ending on an
   Ultimate falling on the player. No line explains any of it.
10. **The close.** The name again, and where to play.

The story is hinted and never explained. `docs/storyline.md` marks the line: its
premise section is what the game tells a player in the first minute, and
everything from "The road" on is a spoiler. No line of a video states what the
Decoherence is, what the golems were, or what the Adapted is.

---

## What the edition's shows, in order

1. **The same road in another light.** The first steps of the original game, and then
   the same steps on the same land in the Ultraquantum edition. Then the name.
2. **The ten Ultraworlds**, from the deep blue night of the first to the pale last one.
3. **The state.** The player's crystal becomes ultraquantum in its whirl of light, and
   eight quasiparticles in their ultraquantum form follow, each thrown by a crystal
   that hosts it.
4. **The meter.** One ordering question, its three things pressed in the right order.
5. **The mirages.** The road up to one, and then the ten.
6. **What is new.** An ultraportal, and a Fibonacci hybrid with the attack that only
   these hybrids throw.
7. **The golems again**, and the two new great attacks, Maelstrom and Cataclysm.
8. **The end of the road.** The Ultralab from far and from inside, and one moment of
   each stage of the last fight. No line names or explains them.
9. **The close**, on the anthem of the last fight. Its address ends in `?ultraquantum`, since no
   button of the original game leads to the edition.

---

## The rules of the text

No dashes of any kind, no colons, no semicolons, no exclamation marks, no citations, no world numbers, no
type ids, physics in plain words, nothing from the spoiler side of
`docs/storyline.md`. The light rule of `WORLDS.md` is how the worlds were built and
is never said: the picture carries it. `promo.mjs` refuses a line with one of these
signs, a line that does not fit, and the name of a world or a guardian
that the game does not have.

---

## The music

The scores (`game/src/audio/`) are rendered offline by the same code that plays them.
The trailers have the Classic arrangement, chosen by the owner on 2026-12-30, and
`--music=modern` puts the Modern one, the orchestra, under the same cut.

| Where | Score | Why |
|---|---|---|
| The open to the player's crystal | World 1 overworld, 96 bpm | The morning the road starts in |
| The worlds to the meteor | World 1 battle, 160 bpm | Its verse carries the worlds, and its chorus begins with the quasiparticles |
| The golems and the last boss | World 10 battle, 150 bpm | An organ and a bell first, and the Adapted stands there when its verse begins |
| The close | The chorus of the same score | It brings back the chorus of the first battle with everybody on it |
| The edition's open | The last Lab, 63 bpm | The first theme as if from far away |
| The Ultraworlds to the Fibonacci hybrid | First stage of the last fight, 132 bpm | In a minor, the verse of the first battle |
| The edition's golems to the close | Third stage of the last fight, 132 bpm | The first theme and the chorus in C major, as one anthem |

---

## Decisions of the owner

- The final raster is the canvas at full HD; no larger render is wanted.
- The finale shows all three stages with their titles and no line that explains
  them, each stage's panel held long enough for its title and too short for its
  text. The open place with the map at the end of World 10 is left out.
- The line over the ten worlds reads "Ten worlds to uncover the Decoherence."
- The trailers last about a minute and a half, without menus that stand still, with
  large lines, few changes of the music and the present look of the game.
- The files are served from the GitHub Pages site beside the game, since the video
  has to be watchable wherever the game can be played, and YouTube is blocked or
  filtered in places github.io is not. They are kept out of git history: they are
  the assets of the GitHub release tagged `trailer`, and the Pages workflow
  (`.github/workflows/pages.yml`) copies them into `game/dist` at deploy time.
