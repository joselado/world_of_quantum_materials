# The country in the sea

The next round of work, begun once the version of 2027-01-01 is pushed. Nothing of it is built.
Asked by the owner on 2027-01-01, "the idea is to give a feeling that everything is connected". The
worlds are one country in the sea, as on the map (`art/qumatuomiMap.ts`). One wakes up at one shore, and
the road ends at the other.

## What the owner asked for

- "the access to the ultralab appear as a path that rises from the sea (we will add a sea both in the
  north of end world 10, and beginning of 1, so that it feels like the map)."
- "as you progress epochs, the building and path start rising from the sea, and at epoch 3 you can pass
  through."
- "to go from worlds to ultraworlds, we will do a similar idea, where what rises looks more like a natural
  landscape, with a similar shape as the ultralab (with a mountain like), that in approx the center has a
  gigantic portal that allows you to go to enter the expansion (in approx same location as portal to the
  quantum intelligence)."
- "beginning of world 1, where you wake up, will be an area similar to where the map is in world 10, with
  the sea in the south."
- "ultralab appears in sea in world 10, not 1."

## The two shores, on both roads

- **The start of World 1** is an open round area that one can walk around, like the one with the map. The
  sea lies to the south, behind the player, and the road leads north. Nothing ever rises from this sea.
- **The end of World 10** keeps its open place with the map. The sea lies to the north, behind it.

## What stands in the sea behind the map

| Epoch | Original road, in the edition | Ultraquantum road |
|---|---|---|
| 1 | open sea, with the first rocks above the water | open sea, with a light under the water |
| 2 | the mountain and its path, half out of the water | the Ultralab and its path, half out of the water |
| 3 | all of it, and one walks across | all of it, and one walks across |

## Decided by the owner

- The portal is seen from the place with the map, in the face of the mountain, and the path leads straight
  into it. The mountain has no inside.
- The portal is the first entrance into the Ultraworlds, in place of the large button of the Lab. Bloch
  travels between both roads afterwards.
- The mountain and the portal are there only in the Ultraquantum edition. The original game has the two
  shores and the open sea.
- Nothing rises before the eyes of the player. Each epoch has its own still height.
- The portal leads to the shore of the first Ultraworld, the same place where one woke up, in the other
  light. So the end of one road is the beginning of the other.

## Proposed, to be judged by the owner on pictures

- One calm dark sea at both ends, like the water around the map. The swells belong to World 6, where they
  are the magnons.
- On the ultraquantum road the first epoch shows a light under the water and no building yet.
- The mountain has only the outline of the Ultralab, a broad middle and lower ridges on both sides, since a
  world looks as if nature made it.
- The round area of World 1 is small, with the road north in view, so that the first minutes stay short.

## Order of the work

1. Pictures of the two shores on both roads, and of the mountain and the Ultralab in each epoch, for the owner.
2. The ground: the area of World 1, the sea and the path in `world/worldsEnd.ts` and the generators, with
   `npm run mapgen:check` for both ends.
3. The way through: the portal, the door of the Lab, Bloch, and saves that are past this point already.
4. The texts that speak of the way in, in both languages, `DESIGN.md` §2 and §11, `WORLDS.md` ("The worlds are
   joined" names the two ends that are bare), `STYLE.md` and the docs.
5. The cost of a frame before and after, at full speed and with the CPU slowed four times (`measure-smoothness`).
   Then the phone, the pictures and the guide.
